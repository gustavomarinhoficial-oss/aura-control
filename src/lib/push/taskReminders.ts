import { createServiceClient } from '@/lib/supabase/server'
import { sendPushToMembers } from '@/lib/push/send'

// Avisos de tarefas no celular. Roda junto com os lembretes de reunião (a cada minuto) e nunca repete:
// cada aviso é reservado em task_reminders_sent antes de sair.
// - Resumo do dia, às 9h30: pra cada pessoa, as tarefas dela que vencem hoje, as atrasadas e as de amanhã.
// - Tarefa atrasada, uma vez só: a partir das 9h do dia seguinte ao prazo.
// - Prazo acabando: tarefa de hoje com horário avisa faltando 2h e faltando 1h.
// - Passou do horário: se a tarefa tem horário e não foi concluída até ele, avisa na hora (qualquer hora do dia), uma vez.
// - Aguardando cliente: no dia da data de retorno entra no resumo do dia ("cobrar o cliente"); não conta como atrasada.
// Tarefa sem ninguém marcado vai pros sócios. Tarefa fixa (sem prazo) não entra.
// Tocar no resumo abre a aba Tarefas já filtrada na pessoa que recebeu (?pessoa=).

const DIGEST_FROM = 9 * 60 + 30
const LATE_FROM = 9 * 60
const UNTIL = 21 * 60 // depois disso não manda mais nada no dia (se o agendador falhou de manhã)
const PARTNERS = ['gustavo', 'gabriel', 'thomas']

interface TaskRow {
  id: string
  title: string
  due_date: string
  due_time?: string | null
  follow_up_date?: string | null
  workspace: string | null
  clients: { name: string } | null
  task_assignees: { member_id: string }[] | null
}

function addDays(date: string, n: number): string {
  const d = new Date(date + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

const label = (t: TaskRow) => (t.clients?.name ? `${t.title} (${t.clients.name})` : t.title)
const list = (ts: TaskRow[], max = 3) => ts.slice(0, max).map(label).join(', ') + (ts.length > max ? ` e mais ${ts.length - max}` : '')

export async function sendTaskReminders(date: string, nowMin: number) {
  const db = createServiceClient()
  const tomorrow = addDays(date, 1)

  // abertas com prazo até amanhã (aguardando cliente fica de fora: não é atraso)
  const { data, error } = await db.from('tasks')
    .select('*, clients(name), task_assignees(member_id)')
    .in('status', ['pendente', 'em_andamento']).not('due_date', 'is', null).lte('due_date', tomorrow)
  if (error) return [{ error: error.message }]
  // modelos não geram aviso
  const tasks = ((data ?? []) as unknown as (TaskRow & { is_template?: boolean })[]).filter(t => !t.is_template)
  // aguardando cliente com retorno hoje (sem a coluna ainda, a consulta falha e segue sem elas)
  const { data: waitData } = await db.from('tasks')
    .select('*, clients(name), task_assignees(member_id)')
    .eq('status', 'aguardando_cliente').eq('follow_up_date', date)
  const waiting = ((waitData ?? []) as unknown as (TaskRow & { is_template?: boolean })[]).filter(t => !t.is_template)
  if (!tasks.length && !waiting.length) return []

  const { data: members } = await db.from('members').select('id, name')
  const firstNameOf = new Map((members ?? []).map(m => [m.id as string, String(m.name).trim().split(' ')[0]]))
  const partners = (members ?? []).filter(m => PARTNERS.includes(String(m.name).trim().split(' ')[0].toLowerCase())).map(m => m.id as string)
  const ownersOf = (t: TaskRow) => {
    const ids = (t.task_assignees ?? []).map(a => a.member_id)
    return ids.length ? ids : partners
  }

  // reserva o aviso; se a tabela não existe ou já foi enviado, não manda
  const claim = async (key: string) => {
    const { data: got, error: e } = await db.from('task_reminders_sent')
      .upsert({ reminder_key: key }, { onConflict: 'reminder_key', ignoreDuplicates: true }).select('reminder_key')
    return !e && !!got?.length
  }

  const out: { kind: string; to: string; sent: number }[] = []
  const urlOf = (t: TaskRow) => `${t.workspace === 'fdmc' ? '/fdmc/tarefas' : '/tarefas'}?task=${t.id}`

  // Prazo acabando (hoje, com horário): avisa faltando 2h e faltando 1h, uma vez cada
  for (const t of tasks.filter(t => t.due_date === date && t.due_time)) {
    const [h, m] = t.due_time!.split(':').map(Number)
    const left = h * 60 + m - nowMin
    if (left <= 0 || left > 120) continue
    const stage = left <= 60 ? '1h' : '2h'
    // se o de 1h já saiu, não manda o de 2h atrasado
    if (!(await claim(`soon${stage}|${t.id}|${t.due_date}|${t.due_time!.slice(0, 5)}`))) continue
    const falta = left >= 60 ? `${Math.floor(left / 60)}h${left % 60 ? String(left % 60).padStart(2, '0') : ''}` : `${left} min`
    const { sent } = await sendPushToMembers(ownersOf(t), {
      title: `⏰ Faltam ${falta} para o prazo`,
      body: `${label(t)} · vence às ${h}h${m ? String(m).padStart(2, '0') : ''}. Corre que dá tempo!`,
      url: urlOf(t),
      tag: `soon-${t.id}`,
    })
    out.push({ kind: `faltam_${stage}`, to: t.title, sent })
  }

  // Passou do horário (hoje), uma vez por tarefa, dia e horário
  for (const t of tasks.filter(t => t.due_date === date && t.due_time)) {
    const [h, m] = t.due_time!.split(':').map(Number)
    if (nowMin < h * 60 + m) continue
    if (!(await claim(`time|${t.id}|${t.due_date}|${t.due_time!.slice(0, 5)}`))) continue
    const { sent } = await sendPushToMembers(ownersOf(t), {
      title: 'Passou do horário da tarefa',
      body: `${label(t)} · era pra ${h}h${m ? String(m).padStart(2, '0') : ''} e ainda não foi concluída`,
      url: urlOf(t),
      tag: `time-${t.id}`,
    })
    out.push({ kind: 'horario', to: t.title, sent })
  }

  if (nowMin < LATE_FROM || nowMin > UNTIL) return out

  // Tarefa atrasada (uma vez por tarefa e prazo)
  for (const t of tasks.filter(t => t.due_date < date)) {
    if (!(await claim(`late|${t.id}|${t.due_date}`))) continue
    const days = Math.round((Date.parse(date) - Date.parse(t.due_date)) / 86_400_000)
    const { sent } = await sendPushToMembers(ownersOf(t), {
      title: 'Tarefa atrasada',
      body: `${label(t)} · prazo era ${days === 1 ? 'ontem' : `${t.due_date.slice(8, 10)}/${t.due_date.slice(5, 7)}`}`,
      url: urlOf(t),
      tag: `late-${t.id}`,
    })
    out.push({ kind: 'atrasada', to: t.title, sent })
  }

  // Resumo do dia, por pessoa
  if (nowMin >= DIGEST_FROM) {
    const byMember = new Map<string, TaskRow[]>()
    const waitByMember = new Map<string, TaskRow[]>()
    for (const t of tasks) for (const id of ownersOf(t)) byMember.set(id, [...(byMember.get(id) ?? []), t])
    for (const t of waiting) for (const id of ownersOf(t)) {
      waitByMember.set(id, [...(waitByMember.get(id) ?? []), t])
      if (!byMember.has(id)) byMember.set(id, [])
    }
    for (const [memberId, mine] of byMember) {
      const today = mine.filter(t => t.due_date === date)
      const late = mine.filter(t => t.due_date < date)
      const next = mine.filter(t => t.due_date === tomorrow)
      const followUp = waitByMember.get(memberId) ?? []
      if (!today.length && !late.length && !next.length && !followUp.length) continue
      if (!(await claim(`digest|${date}|${memberId}`))) continue
      const parts = [
        today.length && `Hoje: ${list(today)}`,
        late.length && `Atrasada${late.length > 1 ? 's' : ''}: ${list(late, 2)}`,
        followUp.length && `Cobrar o cliente: ${list(followUp, 2)}`,
        next.length && `Amanhã: ${list(next, 2)}`,
      ].filter(Boolean)
      const pessoa = firstNameOf.get(memberId)
      const { sent } = await sendPushToMembers([memberId], {
        title: today.length
          ? `${today.length} tarefa${today.length > 1 ? 's' : ''} pra hoje${late.length ? ` · ${late.length} atrasada${late.length > 1 ? 's' : ''}` : ''}`
          : late.length ? `${late.length} tarefa${late.length > 1 ? 's' : ''} atrasada${late.length > 1 ? 's' : ''}`
          : followUp.length ? `Cobrar ${followUp.length > 1 ? `${followUp.length} clientes` : 'o cliente'} hoje` : 'Tarefas de amanhã',
        body: parts.join(' · '),
        url: pessoa ? `/tarefas?pessoa=${encodeURIComponent(pessoa)}` : '/tarefas',
        tag: `digest-${date}`,
      })
      out.push({ kind: 'resumo', to: memberId, sent })
    }
  }
  return out
}
