'use client'

import { AlertCircle, Clock, Handshake, Film, Hourglass } from 'lucide-react'
import { type InfluencerRow, isOverdue, addDays, CLOSED_STATUSES } from '@/lib/influencers/contacts'
import { formatBRL } from '@/lib/utils/format'
import { ContactLine } from './ContactLine'

// Tela A: visão geral para todo mundo
export function InfluencerOverview({ rows, today, onOpen }: { rows: InfluencerRow[]; today: string; onOpen: (r: InfluencerRow) => void }) {
  const month = today.slice(0, 7)
  const tomorrow = addDays(today, 1)
  const waiting = rows.filter(r => r.status === 'a_contatar')
  const overdue = rows.filter(r => isOverdue(r, today) || r.status === 'sem_resposta')
  const closedMonth = rows.filter(r => CLOSED_STATUSES.includes(r.status) && (r.closed_at ?? '').slice(0, 7) === month)
  const toApprove = rows.filter(r => r.status === 'aguardando_aprovacao')

  // precisa de atenção hoje
  const noAnswer = rows.filter(r => r.status === 'sem_resposta')
  const lateWaiting = rows.filter(r => isOverdue(r, today))
  const dueSoon = rows.filter(r => r.status === 'a_contatar' && r.response_due && (r.response_due === today || r.response_due === tomorrow))
  const attention = [
    ...lateWaiting.map(r => ({ r, hint: 'prazo de resposta vencido' })),
    ...noAnswer.map(r => ({ r, hint: 'sem resposta: cobrar de novo ou tirar' })),
    ...dueSoon.map(r => ({ r, hint: r.response_due === today ? 'prazo de resposta vence hoje' : 'prazo de resposta vence amanhã' })),
    ...toApprove.map(r => ({ r, hint: 'conteúdo esperando aprovação' })),
  ]

  const cards = [
    { label: 'Aguardando resposta', value: waiting.length, icon: Hourglass, color: '#9ca3af' },
    { label: 'Prazo vencido', value: overdue.length, icon: AlertCircle, color: overdue.length ? '#ef4444' : '#9ca3af' },
    { label: 'Fechados no mês', value: closedMonth.length, sub: closedMonth.length ? formatBRL(closedMonth.reduce((s, r) => s + (r.value ?? 0), 0)) : undefined, icon: Handshake, color: '#22c55e' },
    { label: 'Conteúdos p/ aprovar', value: toApprove.length, icon: Film, color: toApprove.length ? '#06b6d4' : '#9ca3af' },
  ]

  return (
    <div className="space-y-5 pb-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
        {cards.map(c => (
          <div key={c.label} className="bg-[#1a1a1a] border border-[#2a2a2a] rounded-xl p-3.5 sm:p-4">
            <div className="flex items-center gap-1.5 mb-2">
              <c.icon size={13} style={{ color: c.color }} />
              <p className="text-[10px] sm:text-xs text-muted-foreground uppercase tracking-wider truncate">{c.label}</p>
            </div>
            <p className="text-xl font-semibold" style={{ color: c.value ? c.color : undefined }}>{c.value}</p>
            {c.sub && <p className="text-[11px] text-muted-foreground mt-0.5">{c.sub}</p>}
          </div>
        ))}
      </div>

      <div>
        <div className="flex items-center gap-2 mb-2">
          <Clock size={13} className="text-[#f59e0b]" />
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Precisa de atenção hoje</p>
          <span className="text-[10px] bg-[#1a1a1a] border border-[#2a2a2a] px-1.5 py-0.5 rounded-full text-muted-foreground">{attention.length}</span>
        </div>
        {attention.length === 0 ? (
          <p className="text-sm text-muted-foreground bg-[#111111] border border-[#2a2a2a] rounded-lg px-3 py-4 text-center">Nada pendente por hoje.</p>
        ) : (
          <div className="space-y-1.5">
            {attention.map(({ r, hint }, i) => <ContactLine key={`${r.id}-${i}`} row={r} today={today} hint={hint} onOpen={onOpen} />)}
          </div>
        )}
      </div>

      <p className="text-[11px] text-muted-foreground">O quadro das ativações por etapa entra aqui na próxima etapa.</p>
    </div>
  )
}
