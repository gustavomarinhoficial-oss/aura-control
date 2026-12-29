'use client'

import { useState } from 'react'
import { X, RotateCcw } from 'lucide-react'
import { type Template, TOKENS } from '@/lib/influencers/activations'

// Textos das mensagens-padrão, editáveis por todo mundo da equipe
export function TemplatesModal({ templates, onClose, onSaved }: { templates: Template[]; onClose: () => void; onSaved: (t: Template) => void }) {
  const [active, setActive] = useState(templates[0]?.key)
  const [drafts, setDrafts] = useState<Record<string, string>>(Object.fromEntries(templates.map(t => [t.key, t.body])))
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState('')
  const t = templates.find(x => x.key === active)

  async function save(reset = false) {
    if (!t) return
    setSaving(true); setMsg('')
    const res = await fetch('/api/influencers/templates', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(reset ? { key: t.key, reset: true } : { key: t.key, body: drafts[t.key] }) })
    const j = await res.json().catch(() => ({}))
    setSaving(false)
    if (!res.ok) { setMsg(j.error ?? 'Não foi possível salvar.'); return }
    setDrafts(d => ({ ...d, [t.key]: j.body }))
    onSaved(j)
    setMsg(reset ? 'Texto inicial restaurado.' : 'Salvo.')
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-sm" onClick={onClose}>
      <div className="w-full sm:max-w-2xl max-h-[92dvh] overflow-y-auto bg-surface-2/70 rounded-t-2xl sm:rounded-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-line">
          <p className="text-body font-semibold">Mensagens-padrão</p>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X size={16} /></button>
        </div>
        <div className="px-5 py-4 space-y-3">
          <div className="flex gap-1 flex-wrap">
            {templates.map((x, i) => (
              <button key={x.key} onClick={() => { setActive(x.key); setMsg('') }}
                className={`text-caption px-3 py-2 rounded-lg border ${active === x.key ? 'bg-ink text-on-ink border-ink' : 'border-line text-muted-foreground hover:text-foreground'}`}>
                Mensagem {i + 1}
              </button>
            ))}
          </div>
          {t && (
            <>
              <p className="text-caption text-muted-foreground">{t.title}{t.updated_by ? ` · editada por ${t.updated_by}` : ''}</p>
              <textarea value={drafts[t.key] ?? ''} onChange={e => setDrafts(d => ({ ...d, [t.key]: e.target.value }))} rows={12}
                className="w-full bg-surface border border-line rounded-lg px-3 py-2 text-body leading-relaxed focus:outline-none focus:border-ink resize-y" />
              <div className="bg-chrome border border-line rounded-lg p-3">
                <p className="text-caption font-medium mb-2">Campos que o Hub preenche sozinho</p>
                <ul className="space-y-1">
                  {TOKENS.map(k => <li key={k.token} className="text-caption text-muted-foreground"><span className="text-foreground font-mono">{k.token}</span> · {k.from}</li>)}
                </ul>
                <p className="text-caption text-muted-foreground mt-2">Qualquer outro [campo] fica em amarelo para preencher na hora de enviar.</p>
              </div>
            </>
          )}
          {msg && <p className="text-caption text-muted-foreground">{msg}</p>}
        </div>
        <div className="px-5 py-4 border-t border-line flex gap-2">
          <button onClick={() => save(true)} disabled={saving} className="flex items-center gap-2 text-caption border border-line px-3 py-2 rounded-lg text-muted-foreground hover:text-foreground disabled:opacity-50"><RotateCcw size={12} /> Texto inicial</button>
          <button onClick={() => save()} disabled={saving} className="flex-1 text-body bg-ink text-on-ink py-2 rounded-lg hover:bg-ink-hover disabled:opacity-50">{saving ? 'Salvando...' : 'Salvar mensagem'}</button>
        </div>
      </div>
    </div>
  )
}
