import { NextResponse } from 'next/server'
import { createServiceClient, requireUser } from '@/lib/supabase/server'
import { getRole, ROLE_NAME } from '@/lib/roles'
import { createOwlExpense } from '@/lib/finance/create'
import { FINANCE_ROLES, DEAL_MIGRATION_ERROR, isDealMigrationError } from '@/lib/influencers/deals'
import { igHandle, type InfluencerRow } from '@/lib/influencers/contacts'

const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)

// Lança no Financeiro da OWL os pagamentos de um influenciador fechado, com valor e data já conferidos na tela.
// Só quem tem acesso ao Financeiro (Gustavo, Gabriel, Thomas).
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser()
  const role = getRole(user?.user_metadata, user?.app_metadata)
  if (!user || !FINANCE_ROLES.includes(role)) return NextResponse.json({ error: 'Só o Gustavo, o Gabriel e o Thomas lançam no Financeiro.' }, { status: 403 })

  const { id } = await params
  const body = await request.json().catch(() => ({}))
  const parcelas = Array.isArray(body.parcelas) ? body.parcelas as { label?: string; amount: number; due: string }[] : []
  if (!parcelas.length || parcelas.some(p => !(Number(p.amount) > 0) || !isDate(p.due))) {
    return NextResponse.json({ error: 'Confira o valor e a data de cada pagamento.' }, { status: 400 })
  }

  const db = createServiceClient()
  const { data: row, error } = await db.from('influencers').select('*, clients(id, name)').eq('id', id).maybeSingle()
  if (error) return NextResponse.json({ error: isDealMigrationError(error.message) ? DEAL_MIGRATION_ERROR : error.message }, { status: 500 })
  if (!row) return NextResponse.json({ error: 'Contato não encontrado.' }, { status: 404 })
  const c = row as InfluencerRow
  if (c.finance_launched_at && !body.again) return NextResponse.json({ error: 'Os pagamentos deste influenciador já foram lançados.' }, { status: 409 })

  const who = igHandle(c) ?? c.name
  const client = c.clients?.name
  const created: unknown[] = []
  for (const [i, p] of parcelas.entries()) {
    const r = await createOwlExpense({
      description: `Influenciador ${who}${client ? ` · ${client}` : ''}${parcelas.length > 1 ? ` (${i + 1}/${parcelas.length})` : ''}`,
      amount: Math.round(Number(p.amount) * 100) / 100,
      category: 'marketing',
      due_date: p.due,
      notes: [`Ativação com influenciador${client ? ` de ${client}` : ''}.`, p.label ? `Parcela: ${p.label}.` : null, c.payment_terms ? `Condição: ${c.payment_terms}.` : null, `Lançado por ${ROLE_NAME[role]} pela aba Influenciadores.`].filter(Boolean).join(' '),
      paid_at: null,
    })
    if (!r.ok) return NextResponse.json({ error: `${created.length ? `${created.length} lançado(s), mas o seguinte falhou: ` : ''}${r.error}` }, { status: r.status })
    created.push(r.data)
  }

  const { data: updated } = await db.from('influencers').update({ finance_launched_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq('id', id).select('*, clients(id, name)').single()
  return NextResponse.json({ contact: updated, created: created.length })
}
