-- Marketplace checkout and seller payouts. Apply after 003_marketplace_communications.sql.

ALTER TABLE public.marketplace_orders
  ADD COLUMN IF NOT EXISTS payment_status text NOT NULL DEFAULT 'unpaid'
    CHECK (payment_status IN ('unpaid','initiating','pending','paid','failed')),
  ADD COLUMN IF NOT EXISTS buyer_completed_at timestamptz,
  ADD COLUMN IF NOT EXISTS seller_completed_at timestamptz,
  ADD COLUMN IF NOT EXISTS payout_status text NOT NULL DEFAULT 'not_due'
    CHECK (payout_status IN ('not_due','pending','processing','paid','failed','needs_setup')),
  ADD COLUMN IF NOT EXISTS payout_reference text,
  ADD COLUMN IF NOT EXISTS payout_amount numeric(14,2),
  ADD COLUMN IF NOT EXISTS payout_attempt integer NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS public.marketplace_seller_payout_profiles (
  tenant_id uuid PRIMARY KEY REFERENCES public.tenants(id) ON DELETE CASCADE,
  method text NOT NULL CHECK (method IN ('mpesa','emola','mkesh')),
  phone text NOT NULL CHECK (char_length(phone) BETWEEN 8 AND 24),
  account_holder text NOT NULL CHECK (char_length(account_holder) BETWEEN 2 AND 120),
  updated_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.marketplace_seller_payout_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Marketplace managers view private payout profile" ON public.marketplace_seller_payout_profiles;
CREATE POLICY "Marketplace managers view private payout profile" ON public.marketplace_seller_payout_profiles
  FOR SELECT TO authenticated USING (
    tenant_id = public.marketplace_current_tenant_id()
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role IN ('owner','manager')
    )
  );

DROP POLICY IF EXISTS "Marketplace managers create private payout profile" ON public.marketplace_seller_payout_profiles;
CREATE POLICY "Marketplace managers create private payout profile" ON public.marketplace_seller_payout_profiles
  FOR INSERT TO authenticated WITH CHECK (
    tenant_id = public.marketplace_current_tenant_id()
    AND updated_by = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role IN ('owner','manager')
    )
  );

DROP POLICY IF EXISTS "Marketplace managers update private payout profile" ON public.marketplace_seller_payout_profiles;
CREATE POLICY "Marketplace managers update private payout profile" ON public.marketplace_seller_payout_profiles
  FOR UPDATE TO authenticated USING (
    tenant_id = public.marketplace_current_tenant_id()
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role IN ('owner','manager')
    )
  ) WITH CHECK (
    tenant_id = public.marketplace_current_tenant_id()
    AND updated_by = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role IN ('owner','manager')
    )
  );

REVOKE ALL ON public.marketplace_seller_payout_profiles FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.marketplace_seller_payout_profiles TO authenticated;

CREATE TABLE IF NOT EXISTS public.marketplace_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.marketplace_orders(id) ON DELETE RESTRICT,
  buyer_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  seller_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  reference text NOT NULL UNIQUE CHECK (reference ~ '^[A-Za-z0-9]{1,50}$'),
  provider_payment_id text UNIQUE,
  method text NOT NULL CHECK (method IN ('mpesa','emola','credit_card')),
  amount numeric(14,2) NOT NULL CHECK (amount > 0),
  currency char(3) NOT NULL DEFAULT 'MZN' CHECK (currency = 'MZN'),
  gateway_fee_rate numeric(7,6) NOT NULL CHECK (gateway_fee_rate >= 0 AND gateway_fee_rate < 1),
  gateway_fee_amount numeric(14,2) NOT NULL CHECK (gateway_fee_amount >= 0),
  seller_payout_amount numeric(14,2) NOT NULL CHECK (seller_payout_amount >= 0),
  checkout_url text,
  status text NOT NULL DEFAULT 'initiating'
    CHECK (status IN ('initiating','pending','paid','failed','duplicate_paid')),
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP INDEX IF EXISTS public.marketplace_one_live_payment_per_order_idx;
CREATE UNIQUE INDEX marketplace_one_live_payment_per_order_idx
  ON public.marketplace_payments(order_id)
  WHERE status IN ('initiating','pending');
CREATE INDEX IF NOT EXISTS marketplace_payments_buyer_created_idx
  ON public.marketplace_payments(buyer_user_id, created_at DESC);

ALTER TABLE public.marketplace_payments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Order parties view marketplace payments" ON public.marketplace_payments;
CREATE POLICY "Order parties view marketplace payments" ON public.marketplace_payments
  FOR SELECT TO authenticated USING (
    buyer_user_id = auth.uid() OR seller_user_id = auth.uid()
  );

REVOKE ALL ON public.marketplace_payments FROM anon, authenticated;
GRANT SELECT ON public.marketplace_payments TO authenticated;

CREATE TABLE IF NOT EXISTS public.marketplace_payouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.marketplace_orders(id) ON DELETE RESTRICT,
  reference text NOT NULL UNIQUE CHECK (reference ~ '^[A-Za-z0-9]{1,30}$'),
  provider_payout_id text UNIQUE,
  method text NOT NULL CHECK (method IN ('mpesa','emola','mkesh')),
  amount numeric(14,2) NOT NULL CHECK (amount > 0),
  status text NOT NULL DEFAULT 'initiating' CHECK (status IN ('initiating','processing','paid','failed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.marketplace_payouts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Sellers view their marketplace payouts" ON public.marketplace_payouts;
CREATE POLICY "Sellers view their marketplace payouts" ON public.marketplace_payouts
  FOR SELECT TO authenticated USING (
    EXISTS (
      SELECT 1 FROM public.marketplace_orders o
      WHERE o.id = order_id AND o.seller_user_id = auth.uid()
    )
  );

REVOKE ALL ON public.marketplace_payouts FROM anon, authenticated;
GRANT SELECT ON public.marketplace_payouts TO authenticated;

CREATE TABLE IF NOT EXISTS public.marketplace_payout_reconciliations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.marketplace_orders(id) ON DELETE RESTRICT,
  payout_id uuid NOT NULL REFERENCES public.marketplace_payouts(id) ON DELETE RESTRICT,
  reconciled_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  provider_status text NOT NULL CHECK (provider_status IN ('confirmed_failed','not_found')),
  note text NOT NULL CHECK (char_length(note) BETWEEN 10 AND 500),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.marketplace_payout_reconciliations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.marketplace_payout_reconciliations FROM PUBLIC, anon, authenticated;

DROP FUNCTION IF EXISTS public.marketplace_start_payment(uuid,text,text,numeric);

CREATE OR REPLACE FUNCTION public.marketplace_start_payment(
  p_order_id uuid,
  p_buyer_user_id uuid,
  p_method text,
  p_reference text,
  p_fee_rate numeric
)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,auth AS $$
DECLARE
  v_order public.marketplace_orders%ROWTYPE;
  v_payment_id uuid;
  v_fee_amount numeric(14,2);
BEGIN
  IF p_buyer_user_id IS NULL THEN RAISE EXCEPTION 'Comprador inválido'; END IF;
  IF p_method IS NULL OR p_method NOT IN ('mpesa','emola','credit_card') THEN RAISE EXCEPTION 'Método de pagamento inválido'; END IF;
  IF p_reference IS NULL OR p_reference !~ '^[A-Za-z0-9]{1,50}$' THEN RAISE EXCEPTION 'Referência de pagamento inválida'; END IF;
  IF p_fee_rate IS NULL OR p_fee_rate < 0 OR p_fee_rate >= 1 THEN RAISE EXCEPTION 'Taxa de processamento inválida'; END IF;

  SELECT * INTO v_order FROM public.marketplace_orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND OR v_order.buyer_user_id <> p_buyer_user_id THEN RAISE EXCEPTION 'Pedido não encontrado ou sem permissão'; END IF;
  IF v_order.status <> 'accepted' THEN RAISE EXCEPTION 'O vendedor deve aceitar o pedido antes do pagamento'; END IF;
  IF v_order.currency <> 'MZN' THEN RAISE EXCEPTION 'O pagamento online está disponível apenas para pedidos em MZN'; END IF;
  IF v_order.payment_status = 'paid' THEN RAISE EXCEPTION 'Este pedido já está pago'; END IF;

  IF v_order.payment_status IN ('initiating','pending') THEN
    SELECT id INTO v_payment_id FROM public.marketplace_payments
    WHERE order_id = p_order_id AND status IN ('initiating','pending')
    ORDER BY created_at DESC LIMIT 1;
    IF v_payment_id IS NOT NULL THEN RETURN v_payment_id; END IF;
    RAISE EXCEPTION 'Já existe um pagamento em processamento para este pedido';
  END IF;

  v_fee_amount := round(v_order.total * p_fee_rate, 2);
  IF v_order.total-v_fee_amount <= 0 THEN RAISE EXCEPTION 'O valor líquido para o vendedor deve ser superior a zero'; END IF;
  INSERT INTO public.marketplace_payments (
    order_id,buyer_user_id,seller_user_id,reference,method,amount,currency,
    gateway_fee_rate,gateway_fee_amount,seller_payout_amount
  ) VALUES (
    p_order_id,v_order.buyer_user_id,v_order.seller_user_id,p_reference,p_method,v_order.total,v_order.currency,
    p_fee_rate,v_fee_amount,v_order.total-v_fee_amount
  ) RETURNING id INTO v_payment_id;

  UPDATE public.marketplace_orders SET payment_status='initiating',updated_at=now() WHERE id=p_order_id;
  RETURN v_payment_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.marketplace_process_payment_event(
  p_reference text,
  p_provider_payment_id text,
  p_amount numeric,
  p_event text
)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE
  v_payment public.marketplace_payments%ROWTYPE;
  v_order public.marketplace_orders%ROWTYPE;
  v_duplicate boolean;
  v_existing_payout_amount numeric(14,2);
BEGIN
  IF p_event IS NULL OR p_event NOT IN ('payment.success','payment.failed') THEN RAISE EXCEPTION 'Evento de pagamento desconhecido'; END IF;
  SELECT * INTO v_payment FROM public.marketplace_payments WHERE reference=p_reference FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Referência de pagamento não encontrada'; END IF;
  IF p_provider_payment_id IS NULL OR btrim(p_provider_payment_id)='' THEN RAISE EXCEPTION 'Identificador do pagamento inválido'; END IF;
  IF p_amount IS NULL OR p_amount<=0 OR abs(v_payment.amount-p_amount) > 0.01 THEN RAISE EXCEPTION 'O valor do pagamento não corresponde ao pedido'; END IF;
  IF v_payment.provider_payment_id IS NOT NULL AND v_payment.provider_payment_id <> p_provider_payment_id THEN
    RAISE EXCEPTION 'O identificador do pagamento não corresponde';
  END IF;

  SELECT * INTO v_order FROM public.marketplace_orders WHERE id=v_payment.order_id FOR UPDATE;
  IF p_event='payment.success' THEN
    IF v_payment.status IN ('paid','duplicate_paid') THEN RETURN v_payment.status; END IF;
    SELECT p.seller_payout_amount INTO v_existing_payout_amount
    FROM public.marketplace_payments p
    WHERE p.order_id=v_payment.order_id AND p.id<>v_payment.id AND p.status='paid'
    ORDER BY p.paid_at DESC LIMIT 1;
    v_duplicate := FOUND;
    UPDATE public.marketplace_payments
    SET provider_payment_id=p_provider_payment_id,
        status=CASE WHEN v_duplicate THEN 'duplicate_paid' ELSE 'paid' END,
        paid_at=now(),updated_at=now()
    WHERE id=v_payment.id;
    UPDATE public.marketplace_orders
    SET payment_status='paid',
        payout_amount=CASE WHEN v_duplicate THEN COALESCE(v_order.payout_amount,v_existing_payout_amount) ELSE v_payment.seller_payout_amount END,
        updated_at=now()
    WHERE id=v_payment.order_id;
    RETURN CASE WHEN v_duplicate THEN 'duplicate_paid' ELSE 'paid' END;
  END IF;

  IF v_payment.status IN ('initiating','pending') THEN
    UPDATE public.marketplace_payments
    SET provider_payment_id=p_provider_payment_id,status='failed',updated_at=now()
    WHERE id=v_payment.id;
    IF NOT EXISTS (
      SELECT 1 FROM public.marketplace_payments p
      WHERE p.order_id=v_payment.order_id AND p.id<>v_payment.id AND p.status IN ('initiating','pending','paid')
    ) THEN
      UPDATE public.marketplace_orders SET payment_status='failed',updated_at=now() WHERE id=v_payment.order_id;
    END IF;
  END IF;
  RETURN 'failed';
END;
$$;

CREATE OR REPLACE FUNCTION public.marketplace_prepare_payout(p_order_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE
  v_order public.marketplace_orders%ROWTYPE;
  v_profile public.marketplace_seller_payout_profiles%ROWTYPE;
  v_payment public.marketplace_payments%ROWTYPE;
  v_payout_id uuid;
  v_reference text;
  v_attempt integer;
BEGIN
  SELECT * INTO v_order FROM public.marketplace_orders WHERE id=p_order_id FOR UPDATE;
  IF NOT FOUND OR v_order.status <> 'completed' OR v_order.payment_status <> 'paid' THEN
    RAISE EXCEPTION 'O pedido ainda não está elegível para levantamento';
  END IF;
  IF v_order.payout_status NOT IN ('pending','needs_setup') THEN
    RAISE EXCEPTION 'O levantamento já está em processamento ou foi concluído';
  END IF;

  SELECT * INTO v_profile FROM public.marketplace_seller_payout_profiles WHERE tenant_id=v_order.seller_tenant_id;
  IF NOT FOUND THEN
    UPDATE public.marketplace_orders SET payout_status='needs_setup',updated_at=now() WHERE id=p_order_id;
    RETURN jsonb_build_object('status','needs_setup');
  END IF;

  SELECT * INTO v_payment FROM public.marketplace_payments
  WHERE order_id=p_order_id AND status='paid'
  ORDER BY paid_at DESC LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'Não foi encontrado um pagamento confirmado para o pedido'; END IF;

  v_attempt := v_order.payout_attempt + 1;
  IF v_attempt > 99 THEN RAISE EXCEPTION 'Limite de tentativas de levantamento atingido'; END IF;
  v_reference := 'P' || substr(replace(p_order_id::text,'-',''),1,27) || lpad(v_attempt::text,2,'0');

  INSERT INTO public.marketplace_payouts(order_id,reference,method,amount,status)
  VALUES (p_order_id,v_reference,v_profile.method,v_payment.seller_payout_amount,'initiating')
  RETURNING id INTO v_payout_id;

  UPDATE public.marketplace_orders
  SET payout_status='processing',payout_reference=v_reference,payout_amount=v_payment.seller_payout_amount,
      payout_attempt=v_attempt,updated_at=now()
  WHERE id=p_order_id;

  RETURN jsonb_build_object(
    'status','initiating','payout_id',v_payout_id,'reference',v_reference,
    'amount',v_payment.seller_payout_amount,'method',v_profile.method,
    'phone',v_profile.phone,'holder',v_profile.account_holder
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.marketplace_process_payout_event(
  p_reference text,
  p_provider_payout_id text,
  p_amount numeric,
  p_event text
)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE
  v_order_id uuid;
  v_order public.marketplace_orders%ROWTYPE;
  v_payout public.marketplace_payouts%ROWTYPE;
BEGIN
  IF p_event IS NULL OR p_event NOT IN ('payout.success','payout.failed') THEN RAISE EXCEPTION 'Evento de levantamento desconhecido'; END IF;
  SELECT order_id INTO v_order_id FROM public.marketplace_payouts WHERE reference=p_reference;
  IF NOT FOUND THEN RAISE EXCEPTION 'Referência de levantamento não encontrada'; END IF;
  SELECT * INTO v_order FROM public.marketplace_orders WHERE id=v_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Pedido do levantamento não encontrado'; END IF;
  SELECT * INTO v_payout FROM public.marketplace_payouts WHERE reference=p_reference FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Referência de levantamento não encontrada'; END IF;
  IF p_provider_payout_id IS NULL OR btrim(p_provider_payout_id)='' THEN RAISE EXCEPTION 'Identificador do levantamento inválido'; END IF;
  IF p_amount IS NULL OR p_amount<=0 OR abs(v_payout.amount-p_amount) > 0.01 THEN RAISE EXCEPTION 'O valor do levantamento não corresponde'; END IF;
  IF v_payout.provider_payout_id IS NOT NULL AND v_payout.provider_payout_id <> p_provider_payout_id THEN
    RAISE EXCEPTION 'O identificador do levantamento não corresponde';
  END IF;
  IF v_payout.status='paid' THEN RETURN 'paid'; END IF;
  IF v_payout.status='failed' AND p_event='payout.failed' THEN RETURN 'failed'; END IF;

  IF p_event='payout.success' THEN
    UPDATE public.marketplace_payouts
    SET provider_payout_id=p_provider_payout_id,status='paid',updated_at=now()
    WHERE id=v_payout.id;
    UPDATE public.marketplace_orders
    SET payout_status='paid',updated_at=now()
    WHERE id=v_payout.order_id AND payout_reference=p_reference;
    RETURN 'paid';
  END IF;

  UPDATE public.marketplace_payouts
  SET provider_payout_id=p_provider_payout_id,status='failed',updated_at=now()
  WHERE id=v_payout.id;
  UPDATE public.marketplace_orders
  SET payout_status='failed',updated_at=now()
  WHERE id=v_payout.order_id AND payout_reference=p_reference;
  RETURN 'failed';
END;
$$;

CREATE OR REPLACE FUNCTION public.marketplace_reconcile_failed_payout(
  p_order_id uuid,
  p_reconciled_by uuid,
  p_provider_status text,
  p_note text
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE
  v_order public.marketplace_orders%ROWTYPE;
  v_payout public.marketplace_payouts%ROWTYPE;
BEGIN
  IF p_reconciled_by IS NULL THEN RAISE EXCEPTION 'Administrador inválido'; END IF;
  IF p_provider_status IS NULL OR p_provider_status NOT IN ('confirmed_failed','not_found') THEN
    RAISE EXCEPTION 'Confirme que a PaySuite não pagou este levantamento';
  END IF;
  IF p_note IS NULL OR char_length(trim(p_note)) NOT BETWEEN 10 AND 500 THEN
    RAISE EXCEPTION 'Registe uma nota de reconciliação entre 10 e 500 caracteres';
  END IF;

  SELECT * INTO v_order FROM public.marketplace_orders WHERE id=p_order_id FOR UPDATE;
  IF NOT FOUND OR v_order.status <> 'completed' OR v_order.payout_status <> 'failed' THEN
    RAISE EXCEPTION 'O pedido não tem um levantamento falhado elegível para reconciliação';
  END IF;

  SELECT * INTO v_payout
  FROM public.marketplace_payouts
  WHERE order_id=p_order_id AND reference=v_order.payout_reference
  FOR UPDATE;
  IF NOT FOUND OR v_payout.status <> 'failed' THEN
    RAISE EXCEPTION 'O estado final do levantamento ainda não está confirmado';
  END IF;

  INSERT INTO public.marketplace_payout_reconciliations (
    order_id,payout_id,reconciled_by,provider_status,note
  ) VALUES (
    p_order_id,v_payout.id,p_reconciled_by,p_provider_status,trim(p_note)
  );
  UPDATE public.marketplace_orders
  SET payout_status='needs_setup',updated_at=now()
  WHERE id=p_order_id;

  RETURN jsonb_build_object('status','needs_setup');
END;
$$;

CREATE OR REPLACE FUNCTION public.marketplace_update_order(p_order_id uuid,p_status text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,auth AS $$
DECLARE
  v_order public.marketplace_orders%ROWTYPE;
  v_is_buyer boolean;
  v_is_seller boolean;
  v_buyer_done boolean;
  v_seller_done boolean;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Inicie sessão'; END IF;
  SELECT * INTO v_order FROM public.marketplace_orders WHERE id=p_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Pedido não encontrado'; END IF;
  v_is_buyer := v_order.buyer_user_id=auth.uid();
  v_is_seller := v_order.seller_user_id=auth.uid();
  IF NOT v_is_buyer AND NOT v_is_seller THEN RAISE EXCEPTION 'Sem permissão para alterar este pedido'; END IF;

  IF v_order.status='pending' AND p_status='cancelled' AND v_is_buyer THEN
    UPDATE public.marketplace_orders SET status='cancelled',updated_at=now(),resolved_at=now() WHERE id=p_order_id;
    UPDATE public.marketplace_listings
    SET quantity=quantity+v_order.quantity,status=CASE WHEN status='sold' THEN 'active' ELSE status END,updated_at=now()
    WHERE id=v_order.listing_id;
  ELSIF v_order.status='pending' AND p_status='rejected' AND v_is_seller THEN
    UPDATE public.marketplace_orders SET status='rejected',updated_at=now(),resolved_at=now() WHERE id=p_order_id;
    UPDATE public.marketplace_listings
    SET quantity=quantity+v_order.quantity,status=CASE WHEN status='sold' THEN 'active' ELSE status END,updated_at=now()
    WHERE id=v_order.listing_id;
  ELSIF v_order.status='pending' AND p_status='accepted' AND v_is_seller THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.marketplace_seller_payout_profiles WHERE tenant_id=v_order.seller_tenant_id
    ) THEN RAISE EXCEPTION 'Configure os dados privados de recebimento em Os meus anúncios antes de aceitar pedidos'; END IF;
    UPDATE public.marketplace_orders SET status='accepted',updated_at=now() WHERE id=p_order_id;
  ELSIF v_order.status='accepted' AND p_status='completed' AND (v_is_buyer OR v_is_seller) THEN
    IF v_order.payment_status <> 'paid' THEN RAISE EXCEPTION 'O pedido deve estar pago antes de confirmar a conclusão'; END IF;
    v_buyer_done := v_order.buyer_completed_at IS NOT NULL OR v_is_buyer;
    v_seller_done := v_order.seller_completed_at IS NOT NULL OR v_is_seller;
    UPDATE public.marketplace_orders
    SET buyer_completed_at=CASE WHEN v_is_buyer THEN COALESCE(buyer_completed_at,now()) ELSE buyer_completed_at END,
        seller_completed_at=CASE WHEN v_is_seller THEN COALESCE(seller_completed_at,now()) ELSE seller_completed_at END,
        status=CASE WHEN v_buyer_done AND v_seller_done THEN 'completed' ELSE status END,
        payout_status=CASE WHEN v_buyer_done AND v_seller_done THEN 'pending' ELSE payout_status END,
        resolved_at=CASE WHEN v_buyer_done AND v_seller_done THEN now() ELSE resolved_at END,
        updated_at=now()
    WHERE id=p_order_id;
  ELSE
    RAISE EXCEPTION 'Transição de estado não permitida';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.marketplace_start_payment(uuid,uuid,text,text,numeric) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.marketplace_process_payment_event(text,text,numeric,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.marketplace_prepare_payout(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.marketplace_process_payout_event(text,text,numeric,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.marketplace_reconcile_failed_payout(uuid,uuid,text,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.marketplace_update_order(uuid,text) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.marketplace_start_payment(uuid,uuid,text,text,numeric) TO service_role;
GRANT EXECUTE ON FUNCTION public.marketplace_process_payment_event(text,text,numeric,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.marketplace_prepare_payout(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.marketplace_process_payout_event(text,text,numeric,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.marketplace_reconcile_failed_payout(uuid,uuid,text,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.marketplace_update_order(uuid,text) TO authenticated;
