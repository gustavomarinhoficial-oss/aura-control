import { NextResponse } from 'next/server'
import { isInternalClient } from '@/lib/internalClient'
import { countable } from '@/lib/finance/hold'
import { createServiceClient } from '@/lib/supabase/server'

export async function GET() {
  const supabase = createServiceClient()
  const today = new Date()
  const currentMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`
  const monthStart = `${currentMonth}-01`
  const monthEnd = new Date(today.getFullYear(), today.getMonth() + 1, 0).toISOString().split('T')[0]
  // Churn do mês = quem saiu neste mês + quem encerrou no último dia do mês passado
  // (contrato que acabou no fim do mês passado deixa de pagar a partir deste).
  // Datas no fuso de São Paulo.
  const todaySP = today.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
  const [ty, tm] = todaySP.split('-').map(Number)
  const lastDayPrev = new Date(Date.UTC(ty, tm - 1, 0)).toISOString().slice(0, 10)
  const churnFrom = lastDayPrev
  const churnUntil = `${tm === 12 ? ty + 1 : ty}-${String(tm === 12 ? 1 : tm + 1).padStart(2, '0')}-01`
  // mesma janela do mês passado (para comparar)
  const prevChurnFrom = new Date(Date.UTC(ty, tm - 2, 0)).toISOString().slice(0, 10)
  const curMonthStart = `${todaySP.slice(0, 7)}-01`
  const next7 = new Date(today)
  next7.setDate(next7.getDate() + 7)

  const [clientsRes, servicesRes, chargesMonthRes, overdueRes, upcomingRes, churnedClientsRes, churnedServicesRes, prevChurnRes, newServicesRes] = await Promise.all([
    supabase.from('clients').select('id, status, name, started_at'),
    supabase.from('services').select('amount, type, active').eq('active', true).eq('type', 'recorrente'),
    supabase.from('charges').select('*').gte('due_date', monthStart).lte('due_date', monthEnd),
    supabase.from('charges').select('*').is('paid_at', null).lt('due_date', today.toISOString().split('T')[0]),
    supabase.from('charges').select('*, clients(name)').is('paid_at', null).neq('status', 'atrasado').gte('due_date', today.toISOString().split('T')[0]).lte('due_date', next7.toISOString().split('T')[0]).order('due_date'),
    // Clientes que cancelaram/ficaram inativos este mÃªs (via histÃ³rico)
    supabase.from('client_status_history').select('client_id').eq('new_status', 'encerrado').gte('changed_at', `${churnFrom}T00:00:00-03:00`).lt('changed_at', `${churnUntil}T00:00:00-03:00`),
    // ServiÃ§os recorrentes encerrados este mÃªs (MRR churn)
    supabase.from('services').select('amount').eq('active', false).eq('type', 'recorrente').gte('ended_at', churnFrom).lt('ended_at', churnUntil),
    supabase.from('services').select('amount').eq('active', false).eq('type', 'recorrente').gte('ended_at', prevChurnFrom).lt('ended_at', churnFrom),
    supabase.from('services').select('amount').eq('active', true).eq('type', 'recorrente').gte('started_at', curMonthStart),
  ])

  // Antes essas consultas falhando silenciosamente virava um dashboard com
  // tudo zerado (MRR, receita, etc) sem avisar nada -- parecia dado real e
  // nao era. Se alguma falhar (ex: banco acordando de uma pausa por
  // inatividade), devolve erro de verdade em vez de fingir que esta tudo a zero.
  const failed = [
    ['clients', clientsRes], ['services', servicesRes], ['charges (mes)', chargesMonthRes],
    ['charges (atraso)', overdueRes], ['charges (proximas)', upcomingRes],
    ['client_status_history', churnedClientsRes], ['services (churn)', churnedServicesRes],
  ].find(([, res]) => (res as { error: unknown }).error)
  if (failed) {
    const [label, res] = failed as [string, { error: { message: string } }]
    return NextResponse.json({ error: `Falha ao consultar ${label}: ${res.error.message}` }, { status: 500 })
  }

  const internalIds = new Set((clientsRes.data ?? []).filter(isInternalClient).map(c => c.id))
  const activeClients = (clientsRes.data ?? []).filter(c => c.status === 'ativo' && !internalIds.has(c.id)).length
  const mrr = (servicesRes.data ?? []).reduce((sum, s) => sum + Number(s.amount), 0)

  // Churn
  const clientChurn = new Set((churnedClientsRes.data ?? []).map(c => c.client_id).filter(id => !internalIds.has(id))).size
  const mrrChurn = (churnedServicesRes.data ?? []).reduce((sum, s) => sum + Number(s.amount), 0)
  // Como estava no fim do mês passado: MRR de hoje + o que saiu − o que entrou neste mês
  const newMrr = (newServicesRes.data ?? []).reduce((sum, s) => sum + Number(s.amount), 0)
  const prevMrr = mrr + mrrChurn - newMrr
  const newClients = (clientsRes.data ?? []).filter(c => c.status === 'ativo' && !internalIds.has(c.id) && c.started_at && c.started_at >= curMonthStart).length
  const prevActiveClients = activeClients + clientChurn - newClients
  const prevMrrChurn = (prevChurnRes.data ?? []).reduce((sum, s) => sum + Number(s.amount), 0)
  const charges = countable(chargesMonthRes.data)
  const estimatedMonth = charges.reduce((sum, c) => sum + Number(c.amount), 0)
  const receivedMonth = charges.filter(c => c.paid_at).reduce((sum, c) => sum + Number(c.amount), 0)
  const overdueCount = countable(overdueRes.data).length

  // Receita realizada por mÃªs nos Ãºltimos 6 meses -- consultas em paralelo
  // (antes eram sequenciais, uma esperando a outra, deixando essa rota lenta)
  const last6Months = Array.from({ length: 6 }, (_, idx) => {
    const i = 5 - idx
    const d = new Date(today.getFullYear(), today.getMonth() - i, 1)
    const mStart = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`
    const mEnd = new Date(d.getFullYear(), d.getMonth() + 1, 0).toISOString().split('T')[0]
    return { d, mStart, mEnd }
  })
  const monthResults = await Promise.all(
    last6Months.map(({ mStart, mEnd }) =>
      supabase.from('charges').select('*').not('paid_at', 'is', null).gte('paid_at', mStart).lte('paid_at', mEnd)
    )
  )
  const failedMonth = monthResults.find(res => res.error)
  if (failedMonth) {
    return NextResponse.json({ error: `Falha ao consultar gráfico de receita: ${failedMonth.error!.message}` }, { status: 500 })
  }
  const chartData = last6Months.map(({ d }, idx) => ({
    month: d.toLocaleDateString('pt-BR', { month: 'short' }),
    value: countable(monthResults[idx].data).reduce((sum, c) => sum + Number(c.amount), 0),
  }))

  return NextResponse.json({
    activeClients,
    mrr,
    estimatedMonth,
    receivedMonth,
    overdueCount,
    clientChurn,
    mrrChurn,
    prevMrr, prevActiveClients, prevMrrChurn,
    chartData,
    upcoming: upcomingRes.data ?? [],
  })
}
