'use client'

import Link from 'next/link'
import { FormEvent, useState } from 'react'
import { useRouter } from 'next/navigation'
import { getSupabaseClient, isSupabaseNetworkError } from '@/lib/supabase/client'

export default function LoginPage() {
  const router = useRouter()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError('')
    const form = new FormData(event.currentTarget)
    try {
      const { error: loginError } = await getSupabaseClient().auth.signInWithPassword({
        email: String(form.get('email') || '').trim(),
        password: String(form.get('password') || ''),
      })
      if (loginError) {
        setError(
          isSupabaseNetworkError(loginError)
            ? 'Não foi possível ligar ao servidor de autenticação. Verifique a sua ligação à internet e tente novamente.'
            : 'Email ou palavra-passe inválidos.'
        )
        return
      }
      router.replace('/dashboard'); router.refresh()
    } catch (err) {
      setError(
        isSupabaseNetworkError(err)
          ? 'Não foi possível ligar ao servidor de autenticação. Verifique a sua ligação à internet e tente novamente.'
          : 'Ocorreu um erro ao iniciar sessão. Tente novamente.'
      )
    } finally {
      setBusy(false)
    }
  }
  const field = 'w-full rounded-lg border border-[#E3E9F5] bg-white px-3 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20'
  return <main className="flex h-screen items-center justify-center overflow-y-auto bg-background px-4 py-8 text-foreground">
    <section className="w-full max-w-md rounded-[20px] bg-white p-7 shadow-card sm:p-9">
      <Link href="/" className="text-sm font-semibold text-brand-ink">← HULA Agro</Link>
      <h1 className="mt-5 text-2xl font-bold">Entrar no HULA Agro</h1>
      <p className="mt-2 text-sm text-[#6B7488]">Aceda à conta da sua exploração.</p>
      <form onSubmit={submit} className="mt-6 space-y-4">
        <label className="block text-sm font-medium">Email<input className={`${field} mt-1`} name="email" type="email" required autoComplete="email" /></label>
        <label className="block text-sm font-medium">Palavra-passe<input className={`${field} mt-1`} name="password" type="password" required autoComplete="current-password" /></label>
        {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <button disabled={busy} className="w-full rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-white hover:bg-brand-hover disabled:opacity-50">{busy ? 'A entrar…' : 'Entrar'}</button>
      </form>
      <p className="mt-5 text-center text-sm text-[#6B7488]">Novo cliente? <Link className="font-semibold text-brand-ink underline" href="/inscrever">Criar conta</Link></p>
    </section>
  </main>
}
