'use client'

import Image from 'next/image'
import Link from 'next/link'
import { FormEvent, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, ArrowRight, Eye, EyeOff, LockKeyhole, Mail, ShieldCheck, Sparkles } from 'lucide-react'
import { getSupabaseClient, isSupabaseNetworkError } from '@/lib/supabase/client'

export default function LoginPage() {
  const router = useRouter()
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [resetBusy, setResetBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true); setError(''); setNotice('')
    const form = new FormData(event.currentTarget)
    try {
      const { error: loginError } = await getSupabaseClient().auth.signInWithPassword({
        email: String(form.get('email') || '').trim(),
        password: String(form.get('password') || ''),
      })
      if (loginError) {
        setError(isSupabaseNetworkError(loginError) ? 'Não foi possível ligar ao servidor de autenticação. Verifique a sua internet e tente novamente.' : 'Email ou palavra-passe inválidos.')
        return
      }
      router.replace('/dashboard'); router.refresh()
    } catch (err) {
      setError(isSupabaseNetworkError(err) ? 'Não foi possível ligar ao servidor de autenticação. Verifique a sua internet e tente novamente.' : 'Ocorreu um erro ao iniciar sessão. Tente novamente.')
    } finally { setBusy(false) }
  }

  async function recoverPassword() {
    const email = (document.querySelector<HTMLInputElement>('#login-email')?.value || '').trim()
    if (!email) { setError('Introduza primeiro o seu email para receber o link de recuperação.'); return }
    setResetBusy(true); setError(''); setNotice('')
    try {
      const { error: resetError } = await getSupabaseClient().auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/redefinir-senha` })
      if (resetError) setError(resetError.message)
      else setNotice('Se o endereço estiver registado, receberá um email com as instruções para redefinir a palavra-passe.')
    } catch { setError('Não foi possível solicitar a recuperação. Tente novamente.') }
    finally { setResetBusy(false) }
  }

  const field = 'hula-login-field w-full rounded-xl border border-[#dce4dc] bg-white py-3.5 pl-11 pr-4 text-sm text-[#1b3022] outline-none transition placeholder:text-[#9aa69b] focus:border-[#438653] focus:ring-4 focus:ring-[#438653]/10'

  return (
    <main className="h-screen overflow-y-auto bg-[#f4f7f2] p-3 sm:p-5 lg:p-7">
      <div className="mx-auto grid min-h-[calc(100vh-24px)] max-w-[1440px] overflow-hidden rounded-[28px] bg-white shadow-[0_24px_90px_rgba(16,48,28,.12)] sm:min-h-[calc(100vh-40px)] lg:grid-cols-[.92fr_1.08fr]">
        <section className="relative hidden min-h-[760px] overflow-hidden bg-[#062d1d] text-white lg:block">
          <Image src="/images/marketing/poultry-farm.jpg" alt="Exploração avícola Hula Agro" fill priority sizes="50vw" className="object-cover opacity-35" />
          <div className="absolute inset-0 bg-gradient-to-br from-[#052719]/95 via-[#073722]/85 to-[#0b482b]/75" />
          <div className="relative z-10 flex h-full min-h-[760px] flex-col p-10 xl:p-14">
            <Link href="/" className="flex w-fit items-center gap-3"><Image src="/images/marketing/hula-agro-logo.png" alt="Hula Agro" width={54} height={54} className="h-12 w-12 rounded-xl object-contain" /><span><strong className="block text-2xl font-extrabold tracking-tight">Hula Agro</strong><small className="text-xs text-emerald-100/75">Gestão Avícola Inteligente</small></span></Link>
            <div className="mt-14 max-w-[470px]"><span className="inline-flex items-center gap-2 rounded-full border border-lime-200/20 bg-white/10 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[.16em] text-lime-100"><Sparkles size={13} /> Gestão com inteligência</span><h1 className="mt-5 text-4xl font-extrabold leading-[1.12] tracking-tight xl:text-[48px]">Inteligência para a sua produção <span className="text-[#f2c34f]">avícola.</span></h1><p className="mt-5 max-w-[390px] text-sm leading-7 text-emerald-50/80">Gerencie lotes, sanidade, alimentação, custos e resultados com mais clareza, agilidade e segurança.</p></div>
            <div className="relative mt-5 flex flex-1 items-end justify-center"><div className="absolute bottom-[-70px] h-[430px] w-[430px] rounded-full bg-lime-300/10 blur-3xl" /><div className="relative h-[370px] w-[370px] overflow-hidden rounded-full border border-lime-200/30 shadow-[0_20px_80px_rgba(0,0,0,.35)] xl:h-[430px] xl:w-[430px]"><Image src="/images/marketing/hula-ai-mascot.png" alt="Mascote inteligente do Hula Agro" fill sizes="430px" className="object-cover" /></div></div>
            <div className="mt-7 grid grid-cols-3 gap-3 text-xs text-emerald-50/85"><div className="rounded-xl border border-white/10 bg-white/5 p-3"><ShieldCheck className="mb-2 text-lime-300" size={19} /><strong className="block text-white">Seguro</strong><span className="mt-1 block text-[11px]">Acesso protegido</span></div><div className="rounded-xl border border-white/10 bg-white/5 p-3"><ActivityIcon /><strong className="block text-white">Organizado</strong><span className="mt-1 block text-[11px]">Dados centralizados</span></div><div className="rounded-xl border border-white/10 bg-white/5 p-3"><Sparkles className="mb-2 text-lime-300" size={19} /><strong className="block text-white">Inteligente</strong><span className="mt-1 block text-[11px]">Apoio à decisão</span></div></div>
          </div>
        </section>

        <section className="flex items-center justify-center px-5 py-10 sm:px-10 lg:px-12 xl:px-20">
          <div className="w-full max-w-[440px]">
            <Link href="/" className="mb-9 inline-flex items-center gap-2 text-xs font-semibold text-[#6c7c6e] transition hover:text-[#1c5833] lg:hidden"><ArrowLeft size={15} /> Voltar ao início</Link>
            <div className="mb-8 text-center"><div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#eef6e9] p-2"><Image src="/images/marketing/hula-agro-logo.png" alt="Hula Agro" width={58} height={58} className="h-full w-full object-contain" /></div><p className="text-[11px] font-bold uppercase tracking-[.2em] text-[#73905f]">Hula Agro</p><h2 className="mt-2 text-3xl font-extrabold tracking-tight text-[#153923]">Bem-vindo de volta!</h2><p className="mt-2 text-sm text-[#7a887d]">Entre na sua conta para continuar.</p></div>
            <form onSubmit={submit} className="space-y-5">
              <label className="block text-xs font-semibold text-[#334638]">E-mail<div className="relative mt-2"><Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-[#718675]" size={17} /><input id="login-email" className={field} name="email" type="email" required autoComplete="email" placeholder="seu.email@empresa.com" /></div></label>
              <label className="block text-xs font-semibold text-[#334638]">Palavra-passe<div className="relative mt-2"><LockKeyhole className="absolute left-4 top-1/2 -translate-y-1/2 text-[#718675]" size={17} /><input className={`${field} pr-12`} name="password" type={showPassword ? 'text' : 'password'} required autoComplete="current-password" placeholder="Introduza a sua palavra-passe" /><button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? 'Ocultar palavra-passe' : 'Mostrar palavra-passe'} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[#718675] hover:bg-[#f0f5ee]">{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></label>
              <div className="flex items-center justify-end"><button type="button" onClick={recoverPassword} disabled={resetBusy} className="text-xs font-semibold text-[#277344] underline-offset-4 hover:underline disabled:opacity-60">{resetBusy ? 'A enviar…' : 'Esqueceu a palavra-passe?'}</button></div>
              {error && <p role="alert" className="rounded-xl border border-red-100 bg-red-50 p-3 text-xs leading-5 text-red-700">{error}</p>}
              {notice && <p role="status" className="rounded-xl border border-green-100 bg-green-50 p-3 text-xs leading-5 text-green-800">{notice}</p>}
              <button disabled={busy} className="group flex w-full items-center justify-center gap-3 rounded-xl bg-gradient-to-r from-[#07532e] to-[#08713c] px-5 py-4 text-sm font-bold text-white shadow-[0_10px_24px_rgba(7,83,46,.2)] transition hover:-translate-y-0.5 hover:shadow-[0_14px_30px_rgba(7,83,46,.28)] disabled:cursor-not-allowed disabled:opacity-60">{busy ? 'A entrar na plataforma…' : 'Entrar no sistema'} {!busy && <ArrowRight size={17} className="transition group-hover:translate-x-1" />}</button>
            </form>
            <div className="my-7 flex items-center gap-3 text-[11px] text-[#a0aaa1]"><span className="h-px flex-1 bg-[#e8eee7]" /> Acesso seguro <span className="h-px flex-1 bg-[#e8eee7]" /></div>
            <div className="flex items-center justify-center gap-2 text-xs text-[#7c897e]"><ShieldCheck size={16} className="text-[#438653]" /> A sua informação está protegida e segura</div>
            <p className="mt-8 text-center text-sm text-[#7a887d]">Ainda não tem conta? <Link href="/inscrever" className="font-bold text-[#24703e] underline-offset-4 hover:underline">Criar conta</Link></p>
            <p className="mt-10 text-center text-[11px] text-[#a0aaa1]">© {new Date().getFullYear()} Hula Agro · Gestão Avícola Inteligente</p>
          </div>
        </section>
      </div>
    </main>
  )
}

function ActivityIcon() {
  return <div className="mb-2 flex h-[19px] w-[19px] items-center justify-center rounded-full border-2 border-lime-300 text-[9px] font-bold text-lime-200">H</div>
}
