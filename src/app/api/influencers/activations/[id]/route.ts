import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { ACTIVATION_SELECT, moveToStage } from '@/lib/influencers/activationServer'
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
  const db = createServiceClient()
  const body = await request.json()
  const by = await whoName()

  const allowed = ['client_id', 'objective', 'package', 'budget', 'budget_open', 'period_start', 'period_end', 'segment', 'region', 'client_contact', 'notes', 'status', 'stage_due']
  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() }
  for (const k of allowed) {
    if (!(k in body)) continue
    const v = body[k] === '' ? null : body[k]
    updates[k] = k === 'budget' && v !== null ? Number(v) : v
  }
  const { data: cur, error: curErr } = await db.from('influencer_activations').select('stage, stage_owner').eq('id', id).maybeSingle()
  if (curErr) return NextResponse.json({ error: errMsg(curErr.message) }, { status: 500 })
  if (!cur) return NextResponse.json({ error: 'Ativação não encontrada.' }, { status: 404 })

  if (Object.keys(updates).length > 1) {
    const { error } = await db.from('influencer_activations').update(updates).eq('id', id)
    if (error) return NextResponse.json({ error: errMsg(error.message) }, { status: 500 })
  }

  // mudou de etapa ou trocou o responsável: tarefa nova + aviso para quem assume
  const toStage = typeof body.stage === 'number' ? body.stage : cur.stage
  const ownerChanged = typeof body.stage_owner === 'string' && body.stage_owner && body.stage_owner !== cur.stage_owner
  if (toStage !== cur.stage || ownerChanged) {
    if (toStage < 1 || toStage > 7) return NextResponse.json({ error: 'Etapa inválida.' }, { status: 400 })
    const moved = await moveToStage(db, id, toStage, {
      owner: ownerChanged ? body.stage_owner : (toStage === cur.stage ? cur.stage_owner : body.stage_owner),
      by, note: body.note || null, fromStage: cur.stage,
    })
    if (moved.error) return NextResponse.json({ error: errMsg(moved.error) }, { status: 500 })
  }

  const { data, error } = await db.from('influencer_activations').select(ACTIVATION_SELECT).eq('id', id).single()
  if (error) return NextResponse.json({ error: errMsg(error.message) }, { status: 500 })
  return NextResponse.json(data)
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const db = createServiceClient()
  // os contatos continuam na base (ficam soltos, sem ativação)
  const { error } = await db.from('influencer_activations').delete().eq('id', id)
  if (error) return NextResponse.json({ error: errMsg(error.message) }, { status: 500 })
  return NextResponse.json({ ok: true })
}
