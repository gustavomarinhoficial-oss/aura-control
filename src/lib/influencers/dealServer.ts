import { createServiceClient } from '@/lib/supabase/server'
import { sendPushToMembers } from '@/lib/push/send'
import { firstName, igHandle, type InfluencerRow } from './contacts'

type DB = ReturnType<typeof createServiceClient>

export async function memberIds(db: DB, names: string[]) {
  const want = names.map(n => n.toLowerCase())
  const { data } = await db.from('members').select('id, name')
  return (data ?? []).filter(m => want.includes(firstName(m.name as string))).map(m => m.id as string)
}

// Vídeo chegou: avisa quem aprova (Gabriel e Julia). Pediu ajuste: avisa a Mariana.
export async function notifyContent(db: DB, row: InfluencerRow, kind: 'chegou' | 'ajuste' | 'aprovado') {
  const who = igHandle(row) ?? row.name
  const client = row.clients?.name ? ` · ${row.clients.name}` : ''
  const url = row.activation_id ? `/influenciadores?ativacao=${row.activation_id}` : '/influenciadores?tela=geral'
  const msg = {
    chegou: { to: ['Gabriel', 'Julia'], title: `Conteúdo para aprovar${client}`, body: `${who} mandou o vídeo. Confira antes de ir ao ar.` },
    ajuste: { to: ['Mariana'], title: `Pedir ajuste ao influenciador${client}`, body: `O conteúdo de ${who} precisa de ajuste. Veja o que mudar e fale com ele.` },
    aprovado: { to: ['Mariana'], title: `Conteúdo aprovado${client}`, body: `O vídeo de ${who} foi aprovado. Pode liberar a postagem.` },
  }[kind]
  const ids = await memberIds(db, msg.to)
  if (!ids.length) return
  await sendPushToMembers(ids, { title: msg.title, body: msg.body, url, tag: `influencer-content-${row.id}-${kind}` }).catch(() => {})
}
