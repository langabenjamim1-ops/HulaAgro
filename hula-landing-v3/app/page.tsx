import Image from 'next/image'
import Link from 'next/link'
import {
  Activity, ArrowRight, ArrowUpRight, BarChart3, Check,
  ChevronRight, ClipboardCheck, Egg, HeartPulse, LineChart,
  ShieldCheck, Sprout, ThermometerSun, Wheat, Zap,
} from 'lucide-react'

const capabilities = [
  { icon: Egg, number: '01', title: 'Produção e classificação', description: 'Registe a produção, acompanhe a postura e organize a classificação dos ovos por categoria e qualidade.' },
  { icon: HeartPulse, number: '02', title: 'Sanidade e biossegurança', description: 'Acompanhe vacinações, ocorrências, mortalidade e tarefas sanitárias de cada lote.' },
  { icon: Wheat, number: '03', title: 'Alimentação e FCR', description: 'Controle o consumo de ração e acompanhe a conversão alimentar para perceber melhor o desempenho.' },
  { icon: ThermometerSun, number: '04', title: 'Ambiente do aviário', description: 'Organize a monitorização das condições ambientais e acompanhe os indicadores disponíveis.' },
  { icon: BarChart3, number: '05', title: 'Custos e rentabilidade', description: 'Centralize despesas, receitas e indicadores para compreender os resultados da exploração.' },
  { icon: ClipboardCheck, number: '06', title: 'Registos e relatórios', description: 'Consulte a informação organizada e transforme os registos diários em relatórios úteis.' },
]

const steps = [
  { n: '01', title: 'Organize a exploração', text: 'Configure os aviários, lotes e dados essenciais da sua operação.' },
  { n: '02', title: 'Registe o dia a dia', text: 'Mantenha produção, alimentação, sanidade e ocorrências actualizadas.' },
  { n: '03', title: 'Acompanhe os resultados', text: 'Consulte indicadores e relatórios para tomar decisões com mais clareza.' },
]

const highlights = ['Informação centralizada', 'Acompanhamento por lote', 'Relatórios organizados', 'Acesso a partir de qualquer lugar']

function Brand() {
  return (
    <Link href="/" aria-label="Hula Agro - página inicial" className="group inline-flex items-center gap-3">
      <Image src="/images/marketing/hula-agro-logo.png" alt="" width={48} height={48} className="h-11 w-11 object-contain transition duration-300 group-hover:scale-105" priority />
      <span className="leading-tight"><strong className="block text-[21px] font-black tracking-[-.045em] text-white">Hula Agro</strong><span className="mt-0.5 block text-[10px] font-semibold tracking-[.13em] text-emerald-100/70">GESTÃO AVÍCOLA INTELIGENTE</span></span>
    </Link>
  )
}

export default function Home() {
  return (
    <main className="min-h-screen overflow-hidden bg-[#f7f8f4] text-[#1c3023]">
      {/* Navigation */}
      <header className="relative z-30 border-b border-white/10 bg-[#102f20] text-white">
        <div className="mx-auto flex min-h-[82px] max-w-[1440px] items-center justify-between gap-5 px-5 sm:px-8 lg:px-12">
          <Brand />
          <nav aria-label="Navegação principal" className="hidden items-center gap-8 text-[13px] font-semibold text-white/75 lg:flex">
            <a href="#solucao" className="transition hover:text-[#f2c65e]">A plataforma</a>
            <a href="#funcionalidades" className="transition hover:text-[#f2c65e]">Funcionalidades</a>
            <a href="#como-funciona" className="transition hover:text-[#f2c65e]">Como funciona</a>
            <a href="#sobre" className="transition hover:text-[#f2c65e]">Sobre o Hula Agro</a>
          </nav>
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <Link href="/entrar" className="rounded-xl px-3 py-2.5 text-xs font-bold text-white/90 transition hover:bg-white/10 sm:px-4 sm:text-sm">Entrar</Link>
            <Link href="/inscrever" className="inline-flex items-center gap-2 rounded-xl bg-[#f2c65e] px-3.5 py-2.5 text-xs font-extrabold text-[#173321] shadow-[0_8px_24px_rgba(242,198,94,.18)] transition hover:-translate-y-0.5 hover:bg-[#ffda7b] sm:px-5 sm:text-sm">Começar agora <ArrowUpRight size={15} /></Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section id="solucao" className="relative isolate min-h-[700px] overflow-hidden bg-[#0d2d1e] text-white lg:min-h-[720px]">
        <Image src="/images/marketing/poultry-farm.jpg" alt="Interior de uma exploração avícola" fill priority sizes="100vw" className="-z-30 object-cover object-center" />
        <div className="absolute inset-0 -z-20 bg-[linear-gradient(90deg,rgba(5,29,19,.98)_0%,rgba(7,39,24,.94)_38%,rgba(7,39,24,.76)_66%,rgba(7,39,24,.45)_100%)]" />
        <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_76%_45%,rgba(190,220,133,.18),transparent_35%)]" />
        <div className="relative mx-auto grid max-w-[1440px] items-center gap-12 px-5 pb-36 pt-16 sm:px-8 sm:pt-20 lg:min-h-[650px] lg:grid-cols-[1.03fr_.97fr] lg:px-12 lg:pb-40 lg:pt-16">
          <div className="relative z-10 max-w-[680px]">
            <div className="mb-7 inline-flex items-center gap-2.5 rounded-full border border-lime-200/25 bg-white/[.08] px-4 py-2.5 text-[11px] font-bold tracking-[.12em] text-lime-100 shadow-lg backdrop-blur-md sm:text-xs"><span className="h-2 w-2 rounded-full bg-[#b9df78] shadow-[0_0_12px_#b9df78]" /> GESTÃO AVÍCOLA NUM SÓ LUGAR</div>
            <h1 className="max-w-[720px] text-[clamp(2.75rem,5.4vw,5.2rem)] font-black leading-[.99] tracking-[-.06em]">A sua produção merece uma <span className="text-[#f2c65e]">gestão mais inteligente.</span></h1>
            <p className="mt-7 max-w-[590px] text-[15px] leading-7 text-emerald-50/80 sm:text-[17px] sm:leading-8">O Hula Agro reúne a gestão da exploração avícola numa plataforma: acompanhe os lotes, organize os registos, analise os indicadores e tenha mais clareza em cada decisão.</p>
            <div className="mt-9 flex flex-wrap gap-3.5">
              <Link href="/inscrever" className="inline-flex min-h-14 items-center gap-3 rounded-xl bg-[#f2c65e] px-6 text-sm font-black text-[#173321] shadow-[0_14px_35px_rgba(0,0,0,.22)] transition hover:-translate-y-1 hover:bg-[#ffda7b]">Começar a utilizar <ArrowRight size={17} /></Link>
              <a href="#funcionalidades" className="inline-flex min-h-14 items-center gap-2.5 rounded-xl border border-white/30 bg-white/[.07] px-5 text-sm font-bold text-white backdrop-blur transition hover:border-white/60 hover:bg-white/[.13]"><Activity size={17} /> Explorar funcionalidades</a>
            </div>
            <div className="mt-9 flex flex-wrap gap-x-6 gap-y-3 text-[11px] font-semibold text-emerald-50/75 sm:text-xs">{highlights.map((item) => <span key={item} className="inline-flex items-center gap-2"><Check size={14} className="text-[#c7e68f]" />{item}</span>)}</div>
          </div>

          {/* Mascot + illustrative product cards */}
          <div className="relative mx-auto flex min-h-[430px] w-full max-w-[620px] items-center justify-center lg:min-h-[520px]">
            <div className="absolute left-1/2 top-1/2 h-[390px] w-[390px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/10 bg-white/[.035] shadow-[0_0_100px_rgba(182,220,126,.12)] sm:h-[480px] sm:w-[480px]" />
            <div className="absolute left-1/2 top-1/2 h-[310px] w-[310px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#9bc66c]/20 blur-[80px] sm:h-[390px] sm:w-[390px]" />
            <div className="relative h-[330px] w-[330px] overflow-hidden rounded-full border-[7px] border-white/20 bg-[#21452d] shadow-[0_35px_100px_rgba(0,0,0,.42)] sm:h-[420px] sm:w-[420px]">
              <Image src="/images/marketing/hula-ai-mascot.png" alt="Mascote inteligente do Hula Agro" fill priority sizes="420px" className="object-cover" />
            </div>
            <div className="absolute left-0 top-[9%] rounded-2xl border border-white/70 bg-white/95 p-3.5 text-[#203b29] shadow-[0_18px_45px_rgba(0,0,0,.22)] backdrop-blur sm:left-[-2%] sm:p-4">
              <div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-[#edf5e8] text-[#39764a]"><Egg size={21} /></span><span><small className="block text-[10px] font-semibold text-[#748174]">Gestão de produção</small><strong className="text-sm font-extrabold">Lotes organizados</strong></span></div>
            </div>
            <div className="absolute right-0 top-[27%] rounded-2xl border border-white/70 bg-white/95 p-3.5 text-[#203b29] shadow-[0_18px_45px_rgba(0,0,0,.22)] sm:right-[-1%] sm:p-4">
              <div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-[#fff5dc] text-[#b88922]"><LineChart size={21} /></span><span><small className="block text-[10px] font-semibold text-[#748174]">Análise de desempenho</small><strong className="text-sm font-extrabold">Indicadores claros</strong></span></div>
            </div>
            <div className="absolute bottom-[7%] left-[3%] rounded-2xl border border-white/70 bg-white/95 p-3.5 text-[#203b29] shadow-[0_18px_45px_rgba(0,0,0,.22)] sm:p-4">
              <div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-[#edf5e8] text-[#39764a]"><ShieldCheck size={21} /></span><span><small className="block text-[10px] font-semibold text-[#748174]">Controlo da exploração</small><strong className="text-sm font-extrabold">Informação centralizada</strong></span></div>
            </div>
            <div className="absolute bottom-[1%] right-[3%] inline-flex items-center gap-2 rounded-full border border-white/20 bg-[#103b27]/90 px-3.5 py-2 text-[10px] font-bold text-emerald-50 shadow-lg backdrop-blur"><span className="h-2 w-2 rounded-full bg-[#b9df78]" /> Assistente Avícola integrado</div>
          </div>
        </div>

        {/* Capability ribbon */}
        <div className="absolute bottom-0 left-1/2 z-10 w-[calc(100%-2.5rem)] max-w-[1320px] -translate-x-1/2 translate-y-0 overflow-hidden rounded-t-[24px] border border-[#e7ece3] bg-white text-[#1e3b29] shadow-[0_-18px_55px_rgba(0,0,0,.16)]">
          <div className="grid grid-cols-2 divide-x divide-y divide-[#e8ede5] sm:grid-cols-4 sm:divide-y-0">
            {[
              { icon: HeartPulse, title: 'Sanidade', text: 'Acompanhamento sanitário' },
              { icon: Wheat, title: 'Alimentação', text: 'Consumo e conversão' },
              { icon: ThermometerSun, title: 'Ambiente', text: 'Condições do aviário' },
              { icon: BarChart3, title: 'Resultados', text: 'Indicadores e relatórios' },
            ].map(({ icon: Icon, title, text }) => <div key={title} className="flex items-center gap-3 px-4 py-4 sm:px-6 sm:py-5"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#eef5e9] text-[#39764a]"><Icon size={20} /></span><span><strong className="block text-xs font-extrabold sm:text-sm">{title}</strong><small className="mt-1 block text-[10px] text-[#7a867b] sm:text-[11px]">{text}</small></span></div>)}
          </div>
        </div>
      </section>

      {/* Intro / positioning */}
      <section className="mx-auto max-w-[1320px] px-5 pb-16 pt-24 sm:px-8 sm:pt-28 lg:px-12 lg:pb-24">
        <div className="grid gap-8 lg:grid-cols-[.72fr_1.28fr] lg:items-end">
          <div><span className="text-[10px] font-black uppercase tracking-[.22em] text-[#779456]">Uma visão completa da operação</span><h2 className="mt-4 max-w-xl text-3xl font-black leading-tight tracking-[-.045em] text-[#183824] sm:text-4xl">Menos informação dispersa. <span className="text-[#6b8d4c]">Mais controlo.</span></h2></div>
          <p className="max-w-2xl text-sm leading-7 text-[#6c796e] sm:text-base sm:leading-8">Da entrada dos pintos à análise dos resultados, o Hula Agro ajuda a estruturar a informação da exploração para que a equipa saiba o que acontece e o gestor consiga acompanhar o desempenho.</p>
        </div>
      </section>

      {/* Features */}
      <section id="funcionalidades" className="bg-white py-20 sm:py-24">
        <div className="mx-auto max-w-[1320px] px-5 sm:px-8 lg:px-12">
          <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
            <div className="max-w-2xl"><span className="text-[10px] font-black uppercase tracking-[.22em] text-[#779456]">Funcionalidades</span><h2 className="mt-3 text-3xl font-black tracking-[-.045em] text-[#183824] sm:text-4xl">Tudo ligado ao dia a dia do aviário.</h2></div>
            <p className="max-w-md text-sm leading-7 text-[#758075]">Módulos pensados para apoiar a gestão operacional, produtiva e financeira da exploração.</p>
          </div>
          <div className="mt-11 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {capabilities.map(({ icon: Icon, number, title, description }) => <article key={title} className="group relative overflow-hidden rounded-[22px] border border-[#e6ebe2] bg-[#fbfcf9] p-6 transition duration-300 hover:-translate-y-1 hover:border-[#c7d8bb] hover:bg-white hover:shadow-[0_22px_55px_rgba(27,59,35,.09)] sm:p-7"><div className="flex items-start justify-between"><span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#edf4e8] text-[#47734a] transition group-hover:bg-[#dfead6]"><Icon size={23} /></span><span className="text-xs font-black tracking-[.16em] text-[#c0cbb9]">{number}</span></div><h3 className="mt-6 text-lg font-extrabold tracking-tight text-[#203c29]">{title}</h3><p className="mt-3 text-sm leading-6 text-[#758075]">{description}</p><div className="mt-6 flex items-center gap-2 text-xs font-extrabold text-[#527b4d]">Conhecer módulo <ChevronRight size={15} className="transition group-hover:translate-x-1" /></div></article>)}
          </div>
        </div>
      </section>

      {/* Product showcase */}
      <section id="sobre" className="relative overflow-hidden bg-[#eef3e9] py-20 sm:py-24">
        <div className="absolute -right-36 top-0 h-[420px] w-[420px] rounded-full bg-[#dbe8d0] blur-3xl" />
        <div className="relative mx-auto grid max-w-[1320px] items-center gap-14 px-5 sm:px-8 lg:grid-cols-[.9fr_1.1fr] lg:px-12">
          <div>
            <span className="text-[10px] font-black uppercase tracking-[.22em] text-[#779456]">Informação que trabalha consigo</span>
            <h2 className="mt-4 text-3xl font-black leading-tight tracking-[-.05em] text-[#183824] sm:text-[42px]">Veja a exploração com outra perspectiva.</h2>
            <p className="mt-5 max-w-lg text-sm leading-7 text-[#68766a] sm:text-base">Tenha uma visão organizada dos principais processos. Consulte os registos, acompanhe os lotes e reúna os dados necessários para avaliar a actividade.</p>
            <ul className="mt-7 space-y-3.5">{[
              'Acompanhe os principais registos da produção',
              'Organize informação por aviário e por lote',
              'Consulte indicadores e relatórios de gestão',
              'Apoie a equipa com informação acessível',
            ].map((line) => <li key={line} className="flex items-start gap-3 text-sm font-semibold text-[#344a38]"><span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#dcebd3] text-[#3d7b48]"><Check size={12} /></span>{line}</li>)}</ul>
            <Link href="/inscrever" className="mt-9 inline-flex items-center gap-3 rounded-xl bg-[#173d27] px-6 py-3.5 text-sm font-extrabold text-white shadow-lg transition hover:-translate-y-0.5 hover:bg-[#245637]">Conhecer o Hula Agro <ArrowRight size={16} /></Link>
          </div>

          {/* Illustrative dashboard preview: deliberately not connected to production data */}
          <div className="relative mx-auto w-full max-w-[650px]">
            <div className="absolute -inset-5 rounded-[32px] bg-[#b6cda6]/40 blur-2xl" />
            <div className="relative overflow-hidden rounded-[23px] border border-[#dfe7da] bg-white shadow-[0_30px_90px_rgba(29,57,35,.17)]">
              <div className="flex items-center justify-between border-b border-[#edf0eb] px-5 py-4"><div className="flex items-center gap-2"><span className="flex gap-1"><i className="h-2 w-2 rounded-full bg-[#e9a49a]"/><i className="h-2 w-2 rounded-full bg-[#e9c56f]"/><i className="h-2 w-2 rounded-full bg-[#9ac89b]"/></span><span className="ml-2 text-[10px] font-bold text-[#7d887d]">Hula Agro · Visão geral</span></div><span className="rounded-full bg-[#f0f5eb] px-2.5 py-1 text-[9px] font-bold text-[#56764c]">Pré-visualização ilustrativa</span></div>
              <div className="grid gap-4 p-5 sm:p-6">
                <div className="flex items-center justify-between"><div><p className="text-[10px] font-semibold text-[#829083]">PAINEL DE GESTÃO</p><h3 className="mt-1 text-lg font-black text-[#203c29]">Resumo da exploração</h3></div><span className="rounded-lg border border-[#e7ece4] px-3 py-2 text-[10px] font-bold text-[#68776b]">Este mês⌄</span></div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {[
                    { label: 'Lotes', value: 'Gestão', icon: Egg },
                    { label: 'Sanidade', value: 'Registos', icon: HeartPulse },
                    { label: 'Alimentação', value: 'Consumo', icon: Wheat },
                    { label: 'Relatórios', value: 'Análise', icon: BarChart3 },
                  ].map(({ label, value, icon: Icon }) => <div key={label} className="rounded-xl border border-[#edf0eb] bg-[#fbfcfa] p-3"><Icon size={17} className="text-[#66884e]"/><p className="mt-3 text-[9px] font-semibold text-[#849084]">{label}</p><p className="mt-1 text-xs font-black text-[#2d4934]">{value}</p></div>)}
                </div>
                <div className="grid gap-3 sm:grid-cols-[1.2fr_.8fr]">
                  <div className="rounded-xl border border-[#edf0eb] p-4"><div className="flex items-center justify-between"><span className="text-xs font-extrabold text-[#344a38]">Acompanhamento</span><Activity size={16} className="text-[#71935a]"/></div><div className="mt-5 flex h-[105px] items-end gap-2 border-b border-[#edf0eb] px-1">{[38,56,47,70,61,82,67,92,76,88,72,98].map((height, i) => <span key={i} className="flex-1 rounded-t-[4px] bg-gradient-to-t from-[#557d4b] to-[#b5d09a]" style={{ height: `${height}%` }}/>)}</div><div className="mt-2 flex justify-between text-[8px] font-semibold text-[#9aa49a]"><span>Semana 1</span><span>Semana 2</span><span>Semana 3</span><span>Semana 4</span></div></div>
                  <div className="rounded-xl border border-[#edf0eb] p-4"><span className="text-xs font-extrabold text-[#344a38]">Áreas de gestão</span><div className="mt-4 space-y-3">{[['Produção','w-[88%]'],['Sanidade','w-[72%]'],['Alimentação','w-[81%]'],['Financeiro','w-[64%]']].map(([name,width]) => <div key={name}><div className="mb-1 flex justify-between text-[9px] font-semibold text-[#788579]"><span>{name}</span><span>Organização</span></div><div className="h-1.5 overflow-hidden rounded-full bg-[#edf1e9]"><div className={`h-full rounded-full bg-[#71935a] ${width}`}/></div></div>)}</div></div>
                </div>
              </div>
            </div>
            <p className="relative mt-3 text-center text-[10px] text-[#899589]">Elementos demonstrativos para ilustrar a interface. Não representam dados reais.</p>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="como-funciona" className="bg-white py-20 sm:py-24">
        <div className="mx-auto max-w-[1320px] px-5 sm:px-8 lg:px-12">
          <div className="mx-auto max-w-2xl text-center"><span className="text-[10px] font-black uppercase tracking-[.22em] text-[#779456]">Comece de forma simples</span><h2 className="mt-3 text-3xl font-black tracking-[-.045em] text-[#183824] sm:text-4xl">Da rotina aos resultados, passo a passo.</h2><p className="mt-4 text-sm leading-7 text-[#758075]">Uma forma estruturada de reunir a informação e acompanhar a actividade da sua exploração.</p></div>
          <div className="mt-12 grid gap-5 md:grid-cols-3">{steps.map((step, index) => <article key={step.n} className="relative rounded-[22px] border border-[#e7ece3] bg-[#fbfcf9] p-7"><div className="flex items-center justify-between"><span className="text-4xl font-black tracking-[-.06em] text-[#d4dfcc]">{step.n}</span>{index < 2 && <ArrowRight className="hidden text-[#a2b79a] md:block" size={21}/>}</div><h3 className="mt-7 text-lg font-extrabold text-[#203c29]">{step.title}</h3><p className="mt-3 text-sm leading-6 text-[#758075]">{step.text}</p></article>)}</div>
        </div>
      </section>

      {/* AI assistant */}
      <section className="relative isolate overflow-hidden bg-[#123923] py-16 text-white sm:py-20">
        <div className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_78%_50%,rgba(173,211,125,.17),transparent_28%)]" />
        <div className="mx-auto grid max-w-[1320px] items-center gap-8 px-5 sm:px-8 md:grid-cols-[1fr_220px] lg:px-12">
          <div><span className="inline-flex items-center gap-2 text-[10px] font-black uppercase tracking-[.22em] text-[#c6df9b]"><Zap size={14}/> Assistente Avícola</span><h2 className="mt-3 max-w-3xl text-3xl font-black tracking-[-.045em] sm:text-4xl">Uma ajuda inteligente para compreender melhor a sua exploração.</h2><p className="mt-4 max-w-2xl text-sm leading-7 text-emerald-50/75 sm:text-base">Consulte o Assistente Avícola para explorar informação da plataforma, esclarecer dúvidas de gestão e obter apoio na análise dos dados disponíveis.</p><Link href="/entrar" className="mt-7 inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-extrabold text-[#173d27] transition hover:-translate-y-0.5 hover:bg-[#f1f6ec]">Aceder ao assistente <ArrowRight size={16}/></Link></div>
          <div className="relative mx-auto h-[190px] w-[190px] overflow-hidden rounded-full border-4 border-white/15 bg-[#244a30] shadow-[0_20px_60px_rgba(0,0,0,.28)]"><Image src="/images/marketing/hula-ai-mascot.png" alt="Mascote do Assistente Avícola Hula Agro" fill sizes="190px" className="object-cover"/></div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="bg-[#f2f5ee] px-5 py-16 sm:px-8 sm:py-20">
        <div className="relative mx-auto max-w-[1320px] overflow-hidden rounded-[28px] bg-[#f0c65e] px-7 py-10 text-[#173321] shadow-[0_20px_55px_rgba(34,64,36,.10)] sm:px-12 sm:py-12 lg:px-16">
          <div className="absolute -right-16 -top-24 h-72 w-72 rounded-full border-[42px] border-white/15"/><div className="absolute -bottom-32 right-[18%] h-64 w-64 rounded-full bg-white/10 blur-2xl"/>
          <div className="relative flex flex-col justify-between gap-8 md:flex-row md:items-center"><div className="max-w-2xl"><span className="text-[10px] font-black uppercase tracking-[.2em] text-[#536d39]">O próximo passo começa aqui</span><h2 className="mt-3 text-3xl font-black leading-tight tracking-[-.05em] sm:text-4xl">Dê mais clareza e organização à gestão do seu aviário.</h2><p className="mt-3 max-w-xl text-sm leading-6 text-[#465a38]">Conheça o Hula Agro e reúna num só lugar a informação essencial da sua exploração.</p></div><div className="flex shrink-0 flex-wrap gap-3"><Link href="/entrar" className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#8d9b5d]/50 bg-white/30 px-5 py-3.5 text-sm font-extrabold text-[#173321] transition hover:bg-white/55">Já tenho conta</Link><Link href="/inscrever" className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#173d27] px-5 py-3.5 text-sm font-extrabold text-white shadow-lg transition hover:-translate-y-0.5 hover:bg-[#245637]">Criar conta <ArrowRight size={16}/></Link></div></div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-[#0d2d1e] text-white">
        <div className="mx-auto grid max-w-[1320px] gap-10 px-5 py-12 sm:px-8 md:grid-cols-[1.3fr_.7fr_.7fr] lg:px-12">
          <div><Brand/><p className="mt-5 max-w-sm text-xs leading-6 text-emerald-50/60">Tecnologia para organizar a gestão, acompanhar a produção e apoiar decisões na actividade avícola.</p></div>
          <div><h3 className="text-xs font-extrabold text-white">Explorar</h3><div className="mt-4 flex flex-col gap-3 text-xs text-emerald-50/65"><a href="#funcionalidades" className="hover:text-white">Funcionalidades</a><a href="#como-funciona" className="hover:text-white">Como funciona</a><a href="#sobre" className="hover:text-white">A plataforma</a></div></div>
          <div><h3 className="text-xs font-extrabold text-white">Acesso</h3><div className="mt-4 flex flex-col gap-3 text-xs text-emerald-50/65"><Link href="/entrar" className="hover:text-white">Entrar na plataforma</Link><Link href="/inscrever" className="hover:text-white">Criar conta</Link></div></div>
        </div>
        <div className="border-t border-white/10"><div className="mx-auto flex max-w-[1320px] flex-col gap-2 px-5 py-5 text-[10px] text-emerald-50/45 sm:px-8 md:flex-row md:items-center md:justify-between lg:px-12"><span>© {new Date().getFullYear()} Hula Agro. Todos os direitos reservados.</span><span>Gestão Avícola Inteligente</span></div></div>
      </footer>
    </main>
  )
}
