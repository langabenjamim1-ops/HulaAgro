'use client'

import Link from 'next/link'
import Image from 'next/image'
import { FormEvent, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Eye, EyeOff, LockKeyhole, Mail, ShieldCheck, ArrowRight, Leaf } from 'lucide-react'
import { getSupabaseClient, isSupabaseNetworkError } from '@/lib/supabase/client'

export default function LoginPage() {
  const router = useRouter()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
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

  return (
    // O body tem overflow-hidden (layout global), por isso o scroll tem de ser feito aqui.
    <main className="h-dvh overflow-y-auto bg-white lg:bg-[#f1f6ef] lg:px-6 lg:py-6">
      <section className="relative mx-auto grid w-full max-w-[1320px] grid-cols-1 bg-white lg:min-h-[max(600px,calc(100dvh-96px))] lg:grid-cols-[1fr_1.08fr] lg:overflow-hidden lg:rounded-[30px] lg:shadow-[0_24px_80px_rgba(14,57,32,.14)]">
        <div className="relative h-52 overflow-hidden sm:h-72 lg:h-auto">
          {/* Mostra só a parte da fotografia (metade esquerda da imagem) em qualquer tamanho de ecrã */}
          <div className="absolute inset-0 [container-type:size]">
            <div className="absolute left-0 top-[38%] aspect-[1672/941] w-[max(212cqw,178cqh)] -translate-y-[38%]">
              <Image src="/images/marketing/hula-login-banner.png" alt="Galinha numa exploração avícola moderna" fill priority sizes="(min-width: 1024px) 100vw, 212vw" className="object-cover"/>
            </div>
          </div>
          <div className="absolute inset-0 bg-gradient-to-t from-[#003b23]/90 via-[#003b23]/20 to-[#003b23]/30"/>
          <div className="absolute bottom-5 left-5 z-10 flex items-center gap-3 text-white sm:left-10 lg:bottom-auto lg:top-10">
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-white/15 text-[#b8e84c] backdrop-blur"><Leaf size={29}/></span>
            <span><strong className="block text-2xl font-black tracking-tight">Hula Agro</strong><small className="text-[11px] text-white/80">Gestão Avícola Inteligente</small></span>
          </div>
          <div className="absolute bottom-10 left-10 right-8 z-10 hidden max-w-md text-white lg:block">
            <span className="inline-flex rounded-full border border-white/25 bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-white/90 backdrop-blur">Gestão inteligente para a sua exploração</span>
            <h1 className="mt-5 text-3xl font-black leading-tight tracking-tight xl:text-4xl">Inteligência para a sua produção <span className="text-[#f5c64c]">avícola.</span></h1>
            <p className="mt-4 max-w-sm text-sm leading-6 text-white/85">Gerencie lotes, sanidade, alimentação e resultados com precisão, agilidade e segurança.</p>
            <div className="mt-6 flex flex-wrap gap-4 text-xs font-semibold text-white/95">
              <span className="inline-flex items-center gap-2"><ShieldCheck size={17} className="text-[#b8e84c]"/> Seguro e confiável</span>
              <span className="inline-flex items-center gap-2"><ArrowRight size={17} className="text-[#b8e84c]"/> Rápido e eficiente</span>
            </div>
          </div>
        </div>

        <div className="relative flex items-center justify-center px-5 py-7 sm:px-12 sm:py-10 lg:px-14">
          <div className="pointer-events-none absolute right-0 top-0 h-48 w-48 hidden rounded-bl-[100%] bg-[#edf7e9] lg:block"/>
          <div className="pointer-events-none absolute bottom-0 left-0 h-40 w-40 hidden rounded-tr-[100%] bg-[#f0f8ec] lg:block"/>
          <div className="relative z-10 w-full max-w-[430px]">
            <Link href="/" className="mx-auto mb-8 hidden w-fit flex-col items-center text-[#075b32] lg:flex lg:[@media(max-height:860px)]:hidden">
              <span className="grid h-14 w-14 place-items-center rounded-2xl bg-[#eaf5e6] text-[#168247]"><Leaf size={35}/></span>
              <strong className="mt-2 text-3xl font-black tracking-tight">Hula <span className="text-[#70b83b]">Agro</span></strong>
              <small className="mt-0.5 text-[11px] text-[#778278]">Gestão Avícola Inteligente</small>
            </Link>
            <div className="mb-6 text-center sm:mb-8">
              <h2 className="text-2xl font-black tracking-tight text-[#123c27] sm:text-3xl">Bem-vindo de volta!</h2>
              <p className="mt-2 text-sm text-[#7a857c]">Entre na sua conta para continuar</p>
            </div>
            <form onSubmit={submit} className="space-y-5">
              <label className="block text-sm font-bold text-[#203b2a]">
                E-mail
                <span className="relative mt-2 block">
                  <Mail className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#267448]" size={18}/>
                  <input name="email" type="email" required autoComplete="email" placeholder="seu.email@empresa.com" className="h-12 w-full sm:h-13 rounded-xl border border-[#dce6da] bg-white pl-11 pr-4 text-base font-normal text-[#24382a] sm:text-sm outline-none transition placeholder:text-[#a3aca4] focus:border-[#168247] focus:ring-4 focus:ring-[#168247]/10"/>
                </span>
              </label>
              <label className="block text-sm font-bold text-[#203b2a]">
                Palavra-passe
                <span className="relative mt-2 block">
                  <LockKeyhole className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#267448]" size={18}/>
                  <input name="password" type={showPassword ? 'text' : 'password'} required autoComplete="current-password" placeholder="Digite a sua palavra-passe" className="h-12 w-full sm:h-13 rounded-xl border border-[#dce6da] bg-white pl-11 pr-12 text-base font-normal text-[#24382a] sm:text-sm outline-none transition placeholder:text-[#a3aca4] focus:border-[#168247] focus:ring-4 focus:ring-[#168247]/10"/>
                  <button type="button" onClick={() => setShowPassword(v => !v)} aria-label={showPassword ? 'Ocultar palavra-passe' : 'Mostrar palavra-passe'} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-2 text-[#748078] hover:bg-[#f0f5ee]">{showPassword ? <EyeOff size={17}/> : <Eye size={17}/>}</button>
                </span>
              </label>
              <div className="-mt-2 flex justify-end"><Link href="/redefinir-senha" className="text-xs font-semibold text-[#168247] hover:underline">Esqueceu a palavra-passe?</Link></div>
              {error && <p role="alert" className="rounded-xl border border-red-100 bg-red-50 p-3 text-xs leading-5 text-red-700">{error}</p>}
              <button disabled={busy} className="flex h-12 w-full sm:h-13 items-center justify-center gap-3 rounded-xl bg-[#08713d] px-5 text-sm font-extrabold text-white shadow-[0_8px_20px_rgba(8,113,61,.18)] transition hover:-translate-y-0.5 hover:bg-[#065b32] disabled:cursor-not-allowed disabled:opacity-60">{busy ? 'A entrar…' : 'Entrar no sistema'} <ArrowRight size={18}/></button>
            </form>
            <div className="my-6 flex items-center gap-4 text-xs text-[#a0aaa1]"><span className="h-px flex-1 bg-[#e4ebe1]"/>ou<span className="h-px flex-1 bg-[#e4ebe1]"/></div>
            <p className="text-center text-xs leading-5 text-[#778278]"><ShieldCheck className="mr-1 inline text-[#168247]" size={15}/> A sua informação está protegida e segura.</p>
            <p className="mt-6 text-center text-xs text-[#7b867d]">Ainda não tem conta? <Link href="/inscrever" className="font-bold text-[#08713d] hover:underline">Começar agora</Link></p>
          </div>
        </div>
      </section>
      <p className="mx-auto max-w-[1320px] px-5 pb-[calc(6rem+env(safe-area-inset-bottom))] pt-2 text-center text-xs text-[#89948b] lg:pb-0 lg:pt-4"><Link href="/" className="hover:text-[#08713d]">← Voltar à página inicial</Link></p>
    </main>
  )
}