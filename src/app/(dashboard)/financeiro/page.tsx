'use client'

import { useEffect, useState, useCallback } from 'react'
import { formatBRL, formatDate } from '@/lib/utils/format'
import { getAgencyName } from '@/lib/utils/agencyName'
import {
  Plus, Check, MessageCircle,
  Copy, X, Trash2, ArrowUpCircle, ArrowDownCircle,
  Clock, AlertCircle, Edit2, Tag
, Film , Repeat, Zap } from 'lucide-react'
import { FreelancerPackages } from '@/components/domain/financeiro/FreelancerPackages'
import { NewChargeModal } from '@/components/domain/NewChargeModal'
import { effectiveChargeDue, effectiveExpenseDue } from '@/lib/finance/businessDay'
import { counts, effAmount, parseActual } from '@/lib/finance/hold'
import { StatusFilter, StatusChip, HoldReason, AmountColumns, HoldButtons, HoldDialog, type FinStatus, type StatusFilterValue } from '@/components/domain/financeiro/HoldControls'
import { MoneyInput } from '@/components/ui/MoneyInput'
import { EXPENSE_CATEGORIES } from '@/lib/finance/categories'
import { BigModal, bigSubmitCls, bigInputCls } from '@/components/ui/BigModal'
import { AssetsTab } from '@/components/domain/financeiro/AssetsTab'
import { MonthClosing } from '@/components/domain/financeiro/MonthClosing'
import { PaymentMode, EMPTY_PAYMENT, paymentPayload, type PaymentState } from '@/components/domain/financeiro/PaymentMode'
import { UnitPicker, UnitBadge } from '@/components/domain/financeiro/UnitPicker'
import { BUSINESS_UNITS, unitOf, type BusinessUnit } from '@/lib/finance/units'
import type { Charge } from '@/lib/supabase/types'
import { paymentDelay, delayLabel, delayColor, paidDay, officialDue, diffDays } from '@/lib/chargeTiming'
import { alpha } from '@/lib/utils'
import { useHideValues } from '@/lib/useHideValues'
import { Eye, EyeOff, Layers, Briefcase, Users, Clapperboard, LayoutGrid, CalendarClock, Landmark, ArrowUpRight } from 'lucide-react'
import { FinanceOverview, PERIODS, type Movement } from '@/components/domain/financeiro/FinanceOverview'
import { PageHeader } from '@/components/ui/kit'
import { HubSelect } from '@/components/ui/HubSelect'
import { expenseIcon, memberFor } from '@/lib/finance/expenseIcon'
import { FinanceRow, type RowAction } from '@/components/domain/financeiro/FinanceRow'
import { LedgerView } from '@/components/domain/financeiro/LedgerView'

import { ClientAvatar } from '@/components/domain/ClientAvatar'
import { useLogoColors } from '@/lib/logoColor'
import { hasActual } from '@/lib/finance/hold'
import { RotateCcw, PauseCircle, Ban } from 'lucide-react'

const STATUS_ACCENT: Record<string, string> = { pago: '#22c55e', pendente: '#8b5cf6', atrasado: '#ef4444', em_espera: '#f59e0b', anulado: '#6b7280', encerrado: '#6b7280' }

// ── tipos ──────────────────────────────────────────────────────────────────
type ChargeService = { active: boolean; contract_end?: string | null } | null
type ChargeWithStatus = Charge & { status: string; clients?: { name: string; phone?: string }; services?: ChargeService }

interface Expense {
  id: string
  member_id?: string | null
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


type TeamMember = { id: string; name: string; avatar_url?: string | null }
function MemberDot({ m, size }: { m: TeamMember; size: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return m.avatar_url ? <img src={m.avatar_url} alt="" className="rounded-full object-cover shrink-0" style={{ width: size, height: size }} />
    : <span className="rounded-full bg-surface-3 text-fg-2 flex items-center justify-center font-semibold shrink-0" style={{ width: size, height: size, fontSize: size * 0.4 }}>{m.name[0]}</span>
}

const EMPTY_EXPENSE = { description: '', amount: '', category: 'outro', due_date: '', recurrent: false, recurrence_end_date: '', notes: '', member_id: '' }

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
    <BigModal icon={Check} iconClass="text-success" title="Marcar como pago" subtitle={`${charge.clients?.name ?? ''} — ${charge.description} — ${formatBRL(Number(charge.amount))}`} width={640} onClose={onClose}
      footer={<button onClick={confirm} disabled={busy || !date} className={bigSubmitCls.replace('bg-ink text-on-ink', 'bg-success text-[#04120a]')}>{busy ? 'Salvando...' : 'Confirmar'}</button>}>
      <div className="space-y-5">
        <div>
          <label className="block text-caption font-semibold text-fg-2 mb-2">Dia em que o cliente pagou</label>
          <input type="date" value={date} onChange={e => setDate(e.target.value)}
            className={bigInputCls} />
        </div>
        <p className="text-body">
          Vencimento oficial: <span className="font-medium">{formatDate(official)}</span>
          {date && <> · <span style={{ color: delayColor(delay) }} className="font-medium">{delayLabel(delay)}</span></>}
        </p>
        <p className="text-caption text-muted-foreground">O vencimento continua sendo o do painel do cliente. O atraso fica salvo nessa cobrança.</p>
        {error && <p className="text-caption text-destructive">{error}</p>}
      </div>
    </BigModal>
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
          <h2 className="text-body font-semibold">Apagar cobrança</h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground transition-colors"><X size={16} /></button>
        </div>
        <p className="text-caption text-muted-foreground">{charge.clients?.name} — {charge.description} — {formatDate(charge.due_date)}</p>
        <p className="text-caption text-foreground">Essa cobrança é gerada automaticamente todo mês. O que você quer apagar?</p>
        {error && <p className="text-caption text-destructive">{error}</p>}
        <div className="space-y-2">
          <button onClick={deleteThisOnly} disabled={busy}
            className="w-full text-left border border-line hover:bg-surface-2 text-body px-4 py-3 rounded-lg transition-colors disabled:opacity-50">
            Apagar só esse mês
            <span className="block text-caption text-muted-foreground mt-1">Os próximos meses continuam sendo gerados normalmente.</span>
          </button>
          <button onClick={deleteAll} disabled={busy}
            className="w-full text-left border border-danger/30 hover:bg-danger/10 text-body text-danger px-4 py-3 rounded-lg transition-colors disabled:opacity-50">
            Apagar toda a recorrência
            <span className="block text-caption text-danger/70 mt-1">Apaga esse mês e os futuros, e nunca mais gera essa cobrança de novo.</span>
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
    <BigModal icon={MessageCircle} iconClass="text-[#25d366]" title="Mensagem de cobrança" subtitle={`${charge.clients?.name ?? 'Cliente'} — ${charge.description}`} width={640} onClose={onClose}
      footer={<>
        <button onClick={copyMsg} className={`h-12 md:h-11 px-6 rounded-full inline-flex items-center justify-center gap-2 text-body font-semibold transition-all ${copied ? 'bg-success/10 text-success ring-1 ring-success/40' : 'bg-surface shadow-card text-foreground hover:text-ink'}`}>
          {copied ? <><Check size={16} /> Copiado!</> : <><Copy size={16} /> Copiar</>}
        </button>
        <button onClick={openWA} className="flex-1 md:flex-none h-12 md:h-11 px-6 rounded-full inline-flex items-center justify-center gap-2 text-body font-semibold bg-[#25d366] hover:bg-success text-white transition-colors">
          <MessageCircle size={16} />{phone ? 'Abrir WhatsApp' : 'WhatsApp Web'}
        </button>
      </>}>
      <div className="space-y-5">
        {!pixKey && <div className="flex items-start gap-2 bg-warning/10 border border-warning/20 rounded-[14px] px-4 py-3"><span className="text-warning text-caption">⚠️ Chave PIX não configurada. Acesse <strong>Configurações</strong>.</span></div>}
        <div className="bg-surface shadow-card rounded-[18px] p-5"><pre className="text-body text-foreground whitespace-pre-wrap font-sans leading-relaxed">{msg}</pre></div>
        {!phone && <p className="text-caption text-muted-foreground text-center">Sem telefone cadastrado — WhatsApp abrirá sem destinatário.</p>}
      </div>
    </BigModal>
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
    member_id: initial.member_id ?? '',
  } : prefill ? {
    // "Repetir despesa": copia tudo, mas é um lançamento novo, de hoje e sem recorrência.
    description: prefill.description,
    amount: String(prefill.amount),
    category: prefill.category,
    due_date: new Date().toISOString().split('T')[0],
    recurrent: false,
    recurrence_end_date: '',
    notes: prefill.notes ?? '',
    member_id: prefill.member_id ?? '',
  } : { ...EMPTY_EXPENSE, due_date: new Date().toISOString().split('T')[0] })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [team, setTeam] = useState<TeamMember[]>([])
  useEffect(() => { fetch('/api/members').then(r => r.json()).then(d => { if (Array.isArray(d)) setTeam(d) }).catch(() => {}) }, [])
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
        ...(({ member_id, ...rest }) => ({ ...rest, ...(member_id || (initial && initial.member_id) ? { member_id: member_id || null } : {}) }))(form),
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
    <BigModal icon={ArrowUpRight} iconClass="text-danger" title={initial ? 'Editar despesa' : prefill ? 'Repetir despesa' : 'Nova despesa'} subtitle="Conta, salário, ferramenta, imposto ou qualquer saída." onClose={onClose}
      footer={<button onClick={save} disabled={saving} className={bigSubmitCls}><Check size={18} strokeWidth={2.4} />{saving ? 'Salvando...' : initial ? 'Salvar' : 'Lançar despesa'}</button>}>
        <div className="space-y-4">
          <UnitPicker value={unit} onChange={setUnit} />
          <div>
            <label className="block text-caption font-medium text-fg-2 mb-2">Descrição</label>
            <input value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
              placeholder="Ex: Pró-labore do sócio, Imposto DAS..."
              className={bigInputCls} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-caption font-medium text-fg-2 mb-2">Valor (R$)</label>
              <MoneyInput value={form.amount} onValueChange={v => setForm(f => ({ ...f, amount: v }))}
                className={bigInputCls} />
            </div>
            <div>
              <label className="block text-caption font-medium text-fg-2 mb-2">Vencimento</label>
              <input type="date" value={form.due_date} onChange={e => { const v = e.target.value; setForm(f => ({ ...f, due_date: v })); if (!paidTouched) setPaidDate(v) }}
                className={bigInputCls} />
            </div>
          </div>
          <div>
            <label className="block text-caption font-medium text-fg-2 mb-2">Categoria</label>
            <HubSelect value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))}
              className={bigInputCls}>
              {Object.entries(EXPENSE_CATEGORIES).map(([k, v]) => (
                <option key={k} value={k}>{v.label}</option>
              ))}
            </HubSelect>
          </div>
          <div>
            <label className="block text-caption font-medium text-fg-2 mb-2">Pessoa (opcional) · custo ligado a alguém da equipe</label>
            <div className="flex flex-wrap gap-2">
              {team.map(m => {
                const on = form.member_id === m.id
                return (
                  <button key={m.id} type="button" onClick={() => setForm(f => ({ ...f, member_id: on ? '' : m.id }))}
                    className={`h-10 pl-1 pr-3 rounded-full inline-flex items-center gap-2 text-caption font-semibold border ${on ? 'bg-ink text-on-ink border-ink' : 'bg-surface-2 border-line text-fg-2 hover:text-ink'}`}>
                    <MemberDot m={m} size={32} />{m.name.split(' ')[0]}
                  </button>
                )
              })}
            </div>
          </div>
          {!initial && (
            <div className="rounded-lg border border-line p-3 space-y-2">
              <label className="flex items-center gap-2 text-body cursor-pointer">
                <input type="checkbox" checked={alreadyPaid} onChange={e => { setAlreadyPaid(e.target.checked); if (e.target.checked && !paidTouched) setPaidDate(form.due_date) }} className="accent-success" />
                Já está paga
              </label>
              {alreadyPaid && (
                <div>
                  <label className="block text-caption font-medium text-fg-2 mb-2">Data do pagamento</label>
                  <input type="date" value={paidDate} onChange={e => { setPaidDate(e.target.value); setPaidTouched(true) }}
                    className={bigInputCls} />
                </div>
              )}
            </div>
          )}
          <div>
            <label className="block text-caption font-medium text-fg-2 mb-2">Observações (opcional)</label>
            <input value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
              placeholder="Referência, número NF..."
              className={bigInputCls} />
          </div>
          {isRecurringEdit ? (
            <div className="space-y-2">
              {initial!.installments_total ? (
                <p className="text-caption text-info flex items-center gap-2">
                  <Tag size={11} />Parcela {initial!.installment_number}/{initial!.installments_total} — as outras parcelas seguem vinculadas.
                </p>
              ) : initial!.recurrence_end_date ? (
                <p className="text-caption text-warning flex items-center gap-2">
                  <Tag size={11} />Recorrência encerra a partir de {formatDate(initial!.recurrence_end_date)}.
                </p>
              ) : (
                <p className="text-caption text-muted-foreground flex items-center gap-2">
                  <Tag size={11} />Despesa recorrente — as parcelas futuras seguem vinculadas.
                </p>
              )}
              {!stopping ? (
                <button type="button" onClick={() => setStopping(true)} className="text-caption text-danger hover:underline">
                  {initial!.installments_total ? 'Cancelar as parcelas restantes' : initial!.recurrence_end_date ? 'Mudar o fim da recorrência' : 'Encerrar recorrência'}
                </button>
              ) : (
                <div className="bg-danger/10 border border-danger/20 rounded-lg p-3 space-y-2">
                  <p className="text-caption text-foreground">{initial!.recurrence_end_date ? 'Até quando essa despesa se repete? Pode adiantar ou estender.' : 'A partir de qual mês parar de gerar essa despesa?'}</p>
                  <input type="date" value={stopFrom} onChange={e => setStopFrom(e.target.value)}
                    className="w-full bg-canvas border border-line rounded-lg px-3 py-2 text-body focus:outline-none focus:border-danger transition-colors" />
                  <p className="text-caption text-muted-foreground">O último mês gerado é o anterior a essa data: os não pagos a partir dela saem, e se a data for mais pra frente os meses que faltam voltam. O Hub mostra até 3 meses à frente e cria os seguintes conforme o tempo passa.</p>
                  <div className="flex gap-2 pt-1">
                    <button type="button" onClick={() => setStopping(false)} className="flex-1 border border-line text-caption py-2 rounded-lg hover:bg-surface-2 transition-colors">Cancelar</button>
                    <button type="button" onClick={stopRecurrence} disabled={stopSaving}
                      className="flex-1 bg-danger hover:bg-danger text-white text-caption py-2 rounded-lg transition-colors disabled:opacity-60 font-medium">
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
              inputCls={bigInputCls}
            />
          ) : (
            <div className="space-y-2">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={form.recurrent} onChange={e => setForm(f => ({ ...f, recurrent: e.target.checked }))}
                  className="w-4 h-4 accent-ink" />
                <span className="text-body">Despesa recorrente (mensal)</span>
              </label>
              {form.recurrent && (
                <div className="pl-6">
                  <label className="block text-caption font-medium text-fg-2 mb-2">Repetir até quando? (opcional)</label>
                  <input type="date" value={form.recurrence_end_date}
                    onChange={e => setForm(f => ({ ...f, recurrence_end_date: e.target.value }))}
                    className={bigInputCls} />
                  <p className="text-caption text-muted-foreground mt-1">Ex: despesa por 6 meses — coloque a data do último mês. Deixe em branco pra repetir sem prazo.</p>
                </div>
              )}
            </div>
          )}
          {dateChanged && (
            <div className="bg-ink/10 border border-ink/20 rounded-lg p-3 space-y-3">
              <p className="text-caption text-foreground">A data mudou. Vale pra quais meses?</p>
              <label className="flex items-start gap-2 text-body cursor-pointer">
                <input type="radio" checked={moveForward} onChange={() => setMoveForward(true)} className="mt-1 accent-ink" />
                <span>Esta e os próximos meses<span className="block text-caption text-muted-foreground">Os próximos vencimentos ainda não pagos passam pro dia {Number(form.due_date.slice(8, 10))}.</span></span>
              </label>
              <label className="flex items-start gap-2 text-body cursor-pointer">
                <input type="radio" checked={!moveForward} onChange={() => setMoveForward(false)} className="mt-1 accent-ink" />
                <span>Só esta despesa<span className="block text-caption text-muted-foreground">Os outros meses continuam no dia de antes.</span></span>
              </label>
            </div>
          )}
          {isRecurringEdit && amountChanged && (
            <div className="bg-ink/10 border border-ink/20 rounded-lg p-3 space-y-3">
              <p className="text-caption text-foreground">O valor mudou. Vale pra quais meses?</p>
              <label className="flex items-start gap-2 text-body cursor-pointer">
                <input type="radio" checked={!applyForward} onChange={() => setApplyForward(false)} className="mt-1 accent-ink" />
                <span>Só esta despesa<span className="block text-caption text-muted-foreground">Os outros meses continuam com o valor de antes.</span></span>
              </label>
              <label className="flex items-start gap-2 text-body cursor-pointer">
                <input type="radio" checked={applyForward} onChange={() => setApplyForward(true)} className="mt-1 accent-ink" />
                <span>Esta e os próximos meses<span className="block text-caption text-muted-foreground">Reajuste: atualiza as parcelas futuras ainda não pagas.</span></span>
              </label>
              {applyForward && (
                <div>
                  <label className="block text-caption text-muted-foreground mb-1">A partir de</label>
                  <input type="date" value={effectiveDate} onChange={e => setEffectiveDate(e.target.value)}
                    className={bigInputCls} />
                </div>
              )}
            </div>
          )}
        </div>

        {error && <p className="text-caption text-danger flex items-center gap-1 mt-3"><AlertCircle size={12} />{error}</p>}
    </BigModal>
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
  const [team, setTeam] = useState<TeamMember[]>([])
  useEffect(() => { fetch("/api/members").then(r => r.json()).then(d => { if (Array.isArray(d)) setTeam(d) }).catch(() => {}) }, [])
  // Pacotes de freelancer ficam em stand-by até alguém ativar (fica lembrado neste navegador)
  const [pkgsOn, setPkgsOn] = useState(false)
  useEffect(() => { try { setPkgsOn(localStorage.getItem('aura_freelancer_pkgs') === 'on') } catch {} }, [])
  const togglePkgs = (on: boolean) => { setPkgsOn(on); try { localStorage.setItem('aura_freelancer_pkgs', on ? 'on' : 'off') } catch {} }
  // Em espera e anulados ficam fora de todos os totais (aparecem só na lista e no resumo "Em espera")

  // Frente: "tudo" = a OWL inteira; ou só OWL Brands / Creators / Films, como se fosse uma empresa à parte
  const [unitFilter, setUnitFilter] = useState<'tudo' | BusinessUnit>('tudo')
  const charges = unitFilter === 'tudo' ? allCharges : allCharges.filter(c => unitOf(c) === unitFilter)
  const expensesShown = unitFilter === 'tudo' ? allExpensesRaw : allExpensesRaw.filter(e => unitOf(e) === unitFilter)
  const expenses = expensesShown.filter(counts)
  const [statusFilter, setStatusFilter] = useState<StatusFilterValue>('todos')
  const [finSearch, setFinSearch] = useState('')
  const [sortAsc, setSortAsc] = useState(false)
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


  const load = useCallback(async () => {
    setLoading(true)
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

  // Período dos gráficos (3, 6 ou 12 meses); busca o dobro para comparar com o período anterior
  const [period, setPeriodState] = useState('6')
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    try { const v = localStorage.getItem('fin-period'); if (v && PERIODS.some(p => p.value === v)) setPeriodState(v) } catch {}
  }, [])
  function setPeriod(v: string) { setPeriodState(v); try { localStorage.setItem('fin-period', v) } catch {} }
  useEffect(() => {
    const unit = unitFilter === 'tudo' ? '' : `&unit=${unitFilter}`
    fetch(`/api/financeiro/historico?months=${Math.min(24, Number(period) * 2)}${unit}`).then(r => r.json()).then(d => setHistorico(Array.isArray(d) ? d : [])).catch(() => {})
  }, [period, unitFilter])

  // Saldo da Reserva OWL (aparece no atalho)
  const [reserve, setReserve] = useState<number | null>(null)
  useEffect(() => {
    fetch('/api/cash-movements').then(r => r.json()).then(d => { if (Array.isArray(d)) setReserve(d.reduce((s: number, m: { amount: number }) => s + Number(m.amount), 0)) }).catch(() => {})
  }, [])

  // ── cálculos de receita ──────────────────────────────────────────────────
  const withStatus = charges.map(c => ({ ...c, status: resolveStatus(c) }))
  const logoColors = useLogoColors(charges.map(c => (c.clients as { logo_url?: string | null } | undefined)?.logo_url))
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

  // ── próximos vencimentos (14 dias) ───────────────────────────────────────
  const hoje = todayBRT()
  const limite = new Date(today.getTime() + 14 * 86400000).toISOString().split('T')[0]
  const vencimentosCharges = withStatus.filter(c => !c.paid_at && c.due_date >= hoje && c.due_date <= limite && !['encerrado', 'em_espera', 'anulado'].includes(c.status))
  const vencimentosExp = expenses.filter(e => !e.paid_at && e.due_date >= hoje && e.due_date <= limite)

  // ── em espera / anulados / filtro de status ──────────────────────────────
  const expShownStatus = expensesShown.map(e => ({ ...e, status: expenseStatus(e, hoje) }))
  const passFilter = (st: string) => statusFilter === 'todos' || st === statusFilter
  const fq = finSearch.trim().toLowerCase()
  const byDue = (a: { due_date: string }, b: { due_date: string }) => sortAsc ? a.due_date.localeCompare(b.due_date) : b.due_date.localeCompare(a.due_date)
  const chargesListed = withStatus.filter(c => passFilter(c.status) && (!fq || `${c.clients?.name ?? ''} ${c.description ?? ''}`.toLowerCase().includes(fq))).sort(byDue)
  const expListed = expShownStatus.filter(e => passFilter(e.status) && (!fq || `${e.description ?? ''} ${e.notes ?? ''}`.toLowerCase().includes(fq))).sort(byDue)
  const groupOf = (cat: string) => (cat === 'prolabore' ? 'Pró-labore' : cat === 'reinvestimento' ? 'Reinvestimento' : cat === 'aplicacao' ? 'Aplicações / aportes' : 'Despesas')
  const expGroups = ['Despesas', 'Pró-labore', 'Reinvestimento', 'Aplicações / aportes'].map(title => ({ title, list: expListed.filter(e => groupOf(e.category) === title) }))
  const countBy = (st: StatusFilterValue, list: { status: string }[]) => (st === 'todos' ? list.length : list.filter(x => x.status === st).length)
  const chargeCounts = Object.fromEntries((['todos', 'pendente', 'atrasado', 'pago', 'em_espera', 'anulado'] as StatusFilterValue[]).map(k => [k, countBy(k, withStatus)]))
  const expCounts = Object.fromEntries((['todos', 'pendente', 'atrasado', 'pago', 'em_espera', 'anulado'] as StatusFilterValue[]).map(k => [k, countBy(k, expShownStatus)]))

  // ── painéis de Receitas / Despesas ───────────────────────────────────────
  const ledger = tab === 'receitas' || tab === 'despesas'
  const in7 = new Date(today.getTime() + 7 * 86400000).toISOString().split('T')[0]
  const ledgerKpi = (list: { status: string; paid_at?: string | null; due_date: string; amount: number | string; actual_amount?: number | string | null }[]) => {
    const live = list.filter(x => x.status !== 'anulado' && x.status !== 'encerrado')
    const v = (x: (typeof list)[number]) => effAmount(x as Parameters<typeof effAmount>[0])
    return {
      total: live.reduce((a, x) => a + v(x), 0),
      paid: live.filter(x => x.status === 'pago').reduce((a, x) => a + v(x), 0),
      open: live.filter(x => x.status === 'pendente' || x.status === 'atrasado').reduce((a, x) => a + v(x), 0),
      upcoming: live.filter(x => x.status !== 'pago' && x.status !== 'em_espera' && x.due_date >= hoje && x.due_date <= in7).length,
    }
  }
  const goLedger = (t: 'receitas' | 'despesas') => { setTab(t); setStatusFilter('todos'); setFinSearch(''); window.scrollTo({ top: 0, behavior: 'smooth' }) }
  const unitChip = unitFilter !== 'tudo' ? (
    <button onClick={() => setUnitFilter('tudo')} title="Mostrar todas as frentes" className="h-9 px-3 rounded-full bg-surface-2 text-caption font-medium inline-flex items-center gap-1">
      {BUSINESS_UNITS[unitFilter as BusinessUnit].label} <X size={12} />
    </button>
  ) : null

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

  // ── principais movimentações do mês (o que já entrou e saiu) ────────────
  const movements: Movement[] = [
    ...withStatus.filter(c => c.paid_at && c.status === 'pago').map(c => ({ id: `c-${c.id}`, title: `${c.clients?.name ?? 'Receita'}${c.description ? ` · ${c.description}` : ''}`, sub: 'Receita', amount: effAmount(c), kind: 'in' as const, date: String(c.paid_at) })),
    ...expenses.filter(e => e.paid_at).map(e => ({ id: `e-${e.id}`, title: e.description, sub: (EXPENSE_CATEGORIES[e.category] ?? EXPENSE_CATEGORIES.outro).label.replace(/ \(.*\)$/, ''), amount: effAmount(e), kind: 'out' as const, date: String(e.paid_at) })),
  ].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5)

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
    <div className="space-y-6">

      {!ledger && <>
      <PageHeader title="Financeiro" subtitle="Gestão financeira completa da OWL." actions={
        <button onClick={toggleHide} aria-label={hideValues ? 'Mostrar valores' : 'Ocultar valores'} title={hideValues ? 'Mostrar valores' : 'Ocultar valores'}
          className="h-9 md:h-10 px-4 rounded-full bg-surface shadow-card flex items-center gap-2 text-caption font-semibold text-fg-2 hover:text-ink">
          {hideValues ? <EyeOff size={15} /> : <Eye size={15} />} {hideValues ? 'Mostrar valores' : 'Ocultar valores'}
        </button>
      } />

      {/* Frentes de negócio */}
      <div className="grid grid-cols-4 gap-1 bg-surface rounded-[18px] shadow-card p-1">
        {([
          ['tudo', 'OWL (Geral)', 'Geral', Layers],
          ['brands', BUSINESS_UNITS.brands.label, BUSINESS_UNITS.brands.short, Briefcase],
          ['creators', BUSINESS_UNITS.creators.label, BUSINESS_UNITS.creators.short, Users],
          ['films', BUSINESS_UNITS.films.label, BUSINESS_UNITS.films.short, Clapperboard],
        ] as const).map(([key, lbl, short, Icon]) => {
          return (
            <button key={key} onClick={() => setUnitFilter(key)}
              className={`min-w-0 flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 rounded-[14px] px-2 sm:px-3 py-2 sm:py-3 transition-colors ${unitFilter === key ? 'bg-surface-3 text-ink shadow-sm' : 'text-muted-foreground hover:text-ink'}`}>
              <Icon size={15} className="shrink-0" />
              <span className="text-caption sm:text-body font-semibold truncate max-w-full"><span className="sm:hidden">{short}</span><span className="hidden sm:inline">{lbl}</span></span>
            </button>
          )
        })}
      </div>

      <FinanceOverview
        monthStr={monthStr} monthName={monthName} onPrevMonth={prevMonth} onNextMonth={nextMonth}
        period={period} onPeriod={setPeriod} hist={historico}
        kpi={{
          sobra: sobraPrevista, sobraHoje: sobraAposPro, faturamento: receita, aReceber: aReceber + inadimplente,
          despesa: despesaTotal, despesaPendente, lucro, margem: margemLucro, margemPro: margemAposPro,
          pro: proTotal, proPendente, inad: inadimplente, inadCount: withStatus.filter(c => c.status === 'atrasado').length,
        }}
        categories={byCategory.map(([cat, value]) => ({ key: cat, value, label: (EXPENSE_CATEGORIES[cat] ?? EXPENSE_CATEGORIES.outro).label.replace(/ \(.*\)$/, ''), color: (EXPENSE_CATEGORIES[cat] ?? EXPENSE_CATEGORIES.outro).color }))}
        movements={movements}
        reserve={reserve}
        hideValues={hideValues} onToggleHide={toggleHide}
        onLaunch={kind => goLedger(kind === 'receita' ? 'receitas' : 'despesas')}
        onGoTab={t => { setTab(t); setStatusFilter('todos'); document.getElementById('fin-tabs')?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }}
        onCashFlow={() => { setTab('vencimentos'); document.getElementById('fin-tabs')?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }}
      />



      {/* Tabs */}
      <div id="fin-tabs" className="scroll-mt-4 grid grid-cols-5 gap-1 bg-surface rounded-[18px] shadow-card p-1">
        {([['visao', 'Visão geral', 'Geral', LayoutGrid], ['receitas', 'Receitas', 'Receitas', ArrowDownCircle], ['despesas', 'Despesas', 'Despesas', ArrowUpCircle], ['vencimentos', 'Vencimentos', 'Vencer', CalendarClock], ['patrimonio', 'Patrimônio', 'Bens', Landmark]] as const).map(([k, lbl, short, Icon]) => (
          <button key={k} onClick={() => (k === 'receitas' || k === 'despesas' ? goLedger(k) : setTab(k))}
            className={`min-w-0 flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 rounded-[14px] px-1 sm:px-3 py-2 sm:py-3 transition-colors ${tab === k ? 'bg-surface-3 text-ink shadow-sm' : 'text-muted-foreground hover:text-ink'}`}>
            <Icon size={15} className="shrink-0" />
            <span className="text-caption sm:text-body font-semibold truncate max-w-full"><span className="sm:hidden">{short}</span><span className="hidden sm:inline">{lbl}</span></span>
          </button>
        ))}
      </div>
      </>}

      {/* ── Tab: Visão Geral ───────────────────────────────────────────────── */}
      {tab === 'visao' && (
        <div className="space-y-5">
          <MonthClosing
            monthName={monthName}
            revenue={{ real: receita, prev: withStatus.filter(c => !['encerrado', 'em_espera', 'anulado'].includes(c.status)).reduce((s, c) => s + effAmount(c), 0) }}
            items={expenses.filter(e => e.category !== 'aplicacao').map(e => ({ amount: effAmount(e), paid: !!e.paid_at, reinvest: e.category === 'reinvestimento' }))}
          />

          {/* Comparativo por mês */}
          {historico.length > 0 && (
            <div className="bg-surface rounded-2xl divide-y divide-line shadow-card">
              {historico.slice().reverse().map(h => (
                <div key={h.key} className="px-5 py-4 flex items-center gap-4">
                  <span className="text-body text-muted-foreground capitalize w-20">{h.label}</span>
                  <div className="flex-1 grid grid-cols-2 sm:grid-cols-5 gap-4 text-body">
                    <div>
                      <p className="text-caption text-muted-foreground mb-1">Receita</p>
                      <p className="font-medium text-success">{formatBRL(h.revenue)}</p>
                    </div>
                    <div>
                      <p className="text-caption text-muted-foreground mb-1">Despesas</p>
                      <p className="font-medium text-danger">{formatBRL(h.expenses)}</p>
                    </div>
                    <div>
                      <p className="text-caption text-muted-foreground mb-1">Pró-labore</p>
                      <p className="font-medium text-ink">{formatBRL(h.prolabore ?? 0)}</p>
                    </div>
                    <div>
                      <p className="text-caption text-muted-foreground mb-1">Reinvestimento</p>
                      <p className="font-medium text-[#38bdf8]">{formatBRL(h.reinvestimento ?? 0)}</p>
                    </div>
                    <div>
                      <p className="text-caption text-muted-foreground mb-1">Lucro</p>
                      <p className={`font-medium ${h.profit >= 0 ? 'text-ink' : 'text-danger'}`}>{formatBRL(h.profit)}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

        </div>
      )}

      {/* ── Tab: Receitas ─────────────────────────────────────────────────── */}
      {tab === 'receitas' && (
        <LedgerView icon={ArrowDownCircle} title="Lançamentos de Receitas" subtitle="Controle e acompanhamento das receitas da empresa."
          newLabel="Nova receita" onNew={() => setShowNewCharge(true)} onBack={() => setTab('visao')}
          kpi={ledgerKpi(withStatus)} kpiLabels={{ total: 'Receitas do mês', paid: 'Recebidas', open: 'A receber' }} status={statusFilter} onStatus={setStatusFilter} counts={chargeCounts}
          monthName={monthName} onPrev={prevMonth} onNext={nextMonth} chips={unitChip}
          search={finSearch} onSearch={setFinSearch} placeholder="Buscar receita..." sortAsc={sortAsc} onSort={() => setSortAsc(v => !v)} hide={hideValues}>
          {loading ? (
            <div className="flex items-center justify-center h-40"><div className="w-5 h-5 border-2 border-ink border-t-transparent rounded-full animate-spin" /></div>
          ) : chargesListed.length === 0 ? (
            <div className="flex items-center justify-center h-40 text-body text-muted-foreground">{withStatus.length === 0 ? 'Nenhuma receita neste mês' : 'Nada encontrado com esse filtro'}</div>
          ) : (
            <div>
              {chargesListed.map(c => {
                const name = c.clients?.name ?? (unitOf(c) !== 'brands' ? BUSINESS_UNITS[unitOf(c)].label : '—')
                const logo = (c.clients as { logo_url?: string | null } | undefined)?.logo_url ?? null
                const real = hasActual(c) ? Number(c.actual_amount) : c.paid_at ? Number(c.amount) : null
                const d = c.paid_at ? paymentDelay(c) : null
                const title = `${c.clients?.name ?? ''} — ${c.description}`
                const actions: RowAction[] = [
                  ...(!c.hold_status ? [c.paid_at
                    ? { label: 'Desfazer pagamento', icon: RotateCcw, onClick: () => markChargePaid(c.id, true), disabled: paying === c.id }
                    : { label: 'Marcar como pago', icon: Check, tone: 'success' as const, onClick: () => setPayingCharge(c as ChargeWithStatus), disabled: paying === c.id }] : []),
                  ...(!c.paid_at && !c.hold_status && c.status !== 'encerrado' ? [{ label: 'Cobrar no WhatsApp', icon: MessageCircle, tone: 'whatsapp' as const, onClick: () => setWhatsAppCharge(c as ChargeWithStatus) }] : []),
                  { label: 'Valor real', icon: Edit2, onClick: () => setHoldTarget({ kind: 'charge', id: c.id, title, mode: 'valor_real', initial: actualInitial(c) }) },
                  { label: 'Editar', icon: Edit2, onClick: () => setEditingCharge(c as ChargeWithStatus) },
                  ...(c.hold_status
                    ? [{ label: 'Reativar', icon: RotateCcw, onClick: () => reactivate('charge', c.id) }]
                    : [...(!c.paid_at ? [{ label: 'Colocar em espera', icon: PauseCircle, tone: 'warning' as const, onClick: () => setHoldTarget({ kind: 'charge', id: c.id, title, mode: 'em_espera' }) }] : []),
                       { label: 'Anular', icon: Ban, onClick: () => setHoldTarget({ kind: 'charge', id: c.id, title, mode: 'anulado' }) }]),
                  { label: 'Apagar', icon: Trash2, tone: 'danger', disabled: deletingCharge === c.id, onClick: () => { if (c.service_id) setConfirmDeleteCharge(c as ChargeWithStatus); else if (confirm('Apagar esta cobrança?')) deleteCharge(c.id) } },
                ]
                return (
                  <FinanceRow key={c.id} dim={c.status === 'anulado'}
                    accent={(logo && logoColors[logo]) || STATUS_ACCENT[c.status] || 'var(--ink)'}
                    avatar={<ClientAvatar name={name} logoUrl={logo} size={40} square />}
                    title={name}
                    category={<span className="text-caption px-3 py-1 rounded-full font-semibold whitespace-nowrap bg-surface-2 text-fg-2 inline-flex items-center gap-1">{c.service_id ? <><Repeat size={12} /> Mensalidade</> : <><Zap size={12} /> Avulso</>}</span>}
                    badge={unitFilter === 'tudo' && unitOf(c) !== 'brands' ? <UnitBadge unit={unitOf(c)} /> : undefined}
                    subtitle={c.description}
                    note={<>
                      {d !== null && c.paid_at && <p className="text-caption text-muted-foreground">Pago dia {formatDate(paidDay(c.paid_at))} · <span style={{ color: delayColor(d) }} className="font-medium">{delayLabel(d)}</span></p>}
                      <HoldReason row={c} />
                    </>}
                    due={c.due_date}
                    dueNote={c.original_due_date && c.original_due_date !== c.due_date ? <p className="text-caption text-warning">oficial {formatDate(c.original_due_date)}</p> : undefined}
                    amount={Number(c.amount)} actual={real}
                    onEditActual={() => setHoldTarget({ kind: 'charge', id: c.id, title, mode: 'valor_real', initial: actualInitial(c) })}
                    status={c.status as FinStatus} actions={actions} />
                )
              })}
            </div>
          )}
        </LedgerView>
      )}

      {tab === 'patrimonio' && <AssetsTab onChanged={load} />}

      {/* ── Tab: Despesas ─────────────────────────────────────────────────── */}
      {tab === 'despesas' && (
        <LedgerView icon={ArrowUpCircle} title="Lançamentos de Despesas" subtitle="Controle e acompanhamento das despesas da empresa."
          newLabel="Nova despesa" onNew={() => setShowNewExpense(true)} onBack={() => setTab('visao')}
          kpi={ledgerKpi(expShownStatus.filter(e => !['prolabore', 'aplicacao', 'reinvestimento'].includes(e.category)))} kpiLabels={{ total: 'Despesas do mês', paid: 'Pagas', open: 'A pagar', note: 'sem pró-labore, aplicações e reinvestimento' }} status={statusFilter} onStatus={setStatusFilter} counts={expCounts}
          monthName={monthName} onPrev={prevMonth} onNext={nextMonth} chips={unitChip}
          search={finSearch} onSearch={setFinSearch} placeholder="Buscar despesa..." sortAsc={sortAsc} onSort={() => setSortAsc(v => !v)} hide={hideValues}
          extra={!pkgsOn ? <button onClick={() => togglePkgs(true)} title="Mostrar os pacotes de freelancer" className="h-11 px-4 rounded-full bg-surface shadow-card text-caption font-medium text-fg-2 hover:text-ink inline-flex items-center gap-2"><Film size={15} /> <span className="hidden md:inline">Pacote de freelancer</span></button> : undefined}
          before={pkgsOn ? (
            <div className="relative">
              <FreelancerPackages onExpenseLaunched={load} />
              <button onClick={() => togglePkgs(false)} className="absolute right-[150px] top-5 h-8 px-3 rounded-full text-caption font-medium text-fg-2 hover:text-ink hover:bg-surface-2">Deixar em stand-by</button>
            </div>
          ) : undefined}>
            {expensesShown.length === 0 && !loading ? (
              <div className="flex flex-col items-center justify-center h-40 gap-3 text-body text-muted-foreground">
                <ArrowDownCircle size={24} className="opacity-30" />
                Nenhuma despesa neste mês
              </div>
            ) : expListed.length === 0 && !loading ? (
              <div className="flex items-center justify-center h-24 text-body text-muted-foreground">Nada encontrado com esse filtro</div>
            ) : (
              <div>
                {expGroups.filter(g => g.list.length > 0).map(group => (
                  <div key={group.title}>
                    <p className="text-caption font-semibold text-fg-2 px-5 py-2 bg-surface-2/40 border-t border-line">{group.title} <span className="text-muted-foreground font-normal">({group.list.length})</span></p>
                    {group.list.map(e => {
                      const catInfo = EXPENSE_CATEGORIES[e.category] ?? EXPENSE_CATEGORIES.outro
                      const CatIcon = expenseIcon(e.category, e.description)
                      const person = memberFor(e, team)
                      const isPaid = !!e.paid_at
                      const real = hasActual(e) ? Number(e.actual_amount) : isPaid ? Number(e.amount) : null
                      const actions: RowAction[] = [
                        ...(!e.hold_status ? [isPaid
                          ? { label: 'Desfazer pagamento', icon: RotateCcw, onClick: () => markExpensePaid(e.id, true), disabled: payingExp === e.id }
                          : { label: 'Marcar como pago', icon: Check, tone: 'success' as const, onClick: () => markExpensePaid(e.id, false), disabled: payingExp === e.id }] : []),
                        { label: 'Valor real', icon: Edit2, onClick: () => setHoldTarget({ kind: 'expense', id: e.id, title: e.description, mode: 'valor_real', initial: actualInitial(e) }) },
                        { label: 'Editar', icon: Edit2, onClick: () => setEditingExpense(e) },
                        { label: 'Repetir despesa', icon: Copy, onClick: () => setRepeatingExpense(e) },
                        ...(e.hold_status
                          ? [{ label: 'Reativar', icon: RotateCcw, onClick: () => reactivate('expense', e.id) }]
                          : [...(!isPaid ? [{ label: 'Colocar em espera', icon: PauseCircle, tone: 'warning' as const, onClick: () => setHoldTarget({ kind: 'expense', id: e.id, title: e.description, mode: 'em_espera' }) }] : []),
                             { label: 'Anular', icon: Ban, onClick: () => setHoldTarget({ kind: 'expense', id: e.id, title: e.description, mode: 'anulado' }) }]),
                        { label: 'Apagar', icon: Trash2, tone: 'danger', disabled: deletingExp === e.id, onClick: () => { if (confirm('Apagar esta despesa?')) deleteExpense(e.id) } },
                      ]
                      return (
                        <FinanceRow key={e.id} dim={e.status === 'anulado'}
                          accent={catInfo.color}
                          avatar={<span className="relative w-10 h-10 shrink-0">
                            {person
                              ? <MemberDot m={person} size={40} />
                              : <span className="w-10 h-10 rounded-[12px] flex items-center justify-center" style={{ background: alpha(catInfo.color, '22'), color: catInfo.color }}><CatIcon size={18} strokeWidth={1.8} /></span>}
                            {person && <span className="absolute -right-1 -bottom-1 w-5 h-5 rounded-full flex items-center justify-center border-2 border-surface" style={{ background: catInfo.color, color: '#0b0b0f' }}><CatIcon size={11} strokeWidth={2.2} /></span>}
                          </span>}
                          title={e.description}
                          category={<span className="text-caption px-3 py-1 rounded-full font-semibold whitespace-nowrap inline-flex items-center gap-1 max-w-full truncate" style={{ background: alpha(catInfo.color, '22'), color: catInfo.color }}><CatIcon size={12} strokeWidth={2} />{catInfo.label.split(' (')[0]}</span>}
                          badge={person ? <span className="text-caption px-2 py-1 rounded-full font-semibold whitespace-nowrap bg-surface-2 text-fg-2">{person.name.split(' ')[0]}</span> : undefined}
                          subtitle={[
                            e.installments_total ? `Parcela ${e.installment_number}/${e.installments_total}` : e.recurrent ? (e.recurrence_end_date ? `Recorrente até ${formatDate(e.recurrence_end_date)}` : 'Recorrente') : 'À vista',
                            unitFilter === 'tudo' && unitOf(e) !== 'brands' ? BUSINESS_UNITS[unitOf(e)].label : null,
                            e.notes,
                          ].filter(Boolean).join(' · ')}
                          note={<HoldReason row={e} />}
                          due={e.due_date}
                          amount={Number(e.amount)} actual={real}
                          onEditActual={() => setHoldTarget({ kind: 'expense', id: e.id, title: e.description, mode: 'valor_real', initial: actualInitial(e) })}
                          status={e.status} actions={actions} />
                      )
                    })}
                  </div>
                ))}
              </div>
            )}
        </LedgerView>
      )}

      {/* ── Tab: Vencimentos ──────────────────────────────────────────────── */}
      {tab === 'vencimentos' && (
        <div className="space-y-4">
          <p className="text-caption text-muted-foreground">Cobranças e despesas com vencimento nos próximos 14 dias</p>

          {vencimentosCharges.length === 0 && vencimentosExp.length === 0 && (
            <div className="bg-surface rounded-2xl flex items-center justify-center h-40 text-body text-muted-foreground shadow-card">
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
                <span className="text-caption font-medium text-success">Receitas a receber</span>
              </div>
              <div className="divide-y divide-line">
                {vencimentosCharges.map(c => (
                  <div key={c.id} className="px-5 py-3 flex items-center justify-between">
                    <div>
                      <p className="text-body font-medium">{c.clients?.name ?? '—'}</p>
                      <p className="text-caption text-muted-foreground">{c.description}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-body font-medium">{formatBRL(effAmount(c))}</p>
                      <p className="text-caption text-muted-foreground">{formatDate(c.due_date)}</p>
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
                <span className="text-caption font-medium text-danger">Despesas a pagar</span>
              </div>
              <div className="divide-y divide-line">
                {vencimentosExp.map(e => {
                  const catInfo = EXPENSE_CATEGORIES[e.category] ?? EXPENSE_CATEGORIES.outro
                  return (
                    <div key={e.id} className="px-5 py-3 flex items-center justify-between">
                      <div>
                        <p className="text-body font-medium">{e.description}</p>
                        <span className="text-caption px-2 py-1 rounded-full" style={{ background: alpha(catInfo.color, '20'), color: catInfo.color }}>{catInfo.label}</span>
                      </div>
                      <div className="text-right">
                        <p className="text-body font-medium">{formatBRL(effAmount(e))}</p>
                        <p className="text-caption text-muted-foreground">{formatDate(e.due_date)}</p>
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
