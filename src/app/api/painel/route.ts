import { NextResponse } from 'next/server'
import { isInternalClient } from '@/lib/internalClient'
import { createServiceClient } from '@/lib/supabase/server'
import { countable } from '@/lib/finance/hold'
import { canAccessFinance } from '@/lib/finance/access'
import { isUnit, unitOf, UNIT_KEYS, type BusinessUnit } from '@/lib/finance/units'

// Painel Empresarial (Dashboard do Gustavo). ?month=AAAA-MM&unit=all|brands|creators|films
// Faturamento = cobranças pagas no mês; lucro = faturamento − despesas da operação
// (sem pró-labore, aplicação e reinvestimento, igual ao Financeiro).
const NON_OPERATING = new Set(['prolabore', 'aplicacao', 'reinvestimento'])

function monthKey(d: Date) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` }

export async function GET(request: Request) {
  if (!(await canAccessFinance('owl'))) return NextResponse.json({ error: 'Acesso negado' }, { status: 403 })
  const url = new URL(request.url)
  const today = new Date()
  const monthParam = url.searchParams.get('month')
  const month = monthParam && /^\d{4}-\d{2}$/.test(monthParam) ? monthParam : monthKey(today)
  const unitParam = url.searchParams.get('unit')
  const unit: BusinessUnit | 'all' = isUnit(unitParam) ? unitParam : 'all'
  // ?span=3|6|12: soma os últimos N meses até o mês escolhido (compara com os N anteriores)
  const spanParam = Number(url.searchParams.get('span'))
  const span = [3, 6, 12].includes(spanParam) ? spanParam : 1

  const [y, m] = month.split('-').map(Number)
  // 24 meses até o mês escolhido (para mensal, trimestral e anual)
  const keys: string[] = []
  for (let i = 23; i >= 0; i--) keys.push(monthKey(new Date(y, m - 1 - i, 1)))
  const from = `${keys[0]}-01`
  const to = new Date(y, m, 0).toISOString().split('T')[0]

  const sb = createServiceClient()
  const [chargesRes, expensesRes, cashRes, movRes, settingsRes, servicesRes, projectsRes, clientsRes] = await Promise.all([
    sb.from('charges').select('*').not('paid_at', 'is', null).gte('paid_at', from).lte('paid_at', `${to}T23:59:59`),
    sb.from('expenses').select('*').gte('due_date', from).lte('due_date', to),
    sb.from('available_cash').select('amount, updated_at').eq('workspace', 'owl').maybeSingle(),
    sb.from('cash_movements').select('amount, date'),
    sb.from('cash_settings').select('reserve_target').limit(1).maybeSingle(),
    sb.from('services').select('client_id, amount, type, active').eq('active', true).eq('type', 'recorrente'),
    sb.from('tasks').select('id, title, status, priority, due_date, is_template, clients(id, name, logo_url)').eq('workspace', 'owl').neq('status', 'concluido').order('due_date', { ascending: true, nullsFirst: false }).limit(40),
    sb.from('clients').select('id, name, logo_url, status'),
  ])
  const err = chargesRes.error || expensesRes.error
  if (err) return NextResponse.json({ error: err.message }, { status: 500 })

  const charges = countable(chargesRes.data)
  const expenses = countable(expensesRes.data).filter(e => !NON_OPERATING.has(e.category))
  const inUnit = (r: { business_unit?: string | null }) => unit === 'all' || unitOf(r) === unit

  const revenueBy = (key: string, u?: BusinessUnit) => charges
    .filter(c => String(c.paid_at).startsWith(key) && (u ? unitOf(c) === u : inUnit(c)))
    .reduce((s, c) => s + Number(c.amount), 0)
  const expenseBy = (key: string) => expenses
    .filter(e => String(e.due_date).startsWith(key) && inUnit(e))
    .reduce((s, e) => s + Number(e.amount), 0)

  const series = keys.map(k => {
    const revenue = revenueBy(k)
    const exp = expenseBy(k)
    return { key: k, revenue, expenses: exp, profit: revenue - exp }
  })
  const sum = (rows: typeof series) => rows.reduce((a, r) => ({ ...a, revenue: a.revenue + r.revenue, expenses: a.expenses + r.expenses, profit: a.profit + r.profit }), { key: '', revenue: 0, expenses: 0, profit: 0 })
  const periodKeys = keys.slice(-span)
  const cur = sum(series.slice(-span))
  const prev = sum(series.slice(-2 * span, -span))
  const inPeriod = (d: unknown) => periodKeys.some(k => String(d).startsWith(k))

  const byUnit = UNIT_KEYS.map(u => ({ unit: u, value: periodKeys.reduce((s, k) => s + revenueBy(k, u), 0) }))

  // Principais clientes: o que pagaram no mês (na frente escolhida) + mensalidade recorrente
  const clients = new Map((clientsRes.data ?? []).map(c => [c.id, c]))
  const fee = new Map<string, number>()
  for (const s of servicesRes.data ?? []) fee.set(s.client_id, (fee.get(s.client_id) ?? 0) + Number(s.amount))
  const paid = new Map<string, number>()
  for (const c of charges) {
    if (!c.client_id || !inPeriod(c.paid_at) || !inUnit(c)) continue
    paid.set(c.client_id, (paid.get(c.client_id) ?? 0) + Number(c.amount))
  }
  const ids = new Set([...paid.keys(), ...(unit === 'all' || unit === 'brands' ? fee.keys() : [])])
  const topClients = [...ids]
    .map(id => ({ id, name: clients.get(id)?.name ?? '—', logo_url: clients.get(id)?.logo_url ?? null, status: clients.get(id)?.status ?? 'ativo', paid: paid.get(id) ?? 0, fee: fee.get(id) ?? 0 }))
    .filter(c => (c.paid > 0 || c.fee > 0) && !isInternalClient(c))
    .sort((a, b) => Math.max(b.paid, b.fee) - Math.max(a.paid, a.fee))
    .slice(0, 6)

  // Próximas tarefas (abertas, pelo prazo; modelos ficam de fora)
  const tasks = ((projectsRes.data ?? []) as unknown as { id: string; title: string; status: string; priority: string; due_date: string | null; is_template?: boolean | null; clients: { id: string; name: string; logo_url: string | null } | null }[])
    .filter(t => !t.is_template)
    .slice(0, 6)
    .map(t => ({ id: t.id, title: t.title, status: t.status, priority: t.priority, due_date: t.due_date, client: t.clients }))

  const reserve = (movRes.data ?? []).reduce((s, r) => s + Number(r.amount), 0)
  const curStart = `${monthKey(today)}-01`
  const prevReserve = (movRes.data ?? []).filter(r => String(r.date) < curStart).reduce((s, r) => s + Number(r.amount), 0)

  return NextResponse.json({
    month, unit, span,
    revenue: cur.revenue, prevRevenue: prev.revenue,
    profit: cur.profit, prevProfit: prev.profit, expenses: cur.expenses,
    cash: Number(cashRes.data?.amount ?? 0), cashUpdatedAt: cashRes.data?.updated_at ?? null,
    reserve, prevReserve, reserveTarget: Number(settingsRes.data?.reserve_target ?? 0),
    series, byUnit, topClients, tasks,
  })
}
