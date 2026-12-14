import { createServiceClient } from '@/lib/supabase/server'
import { sendPushToMembers } from '@/lib/push/send'
import { addDaysStr, fridayOf, todayBR } from '@/lib/tasks/due'
import { saveTaskReport } from '@/lib/tasks/report'

const PARTNERS = ['gustavo', 'gabriel', 'thomas']

// Toda sexta às 16h: guarda o relatório de segunda a sexta e avisa os sócios
export async function runWeeklyTaskReport() {
  const db = createServiceClient()
  const fim = fridayOf(todayBR())
  const inicio = addDaysStr(fim, -4)
  const r = await saveTaskReport(db, 'semanal', inicio, fim)

  const { data: members } = await db.from('members').select('id, name')
  const ids = (members ?? []).filter(m => PARTNERS.includes(String(m.name).trim().split(' ')[0].toLowerCase())).map(m => m.id as string)
  const s = r.data.resumo
  const dm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`
  const push = await sendPushToMembers(ids, {
    title: `Relatório de tarefas · ${dm(inicio)} a ${dm(fim)}`,
    body: `${s.concluidas} concluídas · ${s.atrasadas} atrasadas · ${s.aguardando_cliente} aguardando cliente. Toque para baixar.`,
    url: '/relatorios/tarefas',
    tag: `task-report-${fim}`,
  }).catch(e => ({ error: (e as Error).message }))
  return { id: r.id, inicio, fim, resumo: s, push }
}
