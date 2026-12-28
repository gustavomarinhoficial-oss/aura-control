import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { ACTIVATION_SELECT, createActivation } from '@/lib/influencers/activationServer'
import { isActivationMigrationError, ACTIVATION_MIGRATION_ERROR } from '@/lib/influencers/activations'
import { whoName } from '@/lib/influencers/who'

const errMsg = (m: string) => isActivationMigrationError(m) ? ACTIVATION_MIGRATION_ERROR : m

export async function GET() {
  const db = createServiceClient()
  const { data, error } = await db.from('influencer_activations').select(ACTIVATION_SELECT).order('created_at', { ascending: false })
  if (error) return NextResponse.json({ error: errMsg(error.message) }, { status: 500 })
  return NextResponse.json(data)
}

export async function POST(request: Request) {
  const body = await request.json()
  if (!body.client_id) return NextResponse.json({ error: 'Escolha o cliente da ativação.' }, { status: 400 })
  const res = await createActivation(createServiceClient(), body, await whoName())
  if (res.error) return NextResponse.json({ error: errMsg(res.error) }, { status: 500 })
  return NextResponse.json('data' in res ? res.data : null, { status: 201 })
}
