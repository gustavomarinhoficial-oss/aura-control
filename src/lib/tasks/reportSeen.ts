// Relatórios de tarefas novos (ainda não vistos neste aparelho): número no botão "Relatórios"
const KEY = 'owl:task-reports-seen-at'

export function reportsSeenAt(): string {
  if (typeof window === 'undefined') return new Date().toISOString()
  // primeira vez neste aparelho: conta só os da última semana
  return localStorage.getItem(KEY) ?? new Date(Date.now() - 7 * 86_400_000).toISOString()
}

export function markReportsSeen() {
  if (typeof window !== 'undefined') localStorage.setItem(KEY, new Date().toISOString())
}

export const isNewReport = (createdAt: string, seenAt: string) => createdAt > seenAt
