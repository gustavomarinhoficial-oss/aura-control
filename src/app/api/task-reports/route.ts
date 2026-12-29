import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { saveTaskReport } from '@/lib/tasks/report'
import { isPartner } from '@/lib/tasks/reportAccess'
const MIGRATION = 'Falta rodar o SQL dos relatórios de tarefas (migration 071) no Supabase.'

export async function GET() {
  if (!(await isPartner())) return NextResponse.json({ error: 'Só os sócios veem os relatórios.' }, { status: 403 })
  const db = createServiceClient()
  const { data, error } = await db.from('task_reports')
    .select('id, kind, period_start, period_end, created_at, resumo:data->resumo, por_cliente:data->por_cliente')
    .order('period_start', { ascending: false }).order('created_at', { ascending: false }).limit(500)
  if (error) return NextResponse.json({ error: /task_reports/.test(error.message) ? MIGRATION : error.message }, { status: 500 })
  // clientes atendidos = clientes com pelo menos uma tarefa concluída no período
  const rows = (data ?? []).map(({ por_cliente, ...r }) => {
    const pc = (Array.isArray(por_cliente) ? por_cliente : []) as { cliente: string; feito?: string[] }[]
    const clientes = pc.filter(c => (c.feito?.length ?? 0) > 0 && c.cliente !== 'Sem cliente').length
    return { ...r, resumo: r.resumo ? { ...(r.resumo as object), clientes } : null }
  })
  return NextResponse.json(rows)
}

// Gera na hora, para qualquer período
export async function POST(request: Request) {
  if (!(await isPartner())) return NextResponse.json({ error: 'Só os sócios geram relatórios.' }, { status: 403 })
  const { inicio, fim } = await request.json().catch(() => ({}))
  const ok = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
  if (!ok(inicio) || !ok(fim) || inicio > fim) return NextResponse.json({ error: 'Escolha o início e o fim do período.' }, { status: 400 })
  try {
    const r = await saveTaskReport(createServiceClient(), 'avulso', inicio, fim)
    return NextResponse.json({ id: r.id, kind: r.kind, period_start: r.period_start, period_end: r.period_end, created_at: r.created_at, resumo: { ...r.data.resumo, clientes: r.data.por_cliente.filter(c => c.feito.length > 0 && c.cliente !== 'Sem cliente').length } })
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 })
  }
}
