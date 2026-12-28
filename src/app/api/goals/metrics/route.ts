import { NextResponse } from 'next/server'
import { goalsViewer } from '@/lib/goals/access'
import { computeMetrics } from '@/lib/goals/compute'

// Valores atuais de cada métrica no mês (?period=yyyy-mm). Dinheiro só para sócios.
export async function GET(request: Request) {
  const viewer = await goalsViewer()
  if (!viewer) return NextResponse.json({ error: 'Faça login' }, { status: 401 })
  const p = new URL(request.url).searchParams.get('period')
  const now = new Date()
  const period = p && /^\d{4}-\d{2}$/.test(p) ? p : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  return NextResponse.json(await computeMetrics(period, viewer.partner))
}
