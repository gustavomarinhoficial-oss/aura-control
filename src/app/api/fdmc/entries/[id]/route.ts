import { NextResponse } from 'next/server'
import { randomUUID } from 'crypto'
import { createServiceClient } from '@/lib/supabase/server'
import { requireFdmcAccess } from '@/lib/fdmc/auth'
import { setHold, actualFromBody, migrationAware } from '@/lib/finance/holdServer'

function addMonths(dateStr: string, n: number): string {
  const d = new Date(dateStr + 'T12:00:00Z')
  d.setUTCMonth(d.getUTCMonth() + n)
  return d.toISOString().split('T')[0]
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await requireFdmcAccess())) return NextResponse.json({ error: 'Acesso negado' }, { status: 403 })

  const { id } = await params
  const supabase = createServiceClient()
  const body = await request.json()

  if (body.action === 'pay') {
    const { data, error } = await supabase
      .from('fdmc_entries').update({ paid_at: new Date().toISOString() }).eq('id', id).select().single()
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json(data)
  }
  if (body.action === 'unpay') {
    const { data, error } = await supabase
      .from('fdmc_entries').update({ paid_at: null }).eq('id', id).select().single()
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json(data)
  }

  // Em espera / anulado / reativar (com motivo)
  if (body.action === 'hold') {
    const r = await setHold('fdmc_entries', id, body.status, body.reason)
    return r.ok ? NextResponse.json(r.data) : NextResponse.json({ error: r.error }, { status: r.status })
  }

  // Encerra a recorrência a partir de uma data: apaga as parcelas futuras não pagas e trava novas.
  if (body.action === 'stop_recurrence') {
    const fromDate = body.from_date as string
    if (!fromDate) return NextResponse.json({ error: 'from_date obrigatório' }, { status: 400 })
    const { data: current, error: findError } = await supabase.from('fdmc_entries').select('recurrence_group').eq('id', id).single()
    if (findError) return NextResponse.json({ error: findError.message }, { status: 500 })
    if (!current.recurrence_group) return NextResponse.json({ error: 'Este lançamento não é recorrente' }, { status: 400 })
    await supabase.from('fdmc_entries').update({ recurrence_end_date: fromDate }).eq('recurrence_group', current.recurrence_group)
    await supabase.from('fdmc_entries').delete().eq('recurrence_group', current.recurrence_group).is('paid_at', null).gte('entry_date', fromDate)
    return NextResponse.json({ ok: true })
  }

  const allowed = ['type', 'description', 'amount', 'entry_date', 'notes', 'category']
  const update: Record<string, unknown> = {}
  for (const key of allowed) {
    if (key in body) update[key] = body[key]
  }
  if ('amount' in update) update.amount = Number(update.amount)
  const act = actualFromBody(body)
  if (!act.ok) return NextResponse.json({ error: act.error }, { status: 400 })
  Object.assign(update, act.update)
  // Data em que o dinheiro caiu/saiu de verdade, separada da data do lançamento (que define o mês em que conta).
  // null = volta para pendente; AAAA-MM-DD = pago/recebido nesse dia.
  if ('paid_date' in body) {
    if (body.paid_date === null || body.paid_date === '') update.paid_at = null
    else if (typeof body.paid_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.paid_date)) update.paid_at = `${body.paid_date}T12:00:00-03:00`
    else return NextResponse.json({ error: 'Data de pagamento inválida' }, { status: 400 })
  }

  const { data, error } = await supabase.from('fdmc_entries').update(update).eq('id', id).select().single()
  if (error) return NextResponse.json({ error: migrationAware(error.message) }, { status: 500 })

  // Lançamento avulso virou recorrente: cria o grupo e gera as próximas parcelas mensais
  if (body.recurrent === true && !data.recurrence_group) {
    const group = randomUUID()
    const endDate = body.recurrence_end_date || null
    await supabase.from('fdmc_entries').update({ recurrent: true, recurrence_group: group, recurrence_end_date: endDate }).eq('id', id)
    const future = []
    for (let i = 1; i <= 3; i++) {
      const entry_date = addMonths(data.entry_date, i)
      if (endDate && entry_date >= endDate) break
      future.push({
        type: data.type, description: data.description, amount: data.amount, category: data.category, notes: data.notes,
        entry_date, recurrent: true, recurrence_group: group, recurrence_end_date: endDate,
      })
    }
    if (future.length > 0) await supabase.from('fdmc_entries').upsert(future, { onConflict: 'recurrence_group,entry_date', ignoreDuplicates: true })
  }

  // Valor mudou "daqui pra frente": atualiza as parcelas futuras não pagas do mesmo grupo
  if (body.amount !== undefined && body.effective_date && data.recurrence_group) {
    await supabase
      .from('fdmc_entries')
      .update({ amount: Number(body.amount) })
      .eq('recurrence_group', data.recurrence_group)
      .is('paid_at', null)
      .gte('entry_date', body.effective_date)
      .neq('id', id)
  }

  return NextResponse.json(data)
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await requireFdmcAccess())) return NextResponse.json({ error: 'Acesso negado' }, { status: 403 })

  const { id } = await params
  const supabase = createServiceClient()
  const { error } = await supabase.from('fdmc_entries').delete().eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ success: true })
}
