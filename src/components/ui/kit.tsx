// Peças visuais do OWL Hub no estilo Apple (limpo, com respiro, fácil de tocar).
// Usar estas peças nas telas novas/redesenhadas para manter tudo com o mesmo jeito.
import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'

/** Cabeçalho de página: título grande + subtítulo, ações à direita (no celular, descem para baixo do título). */
export function PageHeader({ title, subtitle, actions, children }: {
  title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; children?: ReactNode
}) {
  return (
    <header className="mb-2">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-[23px] md:text-[32px] leading-[1.1] font-extrabold tracking-[-0.025em] text-ink">{title}</h1>
          {subtitle && <p className="text-[12px] md:text-[13px] text-muted-foreground mt-1">{subtitle}</p>}
        </div>
        {actions && <div className="flex items-center gap-2 flex-wrap shrink-0">{actions}</div>}
      </div>
      {children}
    </header>
  )
}

/** Seção com título fora do card (como nos Ajustes do iPhone). */
export function Section({ title, action, children, className = '', id }: {
  title?: ReactNode; action?: { label: string; href?: string; onClick?: () => void }; children: ReactNode; className?: string; id?: string
}) {
  return (
    <section id={id} className={`scroll-mt-6 ${className}`}>
      {(title || action) && (
        <div className="flex items-baseline justify-between gap-3 mb-2.5 px-1">
          {title && <h2 className="text-[16px] font-bold tracking-tight text-ink">{title}</h2>}
          {action && (action.href ? (
            <Link href={action.href} className="text-[13px] font-medium text-muted-foreground hover:text-ink inline-flex items-center gap-0.5">
              {action.label}<ChevronRight size={14} />
            </Link>
          ) : (
            <button onClick={action.onClick} className="text-[13px] font-medium text-muted-foreground hover:text-ink">{action.label}</button>
          ))}
        </div>
      )}
      {children}
    </section>
  )
}

/** Painel branco (claro) / grafite (escuro), cantos arredondados e sombra suave. */
export function Panel({ children, className = '', padded = true, priv = false }: { children: ReactNode; className?: string; padded?: boolean; priv?: boolean }) {
  return <div data-private={priv ? '' : undefined} className={`bg-surface rounded-[20px] shadow-card ${padded ? 'p-4 md:p-6' : ''} ${className}`}>{children}</div>
}

/** Linha de lista (dentro de um Panel sem padding). Mostra seta quando é link. */
export function ListRow({ href, onClick, leading, title, subtitle, trailing, className = '' }: {
  href?: string; onClick?: () => void; leading?: ReactNode; title: ReactNode; subtitle?: ReactNode; trailing?: ReactNode; className?: string
}) {
  const body = (
    <>
      {leading && <div className="shrink-0">{leading}</div>}
      <div className="min-w-0 flex-1">
        <div className="text-[14px] font-medium text-ink truncate">{title}</div>
        {subtitle && <div className="text-[12px] text-muted-foreground truncate mt-0.5">{subtitle}</div>}
      </div>
      {trailing && <div className="shrink-0 text-right">{trailing}</div>}
      {(href || onClick) && <ChevronRight size={16} className="shrink-0 text-fg-4" />}
    </>
  )
  const cls = `flex items-center gap-3 px-4 py-3 min-h-[52px] ${href || onClick ? 'hover:bg-surface-2/60 active:bg-surface-2' : ''} ${className}`
  if (href) return <Link href={href} className={cls}>{body}</Link>
  if (onClick) return <button type="button" onClick={onClick} className={`${cls} w-full text-left`}>{body}</button>
  return <div className={cls}>{body}</div>
}

/** Lista agrupada: linhas separadas por fio fino, recuado como no iOS. */
export function GroupedList({ children, className = '', priv = false }: { children: ReactNode; className?: string; priv?: boolean }) {
  return (
    <div data-private={priv ? '' : undefined} className={`bg-surface rounded-[20px] shadow-card overflow-hidden divide-y divide-line [&>*]:relative ${className}`}>
      {children}
    </div>
  )
}

/** Controle segmentado (abas) estilo iOS. Rola de lado no celular quando não cabe. */
export function Segmented<T extends string>({ value, onChange, options, className = '' }: {
  value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode; count?: number }[]; className?: string
}) {
  return (
    <div className={`max-w-full overflow-x-auto no-scrollbar ${className}`}>
      <div role="tablist" className="inline-flex items-center gap-0.5 p-1 rounded-full bg-surface shadow-card">
        {options.map(o => {
          const active = o.value === value
          return (
            <button
              key={o.value}
              role="tab"
              aria-selected={active}
              type="button"
              onClick={() => onChange(o.value)}
              className={`h-8 px-4 rounded-full text-[13px] font-medium whitespace-nowrap inline-flex items-center gap-1.5 ${
                active ? 'bg-ink text-on-ink font-semibold' : 'text-fg-3 hover:text-ink'
              }`}
            >
              {o.label}
              {o.count !== undefined && (
                <span className={`text-[11px] tabular-nums ${active ? 'opacity-60' : 'text-fg-4'}`}>{o.count}</span>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** Indicador grande (número do mês etc.). */
export function Stat({ label, value, sub, tone, href, hide }: {
  label: ReactNode; value: ReactNode; sub?: ReactNode; tone?: 'danger' | 'success' | 'warning'; href?: string; hide?: boolean
}) {
  const color = tone === 'danger' ? 'text-danger' : tone === 'success' ? 'text-success' : tone === 'warning' ? 'text-warning' : 'text-ink'
  const inner = (
    <>
      <p className="text-[13px] font-medium text-muted-foreground">{label}</p>
      <p className={`text-[24px] leading-tight font-bold tracking-tight tabular-nums mt-1 ${color} ${hide ? 'blur-sm select-none' : ''}`}>{value}</p>
      {sub && <p className={`text-[12px] text-muted-foreground mt-1 ${hide ? 'blur-sm select-none' : ''}`}>{sub}</p>}
    </>
  )
  const cls = 'block bg-surface rounded-2xl shadow-card p-4 md:p-5'
  return href ? <Link href={href} className={`${cls} hover:bg-surface-2/40`}>{inner}</Link> : <div className={cls}>{inner}</div>
}

/** Botão principal (preto no claro / branco no escuro) e secundário (cinza). Para usar em <button className={...}>. */
export const btnPrimary = 'inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-full bg-ink text-on-ink text-[13px] font-semibold hover:bg-ink-hover disabled:opacity-50'
export const btnSecondary = 'inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-full bg-surface-3/60 text-ink text-[13px] font-medium hover:bg-surface-3 disabled:opacity-50'
export const btnIcon = 'inline-flex items-center justify-center w-9 h-9 rounded-full bg-surface-3/60 text-ink hover:bg-surface-3 disabled:opacity-50'

/** Ícone dentro de um quadradinho (como na referência). */
export function IconBox({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <span className={`inline-flex items-center justify-center w-10 h-10 rounded-xl bg-surface-2 shadow-card text-ink shrink-0 ${className}`}>{children}</span>
}

/** Variação em pílula: verde se subiu, vermelho se caiu. */
export function Delta({ value, suffix = '' }: { value: number; suffix?: string }) {
  if (!isFinite(value)) return null
  const up = value >= 0
  return (
    <span className={`inline-flex items-center gap-0.5 text-[12px] font-semibold tabular-nums px-2 py-0.5 rounded-full whitespace-nowrap shrink-0 ${up ? 'bg-success/15 text-success' : 'bg-danger/15 text-danger'}`}>
      {up ? '↑' : '↓'} {up ? '+' : '−'}{Math.abs(value).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%{suffix}
    </span>
  )
}

/** Anel de progresso (ex.: 87% da meta). */
export function Ring({ pct, size = 64, stroke = 6, tone = 'success' }: { pct: number; size?: number; stroke?: number; tone?: 'success' | 'ink' }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const p = Math.max(0, Math.min(100, pct))
  return (
    <span className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-3)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={tone === 'success' ? 'var(--success)' : 'var(--ink)'} strokeWidth={stroke}
          strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c - (p / 100) * c} style={{ transition: 'stroke-dashoffset .6s ease' }} />
      </svg>
      <span className="absolute text-[13px] font-bold tabular-nums">{Math.round(p)}%</span>
    </span>
  )
}
