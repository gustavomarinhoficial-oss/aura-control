import { NextResponse, after } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { funnelOf, stageLabel, FUNNEL_KEYS } from '@/lib/pipeline/funnels'
import { whoIsLogged } from '@/lib/tasks/who'
import { syncLeadMeeting } from '@/lib/pipeline/meetingSync'
import { syncGoogle } from '@/lib/google/sync'
import { whoCalls } from '@/lib/auth/who'

export const maxDuration = 60

const ALLOWED = ['company_name', 'contact_name', 'contact_phone', 'contact_email', 'instagram', 'origem', 'responsavel', 'estimated_value', 'stage', 'notes', 'last_contact_at', 'funnel', 'cadence_step', 'cadence_started_at', 'status', 'lost_reason', 'closed_at', 'meeting_at']

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = createServiceClient()
  const body = await request.json()

  const update: Record<string, unknown> = { updated_at: new Date().toISOString() }
  for (const key of ALLOWED) {
    if (key in body) update[key] = body[key] === '' ? null : body[key]
  }
  // valor do negócio: só sócio vê e muda
  const { partner } = await whoCalls()
  if ('estimated_value' in body) {
    if (partner) update.estimated_value = body.estimated_value ? Number(body.estimated_value) : null
    else delete update.estimated_value
  }
  if ('funnel' in update && !FUNNEL_KEYS.includes(update.funnel as never)) return NextResponse.json({ error: 'Funil inválido' }, { status: 400 })
  if ('status' in update && update.status !== 'aberto' && !('closed_at' in update)) update.closed_at = new Date().toISOString()
  if (update.status === 'aberto') { update.closed_at = null; if (!('lost_reason' in update)) update.lost_reason = null }

  const { data: before } = await supabase.from('leads').select('stage, funnel, status, meeting_at, meeting_id, company_name').eq('id', id).single()

  let { data, error } = await supabase.from('leads').update(update).eq('id', id).select().single()
  // banco sem as colunas novas: salva o resto e avisa
  if (error && /status|lost_reason|closed_at|meeting_/.test(error.message)) {
    return NextResponse.json({ error: 'Falta rodar o SQL do pipeline novo (migration 082) no Supabase.' }, { status: 500 })
  }
  if (error && /cadence/.test(error.message)) {
    delete update.cadence_step; delete update.cadence_started_at
    ;({ data, error } = await supabase.from('leads').update(update).eq('id', id).select().single())
  }
  if (error) return NextResponse.json({ error: /funnel/.test(error.message) ? 'Falta rodar o SQL do pipeline novo (migration 082) no Supabase.' : error.message }, { status: 500 })

  // Data da reunião: vira (ou atualiza) a reunião na aba Reuniões
  if (before && data && 'meeting_at' in update && (before.meeting_at ?? null) !== (data.meeting_at ?? null)) {
    const meetingId = await syncLeadMeeting(supabase, { id, company_name: data.company_name, meeting_id: before.meeting_id }, data.meeting_at ?? null)
    if (meetingId !== (data.meeting_id ?? null)) {
      const { data: d2 } = await supabase.from('leads').update({ meeting_id: meetingId }).eq('id', id).select().single()
      if (d2) data = d2
    }
    after(() => syncGoogle())
  }

  // Histórico: mudou de funil, etapa ou status
  if (before && data) {
    const events: { kind: string; text: string }[] = []
    if ('meeting_at' in update && (before.meeting_at ?? null) !== (data.meeting_at ?? null)) {
      events.push({ kind: 'reuniao', text: data.meeting_at
        ? `Reunião marcada para ${new Date(data.meeting_at).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}`
        : 'Data da reunião removida' })
    }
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
  if (!partner && data) { const { estimated_value: _v, ...rest } = data as Record<string, unknown>; return NextResponse.json(rest) }
  return NextResponse.json(data)
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = createServiceClient()
  const { error } = await supabase.from('leads').delete().eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
