// Etapas 4 a 7 por influenciador fechado: pagamento, contrato, data, conteúdo, postagem e resultados.
import { type InfluencerRow, CLOSED_STATUSES, igHandle, addDays } from './contacts'

export const CONTRACT_STATUSES = [
  { key: 'pendente', label: 'Contrato a enviar', color: 'var(--fg-3)' },
  { key: 'enviado',  label: 'Contrato enviado',  color: '#f59e0b' },
  { key: 'assinado', label: 'Contrato assinado', color: '#22c55e' },
] as const

export const CONTENT_STATUSES = [
  { key: 'aguardando', label: 'Aguardando aprovação', color: '#06b6d4' },
  { key: 'aprovado',   label: 'Aprovado',             color: '#22c55e' },
  { key: 'ajuste',     label: 'Ajuste pedido',        color: '#f97316' },
  { key: 'publicado',  label: 'Publicado',            color: '#16a34a' },
] as const

export const PAYMENT_SUGGESTION = '50% no fechamento e 50% depois da postagem'

export const DEAL_MIGRATION_ERROR = 'Falta rodar o SQL das etapas 4 a 7 (migration 079) no Supabase.'
export const isDealMigrationError = (msg: string) =>
  /payment_terms|contract_status|finance_launched_at|post_date|post_time|briefing_url|content_due|content_url|content_status|post_url|post_eve_notified|content_late_notified|reach|views|interactions|new_followers|result_notes/.test(msg)

// fechado = tem valor fechado ou já está num status de fechado
export const isDeal = (c: InfluencerRow) =>
  !!c.activation_id && c.client_decision !== 'recusado' && (c.closed_value != null || CLOSED_STATUSES.includes(c.status))

export const dealValue = (c: InfluencerRow) => c.closed_value ?? c.value ?? 0

// vídeo que devia ter chegado e não chegou
export const isContentLate = (c: InfluencerRow, today: string) =>
  !!c.content_due && c.content_due < today && !c.content_url && c.content_status !== 'aprovado' && c.content_status !== 'publicado'

// conteúdo esperando o Gabriel/Julia aprovar
export const awaitsApproval = (c: InfluencerRow) =>
  (!!c.content_url && (c.content_status === 'aguardando' || c.content_status == null)) || c.status === 'aguardando_aprovacao'

// postagem na semana (segunda a domingo da data de hoje)
export function weekRange(today: string) {
  const dow = new Date(`${today}T12:00:00Z`).getUTCDay() // 0 = domingo
  const monday = addDays(today, dow === 0 ? -6 : 1 - dow)
  return { from: monday, to: addDays(monday, 6) }
}

// Resumo da ativação (etapa 7)
export function resultsSummary(deals: InfluencerRow[]) {
  const sum = (k: 'reach' | 'views' | 'interactions' | 'new_followers') => deals.reduce((s, c) => s + (c[k] ?? 0), 0)
  const invested = deals.reduce((s, c) => s + dealValue(c), 0)
  const views = sum('views')
  return {
    count: deals.length,
    published: deals.filter(c => c.content_status === 'publicado' || c.status === 'publicado').length,
    invested,
    reach: sum('reach'),
    views,
    interactions: sum('interactions'),
    newFollowers: sum('new_followers'),
    cpm: views > 0 ? Math.round((invested / views) * 1000 * 100) / 100 : null, // custo por mil visualizações
    hasResults: deals.some(c => c.reach != null || c.views != null || c.interactions != null || c.new_followers != null),
  }
}

const n = (v: number) => v.toLocaleString('pt-BR')
const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

// texto pronto para colar no relatório do cliente
export function summaryText(clientName: string | null, objective: string | null, deals: InfluencerRow[]) {
  const s = resultsSummary(deals)
  const lines = [
    `Ação com influenciadores${clientName ? ` · ${clientName}` : ''}`,
    objective ? `Objetivo: ${objective}` : null,
    '',
    `${s.count} influenciador${s.count === 1 ? '' : 'es'} · investimento de ${brl(s.invested)}`,
    `Alcance total: ${n(s.reach)} · visualizações: ${n(s.views)} · interações: ${n(s.interactions)}`,
    `Novos seguidores: ${n(s.newFollowers)}${s.cpm != null ? ` · custo por mil visualizações: ${brl(s.cpm)}` : ''}`,
    '',
    ...deals.map(c => `• ${igHandle(c) ?? c.name}: ${[c.reach != null ? `${n(c.reach)} de alcance` : null, c.views != null ? `${n(c.views)} visualizações` : null, c.interactions != null ? `${n(c.interactions)} interações` : null, c.new_followers != null ? `${n(c.new_followers)} seguidores novos` : null].filter(Boolean).join(', ') || 'sem números'}${c.post_url ? ` (${c.post_url})` : ''}${c.result_notes ? `. ${c.result_notes}` : ''}`),
  ]
  return lines.filter(l => l !== null).join('\n')
}

// Sugestão de parcelas a partir da condição de pagamento: "50/50" vira 2 parcelas (fechamento e depois da postagem)
export function suggestInstallments(c: InfluencerRow, today: string): { label: string; amount: number; due: string }[] {
  const total = dealValue(c)
  const after = c.post_date ? addDays(c.post_date, 1) : addDays(today, 7)
  const terms = (c.payment_terms ?? '').toLowerCase()
  const pct = [...terms.matchAll(/(\d{1,3})\s*%/g)].map(m => Number(m[1])).filter(p => p > 0 && p < 100)
  if (pct.length >= 2 && pct[0] + pct[1] === 100) {
    const first = Math.round(total * pct[0]) / 100
    return [
      { label: `${pct[0]}% no fechamento`, amount: first, due: today },
      { label: `${pct[1]}% depois da postagem`, amount: Math.round((total - first) * 100) / 100, due: after },
    ]
  }
  if (/50\s*\/\s*50|metade/.test(terms)) {
    const first = Math.round(total * 50) / 100
    return [
      { label: '50% no fechamento', amount: first, due: today },
      { label: '50% depois da postagem', amount: Math.round((total - first) * 100) / 100, due: after },
    ]
  }
  return [{ label: 'pagamento depois da postagem', amount: total, due: after }]
}

// quem pode lançar no Financeiro (o mesmo grupo que vê o Financeiro)
export const FINANCE_ROLES = ['gustavo', 'gabriel', 'thomas', 'admin']
