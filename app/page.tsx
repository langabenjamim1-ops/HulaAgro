import Image from 'next/image'
import Link from 'next/link'
import {
  Activity, ArrowRight, BarChart3, CheckCircle2, ChevronRight, Egg, HeartPulse,
  ShieldCheck, Sprout, Thermometer, Wheat,
} from 'lucide-react'

const features = [
  { icon: HeartPulse, title: 'Sanidade', text: 'Acompanhe vacinação, doenças, mortalidade e tratamentos num só lugar.' },
  { icon: Wheat, title: 'Alimentação', text: 'Controle o consumo de ração, custos e conversão alimentar (FCR).' },
  { icon: Thermometer, title: 'Ambiente', text: 'Monitorize temperatura, humidade e condições dos aviários.' },
  { icon: BarChart3, title: 'Relatórios', text: 'Transforme os registos diários em indicadores para decidir melhor.' },
]

const benefits = [
  'Gestão de lotes e ciclos de produção',
  'Registos de produção, pesagem e mortalidade',
  'Controlo de custos, compras e rentabilidade',
  'Assistente Avícola com inteligência artificial',
]

export default function Home() {
  return (
    <main className="h-screen overflow-y-auto overflow-x-hidden bg-[#f7f9f5] text-[#17251b]">
      <header className="relative z-20 border-b border-white/10 bg-[#062d1d] text-white">
        <div className="mx-auto flex h-[78px] max-w-[1380px] items-center justify-between px-5 sm:px-8 lg:px-12">
          <Link href="/" className="flex items-center gap-3" aria-label="Hula Agro - início">
            <Image src="/images/marketing/hula-agro-logo.png" alt="Hula Agro" width={48} height={48} className="h-11 w-11 rounded-xl object-contain" priority />
            <span className="leading-tight"><strong className="block text-[21px] font-extrabold tracking-tight">Hula Agro</strong><small className="text-[11px] text-emerald-100/75">Gestão Avícola Inteligente</small></span>
          </Link>
          <nav className="hidden items-center gap-8 text-[13px] font-medium text-white/80 md:flex">
            <a className="text-white" href="#inicio">Início</a><a className="transition hover:text-[#f4c34e]" href="#funcionalidades">Funcionalidades</a><a className="transition hover:text-[#f4c34e]" href="#beneficios">Benefícios</a><a className="transition hover:text-[#f4c34e]" href="#como-funciona">Como funciona</a><a className="transition hover:text-[#f4c34e]" href="#contacto">Contacto</a>
          </nav>
          <div className="flex items-center gap-2 sm:gap-3">
            <Link href="/entrar" className="rounded-xl border border-white/40 px-4 py-2.5 text-sm font-semibold transition hover:border-white hover:bg-white/10">Entrar</Link>
            <Link href="/inscrever" className="hidden rounded-xl bg-[#f2bd3f] px-4 py-2.5 text-sm font-bold text-[#17331f] shadow-lg shadow-black/10 transition hover:bg-[#ffd36b] sm:inline-flex">Começar agora</Link>
          </div>
        </div>
      </header>

      <section id="inicio" className="relative isolate overflow-hidden bg-[#062d1d] text-white">
        <div className="absolute inset-0 -z-20">
          <Image src="/images/marketing/poultry-farm.jpg" alt="Interior de uma exploração avícola moderna" fill priority sizes="100vw" className="object-cover object-center opacity-35" />
        </div>
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[#052719] via-[#073722]/95 to-[#073722]/55" />
        <div className="mx-auto grid min-h-[590px] max-w-[1380px] items-center gap-8 px-5 py-14 sm:px-8 lg:grid-cols-[1.03fr_.97fr] lg:px-12 lg:py-16">
          <div className="relative z-10 max-w-[650px]">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-emerald-300/25 bg-emerald-300/10 px-4 py-2 text-xs font-semibold tracking-wide text-emerald-100"><Sprout size={15} className="text-lime-300" /> PLATAFORMA DE GESTÃO AVÍCOLA</div>
            <h1 className="max-w-[650px] text-[clamp(2.65rem,5.4vw,5rem)] font-extrabold leading-[1.04] tracking-[-.045em]">Gerencie a sua produção avícola com <span className="text-[#f4c34e]">inteligência.</span></h1>
            <p className="mt-6 max-w-[560px] text-base leading-7 text-emerald-50/85 sm:text-lg">Acompanhe lotes, sanidade, alimentação, custos e resultados num só sistema. Mais controlo para gerir a sua exploração com precisão, agilidade e confiança.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/entrar" className="inline-flex items-center gap-3 rounded-xl bg-[#f2bd3f] px-6 py-3.5 text-sm font-bold text-[#17331f] shadow-xl shadow-black/20 transition hover:-translate-y-0.5 hover:bg-[#ffd36b]">Aceder ao sistema <ArrowRight size={17} /></Link>
              <a href="#funcionalidades" className="inline-flex items-center gap-2 rounded-xl border border-white/50 bg-white/5 px-6 py-3.5 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/10"><Activity size={17} /> Conhecer a plataforma</a>
            </div>
            <div className="mt-10 flex flex-wrap gap-x-6 gap-y-3 text-xs font-medium text-emerald-50/80"><span className="flex items-center gap-2"><CheckCircle2 size={15} className="text-lime-300" /> Informação centralizada</span><span className="flex items-center gap-2"><CheckCircle2 size={15} className="text-lime-300" /> Decisões baseadas em dados</span><span className="flex items-center gap-2"><CheckCircle2 size={15} className="text-lime-300" /> Acesso em qualquer lugar</span></div>
          </div>

          <div className="relative mx-auto flex min-h-[390px] w-full max-w-[590px] items-center justify-center lg:min-h-[500px]">
            <div className="absolute right-3 top-8 h-64 w-64 rounded-full bg-lime-300/15 blur-3xl" />
            <div className="relative h-[370px] w-[370px] overflow-hidden rounded-full border border-lime-200/40 bg-[#0d482c]/70 shadow-[0_30px_100px_rgba(0,0,0,.4)] sm:h-[460px] sm:w-[460px]">
              <Image src="/images/marketing/hula-ai-mascot.png" alt="Mascote inteligente do Hula Agro" fill sizes="(max-width: 640px) 370px, 460px" className="object-cover" priority />
            </div>
            <div className="absolute left-0 top-[18%] rounded-2xl border border-white/50 bg-white/95 px-4 py-3 text-[#183b27] shadow-xl backdrop-blur-md sm:left-[-8px]"><div className="flex items-center gap-2 text-xs text-[#657568]"><span className="rounded-lg bg-[#e9f4e5] p-2 text-[#2f7d45]"><Egg size={17} /></span> Gestão de lotes</div><strong className="mt-1 block text-xl font-extrabold">Produção</strong><span className="text-[11px] text-[#718075]">Registos organizados</span></div>
            <div className="absolute bottom-[14%] right-0 rounded-2xl border border-white/50 bg-white/95 px-4 py-3 text-[#183b27] shadow-xl backdrop-blur-md sm:right-[-6px]"><div className="flex items-center gap-2 text-xs text-[#657568]"><span className="rounded-lg bg-[#fff5dc] p-2 text-[#bd8a18]"><BarChart3 size={17} /></span> Análise de resultados</div><strong className="mt-1 block text-xl font-extrabold">Mais controlo</strong><span className="text-[11px] text-[#718075]">Decisões com contexto</span></div>
          </div>
        </div>
        <div className="h-2 bg-gradient-to-r from-[#0b6a39] via-[#a6d83f] to-[#f1c34b]" />
      </section>

      <section id="funcionalidades" className="mx-auto max-w-[1380px] px-5 py-16 sm:px-8 lg:px-12 lg:py-20">
        <div className="mx-auto max-w-2xl text-center"><span className="text-xs font-bold uppercase tracking-[.2em] text-[#6a8d45]">Uma gestão mais completa</span><h2 className="mt-3 text-3xl font-extrabold tracking-tight text-[#153923] sm:text-4xl">Tudo o que a sua exploração precisa, num só lugar</h2><p className="mt-4 text-sm leading-6 text-[#69766c] sm:text-base">Ferramentas integradas para acompanhar o dia a dia, identificar oportunidades e melhorar o desempenho da produção.</p></div>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {features.map(({ icon: Icon, title, text }) => <article key={title} className="group rounded-2xl border border-[#e3eae0] bg-white p-6 shadow-[0_8px_30px_rgba(23,55,33,.04)] transition duration-300 hover:-translate-y-1 hover:border-[#b9d3a9] hover:shadow-[0_18px_40px_rgba(23,55,33,.09)]"><span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#edf5e9] text-[#23663b] transition group-hover:bg-[#dceecf]"><Icon size={23} /></span><h3 className="mt-5 text-lg font-bold text-[#183b27]">{title}</h3><p className="mt-2 text-sm leading-6 text-[#718075]">{text}</p><a href="#beneficios" className="mt-5 inline-flex items-center gap-1 text-xs font-bold text-[#39764a]">Explorar <ChevronRight size={14} /></a></article>)}
        </div>
      </section>

      <section id="beneficios" className="bg-white py-16 lg:py-20">
        <div className="mx-auto grid max-w-[1380px] items-center gap-12 px-5 sm:px-8 lg:grid-cols-2 lg:px-12">
          <div className="relative min-h-[340px] overflow-hidden rounded-[28px] bg-[#0a3b25] shadow-xl sm:min-h-[440px]">
            <Image src="/images/marketing/poultry-farm.jpg" alt="Exploração avícola com sistema de recolha de ovos" fill sizes="(max-width: 1024px) 100vw, 50vw" className="object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#052719]/90 via-transparent to-transparent" />
            <div className="absolute bottom-0 left-0 p-7 text-white sm:p-9"><span className="text-xs font-bold uppercase tracking-[.18em] text-lime-200">Hula Agro</span><h3 className="mt-2 max-w-md text-2xl font-extrabold sm:text-3xl">Tecnologia ao serviço da sua produção.</h3></div>
          </div>
          <div><span className="text-xs font-bold uppercase tracking-[.2em] text-[#6a8d45]">Mais clareza. Melhor gestão.</span><h2 className="mt-3 text-3xl font-extrabold tracking-tight text-[#153923] sm:text-4xl">Tenha uma visão integrada da sua operação</h2><p className="mt-5 text-base leading-7 text-[#69766c]">Centralize os principais registos da exploração e acompanhe os indicadores que ajudam a compreender o desempenho de cada lote e da actividade como um todo.</p><ul className="mt-7 space-y-4">{benefits.map((item) => <li key={item} className="flex items-start gap-3 text-sm font-medium text-[#35463a]"><CheckCircle2 size={19} className="mt-0.5 shrink-0 text-[#4b9b54]" />{item}</li>)}</ul><Link href="/inscrever" className="mt-8 inline-flex items-center gap-2 rounded-xl bg-[#0b482b] px-6 py-3.5 text-sm font-bold text-white transition hover:bg-[#12613a]">Começar agora <ArrowRight size={16} /></Link></div>
        </div>
      </section>

      <section id="como-funciona" className="bg-[#f0f5ec] py-14"><div className="mx-auto flex max-w-[1380px] flex-col items-center justify-between gap-6 px-5 text-center sm:px-8 md:flex-row md:text-left lg:px-12"><div><p className="text-xs font-bold uppercase tracking-[.2em] text-[#6a8d45]">Pronto para começar?</p><h2 className="mt-2 text-2xl font-extrabold text-[#153923] sm:text-3xl">Dê mais inteligência à gestão do seu aviário.</h2><p className="mt-2 text-sm text-[#69766c]">Entre na plataforma ou crie a conta da sua exploração.</p></div><div className="flex shrink-0 flex-wrap justify-center gap-3"><Link href="/entrar" className="rounded-xl border border-[#b9cbb3] px-5 py-3 text-sm font-bold text-[#21452d] transition hover:bg-white">Já tenho conta</Link><Link href="/inscrever" className="rounded-xl bg-[#f2bd3f] px-5 py-3 text-sm font-bold text-[#17331f] transition hover:bg-[#ffd36b]">Criar conta <ArrowRight className="ml-2 inline" size={15} /></Link></div></div></section>

      <footer id="contacto" className="bg-[#052719] text-white"><div className="mx-auto flex max-w-[1380px] flex-col gap-6 px-5 py-8 sm:px-8 md:flex-row md:items-center md:justify-between lg:px-12"><Link href="/" className="flex items-center gap-3"><Image src="/images/marketing/hula-agro-logo.png" alt="Hula Agro" width={40} height={40} className="h-10 w-10 rounded-lg object-contain" /><span><strong className="block font-extrabold">Hula Agro</strong><small className="text-xs text-emerald-100/70">Gestão Avícola Inteligente</small></span></Link><div className="flex flex-wrap gap-x-6 gap-y-2 text-xs text-emerald-50/75"><a href="#funcionalidades" className="hover:text-white">Funcionalidades</a><a href="#beneficios" className="hover:text-white">Benefícios</a><Link href="/entrar" className="hover:text-white">Entrar</Link><Link href="/inscrever" className="hover:text-white">Criar conta</Link></div><p className="text-xs text-emerald-100/60">© {new Date().getFullYear()} Hula Agro. Todos os direitos reservados.</p></div></footer>
    </main>
  )
}
