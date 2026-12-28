'use client'

import { useState } from 'react'
import { Copy, Check } from 'lucide-react'
import { splitPlaceholders } from '@/lib/influencers/activations'

// Mensagem pronta com botão Copiar; o que ainda falta preencher aparece em destaque
export function MessageBox({ title, text }: { title: string; text: string }) {
  const [copied, setCopied] = useState(false)
  const parts = splitPlaceholders(text)
  const missing = parts.filter(p => p.missing).length
  async function copy() {
    try { await navigator.clipboard.writeText(text) } catch {
      const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove()
    }
    setCopied(true); setTimeout(() => setCopied(false), 1800)
  }
  return (
    <div className="bg-chrome border border-line rounded-lg">
      <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-line">
        <p className="text-[11px] font-medium text-muted-foreground truncate">{title}</p>
        <button onClick={copy} className={`flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-md transition-colors shrink-0 ${copied ? 'bg-success/15 text-success' : 'bg-ink text-on-ink hover:bg-ink-hover'}`}>
          {copied ? <><Check size={11} /> Copiado</> : <><Copy size={11} /> Copiar</>}
        </button>
      </div>
      <p className="px-3 py-2.5 text-[12px] leading-relaxed whitespace-pre-wrap">
        {parts.map((p, i) => p.missing
          ? <mark key={i} className="bg-warning/20 text-warning rounded px-0.5">{p.text}</mark>
          : <span key={i}>{p.text}</span>)}
      </p>
      {missing > 0 && <p className="px-3 pb-2 text-[11px] text-warning">{missing} campo{missing > 1 ? 's' : ''} em amarelo para preencher antes de enviar.</p>}
    </div>
  )
}
