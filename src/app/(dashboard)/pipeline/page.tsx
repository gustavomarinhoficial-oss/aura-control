'use client'

import { useEffect, useState, useCallback, useRef, useMemo } from 'react'
import {
  Plus, X, Check, Trash2, Phone, Mail, FileText, AtSign, MapPin, User, Search, Trophy, ThumbsDown,
  AlertTriangle, Clock, RotateCcw, History, ArrowRight, MessageSquare, ChevronRight, Briefcase,
} from 'lucide-react'
import { formatBRL } from '@/lib/utils/format'
import { MoneyInput } from '@/components/ui/MoneyInput'
import { PageHeader, btnPrimary } from '@/components/ui/kit'
import { PillSelect } from '@/components/ui/PillSelect'
import { createClient } from '@/lib/supabase/client'
import { getRole, isFinanceRestricted, ROLE_NAME } from '@/lib/roles'
import { FUNNELS, funnelOf, isEntryFunnel, LOST_REASONS, STALE_DAYS, type Funnel, type LeadStatus } from '@/lib/pipeline/funnels'
import { OutboundGuide, hasOutboundGuide } from '@/components/domain/pipeline/OutboundGuide'
import { currentStep, dueLabel, localToday } from '@/lib/pipeline/outboundPlaybook'
import { alpha } from '@/lib/utils'
import { HubSelect } from '@/components/ui/HubSelect'
import { BigModal, bigSubmitCls, bigInputCls } from '@/components/ui/BigModal'

// ── Valor do contrato (só sócios): aparece ao ganhar um negócio na Negociação ──
function ContractValueModal({ lead, onClose, onSaved }: { lead: Lead; onClose: () => void; onSaved: (amount: number) => void }) {
  const [amount, setAmount] = useState<number | null>(lead.estimated_value ?? null)
  const [type, setType] = useState<'recorrente' | 'avulso'>('recorrente')
  const [name, setName] = useState('Marketing')
  const [start, setStart] = useState(localToday())
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function save() {
    if (!amount || amount <= 0) { setError('Coloque o valor do contrato.'); return }
    setSaving(true); setError('')
    try {
      // acha o cliente criado ao fechar (ou cria, se ainda não existir)
      const clients = await fetch('/api/clients').then(r => r.json()).catch(() => []) as { id: string; name: string }[]
      let client = (Array.isArray(clients) ? clients : []).find(c => c.name.trim().toLowerCase() === lead.company_name.trim().toLowerCase())
      if (!client) {
        const res = await fetch('/api/clients', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: lead.company_name, email: lead.contact_email ?? '', phone: lead.contact_phone ?? '', status: 'ativo' }) })
        if (!res.ok) throw new Error('Não consegui criar o cliente.')
        client = await res.json()
      }
      const svc = await fetch('/api/services', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ client_id: client!.id, name: name.trim() || 'Marketing', type, amount, ...(type === 'recorrente' && { recurrence: 'mensal' }), started_at: start }),
      })
      if (!svc.ok) throw new Error('Não consegui salvar o contrato.')
      await fetch(`/api/leads/${lead.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ estimated_value: amount }) })
      onSaved(amount)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não deu certo. Tente de novo.')
      setSaving(false)
    }
  }

  return (
    <BigModal icon={Trophy} iconClass="text-success" title="Valor do contrato" subtitle={`${lead.company_name} fechou 🎉`} onClose={onClose} width={560}
      footer={<button type="button" onClick={save} disabled={saving} className={bigSubmitCls}>{saving ? 'Salvando…' : 'Salvar contrato'}</button>}>
      <div className="space-y-4">
        <div>
          <p className="text-caption font-medium text-muted-foreground mb-1.5">Tipo</p>
          <div className="grid grid-cols-2 gap-2">
            {([['recorrente', 'Mensal (recorrente)'], ['avulso', 'Pagamento único']] as const).map(([k, l]) => (
              <button key={k} type="button" onClick={() => setType(k)} className={`h-11 rounded-full text-body font-medium transition-colors ${type === k ? 'bg-ink text-on-ink' : 'bg-surface shadow-card text-foreground hover:bg-surface-2'}`}>{l}</button>
            ))}
          </div>
        </div>
        <div>
          <p className="text-caption font-medium text-muted-foreground mb-1.5">{type === 'recorrente' ? 'Valor por mês' : 'Valor total'}</p>
          <MoneyInput value={amount == null ? '' : String(amount)} onValueChange={v => setAmount(v ? Number(v) : null)} className={`${bigInputCls} pl-9`} />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <p className="text-caption font-medium text-muted-foreground mb-1.5">Serviço</p>
            <input value={name} onChange={e => setName(e.target.value)} className={bigInputCls} />
          </div>
          <div>
            <p className="text-caption font-medium text-muted-foreground mb-1.5">Começa em</p>
            <input type="date" value={start} onChange={e => setStart(e.target.value)} className={bigInputCls} />
          </div>
        </div>
        <p className="text-caption text-muted-foreground">Vira um serviço no cadastro do cliente{type === 'recorrente' ? ' e as cobranças mensais entram no Financeiro' : ' e a cobrança entra no Financeiro'}.</p>
        {error && <p className="text-caption text-danger">{error}</p>}
      </div>
    </BigModal>
  )
}

// ── Confete ao fechar contrato ──────────────────────────────────────────────
function Confetti({ name, value }: { name: string; value: number | null }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')!
    canvas.width = window.innerWidth
    canvas.height = window.innerHeight
    const COLORS = ['#ffffff', '#22c55e', '#f59e0b', '#60a5fa', '#f472b6', '#34d399', '#fbbf24', '#f87171']
    const parts = Array.from({ length: 160 }, () => ({
      x: Math.random() * canvas.width, y: -20 - Math.random() * canvas.height * 0.4, r: 4 + Math.random() * 6,
      color: COLORS[Math.floor(Math.random() * COLORS.length)], vx: (Math.random() - 0.5) * 6, vy: 2 + Math.random() * 5,
      spin: (Math.random() - 0.5) * 0.3, angle: Math.random() * Math.PI * 2, rect: Math.random() > 0.5,
    }))
    let frame = 0, raf = 0
    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height)
      frame++
      for (const p of parts) {
        p.x += p.vx; p.y += p.vy; p.vy += 0.12; p.angle += p.spin
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.angle)
        ctx.globalAlpha = Math.max(0, 1 - frame / 160); ctx.fillStyle = p.color
        if (p.rect) ctx.fillRect(-p.r, -p.r / 2, p.r * 2, p.r); else { ctx.beginPath(); ctx.arc(0, 0, p.r, 0, Math.PI * 2); ctx.fill() }
        ctx.restore()
      }
      if (frame < 180) raf = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(raf)
  }, [])
  return (
    <div className="fixed inset-0 z-[9999] pointer-events-none flex items-center justify-center">
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
      <div className="relative text-center animate-bounce">
        <div className="text-display mb-3">🎉</div>
        <div className="bg-canvas border border-success/40 rounded-2xl px-8 py-5 shadow-2xl">
          <p className="text-success font-bold text-title">{name}</p>
          <p className="text-body text-muted-foreground mt-1">Contrato fechado!</p>
          {value ? <p className="text-title font-bold text-success mt-2">{formatBRL(value)}</p> : null}
          <p className="text-caption text-muted-foreground mt-2">Cliente criado automaticamente ✓</p>
        </div>
      </div>
    </div>
  )
}

interface Lead {
  id: string
  company_name: string
  contact_name: string | null
  contact_phone: string | null
  contact_email: string | null
  instagram: string | null
  origem: string | null
  responsavel: string | null
  estimated_value: number | null
  stage: string
  funnel?: Funnel | null
  status?: LeadStatus | null
  lost_reason?: string | null
  closed_at?: string | null
  notes: string | null
  last_contact_at: string | null
  cadence_step?: number | null
  cadence_started_at?: string | null
  meeting_at?: string | null
  meeting_id?: string | null
  created_at: string
}

interface LeadEvent { id: string; kind: string; text: string; author: string | null; created_at: string }

const ORIGEM_OPTIONS = ['Indicação', 'Instagram', 'LinkedIn', 'Facebook', 'Formulário', 'Prospecção ativa', 'Site', 'Anúncio', 'Evento', 'Parceiro', 'Outro']

const EMPTY_FORM = {
  company_name: '', contact_name: '', contact_phone: '', contact_email: '',
  instagram: '', origem: '', responsavel: '', estimated_value: '', notes: '', last_contact_at: '', expected_close_at: '',
}

// Etapas em que a data da reunião é marcada (vira reunião na aba Reuniões, com lembretes)
const MEETING_STAGES = ['reuniao_agendada', 'in_reuniao', 'so_reuniao', 'ind_reuniao', 'proposta_agendada']
const fmtMeeting = (iso: string) => new Date(iso).toLocaleString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

const leadFunnel = (l: Lead): Funnel => (l.funnel && FUNNELS.some(f => f.key === l.funnel) ? l.funnel : 'inbound')
const leadStatus = (l: Lead): LeadStatus => l.status ?? 'aberto'

// Dias na etapa atual (a cadência recomeça toda vez que o lead muda de etapa)
function daysInStage(l: Lead): number {
  const since = l.cadence_started_at || l.created_at.slice(0, 10)
  return Math.max(0, Math.floor((new Date(localToday() + 'T12:00:00').getTime() - new Date(since.slice(0, 10) + 'T12:00:00').getTime()) / 86400000))
}

const inputCls = 'w-full bg-surface-2 border border-transparent rounded-[12px] px-4 py-3 text-body focus:outline-none focus:border-ink placeholder:text-muted-foreground'
const labelCls = 'text-caption font-medium text-fg-2 flex items-center gap-2 mb-2'

function when(iso: string) {
  const d = new Date(iso)
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }) + ' · ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
}

export default function PipelinePage() {
  const [funnel, setFunnelState] = useState<Funnel>('outbound')
  const [statusView, setStatusView] = useState<LeadStatus>('aberto')
  const [query, setQuery] = useState('')
  const [myName, setMyName] = useState('')
  const [leads, setLeads] = useState<Lead[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [addingStage, setAddingStage] = useState<string | null>(null)
  const [newForm, setNewForm] = useState({ ...EMPTY_FORM })
  const [addSaving, setAddSaving] = useState(false)
  const [activeDrag, setActiveDrag] = useState<Lead | null>(null)
  const [overStage, setOverStage] = useState<string | null>(null)
  const [celebrating, setCelebrating] = useState<Lead | null>(null)
  const [partner, setPartner] = useState(false)
  const [valueFor, setValueFor] = useState<Lead | null>(null)
  const [askValueId, setAskValueId] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const pendingDrag = useRef<{ lead: Lead; x: number; y: number; pointerId: number; el: Element } | null>(null)
  const isDraggingRef = useRef(false)
  const overStageRef = useRef<string | null>(null)
  const colRefs = useRef<Map<string, Element>>(new Map())
  const rectsRef = useRef<[string, DOMRect][]>([])
  const ghostRef = useRef<HTMLDivElement | null>(null)

  const load = useCallback(async () => {
    const data = await fetch('/api/leads').then(r => r.json()).catch(() => [])
    setLeads(Array.isArray(data) ? data : [])
    setLoading(false)
  }, [])

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load() }, [load])

  useEffect(() => {
    // lembra o último funil aberto (só existe no navegador, por isso depois de montar)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    try { const f = localStorage.getItem('pipeline-funnel-v2'); if (f && FUNNELS.some(x => x.key === f)) setFunnelState(f as Funnel) } catch {}
    // aviso do celular abre direto o negócio
    const neg = new URLSearchParams(window.location.search).get('negocio')
    if (neg) setSelectedId(neg)
    // aviso de negócio fechado: abre a janela do valor do contrato
    const valor = new URLSearchParams(window.location.search).get('valor')
    if (valor) setAskValueId(valor)
    createClient().auth.getUser().then(({ data: { user } }) => {
      if (!user) return
      const role = getRole(user.user_metadata, user.app_metadata)
      setMyName(ROLE_NAME[role] || '')
      setPartner(!isFinanceRestricted(role))
    })
  }, [])

  function flash(msg: string) { setToast(msg); setTimeout(() => setToast(null), 3500) }

  useEffect(() => {
    if (!askValueId || !partner || !leads.length) return
    const lead = leads.find(l => l.id === askValueId)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (lead) setValueFor(lead)
    setAskValueId(null)
  }, [askValueId, partner, leads])

  function setFunnel(f: Funnel) {
    setFunnelState(f)
    setAddingStage(null)
    try { localStorage.setItem('pipeline-funnel-v2', f) } catch {}
  }

  const current = funnelOf(funnel)
  const STAGES = current.stages

  const selected = leads.find(l => l.id === selectedId) ?? null

  // Salva e devolve o lead atualizado (ou null se der erro)
  async function patch(id: string, body: Record<string, unknown>): Promise<Lead | null> {
    const res = await fetch(`/api/leads/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    if (!res.ok) { alert((await res.json().catch(() => ({}))).error ?? 'Erro ao salvar'); load(); return null }
    const updated = await res.json()
    setLeads(ls => ls.map(l => l.id === updated.id ? updated : l))
    return updated
  }

  async function moveLead(id: string, newStage: string) {
    const lead = leads.find(l => l.id === id)
    if (!lead || newStage === lead.stage) return
    // mudou de etapa: a cadência daquela etapa começa hoje, no primeiro passo
    const reset = { cadence_step: 0, cadence_started_at: localToday() }
    setLeads(ls => ls.map(l => l.id === id ? { ...l, stage: newStage, ...reset } : l))
    await patch(id, { stage: newStage, ...reset })
  }

  // Concluir / voltar um passo da cadência
  async function setStep(id: string, n: number) {
    const lead = leads.find(l => l.id === id)
    const body = { cadence_step: n, ...(!lead?.cadence_started_at && { cadence_started_at: localToday() }) }
    setLeads(ls => ls.map(l => l.id === id ? { ...l, ...body } : l))
    await patch(id, body)
  }

  // Ganho: nos funis de entrada a reunião aconteceu → vai para Negociação (R1). Na Negociação = contrato → vira cliente.
  async function winLead(lead: Lead) {
    if (isEntryFunnel(leadFunnel(lead))) {
      const up = await patch(lead.id, { funnel: 'negociacao', stage: 'r1', status: 'aberto', cadence_step: 0, cadence_started_at: localToday(), event: 'Reunião realizada: foi para a Negociação' })
      if (up) flash(`${lead.company_name} foi para Negociação · Reunião realizada (R1)`)
      return
    }
    const up = await patch(lead.id, { status: 'ganho' })
    if (!up) return
    setSelectedId(null)
    setCelebrating(lead)
    setTimeout(() => setCelebrating(null), 3500)
    // vira cliente (e o contrato recorrente, se tiver valor)
    ;(async () => {
      const clientRes = await fetch('/api/clients', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: lead.company_name, email: lead.contact_email ?? '', phone: lead.contact_phone ?? '', status: 'ativo',
          notes: [lead.notes, lead.instagram ? `Instagram: ${lead.instagram}` : '', lead.responsavel ? `Responsável: ${lead.responsavel}` : ''].filter(Boolean).join('\n'),
        }),
      })
      void clientRes
      if (partner) {
        // sócio: já pede o valor do contrato na tela
        setTimeout(() => setValueFor(lead), 1200)
      } else {
        // equipe: avisa os sócios no celular para colocarem o valor
        await fetch(`/api/leads/${lead.id}/won`, { method: 'POST' }).catch(() => null)
        flash('Avisei os sócios para colocarem o valor do contrato.')
      }
    })()
  }

  async function loseLead(lead: Lead, reason: string, note: string) {
    const up = await patch(lead.id, { status: 'perdido', lost_reason: reason, ...(note.trim() && { event: `Motivo: ${note.trim()}` }) })
    if (up) { setSelectedId(null); flash(`${lead.company_name} marcado como perdido`) }
  }

  async function reopenLead(lead: Lead) {
    const up = await patch(lead.id, { status: 'aberto' })
    if (up) flash(`${lead.company_name} voltou para ${funnelOf(leadFunnel(up)).label}`)
  }

  // Passa o lead para outro funil: entra na primeira etapa de lá
  async function changeFunnel(lead: Lead, to: Funnel) {
    await patch(lead.id, { funnel: to, stage: funnelOf(to).stages[0].key, cadence_step: 0, cadence_started_at: localToday() })
  }

  async function deleteLead(lead: Lead) {
    if (!confirm(`Apagar "${lead.company_name}" de vez? Esta ação não pode ser desfeita. (Para tirar do quadro sem apagar, use "Perdido".)`)) return
    await fetch(`/api/leads/${lead.id}`, { method: 'DELETE' })
    setLeads(ls => ls.filter(l => l.id !== lead.id))
    setSelectedId(null)
  }

  async function addLead(stage: string) {
    if (!newForm.company_name.trim()) return
    setAddSaving(true)
    const res = await fetch('/api/leads', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...newForm, stage, funnel,
        origem: newForm.origem || ({ outbound: 'Prospecção ativa', inbound: 'Formulário', social: 'Instagram', indicacao: 'Indicação', negociacao: '' } as Record<Funnel, string>)[funnel],
        estimated_value: newForm.estimated_value ? Number(newForm.estimated_value) : null,
        cadence_started_at: localToday(),
      }),
    })
    if (!res.ok) alert((await res.json().catch(() => ({}))).error ?? 'Erro ao criar o negócio')
    else {
      const lead = await res.json()
      setLeads(ls => [lead, ...ls])
      setNewForm({ ...EMPTY_FORM })
      setAddingStage(null)
    }
    setAddSaving(false)
  }

  // ── Arrastar entre etapas (o card fantasma anda sem redesenhar o quadro) ──
  function startDrag(e: React.PointerEvent, lead: Lead) {
    pendingDrag.current = { lead, x: e.clientX, y: e.clientY, pointerId: e.pointerId, el: e.currentTarget as Element }
    isDraggingRef.current = false
  }
  function moveDrag(e: React.PointerEvent) {
    const p = pendingDrag.current
    if (!p) return
    if (!isDraggingRef.current) {
      if (Math.hypot(e.clientX - p.x, e.clientY - p.y) < 8) return
      isDraggingRef.current = true
      p.el.setPointerCapture(p.pointerId)
      rectsRef.current = [...colRefs.current.entries()].map(([k, el]) => [k, el.getBoundingClientRect()] as [string, DOMRect])
      setActiveDrag(p.lead)
    }
    if (ghostRef.current) { ghostRef.current.style.left = `${e.clientX - 110}px`; ghostRef.current.style.top = `${e.clientY - 28}px` }
    let found: string | null = null
    for (const [k, r] of rectsRef.current) {
      if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) { found = k; break }
    }
    if (found !== overStageRef.current) { overStageRef.current = found; setOverStage(found) }
  }
  function endDrag() {
    const p = pendingDrag.current
    if (isDraggingRef.current && p && overStageRef.current && overStageRef.current !== p.lead.stage) moveLead(p.lead.id, overStageRef.current)
    pendingDrag.current = null
    setTimeout(() => { isDraggingRef.current = false }, 0)
    setActiveDrag(null); setOverStage(null); overStageRef.current = null
  }

  // ── Números ──
  const q = query.trim().toLowerCase()
  const matches = useCallback((l: Lead) => !q || [l.company_name, l.contact_name, l.contact_phone, l.instagram].some(v => v?.toLowerCase().includes(q)), [q])
  const open = useMemo(() => leads.filter(l => leadStatus(l) === 'aberto'), [leads])
  const funnelOpen = useMemo(() => open.filter(l => leadFunnel(l) === funnel && matches(l)), [open, funnel, matches])
  const stageOf = (l: Lead) => STAGES.some(s => s.key === l.stage) ? l.stage : STAGES[0].key
  const monthStart = localToday().slice(0, 8) + '01'
  const wonMonth = leads.filter(l => leadStatus(l) === 'ganho' && (l.closed_at ?? '') >= monthStart)
  const lostMonth = leads.filter(l => leadStatus(l) === 'perdido' && (l.closed_at ?? '') >= monthStart)
  const stale = open.filter(l => daysInStage(l) > STALE_DAYS)
  const openValue = open.reduce((s, l) => s + (l.estimated_value ?? 0), 0)
  const closedList = leads.filter(l => leadStatus(l) === statusView && leadFunnel(l) === funnel && matches(l))
    .sort((a, b) => (b.closed_at ?? '').localeCompare(a.closed_at ?? ''))

  return (
    <div className="flex flex-col h-full">
      <PageHeader
        title="Pipeline"
        subtitle="Prospecção, Inbound, Social Selling e Indicações levam até a reunião. Depois, tudo segue na Negociação."
        actions={
          <button onClick={() => { setStatusView('aberto'); setAddingStage(STAGES[0].key); setNewForm({ ...EMPTY_FORM }) }} className={btnPrimary}>
            <Plus size={15} /> Novo negócio
          </button>
        }
      />

      {/* Números do funil todo */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 my-4 shrink-0">
        {[
          { label: 'Em aberto', value: formatBRL(openValue), note: `${open.length} negócios`, icon: Clock, color: 'var(--ink)', priv: true },
          { label: 'Ganhos no mês', value: String(wonMonth.length), note: wonMonth.length ? formatBRL(wonMonth.reduce((s, l) => s + (l.estimated_value ?? 0), 0)) : 'contratos fechados', icon: Trophy, color: '#22c55e', priv: false },
          { label: 'Perdidos no mês', value: String(lostMonth.length), note: 'negócios', icon: ThumbsDown, color: '#ef4444', priv: false },
          { label: 'Parados', value: String(stale.length), note: `mais de ${STALE_DAYS} dias na etapa`, icon: AlertTriangle, color: '#f59e0b', priv: false },
        ].map(k => (
          <div key={k.label} className="bg-surface rounded-[18px] shadow-card px-3 sm:px-4 py-3 flex items-center gap-3 sm:gap-3 min-w-0">
            <span className="w-9 h-9 rounded-full flex items-center justify-center shrink-0" style={{ background: alpha(k.color.startsWith('#') ? k.color : '#888888', '1f') }}>
              <k.icon size={16} style={{ color: k.color }} />
            </span>
            <div className="min-w-0">
              <p className="text-caption text-muted-foreground truncate">{k.label}</p>
              <p className="text-body sm:text-title md:text-title font-extrabold tracking-tight leading-tight truncate" {...(k.priv && { 'data-private': true })}>{k.value}</p>
              <p className="text-caption text-muted-foreground truncate">{k.note}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Funis + filtros */}
      <div className="flex flex-col md:flex-row md:items-center gap-3 mb-3 shrink-0">
        <div className="flex gap-1 bg-surface shadow-card rounded-full p-1 overflow-x-auto no-scrollbar">
          {FUNNELS.map(f => {
            const n = open.filter(l => leadFunnel(l) === f.key).length
            return (
              <button key={f.key} onClick={() => setFunnel(f.key)}
                className={`px-4 h-8 text-caption font-medium rounded-full transition-colors whitespace-nowrap flex items-center gap-2 ${funnel === f.key ? 'bg-ink text-on-ink' : 'text-muted-foreground hover:text-foreground'}`}>
                {f.label}<span className={`text-caption ${funnel === f.key ? 'opacity-70' : 'text-fg-3'}`}>{n}</span>
              </button>
            )
          })}
        </div>
        <div className="flex items-center gap-2 md:ml-auto">
          <PillSelect label="Situação" value={statusView} onChange={v => setStatusView(v as LeadStatus)} className="w-[120px] shrink-0"
            options={[{ value: 'aberto', label: 'Ativos' }, { value: 'ganho', label: 'Ganhos' }, { value: 'perdido', label: 'Perdidos' }]} />
          <div className="relative flex-1 md:w-[220px] md:flex-none">
            <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-fg-3" />
            <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Buscar negócio…"
              className="w-full h-9 md:h-10 rounded-full bg-surface shadow-card pl-9 pr-3 text-body focus:outline-none placeholder:text-muted-foreground" />
          </div>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center flex-1 py-20">
          <div className="w-5 h-5 border-2 border-ink border-t-transparent rounded-full animate-spin" />
        </div>
      ) : statusView !== 'aberto' ? (
        // Ganhos / perdidos do funil, em lista
        <div className="bg-surface rounded-[20px] shadow-card divide-y divide-line overflow-hidden mb-6">
          {closedList.length === 0 && <p className="text-body text-muted-foreground text-center py-12">Nenhum negócio {statusView === 'ganho' ? 'ganho' : 'perdido'} em {current.label}.</p>}
          {closedList.map(l => (
            <div key={l.id} className="flex items-center gap-3 px-4 py-3 hover:bg-surface-2/60 cursor-pointer" onClick={() => setSelectedId(l.id)}>
              <span className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${statusView === 'ganho' ? 'bg-success/15 text-success' : 'bg-danger/15 text-danger'}`}>
                {statusView === 'ganho' ? <Trophy size={14} /> : <ThumbsDown size={14} />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-body font-semibold truncate">{l.company_name}</p>
                <p className="text-caption text-muted-foreground truncate">
                  {l.contact_name ? `${l.contact_name} · ` : ''}{statusView === 'perdido' ? (l.lost_reason ?? 'Sem motivo') : funnelOf(leadFunnel(l)).stages.find(s => s.key === l.stage)?.label}
                  {l.closed_at ? ` · ${new Date(l.closed_at).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}` : ''}
                </p>
              </div>
              {l.estimated_value ? <span className="text-caption font-semibold shrink-0" data-private>{formatBRL(l.estimated_value)}</span> : null}
              <button onClick={e => { e.stopPropagation(); reopenLead(l) }} className="shrink-0 h-8 px-3 rounded-full bg-surface-2 text-caption font-medium inline-flex items-center gap-2 hover:bg-surface-3">
                <RotateCcw size={12} /> Reabrir
              </button>
            </div>
          ))}
        </div>
      ) : (
        // Quadro: as etapas dividem a largura (sem rolar para o lado); no celular, uma embaixo da outra
        <div className="pb-6 flex flex-col gap-3 md:grid md:gap-3" style={{ gridTemplateColumns: `repeat(${STAGES.length}, minmax(0, 1fr))` }}>
          {STAGES.map(s => {
            const cards = funnelOpen.filter(l => stageOf(l) === s.key)
            const val = cards.reduce((sum, l) => sum + (l.estimated_value ?? 0), 0)
            const over = overStage === s.key
            return (
              <div key={s.key}
                ref={el => { if (el) colRefs.current.set(s.key, el); else colRefs.current.delete(s.key) }}
                className="flex flex-col rounded-[18px] bg-surface/60 min-w-0 md:min-h-[calc(100dvh-360px)] transition-shadow"
                style={{ boxShadow: over ? `0 0 0 2px ${s.color}` : undefined }}>
                <div className="px-3 pt-3 pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
                      <span className="text-caption font-semibold leading-tight truncate" title={s.label}>{s.label}</span>
                      <span className="text-caption text-muted-foreground bg-surface-2 px-2 py-1 rounded-full shrink-0">{cards.length}</span>
                    </div>
                    <button onClick={() => { setAddingStage(s.key); setNewForm({ ...EMPTY_FORM }) }} aria-label="Adicionar negócio"
                      className="text-muted-foreground hover:text-foreground shrink-0"><Plus size={14} /></button>
                  </div>
                  <p className="text-caption text-muted-foreground pl-4 mt-1" data-private>{formatBRL(val)}</p>
                </div>

                <div className="px-2 pb-3 space-y-2 flex-1">
                  {cards.map(lead => {
                    const cs = currentStep(lead.stage, lead.cadence_step, lead.cadence_started_at, lead.meeting_at)
                    const days = daysInStage(lead)
                    const isStale = days > STALE_DAYS
                    return (
                      <div key={lead.id}
                        onPointerDown={e => startDrag(e, lead)} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag}
                        onClick={() => { if (!isDraggingRef.current) setSelectedId(lead.id) }}
                        style={{ touchAction: 'none', opacity: activeDrag?.id === lead.id ? 0.35 : 1 }}
                        className="bg-canvas rounded-[14px] p-3 shadow-card hover:ring-1 hover:ring-line-strong cursor-grab active:cursor-grabbing select-none">
                        <p className="text-body font-semibold leading-snug line-clamp-2">{lead.company_name}</p>
                        {lead.contact_name && <p className="text-caption text-muted-foreground truncate mt-1 flex items-center gap-1"><User size={10} />{lead.contact_name}</p>}
                        <div className="flex items-center justify-between gap-2 mt-2">
                          <span className="text-caption font-semibold" data-private>{formatBRL(lead.estimated_value ?? 0)}</span>
                          <span className={`text-caption font-medium shrink-0 ${isStale ? 'text-danger' : 'text-fg-3'}`} title="Dias nesta etapa">
                            {isStale && '⚠ '}{days}d
                          </span>
                        </div>
                        {lead.meeting_at && MEETING_STAGES.includes(lead.stage) && (
                          <p className="mt-2 text-caption font-medium text-[#a78bfa] flex items-center gap-1"><Clock size={11} /> {fmtMeeting(lead.meeting_at)}</p>
                        )}
                        {cs ? (
                          <p className={`mt-2 text-caption font-medium leading-snug rounded-[8px] px-2 py-1 truncate ${cs.done ? 'bg-success/10 text-success' : cs.late ? 'bg-danger/12 text-danger' : 'bg-surface-2 text-fg-2'}`}>
                            {cs.done ? '✓ Cadência concluída' : `${cs.late ? 'Atrasada: ' : '▸ '}${cs.step.title}${cs.due && !cs.late ? ` · ${dueLabel(cs.due)}` : ''}`}
                          </p>
                        ) : (
                          <p className="mt-2 text-caption text-fg-3">Sem atividade</p>
                        )}
                      </div>
                    )
                  })}
                  {cards.length === 0 && <p className="text-caption text-fg-3 text-center py-5">Nenhum negócio</p>}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Card fantasma ao arrastar */}
      {activeDrag && (
        <div ref={ghostRef} style={{ position: 'fixed', left: -9999, top: -9999, width: 220, zIndex: 9999, pointerEvents: 'none', transform: 'rotate(2deg)' }}
          className="bg-canvas ring-1 ring-ink rounded-[14px] p-3 shadow-2xl opacity-95">
          <p className="text-body font-semibold truncate">{activeDrag.company_name}</p>
          {activeDrag.contact_name && <p className="text-caption text-muted-foreground mt-1 truncate">{activeDrag.contact_name}</p>}
        </div>
      )}

      {addingStage && (
        <NewDealModal stages={STAGES} initialStage={addingStage} funnelLabel={current.label} form={newForm} setForm={setNewForm}
          leads={leads} saving={addSaving} onClose={() => setAddingStage(null)} onSubmit={st => addLead(st)} />
      )}

      {selected && (
        <DealModal key={selected.id} lead={selected} myName={myName}
          onClose={() => setSelectedId(null)}
          onMove={st => moveLead(selected.id, st)}
          onStep={n => setStep(selected.id, n)}
          onSave={body => patch(selected.id, body)}
          onWin={() => winLead(selected)}
          onLose={(r, n) => loseLead(selected, r, n)}
          onReopen={() => reopenLead(selected)}
          onFunnel={f => changeFunnel(selected, f)}
          onDelete={() => deleteLead(selected)} />
      )}

      {toast && (
        <div className="fixed bottom-24 lg:bottom-6 left-1/2 -translate-x-1/2 z-[70] bg-ink text-on-ink text-body font-medium px-4 py-3 rounded-full shadow-float flex items-center gap-2">
          <Check size={14} /> {toast}
        </div>
      )}

      {celebrating && <Confetti name={celebrating.company_name} value={celebrating.estimated_value} />}
      {valueFor && (
        <ContractValueModal lead={valueFor} onClose={() => setValueFor(null)}
          onSaved={amount => { const id = valueFor.id; setLeads(ls => ls.map(l => l.id === id ? { ...l, estimated_value: amount } : l)); setValueFor(null); flash(`Contrato de ${valueFor.company_name} salvo: ${formatBRL(amount)}`) }} />
      )}
    </div>
  )
}

// ── Janela do negócio: etapas no topo, ganho/perdido, dados à esquerda, cadência e histórico à direita ──
function DealModal({ lead, myName, onClose, onMove, onStep, onSave, onWin, onLose, onReopen, onFunnel, onDelete }: {
  lead: Lead; myName: string
  onClose: () => void
  onMove: (stage: string) => void
  onStep: (n: number) => void
  onSave: (body: Record<string, unknown>) => Promise<Lead | null>
  onWin: () => void
  onLose: (reason: string, note: string) => void
  onReopen: () => void
  onFunnel: (f: Funnel) => void
  onDelete: () => void
}) {
  const f = funnelOf(leadFunnel(lead))
  const status = leadStatus(lead)
  const stageIdx = Math.max(0, f.stages.findIndex(s => s.key === lead.stage))
  const days = daysInStage(lead)
  const [form, setForm] = useState({
    company_name: lead.company_name, contact_name: lead.contact_name ?? '', contact_phone: lead.contact_phone ?? '',
    contact_email: lead.contact_email ?? '', instagram: lead.instagram ?? '', origem: lead.origem ?? '',
    responsavel: lead.responsavel ?? '', estimated_value: lead.estimated_value ? String(lead.estimated_value) : '', notes: lead.notes ?? '',
  })
  const [saving, setSaving] = useState(false)
  const [savedAt, setSavedAt] = useState(false)
  const [losing, setLosing] = useState(false)
  const [reason, setReason] = useState('')
  const [lostNote, setLostNote] = useState('')
  const [events, setEvents] = useState<LeadEvent[]>([])
  const [note, setNote] = useState('')
  const set = (k: keyof typeof form, v: string) => setForm(p => ({ ...p, [k]: v }))
  const dirty = (Object.keys(form) as (keyof typeof form)[]).some(k => (form[k] || '') !== String((k === 'estimated_value' ? (lead.estimated_value ?? '') : (lead[k] ?? ''))))

  const loadEvents = useCallback(() => {
    fetch(`/api/leads/${lead.id}/events`).then(r => r.json()).then(d => setEvents(Array.isArray(d) ? d : [])).catch(() => {})
  }, [lead.id])
  // recarrega o histórico quando o negócio muda de etapa, funil ou situação
  useEffect(() => { loadEvents() }, [loadEvents, lead.stage, lead.funnel, lead.status])

  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [])

  async function save() {
    setSaving(true)
    const up = await onSave({ ...form, estimated_value: form.estimated_value ? Number(form.estimated_value) : null })
    setSaving(false)
    if (up) { setSavedAt(true); setTimeout(() => setSavedAt(false), 2000) }
  }
  async function addNote() {
    if (!note.trim()) return
    const up = await onSave({ event: note })
    if (up) { setNote(''); loadEvents() }
  }

  const evIcon = (k: string) => k === 'reuniao' ? Clock : k === 'ganho' ? Trophy : k === 'perdido' ? ThumbsDown : k === 'nota' ? MessageSquare : k === 'criado' ? Plus : ArrowRight

  return (
    <div className="fixed inset-0 z-50 h-dvh" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm pointer-events-none" />
      <div className="absolute inset-0 md:inset-auto md:left-1/2 md:top-1/2 md:-translate-x-1/2 md:-translate-y-1/2 md:w-[min(1080px,calc(100vw-3rem))] md:max-h-[calc(100dvh-3rem)] bg-canvas md:rounded-[26px] shadow-float flex flex-col overflow-hidden animate-in zoom-in-95 fade-in duration-200">
        {/* Topo */}
        <div className="px-4 md:px-7 pt-[max(0.875rem,env(safe-area-inset-top))] md:pt-5 pb-3 border-b border-line shrink-0">
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <h2 className="text-title md:text-display font-extrabold tracking-tight leading-tight truncate">{lead.company_name}</h2>
              <p className="text-caption text-muted-foreground flex items-center gap-1 mt-1 truncate">
                {f.label} <ChevronRight size={12} /> {f.stages[stageIdx]?.label}
                {status !== 'aberto' && <span className={`ml-2 px-2 py-1 rounded-full text-caption font-semibold ${status === 'ganho' ? 'bg-success/15 text-success' : 'bg-danger/15 text-danger'}`}>{status === 'ganho' ? 'Ganho' : `Perdido${lead.lost_reason ? ` · ${lead.lost_reason}` : ''}`}</span>}
              </p>
            </div>
            {status === 'aberto' ? (
              <div className="hidden md:flex items-center gap-2 shrink-0">
                <button onClick={() => setLosing(true)} className="h-9 px-4 rounded-full border border-danger/40 text-danger text-body font-semibold inline-flex items-center gap-2 hover:bg-danger/10"><ThumbsDown size={14} /> Perdido</button>
                <button onClick={onWin} className="h-9 px-4 rounded-full bg-success text-white text-body font-semibold inline-flex items-center gap-2 hover:opacity-90"><Trophy size={14} /> Ganho</button>
              </div>
            ) : (
              <button onClick={onReopen} className="hidden md:inline-flex h-9 px-4 rounded-full bg-surface-2 text-body font-medium items-center gap-2 hover:bg-surface-3 shrink-0"><RotateCcw size={13} /> Reabrir</button>
            )}
            <button onClick={onClose} aria-label="Fechar" className="w-10 h-10 -mr-1 flex items-center justify-center rounded-full hover:bg-surface-2 shrink-0"><X size={20} /></button>
          </div>
          {/* Etapas clicáveis */}
          <div className="flex gap-1 mt-3">
            {f.stages.map((s, i) => (
              <button key={s.key} onClick={() => status === 'aberto' && onMove(s.key)} disabled={status !== 'aberto'} title={s.label}
                className={`flex-1 min-w-0 h-8 rounded-[9px] text-caption font-medium px-2 truncate transition-colors ${i === stageIdx ? 'bg-ink text-on-ink' : i < stageIdx ? 'bg-ink/15 text-fg-2' : 'bg-surface-2 text-muted-foreground hover:text-foreground'} disabled:cursor-default`}>
                <span className="hidden sm:inline">{s.label}</span><span className="sm:hidden">{i + 1}</span>
              </button>
            ))}
          </div>
          {status === 'aberto' && days > STALE_DAYS && (
            <p className="text-caption text-danger mt-2 flex items-center gap-2"><AlertTriangle size={12} /> Parado há {days} dias nesta etapa (limite: {STALE_DAYS} dias)</p>
          )}
        </div>

        {/* Corpo */}
        <div className="flex-1 overflow-y-auto overscroll-contain">
          <div className="grid md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] gap-5 md:gap-7 px-4 md:px-7 py-4 md:py-6">
            {/* Dados */}
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <label className={labelCls}><FileText size={11} /> Empresa</label>
                  <input value={form.company_name} onChange={e => set('company_name', e.target.value)} className={inputCls} />
                </div>
                <div>
                  <label className={labelCls}><User size={11} /> Contato</label>
                  <input value={form.contact_name} onChange={e => set('contact_name', e.target.value)} placeholder="Nome" className={inputCls} />
                </div>
                <div>
                  <label className={labelCls}>Valor mensal</label>
                  <MoneyInput value={form.estimated_value} onValueChange={v => set('estimated_value', v)} placeholder="0,00" className={inputCls} />
                </div>
                <div>
                  <label className={labelCls}><Phone size={11} /> WhatsApp</label>
                  <input value={form.contact_phone} onChange={e => set('contact_phone', e.target.value)} placeholder="(21) 99999-9999" className={inputCls} />
                </div>
                <div>
                  <label className={labelCls}><AtSign size={11} /> Instagram</label>
                  <input value={form.instagram} onChange={e => set('instagram', e.target.value)} placeholder="@clinica" className={inputCls} />
                </div>
                <div className="col-span-2">
                  <label className={labelCls}><Mail size={11} /> Email</label>
                  <input type="email" value={form.contact_email} onChange={e => set('contact_email', e.target.value)} placeholder="contato@clinica.com" className={inputCls} />
                </div>
                <div>
                  <label className={labelCls}><MapPin size={11} /> Origem</label>
                  <HubSelect value={form.origem} onChange={e => set('origem', e.target.value)} className={inputCls}>
                    <option value="">Selecionar</option>
                    {[...new Set([...ORIGEM_OPTIONS, ...(form.origem ? [form.origem] : [])])].map(o => <option key={o} value={o}>{o}</option>)}
                  </HubSelect>
                </div>
                <div>
                  <label className={labelCls}><User size={11} /> Responsável</label>
                  <input value={form.responsavel} onChange={e => set('responsavel', e.target.value)} placeholder="Ex: Gustavo" className={inputCls} />
                </div>
                <div className="col-span-2">
                  <label className={labelCls}><FileText size={11} /> Observações</label>
                  <textarea rows={3} value={form.notes} onChange={e => set('notes', e.target.value)} placeholder="Dor que ele contou, contexto, próximos passos..." className={`${inputCls} resize-none`} />
                </div>
              </div>
              {(dirty || savedAt) && (
                <button onClick={save} disabled={saving || !form.company_name.trim()} className={`${btnPrimary} w-full`}>
                  <Check size={14} /> {saving ? 'Salvando...' : savedAt ? 'Salvo' : 'Salvar dados'}
                </button>
              )}
              <div>
                <label className={labelCls}>Funil</label>
                <div className="flex flex-wrap gap-2">
                  {FUNNELS.map(x => (
                    <button key={x.key} onClick={() => x.key !== f.key && onFunnel(x.key)} disabled={status !== 'aberto'}
                      className={`text-caption h-8 px-3 rounded-full transition-colors ${x.key === f.key ? 'bg-ink text-on-ink font-semibold' : 'bg-surface-2 text-muted-foreground hover:text-foreground'}`}>
                      {x.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Cadência + histórico */}
            <div className="space-y-5 min-w-0">
              {status === 'aberto' && MEETING_STAGES.includes(lead.stage) && (
                <MeetingBox lead={lead} onSave={v => onSave({ meeting_at: v })} />
              )}
              {status === 'aberto' && hasOutboundGuide(lead.stage) && (
                <div className="rounded-[18px] bg-surface p-4">
                  <p className="text-body font-bold mb-3">O que fazer agora</p>
                  <OutboundGuide key={lead.stage} stage={lead.stage} contactName={lead.contact_name} phone={lead.contact_phone} myName={myName}
                    step={lead.cadence_step} startedAt={lead.cadence_started_at} meetingAt={lead.meeting_at} onStep={onStep} />
                </div>
              )}
              <div>
                <p className="text-body font-bold mb-3 flex items-center gap-2"><History size={14} /> Histórico</p>
                <div className="flex gap-2 mb-3">
                  <input value={note} onChange={e => setNote(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') addNote() }}
                    placeholder="Anotar algo (ligação feita, retorno combinado...)" className={`${inputCls} flex-1`} />
                  <button onClick={addNote} disabled={!note.trim()} className="h-[42px] px-4 rounded-[12px] bg-surface-2 text-caption font-semibold disabled:opacity-40 hover:bg-surface-3">Anotar</button>
                </div>
                {events.length === 0 ? (
                  <p className="text-caption text-fg-3">Sem histórico ainda. Mudanças de etapa, ganho e perda aparecem aqui sozinhas.</p>
                ) : (
                  <ol className="space-y-3">
                    {events.map(ev => {
                      const Icon = evIcon(ev.kind)
                      return (
                        <li key={ev.id} className="flex gap-3">
                          <span className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${ev.kind === 'ganho' ? 'bg-success/15 text-success' : ev.kind === 'perdido' ? 'bg-danger/15 text-danger' : 'bg-surface-2 text-fg-2'}`}><Icon size={12} /></span>
                          <div className="min-w-0">
                            <p className="text-caption leading-snug">{ev.text}</p>
                            <p className="text-caption text-fg-3 mt-1">{when(ev.created_at)}{ev.author ? ` · ${ev.author}` : ''}</p>
                          </div>
                        </li>
                      )
                    })}
                  </ol>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Rodapé */}
        <div className="shrink-0 border-t border-line px-4 md:px-7 py-3 flex items-center gap-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <button onClick={onDelete} className="h-10 px-4 rounded-full border border-danger/30 text-danger/80 hover:text-danger hover:bg-danger/10 text-caption inline-flex items-center gap-2"><Trash2 size={13} /> <span className="hidden sm:inline">Apagar</span></button>
          <div className="flex-1" />
          {status === 'aberto' ? (
            <div className="flex md:hidden items-center gap-2">
              <button onClick={() => setLosing(true)} className="h-10 px-4 rounded-full border border-danger/40 text-danger text-body font-semibold inline-flex items-center gap-2"><ThumbsDown size={14} /> Perdido</button>
              <button onClick={onWin} className="h-10 px-4 rounded-full bg-success text-white text-body font-semibold inline-flex items-center gap-2"><Trophy size={14} /> Ganho</button>
            </div>
          ) : (
            <button onClick={onReopen} className="md:hidden h-10 px-4 rounded-full bg-surface-2 text-body font-medium inline-flex items-center gap-2"><RotateCcw size={13} /> Reabrir</button>
          )}
          <span className="hidden md:block text-caption text-fg-3 mr-2">{isEntryFunnel(f.key) ? 'Ganho = reunião feita: vai para a Negociação' : 'Ganho = contrato fechado: vira cliente'}</span>
          <button onClick={onClose} className="hidden md:inline-flex h-10 px-5 rounded-full bg-ink text-on-ink text-body font-semibold items-center">Concluir</button>
        </div>
      </div>

      {/* Motivo da perda */}
      {losing && (
        <div className="fixed inset-0 z-[60] bg-black/50 flex items-end sm:items-center justify-center sm:p-4" onClick={() => setLosing(false)}>
          <div className="bg-canvas w-full sm:max-w-md rounded-t-[24px] sm:rounded-[22px] p-5 space-y-4 shadow-float pb-[max(1.25rem,env(safe-area-inset-bottom))]" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <p className="text-title font-bold">Por que foi perdido?</p>
              <button onClick={() => setLosing(false)} className="w-8 h-8 rounded-full hover:bg-surface-2 flex items-center justify-center"><X size={16} /></button>
            </div>
            <div className="flex flex-wrap gap-2">
              {LOST_REASONS.map(r => (
                <button key={r} onClick={() => setReason(r)}
                  className={`h-9 px-4 rounded-full text-caption font-medium transition-colors ${reason === r ? 'bg-danger text-white' : 'bg-surface-2 text-fg-2 hover:bg-surface-3'}`}>{r}</button>
              ))}
            </div>
            <textarea rows={2} value={lostNote} onChange={e => setLostNote(e.target.value)} placeholder="Detalhe (opcional)" className={`${inputCls} resize-none`} />
            <button onClick={() => { onLose(reason, lostNote); setLosing(false) }} disabled={!reason}
              className="w-full h-11 rounded-full bg-danger text-white text-body font-semibold disabled:opacity-40">Marcar como perdido</button>
          </div>
        </div>
      )}
    </div>
  )
}

// Data da reunião: ao salvar, entra na aba Reuniões (com o Thomas) e os lembretes de 48h, 24h e 1h passam a valer
function MeetingBox({ lead, onSave }: { lead: Lead; onSave: (v: string | null) => Promise<Lead | null> }) {
  const parts = (iso: string | null | undefined) => {
    if (!iso) return { d: '', t: '' }
    const dt = new Date(iso)
    return { d: dt.toLocaleDateString('en-CA'), t: dt.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) }
  }
  const init = parts(lead.meeting_at)
  const [d, setD] = useState(init.d)
  const [t, setT] = useState(init.t)
  const [saving, setSaving] = useState(false)
  const changed = d !== init.d || t !== init.t
  async function save(clear = false) {
    setSaving(true)
    await onSave(clear || !d ? null : new Date(`${d}T${t || '10:00'}:00`).toISOString())
    setSaving(false)
  }
  return (
    <div className="rounded-[18px] bg-surface p-4">
      <p className="text-body font-bold mb-1 flex items-center gap-2"><Clock size={14} /> Data da reunião</p>
      <p className="text-caption text-muted-foreground mb-3">Entra na aba Reuniões e o Thomas recebe aviso 48h, 24h e 1h antes para mandar o lembrete.</p>
      <div className="flex gap-2">
        <input type="date" value={d} onChange={e => setD(e.target.value)} className={`${inputCls} flex-1 min-w-0`} />
        <input type="time" value={t} onChange={e => setT(e.target.value)} className={`${inputCls} !w-[110px] shrink-0`} />
      </div>
      <div className="flex items-center justify-between gap-2 mt-3">
        {lead.meeting_at && !changed ? (
          <p className="text-caption text-success flex items-center gap-1"><Check size={12} /> Marcada para {fmtMeeting(lead.meeting_at)}</p>
        ) : <span />}
        <div className="flex items-center gap-2">
          {lead.meeting_at && <button onClick={() => save(true)} disabled={saving} className="text-caption text-muted-foreground hover:text-danger">Tirar data</button>}
          {changed && d && <button onClick={() => save()} disabled={saving} className={btnPrimary}>{saving ? 'Salvando...' : 'Salvar data'}</button>}
        </div>
      </div>
    </div>
  )
}


// ── Novo negócio: janela no padrão do Hub ──
function Suggest({ label, placeholder, value, onChange, options, onPick, autoFocus, required }: {
  label: string; placeholder: string; value: string; onChange: (v: string) => void
  options: { key: string; title: string; sub?: string }[]; onPick: (key: string) => void; autoFocus?: boolean; required?: boolean
}) {
  const [focus, setFocus] = useState(false)
  const q = value.trim().toLowerCase()
  const list = q.length < 2 ? [] : options.filter(o => (o.title + ' ' + (o.sub ?? '')).toLowerCase().includes(q) && o.title.toLowerCase() !== q).slice(0, 6)
  return (
    <div className="relative">
      <label className="block text-caption font-semibold text-fg-2 mb-2">{label}{required && ' *'}</label>
      <div className="relative">
        <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
        <input autoFocus={autoFocus} value={value} placeholder={placeholder}
          onChange={e => onChange(e.target.value)} onFocus={() => setFocus(true)} onBlur={() => setTimeout(() => setFocus(false), 150)}
          className={`${bigInputCls} pl-11`} />
      </div>
      {focus && list.length > 0 && (
        <div className="absolute z-20 left-0 right-0 mt-2 glass border border-line rounded-[14px] p-2 shadow-float">
          {list.map(o => (
            <button key={o.key} type="button" onMouseDown={e => e.preventDefault()} onClick={() => { onPick(o.key); setFocus(false) }}
              className="w-full text-left px-3 py-2 rounded-[10px] hover:bg-surface-2">
              <span className="block text-body font-medium truncate">{o.title}</span>
              {o.sub && <span className="block text-caption text-muted-foreground truncate">{o.sub}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function NewDealModal({ stages, initialStage, funnelLabel, form, setForm, leads, saving, onClose, onSubmit }: {
  stages: { key: string; label: string; color: string }[]; initialStage: string; funnelLabel: string
  form: typeof EMPTY_FORM; setForm: React.Dispatch<React.SetStateAction<typeof EMPTY_FORM>>
  leads: Lead[]; saving: boolean; onClose: () => void; onSubmit: (stage: string) => void
}) {
  const [stage, setStage] = useState(initialStage)
  const set = (k: keyof typeof EMPTY_FORM) => (v: string) => setForm(f => ({ ...f, [k]: v }))
  const companies = [...new Map(leads.map(l => [l.company_name.toLowerCase(), l])).values()]
    .map(l => ({ key: l.id, title: l.company_name, sub: [l.contact_name, l.instagram].filter(Boolean).join(' · ') || undefined }))
  const contacts = [...new Map(leads.filter(l => l.contact_name || l.contact_email).map(l => [(l.contact_email || l.contact_name || '').toLowerCase(), l])).values()]
    .map(l => ({ key: l.id, title: l.contact_name || l.contact_email || '', sub: [l.contact_email, l.contact_phone, l.company_name].filter(Boolean).join(' · ') }))
  const fillContact = (id: string) => {
    const l = leads.find(x => x.id === id); if (!l) return
    setForm(f => ({ ...f, contact_name: l.contact_name ?? f.contact_name, contact_email: l.contact_email ?? f.contact_email, contact_phone: l.contact_phone ?? f.contact_phone }))
  }
  const fillCompany = (id: string) => {
    const l = leads.find(x => x.id === id); if (!l) return
    setForm(f => ({ ...f, company_name: l.company_name, instagram: f.instagram || (l.instagram ?? ''),
      contact_name: f.contact_name || (l.contact_name ?? ''), contact_email: f.contact_email || (l.contact_email ?? ''), contact_phone: f.contact_phone || (l.contact_phone ?? '') }))
  }
  const lbl = 'block text-caption font-semibold text-fg-2 mb-2'
  return (
    <BigModal icon={Briefcase} title="Novo negócio" subtitle={`Entra no funil ${funnelLabel}`} onClose={onClose} width={760}
      footer={<button type="button" onClick={() => onSubmit(stage)} disabled={saving || !form.company_name.trim()} className={bigSubmitCls}>{saving ? 'Criando...' : 'Criar negócio'}</button>}>
      <div className="space-y-5">
        <Suggest label="Empresa (título do negócio)" required autoFocus placeholder="Buscar ou digitar o nome da empresa" value={form.company_name}
          onChange={set('company_name')} options={companies} onPick={fillCompany} />
        <div>
          <label className={lbl}>Etapa</label>
          <div className="flex flex-wrap gap-2">
            {stages.map(st => (
              <button key={st.key} type="button" onClick={() => setStage(st.key)}
                className={`h-10 px-4 rounded-full text-body font-medium inline-flex items-center gap-2 ${stage === st.key ? 'bg-ink text-on-ink' : 'bg-surface shadow-card text-fg-2 hover:text-ink'}`}>
                <span className="w-2 h-2 rounded-full" style={{ background: st.color }} />{st.label}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={lbl}>Valor esperado <span className="font-normal text-muted-foreground">(opcional)</span></label>
            <MoneyInput placeholder="0,00 por mês" value={form.estimated_value} onValueChange={set('estimated_value')} className={bigInputCls} />
          </div>
          <div>
            <label className={lbl}>Previsão de fechamento <span className="font-normal text-muted-foreground">(opcional)</span></label>
            <input type="date" value={form.expected_close_at} onChange={e => set('expected_close_at')(e.target.value)} className={bigInputCls} />
          </div>
        </div>
        <div className="rounded-[18px] bg-surface/60 p-4 space-y-3">
          <Suggest label="Contato" placeholder="Buscar por nome ou e-mail" value={form.contact_name}
            onChange={set('contact_name')} options={contacts} onPick={fillContact} />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input placeholder="WhatsApp" value={form.contact_phone} onChange={e => set('contact_phone')(e.target.value)} className={bigInputCls} />
            <input placeholder="E-mail" type="email" value={form.contact_email} onChange={e => set('contact_email')(e.target.value)} className={bigInputCls} />
            <input placeholder="@instagram" value={form.instagram} onChange={e => set('instagram')(e.target.value)} className={bigInputCls} />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={lbl}>Origem</label>
            <HubSelect value={form.origem} onChange={e => set('origem')(e.target.value)} className={bigInputCls}>
              <option value="">Automática pelo funil</option>
              {ORIGEM_OPTIONS.map(o => <option key={o} value={o}>{o}</option>)}
            </HubSelect>
          </div>
          <div>
            <label className={lbl}>Observações <span className="font-normal text-muted-foreground">(opcional)</span></label>
            <input placeholder="Contexto, como chegou..." value={form.notes} onChange={e => set('notes')(e.target.value)} className={bigInputCls} />
          </div>
        </div>
      </div>
    </BigModal>
  )
}
