'use client'

import { useState } from 'react'
import { UserPlus } from 'lucide-react'
import { HubSelect } from '@/components/ui/HubSelect'
import { BigModal, bigSubmitCls, bigInputCls } from '@/components/ui/BigModal'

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
    <BigModal icon={UserPlus} title="Novo cliente" subtitle="Contato, início, vencimento e contrato" width={720} onClose={onClose}
      footer={<button type="submit" form="new-client-form" disabled={saving} className={bigSubmitCls}>{saving ? 'Salvando...' : 'Criar cliente'}</button>}>
        <form id="new-client-form" onSubmit={handleSubmit} className="space-y-5">
          <Field label="Nome *" value={form.name} onChange={v => set('name', v)} placeholder="Nome do cliente" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Email" value={form.email} onChange={v => set('email', v)} placeholder="email@cliente.com" type="email" />
            <Field label="Telefone" value={form.phone} onChange={v => set('phone', v)} placeholder="(11) 99999-9999" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Cliente desde" value={form.started_at} onChange={v => set('started_at', v)} type="date" />
          <div>
            <label className="block text-caption font-semibold text-fg-2 mb-2">Dia de vencimento</label>
            <HubSelect
              value={form.billing_day}
              onChange={e => set('billing_day', e.target.value)}
              className={bigInputCls}
            >
              <option value="">Não definido</option>
              {Array.from({ length: 28 }, (_, i) => i + 1).map(d => <option key={d} value={d}>Todo dia {d}</option>)}
            </HubSelect>
            <p className="text-caption text-muted-foreground mt-1">Dia do mês em que as cobranças vencem para este cliente.</p>
          </div>
          </div>
          <div>
            <Field label="Fim do contrato" value={form.contract_end} onChange={v => set('contract_end', v)} type="date" />
            <p className="text-caption text-muted-foreground mt-1">Deixe vazio se o contrato não tem fim. O Hub avisa quando entrar no último mês.</p>
          </div>
          <div>
            <label className="block text-caption font-semibold text-fg-2 mb-2">Observações</label>
            <textarea
              value={form.notes}
              onChange={e => set('notes', e.target.value)}
              rows={3}
              className={`${bigInputCls} resize-none`}
              placeholder="Observações opcionais..."
            />
          </div>
          {error && <p className="text-caption text-destructive">{error}</p>}
        </form>
    </BigModal>
  )
}

function Field({ label, value, onChange, placeholder, type = 'text' }: {
  label: string; value: string; onChange: (v: string) => void; placeholder?: string; type?: string
}) {
  return (
    <div>
      <label className="block text-caption font-semibold text-fg-2 mb-2">{label}</label>
      <input
        type={type}
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        className={bigInputCls}
      />
    </div>
  )
}
