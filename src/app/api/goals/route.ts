import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { goalsViewer } from '@/lib/goals/access'
import { METRICS, MONEY_METRICS, FDMC_METRICS } from '@/lib/goals/metrics'
import { isFdmcClient } from '@/lib/internalClient'
import { canAccessFdmc } from '@/lib/roles'
import { fdmcClientId } from '@/lib/fdmc/client'

const isFdmc = (r: Request) => new URL(r.url).searchParams.get('workspace') === 'fdmc'
const clientOf = (g: { clients?: unknown }) => { const c = g.clients as { name?: string } | { name?: string }[] | null; return Array.isArray(c) ? c[0] : c }

const MIGRATION = 'Falta rodar o SQL das metas (migration 083) no Supabase.'

// ?workspace=fdmc: metas do FDMC (só Gustavo e Gabriel); sem isso, as da OWL
export async function GET(request: Request) {
  const viewer = await goalsViewer()
  if (!viewer) return NextResponse.json({ error: 'Faça login' }, { status: 401 })
  const fdmc = isFdmc(request)
  if (fdmc && !canAccessFdmc(viewer.role)) return NextResponse.json({ error: 'Sem acesso' }, { status: 403 })
  const supabase = createServiceClient()
  let query = supabase.from('goals').select('*, clients(id, name)').order('created_at', { ascending: true })
  if (!viewer.partner) query = query.eq('scope', 'externa')
  const { data, error } = await query
  if (error) return NextResponse.json({ error: /scope|metric/.test(error.message) ? MIGRATION : error.message }, { status: 500 })
  return NextResponse.json((data ?? []).filter(g => isFdmcClient(clientOf(g)) === fdmc))
}

export async function POST(request: Request) {
  const viewer = await goalsViewer()
  if (!viewer) return NextResponse.json({ error: 'Faça login' }, { status: 401 })
  const body = await request.json()
  const fdmc = isFdmc(request)
  if (fdmc && !canAccessFdmc(viewer.role)) return NextResponse.json({ error: 'Sem acesso' }, { status: 403 })
  const scope = body.scope === 'externa' && !fdmc ? 'externa' : 'interna'
  // só sócios criam metas; metas externas nunca usam métricas de dinheiro
  if (!viewer.partner) return NextResponse.json({ error: 'Só os sócios criam metas.' }, { status: 403 })
  const metric = METRICS.some(m => m.key === body.metric) && (!fdmc || FDMC_METRICS.includes(body.metric)) ? body.metric : 'manual'
  if (scope === 'externa' && MONEY_METRICS.has(metric)) return NextResponse.json({ error: 'Metas externas não podem falar de valores.' }, { status: 400 })
  const target = Number(body.target_value)
  if (!Number.isFinite(target) || target <= 0) return NextResponse.json({ error: 'Informe o alvo da meta.' }, { status: 400 })

  const now = new Date()
  const supabase = createServiceClient()
  const clientId = fdmc ? await fdmcClientId(supabase, true) : null
  const { data, error } = await supabase.from('goals').insert({
    client_id: clientId,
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
