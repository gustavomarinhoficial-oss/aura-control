import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { findClientByShare } from '@/lib/shareSlug'
import { effectiveUnlockedMonth } from '@/lib/utils/contentUnlock'

// GET /api/public/content?token=X
// Retorna só os posts do cliente dono do token — nunca outros clientes,
// nunca dados internos (notas, responsável, métricas). Posts de meses
// futuros ainda não liberados ficam de fora (ver effectiveUnlockedMonth).
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const token = searchParams.get('token')
  if (!token) return NextResponse.json({ error: 'Token obrigatório' }, { status: 400 })

  const supabase = createServiceClient()

  const client = await findClientByShare<{ id: string; name: string; logo_url?: string | null; content_unlocked_month: string | null; content_approval_enabled: boolean; project_sharing_enabled: boolean }>(supabase, token, 'id, name, logo_url, content_unlocked_month, content_approval_enabled, project_sharing_enabled')
  if (!client) return NextResponse.json({ error: 'Link inválido' }, { status: 404 })

  const COLS = 'id, title, caption, platform, content_type, status, scheduled_date, scheduled_time, published_at, media_url, media_urls, rejection_reason, rejection_images, caption_edited_by_client, created_at'
  const fetchPosts = (cols: string) => supabase
    .from('content_posts')
    .select(cols)
    .eq('client_id', client.id)
    .order('scheduled_date', { ascending: true, nullsFirst: false })
  // cover_url = capa do vídeo (migration 055); sem a coluna ainda, segue sem ela
  let res = await fetchPosts(`${COLS}, cover_url, original_scheduled_date`)
  if (res.error) res = await fetchPosts(`${COLS}, cover_url`)
  if (res.error) res = await fetchPosts(COLS)
  const allPosts = res.data as unknown as { scheduled_date: string | null }[] | null
  const error = res.error

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const unlockedMonth = effectiveUnlockedMonth(client.content_unlocked_month)
  // O que ainda está na aprovação interna (Gustavo) não aparece para o cliente
  const visible = ((allPosts ?? []) as unknown as { scheduled_date: string | null; status: string }[]).filter(p => p.status !== 'aguardando_interna')
  const posts = visible.filter(p => !p.scheduled_date || p.scheduled_date.slice(0, 7) <= unlockedMonth)
  const hiddenCount = visible.length - posts.length

  return NextResponse.json({
    client: { id: client.id, name: client.name, logo_url: client.logo_url ?? null },
    posts,
    unlockedMonth,
    hiddenCount,
    canReview: client.content_approval_enabled === true,
    canViewSchedule: client.project_sharing_enabled === true,
  })
}
