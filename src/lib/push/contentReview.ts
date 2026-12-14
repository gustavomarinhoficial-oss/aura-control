import { createServiceClient } from '@/lib/supabase/server'
import { sendPushToMembers } from '@/lib/push/send'
import { INTERNAL_STATUS } from '@/lib/content/internalReview'

// Um aviso só por dia, às 16h, para o Gustavo: quantos posts esperam a aprovação interna, por empresa.
const FROM = 16 * 60
const UNTIL = 17 * 60

export async function sendContentReviewDigest(date: string, nowMin: number) {
  if (nowMin < FROM || nowMin >= UNTIL) return null
  const db = createServiceClient()
  const { data, error } = await db.from('content_posts').select('id, client_id, updated_at, created_at, clients(name)').eq('status', INTERNAL_STATUS)
  if (error) return { error: error.message }
  const posts = (data ?? []) as unknown as { id: string; updated_at: string | null; created_at: string; clients: { name: string } | null }[]
  if (!posts.length) return { posts: 0 }

  const { data: members } = await db.from('members').select('id, name')
  const gustavo = (members ?? []).find(m => String(m.name).trim().toLowerCase().startsWith('gustavo'))
  if (!gustavo) return { error: 'Gustavo não encontrado em members' }

  const { data: got, error: claimErr } = await db.from('task_reminders_sent')
    .upsert({ reminder_key: `content-review|${date}` }, { onConflict: 'reminder_key', ignoreDuplicates: true }).select('reminder_key')
  if (claimErr || !got?.length) return { already: true }

  const byClient = new Map<string, number>()
  for (const p of posts) {
    const name = p.clients?.name ?? 'OWL Creative Club'
    byClient.set(name, (byClient.get(name) ?? 0) + 1)
  }
  const brDate = (iso: string | null) => iso ? new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }) : ''
  const today = posts.filter(p => brDate(p.updated_at ?? p.created_at) === date).length
  const list = [...byClient.entries()].sort((a, b) => b[1] - a[1]).map(([n, c]) => `${n} ${c}`).join(' · ')
  const n = posts.length
  const { sent } = await sendPushToMembers([gustavo.id as string], {
    title: `${n} post${n > 1 ? 's' : ''} para você aprovar`,
    body: `${list}${today ? ` — ${today} novo${today > 1 ? 's' : ''} hoje` : ''}`,
    url: '/conteudo?interna=1',
    tag: `content-review-${date}`,
  })
  return { posts: n, sent }
}
