import { createServiceClient } from '@/lib/supabase/server'
import { parseHold, parseActual, HOLD_MIGRATION_ERROR } from './hold'

type Table = 'charges' | 'expenses' | 'fdmc_entries'
type Result = { ok: true; data: Record<string, unknown> } | { ok: false; error: string; status: number }

const migrationAware = (msg: string) => (/hold_|actual_amount/.test(msg) ? HOLD_MIGRATION_ERROR : msg)

/** Coloca em espera / anula / reativa um lançamento. Em espera só vale para o que ainda não foi pago. */
export async function setHold(table: Table, id: string, status: unknown, reason: unknown, type?: 'receita' | 'despesa'): Promise<Result> {
  const h = parseHold(status, reason)
  if (!h.ok) return { ok: false, error: h.error, status: 400 }
  const db = createServiceClient()
  let find = db.from(table).select('*').eq('id', id)
  if (type && table === 'fdmc_entries') find = find.eq('type', type)
  const { data: cur, error: findErr } = await find.maybeSingle()
  if (findErr) return { ok: false, error: migrationAware(findErr.message), status: 500 }
  if (!cur) return { ok: false, error: 'Lançamento não encontrado (confira empresa, tipo e id).', status: 404 }
  if (h.hold_status === 'em_espera' && cur.paid_at) return { ok: false, error: 'Esse lançamento já está pago. Desmarque o pagamento antes de colocar em espera.', status: 400 }
  const { data, error } = await db.from(table).update({ hold_status: h.hold_status, hold_reason: h.hold_reason }).eq('id', id).select().single()
  if (error) return { ok: false, error: migrationAware(error.message), status: 500 }
  return { ok: true, data }
}

/** Lê "actual_amount" do corpo do pedido (se veio) para incluir no update. */
export function actualFromBody(body: Record<string, unknown>): { ok: true; update: Record<string, unknown> } | { ok: false; error: string } {
  if (!('actual_amount' in body)) return { ok: true, update: {} }
  const v = parseActual(body.actual_amount)
  if (!v.ok) return { ok: false, error: v.error }
  return { ok: true, update: { actual_amount: v.value } }
}

export { migrationAware }
