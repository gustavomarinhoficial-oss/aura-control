import { createServiceClient } from '@/lib/supabase/server'
import { ToolError } from './errors'
import type { Tool } from './tools'
import { countPostponed, fridayOf, isPostponement, logDueChange, needsReview, type DueChange } from '@/lib/tasks/due'
import { describeRecurrence, initialLastRun, nextRun, parseSchedule, WEEKDAY_LONG, type Recurrence } from '@/lib/tasks/recurrence'
import { templateChecklist } from '@/lib/tasks/recurrenceRunner'
import { addComment, listComments } from '@/lib/tasks/comments'

// Tarefas pelo conector (somente leitura): o que foi pedido, o que está aberto e o que foi concluído.
// Mesmo escopo "conteudo" das ferramentas de posts. Datas em AAAA-MM-DD no fuso de Brasília.
// Status no Hub: pendente (a fazer), em_andamento, aguardando_cliente (com data de retorno), concluido.
// Prazo: "fixa" (data real) ou "ate_sexta" (vai para a sexta da semana; se passar, fica "revisar"). Mudanças de prazo ficam no histórico.

const BASE_URL = (process.env.PUBLIC_BASE_URL || 'https://hub.owlcreative.club').replace(/\/$/, '')
const fail = (msg: string): never => { throw new ToolError(msg) }
type DB = ReturnType<typeof createServiceClient>

const isUuid = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)
const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v + 'T12:00:00Z')) && new Date(v + 'T12:00:00Z').toISOString().startsWith(v)
const todayBR = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
const brDate = (ts: string | null | undefined) => (ts ? new Date(ts).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }) : null)
const addDays = (d: string, n: number) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10) }

const STATUS_LABEL: Record<string, string> = { pendente: 'a fazer', em_andamento: 'em andamento', aguardando_cliente: 'aguardando cliente', concluido: 'concluída' }
const STATUS_ALIAS: Record<string, string> = {
  pendente: 'pendente', a_fazer: 'pendente', afazer: 'pendente', 'a fazer': 'pendente', aberta: 'pendente',
  em_andamento: 'em_andamento', andamento: 'em_andamento', 'em andamento': 'em_andamento', fazendo: 'em_andamento',
  concluido: 'concluido', concluida: 'concluido', 'concluída': 'concluido', feito: 'concluido', feita: 'concluido',
  aguardando_cliente: 'aguardando_cliente', aguardando: 'aguardando_cliente', 'aguardando cliente': 'aguardando_cliente', esperando_cliente: 'aguardando_cliente', 'esperando cliente': 'aguardando_cliente',
}
const STATUS_ENUM = ['a_fazer', 'em_andamento', 'aguardando_cliente', 'concluida', 'pendente', 'concluido']
const WRITE_STATUS_ENUM = ['a_fazer', 'em_andamento', 'aguardando_cliente', 'concluida']

const TASK_COLS_BASE = '*, clients(id, name), leads(id, company_name), task_assignees(members(id, name))'
const TASK_COLS = `${TASK_COLS_BASE}, task_due_changes(old_date, new_date, changed_by, reason, changed_at)`
// Se o histórico de prazo (migration 070) ainda não existe, busca sem ele
async function selectTasks<T>(run: (cols: string) => PromiseLike<{ data: T; error: { message: string } | null }>) {
  const r = await run(TASK_COLS)
  return r.error && /task_due_changes/.test(r.error.message) ? run(TASK_COLS_BASE) : r
}

interface TaskRow {
  id: string; title: string; description: string | null; status: string; priority: string | null
  due_date: string | null; due_time?: string | null; created_at: string; completed_at?: string | null
  workspace?: string | null; is_global?: boolean | null; client_id: string | null; lead_id?: string | null
  clients: { id: string; name: string } | null
  leads: { id: string; company_name: string } | null
  task_assignees: { members: { id: string; name: string } | null }[] | null
  follow_up_date?: string | null
  due_kind?: string | null
  task_due_changes?: DueChange[] | null
}

const responsaveis = (t: TaskRow) => (t.task_assignees ?? []).map(a => a.members).filter((m): m is { id: string; name: string } => !!m)

// Data de conclusão: a gravada; se a tarefa é antiga e não tem, usa a data de criação como aproximação
// (a tabela de tarefas não tem "atualizado em") e avisa no retorno.
function conclusao(t: TaskRow): { data: string | null; aproximado: boolean } {
  if (t.status !== 'concluido') return { data: null, aproximado: false }
  if (t.completed_at) return { data: brDate(t.completed_at), aproximado: false }
  return { data: brDate(t.created_at), aproximado: true }
}

function shapeTask(t: TaskRow) {
  const c = conclusao(t)
  const open = t.status !== 'concluido'
  return {
    id: t.id,
    titulo: t.title,
    descricao: t.description,
    cliente: t.clients ? { id: t.clients.id, nome: t.clients.name } : null,
    lead: t.leads ? { id: t.leads.id, nome: t.leads.company_name } : null,
    todos_os_clientes: !!t.is_global,
    sem_cliente: !t.client_id && !t.lead_id && !t.is_global,
    empresa: t.workspace === 'fdmc' ? 'FDMC' : 'OWL',
    status: t.status,
    status_descricao: STATUS_LABEL[t.status] ?? t.status,
    data_retorno: t.status === 'aguardando_cliente' ? t.follow_up_date ?? null : null,
    responsaveis: responsaveis(t).map(m => ({ id: m.id, nome: m.name })),
    prioridade: t.priority,
    prazo: t.due_date,
    prazo_horario: t.due_time ? t.due_time.slice(0, 5) : null,
    tipo_prazo: t.due_kind === 'ate_sexta' ? 'ate_sexta' : 'data_fixa',
    revisar: needsReview(t),
    adiamentos: countPostponed(t.task_due_changes),
    // aguardando cliente não conta como atrasada
    atrasada: open && t.status !== 'aguardando_cliente' && !!t.due_date && t.due_date < todayBR(),
    criado_em: brDate(t.created_at),
    concluido_em: c.data,
    concluido_em_aproximado: c.aproximado,
    concluido_por: null, // o Hub não registra quem concluiu
    link: `${BASE_URL}${t.workspace === 'fdmc' ? '/fdmc/tarefas' : '/tarefas'}?task=${t.id}`,
  }
}

// Comentários da tarefa (os links dos anexos valem 1 hora)
async function comentarios(db: DB, taskId: string) {
  const list = await listComments(db, taskId).catch(() => [])
  return list.map(c => ({
    id: c.id, autor: c.author, quando: new Date(c.created_at).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }),
    texto: c.body, link: c.link, ...(c.attachment_name && { anexo: { nome: c.attachment_name, link_1h: c.attachment_url } }),
  }))
}

function historicoPrazo(t: TaskRow) {
  return [...(t.task_due_changes ?? [])].sort((x, y) => x.changed_at.localeCompare(y.changed_at)).map(c => ({
    de: c.old_date, para: c.new_date, mudado_por: c.changed_by, motivo: c.reason,
    quando: new Date(c.changed_at).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }), adiamento: isPostponement(c),
  }))
}

async function getClientName(db: DB, id: unknown): Promise<{ id: string; name: string }> {
  if (!isUuid(id)) return fail('"cliente_id" inválido. Use um id de listar_clientes.')
  const { data } = await db.from('clients').select('id, name').eq('id', id).maybeSingle()
  return (data as { id: string; name: string }) ?? fail('Cliente não encontrado. Use listar_clientes.')
}

function parsePeriod(a: Record<string, unknown>, required: boolean) {
  if (required && (a.data_inicio === undefined || a.data_fim === undefined)) return fail('Informe "data_inicio" e "data_fim" (AAAA-MM-DD).')
  if (a.data_inicio !== undefined && !isDate(a.data_inicio)) return fail('"data_inicio" deve estar no formato AAAA-MM-DD.')
  if (a.data_fim !== undefined && !isDate(a.data_fim)) return fail('"data_fim" deve estar no formato AAAA-MM-DD.')
  const de = a.data_inicio as string | undefined
  const ate = a.data_fim as string | undefined
  if (de && ate && de > ate) return fail('"data_inicio" não pode ser depois de "data_fim".')
  return { de, ate }
}
const inRange = (d: string | null, de?: string, ate?: string) => !!d && (!de || d >= de) && (!ate || d <= ate)

// Busca as tarefas (de um cliente ou todas); os filtros de data/responsável são aplicados depois, já no fuso de Brasília
async function fetchTasks(db: DB, clientId?: string, status?: string, templates = false): Promise<TaskRow[]> {
  const go = (withTemplateFilter: boolean) => selectTasks(cols => {
    let q = db.from('tasks').select(cols).order('created_at', { ascending: false }).limit(3000)
    if (clientId) q = q.eq('client_id', clientId)
    if (status) q = q.eq('status', status)
    // modelos ficam fora das listas e dos resumos
    if (withTemplateFilter) q = q.eq('is_template', templates)
    return q
  })
  let { data, error } = await go(true)
  if (error && /is_template/.test(error.message)) {
    if (templates) return []
    ;({ data, error } = await go(false))
  }
  if (error) return fail(`Erro ao listar tarefas: ${error.message}`)
  return (data ?? []) as unknown as TaskRow[]
}

const matchResponsavel = (t: TaskRow, nome: string) => {
  const n = nome.trim().toLowerCase()
  return responsaveis(t).some(m => m.name.toLowerCase().includes(n) || m.id === nome)
}

export const TASK_TOOLS: Tool[] = [
  {
    name: 'listar_tarefas',
    description: 'Lista as tarefas da aba Tarefas (o que foi pedido, o que está aberto e o que foi concluído), da mais recente para a mais antiga. Filtros opcionais: cliente, status, responsável e período (por data de criação ou de conclusão).',
    inputSchema: {
      type: 'object',
      properties: {
        cliente_id: { type: 'string', description: 'Id do cliente (de listar_clientes), opcional.' },
        status: { type: 'string', enum: STATUS_ENUM, description: 'a_fazer (pendente), em_andamento, aguardando_cliente ou concluida, opcional.' },
        responsavel: { type: 'string', description: 'Nome (ou parte do nome) de quem é responsável, opcional. Ex.: Julia.' },
        data_inicio: { type: 'string', description: 'Data inicial (AAAA-MM-DD), opcional.' },
        data_fim: { type: 'string', description: 'Data final (AAAA-MM-DD), opcional.' },
        filtrar_por: { type: 'string', enum: ['criacao', 'conclusao'], description: 'A qual data o período se aplica. Padrão: criacao.' },
        limite: { type: 'number', description: 'Máximo de tarefas (padrão 100, máximo 500).' },
      },
      additionalProperties: false,
    },
    async run(a) {
      const db = createServiceClient()
      const client = a.cliente_id !== undefined ? await getClientName(db, a.cliente_id) : null
      let status: string | undefined
      if (a.status !== undefined) status = STATUS_ALIAS[String(a.status).toLowerCase().trim()] ?? fail('"status" inválido. Use a_fazer, em_andamento, aguardando_cliente ou concluida.')
      const { de, ate } = parsePeriod(a, false)
      const por = a.filtrar_por === undefined ? 'criacao' : a.filtrar_por === 'criacao' || a.filtrar_por === 'conclusao' ? a.filtrar_por : fail('"filtrar_por" deve ser criacao ou conclusao.')
      const limite = a.limite === undefined ? 100 : Number.isInteger(a.limite) && (a.limite as number) > 0 ? Math.min(a.limite as number, 500) : fail('"limite" deve ser um número inteiro maior que zero.')
      if (a.responsavel !== undefined && (typeof a.responsavel !== 'string' || !a.responsavel.trim())) return fail('"responsavel" inválido.')

      let rows = (await fetchTasks(db, client?.id, status)).map(t => ({ t, s: shapeTask(t) }))
      if (a.responsavel) rows = rows.filter(r => matchResponsavel(r.t, a.responsavel as string))
      if (de || ate) rows = rows.filter(r => inRange(por === 'conclusao' ? r.s.concluido_em : r.s.criado_em, de, ate))
      if (por === 'conclusao') rows.sort((x, y) => (y.s.concluido_em ?? '').localeCompare(x.s.concluido_em ?? '') || y.t.created_at.localeCompare(x.t.created_at))
      const total = rows.length
      return {
        cliente: client?.name ?? null,
        filtros: { status: status ?? null, responsavel: a.responsavel ?? null, data_inicio: de ?? null, data_fim: ate ?? null, filtrar_por: por },
        total,
        mostrando: Math.min(total, limite),
        tarefas: rows.slice(0, limite).map(r => r.s),
      }
    },
  },
  {
    name: 'ver_tarefa',
    description: 'Mostra tudo de uma tarefa: descrição, cliente, responsáveis, status (inclusive aguardando cliente e a data de retorno), prazo e tipo de prazo, histórico de mudanças de prazo (com motivo), datas de criação e conclusão, o checklist (subtarefas) e os comentários (texto, link e anexo, com autor e data).',
    inputSchema: {
      type: 'object',
      properties: { tarefa_id: { type: 'string', description: 'Id da tarefa (de listar_tarefas).' } },
      required: ['tarefa_id'],
      additionalProperties: false,
    },
    async run(a) {
      if (!isUuid(a.tarefa_id)) return fail('"tarefa_id" inválido. Use um id de listar_tarefas.')
      const db = createServiceClient()
      const { data, error } = await selectTasks(cols => db.from('tasks').select(cols).eq('id', a.tarefa_id as string).maybeSingle())
      if (error) return fail(`Erro ao buscar a tarefa: ${error.message}`)
      if (!data) return fail('Tarefa não encontrada.')
      const { data: items } = await db.from('task_items').select('id, title, completed, position').eq('task_id', a.tarefa_id).order('position')
      const list = (items ?? []) as { id: string; title: string; completed: boolean }[]
      return {
        ...shapeTask(data as unknown as TaskRow),
        checklist: list.map(i => ({ id: i.id, item: i.title, feito: i.completed })),
        checklist_resumo: list.length ? `${list.filter(i => i.completed).length} de ${list.length} feitos` : null,
        historico_prazo: historicoPrazo(data as unknown as TaskRow),
        comentarios: await comentarios(db, (data as unknown as TaskRow).id),
        observacao: 'O Hub registra o histórico de prazo, mas não o histórico de status nem quem concluiu a tarefa; só a data de conclusão.',
      }
    },
  },
  {
    name: 'listar_modelos',
    description: 'Lista os modelos de tarefa (tarefas prontas para reaproveitar, ex.: "Ativação com influenciador v2"), com descrição e checklist. Para criar uma tarefa a partir de um modelo, use criar_tarefa com "modelo_id" e informe cliente, prazo e responsáveis.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    async run() {
      const db = createServiceClient()
      const rows = await fetchTasks(db, undefined, undefined, true)
      const ids = rows.map(t => t.id)
      const { data: items } = ids.length ? await db.from('task_items').select('task_id, title, position').in('task_id', ids).order('position') : { data: [] }
      return {
        total: rows.length,
        modelos: rows.map(t => ({
          id: t.id, titulo: t.title, descricao: t.description, empresa: t.workspace ?? 'owl',
          checklist: (items ?? []).filter(i => i.task_id === t.id).map(i => i.title),
        })),
      }
    },
  },
  {
    name: 'listar_tarefas_recorrentes',
    description: 'Lista as tarefas recorrentes (regras que criam uma tarefa sozinhas, ex.: "toda segunda às 10:00, Mariana manda mensagem de início de semana"), com quando roda, responsáveis, se está ativa e a próxima criação.',
    inputSchema: { type: 'object', properties: { empresa: { type: 'string', enum: ['owl', 'fdmc'], description: 'Padrão: owl.' } }, additionalProperties: false },
    async run(a) {
      const db = createServiceClient()
      const { data, error } = await db.from('task_recurrences').select('*, clients(name)').eq('workspace', a.empresa === 'fdmc' ? 'fdmc' : 'owl').order('created_at')
      if (error) return fail(/task_recurrences/.test(error.message) ? 'As tarefas recorrentes ainda não foram ativadas no Hub (falta a migration 072).' : error.message)
      const list = await Promise.all((data ?? []).map(r => shapeRecurrence(db, r as Recurrence)))
      return { total: list.length, recorrentes: list }
    },
  },
  {
    name: 'relatorios_tarefas',
    description: 'Histórico guardado das tarefas da OWL: toda sexta às 16h o Hub salva um relatório da semana (segunda a sexta) com o que foi concluído, criado, atrasado, aguardando cliente, adiado (com motivos), por pessoa e por cliente, e o que vence na semana seguinte. Use para perguntas tipo "o que aconteceu em outubro de 2026?". Devolve os relatórios semanais salvos dentro do período (a situação de cada semana como estava naquela sexta). Se não houver nenhum salvo, monta um na hora com os dados atuais.',
    inputSchema: {
      type: 'object',
      properties: {
        data_inicio: { type: 'string', description: 'AAAA-MM-DD.' },
        data_fim: { type: 'string', description: 'AAAA-MM-DD.' },
      },
      required: ['data_inicio', 'data_fim'],
      additionalProperties: false,
    },
    async run(a) {
      const db = createServiceClient()
      if (!isDate(a.data_inicio) || !isDate(a.data_fim) || a.data_inicio > a.data_fim) return fail('Informe data_inicio e data_fim (AAAA-MM-DD), com início antes do fim.')
      const { data, error } = await db.from('task_reports').select('period_start, period_end, data')
        .eq('kind', 'semanal').gte('period_start', a.data_inicio).lte('period_end', a.data_fim)
        .order('period_start').limit(26)
      if (error && !/task_reports/.test(error.message)) return fail(`Erro ao buscar os relatórios: ${error.message}`)
      if (data?.length) return { origem: 'relatorios_semanais_salvos', semanas: data.length, relatorios: data.map(r => r.data) }
      const { buildTaskReport } = await import('@/lib/tasks/report')
      return { origem: 'gerado_agora', observacao: 'Não havia relatório semanal salvo nesse período; montei com os dados atuais.', relatorio: await buildTaskReport(db, a.data_inicio, a.data_fim) }
    },
  },
  {
    name: 'resumo_tarefas_periodo',
    description: 'Resumo das tarefas num período: concluídas, criadas, abertas com prazo vencido, aguardando cliente (separado, não conta como atraso), abertas com prazo nos próximos 7 dias, adiadas 2x ou mais e contagem por responsável. Pode ser de um cliente ou de todos.',
    inputSchema: {
      type: 'object',
      properties: {
        cliente_id: { type: 'string', description: 'Id do cliente (de listar_clientes), opcional. Sem ele, considera todas as tarefas.' },
        data_inicio: { type: 'string', description: 'Data inicial (AAAA-MM-DD).' },
        data_fim: { type: 'string', description: 'Data final (AAAA-MM-DD).' },
      },
      required: ['data_inicio', 'data_fim'],
      additionalProperties: false,
    },
    async run(a) {
      const db = createServiceClient()
      const client = a.cliente_id !== undefined ? await getClientName(db, a.cliente_id) : null
      const { de, ate } = parsePeriod(a, true)
      const hoje = todayBR()
      const em7 = addDays(hoje, 7)
      const rows = (await fetchTasks(db, client?.id)).map(t => ({ t, s: shapeTask(t) }))
      const open = rows.filter(r => r.t.status !== 'concluido')

      const concluidas = rows.filter(r => inRange(r.s.concluido_em, de, ate)).sort((x, y) => (y.s.concluido_em ?? '').localeCompare(x.s.concluido_em ?? ''))
      const criadas = rows.filter(r => inRange(r.s.criado_em, de, ate))
      const vencidas = open.filter(r => r.s.atrasada).sort((x, y) => x.t.due_date!.localeCompare(y.t.due_date!))
      const aguardando = open.filter(r => r.t.status === 'aguardando_cliente').sort((x, y) => (x.t.follow_up_date ?? '9999').localeCompare(y.t.follow_up_date ?? '9999'))
      const adiadas = open.filter(r => r.s.adiamentos >= 2)
      const proximas = open.filter(r => r.t.due_date && r.t.due_date >= hoje && r.t.due_date <= em7).sort((x, y) => x.t.due_date!.localeCompare(y.t.due_date!))

      const brief = (r: { s: ReturnType<typeof shapeTask> }) => ({
        id: r.s.id, titulo: r.s.titulo, cliente: r.s.cliente?.nome ?? null, status: r.s.status, prazo: r.s.prazo,
        responsaveis: r.s.responsaveis.map(m => m.nome), criado_em: r.s.criado_em, concluido_em: r.s.concluido_em,
        ...(r.s.concluido_em_aproximado && { concluido_em_aproximado: true }), link: r.s.link,
      })

      const porResp = new Map<string, { concluidas: number; criadas: number; abertas: number; vencidas: number }>()
      const bump = (r: { s: ReturnType<typeof shapeTask> }, key: 'concluidas' | 'criadas' | 'abertas' | 'vencidas') => {
        const names = r.s.responsaveis.length ? r.s.responsaveis.map(m => m.nome) : ['Sem responsável']
        for (const n of names) {
          const cur = porResp.get(n) ?? { concluidas: 0, criadas: 0, abertas: 0, vencidas: 0 }
          cur[key]++; porResp.set(n, cur)
        }
      }
      concluidas.forEach(r => bump(r, 'concluidas'))
      criadas.forEach(r => bump(r, 'criadas'))
      open.forEach(r => bump(r, 'abertas'))
      vencidas.forEach(r => bump(r, 'vencidas'))

      const aproximadas = concluidas.filter(r => r.s.concluido_em_aproximado).length
      return {
        cliente: client?.name ?? 'todos os clientes',
        periodo: { data_inicio: de, data_fim: ate },
        hoje,
        totais: { concluidas_no_periodo: concluidas.length, criadas_no_periodo: criadas.length, abertas_agora: open.length, abertas_vencidas: vencidas.length, aguardando_cliente: aguardando.length, abertas_proximos_7_dias: proximas.length, adiadas_2x_ou_mais: adiadas.length },
        concluidas_no_periodo: concluidas.map(brief),
        criadas_no_periodo: criadas.map(brief),
        abertas_vencidas: vencidas.map(brief),
        aguardando_cliente: aguardando.map(r => ({ ...brief(r), data_retorno: r.s.data_retorno })),
        adiadas_2x_ou_mais: adiadas.map(r => ({ ...brief(r), adiamentos: r.s.adiamentos, motivos: historicoPrazo(r.t).filter(h => h.adiamento && h.motivo).map(h => h.motivo) })),
        abertas_proximos_7_dias: proximas.map(brief),
        por_responsavel: [...porResp.entries()].map(([nome, c]) => ({ nome, ...c })).sort((x, y) => y.concluidas - x.concluidas || y.abertas - x.abertas),
        avisos: aproximadas ? [`${aproximadas} tarefa(s) concluída(s) antes do Hub guardar a data de conclusão: a data usada é a de criação (concluido_em_aproximado).`] : [],
      }
    },
  },
]

// ── Escrita ──────────────────────────────────────────────────────────────────
const PRIORITIES = ['baixa', 'media', 'alta']
const isTime = (v: unknown): v is string => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v)
const strOpt = (v: unknown, name: string, max: number): string | null => {
  if (v === undefined || v === null || v === '') return null
  if (typeof v !== 'string') return fail(`"${name}" deve ser texto.`)
  if (v.length > max) return fail(`"${name}" passou de ${max} caracteres.`)
  return v.trim() || null
}
const parseStatus = (v: unknown): string => STATUS_ALIAS[String(v).toLowerCase().trim()] ?? fail('"status" inválido. Use a_fazer, em_andamento, aguardando_cliente ou concluida.')
const parseTipoPrazo = (v: unknown): 'fixa' | 'ate_sexta' => (v === 'ate_sexta' ? 'ate_sexta' : v === 'data_fixa' || v === 'fixa' ? 'fixa' : fail('"tipo_prazo" deve ser data_fixa ou ate_sexta.'))
const parseRetorno = (v: unknown): string => (isDate(v) ? v : fail('"data_retorno" deve estar no formato AAAA-MM-DD.'))
const MCP_AUTHOR = 'Claude (conector)'
const parsePrazo = (v: unknown): string | null => (v === null || v === '' ? null : isDate(v) ? v : fail('"prazo" deve estar no formato AAAA-MM-DD (ou null para tirar o prazo).'))

// Nomes da equipe -> ids. Aceita nome parcial ("Julia"); nome que não existe ou bate com mais de uma pessoa dá erro com a lista.
async function resolveMembers(db: DB, list: unknown): Promise<string[]> {
  if (!Array.isArray(list)) return fail('"responsaveis" deve ser uma lista de nomes, ex.: ["Julia", "Thomas"]. Lista vazia tira todos.')
  const { data } = await db.from('members').select('id, name').order('name')
  const members = (data ?? []) as { id: string; name: string }[]
  const valid = members.map(m => m.name).join(', ')
  const ids: string[] = []
  for (const raw of list) {
    if (typeof raw !== 'string' || !raw.trim()) return fail(`Responsável inválido. Nomes válidos: ${valid}.`)
    const n = raw.trim().toLowerCase()
    const exact = members.filter(m => m.name.toLowerCase() === n || m.name.toLowerCase().split(' ')[0] === n)
    const hits = exact.length ? exact : members.filter(m => m.name.toLowerCase().includes(n))
    if (hits.length === 0) return fail(`Responsável "${raw}" não existe. Nomes válidos: ${valid}.`)
    if (hits.length > 1) return fail(`"${raw}" bate com mais de uma pessoa (${hits.map(h => h.name).join(', ')}). Use o nome completo. Nomes válidos: ${valid}.`)
    if (!ids.includes(hits[0].id)) ids.push(hits[0].id)
  }
  return ids
}

async function loadTask(db: DB, id: unknown): Promise<TaskRow> {
  if (!isUuid(id)) return fail('"tarefa_id" inválido. Use um id de listar_tarefas ou criar_tarefa.')
  const { data, error } = await selectTasks(cols => db.from('tasks').select(cols).eq('id', id).maybeSingle())
  if (error) return fail(`Erro ao buscar a tarefa: ${error.message}`)
  return (data as unknown as TaskRow) ?? fail('Tarefa não encontrada.')
}

async function taskWithChecklist(db: DB, id: string) {
  const t = await loadTask(db, id)
  const { data: items } = await db.from('task_items').select('id, title, completed, position').eq('task_id', id).order('position')
  const list = (items ?? []) as { id: string; title: string; completed: boolean }[]
  return { ...shapeTask(t), historico_prazo: historicoPrazo(t), checklist: list.map(i => ({ id: i.id, item: i.title, feito: i.completed })) }
}

const statusPatch = (status: string) => ({ status, completed_at: status === 'concluido' ? new Date().toISOString() : null })

const checklistList = (v: unknown, name: string): string[] => {
  if (!Array.isArray(v) || v.some(x => typeof x !== 'string' || !x.trim())) return fail(`"${name}" deve ser uma lista de textos.`)
  if (v.length > 50) return fail(`"${name}": no máximo 50 itens por vez.`)
  return (v as string[]).map(x => x.trim().slice(0, 300))
}

async function loadTemplate(db: DB, id: unknown): Promise<{ id: string; title: string; description: string | null }> {
  if (typeof id !== 'string' || !id) return fail('"modelo_id" inválido.')
  const { data, error } = await db.from('tasks').select('id, title, description, is_template').eq('id', id).maybeSingle()
  if (error) return fail(/is_template/.test(error.message) ? 'Os modelos ainda não foram ativados no Hub (falta a migration 072).' : `Erro ao buscar o modelo: ${error.message}`)
  if (!data) return fail('Modelo não encontrado. Use listar_modelos.')
  if (!data.is_template) return fail('Essa tarefa não é um modelo. Use listar_modelos.')
  return data
}

const WEEKDAY_ALIAS: Record<string, number> = {
  domingo: 0, dom: 0, segunda: 1, seg: 1, 'segunda-feira': 1, terca: 2, 'terça': 2, ter: 2, 'terça-feira': 2, 'terca-feira': 2,
  quarta: 3, qua: 3, 'quarta-feira': 3, quinta: 4, qui: 4, 'quinta-feira': 4, sexta: 5, sex: 5, 'sexta-feira': 5, sabado: 6, 'sábado': 6, sab: 6, 'sáb': 6,
}
const parseWeekdays = (v: unknown): number[] => {
  if (!Array.isArray(v)) return fail('"dias_semana" deve ser uma lista, ex.: ["segunda"].')
  return v.map(d => {
    const n = typeof d === 'number' ? d : WEEKDAY_ALIAS[String(d).toLowerCase().trim()]
    return Number.isInteger(n) && n >= 0 && n <= 6 ? n : fail(`Dia da semana inválido: ${d}. Use segunda, terca, quarta, quinta, sexta, sabado ou domingo.`)
  })
}
const brNowHHMM = () => new Date().toLocaleTimeString('en-GB', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' })

async function shapeRecurrence(db: DB, r: Recurrence) {
  const { data: mem } = r.assignee_ids?.length ? await db.from('members').select('id, name').in('id', r.assignee_ids) : { data: [] }
  return {
    id: r.id,
    titulo: r.title,
    descricao: r.description,
    cliente: r.clients?.name ?? (r.is_global ? 'Todos os clientes' : null),
    responsaveis: (mem ?? []).map(m => m.name),
    quando: describeRecurrence(r),
    frequencia: r.frequency,
    dias_semana: r.frequency === 'semanal' ? r.weekdays.map(d => WEEKDAY_LONG[d]) : [],
    dia_do_mes: r.month_day,
    horario: r.run_time,
    ativa: r.active,
    proxima_criacao: nextRun(r, todayBR()),
    ultima_criacao: r.last_run_date,
    checklist: r.checklist,
    prioridade: r.priority,
    empresa: r.workspace,
  }
}

async function recurrenceFields(db: DB, a: Record<string, unknown>, cur?: Recurrence) {
  const out: Record<string, unknown> = {}
  if (a.titulo !== undefined) {
    if (typeof a.titulo !== 'string' || !a.titulo.trim()) return fail('"titulo" não pode ficar vazio.')
    out.title = a.titulo.trim()
  }
  if (a.descricao !== undefined) out.description = strOpt(a.descricao, 'descricao', 5000)
  if (a.cliente_id !== undefined) { out.client_id = a.cliente_id ? (await getClientName(db, a.cliente_id)).id : null; out.is_global = false }
  if (a.responsaveis !== undefined) out.assignee_ids = await resolveMembers(db, a.responsaveis)
  if (a.prioridade !== undefined) out.priority = PRIORITIES.includes(String(a.prioridade)) ? String(a.prioridade) : fail('"prioridade" deve ser baixa, media ou alta.')
  if (a.checklist !== undefined) out.checklist = checklistList(a.checklist, 'checklist')
  if (['frequencia', 'dias_semana', 'dia_do_mes', 'horario'].some(k => a[k] !== undefined)) {
    const sched = parseSchedule({
      frequency: a.frequencia ?? cur?.frequency,
      weekdays: a.dias_semana !== undefined ? parseWeekdays(a.dias_semana) : cur?.weekdays,
      month_day: a.dia_do_mes ?? cur?.month_day,
      run_time: a.horario ?? cur?.run_time,
    })
    if (typeof sched === 'string') return fail(sched)
    Object.assign(out, sched)
    if (!cur || cur.last_run_date !== todayBR()) out.last_run_date = initialLastRun(sched, todayBR(), brNowHHMM())
  }
  return out
}

const RECURRENCE_PROPS = {
  titulo: { type: 'string', description: 'Título da tarefa que vai ser criada.' },
  descricao: { type: 'string' },
  cliente_id: { type: 'string', description: 'Id de listar_clientes. Na OWL é obrigatório (interna = "OWL Creative Club").' },
  responsaveis: { type: 'array', items: { type: 'string' }, description: 'Nomes da equipe, ex.: ["Mariana"]. Recebem a notificação quando a tarefa é criada.' },
  frequencia: { type: 'string', enum: ['semanal', 'mensal'], description: 'semanal (escolha os dias) ou mensal (escolha o dia do mês). Padrão: semanal.' },
  dias_semana: { type: 'array', items: { type: 'string' }, description: 'Para semanal: ex.: ["segunda"] ou ["segunda","quarta","sexta"]. Dias úteis = segunda a sexta.' },
  dia_do_mes: { type: 'integer', description: 'Para mensal: 1 a 31 (31 = último dia do mês).' },
  horario: { type: 'string', description: 'HH:MM (Brasília) em que a tarefa é criada. Padrão: 10:00.' },
  prioridade: { type: 'string', enum: PRIORITIES },
  checklist: { type: 'array', items: { type: 'string' }, description: 'Subtarefas de cada tarefa criada.' },
}

export const TASK_WRITE_TOOLS: Tool[] = [
  {
    name: 'criar_tarefa',
    description: 'Cria uma tarefa na aba Tarefas (board da OWL ou do FDMC). No board da OWL o cliente é obrigatório: para tarefa interna use o cliente "OWL Creative Club" (pegue o id em listar_clientes). Responsáveis por nome da equipe (aceita parte do nome, ex.: "Julia"); a equipe combinou no máximo 2. Para usar um modelo (listar_modelos), passe "modelo_id": copia título, descrição e checklist; informe cliente, prazo e responsáveis. Para criar um modelo novo, use como_modelo=true (aí o cliente não é obrigatório). Retorna o id e o link da tarefa.',
    inputSchema: {
      type: 'object',
      properties: {
        titulo: { type: 'string', description: 'Título da tarefa.' },
        descricao: { type: 'string', description: 'Detalhes, opcional.' },
        cliente_id: { type: 'string', description: 'Id do cliente (de listar_clientes). Obrigatório no board da OWL; tarefa interna = "OWL Creative Club".' },
        responsaveis: { type: 'array', items: { type: 'string' }, description: 'Nomes da equipe, opcional. Ex.: ["Julia", "Thomas"].' },
        prazo: { type: 'string', description: 'AAAA-MM-DD, opcional. Sem prazo = tarefa fixa.' },
        tipo_prazo: { type: 'string', enum: ['data_fixa', 'ate_sexta'], description: 'data_fixa (padrão, prazo real) ou ate_sexta (sem data clara: o prazo vai para a sexta desta semana).' },
        data_retorno: { type: 'string', description: 'AAAA-MM-DD. Obrigatório com status aguardando_cliente: quando cobrar o cliente de novo.' },
        prazo_horario: { type: 'string', description: 'HH:MM, opcional (só com prazo). Avisa no celular se passar do horário sem concluir.' },
        prioridade: { type: 'string', enum: PRIORITIES, description: 'Padrão: media.' },
        status: { type: 'string', enum: WRITE_STATUS_ENUM, description: 'Padrão: a_fazer. aguardando_cliente pede data_retorno.' },
        checklist: { type: 'array', items: { type: 'string' }, description: 'Subtarefas, opcional.' },
        empresa: { type: 'string', enum: ['owl', 'fdmc'], description: 'Board da tarefa. Padrão: owl.' },
        modelo_id: { type: 'string', description: 'Id de um modelo (de listar_modelos). Copia título (se não vier "titulo"), descrição (se não vier "descricao") e o checklist do modelo.' },
        como_modelo: { type: 'boolean', description: 'true = salva como modelo (some da lista e vira opção em "Usar modelo").' },
      },
      additionalProperties: false,
    },
    async run(a) {
      const db = createServiceClient()
      const modelo = a.modelo_id !== undefined ? await loadTemplate(db, a.modelo_id) : null
      if (modelo && a.titulo === undefined) a.titulo = modelo.title
      if (modelo && a.descricao === undefined && modelo.description) a.descricao = modelo.description
      if (typeof a.titulo !== 'string' || !a.titulo.trim()) return fail('Informe "titulo".')
      if (a.titulo.length > 300) return fail('"titulo" passou de 300 caracteres.')
      const empresa = a.empresa === undefined ? 'owl' : a.empresa === 'owl' || a.empresa === 'fdmc' ? a.empresa : fail('"empresa" deve ser owl ou fdmc.')
      const client = a.cliente_id !== undefined && a.cliente_id !== null && a.cliente_id !== '' ? await getClientName(db, a.cliente_id) : null
      if (empresa === 'owl' && !client && a.como_modelo !== true) return fail('Informe "cliente_id" (de listar_clientes). Na OWL toda tarefa tem cliente; para tarefa interna use o cliente "OWL Creative Club".')
      const status = a.status === undefined ? 'pendente' : parseStatus(a.status)
      const tipo = a.tipo_prazo === undefined ? 'fixa' : parseTipoPrazo(a.tipo_prazo)
      const prazo = tipo === 'ate_sexta' ? fridayOf(todayBR()) : a.prazo === undefined ? null : parsePrazo(a.prazo)
      const retorno = a.data_retorno === undefined ? null : parseRetorno(a.data_retorno)
      if (status === 'aguardando_cliente' && !retorno) return fail('Com status aguardando_cliente, informe "data_retorno" (AAAA-MM-DD): quando cobrar o cliente de novo.')
      if (a.prazo_horario !== undefined && a.prazo_horario !== null && !isTime(a.prazo_horario)) return fail('"prazo_horario" deve estar no formato HH:MM.')
      if (a.prazo_horario && !prazo) return fail('"prazo_horario" só vale com "prazo".')
      const prioridade = a.prioridade === undefined ? 'media' : PRIORITIES.includes(String(a.prioridade)) ? String(a.prioridade) : fail('"prioridade" deve ser baixa, media ou alta.')
      const memberIds = a.responsaveis === undefined ? [] : await resolveMembers(db, a.responsaveis)
      const checklist = [...(a.checklist === undefined ? [] : checklistList(a.checklist, 'checklist')), ...(modelo ? await templateChecklist(db, modelo.id) : [])]

      const { data: task, error } = await db.from('tasks').insert({
        title: a.titulo.trim(),
        description: strOpt(a.descricao, 'descricao', 5000),
        client_id: client?.id ?? null,
        ...statusPatch(status),
        priority: prioridade,
        due_date: prazo,
        ...(a.prazo_horario && tipo === 'fixa' && { due_time: a.prazo_horario }),
        ...(tipo === 'ate_sexta' && { due_kind: 'ate_sexta' }),
        ...(status === 'aguardando_cliente' && { follow_up_date: retorno }),
        ...(a.como_modelo === true && { is_template: true }),
        workspace: empresa,
      }).select('id').single()
      if (error || !task) return fail(`Erro ao criar a tarefa: ${error?.message ?? 'desconhecido'}`)
      if (memberIds.length) {
        const { error: e } = await db.from('task_assignees').insert(memberIds.map(member_id => ({ task_id: task.id, member_id })))
        if (e) return fail(`Tarefa criada (${task.id}), mas deu erro ao marcar os responsáveis: ${e.message}`)
      }
      if (checklist.length) {
        const { error: e } = await db.from('task_items').insert(checklist.map((title, position) => ({ task_id: task.id, title, position })))
        if (e) return fail(`Tarefa criada (${task.id}), mas deu erro no checklist: ${e.message}`)
      }
      return { criada: true, ...(await taskWithChecklist(db, task.id)) }
    },
  },
  {
    name: 'atualizar_tarefa',
    description: 'Altera uma tarefa: só os campos enviados mudam. "responsaveis" substitui a lista inteira. Mudança de prazo entra no histórico (informe "motivo_mudanca_prazo" se souber). Status aguardando_cliente pede "data_retorno". Também adiciona, marca e desmarca itens do checklist (por id do item ou pelo texto).',
    inputSchema: {
      type: 'object',
      properties: {
        tarefa_id: { type: 'string', description: 'Id da tarefa (de listar_tarefas).' },
        titulo: { type: 'string' },
        descricao: { type: ['string', 'null'], description: 'null ou "" apaga a descrição.' },
        cliente_id: { type: ['string', 'null'], description: 'Id de listar_clientes; null tira o cliente.' },
        responsaveis: { type: 'array', items: { type: 'string' }, description: 'Lista completa de nomes (substitui a atual). [] tira todos.' },
        prazo: { type: ['string', 'null'], description: 'AAAA-MM-DD; null tira o prazo (vira tarefa fixa).' },
        tipo_prazo: { type: 'string', enum: ['data_fixa', 'ate_sexta'], description: 'ate_sexta leva o prazo para a sexta desta semana.' },
        motivo_mudanca_prazo: { type: 'string', description: 'Por que o prazo mudou (opcional). Vai para o histórico da tarefa.' },
        data_retorno: { type: 'string', description: 'AAAA-MM-DD: quando cobrar o cliente (status aguardando_cliente).' },
        prazo_horario: { type: ['string', 'null'], description: 'HH:MM; null tira o horário.' },
        prioridade: { type: 'string', enum: PRIORITIES },
        status: { type: 'string', enum: WRITE_STATUS_ENUM },
        modelo: { type: 'boolean', description: 'true = vira modelo (some da lista); false = volta a ser tarefa normal.' },
        checklist_adicionar: { type: 'array', items: { type: 'string' }, description: 'Novos itens no fim do checklist.' },
        checklist_marcar: { type: 'array', items: { type: 'string' }, description: 'Itens para marcar como feitos (id do item ou texto).' },
        checklist_desmarcar: { type: 'array', items: { type: 'string' }, description: 'Itens para voltar a não feitos (id do item ou texto).' },
      },
      required: ['tarefa_id'],
      additionalProperties: false,
    },
    async run(a) {
      const db = createServiceClient()
      const t = await loadTask(db, a.tarefa_id)
      const update: Record<string, unknown> = {}
      if (a.titulo !== undefined) {
        if (typeof a.titulo !== 'string' || !a.titulo.trim()) return fail('"titulo" não pode ficar vazio.')
        if (a.titulo.length > 300) return fail('"titulo" passou de 300 caracteres.')
        update.title = a.titulo.trim()
      }
      if (a.descricao !== undefined) update.description = strOpt(a.descricao, 'descricao', 5000)
      if (a.modelo !== undefined) update.is_template = a.modelo === true
      if (a.cliente_id !== undefined) update.client_id = a.cliente_id === null || a.cliente_id === '' ? null : (await getClientName(db, a.cliente_id)).id
      if (a.cliente_id !== undefined) update.is_global = false
      if (a.tipo_prazo !== undefined) {
        update.due_kind = parseTipoPrazo(a.tipo_prazo)
        if (update.due_kind === 'ate_sexta' && a.prazo === undefined) { update.due_date = fridayOf(todayBR()); update.due_time = null }
      }
      if (a.prazo !== undefined) {
        update.due_date = parsePrazo(a.prazo)
        if (!update.due_date) update.due_time = null
      }
      if (a.prazo_horario !== undefined) {
        if (a.prazo_horario !== null && a.prazo_horario !== '' && !isTime(a.prazo_horario)) return fail('"prazo_horario" deve estar no formato HH:MM.')
        const due = a.prazo !== undefined ? update.due_date : t.due_date
        if (a.prazo_horario && !due) return fail('"prazo_horario" só vale com prazo.')
        update.due_time = a.prazo_horario || null
      }
      if (a.prioridade !== undefined) update.priority = PRIORITIES.includes(String(a.prioridade)) ? a.prioridade : fail('"prioridade" deve ser baixa, media ou alta.')
      if (a.data_retorno !== undefined) update.follow_up_date = parseRetorno(a.data_retorno)
      if (a.status !== undefined) {
        const st = parseStatus(a.status)
        if (st !== t.status) Object.assign(update, statusPatch(st))
        if (st === 'aguardando_cliente' && !update.follow_up_date && !t.follow_up_date) return fail('Para aguardando_cliente, informe "data_retorno" (AAAA-MM-DD): quando cobrar o cliente de novo.')
        if (st !== 'aguardando_cliente' && t.status === 'aguardando_cliente') update.follow_up_date = null
      }
      const memberIds = a.responsaveis !== undefined ? await resolveMembers(db, a.responsaveis) : null
      const add = a.checklist_adicionar !== undefined ? checklistList(a.checklist_adicionar, 'checklist_adicionar') : []
      const mark = a.checklist_marcar !== undefined ? checklistList(a.checklist_marcar, 'checklist_marcar') : []
      const unmark = a.checklist_desmarcar !== undefined ? checklistList(a.checklist_desmarcar, 'checklist_desmarcar') : []

      // resolve os itens do checklist antes de gravar qualquer coisa (erro não deixa a tarefa pela metade)
      const { data: itemsData } = await db.from('task_items').select('id, title, position').eq('task_id', t.id).order('position')
      const items = (itemsData ?? []) as { id: string; title: string; position: number }[]
      const findItem = (ref: string) => {
        const byId = items.find(i => i.id === ref)
        if (byId) return byId
        const r = ref.toLowerCase()
        const hits = items.filter(i => i.title.toLowerCase() === r)
        const loose = hits.length ? hits : items.filter(i => i.title.toLowerCase().includes(r))
        if (loose.length === 1) return loose[0]
        return fail(loose.length ? `Item "${ref}" bate com mais de um item do checklist. Use o id (veja em ver_tarefa).` : `Item "${ref}" não está no checklist. Itens: ${items.map(i => i.title).join(' | ') || '(vazio)'}.`)
      }
      const toMark = mark.map(findItem)
      const toUnmark = unmark.map(findItem)

      if (!Object.keys(update).length && memberIds === null && !add.length && !toMark.length && !toUnmark.length) return fail('Nada para alterar: envie pelo menos um campo.')

      if (Object.keys(update).length) {
        const { error } = await db.from('tasks').update(update).eq('id', t.id)
        if (error) return fail(`Erro ao atualizar a tarefa: ${error.message}`)
        if ('due_date' in update && (update.due_date ?? null) !== (t.due_date ?? null)) {
          await logDueChange(db, t.id, t.due_date ?? null, (update.due_date as string | null) ?? null, MCP_AUTHOR, a.motivo_mudanca_prazo).catch(() => {})
        }
      }
      if (memberIds !== null) {
        await db.from('task_assignees').delete().eq('task_id', t.id)
        if (memberIds.length) {
          const { error } = await db.from('task_assignees').insert(memberIds.map(member_id => ({ task_id: t.id, member_id })))
          if (error) return fail(`Erro ao trocar os responsáveis: ${error.message}`)
        }
      }
      if (add.length) {
        const start = items.length ? Math.max(...items.map(i => i.position)) + 1 : 0
        const { error } = await db.from('task_items').insert(add.map((title, k) => ({ task_id: t.id, title, position: start + k })))
        if (error) return fail(`Erro ao adicionar itens no checklist: ${error.message}`)
      }
      if (toMark.length) await db.from('task_items').update({ completed: true }).in('id', toMark.map(i => i.id))
      if (toUnmark.length) await db.from('task_items').update({ completed: false }).in('id', toUnmark.map(i => i.id))

      return { atualizada: true, ...(await taskWithChecklist(db, t.id)) }
    },
  },
  {
    name: 'concluir_tarefa',
    description: 'Marca a tarefa como concluída e grava a data de conclusão. Com reabrir=true, volta a tarefa para a_fazer (e limpa a data de conclusão).',
    inputSchema: {
      type: 'object',
      properties: {
        tarefa_id: { type: 'string', description: 'Id da tarefa (de listar_tarefas).' },
        reabrir: { type: 'boolean', description: 'true para reabrir a tarefa (volta para a_fazer). Padrão: false.' },
      },
      required: ['tarefa_id'],
      additionalProperties: false,
    },
    async run(a) {
      const db = createServiceClient()
      const t = await loadTask(db, a.tarefa_id)
      if (a.reabrir !== undefined && typeof a.reabrir !== 'boolean') return fail('"reabrir" deve ser true ou false.')
      const status = a.reabrir ? 'pendente' : 'concluido'
      if (t.status === status) {
        return { aviso: a.reabrir ? 'A tarefa já estava aberta (a fazer).' : 'A tarefa já estava concluída.', ...(await taskWithChecklist(db, t.id)) }
      }
      const { error } = await db.from('tasks').update(statusPatch(status)).eq('id', t.id)
      if (error) return fail(`Erro ao ${a.reabrir ? 'reabrir' : 'concluir'} a tarefa: ${error.message}`)
      return { [a.reabrir ? 'reaberta' : 'concluida']: true, ...(await taskWithChecklist(db, t.id)) }
    },
  },
  {
    name: 'criar_tarefa_recorrente',
    description: 'Cria uma tarefa recorrente: no dia e horário marcados o Hub cria a tarefa sozinho (prazo no próprio dia) e manda notificação no celular dos responsáveis. Ex.: toda segunda às 10:00, Mariana manda mensagem de início de semana para o cliente. Pode partir de um modelo (modelo_id copia título, descrição e checklist).',
    inputSchema: {
      type: 'object',
      properties: { ...RECURRENCE_PROPS, modelo_id: { type: 'string', description: 'Id de listar_modelos, opcional.' }, empresa: { type: 'string', enum: ['owl', 'fdmc'], description: 'Padrão: owl.' } },
      additionalProperties: false,
    },
    async run(a) {
      const db = createServiceClient()
      const modelo = a.modelo_id !== undefined ? await loadTemplate(db, a.modelo_id) : null
      if (modelo && a.titulo === undefined) a.titulo = modelo.title
      if (modelo && a.descricao === undefined && modelo.description) a.descricao = modelo.description
      if (typeof a.titulo !== 'string' || !a.titulo.trim()) return fail('Informe "titulo".')
      const empresa = a.empresa === 'fdmc' ? 'fdmc' : 'owl'
      if (empresa === 'owl' && !a.cliente_id) return fail('Informe "cliente_id" (de listar_clientes). Para tarefa interna use o cliente "OWL Creative Club".')
      const fields = await recurrenceFields(db, { frequencia: 'semanal', dias_semana: a.frequencia === 'mensal' ? undefined : (a.dias_semana ?? fail('Informe "dias_semana", ex.: ["segunda"].')), ...a })
      if (modelo && !a.checklist) fields.checklist = await templateChecklist(db, modelo.id)
      const { data, error } = await db.from('task_recurrences').insert({ ...fields, workspace: empresa, created_by: 'Claude (conector)' }).select('*, clients(name)').single()
      if (error) return fail(/task_recurrences/.test(error.message) ? 'As tarefas recorrentes ainda não foram ativadas no Hub (falta a migration 072).' : `Erro ao criar: ${error.message}`)
      return { criada: true, ...(await shapeRecurrence(db, data as Recurrence)) }
    },
  },
  {
    name: 'atualizar_tarefa_recorrente',
    description: 'Altera uma tarefa recorrente (de listar_tarefas_recorrentes): só os campos enviados mudam. ativa=false pausa, ativa=true retoma; excluir=true apaga a regra (as tarefas já criadas continuam).',
    inputSchema: {
      type: 'object',
      properties: { recorrencia_id: { type: 'string' }, ...RECURRENCE_PROPS, ativa: { type: 'boolean' }, excluir: { type: 'boolean' } },
      required: ['recorrencia_id'],
      additionalProperties: false,
    },
    async run(a) {
      const db = createServiceClient()
      const { data: cur, error: e0 } = await db.from('task_recurrences').select('*, clients(name)').eq('id', String(a.recorrencia_id)).maybeSingle()
      if (e0) return fail(e0.message)
      if (!cur) return fail('Recorrência não encontrada. Use listar_tarefas_recorrentes.')
      if (a.excluir === true) {
        const { error } = await db.from('task_recurrences').delete().eq('id', cur.id)
        if (error) return fail(error.message)
        return { excluida: true, titulo: cur.title }
      }
      const fields = await recurrenceFields(db, a, cur as Recurrence)
      if (a.ativa !== undefined) {
        fields.active = a.ativa === true
        if (a.ativa === true && !cur.active && cur.last_run_date !== todayBR()) fields.last_run_date = initialLastRun({ ...cur, ...fields } as Recurrence, todayBR(), brNowHHMM())
      }
      const { data, error } = await db.from('task_recurrences').update(fields).eq('id', cur.id).select('*, clients(name)').single()
      if (error) return fail(`Erro ao atualizar: ${error.message}`)
      return { atualizada: true, ...(await shapeRecurrence(db, data as Recurrence)) }
    },
  },
  {
    name: 'comentar_tarefa',
    description: 'Deixa um comentário numa tarefa (texto e/ou link), assinado como "Claude (conector)". Os responsáveis recebem notificação no celular. Anexo de arquivo só pela tela do Hub.',
    inputSchema: {
      type: 'object',
      properties: {
        tarefa_id: { type: 'string', description: 'Id da tarefa (de listar_tarefas).' },
        texto: { type: 'string', description: 'O comentário.' },
        link: { type: 'string', description: 'Link opcional (Drive, Canva, Figma...).' },
      },
      required: ['tarefa_id'],
      additionalProperties: false,
    },
    async run(a) {
      const db = createServiceClient()
      const t = await loadTask(db, a.tarefa_id)
      const texto = strOpt(a.texto, 'texto', 5000)
      const link = strOpt(a.link, 'link', 2000)
      if (!texto && !link) return fail('Informe "texto" ou "link".')
      try {
        await addComment(db, t.id, { author: MCP_AUTHOR, body: texto, link })
      } catch (e) {
        return fail((e as Error).message)
      }
      return { comentado: true, tarefa: t.title, comentarios: await comentarios(db, t.id) }
    },
  },
]
