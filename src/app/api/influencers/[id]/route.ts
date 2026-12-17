import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { addDays, todayBRT, RESPONSE_DAYS, isInfluencerMigrationError, INFLUENCER_MIGRATION_ERROR } from '@/lib/influencers/contacts'
import { ACTIVATION_MIGRATION_ERROR, APPROVAL_MIGRATION_ERROR } from '@/lib/influencers/activations'
import { CLOSED_STATUSES, type InfluencerRow } from '@/lib/influencers/contacts'
import { DEAL_MIGRATION_ERROR, isDealMigrationError } from '@/lib/influencers/deals'
import { notifyContent } from '@/lib/influencers/dealServer'

const NUMERIC = ['value', 'followers', 'engagement', 'closed_value', 'reach', 'views', 'interactions', 'new_followers']

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = createServiceClient()
  const body = await request.json()

  const allowed = ['name', 'niche', 'instagram', 'phone', 'email', 'client_id', 'status', 'value', 'responsible', 'notes',
    'requested_at', 'response_due', 'media_kit_url', 'followers', 'engagement', 'activation_id', 'finalist', 'recommendation', 'closed_value', 'client_decision', 'client_comment',
    'payment_terms', 'contract_status', 'post_date', 'post_time', 'briefing_url', 'content_due', 'content_url', 'content_status', 'post_url',
    'reach', 'views', 'interactions', 'new_followers', 'result_notes']
  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() }
  for (const key of allowed) {
    if (!(key in body)) continue
    const v = body[key] === '' ? null : body[key]
    updates[key] = NUMERIC.includes(key) && v !== null ? Number(v) : v
  }

  // etapas 4 a 7: o status do contato acompanha o andamento
  const dealKeys = ['closed_value', 'content_url', 'content_status']
  let prev: { status: string; content_url: string | null; content_status: string | null } | null = null
  if (dealKeys.some(k => k in body) && !('status' in body)) {
    const { data: cur } = await supabase.from('influencers').select('status, content_url, content_status').eq('id', id).maybeSingle()
    prev = cur
    if (cur) {
      const st = updates.content_status as string | null | undefined
      if (st === 'publicado') updates.status = 'publicado'
      else if (typeof updates.content_url === 'string' && updates.content_url !== cur.content_url && !('content_status' in body) && (cur.content_status == null || cur.content_status === 'ajuste')) {
        // vídeo novo (primeira versão ou depois do ajuste): volta para aprovação
        updates.content_status = 'aguardando'
        updates.status = 'aguardando_aprovacao'
      } else if (st === 'aguardando') updates.status = 'aguardando_aprovacao'
      else if ((st === 'aprovado' || st === 'ajuste') && cur.status === 'aguardando_aprovacao') updates.status = 'video_gravado'
      else if (updates.closed_value != null && !CLOSED_STATUSES.includes(cur.status)) updates.status = 'fechado'
    }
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

  if (error) return NextResponse.json({ error: isDealMigrationError(error.message) ? DEAL_MIGRATION_ERROR : /recommendation|closed_value|client_decision|client_comment/.test(error.message) ? APPROVAL_MIGRATION_ERROR : /activation_id|finalist/.test(error.message) ? ACTIVATION_MIGRATION_ERROR : isInfluencerMigrationError(error.message) ? INFLUENCER_MIGRATION_ERROR : error.message }, { status: 500 })
  // avisos do conteúdo: chegou (Gabriel/Julia), ajuste ou aprovado (Mariana)
  if (prev) {
    const row = data as InfluencerRow
    if (row.content_status !== prev.content_status) {
      const kind = row.content_status === 'aguardando' && row.content_url ? 'chegou' : row.content_status === 'ajuste' ? 'ajuste' : row.content_status === 'aprovado' ? 'aprovado' : null
      if (kind) await notifyContent(supabase, row, kind)
    }
  }
  return NextResponse.json(data)
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = createServiceClient()
  const { error } = await supabase.from('influencers').delete().eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
