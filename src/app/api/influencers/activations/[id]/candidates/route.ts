import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { addDays, todayBRT, RESPONSE_DAYS, handleKey } from '@/lib/influencers/contacts'
import { isActivationMigrationError, ACTIVATION_MIGRATION_ERROR } from '@/lib/influencers/activations'

const num = (v: unknown) => (v === '' || v === null || v === undefined || Number.isNaN(Number(v)) ? null : Number(v))

// Adiciona um candidato à ativação: usa o contato que já existe (mesmo @ e mesmo cliente, ainda solto) ou cria um novo.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const db = createServiceClient()
  const body = await request.json()
  const name = String(body.name ?? '').trim() || String(body.instagram ?? '').trim()
  if (!name) return NextResponse.json({ error: 'Informe o nome ou o @.' }, { status: 400 })

  const { data: act, error: aErr } = await db.from('influencer_activations').select('id, client_id').eq('id', id).maybeSingle()
  if (aErr) return NextResponse.json({ error: isActivationMigrationError(aErr.message) ? ACTIVATION_MIGRATION_ERROR : aErr.message }, { status: 500 })
  if (!act) return NextResponse.json({ error: 'Ativação não encontrada.' }, { status: 404 })

  const key = handleKey({ name, instagram: body.instagram ?? null })
  const { data: all } = await db.from('influencers').select('*').order('created_at', { ascending: false })
  const same = (all ?? []).filter(r => handleKey(r) === key)
  if (same.some(r => r.activation_id === id)) return NextResponse.json({ error: 'Esse influenciador já está nesta ativação.' }, { status: 409 })
  // dados que já temos dele em outras ativações (seguidores, contato, mídia kit) vêm junto
  const known = same[0]
  const today = todayBRT()
  const fields: Record<string, unknown> = {
    name: body.name?.trim() || known?.name || name,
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
    activation_id: id,
    status: 'a_contatar',
    requested_at: today,
    response_due: addDays(today, RESPONSE_DAYS),
    updated_at: new Date().toISOString(),
  }
  // contato solto desse mesmo cliente (ex.: sondagem): aproveita a linha em vez de duplicar
  const loose = same.find(r => !r.activation_id && r.client_id === act.client_id)
  const q = loose
    ? db.from('influencers').update(fields).eq('id', loose.id)
    : db.from('influencers').insert(fields)
  const { data, error } = await q.select('*, clients(id, name)').single()
  if (error) return NextResponse.json({ error: isActivationMigrationError(error.message) ? ACTIVATION_MIGRATION_ERROR : error.message }, { status: 500 })
  return NextResponse.json(data, { status: loose ? 200 : 201 })
}
