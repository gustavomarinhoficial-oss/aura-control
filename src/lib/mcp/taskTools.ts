import { createServiceClient } from '@/lib/supabase/server'
import { ToolError } from './errors'
import type { Tool } from './tools'

// Tarefas pelo conector (somente leitura): o que foi pedido, o que está aberto e o que foi concluído.
// Mesmo escopo "conteudo" das ferramentas de posts. Datas em AAAA-MM-DD no fuso de Brasília.
// Status no Hub: pendente (a fazer), em_andamento, concluido.

const BASE_URL = (process.env.PUBLIC_BASE_URL || 'https://hub.owlcreative.club').replace(/\/$/, '')
const fail = (msg: string): never => { throw new ToolError(msg) }
type DB = ReturnType<typeof createServiceClient>

const isUuid = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)
const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v + 'T12:00:00Z')) && new Date(v + 'T12:00:00Z').toISOString().startsWith(v)
const todayBR = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
const brDate = (ts: string | null | undefined) => (ts ? new Date(ts).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }) : null)
const addDays = (d: string, n: number) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10) }

const STATUS_LABEL: Record<string, string> = { pendente: 'a fazer', em_andamento: 'em andamento', concluido: 'concluída' }
const STATUS_ALIAS: Record<string, string> = {
  pendente: 'pendente', a_fazer: 'pendente', afazer: 'pendente', 'a fazer': 'pendente', aberta: 'pendente',
  em_andamento: 'em_andamento', andamento: 'em_andamento', 'em andamento': 'em_andamento', fazendo: 'em_andamento',
  concluido: 'concluido', concluida: 'concluido', 'concluída': 'concluido', feito: 'concluido', feita: 'concluido',
}
const STATUS_ENUM = ['a_fazer', 'em_andamento', 'concluida', 'pendente', 'concluido']

const TASK_COLS = '*, clients(id, name), leads(id, company_name), task_assignees(members(id, name))'

interface TaskRow {
  id: string; title: string; description: string | null; status: string; priority: string | null
  due_date: string | null; due_time?: string | null; created_at: string; completed_at?: string | null
  workspace?: string | null; is_global?: boolean | null; client_id: string | null; lead_id?: string | null
  clients: { id: string; name: string } | null
  leads: { id: string; company_name: string } | null
  task_assignees: { members: { id: string; name: string } | null }[] | null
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
    empresa: t.workspace === 'fdmc' ? 'FDMC' : 'OWL',
    status: t.status,
    status_descricao: STATUS_LABEL[t.status] ?? t.status,
    responsaveis: responsaveis(t).map(m => ({ id: m.id, nome: m.name })),
    prioridade: t.priority,
    prazo: t.due_date,
    prazo_horario: t.due_time ? t.due_time.slice(0, 5) : null,
    atrasada: open && !!t.due_date && t.due_date < todayBR(),
    criado_em: brDate(t.created_at),
    concluido_em: c.data,
    concluido_em_aproximado: c.aproximado,
    concluido_por: null, // o Hub não registra quem concluiu
    link: `${BASE_URL}${t.workspace === 'fdmc' ? '/fdmc/tarefas' : '/tarefas'}?task=${t.id}`,
  }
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
async function fetchTasks(db: DB, clientId?: string, status?: string): Promise<TaskRow[]> {
  let q = db.from('tasks').select(TASK_COLS).order('created_at', { ascending: false }).limit(3000)
  if (clientId) q = q.eq('client_id', clientId)
  if (status) q = q.eq('status', status)
  const { data, error } = await q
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
        status: { type: 'string', enum: STATUS_ENUM, description: 'a_fazer (pendente), em_andamento ou concluida, opcional.' },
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
      if (a.status !== undefined) status = STATUS_ALIAS[String(a.status).toLowerCase().trim()] ?? fail('"status" inválido. Use a_fazer, em_andamento ou concluida.')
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
    description: 'Mostra tudo de uma tarefa: descrição, cliente, responsáveis, prazo, datas de criação e conclusão e o checklist (subtarefas). O Hub não guarda comentários nem histórico de mudança de status.',
    inputSchema: {
      type: 'object',
      properties: { tarefa_id: { type: 'string', description: 'Id da tarefa (de listar_tarefas).' } },
      required: ['tarefa_id'],
      additionalProperties: false,
    },
    async run(a) {
      if (!isUuid(a.tarefa_id)) return fail('"tarefa_id" inválido. Use um id de listar_tarefas.')
      const db = createServiceClient()
      const { data, error } = await db.from('tasks').select(TASK_COLS).eq('id', a.tarefa_id).maybeSingle()
      if (error) return fail(`Erro ao buscar a tarefa: ${error.message}`)
      if (!data) return fail('Tarefa não encontrada.')
      const { data: items } = await db.from('task_items').select('id, title, completed, position').eq('task_id', a.tarefa_id).order('position')
      const list = (items ?? []) as { id: string; title: string; completed: boolean }[]
      return {
        ...shapeTask(data as unknown as TaskRow),
        checklist: list.map(i => ({ id: i.id, item: i.title, feito: i.completed })),
        checklist_resumo: list.length ? `${list.filter(i => i.completed).length} de ${list.length} feitos` : null,
        comentarios: [],
        historico_status: [],
        observacao: 'O Hub não registra comentários, histórico de status nem quem concluiu a tarefa; só a data de conclusão.',
      }
    },
  },
  {
    name: 'resumo_tarefas_periodo',
    description: 'Resumo das tarefas num período: concluídas, criadas, abertas com prazo vencido, abertas com prazo nos próximos 7 dias e contagem por responsável. Pode ser de um cliente ou de todos.',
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
      const vencidas = open.filter(r => r.t.due_date && r.t.due_date < hoje).sort((x, y) => x.t.due_date!.localeCompare(y.t.due_date!))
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
        totais: { concluidas_no_periodo: concluidas.length, criadas_no_periodo: criadas.length, abertas_agora: open.length, abertas_vencidas: vencidas.length, abertas_proximos_7_dias: proximas.length },
        concluidas_no_periodo: concluidas.map(brief),
        criadas_no_periodo: criadas.map(brief),
        abertas_vencidas: vencidas.map(brief),
        abertas_proximos_7_dias: proximas.map(brief),
        por_responsavel: [...porResp.entries()].map(([nome, c]) => ({ nome, ...c })).sort((x, y) => y.concluidas - x.concluidas || y.abertas - x.abertas),
        avisos: aproximadas ? [`${aproximadas} tarefa(s) concluída(s) antes do Hub guardar a data de conclusão: a data usada é a de criação (concluido_em_aproximado).`] : [],
      }
    },
  },
]
