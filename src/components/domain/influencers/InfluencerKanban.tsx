'use client'

import { useState } from 'react'
import { ChevronRight, MessageSquare, CheckCircle2, Plus, Target } from 'lucide-react'
import { type InfluencerRow, igHandle } from '@/lib/influencers/contacts'
import { type Activation, STAGES } from '@/lib/influencers/activations'
import { awaitsApproval } from '@/lib/influencers/deals'
import { formatBRL } from '@/lib/utils/format'
import type { MemberLite } from './InfluencerMyView'

// Em que etapa do processo o contato está (1 é só para os pedidos dos clientes)
export function contactStage(r: InfluencerRow): number | null {
  if (r.status === 'recusado' || r.status === 'sem_resposta') return null
  if (r.status === 'publicado') return 7
  if (r.status === 'aguardando_aprovacao' || r.status === 'video_gravado' || awaitsApproval(r)) return 6
  if (r.status === 'fechado') return 5
  if (r.status === 'negociando') return 4
  if (r.finalist && r.client_decision === 'aprovado') return 4
  if (r.finalist && r.client_decision !== 'recusado') return 3
  return 2
}

export function Avatar({ name, photo, size = 36 }: { name: string; photo?: string | null; size?: number }) {
  const [broken, setBroken] = useState(false)
  if (photo && !broken) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={photo} alt="" loading="lazy" onError={() => setBroken(true)} className="rounded-full object-cover shrink-0 bg-surface-2" style={{ width: size, height: size }} />
  }
  const letter = name.replace(/^@/, '').trim()[0]?.toUpperCase() ?? '?'
  return <span className="rounded-full bg-surface-3 text-fg-2 flex items-center justify-center font-semibold shrink-0" style={{ width: size, height: size, fontSize: size * 0.4 }}>{letter}</span>
}

const PREVIEW = 6

export function InfluencerKanban({ rows, activations, members = [], me, onOpen, onOpenActivation, onNewActivation, onGuide }: {
  rows: InfluencerRow[]; activations: Activation[]; members?: MemberLite[]; me?: string; onGuide?: (n: number) => void
  onOpen: (r: InfluencerRow) => void; onOpenActivation: (a: Activation) => void; onNewActivation: () => void
}) {
  const [expanded, setExpanded] = useState<Set<number>>(new Set())
  const toggle = (n: number) => setExpanded(s => { const x = new Set(s); if (x.has(n)) x.delete(n); else x.add(n); return x })
  const briefs = activations.filter(a => a.status === 'andamento' && a.stage === 1)

  return (
    <div className="overflow-x-auto pb-4 -mx-1 px-1" style={{ scrollbarWidth: 'thin' }}>
      <div className="grid gap-3 min-w-[1180px]" style={{ gridTemplateColumns: `repeat(${STAGES.length}, minmax(0, 1fr))` }}>
        {STAGES.map(st => {
          const list = st.n === 1 ? [] : rows.filter(r => contactStage(r) === st.n)
          const count = st.n === 1 ? briefs.length : list.length
          const open = expanded.has(st.n)
          const shown = open ? list : list.slice(0, PREVIEW)
          const mine = !!me && [st.owner, st.alt, st.support].some(n => n && n.toLowerCase() === me.toLowerCase())
          return (
            <div key={st.n} className={`rounded-[18px] flex flex-col min-w-0 border transition-opacity ${me && !mine ? 'opacity-60 hover:opacity-100' : ''} ${mine ? 'border-2' : ''}`}
              style={{
                background: `color-mix(in srgb, ${st.color} ${mine ? 14 : 7}%, var(--surface))`,
                borderColor: mine ? st.color : `color-mix(in srgb, ${st.color} 22%, transparent)`,
                boxShadow: mine && count > 0 ? `0 0 0 4px color-mix(in srgb, ${st.color} 18%, transparent), 0 0 28px color-mix(in srgb, ${st.color} 35%, transparent)` : undefined,
              }}>
              {mine && (
                <div className="flex items-center justify-center gap-2 py-1.5 text-caption font-bold text-white rounded-t-[16px]" style={{ background: st.color }}>
                  {count > 0 && <span className="relative flex w-2 h-2"><span className="absolute inset-0 rounded-full bg-white animate-ping" /><span className="relative w-2 h-2 rounded-full bg-white" /></span>}
                  {count > 0 ? `Seu foco · ${count} para fazer` : 'Sua etapa · nada pendente'}
                </div>
              )}
              <div className={`px-3 pt-3 pb-2 ${mine ? "" : "rounded-t-[18px]"}`} style={{ background: `color-mix(in srgb, ${st.color} 16%, transparent)` }}>
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full flex items-center justify-center text-caption font-bold text-white shrink-0" style={{ background: st.color }}>{st.n}</span>
                  <button type="button" onClick={() => onGuide?.(st.n)} title="Ver o passo a passo desta etapa" className="text-caption font-semibold leading-tight flex-1 min-w-0 text-left truncate hover:underline">{st.short}</button>
                  <span className="text-caption font-semibold bg-canvas/60 rounded-full px-2 py-0.5 tabular-nums">{count}</span>
                </div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-2">
                  {[st.owner, ...(st.alt ? [st.alt] : []), ...(st.support ? [st.support] : [])].map(n => {
                    const m = members.find(x => x.name.split(' ')[0].toLowerCase() === n.toLowerCase())
                    return (
                      <span key={n} className="flex items-center gap-1 text-caption text-fg-2">
                        {m?.avatar_url
                          // eslint-disable-next-line @next/next/no-img-element
                          ? <img src={m.avatar_url} alt="" className="w-5 h-5 rounded-full object-cover" />
                          : <span className="w-5 h-5 rounded-full bg-surface-3 text-[10px] flex items-center justify-center font-semibold">{n[0]}</span>}
                        {n}
                      </span>
                    )
                  })}
                </div>
              </div>

              <div className="p-2 space-y-2 flex-1">
                {st.n === 1 && (
                  <>
                    {briefs.map(a => (
                      <button key={a.id} onClick={() => onOpenActivation(a)} className="w-full text-left bg-canvas/70 hover:bg-canvas rounded-[14px] p-3 shadow-card">
                        <p className="text-body font-semibold truncate flex items-center gap-2"><Target size={14} className="shrink-0" style={{ color: st.color }} />{a.clients?.name ?? 'Sem cliente'}</p>
                        <p className="text-caption text-muted-foreground line-clamp-2 mt-1">{a.objective || 'Objetivo a definir'}</p>
                        <span className="inline-block mt-2 text-caption font-semibold bg-surface-2 rounded-full px-2 py-1">{a.budget_open ? 'Sem verba definida' : a.budget ? formatBRL(a.budget) : 'Verba a definir'}</span>
                      </button>
                    ))}
                    <button onClick={onNewActivation} className="w-full h-10 rounded-[14px] border border-dashed border-line-strong text-caption font-medium text-fg-2 hover:text-ink hover:border-ink inline-flex items-center justify-center gap-2">
                      <Plus size={14} /> Novo pedido de cliente
                    </button>
                  </>
                )}
                {shown.map(r => {
                  const handle = igHandle(r)
                  const done = r.status === 'publicado' && !!(r.reach || r.views || r.interactions)
                  const val = r.closed_value ?? r.value
                  return (
                    <button key={r.id} onClick={() => onOpen(r)} className="w-full text-left bg-canvas/70 hover:bg-canvas rounded-[14px] p-3 shadow-card">
                      <div className="flex items-center gap-2 min-w-0">
                        <Avatar name={handle ?? r.name} photo={r.photo_url} size={32} />
                        <div className="min-w-0 flex-1">
                          <p className="text-caption font-semibold truncate">{handle ?? r.name}</p>
                          <p className="text-caption text-muted-foreground truncate">{r.clients?.name ?? 'Sem cliente'}</p>
                        </div>
                        {done ? <CheckCircle2 size={16} className="text-success shrink-0" /> : r.notes ? <MessageSquare size={14} className="text-fg-3 shrink-0" /> : null}
                      </div>
                      {val ? <span className="inline-block mt-2 text-caption font-semibold bg-surface-2 rounded-full px-2 py-1 tabular-nums">{formatBRL(val)}</span> : null}
                    </button>
                  )
                })}
                {st.n !== 1 && list.length === 0 && <p className="text-caption text-fg-3 text-center py-6">Ninguém aqui</p>}
              </div>

              {list.length > PREVIEW && (
                <button onClick={() => toggle(st.n)} className="mx-2 mb-2 h-9 rounded-[12px] text-caption font-medium text-fg-2 hover:text-ink hover:bg-canvas/50 inline-flex items-center justify-center gap-1 border-t border-line">
                  {open ? 'Mostrar menos' : <>Ver todos ({list.length}) <ChevronRight size={14} /></>}
                </button>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

// Faixa "Pipeline de influência": as 7 etapas com quem cuida (clicar abre o passo a passo)
export function InfluencePipeline({ members, onOpen }: { members: MemberLite[]; onOpen: (screen: number) => void }) {
  const photoOf = (name: string) => members.find(m => m.name.split(' ')[0].toLowerCase() === name.toLowerCase())
  return (
    <div className="bg-surface rounded-[22px] shadow-card p-4 md:p-5">
      <div className="flex items-start justify-between gap-3 mb-3">
        <div>
          <p className="text-title font-bold tracking-tight">Pipeline de influência</p>
          <p className="text-caption text-muted-foreground">Etapas do processo e quem cuida de cada uma. Clique para ver o passo a passo.</p>
        </div>
        <button onClick={() => onOpen(0)} className="h-9 px-4 rounded-full bg-surface-2 hover:bg-surface-3 text-caption font-semibold shrink-0">Como funciona</button>
      </div>
      <div className="flex items-stretch gap-1 overflow-x-auto pb-1" style={{ scrollbarWidth: 'none' }}>
        {STAGES.map((s, k) => (
          <div key={s.n} className="flex items-center gap-1 shrink-0 lg:flex-1 lg:min-w-0">
            <button onClick={() => onOpen(s.n)} title={s.label}
              className="flex-1 min-w-[132px] text-left rounded-[14px] border border-line hover:border-line-strong bg-surface-2/40 px-3 py-2">
              <p className="text-caption font-semibold flex items-center gap-2 truncate">
                <span className="w-5 h-5 rounded-full flex items-center justify-center text-white font-bold shrink-0" style={{ background: s.color }}>{s.n}</span>
                <span className="truncate">{s.short}</span>
              </p>
              <div className="flex items-center gap-1 mt-1 pl-1">
                {[s.owner, ...(s.alt ? [s.alt] : []), ...(s.support ? [s.support] : [])].map(n => {
                  const m = photoOf(n)
                  return (
                    <span key={n} className="flex items-center gap-1 text-caption text-muted-foreground mr-1">
                      {m?.avatar_url
                        // eslint-disable-next-line @next/next/no-img-element
                        ? <img src={m.avatar_url} alt="" className="w-4 h-4 rounded-full object-cover" />
                        : <span className="w-4 h-4 rounded-full bg-surface-3 text-[9px] flex items-center justify-center font-semibold">{n[0]}</span>}
                      {n}
                    </span>
                  )
                })}
              </div>
            </button>
            {k < STAGES.length - 1 && <ChevronRight size={14} className="text-fg-3 shrink-0" />}
          </div>
        ))}
      </div>
    </div>
  )
}
