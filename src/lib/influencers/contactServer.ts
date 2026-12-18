import { createServiceClient } from '@/lib/supabase/server'
import { addDays, todayBRT, RESPONSE_DAYS, CLOSED_STATUSES, handleKey, isInfluencerMigrationError, INFLUENCER_MIGRATION_ERROR, type InfluencerRow } from './contacts'
import { ACTIVATION_MIGRATION_ERROR, APPROVAL_MIGRATION_ERROR, isActivationMigrationError } from './activations'
import { DEAL_MIGRATION_ERROR, isDealMigrationError } from './deals'
import { notifyContent } from './dealServer'

// Criar e editar contato com influenciador: mesmas regras para a tela e para o conector do Claude.

type DB = ReturnType<typeof createServiceClient>
type Result = { data: InfluencerRow; error?: undefined } | { data?: undefined; error: string }


export const CONTACT_SELECT = '*, clients(id, name)'

const NUMERIC = ['value', 'followers', 'engagement', 'closed_value', 'reach', 'views', 'interactions', 'new_followers']
const num = (v: unknown) => (v === '' || v === null || v === undefined || Number.isNaN(Number(v)) ? null : Number(v))

export const CONTACT_FIELDS = ['name', 'niche', 'instagram', 'phone', 'email', 'client_id', 'status', 'value', 'responsible', 'notes',
  'requested_at', 'response_due', 'media_kit_url', 'followers', 'engagement', 'activation_id', 'finalist', 'recommendation', 'closed_value', 'client_decision', 'client_comment',
  'payment_terms', 'contract_status', 'post_date', 'post_time', 'briefing_url', 'content_due', 'content_url', 'content_status', 'post_url',
  'reach', 'views', 'interactions', 'new_followers', 'result_notes']

export const contactErrorMessage = (msg: string) =>
  isDealMigrationError(msg) ? DEAL_MIGRATION_ERROR
    : /recommendation|closed_value|client_decision|client_comment/.test(msg) ? APPROVAL_MIGRATION_ERROR
    : /activation_id|finalist/.test(msg) ? ACTIVATION_MIGRATION_ERROR
    : isInfluencerMigrationError(msg) ? INFLUENCER_MIGRATION_ERROR
    : msg

export async function createContact(db: DB, body: Record<string, unknown>): Promise<Result> {
  if (typeof body.name !== 'string' || !body.name.trim()) return { error: 'Nome é obrigatório' }
  const status = (body.status as string) || 'a_contatar'
  const insert: Record<string, unknown> = {
    name: body.name,
    niche: body.niche || null,
    instagram: body.instagram || null,
    phone: body.phone || null,
    email: body.email || null,
    client_id: body.client_id || null,
    status,
    value: body.value || null,
    responsible: body.responsible || null,
    notes: body.notes || null,
  }
  // campos novos só vão quando vierem (assim o quadro segue funcionando mesmo antes do SQL 076)
  if (body.media_kit_url) insert.media_kit_url = body.media_kit_url
  if (body.activation_id) insert.activation_id = body.activation_id
  if (num(body.followers) !== null) insert.followers = num(body.followers)
  if (num(body.engagement) !== null) insert.engagement = num(body.engagement)
  // pedido de orçamento: data do pedido hoje e prazo de 72h, se não vier outro
  if (status === 'a_contatar' || body.requested_at) {
    const req = (body.requested_at as string) || todayBRT()
    insert.requested_at = req
    insert.response_due = body.response_due || addDays(req, RESPONSE_DAYS)
  }
  if (status === 'fechado') insert.closed_at = new Date().toISOString()

  const { data, error } = await db.from('influencers').insert(insert).select(CONTACT_SELECT).single()
  if (error) return { error: contactErrorMessage(error.message) }
  return { data: data as InfluencerRow }
}

export async function updateContact(db: DB, id: string, body: Record<string, unknown>): Promise<Result> {
  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() }
  for (const key of CONTACT_FIELDS) {
    if (!(key in body)) continue
    const v = body[key] === '' ? null : body[key]
    updates[key] = NUMERIC.includes(key) && v !== null ? Number(v) : v
  }

  // etapas 4 a 7: o status do contato acompanha o andamento
  const dealKeys = ['closed_value', 'content_url', 'content_status']
  let prev: { status: string; content_url: string | null; content_status: string | null } | null = null
  if (dealKeys.some(k => k in body) && !('status' in body)) {
    const { data: cur } = await db.from('influencers').select('status, content_url, content_status').eq('id', id).maybeSingle()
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
    const { data: cur } = await db.from('influencers').select('status, requested_at, response_due').eq('id', id).maybeSingle()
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

  const { data, error } = await db.from('influencers').update(updates).eq('id', id).select(CONTACT_SELECT).maybeSingle()
  if (error) return { error: contactErrorMessage(error.message) }
  if (!data) return { error: 'Contato não encontrado.' }
  const row = data as InfluencerRow
  // avisos do conteúdo: chegou (Gabriel/Julia), ajuste ou aprovado (Mariana)
  if (prev && row.content_status !== prev.content_status) {
    const kind = row.content_status === 'aguardando' && row.content_url ? 'chegou' : row.content_status === 'ajuste' ? 'ajuste' : row.content_status === 'aprovado' ? 'aprovado' : null
    if (kind) await notifyContent(db, row, kind)
  }
  return { data: row }
}

// Candidato da ativação: usa o contato que já existe (mesmo @ e mesmo cliente, ainda solto) ou cria um novo.
// "all" é a base de contatos já carregada (para lote); a função acrescenta nela o que criar.
export async function addCandidate(db: DB, act: { id: string; client_id: string | null }, body: Record<string, unknown>, all: InfluencerRow[]): Promise<Result & { reused?: boolean; duplicate?: boolean }> {
  const name = String(body.name ?? '').trim() || String(body.instagram ?? '').trim()
  if (!name) return { error: 'Informe o nome ou o @.' }
  const key = handleKey({ name, instagram: (body.instagram as string) ?? null })
  const same = all.filter(r => handleKey(r) === key)
  if (same.some(r => r.activation_id === act.id)) return { error: 'Esse influenciador já está nesta ativação.', duplicate: true }
  // dados que já temos dele em outras ativações (seguidores, contato, mídia kit) vêm junto
  const known = same[0]
  const today = todayBRT()
  const fields: Record<string, unknown> = {
    name: (typeof body.name === 'string' && body.name.trim()) || known?.name || name,
    instagram: body.instagram || known?.instagram || null,
    niche: body.niche || known?.niche || null,
    phone: body.phone || known?.phone || null,
    email: body.email || known?.email || null,
    followers: num(body.followers) ?? known?.followers ?? null,
    engagement: num(body.engagement) ?? known?.engagement ?? null,
    media_kit_url: body.media_kit_url || known?.media_kit_url || null,
    value: num(body.value),
    responsible: body.responsible || 'Mariana',
    client_id: act.client_id,
    activation_id: act.id,
    status: 'a_contatar',
    requested_at: today,
    response_due: addDays(today, RESPONSE_DAYS),
    updated_at: new Date().toISOString(),
  }
  if (body.notes) fields.notes = body.notes
  // contato solto desse mesmo cliente (ex.: sondagem): aproveita a linha em vez de duplicar
  const loose = same.find(r => !r.activation_id && r.client_id === act.client_id)
  const q = loose
    ? db.from('influencers').update(fields).eq('id', loose.id)
    : db.from('influencers').insert(fields)
  const { data, error } = await q.select(CONTACT_SELECT).single()
  if (error) return { error: isActivationMigrationError(error.message) ? ACTIVATION_MIGRATION_ERROR : error.message }
  const row = data as InfluencerRow
  if (loose) Object.assign(loose, row); else all.unshift(row)
  return { data: row, reused: !!loose }
}
