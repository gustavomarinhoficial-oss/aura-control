'use client'

import { useEffect, useState, useCallback, useRef } from 'react'
import { useSearchParams } from 'next/navigation'
import { Plus, Circle, Loader2, CheckCircle2, Trash2, AlertCircle, Calendar, ChevronDown, ChevronRight, Check, Edit2, Upload, Download, X, FileSpreadsheet } from 'lucide-react'
import { formatDate } from '@/lib/utils/format'
import { leadOptionValue, decodeEntitySelect } from '@/lib/utils/entitySelect'
import { useRole } from '@/lib/hooks/useRole'
import { JULIA_TASK_MEMBERS, ROLE_NAME } from '@/lib/roles'
import { VoiceDictation } from '@/components/domain/reunioes/VoiceDictation'
import { Select, SelectContent, SelectItem, SelectTrigger } from '@/components/ui/select'
import { ClientAvatar } from '@/components/domain/ClientAvatar'
import { useLogoColors } from '@/lib/logoColor'
import type { Task, TaskStatus, TaskPriority, Member, TaskItem } from '@/lib/supabase/types'

const statusConfig: Record<TaskStatus, { label: string; icon: React.ElementType; color: string }> = {
  pendente: { label: 'Pendente', icon: Circle, color: 'text-muted-foreground' },
  em_andamento: { label: 'Em andamento', icon: Loader2, color: 'text-[#f59e0b]' },
  concluido: { label: 'Concluído', icon: CheckCircle2, color: 'text-[#22c55e]' },
}

const priorityConfig: Record<TaskPriority, { label: string; color: string }> = {
  baixa: { label: 'Baixa', color: 'text-muted-foreground' },
  media: { label: 'Média', color: 'text-[#f59e0b]' },
  alta: { label: 'Alta', color: 'text-[#ef4444]' },
}

interface Client { id: string; name: string; logo_url?: string | null }
interface Lead { id: string; company_name: string }

// "14:30:00" -> "14h30"; "09:00" -> "9h"
function formatTime(t: string | null | undefined): string {
  if (!t) return ''
  const [h, m] = t.split(':')
  return `${Number(h)}h${m && m !== '00' ? m : ''}`
}

function MemberAvatar({ member, size = 20 }: { member: { initials: string; color: string; name: string; avatar_url?: string | null }; size?: number }) {
  if (member.avatar_url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={member.avatar_url} alt={member.name} title={member.name} style={{ width: size, height: size }} className="rounded-full object-cover border border-[#2a2a2a] shrink-0 cursor-default" />
  }
  return (
    <div
      title={member.name}
      style={{ width: size, height: size, backgroundColor: member.color + '33', borderColor: member.color + '66', fontSize: size * 0.38 }}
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
                ? 'border-[#efefef] bg-[#efefef]/15 text-[#efefef]'
                : 'border-[#2a2a2a] text-muted-foreground hover:border-[#3a3a3a] hover:text-foreground'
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
    <div className="mt-3 pt-3 border-t border-[#2a2a2a] space-y-1.5">
      {items.length > 0 && (
        <div className="flex items-center gap-2 mb-2">
          <div className="flex-1 h-1 bg-[#2a2a2a] rounded-full overflow-hidden">
            <div className={`h-full rounded-full transition-all ${done === items.length ? 'bg-[#22c55e]' : 'bg-[#efefef]'}`} style={{ width: `${Math.round((done / items.length) * 100)}%` }} />
          </div>
          <span className={`text-[10px] shrink-0 ${done === items.length ? 'text-[#22c55e]' : 'text-muted-foreground'}`}>{done}/{items.length}</span>
        </div>
      )}
      {items.map(item => (
        <div key={item.id} className="group flex items-center gap-2">
          <button
            onClick={() => toggleItem(item.id, item.completed)}
            className={`w-3.5 h-3.5 rounded border shrink-0 flex items-center justify-center transition-colors ${
              item.completed ? 'bg-[#22c55e] border-[#22c55e]' : 'border-[#3a3a3a] hover:border-[#22c55e]'
            }`}
          >
            {item.completed && <Check size={8} className="text-white" />}
          </button>
          <span className={`text-xs flex-1 ${item.completed ? 'text-[#22c55e]' : 'text-foreground'}`}>{item.title}</span>
          <button
            onClick={() => deleteItem(item.id)}
            className="opacity-100 md:opacity-0 md:group-hover:opacity-100 text-muted-foreground hover:text-[#ef4444] transition-all"
          >
            <Trash2 size={10} />
          </button>
        </div>
      ))}
    </div>
  )
}

export function TarefasView({ workspace = 'owl' }: { workspace?: 'owl' | 'fdmc' } = {}) {
  const role = useRole()
  const isJulia = role === 'julia'
  const searchParams = useSearchParams()
  const highlightId = searchParams.get('task')

  const [tasks, setTasks] = useState<Task[]>([])
  const [clients, setClients] = useState<Client[]>([])
  const [leads, setLeads] = useState<Lead[]>([])
  const [members, setMembers] = useState<Member[]>([])
  const [loading, setLoading] = useState(true)
  const [showNew, setShowNew] = useState(false)
  const [showImport, setShowImport] = useState(false)
  const [activeTab, setActiveTab] = useState<'todas' | 'concluidas'>('todas')
  const [activeOwner, setActiveOwner] = useState<string>('todos')
  const [expandedTask, setExpandedTask] = useState<string | null>(null)
  const [editingTask, setEditingTask] = useState<Task | null>(null)
  const [pulseTask, setPulseTask] = useState<string | null>(null)
  // logo e cor principal da logo de cada cliente, pra identificar a tarefa de longe
  const logoColors = useLogoColors(clients.map(c => c.logo_url))
  const clientById = new Map(clients.map(c => [c.id, c]))

  const load = useCallback(async () => {
    setLoading(true)
    const [tasksRes, clientsRes, leadsRes, membersRes] = await Promise.all([
      fetch(`/api/tasks?workspace=${workspace}`).then(r => r.json()).catch(() => []),
      fetch('/api/clients').then(r => r.json()).catch(() => []),
      fetch('/api/leads').then(r => r.json()).catch(() => []),
      fetch('/api/members').then(r => r.json()).catch(() => []),
    ])
    setTasks(Array.isArray(tasksRes) ? tasksRes : [])
    setClients(Array.isArray(clientsRes) ? clientsRes : [])
    setLeads(Array.isArray(leadsRes) ? leadsRes : [])
    setMembers(Array.isArray(membersRes) ? membersRes : [])
    setLoading(false)
  }, [workspace])

  useEffect(() => { load() }, [load])

  // Veio de um link "Ver tarefa" (ex: do Omar) — acha a tarefa, foca a aba certa e destaca
  useEffect(() => {
    if (!highlightId || loading || tasks.length === 0) return
    const target = tasks.find(t => t.id === highlightId)
    if (!target) return
    setActiveTab(target.status === 'concluido' ? 'concluidas' : 'todas')
    setPulseTask(highlightId)
    const timer = setTimeout(() => {
      document.getElementById(`task-${highlightId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 50)
    const clear = setTimeout(() => setPulseTask(null), 2500)
    return () => { clearTimeout(timer); clearTimeout(clear) }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [highlightId, loading, tasks.length])

  async function updateStatus(id: string, status: TaskStatus) {
    setTasks(prev => prev.map(t => t.id === id ? { ...t, status } : t))
    await fetch(`/api/tasks/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    })
    load()
  }

  async function deleteTask(id: string) {
    setTasks(prev => prev.filter(t => t.id !== id))
    await fetch(`/api/tasks/${id}`, { method: 'DELETE' })
  }

  const today = new Date().toISOString().split('T')[0]
  const nowHHMM = new Date().toTimeString().slice(0, 5)

  // Para Julia: mostrar apenas tarefas da Julia e do Gabriel
  const baseTasks = isJulia
    ? tasks.filter(t => t.assignees?.some(a => JULIA_TASK_MEMBERS.includes(a.name)))
    : tasks

  const fixedCount = baseTasks.filter(t => !t.due_date && t.status !== 'concluido').length
  const overdueCount = baseTasks.filter(t => t.due_date && t.due_date < today && t.status !== 'concluido').length

  const ownerFiltered = activeOwner === 'todos'
    ? baseTasks
    : baseTasks.filter(t => t.assignees?.some(a => a.name === activeOwner))

  // Para Julia: filtrar botões de membro para mostrar só Julia e Gabriel
  const visibleMembers = isJulia
    ? members.filter(m => JULIA_TASK_MEMBERS.includes(m.name))
    : members

  const openTasks = ownerFiltered
    .filter(t => t.status !== 'concluido')
    .sort((a, b) => {
      // Sem prazo = tarefa fixa/diária: fica sempre no topo.
      if (!a.due_date && !b.due_date) return 0
      if (!a.due_date) return -1
      if (!b.due_date) return 1
      return a.due_date.localeCompare(b.due_date) || (a.due_time ?? '99').localeCompare(b.due_time ?? '99')
    })
  const doneTasks = ownerFiltered.filter(t => t.status === 'concluido')
  const filtered = activeTab === 'todas' ? openTasks : doneTasks

  const counts = {
    open: baseTasks.filter(t => t.status !== 'concluido').length,
    concluido: baseTasks.filter(t => t.status === 'concluido').length,
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">{workspace === 'fdmc' ? 'Tarefas — FDMC' : 'Tarefas'}</h1>
          <p className="text-sm text-muted-foreground mt-1">
            {counts.open} abertas · {counts.concluido} concluídas
            {fixedCount > 0 && <span className="text-[#efefef] ml-2">· {fixedCount} fixas (sem prazo)</span>}
            {overdueCount > 0 && <span className="text-[#ef4444] ml-2">· {overdueCount} atrasadas</span>}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {workspace === 'owl' && (
            <button
              onClick={() => setShowImport(true)}
              className="flex items-center gap-2 border border-[#2a2a2a] hover:bg-[#1a1a1a] text-sm font-medium px-3 py-2 rounded-lg transition-colors text-muted-foreground hover:text-foreground"
            >
              <Upload size={14} />
              <span className="hidden sm:inline">Importar</span>
            </button>
          )}
          <button
            onClick={() => setShowNew(true)}
            className="flex items-center gap-2 bg-[#efefef] hover:bg-[#d9d9d9] text-[#111111] text-sm font-medium px-4 py-2 rounded-lg transition-colors"
          >
            <Plus size={14} />
            Nova tarefa
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="space-y-3">
        <div className="flex gap-1 bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg p-1 w-fit">
          {([['todas', 'Todas'], ['concluidas', 'Concluídas']] as const).map(([val, lbl]) => (
            <button
              key={val}
              onClick={() => setActiveTab(val)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                activeTab === val ? 'bg-[#2a2a2a] text-foreground' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        {/* Filtro por pessoa */}
        {visibleMembers.length > 0 && (
          <div className="flex items-center gap-1 overflow-x-auto" style={{ scrollbarWidth: 'none' }}>
            {(['todos', ...visibleMembers.map(m => m.name)]).map(person => (
              <button
                key={person}
                onClick={() => setActiveOwner(person)}
                className={`px-3 py-1.5 rounded-lg text-sm whitespace-nowrap transition-colors shrink-0 ${
                  activeOwner === person
                    ? 'bg-[#efefef]/15 text-[#efefef] font-medium'
                    : 'text-muted-foreground hover:text-foreground hover:bg-[#1a1a1a]'
                }`}
              >
                {person === 'todos' ? 'Todos' : person}
                {activeOwner === person && person !== 'todos' && (
                  <span className="ml-1.5 text-[10px] bg-[#efefef]/20 text-[#efefef] px-1.5 py-0.5 rounded-full">
                    {filtered.length}
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center h-40">
          <div className="w-5 h-5 border-2 border-[#efefef] border-t-transparent rounded-full animate-spin" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-48 gap-3 text-center bg-[#1a1a1a] border border-[#2a2a2a] rounded-xl">
          <CheckCircle2 size={28} className="text-muted-foreground" strokeWidth={1} />
          <div>
            <p className="text-sm font-medium">Nenhuma tarefa</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              {activeTab === 'concluidas' ? 'Nenhuma tarefa concluída ainda' : 'Crie sua primeira tarefa'}
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map(task => {
            const sc = statusConfig[task.status]
            const pc = priorityConfig[task.priority]
            const isOverdue = task.status !== 'concluido' && !!task.due_date && (task.due_date < today || (task.due_date === today && !!task.due_time && task.due_time.slice(0, 5) < nowHHMM))
            const isExpanded = expandedTask === task.id
            const client = !task.is_global && task.client_id ? clientById.get(task.client_id) : undefined
            const brand = client?.logo_url ? logoColors[client.logo_url] ?? null : null
            return (
              <div
                key={task.id}
                id={`task-${task.id}`}
                style={brand ? { borderLeftColor: brand, borderLeftWidth: 3 } : undefined}
                className={`group bg-[#1a1a1a] border rounded-xl px-5 py-4 transition-all duration-500 ${
                  pulseTask === task.id
                    ? 'border-[#efefef] ring-2 ring-[#efefef]/40'
                    : task.status === 'concluido' ? 'border-[#2a2a2a] opacity-60' : 'border-[#2a2a2a] hover:border-[#3a3a3a]'
                }`}
              >
                <div className="flex items-start gap-4">
                  {/* Status toggle */}
                  <Select value={task.status} onValueChange={v => updateStatus(task.id, v as TaskStatus)}>
                    <SelectTrigger
                      aria-label="Alterar status da tarefa"
                      className="h-auto w-auto gap-0.5 p-0.5 border-0 bg-transparent rounded-md mt-0.5 hover:bg-[#2a2a2a] data-[size=default]:h-auto [&_svg:not([class*='size-'])]:size-3"
                    >
                      <sc.icon size={18} className={`${sc.color} ${task.status === 'em_andamento' ? 'animate-spin' : ''}`} strokeWidth={1.5} />
                    </SelectTrigger>
                    <SelectContent align="start" alignItemWithTrigger={false}>
                      {(Object.keys(statusConfig) as TaskStatus[]).map(s => {
                        const opt = statusConfig[s]
                        return (
                          <SelectItem key={s} value={s}>
                            <opt.icon size={14} className={opt.color} strokeWidth={1.5} />
                            {opt.label}
                          </SelectItem>
                        )
                      })}
                    </SelectContent>
                  </Select>

                  {/* Conteúdo */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p
                        onClick={() => ((task.items_total ?? 0) > 0 ? setExpandedTask(isExpanded ? null : task.id) : setEditingTask(task))}
                        className={`text-sm font-medium cursor-pointer ${task.status === 'concluido' ? 'line-through text-muted-foreground' : 'text-foreground'}`}
                      >
                        {task.title}
                      </p>
                      <button
                        onClick={() => setEditingTask(task)}
                        className="opacity-100 md:opacity-0 md:group-hover:opacity-100 text-muted-foreground hover:text-[#efefef] transition-all shrink-0"
                        title="Editar tarefa"
                      >
                        <Edit2 size={11} />
                      </button>
                    </div>
                    {task.description && (
                      <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">{task.description}</p>
                    )}
                    <div className="flex items-center gap-3 mt-2 flex-wrap">
                      {task.is_global ? (
                        <span className="text-[11px] text-[#60a5fa] bg-[#60a5fa]/10 px-2 py-0.5 rounded-full">
                          🌐 Todos os clientes
                        </span>
                      ) : task.clients ? (
                        <span
                          className="flex items-center gap-1.5 text-[11px] font-medium text-[#efefef] bg-[#efefef]/10 pl-0.5 pr-2 py-0.5 rounded-full"
                          style={brand ? { color: brand, background: `color-mix(in srgb, ${brand} 14%, transparent)` } : undefined}
                        >
                          <ClientAvatar name={task.clients.name} logoUrl={client?.logo_url} size={16} />
                          {task.clients.name}
                        </span>
                      ) : task.leads && (
                        <span className="text-[11px] text-[#f59e0b] bg-[#f59e0b]/10 px-2 py-0.5 rounded-full">
                          (Lead) {task.leads.company_name}
                        </span>
                      )}
                      <span className={`text-[11px] font-medium ${pc.color}`}>{pc.label}</span>
                      {(task.items_total ?? 0) > 0 && (
                        <button
                          onClick={() => setExpandedTask(isExpanded ? null : task.id)}
                          className={`flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full ${task.items_done === task.items_total ? 'text-[#22c55e] bg-[#22c55e]/10' : 'text-muted-foreground bg-[#2a2a2a]'}`}
                          title="Abrir checklist"
                        >
                          <Check size={10} /> {task.items_done}/{task.items_total}
                        </button>
                      )}
                      {!task.due_date && task.status !== 'concluido' && (
                        <span className="text-[11px] font-medium text-[#efefef] bg-[#efefef]/10 px-2 py-0.5 rounded-full">Fixa · sem prazo</span>
                      )}
                      {task.due_date && (
                        <span className={`flex items-center gap-1 text-[11px] ${isOverdue ? 'text-[#ef4444]' : 'text-muted-foreground'}`}>
                          {isOverdue && <AlertCircle size={10} />}
                          <Calendar size={10} />
                          {formatDate(task.due_date)}{task.due_time && ` · ${formatTime(task.due_time)}`}
                        </span>
                      )}
                      <AssigneeAvatars assignees={task.assignees} size={18} />
                    </div>
                  </div>

                  {/* Abre a lista de empresas (só nas tarefas que têm) */}
                  {(task.items_total ?? 0) > 0 && (
                    <button
                      onClick={() => setExpandedTask(isExpanded ? null : task.id)}
                      className="text-muted-foreground hover:text-foreground transition-colors mt-0.5"
                      title="Empresas"
                    >
                      {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                    </button>
                  )}

                  {/* Delete */}
                  <button
                    onClick={() => deleteTask(task.id)}
                    className="opacity-100 md:opacity-0 md:group-hover:opacity-100 text-muted-foreground hover:text-[#ef4444] transition-all mt-0.5"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>

                {(task.items_total ?? 0) > 0 && (
                  <div className="mt-3 h-1 bg-[#2a2a2a] rounded-full overflow-hidden" title={`${task.items_done}/${task.items_total}`}>
                    <div className="h-full bg-[#22c55e] rounded-full transition-all" style={{ width: `${Math.round(((task.items_done ?? 0) / (task.items_total ?? 1)) * 100)}%` }} />
                  </div>
                )}

                {isExpanded && (task.items_total ?? 0) > 0 && <TaskChecklist taskId={task.id} onCounts={(done, total) => setTasks(ts => ts.map(t => t.id === task.id ? { ...t, items_done: done, items_total: total } : t))} />}
              </div>
            )
          })}
        </div>
      )}

      {showNew && (
        <NewTaskModal
          clients={clients}
          leads={leads}
          members={members}
          workspace={workspace}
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

function NewTaskModal({ clients, leads, members, workspace, onClose, onCreated }: {
  clients: Client[]
  leads: Lead[]
  members: Member[]
  workspace: 'owl' | 'fdmc'
  onClose: () => void
  onCreated: () => void
}) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [assigneeIds, setAssigneeIds] = useState<string[]>([])
  const [form, setForm] = useState({ title: '', description: '', client_id: '', priority: 'media', due_date: '', due_time: '' })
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
    const due_date = form.due_date || null
    const due_time = due_date && form.due_time ? form.due_time : null

    if (!title) { setError('Informe o título'); return }
    if (multi && checklist.length === 0) { setError('Escolha pelo menos uma empresa'); return }
    setSaving(true)
    const res = await fetch('/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, description: description || null, client_id, lead_id, is_global, checklist, assignee_ids: assigneeIds, priority, due_date, due_time, workspace }),
    })
    if (!res.ok) { const j = await res.json().catch(() => ({})); setError(j.error?.includes('migration') ? j.error : 'Erro ao criar tarefa'); setSaving(false); return }
    onCreated()
  }

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-[#1a1a1a] border border-[#2a2a2a] rounded-xl w-full max-w-md p-6">
        <h2 className="text-base font-semibold mb-4">Nova tarefa</h2>
        <div className="mb-4">
          <VoiceDictation<{ title: string; description: string | null; client_select: string; assignee_ids: string[]; priority: string; due_date: string | null }>
            me={ROLE_NAME[role] || ''}
            endpoint="/api/tasks/voice"
            label="Ditar tarefa"
            example="Ex: “criar relatório mensal da iMoowe pro Gabriel, prazo sexta”"
            fullWidth
            onResult={applyVoice}
          />
        </div>
        {voiceTranscript && (
          <div className="mb-4 rounded-lg border border-[#2a2a2a] bg-[#111111] px-3 py-2">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Você disse</p>
            <p className="text-xs italic text-[#d4d4d4]">“{voiceTranscript}”</p>
            <p className="text-[10px] text-muted-foreground mt-1.5">Confira os campos abaixo e corrija se precisar.</p>
          </div>
        )}
        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="block text-xs text-muted-foreground mb-1">Título *</label>
            <input
              type="text"
              name="title"
              value={form.title}
              onChange={e => set('title', e.target.value)}
              placeholder="Ex: Criar relatório mensal"
              className="w-full bg-[#111111] border border-[#2a2a2a] rounded-lg px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-[#efefef] transition-colors"
            />
          </div>
          <div>
            <label className="block text-xs text-muted-foreground mb-1">Descrição</label>
            <textarea
              name="description"
              value={form.description}
              onChange={e => set('description', e.target.value)}
              rows={2}
              placeholder="Detalhes opcionais..."
              className="w-full bg-[#111111] border border-[#2a2a2a] rounded-lg px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-[#efefef] transition-colors resize-none"
            />
          </div>
          <div>
            <label className="block text-xs text-muted-foreground mb-1">Cliente</label>
            <select
              name="client_id"
              value={form.client_id}
              onChange={e => set('client_id', e.target.value)}
              className="w-full bg-[#111111] border border-[#2a2a2a] rounded-lg px-3 py-2.5 text-sm text-foreground focus:outline-none focus:border-[#efefef] transition-colors"
            >
              <option value="">— Nenhum cliente —</option>
              <option value="todos">🌐 Todos os clientes</option>
              <option value="varias">☑ Várias empresas (um check para cada)</option>
              {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              {leads.length > 0 && (
                <optgroup label="Leads">
                  {leads.map(l => <option key={l.id} value={leadOptionValue(l.id)}>(Lead) {l.company_name}</option>)}
                </optgroup>
              )}
            </select>
            {form.client_id === 'varias' && (
              <div className="mt-2 rounded-lg border border-[#2a2a2a] bg-[#111111] p-3">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-[11px] text-muted-foreground">Marque as empresas. Depois você dá check em cada uma que já foi feita.</p>
                  <button
                    type="button"
                    onClick={() => setPickedClients(pickedClients.length === clients.length ? [] : clients.map(c => c.id))}
                    className="text-[11px] text-[#efefef] hover:underline shrink-0 ml-2"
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
                        className={`text-xs px-2.5 py-1 rounded-full border transition-colors ${on ? 'bg-[#22c55e]/15 border-[#22c55e]/40 text-[#22c55e]' : 'border-[#2a2a2a] text-muted-foreground hover:text-foreground'}`}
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
            <label className="block text-xs text-muted-foreground mb-1">Responsáveis</label>
            <AssigneeMultiSelect members={members} value={assigneeIds} onChange={setAssigneeIds} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Prioridade</label>
              <select
                name="priority"
                value={form.priority}
                onChange={e => set('priority', e.target.value)}
                className="w-full bg-[#111111] border border-[#2a2a2a] rounded-lg px-3 py-2.5 text-sm text-foreground focus:outline-none focus:border-[#efefef] transition-colors"
              >
                <option value="baixa">Baixa</option>
                <option value="media">Média</option>
                <option value="alta">Alta</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Prazo e horário <span className="text-muted-foreground/60">(vazio = tarefa fixa; horário é opcional)</span></label>
              <div className="flex gap-2">
                <input
                  type="date"
                  name="due_date"
                  value={form.due_date}
                  onChange={e => set('due_date', e.target.value)}
                  className="w-full min-w-0 bg-[#111111] border border-[#2a2a2a] rounded-lg px-3 py-2.5 text-sm text-foreground focus:outline-none focus:border-[#efefef] transition-colors"
                />
                <input
                  type="time"
                  value={form.due_time}
                  onChange={e => set('due_time', e.target.value)}
                  disabled={!form.due_date}
                  title={form.due_date ? 'Horário (opcional)' : 'Escolha o prazo primeiro'}
                  className="w-[92px] shrink-0 bg-[#111111] border border-[#2a2a2a] rounded-lg px-2 py-2.5 text-sm text-foreground focus:outline-none focus:border-[#efefef] transition-colors disabled:opacity-40"
                />
              </div>
            </div>
          </div>
          {error && (
            <div className="flex items-center gap-2 text-xs text-[#ef4444]">
              <AlertCircle size={12} /> {error}
            </div>
          )}
          <div className="flex gap-3 pt-1">
            <button type="button" onClick={onClose} className="flex-1 border border-[#2a2a2a] text-sm py-2.5 rounded-lg hover:bg-[#222222] transition-colors">
              Cancelar
            </button>
            <button type="submit" disabled={saving} className="flex-1 bg-[#efefef] hover:bg-[#d9d9d9] text-[#111111] text-sm py-2.5 rounded-lg transition-colors disabled:opacity-60">
              {saving ? 'Criando...' : 'Criar tarefa'}
            </button>
          </div>
        </form>
      </div>
    </div>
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
  })

  function set(field: string, value: string) {
    setForm(f => ({ ...f, [field]: value }))
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const title = form.title.trim()
    if (!title) { setError('Informe o título'); return }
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
        due_date: form.due_date || null,
        due_time: form.due_date && form.due_time ? form.due_time : null,
        status: form.status,
      }),
    })
    if (!res.ok) { const j = await res.json().catch(() => ({})); setError(j.error?.includes('migration') ? j.error : 'Erro ao salvar'); setSaving(false); return }
    onSaved()
  }

  const inputCls = 'w-full bg-[#111111] border border-[#2a2a2a] rounded-lg px-3 py-2.5 text-sm text-foreground focus:outline-none focus:border-[#efefef] transition-colors'

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="bg-[#1a1a1a] border border-[#2a2a2a] rounded-xl w-full max-w-md p-6 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-base font-semibold">Editar tarefa</h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground transition-colors"><X size={16} /></button>
        </div>
        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="block text-xs text-muted-foreground mb-1">Título *</label>
            <input type="text" value={form.title} onChange={e => set('title', e.target.value)} className={inputCls} />
          </div>
          <div>
            <label className="block text-xs text-muted-foreground mb-1">Descrição</label>
            <textarea value={form.description} onChange={e => set('description', e.target.value)} rows={2}
              placeholder="Detalhes opcionais..." className={`${inputCls} resize-none`} />
          </div>
          <div>
            <label className="block text-xs text-muted-foreground mb-1">Cliente</label>
            <select value={form.client_id} onChange={e => set('client_id', e.target.value)} className={inputCls}>
              <option value="">— Nenhum cliente —</option>
              <option value="todos">🌐 Todos os clientes</option>
              {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              {leads.length > 0 && (
                <optgroup label="Leads">
                  {leads.map(l => <option key={l.id} value={leadOptionValue(l.id)}>(Lead) {l.company_name}</option>)}
                </optgroup>
              )}
            </select>
          </div>
          <div>
            <label className="block text-xs text-muted-foreground mb-1">Responsáveis</label>
            <AssigneeMultiSelect members={members} value={assigneeIds} onChange={setAssigneeIds} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Prioridade</label>
              <select value={form.priority} onChange={e => set('priority', e.target.value)} className={inputCls}>
                <option value="baixa">Baixa</option>
                <option value="media">Média</option>
                <option value="alta">Alta</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Prazo e horário <span className="text-muted-foreground/60">(horário é opcional)</span></label>
              <div className="flex gap-2">
                <input type="date" value={form.due_date} onChange={e => set('due_date', e.target.value)} className={`${inputCls} min-w-0`} />
                <input type="time" value={form.due_time} onChange={e => set('due_time', e.target.value)} disabled={!form.due_date} title={form.due_date ? 'Horário (opcional)' : 'Escolha o prazo primeiro'} className={`${inputCls} !w-[92px] shrink-0 !px-2 disabled:opacity-40`} />
              </div>
            </div>
          </div>
          <div>
            <label className="block text-xs text-muted-foreground mb-1">Status</label>
            <select value={form.status} onChange={e => set('status', e.target.value)} className={inputCls}>
              <option value="pendente">Pendente</option>
              <option value="em_andamento">Em andamento</option>
              <option value="concluido">Concluído</option>
            </select>
          </div>
          {error && <p className="text-xs text-[#ef4444] flex items-center gap-1"><AlertCircle size={12} />{error}</p>}
          <div className="flex gap-3 pt-1">
            <button type="button" onClick={onClose} className="flex-1 border border-[#2a2a2a] text-sm py-2.5 rounded-lg hover:bg-[#222222] transition-colors">
              Cancelar
            </button>
            <button type="submit" disabled={saving} className="flex-1 bg-[#efefef] hover:bg-[#d9d9d9] text-[#111111] text-sm py-2.5 rounded-lg transition-colors disabled:opacity-60">
              {saving ? 'Salvando...' : 'Salvar'}
            </button>
          </div>
        </form>
      </div>
    </div>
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

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-[#1a1a1a] border border-[#2a2a2a] rounded-xl w-full max-w-md p-6">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-base font-semibold">Importar tarefas</h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground transition-colors">
            <X size={16} />
          </button>
        </div>

        {status === 'idle' && (
          <div className="space-y-4">
            <div className="bg-[#111111] border border-[#2a2a2a] rounded-lg p-4 text-xs text-muted-foreground space-y-1.5">
              <p className="text-foreground font-medium text-sm mb-2">Como funciona</p>
              <p>1. Baixe o modelo e preencha com suas tarefas</p>
              <p>2. Colunas: <span className="text-[#efefef]">Tarefa, Responsavel, Prazo, Prioridade, Cliente</span></p>
              <p>3. Prazo no formato <span className="text-[#efefef]">DD/MM/AAAA</span> ou <span className="text-[#efefef]">AAAA-MM-DD</span></p>
              <p>4. Prioridade: <span className="text-[#efefef]">alta, media ou baixa</span></p>
            </div>

            <button
              onClick={downloadTemplate}
              className="w-full flex items-center justify-center gap-2 border border-[#efefef]/40 text-[#efefef] hover:bg-[#efefef]/10 rounded-lg py-2.5 text-sm transition-colors"
            >
              <Download size={14} />
              Baixar modelo CSV
            </button>

            <button
              onClick={() => fileRef.current?.click()}
              className="w-full flex flex-col items-center justify-center gap-3 border-2 border-dashed border-[#2a2a2a] hover:border-[#efefef]/50 rounded-xl py-8 text-muted-foreground hover:text-foreground transition-colors group"
            >
              <FileSpreadsheet size={28} strokeWidth={1.5} className="group-hover:text-[#efefef] transition-colors" />
              <div className="text-center">
                <p className="text-sm font-medium">Clique para selecionar o arquivo</p>
                <p className="text-xs mt-0.5">CSV ou Excel (.xlsx, .xls)</p>
              </div>
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,.xlsx,.xls"
              className="hidden"
              onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f) }}
            />
          </div>
        )}

        {status === 'loading' && (
          <div className="flex flex-col items-center justify-center py-12 gap-4">
            <div className="w-8 h-8 border-2 border-[#efefef] border-t-transparent rounded-full animate-spin" />
            <p className="text-sm text-muted-foreground">Importando tarefas...</p>
          </div>
        )}

        {status === 'done' && result && (
          <div className="space-y-4">
            <div className="flex flex-col items-center py-6 gap-3">
              <div className="w-12 h-12 rounded-full bg-[#22c55e]/15 flex items-center justify-center">
                <Check size={24} className="text-[#22c55e]" />
              </div>
              <div className="text-center">
                <p className="text-base font-semibold">{result.created} {result.created === 1 ? 'tarefa criada' : 'tarefas criadas'}</p>
                {result.skipped > 0 && (
                  <p className="text-xs text-muted-foreground mt-1">{result.skipped} linha{result.skipped > 1 ? 's' : ''} ignorada{result.skipped > 1 ? 's' : ''} (sem título)</p>
                )}
              </div>
            </div>
            <button
              onClick={onImported}
              className="w-full bg-[#efefef] hover:bg-[#d9d9d9] text-[#111111] text-sm py-2.5 rounded-lg transition-colors"
            >
              Ver tarefas
            </button>
          </div>
        )}

        {status === 'error' && (
          <div className="space-y-4">
            <div className="flex flex-col items-center py-6 gap-3">
              <div className="w-12 h-12 rounded-full bg-[#ef4444]/15 flex items-center justify-center">
                <AlertCircle size={24} className="text-[#ef4444]" />
              </div>
              <div className="text-center">
                <p className="text-base font-semibold">Erro ao importar</p>
                <p className="text-xs text-muted-foreground mt-1">{errorMsg}</p>
              </div>
            </div>
            <div className="flex gap-3">
              <button onClick={onClose} className="flex-1 border border-[#2a2a2a] text-sm py-2.5 rounded-lg hover:bg-[#222222] transition-colors">
                Fechar
              </button>
              <button onClick={() => setStatus('idle')} className="flex-1 bg-[#efefef] hover:bg-[#d9d9d9] text-[#111111] text-sm py-2.5 rounded-lg transition-colors">
                Tentar de novo
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default function TarefasPage() {
  return <TarefasView workspace="owl" />
}
