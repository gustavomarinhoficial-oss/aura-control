'use client'

import { useState } from 'react'
import { RotateCcw, MessageSquareText } from 'lucide-react'
import { BigModal, bigSubmitCls, bigInputCls } from '@/components/ui/BigModal'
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
    <div className="relative z-[60]" onClick={e => e.stopPropagation()}>
    <BigModal icon={MessageSquareText} title="Mensagens-padrão" subtitle="Textos usados com os influenciadores, editáveis por toda a equipe" width={760} onClose={onClose}
      footer={<>
        <button onClick={() => save(true)} disabled={saving} className="mr-auto h-12 md:h-11 px-5 rounded-full bg-surface shadow-card inline-flex items-center gap-2 text-body font-medium text-muted-foreground hover:text-foreground disabled:opacity-50"><RotateCcw size={16} /> Texto inicial</button>
        <button onClick={() => save()} disabled={saving} className={bigSubmitCls}>{saving ? 'Salvando...' : 'Salvar mensagem'}</button>
      </>}>
        <div className="space-y-5">
          <div className="flex gap-2 flex-wrap">
            {templates.map((x, i) => (
              <button key={x.key} onClick={() => { setActive(x.key); setMsg('') }}
                className={`h-10 px-4 rounded-full text-body font-medium transition-colors ${active === x.key ? 'bg-ink text-on-ink' : 'bg-surface shadow-card text-fg-2 hover:text-ink'}`}>
                Mensagem {i + 1}
              </button>
            ))}
          </div>
          {t && (
            <>
              <p className="text-caption text-muted-foreground">{t.title}{t.updated_by ? ` · editada por ${t.updated_by}` : ''}</p>
              <textarea value={drafts[t.key] ?? ''} onChange={e => setDrafts(d => ({ ...d, [t.key]: e.target.value }))} rows={12}
                className={`${bigInputCls} leading-relaxed resize-y`} />
              <div className="bg-surface/60 rounded-[18px] p-4">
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
    </BigModal>
    </div>
  )
}
