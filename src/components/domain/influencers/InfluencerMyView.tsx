'use client'

import { useState } from 'react'
import { AlertCircle, ChevronDown, ChevronRight } from 'lucide-react'
import { type InfluencerRow, TRACKING_GROUPS, isOverdue, firstName, brDate, DEFAULT_RESPONSIBLE } from '@/lib/influencers/contacts'
import { type Activation, stageOf, isStageLate } from '@/lib/influencers/activations'
import { ContactLine } from './ContactLine'
import { awaitsApproval, isContentLate } from '@/lib/influencers/deals'
import { formatBRL } from '@/lib/utils/format'
import { alpha } from '@/lib/utils'

export interface MemberLite { id: string; name: string; initials?: string; color?: string; avatar_url?: string | null }

// O que precisa acontecer com cada contato agora, e quem faz (segue as etapas do processo)
type Step = { key: string; label: string; hint: string; owner: string; color: string; urgent?: boolean }
const STEPS: Step[] = [
  { key: 'cobrar',    label: 'Cobrar resposta',             hint: 'passou das 72h: cobrar de novo ou tirar da lista', owner: 'Mariana', color: '#ef4444', urgent: true },
  { key: 'aprovar',   label: 'Aprovar o vídeo',             hint: 'conferir antes de ir ao ar',                       owner: 'Julia', color: '#e879f9', urgent: true },
  { key: 'video',     label: 'Cobrar o vídeo',              hint: 'fechado e o vídeo ainda não chegou',               owner: 'Mariana', color: '#f97316', urgent: true },
  { key: 'responder', label: 'Responderam',                 hint: 'pegar mídia kit e valor do pacote',                owner: 'Mariana', color: '#3b82f6' },
  { key: 'negociar',  label: 'Negociar e fechar',           hint: 'fechar dentro da verba e mandar o contrato',       owner: 'Thomas',  color: '#f59e0b' },
  { key: 'briefing',  label: 'Combinar data e briefing',    hint: 'fechado: confirmar data e mandar o briefing (Mariana e Gustavo)',      owner: 'Mariana', color: '#22d3ee' },
  { key: 'resultado', label: 'Registrar o resultado',       hint: 'publicado: anotar alcance e visualizações',        owner: 'Julia', color: '#22c55e' },
  { key: 'aguardando',label: 'Aguardando resposta',         hint: 'pedido enviado, dentro do prazo de 72h',          owner: 'Mariana', color: '#6b7280' },
]
const stepInfo = (k: string) => STEPS.find(s => s.key === k)!

export function stepOf(r: InfluencerRow, today: string): string | null {
  if (awaitsApproval(r)) return 'aprovar'
  if (isContentLate(r, today) || r.status === 'video_gravado') return 'video'
  switch (r.status) {
    case 'a_contatar': return isOverdue(r, today) ? 'cobrar' : 'aguardando'
    case 'sem_resposta': return 'cobrar'
    case 'em_contato': return 'responder'
    case 'negociando': return 'negociar'
    case 'fechado': return 'briefing'
    case 'publicado': return r.reach || r.views || r.interactions ? null : 'resultado'
    default: return null
  }
}
// quem está com o contato agora: a pessoa marcada no contato (se não for a padrão) ou o dono da etapa
export function ownerOf(r: InfluencerRow, today: string): string | null {
  const step = stepOf(r, today)
  if (!step) return null
  const marked = r.responsible?.trim()
  const info = stepInfo(step)
  if (marked && firstName(marked) !== firstName(DEFAULT_RESPONSIBLE) && info.owner === 'Mariana') return marked
  return info.owner
}

export function InfluencerMyView({ rows, activations, people, person, me, onPerson, today, onOpen, onOpenActivation }: {
  rows: InfluencerRow[]; activations: Activation[]; people: MemberLite[]; person: string; me?: MemberLite
  onPerson: (p: string) => void; today: string; onOpen: (r: InfluencerRow) => void; onOpenActivation: (a: Activation) => void
}) {
  const isAll = person === 'todos'
  const who = firstName(person)
  const pending = rows.map(r => ({ r, step: stepOf(r, today), owner: ownerOf(r, today) })).filter(x => x.step && x.owner)
  const countFor = (name: string) => pending.filter(x => firstName(x.owner) === firstName(name))
  const mine = isAll ? pending : pending.filter(x => firstName(x.owner) === who)
  const myActs = activations
    .filter(a => a.status === 'andamento' && (isAll || firstName(a.stage_owner ?? stageOf(a.stage).owner) === who))
    .sort((x, y) => (x.stage_due ?? '9999').localeCompare(y.stage_due ?? '9999'))

  // pessoas com algo na mão aparecem primeiro; quem está logado sempre aparece
  const ppl = people
    .map(m => ({ m, list: countFor(m.name) }))
    .filter(x => x.list.length > 0 || x.m.id === me?.id)
    .sort((a, b) => (b.m.id === me?.id ? 1 : 0) - (a.m.id === me?.id ? 1 : 0) || b.list.length - a.list.length)

  return (
    <div className="space-y-8 pb-6">
      {/* Quem está com a bola agora */}
      <div>
        <p className="text-body font-semibold mb-3">Quem está com a bola agora</p>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {ppl.map(({ m, list }) => {
            const on = person === m.name
            const urgent = list.filter(x => stepInfo(x.step!).urgent).length
            return (
              <button key={m.id} onClick={() => onPerson(m.name)}
                className={`text-left rounded-[18px] p-4 transition-colors ${on ? 'bg-ink text-on-ink' : 'bg-surface shadow-card hover:bg-surface-2'}`}>
                <div className="flex items-center gap-2">
                  {m.avatar_url
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={m.avatar_url} alt="" className="w-6 h-6 rounded-full object-cover" />
                    : <span className="w-6 h-6 rounded-full text-caption flex items-center justify-center font-semibold text-white" style={{ backgroundColor: m.color ?? '#444' }}>{m.initials ?? m.name[0]}</span>}
                  <span className="text-body font-semibold truncate">{m.name.split(' ')[0]}{m.id === me?.id ? ' (você)' : ''}</span>
                </div>
                <p className="text-display font-extrabold tabular-nums leading-none mt-3">{list.length}</p>
                <p className={`text-caption mt-1 ${on ? 'opacity-80' : urgent ? 'text-danger' : 'text-muted-foreground'}`}>
                  {list.length === 0 ? 'nada pendente' : urgent ? `${urgent} urgente${urgent > 1 ? 's' : ''}` : 'para fazer'}
                </p>
              </button>
            )
          })}
          <button onClick={() => onPerson('todos')}
            className={`text-left rounded-[18px] p-4 transition-colors ${isAll ? 'bg-ink text-on-ink' : 'bg-surface shadow-card hover:bg-surface-2'}`}>
            <span className="text-body font-semibold">Todos</span>
            <p className="text-display font-extrabold tabular-nums leading-none mt-3">{pending.length}</p>
            <p className={`text-caption mt-1 ${isAll ? 'opacity-80' : 'text-muted-foreground'}`}>em andamento</p>
          </button>
        </div>
      </div>

      {/* Ativações só aparecem quando existem */}
      {activations.length > 0 && myActs.length > 0 && (
        <div>
          <p className="text-body font-semibold mb-3">{isAll ? 'Ativações em andamento' : 'Ativações com você'} <span className="text-muted-foreground font-normal">({myActs.length})</span></p>
          <div className="space-y-2">
            {myActs.map(a => {
              const st = stageOf(a.stage)
              const late = isStageLate(a, today)
              return (
                <button key={a.id} onClick={() => onOpenActivation(a)}
                  className={`w-full text-left flex items-center gap-3 bg-surface shadow-card rounded-[14px] px-4 py-3 ${late ? 'ring-1 ring-danger/40' : ''}`}>
                  <span className="text-caption font-bold w-6 h-6 rounded-full flex items-center justify-center shrink-0" style={{ background: alpha(st.color, '25'), color: st.color }}>{a.stage}</span>
                  <div className="min-w-0 flex-1">
                    <p className="text-body font-medium truncate">{a.clients?.name ?? 'Sem cliente'} · {st.label}</p>
                    <p className="text-caption text-muted-foreground truncate">{[isAll ? a.stage_owner : null, a.objective].filter(Boolean).join(' · ') || st.todo[0]}</p>
                  </div>
                  {a.stage_due && (
                    <span className={`text-caption shrink-0 flex items-center gap-1 ${late ? 'text-danger' : 'text-muted-foreground'}`}>
                      {late && <AlertCircle size={12} />}{late ? 'vencido' : `prazo ${brDate(a.stage_due)}`}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* O que fazer agora, por ação */}
      <div>
        <p className="text-body font-semibold mb-3">{isAll ? 'O que precisa acontecer' : `O que ${person === me?.name ? 'você precisa' : person.split(' ')[0] + ' precisa'} fazer`}</p>
        {mine.length === 0
          ? <p className="text-body text-muted-foreground bg-surface rounded-[14px] px-4 py-6 text-center">Nada pendente agora.</p>
          : <div className="space-y-3">
              {STEPS.map((s, idx) => {
                const list = mine.filter(x => x.step === s.key)
                if (!list.length) return null
                return <StepGroup key={s.key} step={s} list={list} today={today} showOwner={isAll} defaultOpen={idx < 3 || list.length <= 5} onOpen={onOpen} />
              })}
            </div>}
      </div>

      {/* Em que pé está cada cliente */}
      {(isAll || ['gustavo', 'mariana', 'gabriel', 'thomas'].includes(who)) && <ByClient rows={rows} today={today} onOpen={onOpen} />}
    </div>
  )
}

function StepGroup({ step, list, today, showOwner, defaultOpen, onOpen }: {
  step: Step; list: { r: InfluencerRow; owner: string | null }[]; today: string; showOwner: boolean; defaultOpen: boolean; onOpen: (r: InfluencerRow) => void
}) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className="bg-surface rounded-[18px] shadow-card overflow-hidden">
      <button onClick={() => setOpen(o => !o)} className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-surface-2/50">
        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: step.color }} />
        <div className="min-w-0 flex-1">
          <p className="text-body font-semibold">{step.label} <span className="text-muted-foreground font-normal">({list.length})</span></p>
          <p className="text-caption text-muted-foreground truncate">{step.hint}{showOwner ? ` · com ${step.owner}` : ''}</p>
        </div>
        {open ? <ChevronDown size={16} className="text-fg-3" /> : <ChevronRight size={16} className="text-fg-3" />}
      </button>
      {open && (
        <div className="px-3 pb-3 space-y-2">
          {list.map(({ r, owner }) => <ContactLine key={r.id} row={r} today={today} hint={showOwner && owner ? `com ${owner}` : undefined} onOpen={onOpen} />)}
        </div>
      )}
    </div>
  )
}

// Tabela simples: cada cliente e quantos contatos em cada fase
function ByClient({ rows, today, onOpen }: { rows: InfluencerRow[]; today: string; onOpen: (r: InfluencerRow) => void }) {
  const [openId, setOpenId] = useState<string | null>(null)
  const ids = [...new Set(rows.map(r => r.client_id ?? 'none'))]
  const data = ids.map(id => {
    const list = rows.filter(r => (r.client_id ?? 'none') === id)
    const closed = list.filter(r => TRACKING_GROUPS[2].statuses.includes(r.status))
    return {
      id, name: list[0]?.clients?.name ?? 'Sem cliente', list,
      groups: TRACKING_GROUPS.map(g => list.filter(r => g.statuses.includes(r.status)).length),
      closedValue: closed.reduce((s, r) => s + (r.closed_value ?? r.value ?? 0), 0),
    }
  }).sort((a, b) => b.list.length - a.list.length)
  if (!data.length) return null
  return (
    <div>
      <p className="text-body font-semibold mb-3">Em que pé está cada cliente</p>
      <div className="bg-surface rounded-[18px] shadow-card overflow-hidden">
        <div className="hidden md:grid grid-cols-[minmax(0,2fr)_repeat(4,minmax(0,1fr))_minmax(0,1.2fr)] gap-3 px-4 py-3 text-caption text-muted-foreground border-b border-line">
          <span>Cliente</span>
          {TRACKING_GROUPS.map(g => <span key={g.key} className="flex items-center gap-2"><span className="w-2 h-2 rounded-full" style={{ background: g.color }} />{g.label}</span>)}
          <span className="text-right">Fechado</span>
        </div>
        <div className="divide-y divide-line">
          {data.map(c => (
            <div key={c.id}>
              <button onClick={() => setOpenId(openId === c.id ? null : c.id)}
                className="w-full grid grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,2fr)_repeat(4,minmax(0,1fr))_minmax(0,1.2fr)] gap-3 px-4 py-3 text-left hover:bg-surface-2/50 items-center">
                <span className="text-body font-semibold truncate flex items-center gap-2">
                  {openId === c.id ? <ChevronDown size={14} className="text-fg-3 shrink-0" /> : <ChevronRight size={14} className="text-fg-3 shrink-0" />}{c.name}
                </span>
                {c.groups.map((n, k) => (
                  <span key={k} className={`hidden md:block text-body tabular-nums ${n ? 'font-semibold' : 'text-fg-3'}`}>{n}</span>
                ))}
                <span className="text-body font-semibold tabular-nums text-right">{c.closedValue ? formatBRL(c.closedValue) : <span className="text-fg-3 font-normal">—</span>}</span>
              </button>
              {openId === c.id && (
                <div className="px-3 pb-3 grid grid-cols-1 md:grid-cols-2 gap-3">
                  {TRACKING_GROUPS.map(g => {
                    const list = c.list.filter(r => g.statuses.includes(r.status))
                    if (!list.length) return null
                    return (
                      <div key={g.key} className="space-y-2">
                        <p className="text-caption font-semibold flex items-center gap-2 px-1"><span className="w-2 h-2 rounded-full" style={{ background: g.color }} />{g.label} ({list.length})</p>
                        {list.map(r => <ContactLine key={r.id} row={r} today={today} onOpen={onOpen} />)}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
