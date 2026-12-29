import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { isUnit, UNIT_MIGRATION_ERROR } from '@/lib/finance/units'
import { weekendToMonday } from '@/lib/finance/businessDay'

export async function GET(request: Request) {
  const supabase = createServiceClient()
  const { searchParams } = new URL(request.url)
  const month = searchParams.get('month') // formato: YYYY-MM

  const clientId = searchParams.get('client_id')

  let query = supabase
    .from('charges')
    .select('*, clients(name, phone, logo_url), services(active, contract_end)')
    .order('due_date', { ascending: false })

  if (month) {
    const start = `${month}-01`
    const [year, m] = month.split('-').map(Number)
    const end = new Date(year, m, 0).toISOString().split('T')[0]
    query = query.gte('due_date', start).lte('due_date', end)
  }

  if (clientId) {
    query = query.eq('client_id', clientId)
  }

  const { data, error } = await query
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}

export async function POST(request: Request) {
  const supabase = createServiceClient()
  const body = await request.json()
  const unit = isUnit(body.business_unit) ? body.business_unit : 'brands'
  // OWL Brands é sempre de um cliente; Creators e Films podem vir de quem não é cliente cadastrado
  if (!body.client_id && unit === 'brands') return NextResponse.json({ error: 'Escolha o cliente.' }, { status: 400 })

  const row: Record<string, unknown> = {
    client_id: body.client_id || null,
    service_id: body.service_id || null,
    description: body.description,
    amount: body.amount,
    // sábado/domingo vai para a segunda
    due_date: weekendToMonday(body.due_date),
    status: 'pendente',
  }
  if (unit !== 'brands') row.business_unit = unit

  const { data, error } = await supabase
    .from('charges')
    .insert(row)
    .select()
    .single()

  if (error) return NextResponse.json({ error: /business_unit|client_id/.test(error.message) ? UNIT_MIGRATION_ERROR : error.message }, { status: 500 })
  return NextResponse.json(data, { status: 201 })
}
