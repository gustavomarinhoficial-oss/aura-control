'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, BarChart3, CalendarDays, CheckCircle2, Clock, Download, FileText, Loader2, MoreHorizontal, PlayCircle, Plus, Trash2, Users } from 'lucide-react'
import { useRole } from '@/lib/hooks/useRole'
import { isNewReport, markReportsSeen, reportsSeenAt } from '@/lib/tasks/reportSeen'

interface Resumo { criadas: number; concluidas: number; atrasadas: number; aguardando_cliente: number; abertas: number; mudancas_de_prazo: number; clientes?: number }
interface ReportRow { id: string; kind: 'semanal' | 'avulso'; period_start: string; period_end: string; created_at: string; resumo: Resumo | null }

const todayBR = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
function mondayOf(d: string) {
  const dt = new Date(d + 'T12:00:00Z')
  dt.setUTCDate(dt.getUTCDate() - ((dt.getUTCDay() + 6) % 7))
  return dt.toISOString().slice(0, 10)
}
const monthStart = (d: string) => d.slice(0, 8) + '01'
function monthEnd(d: string) {
  return new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7), 0)).toISOString().slice(0, 10)
}
function prevMonth(d: string) {
  return new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 2, 1)).toISOString().slice(0, 10)
}
const MES = ['jan.', 'fev.', 'mar.', 'abr.', 'mai.', 'jun.', 'jul.', 'ago.', 'set.', 'out.', 'nov.', 'dez.']
// "21 a 25 de dez. de 2026" / "28 de nov. a 3 de dez. de 2026"
function periodLabel(a: string, b: string) {
  const [ya, ma, da] = a.split('-').map(Number)
  const [yb, mb, db] = b.split('-').map(Number)
  if (ya === yb && ma === mb) return `${da} a ${db} de ${MES[mb - 1]} de ${yb}`
  if (ya === yb) return `${da} de ${MES[ma - 1]} a ${db} de ${MES[mb - 1]} de ${yb}`
  return `${da} de ${MES[ma - 1]} de ${ya} a ${db} de ${MES[mb - 1]} de ${yb}`
}

type Preset = 'semana' | 'mes' | 'passado' | 'custom'

export default function RelatoriosTarefasPage() {
  const role = useRole()
  const [rows, setRows] = useState<ReportRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const today = todayBR()
  const [preset, setPreset] = useState<Preset>('semana')
  const [inicio, setInicio] = useState(mondayOf(today))
  const [fim, setFim] = useState(today)
  const [generating, setGenerating] = useState(false)
  const genRef = useRef<HTMLDivElement>(null)
  // o que era novo quando a página abriu fica marcado como "Novo"; ao abrir, conta como visto
  const [seenAt] = useState(() => reportsSeenAt())
  useEffect(() => { markReportsSeen() }, [])

  const load = useCallback(async () => {
    const res = await fetch('/api/task-reports')
    const j = await res.json().catch(() => [])
    if (!res.ok) setError(j.error ?? 'Não consegui carregar os relatórios.')
    else { setRows(j); setError('') }
    setLoading(false)
  }, [])

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load() }, [load])

  function pick(p: Preset) {
    setPreset(p)
    if (p === 'semana') { setInicio(mondayOf(today)); setFim(today) }
    if (p === 'mes') { setInicio(monthStart(today)); setFim(today) }
    if (p === 'passado') { setInicio(prevMonth(today)); setFim(monthEnd(prevMonth(today))) }
  }

  async function generate() {
    setGenerating(true); setError('')
    const res = await fetch('/api/task-reports', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ inicio, fim }) })
    const j = await res.json().catch(() => ({}))
    setGenerating(false)
    if (!res.ok) { setError(j.error ?? 'Não consegui gerar.'); return }
    setRows(r => [j, ...r])
    window.location.href = `/api/task-reports/${j.id}`
  }

  async function remove(id: string) {
    if (!confirm('Apagar este relatório?')) return
    await fetch(`/api/task-reports/${id}`, { method: 'DELETE' })
    setRows(r => r.filter(x => x.id !== id))
  }

  if (role === 'julia' || role === 'mariana') {
    return <p className="text-body text-muted-foreground">Só os sócios veem os relatórios de tarefas.</p>
  }

  const lastWeekly = rows.find(r => r.kind === 'semanal')
  const presets: [Preset, string][] = [['semana', 'Esta semana'], ['mes', 'Este mês'], ['passado', 'Mês passado']]

  return (
    <div className="space-y-8 w-full">
      {/* Cabeçalho */}
      <div className="space-y-4">
        <Link href="/tarefas" className="inline-flex items-center gap-2 text-body text-fg-2 hover:text-ink"><ArrowLeft size={16} /> Tarefas</Link>
        <div className="flex flex-col md:flex-row md:items-center gap-4">
          <span className="hidden md:flex w-16 h-16 rounded-[20px] bg-surface shadow-card items-center justify-center shrink-0"><BarChart3 size={28} strokeWidth={1.8} /></span>
          <div className="flex-1 min-w-0">
            <h1 className="text-display font-extrabold tracking-tight">Relatórios de Tarefas</h1>
            <p className="text-body text-muted-foreground mt-1">Relatórios consolidados das entregas da equipe por período. Toda sexta às 16h sai o da semana.</p>
          </div>
          <button onClick={() => { pick('custom'); genRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }) }}
            className="inline-flex items-center justify-center gap-2 h-12 px-6 rounded-full bg-ink text-on-ink text-body font-semibold hover:bg-ink-hover shrink-0">
            <Plus size={18} strokeWidth={2.4} /> Gerar novo relatório
          </button>
        </div>
      </div>

      {/* Resumo da última semana */}
      {lastWeekly?.resumo && (
        <div className="bg-surface shadow-card rounded-[24px] p-4 md:p-6 flex flex-col lg:flex-row lg:items-center gap-6">
          <div className="flex items-center gap-4 lg:pr-6 lg:border-r border-line shrink-0">
            <span className="w-14 h-14 rounded-[16px] bg-surface-2 flex items-center justify-center shrink-0"><CalendarDays size={24} strokeWidth={1.8} /></span>
            <div>
              <p className="text-title font-bold leading-tight">Resumo da última semana</p>
              <p className="text-body text-muted-foreground mt-1">{periodLabel(lastWeekly.period_start, lastWeekly.period_end)}</p>
            </div>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 flex-1">
            <BigStat icon={CheckCircle2} color="var(--success)" n={lastWeekly.resumo.concluidas} label="Concluídas" />
            <BigStat icon={PlayCircle} color="var(--fg-2)" n={lastWeekly.resumo.criadas} label="Criadas" />
            <BigStat icon={Clock} color="var(--danger)" n={lastWeekly.resumo.atrasadas} label="Atrasadas" />
            <BigStat icon={Users} color="var(--fg-2)" n={lastWeekly.resumo.clientes ?? 0} label="Clientes atendidos" />
          </div>
        </div>
      )}

      {/* Gerar por período */}
      <div ref={genRef} className="bg-surface shadow-card rounded-[24px] p-4 md:p-6 flex flex-col lg:flex-row lg:items-center gap-6">
        <div className="flex-1 min-w-0 space-y-4">
          <p className="text-title font-bold">Gerar relatório por período</p>
          <div className="flex flex-wrap gap-2">
            {presets.map(([v, label]) => (
              <button key={v} onClick={() => pick(v)}
                className={`h-10 px-6 rounded-full text-body font-medium ${preset === v ? 'bg-ink text-on-ink font-semibold' : 'border border-line-strong text-fg-2 hover:text-ink'}`}>
                {label}
              </button>
            ))}
            <button onClick={() => pick('custom')}
              className={`h-10 px-4 rounded-full text-body font-medium inline-flex items-center gap-2 ${preset === 'custom' ? 'bg-ink text-on-ink font-semibold' : 'border border-line-strong text-fg-2 hover:text-ink'}`}>
              <CalendarDays size={16} /> Personalizado
            </button>
          </div>
          {preset === 'custom' ? (
            <div className="flex flex-wrap items-center gap-2">
              <input type="date" value={inicio} onChange={e => setInicio(e.target.value)} aria-label="De"
                className="h-10 bg-canvas border border-line rounded-full px-4 text-body text-ink" />
              <span className="text-body text-muted-foreground">até</span>
              <input type="date" value={fim} onChange={e => setFim(e.target.value)} aria-label="Até"
                className="h-10 bg-canvas border border-line rounded-full px-4 text-body text-ink" />
            </div>
          ) : (
            <p className="text-caption text-muted-foreground">{periodLabel(inicio, fim)}</p>
          )}
        </div>
        <span className="hidden lg:block w-px self-stretch bg-line" />
        <button onClick={generate} disabled={generating || !inicio || !fim || inicio > fim}
          className="inline-flex items-center justify-center gap-2 h-12 px-8 rounded-full bg-ink text-on-ink text-body font-semibold hover:bg-ink-hover disabled:opacity-50 shrink-0">
          {generating ? <Loader2 size={18} className="animate-spin" /> : <Download size={18} />} Gerar e baixar relatório
        </button>
      </div>

      {error && <p className="text-body text-danger">{error}</p>}

      {/* Relatórios gerados */}
      <div className="space-y-4">
        <h2 className="text-title font-bold">Relatórios gerados</h2>
        {loading ? (
          <div className="flex justify-center py-12"><Loader2 size={20} className="animate-spin text-muted-foreground" /></div>
        ) : rows.length === 0 ? (
          <p className="bg-surface shadow-card rounded-[24px] px-6 py-8 text-body text-muted-foreground text-center">O primeiro relatório semanal sai nesta sexta às 16h.</p>
        ) : rows.map((r, i) => (
          <ReportCard key={r.id} r={r} latest={i === 0} isNew={isNewReport(r.created_at, seenAt)} onDelete={() => remove(r.id)} />
        ))}
      </div>
    </div>
  )
}

function BigStat({ icon: Icon, color, n, label }: { icon: typeof Users; color: string; n: number; label: string }) {
  return (
    <div className="flex items-center gap-3 min-w-0">
      <Icon size={28} strokeWidth={1.8} style={{ color }} className="shrink-0" />
      <div className="min-w-0">
        <p className="text-display font-extrabold leading-none tabular-nums">{n}</p>
        <p className="text-body text-fg-2 mt-1 truncate">{label}</p>
      </div>
    </div>
  )
}

function ReportCard({ r, latest, isNew, onDelete }: { r: ReportRow; latest: boolean; isNew: boolean; onDelete: () => void }) {
  const [menu, setMenu] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!menu) return
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setMenu(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [menu])
  const s = r.resumo
  return (
    <div className={`bg-surface shadow-card rounded-[24px] p-4 md:px-6 flex flex-col lg:flex-row lg:items-center gap-4 ${latest ? 'ring-1 ring-ink/25' : ''}`}>
      <div className="flex items-center gap-4 flex-1 min-w-0">
        <span className="w-12 h-12 rounded-[16px] bg-surface-2 flex items-center justify-center shrink-0"><FileText size={22} strokeWidth={1.8} /></span>
        <div className="min-w-0">
          <p className="text-title font-bold leading-tight">{r.kind === 'semanal' ? 'Relatório Semanal' : 'Relatório por período'}</p>
          <p className="text-body text-muted-foreground mt-1 flex flex-wrap items-center gap-2">
            {periodLabel(r.period_start, r.period_end)}
            {isNew ? <span className="text-caption font-bold text-white bg-danger px-2 rounded-full animate-pulse">Novo</span>
              : latest && <span className="text-caption font-semibold text-on-ink bg-ink px-2 rounded-full">Mais recente</span>}
          </p>
        </div>
      </div>
      {s && (
        <div className="grid grid-cols-4 gap-2 lg:gap-0 lg:divide-x divide-line">
          <MiniStat icon={CheckCircle2} color="var(--success)" n={s.concluidas} label="Concluídas" />
          <MiniStat icon={PlayCircle} color="var(--fg-2)" n={s.criadas} label="Criadas" />
          <MiniStat icon={Clock} color="var(--danger)" n={s.atrasadas} label="Atrasadas" />
          <MiniStat icon={Users} color="var(--fg-2)" n={s.clientes ?? 0} label="Clientes" />
        </div>
      )}
      <div className="flex items-center gap-2 lg:pl-4">
        <a href={`/api/task-reports/${r.id}`} className="flex-1 lg:flex-none inline-flex items-center justify-center gap-2 h-10 px-6 rounded-full border border-line-strong text-body font-semibold hover:border-ink">
          <Download size={16} /> Baixar
        </a>
        <div ref={ref} className="relative">
          <button onClick={() => setMenu(m => !m)} aria-label="Mais opções" className="w-10 h-10 rounded-full flex items-center justify-center text-fg-2 hover:bg-surface-2"><MoreHorizontal size={20} /></button>
          {menu && (
            <div className="absolute right-0 top-12 z-20 min-w-[180px] glass border border-line rounded-2xl p-2 shadow-float">
              <a href={`/api/task-reports/${r.id}`} className="flex items-center gap-2 px-3 py-2 rounded-xl text-body hover:bg-surface-3"><Download size={16} /> Baixar arquivo</a>
              <button onClick={() => { setMenu(false); onDelete() }} className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-body text-danger hover:bg-danger/10"><Trash2 size={16} /> Apagar</button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function MiniStat({ icon: Icon, color, n, label }: { icon: typeof Users; color: string; n: number; label: string }) {
  return (
    <div className="lg:px-6 min-w-0">
      <p className="flex items-center gap-2"><Icon size={18} strokeWidth={1.9} style={{ color }} className="shrink-0" /><span className="text-title font-bold tabular-nums">{n}</span></p>
      <p className="text-caption text-muted-foreground mt-1 truncate">{label}</p>
    </div>
  )
}
