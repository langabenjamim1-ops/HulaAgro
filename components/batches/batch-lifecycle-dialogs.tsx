'use client'

import { useEffect, useState } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { invalidateClientData } from '@/lib/client-data'
import { LOSS_CAUSES, LOSS_TYPE_LABELS, formatNumber } from '@/lib/batches/labels'

// Ciclo de vida do lote (baixas, terminar, reabrir) vive em Gestão de lotes.
// O registo diário (ovos, ração, água, mortalidade do dia) vive em Produção.

export type LifecycleBatch = {
  id: string
  batch_code: string
  birds_count: number
  alive_count?: number
  start_date: string
}

const today = () => new Date().toISOString().slice(0, 10)
const field = 'w-full rounded-lg border border-[#E5E8E2] bg-white px-3 py-2.5 text-sm text-[#292F29]'
const label = 'space-y-1 text-sm font-medium text-[#737B72]'
const cancelBtn = 'rounded-lg border border-[#E5E8E2] px-4 py-2 text-sm font-semibold text-[#737B72] hover:bg-[#EDF2E8] disabled:opacity-60'
const primaryBtn = 'rounded-lg bg-[#34472D] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60'

async function readJson(response: Response) {
  return response.json().catch(() => ({})) as Promise<{ error?: string }>
}

/** Baixa extra de aves (mortalidade fora do registo diário, descarte, venda…). */
export function BatchLossDialog({ batch, onClose, onSaved }: { batch: LifecycleBatch | null; onClose: () => void; onSaved: (message: string) => void }) {
  const [loss, setLoss] = useState({ loss_type: 'mortality', quantity: '', loss_date: today(), cause: '', notes: '' })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (batch) { setLoss({ loss_type: 'mortality', quantity: '', loss_date: today(), cause: '', notes: '' }); setError('') }
  }, [batch])

  async function submit() {
    if (!batch) return
    setError('')
    const quantity = Number(loss.quantity)
    if (!Number.isInteger(quantity) || quantity <= 0) { setError('Indique uma quantidade inteira maior que 0.'); return }
    setSaving(true)
    try {
      const response = await fetch(`/api/batches/${batch.id}/losses`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...loss, quantity }),
      })
      const data = await readJson(response)
      if (!response.ok) throw new Error(data.error || 'Não foi possível registar a baixa.')
      invalidateClientData('/api/batches'); invalidateClientData('/api/losses'); invalidateClientData('/api/production')
      onSaved(`Baixa de ${formatNumber(quantity)} ${quantity === 1 ? 'ave registada' : 'aves registadas'} no lote ${batch.batch_code}.`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Falha ao registar a baixa.')
    } finally { setSaving(false) }
  }

  return <Dialog open={batch !== null} onOpenChange={(open) => { if (!open && !saving) onClose() }}>
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Registar baixa · {batch?.batch_code}</DialogTitle>
        <DialogDescription>Aves vivas agora: {formatNumber(batch?.alive_count ?? batch?.birds_count)}. A mortalidade do dia a dia regista-se em Produção.</DialogDescription>
      </DialogHeader>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={label}>Tipo<select className={field} value={loss.loss_type} onChange={(e) => setLoss({ ...loss, loss_type: e.target.value })}>{Object.entries(LOSS_TYPE_LABELS).map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></label>
        <label className={label}>Quantidade<input className={field} type="number" min={1} step={1} inputMode="numeric" value={loss.quantity} onChange={(e) => setLoss({ ...loss, quantity: e.target.value })} /></label>
        <label className={label}>Data<input className={field} type="date" max={today()} min={batch?.start_date?.slice(0, 10)} value={loss.loss_date} onChange={(e) => setLoss({ ...loss, loss_date: e.target.value })} /></label>
        <label className={label}>Causa<select className={field} value={loss.cause} onChange={(e) => setLoss({ ...loss, cause: e.target.value })}><option value="">Não indicada</option>{LOSS_CAUSES.map((cause) => <option key={cause} value={cause}>{cause}</option>)}</select></label>
        <label className={`${label} sm:col-span-2`}>Notas<textarea className={field} rows={2} value={loss.notes} onChange={(e) => setLoss({ ...loss, notes: e.target.value })} /></label>
      </div>
      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <DialogFooter>
        <button type="button" onClick={onClose} disabled={saving} className={cancelBtn}>Cancelar</button>
        <button type="button" onClick={() => void submit()} disabled={saving} className={primaryBtn}>{saving ? 'A guardar…' : 'Registar baixa'}</button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
}

/** Terminar um lote (com data de término) ou reabri-lo. */
export function BatchStatusDialog({ target, onClose, onSaved }: { target: { batch: LifecycleBatch; next: 'finished' | 'active' } | null; onClose: () => void; onSaved: (message: string) => void }) {
  const [date, setDate] = useState(today())
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => { if (target) { setDate(today()); setError('') } }, [target])

  const finishing = target?.next === 'finished'

  async function confirm() {
    if (!target) return
    if (finishing && !date) { setError('Indique a data de término.'); return }
    setSaving(true); setError('')
    try {
      const response = await fetch(`/api/batches/${target.batch.id}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(finishing ? { status: 'finished', end_date: date } : { status: 'active' }),
      })
      const data = await readJson(response)
      if (!response.ok) throw new Error(data.error || 'Não foi possível alterar o estado do lote.')
      invalidateClientData('/api/batches'); invalidateClientData('/api/production')
      onSaved(finishing ? `Lote ${target.batch.batch_code} terminado.` : `Lote ${target.batch.batch_code} reaberto.`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Falha ao alterar o estado do lote.')
    } finally { setSaving(false) }
  }

  return <Dialog open={target !== null} onOpenChange={(open) => { if (!open && !saving) onClose() }}>
    <DialogContent>
      <DialogHeader>
        <DialogTitle>{finishing ? 'Terminar lote' : 'Reabrir lote'} · {target?.batch.batch_code}</DialogTitle>
        <DialogDescription>
          {finishing
            ? 'Use no fim do ciclo, quando as aves forem vendidas ou descartadas. O lote passa a «Finalizado», deixa de aceitar registos e de entrar nas previsões. A produção e os custos já registados ficam guardados.'
            : 'O lote volta a «Ativo», a data de término é removida e volta a aceitar registos.'}
        </DialogDescription>
      </DialogHeader>
      {finishing && <label className={label}>Data de término<input className={`${field} sm:w-48`} type="date" max={today()} min={target?.batch.start_date?.slice(0, 10)} value={date} onChange={(e) => setDate(e.target.value)} /></label>}
      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <DialogFooter>
        <button type="button" onClick={onClose} disabled={saving} className={cancelBtn}>Cancelar</button>
        <button type="button" onClick={() => void confirm()} disabled={saving || (finishing && !date)} className={primaryBtn}>{saving ? 'A guardar…' : finishing ? 'Terminar lote' : 'Reabrir lote'}</button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
}
