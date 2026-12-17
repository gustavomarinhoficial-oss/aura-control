'use client'

import { formatBRL } from '@/lib/utils/format'
import { type InfluencerRow, statusInfo, igHandle, formatFollowers, isOverdue, brDate } from '@/lib/influencers/contacts'

// Linha compacta de um contato (usada na Visão geral e na Minha visão)
export function ContactLine({ row, today, hint, onOpen }: { row: InfluencerRow; today: string; hint?: string; onOpen: (r: InfluencerRow) => void }) {
  const st = statusInfo(row.status)
  const overdue = isOverdue(row, today)
  const ig = igHandle(row)
  const fol = formatFollowers(row.followers)
  return (
    <button onClick={() => onOpen(row)}
      className="w-full text-left flex items-center gap-3 bg-[#111111] border border-[#2a2a2a] hover:border-[#3a3a3a] rounded-lg px-3 py-2.5 transition-colors">
      <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: st?.color ?? '#666' }} />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium truncate">
          {row.name}{ig && <span className="text-muted-foreground font-normal"> · {ig}</span>}
        </p>
        <p className="text-[11px] text-muted-foreground truncate">
          {[row.clients?.name ?? 'Sem cliente', st?.label, fol && `${fol} seguidores`, hint].filter(Boolean).join(' · ')}
        </p>
      </div>
      <div className="text-right shrink-0">
        {row.value ? <p className="text-xs font-semibold">{formatBRL(row.value)}</p> : null}
        {row.status === 'a_contatar' && row.response_due && (
          <p className={`text-[10px] ${overdue ? 'text-[#ef4444]' : row.response_due <= today ? 'text-[#f59e0b]' : 'text-muted-foreground'}`}>
            {overdue ? 'prazo vencido' : row.response_due === today ? 'prazo hoje' : `prazo ${brDate(row.response_due)}`}
          </p>
        )}
      </div>
    </button>
  )
}
