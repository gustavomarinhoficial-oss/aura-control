import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { flattenAssignees, TASK_SELECT, TASK_SELECT_BASE, TASK_SELECT_DUE } from '@/lib/utils/tasks'
import { DUE_MIGRATION_ERROR, fridayOf, isDueMigrationError, todayBR } from '@/lib/tasks/due'
import { templateChecklist } from '@/lib/tasks/recurrenceRunner'

export async function GET(request: Request) {
  const supabase = createServiceClient()
  const { searchParams } = new URL(request.url)
  const clientId = searchParams.get('client_id')
  const workspace = searchParams.get('workspace') === 'fdmc' ? 'fdmc' : 'owl'

  // modelos ficam fora da lista (?templates=1 traz só os modelos)
  const onlyTemplates = searchParams.get('templates') === '1'
  let templateFilter = true
  const run = (cols: string) => {
    let query = supabase
      .from('tasks')
      .select(cols)
      .eq('workspace', workspace)
      .order('due_date', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: false })
    if (clientId) query = query.eq('client_id', clientId)
    if (templateFilter) query = query.eq('is_template', onlyTemplates)
    return query
  }

  // histórico de prazo (migration 070); sem a tabela ainda, segue sem ele
  let res = await run(TASK_SELECT)
  if (res.error?.message?.includes('task_comments')) res = await run(TASK_SELECT_DUE)
  if (res.error?.message?.includes('task_due_changes')) res = await run(TASK_SELECT_BASE)
  // sem a coluna de modelo ainda (migration 072): lista tudo, e não há modelos
  if (res.error?.message?.includes('is_template')) {
    if (onlyTemplates) return NextResponse.json([])
    templateFilter = false
    res = await run(TASK_SELECT_DUE)
    if (res.error?.message?.includes('task_due_changes')) res = await run(TASK_SELECT_BASE)
  }
  const { data, error } = res
  if (error) {
    // Se task_assignees ainda não existe (migration pendente), tenta sem o join
    if (error.message?.includes('task_assignees')) {
      let q2 = supabase
        .from('tasks')
        .select('*, clients(id, name), leads(id, company_name)')
        .eq('workspace', workspace)
        .order('due_date', { ascending: true, nullsFirst: false })
        .order('created_at', { ascending: false })
      if (clientId) q2 = q2.eq('client_id', clientId)
      const { data: d2, error: e2 } = await q2
      if (e2) return NextResponse.json({ error: e2.message }, { status: 500 })
      return NextResponse.json((d2 ?? []).map(t => ({ ...t, assignees: [] })))
    }
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
  return NextResponse.json((data ?? []).map(flattenAssignees))
}

export async function POST(request: Request) {
  const supabase = createServiceClient()
  const body = await request.json()

  // Na OWL toda tarefa nova tem cliente (tarefa interna = cliente "OWL Creative Club").
  // "Todos os clientes" e "várias empresas" (checklist) também valem.
  const hasChecklist = Array.isArray(body.checklist) && body.checklist.some((t: unknown) => typeof t === 'string' && t.trim())
  if (body.workspace !== 'fdmc' && !body.is_template && !body.client_id && !body.lead_id && !body.is_global && !hasChecklist && !body.template_id) {
    return NextResponse.json({ error: 'Escolha o cliente. Para tarefa interna, use "OWL Creative Club".' }, { status: 400 })
  }

  const insert: Record<string, unknown> = {
    title: body.title,
    description: body.description || null,
    client_id: body.client_id || null,
    lead_id: body.lead_id || null,
    is_global: body.is_global ?? false,
    status: body.status || 'pendente',
    priority: body.priority || 'media',
    due_date: body.due_kind === 'ate_sexta' && !body.due_date ? fridayOf(todayBR()) : (body.due_date || null),
    ...(body.due_date && body.due_time && { due_time: body.due_time }),
    ...(body.due_kind === 'ate_sexta' && { due_kind: 'ate_sexta' }),
    ...(body.status === 'aguardando_cliente' && body.follow_up_date && { follow_up_date: body.follow_up_date }),
    workspace: body.workspace === 'fdmc' ? 'fdmc' : 'owl',
    ...(body.is_template && { is_template: true }),
  }

  const { data: task, error } = await supabase.from('tasks').insert(insert).select('*, clients(id, name), leads(id, company_name)').single()
  if (error) return NextResponse.json({ error: /due_time/.test(error.message) ? 'Falta rodar o SQL do horário das tarefas (migration 065) no Supabase.' : isDueMigrationError(error.message) ? DUE_MIGRATION_ERROR : error.message }, { status: 500 })

  const assigneeIds: string[] = Array.isArray(body.assignee_ids) ? body.assignee_ids.filter(Boolean) : []
  if (assigneeIds.length > 0) {
    const { error: aErr } = await supabase
      .from('task_assignees')
      .insert(assigneeIds.map(member_id => ({ task_id: task.id, member_id })))
    if (aErr) return NextResponse.json({ error: aErr.message }, { status: 500 })
  }

  // Tarefa para várias empresas: um item de checklist por empresa, pra dar check em cada uma
  const checklist: string[] = Array.isArray(body.checklist) ? body.checklist.filter((t: unknown): t is string => typeof t === 'string' && !!t.trim()) : []
  // criada a partir de um modelo: copia o checklist do modelo
  if (body.template_id) checklist.push(...await templateChecklist(supabase, body.template_id))
  if (checklist.length > 0) {
    const { error: cErr } = await supabase
      .from('task_items')
      .insert(checklist.map((title, position) => ({ task_id: task.id, title: title.trim(), position })))
    if (cErr) return NextResponse.json({ error: cErr.message }, { status: 500 })
  }

  const { data: full } = await supabase.from('tasks').select(TASK_SELECT_BASE).eq('id', task.id).single()
  return NextResponse.json(full ? flattenAssignees(full) : { ...task, assignees: [] }, { status: 201 })
}
