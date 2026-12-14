// Regras de prazo das tarefas (usadas pelas telas, pela API e pelo conector do Claude).

export type DueKind = 'fixa' | 'ate_sexta'
export interface DueChange { old_date: string | null; new_date: string | null; changed_by: string | null; reason: string | null; changed_at: string }

export const todayBR = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })

export function addDaysStr(date: string, n: number): string {
  const d = new Date(date + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

// Sexta da semana de "date" (sábado e domingo vão para a sexta seguinte)
export function fridayOf(date: string): string {
  const dow = new Date(date + 'T12:00:00Z').getUTCDay() // 0 = domingo
  const toFri = dow === 6 ? 6 : dow === 0 ? 5 : 5 - dow
  return addDaysStr(date, toFri)
}

// Adiamento = o prazo foi para depois (ou foi tirado). Trazer o prazo para antes não conta.
export const isPostponement = (c: Pick<DueChange, 'old_date' | 'new_date'>) => !!c.old_date && (!c.new_date || c.new_date > c.old_date)
export const countPostponed = (changes: DueChange[] | null | undefined) => (changes ?? []).filter(isPostponement).length

// "Até sexta" que passou da sexta sem concluir: aparece com o selo "revisar"
export const needsReview = (t: { due_kind?: string | null; due_date: string | null; status: string }, today = todayBR()) =>
  t.due_kind === 'ate_sexta' && !!t.due_date && t.due_date < today && t.status !== 'concluido'

export const DUE_MIGRATION_ERROR = 'Falta rodar o SQL da etapa 2 das tarefas (migration 070) no Supabase.'
export const isDueMigrationError = (msg: string) => /follow_up_date|due_kind|task_due_changes|tasks_status_check|aguardando/.test(msg)

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type DB = any

export async function logDueChange(db: DB, taskId: string, oldDate: string | null, newDate: string | null, by: string | null, reason: unknown) {
  if ((oldDate ?? null) === (newDate ?? null)) return
  const r = typeof reason === 'string' && reason.trim() ? reason.trim().slice(0, 500) : null
  await db.from('task_due_changes').insert({ task_id: taskId, old_date: oldDate, new_date: newDate, changed_by: by, reason: r })
}
