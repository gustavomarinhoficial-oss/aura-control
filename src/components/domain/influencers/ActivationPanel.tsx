'use client'

import { useEffect, useMemo, useState } from 'react'
import { X, ChevronRight, ChevronLeft, Star, Plus, Trash2, AlertCircle, Check, ShieldCheck, History, Send, Link2, MessageCircle, Copy, BarChart3 } from 'lucide-react'
import { MoneyInput } from '@/components/ui/MoneyInput'
import { formatBRL } from '@/lib/utils/format'
import { type InfluencerRow, statusInfo, igHandle, formatFollowers, brDate } from '@/lib/influencers/contacts'
import { type Activation, type ActivationEvent, type Template, STAGES, RULES, PROCESS_OWNER, stageOf, isStageLate, fillTemplate, budgetStatus } from '@/lib/influencers/activations'
import { MessageBox } from './MessageBox'
import { DealFields } from './DealFields'
import { isDeal, resultsSummary, summaryText } from '@/lib/influencers/deals'
import type { MemberLite } from './InfluencerMyView'
import { alpha } from '@/lib/utils'
import { HubSelect } from '@/components/ui/HubSelect'

const input = 'w-full bg-surface border border-line rounded-lg px-3 py-2 text-body focus:outline-none focus:border-ink placeholder:text-muted-foreground text-foreground'

export function ActivationPanel({ activation, contacts, clients, members, templates, today, canFinance, onChanged, onContactsChanged, onOpenContact, onDeleted, onClose }: {
  activation: Activation
  contacts: InfluencerRow[]
  clients: { id: string; name: string }[]
  members: MemberLite[]
  templates: Template[]
  today: string
  canFinance: boolean
  onChanged: (a: Activation) => void
  onContactsChanged: (row: InfluencerRow) => void
  onOpenContact: (row: InfluencerRow) => void
  onDeleted: (id: string) => void
  onClose: () => void
}) {
  const a = activation
  const st = stageOf(a.stage)
  const late = isStageLate(a, today)
  const candidates = useMemo(() => contacts.filter(c => c.activation_id === a.id), [contacts, a.id])
  const finalists = candidates.filter(c => c.finalist)
  const finalistsTotal = finalists.reduce((s, c) => s + (c.value ?? 0), 0)
  const budget = budgetStatus(a, candidates)
  const answered = finalists.filter(f => f.client_decision).length
  const deals = candidates.filter(isDeal)
  const results = resultsSummary(deals)
  const [summaryCopied, setSummaryCopied] = useState(false)

  const [form, setForm] = useState(() => toForm(a))
  const [savingInfo, setSavingInfo] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [events, setEvents] = useState<ActivationEvent[]>([])
  const [cand, setCand] = useState({ instagram: '', name: '', followers: '', value: '' })
  const [addingCand, setAddingCand] = useState(false)
  const [msgContactId, setMsgContactId] = useState('')
  const [sending, setSending] = useState(false)
  const [linkPath, setLinkPath] = useState<string | null>(null)
  const [linkCopied, setLinkCopied] = useState(false)

  // ativação atualizada (salvou, mudou de etapa): o formulário acompanha
  const [formFor, setFormFor] = useState(a)
  if (formFor !== a) { setFormFor(a); setForm(toForm(a)) }
  useEffect(() => {
    let alive = true
    fetch(`/api/influencers/activations/${a.id}`).then(r => r.ok ? r.json() : null).then(d => { if (alive && d?.events) setEvents(d.events) }).catch(() => {})
    return () => { alive = false }
  }, [a.id, a.stage, a.stage_owner])

  async function patch(body: Record<string, unknown>) {
    setErr('')
    const res = await fetch(`/api/influencers/activations/${a.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const j = await res.json().catch(() => ({}))
    if (!res.ok) { setErr(j.error ?? 'Não foi possível salvar.'); return null }
    onChanged(j)
    return j as Activation
  }

  async function goTo(stage: number, askNote = false) {
    let note: string | null = null
    if (askNote) {
      note = window.prompt('O que o cliente disse? (vai junto no aviso)') ?? null
      if (note === null) return
    }
    setBusy(true)
    await patch({ stage, note })
    setBusy(false)
  }

  async function saveInfo() {
    setSavingInfo(true)
    await patch({ ...form, budget: form.budget_open ? null : form.budget })
    setSavingInfo(false)
  }

  async function addCandidate() {
    if (!cand.instagram.trim() && !cand.name.trim()) return
    setAddingCand(true); setErr('')
    const res = await fetch(`/api/influencers/activations/${a.id}/candidates`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cand) })
    const j = await res.json().catch(() => ({}))
    setAddingCand(false)
    if (!res.ok) { setErr(j.error ?? 'Não foi possível adicionar.'); return }
    onContactsChanged(j)
    setCand({ instagram: '', name: '', followers: '', value: '' })
  }

  async function toggleFinalist(c: InfluencerRow) {
    const res = await fetch(`/api/influencers/${c.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ finalist: !c.finalist }) })
    if (res.ok) onContactsChanged(await res.json())
  }

  // salva um campo do contato direto do painel (recomendação, valor fechado)
  async function saveContact(c: InfluencerRow, body: Record<string, unknown>) {
    setErr('')
    const res = await fetch(`/api/influencers/${c.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const j = await res.json().catch(() => ({}))
    if (!res.ok) { setErr(j.error ?? 'Não foi possível salvar.'); return }
    onContactsChanged(j)
  }

  async function sendToClient(undo = false) {
    setSending(true); setErr('')
    const res = await fetch(`/api/influencers/activations/${a.id}/send`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ undo }) })
    const j = await res.json().catch(() => ({}))
    setSending(false)
    if (!res.ok) { setErr(j.error ?? 'Não foi possível enviar.'); return }
    onChanged(j.activation)
    setLinkPath(j.linkPath)
  }

  async function copyLink() {
    let path = linkPath
    if (!path) {
      const res = await fetch(`/api/influencers/activations/${a.id}/send`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({}) })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) { setErr(j.error ?? 'Não foi possível pegar o link.'); return }
      path = j.linkPath; setLinkPath(path); onChanged(j.activation)
    }
    if (!path) { setErr('Esse cliente ainda não tem link público.'); return }
    const url = `${window.location.origin}${path}`
    try { await navigator.clipboard.writeText(url) } catch { window.prompt('Copie o link:', url) }
    setLinkCopied(true); setTimeout(() => setLinkCopied(false), 1800)
  }

  async function remove() {
    if (!confirm('Apagar esta ativação? Os contatos continuam na base, só ficam sem ativação.')) return
    const res = await fetch(`/api/influencers/activations/${a.id}`, { method: 'DELETE' })
    if (res.ok) onDeleted(a.id)
  }

  // mensagem da etapa: para o cliente usa o contato do cliente; para influenciador, o escolhido
  const tpl = st.message ? templates.find(t => t.key === st.message) : undefined
  const msgContact = tpl?.to === 'influenciador'
    ? candidates.find(c => c.id === msgContactId) ?? (a.stage >= 4 ? deals[0] ?? finalists.find(f => f.client_decision !== 'recusado') : candidates[0]) ?? null
    : null
  const message = tpl ? fillTemplate(tpl.body, a, msgContact, finalists.length ? finalists : []) : null

  const owners = [...new Set([...members.map(m => m.name), st.owner, ...(st.alt ? [st.alt] : [])])]

  return (
    <div className="fixed inset-0 z-[45] flex" onClick={onClose}>
      <div className="flex-1 hidden md:block bg-black/40" />
      <div className="w-full md:w-[600px] h-full bg-canvas border-l border-line overflow-y-auto" onClick={e => e.stopPropagation()}>
        {/* topo */}
        <div className="sticky top-0 z-10 bg-canvas border-b border-line px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-caption text-muted-foreground font-medium">Ativação com influenciador</p>
              <p className="text-title font-semibold truncate">{a.clients?.name ?? 'Sem cliente'}</p>
              {a.status !== 'andamento' && <p className="text-caption text-muted-foreground">{a.status === 'concluida' ? 'Concluída' : 'Cancelada'}</p>}
            </div>
            <button onClick={onClose} className="text-muted-foreground hover:text-foreground shrink-0 mt-1"><X size={18} /></button>
          </div>
          {/* etapas */}
          <div className="flex items-center gap-1 mt-3">
            {STAGES.map(s => (
              <div key={s.n} title={`${s.n}. ${s.label}`} className="flex-1 h-1.5 rounded-full" style={{ backgroundColor: s.n < a.stage ? alpha(s.color, '80') : s.n === a.stage ? s.color : 'var(--line)' }} />
            ))}
          </div>
        </div>

        <div className="px-5 py-4 space-y-5">
          {/* etapa atual */}
          <div className="rounded-xl p-4 space-y-3" style={{ background: alpha(st.color, '12'), border: `1px solid ${alpha(st.color, '40')}` }}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-caption font-semibold" style={{ color: st.color }}>Etapa {st.n} de 7 · {st.area}</p>
                <p className="text-body font-semibold">{st.label}</p>
              </div>
              {a.stage_due && (
                <span className={`text-caption px-2 py-1 rounded-full shrink-0 flex items-center gap-1 ${late ? 'bg-danger/15 text-danger' : 'bg-surface text-muted-foreground'}`}>
                  {late && <AlertCircle size={11} />} prazo {brDate(a.stage_due)}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-caption text-muted-foreground">Responsável:</span>
              <HubSelect value={a.stage_owner ?? st.owner} onChange={e => patch({ stage_owner: e.target.value })}
                className="bg-surface border border-line rounded-lg px-2 py-1 text-caption text-foreground focus:outline-none">
                {owners.map(o => <option key={o} value={o}>{o}</option>)}
              </HubSelect>
              {st.support && <span className="text-caption text-muted-foreground">apoio: {st.support}</span>}
              {st.alt && <span className="text-caption text-muted-foreground">ou {st.alt}</span>}
            </div>
            <ul className="space-y-1">
              {st.todo.map(t => <li key={t} className="text-caption flex gap-2"><span style={{ color: st.color }}>•</span><span>{t}</span></li>)}
            </ul>
            {a.status === 'andamento' && (
              <div className="flex flex-wrap gap-2 pt-1">
                {a.stage > 1 && (
                  <button onClick={() => goTo(a.stage - 1)} disabled={busy} className="flex items-center gap-1 text-caption border border-line px-3 py-2 rounded-lg text-muted-foreground hover:text-foreground disabled:opacity-50">
                    <ChevronLeft size={13} /> Voltar etapa
                  </button>
                )}
                {a.stage === 3 && (
                  <button onClick={() => goTo(2, true)} disabled={busy} className="text-caption border border-warning/40 text-warning px-3 py-2 rounded-lg hover:bg-warning/10 disabled:opacity-50">
                    Cliente não aprovou: voltar à busca
                  </button>
                )}
                {a.stage < 7 ? (
                  <button onClick={() => goTo(a.stage + 1)} disabled={busy} className="flex items-center gap-1 text-caption bg-ink text-on-ink px-3 py-2 rounded-lg hover:bg-ink-hover disabled:opacity-50 ml-auto">
                    {busy ? 'Salvando...' : <>Avançar para {stageOf(a.stage + 1).short} ({stageOf(a.stage + 1).owner}) <ChevronRight size={13} /></>}
                  </button>
                ) : (
                  <button onClick={() => patch({ status: 'concluida' })} disabled={busy} className="flex items-center gap-1 text-caption bg-success text-on-ink px-3 py-2 rounded-lg disabled:opacity-50 ml-auto">
                    <Check size={13} /> Concluir ativação
                  </button>
                )}
              </div>
            )}
            {a.status !== 'andamento' && (
              <button onClick={() => patch({ status: 'andamento' })} className="text-caption border border-line px-3 py-2 rounded-lg text-muted-foreground hover:text-foreground">Reabrir ativação</button>
            )}
          </div>

          {/* mensagem da etapa */}
          {tpl && message && (
            <div className="space-y-2">
              {tpl.to === 'influenciador' && candidates.length > 0 && (
                <HubSelect value={msgContact?.id ?? ''} onChange={e => setMsgContactId(e.target.value)} className={`${input} !py-2 !text-caption`}>
                  {candidates.map(c => <option key={c.id} value={c.id}>Para: {c.name}{igHandle(c) && igHandle(c) !== c.name ? ` (${igHandle(c)})` : ''}</option>)}
                </HubSelect>
              )}
              <MessageBox title={tpl.title} text={message} />
            </div>
          )}

          {err && <p className="text-caption text-danger bg-danger/10 border border-danger/30 rounded-lg px-3 py-2">{err}</p>}

          {/* controle de verba */}
          {a.stage >= 3 && (budget.budget != null || budget.approved > 0 || budget.closed > 0) && (
            <div className="grid grid-cols-3 gap-2">
              <div className="bg-surface border border-line rounded-lg p-3">
                <p className="text-caption text-muted-foreground font-medium">Verba</p>
                <p className="text-body font-semibold">{budget.budget != null ? formatBRL(budget.budget) : a.budget_open ? 'sem verba' : '—'}</p>
              </div>
              <div className={`bg-surface border rounded-lg p-3 ${budget.approvedOver ? 'border-danger/50' : 'border-line'}`}>
                <p className="text-caption text-muted-foreground font-medium">Aprovados ({budget.approved})</p>
                <p className={`text-body font-semibold ${budget.approvedOver ? 'text-danger' : ''}`}>{formatBRL(budget.approvedTotal)}</p>
              </div>
              <div className={`bg-surface border rounded-lg p-3 ${budget.closedOver ? 'border-danger/50' : 'border-line'}`}>
                <p className="text-caption text-muted-foreground font-medium">Fechado ({budget.closed})</p>
                <p className={`text-body font-semibold ${budget.closedOver ? 'text-danger' : ''}`}>{formatBRL(budget.closedTotal)}</p>
              </div>
            </div>
          )}
          {budget.closedOver && (
            <div className="flex items-start gap-2 bg-danger/10 border border-danger/40 text-danger rounded-lg px-3 py-3">
              <AlertCircle size={15} className="shrink-0 mt-1" />
              <div>
                <p className="text-body font-semibold">Voltar ao cliente antes de responder</p>
                <p className="text-caption">O total fechado ({formatBRL(budget.closedTotal)}) passou da verba aprovada ({formatBRL(budget.budget ?? 0)}) em {formatBRL(budget.closedTotal - (budget.budget ?? 0))}.</p>
              </div>
            </div>
          )}

          {/* resumo da ativação (etapa 7) */}
          {a.stage >= 7 && deals.length > 0 && (
            <div className="bg-success/[0.06] border border-success/30 rounded-xl p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-caption font-semibold flex items-center gap-2"><BarChart3 size={13} className="text-success" /> Resumo da ativação</p>
                <button onClick={async () => {
                  const text = summaryText(a.clients?.name ?? null, a.objective, deals)
                  try { await navigator.clipboard.writeText(text) } catch { window.prompt('Copie o resumo:', text) }
                  setSummaryCopied(true); setTimeout(() => setSummaryCopied(false), 1800)
                }} className="flex items-center gap-1 text-caption border border-line px-3 py-1 rounded-lg text-muted-foreground hover:text-foreground">
                  <Copy size={11} /> {summaryCopied ? 'Copiado' : 'Copiar para o relatório'}
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  ['Investido', formatBRL(results.invested)],
                  ['Alcance total', results.reach.toLocaleString('pt-BR')],
                  ['Visualizações', results.views.toLocaleString('pt-BR')],
                  ['Custo por mil visualizações', results.cpm != null ? formatBRL(results.cpm) : '—'],
                ].map(([t, v]) => (
                  <div key={t} className="bg-surface-2/70 rounded-xl p-2">
                    <p className="text-caption text-muted-foreground leading-tight font-medium">{t}</p>
                    <p className="text-body font-semibold">{v}</p>
                  </div>
                ))}
              </div>
              <p className="text-caption text-muted-foreground">
                {results.published} de {results.count} publicado{results.count > 1 ? 's' : ''} · {results.interactions.toLocaleString('pt-BR')} interações · {results.newFollowers.toLocaleString('pt-BR')} seguidores novos. Entra no relatório de tarefas de sexta.
              </p>
            </div>
          )}

          {/* finalistas para o cliente (etapa 3) e dados de cada fechado (etapas 4 a 7) */}
          {a.stage >= 3 && finalists.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-caption font-semibold text-muted-foreground">Finalistas ({finalists.length})</p>
                {a.sent_to_client_at && <p className="text-caption text-muted-foreground">cliente respondeu {answered} de {finalists.length}</p>}
              </div>
              {finalists.map(f => (
                <div key={f.id} className={`bg-surface border rounded-lg p-3 space-y-2 ${f.client_decision === 'aprovado' ? 'border-success/40' : f.client_decision === 'recusado' ? 'border-danger/30' : 'border-line'}`}>
                  <div className="flex items-center justify-between gap-2">
                    <button onClick={() => onOpenContact(f)} className="text-caption font-medium truncate text-left">{f.name}{igHandle(f) && igHandle(f) !== f.name ? <span className="text-muted-foreground font-normal"> · {igHandle(f)}</span> : null}</button>
                    <span className="text-caption shrink-0">
                      {f.value ? formatBRL(f.value) : 'sem valor'}
                      {f.client_decision && <span className={`ml-2 font-medium ${f.client_decision === 'aprovado' ? 'text-success' : 'text-danger'}`}>{f.client_decision === 'aprovado' ? 'Aprovado' : 'Recusado'}</span>}
                    </span>
                  </div>
                  {f.client_comment && <p className="text-caption flex gap-2"><MessageCircle size={11} className="shrink-0 mt-1 text-muted-foreground" /><span>&quot;{f.client_comment}&quot;</span></p>}
                  {a.stage <= 3 ? (
                    <input defaultValue={f.recommendation ?? ''} key={`rec-${f.id}-${f.recommendation ?? ''}`} placeholder="Recomendação da OWL (aparece para o cliente)"
                      onBlur={e => { if (e.target.value !== (f.recommendation ?? '')) saveContact(f, { recommendation: e.target.value }) }}
                      className={`${input} !py-2 !text-caption`} />
                  ) : f.recommendation ? <p className="text-caption text-muted-foreground">Recomendação: {f.recommendation}</p> : null}
                  {a.stage >= 4 && f.client_decision !== 'recusado' && (
                    <DealFields c={f} stage={a.stage} today={today} canFinance={canFinance} onSave={body => saveContact(f, body)} onUpdated={onContactsChanged} />
                  )}
                </div>
              ))}
              {a.status === 'andamento' && (
                <div className="flex flex-wrap gap-2">
                  <button onClick={() => sendToClient()} disabled={sending}
                    className="flex items-center gap-2 text-caption bg-ink text-on-ink px-3 py-2 rounded-lg hover:bg-ink-hover disabled:opacity-50">
                    <Send size={12} /> {sending ? 'Enviando...' : a.sent_to_client_at ? 'Atualizar finalistas no link' : 'Enviar finalistas ao cliente'}
                  </button>
                  {a.sent_to_client_at && (
                    <>
                      <button onClick={copyLink} className="flex items-center gap-2 text-caption border border-line px-3 py-2 rounded-lg text-muted-foreground hover:text-foreground">
                        <Link2 size={12} /> {linkCopied ? 'Link copiado' : 'Copiar link do cliente'}
                      </button>
                      <button onClick={() => { if (confirm('Tirar os finalistas do link do cliente?')) sendToClient(true) }} className="text-caption text-muted-foreground hover:text-danger px-2">Tirar do link</button>
                    </>
                  )}
                </div>
              )}
              {a.sent_to_client_at && <p className="text-caption text-muted-foreground">No link do cliente desde {brDate(a.sent_to_client_at.slice(0, 10))}, na aba Influenciadores. Você é avisado quando ele responder.</p>}
            </div>
          )}

          {/* candidatos */}
          {a.stage >= 2 && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <p className="text-caption font-semibold text-muted-foreground">Candidatos ({candidates.length})</p>
                {finalists.length > 0 && (
                  <p className={`text-caption ${a.budget && finalistsTotal > a.budget ? 'text-danger' : 'text-muted-foreground'}`}>
                    {finalists.length} finalista{finalists.length > 1 ? 's' : ''}: {formatBRL(finalistsTotal)}{a.budget ? ` de ${formatBRL(a.budget)}` : ''}
                  </p>
                )}
              </div>
              <div className="space-y-2">
                {candidates.map(c => {
                  const s = statusInfo(c.status)
                  return (
                    <div key={c.id} className="flex items-center gap-2 bg-surface border border-line rounded-lg px-3 py-2">
                      <button onClick={() => toggleFinalist(c)} title={c.finalist ? 'Tirar dos finalistas' : 'Marcar como finalista'}
                        className={c.finalist ? 'text-warning' : 'text-fg-4 hover:text-muted-foreground'}>
                        <Star size={14} fill={c.finalist ? '#f59e0b' : 'none'} />
                      </button>
                      <button onClick={() => onOpenContact(c)} className="flex-1 min-w-0 text-left">
                        <p className="text-caption font-medium truncate">{c.name}{igHandle(c) && igHandle(c) !== c.name ? <span className="text-muted-foreground font-normal"> · {igHandle(c)}</span> : null}</p>
                        <p className="text-caption truncate"><span style={{ color: s?.color }}>{s?.label}</span>{c.followers ? <span className="text-muted-foreground"> · {formatFollowers(c.followers)} seg.</span> : null}
                          {c.client_decision && <span className={c.client_decision === 'aprovado' ? 'text-success' : 'text-danger'}> · cliente {c.client_decision === 'aprovado' ? 'aprovou' : 'recusou'}</span>}
                        </p>
                      </button>
                      <span className="text-caption font-semibold shrink-0">{c.value ? formatBRL(c.value) : <span className="text-muted-foreground font-normal">sem valor</span>}</span>
                    </div>
                  )
                })}
                {candidates.length === 0 && <p className="text-caption text-muted-foreground">Nenhum candidato ainda. A meta é de 8 a 10 nomes.</p>}
              </div>
              {a.status === 'andamento' && (
                <div className="mt-2 grid grid-cols-2 sm:grid-cols-[1.3fr_1fr_0.8fr_0.9fr_auto] gap-2">
                  <input placeholder="@ do Instagram" value={cand.instagram} onChange={e => setCand(p => ({ ...p, instagram: e.target.value }))} className={`${input} !py-2 !text-caption`} />
                  <input placeholder="Nome" value={cand.name} onChange={e => setCand(p => ({ ...p, name: e.target.value }))} className={`${input} !py-2 !text-caption`} />
                  <input placeholder="Seguidores" inputMode="numeric" value={cand.followers} onChange={e => setCand(p => ({ ...p, followers: e.target.value.replace(/\D/g, '') }))} className={`${input} !py-2 !text-caption`} />
                  <MoneyInput placeholder="Valor" value={cand.value} onValueChange={v => setCand(p => ({ ...p, value: v }))} className={`${input} !py-2 !text-caption`} />
                  <button onClick={addCandidate} disabled={addingCand || (!cand.instagram.trim() && !cand.name.trim())}
                    className="col-span-2 sm:col-span-1 flex items-center justify-center gap-1 text-caption bg-ink text-on-ink px-3 py-2 rounded-lg disabled:opacity-40">
                    <Plus size={12} /> {addingCand ? '...' : 'Adicionar'}
                  </button>
                </div>
              )}
              <p className="text-caption text-muted-foreground mt-2">Cada candidato vira um contato na tela Contatos (prazo de resposta de 72h). Se o @ já existe na base, os dados dele vêm junto. ⭐ = finalista.</p>
            </div>
          )}

          {/* dados da ativação */}
          <div className="space-y-3">
            <p className="text-caption font-semibold text-muted-foreground">Dados da ativação</p>
            <div>
              <label className="text-caption text-muted-foreground block mb-1">Cliente</label>
              <HubSelect value={form.client_id} onChange={e => setForm(f => ({ ...f, client_id: e.target.value }))} className={input}>
                {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </HubSelect>
            </div>
            <div>
              <label className="text-caption text-muted-foreground block mb-1">Objetivo</label>
              <input value={form.objective} onChange={e => setForm(f => ({ ...f, objective: e.target.value }))} className={input} />
            </div>
            <div>
              <label className="text-caption text-muted-foreground block mb-1">Pacote</label>
              <input value={form.package} onChange={e => setForm(f => ({ ...f, package: e.target.value }))} placeholder="1 Reels + 3 stories" className={input} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-caption text-muted-foreground block mb-1">Verba</label>
                <MoneyInput value={form.budget} onValueChange={v => setForm(f => ({ ...f, budget: v }))} disabled={form.budget_open} className={`${input} disabled:opacity-40`} />
              </div>
              <label className="flex items-center gap-2 text-caption text-muted-foreground mt-5 cursor-pointer">
                <input type="checkbox" checked={form.budget_open} onChange={e => setForm(f => ({ ...f, budget_open: e.target.checked }))} /> Sem verba definida
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-caption text-muted-foreground block mb-1">Início</label>
                <input type="date" value={form.period_start} onChange={e => setForm(f => ({ ...f, period_start: e.target.value }))} className={input} />
              </div>
              <div>
                <label className="text-caption text-muted-foreground block mb-1">Fim</label>
                <input type="date" value={form.period_end} onChange={e => setForm(f => ({ ...f, period_end: e.target.value }))} className={input} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-caption text-muted-foreground block mb-1">Segmento</label>
                <input value={form.segment} onChange={e => setForm(f => ({ ...f, segment: e.target.value }))} className={input} />
              </div>
              <div>
                <label className="text-caption text-muted-foreground block mb-1">Bairro / região</label>
                <input value={form.region} onChange={e => setForm(f => ({ ...f, region: e.target.value }))} className={input} />
              </div>
            </div>
            <div>
              <label className="text-caption text-muted-foreground block mb-1">Contato no cliente</label>
              <input value={form.client_contact} onChange={e => setForm(f => ({ ...f, client_contact: e.target.value }))} className={input} />
            </div>
            <div>
              <label className="text-caption text-muted-foreground block mb-1">Observações</label>
              <textarea rows={3} value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} className={`${input} resize-none`} />
            </div>
            <button onClick={saveInfo} disabled={savingInfo} className="w-full text-body bg-ink text-on-ink py-2 rounded-lg hover:bg-ink-hover disabled:opacity-50">{savingInfo ? 'Salvando...' : 'Salvar dados'}</button>
          </div>

          {/* regras */}
          <div className="bg-chrome border border-line rounded-lg p-3">
            <p className="text-caption font-semibold flex items-center gap-2 mb-2"><ShieldCheck size={12} /> Regras da ativação · dono do processo: {PROCESS_OWNER}</p>
            <ul className="space-y-1">
              {RULES.map(r => <li key={r} className="text-caption text-muted-foreground flex gap-2"><span>•</span><span>{r}</span></li>)}
            </ul>
          </div>

          {/* histórico */}
          {events.length > 0 && (
            <div>
              <p className="text-caption font-semibold text-muted-foreground flex items-center gap-2 mb-2"><History size={11} /> Histórico</p>
              <div className="space-y-1">
                {events.map(ev => (
                  <p key={ev.id} className="text-caption text-muted-foreground">
                    <span className="text-foreground">{new Date(ev.created_at).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit' })}</span>
                    {' · '}{ev.from_stage ? `etapa ${ev.from_stage} → ${ev.to_stage}` : `começou na etapa ${ev.to_stage}`}{ev.owner ? ` · com ${ev.owner}` : ''}{ev.created_by ? ` · por ${ev.created_by}` : ''}{ev.note ? ` — ${ev.note}` : ''}
                  </p>
                ))}
              </div>
            </div>
          )}

          <div className="flex gap-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <button onClick={remove} className="flex items-center gap-2 text-caption border border-danger/30 text-danger/70 hover:text-danger px-3 py-2 rounded-lg"><Trash2 size={12} /> Apagar</button>
            {a.status === 'andamento' && (
              <button onClick={() => { if (confirm('Cancelar esta ativação?')) patch({ status: 'cancelada' }) }} className="text-caption border border-line text-muted-foreground hover:text-foreground px-3 py-2 rounded-lg">Cancelar ativação</button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

function toForm(a: Activation) {
  return {
    client_id: a.client_id ?? '',
    objective: a.objective ?? '',
    package: a.package ?? '',
    budget: a.budget ? String(a.budget) : '',
    budget_open: a.budget_open,
    period_start: a.period_start ?? '',
    period_end: a.period_end ?? '',
    segment: a.segment ?? '',
    region: a.region ?? '',
    client_contact: a.client_contact ?? '',
    notes: a.notes ?? '',
  }
}
