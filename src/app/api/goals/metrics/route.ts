import { NextResponse } from 'next/server'
import { goalsViewer } from '@/lib/goals/access'
import { computeMetrics, computeFdmcMetrics } from '@/lib/goals/compute'
import { canAccessFdmc } from '@/lib/roles'

// Valores atuais de cada métrica no mês (?period=yyyy-mm). Dinheiro só para sócios.
export async function GET(request: Request) {
  const viewer = await goalsViewer()
  if (!viewer) return NextResponse.json({ error: 'Faça login' }, { status: 401 })
  const sp = new URL(request.url).searchParams
  const p = sp.get('period')
  const now = new Date()
  const period = p && /^\d{4}-\d{2}$/.test(p) ? p : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  if (sp.get('workspace') === 'fdmc') {
    if (!canAccessFdmc(viewer.role)) return NextResponse.json({ error: 'Sem acesso' }, { status: 403 })
    return NextResponse.json(await computeFdmcMetrics(period))
  }
  return NextResponse.json(await computeMetrics(period, viewer.partner))
}
