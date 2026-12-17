import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { ACTIVATION_SELECT } from '@/lib/influencers/activationServer'
import { isApprovalMigrationError, APPROVAL_MIGRATION_ERROR } from '@/lib/influencers/activations'

// "Enviar finalistas ao cliente": libera os finalistas na aba Influenciadores do link do cliente.
// body.undo = true tira do link de novo.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const db = createServiceClient()
  const body = await request.json().catch(() => ({}))

  const { data: act } = await db.from('influencer_activations').select('id, client_id').eq('id', id).maybeSingle()
  if (!act) return NextResponse.json({ error: 'Ativação não encontrada.' }, { status: 404 })

  let reviewed: string | null = null
  if (!body.undo) {
    const { data: fins } = await db.from('influencers').select('client_decision').eq('activation_id', id).eq('finalist', true)
    if (!fins?.length) return NextResponse.json({ error: 'Marque pelo menos um finalista (⭐) antes de enviar.' }, { status: 400 })
    // finalista novo ainda sem resposta: volta a esperar o cliente
    reviewed = fins.every(f => f.client_decision) ? new Date().toISOString() : null
  }

  const { error } = await db.from('influencer_activations')
    .update({ sent_to_client_at: body.undo ? null : new Date().toISOString(), client_reviewed_at: reviewed, updated_at: new Date().toISOString() })
    .eq('id', id)
  if (error) return NextResponse.json({ error: isApprovalMigrationError(error.message) ? APPROVAL_MIGRATION_ERROR : error.message }, { status: 500 })

  const { data: client } = act.client_id
    ? await db.from('clients').select('share_slug, share_token').eq('id', act.client_id).maybeSingle()
    : { data: null }
  const path = client?.share_slug ? `/${client.share_slug}` : client?.share_token ? `/publico/${client.share_token}` : null
  const { data } = await db.from('influencer_activations').select(ACTIVATION_SELECT).eq('id', id).single()
  return NextResponse.json({ activation: data, linkPath: path })
}
