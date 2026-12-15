import { NextResponse } from 'next/server'
import { Resend } from 'resend'
import { createServiceClient } from '@/lib/supabase/server'
import { findClientByShare } from '@/lib/shareSlug'
import { notifyContentAdjust } from '@/lib/push/contentAdjust'

const ALLOWED_STATUSES = ['aprovado', 'reprovado']
const ALERT_SETTINGS_ID = '00000000-0000-0000-0000-000000000001'

const PUBLIC_SELECT = 'id, title, caption, platform, content_type, status, scheduled_date, scheduled_time, published_at, media_url, media_urls, rejection_reason, rejection_images, caption_edited_by_client, created_at'

async function notifyTeam(clientName: string, post: { title: string; platform: string; status: string; rejection_reason: string | null; rejection_images: string[] | null }) {
  try {
    const supabase = createServiceClient()
    const { data: settings } = await supabase
      .from('alert_settings')
      .select('email_enabled, email_addresses')
      .eq('id', ALERT_SETTINGS_ID)
      .single()

    if (!settings?.email_enabled || !settings.email_addresses?.length || !process.env.RESEND_API_KEY) return

    const approved = post.status === 'aprovado'
    const subject = `${approved ? '✅' : '❌'} ${clientName} ${approved ? 'aprovou' : 'reprovou'} um post — ${post.title}`
    const imagesCount = post.rejection_images?.length ?? 0

    const html = `
      <div style="font-family:Inter,sans-serif;background:#111;color:#f0f0f0;padding:24px;border-radius:12px;max-width:600px;">
        <h2 style="color:${approved ? '#22c55e' : '#ef4444'};margin-bottom:12px;">${approved ? 'Post aprovado' : 'Post reprovado'}</h2>
        <p style="margin:6px 0;font-size:14px;"><strong>Cliente:</strong> ${clientName}</p>
        <p style="margin:6px 0;font-size:14px;"><strong>Post:</strong> ${post.title}</p>
        <p style="margin:6px 0;font-size:14px;"><strong>Plataforma:</strong> ${post.platform}</p>
        ${!approved && post.rejection_reason ? `<p style="margin:16px 0 6px;font-size:14px;"><strong>Motivo:</strong> ${post.rejection_reason}</p>` : ''}
        ${!approved && imagesCount > 0 ? `<p style="margin:6px 0;font-size:13px;color:#aaa;">${imagesCount} imagem${imagesCount !== 1 ? 'ns' : ''} anexada${imagesCount !== 1 ? 's' : ''} pelo cliente — ver na Central de Conteúdo.</p>` : ''}
        <p style="margin-top:24px;font-size:12px;color:#666;">Enviado automaticamente pelo OWL Hub</p>
      </div>`

    const resend = new Resend(process.env.RESEND_API_KEY)
    await resend.emails.send({
      from: process.env.RESEND_FROM_EMAIL ?? 'alertas@aura.com.br',
      to: settings.email_addresses,
      subject,
      html,
    })
  } catch {
    // Notificação é best-effort — nunca deve derrubar a aprovação/reprovação em si
  }
}

// PATCH /api/public/content/[id]  { token, status?, reason?, images?, caption? }
// Aprova/reprova e/ou edita a legenda — só se o post pertencer mesmo ao
// cliente do token. Reprovar exige motivo (não vazio) — fica salvo pra
// equipe ver no interno, junto com os prints (images) que o cliente quiser
// anexar. Editar a legenda marca caption_edited_by_client, pra equipe saber
// que precisa copiar a versão ajustada (não a original) na hora de postar.
// Nenhum outro campo (título, cliente etc) pode ser alterado por aqui.
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const body = await request.json()
  const token = body.token as string | undefined
  const status = body.status as string | undefined
  const reason = (body.reason as string | undefined)?.trim()
  const images = Array.isArray(body.images) ? body.images.filter((u: unknown) => typeof u === 'string') : []
  const caption = typeof body.caption === 'string' ? body.caption : undefined

  if (!token) return NextResponse.json({ error: 'Token obrigatório' }, { status: 400 })
  if (status !== undefined && !ALLOWED_STATUSES.includes(status)) {
    return NextResponse.json({ error: 'Status inválido' }, { status: 400 })
  }
  if (status === undefined && caption === undefined) {
    return NextResponse.json({ error: 'Nada para atualizar' }, { status: 400 })
  }
  if (status === 'reprovado' && !reason) {
    return NextResponse.json({ error: 'Informe o motivo da reprovação' }, { status: 400 })
  }

  const supabase = createServiceClient()

  const client = await findClientByShare<{ id: string; name: string; content_approval_enabled: boolean }>(supabase, String(token), 'id, name, content_approval_enabled')
  if (!client) return NextResponse.json({ error: 'Link inválido' }, { status: 404 })
  if (!client.content_approval_enabled) {
    return NextResponse.json({ error: 'Aprovação/reprovação não está disponível pra esse cliente' }, { status: 403 })
  }

  const { data: post } = await supabase.from('content_posts').select('id, client_id, status').eq('id', id).maybeSingle()
  if (!post || post.client_id !== client.id || post.status === 'aguardando_interna') {
    return NextResponse.json({ error: 'Post não encontrado' }, { status: 404 })
  }

  const update: Record<string, unknown> = { updated_at: new Date().toISOString() }
  if (status !== undefined) {
    update.status = status
    update.rejection_reason = status === 'reprovado' ? reason : null
    update.rejection_images = status === 'reprovado' && images.length > 0 ? images : null
  }
  if (caption !== undefined) {
    update.caption = caption
    update.caption_edited_by_client = true
  }

  const { data: updated, error } = await supabase
    .from('content_posts')
    .update(update)
    .eq('id', id)
    .select(PUBLIC_SELECT)
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // Vercel pode congelar a função assim que a resposta é enviada, então
  // espera o e-mail (best-effort, com try/catch próprio) antes de responder.
  // Só notifica em aprovação/reprovação — editar legenda sozinho não dispara e-mail.
  if (status !== undefined) await notifyTeam(client.name, updated)
  if (status === 'reprovado') await notifyContentAdjust({ id: updated.id, title: updated.title, clientName: client.name }, 'cliente', updated.rejection_reason)

  return NextResponse.json(updated)
}
