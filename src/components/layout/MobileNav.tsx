'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { NotificationsToggle } from '@/components/domain/NotificationsToggle'
import { ThemeToggle } from '@/components/layout/ThemeToggle'
import { getRole, DISABLED_NAV, type Role } from '@/lib/roles'
import {
  LayoutDashboard, Kanban, Newspaper, Users,
  Layers, DollarSign, Target, CheckSquare,
  CalendarClock, Brain, Settings, LogOut,
  MoreHorizontal, X, FileBarChart, Handshake, Wallet, Megaphone,
  Clapperboard,
} from 'lucide-react'

// Barra de baixo: Gustavo, Gabriel e Thomas têm o Dashboard no meio (Conteúdo, Tarefas, Dashboard, Financeiro, Mais)
const PINNED_ADMIN = [
  { href: '/conteudo',   label: 'Conteúdo',   icon: Newspaper },
  { href: '/tarefas',    label: 'Tarefas',    icon: CheckSquare },
  { href: '/dashboard',  label: 'Dashboard',  icon: LayoutDashboard },
  { href: '/financeiro', label: 'Financeiro', icon: DollarSign },
]
const PINNED_JULIA = [
  { href: '/dashboard', label: 'Home',     icon: LayoutDashboard },
  { href: '/conteudo',  label: 'Conteúdo', icon: Newspaper },
  { href: '/metas',     label: 'Metas',    icon: Target },
  { href: '/tarefas',   label: 'Tarefas',  icon: CheckSquare },
]
const PINNED_MARIANA = [
  { href: '/dashboard', label: 'Home',     icon: LayoutDashboard },
  { href: '/conteudo',  label: 'Conteúdo', icon: Newspaper },
  { href: '/clientes',  label: 'Clientes', icon: Users },
  { href: '/tarefas',   label: 'Tarefas',  icon: CheckSquare },
]

// Gaveta "Mais"
const ALL_MORE_NAV = [
  { href: '/clientes',     label: 'Clientes',       icon: Users,        roles: ['admin'] },
  { href: '/trafego',      label: 'Tráfego',        icon: Megaphone,    roles: ['admin'] },
  { href: '/criativos',    label: 'Criativos',      icon: Clapperboard, roles: ['admin'] },
  { href: '/influenciadores', label: 'Influenciadores', icon: Handshake, roles: ['admin', 'julia', 'mariana'] },
  { href: '/reunioes',     label: 'Reuniões',       icon: CalendarClock,roles: ['all'] },
  { href: '/pipeline',     label: 'Pipeline',       icon: Kanban,       roles: ['admin'] },
  { href: '/projetos',     label: 'Cronograma',     icon: Layers,       roles: ['admin', 'julia', 'mariana'] },
  { href: '/ia',           label: 'Central IA',     icon: Brain,        roles: ['admin', 'julia', 'mariana'] },
  { href: '/caixa',        label: 'Reserva',         icon: Wallet,       roles: ['admin'] },
  { href: '/relatorios',   label: 'Relatórios',     icon: FileBarChart, roles: ['admin'] },
  { href: '/metas',        label: 'Metas',          icon: Target,       roles: ['admin', 'mariana'] },
  { href: '/configuracoes',label: 'Ajustes',        icon: Settings,     roles: ['admin'] },
  { href: '/fdmc/financeiro', label: 'FDMC Financeiro', icon: DollarSign,    roles: ['gustavo', 'gabriel'] },
  { href: '/fdmc/tarefas',    label: 'FDMC Tarefas',    icon: CheckSquare,   roles: ['gustavo', 'gabriel'] },
  { href: '/fdmc/reunioes',   label: 'FDMC Reuniões',   icon: CalendarClock, roles: ['gustavo', 'gabriel'] },
  { href: '/fdmc/ia',         label: 'FDMC Central IA', icon: Brain,         roles: ['gustavo', 'gabriel'] },
].filter(n => !DISABLED_NAV.includes(n.href))

function navFor(items: typeof ALL_MORE_NAV, role: Role) {
  return items.filter(n => {
    if (n.roles.includes('all')) return true
    if (role === 'julia' || role === 'mariana') return n.roles.includes(role)
    return n.roles.includes('admin') || n.roles.includes(role)
  })
}

export function MobileNav() {
  const pathname = usePathname()
  const router   = useRouter()
  const supabase = createClient()
  const [open, setOpen] = useState(false)
  const [role, setRole] = useState<Role>('default')

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) setRole(getRole(user.user_metadata))
    })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // fechar gaveta ao navegar
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { setOpen(false) }, [pathname])

  // fechar com Escape
  useEffect(() => {
    if (!open) return
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [open])

  async function handleSignOut() {
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  const PINNED   = role === 'julia' ? PINNED_JULIA : role === 'mariana' ? PINNED_MARIANA : PINNED_ADMIN
  const MORE_NAV = navFor(ALL_MORE_NAV, role)

  const isMoreActive = MORE_NAV.some(n =>
    pathname === n.href || (pathname.startsWith(n.href + '/'))
  )

  return (
    <>
      {/* Gaveta "Mais" (estilo folha do iPhone) */}
      {open && (
        <div className="fixed inset-0 z-[60] md:hidden" onClick={() => setOpen(false)}>
          <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px] animate-in fade-in duration-200" />

          <div
            className="absolute bottom-0 left-0 right-0 bg-surface rounded-t-[28px] shadow-float max-h-[88dvh] overflow-y-auto animate-in slide-in-from-bottom duration-300"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)' }}
            onClick={e => e.stopPropagation()}
          >
            <div className="flex justify-center pt-2.5 pb-1">
              <div className="w-9 h-[5px] bg-line-strong rounded-full" />
            </div>

            <div className="flex items-center justify-between px-5 pt-2 pb-3">
              <span className="text-[17px] font-semibold text-ink">Menu</span>
              <button
                onClick={() => setOpen(false)}
                aria-label="Fechar"
                className="w-8 h-8 flex items-center justify-center rounded-full bg-surface-2 text-muted-foreground hover:text-ink"
              >
                <X size={16} strokeWidth={2.2} />
              </button>
            </div>

            {/* ícones como na tela inicial do iPhone */}
            <div className="grid grid-cols-4 gap-y-4 gap-x-2 px-4 pb-4">
              {MORE_NAV.map(({ href, label, icon: Icon }) => {
                const active = pathname === href || pathname.startsWith(href + '/')
                return (
                  <Link key={href} href={href} className="flex flex-col items-center gap-1.5">
                    <span className={`w-14 h-14 rounded-2xl flex items-center justify-center ${
                      active ? 'bg-ink text-on-ink' : 'bg-surface-2 text-ink'
                    }`}>
                      <Icon size={24} strokeWidth={1.8} />
                    </span>
                    <span className={`text-[11px] leading-tight text-center ${active ? 'text-ink font-semibold' : 'text-fg-3'}`}>{label}</span>
                  </Link>
                )
              })}
            </div>

            {/* ajustes rápidos */}
            <div className="mx-4 rounded-2xl bg-surface-2/60 p-3 space-y-2">
              <p className="text-[12px] font-medium text-muted-foreground px-1">Aparência</p>
              <ThemeToggle />
              <NotificationsToggle />
            </div>

            <div className="px-4 pt-3">
              <button
                onClick={handleSignOut}
                className="w-full flex items-center justify-center gap-2 h-12 rounded-2xl text-[15px] font-medium text-danger bg-danger/10 hover:bg-danger/15"
              >
                <LogOut size={17} strokeWidth={1.8} />
                Sair
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Barra de abas (vidro fosco, como no iPhone) */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-50 transform-gpu md:hidden px-3 pointer-events-none"
        style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 10px)' }}
      >
       <div className="pointer-events-auto flex glass rounded-[26px] shadow-float px-1">
        {PINNED.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || (href !== '/dashboard' && pathname.startsWith(href))
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? 'page' : undefined}
              className={`flex-1 flex flex-col items-center justify-center gap-[3px] py-2 min-h-[58px] ${
                active ? 'text-ink' : 'text-muted-foreground'
              }`}
            >
              <Icon size={24} strokeWidth={active ? 2.2 : 1.6} />
              <span className={`text-[11px] ${active ? 'font-semibold' : 'font-medium'}`}>{label}</span>
            </Link>
          )
        })}

        <button
          onClick={() => setOpen(true)}
          className={`flex-1 flex flex-col items-center justify-center gap-[3px] py-2 min-h-[58px] ${
            open || isMoreActive ? 'text-ink' : 'text-muted-foreground'
          }`}
        >
          <MoreHorizontal size={24} strokeWidth={open || isMoreActive ? 2.2 : 1.6} />
          <span className={`text-[11px] ${open || isMoreActive ? 'font-semibold' : 'font-medium'}`}>Mais</span>
        </button>
       </div>
      </nav>
    </>
  )
}
