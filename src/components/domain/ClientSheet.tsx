'use client'

import { useEffect, useRef, useState } from 'react'
import { X, Plus, CheckCircle, XCircle, AlertCircle, Clock, Edit2, Check } from 'lucide-react'
import { formatBRL, formatDate } from '@/lib/utils/format'
import type { Client, Service, ClientStatusHistory } from '@/lib/supabase/types'
import { MoneyInput } from '@/components/ui/MoneyInput'
import { HubSelect } from '@/components/ui/HubSelect'
import { ModalShell } from '@/components/ui/BigModal'

type FullClient = Client & { services: Service[]; status_history: ClientStatusHistory[] }

const statusOpts = ['ativo', 'pausado', 'encerrado'] as const
const statusLabel: Record<string, string> = { ativo: 'Ativo', pausado: 'Pausado', encerrado: 'Encerrado' }
const statusColor: Record<string, string> = {
  ativo: 'text-success', pausado: 'text-warning', encerrado: 'text-muted-foreground',
}
const recurrenceLabel: Record<string, string> = { mensal: 'Mensal', trimestral: 'Trimestral', anual: 'Anual', 'único': 'Único' }

interface Props { clientId: string; onClose: () => void; onRefresh: () => void }

export function ClientSheet({ clientId, onClose, onRefresh }: Props) {
  const [client, setClient] = useState<FullClient | null>(null)
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState<Partial<Client>>({})
  const [saving, setSaving] = useState(false)
  const [showNewService, setShowNewService] = useState(false)
  const [savingService, setSavingService] = useState(false)
  const [serviceError, setServiceError] = useState('')
  const [newService, setNewService] = useState({ name: '', type: 'recorrente', amount: '', recurrence: 'mensal', started_at: new Date().toISOString().split('T')[0], contract_end: '', billing_day: '', first_charge_date: '' })
  const [editingService, setEditingService] = useState<string | null>(null)
  const [editServiceForm, setEditServiceForm] = useState<{ name: string; amount: string; recurrence: string; contract_end: string; first_charge_date: string }>({ name: '', amount: '', recurrence: 'mensal', contract_end: '', first_charge_date: '' })
  const [savingEditService, setSavingEditService] = useState(false)
  const newServiceRef = useRef<HTMLDivElement>(null)
  const sheetRef = useRef<HTMLDivElement>(null)

  function load() {
    setLoading(true)
    fetch(`/api/clients/${clientId}`)
      .then(r => r.json())
      .then(d => { setClient(d); setForm(d); setLoading(false) })
  }

  useEffect(() => { load() }, [clientId])

  useEffect(() => {
    if (showNewService && newServiceRef.current) {
      setTimeout(() => {
        newServiceRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
      }, 50)
    }
  }, [showNewService])

  async function saveClient() {
    setSaving(true)
    await fetch(`/api/clients/${clientId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    })
    setSaving(false)
    setEditing(false)
    load()
    onRefresh()
  }

  async function addService() {
    setServiceError('')
    if (!newService.name.trim()) { setServiceError('Informe o nome do serviço'); return }
    if (!newService.amount || isNaN(parseFloat(newService.amount))) { setServiceError('Informe o valor'); return }

    setSavingService(true)
    const res = await fetch('/api/services', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...newService, client_id: clientId, amount: parseFloat(newService.amount), contract_end: newService.contract_end || null, first_charge_date: newService.first_charge_date || null }),
    })

    if (!res.ok) {
      const err = await res.json().catch(() => ({}))
      setServiceError(err.error ?? 'Erro ao salvar serviço')
      setSavingService(false)
      return
    }

    setSavingService(false)
    setShowNewService(false)
    setNewService({ name: '', type: 'recorrente', amount: '', recurrence: 'mensal', started_at: new Date().toISOString().split('T')[0], contract_end: '', billing_day: '', first_charge_date: '' })
    setServiceError('')
    load()
    onRefresh()
  }

  async function toggleService(serviceId: string, active: boolean) {
    await fetch(`/api/services/${serviceId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ active: !active }),
    })
    load()
    onRefresh()
  }

  function startEditService(s: Service) {
    setEditingService(s.id)
    setEditServiceForm({
      name: s.name,
      amount: String(s.amount),
      recurrence: s.recurrence ?? 'mensal',
      contract_end: s.contract_end ?? '',
      first_charge_date: s.first_charge_date ?? '',
    })
  }

  async function saveEditService(serviceId: string) {
    setSavingEditService(true)
    await fetch(`/api/services/${serviceId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: editServiceForm.name,
        amount: parseFloat(editServiceForm.amount),
        recurrence: editServiceForm.recurrence,
        contract_end: editServiceForm.contract_end || null,
        first_charge_date: editServiceForm.first_charge_date || null,
      }),
    })
    setSavingEditService(false)
    setEditingService(null)
    load()
    onRefresh()
  }

  if (loading || !client) return null

  const mrr = client.services.filter(s => s.type === 'recorrente' && s.active).reduce((sum, s) => sum + Number(s.amount), 0)

  return (
    <ModalShell onClose={onClose} width={760}>
      <div ref={sheetRef} className="flex-1 flex flex-col overflow-y-auto overscroll-contain">
        <div className="flex items-center justify-between px-4 md:px-7 py-4 md:py-5 border-b border-line sticky top-0 bg-canvas z-10 pt-[max(1rem,env(safe-area-inset-top))]">
          <div>
            <h2 className="text-title md:text-display font-extrabold tracking-tight">{client.name}</h2>
            <span className={`text-caption ${statusColor[client.status]}`}>{statusLabel[client.status]}</span>
          </div>
          <button onClick={onClose} aria-label="Fechar" className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-surface-2"><X size={20} /></button>
        </div>

        <div className="flex-1 px-4 md:px-7 py-6 space-y-8">
          {/* Dados do cliente */}
          <section>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-caption font-medium text-muted-foreground">Dados</h3>
              {!editing
                ? <button onClick={() => setEditing(true)} className="text-caption text-ink hover:text-ink transition-colors">Editar</button>
                : <div className="flex gap-3">
                    <button onClick={() => setEditing(false)} className="text-caption text-muted-foreground hover:text-foreground transition-colors">Cancelar</button>
                    <button onClick={saveClient} disabled={saving} className="text-caption text-ink hover:text-ink transition-colors">{saving ? 'Salvando...' : 'Salvar'}</button>
                  </div>
              }
            </div>

            {editing ? (
              <div className="space-y-3">
                <EditField label="Nome" value={form.name ?? ''} onChange={v => setForm(f => ({ ...f, name: v }))} />
                <EditField label="Email" value={form.email ?? ''} onChange={v => setForm(f => ({ ...f, email: v }))} type="email" />
                <EditField label="Telefone" value={form.phone ?? ''} onChange={v => setForm(f => ({ ...f, phone: v }))} />
                <EditField label="Cliente desde" value={form.started_at ?? ''} onChange={v => setForm(f => ({ ...f, started_at: v }))} type="date" />
                <div>
                  <label className="block text-caption text-muted-foreground mb-1">Dia de vencimento</label>
                  <HubSelect
                    value={form.billing_day ?? ''}
                    onChange={e => setForm(f => ({ ...f, billing_day: e.target.value ? parseInt(e.target.value) : null }))}
                    className="w-full bg-surface shadow-card rounded-[14px] px-4 py-3 text-body text-foreground focus:outline-none focus:ring-1 focus:ring-ink/30"
                  >
                    <option value="">Não definido</option>
                    {Array.from({ length: 28 }, (_, i) => i + 1).map(d => <option key={d} value={d}>Todo dia {d}</option>)}
                  </HubSelect>
                </div>
                <div>
                  <label className="block text-caption text-muted-foreground mb-1">Status</label>
                  <HubSelect
                    value={form.status}
                    onChange={e => setForm(f => ({ ...f, status: e.target.value as Client['status'] }))}
                    className="w-full bg-surface shadow-card rounded-[14px] px-4 py-3 text-body text-foreground focus:outline-none focus:ring-1 focus:ring-ink/30"
                  >
                    {statusOpts.map(s => <option key={s} value={s}>{statusLabel[s]}</option>)}
                  </HubSelect>
                </div>
                <div>
                  <label className="block text-caption text-muted-foreground mb-1">Observações</label>
                  <textarea
                    value={form.notes ?? ''}
                    onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
                    rows={3}
                    className="w-full bg-surface border border-line rounded-lg px-3 py-2 text-body text-foreground focus:outline-none focus:border-ink transition-colors resize-none"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {client.email && <InfoRow label="Email" value={client.email} />}
                {client.phone && <InfoRow label="Telefone" value={client.phone} />}
                <InfoRow label="Desde" value={formatDate(client.started_at)} />
                {client.billing_day && <InfoRow label="Vencimento" value={`Todo dia ${client.billing_day}`} />}
                <InfoRow label="MRR" value={formatBRL(mrr)} />
                {client.notes && <InfoRow label="Obs." value={client.notes} />}
              </div>
            )}
          </section>

          {/* Serviços */}
          <section>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-caption font-medium text-muted-foreground">Serviços</h3>
              <button
                onClick={() => setShowNewService(v => !v)}
                className="flex items-center gap-1 text-caption text-ink hover:text-ink transition-colors"
              >
                <Plus size={12} /> Adicionar
              </button>
            </div>

            {showNewService && (
              <div ref={newServiceRef} className="bg-surface border border-ink/30 rounded-lg p-4 mb-4 space-y-3">
                <EditField label="Nome do serviço" value={newService.name} onChange={v => setNewService(s => ({ ...s, name: v }))} />
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-caption text-muted-foreground mb-1">Tipo</label>
                    <HubSelect value={newService.type} onChange={e => setNewService(s => ({ ...s, type: e.target.value }))} className="w-full bg-canvas border border-line rounded-lg px-2 py-2 text-body text-foreground focus:outline-none focus:border-ink transition-colors">
                      <option value="recorrente">Recorrente</option>
                      <option value="avulso">Avulso</option>
                    </HubSelect>
                  </div>
                  {newService.type === 'recorrente' && (
                    <div>
                      <label className="block text-caption text-muted-foreground mb-1">Recorrência</label>
                      <HubSelect value={newService.recurrence} onChange={e => setNewService(s => ({ ...s, recurrence: e.target.value }))} className="w-full bg-canvas border border-line rounded-lg px-2 py-2 text-body text-foreground focus:outline-none focus:border-ink transition-colors">
                        <option value="mensal">Mensal</option>
                        <option value="trimestral">Trimestral</option>
                        <option value="anual">Anual</option>
                      </HubSelect>
                    </div>
                  )}
                </div>
                <div>
                  <label className="block text-caption text-muted-foreground mb-1">Valor (R$)</label>
                  <MoneyInput value={newService.amount} onValueChange={v => setNewService(s => ({ ...s, amount: v }))} className="w-full bg-canvas border border-line rounded-lg px-2 py-2 text-body focus:outline-none focus:border-ink transition-colors" />
                </div>
                <EditField label="Início" value={newService.started_at} onChange={v => setNewService(s => ({ ...s, started_at: v }))} type="date" />
                {newService.type === 'recorrente' && client.billing_day && (
                  <p className="text-caption text-muted-foreground">Cobranças geradas no dia <span className="text-foreground font-medium">{client.billing_day}</span> de cada mês (vencimento do cliente).</p>
                )}
                {newService.type === 'recorrente' && (
                  <div>
                    <label className="block text-caption text-muted-foreground mb-1">Cobrar a partir de <span className="text-fg-4">(opcional)</span></label>
                    <input
                      type="date"
                      value={newService.first_charge_date}
                      onChange={e => setNewService(s => ({ ...s, first_charge_date: e.target.value }))}
                      className="w-full bg-canvas border border-line rounded-lg px-3 py-2 text-body text-foreground focus:outline-none focus:border-ink transition-colors"
                    />
                    <p className="text-caption text-muted-foreground mt-1">Se o cliente entrou no meio do mês e só vai pagar mais pra frente, defina aqui. Nenhuma cobrança é gerada antes dessa data.</p>
                  </div>
                )}
                <div>
                  <label className="block text-caption text-muted-foreground mb-1">Término do contrato <span className="text-fg-4">(opcional)</span></label>
                  <input
                    type="date"
                    value={newService.contract_end}
                    onChange={e => setNewService(s => ({ ...s, contract_end: e.target.value }))}
                    className="w-full bg-canvas border border-line rounded-lg px-3 py-2 text-body text-foreground focus:outline-none focus:border-ink transition-colors"
                  />
                  <p className="text-caption text-muted-foreground mt-1">Se vazio, o serviço continua até ser encerrado manualmente.</p>
                </div>

                {serviceError && (
                  <div className="flex items-center gap-2 text-caption text-danger">
                    <AlertCircle size={12} />
                    {serviceError}
                  </div>
                )}

                <div className="flex gap-2 pt-1">
                  <button
                    onClick={() => { setShowNewService(false); setServiceError('') }}
                    className="flex-1 border border-line text-caption py-2 rounded-lg hover:bg-surface-2 transition-colors"
                  >
                    Cancelar
                  </button>
                  <button
                    onClick={addService}
                    disabled={savingService}
                    className="flex-1 bg-ink hover:bg-ink-hover text-on-ink text-caption py-2 rounded-lg transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    {savingService ? 'Salvando...' : 'Salvar serviço'}
                  </button>
                </div>
              </div>
            )}

            {client.services.length === 0 && !showNewService ? (
              <p className="text-body text-muted-foreground">Nenhum serviço cadastrado</p>
            ) : (
              <div className="space-y-2">
                {client.services.map(s => (
                  <div key={s.id} className={`rounded-lg border border-line bg-surface ${!s.active ? 'opacity-50' : ''}`}>
                    {editingService === s.id ? (
                      <div className="p-3 space-y-3">
                        <div>
                          <label className="block text-caption text-muted-foreground mb-1">Nome</label>
                          <input
                            type="text"
                            value={editServiceForm.name}
                            onChange={e => setEditServiceForm(f => ({ ...f, name: e.target.value }))}
                            className="w-full bg-canvas border border-line rounded-lg px-2 py-2 text-body focus:outline-none focus:border-ink transition-colors"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-caption text-muted-foreground mb-1">Valor (R$)</label>
                            <MoneyInput
                             
                              value={editServiceForm.amount}
                              onValueChange={v => setEditServiceForm(f => ({ ...f, amount: v }))}
                              className="w-full bg-canvas border border-line rounded-lg px-2 py-2 text-body focus:outline-none focus:border-ink transition-colors"
                            />
                          </div>
                          {s.type === 'recorrente' && (
                            <div>
                              <label className="block text-caption text-muted-foreground mb-1">Recorrência</label>
                              <HubSelect
                                value={editServiceForm.recurrence}
                                onChange={e => setEditServiceForm(f => ({ ...f, recurrence: e.target.value }))}
                                className="w-full bg-canvas border border-line rounded-lg px-2 py-2 text-body focus:outline-none focus:border-ink transition-colors"
                              >
                                <option value="mensal">Mensal</option>
                                <option value="trimestral">Trimestral</option>
                                <option value="anual">Anual</option>
                              </HubSelect>
                            </div>
                          )}
                        </div>
                        <div>
                          <label className="block text-caption text-muted-foreground mb-1">Término do contrato <span className="text-fg-4">(opcional)</span></label>
                          <input
                            type="date"
                            value={editServiceForm.contract_end}
                            onChange={e => setEditServiceForm(f => ({ ...f, contract_end: e.target.value }))}
                            className="w-full bg-canvas border border-line rounded-lg px-2 py-2 text-body focus:outline-none focus:border-ink transition-colors"
                          />
                        </div>
                        {s.type === 'recorrente' && (
                          <div>
                            <label className="block text-caption text-muted-foreground mb-1">Cobrar a partir de <span className="text-fg-4">(opcional)</span></label>
                            <input
                              type="date"
                              value={editServiceForm.first_charge_date}
                              onChange={e => setEditServiceForm(f => ({ ...f, first_charge_date: e.target.value }))}
                              className="w-full bg-canvas border border-line rounded-lg px-2 py-2 text-body focus:outline-none focus:border-ink transition-colors"
                            />
                            <p className="text-caption text-muted-foreground mt-1">Cobranças pendentes antes dessa data são removidas.</p>
                          </div>
                        )}
                        <div className="flex gap-2 pt-1">
                          <button
                            onClick={() => setEditingService(null)}
                            className="flex-1 border border-line text-caption py-2 rounded-lg hover:bg-surface-2 transition-colors"
                          >
                            Cancelar
                          </button>
                          <button
                            onClick={() => saveEditService(s.id)}
                            disabled={savingEditService}
                            className="flex-1 bg-ink hover:bg-ink-hover text-on-ink text-caption py-2 rounded-lg transition-colors disabled:opacity-60"
                          >
                            {savingEditService ? 'Salvando...' : 'Salvar'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between p-3">
                        <div>
                          <p className="text-body font-medium">{s.name}</p>
                          <p className="text-caption text-muted-foreground">
                            {s.type === 'recorrente' ? recurrenceLabel[s.recurrence ?? 'mensal'] : 'Avulso'} · {formatBRL(Number(s.amount))}
                          </p>
                          {s.contract_end && (() => {
                            const today = new Date().toISOString().split('T')[0]
                            const daysLeft = Math.round((new Date(s.contract_end + 'T12:00:00Z').getTime() - new Date(today + 'T12:00:00Z').getTime()) / 86400000)
                            const isExpired = daysLeft < 0
                            const isSoon = daysLeft >= 0 && daysLeft <= 30
                            return (
                              <span className={`flex items-center gap-1 text-caption mt-1 ${isExpired ? 'text-danger' : isSoon ? 'text-warning' : 'text-muted-foreground'}`}>
                                <Clock size={9} />
                                {isExpired ? `Vencido há ${Math.abs(daysLeft)}d` : isSoon ? `Renova em ${daysLeft}d` : `Até ${formatDate(s.contract_end)}`}
                              </span>
                            )
                          })()}
                          {s.first_charge_date && s.first_charge_date > new Date().toISOString().split('T')[0] && (
                            <span className="flex items-center gap-1 text-caption mt-1 text-ink">
                              <Clock size={9} /> Primeira cobrança em {formatDate(s.first_charge_date)}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <button onClick={() => startEditService(s)} className="text-muted-foreground hover:text-ink transition-colors">
                            <Edit2 size={13} />
                          </button>
                          <button onClick={() => toggleService(s.id, s.active)} className="text-muted-foreground hover:text-foreground transition-colors">
                            {s.active ? <CheckCircle size={15} className="text-success" /> : <XCircle size={15} />}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Histórico de status */}
          {client.status_history.length > 0 && (
            <section>
              <h3 className="text-caption font-medium text-muted-foreground mb-4">Histórico de status</h3>
              <div className="space-y-2">
                {client.status_history.map(h => (
                  <div key={h.id} className="text-caption text-muted-foreground flex gap-2">
                    <span>{formatDate(h.changed_at)}</span>
                    <span>·</span>
                    <span>{statusLabel[h.old_status ?? '']} → {statusLabel[h.new_status]}</span>
                    {h.note && <span>· {h.note}</span>}
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </ModalShell>
  )
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-3">
      <span className="text-caption text-muted-foreground w-16 shrink-0">{label}</span>
      <span className="text-body text-foreground">{value}</span>
    </div>
  )
}

function EditField({ label, value, onChange, type = 'text' }: { label: string; value: string; onChange: (v: string) => void; type?: string }) {
  return (
    <div>
      <label className="block text-caption font-semibold text-fg-2 mb-2">{label}</label>
      <input
        type={type}
        value={value}
        onChange={e => onChange(e.target.value)}
        className="w-full bg-surface shadow-card rounded-[14px] px-4 py-3 text-body text-foreground focus:outline-none focus:ring-1 focus:ring-ink/30"
      />
    </div>
  )
}
