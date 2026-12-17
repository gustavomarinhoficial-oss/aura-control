import { createServiceClient } from '@/lib/supabase/server'
import { sendPushToMembers } from '@/lib/push/send'
import { firstName } from '@/lib/influencers/contacts'

// A partir das 9h: quem passou do prazo de resposta vira "sem resposta" sozinho e a Mariana recebe um aviso.
// O update já é a trava: cada contato só muda (e só entra num aviso) uma vez.
export async function markNoResponse(date: string, nowMin: number) {
  if (nowMin < 9 * 60) return null
  const db = createServiceClient()
  const { data, error } = await db.from('influencers')
    .update({ status: 'sem_resposta', no_response_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq('status', 'a_contatar')
    .lt('response_due', date)
    .select('id, name, instagram, clients(name)')
  if (error) return /response_due|no_response_at|status_check/.test(error.message) ? { pendingMigration: true } : { error: error.message }
  const rows = (data ?? []) as unknown as { id: string; name: string; instagram: string | null; clients: { name: string } | null }[]
  if (!rows.length) return { marked: 0 }

  const { data: members } = await db.from('members').select('id, name')
  const mariana = (members ?? []).filter(m => firstName(m.name as string) === 'mariana').map(m => m.id as string)
  const n = rows.length
  const names = rows.slice(0, 5).map(r => `${r.name}${r.clients?.name ? ` (${r.clients.name})` : ''}`).join(', ')
  const { sent } = mariana.length ? await sendPushToMembers(mariana, {
    title: `${n} influenciador${n > 1 ? 'es' : ''} sem resposta`,
    body: `Passou o prazo de 72h: ${names}${n > 5 ? ` e mais ${n - 5}` : ''}. Toque para ver.`,
    url: '/influenciadores?tela=geral',
    tag: `influencers-no-response-${date}-${rows[0].id}`,
  }) : { sent: 0 }
  return { marked: n, sent }
}
