'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { NotificationsToggle } from '@/components/domain/NotificationsToggle'
import { ThemeToggle } from '@/components/layout/ThemeToggle'
import { AgencyLogo } from '@/components/ui/AgencyLogo'
import { PartnerBadge } from '@/components/ui/PartnerBadge'
import { IconHome, IconPeople, IconPhoto, IconCheck, IconMoney, IconMegaphone, IconSparkles, IconStar, IconFunnel, IconTarget, IconCalendar, IconGear, type NavIcon } from '@/components/ui/NavIcons'
import { getRole, effectiveRole, canAccessFdmc, DISABLED_NAV, JULIA_NAV, MARIANA_NAV, ROLE_NAME, accessOf, ACCESS_PROFILES, type AccessKey, type Role } from '@/lib/roles'
import { LogOut, MoreHorizontal, X, ChevronRight, Check, Pencil, ArrowLeftRight } from 'lucide-react'

type Item = { href: string; label: string; icon: NavIcon; group: 'Dia a dia' | 'Comercial' | 'Marketing' | 'Gestão' }

// Tudo que existe no Hub da OWL, já separado em grupos (como nos apps: atalhos embaixo, o resto organizado no "Mais")
const OWL_ITEMS: Item[] = ([
  { href: '/dashboard',       label: 'Início',          icon: IconHome,      group: 'Dia a dia' },
  { href: '/tarefas',         label: 'Tarefas',         icon: IconCheck,     group: 'Dia a dia' },
  { href: '/conteudo',        label: 'Conteúdo',        icon: IconPhoto,     group: 'Dia a dia' },
  { href: '/reunioes',        label: 'Reuniões',        icon: IconCalendar,  group: 'Dia a dia' },
  { href: '/clientes',        label: 'Clientes',        icon: IconPeople,    group: 'Comercial' },
  { href: '/pipeline',        label: 'Pipeline',        icon: IconFunnel,    group: 'Comercial' },
  { href: '/influenciadores', label: 'Influenciadores', icon: IconStar,      group: 'Marketing' },
  { href: '/trafego',         label: 'Tráfego',         icon: IconMegaphone, group: 'Marketing' },
  { href: '/criativos',       label: 'Criativos',       icon: IconSparkles,  group: 'Marketing' },
  { href: '/financeiro',      label: 'Financeiro',      icon: IconMoney,     group: 'Gestão' },
  { href: '/metas',           label: 'Metas',           icon: IconTarget,    group: 'Gestão' },
  { href: '/configuracoes',   label: 'Ajustes do Hub',  icon: IconGear,      group: 'Gestão' },
] as Item[]).filter(n => !DISABLED_NAV.includes(n.href))

const FDMC_ITEMS: Item[] = [
  { href: '/fdmc/inicio',     label: 'Início',     icon: IconHome,      group: 'Dia a dia' },
  { href: '/fdmc/tarefas',    label: 'Tarefas',    icon: IconCheck,     group: 'Dia a dia' },
  { href: '/fdmc/financeiro', label: 'Financeiro', icon: IconMoney,     group: 'Gestão' },
  { href: '/fdmc/reunioes',   label: 'Reuniões',   icon: IconCalendar,  group: 'Dia a dia' },
  { href: '/fdmc/metas',      label: 'Metas',      icon: IconTarget,    group: 'Gestão' },
  { href: '/fdmc/trafego',    label: 'Tráfego',    icon: IconMegaphone, group: 'Marketing' },
  { href: '/fdmc/criativos',  label: 'Criativos',  icon: IconSparkles,  group: 'Marketing' },
]

// Barra de baixo padrão de cada um (4 atalhos + Mais). Cada pessoa pode trocar no "Mais → Editar atalhos".
const DEFAULT_TABS: Record<string, string[]> = {
  socio:      ['/conteudo', '/tarefas', '/dashboard', '/financeiro'],
  julia:      ['/dashboard', '/conteudo', '/tarefas', '/influenciadores'],
  mariana:    ['/dashboard', '/influenciadores', '/tarefas', '/reunioes'],
  comercial:  ['/dashboard', '/pipeline', '/clientes', '/reunioes'],
  social:     ['/dashboard', '/conteudo', '/tarefas', '/influenciadores'],
  producao:   ['/dashboard', '/tarefas', '/conteudo', '/reunioes'],
  assistente: ['/dashboard', '/tarefas', '/reunioes', '/influenciadores'],
  fdmc:       ['/fdmc/inicio', '/fdmc/tarefas', '/fdmc/financeiro', '/fdmc/reunioes'],
}
const STORE = 'aura_mobile_tabs'
const GROUPS: Item['group'][] = ['Dia a dia', 'Comercial', 'Marketing', 'Gestão']

function FdmcMark({ size = 28 }: { size?: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/fdmc-mark.png" alt="" width={size} height={size} className="shrink-0 object-contain" style={{ width: size, height: size }} />
}

export function MobileNav() {
  const pathname = usePathname()
  const router   = useRouter()
  const supabase = createClient()
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const [rawRole, setRawRole] = useState<Role>('default')
  const [access, setAccess] = useState<AccessKey | null>(null)
  const [me, setMe] = useState<{ name: string; avatar: string | null }>({ name: '', avatar: null })
  const [custom, setCustom] = useState<Record<string, string[]>>({})

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) return
      const raw = getRole(user.user_metadata, user.app_metadata)
      setRawRole(raw)
      if (raw === 'default') setAccess(accessOf(user.app_metadata))
      const mid = user.user_metadata?.member_id as string | undefined
      const name = ROLE_NAME[raw] || String(user.user_metadata?.display_name ?? '').split(' ')[0] || (user.email?.split('@')[0] ?? '')
      setMe({ name, avatar: null })
      fetch('/api/members').then(r => r.json()).then((list: { id: string; name: string; nickname?: string | null; avatar_url?: string | null }[]) => {
        const m = Array.isArray(list) ? (list.find(x => mid && x.id === mid) ?? list.find(x => x.name.trim().split(' ')[0].toLowerCase() === name.toLowerCase())) : null
        if (m) setMe({ name: ROLE_NAME[raw] ? name : (m.nickname || m.name.split(' ')[0]), avatar: m.avatar_url ?? null })
      }).catch(() => {})
    })
    try { setCustom(JSON.parse(localStorage.getItem(STORE) || '{}')) } catch {}
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // fechar gaveta ao navegar
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { setOpen(false); setEditing(false) }, [pathname])

  useEffect(() => {
    if (!open) return
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', handler)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', handler); document.body.style.overflow = prev }
  }, [open])

  async function handleSignOut() {
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  const role = effectiveRole(rawRole)
  const partner = role !== 'julia' && role !== 'mariana' && !access
  const fdmcOk = canAccessFdmc(role)
  const inFdmc = fdmcOk && pathname.startsWith('/fdmc')

  // o que essa pessoa pode abrir
  const allowedList: readonly string[] | null = access ? ACCESS_PROFILES[access].nav : role === 'julia' ? JULIA_NAV : role === 'mariana' ? MARIANA_NAV : null
  const items = inFdmc ? FDMC_ITEMS : OWL_ITEMS.filter(n => !allowedList || allowedList.includes(n.href))

  const profileKey = inFdmc ? 'fdmc' : access ?? (role === 'julia' ? 'julia' : role === 'mariana' ? 'mariana' : 'socio')
  const chosen = (custom[profileKey] ?? DEFAULT_TABS[profileKey] ?? []).filter(h => items.some(i => i.href === h)).slice(0, 4)
  const tabs = chosen.map(h => items.find(i => i.href === h)!).filter(Boolean)
  const isActive = (h: string) => pathname === h || ((h !== '/dashboard' && h !== '/fdmc/inicio') && pathname.startsWith(h + '/'))
  const isMoreActive = !tabs.some(t => isActive(t.href)) && items.some(i => isActive(i.href))

  function toggleTab(href: string) {
    const cur = [...chosen]
    const i = cur.indexOf(href)
    if (i >= 0) { if (cur.length <= 1) return; cur.splice(i, 1) } else { if (cur.length >= 4) cur.shift(); cur.push(href) }
    const next = { ...custom, [profileKey]: cur }
    setCustom(next)
    localStorage.setItem(STORE, JSON.stringify(next))
  }
  function resetTabs() {
    const next = { ...custom }; delete next[profileKey]
    setCustom(next); localStorage.setItem(STORE, JSON.stringify(next))
  }

  const roleLabel = access ? ACCESS_PROFILES[access].label : role === 'julia' ? 'Social Media' : role === 'mariana' ? 'Assistente Executiva' : 'Sócio'

  return (
    <>
      {open && (
        <div className="fixed inset-0 z-[60] lg:hidden" onClick={() => setOpen(false)}>
          <div className="absolute inset-0 bg-black/50 backdrop-blur-[3px] animate-in fade-in duration-200" />

          <div
            className="absolute bottom-0 left-0 right-0 bg-canvas rounded-t-[28px] shadow-float max-h-[90dvh] overflow-y-auto overscroll-contain animate-in slide-in-from-bottom duration-300"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 16px)' }}
            onClick={e => e.stopPropagation()}
          >
            <div className="sticky top-0 z-10 bg-canvas/95 backdrop-blur pt-3 pb-2">
              <div className="flex justify-center"><div className="w-9 h-[5px] bg-line-strong rounded-full" /></div>
              <div className="flex items-center justify-between px-5 pt-3">
                <span className="text-title font-extrabold text-ink">{editing ? 'Editar atalhos' : 'Menu'}</span>
                <button onClick={() => editing ? setEditing(false) : setOpen(false)} aria-label="Fechar"
                  className="h-8 px-3 flex items-center justify-center gap-1 rounded-full bg-surface-2 text-caption font-semibold text-fg-2 hover:text-ink">
                  {editing ? <><Check size={14} /> Pronto</> : <X size={16} strokeWidth={2.2} />}
                </button>
              </div>
            </div>

            <div className="px-4 space-y-4 pt-2">
              {!editing && (
                <>
                  {/* perfil */}
                  <Link href="/perfil" className={`flex items-center gap-3 rounded-[20px] p-3 ${partner ? 'partner-card' : 'bg-surface'}`}>
                    {me.avatar
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img src={me.avatar} alt="" className={`w-12 h-12 rounded-full object-cover ${partner ? 'ring-2 ring-[#d4a64a]' : ''}`} />
                      : <span className="w-12 h-12 rounded-full bg-surface-3 flex items-center justify-center text-title font-bold">{me.name.charAt(0).toUpperCase()}</span>}
                    <div className="min-w-0 flex-1">
                      <p className="text-body font-bold truncate">{me.name || 'Meu perfil'}</p>
                      {partner ? <PartnerBadge /> : <p className="text-caption text-muted-foreground">{roleLabel}</p>}
                    </div>
                    <span className="text-caption text-fg-3 flex items-center gap-1">Meu perfil <ChevronRight size={14} /></span>
                  </Link>

                  {/* troca de painel: só Gustavo e Gabriel */}
                  {fdmcOk && (
                    <div className="grid grid-cols-2 gap-2">
                      {([
                        { key: 'owl', label: 'OWL Hub', sub: 'Agência', href: '/dashboard', mark: <AgencyLogo size={28} />, on: !inFdmc },
                        { key: 'fdmc', label: 'FDMC Hub', sub: 'Fogão do Meu Coração', href: '/fdmc/inicio', mark: <FdmcMark size={28} />, on: inFdmc },
                      ]).map(w => (
                        <Link key={w.key} href={w.href}
                          className={`relative flex items-center gap-2.5 rounded-[18px] p-3 border transition-colors ${w.on ? 'bg-surface border-ink/40' : 'bg-surface/50 border-line'}`}>
                          {w.mark}
                          <div className="min-w-0">
                            <p className="text-caption font-bold truncate">{w.label}</p>
                            <p className="text-[11px] text-muted-foreground truncate">{w.on ? 'Você está aqui' : w.sub}</p>
                          </div>
                          {w.on ? <Check size={14} className="absolute top-2 right-2 text-ink" /> : <ArrowLeftRight size={13} className="absolute top-2 right-2 text-fg-3" />}
                        </Link>
                      ))}
                    </div>
                  )}
                </>
              )}

              {editing && (
                <p className="text-caption text-muted-foreground px-1">Toque para escolher até 4 atalhos da barra de baixo. O resto continua aqui no Mais.</p>
              )}

              {/* abas, em grupos */}
              {GROUPS.map(gr => {
                const list = items.filter(i => i.group === gr)
                if (!list.length) return null
                return (
                  <div key={gr}>
                    <p className="text-caption font-semibold text-muted-foreground px-1 mb-1.5">{gr}</p>
                    <div className="bg-surface rounded-[18px] overflow-hidden divide-y divide-line">
                      {list.map(({ href, label, icon: Icon }) => {
                        const pinned = chosen.includes(href)
                        const active = isActive(href)
                        const row = (
                          <>
                            <span className={`w-9 h-9 rounded-[11px] flex items-center justify-center shrink-0 ${active ? 'bg-ink text-on-ink' : 'bg-surface-2 text-ink'}`}><Icon size={20} active={active} /></span>
                            <span className={`flex-1 text-body ${active ? 'font-semibold' : ''}`}>{label}</span>
                            {editing
                              ? <span className={`w-6 h-6 rounded-full flex items-center justify-center ${pinned ? 'bg-ink text-on-ink' : 'border border-line-strong'}`}>{pinned && <Check size={13} strokeWidth={3} />}</span>
                              : <>{pinned && <span className="text-[11px] text-fg-3">na barra</span>}<ChevronRight size={16} className="text-fg-3" /></>}
                          </>
                        )
                        return editing
                          ? <button key={href} onClick={() => toggleTab(href)} className="w-full flex items-center gap-3 px-3 h-14 text-left active:bg-surface-2">{row}</button>
                          : <Link key={href} href={href} className="flex items-center gap-3 px-3 h-14 active:bg-surface-2">{row}</Link>
                      })}
                    </div>
                  </div>
                )
              })}

              {editing ? (
                <button onClick={resetTabs} className="w-full h-11 rounded-2xl bg-surface text-caption font-semibold text-fg-2">Voltar ao padrão</button>
              ) : (
                <>
                  <button onClick={() => setEditing(true)} className="w-full flex items-center justify-center gap-2 h-11 rounded-2xl bg-surface text-caption font-semibold text-fg-2 hover:text-ink">
                    <Pencil size={14} /> Editar atalhos da barra
                  </button>

                  <div className="rounded-[18px] bg-surface p-3 space-y-2">
                    <p className="text-caption font-semibold text-muted-foreground px-1">Aparência e avisos</p>
                    <ThemeToggle />
                    <NotificationsToggle />
                  </div>

                  <button onClick={handleSignOut}
                    className="w-full flex items-center justify-center gap-2 h-12 rounded-2xl text-body font-medium text-danger bg-danger/10 hover:bg-danger/15">
                    <LogOut size={17} strokeWidth={1.8} /> Sair
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Barra de abas (vidro fosco) */}
      <nav className="fixed bottom-0 left-0 right-0 z-50 transform-gpu lg:hidden px-3 pointer-events-none"
        style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 10px)' }}>
        <div className="pointer-events-auto flex glass rounded-[26px] shadow-float px-1">
          {tabs.map(({ href, label, icon: Icon }) => {
            const active = isActive(href)
            return (
              <Link key={href} href={href} aria-current={active ? 'page' : undefined}
                className={`flex-1 min-w-0 flex flex-col items-center justify-center gap-[3px] py-2 min-h-[58px] ${active ? 'text-ink' : 'text-muted-foreground'}`}>
                <Icon size={25} active={active} />
                <span className={`text-caption truncate max-w-full px-0.5 ${active ? 'font-semibold' : 'font-medium'}`}>{label}</span>
              </Link>
            )
          })}
          <button onClick={() => setOpen(true)}
            className={`flex-1 min-w-0 flex flex-col items-center justify-center gap-[3px] py-2 min-h-[58px] ${open || isMoreActive ? 'text-ink' : 'text-muted-foreground'}`}>
            <MoreHorizontal size={24} strokeWidth={open || isMoreActive ? 2.2 : 1.6} />
            <span className={`text-caption ${open || isMoreActive ? 'font-semibold' : 'font-medium'}`}>Mais</span>
          </button>
        </div>
      </nav>
    </>
  )
}
