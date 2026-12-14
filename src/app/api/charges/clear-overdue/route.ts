import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'

// Apaga cobranças vencidas e não pagas. Não mexe nas que estão em espera ou anuladas
// (essas ficam no histórico com o motivo).
export async function DELETE() {
  const supabase = createServiceClient()
  const today = new Date().toISOString().split('T')[0]

  const { data: rows, error: findError } = await supabase.from('charges').select('*').is('paid_at', null).lt('due_date', today)
  if (findError) return NextResponse.json({ error: findError.message }, { status: 500 })
  const ids = (rows ?? []).filter(r => !r.hold_status).map(r => r.id as string)
  if (ids.length === 0) return NextResponse.json({ deleted: 0 })

  const { error, count } = await supabase.from('charges').delete({ count: 'exact' }).in('id', ids)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ deleted: count ?? 0 })
}
