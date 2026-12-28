import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { isInternalMigrationError, INTERNAL_MIGRATION_ERROR } from '@/lib/content/internalReview'

export async function GET(request: Request) {
  const supabase = createServiceClient()
  const { searchParams } = new URL(request.url)
  const clientId = searchParams.get('client_id')

  let query = supabase
    .from('content_posts')
    .select('*, clients(id, name)')
    .order('scheduled_date', { ascending: false, nullsFirst: false })

  if (clientId) query = query.eq('client_id', clientId)
  const status = searchParams.get('status')
  if (status) query = query.eq('status', status)

  const { data, error } = await query
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}

export async function POST(request: Request) {
  const supabase = createServiceClient()
  const body = await request.json()

  const row: Record<string, unknown> = {
      client_id:      body.client_id,
      title:          body.title,
      caption:        body.caption || null,
      platform:       body.platform || 'instagram',
      content_type:   body.content_type || null,
      status:         body.status || 'em_criacao',
      scheduled_date: body.scheduled_date || null,
      scheduled_time: body.scheduled_time || null,
      published_at:   body.published_at || null,
      responsible:    body.responsible || null,
      result:         body.result ?? {},
      notes:          body.notes || null,
      media_url:      body.media_url || null,
      media_urls:     body.media_urls ?? [],
  }
  if (Array.isArray(body.platforms) && body.platforms.length) row.platforms = body.platforms
  let { data, error } = await supabase.from('content_posts').insert(row).select('*, clients(id, name)').single()
  // sem a coluna platforms (migration 081 ainda não rodou): cria sem ela
  if (error && /platforms/.test(error.message)) {
    delete row.platforms
    ;({ data, error } = await supabase.from('content_posts').insert(row).select('*, clients(id, name)').single())
  }

  if (error) return NextResponse.json({ error: isInternalMigrationError(error.message) ? INTERNAL_MIGRATION_ERROR : error.message }, { status: 500 })
  return NextResponse.json(data, { status: 201 })
}
