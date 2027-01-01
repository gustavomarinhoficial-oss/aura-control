import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { FUNNEL_KEYS, funnelOf } from '@/lib/pipeline/funnels'
import { whoIsLogged } from '@/lib/tasks/who'
import { whoCalls } from '@/lib/auth/who'

export async function GET() {
  const supabase = createServiceClient()
  const { data, error } = await supabase
    .from('leads')
    .select('*')
    .order('created_at', { ascending: false })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  // valor dos negócios é só dos sócios
  const { partner } = await whoCalls()
  return NextResponse.json(partner ? data : (data ?? []).map(({ estimated_value: _v, ...rest }) => rest))
}

export async function POST(request: Request) {
  const supabase = createServiceClient()
  const body = await request.json()
  const row: Record<string, unknown> = {
    company_name: body.company_name,
    contact_name: body.contact_name || null,
    contact_phone: body.contact_phone || null,
    contact_email: body.contact_email || null,
    instagram: body.instagram || null,
    origem: body.origem || null,
    responsavel: body.responsavel || null,
    estimated_value: body.estimated_value && (await whoCalls()).partner ? Number(body.estimated_value) : null,
    stage: body.stage || funnelOf(body.funnel).stages[0].key,
    ...(body.funnel && { funnel: FUNNEL_KEYS.includes(body.funnel) ? body.funnel : 'inbound' }),
    notes: body.notes || null,
    last_contact_at: body.last_contact_at || null,
    ...(body.expected_close_at ? { expected_close_at: body.expected_close_at } : {}),
  }
  let { data, error } = await supabase.from('leads').insert(row).select().single()
  // sem a coluna de previsão ainda (migration 085): salva sem ela e guarda a data nas observações
  if (error && /expected_close_at/.test(error.message)) {
    delete row.expected_close_at
    row.notes = [row.notes, `Previsão de fechamento: ${String(body.expected_close_at).split('-').reverse().join('/')}`].filter(Boolean).join('\n')
    ;({ data, error } = await supabase.from('leads').insert(row).select().single())
  }
  if (error) return NextResponse.json({ error: /funnel/.test(error.message) ? 'Falta rodar o SQL dos funis do pipeline (migration 082) no Supabase.' : error.message }, { status: 500 })
  // histórico (sem a tabela ainda, só não registra)
  await supabase.from('lead_events').insert({ lead_id: data.id, kind: 'criado', text: `Negócio criado em ${funnelOf(data.funnel).label}`, author: await whoIsLogged() }).then(() => null, () => null)
  return NextResponse.json(data, { status: 201 })
}
