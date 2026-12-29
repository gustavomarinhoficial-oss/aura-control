// Métricas das metas: cada uma é calculada sozinha a partir dos dados do Hub.
// Externas (toda a equipe vê) nunca falam de dinheiro.
export type GoalScope = 'interna' | 'externa'
export type MetricUnit = 'R$' | '%' | 'n'

export interface MetricDef {
  key: string
  label: string
  sub: string
  unit: MetricUnit
  /** 'down' = quanto menor, melhor (ex.: churn) */
  direction: 'up' | 'down'
  scopes: GoalScope[]
  icon: 'layers' | 'tag' | 'users' | 'refresh' | 'bar' | 'check' | 'image' | 'heart' | 'target' | 'money'
}

export const METRICS: MetricDef[] = [
  { key: 'mrr', label: 'MRR', sub: 'Receita mensal recorrente (contratos ativos)', unit: 'R$', direction: 'up', scopes: ['interna'], icon: 'layers' },
  { key: 'ticket_medio', label: 'Ticket médio', sub: 'MRR ÷ clientes ativos', unit: 'R$', direction: 'up', scopes: ['interna'], icon: 'tag' },
  { key: 'faturamento', label: 'Faturamento do mês', sub: 'Cobranças recebidas no mês', unit: 'R$', direction: 'up', scopes: ['interna'], icon: 'money' },
  { key: 'margem_lucro', label: 'Margem de lucro', sub: 'Lucro sobre o faturamento do mês', unit: '%', direction: 'up', scopes: ['interna'], icon: 'bar' },
  { key: 'churn', label: 'Churn', sub: 'Clientes que encerraram ÷ clientes ativos', unit: '%', direction: 'down', scopes: ['interna'], icon: 'refresh' },
  { key: 'novos_clientes', label: 'Novos clientes', sub: 'Clientes que começaram no mês', unit: 'n', direction: 'up', scopes: ['interna', 'externa'], icon: 'users' },
  { key: 'clientes_ativos', label: 'Clientes ativos', sub: 'Base de clientes ativa', unit: 'n', direction: 'up', scopes: ['interna', 'externa'], icon: 'users' },
  { key: 'retencao', label: 'Retenção de clientes', sub: 'Parte da base que continuou no mês', unit: '%', direction: 'up', scopes: ['interna', 'externa'], icon: 'heart' },
  { key: 'tarefas_concluidas', label: 'Tarefas concluídas', sub: 'Tarefas do mês que foram concluídas', unit: '%', direction: 'up', scopes: ['interna', 'externa'], icon: 'check' },
  { key: 'posts_publicados', label: 'Conteúdos publicados', sub: 'Posts publicados no mês', unit: 'n', direction: 'up', scopes: ['interna', 'externa'], icon: 'image' },
  { key: 'manual', label: 'Meta livre', sub: 'Você atualiza o número (ex.: seguidores de um cliente)', unit: 'n', direction: 'up', scopes: ['interna', 'externa'], icon: 'target' },
]

export const metricOf = (key: string | null | undefined) => METRICS.find(m => m.key === key) ?? METRICS[METRICS.length - 1]
export const MONEY_METRICS = new Set(METRICS.filter(m => m.unit === 'R$' || ['margem_lucro', 'churn'].includes(m.key)).map(m => m.key))

/** Progresso de 0 a 100 (para "menor é melhor", bater = ficar abaixo do alvo) */
export function progressOf(current: number, target: number, direction: 'up' | 'down'): number {
  if (direction === 'down') {
    if (current <= target) return 100
    return target > 0 ? Math.max(0, Math.round((target / current) * 100)) : 0
  }
  return target > 0 ? Math.max(0, Math.min(100, Math.round((current / target) * 100))) : 0
}

// Métricas que o FDMC usa (tarefas do board do FDMC e o financeiro do FDMC)
export const FDMC_METRICS = ['faturamento', 'margem_lucro', 'tarefas_concluidas', 'manual']
