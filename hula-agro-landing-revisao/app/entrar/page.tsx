'use client'

import Link from 'next/link'
import { FormEvent, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, Check, Eye, EyeOff, Leaf, LockKeyhole, Mail, ShieldCheck, Sparkles, TrendingUp } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { getSupabaseClient, isSupabaseNetworkError } from '@/lib/supabase/client'

export default function LoginPage() {
  const router = useRouter()
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setNotice('')
    const form = new FormData(event.currentTarget)
    try {
      const { error: loginError } = await getSupabaseClient().auth.signInWithPassword({
        email: String(form.get('email') || '').trim(),
        password: String(form.get('password') || ''),
      })
      if (loginError) {
        setError(isSupabaseNetworkError(loginError)
          ? 'Não foi possível ligar ao servidor de autenticação. Verifique a sua ligação à internet e tente novamente.'
          : 'Email ou palavra-passe inválidos.')
        return
      }
      router.replace('/dashboard')
      router.refresh()
    } catch (err) {
      setError(isSupabaseNetworkError(err)
        ? 'Não foi possível ligar ao servidor de autenticação. Verifique a sua ligação à internet e tente novamente.'
        : 'Ocorreu um erro ao iniciar sessão. Tente novamente.')
    } finally {
      setBusy(false)
    }
  }

  async function signInWithGoogle() {
    setBusy(true)
    setError('')
    try {
      const { error: oauthError } = await getSupabaseClient().auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: `${window.location.origin}/dashboard` },
      })
      if (oauthError) setError(oauthError.message)
    } catch (err) {
      setError(isSupabaseNetworkError(err) ? 'Não foi possível ligar ao servidor de autenticação.' : 'Não foi possível iniciar o acesso com Google.')
    } finally {
      setBusy(false)
    }
  }

  async function recoverPassword() {
    const email = String(new FormData(document.querySelector('form') as HTMLFormElement).get('email') || '').trim()
    setError('')
    setNotice('')
    if (!email) {
      setError('Introduza primeiro o seu email para receber o link de recuperação.')
      return
    }
    try {
      const { error: recoveryError } = await getSupabaseClient().auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/redefinir-senha`,
      })
      if (recoveryError) setError(recoveryError.message)
      else setNotice('Se o endereço estiver registado, receberá um email com as instruções para recuperar a palavra-passe.')
    } catch (err) {
      setError(isSupabaseNetworkError(err) ? 'Não foi possível ligar ao servidor de autenticação.' : 'Não foi possível solicitar a recuperação da palavra-passe.')
    }
  }

  return (
    <main className="h-screen overflow-y-auto bg-[#f2f6f0] px-3 py-3 text-[#10271a] sm:px-5 sm:py-5 lg:px-6 lg:py-6">
      <div className="mx-auto grid min-h-[min(760px,calc(100vh-3rem))] w-full max-w-[1240px] overflow-hidden rounded-[24px] bg-white shadow-[0_22px_70px_rgba(9,44,25,.14)] lg:grid-cols-[.96fr_1.04fr]">
        <section className="relative isolate flex min-h-[610px] flex-col overflow-hidden bg-[#063b24] px-6 py-6 text-white sm:px-9 sm:py-8 lg:min-h-[680px] lg:px-9">
          <div className="absolute inset-0 -z-30 bg-[url('/images/marketing/poultry-farm.jpg')] bg-cover bg-[center_48%]" />
          <div className="absolute inset-0 -z-20 bg-[linear-gradient(145deg,rgba(2,40,23,.96)_0%,rgba(4,58,34,.84)_52%,rgba(3,42,25,.78)_100%)]" />
          <div className="absolute -bottom-24 -left-24 -z-10 h-80 w-80 rounded-full border-[42px] border-[#6bbd2b]/15" />
          <div className="relative z-20 flex items-center justify-between gap-3">
            <Link href="/" className="inline-flex items-center gap-2 text-white">
              <span className="relative flex h-9 w-9 items-center justify-center"><Leaf className="h-9 w-9 fill-[#83ce32] text-[#83ce32]"/><Leaf className="absolute left-[30%] top-[18%] h-5 w-5 -rotate-45 fill-white text-white"/></span>
              <span><strong className="block text-xl font-extrabold tracking-[-.06em]">Hula Agro</strong><small className="text-[9px] text-white/65">Gestão Avícola Inteligente</small></span>
            </Link>
            <Link href="/" className="text-[10px] font-semibold text-white/75 transition hover:text-white">Voltar ao início</Link>
          </div>

          <div className="relative z-20 mt-10 max-w-[390px] sm:mt-12">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#a6dc7a]/25 bg-[#1d6840]/55 px-3 py-1.5 text-[10px] font-bold text-[#d9f4c7]"><Sparkles className="h-3.5 w-3.5"/> Inteligência para a sua produção</span>
            <h1 className="mt-4 max-w-[360px] text-3xl font-extrabold leading-[1.03] tracking-[-.045em] sm:text-[39px]">Inteligência para a sua produção <span className="text-[#f5c64b]">avícola.</span></h1>
            <p className="mt-4 max-w-[340px] text-xs leading-6 text-white/80 sm:text-[13px]">Gerencie lotes, sanidade, alimentação, custos e resultados com precisão, agilidade e segurança.</p>
            <div className="mt-6 space-y-2.5">
              {([
                { icon: ShieldCheck, label: 'Seguro e confiável' },
                { icon: TrendingUp, label: 'Rápido e eficiente' },
                { icon: Check, label: 'Dados organizados num só lugar' },
              ] satisfies { icon: LucideIcon; label: string }[]).map(({ icon: ItemIcon, label }) => <div key={label} className="flex items-center gap-2.5"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0b7040]/75 text-[#a8e45d]"><ItemIcon className="h-4 w-4"/></span><span className="text-xs font-semibold text-white/90">{label}</span></div>)}
            </div>
          </div>

          <div className="pointer-events-none absolute bottom-0 right-[-4%] z-10 h-[48%] w-[74%] sm:h-[53%] lg:h-[55%]">
            <img src="/images/marketing/hula-hen-login.webp" alt="Galinha branca numa exploração avícola" className="absolute inset-0 h-full w-full object-contain object-bottom drop-shadow-[0_18px_25px_rgba(0,0,0,.24)]" />
            <div className="absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-[#063b24]/75 to-transparent" />
          </div>
          <div className="pointer-events-none absolute bottom-0 left-0 z-0 h-16 w-full bg-gradient-to-t from-[#063b24]/70 to-transparent" />
        </section>

        <section className="relative flex items-center justify-center bg-white px-6 py-10 sm:px-10 lg:px-14">
          <div className="pointer-events-none absolute right-0 top-0 h-48 w-48 rounded-bl-[100%] bg-[#f1f8ed]" />
          <div className="pointer-events-none absolute bottom-0 left-0 h-36 w-36 rounded-tr-[100%] bg-[#f7fbf4]" />
          <div className="relative z-10 w-full max-w-[400px]">
            <div className="mb-7 flex justify-center"><Link href="/" className="inline-flex flex-col items-center gap-1 text-[#0a4d2d]"><span className="relative flex h-11 w-11 items-center justify-center rounded-xl bg-[#edf7e8]"><Leaf className="h-8 w-8 fill-[#79c82c] text-[#79c82c]"/><Leaf className="absolute left-[31%] top-[18%] h-5 w-5 -rotate-45 fill-white text-white"/></span><span className="text-[27px] font-extrabold tracking-[-.065em]">Hula <span className="text-[#79bd2e]">Agro</span></span><span className="-mt-1 text-[10px] text-[#7a857d]">Gestão Avícola Inteligente</span></Link></div>
            <div className="mb-6 text-center"><h2 className="text-[27px] font-extrabold tracking-[-.045em] text-[#103923] sm:text-[30px]">Bem-vindo de volta!</h2><p className="mt-1.5 text-xs text-[#7a857d] sm:text-sm">Entre na sua conta para continuar</p></div>
            <form onSubmit={submit} className="space-y-4">
              <label className="block text-xs font-bold text-[#1d3025]">E-mail<span className="relative mt-1.5 block"><Mail className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#39714f]"/><input name="email" type="email" required autoComplete="email" placeholder="seu.email@empresa.com" className="h-11 w-full rounded-xl border border-[#dfe6df] bg-white pl-10 pr-4 text-xs font-normal text-[#1b3024] outline-none transition placeholder:text-[#a5ada6] focus:border-[#167345] focus:ring-4 focus:ring-[#167345]/10"/></span></label>
              <label className="block text-xs font-bold text-[#1d3025]">Palavra-passe<span className="relative mt-1.5 block"><LockKeyhole className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#39714f]"/><input name="password" type={showPassword ? 'text' : 'password'} required autoComplete="current-password" placeholder="Introduza a sua palavra-passe" className="h-11 w-full rounded-xl border border-[#dfe6df] bg-white pl-10 pr-11 text-xs font-normal text-[#1b3024] outline-none transition placeholder:text-[#a5ada6] focus:border-[#167345] focus:ring-4 focus:ring-[#167345]/10"/><button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? 'Ocultar palavra-passe' : 'Mostrar palavra-passe'} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#718078] hover:text-[#0c5d34]">{showPassword ? <EyeOff className="h-4 w-4"/> : <Eye className="h-4 w-4"/>}</button></span></label>
              <div className="-mt-1 flex justify-end"><button type="button" onClick={recoverPassword} className="text-[10px] font-semibold text-[#168044] hover:underline">Esqueceu a palavra-passe?</button></div>
              {error && <p role="alert" className="rounded-xl border border-red-100 bg-red-50 p-3 text-[11px] leading-5 text-red-700">{error}</p>}
              {notice && <p role="status" className="rounded-xl border border-green-100 bg-green-50 p-3 text-[11px] leading-5 text-green-800">{notice}</p>}
              <button disabled={busy} className="flex h-12 w-full items-center justify-center gap-3 rounded-xl bg-[#075b34] text-xs font-extrabold text-white shadow-[0_8px_18px_rgba(7,91,52,.16)] transition hover:-translate-y-0.5 hover:bg-[#064a2c] disabled:cursor-not-allowed disabled:opacity-60">{busy ? 'A processar…' : 'Entrar no sistema'}{!busy && <ArrowRight className="h-4 w-4"/>}</button>
            </form>
            <div className="my-5 flex items-center gap-4 text-[10px] text-[#9aa39c]"><span className="h-px flex-1 bg-[#e7ebe7]"/>ou<span className="h-px flex-1 bg-[#e7ebe7]"/></div>
            <button type="button" onClick={signInWithGoogle} disabled={busy} className="flex h-11 w-full items-center justify-center gap-3 rounded-xl border border-[#dfe5df] bg-white text-xs font-bold text-[#26352b] transition hover:bg-[#f8faf7] disabled:opacity-60"><span className="text-base font-black text-[#4285f4]">G</span> Continuar com o Google</button>
            <p className="mt-6 flex items-center justify-center gap-2 text-[10px] text-[#8b968e]"><ShieldCheck className="h-3.5 w-3.5 text-[#168044]"/> A sua informação está protegida e segura</p>
            <p className="mt-5 text-center text-[10px] text-[#7c887f]">Ainda não tem conta? <Link href="/inscrever" className="font-extrabold text-[#08713b] hover:underline">Começar agora</Link></p>
          </div>
        </section>
      </div>
    </main>
  )
}
