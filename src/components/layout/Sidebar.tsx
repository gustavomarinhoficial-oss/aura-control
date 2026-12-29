'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { getRole, effectiveRole, ROLE_NAME, JULIA_NAV, MARIANA_NAV, DISABLED_NAV, canAccessFdmc, accessOf, ACCESS_PROFILES, type AccessKey, type Role } from '@/lib/roles'
import { AgencyLogo } from '@/components/ui/AgencyLogo'
import { IconHome, IconPeople, IconPhoto, IconCheck, IconMoney, IconMegaphone, IconSparkles, IconStar, IconFunnel, IconTarget, IconCalendar, IconGear, type NavIcon } from '@/components/ui/NavIcons'
import { NotificationsToggle } from '@/components/domain/NotificationsToggle'
import { ThemeToggle } from '@/components/layout/ThemeToggle'
import { useHideValues } from '@/lib/useHideValues'
import { PartnerBadge } from '@/components/ui/PartnerBadge'
import { LayoutDashboard, Users, DollarSign, Target, LogOut, CheckSquare, Settings, CalendarClock, Kanban, Layers, Newspaper, Brain, Download, FileBarChart, Handshake, Megaphone, Clapperboard, ChevronsUpDown, Check, PanelLeftClose, PanelLeftOpen } from 'lucide-react'

const ALL_NAV = [
  { href: '/dashboard',      label: 'Início',         icon: IconHome },
  { href: '/clientes',       label: 'Clientes',       icon: IconPeople },
  { href: '/conteudo',       label: 'Conteúdo',       icon: IconPhoto },
  { href: '/tarefas',        label: 'Tarefas',        icon: IconCheck },
  { href: '/financeiro',     label: 'Financeiro',     icon: IconMoney },
  { href: '/trafego',       label: 'Tráfego',        icon: IconMegaphone },
  { href: '/criativos',      label: 'Criativos',      icon: IconSparkles },
  { href: '/influenciadores',label: 'Influenciadores',icon: IconStar },
  { href: '/pipeline',       label: 'Pipeline',       icon: IconFunnel },
  { href: '/projetos',       label: 'Cronograma',     icon: Layers },
  { href: '/ia',             label: 'Central IA',     icon: Brain },
  { href: '/relatorios',     label: 'Relatórios',     icon: FileBarChart },
  { href: '/metas',          label: 'Metas',          icon: IconTarget },
  { href: '/reunioes',       label: 'Reuniões',       icon: IconCalendar },
  { href: '/configuracoes', label: 'Configurações',         icon: IconGear },
].filter(n => !DISABLED_NAV.includes(n.href))

// Perfil Fogão do Meu Coração (só Gustavo e Gabriel)
const FDMC_NAV = [
  { href: '/fdmc/inicio',     label: 'Início',      icon: IconHome },
  { href: '/fdmc/tarefas',    label: 'Tarefas',     icon: IconCheck },
  { href: '/fdmc/reunioes',   label: 'Reuniões',    icon: IconCalendar },
  { href: '/fdmc/financeiro', label: 'Financeiro',  icon: IconMoney },
  { href: '/fdmc/metas',      label: 'Metas',       icon: IconTarget },
  { href: '/fdmc/trafego',    label: 'Tráfego',     icon: IconMegaphone },
  { href: '/fdmc/criativos',  label: 'Criativos',   icon: IconSparkles },
]

// Menu enxuto: uma lista só, na ordem de uso. Configurações fica embaixo, em destaque.
const ORDER = ['/dashboard', '/tarefas', '/conteudo', '/reunioes', '/pipeline', '/influenciadores', '/financeiro', '/metas', '/clientes', '/trafego', '/criativos', '/relatorios', '/projetos', '/ia']

function FdmcMark({ size = 30 }: { size?: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/fdmc-mark.png" alt="" width={size} height={size} className="shrink-0 object-contain" style={{ width: size, height: size }} />
}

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
  useHideValues() // olhinho vale para o Hub inteiro (todas as telas)
  const pathname = usePathname()
  const router   = useRouter()
  const supabase = createClient()

  const [role, setRole]         = useState<Role>('default')
  const [access, setAccess]     = useState<AccessKey | null>(null)
  const [userName, setUserName]   = useState('')
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null)
  const [installPrompt, setInstallPrompt] = useState<Event | null>(null)

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) return
      const raw = getRole(user.user_metadata, user.app_metadata)
      if (raw === 'default') setAccess(accessOf(user.app_metadata))
      const r = effectiveRole(raw)
      setRole(r)
      const mid = user.user_metadata?.member_id as string | undefined
      const name = ROLE_NAME[raw] || String(user.user_metadata?.display_name ?? '').split(' ')[0] || (user.email?.split('@')[0] ?? '')
      setUserName(name)
      // foto de perfil: quem entrou por convite é ligado à pessoa da Equipe; os demais, pelo nome
      fetch('/api/members').then(res => res.json()).then((list: { id: string; name: string; nickname?: string | null; avatar_url?: string | null }[]) => {
        const me = Array.isArray(list) ? (list.find(m => mid && m.id === mid) ?? list.find(m => m.name.trim().split(' ')[0].toLowerCase() === name.toLowerCase())) : null
        setAvatarUrl(me?.avatar_url ?? null)
        if (me && !ROLE_NAME[raw]) setUserName(me.nickname || me.name.split(' ')[0])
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

  const nav = access
    ? ACCESS_PROFILES[access].nav.map(href => ALL_NAV.find(n => n.href === href)).filter(Boolean) as typeof ALL_NAV
    : role === 'julia'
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

  const items = ORDER.map(h => nav.find(n => n.href === h)).filter(Boolean) as typeof ALL_NAV
  const canSettings = nav.some(n => n.href === '/configuracoes')
  // Perfil: dentro de /fdmc é sempre o FDMC; fora dele, o OWL
  const fdmc = canAccessFdmc(role) && pathname.startsWith('/fdmc')
  const [switchOpen, setSwitchOpen] = useState(false)
  // menu recolhido (computador): guarda a escolha e avisa o layout pelo atributo no <html>
  const [collapsed, setCollapsed] = useState(false)
  useEffect(() => { try { setCollapsed(localStorage.getItem('aura_sidebar') === 'collapsed') } catch {} }, [])
  useEffect(() => {
    document.documentElement.dataset.sidebar = collapsed ? 'collapsed' : 'open'
    try { localStorage.setItem('aura_sidebar', collapsed ? 'collapsed' : 'open') } catch {}
  }, [collapsed])

  function NavLink({ href, label, icon: Icon, exact }: { href: string; label: string; icon: NavIcon | typeof LayoutDashboard; exact?: boolean }) {
    const active = exact
      ? pathname === href || pathname.startsWith(href + '/')
      : pathname === href || (href !== '/dashboard' && pathname.startsWith(href))
    return (
      <Link
        href={href}
        aria-current={active ? 'page' : undefined}
        className={`group flex items-center gap-3 h-10 px-3 rounded-xl text-body font-medium ${
          active ? 'bg-ink text-on-ink font-semibold' : 'text-fg-3 hover:text-ink hover:bg-surface-2'
        }`}
      >
        <Icon size={19} active={active} className={active ? 'text-on-ink' : 'text-muted-foreground group-hover:text-ink'} />
        <span className="truncate">{label}</span>
      </Link>
    )
  }

  const roleLabel = access ? ACCESS_PROFILES[access].label : role === 'julia' ? 'Social Media' : role === 'mariana' ? 'Assistente Executiva' : role === 'admin' ? 'Admin' : 'Sócio'

  return (
    <>
    {collapsed && (
      <button type="button" onClick={() => setCollapsed(false)} title="Mostrar menu" aria-label="Mostrar menu"
        className="menu-pill-in hidden lg:flex fixed left-4 top-5 z-40 h-10 pl-3 pr-4 gap-2 rounded-full bg-surface-2 hover:bg-surface-3 border border-line-strong shadow-float items-center text-caption font-semibold text-ink">
        <PanelLeftOpen size={18} strokeWidth={1.8} /> Menu
      </button>
    )}
    <aside className={`fixed left-0 top-0 h-full w-[240px] bg-chrome/70 backdrop-blur-2xl border-r border-line hidden lg:flex flex-col z-40 sidebar-slide ${collapsed ? '-translate-x-full opacity-0 pointer-events-none' : ''}`}>
      {/* Marca: Gustavo e Gabriel trocam de perfil (OWL ↔ Fogão do Meu Coração) por aqui */}
      <div className="px-3 pt-5 pb-4 relative flex items-center gap-1">
        <button type="button" disabled={!canAccessFdmc(role)} onClick={() => setSwitchOpen(o => !o)}
          className={`flex-1 min-w-0 flex items-center gap-3 px-3 py-2 rounded-2xl text-left ${canAccessFdmc(role) ? 'hover:bg-surface-2' : 'cursor-default'}`}>
          {fdmc ? <FdmcMark /> : <AgencyLogo size={30} />}
          <div className="leading-none min-w-0 flex-1">
            <span className="text-title font-extrabold tracking-tight text-ink">{fdmc ? 'FDMC' : 'OWL'}</span>
            <p className="text-caption text-muted-foreground mt-1 truncate">{fdmc ? 'Fogão do Meu Coração' : 'Hub · Creative Club'}</p>
          </div>
          {canAccessFdmc(role) && <ChevronsUpDown size={15} className="text-fg-3 shrink-0" />}
        </button>
        <button type="button" onClick={() => setCollapsed(true)} title="Recolher menu" aria-label="Recolher menu"
          className="w-9 h-9 rounded-[12px] shrink-0 flex items-center justify-center text-fg-2 hover:text-ink hover:bg-surface-2 border border-transparent hover:border-line">
          <PanelLeftClose size={18} strokeWidth={1.8} />
        </button>
        {switchOpen && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setSwitchOpen(false)} />
            <div className="absolute left-3 right-3 top-full -mt-2 z-50 rounded-2xl bg-surface-2 border border-line shadow-float p-2">
              <p className="px-3 pt-1 pb-2 text-caption font-medium text-fg-4">Trocar de perfil</p>
              {([
                { key: 'owl', label: 'OWL Creative Club', sub: 'Agência', href: '/dashboard', mark: <AgencyLogo size={26} />, on: !fdmc },
                { key: 'fdmc', label: 'Fogão do Meu Coração', sub: 'FDMC', href: '/fdmc/inicio', mark: <FdmcMark size={26} />, on: fdmc },
              ]).map(p => (
                <button key={p.key} onClick={() => { setSwitchOpen(false); router.push(p.href) }}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-left hover:bg-surface-3 ${p.on ? 'bg-surface-3' : ''}`}>
                  {p.mark}
                  <span className="min-w-0 flex-1">
                    <span className="block text-body font-semibold text-ink truncate">{p.label}</span>
                    <span className="block text-caption text-muted-foreground">{p.sub}</span>
                  </span>
                  {p.on && <Check size={14} className="text-ink shrink-0" />}
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Navegação */}
      <nav className="flex-1 px-3 pb-3 overflow-y-auto no-scrollbar">
        <div className="flex flex-col gap-1">
          {fdmc
            ? FDMC_NAV.map(item => <NavLink key={item.href} {...item} />)
            : items.map(item => <NavLink key={item.href} {...item} />)}
        </div>
      </nav>

      {/* Rodapé: perfil, tema e ações */}
      <div className="px-3 pt-3 pb-4 flex flex-col gap-1">
        {canSettings && !fdmc && (
          <Link href="/configuracoes" aria-current={pathname.startsWith('/configuracoes') ? 'page' : undefined}
            className={`flex items-center gap-3 h-11 px-3 mb-2 rounded-xl text-body font-semibold shadow-card ${pathname.startsWith('/configuracoes') ? 'bg-ink text-on-ink' : 'bg-surface text-ink hover:bg-surface-2'}`}>
            <IconGear size={19} active /> Configurações
          </Link>
        )}
        {installPrompt && (
          <button
            onClick={handleInstall}
            className="flex items-center gap-3 h-9 px-3 w-full rounded-lg text-body font-medium text-ink hover:bg-surface-2"
          >
            <Download size={17} strokeWidth={1.7} />
            Instalar app
          </button>
        )}
        <NotificationsToggle />
        <div className="px-1 py-1"><ThemeToggle compact /></div>
        {userName && (
          <div className="flex items-center gap-1 px-1 pb-1 mt-1 border-t border-line pt-3">
            <Link href="/perfil" title="Meu perfil" className={`flex items-center gap-3 min-w-0 flex-1 rounded-xl px-1 py-1 hover:bg-surface-2 ${pathname.startsWith('/perfil') ? 'bg-surface-2' : ''}`}>
            {avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={avatarUrl} alt="" className="w-9 h-9 rounded-full object-cover shrink-0 ring-1 ring-line-strong" />
            ) : (
              <div
                className="w-9 h-9 rounded-full flex items-center justify-center text-caption font-semibold shrink-0"
                style={{ background: accentColor, color: role === 'gustavo' ? 'var(--on-ink)' : '#fff' }}
              >
                {userName[0]?.toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-body font-medium text-ink truncate">{userName}</p>
              {roleLabel === 'Sócio' ? <span className="inline-block mt-0.5"><PartnerBadge /></span> : <p className="text-caption text-muted-foreground truncate">{roleLabel}</p>}
            </div>
            </Link>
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
    </>
  )
}
