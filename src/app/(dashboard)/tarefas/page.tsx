'use client'

import { useEffect, useState, useCallback, useRef } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { PageHeader, btnPrimary, btnSecondary, btnIcon } from '@/components/ui/kit'
import { Plus, Circle, Loader2, CheckCircle2, Trash2, AlertCircle, Calendar, ChevronDown, ChevronRight, Check, Edit2, Upload, Download, X, FileSpreadsheet, Hourglass, History, RotateCcw, FileText, Repeat, Copy, Pause, Play, MessageSquare, Paperclip, Link2, Send, AlarmClock, Layers, Clock, PlayCircle, ChevronUp, ChevronLeft, ArrowLeft } from 'lucide-react'
import { fridayOf, needsReview } from '@/lib/tasks/due'
import { describeRecurrence, nextRun, WEEKDAY_SHORT, type Recurrence } from '@/lib/tasks/recurrence'
import { leadOptionValue, decodeEntitySelect } from '@/lib/utils/entitySelect'
import { useRole } from '@/lib/hooks/useRole'
import { JULIA_TASK_MEMBERS, ROLE_NAME } from '@/lib/roles'
import { VoiceDictation } from '@/components/domain/reunioes/VoiceDictation'
import { ClientAvatar } from '@/components/domain/ClientAvatar'
import { useLogoColors } from '@/lib/logoColor'
import { createClient } from '@/lib/supabase/client'
import { isNewReport, reportsSeenAt } from '@/lib/tasks/reportSeen'
import type { Task, TaskStatus, Member, TaskItem } from '@/lib/supabase/types'
import { alpha } from '@/lib/utils'
import { HubSelect } from '@/components/ui/HubSelect'

interface Client { id: string; name: string; logo_url?: string | null }

const WAIT_COLOR = '#a78bfa'

// Cliente usado nas tarefas internas
const isOwlClient = (name: string) => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().includes('owl creative')
interface Lead { id: string; company_name: string }

// "14:30:00" -> "14h30"; "09:00" -> "9h"
const TASK_GROUP = 'bg-surface rounded-[18px] shadow-card overflow-hidden divide-y divide-line'
const TL = 'block text-[12.5px] md:text-[13px] font-medium text-fg-2 mb-1.5'

function formatTime(t: string | null | undefined): string {
  if (!t) return ''
  const [h, m] = t.split(':')
  return `${Number(h)}h${m && m !== '00' ? m : ''}`
}

function MemberAvatar({ member, size = 20 }: { member: { initials: string; color: string; name: string; avatar_url?: string | null }; size?: number }) {
  if (member.avatar_url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={member.avatar_url} alt={member.name} title={member.name} style={{ width: size, height: size }} className="rounded-full object-cover border border-line shrink-0 cursor-default" />
  }
  return (
    <div
      title={member.name}
      style={{ width: size, height: size, backgroundColor: alpha(member.color, '33'), borderColor: alpha(member.color, '66'), fontSize: size * 0.38 }}
      className="rounded-full border flex items-center justify-center font-semibold shrink-0 cursor-default"
    >
      <span style={{ color: member.color }}>{member.initials}</span>
    </div>
  )
}

function AssigneeAvatars({ assignees, size = 18 }: { assignees: Task['assignees']; size?: number }) {
  if (!assignees || assignees.length === 0) return null
  return (
    <div className="flex items-center -space-x-1.5">
      {assignees.map(a => <MemberAvatar key={a.id} member={a} size={size} />)}
    </div>
  )
}

function AssigneeMultiSelect({ members, value, onChange }: { members: Member[]; value: string[]; onChange: (ids: string[]) => void }) {
  function toggle(id: string) {
    onChange(value.includes(id) ? value.filter(v => v !== id) : [...value, id])
  }
  if (members.length === 0) return <p className="text-xs text-muted-foreground">Nenhum membro cadastrado</p>
  return (
    <div className="flex flex-wrap gap-1.5">
      {members.map(m => {
        const active = value.includes(m.id)
        return (
          <button
            key={m.id}
            type="button"
            onClick={() => toggle(m.id)}
            className={`flex items-center gap-1.5 pl-1.5 pr-2.5 py-1 rounded-full border text-xs font-medium transition-colors ${
              active
                ? 'border-ink bg-ink/15 text-ink'
                : 'border-line text-muted-foreground hover:border-line-strong hover:text-foreground'
            }`}
          >
            <MemberAvatar member={m} size={16} />
            {m.name}
          </button>
        )
      })}
    </div>
  )
}

function TaskChecklist({ taskId, onCounts }: { taskId: string; onCounts?: (done: number, total: number) => void }) {
  const [items, setItems] = useState<TaskItem[]>([])

  const loadItems = useCallback(() => {
    fetch(`/api/task-items?task_id=${taskId}`).then(r => r.json()).then(d => setItems(Array.isArray(d) ? d : [])).catch(() => {})
  }, [taskId])

  useEffect(() => { loadItems() }, [loadItems])

  async function toggleItem(id: string, completed: boolean) {
    const next = items.map(i => i.id === id ? { ...i, completed: !completed } : i)
    setItems(next)
    onCounts?.(next.filter(i => i.completed).length, next.length)
    await fetch(`/api/task-items/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ completed: !completed }),
    })
  }

  async function deleteItem(id: string) {
    const next = items.filter(i => i.id !== id)
    setItems(next)
    onCounts?.(next.filter(i => i.completed).length, next.length)
    await fetch(`/api/task-items/${id}`, { method: 'DELETE' })
  }

  const done = items.filter(i => i.completed).length

  return (
    <div className="mt-3 pt-3 border-t border-line space-y-1.5">
      {items.length > 0 && (
        <div className="flex items-center gap-2 mb-2">
          <div className="flex-1 h-1 bg-surface-3 rounded-full overflow-hidden">
            <div className={`h-full rounded-full transition-all ${done === items.length ? 'bg-success' : 'bg-ink'}`} style={{ width: `${Math.round((done / items.length) * 100)}%` }} />
          </div>
          <span className={`text-[11px] shrink-0 ${done === items.length ? 'text-success' : 'text-muted-foreground'}`}>{done}/{items.length}</span>
        </div>
      )}
      {items.map(item => (
        <div key={item.id} className="group flex items-center gap-2">
          <button
            onClick={() => toggleItem(item.id, item.completed)}
            className={`w-3.5 h-3.5 rounded border shrink-0 flex items-center justify-center transition-colors ${
              item.completed ? 'bg-success border-success' : 'border-line-strong hover:border-success'
            }`}
          >
            {item.completed && <Check size={8} className="text-white" />}
          </button>
          <span className={`text-xs flex-1 ${item.completed ? 'text-success' : 'text-foreground'}`}>{item.title}</span>
          <button
            onClick={() => deleteItem(item.id)}
            className="opacity-100 md:opacity-0 md:group-hover:opacity-100 text-muted-foreground hover:text-danger transition-all"
          >
            <Trash2 size={10} />
          </button>
        </div>
      ))}
    </div>
  )
}

// ── datas no fuso de Brasília ──────────────────────────────────────────────
const brToday = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
const brNowHHMM = () => new Date().toLocaleTimeString('en-GB', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' })
const brDateOf = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
function addDaysStr(date: string, n: number): string {
  const d = new Date(date + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
const dayDiff = (from: string, to: string) => Math.round((Date.parse(to + 'T12:00:00Z') - Date.parse(from + 'T12:00:00Z')) / 86_400_000)
// segunda e domingo da semana de "today"
function weekOf(today: string) {
  const dow = new Date(today + 'T12:00:00Z').getUTCDay() // 0 = domingo
  const monday = addDaysStr(today, dow === 0 ? -6 : 1 - dow)
  return { monday, sunday: addDaysStr(monday, 6) }
}
const ddmm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`
const firstName = (s: string) => s.trim().split(/\s+/)[0]?.toLowerCase() ?? ''

function dueLabel(t: Task, today: string): string | null {
  if (!t.due_date) return null
  if (t.due_kind === 'ate_sexta') {
    if (needsReview(t, today)) return `Até sexta (${ddmm(t.due_date)})`
    return t.due_date === today ? 'Até hoje (sexta)' : `Até sexta, ${ddmm(t.due_date)}`
  }
  const time = t.due_time ? ` · ${formatTime(t.due_time)}` : ''
  if (t.due_date === today) return `Hoje${time}`
  if (t.due_date === addDaysStr(today, 1)) return `Amanhã${time}`
  if (t.due_date === addDaysStr(today, -1)) return `Ontem${time}`
  if (t.due_date < today) {
    const n = dayDiff(t.due_date, today)
    return `${ddmm(t.due_date)} · ${n} dias de atraso`
  }
  const wd = new Date(t.due_date + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')
  return `${wd}, ${ddmm(t.due_date)}${time}`
}

// Tarefa da OWL sem cliente (nem lead, nem "todos os clientes", nem várias empresas no checklist)
const missingClient = (t: Task) => (t.workspace ?? 'owl') === 'owl' && !t.client_id && !t.lead_id && !t.is_global && !(t.items_total ?? 0)

function sortByDue(a: Task, b: Task) {
  if (!a.due_date && !b.due_date) return a.title.localeCompare(b.title)
  if (!a.due_date) return 1
  if (!b.due_date) return -1
  return a.due_date.localeCompare(b.due_date) || (a.due_time ?? '99').localeCompare(b.due_time ?? '99')
}

type Block = { key: string; title: string; hint?: string; tone?: 'red' | 'muted' | 'wait'; items: Task[] }

export function TarefasView({ workspace = 'owl' }: { workspace?: 'owl' | 'fdmc' } = {}) {
  const role = useRole()
  const isJulia = role === 'julia'
  const searchParams = useSearchParams()
  const highlightId = searchParams.get('task')
  const pessoaParam = searchParams.get('pessoa')

  const [tasks, setTasks] = useState<Task[]>([])
  const [clients, setClients] = useState<Client[]>([])
  const [leads, setLeads] = useState<Lead[]>([])
  const [members, setMembers] = useState<Member[]>([])
  const [loading, setLoading] = useState(true)
  const [showNew, setShowNew] = useState(false)
  // Atalhos do menu lateral: ?novo=... abre a janela de criar direto
  useEffect(() => {
    const novo = new URLSearchParams(window.location.search).get('novo')
    if (!novo) return
    window.history.replaceState(null, '', window.location.pathname)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setShowNew(true)
  }, [])
  const [showImport, setShowImport] = useState(false)
  const [activeTab, setActiveTab] = useState<'todas' | 'aguardando' | 'concluidas' | 'modelos' | 'recorrentes'>('todas')
  const [templates, setTemplates] = useState<Task[]>([])
  const [recurrences, setRecurrences] = useState<Recurrence[]>([])
  // Nova tarefa: única, recorrente ou modelo; e se veio de "Usar modelo"
  const [newMode, setNewMode] = useState<NewMode>('unica')
  const [newTemplateId, setNewTemplateId] = useState<string | undefined>(undefined)
  // Marcar "aguardando cliente": pede a data de retorno
  const [waitTask, setWaitTask] = useState<Task | null>(null)
  // null = ainda não escolheu: usa a pessoa do link (?pessoa=) ou quem está logado
  const [ownerChoice, setOwnerChoice] = useState<string | null>(null)
  const [expandedTask, setExpandedTask] = useState<string | null>(null)
  const [editingTask, setEditingTask] = useState<Task | null>(null)
  const [pulseTask, setPulseTask] = useState<string | null>(null)
  const [showDoneWeek, setShowDoneWeek] = useState(false)
  const [pickedDay, setPickedDay] = useState<string | null>(null)
  // grupos abertos/fechados (fica salvo neste aparelho)
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    try { setCollapsed(JSON.parse(localStorage.getItem('aura_task_groups') ?? '{}')) } catch {}
  }, [])
  const toggleSection = (key: string) => setCollapsed(c => { const n = { ...c, [key]: !c[key] }; try { localStorage.setItem('aura_task_groups', JSON.stringify(n)) } catch {}; return n })
  // Concluir com um clique: a tarefa fica marcada por ~2,5s e depois sai da lista
  const [leaving, setLeaving] = useState<Record<string, true>>({})
  const [toast, setToast] = useState<{ id: string; title: string; prev: TaskStatus } | null>(null)
  const [askComplete, setAskComplete] = useState<Task | null>(null)
  const leaveTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>())
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  // logo e cor principal da logo de cada cliente, pra identificar a tarefa de longe
  const logoColors = useLogoColors(clients.map(c => c.logo_url))
  const clientById = new Map(clients.map(c => [c.id, c]))

  const load = useCallback(async () => {
    setLoading(true)
    const [tasksRes, clientsRes, leadsRes, membersRes, templatesRes, recRes] = await Promise.all([
      fetch(`/api/tasks?workspace=${workspace}`).then(r => r.json()).catch(() => []),
      fetch('/api/clients').then(r => r.json()).catch(() => []),
      fetch('/api/leads').then(r => r.json()).catch(() => []),
      fetch('/api/members').then(r => r.json()).catch(() => []),
      fetch(`/api/tasks?workspace=${workspace}&templates=1`).then(r => r.json()).catch(() => []),
      fetch(`/api/task-recurrences?workspace=${workspace}`).then(r => r.json()).catch(() => []),
    ])
    setTasks(Array.isArray(tasksRes) ? tasksRes : [])
    setTemplates(Array.isArray(templatesRes) ? templatesRes : [])
    setRecurrences(Array.isArray(recRes) ? recRes : [])
    setClients(Array.isArray(clientsRes) ? clientsRes : [])
    setLeads(Array.isArray(leadsRes) ? leadsRes : [])
    setMembers(Array.isArray(membersRes) ? membersRes : [])
    setLoading(false)
  }, [workspace])

  useEffect(() => { load() }, [load])

  // relatórios semanais novos (número piscando no botão "Relatórios", só sócios)
  const [newReports, setNewReports] = useState(0)
  const canSeeReports = workspace === 'owl' && role !== 'julia' && role !== 'mariana'
  useEffect(() => {
    if (!canSeeReports) return
    let alive = true
    fetch('/api/task-reports').then(r => (r.ok ? r.json() : [])).then((rows: { kind: string; created_at: string }[]) => {
      if (!alive || !Array.isArray(rows)) return
      const seen = reportsSeenAt()
      setNewReports(rows.filter(r => r.kind === 'semanal' && isNewReport(r.created_at, seen)).length)
    }).catch(() => {})
    return () => { alive = false }
  }, [canSeeReports])

  // atualiza a tela a cada 30s: "faltam X" e o piscar do prazo acabando
  const [, setClock] = useState(0)
  useEffect(() => {
    const i = setInterval(() => setClock(c => c + 1), 30_000)
    return () => clearInterval(i)
  }, [])

  // Para Julia: mostrar apenas tarefas e pessoas da Julia e do Gabriel
  const baseTasks = isJulia
    ? tasks.filter(t => t.assignees?.some(a => JULIA_TASK_MEMBERS.includes(a.name)))
    : tasks
  const visibleMembers = isJulia
    ? members.filter(m => JULIA_TASK_MEMBERS.includes(m.name))
    : members

  // Quem está logado aparece primeiro e a tela abre nas tarefas dele; "Todos" fica por último
  const me = ROLE_NAME[role] ? visibleMembers.find(m => firstName(m.name) === firstName(ROLE_NAME[role])) : undefined
  const fromLink = pessoaParam ? visibleMembers.find(m => firstName(m.name) === firstName(pessoaParam)) : undefined
  const activeOwner = ownerChoice ?? fromLink?.name ?? me?.name ?? 'todos'
  const people = [...(me ? [me] : []), ...visibleMembers.filter(m => m.id !== me?.id)]

  // Veio de um link "Ver tarefa" (ex: do Omar ou de uma notificação) — acha a tarefa, foca a aba certa e destaca
  useEffect(() => {
    if (!highlightId || loading || tasks.length === 0) return
    const target = tasks.find(t => t.id === highlightId)
    if (!target) return
    setActiveTab(target.status === 'concluido' ? 'concluidas' : 'todas')
    if (activeOwner !== 'todos' && !target.assignees?.some(a => a.name === activeOwner)) setOwnerChoice('todos')
    setPulseTask(highlightId)
    setExpandedTask(highlightId)
    const timer = setTimeout(() => {
      document.getElementById(`task-${highlightId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 80)
    const clear = setTimeout(() => setPulseTask(null), 2500)
    return () => { clearTimeout(timer); clearTimeout(clear) }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [highlightId, loading, tasks.length])

  useEffect(() => {
    const timers = leaveTimers.current
    return () => { timers.forEach(clearTimeout); if (toastTimer.current) clearTimeout(toastTimer.current) }
  }, [])

  async function patchTask(id: string, body: Record<string, unknown>) {
    const res = await fetch(`/api/tasks/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    return res.ok
  }

  async function updateStatus(id: string, status: TaskStatus) {
    setTasks(prev => prev.map(t => t.id === id ? { ...t, status } : t))
    await patchTask(id, { status })
  }

  function dropLeaving(id: string) {
    setLeaving(l => { const next = { ...l }; delete next[id]; return next })
  }

  function requestComplete(task: Task) {
    const open = (task.items_total ?? 0) - (task.items_done ?? 0)
    if (open > 0) { setAskComplete(task); return }
    complete(task)
  }

  async function complete(task: Task) {
    const prev = task.status
    setLeaving(l => ({ ...l, [task.id]: true }))
    setToast({ id: task.id, title: task.title, prev })
    if (toastTimer.current) clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(null), 6000)
    leaveTimers.current.set(task.id, setTimeout(() => {
      setTasks(ts => ts.map(x => x.id === task.id ? { ...x, status: 'concluido', completed_at: new Date().toISOString() } : x))
      dropLeaving(task.id)
      leaveTimers.current.delete(task.id)
    }, 2500))
    if (!(await patchTask(task.id, { status: 'concluido' }))) {
      clearTimeout(leaveTimers.current.get(task.id)); leaveTimers.current.delete(task.id)
      dropLeaving(task.id)
      setTasks(ts => ts.map(x => x.id === task.id ? { ...x, status: prev, completed_at: null } : x))
      setToast(null)
      alert('Não consegui concluir a tarefa. Tente de novo.')
    }
  }

  async function undoComplete() {
    if (!toast) return
    const { id, prev } = toast
    clearTimeout(leaveTimers.current.get(id)); leaveTimers.current.delete(id)
    dropLeaving(id)
    setTasks(ts => ts.map(x => x.id === id ? { ...x, status: prev, completed_at: null } : x))
    setToast(null)
    await patchTask(id, { status: prev })
  }

  // Cliente respondeu: volta para "a fazer" e limpa a data de retorno
  async function clientAnswered(task: Task) {
    setTasks(ts => ts.map(x => x.id === task.id ? { ...x, status: 'pendente', follow_up_date: null } : x))
    await patchTask(task.id, { status: 'pendente' })
  }

  async function setWaiting(task: Task, followUp: string) {
    const res = await fetch(`/api/tasks/${task.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'aguardando_cliente', follow_up_date: followUp }),
    })
    if (!res.ok) { const j = await res.json().catch(() => ({})); return j.error ?? 'Não consegui salvar.' }
    setTasks(ts => ts.map(x => x.id === task.id ? { ...x, status: 'aguardando_cliente', follow_up_date: followUp } : x))
    return null
  }

  function openNew(mode: NewMode, templateId?: string) {
    setNewMode(mode); setNewTemplateId(templateId); setShowNew(true)
  }

  async function toggleRecurrence(r: Recurrence) {
    const res = await fetch(`/api/task-recurrences/${r.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ active: !r.active }) })
    if (res.ok) { const j = await res.json(); setRecurrences(rs => rs.map(x => x.id === r.id ? j : x)) }
  }

  async function deleteRecurrence(r: Recurrence) {
    if (!confirm(`Apagar a recorrência "${r.title}"? As tarefas que ela já criou continuam.`)) return
    setRecurrences(rs => rs.filter(x => x.id !== r.id))
    await fetch(`/api/task-recurrences/${r.id}`, { method: 'DELETE' })
  }

  async function deleteTemplate(t: Task) {
    if (!confirm(`Apagar o modelo "${t.title}"?`)) return
    setTemplates(ts => ts.filter(x => x.id !== t.id))
    await fetch(`/api/tasks/${t.id}`, { method: 'DELETE' })
  }

  async function reopen(task: Task) {
    setTasks(ts => ts.map(x => x.id === task.id ? { ...x, status: 'pendente', completed_at: null } : x))
    await patchTask(task.id, { status: 'pendente' })
  }

  async function deleteTask(task: Task) {
    if (!confirm(`Apagar a tarefa "${task.title}"?`)) return
    setTasks(prev => prev.filter(t => t.id !== task.id))
    await fetch(`/api/tasks/${task.id}`, { method: 'DELETE' })
  }

  const today = brToday()
  const nowHHMM = brNowHHMM()
  const { monday, sunday } = weekOf(today)
  const isOverdue = (t: Task) => t.status !== 'concluido' && t.status !== 'aguardando_cliente' && !!t.due_date && (t.due_date < today || (t.due_date === today && !!t.due_time && t.due_time.slice(0, 5) < nowHHMM))

  const ownerFiltered = activeOwner === 'todos'
    ? baseTasks
    : baseTasks.filter(t => t.assignees?.some(a => a.name === activeOwner))

  // tarefas abertas (as que acabaram de ser marcadas ficam no lugar até sair)
  const waitingTasks = ownerFiltered.filter(t => t.status === 'aguardando_cliente')
    .sort((a, b) => (a.follow_up_date ?? '9999').localeCompare(b.follow_up_date ?? '9999'))
  const openTasks = ownerFiltered.filter(t => t.status !== 'concluido' && t.status !== 'aguardando_cliente').sort(sortByDue)
  const blocks: Block[] = [
    { key: 'atrasadas', title: 'Atrasadas', tone: 'red', items: openTasks.filter(isOverdue) },
    { key: 'hoje', title: `Hoje, ${new Date(today + 'T12:00:00').toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })}`, items: openTasks.filter(t => t.due_date === today && !isOverdue(t)) },
    { key: 'aguardando', title: 'Aguardando cliente', tone: 'wait', hint: waitingTasks.some(t => t.follow_up_date && t.follow_up_date <= today) ? `${waitingTasks.filter(t => t.follow_up_date && t.follow_up_date <= today).length} para cobrar hoje` : undefined, items: waitingTasks },
    { key: 'fixas', title: 'Fixas', hint: 'sem prazo', tone: 'muted', items: openTasks.filter(t => !t.due_date) },
    { key: 'semana', title: 'Esta semana', items: openTasks.filter(t => !!t.due_date && t.due_date > today && t.due_date <= sunday) },
    { key: 'depois', title: 'Mais pra frente', items: openTasks.filter(t => !!t.due_date && t.due_date > sunday) },
  ]
  const ownerId = activeOwner === 'todos' ? null : members.find(m => m.name === activeOwner)?.id
  const ownerRecurrences = ownerId ? recurrences.filter(r => r.assignee_ids?.includes(ownerId)) : recurrences
  const doneAt = (t: Task) => (t.completed_at ? brDateOf(t.completed_at) : null)
  const doneWeek = ownerFiltered
    .filter(t => t.status === 'concluido' && (doneAt(t) ?? '') >= monday)
    .sort((a, b) => (b.completed_at ?? '').localeCompare(a.completed_at ?? ''))
  const doneHistory = ownerFiltered
    .filter(t => t.status === 'concluido')
    .sort((a, b) => (b.completed_at ?? b.created_at).localeCompare(a.completed_at ?? a.created_at))

  const counts = {
    open: baseTasks.filter(t => t.status !== 'concluido').length,
    concluido: baseTasks.filter(t => t.status === 'concluido').length,
    overdue: baseTasks.filter(isOverdue).length,
    waiting: baseTasks.filter(t => t.status === 'aguardando_cliente').length,
    noClient: baseTasks.filter(t => t.status !== 'concluido' && missingClient(t)).length,
  }
  const brandOf = (t: Task): string => {
    const c = !t.is_global && t.client_id ? clientById.get(t.client_id) : undefined
    return (c?.logo_url ? logoColors[c.logo_url] : null) ?? 'var(--fg-4)'
  }
  const stats = {
    pendentes: openTasks.filter(t => t.status === 'pendente').length,
    andamento: openTasks.filter(t => t.status === 'em_andamento').length,
    concluidas: doneWeek.length,
    atrasadas: openTasks.filter(isOverdue).length,
  }
  const longDay = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })
  const dayBlocks: Block[] | null = pickedDay ? [{
    key: 'dia', title: pickedDay === today ? `Hoje, ${longDay(pickedDay)}` : longDay(pickedDay).replace(/^./, c => c.toUpperCase()),
    items: ownerFiltered.filter(t => t.due_date === pickedDay).sort((a, b) => Number(a.status === 'concluido') - Number(b.status === 'concluido') || sortByDue(a, b)),
  }] : null
  // Foco de hoje: clientes com tarefa para hoje (abertas e concluídas hoje)
  const focus = (() => {
    const m = new Map<string, { name: string; color: string; open: number; done: number }>()
    for (const t of ownerFiltered) {
      if (t.due_date !== today) continue
      const key = t.client_id ?? 'sem'
      const cur = m.get(key) ?? { name: t.clients?.name ?? (t.is_global ? 'Todos os clientes' : 'Sem cliente'), color: brandOf(t), open: 0, done: 0 }
      if (t.status === 'concluido') cur.done++; else cur.open++
      m.set(key, cur)
    }
    return [...m.values()].sort((a, b) => b.open - a.open)
  })()
  const ownerOpenCount = (name: string) => baseTasks.filter(t => t.status !== 'concluido' && (name === 'todos' || t.assignees?.some(a => a.name === name))).length

  function renderCard(task: Task) {
    const client = !task.is_global && task.client_id ? clientById.get(task.client_id) : undefined
    const brand = client?.logo_url ? logoColors[client.logo_url] ?? null : null
    return (
      <TaskCard
        key={task.id}
        task={task}
        today={today}
        overdue={isOverdue(task)}
        done={task.status === 'concluido' || !!leaving[task.id]}
        pulse={pulseTask === task.id}
        expanded={expandedTask === task.id}
        clientLogo={client?.logo_url ?? null}
        brand={brand}
        onToggleExpand={() => setExpandedTask(expandedTask === task.id ? null : task.id)}
        onCheck={() => (task.status === 'concluido' ? reopen(task) : leaving[task.id] ? undoCompleteFor(task.id) : requestComplete(task))}
        onEdit={() => setEditingTask(task)}
        onDelete={() => deleteTask(task)}
        onToggleProgress={() => updateStatus(task.id, task.status === 'em_andamento' ? 'pendente' : 'em_andamento')}
        onWait={() => (task.status === 'aguardando_cliente' ? clientAnswered(task) : setWaitTask(task))}
        onCounts={(done, total) => setTasks(ts => ts.map(t => t.id === task.id ? { ...t, items_done: done, items_total: total } : t))}
        onCommentsCount={n => setTasks(ts => ts.map(t => t.id === task.id ? { ...t, comments_count: n } : t))}
      />
    )
  }

  // clicou de novo no círculo enquanto a tarefa ainda está saindo = desfazer
  function undoCompleteFor(id: string) {
    if (toast?.id === id) undoComplete()
  }

  const nothingOpen = blocks.every(b => b.items.length === 0)

  return (
    <div className="space-y-5 md:space-y-6">
      <PageHeader
        title={workspace === 'fdmc' ? 'Tarefas — FDMC' : 'Tarefas'}
        subtitle={<>
          <span className="hidden md:inline">Organize, atribua e acompanhe as entregas da agência.</span>
          <span className="md:hidden">{counts.open} abertas{counts.overdue > 0 && <span className="text-danger"> · {counts.overdue} atrasadas</span>}</span>
          {counts.noClient > 0 && <span className="text-warning"> · {counts.noClient} sem cliente</span>}
        </>}
        actions={<>
          {canSeeReports && (
            <Link
              href="/relatorios/tarefas"
              className={`relative ${btnIcon}`}
              title={newReports ? `${newReports} relatório${newReports > 1 ? 's' : ''} novo${newReports > 1 ? 's' : ''} para baixar` : 'Relatórios semanais das tarefas (só sócios)'}
              aria-label="Relatórios semanais"
            >
              <FileText size={17} strokeWidth={1.8} />
              {newReports > 0 && (
                <span className="absolute -top-1 -right-1 flex h-[18px] min-w-[18px]">
                  <span className="absolute inset-0 rounded-full bg-danger animate-ping opacity-75" />
                  <span className="relative flex items-center justify-center h-[18px] min-w-[18px] px-1 rounded-full bg-danger text-white text-[11px] font-bold">{newReports}</span>
                </span>
              )}
            </Link>
          )}
          {workspace === 'owl' && (
            <button onClick={() => setShowImport(true)} className={btnIcon} title="Importar planilha" aria-label="Importar planilha">
              <Upload size={17} strokeWidth={1.8} />
            </button>
          )}
          <button onClick={() => openNew('unica')} className={`${btnPrimary} flex-1 sm:flex-none`}>
            <Plus size={16} strokeWidth={2.4} />
            Nova tarefa
          </button>
        </>}
      />

      <div className="space-y-3">
        {/* Números da pessoa escolhida */}
        <div className="grid grid-cols-4 gap-2 md:gap-3">
          {([
            ['Pendentes', stats.pendentes, Clock, 'var(--fg-2)', false],
            ['Andamento', stats.andamento, PlayCircle, '#a78bfa', false],
            ['Concluídas', stats.concluidas, CheckCircle2, 'var(--success)', false],
            ['Atrasadas', stats.atrasadas, AlarmClock, 'var(--danger)', stats.atrasadas > 0],
          ] as const).map(([label, n, Icon, color, alert]) => (
            <div key={label} className="rounded-[16px] shadow-card px-3 py-2.5 md:px-4 md:py-3 flex flex-col md:flex-row md:items-center gap-1.5 md:gap-3 min-w-0"
              style={{ background: alert ? 'color-mix(in srgb, var(--danger) 9%, var(--surface))' : 'var(--surface)' }}>
              <span className="w-7 h-7 md:w-9 md:h-9 rounded-full flex items-center justify-center shrink-0" style={{ background: alpha(color, '22'), color }}>
                <Icon size={18} strokeWidth={1.8} />
              </span>
              <span className="min-w-0">
                <span className="block text-[18px] md:text-[22px] leading-none font-bold tabular-nums">{n}</span>
                <span className="block text-[11px] md:text-[13px] text-muted-foreground mt-1 truncate">{label === 'Concluídas' ? <><span className="md:hidden">Feitas</span><span className="hidden md:inline">Concluídas na semana</span></> : label === 'Andamento' ? <><span className="md:hidden">Fazendo</span><span className="hidden md:inline">Em andamento</span></> : label}</span>
              </span>
            </div>
          ))}
        </div>

        <div className="flex flex-col md:flex-row md:items-center gap-2.5">
          {people.length > 0 && (
            <HubSelect value={activeOwner} onChange={e => setOwnerChoice(e.target.value)} aria-label="De quem são as tarefas"
              className="h-10 md:min-w-[230px] rounded-full bg-surface shadow-card pl-1.5 text-[13.5px] font-semibold hover:bg-surface-2">
              {people.map(member => (
                <option key={member.id} value={member.name}>
                  <span className="inline-flex items-center gap-2 align-middle">
                    <MemberAvatar member={member} size={26} />
                    {me?.id === member.id ? <span>Minhas tarefas</span> : <span className="capitalize">{firstName(member.name)}</span>}
                    <span className="text-[12px] font-normal text-muted-foreground">{ownerOpenCount(member.name)}</span>
                  </span>
                </option>
              ))}
              <option value="todos">
                <span className="inline-flex items-center gap-2 align-middle">
                  <span className="w-[26px] h-[26px] rounded-full bg-surface-3 flex items-center justify-center"><Layers size={14} strokeWidth={1.8} /></span>
                  <span>Todas as tarefas</span>
                  <span className="text-[12px] font-normal text-muted-foreground">{ownerOpenCount('todos')}</span>
                </span>
              </option>
            </HubSelect>
          )}
          <div role="tablist" className="grid grid-cols-5 md:inline-flex gap-0.5 p-1 rounded-full bg-surface shadow-card">
          {([
            ['todas', 'Abertas', 'Abertas', 0],
            ['aguardando', 'Espera', 'Aguardando cliente', waitingTasks.length],
            ['recorrentes', 'Rotina', 'Recorrentes', ownerRecurrences.length],
            ['modelos', 'Modelos', 'Modelos', templates.length],
            ['concluidas', 'Feitas', 'Concluídas', 0],
          ] as const).map(([v, shortL, longL, n]) => (
            <button key={v} role="tab" aria-selected={activeTab === v} onClick={() => { setActiveTab(v); setPickedDay(null) }}
              className={`h-8 px-1 md:px-4 rounded-full text-[12px] md:text-[13px] whitespace-nowrap inline-flex items-center justify-center gap-1 ${activeTab === v ? 'bg-ink text-on-ink font-semibold' : 'text-fg-3 hover:text-ink font-medium'}`}>
              <span className="md:hidden">{shortL}</span><span className="hidden md:inline">{longL}</span>
              {n > 0 && <span className="hidden md:inline text-[11px] opacity-60 tabular-nums">{n}</span>}
            </button>
          ))}
        </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_330px] gap-6 items-start">
      <div className="min-w-0 space-y-5">
      {loading ? (
        <div className="flex items-center justify-center h-40">
          <div className="w-5 h-5 border-2 border-ink border-t-transparent rounded-full animate-spin" />
        </div>
      ) : activeTab === 'recorrentes' ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">No dia e horário marcados o Hub cria a tarefa sozinho (prazo no dia) e avisa no celular de quem é responsável.</p>
            <button onClick={() => openNew('recorrente')} className="shrink-0 inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-surface-3/60 hover:bg-surface-3 text-[13px] font-medium"><Plus size={12} /> Nova recorrente</button>
          </div>
          {ownerRecurrences.length === 0 ? (
            <EmptyState title="Nenhuma tarefa recorrente" text="Ex.: toda segunda às 10h, mandar a mensagem de início de semana para o cliente." />
          ) : ownerRecurrences.map(r => (
            <RecurrenceCard key={r.id} r={r} members={members} today={today} onToggle={() => toggleRecurrence(r)} onDelete={() => deleteRecurrence(r)} />
          ))}
        </div>
      ) : activeTab === 'modelos' ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">Modelos não aparecem na lista nem nos relatórios. “Usar” copia título, descrição e checklist; você escolhe cliente, prazo e responsáveis.</p>
            <button onClick={() => openNew('modelo')} className="shrink-0 inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-surface-3/60 hover:bg-surface-3 text-[13px] font-medium"><Plus size={12} /> Novo modelo</button>
          </div>
          {templates.length === 0 ? (
            <EmptyState title="Nenhum modelo ainda" text="Abra uma tarefa, clique em editar e marque “Usar como modelo”." />
          ) : templates.map(t => (
            <TemplateCard key={t.id} t={t} expanded={expandedTask === t.id}
              onToggleExpand={() => setExpandedTask(expandedTask === t.id ? null : t.id)}
              onUse={() => openNew('unica', t.id)} onRecurring={() => openNew('recorrente', t.id)}
              onEdit={() => setEditingTask(t)} onDelete={() => deleteTemplate(t)}
              onCounts={(done, total) => setTemplates(ts => ts.map(x => x.id === t.id ? { ...x, items_done: done, items_total: total } : x))} />
          ))}
        </div>
      ) : activeTab === 'aguardando' ? (
        waitingTasks.length === 0 ? (
          <EmptyState title="Ninguém aguardando cliente" text="Use o ⏳ numa tarefa quando estiver esperando resposta do cliente." />
        ) : (
          <div className={TASK_GROUP}>{waitingTasks.map(renderCard)}</div>
        )
      ) : activeTab === 'concluidas' ? (
        doneHistory.length === 0 ? (
          <EmptyState title="Nenhuma tarefa concluída" text="As tarefas concluídas aparecem aqui." />
        ) : (
          <div className={TASK_GROUP}>{doneHistory.map(renderCard)}</div>
        )
      ) : (
        <div className="space-y-6">
          {nothingOpen && !pickedDay && (
            <EmptyState title="Nada pendente" text={activeOwner === 'todos' ? 'Nenhuma tarefa aberta.' : `${activeOwner} não tem tarefa aberta.`} />
          )}
          {pickedDay && (
            <button onClick={() => setPickedDay(null)} className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-surface shadow-card text-[12.5px] font-medium"><X size={13} /> Mostrar todos os dias</button>
          )}
          {(dayBlocks ?? blocks).filter(b => b.items.length > 0 || b.key === 'dia').map(b => (
            <section key={b.key} className="space-y-2">
              <button onClick={() => toggleSection(b.key)} className="w-full flex items-baseline gap-2 px-1 pt-1 text-left">
                <h2 className={`text-[16px] md:text-[17px] font-bold tracking-tight ${b.tone === 'red' ? 'text-danger' : 'text-ink'}`} style={b.tone === 'wait' ? { color: WAIT_COLOR } : undefined}>{b.title}</h2>
                <span className={`text-[13px] font-medium tabular-nums ${b.tone === 'red' ? 'text-danger/80' : 'text-muted-foreground'}`}>({b.items.length})</span>
                {b.hint && <span className={`text-[12px] ${b.tone === 'wait' ? 'text-warning font-medium' : 'text-muted-foreground'}`}>{b.hint}</span>}
                <ChevronDown size={17} className={`ml-auto self-center text-muted-foreground transition-transform ${collapsed[b.key] ? '-rotate-90' : ''}`} />
              </button>
              {!collapsed[b.key] && <div className={TASK_GROUP}>{b.items.map(renderCard)}</div>}
            </section>
          ))}

          {doneWeek.length > 0 && !pickedDay && (
            <section className="space-y-2">
              <button onClick={() => setShowDoneWeek(v => !v)} className="w-full flex items-center gap-2 px-1 text-left">
                {showDoneWeek ? <ChevronDown size={16} className="text-muted-foreground" /> : <ChevronRight size={16} className="text-muted-foreground" />}
                <h2 className="text-[14px] font-semibold tracking-tight text-ink">Concluídas da semana</h2>
                <span className="text-[13px] font-medium tabular-nums text-success">{doneWeek.length}</span>
              </button>
              {showDoneWeek && <div className={TASK_GROUP}>{doneWeek.map(renderCard)}</div>}
            </section>
          )}
        </div>
      )}
      </div>

      <aside className="space-y-4 xl:sticky xl:top-6 self-start">
        <MiniCalendar today={today} picked={pickedDay} onPick={d => { setActiveTab('todas'); setPickedDay(pickedDay === d ? null : d) }}
          dots={(() => { const m: Record<string, string[]> = {}; for (const t of ownerFiltered) { if (!t.due_date || t.status === 'concluido') continue; (m[t.due_date] ??= []).push(brandOf(t)) } return m })()} />
        <div>
          <div className="flex items-baseline justify-between px-1 mb-2">
            <h2 className="text-[16px] font-bold tracking-tight">Foco de hoje</h2>
            <span className="text-[12.5px] text-muted-foreground">{focus.reduce((s, f) => s + f.open, 0)} {focus.reduce((s, f) => s + f.open, 0) === 1 ? 'tarefa' : 'tarefas'}</span>
          </div>
          <div className="bg-surface rounded-[20px] shadow-card divide-y divide-line px-4">
            {focus.length === 0 && <p className="text-[13px] text-muted-foreground py-5 text-center">Nada com prazo para hoje.</p>}
            {focus.map(f => (
              <div key={f.name} className="flex items-center gap-3 py-3">
                <span className="w-3 h-3 rounded-full shrink-0" style={{ background: f.color }} />
                <span className="text-[13.5px] font-semibold truncate flex-1">{f.name}</span>
                <span className="text-[12.5px] text-muted-foreground whitespace-nowrap flex items-center gap-1">
                  {f.open === 0 && <CheckCircle2 size={13} className="text-success" />}
                  {f.open > 0 ? `${f.open} ${f.open === 1 ? 'tarefa' : 'tarefas'}` : `${f.done} concluída${f.done > 1 ? 's' : ''}`}
                </span>
              </div>
            ))}
          </div>
        </div>
      </aside>
      </div>

      {/* Aviso de tarefa concluída, com desfazer */}
      {toast && (
        <div className="fixed bottom-24 md:bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 glass shadow-float rounded-full pl-4 pr-2 py-2 text-[14px] font-medium max-w-[92vw] animate-in fade-in slide-in-from-bottom-2">
          <CheckCircle2 size={16} className="text-success shrink-0" />
          <span className="truncate">Tarefa concluída</span>
          <button onClick={undoComplete} className="shrink-0 text-xs font-semibold text-ink bg-ink/10 hover:bg-ink/20 px-3 py-1.5 rounded-full transition-colors">
            Desfazer
          </button>
        </div>
      )}

      {waitTask && <WaitModal task={waitTask} today={today} onClose={() => setWaitTask(null)} onSave={async d => { const err = await setWaiting(waitTask, d); if (!err) setWaitTask(null); return err }} />}

      {/* Checklist com itens abertos: confirma antes */}
      {askComplete && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4 backdrop-blur-sm" onClick={e => { if (e.target === e.currentTarget) setAskComplete(null) }}>
          <div className="bg-surface rounded-2xl w-full max-w-sm p-5 space-y-4 shadow-float">
            <div>
              <p className="text-sm font-semibold">Concluir “{askComplete.title}”?</p>
              <p className="text-xs text-muted-foreground mt-1">
                Ainda tem {(askComplete.items_total ?? 0) - (askComplete.items_done ?? 0)} {(askComplete.items_total ?? 0) - (askComplete.items_done ?? 0) === 1 ? 'item aberto' : 'itens abertos'} no checklist. Concluir mesmo assim?
              </p>
            </div>
            <div className="flex gap-2">
              <button onClick={() => setAskComplete(null)} className={`flex-1 ${btnSecondary}`}>Cancelar</button>
              <button onClick={() => { const t = askComplete; setAskComplete(null); complete(t) }} className={`flex-1 ${btnPrimary}`}>Concluir</button>
            </div>
          </div>
        </div>
      )}

      {showNew && (
        <NewTaskModal
          clients={clients}
          leads={leads}
          members={members}
          workspace={workspace}
          templates={templates}
          initialMode={newMode}
          initialTemplateId={newTemplateId}
          defaultAssigneeId={activeOwner !== 'todos' ? members.find(m => m.name === activeOwner)?.id : undefined}
          onClose={() => setShowNew(false)}
          onCreated={() => { setShowNew(false); load() }}
        />
      )}

      {editingTask && (
        <EditTaskModal
          task={editingTask}
          clients={clients}
          leads={leads}
          members={members}
          onClose={() => setEditingTask(null)}
          onSaved={() => { setEditingTask(null); load() }}
        />
      )}

      {showImport && (
        <ImportModal
          onClose={() => setShowImport(false)}
          onImported={() => { setShowImport(false); load() }}
        />
      )}
    </div>
  )
}

type NewMode = 'unica' | 'recorrente' | 'modelo'
type Schedule = { frequency: 'semanal' | 'mensal'; weekdays: number[]; month_day: number; run_time: string }

function RecurrenceCard({ r, members, today, onToggle, onDelete }: { r: Recurrence; members: Member[]; today: string; onToggle: () => void; onDelete: () => void }) {
  const people = members.filter(m => r.assignee_ids?.includes(m.id))
  const next = nextRun(r, today)
  const client = (r as Recurrence & { leads?: { company_name: string } | null }).leads?.company_name ?? r.clients?.name ?? (r.is_global ? 'Todos os clientes' : null)
  return (
    <div className={`group bg-surface border border-line rounded-xl px-4 py-3 flex items-start gap-3 ${r.active ? '' : 'opacity-60'}`}>
      <Repeat size={15} className="mt-0.5 shrink-0" style={{ color: r.active ? '#60a5fa' : undefined }} />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium">{r.title}</p>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1 text-[11px] text-muted-foreground">
          <span className="font-medium text-info">{describeRecurrence(r)}</span>
          {client && <span>· {client}</span>}
          {r.checklist?.length > 0 && <span>· {r.checklist.length} itens no checklist</span>}
          <span>· {r.active ? (next ? `próxima: ${WEEKDAY_SHORT[new Date(next + 'T12:00:00Z').getUTCDay()]} ${ddmm(next)}` : '') : 'pausada'}</span>
        </div>
      </div>
      {people.length > 0 && <AssigneeAvatars assignees={people} />}
      <button onClick={onToggle} className="p-1.5 text-muted-foreground hover:text-foreground" title={r.active ? 'Pausar' : 'Retomar'}>{r.active ? <Pause size={13} /> : <Play size={13} />}</button>
      <button onClick={onDelete} className="p-1.5 text-muted-foreground hover:text-danger" title="Apagar"><Trash2 size={13} /></button>
    </div>
  )
}

function TemplateCard({ t, expanded, onToggleExpand, onUse, onRecurring, onEdit, onDelete, onCounts }: {
  t: Task; expanded: boolean; onToggleExpand: () => void; onUse: () => void; onRecurring: () => void; onEdit: () => void; onDelete: () => void; onCounts: (d: number, total: number) => void
}) {
  return (
    <div className="bg-surface rounded-2xl px-4 py-3 shadow-card">
      <div className="flex items-start gap-3">
        <Copy size={15} className="mt-0.5 shrink-0 text-muted-foreground" />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium">{t.title}</p>
          {t.description && <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{t.description}</p>}
          <button onClick={onToggleExpand} className="mt-1 flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground">
            {expanded ? <ChevronDown size={11} /> : <ChevronRight size={11} />} Checklist {(t.items_total ?? 0) > 0 && `(${t.items_total} itens)`}
          </button>
        </div>
        <button onClick={onUse} className="shrink-0 text-xs font-medium bg-ink hover:bg-ink-hover text-on-ink rounded-lg px-3 py-1.5">Usar</button>
        <button onClick={onRecurring} className="p-1.5 text-muted-foreground hover:text-info" title="Criar recorrente com este modelo"><Repeat size={13} /></button>
        <button onClick={onEdit} className="p-1.5 text-muted-foreground hover:text-foreground" title="Editar modelo"><Edit2 size={13} /></button>
        <button onClick={onDelete} className="p-1.5 text-muted-foreground hover:text-danger" title="Apagar modelo"><Trash2 size={13} /></button>
      </div>
      {expanded && <div className="ml-7 mt-2"><TaskChecklist taskId={t.id} onCounts={onCounts} /></div>}
    </div>
  )
}

// Quando criar a tarefa recorrente: dias da semana (ou dia do mês) e horário
function RecurrencePicker({ value, onChange }: { value: Schedule; onChange: (s: Schedule) => void }) {
  const set = (p: Partial<Schedule>) => onChange({ ...value, ...p })
  const chip = (on: boolean) => `text-xs px-2.5 py-1.5 rounded-lg border transition-colors ${on ? 'border-info text-info bg-info/10' : 'border-line text-muted-foreground hover:text-foreground'}`
  const preview = describeRecurrence(value)
  return (
    <div className="rounded-xl bg-surface-2/70 p-3 space-y-3">
      <div className="flex gap-1.5">
        <button type="button" className={chip(value.frequency === 'semanal' && value.weekdays.join() !== '1,2,3,4,5')} onClick={() => set({ frequency: 'semanal', weekdays: value.weekdays.length && value.weekdays.join() !== '1,2,3,4,5' ? value.weekdays : [1] })}>Toda semana</button>
        <button type="button" className={chip(value.frequency === 'semanal' && value.weekdays.join() === '1,2,3,4,5')} onClick={() => set({ frequency: 'semanal', weekdays: [1, 2, 3, 4, 5] })}>Dias úteis</button>
        <button type="button" className={chip(value.frequency === 'mensal')} onClick={() => set({ frequency: 'mensal' })}>Todo mês</button>
      </div>
      {value.frequency === 'semanal' ? (
        <div className="flex flex-wrap gap-1">
          {[1, 2, 3, 4, 5, 6, 0].map(d => {
            const on = value.weekdays.includes(d)
            return (
              <button key={d} type="button" onClick={() => set({ weekdays: on ? value.weekdays.filter(x => x !== d) : [...value.weekdays, d].sort() })}
                className={`w-10 text-xs py-1.5 rounded-md border transition-colors ${on ? 'border-info text-info bg-info/10 font-medium' : 'border-line text-muted-foreground hover:text-foreground'}`}>
                {WEEKDAY_SHORT[d]}
              </button>
            )
          })}
        </div>
      ) : (
        <label className="flex items-center gap-2 text-xs text-muted-foreground">Dia do mês
          <input type="number" min={1} max={31} value={value.month_day} onChange={e => set({ month_day: Math.max(1, Math.min(31, Number(e.target.value) || 1)) })}
            className="w-16 bg-surface border border-line rounded-lg px-2 py-1.5 text-sm text-foreground" />
        </label>
      )}
      <label className="flex items-center gap-2 text-xs text-muted-foreground">Horário
        <input type="time" value={value.run_time} onChange={e => set({ run_time: e.target.value })}
          className="w-[100px] bg-surface border border-line rounded-lg px-2 py-1.5 text-sm text-foreground" />
      </label>
      <p className="text-[11px] text-muted-foreground">
        <span className="text-info font-medium">{preview}</span> o Hub cria esta tarefa (prazo no dia) e avisa no celular de quem é responsável.
      </p>
    </div>
  )
}

function EmptyState({ title, text }: { title: string; text: string }) {
  return (
    <div className="flex flex-col items-center justify-center h-44 gap-3 text-center bg-surface rounded-2xl shadow-card">
      <CheckCircle2 size={28} className="text-muted-foreground" strokeWidth={1} />
      <div>
        <p className="text-sm font-medium">{title}</p>
        <p className="text-xs text-muted-foreground mt-0.5">{text}</p>
      </div>
    </div>
  )
}

function TaskCard({ task, today, overdue, done, pulse, expanded, clientLogo, brand, onToggleExpand, onCheck, onEdit, onDelete, onToggleProgress, onWait, onCounts, onCommentsCount }: {
  task: Task
  today: string
  overdue: boolean
  done: boolean
  pulse: boolean
  expanded: boolean
  clientLogo: string | null
  brand: string | null
  onToggleExpand: () => void
  onCheck: () => void
  onEdit: () => void
  onDelete: () => void
  onToggleProgress: () => void
  onWait: () => void
  onCounts: (done: number, total: number) => void
  onCommentsCount: (n: number) => void
}) {
  const hasChecklist = (task.items_total ?? 0) > 0
  const comments = task.comments_count ?? 0
  const waiting = task.status === 'aguardando_cliente'
  const followDue = waiting && !!task.follow_up_date && task.follow_up_date <= today
  const review = !done && needsReview(task, today)
  const due = dueLabel(task, today)
  const isDoneForReal = task.status === 'concluido'
  // Prazo acabando: hoje, com horário, faltando 2h ou menos
  const minutesLeft = !done && !waiting && task.due_date === today && task.due_time
    ? (() => { const [h, m] = task.due_time!.split(':').map(Number); const [nh, nm] = brNowHHMM().split(':').map(Number); return h * 60 + m - (nh * 60 + nm) })()
    : null
  const urgent = minutesLeft !== null && minutesLeft > 0 && minutesLeft <= 120
  const leftLabel = urgent ? (minutesLeft! >= 60 ? `${Math.floor(minutesLeft! / 60)}h${minutesLeft! % 60 ? String(minutesLeft! % 60).padStart(2, '0') : ''}` : `${minutesLeft} min`) : ''
  return (
    <div
      id={`task-${task.id}`}
      className={`group relative overflow-hidden pl-4 pr-3.5 py-3 transition-all duration-500 hover:bg-surface-2/40 ${urgent && !pulse ? `task-urgent ${minutesLeft! <= 60 ? 'task-critical' : ''}` : ''} ${
        pulse ? 'ring-2 ring-ink/40'
          : done ? 'opacity-60'
          : ''
      }`}
    >
      <span aria-hidden className="absolute left-0 top-0 bottom-0 w-[3px]" style={{ background: overdue && !done ? 'var(--danger)' : brand ?? 'var(--line-strong)' }} />
      <div className="flex items-center gap-3">
        {/* Concluir com um clique */}
        <button
          type="button"
          onClick={onCheck}
          aria-label={done ? 'Reabrir tarefa' : 'Concluir tarefa'}
          title={isDoneForReal ? 'Reabrir' : done ? 'Desfazer' : 'Concluir'}
          className="-m-1.5 p-1.5 shrink-0 self-center touch-manipulation"
        >
          <span
            style={!done && !overdue && brand ? { borderColor: brand } : undefined}
            className={`w-[22px] h-[22px] rounded-full border-[1.5px] flex items-center justify-center transition-all duration-200 ${
            done ? 'bg-success border-success scale-105'
              : overdue ? 'border-danger hover:bg-danger/10'
              : 'border-line-strong hover:border-success hover:bg-success/10'
          }`}>
            {done && <Check size={13} className="text-white" strokeWidth={3} />}
          </span>
        </button>

        <div className="flex-1 min-w-0">
          <div className="flex items-start gap-2">
            <p
              onClick={onToggleExpand}
              className={`text-[14.5px] font-semibold cursor-pointer leading-snug transition-colors ${done ? 'line-through text-muted-foreground' : 'text-ink'}`}
            >
              {task.title}
            </p>
            <button onClick={onEdit} className="hidden md:inline md:opacity-0 md:group-hover:opacity-100 text-muted-foreground hover:text-ink transition-all shrink-0 mt-0.5" title="Editar tarefa">
              <Edit2 size={11} />
            </button>
          </div>
          <div className="flex items-center gap-x-3 gap-y-1 mt-1 flex-wrap">
            {urgent && (
              <span className="flex items-center gap-1.5 text-[11px] font-semibold text-white bg-danger px-2 py-0.5 rounded-full" title="O prazo desta tarefa está acabando">
                <span className="relative flex w-1.5 h-1.5"><span className="absolute inset-0 rounded-full bg-white animate-ping" /><span className="relative w-1.5 h-1.5 rounded-full bg-white" /></span>
                <AlarmClock size={10} /> faltam {leftLabel}
              </span>
            )}
            {task.is_global ? (
              <span className="text-[11.5px] text-fg-3">Todos os clientes</span>
            ) : task.clients ? (
              <span className="flex items-center gap-1.5 text-[11.5px] text-fg-3">
                <ClientAvatar name={task.clients.name} logoUrl={clientLogo} size={16} square />
                {task.clients.name}
              </span>
            ) : task.leads ? (
              <span className="text-[11.5px] text-fg-3">Lead · {task.leads.company_name}</span>
            ) : missingClient(task) && (
              <button onClick={onEdit} className="flex items-center gap-1 text-[11px] font-medium text-warning bg-warning/10 border border-dashed border-warning/40 px-2 py-0.5 rounded-full" title="Tarefa sem cliente: clique para escolher">
                <AlertCircle size={10} /> sem cliente
              </button>
            )}
            {task.recurrence_id && (
              <span className="flex items-center text-fg-4" title="Criada por uma tarefa recorrente"><Repeat size={11} /></span>
            )}
            {waiting && !done && (
              <span
                className="flex items-center gap-1 text-[11.5px] font-medium"
                style={{ color: followDue ? '#f59e0b' : WAIT_COLOR }}
              >
                <Hourglass size={10} />
                {!task.follow_up_date ? 'Aguardando cliente'
                  : task.follow_up_date < today ? `Cobrar o cliente · retorno era ${ddmm(task.follow_up_date)}`
                  : task.follow_up_date === today ? 'Cobrar o cliente hoje'
                  : `Aguardando cliente · retorno ${ddmm(task.follow_up_date)}`}
              </span>
            )}
            {due && !waiting && (
              <span className={`flex items-center gap-1 text-[11.5px] ${overdue && !done ? 'text-danger font-medium' : 'text-muted-foreground'}`}>
                <Calendar size={11} />
                {due}
              </span>
            )}
            {review && (
              <span className="flex items-center gap-1 text-[11px] font-semibold text-warning bg-warning/10 px-2 py-0.5 rounded-full" title="Era pra ser até sexta e não foi concluída: revise o prazo">
                <RotateCcw size={10} /> revisar
              </span>
            )}
            {(task.postponed ?? 0) >= 3 && !done && (
              <span className="text-[11px] font-medium text-[#fb923c]" title="Quantas vezes o prazo foi adiado (veja o histórico na tarefa)">
                adiada {task.postponed}x
              </span>
            )}
            {task.status === 'em_andamento' && !done && (
              <span className="flex items-center gap-1 text-[11.5px] font-medium" style={{ color: '#a78bfa' }}>
                <PlayCircle size={11} /> Em andamento
              </span>
            )}
            {!done && task.priority === 'alta' && (
              <span className="flex items-center gap-0.5 text-[11.5px] font-semibold text-danger">
                <ChevronUp size={12} strokeWidth={2.5} /> Alta
              </span>
            )}
            {isDoneForReal && (
              <span className="flex items-center gap-1 text-[11px] font-semibold text-success bg-success/12 px-2 py-0.5 rounded-full"><Check size={11} strokeWidth={3} /> Concluída</span>
            )}
            {hasChecklist && (
              <button
                onClick={onToggleExpand}
                className={`flex items-center gap-1 text-[11.5px] ${task.items_done === task.items_total ? 'text-success' : 'text-muted-foreground'}`}
                title="Abrir checklist"
              >
                <Check size={10} /> {task.items_done}/{task.items_total}
              </button>
            )}
            {comments > 0 && (
              <button onClick={onToggleExpand} className="flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground" title="Comentários">
                <MessageSquare size={10} /> {comments}
              </button>
            )}
            {isDoneForReal && task.completed_at && (
              <span className="text-[11px] text-success/80">concluída {ddmm(brDateOf(task.completed_at))}</span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-0.5 shrink-0 -mr-1 self-center">
          {!done && !waiting && (
            <button onClick={onToggleProgress} className="hidden md:block md:opacity-0 md:group-hover:opacity-100 p-1 text-muted-foreground hover:text-warning transition-all" title={task.status === 'em_andamento' ? 'Voltar para a fazer' : 'Marcar em andamento'}>
              {task.status === 'em_andamento' ? <Circle size={13} /> : <Loader2 size={13} />}
            </button>
          )}
          {!done && (
            <button onClick={onWait} className={`hidden md:block ${waiting ? '' : 'md:opacity-0 md:group-hover:opacity-100'} p-1 text-muted-foreground hover:text-[#a78bfa] transition-all`} title={waiting ? 'Cliente respondeu (volta para a fazer)' : 'Aguardando cliente'}>
              {waiting ? <Check size={13} style={{ color: WAIT_COLOR }} /> : <Hourglass size={13} />}
            </button>
          )}
          <button onClick={onToggleExpand} className="p-2 -m-1 md:p-1 md:m-0 text-muted-foreground hover:text-foreground transition-colors touch-manipulation" title={hasChecklist ? 'Checklist e comentários' : 'Comentários'}>
            {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </button>
          <button onClick={onDelete} className="hidden md:block md:opacity-0 md:group-hover:opacity-100 p-1 text-muted-foreground hover:text-danger transition-all" title="Apagar tarefa">
            <Trash2 size={13} />
          </button>
          <span className="ml-1.5"><AssigneeAvatars assignees={task.assignees} size={26} /></span>
        </div>
      </div>


      {expanded && (
        <div className="ml-0 sm:ml-8">
          {/* celular: ações da tarefa (no computador ficam nos ícones ao passar o mouse) */}
          <div className="md:hidden grid grid-cols-2 gap-1.5 mt-3">
            {!done && !waiting && (
              <button onClick={onToggleProgress} className="flex items-center justify-center gap-1.5 text-[13px] font-medium py-2.5 rounded-xl bg-surface-2/70 active:bg-surface-3 touch-manipulation">
                {task.status === 'em_andamento' ? <><Circle size={13} /> Voltar p/ a fazer</> : <><Loader2 size={13} className="text-warning" /> Em andamento</>}
              </button>
            )}
            {!done && (
              <button onClick={onWait} className="flex items-center justify-center gap-1.5 text-[13px] font-medium py-2.5 rounded-xl bg-surface-2/70 active:bg-surface-3 touch-manipulation">
                {waiting ? <><Check size={13} style={{ color: WAIT_COLOR }} /> Cliente respondeu</> : <><Hourglass size={13} style={{ color: WAIT_COLOR }} /> Aguardando cliente</>}
              </button>
            )}
            <button onClick={onEdit} className="flex items-center justify-center gap-1.5 text-[13px] font-medium py-2.5 rounded-xl bg-surface-2/70 active:bg-surface-3 touch-manipulation">
              <Edit2 size={13} /> Editar
            </button>
            <button onClick={onDelete} className="flex items-center justify-center gap-1.5 text-[13px] font-medium py-2.5 rounded-xl bg-danger/10 text-danger active:bg-danger/15 touch-manipulation">
              <Trash2 size={13} /> Apagar
            </button>
          </div>
          {hasChecklist && <TaskChecklist taskId={task.id} onCounts={onCounts} />}
          <TaskComments taskId={task.id} onCount={onCommentsCount} />
        </div>
      )}
    </div>
  )
}

interface TaskComment {
  id: string; author: string | null; body: string | null; link: string | null
  attachment_name: string | null; attachment_size: number | null; attachment_url: string | null; created_at: string
}
const fmtSize = (n: number | null) => (!n ? '' : n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`)
const MAX_FILE = 50 * 1024 * 1024

// Comentários da tarefa: texto, link e anexo, com autor e data
function TaskComments({ taskId, onCount }: { taskId: string; onCount: (n: number) => void }) {
  const [list, setList] = useState<TaskComment[] | null>(null)
  const [error, setError] = useState('')
  const [text, setText] = useState('')
  const [link, setLink] = useState('')
  const [showLink, setShowLink] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [sending, setSending] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let alive = true
    fetch(`/api/tasks/${taskId}/comments`).then(async r => {
      const j = await r.json().catch(() => [])
      if (!alive) return
      if (!r.ok) { setError(j.error ?? 'Não consegui carregar os comentários.'); setList([]); return }
      setList(j)
    })
    return () => { alive = false }
  }, [taskId])

  async function send() {
    if (!text.trim() && !link.trim() && !file) return
    if (file && file.size > MAX_FILE) { setError('Arquivo maior que 50 MB.'); return }
    setSending(true); setError('')
    let attachment: Record<string, unknown> = {}
    if (file) {
      const up = await fetch(`/api/tasks/${taskId}/comments`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ upload: file.name }) })
      const u = await up.json().catch(() => ({}))
      if (!up.ok) { setError(u.error ?? 'Não consegui enviar o arquivo.'); setSending(false); return }
      const { error: upErr } = await createClient().storage.from('task-files').uploadToSignedUrl(u.path, u.token, file)
      if (upErr) { setError('Não consegui enviar o arquivo.'); setSending(false); return }
      attachment = { attachment_path: u.path, attachment_name: file.name, attachment_size: file.size }
    }
    const res = await fetch(`/api/tasks/${taskId}/comments`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ body: text, link: showLink ? link : '', ...attachment }),
    })
    const j = await res.json().catch(() => ({}))
    setSending(false)
    if (!res.ok) { setError(j.error ?? 'Não consegui comentar.'); return }
    // recarrega para vir o link do anexo
    const fresh = await fetch(`/api/tasks/${taskId}/comments`).then(r => r.json()).catch(() => null)
    const next = Array.isArray(fresh) ? fresh : [...(list ?? []), j]
    setList(next); onCount(next.length)
    setText(''); setLink(''); setShowLink(false); setFile(null)
    if (fileRef.current) fileRef.current.value = ''
  }

  async function remove(c: TaskComment) {
    if (!confirm('Apagar este comentário?')) return
    const next = (list ?? []).filter(x => x.id !== c.id)
    setList(next); onCount(next.length)
    await fetch(`/api/tasks/${taskId}/comments/${c.id}`, { method: 'DELETE' })
  }

  const when = (iso: string) => new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

  return (
    <div className="mt-3 pt-3 border-t border-line space-y-2.5">
      <p className="text-[11px] text-muted-foreground flex items-center gap-1.5 font-medium"><MessageSquare size={11} /> Comentários {list && list.length > 0 && `(${list.length})`}</p>
      {list === null ? (
        <p className="text-xs text-muted-foreground">Carregando…</p>
      ) : list.map(c => (
        <div key={c.id} className="group/c text-xs bg-surface-2/70 rounded-xl px-3 py-2">
          <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
            <span className="font-medium text-foreground">{c.author ?? 'Alguém'}</span>
            <span>{when(c.created_at)}</span>
            <button onClick={() => remove(c)} className="ml-auto opacity-100 md:opacity-0 md:group-hover/c:opacity-100 hover:text-danger" title="Apagar comentário"><Trash2 size={11} /></button>
          </div>
          {c.body && <p className="mt-1 whitespace-pre-wrap break-words text-fg-2">{c.body}</p>}
          {c.link && (
            <a href={c.link} target="_blank" rel="noopener noreferrer" className="mt-1 flex items-center gap-1 text-info hover:underline break-all"><Link2 size={11} className="shrink-0" /> {c.link}</a>
          )}
          {c.attachment_name && (
            <a href={c.attachment_url ?? undefined} target="_blank" rel="noopener noreferrer" className="mt-1.5 inline-flex items-center gap-1.5 border border-line hover:border-ink rounded-md px-2 py-1 max-w-full">
              <Paperclip size={11} className="shrink-0" /> <span className="truncate">{c.attachment_name}</span> <span className="text-muted-foreground shrink-0">{fmtSize(c.attachment_size)}</span>
            </a>
          )}
        </div>
      ))}
      <div className="space-y-1.5">
        <textarea value={text} onChange={e => setText(e.target.value)} rows={2} placeholder="Escreva um comentário…"
          onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) send() }}
          className="w-full bg-canvas border border-line rounded-lg px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-ink resize-none" />
        {showLink && (
          <input value={link} onChange={e => setLink(e.target.value)} placeholder="Cole o link (Drive, Canva, Figma…)"
            className="w-full bg-canvas border border-line rounded-lg px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-ink" />
        )}
        {file && (
          <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <Paperclip size={11} /> {file.name} · {fmtSize(file.size)}
            <button onClick={() => { setFile(null); if (fileRef.current) fileRef.current.value = '' }} className="hover:text-foreground"><X size={11} /></button>
          </p>
        )}
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => setShowLink(v => !v)} className={`p-1.5 rounded-md hover:bg-surface-2 ${showLink ? 'text-info' : 'text-muted-foreground'}`} title="Adicionar link"><Link2 size={13} /></button>
          <button type="button" onClick={() => fileRef.current?.click()} className="p-1.5 rounded-md hover:bg-surface-2 text-muted-foreground" title="Anexar arquivo (até 50 MB)"><Paperclip size={13} /></button>
          <input ref={fileRef} type="file" className="hidden" onChange={e => setFile(e.target.files?.[0] ?? null)} />
          {error && <span className="text-[11px] text-danger ml-1">{error}</span>}
          <button type="button" onClick={send} disabled={sending || (!text.trim() && !link.trim() && !file)}
            className="ml-auto flex items-center gap-1.5 bg-ink hover:bg-ink-hover text-on-ink text-xs font-medium px-3 py-1.5 rounded-lg disabled:opacity-40">
            {sending ? <Loader2 size={12} className="animate-spin" /> : <Send size={12} />} Comentar
          </button>
        </div>
      </div>
    </div>
  )
}

// Pede a data de retorno ao marcar "aguardando cliente"
function WaitModal({ task, today, onClose, onSave }: { task: Task; today: string; onClose: () => void; onSave: (date: string) => Promise<string | null> }) {
  const quick = [
    { label: 'Amanhã', date: addDaysStr(today, 1) },
    { label: 'Em 2 dias', date: addDaysStr(today, 2) },
    { label: 'Em 1 semana', date: addDaysStr(today, 7) },
  ]
  const [date, setDate] = useState(task.follow_up_date ?? addDaysStr(today, 2))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  async function save() {
    if (!date) { setError('Escolha a data de retorno.'); return }
    setSaving(true)
    const err = await onSave(date)
    setSaving(false)
    if (err) setError(err)
  }
  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4 backdrop-blur-sm" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="bg-surface rounded-2xl w-full max-w-sm p-5 space-y-4 shadow-float">
        <div>
          <p className="text-sm font-semibold flex items-center gap-2"><Hourglass size={14} style={{ color: WAIT_COLOR }} /> Aguardando cliente</p>
          <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{task.title}</p>
        </div>
        <div>
          <label className="block text-xs text-muted-foreground mb-1.5">Data de retorno <span className="text-muted-foreground/60">(quando cobrar o cliente de novo)</span></label>
          <div className="flex flex-wrap gap-1.5 mb-2">
            {quick.map(q => (
              <button key={q.label} type="button" onClick={() => setDate(q.date)}
                className={`text-[11px] px-2.5 py-1 rounded-full border transition-colors ${date === q.date ? 'border-ink text-ink bg-ink/10' : 'border-line text-muted-foreground hover:text-foreground'}`}>
                {q.label}
              </button>
            ))}
          </div>
          <input type="date" value={date} min={today} onChange={e => setDate(e.target.value)}
            className="w-full bg-surface-2 border border-transparent rounded-[12px] px-3.5 py-3 text-[13.5px] focus:outline-none focus:border-ink" />
          <p className="text-[11px] text-muted-foreground mt-1.5">Não conta como atrasada. No dia do retorno ela entra na notificação das 9h30.</p>
        </div>
        {error && <p className="text-xs text-danger">{error}</p>}
        <div className="flex gap-2">
          <button onClick={onClose} className="flex-1 border border-line text-sm py-2 rounded-lg hover:bg-surface-2">Cancelar</button>
          <button onClick={save} disabled={saving} className="flex-1 bg-ink hover:bg-ink-hover text-on-ink text-sm font-medium py-2 rounded-lg disabled:opacity-50">{saving ? 'Salvando...' : 'Salvar'}</button>
        </div>
      </div>
    </div>
  )
}

// Tipo de prazo: data fixa (prazo real) ou "até sexta" (sem data clara)
function DueKindPicker({ value, onChange }: { value: 'fixa' | 'ate_sexta'; onChange: (v: 'fixa' | 'ate_sexta') => void }) {
  return (
    <div className="grid grid-cols-2 gap-1 bg-surface-2/70 rounded-xl p-1">
      {([['fixa', 'Data fixa'], ['ate_sexta', 'Até sexta']] as const).map(([k, lbl]) => (
        <button key={k} type="button" onClick={() => onChange(k)}
          className={`text-xs font-medium py-1.5 rounded-md transition-colors ${value === k ? 'bg-surface-3 text-foreground' : 'text-muted-foreground hover:text-foreground'}`}>
          {lbl}
        </button>
      ))}
    </div>
  )
}

// Histórico de mudanças de prazo da tarefa
function DueHistory({ changes }: { changes: NonNullable<Task['due_changes']> }) {
  if (!changes.length) return null
  const fmt = (d: string | null) => (d ? ddmm(d) : 'sem prazo')
  return (
    <div className="rounded-xl bg-surface-2/70 p-3 space-y-2">
      <p className="text-[11px] text-muted-foreground flex items-center gap-1.5 font-medium"><History size={11} /> Histórico de prazo</p>
      {[...changes].reverse().map((c, i) => {
        const postponed = !!c.old_date && (!c.new_date || c.new_date > c.old_date)
        const when = new Date(c.changed_at).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
        return (
          <div key={i} className="text-xs">
            <p>
              <span className="text-muted-foreground line-through">{fmt(c.old_date)}</span>
              <span className="mx-1.5 text-muted-foreground">→</span>
              <span className={postponed ? 'text-[#fb923c] font-medium' : 'text-foreground font-medium'}>{fmt(c.new_date)}</span>
              <span className="text-muted-foreground"> · {c.changed_by ?? 'alguém'} · {when}</span>
            </p>
            {c.reason && <p className="text-[11px] text-fg-2 mt-0.5">Motivo: {c.reason}</p>}
          </div>
        )
      })}
    </div>
  )
}

// Moldura das janelas de tarefa: no computador, janela grande no centro; no celular, tela cheia com o botão embaixo
function TaskModalShell({ title, subtitle, onClose, children }: { title: string; subtitle: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [])
  return (
    <div className="fixed inset-0 z-50 h-dvh" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm pointer-events-none" />
      <div className="absolute inset-0 md:inset-auto md:left-1/2 md:top-1/2 md:-translate-x-1/2 md:-translate-y-1/2 md:w-[min(880px,calc(100vw-3rem))] md:max-h-[calc(100dvh-3rem)] bg-canvas md:rounded-[26px] shadow-float flex flex-col overflow-hidden animate-in zoom-in-95 fade-in duration-200">
        <div className="flex items-center gap-3 md:gap-4 px-4 md:px-7 py-3.5 md:py-5 border-b border-line shrink-0 pt-[max(0.875rem,env(safe-area-inset-top))]">
          <button type="button" onClick={onClose} aria-label="Voltar" className="md:hidden w-9 h-9 -ml-1 flex items-center justify-center rounded-full hover:bg-surface-2"><ArrowLeft size={20} /></button>
          <span className="hidden md:flex w-14 h-14 rounded-full bg-surface shadow-card items-center justify-center shrink-0"><CheckCircle2 size={26} strokeWidth={1.6} /></span>
          <div className="min-w-0 flex-1">
            <h2 className="text-[19px] md:text-[24px] font-extrabold tracking-tight leading-tight">{title}</h2>
            <p className="text-[12px] md:text-[13.5px] text-muted-foreground truncate">{subtitle}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-surface-2 shrink-0"><X size={20} /></button>
        </div>
        {children}
      </div>
    </div>
  )
}

function NewTaskModal({ clients, leads, members, workspace, templates, initialMode = 'unica', initialTemplateId, defaultAssigneeId, onClose, onCreated }: {
  clients: Client[]
  leads: Lead[]
  members: Member[]
  workspace: 'owl' | 'fdmc'
  templates: Task[]
  initialMode?: NewMode
  initialTemplateId?: string
  defaultAssigneeId?: string
  onClose: () => void
  onCreated: () => void
}) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [assigneeIds, setAssigneeIds] = useState<string[]>(defaultAssigneeId ? [defaultAssigneeId] : [])
  // Única, recorrente (o Hub cria sozinho no dia e horário) ou modelo
  const [mode, setMode] = useState<NewMode>(initialMode)
  const initialTemplate = templates.find(t => t.id === initialTemplateId)
  const [templateId, setTemplateId] = useState<string>(initialTemplate?.id ?? '')
  const template = templates.find(t => t.id === templateId)
  const [schedule, setSchedule] = useState<Schedule>({ frequency: 'semanal', weekdays: [1], month_day: 1, run_time: '10:00' })
  // Na OWL o cliente é obrigatório (menos em modelo); tarefa interna usa o cliente "OWL Creative Club"
  const clientRequired = workspace === 'owl' && mode !== 'modelo'
  const owlClient = clients.find(c => isOwlClient(c.name))
  const otherClients = clients.filter(c => c.id !== owlClient?.id)
  const [form, setForm] = useState({ title: initialTemplate?.title ?? '', description: initialTemplate?.description ?? '', client_id: '', priority: 'media', due_date: '', due_time: '' })
  function pickTemplate(id: string) {
    setTemplateId(id)
    const t = templates.find(x => x.id === id)
    if (t) setForm(f => ({ ...f, title: t.title, description: t.description ?? '' }))
  }
  const [dueKind, setDueKind] = useState<'fixa' | 'ate_sexta'>('fixa')
  const fridayDate = fridayOf(brToday())
  // Tarefa pra várias empresas: cada uma vira um item do checklist
  const [pickedClients, setPickedClients] = useState<string[]>([])
  // O que a pessoa falou no ditado (pra conferir o que foi entendido)
  const [voiceTranscript, setVoiceTranscript] = useState('')
  const role = useRole()
  const set = (field: string, value: string) => setForm(f => ({ ...f, [field]: value }))

  function applyVoice(d: { title: string; description: string | null; client_select: string; assignee_ids: string[]; priority: string; due_date: string | null }, transcript: string) {
    setVoiceTranscript(transcript)
    setForm({ title: d.title, description: d.description ?? '', client_id: d.client_select, priority: d.priority, due_date: d.due_date ?? '', due_time: '' })
    setAssigneeIds(d.assignee_ids)
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const title = form.title.trim()
    const description = form.description.trim()
    const clientRaw = form.client_id
    const is_global = clientRaw === 'todos'
    const multi = clientRaw === 'varias'
    const { client_id, lead_id } = is_global || multi ? { client_id: null, lead_id: null } : decodeEntitySelect(clientRaw)
    const checklist = multi ? clients.filter(c => pickedClients.includes(c.id)).map(c => c.name) : []
    const priority = form.priority
    const due_date = dueKind === 'ate_sexta' ? fridayDate : (form.due_date || null)
    const due_time = dueKind === 'fixa' && due_date && form.due_time ? form.due_time : null

    if (!title) { setError('Informe o título'); return }
    if (clientRequired && !clientRaw) { setError('Escolha o cliente. Para tarefa interna, use "OWL Creative Club".'); return }
    if (multi && checklist.length === 0) { setError('Escolha pelo menos uma empresa'); return }
    if (mode === 'recorrente' && schedule.frequency === 'semanal' && schedule.weekdays.length === 0) { setError('Escolha pelo menos um dia da semana.'); return }
    if (mode === 'recorrente' && !assigneeIds.length) { setError('Escolha quem é responsável (é quem recebe a notificação).'); return }
    setSaving(true)
    const fromTemplate = templateId && mode !== 'modelo' ? { template_id: templateId } : {}
    const res = mode === 'recorrente'
      ? await fetch('/api/task-recurrences', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title, description: description || null, client_id, lead_id, is_global, checklist, assignee_ids: assigneeIds, priority, workspace, ...schedule, ...fromTemplate }),
        })
      : await fetch('/api/tasks', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title, description: description || null, client_id, lead_id, is_global, checklist, assignee_ids: assigneeIds, priority, workspace, ...fromTemplate,
            ...(mode === 'modelo' ? { is_template: true } : { due_date, due_time, ...(dueKind === 'ate_sexta' && { due_kind: 'ate_sexta' }) }),
          }),
        })
    if (!res.ok) { const j = await res.json().catch(() => ({})); setError(j.error && /migration|cliente|dia|Horário|título/.test(j.error) ? j.error : 'Erro ao criar'); setSaving(false); return }
    onCreated()
  }

  return (
    <TaskModalShell
      title={mode === 'modelo' ? 'Novo modelo' : mode === 'recorrente' ? 'Nova tarefa recorrente' : 'Nova tarefa'}
      subtitle="Crie uma nova tarefa e defina os responsáveis, prazo e prioridade."
      onClose={onClose}>
      <form onSubmit={submit} className="flex-1 flex flex-col min-h-0">
      <div className="flex-1 overflow-y-auto overscroll-contain px-4 md:px-7 py-4 md:py-6">
        {mode !== 'modelo' && (
          <div className="grid grid-cols-2 gap-1 bg-surface-2/70 rounded-xl p-1 mb-3 sm:mb-4">
            {([['unica', 'Tarefa única'], ['recorrente', 'Recorrente']] as const).map(([k, lbl]) => (
              <button key={k} type="button" onClick={() => setMode(k)}
                className={`flex items-center justify-center gap-1.5 text-xs font-medium py-2 rounded-md transition-colors ${mode === k ? 'bg-surface-3 text-foreground' : 'text-muted-foreground hover:text-foreground'}`}>
                {k === 'recorrente' && <Repeat size={12} />}{lbl}
              </button>
            ))}
          </div>
        )}
        {/* modelo + ditado na mesma linha (economiza espaço no celular) */}
        <div className="flex items-start gap-2 mb-3 sm:mb-4">
          {mode !== 'modelo' && templates.length > 0 && (
            <div className="flex-1 min-w-0">
              <HubSelect value={templateId} onChange={e => (e.target.value ? pickTemplate(e.target.value) : setTemplateId(''))}
                className={`w-full bg-surface-2 border border-transparent rounded-full h-10 px-4 text-[13px] focus:outline-none focus:border-ink ${templateId ? 'text-foreground' : 'text-muted-foreground'}`}>
                <option value="">Usar modelo…</option>
                {templates.map(t => <option key={t.id} value={t.id}>{t.title}</option>)}
              </HubSelect>
              {template && <p className="text-[11px] text-muted-foreground mt-1">Copia título, descrição{(template.items_total ?? 0) > 0 ? ` e os ${template.items_total} itens do checklist` : ''}. Escolha cliente, prazo e responsáveis.</p>}
            </div>
          )}
          <div className={mode !== 'modelo' && templates.length > 0 ? 'shrink-0' : 'flex-1'}>
            <VoiceDictation<{ title: string; description: string | null; client_select: string; assignee_ids: string[]; priority: string; due_date: string | null }>
              me={ROLE_NAME[role] || ''}
              endpoint="/api/tasks/voice"
              label="Ditar tarefa"
              example="Ex: “criar relatório mensal da iMoowe pro Gabriel, prazo sexta”"
              fullWidth={!(mode !== 'modelo' && templates.length > 0)}
              onResult={applyVoice}
            />
          </div>
        </div>
        {voiceTranscript && (
          <div className="mb-4 rounded-xl bg-surface-2/70 px-3 py-2">
            <p className="text-[11px] text-muted-foreground mb-1 font-medium">Você disse</p>
            <p className="text-xs italic text-fg-2">“{voiceTranscript}”</p>
            <p className="text-[11px] text-muted-foreground mt-1.5">Confira os campos abaixo e corrija se precisar.</p>
          </div>
        )}
        <div className="space-y-4 md:space-y-5">
          <div>
            <label className={TL}>Título da tarefa *</label>
            <input
              type="text"
              name="title"
              value={form.title}
              onChange={e => set('title', e.target.value)}
              placeholder="Ex: Criar relatório mensal"
              className="w-full bg-surface-2 border border-transparent rounded-[12px] px-3.5 py-3 text-[13.5px] text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-ink transition-colors"
            />
          </div>
          <div className="grid md:grid-cols-2 gap-4 md:gap-5">
          <div>
            <label className={TL}>Cliente {clientRequired && '*'}</label>
            <HubSelect
              name="client_id"
              value={form.client_id}
              onChange={e => set('client_id', e.target.value)}
              className={`w-full bg-surface-2 border border-transparent rounded-[12px] px-3.5 py-3 text-[13.5px] focus:outline-none focus:border-ink transition-colors ${form.client_id ? 'text-foreground' : 'text-muted-foreground'}`}
            >
              <option value="" disabled={clientRequired}>{clientRequired ? 'Escolha o cliente…' : '— Nenhum cliente —'}</option>
              {owlClient && <option value={owlClient.id}>{owlClient.name} · tarefa interna</option>}
              <option value="todos">🌐 Todos os clientes</option>
              <option value="varias">☑ Várias empresas (um check para cada)</option>
              {otherClients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              {leads.length > 0 && (
                <optgroup label="Leads">
                  {leads.map(l => <option key={l.id} value={leadOptionValue(l.id)}>(Lead) {l.company_name}</option>)}
                </optgroup>
              )}
            </HubSelect>
            {form.client_id === 'varias' && (
              <div className="mt-2 rounded-xl bg-surface-2/70 p-3">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-[11px] text-muted-foreground">Marque as empresas. Depois você dá check em cada uma que já foi feita.</p>
                  <button
                    type="button"
                    onClick={() => setPickedClients(pickedClients.length === clients.length ? [] : clients.map(c => c.id))}
                    className="text-[11px] text-ink hover:underline shrink-0 ml-2"
                  >
                    {pickedClients.length === clients.length ? 'Limpar' : 'Todas'}
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {clients.map(c => {
                    const on = pickedClients.includes(c.id)
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setPickedClients(p => on ? p.filter(x => x !== c.id) : [...p, c.id])}
                        className={`text-xs px-2.5 py-1 rounded-full border transition-colors ${on ? 'bg-success/15 border-success/40 text-success' : 'border-line text-muted-foreground hover:text-foreground'}`}
                      >
                        {on && <Check size={10} className="inline mr-1" />}{c.name}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
          <div>
            <label className={TL}>Responsáveis</label>
            <AssigneeMultiSelect members={members} value={assigneeIds} onChange={setAssigneeIds} />
          </div>
          </div>
          <div>
            <label className={TL}>Descrição</label>
            <textarea
              name="description"
              value={form.description}
              onChange={e => set('description', e.target.value)}
              rows={2}
              placeholder="Detalhes opcionais..."
              onFocus={e => { e.currentTarget.rows = 3 }}
              className="w-full bg-surface-2 border border-transparent rounded-[12px] px-3.5 py-3 text-[13.5px] text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-ink transition-colors resize-none"
            />
          </div>
          <div className="grid md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] gap-4 md:gap-5 items-start">
          {mode === 'unica' && (
          <div>
            <label className={TL}>Prazo</label>
            <DueKindPicker value={dueKind} onChange={setDueKind} />
            {dueKind === 'ate_sexta' ? (
              <p className="text-[11px] text-muted-foreground mt-1.5">Prazo vai para sexta, {ddmm(fridayDate)}. Se não for concluída até lá, aparece com o selo “revisar”.</p>
            ) : (
              <>
                <div className="flex gap-2 mt-2">
                  <input
                    type="date"
                    name="due_date"
                    value={form.due_date}
                    onChange={e => set('due_date', e.target.value)}
                    className="w-full min-w-0 bg-surface-2 border border-transparent rounded-[12px] px-3.5 py-3 text-[13.5px] text-foreground focus:outline-none focus:border-ink transition-colors"
                  />
                  <input
                    type="time"
                    value={form.due_time}
                    onChange={e => set('due_time', e.target.value)}
                    disabled={!form.due_date}
                    title={form.due_date ? 'Horário (opcional)' : 'Escolha o prazo primeiro'}
                    className="w-[92px] shrink-0 bg-surface-2 border border-transparent rounded-[12px] px-2 py-3 text-[13.5px] text-foreground focus:outline-none focus:border-ink transition-colors disabled:opacity-40"
                  />
                </div>
                <p className="text-[11px] text-muted-foreground/70 mt-1 hidden sm:block">Vazio = tarefa fixa (sem prazo). Horário é opcional.</p>
              </>
            )}
          </div>
          )}
          <div>
            <label className={TL}>Prioridade</label>
            <div className="grid grid-cols-3 gap-1 bg-surface-2/70 rounded-xl p-1">
              {([['baixa', 'Baixa'], ['media', 'Média'], ['alta', 'Alta']] as const).map(([k, lbl]) => (
                <button key={k} type="button" onClick={() => set('priority', k)}
                  className={`text-xs font-medium py-1.5 rounded-md transition-colors ${form.priority === k ? (k === 'alta' ? 'bg-danger/15 text-danger' : 'bg-surface-3 text-foreground') : 'text-muted-foreground hover:text-foreground'}`}>
                  {lbl}
                </button>
              ))}
            </div>
          </div>
          </div>
          {mode === 'recorrente' && (
            <div>
              <label className={TL}>Quando criar</label>
              <RecurrencePicker value={schedule} onChange={setSchedule} />
            </div>
          )}
          {error && (
            <div className="flex items-center gap-2 text-xs text-danger">
              <AlertCircle size={12} /> {error}
            </div>
          )}
        </div>
      </div>
      <div className="shrink-0 border-t border-line px-4 md:px-7 py-3 md:py-4 flex items-center justify-end gap-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <button type="button" onClick={onClose} className="hidden md:inline-flex h-11 px-6 items-center rounded-full border border-line-strong text-[14px] font-medium hover:bg-surface-2">Cancelar</button>
        <button type="submit" disabled={saving} className="flex-1 md:flex-none h-12 md:h-11 px-6 rounded-full bg-ink text-on-ink text-[15px] md:text-[14px] font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60">
          <Check size={18} strokeWidth={2.4} />
          {saving ? 'Criando...' : mode === 'modelo' ? 'Criar modelo' : mode === 'recorrente' ? 'Criar recorrente' : 'Criar tarefa'}
        </button>
      </div>
      </form>
    </TaskModalShell>
  )
}

function EditTaskModal({ task, clients, leads, members, onClose, onSaved }: {
  task: Task
  clients: Client[]
  leads: Lead[]
  members: Member[]
  onClose: () => void
  onSaved: () => void
}) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [assigneeIds, setAssigneeIds] = useState<string[]>(task.assignees?.map(a => a.id) ?? [])
  const [form, setForm] = useState({
    title: task.title,
    description: task.description ?? '',
    client_id: task.is_global ? 'todos' : (task.lead_id ? leadOptionValue(task.lead_id) : (task.client_id ?? '')),
    priority: task.priority,
    due_date: task.due_date ?? '',
    due_time: task.due_time?.slice(0, 5) ?? '',
    status: task.status,
    follow_up_date: task.follow_up_date ?? '',
  })
  const [dueKind, setDueKind] = useState<'fixa' | 'ate_sexta'>(task.due_kind === 'ate_sexta' ? 'ate_sexta' : 'fixa')
  const [dueReason, setDueReason] = useState('')
  const [isTemplate, setIsTemplate] = useState(!!task.is_template)
  const fridayDate = fridayOf(brToday())
  // "Até sexta" que já era até sexta mantém a data, a não ser que peça para passar para a sexta desta semana
  const [renewFriday, setRenewFriday] = useState(false)
  const keptFriday = task.due_kind === 'ate_sexta' && !!task.due_date && !renewFriday
  const newDue = dueKind === 'ate_sexta' ? (keptFriday ? task.due_date : fridayDate) : (form.due_date || null)
  const dueChanged = (newDue ?? null) !== (task.due_date ?? null)

  function set(field: string, value: string) {
    setForm(f => ({ ...f, [field]: value }))
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const title = form.title.trim()
    if (!title) { setError('Informe o título'); return }
    if (form.status === 'aguardando_cliente' && !form.follow_up_date) { setError('Informe a data de retorno (quando cobrar o cliente).'); return }
    setSaving(true)
    const is_global = form.client_id === 'todos'
    const { client_id, lead_id } = is_global ? { client_id: null, lead_id: null } : decodeEntitySelect(form.client_id)
    const res = await fetch(`/api/tasks/${task.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title,
        description: form.description.trim() || null,
        client_id,
        lead_id,
        is_global,
        assignee_ids: assigneeIds,
        priority: form.priority,
        due_date: newDue,
        due_time: dueKind === 'fixa' && newDue && form.due_time ? form.due_time : null,
        ...(dueKind !== (task.due_kind === 'ate_sexta' ? 'ate_sexta' : 'fixa') && { due_kind: dueKind }),
        ...(dueChanged && dueReason.trim() && { due_change_reason: dueReason.trim() }),
        status: form.status,
        ...(form.status === 'aguardando_cliente' && { follow_up_date: form.follow_up_date }),
        ...(isTemplate !== !!task.is_template && { is_template: isTemplate }),
      }),
    })
    if (!res.ok) { const j = await res.json().catch(() => ({})); setError(j.error?.includes('migration') || j.error?.includes('retorno') ? j.error : 'Erro ao salvar'); setSaving(false); return }
    onSaved()
  }

  const inputCls = 'w-full bg-surface-2 border border-transparent rounded-[12px] px-3.5 py-3 text-[13.5px] text-foreground focus:outline-none focus:border-ink transition-colors'

  return (
    <TaskModalShell title="Editar tarefa" subtitle="Ajuste responsáveis, prazo, prioridade e status." onClose={onClose}>
      <form onSubmit={submit} className="flex-1 flex flex-col min-h-0">
      <div className="flex-1 overflow-y-auto overscroll-contain px-4 md:px-7 py-4 md:py-6">
        <div className="space-y-4 md:space-y-5">
          <div>
            <label className={TL}>Título *</label>
            <input type="text" value={form.title} onChange={e => set('title', e.target.value)} className={inputCls} />
          </div>
          <div className="grid md:grid-cols-2 gap-4 md:gap-5">
          <div>
            <label className={TL}>Cliente</label>
            <HubSelect value={form.client_id} onChange={e => set('client_id', e.target.value)} className={inputCls}>
              <option value="">— Nenhum cliente —</option>
              {clients.filter(c => isOwlClient(c.name)).map(c => <option key={c.id} value={c.id}>{c.name} · tarefa interna</option>)}
              <option value="todos">🌐 Todos os clientes</option>
              {clients.filter(c => !isOwlClient(c.name)).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              {leads.length > 0 && (
                <optgroup label="Leads">
                  {leads.map(l => <option key={l.id} value={leadOptionValue(l.id)}>(Lead) {l.company_name}</option>)}
                </optgroup>
              )}
            </HubSelect>
          </div>
          <div>
            <label className={TL}>Responsáveis</label>
            <AssigneeMultiSelect members={members} value={assigneeIds} onChange={setAssigneeIds} />
          </div>
          </div>
          <div>
            <label className={TL}>Descrição</label>
            <textarea value={form.description} onChange={e => set('description', e.target.value)} rows={2}
              placeholder="Detalhes opcionais..." className={`${inputCls} resize-none`} />
          </div>
          <div className="space-y-2">
            <label className={TL}>Prazo</label>
            <DueKindPicker value={dueKind} onChange={setDueKind} />
            {dueKind === 'ate_sexta' ? (
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <p className="text-[11px] text-muted-foreground">Prazo: sexta, {newDue ? ddmm(newDue) : ''}. Se não for concluída até lá, aparece com o selo “revisar”.</p>
                {keptFriday && task.due_date !== fridayDate && (
                  <button type="button" onClick={() => setRenewFriday(true)} className="text-[11px] font-medium text-ink border border-line hover:border-ink rounded-md px-2 py-1">
                    Passar para esta sexta ({ddmm(fridayDate)})
                  </button>
                )}
              </div>
            ) : (
              <div className="flex gap-2">
                <input type="date" value={form.due_date} onChange={e => set('due_date', e.target.value)} className={`${inputCls} min-w-0`} />
                <input type="time" value={form.due_time} onChange={e => set('due_time', e.target.value)} disabled={!form.due_date} title={form.due_date ? 'Horário (opcional)' : 'Escolha o prazo primeiro'} className={`${inputCls} !w-[92px] shrink-0 !px-2 disabled:opacity-40`} />
              </div>
            )}
            {dueChanged && (
              <div>
                <label className={TL}>Motivo da mudança <span className="text-muted-foreground/60">(opcional)</span></label>
                <input type="text" value={dueReason} onChange={e => setDueReason(e.target.value)} placeholder="Ex: cliente pediu mais tempo, dependia de material…" className={inputCls} />
              </div>
            )}
          </div>
          <div className="grid grid-cols-2 gap-4 md:gap-5 items-start">
          <div>
            <label className={TL}>Prioridade</label>
            <HubSelect value={form.priority} onChange={e => set('priority', e.target.value)} className={inputCls}>
              <option value="baixa">Baixa</option>
              <option value="media">Média</option>
              <option value="alta">Alta</option>
            </HubSelect>
          </div>
          <div>
            <label className={TL}>Status</label>
            <HubSelect value={form.status} onChange={e => set('status', e.target.value)} className={inputCls}>
              <option value="pendente">A fazer</option>
              <option value="em_andamento">Em andamento</option>
              <option value="aguardando_cliente">Aguardando cliente</option>
              <option value="concluido">Concluído</option>
            </HubSelect>
            {form.status === 'aguardando_cliente' && (
              <div className="mt-2">
                <label className={TL}>Data de retorno * <span className="text-muted-foreground/60">(quando cobrar o cliente)</span></label>
                <input type="date" value={form.follow_up_date} onChange={e => set('follow_up_date', e.target.value)} className={inputCls} />
              </div>
            )}
          </div>
          </div>
          <DueHistory changes={task.due_changes ?? []} />
          {(task.workspace ?? 'owl') === 'owl' && (
            <label className="flex items-start gap-2 rounded-xl bg-surface-2/70 p-3 cursor-pointer">
              <input type="checkbox" checked={isTemplate} onChange={e => setIsTemplate(e.target.checked)} className="mt-0.5 accent-ink" />
              <span className="text-xs">
                <span className="font-medium flex items-center gap-1.5"><Copy size={11} /> Usar como modelo</span>
                <span className="block text-muted-foreground mt-0.5">Some da lista e dos relatórios e vira opção em “Criar a partir de modelo” (copia título, descrição e checklist).</span>
              </span>
            </label>
          )}
          {error && <p className="text-xs text-danger flex items-center gap-1"><AlertCircle size={12} />{error}</p>}
        </div>
      </div>
      <div className="shrink-0 border-t border-line px-4 md:px-7 py-3 md:py-4 flex items-center justify-end gap-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <button type="button" onClick={onClose} className="hidden md:inline-flex h-11 px-6 items-center rounded-full border border-line-strong text-[14px] font-medium hover:bg-surface-2">Cancelar</button>
        <button type="submit" disabled={saving} className="flex-1 md:flex-none h-12 md:h-11 px-6 rounded-full bg-ink text-on-ink text-[15px] md:text-[14px] font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60">
          <Check size={18} strokeWidth={2.4} />
          {saving ? 'Salvando...' : 'Salvar alterações'}
        </button>
      </div>
      </form>
    </TaskModalShell>
  )
}

function downloadTemplate() {
  const csv = [
    'Tarefa,Responsavel,Prazo,Prioridade,Cliente,Descricao',
    'Criar relatório mensal,Gustavo,2026-09-05,alta,iMoowie,Relatório de resultados agosto',
    'Post feed semana 3,Julia,2026-09-08,media,,',
    'Reunião com cliente,Thomas,2026-09-10,alta,Valure Contabilidade,Apresentar proposta',
  ].join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = 'modelo-importacao-tarefas.csv'; a.click()
  URL.revokeObjectURL(url)
}

function ImportModal({ onClose, onImported }: { onClose: () => void; onImported: () => void }) {
  const [status, setStatus] = useState<'idle' | 'loading' | 'done' | 'error'>('idle')
  const [result, setResult] = useState<{ created: number; skipped: number } | null>(null)
  const [errorMsg, setErrorMsg] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  async function handleFile(file: File) {
    if (!file) return
    setStatus('loading')
    const form = new FormData()
    form.append('file', file)
    try {
      const res = await fetch('/api/tasks/import', { method: 'POST', body: form })
      const data = await res.json()
      if (!res.ok) { setErrorMsg(data.error ?? 'Erro ao importar'); setStatus('error'); return }
      setResult({ created: data.created, skipped: data.skipped })
      setStatus('done')
    } catch {
      setErrorMsg('Erro de conexão'); setStatus('error')
    }
  }

  const [over, setOver] = useState(false)
  const steps: [string, React.ReactNode][] = [
    ['Baixe o modelo', 'Uma planilha pronta, já com as colunas certas.'],
    ['Preencha as tarefas', <>Colunas: <b className="text-ink font-semibold">Tarefa, Responsável, Prazo, Prioridade, Cliente</b></>],
    ['Prazo e prioridade', <>Prazo em <b className="text-ink font-semibold">DD/MM/AAAA</b> · prioridade <b className="text-ink font-semibold">alta, média ou baixa</b></>],
    ['Envie o arquivo', 'CSV ou Excel. Linhas sem título são puladas.'],
  ]

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center md:p-6" onClick={e => { if (e.target === e.currentTarget && status !== 'loading') onClose() }}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm pointer-events-none" />
      <div className="relative w-full md:max-w-[560px] bg-canvas rounded-t-[26px] md:rounded-[26px] shadow-float overflow-hidden animate-in zoom-in-95 fade-in duration-200">
        <div className="flex items-center gap-4 px-6 py-5 border-b border-line">
          <span className="w-12 h-12 rounded-full bg-surface shadow-card flex items-center justify-center shrink-0"><Upload size={22} strokeWidth={1.7} /></span>
          <div className="min-w-0 flex-1">
            <h2 className="text-[20px] md:text-[22px] font-extrabold tracking-tight leading-tight">Importar tarefas</h2>
            <p className="text-[13px] text-muted-foreground">Suba várias tarefas de uma vez por planilha.</p>
          </div>
          <button onClick={onClose} aria-label="Fechar" className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-surface-2 shrink-0"><X size={20} /></button>
        </div>

        <div className="p-6 space-y-6">
          {status === 'idle' && (
            <>
              <ol className="bg-surface rounded-[20px] shadow-card divide-y divide-line">
                {steps.map(([t, d], i) => (
                  <li key={t} className="flex items-start gap-4 px-4 py-3">
                    <span className="w-6 h-6 rounded-full bg-ink text-on-ink text-[12px] font-bold flex items-center justify-center shrink-0 mt-0.5">{i + 1}</span>
                    <div className="min-w-0">
                      <p className="text-[14px] font-semibold">{t}</p>
                      <p className="text-[12.5px] text-muted-foreground mt-0.5">{d}</p>
                    </div>
                  </li>
                ))}
              </ol>

              <button
                onClick={() => fileRef.current?.click()}
                onDragOver={e => { e.preventDefault(); setOver(true) }}
                onDragLeave={() => setOver(false)}
                onDrop={e => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files?.[0]; if (f) handleFile(f) }}
                className={`w-full flex flex-col items-center justify-center gap-4 rounded-[20px] border-2 border-dashed py-8 px-6 transition-colors ${over ? 'border-ink bg-surface-2' : 'border-line-strong hover:border-ink/60 hover:bg-surface/60'}`}
              >
                <span className="w-14 h-14 rounded-2xl bg-success/12 text-success flex items-center justify-center"><FileSpreadsheet size={28} strokeWidth={1.6} /></span>
                <span className="text-center">
                  <span className="block text-[15px] font-semibold">Arraste a planilha aqui</span>
                  <span className="block text-[12.5px] text-muted-foreground mt-1">ou clique para escolher · CSV, XLSX ou XLS</span>
                </span>
              </button>
              <input ref={fileRef} type="file" accept=".csv,.xlsx,.xls" className="hidden"
                onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f) }} />

              <div className="flex flex-col-reverse sm:flex-row gap-2">
                <button onClick={onClose} className={`sm:flex-1 ${btnSecondary}`}>Cancelar</button>
                <button onClick={downloadTemplate} className={`sm:flex-1 ${btnSecondary} inline-flex items-center justify-center gap-2`}>
                  <Download size={16} /> Baixar modelo
                </button>
              </div>
            </>
          )}

          {status === 'loading' && (
            <div className="flex flex-col items-center justify-center py-12 gap-4">
              <div className="w-8 h-8 border-2 border-ink border-t-transparent rounded-full animate-spin" />
              <p className="text-[14px] text-muted-foreground">Importando tarefas…</p>
            </div>
          )}

          {status === 'done' && result && (
            <>
              <div className="flex flex-col items-center py-6 gap-4 text-center">
                <span className="w-16 h-16 rounded-full bg-success/15 flex items-center justify-center"><Check size={32} className="text-success" strokeWidth={2.4} /></span>
                <div>
                  <p className="text-[32px] leading-none font-extrabold tracking-tight tabular-nums">{result.created}</p>
                  <p className="text-[14px] font-semibold mt-2">{result.created === 1 ? 'tarefa criada' : 'tarefas criadas'}</p>
                  {result.skipped > 0 && <p className="text-[12.5px] text-muted-foreground mt-1">{result.skipped} linha{result.skipped > 1 ? 's' : ''} pulada{result.skipped > 1 ? 's' : ''} (sem título)</p>}
                </div>
              </div>
              <button onClick={onImported} className={`w-full ${btnPrimary}`}>Ver tarefas</button>
            </>
          )}

          {status === 'error' && (
            <>
              <div className="flex flex-col items-center py-6 gap-4 text-center">
                <span className="w-16 h-16 rounded-full bg-danger/15 flex items-center justify-center"><AlertCircle size={32} className="text-danger" /></span>
                <div>
                  <p className="text-[16px] font-semibold">Não deu para importar</p>
                  <p className="text-[12.5px] text-muted-foreground mt-1">{errorMsg}</p>
                </div>
              </div>
              <div className="flex gap-2">
                <button onClick={onClose} className={`flex-1 ${btnSecondary}`}>Fechar</button>
                <button onClick={() => setStatus('idle')} className={`flex-1 ${btnPrimary}`}>Tentar de novo</button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

export default function TarefasPage() {
  return <TarefasView workspace="owl" />
}

// Calendário pequeno da lateral (como na referência): pontinhos na cor do cliente nos dias com prazo
function MiniCalendar({ today, picked, onPick, dots }: { today: string; picked: string | null; onPick: (d: string) => void; dots: Record<string, string[]> }) {
  const [cursor, setCursor] = useState(() => today.slice(0, 7))
  const [y, m] = cursor.split('-').map(Number)
  const first = new Date(y, m - 1, 1)
  const startPad = first.getDay()
  const daysIn = new Date(y, m, 0).getDate()
  const prevDays = new Date(y, m - 1, 0).getDate()
  const cells: { day: number; key: string; out: boolean }[] = []
  for (let i = startPad - 1; i >= 0; i--) {
    const d = new Date(y, m - 2, prevDays - i)
    cells.push({ day: prevDays - i, key: d.toLocaleDateString('en-CA'), out: true })
  }
  for (let d = 1; d <= daysIn; d++) cells.push({ day: d, key: `${cursor}-${String(d).padStart(2, '0')}`, out: false })
  while (cells.length % 7) { const n = cells.length - startPad - daysIn + 1; cells.push({ day: n, key: new Date(y, m, n).toLocaleDateString('en-CA'), out: true }) }
  const move = (k: number) => { const d = new Date(y, m - 1 + k, 1); setCursor(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`) }
  const title = first.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }).replace(' de ', ' ')
  return (
    <div className="bg-surface rounded-[20px] shadow-card p-4">
      <div className="flex items-center justify-between mb-3">
        <button onClick={() => move(-1)} aria-label="Mês anterior" className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-surface-2"><ChevronLeft size={17} /></button>
        <p className="text-[15px] font-bold first-letter:uppercase">{title}</p>
        <button onClick={() => move(1)} aria-label="Próximo mês" className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-surface-2"><ChevronRight size={17} /></button>
      </div>
      <div className="grid grid-cols-7 text-center text-[10.5px] font-medium text-muted-foreground mb-1">
        {['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'].map(d => <span key={d}>{d}</span>)}
      </div>
      <div className="grid grid-cols-7 gap-y-0.5">
        {cells.map(c => {
          const isToday = c.key === today
          const isPicked = c.key === picked
          const colors = [...new Set(dots[c.key] ?? [])].slice(0, 3)
          return (
            <button key={c.key + (c.out ? 'o' : '')} onClick={() => onPick(c.key)}
              className={`h-10 rounded-[11px] flex flex-col items-center justify-center gap-[3px] text-[13px] tabular-nums ${
                isPicked ? 'bg-ink text-on-ink font-bold' : isToday ? 'ring-1 ring-ink font-bold' : c.out ? 'text-fg-4' : 'text-fg-2 hover:bg-surface-2'}`}>
              {c.day}
              <span className="flex gap-[2px] h-[5px]">{colors.map((col, i) => <span key={i} className="w-[5px] h-[5px] rounded-full" style={{ background: col }} />)}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
