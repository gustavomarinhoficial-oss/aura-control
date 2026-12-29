'use client'

import { ALL_STAGES } from '@/lib/pipeline/funnels'
import { useEffect, useState, useCallback } from 'react'
import { formatBRL, formatDate } from '@/lib/utils/format'
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, Area, AreaChart, BarChart, Bar, CartesianGrid } from 'recharts'
import { Users, TrendingUp, DollarSign, AlertCircle, ArrowUpRight, CheckSquare, Bell, Clock, X, Kanban, Pencil, Check, CalendarDays, Layers, ImageIcon, AlertTriangle, Eye, EyeOff, Download, Sun, Repeat, ChevronRight, ChevronDown } from 'lucide-react'
import Link from 'next/link'
import { Section, Panel, GroupedList, IconBox } from '@/components/ui/kit'
import { useHideValues } from '@/lib/useHideValues'
import { BusinessPanel } from '@/components/domain/dashboard/BusinessPanel'
import { createClient } from '@/lib/supabase/client'
import { getRole, effectiveRole, type Role } from '@/lib/roles'
import { CeoBriefingHeader } from '@/components/domain/CeoBriefingHeader'
import { TodayMeetingsCard } from '@/components/domain/TodayMeetingsCard'
import type { Task, Meeting } from '@/lib/supabase/types'
import { alpha } from '@/lib/utils'

// ── tipos ──────────────────────────────────────────────────────────────────────
interface DashboardData {
  activeClients: number; mrr: number; estimatedMonth: number; receivedMonth: number
  overdueCount: number; clientChurn: number; mrrChurn: number; prevMrr?: number; prevActiveClients?: number; prevMrrChurn?: number
  chartData: { month: string; value: number }[]
  upcoming: { id: string; description: string; amount: number; due_date: string; clients: { name: string } | null }[]
}
interface Lead { id: string; company_name: string; estimated_value: number | null; stage: string; funnel?: string | null; status?: string | null }
interface AlertData {
  overdue: { id: string; description: string; amount: number; due_date: string; clients: { name: string } | null }[]
  upcoming: { id: string; description: string; amount: number; due_date: string; clients: { name: string } | null }[]
  renewals: { id: string; name: string; contract_end: string; level?: string; daysLeft?: number; clients: { name: string } | null }[]
}
interface ContentPost {
  id: string; client_id: string; title: string; platform: string; status: string
  scheduled_date: string | null; scheduled_time: string | null; published_at: string | null
  media_url: string | null; media_urls?: string[] | null; responsible: string | null
  result: Record<string, number>
  clients?: { id: string; name: string } | null
}
interface Project {
  id: string; title: string; status: string; deadline: string | null; owner: string | null
  clients?: { id: string; name: string } | null
  checklist: { id: string; title: string; done: boolean }[]
}
interface Client { id: string; name: string; status: string }

const PLATFORM_COLOR: Record<string, string> = {
  instagram: '#e1306c', facebook: '#1877f2', linkedin: '#0a66c2',
  tiktok: '#69c9d0', youtube: '#ff4444', twitter: '#94a3b8',
  pinterest: '#e60023', google_ads: '#4285f4', email: '#8b5cf6',
}
const PLATFORM_LABEL: Record<string, string> = {
  instagram: 'Instagram', facebook: 'Facebook', linkedin: 'LinkedIn',
  tiktok: 'TikTok', youtube: 'YouTube', twitter: 'Twitter/X',
  pinterest: 'Pinterest', google_ads: 'Google Ads', email: 'E-mail',
}
// etapas de todos os funis do pipeline
const STAGE_META: Record<string, { label: string; color: string }> = Object.fromEntries(
  ALL_STAGES.map(s => [s.key, { label: s.label, color: s.color }]),
)

// gera uma cor de accent consistente por nome do cliente (mesmo hash usado no Cronograma)
function clientColor(name: string): string {
  const colors = ['var(--ink)', '#2563eb', '#059669', '#d97706', '#dc2626', '#db2777', '#0891b2', '#65a30d']
  let hash = 0
  for (const c of name) hash = (hash * 31 + c.charCodeAt(0)) & 0xffffffff
  return colors[Math.abs(hash) % colors.length]
}

const VIDEO_EXTS = ['mp4', 'mov', 'webm', 'm4v', 'avi', 'mkv']
function isVideoUrl(url: string): boolean {
  const ext = url.split('?')[0].split('.').pop()?.toLowerCase()
  return !!ext && VIDEO_EXTS.includes(ext)
}
// Fragmento de mídia (#t=0.1) força o navegador a desenhar o frame de 0.1s
// como still, em vez de tela preta antes de tocar.
function videoPosterSrc(url: string): string {
  return `${url}#t=0.1`
}

function greetingWord(): string {
  const h = new Date().getHours()
  if (h < 12) return 'Bom dia'
  if (h < 18) return 'Boa tarde'
  return 'Boa noite'
}

// ── "Bom dia" — posts que precisam ir ao ar hoje, em todas as empresas ────────
function TodayPostsCard({ posts }: { posts: ContentPost[] }) {
  const [downloadingId, setDownloadingId] = useState<string | null>(null)
  const todayStr = new Date().toISOString().split('T')[0]

  const todays = posts
    .filter(p => p.scheduled_date === todayStr && p.status !== 'publicado')
    .sort((a, b) => (a.scheduled_time ?? '99:99').localeCompare(b.scheduled_time ?? '99:99'))

  async function downloadMedia(url: string, id: string) {
    setDownloadingId(id)
    try {
      const res = await fetch(url)
      const blob = await res.blob()
      const blobUrl = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = blobUrl
      a.download = url.split('/').pop()?.split('?')[0] || 'arquivo'
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(blobUrl)
    } catch {
      window.open(url, '_blank')
    }
    setDownloadingId(null)
  }

  return (
    <div className="bg-gradient-to-br from-ink/10 via-surface to-surface border border-ink/25 rounded-2xl p-5 md:p-6">
      <div className="flex items-center gap-2">
        <Sun size={16} className="text-ink" />
        <h2 className="text-title font-semibold">{greetingWord()}!</h2>
      </div>

      {todays.length === 0 ? (
        <p className="text-body text-muted-foreground mt-2">Nenhum post pra sair hoje. 🎉</p>
      ) : (
        <>
          <p className="text-body text-muted-foreground mt-2 mb-4">
            {todays.length} post{todays.length !== 1 ? 's' : ''} pra ir ao ar hoje, em todas as empresas — em ordem de horário:
          </p>
          <div className="space-y-2">
            {todays.map(post => {
              const media = post.media_urls?.[0] ?? post.media_url
              const video = media ? isVideoUrl(media) : false
              const accent = post.clients ? clientColor(post.clients.name) : '#6b7280'
              const platformColor = PLATFORM_COLOR[post.platform] ?? '#6b7280'
              return (
                <div key={post.id} className="flex items-center gap-3 bg-surface-2/70 rounded-xl p-3">
                  {media ? (
                    video ? (
                      <video src={videoPosterSrc(media)} className="w-12 h-12 rounded-lg object-cover shrink-0" muted playsInline preload="metadata" />
                    ) : (
                      <img src={media} alt="" className="w-12 h-12 rounded-lg object-cover shrink-0" onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none' }} />
                    )
                  ) : (
                    <div className="w-12 h-12 rounded-lg flex items-center justify-center shrink-0" style={{ background: alpha(platformColor, '22') }}>
                      <ImageIcon size={18} style={{ color: platformColor }} />
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      {post.scheduled_time && (
                        <span className="text-caption font-semibold text-ink">{post.scheduled_time.slice(0, 5)}</span>
                      )}
                      {post.clients && (
                        <span className="text-caption px-2 py-1 rounded-full" style={{ background: alpha(accent, '22'), color: accent }}>
                          {post.clients.name}
                        </span>
                      )}
                      <span className="text-caption" style={{ color: platformColor }}>
                        {PLATFORM_LABEL[post.platform] ?? post.platform}
                      </span>
                    </div>
                    <p className="text-body font-medium truncate">{post.title}</p>
                  </div>
                  {media && (
                    <button
                      onClick={() => downloadMedia(media, post.id)}
                      disabled={downloadingId === post.id}
                      title="Baixar"
                      className="shrink-0 w-8 h-8 flex items-center justify-center rounded-lg text-muted-foreground hover:text-ink hover:bg-ink/10 transition-colors disabled:opacity-50"
                    >
                      <Download size={14} />
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}

// ── KpiCard (reused) ───────────────────────────────────────────────────────────
function KpiCard({ label, value, numericValue, sub, icon: Icon, highlight, accent, goalKey, isCurrency, hide }: {
  label: string; value: string; numericValue: number; sub?: string
  icon: React.ElementType; highlight?: boolean; accent?: boolean; goalKey: string; isCurrency?: boolean; hide?: boolean
}) {
  const storageKey = `kpi_goal_${goalKey}`
  const [goal, setGoal]     = useState<number | null>(null)
  const [editing, setEditing] = useState(false)
  const [input, setInput]   = useState('')

  useEffect(() => {
    const saved = localStorage.getItem(storageKey)
    if (saved) setGoal(Number(saved))
  }, [storageKey])

  function saveGoal() {
    const val = parseFloat(input.replace(/[^\d.,]/g, '').replace(',', '.'))
    if (!isNaN(val) && val > 0) { localStorage.setItem(storageKey, String(val)); setGoal(val) }
    setEditing(false); setInput('')
  }
  function clearGoal() { localStorage.removeItem(storageKey); setGoal(null); setEditing(false) }

  const pct      = goal && goal > 0 ? Math.min((numericValue / goal) * 100, 100) : null
  const overGoal = goal ? numericValue >= goal : false
  const barColor = overGoal ? 'var(--success)' : pct && pct >= 70 ? 'var(--warning)' : 'var(--ink)'

  return (
    <div data-private="" className="relative bg-surface rounded-[20px] shadow-card p-4 md:p-5 overflow-hidden group min-w-0">
      <div className="flex items-start justify-between gap-2">
        <IconBox className={`w-9 h-9 md:w-10 md:h-10 ${highlight ? 'text-danger' : ''}`}><Icon size={17} strokeWidth={1.8} /></IconBox>
        <button onClick={() => { setEditing(true); setInput(goal ? String(goal) : '') }}
          className="opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity text-fg-4 hover:text-ink p-1 -m-1 rounded" title="Definir meta">
          <Pencil size={12} />
        </button>
      </div>
      <p className="text-caption font-medium text-muted-foreground truncate mt-3">{label}</p>
      <p className={`text-title md:text-display leading-tight font-bold tracking-tight tabular-nums mt-1 truncate ${highlight ? 'text-danger' : accent ? 'text-ink' : 'text-ink'} `}>{value}</p>
      {goal ? (
        <div className="mt-2 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className={`text-caption ${overGoal ? 'text-success' : 'text-muted-foreground'} `}>
              {overGoal ? '✓ meta atingida' : `${Math.round(pct ?? 0)}% de ${isCurrency ? formatBRL(goal) : goal}`}
            </p>
            <button onClick={clearGoal} className="text-caption text-muted-foreground hover:text-ink opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity">limpar</button>
          </div>
          <div className="h-1.5 bg-surface-3 rounded-full overflow-hidden">
            <div className="h-full rounded-full transition-all duration-500" style={{ width: `${pct}%`, backgroundColor: barColor }} />
          </div>
        </div>
      ) : sub && <p className={`text-caption text-muted-foreground mt-1 truncate `}>{sub}</p>}
      {editing && (
        <div className="absolute inset-0 bg-surface rounded-[20px] p-4 flex flex-col justify-center z-10" onClick={e => e.stopPropagation()}>
          <p className="text-caption text-muted-foreground mb-2">Meta para <strong className="text-ink">{label}</strong></p>
          <input autoFocus type="number" placeholder={isCurrency ? 'Ex: 30000' : 'Ex: 10'} value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') saveGoal(); if (e.key === 'Escape') setEditing(false) }}
            className="w-full bg-canvas border border-line rounded-[10px] px-3 py-2 text-body focus:outline-none focus:border-ink mb-2 placeholder:text-muted-foreground" />
          <div className="flex gap-2">
            <button onClick={() => setEditing(false)} className="flex-1 text-body font-medium bg-surface-3/60 hover:bg-surface-3 py-2 rounded-full">Cancelar</button>
            <button onClick={saveGoal} className="flex-1 text-body font-semibold bg-ink hover:bg-ink-hover text-on-ink py-2 rounded-full flex items-center justify-center gap-1">
              <Check size={12} /> Salvar
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

// ── Dashboard do Gustavo ───────────────────────────────────────────────────────
function GustavoDashboard() {
  const [data, setData]         = useState<DashboardData | null>(null)
  const [tasks, setTasks]       = useState<Task[]>([])
  const [alerts, setAlerts]     = useState<AlertData>({ overdue: [], upcoming: [], renewals: [] })
  const [leads, setLeads]       = useState<Lead[]>([])
  const [dismissed, setDismissed] = useState(false)
  const [alertsOpen, setAlertsOpen] = useState(false)
  const [loading, setLoading]   = useState(true)
  const [loadError, setLoadError] = useState('')
  const [hideNums, toggleHide] = useHideValues()
  const [editorialAlerts, setEditorialAlerts] = useState<{ id: string; clientName: string; daysLeft: number; valid_until: string; client_id: string }[]>([])


  const load = useCallback(() => {
    setLoading(true)
    setLoadError('')
    Promise.all([
      fetch('/api/dashboard').then(async r => {
        const body = await r.json().catch(() => null)
        if (!r.ok) throw new Error(body?.error ?? 'Erro ao carregar o resumo do dashboard')
        return body as DashboardData
      }),
      fetch('/api/tasks').then(r => r.json()).catch(() => []),
      fetch('/api/alerts').then(r => r.json()).catch(() => ({ overdue: [], upcoming: [], renewals: [] })),
      fetch('/api/leads').then(r => r.json()).catch(() => []),
      fetch('/api/editorial-lines').then(r => r.json()).catch(() => []),
    ]).then(([d, t, a, l, el]) => {
      setData(d)
      setTasks(Array.isArray(t) ? t.filter((task: Task) => task.status !== 'concluido').slice(0, 5) : [])
      setAlerts(a)
      setLeads(Array.isArray(l) ? l : [])
      if (Array.isArray(el)) {
        const today = new Date().toISOString().slice(0, 10)
        const expiring = el
          .map((line: { id: string; valid_until: string; clients?: { name: string } | null; client_id: string }) => {
            const daysLeft = Math.round(
              (new Date(line.valid_until + 'T12:00:00Z').getTime() - new Date(today + 'T12:00:00Z').getTime()) / 86400000
            )
            return { id: line.id, clientName: line.clients?.name ?? 'Cliente', daysLeft, valid_until: line.valid_until, client_id: line.client_id }
          })
          .filter((l: { daysLeft: number }) => l.daysLeft <= 30)
          .sort((a: { daysLeft: number }, b: { daysLeft: number }) => a.daysLeft - b.daysLeft)
        setEditorialAlerts(expiring)
      }
      setLoading(false)
    }).catch(err => {
      setLoadError(err instanceof Error ? err.message : 'Erro ao carregar o dashboard')
      setLoading(false)
    })
  }, [])

  useEffect(() => { load() }, [load])

  if (loading) return <div className="flex items-center justify-center h-64"><div className="w-5 h-5 border-2 border-ink border-t-transparent rounded-full animate-spin" /></div>

  if (loadError) return (
    <div className="flex flex-col items-center justify-center h-64 gap-3 text-center bg-surface border-danger/30 rounded-2xl shadow-card">
      <AlertCircle size={24} className="text-danger" strokeWidth={1.5} />
      <div>
        <p className="text-body font-medium">Não deu pra carregar o dashboard</p>
        <p className="text-caption text-muted-foreground mt-1">{loadError}</p>
      </div>
      <button onClick={load} className="text-caption text-ink hover:opacity-80 transition-opacity mt-1">Tentar de novo</button>
    </div>
  )

  if (!data) return null

  const hasChartData  = data.chartData.some(d => d.value > 0)
  const pctReceived   = data.estimatedMonth > 0 ? Math.round((data.receivedMonth / data.estimatedMonth) * 100) : 0
  const totalAlerts   = alerts.overdue.length + alerts.upcoming.length + alerts.renewals.length + editorialAlerts.length
  const activeLeads   = leads.filter(l => (l.status ?? 'aberto') === 'aberto' && l.stage !== 'perdido' && l.stage !== 'fechado')
  const hotLeads      = activeLeads.filter(l => l.funnel === 'negociacao' || l.stage === 'negociacao' || l.stage === 'proposta')
  const pipelineTotal = activeLeads.reduce((s, l) => s + (l.estimated_value ?? 0), 0)
  const hotTotal      = hotLeads.reduce((s, l) => s + (l.estimated_value ?? 0), 0)

  const alertRows: { key: string; dot: string; label: string; labelColor: string; text: string; amount?: number; href?: string }[] = [
    ...alerts.overdue.map(c => ({ key: 'o' + c.id, dot: 'bg-danger', label: 'Atrasado', labelColor: 'text-danger', text: `${c.clients?.name ?? ''} · ${c.description}`, amount: c.amount, href: '/financeiro' })),
    ...alerts.upcoming.map(c => ({ key: 'u' + c.id, dot: 'bg-warning', label: 'Vence em breve', labelColor: 'text-warning', text: `${c.clients?.name ?? ''} · ${c.description} · ${formatDate(c.due_date)}`, amount: c.amount, href: '/financeiro' })),
    ...alerts.renewals.map(r => ({ key: 'r' + r.id, dot: r.level === 'soon' ? 'bg-warning' : 'bg-danger', label: r.level === 'ended' ? 'Contrato vencido' : r.level === 'soon' ? 'Renovar' : 'Último mês', labelColor: r.level === 'soon' ? 'text-warning' : 'text-danger', text: `${r.clients?.name ?? ''} · ${r.name}` })),
    ...editorialAlerts.map(ea => ({ key: 'e' + ea.id, dot: ea.daysLeft <= 5 ? 'bg-danger' : ea.daysLeft <= 15 ? 'bg-warning' : 'bg-fg-4', label: ea.daysLeft < 0 ? 'Editorial expirado' : `Editorial em ${ea.daysLeft}d`, labelColor: ea.daysLeft <= 5 ? 'text-danger' : ea.daysLeft <= 15 ? 'text-warning' : 'text-ink', text: `${ea.clientName} · vence ${formatDate(ea.valid_until)}`, href: `/clientes/${ea.client_id}?tab=editorial` })),
  ]
  const blur = ''

  return (
    <div className="space-y-8 md:space-y-10">
      <BusinessPanel hide={hideNums} onToggleHide={toggleHide} alertCount={totalAlerts}
        kpis={{ mrr: data.mrr, activeClients: data.activeClients, mrrChurn: data.mrrChurn, pipeline: pipelineTotal, pipelineLeads: activeLeads.length, prevMrr: data.prevMrr, prevActiveClients: data.prevActiveClients, prevMrrChurn: data.prevMrrChurn }}
        onBell={() => { setDismissed(false); setAlertsOpen(o => !o) }}
        notice={totalAlerts > 0 && !dismissed ? (
          <AttentionStrip rows={alertRows} open={alertsOpen} onToggle={() => setAlertsOpen(o => !o)} onDismiss={() => { setDismissed(true); setAlertsOpen(false) }}
            summary={[
              alerts.overdue.length ? { n: alerts.overdue.length, label: alerts.overdue.length === 1 ? 'atrasado' : 'atrasados', tone: 'text-danger', amount: alerts.overdue.reduce((t, c) => t + Number(c.amount ?? 0), 0) } : null,
              alerts.upcoming.length ? { n: alerts.upcoming.length, label: alerts.upcoming.length === 1 ? 'vence em breve' : 'vencem em breve', tone: 'text-warning' } : null,
              alerts.renewals.length ? { n: alerts.renewals.length, label: alerts.renewals.length === 1 ? 'contrato' : 'contratos', tone: 'text-warning' } : null,
              editorialAlerts.length ? { n: editorialAlerts.length, label: editorialAlerts.length === 1 ? 'editorial' : 'editoriais', tone: 'text-ink' } : null,
            ].filter((x): x is { n: number; label: string; tone: string; amount?: number } => !!x)} />
        ) : null} />

      <Section title="Hoje">
        <CeoBriefingHeader statsOnly />
      </Section>

      <TodayMeetingsCard />

      <Section title="Visão geral">
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 md:gap-4">
          <KpiCard label="Receita do mês" value={formatBRL(data.receivedMonth)} numericValue={data.receivedMonth} sub={`${pctReceived}% de ${formatBRL(data.estimatedMonth)}`} icon={DollarSign} goalKey="receivedMonth" isCurrency hide={hideNums} />
          <KpiCard label="Churn de clientes" value={String(data.clientChurn)} numericValue={data.clientChurn} sub={data.clientChurn === 0 ? 'nenhum cancelamento' : `cancelamento${data.clientChurn !== 1 ? 's' : ''} este mês`} icon={Users} highlight={data.clientChurn > 0} goalKey="clientChurn" hide={hideNums} />
          <KpiCard label="Inadimplentes" value={String(data.overdueCount)} numericValue={data.overdueCount} sub="cobranças em atraso" icon={AlertCircle} highlight={data.overdueCount > 0} goalKey="overdue" hide={hideNums} />
        </div>
      </Section>

      {pipelineTotal > 0 && (
        <Section title="Receita potencial" action={{ label: 'Ver pipeline', href: '/pipeline' }}>
          <Panel priv>
            <div className="grid grid-cols-3 gap-2 md:gap-4 mb-5">
              <div><p className="text-caption text-muted-foreground">MRR atual</p><p className={`text-title md:text-display font-semibold tracking-tight tabular-nums mt-1 ${blur}`}>{formatBRL(data.mrr)}</p></div>
              <div><p className="text-caption text-muted-foreground">Quase fechando</p><p className={`text-title md:text-display font-semibold tracking-tight tabular-nums mt-1 text-warning ${blur}`}>{formatBRL(hotTotal)}</p><p className={`text-caption text-muted-foreground ${blur}`}>{hotLeads.length} lead{hotLeads.length !== 1 ? 's' : ''}</p></div>
              <div><p className="text-caption text-muted-foreground">Se tudo fechar</p><p className={`text-title md:text-display font-semibold tracking-tight tabular-nums mt-1 ${blur}`}>{formatBRL(data.mrr + pipelineTotal)}</p><p className={`text-caption text-success ${blur}`}>+{formatBRL(pipelineTotal)}</p></div>
            </div>
            <div className="space-y-3">
              {Object.entries(STAGE_META).map(([key, meta]) => {
                const sl = activeLeads.filter(l => l.stage === key)
                const sv = sl.reduce((s, l) => s + (l.estimated_value ?? 0), 0)
                if (sl.length === 0) return null
                const pct = pipelineTotal > 0 ? (sv / pipelineTotal) * 100 : 0
                return (
                  <div key={key} className="flex items-center gap-3">
                    <span className="w-[92px] md:w-[110px] shrink-0 text-caption text-muted-foreground truncate">{meta.label}</span>
                    <div className="flex-1 h-2 bg-surface-3 rounded-full overflow-hidden"><div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, backgroundColor: meta.color }} /></div>
                    <span className={`text-caption font-semibold tabular-nums w-[84px] text-right shrink-0 ${blur}`}>{formatBRL(sv)}</span>
                    <span className={`hidden sm:inline text-caption text-muted-foreground w-[52px] shrink-0 ${blur}`}>{sl.length} lead{sl.length !== 1 ? 's' : ''}</span>
                  </div>
                )
              })}
            </div>
          </Panel>
        </Section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-6">
        <Section title="Vencendo em 7 dias" action={data.upcoming.length > 0 ? { label: 'Ver todos', href: '/financeiro' } : undefined}>
          {data.upcoming.length === 0 ? (
            <Panel><p className="text-body text-muted-foreground text-center py-8">Nenhuma cobrança próxima</p></Panel>
          ) : (
            <GroupedList priv>
              {data.upcoming.map(c => (
                <div key={c.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-body font-medium truncate">{c.clients?.name ?? '—'}</p>
                    <p className="text-caption text-muted-foreground truncate">{c.description} · {formatDate(c.due_date)}</p>
                  </div>
                  <span className={`text-body font-semibold tabular-nums whitespace-nowrap ${blur}`}>{formatBRL(c.amount)}</span>
                </div>
              ))}
            </GroupedList>
          )}
        </Section>

      {tasks.length > 0 && (
        <Section title={<span>Tarefas abertas <span className="text-body font-medium text-muted-foreground ml-1">{tasks.length}</span></span>} action={{ label: 'Ver todas', href: '/tarefas' }}>
          <GroupedList>
            {tasks.map(task => {
              const today = new Date().toISOString().split('T')[0]
              const isOverdue = task.due_date && task.due_date < today
              const pColor = task.priority === 'alta' ? 'text-danger' : task.priority === 'media' ? 'text-warning' : 'text-muted-foreground'
              return (
                <Link key={task.id} href="/tarefas" className="flex items-center gap-3 px-4 py-3 hover:bg-surface-2/60">
                  <span className={`w-2 h-2 rounded-full shrink-0 ${task.status === 'em_andamento' ? 'bg-warning' : 'bg-surface-3'}`} />
                  <div className="min-w-0 flex-1">
                    <p className="text-body font-medium truncate">{task.title}</p>
                    <p className="text-caption text-muted-foreground truncate">
                      {task.clients?.name && <>{task.clients.name} · </>}
                      <span className={pColor}>{task.priority}</span>
                      {task.due_date && <> · <span className={isOverdue ? 'text-danger' : ''}>{formatDate(task.due_date)}</span></>}
                    </p>
                  </div>
                </Link>
              )
            })}
          </GroupedList>
        </Section>
      )}
      </div>
    </div>
  )
}

// ── Dashboard do Gabriel ───────────────────────────────────────────────────────
function GabrielDashboard() {
  const [posts, setPosts]       = useState<ContentPost[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [clients, setClients]   = useState<Client[]>([])
  const [loading, setLoading]   = useState(true)

  useEffect(() => {
    Promise.all([
      fetch('/api/content').then(r => r.json()).catch(() => []),
      fetch('/api/projects').then(r => r.json()).catch(() => []),
      fetch('/api/clients').then(r => r.json()).catch(() => []),
    ]).then(([p, pr, cl]) => {
      setPosts(Array.isArray(p) ? p : [])
      setProjects(Array.isArray(pr) ? pr : [])
      setClients(Array.isArray(cl) ? cl : [])
      setLoading(false)
    })
  }, [])

  if (loading) return <div className="flex items-center justify-center h-64"><div className="w-5 h-5 border-2 border-[#34d399] border-t-transparent rounded-full animate-spin" /></div>

  const today = new Date().toISOString().split('T')[0]
  const weekEnd = new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0]

  const thisWeek   = posts.filter(p => p.scheduled_date && p.scheduled_date >= today && p.scheduled_date <= weekEnd)
  const awaiting   = posts.filter(p => p.status === 'aguardando_aprovacao')
  const published  = posts.filter(p => p.status === 'publicado')
  const inApproval = projects.filter(p => p.status === 'aprovacao')

  const next14 = posts
    .filter(p => p.scheduled_date && p.scheduled_date >= today)
    .sort((a, b) => (a.scheduled_date ?? '').localeCompare(b.scheduled_date ?? ''))
    .slice(0, 10)

  return (
    <div className="space-y-8">
      <TodayPostsCard posts={posts} />

      <div className="flex items-start justify-between gap-4">
        <div className="flex-1"><CeoBriefingHeader /></div>
        <Link href="/conteudo" className="text-caption text-[#34d399] hover:opacity-80 flex items-center gap-1 transition-opacity shrink-0 mt-1">
          Central de conteúdo <ArrowUpRight size={12} />
        </Link>
      </div>

      <TodayMeetingsCard />

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Posts esta semana',     value: String(thisWeek.length),  color: '#34d399', icon: CalendarDays },
          { label: 'Aguardando aprovação',  value: String(awaiting.length),  color: '#f59e0b', icon: Bell },
          { label: 'Publicados este mês',   value: String(published.length), color: '#22c55e', icon: CheckSquare },
          { label: 'Projetos em aprovação', value: String(inApproval.length),color: 'var(--ink)', icon: Layers },
        ].map(k => (
          <div key={k.label} className="bg-surface rounded-2xl p-5 shadow-card">
            <div className="flex items-center justify-between mb-3">
              <span className="text-caption text-muted-foreground font-medium">{k.label}</span>
              <div className="w-7 h-7 rounded-lg flex items-center justify-center bg-surface-3">
                <k.icon size={13} className="text-muted-foreground" strokeWidth={1.5} />
              </div>
            </div>
            <p className="text-display font-semibold" style={{ color: k.color }}>{k.value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Aguardando aprovação */}
        <div className="bg-surface border-warning/20 rounded-2xl p-5 shadow-card">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Bell size={13} className="text-warning" />
              <h2 className="text-body font-medium">Aguardando aprovação</h2>
              {awaiting.length > 0 && <span className="text-caption bg-warning/10 text-warning px-2 py-1 rounded-full">{awaiting.length}</span>}
            </div>
            <Link href="/conteudo" className="text-caption text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1">Ver todos <ArrowUpRight size={10} /></Link>
          </div>
          {awaiting.length === 0 ? (
            <p className="text-body text-muted-foreground text-center py-8">Nenhum post aguardando</p>
          ) : (
            <div className="space-y-2">
              {awaiting.slice(0, 6).map(post => {
                const color = PLATFORM_COLOR[post.platform] ?? '#6b7280'
                return (
                  <div key={post.id} className="flex items-center gap-3 bg-surface-2/70 rounded-xl p-3 hover:border-line-strong transition-colors">
                    {post.media_url ? (
                      <img src={post.media_url} alt="" className="w-10 h-10 rounded-lg object-cover shrink-0" onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none' }} />
                    ) : (
                      <div className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0" style={{ background: alpha(color, '22') }}>
                        <ImageIcon size={16} style={{ color }} />
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="text-body font-medium truncate">{post.title}</p>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="text-caption font-medium" style={{ color }}>{PLATFORM_LABEL[post.platform] ?? post.platform}</span>
                        {post.clients && <span className="text-caption text-muted-foreground">{post.clients.name}</span>}
                      </div>
                    </div>
                    {post.scheduled_date && (
                      <span className="text-caption text-muted-foreground shrink-0">{formatDate(post.scheduled_date)}</span>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Agenda próximos 14 dias */}
        <div className="bg-surface rounded-2xl p-5 shadow-card">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <CalendarDays size={13} className="text-[#34d399]" />
              <h2 className="text-body font-medium">Próximos posts agendados</h2>
            </div>
            <Link href="/conteudo" className="text-caption text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1">Calendário <ArrowUpRight size={10} /></Link>
          </div>
          {next14.length === 0 ? (
            <p className="text-body text-muted-foreground text-center py-8">Nenhum post agendado</p>
          ) : (
            <div className="space-y-2">
              {next14.map(post => {
                const color = PLATFORM_COLOR[post.platform] ?? '#6b7280'
                return (
                  <div key={post.id} className="flex items-center gap-3 py-2 border-b border-line last:border-0">
                    <div className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: color }} />
                    <div className="flex-1 min-w-0">
                      <p className="text-caption font-medium truncate">{post.title}</p>
                      <div className="flex items-center gap-2">
                        <span className="text-caption" style={{ color }}>{PLATFORM_LABEL[post.platform] ?? post.platform}</span>
                        {post.clients && <span className="text-caption text-muted-foreground">{post.clients.name}</span>}
                      </div>
                    </div>
                    <span className="text-caption text-muted-foreground shrink-0">{post.scheduled_date ? formatDate(post.scheduled_date) : '—'}</span>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* Projetos em aprovação */}
      {inApproval.length > 0 && (
        <div className="bg-surface border-ink/20 rounded-2xl p-5 shadow-card">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2"><Layers size={13} className="text-ink" /><h2 className="text-body font-medium">Projetos aguardando aprovação</h2><span className="text-caption bg-ink/10 text-ink px-2 py-1 rounded-full">{inApproval.length}</span></div>
            <Link href="/projetos" className="text-caption text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1">Ver todos <ArrowUpRight size={10} /></Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {inApproval.map(proj => {
              const done  = proj.checklist.filter(i => i.done).length
              const total = proj.checklist.length
              return (
                <div key={proj.id} className="bg-surface-2/70 rounded-xl p-4">
                  <p className="text-body font-medium truncate mb-1">{proj.title}</p>
                  {proj.clients && <p className="text-caption text-muted-foreground mb-2">{proj.clients.name}</p>}
                  {total > 0 && <div className="h-1 bg-surface-3 rounded-full overflow-hidden"><div className="h-full bg-ink rounded-full" style={{ width: `${Math.round((done/total)*100)}%` }} /></div>}
                  {proj.deadline && <p className="text-caption text-muted-foreground mt-2">Prazo: {formatDate(proj.deadline)}</p>}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Engajamento por cliente */}
      <EngajamentoClientes posts={posts} clients={clients} />
    </div>
  )
}

// ── Engajamento por cliente (usado no GabrielDashboard) ───────────────────────
function EngajamentoClientes({ posts, clients }: { posts: ContentPost[]; clients: Client[] }) {
  const now   = new Date()
  const year  = now.getFullYear()
  const month = now.getMonth()
  const MONTH_NAMES = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro']

  // últimos 6 meses para o gráfico de barras comparativo
  const last6 = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(year, month - (5 - i), 1)
    return { year: d.getFullYear(), month: d.getMonth(), label: MONTH_NAMES[d.getMonth()].slice(0, 3) }
  })

  function calcClient(clientId: string, y: number, m: number) {
    const filtered = posts.filter(p => {
      if (p.client_id !== clientId || p.status !== 'publicado') return false
      const d = p.published_at ? p.published_at.split('T')[0] : p.scheduled_date
      if (!d) return false
      const [py, pm] = d.split('-').map(Number)
      return py === y && pm - 1 === m
    })
    const curtidas    = filtered.reduce((s, p) => s + (p.result?.curtidas    ?? 0), 0)
    const comentarios = filtered.reduce((s, p) => s + (p.result?.comentarios ?? 0), 0)
    const salvamentos = filtered.reduce((s, p) => s + (p.result?.salvamentos ?? 0), 0)
    const alcance     = filtered.reduce((s, p) => s + (p.result?.alcance     ?? 0), 0)
    const rate        = alcance > 0 ? parseFloat(((curtidas + comentarios + salvamentos) / alcance * 100).toFixed(2)) : 0
    return { total: filtered.length, curtidas, comentarios, salvamentos, alcance, rate }
  }

  const activeClients = clients.filter(c => c.status === 'ativo' || c.status === 'trial')
  const clientMetrics = activeClients.map(c => ({
    ...c,
    cur: calcClient(c.id, year, month),
  })).filter(c => c.cur.total > 0 || posts.some(p => p.client_id === c.id && p.status === 'publicado'))
    .sort((a, b) => b.cur.rate - a.cur.rate)

  const maxRate = Math.max(...clientMetrics.map(c => c.cur.rate), 0.01)

  // gráfico comparativo: taxa média de engajamento de todos os clientes por mês
  const chartData = last6.map(m => {
    const rates = activeClients
      .map(c => calcClient(c.id, m.year, m.month).rate)
      .filter(r => r > 0)
    const avg = rates.length > 0 ? parseFloat((rates.reduce((s, r) => s + r, 0) / rates.length).toFixed(2)) : 0
    return { name: m.label, taxa: avg }
  })

  const hasAnyData = clientMetrics.length > 0

  return (
    <div className="bg-surface border-[#34d399]/20 rounded-2xl p-5 shadow-card">
      <div className="flex items-center justify-between mb-5">
        <div className="flex items-center gap-2">
          <TrendingUp size={13} className="text-[#34d399]" />
          <h2 className="text-body font-medium">Engajamento por cliente — {MONTH_NAMES[month]}</h2>
        </div>
        <Link href="/conteudo" className="text-caption text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1">
          Ver métricas <ArrowUpRight size={10} />
        </Link>
      </div>

      {!hasAnyData ? (
        <p className="text-body text-muted-foreground text-center py-8">
          Publique posts com resultados para ver o engajamento aqui
        </p>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Cards por cliente */}
          <div className="space-y-3">
            {clientMetrics.map((c, idx) => {
              const barPct = maxRate > 0 ? (c.cur.rate / maxRate) * 100 : 0
              const medal  = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : null
              return (
                <div key={c.id} className="bg-surface-2/70 rounded-xl p-4 hover:border-line-strong transition-colors">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {medal && <span className="text-body shrink-0">{medal}</span>}
                      <p className="text-body font-medium truncate">{c.name}</p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0 ml-3">
                      <span className="text-caption text-muted-foreground">{c.cur.total} post{c.cur.total !== 1 ? 's' : ''}</span>
                      <span className="text-title font-bold text-[#34d399]">
                        {c.cur.rate > 0 ? c.cur.rate.toFixed(2) + '%' : '—'}
                      </span>
                    </div>
                  </div>
                  {/* mini barra */}
                  <div className="h-1.5 bg-surface-3 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${barPct}%`,
                        background: idx === 0 ? '#34d399' : idx === 1 ? '#60a5fa' : 'var(--ink)',
                      }}
                    />
                  </div>
                  {c.cur.alcance > 0 && (
                    <div className="flex items-center gap-3 mt-2 text-caption text-muted-foreground">
                      <span>♥ {c.cur.curtidas.toLocaleString('pt-BR')}</span>
                      <span>👁 {c.cur.alcance.toLocaleString('pt-BR')}</span>
                      {c.cur.comentarios > 0 && <span>💬 {c.cur.comentarios.toLocaleString('pt-BR')}</span>}
                    </div>
                  )}
                </div>
              )
            })}
          </div>

          {/* Gráfico tendência média */}
          <div>
            <p className="text-caption text-muted-foreground mb-3 font-medium">Tendência — taxa média todos clientes</p>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={chartData} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1f1f1f" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#555' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#555' }} axisLine={false} tickLine={false} tickFormatter={v => v + '%'} />
                <Tooltip
                  contentStyle={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 8, fontSize: 12 }}
                  formatter={(v: unknown) => [Number(v).toFixed(2) + '%', 'Engajamento médio']}
                  labelStyle={{ color: '#888' }}
                />
                <Bar dataKey="taxa" fill="#34d399" fillOpacity={0.8} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  )
}

// ── Dashboard do Thomas ────────────────────────────────────────────────────────
function ThomasDashboard() {
  const [projects, setProjects] = useState<Project[]>([])
  const [clients, setClients]   = useState<Client[]>([])
  const [tasks, setTasks]       = useState<Task[]>([])
  const [loading, setLoading]   = useState(true)

  useEffect(() => {
    Promise.all([
      fetch('/api/projects').then(r => r.json()).catch(() => []),
      fetch('/api/clients').then(r => r.json()).catch(() => []),
      fetch('/api/tasks').then(r => r.json()).catch(() => []),
    ]).then(([pr, cl, t]) => {
      setProjects(Array.isArray(pr) ? pr : [])
      setClients(Array.isArray(cl) ? cl : [])
      setTasks(Array.isArray(t) ? t.filter((task: Task) => task.status !== 'concluido') : [])
      setLoading(false)
    })
  }, [])

  if (loading) return <div className="flex items-center justify-center h-64"><div className="w-5 h-5 border-2 border-info border-t-transparent rounded-full animate-spin" /></div>

  const today   = new Date().toISOString().split('T')[0]
  const weekEnd = new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0]

  const active   = projects.filter(p => p.status !== 'arquivo')
  const overdue  = active.filter(p => p.deadline && p.deadline < today && p.status !== 'concluido')
  const thisWeek = active.filter(p => p.deadline && p.deadline >= today && p.deadline <= weekEnd && p.status !== 'concluido')

  const clientStatus = {
    ativo:    clients.filter(c => c.status === 'ativo').length,
    trial:    clients.filter(c => c.status === 'trial').length,
    pausado:  clients.filter(c => c.status === 'pausado').length,
    inativo:  clients.filter(c => c.status === 'inativo').length,
  }

  return (
    <div className="space-y-8">
      <CeoBriefingHeader />

      <TodayMeetingsCard />

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Projetos atrasados',    value: String(overdue.length),          color: overdue.length > 0 ? '#ef4444' : '#22c55e' },
          { label: 'Vencendo esta semana',  value: String(thisWeek.length),         color: thisWeek.length > 0 ? '#f59e0b' : '#22c55e' },
          { label: 'Clientes ativos',       value: String(clientStatus.ativo),      color: '#60a5fa' },
          { label: 'Tarefas abertas',       value: String(tasks.length),            color: 'var(--ink)' },
        ].map(k => (
          <div key={k.label} className="bg-surface rounded-2xl p-5 shadow-card">
            <p className="text-caption text-muted-foreground mb-3 font-medium">{k.label}</p>
            <p className="text-display font-semibold" style={{ color: k.color }}>{k.value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Projetos atrasados */}
        <div className={`bg-surface border rounded-xl p-5 ${overdue.length > 0 ? 'border-danger/20' : 'border-line'}`}>
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <AlertTriangle size={13} className={overdue.length > 0 ? 'text-danger' : 'text-muted-foreground'} />
              <h2 className="text-body font-medium">Projetos atrasados</h2>
              {overdue.length > 0 && <span className="text-caption bg-danger/10 text-danger px-2 py-1 rounded-full">{overdue.length}</span>}
            </div>
            <Link href="/projetos" className="text-caption text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1">Ver todos <ArrowUpRight size={10} /></Link>
          </div>
          {overdue.length === 0 ? (
            <p className="text-body text-muted-foreground text-center py-8">Nenhum projeto atrasado 🎉</p>
          ) : (
            <div className="space-y-2">
              {overdue.map(proj => {
                const days = Math.abs(Math.ceil((new Date(proj.deadline!).getTime() - Date.now()) / 86400000))
                return (
                  <div key={proj.id} className="flex items-center gap-3 bg-surface-2/70 rounded-xl px-4 py-3">
                    <div className="w-1.5 h-1.5 rounded-full bg-danger shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-body font-medium truncate">{proj.title}</p>
                      {proj.clients && <p className="text-caption text-muted-foreground">{proj.clients.name}</p>}
                    </div>
                    <span className="text-caption text-danger shrink-0">{days}d atraso</span>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Vencendo esta semana */}
        <div className={`bg-surface border rounded-xl p-5 ${thisWeek.length > 0 ? 'border-warning/20' : 'border-line'}`}>
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Clock size={13} className={thisWeek.length > 0 ? 'text-warning' : 'text-muted-foreground'} />
              <h2 className="text-body font-medium">Prazos esta semana</h2>
              {thisWeek.length > 0 && <span className="text-caption bg-warning/10 text-warning px-2 py-1 rounded-full">{thisWeek.length}</span>}
            </div>
          </div>
          {thisWeek.length === 0 ? (
            <p className="text-body text-muted-foreground text-center py-8">Nenhum prazo esta semana</p>
          ) : (
            <div className="space-y-2">
              {thisWeek.sort((a, b) => (a.deadline ?? '').localeCompare(b.deadline ?? '')).map(proj => {
                const daysLeft = Math.ceil((new Date(proj.deadline!).getTime() - Date.now()) / 86400000)
                return (
                  <div key={proj.id} className="flex items-center gap-3 bg-surface-2/70 rounded-xl px-4 py-3">
                    <div className="w-1.5 h-1.5 rounded-full bg-warning shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-body font-medium truncate">{proj.title}</p>
                      {proj.clients && <p className="text-caption text-muted-foreground">{proj.clients.name}</p>}
                    </div>
                    <span className="text-caption text-warning shrink-0">
                      {daysLeft === 0 ? 'hoje' : `${daysLeft}d`}
                    </span>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* Status de clientes */}
      <div className="bg-surface rounded-2xl p-5 shadow-card">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2"><Users size={13} className="text-info" /><h2 className="text-body font-medium">Carteira de clientes</h2></div>
          <Link href="/clientes" className="text-caption text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1">Ver todos <ArrowUpRight size={10} /></Link>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: 'Ativos',   value: clientStatus.ativo,   color: '#22c55e' },
            { label: 'Trial',    value: clientStatus.trial,   color: '#f59e0b' },
            { label: 'Pausados', value: clientStatus.pausado, color: '#6b7280' },
            { label: 'Inativos', value: clientStatus.inativo, color: '#ef4444' },
          ].map(s => (
            <div key={s.label} className="bg-surface-2/70 rounded-xl p-3 text-center">
              <p className="text-display font-bold" style={{ color: s.color }}>{s.value}</p>
              <p className="text-caption text-muted-foreground mt-1">{s.label}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Tarefas */}
      {tasks.length > 0 && (
        <div className="bg-surface rounded-2xl p-5 shadow-card">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2"><CheckSquare size={14} className="text-ink" /><h2 className="text-body font-medium">Tarefas abertas</h2><span className="text-caption bg-ink/10 text-ink px-2 py-1 rounded-full">{tasks.length}</span></div>
            <Link href="/tarefas" className="text-caption text-ink hover:text-ink transition-colors flex items-center gap-1">Ver todas <ArrowUpRight size={10} /></Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
            {tasks.slice(0, 6).map(task => {
              const isOverdue = task.due_date && task.due_date < today
              const pColor = task.priority === 'alta' ? 'bg-danger/10 text-danger' : task.priority === 'media' ? 'bg-warning/10 text-warning' : 'bg-surface-3 text-muted-foreground'
              return (
                <div key={task.id} className="flex items-start gap-3 bg-surface-2/70 rounded-xl px-4 py-3">
                  <div className={`w-1.5 h-1.5 rounded-full mt-2 shrink-0 ${task.status === 'em_andamento' ? 'bg-warning' : 'bg-surface-3'}`} />
                  <div className="min-w-0 flex-1">
                    <p className="text-caption font-medium truncate">{task.title}</p>
                    <div className="flex items-center gap-2 mt-1">
                      {task.clients && <span className="text-caption text-ink">{task.clients.name}</span>}
                      <span className={`text-caption px-2 py-1 rounded-full ${pColor}`}>{task.priority}</span>
                      {task.due_date && <span className={`text-caption ${isOverdue ? 'text-danger' : 'text-muted-foreground'}`}>{formatDate(task.due_date)}</span>}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

// ── Dashboard da Julia ─────────────────────────────────────────────────────────
function JuliaDashboard() {
  const [posts, setPosts]   = useState<ContentPost[]>([])
  const [tasks, setTasks]   = useState<Task[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      fetch('/api/content').then(r => r.json()).catch(() => []),
      fetch('/api/tasks').then(r => r.json()).catch(() => []),
    ]).then(([p, t]) => {
      setPosts(Array.isArray(p) ? p : [])
      setTasks(Array.isArray(t) ? t.filter((task: Task) =>
        task.status !== 'concluido' &&
        task.assignees?.some(a => ['Julia', 'Gabriel'].includes(a.name))
      ) : [])
      setLoading(false)
    })
  }, [])

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <div className="w-5 h-5 border-2 border-[#f472b6] border-t-transparent rounded-full animate-spin" />
    </div>
  )

  const today   = new Date().toISOString().split('T')[0]
  const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString().split('T')[0]
  const weekEnd = new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0]

  const agendados    = posts.filter(p => p.status === 'agendado' && p.scheduled_date && p.scheduled_date >= today)
  const publicados   = posts.filter(p => p.status === 'publicado' && p.published_at && p.published_at >= weekAgo)
  const rascunhos    = posts.filter(p => p.status === 'rascunho')
  const proximosPosts = agendados
    .sort((a, b) => (a.scheduled_date ?? '').localeCompare(b.scheduled_date ?? ''))
    .slice(0, 6)
  const overdueTask  = tasks.filter(t => t.due_date && t.due_date < today)

  const kpis = [
    { label: 'Posts agendados',   value: agendados.length,  color: 'var(--ink)' },
    { label: 'Publicados (7d)',   value: publicados.length, color: '#34d399' },
    { label: 'Rascunhos',         value: rascunhos.length,  color: '#f59e0b' },
    { label: 'Tarefas abertas',   value: tasks.length,      color: '#f472b6' },
  ]

  return (
    <div className="space-y-8">
      <TodayPostsCard posts={posts} />

      <CeoBriefingHeader />

      <TodayMeetingsCard />

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map(k => (
          <div key={k.label} className="bg-surface rounded-2xl p-5 shadow-card">
            <p className="text-caption text-muted-foreground mb-3 font-medium">{k.label}</p>
            <p className="text-display font-semibold" style={{ color: k.color }}>{k.value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Próximos posts agendados */}
        <div className="bg-surface border-ink/20 rounded-2xl p-5 shadow-card">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <CalendarDays size={13} className="text-ink" />
              <h2 className="text-body font-medium">Próximos posts</h2>
              {agendados.length > 0 && (
                <span className="text-caption bg-ink/10 text-ink px-2 py-1 rounded-full">{agendados.length}</span>
              )}
            </div>
            <Link href="/conteudo" className="text-caption text-ink hover:text-ink transition-colors flex items-center gap-1">
              Ver calendário <ArrowUpRight size={10} />
            </Link>
          </div>
          {proximosPosts.length === 0 ? (
            <p className="text-body text-muted-foreground text-center py-8">Nenhum post agendado</p>
          ) : (
            <div className="space-y-2">
              {proximosPosts.map(post => {
                const daysLeft = post.scheduled_date
                  ? Math.ceil((new Date(post.scheduled_date).getTime() - Date.now()) / 86400000)
                  : null
                const platformColor = PLATFORM_COLOR[post.platform] ?? '#6b7280'
                return (
                  <div key={post.id} className="flex items-center gap-3 bg-surface-2/70 rounded-xl px-4 py-3">
                    <div className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: platformColor }} />
                    <div className="flex-1 min-w-0">
                      <p className="text-caption font-medium truncate">{post.title}</p>
                      <div className="flex items-center gap-2 mt-1">
                        {post.clients && <span className="text-caption text-muted-foreground">{post.clients.name}</span>}
                        <span className="text-caption" style={{ color: platformColor }}>
                          {PLATFORM_LABEL[post.platform] ?? post.platform}
                        </span>
                      </div>
                    </div>
                    {daysLeft !== null && (
                      <span className={`text-caption shrink-0 ${daysLeft === 0 ? 'text-warning font-medium' : daysLeft <= 2 ? 'text-warning' : 'text-muted-foreground'}`}>
                        {daysLeft === 0 ? 'hoje' : `${daysLeft}d`}
                      </span>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Tarefas abertas de Julia + Gabriel */}
        <div className={`bg-surface border rounded-xl p-5 ${overdueTask.length > 0 ? 'border-danger/20' : 'border-line'}`}>
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <CheckSquare size={13} className={overdueTask.length > 0 ? 'text-danger' : 'text-[#f472b6]'} />
              <h2 className="text-body font-medium">Suas tarefas</h2>
              {tasks.length > 0 && (
                <span className={`text-caption px-2 py-1 rounded-full ${overdueTask.length > 0 ? 'bg-danger/10 text-danger' : 'bg-[#f472b6]/10 text-[#f472b6]'}`}>
                  {tasks.length}
                </span>
              )}
            </div>
            <Link href="/tarefas" className="text-caption text-ink hover:text-ink transition-colors flex items-center gap-1">
              Ver todas <ArrowUpRight size={10} />
            </Link>
          </div>
          {tasks.length === 0 ? (
            <p className="text-body text-muted-foreground text-center py-8">Nenhuma tarefa aberta 🎉</p>
          ) : (
            <div className="space-y-2">
              {tasks.slice(0, 6).map(task => {
                const isOverdue = task.due_date && task.due_date < today
                const isUrgent  = !isOverdue && task.due_date && task.due_date <= weekEnd
                const memberColor = task.assignees?.[0]?.color ?? '#6b7280'
                return (
                  <div key={task.id} className="flex items-center gap-3 bg-surface-2/70 rounded-xl px-4 py-3">
                    <div
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: isOverdue ? '#ef4444' : isUrgent ? '#f59e0b' : '#3a3a3a' }}
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-caption font-medium truncate">{task.title}</p>
                      <div className="flex items-center gap-2 mt-1">
                        {task.assignees && task.assignees.length > 0 && (
                          <span className="text-caption" style={{ color: memberColor }}>{task.assignees.map(a => a.name).join(', ')}</span>
                        )}
                        {task.due_date && (
                          <span className={`text-caption ${isOverdue ? 'text-danger' : 'text-muted-foreground'}`}>
                            {isOverdue ? `${Math.abs(Math.ceil((new Date(task.due_date).getTime() - Date.now()) / 86400000))}d atrasada` : formatDate(task.due_date)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ── Dashboard da Mariana (assistente executiva) ───────────────────────────────
// Sem nenhum dado financeiro/interno — só o que ela precisa pra organizar
// a agenda: reuniões e tarefas do time.
function MarianaDashboard() {
  const [tasks, setTasks]     = useState<Task[]>([])
  const [meetings, setMeetings] = useState<Meeting[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    Promise.all([
      fetch('/api/tasks').then(r => r.json()).catch(() => []),
      fetch('/api/meetings').then(r => r.json()).catch(() => []),
    ]).then(([t, m]) => {
      setTasks(Array.isArray(t) ? t.filter((task: Task) => task.status !== 'concluido') : [])
      setMeetings(Array.isArray(m) ? m : [])
      setLoading(false)
    })
  }, [])

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <div className="w-5 h-5 border-2 border-[#22d3ee] border-t-transparent rounded-full animate-spin" />
    </div>
  )

  const today   = new Date().toISOString().split('T')[0]
  const weekEnd = new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0]

  const reunioesHoje   = meetings.filter(m => m.meeting_date === today && m.status === 'agendada')
  const reunioesSemana = meetings.filter(m => m.meeting_date >= today && m.meeting_date <= weekEnd && m.status === 'agendada')
  const tarefasAtrasadas = tasks.filter(t => t.due_date && t.due_date < today)

  const proximasReunioes = reunioesSemana
    .sort((a, b) => a.meeting_date === b.meeting_date ? (a.start_time ?? '').localeCompare(b.start_time ?? '') : a.meeting_date.localeCompare(b.meeting_date))
    .slice(0, 6)

  const tarefasOrdenadas = [...tasks]
    .sort((a, b) => (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999'))
    .slice(0, 6)

  const kpis = [
    { label: 'Reuniões hoje',      value: reunioesHoje.length,     color: '#22d3ee' },
    { label: 'Reuniões esta semana', value: reunioesSemana.length, color: '#60a5fa' },
    { label: 'Tarefas abertas',    value: tasks.length,            color: 'var(--ink)' },
    { label: 'Tarefas atrasadas',  value: tarefasAtrasadas.length, color: tarefasAtrasadas.length > 0 ? '#ef4444' : '#22c55e' },
  ]

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-display md:text-display leading-tight font-bold tracking-tight">
          {new Date().getHours() < 12 ? 'Bom dia' : new Date().getHours() < 18 ? 'Boa tarde' : 'Boa noite'}, Mariana 👋
        </h1>
        <p className="text-body text-muted-foreground mt-1">
          {new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}
        </p>
      </div>

      <TodayMeetingsCard />

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map(k => (
          <div key={k.label} className="bg-surface rounded-2xl p-5 shadow-card">
            <p className="text-caption text-muted-foreground mb-3 font-medium">{k.label}</p>
            <p className="text-display font-semibold" style={{ color: k.color }}>{k.value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Próximas reuniões */}
        <div className="bg-surface border-[#22d3ee]/20 rounded-2xl p-5 shadow-card">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <CalendarDays size={13} className="text-[#22d3ee]" />
              <h2 className="text-body font-medium">Próximas reuniões</h2>
              {reunioesSemana.length > 0 && (
                <span className="text-caption bg-[#22d3ee]/10 text-[#22d3ee] px-2 py-1 rounded-full">{reunioesSemana.length}</span>
              )}
            </div>
            <Link href="/reunioes" className="text-caption text-[#22d3ee] hover:opacity-80 transition-opacity flex items-center gap-1">
              Ver todas <ArrowUpRight size={10} />
            </Link>
          </div>
          {proximasReunioes.length === 0 ? (
            <p className="text-body text-muted-foreground text-center py-8">Nenhuma reunião nos próximos 7 dias</p>
          ) : (
            <div className="space-y-2">
              {proximasReunioes.map(meeting => {
                const isToday = meeting.meeting_date === today
                return (
                  <div key={meeting.id} className="flex items-center gap-3 bg-surface-2/70 rounded-xl px-4 py-3">
                    <div className={`w-1.5 h-1.5 rounded-full shrink-0 ${isToday ? 'bg-[#22d3ee]' : 'bg-surface-3'}`} />
                    <div className="flex-1 min-w-0">
                      <p className="text-caption font-medium truncate">{meeting.title}</p>
                      <div className="flex items-center gap-2 mt-1">
                        {meeting.clients && <span className="text-caption text-muted-foreground">{meeting.clients.name}</span>}
                        {meeting.start_time && <span className="text-caption text-muted-foreground">{meeting.start_time.slice(0, 5)}</span>}
                      </div>
                    </div>
                    <span className={`text-caption shrink-0 ${isToday ? 'text-[#22d3ee] font-medium' : 'text-muted-foreground'}`}>
                      {isToday ? 'hoje' : formatDate(meeting.meeting_date)}
                    </span>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Tarefas abertas */}
        <div className={`bg-surface border rounded-xl p-5 ${tarefasAtrasadas.length > 0 ? 'border-danger/20' : 'border-line'}`}>
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <CheckSquare size={13} className={tarefasAtrasadas.length > 0 ? 'text-danger' : 'text-ink'} />
              <h2 className="text-body font-medium">Tarefas abertas</h2>
              {tasks.length > 0 && (
                <span className={`text-caption px-2 py-1 rounded-full ${tarefasAtrasadas.length > 0 ? 'bg-danger/10 text-danger' : 'bg-ink/10 text-ink'}`}>
                  {tasks.length}
                </span>
              )}
            </div>
            <Link href="/tarefas" className="text-caption text-ink hover:text-ink transition-colors flex items-center gap-1">
              Ver todas <ArrowUpRight size={10} />
            </Link>
          </div>
          {tarefasOrdenadas.length === 0 ? (
            <p className="text-body text-muted-foreground text-center py-8">Nenhuma tarefa aberta 🎉</p>
          ) : (
            <div className="space-y-2">
              {tarefasOrdenadas.map(task => {
                const isOverdue = task.due_date && task.due_date < today
                return (
                  <div key={task.id} className="flex items-center gap-3 bg-surface-2/70 rounded-xl px-4 py-3">
                    <div className={`w-1.5 h-1.5 rounded-full shrink-0 ${isOverdue ? 'bg-danger' : 'bg-surface-3'}`} />
                    <div className="flex-1 min-w-0">
                      <p className="text-caption font-medium truncate">{task.title}</p>
                      <div className="flex items-center gap-2 mt-1">
                        {task.assignees && task.assignees.length > 0 && (
                          <span className="text-caption text-muted-foreground">{task.assignees.map(a => a.name).join(', ')}</span>
                        )}
                        {task.clients && <span className="text-caption text-muted-foreground">{task.clients.name}</span>}
                      </div>
                    </div>
                    {task.due_date && (
                      <span className={`text-caption shrink-0 ${isOverdue ? 'text-danger' : 'text-muted-foreground'}`}>
                        {formatDate(task.due_date)}
                      </span>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ── Página principal — detecta role e renderiza o dashboard certo ───────────────
export default function DashboardPage() {
  const [role, setRole]     = useState<Role | null>(null)

  useEffect(() => {
    const supabase = createClient()
    supabase.auth.getUser().then(({ data: { user } }) => {
      setRole(effectiveRole(getRole(user?.user_metadata, user?.app_metadata)))
    })
  }, [])

  if (role === null) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-5 h-5 border-2 border-ink border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  if (role === 'gabriel') return <GabrielDashboard />
  if (role === 'thomas')  return <ThomasDashboard />
  if (role === 'julia')   return <JuliaDashboard />
  if (role === 'mariana') return <MarianaDashboard />
  return <GustavoDashboard />
}

// ── Faixa fina de "Atenção" no topo: uma linha com o resumo, abre a lista ao clicar ──
type AlertRow = { key: string; dot: string; label: string; labelColor: string; text: string; amount?: number; href?: string }
function AttentionStrip({ rows, summary, open, onToggle, onDismiss }: {
  rows: AlertRow[]; summary: { n: number; label: string; tone: string; amount?: number }[]; open: boolean; onToggle: () => void; onDismiss: () => void
}) {
  return (
    <div className="rounded-2xl bg-surface shadow-card overflow-hidden">
      <div className="flex items-center gap-2 pl-4 pr-2 h-11">
        <button onClick={onToggle} aria-expanded={open} className="flex-1 min-w-0 flex items-center gap-3 text-left h-full">
          <Bell size={15} strokeWidth={1.8} className="text-warning shrink-0" />
          <span className="min-w-0 flex-1 truncate text-body">
            {summary.map((s, i) => (
              <span key={s.label}>
                {i > 0 && <span className="text-fg-4 mx-2">·</span>}
                <span className={`font-semibold ${s.tone}`}>{s.n} {s.label}</span>
                {s.amount !== undefined && s.amount > 0 && <span className="text-muted-foreground"> {formatBRL(s.amount)}</span>}
              </span>
            ))}
          </span>
          <span className="text-caption font-medium text-fg-3 shrink-0 inline-flex items-center gap-1">
            <span className="hidden sm:inline">{open ? 'Fechar' : 'Ver'}</span>
            <ChevronDown size={15} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
          </span>
        </button>
        <button onClick={onDismiss} aria-label="Dispensar avisos" title="Dispensar" className="w-8 h-8 rounded-full flex items-center justify-center text-fg-4 hover:text-ink hover:bg-surface-2 shrink-0">
          <X size={14} />
        </button>
      </div>
      {open && (
        <div className="border-t border-border max-h-[320px] overflow-y-auto divide-y divide-border">
          {rows.map(r => {
            const inner = (
              <>
                <span className={`w-2 h-2 rounded-full shrink-0 ${r.dot}`} />
                <span className={`text-caption font-semibold shrink-0 ${r.labelColor}`}>{r.label}</span>
                <span className="text-caption text-muted-foreground truncate min-w-0 flex-1">{r.text}</span>
                {r.amount !== undefined && <span className={`text-body font-semibold tabular-nums shrink-0 ${r.labelColor === 'text-danger' ? 'text-danger' : 'text-ink'}`}>{formatBRL(r.amount)}</span>}
              </>
            )
            return r.href
              ? <Link key={r.key} href={r.href} className="flex items-center gap-3 px-4 py-3 hover:bg-surface-2/60">{inner}</Link>
              : <div key={r.key} className="flex items-center gap-3 px-4 py-3">{inner}</div>
          })}
        </div>
      )}
    </div>
  )
}
