'use client'

import { BUSINESS_UNITS, UNIT_KEYS, type BusinessUnit } from '@/lib/finance/units'
import { alpha } from '@/lib/utils'

// Escolha da frente (OWL Brands / Creators / Films) nos formulários de receita e despesa
export function UnitPicker({ value, onChange }: { value: string; onChange: (v: BusinessUnit) => void }) {
  return (
    <div>
      <label className="block text-caption text-muted-foreground mb-2">Frente</label>
      <div className="grid grid-cols-3 gap-1 bg-surface-2/70 rounded-xl p-1">
        {UNIT_KEYS.map(u => {
          const info = BUSINESS_UNITS[u]
          const on = value === u
          return (
            <button key={u} type="button" onClick={() => onChange(u)} title={info.hint}
              style={on ? { background: alpha(info.color, '22'), color: info.color } : undefined}
              className={`text-caption font-medium py-2 rounded-md transition-colors ${on ? '' : 'text-muted-foreground hover:text-foreground'}`}>
              {info.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

// Etiqueta pequena da frente nas listas (OWL Brands, o padrão, não ganha etiqueta)
export function UnitBadge({ unit }: { unit: BusinessUnit }) {
  if (unit === 'brands') return null
  const info = BUSINESS_UNITS[unit]
  return (
    <span className="text-caption font-medium px-2 py-1 rounded-full shrink-0" style={{ background: alpha(info.color, '20'), color: info.color }}>
      {info.short}
    </span>
  )
}
