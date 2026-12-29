'use client'

import { useState } from 'react'
import { Sparkles, Loader2 } from 'lucide-react'
import { VoiceDictation } from './VoiceDictation'

// Caixa "escreva ou fale": a pessoa digita (ou dita) do jeito dela e a IA preenche o formulário abaixo.
export function SmartFill<T>({ me, endpoint, placeholder, onResult, initialText = '' }: {
  me: string
  endpoint: string
  placeholder: string
  onResult: (draft: T, transcript: string) => void
  initialText?: string
}) {
  const [text, setText] = useState(initialText)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function fill() {
    if (!text.trim() || busy) return
    setBusy(true); setError('')
    const fd = new FormData()
    fd.append('text', text.trim())
    fd.append('me', me)
    try {
      const res = await fetch(endpoint, { method: 'POST', body: fd })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) setError(d.error ?? 'Não consegui entender. Tente escrever de outro jeito.')
      else onResult(d.draft as T, d.transcript as string)
    } catch { setError('Sem conexão. Tente de novo.') }
    setBusy(false)
  }

  return (
    <div className="rounded-[18px] bg-surface shadow-card p-4 mb-6">
      <div className="flex items-center gap-2 mb-2 text-fg-2">
        <Sparkles size={16} strokeWidth={1.8} />
        <p className="text-body font-semibold text-foreground">Escreva ou fale do seu jeito</p>
      </div>
      <textarea value={text} onChange={e => setText(e.target.value)} rows={2} placeholder={placeholder}
        onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); fill() } }}
        className="w-full bg-transparent text-body placeholder:text-muted-foreground focus:outline-none resize-none" />
      <div className="flex items-center justify-between gap-3 mt-2">
        <p className="text-caption text-muted-foreground hidden sm:block">A IA preenche os campos abaixo para você conferir.</p>
        <div className="flex items-center gap-2 ml-auto">
          <VoiceDictation<T> compact me={me} endpoint={endpoint} onResult={(d, t) => { setText(t); onResult(d, t) }} />
          <button type="button" onClick={fill} disabled={!text.trim() || busy}
            className="h-11 px-5 rounded-full bg-ink text-on-ink text-body font-semibold inline-flex items-center gap-2 disabled:opacity-40">
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />} Preencher
          </button>
        </div>
      </div>
      {error && <p className="text-caption text-danger mt-2">{error}</p>}
    </div>
  )
}
