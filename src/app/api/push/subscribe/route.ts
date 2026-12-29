import { NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { getRole, ROLE_NAME, isFinanceRestricted } from '@/lib/roles'

// Descobre qual membro da equipe é essa pessoa: sócios pelo papel; os demais pelo cartão ligado ao login (user_id).
// Escolher outra pessoa na tela só vale para sócio — ninguém se inscreve para receber os avisos de outro.
async function resolveMember(user: { id: string; user_metadata?: Record<string, unknown>; app_metadata?: Record<string, unknown> }, memberId?: string) {
  const db = createServiceClient()
  const { data: members } = await db.from('members').select('id, name, user_id').order('name')
  const list = (members ?? []) as { id: string; name: string; user_id: string | null }[]
  const role = getRole(user.user_metadata, user.app_metadata)
  const partner = !isFinanceRestricted(role)
  const pub = list.map(({ id, name }) => ({ id, name }))
  const linked = list.find(m => m.user_id === user.id)
  if (linked) return { id: linked.id, members: pub }
  const name = ROLE_NAME[role]
  const match = name ? list.find(m => m.name.toLowerCase() === name.toLowerCase()) : undefined
  if (match) return { id: match.id, members: pub }
  if (partner && memberId && list.some(m => m.id === memberId)) return { id: memberId, members: pub }
  return { id: null, members: partner ? pub : [] }
}

// GET → este aparelho já está cadastrado? (?endpoint=...)
export async function GET(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const endpoint = new URL(request.url).searchParams.get('endpoint')
  if (!endpoint) return NextResponse.json({ subscribed: false })
  const { data } = await createServiceClient().from('push_subscriptions').select('id').eq('endpoint', endpoint).maybeSingle()
  return NextResponse.json({ subscribed: !!data })
}

// POST { subscription, member_id? } → ativa as notificações neste aparelho
export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await request.json().catch(() => ({}))
  const sub = body.subscription
  if (!sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth) return NextResponse.json({ error: 'Inscrição inválida' }, { status: 400 })

  const { id: memberId, members } = await resolveMember(user, body.member_id)
  if (!memberId) return NextResponse.json({ needsMember: true, members }, { status: 409 })

  const { error } = await createServiceClient().from('push_subscriptions').upsert({
    endpoint: sub.endpoint,
    p256dh: sub.keys.p256dh,
    auth: sub.keys.auth,
    member_id: memberId,
    user_agent: (request.headers.get('user-agent') ?? '').slice(0, 200),
  }, { onConflict: 'endpoint' })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}

// DELETE { endpoint } → desativa neste aparelho
export async function DELETE(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = await request.json().catch(() => ({}))
  if (body.endpoint) await createServiceClient().from('push_subscriptions').delete().eq('endpoint', body.endpoint)
  return NextResponse.json({ ok: true })
}
