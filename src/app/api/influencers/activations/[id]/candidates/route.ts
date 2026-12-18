import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { type InfluencerRow } from '@/lib/influencers/contacts'
import { isActivationMigrationError, ACTIVATION_MIGRATION_ERROR } from '@/lib/influencers/activations'
import { addCandidate } from '@/lib/influencers/contactServer'

// Adiciona um candidato à ativação: usa o contato que já existe (mesmo @ e mesmo cliente, ainda solto) ou cria um novo.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const db = createServiceClient()
  const body = await request.json()
  if (!String(body.name ?? '').trim() && !String(body.instagram ?? '').trim()) return NextResponse.json({ error: 'Informe o nome ou o @.' }, { status: 400 })

  const { data: act, error: aErr } = await db.from('influencer_activations').select('id, client_id').eq('id', id).maybeSingle()
  if (aErr) return NextResponse.json({ error: isActivationMigrationError(aErr.message) ? ACTIVATION_MIGRATION_ERROR : aErr.message }, { status: 500 })
  if (!act) return NextResponse.json({ error: 'Ativação não encontrada.' }, { status: 404 })

  const { data: all } = await db.from('influencers').select('*').order('created_at', { ascending: false })
  const res = await addCandidate(db, act, body, (all ?? []) as InfluencerRow[])
  if (res.error !== undefined) return NextResponse.json({ error: res.error }, { status: res.duplicate ? 409 : 500 })
  return NextResponse.json(res.data, { status: res.reused ? 200 : 201 })
}
