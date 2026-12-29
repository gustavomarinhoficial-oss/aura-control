// Regras dos contatos com influenciadores (usado na tela e no servidor).

export interface InfluencerRow {
  id: string
  name: string
  niche: string | null
  instagram: string | null
  photo_url?: string | null
  phone: string | null
  email: string | null
  client_id: string | null
  status: string
  value: number | null
  responsible: string | null
  notes: string | null
  created_at: string
  updated_at?: string | null
  requested_at?: string | null
  response_due?: string | null
  media_kit_url?: string | null
  followers?: number | null
  engagement?: number | null
  closed_at?: string | null
  no_response_at?: string | null
  activation_id?: string | null
  finalist?: boolean | null
  recommendation?: string | null
  client_decision?: 'aprovado' | 'recusado' | null
  client_comment?: string | null
  client_decided_at?: string | null
  closed_value?: number | null
  payment_terms?: string | null
  contract_status?: 'pendente' | 'enviado' | 'assinado' | null
  finance_launched_at?: string | null
  post_date?: string | null
  post_time?: string | null
  briefing_url?: string | null
  content_due?: string | null
  content_url?: string | null
  content_status?: 'aguardando' | 'aprovado' | 'ajuste' | 'publicado' | null
  post_url?: string | null
  reach?: number | null
  views?: number | null
  interactions?: number | null
  new_followers?: number | null
  result_notes?: string | null
  clients?: { id: string; name: string } | null
}

export const CONTACT_STATUSES: { key: string; label: string; color: string; bg: string }[] = [
  { key: 'a_contatar',           label: 'Aguardando resposta',   color: '#6b7280', bg: '#6b728015' },
  { key: 'sem_resposta',         label: 'Sem resposta',          color: '#f97316', bg: '#f9731615' },
  { key: 'em_contato',           label: 'Em contato',            color: '#3b82f6', bg: '#3b82f615' },
  { key: 'negociando',           label: 'Negociando',            color: '#f59e0b', bg: '#f59e0b15' },
  { key: 'fechado',              label: 'Fechado',               color: '#22c55e', bg: '#22c55e15' },
  { key: 'video_gravado',        label: 'Vídeo gravado',         color: '#8b5cf6', bg: '#8b5cf615' },
  { key: 'aguardando_aprovacao', label: 'Esperando aprovação',   color: '#06b6d4', bg: '#06b6d415' },
  { key: 'publicado',            label: 'Publicado',             color: '#16a34a', bg: '#16a34a15' },
  { key: 'recusado',             label: 'Recusado/não respondido', color: '#ef4444', bg: '#ef444415' },
]

// Os 4 grupos do acompanhamento que a equipe usa
export const TRACKING_GROUPS: { key: string; label: string; color: string; statuses: string[] }[] = [
  { key: 'aguardando', label: 'Aguardando resposta', color: '#6b7280', statuses: ['a_contatar'] },
  { key: 'respondeu',  label: 'Respondeu',           color: '#3b82f6', statuses: ['em_contato', 'negociando'] },
  { key: 'fechou',     label: 'Fechou',              color: '#22c55e', statuses: ['fechado', 'video_gravado', 'aguardando_aprovacao', 'publicado'] },
  { key: 'nao_fechou', label: 'Não fechou',          color: '#ef4444', statuses: ['recusado', 'sem_resposta'] },
]

export const CLOSED_STATUSES = ['fechado', 'video_gravado', 'aguardando_aprovacao', 'publicado']
export const RESPONSE_DAYS = 3 // prazo de resposta padrão: 72 horas

export const INFLUENCER_MIGRATION_ERROR = 'Falta rodar o SQL dos influenciadores (migration 076) no Supabase.'
export const isInfluencerMigrationError = (msg: string) =>
  /requested_at|response_due|media_kit_url|followers|engagement|closed_at|no_response_at|influencers_status_check/.test(msg)

export function todayBRT(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

export const statusInfo = (key: string) => CONTACT_STATUSES.find(s => s.key === key)

// Prazo de resposta vencido: ainda aguardando e já passou do dia do prazo
export function isOverdue(r: Pick<InfluencerRow, 'status' | 'response_due'>, today = todayBRT()): boolean {
  return r.status === 'a_contatar' && !!r.response_due && r.response_due < today
}

// Mesmo influenciador em várias empresas/ativações: junta pelo @ (ou pelo nome, se não tiver @)
export function handleKey(r: Pick<InfluencerRow, 'instagram' | 'name'>): string {
  const ig = (r.instagram ?? '').trim().toLowerCase().replace(/^https?:\/\/(www\.)?instagram\.com\//, '').replace(/^@/, '').replace(/\/.*$/, '')
  if (ig) return `@${ig}`
  return r.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()
}

export function igHandle(r: Pick<InfluencerRow, 'instagram'>): string | null {
  const k = (r.instagram ?? '').trim().replace(/^https?:\/\/(www\.)?instagram\.com\//, '').replace(/^@/, '').replace(/\/.*$/, '')
  return k ? `@${k}` : null
}

export const firstName = (s: string | null | undefined) =>
  (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().split(/\s+/)[0].toLowerCase()

// Contato sem responsável é da Mariana (ela faz os contatos)
export const DEFAULT_RESPONSIBLE = 'Mariana'
export const responsibleOf = (r: Pick<InfluencerRow, 'responsible'>) => r.responsible?.trim() || DEFAULT_RESPONSIBLE

export function formatFollowers(n: number | null | undefined): string | null {
  if (!n) return null
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace('.0', '').replace('.', ',')} mi`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace('.0', '').replace('.', ',')} mil`
  return String(n)
}

export const brDate = (d: string | null | undefined) => d ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : ''
