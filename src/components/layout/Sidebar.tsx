'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { getRole, ROLE_NAME, JULIA_NAV, MARIANA_NAV, DISABLED_NAV, canAccessFdmc, isFinanceRestricted, type Role } from '@/lib/roles'
import { OwlMark } from '@/components/ui/OwlMark'
import { NotificationsToggle } from '@/components/domain/NotificationsToggle'
import { ThemeToggle } from '@/components/layout/ThemeToggle'
import { LayoutDashboard, Users, DollarSign, Target, LogOut, CheckSquare, Settings, CalendarClock, Kanban, Layers, Newspaper, Brain, Download, FileBarChart, Handshake, Wallet, Megaphone, Clapperboard, PlusCircle, ArrowDownCircle, ArrowUpCircle, FolderPlus } from 'lucide-react'

const ALL_NAV = [
  { href: '/dashboard',      label: 'Dashboard',      icon: LayoutDashboard },
  { href: '/clientes',       label: 'Clientes',       icon: Users },
  { href: '/conteudo',       label: 'Conteúdo',       icon: Newspaper },
  { href: '/tarefas',        label: 'Tarefas',        icon: CheckSquare },
  { href: '/financeiro',     label: 'Financeiro',     icon: DollarSign },
  { href: '/trafego',       label: 'Tráfego',        icon: Megaphone },
  { href: '/criativos',      label: 'Criativos',      icon: Clapperboard },
  { href: '/influenciadores',label: 'Influenciadores',icon: Handshake },
  { href: '/pipeline',       label: 'Pipeline',       icon: Kanban },
  { href: '/projetos',       label: 'Cronograma',     icon: Layers },
  { href: '/ia',             label: 'Central IA',     icon: Brain },
  { href: '/caixa',          label: 'Reserva',         icon: Wallet },
  { href: '/relatorios',     label: 'Relatórios',     icon: FileBarChart },
  { href: '/metas',          label: 'Metas',          icon: Target },
  { href: '/reunioes',       label: 'Reuniões',       icon: CalendarClock },
  { href: '/configuracoes', label: 'Configurações',         icon: Settings },
].filter(n => !DISABLED_NAV.includes(n.href))

const FDMC_NAV = [
  { href: '/fdmc/financeiro', label: 'Financeiro', icon: DollarSign },
  { href: '/fdmc/tarefas',    label: 'Tarefas',     icon: CheckSquare },
  { href: '/fdmc/reunioes',   label: 'Reuniões',    icon: CalendarClock },
  { href: '/fdmc/ia',         label: 'Central IA',  icon: Brain },
]

// Seções da barra lateral (só aparecem os itens que a pessoa pode ver)
const SECTIONS = [
  { title: 'Dia a dia', hrefs: ['/dashboard', '/conteudo', '/tarefas', '/reunioes', '/clientes'] },
  { title: 'Crescimento', hrefs: ['/trafego', '/criativos', '/influenciadores', '/pipeline', '/metas'] },
  { title: 'Gestão', hrefs: ['/financeiro', '/caixa', '/relatorios', '/projetos', '/ia', '/configuracoes'] },
]

const ROLE_COLOR: Record<Role, string> = {
  gustavo: 'var(--ink)',
  gabriel: '#34d399',
  thomas:  '#60a5fa',
  admin:   '#f59e0b',
  julia:   '#f472b6',
  mariana: '#22d3ee',
  default: '#6b7280',
}

export function Sidebar() {
  const pathname = usePathname()
  const router   = useRouter()
  const supabase = createClient()

  const [role, setRole]         = useState<Role>('default')
  const [userName, setUserName]   = useState('')
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null)
  const [installPrompt, setInstallPrompt] = useState<Event | null>(null)

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) return
      const r = getRole(user.user_metadata)
      setRole(r)
      const name = ROLE_NAME[r] || (user.email?.split('@')[0] ?? '')
      setUserName(name)
      // foto de perfil cadastrada em Configurações → Equipe (mesmo nome)
      fetch('/api/members').then(res => res.json()).then((list: { name: string; avatar_url?: string | null }[]) => {
        const me = Array.isArray(list) ? list.find(m => m.name.trim().split(' ')[0].toLowerCase() === name.toLowerCase()) : null
        setAvatarUrl(me?.avatar_url ?? null)
      }).catch(() => {})
    })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const handler = (e: Event) => { e.preventDefault(); setInstallPrompt(e) }
    window.addEventListener('beforeinstallprompt', handler)
    return () => window.removeEventListener('beforeinstallprompt', handler)
  }, [])

  async function handleInstall() {
    if (!installPrompt) return
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (installPrompt as any).prompt()
    setInstallPrompt(null)
  }

  const nav = role === 'julia'
    ? JULIA_NAV.map(href => ALL_NAV.find(n => n.href === href)).filter(Boolean) as typeof ALL_NAV
    : role === 'mariana'
    ? MARIANA_NAV.map(href => ALL_NAV.find(n => n.href === href)).filter(Boolean) as typeof ALL_NAV
    : ALL_NAV

  async function handleSignOut() {
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  const accentColor = ROLE_COLOR[role]

  const sections = SECTIONS
    .map(sec => ({ ...sec, items: nav.filter(n => sec.hrefs.includes(n.href)) }))
    .filter(sec => sec.items.length > 0)

  function NavLink({ href, label, icon: Icon, exact }: { href: string; label: string; icon: typeof LayoutDashboard; exact?: boolean }) {
    const active = exact
      ? pathname === href || pathname.startsWith(href + '/')
      : pathname === href || (href !== '/dashboard' && pathname.startsWith(href))
    return (
      <Link
        href={href}
        aria-current={active ? 'page' : undefined}
        className={`group flex items-center gap-3 h-10 px-3 rounded-xl text-[13.5px] font-medium ${
          active ? 'bg-ink text-on-ink font-semibold' : 'text-fg-3 hover:text-ink hover:bg-surface-2'
        }`}
      >
        <Icon size={18} strokeWidth={active ? 2.1 : 1.7} className={active ? 'text-on-ink' : 'text-muted-foreground group-hover:text-ink'} />
        <span className="truncate">{label}</span>
      </Link>
    )
  }

  const roleLabel = role === 'julia' ? 'Social Media' : role === 'mariana' ? 'Assistente Executiva' : role === 'admin' ? 'Admin' : 'Sócio'

  return (
    <aside className="fixed left-0 top-0 h-full w-[240px] bg-chrome/70 backdrop-blur-2xl border-r border-line hidden md:flex flex-col z-40">
      {/* Marca */}
      <div className="px-6 pt-7 pb-6 flex items-center gap-3">
        <OwlMark size={30} />
        <div className="leading-none">
          <span className="text-[22px] font-extrabold tracking-tight text-ink">OWL</span>
          <p className="text-[12px] text-muted-foreground mt-1">Hub · Creative Club</p>
        </div>
      </div>

      {/* Navegação por seções */}
      <nav className="flex-1 px-3 pb-3 overflow-y-auto no-scrollbar">
        {sections.map(sec => (
          <div key={sec.title} className="mb-4">
            <p className="px-3 mb-1.5 text-[11px] font-medium text-fg-4">{sec.title}</p>
            <div className="flex flex-col gap-1">
              {sec.items.map(item => <NavLink key={item.href} {...item} />)}
            </div>
          </div>
        ))}

        {canAccessFdmc(role) && (
          <div className="mb-4">
            <p className="px-3 mb-1.5 text-[11px] font-medium text-fg-4">FDMC Hub</p>
            <div className="flex flex-col gap-1">
              {FDMC_NAV.map(item => <NavLink key={item.href} {...item} exact />)}
            </div>
          </div>
        )}

        {/* Atalhos (como na referência): abrem a janela de criar direto */}
        {role && (
          <div className="mt-2 pt-4 border-t border-line">
            <p className="px-3 mb-2 text-[11px] font-medium text-fg-4">Atalhos</p>
            <div className="flex flex-col gap-2 px-0.5">
              {[
                { href: '/tarefas?novo=1', label: 'Nova tarefa', icon: PlusCircle, show: true },
                { href: '/financeiro?novo=receita', label: 'Lançar receita', icon: ArrowDownCircle, show: !isFinanceRestricted(role) },
                { href: '/financeiro?novo=despesa', label: 'Lançar despesa', icon: ArrowUpCircle, show: !isFinanceRestricted(role) },
                { href: '/projetos?novo=1', label: 'Novo projeto', icon: FolderPlus, show: sections.some(sec => sec.items.some(i => i.href === '/projetos')) },
              ].filter(a => a.show).map(a => (
                <Link key={a.href} href={a.href}
                  className="flex items-center gap-3 h-10 px-3 rounded-xl bg-surface/60 shadow-card text-[13px] font-medium text-fg-2 hover:text-ink hover:bg-surface-2">
                  <a.icon size={17} strokeWidth={1.6} />{a.label}
                </Link>
              ))}
            </div>
          </div>
        )}
      </nav>

      {/* Rodapé: perfil, tema e ações */}
      <div className="px-3 pt-3 pb-4 flex flex-col gap-1">
        {installPrompt && (
          <button
            onClick={handleInstall}
            className="flex items-center gap-2.5 h-9 px-2.5 w-full rounded-lg text-[13px] font-medium text-ink hover:bg-surface-2"
          >
            <Download size={17} strokeWidth={1.7} />
            Instalar app
          </button>
        )}
        <NotificationsToggle />
        <div className="px-0.5 py-1"><ThemeToggle compact /></div>
        {userName && (
          <div className="flex items-center gap-2.5 px-2 pb-1 mt-1 border-t border-line pt-3">
            {avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={avatarUrl} alt="" className="w-9 h-9 rounded-full object-cover shrink-0 ring-1 ring-line-strong" />
            ) : (
              <div
                className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-semibold shrink-0"
                style={{ background: accentColor, color: role === 'gustavo' ? 'var(--on-ink)' : '#fff' }}
              >
                {userName[0]?.toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-medium text-ink truncate">{userName}</p>
              <p className="text-[11px] text-muted-foreground truncate">{roleLabel}</p>
            </div>
            <button
              onClick={handleSignOut}
              title="Sair"
              aria-label="Sair"
              className="w-8 h-8 flex items-center justify-center rounded-lg text-muted-foreground hover:text-danger hover:bg-danger/10"
            >
              <LogOut size={16} strokeWidth={1.7} />
            </button>
          </div>
        )}
      </div>
    </aside>
  )
}
