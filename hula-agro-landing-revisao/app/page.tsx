import Link from 'next/link'
import type { LucideIcon } from 'lucide-react'
import {
  ArrowRight,
  Activity,
  BarChart3,
  CirclePlay,
  ClipboardList,
  Egg,
  HeartPulse,
  Leaf,
  ShieldCheck,
  Thermometer,
  Wheat,
  Wind,
  TrendingUp,
  Users,
  House,
  Coins,
} from 'lucide-react'

const highlights = [
  { icon: HeartPulse, title: 'Sanidade', description: 'Vacinação, doenças e controlo de mortalidade.' },
  { icon: Wheat, title: 'Alimentação', description: 'Consumo de ração e conversão alimentar (FCR).' },
  { icon: Thermometer, title: 'Ambiente', description: 'Temperatura, humidade e bem-estar das aves.' },
  { icon: BarChart3, title: 'Relatórios', description: 'Análises, custos e resultados num só lugar.' },
]

const modules = [
  { icon: Egg, title: 'Produção e classificação', text: 'Acompanhe o desempenho dos lotes, postura, recolha e classificação da produção.' },
  { icon: ShieldCheck, title: 'Sanidade e biossegurança', text: 'Organize vacinações, tratamentos, ocorrências e medidas preventivas.' },
  { icon: Wheat, title: 'Alimentação e FCR', text: 'Controle o consumo de ração e acompanhe a conversão alimentar.' },
  { icon: House, title: 'Ambiente do aviário', text: 'Acompanhe temperatura, humidade, ventilação e condições dos aviários.' },
  { icon: Coins, title: 'Custos e rentabilidade', text: 'Analise despesas, receitas e indicadores para compreender os resultados.' },
  { icon: ClipboardList, title: 'Registos e relatórios', text: 'Consulte informação organizada e relatórios para apoiar as decisões.' },
]

function Brand({ light = false, compact = false }: { light?: boolean; compact?: boolean }) {
  return (
    <Link href="/" aria-label="Hula Agro — página inicial" className={`inline-flex items-center gap-2.5 ${light ? 'text-white' : 'text-[#073b25]'}`}>
      <span className={`relative flex shrink-0 items-center justify-center ${compact ? 'h-9 w-9' : 'h-11 w-11'}`}>
        <Leaf className="h-full w-full fill-[#79c82c] text-[#79c82c]" strokeWidth={1.5} />
        <Leaf className="absolute left-[30%] top-[18%] h-[58%] w-[58%] -rotate-45 fill-white text-white" strokeWidth={1.3} />
      </span>
      <span className="leading-none">
        <span className={`${compact ? 'text-[21px]' : 'text-[25px]'} block font-extrabold tracking-[-.06em]`}>Hula Agro</span>
        <span className={`mt-1 block text-[9px] font-medium tracking-wide ${light ? 'text-white/70' : 'text-[#65766b]'}`}>Gestão Avícola Inteligente</span>
      </span>
    </Link>
  )
}

function MetricCard({ icon: Icon, label, value, trend, trendDown = false }: { icon: LucideIcon; label: string; value: string; trend: string; trendDown?: boolean }) {
  return (
    <div className="rounded-2xl border border-white/80 bg-white/95 p-3.5 text-[#12291c] shadow-[0_12px_32px_rgba(0,0,0,.16)] backdrop-blur-md sm:p-4">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#eaf5e4] text-[#08713b]"><Icon className="h-5 w-5" /></span>
        <span className="min-w-0 flex-1"><span className="block text-[10px] font-medium text-[#68776d]">{label}</span><strong className="mt-0.5 block text-xl font-extrabold leading-none">{value}</strong></span>
        <span className={`text-[10px] font-bold ${trendDown ? 'text-[#168047]' : 'text-[#168047]'}`}>{trendDown ? '↓' : '↑'} {trend}</span>
      </div>
      <div className="mt-3 flex h-5 items-end gap-1" aria-hidden="true"><i className="h-2 w-1/6 rounded-t bg-[#b7dba3]"/><i className="h-3 w-1/6 rounded-t bg-[#9dcc84]"/><i className="h-2.5 w-1/6 rounded-t bg-[#8cc778]"/><i className="h-4 w-1/6 rounded-t bg-[#6ab65c]"/><i className="h-3 w-1/6 rounded-t bg-[#4da64c]"/><i className="h-5 w-1/6 rounded-t bg-[#248b43]"/></div>
    </div>
  )
}

export default function Home() {
  return (
    <main className="h-screen overflow-y-auto overflow-x-hidden bg-[#f5f8f3] text-[#10251b] selection:bg-[#d8efbd]">
      <div className="mx-auto max-w-[1500px] px-3 pb-0 pt-3 sm:px-5 sm:pt-4">
        <section id="inicio" className="relative isolate overflow-hidden rounded-[24px] bg-[#032d1c] text-white shadow-[0_18px_55px_rgba(3,35,22,.18)] sm:rounded-[30px]">
          <div className="absolute inset-0 -z-30 bg-[url('/images/marketing/poultry-farm.jpg')] bg-cover bg-[center_48%]" />
          <div className="absolute inset-0 -z-20 bg-[linear-gradient(90deg,rgba(2,39,24,.99)_0%,rgba(2,44,26,.96)_34%,rgba(2,44,26,.58)_62%,rgba(2,44,26,.2)_100%)]" />
          <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_72%_40%,rgba(139,210,59,.18),transparent_42%)]" />

          <header className="relative z-30 flex min-h-[72px] items-center justify-between gap-4 border-b border-white/10 px-5 py-3 sm:px-8 lg:px-10">
            <Brand light compact />
            <nav className="hidden items-center gap-6 text-[11px] font-semibold text-white/85 xl:flex">
              <a className="border-b-2 border-[#f4c64e] pb-2 text-white" href="#inicio">Início</a>
              <a className="transition hover:text-[#f4c64e]" href="#funcionalidades">Funcionalidades</a>
              <a className="transition hover:text-[#f4c64e]" href="#beneficios">Benefícios</a>
              <a className="transition hover:text-[#f4c64e]" href="#como-funciona">Como funciona</a>
              <a className="transition hover:text-[#f4c64e]" href="#sobre">Sobre nós</a>
            </nav>
            <div className="flex shrink-0 items-center gap-2">
              <Link href="/entrar" className="rounded-xl border border-white/65 px-3.5 py-2 text-[11px] font-bold text-white transition hover:bg-white/10 sm:px-4 sm:text-xs">Entrar</Link>
              <Link href="/inscrever" className="inline-flex items-center gap-1.5 rounded-xl bg-[#f5c64b] px-3.5 py-2.5 text-[11px] font-extrabold text-[#182619] shadow-[0_5px_18px_rgba(245,198,75,.2)] transition hover:-translate-y-0.5 hover:bg-[#ffda70] sm:px-4 sm:text-xs">Começar agora <ArrowRight className="h-3.5 w-3.5" /></Link>
            </div>
          </header>

          <div className="relative grid min-h-[600px] grid-cols-1 items-center px-5 pb-32 pt-10 sm:px-9 sm:pb-32 lg:min-h-[410px] lg:grid-cols-[.98fr_1.02fr] lg:px-11 lg:pb-28 lg:pt-8 xl:min-h-[430px]">
            <div className="relative z-20 max-w-[570px] py-4 lg:py-0">
              <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-[#80c64b]/30 bg-[#1b5a37]/70 px-3 py-1.5 text-[10px] font-semibold text-[#e5f6d9] shadow-sm backdrop-blur"><Leaf className="h-3.5 w-3.5 fill-[#8bd23b] text-[#8bd23b]" /> Plataforma de Gestão Avícola</div>
              <h1 className="max-w-[570px] text-[clamp(2.45rem,4.6vw,4.2rem)] font-extrabold leading-[.98] tracking-[-.055em] text-white">Gerencie a sua produção avícola com <span className="text-[#f5c64b]">inteligência.</span></h1>
              <p className="mt-4 max-w-[465px] text-[13px] leading-6 text-white/85 sm:text-sm">Acompanhe lotes, sanidade, alimentação, custos e resultados em tempo real — tudo num só sistema, simples, rápido e seguro.</p>
              <div className="mt-6 flex flex-wrap items-center gap-2.5">
                <Link href="/entrar" className="inline-flex items-center gap-2 rounded-xl bg-[#f5c64b] px-5 py-3 text-xs font-extrabold text-[#172719] shadow-lg shadow-black/15 transition hover:-translate-y-0.5 hover:bg-[#ffda70]">Acessar o sistema <ArrowRight className="h-4 w-4" /></Link>
                <a href="#funcionalidades" className="inline-flex items-center gap-2 rounded-xl border border-white/65 bg-white/5 px-4 py-3 text-xs font-bold text-white backdrop-blur transition hover:bg-white/15"><CirclePlay className="h-4 w-4 text-[#f5c64b]" /> Ver demonstração</a>
              </div>
              <div className="mt-5 flex flex-wrap gap-x-4 gap-y-2 text-[10px] font-semibold text-white/85 sm:gap-x-5"><span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5 text-[#a5e45b]"/> Seguro e confiável</span><span className="inline-flex items-center gap-1.5"><Activity className="h-3.5 w-3.5 text-[#a5e45b]"/> Fácil de usar</span><span className="inline-flex items-center gap-1.5"><Users className="h-3.5 w-3.5 text-[#a5e45b]"/> Suporte especializado</span></div>
            </div>

            <div className="pointer-events-none absolute bottom-24 right-[-4%] top-0 hidden w-[65%] lg:block">
              <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_54%_50%,rgba(245,198,75,.17),transparent_58%)]" />
              <img src="/images/marketing/hula-mascot-hero.webp" alt="Mascote inteligente Hula Agro" className="absolute bottom-[-1%] left-[1%] h-[108%] w-[61%] object-cover object-[center_25%] drop-shadow-[0_20px_28px_rgba(0,0,0,.28)]" />
              <div className="absolute right-[2%] top-[13%] flex w-[190px] flex-col gap-2.5 xl:right-[4%] xl:w-[218px]"><MetricCard icon={Egg} label="Lotes activos" value="68" trend="12%"/><MetricCard icon={HeartPulse} label="Mortalidade" value="2,35%" trend="8,6%" trendDown/><MetricCard icon={BarChart3} label="Produção hoje" value="45.680" trend="15,3%"/></div>
            </div>
            <div className="relative mt-7 h-[300px] overflow-hidden rounded-2xl border border-white/15 bg-[#0a4b2d]/60 lg:hidden">
              <img src="/images/marketing/hula-mascot-hero.webp" alt="Mascote inteligente Hula Agro" className="absolute inset-0 h-full w-full object-cover object-[center_22%]" />
              <div className="absolute bottom-3 left-3 rounded-lg bg-white/95 px-3 py-2 text-[10px] font-bold text-[#123a25] shadow-xl">Assistente inteligente Hula Agro</div>
            </div>
          </div>

          <div className="absolute inset-x-4 bottom-3 z-20 grid grid-cols-2 gap-1 rounded-2xl border border-white/80 bg-[#fbfcf8] p-2.5 text-[#10271a] shadow-[0_12px_35px_rgba(0,0,0,.18)] sm:inset-x-7 sm:grid-cols-4 sm:gap-0 sm:px-3 sm:py-3.5 lg:inset-x-7">
            {highlights.map(({ icon: Icon, title, description }, index) => <div key={title} className={`flex items-center gap-2.5 px-2 py-2 sm:px-3 ${index > 0 ? 'sm:border-l sm:border-[#dce4d9]' : ''}`}><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#e8f4e5] text-[#08713b]"><Icon className="h-5 w-5" strokeWidth={2.2}/></span><span className="min-w-0"><strong className="block text-[11px] font-extrabold sm:text-xs">{title}</strong><span className="mt-0.5 block text-[9px] leading-3.5 text-[#66736a] sm:text-[10px]">{description}</span></span></div>)}
          </div>
        </section>

        <section id="funcionalidades" className="scroll-mt-8 px-2 py-12 sm:px-5 sm:py-14">
          <div className="mx-auto max-w-3xl text-center"><span className="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.18em] text-[#248345]"><span className="h-0.5 w-7 bg-[#76bd35]"/> Funcionalidades</span><h2 className="mt-3 text-2xl font-extrabold tracking-[-.04em] text-[#10291c] sm:text-3xl">Tudo o que precisa para gerir melhor</h2><p className="mx-auto mt-2 max-w-2xl text-xs leading-6 text-[#68766d] sm:text-sm">Uma plataforma completa para uma avicultura mais produtiva e rentável.</p></div>
          <div className="mt-7 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">{modules.map(({ icon: Icon, title, text }) => <article key={title} className="group flex min-h-[88px] items-center gap-3 rounded-2xl border border-[#e5ebe2] bg-white p-4 shadow-[0_5px_18px_rgba(21,55,34,.035)] transition duration-300 hover:-translate-y-0.5 hover:border-[#b9d9a8] hover:shadow-[0_12px_25px_rgba(21,55,34,.08)]"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#edf6e9] text-[#14753d] transition group-hover:bg-[#0b5a31] group-hover:text-white"><Icon className="h-5 w-5"/></span><span><strong className="block text-xs font-extrabold text-[#153323]">{title}</strong><span className="mt-1 block text-[10px] leading-4 text-[#6a776e]">{text}</span></span></article>)}</div>
        </section>

        <section id="como-funciona" className="mx-1 mb-3 flex flex-col items-center justify-between gap-4 overflow-hidden rounded-[22px] bg-[linear-gradient(110deg,#07562f,#063b25_68%,#0b6839)] px-6 py-5 text-white shadow-[0_10px_28px_rgba(4,62,34,.14)] sm:mx-5 sm:flex-row sm:px-9"><div className="flex items-center gap-4"><span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#a5df35]/15 text-[#a5df35]"><TrendingUp className="h-7 w-7"/></span><span><strong className="block text-base font-extrabold sm:text-lg">Junte-se a produtores mais inteligentes!</strong><span className="mt-1 block text-[11px] text-white/75">Transforme a sua avicultura com a tecnologia Hula Agro.</span></span></div><Link href="/inscrever" className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-[#f5c64b] px-5 py-3 text-xs font-extrabold text-[#172719] transition hover:-translate-y-0.5 hover:bg-[#ffda70]">Criar conta agora <ArrowRight className="h-4 w-4"/></Link></section>

        <footer id="sobre" className="mt-3 flex flex-col items-center justify-between gap-4 bg-[#063b25] px-5 py-5 text-white sm:flex-row sm:px-8"><Brand light compact/><nav className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-[10px] text-white/75"><a href="#inicio" className="hover:text-white">Início</a><span className="text-white/25">|</span><a href="#funcionalidades" className="hover:text-white">Funcionalidades</a><span className="text-white/25">|</span><a href="#beneficios" className="hover:text-white">Benefícios</a><span className="text-white/25">|</span><a href="#como-funciona" className="hover:text-white">Como funciona</a><span className="text-white/25">|</span><a href="#sobre" className="hover:text-white">Sobre nós</a></nav><span className="text-center text-[9px] text-white/60">© {new Date().getFullYear()} Hula Agro. Todos os direitos reservados.</span></footer>
      </div>
    </main>
  )
}
