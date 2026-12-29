'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { NotificationsToggle } from '@/components/domain/NotificationsToggle'
import { ThemeToggle } from '@/components/layout/ThemeToggle'
import { IconHome, IconPeople, IconPhoto, IconCheck, IconMoney, IconMegaphone, IconSparkles, IconStar, IconFunnel, IconTarget, IconCalendar, IconGear } from '@/components/ui/NavIcons'
import { getRole, effectiveRole, canAccessFdmc, DISABLED_NAV, accessOf, ACCESS_PROFILES, type AccessKey, type Role } from '@/lib/roles'
import {
  LayoutDashboard, Kanban, Newspaper, Users,
  Layers, DollarSign, Target, CheckSquare,
  CalendarClock, Brain, Settings, LogOut,
  MoreHorizontal, X, FileBarChart, Handshake, Megaphone,
  Clapperboard,
} from 'lucide-react'

// Barra de baixo: Gustavo, Gabriel e Thomas têm o Dashboard no meio (Conteúdo, Tarefas, Dashboard, Financeiro, Mais)
const PINNED_ADMIN = [
  { href: '/conteudo',   label: 'Conteúdo',   icon: IconPhoto },
  { href: '/tarefas',    label: 'Tarefas',    icon: IconCheck },
  { href: '/dashboard',  label: 'Dashboard',  icon: IconHome },
  { href: '/financeiro', label: 'Financeiro', icon: IconMoney },
]
const PINNED_JULIA = [
  { href: '/dashboard', label: 'Home',     icon: IconHome },
  { href: '/conteudo',  label: 'Conteúdo', icon: IconPhoto },
  { href: '/metas',     label: 'Metas',    icon: IconTarget },
  { href: '/tarefas',   label: 'Tarefas',  icon: IconCheck },
]
const PINNED_MARIANA = [
  { href: '/dashboard', label: 'Home',     icon: IconHome },
  { href: '/conteudo',  label: 'Conteúdo', icon: IconPhoto },
  { href: '/clientes',  label: 'Clientes', icon: IconPeople },
  { href: '/tarefas',   label: 'Tarefas',  icon: IconCheck },
]

// Gaveta "Mais"
const ALL_MORE_NAV = [
  { href: '/clientes',     label: 'Clientes',       icon: IconPeople,        roles: ['admin'] },
  { href: '/trafego',      label: 'Tráfego',        icon: IconMegaphone,    roles: ['admin'] },
  { href: '/criativos',    label: 'Criativos',      icon: IconSparkles, roles: ['admin'] },
  { href: '/influenciadores', label: 'Influenciadores', icon: IconStar, roles: ['admin', 'julia', 'mariana'] },
  { href: '/reunioes',     label: 'Reuniões',       icon: IconCalendar,roles: ['all'] },
  { href: '/pipeline',     label: 'Pipeline',       icon: IconFunnel,       roles: ['admin'] },
  { href: '/projetos',     label: 'Cronograma',     icon: Layers,       roles: ['admin', 'julia', 'mariana'] },
  { href: '/ia',           label: 'Central IA',     icon: Brain,        roles: ['admin', 'julia', 'mariana'] },
  { href: '/relatorios',   label: 'Relatórios',     icon: FileBarChart, roles: ['admin'] },
  { href: '/metas',        label: 'Metas',          icon: IconTarget,       roles: ['admin', 'mariana'] },
  { href: '/configuracoes',label: 'Ajustes',        icon: IconGear,     roles: ['admin'] },
  { href: '/fdmc/inicio',     label: 'FDMC Hub',        icon: IconHome,     roles: ['gustavo', 'gabriel'] },
].filter(n => !DISABLED_NAV.includes(n.href))

// Perfil FDMC (Gustavo e Gabriel): barra e gaveta próprias
const PINNED_FDMC = [
  { href: '/fdmc/inicio',     label: 'Início',     icon: IconHome },
  { href: '/fdmc/tarefas',    label: 'Tarefas',    icon: IconCheck },
  { href: '/fdmc/financeiro', label: 'Financeiro', icon: IconMoney },
  { href: '/fdmc/reunioes',   label: 'Reuniões',   icon: IconCalendar },
]
const MORE_FDMC = [
  { href: '/fdmc/metas',     label: 'Metas',     icon: IconTarget,    roles: ['gustavo', 'gabriel'] },
  { href: '/fdmc/trafego',   label: 'Tráfego',   icon: IconMegaphone, roles: ['gustavo', 'gabriel'] },
  { href: '/fdmc/criativos', label: 'Criativos', icon: IconSparkles,  roles: ['gustavo', 'gabriel'] },
  { href: '/dashboard',      label: 'Voltar à OWL', icon: IconHome,   roles: ['gustavo', 'gabriel'] },
]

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
  const [access, setAccess] = useState<AccessKey | null>(null)

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) { const raw = getRole(user.user_metadata, user.app_metadata); setRole(effectiveRole(raw)); if (raw === 'default') setAccess(accessOf(user.app_metadata)) }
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

  const inFdmc   = canAccessFdmc(role) && pathname.startsWith('/fdmc')
  const allowed: readonly string[] | null = access ? ACCESS_PROFILES[access].nav : null
  const okHref = (h: string) => !allowed || allowed.some(a => h === a || h.startsWith(a + '/'))
  const PINNED   = (inFdmc ? PINNED_FDMC : role === 'julia' ? PINNED_JULIA : role === 'mariana' ? PINNED_MARIANA : PINNED_ADMIN).filter(n => okHref(n.href))
  const MORE_NAV = inFdmc ? MORE_FDMC : allowed
    ? ALL_MORE_NAV.filter(n => okHref(n.href) && !PINNED.some(p => p.href === n.href))
    : navFor(ALL_MORE_NAV, role)

  const isMoreActive = MORE_NAV.some(n =>
    pathname === n.href || (pathname.startsWith(n.href + '/'))
  )

  return (
    <>
      {/* Gaveta "Mais" (estilo folha do iPhone) */}
      {open && (
        <div className="fixed inset-0 z-[60] lg:hidden" onClick={() => setOpen(false)}>
          <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px] animate-in fade-in duration-200" />

          <div
            className="absolute bottom-0 left-0 right-0 bg-surface rounded-t-[28px] shadow-float max-h-[88dvh] overflow-y-auto animate-in slide-in-from-bottom duration-300"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)' }}
            onClick={e => e.stopPropagation()}
          >
            <div className="flex justify-center pt-3 pb-1">
              <div className="w-9 h-[5px] bg-line-strong rounded-full" />
            </div>

            <div className="flex items-center justify-between px-5 pt-2 pb-3">
              <span className="text-title font-semibold text-ink">Menu</span>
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
                  <Link key={href} href={href} className="flex flex-col items-center gap-2">
                    <span className={`w-14 h-14 rounded-2xl flex items-center justify-center ${
                      active ? 'bg-ink text-on-ink' : 'bg-surface-2 text-ink'
                    }`}>
                      <Icon size={25} />
                    </span>
                    <span className={`text-caption leading-tight text-center ${active ? 'text-ink font-semibold' : 'text-fg-3'}`}>{label}</span>
                  </Link>
                )
              })}
            </div>

            {/* ajustes rápidos */}
            <div className="mx-4 rounded-2xl bg-surface-2/60 p-3 space-y-2">
              <p className="text-caption font-medium text-muted-foreground px-1">Aparência</p>
              <ThemeToggle />
              <NotificationsToggle />
            </div>

            <div className="px-4 pt-3">
              <button
                onClick={handleSignOut}
                className="w-full flex items-center justify-center gap-2 h-12 rounded-2xl text-body font-medium text-danger bg-danger/10 hover:bg-danger/15"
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
        className="fixed bottom-0 left-0 right-0 z-50 transform-gpu lg:hidden px-3 pointer-events-none"
        style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 10px)' }}
      >
       <div className="pointer-events-auto flex glass rounded-[26px] shadow-float px-1">
        {PINNED.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || (href !== '/dashboard' && pathname.startsWith(href + '/'))
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? 'page' : undefined}
              className={`flex-1 flex flex-col items-center justify-center gap-[3px] py-2 min-h-[58px] ${
                active ? 'text-ink' : 'text-muted-foreground'
              }`}
            >
              <Icon size={25} active={active} />
              <span className={`text-caption ${active ? 'font-semibold' : 'font-medium'}`}>{label}</span>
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
          <span className={`text-caption ${open || isMoreActive ? 'font-semibold' : 'font-medium'}`}>Mais</span>
        </button>
       </div>
      </nav>
    </>
  )
}
