'use client'

import { useState, type ReactNode } from 'react'
import { ArrowLeft, Layers, CheckCircle2, Clock, CalendarDays, ChevronLeft, ChevronRight, Search, SlidersHorizontal, ArrowUpDown, Plus, Check, X, type LucideIcon } from 'lucide-react'
import { formatBRL } from '@/lib/utils/format'
import type { StatusFilterValue } from './HoldControls'
import { FinanceTableHead } from './FinanceRow'

const TABS: [StatusFilterValue, string][] = [['todos', 'Todas'], ['pago', 'Pagas'], ['pendente', 'Em aberto'], ['atrasado', 'Atrasadas']]
const MORE: [StatusFilterValue, string][] = [['em_espera', 'Em espera'], ['anulado', 'Anuladas']]

// Painel próprio de Receitas ou Despesas: números do período, abas por status, mês, busca e a tabela
export function LedgerView({ icon: Icon, title, subtitle, newLabel, onNew, onBack, kpi, status, onStatus, counts, monthName, onPrev, onNext,
  search, onSearch, placeholder, sortAsc, onSort, hide, extra, chips, before, kpiLabels, children }: {
  icon: LucideIcon; title: string; subtitle: string; newLabel: string; onNew: () => void; onBack: () => void
  kpi: { total: number; paid: number; open: number; upcoming: number }
  status: StatusFilterValue; onStatus: (s: StatusFilterValue) => void; counts: Partial<Record<StatusFilterValue, number>>
  monthName: string; onPrev: () => void; onNext: () => void
  search: string; onSearch: (v: string) => void; placeholder: string; sortAsc: boolean; onSort: () => void
  hide?: boolean; extra?: ReactNode; chips?: ReactNode; before?: ReactNode; kpiLabels?: { total: string; paid: string; open: string; note?: string }; children: ReactNode
}) {
  const [more, setMore] = useState(false)
  const money = (v: number) => (hide ? 'R$ •••••' : formatBRL(v))
  const pct = (v: number) => (kpi.total > 0 ? `${Math.round((v / kpi.total) * 100)}%` : '0%')
  const cards = [
    { icon: Layers, color: 'var(--ink)', label: kpiLabels?.total ?? 'Total no período', value: money(kpi.total), sub: '' },
    { icon: CheckCircle2, color: '#22c55e', label: kpiLabels?.paid ?? 'Pagas', value: money(kpi.paid), sub: pct(kpi.paid) },
    { icon: Clock, color: '#f59e0b', label: kpiLabels?.open ?? 'Em aberto', value: money(kpi.open), sub: pct(kpi.open) },
    { icon: CalendarDays, color: '#a78bfa', label: 'Próximos vencimentos', value: String(kpi.upcoming), sub: 'até 7 dias' },
  ]
  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:gap-4">
        <div className="flex items-center gap-3 md:gap-4 min-w-0 flex-1">
          <button onClick={onBack} aria-label="Voltar ao Financeiro" title="Voltar ao Financeiro"
            className="w-10 h-10 rounded-full bg-surface shadow-card flex items-center justify-center text-fg-2 hover:text-ink shrink-0"><ArrowLeft size={18} /></button>
          <span className="hidden sm:flex w-12 h-12 md:w-14 md:h-14 rounded-[16px] bg-ink/15 text-ink items-center justify-center shrink-0"><Icon size={24} strokeWidth={1.7} /></span>
          <div className="min-w-0 flex-1">
            <p className="text-caption text-muted-foreground">Financeiro</p>
            <h1 className="text-title md:text-display font-extrabold tracking-tight leading-tight truncate">{title}</h1>
            <p className="hidden sm:block text-caption md:text-body text-muted-foreground">{subtitle}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {extra}
          <button onClick={onNew} className="flex-1 md:flex-none h-11 px-5 rounded-full bg-ink text-on-ink text-body font-semibold inline-flex items-center justify-center gap-2 shadow-card"><Plus size={18} /> {newLabel}</button>
        </div>
      </div>

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        {cards.map(c => (
          <div key={c.label} className="bg-surface rounded-[18px] md:rounded-[20px] shadow-card p-3 md:p-4 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 min-w-0">
            <span className="w-9 h-9 sm:w-11 sm:h-11 md:w-12 md:h-12 rounded-[12px] sm:rounded-[14px] flex items-center justify-center shrink-0" style={{ background: `color-mix(in srgb, ${c.color} 16%, transparent)`, color: c.color }}><c.icon size={20} strokeWidth={1.8} /></span>
            <div className="min-w-0">
              <p className="text-caption text-muted-foreground truncate">{c.label}</p>
              <p className="text-body sm:text-title font-extrabold tracking-tight tabular-nums truncate">{c.value} {c.sub && <span className="text-caption font-medium text-muted-foreground">{c.sub}</span>}</p>
            </div>
          </div>
        ))}
      </div>

      {kpiLabels?.note && <p className="text-caption text-muted-foreground -mt-2 px-1">Números {kpiLabels.note}.</p>}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1 bg-surface rounded-full shadow-card p-1 overflow-x-auto max-w-full" style={{ scrollbarWidth: 'none' }}>
          {TABS.map(([k, lbl]) => (
            <button key={k} onClick={() => onStatus(k)}
              className={`h-9 px-4 rounded-full text-caption md:text-body font-semibold whitespace-nowrap ${status === k ? 'bg-ink text-on-ink' : 'text-fg-2 hover:text-ink'}`}>
              {lbl} ({counts[k] ?? 0})
            </button>
          ))}
        </div>
        <div className="flex items-center bg-surface rounded-full shadow-card h-11">
          <button onClick={onPrev} aria-label="Mês anterior" className="w-10 h-11 flex items-center justify-center text-fg-2 hover:text-ink"><ChevronLeft size={18} /></button>
          <span className="flex items-center gap-2 text-body font-semibold capitalize px-1 min-w-[130px] sm:min-w-[150px] justify-center"><CalendarDays size={16} className="text-fg-2" />{monthName}</span>
          <button onClick={onNext} aria-label="Próximo mês" className="w-10 h-11 flex items-center justify-center text-fg-2 hover:text-ink"><ChevronRight size={18} /></button>
        </div>
        {chips}
        <div className="relative flex-1 min-w-[180px]">
          <Search size={17} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          <input value={search} onChange={e => onSearch(e.target.value)} placeholder={placeholder}
            className="w-full h-11 rounded-full bg-surface shadow-card pl-11 pr-4 text-body placeholder:text-muted-foreground focus:outline-none" />
        </div>
        <div className="relative">
          <button onClick={() => setMore(o => !o)} aria-label="Mais filtros" title="Mais filtros"
            className={`w-11 h-11 rounded-full shadow-card flex items-center justify-center ${MORE.some(m => m[0] === status) ? 'bg-ink text-on-ink' : 'bg-surface text-fg-2 hover:text-ink'}`}><SlidersHorizontal size={18} /></button>
          {more && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setMore(false)} />
              <div className="absolute right-0 top-13 mt-2 z-50 glass border border-line rounded-[14px] p-2 min-w-[200px] shadow-float">
                {MORE.map(([k, lbl]) => (
                  <button key={k} onClick={() => { onStatus(status === k ? 'todos' : k); setMore(false) }}
                    className={`w-full flex items-center justify-between gap-3 px-3 h-10 rounded-[10px] text-body hover:bg-surface-2 ${status === k ? 'font-semibold' : ''}`}>
                    <span className="flex items-center gap-2">{status === k ? <Check size={14} /> : <span className="w-3.5" />}{lbl}</span>
                    <span className="text-caption text-muted-foreground">{counts[k] ?? 0}</span>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
        <button onClick={onSort} aria-label="Inverter ordem" title={sortAsc ? 'Mais antigos primeiro' : 'Mais recentes primeiro'}
          className="w-11 h-11 rounded-full bg-surface shadow-card flex items-center justify-center text-fg-2 hover:text-ink"><ArrowUpDown size={18} /></button>
        {MORE.some(m => m[0] === status) && (
          <button onClick={() => onStatus('todos')} className="h-9 px-3 rounded-full bg-surface-2 text-caption font-medium inline-flex items-center gap-1">{MORE.find(m => m[0] === status)?.[1]} <X size={12} /></button>
        )}
      </div>

      {before}
      <div className="bg-surface rounded-[22px] shadow-card overflow-hidden">
        <FinanceTableHead />
        {children}
      </div>
    </div>
  )
}
