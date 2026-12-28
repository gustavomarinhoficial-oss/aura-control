import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { goalsViewer } from '@/lib/goals/access'
import { METRICS, MONEY_METRICS } from '@/lib/goals/metrics'

const MIGRATION = 'Falta rodar o SQL das metas (migration 083) no Supabase.'

export async function GET() {
  const viewer = await goalsViewer()
  if (!viewer) return NextResponse.json({ error: 'Faça login' }, { status: 401 })
  const supabase = createServiceClient()
  let query = supabase.from('goals').select('*, clients(id, name)').order('created_at', { ascending: true })
  if (!viewer.partner) query = query.eq('scope', 'externa')
  const { data, error } = await query
  if (error) return NextResponse.json({ error: /scope|metric/.test(error.message) ? MIGRATION : error.message }, { status: 500 })
  return NextResponse.json(data)
}

export async function POST(request: Request) {
  const viewer = await goalsViewer()
  if (!viewer) return NextResponse.json({ error: 'Faça login' }, { status: 401 })
  const body = await request.json()
  const scope = body.scope === 'externa' ? 'externa' : 'interna'
  // só sócios criam metas; metas externas nunca usam métricas de dinheiro
  if (!viewer.partner) return NextResponse.json({ error: 'Só os sócios criam metas.' }, { status: 403 })
  const metric = METRICS.some(m => m.key === body.metric) ? body.metric : 'manual'
  if (scope === 'externa' && MONEY_METRICS.has(metric)) return NextResponse.json({ error: 'Metas externas não podem falar de valores.' }, { status: 400 })
  const target = Number(body.target_value)
  if (!Number.isFinite(target) || target <= 0) return NextResponse.json({ error: 'Informe o alvo da meta.' }, { status: 400 })

  const now = new Date()
  const supabase = createServiceClient()
  const { data, error } = await supabase.from('goals').insert({
    period: body.period ?? `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`,
    type: metric,
    metric,
    scope,
    target_value: target,
    title: body.title?.trim() || null,
    description: body.description?.trim() || null,
    deadline: body.deadline || null,
    current_value: Number(body.current_value) || 0,
    unit: body.unit || null,
    responsible_ids: Array.isArray(body.responsible_ids) ? body.responsible_ids : [],
  }).select('*, clients(id, name)').single()
  if (error) return NextResponse.json({ error: /scope|metric|responsible|description/.test(error.message) ? MIGRATION : error.message }, { status: 500 })
  return NextResponse.json(data, { status: 201 })
}
