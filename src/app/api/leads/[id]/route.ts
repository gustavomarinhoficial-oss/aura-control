import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { funnelOf, stageLabel, FUNNEL_KEYS } from '@/lib/pipeline/funnels'
import { whoIsLogged } from '@/lib/tasks/who'

const ALLOWED = ['company_name', 'contact_name', 'contact_phone', 'contact_email', 'instagram', 'origem', 'responsavel', 'estimated_value', 'stage', 'notes', 'last_contact_at', 'funnel', 'cadence_step', 'cadence_started_at', 'status', 'lost_reason', 'closed_at']

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = createServiceClient()
  const body = await request.json()

  const update: Record<string, unknown> = { updated_at: new Date().toISOString() }
  for (const key of ALLOWED) {
    if (key in body) update[key] = body[key] === '' ? null : body[key]
  }
  if ('estimated_value' in body) update.estimated_value = body.estimated_value ? Number(body.estimated_value) : null
  if ('funnel' in update && !FUNNEL_KEYS.includes(update.funnel as never)) return NextResponse.json({ error: 'Funil inválido' }, { status: 400 })
  if ('status' in update && update.status !== 'aberto' && !('closed_at' in update)) update.closed_at = new Date().toISOString()
  if (update.status === 'aberto') { update.closed_at = null; if (!('lost_reason' in update)) update.lost_reason = null }

  const { data: before } = await supabase.from('leads').select('stage, funnel, status').eq('id', id).single()

  let { data, error } = await supabase.from('leads').update(update).eq('id', id).select().single()
  // banco sem as colunas novas: salva o resto e avisa
  if (error && /status|lost_reason|closed_at/.test(error.message)) {
    return NextResponse.json({ error: 'Falta rodar o SQL do pipeline novo (migration 082) no Supabase.' }, { status: 500 })
  }
  if (error && /cadence/.test(error.message)) {
    delete update.cadence_step; delete update.cadence_started_at
    ;({ data, error } = await supabase.from('leads').update(update).eq('id', id).select().single())
  }
  if (error) return NextResponse.json({ error: /funnel/.test(error.message) ? 'Falta rodar o SQL do pipeline novo (migration 082) no Supabase.' : error.message }, { status: 500 })

  // Histórico: mudou de funil, etapa ou status
  if (before && data) {
    const events: { kind: string; text: string }[] = []
    if (before.funnel !== data.funnel) events.push({ kind: 'funil', text: `${funnelOf(before.funnel).label} → ${funnelOf(data.funnel).label} (${stageLabel(data.stage)})` })
    else if (before.stage !== data.stage) events.push({ kind: 'etapa', text: `${stageLabel(before.stage)} → ${stageLabel(data.stage)}` })
    if ((before.status ?? 'aberto') !== (data.status ?? 'aberto')) {
      events.push(data.status === 'ganho' ? { kind: 'ganho', text: 'Marcado como ganho' }
        : data.status === 'perdido' ? { kind: 'perdido', text: `Marcado como perdido${data.lost_reason ? ` · ${data.lost_reason}` : ''}` }
        : { kind: 'reaberto', text: 'Negócio reaberto' })
    }
    if (typeof body.event === 'string' && body.event.trim()) events.push({ kind: 'nota', text: body.event.trim().slice(0, 300) })
    if (events.length) {
      const author = await whoIsLogged()
      await supabase.from('lead_events').insert(events.map(e => ({ ...e, lead_id: id, author }))).then(() => null, () => null)
    }
  }
  return NextResponse.json(data)
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = createServiceClient()
  const { error } = await supabase.from('leads').delete().eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
