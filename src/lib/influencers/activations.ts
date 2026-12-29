// Processo oficial de ativação com influenciador (usado na tela e no servidor).
import { type InfluencerRow, igHandle, formatFollowers, addDays, todayBRT } from './contacts'

export interface Activation {
  id: string
  client_id: string | null
  objective: string | null
  package: string | null
  budget: number | null
  budget_open: boolean
  period_start: string | null
  period_end: string | null
  segment: string | null
  region: string | null
  client_contact: string | null
  stage: number
  stage_owner: string | null
  stage_since: string
  stage_due: string | null
  status: 'andamento' | 'concluida' | 'cancelada'
  notes: string | null
  created_by: string | null
  created_at: string
  updated_at: string
  sent_to_client_at?: string | null
  client_reviewed_at?: string | null
  clients?: { id: string; name: string } | null
}

export interface ActivationEvent {
  id: string
  activation_id: string
  from_stage: number | null
  to_stage: number
  owner: string | null
  note: string | null
  created_by: string | null
  created_at: string
}

export interface Stage {
  n: number
  label: string
  short: string
  owner: string
  area: string
  support?: string
  alt?: string
  days: number            // prazo padrão da etapa, em dias
  message?: TemplateKey
  todo: string[]
  color: string
}

export const STAGES: Stage[] = [
  { n: 1, label: 'Perfil, objetivo e verba', short: 'Objetivo e verba', owner: 'Gabriel', area: 'Conteúdo', days: 2, message: 'm1', color: '#a78bfa',
    todo: ['Combinar com o cliente o objetivo, o tipo de perfil e a verba.', 'Sem verba definida: marcar "sem verba" e a OWL cota e leva as opções.'] },
  { n: 2, label: 'Buscar e pedir orçamento', short: 'Orçamentos', owner: 'Mariana', area: 'Operacional', days: 3, message: 'm2', color: '#60a5fa',
    todo: ['Buscar 8 a 10 nomes e adicionar como candidatos.', 'Pedir mídia kit e valor do MESMO pacote para todos, sem dizer o nome do cliente.', 'Prazo de resposta de 48 a 72h; quem não responde sai.'] },
  { n: 3, label: 'Cliente aprova nomes e valores', short: 'Aprovação do cliente', owner: 'Gabriel', area: 'Conteúdo', days: 2, message: 'm3', color: '#f59e0b',
    todo: ['Marcar 3 a 5 finalistas com preço e recomendação.', 'O cliente aprova tudo de uma vez.', 'Se não aprovar, voltar para a etapa 2.'] },
  { n: 4, label: 'Negociar e fechar', short: 'Negociação', owner: 'Thomas', support: 'Letícia', area: 'Comercial', days: 3, message: 'm4', color: '#f97316',
    todo: ['Fechar dentro da verba aprovada e mandar o contrato.', 'Passou da verba: voltar ao cliente antes de responder ao influenciador.'] },
  { n: 5, label: 'Data e briefing', short: 'Data e briefing', owner: 'Mariana', support: 'Gustavo', area: 'Operacional', days: 5, message: 'm5', color: '#22d3ee',
    todo: ['Confirmar a data, enviar o briefing e cobrar a postagem.'] },
  { n: 6, label: 'Aprovar o conteúdo', short: 'Aprovar conteúdo', owner: 'Julia', area: 'Conteúdo', days: 2, color: '#e879f9',
    todo: ['Conferir o vídeo antes de ir ao ar.', 'Fora do padrão: pedir o ajuste ao influenciador.'] },
  { n: 7, label: 'Resultado', short: 'Resultado', owner: 'Julia', area: 'Conteúdo', days: 7, color: '#22c55e',
    todo: ['Registrar os números: entram no resumo de sexta e no relatório mensal do cliente.'] },
]

export const PROCESS_OWNER = 'Gustavo'
export const stageOf = (n: number) => STAGES.find(s => s.n === n) ?? STAGES[0]

export const RULES = [
  'O cliente aprova nome e valor de uma vez só e só volta a ser consultado se passar da verba.',
  'Todo influenciador recebe o mesmo pacote no pedido de orçamento.',
  'Thomas abre a proposta uns 15% abaixo do teto. Pagamento final sempre depois da postagem. Permuta completa o valor, nunca substitui o contrato.',
  'Nada vai ao ar sem aprovação do Conteúdo.',
]

export const ACTIVATION_MIGRATION_ERROR = 'Falta rodar o SQL das ativações (migration 077) no Supabase.'
export const isActivationMigrationError = (msg: string) =>
  /influencer_activations|influencer_activation_events|influencer_message_templates|activation_id|finalist/.test(msg)

// o que o cliente vê de cada finalista no link (nada de telefone, e-mail ou observações)
export const PUBLIC_FINALIST_COLS = 'id, name, instagram, followers, engagement, value, recommendation, client_decision, client_comment, client_decided_at, media_kit_url'

export const APPROVAL_MIGRATION_ERROR = 'Falta rodar o SQL da aprovação pelo cliente (migration 078) no Supabase.'
export const isApprovalMigrationError = (msg: string) =>
  /sent_to_client_at|client_reviewed_at|recommendation|client_decision|client_comment|client_decided_at|closed_value/.test(msg)

// Controle de verba: aprovados pelo cliente e fechados na negociação, comparados com a verba
export function budgetStatus(a: Pick<Activation, 'budget'>, candidates: { finalist?: boolean | null; client_decision?: string | null; value?: number | null; closed_value?: number | null }[]) {
  const approved = candidates.filter(c => c.client_decision === 'aprovado')
  const approvedTotal = approved.reduce((s, c) => s + (c.value ?? 0), 0)
  const closed = candidates.filter(c => c.closed_value != null)
  const closedTotal = closed.reduce((s, c) => s + (c.closed_value ?? 0), 0)
  const budget = a.budget ?? null
  return {
    approved: approved.length, approvedTotal,
    closed: closed.length, closedTotal,
    approvedOver: budget != null && approvedTotal > budget,
    closedOver: budget != null && closedTotal > budget,
    budget,
  }
}

export const stageDueFrom = (stage: number, from = todayBRT()) => addDays(from, stageOf(stage).days)
export const isStageLate = (a: Pick<Activation, 'status' | 'stage_due'>, today = todayBRT()) =>
  a.status === 'andamento' && !!a.stage_due && a.stage_due < today

// ── mensagens-padrão ────────────────────────────────────────────────────────
export type TemplateKey = 'm1' | 'm2' | 'm3' | 'm4' | 'm5'
export interface Template { key: TemplateKey; title: string; body: string; to: 'cliente' | 'influenciador'; updated_by?: string | null; updated_at?: string | null }

export const DEFAULT_TEMPLATES: Template[] = [
  { key: 'm1', to: 'cliente', title: 'Gabriel → cliente: objetivo e verba',
    body: 'Oi, [nome]! Tudo bem? Para a ação com influenciador de [mês], preciso de duas informações antes de começar a busca:\n\n1. Qual é o objetivo principal? Trazer gente para a unidade, divulgar uma novidade, ganhar seguidores...\n2. Quanto vocês querem investir nos influenciadores?\n\nSe ainda não tiverem um valor, tudo bem. A gente cota alguns perfis e te traz as opções com preço para você decidir.' },
  { key: 'm2', to: 'influenciador', title: 'Mariana → influenciador: pedido de orçamento',
    body: 'Assunto: Parceria com marca de [segmento] no Rio · OWL Creative Club\n\nOi, [nome]! Tudo bem? Sou a Mariana, da OWL Creative Club, agência de marketing do Rio. Estamos montando uma ação para uma marca de [segmento] em [bairro/região] e seu perfil combina muito com o público dela.\n\nO pacote seria [pacote], postados entre [data início] e [data fim], [presencial em (bairro) / com o produto em casa]. A marca pode impulsionar o Reels por 30 dias.\n\nPode me mandar seu mídia kit e o valor desse pacote? Se permuta ou outro formato funcionar melhor para você, pode sugerir. Estamos fechando as opções até [prazo de resposta].\n\nObrigada!\nMariana · OWL · [WhatsApp]' },
  { key: 'm3', to: 'cliente', title: 'Gabriel → cliente: finalistas',
    body: 'Oi, [nome]! Fizemos a cotação e separamos os perfis que mais combinam com a ação:\n\n[lista de finalistas]\n\nTodos para [pacote]. São valores de tabela, então ainda dá para negociar. A gente recomenda o @[perfil] porque [motivo curto].\n\nQuais você aprova? Com o seu ok, fechamos dentro de R$ [verba].' },
  { key: 'm4', to: 'influenciador', title: 'Thomas → influenciador: fechamento',
    body: 'Oi, [nome]! Aqui é o Thomas, da OWL. A Mariana falou com você sobre a ação de [segmento]. A marca é o [cliente], e eles gostaram muito do seu perfil.\n\nNossa proposta: [pacote] no dia [data da postagem], por R$ [valor] [+ permuta, se houver]. Pagamento de [condição de pagamento].\n\nO conteúdo passa pela nossa aprovação antes de ir ao ar, e a marca pode impulsionar o Reels por 30 dias. Fechando, te mando o contrato e a Mariana segue com você no briefing e na data. Topa?' },
  { key: 'm5', to: 'influenciador', title: 'Mariana → influenciador: data e briefing',
    body: 'Oi, [nome]! Ficou confirmado para [data da postagem], às [horário], em [endereço]. O briefing está aqui: [link do briefing].\n\nPrecisa aparecer: [mensagem principal, produto ou promoção]. Marcar @[instagram do cliente] e usar [cupom ou link]. Evitar: [restrições].\n\nAntes de postar, me manda o vídeo até [prazo do vídeo] para a gente aprovar. Qualquer dúvida, me chama aqui.' },
]

export const TOKENS: { token: string; from: string }[] = [
  { token: '[nome]', from: 'nome do contato do cliente (mensagens ao cliente) ou do influenciador' },
  { token: '[cliente]', from: 'nome do cliente' },
  { token: '[mês]', from: 'mês do início do período' },
  { token: '[segmento]', from: 'segmento da ativação' },
  { token: '[bairro/região]', from: 'região da ativação' },
  { token: '[pacote]', from: 'pacote da ativação' },
  { token: '[data início] / [data fim]', from: 'período da ativação' },
  { token: '[prazo de resposta]', from: 'prazo do contato (ou hoje + 3 dias)' },
  { token: '[verba]', from: 'verba da ativação' },
  { token: '[lista de finalistas]', from: 'finalistas marcados (@ · seguidores · valor)' },
  { token: '[valor]', from: 'valor fechado (ou o informado) do influenciador' },
  { token: '[data da postagem] / [horário]', from: 'data e horário combinados com o influenciador' },
  { token: '[condição de pagamento]', from: 'condição de pagamento do influenciador' },
  { token: '[link do briefing] / [prazo do vídeo]', from: 'briefing e prazo do vídeo do influenciador' },
]

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']
const ddmm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`
const dayDate = (d: string) => `${WEEKDAYS[new Date(`${d}T12:00:00Z`).getUTCDay()]}, ${ddmm(d)}`
const money = (n: number) => n.toLocaleString('pt-BR', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })

// Preenche os [campos] com os dados da ativação/contato; o que não tiver dado fica como está, marcado para preencher
export function fillTemplate(body: string, a: Activation, contact: InfluencerRow | null, finalists: InfluencerRow[]): string {
  const map: Record<string, string | null> = {
    '[nome]': contact ? contact.name : a.client_contact,
    '[cliente]': a.clients?.name ?? null,
    '[mês]': a.period_start ? MONTHS[Number(a.period_start.slice(5, 7)) - 1] : null,
    '[segmento]': a.segment,
    '[bairro/região]': a.region,
    '[pacote]': a.package,
    '[data início]': a.period_start ? ddmm(a.period_start) : null,
    '[data fim]': a.period_end ? ddmm(a.period_end) : null,
    '[prazo de resposta]': dayDate(contact?.response_due ?? addDays(todayBRT(), 3)),
    '[verba]': a.budget ? money(a.budget) : null,
    '[valor]': contact?.closed_value ? money(contact.closed_value) : contact?.value ? money(contact.value) : null,
    '[data da postagem]': contact?.post_date ? dayDate(contact.post_date) : null,
    '[horário]': contact?.post_time ?? null,
    '[condição de pagamento]': contact?.payment_terms ?? null,
    '[link do briefing]': contact?.briefing_url ?? null,
    '[prazo do vídeo]': contact?.content_due ? dayDate(contact.content_due) : null,
    '[lista de finalistas]': finalists.length
      ? finalists.map(f => `• ${[igHandle(f) ?? f.name, f.followers ? `${formatFollowers(f.followers)} seguidores` : null, f.value ? `R$ ${money(f.value)}` : null].filter(Boolean).join(' · ')}`).join('\n')
      : null,
  }
  let out = body
  for (const [token, value] of Object.entries(map)) if (value) out = out.split(token).join(value)
  return out
}

// partes do texto para mostrar o que ainda falta preencher em destaque
export function splitPlaceholders(text: string): { text: string; missing: boolean }[] {
  return text.split(/(\[[^\]\n]{1,60}\])/g).filter(Boolean).map(t => ({ text: t, missing: /^\[[^\]]+\]$/.test(t) }))
}
