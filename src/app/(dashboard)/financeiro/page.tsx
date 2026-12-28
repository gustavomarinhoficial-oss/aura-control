'use client'

import { useEffect, useState, useCallback } from 'react'
import { formatBRL, formatDate } from '@/lib/utils/format'
import { getAgencyName } from '@/lib/utils/agencyName'
import {
  Plus, ChevronLeft, ChevronRight, Check, TrendingUp, MessageCircle,
  Copy, X, Trash2, ArrowUpCircle, ArrowDownCircle, Wallet,
  Clock, AlertCircle, Edit2, Tag
} from 'lucide-react'
import { CashFlowPanel } from '@/components/domain/financeiro/CashFlowPanel'
import { AvailableCashCard } from '@/components/domain/financeiro/AvailableCashCard'
import { FreelancerPackages } from '@/components/domain/financeiro/FreelancerPackages'
import { NewChargeModal } from '@/components/domain/NewChargeModal'
import { effectiveChargeDue, effectiveExpenseDue } from '@/lib/finance/businessDay'
import { counts, effAmount, parseActual } from '@/lib/finance/hold'
import { StatusFilter, StatusChip, HoldReason, AmountColumns, HoldButtons, HoldDialog, OnHoldSummary, type FinStatus, type StatusFilterValue } from '@/components/domain/financeiro/HoldControls'
import { MoneyInput } from '@/components/ui/MoneyInput'
import { AssetsTab } from '@/components/domain/financeiro/AssetsTab'
import { MonthClosing } from '@/components/domain/financeiro/MonthClosing'
import { PaymentMode, EMPTY_PAYMENT, paymentPayload, type PaymentState } from '@/components/domain/financeiro/PaymentMode'
import { UnitPicker, UnitBadge } from '@/components/domain/financeiro/UnitPicker'
import { BUSINESS_UNITS, UNIT_KEYS, unitOf, type BusinessUnit } from '@/lib/finance/units'
import {
  XAxis, YAxis, Tooltip, ResponsiveContainer, BarChart, Bar, Legend,
  AreaChart, Area, CartesianGrid
} from 'recharts'
import type { Charge } from '@/lib/supabase/types'
import { paymentDelay, delayLabel, delayColor, paidDay, officialDue, diffDays } from '@/lib/chargeTiming'
import { alpha } from '@/lib/utils'
import { useHideValues } from '@/lib/useHideValues'
import { Eye, EyeOff } from 'lucide-react'

// ── tipos ──────────────────────────────────────────────────────────────────
type ChargeService = { active: boolean; contract_end?: string | null } | null
type ChargeWithStatus = Charge & { status: string; clients?: { name: string; phone?: string }; services?: ChargeService }

interface Expense {
  id: string
  description: string
  amount: number
  category: string
  due_date: string
  paid_at: string | null
  recurrent: boolean
  recurrence_group: string | null
  recurrence_end_date: string | null
  notes: string | null
  installment_number?: number | null
  installments_total?: number | null
  business_unit?: string | null
  hold_status?: string | null
  hold_reason?: string | null
  actual_amount?: number | null
}

interface HistoricoPoint { label: string; key: string; revenue: number; expenses: number; prolabore: number; reinvestimento?: number; profit: number }

// ── constantes ──────────────────────────────────────────────────────────────
const EXPENSE_CATEGORIES: Record<string, { label: string; color: string }> = {
  prolabore:  { label: 'Pró-labore',    color: 'var(--ink)' },
  aplicacao:  { label: 'Aplicação / aporte', color: '#e879f9' },
  salario:    { label: 'Salário',       color: '#818cf8' },
  freelancer: { label: 'Freelancer',    color: '#2dd4bf' },
  impostos:   { label: 'Impostos',      color: '#f59e0b' },
  aluguel:    { label: 'Aluguel',       color: '#60a5fa' },
  software:   { label: 'Software/Tools',color: '#34d399' },
  marketing:  { label: 'Marketing',     color: '#f472b6' },
  pessoal:    { label: 'Pessoal',       color: '#fb923c' },
  comida:     { label: 'Comida',        color: '#facc15' },
  transporte: { label: 'Transporte (Uber, combustível, estacionamento)', color: '#4ade80' },
  assinaturas:{ label: 'Assinaturas',   color: '#a78bfa' },
  reinvestimento:{ label: 'Reinvestimento (equipamentos, melhorias)', color: '#38bdf8' },
  outro:      { label: 'Outro',         color: '#6b7280' },
}


const EMPTY_EXPENSE = { description: '', amount: '', category: 'outro', due_date: '', recurrent: false, recurrence_end_date: '', notes: '' }

// ── helpers ─────────────────────────────────────────────────────────────────
const todayBRT = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
function expenseStatus(e: Expense, hoje: string): FinStatus {
  if (e.hold_status === 'em_espera' || e.hold_status === 'anulado') return e.hold_status
  if (e.paid_at) return 'pago'
  return effectiveExpenseDue(e) < hoje ? 'atrasado' : 'pendente'
}

function resolveStatus(c: ChargeWithStatus): string {
  if (c.hold_status === 'em_espera' || c.hold_status === 'anulado') return c.hold_status
  if (c.paid_at) return 'pago'
  if (c.services && c.services.active === false) return 'encerrado'
  // atrasado só depois do dia útil (sábado/domingo conta a partir da segunda), no fuso de Brasília
  if (effectiveChargeDue(c.due_date) < todayBRT()) return 'atrasado'
  return 'pendente'
}

function buildWhatsAppMessage(charge: ChargeWithStatus, pixKey: string, agencyName: string): string {
  const clientName = charge.clients?.name ?? 'Cliente'
  const isOverdue = !charge.paid_at && effectiveChargeDue(charge.due_date) < todayBRT()
  const dueFormatted = new Date(charge.due_date + 'T12:00:00').toLocaleDateString('pt-BR')
  return `Olá, ${clientName}! 👋\n\n${isOverdue ? '⚠️ Identificamos uma cobrança em aberto:' : 'Passando pra lembrar sobre a cobrança:'}\n\n📋 *${charge.description}*\n💰 *${formatBRL(Number(charge.amount))}*\n📅 Vencimento: ${dueFormatted}${isOverdue ? ' _(em atraso)_' : ''}\n\nPara realizar o pagamento via *PIX*:\n🔑 \`${pixKey || 'chave não configurada — acesse Configurações'}\`\n${pixKey ? '\nÉ só copiar a chave acima e realizar o pagamento pelo seu banco. ✅' : ''}\n\nQualquer dúvida, estamos à disposição! 😊\n\n_${agencyName}_`
}

// ── Marcar cobrança como paga (com a data real do pagamento) ─────────────────
function PayChargeModal({ charge, onClose, onPaid }: { charge: ChargeWithStatus; onClose: () => void; onPaid: () => void }) {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
  const [date, setDate] = useState(today)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const official = officialDue(charge)
  const delay = date ? diffDays(date, official) : 0

  async function confirm() {
    if (!date) return
    setBusy(true)
    const res = await fetch(`/api/charges/${charge.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'pay', paid_at: new Date(date + 'T12:00:00').toISOString() }),
    })
    if (!res.ok) { setError('Erro ao marcar como pago'); setBusy(false); return }
    onPaid()
  }

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4 backdrop-blur-sm" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="bg-surface rounded-2xl w-full max-w-sm p-5 sm:p-6 space-y-4 max-h-[88dvh] overflow-y-auto overscroll-contain shadow-float">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Marcar como pago</h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground transition-colors"><X size={16} /></button>
        </div>
        <p className="text-xs text-muted-foreground">{charge.clients?.name} — {charge.description} — {formatBRL(Number(charge.amount))}</p>
        <div>
          <label className="block text-xs text-muted-foreground mb-1.5">Dia em que o cliente pagou</label>
          <input type="date" value={date} onChange={e => setDate(e.target.value)}
            className="w-full bg-canvas border border-line rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-ink" />
        </div>
        <p className="text-xs">
          Vencimento oficial: <span className="font-medium">{formatDate(official)}</span>
          {date && <> · <span style={{ color: delayColor(delay) }} className="font-medium">{delayLabel(delay)}</span></>}
        </p>
        <p className="text-[11px] text-muted-foreground">O vencimento continua sendo o do painel do cliente. O atraso fica salvo nessa cobrança.</p>
        {error && <p className="text-xs text-destructive">{error}</p>}
        <div className="flex gap-3">
          <button onClick={onClose} className="flex-1 border border-line text-sm py-2.5 rounded-lg hover:bg-surface-2 transition-colors">Cancelar</button>
          <button onClick={confirm} disabled={busy || !date} className="flex-1 bg-success hover:bg-success text-[#04120a] font-medium text-sm py-2.5 rounded-lg transition-colors disabled:opacity-50">
            {busy ? 'Salvando...' : 'Confirmar'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Delete charge modal ──────────────────────────────────────────────────────
function DeleteChargeModal({ charge, onClose, onDeleted }: {
  charge: ChargeWithStatus
  onClose: () => void
  onDeleted: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function deleteThisOnly() {
    setBusy(true)
    const res = await fetch(`/api/charges/${charge.id}`, { method: 'DELETE' })
    if (!res.ok) { setError('Erro ao apagar'); setBusy(false); return }
    onDeleted()
  }

  async function deleteAll() {
    setBusy(true)
    const res = await fetch(`/api/charges/${charge.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'stop_recurrence', from_date: charge.due_date }),
    })
    if (!res.ok) { const d = await res.json().catch(() => ({})); setError(d.error ?? 'Erro ao apagar'); setBusy(false); return }
    onDeleted()
  }

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4 backdrop-blur-sm" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="bg-surface rounded-2xl w-full max-w-sm p-5 sm:p-6 space-y-4 max-h-[88dvh] overflow-y-auto overscroll-contain shadow-float">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Apagar cobrança</h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground transition-colors"><X size={16} /></button>
        </div>
        <p className="text-xs text-muted-foreground">{charge.clients?.name} — {charge.description} — {formatDate(charge.due_date)}</p>
        <p className="text-xs text-foreground">Essa cobrança é gerada automaticamente todo mês. O que você quer apagar?</p>
        {error && <p className="text-xs text-destructive">{error}</p>}
        <div className="space-y-2">
          <button onClick={deleteThisOnly} disabled={busy}
            className="w-full text-left border border-line hover:bg-surface-2 text-sm px-4 py-2.5 rounded-lg transition-colors disabled:opacity-50">
            Apagar só esse mês
            <span className="block text-[11px] text-muted-foreground mt-0.5">Os próximos meses continuam sendo gerados normalmente.</span>
          </button>
          <button onClick={deleteAll} disabled={busy}
            className="w-full text-left border border-danger/30 hover:bg-danger/10 text-sm text-danger px-4 py-2.5 rounded-lg transition-colors disabled:opacity-50">
            Apagar toda a recorrência
            <span className="block text-[11px] text-danger/70 mt-0.5">Apaga esse mês e os futuros, e nunca mais gera essa cobrança de novo.</span>
          </button>
        </div>
      </div>
    </div>
  )
}

// ── WhatsApp modal ───────────────────────────────────────────────────────────
function WhatsAppModal({ charge, onClose }: { charge: ChargeWithStatus; onClose: () => void }) {
  const [pixKey, setPixKey] = useState(localStorage.getItem('aura_pix_key') ?? '')
  const [agencyName] = useState(getAgencyName)
  const [copied, setCopied] = useState(false)
  const msg = buildWhatsAppMessage(charge, pixKey, agencyName)
  const phone = charge.clients?.phone

  function copyMsg() { navigator.clipboard.writeText(msg); setCopied(true); setTimeout(() => setCopied(false), 2000) }
  function openWA() {
    const encoded = encodeURIComponent(msg)
    const phoneClean = phone ? phone.replace(/\D/g, '') : ''
    window.open(phoneClean ? `https://wa.me/55${phoneClean}?text=${encoded}` : `https://wa.me/?text=${encoded}`, '_blank')
  }

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4 backdrop-blur-sm" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="bg-surface rounded-2xl w-full max-w-lg p-5 sm:p-6 space-y-4 max-h-[88dvh] overflow-y-auto overscroll-contain shadow-float">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2"><MessageCircle size={15} className="text-[#25d366]" /><h2 className="text-sm font-semibold">Mensagem de cobrança</h2></div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X size={15} /></button>
        </div>
        {!pixKey && <div className="flex items-start gap-2 bg-warning/10 border border-warning/20 rounded-lg px-3 py-2.5"><span className="text-warning text-xs">⚠️ Chave PIX não configurada. Acesse <strong>Configurações</strong>.</span></div>}
        <div className="bg-surface-2/70 rounded-xl p-4"><pre className="text-xs text-foreground whitespace-pre-wrap font-sans leading-relaxed">{msg}</pre></div>
        <div className="flex gap-2">
          <button onClick={copyMsg} className={`flex-1 flex items-center justify-center gap-2 text-sm py-2.5 rounded-lg border transition-all ${copied ? 'border-success/40 text-success bg-success/5' : 'border-line hover:bg-surface-2'}`}>
            {copied ? <><Check size={13} /> Copiado!</> : <><Copy size={13} /> Copiar</>}
          </button>
          <button onClick={openWA} className="flex-1 flex items-center justify-center gap-2 text-sm py-2.5 rounded-lg bg-[#25d366] hover:bg-success text-white font-medium transition-colors">
            <MessageCircle size={13} />{phone ? 'Abrir WhatsApp' : 'WhatsApp Web'}
          </button>
        </div>
        {!phone && <p className="text-[11px] text-muted-foreground text-center">Sem telefone cadastrado — WhatsApp abrirá sem destinatário.</p>}
      </div>
    </div>
  )
}

// ── Expense modal ────────────────────────────────────────────────────────────
function ExpenseModal({ initial, prefill, onClose, onSaved, defaultUnit }: {
  initial?: Expense
  prefill?: Expense
  onClose: () => void
  onSaved: () => void
  defaultUnit?: BusinessUnit
}) {
  const [unit, setUnit] = useState<string>(initial ? unitOf(initial) : prefill ? unitOf(prefill) : (defaultUnit ?? 'brands'))
  const [form, setForm] = useState(initial ? {
    description: initial.description,
    amount: String(initial.amount),
    category: initial.category,
    due_date: initial.due_date,
    recurrent: initial.recurrent,
    recurrence_end_date: '',
    notes: initial.notes ?? '',
  } : prefill ? {
    // "Repetir despesa": copia tudo, mas é um lançamento novo, de hoje e sem recorrência.
    description: prefill.description,
    amount: String(prefill.amount),
    category: prefill.category,
    due_date: new Date().toISOString().split('T')[0],
    recurrent: false,
    recurrence_end_date: '',
    notes: prefill.notes ?? '',
  } : { ...EMPTY_EXPENSE, due_date: new Date().toISOString().split('T')[0] })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  // Só ao criar: já registrar a despesa como paga (com a data do pagamento).
  const [alreadyPaid, setAlreadyPaid] = useState(false)
  const [paidDate, setPaidDate] = useState(form.due_date)
  // Enquanto a data do pagamento não for mexida na mão, ela acompanha o vencimento.
  const [paidTouched, setPaidTouched] = useState(false)
  const isRecurringEdit = !!initial?.recurrence_group
  const [effectiveDate, setEffectiveDate] = useState(initial?.due_date ?? new Date().toISOString().split('T')[0])
  const amountChanged = initial ? Number(form.amount) !== initial.amount : false
  // Mudou o valor de uma despesa recorrente: por padrão vale só pra esta; propagar é opcional.
  const [applyForward, setApplyForward] = useState(false)
  // Mudou o dia do vencimento de uma despesa recorrente: por padrão leva o novo dia pros próximos meses.
  const dateChanged = isRecurringEdit && form.due_date !== initial!.due_date
  const [moveForward, setMoveForward] = useState(true)
  const [stopping, setStopping] = useState(false)
  const [stopFrom, setStopFrom] = useState(initial?.due_date ?? new Date().toISOString().split('T')[0])
  const [stopSaving, setStopSaving] = useState(false)
  // Só ao criar: à vista, parcelado em N vezes ou recorrente
  const [payment, setPayment] = useState<PaymentState>(EMPTY_PAYMENT)

  async function stopRecurrence() {
    if (!initial) return
    setStopSaving(true)
    const res = await fetch(`/api/expenses/${initial.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'stop_recurrence', from_date: stopFrom }),
    })
    if (!res.ok) { const d = await res.json(); setError(d.error ?? 'Erro'); setStopSaving(false); return }
    // Se a data foi pra frente (estendeu), gera já os meses que faltam em vez de esperar a próxima visita
    await fetch('/api/expenses/generate', { method: 'POST' }).catch(() => {})
    onSaved()
  }

  async function save() {
    if (!form.description.trim()) return setError('Informe a descrição')
    if (!form.amount || isNaN(Number(form.amount))) return setError('Informe o valor')
    if (!form.due_date) return setError('Informe a data')
    const pay = initial ? {} : paymentPayload(payment, form.due_date)
    if (typeof pay === 'string') return setError(pay)
    setSaving(true)
    const res = await fetch(initial ? `/api/expenses/${initial.id}` : '/api/expenses', {
      method: initial ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...form,
        ...pay,
        amount: Number(form.amount),
        ...(!initial || unit !== unitOf(initial) ? { business_unit: unit } : {}),
        ...(isRecurringEdit && amountChanged && applyForward ? { effective_date: effectiveDate } : {}),
        ...(dateChanged && moveForward ? { shift_future_day: true } : {}),
        ...(!initial && alreadyPaid ? { paid_at: new Date(paidDate + 'T12:00:00').toISOString() } : {}),
      }),
    })
    if (!res.ok) { const d = await res.json(); setError(d.error ?? 'Erro'); setSaving(false); return }
    onSaved()
  }

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4 backdrop-blur-sm" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="bg-surface rounded-2xl w-full max-w-md p-5 sm:p-6 space-y-4 max-h-[88dvh] overflow-y-auto overscroll-contain shadow-float">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">{initial ? 'Editar despesa' : prefill ? 'Repetir despesa' : 'Nova despesa'}</h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X size={15} /></button>
        </div>

        <div className="space-y-3">
          <UnitPicker value={unit} onChange={setUnit} />
          <div>
            <label className="block text-xs text-muted-foreground mb-1">Descrição</label>
            <input value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
              placeholder="Ex: Pró-labore do sócio, Imposto DAS..."
              className="w-full bg-canvas border border-line rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-ink transition-colors" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Valor (R$)</label>
              <MoneyInput value={form.amount} onValueChange={v => setForm(f => ({ ...f, amount: v }))}
                className="w-full bg-canvas border border-line rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-ink transition-colors" />
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Vencimento</label>
              <input type="date" value={form.due_date} onChange={e => { const v = e.target.value; setForm(f => ({ ...f, due_date: v })); if (!paidTouched) setPaidDate(v) }}
                className="w-full bg-canvas border border-line rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-ink transition-colors" />
            </div>
          </div>
          <div>
            <label className="block text-xs text-muted-foreground mb-1">Categoria</label>
            <select value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))}
              className="w-full bg-canvas border border-line rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-ink transition-colors">
              {Object.entries(EXPENSE_CATEGORIES).map(([k, v]) => (
                <option key={k} value={k}>{v.label}</option>
              ))}
            </select>
          </div>
          {!initial && (
            <div className="rounded-lg border border-line p-3 space-y-2">
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input type="checkbox" checked={alreadyPaid} onChange={e => { setAlreadyPaid(e.target.checked); if (e.target.checked && !paidTouched) setPaidDate(form.due_date) }} className="accent-success" />
                Já está paga
              </label>
              {alreadyPaid && (
                <div>
                  <label className="block text-xs text-muted-foreground mb-1">Data do pagamento</label>
                  <input type="date" value={paidDate} onChange={e => { setPaidDate(e.target.value); setPaidTouched(true) }}
                    className="w-full bg-canvas border border-line rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-ink transition-colors" />
                </div>
              )}
            </div>
          )}
          <div>
            <label className="block text-xs text-muted-foreground mb-1">Observações (opcional)</label>
            <input value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
              placeholder="Referência, número NF..."
              className="w-full bg-canvas border border-line rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-ink transition-colors" />
          </div>
          {isRecurringEdit ? (
            <div className="space-y-2">
              {initial!.installments_total ? (
                <p className="text-[11px] text-info flex items-center gap-1.5">
                  <Tag size={11} />Parcela {initial!.installment_number}/{initial!.installments_total} — as outras parcelas seguem vinculadas.
                </p>
              ) : initial!.recurrence_end_date ? (
                <p className="text-[11px] text-warning flex items-center gap-1.5">
                  <Tag size={11} />Recorrência encerra a partir de {formatDate(initial!.recurrence_end_date)}.
                </p>
              ) : (
                <p className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                  <Tag size={11} />Despesa recorrente — as parcelas futuras seguem vinculadas.
                </p>
              )}
              {!stopping ? (
                <button type="button" onClick={() => setStopping(true)} className="text-[11px] text-danger hover:underline">
                  {initial!.installments_total ? 'Cancelar as parcelas restantes' : initial!.recurrence_end_date ? 'Mudar o fim da recorrência' : 'Encerrar recorrência'}
                </button>
              ) : (
                <div className="bg-danger/10 border border-danger/20 rounded-lg p-3 space-y-2">
                  <p className="text-xs text-foreground">{initial!.recurrence_end_date ? 'Até quando essa despesa se repete? Pode adiantar ou estender.' : 'A partir de qual mês parar de gerar essa despesa?'}</p>
                  <input type="date" value={stopFrom} onChange={e => setStopFrom(e.target.value)}
                    className="w-full bg-canvas border border-line rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-danger transition-colors" />
                  <p className="text-[11px] text-muted-foreground">O último mês gerado é o anterior a essa data: os não pagos a partir dela saem, e se a data for mais pra frente os meses que faltam voltam. O Hub mostra até 3 meses à frente e cria os seguintes conforme o tempo passa.</p>
                  <div className="flex gap-2 pt-1">
                    <button type="button" onClick={() => setStopping(false)} className="flex-1 border border-line text-xs py-2 rounded-lg hover:bg-surface-2 transition-colors">Cancelar</button>
                    <button type="button" onClick={stopRecurrence} disabled={stopSaving}
                      className="flex-1 bg-danger hover:bg-danger text-white text-xs py-2 rounded-lg transition-colors disabled:opacity-60 font-medium">
                      {stopSaving ? 'Encerrando...' : 'Confirmar'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : !initial ? (
            <PaymentMode
              value={payment}
              onChange={setPayment}
              amount={form.amount}
              firstDate={form.due_date}
              inputCls="w-full bg-canvas border border-line rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-ink transition-colors"
            />
          ) : (
            <div className="space-y-2">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={form.recurrent} onChange={e => setForm(f => ({ ...f, recurrent: e.target.checked }))}
                  className="w-4 h-4 accent-ink" />
                <span className="text-sm">Despesa recorrente (mensal)</span>
              </label>
              {form.recurrent && (
                <div className="pl-6">
                  <label className="block text-xs text-muted-foreground mb-1">Repetir até quando? (opcional)</label>
                  <input type="date" value={form.recurrence_end_date}
                    onChange={e => setForm(f => ({ ...f, recurrence_end_date: e.target.value }))}
                    className="w-full bg-canvas border border-line rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-ink transition-colors" />
                  <p className="text-[11px] text-muted-foreground mt-1">Ex: despesa por 6 meses — coloque a data do último mês. Deixe em branco pra repetir sem prazo.</p>
                </div>
              )}
            </div>
          )}
          {dateChanged && (
            <div className="bg-ink/10 border border-ink/20 rounded-lg p-3 space-y-2.5">
              <p className="text-xs text-foreground">A data mudou. Vale pra quais meses?</p>
              <label className="flex items-start gap-2 text-sm cursor-pointer">
                <input type="radio" checked={moveForward} onChange={() => setMoveForward(true)} className="mt-1 accent-ink" />
                <span>Esta e os próximos meses<span className="block text-[11px] text-muted-foreground">Os próximos vencimentos ainda não pagos passam pro dia {Number(form.due_date.slice(8, 10))}.</span></span>
              </label>
              <label className="flex items-start gap-2 text-sm cursor-pointer">
                <input type="radio" checked={!moveForward} onChange={() => setMoveForward(false)} className="mt-1 accent-ink" />
                <span>Só esta despesa<span className="block text-[11px] text-muted-foreground">Os outros meses continuam no dia de antes.</span></span>
              </label>
            </div>
          )}
          {isRecurringEdit && amountChanged && (
            <div className="bg-ink/10 border border-ink/20 rounded-lg p-3 space-y-2.5">
              <p className="text-xs text-foreground">O valor mudou. Vale pra quais meses?</p>
              <label className="flex items-start gap-2 text-sm cursor-pointer">
                <input type="radio" checked={!applyForward} onChange={() => setApplyForward(false)} className="mt-1 accent-ink" />
                <span>Só esta despesa<span className="block text-[11px] text-muted-foreground">Os outros meses continuam com o valor de antes.</span></span>
              </label>
              <label className="flex items-start gap-2 text-sm cursor-pointer">
                <input type="radio" checked={applyForward} onChange={() => setApplyForward(true)} className="mt-1 accent-ink" />
                <span>Esta e os próximos meses<span className="block text-[11px] text-muted-foreground">Reajuste: atualiza as parcelas futuras ainda não pagas.</span></span>
              </label>
              {applyForward && (
                <div>
                  <label className="block text-[11px] text-muted-foreground mb-1">A partir de</label>
                  <input type="date" value={effectiveDate} onChange={e => setEffectiveDate(e.target.value)}
                    className="w-full bg-canvas border border-line rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-ink transition-colors" />
                </div>
              )}
            </div>
          )}
        </div>

        {error && <p className="text-xs text-danger flex items-center gap-1"><AlertCircle size={12} />{error}</p>}

        <div className="flex gap-3 pt-1">
          <button onClick={onClose} className="flex-1 border border-line text-sm py-2.5 rounded-lg hover:bg-surface-2 transition-colors">Cancelar</button>
          <button onClick={save} disabled={saving}
            className="flex-1 bg-ink hover:bg-ink-hover text-on-ink text-sm py-2.5 rounded-lg transition-colors disabled:opacity-60 font-medium">
            {saving ? 'Salvando...' : initial ? 'Salvar' : 'Criar despesa'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Página principal ─────────────────────────────────────────────────────────
export default function FinanceiroPage() {
  const [hideValues, toggleHide] = useHideValues()
  const today = new Date()
  const [year, setYear] = useState(today.getFullYear())
  const [month, setMonth] = useState(today.getMonth() + 1)
  const [tab, setTab] = useState<'visao' | 'receitas' | 'despesas' | 'vencimentos' | 'patrimonio'>('visao')

  const [allCharges, setCharges] = useState<ChargeWithStatus[]>([])
  const [allExpensesRaw, setExpenses] = useState<Expense[]>([])
  // Em espera e anulados ficam fora de todos os totais (aparecem só na lista e no resumo "Em espera")
  const allExpenses = allExpensesRaw.filter(counts)
  // Frente: "tudo" = a OWL inteira; ou só OWL Brands / Creators / Films, como se fosse uma empresa à parte
  const [unitFilter, setUnitFilter] = useState<'tudo' | BusinessUnit>('tudo')
  const charges = unitFilter === 'tudo' ? allCharges : allCharges.filter(c => unitOf(c) === unitFilter)
  const expensesShown = unitFilter === 'tudo' ? allExpensesRaw : allExpensesRaw.filter(e => unitOf(e) === unitFilter)
  const expenses = expensesShown.filter(counts)
  const [statusFilter, setStatusFilter] = useState<StatusFilterValue>('todos')
  const [holdTarget, setHoldTarget] = useState<{ kind: 'charge' | 'expense'; id: string; title: string; mode: 'em_espera' | 'anulado' | 'valor_real'; initial?: string } | null>(null)
  const [historico, setHistorico] = useState<HistoricoPoint[]>([])
  const [loading, setLoading] = useState(true)

  const [showNewCharge, setShowNewCharge] = useState(false)
  const [showNewExpense, setShowNewExpense] = useState(false)
  // Atalhos do menu lateral: ?novo=... abre a janela de criar direto
  useEffect(() => {
    const novo = new URLSearchParams(window.location.search).get('novo')
    if (!novo) return
    window.history.replaceState(null, '', window.location.pathname)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (novo === 'despesa') setShowNewExpense(true); else setShowNewCharge(true)
  }, [])
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null)
  const [repeatingExpense, setRepeatingExpense] = useState<Expense | null>(null)
  const [editingCharge, setEditingCharge] = useState<ChargeWithStatus | null>(null)
  const [confirmDeleteCharge, setConfirmDeleteCharge] = useState<ChargeWithStatus | null>(null)

  const [paying, setPaying] = useState<string | null>(null)
  const [payingExp, setPayingExp] = useState<string | null>(null)
  const [deletingCharge, setDeletingCharge] = useState<string | null>(null)
  const [deletingExp, setDeletingExp] = useState<string | null>(null)
  const [whatsAppCharge, setWhatsAppCharge] = useState<ChargeWithStatus | null>(null)
  const [payingCharge, setPayingCharge] = useState<ChargeWithStatus | null>(null)

  const monthStr = `${year}-${String(month).padStart(2, '0')}`
  const monthName = new Date(year, month - 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })

  function prevMonth() { if (month === 1) { setYear(y => y - 1); setMonth(12) } else setMonth(m => m - 1) }
  function nextMonth() { if (month === 12) { setYear(y => y + 1); setMonth(1) } else setMonth(m => m + 1) }

  const [flowVersion, setFlowVersion] = useState(0)

  const load = useCallback(async () => {
    setLoading(true)
    setFlowVersion(v => v + 1)
    const [chargesRes, expensesRes] = await Promise.all([
      fetch(`/api/charges?month=${monthStr}`).then(r => r.json()).catch(() => []),
      fetch(`/api/expenses?month=${monthStr}`).then(r => r.json()).catch(() => []),
    ])
    setCharges(Array.isArray(chargesRes) ? chargesRes : [])
    setExpenses(Array.isArray(expensesRes) ? expensesRes : [])
    setLoading(false)
  }, [monthStr])

  useEffect(() => { load() }, [load])

  useEffect(() => {
    Promise.all([
      fetch('/api/charges/generate', { method: 'POST' }),
      fetch('/api/expenses/generate', { method: 'POST' }),
    ]).then(() => load()).catch(() => {})
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    fetch('/api/financeiro/historico').then(r => r.json()).then(d => setHistorico(Array.isArray(d) ? d : [])).catch(() => {})
  }, [])

  // ── cálculos de receita ──────────────────────────────────────────────────
  const withStatus = charges.map(c => ({ ...c, status: resolveStatus(c) }))
  const receita      = withStatus.filter(c => c.status === 'pago').reduce((s, c) => s + effAmount(c), 0)
  const aReceber     = withStatus.filter(c => c.status === 'pendente').reduce((s, c) => s + effAmount(c), 0)
  const inadimplente = withStatus.filter(c => c.status === 'atrasado').reduce((s, c) => s + effAmount(c), 0)

  // ── cálculos de despesa ──────────────────────────────────────────────────
  // Pró-labore fica separado: não é despesa da operação, então não entra no lucro nem na margem.
  // Aplicação/aporte também não é despesa: é dinheiro que foi guardado, não custo da operação.
  // Reinvestimento (equipamentos, materiais, melhorias) também fica fora do custo da operação: aparece à parte no fechamento.
  const despesasOp = expenses.filter(e => e.category !== 'prolabore' && e.category !== 'aplicacao' && e.category !== 'reinvestimento')
  const prolabores = expenses.filter(e => e.category === 'prolabore')
  const despesaTotal  = despesasOp.reduce((s, e) => s + effAmount(e), 0)
  const despesaPaga   = despesasOp.filter(e => e.paid_at).reduce((s, e) => s + effAmount(e), 0)
  const despesaPendente = despesasOp.filter(e => !e.paid_at).reduce((s, e) => s + effAmount(e), 0)
  const proTotal = prolabores.reduce((s, e) => s + effAmount(e), 0)
  const proPago = prolabores.filter(e => e.paid_at).reduce((s, e) => s + effAmount(e), 0)
  const proPendente = proTotal - proPago

  // ── lucro ────────────────────────────────────────────────────────────────
  const lucro = receita - despesaPaga
  // Margem de lucro: quanto da receita sobra depois das despesas (antes do pró-labore), em %
  const margemLucro = receita > 0 ? (lucro / receita) * 100 : 0
  // O que sobra no caixa depois de pagar o pró-labore
  const sobraAposPro = lucro - proPago
  // Margem que fica na empresa depois de repassar o pró-labore
  const margemAposPro = receita > 0 ? (sobraAposPro / receita) * 100 : 0
  // Fechamento previsto do mês: tudo que é do mês (recebido + a receber + atrasado) menos todas as despesas e todo o pró-labore, pagos ou não
  const faturamentoPrevisto = receita + aReceber + inadimplente
  const sobraPrevista = faturamentoPrevisto - despesaTotal - proTotal

  // ── por frente (sempre sobre a OWL inteira) ──────────────────────────────
  const OUT_OF_OP = ['prolabore', 'aplicacao', 'reinvestimento']
  const receitaTotal = allCharges.filter(c => c.paid_at && counts(c)).reduce((s, c) => s + effAmount(c), 0)
  const porFrente = UNIT_KEYS.map(u => {
    const ch = allCharges.filter(c => unitOf(c) === u).map(c => ({ ...c, status: resolveStatus(c) }))
    const ex = allExpenses.filter(e => unitOf(e) === u && !OUT_OF_OP.includes(e.category))
    const recebido = ch.filter(c => c.status === 'pago').reduce((s, c) => s + effAmount(c), 0)
    const aReceberU = ch.filter(c => c.status === 'pendente' || c.status === 'atrasado').reduce((s, c) => s + effAmount(c), 0)
    const gasto = ex.filter(e => e.paid_at).reduce((s, e) => s + effAmount(e), 0)
    return { unit: u, recebido, aReceber: aReceberU, gasto, resultado: recebido - gasto, share: receitaTotal > 0 ? (recebido / receitaTotal) * 100 : 0 }
  })

  // ── próximos vencimentos (14 dias) ───────────────────────────────────────
  const hoje = todayBRT()
  const limite = new Date(today.getTime() + 14 * 86400000).toISOString().split('T')[0]
  const vencimentosCharges = withStatus.filter(c => !c.paid_at && c.due_date >= hoje && c.due_date <= limite && !['encerrado', 'em_espera', 'anulado'].includes(c.status))
  const vencimentosExp = expenses.filter(e => !e.paid_at && e.due_date >= hoje && e.due_date <= limite)

  // ── em espera / anulados / filtro de status ──────────────────────────────
  const expShownStatus = expensesShown.map(e => ({ ...e, status: expenseStatus(e, hoje) }))
  const passFilter = (st: string) => statusFilter === 'todos' || st === statusFilter
  const chargesListed = withStatus.filter(c => passFilter(c.status))
  const expListed = expShownStatus.filter(e => passFilter(e.status))
  const groupOf = (cat: string) => (cat === 'prolabore' ? 'Pró-labore' : cat === 'reinvestimento' ? 'Reinvestimento' : cat === 'aplicacao' ? 'Aplicações / aportes' : 'Despesas')
  const expGroups = ['Despesas', 'Pró-labore', 'Reinvestimento', 'Aplicações / aportes'].map(title => ({ title, list: expListed.filter(e => groupOf(e.category) === title) }))
  const onHoldRows = [...withStatus.filter(c => c.status === 'em_espera'), ...expShownStatus.filter(e => e.status === 'em_espera')]
  const onHold = { total: onHoldRows.reduce((s, r) => s + Number(r.actual_amount ?? r.amount), 0), count: onHoldRows.length }
  const voidedCount = withStatus.filter(c => c.status === 'anulado').length + expShownStatus.filter(e => e.status === 'anulado').length
  const countBy = (st: StatusFilterValue, list: { status: string }[]) => (st === 'todos' ? list.length : list.filter(x => x.status === st).length)
  const chargeCounts = Object.fromEntries((['todos', 'pendente', 'atrasado', 'pago', 'em_espera', 'anulado'] as StatusFilterValue[]).map(k => [k, countBy(k, withStatus)]))
  const expCounts = Object.fromEntries((['todos', 'pendente', 'atrasado', 'pago', 'em_espera', 'anulado'] as StatusFilterValue[]).map(k => [k, countBy(k, expShownStatus)]))

  async function saveHold(value: string): Promise<string | null> {
    if (!holdTarget) return null
    const url = holdTarget.kind === 'charge' ? `/api/charges/${holdTarget.id}` : `/api/expenses/${holdTarget.id}`
    let body: Record<string, unknown>
    if (holdTarget.mode === 'valor_real') {
      const v = parseActual(value)
      if (!v.ok) return v.error
      body = { actual_amount: v.value }
    } else body = { action: 'hold', status: holdTarget.mode, reason: value }
    const res = await fetch(url, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    if (!res.ok) return (await res.json().catch(() => ({}))).error ?? 'Não deu para salvar.'
    setHoldTarget(null)
    load()
    return null
  }
  async function reactivate(kind: 'charge' | 'expense', id: string) {
    await fetch(kind === 'charge' ? `/api/charges/${id}` : `/api/expenses/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'hold', status: 'pendente' }) })
    load()
  }
  const actualInitial = (r: { actual_amount?: number | null }) => (r.actual_amount != null ? String(r.actual_amount).replace('.', ',') : '')

  // ── categorias de despesa ────────────────────────────────────────────────
  const byCategory = Object.entries(
    despesasOp.reduce<Record<string, number>>((acc, e) => {
      acc[e.category] = (acc[e.category] ?? 0) + effAmount(e); return acc
    }, {})
  ).sort((a, b) => b[1] - a[1])

  // ── ações ────────────────────────────────────────────────────────────────
  async function markChargePaid(id: string, isPaid: boolean) {
    setPaying(id)
    await fetch(`/api/charges/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: isPaid ? 'unpay' : 'pay' }) })
    setPaying(null)
    load()
  }

  async function deleteCharge(id: string) {
    setDeletingCharge(id)
    await fetch(`/api/charges/${id}`, { method: 'DELETE' })
    setDeletingCharge(null)
    load()
  }

  async function markExpensePaid(id: string, isPaid: boolean) {
    setPayingExp(id)
    await fetch(`/api/expenses/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: isPaid ? 'unpay' : 'pay' }) })
    setPayingExp(null)
    load()
  }

  async function deleteExpense(id: string) {
    setDeletingExp(id)
    await fetch(`/api/expenses/${id}`, { method: 'DELETE' })
    setDeletingExp(null)
    load()
  }

  // ── UI ───────────────────────────────────────────────────────────────────
  return (
    <div className="space-y-6" data-private-rest="">

      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-[22px] md:text-[26px] leading-tight font-bold tracking-tight">Financeiro{unitFilter !== 'tudo' && <span style={{ color: BUSINESS_UNITS[unitFilter].color }}> · {BUSINESS_UNITS[unitFilter].label}</span>}</h1>
          <p className="text-sm text-muted-foreground mt-1 capitalize">{monthName}</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto">
          <div className="flex items-center justify-between gap-1 bg-surface border border-line rounded-lg w-full sm:w-auto">
            <button onClick={prevMonth} className="p-2.5 sm:p-2 hover:bg-surface-2 rounded-l-lg transition-colors"><ChevronLeft size={14} /></button>
            <span className="text-xs px-3 capitalize min-w-[130px] text-center">{monthName}</span>
            <button onClick={nextMonth} className="p-2.5 sm:p-2 hover:bg-surface-2 rounded-r-lg transition-colors"><ChevronRight size={14} /></button>
          </div>
          <button onClick={toggleHide} aria-label={hideValues ? 'Mostrar valores' : 'Ocultar valores'} title={hideValues ? 'Mostrar valores' : 'Ocultar valores'}
            className="w-10 h-10 shrink-0 rounded-full bg-surface shadow-card flex items-center justify-center text-fg-2 hover:text-ink">
            {hideValues ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
          <button onClick={() => setShowNewExpense(true)}
            className="flex flex-1 sm:flex-none items-center justify-center gap-2 border border-line hover:bg-surface text-sm font-medium px-4 py-2 rounded-lg transition-colors whitespace-nowrap">
            <Plus size={14} /> Nova despesa
          </button>
          <button onClick={() => setShowNewCharge(true)}
            className="flex flex-1 sm:flex-none items-center justify-center gap-2 bg-ink hover:bg-ink-hover text-on-ink text-sm font-medium px-4 py-2 rounded-lg transition-colors whitespace-nowrap">
            <Plus size={14} /> Nova receita
          </button>
        </div>
      </div>

      {/* Frentes de negócio */}
      <div className="flex gap-1 bg-surface border border-line rounded-lg p-1 w-full sm:w-fit overflow-x-auto no-scrollbar">
        {([['tudo', 'OWL inteira', 'var(--ink)'] as const, ...UNIT_KEYS.map(u => [u, BUSINESS_UNITS[u].label, BUSINESS_UNITS[u].color] as const)]).map(([k, lbl, color]) => (
          <button key={k} onClick={() => setUnitFilter(k)}
            style={unitFilter === k && k !== 'tudo' ? { background: alpha(color, '22'), color } : undefined}
            className={`px-3 py-2 sm:py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${unitFilter === k ? (k === 'tudo' ? 'bg-surface-3 text-foreground' : '') : 'text-muted-foreground hover:text-foreground'}`}>
            {lbl}
          </button>
        ))}
      </div>

      {unitFilter === 'tudo' ? (
        <div className="flex sm:grid sm:grid-cols-3 gap-2.5 sm:gap-3 overflow-x-auto no-scrollbar snap-x snap-mandatory scroll-px-4 -mx-4 px-4 sm:mx-0 sm:px-0">
          {porFrente.map(f => {
            const info = BUSINESS_UNITS[f.unit]
            return (
              <button key={f.unit} type="button" onClick={() => setUnitFilter(f.unit)}
                className="text-left bg-surface rounded-2xl p-3.5 sm:p-4 transition-colors hover:bg-surface-2 min-w-[72%] sm:min-w-0 snap-start shrink-0 sm:shrink shadow-card"
                style={{ borderColor: alpha(info.color, '30') }}>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold" style={{ color: info.color }}>{info.label}</p>
                  <p className="text-[11px] text-muted-foreground">{f.share.toFixed(0)}% do faturamento</p>
                </div>
                <p className="text-lg font-semibold mt-2">{formatBRL(f.recebido)}</p>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  recebido{f.aReceber > 0 ? ` · ${formatBRL(f.aReceber)} a receber` : ''}
                </p>
                {f.gasto > 0 && (
                  <p className="text-[11px] mt-1.5">
                    <span className="text-muted-foreground">gastos {formatBRL(f.gasto)} · resultado </span>
                    <span className={f.resultado >= 0 ? 'text-success' : 'text-danger'}>{formatBRL(f.resultado)}</span>
                  </p>
                )}
              </button>
            )
          })}
        </div>
      ) : (
        <p className="text-[11px] text-muted-foreground -mt-3">
          Mostrando só a {BUSINESS_UNITS[unitFilter].label} ({BUSINESS_UNITS[unitFilter].hint}). Saldo, caixa e gráfico de 6 meses seguem a OWL inteira.
        </p>
      )}

      {/* Sobra do mês (previsto) */}
      <div className={`bg-surface border rounded-xl p-4 sm:p-5 ${sobraPrevista >= 0 ? 'border-success/25' : 'border-danger/30'}`}>
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
          <div>
            <p className="text-[11px] sm:text-xs text-muted-foreground font-medium">Sobra do mês (previsto)</p>
            <p className={`text-2xl sm:text-3xl font-semibold mt-1 ${sobraPrevista >= 0 ? 'text-success' : 'text-danger'}`}>{formatBRL(sobraPrevista)}</p>
          </div>
          <p className="text-[11px] sm:text-xs text-muted-foreground leading-snug sm:text-right">
            faturamento {formatBRL(faturamentoPrevisto)} − despesas {formatBRL(despesaTotal)} − pró-labore {formatBRL(proTotal)}
            <span className="block">conta tudo do mês, recebido ou não · hoje, só com o que já entrou e saiu: {formatBRL(sobraAposPro)}</span>
          </p>
        </div>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        <AvailableCashCard workspace="owl" />
        <div className="bg-surface rounded-2xl p-3.5 sm:p-5 shadow-card">
          <div className="flex items-center gap-1.5 sm:gap-2 mb-2 sm:mb-3">
            <ArrowUpCircle size={13} className="text-success" />
            <p className="text-[11px] sm:text-xs text-muted-foreground truncate font-medium">Faturamento</p>
          </div>
          <p className="text-base sm:text-xl font-semibold text-success">{formatBRL(receita)}</p>
          <p className="text-[11px] sm:text-[11px] text-muted-foreground mt-1 leading-snug">
            {formatBRL(aReceber + inadimplente)} a receber
            {inadimplente > 0 && <span className="block text-warning">inclui {formatBRL(inadimplente)} em atraso</span>}
          </p>
        </div>
        <div className="bg-surface rounded-2xl p-3.5 sm:p-5 shadow-card">
          <div className="flex items-center gap-1.5 sm:gap-2 mb-2 sm:mb-3">
            <ArrowDownCircle size={13} className="text-danger" />
            <p className="text-[11px] sm:text-xs text-muted-foreground truncate font-medium">Despesas</p>
          </div>
          <p className="text-base sm:text-xl font-semibold text-danger">{formatBRL(despesaTotal)}</p>
          <p className="text-[11px] sm:text-[11px] text-muted-foreground mt-1 leading-snug">{formatBRL(despesaPendente)} pendente</p>
        </div>
        <div className={`bg-surface border rounded-xl p-3.5 sm:p-5 ${lucro >= 0 ? 'border-line' : 'border-danger/20'}`}>
          <div className="flex items-center gap-1.5 sm:gap-2 mb-2 sm:mb-3">
            <Wallet size={13} className="text-ink" />
            <p className="text-[11px] sm:text-xs text-muted-foreground truncate font-medium">Lucro</p>
          </div>
          <p className={`text-base sm:text-xl font-semibold ${lucro >= 0 ? 'text-ink' : 'text-danger'}`}>{formatBRL(lucro)}</p>
          <p className="text-[11px] sm:text-[11px] text-muted-foreground mt-1 leading-snug">receita − despesas (antes do pró-labore)</p>
        </div>
        <div className={`bg-surface border rounded-xl p-3.5 sm:p-5 ${margemLucro >= 0 ? 'border-line' : 'border-danger/20'}`}>
          <div className="flex items-center gap-1.5 sm:gap-2 mb-2 sm:mb-3">
            <TrendingUp size={13} className={margemLucro >= 0 ? 'text-ink' : 'text-danger'} />
            <p className="text-[11px] sm:text-xs text-muted-foreground truncate font-medium">Margem de lucro</p>
          </div>
          <p className={`text-base sm:text-xl font-semibold ${margemLucro >= 0 ? 'text-ink' : 'text-danger'}`}>{margemLucro.toFixed(1)}%</p>
          <p className="text-[11px] sm:text-[11px] text-muted-foreground mt-1 leading-snug">lucro ÷ faturamento (antes do pró-labore)</p>
        </div>
        <div className={`bg-surface border rounded-xl p-3.5 sm:p-5 ${margemAposPro >= 0 ? 'border-line' : 'border-danger/20'}`}>
          <div className="flex items-center gap-1.5 sm:gap-2 mb-2 sm:mb-3">
            <TrendingUp size={13} className={margemAposPro >= 0 ? 'text-ink' : 'text-danger'} />
            <p className="text-[11px] sm:text-xs text-muted-foreground truncate font-medium">Margem após pró-labore</p>
          </div>
          <p className={`text-base sm:text-xl font-semibold ${margemAposPro >= 0 ? 'text-ink' : 'text-danger'}`}>{margemAposPro.toFixed(1)}%</p>
          <p className="text-[11px] sm:text-[11px] text-muted-foreground mt-1 leading-snug">fica hoje (só o já recebido e pago): {formatBRL(sobraAposPro)}</p>
        </div>
        <div className={`bg-surface border rounded-xl p-3.5 sm:p-5 ${sobraAposPro >= 0 ? 'border-line' : 'border-danger/20'}`}>
          <div className="flex items-center gap-1.5 sm:gap-2 mb-2 sm:mb-3">
            <Wallet size={13} className="text-ink" />
            <p className="text-[11px] sm:text-xs text-muted-foreground truncate font-medium">Pró-labore</p>
          </div>
          <p className="text-base sm:text-xl font-semibold text-ink">{formatBRL(proTotal)}</p>
          <p className="text-[11px] sm:text-[11px] text-muted-foreground mt-1 leading-snug">{formatBRL(proPendente)} pendente · sobra {formatBRL(sobraAposPro)}</p>
        </div>
        <div className={`bg-surface border rounded-xl p-3.5 sm:p-5 ${inadimplente > 0 ? 'border-danger/20' : 'border-line'}`}>
          <div className="flex items-center gap-1.5 sm:gap-2 mb-2 sm:mb-3">
            <AlertCircle size={13} className={inadimplente > 0 ? 'text-danger' : 'text-muted-foreground'} />
            <p className="text-[11px] sm:text-xs text-muted-foreground truncate font-medium">Inadimplente</p>
          </div>
          <p className={`text-base sm:text-xl font-semibold ${inadimplente > 0 ? 'text-danger' : 'text-muted-foreground'}`}>{formatBRL(inadimplente)}</p>
          <p className="text-[11px] sm:text-[11px] text-muted-foreground mt-1 leading-snug">{withStatus.filter(c => c.status === 'atrasado').length} cobrança(s) em atraso</p>
        </div>
      </div>

      <OnHoldSummary onHold={onHold} voided={voidedCount} onClick={() => { setStatusFilter(onHold.count > 0 ? 'em_espera' : 'anulado'); setTab(onHoldRows.some(r => 'client_id' in r) || voidedCount === 0 ? 'receitas' : 'despesas') }} />

      <CashFlowPanel workspace="owl" month={monthStr} version={flowVersion} />

      {/* Tabs */}
      <div className="flex gap-1 bg-surface border border-line rounded-lg p-1 w-full sm:w-fit overflow-x-auto no-scrollbar">
        {([['visao', 'Visão geral'], ['receitas', 'Receitas'], ['despesas', 'Despesas'], ['vencimentos', 'Vencimentos'], ['patrimonio', 'Patrimônio']] as const).map(([k, lbl]) => (
          <button key={k} onClick={() => setTab(k)}
            className={`px-4 py-2 sm:py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${tab === k ? 'bg-surface-3 text-foreground' : 'text-muted-foreground hover:text-foreground'}`}>
            {lbl}
          </button>
        ))}
      </div>

      {/* ── Tab: Visão Geral ───────────────────────────────────────────────── */}
      {tab === 'visao' && (
        <div className="space-y-5">
          <MonthClosing
            monthName={monthName}
            revenue={{ real: receita, prev: withStatus.filter(c => !['encerrado', 'em_espera', 'anulado'].includes(c.status)).reduce((s, c) => s + effAmount(c), 0) }}
            items={expenses.filter(e => e.category !== 'aplicacao').map(e => ({ amount: effAmount(e), paid: !!e.paid_at, reinvest: e.category === 'reinvestimento' }))}
          />

          {/* Gráfico comparativo 6 meses */}
          <div className="bg-surface rounded-2xl p-5 shadow-card">
            <div className="flex items-center gap-2 mb-5">
              <TrendingUp size={14} className="text-ink" />
              <h2 className="text-sm font-medium">Receita vs Despesas — últimos 6 meses</h2>
            </div>
            {historico.length === 0 ? (
              <div className="flex items-center justify-center h-40 text-sm text-muted-foreground">Carregando...</div>
            ) : (
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={historico} barSize={20} barGap={4}>
                  <defs>
                    <linearGradient id="gRev" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#22c55e" stopOpacity={0.9} />
                      <stop offset="100%" stopColor="#22c55e" stopOpacity={0.4} />
                    </linearGradient>
                    <linearGradient id="gExp" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#ef4444" stopOpacity={0.9} />
                      <stop offset="100%" stopColor="#ef4444" stopOpacity={0.4} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke="var(--line)" />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#888' }} axisLine={false} tickLine={false} />
                  <YAxis hide />
                  <Tooltip
                    contentStyle={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 8, fontSize: 12 }}
                    formatter={(v: unknown) => [formatBRL(Number(v)), '']}
                  />
                  <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11, paddingTop: 12 }}
                    formatter={v => v === 'revenue' ? 'Receita' : v === 'reinvestimento' ? 'Reinvestimento' : 'Despesas'} />
                  <Bar dataKey="revenue" fill="url(#gRev)" radius={[4, 4, 0, 0]} name="revenue" />
                  <Bar dataKey="expenses" fill="url(#gExp)" radius={[4, 4, 0, 0]} name="expenses" />
                  <Bar dataKey="reinvestimento" fill="#38bdf8" fillOpacity={0.7} radius={[4, 4, 0, 0]} name="reinvestimento" />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>

          {/* Fluxo de caixa */}
          {historico.length > 0 && (
            <div className="bg-surface rounded-2xl p-5 shadow-card">
              <div className="flex items-center gap-2 mb-5">
                <Wallet size={14} className="text-ink" />
                <h2 className="text-sm font-medium">Lucro líquido — últimos 6 meses</h2>
              </div>
              <ResponsiveContainer width="100%" height={160}>
                <AreaChart data={historico}>
                  <defs>
                    <linearGradient id="gProfit" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--ink)" stopOpacity={0.4} />
                      <stop offset="100%" stopColor="var(--ink)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke="var(--line)" />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#888' }} axisLine={false} tickLine={false} />
                  <YAxis hide />
                  <Tooltip
                    contentStyle={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 8, fontSize: 12 }}
                    formatter={(v: unknown) => [formatBRL(Number(v)), 'Lucro']}
                  />
                  <Area type="monotone" dataKey="profit" stroke="var(--ink)" fill="url(#gProfit)" strokeWidth={2} dot={{ fill: 'var(--ink)', r: 3 }} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Comparativo por mês */}
          {historico.length > 0 && (
            <div className="bg-surface rounded-2xl divide-y divide-line shadow-card">
              {historico.slice().reverse().map(h => (
                <div key={h.key} className="px-5 py-4 flex items-center gap-4">
                  <span className="text-sm text-muted-foreground capitalize w-20">{h.label}</span>
                  <div className="flex-1 grid grid-cols-2 sm:grid-cols-5 gap-4 text-sm">
                    <div>
                      <p className="text-[11px] text-muted-foreground mb-0.5">Receita</p>
                      <p className="font-medium text-success">{formatBRL(h.revenue)}</p>
                    </div>
                    <div>
                      <p className="text-[11px] text-muted-foreground mb-0.5">Despesas</p>
                      <p className="font-medium text-danger">{formatBRL(h.expenses)}</p>
                    </div>
                    <div>
                      <p className="text-[11px] text-muted-foreground mb-0.5">Pró-labore</p>
                      <p className="font-medium text-ink">{formatBRL(h.prolabore ?? 0)}</p>
                    </div>
                    <div>
                      <p className="text-[11px] text-muted-foreground mb-0.5">Reinvestimento</p>
                      <p className="font-medium text-[#38bdf8]">{formatBRL(h.reinvestimento ?? 0)}</p>
                    </div>
                    <div>
                      <p className="text-[11px] text-muted-foreground mb-0.5">Lucro</p>
                      <p className={`font-medium ${h.profit >= 0 ? 'text-ink' : 'text-danger'}`}>{formatBRL(h.profit)}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Despesas por categoria */}
          {byCategory.length > 0 && (
            <div className="bg-surface rounded-2xl p-5 space-y-4 shadow-card">
              <div className="flex items-center gap-2">
                <Tag size={13} className="text-muted-foreground" />
                <h2 className="text-sm font-medium">Despesas por categoria — {monthName}</h2>
              </div>
              <div className="space-y-3">
                {byCategory.map(([cat, val]) => {
                  const info = EXPENSE_CATEGORIES[cat] ?? EXPENSE_CATEGORIES.outro
                  const pct = despesaTotal > 0 ? Math.round((val / despesaTotal) * 100) : 0
                  return (
                    <div key={cat}>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-sm">{info.label}</span>
                        <div className="flex items-center gap-3">
                          <span className="text-xs text-muted-foreground">{pct}%</span>
                          <span className="text-sm font-medium">{formatBRL(val)}</span>
                        </div>
                      </div>
                      <div className="h-1.5 bg-surface-3 rounded-full overflow-hidden">
                        <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: info.color }} />
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Tab: Receitas ─────────────────────────────────────────────────── */}
      {tab === 'receitas' && <StatusFilter value={statusFilter} onChange={setStatusFilter} counts={chargeCounts} />}
      {tab === 'receitas' && (
        <div className="bg-surface rounded-2xl overflow-hidden shadow-card">
          {loading ? (
            <div className="flex items-center justify-center h-40"><div className="w-5 h-5 border-2 border-ink border-t-transparent rounded-full animate-spin" /></div>
          ) : chargesListed.length === 0 ? (
            <div className="flex items-center justify-center h-40 text-sm text-muted-foreground">{withStatus.length === 0 ? 'Nenhuma receita neste mês' : 'Nada com esse status neste mês'}</div>
          ) : (
            <div className="divide-y divide-line">
              {chargesListed.map(c => (
                <div key={c.id} className={`p-4 space-y-3 ${c.status === 'anulado' ? 'opacity-60' : ''}`}>
                  {/* Linha 1: cliente + valor */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate flex items-center gap-1.5">
                        {c.clients?.name ?? (unitOf(c) !== 'brands' ? BUSINESS_UNITS[unitOf(c)].label : '—')}
                        {unitFilter === 'tudo' && <UnitBadge unit={unitOf(c)} />}
                      </p>
                      <p className="text-xs text-muted-foreground mt-0.5 truncate">{c.description}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <AmountColumns row={c} struck={c.status === 'anulado'} onEditActual={() => setHoldTarget({ kind: 'charge', id: c.id, title: `${c.clients?.name ?? ''} — ${c.description}`, mode: 'valor_real', initial: actualInitial(c) })} />
                      <p className="text-xs text-muted-foreground mt-0.5">{formatDate(c.due_date)}</p>
                      {c.original_due_date && c.original_due_date !== c.due_date && (
                        <p className="text-[11px] text-warning mt-0.5">reagendada · oficial {formatDate(c.original_due_date)}</p>
                      )}
                    </div>
                  </div>
                  {c.paid_at && (() => {
                    const d = paymentDelay(c)
                    return d === null ? null : (
                      <p className="text-xs text-muted-foreground">
                        Pago dia {formatDate(paidDay(c.paid_at))} · <span style={{ color: delayColor(d) }} className="font-medium">{delayLabel(d)}</span>
                      </p>
                    )
                  })()}
                  {/* Linha 2: status + ações */}
                  <div className="flex items-center justify-between gap-2">
                    <StatusChip status={c.status as FinStatus} />
                    <div className="flex items-center gap-2">
                      {!c.hold_status && <button onClick={() => (c.paid_at ? markChargePaid(c.id, true) : setPayingCharge(c as ChargeWithStatus))} disabled={paying === c.id}
                        className={`flex items-center gap-1.5 text-xs font-medium px-3 py-2 sm:py-1.5 rounded-lg transition-colors whitespace-nowrap ${c.paid_at ? 'border border-line text-muted-foreground hover:text-foreground' : 'bg-success/10 text-success hover:bg-success/20 border border-success/20'}`}>
                        <Check size={12} />{c.paid_at ? 'Desfazer' : <><span className="sm:hidden">Pago</span><span className="hidden sm:inline">Marcar pago</span></>}
                      </button>}
                      {!c.paid_at && !c.hold_status && c.status !== 'encerrado' && (
                        <button onClick={() => setWhatsAppCharge(c as ChargeWithStatus)}
                          className="flex items-center gap-1 text-xs px-2.5 py-2 sm:py-1.5 rounded-lg border border-[#25d366]/30 whitespace-nowrap text-[#25d366] hover:bg-[#25d366]/10 transition-colors">
                          <MessageCircle size={12} /> Cobrar
                        </button>
                      )}
                      <button onClick={() => setEditingCharge(c as ChargeWithStatus)}
                        className="text-muted-foreground/50 hover:text-foreground p-2 sm:p-1.5 rounded-lg hover:bg-surface-3 transition-colors">
                        <Edit2 size={12} />
                      </button>
                      <button onClick={() => { if (c.service_id) setConfirmDeleteCharge(c as ChargeWithStatus); else if (confirm('Apagar esta cobrança?')) deleteCharge(c.id) }} disabled={deletingCharge === c.id}
                        className="text-muted-foreground/50 hover:text-danger p-2 sm:p-1.5 rounded-lg hover:bg-danger/5 transition-colors">
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <HoldReason row={c} />
                    <div className="flex items-center gap-2 ml-auto">
                      <HoldButtons row={c} paid={!!c.paid_at}
                        onHold={mode => setHoldTarget({ kind: 'charge', id: c.id, title: `${c.clients?.name ?? ''} — ${c.description}`, mode })}
                        onReactivate={() => reactivate('charge', c.id)} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'patrimonio' && <AssetsTab onChanged={load} />}

      {/* ── Tab: Despesas ─────────────────────────────────────────────────── */}
      {tab === 'despesas' && (
        <div className="space-y-4">
          <FreelancerPackages onExpenseLaunched={load} />
          <StatusFilter value={statusFilter} onChange={setStatusFilter} counts={expCounts} />
          {expListed.length === 0 && !loading && statusFilter !== 'todos' && (
            <div className="bg-surface rounded-2xl flex items-center justify-center h-24 text-sm text-muted-foreground shadow-card">Nada com esse status neste mês</div>
          )}
          {expensesShown.length === 0 && !loading && (
            <div className="bg-surface rounded-2xl flex flex-col items-center justify-center h-40 gap-3 text-sm text-muted-foreground shadow-card">
              <ArrowDownCircle size={24} className="opacity-30" />
              Nenhuma despesa neste mês
              <button onClick={() => setShowNewExpense(true)} className="flex items-center gap-1 text-xs text-ink hover:text-ink transition-colors">
                <Plus size={12} /> Adicionar despesa
              </button>
            </div>
          )}
          {expGroups.filter(g => g.list.length > 0).map(group => (
            <div key={group.title} className="space-y-2">
              <p className="text-xs text-muted-foreground px-1 font-medium">{group.title}</p>
            <div className="bg-surface rounded-2xl overflow-hidden shadow-card">
              <div className="divide-y divide-line">
                {group.list.map(e => {
                  const catInfo = EXPENSE_CATEGORIES[e.category] ?? EXPENSE_CATEGORIES.outro
                  const isPaid = !!e.paid_at
                  return (
                    <div key={e.id} className={`p-4 space-y-3 ${e.status === 'anulado' ? 'opacity-60' : ''}`}>
                      {/* Linha 1: descrição + valor */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">{e.description}</p>
                          <div className="flex items-center gap-2 mt-1">
                            <span className="text-xs px-2 py-0.5 rounded-full font-medium" style={{ background: alpha(catInfo.color, '20'), color: catInfo.color }}>
                              {catInfo.label}
                            </span>
                            {unitFilter === 'tudo' && <UnitBadge unit={unitOf(e)} />}
                            {e.installments_total ? (
                              <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-info/15 text-info" title={`Parcelado em ${e.installments_total}x`}>
                                Parcela {e.installment_number}/{e.installments_total}
                              </span>
                            ) : !e.recurrent && (
                              <span className="text-xs px-2 py-0.5 rounded-full bg-surface-3 text-muted-foreground">À vista</span>
                            )}
                            {e.recurrent && (
                              <span className="text-xs text-muted-foreground flex items-center gap-1" title={e.recurrence_end_date ? `Encerra em ${formatDate(e.recurrence_end_date)}` : 'Recorrente'}>
                                <Tag size={10} />{e.recurrence_end_date ? `até ${formatDate(e.recurrence_end_date)}` : 'recorrente'}
                              </span>
                            )}
                            {e.notes && <p className="text-xs text-muted-foreground truncate">{e.notes}</p>}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <AmountColumns row={e} struck={e.status === 'anulado'} onEditActual={() => setHoldTarget({ kind: 'expense', id: e.id, title: e.description, mode: 'valor_real', initial: actualInitial(e) })} />
                          <p className="text-xs text-muted-foreground mt-0.5">{formatDate(e.due_date)}</p>
                        </div>
                      </div>
                      {/* Linha 2: status + ações */}
                      <div className="flex items-center justify-between gap-2">
                        <StatusChip status={e.status} />
                        <div className="flex items-center gap-2">
                          {!e.hold_status && <button onClick={() => markExpensePaid(e.id, isPaid)} disabled={payingExp === e.id}
                            className={`flex items-center gap-1.5 text-xs font-medium px-3 py-2 sm:py-1.5 rounded-lg transition-colors whitespace-nowrap ${isPaid ? 'border border-line text-muted-foreground hover:text-foreground' : 'bg-success/10 text-success hover:bg-success/20 border border-success/20'}`}>
                            <Check size={12} />{isPaid ? 'Desfazer' : <><span className="sm:hidden">Pago</span><span className="hidden sm:inline">Marcar pago</span></>}
                          </button>}
                          <button onClick={() => setRepeatingExpense(e)} title="Repetir despesa" className="text-muted-foreground/50 hover:text-foreground p-2 sm:p-1.5 rounded-lg hover:bg-surface-3 transition-colors"><Copy size={12} /></button>
                          <button onClick={() => setEditingExpense(e)} className="text-muted-foreground/50 hover:text-foreground p-2 sm:p-1.5 rounded-lg hover:bg-surface-3 transition-colors"><Edit2 size={12} /></button>
                          <button onClick={() => { if (confirm('Apagar esta despesa?')) deleteExpense(e.id) }} disabled={deletingExp === e.id}
                            className="text-muted-foreground/50 hover:text-danger p-2 sm:p-1.5 rounded-lg hover:bg-danger/5 transition-colors"><Trash2 size={12} /></button>
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <HoldReason row={e} />
                        <div className="flex items-center gap-2 ml-auto">
                          <HoldButtons row={e} paid={isPaid}
                            onHold={mode => setHoldTarget({ kind: 'expense', id: e.id, title: e.description, mode })}
                            onReactivate={() => reactivate('expense', e.id)} />
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
            </div>
          ))}
          {/* Totais */}
          {expenses.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {[
                { label: 'Despesas do mês', value: despesaTotal, color: 'text-foreground' },
                { label: 'Despesas pagas', value: despesaPaga, color: 'text-success' },
                { label: 'Despesas pendentes', value: despesaPendente, color: 'text-warning' },
                { label: 'Pró-labore (pago)', value: proPago, color: 'text-ink' },
              ].map(({ label, value, color }) => (
                <div key={label} className="bg-surface rounded-2xl p-4 shadow-card">
                  <p className="text-xs text-muted-foreground mb-2">{label}</p>
                  <p className={`text-lg font-semibold ${color}`}>{formatBRL(value)}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── Tab: Vencimentos ──────────────────────────────────────────────── */}
      {tab === 'vencimentos' && (
        <div className="space-y-4">
          <p className="text-xs text-muted-foreground">Cobranças e despesas com vencimento nos próximos 14 dias</p>

          {vencimentosCharges.length === 0 && vencimentosExp.length === 0 && (
            <div className="bg-surface rounded-2xl flex items-center justify-center h-40 text-sm text-muted-foreground shadow-card">
              <div className="flex flex-col items-center gap-2">
                <Clock size={24} className="opacity-30" />
                Nenhum vencimento nos próximos 14 dias
              </div>
            </div>
          )}

          {vencimentosCharges.length > 0 && (
            <div className="bg-surface rounded-2xl overflow-hidden shadow-card">
              <div className="px-5 py-3 border-b border-line flex items-center gap-2">
                <ArrowUpCircle size={13} className="text-success" />
                <span className="text-xs font-medium text-success">Receitas a receber</span>
              </div>
              <div className="divide-y divide-line">
                {vencimentosCharges.map(c => (
                  <div key={c.id} className="px-5 py-3 flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium">{c.clients?.name ?? '—'}</p>
                      <p className="text-xs text-muted-foreground">{c.description}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-medium">{formatBRL(effAmount(c))}</p>
                      <p className="text-xs text-muted-foreground">{formatDate(c.due_date)}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {vencimentosExp.length > 0 && (
            <div className="bg-surface rounded-2xl overflow-hidden shadow-card">
              <div className="px-5 py-3 border-b border-line flex items-center gap-2">
                <ArrowDownCircle size={13} className="text-danger" />
                <span className="text-xs font-medium text-danger">Despesas a pagar</span>
              </div>
              <div className="divide-y divide-line">
                {vencimentosExp.map(e => {
                  const catInfo = EXPENSE_CATEGORIES[e.category] ?? EXPENSE_CATEGORIES.outro
                  return (
                    <div key={e.id} className="px-5 py-3 flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium">{e.description}</p>
                        <span className="text-[11px] px-1.5 py-0.5 rounded-full" style={{ background: alpha(catInfo.color, '20'), color: catInfo.color }}>{catInfo.label}</span>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-medium">{formatBRL(effAmount(e))}</p>
                        <p className="text-xs text-muted-foreground">{formatDate(e.due_date)}</p>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modals */}
      {showNewCharge && (
        <NewChargeModal onClose={() => setShowNewCharge(false)} onCreated={() => { setShowNewCharge(false); load() }} defaultMonth={monthStr} defaultUnit={unitFilter === 'tudo' ? undefined : unitFilter} />
      )}
      {holdTarget && (
        <HoldDialog mode={holdTarget.mode} title={holdTarget.title} initialValue={holdTarget.initial} onClose={() => setHoldTarget(null)} onConfirm={saveHold} />
      )}

      {editingCharge && (
        <NewChargeModal initial={editingCharge} onClose={() => setEditingCharge(null)} onCreated={() => { setEditingCharge(null); load() }} />
      )}
      {confirmDeleteCharge && (
        <DeleteChargeModal charge={confirmDeleteCharge} onClose={() => setConfirmDeleteCharge(null)} onDeleted={() => { setConfirmDeleteCharge(null); load() }} />
      )}
      {showNewExpense && (
        <ExpenseModal onClose={() => setShowNewExpense(false)} onSaved={() => { setShowNewExpense(false); load() }} defaultUnit={unitFilter === 'tudo' ? undefined : unitFilter} />
      )}
      {repeatingExpense && (
        <ExpenseModal prefill={repeatingExpense} onClose={() => setRepeatingExpense(null)} onSaved={() => { setRepeatingExpense(null); load() }} />
      )}
      {editingExpense && (
        <ExpenseModal initial={editingExpense} onClose={() => setEditingExpense(null)} onSaved={() => { setEditingExpense(null); load() }} />
      )}
      {payingCharge && (
        <PayChargeModal charge={payingCharge} onClose={() => setPayingCharge(null)} onPaid={() => { setPayingCharge(null); load() }} />
      )}
      {whatsAppCharge && (
        <WhatsAppModal charge={whatsAppCharge} onClose={() => setWhatsAppCharge(null)} />
      )}
    </div>
  )
}
