import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { ACTIVATION_SELECT, updateActivation } from '@/lib/influencers/activationServer'
import { isActivationMigrationError, ACTIVATION_MIGRATION_ERROR } from '@/lib/influencers/activations'
import { whoName } from '@/lib/influencers/who'

const errMsg = (m: string) => isActivationMigrationError(m) ? ACTIVATION_MIGRATION_ERROR : m

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const db = createServiceClient()
  const [{ data, error }, { data: events }] = await Promise.all([
    db.from('influencer_activations').select(ACTIVATION_SELECT).eq('id', id).maybeSingle(),
    db.from('influencer_activation_events').select('*').eq('activation_id', id).order('created_at', { ascending: false }),
  ])
  if (error) return NextResponse.json({ error: errMsg(error.message) }, { status: 500 })
  if (!data) return NextResponse.json({ error: 'Ativação não encontrada.' }, { status: 404 })
  return NextResponse.json({ ...data, events: events ?? [] })
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const res = await updateActivation(createServiceClient(), id, await request.json(), await whoName())
  if (res.error) return NextResponse.json({ error: errMsg(res.error) }, { status: 'notFound' in res ? 404 : 'badRequest' in res ? 400 : 500 })
  return NextResponse.json(res.data)
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const db = createServiceClient()
  // os contatos continuam na base (ficam soltos, sem ativação)
  const { error } = await db.from('influencer_activations').delete().eq('id', id)
  if (error) return NextResponse.json({ error: errMsg(error.message) }, { status: 500 })
  return NextResponse.json({ ok: true })
}
