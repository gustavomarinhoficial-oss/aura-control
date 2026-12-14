import { createServiceClient } from '@/lib/supabase/server'
import { sendPushToMembers } from '@/lib/push/send'
import { describeRecurrence, runsOn, type Recurrence } from '@/lib/tasks/recurrence'

type DB = ReturnType<typeof createServiceClient>

// Roda a cada minuto (mesmo agendador dos lembretes). No dia e horário da regra, cria a tarefa
// uma única vez (last_run_date é reservado antes) e avisa os responsáveis no celular.
export async function runRecurringTasks(date: string, nowMin: number) {
  const db = createServiceClient()
  const { data, error } = await db.from('task_recurrences').select('*, clients(name)').eq('active', true)
  if (error) return [] // sem a tabela ainda (migration 072): não faz nada
  const hhmm = `${String(Math.floor(nowMin / 60)).padStart(2, '0')}:${String(nowMin % 60).padStart(2, '0')}`
  const out: { recorrencia: string; tarefa?: string; enviados?: number; erro?: string }[] = []

  for (const r of (data ?? []) as Recurrence[]) {
    if (!runsOn(r, date) || r.run_time.slice(0, 5) > hhmm) continue
    if (r.last_run_date && r.last_run_date >= date) continue
    // reserva o dia: se outro disparo já pegou, não cria de novo
    const { data: claimed } = await db.from('task_recurrences').update({ last_run_date: date })
      .eq('id', r.id).or(`last_run_date.is.null,last_run_date.lt.${date}`).select('id')
    if (!claimed?.length) continue
    try {
      const taskId = await createFromRecurrence(db, r, date)
      const who = r.clients?.name ? ` · ${r.clients.name}` : ''
      const push = await sendPushToMembers(r.assignee_ids ?? [], {
        title: `Nova tarefa: ${r.title}`,
        body: `${describeRecurrence(r)}${who}. Prazo: hoje.`,
        url: `/tarefas?task=${taskId}`,
        tag: `recurrence-${r.id}-${date}`,
      }).catch(() => ({ sent: 0 }))
      out.push({ recorrencia: r.title, tarefa: taskId, enviados: push.sent })
    } catch (e) {
      out.push({ recorrencia: r.title, erro: (e as Error).message })
    }
  }
  return out
}

export async function createFromRecurrence(db: DB, r: Recurrence, date: string): Promise<string> {
  const { data: task, error } = await db.from('tasks').insert({
    title: r.title,
    description: r.description,
    client_id: r.client_id,
    lead_id: r.lead_id,
    is_global: r.is_global,
    priority: r.priority || 'media',
    status: 'pendente',
    due_date: date,
    workspace: r.workspace || 'owl',
    recurrence_id: r.id,
  }).select('id').single()
  if (error) throw new Error(error.message)
  if (r.assignee_ids?.length) await db.from('task_assignees').insert(r.assignee_ids.map(member_id => ({ task_id: task.id, member_id })))
  if (r.checklist?.length) await db.from('task_items').insert(r.checklist.map((title, position) => ({ task_id: task.id, title, position })))
  return task.id as string
}

// Itens do checklist de um modelo (para copiar)
export async function templateChecklist(db: DB, templateId: string): Promise<string[]> {
  const { data } = await db.from('task_items').select('title, position').eq('task_id', templateId).order('position')
  return (data ?? []).map(i => i.title as string)
}
