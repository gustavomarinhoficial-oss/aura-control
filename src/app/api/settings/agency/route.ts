import { NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { getRole, isFinanceRestricted } from '@/lib/roles'

// Logo da agência: todo mundo logado lê; só os sócios trocam
export async function GET() {
  const { data } = await createServiceClient().from('hub_settings').select('value').eq('key', 'agency_logo').maybeSingle()
  return NextResponse.json({ logo_url: data?.value ?? null })
}

export async function PUT(request: Request) {
  const { data: { user } } = await (await createClient()).auth.getUser()
  if (!user || isFinanceRestricted(getRole(user.user_metadata, user.app_metadata))) return NextResponse.json({ error: 'Só os sócios trocam o logo.' }, { status: 403 })
  const { logo_url } = await request.json()
  const value = typeof logo_url === 'string' && logo_url.startsWith('http') ? logo_url : null
  const { error } = await createServiceClient().from('hub_settings').upsert({ key: 'agency_logo', value, updated_at: new Date().toISOString() })
  if (error) return NextResponse.json({ error: /hub_settings/.test(error.message) ? 'Falta rodar o SQL 084 no Supabase.' : error.message }, { status: 500 })
  return NextResponse.json({ logo_url: value })
}
