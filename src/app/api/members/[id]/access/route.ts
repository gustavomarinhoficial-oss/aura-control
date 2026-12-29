import { NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { getRole, isFinanceRestricted, ACCESS_PROFILES, accessOf, type AccessKey } from '@/lib/roles'

// Acesso ao Hub de cada pessoa da equipe: só os sócios convidam, reenviam ou tiram.
// O convite sai pelo próprio Supabase (e-mail), sem papel especial: a pessoa entra com acesso de equipe
// (sem financeiro, pipeline, valores nem configurações) e cai na tela de boas-vindas pra montar o perfil.

async function partnerOnly() {
  const { data: { user } } = await (await createClient()).auth.getUser()
  if (!user || isFinanceRestricted(getRole(user.user_metadata, user.app_metadata))) return NextResponse.json({ error: 'Só os sócios dão acesso ao Hub.' }, { status: 403 })
  return null
}
const migrationMsg = (m: string) => (/column .* does not exist|schema cache/i.test(m) ? 'Falta rodar o SQL do acesso (migration 089) no Supabase.' : m)

async function statusOf(userId: string | null) {
  if (!userId) return { status: 'sem_acesso' as const }
  const { data, error } = await createServiceClient().auth.admin.getUserById(userId)
  if (error || !data.user) return { status: 'sem_acesso' as const }
  return { status: data.user.last_sign_in_at ? 'ativo' as const : 'pendente' as const, email: data.user.email, last_sign_in_at: data.user.last_sign_in_at ?? null, access: accessOf(data.user.app_metadata) }
}

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await partnerOnly(); if (denied) return denied
  const { id } = await params
  const { data, error } = await createServiceClient().from('members').select('id, email, user_id').eq('id', id).single()
  if (error) return NextResponse.json({ error: migrationMsg(error.message) }, { status: 500 })
  return NextResponse.json({ email: data.email, ...(await statusOf(data.user_id)) })
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await partnerOnly(); if (denied) return denied
  const { id } = await params
  const body = await request.json().catch(() => ({}))
  const email = String(body.email ?? '').trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: 'E-mail inválido' }, { status: 400 })
  // função é obrigatória e nunca é sócio (sócios são só Gustavo, Gabriel e Thomas, definidos no código)
  const access = String(body.access ?? '') as AccessKey
  if (!(access in ACCESS_PROFILES)) return NextResponse.json({ error: 'Escolha a função da pessoa' }, { status: 400 })

  const db = createServiceClient()
  const { data: member, error } = await db.from('members').select('id, name, user_id').eq('id', id).single()
  if (error) return NextResponse.json({ error: migrationMsg(error.message) }, { status: 500 })

  // reenviar: convite ainda não aceito é refeito do zero (o Supabase não reenvia sozinho)
  if (member.user_id) {
    const st = await statusOf(member.user_id)
    if (st.status === 'ativo') return NextResponse.json({ error: 'Essa pessoa já entrou no Hub.' }, { status: 409 })
    if (st.status === 'pendente') await db.auth.admin.deleteUser(member.user_id)
  }

  const origin = request.headers.get('origin') ?? new URL(request.url).origin
  const { data, error: invErr } = await db.auth.admin.inviteUserByEmail(email, {
    redirectTo: `${origin}/boas-vindas`,
    data: { member_id: member.id, display_name: member.name, onboarding: 'pendente' },
  })
  if (invErr) {
    const msg = /already been registered|already registered|exists/i.test(invErr.message) ? 'Esse e-mail já tem login no Hub.' : invErr.message
    return NextResponse.json({ error: msg }, { status: 400 })
  }
  // a função fica no app_metadata: só o servidor grava, a pessoa não consegue mudar
  const { error: metaErr } = await db.auth.admin.updateUserById(data.user.id, { app_metadata: { access } })
  if (metaErr) { await db.auth.admin.deleteUser(data.user.id); return NextResponse.json({ error: metaErr.message }, { status: 500 }) }
  const { data: cur } = await db.from('members').select('job_title').eq('id', id).single()
  const job = cur?.job_title && !/s[óo]ci/i.test(cur.job_title) ? cur.job_title : ACCESS_PROFILES[access].job
  const { error: upErr } = await db.from('members').update({ email, user_id: data.user.id, job_title: job }).eq('id', id)
  if (upErr) return NextResponse.json({ error: migrationMsg(upErr.message) }, { status: 500 })
  return NextResponse.json({ status: 'pendente', email, access })
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await partnerOnly(); if (denied) return denied
  const { id } = await params
  const db = createServiceClient()
  const { data: member, error } = await db.from('members').select('user_id').eq('id', id).single()
  if (error) return NextResponse.json({ error: migrationMsg(error.message) }, { status: 500 })
  if (member.user_id) {
    const { data: u } = await db.auth.admin.getUserById(member.user_id)
    // nunca apaga login de sócio por aqui
    if (u?.user && !isFinanceRestricted(getRole(u.user.user_metadata, u.user.app_metadata))) return NextResponse.json({ error: 'Login de sócio não sai por aqui.' }, { status: 403 })
    const { error: delErr } = await db.auth.admin.deleteUser(member.user_id)
    if (delErr && !/not found/i.test(delErr.message)) return NextResponse.json({ error: delErr.message }, { status: 500 })
  }
  await db.from('members').update({ user_id: null }).eq('id', id)
  return NextResponse.json({ status: 'sem_acesso' })
}
