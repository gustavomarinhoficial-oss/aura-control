'use client'

import { useState } from 'react'
import { Check, ChevronDown, ChevronRight, Copy, MessageCircle, Phone, ListChecks, Lightbulb, Undo2, CircleCheck, AlertCircle } from 'lucide-react'
import { OUTBOUND_PLAYBOOK, fillScript, addBusinessDays, dueLabel, currentStep, localToday, type PlaybookStep } from '@/lib/pipeline/outboundPlaybook'

const CHANNEL = {
  whatsapp: { icon: MessageCircle, label: 'WhatsApp', color: '#22c55e' },
  ligacao:  { icon: Phone,         label: 'Ligação',  color: '#60a5fa' },
  acao:     { icon: ListChecks,    label: 'Fazer',    color: '#efefef' },
} as const

function waLink(phone: string | null, text: string): string | null {
  const digits = (phone ?? '').replace(/\D/g, '')
  if (digits.length < 10) return null
  const full = digits.length <= 11 ? `55${digits}` : digits
  return `https://wa.me/${full}?text=${encodeURIComponent(text)}`
}

function ScriptActions({ text, phone, whatsapp }: { text: string; phone: string | null; whatsapp: boolean }) {
  const [copied, setCopied] = useState(false)
  const wa = whatsapp ? waLink(phone, text) : null
  async function copy() {
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1500) } catch {}
  }
  return (
    <div className="flex gap-2 flex-wrap">
      <button onClick={copy} className="flex items-center gap-1.5 text-[11px] border border-[#2a2a2a] hover:border-[#efefef] rounded-lg px-2.5 py-1.5 transition-colors">
        {copied ? <><Check size={11} /> Copiado</> : <><Copy size={11} /> Copiar</>}
      </button>
      {wa && (
        <a href={wa} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 text-[11px] bg-[#22c55e]/15 text-[#22c55e] border border-[#22c55e]/30 hover:bg-[#22c55e]/25 rounded-lg px-2.5 py-1.5 transition-colors">
          <MessageCircle size={11} /> Abrir no WhatsApp
        </a>
      )}
    </div>
  )
}

const ScriptBox = ({ text }: { text: string }) => (
  <p className="text-xs leading-relaxed whitespace-pre-line text-[#d4d4d4] bg-[#0d0d0d] border border-[#222] rounded-lg p-3 max-h-72 overflow-y-auto">{text}</p>
)

// Linha recolhível (usada na cadência completa e nos scripts de apoio)
function StepRow({ step, label, state, contactName, phone, myName }: {
  step: PlaybookStep; label: string; state?: 'done' | 'current' | 'next'; contactName: string | null; phone: string | null; myName: string
}) {
  const [open, setOpen] = useState(false)
  const ch = CHANNEL[step.channel]
  const text = step.text ? fillScript(step.text, contactName, myName) : ''
  return (
    <div className={`border rounded-lg ${state === 'current' ? 'border-[#efefef]/40 bg-[#1a1a1a]' : 'border-[#2a2a2a] bg-[#151515]'} ${state === 'done' ? 'opacity-50' : ''}`}>
      <button onClick={() => setOpen(v => !v)} className="w-full flex items-center gap-2.5 px-3 py-2 text-left">
        {state === 'done' ? <CircleCheck size={13} className="text-[#22c55e] shrink-0" /> : <ch.icon size={13} style={{ color: ch.color }} className="shrink-0" />}
        <div className="flex-1 min-w-0">
          <p className="text-[10px] text-muted-foreground">{label}</p>
          <p className={`text-xs font-medium ${state === 'done' ? 'line-through' : ''}`}>{step.title}</p>
        </div>
        {step.text && (open ? <ChevronDown size={13} className="text-muted-foreground" /> : <ChevronRight size={13} className="text-muted-foreground" />)}
      </button>
      {open && step.text && (
        <div className="px-3 pb-3 space-y-2">
          {step.goal && <p className="text-[11px] text-[#f59e0b]">{step.goal}</p>}
          <ScriptBox text={text} />
          <ScriptActions text={text} phone={phone} whatsapp={step.channel === 'whatsapp'} />
        </div>
      )}
    </div>
  )
}

// O que fazer agora com o lead: mostra um passo por vez da cadência do estágio, com prazo.
// Concluir leva pro próximo passo; dá pra ver a cadência inteira embaixo.
export function OutboundGuide({ stage, contactName, phone, myName, step, startedAt, onStep }: {
  stage: string; contactName: string | null; phone: string | null; myName: string
  step: number | null | undefined; startedAt: string | null | undefined
  onStep: (next: number) => void
}) {
  const pb = OUTBOUND_PLAYBOOK[stage]
  const [showAll, setShowAll] = useState(false)
  const [showTips, setShowTips] = useState(false)
  if (!pb) return null
  const start = startedAt || localToday()
  const cur = currentStep(stage, step, start)!
  const labelOf = (s: PlaybookStep, i: number) => {
    if (s.day !== undefined && !s.when) return `Dia ${s.day + 1} · ${dueLabel(addBusinessDays(start, s.day))}`
    return s.when ?? `Passo ${i + 1}`
  }

  return (
    <div className="space-y-3">
      <p className="text-xs leading-relaxed text-muted-foreground">{pb.summary}</p>

      {cur.done ? (
        <div className="border border-[#22c55e]/30 bg-[#22c55e]/10 rounded-lg p-3 space-y-2">
          <p className="text-xs font-medium text-[#22c55e] flex items-center gap-1.5"><CircleCheck size={13} /> Todos os passos concluídos</p>
          <p className="text-xs text-[#d4d4d4]">{pb.doneHint}</p>
          {cur.total > 0 && (
            <button onClick={() => onStep(cur.total - 1)} className="flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground"><Undo2 size={11} /> Voltar um passo</button>
          )}
        </div>
      ) : (() => {
        const s = cur.step
        const ch = CHANNEL[s.channel]
        const text = s.text ? fillScript(s.text, contactName, myName) : ''
        return (
          <div className={`border rounded-xl p-3 space-y-2.5 ${cur.late ? 'border-[#ef4444]/50 bg-[#ef4444]/5' : 'border-[#efefef]/25 bg-[#1a1a1a]'}`}>
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="flex items-center justify-center w-7 h-7 rounded-lg shrink-0" style={{ background: ch.color + '1f' }}>
                  <ch.icon size={14} style={{ color: ch.color }} />
                </span>
                <div className="min-w-0">
                  <p className="text-[10px] text-muted-foreground">Passo {cur.idx + 1} de {cur.total} · {ch.label}</p>
                  <p className="text-sm font-semibold leading-tight">{s.title}</p>
                </div>
              </div>
              {cur.due ? (
                <span className={`shrink-0 flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-full ${cur.late ? 'bg-[#ef4444]/15 text-[#ef4444]' : 'bg-[#efefef]/10 text-[#efefef]'}`}>
                  {cur.late && <AlertCircle size={10} />} {cur.late ? `Atrasado · era ${dueLabel(cur.due)}` : `Prazo: ${dueLabel(cur.due)}`}
                </span>
              ) : s.when ? (
                <span className="shrink-0 text-[11px] text-muted-foreground bg-[#efefef]/5 px-2 py-0.5 rounded-full">{s.when}</span>
              ) : null}
            </div>
            {s.goal && <p className="text-[11px] text-[#f59e0b]">{s.goal}</p>}
            {text && <ScriptBox text={text} />}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              {text ? <ScriptActions text={text} phone={phone} whatsapp={s.channel === 'whatsapp'} /> : <span />}
              <div className="flex items-center gap-2">
                {cur.idx > 0 && (
                  <button onClick={() => onStep(cur.idx - 1)} title="Voltar um passo" className="text-muted-foreground hover:text-foreground p-1.5"><Undo2 size={13} /></button>
                )}
                <button onClick={() => onStep(cur.idx + 1)} className="flex items-center gap-1.5 text-[11px] font-medium bg-[#efefef] hover:bg-[#d9d9d9] text-[#111111] rounded-lg px-3 py-1.5 transition-colors">
                  <Check size={12} /> Concluir{cur.idx + 1 < cur.total ? ' e ir pro próximo' : ''}
                </button>
              </div>
            </div>
          </div>
        )
      })()}

      {pb.tips && (
        <div>
          <button onClick={() => setShowTips(v => !v)} className="flex items-center gap-1.5 text-[11px] text-[#f59e0b] hover:underline">
            <Lightbulb size={11} /> {showTips ? 'Esconder' : 'Ver'} as regras da ligação
          </button>
          {showTips && (
            <ul className="mt-2 space-y-1 text-[11px] text-muted-foreground list-disc pl-4">
              {pb.tips.map(t => <li key={t}>{t}</li>)}
            </ul>
          )}
        </div>
      )}

      {pb.extras && pb.extras.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Scripts de apoio</p>
          {pb.extras.map((s, i) => <StepRow key={i} step={s} label="Se precisar" contactName={contactName} phone={phone} myName={myName} />)}
        </div>
      )}

      {pb.steps.length > 1 && (
        <div>
          <button onClick={() => setShowAll(v => !v)} className="flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground">
            {showAll ? <ChevronDown size={12} /> : <ChevronRight size={12} />} Ver a cadência completa ({pb.steps.length} passos)
          </button>
          {showAll && (
            <div className="space-y-1.5 mt-2">
              {pb.steps.map((s, i) => (
                <StepRow key={i} step={s} label={labelOf(s, i)} state={i < cur.idx ? 'done' : i === cur.idx && !cur.done ? 'current' : 'next'}
                  contactName={contactName} phone={phone} myName={myName} />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export const hasOutboundGuide = (stage: string) => stage in OUTBOUND_PLAYBOOK
