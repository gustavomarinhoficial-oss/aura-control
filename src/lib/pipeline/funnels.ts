// Os funis do Pipeline de Leads (no modelo do DM Hub). Cada lead pertence a um funil (leads.funnel)
// e a uma etapa daquele funil (leads.stage). Ganho e perdido não são colunas: ficam em leads.status.
//
// Prospecção, Inbound, Social Selling e Indicações levam até a reunião. Ao marcar "Ganho" num deles
// (reunião feita), o lead vai sozinho para o funil Negociação, na etapa "Reunião realizada (R1)".
// Ganho na Negociação = contrato fechado: vira cliente.

export type Funnel = 'outbound' | 'inbound' | 'social' | 'indicacao' | 'negociacao'
export type LeadStatus = 'aberto' | 'ganho' | 'perdido'

export interface Stage { key: string; label: string; color: string }

export const FUNNELS: { key: Funnel; label: string; hint: string; stages: Stage[] }[] = [
  {
    key: 'outbound', label: 'Prospecção', hint: 'Prospecção ativa: a gente vai atrás',
    stages: [
      { key: 'entrada',          label: 'Entrada de leads',                color: '#6b7280' },
      { key: 'tentando',         label: 'Tentando contato',                color: '#3b82f6' },
      { key: 'contato_empresa',  label: 'Contato realizado com a empresa', color: '#06b6d4' },
      { key: 'contato_decisor',  label: 'Contato realizado com o decisor', color: '#14b8a6' },
      { key: 'reuniao_agendada', label: 'Reunião agendada',                color: '#8b5cf6' },
    ],
  },
  {
    key: 'inbound', label: 'Inbound', hint: 'Quem chegou até a gente (formulário, site, anúncio)',
    stages: [
      { key: 'formulario',  label: 'Formulário preenchido',       color: '#6b7280' },
      { key: 'qualificado', label: 'Qualificado pelo formulário', color: '#0ea5e9' },
      { key: 'in_tentando', label: 'Tentando contato',            color: '#3b82f6' },
      { key: 'in_contato',  label: 'Contato realizado',           color: '#14b8a6' },
      { key: 'in_reuniao',  label: 'Reunião agendada',            color: '#8b5cf6' },
    ],
  },
  {
    key: 'social', label: 'Social Selling', hint: 'Relacionamento pelo Instagram até virar conversa',
    stages: [
      { key: 'mql',         label: 'MQL cadastrado',         color: '#6b7280' },
      { key: 'so_tentando', label: 'Tentando contato',       color: '#3b82f6' },
      { key: 'so_contato',  label: 'Contato realizado',      color: '#14b8a6' },
      { key: 'so_conversa', label: 'Conversa significativa', color: '#f59e0b' },
      { key: 'so_reuniao',  label: 'Reunião agendada',       color: '#8b5cf6' },
    ],
  },
  {
    key: 'indicacao', label: 'Indicações', hint: 'Indicações, parceiros e leads avulsos',
    stages: [
      { key: 'ind_novo',    label: 'Indicação recebida', color: '#6b7280' },
      { key: 'ind_contato', label: 'Contato realizado',  color: '#14b8a6' },
      { key: 'ind_reuniao', label: 'Reunião agendada',   color: '#8b5cf6' },
    ],
  },
  {
    key: 'negociacao', label: 'Negociação', hint: 'Depois da reunião: proposta, negociação e contrato',
    stages: [
      { key: 'r1',                label: 'Reunião realizada (R1)',     color: '#8b5cf6' },
      { key: 'proposta_agendada', label: 'Proposta agendada',          color: '#6366f1' },
      { key: 'proposta',          label: 'Proposta apresentada (R2)',  color: '#f59e0b' },
      { key: 'negociacao',        label: 'Negociação',                 color: '#f97316' },
      { key: 'contrato',          label: 'Contrato',                   color: '#22c55e' },
    ],
  },
]

export const FUNNEL_KEYS = FUNNELS.map(f => f.key)
export const funnelOf = (key: string | null | undefined) => FUNNELS.find(f => f.key === key) ?? FUNNELS[0]
export const isEntryFunnel = (f: Funnel) => f !== 'negociacao'

// Motivos de perda (aparecem ao marcar um negócio como perdido)
export const LOST_REASONS = ['Preço', 'Concorrência', 'Timing ruim', 'Sem budget', 'Serviço não atende', 'Sem resposta', 'Não qualificado', 'Outros']

// Depois de quantos dias parado na mesma etapa o negócio fica marcado como "parado"
export const STALE_DAYS = 7

// Todas as etapas (pra telas que mostram leads de todos os funis juntos)
export const ALL_STAGES: Stage[] = [...new Map(FUNNELS.flatMap(f => f.stages).map(s => [s.key, s])).values()]
export const stageLabel = (key: string) => ALL_STAGES.find(s => s.key === key)?.label ?? key
