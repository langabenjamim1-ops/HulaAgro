'use client'

import { useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Building2,
  CalendarDays,
  ChevronDown,
  ClipboardList,
  Egg,
  FileText,
  HeartPulse,
  Layers3,
  Menu,
  Package,
  Settings,
  ShoppingCart,
  Stethoscope,
  Thermometer,
  Truck,
  Users,
  Wallet,
  Wheat,
  type LucideIcon,
} from 'lucide-react'

type ModuleTab = { label: string; href: string; icon: LucideIcon }

const moduleTabs: Record<string, ModuleTab[]> = {
  batches: [
    { label: 'Lista de lotes', href: '/modules/batches/list', icon: ClipboardList },
    { label: 'Criar lote', href: '/modules/batches/create', icon: Egg },
    { label: 'Galpões', href: '/modules/batches/facilities', icon: Building2 },
    { label: 'Genética', href: '/modules/batches/genetics', icon: Activity },
  ],
  production: [
    { label: 'Poedeiras', href: '/modules/production/layers', icon: Egg },
    { label: 'Frangos de corte', href: '/modules/production/broilers', icon: Activity },
    { label: 'Taxa de postura', href: '/modules/production/laying-rate', icon: BarChart3 },
    { label: 'Classificação', href: '/modules/production/classification', icon: ClipboardList },
    { label: 'Lotes', href: '/modules/production/flocks', icon: Layers3 },
  ],
  'production-analysis': [
    { label: 'Análise geral', href: '/modules/production-analysis/overview', icon: BarChart3 },
    { label: 'Consumo de ração', href: '/modules/production-analysis/feed-consumption', icon: Wheat },
    { label: 'Relatórios', href: '/modules/production-analysis/reports', icon: FileText },
  ],
  analysis: [
    { label: 'Indicadores', href: '/modules/analysis/kpis', icon: Activity },
    { label: 'Comparar lotes', href: '/modules/analysis/batch-comparison', icon: Layers3 },
    { label: 'Comparar ração', href: '/modules/analysis/feed-comparison', icon: Wheat },
    { label: 'Comparar genética', href: '/modules/analysis/genetics-comparison', icon: Egg },
  ],
  'daily-management': [
    { label: 'Registos diários', href: '/modules/daily-management/records', icon: FileText },
    { label: 'Mortalidade', href: '/modules/daily-management/mortality', icon: Activity },
    { label: 'Peso', href: '/modules/daily-management/weight', icon: BarChart3 },
    { label: 'Água', href: '/modules/daily-management/water', icon: Thermometer },
  ],
  nutrition: [
    { label: 'Consumo', href: '/modules/nutrition/consumption', icon: Activity },
    { label: 'Custos', href: '/modules/nutrition/costs', icon: Wallet },
    { label: 'Fases', href: '/modules/nutrition/phases', icon: Layers3 },
    { label: 'Silos', href: '/modules/nutrition/silos', icon: Package },
  ],
  health: [
    { label: 'Registos', href: '/modules/health/records', icon: ClipboardList },
    { label: 'Doenças', href: '/modules/health/diseases', icon: Stethoscope },
    { label: 'Medicamentos', href: '/modules/health/medicines', icon: Package },
    { label: 'Vacinação', href: '/modules/health/vaccination', icon: Activity },
    { label: 'Quarentena', href: '/modules/health/quarantine', icon: AlertTriangle },
  ],
  environment: [
    { label: 'Temperatura', href: '/modules/environment/temperature', icon: Thermometer },
    { label: 'Humidade', href: '/modules/environment/humidity', icon: Activity },
    { label: 'Ventilação', href: '/modules/environment/ventilation', icon: Activity },
    { label: 'Energia', href: '/modules/environment/energy', icon: Activity },
    { label: 'Sensores Wialon', href: '/modules/environment/wialon', icon: Truck },
  ],
  alerts: [
    { label: 'Críticos', href: '/modules/alerts/critical', icon: AlertTriangle },
    { label: 'Desvios', href: '/modules/alerts/deviations', icon: Activity },
    { label: 'Decisões', href: '/modules/alerts/decisions', icon: ClipboardList },
    { label: 'Sugestões', href: '/modules/alerts/suggestions', icon: FileText },
  ],
  costs: [
    { label: 'Visão geral', href: '/modules/costs', icon: Wallet },
    { label: 'Ração', href: '/modules/costs/feed', icon: Wheat },
    { label: 'Saúde', href: '/modules/costs/health', icon: HeartPulse },
    { label: 'Operacionais', href: '/modules/costs/operational', icon: Settings },
    { label: 'Perdas', href: '/modules/costs/losses', icon: Activity },
  ],
  purchases: [
    { label: 'Visão geral', href: '/modules/purchases', icon: ShoppingCart },
    { label: 'Gestão', href: '/modules/purchases/management', icon: ClipboardList },
    { label: 'Fornecedores', href: '/modules/purchases/suppliers', icon: Users },
    { label: 'Produtos', href: '/modules/purchases/products', icon: Package },
    { label: 'Categorias', href: '/modules/purchases/categories', icon: Layers3 },
    { label: 'Marcas', href: '/modules/purchases/brands', icon: Package },
    { label: 'Embalagens', href: '/modules/purchases/packaging-costs', icon: FileText },
  ],
  hr: [
    { label: 'Funcionários', href: '/modules/hr/employees', icon: Users },
    { label: 'Utilizadores', href: '/modules/hr/users', icon: Settings },
    { label: 'Folha salarial', href: '/modules/hr/payroll', icon: Wallet },
    { label: 'Férias', href: '/modules/hr/vacation', icon: CalendarDays },
    { label: 'Contratos', href: '/modules/hr/contracts', icon: FileText },
    { label: 'Avaliações', href: '/modules/hr/evaluations', icon: Activity },
    { label: 'Banco de horas', href: '/modules/hr/time-bank', icon: Activity },
  ],
  configuration: [
    { label: 'Clientes', href: '/modules/configuration/customers', icon: Users },
    { label: 'Genéticas', href: '/modules/configuration/genetics', icon: Egg },
    { label: 'Padrões genéticos', href: '/modules/configuration/genetics-standards', icon: BarChart3 },
    { label: 'Ração', href: '/modules/configuration/feed', icon: Wheat },
    { label: 'Parâmetros', href: '/modules/configuration/parameters', icon: Settings },
    { label: 'Tipos', href: '/modules/configuration/types', icon: Layers3 },
  ],
}

export function hasModuleTabsForPath(pathname: string) {
  const moduleName = pathname.split('/')[2]
  return moduleName !== 'wialon' && Boolean(moduleTabs[moduleName])
}

const fallbackTabs: Record<string, string> = {
  batches: '/modules/batches/list',
}

export function ModuleTabs({ onOpenSidebar }: { onOpenSidebar?: () => void }) {
  const pathname = usePathname()
  const [mobileOpen, setMobileOpen] = useState(false)
  const moduleName = pathname.split('/')[2]
  const items = moduleTabs[moduleName]

  if (!items || moduleName === 'wialon') return null

  const selected = items
    .filter((item) => pathname === item.href || pathname.startsWith(`${item.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0]
    ?? items.find((item) => item.href === fallbackTabs[moduleName])

  return (
    <nav
      aria-label={`Opções de ${moduleName}`}
      className="sticky top-0 z-30 -mx-4 border-b border-[#E5E8E2] bg-white/95 px-4 py-2.5 text-[#292F29] backdrop-blur supports-[backdrop-filter]:bg-white/90 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8"
    >
      <div className="flex items-center justify-between gap-2 md:hidden">
        <button type="button" onClick={onOpenSidebar} aria-label="Abrir menu principal" className="rounded-lg p-2 text-[#292F29] transition-colors hover:bg-[#EDF2E8]">
          <Menu className="h-5 w-5" />
        </button>
        <button
          type="button"
          aria-expanded={mobileOpen}
          aria-controls="module-tabs-options"
          onClick={() => setMobileOpen((open) => !open)}
          className="flex flex-1 items-center justify-between rounded-lg px-3 py-2 text-sm font-semibold text-[#292F29] transition-colors hover:bg-[#F8F9F6]"
        >
          <span>Opções do módulo</span>
          <ChevronDown className={`h-4 w-4 text-[#737B72] transition-transform ${mobileOpen ? 'rotate-180' : ''}`} />
        </button>
      </div>
      <div
        id="module-tabs-options"
        className={`${mobileOpen ? 'grid' : 'hidden'} grid-cols-2 gap-1.5 md:flex md:flex-wrap md:items-center`}
      >
        {items.map(({ label, href, icon: Icon }) => {
          const active = selected?.href === href
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? 'page' : undefined}
              onClick={() => setMobileOpen(false)}
              className={`inline-flex min-w-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? 'bg-[#EDF2E8] font-semibold text-[#34472D]'
                  : 'text-[#737B72] hover:bg-[#F8F9F6] hover:text-[#292F29]'
              }`}
            >
              <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#34472D]' : 'text-[#737B72]'}`} />
              <span className="truncate">{label}</span>
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
