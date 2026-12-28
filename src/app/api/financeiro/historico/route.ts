import { NextResponse } from 'next/server'
import { countable } from '@/lib/finance/hold'
import { createServiceClient } from '@/lib/supabase/server'
import { isUnit, unitOf } from '@/lib/finance/units'

// Receita (cobranças pagas) x despesas dos últimos N meses (?months=3|6|12|24, padrão 6; ?unit= filtra a frente)
export async function GET(request: Request) {
  const supabase = createServiceClient()
  const sp = new URL(request.url).searchParams
  const n = Math.min(24, Math.max(1, Number(sp.get('months')) || 6))
  const unitParam = sp.get('unit')
  const unit = isUnit(unitParam) ? unitParam : null
  const inUnit = <T extends { business_unit?: string | null }>(rows: T[]) => (unit ? rows.filter(r => unitOf(r) === unit) : rows)
  const months: { year: number; month: number; label: string; key: string }[] = []
  const now = new Date()
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    const label = `${d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')}/${String(d.getFullYear()).slice(2)}`
    months.push({ year: d.getFullYear(), month: d.getMonth() + 1, label, key })
  }

  const last = months[months.length - 1]
  const from = `${months[0].key}-01`
  const to = new Date(last.year, last.month, 0).toISOString().split('T')[0]

  const [chargesRes, expensesRes] = await Promise.all([
    supabase.from('charges').select('*').not('paid_at', 'is', null).gte('paid_at', from).lte('paid_at', to),
    supabase.from('expenses').select('*').gte('due_date', from).lte('due_date', to),
  ])

  const result = months.map(({ key, label }) => {
    const revenue = inUnit(countable(chargesRes.data))
      .filter(c => c.paid_at?.startsWith(key))
      .reduce((s, c) => s + Number(c.amount), 0)
    const monthExp = inUnit(countable(expensesRes.data)).filter(e => e.due_date?.startsWith(key))
    // Pró-labore vai separado: não conta como despesa nem reduz o lucro.
    const expenses = monthExp.filter(e => e.category !== 'prolabore' && e.category !== 'aplicacao' && e.category !== 'reinvestimento').reduce((s, e) => s + Number(e.amount), 0)
    // Reinvestimento (equipamentos, melhorias) vai à parte: sai do caixa, mas não é custo da operação
    const reinvestimento = monthExp.filter(e => e.category === 'reinvestimento').reduce((s, e) => s + Number(e.amount), 0)
    const prolabore = monthExp.filter(e => e.category === 'prolabore').reduce((s, e) => s + Number(e.amount), 0)
    return { label, key, revenue, expenses, prolabore, reinvestimento, profit: revenue - expenses }
  })

  return NextResponse.json(result)
}
