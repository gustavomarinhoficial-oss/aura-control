'use client'

import { useState } from 'react'
import { X } from 'lucide-react'
import { HubSelect } from '@/components/ui/HubSelect'

interface Props {
  onClose: () => void
  onCreated: () => void
}

export function NewClientModal({ onClose, onCreated }: Props) {
  const [form, setForm] = useState({
    name: '', email: '', phone: '', started_at: new Date().toISOString().split('T')[0], notes: '', billing_day: '', contract_end: '',
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  function set(k: string, v: string) { setForm(f => ({ ...f, [k]: v })) }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.name.trim()) { setError('Nome é obrigatório'); return }
    setSaving(true)
    setError('')
    const res = await fetch('/api/clients', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) })
    if (!res.ok) { setError('Erro ao criar cliente'); setSaving(false); return }
    onCreated()
  }

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4 backdrop-blur-sm">
      <div className="bg-surface rounded-2xl w-full max-w-md shadow-float">
        <div className="flex items-center justify-between px-6 py-4 border-b border-line">
          <h2 className="text-body font-semibold">Novo cliente</h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground transition-colors"><X size={16} /></button>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <Field label="Nome *" value={form.name} onChange={v => set('name', v)} placeholder="Nome do cliente" />
          <Field label="Email" value={form.email} onChange={v => set('email', v)} placeholder="email@cliente.com" type="email" />
          <Field label="Telefone" value={form.phone} onChange={v => set('phone', v)} placeholder="(11) 99999-9999" />
          <Field label="Cliente desde" value={form.started_at} onChange={v => set('started_at', v)} type="date" />
          <div>
            <label className="block text-caption text-muted-foreground mb-2">Dia de vencimento</label>
            <HubSelect
              value={form.billing_day}
              onChange={e => set('billing_day', e.target.value)}
              className="w-full bg-canvas border border-line rounded-lg px-3 py-3 text-body text-foreground focus:outline-none focus:border-ink transition-colors"
            >
              <option value="">Não definido</option>
              {Array.from({ length: 28 }, (_, i) => i + 1).map(d => <option key={d} value={d}>Todo dia {d}</option>)}
            </HubSelect>
            <p className="text-caption text-muted-foreground mt-1">Dia do mês em que as cobranças vencem para este cliente.</p>
          </div>
          <div>
            <Field label="Fim do contrato" value={form.contract_end} onChange={v => set('contract_end', v)} type="date" />
            <p className="text-caption text-muted-foreground mt-1">Deixe vazio se o contrato não tem fim. O Hub avisa quando entrar no último mês.</p>
          </div>
          <div>
            <label className="block text-caption text-muted-foreground mb-2">Observações</label>
            <textarea
              value={form.notes}
              onChange={e => set('notes', e.target.value)}
              rows={3}
              className="w-full bg-canvas border border-line rounded-lg px-3 py-3 text-body text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-ink transition-colors resize-none"
              placeholder="Observações opcionais..."
            />
          </div>
          {error && <p className="text-caption text-destructive">{error}</p>}
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose} className="flex-1 border border-line text-body font-medium py-3 rounded-lg hover:bg-surface-2 transition-colors">Cancelar</button>
            <button type="submit" disabled={saving} className="flex-1 bg-ink hover:bg-ink-hover text-on-ink text-body font-medium py-3 rounded-lg transition-colors disabled:opacity-50">
              {saving ? 'Salvando...' : 'Criar cliente'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

function Field({ label, value, onChange, placeholder, type = 'text' }: {
  label: string; value: string; onChange: (v: string) => void; placeholder?: string; type?: string
}) {
  return (
    <div>
      <label className="block text-caption text-muted-foreground mb-2">{label}</label>
      <input
        type={type}
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full bg-canvas border border-line rounded-lg px-3 py-3 text-body text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-ink transition-colors"
      />
    </div>
  )
}
