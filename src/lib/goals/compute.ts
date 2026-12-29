import { createServiceClient } from '@/lib/supabase/server'
import { isInternalClient } from '@/lib/internalClient'
import { countable } from '@/lib/finance/hold'

// Calcula todas as métricas das metas para um mês (yyyy-mm). Valores de dinheiro só saem se money=true.
export async function computeMetrics(period: string, money: boolean): Promise<Record<string, number>> {
  const db = createServiceClient()
  const [y, m] = period.split('-').map(Number)
  const from = `${period}-01`
  const to = new Date(y, m, 0).toISOString().slice(0, 10)
  const nextFrom = new Date(y, m, 1).toISOString().slice(0, 10)

  const [clientsRes, servicesRes, churnRes, tasksRes, postsRes, chargesRes, expensesRes] = await Promise.all([
    db.from('clients').select('id, name, status, started_at'),
    money ? db.from('services').select('amount, client_id').eq('active', true).eq('type', 'recorrente') : Promise.resolve({ data: [] as { amount: number; client_id: string }[] }),
    db.from('client_status_history').select('client_id').eq('new_status', 'encerrado').gte('changed_at', `${from}T00:00:00-03:00`).lt('changed_at', `${nextFrom}T00:00:00-03:00`),
    db.from('tasks').select('status, due_date, workspace').gte('due_date', from).lte('due_date', to),
    db.from('content_posts').select('status, scheduled_date').eq('status', 'publicado').gte('scheduled_date', from).lte('scheduled_date', to),
    money ? db.from('charges').select('*').not('paid_at', 'is', null).gte('paid_at', from).lte('paid_at', `${to}T23:59:59`) : Promise.resolve({ data: [] }),
    money ? db.from('expenses').select('*').gte('due_date', from).lte('due_date', to) : Promise.resolve({ data: [] }),
  ])

  const clients = (clientsRes.data ?? []).filter(c => !isInternalClient(c))
  const internal = new Set((clientsRes.data ?? []).filter(isInternalClient).map(c => c.id))
  const ativos = clients.filter(c => c.status === 'ativo').length
  const novos = clients.filter(c => c.started_at && c.started_at >= from && c.started_at <= to).length
  const encerrados = new Set((churnRes.data ?? []).map(c => c.client_id).filter(id => !internal.has(id))).size
  const base = ativos + encerrados
  const churn = base > 0 ? (encerrados / base) * 100 : 0

  const tasks = (tasksRes.data ?? []).filter(t => (t.workspace ?? 'owl') === 'owl')
  const tarefas = tasks.length > 0 ? (tasks.filter(t => t.status === 'concluido').length / tasks.length) * 100 : 0

  const out: Record<string, number> = {
    novos_clientes: novos,
    clientes_ativos: ativos,
    retencao: base > 0 ? 100 - churn : 100,
    tarefas_concluidas: Math.round(tarefas * 10) / 10,
    posts_publicados: (postsRes.data ?? []).length,
  }
  if (money) {
    const mrr = (servicesRes.data ?? []).filter(s => !internal.has(s.client_id)).reduce((s, x) => s + Number(x.amount), 0)
    const receita = countable(chargesRes.data as { amount: number }[]).reduce((s, c) => s + Number(c.amount), 0)
    const despesas = countable(expensesRes.data as { amount: number; category: string }[])
      .filter(e => !['prolabore', 'aplicacao', 'reinvestimento'].includes(e.category)).reduce((s, e) => s + Number(e.amount), 0)
    Object.assign(out, {
      mrr,
      ticket_medio: ativos > 0 ? Math.round(mrr / ativos) : 0,
      faturamento: receita,
      margem_lucro: receita > 0 ? Math.round(((receita - despesas) / receita) * 1000) / 10 : 0,
      churn: Math.round(churn * 10) / 10,
    })
  }
  return out
}

// Métricas das metas do FDMC: tarefas do board do FDMC e lançamentos do financeiro do FDMC
export async function computeFdmcMetrics(period: string): Promise<Record<string, number>> {
  const db = createServiceClient()
  const [y, m] = period.split('-').map(Number)
  const from = `${period}-01`
  const to = new Date(y, m, 0).toISOString().slice(0, 10)
  const [tasksRes, entriesRes] = await Promise.all([
    db.from('tasks').select('status').eq('workspace', 'fdmc').gte('due_date', from).lte('due_date', to),
    db.from('fdmc_entries').select('*').gte('entry_date', from).lte('entry_date', to),
  ])
  const tasks = tasksRes.data ?? []
  const entries = countable(entriesRes.data as { type: string; amount: number }[])
  const receita = entries.filter(e => e.type === 'receita').reduce((s, e) => s + Number(e.amount), 0)
  const despesa = entries.filter(e => e.type === 'despesa').reduce((s, e) => s + Number(e.amount), 0)
  return {
    tarefas_concluidas: tasks.length ? Math.round((tasks.filter(t => t.status === 'concluido').length / tasks.length) * 1000) / 10 : 0,
    faturamento: receita,
    margem_lucro: receita > 0 ? Math.round(((receita - despesa) / receita) * 1000) / 10 : 0,
  }
}
