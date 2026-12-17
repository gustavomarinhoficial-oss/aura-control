'use client'

import { AlertCircle, Clock, Handshake, Film, Hourglass, Rocket, Plus, MessageSquareText, CalendarDays } from 'lucide-react'
import { type InfluencerRow, isOverdue, addDays, CLOSED_STATUSES, brDate } from '@/lib/influencers/contacts'
import { type Activation, isStageLate, stageOf } from '@/lib/influencers/activations'
import { formatBRL } from '@/lib/utils/format'
import { ContactLine } from './ContactLine'
import { awaitsApproval, isContentLate, weekRange } from '@/lib/influencers/deals'
import { ActivationBoard } from './ActivationBoard'

// Tela A: visão geral para todo mundo
export function InfluencerOverview({ rows, activations, today, onOpen, onOpenActivation, onNewActivation, onTemplates }: {
  rows: InfluencerRow[]; activations: Activation[]; today: string; onOpen: (r: InfluencerRow) => void
  onOpenActivation: (a: Activation) => void; onNewActivation: () => void; onTemplates: () => void
}) {
  const running = activations.filter(a => a.status === 'andamento')
  const lateActs = running.filter(a => isStageLate(a, today))
  // finalistas no link do cliente há mais de 48h sem resposta completa
  const twoDaysAgo = addDays(today, -2)
  const sentDay = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
  const clientWaiting = running.filter(a => a.sent_to_client_at && !a.client_reviewed_at && sentDay(a.sent_to_client_at) <= twoDaysAgo && !lateActs.includes(a))
  const month = today.slice(0, 7)
  const tomorrow = addDays(today, 1)
  const waiting = rows.filter(r => r.status === 'a_contatar')
  const overdue = rows.filter(r => isOverdue(r, today) || r.status === 'sem_resposta')
  const closedMonth = rows.filter(r => CLOSED_STATUSES.includes(r.status) && (r.closed_at ?? '').slice(0, 7) === month)
  const toApprove = rows.filter(awaitsApproval)
  const week = weekRange(today)
  const postsWeek = rows.filter(r => r.post_date && r.post_date >= week.from && r.post_date <= week.to)
  const lateContent = rows.filter(r => r.activation_id && isContentLate(r, today))
  const postsSoon = rows.filter(r => (r.post_date === today || r.post_date === tomorrow) && r.content_status !== 'publicado')
  // conteúdo de ativação abre a ativação; o resto abre o contato
  const openRow = (r: InfluencerRow) => {
    const act = r.activation_id ? activations.find(a => a.id === r.activation_id) : undefined
    if (act) onOpenActivation(act); else onOpen(r)
  }

  // precisa de atenção hoje
  const noAnswer = rows.filter(r => r.status === 'sem_resposta')
  const lateWaiting = rows.filter(r => isOverdue(r, today))
  const dueSoon = rows.filter(r => r.status === 'a_contatar' && r.response_due && (r.response_due === today || r.response_due === tomorrow))
  const attention = [
    ...lateWaiting.map(r => ({ r, hint: 'prazo de resposta vencido' })),
    ...noAnswer.map(r => ({ r, hint: 'sem resposta: cobrar de novo ou tirar' })),
    ...dueSoon.map(r => ({ r, hint: r.response_due === today ? 'prazo de resposta vence hoje' : 'prazo de resposta vence amanhã' })),
    ...lateContent.map(r => ({ r, hint: `vídeo atrasado: devia ter chegado até ${brDate(r.content_due)}`, act: true })),
    ...postsSoon.map(r => ({ r, hint: `posta ${r.post_date === today ? 'hoje' : 'amanhã'}${r.post_time ? ` às ${r.post_time}` : ''}${r.content_status === 'aprovado' ? '' : ' · vídeo ainda não aprovado'}`, act: true })),
    ...toApprove.map(r => ({ r, hint: 'conteúdo esperando aprovação', act: true })),
  ] as { r: InfluencerRow; hint: string; act?: boolean }[]

  const cards = [
    { label: 'Ativações em andamento', value: running.length, icon: Rocket, color: '#a78bfa', sub: lateActs.length ? `${lateActs.length} com prazo vencido` : undefined },
    { label: 'Aguardando resposta', value: waiting.length, icon: Hourglass, color: '#9ca3af' },
    { label: 'Prazo vencido', value: overdue.length, icon: AlertCircle, color: overdue.length ? '#ef4444' : '#9ca3af' },
    { label: 'Fechados no mês', value: closedMonth.length, sub: closedMonth.length ? formatBRL(closedMonth.reduce((s, r) => s + (r.value ?? 0), 0)) : undefined, icon: Handshake, color: '#22c55e' },
    { label: 'Conteúdos p/ aprovar', value: toApprove.length, icon: Film, color: toApprove.length ? '#06b6d4' : '#9ca3af', sub: lateContent.length ? `${lateContent.length} vídeo${lateContent.length > 1 ? 's' : ''} atrasado${lateContent.length > 1 ? 's' : ''}` : undefined },
    { label: 'Postagens da semana', value: postsWeek.length, icon: CalendarDays, color: postsWeek.length ? '#22d3ee' : '#9ca3af', sub: postsWeek.length ? `${postsWeek.filter(r => r.content_status === 'publicado').length} publicada${postsWeek.filter(r => r.content_status === 'publicado').length === 1 ? '' : 's'}` : undefined },
  ]

  return (
    <div className="space-y-5 pb-6">
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-2.5 sm:gap-4">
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
        <div className="flex items-center justify-between gap-2 mb-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Ativações por etapa</p>
          <div className="flex gap-1.5">
            <button onClick={onTemplates} className="flex items-center gap-1 text-xs border border-[#2a2a2a] px-2.5 py-1.5 rounded-lg text-muted-foreground hover:text-foreground"><MessageSquareText size={12} /> Mensagens-padrão</button>
            <button onClick={onNewActivation} className="flex items-center gap-1 text-xs bg-[#efefef] text-[#111111] px-2.5 py-1.5 rounded-lg hover:bg-[#d9d9d9]"><Plus size={12} /> Nova ativação</button>
          </div>
        </div>
        <ActivationBoard activations={activations} contacts={rows} today={today} onOpen={onOpenActivation} />
      </div>

      <div>
        <div className="flex items-center gap-2 mb-2">
          <Clock size={13} className="text-[#f59e0b]" />
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Precisa de atenção hoje</p>
          <span className="text-[10px] bg-[#1a1a1a] border border-[#2a2a2a] px-1.5 py-0.5 rounded-full text-muted-foreground">{attention.length + lateActs.length + clientWaiting.length}</span>
        </div>
        {clientWaiting.length > 0 && (
          <div className="space-y-1.5 mb-1.5">
            {clientWaiting.map(a => (
              <button key={a.id} onClick={() => onOpenActivation(a)} className="w-full text-left flex items-center gap-3 bg-[#111111] border border-[#f59e0b]/40 hover:border-[#f59e0b]/70 rounded-lg px-3 py-2.5">
                <Clock size={14} className="text-[#f59e0b] shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium truncate">{a.clients?.name ?? ''}: finalistas esperando o cliente</p>
                  <p className="text-[11px] text-muted-foreground truncate">no link desde {brDate(a.sent_to_client_at!.slice(0, 10))} · cobrar a resposta ({a.stage_owner})</p>
                </div>
              </button>
            ))}
          </div>
        )}
        {lateActs.length > 0 && (
          <div className="space-y-1.5 mb-1.5">
            {lateActs.map(a => (
              <button key={a.id} onClick={() => onOpenActivation(a)} className="w-full text-left flex items-center gap-3 bg-[#111111] border border-[#ef4444]/40 hover:border-[#ef4444]/70 rounded-lg px-3 py-2.5">
                <AlertCircle size={14} className="text-[#ef4444] shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium truncate">Ativação {a.clients?.name ?? ''}</p>
                  <p className="text-[11px] text-muted-foreground truncate">etapa {a.stage} · {stageOf(a.stage).label} · com {a.stage_owner} · prazo era {brDate(a.stage_due)}</p>
                </div>
              </button>
            ))}
          </div>
        )}
        {attention.length === 0 && lateActs.length === 0 && clientWaiting.length === 0 ? (
          <p className="text-sm text-muted-foreground bg-[#111111] border border-[#2a2a2a] rounded-lg px-3 py-4 text-center">Nada pendente por hoje.</p>
        ) : attention.length === 0 ? null : (
          <div className="space-y-1.5">
            {attention.map(({ r, hint, act }, i) => <ContactLine key={`${r.id}-${i}`} row={r} today={today} hint={hint} onOpen={act ? openRow : onOpen} />)}
          </div>
        )}
      </div>
    </div>
  )
}
