import { createServiceClient } from '@/lib/supabase/server'
import { influencerReportSection } from '@/lib/influencers/reportSection'
import { addDaysStr, countPostponed, isPostponement, needsReview, todayBR, type DueChange } from '@/lib/tasks/due'

// Relatório de tarefas da OWL num período: um JSON leve e objetivo, para guardar e mandar para a IA.
// "Feito no período" usa as datas reais (criação, conclusão, mudanças de prazo).
// "Situação" (atrasadas, aguardando, abertas) é a foto do momento em que o relatório foi gerado.

type DB = ReturnType<typeof createServiceClient>

interface Row {
  id: string; title: string; status: string; due_date: string | null; due_kind?: string | null
  follow_up_date?: string | null; created_at: string; completed_at: string | null
  client_id: string | null; lead_id: string | null; is_global: boolean | null
  clients: { name: string } | null
  leads: { company_name: string } | null
  task_assignees: { members: { name: string } | null }[] | null
  task_due_changes?: DueChange[] | null
  task_items?: { completed: boolean }[] | null
}

export const REPORT_VERSION = 1
const brDate = (ts: string) => new Date(ts).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
const inPeriod = (d: string | null, a: string, b: string) => !!d && d >= a && d <= b

export async function buildTaskReport(db: DB, inicio: string, fim: string) {
  const hoje = todayBR()
  const base = 'id, title, status, due_date, created_at, completed_at, client_id, lead_id, is_global, clients(name), leads(company_name), task_assignees(members(name)), task_items(completed)'
  let res = await db.from('tasks').select(`${base}, is_template, due_kind, follow_up_date, task_due_changes(old_date, new_date, changed_by, reason, changed_at)`).eq('workspace', 'owl').limit(5000)
  if (res.error) res = await db.from('tasks').select(base).eq('workspace', 'owl').limit(5000) as typeof res
  if (res.error) throw new Error(res.error.message)
  // modelos de tarefa não entram no relatório
  const rows = ((res.data ?? []) as unknown as (Row & { is_template?: boolean })[]).filter(t => !t.is_template)

  const { data: membersData } = await db.from('members').select('name').order('name')
  const pessoas = ((membersData ?? []) as { name: string }[]).map(m => m.name)

  const cliente = (t: Row) => t.clients?.name ?? (t.leads ? `(Lead) ${t.leads.company_name}` : t.is_global ? 'Todos os clientes' : (t.task_items?.length ? 'Várias empresas' : 'Sem cliente'))
  const resp = (t: Row) => (t.task_assignees ?? []).map(a => a.members?.name).filter((n): n is string => !!n)
  const doneOn = (t: Row) => (t.status === 'concluido' && t.completed_at ? brDate(t.completed_at) : null)
  const open = rows.filter(t => t.status !== 'concluido')
  const atrasada = (t: Row) => t.status !== 'concluido' && t.status !== 'aguardando_cliente' && !!t.due_date && t.due_date < hoje

  const criadas = rows.filter(t => inPeriod(brDate(t.created_at), inicio, fim))
  const concluidas = rows.filter(t => inPeriod(doneOn(t), inicio, fim))
  const atrasadas = open.filter(atrasada)
  const aguardando = open.filter(t => t.status === 'aguardando_cliente')

  const item = (t: Row) => ({ titulo: t.title, cliente: cliente(t), prazo: t.due_date, responsaveis: resp(t) })

  // por pessoa
  const porPessoa = pessoas.map(nome => {
    const mine = (l: Row[]) => l.filter(t => resp(t).includes(nome)).length
    return { nome, concluidas: mine(concluidas), abertas: mine(open), atrasadas: mine(atrasadas), aguardando_cliente: mine(aguardando) }
  })

  // por cliente: o que foi feito no período e o que está pendente
  const clientes = new Map<string, { feito: string[]; pendente: ReturnType<typeof item>[] }>()
  const slot = (c: string) => clientes.get(c) ?? (clientes.set(c, { feito: [], pendente: [] }), clientes.get(c)!)
  concluidas.forEach(t => slot(cliente(t)).feito.push(t.title))
  open.forEach(t => slot(cliente(t)).pendente.push({ ...item(t), ...(t.status === 'aguardando_cliente' && { status: 'aguardando cliente' }), ...(atrasada(t) && { status: 'atrasada' }) } as ReturnType<typeof item>))
  const porCliente = [...clientes.entries()]
    .map(([c, v]) => ({ cliente: c, feito: v.feito, pendente: v.pendente.map(({ cliente: _c, ...rest }) => rest) }))
    .sort((a, b) => a.cliente.localeCompare(b.cliente))

  // aguardando cliente, agrupado por cliente
  const aguardandoPorCliente = new Map<string, { titulo: string; data_retorno: string | null; responsaveis: string[] }[]>()
  aguardando.forEach(t => aguardandoPorCliente.set(cliente(t), [...(aguardandoPorCliente.get(cliente(t)) ?? []), { titulo: t.title, data_retorno: t.follow_up_date ?? null, responsaveis: resp(t) }]))

  // adiamentos
  const adiadas = open.filter(t => countPostponed(t.task_due_changes) >= 2).map(t => ({
    ...item(t),
    adiamentos: countPostponed(t.task_due_changes),
    motivos: (t.task_due_changes ?? []).filter(c => isPostponement(c) && c.reason).map(c => c.reason as string),
  }))
  const mudancas = rows.flatMap(t => (t.task_due_changes ?? [])
    .filter(c => inPeriod(brDate(c.changed_at), inicio, fim))
    .map(c => ({ titulo: t.title, cliente: cliente(t), de: c.old_date, para: c.new_date, por: c.changed_by, motivo: c.reason, dia: brDate(c.changed_at) })))
    .sort((a, b) => a.dia.localeCompare(b.dia))

  // o que vence na semana seguinte ao período
  const prox = { inicio: addDaysStr(fim, 1), fim: addDaysStr(fim, 7) }
  const venceProxima = open.filter(t => t.status !== 'aguardando_cliente' && inPeriod(t.due_date, prox.inicio, prox.fim))
    .sort((a, b) => (a.due_date ?? '').localeCompare(b.due_date ?? '')).map(item)

  const influenciadores = await influencerReportSection(db, inicio, fim, hoje).catch(() => null)

  return {
    tipo: 'relatorio_tarefas_owl',
    versao: REPORT_VERSION,
    periodo: { inicio, fim },
    gerado_em: new Date().toLocaleString('sv-SE', { timeZone: 'America/Sao_Paulo' }),
    como_ler: 'criadas/concluidas/mudancas_de_prazo = o que aconteceu no período. atrasadas, aguardando_cliente, abertas, por_cliente.pendente e adiadas = situação no momento em que o relatório foi gerado. Aguardando cliente não conta como atrasada.',
    resumo: {
      criadas: criadas.length,
      concluidas: concluidas.length,
      atrasadas: atrasadas.length,
      aguardando_cliente: aguardando.length,
      abertas: open.length,
      mudancas_de_prazo: mudancas.length,
    },
    por_pessoa: porPessoa,
    concluidas: concluidas.map(t => ({ titulo: t.title, cliente: cliente(t), dia: doneOn(t), responsaveis: resp(t) })),
    atrasadas: atrasadas.map(item),
    aguardando_cliente: [...aguardandoPorCliente.entries()].map(([c, tarefas]) => ({ cliente: c, tarefas })),
    adiadas_2x_ou_mais: adiadas,
    mudancas_de_prazo: mudancas,
    por_cliente: porCliente,
    vence_semana_seguinte: { periodo: prox, tarefas: venceProxima },
    alertas: {
      sem_cliente: open.filter(t => !t.client_id && !t.lead_id && !t.is_global && !(t.task_items?.length)).map(t => t.title),
      pessoas_sem_conclusao_no_periodo: porPessoa.filter(p => p.concluidas === 0).map(p => p.nome),
      revisar_ate_sexta: open.filter(t => needsReview(t, hoje)).map(t => t.title),
    },
    ...(influenciadores && influenciadores.ativacoes.length ? { influenciadores } : {}),
  }
}

export type TaskReport = Awaited<ReturnType<typeof buildTaskReport>>

export async function saveTaskReport(db: DB, kind: 'semanal' | 'avulso', inicio: string, fim: string) {
  const data = await buildTaskReport(db, inicio, fim)
  if (kind === 'semanal') await db.from('task_reports').delete().eq('kind', 'semanal').eq('period_start', inicio).eq('period_end', fim)
  const { data: row, error } = await db.from('task_reports').insert({ kind, period_start: inicio, period_end: fim, data }).select('id, kind, period_start, period_end, created_at').single()
  if (error) throw new Error(/task_reports/.test(error.message) ? 'Falta rodar o SQL dos relatórios de tarefas (migration 071) no Supabase.' : error.message)
  return { ...row, data }
}

export const reportFileName = (r: { period_start: string; period_end: string; kind: string }) =>
  `tarefas-owl_${r.period_start}_a_${r.period_end}${r.kind === 'avulso' ? '_avulso' : ''}.json`
