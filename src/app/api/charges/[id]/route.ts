import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { isUnit, UNIT_MIGRATION_ERROR } from '@/lib/finance/units'
import { weekendToMonday } from '@/lib/finance/businessDay'
import { setHold, actualFromBody, migrationAware } from '@/lib/finance/holdServer'

function dayBefore(dateStr: string): string {
  const d = new Date(dateStr + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() - 1)
  return d.toISOString().split('T')[0]
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = createServiceClient()
  const body = await request.json()

  // Encerra a recorrência do serviço a partir de um mês: apaga essa cobrança
  // e as futuras ainda não pagas do mesmo serviço, e trava o /api/charges/generate
  // de criar novas a partir dali (mesmo padrão usado pra despesas recorrentes).
  if (body.action === 'stop_recurrence') {
    const fromDate = body.from_date as string
    if (!fromDate) return NextResponse.json({ error: 'from_date obrigatório' }, { status: 400 })

    const { data: current, error: findError } = await supabase.from('charges').select('service_id').eq('id', id).single()
    if (findError) return NextResponse.json({ error: findError.message }, { status: 500 })
    if (!current.service_id) return NextResponse.json({ error: 'Esta cobrança não é de um serviço recorrente' }, { status: 400 })

    await supabase.from('services').update({ contract_end: dayBefore(fromDate) }).eq('id', current.service_id)
    await supabase.from('charges').delete().eq('service_id', current.service_id).is('paid_at', null).gte('due_date', fromDate)

    return NextResponse.json({ ok: true })
  }

  // Em espera / anulado / reativar (com motivo)
  if (body.action === 'hold') {
    const r = await setHold('charges', id, body.status, body.reason)
    return r.ok ? NextResponse.json(r.data) : NextResponse.json({ error: r.error }, { status: r.status })
  }

  const updates: Record<string, unknown> = {}

  if (body.action === 'pay') {
    // Pode informar o dia em que o cliente realmente pagou (o vencimento oficial não muda)
    const paidAt = typeof body.paid_at === 'string' && !Number.isNaN(Date.parse(body.paid_at)) ? new Date(body.paid_at).toISOString() : new Date().toISOString()
    updates.paid_at = paidAt
    updates.status = 'pago'
  } else if (body.action === 'unpay') {
    updates.paid_at = null
    updates.status = 'pendente'
  } else {
    if (body.description !== undefined) updates.description = body.description
    if (isUnit(body.business_unit)) updates.business_unit = body.business_unit
    if (body.amount !== undefined) updates.amount = body.amount
    const act = actualFromBody(body)
    if (!act.ok) return NextResponse.json({ error: act.error }, { status: 400 })
    Object.assign(updates, act.update)
    if (typeof body.due_date === 'string' && body.due_date) {
      // Sábado/domingo vai para a segunda. Reagendar vale só pra essa cobrança.
      const newDue = weekendToMonday(body.due_date)
      const { data: cur, error: curErr } = await supabase.from('charges').select('due_date, original_due_date').eq('id', id).single()
      if (curErr) {
        // sem a coluna original_due_date (migration 053/074): grava só a data nova
        const { data: plain } = await supabase.from('charges').select('due_date').eq('id', id).single()
        if (!plain || newDue !== plain.due_date) updates.due_date = newDue
      } else if (newDue !== cur.due_date) {
        // guarda o vencimento oficial pra medir o atraso depois
        const original = cur.original_due_date ?? cur.due_date
        updates.due_date = newDue
        updates.original_due_date = newDue === original ? null : original
      }
    }
  }

  if (Object.keys(updates).length === 0) {
    const { data: same } = await supabase.from('charges').select().eq('id', id).single()
    return NextResponse.json(same)
  }
  const { data, error } = await supabase
    .from('charges')
    .update(updates)
    .eq('id', id)
    .select()
    .single()

  if (error) return NextResponse.json({ error: /business_unit/.test(error.message) ? UNIT_MIGRATION_ERROR : migrationAware(error.message) }, { status: 500 })
  return NextResponse.json(data)
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = createServiceClient()
  const { error } = await supabase.from('charges').delete().eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
