import { createServiceClient } from '@/lib/supabase/server'
import { sendPushToMembers } from '@/lib/push/send'
import { addDays, igHandle, type InfluencerRow } from './contacts'
import { isContentLate, isDealMigrationError } from './deals'
import { memberIds } from './dealServer'

// A partir das 9h, uma vez por data: avisa a Mariana na véspera da postagem e quando o vídeo não chegou no prazo.
// As colunas post_eve_notified / content_late_notified guardam a data já avisada (se a data mudar, avisa de novo).
export async function dealReminders(date: string, nowMin: number) {
  if (nowMin < 9 * 60) return null
  const db = createServiceClient()
  const tomorrow = addDays(date, 1)
  const cols = 'id, name, instagram, activation_id, post_date, post_time, content_due, content_url, content_status, post_eve_notified, content_late_notified, clients(name)'
  const [eve, late] = await Promise.all([
    db.from('influencers').select(cols).eq('post_date', tomorrow).not('activation_id', 'is', null),
    db.from('influencers').select(cols).lt('content_due', date).is('content_url', null).not('activation_id', 'is', null),
  ])
  const err = eve.error ?? late.error
  if (err) return isDealMigrationError(err.message) ? { pendingMigration: true } : { error: err.message }

  type R = InfluencerRow & { post_eve_notified: string | null; content_late_notified: string | null }
  const eveRows = ((eve.data ?? []) as unknown as R[]).filter(r => r.post_eve_notified !== r.post_date && r.content_status !== 'publicado')
  const lateRows = ((late.data ?? []) as unknown as R[]).filter(r => isContentLate(r, date) && r.content_late_notified !== r.content_due)
  if (!eveRows.length && !lateRows.length) return { eve: 0, late: 0 }

  const mariana = await memberIds(db, ['Mariana'])
  const label = (r: R) => `${igHandle(r) ?? r.name}${r.clients?.name ? ` (${r.clients.name})` : ''}`
  const url = (r: R) => `/influenciadores?ativacao=${r.activation_id}`
  for (const r of eveRows) {
    await db.from('influencers').update({ post_eve_notified: r.post_date }).eq('id', r.id)
    if (mariana.length) await sendPushToMembers(mariana, {
      title: 'Postagem amanhã',
      body: `${label(r)} posta amanhã${r.post_time ? ` às ${r.post_time}` : ''}. ${r.content_status === 'aprovado' ? 'O vídeo já está aprovado.' : 'Confira se o vídeo já foi aprovado.'}`,
      url: url(r), tag: `influencer-eve-${r.id}-${r.post_date}`,
    }).catch(() => {})
  }
  for (const r of lateRows) {
    await db.from('influencers').update({ content_late_notified: r.content_due }).eq('id', r.id)
    if (mariana.length) await sendPushToMembers(mariana, {
      title: 'Conteúdo atrasado',
      body: `O vídeo de ${label(r)} devia ter chegado até ${r.content_due!.slice(8, 10)}/${r.content_due!.slice(5, 7)}. Cobre o influenciador.`,
      url: url(r), tag: `influencer-late-${r.id}-${r.content_due}`,
    }).catch(() => {})
  }
  return { eve: eveRows.length, late: lateRows.length }
}
