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

const ACTIVATION_FIELDS = ['client_id', 'objective', 'package', 'budget', 'budget_open', 'period_start', 'period_end', 'segment', 'region', 'client_contact', 'notes', 'status', 'stage_due']

// Nova ativação (tela e conector): já começa na etapa 1, com o responsável avisado e a tarefa criada
export async function createActivation(db: DB, body: Record<string, unknown>, by: string | null) {
  if (!body.client_id) return { error: 'Escolha o cliente da ativação.' }
  const { data, error } = await db.from('influencer_activations').insert({
    client_id: body.client_id,
    objective: body.objective || null,
    package: body.package || null,
    budget: body.budget ? Number(body.budget) : null,
    budget_open: !!body.budget_open,
    period_start: body.period_start || null,
    period_end: body.period_end || null,
    segment: body.segment || null,
    region: body.region || null,
    client_contact: body.client_contact || null,
    notes: body.notes || null,
    stage: 1,
    created_by: by,
  }).select('id').single()
  if (error) return { error: error.message }
  return moveToStage(db, data.id, 1, { owner: (body.stage_owner as string) || null, by })
}

// Editar a ativação e/ou mudar de etapa ou de responsável (tarefa nova + aviso para quem assume)
export async function updateActivation(db: DB, id: string, body: Record<string, unknown>, by: string | null) {
  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() }
  for (const k of ACTIVATION_FIELDS) {
    if (!(k in body)) continue
    const v = body[k] === '' ? null : body[k]
    updates[k] = k === 'budget' && v !== null ? Number(v) : v
  }
  const { data: cur, error: curErr } = await db.from('influencer_activations').select('stage, stage_owner').eq('id', id).maybeSingle()
  if (curErr) return { error: curErr.message }
  if (!cur) return { error: 'Ativação não encontrada.', notFound: true }

  const toStage = typeof body.stage === 'number' ? body.stage : cur.stage
  if (toStage < 1 || toStage > 7 || !Number.isInteger(toStage)) return { error: 'Etapa inválida.', badRequest: true }

  if (Object.keys(updates).length > 1) {
    const { error } = await db.from('influencer_activations').update(updates).eq('id', id)
    if (error) return { error: error.message }
  }

  const ownerChanged = typeof body.stage_owner === 'string' && body.stage_owner && body.stage_owner !== cur.stage_owner
  if (toStage !== cur.stage || ownerChanged) {
    const moved = await moveToStage(db, id, toStage, {
      owner: ownerChanged ? (body.stage_owner as string) : (toStage === cur.stage ? cur.stage_owner : (body.stage_owner as string | undefined)),
      by, note: (body.note as string) || null, fromStage: cur.stage,
    })
    if (moved.error) return { error: moved.error }
  }

  const { data, error } = await db.from('influencer_activations').select(ACTIVATION_SELECT).eq('id', id).single()
  if (error) return { error: error.message }
  return { data }
}
