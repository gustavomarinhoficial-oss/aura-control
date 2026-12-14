import { createServiceClient } from '@/lib/supabase/server'
import { createOwlExpense, createFdmcEntry } from '@/lib/finance/create'
import { addMonthsClamped, parseInstallments } from '@/lib/finance/installments'
import { matchByName, norm } from '@/lib/meetings/voiceParse'
import { ToolError } from './errors'
import type { Tool } from './tools'
import { BUSINESS_UNITS, UNIT_KEYS, isUnit, unitOf, type BusinessUnit } from '@/lib/finance/units'
import { weekendToMonday, effectiveExpenseDue } from '@/lib/finance/businessDay'
import { counts, effAmount, parseActual, HOLD_MIGRATION_ERROR } from '@/lib/finance/hold'
import { setHold } from '@/lib/finance/holdServer'

// Ferramentas do Financeiro (OWL e FDMC) para o Claude: lançar despesa/receita, marcar como pago, listar e resumir o mês.
// Só aparecem para tokens com o escopo "financeiro".

const fail = (msg: string): never => { throw new ToolError(msg) }

const EXPENSE_CATS: Record<string, string> = {
  prolabore: 'Pró-labore', aplicacao: 'Aplicação / aporte', salario: 'Salário', freelancer: 'Freelancer',
  impostos: 'Impostos', aluguel: 'Aluguel', software: 'Software/Tools', marketing: 'Marketing', pessoal: 'Pessoal',
  comida: 'Comida', transporte: 'Transporte (Uber, combustível, estacionamento)', assinaturas: 'Assinaturas',
  reinvestimento: 'Reinvestimento (equipamentos, melhorias)', outro: 'Outro',
}
const FDMC_REVENUE_CATS: Record<string, string> = { vendas: 'Vendas', servicos: 'Serviços', comissao: 'Comissão', outro: 'Outro' }

const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && new Date(v + 'T12:00:00Z').toISOString().startsWith(v)
const isMonth = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v)
const todayBR = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
const paidAtISO = (d: string) => new Date(`${d}T12:00:00-03:00`).toISOString()
const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

function empresa(v: unknown): 'owl' | 'fdmc' {
  const e = typeof v === 'string' ? v.toLowerCase().trim() : ''
  if (e === 'owl' || e === 'fdmc') return e
  return fail('"empresa" deve ser "owl" (OWL Creative Club) ou "fdmc".')
}

function valor(v: unknown): number {
  const n = typeof v === 'number' ? v : Number(String(v ?? '').replace(/\./g, '').replace(',', '.'))
  if (!(n > 0)) return fail('"valor" deve ser um número maior que zero (ex.: 386.5).')
  return Math.round(n * 100) / 100
}

function categoria(v: unknown, cats: Record<string, string>): string {
  if (v === undefined || v === null || v === '') return 'outro'
  const q = norm(String(v))
  const hit = Object.entries(cats).find(([k, label]) => norm(k) === q || norm(label) === q || norm(label).startsWith(q))
  return hit ? hit[0] : fail(`Categoria "${v}" não existe. Use uma destas: ${Object.keys(cats).join(', ')}.`)
}

function monthRange(m: string) {
  const [y, mo] = m.split('-').map(Number)
  const last = new Date(Date.UTC(y, mo, 0)).getUTCDate()
  return { from: `${m}-01`, to: `${m}-${String(last).padStart(2, '0')}` }
}

type Row = Record<string, unknown>
// "atrasado" só depois do dia útil: vencimento no sábado/domingo conta a partir da segunda
const status = (paidAt: unknown, due: string, hold?: unknown) =>
  (hold === 'em_espera' || hold === 'anulado' ? hold : paidAt ? 'pago' : weekendToMonday(due) < todayBR() ? 'atrasado' : 'pendente')

function shapeExpense(r: Row, tipo: 'despesa' | 'receita', dateKey: string) {
  return {
    id: r.id,
    tipo,
    descricao: r.description,
    valor: Number(r.amount),
    valor_real: r.actual_amount === null || r.actual_amount === undefined ? null : Number(r.actual_amount),
    vencimento: r[dateKey],
    categoria: r.category ?? null,
    status: status(r.paid_at, String(r[dateKey]), r.hold_status),
    ...(r.hold_status ? { motivo: r.hold_reason ?? null } : {}),
    pago_em: r.paid_at ? new Date(String(r.paid_at)).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }) : null,
    parcela: r.installments_total ? `${r.installment_number}/${r.installments_total}` : null,
    recorrente: !!r.recurrent,
    observacoes: r.notes ?? null,
  }
}

const tipoArg = (v: unknown): 'despesa' | 'receita' => (v === 'despesa' || v === 'receita' ? v : fail('"tipo" deve ser despesa ou receita.'))
const idArg = (v: unknown): string => (typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v) ? v : fail('"id" inválido. Use um id de fin_listar.'))
const tableOf = (emp: 'owl' | 'fdmc', tipo: 'despesa' | 'receita') => (emp === 'fdmc' ? 'fdmc_entries' : tipo === 'receita' ? 'charges' : 'expenses') as 'fdmc_entries' | 'charges' | 'expenses'

// Na OWL toda receita/despesa é de uma frente. Sem a frente, o Claude precisa perguntar ao Gustavo.
const frenteProp = { type: 'string', enum: UNIT_KEYS, description: 'OWL (obrigatório): brands = OWL Brands (empresas, gestão/conteúdo/tráfego), creators = OWL Creators (comissão de agenciamento de creators), films = OWL Films (coberturas de evento). Se não estiver claro, pergunte ao Gustavo.' }
function frente(v: unknown): BusinessUnit {
  if (isUnit(v)) return v
  return fail(`Na OWL, informe a "frente": ${UNIT_KEYS.map(u => `${u} (${BUSINESS_UNITS[u].label}: ${BUSINESS_UNITS[u].hint})`).join(', ')}. Se não souber, pergunte ao Gustavo.`)
}

const empresaProp = { type: 'string', enum: ['owl', 'fdmc'], description: '"owl" = OWL Creative Club; "fdmc" = FDMC.' }

export const FINANCE_TOOLS: Tool[] = [
  {
    name: 'fin_categorias',
    description: 'Lista as categorias de despesa (OWL e FDMC) e de receita (FDMC). Use antes de lançar se não souber a categoria certa.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    async run() {
      return {
        despesa: Object.entries(EXPENSE_CATS).map(([chave, nome]) => ({ chave, nome })),
        receita_fdmc: Object.entries(FDMC_REVENUE_CATS).map(([chave, nome]) => ({ chave, nome })),
        frentes_owl: UNIT_KEYS.map(u => ({ chave: u, nome: BUSINESS_UNITS[u].label, o_que_e: BUSINESS_UNITS[u].hint })),
        observacao: 'Pró-labore, Aplicação e Reinvestimento ficam fora do custo operacional e do lucro. Receita da OWL é uma cobrança de um cliente (não tem categoria).',
      }
    },
  },
  {
    name: 'fin_criar_despesa',
    description: 'Lança uma despesa no Financeiro da OWL ou do FDMC. Formas: "avista" (padrão), "parcelado" (cria todas as N parcelas, uma por mês, a partir do vencimento) ou "recorrente" (todo mês, por N meses ou sem prazo). Confirme com o Gustavo valor, data e categoria antes de lançar.',
    inputSchema: {
      type: 'object',
      properties: {
        empresa: empresaProp,
        descricao: { type: 'string' },
        valor: { type: 'number', description: 'Valor em reais. Parcelado: valor de CADA parcela, a menos que valor_e_do_total=true.' },
        vencimento: { type: 'string', description: 'AAAA-MM-DD. Parcelado: data da 1ª parcela.' },
        categoria: { type: 'string', description: 'Chave ou nome da categoria (fin_categorias). Padrão: outro.' },
        frente: frenteProp,
        forma: { type: 'string', enum: ['avista', 'parcelado', 'recorrente'] },
        parcelas: { type: 'number', description: 'Parcelado: em quantas vezes (2 a 60).' },
        valor_e_do_total: { type: 'boolean', description: 'Parcelado: true se o "valor" é o total da compra (divide entre as parcelas).' },
        meses: { type: 'number', description: 'Recorrente: por quantos meses (vazio = sem prazo).' },
        ja_paga: { type: 'boolean', description: 'true se já foi paga (no parcelado, só a 1ª parcela).' },
        data_pagamento: { type: 'string', description: 'AAAA-MM-DD; padrão = vencimento.' },
        observacoes: { type: 'string' },
      },
      required: ['empresa', 'descricao', 'valor', 'vencimento'],
      additionalProperties: false,
    },
    async run(a) {
      const emp = empresa(a.empresa)
      if (typeof a.descricao !== 'string' || !a.descricao.trim()) return fail('Informe a "descricao".')
      if (!isDate(a.vencimento)) return fail('"vencimento" deve estar no formato AAAA-MM-DD.')
      const amount = valor(a.valor)
      const category = categoria(a.categoria, EXPENSE_CATS)
      const unit = emp === 'owl' ? frente(a.frente) : null
      const forma = a.forma ?? 'avista'
      if (!['avista', 'parcelado', 'recorrente'].includes(String(forma))) return fail('"forma" deve ser avista, parcelado ou recorrente.')
      if (a.data_pagamento !== undefined && !isDate(a.data_pagamento)) return fail('"data_pagamento" deve estar no formato AAAA-MM-DD.')
      const body: Record<string, unknown> = {
        description: a.descricao.trim(),
        amount,
        category,
        notes: typeof a.observacoes === 'string' ? a.observacoes : null,
        paid_at: a.ja_paga ? paidAtISO((a.data_pagamento as string) ?? a.vencimento) : null,
      }
      if (forma === 'parcelado') {
        const n = parseInstallments(a.parcelas)
        if (!n) return fail('Parcelado: informe "parcelas" (2 a 60).')
        body.installments = n
        body.amount_mode = a.valor_e_do_total ? 'total' : 'parcela'
      } else if (forma === 'recorrente') {
        body.recurrent = true
        const m = Number(a.meses)
        body.recurrence_end_date = a.meses !== undefined && Number.isInteger(m) && m >= 1 ? addMonthsClamped(a.vencimento, m) : null
      }
      const r = emp === 'owl'
        ? await createOwlExpense({ ...body, due_date: a.vencimento, business_unit: unit })
        : await createFdmcEntry({ ...body, type: 'despesa', entry_date: a.vencimento })
      if (!r.ok) return fail(r.error)
      return { lancado: true, empresa: emp, ...(unit ? { frente: BUSINESS_UNITS[unit].label } : {}), forma, ...shapeExpense(r.data, 'despesa', emp === 'owl' ? 'due_date' : 'entry_date'), parcelas_criadas: r.data.parcelas_criadas ?? null }
    },
  },
  {
    name: 'fin_criar_receita',
    description: 'Lança uma receita. OWL: informe a "frente" (brands, creators ou films). OWL Brands é sempre de um cliente (informe "cliente" pelo nome ou id). OWL Creators é só a comissão da OWL (a marca paga o creator direto); cliente opcional, a marca e o creator podem ir na descrição. OWL Films = cobertura de evento; cliente opcional. FDMC: receita com categoria (vendas, servicos, comissao, outro), pode ser recorrente. Confirme com o Gustavo antes de lançar.',
    inputSchema: {
      type: 'object',
      properties: {
        empresa: empresaProp,
        descricao: { type: 'string' },
        valor: { type: 'number' },
        vencimento: { type: 'string', description: 'AAAA-MM-DD' },
        cliente: { type: 'string', description: 'OWL: nome ou id do cliente (obrigatório na frente brands; opcional em creators e films).' },
        frente: frenteProp,
        categoria: { type: 'string', description: 'FDMC: vendas, servicos, comissao ou outro.' },
        recorrente: { type: 'boolean', description: 'FDMC: repete todo mês.' },
        meses: { type: 'number', description: 'FDMC recorrente: por quantos meses.' },
        ja_recebida: { type: 'boolean' },
        data_recebimento: { type: 'string', description: 'AAAA-MM-DD; padrão = vencimento.' },
        observacoes: { type: 'string' },
      },
      required: ['empresa', 'descricao', 'valor', 'vencimento'],
      additionalProperties: false,
    },
    async run(a) {
      const emp = empresa(a.empresa)
      if (typeof a.descricao !== 'string' || !a.descricao.trim()) return fail('Informe a "descricao".')
      if (!isDate(a.vencimento)) return fail('"vencimento" deve estar no formato AAAA-MM-DD.')
      if (a.data_recebimento !== undefined && !isDate(a.data_recebimento)) return fail('"data_recebimento" deve estar no formato AAAA-MM-DD.')
      const amount = valor(a.valor)
      const paidAt = a.ja_recebida ? paidAtISO((a.data_recebimento as string) ?? a.vencimento) : null

      if (emp === 'owl') {
        if (a.recorrente) return fail('Receita recorrente da OWL é um serviço do cliente: cadastre na página do cliente (Serviços). Aqui eu lanço uma cobrança avulsa.')
        const unit = frente(a.frente)
        const hasClient = typeof a.cliente === 'string' && !!a.cliente.trim()
        if (!hasClient && unit === 'brands') return fail('Receita da OWL Brands é de um cliente: informe "cliente".')
        const db = createServiceClient()
        let client: { id: string; name: string } | null = null
        if (hasClient) {
          const { data: clients } = await db.from('clients').select('id, name')
          const list = clients ?? []
          client = list.find(c => c.id === a.cliente) ?? matchByName(list, c => c.name, a.cliente as string) ?? null
          if (!client) return fail(`Não achei o cliente "${a.cliente}". Clientes: ${list.map(c => c.name).join(', ')}.${unit !== 'brands' ? ' Se não for cliente cadastrado, lance sem "cliente".' : ''}`)
        }
        const row: Record<string, unknown> = {
          client_id: client?.id ?? null, description: a.descricao.trim(), amount, due_date: weekendToMonday(a.vencimento as string),
          status: paidAt ? 'pago' : 'pendente', paid_at: paidAt,
        }
        if (unit !== 'brands') row.business_unit = unit
        const { data, error } = await db.from('charges').insert(row).select().single()
        if (error || !data) return fail(`Erro ao lançar: ${error?.message ?? 'desconhecido'}`)
        return { lancado: true, empresa: emp, frente: BUSINESS_UNITS[unit].label, cliente: client?.name ?? null, ...shapeExpense(data, 'receita', 'due_date') }
      }

      const body: Record<string, unknown> = {
        type: 'receita', description: a.descricao.trim(), amount, entry_date: a.vencimento,
        category: categoria(a.categoria, FDMC_REVENUE_CATS), notes: typeof a.observacoes === 'string' ? a.observacoes : null, paid_at: paidAt,
      }
      if (a.recorrente) {
        body.recurrent = true
        const m = Number(a.meses)
        body.recurrence_end_date = a.meses !== undefined && Number.isInteger(m) && m >= 1 ? addMonthsClamped(a.vencimento, m) : null
      }
      const r = await createFdmcEntry(body)
      if (!r.ok) return fail(r.error)
      return { lancado: true, empresa: emp, ...shapeExpense(r.data, 'receita', 'entry_date') }
    },
  },
  {
    name: 'fin_listar',
    description: 'Lista os lançamentos de um mês (despesas e/ou receitas) com id, valor (previsto), valor_real, vencimento, categoria e status (pendente, pago, atrasado, em_espera, anulado; em espera/anulado vêm com o motivo). Use para achar o id antes de marcar como pago, editar, mudar o status ou excluir.',
    inputSchema: {
      type: 'object',
      properties: {
        empresa: empresaProp,
        mes: { type: 'string', description: 'AAAA-MM (padrão: mês atual).' },
        tipo: { type: 'string', enum: ['despesa', 'receita'] },
        status: { type: 'string', enum: ['pendente', 'pago', 'atrasado', 'em_espera', 'anulado'] },
        busca: { type: 'string', description: 'Filtra pela descrição (ou cliente, na OWL).' },
        frente: { type: 'string', enum: UNIT_KEYS, description: 'OWL: filtra por frente (brands, creators, films).' },
      },
      required: ['empresa'],
      additionalProperties: false,
    },
    async run(a) {
      const emp = empresa(a.empresa)
      const mes = a.mes === undefined ? todayBR().slice(0, 7) : (isMonth(a.mes) ? a.mes : fail('"mes" deve estar no formato AAAA-MM.'))
      const { from, to } = monthRange(mes)
      const db = createServiceClient()
      let items: ReturnType<typeof shapeExpense>[] = []
      if (emp === 'owl') {
        const [exp, chg] = await Promise.all([
          a.tipo === 'receita' ? null : db.from('expenses').select('*').gte('due_date', from).lte('due_date', to).order('due_date'),
          a.tipo === 'despesa' ? null : db.from('charges').select('*, clients(name)').gte('due_date', from).lte('due_date', to).order('due_date'),
        ])
        items = [
          ...((exp?.data ?? []) as Row[]).map(r => ({ ...shapeExpense(r, 'despesa', 'due_date'), frente: unitOf(r as { business_unit?: string }) })),
          ...((chg?.data ?? []) as Row[]).map(r => ({ ...shapeExpense(r, 'receita', 'due_date'), cliente: (r.clients as { name?: string } | null)?.name ?? null, frente: unitOf(r as { business_unit?: string }) })),
        ]
        if (a.frente !== undefined) {
          const u = isUnit(a.frente) ? a.frente : fail('"frente" deve ser brands, creators ou films.')
          items = items.filter(i => (i as { frente?: string }).frente === u)
        }
      } else {
        let q = db.from('fdmc_entries').select('*').gte('entry_date', from).lte('entry_date', to).order('entry_date')
        if (a.tipo) q = q.eq('type', a.tipo as string)
        const { data } = await q
        items = ((data ?? []) as Row[]).map(r => shapeExpense(r, r.type as 'despesa' | 'receita', 'entry_date'))
      }
      if (a.status) items = items.filter(i => i.status === a.status)
      if (typeof a.busca === 'string' && a.busca.trim()) {
        const q = norm(a.busca)
        items = items.filter(i => norm(`${i.descricao} ${(i as { cliente?: string }).cliente ?? ''}`).includes(q))
      }
      const somaveis = items.filter(i => i.status !== 'em_espera' && i.status !== 'anulado')
      return { empresa: emp, mes, total: items.length, soma: brl(somaveis.reduce((s, i) => s + (i.valor_real ?? i.valor), 0)), observacao_soma: 'A soma usa o valor real quando preenchido e não inclui em espera nem anulados.', lancamentos: items }
    },
  },
  {
    name: 'fin_marcar_pago',
    description: 'Marca uma despesa como paga ou uma receita como recebida (use o id de fin_listar). Para desfazer, use desfazer=true.',
    inputSchema: {
      type: 'object',
      properties: {
        empresa: empresaProp,
        tipo: { type: 'string', enum: ['despesa', 'receita'] },
        id: { type: 'string' },
        data_pagamento: { type: 'string', description: 'AAAA-MM-DD; padrão = hoje.' },
        desfazer: { type: 'boolean', description: 'true para voltar a pendente.' },
      },
      required: ['empresa', 'tipo', 'id'],
      additionalProperties: false,
    },
    async run(a) {
      const emp = empresa(a.empresa)
      if (a.tipo !== 'despesa' && a.tipo !== 'receita') return fail('"tipo" deve ser despesa ou receita.')
      if (typeof a.id !== 'string' || !/^[0-9a-f-]{36}$/i.test(a.id)) return fail('"id" inválido. Use um id de fin_listar.')
      if (a.data_pagamento !== undefined && !isDate(a.data_pagamento)) return fail('"data_pagamento" deve estar no formato AAAA-MM-DD.')
      const paidAt = a.desfazer ? null : paidAtISO((a.data_pagamento as string) ?? todayBR())
      const db = createServiceClient()
      const table = emp === 'fdmc' ? 'fdmc_entries' : a.tipo === 'receita' ? 'charges' : 'expenses'
      const update: Record<string, unknown> = { paid_at: paidAt }
      if (table === 'charges') update.status = paidAt ? 'pago' : 'pendente'
      let q = db.from(table).update(update).eq('id', a.id)
      if (table === 'fdmc_entries') q = q.eq('type', a.tipo)
      const { data, error } = await q.select().maybeSingle()
      if (error) return fail(`Erro: ${error.message}`)
      if (!data) return fail('Lançamento não encontrado (confira empresa, tipo e id).')
      return { ok: true, ...shapeExpense(data as Row, a.tipo, table === 'fdmc_entries' ? 'entry_date' : 'due_date') }
    },
  },
  {
    name: 'fin_resumo_mes',
    description: 'Resumo do mês: receitas (recebidas e previstas), custo operacional, separação por frente na OWL (OWL Brands, OWL Creators, OWL Films; use "frente" para ver só uma como empresa à parte), pró-labore, reinvestimento, aplicação, total de despesas, sobra, o que falta pagar/receber e o que está atrasado.',
    inputSchema: {
      type: 'object',
      properties: { empresa: empresaProp, mes: { type: 'string', description: 'AAAA-MM (padrão: mês atual).' }, frente: { type: 'string', enum: UNIT_KEYS, description: 'OWL: resumo só desta frente.' } },
      required: ['empresa'],
      additionalProperties: false,
    },
    async run(a) {
      const emp = empresa(a.empresa)
      const mes = a.mes === undefined ? todayBR().slice(0, 7) : (isMonth(a.mes) ? a.mes : fail('"mes" deve estar no formato AAAA-MM.'))
      const { from, to } = monthRange(mes)
      const db = createServiceClient()
      let rev: { amount: number; paid: boolean; due: string; unit?: BusinessUnit }[] = []
      let exp: { amount: number; paid: boolean; due: string; cat: string; unit?: BusinessUnit }[] = []
      // Em espera e anulados ficam fora de todos os totais; o "em espera" volta à parte
      let held: { amount: number; hold: string; tipo: 'receita' | 'despesa'; unit?: BusinessUnit }[] = []
      const only = a.frente === undefined ? null : (isUnit(a.frente) ? a.frente : fail('"frente" deve ser brands, creators ou films.'))
      if (emp === 'owl') {
        const [e, c] = await Promise.all([
          db.from('expenses').select('*').gte('due_date', from).lte('due_date', to),
          db.from('charges').select('*, services(active)').gte('due_date', from).lte('due_date', to),
        ])
        held = [
          ...(e.data ?? []).filter(r => !counts(r)).map(r => ({ amount: effAmount(r), hold: r.hold_status as string, tipo: 'despesa' as const, unit: unitOf(r) })),
          ...(c.data ?? []).filter(r => !counts(r)).map(r => ({ amount: effAmount(r), hold: r.hold_status as string, tipo: 'receita' as const, unit: unitOf(r) })),
        ]
        exp = (e.data ?? []).filter(counts).map(r => ({ amount: effAmount(r), paid: !!r.paid_at, due: effectiveExpenseDue(r), cat: r.category, unit: unitOf(r) }))
        rev = ((c.data ?? []) as unknown as { amount: number; actual_amount?: number | null; hold_status?: string | null; paid_at: string | null; due_date: string; business_unit?: string; services: { active: boolean } | null }[])
          .filter(r => counts(r) && (r.paid_at || r.services?.active !== false))
          .map(r => ({ amount: effAmount(r), paid: !!r.paid_at, due: weekendToMonday(r.due_date), unit: unitOf(r) }))
      } else {
        const { data } = await db.from('fdmc_entries').select('*').gte('entry_date', from).lte('entry_date', to)
        for (const r of data ?? []) {
          if (!counts(r)) { held.push({ amount: effAmount(r), hold: r.hold_status, tipo: r.type }); continue }
          if (r.type === 'receita') rev.push({ amount: effAmount(r), paid: !!r.paid_at, due: r.entry_date })
          else exp.push({ amount: effAmount(r), paid: !!r.paid_at, due: r.entry_date, cat: r.category ?? 'outro' })
        }
      }
      const sum = <T extends { amount: number }>(l: T[]) => Math.round(l.reduce((s, x) => s + x.amount, 0) * 100) / 100
      // Visão por frente, sempre sobre a OWL inteira (antes de filtrar)
      const totalRecebido = sum(rev.filter(x => x.paid))
      const porFrente = emp === 'owl' ? Object.fromEntries(UNIT_KEYS.map(u => {
        const r = rev.filter(x => x.unit === u)
        const g = exp.filter(x => x.unit === u && !['prolabore', 'aplicacao', 'reinvestimento'].includes(x.cat))
        const recebido = sum(r.filter(x => x.paid))
        const gastos = sum(g.filter(x => x.paid))
        return [BUSINESS_UNITS[u].label, {
          recebido: brl(recebido), previsto: brl(sum(r)), a_receber: brl(sum(r.filter(x => !x.paid))),
          gastos_pagos: brl(gastos), resultado: brl(recebido - gastos),
          participacao_no_faturamento: totalRecebido > 0 ? `${((recebido / totalRecebido) * 100).toFixed(1)}%` : '0%',
        }]
      })) : null
      if (only) { rev = rev.filter(x => x.unit === only); exp = exp.filter(x => x.unit === only); held = held.filter(x => x.unit === only) }
      const espera = held.filter(x => x.hold === 'em_espera')
      const esperaTotal = sum(espera)
      const today = todayBR()
      const notAplic = exp.filter(x => x.cat !== 'aplicacao')
      const block = (onlyPaid: boolean) => {
        const pick = <T extends { paid: boolean }>(l: T[]) => (onlyPaid ? l.filter(x => x.paid) : l)
        const custo = sum(pick(notAplic.filter(x => x.cat !== 'reinvestimento')))
        const reinvest = sum(pick(notAplic.filter(x => x.cat === 'reinvestimento')))
        const receitas = sum(pick(rev))
        return { receitas: brl(receitas), custo_operacional: brl(custo), reinvestimento: brl(reinvest), total_despesas: brl(custo + reinvest), sobra: brl(receitas - custo - reinvest) }
      }
      return {
        empresa: emp,
        mes,
        ...(only ? { frente: BUSINESS_UNITS[only].label } : {}),
        ...(porFrente && !only ? { por_frente: porFrente } : {}),
        realizado: block(true),
        previsto: block(false),
        pro_labore: brl(sum(exp.filter(x => x.cat === 'prolabore'))),
        aplicado: brl(sum(exp.filter(x => x.cat === 'aplicacao'))),
        a_receber: brl(sum(rev.filter(x => !x.paid))),
        a_pagar: brl(sum(exp.filter(x => !x.paid))),
        receitas_atrasadas: rev.filter(x => !x.paid && x.due < today).length,
        despesas_atrasadas: exp.filter(x => !x.paid && x.due < today).length,
        em_espera: {
          total: brl(esperaTotal),
          quantidade: espera.length,
          receitas: brl(sum(espera.filter(x => x.tipo === 'receita'))),
          despesas: brl(sum(espera.filter(x => x.tipo === 'despesa'))),
          texto: `Em espera: ${brl(esperaTotal)} (${espera.length} lançamento${espera.length === 1 ? '' : 's'})`,
        },
        anulados: held.filter(x => x.hold === 'anulado').length,
        observacao_valores: 'Os totais usam o valor real quando preenchido. Em espera e anulados não entram em nenhum total (nem previsto, a pagar/receber ou atrasados).',
        observacao: 'Custo operacional inclui pró-labore (equipe, pró-labore, fixos e variáveis). Aplicação/aporte não é despesa.',
      }
    },
  },
  {
    name: 'fin_alterar_status',
    description: 'Coloca um lançamento em espera, anula ou reativa (volta a pendente). em_espera: não conta como atrasado nem entra em a pagar/receber ou no previsto (exige motivo; só para o que ainda não foi pago). anulado: sai de todos os totais, mas continua no histórico com o motivo (não apaga). pendente: reativa. Use o id de fin_listar e confirme com o Gustavo antes.',
    inputSchema: {
      type: 'object',
      properties: {
        empresa: empresaProp,
        tipo: { type: 'string', enum: ['despesa', 'receita'] },
        id: { type: 'string' },
        status: { type: 'string', enum: ['em_espera', 'anulado', 'pendente'] },
        motivo: { type: 'string', description: 'Obrigatório para em_espera e anulado.' },
      },
      required: ['empresa', 'tipo', 'id', 'status'],
      additionalProperties: false,
    },
    async run(a) {
      const emp = empresa(a.empresa)
      const tipo = tipoArg(a.tipo)
      const id = idArg(a.id)
      const table = tableOf(emp, tipo)
      const r = await setHold(table, id, a.status, a.motivo, table === 'fdmc_entries' ? tipo : undefined)
      if (!r.ok) return fail(r.error)
      return { ok: true, empresa: emp, ...shapeExpense(r.data as Row, tipo, table === 'fdmc_entries' ? 'entry_date' : 'due_date') }
    },
  },
  {
    name: 'fin_editar',
    description: 'Edita um lançamento (use o id de fin_listar): valor (previsto), valor_real (quando preenchido, os totais usam ele; null para limpar), vencimento (AAAA-MM-DD), categoria e observações. Só muda o que for enviado. Confirme com o Gustavo antes.',
    inputSchema: {
      type: 'object',
      properties: {
        empresa: empresaProp,
        tipo: { type: 'string', enum: ['despesa', 'receita'] },
        id: { type: 'string' },
        valor: { type: 'number', description: 'Valor previsto em reais.' },
        valor_real: { type: ['number', 'null'], description: 'Valor real em reais; null limpa.' },
        vencimento: { type: 'string', description: 'AAAA-MM-DD. Receita da OWL que cair no sábado/domingo vai para a segunda.' },
        categoria: { type: 'string', description: 'Veja fin_categorias. Receita da OWL não tem categoria.' },
        observacoes: { type: 'string' },
      },
      required: ['empresa', 'tipo', 'id'],
      additionalProperties: false,
    },
    async run(a) {
      const emp = empresa(a.empresa)
      const tipo = tipoArg(a.tipo)
      const id = idArg(a.id)
      const table = tableOf(emp, tipo)
      const dateKey = table === 'fdmc_entries' ? 'entry_date' : 'due_date'
      const update: Record<string, unknown> = {}
      if (a.valor !== undefined) update.amount = valor(a.valor)
      if (a.valor_real !== undefined) {
        const v = parseActual(a.valor_real)
        if (!v.ok) return fail(v.error)
        update.actual_amount = v.value
      }
      if (a.vencimento !== undefined) {
        if (!isDate(a.vencimento)) return fail('"vencimento" deve estar no formato AAAA-MM-DD.')
        update[dateKey] = table === 'charges' ? weekendToMonday(a.vencimento) : a.vencimento
      }
      if (a.categoria !== undefined) {
        if (table === 'charges') return fail('Receita da OWL não tem categoria.')
        update.category = categoria(a.categoria, tipo === 'receita' ? FDMC_REVENUE_CATS : EXPENSE_CATS)
      }
      if (a.observacoes !== undefined) {
        if (table === 'charges') return fail('Receita da OWL não tem observações; use a descrição na tela.')
        update.notes = String(a.observacoes).trim() || null
      }
      if (Object.keys(update).length === 0) return fail('Nada para editar: envie valor, valor_real, vencimento, categoria ou observacoes.')
      const db = createServiceClient()
      let q = db.from(table).update(update).eq('id', id)
      if (table === 'fdmc_entries') q = q.eq('type', tipo)
      const { data, error } = await q.select().maybeSingle()
      if (error) return fail(/hold_|actual_amount/.test(error.message) ? HOLD_MIGRATION_ERROR : `Erro: ${error.message}`)
      if (!data) return fail('Lançamento não encontrado (confira empresa, tipo e id).')
      return { ok: true, empresa: emp, ...shapeExpense(data as Row, tipo, dateKey) }
    },
  },
  {
    name: 'fin_excluir',
    description: 'Apaga de vez um lançamento (use o id de fin_listar). aplicar_em: "este" apaga só ele; "este_e_proximos" apaga ele e os próximos ainda não pagos da mesma recorrência/serviço e encerra a recorrência a partir dali. Para manter o histórico, prefira fin_alterar_status com "anulado". Sempre confirme com o Gustavo antes.',
    inputSchema: {
      type: 'object',
      properties: {
        empresa: empresaProp,
        tipo: { type: 'string', enum: ['despesa', 'receita'] },
        id: { type: 'string' },
        aplicar_em: { type: 'string', enum: ['este', 'este_e_proximos'] },
      },
      required: ['empresa', 'tipo', 'id', 'aplicar_em'],
      additionalProperties: false,
    },
    async run(a) {
      const emp = empresa(a.empresa)
      const tipo = tipoArg(a.tipo)
      const id = idArg(a.id)
      if (a.aplicar_em !== 'este' && a.aplicar_em !== 'este_e_proximos') return fail('"aplicar_em" deve ser este ou este_e_proximos.')
      const table = tableOf(emp, tipo)
      const dateKey = table === 'fdmc_entries' ? 'entry_date' : 'due_date'
      const db = createServiceClient()
      let find = db.from(table).select('*').eq('id', id)
      if (table === 'fdmc_entries') find = find.eq('type', tipo)
      const { data: cur, error: findErr } = await find.maybeSingle()
      if (findErr) return fail(`Erro: ${findErr.message}`)
      if (!cur) return fail('Lançamento não encontrado (confira empresa, tipo e id).')
      const date = String(cur[dateKey])
      let proximos = 0
      if (a.aplicar_em === 'este_e_proximos') {
        if (table === 'charges') {
          if (cur.service_id) {
            const d = new Date(date + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - 1)
            await db.from('services').update({ contract_end: d.toISOString().slice(0, 10) }).eq('id', cur.service_id)
            const { count } = await db.from('charges').delete({ count: 'exact' }).eq('service_id', cur.service_id).is('paid_at', null).gt('due_date', date).neq('id', id)
            proximos = count ?? 0
          }
        } else if (cur.recurrence_group) {
          await db.from(table).update({ recurrence_end_date: date }).eq('recurrence_group', cur.recurrence_group)
          const { count } = await db.from(table).delete({ count: 'exact' }).eq('recurrence_group', cur.recurrence_group).is('paid_at', null).gt(dateKey, date).neq('id', id)
          proximos = count ?? 0
        }
      }
      const { error } = await db.from(table).delete().eq('id', id)
      if (error) return fail(`Erro: ${error.message}`)
      return {
        ok: true, empresa: emp, apagado: shapeExpense(cur as Row, tipo, dateKey), proximos_apagados: proximos,
        ...(a.aplicar_em === 'este_e_proximos' && !cur.service_id && !cur.recurrence_group ? { aviso: 'Não era recorrente: apaguei só este.' } : {}),
      }
    },
  },
]
