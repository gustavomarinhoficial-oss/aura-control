import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { whoCalls } from '@/lib/auth/who'

export async function GET() {
  const supabase = createServiceClient()
  const { data, error } = await supabase.from('members').select('*').order('name')
  if (error) return NextResponse.json([]) // tabela pode não existir ainda
  // e-mail de login só os sócios veem
  if (!(await whoCalls()).partner) return NextResponse.json((data ?? []).map(({ email: _e, ...m }) => m))
  return NextResponse.json(data)
}

export async function POST(request: Request) {
  if (!(await whoCalls()).partner) return NextResponse.json({ error: 'Só os sócios adicionam pessoas.' }, { status: 403 })
  const supabase = createServiceClient()
  const body = await request.json()
  const { data, error } = await supabase
    .from('members')
    .insert({ name: body.name, initials: body.initials, color: body.color ?? '#efefef' })
    .select()
    .single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data, { status: 201 })
}
