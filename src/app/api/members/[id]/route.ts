import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { whoCalls } from '@/lib/auth/who'

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const supabase = createServiceClient()
  const { id } = await params
  // sócio edita qualquer pessoa; os demais, só o próprio cadastro
  const { user, partner } = await whoCalls()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!partner) {
    const { data: own } = await supabase.from('members').select('user_id').eq('id', id).maybeSingle()
    if (!own || own.user_id !== user.id) return NextResponse.json({ error: 'Você só pode editar o seu próprio perfil.' }, { status: 403 })
  }
  const body = await request.json().catch(() => ({}))
  const update: Record<string, unknown> = {}
  if (typeof body.name === 'string' && body.name.trim()) update.name = body.name.trim()
  if (typeof body.initials === 'string' && body.initials.trim()) update.initials = body.initials.trim()
  if (typeof body.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(body.color)) update.color = body.color
  if (body.avatar_url !== undefined) update.avatar_url = typeof body.avatar_url === 'string' && body.avatar_url ? body.avatar_url : null
  // perfil (página /perfil): textos livres curtos
  const TEXT: [string, number][] = [['job_title', 60], ['team', 60], ['nickname', 30], ['bio', 120], ['status_message', 80], ['cover_url', 500], ['avatar_icon', 30]]
  for (const [k, max] of TEXT) if (body[k] !== undefined) update[k] = typeof body[k] === 'string' && body[k].trim() ? String(body[k]).trim().slice(0, max) : null
  if (['disponivel', 'ocupado', 'reuniao', 'ausente', 'ferias'].includes(body.presence)) update.presence = body.presence
  // "Sócio" como cargo é só dos sócios: ninguém mais escolhe isso para si ou para outra pessoa
  if (!partner && typeof update.job_title === 'string' && /s[óo0]c[i1]|partner|ceo|founder|dono/i.test(update.job_title.normalize('NFKD'))) return NextResponse.json({ error: 'Esse cargo é só dos sócios.' }, { status: 403 })
  if (Object.keys(update).length === 0) return NextResponse.json({ error: 'Nada para atualizar' }, { status: 400 })
  const { data, error } = await supabase.from('members').update(update).eq('id', id).select().single()
  if (error) return NextResponse.json({ error: /column .* does not exist|schema cache/i.test(error.message) ? 'Falta rodar o SQL do perfil (migration 088) no Supabase.' : error.message }, { status: 500 })
  return NextResponse.json(data)
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await whoCalls()).partner) return NextResponse.json({ error: 'Só os sócios tiram pessoas da equipe.' }, { status: 403 })
  const supabase = createServiceClient()
  const { id } = await params
  const { error } = await supabase.from('members').delete().eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return new NextResponse(null, { status: 204 })
}
