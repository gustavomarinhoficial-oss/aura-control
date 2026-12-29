import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { randomUUID } from 'crypto'
import { insertIgnoringDuplicates } from '@/lib/db/insertMissing'
import { weekendToMonday, unshiftedDate, isCardExpense } from '@/lib/finance/businessDay'

const BUFFER_MONTHS = 3

function addMonths(dateStr: string, n: number): string {
  const d = new Date(dateStr + 'T12:00:00Z')
  d.setUTCMonth(d.getUTCMonth() + n)
  return d.toISOString().split('T')[0]
}

// Adota despesas recorrentes antigas (criadas antes do recurrence_group existir)
// agrupando por descrição, pra que também passem a ter os meses futuros gerados.
async function backfillLegacyGroups(supabase: ReturnType<typeof createServiceClient>) {
  const { data: legacy } = await supabase
    .from('expenses')
    .select('id, description')
    .eq('recurrent', true)
    .is('recurrence_group', null)

  if (!legacy?.length) return

  const groupByDescription = new Map<string, string>()
  for (const row of legacy) {
    const key = row.description.trim()
    if (!groupByDescription.has(key)) groupByDescription.set(key, randomUUID())
    await supabase.from('expenses').update({ recurrence_group: groupByDescription.get(key) }).eq('id', row.id)
  }
}

// Mantém sempre 3 meses de parcelas à frente pra cada despesa recorrente ativa,
// gerando uma de cada vez conforme o tempo passa (mesmo padrão de /api/charges/generate).
export async function POST() {
  const supabase = createServiceClient()
  const today = new Date().toISOString().split('T')[0]
  const futureLimit = addMonths(today, BUFFER_MONTHS)

  await backfillLegacyGroups(supabase)

  const { data: rows, error } = await supabase
    .from('expenses')
    .select('*')
    .eq('recurrent', true)
    .not('recurrence_group', 'is', null)
    .order('due_date', { ascending: false })

  if (error || !rows?.length) return NextResponse.json({ generated: 0 })

  const latestByGroup = new Map<string, typeof rows[number]>()
  // dia combinado de cada grupo = dia do lançamento mais antigo (rows vem do mais novo pro mais antigo)
  const anchorByGroup = new Map<string, number>()
  for (const row of rows) {
    const key = row.recurrence_group as string
    if (!latestByGroup.has(key)) latestByGroup.set(key, row)
    anchorByGroup.set(key, Number(String(row.due_date).slice(8, 10)))
  }

  let totalGenerated = 0
  const newExpenses: { description: string; amount: number; category: string; due_date: string; recurrent: boolean; recurrence_group: string; recurrence_end_date: string | null; notes: string | null; business_unit?: string; member_id?: string }[] = []

  for (const [group, latest] of latestByGroup) {
    if (latest.due_date >= futureLimit) continue

    // Cartão (Nubank 14, Mercado Pago e Inter 15) fica no dia certo; o resto, sábado/domingo vai para a segunda
    const card = isCardExpense(latest.description, latest.notes)
    let dueDate = addMonths(card ? latest.due_date : unshiftedDate(latest.due_date, anchorByGroup.get(group) ?? 0), 1)
    while (dueDate <= futureLimit) {
      if (latest.recurrence_end_date && dueDate >= latest.recurrence_end_date) break
      newExpenses.push({
        description: latest.description,
        amount: latest.amount,
        category: latest.category,
        due_date: card ? dueDate : weekendToMonday(dueDate),
        recurrent: true,
        recurrence_group: group,
        recurrence_end_date: latest.recurrence_end_date,
        notes: latest.notes,
        ...(latest.member_id ? { member_id: latest.member_id } : {}),
        ...(latest.business_unit && latest.business_unit !== 'brands' ? { business_unit: latest.business_unit } : {}),
      })
      dueDate = addMonths(dueDate, 1)
    }
  }

  if (newExpenses.length > 0) {
    // Se essa rota rodar duas vezes quase junto (mesma causa da BMF/Petnico duplicadas), o índice único
    // barra a repetição e só as parcelas que faltam entram (ver insertIgnoringDuplicates).
    totalGenerated = await insertIgnoringDuplicates(supabase, 'expenses', newExpenses)
  }

  return NextResponse.json({ generated: totalGenerated })
}
