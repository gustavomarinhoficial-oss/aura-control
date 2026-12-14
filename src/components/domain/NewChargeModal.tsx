'use client'

import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import type { Client, Charge } from '@/lib/supabase/types'
import { MoneyInput } from '@/components/ui/MoneyInput'
import { UnitPicker } from '@/components/domain/financeiro/UnitPicker'
import { unitOf, type BusinessUnit } from '@/lib/finance/units'
import { weekendToMonday } from '@/lib/finance/businessDay'

interface Props {
  onClose: () => void
  onCreated: () => void
  defaultMonth?: string
  initial?: Charge
  defaultUnit?: BusinessUnit
}

export function NewChargeModal({ onClose, onCreated, defaultMonth, initial, defaultUnit }: Props) {
  const [clients, setClients] = useState<Client[]>([])
  const [form, setForm] = useState(initial ? {
    client_id: initial.client_id ?? '',
    description: initial.description,
    amount: String(initial.amount),
    due_date: initial.due_date,
    business_unit: unitOf(initial) as string,
  } : {
    client_id: '',
    description: '',
    amount: '',
    due_date: defaultMonth ? `${defaultMonth}-01` : new Date().toISOString().split('T')[0],
    business_unit: (defaultUnit ?? 'brands') as string,
  })
  const clientOptional = form.business_unit !== 'brands'
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (initial) return
    fetch('/api/clients').then(r => r.json()).then(d => setClients(d.filter((c: Client) => c.status === 'ativo')))
  }, [initial])

  function set(k: string, v: string) { setForm(f => ({ ...f, [k]: v })) }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if ((!form.client_id && !clientOptional) || !form.description || !form.amount) { setError('Preencha todos os campos'); return }
    setSaving(true)
    const res = await fetch(initial ? `/api/charges/${initial.id}` : '/api/charges', {
      method: initial ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(initial
        ? { description: form.description, amount: parseFloat(form.amount), due_date: form.due_date, business_unit: form.business_unit }
        : { ...form, amount: parseFloat(form.amount) }),
    })
    if (!res.ok) {
      const d = await res.json().catch(() => ({}))
      setError(d.error ?? `Erro ao ${initial ? 'salvar' : 'criar'} cobrança`); setSaving(false); return
    }
    onCreated()
  }

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <div className="bg-[#1a1a1a] border border-[#2a2a2a] rounded-xl w-full max-w-md max-h-[88dvh] overflow-y-auto overscroll-contain">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#2a2a2a]">
          <h2 className="text-sm font-semibold">{initial ? 'Editar cobrança' : 'Nova cobrança'}</h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground transition-colors"><X size={16} /></button>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <UnitPicker value={form.business_unit} onChange={v => set('business_unit', v)} />
          {form.business_unit === 'creators' && <p className="text-[10px] text-muted-foreground -mt-2">Lance só a comissão da OWL (a marca paga o creator direto). Se a marca não for cliente, deixe sem cliente e escreva marca e creator na descrição.</p>}
          {initial ? (
            <div>
              <label className="block text-xs text-muted-foreground mb-1.5">Cliente</label>
              <p className="text-sm text-foreground bg-[#111111] border border-[#2a2a2a] rounded-lg px-3 py-2.5">{initial.clients?.name ?? 'Sem cliente'}</p>
            </div>
          ) : (
            <div>
              <label className="block text-xs text-muted-foreground mb-1.5">Cliente {clientOptional ? '(opcional)' : '*'}</label>
              <select
                value={form.client_id}
                onChange={e => set('client_id', e.target.value)}
                className="w-full bg-[#111111] border border-[#2a2a2a] rounded-lg px-3 py-2.5 text-sm text-foreground focus:outline-none focus:border-[#efefef] transition-colors"
              >
                <option value="">{clientOptional ? 'Sem cliente (não cadastrado)' : 'Selecionar cliente...'}</option>
                {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
          )}
          <Field label="Descrição *" value={form.description} onChange={v => set('description', v)} placeholder={form.business_unit === 'creators' ? 'Ex: Comissão @creator × Marca — campanha de Natal' : form.business_unit === 'films' ? 'Ex: Cobertura do evento X — 14/12' : 'Ex: Gestão de tráfego — Agosto'} />
          <div>
            <label className="block text-xs text-muted-foreground mb-1.5">Valor (R$) *</label>
            <MoneyInput value={form.amount} onValueChange={v => set('amount', v)} className="w-full bg-[#111111] border border-[#2a2a2a] rounded-lg px-3 py-2.5 text-sm text-foreground focus:outline-none focus:border-[#efefef] transition-colors" />
          </div>
          <Field label="Vencimento *" value={form.due_date} onChange={v => set('due_date', v)} type="date" />
          {form.due_date && weekendToMonday(form.due_date) !== form.due_date && (
            <p className="text-[11px] text-[#f59e0b] -mt-2">Cai no fim de semana: vai para segunda, {weekendToMonday(form.due_date).split('-').reverse().join('/')}.</p>
          )}
          {initial && (
            <p className="text-[10px] text-muted-foreground -mt-2">
              Mudar a data vale só para esta cobrança. O dia oficial continua o do painel do cliente
              {initial.original_due_date ? ` (oficial: ${initial.original_due_date.split('-').reverse().join('/')})` : ''}.
              Se o cliente só atrasou, deixe a data e informe o dia real em “Marcar pago”.
            </p>
          )}
          {error && <p className="text-xs text-destructive">{error}</p>}
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose} className="flex-1 border border-[#2a2a2a] text-sm font-medium py-2.5 rounded-lg hover:bg-[#222222] transition-colors">Cancelar</button>
            <button type="submit" disabled={saving} className="flex-1 bg-[#efefef] hover:bg-[#d9d9d9] text-[#111111] text-sm font-medium py-2.5 rounded-lg transition-colors disabled:opacity-50">
              {saving ? 'Salvando...' : initial ? 'Salvar' : 'Criar cobrança'}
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
      <label className="block text-xs text-muted-foreground mb-1.5">{label}</label>
      <input
        type={type}
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full bg-[#111111] border border-[#2a2a2a] rounded-lg px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-[#efefef] transition-colors"
      />
    </div>
  )
}
