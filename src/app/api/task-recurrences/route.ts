import { NextResponse } from 'next/server'
import { createServiceClient, requireUser } from '@/lib/supabase/server'
import { getRole, ROLE_NAME } from '@/lib/roles'
import { initialLastRun, isRecurrenceMigrationError, parseSchedule, RECURRENCE_MIGRATION_ERROR } from '@/lib/tasks/recurrence'
import { templateChecklist } from '@/lib/tasks/recurrenceRunner'

const brNow = () => ({
  today: new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }),
  hhmm: new Date().toLocaleTimeString('en-GB', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' }),
})

export async function GET(request: Request) {
  const workspace = new URL(request.url).searchParams.get('workspace') === 'fdmc' ? 'fdmc' : 'owl'
  const { data, error } = await createServiceClient().from('task_recurrences')
    .select('*, clients(name), leads(company_name)').eq('workspace', workspace).order('created_at', { ascending: false })
  if (error) return NextResponse.json({ error: isRecurrenceMigrationError(error.message) ? RECURRENCE_MIGRATION_ERROR : error.message }, { status: 500 })
  return NextResponse.json(data ?? [])
}

export async function POST(request: Request) {
  const db = createServiceClient()
  const body = await request.json()
  const title = String(body.title ?? '').trim()
  if (!title) return NextResponse.json({ error: 'Informe o título.' }, { status: 400 })
  const workspace = body.workspace === 'fdmc' ? 'fdmc' : 'owl'
  if (workspace === 'owl' && !body.client_id && !body.lead_id && !body.is_global) {
    return NextResponse.json({ error: 'Escolha o cliente. Para tarefa interna, use "OWL Creative Club".' }, { status: 400 })
  }
  const sched = parseSchedule(body)
  if (typeof sched === 'string') return NextResponse.json({ error: sched }, { status: 400 })

  let checklist: string[] = Array.isArray(body.checklist) ? body.checklist.filter((t: unknown): t is string => typeof t === 'string' && !!t.trim()).map((t: string) => t.trim()) : []
  if (body.template_id && !checklist.length) checklist = await templateChecklist(db, body.template_id)

  const user = await requireUser().catch(() => null)
  const { today, hhmm } = brNow()
  const { data, error } = await db.from('task_recurrences').insert({
    title,
    description: body.description || null,
    client_id: body.client_id || null,
    lead_id: body.lead_id || null,
    is_global: !!body.is_global,
    priority: body.priority || 'media',
    assignee_ids: Array.isArray(body.assignee_ids) ? body.assignee_ids.filter(Boolean) : [],
    checklist,
    ...sched,
    last_run_date: initialLastRun(sched, today, hhmm),
    workspace,
    created_by: user ? ROLE_NAME[getRole(user.user_metadata, user.app_metadata)] || user.email?.split('@')[0] || null : null,
  }).select('*, clients(name), leads(company_name)').single()
  if (error) return NextResponse.json({ error: isRecurrenceMigrationError(error.message) ? RECURRENCE_MIGRATION_ERROR : error.message }, { status: 500 })
  return NextResponse.json(data, { status: 201 })
}
