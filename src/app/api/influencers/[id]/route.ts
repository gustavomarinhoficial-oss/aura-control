import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { addDays, todayBRT, RESPONSE_DAYS, isInfluencerMigrationError, INFLUENCER_MIGRATION_ERROR } from '@/lib/influencers/contacts'
import { ACTIVATION_MIGRATION_ERROR, APPROVAL_MIGRATION_ERROR } from '@/lib/influencers/activations'

const NUMERIC = ['value', 'followers', 'engagement', 'closed_value']

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = createServiceClient()
  const body = await request.json()

  const allowed = ['name', 'niche', 'instagram', 'phone', 'email', 'client_id', 'status', 'value', 'responsible', 'notes',
    'requested_at', 'response_due', 'media_kit_url', 'followers', 'engagement', 'activation_id', 'finalist', 'recommendation', 'closed_value', 'client_decision', 'client_comment']
  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() }
  for (const key of allowed) {
    if (!(key in body)) continue
    const v = body[key] === '' ? null : body[key]
    updates[key] = NUMERIC.includes(key) && v !== null ? Number(v) : v
  }

  if (typeof updates.status === 'string') {
    const { data: cur } = await supabase.from('influencers').select('status, requested_at, response_due').eq('id', id).maybeSingle()
    const changed = cur && cur.status !== updates.status
    if (changed && updates.status === 'fechado') updates.closed_at = new Date().toISOString()
    // voltou a aguardar resposta (pedido novo ou cobrança): conta o prazo de novo a partir de hoje
    if (changed && updates.status === 'a_contatar' && !('requested_at' in body)) {
      const req = cur?.status === 'sem_resposta' || !cur?.requested_at ? todayBRT() : cur.requested_at
      updates.requested_at = req
      if (!('response_due' in body)) updates.response_due = addDays(req, RESPONSE_DAYS)
    }
    if (changed && cur?.status === 'sem_resposta') updates.no_response_at = null
  }
  // mudou a data do pedido sem mexer no prazo: prazo acompanha (+72h)
  if (typeof updates.requested_at === 'string' && !('response_due' in body)) {
    updates.response_due = addDays(updates.requested_at, RESPONSE_DAYS)
  }

  const { data, error } = await supabase
    .from('influencers')
    .update(updates)
    .eq('id', id)
    .select('*, clients(id, name)')
    .single()

  if (error) return NextResponse.json({ error: /recommendation|closed_value|client_decision|client_comment/.test(error.message) ? APPROVAL_MIGRATION_ERROR : /activation_id|finalist/.test(error.message) ? ACTIVATION_MIGRATION_ERROR : isInfluencerMigrationError(error.message) ? INFLUENCER_MIGRATION_ERROR : error.message }, { status: 500 })
  return NextResponse.json(data)
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = createServiceClient()
  const { error } = await supabase.from('influencers').delete().eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
