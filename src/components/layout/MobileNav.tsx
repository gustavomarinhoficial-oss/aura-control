'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { NotificationsToggle } from '@/components/domain/NotificationsToggle'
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
  { href: '/configuracoes',label: 'Config.',        icon: Settings,     roles: ['admin'] },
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
      {/* Gaveta "Mais" */}
      {open && (
        <div className="fixed inset-0 z-[60] md:hidden" onClick={() => setOpen(false)}>
          {/* overlay */}
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />

          {/* sheet */}
          <div
            className="absolute bottom-0 left-0 right-0 bg-[#0d0d0d] border-t border-[#1f1f1f] rounded-t-2xl pb-safe"
            onClick={e => e.stopPropagation()}
          >
            {/* handle */}
            <div className="flex justify-center pt-3 pb-1">
              <div className="w-10 h-1 bg-[#333] rounded-full" />
            </div>

            {/* header */}
            <div className="flex items-center justify-between px-5 py-3">
              <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Menu</span>
              <button
                onClick={() => setOpen(false)}
                className="w-7 h-7 flex items-center justify-center rounded-full bg-[#1a1a1a] text-muted-foreground hover:text-foreground transition-colors"
              >
                <X size={14} />
              </button>
            </div>

            {/* nav grid */}
            <div className="grid grid-cols-4 gap-1 px-3 pb-2">
              {MORE_NAV.map(({ href, label, icon: Icon }) => {
                const active = pathname === href || pathname.startsWith(href + '/')
                return (
                  <Link
                    key={href}
                    href={href}
                    className={`flex flex-col items-center gap-1.5 py-4 rounded-xl transition-colors ${
                      active
                        ? 'bg-[#efefef]/15 text-[#efefef]'
                        : 'text-[#666] hover:text-foreground hover:bg-[#1a1a1a]'
                    }`}
                  >
                    <Icon size={22} strokeWidth={active ? 2 : 1.5} />
                    <span className="text-[10px] font-medium">{label}</span>
                  </Link>
                )
              })}
            </div>

            {/* avisos de reunião */}
            <div className="px-4 py-2">
              <NotificationsToggle />
            </div>

            {/* sair */}
            <div className="px-4 py-3 border-t border-[#1a1a1a]">
              <button
                onClick={handleSignOut}
                className="w-full flex items-center justify-center gap-2 py-3 rounded-xl text-sm text-muted-foreground hover:text-[#ef4444] hover:bg-[#ef4444]/5 transition-colors"
              >
                <LogOut size={15} strokeWidth={1.5} />
                Sair
              </button>
            </div>

            {/* safe area spacer */}
            <div className="h-6" />
          </div>
        </div>
      )}

      {/* Barra inferior */}
      <nav className="fixed bottom-0 left-0 right-0 z-50 transform-gpu bg-[#0d0d0d]/95 backdrop-blur-md border-t border-[#1f1f1f] flex md:hidden" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        {PINNED.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || (href !== '/dashboard' && pathname.startsWith(href))
          return (
            <Link
              key={href}
              href={href}
              className={`flex-1 flex flex-col items-center gap-1 py-3 transition-colors ${
                active ? 'text-[#efefef]' : 'text-[#555] hover:text-[#888]'
              }`}
            >
              <Icon size={22} strokeWidth={active ? 2 : 1.5} />
              <span className="text-[10px] font-medium">{label}</span>
            </Link>
          )
        })}

        {/* botão Mais */}
        <button
          onClick={() => setOpen(true)}
          className={`flex-1 flex flex-col items-center gap-1 py-3 transition-colors ${
            open || isMoreActive ? 'text-[#efefef]' : 'text-[#555] hover:text-[#888]'
          }`}
        >
          <MoreHorizontal size={22} strokeWidth={open || isMoreActive ? 2 : 1.5} />
          <span className="text-[10px] font-medium">Mais</span>
        </button>
      </nav>
    </>
  )
}
