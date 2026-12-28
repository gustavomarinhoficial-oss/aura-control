'use client'

import { useEffect, useRef, useState } from 'react'
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts'
import {
  ArrowUpRight, ArrowDownRight, Minus, Eye, Users, MousePointerClick, Wallet, Target, BarChart3,
  Quote, Megaphone, Percent, ChevronRight, ChevronLeft, ArrowLeft, CalendarRange,
} from 'lucide-react'
import {
  computeMetrics, pctChange, fmtInt, fmtBRL, fmtDec, fmtDayMonth, fmtDayMonthYear, daysInclusive, periodStatus, todayStr,
  TRAFFIC_COLORS,
  type TrafficCampaign, type TrafficReport,
} from '@/lib/traffic/metrics'
import { alpha } from '@/lib/utils'

function useCountUp(target: number, duration = 1000) {
  const [value, setValue] = useState(0)
  useEffect(() => {
    const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const dur = reduced ? 0 : duration
    const start = performance.now()
    let raf = 0
    const tick = (now: number) => {
      const p = dur === 0 ? 1 : Math.min(1, (now - start) / dur)
      setValue(target * (1 - Math.pow(1 - p, 3)))
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, duration])
  return value
}

function AnimatedNumber({ value, format }: { value: number; format: (n: number) => string }) {
  const v = useCountUp(value)
  return <>{format(v)}</>
}

function Delta({ cur, prev, good, compact }: { cur: number | null; prev: number | null; good: 'up' | 'down' | 'neutral'; compact?: boolean }) {
  const change = pctChange(cur, prev)
  if (change === null) return null
  const flat = Math.abs(change) < 0.05
  const up = change > 0
  const positive = good === 'neutral' ? null : good === 'up' ? up : !up
  const color = flat || positive === null ? 'var(--fg-3)' : positive ? '#34d399' : '#f87171'
  const Icon = flat ? Minus : up ? ArrowUpRight : ArrowDownRight
  return (
    <span className="inline-flex items-center gap-0.5 text-[11px] font-medium px-1.5 py-0.5 rounded-full" style={{ color, backgroundColor: alpha(color, '1f') }}>
      <Icon size={11} />
      {fmtDec(Math.abs(change))}%
      <span className={`opacity-70 font-normal ml-0.5 ${compact ? 'hidden sm:inline' : ''}`}>vs período anterior</span>
    </span>
  )
}

function BigCard({ icon: Icon, color, label, hint, value, format, delta }: {
  icon: React.ElementType; color: string; label: string; hint: string
  value: number; format: (n: number) => string; delta: React.ReactNode
}) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-line bg-surface p-5 shadow-card">
      <div className="pointer-events-none absolute -top-10 -right-10 h-32 w-32 rounded-full blur-3xl opacity-25" style={{ backgroundColor: color }} />
      <div className="flex items-center gap-2 mb-3">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg" style={{ backgroundColor: alpha(color, '22'), color }}>
          <Icon size={15} />
        </span>
        <p className="text-xs font-medium uppercase tracking-wider text-fg-3">{label}</p>
      </div>
      <p className="text-3xl sm:text-4xl font-bold tracking-tight tabular-nums" style={{ color }}>
        <AnimatedNumber value={value} format={format} />
      </p>
      <p className="mt-1.5 text-xs text-muted-foreground leading-snug">{hint}</p>
      <div className="mt-3 min-h-[22px]">{delta}</div>
    </div>
  )
}

function SmallCard({ icon: Icon, color, label, hint, value, format, delta, sub }: {
  icon: React.ElementType; color: string; label: string; hint: string
  value: number | null; format: (n: number) => string; delta: React.ReactNode; sub?: string
}) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-4 shadow-card">
      <div className="flex items-center gap-2 mb-2">
        <Icon size={14} style={{ color }} />
        <p className="text-[11px] font-medium uppercase tracking-wider text-fg-3">{label}</p>
      </div>
      <p className="text-2xl font-bold tracking-tight tabular-nums text-white">
        {value === null ? '—' : <AnimatedNumber value={value} format={format} />}
      </p>
      {sub && <p className="text-[11px] font-medium mt-0.5" style={{ color }}>{sub}</p>}
      <p className="mt-1 text-[11px] text-muted-foreground leading-snug">{hint}</p>
      <div className="mt-2 min-h-[22px]">{delta}</div>
    </div>
  )
}

function Funnel({ r }: { r: TrafficReport }) {
  const m = computeMetrics(r)
  const [mounted, setMounted] = useState(false)
  useEffect(() => {
    const raf = requestAnimationFrame(() => setMounted(true))
    return () => cancelAnimationFrame(raf)
  }, [])

  const steps = [
    { label: 'Impressões', value: r.impressions, color: TRAFFIC_COLORS.impressions, note: 'vezes que o anúncio apareceu na tela das pessoas' },
    { label: 'Pessoas alcançadas', value: r.reach, color: TRAFFIC_COLORS.reach, note: m.frequency ? `cada pessoa viu o anúncio em média ${fmtDec(m.frequency)}x` : '' },
    { label: 'Cliques no link', value: r.link_clicks, color: TRAFFIC_COLORS.clicks, note: m.ctr !== null ? `${fmtDec(m.ctr, 2)}% de quem viu o anúncio clicou (CTR)` : '' },
    {
      label: r.result_label || 'Resultados', value: r.results, color: TRAFFIC_COLORS.results,
      note: r.link_clicks > 0 && r.results > 0 && r.results <= r.link_clicks ? `${fmtDec((r.results / r.link_clicks) * 100)}% dos cliques viraram resultado` : '',
    },
  ].filter(s => s.value > 0)

  if (steps.length < 2) return null
  const n = steps.length
  return (
    <div className="rounded-2xl border border-line bg-surface p-5 shadow-card">
      <div className="flex items-center gap-2 mb-1">
        <BarChart3 size={14} className="text-fg-3" />
        <h3 className="text-xs font-medium uppercase tracking-wider text-fg-3">Do anúncio ao resultado</h3>
      </div>
      <p className="text-xs text-muted-foreground mb-5">O caminho que as pessoas percorreram, da primeira vez que viram a campanha até agir.</p>
      <div className="space-y-2.5">
        {steps.map((s, i) => {
          const width = 100 - (i * 56) / Math.max(1, n - 1)
          return (
            <div key={s.label}>
              <div
                className="mx-auto flex items-center justify-between gap-3 rounded-xl px-4 py-3 transition-all duration-700 ease-out"
                style={{
                  width: mounted ? `${width}%` : '0%',
                  minWidth: mounted ? '220px' : 0,
                  maxWidth: '100%',
                  background: `linear-gradient(90deg, ${alpha(s.color, 'cc')}, ${alpha(s.color, '66')})`,
                  transitionDelay: `${i * 120}ms`,
                  overflow: 'hidden',
                }}
              >
                <span className="text-xs sm:text-sm font-medium text-white truncate">{s.label}</span>
                <span className="text-sm sm:text-base font-bold text-white tabular-nums whitespace-nowrap">{fmtInt(s.value)}</span>
              </div>
              {s.note && <p className="mt-1 text-center text-[11px] text-muted-foreground">{s.note}</p>}
            </div>
          )
        })}
      </div>
    </div>
  )
}

const TREND_METRICS = [
  { key: 'reach', label: 'Alcance', color: TRAFFIC_COLORS.reach, get: (r: TrafficReport) => Number(r.reach), fmt: fmtInt },
  { key: 'impressions', label: 'Impressões', color: TRAFFIC_COLORS.impressions, get: (r: TrafficReport) => Number(r.impressions), fmt: fmtInt },
  { key: 'clicks', label: 'Cliques no link', color: TRAFFIC_COLORS.clicks, get: (r: TrafficReport) => Number(r.link_clicks), fmt: fmtInt },
  { key: 'spend', label: 'Investimento', color: TRAFFIC_COLORS.spend, get: (r: TrafficReport) => Number(r.spend), fmt: fmtBRL },
  { key: 'cpc', label: 'Custo por clique', color: '#fb923c', get: (r: TrafficReport) => computeMetrics(r).cpcLink ?? 0, fmt: fmtBRL },
]

type TrendKind = 'period' | 'day' | 'month'
const MONTHS_PT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

function trendLabel(r: TrafficReport, kind: TrendKind) {
  if (kind === 'month') {
    const [y, m] = r.period_start.split('-')
    return `${MONTHS_PT[Number(m) - 1]}/${y.slice(2)}`
  }
  return fmtDayMonth(r.period_start)
}

function Trend({ history, kind = 'period' }: { history: TrafficReport[]; kind?: TrendKind }) {
  const [key, setKey] = useState('reach')
  const metric = TREND_METRICS.find(m => m.key === key) ?? TREND_METRICS[0]
  const data = history.map(r => ({ period: trendLabel(r, kind), value: metric.get(r) }))
  const title = kind === 'day' ? 'Evolução dia a dia' : kind === 'month' ? 'Evolução mês a mês' : 'Evolução período a período'
  const subtitle = kind === 'period'
    ? 'Cada ponto é um período, identificado pelo dia em que ele começou.'
    : 'Passe o dedo ou o mouse sobre o gráfico pra ver o valor de cada ponto.'

  return (
    <div className="rounded-2xl border border-line bg-surface p-5 shadow-card">
      <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
        <div>
          <h3 className="text-xs font-medium uppercase tracking-wider text-fg-3">{title}</h3>
          <p className="text-xs text-muted-foreground mt-1">{subtitle}</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {TREND_METRICS.map(m => (
            <button
              key={m.key}
              onClick={() => setKey(m.key)}
              className="text-[11px] font-medium px-2.5 py-1 rounded-full border transition-colors"
              style={key === m.key
                ? { color: m.color, borderColor: alpha(m.color, '66'), backgroundColor: alpha(m.color, '1a') }
                : { color: 'var(--fg-3)', borderColor: 'var(--line)' }}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>
      {history.length < 2 ? (
        <div className="flex h-40 items-center justify-center text-center text-xs text-muted-foreground px-6">
          {kind === 'period' ? 'A evolução aparece a partir do segundo período.' : 'Poucos dados pra mostrar a evolução nesse período.'}
        </div>
      ) : (
        <div className="h-56" data-noswipe>
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
              <defs>
                <linearGradient id={`grad-${metric.key}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={metric.color} stopOpacity={0.45} />
                  <stop offset="100%" stopColor={metric.color} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="#1f1f1f" vertical={false} />
              <XAxis dataKey="period" tick={{ fill: '#7a7a7a', fontSize: 11 }} axisLine={false} tickLine={false} interval={kind === 'period' ? 0 : 'preserveStartEnd'} minTickGap={28} padding={{ left: 20, right: 20 }} />
              <YAxis hide domain={[0, (max: number) => max * 1.15]} />
              <Tooltip
                cursor={{ stroke: 'var(--line-strong)' }}
                contentStyle={{ background: 'var(--chrome)', border: '1px solid var(--line)', borderRadius: 12, fontSize: 12 }}
                labelStyle={{ color: 'var(--fg-3)' }}
                itemStyle={{ color: '#fff' }}
                labelFormatter={label => (kind === 'period' ? `Período iniciado em ${label}` : kind === 'day' ? `Dia ${label}` : `Mês ${label}`)}
                formatter={(v) => [metric.fmt(Number(v)), metric.label] as [string, string]}
              />
              <Area type="monotone" dataKey="value" stroke={metric.color} strokeWidth={2.5} fill={`url(#grad-${metric.key})`} dot={{ r: 3, fill: metric.color, strokeWidth: 0 }} activeDot={{ r: 5 }} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  )
}

const CAMPAIGN_METRICS = [
  { key: 'spend', label: 'Investimento', color: TRAFFIC_COLORS.spend, fmt: fmtBRL },
  { key: 'link_clicks', label: 'Cliques no link', color: TRAFFIC_COLORS.clicks, fmt: fmtInt },
  { key: 'results', label: 'Resultados', color: TRAFFIC_COLORS.results, fmt: fmtInt },
  { key: 'reach', label: 'Alcance', color: TRAFFIC_COLORS.reach, fmt: fmtInt },
] as const

// Bolinha vermelha piscando = a campanha está rodando agora.
function LiveDot({ size = 8 }: { size?: number }) {
  return (
    <span className="relative inline-flex shrink-0" style={{ width: size, height: size }}>
      <span className="absolute inset-0 rounded-full bg-danger opacity-75 motion-safe:animate-ping" />
      <span className="relative rounded-full bg-danger" style={{ width: size, height: size }} />
    </span>
  )
}

// "No ar agora" = período em andamento + campanha já começou e não foi encerrada.
function isLive(c: TrafficCampaign, periodRunning: boolean): boolean {
  return periodRunning && !!c.start_date && !c.end_date
}

function StatusBadge({ c, periodRunning }: { c: TrafficCampaign; periodRunning: boolean }) {
  if (!c.start_date && !c.end_date) return null
  if (isLive(c, periodRunning)) {
    return (
      <span
        className="shrink-0 inline-flex items-center gap-1.5 text-[10px] font-semibold tracking-wide px-2 py-0.5 rounded-full"
        style={{ color: '#f87171', backgroundColor: '#ef44441f' }}
      >
        <LiveDot size={6} /> NO AR
      </span>
    )
  }
  const ended = !!c.end_date
  return (
    <span
      className="shrink-0 text-[10px] font-medium px-1.5 py-0.5 rounded-full"
      style={ended ? { color: '#fbbf24', backgroundColor: '#fbbf241f' } : { color: 'var(--fg-3)', backgroundColor: '#9ca3af1f' }}
    >
      {ended ? 'Encerrada' : 'Ativa até o fim'}
    </span>
  )
}

function runText(c: TrafficCampaign, periodRunning: boolean, custom = false): string | null {
  // Em período livre só sabemos o que aconteceu dentro das datas escolhidas.
  if (custom) {
    if (c.start_date && c.end_date) return `Com veiculação de ${fmtDayMonth(c.start_date)} a ${fmtDayMonth(c.end_date)}`
    if (c.start_date) return `Com veiculação desde ${fmtDayMonth(c.start_date)}`
    return null
  }
  if (c.start_date && c.end_date) return `Rodou de ${fmtDayMonth(c.start_date)} a ${fmtDayMonth(c.end_date)}`
  if (c.start_date) return `${periodRunning ? 'No ar desde' : 'Rodou a partir de'} ${fmtDayMonth(c.start_date)}`
  if (c.end_date) return `Encerrada em ${fmtDayMonth(c.end_date)}`
  return null
}

function Campaigns({ r, onSelect, custom }: { r: TrafficReport; onSelect: (key: string) => void; custom: boolean }) {
  const [pick, setPick] = useState<(typeof CAMPAIGN_METRICS)[number]['key']>('link_clicks')
  const options = CAMPAIGN_METRICS.filter(m => r.campaigns.some(c => c[m.key] > 0))
  const metric = options.find(m => m.key === pick) ?? options[0] ?? CAMPAIGN_METRICS[0]
  const key = metric.key
  const rows = [...r.campaigns].sort((a, b) => b[key] - a[key])
  const max = Math.max(1, ...rows.map(c => c[key]))
  const running = periodStatus(r.period_start, r.period_end) === 'running'

  return (
    <div className="rounded-2xl border border-line bg-surface p-5 shadow-card">
      <div className="flex items-center justify-between flex-wrap gap-3 mb-1">
        <div className="flex items-center gap-2">
          <Megaphone size={14} className="text-fg-3" />
          <h3 className="text-xs font-medium uppercase tracking-wider text-fg-3">Campanhas do período</h3>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {options.map(m => (
            <button
              key={m.key}
              onClick={() => setPick(m.key)}
              className="text-[11px] font-medium px-2.5 py-1 rounded-full border transition-colors"
              style={key === m.key
                ? { color: m.color, borderColor: alpha(m.color, '66'), backgroundColor: alpha(m.color, '1a') }
                : { color: 'var(--fg-3)', borderColor: 'var(--line)' }}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>
      <p className="text-xs text-muted-foreground mb-4">Toque numa campanha pra ver os números só dela.</p>
      <div className="space-y-1">
        {rows.map((c, i) => {
          const cm = computeMetrics(c)
          const run = runText(c, running, custom)
          return (
            <button
              key={`${c.id ?? c.name}-${i}`}
              onClick={() => onSelect(c.id ?? c.name)}
              className="group block w-full text-left rounded-xl px-3 py-3 -mx-3 hover:bg-surface transition-colors"
            >
              <div className="flex items-baseline justify-between gap-3 mb-1.5">
                <div className="flex items-center gap-2 min-w-0">
                  <p className="text-sm font-medium text-white truncate">{c.name}</p>
                  <StatusBadge c={c} periodRunning={running} />
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <p className="text-sm font-bold tabular-nums whitespace-nowrap" style={{ color: metric.color }}>{metric.fmt(c[key])}</p>
                  <ChevronRight size={14} className="text-fg-4 group-hover:text-white transition-colors" />
                </div>
              </div>
              <div className="h-2 rounded-full bg-surface-2 overflow-hidden">
                <div className="h-full rounded-full transition-all duration-700" style={{ width: `${(c[key] / max) * 100}%`, backgroundColor: metric.color }} />
              </div>
              {run && <p className="mt-1 text-[11px] text-fg-3">{run}</p>}
              <p className="mt-1 text-[11px] text-muted-foreground">
                {fmtBRL(c.spend)} investidos
                {cm.cpcLink !== null && ` · ${fmtBRL(cm.cpcLink)} por clique`}
                {cm.costPerResult !== null && c.results > 0 && ` · ${fmtBRL(cm.costPerResult)} por resultado`}
              </p>
              {c.note && <p className="mt-1 text-[11px] italic text-muted-foreground">{c.note}</p>}
            </button>
          )
        })}
      </div>
    </div>
  )
}

// Visão de uma campanha só: reaproveita os mesmos cards/funil/evolução,
// calculados com os números dela.
function campKey(c: TrafficCampaign) {
  return c.id ?? c.name
}

function campaignAsReport(c: TrafficCampaign, base: TrafficReport): TrafficReport {
  return {
    period_start: base.period_start,
    period_end: base.period_end,
    spend: c.spend, impressions: c.impressions, reach: c.reach, link_clicks: c.link_clicks, results: c.results,
    result_label: base.result_label,
    campaigns: [c],
    analysis: null,
  }
}

function findMatch(report: TrafficReport | null, c: TrafficCampaign): TrafficReport | null {
  if (!report) return null
  const m = report.campaigns.find(x => (c.id && x.id === c.id) || x.name === c.name)
  return m ? campaignAsReport(m, report) : null
}

export function TrafficDashboard({ report, previous, history, custom = null }: {
  report: TrafficReport | null
  previous: TrafficReport | null
  history: TrafficReport[]
  // Período livre escolhido por quem abriu a página (números buscados na hora).
  custom?: { days: number; granularity: 'day' | 'month' } | null
}) {
  const [scope, setScope] = useState('all')
  const topRef = useRef<HTMLDivElement>(null)
  const chipsRef = useRef<HTMLDivElement>(null)
  const touchStart = useRef<{ x: number; y: number; skip: boolean } | null>(null)

  const today = todayStr()
  const status = report ? periodStatus(report.period_start, report.period_end, today) : 'closed'
  const running = status === 'running'
  // Campanhas no ar vêm primeiro; dentro de cada grupo, as que mais investiram.
  const campaigns = report
    ? [...report.campaigns].sort((a, b) => Number(isLive(b, running)) - Number(isLive(a, running)) || b.spend - a.spend)
    : []
  const selIdx = campaigns.findIndex(c => campKey(c) === scope)
  const selected = selIdx >= 0 ? campaigns[selIdx] : null

  function go(delta: 1 | -1) {
    if (campaigns.length === 0) return
    const from = selIdx < 0 ? (delta > 0 ? -1 : 0) : selIdx
    setScope(campKey(campaigns[(from + delta + campaigns.length) % campaigns.length]))
  }

  // Tocar numa campanha lá embaixo na lista: sobe até os números dela.
  function openCampaign(key: string) {
    setScope(key)
    requestAnimationFrame(() => topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }

  // Setas do teclado passam entre as campanhas; Esc volta pra visão geral.
  useEffect(() => {
    if (!selected) return
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if (e.key === 'ArrowRight') go(1)
      else if (e.key === 'ArrowLeft') go(-1)
      else if (e.key === 'Escape') setScope('all')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  // A campanha escolhida sempre fica visível na fileira de botões.
  useEffect(() => {
    const el = Array.from(chipsRef.current?.children ?? []).find(ch => (ch as HTMLElement).dataset.chip === scope)
    el?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })
  }, [scope])

  if (!report || (custom && report.spend === 0 && report.impressions === 0)) {
    return (
      <div className="rounded-2xl border border-dashed border-line bg-surface px-6 py-14 text-center shadow-card">
        <BarChart3 size={28} className="mx-auto mb-3 text-fg-4" strokeWidth={1.2} />
        <p className="text-sm font-medium text-white">
          {custom ? 'Não houve campanhas rodando nesse período' : 'Ainda não há números para este período'}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          {custom ? 'Escolha outras datas pra ver os resultados.' : 'Assim que forem atualizados, o relatório aparece aqui.'}
        </p>
      </div>
    )
  }

  const elapsed = running ? daysInclusive(report.period_start, today) : 0
  const total = daysInclusive(report.period_start, report.period_end)
  const liveList = campaigns.filter(c => isLive(c, running))
  const otherList = campaigns.filter(c => !isLive(c, running))

  const view = selected ? campaignAsReport(selected, report) : report
  const prevView = selected ? findMatch(previous, selected) : previous
  const histView = selected
    ? history.map(h => findMatch(h, selected)).filter((h): h is TrafficReport => h !== null)
    : history
  // Período em andamento tem números parciais: comparar com um período fechado seria injusto.
  // Em período livre o anterior tem o mesmo tamanho, então a comparação é justa.
  const comparePrev = custom || status === 'closed' ? prevView : null

  const m = computeMetrics(view)
  const pm = comparePrev ? computeMetrics(comparePrev) : null
  const label = view.result_label || 'Resultados'

  return (
    <div
      ref={topRef}
      className="space-y-4 scroll-mt-4"
      onTouchStart={e => {
        const t = e.touches[0]
        touchStart.current = { x: t.clientX, y: t.clientY, skip: !!(e.target as HTMLElement).closest('[data-noswipe]') }
      }}
      onTouchEnd={e => {
        const s = touchStart.current
        touchStart.current = null
        if (!s || s.skip || !selected) return
        const t = e.changedTouches[0]
        const dx = t.clientX - s.x
        const dy = t.clientY - s.y
        if (Math.abs(dx) > 70 && Math.abs(dy) < 45) go(dx < 0 ? 1 : -1)
      }}
    >
      {custom && (
        <div className="rounded-2xl border border-line bg-surface px-4 py-3 shadow-card">
          <div className="flex items-center gap-2 text-xs text-fg-2 flex-wrap">
            {running ? (
              <span className="shrink-0 inline-flex items-center gap-1.5 text-[10px] font-semibold tracking-wide px-2 py-0.5 rounded-full" style={{ color: '#f87171', backgroundColor: '#ef44441f' }}>
                <LiveDot size={6} /> AO VIVO
              </span>
            ) : (
              <CalendarRange size={13} className="text-warning" />
            )}
            <span>
              Período escolhido: <strong>{custom.days} {custom.days === 1 ? 'dia' : 'dias'}</strong>, de {fmtDayMonthYear(report.period_start)} a {fmtDayMonthYear(report.period_end)}.
              {previous ? ` Comparado com os ${custom.days} ${custom.days === 1 ? 'dia' : 'dias'} anteriores.` : ''}
            </span>
          </div>
        </div>
      )}

      {!custom && status !== 'closed' && (
        <div className="rounded-2xl border border-line bg-surface px-4 py-3 shadow-card">
          <div className="flex items-center gap-2 text-xs text-fg-2">
            {running ? (
              <span className="shrink-0 inline-flex items-center gap-1.5 text-[10px] font-semibold tracking-wide px-2 py-0.5 rounded-full" style={{ color: '#f87171', backgroundColor: '#ef44441f' }}>
                <LiveDot size={6} /> AO VIVO
              </span>
            ) : (
              <CalendarRange size={13} className="text-warning" />
            )}
            {status === 'running'
              ? <span>Período em andamento — dia <strong>{elapsed}</strong> de {total}. Os números são parciais e continuam subindo até {fmtDayMonth(report.period_end)}.</span>
              : <span>Este período ainda não começou.</span>}
          </div>
          {status === 'running' && (
            <div className="mt-2 h-1.5 rounded-full bg-surface-2 overflow-hidden">
              <div className="h-full rounded-full bg-warning" style={{ width: `${Math.min(100, (elapsed / total) * 100)}%` }} />
            </div>
          )}
          <p className="mt-2 text-[11px] text-muted-foreground">A comparação com o período anterior aparece quando este fechar.</p>
        </div>
      )}

      {campaigns.length > 0 && (
        <div ref={chipsRef} data-noswipe className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1" style={{ scrollbarWidth: 'none' }}>
          <button
            data-chip="all"
            onClick={() => setScope('all')}
            className="shrink-0 text-xs font-medium px-3 py-1.5 rounded-full border transition-colors"
            style={scope === 'all'
              ? { color: 'var(--on-ink)', backgroundColor: 'var(--ink)', borderColor: 'var(--ink)' }
              : { color: 'var(--fg-3)', borderColor: 'var(--line)' }}
          >
            Visão geral
          </button>
          {[
            { label: 'No ar agora', list: liveList, live: true },
            { label: otherList.length > 0 && liveList.length > 0 ? 'Encerradas' : '', list: otherList, live: false },
          ].filter(g => g.list.length > 0).map(g => (
            <div key={g.label || 'campanhas'} className="contents">
              <span className="shrink-0 mx-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-fg-4">
                <span className="h-4 w-px bg-surface-3" />
                {g.live && <LiveDot size={6} />}
                {g.label}
              </span>
              {g.list.map(c => {
                const active = scope === campKey(c)
                const live = isLive(c, running)
                return (
                  <button
                    key={campKey(c)}
                    data-chip={campKey(c)}
                    onClick={() => setScope(campKey(c))}
                    className="shrink-0 flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-full border transition-colors whitespace-nowrap"
                    style={active
                      ? { color: 'var(--on-ink)', backgroundColor: 'var(--ink)', borderColor: 'var(--ink)' }
                      : live
                        ? { color: '#fca5a5', borderColor: '#ef444455', backgroundColor: '#ef44440f' }
                        : { color: 'var(--fg-3)', borderColor: 'var(--line)' }}
                  >
                    {live
                      ? <LiveDot size={6} />
                      : <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: c.end_date ? '#fbbf24' : '#6b7280' }} />}
                    {c.name}
                  </button>
                )
              })}
            </div>
          ))}
        </div>
      )}

      {selected && (
        <div className="rounded-2xl border border-line bg-gradient-to-br from-surface to-canvas p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <button
              onClick={() => setScope('all')}
              className="flex items-center gap-1 text-[11px] text-fg-3 hover:text-white transition-colors"
            >
              <ArrowLeft size={12} /> Voltar à visão geral
            </button>
            {campaigns.length > 1 && (
              <div className="flex items-center gap-1 text-[11px] text-fg-3">
                <button
                  onClick={() => go(-1)}
                  aria-label="Campanha anterior"
                  className="p-1.5 rounded-lg border border-line hover:text-white hover:bg-surface-2 transition-colors"
                >
                  <ChevronLeft size={14} />
                </button>
                <span className="px-1.5 tabular-nums">{selIdx + 1} de {campaigns.length}</span>
                <button
                  onClick={() => go(1)}
                  aria-label="Próxima campanha"
                  className="p-1.5 rounded-lg border border-line hover:text-white hover:bg-surface-2 transition-colors"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            )}
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-lg font-bold text-white">{selected.name}</h2>
            <StatusBadge c={selected} periodRunning={running} />
          </div>
          <p className="mt-1 text-xs text-fg-3">
            {[
              runText(selected, running, !!custom),
              report.spend > 0 ? `${fmtDec((selected.spend / report.spend) * 100)}% do investimento do período` : null,
            ].filter(Boolean).join(' · ')}
          </p>
          {selected.note && <p className="mt-2 text-xs italic text-fg-3">{selected.note}</p>}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <BigCard
          icon={Users} color={TRAFFIC_COLORS.reach} label="Pessoas alcançadas"
          hint="Pessoas diferentes que viram o seu anúncio."
          value={view.reach} format={fmtInt}
          delta={<Delta cur={view.reach} prev={comparePrev?.reach ?? null} good="up" />}
        />
        <BigCard
          icon={Eye} color={TRAFFIC_COLORS.impressions} label="Impressões"
          hint="Quantas vezes o anúncio foi exibido na tela."
          value={view.impressions} format={fmtInt}
          delta={<Delta cur={view.impressions} prev={comparePrev?.impressions ?? null} good="up" />}
        />
        <BigCard
          icon={MousePointerClick} color={TRAFFIC_COLORS.clicks} label="Cliques no link"
          hint="Pessoas que clicaram pra conhecer mais."
          value={view.link_clicks} format={fmtInt}
          delta={<Delta cur={view.link_clicks} prev={comparePrev?.link_clicks ?? null} good="up" />}
        />
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <SmallCard
          icon={Wallet} color={TRAFFIC_COLORS.spend} label="Valor investido"
          hint="Total aplicado no período."
          value={view.spend} format={fmtBRL}
          delta={<Delta cur={view.spend} prev={comparePrev?.spend ?? null} good="neutral" compact />}
        />
        <SmallCard
          icon={MousePointerClick} color={TRAFFIC_COLORS.clicks} label="Custo por clique"
          hint="Quanto custou, em média, cada clique no link."
          value={m.cpcLink} format={fmtBRL}
          delta={<Delta cur={m.cpcLink} prev={pm?.cpcLink ?? null} good="down" compact />}
        />
        <SmallCard
          icon={Eye} color={TRAFFIC_COLORS.impressions} label="CPM"
          hint="Custo para mostrar o anúncio 1.000 vezes."
          value={m.cpm} format={fmtBRL}
          delta={<Delta cur={m.cpm} prev={pm?.cpm ?? null} good="down" compact />}
        />
        {view.results > 0 ? (
          <SmallCard
            icon={Target} color={TRAFFIC_COLORS.results} label="Custo por resultado"
            sub={`${fmtInt(view.results)} ${label.toLowerCase()}`}
            hint="Quanto custou, em média, cada resultado conquistado."
            value={m.costPerResult} format={fmtBRL}
            delta={<Delta cur={m.costPerResult} prev={pm?.costPerResult ?? null} good="down" compact />}
          />
        ) : (
          <SmallCard
            icon={Percent} color={TRAFFIC_COLORS.clicks} label="Taxa de cliques"
            hint="De cada 100 vezes que o anúncio apareceu, quantas viraram clique."
            value={m.ctr} format={n => `${fmtDec(n, 2)}%`}
            delta={<Delta cur={m.ctr} prev={pm?.ctr ?? null} good="up" compact />}
          />
        )}
      </div>

      <Funnel r={view} />
      {!(custom && selected) && <Trend history={histView} kind={custom ? custom.granularity : 'period'} />}
      {!selected && report.campaigns.length > 0 && <Campaigns r={report} onSelect={openCampaign} custom={!!custom} />}

      {!selected && report.analysis && (
        <div className="relative rounded-2xl border border-line bg-gradient-to-br from-surface to-canvas p-5">
          <Quote size={18} className="mb-2 text-fg-4" />
          <h3 className="text-xs font-medium uppercase tracking-wider text-fg-3 mb-2">Análise do período</h3>
          <p className="text-sm leading-relaxed text-fg-2 whitespace-pre-line">{report.analysis}</p>
        </div>
      )}
    </div>
  )
}
