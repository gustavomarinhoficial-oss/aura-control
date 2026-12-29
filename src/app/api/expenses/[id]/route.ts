import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { setHold, actualFromBody, migrationAware } from '@/lib/finance/holdServer'

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = createServiceClient()
  const body = await request.json()

  if (body.action === 'pay') {
    const { data, error } = await supabase
      .from('expenses').update({ paid_at: new Date().toISOString() }).eq('id', id).select().single()
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json(data)
  }
  if (body.action === 'unpay') {
    const { data, error } = await supabase
      .from('expenses').update({ paid_at: null }).eq('id', id).select().single()
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json(data)
  }

  // Em espera / anulado / reativar (com motivo)
  if (body.action === 'hold') {
    const r = await setHold('expenses', id, body.status, body.reason)
    return r.ok ? NextResponse.json(r.data) : NextResponse.json({ error: r.error }, { status: r.status })
  }

  // Encerra a recorrência a partir de um mês: remove as parcelas futuras ainda
  // não pagas do grupo e trava a geração automática de novas a partir dali.
  if (body.action === 'stop_recurrence') {
    const fromDate = body.from_date as string
    if (!fromDate) return NextResponse.json({ error: 'from_date obrigatório' }, { status: 400 })

    const { data: current, error: findError } = await supabase.from('expenses').select('recurrence_group').eq('id', id).single()
    if (findError) return NextResponse.json({ error: findError.message }, { status: 500 })
    if (!current.recurrence_group) return NextResponse.json({ error: 'Esta despesa não é recorrente' }, { status: 400 })

    await supabase.from('expenses').update({ recurrence_end_date: fromDate }).eq('recurrence_group', current.recurrence_group)
    await supabase.from('expenses').delete().eq('recurrence_group', current.recurrence_group).is('paid_at', null).gte('due_date', fromDate)

    return NextResponse.json({ ok: true })
  }

  const allowed = ['description', 'amount', 'category', 'due_date', 'recurrent', 'notes', 'business_unit', 'member_id']
  const update: Record<string, unknown> = {}
  for (const key of allowed) {
    if (key in body) update[key] = body[key]
  }
  if ('amount' in update) update.amount = Number(update.amount)
  const act = actualFromBody(body)
  if (!act.ok) return NextResponse.json({ error: act.error }, { status: 400 })
  Object.assign(update, act.update)

  // Data de vencimento antes da mudança (pra levar o novo dia aos meses seguintes)
  const before = body.shift_future_day && body.due_date
    ? (await supabase.from('expenses').select('due_date').eq('id', id).single()).data
    : null

  const { data, error } = await supabase.from('expenses').update(update).eq('id', id).select().single()
  if (error) return NextResponse.json({ error: migrationAware(error.message) }, { status: 500 })

  // Valor mudou com data de vigência: atualiza as parcelas futuras não pagas
  // da mesma despesa recorrente a partir dessa data (mesmo padrão de serviços/cobranças)
  if (body.amount !== undefined && body.effective_date && data.recurrence_group) {
    await supabase
      .from('expenses')
      .update({ amount: Number(body.amount) })
      .eq('recurrence_group', data.recurrence_group)
      .is('paid_at', null)
      .gte('due_date', body.effective_date)
      .neq('id', id)
  }

  // Pessoa ligada também vale pros meses seguintes ainda não pagos
  if ('member_id' in body && data.recurrence_group) {
    await supabase.from('expenses').update({ member_id: body.member_id || null })
      .eq('recurrence_group', data.recurrence_group).is('paid_at', null).gt('due_date', data.due_date)
  }

  // Categoria é da despesa, não do mês: vale também pros meses/parcelas seguintes ainda não pagos
  // Mudou a frente de uma despesa recorrente: os próximos meses acompanham
  if (body.business_unit && data.recurrence_group) {
    await supabase.from('expenses').update({ business_unit: body.business_unit })
      .eq('recurrence_group', data.recurrence_group)
      .gt('due_date', data.due_date)
  }

  if (body.category && data.recurrence_group) {
    await supabase.from('expenses').update({ category: body.category })
      .eq('recurrence_group', data.recurrence_group).is('paid_at', null)
      .gt('due_date', data.due_date).neq('category', body.category)
  }

  // Mudou o dia do vencimento e pediu pra valer daqui pra frente: as parcelas seguintes ainda não pagas
  // passam pro mesmo dia (no mês delas; em mês mais curto, vai pro último dia). As próximas geradas seguem a última.
  if (before && before.due_date !== data.due_date && data.recurrence_group) {
    const day = Number(String(data.due_date).slice(8, 10))
    const { data: next } = await supabase.from('expenses').select('id, due_date')
      .eq('recurrence_group', data.recurrence_group).is('paid_at', null)
      .gt('due_date', [before.due_date, data.due_date].sort()[0]).neq('id', id)
    for (const e of next ?? []) {
      const [y, m] = String(e.due_date).split('-').map(Number)
      const last = new Date(Date.UTC(y, m, 0)).getUTCDate()
      const due = `${y}-${String(m).padStart(2, '0')}-${String(Math.min(day, last)).padStart(2, '0')}`
      if (due !== e.due_date) await supabase.from('expenses').update({ due_date: due }).eq('id', e.id)
    }
  }

  return NextResponse.json(data)
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = createServiceClient()
  const { error } = await supabase.from('expenses').delete().eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
