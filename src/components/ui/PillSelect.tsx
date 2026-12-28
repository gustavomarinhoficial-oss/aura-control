'use client'

import { ChevronDown } from 'lucide-react'

// Filtro em pílula com letra pequena. O <select> de verdade fica invisível por cima,
// com 16px, para o iPhone não dar zoom ao tocar.
export function PillSelect({ value, onChange, options, label, className = '' }: {
  value: string
  onChange: (v: string) => void
  options: { value: string; label: string }[]
  label: string
  className?: string
}) {
  const current = options.find(o => o.value === value)?.label ?? options[0]?.label ?? ''
  return (
    <div className={`relative h-9 md:h-10 rounded-full bg-surface shadow-card flex items-center gap-1.5 pl-3.5 pr-3 min-w-0 ${className}`}>
      <span className="flex-1 min-w-0 truncate text-[12px] md:text-[13px] font-medium">{current}</span>
      <ChevronDown size={14} className="text-fg-3 shrink-0" />
      <select value={value} onChange={e => onChange(e.target.value)} aria-label={label}
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer">
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  )
}
