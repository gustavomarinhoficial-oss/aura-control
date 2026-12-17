import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { findClientByShare } from '@/lib/shareSlug'
import { sendPushToMembers } from '@/lib/push/send'
import { firstName } from '@/lib/influencers/contacts'
import { stageOf, PUBLIC_FINALIST_COLS } from '@/lib/influencers/activations'

// POST /api/public/influencers/[id]  { token, decision: 'aprovado' | 'recusado', comment? }
// O cliente aprova ou recusa um finalista. Só vale para finalista de ativação dele que já foi enviada.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const body = await request.json().catch(() => ({}))
  const decision = body.decision
  if (decision !== 'aprovado' && decision !== 'recusado') return NextResponse.json({ error: 'Escolha aprovar ou recusar.' }, { status: 400 })
  const comment = typeof body.comment === 'string' ? body.comment.trim().slice(0, 1000) : ''

  const db = createServiceClient()
  const client = await findClientByShare<{ id: string; name: string }>(db, String(body.token ?? ''), 'id, name')
  if (!client) return NextResponse.json({ error: 'Link inválido' }, { status: 404 })

  const { data: inf } = await db.from('influencers').select('id, name, instagram, finalist, activation_id').eq('id', id).maybeSingle()
  if (!inf?.finalist || !inf.activation_id) return NextResponse.json({ error: 'Influenciador não encontrado.' }, { status: 404 })
  const { data: act } = await db.from('influencer_activations').select('id, client_id, status, sent_to_client_at, stage, stage_owner').eq('id', inf.activation_id).maybeSingle()
  if (!act || act.client_id !== client.id || !act.sent_to_client_at || act.status !== 'andamento') {
    return NextResponse.json({ error: 'Influenciador não encontrado.' }, { status: 404 })
  }

  const { data: updated, error } = await db.from('influencers')
    .update({ client_decision: decision, client_comment: comment || null, client_decided_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq('id', id).select(PUBLIC_FINALIST_COLS).single()
  if (error) return NextResponse.json({ error: 'Não foi possível salvar. Tente de novo.' }, { status: 500 })

  // todos respondidos? marca e avisa quem está com a etapa (normalmente o Gabriel, na etapa 3)
  const { data: all } = await db.from('influencers').select('client_decision').eq('activation_id', act.id).eq('finalist', true)
  const pending = (all ?? []).filter(f => !f.client_decision).length
  const approved = (all ?? []).filter(f => f.client_decision === 'aprovado').length
  if (!pending) await db.from('influencer_activations').update({ client_reviewed_at: new Date().toISOString() }).eq('id', act.id)

  const owner = act.stage_owner ?? stageOf(act.stage).owner
  const { data: members } = await db.from('members').select('id, name')
  const ids = (members ?? []).filter(m => firstName(m.name as string) === firstName(owner)).map(m => m.id as string)
  if (ids.length) {
    await sendPushToMembers(ids, {
      title: pending ? `${client.name} ${decision === 'aprovado' ? 'aprovou' : 'recusou'} ${inf.name}` : `${client.name} respondeu os finalistas`,
      body: pending
        ? `${comment ? `"${comment.slice(0, 100)}" · ` : ''}faltam ${pending} para responder.`
        : `${approved} aprovado${approved === 1 ? '' : 's'} de ${(all ?? []).length}. Toque para ver e seguir para a negociação.`,
      url: `/influenciadores?ativacao=${act.id}`,
      tag: `activation-client-${act.id}`,
    }).catch(() => null)
  }

  return NextResponse.json(updated)
}
