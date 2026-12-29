'use client'

import { useState } from 'react'
import { X } from 'lucide-react'
import { MoneyInput } from '@/components/ui/MoneyInput'
import { type Activation, stageOf } from '@/lib/influencers/activations'
import { HubSelect } from '@/components/ui/HubSelect'

const input = 'w-full bg-surface border border-line rounded-lg px-3 py-2 text-body focus:outline-none focus:border-ink placeholder:text-muted-foreground text-foreground'

export function NewActivationModal({ clients, defaultClientId, onClose, onCreated }: {
  clients: { id: string; name: string }[]; defaultClientId?: string; onClose: () => void; onCreated: (a: Activation) => void
}) {
  const [f, setF] = useState({ client_id: defaultClientId ?? '', objective: '', package: '', budget: '', budget_open: false, period_start: '', period_end: '', segment: '', region: '', client_contact: '' })
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')
  const set = (k: keyof typeof f, v: string | boolean) => setF(p => ({ ...p, [k]: v }))

  async function save() {
    if (!f.client_id) { setErr('Escolha o cliente.'); return }
    setSaving(true); setErr('')
    const res = await fetch('/api/influencers/activations', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...f, budget: f.budget_open ? null : f.budget }) })
    const j = await res.json().catch(() => ({}))
    setSaving(false)
    if (!res.ok) { setErr(j.error ?? 'Não foi possível criar.'); return }
    onCreated(j)
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-sm" onClick={onClose}>
      <div className="w-full sm:max-w-lg max-h-[92dvh] overflow-y-auto bg-surface-2/70 rounded-t-2xl sm:rounded-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-line">
          <p className="text-body font-semibold">Nova ativação com influenciador</p>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X size={16} /></button>
        </div>
        <div className="px-5 py-4 space-y-3">
          <div>
            <label className="text-caption text-muted-foreground block mb-2">Cliente *</label>
            <HubSelect value={f.client_id} onChange={e => set('client_id', e.target.value)} className={input}>
              <option value="">Escolha o cliente</option>
              {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </HubSelect>
          </div>
          <div>
            <label className="text-caption text-muted-foreground block mb-2">Objetivo</label>
            <input value={f.objective} onChange={e => set('objective', e.target.value)} placeholder="Trazer gente para a unidade, divulgar novidade..." className={input} />
          </div>
          <div>
            <label className="text-caption text-muted-foreground block mb-2">Pacote (igual para todos)</label>
            <input value={f.package} onChange={e => set('package', e.target.value)} placeholder="1 Reels + 3 stories" className={input} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-caption text-muted-foreground block mb-2">Verba</label>
              <MoneyInput value={f.budget} onValueChange={v => set('budget', v)} placeholder={f.budget_open ? 'sem verba' : '0,00'} disabled={f.budget_open} className={`${input} disabled:opacity-40`} />
            </div>
            <label className="flex items-center gap-2 text-caption text-muted-foreground mt-6 cursor-pointer">
              <input type="checkbox" checked={f.budget_open} onChange={e => set('budget_open', e.target.checked)} /> Sem verba definida (a OWL cota)
            </label>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-caption text-muted-foreground block mb-2">Período: início</label>
              <input type="date" value={f.period_start} onChange={e => set('period_start', e.target.value)} className={input} />
            </div>
            <div>
              <label className="text-caption text-muted-foreground block mb-2">Período: fim</label>
              <input type="date" value={f.period_end} onChange={e => set('period_end', e.target.value)} className={input} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-caption text-muted-foreground block mb-2">Segmento</label>
              <input value={f.segment} onChange={e => set('segment', e.target.value)} placeholder="steakhouse, academia..." className={input} />
            </div>
            <div>
              <label className="text-caption text-muted-foreground block mb-2">Bairro / região</label>
              <input value={f.region} onChange={e => set('region', e.target.value)} placeholder="Barra da Tijuca" className={input} />
            </div>
          </div>
          <div>
            <label className="text-caption text-muted-foreground block mb-2">Nome do contato no cliente</label>
            <input value={f.client_contact} onChange={e => set('client_contact', e.target.value)} placeholder="Quem aprova do lado do cliente" className={input} />
          </div>
          <p className="text-caption text-muted-foreground">Começa na etapa 1 ({stageOf(1).label}) com o {stageOf(1).owner}: ele recebe um aviso e uma tarefa.</p>
          {err && <p className="text-caption text-danger">{err}</p>}
        </div>
        <div className="px-5 py-4 border-t border-line flex gap-2">
          <button onClick={onClose} className="flex-1 text-body border border-line py-2 rounded-lg hover:bg-surface">Cancelar</button>
          <button onClick={save} disabled={saving} className="flex-1 text-body bg-ink text-on-ink py-2 rounded-lg hover:bg-ink-hover disabled:opacity-50">{saving ? 'Criando...' : 'Criar ativação'}</button>
        </div>
      </div>
    </div>
  )
}
