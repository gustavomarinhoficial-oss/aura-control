import { after } from 'next/server'
import { isFdmcClient } from '@/lib/internalClient'
import { createServiceClient } from '@/lib/supabase/server'
import { matchByName } from '@/lib/meetings/voiceParse'
import { syncGoogle } from '@/lib/google/sync'
import { METRICS, MONEY_METRICS, metricOf, progressOf } from '@/lib/goals/metrics'
import { computeMetrics } from '@/lib/goals/compute'
import { ToolError } from './errors'
import type { Tool } from './tools'

// Reuniões/captações e clientes (escopo "conteudo") e Metas (escopo "financeiro", só sócios)
const fail = (msg: string): never => { throw new ToolError(msg) }
const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
const isTime = (v: unknown): v is string => typeof v === 'string' && /^\d{2}:\d{2}$/.test(v)
const isMonth = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v)
const thisMonth = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }).slice(0, 7)
const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null)

async function membersByName(names: unknown): Promise<string[]> {
  if (!Array.isArray(names) || names.length === 0) return []
  const { data } = await createServiceClient().from('members').select('id, name')
  const list = (data ?? []) as { id: string; name: string }[]
  return names.map(n => {
    const hit = matchByName(list, m => m.name, String(n))
    return hit ? hit.id : fail(`Não achei "${n}" na equipe. Equipe: ${list.map(m => m.name).join(', ')}.`)
  })
}

async function clientId(v: unknown): Promise<string | null> {
  const s = str(v)
  if (!s) return null
  const db = createServiceClient()
  if (/^[0-9a-f-]{36}$/i.test(s)) return s
  const { data } = await db.from('clients').select('id, name')
  const hit = matchByName((data ?? []) as { id: string; name: string }[], c => c.name, s)
  return hit ? hit.id : fail(`Cliente "${s}" não encontrado. Use listar_clientes.`)
}

export const MEETING_TOOLS: Tool[] = [
  {
    name: 'listar_reunioes',
    description: 'Lista reuniões e captações da OWL (ou do FDMC) num período, com participantes, cliente, horário, local/link e status.',
    inputSchema: {
      type: 'object',
      properties: {
        de: { type: 'string', description: 'Data inicial AAAA-MM-DD (padrão: hoje).' },
        ate: { type: 'string', description: 'Data final AAAA-MM-DD (padrão: 30 dias depois de "de").' },
        tipo: { type: 'string', enum: ['reuniao', 'captacao'], description: 'Filtrar por tipo, opcional.' },
        empresa: { type: 'string', enum: ['owl', 'fdmc'], description: 'Padrão owl.' },
      },
      additionalProperties: false,
    },
    async run(a) {
      const de = isDate(a.de) ? a.de : new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
      const ate = isDate(a.ate) ? a.ate : new Date(new Date(de + 'T12:00:00Z').getTime() + 30 * 86400000).toISOString().slice(0, 10)
      let q = createServiceClient().from('meetings')
        .select('id, title, type, meeting_date, start_time, end_time, location, meeting_link, notes, status, clients(name), meeting_attendees(members(name))')
        .eq('workspace', a.empresa === 'fdmc' ? 'fdmc' : 'owl').gte('meeting_date', de).lte('meeting_date', ate)
        .order('meeting_date').order('start_time', { nullsFirst: false })
      if (a.tipo === 'reuniao' || a.tipo === 'captacao') q = q.eq('type', a.tipo)
      const { data, error } = await q
      if (error) return fail(`Erro ao listar reuniões: ${error.message}`)
      return {
        reunioes: (data ?? []).map((m: Record<string, unknown>) => ({
          id: m.id, titulo: m.title, tipo: m.type, data: m.meeting_date, inicio: m.start_time, fim: m.end_time,
          local: m.location, link: m.meeting_link, observacoes: m.notes, status: m.status,
          cliente: (m.clients as { name?: string } | null)?.name ?? null,
          participantes: ((m.meeting_attendees as { members: { name: string } | null }[]) ?? []).map(x => x.members?.name).filter(Boolean),
        })),
      }
    },
  },
  {
    name: 'criar_reuniao',
    description: 'Cria uma reunião ou captação de conteúdo na agenda do Hub (vai para o Google Agenda e avisa os participantes no celular antes).',
    inputSchema: {
      type: 'object',
      properties: {
        titulo: { type: 'string' },
        tipo: { type: 'string', enum: ['reuniao', 'captacao'], description: 'Padrão reuniao.' },
        data: { type: 'string', description: 'AAAA-MM-DD' },
        inicio: { type: 'string', description: 'HH:MM, opcional.' },
        fim: { type: 'string', description: 'HH:MM, opcional.' },
        cliente: { type: 'string', description: 'Nome ou id do cliente, opcional.' },
        participantes: { type: 'array', items: { type: 'string' }, description: 'Nomes da equipe.' },
        local: { type: 'string' },
        link: { type: 'string', description: 'Link da chamada, opcional.' },
        observacoes: { type: 'string' },
        empresa: { type: 'string', enum: ['owl', 'fdmc'], description: 'Padrão owl.' },
      },
      required: ['titulo', 'data'],
      additionalProperties: false,
    },
    async run(a) {
      const title = str(a.titulo) ?? fail('Informe o título.')
      if (!isDate(a.data)) fail('"data" deve ser AAAA-MM-DD.')
      if (a.inicio !== undefined && !isTime(a.inicio)) fail('"inicio" deve ser HH:MM.')
      if (a.fim !== undefined && !isTime(a.fim)) fail('"fim" deve ser HH:MM.')
      const db = createServiceClient()
      const attendees = await membersByName(a.participantes)
      const { data: m, error } = await db.from('meetings').insert({
        title, type: a.tipo === 'captacao' ? 'captacao' : 'reuniao', client_id: await clientId(a.cliente),
        meeting_date: a.data, start_time: isTime(a.inicio) ? a.inicio : null,
        end_time: isTime(a.inicio) && isTime(a.fim) && a.fim > a.inicio ? a.fim : null,
        location: str(a.local), meeting_link: str(a.link), notes: str(a.observacoes), status: 'agendada',
        workspace: a.empresa === 'fdmc' ? 'fdmc' : 'owl',
      }).select('id').single()
      if (error) return fail(`Erro ao criar: ${error.message}`)
      if (attendees.length) await db.from('meeting_attendees').insert(attendees.map(member_id => ({ meeting_id: m.id, member_id })))
      after(() => syncGoogle())
      return { ok: true, id: m.id, link: `https://hub.owlcreative.club/reunioes` }
    },
  },
  {
    name: 'atualizar_reuniao',
    description: 'Muda data, horário, título, local, observações ou status (agendada, realizada, cancelada) de uma reunião/captação.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string' }, titulo: { type: 'string' }, data: { type: 'string' }, inicio: { type: 'string' }, fim: { type: 'string' },
        local: { type: 'string' }, link: { type: 'string' }, observacoes: { type: 'string' },
        status: { type: 'string', enum: ['agendada', 'realizada', 'cancelada'] },
      },
      required: ['id'],
      additionalProperties: false,
    },
    async run(a) {
      const up: Record<string, unknown> = {}
      if (a.titulo !== undefined) up.title = str(a.titulo) ?? fail('Título vazio.')
      if (a.data !== undefined) up.meeting_date = isDate(a.data) ? a.data : fail('"data" deve ser AAAA-MM-DD.')
      if (a.inicio !== undefined) up.start_time = isTime(a.inicio) ? a.inicio : fail('"inicio" deve ser HH:MM.')
      if (a.fim !== undefined) up.end_time = isTime(a.fim) ? a.fim : fail('"fim" deve ser HH:MM.')
      if (a.local !== undefined) up.location = str(a.local)
      if (a.link !== undefined) up.meeting_link = str(a.link)
      if (a.observacoes !== undefined) up.notes = str(a.observacoes)
      if (a.status !== undefined) up.status = a.status
      if (!Object.keys(up).length) fail('Nada para mudar.')
      const { error } = await createServiceClient().from('meetings').update(up).eq('id', String(a.id))
      if (error) return fail(`Erro ao atualizar: ${error.message}`)
      after(() => syncGoogle())
      return { ok: true }
    },
  },
  {
    name: 'criar_cliente',
    description: 'Cadastra um cliente novo na OWL (sem valores: contrato e serviços são lançados pelos sócios no Hub).',
    inputSchema: {
      type: 'object',
      properties: {
        nome: { type: 'string' }, email: { type: 'string' }, telefone: { type: 'string' },
        inicio: { type: 'string', description: 'Data de início AAAA-MM-DD (padrão: hoje).' },
        observacoes: { type: 'string' },
      },
      required: ['nome'],
      additionalProperties: false,
    },
    async run(a) {
      const name = str(a.nome) ?? fail('Informe o nome.')
      const db = createServiceClient()
      const { data: same } = await db.from('clients').select('id, name').ilike('name', name)
      if (same?.length) return fail(`Já existe um cliente "${same[0].name}" (id ${same[0].id}).`)
      const { data, error } = await db.from('clients').insert({
        name, email: str(a.email), phone: str(a.telefone), status: 'ativo',
        started_at: isDate(a.inicio) ? a.inicio : new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }),
        notes: str(a.observacoes),
      }).select('id, name').single()
      if (error) return fail(`Erro ao criar cliente: ${error.message}`)
      return { ok: true, id: data.id, nome: data.name }
    },
  },
]

export const GOAL_TOOLS: Tool[] = [
  {
    name: 'listar_metas',
    description: 'Lista as metas do mês (internas, só sócios, e externas, da equipe) com valor atual calculado sozinho, alvo, % e status.',
    inputSchema: { type: 'object', properties: { mes: { type: 'string', description: 'AAAA-MM (padrão: mês atual).' } }, additionalProperties: false },
    async run(a) {
      const mes = isMonth(a.mes) ? a.mes : thisMonth()
      const { data, error } = await createServiceClient().from('goals').select('*, clients(name)').eq('period', mes).order('created_at')
      if (error) return fail(/scope|metric/.test(error.message) ? 'Falta rodar o SQL das metas (083) no Supabase.' : error.message)
      const vals = await computeMetrics(mes, true)
      return {
        mes,
        metas: (data ?? []).filter((g: Record<string, unknown>) => !isFdmcClient(g.clients as { name?: string } | null)).map((g: Record<string, unknown>) => {
          const def = metricOf(g.metric as string)
          const atual = def.key !== 'manual' && mes === thisMonth() && def.key in vals ? vals[def.key] : Number(g.current_value ?? 0)
          return { id: g.id, tipo: g.scope, metrica: def.label, titulo: g.title ?? def.label, atual, alvo: Number(g.target_value), progresso: progressOf(atual, Number(g.target_value), def.direction), prazo: g.deadline, batida_em: g.achieved_at }
        }),
      }
    },
  },
  {
    name: 'criar_meta',
    description: `Cria uma meta. tipo "interna" (só sócios) ou "externa" (toda a equipe; nunca com dinheiro). Métricas automáticas: ${METRICS.map(m => `${m.key} (${m.label})`).join(', ')}. "manual" = número atualizado à mão.`,
    inputSchema: {
      type: 'object',
      properties: {
        tipo: { type: 'string', enum: ['interna', 'externa'] },
        metrica: { type: 'string', enum: METRICS.map(m => m.key) },
        alvo: { type: 'number' },
        titulo: { type: 'string' }, descricao: { type: 'string' },
        mes: { type: 'string', description: 'AAAA-MM (padrão: mês atual).' },
        prazo: { type: 'string', description: 'AAAA-MM-DD, opcional.' },
        unidade: { type: 'string', description: 'Só para metrica manual (ex.: seguidores).' },
        responsaveis: { type: 'array', items: { type: 'string' }, description: 'Nomes da equipe (metas externas).' },
      },
      required: ['tipo', 'metrica', 'alvo'],
      additionalProperties: false,
    },
    async run(a) {
      const scope = a.tipo === 'externa' ? 'externa' : 'interna'
      const metric = METRICS.some(m => m.key === a.metrica) ? String(a.metrica) : fail('Métrica inválida.')
      if (scope === 'externa' && MONEY_METRICS.has(metric)) fail('Meta externa não pode falar de valores (MRR, ticket, faturamento, margem, churn).')
      const alvo = Number(a.alvo)
      if (!(alvo > 0)) fail('"alvo" deve ser maior que zero.')
      const { data, error } = await createServiceClient().from('goals').insert({
        period: isMonth(a.mes) ? a.mes : thisMonth(), type: metric, metric, scope, target_value: alvo,
        title: str(a.titulo), description: str(a.descricao), deadline: isDate(a.prazo) ? a.prazo : null,
        unit: metric === 'manual' ? str(a.unidade) : null, responsible_ids: await membersByName(a.responsaveis),
      }).select('id').single()
      if (error) return fail(/scope|metric|description|responsible/.test(error.message) ? 'Falta rodar o SQL das metas (083) no Supabase.' : error.message)
      return { ok: true, id: data.id }
    },
  },
  {
    name: 'atualizar_meta',
    description: 'Muda alvo, título, prazo ou o número atual (só metas manuais) de uma meta, ou apaga (apagar=true). Mudar alvo, título ou prazo exige "motivo" (pergunte ao Gustavo): a meta fica marcada como editada e a mudança vai para o histórico.',
    inputSchema: {
      type: 'object',
      properties: { id: { type: 'string' }, alvo: { type: 'number' }, atual: { type: 'number' }, titulo: { type: 'string' }, prazo: { type: 'string' }, motivo: { type: 'string', description: 'Por que mudou (obrigatório para alvo, título ou prazo).' }, apagar: { type: 'boolean' } },
      required: ['id'],
      additionalProperties: false,
    },
    async run(a) {
      const db = createServiceClient()
      if (a.apagar === true) {
        const { error } = await db.from('goals').delete().eq('id', String(a.id))
        return error ? fail(error.message) : { ok: true, apagada: true }
      }
      const up: Record<string, unknown> = {}
      if (a.alvo !== undefined) up.target_value = Number(a.alvo) > 0 ? Number(a.alvo) : fail('"alvo" deve ser maior que zero.')
      if (a.atual !== undefined) up.current_value = Number(a.atual)
      if (a.titulo !== undefined) up.title = str(a.titulo)
      if (a.prazo !== undefined) up.deadline = isDate(a.prazo) ? a.prazo : fail('"prazo" deve ser AAAA-MM-DD.')
      if (!Object.keys(up).length) fail('Nada para mudar.')
      const { data: before } = await db.from('goals').select('target_value, current_value, title, deadline').eq('id', String(a.id)).maybeSingle()
      if (!before) return fail('Meta não encontrada. Use um id de listar_metas.')
      const changes: Record<string, { de: unknown; para: unknown }> = {}
      for (const k of Object.keys(up)) if (JSON.stringify((before as Record<string, unknown>)[k]) !== JSON.stringify(up[k])) changes[k] = { de: (before as Record<string, unknown>)[k], para: up[k] }
      const structural = Object.keys(changes).some(k => k !== 'current_value')
      const motivo = typeof a.motivo === 'string' ? a.motivo.trim().slice(0, 300) : ''
      if (structural && !motivo) return fail('Para mudar alvo, título ou prazo, informe "motivo" (pergunte ao Gustavo por que mudou).')
      if ('target_value' in up || 'current_value' in up) up.achieved_at = null
      if (structural) up.edited_at = new Date().toISOString()
      let { error } = await db.from('goals').update(up).eq('id', String(a.id))
      if (error && /edited_at/.test(error.message)) { delete up.edited_at; ({ error } = await db.from('goals').update(up).eq('id', String(a.id))) }
      if (error) return fail(error.message)
      if (Object.keys(changes).length) await db.from('goal_edits').insert({ goal_id: String(a.id), changed_by: 'Claude (conector)', reason: motivo || null, changes }).then(() => null, () => null)
      return { ok: true, editada: structural }
    },
  },
]
