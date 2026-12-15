import { createServiceClient } from '@/lib/supabase/server'
import { sendPushToMembers } from '@/lib/push/send'

// Quem cuida dos ajustes de conteúdo: recebe o aviso na hora que alguém pede ajuste
const ADJUST_TEAM = ['julia', 'gabriel']

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()

// Push na hora para a Julia e o Gabriel quando um post volta para ajuste
// (pedido interno do Gustavo ou reprovação do cliente). Nunca derruba a rota que chamou.
export async function notifyContentAdjust(post: { id: string; title: string | null; clientName: string | null }, from: 'interno' | 'cliente', note: string | null) {
  try {
    const db = createServiceClient()
    const { data: members } = await db.from('members').select('id, name')
    const ids = (members ?? []).filter(m => ADJUST_TEAM.some(n => norm(String(m.name)).startsWith(n))).map(m => m.id as string)
    if (!ids.length) return
    const who = from === 'interno' ? 'Gustavo pediu ajuste' : `${post.clientName ?? 'Cliente'} reprovou`
    const title = `${who}: ${post.title || 'post sem título'}`
    const prefix = from === 'interno' && post.clientName ? `${post.clientName} · ` : ''
    const body = `${prefix}${note?.trim() ? note.trim().slice(0, 140) : 'Toque para ver o que ajustar.'}`
    await sendPushToMembers(ids, { title, body, url: `/conteudo?post=${post.id}`, tag: `content-adjust-${post.id}` })
  } catch (e) {
    console.error('notifyContentAdjust', e)
  }
}
