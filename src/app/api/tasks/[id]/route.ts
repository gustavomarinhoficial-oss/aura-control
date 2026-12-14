import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { flattenAssignees, TASK_SELECT, TASK_SELECT_BASE, TASK_SELECT_DUE } from '@/lib/utils/tasks'
import { TASK_FILES_BUCKET } from '@/lib/tasks/comments'
import { whoIsLogged } from '@/lib/tasks/who'
import { DUE_MIGRATION_ERROR, fridayOf, isDueMigrationError, logDueChange, todayBR } from '@/lib/tasks/due'

const STATUSES = ['pendente', 'em_andamento', 'aguardando_cliente', 'concluido']
const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = createServiceClient()
  const body = await request.json()

  const { data: cur } = await supabase.from('tasks').select('*').eq('id', id).maybeSingle()
  if (!cur) return NextResponse.json({ error: 'Tarefa não encontrada' }, { status: 404 })

  const update: Record<string, unknown> = {}
  if (body.title !== undefined) update.title = body.title
  if (body.description !== undefined) update.description = body.description
  if (body.status !== undefined) {
    if (!STATUSES.includes(body.status)) return NextResponse.json({ error: 'Status inválido' }, { status: 400 })
    update.status = body.status
    // Guarda quando foi concluída (os relatórios contam o que foi feito na semana).
    update.completed_at = body.status === 'concluido' ? new Date().toISOString() : null
    if (body.status === 'aguardando_cliente') {
      // Aguardando cliente pede a data de retorno (quando cobrar o cliente de novo)
      const follow = isDate(body.follow_up_date) ? body.follow_up_date : cur.follow_up_date
      if (!follow) return NextResponse.json({ error: 'Informe a data de retorno (quando cobrar o cliente).' }, { status: 400 })
      update.follow_up_date = follow
    } else if (cur.status === 'aguardando_cliente') {
      update.follow_up_date = null
    }
  }
  if (body.follow_up_date !== undefined && update.follow_up_date === undefined) update.follow_up_date = isDate(body.follow_up_date) ? body.follow_up_date : null
  if (body.priority !== undefined) update.priority = body.priority
  if (body.due_kind !== undefined) {
    update.due_kind = body.due_kind === 'ate_sexta' ? 'ate_sexta' : 'fixa'
    // "Até sexta" sem data informada: vai para a sexta desta semana
    if (update.due_kind === 'ate_sexta' && !body.due_date) update.due_date = fridayOf(todayBR())
  }
  if (body.due_date !== undefined && update.due_date === undefined) update.due_date = body.due_date || null
  // horário só vale com prazo; sem prazo ele some. Só mexe na coluna quando a tela mandou o horário.
  if (body.due_time !== undefined) update.due_time = (body.due_date ?? true) && body.due_time ? body.due_time : null
  if (body.client_id !== undefined) update.client_id = body.client_id || null
  if (body.lead_id !== undefined) update.lead_id = body.lead_id || null
  if (body.is_global !== undefined) update.is_global = body.is_global
  if (body.is_template !== undefined) update.is_template = !!body.is_template

  if (Object.keys(update).length > 0) {
    const { error } = await supabase.from('tasks').update(update).eq('id', id)
    if (error) {
      const msg = /due_time/.test(error.message) ? 'Falta rodar o SQL do horário das tarefas (migration 065) no Supabase.'
        : isDueMigrationError(error.message) ? DUE_MIGRATION_ERROR : error.message
      return NextResponse.json({ error: msg }, { status: 500 })
    }
  }

  // Histórico do prazo: data antiga, nova, quem mudou, quando e o motivo (opcional)
  if ('due_date' in update && (update.due_date ?? null) !== (cur.due_date ?? null)) {
    await logDueChange(supabase, id, cur.due_date ?? null, (update.due_date as string | null) ?? null, await whoIsLogged(), body.due_change_reason).catch(() => {})
  }

  if (body.assignee_ids !== undefined) {
    const assigneeIds: string[] = Array.isArray(body.assignee_ids) ? body.assignee_ids.filter(Boolean) : []
    const { error: delErr } = await supabase.from('task_assignees').delete().eq('task_id', id)
    if (delErr) return NextResponse.json({ error: delErr.message }, { status: 500 })
    if (assigneeIds.length > 0) {
      const { error: insErr } = await supabase
        .from('task_assignees')
        .insert(assigneeIds.map(member_id => ({ task_id: id, member_id })))
      if (insErr) return NextResponse.json({ error: insErr.message }, { status: 500 })
    }
  }

  let res = await supabase.from('tasks').select(TASK_SELECT).eq('id', id).single()
  if (res.error?.message?.includes('task_comments')) res = await supabase.from('tasks').select(TASK_SELECT_DUE).eq('id', id).single()
  if (res.error?.message?.includes('task_due_changes')) res = await supabase.from('tasks').select(TASK_SELECT_BASE).eq('id', id).single()
  if (res.error) {
    if (res.error.message?.includes('task_assignees')) {
      const { data: d2, error: e2 } = await supabase.from('tasks').select('*, clients(id, name), leads(id, company_name)').eq('id', id).single()
      if (e2) return NextResponse.json({ error: e2.message }, { status: 500 })
      return NextResponse.json({ ...d2, assignees: [] })
    }
    return NextResponse.json({ error: res.error.message }, { status: 500 })
  }
  return NextResponse.json(flattenAssignees(res.data))
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = createServiceClient()
  const { error } = await supabase.from('tasks').delete().eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  // anexos dos comentários da tarefa
  const { data: files } = await supabase.storage.from(TASK_FILES_BUCKET).list(id, { limit: 1000 })
  if (files?.length) await supabase.storage.from(TASK_FILES_BUCKET).remove(files.map(f => `${id}/${f.name}`))
  return NextResponse.json({ ok: true })
}
