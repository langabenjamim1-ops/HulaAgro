'use client'

import Link from 'next/link'
import { FormEvent, useState } from 'react'
import { useRouter } from 'next/navigation'
import { getSupabaseClient } from '@/lib/supabase/client'
import { ArrowLeft, LockKeyhole, ShieldCheck } from 'lucide-react'

export default function ResetPasswordPage() {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true); setError(''); setSuccess('')
    const form = new FormData(event.currentTarget)
    const password = String(form.get('password') || '')
    const confirmation = String(form.get('confirmation') || '')
    if (password.length < 10) { setError('A palavra-passe deve ter pelo menos 10 caracteres.'); setBusy(false); return }
    if (password !== confirmation) { setError('As palavras-passe não coincidem.'); setBusy(false); return }
    const { error: updateError } = await getSupabaseClient().auth.updateUser({ password })
    if (updateError) setError(updateError.message)
    else { setSuccess('Palavra-passe actualizada. Já pode entrar na sua conta.'); setTimeout(() => router.replace('/entrar'), 1600) }
    setBusy(false)
  }

  const field = 'w-full rounded-xl border border-[#dce4dc] bg-white px-4 py-3.5 text-sm text-[#1b3022] outline-none transition placeholder:text-[#9aa69b] focus:border-[#438653] focus:ring-4 focus:ring-[#438653]/10'
  return <main className="flex h-screen items-center justify-center overflow-y-auto bg-[#f4f7f2] p-5"><section className="w-full max-w-md rounded-[28px] bg-white p-7 shadow-[0_24px_90px_rgba(16,48,28,.12)] sm:p-10"><Link href="/entrar" className="inline-flex items-center gap-2 text-xs font-semibold text-[#6c7c6e]"><ArrowLeft size={15}/> Voltar ao login</Link><div className="mx-auto mt-8 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#eef6e9] text-[#24683d]"><LockKeyhole size={25}/></div><h1 className="mt-5 text-center text-2xl font-extrabold text-[#153923]">Criar nova palavra-passe</h1><p className="mt-2 text-center text-sm leading-6 text-[#7a887d]">Escolha uma palavra-passe segura para voltar a aceder ao Hula Agro.</p><form onSubmit={submit} className="mt-7 space-y-4"><label className="block text-xs font-semibold text-[#334638]">Nova palavra-passe<input className={`${field} mt-2`} name="password" type="password" minLength={10} required autoComplete="new-password" placeholder="Mínimo de 10 caracteres"/></label><label className="block text-xs font-semibold text-[#334638]">Confirmar palavra-passe<input className={`${field} mt-2`} name="confirmation" type="password" minLength={10} required autoComplete="new-password" placeholder="Repita a palavra-passe"/></label>{error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-xs text-red-700">{error}</p>}{success && <p role="status" className="rounded-xl bg-green-50 p-3 text-xs text-green-800">{success}</p>}<button disabled={busy} className="w-full rounded-xl bg-[#075b32] px-5 py-4 text-sm font-bold text-white transition hover:bg-[#08713c] disabled:opacity-60">{busy ? 'A actualizar…' : 'Actualizar palavra-passe'}</button></form><p className="mt-6 flex items-center justify-center gap-2 text-[11px] text-[#849087]"><ShieldCheck size={15} className="text-[#438653]"/> Ligação segura Hula Agro</p></section></main>
}
