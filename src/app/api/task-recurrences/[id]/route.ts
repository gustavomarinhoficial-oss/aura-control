import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { initialLastRun, parseSchedule } from '@/lib/tasks/recurrence'

const brNow = () => ({
  today: new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }),
  hhmm: new Date().toLocaleTimeString('en-GB', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' }),
})

// Pausar/retomar, mudar dias/horário, título, responsáveis...
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const db = createServiceClient()
  const body = await request.json()
  const { data: cur } = await db.from('task_recurrences').select('*').eq('id', id).maybeSingle()
  if (!cur) return NextResponse.json({ error: 'Recorrência não encontrada' }, { status: 404 })

  const update: Record<string, unknown> = {}
  for (const k of ['title', 'description', 'priority'] as const) if (body[k] !== undefined) update[k] = body[k] || (k === 'description' ? null : cur[k])
  if (body.client_id !== undefined) update.client_id = body.client_id || null
  if (body.lead_id !== undefined) update.lead_id = body.lead_id || null
  if (body.is_global !== undefined) update.is_global = !!body.is_global
  if (Array.isArray(body.assignee_ids)) update.assignee_ids = body.assignee_ids.filter(Boolean)
  if (Array.isArray(body.checklist)) update.checklist = body.checklist.filter((t: unknown) => typeof t === 'string' && t.trim())
  const { today, hhmm } = brNow()
  if (['frequency', 'weekdays', 'month_day', 'run_time'].some(k => body[k] !== undefined)) {
    const sched = parseSchedule({ ...cur, ...body })
    if (typeof sched === 'string') return NextResponse.json({ error: sched }, { status: 400 })
    Object.assign(update, sched)
    // nova agenda: não cria de novo hoje se já criou; se o horário de hoje já passou, começa na próxima
    if (cur.last_run_date !== today) update.last_run_date = initialLastRun(sched, today, hhmm)
  }
  if (body.active !== undefined) {
    update.active = !!body.active
    // retomando: não cria atrasado o que passou enquanto estava pausada
    if (body.active && !cur.active && cur.last_run_date !== today) update.last_run_date = initialLastRun({ ...cur, ...update } as never, today, hhmm)
  }
  const { data, error } = await db.from('task_recurrences').update(update).eq('id', id).select('*, clients(name), leads(company_name)').single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}

// Apagar a regra não apaga as tarefas que ela já criou
export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { error } = await createServiceClient().from('task_recurrences').delete().eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
