import { NextResponse } from 'next/server'
import { whoCalls } from '@/lib/auth/who'
import { createServiceClient } from '@/lib/supabase/server'
import { isFdmcClient } from '@/lib/internalClient'
import { fdmcClientId, viewerCanFdmc } from '@/lib/fdmc/client'

// ?workspace=fdmc devolve só o registro do FDMC (Gustavo e Gabriel); sem isso, só os clientes da OWL
export async function GET(request: Request) {
  const supabase = createServiceClient()
  const fdmc = new URL(request.url).searchParams.get('workspace') === 'fdmc'
  if (fdmc) {
    if (!(await viewerCanFdmc())) return NextResponse.json({ error: 'Sem acesso' }, { status: 403 })
    await fdmcClientId(supabase, true)
  }
  const { data, error } = await supabase
    .from('clients')
    .select('*, services(id, name, amount, type, active, contract_end)')
    .order('created_at', { ascending: false })

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  const list = (data ?? []).filter(c => isFdmcClient(c) === fdmc)
  if ((await whoCalls()).partner) return NextResponse.json(list)
  // valores dos serviços só para os sócios
  return NextResponse.json(list.map(c => ({ ...c, services: (c.services ?? []).map(({ amount: _a, ...s }: { amount?: number }) => s) })))
}

export async function POST(request: Request) {
  const supabase = createServiceClient()
  const body = await request.json()

  const { data, error } = await supabase
    .from('clients')
    .insert({
      name: body.name,
      email: body.email || null,
      phone: body.phone || null,
      status: body.status || 'ativo',
      started_at: body.started_at,
      notes: body.notes || null,
      billing_day: body.billing_day || null,
      contract_end: body.contract_end || null,
    })
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json(data, { status: 201 })
}
