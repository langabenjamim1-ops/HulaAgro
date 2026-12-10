'use client'

import { ReactNode, useState } from 'react'
import { usePathname } from 'next/navigation'
import { ChevronRight, Menu, X } from 'lucide-react'
import Sidebar from '@/components/sidebar/sidebar'
import { hasModuleTabsForPath, ModuleTabs } from '@/components/modules/module-tabs'
import { ModuleInsights } from '@/components/modules/module-insights'

const routeLabels: Record<string, string> = {
  batches: 'Lotes', production: 'Produção', 'production-analysis': 'Análise da produção', analysis: 'Análises',
  health: 'Sanidade', environment: 'Ambiência', alerts: 'Alertas', hr: 'Recursos humanos', purchases: 'Compras',
  costs: 'Custos', nutrition: 'Nutrição', 'daily-management': 'Manejo diário', configuration: 'Configurações',
  'ai-predictions': 'Previsões com IA', wialon: 'Frota', supplies: 'Abastecimentos',
}

export function ModuleShell({ children }: { children: ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false)
  const pathname = usePathname()
  const isFleetPage = pathname === '/modules/wialon' || pathname.startsWith('/modules/wialon/')
  const hasTopModuleTabs = isFleetPage || hasModuleTabsForPath(pathname)
  const pathParts = pathname.split('/').filter(Boolean).slice(1)
  const breadcrumbs = pathParts.map((part) => routeLabels[part] || part.replaceAll('-', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()))

  return <div className="fixed inset-0 flex min-h-0 bg-background font-sans text-foreground">
    <div className="hidden h-full lg:block"><Sidebar collapsible /></div>
    {mobileOpen && <div className="fixed inset-0 z-50 flex lg:hidden"><button aria-label="Fechar navegação" className="absolute inset-0 bg-black/40" onClick={() => setMobileOpen(false)} /><div className="relative h-full"><button onClick={() => setMobileOpen(false)} aria-label="Fechar menu" className="absolute right-2 top-4 z-10 rounded bg-[#34472D] p-2 text-white"><X className="h-4 w-4" /></button><Sidebar collapsible={false} onNavigate={() => setMobileOpen(false)} /></div></div>}
    <div className="flex min-w-0 flex-1 flex-col">
      {!hasTopModuleTabs && (
        <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between border-b border-[#E5E8E2] bg-white/95 px-4 backdrop-blur sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3"><button className="rounded-lg p-2 hover:bg-[#EDF2E8] lg:hidden" aria-label="Abrir navegação" onClick={() => setMobileOpen(true)}><Menu className="h-5 w-5" /></button><div className="flex min-w-0 items-center gap-2 text-sm"><span className="font-heading shrink-0 font-semibold tracking-tight text-[#292F29]">HULA Agro</span><ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#737B72]" /><span className="truncate text-[#737B72]">{breadcrumbs.join(' / ') || 'Gestão integrada'}</span></div></div>
          <div className="hidden items-center gap-3 sm:flex"><span className="text-xs text-[#737B72]">{new Intl.DateTimeFormat('pt-MZ', { weekday: 'short', day: '2-digit', month: 'short' }).format(new Date())}</span><span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#EDF2E8] text-xs font-semibold text-[#34472D]">H</span></div>
        </header>
      )}
      <main className={`min-h-0 flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 ${hasTopModuleTabs ? 'py-0' : 'py-6 lg:py-8'}`}><div className="mx-auto w-full max-w-[1680px]"><ModuleTabs onOpenSidebar={() => setMobileOpen(true)} /><div className={`module-route-content min-w-0 ${hasTopModuleTabs ? 'pt-6 pb-8 lg:pt-7' : ''}`}>{children}</div><ModuleInsights /></div></main>
    </div>
  </div>
}