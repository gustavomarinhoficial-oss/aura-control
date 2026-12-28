import { createServiceClient } from '@/lib/supabase/server'

type DB = ReturnType<typeof createServiceClient>

// Quem cuida do Pipeline hoje (recebe os avisos e entra como participante das reuniões marcadas)
export const PIPELINE_OWNER = 'thomas'

export async function pipelineOwnerIds(db: DB): Promise<string[]> {
  const { data } = await db.from('members').select('id, name')
  return (data ?? []).filter(m => String(m.name ?? '').trim().toLowerCase().startsWith(PIPELINE_OWNER)).map(m => m.id as string)
}

function brParts(iso: string) {
  const d = new Date(iso)
  return {
    date: d.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }),
    time: d.toLocaleTimeString('en-GB', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }),
  }
}

// Marcou (ou mudou) a data da reunião no negócio: cria/atualiza a reunião na aba Reuniões.
// Tirou a data: a reunião é cancelada. Devolve o meeting_id para guardar no lead.
export async function syncLeadMeeting(db: DB, lead: { id: string; company_name: string; meeting_id?: string | null }, meetingAt: string | null): Promise<string | null> {
  if (!meetingAt) {
    if (lead.meeting_id) await db.from('meetings').update({ status: 'cancelada' }).eq('id', lead.meeting_id)
    return null
  }
  const { date, time } = brParts(meetingAt)
  const [h, m] = time.split(':').map(Number)
  const end = `${String(Math.min(23, h + 1)).padStart(2, '0')}:${String(m).padStart(2, '0')}`
  if (lead.meeting_id) {
    const { data } = await db.from('meetings').update({ meeting_date: date, start_time: time, end_time: end, status: 'agendada' }).eq('id', lead.meeting_id).select('id').maybeSingle()
    if (data) return data.id as string
  }
  const { data: meeting, error } = await db.from('meetings').insert({
    title: `Reunião · ${lead.company_name}`, type: 'reuniao', lead_id: lead.id, meeting_date: date, start_time: time, end_time: end,
    status: 'agendada', workspace: 'owl', notes: 'Marcada pelo Pipeline',
  }).select('id').single()
  if (error || !meeting) return null
  const owners = await pipelineOwnerIds(db)
  if (owners.length) await db.from('meeting_attendees').insert(owners.map(member_id => ({ meeting_id: meeting.id, member_id })))
  return meeting.id as string
}
