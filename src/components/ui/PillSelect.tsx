'use client'

import { HubSelect } from './HubSelect'

// Filtro em pílula com letra pequena, abrindo a lista no visual do Hub.
export function PillSelect({ value, onChange, options, label, className = '' }: {
  value: string
  onChange: (v: string) => void
  options: { value: string; label: string }[]
  label: string
  className?: string
}) {
  return (
    <HubSelect value={value} onChange={e => onChange(e.target.value)} aria-label={label}
      className={`h-9 md:h-10 rounded-full bg-surface shadow-card pl-3.5 min-w-0 text-[12px] md:text-[13px] font-medium hover:bg-surface-2 ${className}`}>
      {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
    </HubSelect>
  )
}
