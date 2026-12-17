import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { ACTIVATION_SELECT, moveToStage } from '@/lib/influencers/activationServer'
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
  const db = createServiceClient()
  const body = await request.json()
  if (!body.client_id) return NextResponse.json({ error: 'Escolha o cliente da ativação.' }, { status: 400 })
  const by = await whoName()
  const { data, error } = await db.from('influencer_activations').insert({
    client_id: body.client_id,
    objective: body.objective || null,
    package: body.package || null,
    budget: body.budget ? Number(body.budget) : null,
    budget_open: !!body.budget_open,
    period_start: body.period_start || null,
    period_end: body.period_end || null,
    segment: body.segment || null,
    region: body.region || null,
    client_contact: body.client_contact || null,
    notes: body.notes || null,
    stage: 1,
    created_by: by,
  }).select('id').single()
  if (error) return NextResponse.json({ error: errMsg(error.message) }, { status: 500 })
  // etapa 1 já começa com o responsável avisado e com tarefa
  const moved = await moveToStage(db, data.id, 1, { owner: body.stage_owner, by })
  if (moved.error) return NextResponse.json({ error: errMsg(moved.error) }, { status: 500 })
  return NextResponse.json(moved.data, { status: 201 })
}
