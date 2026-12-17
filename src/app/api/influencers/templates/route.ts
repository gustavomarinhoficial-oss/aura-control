import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { DEFAULT_TEMPLATES, isActivationMigrationError, ACTIVATION_MIGRATION_ERROR, type Template } from '@/lib/influencers/activations'
import { whoName } from '@/lib/influencers/who'

// Mensagens-padrão: o texto salvo pela equipe ou, se ninguém mexeu, o texto inicial
export async function GET() {
  const db = createServiceClient()
  const { data } = await db.from('influencer_message_templates').select('*')
  const saved = new Map((data ?? []).map(t => [t.key as string, t]))
  const list: Template[] = DEFAULT_TEMPLATES.map(d => {
    const s = saved.get(d.key)
    return s ? { ...d, body: s.body as string, updated_by: s.updated_by as string | null, updated_at: s.updated_at as string } : d
  })
  return NextResponse.json(list)
}

export async function PUT(request: Request) {
  const db = createServiceClient()
  const body = await request.json()
  const def = DEFAULT_TEMPLATES.find(t => t.key === body.key)
  if (!def) return NextResponse.json({ error: 'Mensagem inválida.' }, { status: 400 })
  // restaurar o texto inicial
  if (body.reset) {
    const { error } = await db.from('influencer_message_templates').delete().eq('key', def.key)
    if (error) return NextResponse.json({ error: isActivationMigrationError(error.message) ? ACTIVATION_MIGRATION_ERROR : error.message }, { status: 500 })
    return NextResponse.json(def)
  }
  const text = typeof body.body === 'string' ? body.body.trim() : ''
  if (!text) return NextResponse.json({ error: 'A mensagem não pode ficar vazia.' }, { status: 400 })
  const by = await whoName()
  const { data, error } = await db.from('influencer_message_templates')
    .upsert({ key: def.key, title: def.title, body: text.slice(0, 5000), updated_by: by, updated_at: new Date().toISOString() })
    .select('*').single()
  if (error) return NextResponse.json({ error: isActivationMigrationError(error.message) ? ACTIVATION_MIGRATION_ERROR : error.message }, { status: 500 })
  return NextResponse.json({ ...def, body: data.body, updated_by: data.updated_by, updated_at: data.updated_at })
}
