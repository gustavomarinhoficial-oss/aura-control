'use client'

import { useState } from 'react'
import { Check, ChevronDown, ChevronRight, Copy, MessageCircle, Phone, ListChecks, Lightbulb } from 'lucide-react'
import { OUTBOUND_PLAYBOOK, fillScript, type PlaybookStep } from '@/lib/pipeline/outboundPlaybook'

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

function Step({ step, contactName, phone, myName, open, onToggle }: {
  step: PlaybookStep; contactName: string | null; phone: string | null; myName: string; open: boolean; onToggle: () => void
}) {
  const [copied, setCopied] = useState(false)
  const ch = CHANNEL[step.channel]
  const text = step.text ? fillScript(step.text, contactName, myName) : ''
  const wa = step.channel === 'whatsapp' && text ? waLink(phone, text) : null

  async function copy() {
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1500) } catch {}
  }

  return (
    <div className="border border-[#2a2a2a] rounded-lg bg-[#151515]">
      <button onClick={onToggle} className="w-full flex items-center gap-2.5 px-3 py-2.5 text-left">
        <ch.icon size={13} style={{ color: ch.color }} className="shrink-0" />
        <div className="flex-1 min-w-0">
          <p className="text-[11px] text-muted-foreground">{step.when}</p>
          <p className="text-xs font-medium">{step.title}</p>
        </div>
        {step.text && (open ? <ChevronDown size={13} className="text-muted-foreground" /> : <ChevronRight size={13} className="text-muted-foreground" />)}
      </button>
      {open && step.text && (
        <div className="px-3 pb-3 space-y-2">
          {step.goal && <p className="text-[11px] text-[#f59e0b]">Objetivo: {step.goal}</p>}
          <p className="text-xs leading-relaxed whitespace-pre-line text-[#d4d4d4] bg-[#0d0d0d] border border-[#222] rounded-lg p-3 max-h-80 overflow-y-auto">{text}</p>
          <div className="flex gap-2">
            <button onClick={copy} className="flex items-center gap-1.5 text-[11px] border border-[#2a2a2a] hover:border-[#efefef] rounded-lg px-2.5 py-1.5 transition-colors">
              {copied ? <><Check size={11} /> Copiado</> : <><Copy size={11} /> Copiar</>}
            </button>
            {wa && (
              <a href={wa} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 text-[11px] bg-[#22c55e]/15 text-[#22c55e] border border-[#22c55e]/30 hover:bg-[#22c55e]/25 rounded-lg px-2.5 py-1.5 transition-colors">
                <MessageCircle size={11} /> Abrir no WhatsApp
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

// O que fazer agora com o lead, conforme o estágio do Outbound
export function OutboundGuide({ stage, contactName, phone, myName }: { stage: string; contactName: string | null; phone: string | null; myName: string }) {
  const pb = OUTBOUND_PLAYBOOK[stage]
  const [open, setOpen] = useState<number | null>(0)
  const [showTips, setShowTips] = useState(false)
  if (!pb) return null

  return (
    <div className="space-y-2.5">
      <p className="text-xs leading-relaxed text-[#d4d4d4]">{pb.summary}</p>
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
      <div className="space-y-1.5">
        {pb.steps.map((s, i) => (
          <Step key={i} step={s} contactName={contactName} phone={phone} myName={myName} open={open === i} onToggle={() => setOpen(open === i ? null : i)} />
        ))}
      </div>
    </div>
  )
}

export const hasOutboundGuide = (stage: string) => stage in OUTBOUND_PLAYBOOK
