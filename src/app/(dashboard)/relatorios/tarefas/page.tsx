'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Download, FileText, Loader2, Trash2 } from 'lucide-react'
import { useRole } from '@/lib/hooks/useRole'
import { isNewReport, markReportsSeen, reportsSeenAt } from '@/lib/tasks/reportSeen'

interface Resumo { criadas: number; concluidas: number; atrasadas: number; aguardando_cliente: number; abertas: number; mudancas_de_prazo: number }
interface ReportRow { id: string; kind: 'semanal' | 'avulso'; period_start: string; period_end: string; created_at: string; resumo: Resumo | null }

const ddmm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`
const todayBR = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
function mondayOf(d: string) {
  const dt = new Date(d + 'T12:00:00Z')
  dt.setUTCDate(dt.getUTCDate() - ((dt.getUTCDay() + 6) % 7))
  return dt.toISOString().slice(0, 10)
}
const monthStart = (d: string) => d.slice(0, 8) + '01'
function monthEnd(d: string) {
  const dt = new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7), 0))
  return dt.toISOString().slice(0, 10)
}
function prevMonth(d: string) {
  const dt = new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 2, 1))
  return dt.toISOString().slice(0, 10)
}

export default function RelatoriosTarefasPage() {
  const role = useRole()
  const [rows, setRows] = useState<ReportRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const today = todayBR()
  const [inicio, setInicio] = useState(mondayOf(today))
  const [fim, setFim] = useState(today)
  const [generating, setGenerating] = useState(false)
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
    if (!confirm('Apagar este relatório avulso?')) return
    await fetch(`/api/task-reports/${id}`, { method: 'DELETE' })
    setRows(r => r.filter(x => x.id !== id))
  }

  if (role === 'julia' || role === 'mariana') {
    return <p className="text-sm text-muted-foreground">Só os sócios veem os relatórios de tarefas.</p>
  }

  const weekly = rows.filter(r => r.kind === 'semanal')
  const avulsos = rows.filter(r => r.kind === 'avulso')
  const presets = [
    { label: 'Esta semana', a: mondayOf(today), b: today },
    { label: 'Este mês', a: monthStart(today), b: today },
    { label: 'Mês passado', a: prevMonth(today), b: monthEnd(prevMonth(today)) },
  ]

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <Link href="/tarefas" className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1 mb-2"><ArrowLeft size={12} /> Tarefas</Link>
        <h1 className="text-xl font-semibold tracking-tight">Relatórios de tarefas</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Arquivo leve com os dados da semana (JSON). Baixe e mande para o Claude montar o PDF do jeito que quiser.
          Toda sexta às 16h sai o da semana (segunda a sexta) e os sócios recebem uma notificação.
        </p>
      </div>

      <div className="bg-[#1a1a1a] border border-[#2a2a2a] rounded-xl p-4 space-y-3">
        <p className="text-sm font-medium">Gerar para qualquer período</p>
        <div className="flex flex-wrap gap-1.5">
          {presets.map(p => (
            <button key={p.label} onClick={() => { setInicio(p.a); setFim(p.b) }}
              className={`text-[11px] px-2.5 py-1 rounded-full border transition-colors ${inicio === p.a && fim === p.b ? 'border-[#efefef] text-[#efefef] bg-[#efefef]/10' : 'border-[#2a2a2a] text-muted-foreground hover:text-foreground'}`}>
              {p.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-xs text-muted-foreground">De
            <input type="date" value={inicio} onChange={e => setInicio(e.target.value)} className="block mt-1 bg-[#111111] border border-[#2a2a2a] rounded-lg px-3 py-2 text-sm text-foreground" />
          </label>
          <label className="text-xs text-muted-foreground">Até
            <input type="date" value={fim} onChange={e => setFim(e.target.value)} className="block mt-1 bg-[#111111] border border-[#2a2a2a] rounded-lg px-3 py-2 text-sm text-foreground" />
          </label>
          <button onClick={generate} disabled={generating || !inicio || !fim || inicio > fim}
            className="flex items-center gap-2 bg-[#efefef] hover:bg-[#d9d9d9] text-[#111111] text-sm font-medium px-4 py-2 rounded-lg disabled:opacity-50">
            {generating ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />} Gerar e baixar
          </button>
        </div>
      </div>

      {error && <p className="text-sm text-[#ef4444]">{error}</p>}

      {loading ? (
        <div className="flex justify-center py-10"><Loader2 size={18} className="animate-spin text-muted-foreground" /></div>
      ) : (
        <>
          <ReportList title="Semanais" rows={weekly} seenAt={seenAt} empty="O primeiro sai nesta sexta às 16h." />
          {avulsos.length > 0 && <ReportList title="Gerados na hora" rows={avulsos} onDelete={remove} />}
        </>
      )}
    </div>
  )
}

function ReportList({ title, rows, empty, onDelete, seenAt }: { title: string; rows: ReportRow[]; empty?: string; onDelete?: (id: string) => void; seenAt?: string }) {
  return (
    <div className="space-y-2">
      <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{title} <span className="ml-1 text-muted-foreground/60">{rows.length}</span></h2>
      {rows.length === 0 && empty && <p className="text-sm text-muted-foreground">{empty}</p>}
      {rows.map(r => (
        <div key={r.id} className="flex items-center gap-3 bg-[#1a1a1a] border border-[#2a2a2a] rounded-xl px-4 py-3">
          <FileText size={16} className="text-muted-foreground shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium flex items-center gap-2">
              {ddmm(r.period_start)} a {ddmm(r.period_end)}
              {seenAt && isNewReport(r.created_at, seenAt) && <span className="text-[10px] font-bold uppercase text-white bg-[#ef4444] px-1.5 py-0.5 rounded-full animate-pulse">Novo</span>}
            </p>
            {r.resumo && (
              <p className="text-[11px] text-muted-foreground mt-0.5">
                {r.resumo.concluidas} concluídas · {r.resumo.criadas} criadas · {r.resumo.atrasadas} atrasadas · {r.resumo.aguardando_cliente} aguardando cliente
              </p>
            )}
          </div>
          <a href={`/api/task-reports/${r.id}`} className="flex items-center gap-1.5 text-xs font-medium border border-[#2a2a2a] hover:border-[#efefef] rounded-lg px-3 py-1.5">
            <Download size={12} /> Baixar
          </a>
          {onDelete && (
            <button onClick={() => onDelete(r.id)} className="p-1.5 text-muted-foreground hover:text-[#ef4444]" title="Apagar"><Trash2 size={13} /></button>
          )}
        </div>
      ))}
    </div>
  )
}
