import Link from 'next/link'
import {
  Activity,
  ArrowRight,
  BarChart3,
  Bell,
  Bird,
  Bot,
  Camera,
  Check,
  ClipboardList,
  Coins,
  Egg,
  HeartPulse,
  House,
  Leaf,
  Menu,
  ShieldCheck,
  Smartphone,
  Thermometer,
  TrendingUp,
  Users,
  Wheat,
  WifiOff,
  Truck,
  ChevronDown,
  Store,
  Fan,
  MapPin,
  Hash,
} from 'lucide-react'

/* ───────────────────────────── Conteúdo ───────────────────────────── */

const navLinks = [
  { href: '#inicio', label: 'Início' },
  { href: '#assistente-ia', label: 'Assistente IA' },
  { href: '#video-ia', label: 'Vídeo IA' },
  { href: '#automacao', label: 'Automação' },
  { href: '#funcionalidades', label: 'Funcionalidades' },
  { href: '#beneficios', label: 'Benefícios' },
  { href: '#como-funciona', label: 'Como funciona' },
  { href: '#faq', label: 'Perguntas' },
]

const highlights = [
  { icon: HeartPulse, title: 'Sanidade', description: 'Vacinação, doenças e mortalidade.' },
  { icon: Wheat, title: 'Alimentação', description: 'Consumo de ração e FCR.' },
  { icon: Thermometer, title: 'Ambiente', description: 'Temperatura, humidade e bem-estar.' },
  { icon: BarChart3, title: 'Relatórios', description: 'Custos e resultados num só lugar.' },
]

const aiCapabilities = [
  { icon: BarChart3, title: 'Responde com os seus dados', text: 'Consulta os registos da sua exploração, como lotes, consumos, mortalidade e custos.' },
  { icon: Wheat, title: 'Apoia o planeamento da ração', text: 'Ajuda a estimar necessidades e a acompanhar a conversão alimentar.' },
  { icon: Coins, title: 'Explica custos e margem', text: 'Mostra onde está o dinheiro, em Meticais, para decidir com números.' },
  { icon: ShieldCheck, title: 'Orienta, com prudência', text: 'Dá recomendações práticas. Em casos de doença, encaminha para o veterinário.' },
]

const aiExamples = [
  { q: 'Por que a mortalidade aumentou esta semana?', a: 'Comparo os registos de cada lote para ver onde a subida se concentra e cruzo com o ambiente e a sanidade. Depois indico o que verificar primeiro.' },
  { q: 'Quanta ração preciso nos próximos 14 dias?', a: 'Parto do consumo registado, do número de aves activas e da idade de cada lote para estimar a quantidade e assinalar o que falta registar.' },
  { q: 'Qual lote tem o melhor FCR?', a: 'Calculo a conversão alimentar dos lotes com dados de ração e peso, ordeno-os e explico as diferenças mais relevantes.' },
  { q: 'Como está a minha margem este mês?', a: 'Junto receitas e despesas registadas no período e mostro os custos que mais pesam no resultado.' },
]

const modules = [
  { icon: Egg, title: 'Produção e classificação', text: 'Lotes, postura, recolha e classificação da produção, para frangos de corte e poedeiras.' },
  { icon: ShieldCheck, title: 'Sanidade e biossegurança', text: 'Vacinações, tratamentos, ocorrências e medidas preventivas organizadas por lote.' },
  { icon: Wheat, title: 'Alimentação e nutrição', text: 'Consumo de ração, conversão alimentar e comparação entre rações e lotes.' },
  { icon: Thermometer, title: 'Ambiência automática', text: 'Sensores integrados com ajuste automático da temperatura e alertas de desvio.' },
  { icon: Coins, title: 'Custos e rentabilidade', text: 'Despesas, receitas, perdas e valorização, em Meticais (MT).' },
  { icon: Truck, title: 'Gestão de frota', text: 'Veículos, localização GPS e relatórios (Wialon) dentro do próprio sistema.' },
  { icon: Camera, title: 'Câmaras com visão por IA', text: 'Veja o galpão, conte as aves, meça a temperatura e analise o comportamento, tudo no sistema.' },
  { icon: Store, title: 'Marketplace', text: 'Compre e venda aves, ovos, ração e insumos directamente na plataforma.' },
  { icon: Bell, title: 'Notificações multicanal', text: 'Alertas por WhatsApp, SMS, Telegram e email, onde estiver.' },
  { icon: Users, title: 'Recursos humanos', text: 'Equipa, folha salarial e férias organizadas junto da operação.' },
  { icon: ClipboardList, title: 'Compras e stocks', text: 'Fornecedores, compras e consumíveis para nunca ficar sem o essencial.' },
  { icon: BarChart3, title: 'Relatórios e análises', text: 'Comparação de lotes e rações, indicadores e relatórios para decidir melhor.' },
]

const benefits = [
  { icon: TrendingUp, title: 'Decisões mais rápidas', text: 'Indicadores actualizados no painel, sem folhas de cálculo dispersas.' },
  { icon: Coins, title: 'Menos perdas, mais margem', text: 'Veja onde se perde dinheiro: mortalidade, ração e desvios por lote.' },
  { icon: Smartphone, title: 'Instale como aplicação', text: 'Funciona no telemóvel, tablet e computador, como app instalável (PWA).' },
  { icon: WifiOff, title: 'Funciona com ligação fraca', text: 'Regista no campo mesmo sem internet; os dados sincronizam quando voltar.' },
  { icon: ShieldCheck, title: 'Dados seguros', text: 'Acesso com conta e palavra-passe, ou com Google, sobre infraestrutura Supabase.' },
  { icon: Bot, title: 'IA ao seu lado', text: 'Um assistente que conhece a sua exploração e responde em segundos.' },
]

const steps = [
  { n: '01', title: 'Crie a sua conta', text: 'Registe-se em poucos minutos com email ou Google e configure a sua exploração.' },
  { n: '02', title: 'Registe aviários e lotes', text: 'Adicione instalações, lotes, genética e os registos diários da produção.' },
  { n: '03', title: 'Acompanhe no painel', text: 'Veja produção, sanidade, ambiente e custos em tempo real num só dashboard.' },
  { n: '04', title: 'Decida com a IA', text: 'Pergunte ao assistente, receba alertas e acções sugeridas para melhorar resultados.' },
]

const faqs = [
  { q: 'Para que tipo de produção serve o Hula Agro?', a: 'Para frangos de corte e galinhas poedeiras, com gestão de lotes, produção, sanidade, alimentação, ambiente e custos.' },
  { q: 'O assistente de IA vê os meus dados?', a: 'Sim, apenas os da sua própria exploração, para responder com base em lotes, consumos e finanças reais. Também responde a questões gerais de avicultura.' },
  { q: 'Como recebo os alertas?', a: 'Por WhatsApp, SMS, Telegram e email, conforme preferir, para reagir logo que algo sair do normal no aviário.' },
  { q: 'O sistema ajusta a temperatura sozinho?', a: 'Sim. A ambiência está integrada e o sistema ajusta a temperatura automaticamente, com alertas quando há desvios.' },
  { q: 'Posso ver o aviário à distância?', a: 'Sim. As câmaras integradas permitem acompanhar o galpão no próprio sistema, e a visão por IA conta as aves, mede a temperatura de cada uma e analisa o seu comportamento e actividade.' },
  { q: 'Posso usar no telemóvel?', a: 'Sim. O sistema é responsivo e pode ser instalado como aplicação no telemóvel, tablet ou computador.' },
  { q: 'E se não tiver internet no aviário?', a: 'Pode continuar a registar informação offline. Os dados são sincronizados quando a ligação regressar.' },
  { q: 'Os valores são em Meticais?', a: 'Sim. Custos, receitas e rentabilidade são apresentados em Meticais (MT).' },
]

/* ───────────────────────────── Vídeo por link ───────────────────────────── */

/**
 * Link do vídeo de demonstração. Defina NEXT_PUBLIC_DEMO_VIDEO_URL no .env.local
 * (e na Vercel) com um link do YouTube, Vimeo ou um .mp4 directo.
 * Sem a variável, usa o vídeo alojado no Cloudinary.
 */
const DEMO_VIDEO_URL = process.env.NEXT_PUBLIC_DEMO_VIDEO_URL ||
  'https://res.cloudinary.com/ds2rcvmvx/video/upload/v1796983781/Chicken_Counting-_Counting_Detection_and_Re-Identification_for_Multiple_Object_Tracking_l5v9hx.mp4'

/** Imagem de capa do vídeo (public/videos/capa-video-ia.jpg). */
const DEMO_VIDEO_POSTER = process.env.NEXT_PUBLIC_DEMO_VIDEO_POSTER || '/videos/capa-video-ia.jpg'

function getEmbedUrl(url: string): string | null {
  const yt = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})/)
  if (yt) return `https://www.youtube-nocookie.com/embed/${yt[1]}?rel=0&modestbranding=1`
  const vm = url.match(/vimeo\.com\/(?:video\/)?(\d+)/)
  if (vm) return `https://player.vimeo.com/video/${vm[1]}`
  return null
}

function DemoVideo() {
  const embed = getEmbedUrl(DEMO_VIDEO_URL)
  if (embed) {
    return (
      <iframe
        src={embed}
        title="Demonstração de contagem e seguimento de aves por visão computacional"
        className="aspect-video w-full"
        loading="lazy"
        allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
      />
    )
  }
  return (
    <video className="aspect-video w-full object-cover" controls muted loop playsInline preload="metadata" poster={DEMO_VIDEO_POSTER} aria-label="Demonstração de contagem e seguimento de aves por visão computacional">
      <source src={DEMO_VIDEO_URL} type="video/mp4" />
      O seu navegador não suporta vídeo.
    </video>
  )
}

/* ───────────────────────────── Componentes ───────────────────────────── */

function Brand({ light = false, compact = false }: { light?: boolean; compact?: boolean }) {
  return (
    <Link href="/" aria-label="Hula Agro — página inicial" className={`inline-flex items-center gap-2.5 ${light ? 'text-white' : 'text-[#073b25]'}`}>
      <span className={`relative flex shrink-0 items-center justify-center ${compact ? 'h-9 w-9' : 'h-11 w-11'}`}>
        <Leaf className="h-full w-full fill-[#79c82c] text-[#79c82c]" strokeWidth={1.5} />
        <Leaf className="absolute left-[30%] top-[18%] h-[58%] w-[58%] -rotate-45 fill-white text-white" strokeWidth={1.3} />
      </span>
      <span className="leading-none">
        <span className={`${compact ? 'text-[21px]' : 'text-[25px]'} block font-bold tracking-[-.06em]`}>Hula Agro</span>
        <span className={`mt-1 block text-[10px] font-medium tracking-wide ${light ? 'text-white/70' : 'text-[#65766b]'}`}>Gestão Avícola Inteligente</span>
      </span>
    </Link>
  )
}

function SectionTitle({ title, text, light = false }: { eyebrow?: string; title: string; text?: string; light?: boolean }) {
  return (
    <div className="mx-auto max-w-3xl text-center">
      <h2 className={`text-balance text-2xl font-bold tracking-[-.04em] sm:text-3xl lg:text-4xl ${light ? 'text-white' : 'text-[#10291c]'}`}>{title}</h2>
      {text && <p className={`mx-auto mt-3 max-w-2xl text-pretty text-sm leading-7 sm:text-base ${light ? 'text-white/75' : 'text-[#5d6c62]'}`}>{text}</p>}
    </div>
  )
}

function FeatureGrid({ items, cols }: { items: typeof modules; cols: string }) {
  return (
    <ul className={`mt-10 grid gap-x-8 gap-y-8 sm:grid-cols-2 ${cols}`}>
      {items.map(({ icon: Icon, title, text }) => (
        <li key={title}>
          <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#e7f1e3] text-[#0b5a31]"><Icon className="h-5 w-5" /></span>
          <h3 className="mt-4 text-base font-bold text-[#0b2a1b]">{title}</h3>
          <p className="mt-2 text-sm leading-6 text-[#5f6d64]">{text}</p>
        </li>
      ))}
    </ul>
  )
}

/* ───────────── Ilustrações desenhadas em código (valores de exemplo) ───────────── */

const card = 'rounded-xl border border-[#e0e8dd] bg-white'

function DashboardArt() {
  return (
    <div className="overflow-hidden rounded-2xl border border-[#d5e0d2] bg-[#f7f9f6] text-left shadow-[0_30px_70px_rgba(11,60,35,.18)]" role="img" aria-label="Ilustração do painel com produção, mortalidade, ração e margem">
      <div className="flex items-center gap-1.5 border-b border-[#e0e8dd] bg-white px-4 py-3">
        {[0, 1, 2].map((n) => <i key={n} className="h-2.5 w-2.5 rounded-full bg-[#d5e0d2]" />)}
        <span className="ml-3 text-xs font-semibold text-[#4d5f53]">Painel da exploração</span>
      </div>
      <div className="flex">
        <div className="hidden w-40 shrink-0 space-y-1 border-r border-[#e0e8dd] bg-white p-3 text-xs text-[#5f6d64] sm:block">
          {['Painel', 'Lotes', 'Sanidade', 'Alimentação', 'Custos', 'Marketplace'].map((t, i) => <p key={t} className={`rounded-md px-3 py-2 ${i === 0 ? 'bg-[#e7f1e3] font-bold text-[#0b5a31]' : ''}`}>{t}</p>)}
        </div>
        <div className="min-w-0 flex-1 space-y-3 p-3 sm:p-5">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[['Aves activas', '4 850'], ['Ovos hoje', '3 920'], ['Mortalidade', '1,2%'], ['Margem do mês', '18%']].map(([l, v]) => (
              <div key={l} className={`${card} p-3`}><p className="text-[11px] text-[#65766b]">{l}</p><p className="mt-1 text-xl font-bold">{v}</p></div>
            ))}
          </div>
          <div className="grid gap-3 lg:grid-cols-[2fr_1fr]">
            <div className={`${card} p-3`}>
              <p className="text-xs font-semibold">Produção de ovos</p>
              <svg viewBox="0 0 400 120" className="mt-2 w-full"><path d="M0 95L50 80L100 86L150 60L200 66L250 42L300 48L350 24L400 30V120H0Z" fill="#e7f1e3" /><path d="M0 95L50 80L100 86L150 60L200 66L250 42L300 48L350 24L400 30" fill="none" stroke="#0b5a31" strokeWidth="3" /></svg>
            </div>
            <div className={`${card} space-y-3 p-3 text-[11px]`}>
              <p className="text-xs font-semibold">Custos</p>
              {[['Ração', 'w-4/5'], ['Salários', 'w-2/5'], ['Sanidade', 'w-1/4'], ['Energia', 'w-1/5']].map(([l, w]) => <div key={l}><p>{l}</p><div className={`mt-1 h-2 rounded-full bg-[#6ab65c] ${w}`} /></div>)}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function AmbientArt() {
  return (
    <div className="grid w-full grid-cols-2 gap-3">
      {[['Temperatura', '24 °C'], ['Humidade', '62%']].map(([l, v]) => <div key={l} className={`${card} p-4 text-center`}><p className="text-xs text-[#65766b]">{l}</p><p className="mt-1 text-3xl font-bold text-[#0b5a31]">{v}</p></div>)}
    </div>
  )
}

function AlertsArt() {
  return (
    <div className="w-full max-w-xs space-y-2">
      {['Aviário 2: temperatura acima do ideal', 'Vacinação do lote marcada para amanhã', 'Stock de ração a terminar'].map((t) => <p key={t} className={`${card} flex items-center gap-3 p-3 text-xs font-medium shadow-sm`}><Bell className="h-4 w-4 shrink-0 text-[#0b5a31]" />{t}</p>)}
    </div>
  )
}

function FleetArt() {
  return (
    <svg viewBox="0 0 320 140" className={`${card} w-full`}>
      <path d="M0 40H320M0 105H320M80 0V140M230 0V140" stroke="#e7f1e3" strokeWidth="12" />
      <path d="M40 105H80V40H230V105H270" fill="none" stroke="#0b5a31" strokeWidth="4" strokeDasharray="8 6" />
      {[[40, 105], [180, 40], [270, 105]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="9" fill="#0b5a31" stroke="white" strokeWidth="3" />)}
    </svg>
  )
}

function MarketArt() {
  return (
    <div className="grid w-full grid-cols-3 gap-2">
      {[{ icon: Egg, name: 'Ovos', unit: 'por favo' }, { icon: Bird, name: 'Frangos', unit: 'por ave' }, { icon: Wheat, name: 'Ração', unit: 'por saco' }].map(({ icon: Icon, name, unit }) => (
        <div key={name} className={`${card} overflow-hidden text-center`}>
          <div className="flex h-16 items-center justify-center bg-[#fbf3d9]"><Icon className="h-8 w-8 text-[#9a6b12]" /></div>
          <p className="mt-2 text-xs font-bold">{name}</p><p className="text-[11px] text-[#65766b]">{unit}</p>
          <p className="m-2 rounded-md bg-[#0b5a31] py-1.5 text-[11px] font-semibold text-white">Ver anúncio</p>
        </div>
      ))}
    </div>
  )
}

/* ───────────────────────────── Página ───────────────────────────── */

export default function Home() {
  return (
    <main className="h-dvh overflow-y-auto overflow-x-hidden scroll-smooth bg-[#f7f9f6] text-[#10251b] selection:bg-[#d8efbd]">
      <header className="sticky top-0 z-40 border-b border-[#e5ebe2] bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-[72px] max-w-[1240px] items-center justify-between gap-3 px-4 sm:px-6">
          <Brand compact />
          <nav aria-label="Principal" className="hidden items-center gap-7 text-sm font-medium text-[#3f5146] lg:flex">
            {navLinks.filter((l) => ['#assistente-ia', '#funcionalidades', '#como-funciona', '#faq'].includes(l.href)).map((l) => (
              <a key={l.href} href={l.href} className="transition hover:text-[#0b5a31]">{l.label}</a>
            ))}
          </nav>
          <div className="flex shrink-0 items-center gap-2">
            <Link href="/entrar" className="rounded-lg px-3 py-2.5 text-sm font-semibold text-[#0b5a31] hover:bg-[#eef5ea]">Entrar</Link>
            <Link href="/inscrever" className="hidden rounded-lg bg-[#0b5a31] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#08472a] sm:inline-flex">Criar conta</Link>
            {/* Menu móvel sem JavaScript */}
            <details className="relative lg:hidden">
              <summary aria-label="Abrir menu" className="flex h-10 w-10 cursor-pointer list-none items-center justify-center rounded-lg border border-[#dce4d9] [&::-webkit-details-marker]:hidden"><Menu className="h-5 w-5" /></summary>
              <div className="absolute right-0 top-12 z-50 max-h-[70dvh] w-60 overflow-y-auto rounded-xl border border-[#e5ebe2] bg-white p-2 shadow-xl">
                {navLinks.map((l) => <a key={l.href} href={l.href} className="block rounded-lg px-4 py-2.5 text-sm font-medium hover:bg-[#eef5ea]">{l.label}</a>)}
                <Link href="/inscrever" className="mt-1 block rounded-lg bg-[#0b5a31] px-4 py-3 text-center text-sm font-semibold text-white sm:hidden">Criar conta</Link>
              </div>
            </details>
          </div>
        </div>
      </header>

        {/* ───────── HERO ───────── */}
      <section id="inicio" className="scroll-mt-20 border-b border-[#e5ebe2] bg-white">
        <div className="mx-auto max-w-[1240px] px-4 sm:px-6">
          <div className="grid items-center gap-10 py-10 sm:py-14 lg:grid-cols-[.9fr_1.1fr] lg:gap-14 lg:py-20">
            <div>
              <h1 className="text-balance text-[clamp(2.25rem,4.6vw,3.6rem)] font-bold leading-[1.06] tracking-[-.035em] text-[#0b2a1b]">Toda a sua produção avícola num só sistema</h1>
              <p className="mt-5 max-w-[500px] text-pretty text-base leading-7 text-[#4d5f53] sm:text-lg sm:leading-8">Acompanhe lotes, sanidade, alimentação e custos em Meticais, com um assistente de IA que ajuda a decidir.</p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Link href="/inscrever" className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0b5a31] px-6 py-3.5 text-sm font-semibold text-white hover:bg-[#08472a]">Criar conta <ArrowRight className="h-4 w-4" /></Link>
                <a href="#video-ia" className="inline-flex items-center justify-center rounded-lg border border-[#cbd8c8] px-6 py-3.5 text-sm font-semibold text-[#0b2a1b] hover:bg-[#f4f8f2]">Ver demonstração</a>
              </div>
              <p className="mt-5 text-sm text-[#65766b]">Para frangos de corte e poedeiras. Funciona no telemóvel e no computador.</p>
            </div>
            <img src="/images/marketing/hula-agro-mascote-femea.webp" alt="Mascote Hula Agro numa exploração avícola moderna" className="aspect-[4/3] w-full rounded-2xl object-cover object-[center_20%] shadow-[0_24px_60px_rgba(11,60,35,.16)]" fetchPriority="high" />
          </div>
          <div className="grid gap-5 border-t border-[#e5ebe2] py-7 sm:grid-cols-2 lg:grid-cols-4">
            {highlights.map(({ icon: Icon, title, description }) => (
              <div key={title} className="flex items-start gap-3">
                <Icon className="mt-0.5 h-5 w-5 shrink-0 text-[#14753d]" />
                <span><strong className="block text-sm font-bold">{title}</strong><span className="mt-0.5 block text-sm text-[#5f6d64]">{description}</span></span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-[1240px] px-4 sm:px-6">
        {/* ───────── PAINEL ───────── */}
        <section id="painel" className="scroll-mt-20 py-14 sm:py-20">
          <SectionTitle title="A sua exploração num só painel" text="Produção, mortalidade, custos e margem à vista, sem folhas de cálculo espalhadas." />
          <div className="mt-10"><DashboardArt /></div>
          <p className="mt-3 text-center text-xs text-[#65766b]">Ilustração com valores de exemplo.</p>
        </section>

        {/* ───────── ASSISTENTE IA ───────── */}
        <section id="assistente-ia" className="scroll-mt-20 border-t border-[#e0e8dd] py-14 sm:py-20">
          <div className="grid items-center gap-10 lg:grid-cols-[300px_1fr] lg:gap-14">
            <figure className="mx-auto w-48 sm:w-60 lg:w-full">
              <img src="/images/marketing/hula-ai-mascot.png" alt="Mascote do assistente Hula Agro, com auricular e polegar para cima" className="aspect-square w-full rounded-full object-cover shadow-[0_18px_45px_rgba(11,60,35,.2)]" loading="lazy" />
              <figcaption className="mt-4 text-center text-base font-bold text-[#0b2a1b]">Conheça o assistente Hula</figcaption>
            </figure>
            <div>
              <h2 className="text-balance text-3xl font-bold leading-tight tracking-[-.03em] text-[#0b2a1b] sm:text-4xl">O seu técnico avícola disponível 24 horas</h2>
              <p className="mt-4 text-base leading-7 text-[#4d5f53]">Pergunte em português. O assistente consulta os dados da sua exploração antes de responder. Toque numa pergunta para ver como.</p>
              <div className="mt-6 overflow-hidden rounded-2xl border border-[#e0e8dd] bg-white">
              <div className="space-y-3 bg-[#f7f9f6] p-4 sm:p-5">
                {aiExamples.map(({ q, a }, i) => (
                  <details key={q} name="demo-ia" open={i === 0} className="group">
                    <summary className="ml-auto w-fit max-w-[90%] cursor-pointer list-none rounded-2xl rounded-br-sm border border-[#cbd8c8] bg-white px-4 py-3 text-sm font-medium text-[#0b2a1b] transition hover:border-[#0b5a31] group-open:border-[#0b5a31] group-open:bg-[#0b5a31] group-open:text-white [&::-webkit-details-marker]:hidden">{q}</summary>
                    <p className="mt-3 max-w-[92%] rounded-2xl rounded-bl-sm border border-[#e0e8dd] bg-white px-4 py-3 text-sm leading-6 text-[#33473a]">{a}</p>
                  </details>
                ))}
              </div>
              <p className="border-t border-[#e0e8dd] px-5 py-3 text-center text-xs text-[#65766b]">Exemplos ilustrativos. As respostas dependem dos dados que registar.</p>
              </div>
              <Link href="/inscrever" className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0b5a31] px-6 py-3.5 text-sm font-semibold text-white hover:bg-[#08472a] sm:w-auto">Experimentar o assistente <ArrowRight className="h-4 w-4" /></Link>
            </div>
          </div>
          <FeatureGrid cols="lg:grid-cols-4" items={aiCapabilities} />
        </section>

        {/* ───────── VISÃO COMPUTACIONAL ───────── */}
        <section id="video-ia" className="scroll-mt-20 border-t border-[#e0e8dd] py-14 sm:py-20 bg-white shadow-[0_0_0_100vmax_white] [clip-path:inset(0_-100vmax)]">
          <SectionTitle title="Veja, conte e compreenda as suas aves pela câmara" text="A visão computacional transforma o vídeo do galpão em informação útil para a gestão." />
          <div className="mt-10 grid items-center gap-10 lg:grid-cols-[1.9fr_1fr]">
            <div>
              <figure className="overflow-hidden rounded-2xl bg-black shadow-[0_24px_60px_rgba(11,60,35,.18)]"><DemoVideo /></figure>
              <p className="mt-3 text-center text-xs text-[#65766b]">Demonstração de contagem e seguimento de aves.</p>
            </div>
            <FeatureGrid cols="lg:grid-cols-1 lg:!mt-0 lg:!gap-y-6" items={[
            { icon: Hash, title: 'Contagem de aves', text: 'Contagem automática das aves detectadas no vídeo.' },
            { icon: Thermometer, title: 'Temperatura por ave', text: 'Com câmaras térmicas, ajuda a identificar cedo sinais de doença.' },
            { icon: Activity, title: 'Comportamento', text: 'Movimento, agrupamento e actividade para avaliar o bem-estar.' },
            { icon: Camera, title: 'Vigilância à distância', text: 'Acompanhe o galpão no próprio sistema, sem se deslocar.' },
          ]} />
          </div>
        </section>

        {/* ───────── AUTOMAÇÃO ───────── */}
        <section id="automacao" className="scroll-mt-20 border-t border-[#e0e8dd] py-14 sm:py-20">
          <SectionTitle title="Do aviário ao negócio, tudo ligado" text="Ambiente, alertas, transporte e vendas no mesmo sistema da produção." />
          <div className="mt-10 grid gap-5 lg:grid-cols-2">
            {[
              { title: 'Ambiência automática', text: 'Sensores de temperatura e humidade, com ajuste automático e alertas de desvio.', art: <AmbientArt /> },
              { title: 'Alertas onde estiver', text: 'Por WhatsApp, SMS, Telegram ou email.', art: <AlertsArt /> },
              { title: 'Gestão de frota', text: 'Localização GPS e relatórios integrados com a Wialon.', art: <FleetArt /> },
              { title: 'Marketplace', text: 'Compre e venda aves, ovos, ração e insumos.', art: <MarketArt /> },
            ].map((item) => (
              <article key={item.title} className="flex flex-col overflow-hidden rounded-2xl border border-[#e0e8dd] bg-white">
                <div className="flex min-h-[200px] flex-1 items-center justify-center bg-[#eef4eb] p-5" aria-hidden="true">{item.art}</div>
                <div className="p-5"><h3 className="text-lg font-bold text-[#0b2a1b]">{item.title}</h3><p className="mt-1 text-sm leading-6 text-[#5f6d64]">{item.text}</p></div>
              </article>
            ))}
          </div>
          <p className="mt-3 text-center text-xs text-[#65766b]">Ilustrações com dados de exemplo.</p>
        </section>

        {/* ───────── FUNCIONALIDADES ───────── */}
        <section id="funcionalidades" className="scroll-mt-20 border-t border-[#e0e8dd] py-14 sm:py-20 bg-white shadow-[0_0_0_100vmax_white] [clip-path:inset(0_-100vmax)]">
          <SectionTitle title="Tudo o que precisa para gerir melhor" text="Os módulos que acompanham o trabalho do dia-a-dia, do campo ao escritório." />
          <FeatureGrid cols="lg:grid-cols-3" items={modules.filter((m) => !['Ambiência automática', 'Gestão de frota', 'Câmaras com visão por IA', 'Marketplace', 'Notificações multicanal', 'Relatórios e análises'].includes(m.title))} />
        </section>

        {/* ───────── PARA O PRODUTOR ───────── */}
        <section id="beneficios" className="scroll-mt-20 grid items-center gap-10 border-t border-[#e0e8dd] py-14 sm:py-20 lg:grid-cols-2 lg:gap-16">
          <img src="/images/marketing/poultry-farm.jpg" alt="Aviário moderno" className="aspect-[4/3] w-full rounded-2xl object-cover" loading="lazy" />
          <div>
            <h2 className="text-balance text-3xl font-bold tracking-[-.03em] text-[#0b2a1b]">Feito para a avicultura moçambicana</h2>
            <ul className="mt-6 space-y-5">
              {benefits.slice(0, 5).map(({ title, text }) => (
                <li key={title} className="flex gap-3">
                  <Check className="mt-1 h-4 w-4 shrink-0 text-[#14753d]" strokeWidth={3} />
                  <span><strong className="block text-sm font-bold">{title}</strong><span className="block text-sm leading-6 text-[#5f6d64]">{text}</span></span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ───────── COMO FUNCIONA ───────── */}
        <section id="como-funciona" className="scroll-mt-20 border-t border-[#e0e8dd] py-14 sm:py-20 bg-white shadow-[0_0_0_100vmax_white] [clip-path:inset(0_-100vmax)]">
          <SectionTitle title="Comece em quatro passos" />
          <ol className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map((step, i) => (
              <li key={step.n} className="border-t-2 border-[#0b5a31] pt-4">
                <h3 className="text-base font-bold">{i + 1}. {step.title}</h3>
                <p className="mt-2 text-sm leading-6 text-[#5f6d64]">{step.text}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* ───────── PERGUNTAS ───────── */}
        <section id="faq" className="scroll-mt-20 border-t border-[#e0e8dd] py-14 sm:py-20 grid gap-8 lg:grid-cols-[1fr_1.8fr]">
          <h2 className="text-3xl font-bold tracking-[-.03em] text-[#0b2a1b] sm:text-4xl">Perguntas frequentes</h2>
          <div className="divide-y divide-[#e0e8dd] border-y border-[#e0e8dd]">
            {faqs.map((f) => (
              <details key={f.q} className="group py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-base font-semibold [&::-webkit-details-marker]:hidden">
                  {f.q}<ChevronDown className="h-5 w-5 shrink-0 text-[#14753d] transition group-open:rotate-180" />
                </summary>
                <p className="mt-3 text-sm leading-6 text-[#5f6d64]">{f.a}</p>
              </details>
            ))}
          </div>
        </section>
      </div>

      {/* ───────── CHAMADA FINAL E RODAPÉ ───────── */}
      <section className="bg-[#0b3d26] px-4 py-14 text-center text-white">
        <h2 className="text-balance text-3xl font-bold tracking-[-.03em]">Comece a gerir a sua exploração</h2>
        <p className="mt-3 text-white/80">Crie a sua conta e registe o primeiro lote.</p>
        <Link href="/inscrever" className="mt-7 inline-flex items-center gap-2 rounded-lg bg-white px-6 py-3.5 text-sm font-semibold text-[#0b3d26] hover:bg-[#eef5ea]">Criar conta <ArrowRight className="h-4 w-4" /></Link>
      </section>
      <footer className="bg-[#06291a] px-4 py-10 text-white">
        <div className="mx-auto flex max-w-[1192px] flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <Brand light compact />
          <nav aria-label="Rodapé" className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-white/75">
            {navLinks.slice(1).map((l) => <a key={l.href} href={l.href} className="hover:text-white">{l.label}</a>)}
            <Link href="/entrar" className="hover:text-white">Entrar</Link>
          </nav>
        </div>
        <p className="mx-auto mt-8 max-w-[1192px] border-t border-white/10 pt-5 text-xs text-white/60">© 2026 Hula Agro. Todos os direitos reservados.</p>
      </footer>
    </main>
  )
}