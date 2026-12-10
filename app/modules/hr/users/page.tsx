'use client'

import { FormEvent, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { BriefcaseBusiness, ChevronLeft, Edit2, Phone, Search, ShieldCheck, X } from 'lucide-react'
import PageHeader from '@/components/common/page-header'

interface UserProfile {
  id: string
  full_name?: string | null
  role?: string | null
  phone?: string | null
  created_at?: string | null
}

const ROLE_LABELS: Record<string, string> = {
  owner: 'Proprietário',
  admin: 'Administrador',
  manager: 'Gestor',
  veterinarian: 'Veterinário',
  operator: 'Operador',
  viewer: 'Consulta',
  user: 'Utilizador',
  platform_admin: 'Admin. Plataforma',
}

export default function UsersPage() {
  const [users, setUsers] = useState<UserProfile[]>([])
  const [currentUserId, setCurrentUserId] = useState('')
  const [currentRole, setCurrentRole] = useState('')
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [search, setSearch] = useState('')

  const [editing, setEditing] = useState<UserProfile | null>(null)
  const [fullName, setFullName] = useState('')
  const [phone, setPhone] = useState('')
  const [role, setRole] = useState('user')
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    void fetchUsers()
  }, [])

  async function fetchUsers() {
    try {
      setLoading(true)
      setLoadError('')
      const response = await fetch('/api/hr/users', { cache: 'no-store' })
      const payload = await response.json()
      if (!response.ok) throw new Error(payload?.error || 'Não foi possível carregar os utilizadores.')
      setUsers(Array.isArray(payload.users) ? payload.users : [])
      setCurrentUserId(payload.current_user_id || '')
      setCurrentRole(payload.current_role || '')
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Erro ao carregar utilizadores.')
      setUsers([])
    } finally {
      setLoading(false)
    }
  }

  function openEdit(u: UserProfile) {
    setEditing(u)
    setFullName(u.full_name || '')
    setPhone(u.phone || '')
    setRole(u.role || 'user')
    setFormError('')
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editing) return
    setFormError('')
    try {
      setSaving(true)
      const response = await fetch(`/api/hr/users/${editing.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          full_name: fullName.trim() || null,
          phone: phone.trim() || null,
          role,
        }),
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(payload?.error || 'Falha ao atualizar utilizador.')
      setEditing(null)
      await fetchUsers()
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erro ao atualizar utilizador.')
    } finally {
      setSaving(false)
    }
  }

  const canManageRoles = currentRole === 'owner' || currentRole === 'admin' || currentRole === 'platform_admin'

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return users
    return users.filter((u) =>
      [u.full_name, u.phone, ROLE_LABELS[u.role || ''] || u.role].filter(Boolean).join(' ').toLowerCase().includes(q)
    )
  }, [users, search])

  return (
    <div className="space-y-5 font-sans">
      <div>
        <Link href="/modules/hr" className="mb-2 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-ink hover:underline">
          <ChevronLeft className="h-4 w-4" />
          Voltar para Recursos humanos
        </Link>
        <PageHeader title="Utilizadores e acessos" description="Consulte as contas associadas à organização e gerencie funções de acesso." />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#737B72]">
            <span>Contas na organização</span>
            <BriefcaseBusiness className="h-4 w-4 text-[#34472D]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#292F29]">{users.length}</p>
        </div>
        <div className="rounded-[20px] bg-white p-4 shadow-card">
          <div className="flex items-center justify-between text-xs font-semibold text-[#737B72]">
            <span>Seu perfil de acesso</span>
            <ShieldCheck className="h-4 w-4 text-[#34472D]" />
          </div>
          <p className="mt-2 text-xl font-bold text-[#292F29]">{ROLE_LABELS[currentRole] || currentRole || 'Utilizador'}</p>
        </div>
      </div>

      <div className="rounded-[20px] bg-white p-4 shadow-card">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#737B72]" />
          <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Pesquisar por nome, telefone ou função..." className="w-full rounded-xl border border-[#E5E8E2] bg-white py-2 pl-9 pr-3 text-sm text-[#292F29] outline-none focus:border-primary" />
        </div>
      </div>

      {loadError && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{loadError}</div>}

      {loading ? (
        <div className="rounded-[20px] bg-white p-10 text-center shadow-card text-sm text-[#737B72]">A carregar utilizadores…</div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((u) => (
            <article key={u.id} className="rounded-[20px] border border-[#E5E8E2] bg-white p-5 shadow-card">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-bold text-[#292F29]">
                    {u.full_name || 'Utilizador sem nome'}
                    {u.id === currentUserId ? ' (Você)' : ''}
                  </p>
                  <span className="mt-1 inline-flex rounded-full bg-[#EDF2E8] px-2.5 py-0.5 text-[11px] font-semibold text-[#292F29]">
                    {ROLE_LABELS[u.role || ''] || u.role || 'Utilizador'}
                  </span>
                </div>
                {(canManageRoles || u.id === currentUserId) && (
                  <button type="button" onClick={() => openEdit(u)} title="Editar utilizador" className="rounded-lg p-1.5 text-[#34472D] hover:bg-[#EDF2E8]">
                    <Edit2 className="h-4 w-4" />
                  </button>
                )}
              </div>
              {u.phone && (
                <p className="mt-3 flex items-center gap-1.5 text-xs text-[#737B72]">
                  <Phone className="h-3.5 w-3.5 text-[#34472D]" />
                  {u.phone}
                </p>
              )}
            </article>
          ))}
        </div>
      )}

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]">
          <div className="w-full max-w-md rounded-[20px] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-[#E5E8E2] pb-4">
              <h2 className="text-lg font-bold text-[#292F29]">Editar utilizador</h2>
              <button type="button" onClick={() => setEditing(null)} aria-label="Fechar" className="rounded-lg p-1.5 text-[#737B72] hover:bg-[#EDF2E8]"><X className="h-5 w-5" /></button>
            </div>
            <form onSubmit={handleSave} className="mt-5 space-y-4">
              <label className="block text-sm font-medium text-[#292F29]">
                Nome completo
                <input type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} className="mt-1 w-full rounded-xl border border-[#E5E8E2] px-3 py-2 text-sm outline-none focus:border-primary" />
              </label>
              <label className="block text-sm font-medium text-[#292F29]">
                Telefone
                <input type="text" value={phone} onChange={(e) => setPhone(e.target.value)} className="mt-1 w-full rounded-xl border border-[#E5E8E2] px-3 py-2 text-sm outline-none focus:border-primary" />
              </label>
              {canManageRoles && (
                <label className="block text-sm font-medium text-[#292F29]">
                  Função de acesso
                  <select value={role} onChange={(e) => setRole(e.target.value)} className="mt-1 w-full rounded-xl border border-[#E5E8E2] bg-white px-3 py-2 text-sm outline-none focus:border-primary">
                    <option value="owner">Proprietário</option>
                    <option value="admin">Administrador</option>
                    <option value="manager">Gestor</option>
                    <option value="veterinarian">Veterinário</option>
                    <option value="operator">Operador</option>
                    <option value="viewer">Consulta</option>
                    <option value="user">Utilizador</option>
                  </select>
                </label>
              )}
              {formError && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-700">{formError}</p>}
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditing(null)} className="rounded-xl border border-[#E5E8E2] px-4 py-2 text-sm font-semibold text-[#737B72] hover:bg-[#EDF2E8]">Cancelar</button>
                <button type="submit" disabled={saving} className="rounded-xl bg-primary px-5 py-2 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-60">{saving ? 'A guardar…' : 'Guardar'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
