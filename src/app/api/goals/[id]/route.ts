import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { goalsViewer } from '@/lib/goals/access'
import { sendPushToMembers } from '@/lib/push/send'
import { FULL_ACCESS } from '@/lib/roles'

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const viewer = await goalsViewer()
  if (!viewer) return NextResponse.json({ error: 'Faça login' }, { status: 401 })
  const supabase = createServiceClient()
  const body = await request.json()

  // Meta batida: marca uma vez só e avisa no celular (externa: todo mundo; interna: sócios)
  if (body.achieved === true) {
    const { data: hit } = await supabase.from('goals').update({ achieved_at: new Date().toISOString() })
      .eq('id', id).is('achieved_at', null).select('id, title, metric, scope').maybeSingle()
    if (hit) {
      const { data: members } = await supabase.from('members').select('id, name')
      const ids = (members ?? []).filter(m => hit.scope === 'externa' || FULL_ACCESS.includes(String(m.name).trim().split(' ')[0].toLowerCase() as never)).map(m => m.id as string)
      await sendPushToMembers(ids, { title: 'Meta batida! 🏆', body: `${hit.title || 'Uma meta'} chegou a 100%. Bora comemorar!`, url: '/metas', tag: `goal-${id}` }).catch(() => null)
    }
    return NextResponse.json({ ok: true, notified: !!hit })
  }

  if (!viewer.partner) return NextResponse.json({ error: 'Só os sócios editam metas.' }, { status: 403 })
  const allowed = ['target_value', 'current_value', 'title', 'description', 'deadline', 'unit', 'period', 'responsible_ids']
  const update: Record<string, unknown> = {}
  for (const key of allowed) if (key in body) update[key] = body[key]
  // mudou o alvo ou o número: pode voltar a "não batida"
  if ('target_value' in body || 'current_value' in body) update.achieved_at = null

  const { data, error } = await supabase.from('goals').update(update).eq('id', id).select('*, clients(id, name)').single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const viewer = await goalsViewer()
  if (!viewer?.partner) return NextResponse.json({ error: 'Só os sócios apagam metas.' }, { status: 403 })
  const { error } = await createServiceClient().from('goals').delete().eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
