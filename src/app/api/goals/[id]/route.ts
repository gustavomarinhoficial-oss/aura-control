import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { goalsViewer } from '@/lib/goals/access'
import { sendPushToMembers } from '@/lib/push/send'
import { FULL_ACCESS, canAccessFdmc } from '@/lib/roles'
import { isFdmcClient } from '@/lib/internalClient'

type Db = ReturnType<typeof createServiceClient>
// Metas do FDMC ficam presas ao registro do FDMC em clientes
async function isFdmcGoal(db: Db, id: string) {
  const { data } = await db.from('goals').select('clients(name)').eq('id', id).maybeSingle()
  const c = data?.clients as { name?: string } | { name?: string }[] | null | undefined
  return isFdmcClient(Array.isArray(c) ? c[0] : c)
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const viewer = await goalsViewer()
  if (!viewer) return NextResponse.json({ error: 'Faça login' }, { status: 401 })
  const supabase = createServiceClient()
  const body = await request.json()
  const fdmc = await isFdmcGoal(supabase, id)
  if (fdmc && !canAccessFdmc(viewer.role)) return NextResponse.json({ error: 'Sem acesso' }, { status: 403 })

  // Meta batida: marca uma vez só e avisa no celular (externa: todo mundo; interna: sócios)
  if (body.achieved === true) {
    const { data: hit } = await supabase.from('goals').update({ achieved_at: new Date().toISOString() })
      .eq('id', id).is('achieved_at', null).select('id, title, metric, scope').maybeSingle()
    if (hit) {
      const { data: members } = await supabase.from('members').select('id, name')
      const first = (m: { name: unknown }) => String(m.name).trim().split(' ')[0].toLowerCase()
      const ids = (members ?? []).filter(m => fdmc ? canAccessFdmc(first(m) as never) : hit.scope === 'externa' || FULL_ACCESS.includes(first(m) as never)).map(m => m.id as string)
      await sendPushToMembers(ids, { title: fdmc ? 'Meta do FDMC batida! 🏆' : 'Meta batida! 🏆', body: `${hit.title || 'Uma meta'} chegou a 100%. Bora comemorar!`, url: fdmc ? '/fdmc/metas' : '/metas', tag: `goal-${id}` }).catch(() => null)
    }
    return NextResponse.json({ ok: true, notified: !!hit })
  }

  if (!viewer.partner) return NextResponse.json({ error: 'Só os sócios editam metas.' }, { status: 403 })
  const allowed = ['target_value', 'current_value', 'title', 'description', 'deadline', 'unit', 'period', 'responsible_ids']
  const update: Record<string, unknown> = {}
  for (const key of allowed) if (key in body) update[key] = body[key]
  // mudou o alvo ou o número: pode voltar a "não batida"
  if ('target_value' in body || 'current_value' in body) update.achieved_at = null

  // o que mudou (antes → depois), pra ficar registrado
  const { data: before } = await supabase.from('goals').select('*').eq('id', id).single()
  const changes: Record<string, { de: unknown; para: unknown }> = {}
  for (const k of Object.keys(update)) if (k !== 'achieved_at' && before && JSON.stringify(before[k]) !== JSON.stringify(update[k])) changes[k] = { de: before[k], para: update[k] }
  const structural = Object.keys(changes).some(k => k !== 'current_value')
  const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 300) : ''
  if (structural && !reason) return NextResponse.json({ error: 'Conte o motivo da mudança.' }, { status: 400 })
  if (structural) update.edited_at = new Date().toISOString()

  let { data, error } = await supabase.from('goals').update(update).eq('id', id).select('*, clients(id, name)').single()
  if (error && /edited_at/.test(error.message)) {
    // SQL do histórico (091) ainda não rodou: salva a mudança mesmo assim
    delete update.edited_at
    ;({ data, error } = await supabase.from('goals').update(update).eq('id', id).select('*, clients(id, name)').single())
  }
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (Object.keys(changes).length) {
    await supabase.from('goal_edits').insert({ goal_id: id, changed_by: viewer.name, reason: reason || null, changes }).then(() => null, () => null)
  }
  return NextResponse.json(data)
}

// Histórico de mudanças da meta
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const viewer = await goalsViewer()
  if (!viewer) return NextResponse.json({ error: 'Faça login' }, { status: 401 })
  const db = createServiceClient()
  const { data: g } = await db.from('goals').select('scope').eq('id', id).maybeSingle()
  if (!g) return NextResponse.json([], { status: 404 })
  if (g.scope === 'interna' && !viewer.partner) return NextResponse.json({ error: 'Sem acesso' }, { status: 403 })
  if (!canAccessFdmc(viewer.role) && await isFdmcGoal(db, id)) return NextResponse.json({ error: 'Sem acesso' }, { status: 403 })
  const { data } = await db.from('goal_edits').select('id, changed_by, reason, changes, created_at').eq('goal_id', id).order('created_at', { ascending: false }).limit(50)
  return NextResponse.json(data ?? [])
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const viewer = await goalsViewer()
  if (!viewer?.partner) return NextResponse.json({ error: 'Só os sócios apagam metas.' }, { status: 403 })
  const db = createServiceClient()
  if (!canAccessFdmc(viewer.role) && await isFdmcGoal(db, id)) return NextResponse.json({ error: 'Sem acesso' }, { status: 403 })
  const { error } = await db.from('goals').delete().eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
