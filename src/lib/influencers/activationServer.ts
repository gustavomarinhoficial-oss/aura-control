import { createServiceClient } from '@/lib/supabase/server'
import { sendPushToMembers } from '@/lib/push/send'
import { firstName } from './contacts'
import { stageOf, stageDueFrom } from './activations'

type DB = ReturnType<typeof createServiceClient>

export const ACTIVATION_SELECT = '*, clients(id, name)'

async function memberIdByName(db: DB, name: string | null) {
  if (!name) return null
  const { data } = await db.from('members').select('id, name')
  return (data ?? []).find(m => firstName(m.name as string) === firstName(name))?.id as string | undefined ?? null
}

// Leva a ativação para uma etapa: atualiza, fecha a tarefa da etapa anterior, cria a tarefa do novo responsável e avisa no celular.
export async function moveToStage(db: DB, activationId: string, toStage: number, opts: { owner?: string | null; by?: string | null; note?: string | null; fromStage?: number | null }) {
  const st = stageOf(toStage)
  const owner = opts.owner?.trim() || st.owner
  const due = stageDueFrom(toStage)
  const { data: act, error } = await db.from('influencer_activations')
    .update({ stage: toStage, stage_owner: owner, stage_since: new Date().toISOString(), stage_due: due, updated_at: new Date().toISOString() })
    .eq('id', activationId).select(ACTIVATION_SELECT).single()
  if (error || !act) return { error: error?.message ?? 'Ativação não encontrada.' }

  // tarefa da etapa anterior: concluída (a etapa andou)
  const { data: lastEv } = await db.from('influencer_activation_events').select('task_id').eq('activation_id', activationId).order('created_at', { ascending: false }).limit(1).maybeSingle()
  if (lastEv?.task_id) {
    await db.from('tasks').update({ status: 'concluido', completed_at: new Date().toISOString() }).eq('id', lastEv.task_id).neq('status', 'concluido')
  }

  const clientName = (act.clients as { name?: string } | null)?.name ?? 'sem cliente'
  const memberId = await memberIdByName(db, owner)
  let taskId: string | null = null
  if (act.client_id) {
    const { data: task } = await db.from('tasks').insert({
      title: `Influenciador · ${clientName}: etapa ${toStage} - ${st.label}`,
      description: `${st.todo.join('\n')}\n\nAbrir a ativação: /influenciadores?ativacao=${activationId}`,
      client_id: act.client_id,
      status: 'pendente',
      priority: 'media',
      due_date: due,
      workspace: 'owl',
    }).select('id').single()
    taskId = task?.id ?? null
    if (taskId && memberId) await db.from('task_assignees').insert({ task_id: taskId, member_id: memberId })
  }

  await db.from('influencer_activation_events').insert({
    activation_id: activationId, from_stage: opts.fromStage ?? null, to_stage: toStage, owner, task_id: taskId, note: opts.note ?? null, created_by: opts.by ?? null,
  })

  if (memberId) {
    const back = opts.fromStage && opts.fromStage > toStage
    await sendPushToMembers([memberId], {
      title: `${back ? 'Voltou para você' : 'Com você agora'}: ${clientName}`,
      body: `Ativação com influenciador · etapa ${toStage}: ${st.label}${opts.note ? ` — ${opts.note}` : ''}`,
      url: `/influenciadores?ativacao=${activationId}`,
      tag: `activation-${activationId}-${toStage}`,
    }).catch(() => null)
  }
  return { data: act }
}
