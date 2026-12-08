'use client'

import Link from 'next/link'
import { FormEvent, useState } from 'react'
import { useRouter } from 'next/navigation'
import { getSupabaseClient, isSupabaseNetworkError } from '@/lib/supabase/client'

export default function RegisterPage() {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage(''); setError('')
    const form = new FormData(event.currentTarget)
    const email = String(form.get('email') || '').trim().toLowerCase()
    const password = String(form.get('password') || '')
    if (password.length < 10) { setBusy(false); setError('A palavra-passe deve ter pelo menos 10 caracteres.'); return }
    try {
      const supabase = getSupabaseClient()
      const { data, error: signupError } = await supabase.auth.signUp({
        email,
        password,
        options: { data: {
          full_name: String(form.get('full_name') || '').trim(),
          organization_name: String(form.get('organization_name') || '').trim(),
          farm_name: String(form.get('farm_name') || '').trim(),
          farm_location: String(form.get('farm_location') || '').trim(),
          phone: String(form.get('phone') || '').trim(),
        } },
      })
      if (signupError) {
        setError(
          isSupabaseNetworkError(signupError)
            ? 'Não foi possível ligar ao servidor de autenticação. Verifique a sua ligação à internet e tente novamente.'
            : signupError.message
        )
        return
      }
      if (data.session) router.replace('/dashboard')
      else setMessage('Conta criada. Confirme o endereço de email através do link enviado para concluir a inscrição.')
    } catch (err) {
      setError(
        isSupabaseNetworkError(err)
          ? 'Não foi possível ligar ao servidor de autenticação. Verifique a sua ligação à internet e tente novamente.'
          : 'Ocorreu um erro ao criar a conta. Tente novamente.'
      )
    } finally {
      setBusy(false)
    }
  }

  const field = 'w-full rounded-lg border border-[#E3E9F5] bg-white px-3 py-2.5 text-sm text-[#3A4256] outline-none focus:border-primary focus:ring-2 focus:ring-primary/20'
  return <main className="h-screen overflow-y-auto bg-background px-4 py-8 text-foreground">
    <div className="mx-auto max-w-2xl rounded-[20px] bg-white p-6 shadow-card sm:p-9">
      <Link href="/" className="text-sm font-semibold text-brand-ink">← HULA Agro</Link>
      <h1 className="mt-5 text-2xl font-bold">Inscreva o seu aviário</h1>
      <p className="mt-2 text-sm text-[#6B7488]">Crie a conta da sua exploração e comece o período de avaliação. A base de dados será criada automaticamente após confirmar a inscrição.</p>
      <form onSubmit={submit} className="mt-6 grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-medium">Seu nome<input className={`${field} mt-1`} name="full_name" required autoComplete="name" /></label>
        <label className="text-sm font-medium">Telefone<input className={`${field} mt-1`} name="phone" autoComplete="tel" /></label>
        <label className="text-sm font-medium sm:col-span-2">Nome da empresa / organização<input className={`${field} mt-1`} name="organization_name" required autoComplete="organization" /></label>
        <label className="text-sm font-medium">Nome do aviário<input className={`${field} mt-1`} name="farm_name" required /></label>
        <label className="text-sm font-medium">Localização<input className={`${field} mt-1`} name="farm_location" /></label>
        <label className="text-sm font-medium sm:col-span-2">Email<input className={`${field} mt-1`} name="email" type="email" required autoComplete="email" /></label>
        <label className="text-sm font-medium sm:col-span-2">Palavra-passe<input className={`${field} mt-1`} name="password" type="password" minLength={10} required autoComplete="new-password" /><span className="mt-1 block text-xs font-normal text-[#6B7488]">Mínimo de 10 caracteres.</span></label>
        {error && <p role="alert" className="sm:col-span-2 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {message && <p role="status" className="sm:col-span-2 rounded-lg bg-green-50 p-3 text-sm text-green-800">{message}</p>}
        <button disabled={busy} className="rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-50 sm:col-span-2">{busy ? 'A criar conta…' : 'Criar conta e iniciar avaliação'}</button>
      </form>
      <p className="mt-5 text-center text-sm text-[#6B7488]">Já tem conta? <Link className="font-semibold text-brand-ink underline" href="/entrar">Entrar</Link></p>
    </div>
  </main>
}
