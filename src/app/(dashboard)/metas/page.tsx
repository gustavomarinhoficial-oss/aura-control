'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Plus, Lock, Users, Eye, Trophy, Target, Layers, Tag, RefreshCw, BarChart3, CheckCircle2, Image as ImageIcon, Heart,
  DollarSign, CalendarDays, ArrowLeft, Check, AlertTriangle, X, Trash2, Pencil, TrendingUp, Info,
} from 'lucide-react'
import { PillSelect } from '@/components/ui/PillSelect'
import { btnPrimary } from '@/components/ui/kit'
import { Trophy3D } from '@/components/ui/Trophy3D'
import { useRole } from '@/lib/hooks/useRole'
import { isFinanceRestricted } from '@/lib/roles'
import { METRICS, FDMC_METRICS, metricOf, progressOf, type GoalScope, type MetricDef } from '@/lib/goals/metrics'
import { maskMoney } from '@/lib/utils/format'

interface Goal {
  id: string; period: string; metric: string; scope: GoalScope; title: string | null; description: string | null
  target_value: number; current_value: number; unit: string | null; deadline: string | null
  responsible_ids: string[] | null; achieved_at: string | null
}
interface Member { id: string; name: string; initials: string; color: string; avatar_url?: string | null }

const ICONS: Record<MetricDef['icon'], typeof Layers> = {
  layers: Layers, tag: Tag, users: Users, refresh: RefreshCw, bar: BarChart3, check: CheckCircle2, image: ImageIcon, heart: Heart, target: Target, money: DollarSign,
}
const ICON_TINT: Record<MetricDef['icon'], string> = {
  layers: '#22c55e', tag: '#a78bfa', users: '#60a5fa', refresh: '#f59e0b', bar: '#a78bfa', check: '#a78bfa', image: '#f472b6', heart: '#f59e0b', target: '#94a3b8', money: '#22c55e',
}

// No FDMC as métricas automáticas olham o board e o financeiro do FDMC
const FDMC_SUB: Record<string, string> = {
  faturamento: 'Receitas lançadas no financeiro do FDMC',
  margem_lucro: 'Lucro sobre as receitas do FDMC no mês',
  tarefas_concluidas: 'Tarefas do FDMC no mês que foram concluídas',
}
const defFor = (key: string, fdmc: boolean): MetricDef => { const d = metricOf(key); return fdmc && FDMC_SUB[d.key] ? { ...d, sub: FDMC_SUB[d.key] } : d }

const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
const monthLabel = (k: string) => {
  const [y, m] = k.split('-').map(Number)
  const s = new Date(y, m - 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }).replace(' de ', '/')
  return s.charAt(0).toUpperCase() + s.slice(1)
}
const endOfMonth = (k: string) => { const [y, m] = k.split('-').map(Number); return new Date(y, m, 0).toISOString().slice(0, 10) }
const fmtDate = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('pt-BR')

function fmtValue(v: number, def: MetricDef, unit?: string | null) {
  if (def.unit === 'R$') return maskMoney(`R$ ${Math.round(v).toLocaleString('pt-BR')}`)
  if (def.unit === '%') return `${v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`
  return `${v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}${unit ? ` ${unit}` : ''}`
}

// ── Fogos ao bater meta ─────────────────────────────────────────────────────
function Celebration({ title, onDone }: { title: string; onDone: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')!
    canvas.width = window.innerWidth
    canvas.height = window.innerHeight
    const COLORS = ['#ffffff', '#22c55e', '#f59e0b', '#a78bfa', '#f472b6', '#60a5fa', '#fbbf24']
    // três explosões de fogos em pontos diferentes
    const parts: { x: number; y: number; vx: number; vy: number; color: string; life: number }[] = []
    const burst = (cx: number, cy: number) => {
      for (let i = 0; i < 90; i++) {
        const a = Math.random() * Math.PI * 2, sp = 2 + Math.random() * 6
        parts.push({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, color: COLORS[i % COLORS.length], life: 1 })
      }
    }
    burst(canvas.width * 0.3, canvas.height * 0.35)
    const t1 = setTimeout(() => burst(canvas.width * 0.7, canvas.height * 0.3), 350)
    const t2 = setTimeout(() => burst(canvas.width * 0.5, canvas.height * 0.22), 700)
    let raf = 0
    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      for (const p of parts) {
        p.x += p.vx; p.y += p.vy; p.vy += 0.07; p.vx *= 0.985; p.life -= 0.009
        if (p.life <= 0) continue
        ctx.globalAlpha = p.life; ctx.fillStyle = p.color
        ctx.beginPath(); ctx.arc(p.x, p.y, 2.6, 0, Math.PI * 2); ctx.fill()
      }
      raf = requestAnimationFrame(draw)
    }
    draw()
    const end = setTimeout(onDone, 3800)
    return () => { cancelAnimationFrame(raf); clearTimeout(t1); clearTimeout(t2); clearTimeout(end) }
  }, [onDone])
  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center" onClick={onDone}>
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none" />
      <div className="relative text-center animate-in zoom-in-50 fade-in duration-500">
        <div className="mx-auto w-20 h-20 rounded-full bg-warning/15 flex items-center justify-center mb-3 shadow-[0_0_60px_rgba(245,158,11,0.45)]">
          <Trophy size={40} className="text-warning" />
        </div>
        <div className="bg-surface border border-success/40 rounded-[22px] px-8 py-5 shadow-float">
          <p className="text-[12px] font-semibold text-success uppercase tracking-wider">Meta batida!</p>
          <p className="text-[18px] font-extrabold mt-1">{title}</p>
          <p className="text-[12px] text-muted-foreground mt-1">Bora comemorar 🎉</p>
        </div>
      </div>
    </div>
  )
}

function Avatars({ ids, members }: { ids: string[]; members: Member[] }) {
  const list = ids.map(id => members.find(m => m.id === id)).filter(Boolean) as Member[]
  if (!list.length) return <span className="text-[11px] text-fg-4">—</span>
  return (
    <div className="flex -space-x-2">
      {list.slice(0, 4).map(m => m.avatar_url
        // eslint-disable-next-line @next/next/no-img-element
        ? <img key={m.id} src={m.avatar_url} alt={m.name} title={m.name} className="w-7 h-7 rounded-full object-cover ring-2 ring-surface" />
        : <span key={m.id} title={m.name} className="w-7 h-7 rounded-full ring-2 ring-surface flex items-center justify-center text-[10px] font-bold text-white" style={{ background: m.color }}>{m.initials}</span>)}
      {list.length > 4 && <span className="w-7 h-7 rounded-full ring-2 ring-surface bg-surface-3 flex items-center justify-center text-[10px] font-bold">+{list.length - 4}</span>}
    </div>
  )
}

export default function MetasPage() {
  return <MetasView />
}

// Também usada no perfil FDMC (/fdmc/metas): só metas do FDMC, sem a divisão interna/externa
export function MetasView({ workspace = 'owl' }: { workspace?: 'owl' | 'fdmc' }) {
  const fdmc = workspace === 'fdmc'
  const ws = fdmc ? 'workspace=fdmc' : ''
  const role = useRole()
  const partner = !isFinanceRestricted(role)
  const [scope, setScope] = useState<GoalScope>('externa')
  useEffect(() => {
    // sócios abrem nas internas; o resto da equipe só tem as externas
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if ((role && partner) || fdmc) setScope('interna')
  }, [role, partner, fdmc])

  const now = new Date()
  const [period, setPeriod] = useState(monthKey(now))
  const periods = Array.from({ length: 14 }, (_, i) => monthKey(new Date(now.getFullYear(), now.getMonth() + 2 - i, 1)))

  const [goals, setGoals] = useState<Goal[]>([])
  const [metrics, setMetrics] = useState<Record<string, number>>({})
  const [members, setMembers] = useState<Member[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showNew, setShowNew] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)
  const [editValue, setEditValue] = useState('')
  const [celebrate, setCelebrate] = useState<string | null>(null)
  const celebrated = useRef(new Set<string>())

  const load = useCallback(async () => {
    setLoading(true)
    const [g, m, mem] = await Promise.all([
      fetch(`/api/goals${ws ? `?${ws}` : ''}`).then(r => r.json()).catch(() => []),
      fetch(`/api/goals/metrics?period=${period}${ws ? `&${ws}` : ''}`).then(r => r.json()).catch(() => ({})),
      fetch('/api/members').then(r => r.json()).catch(() => []),
    ])
    if (g && !Array.isArray(g) && g.error) setError(g.error); else setError('')
    setGoals(Array.isArray(g) ? g : [])
    setMetrics(m && !m.error ? m : {})
    setMembers(Array.isArray(mem) ? mem : [])
    setLoading(false)
  }, [period, ws])
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load() }, [load])

  const isCurrent = period === monthKey(now)
  const [y, mo] = period.split('-').map(Number)
  const daysInMonth = new Date(y, mo, 0).getDate()
  const pace = period < monthKey(now) ? 1 : isCurrent ? now.getDate() / daysInMonth : 0

  const rows = goals.filter(g => g.scope === scope && g.period === period).map(g => {
    const def = defFor(g.metric, fdmc)
    const auto = def.key !== 'manual' && isCurrent
    const current = auto && def.key in metrics ? metrics[def.key] : Number(g.current_value ?? 0)
    const target = Number(g.target_value)
    const pct = progressOf(current, target, def.direction)
    const done = pct >= 100
    const status: 'batida' | 'caminho' | 'atencao' = done ? 'batida' : def.direction === 'down' ? (pct >= 90 ? 'caminho' : 'atencao') : pct >= pace * 100 * 0.85 ? 'caminho' : 'atencao'
    return { g, def, auto, current, target, pct, done, status }
  })

  // Meta batida agora: fogos na tela + aviso no celular (uma vez só)
  useEffect(() => {
    if (!isCurrent || loading) return
    const hit = rows.find(r => r.done && !r.g.achieved_at && !celebrated.current.has(r.g.id))
    if (!hit) return
    celebrated.current.add(hit.g.id)
    setCelebrate(hit.g.title || hit.def.label)
    fetch(`/api/goals/${hit.g.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ achieved: true }) })
      .then(() => setGoals(gs => gs.map(x => x.id === hit.g.id ? { ...x, achieved_at: new Date().toISOString() } : x))).catch(() => {})
  }, [rows, isCurrent, loading])

  const avg = rows.length ? Math.round(rows.reduce((s, r) => s + r.pct, 0) / rows.length) : 0
  const doneCount = rows.filter(r => r.done).length
  const onTrack = rows.filter(r => r.status !== 'atencao').length

  async function saveCurrent(id: string) {
    const v = parseFloat(editValue.replace(',', '.'))
    setEditing(null)
    if (!Number.isFinite(v) || v < 0) return
    setGoals(gs => gs.map(g => g.id === id ? { ...g, current_value: v, achieved_at: null } : g))
    await fetch(`/api/goals/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ current_value: v }) })
  }
  async function remove(id: string) {
    if (!confirm('Apagar esta meta?')) return
    setGoals(gs => gs.filter(g => g.id !== id))
    await fetch(`/api/goals/${id}`, { method: 'DELETE' })
  }

  const statusBadge = (s: 'batida' | 'caminho' | 'atencao') => s === 'batida'
    ? <span className="inline-flex items-center gap-1 text-[11.5px] font-semibold px-2.5 py-1 rounded-full bg-warning/12 text-warning"><Trophy size={12} /> Batida</span>
    : s === 'caminho'
    ? <span className="inline-flex items-center gap-1 text-[11.5px] font-semibold px-2.5 py-1 rounded-full bg-success/12 text-success"><Check size={12} /> No caminho</span>
    : <span className="inline-flex items-center gap-1 text-[11.5px] font-semibold px-2.5 py-1 rounded-full bg-warning/10 text-warning"><AlertTriangle size={12} /> Atenção</span>

  return (
    <div className="space-y-4">
      {celebrate && <Celebration title={celebrate} onDone={() => setCelebrate(null)} />}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-[12px] text-muted-foreground">Gestão de performance</p>
          <h1 className="text-[23px] md:text-[32px] leading-[1.1] font-extrabold tracking-[-0.025em] text-ink">Metas</h1>
          <p className="text-[12px] md:text-[13px] text-muted-foreground mt-1">Defina, acompanhe e alcance os objetivos {fdmc ? 'do Fogão do Meu Coração' : 'da OWL'}.</p>
        </div>
        <PillSelect value={period} onChange={setPeriod} label="Mês" className="w-[190px]"
          options={periods.map(k => ({ value: k, label: `${k === monthKey(now) ? 'Este mês · ' : ''}${monthLabel(k)}` }))} />
      </div>

      {/* Resumo */}
      {scope === 'externa' ? (
        <div className="relative overflow-hidden bg-surface rounded-[22px] shadow-card p-4 md:p-6">
          <div className="absolute -right-6 -top-6 md:right-4 md:top-1/2 md:-translate-y-1/2 w-32 h-32 md:w-40 md:h-40 rounded-full bg-warning/10 blur-2xl pointer-events-none" />
          <Trophy3D className="absolute right-3 top-3 md:right-8 md:top-1/2 md:-translate-y-1/2 w-16 h-[70px] md:w-[120px] md:h-[130px] drop-shadow-[0_8px_24px_rgba(245,158,11,0.35)]" />
          <div className="flex flex-col md:flex-row md:items-center gap-4 md:gap-0 relative">
            <div className="md:pr-8 md:border-r md:border-line md:w-[280px] shrink-0 pr-16">
              <p className="text-[12px] text-muted-foreground">Metas da equipe</p>
              <p className="text-[20px] md:text-[24px] font-extrabold leading-tight tracking-tight">Rumo aos nossos resultados!</p>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-0 flex-1 md:pr-36">
              {([['Metas ativas', String(rows.length), Target, 'text-ink'], ['Progresso geral', `${avg}%`, TrendingUp, 'text-success'], ['Em andamento', String(rows.length - doneCount), Trophy, 'text-warning'], ['Concluídas', String(doneCount), CheckCircle2, 'text-success']] as const).map(([l, v, Icon, c], i) => (
                <div key={l} className={`md:px-6 ${i ? 'md:border-l md:border-line' : ''}`}>
                  <p className="text-[22px] md:text-[26px] font-extrabold tracking-tight flex items-center gap-2"><Icon size={18} className={c} />{v}</p>
                  <p className="text-[11.5px] text-muted-foreground">{l}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-surface rounded-[22px] shadow-card p-4 md:p-5 grid grid-cols-3 md:grid-cols-4 gap-3 md:gap-0 md:items-center">
          <div className="col-span-3 md:col-span-1 flex items-center gap-3 md:pr-6">
            <span className="w-11 h-11 rounded-[14px] bg-surface-2 flex items-center justify-center shrink-0"><BarChart3 size={20} /></span>
            <div className="min-w-0"><p className="text-[15px] font-bold">{fdmc ? 'Resumo das metas do FDMC' : 'Resumo das metas internas'}</p><p className="text-[11.5px] text-muted-foreground">Desempenho geral {fdmc ? 'do FDMC' : 'da OWL'}</p></div>
          </div>
          {([[`${onTrack}/${rows.length}`, 'Metas no caminho', Target], [`${avg}%`, 'Progresso médio', TrendingUp], [String(doneCount), 'Batidas no mês', Trophy]] as const).map(([v, l, Icon]) => (
            <div key={l} className="md:px-6 md:border-l md:border-line flex flex-col md:flex-row md:items-center gap-1 md:gap-3">
              <Icon size={20} className="text-success shrink-0 hidden md:block" />
              <div><p className="text-[22px] font-extrabold tracking-tight leading-tight">{v}</p><p className="text-[11.5px] text-muted-foreground">{l}</p></div>
            </div>
          ))}
        </div>
      )}

      {/* Abas e ação */}
      <div className="flex flex-wrap items-center gap-2">
        {partner && !fdmc && (
          <div className="flex bg-surface rounded-[16px] shadow-card p-1">
            {([['interna', 'Metas internas', Lock], ['externa', 'Metas externas', Users]] as const).map(([k, l, Icon]) => (
              <button key={k} onClick={() => setScope(k)}
                className={`flex items-center gap-1.5 px-3.5 sm:px-5 py-2 rounded-[12px] text-[12.5px] sm:text-[13px] font-semibold ${scope === k ? 'bg-surface-3 text-ink shadow-sm' : 'text-muted-foreground hover:text-ink'}`}>
                <Icon size={14} /> {l}
              </button>
            ))}
          </div>
        )}
        <span className="inline-flex items-center gap-1.5 text-[11.5px] text-muted-foreground bg-surface-2 rounded-full px-3 py-1.5">
          {fdmc ? <><Lock size={12} /> Só Gustavo e Gabriel veem</> : scope === 'interna' ? <><Lock size={12} /> Só os sócios veem as metas internas</> : <><Eye size={12} /> Visível para toda a equipe</>}
        </span>
        {partner && <button onClick={() => setShowNew(true)} className={`${btnPrimary} ml-auto h-10 px-5 text-[13.5px]`}><Plus size={16} strokeWidth={2.4} /> Nova meta</button>}
      </div>

      {error && <p className="text-[12.5px] text-danger bg-danger/10 rounded-[12px] px-3 py-2">{error}</p>}

      {loading ? (
        <div className="flex items-center justify-center h-40"><div className="w-5 h-5 border-2 border-ink border-t-transparent rounded-full animate-spin" /></div>
      ) : rows.length === 0 ? (
        <div className="bg-surface rounded-[20px] shadow-card p-10 text-center">
          <Target size={28} className="mx-auto text-fg-3 mb-2" />
          <p className="text-[14px] font-semibold">Nenhuma meta {fdmc ? 'do FDMC' : scope === 'interna' ? 'interna' : 'da equipe'} em {monthLabel(period)}</p>
          {partner && <button onClick={() => setShowNew(true)} className={`${btnPrimary} mt-4 h-10 px-5 text-[13.5px]`}><Plus size={16} strokeWidth={2.4} /> Nova meta</button>}
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3 md:gap-4">
          {rows.map(({ g, def, auto, current, target, pct, done, status }) => {
            const Icon = ICONS[def.icon]
            const tint = ICON_TINT[def.icon]
            const barColor = done ? '#f59e0b' : status === 'caminho' ? '#22c55e' : '#fbbf24'
            return (
              <div key={g.id} className={`group bg-surface rounded-[20px] shadow-card p-4 md:p-5 flex flex-col min-w-0 ${done ? 'ring-1 ring-warning/40 shadow-[0_0_30px_rgba(245,158,11,0.12)]' : ''}`}>
                <div className="flex items-start gap-3">
                  <span className="w-11 h-11 rounded-[14px] flex items-center justify-center shrink-0" style={{ background: `${tint}1f`, color: tint }}><Icon size={20} /></span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-bold leading-tight flex items-center gap-1.5">{g.title || def.label}{auto && <span title="Calculada sozinha pelo Hub" className="text-fg-3"><Info size={12} /></span>}</p>
                    <p className="text-[11.5px] text-muted-foreground mt-0.5 line-clamp-2">{g.description || def.sub}</p>
                  </div>
                  <span className={`shrink-0 inline-flex items-center gap-1 text-[12px] font-bold px-2 py-0.5 rounded-full ${done ? 'bg-warning/12 text-warning' : 'bg-success/12 text-success'}`}>{done ? <Trophy size={11} /> : <CheckCircle2 size={11} />}{pct}%</span>
                </div>

                <div className="mt-4 flex items-baseline gap-1.5 min-w-0">
                  {editing === g.id ? (
                    <input autoFocus value={editValue} onChange={e => setEditValue(e.target.value)} onBlur={() => saveCurrent(g.id)} onKeyDown={e => { if (e.key === 'Enter') saveCurrent(g.id); if (e.key === 'Escape') setEditing(null) }}
                      className="w-28 bg-surface-2 rounded-[10px] px-2 py-1 text-[20px] font-extrabold focus:outline-none" />
                  ) : (
                    <button disabled={!partner || auto} onClick={() => { setEditing(g.id); setEditValue(String(current)) }}
                      className={`text-[24px] md:text-[26px] font-extrabold tracking-tight leading-none truncate ${partner && !auto ? 'hover:text-fg-2 cursor-text' : 'cursor-default'}`} title={partner && !auto ? 'Clique para atualizar' : undefined}>
                      {fmtValue(current, def, g.unit)}
                    </button>
                  )}
                  <span className="text-[13px] text-muted-foreground truncate">{def.direction === 'down' ? 'de até' : '/'} {fmtValue(target, def, g.unit)}</span>
                </div>

                <div className="mt-3 h-2.5 rounded-full bg-surface-3 overflow-hidden">
                  <div className={`h-full rounded-full transition-all duration-700 ${done ? 'animate-pulse' : ''}`} style={{ width: `${Math.max(2, pct)}%`, background: barColor }} />
                </div>

                <div className="mt-4 pt-3 border-t border-line flex items-center justify-between gap-2 mt-auto">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="flex items-center gap-1.5 text-[11.5px] text-muted-foreground whitespace-nowrap"><CalendarDays size={13} /> Até {fmtDate(g.deadline || endOfMonth(g.period))}</span>
                    {scope === 'externa' && <Avatars ids={g.responsible_ids ?? []} members={members} />}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {partner && (
                      <span className="hidden group-hover:flex items-center gap-1">
                        {!auto && <button onClick={() => { setEditing(g.id); setEditValue(String(current)) }} aria-label="Atualizar número" className="w-7 h-7 rounded-full hover:bg-surface-2 flex items-center justify-center text-fg-3 hover:text-ink"><Pencil size={13} /></button>}
                        <button onClick={() => remove(g.id)} aria-label="Apagar meta" className="w-7 h-7 rounded-full hover:bg-danger/10 flex items-center justify-center text-fg-3 hover:text-danger"><Trash2 size={13} /></button>
                      </span>
                    )}
                    {statusBadge(status)}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {showNew && <NewGoal fdmc={fdmc} scope={scope} period={period} members={members} onClose={() => setShowNew(false)} onCreated={() => { setShowNew(false); load() }} />}
    </div>
  )
}

function NewGoal({ fdmc, scope, period, members, onClose, onCreated }: { fdmc: boolean; scope: GoalScope; period: string; members: Member[]; onClose: () => void; onCreated: () => void }) {
  const options = METRICS.filter(m => m.scopes.includes(scope) && (!fdmc || FDMC_METRICS.includes(m.key))).map(m => defFor(m.key, fdmc))
  const [metric, setMetric] = useState(options[0].key)
  const def = defFor(metric, fdmc)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [target, setTarget] = useState('')
  const [unit, setUnit] = useState('')
  const [deadline, setDeadline] = useState(endOfMonth(period))
  const [resp, setResp] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const input = 'w-full bg-surface rounded-full shadow-card h-11 px-4 text-[13px] focus:outline-none focus:ring-1 focus:ring-ink/30 placeholder:text-muted-foreground'

  async function save() {
    setSaving(true); setError('')
    const res = await fetch(fdmc ? '/api/goals?workspace=fdmc' : '/api/goals', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scope, metric, period, title, description, target_value: parseFloat(target.replace(/\./g, '').replace(',', '.')), unit: metric === 'manual' ? unit : null, deadline, responsible_ids: resp }),
    })
    const d = await res.json().catch(() => ({}))
    setSaving(false)
    if (!res.ok) { setError(d.error ?? 'Não deu para salvar.'); return }
    onCreated()
  }

  return (
    <div className="fixed inset-0 z-50 h-dvh" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm pointer-events-none" />
      <div className="absolute inset-0 md:inset-auto md:left-1/2 md:top-1/2 md:-translate-x-1/2 md:-translate-y-1/2 md:w-[min(760px,calc(100vw-3rem))] md:max-h-[calc(100dvh-3rem)] bg-canvas md:rounded-[26px] shadow-float flex flex-col overflow-hidden animate-in zoom-in-95 fade-in duration-200">
        <div className="flex items-center gap-3 md:gap-4 px-4 md:px-7 py-3.5 md:py-5 border-b border-line shrink-0 pt-[max(0.875rem,env(safe-area-inset-top))]">
          <button type="button" onClick={onClose} aria-label="Voltar" className="md:hidden w-9 h-9 -ml-1 flex items-center justify-center rounded-full hover:bg-surface-2"><ArrowLeft size={20} /></button>
          <span className="hidden md:flex w-14 h-14 rounded-full bg-surface shadow-card items-center justify-center shrink-0"><Target size={26} strokeWidth={1.6} /></span>
          <div className="min-w-0 flex-1">
            <h2 className="text-[19px] md:text-[24px] font-extrabold tracking-tight leading-tight">Nova meta {fdmc ? 'do FDMC' : scope === 'interna' ? 'interna' : 'da equipe'}</h2>
            <p className="text-[12px] md:text-[13.5px] text-muted-foreground truncate">{fdmc ? 'Só Gustavo e Gabriel vão ver.' : scope === 'interna' ? 'Só os sócios vão ver.' : 'Toda a equipe vai ver. Sem valores em dinheiro.'} · {monthLabel(period)}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-surface-2 shrink-0"><X size={20} /></button>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 md:px-7 py-4 md:py-6 space-y-5">
          <div>
            <label className="block text-[12px] font-medium text-fg-2 mb-1.5">O que medir</label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {options.map(m => {
                const Icon = ICONS[m.icon]
                return (
                  <button key={m.key} type="button" onClick={() => setMetric(m.key)}
                    className={`flex items-center gap-2.5 rounded-[14px] px-3 py-3 text-left text-[13px] font-semibold ${metric === m.key ? 'bg-surface-3 ring-1 ring-ink/30 text-ink' : 'bg-surface text-fg-2 hover:text-ink shadow-card'}`}>
                    <span className="w-8 h-8 rounded-[10px] flex items-center justify-center shrink-0" style={{ background: `${ICON_TINT[m.icon]}1f`, color: ICON_TINT[m.icon] }}><Icon size={16} /></span> <span className="truncate">{m.label}</span>
                  </button>
                )
              })}
            </div>
            <p className="text-[11px] text-muted-foreground mt-1.5">{def.sub}{def.key !== 'manual' ? ' · calculada sozinha pelo Hub' : ''}</p>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-fg-2 mb-1.5">Nome (opcional)</label>
              <input value={title} onChange={e => setTitle(e.target.value)} placeholder={def.key === 'manual' ? 'Ex.: Seguidores do Stadium' : `Meta de ${def.label}`} className={input} />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-fg-2 mb-1.5">{def.direction === 'down' ? 'Máximo aceitável' : 'Alvo'} {def.unit === 'R$' ? '(R$)' : def.unit === '%' ? '(%)' : ''}</label>
              <div className="flex gap-2">
                <input value={target} onChange={e => setTarget(e.target.value)} inputMode="decimal" placeholder={def.unit === '%' ? '90' : def.unit === 'R$' ? '60000' : '10'} className={input} />
                {metric === 'manual' && <input value={unit} onChange={e => setUnit(e.target.value)} placeholder="unidade" className={`${input} !w-28`} />}
              </div>
            </div>
          </div>
          <div>
            <label className="block text-[12px] font-medium text-fg-2 mb-1.5">Descrição (opcional)</label>
            <input value={description} onChange={e => setDescription(e.target.value)} placeholder="Ex.: Conquistar 4 novos clientes até o fim do mês" className={input} />
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-fg-2 mb-1.5">Prazo</label>
              <input type="date" value={deadline} onChange={e => setDeadline(e.target.value)} className={input} />
            </div>
          </div>
          {scope === 'externa' && (
            <div>
              <label className="block text-[12px] font-medium text-fg-2 mb-1.5">Responsáveis</label>
              <div className="flex flex-wrap gap-1.5">
                {members.map(m => (
                  <button key={m.id} type="button" onClick={() => setResp(r => r.includes(m.id) ? r.filter(x => x !== m.id) : [...r, m.id])}
                    className={`flex items-center gap-1.5 rounded-full pl-1 pr-3 py-1 text-[12px] font-semibold ${resp.includes(m.id) ? 'bg-surface-3 ring-1 ring-ink/25 text-ink' : 'bg-surface-2 text-fg-2'}`}>
                    <span className="w-6 h-6 rounded-full flex items-center justify-center text-[9.5px] font-bold text-white" style={{ background: m.color }}>{m.initials}</span>
                    {m.name.split(' ')[0]}
                  </button>
                ))}
              </div>
            </div>
          )}
          {error && <p className="text-[12px] text-danger">{error}</p>}
        </div>
        <div className="shrink-0 border-t border-line px-4 md:px-7 py-3 md:py-4 flex items-center justify-end gap-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <button type="button" onClick={onClose} className="hidden md:inline-flex h-11 px-6 items-center rounded-full border border-line-strong text-[14px] font-medium hover:bg-surface-2">Cancelar</button>
          <button onClick={save} disabled={saving || !target} className="flex-1 md:flex-none h-12 md:h-11 px-6 rounded-full bg-ink text-on-ink text-[15px] md:text-[14px] font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60">
            <Check size={18} strokeWidth={2.4} /> {saving ? 'Criando...' : 'Criar meta'}
          </button>
        </div>
      </div>
    </div>
  )
}
