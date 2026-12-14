// Regras das tarefas recorrentes (usadas na tela, na API, no agendador e no conector)

export interface Recurrence {
  id: string
  title: string
  description: string | null
  client_id: string | null
  lead_id: string | null
  is_global: boolean
  priority: string
  assignee_ids: string[]
  checklist: string[]
  frequency: 'semanal' | 'mensal'
  weekdays: number[]
  month_day: number | null
  run_time: string
  active: boolean
  last_run_date: string | null
  workspace: string
  created_by: string | null
  created_at: string
  clients?: { name: string } | null
}

export const WEEKDAY_SHORT = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']
export const WEEKDAY_LONG = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']
export const RECURRENCE_MIGRATION_ERROR = 'Falta rodar o SQL da etapa 4 das tarefas (migration 072) no Supabase.'
export const isRecurrenceMigrationError = (m: string) => /task_recurrences|is_template|recurrence_id/.test(m)

const weekdayOf = (date: string) => new Date(date + 'T12:00:00Z').getUTCDay()
const lastDayOfMonth = (date: string) => new Date(Date.UTC(+date.slice(0, 4), +date.slice(5, 7), 0)).getUTCDate()
export const isTimeStr = (v: unknown): v is string => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v)

// A regra cai neste dia? (mensal no dia 31 cai no último dia dos meses mais curtos)
export function runsOn(r: Pick<Recurrence, 'frequency' | 'weekdays' | 'month_day'>, date: string): boolean {
  if (r.frequency === 'mensal') {
    const day = +date.slice(8, 10)
    const target = Math.min(r.month_day ?? 1, lastDayOfMonth(date))
    return day === target
  }
  return (r.weekdays ?? []).includes(weekdayOf(date))
}

function addDays(date: string, n: number) {
  const d = new Date(date + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

// Próximo dia em que a tarefa vai ser criada
export function nextRun(r: Pick<Recurrence, 'frequency' | 'weekdays' | 'month_day' | 'last_run_date' | 'active'>, today: string): string | null {
  if (!r.active) return null
  for (let i = 0; i < 400; i++) {
    const d = addDays(today, i)
    if (!runsOn(r, d)) continue
    if (r.last_run_date && d <= r.last_run_date) continue
    return d
  }
  return null
}

// Ao criar (ou reativar) a regra: se hoje é dia dela e o horário já passou, a primeira fica para a próxima vez
export function initialLastRun(r: Pick<Recurrence, 'frequency' | 'weekdays' | 'month_day' | 'run_time'>, today: string, nowHHMM: string): string | null {
  return runsOn(r, today) && nowHHMM >= r.run_time.slice(0, 5) ? today : null
}

// Valida e normaliza a agenda vinda da tela ou do conector
export function parseSchedule(a: { frequency?: unknown; weekdays?: unknown; month_day?: unknown; run_time?: unknown }): { frequency: 'semanal' | 'mensal'; weekdays: number[]; month_day: number | null; run_time: string } | string {
  const frequency = a.frequency === 'mensal' ? 'mensal' : 'semanal'
  const run_time = a.run_time === undefined || a.run_time === null || a.run_time === '' ? '10:00' : a.run_time
  if (!isTimeStr(run_time)) return 'Horário deve estar no formato HH:MM.'
  if (frequency === 'mensal') {
    const md = Number(a.month_day)
    if (!Number.isInteger(md) || md < 1 || md > 31) return 'Escolha o dia do mês (1 a 31).'
    return { frequency, weekdays: [], month_day: md, run_time }
  }
  const days = Array.isArray(a.weekdays) ? [...new Set(a.weekdays.map(Number).filter(n => Number.isInteger(n) && n >= 0 && n <= 6))].sort() : []
  if (!days.length) return 'Escolha pelo menos um dia da semana.'
  return { frequency, weekdays: days, month_day: null, run_time }
}

// "Toda segunda às 10:00", "Seg a sex às 09:00", "Todo dia 5 às 10:00"
export function describeRecurrence(r: Pick<Recurrence, 'frequency' | 'weekdays' | 'month_day' | 'run_time'>): string {
  const time = `às ${r.run_time.slice(0, 5)}`
  if (r.frequency === 'mensal') return `Todo dia ${r.month_day ?? 1} do mês ${time}`
  const days = [...(r.weekdays ?? [])].sort((a, b) => a - b)
  if (days.length === 7) return `Todo dia ${time}`
  if (days.join() === '1,2,3,4,5') return `Seg a sex ${time}`
  if (days.length === 1) return `${days[0] === 0 || days[0] === 6 ? 'Todo' : 'Toda'} ${WEEKDAY_LONG[days[0]]} ${time}`
  return `${days.map(d => WEEKDAY_SHORT[d]).join(', ')} ${time}`
}
