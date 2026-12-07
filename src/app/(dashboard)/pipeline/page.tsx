'use client'

import { useEffect, useState, useCallback, useRef } from 'react'
import { Plus, X, Check, Trash2, Phone, Mail, DollarSign, FileText, Calendar, Pencil, AtSign, MapPin, User } from 'lucide-react'
import { formatBRL } from '@/lib/utils/format'
import { MoneyInput } from '@/components/ui/MoneyInput'
import { createClient } from '@/lib/supabase/client'
import { getRole, ROLE_NAME } from '@/lib/roles'
import { FUNNELS, funnelOf, type Funnel } from '@/lib/pipeline/funnels'
import { OutboundGuide, hasOutboundGuide } from '@/components/domain/pipeline/OutboundGuide'
import { currentStep, dueLabel, localToday } from '@/lib/pipeline/outboundPlaybook'

// ── Confetti ────────────────────────────────────────────────────────────────
function Confetti({ name, value }: { name: string; value: number | null }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')!
    canvas.width  = window.innerWidth
    canvas.height = window.innerHeight

    const COLORS = ['#efefef','#22c55e','#f59e0b','#60a5fa','#f472b6','#34d399','#fbbf24','#f87171']
    const particles = Array.from({ length: 180 }, () => ({
      x: Math.random() * canvas.width,
      y: -20 - Math.random() * canvas.height * 0.4,
      r: 4 + Math.random() * 6,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      vx: (Math.random() - 0.5) * 6,
      vy: 2 + Math.random() * 5,
      spin: (Math.random() - 0.5) * 0.3,
      angle: Math.random() * Math.PI * 2,
      shape: Math.random() > 0.5 ? 'rect' : 'circle',
    }))

    let frame = 0
    let raf: number
    function draw() {
      ctx.clearRect(0, 0, canvas!.width, canvas!.height)
      frame++
      for (const p of particles) {
        p.x  += p.vx
        p.y  += p.vy
        p.vy += 0.12
        p.angle += p.spin
        ctx.save()
        ctx.translate(p.x, p.y)
        ctx.rotate(p.angle)
        ctx.globalAlpha = Math.max(0, 1 - frame / 160)
        ctx.fillStyle = p.color
        if (p.shape === 'rect') ctx.fillRect(-p.r, -p.r / 2, p.r * 2, p.r)
        else { ctx.beginPath(); ctx.arc(0, 0, p.r, 0, Math.PI * 2); ctx.fill() }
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
        <div className="text-5xl mb-3">🎉</div>
        <div className="bg-[#111] border border-[#22c55e]/40 rounded-2xl px-8 py-5 shadow-2xl">
          <p className="text-[#22c55e] font-bold text-lg">{name}</p>
          <p className="text-sm text-muted-foreground mt-1">Lead fechado!</p>
          {value && <p className="text-xl font-bold text-[#22c55e] mt-2">{formatBRL(value)}</p>}
          <p className="text-xs text-muted-foreground mt-2">Cliente criado automaticamente ✓</p>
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
  notes: string | null
  last_contact_at: string | null
  cadence_step?: number | null
  cadence_started_at?: string | null
  created_at: string
}

// Funil do lead. Leads de antes da coluna "funnel" (ou sem ela) vão pelo campo Origem.
function leadFunnel(l: Lead): Funnel {
  if (l.funnel) return l.funnel
  if (l.origem === 'Prospecção ativa') return 'outbound'
  if (l.origem === 'Indicação' || l.origem === 'Parceiro') return 'indicacao'
  return 'inbound'
}

const ORIGEM_OPTIONS = ['Indicação', 'Instagram', 'LinkedIn', 'Facebook', 'Prospecção ativa', 'Site', 'Evento', 'Parceiro', 'Outro']

const EMPTY_FORM = {
  company_name: '', contact_name: '', contact_phone: '', contact_email: '',
  instagram: '', origem: '', responsavel: '', estimated_value: '', notes: '', last_contact_at: '',
}

export default function PipelinePage() {
  const [funnel, setFunnelState] = useState<Funnel>('inbound')
  const [myName, setMyName] = useState('')
  // estágio pro qual o lead acabou de ir no Outbound: abre o "o que fazer agora"
  const [guide, setGuide] = useState<{ lead: Lead; stage: string } | null>(null)
  const [leads, setLeads] = useState<Lead[]>([])
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<Lead | null>(null)
  const [editForm, setEditForm] = useState({ ...EMPTY_FORM })
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [converting, setConverting] = useState(false)
  const [convertedId, setConvertedId] = useState<string | null>(null)
  const [addingStage, setAddingStage] = useState<string | null>(null)
  const [newForm, setNewForm] = useState({ ...EMPTY_FORM })
  const [addSaving, setAddSaving] = useState(false)
  const [activeDrag, setActiveDrag] = useState<Lead | null>(null)
  const [dragPos, setDragPos]       = useState({ x: 0, y: 0 })
  const [overStage, setOverStage]   = useState<string | null>(null)
  const [celebrating, setCelebrating] = useState<Lead | null>(null)
  const pendingDrag = useRef<{ lead: Lead; x: number; y: number; pointerId: number; el: Element } | null>(null)
  const isDraggingRef = useRef(false)
  const overStageRef  = useRef<string | null>(null)
  const colRefs       = useRef<Map<string, Element>>(new Map())

  const load = useCallback(async () => {
    const data = await fetch('/api/leads').then(r => r.json()).catch(() => [])
    setLeads(Array.isArray(data) ? data : [])
    setLoading(false)
  }, [])

  useEffect(() => { load() }, [load])

  useEffect(() => {
    // lembra a última aba aberta (só existe no navegador, por isso depois de montar)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    try { const f = localStorage.getItem('pipeline-funnel'); if (f && FUNNELS.some(x => x.key === f)) setFunnelState(f as Funnel) } catch {}
    createClient().auth.getUser().then(({ data: { user } }) => {
      if (user) setMyName(ROLE_NAME[getRole(user.user_metadata)] || '')
    })
  }, [])

  function setFunnel(f: Funnel) {
    setFunnelState(f)
    setAddingStage(null)
    try { localStorage.setItem('pipeline-funnel', f) } catch {}
  }

  const current = funnelOf(funnel)
  const STAGES = current.stages.map(st => ({ ...st, bg: st.color + '15' }))
  const END_STAGES = ['fechado', 'perdido']
  const openCount = STAGES.filter(st => !END_STAGES.includes(st.key)).length
  const half = Math.ceil(openCount / 2)

  function openEdit(lead: Lead) {
    setSelected(lead)
    setEditForm({
      company_name: lead.company_name,
      contact_name: lead.contact_name ?? '',
      contact_phone: lead.contact_phone ?? '',
      contact_email: lead.contact_email ?? '',
      instagram: lead.instagram ?? '',
      origem: lead.origem ?? '',
      responsavel: lead.responsavel ?? '',
      estimated_value: lead.estimated_value ? String(lead.estimated_value) : '',
      notes: lead.notes ?? '',
      last_contact_at: lead.last_contact_at ?? '',
    })
  }

  async function saveEdit() {
    if (!selected) return
    setSaving(true)
    const res = await fetch(`/api/leads/${selected.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...editForm, estimated_value: editForm.estimated_value ? Number(editForm.estimated_value) : null }),
    })
    if (res.ok) {
      const updated = await res.json()
      setLeads(ls => ls.map(l => l.id === updated.id ? updated : l))
      setSelected(updated)
    }
    setSaving(false)
  }

  async function deleteLead() {
    if (!selected) return
    if (!confirm(`Apagar o lead "${selected.company_name}"? Esta ação não pode ser desfeita.`)) return
    setDeleting(true)
    await fetch(`/api/leads/${selected.id}`, { method: 'DELETE' })
    setLeads(ls => ls.filter(l => l.id !== selected.id))
    setDeleting(false)
    setSelected(null)
  }

  async function moveLead(id: string, newStage: string) {
    const lead = leads.find(l => l.id === id)
    // mudou de etapa: a cadência daquela etapa começa hoje, no primeiro passo
    const reset = lead && newStage !== lead.stage ? { cadence_step: 0, cadence_started_at: localToday() } : {}
    setLeads(ls => ls.map(l => l.id === id ? { ...l, stage: newStage, ...reset } : l))
    if (lead && leadFunnel(lead) === 'outbound' && hasOutboundGuide(newStage) && newStage !== lead.stage) {
      setGuide({ lead: { ...lead, stage: newStage, ...reset }, stage: newStage })
    }
    await fetch(`/api/leads/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stage: newStage, ...reset }),
    })

    if (newStage === 'fechado' && lead) {
      // Celebração imediata — sem esperar o backend
      setCelebrating(lead)
      setTimeout(() => {
        setLeads(ls => ls.filter(l => l.id !== id))
        setCelebrating(null)
        setSelected(null)
      }, 3500)

      // Operações de backend em background
      ;(async () => {
        const clientRes = await fetch('/api/clients', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: lead.company_name,
            email: lead.contact_email ?? '',
            phone: lead.contact_phone ?? '',
            status: 'ativo',
            notes: [
              lead.notes,
              lead.instagram ? `Instagram: ${lead.instagram}` : '',
              lead.responsavel ? `Responsável: ${lead.responsavel}` : '',
            ].filter(Boolean).join('\n'),
          }),
        })
        if (clientRes.ok && lead.estimated_value) {
          const client = await clientRes.json()
          const today = new Date().toISOString().split('T')[0]
          await fetch('/api/services', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              client_id: client.id,
              name: 'Marketing',
              type: 'recorrente',
              amount: lead.estimated_value,
              recurrence: 'mensal',
              started_at: today,
            }),
          })
        }
        await fetch(`/api/leads/${id}`, { method: 'DELETE' })
      })()
    }
  }

  // Concluir / voltar um passo da cadência do Outbound
  async function setStep(id: string, n: number) {
    const patch = { cadence_step: n, ...(!leads.find(l => l.id === id)?.cadence_started_at && { cadence_started_at: localToday() }) }
    setLeads(ls => ls.map(l => l.id === id ? { ...l, ...patch } : l))
    setSelected(s => s && s.id === id ? { ...s, ...patch } : s)
    const res = await fetch(`/api/leads/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(patch) })
    if (!res.ok) alert((await res.json().catch(() => ({}))).error ?? 'Erro ao salvar o passo')
  }

  // Passa o lead pra outro funil: entra no primeiro estágio de lá, a não ser que o estágio exista nos dois
  async function changeFunnel(lead: Lead, to: Funnel) {
    const stages = funnelOf(to).stages
    const stage = stages.some(s => s.key === lead.stage) ? lead.stage : stages[0].key
    const res = await fetch(`/api/leads/${lead.id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ funnel: to, stage, ...(stage !== lead.stage && { cadence_step: 0, cadence_started_at: localToday() }) }),
    })
    if (!res.ok) { alert((await res.json().catch(() => ({}))).error ?? 'Erro ao mudar o funil'); return }
    const updated = await res.json()
    setLeads(ls => ls.map(l => l.id === updated.id ? updated : l))
    setSelected(updated)
  }

  async function convertToClient(lead: Lead) {
    setConverting(true)
    await fetch('/api/clients', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: lead.company_name,
        email: lead.contact_email ?? '',
        phone: lead.contact_phone ?? '',
        status: 'ativo',
        notes: [lead.notes, lead.instagram ? `Instagram: ${lead.instagram}` : ''].filter(Boolean).join('\n'),
      }),
    })
    setConvertedId(lead.id)
    setConverting(false)
    setTimeout(() => setConvertedId(null), 4000)
  }

  async function addLead(stage: string) {
    if (!newForm.company_name.trim()) return
    setAddSaving(true)
    const res = await fetch('/api/leads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...newForm,
        stage,
        funnel,
        origem: newForm.origem || (funnel === 'outbound' ? 'Prospecção ativa' : funnel === 'indicacao' ? 'Indicação' : ''),
        estimated_value: newForm.estimated_value ? Number(newForm.estimated_value) : null,
      }),
    })
    if (!res.ok) alert((await res.json().catch(() => ({}))).error ?? 'Erro ao criar o lead')
    if (res.ok) {
      const lead = await res.json()
      setLeads(ls => [lead, ...ls])
      setNewForm({ ...EMPTY_FORM })
      setAddingStage(null)
    }
    setAddSaving(false)
  }

  function startDrag(e: React.PointerEvent, lead: Lead) {
    pendingDrag.current = { lead, x: e.clientX, y: e.clientY, pointerId: e.pointerId, el: e.currentTarget as Element }
    isDraggingRef.current = false
  }

  function moveDrag(e: React.PointerEvent) {
    const p = pendingDrag.current
    if (!p) return
    if (!isDraggingRef.current && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 8) return
    if (!isDraggingRef.current) { isDraggingRef.current = true; p.el.setPointerCapture(p.pointerId) }
    setActiveDrag(p.lead)
    setDragPos({ x: e.clientX, y: e.clientY })
    let found: string | null = null
    for (const [stage, el] of colRefs.current.entries()) {
      const r = el.getBoundingClientRect()
      if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) { found = stage; break }
    }
    overStageRef.current = found
    setOverStage(found)
  }

  function endDrag() {
    const p = pendingDrag.current
    if (isDraggingRef.current && p && overStageRef.current && overStageRef.current !== p.lead.stage) {
      moveLead(p.lead.id, overStageRef.current)
    }
    pendingDrag.current = null; isDraggingRef.current = false
    setActiveDrag(null); setOverStage(null); overStageRef.current = null
  }

  const funnelLeads = leads.filter(l => leadFunnel(l) === funnel)
  // lead com estágio que não existe nesse funil cai na primeira coluna
  const stageOf = (l: Lead) => STAGES.some(s => s.key === l.stage) ? l.stage : STAGES[0].key
  const stageLeads = (stage: string) => funnelLeads.filter(l => stageOf(l) === stage)
  const totalValue = (stage: string) => stageLeads(stage).reduce((s, l) => s + (l.estimated_value ?? 0), 0)
  const grandTotal = funnelLeads.filter(l => l.stage !== 'perdido').reduce((s, l) => s + (l.estimated_value ?? 0), 0)

  function formatDate(d: string) {
    return new Date(d + 'T12:00:00').toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })
  }

  const stage = selected ? funnelOf(leadFunnel(selected)).stages.find(s => s.key === selected.stage) : null

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between mb-5 shrink-0">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Pipeline de Leads</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            {funnelLeads.filter(l => l.stage !== 'perdido').length} leads · potencial {formatBRL(grandTotal)}
          </p>
        </div>
        <button
          onClick={() => { setAddingStage(STAGES[0].key); setNewForm({ ...EMPTY_FORM }) }}
          className="flex items-center gap-2 px-4 py-2 bg-[#efefef] hover:bg-[#d9d9d9] text-[#111111] text-sm rounded-lg transition-colors"
        >
          <Plus size={14} /> Novo lead
        </button>
      </div>

      {/* Os 3 funis */}
      <div className="flex items-center gap-3 mb-4 flex-wrap shrink-0">
        <div className="flex gap-1 bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg p-1">
          {FUNNELS.map(f => {
            const n = leads.filter(l => leadFunnel(l) === f.key && l.stage !== 'perdido' && l.stage !== 'fechado').length
            return (
              <button key={f.key} onClick={() => setFunnel(f.key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${funnel === f.key ? 'bg-[#2a2a2a] text-foreground' : 'text-muted-foreground hover:text-foreground'}`}>
                {f.label} <span className="text-[10px] text-muted-foreground ml-0.5">{n}</span>
              </button>
            )
          })}
        </div>
        <p className="text-[11px] text-muted-foreground">{current.hint}</p>
      </div>

      {loading ? (
        <div className="flex items-center justify-center flex-1">
          <div className="w-5 h-5 border-2 border-[#efefef] border-t-transparent rounded-full animate-spin" />
        </div>
      ) : (
        // Tudo cabe na tela, sem rolar pro lado: as etapas em andamento dividem a largura (linha de cima)
        // e Fechado/Perdido ficam numa faixa embaixo, com os cards lado a lado.
        <div className="pb-4 flex flex-col gap-2 md:grid md:[grid-template-columns:repeat(var(--cols),minmax(0,1fr))] md:[grid-template-rows:minmax(calc(100vh-380px),auto)_auto]"
          style={{ '--cols': openCount } as React.CSSProperties}>
          {STAGES.map(s => {
            const end = END_STAGES.includes(s.key)
            const cards = stageLeads(s.key)
            const val = totalValue(s.key)
            const isAdding = addingStage === s.key

            return (
              <div
                key={s.key}
                ref={el => { if (el) colRefs.current.set(s.key, el); else colRefs.current.delete(s.key) }}
                className={`flex flex-col rounded-xl min-h-[60px] w-full min-w-0 transition-all ${end ? 'md:min-h-[110px] md:row-start-2' : ''}`}
                style={{
                  ...(end && { gridColumn: s.key === 'fechado' ? `1 / span ${half}` : `${half + 1} / -1` }),
                  background: s.bg,
                  border: `1px solid ${overStage === s.key ? s.color + '88' : s.color + '22'}`,
                  boxShadow: overStage === s.key ? `0 0 0 2px ${s.color}33` : 'none',
                }}
              >
                {/* Cabeçalho */}
                <div className="px-3 pt-3 pb-2">
                  <div className="flex items-center justify-between mb-0.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
                      <span className="text-xs font-semibold leading-tight">{s.label}</span>
                      <span className="text-[10px] text-muted-foreground bg-[#111] px-1.5 py-0.5 rounded-full">{cards.length}</span>
                    </div>
                    <button onClick={() => { setAddingStage(s.key); setNewForm({ ...EMPTY_FORM }) }}
                      className="text-muted-foreground hover:text-foreground transition-colors">
                      <Plus size={13} />
                    </button>
                  </div>
                  {val > 0 && <p className="text-[10px] font-medium pl-4" style={{ color: s.color }}>{formatBRL(val)}</p>}
                </div>

                {/* Form rápido de adição */}
                {isAdding && (
                  <div className="mx-2 mb-2 bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg p-3 space-y-2">
                    <input autoFocus placeholder="Nome da empresa *"
                      value={newForm.company_name} onChange={e => setNewForm(f => ({ ...f, company_name: e.target.value }))}
                      onKeyDown={e => { if (e.key === 'Enter') addLead(s.key); if (e.key === 'Escape') setAddingStage(null) }}
                      className="w-full bg-[#111] border border-[#2a2a2a] rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#efefef] placeholder:text-muted-foreground" />
                    <input placeholder="Nome do contato"
                      value={newForm.contact_name} onChange={e => setNewForm(f => ({ ...f, contact_name: e.target.value }))}
                      className="w-full bg-[#111] border border-[#2a2a2a] rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#efefef] placeholder:text-muted-foreground" />
                    <input placeholder="WhatsApp"
                      value={newForm.contact_phone} onChange={e => setNewForm(f => ({ ...f, contact_phone: e.target.value }))}
                      className="w-full bg-[#111] border border-[#2a2a2a] rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#efefef] placeholder:text-muted-foreground" />
                    <MoneyInput placeholder="Valor esperado"
                      value={newForm.estimated_value} onValueChange={v => setNewForm(f => ({ ...f, estimated_value: v }))}
                      className="w-full bg-[#111] border border-[#2a2a2a] rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#efefef] placeholder:text-muted-foreground" />
                    <div className="flex gap-1.5">
                      <button onClick={() => setAddingStage(null)}
                        className="flex-1 text-[10px] border border-[#2a2a2a] py-1.5 rounded-lg hover:bg-[#222] transition-colors">Cancelar</button>
                      <button onClick={() => addLead(s.key)} disabled={addSaving || !newForm.company_name.trim()}
                        className="flex-1 text-[10px] bg-[#efefef] hover:bg-[#d9d9d9] text-[#111111] py-1.5 rounded-lg transition-colors disabled:opacity-40">
                        {addSaving ? '...' : 'Adicionar'}
                      </button>
                    </div>
                  </div>
                )}

                {/* Cards */}
                <div className={end ? 'px-2 pb-3 flex-1 grid gap-2 content-start grid-cols-[repeat(auto-fill,minmax(170px,1fr))]' : 'px-2 pb-3 space-y-2 flex-1'}>
                  {cards.map(lead => (
                    <div key={lead.id}
                      onPointerDown={e => startDrag(e, lead)}
                      onPointerMove={moveDrag}
                      onPointerUp={endDrag}
                      onPointerCancel={endDrag}
                      onClick={() => { if (!isDraggingRef.current) openEdit(lead) }}
                      style={{ touchAction: 'none', opacity: activeDrag?.id === lead.id ? 0.35 : 1 }}
                      className="bg-[#111111] border border-[#2a2a2a] hover:border-[#3a3a3a] rounded-lg p-3 cursor-grab active:cursor-grabbing transition-all group select-none">
                      <div className="flex items-start justify-between gap-1 mb-1">
                        <p className="text-xs font-semibold leading-snug line-clamp-2">{lead.company_name}</p>
                        <Pencil size={10} className="shrink-0 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity mt-0.5" />
                      </div>
                      {lead.contact_name && <p className="text-[10px] text-muted-foreground truncate mb-1">{lead.contact_name}</p>}
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        {lead.estimated_value && (
                          <p className="text-[11px] font-semibold" style={{ color: s.color }}>{formatBRL(lead.estimated_value)}</p>
                        )}
                        {lead.origem && (
                          <span className="text-[9px] bg-[#1a1a1a] border border-[#2a2a2a] px-1.5 py-0.5 rounded-full text-muted-foreground">{lead.origem}</span>
                        )}
                      </div>
                      {lead.responsavel && (
                        <p className="text-[9px] text-muted-foreground truncate mb-1">👤 {lead.responsavel}</p>
                      )}
                      {lead.notes && <p className="text-[9px] text-muted-foreground line-clamp-2 leading-relaxed">{lead.notes}</p>}
                      {funnel === 'outbound' && (() => {
                        const cs = currentStep(lead.stage, lead.cadence_step, lead.cadence_started_at)
                        if (!cs) return null
                        return (
                          <p className={`mt-1.5 text-[10px] font-medium leading-snug rounded-md px-1.5 py-1 ${cs.done ? 'bg-[#22c55e]/10 text-[#22c55e]' : cs.late ? 'bg-[#ef4444]/15 text-[#ef4444]' : 'bg-[#efefef]/5 text-[#d4d4d4]'}`}>
                            {cs.done ? '✓ Passos concluídos' : `▸ ${cs.step.title}${cs.due ? ` · ${cs.late ? 'atrasado' : dueLabel(cs.due)}` : ''}`}
                          </p>
                        )
                      })()}
                      <div className="flex items-center justify-between mt-1.5">
                        {lead.last_contact_at
                          ? <span className="text-[9px] text-muted-foreground">Contato: {formatDate(lead.last_contact_at)}</span>
                          : <span />}
                        {convertedId === lead.id && (
                          <span className="text-[9px] text-green-400 flex items-center gap-0.5"><Check size={9} /> Criado</span>
                        )}
                      </div>
                    </div>
                  ))}
                  {cards.length === 0 && !isAdding && (
                    <div className={`text-center ${end ? 'py-2 col-span-full' : 'py-6'}`}>
                      <p className="text-[10px] text-muted-foreground">Nenhum lead</p>
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Ghost card during drag */}
      {activeDrag && (
        <div
          style={{
            position: 'fixed',
            left: dragPos.x - 110,
            top: dragPos.y - 28,
            width: 220,
            zIndex: 9999,
            pointerEvents: 'none',
            transform: 'rotate(2deg)',
          }}
          className="bg-[#111111] border border-[#efefef] rounded-lg p-3 shadow-2xl opacity-90"
        >
          <p className="text-xs font-semibold truncate">{activeDrag.company_name}</p>
          {activeDrag.estimated_value && (
            <p className="text-[10px] text-[#efefef] mt-0.5">{formatBRL(activeDrag.estimated_value)}</p>
          )}
          {activeDrag.contact_name && (
            <p className="text-[10px] text-muted-foreground mt-0.5 truncate">{activeDrag.contact_name}</p>
          )}
        </div>
      )}

      {/* Painel lateral de edição */}
      {selected && (
        <div className="fixed inset-0 z-50 flex" onClick={() => setSelected(null)}>
          <div className="flex-1 hidden md:block" />
          <div className="w-full md:w-[420px] h-full bg-[#111111] border-l border-[#2a2a2a] overflow-y-auto flex flex-col"
            onClick={e => e.stopPropagation()}>

            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#2a2a2a] shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                {stage && <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: stage.color }} />}
                <span className="text-sm font-medium truncate">{selected.company_name}</span>
              </div>
              <button onClick={() => setSelected(null)} className="text-muted-foreground hover:text-foreground transition-colors shrink-0">
                <X size={16} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">

              {/* Estágios */}
              <div>
                <label className="text-xs text-muted-foreground block mb-2">Estágio</label>
                <div className="flex flex-wrap gap-1.5">
                  {funnelOf(leadFunnel(selected)).stages.map(st => (
                    <button key={st.key}
                      onClick={() => { moveLead(selected.id, st.key); setSelected(prev => prev ? { ...prev, stage: st.key } : prev) }}
                      className="text-[10px] px-2.5 py-1 rounded-full border transition-all"
                      style={selected.stage === st.key
                        ? { backgroundColor: st.color + '30', borderColor: st.color, color: st.color }
                        : { borderColor: '#2a2a2a', color: '#666' }}>
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs text-muted-foreground block mb-2">Funil</label>
                <div className="flex flex-wrap gap-1.5">
                  {FUNNELS.map(f => (
                    <button key={f.key} onClick={() => leadFunnel(selected) !== f.key && changeFunnel(selected, f.key)}
                      className={`text-[10px] px-2.5 py-1 rounded-full border transition-all ${leadFunnel(selected) === f.key ? 'border-[#efefef] text-foreground bg-[#efefef]/10' : 'border-[#2a2a2a] text-[#666] hover:text-foreground'}`}>
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {leadFunnel(selected) === 'outbound' && hasOutboundGuide(selected.stage) && (
                <div className="border border-[#efefef]/15 rounded-xl p-3 bg-[#efefef]/[0.03]">
                  <p className="text-xs font-semibold mb-2">O que fazer agora</p>
                  <OutboundGuide key={selected.stage} stage={selected.stage} contactName={selected.contact_name} phone={selected.contact_phone} myName={myName}
                    step={selected.cadence_step} startedAt={selected.cadence_started_at} onStep={n => setStep(selected.id, n)} />
                </div>
              )}

              {selected.stage === 'fechado' && (
                <div className="flex items-center gap-2 py-2.5 px-3 rounded-lg bg-[#22c55e]/10 border border-[#22c55e]/30 text-[#22c55e] text-sm">
                  <Check size={14} /> Lead fechado — cliente criado automaticamente
                </div>
              )}

              {/* Campos */}
              <div className="space-y-3">
                <div>
                  <label className="text-xs text-muted-foreground flex items-center gap-1.5 mb-1.5"><FileText size={10} /> Empresa</label>
                  <input value={editForm.company_name} onChange={e => setEditForm(f => ({ ...f, company_name: e.target.value }))}
                    className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#efefef]" />
                </div>

                <div>
                  <label className="text-xs text-muted-foreground flex items-center gap-1.5 mb-1.5"><User size={10} /> Nome do contato</label>
                  <input placeholder="Nome" value={editForm.contact_name} onChange={e => setEditForm(f => ({ ...f, contact_name: e.target.value }))}
                    className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#efefef] placeholder:text-muted-foreground" />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-xs text-muted-foreground flex items-center gap-1.5 mb-1.5"><Phone size={10} /> WhatsApp</label>
                    <input placeholder="(11) 99999-9999" value={editForm.contact_phone} onChange={e => setEditForm(f => ({ ...f, contact_phone: e.target.value }))}
                      className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#efefef] placeholder:text-muted-foreground" />
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground flex items-center gap-1.5 mb-1.5"><DollarSign size={10} /> Valor esperado</label>
                    <MoneyInput placeholder="0,00" value={editForm.estimated_value} onValueChange={v => setEditForm(f => ({ ...f, estimated_value: v }))}
                      className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#efefef] placeholder:text-muted-foreground" />
                  </div>
                </div>

                <div>
                  <label className="text-xs text-muted-foreground flex items-center gap-1.5 mb-1.5"><Mail size={10} /> Email</label>
                  <input type="email" placeholder="contato@empresa.com" value={editForm.contact_email} onChange={e => setEditForm(f => ({ ...f, contact_email: e.target.value }))}
                    className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#efefef] placeholder:text-muted-foreground" />
                </div>

                <div>
                  <label className="text-xs text-muted-foreground flex items-center gap-1.5 mb-1.5"><AtSign size={10} /> Instagram</label>
                  <input placeholder="@empresa" value={editForm.instagram} onChange={e => setEditForm(f => ({ ...f, instagram: e.target.value }))}
                    className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#efefef] placeholder:text-muted-foreground" />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-xs text-muted-foreground flex items-center gap-1.5 mb-1.5"><MapPin size={10} /> Origem</label>
                    <select value={editForm.origem} onChange={e => setEditForm(f => ({ ...f, origem: e.target.value }))}
                      className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#efefef] text-foreground">
                      <option value="">Selecionar</option>
                      {ORIGEM_OPTIONS.map(o => <option key={o} value={o}>{o}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground flex items-center gap-1.5 mb-1.5"><User size={10} /> Responsável</label>
                    <input placeholder="Ex: Gustavo" value={editForm.responsavel} onChange={e => setEditForm(f => ({ ...f, responsavel: e.target.value }))}
                      className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#efefef] placeholder:text-muted-foreground" />
                  </div>
                </div>

                <div>
                  <label className="text-xs text-muted-foreground flex items-center gap-1.5 mb-1.5"><Calendar size={10} /> Último contato</label>
                  <input type="date" value={editForm.last_contact_at} onChange={e => setEditForm(f => ({ ...f, last_contact_at: e.target.value }))}
                    className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#efefef]" />
                </div>

                <div>
                  <label className="text-xs text-muted-foreground flex items-center gap-1.5 mb-1.5"><FileText size={10} /> Observações</label>
                  <textarea rows={4} placeholder="Notas, próximos passos, contexto..." value={editForm.notes} onChange={e => setEditForm(f => ({ ...f, notes: e.target.value }))}
                    className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#efefef] placeholder:text-muted-foreground resize-none" />
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="px-5 py-4 border-t border-[#2a2a2a] flex items-center gap-2 shrink-0">
              <button onClick={deleteLead} disabled={deleting}
                className="flex items-center gap-1.5 text-xs border border-[#ef4444]/30 text-[#ef4444]/70 hover:text-[#ef4444] hover:bg-[#ef4444]/10 px-3 py-2 rounded-lg transition-colors disabled:opacity-40">
                <Trash2 size={12} /> {deleting ? 'Apagando...' : 'Apagar'}
              </button>
              <button onClick={saveEdit} disabled={saving || !editForm.company_name.trim()}
                className="flex-1 flex items-center justify-center gap-1.5 text-sm bg-[#efefef] hover:bg-[#d9d9d9] text-[#111111] py-2 rounded-lg transition-colors disabled:opacity-50">
                <Check size={13} /> {saving ? 'Salvando...' : 'Salvar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Moveu no Outbound: o que fazer agora */}
      {guide && (
        <div className="fixed inset-0 z-[60] bg-black/60 flex items-center justify-center p-4" onClick={() => setGuide(null)}>
          <div className="bg-[#111111] border border-[#2a2a2a] rounded-xl w-full max-w-lg max-h-[85vh] overflow-y-auto p-5 space-y-3" onClick={e => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] text-muted-foreground">{guide.lead.company_name} foi para</p>
                <p className="text-sm font-semibold">{funnelOf('outbound').stages.find(s => s.key === guide.stage)?.label}</p>
              </div>
              <button onClick={() => setGuide(null)} className="text-muted-foreground hover:text-foreground"><X size={16} /></button>
            </div>
            <p className="text-xs font-semibold">O que fazer agora</p>
            {(() => {
              const gl = leads.find(l => l.id === guide.lead.id) ?? guide.lead
              return <OutboundGuide stage={guide.stage} contactName={gl.contact_name} phone={gl.contact_phone} myName={myName}
                step={gl.cadence_step} startedAt={gl.cadence_started_at} onStep={n => setStep(gl.id, n)} />
            })()}
            <button onClick={() => setGuide(null)} className="w-full text-sm bg-[#efefef] hover:bg-[#d9d9d9] text-[#111111] py-2 rounded-lg transition-colors">Entendi</button>
          </div>
        </div>
      )}

      {/* Celebração ao fechar lead */}
      {celebrating && (
        <Confetti name={celebrating.company_name} value={celebrating.estimated_value} />
      )}
    </div>
  )
}
