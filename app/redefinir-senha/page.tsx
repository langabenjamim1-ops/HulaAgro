'use client'

import Link from 'next/link'
import { FormEvent, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, Eye, EyeOff, Leaf, LockKeyhole, ShieldCheck } from 'lucide-react'
import { getSupabaseClient, isSupabaseNetworkError } from '@/lib/supabase/client'

export default function ResetPasswordPage() {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setSuccess('')
    const form = new FormData(event.currentTarget)
    const password = String(form.get('password') || '')
    const confirmation = String(form.get('confirmation') || '')
    if (password.length < 10) {
      setError('A palavra-passe deve ter pelo menos 10 caracteres.')
      setBusy(false)
      return
    }
    if (password !== confirmation) {
      setError('As palavras-passe não coincidem.')
      setBusy(false)
      return
    }
    try {
      const { error: updateError } = await getSupabaseClient().auth.updateUser({ password })
      if (updateError) {
        setError(isSupabaseNetworkError(updateError) ? 'Não foi possível ligar ao servidor de autenticação.' : updateError.message)
        return
      }
      setSuccess('Palavra-passe actualizada com sucesso. Já pode entrar na sua conta.')
      window.setTimeout(() => router.replace('/entrar'), 1800)
    } catch (err) {
      setError(isSupabaseNetworkError(err) ? 'Não foi possível ligar ao servidor de autenticação.' : 'Não foi possível actualizar a palavra-passe.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f1f5ef] px-4 py-10 text-[#10271a]">
      <section className="w-full max-w-md rounded-[28px] bg-white p-7 shadow-[0_24px_70px_rgba(9,44,25,.12)] sm:p-10">
        <Link href="/" className="mx-auto flex w-fit flex-col items-center text-[#0a4d2d]"><Leaf className="h-10 w-10 fill-[#79c82c] text-[#79c82c]" /><strong className="mt-1 text-2xl font-extrabold tracking-[-.06em]">Hula Agro</strong><span className="text-[11px] text-[#7a857d]">Gestão Avícola Inteligente</span></Link>
        <div className="mt-8 text-center"><h1 className="text-2xl font-extrabold tracking-tight">Definir nova palavra-passe</h1><p className="mt-2 text-sm leading-6 text-[#7a857d]">Escolha uma palavra-passe segura para voltar a aceder à sua conta.</p></div>
        <form onSubmit={submit} className="mt-7 space-y-4">
          <label className="block text-sm font-bold">Nova palavra-passe<span className="relative mt-2 block"><LockKeyhole className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#39714f]" /><input name="password" type={showPassword ? 'text' : 'password'} minLength={10} required autoComplete="new-password" placeholder="Mínimo de 10 caracteres" className="h-12 w-full rounded-xl border border-[#dfe6df] pl-10 pr-11 text-sm outline-none focus:border-[#167345] focus:ring-4 focus:ring-[#167345]/10" /><button type="button" onClick={() => setShowPassword((value) => !value)} aria-label="Mostrar ou ocultar palavra-passe" className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#718078]">{showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button></span></label>
          <label className="block text-sm font-bold">Confirmar palavra-passe<input name="confirmation" type={showPassword ? 'text' : 'password'} minLength={10} required autoComplete="new-password" placeholder="Repita a palavra-passe" className="mt-2 h-12 w-full rounded-xl border border-[#dfe6df] px-4 text-sm outline-none focus:border-[#167345] focus:ring-4 focus:ring-[#167345]/10" /></label>
          {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-xs leading-5 text-red-700">{error}</p>}
          {success && <p role="status" className="rounded-xl bg-green-50 p-3 text-xs leading-5 text-green-800">{success}</p>}
          <button disabled={busy} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#075b34] text-sm font-bold text-white transition hover:bg-[#064a2c] disabled:opacity-60">{busy ? 'A actualizar…' : 'Actualizar palavra-passe'}{!busy && <ArrowRight className="h-4 w-4" />}</button>
        </form>
        <p className="mt-6 flex items-center justify-center gap-2 text-[11px] text-[#8b968e]"><ShieldCheck className="h-4 w-4 text-[#168044]" /> Ligação segura através do Supabase</p>
        <p className="mt-5 text-center text-xs text-[#7c887f]"><Link href="/entrar" className="font-bold text-[#08713b] hover:underline">Voltar ao início de sessão</Link></p>
      </section>
    </main>
  )
}
