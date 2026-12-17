import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { addDays, todayBRT, RESPONSE_DAYS, isInfluencerMigrationError, INFLUENCER_MIGRATION_ERROR } from '@/lib/influencers/contacts'

export async function GET() {
  const supabase = createServiceClient()
  const { data, error } = await supabase
    .from('influencers')
    .select('*, clients(id, name)')
    .order('created_at', { ascending: false })

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}

const num = (v: unknown) => (v === '' || v === null || v === undefined || Number.isNaN(Number(v)) ? null : Number(v))

export async function POST(request: Request) {
  const supabase = createServiceClient()
  const body = await request.json()

  if (!body.name?.trim()) return NextResponse.json({ error: 'Nome é obrigatório' }, { status: 400 })

  const status = body.status || 'a_contatar'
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
    const req = body.requested_at || todayBRT()
    insert.requested_at = req
    insert.response_due = body.response_due || addDays(req, RESPONSE_DAYS)
  }
  if (status === 'fechado') insert.closed_at = new Date().toISOString()

  const { data, error } = await supabase
    .from('influencers')
    .insert(insert)
    .select('*, clients(id, name)')
    .single()

  if (error) return NextResponse.json({ error: isInfluencerMigrationError(error.message) ? INFLUENCER_MIGRATION_ERROR : error.message }, { status: 500 })
  return NextResponse.json(data, { status: 201 })
}
