import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = createServiceClient()
  const body = await request.json()

  // Reagendar: muda a data e guarda a data original (só a primeira vez, se reagendar de novo
  // continua valendo a original) e o motivo, opcional.
  if (body.action === 'reschedule') {
    const newDate = typeof body.new_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.new_date) ? body.new_date : null
    if (!newDate) return NextResponse.json({ error: 'Escolha a nova data.' }, { status: 400 })
    const { data: cur } = await supabase.from('content_posts').select('*').eq('id', id).maybeSingle()
    if (!cur) return NextResponse.json({ error: 'Post não encontrado.' }, { status: 404 })
    const original = (cur as { original_scheduled_date?: string | null }).original_scheduled_date ?? cur.scheduled_date
    if (original === newDate) return NextResponse.json({ error: 'A nova data é a mesma que estava prevista.' }, { status: 400 })
    const reason = typeof body.reason === 'string' && body.reason.trim() ? body.reason.trim().slice(0, 500) : null
    const { data, error } = await supabase.from('content_posts').update({
      scheduled_date: newDate,
      original_scheduled_date: original,
      reschedule_reason: reason,
      rescheduled_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }).eq('id', id).select('*, clients(id, name)').single()
    if (error) return NextResponse.json({ error: /original_scheduled_date|reschedule/.test(error.message) ? 'Falta rodar o SQL do reagendamento (migration 068) no Supabase.' : error.message }, { status: 500 })
    return NextResponse.json(data)
  }

  const allowed = ['title', 'caption', 'platform', 'content_type', 'status', 'scheduled_date', 'scheduled_time', 'published_at', 'responsible', 'result', 'notes', 'client_id', 'media_url', 'media_urls', 'rejection_reason', 'rejection_images', 'post_link']
  const update: Record<string, unknown> = { updated_at: new Date().toISOString() }
  for (const key of allowed) {
    if (key in body) update[key] = body[key] === '' ? null : body[key]
  }
  // Time editou a legenda aqui dentro (rota interna) — já "viu" o ajuste do
  // cliente, então some com o aviso "Legenda ajustada"
  if ('caption' in body) update.caption_edited_by_client = false

  const { data, error } = await supabase
    .from('content_posts')
    .update(update)
    .eq('id', id)
    .select('*, clients(id, name)')
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = createServiceClient()
  const { error } = await supabase.from('content_posts').delete().eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
