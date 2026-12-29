'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { CalendarDays, Check, Clock, AlertCircle, PauseCircle, Ban, Lock, MoreHorizontal, Search, SlidersHorizontal, ArrowUpDown, type LucideIcon } from 'lucide-react'
import { formatBRL, formatDate } from '@/lib/utils/format'
import type { FinStatus, StatusFilterValue } from './HoldControls'

const PILL: Record<FinStatus, { label: string; icon: LucideIcon; cls: string }> = {
  pago:      { label: 'Pago',      icon: Check,       cls: 'bg-success/15 text-success' },
  pendente:  { label: 'Pendente',  icon: Clock,       cls: 'bg-warning/15 text-warning' },
  atrasado:  { label: 'Atrasado',  icon: AlertCircle, cls: 'bg-danger/15 text-danger' },
  em_espera: { label: 'Em espera', icon: PauseCircle, cls: 'bg-warning/10 text-warning' },
  anulado:   { label: 'Anulado',   icon: Ban,         cls: 'bg-surface-3 text-muted-foreground' },
  encerrado: { label: 'Encerrado', icon: Lock,        cls: 'bg-surface-3 text-muted-foreground' },
}

export function StatusPill({ status }: { status: FinStatus }) {
  const p = PILL[status] ?? PILL.pendente
  return (
    <span className={`h-9 px-4 rounded-full text-body font-semibold inline-flex items-center gap-2 whitespace-nowrap ${p.cls}`}>
      <p.icon size={16} strokeWidth={2.2} />{p.label}
    </span>
  )
}

export interface RowAction { label: string; icon: LucideIcon; onClick: () => void; tone?: 'success' | 'danger' | 'whatsapp' | 'warning'; disabled?: boolean }

const TONE: Record<string, string> = { success: 'text-success', danger: 'text-danger', whatsapp: 'text-[#25d366]', warning: 'text-warning' }

function RowMenu({ actions }: { actions: RowAction[] }) {
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null)
  const btn = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!pos) return
    const close = () => setPos(null)
    window.addEventListener('scroll', close, true); window.addEventListener('resize', close)
    return () => { window.removeEventListener('scroll', close, true); window.removeEventListener('resize', close) }
  }, [pos])
  function toggle() {
    if (pos) return setPos(null)
    const r = btn.current!.getBoundingClientRect()
    setPos({ top: r.bottom + 8, right: window.innerWidth - r.right })
  }
  return (
    <>
      <button ref={btn} type="button" onClick={toggle} aria-label="Mais ações"
        className="w-10 h-10 rounded-full flex items-center justify-center text-fg-2 hover:text-ink hover:bg-surface-2 shrink-0">
        <MoreHorizontal size={20} />
      </button>
      {pos && createPortal(
        <div className="fixed inset-0 z-[60]" onClick={() => setPos(null)}>
          <div className="absolute glass border border-line rounded-[14px] p-2 min-w-[220px] shadow-float animate-in fade-in zoom-in-95 duration-100"
            style={{ top: Math.min(pos.top, window.innerHeight - 48 * actions.length - 24), right: pos.right }} onClick={e => e.stopPropagation()}>
            {actions.map(a => (
              <button key={a.label} type="button" disabled={a.disabled} onClick={() => { setPos(null); a.onClick() }}
                className={`w-full flex items-center gap-3 px-3 h-10 rounded-[10px] text-body text-left hover:bg-surface-2 disabled:opacity-40 ${a.tone ? TONE[a.tone] : ''}`}>
                <a.icon size={16} />{a.label}
              </button>
            ))}
          </div>
        </div>, document.body)}
    </>
  )
}

// Uma linha de lançamento: logo, nome, vencimento, previsto, real, status e menu "…"
export function FinanceRow({ accent, avatar, title, badge, subtitle, note, due, dueNote, amount, actual, onEditActual, status, actions, dim }: {
  accent: string; avatar: ReactNode; title: string; badge?: ReactNode; subtitle?: string | null; note?: ReactNode
  due: string | null; dueNote?: ReactNode; amount: number; actual: number | null; onEditActual?: () => void
  status: FinStatus; actions: RowAction[]; dim?: boolean
}) {
  const struck = status === 'anulado'
  return (
    <div className={`relative bg-surface-2/40 hover:bg-surface-2/70 rounded-[18px] border border-line overflow-hidden transition-colors ${dim ? 'opacity-60' : ''}`}>
      <span className="absolute left-0 top-0 bottom-0 w-1" style={{ background: accent }} />
      <div className="flex flex-col lg:flex-row lg:items-center gap-3 lg:gap-0 pl-5 pr-3 py-4">
        {/* quem */}
        <div className="flex items-center gap-4 min-w-0 lg:flex-1 lg:pr-4">
          {avatar}
          <div className="min-w-0">
            <p className="text-body md:text-title font-bold truncate flex items-center gap-2">{title}{badge}</p>
            {subtitle && <p className="text-body text-fg-2 truncate">{subtitle}</p>}
            {note}
          </div>
        </div>
        {/* números */}
        <div className="grid grid-cols-3 lg:flex lg:items-center gap-3 lg:gap-0 lg:divide-x lg:divide-line lg:border-l lg:border-line">
          <div className="flex items-center gap-3 lg:px-5 lg:w-[200px]">
            <CalendarDays size={20} strokeWidth={1.7} className="text-fg-2 hidden sm:block shrink-0" />
            <div className="min-w-0">
              <p className="text-caption text-muted-foreground">Vencimento</p>
              <p className="text-body font-semibold tabular-nums">{due ? formatDate(due) : '—'}</p>
              {dueNote}
            </div>
          </div>
          <div className={`lg:px-5 lg:w-[180px] ${struck ? 'line-through opacity-60' : ''}`}>
            <p className="text-caption text-muted-foreground">Previsto</p>
            <p className={`text-body md:text-title font-bold tabular-nums ${actual != null ? 'text-fg-2' : ''}`}>{formatBRL(amount)}</p>
          </div>
          <button type="button" onClick={onEditActual} disabled={!onEditActual} title="Valor real (opcional): quando preenchido, os totais usam ele"
            className={`text-left lg:px-5 lg:w-[180px] group/real ${struck ? 'line-through opacity-60' : ''}`}>
            <p className="text-caption text-muted-foreground">Real</p>
            <p className={`text-body md:text-title font-bold tabular-nums ${actual != null ? 'text-success' : 'text-fg-3 group-hover/real:text-fg-2'}`}>{actual != null ? formatBRL(actual) : '—'}</p>
          </button>
        </div>
        {/* status */}
        <div className="flex items-center justify-between lg:justify-end gap-2 lg:pl-5 lg:w-[200px]">
          <StatusPill status={status} />
          <RowMenu actions={actions} />
        </div>
      </div>
    </div>
  )
}

const FILTERS: [StatusFilterValue, string][] = [
  ['todos', 'Todos'], ['pendente', 'Pendentes'], ['atrasado', 'Atrasados'], ['pago', 'Pagos'], ['em_espera', 'Em espera'], ['anulado', 'Anulados'],
]

// Cabeçalho do cartão: ícone, título, quantidade, busca, filtro de status e ordem
export function FinanceListHeader({ icon: Icon, title, count, search, onSearch, placeholder, status, onStatus, counts, sortAsc, onSort, extra }: {
  icon: LucideIcon; title: string; count: number; search: string; onSearch: (v: string) => void; placeholder: string
  status: StatusFilterValue; onStatus: (v: StatusFilterValue) => void; counts?: Partial<Record<StatusFilterValue, number>>
  sortAsc: boolean; onSort: () => void; extra?: ReactNode
}) {
  const [open, setOpen] = useState(false)
  return (
    <div className="flex flex-col md:flex-row md:items-center gap-4 mb-5">
      <div className="flex items-center gap-4 min-w-0 flex-1">
        <span className="w-14 h-14 rounded-[16px] bg-ink/15 text-ink flex items-center justify-center shrink-0"><Icon size={26} strokeWidth={1.7} /></span>
        <div className="min-w-0">
          <p className="text-title md:text-display font-extrabold tracking-tight leading-tight">{title}</p>
          <p className="text-body text-muted-foreground">{count} lançamento{count === 1 ? '' : 's'} no período{status !== 'todos' ? ` · ${FILTERS.find(f => f[0] === status)?.[1].toLowerCase()}` : ''}</p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        {extra}
        <div className="relative flex-1 md:w-[300px]">
          <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          <input value={search} onChange={e => onSearch(e.target.value)} placeholder={placeholder}
            className="w-full h-12 rounded-full bg-surface-2/60 border border-line pl-12 pr-4 text-body placeholder:text-muted-foreground focus:outline-none focus:border-line-strong" />
        </div>
        <div className="relative">
          <button type="button" onClick={() => setOpen(o => !o)} aria-label="Filtrar por status" title="Filtrar por status"
            className={`w-12 h-12 rounded-[14px] border flex items-center justify-center ${status !== 'todos' ? 'border-ink bg-ink/15 text-ink' : 'border-line text-fg-2 hover:text-ink'}`}>
            <SlidersHorizontal size={18} />
          </button>
          {open && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
              <div className="absolute right-0 top-14 z-50 glass border border-line rounded-[14px] p-2 min-w-[200px] shadow-float">
                {FILTERS.map(([k, lbl]) => (
                  <button key={k} type="button" onClick={() => { onStatus(k); setOpen(false) }}
                    className={`w-full flex items-center justify-between gap-3 px-3 h-10 rounded-[10px] text-body hover:bg-surface-2 ${status === k ? 'font-semibold' : ''}`}>
                    <span className="flex items-center gap-2">{status === k ? <Check size={14} /> : <span className="w-3.5" />}{lbl}</span>
                    {counts?.[k] ? <span className="text-caption text-muted-foreground">{counts[k]}</span> : null}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
        <button type="button" onClick={onSort} aria-label="Inverter ordem" title={sortAsc ? 'Mais antigos primeiro' : 'Mais recentes primeiro'}
          className="w-12 h-12 rounded-[14px] border border-line flex items-center justify-center text-fg-2 hover:text-ink">
          <ArrowUpDown size={18} />
        </button>
      </div>
    </div>
  )
}
