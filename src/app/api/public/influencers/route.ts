import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { findClientByShare } from '@/lib/shareSlug'
import { PUBLIC_FINALIST_COLS } from '@/lib/influencers/activations'

// GET /api/public/influencers?token=X
// Ativações do cliente dono do link com finalistas enviados. Só sai o que o cliente precisa ver:
// nada de telefone, e-mail, observações internas ou contatos que não são finalistas.

export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get('token')
  if (!token) return NextResponse.json({ error: 'Token obrigatório' }, { status: 400 })
  const db = createServiceClient()
  const client = await findClientByShare<{ id: string }>(db, token, 'id')
  if (!client) return NextResponse.json({ error: 'Link inválido' }, { status: 404 })

  const { data: acts, error } = await db.from('influencer_activations')
    .select('id, objective, package, budget, period_start, period_end, sent_to_client_at, client_reviewed_at')
    .eq('client_id', client.id)
    .eq('status', 'andamento')
    .not('sent_to_client_at', 'is', null)
    .order('sent_to_client_at', { ascending: false })
  // antes da migration 078 a aba simplesmente não aparece
  if (error || !acts?.length) return NextResponse.json({ activations: [] })

  const { data: finalists } = await db.from('influencers').select(`${PUBLIC_FINALIST_COLS}, activation_id`)
    .in('activation_id', acts.map(a => a.id)).eq('finalist', true).order('value', { ascending: true, nullsFirst: false })

  return NextResponse.json({
    activations: acts.map(a => ({
      ...a,
      finalists: (finalists ?? []).filter(f => f.activation_id === a.id).map(({ activation_id: _drop, ...f }) => { void _drop; return f }),
    })),
  })
}
