import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { whoCalls } from '@/lib/auth/who'
import { sendPushToMembers } from '@/lib/push/send'

const PARTNERS = ['gustavo', 'gabriel', 'thomas']

// Negócio fechado no Pipeline: avisa os sócios no celular para colocarem o valor do contrato
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { user } = await whoCalls()
  if (!user) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })

  const db = createServiceClient()
  const [{ data: lead }, { data: members }] = await Promise.all([
    db.from('leads').select('id, company_name, status').eq('id', id).maybeSingle(),
    db.from('members').select('id, name, user_id'),
  ])
  if (!lead || lead.status !== 'ganho') return NextResponse.json({ error: 'Negócio não encontrado ou não está como ganho.' }, { status: 404 })

  const list = (members ?? []) as { id: string; name: string; user_id: string | null }[]
  const me = list.find(m => m.user_id === user.id)
  const partners = list.filter(m => PARTNERS.includes((m.name ?? '').split(' ')[0].toLowerCase()) && m.id !== me?.id)
  const who = me?.name?.split(' ')[0] || 'A equipe'
  const r = await sendPushToMembers(partners.map(m => m.id), {
    title: `Negócio fechado: ${lead.company_name} 🎉`,
    body: `${who} fechou com ${lead.company_name}. Toque para colocar o valor do contrato.`,
    url: `/pipeline?valor=${lead.id}`,
    tag: `won-${lead.id}`,
  })
  return NextResponse.json({ ok: true, avisados: partners.length, enviados: r.sent })
}
