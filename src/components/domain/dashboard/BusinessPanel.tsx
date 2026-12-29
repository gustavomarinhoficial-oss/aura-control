'use client'

// Painel Empresarial — topo do Dashboard do Gustavo (visual da referência aprovada em 28/12/2026).
import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts'
import { Search, Bell, Eye, EyeOff, CalendarDays, ChevronDown, ChevronRight, Layers, TrendingUp, ShieldCheck, ArrowRight, Repeat, Receipt, TrendingDown, Kanban, Users } from 'lucide-react'
import { formatBRL, valuesHidden } from '@/lib/utils/format'
import { BUSINESS_UNITS, UNIT_KEYS, type BusinessUnit } from '@/lib/finance/units'
import { ClientAvatar } from '@/components/domain/ClientAvatar'
import { Delta, Ring, Segmented } from '@/components/ui/kit'
import { HubSelect } from '@/components/ui/HubSelect'

interface PanelData {
  month: string
  revenue: number; prevRevenue: number; profit: number; prevProfit: number; expenses: number
  cash: number; cashUpdatedAt: string | null; reserve: number; prevReserve?: number; reserveTarget: number
  series: { key: string; revenue: number; expenses: number; profit: number }[]
  byUnit: { unit: BusinessUnit; value: number }[]
  topClients: { id: string; name: string; logo_url: string | null; status: string; paid: number; fee: number }[]
  tasks: { id: string; title: string; status: string; priority: string; due_date: string | null; client: { id: string; name: string; logo_url: string | null } | null }[]
}

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const MONTHS_LONG = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
const PIE = ['var(--ink)', 'color-mix(in srgb, var(--ink) 55%, transparent)', 'color-mix(in srgb, var(--ink) 28%, transparent)']
const PAGES: { label: string; href: string }[] = [
  { label: 'Financeiro', href: '/financeiro' }, { label: 'Clientes', href: '/clientes' }, { label: 'Conteúdo', href: '/conteudo' },
  { label: 'Tarefas', href: '/tarefas' }, { label: 'Reuniões', href: '/reunioes' }, { label: 'Tráfego', href: '/trafego' },
  { label: 'Influenciadores', href: '/influenciadores' }, { label: 'Pipeline', href: '/pipeline' }, { label: 'Metas', href: '/metas' },
  { label: 'Reserva', href: '/caixa' }, { label: 'Projetos', href: '/projetos' }, { label: 'Relatórios', href: '/relatorios' },
  { label: 'Configurações', href: '/configuracoes' },
]

const thisMonth = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` }
const pctDelta = (cur: number, prev: number) => (prev > 0 ? ((cur - prev) / prev) * 100 : cur === 0 && prev === 0 ? 0 : NaN)
const short = (k: string) => MONTHS[Number(k.slice(5, 7)) - 1]
const brl0 = (v: number) => formatBRL(Math.round(v)).replace(/,\d{2}$/, '')
const kfmt = (v: number) => (valuesHidden() ? '••' : Math.abs(v) >= 1000 ? `${Math.round(v / 1000)}k` : String(Math.round(v)))
const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite' }

function PanelSearch() {
  const router = useRouter()
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [clients, setClients] = useState<{ id: string; name: string; logo_url: string | null }[] | null>(null)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open || clients) return
    fetch('/api/clients').then(r => r.json()).then(d => setClients(Array.isArray(d) ? d : [])).catch(() => setClients([]))
  }, [open, clients])
  useEffect(() => {
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])

  const term = q.trim().toLowerCase()
  const pages = term ? PAGES.filter(p => p.label.toLowerCase().includes(term)) : PAGES.slice(0, 5)
  const cl = term ? (clients ?? []).filter(c => c.name.toLowerCase().includes(term)).slice(0, 6) : []
  const go = (href: string) => { setOpen(false); setQ(''); router.push(href) }

  return (
    <div ref={box} className="relative flex-1 md:flex-none md:w-[300px] lg:w-[340px]">
      <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
      <input
        value={q} onChange={e => { setQ(e.target.value); setOpen(true) }} onFocus={() => setOpen(true)}
        onKeyDown={e => { if (e.key === 'Enter') { const first = cl[0] ? `/clientes/${cl[0].id}` : pages[0]?.href; if (first) go(first) } if (e.key === 'Escape') setOpen(false) }}
        placeholder="Buscar no painel..."
        className="w-full h-10 rounded-full bg-surface shadow-card pl-10 pr-4 text-body placeholder:text-muted-foreground focus:outline-none"
      />
      {open && (pages.length > 0 || cl.length > 0) && (
        <div className="absolute right-0 left-0 top-12 z-40 bg-surface-2 rounded-2xl shadow-float p-2 max-h-[360px] overflow-y-auto">
          {cl.length > 0 && <p className="px-3 pt-2 pb-1 text-caption text-muted-foreground">Clientes</p>}
          {cl.map(c => (
            <button key={c.id} onClick={() => go(`/clientes/${c.id}`)} className="w-full flex items-center gap-3 px-3 py-2 rounded-xl hover:bg-surface-3/70 text-left">
              <ClientAvatar name={c.name} logoUrl={c.logo_url} size={24} square /><span className="text-body truncate">{c.name}</span>
            </button>
          ))}
          {pages.length > 0 && <p className="px-3 pt-2 pb-1 text-caption text-muted-foreground">Telas</p>}
          {pages.map(p => (
            <button key={p.href} onClick={() => go(p.href)} className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-surface-3/70 text-left text-body">
              {p.label}<ChevronRight size={14} className="text-muted-foreground" />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function Card({ children, className = '', priv = false }: { children: React.ReactNode; className?: string; priv?: boolean }) {
  return <div data-private={priv ? '' : undefined} className={`bg-surface rounded-[22px] shadow-card min-w-0 ${className}`}>{children}</div>
}

function KpiTile({ icon: Icon, label, value, delta, goodWhenUp = true, foot, href, hide, children }: {
  icon: React.ElementType; label: string; value: string; delta?: number; goodWhenUp?: boolean; foot?: string; href?: string; hide: boolean; children?: React.ReactNode
}) {
  const body = (
    <Card priv className="p-4 md:p-5 h-full flex items-center gap-3 hover:bg-surface-2/50 transition-colors">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-3">
          <Icon size={20} strokeWidth={1.6} className="hidden md:block text-fg-2 shrink-0" />
          <p className="text-caption md:text-body font-medium text-fg-2 truncate">{label}</p>
        </div>
        <p className={`text-title md:text-display leading-tight font-extrabold tracking-[-0.02em] tabular-nums mt-2 truncate `}>{value}</p>
        {(delta !== undefined || foot) && (
          <div className={`flex items-center gap-2 mt-2 min-w-0 `}>
            {delta !== undefined && isFinite(delta) && <Delta value={delta} goodWhenUp={goodWhenUp} />}
            {foot && <span className={`text-caption text-muted-foreground truncate ${delta !== undefined && isFinite(delta) ? 'hidden md:inline' : ''}`}>{foot}</span>}
          </div>
        )}
      </div>
      {children}
    </Card>
  )
  return href ? <Link href={href} className="block min-w-0">{body}</Link> : body
}

export interface PanelKpis { mrr: number; activeClients: number; mrrChurn: number; pipeline: number; pipelineLeads: number; prevMrr?: number; prevActiveClients?: number; prevMrrChurn?: number }

export function BusinessPanel({ hide, onToggleHide, alertCount, onBell, kpis, notice }: { hide: boolean; onToggleHide: () => void; alertCount: number; onBell: () => void; kpis?: PanelKpis | null; notice?: React.ReactNode }) {
  // período: um mês (AAAA-MM) ou 'last3' | 'last6' | 'last12'
  const [period, setPeriod] = useState(thisMonth)
  const span = period.startsWith('last') ? Number(period.slice(4)) : 1
  const month = span > 1 ? thisMonth() : period
  const [unit, setUnit] = useState<'all' | BusinessUnit>('all')
  const [range, setRange] = useState<'mensal' | 'trimestral' | 'anual'>('mensal')
  const [data, setData] = useState<PanelData | null>(null)
  const [error, setError] = useState('')
  const [loadedKey, setLoadedKey] = useState('')
  const loading = loadedKey !== `${month}|${unit}|${span}`

  useEffect(() => {
    let alive = true
    const key = `${month}|${unit}|${span}`
    fetch(`/api/painel?month=${month}&unit=${unit}${span > 1 ? `&span=${span}` : ''}`)
      .then(r => r.json())
      .then(d => { if (!alive) return; if (d.error) setError(d.error); else { setData(d); setError('') } })
      .catch(() => alive && setError('Não deu pra carregar o painel'))
      .finally(() => alive && setLoadedKey(key))
    return () => { alive = false }
  }, [month, unit, span])

  const monthOptions = useMemo(() => {
    const out: { key: string; label: string }[] = []
    const now = new Date()
    for (let i = 0; i < 18; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
      out.push({ key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, label: `${MONTHS_LONG[d.getMonth()]} / ${d.getFullYear()}` })
    }
    return out
  }, [])

  const chart = useMemo(() => {
    if (!data) return []
    const s = data.series
    if (range === 'mensal') return s.slice(-6).map(p => ({ label: short(p.key), value: p.revenue }))
    if (range === 'trimestral') {
      const q: { label: string; value: number }[] = []
      for (let i = s.length - 12; i < s.length; i += 3) {
        const part = s.slice(i, i + 3)
        const last = part[part.length - 1].key
        q.push({ label: `T${Math.ceil(Number(last.slice(5, 7)) / 3)}/${last.slice(2, 4)}`, value: part.reduce((t, p) => t + p.revenue, 0) })
      }
      return q
    }
    const years = new Map<string, number>()
    for (const p of s) years.set(p.key.slice(0, 4), (years.get(p.key.slice(0, 4)) ?? 0) + p.revenue)
    return [...years.entries()].map(([label, value]) => ({ label, value }))
  }, [data, range])

  const blur = ''
  const prevLabel = span > 1 ? `${span} meses anteriores` : data ? short(data.series[data.series.length - 2].key) + '/' + data.series[data.series.length - 2].key.slice(0, 4) : ''
  const unitTotal = data ? data.byUnit.reduce((s, u) => s + u.value, 0) : 0
  const reservePct = data && data.reserveTarget > 0 ? (data.reserve / data.reserveTarget) * 100 : 0
  const tabs = [{ value: 'all', label: 'Geral' }, ...UNIT_KEYS.map(u => ({ value: u, label: BUSINESS_UNITS[u].label }))]

  return (
    <div className="space-y-5 md:space-y-6">
      {/* Cabeçalho */}
      <div className="flex items-start gap-3 md:gap-4">
        <div className="flex-1 min-w-0">
          <p className="text-body md:text-body text-fg-2">{greeting()}, Gustavo</p>
          <h1 className="text-display md:text-display leading-[1.1] font-extrabold tracking-[-0.03em] mt-1">Painel<span className="hidden sm:inline"> Empresarial</span></h1>
          <p className="hidden md:block text-body text-muted-foreground mt-1">Gestão completa de negócios, projetos, clientes e resultados.</p>
        </div>
        <div className="flex items-center gap-2 pt-1">
          <div className="hidden md:block"><PanelSearch /></div>
          <button onClick={onBell} aria-label="Ver avisos" className="relative w-10 h-10 shrink-0 rounded-full bg-surface shadow-card flex items-center justify-center hover:bg-surface-2">
            <Bell size={18} strokeWidth={1.7} />
            {alertCount > 0 && <span className="absolute top-2 right-2.5 w-2 h-2 rounded-full bg-danger ring-2 ring-surface" />}
          </button>
          <button onClick={onToggleHide} aria-label={hide ? 'Mostrar valores' : 'Ocultar valores'} title={hide ? 'Mostrar valores' : 'Ocultar valores'}
            className="w-10 h-10 shrink-0 rounded-full bg-surface shadow-card flex items-center justify-center hover:bg-surface-2">
            {hide ? <EyeOff size={17} strokeWidth={1.7} /> : <Eye size={17} strokeWidth={1.7} />}
          </button>
        </div>
      </div>

      {notice}

      {/* Frentes + mês */}
      <div className="flex flex-col md:flex-row md:items-center gap-3 md:gap-3">
        <div role="tablist" className="grid grid-cols-4 md:inline-flex gap-1 p-1 rounded-full bg-surface shadow-card">
          {tabs.map(t => (
            <button key={t.value} role="tab" aria-selected={unit === t.value} onClick={() => setUnit(t.value as 'all' | BusinessUnit)}
              className={`h-8 px-2 md:px-4 rounded-full text-caption md:text-body whitespace-nowrap ${unit === t.value ? 'bg-ink text-on-ink font-semibold' : 'text-fg-3 hover:text-ink font-medium'}`}>
              <span className="md:hidden">{t.value === 'all' ? 'Geral' : BUSINESS_UNITS[t.value as BusinessUnit].short}</span>
              <span className="hidden md:inline">{t.label}</span>
            </button>
          ))}
        </div>
        <div className="relative self-start md:self-auto md:ml-auto">
          <CalendarDays size={16} strokeWidth={1.7} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-fg-2 pointer-events-none z-10" />
          <HubSelect value={period} onChange={e => setPeriod(e.target.value)} aria-label="Período"
            className="h-9 md:h-10 min-w-[190px] rounded-full bg-surface shadow-card pl-10 text-body font-medium hover:bg-surface-2">
            <optgroup label="Período">
              <option value="last3">Últimos 3 meses</option>
              <option value="last6">Últimos 6 meses</option>
              <option value="last12">Últimos 12 meses</option>
            </optgroup>
            <optgroup label="Mês">
              {monthOptions.map(o => <option key={o.key} value={o.key}>{o.label}</option>)}
            </optgroup>
          </HubSelect>
        </div>
      </div>

      {error && <Card className="p-4 text-body text-danger">{error}</Card>}

      {data && (
        <div className={`space-y-4 transition-opacity ${loading ? 'opacity-60' : ''}`}>
          {/* KPIs */}
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 md:gap-4">
            <KpiTile icon={Layers} label="Faturamento" value={brl0(data.revenue)} delta={pctDelta(data.revenue, data.prevRevenue)} foot={`vs. ${prevLabel}`} href="/financeiro" hide={hide} />
            <KpiTile icon={TrendingUp} label="Lucro" value={brl0(data.profit)} delta={pctDelta(data.profit, data.prevProfit)} foot={`despesas ${brl0(data.expenses)}`} href="/financeiro" hide={hide} />
            <KpiTile icon={Repeat} label="MRR" value={kpis ? brl0(kpis.mrr) : '—'} delta={kpis?.prevMrr !== undefined ? pctDelta(kpis.mrr, kpis.prevMrr) : undefined} foot="vs. mês passado" href="/clientes" hide={hide} />
            <KpiTile icon={Receipt} label="Ticket médio" value={kpis && kpis.activeClients > 0 ? brl0(kpis.mrr / kpis.activeClients) : '—'} delta={kpis?.prevMrr !== undefined && kpis.prevActiveClients && kpis.activeClients ? pctDelta(kpis.mrr / kpis.activeClients, kpis.prevMrr / kpis.prevActiveClients) : undefined} foot="vs. mês passado" href="/clientes" hide={hide} />
            <KpiTile icon={TrendingDown} label="Churn de MRR" value={kpis ? brl0(kpis.mrrChurn) : '—'} goodWhenUp={false} delta={kpis?.prevMrrChurn !== undefined ? pctDelta(kpis.mrrChurn, kpis.prevMrrChurn) : undefined} foot={kpis && kpis.mrrChurn > 0 ? 'receita perdida no mês' : 'sem perda de receita'} href="/clientes" hide={hide} />
            <KpiTile icon={Kanban} label="Pipeline ativo" value={kpis ? brl0(kpis.pipeline) : '—'} foot={kpis ? `${kpis.pipelineLeads} lead${kpis.pipelineLeads !== 1 ? 's' : ''} em aberto` : ''} href="/pipeline" hide={hide} />
            <KpiTile icon={Users} label="Clientes ativos" value={kpis ? String(kpis.activeClients) : '—'} delta={kpis?.prevActiveClients ? pctDelta(kpis.activeClients, kpis.prevActiveClients) : undefined} foot="vs. mês passado" href="/clientes" hide={hide} />
            <KpiTile icon={ShieldCheck} label="Reserva" value={brl0(data.reserve)} delta={data.prevReserve !== undefined ? pctDelta(data.reserve, data.prevReserve) : undefined} foot={data.reserveTarget > 0 ? `${Math.round(reservePct)}% da meta ${brl0(data.reserveTarget)}` : 'defina a meta'} href="/caixa" hide={hide}>
              {data.reserveTarget > 0 && <span className="hidden sm:inline-flex"><Ring pct={reservePct} size={62} stroke={6} /></span>}
            </KpiTile>
          </div>

          {/* Evolução + receita por negócio */}
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-3 md:gap-4">
            <Card priv className="lg:col-span-3 p-5 md:p-6">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <h2 className="text-title font-bold tracking-tight">Evolução do faturamento</h2>
                <Segmented value={range} onChange={v => setRange(v as typeof range)} options={[{ value: 'mensal', label: 'Mensal' }, { value: 'trimestral', label: 'Trimestral' }, { value: 'anual', label: 'Anual' }]} />
              </div>
              <div className={`mt-5 -ml-2 ${blur}`}>
                <ResponsiveContainer width="100%" height={220}>
                  <AreaChart data={chart} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="evoG" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="var(--ink)" stopOpacity={0.38} />
                        <stop offset="100%" stopColor="var(--ink)" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <XAxis dataKey="label" tick={{ fontSize: 12, fill: 'var(--muted-foreground)' }} axisLine={false} tickLine={false} />
                    <YAxis width={44} tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} axisLine={false} tickLine={false} tickFormatter={kfmt} />
                    <Tooltip cursor={{ stroke: 'var(--line-strong)' }} contentStyle={{ background: 'var(--surface-2)', border: 'none', boxShadow: 'var(--elev-2)', borderRadius: 12, fontSize: 12, color: 'var(--ink)' }} formatter={v => [formatBRL(Number(v)), 'Faturamento']} />
                    <Area type="monotone" dataKey="value" stroke="var(--ink)" strokeWidth={2.4} fill="url(#evoG)"
                      dot={false} activeDot={{ r: 5, fill: 'var(--ink)', strokeWidth: 0 }} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card priv className="lg:col-span-2 p-5 md:p-6">
              <h2 className="text-title font-bold tracking-tight">Receita por negócio</h2>
              <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-center gap-5 mt-4">
                <div className="relative w-[170px] h-[170px] shrink-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={unitTotal > 0 ? data.byUnit : [{ unit: 'brands', value: 1 }]} dataKey="value" innerRadius={62} outerRadius={82} startAngle={90} endAngle={-270} paddingAngle={unitTotal > 0 ? 2 : 0} stroke="none">
                        {(unitTotal > 0 ? data.byUnit : [0]).map((_, i) => <Cell key={i} fill={unitTotal > 0 ? PIE[i % PIE.length] : 'var(--surface-3)'} />)}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>
                  <div className={`absolute inset-0 flex flex-col items-center justify-center ${blur}`}>
                    <p className="text-title font-extrabold tabular-nums leading-tight">{brl0(unitTotal)}</p>
                    <p className="text-caption text-muted-foreground">Total</p>
                  </div>
                </div>
                <div className="flex-1 w-full space-y-3">
                  {data.byUnit.map((u, i) => (
                    <button key={u.unit} onClick={() => setUnit(unit === u.unit ? 'all' : u.unit)} className="w-full flex items-center gap-3 text-left group">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: PIE[i % PIE.length] }} />
                      <span className={`text-body flex-1 truncate group-hover:text-ink ${unit === u.unit ? 'font-semibold' : 'text-fg-2'}`}>{BUSINESS_UNITS[u.unit].label}</span>
                      <span className={`text-body tabular-nums text-fg-2 ${blur}`}>{unitTotal > 0 ? `${((u.value / unitTotal) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%` : '—'}</span>
                    </button>
                  ))}
                  <p className={`text-caption text-muted-foreground pt-1 ${blur}`}>{span > 1 ? `Recebido nos últimos ${span} meses` : `Recebido em ${MONTHS_LONG[Number(data.month.slice(5, 7)) - 1].toLowerCase()}`}</p>
                </div>
              </div>
            </Card>
          </div>

          {/* Clientes + projetos */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 md:gap-4">
            <Card priv className="p-5 md:p-6">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-title font-bold tracking-tight">Principais clientes</h2>
                <Link href="/clientes" className="text-body text-fg-2 hover:text-ink flex items-center gap-1">Ver todos <ArrowRight size={14} /></Link>
              </div>
              <div className="hidden sm:grid grid-cols-[1fr_110px_110px_70px] gap-2 px-3 py-2 rounded-xl bg-surface-2/70 text-caption text-muted-foreground">
                <span>Cliente</span><span className="text-right">Fee mensal</span><span className="text-right">Pago no mês</span><span className="text-center">Status</span>
              </div>
              {data.topClients.length === 0 && <p className="text-body text-muted-foreground text-center py-8">Nada recebido nesse mês.</p>}
              <div className="divide-y divide-line">
                {data.topClients.map(c => (
                  <Link key={c.id} href={`/clientes/${c.id}`} className="grid grid-cols-[1fr_auto] sm:grid-cols-[1fr_110px_110px_70px] gap-2 items-center px-3 py-3 hover:bg-surface-2/40 rounded-xl">
                    <span className="flex items-center gap-3 min-w-0">
                      <ClientAvatar name={c.name} logoUrl={c.logo_url} size={34} square />
                      <span className="text-body font-semibold truncate">{c.name}</span>
                    </span>
                    <span className={`hidden sm:block text-body text-right tabular-nums text-fg-2 ${blur}`}>{c.fee > 0 ? formatBRL(c.fee) : '—'}</span>
                    <span className={`text-body text-right tabular-nums font-semibold ${blur}`}>{formatBRL(c.paid)}</span>
                    <span className="hidden sm:flex justify-center">
                      <span className={`text-caption font-medium px-3 py-1 rounded-full ${c.status === 'ativo' ? 'bg-success/15 text-success' : 'bg-surface-3 text-muted-foreground'}`}>{c.status === 'ativo' ? 'Ativo' : c.status === 'pausado' ? 'Pausado' : 'Antigo'}</span>
                    </span>
                  </Link>
                ))}
              </div>
            </Card>

            <Card className="p-5 md:p-6">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-title font-bold tracking-tight">Próximas tarefas</h2>
                <Link href="/tarefas" className="text-body text-fg-2 hover:text-ink flex items-center gap-1">Ver todas <ChevronRight size={14} /></Link>
              </div>
              {(data.tasks ?? []).length === 0 && <p className="text-body text-muted-foreground text-center py-8">Nenhuma tarefa aberta.</p>}
              <div className="space-y-2">
                {(data.tasks ?? []).map(t => {
                  const today = new Date().toISOString().slice(0, 10)
                  const late = !!t.due_date && t.due_date < today && t.status !== 'aguardando_cliente'
                  const isToday = t.due_date === today
                  const when = !t.due_date ? 'Sem prazo' : isToday ? 'Hoje' : `${t.due_date.slice(8, 10)}/${t.due_date.slice(5, 7)}`
                  return (
                    <Link key={t.id} href="/tarefas" className="flex items-center gap-3 px-3 py-3 rounded-2xl bg-surface-2/50 hover:bg-surface-2">
                      <ClientAvatar name={t.client?.name ?? t.title} logoUrl={t.client?.logo_url} size={38} square />
                      <div className="min-w-0 flex-1">
                        <p className="text-body font-semibold truncate">{t.title}</p>
                        <p className="text-caption text-muted-foreground truncate">{t.client?.name ?? 'Interno'}{t.status === 'em_andamento' ? ' · fazendo' : t.status === 'aguardando_cliente' ? ' · esperando cliente' : ''}</p>
                      </div>
                      {t.priority === 'alta' && <span className="hidden sm:inline text-caption font-semibold px-2 py-1 rounded-full bg-danger/12 text-danger shrink-0">Alta</span>}
                      <span className={`text-caption font-semibold tabular-nums shrink-0 ${late ? 'text-danger' : isToday ? 'text-warning' : 'text-fg-2'}`}>{when}</span>
                    </Link>
                  )
                })}
              </div>
            </Card>
          </div>
        </div>
      )}

      {!data && loading && (
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 md:gap-4">
          {[0, 1, 2, 3].map(i => <div key={i} className="h-[118px] rounded-[22px] bg-surface shadow-card animate-pulse" />)}
        </div>
      )}
    </div>
  )
}
