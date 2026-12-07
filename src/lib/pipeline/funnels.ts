// Os 3 funis do Pipeline de Leads. Cada lead pertence a um funil (coluna leads.funnel) e tem um
// estágio daquele funil. Proposta, negociação, fechado e perdido são comuns aos três.

export type Funnel = 'inbound' | 'outbound' | 'indicacao'

export interface Stage { key: string; label: string; color: string }

const TAIL: Stage[] = [
  { key: 'proposta',   label: 'Proposta enviada', color: '#f59e0b' },
  { key: 'negociacao', label: 'Negociação',       color: '#f97316' },
  { key: 'fechado',    label: 'Fechado',          color: '#22c55e' },
  { key: 'perdido',    label: 'Perdido',          color: '#ef4444' },
]

export const FUNNELS: { key: Funnel; label: string; hint: string; stages: Stage[] }[] = [
  {
    key: 'inbound', label: 'Inbound', hint: 'Quem chegou até a gente (Instagram, site, anúncio)',
    stages: [
      { key: 'novo_lead', label: 'Novo lead',     color: '#6b7280' },
      { key: 'contato',   label: 'Contato feito', color: '#3b82f6' },
      { key: 'reuniao',   label: 'Reunião',       color: '#8b5cf6' },
      ...TAIL,
    ],
  },
  {
    key: 'outbound', label: 'Outbound', hint: 'Prospecção ativa: a gente vai atrás',
    stages: [
      { key: 'entrada',          label: 'Entrada de leads',                color: '#6b7280' },
      { key: 'tentando',         label: 'Tentando contato',                color: '#3b82f6' },
      { key: 'contato_empresa',  label: 'Contato realizado com a empresa', color: '#06b6d4' },
      { key: 'contato_decisor',  label: 'Contato realizado com o decisor', color: '#14b8a6' },
      { key: 'reuniao_agendada', label: 'Reunião agendada',                color: '#8b5cf6' },
      ...TAIL,
    ],
  },
  {
    key: 'indicacao', label: 'Indicações e soltos', hint: 'Indicações, parceiros e leads avulsos',
    stages: [
      { key: 'novo_lead', label: 'Novo lead',     color: '#6b7280' },
      { key: 'contato',   label: 'Contato feito', color: '#3b82f6' },
      { key: 'reuniao',   label: 'Reunião',       color: '#8b5cf6' },
      ...TAIL,
    ],
  },
]

export const funnelOf = (key: string | null | undefined) => FUNNELS.find(f => f.key === key) ?? FUNNELS[0]

// Todos os estágios (pra telas que mostram leads de todos os funis juntos)
export const ALL_STAGES: Stage[] = [...new Map(FUNNELS.flatMap(f => f.stages).map(s => [s.key, s])).values()]
