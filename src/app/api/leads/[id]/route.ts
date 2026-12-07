import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = createServiceClient()
  const body = await request.json()

  const update: Record<string, unknown> = { updated_at: new Date().toISOString() }
  const allowed = ['company_name','contact_name','contact_phone','contact_email','instagram','origem','responsavel','estimated_value','stage','notes','last_contact_at','funnel','cadence_step','cadence_started_at']
  for (const key of allowed) {
    if (key in body) update[key] = body[key] === '' ? null : body[key]
  }
  if ('estimated_value' in body) update.estimated_value = body.estimated_value ? Number(body.estimated_value) : null

  let { data, error } = await supabase.from('leads').update(update).eq('id', id).select().single()
  // sem o SQL da cadência (066) ainda: salva o resto normalmente; só o passo da cadência fica sem salvar
  if (error && /cadence/.test(error.message)) {
    const onlyCadence = Object.keys(update).every(k => k === 'updated_at' || k.startsWith('cadence_'))
    if (onlyCadence) return NextResponse.json({ error: 'Falta rodar o SQL da cadência do Outbound (migration 066) no Supabase.' }, { status: 500 })
    delete update.cadence_step; delete update.cadence_started_at
    ;({ data, error } = await supabase.from('leads').update(update).eq('id', id).select().single())
  }
  if (error) return NextResponse.json({ error: /funnel/.test(error.message) ? 'Falta rodar o SQL dos funis do pipeline (migration 064) no Supabase.' : error.message }, { status: 500 })
  return NextResponse.json(data)
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = createServiceClient()
  const { error } = await supabase.from('leads').delete().eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
