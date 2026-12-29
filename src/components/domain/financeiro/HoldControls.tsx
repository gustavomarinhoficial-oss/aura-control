'use client'

// Em espera / anulado / valor real — peças usadas nas listas do Financeiro (OWL e FDMC).
import { useState } from 'react'
import { PauseCircle, Ban, RotateCcw, X } from 'lucide-react'
import { formatBRL } from '@/lib/utils/format'
import { hasActual, type HoldFields } from '@/lib/finance/hold'

export type FinStatus = 'pendente' | 'atrasado' | 'pago' | 'em_espera' | 'anulado' | 'encerrado'
export type StatusFilterValue = 'todos' | 'pendente' | 'atrasado' | 'pago' | 'em_espera' | 'anulado'

export const STATUS_STYLE: Record<FinStatus, { label: string; cls: string }> = {
  pago: { label: 'Pago', cls: 'text-success bg-success/10' },
  pendente: { label: 'Pendente', cls: 'text-muted-foreground bg-surface-3' },
  atrasado: { label: 'Atrasado', cls: 'text-danger bg-danger/10' },
  em_espera: { label: 'Em espera', cls: 'text-warning bg-warning/10' },
  anulado: { label: 'Anulado', cls: 'text-muted-foreground bg-surface-3 line-through' },
  encerrado: { label: 'Encerrado', cls: 'text-muted-foreground/50 bg-surface-3' },
}

const FILTERS: [StatusFilterValue, string][] = [
  ['todos', 'Todos'], ['pendente', 'Pendentes'], ['atrasado', 'Atrasados'], ['pago', 'Pagos'], ['em_espera', 'Em espera'], ['anulado', 'Anulados'],
]

export function StatusFilter({ value, onChange, counts }: { value: StatusFilterValue; onChange: (v: StatusFilterValue) => void; counts?: Partial<Record<StatusFilterValue, number>> }) {
  return (
    <div className="flex gap-1 bg-surface border border-line rounded-lg p-1 w-full sm:w-fit overflow-x-auto no-scrollbar">
      {FILTERS.map(([k, lbl]) => (
        <button key={k} type="button" onClick={() => onChange(k)}
          className={`px-3 py-2 sm:py-2 text-caption font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${value === k ? 'bg-surface-3 text-foreground' : 'text-muted-foreground hover:text-foreground'}`}>
          {lbl}{counts?.[k] ? <span className="ml-1 opacity-60">{counts[k]}</span> : null}
        </button>
      ))}
    </div>
  )
}

export function StatusChip({ status }: { status: FinStatus }) {
  const s = STATUS_STYLE[status]
  return <span className={`text-caption font-medium px-2 py-1 rounded-full whitespace-nowrap ${s.cls}`}>{s.label}</span>
}

/** Motivo de estar em espera / anulado, mostrado embaixo do lançamento. */
export function HoldReason({ row }: { row: { hold_status?: string | null; hold_reason?: string | null } }) {
  if (!row.hold_status || !row.hold_reason) return null
  return (
    <p className={`text-caption ${row.hold_status === 'em_espera' ? 'text-warning' : 'text-muted-foreground'}`}>
      {row.hold_status === 'em_espera' ? 'Em espera' : 'Anulado'}: {row.hold_reason}
    </p>
  )
}

/** Duas colunas: valor previsto e valor real (toque no real para definir/alterar). */
export function AmountColumns({ row, onEditActual, struck }: { row: HoldFields; onEditActual?: () => void; struck?: boolean }) {
  const real = hasActual(row)
  return (
    <div className={`flex items-start gap-3 justify-end ${struck ? 'opacity-50 line-through' : ''}`}>
      <div className="text-right">
        <p className="text-caption text-muted-foreground leading-none mb-1">Previsto</p>
        <p className={`text-body font-semibold ${real ? 'text-muted-foreground' : ''}`}>{formatBRL(Number(row.amount))}</p>
      </div>
      <button type="button" onClick={onEditActual} disabled={!onEditActual} className="text-right group/real" title="Valor real (opcional): quando preenchido, os totais usam ele">
        <p className="text-caption text-muted-foreground leading-none mb-1">Real</p>
        <p className={`text-body font-semibold ${real ? 'text-foreground' : 'text-muted-foreground/50 group-hover/real:text-muted-foreground'}`}>{real ? formatBRL(Number(row.actual_amount)) : '—'}</p>
      </button>
    </div>
  )
}

/** Botões Colocar em espera / Anular / Reativar. */
export function HoldButtons({ row, paid, onHold, onReactivate }: {
  row: { hold_status?: string | null }
  paid: boolean
  onHold: (status: 'em_espera' | 'anulado') => void
  onReactivate: () => void
}) {
  const btn = 'flex items-center gap-1 text-caption px-3 py-2 sm:py-2 rounded-lg border transition-colors whitespace-nowrap'
  if (row.hold_status) {
    return (
      <button type="button" onClick={onReactivate} className={`${btn} border-line text-foreground hover:bg-surface-3`}>
        <RotateCcw size={12} /> Reativar
      </button>
    )
  }
  return (
    <>
      {!paid && (
        <button type="button" onClick={() => onHold('em_espera')} title="Colocar em espera" className={`${btn} border-warning/30 text-warning hover:bg-warning/10`}>
          <PauseCircle size={12} /><span className="hidden sm:inline">Colocar em espera</span><span className="sm:hidden">Espera</span>
        </button>
      )}
      <button type="button" onClick={() => onHold('anulado')} title="Anular" className={`${btn} border-line text-muted-foreground hover:text-foreground`}>
        <Ban size={12} /> Anular
      </button>
    </>
  )
}

/** Janela para informar o motivo (em espera / anular) ou o valor real. */
export function HoldDialog({ mode, title, initialValue, onClose, onConfirm }: {
  mode: 'em_espera' | 'anulado' | 'valor_real'
  title: string
  initialValue?: string
  onClose: () => void
  onConfirm: (value: string) => Promise<string | null>
}) {
  const [value, setValue] = useState(initialValue ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const isActual = mode === 'valor_real'
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!isActual && !value.trim()) return setError('Informe o motivo.')
    setSaving(true)
    const err = await onConfirm(value.trim())
    setSaving(false)
    if (err) setError(err)
  }
  const heading = mode === 'em_espera' ? 'Colocar em espera' : mode === 'anulado' ? 'Anular lançamento' : 'Valor real'
  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-end sm:items-center justify-center sm:p-4 backdrop-blur-sm" onClick={onClose}>
      <form onSubmit={submit} onClick={e => e.stopPropagation()}
        className="bg-surface border border-line rounded-t-2xl sm:rounded-xl w-full max-w-sm p-5 space-y-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-body font-semibold">{heading}</h2>
            <p className="text-caption text-muted-foreground truncate mt-1">{title}</p>
          </div>
          <button type="button" onClick={onClose} className="text-muted-foreground hover:text-foreground p-1 -m-1"><X size={16} /></button>
        </div>
        <p className="text-caption text-muted-foreground">
          {mode === 'em_espera' && 'Não conta como atrasado e sai do a pagar/receber e do previsto. Aparece à parte em "Em espera".'}
          {mode === 'anulado' && 'Sai de todos os totais, mas continua aqui no histórico com o motivo. Dá para reativar depois.'}
          {mode === 'valor_real' && 'Quando preenchido, os totais usam o valor real no lugar do previsto. Deixe vazio para voltar ao previsto.'}
        </p>
        {isActual ? (
          <input autoFocus inputMode="decimal" value={value} onChange={e => setValue(e.target.value)} placeholder="Ex: 1.250,00"
            className="w-full bg-canvas border border-line rounded-lg px-3 py-3 text-body focus:outline-none focus:border-ink" />
        ) : (
          <textarea autoFocus rows={2} value={value} onChange={e => setValue(e.target.value)} placeholder="Motivo"
            className="w-full bg-canvas border border-line rounded-lg px-3 py-3 text-body focus:outline-none focus:border-ink resize-none" />
        )}
        {error && <p className="text-caption text-danger">{error}</p>}
        <div className="flex gap-2">
          <button type="button" onClick={onClose} className="flex-1 border border-line text-body py-3 rounded-lg hover:bg-surface-2">Cancelar</button>
          <button type="submit" disabled={saving} className="flex-1 bg-ink hover:bg-ink-hover text-on-ink text-body font-medium py-3 rounded-lg disabled:opacity-60">
            {saving ? 'Salvando...' : mode === 'anulado' ? 'Anular' : mode === 'em_espera' ? 'Colocar em espera' : 'Salvar'}
          </button>
        </div>
      </form>
    </div>
  )
}

/** Faixa do resumo: "Em espera: R$ X (N lançamentos)" e anulados. */
export function OnHoldSummary({ onHold, voided, onClick }: { onHold: { total: number; count: number }; voided: number; onClick?: () => void }) {
  if (onHold.count === 0 && voided === 0) return null
  return (
    <button type="button" onClick={onClick} className="w-full text-left flex flex-wrap items-center gap-x-4 gap-y-1 bg-surface border-warning/20 rounded-2xl px-4 py-3 text-body hover:bg-surface-2 transition-colors shadow-card">
      {onHold.count > 0 && (
        <span className="flex items-center gap-2">
          <PauseCircle size={14} className="text-warning" />
          Em espera: <span className="font-semibold text-warning">{formatBRL(onHold.total)}</span>
          <span className="text-muted-foreground">({onHold.count} lançamento{onHold.count !== 1 ? 's' : ''})</span>
        </span>
      )}
      {voided > 0 && (
        <span className="flex items-center gap-2 text-muted-foreground text-caption">
          <Ban size={12} /> {voided} anulado{voided !== 1 ? 's' : ''} (fora dos totais)
        </span>
      )}
    </button>
  )
}
