import { NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { getRole, isFinanceRestricted } from '@/lib/roles'

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const supabase = createServiceClient()
  const { id } = await params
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
  if (typeof update.job_title === 'string' && /s[óo]ci/i.test(update.job_title)) {
    const { data: { user } } = await (await createClient()).auth.getUser()
    if (!user || isFinanceRestricted(getRole(user.user_metadata, user.app_metadata))) return NextResponse.json({ error: 'Esse cargo é só dos sócios.' }, { status: 403 })
  }
  if (Object.keys(update).length === 0) return NextResponse.json({ error: 'Nada para atualizar' }, { status: 400 })
  const { data, error } = await supabase.from('members').update(update).eq('id', id).select().single()
  if (error) return NextResponse.json({ error: /column .* does not exist|schema cache/i.test(error.message) ? 'Falta rodar o SQL do perfil (migration 088) no Supabase.' : error.message }, { status: 500 })
  return NextResponse.json(data)
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const supabase = createServiceClient()
  const { id } = await params
  const { error } = await supabase.from('members').delete().eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return new NextResponse(null, { status: 204 })
}
