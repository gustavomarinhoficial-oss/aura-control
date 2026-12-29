'use client'

import { useState } from 'react'
import { Target } from 'lucide-react'
import { BigModal, bigSubmitCls, bigInputCls } from '@/components/ui/BigModal'
import { currentPeriod } from '@/lib/utils/format'
import { HubSelect } from '@/components/ui/HubSelect'

interface Props { onClose: () => void; onCreated: () => void }

export function NewGoalModal({ onClose, onCreated }: Props) {
  const [form, setForm] = useState({ period: currentPeriod(), type: 'mrr', target_value: '' })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  function set(k: string, v: string) { setForm(f => ({ ...f, [k]: v })) }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.target_value) { setError('Informe o valor da meta'); return }
    setSaving(true)
    const res = await fetch('/api/goals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...form, target_value: parseFloat(form.target_value) }),
    })
    if (!res.ok) { setError('Erro ao criar meta'); setSaving(false); return }
    onCreated()
  }

  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(new Date().getFullYear(), new Date().getMonth() - 3 + i)
    const val = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    const label = d.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
    return { val, label }
  })

  return (
    <BigModal icon={Target} title="Nova meta" subtitle="Meta de receita ou de clientes para o mês" width={640} onClose={onClose}
      footer={<button type="submit" form="new-goal-form" disabled={saving} className={bigSubmitCls}>{saving ? 'Salvando...' : 'Criar meta'}</button>}>
        <form id="new-goal-form" onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="block text-caption font-semibold text-fg-2 mb-2">Período</label>
            <HubSelect
              value={form.period}
              onChange={e => set('period', e.target.value)}
              className={`${bigInputCls} capitalize`}
            >
              {months.map(m => <option key={m.val} value={m.val} className="capitalize">{m.label}</option>)}
            </HubSelect>
          </div>
          <div>
            <label className="block text-caption font-semibold text-fg-2 mb-2">Tipo de meta</label>
            <div className="flex gap-2">
              {[{ v: 'mrr', l: 'MRR (receita)' }, { v: 'clientes', l: 'Nº de clientes' }].map(({ v, l }) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => set('type', v)}
                  className={`flex-1 h-11 rounded-full text-body font-medium transition-colors ${
                    form.type === v
                      ? 'bg-ink text-on-ink'
                      : 'bg-surface shadow-card text-fg-2 hover:text-ink'
                  }`}
                >
                  {l}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-caption font-semibold text-fg-2 mb-2">
              {form.type === 'mrr' ? 'Meta de receita (R$)' : 'Meta de clientes ativos'}
            </label>
            <input
              type="number"
              value={form.target_value}
              onChange={e => set('target_value', e.target.value)}
              placeholder={form.type === 'mrr' ? '10000' : '20'}
              className={bigInputCls}
            />
          </div>
          {error && <p className="text-caption text-destructive">{error}</p>}
        </form>
    </BigModal>
  )
}
