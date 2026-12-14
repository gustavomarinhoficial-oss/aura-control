import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { flattenAssignees } from '@/lib/utils/tasks'

const SELECT_WITH_ASSIGNEES = '*, clients(id, name), leads(id, company_name), task_assignees(members(*)), task_items(completed)'

export async function GET(request: Request) {
  const supabase = createServiceClient()
  const { searchParams } = new URL(request.url)
  const clientId = searchParams.get('client_id')
  const workspace = searchParams.get('workspace') === 'fdmc' ? 'fdmc' : 'owl'

  let query = supabase
    .from('tasks')
    .select(SELECT_WITH_ASSIGNEES)
    .eq('workspace', workspace)
    .order('due_date', { ascending: true, nullsFirst: false })
    .order('created_at', { ascending: false })

  if (clientId) query = query.eq('client_id', clientId)

  const { data, error } = await query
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
  if (body.workspace !== 'fdmc' && !body.client_id && !body.lead_id && !body.is_global && !hasChecklist) {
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
    due_date: body.due_date || null,
    ...(body.due_date && body.due_time && { due_time: body.due_time }),
    workspace: body.workspace === 'fdmc' ? 'fdmc' : 'owl',
  }

  const { data: task, error } = await supabase.from('tasks').insert(insert).select('*, clients(id, name), leads(id, company_name)').single()
  if (error) return NextResponse.json({ error: /due_time/.test(error.message) ? 'Falta rodar o SQL do horário das tarefas (migration 065) no Supabase.' : error.message }, { status: 500 })

  const assigneeIds: string[] = Array.isArray(body.assignee_ids) ? body.assignee_ids.filter(Boolean) : []
  if (assigneeIds.length > 0) {
    const { error: aErr } = await supabase
      .from('task_assignees')
      .insert(assigneeIds.map(member_id => ({ task_id: task.id, member_id })))
    if (aErr) return NextResponse.json({ error: aErr.message }, { status: 500 })
  }

  // Tarefa para várias empresas: um item de checklist por empresa, pra dar check em cada uma
  const checklist: string[] = Array.isArray(body.checklist) ? body.checklist.filter((t: unknown): t is string => typeof t === 'string' && !!t.trim()) : []
  if (checklist.length > 0) {
    const { error: cErr } = await supabase
      .from('task_items')
      .insert(checklist.map((title, position) => ({ task_id: task.id, title: title.trim(), position })))
    if (cErr) return NextResponse.json({ error: cErr.message }, { status: 500 })
  }

  const { data: full } = await supabase.from('tasks').select(SELECT_WITH_ASSIGNEES).eq('id', task.id).single()
  return NextResponse.json(full ? flattenAssignees(full) : { ...task, assignees: [] }, { status: 201 })
}
