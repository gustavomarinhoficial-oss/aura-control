'use client'

import { useState } from 'react'
import { Loader2, Megaphone } from 'lucide-react'
import { MoneyInput } from '@/components/ui/MoneyInput'
import { OBJECTIVES, CAMPAIGN_STATUS, BUDGET_TYPES, campaignName, type AdCampaign } from '@/lib/ads/constants'
import { HubSelect } from '@/components/ui/HubSelect'
import { BigModal, bigSubmitCls, bigInputCls } from '@/components/ui/BigModal'

export const inputCls = bigInputCls

// Criar ou editar uma campanha de tráfego
export function CampaignForm({ clients, initial, defaultClientId, onClose, onSaved }: {
  clients: { id: string; name: string }[]
  initial?: AdCampaign
  defaultClientId?: string
  onClose: () => void
  onSaved: (c: AdCampaign) => void
}) {
  const [form, setForm] = useState({
    client_id: initial?.client_id ?? defaultClientId ?? '',
    name: initial?.name ?? '',
    objective: initial?.objective ?? 'mensagens',
    budget_type: initial?.budget_type ?? 'total',
    budget_amount: initial?.budget_amount != null ? String(initial.budget_amount) : '',
    start_date: initial?.start_date ?? '',
    end_date: initial?.end_date ?? '',
    schedule: initial?.schedule ?? '',
    audience: initial?.audience ?? '',
    status: initial?.status ?? 'rascunho',
    notes: initial?.notes ?? '',
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm(f => ({ ...f, [k]: v }))
  const preview = form.name.trim() ? campaignName(form.name, form.start_date || null) : ''

  async function save() {
    setError('')
    if (!form.client_id) return setError('Escolha o cliente')
    if (!form.name.trim()) return setError('Informe o nome da campanha')
    setSaving(true)
    const { client_id, ...rest } = form
    const res = await fetch(initial ? `/api/ads/campaigns/${initial.id}` : '/api/ads/campaigns', {
      method: initial ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...(initial ? {} : { client_id }), ...rest, budget_amount: rest.budget_amount === '' ? null : Number(rest.budget_amount) }),
    }).catch(() => null)
    const data = res ? await res.json().catch(() => ({})) : {}
    setSaving(false)
    if (!res?.ok) return setError(data.error ?? 'Erro ao salvar')
    onSaved(data)
  }

  return (
    <BigModal icon={Megaphone} title={initial ? 'Editar campanha' : 'Nova campanha de tráfego'} subtitle="Objetivo, verba, datas e público da campanha" width={720} onClose={onClose}
      footer={<button onClick={save} disabled={saving} className={bigSubmitCls}>{saving && <Loader2 size={16} className="animate-spin" />}Salvar</button>}>
      <div className="space-y-5">

        {!initial && (
          <Field label="Cliente">
            <HubSelect value={form.client_id} onChange={e => set('client_id', e.target.value)} className={inputCls}>
              <option value="">Escolha o cliente…</option>
              {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </HubSelect>
          </Field>
        )}
        <Field label="Nome da campanha">
          <input value={form.name} onChange={e => set('name', e.target.value)} placeholder="Ex.: Almoço executivo" className={inputCls} />
          {preview && preview !== form.name.trim() && <p className="text-caption text-muted-foreground mt-1">Vai ficar: <span className="text-foreground">{preview}</span></p>}
        </Field>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Objetivo">
            <HubSelect value={form.objective} onChange={e => set('objective', e.target.value as typeof form.objective)} className={inputCls}>
              {Object.entries(OBJECTIVES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </HubSelect>
          </Field>
          <Field label="Status">
            <HubSelect value={form.status} onChange={e => set('status', e.target.value as typeof form.status)} className={inputCls}>
              {Object.entries(CAMPAIGN_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </HubSelect>
          </Field>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Verba">
            <HubSelect value={form.budget_type} onChange={e => set('budget_type', e.target.value as typeof form.budget_type)} className={inputCls}>
              {Object.entries(BUDGET_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </HubSelect>
          </Field>
          <Field label={form.budget_type === 'diaria' ? 'Valor por dia' : 'Valor total'}>
            <MoneyInput value={form.budget_amount} onValueChange={v => set('budget_amount', v)} className={inputCls} />
          </Field>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Início"><input type="date" value={form.start_date} onChange={e => set('start_date', e.target.value)} className={inputCls} /></Field>
          <Field label="Fim"><input type="date" value={form.end_date} onChange={e => set('end_date', e.target.value)} className={inputCls} /></Field>
        </div>
        <Field label="Dias e horários de veiculação">
          <input value={form.schedule} onChange={e => set('schedule', e.target.value)} placeholder="Ex.: terça a domingo, 11h às 15h" className={inputCls} />
        </Field>
        <Field label="Público">
          <textarea value={form.audience} onChange={e => set('audience', e.target.value)} rows={2} placeholder="Ex.: raio de 5 km do restaurante, 25 a 55 anos, interesse em gastronomia" className={`${inputCls} resize-none`} />
        </Field>
        <Field label="Observação interna (o cliente não vê)">
          <input value={form.notes} onChange={e => set('notes', e.target.value)} className={inputCls} />
        </Field>
        {form.status === 'rascunho' && <p className="text-caption text-muted-foreground">Em rascunho o cliente ainda não vê a campanha. Mude para &quot;Aguardando aprovação&quot; quando os criativos estiverem prontos.</p>}

        {error && <p className="text-caption text-danger">{error}</p>}
      </div>
    </BigModal>
  )
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-caption font-semibold text-fg-2 mb-2">{label}</label>
      {children}
    </div>
  )
}
