-- Marketplace buyer/seller contact features. Apply after 002_marketplace.sql.

ALTER TABLE public.marketplace_listings
  ADD COLUMN IF NOT EXISTS contact_phone text
  CHECK (contact_phone IS NULL OR char_length(contact_phone) <= 40);

CREATE TABLE IF NOT EXISTS public.marketplace_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.marketplace_orders(id) ON DELETE CASCADE,
  sender_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  content text NOT NULL CHECK (char_length(content) BETWEEN 1 AND 2000),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS marketplace_messages_order_created_idx
  ON public.marketplace_messages(order_id, created_at);

ALTER TABLE public.marketplace_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Order participants view marketplace messages" ON public.marketplace_messages;
CREATE POLICY "Order participants view marketplace messages" ON public.marketplace_messages
  FOR SELECT TO authenticated USING (
    EXISTS (
      SELECT 1
      FROM public.marketplace_orders o
      WHERE o.id = order_id
        AND (o.buyer_user_id = auth.uid() OR o.seller_user_id = auth.uid())
    )
  );

DROP POLICY IF EXISTS "Active order participants send marketplace messages" ON public.marketplace_messages;
CREATE POLICY "Active order participants send marketplace messages" ON public.marketplace_messages
  FOR INSERT TO authenticated WITH CHECK (
    sender_user_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.marketplace_orders o
      WHERE o.id = order_id
        AND (o.buyer_user_id = auth.uid() OR o.seller_user_id = auth.uid())
        AND o.status IN ('pending', 'accepted')
    )
  );

REVOKE ALL ON public.marketplace_messages FROM anon, authenticated;
GRANT SELECT, INSERT ON public.marketplace_messages TO authenticated;
