// Olhinho "ocultar valores": quando ligado, todo valor em reais vira "R$ ••••".
// Só no navegador (no servidor e em relatórios os valores saem normais).
export const HIDDEN_MONEY = 'R$ ••••'
// Liga só depois que a página carrega (useHideValues), para a primeira tela bater com a do servidor.
let hiddenNow = false
export function setValuesHidden(v: boolean) { hiddenNow = v }
export function valuesHidden(): boolean { return hiddenNow }
/** Use em qualquer formatador de dinheiro feito à mão. */
export function maskMoney(text: string): string {
  return valuesHidden() ? HIDDEN_MONEY : text
}

export function formatBRL(value: number): string {
  if (valuesHidden()) return HIDDEN_MONEY
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(value)
}

export function formatDate(date: string): string {
  return new Date(date + 'T00:00:00').toLocaleDateString('pt-BR')
}

export function formatMonthYear(date: Date): string {
  return date.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
}

export function getPeriodLabel(period: string): string {
  if (period.includes('-Q')) {
    const [year, q] = period.split('-Q')
    return `${q}º trimestre de ${year}`
  }
  const [year, month] = period.split('-')
  const date = new Date(parseInt(year), parseInt(month) - 1)
  return date.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
}

export function currentPeriod(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}
