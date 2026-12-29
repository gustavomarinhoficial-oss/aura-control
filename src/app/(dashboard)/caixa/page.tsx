'use client'

import { useEffect, useState, useCallback } from 'react'
import Link from 'next/link'
import { Plus, X, Trash2, Wallet, TrendingUp, TrendingDown, Target, Pencil, Check, List, PiggyBank, ShieldCheck, Layers, BarChart3, ChevronRight, CalendarDays, Flag, ArrowUp, ArrowDown, ArrowRight, Info } from 'lucide-react'
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, PieChart, Pie, Cell } from 'recharts'
import { btnPrimary } from '@/components/ui/kit'
import { formatBRL, formatDate, valuesHidden } from '@/lib/utils/format'
import { MoneyInput } from '@/components/ui/MoneyInput'
import { HubSelect } from '@/components/ui/HubSelect'

interface CashMovement {
  id: string
  date: string
  type: string
  amount: number
  note: string | null
  created_at: string
}
interface Charge { id: string; amount: number; due_date: string; paid_at: string | null }
interface Expense { id: string; amount: number; due_date: string; paid_at: string | null }

const TYPE_META: Record<string, { label: string; defaultDirection: 'entrada' | 'saida' }> = {
  aporte:              { label: 'Aporte',               defaultDirection: 'entrada' },
  retirada:            { label: 'Retirada',             defaultDirection: 'saida' },
  distribuicao_socio:  { label: 'Distribuição — sócio',  defaultDirection: 'saida' },
  reinvestimento:      { label: 'Distribuição — reinvestimento', defaultDirection: 'entrada' },
  ajuste:              { label: 'Ajuste',               defaultDirection: 'entrada' },
}

function addMonths(dateStr: string, n: number): string {
  const d = new Date(dateStr + 'T12:00:00Z')
  d.setUTCMonth(d.getUTCMonth() + n)
  return d.toISOString().split('T')[0]
}

const EMPTY_FORM = { type: 'aporte', direction: 'entrada' as 'entrada' | 'saida', amount: '', date: new Date().toISOString().split('T')[0], note: '' }

export default function CaixaPage() {
  const [activeTab, setActiveTab] = useState<'caixa' | 'antecipada'>('caixa')

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-caption text-muted-foreground flex items-center gap-1"><Link href="/financeiro" className="hover:text-ink">Financeiro</Link><ChevronRight size={12} /><span className="text-fg-2">Reserva financeira</span></p>
          <h1 className="text-display md:text-display leading-[1.1] font-extrabold tracking-[-0.025em] text-ink mt-1">{activeTab === 'antecipada' ? 'Receita antecipada' : 'Reserva financeira da empresa'}</h1>
          <p className="text-caption md:text-body text-muted-foreground mt-1">
            {activeTab === 'antecipada' ? 'Receita adiantada por clientes, separada do caixa da empresa.' : 'Controle, evolução e projeções da reserva da OWL. Um aporte lançado aqui entra sozinho no Financeiro.'}
          </p>
        </div>
        <div className="flex items-center bg-surface rounded-full p-1 gap-1 shadow-card self-start sm:self-auto">
          <button onClick={() => setActiveTab('caixa')}
            className={`flex items-center gap-2 text-caption font-semibold px-3 py-2 rounded-full transition-colors ${activeTab === 'caixa' ? 'bg-surface-3 text-ink' : 'text-muted-foreground hover:text-ink'}`}>
            <List size={13} /> Reserva
          </button>
          <button onClick={() => setActiveTab('antecipada')}
            className={`flex items-center gap-2 text-caption font-semibold px-3 py-2 rounded-full transition-colors ${activeTab === 'antecipada' ? 'bg-surface-3 text-ink' : 'text-muted-foreground hover:text-ink'}`}>
            <PiggyBank size={13} /> Receita antecipada
          </button>
        </div>
      </div>

      {activeTab === 'caixa' ? <CaixaTab /> : <AntecipadaTab />}
    </div>
  )
}

function Chip({ v }: { v: number | null }) {
  if (v === null || !Number.isFinite(v)) return null
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-[1px] text-caption font-semibold ${v >= 0 ? 'bg-success/12 text-success' : 'bg-danger/12 text-danger'}`}>
      {v >= 0 ? <ArrowUp size={10} /> : <ArrowDown size={10} />}{v >= 0 ? '+' : ''}{v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%
    </span>
  )
}

// ── Caixa da empresa (reserva geral) ──────────────────────────────────────────
function CaixaTab() {
  const [movements, setMovements] = useState<CashMovement[]>([])
  const [charges, setCharges] = useState<Charge[]>([])
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [reserveTarget, setReserveTarget] = useState(0)
  const [loading, setLoading] = useState(true)
  const [showNew, setShowNew] = useState(false)
  const [form, setForm] = useState({ ...EMPTY_FORM })
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [editingTarget, setEditingTarget] = useState(false)
  const [targetInput, setTargetInput] = useState('')

  const load = useCallback(async () => {
    const [m, c, e, s] = await Promise.all([
      fetch('/api/cash-movements').then(r => r.json()).catch(() => []),
      fetch('/api/charges').then(r => r.json()).catch(() => []),
      fetch('/api/expenses').then(r => r.json()).catch(() => []),
      fetch('/api/cash-settings').then(r => r.json()).catch(() => ({ reserve_target: 0 })),
    ])
    setMovements(Array.isArray(m) ? m : [])
    setCharges(Array.isArray(c) ? c : [])
    setExpenses(Array.isArray(e) ? e : [])
    setReserveTarget(Number(s?.reserve_target ?? 0))
    setLoading(false)
  }, [])

  useEffect(() => { load() }, [load])

  const balance = movements.reduce((sum, m) => sum + Number(m.amount), 0)
  // Investido = o que foi aportado; rendimento = os ajustes; o resto (retiradas, distribuições) reduz o saldo
  const sumOf = (types: string[]) => movements.filter(m => types.includes(m.type)).reduce((s, m) => s + Number(m.amount), 0)
  const totalInvestido = sumOf(['aporte', 'reinvestimento'])
  const totalRendimento = sumOf(['ajuste'])
  const totalSaidas = sumOf(['retirada', 'distribuicao_socio'])
  const rendimentoPct = totalInvestido > 0 ? (totalRendimento / totalInvestido) * 100 : 0

  async function addMovement() {
    setFormError('')
    const amountNum = parseFloat(form.amount.replace(',', '.'))
    if (!amountNum || amountNum <= 0) { setFormError('Informe um valor maior que zero'); return }
    setSaving(true)
    const signed = form.direction === 'saida' ? -Math.abs(amountNum) : Math.abs(amountNum)
    const res = await fetch('/api/cash-movements', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: form.type, amount: signed, date: form.date, note: form.note || null }),
    })
    if (res.ok) {
      const created = await res.json()
      setMovements(ms => [created, ...ms])
      setForm({ ...EMPTY_FORM })
      setShowNew(false)
    } else {
      const err = await res.json().catch(() => ({}))
      setFormError(err.error ?? 'Erro ao salvar')
    }
    setSaving(false)
  }

  async function deleteMovement(id: string) {
    if (!confirm('Apagar esse movimento? Isso muda o saldo do caixa.')) return
    await fetch(`/api/cash-movements/${id}`, { method: 'DELETE' })
    setMovements(ms => ms.filter(m => m.id !== id))
  }

  async function saveTarget() {
    const val = parseFloat(targetInput.replace(',', '.'))
    if (isNaN(val) || val < 0) return
    const res = await fetch('/api/cash-settings', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reserve_target: val }),
    })
    if (res.ok) { setReserveTarget(val); setEditingTarget(false) }
  }

  // Projeção: saldo atual + cobranças a receber - despesas a pagar dentro da janela.
  // Cobranças/despesas geradas no sistema cobrem só ~3 meses à frente; pro fim do
  // ano, extrapola a média mensal desse período pros meses restantes.
  const today = new Date().toISOString().split('T')[0]
  function netFlowUntil(limitDate: string) {
    const inCharges = charges.filter(c => !c.paid_at && c.due_date > today && c.due_date <= limitDate).reduce((s, c) => s + Number(c.amount), 0)
    const outExpenses = expenses.filter(e => !e.paid_at && e.due_date > today && e.due_date <= limitDate).reduce((s, e) => s + Number(e.amount), 0)
    return inCharges - outExpenses
  }

  const in3Months = addMonths(today, 3)
  const proj3Months = balance + netFlowUntil(in3Months)

  const yearEnd = `${new Date().getFullYear()}-12-31`
  const monthsToYearEnd = Math.max(0, (new Date(yearEnd).getFullYear() - new Date(today).getFullYear()) * 12 + (11 - new Date(today).getMonth()))
  const netNext3 = netFlowUntil(in3Months)
  const avgMonthlyNet = netNext3 / 3
  const projYearEnd = monthsToYearEnd <= 3
    ? balance + netFlowUntil(yearEnd)
    : balance + netNext3 + avgMonthlyNet * (monthsToYearEnd - 3)

  const reservePct = reserveTarget > 0 ? Math.min((balance / reserveTarget) * 100, 100) : 0
  const reserveMet = reserveTarget > 0 && balance >= reserveTarget

  // Evolução: saldo no fim de cada mês (soma acumulada dos movimentos)
  const [range, setRange] = useState<'6' | '12' | 'all'>('6')
  const [showAll, setShowAll] = useState(false)
  const sorted = [...movements].sort((a, b) => a.date.localeCompare(b.date))
  const monthKeys: string[] = []
  if (sorted.length) {
    const [fy, fm] = sorted[0].date.slice(0, 7).split('-').map(Number)
    const now = new Date()
    for (let d = new Date(fy, fm - 1, 1); d <= now; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) monthKeys.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`)
  }
  const evolution = monthKeys.map(key => {
    const [y, m] = key.split('-').map(Number)
    return { key, label: `${new Date(y, m - 1).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')}/${String(y).slice(2)}`, saldo: sorted.filter(x => x.date.slice(0, 7) <= key).reduce((s2, x) => s2 + Number(x.amount), 0) }
  })
  const series = range === 'all' ? evolution : evolution.slice(-Number(range))
  const prevMonthBalance = evolution.length >= 2 ? evolution[evolution.length - 2].saldo : null
  const monthDelta = prevMonthBalance !== null && prevMonthBalance > 0 ? ((balance - prevMonthBalance) / prevMonthBalance) * 100 : null
  const monthDiff = prevMonthBalance !== null ? balance - prevMonthBalance : null
  const pctOf = (v: number) => (balance > 0 ? ((v - balance) / balance) * 100 : null)

  // Composição: de onde veio o dinheiro que está na reserva
  const composition = [
    { key: 'aporte', label: 'Aportes', value: sumOf(['aporte']), color: 'var(--ink)' },
    { key: 'reinvestimento', label: 'Distribuição para reinvestir', value: sumOf(['reinvestimento']), color: '#a78bfa' },
    { key: 'ajuste', label: 'Rendimentos', value: Math.max(0, totalRendimento), color: '#22c55e' },
  ].filter(c => c.value > 0)
  const compTotal = composition.reduce((s2, c) => s2 + c.value, 0)
  const recent = showAll ? movements : movements.slice(0, 5)
  const fmtDay = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }).replace('.', '')
  const card = 'bg-surface rounded-[18px] shadow-card p-4 min-w-0'
  const iconBox = 'w-10 h-10 rounded-[12px] bg-surface-2 flex items-center justify-center shrink-0 text-fg-2'

  return (
    <div className="space-y-3 md:space-y-4 pb-20 sm:pb-0">
      <div className="hidden sm:flex justify-end -mt-1">
        <button onClick={() => { setShowNew(true); setForm({ ...EMPTY_FORM }); setFormError('') }} className={btnPrimary}>
          <Plus size={14} /> Novo movimento
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center h-40">
          <div className="w-5 h-5 border-2 border-ink border-t-transparent rounded-full animate-spin" />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-3">
            {/* Saldo */}
            <div className={`${card} col-span-2 lg:col-span-1 ring-1 ring-success/25 relative overflow-hidden`}>
              <div className="flex items-start gap-3 relative z-10">
                <div className={`${iconBox} !bg-success/12 !text-success`}><ShieldCheck size={18} /></div>
                <div className="min-w-0">
                  <p className="text-caption font-medium text-fg-2">Saldo atual da reserva</p>
                  <p data-private="" className="text-display md:text-display font-extrabold tracking-tight leading-tight mt-1">{formatBRL(balance)}</p>
                  <div className="mt-2 flex items-center gap-2 flex-wrap text-caption text-muted-foreground">
                    {monthDiff !== null && monthDiff !== 0 && <span data-private="" className={monthDiff >= 0 ? 'text-success font-semibold' : 'text-danger font-semibold'}>{monthDiff >= 0 ? '+' : ''}{formatBRL(monthDiff)}</span>}
                    <Chip v={monthDelta} />{prevMonthBalance !== null && <span>vs. mês anterior</span>}
                  </div>
                </div>
              </div>
              {evolution.length > 1 && (
                <div className="absolute right-0 bottom-0 w-[45%] h-16 opacity-80 lg:hidden">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={evolution.slice(-6)} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
                      <defs><linearGradient id="gResSpark" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#22c55e" stopOpacity={0.3} /><stop offset="100%" stopColor="#22c55e" stopOpacity={0} /></linearGradient></defs>
                      <Area type="monotone" dataKey="saldo" stroke="#22c55e" strokeWidth={2} fill="url(#gResSpark)" dot={false} isAnimationActive={false} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
            {/* Meta */}
            <div className={card}>
              <div className="flex items-start gap-3">
                <div className={`${iconBox} hidden sm:flex`}><Target size={18} /></div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-caption font-medium text-fg-2 truncate">Meta mínima</p>
                    {!editingTarget && <button onClick={() => { setEditingTarget(true); setTargetInput(String(reserveTarget)) }} aria-label="Editar meta" className="text-fg-3 hover:text-ink"><Pencil size={12} /></button>}
                  </div>
                  {editingTarget ? (
                    <div className="flex gap-2 mt-1">
                      <MoneyInput autoFocus value={targetInput} onValueChange={v => setTargetInput(v)} onKeyDown={e => e.key === 'Enter' && saveTarget()}
                        className="flex-1 min-w-0 bg-surface-2 rounded-[10px] px-3 py-2 text-body focus:outline-none" />
                      <button onClick={saveTarget} className="bg-ink text-on-ink rounded-[10px] px-3"><Check size={13} /></button>
                    </div>
                  ) : <p data-private="" className="text-title md:text-title font-extrabold tracking-tight leading-tight mt-1 truncate">{formatBRL(reserveTarget)}</p>}
                </div>
              </div>
            </div>
            {/* Investido */}
            <div className={card}>
              <div className="flex items-start gap-3">
                <div className={`${iconBox} hidden sm:flex`}><Layers size={18} /></div>
                <div className="min-w-0">
                  <p className="text-caption font-medium text-fg-2 truncate" title="Soma dos aportes que saíram do caixa para render">Total investido</p>
                  <p data-private="" className="text-title md:text-title font-extrabold tracking-tight leading-tight mt-1 truncate">{formatBRL(totalInvestido)}</p>
                  {totalSaidas !== 0 && <p data-private="" className="text-caption text-muted-foreground mt-1 truncate">saídas {formatBRL(totalSaidas)}</p>}
                </div>
              </div>
            </div>
            {/* Rendido */}
            <div className={`${card} col-span-2 lg:col-span-1`}>
              <div className="flex items-center gap-3">
                <div className={iconBox}><BarChart3 size={18} /></div>
                <div className="min-w-0 flex-1">
                  <p className="text-caption font-medium text-fg-2">Total rendido</p>
                  <p data-private="" className="text-title font-extrabold tracking-tight leading-tight mt-1 text-success">{formatBRL(totalRendimento)}</p>
                </div>
                {totalInvestido > 0 && <Chip v={rendimentoPct} />}
              </div>
            </div>
          </div>

          {/* Progresso da meta */}
          <div className={`${card} flex flex-col md:flex-row md:items-center gap-3 md:gap-6`}>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between mb-3">
                <p className="text-body font-bold">Progresso da meta</p>
                <span className={`text-body font-bold ${reserveMet ? 'text-success' : 'text-ink'}`}>{reserveTarget > 0 ? `${Math.round(reservePct)}%` : '—'}</span>
              </div>
              <div className="h-3 rounded-full bg-surface-3 overflow-hidden">
                <div className="h-full rounded-full bg-success transition-all" style={{ width: `${reservePct}%` }} />
              </div>
              <p data-private="" className="text-caption text-muted-foreground mt-2">{reserveTarget > 0 ? `${formatBRL(balance)} de ${formatBRL(reserveTarget)}` : 'Defina a meta mínima no cartão acima.'}</p>
            </div>
            {reserveTarget > 0 && (
              <div className="md:border-l md:border-line md:pl-6 shrink-0">
                <p className="text-caption text-muted-foreground">{reserveMet ? 'Meta atingida' : 'Faltam'}</p>
                <p data-private="" className={`text-title font-extrabold tracking-tight ${reserveMet ? 'text-success' : ''}`}>{reserveMet ? `+${formatBRL(balance - reserveTarget)}` : formatBRL(reserveTarget - balance)}</p>
                <p className="text-caption text-muted-foreground">{reserveMet ? 'acima da meta mínima' : 'para atingir a meta mínima'}</p>
              </div>
            )}
          </div>

          <div className="grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-3 md:gap-4">
            {/* Projeções */}
            <div className={card}>
              <p className="text-body font-bold flex items-center gap-2 mb-3">Projeções da reserva <span title="Saldo atual + cobranças a receber − despesas a pagar já cadastradas. Para o fim do ano, os meses além dos cadastrados usam a média recente." className="text-fg-3"><Info size={13} /></span></p>
              <div className="grid grid-cols-2 gap-3">
                {([['Próximos 3 meses', proj3Months, CalendarDays], ['Até o fim do ano', projYearEnd, Flag]] as const).map(([lbl, val, Icon]) => (
                  <div key={lbl} className="rounded-[14px] bg-surface-2 p-3 min-w-0">
                    <p className="text-caption text-fg-2 flex items-center gap-2"><Icon size={13} className="shrink-0" /> <span className="truncate">{lbl}</span></p>
                    <p data-private="" className="text-body md:text-title font-extrabold tracking-tight mt-1 truncate">{formatBRL(val)}</p>
                    <div className="mt-1"><Chip v={pctOf(val)} /></div>
                  </div>
                ))}
              </div>
            </div>
            {/* Evolução */}
            <div className={card}>
              <div className="flex items-center justify-between gap-2 mb-2">
                <p className="text-body font-bold">Evolução da reserva</p>
                <div className="flex items-center bg-surface-2 rounded-full p-1">
                  {([['6', '6 meses'], ['12', '1 ano'], ['all', 'Tudo']] as const).map(([v, l]) => (
                    <button key={v} onClick={() => setRange(v)} className={`px-3 py-1 rounded-full text-caption font-semibold ${range === v ? 'bg-surface-3 text-ink' : 'text-muted-foreground'}`}>{l}</button>
                  ))}
                </div>
              </div>
              {series.length < 2 ? (
                <p className="text-caption text-muted-foreground py-10 text-center">O gráfico aparece com pelo menos dois meses de movimentos.</p>
              ) : (
                <div data-private="">
                  <ResponsiveContainer width="100%" height={170}>
                    <AreaChart data={series} margin={{ top: 8, right: 10, bottom: 0, left: 0 }}>
                      <defs><linearGradient id="gRes" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#22c55e" stopOpacity={0.3} /><stop offset="100%" stopColor="#22c55e" stopOpacity={0} /></linearGradient></defs>
                      <CartesianGrid vertical={false} stroke="var(--line)" />
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#888' }} axisLine={false} tickLine={false} />
                      <YAxis width={50} tick={{ fontSize: 10, fill: '#888' }} axisLine={false} tickLine={false} tickFormatter={v => (valuesHidden() ? '••' : `${Math.round(Number(v) / 1000)}K`)} />
                      <Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 10, fontSize: 12 }} formatter={(v: unknown) => [formatBRL(Number(v)), 'Saldo']} />
                      <Area type="monotone" dataKey="saldo" stroke="#22c55e" strokeWidth={2.2} fill="url(#gRes)" dot={{ fill: '#22c55e', r: 3 }} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          <div className="grid lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] gap-3 md:gap-4">
            {/* Movimentações */}
            <div className={card}>
              <div className="flex items-center justify-between mb-1">
                <p className="text-body font-bold">Movimentações {showAll ? '' : 'recentes'}</p>
                {movements.length > 5 && <button onClick={() => setShowAll(v => !v)} className="text-caption text-muted-foreground hover:text-ink inline-flex items-center gap-1">{showAll ? 'Mostrar menos' : 'Ver todas'} <ArrowRight size={12} /></button>}
              </div>
              {movements.length === 0 ? (
                <p className="text-caption text-muted-foreground py-8 text-center">Nenhum movimento lançado ainda.</p>
              ) : (
                <div className="divide-y divide-line">
                  {recent.map(m => {
                    const positive = Number(m.amount) >= 0
                    return (
                      <div key={m.id} className="group flex items-center gap-3 py-3">
                        <span className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${m.type === 'ajuste' ? 'bg-ink/8 text-ink' : positive ? 'bg-success/12 text-success' : 'bg-danger/12 text-danger'}`}>
                          {m.type === 'ajuste' ? <TrendingUp size={14} /> : positive ? <ArrowDown size={14} /> : <ArrowUp size={14} />}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-caption font-semibold truncate">{TYPE_META[m.type]?.label ?? m.type}{m.note ? <span className="font-normal text-muted-foreground"> · {m.note}</span> : null}</p>
                          <p className="text-caption text-muted-foreground">{fmtDay(m.date)}</p>
                        </div>
                        <span data-private="" className={`text-caption font-bold shrink-0 ${positive ? 'text-success' : 'text-danger'}`}>{positive ? '+ ' : '- '}{formatBRL(Math.abs(Number(m.amount)))}</span>
                        <button onClick={() => deleteMovement(m.id)} aria-label="Apagar movimento" className="text-fg-3 hover:text-danger sm:opacity-0 group-hover:opacity-100 transition-opacity"><Trash2 size={13} /></button>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
            {/* Composição */}
            <div className={card}>
              <p className="text-body font-bold mb-3">Composição da reserva</p>
              {composition.length === 0 ? (
                <p className="text-caption text-muted-foreground py-8 text-center">Sem aportes ainda.</p>
              ) : (
                <div className="flex flex-col sm:flex-row items-center gap-4">
                  <div className="relative w-[150px] h-[150px] shrink-0">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={composition} dataKey="value" nameKey="label" innerRadius={50} outerRadius={72} paddingAngle={2} stroke="none" isAnimationActive={false}>
                          {composition.map(c => <Cell key={c.key} fill={c.color} />)}
                        </Pie>
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                      <p data-private="" className="text-body font-extrabold tracking-tight">{formatBRL(compTotal)}</p>
                      <p className="text-caption text-muted-foreground">entrou</p>
                    </div>
                  </div>
                  <div className="flex-1 w-full min-w-0 divide-y divide-line">
                    {composition.map(c => (
                      <div key={c.key} className="flex items-center gap-3 py-2 text-caption">
                        <span className="w-2.5 h-2.5 rounded-[3px] shrink-0" style={{ background: c.color }} />
                        <span className="flex-1 min-w-0 truncate">{c.label}</span>
                        <span className="text-muted-foreground w-12 text-right">{((c.value / compTotal) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%</span>
                        <span data-private="" className="font-semibold text-right">{formatBRL(c.value)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* Celular: botão fixo embaixo */}
      <button onClick={() => { setShowNew(true); setForm({ ...EMPTY_FORM }); setFormError('') }}
        className="sm:hidden fixed left-4 right-4 bottom-[calc(76px+env(safe-area-inset-bottom))] z-30 h-12 rounded-full bg-ink text-on-ink text-body font-semibold flex items-center justify-center gap-2 shadow-float">
        <Plus size={16} /> Novo movimento
      </button>

      {showNew && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4 backdrop-blur-sm" onClick={e => { if (e.target === e.currentTarget) setShowNew(false) }}>
          <div className="bg-surface rounded-2xl w-full max-w-sm p-6 space-y-4 shadow-float">
            <div className="flex items-center justify-between">
              <h2 className="text-body font-semibold">Novo movimento da reserva</h2>
              <button onClick={() => setShowNew(false)} className="text-muted-foreground hover:text-foreground"><X size={16} /></button>
            </div>

            <div>
              <label className="block text-caption text-muted-foreground mb-2">Tipo</label>
              <HubSelect
                value={form.type}
                onChange={e => { const type = e.target.value; setForm(f => ({ ...f, type, direction: TYPE_META[type].defaultDirection })) }}
                className="w-full bg-canvas border border-line rounded-lg px-3 py-3 text-body focus:outline-none focus:border-ink"
              >
                {Object.entries(TYPE_META).map(([key, meta]) => <option key={key} value={key}>{meta.label}</option>)}
              </HubSelect>
            </div>

            <div>
              <label className="block text-caption text-muted-foreground mb-2">Direção</label>
              <div className="flex gap-2">
                <button type="button" onClick={() => setForm(f => ({ ...f, direction: 'entrada' }))}
                  className={`flex-1 flex items-center justify-center gap-2 text-body py-2 rounded-lg border transition-colors ${form.direction === 'entrada' ? 'bg-success/15 border-success/40 text-success' : 'border-line text-muted-foreground'}`}>
                  <TrendingUp size={13} /> Entrada
                </button>
                <button type="button" onClick={() => setForm(f => ({ ...f, direction: 'saida' }))}
                  className={`flex-1 flex items-center justify-center gap-2 text-body py-2 rounded-lg border transition-colors ${form.direction === 'saida' ? 'bg-danger/15 border-danger/40 text-danger' : 'border-line text-muted-foreground'}`}>
                  <TrendingDown size={13} /> Saída
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-caption text-muted-foreground mb-2">Valor (R$)</label>
                <MoneyInput autoFocus placeholder="0,00" value={form.amount} onValueChange={v => setForm(f => ({ ...f, amount: v }))}
                  className="w-full bg-canvas border border-line rounded-lg px-3 py-3 text-body focus:outline-none focus:border-ink placeholder:text-muted-foreground" />
              </div>
              <div>
                <label className="block text-caption text-muted-foreground mb-2">Data</label>
                <input type="date" value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value }))}
                  className="w-full bg-canvas border border-line rounded-lg px-3 py-3 text-body focus:outline-none focus:border-ink" />
              </div>
            </div>

            <div>
              <label className="block text-caption text-muted-foreground mb-2">Nota (opcional)</label>
              <textarea rows={2} value={form.note} onChange={e => setForm(f => ({ ...f, note: e.target.value }))}
                placeholder="Contexto do movimento..."
                className="w-full bg-canvas border border-line rounded-lg px-3 py-2 text-body focus:outline-none focus:border-ink resize-none placeholder:text-muted-foreground" />
            </div>

            {formError && <p className="text-caption text-danger">{formError}</p>}

            <div className="flex gap-3">
              <button onClick={() => setShowNew(false)} className="flex-1 border border-line text-body py-3 rounded-lg hover:bg-surface-2 transition-colors">Cancelar</button>
              <button onClick={addMovement} disabled={saving} className="flex-1 bg-ink hover:bg-ink-hover text-on-ink text-body py-3 rounded-lg transition-colors disabled:opacity-50">
                {saving ? 'Salvando...' : 'Salvar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// ── Receita antecipada (reserva separada) ─────────────────────────────────────
interface AdvanceMovement {
  id: string
  date: string
  type: 'deposito' | 'rendimento' | 'retirada'
  amount: number
  note: string | null
  created_at: string
}

const ADVANCE_TYPE_META: Record<AdvanceMovement['type'], { label: string; defaultDirection: 'entrada' | 'saida' }> = {
  deposito:   { label: 'Depósito (cliente pagou antecipado)', defaultDirection: 'entrada' },
  rendimento: { label: 'Rendimento',                          defaultDirection: 'entrada' },
  retirada:   { label: 'Retirada',                            defaultDirection: 'saida' },
}

const EMPTY_ADVANCE_FORM = { type: 'deposito' as AdvanceMovement['type'], direction: 'entrada' as 'entrada' | 'saida', amount: '', date: new Date().toISOString().split('T')[0], note: '' }

function AntecipadaTab() {
  const [movements, setMovements] = useState<AdvanceMovement[]>([])
  const [loading, setLoading] = useState(true)
  const [showNew, setShowNew] = useState(false)
  const [form, setForm] = useState({ ...EMPTY_ADVANCE_FORM })
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    const res = await fetch('/api/advance-revenue').then(r => r.json()).catch(() => [])
    setMovements(Array.isArray(res) ? res : [])
    setLoading(false)
  }, [])

  useEffect(() => { load() }, [load])

  const balance = movements.reduce((sum, m) => sum + Number(m.amount), 0)
  const totalDeposito = movements.filter(m => m.type === 'deposito').reduce((s, m) => s + Number(m.amount), 0)
  const totalRendimento = movements.filter(m => m.type === 'rendimento').reduce((s, m) => s + Number(m.amount), 0)

  async function addMovement() {
    setFormError('')
    const amountNum = parseFloat(form.amount.replace(',', '.'))
    if (!amountNum || amountNum <= 0) { setFormError('Informe um valor maior que zero'); return }
    setSaving(true)
    const signed = form.direction === 'saida' ? -Math.abs(amountNum) : Math.abs(amountNum)
    const res = await fetch('/api/advance-revenue', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: form.type, amount: signed, date: form.date, note: form.note || null }),
    })
    if (res.ok) {
      const created = await res.json()
      setMovements(ms => [created, ...ms])
      setForm({ ...EMPTY_ADVANCE_FORM })
      setShowNew(false)
    } else {
      const err = await res.json().catch(() => ({}))
      setFormError(err.error ?? 'Erro ao salvar')
    }
    setSaving(false)
  }

  async function deleteMovement(id: string) {
    if (!confirm('Apagar esse movimento?')) return
    await fetch(`/api/advance-revenue/${id}`, { method: 'DELETE' })
    setMovements(ms => ms.filter(m => m.id !== id))
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <button
          onClick={() => { setShowNew(true); setForm({ ...EMPTY_ADVANCE_FORM }); setFormError('') }}
          className="flex items-center gap-2 bg-ink hover:bg-ink-hover text-on-ink text-body font-medium px-4 py-2 rounded-lg transition-colors"
        >
          <Plus size={14} /> Novo movimento
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center h-40">
          <div className="w-5 h-5 border-2 border-ink border-t-transparent rounded-full animate-spin" />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-surface border-ink/30 rounded-2xl p-5 shadow-card">
              <div className="flex items-center gap-2 mb-2">
                <PiggyBank size={14} className="text-ink" />
                <span className="text-caption text-muted-foreground font-medium">Saldo guardado</span>
              </div>
              <p className="text-display font-bold">{formatBRL(balance)}</p>
            </div>
            <div className="bg-surface rounded-2xl p-5 shadow-card">
              <div className="flex items-center gap-2 mb-2">
                <Wallet size={14} className="text-info" />
                <span className="text-caption text-muted-foreground font-medium">Total depositado</span>
              </div>
              <p className="text-display font-bold text-info">{formatBRL(totalDeposito)}</p>
            </div>
            <div className="bg-surface rounded-2xl p-5 shadow-card">
              <div className="flex items-center gap-2 mb-2">
                <TrendingUp size={14} className="text-success" />
                <span className="text-caption text-muted-foreground font-medium">Total em rendimento</span>
              </div>
              <p className="text-display font-bold text-success">{formatBRL(totalRendimento)}</p>
            </div>
          </div>

          <div className="bg-surface rounded-2xl overflow-hidden shadow-card">
            <div className="px-5 py-4 border-b border-line">
              <h2 className="text-body font-medium">Movimentações</h2>
            </div>
            {movements.length === 0 ? (
              <div className="flex items-center justify-center h-32 text-body text-muted-foreground">Nenhum movimento lançado ainda</div>
            ) : (
              <div className="divide-y divide-line">
                {movements.map(m => {
                  const positive = Number(m.amount) >= 0
                  return (
                    <div key={m.id} className="flex items-center justify-between px-5 py-3 gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {positive ? <TrendingUp size={15} className="text-success shrink-0" /> : <TrendingDown size={15} className="text-danger shrink-0" />}
                        <div className="min-w-0">
                          <p className="text-body font-medium truncate">{ADVANCE_TYPE_META[m.type]?.label ?? m.type}</p>
                          <div className="flex items-center gap-2">
                            <p className="text-caption text-muted-foreground">{formatDate(m.date)}</p>
                            {m.note && <p className="text-caption text-muted-foreground truncate">· {m.note}</p>}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className={`text-body font-semibold ${positive ? 'text-success' : 'text-danger'}`}>
                          {positive ? '+' : ''}{formatBRL(Number(m.amount))}
                        </span>
                        <button onClick={() => deleteMovement(m.id)} className="text-muted-foreground hover:text-danger transition-colors">
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </>
      )}

      {showNew && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4 backdrop-blur-sm" onClick={e => { if (e.target === e.currentTarget) setShowNew(false) }}>
          <div className="bg-surface rounded-2xl w-full max-w-sm p-6 space-y-4 shadow-float">
            <div className="flex items-center justify-between">
              <h2 className="text-body font-semibold">Novo movimento — receita antecipada</h2>
              <button onClick={() => setShowNew(false)} className="text-muted-foreground hover:text-foreground"><X size={16} /></button>
            </div>

            <div>
              <label className="block text-caption text-muted-foreground mb-2">Tipo</label>
              <HubSelect
                value={form.type}
                onChange={e => { const type = e.target.value as AdvanceMovement['type']; setForm(f => ({ ...f, type, direction: ADVANCE_TYPE_META[type].defaultDirection })) }}
                className="w-full bg-canvas border border-line rounded-lg px-3 py-3 text-body focus:outline-none focus:border-ink"
              >
                {Object.entries(ADVANCE_TYPE_META).map(([key, meta]) => <option key={key} value={key}>{meta.label}</option>)}
              </HubSelect>
            </div>

            <div>
              <label className="block text-caption text-muted-foreground mb-2">Direção</label>
              <div className="flex gap-2">
                <button type="button" onClick={() => setForm(f => ({ ...f, direction: 'entrada' }))}
                  className={`flex-1 flex items-center justify-center gap-2 text-body py-2 rounded-lg border transition-colors ${form.direction === 'entrada' ? 'bg-success/15 border-success/40 text-success' : 'border-line text-muted-foreground'}`}>
                  <TrendingUp size={13} /> Entrada
                </button>
                <button type="button" onClick={() => setForm(f => ({ ...f, direction: 'saida' }))}
                  className={`flex-1 flex items-center justify-center gap-2 text-body py-2 rounded-lg border transition-colors ${form.direction === 'saida' ? 'bg-danger/15 border-danger/40 text-danger' : 'border-line text-muted-foreground'}`}>
                  <TrendingDown size={13} /> Saída
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-caption text-muted-foreground mb-2">Valor (R$)</label>
                <MoneyInput autoFocus placeholder="0,00" value={form.amount} onValueChange={v => setForm(f => ({ ...f, amount: v }))}
                  className="w-full bg-canvas border border-line rounded-lg px-3 py-3 text-body focus:outline-none focus:border-ink placeholder:text-muted-foreground" />
              </div>
              <div>
                <label className="block text-caption text-muted-foreground mb-2">Data</label>
                <input type="date" value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value }))}
                  className="w-full bg-canvas border border-line rounded-lg px-3 py-3 text-body focus:outline-none focus:border-ink" />
              </div>
            </div>

            <div>
              <label className="block text-caption text-muted-foreground mb-2">Nota (opcional)</label>
              <textarea rows={2} value={form.note} onChange={e => setForm(f => ({ ...f, note: e.target.value }))}
                placeholder="Ex: qual cliente, referente a qual mês..."
                className="w-full bg-canvas border border-line rounded-lg px-3 py-2 text-body focus:outline-none focus:border-ink resize-none placeholder:text-muted-foreground" />
            </div>

            {formError && <p className="text-caption text-danger">{formError}</p>}

            <div className="flex gap-3">
              <button onClick={() => setShowNew(false)} className="flex-1 border border-line text-body py-3 rounded-lg hover:bg-surface-2 transition-colors">Cancelar</button>
              <button onClick={addMovement} disabled={saving} className="flex-1 bg-ink hover:bg-ink-hover text-on-ink text-body py-3 rounded-lg transition-colors disabled:opacity-50">
                {saving ? 'Salvando...' : 'Salvar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
