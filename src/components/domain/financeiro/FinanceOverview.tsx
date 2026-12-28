'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import {
  CalendarDays, ChevronDown, ChevronLeft, ChevronRight, ArrowUp, ArrowDown, Layers, Plus, Eye, EyeOff,
  PiggyBank, BarChart3, CreditCard, Percent, Target, Users, AlertTriangle, TrendingUp, PieChart as PieIcon,
  Zap, ListOrdered, ArrowRight, ArrowDownLeft, ArrowUpRight, FileText, Info,
} from 'lucide-react'
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, AreaChart, Area, LabelList, PieChart, Pie, Cell,
} from 'recharts'
import { formatBRL } from '@/lib/utils/format'
import { PillSelect } from '@/components/ui/PillSelect'

export interface HistPoint { label: string; key: string; revenue: number; expenses: number; prolabore: number; reinvestimento?: number; profit: number }
export interface Movement { id: string; title: string; sub: string; amount: number; kind: 'in' | 'out'; date: string }

export const PERIODS = [
  { value: '3', label: 'Últimos 3 meses' },
  { value: '6', label: 'Últimos 6 meses' },
  { value: '12', label: 'Último ano' },
]

const k = (v: number) => (Math.abs(v) >= 1000 ? `R$ ${(v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: Math.abs(v) >= 10000 ? 0 : 1 })}K` : `R$ ${Math.round(v)}`)
const pct = (cur: number, prev: number) => (prev > 0 ? ((cur - prev) / prev) * 100 : null)
const fmtPct = (v: number) => `${v >= 0 ? '+' : ''}${v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`
const fmtPP = (v: number) => `${v >= 0 ? '+' : ''}${v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} p.p.`
const shortMonth = (key: string) => {
  const [y, m] = key.split('-').map(Number)
  return `${new Date(y, m - 1).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')}/${String(y).slice(2)}`
}

// Selo de variação: verde quando é bom, vermelho quando é ruim (despesa subir é ruim)
function Delta({ value, unit = '%', goodWhenUp = true }: { value: number | null; unit?: '%' | 'pp'; goodWhenUp?: boolean }) {
  if (value === null || !Number.isFinite(value)) return null
  const good = value === 0 ? null : (value > 0) === goodWhenUp
  return (
    <span className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-[1px] text-[10.5px] font-semibold ${good === null ? 'bg-ink/8 text-fg-2' : good ? 'bg-success/12 text-success' : 'bg-danger/12 text-danger'}`}>
      {value >= 0 ? <ArrowUp size={10} /> : <ArrowDown size={10} />}{unit === 'pp' ? fmtPP(value) : fmtPct(value)}
    </span>
  )
}

function Kpi({ icon: Icon, label, value, delta, foot, tone, highlight, className = '', hint }: {
  icon: typeof PiggyBank; label: string; value: string; delta?: React.ReactNode; foot?: React.ReactNode
  tone?: 'success' | 'danger' | 'muted'; highlight?: boolean; className?: string; hint?: string
}) {
  return (
    <div className={`bg-surface rounded-[18px] shadow-card p-3.5 md:p-4 min-w-0 flex flex-col ${highlight ? 'ring-1 ring-ink/15' : ''} ${className}`}>
      <div className="flex items-center gap-1.5 text-fg-2 min-w-0">
        <Icon size={14} className="shrink-0" />
        <p className="text-[11.5px] md:text-[12px] font-medium truncate">{label}</p>
        {hint && <span title={hint} className="shrink-0 text-fg-3"><Info size={11} /></span>}
      </div>
      <p data-private="" className={`mt-2 text-[16px] md:text-[20px] font-extrabold tracking-tight leading-tight truncate ${tone === 'success' ? 'text-success' : tone === 'danger' ? 'text-danger' : tone === 'muted' ? 'text-muted-foreground' : 'text-ink'}`}>{value}</p>
      <div className="mt-1.5 flex items-center gap-1.5 flex-wrap text-[10.5px] text-muted-foreground min-h-[18px]">{delta}{foot}</div>
    </div>
  )
}

const tooltipStyle = { background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 10, fontSize: 12 }

export function FinanceOverview(props: {
  monthStr: string; monthName: string; onPrevMonth: () => void; onNextMonth: () => void
  period: string; onPeriod: (v: string) => void; hist: HistPoint[]
  kpi: { sobra: number; sobraHoje: number; faturamento: number; aReceber: number; despesa: number; despesaPendente: number; lucro: number; margem: number; margemPro: number; pro: number; proPendente: number; inad: number; inadCount: number }
  categories: { key: string; label: string; color: string; value: number }[]
  movements: Movement[]
  reserve: number | null
  hideValues: boolean; onToggleHide: () => void
  onLaunch: (kind: 'receita' | 'despesa') => void
  onGoTab: (tab: 'receitas' | 'despesas') => void
  onCashFlow: () => void
}) {
  const { monthStr, monthName, period, hist, kpi, categories, movements, reserve } = props
  const n = Number(period)
  const series = hist.slice(-n)
  const prevSeries = hist.slice(-2 * n, -n)
  const sum = (a: HistPoint[]) => a.reduce((s, h) => s + h.revenue, 0)
  const periodDelta = prevSeries.length === n ? pct(sum(series), sum(prevSeries)) : null

  // variação do mês escolhido contra o mês anterior (pelo histórico, que segue a mesma conta)
  const idx = hist.findIndex(h => h.key === monthStr)
  const cur = idx >= 0 ? hist[idx] : null
  const prev = idx > 0 ? hist[idx - 1] : null
  const marg = (h: HistPoint) => (h.revenue > 0 ? (h.profit / h.revenue) * 100 : 0)
  const margPro = (h: HistPoint) => (h.revenue > 0 ? ((h.profit - h.prolabore) / h.revenue) * 100 : 0)
  const d = cur && prev ? {
    rev: pct(cur.revenue, prev.revenue), exp: pct(cur.expenses, prev.expenses), profit: pct(cur.profit, prev.profit),
    sobra: pct(cur.profit - cur.prolabore, prev.profit - prev.prolabore),
    marg: prev.revenue > 0 && cur.revenue > 0 ? marg(cur) - marg(prev) : null,
    margPro: prev.revenue > 0 && cur.revenue > 0 ? margPro(cur) - margPro(prev) : null,
  } : null
  const vsPrev = prev ? <span>vs. {shortMonth(prev.key)}</span> : null

  // botão Lançar com as duas opções
  const [launchOpen, setLaunchOpen] = useState(false)
  const launchRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!launchOpen) return
    const close = (e: MouseEvent) => { if (!launchRef.current?.contains(e.target as Node)) setLaunchOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [launchOpen])

  const catTotal = categories.reduce((s, c) => s + c.value, 0)
  const top = categories.slice(0, 5)
  const rest = categories.slice(5).reduce((s, c) => s + c.value, 0)
  const donut = rest > 0 ? [...top, { key: 'outros', label: 'Outros', color: '#6b7280', value: rest }] : top

  return (
    <div className="space-y-3 md:space-y-4">
      {/* Mês, período e ações */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center h-9 md:h-10 rounded-full bg-surface shadow-card">
          <button onClick={props.onPrevMonth} aria-label="Mês anterior" className="h-full px-2.5 text-fg-2 hover:text-ink"><ChevronLeft size={15} /></button>
          <span className="flex items-center gap-1.5 text-[12px] md:text-[13px] font-semibold capitalize min-w-[118px] justify-center"><CalendarDays size={13} className="text-fg-3" />{monthName}</span>
          <button onClick={props.onNextMonth} aria-label="Próximo mês" className="h-full px-2.5 text-fg-2 hover:text-ink"><ChevronRight size={15} /></button>
        </div>
        <PillSelect value={period} onChange={props.onPeriod} options={PERIODS} label="Período dos gráficos" className="w-[150px] md:w-[160px]" />
        {periodDelta !== null && (
          <span className="hidden sm:inline-flex items-center gap-1.5 text-[11.5px] text-muted-foreground">
            vs. {n === 12 ? 'ano anterior' : `${n} meses anteriores`} <Delta value={periodDelta} />
          </span>
        )}
        <div className="flex items-center gap-2 ml-auto w-full sm:w-auto">
          <button onClick={props.onToggleHide} aria-label={props.hideValues ? 'Mostrar valores' : 'Ocultar valores'} title={props.hideValues ? 'Mostrar valores' : 'Ocultar valores'}
            className="w-9 h-9 md:w-10 md:h-10 shrink-0 rounded-full bg-surface shadow-card flex items-center justify-center text-fg-2 hover:text-ink">
            {props.hideValues ? <EyeOff size={15} /> : <Eye size={15} />}
          </button>
          <Link href="/caixa" className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 h-9 md:h-10 px-4 rounded-full bg-surface shadow-card text-[12.5px] md:text-[13px] font-semibold hover:bg-surface-2">
            <Layers size={14} /> Reserva OWL
          </Link>
          <div ref={launchRef} className="relative flex-1 sm:flex-none">
            <button onClick={() => setLaunchOpen(o => !o)}
              className="w-full inline-flex items-center justify-center gap-1.5 h-9 md:h-10 px-4 rounded-full bg-ink text-on-ink text-[12.5px] md:text-[13px] font-semibold hover:bg-ink-hover">
              <Plus size={14} /> Lançar <ChevronDown size={13} />
            </button>
            {launchOpen && (
              <div className="absolute right-0 top-full mt-1.5 z-30 w-48 rounded-[14px] bg-surface-2 shadow-card border border-line p-1">
                <button onClick={() => { setLaunchOpen(false); props.onLaunch('receita') }} className="w-full flex items-center gap-2 px-3 py-2 rounded-[10px] text-[13px] hover:bg-surface-3">
                  <ArrowDownLeft size={14} className="text-success" /> Nova receita
                </button>
                <button onClick={() => { setLaunchOpen(false); props.onLaunch('despesa') }} className="w-full flex items-center gap-2 px-3 py-2 rounded-[10px] text-[13px] hover:bg-surface-3">
                  <ArrowUpRight size={14} className="text-danger" /> Nova despesa
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Faturamento em destaque (celular) */}
      <div className="md:hidden bg-surface rounded-[18px] shadow-card p-4 flex items-center gap-3 overflow-hidden">
        <div className="min-w-0 flex-1">
          <p className="text-[12px] font-medium text-fg-2 flex items-center gap-1.5"><BarChart3 size={14} /> Faturamento</p>
          <p data-private="" className="mt-1.5 text-[24px] font-extrabold tracking-tight text-success leading-tight">{formatBRL(kpi.faturamento)}</p>
          <div className="mt-1.5 flex items-center gap-1.5 text-[10.5px] text-muted-foreground"><Delta value={d?.rev ?? null} />{vsPrev}</div>
        </div>
        {series.length > 1 && (
          <div className="w-[44%] h-16 shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={series} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
                <defs>
                  <linearGradient id="gSpark" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#22c55e" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="#22c55e" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <Area type="monotone" dataKey="revenue" stroke="#22c55e" strokeWidth={2} fill="url(#gSpark)" dot={false} isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Números do mês */}
      <div className="grid grid-cols-2 md:grid-cols-4 min-[1800px]:grid-cols-8 gap-2.5 md:gap-3">
        <Kpi icon={PiggyBank} label="Sobra do mês" highlight hint="Previsto: tudo do mês (recebido ou não) menos despesas e pró-labore"
          value={formatBRL(kpi.sobra)} tone={kpi.sobra >= 0 ? 'success' : 'danger'}
          foot={<span data-private="">hoje {formatBRL(kpi.sobraHoje)}</span>} />
        <Kpi icon={BarChart3} label="Faturamento" className="hidden md:flex" value={formatBRL(kpi.faturamento)} tone="success"
          delta={<Delta value={d?.rev ?? null} />} foot={kpi.aReceber > 0 ? <span data-private="">{formatBRL(kpi.aReceber)} a receber</span> : vsPrev} />
        <Kpi icon={CreditCard} label="Despesa" value={formatBRL(kpi.despesa)} tone="danger"
          delta={<Delta value={d?.exp ?? null} goodWhenUp={false} />} foot={kpi.despesaPendente > 0 ? <span data-private="">{formatBRL(kpi.despesaPendente)} pendente</span> : vsPrev} />
        <Kpi icon={Layers} label="Lucro" value={formatBRL(kpi.lucro)} tone={kpi.lucro < 0 ? 'danger' : undefined}
          delta={<Delta value={d?.profit ?? null} />} foot={vsPrev} />
        <Kpi icon={Percent} label="Margem de lucro" hint="Lucro ÷ faturamento, antes do pró-labore" value={`${kpi.margem.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`} tone={kpi.margem < 0 ? 'danger' : undefined}
          delta={<Delta value={d?.marg ?? null} unit="pp" />} />
        <Kpi icon={Target} label="Margem após pró-labore" hint="O que fica na empresa depois do pró-labore (só o já recebido e pago)" value={`${kpi.margemPro.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`} tone={kpi.margemPro < 0 ? 'danger' : undefined}
          delta={<Delta value={d?.margPro ?? null} unit="pp" />} />
        <Kpi icon={Users} label="Pró-labore" value={formatBRL(kpi.pro)}
          foot={<span data-private="">{kpi.proPendente > 0 ? `${formatBRL(kpi.proPendente)} pendente` : 'tudo pago'}</span>} />
        <Kpi icon={AlertTriangle} label="Inadimplência" value={formatBRL(kpi.inad)} tone={kpi.inad > 0 ? 'danger' : 'muted'}
          foot={<span className="rounded-full bg-ink/8 px-1.5 py-[1px]">{kpi.faturamento + kpi.aReceber > 0 ? ((kpi.inad / (kpi.faturamento + kpi.aReceber)) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) : '0'}% da receita{kpi.inadCount ? ` · ${kpi.inadCount}` : ''}</span>} />
      </div>

      {/* Gráficos */}
      <div className="grid lg:grid-cols-2 gap-3 md:gap-4">
        <div className="bg-surface rounded-[20px] shadow-card p-4 md:p-5 min-w-0">
          <div className="flex items-start justify-between gap-3 mb-3">
            <div>
              <h2 className="text-[14px] md:text-[15px] font-bold flex items-center gap-2"><BarChart3 size={15} /> Receitas vs. Despesas</h2>
              <p className="text-[11.5px] text-muted-foreground mt-0.5">Comparativo {n === 12 ? 'do último ano' : `dos últimos ${n} meses`}.</p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-muted-foreground shrink-0">
              <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-[3px] bg-[#22c55e]" />Receitas</span>
              <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-[3px] bg-[#ef4444]" />Despesas</span>
            </div>
          </div>
          {series.length === 0 ? (
            <div className="h-[220px] flex items-center justify-center text-[13px] text-muted-foreground">Carregando...</div>
          ) : (
            <div data-private="">
              <ResponsiveContainer width="100%" height={230}>
                <BarChart data={series} barGap={4} margin={{ top: 18, right: 4, bottom: 0, left: 0 }}>
                  <defs>
                    <linearGradient id="gRev2" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#22c55e" stopOpacity={0.95} /><stop offset="100%" stopColor="#22c55e" stopOpacity={0.45} /></linearGradient>
                    <linearGradient id="gExp2" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#ef4444" stopOpacity={0.9} /><stop offset="100%" stopColor="#ef4444" stopOpacity={0.4} /></linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke="var(--line)" />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#888' }} axisLine={false} tickLine={false} />
                  <YAxis width={52} tick={{ fontSize: 10, fill: '#888' }} axisLine={false} tickLine={false} tickFormatter={v => k(Number(v))} />
                  <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'var(--line)', opacity: 0.4 }}
                    formatter={(v: unknown, name: unknown) => [formatBRL(Number(v)), name === 'revenue' ? 'Receitas' : 'Despesas']} />
                  <Bar dataKey="revenue" fill="url(#gRev2)" radius={[6, 6, 0, 0]} maxBarSize={34}>
                    {n <= 6 && <LabelList dataKey="revenue" position="top" formatter={(v: unknown) => (Number(v) ? k(Number(v)) : '')} style={{ fontSize: 10, fill: 'var(--fg-2)', fontWeight: 600 }} />}
                  </Bar>
                  <Bar dataKey="expenses" fill="url(#gExp2)" radius={[6, 6, 0, 0]} maxBarSize={34}>
                    {n <= 6 && <LabelList dataKey="expenses" position="top" formatter={(v: unknown) => (Number(v) ? k(Number(v)) : '')} style={{ fontSize: 10, fill: '#888' }} />}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-surface rounded-[20px] shadow-card p-4 md:p-5 min-w-0">
          <div className="mb-3">
            <h2 className="text-[14px] md:text-[15px] font-bold flex items-center gap-2"><TrendingUp size={15} /> Lucro líquido</h2>
            <p className="text-[11.5px] text-muted-foreground mt-0.5">Evolução do lucro {n === 12 ? 'no último ano' : `nos últimos ${n} meses`} (antes do pró-labore).</p>
          </div>
          {series.length === 0 ? (
            <div className="h-[220px] flex items-center justify-center text-[13px] text-muted-foreground">Carregando...</div>
          ) : (
            <div data-private="">
              <ResponsiveContainer width="100%" height={230}>
                <AreaChart data={series} margin={{ top: 22, right: 18, bottom: 0, left: 0 }}>
                  <defs>
                    <linearGradient id="gProfit2" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--ink)" stopOpacity={0.28} /><stop offset="100%" stopColor="var(--ink)" stopOpacity={0} /></linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke="var(--line)" />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#888' }} axisLine={false} tickLine={false} />
                  <YAxis width={52} tick={{ fontSize: 10, fill: '#888' }} axisLine={false} tickLine={false} tickFormatter={v => k(Number(v))} />
                  <Tooltip contentStyle={tooltipStyle} formatter={(v: unknown) => [formatBRL(Number(v)), 'Lucro']} />
                  <Area type="monotone" dataKey="profit" stroke="var(--ink)" strokeWidth={2.2} fill="url(#gProfit2)" dot={{ fill: 'var(--ink)', r: 3.5 }} activeDot={{ r: 5 }}>
                    {n <= 6 && <LabelList dataKey="profit" position="top" offset={10} formatter={(v: unknown) => k(Number(v))} style={{ fontSize: 10, fill: 'var(--fg-2)', fontWeight: 600 }} />}
                  </Area>
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Categorias + acesso rápido */}
      <div className="grid lg:grid-cols-2 gap-3 md:gap-4">
        <div className="bg-surface rounded-[20px] shadow-card p-4 md:p-5 min-w-0">
          <h2 className="text-[14px] md:text-[15px] font-bold flex items-center gap-2 mb-3"><PieIcon size={15} /> Despesas por categoria <span className="text-[11.5px] font-normal text-muted-foreground capitalize">· {monthName}</span></h2>
          {donut.length === 0 ? (
            <p className="text-[13px] text-muted-foreground py-8 text-center">Nenhuma despesa neste mês.</p>
          ) : (
            <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-6">
              <div className="relative w-[170px] h-[170px] shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={donut} dataKey="value" nameKey="label" innerRadius={58} outerRadius={82} paddingAngle={2} stroke="none" isAnimationActive={false}>
                      {donut.map(c => <Cell key={c.key} fill={c.color} />)}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <p data-private="" className="text-[15px] font-extrabold tracking-tight">{formatBRL(catTotal)}</p>
                  <p className="text-[11px] text-muted-foreground">Total</p>
                </div>
              </div>
              <div className="flex-1 w-full min-w-0 divide-y divide-line">
                {donut.map(c => (
                  <div key={c.key} className="flex items-center gap-2.5 py-1.5 text-[12.5px]">
                    <span className="w-2.5 h-2.5 rounded-[3px] shrink-0" style={{ background: c.color }} />
                    <span className="flex-1 min-w-0 truncate">{c.label}</span>
                    <span className="text-muted-foreground w-12 text-right">{catTotal > 0 ? ((c.value / catTotal) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) : 0}%</span>
                    <span data-private="" className="font-semibold w-[92px] text-right">{formatBRL(c.value)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="bg-surface rounded-[20px] shadow-card p-4 md:p-5 min-w-0">
          <h2 className="text-[14px] md:text-[15px] font-bold flex items-center gap-2 mb-3"><Zap size={15} /> Acesso rápido</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {([
              { label: 'Receitas', icon: ArrowDownLeft, onClick: () => props.onGoTab('receitas') },
              { label: 'Despesas', icon: ArrowUpRight, onClick: () => props.onGoTab('despesas') },
              { label: 'Reserva', icon: Layers, href: '/caixa', sub: reserve !== null ? formatBRL(reserve) : undefined },
              { label: 'Fluxo de caixa', icon: FileText, onClick: props.onCashFlow },
            ]).map(a => {
              const inner = (
                <>
                  <a.icon size={15} className="shrink-0" />
                  <span className="flex-1 min-w-0 text-left">
                    <span className="block truncate">{a.label}</span>
                    {a.sub && <span data-private="" className="block text-[10.5px] text-muted-foreground font-normal truncate">{a.sub}</span>}
                  </span>
                  <ChevronRight size={14} className="text-fg-3 shrink-0" />
                </>
              )
              const cls = 'flex items-center gap-2 rounded-[14px] bg-surface-2 hover:bg-surface-3 px-3 py-2.5 text-[12.5px] font-semibold min-w-0'
              return a.href
                ? <Link key={a.label} href={a.href} className={cls}>{inner}</Link>
                : <button key={a.label} onClick={a.onClick} className={cls}>{inner}</button>
            })}
          </div>

          <div className="flex items-center justify-between mt-4 mb-1.5">
            <h3 className="text-[13px] font-bold flex items-center gap-2"><ListOrdered size={14} /> Principais movimentações <span className="font-normal text-muted-foreground">({shortMonth(monthStr)})</span></h3>
            <button onClick={() => props.onGoTab('receitas')} className="text-[12px] text-muted-foreground hover:text-ink inline-flex items-center gap-1">Ver todas <ArrowRight size={12} /></button>
          </div>
          {movements.length === 0 ? (
            <p className="text-[12.5px] text-muted-foreground py-4">Nada recebido ou pago neste mês ainda.</p>
          ) : (
            <div className="divide-y divide-line">
              {movements.map(m => (
                <div key={m.id} className="flex items-center gap-3 py-2">
                  <span className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${m.kind === 'in' ? 'bg-success/12 text-success' : 'bg-danger/12 text-danger'}`}>
                    {m.kind === 'in' ? <ArrowDown size={14} /> : <ArrowUp size={14} />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[12.5px] font-semibold truncate">{m.title}</p>
                    <p className="text-[11px] text-muted-foreground truncate">{m.sub}</p>
                  </div>
                  <p data-private="" className={`text-[12.5px] font-bold shrink-0 ${m.kind === 'in' ? 'text-success' : 'text-danger'}`}>{m.kind === 'in' ? '+ ' : '- '}{formatBRL(m.amount)}</p>
                  <p className="text-[11px] text-muted-foreground w-14 whitespace-nowrap text-right shrink-0">{new Date(m.date.slice(0, 10) + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '')}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
