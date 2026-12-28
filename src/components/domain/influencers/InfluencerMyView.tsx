'use client'

import { AlertCircle } from 'lucide-react'
import { type InfluencerRow, TRACKING_GROUPS, isOverdue, responsibleOf, firstName, brDate } from '@/lib/influencers/contacts'
import { type Activation, stageOf, isStageLate } from '@/lib/influencers/activations'
import { ContactLine } from './ContactLine'
import { awaitsApproval, isContentLate } from '@/lib/influencers/deals'
import { alpha } from '@/lib/utils'

export interface MemberLite { id: string; name: string; initials?: string; color?: string; avatar_url?: string | null }

// Quem vê todo o acompanhamento de contatos na própria visão
const SEES_ALL_TRACKING = ['mariana', 'gustavo']
// Quem aprova conteúdo de influenciador (etapa 6)
const APPROVES_CONTENT = ['gabriel', 'julia']
const ACTIVE = ['a_contatar', 'sem_resposta', 'em_contato', 'negociando', 'fechado', 'video_gravado']

// Tela B: o que é da pessoa agora
export function InfluencerMyView({ rows, activations, people, person, me, onPerson, today, onOpen, onOpenActivation }: {
  rows: InfluencerRow[]; activations: Activation[]; people: MemberLite[]; person: string; me?: MemberLite
  onPerson: (p: string) => void; today: string; onOpen: (r: InfluencerRow) => void; onOpenActivation: (a: Activation) => void
}) {
  const isAll = person === 'todos'
  const who = firstName(person)
  const myActs = activations
    .filter(a => a.status === 'andamento' && (isAll || firstName(a.stage_owner ?? stageOf(a.stage).owner) === who))
    .sort((x, y) => (x.stage_due ?? '9999').localeCompare(y.stage_due ?? '9999'))
  const mine = rows.filter(r => ACTIVE.includes(r.status) && (isAll || firstName(responsibleOf(r)) === who))
  const toApprove = isAll || APPROVES_CONTENT.includes(who) ? rows.filter(awaitsApproval) : []
  const hintOf = (r: InfluencerRow) =>
    isContentLate(r, today) ? 'cobrar o vídeo: passou do prazo'
      : isOverdue(r, today) ? 'cobrar: prazo vencido'
      : r.status === 'sem_resposta' ? 'sem resposta: cobrar de novo ou tirar'
      : r.status === 'a_contatar' ? 'aguardando resposta'
      : r.status === 'em_contato' || r.status === 'negociando' ? 'responder / negociar'
      : r.status === 'fechado' ? 'combinar data e briefing'
      : r.status === 'video_gravado' ? 'pedir o vídeo para aprovação'
      : undefined
  // o mais urgente primeiro
  const rank = (r: InfluencerRow) => isOverdue(r, today) ? 0 : r.status === 'sem_resposta' ? 1 : r.status === 'em_contato' || r.status === 'negociando' ? 2 : 3
  const sorted = [...mine].sort((a, b) => rank(a) - rank(b))
  const showTracking = isAll || SEES_ALL_TRACKING.includes(who)

  return (
    <div className="space-y-5 pb-6">
      {/* seletor de pessoa: quem está logado primeiro, "Todos" por último */}
      <div className="flex items-center gap-1 overflow-x-auto" style={{ scrollbarWidth: 'none' }}>
        {[...people.map(m => m.name), 'todos'].map(p => {
          const on = person === p
          const member = people.find(m => m.name === p)
          return (
            <button key={p} onClick={() => onPerson(p)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm whitespace-nowrap transition-colors shrink-0 ${on ? 'bg-ink/15 text-ink font-medium' : 'text-muted-foreground hover:text-foreground hover:bg-surface'}`}>
              {member && (member.avatar_url
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={member.avatar_url} alt="" className="w-4 h-4 rounded-full object-cover" />
                : <span className="w-4 h-4 rounded-full text-[8px] flex items-center justify-center font-semibold text-white" style={{ backgroundColor: member.color ?? '#444' }}>{member.initials ?? member.name[0]}</span>)}
              {p === 'todos' ? 'Todos' : me?.name === p ? `${p} (você)` : p}
            </button>
          )
        })}
      </div>

      <Section title={isAll ? 'Ativações em andamento' : 'Ativações com você agora'} count={myActs.length} empty="Nenhuma ativação com você agora.">
        {myActs.map(a => {
          const st = stageOf(a.stage)
          const late = isStageLate(a, today)
          return (
            <button key={a.id} onClick={() => onOpenActivation(a)}
              className={`w-full text-left flex items-center gap-3 bg-canvas border rounded-lg px-3 py-2.5 transition-colors ${late ? 'border-danger/40 hover:border-danger/70' : 'border-line hover:border-line-strong'}`}>
              <span className="text-[11px] font-bold w-5 h-5 rounded-full flex items-center justify-center shrink-0" style={{ background: alpha(st.color, '25'), color: st.color }}>{a.stage}</span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium truncate">{a.clients?.name ?? 'Sem cliente'} · {st.label}</p>
                <p className="text-[11px] text-muted-foreground truncate">{[isAll ? a.stage_owner : null, a.objective].filter(Boolean).join(' · ') || st.todo[0]}</p>
              </div>
              {a.stage_due && (
                <span className={`text-[10px] shrink-0 flex items-center gap-1 ${late ? 'text-danger' : 'text-muted-foreground'}`}>
                  {late && <AlertCircle size={10} />}{late ? 'vencido' : `prazo ${brDate(a.stage_due)}`}
                </span>
              )}
            </button>
          )
        })}
      </Section>

      <Section title={isAll ? 'Contatos em andamento' : 'Contatos para cobrar ou responder'} count={sorted.length} empty="Nada com você agora.">
        {sorted.map(r => <ContactLine key={r.id} row={r} today={today} hint={hintOf(r)} onOpen={onOpen} />)}
      </Section>

      {toApprove.length > 0 && (
        <Section title="Conteúdos para aprovar" count={toApprove.length}>
          {toApprove.map(r => <ContactLine key={r.id} row={r} today={today} hint="conferir o vídeo antes de ir ao ar" onOpen={onOpen} />)}
        </Section>
      )}

      {showTracking && (
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">Acompanhamento de contatos</p>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            {TRACKING_GROUPS.map(g => {
              const list = rows.filter(r => g.statuses.includes(r.status))
              return (
                <div key={g.key} className="rounded-xl p-2.5 space-y-1.5" style={{ background: alpha(g.color, '12'), border: `1px solid ${alpha(g.color, '30')}` }}>
                  <div className="flex items-center gap-2 px-1 pb-1">
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: g.color }} />
                    <span className="text-xs font-semibold">{g.label}</span>
                    <span className="text-[10px] text-muted-foreground bg-canvas px-1.5 py-0.5 rounded-full">{list.length}</span>
                  </div>
                  <div className="space-y-1.5 max-h-[420px] overflow-y-auto">
                    {list.map(r => <ContactLine key={r.id} row={r} today={today} onOpen={onOpen} />)}
                    {list.length === 0 && <p className="text-[11px] text-muted-foreground text-center py-3">Nenhum</p>}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

function Section({ title, count, empty, children }: { title: string; count: number; empty?: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="flex items-center gap-2 mb-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{title}</p>
        <span className="text-[10px] bg-surface border border-line px-1.5 py-0.5 rounded-full text-muted-foreground">{count}</span>
      </div>
      {count === 0 && empty
        ? <p className="text-sm text-muted-foreground bg-canvas border border-line rounded-lg px-3 py-4 text-center">{empty}</p>
        : <div className="space-y-1.5">{children}</div>}
    </div>
  )
}
