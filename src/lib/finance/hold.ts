// Situação extra de um lançamento financeiro (receita/despesa, OWL e FDMC):
//   em_espera → não conta como atrasado, nem em a pagar/receber, nem no previsto (mostrado à parte)
//   anulado   → sai de todos os totais, mas continua visível no histórico com o motivo
// actual_amount (valor real) → quando preenchido, os totais usam ele no lugar do valor previsto.

export type HoldStatus = 'em_espera' | 'anulado'
export const HOLD_STATUSES: HoldStatus[] = ['em_espera', 'anulado']
export const HOLD_MIGRATION_ERROR = 'Rode o SQL da migration 074 (em espera / anulado / valor real) no Supabase.'

export type HoldFields = {
  amount: number | string
  hold_status?: string | null
  hold_reason?: string | null
  actual_amount?: number | string | null
}

export const isOnHold = (r: { hold_status?: string | null }) => r.hold_status === 'em_espera'
export const isVoided = (r: { hold_status?: string | null }) => r.hold_status === 'anulado'
/** Conta nos totais (não está em espera nem anulado). */
export const counts = (r: { hold_status?: string | null }) => !r.hold_status
/** Valor que vale nos totais: o real, se preenchido; senão o previsto. */
export const effAmount = (r: HoldFields) => Number(r.actual_amount ?? r.amount)
export const hasActual = (r: HoldFields) => r.actual_amount !== null && r.actual_amount !== undefined && r.actual_amount !== ''

/** Só os lançamentos que entram nos totais, já com o valor real no lugar do previsto. */
export function countable<T extends HoldFields>(rows: T[] | null | undefined): T[] {
  return (rows ?? []).filter(counts).map(r => (hasActual(r) ? { ...r, amount: Number(r.actual_amount) } : r))
}

/** Lê o pedido de mudança de situação vindo da tela/conector. */
export function parseHold(status: unknown, reason: unknown): { ok: true; hold_status: HoldStatus | null; hold_reason: string | null } | { ok: false; error: string } {
  if (status === null || status === 'pendente' || status === '' || status === 'ativo') return { ok: true, hold_status: null, hold_reason: null }
  if (status !== 'em_espera' && status !== 'anulado') return { ok: false, error: 'Situação deve ser em_espera, anulado ou pendente.' }
  const r = typeof reason === 'string' ? reason.trim() : ''
  if (!r) return { ok: false, error: status === 'em_espera' ? 'Informe o motivo de colocar em espera.' : 'Informe o motivo de anular.' }
  return { ok: true, hold_status: status, hold_reason: r.slice(0, 500) }
}

/** valor_real: número ≥ 0, ou null/'' para limpar. */
export function parseActual(v: unknown): { ok: true; value: number | null } | { ok: false; error: string } {
  if (v === null || v === '' || v === undefined) return { ok: true, value: null }
  const str = String(v).trim()
  const n = typeof v === 'number' ? v : Number(str.includes(',') ? str.replace(/\./g, '').replace(',', '.') : str)
  if (!Number.isFinite(n) || n < 0) return { ok: false, error: 'Valor real inválido.' }
  return { ok: true, value: Math.round(n * 100) / 100 }
}
