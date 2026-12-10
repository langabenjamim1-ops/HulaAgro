'use client'

import { FormEvent, useEffect, useState } from 'react'
import { KeyRound, Truck, X } from 'lucide-react'

interface AccountInfo {
  has_client_account: boolean
  account_label: string | null
  api_host: string
  token_preview: string | null
  is_active: boolean
  has_system_fallback: boolean
  migration_required?: boolean
}

export default function FleetAccountBar() {
  const [account, setAccount] = useState<AccountInfo | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [label, setLabel] = useState('')
  const [host, setHost] = useState('https://hst-api.wialon.com')
  const [token, setToken] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function loadAccount() {
    const res = await fetch('/api/environment/wialon/account?purpose=fleet', { cache: 'no-store' }).catch(() => null)
    if (!res || !res.ok) return
    const data = await res.json().catch(() => null)
    if (data) setAccount(data)
  }

  useEffect(() => {
    void loadAccount()
  }, [])

  function openModal() {
    setLabel(account?.account_label || '')
    setHost(account?.api_host || 'https://hst-api.wialon.com')
    setToken('')
    setError('')
    setModalOpen(true)
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    try {
      setSaving(true)
      const response = await fetch('/api/environment/wialon/account', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          purpose: 'fleet',
          account_label: label.trim() || null,
          api_host: host.trim() || 'https://hst-api.wialon.com',
          wialon_token: token.trim() || undefined,
          is_active: true,
        }),
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(payload?.error || 'Falha ao guardar conta da frota.')
      setModalOpen(false)
      await loadAccount()
      window.location.reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao guardar conta.')
    } finally {
      setSaving(false)
    }
  }

  async function handleRemove() {
    try {
      setSaving(true)
      const response = await fetch('/api/environment/wialon/account?purpose=fleet', { method: 'DELETE' })
      if (!response.ok) throw new Error('Falha ao remover conta da frota.')
      setModalOpen(false)
      await loadAccount()
      window.location.reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao remover conta.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <div className="flex flex-col justify-between gap-3 rounded-[20px] border border-[#E5E8E2] bg-white p-4 shadow-card sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <span className="rounded-xl bg-[#F1F3EB] p-2.5 text-[#53602E]">
            <Truck className="h-5 w-5" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-bold text-[#292F29]">
                {account?.has_client_account
                  ? account.account_label || 'Conta de Frota (Viaturas)'
                  : account?.has_system_fallback
                    ? 'Conta padrão da frota'
                    : 'Conta de frota não configurada'}
              </p>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  account?.has_client_account
                    ? 'bg-emerald-50 text-emerald-700'
                    : account?.has_system_fallback
                      ? 'bg-[#F1F3EB] text-[#53602E]'
                      : 'bg-slate-100 text-slate-600'
                }`}
              >
                {account?.has_client_account
                  ? 'Conta própria de viaturas'
                  : account?.has_system_fallback
                    ? 'Conta padrão'
                    : 'Sem ligação'}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[#737B72]">
              Conta exclusiva para rastreamento de viaturas (segregada da conta de sensores de Ambiência dos galpões).
              {account?.token_preview ? ` • Token: ${account.token_preview}` : ''}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={openModal}
          className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-[#E5E8E2] px-3.5 py-2 text-xs font-semibold text-[#53602E] hover:bg-[#F1F3EB]"
        >
          <KeyRound className="h-3.5 w-3.5 text-[#53602E]" />
          {account?.has_client_account ? 'Alterar conta da frota' : 'Configurar conta da frota'}
        </button>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-[20px] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#E5E8E2] pb-4">
              <div>
                <h2 className="text-lg font-bold text-[#292F29]">Conta de rastreamento da frota</h2>
                <p className="mt-0.5 text-xs text-[#737B72]">
                  Esta conta é usada apenas para viaturas, motoristas, rotas e geocercas — separada da conta de sensores dos galpões.
                </p>
              </div>
              <button type="button" onClick={() => setModalOpen(false)} aria-label="Fechar" className="rounded-lg p-1.5 text-[#737B72] hover:bg-[#EDF2E8]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="mt-5 space-y-4">
              <label className="block text-sm font-medium text-[#292F29]">
                Identificação da conta (opcional)
                <input
                  type="text"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="Ex: Frota Viaturas - HULA Agro"
                  className="mt-1 w-full rounded-lg border border-[#E5E8E2] px-3 py-2 text-sm outline-none focus:border-[#53602E]"
                />
              </label>
              <label className="block text-sm font-medium text-[#292F29]">
                Servidor / API Host
                <input
                  type="url"
                  required
                  value={host}
                  onChange={(e) => setHost(e.target.value)}
                  placeholder="https://hst-api.wialon.com"
                  className="mt-1 w-full rounded-lg border border-[#E5E8E2] px-3 py-2 text-sm outline-none focus:border-[#53602E]"
                />
              </label>
              <label className="block text-sm font-medium text-[#292F29]">
                Token de acesso {account?.has_client_account ? `(atual: ${account.token_preview})` : ''}
                <input
                  type="password"
                  required={!account?.has_client_account}
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder={account?.has_client_account ? 'Deixe vazio para manter o atual' : 'Cole o token da conta de viaturas'}
                  className="mt-1 w-full rounded-lg border border-[#E5E8E2] px-3 py-2 text-sm outline-none focus:border-[#53602E]"
                />
              </label>
              {error && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-700">{error}</p>}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                {account?.has_client_account ? (
                  <button type="button" disabled={saving} onClick={() => void handleRemove()} className="rounded-xl border border-red-200 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50">
                    Remover conta
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex gap-2">
                  <button type="button" onClick={() => setModalOpen(false)} className="rounded-xl border border-[#E5E8E2] px-4 py-2 text-sm font-semibold text-[#737B72] hover:bg-[#EDF2E8]">
                    Cancelar
                  </button>
                  <button type="submit" disabled={saving} className="rounded-lg bg-[#53602E] px-5 py-2 text-sm font-semibold text-white hover:bg-[#3D4A2C] disabled:opacity-60">
                    {saving ? 'A validar…' : 'Testar e guardar'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  )
}
