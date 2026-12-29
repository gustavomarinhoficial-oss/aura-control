'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowDownRight, ArrowUpRight, CalendarDays, CheckCircle2, ChevronRight, Clock, Target, Wallet } from 'lucide-react'
import { PageHeader } from '@/components/ui/kit'
import { AvailableCashCard } from '@/components/domain/financeiro/AvailableCashCard'
import { metricOf, progressOf } from '@/lib/goals/metrics'
import { maskMoney } from '@/lib/utils/format'

interface Entry { id: string; type: 'receita' | 'despesa'; description: string; amount: number; entry_date: string; paid_at: string | null; hold_status?: string | null }
interface Task { id: string; title: string; status: string; due_date: string | null; is_template?: boolean }
interface Meeting { id: string; title: string; meeting_date: string; start_time: string | null }
interface Goal { id: string; title: string | null; metric: string; period: string; target_value: number; current_value: number }

const brl = (v: number) => maskMoney(`R$ ${Math.round(v).toLocaleString('pt-BR')}`)
const todayBR = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
const fmtDay = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' })

// Início do perfil FDMC: o mês em números, tarefas, reuniões e metas
export default function FdmcInicioPage() {
  const now = new Date()
  const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  const [entries, setEntries] = useState<Entry[]>([])
  const [tasks, setTasks] = useState<Task[]>([])
  const [meetings, setMeetings] = useState<Meeting[]>([])
  const [goals, setGoals] = useState<Goal[]>([])
  const [metrics, setMetrics] = useState<Record<string, number>>({})
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const get = (u: string, fb: any): Promise<any> => fetch(u).then(r => r.ok ? r.json() : fb).catch(() => fb)
    Promise.all([
      get(`/api/fdmc/entries?month=${month}`, []),
      get('/api/tasks?workspace=fdmc', []),
      get('/api/meetings?workspace=fdmc', []),
      get('/api/goals?workspace=fdmc', []),
      get(`/api/goals/metrics?period=${month}&workspace=fdmc`, {}),
    ]).then(([e, t, m, g, mt]) => {
      setEntries(Array.isArray(e) ? e : [])
      setTasks(Array.isArray(t) ? t : [])
      setMeetings(Array.isArray(m) ? m : [])
      setGoals(Array.isArray(g) ? g : [])
      setMetrics(mt && !mt.error ? mt : {})
      setLoading(false)
    })
  }, [month])

  const live = entries.filter(e => !e.hold_status)
  const receitas = live.filter(e => e.type === 'receita').reduce((s, e) => s + Number(e.amount), 0)
  const despesas = live.filter(e => e.type === 'despesa').reduce((s, e) => s + Number(e.amount), 0)
  const aPagar = live.filter(e => e.type === 'despesa' && !e.paid_at).reduce((s, e) => s + Number(e.amount), 0)

  const today = todayBR()
  const open = tasks.filter(t => !t.is_template && t.status !== 'concluido')
  const late = open.filter(t => t.due_date && t.due_date < today && t.status !== 'aguardando_cliente')
  const nextTasks = [...open].sort((a, b) => (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999')).slice(0, 6)
  const nextMeetings = meetings.filter(m => m.meeting_date >= today).slice(0, 5)
  const monthGoals = goals.filter(g => g.period === month).map(g => {
    const def = metricOf(g.metric)
    const current = def.key !== 'manual' && def.key in metrics ? metrics[def.key] : Number(g.current_value ?? 0)
    return { g, def, pct: progressOf(current, Number(g.target_value), def.direction) }
  })

  const card = 'bg-surface rounded-[22px] shadow-card p-4 md:p-5 min-w-0'
  const head = (title: string, href: string, Icon: typeof Target) => (
    <div className="flex items-center justify-between mb-3">
      <p className="text-[15px] font-bold flex items-center gap-2"><Icon size={17} className="text-fg-3" /> {title}</p>
      <Link href={href} className="text-[12px] text-muted-foreground hover:text-ink inline-flex items-center gap-0.5">Ver tudo <ChevronRight size={13} /></Link>
    </div>
  )

  return (
    <div className="space-y-4">
      <PageHeader title="Início" subtitle="Fogão do Meu Coração · resumo do mês" />

      {loading ? (
        <div className="flex items-center justify-center h-40"><div className="w-5 h-5 border-2 border-ink border-t-transparent rounded-full animate-spin" /></div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {([
              ['Receitas do mês', brl(receitas), ArrowUpRight, 'text-success'],
              ['Despesas do mês', brl(despesas), ArrowDownRight, 'text-danger'],
              ['Saldo do mês', brl(receitas - despesas), Wallet, receitas - despesas >= 0 ? 'text-success' : 'text-danger'],
              ['Falta pagar', brl(aPagar), Clock, 'text-warning'],
            ] as const).map(([l, v, Icon, c]) => (
              <div key={l} className={card}>
                <p className="text-[11.5px] text-muted-foreground flex items-center gap-1.5"><Icon size={14} className={c} /> {l}</p>
                <p className={`text-[20px] md:text-[24px] font-extrabold tracking-tight mt-1 truncate ${l === 'Saldo do mês' ? c : ''}`}>{v}</p>
              </div>
            ))}
          </div>

          <div className="grid lg:grid-cols-3 gap-3 md:gap-4">
            <div className={`${card} lg:col-span-2`}>
              {head('Tarefas', '/fdmc/tarefas', CheckCircle2)}
              <div className="flex gap-2 mb-3">
                <span className="text-[12px] font-semibold bg-surface-2 rounded-full px-3 py-1">{open.length} abertas</span>
                {late.length > 0 && <span className="text-[12px] font-semibold bg-danger/10 text-danger rounded-full px-3 py-1">{late.length} atrasadas</span>}
              </div>
              {nextTasks.length === 0 ? <p className="text-[13px] text-muted-foreground py-4">Nenhuma tarefa aberta. 🎉</p> : (
                <ul className="divide-y divide-line">
                  {nextTasks.map(t => {
                    const isLate = t.due_date && t.due_date < today && t.status !== 'aguardando_cliente'
                    return (
                      <li key={t.id} className="flex items-center justify-between gap-3 py-2.5">
                        <span className="text-[13.5px] truncate">{t.title}</span>
                        <span className={`text-[11.5px] shrink-0 ${isLate ? 'text-danger font-semibold' : 'text-muted-foreground'}`}>{t.due_date ? fmtDay(t.due_date) : 'Sem prazo'}</span>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>

            <AvailableCashCard workspace="fdmc" />

            <div className={card}>
              {head('Próximas reuniões', '/fdmc/reunioes', CalendarDays)}
              {nextMeetings.length === 0 ? <p className="text-[13px] text-muted-foreground py-4">Nada marcado.</p> : (
                <ul className="space-y-2">
                  {nextMeetings.map(m => (
                    <li key={m.id} className="flex items-center gap-3 bg-surface-2 rounded-[14px] px-3 py-2.5">
                      <span className="text-[11px] font-semibold text-muted-foreground w-[74px] shrink-0">{fmtDay(m.meeting_date)}{m.start_time ? ` · ${m.start_time.slice(0, 5)}` : ''}</span>
                      <span className="text-[13px] font-medium truncate">{m.title}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className={`${card} lg:col-span-2`}>
              {head('Metas do mês', '/fdmc/metas', Target)}
              {monthGoals.length === 0 ? <p className="text-[13px] text-muted-foreground py-4">Nenhuma meta neste mês. <Link href="/fdmc/metas" className="underline">Criar meta</Link></p> : (
                <div className="grid sm:grid-cols-2 gap-3">
                  {monthGoals.map(({ g, def, pct }) => (
                    <div key={g.id} className="bg-surface-2 rounded-[16px] p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-semibold truncate">{g.title || def.label}</span>
                        <span className={`text-[12px] font-bold ${pct >= 100 ? 'text-warning' : 'text-success'}`}>{pct}%</span>
                      </div>
                      <div className="mt-2 h-2 rounded-full bg-surface-3 overflow-hidden">
                        <div className="h-full rounded-full" style={{ width: `${Math.max(2, pct)}%`, background: pct >= 100 ? '#f59e0b' : '#22c55e' }} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
