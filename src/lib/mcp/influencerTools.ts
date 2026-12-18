import { createServiceClient } from '@/lib/supabase/server'
import { ToolError } from './errors'
import type { Tool } from './tools'
import {
  type InfluencerRow, CONTACT_STATUSES, CLOSED_STATUSES, isOverdue, igHandle, addDays, todayBRT, responsibleOf,
} from '@/lib/influencers/contacts'
import {
  type Activation, STAGES, stageOf, isStageLate, budgetStatus, RULES, isActivationMigrationError, ACTIVATION_MIGRATION_ERROR,
} from '@/lib/influencers/activations'
import {
  isDeal, dealValue, isContentLate, awaitsApproval, weekRange, resultsSummary, summaryText, CONTRACT_STATUSES, CONTENT_STATUSES,
} from '@/lib/influencers/deals'
import { ACTIVATION_SELECT, createActivation, updateActivation } from '@/lib/influencers/activationServer'
import { CONTACT_SELECT, updateContact, addCandidate, createContact } from '@/lib/influencers/contactServer'

// Influenciadores pelo conector: ativações (as 7 etapas), contatos/candidatos, visão geral e resultados.
// Mesmas regras da aba Influenciadores do Hub (tarefas, avisos no celular e status automáticos).
// Não exclui nada e não lança no Financeiro (isso fica na tela, com confirmação das parcelas).

const BASE_URL = (process.env.PUBLIC_BASE_URL || 'https://hub.owlcreative.club').replace(/\/$/, '')
const MCP_AUTHOR = 'Claude (conector)'
const fail = (msg: string): never => { throw new ToolError(msg) }
const isUuid = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)
const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v + 'T12:00:00Z')) && new Date(v + 'T12:00:00Z').toISOString().startsWith(v)
const isTime = (v: unknown): v is string => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v)
const actLink = (id: string) => `${BASE_URL}/influenciadores?ativacao=${id}`
const sentDay = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })

type DB = ReturnType<typeof createServiceClient>
const dbErr = (m: string) => fail(isActivationMigrationError(m) ? ACTIVATION_MIGRATION_ERROR : m)

const STATUS_KEYS = CONTACT_STATUSES.map(s => s.key)
const statusLabel = (k: string) => CONTACT_STATUSES.find(s => s.key === k)?.label ?? k
const contractLabel = (k: string | null | undefined) => (k ? CONTRACT_STATUSES.find(s => s.key === k)?.label ?? k : null)
const contentLabel = (k: string | null | undefined) => (k ? CONTENT_STATUSES.find(s => s.key === k)?.label ?? k : null)
const SITUACAO_LABEL: Record<string, string> = { andamento: 'em andamento', concluida: 'concluída', cancelada: 'cancelada' }

// ---------- validação dos argumentos ----------
const optStr = (v: unknown, name: string, max: number): string | null | undefined => {
  if (v === undefined) return undefined
  if (v === null || v === '') return null
  if (typeof v !== 'string') return fail(`"${name}" deve ser texto.`)
  if (v.length > max) return fail(`"${name}" passou de ${max} caracteres.`)
  return v.trim() || null
}
const optNum = (v: unknown, name: string, opts: { int?: boolean; min?: number } = {}): number | null | undefined => {
  if (v === undefined) return undefined
  if (v === null || v === '') return null
  const n = typeof v === 'string' ? Number(v.replace(',', '.')) : v
  if (typeof n !== 'number' || !Number.isFinite(n)) return fail(`"${name}" deve ser um número.`)
  if (opts.int && !Number.isInteger(n)) return fail(`"${name}" deve ser um número inteiro.`)
  if (n < (opts.min ?? 0)) return fail(`"${name}" não pode ser negativo.`)
  return n
}
const optDate = (v: unknown, name: string): string | null | undefined =>
  v === undefined ? undefined : v === null || v === '' ? null : isDate(v) ? v : fail(`"${name}" deve estar no formato AAAA-MM-DD (ou null para limpar).`)
const optBool = (v: unknown, name: string): boolean | undefined =>
  v === undefined ? undefined : typeof v === 'boolean' ? v : fail(`"${name}" deve ser true ou false.`)
const optEnum = <T extends string>(v: unknown, name: string, list: readonly T[]): T | null | undefined =>
  v === undefined ? undefined : v === null || v === '' ? null : list.includes(v as T) ? (v as T) : fail(`"${name}" deve ser um destes: ${list.join(', ')}.`)

// copia só o que veio (undefined = não mexe)
function put(target: Record<string, unknown>, key: string, v: unknown) { if (v !== undefined) target[key] = v }

async function getClient(db: DB, id: unknown) {
  if (!isUuid(id)) return fail('"cliente_id" inválido. Use um id de listar_clientes.')
  const { data } = await db.from('clients').select('id, name').eq('id', id).maybeSingle()
  return (data as { id: string; name: string } | null) ?? fail('Cliente não encontrado. Use listar_clientes.')
}

async function getActivation(db: DB, id: unknown): Promise<Activation> {
  if (!isUuid(id)) return fail('"ativacao_id" inválido. Use um id de inf_listar_ativacoes.')
  const { data, error } = await db.from('influencer_activations').select(ACTIVATION_SELECT).eq('id', id).maybeSingle()
  if (error) return dbErr(error.message)
  return (data as Activation | null) ?? fail('Ativação não encontrada. Use inf_listar_ativacoes.')
}

async function allContacts(db: DB): Promise<InfluencerRow[]> {
  const { data, error } = await db.from('influencers').select(CONTACT_SELECT).order('created_at', { ascending: false })
  if (error) return dbErr(error.message)
  return (data ?? []) as InfluencerRow[]
}

async function memberNames(db: DB): Promise<string[]> {
  const { data } = await db.from('members').select('name')
  return (data ?? []).map(m => String(m.name))
}

// ---------- formato de saída ----------
function shapeContact(c: InfluencerRow, today: string) {
  const deal = isDeal(c)
  return {
    id: c.id,
    nome: c.name,
    instagram: igHandle(c),
    nicho: c.niche,
    whatsapp: c.phone,
    email: c.email,
    seguidores: c.followers ?? null,
    engajamento_pct: c.engagement ?? null,
    midia_kit: c.media_kit_url ?? null,
    cliente: c.clients?.name ?? null,
    ativacao_id: c.activation_id ?? null,
    status: statusLabel(c.status),
    status_chave: c.status,
    responsavel: responsibleOf(c),
    valor_pedido: c.value,
    pedido_em: c.requested_at ?? null,
    prazo_resposta: c.response_due ?? null,
    prazo_resposta_vencido: isOverdue(c, today),
    finalista: !!c.finalist,
    recomendacao_owl: c.recommendation ?? null,
    decisao_cliente: c.client_decision ?? null,
    comentario_cliente: c.client_comment ?? null,
    observacoes: c.notes,
    ...(deal || c.closed_value != null ? {
      fechamento: {
        valor_fechado: c.closed_value ?? null,
        condicao_pagamento: c.payment_terms ?? null,
        contrato: contractLabel(c.contract_status),
        lancado_no_financeiro_em: c.finance_launched_at ? sentDay(c.finance_launched_at) : null,
      },
      postagem: {
        data: c.post_date ?? null,
        horario: c.post_time ?? null,
        prazo_video: c.content_due ?? null,
        briefing: c.briefing_url ?? null,
        link_conteudo: c.content_url ?? null,
        status_conteudo: contentLabel(c.content_status) ?? 'Esperando o vídeo',
        video_atrasado: isContentLate(c, today),
        link_postagem: c.post_url ?? null,
      },
      resultados: {
        alcance: c.reach ?? null,
        visualizacoes: c.views ?? null,
        interacoes: c.interactions ?? null,
        seguidores_novos: c.new_followers ?? null,
        observacoes: c.result_notes ?? null,
      },
    } : {}),
  }
}

function shapeActivation(a: Activation, contacts: InfluencerRow[], today: string) {
  const mine = contacts.filter(c => c.activation_id === a.id)
  const st = stageOf(a.stage)
  const budget = budgetStatus(a, mine)
  const deals = mine.filter(isDeal)
  return {
    id: a.id,
    cliente: a.clients?.name ?? null,
    cliente_id: a.client_id,
    objetivo: a.objective,
    pacote: a.package,
    verba: a.budget,
    sem_verba_definida: a.budget_open,
    periodo: { inicio: a.period_start, fim: a.period_end },
    segmento: a.segment,
    regiao: a.region,
    contato_no_cliente: a.client_contact,
    observacoes: a.notes,
    situacao: SITUACAO_LABEL[a.status] ?? a.status,
    etapa: a.stage,
    etapa_nome: st.label,
    responsavel_etapa: a.stage_owner ?? st.owner,
    na_etapa_desde: a.stage_since ? sentDay(a.stage_since) : null,
    prazo_etapa: a.stage_due,
    etapa_atrasada: isStageLate(a, today),
    enviado_ao_cliente_em: a.sent_to_client_at ? sentDay(a.sent_to_client_at) : null,
    cliente_respondeu_em: a.client_reviewed_at ? sentDay(a.client_reviewed_at) : null,
    candidatos: mine.length,
    finalistas: mine.filter(c => c.finalist).length,
    fechados: deals.length,
    controle_verba: {
      aprovados_pelo_cliente: budget.approved, total_aprovado: budget.approvedTotal,
      fechados: budget.closed, total_fechado: budget.closedTotal,
      aprovado_passou_da_verba: budget.approvedOver, fechado_passou_da_verba: budget.closedOver,
      alerta: budget.closedOver ? 'Fechado passou da verba: voltar ao cliente antes de responder ao influenciador.' : budget.approvedOver ? 'Aprovados passam da verba.' : null,
    },
    videos_atrasados: deals.filter(c => isContentLate(c, today)).length,
    link: actLink(a.id),
  }
}

function resultBlock(a: Activation, contacts: InfluencerRow[]) {
  const deals = contacts.filter(c => c.activation_id === a.id && isDeal(c))
  const s = resultsSummary(deals)
  return {
    influenciadores_fechados: s.count,
    publicados: s.published,
    total_investido: s.invested,
    alcance_total: s.reach,
    visualizacoes: s.views,
    interacoes: s.interactions,
    seguidores_novos: s.newFollowers,
    custo_por_mil_visualizacoes: s.cpm,
    tem_numeros: s.hasResults,
    texto_para_relatorio: s.count ? summaryText(a.clients?.name ?? null, a.objective, deals) : null,
  }
}

// ---------- campos do contato (nomes em português → colunas) ----------
const CONTACT_PROPS = {
  nome: { type: 'string', description: 'Nome do influenciador.' },
  instagram: { type: 'string', description: '@ ou link do Instagram.' },
  nicho: { type: 'string' },
  whatsapp: { type: 'string' },
  email: { type: 'string' },
  seguidores: { type: 'number' },
  engajamento_pct: { type: 'number', description: 'Taxa de engajamento em %, ex.: 3.2' },
  midia_kit: { type: 'string', description: 'Link do mídia kit.' },
  valor_pedido: { type: 'number', description: 'Valor que o influenciador pediu (R$).' },
  responsavel: { type: 'string', description: 'Quem cuida do contato (padrão: Mariana).' },
  observacoes: { type: 'string' },
} as const

function contactBody(a: Record<string, unknown>) {
  const b: Record<string, unknown> = {}
  put(b, 'name', optStr(a.nome, 'nome', 200))
  put(b, 'instagram', optStr(a.instagram, 'instagram', 200))
  put(b, 'niche', optStr(a.nicho, 'nicho', 120))
  put(b, 'phone', optStr(a.whatsapp, 'whatsapp', 40))
  put(b, 'email', optStr(a.email, 'email', 200))
  put(b, 'followers', optNum(a.seguidores, 'seguidores', { int: true }))
  put(b, 'engagement', optNum(a.engajamento_pct, 'engajamento_pct'))
  put(b, 'media_kit_url', optStr(a.midia_kit, 'midia_kit', 500))
  put(b, 'value', optNum(a.valor_pedido, 'valor_pedido'))
  put(b, 'responsible', optStr(a.responsavel, 'responsavel', 80))
  put(b, 'notes', optStr(a.observacoes, 'observacoes', 4000))
  return b
}

export const INFLUENCER_TOOLS: Tool[] = [
  {
    name: 'inf_visao_geral',
    description: 'Visão geral dos influenciadores (a mesma da tela "Visão geral"): ativações em andamento por etapa, quantos aguardam resposta, prazos vencidos, fechados no mês, conteúdos para aprovar, vídeos atrasados, postagens da semana e a lista "precisa de atenção hoje". Comece por aqui quando perguntarem como estão os influenciadores.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    async run() {
      const db = createServiceClient()
      const today = todayBRT()
      const tomorrow = addDays(today, 1)
      const [{ data: acts, error }, rows] = await Promise.all([
        db.from('influencer_activations').select(ACTIVATION_SELECT).order('created_at', { ascending: false }),
        allContacts(db),
      ])
      if (error) return dbErr(error.message)
      const activations = (acts ?? []) as Activation[]
      const running = activations.filter(a => a.status === 'andamento')
      const lateActs = running.filter(a => isStageLate(a, today))
      const clientWaiting = running.filter(a => a.sent_to_client_at && !a.client_reviewed_at && sentDay(a.sent_to_client_at) <= addDays(today, -2))
      const month = today.slice(0, 7)
      const closedMonth = rows.filter(r => CLOSED_STATUSES.includes(r.status) && (r.closed_at ?? '').slice(0, 7) === month)
      const week = weekRange(today)
      const postsWeek = rows.filter(r => r.post_date && r.post_date >= week.from && r.post_date <= week.to)
      const lateContent = rows.filter(r => r.activation_id && isContentLate(r, today))
      const who = (r: InfluencerRow) => ({ contato_id: r.id, contato: igHandle(r) ?? r.name, cliente: r.clients?.name ?? null, ativacao_id: r.activation_id ?? null })
      const atencao = [
        ...lateActs.map(a => ({ tipo: 'etapa atrasada', ativacao_id: a.id, cliente: a.clients?.name ?? null, detalhe: `etapa ${a.stage} (${stageOf(a.stage).label}) com ${a.stage_owner ?? stageOf(a.stage).owner}, prazo era ${a.stage_due}` })),
        ...clientWaiting.map(a => ({ tipo: 'cliente sem responder', ativacao_id: a.id, cliente: a.clients?.name ?? null, detalhe: `finalistas enviados em ${sentDay(a.sent_to_client_at!)} e o cliente ainda não respondeu tudo` })),
        ...rows.filter(r => isOverdue(r, today)).map(r => ({ tipo: 'prazo de resposta vencido', ...who(r), detalhe: `prazo era ${r.response_due}` })),
        ...rows.filter(r => r.status === 'sem_resposta').map(r => ({ tipo: 'sem resposta', ...who(r), detalhe: 'cobrar de novo ou tirar' })),
        ...rows.filter(r => r.status === 'a_contatar' && (r.response_due === today || r.response_due === tomorrow)).map(r => ({ tipo: 'prazo de resposta vence logo', ...who(r), detalhe: r.response_due === today ? 'vence hoje' : 'vence amanhã' })),
        ...lateContent.map(r => ({ tipo: 'vídeo atrasado', ...who(r), detalhe: `devia ter chegado até ${r.content_due}` })),
        ...rows.filter(r => (r.post_date === today || r.post_date === tomorrow) && r.content_status !== 'publicado').map(r => ({ tipo: 'postagem', ...who(r), detalhe: `posta ${r.post_date === today ? 'hoje' : 'amanhã'}${r.post_time ? ` às ${r.post_time}` : ''}${r.content_status === 'aprovado' ? '' : ' · vídeo ainda não aprovado'}` })),
        ...rows.filter(awaitsApproval).map(r => ({ tipo: 'conteúdo para aprovar', ...who(r), detalhe: r.content_url ?? 'esperando aprovação' })),
      ]
      return {
        hoje: today,
        numeros: {
          ativacoes_em_andamento: running.length,
          ativacoes_com_prazo_vencido: lateActs.length,
          aguardando_resposta: rows.filter(r => r.status === 'a_contatar').length,
          prazo_vencido_ou_sem_resposta: rows.filter(r => isOverdue(r, today) || r.status === 'sem_resposta').length,
          fechados_no_mes: closedMonth.length,
          valor_fechado_no_mes: closedMonth.reduce((s, r) => s + dealValue(r), 0),
          conteudos_para_aprovar: rows.filter(awaitsApproval).length,
          videos_atrasados: lateContent.length,
          postagens_da_semana: postsWeek.length,
          postagens_da_semana_publicadas: postsWeek.filter(r => r.content_status === 'publicado').length,
        },
        ativacoes_por_etapa: STAGES.map(s => ({ etapa: s.n, nome: s.label, dono_padrao: s.owner, ativacoes: running.filter(a => a.stage === s.n).map(a => ({ id: a.id, cliente: a.clients?.name ?? null, responsavel: a.stage_owner ?? s.owner, prazo: a.stage_due, atrasada: isStageLate(a, today) })) })),
        precisa_de_atencao_hoje: atencao,
        regras: RULES,
        link: `${BASE_URL}/influenciadores?tela=geral`,
      }
    },
  },
  {
    name: 'inf_listar_ativacoes',
    description: 'Lista as ativações com influenciador (uma por campanha de cliente): cliente, objetivo, verba, etapa atual (1 a 7), responsável, prazo da etapa, candidatos, finalistas, fechados e controle de verba. Padrão: só as em andamento.',
    inputSchema: {
      type: 'object',
      properties: {
        situacao: { type: 'string', enum: ['andamento', 'concluida', 'cancelada', 'todas'], description: 'Padrão: andamento.' },
        cliente_id: { type: 'string', description: 'Filtrar por cliente (id de listar_clientes), opcional.' },
      },
      additionalProperties: false,
    },
    async run(a) {
      const db = createServiceClient()
      const situacao = optEnum(a.situacao, 'situacao', ['andamento', 'concluida', 'cancelada', 'todas'] as const) ?? 'andamento'
      if (a.cliente_id !== undefined) await getClient(db, a.cliente_id)
      const today = todayBRT()
      let q = db.from('influencer_activations').select(ACTIVATION_SELECT).order('created_at', { ascending: false })
      if (situacao !== 'todas') q = q.eq('status', situacao)
      if (a.cliente_id) q = q.eq('client_id', a.cliente_id as string)
      const [{ data, error }, contacts] = await Promise.all([q, allContacts(db)])
      if (error) return dbErr(error.message)
      const list = (data ?? []) as Activation[]
      return { total: list.length, ativacoes: list.map(x => shapeActivation(x, contacts, today)) }
    },
  },
  {
    name: 'inf_ver_ativacao',
    description: 'Mostra uma ativação completa: dados, etapa atual e o que fazer nela, controle de verba, todos os candidatos/finalistas/fechados (com valor, contrato, data de postagem, status do conteúdo e números), histórico de etapas e o resumo de resultados (investido, alcance, visualizações, custo por mil) com texto pronto para o relatório do cliente.',
    inputSchema: {
      type: 'object',
      properties: { ativacao_id: { type: 'string' } },
      required: ['ativacao_id'],
      additionalProperties: false,
    },
    async run(a) {
      const db = createServiceClient()
      const act = await getActivation(db, a.ativacao_id)
      const today = todayBRT()
      const [contacts, { data: events }] = await Promise.all([
        allContacts(db),
        db.from('influencer_activation_events').select('*').eq('activation_id', act.id).order('created_at', { ascending: false }),
      ])
      const mine = contacts.filter(c => c.activation_id === act.id)
      const st = stageOf(act.stage)
      return {
        ...shapeActivation(act, contacts, today),
        o_que_fazer_na_etapa: st.todo,
        contatos: mine.map(c => shapeContact(c, today)),
        historico: (events ?? []).map(e => ({
          quando: new Date(e.created_at as string).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }),
          de_etapa: e.from_stage, para_etapa: e.to_stage, responsavel: e.owner, motivo: e.note, por: e.created_by,
        })),
        resultado: resultBlock(act, contacts),
      }
    },
  },
  {
    name: 'inf_criar_ativacao',
    description: 'Abre uma ativação com influenciador para um cliente. Ela começa na etapa 1 (Perfil, objetivo e verba): o Hub cria a tarefa para o responsável (padrão Gabriel) e avisa no celular. Confirme cliente, objetivo e verba com o Gustavo antes de criar.',
    inputSchema: {
      type: 'object',
      properties: {
        cliente_id: { type: 'string', description: 'Id de listar_clientes (obrigatório).' },
        objetivo: { type: 'string', description: 'Ex.: divulgar a inauguração, vender o produto X.' },
        pacote: { type: 'string', description: 'O que cada influenciador entrega, ex.: 1 reels + 3 stories.' },
        verba: { type: 'number', description: 'Verba total em R$.' },
        sem_verba: { type: 'boolean', description: 'true se o cliente ainda não definiu verba (a OWL cota e leva opções).' },
        inicio: { type: 'string', description: 'Início do período, AAAA-MM-DD.' },
        fim: { type: 'string', description: 'Fim do período, AAAA-MM-DD.' },
        segmento: { type: 'string', description: 'Tipo de perfil, ex.: gastronomia, mães, fitness.' },
        regiao: { type: 'string' },
        contato_no_cliente: { type: 'string', description: 'Quem fala pelo cliente.' },
        observacoes: { type: 'string' },
        responsavel: { type: 'string', description: 'Quem toca a etapa 1 (padrão Gabriel).' },
      },
      required: ['cliente_id'],
      additionalProperties: false,
    },
    async run(a) {
      const db = createServiceClient()
      const client = await getClient(db, a.cliente_id)
      const body: Record<string, unknown> = { client_id: client.id }
      put(body, 'objective', optStr(a.objetivo, 'objetivo', 1000))
      put(body, 'package', optStr(a.pacote, 'pacote', 1000))
      put(body, 'budget', optNum(a.verba, 'verba'))
      put(body, 'budget_open', optBool(a.sem_verba, 'sem_verba'))
      put(body, 'period_start', optDate(a.inicio, 'inicio'))
      put(body, 'period_end', optDate(a.fim, 'fim'))
      put(body, 'segment', optStr(a.segmento, 'segmento', 200))
      put(body, 'region', optStr(a.regiao, 'regiao', 200))
      put(body, 'client_contact', optStr(a.contato_no_cliente, 'contato_no_cliente', 200))
      put(body, 'notes', optStr(a.observacoes, 'observacoes', 4000))
      put(body, 'stage_owner', optStr(a.responsavel, 'responsavel', 80))
      const res = await createActivation(db, body, MCP_AUTHOR)
      if ('error' in res && res.error) return dbErr(res.error)
      const act = (res as { data: Activation }).data
      return { criada: true, ...shapeActivation(act, [], todayBRT()), proximo_passo: stageOf(1).todo }
    },
  },
  {
    name: 'inf_mudar_etapa',
    description: 'Leva a ativação para outra etapa (1 a 7) e/ou troca o responsável. O Hub conclui a tarefa da etapa anterior, cria a tarefa da nova etapa para o responsável e avisa no celular. Etapas: 1 Perfil, objetivo e verba (Gabriel) · 2 Buscar e pedir orçamento (Mariana) · 3 Cliente aprova nomes e valores (Gabriel) · 4 Negociar e fechar (Thomas) · 5 Data e briefing (Mariana) · 6 Aprovar o conteúdo (Gabriel/Julia) · 7 Resultado (Mariana). Voltar etapa é permitido (ex.: cliente recusou tudo → 2); informe o motivo.',
    inputSchema: {
      type: 'object',
      properties: {
        ativacao_id: { type: 'string' },
        etapa: { type: 'number', description: '1 a 7. Omita para só trocar o responsável.' },
        responsavel: { type: 'string', description: 'Nome de quem assume (padrão: o dono da etapa).' },
        motivo: { type: 'string', description: 'Opcional; vai para o histórico e para o aviso.' },
      },
      required: ['ativacao_id'],
      additionalProperties: false,
    },
    async run(a) {
      const db = createServiceClient()
      const act = await getActivation(db, a.ativacao_id)
      const etapa = optNum(a.etapa, 'etapa', { int: true, min: 1 })
      if (etapa != null && etapa > 7) return fail('"etapa" vai de 1 a 7.')
      const responsavel = optStr(a.responsavel, 'responsavel', 80)
      if (etapa == null && !responsavel) return fail('Informe "etapa" e/ou "responsavel".')
      if (responsavel) {
        const names = await memberNames(db)
        const first = responsavel.split(/\s+/)[0].toLowerCase()
        if (!names.some(n => n.toLowerCase().split(/\s+/)[0] === first)) return fail(`"${responsavel}" não é da equipe do Hub. Equipe: ${names.join(', ')}.`)
      }
      const body: Record<string, unknown> = {}
      if (etapa != null) body.stage = etapa
      if (responsavel) body.stage_owner = responsavel
      put(body, 'note', optStr(a.motivo, 'motivo', 1000))
      const res = await updateActivation(db, act.id, body, MCP_AUTHOR)
      if (res.error) return dbErr(res.error)
      const upd = res.data as Activation
      const st = stageOf(upd.stage)
      return {
        ok: true,
        de_etapa: act.stage,
        para_etapa: upd.stage,
        etapa_nome: st.label,
        responsavel: upd.stage_owner,
        prazo_etapa: upd.stage_due,
        o_que_fazer: st.todo,
        aviso: upd.stage !== act.stage || upd.stage_owner !== act.stage_owner ? `Tarefa criada e aviso enviado para ${upd.stage_owner}.` : 'Nada mudou.',
        link: actLink(upd.id),
      }
    },
  },
  {
    name: 'inf_atualizar_ativacao',
    description: 'Edita os dados de uma ativação (objetivo, pacote, verba, período, segmento, região, contato no cliente, observações, prazo da etapa) ou muda a situação para concluida/cancelada (ou andamento para reabrir). Para mudar de etapa use inf_mudar_etapa.',
    inputSchema: {
      type: 'object',
      properties: {
        ativacao_id: { type: 'string' },
        objetivo: { type: ['string', 'null'] },
        pacote: { type: ['string', 'null'] },
        verba: { type: ['number', 'null'] },
        sem_verba: { type: 'boolean' },
        inicio: { type: ['string', 'null'], description: 'AAAA-MM-DD' },
        fim: { type: ['string', 'null'], description: 'AAAA-MM-DD' },
        segmento: { type: ['string', 'null'] },
        regiao: { type: ['string', 'null'] },
        contato_no_cliente: { type: ['string', 'null'] },
        observacoes: { type: ['string', 'null'] },
        prazo_etapa: { type: ['string', 'null'], description: 'Novo prazo da etapa atual, AAAA-MM-DD.' },
        situacao: { type: 'string', enum: ['andamento', 'concluida', 'cancelada'] },
      },
      required: ['ativacao_id'],
      additionalProperties: false,
    },
    async run(a) {
      const db = createServiceClient()
      const act = await getActivation(db, a.ativacao_id)
      const body: Record<string, unknown> = {}
      put(body, 'objective', optStr(a.objetivo, 'objetivo', 1000))
      put(body, 'package', optStr(a.pacote, 'pacote', 1000))
      put(body, 'budget', optNum(a.verba, 'verba'))
      put(body, 'budget_open', optBool(a.sem_verba, 'sem_verba'))
      put(body, 'period_start', optDate(a.inicio, 'inicio'))
      put(body, 'period_end', optDate(a.fim, 'fim'))
      put(body, 'segment', optStr(a.segmento, 'segmento', 200))
      put(body, 'region', optStr(a.regiao, 'regiao', 200))
      put(body, 'client_contact', optStr(a.contato_no_cliente, 'contato_no_cliente', 200))
      put(body, 'notes', optStr(a.observacoes, 'observacoes', 4000))
      put(body, 'stage_due', optDate(a.prazo_etapa, 'prazo_etapa'))
      const situacao = optEnum(a.situacao, 'situacao', ['andamento', 'concluida', 'cancelada'] as const)
      if (situacao) body.status = situacao
      if (!Object.keys(body).length) return fail('Nada para atualizar: informe pelo menos um campo.')
      const res = await updateActivation(db, act.id, body, MCP_AUTHOR)
      if (res.error) return dbErr(res.error)
      return { ok: true, ...shapeActivation(res.data as Activation, await allContacts(db), todayBRT()) }
    },
  },
  {
    name: 'inf_listar_contatos',
    description: 'Lista os contatos com influenciadores (a base inteira ou os candidatos de uma ativação): status, valor pedido, prazo de resposta, finalista, decisão do cliente e, para os fechados, valor fechado, contrato, postagem, conteúdo e números. Filtros opcionais.',
    inputSchema: {
      type: 'object',
      properties: {
        ativacao_id: { type: 'string', description: 'Só os candidatos desta ativação.' },
        cliente_id: { type: 'string' },
        status: { type: 'string', enum: STATUS_KEYS },
        filtro: { type: 'string', enum: ['prazo_vencido', 'aguardando_resposta', 'fechados', 'para_aprovar', 'videos_atrasados', 'postagens_da_semana'], description: 'Atalhos da Visão geral.' },
        busca: { type: 'string', description: 'Parte do nome ou do @.' },
        limite: { type: 'number', description: 'Padrão 200, máximo 1000.' },
      },
      additionalProperties: false,
    },
    async run(a) {
      const db = createServiceClient()
      const today = todayBRT()
      if (a.ativacao_id !== undefined) await getActivation(db, a.ativacao_id)
      if (a.cliente_id !== undefined) await getClient(db, a.cliente_id)
      const status = optEnum(a.status, 'status', STATUS_KEYS)
      const filtro = optEnum(a.filtro, 'filtro', ['prazo_vencido', 'aguardando_resposta', 'fechados', 'para_aprovar', 'videos_atrasados', 'postagens_da_semana'] as const)
      const limite = optNum(a.limite, 'limite', { int: true, min: 1 }) ?? 200
      let rows = await allContacts(db)
      if (a.ativacao_id) rows = rows.filter(r => r.activation_id === a.ativacao_id)
      if (a.cliente_id) rows = rows.filter(r => r.client_id === a.cliente_id)
      if (status) rows = rows.filter(r => r.status === status)
      const week = weekRange(today)
      if (filtro === 'prazo_vencido') rows = rows.filter(r => isOverdue(r, today) || r.status === 'sem_resposta')
      if (filtro === 'aguardando_resposta') rows = rows.filter(r => r.status === 'a_contatar')
      if (filtro === 'fechados') rows = rows.filter(isDeal)
      if (filtro === 'para_aprovar') rows = rows.filter(awaitsApproval)
      if (filtro === 'videos_atrasados') rows = rows.filter(r => r.activation_id && isContentLate(r, today))
      if (filtro === 'postagens_da_semana') rows = rows.filter(r => r.post_date && r.post_date >= week.from && r.post_date <= week.to)
      if (typeof a.busca === 'string' && a.busca.trim()) {
        const k = a.busca.trim().toLowerCase().replace(/^@/, '')
        rows = rows.filter(r => r.name.toLowerCase().includes(k) || (r.instagram ?? '').toLowerCase().includes(k))
      }
      const max = Math.min(limite, 1000)
      return { total: rows.length, mostrando: Math.min(rows.length, max), contatos: rows.slice(0, max).map(r => shapeContact(r, today)) }
    },
  },
  {
    name: 'inf_criar_contatos',
    description: 'Adiciona influenciadores. Com "ativacao_id" eles entram como candidatos da ativação (etapa 2): status Aguardando resposta, pedido hoje e prazo de resposta de 72h, responsável Mariana; quem já está na ativação é pulado e dados que já temos do mesmo @ vêm junto. Sem ativação, entram soltos na base de Contatos (informe cliente_id se for de um cliente). Aceita vários de uma vez.',
    inputSchema: {
      type: 'object',
      properties: {
        ativacao_id: { type: 'string', description: 'Ativação em que eles entram como candidatos (recomendado).' },
        cliente_id: { type: 'string', description: 'Só para contatos soltos, sem ativação.' },
        contatos: {
          type: 'array',
          description: 'Até 50 por chamada. Informe nome ou instagram.',
          items: { type: 'object', properties: CONTACT_PROPS, additionalProperties: false },
        },
      },
      required: ['contatos'],
      additionalProperties: false,
    },
    async run(a) {
      if (!Array.isArray(a.contatos) || a.contatos.length === 0) return fail('Envie pelo menos um influenciador em "contatos".')
      if (a.contatos.length > 50) return fail('No máximo 50 por chamada. Divida a lista.')
      const db = createServiceClient()
      const act = a.ativacao_id !== undefined ? await getActivation(db, a.ativacao_id) : null
      const client = !act && a.cliente_id !== undefined ? await getClient(db, a.cliente_id) : null
      // valida tudo antes de gravar
      const input = a.contatos.map((raw, i) => {
        if (!raw || typeof raw !== 'object') return fail(`Contato ${i + 1}: formato inválido.`)
        try {
          const b = contactBody(raw as Record<string, unknown>)
          if (!b.name && !b.instagram) return fail('informe "nome" ou "instagram".')
          return b
        } catch (e) {
          return fail(`Contato ${i + 1}: ${e instanceof Error ? e.message : 'inválido'}`)
        }
      })
      const today = todayBRT()
      const all = await allContacts(db)
      const criados: ReturnType<typeof shapeContact>[] = []
      const pulados: { contato: string; motivo: string }[] = []
      for (const b of input) {
        const label = String(b.instagram ?? b.name)
        if (act) {
          const res = await addCandidate(db, act, b, all)
          if (res.error !== undefined) { pulados.push({ contato: label, motivo: res.error }); continue }
          criados.push(shapeContact(res.data, today))
        } else {
          const res = await createContact(db, { ...b, name: b.name ?? b.instagram, client_id: client?.id ?? null, responsible: b.responsible ?? 'Mariana' })
          if (res.error !== undefined) { pulados.push({ contato: label, motivo: res.error }); continue }
          criados.push(shapeContact(res.data, today))
        }
      }
      return {
        criados: criados.length,
        pulados: pulados.length,
        onde: act ? `Ativação ${act.clients?.name ?? ''} · candidatos` : 'Influenciadores → Contatos',
        link: act ? actLink(act.id) : `${BASE_URL}/influenciadores?tela=contatos`,
        contatos_criados: criados,
        contatos_pulados: pulados,
      }
    },
  },
  {
    name: 'inf_atualizar_contato',
    description: 'Atualiza um contato/candidato. Serve para todas as etapas: status e valor pedido (etapa 2; status de volta para a_contatar reabre o prazo de 72h), prazo de resposta, finalista e recomendação da OWL (etapa 3), valor fechado, condição de pagamento e contrato (etapa 4; valor fechado muda o status para Fechado), data/horário da postagem, prazo do vídeo, briefing, link do conteúdo, status do conteúdo e link da postagem (etapas 5 e 6). Colar link do conteúdo manda para aprovação e avisa Gabriel e Julia; status_conteudo ajuste ou aprovado avisa a Mariana; publicado marca o contato como Publicado. Para números da etapa 7 use inf_registrar_resultados. Use null para limpar um campo.',
    inputSchema: {
      type: 'object',
      properties: {
        contato_id: { type: 'string', description: 'Id de inf_listar_contatos ou inf_ver_ativacao.' },
        ...CONTACT_PROPS,
        status: { type: 'string', enum: STATUS_KEYS, description: 'a_contatar = Aguardando resposta; sem_resposta; em_contato; negociando; fechado; video_gravado; aguardando_aprovacao; publicado; recusado.' },
        prazo_resposta: { type: ['string', 'null'], description: 'AAAA-MM-DD' },
        finalista: { type: 'boolean' },
        recomendacao_owl: { type: ['string', 'null'], description: 'Por que a OWL recomenda (aparece para o cliente no link).' },
        valor_fechado: { type: ['number', 'null'] },
        condicao_pagamento: { type: ['string', 'null'], description: 'Ex.: 50% no fechamento e 50% depois da postagem.' },
        contrato: { type: ['string', 'null'], enum: ['pendente', 'enviado', 'assinado', null] },
        data_postagem: { type: ['string', 'null'], description: 'AAAA-MM-DD' },
        horario_postagem: { type: ['string', 'null'], description: 'HH:MM' },
        prazo_video: { type: ['string', 'null'], description: 'Até quando o vídeo deve chegar, AAAA-MM-DD.' },
        link_briefing: { type: ['string', 'null'] },
        link_conteudo: { type: ['string', 'null'] },
        status_conteudo: { type: ['string', 'null'], enum: ['aguardando', 'aprovado', 'ajuste', 'publicado', null], description: 'null = esperando o vídeo.' },
        link_postagem: { type: ['string', 'null'] },
      },
      required: ['contato_id'],
      additionalProperties: false,
    },
    async run(a) {
      if (!isUuid(a.contato_id)) return fail('"contato_id" inválido. Use um id de inf_listar_contatos.')
      const db = createServiceClient()
      const { contato_id, ...rest } = a
      const body = contactBody(rest)
      if (body.name === null) return fail('"nome" não pode ficar vazio.')
      put(body, 'status', optEnum(a.status, 'status', STATUS_KEYS) ?? undefined)
      put(body, 'response_due', optDate(a.prazo_resposta, 'prazo_resposta'))
      put(body, 'finalist', optBool(a.finalista, 'finalista'))
      put(body, 'recommendation', optStr(a.recomendacao_owl, 'recomendacao_owl', 2000))
      put(body, 'closed_value', optNum(a.valor_fechado, 'valor_fechado'))
      put(body, 'payment_terms', optStr(a.condicao_pagamento, 'condicao_pagamento', 500))
      put(body, 'contract_status', optEnum(a.contrato, 'contrato', ['pendente', 'enviado', 'assinado'] as const))
      put(body, 'post_date', optDate(a.data_postagem, 'data_postagem'))
      if (a.horario_postagem !== undefined && a.horario_postagem !== null && a.horario_postagem !== '' && !isTime(a.horario_postagem)) return fail('"horario_postagem" deve ser HH:MM.')
      put(body, 'post_time', optStr(a.horario_postagem, 'horario_postagem', 5))
      put(body, 'content_due', optDate(a.prazo_video, 'prazo_video'))
      put(body, 'briefing_url', optStr(a.link_briefing, 'link_briefing', 1000))
      put(body, 'content_url', optStr(a.link_conteudo, 'link_conteudo', 1000))
      put(body, 'content_status', optEnum(a.status_conteudo, 'status_conteudo', ['aguardando', 'aprovado', 'ajuste', 'publicado'] as const))
      put(body, 'post_url', optStr(a.link_postagem, 'link_postagem', 1000))
      if (!Object.keys(body).length) return fail('Nada para atualizar: informe pelo menos um campo.')
      const res = await updateContact(db, contato_id as string, body)
      if (res.error !== undefined) return fail(res.error)
      const row = res.data
      return { ok: true, contato: shapeContact(row, todayBRT()), link: row.activation_id ? actLink(row.activation_id) : `${BASE_URL}/influenciadores?tela=contatos` }
    },
  },
  {
    name: 'inf_registrar_resultados',
    description: 'Etapa 7: registra os números de um influenciador fechado (alcance, visualizações, interações, seguidores novos do cliente e observações) e devolve o resumo atualizado da ativação (total investido, alcance total, custo por mil visualizações) com o texto pronto para o relatório do cliente. Os números entram no relatório de tarefas de sexta.',
    inputSchema: {
      type: 'object',
      properties: {
        contato_id: { type: 'string' },
        alcance: { type: ['number', 'null'] },
        visualizacoes: { type: ['number', 'null'] },
        interacoes: { type: ['number', 'null'] },
        seguidores_novos: { type: ['number', 'null'], description: 'Seguidores novos do cliente vindos dessa postagem.' },
        observacoes: { type: ['string', 'null'] },
        link_postagem: { type: ['string', 'null'] },
      },
      required: ['contato_id'],
      additionalProperties: false,
    },
    async run(a) {
      if (!isUuid(a.contato_id)) return fail('"contato_id" inválido. Use um id de inf_listar_contatos.')
      const db = createServiceClient()
      const body: Record<string, unknown> = {}
      put(body, 'reach', optNum(a.alcance, 'alcance', { int: true }))
      put(body, 'views', optNum(a.visualizacoes, 'visualizacoes', { int: true }))
      put(body, 'interactions', optNum(a.interacoes, 'interacoes', { int: true }))
      put(body, 'new_followers', optNum(a.seguidores_novos, 'seguidores_novos', { int: true }))
      put(body, 'result_notes', optStr(a.observacoes, 'observacoes', 4000))
      put(body, 'post_url', optStr(a.link_postagem, 'link_postagem', 1000))
      if (!Object.keys(body).length) return fail('Informe pelo menos um número.')
      const res = await updateContact(db, a.contato_id as string, body)
      if (res.error !== undefined) return fail(res.error)
      const row = res.data
      const today = todayBRT()
      if (!row.activation_id) return { ok: true, contato: shapeContact(row, today) }
      const act = await getActivation(db, row.activation_id)
      return { ok: true, contato: shapeContact(row, today), resumo_da_ativacao: resultBlock(act, await allContacts(db)), link: actLink(act.id) }
    },
  },
]
