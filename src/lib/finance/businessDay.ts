// Vencimento em dia útil: receita (ou lançamento recorrente) que cai no sábado ou domingo vai para a segunda.
// Cartões (Nubank dia 14, Mercado Pago e Inter dia 15) ficam como estão.
// "Atrasado" só conta depois do dia útil ajustado.

const dow = (date: string) => new Date(date + 'T12:00:00Z').getUTCDay()
function addDays(date: string, n: number) {
  const d = new Date(date + 'T12:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

// sábado → segunda (+2), domingo → segunda (+1)
export function weekendToMonday(date: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? '')) return date
  const w = dow(date)
  return w === 6 ? addDays(date, 2) : w === 0 ? addDays(date, 1) : date
}

// Lançamento de cartão: o cartão vem na descrição entre parênteses ("CapCut (NuBank)", "Tripé (Mercado Pago)")
// ou na observação ("Nubank", "Banco Inter", "Mercado Pago")
const CARD_IN_DESC = /\((?:nu ?bank|mercado ?pago|(?:banco )?inter)\)/i
const CARD_NOTE = /^\s*(?:cart[aã]o\s+)?(?:nu ?bank|mercado ?pago|(?:banco )?inter)\s*$/i
export const isCardExpense = (description: string | null | undefined, notes?: string | null) =>
  CARD_IN_DESC.test(description ?? '') || CARD_NOTE.test(notes ?? '')

// Despesa que segue a regra do dia útil: recorrente e não é de cartão
export const shiftsExpense = (e: { recurrent?: boolean | null; description?: string | null; notes?: string | null }) => !!e.recurrent && !isCardExpense(e.description, e.notes)

// Vencimento que vale para "atrasado"
export const effectiveChargeDue = (due: string) => weekendToMonday(due)
export const effectiveExpenseDue = (e: { due_date: string; recurrent?: boolean | null; description?: string | null; notes?: string | null }) =>
  shiftsExpense(e) ? weekendToMonday(e.due_date) : e.due_date

// Para gerar o mês seguinte a partir de um vencimento que já foi empurrado para a segunda:
// devolve o dia "de verdade" (o sábado/domingo do dia combinado). Se não foi empurrado, devolve o próprio.
export function unshiftedDate(shifted: string, anchorDay: number): string {
  if (dow(shifted) !== 1) return shifted
  for (const back of [1, 2]) {
    const d = addDays(shifted, -back)
    const [y, m, day] = d.split('-').map(Number)
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate()
    if (day === Math.min(anchorDay, last) && weekendToMonday(d) === shifted) return d
  }
  return shifted
}
