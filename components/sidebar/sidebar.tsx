'use client'

import { useEffect, useState } from 'react'
import type React from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  Activity,
  Bell,
  ChevronsLeft,
  ChevronsRight,
  ClipboardList,
  Dna,
  Egg,
  Fuel,
  Layers,
  LayoutDashboard,
  Loader2,
  LogOut,
  Settings,
  ShoppingCart,
  Sparkles,
  Stethoscope,
  Store,
  Thermometer,
  Truck,
  Users,
  Wallet,
  Wheat,
  type LucideIcon,
} from 'lucide-react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { getSupabaseClient } from '@/lib/supabase/client'

type NavItem = { label: string; href: string; icon: LucideIcon; match?: string }
type NavGroup = { title: string; items: NavItem[] }

// Cada rota aparece uma única vez. Os hrefs seguem as pastas de app/modules/*.
const NAV: NavGroup[] = [
  {
    title: 'Visão geral',
    items: [{ label: 'Painel', href: '/dashboard', icon: LayoutDashboard }],
  },
  {
    title: 'Produção',
    items: [
      { label: 'Gestão de lotes', href: '/modules/batches', icon: Layers, match: '/modules/batches' },
      { label: 'Produção', href: '/modules/production', icon: Egg },
      { label: 'Manejo diário', href: '/modules/daily-management', icon: ClipboardList },
      { label: 'Nutrição', href: '/modules/nutrition', icon: Wheat },
      { label: 'Genética', href: '/modules/batches/genetics', icon: Dna },
    ],
  },
  {
    title: 'Saúde animal',
    items: [
      { label: 'Sanidade', href: '/modules/health', icon: Stethoscope },
      { label: 'Ambiência', href: '/modules/environment', icon: Thermometer },
      { label: 'Alertas', href: '/modules/alerts', icon: Bell },
    ],
  },
  {
    title: 'Gestão',
    items: [
      { label: 'Custos', href: '/modules/costs', icon: Wallet },
      { label: 'Compras', href: '/modules/purchases', icon: ShoppingCart },
      { label: 'Abastecimentos', href: '/modules/supplies', icon: Fuel },
      { label: 'Recursos humanos', href: '/modules/hr', icon: Users },
      { label: 'Frota', href: '/modules/wialon', icon: Truck },
    ],
  },
  {
    title: 'Inteligência',
    items: [
      { label: 'Análises', href: '/modules/analysis', icon: Activity },
      { label: 'Previsões com IA', href: '/modules/ai-predictions', icon: Sparkles },
    ],
  },
  {
    title: 'Negócio',
    items: [{ label: 'Marketplace', href: '/modules/marketplace', icon: Store }],
  },
]

const SETTINGS: NavItem = { label: 'Configurações', href: '/modules/configuration', icon: Settings }
const STORAGE_KEY = 'hulaagro:sidebar-collapsed'
// Caches do service worker (public/sw.js) que guardam dados da conta; são limpos ao terminar a sessão.
const SW_CACHES = ['api-cache', 'navigations', 'others']

// Todas as rotas do menu: o item activo é o de correspondência mais específica (evita dois activos ao mesmo tempo).
const ALL_HREFS = [...NAV.flatMap((group) => group.items), SETTINGS].map((item) => item.match ?? item.href)

// Menu lateral em verde-floresta, com contraste elevado e acento dourado.
const WHITE_SIDEBAR = {
  '--sidebar': '#34472F', '--sidebar-foreground': '#F4F7F2', '--sidebar-primary': '#D5B76A', '--sidebar-primary-foreground': '#34472F',
  '--sidebar-accent': '#4A6244', '--sidebar-accent-foreground': '#FFFFFF', '--sidebar-border': '#475E40', '--sidebar-ring': '#D5B76A',
} as React.CSSProperties

const SCROLLBAR = [
  '[scrollbar-width:thin]',
  '[scrollbar-color:transparent_transparent]',
  'hover:[scrollbar-color:var(--sidebar-border)_transparent]',
].join(' ')

type SidebarProps = {
  /** Desktop: permite recolher para só ícones. Na gaveta móvel passe false. */
  collapsible?: boolean
  /** Chamado ao clicar num link (usado para fechar a gaveta móvel). */
  onNavigate?: () => void
}

export default function Sidebar({ collapsible = true, onNavigate }: SidebarProps) {
  const pathname = usePathname()
  const [collapsedState, setCollapsedState] = useState(false)
  const collapsed = collapsible && collapsedState
  const [confirmLogout, setConfirmLogout] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [userLabel, setUserLabel] = useState<string | null>(null)

  // Identificação de quem tem a sessão iniciada (só leitura da sessão actual).
  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const { data: { session } } = await getSupabaseClient().auth.getSession()
        const user = session?.user
        if (!user || cancelled) return
        const meta = (user.user_metadata ?? {}) as Record<string, unknown>
        const name = [meta.full_name, meta.name].find((v): v is string => typeof v === 'string' && v.trim() !== '')
        setUserLabel(name?.trim() ?? user.email ?? null)
      } catch {}
    })()
    return () => { cancelled = true }
  }, [])

  const signOut = async () => {
    setSigningOut(true)
    const supabase = getSupabaseClient()
    try {
      const { error } = await supabase.auth.signOut()
      // Sem rede, o logout global falha: garante pelo menos que a sessão local é apagada neste dispositivo.
      if (error) await supabase.auth.signOut({ scope: 'local' })
    } catch {
      try { await supabase.auth.signOut({ scope: 'local' }) } catch {}
    }
    try {
      const names = await caches.keys()
      await Promise.all(names.filter((name) => SW_CACHES.includes(name)).map((name) => caches.delete(name)))
    } catch {}
    // Navegação completa (não router.push) para descartar também a cache de dados em memória.
    window.location.replace('/entrar')
  }

  useEffect(() => {
    try {
      setCollapsedState(localStorage.getItem(STORAGE_KEY) === '1')
    } catch {}
  }, [])

  const toggle = () =>
    setCollapsedState((current) => {
      const next = !current
      try {
        localStorage.setItem(STORAGE_KEY, next ? '1' : '0')
      } catch {}
      return next
    })

  const matches = (href: string) => pathname === href || pathname.startsWith(href + '/')
  // Só o prefixo mais longo ganha: "/modules/batches/genetics" não deixa "Gestão de lotes" activo.
  const activeHref = ALL_HREFS.filter(matches).sort((a, b) => b.length - a.length)[0]

  const renderItem = (item: NavItem) => {
    const key = item.match ?? item.href
    const active = key === activeHref
    const Icon = item.icon
    const link = (
      <Link
        href={item.href}
        onClick={onNavigate}
        aria-current={active ? 'page' : undefined}
        aria-label={collapsed ? item.label : undefined}
        className={[
          'flex h-9 items-center gap-3 rounded-md border-l-[3px] border-transparent px-3 text-[13px] font-medium transition-colors',
          'focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-sidebar-ring',
          collapsed ? 'justify-center px-0' : '',
          active
            ? 'border-sidebar-primary bg-sidebar-accent font-semibold text-sidebar-accent-foreground'
            : 'text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-white',
        ].join(' ')}
      >
        <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={active ? 2.1 : 1.8} />
        {!collapsed && <span className="truncate">{item.label}</span>}
      </Link>
    )
    return (
      <li key={item.href}>
        {collapsed ? (
          <Tooltip>
            <TooltipTrigger asChild>{link}</TooltipTrigger>
            <TooltipContent side="right" sideOffset={10}>{item.label}</TooltipContent>
          </Tooltip>
        ) : (
          link
        )}
      </li>
    )
  }

  return (
    <aside
      style={WHITE_SIDEBAR}
      className={[
        'flex h-full shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-[width] duration-200',
        collapsed ? 'w-[68px]' : collapsible ? 'w-60' : 'w-72 max-w-[85vw]',
      ].join(' ')}
    >
      <div className={['flex h-14 shrink-0 items-center gap-2.5 border-b border-sidebar-border', collapsed ? 'justify-center px-0' : 'px-4'].join(' ')}>
        <span className="h-9 w-9 shrink-0 rounded-lg bg-white bg-[url('/logo-hula-agro.png')] bg-[length:170%] bg-center bg-no-repeat" role="img" aria-label="Hula Agro" />
        {!collapsed && (
          <div className="min-w-0 leading-tight">
            <p className="truncate text-base font-bold text-sidebar-foreground">Hula Agro</p>
            <p className="truncate text-[11px] text-sidebar-foreground/65">Produzir Mais, Melhor</p>
          </div>
        )}
      </div>

      <nav className={['flex-1 space-y-4 overflow-y-auto px-2.5 py-3', SCROLLBAR].join(' ')} aria-label="Navegação principal">
        {NAV.map((group) => (
          <div key={group.title}>
            {!collapsed ? (
              <p className="mb-1 px-3 text-[11px] font-semibold uppercase tracking-wider text-sidebar-foreground/55">{group.title}</p>
            ) : (
              <div className="mx-3 mb-2 h-px bg-sidebar-border" role="separator" />
            )}
            <ul className="space-y-0.5">{group.items.map(renderItem)}</ul>
          </div>
        ))}
      </nav>

      <div className="shrink-0 space-y-0.5 border-t border-sidebar-border p-2.5">
        <ul>{renderItem(SETTINGS)}</ul>
        {!collapsed && userLabel && (
          <p className="truncate px-3 pt-1 text-[11px] text-sidebar-foreground/60" title={userLabel}>{userLabel}</p>
        )}
        {(() => {
          const logoutButton = (
            <button
              type="button"
              onClick={() => setConfirmLogout(true)}
              aria-label="Terminar sessão"
              className={[
                'flex h-9 w-full items-center gap-3 rounded-md border-l-[3px] border-transparent px-3 text-[13px] font-medium text-sidebar-foreground/75 transition-colors hover:bg-sidebar-accent hover:text-white',
                'focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-sidebar-ring',
                collapsed ? 'justify-center px-0' : '',
              ].join(' ')}
            >
              <LogOut className="h-[18px] w-[18px] shrink-0" strokeWidth={1.8} />
              {!collapsed && <span className="truncate">Terminar sessão</span>}
            </button>
          )
          return collapsed ? (
            <Tooltip>
              <TooltipTrigger asChild>{logoutButton}</TooltipTrigger>
              <TooltipContent side="right" sideOffset={10}>Terminar sessão</TooltipContent>
            </Tooltip>
          ) : logoutButton
        })()}
        {collapsible && (
          <button
            type="button"
            onClick={toggle}
            aria-label={collapsed ? 'Expandir menu' : 'Recolher menu'}
            aria-expanded={!collapsed}
            className={[
              'flex h-9 w-full items-center gap-3 rounded-md px-3 text-[13px] font-medium text-sidebar-foreground/60 transition-colors hover:bg-sidebar-accent/60 hover:text-sidebar-foreground',
              collapsed ? 'justify-center px-0' : '',
            ].join(' ')}
          >
            {collapsed ? <ChevronsRight className="h-[18px] w-[18px]" /> : <ChevronsLeft className="h-[18px] w-[18px]" />}
            {!collapsed && 'Recolher menu'}
          </button>
        )}
      </div>

      <AlertDialog open={confirmLogout} onOpenChange={(open) => { if (!signingOut) setConfirmLogout(open) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Terminar sessão?</AlertDialogTitle>
            <AlertDialogDescription>
              Vai sair da sua conta neste dispositivo e terá de iniciar sessão novamente para voltar a aceder ao sistema.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={signingOut}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={signingOut}
              onClick={(event) => {
                event.preventDefault() // mantém o diálogo aberto enquanto a sessão é terminada
                void signOut()
              }}
            >
              {signingOut ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />A sair…</> : 'Terminar sessão'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </aside>
  )
}