import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { reportFileName } from '@/lib/tasks/report'
import { isPartner } from '@/lib/tasks/reportAccess'

// Baixa o arquivo do relatório (JSON leve, para mandar para a IA)
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isPartner())) return NextResponse.json({ error: 'Só os sócios veem os relatórios.' }, { status: 403 })
  const { id } = await params
  const db = createServiceClient()
  const { data, error } = await db.from('task_reports').select('kind, period_start, period_end, data').eq('id', id).maybeSingle()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (!data) return NextResponse.json({ error: 'Relatório não encontrado' }, { status: 404 })
  return new NextResponse(JSON.stringify(data.data, null, 1), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="${reportFileName(data)}"`,
    },
  })
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isPartner())) return NextResponse.json({ error: 'Só os sócios apagam relatórios.' }, { status: 403 })
  const { id } = await params
  const { error } = await createServiceClient().from('task_reports').delete().eq('id', id).eq('kind', 'avulso')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
