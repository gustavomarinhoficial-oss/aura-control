import { createServiceClient } from '@/lib/supabase/server'
import { sendPushToMembers } from '@/lib/push/send'
import { pipelineOwnerIds } from '@/lib/pipeline/meetingSync'
import { currentStep } from '@/lib/pipeline/outboundPlaybook'
import { STALE_DAYS } from '@/lib/pipeline/funnels'

type DB = ReturnType<typeof createServiceClient>

interface LeadRow {
  id: string; company_name: string; stage: string; status: string | null
  cadence_step: number | null; cadence_started_at: string | null; meeting_at: string | null; created_at: string
}

// Reserva o aviso: se a chave já existe, outro disparo já mandou
async function claim(db: DB, key: string): Promise<boolean> {
  const { data } = await db.from('lead_reminders_sent').upsert({ reminder_key: key }, { onConflict: 'reminder_key', ignoreDuplicates: true }).select('reminder_key')
  return !!data && data.length > 0
}

const fmtMeeting = (iso: string) => new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

// Roda a cada minuto (junto com os lembretes de reunião):
// 1) 48h, 24h e 1h antes da reunião marcada no negócio: avisa quem cuida do Pipeline para mandar o lembrete ao lead
// 2) às 9h: resumo da cadência (passos de hoje, atrasados e negócios parados)
export async function sendPipelineReminders(date: string, nowMin: number) {
  const db = createServiceClient()
  const { data, error } = await db.from('leads')
    .select('id, company_name, stage, status, cadence_step, cadence_started_at, meeting_at, created_at')
    .eq('status', 'aberto')
  if (error) return /status|meeting_at/.test(error.message) ? { pendingMigration: true } : { error: error.message }
  const leads = (data ?? []) as LeadRow[]
  let owners: string[] | null = null
  const getOwners = async () => (owners ??= await pipelineOwnerIds(db))
  const out: { lembretes: string[]; resumo?: unknown } = { lembretes: [] }

  // 1) Lembretes da reunião
  const now = Date.now()
  for (const l of leads) {
    if (!l.meeting_at) continue
    const diff = (new Date(l.meeting_at).getTime() - now) / 60000 // minutos até a reunião
    const kind = diff <= 48 * 60 && diff > 47 * 60 ? '48h' : diff <= 24 * 60 && diff > 23 * 60 ? '24h' : diff <= 60 && diff > 0 ? '1h' : null
    if (!kind) continue
    if (!(await claim(db, `lead-meet|${l.id}|${l.meeting_at}|${kind}`))) continue
    const ids = await getOwners()
    if (!ids.length) continue
    await sendPushToMembers(ids, {
      title: `Reunião em ${kind === '1h' ? '1 hora' : kind}: ${l.company_name}`,
      body: `${fmtMeeting(l.meeting_at)}. Mande a mensagem de lembrete ${kind === '1h' ? 'com o link da reunião' : 'para o lead'}. Toque para abrir.`,
      url: `/pipeline?negocio=${l.id}`,
      tag: `lead-meet-${l.id}-${kind}`,
    })
    out.lembretes.push(`${l.company_name} (${kind})`)
  }

  // 2) Resumo diário da cadência, às 9h
  if (nowMin >= 9 * 60 && nowMin < 9 * 60 + 30) {
    let hoje = 0, atrasados = 0, parados = 0
    const nomesAtrasados: string[] = []
    for (const l of leads) {
      const cs = currentStep(l.stage, l.cadence_step, l.cadence_started_at, l.meeting_at, date)
      if (cs && !cs.done && cs.due) {
        if (cs.due < date) { atrasados++; nomesAtrasados.push(l.company_name) }
        else if (cs.due === date) hoje++
      }
      const since = (l.cadence_started_at || l.created_at).slice(0, 10)
      if ((new Date(date).getTime() - new Date(since).getTime()) / 86400000 > STALE_DAYS) parados++
    }
    if ((hoje || atrasados) && (await claim(db, `pipeline-digest|${date}`))) {
      const ids = await getOwners()
      const partes = [hoje && `${hoje} passo${hoje > 1 ? 's' : ''} para hoje`, atrasados && `${atrasados} atrasado${atrasados > 1 ? 's' : ''}`, parados && `${parados} parado${parados > 1 ? 's' : ''} há mais de ${STALE_DAYS} dias`].filter(Boolean)
      const { sent } = ids.length ? await sendPushToMembers(ids, {
        title: 'Cadência do Pipeline',
        body: `${partes.join(' · ')}.${nomesAtrasados.length ? ` Atrasados: ${nomesAtrasados.slice(0, 3).join(', ')}${nomesAtrasados.length > 3 ? '…' : ''}` : ''}`,
        url: '/pipeline',
        tag: `pipeline-digest-${date}`,
      }) : { sent: 0 }
      out.resumo = { hoje, atrasados, parados, sent }
    }
  }
  return out
}
