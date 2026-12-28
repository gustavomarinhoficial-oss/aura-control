'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  ClipboardList, ChevronRight, Target, Users, Trophy, Layers, Store, Wallet, FileText, CheckCircle2,
  CalendarDays, ArrowRight, Video, MapPin, Clock, AlertTriangle, BarChart3, Folder, Mail, Phone, Plus, Circle,
} from 'lucide-react'
import { formatBRL } from '@/lib/utils/format'
import { alpha } from '@/lib/utils'
import { buildDiagnostic } from '@/lib/onboarding/format'
import type { Answers } from '@/lib/onboarding/form'
import type { Service, Task } from '@/lib/supabase/types'

type Tab = 'servicos' | 'financeiro' | 'tarefas' | 'documentos' | 'relatorios' | 'diagnostico'

interface ChargeRow { id: string; amount: number | string; due_date: string; paid_at: string | null; status: string }
interface Report { id: string; week_start: string; week_end: string; summary: string; data: { atual: { tarefas_concluidas: number; conteudos_publicados: number } } }
interface MeetingRow { id: string; title: string; type: string; meeting_date: string; start_time: string | null; end_time: string | null; location: string | null; meeting_link: string | null; status: string }
interface Onboarding { status: 'rascunho' | 'enviado' | null; submittedAt: string | null; answers: Answers }

const WD = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']
const MON = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const ddmm = (d: string) => `${Number(d.slice(8, 10))} ${MON[Number(d.slice(5, 7)) - 1]}`
const todayStr = () => new Date().toISOString().slice(0, 10)

function Card({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <div className={`bg-surface rounded-[22px] shadow-card min-w-0 ${className}`}>{children}</div>
}
function Head({ icon: Icon, title, count, action }: { icon: React.ElementType; title: React.ReactNode; count?: number; action?: { label: string; onClick: () => void } }) {
  return (
    <div className="flex items-center justify-between gap-3 mb-3">
      <h3 className="flex items-center gap-2.5 text-[16px] md:text-[17px] font-bold tracking-tight min-w-0">
        <Icon size={19} strokeWidth={1.7} className="text-fg-2 shrink-0" />
        <span className="truncate">{title}</span>
        {count !== undefined && <span className="text-fg-3 font-medium">({count})</span>}
      </h3>
      {action && <button type="button" onClick={action.onClick} className="text-[13px] text-fg-2 hover:text-ink flex items-center gap-1 shrink-0">{action.label} <ArrowRight size={14} /></button>}
    </div>
  )
}

export function ClientOverview({ clientId, clientName, services, charges, tasks, reports, files, contractEnd, email, phone, hideFinance, onTab }: {
  clientId: string
  clientName: string
  services: Service[]
  charges: ChargeRow[]
  tasks: Task[]
  reports: Report[]
  files: Record<string, { name: string; metadata?: { size?: number } }[]>
  contractEnd: string | null
  email: string | null
  phone: string | null
  hideFinance: boolean
  onTab: (t: Tab) => void
}) {
  const [meetings, setMeetings] = useState<MeetingRow[]>([])
  const [onb, setOnb] = useState<Onboarding | null>(null)

  useEffect(() => {
    let alive = true
    fetch(`/api/meetings?client_id=${clientId}`).then(r => r.ok ? r.json() : []).then(d => { if (alive) setMeetings(Array.isArray(d) ? d : []) }).catch(() => {})
    fetch(`/api/clients/${clientId}/onboarding`).then(r => r.ok ? r.json() : null).then(d => { if (alive && d) setOnb(d) }).catch(() => {})
    return () => { alive = false }
  }, [clientId])

  const today = todayStr()

  // ── diagnóstico: só as respostas que resumem o cliente (nada de senha) ──
  const diag = useMemo(() => {
    if (!onb?.answers) return []
    const byKey = new Map<string, string>()
    for (const s of buildDiagnostic(onb.answers)) for (const e of s.entries) if (!e.secret && e.text) byKey.set(e.key, e.text)
    const pick = (...keys: string[]) => keys.map(k => byKey.get(k)).filter(Boolean).join(' · ')
    return [
      { icon: Target, label: 'Objetivo', text: pick('objetivos', 'objetivo_outro') },
      { icon: Users, label: 'Público-alvo', text: pick('publico_alvo') },
      { icon: Trophy, label: 'Metas', text: pick('meta_3m', 'meta_numerica') },
      { icon: Store, label: 'Segmento', text: pick('segmento_detalhe', 'segmento_tipo') },
      { icon: Layers, label: 'Produtos', text: pick('produtos_principais') },
    ].filter(r => r.text)
  }, [onb])
  const diagStatus = onb?.status === 'enviado' ? { label: 'Concluído', cls: 'bg-success/15 text-success' } : onb?.status === 'rascunho' ? { label: 'Em andamento', cls: 'bg-warning/15 text-warning' } : { label: 'Não enviado', cls: 'bg-surface-3 text-muted-foreground' }

  // ── financeiro ──
  const mrr = services.filter(s => s.type === 'recorrente' && s.active).reduce((s, x) => s + Number(x.amount), 0)
  const received = charges.filter(c => c.status === 'pago').reduce((s, c) => s + Number(c.amount), 0)
  const billed = charges.filter(c => c.status !== 'encerrado').reduce((s, c) => s + Number(c.amount), 0)
  const overdue = charges.filter(c => c.status === 'atrasado')
  const in30d = new Date(today + 'T12:00:00'); in30d.setDate(in30d.getDate() + 30)
  const in30 = in30d.toISOString().slice(0, 10)
  const next = charges.filter(c => c.status === 'pendente').sort((a, b) => a.due_date.localeCompare(b.due_date))[0]
  const due30 = charges.filter(c => c.status === 'pendente' && c.due_date <= in30).reduce((s, c) => s + Number(c.amount), 0)
  const pct = billed > 0 ? Math.round((received / billed) * 100) : 0

  // ── tarefas, eventos ──
  const openTasks = tasks.filter(t => t.status !== 'concluido' && !(t as Task & { is_template?: boolean }).is_template)
    .sort((a, b) => (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999'))
  const lateTask = openTasks.find(t => t.due_date && t.due_date < today && t.status !== 'aguardando_cliente')
  const upcoming = meetings.filter(m => m.status !== 'cancelada' && m.meeting_date >= today)
    .sort((a, b) => a.meeting_date.localeCompare(b.meeting_date) || (a.start_time ?? '').localeCompare(b.start_time ?? ''))
    .slice(0, 2)

  const docCount = Object.values(files).reduce((s, l) => s + l.length, 0)
  const FOLDERS: { key: string; label: string; color: string }[] = [
    { key: 'contratos', label: 'Contratos', color: '#ef4444' },
    { key: 'identidade-visual', label: 'Identidade visual', color: '#f59e0b' },
    { key: 'financeiro', label: 'Financeiro', color: '#22c55e' },
    { key: 'outros', label: 'Outros', color: '#a78bfa' },
  ]

  const statusRows = [
    contractEnd
      ? { ok: contractEnd >= today, title: contractEnd >= today ? 'Contrato em vigor' : 'Contrato vencido', sub: `Válido até ${contractEnd.slice(8, 10)}/${contractEnd.slice(5, 7)}/${contractEnd.slice(0, 4)}` }
      : { ok: true, title: 'Contrato sem fim definido', sub: (files.contratos?.length ?? 0) > 0 ? 'Contrato no Documentos' : 'Anexe o contrato em Documentos' },
    ...(!hideFinance ? [overdue.length === 0
      ? { ok: true, title: 'Financeiro em dia', sub: next ? `Próx. pagamento: ${next.due_date.slice(8, 10)}/${next.due_date.slice(5, 7)}` : 'Sem cobranças em aberto' }
      : { ok: false, title: `${overdue.length} cobrança${overdue.length > 1 ? 's' : ''} em atraso`, sub: formatBRL(overdue.reduce((s, c) => s + Number(c.amount), 0)) }] : []),
    lateTask
      ? { ok: false, title: 'Entrega pendente', sub: `${lateTask.title} (prazo ${lateTask.due_date!.slice(8, 10)}/${lateTask.due_date!.slice(5, 7)})`, tab: 'tarefas' as Tab }
      : { ok: true, title: 'Entregas em dia', sub: openTasks.length ? `${openTasks.length} tarefa${openTasks.length > 1 ? 's' : ''} aberta${openTasks.length > 1 ? 's' : ''}` : 'Nenhuma tarefa aberta' },
  ]

  return (
    <div className="space-y-4">
      {/* números rápidos (celular) */}
      {!hideFinance && (
        <div className="grid grid-cols-2 gap-2.5 lg:hidden" data-private="">
          {[
            { icon: Wallet, label: 'MRR', value: formatBRL(mrr) },
            { icon: CalendarDays, label: 'Próx. pagamento', value: next ? ddmm(next.due_date) : '—' },
            { icon: CheckCircle2, label: 'Recebido', value: formatBRL(received), sub: `${pct}% do cobrado`, tone: 'text-success' },
            { icon: FileText, label: 'Total cobrado', value: formatBRL(billed) },
          ].map(k => (
            <Card key={k.label} className="p-3.5">
              <k.icon size={18} strokeWidth={1.7} className={k.tone ?? 'text-fg-2'} />
              <p className="text-[12px] text-fg-2 mt-2">{k.label}</p>
              <p className="text-[17px] font-bold tabular-nums truncate">{k.value}</p>
              {k.sub && <p className="text-[11.5px] text-muted-foreground">{k.sub}</p>}
            </Card>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Diagnóstico */}
        <Card className={`p-4 md:p-5 ${hideFinance ? 'lg:col-span-12' : 'lg:col-span-7'}`}>
          <button type="button" onClick={() => onTab('diagnostico')} className="w-full flex items-start gap-3 text-left mb-3">
            <ClipboardList size={22} strokeWidth={1.6} className="text-fg-2 mt-0.5 shrink-0" />
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2 flex-wrap">
                <span className="text-[16px] md:text-[17px] font-bold tracking-tight">Diagnóstico (Onboarding)</span>
                <span className={`text-[11.5px] font-semibold px-2.5 py-0.5 rounded-full ${diagStatus.cls}`}>{diagStatus.label}</span>
              </span>
              <span className="block text-[12.5px] text-muted-foreground">Principais informações do cliente e do projeto.</span>
            </span>
            <ChevronRight size={18} className="text-muted-foreground shrink-0 mt-1" />
          </button>
          {diag.length === 0 ? (
            <p className="text-[13px] text-muted-foreground py-6 text-center">{onb?.status ? 'O cliente ainda não respondeu as perguntas principais.' : 'Diagnóstico ainda não enviado. Abra para mandar o link ao cliente.'}</p>
          ) : (
            <div className="divide-y divide-line border-t border-line">
              {diag.map(r => (
                <div key={r.label} className="grid grid-cols-[22px_96px_1fr] md:grid-cols-[22px_130px_1fr] gap-2.5 items-start py-2.5">
                  <r.icon size={16} strokeWidth={1.7} className="text-fg-2 mt-0.5" />
                  <span className="text-[13px] font-semibold">{r.label}</span>
                  <span className="text-[13px] text-fg-2 line-clamp-2">{r.text}</span>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Financeiro + serviços */}
        {!hideFinance && (
          <div className="lg:col-span-5 space-y-4 min-w-0">
            <Card className="p-4 md:p-5 hidden lg:block">
              <div data-private="">
                <Head icon={Wallet} title="Financeiro do cliente" action={{ label: 'Abrir', onClick: () => onTab('financeiro') }} />
                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-3 xl:col-span-1 rounded-[16px] bg-surface-2/60 px-3.5 py-3">
                    <p className="text-[12px] text-fg-2">MRR (mensal)</p>
                    <p className="text-[19px] font-extrabold tabular-nums tracking-tight">{formatBRL(mrr)}</p>
                  </div>
                  <div className="col-span-3 sm:col-span-1 xl:col-span-1 rounded-[16px] bg-surface-2/60 px-3.5 py-3">
                    <p className="text-[12px] text-fg-2">Total cobrado</p>
                    <p className="text-[15px] font-bold tabular-nums">{formatBRL(billed)}</p>
                  </div>
                  <div className="col-span-3 sm:col-span-2 xl:col-span-1 rounded-[16px] bg-surface-2/60 px-3.5 py-3">
                    <p className="text-[12px] text-fg-2 flex items-center gap-1"><CheckCircle2 size={12} className="text-success" /> Total recebido</p>
                    <p className="text-[15px] font-bold tabular-nums">{formatBRL(received)}</p>
                  </div>
                </div>
                <div className="mt-3">
                  <div className="h-2 rounded-full bg-surface-3 overflow-hidden"><div className="h-full rounded-full bg-success" style={{ width: `${pct}%` }} /></div>
                  <p className="text-[11px] text-muted-foreground text-right mt-1">{pct}% do cobrado já recebido</p>
                </div>
                <div className="grid grid-cols-3 gap-2 mt-1 text-[12px]">
                  <div><p className="text-fg-3">Próximo pagamento</p><p className="text-[14px] font-semibold">{next ? `${ddmm(next.due_date)} ${next.due_date.slice(0, 4)}` : '—'}</p></div>
                  <div><p className="text-fg-3">A receber (30 dias)</p><p className="text-[14px] font-semibold tabular-nums">{formatBRL(due30)}</p></div>
                  <div className="flex items-center justify-end gap-1.5">
                    {overdue.length === 0
                      ? <><CheckCircle2 size={20} className="text-success" /><span className="text-[14px] font-semibold text-success">Em dia</span></>
                      : <><AlertTriangle size={18} className="text-danger" /><span className="text-[14px] font-semibold text-danger">Atrasado</span></>}
                  </div>
                </div>
              </div>
            </Card>

            <Card className="p-4 md:p-5">
              <Head icon={Layers} title="Serviços contratados" action={{ label: 'Ver todos', onClick: () => onTab('servicos') }} />
              <div className="flex flex-wrap gap-2">
                {services.filter(s => s.active).length === 0 && <p className="text-[13px] text-muted-foreground">Nenhum serviço ativo.</p>}
                {services.filter(s => s.active).map((s, i) => (
                  <span key={s.id} className={`text-[12.5px] font-medium px-3 py-1.5 rounded-[11px] ${i === 0 ? 'bg-success/12 text-success ring-1 ring-success/30' : 'bg-surface-2 text-fg-2'}`}>{s.name}</span>
                ))}
              </div>
            </Card>
          </div>
        )}

        {/* Tarefas */}
        <Card className="p-4 md:p-5 lg:col-span-5">
          <Head icon={ClipboardList} title="Tarefas do cliente" count={openTasks.length} action={{ label: 'Ver todas', onClick: () => onTab('tarefas') }} />
          {openTasks.length === 0 && <p className="text-[13px] text-muted-foreground py-6 text-center">Nenhuma tarefa aberta.</p>}
          <div className="divide-y divide-line">
            {openTasks.slice(0, 5).map(t => {
              const late = !!t.due_date && t.due_date < today && t.status !== 'aguardando_cliente'
              const pr = t.priority === 'alta' ? { l: 'Alta', c: '#f87171' } : t.priority === 'media' ? { l: 'Média', c: '#fbbf24' } : { l: 'Baixa', c: '#60a5fa' }
              return (
                <div key={t.id} className="flex items-center gap-3 py-2.5">
                  <Circle size={18} strokeWidth={1.6} className="text-fg-3 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[13.5px] font-medium truncate">{t.title}</p>
                    {t.status === 'aguardando_cliente' && <p className="text-[11.5px] text-muted-foreground">esperando cliente</p>}
                  </div>
                  <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full shrink-0" style={{ color: pr.c, background: alpha(pr.c, '1f') }}>{pr.l}</span>
                  <span className={`text-[12px] tabular-nums w-[52px] text-right shrink-0 ${late ? 'text-danger font-semibold' : t.due_date === today ? 'text-warning font-semibold' : 'text-fg-2'}`}>
                    {!t.due_date ? '—' : t.due_date === today ? 'Hoje' : ddmm(t.due_date)}
                  </span>
                </div>
              )
            })}
          </div>
        </Card>

        {/* Próximos eventos */}
        <Card className="p-4 md:p-5 lg:col-span-4">
          <Head icon={CalendarDays} title="Próximos eventos" />
          {upcoming.length === 0 && <p className="text-[13px] text-muted-foreground py-6 text-center">Nada marcado.</p>}
          <div className="space-y-2.5">
            {upcoming.map(m => {
              const color = m.type === 'captacao' ? '#34d399' : '#a78bfa'
              const Icon = m.type === 'captacao' ? Video : Users
              const d = new Date(m.meeting_date + 'T12:00:00')
              const place = m.meeting_link ? 'Online' : m.location
              return (
                <div key={m.id} className="flex items-start gap-3 p-3 rounded-[16px] bg-surface-2/50">
                  <span className="w-11 h-11 rounded-full flex items-center justify-center shrink-0" style={{ background: alpha(color, '22'), color }}><Icon size={19} strokeWidth={1.7} /></span>
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-semibold truncate">{m.title}</p>
                    <p className="text-[12px] text-fg-2 flex items-center gap-1.5 mt-0.5"><Clock size={12} />{Number(m.meeting_date.slice(8, 10))} {MON[d.getMonth()]} ({WD[d.getDay()]}){m.start_time ? ` · ${m.start_time.slice(0, 5)}${m.end_time ? ` – ${m.end_time.slice(0, 5)}` : ''}` : ''}</p>
                    {place && <p className="text-[12px] text-fg-2 flex items-center gap-1.5 truncate"><MapPin size={12} className="shrink-0" />{place}</p>}
                  </div>
                </div>
              )
            })}
          </div>
        </Card>

        {/* Status do cliente */}
        <Card className="p-4 md:p-5 lg:col-span-3">
          <Head icon={BarChart3} title="Status do cliente" />
          <div className="space-y-2">
            {statusRows.map(r => (
              <button key={r.title} type="button" disabled={!('tab' in r)} onClick={() => 'tab' in r && r.tab && onTab(r.tab)}
                className={`w-full flex items-start gap-2.5 text-left rounded-[14px] p-2 ${r.ok ? '' : 'bg-warning/10 ring-1 ring-warning/25'}`}>
                {r.ok ? <CheckCircle2 size={20} className="text-success shrink-0" /> : <AlertTriangle size={19} className="text-warning shrink-0" />}
                <span className="min-w-0">
                  <span className={`block text-[13px] font-semibold ${r.ok ? '' : 'text-warning'}`}>{r.title}</span>
                  <span className="block text-[11.5px] text-muted-foreground truncate" data-private={r.title.includes('cobrança') ? '' : undefined}><span>{r.sub}</span></span>
                </span>
              </button>
            ))}
          </div>
          {(email || phone) && (
            <div className="mt-3 pt-3 border-t border-line space-y-1.5 text-[12px] text-fg-2">
              {email && <p className="flex items-center gap-2 truncate"><Mail size={13} className="shrink-0" />{email}</p>}
              {phone && <p className="flex items-center gap-2"><Phone size={13} className="shrink-0" />{phone}</p>}
            </div>
          )}
        </Card>

        {/* Relatórios */}
        <Card className="p-4 md:p-5 lg:col-span-5">
          <Head icon={BarChart3} title="Relatórios recentes" action={{ label: 'Ver todos', onClick: () => onTab('relatorios') }} />
          {reports.length === 0 && <p className="text-[13px] text-muted-foreground py-4 text-center">Nenhum relatório ainda.</p>}
          <div className="space-y-2">
            {reports.slice(0, 2).map(r => (
              <button key={r.id} type="button" onClick={() => onTab('relatorios')} className="w-full flex items-center gap-3 p-3 rounded-[16px] bg-surface-2/50 hover:bg-surface-2 text-left">
                <span className="w-11 h-11 rounded-[12px] bg-surface-3 flex items-center justify-center shrink-0"><BarChart3 size={18} className="text-fg-2" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13.5px] font-semibold">Semana {r.week_start.slice(8, 10)}/{r.week_start.slice(5, 7)} – {r.week_end.slice(8, 10)}/{r.week_end.slice(5, 7)}</span>
                  <span className="block text-[12px] text-muted-foreground truncate">{r.data?.atual ? `${r.data.atual.tarefas_concluidas} tarefas feitas · ${r.data.atual.conteudos_publicados} conteúdos publicados` : r.summary}</span>
                </span>
                <ChevronRight size={16} className="text-muted-foreground shrink-0" />
              </button>
            ))}
          </div>
        </Card>

        {/* Documentos */}
        <Card className="p-4 md:p-5 lg:col-span-7">
          <Head icon={Folder} title={`Documentos do ${clientName.length > 18 ? 'cliente' : clientName}`} count={docCount} action={{ label: 'Ver todos', onClick: () => onTab('documentos') }} />
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {FOLDERS.map(f => (
              <button key={f.key} type="button" onClick={() => onTab('documentos')} className="flex items-center gap-2.5 p-3 rounded-[16px] bg-surface-2/50 hover:bg-surface-2 text-left min-w-0">
                <span className="w-9 h-10 rounded-[8px] flex items-center justify-center shrink-0" style={{ background: alpha(f.color, '26'), color: f.color }}><FileText size={17} /></span>
                <span className="min-w-0">
                  <span className="block text-[12.5px] font-semibold truncate">{f.label}</span>
                  <span className="block text-[11.5px] text-muted-foreground">{files[f.key]?.length ?? 0} arquivo{(files[f.key]?.length ?? 0) !== 1 ? 's' : ''}</span>
                </span>
              </button>
            ))}
            <button type="button" onClick={() => onTab('documentos')} className="col-span-2 sm:col-span-1 flex flex-col items-center justify-center gap-1 p-3 rounded-[16px] ring-1 ring-line-strong hover:bg-surface-2 text-[12.5px] font-medium">
              <Plus size={18} /> Adicionar
            </button>
          </div>
        </Card>
      </div>
    </div>
  )
}
