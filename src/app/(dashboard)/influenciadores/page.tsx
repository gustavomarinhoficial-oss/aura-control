'use client'

import { useEffect, useState, useCallback, useRef } from 'react'
import { Plus, X, Check, Trash2, Phone, Mail, DollarSign, FileText, Pencil, AtSign, User, Tag, Building2, Copy, CalendarDays, Users, TrendingUp, Paperclip, History, LayoutDashboard, UserCircle2, Contact } from 'lucide-react'
import { formatBRL } from '@/lib/utils/format'
import { MoneyInput } from '@/components/ui/MoneyInput'
import { useRole } from '@/lib/hooks/useRole'
import { ROLE_NAME } from '@/lib/roles'
import {
  type InfluencerRow, CONTACT_STATUSES, todayBRT, addDays, RESPONSE_DAYS, isOverdue, handleKey, igHandle,
  formatFollowers, brDate, firstName, DEFAULT_RESPONSIBLE, statusInfo as statusOf,
} from '@/lib/influencers/contacts'
import { InfluencerOverview } from '@/components/domain/influencers/InfluencerOverview'
import { InfluencerMyView, type MemberLite } from '@/components/domain/influencers/InfluencerMyView'
import { ActivationPanel } from '@/components/domain/influencers/ActivationPanel'
import { NewActivationModal } from '@/components/domain/influencers/NewActivationModal'
import { TemplatesModal } from '@/components/domain/influencers/TemplatesModal'
import { type Activation, type Template, DEFAULT_TEMPLATES, stageOf } from '@/lib/influencers/activations'

interface Client { id: string; name: string }

const STATUSES = CONTACT_STATUSES

const EMPTY_FORM = {
  name: '', niche: '', instagram: '', phone: '', email: '', client_id: '', value: '', responsible: '', notes: '',
  requested_at: '', response_due: '', media_kit_url: '', followers: '', engagement: '', activation_id: '',
}

type View = 'geral' | 'minha' | 'contatos'
const VIEWS: { key: View; label: string; icon: typeof LayoutDashboard }[] = [
  { key: 'geral',    label: 'Visão geral', icon: LayoutDashboard },
  { key: 'minha',    label: 'Minha visão', icon: UserCircle2 },
  { key: 'contatos', label: 'Contatos',    icon: Contact },
]

export default function InfluenciadoresPage() {
  const [influencers, setInfluencers] = useState<InfluencerRow[]>([])
  const [clients, setClients] = useState<Client[]>([])
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<InfluencerRow | null>(null)
  const [editForm, setEditForm] = useState({ ...EMPTY_FORM })
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [addingStatus, setAddingStatus] = useState<string | null>(null)
  const [newForm, setNewForm] = useState({ ...EMPTY_FORM })
  const [addSaving, setAddSaving] = useState(false)
  const [activeClient, setActiveClient] = useState<string>('todas')
  const [activeDrag, setActiveDrag] = useState<InfluencerRow | null>(null)
  const [dragPos, setDragPos]       = useState({ x: 0, y: 0 })
  const [overStatus, setOverStatus] = useState<string | null>(null)
  const pendingDrag = useRef<{ row: InfluencerRow; x: number; y: number; pointerId: number; el: Element } | null>(null)
  const isDraggingRef = useRef(false)
  const overStatusRef  = useRef<string | null>(null)
  const colRefs        = useRef<Map<string, Element>>(new Map())
  const [members, setMembers] = useState<MemberLite[]>([])
  const [view, setView] = useState<View>('minha')
  const [personChoice, setPersonChoice] = useState<string | null>(null)
  const [saveErr, setSaveErr] = useState('')
  const [kitUploading, setKitUploading] = useState(false)
  const [activations, setActivations] = useState<Activation[]>([])
  const [templates, setTemplates] = useState<Template[]>(DEFAULT_TEMPLATES)
  const [openActId, setOpenActId] = useState<string | null>(null)
  const [showNewAct, setShowNewAct] = useState(false)
  const [showTemplates, setShowTemplates] = useState(false)
  const role = useRole()
  const today = todayBRT()

  const load = useCallback(async () => {
    const [inf, cli, mem, acts, tpls] = await Promise.all([
      fetch('/api/influencers').then(r => r.json()).catch(() => []),
      fetch('/api/clients').then(r => r.json()).catch(() => []),
      fetch('/api/members').then(r => r.json()).catch(() => []),
      fetch('/api/influencers/activations').then(r => r.json()).catch(() => []),
      fetch('/api/influencers/templates').then(r => r.json()).catch(() => null),
    ])
    setActivations(Array.isArray(acts) ? acts : [])
    if (Array.isArray(tpls)) setTemplates(tpls)
    setInfluencers(Array.isArray(inf) ? inf : [])
    setClients(Array.isArray(cli) ? cli.map((c: { id: string; name: string }) => ({ id: c.id, name: c.name })) : [])
    setMembers(Array.isArray(mem) ? mem : [])
    // ?tela=geral|minha|contatos (ex: vindo do aviso de "sem resposta")
    const t = new URLSearchParams(window.location.search).get('tela')
    if (t === 'geral' || t === 'minha' || t === 'contatos') setView(t)
    // ?ativacao=id (vindo do aviso ou da tarefa): abre a ativação
    const act = new URLSearchParams(window.location.search).get('ativacao')
    if (act) { setOpenActId(act); setView('geral') }
    setLoading(false)
  }, [])

  useEffect(() => { load() }, [load])

  // quem está logado aparece primeiro e a Minha visão abre nele; "Todos" por último
  const me = ROLE_NAME[role] ? members.find(m => firstName(m.name) === firstName(ROLE_NAME[role])) : undefined
  const people = [...(me ? [me] : []), ...members.filter(m => m.id !== me?.id)]
  const person = personChoice ?? me?.name ?? 'todos'

  function openEdit(row: InfluencerRow) {
    setSelected(row)
    setEditForm({
      name: row.name,
      niche: row.niche ?? '',
      instagram: row.instagram ?? '',
      phone: row.phone ?? '',
      email: row.email ?? '',
      client_id: row.client_id ?? '',
      value: row.value ? String(row.value) : '',
      responsible: row.responsible ?? '',
      notes: row.notes ?? '',
      requested_at: row.requested_at ?? '',
      response_due: row.response_due ?? '',
      media_kit_url: row.media_kit_url ?? '',
      followers: row.followers ? String(row.followers) : '',
      engagement: row.engagement ? String(row.engagement) : '',
      activation_id: row.activation_id ?? '',
    })
    setSaveErr('')
  }

  // mídia kit em arquivo: mesmo envio direto pro armazenamento usado no Conteúdo
  async function uploadKit(file: File) {
    setKitUploading(true); setSaveErr('')
    try {
      const contentType = file.type || 'application/octet-stream'
      const pre = await fetch('/api/upload', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ filename: file.name, contentType }) })
      const j = await pre.json()
      if (!pre.ok) { setSaveErr(j.error ?? 'Erro ao enviar o arquivo'); return }
      const put = await fetch(j.uploadUrl, { method: 'PUT', headers: { 'Content-Type': contentType }, body: file })
      if (put.ok) setEditForm(f => ({ ...f, media_kit_url: j.publicUrl }))
      else setSaveErr(`Erro ao enviar "${file.name}" (${put.status})`)
    } catch { setSaveErr('Falha na conexão ao enviar o arquivo') } finally { setKitUploading(false) }
  }

  async function saveEdit() {
    if (!selected) return
    setSaving(true)
    setSaveErr('')
    const { requested_at, response_due, media_kit_url, followers, engagement, activation_id, ...base } = editForm
    const extra: Record<string, unknown> = {}
    // campos novos só vão quando mudaram (o resto do quadro segue funcionando mesmo antes do SQL 076)
    if (requested_at !== (selected.requested_at ?? '')) extra.requested_at = requested_at
    if (response_due !== (selected.response_due ?? '')) extra.response_due = response_due
    if (media_kit_url !== (selected.media_kit_url ?? '')) extra.media_kit_url = media_kit_url
    if (followers !== (selected.followers ? String(selected.followers) : '')) extra.followers = followers
    if (engagement !== (selected.engagement ? String(selected.engagement) : '')) extra.engagement = engagement
    if (activation_id !== (selected.activation_id ?? '')) extra.activation_id = activation_id
    const res = await fetch(`/api/influencers/${selected.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...base, ...extra, value: editForm.value ? Number(editForm.value) : null }),
    })
    if (res.ok) {
      const updated = await res.json()
      setInfluencers(rs => rs.map(r => r.id === updated.id ? updated : r))
      openEdit(updated)
    } else {
      const j = await res.json().catch(() => ({}))
      setSaveErr(j.error ?? 'Não foi possível salvar.')
    }
    setSaving(false)
  }

  async function duplicateInfluencer(row: InfluencerRow, e?: React.MouseEvent) {
    e?.stopPropagation()
    const res = await fetch('/api/influencers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: row.name,
        niche: row.niche,
        instagram: row.instagram,
        phone: row.phone,
        email: row.email,
        value: row.value,
        responsible: row.responsible,
        notes: row.notes,
        followers: row.followers,
        engagement: row.engagement,
        media_kit_url: row.media_kit_url,
        client_id: null,
        status: 'a_contatar',
      }),
    })
    if (res.ok) {
      const created = await res.json()
      setInfluencers(rs => [created, ...rs])
      openEdit(created)
    }
  }

  async function deleteInfluencer() {
    if (!selected) return
    if (!confirm(`Apagar "${selected.name}"? Esta ação não pode ser desfeita.`)) return
    setDeleting(true)
    await fetch(`/api/influencers/${selected.id}`, { method: 'DELETE' })
    setInfluencers(rs => rs.filter(r => r.id !== selected.id))
    setDeleting(false)
    setSelected(null)
  }

  async function moveInfluencer(id: string, newStatus: string) {
    setInfluencers(rs => rs.map(r => r.id === id ? { ...r, status: newStatus } : r))
    const res = await fetch(`/api/influencers/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: newStatus }),
    })
    if (res.ok) {
      const updated = await res.json()
      setInfluencers(rs => rs.map(r => r.id === updated.id ? updated : r))
      setSelected(prev => prev?.id === updated.id ? updated : prev)
    }
  }

  async function addInfluencer(status: string) {
    if (!newForm.name.trim()) return
    setAddSaving(true)
    const res = await fetch('/api/influencers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...newForm, status, value: newForm.value ? Number(newForm.value) : null, client_id: newForm.client_id || null, responsible: newForm.responsible || DEFAULT_RESPONSIBLE }),
    })
    if (res.ok) {
      const row = await res.json()
      setInfluencers(rs => [row, ...rs])
      setNewForm({ ...EMPTY_FORM })
      setAddingStatus(null)
    } else {
      const j = await res.json().catch(() => ({}))
      alert(j.error ?? 'Não foi possível adicionar.')
    }
    setAddSaving(false)
  }

  function startDrag(e: React.PointerEvent, row: InfluencerRow) {
    pendingDrag.current = { row, x: e.clientX, y: e.clientY, pointerId: e.pointerId, el: e.currentTarget as Element }
    isDraggingRef.current = false
  }

  function moveDrag(e: React.PointerEvent) {
    const p = pendingDrag.current
    if (!p) return
    if (!isDraggingRef.current && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 8) return
    if (!isDraggingRef.current) { isDraggingRef.current = true; p.el.setPointerCapture(p.pointerId) }
    setActiveDrag(p.row)
    setDragPos({ x: e.clientX, y: e.clientY })
    let found: string | null = null
    for (const [status, el] of colRefs.current.entries()) {
      const r = el.getBoundingClientRect()
      if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) { found = status; break }
    }
    overStatusRef.current = found
    setOverStatus(found)
  }

  function endDrag() {
    const p = pendingDrag.current
    if (isDraggingRef.current && p && overStatusRef.current && overStatusRef.current !== p.row.status) {
      moveInfluencer(p.row.id, overStatusRef.current)
    }
    pendingDrag.current = null; isDraggingRef.current = false
    setActiveDrag(null); setOverStatus(null); overStatusRef.current = null
  }

  const filteredInfluencers = influencers.filter(r => activeClient === 'todas' || r.client_id === activeClient)
  const rowsFor = (status: string) => filteredInfluencers.filter(r => r.status === status)
  const totalValue = (status: string) => rowsFor(status).reduce((s, r) => s + (r.value ?? 0), 0)
  const fechadoTotal = filteredInfluencers.filter(r => r.status === 'fechado').reduce((s, r) => s + (r.value ?? 0), 0)

  const statusInfo = selected ? statusOf(selected.status) : null
  // histórico: o mesmo influenciador em outras empresas/ativações (junta pelo @)
  const history = selected ? influencers.filter(r => r.id !== selected.id && handleKey(r) === handleKey(selected)) : []
  const openAct = openActId ? activations.find(a => a.id === openActId) ?? null : null
  const filteredActivations = activations.filter(a => activeClient === 'todas' || a.client_id === activeClient)
  const upsertContact = (row: InfluencerRow) => setInfluencers(rs => rs.some(r => r.id === row.id) ? rs.map(r => r.id === row.id ? row : r) : [row, ...rs])
  const upsertActivation = (a: Activation) => setActivations(as => as.some(x => x.id === a.id) ? as.map(x => x.id === a.id ? a : x) : [a, ...as])

  function renderColumn(s: typeof STATUSES[number]) {
    const cards = rowsFor(s.key)
    const val = totalValue(s.key)
    const isAdding = addingStatus === s.key

    return (
      <div
        key={s.key}
        ref={el => { if (el) colRefs.current.set(s.key, el); else colRefs.current.delete(s.key) }}
        className="flex flex-col rounded-xl min-h-[60px] w-full transition-all"
        style={{
          background: s.bg,
          border: `1px solid ${overStatus === s.key ? s.color + '88' : s.color + '22'}`,
          boxShadow: overStatus === s.key ? `0 0 0 2px ${s.color}33` : 'none',
        }}
      >
        {/* Cabeçalho */}
        <div className="px-3 pt-3 pb-2">
          <div className="flex items-center justify-between mb-0.5">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
              <span className="text-xs font-semibold">{s.label}</span>
              <span className="text-[10px] text-muted-foreground bg-[#111] px-1.5 py-0.5 rounded-full">{cards.length}</span>
            </div>
            <button onClick={() => { setAddingStatus(s.key); setNewForm({ ...EMPTY_FORM, client_id: activeClient !== 'todas' ? activeClient : '' }) }}
              className="text-muted-foreground hover:text-foreground transition-colors">
              <Plus size={13} />
            </button>
          </div>
          {val > 0 && <p className="text-[10px] font-medium pl-4" style={{ color: s.color }}>{formatBRL(val)}</p>}
        </div>

        {/* Form rápido de adição */}
        {isAdding && (
          <div className="mx-2 mb-2 bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg p-3 space-y-2">
            <input autoFocus placeholder="Nome do influenciador *"
              value={newForm.name} onChange={e => setNewForm(f => ({ ...f, name: e.target.value }))}
              onKeyDown={e => { if (e.key === 'Enter') addInfluencer(s.key); if (e.key === 'Escape') setAddingStatus(null) }}
              className="w-full bg-[#111] border border-[#2a2a2a] rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#efefef] placeholder:text-muted-foreground" />
            <input placeholder="@ do Instagram"
              value={newForm.instagram} onChange={e => setNewForm(f => ({ ...f, instagram: e.target.value }))}
              className="w-full bg-[#111] border border-[#2a2a2a] rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#efefef] placeholder:text-muted-foreground" />
            <input placeholder="Nicho (ex: restaurantes)"
              value={newForm.niche} onChange={e => setNewForm(f => ({ ...f, niche: e.target.value }))}
              className="w-full bg-[#111] border border-[#2a2a2a] rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#efefef] placeholder:text-muted-foreground" />
            <select value={newForm.client_id} onChange={e => setNewForm(f => ({ ...f, client_id: e.target.value }))}
              className="w-full bg-[#111] border border-[#2a2a2a] rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#efefef] text-foreground">
              <option value="">Sem cliente vinculado</option>
              {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <MoneyInput placeholder="Valor negociado"
              value={newForm.value} onValueChange={v => setNewForm(f => ({ ...f, value: v }))}
              className="w-full bg-[#111] border border-[#2a2a2a] rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#efefef] placeholder:text-muted-foreground" />
            <div className="flex gap-1.5">
              <button onClick={() => setAddingStatus(null)}
                className="flex-1 text-[10px] border border-[#2a2a2a] py-1.5 rounded-lg hover:bg-[#222] transition-colors">Cancelar</button>
              <button onClick={() => addInfluencer(s.key)} disabled={addSaving || !newForm.name.trim()}
                className="flex-1 text-[10px] bg-[#efefef] hover:bg-[#d9d9d9] text-[#111111] py-1.5 rounded-lg transition-colors disabled:opacity-40">
                {addSaving ? '...' : 'Adicionar'}
              </button>
            </div>
          </div>
        )}

        {/* Cards */}
        <div className="px-2 pb-3 space-y-2 flex-1">
          {cards.map(row => (
            <div key={row.id}
              onPointerDown={e => startDrag(e, row)}
              onPointerMove={moveDrag}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              onClick={() => { if (!isDraggingRef.current) openEdit(row) }}
              style={{ touchAction: 'none', opacity: activeDrag?.id === row.id ? 0.35 : 1 }}
              className="bg-[#111111] border border-[#2a2a2a] hover:border-[#3a3a3a] rounded-lg p-3 cursor-grab active:cursor-grabbing transition-all group select-none">
              <div className="flex items-start justify-between gap-1 mb-1">
                <p className="text-xs font-semibold leading-snug line-clamp-2">{row.name}</p>
                <div className="flex items-center gap-1.5 shrink-0 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
                  <button
                    onClick={e => duplicateInfluencer(row, e)}
                    title="Duplicar (ex: pra outra empresa)"
                    className="text-muted-foreground hover:text-[#efefef] transition-colors"
                  >
                    <Copy size={10} />
                  </button>
                  <Pencil size={10} className="text-muted-foreground mt-0.5" />
                </div>
              </div>
              {(igHandle(row) || row.followers) && (
                <p className="text-[10px] text-muted-foreground truncate mb-0.5">{[igHandle(row), formatFollowers(row.followers) && `${formatFollowers(row.followers)} seg.`].filter(Boolean).join(' · ')}</p>
              )}
              {row.clients?.name && <p className="text-[10px] text-muted-foreground truncate mb-1">Pra {row.clients.name}</p>}
              {row.status === 'a_contatar' && row.response_due && (
                <p className={`text-[9px] mb-1 ${isOverdue(row, today) ? 'text-[#ef4444]' : row.response_due <= addDays(today, 1) ? 'text-[#f59e0b]' : 'text-muted-foreground'}`}>
                  {isOverdue(row, today) ? '⏰ prazo de resposta vencido' : `⏳ responde até ${brDate(row.response_due)}`}
                </p>
              )}
              <div className="flex items-center gap-2 flex-wrap mb-1">
                {row.value && (
                  <p className="text-[11px] font-semibold" style={{ color: s.color }}>{formatBRL(row.value)}</p>
                )}
                {row.niche && (
                  <span className="text-[9px] bg-[#1a1a1a] border border-[#2a2a2a] px-1.5 py-0.5 rounded-full text-muted-foreground">{row.niche}</span>
                )}
              </div>
              {row.responsible && (
                <p className="text-[9px] text-muted-foreground truncate mb-1">👤 {row.responsible}</p>
              )}
              {row.notes && <p className="text-[9px] text-muted-foreground line-clamp-2 leading-relaxed">{row.notes}</p>}
            </div>
          ))}
          {cards.length === 0 && !isAdding && (
            <div className="text-center py-6">
              <p className="text-[10px] text-muted-foreground">Nenhum influenciador</p>
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-4 shrink-0">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Influenciadores</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            {filteredInfluencers.length} no radar · fechado {formatBRL(fechadoTotal)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={activeClient}
            onChange={e => setActiveClient(e.target.value)}
            className="bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-3 py-2 text-sm text-foreground focus:outline-none focus:border-[#efefef] transition-colors"
          >
            <option value="todas">Todas as empresas</option>
            {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <button
            onClick={() => { setView('contatos'); setAddingStatus('a_contatar'); setNewForm({ ...EMPTY_FORM, client_id: activeClient !== 'todas' ? activeClient : '' }) }}
            className="flex items-center gap-2 px-4 py-2 bg-[#efefef] hover:bg-[#d9d9d9] text-[#111111] text-sm rounded-lg transition-colors"
          >
            <Plus size={14} /> <span className="hidden sm:inline">Novo influenciador</span><span className="sm:hidden">Novo</span>
          </button>
        </div>
      </div>

      {/* Telas: visão geral, minha visão e contatos */}
      <div className="flex gap-1 bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg p-1 w-fit max-w-full overflow-x-auto mb-4 shrink-0" style={{ scrollbarWidth: 'none' }}>
        {VIEWS.map(v => (
          <button key={v.key} onClick={() => setView(v.key)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm whitespace-nowrap transition-colors ${view === v.key ? 'bg-[#efefef] text-[#111111] font-medium' : 'text-muted-foreground hover:text-foreground'}`}>
            <v.icon size={13} /> {v.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center justify-center flex-1">
          <div className="w-5 h-5 border-2 border-[#efefef] border-t-transparent rounded-full animate-spin" />
        </div>
      ) : view === 'geral' ? (
        <InfluencerOverview rows={filteredInfluencers} activations={filteredActivations} today={today} onOpen={openEdit}
          onOpenActivation={a => setOpenActId(a.id)} onNewActivation={() => setShowNewAct(true)} onTemplates={() => setShowTemplates(true)} />
      ) : view === 'minha' ? (
        <InfluencerMyView rows={filteredInfluencers} activations={filteredActivations} people={people} person={person} me={me} onPerson={setPersonChoice} today={today} onOpen={openEdit} onOpenActivation={a => setOpenActId(a.id)} />
      ) : (
        <div className="pb-4 space-y-3 md:space-y-4">
          <div className="flex flex-col gap-3 md:grid md:grid-cols-5 md:gap-4">
            {STATUSES.slice(0, 5).map(renderColumn)}
          </div>
          <div className="flex flex-col gap-3 md:grid md:grid-cols-4 md:gap-4">
            {STATUSES.slice(5).map(renderColumn)}
          </div>
        </div>
      )}

      {/* Ghost card durante o arrasto */}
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
          <p className="text-xs font-semibold truncate">{activeDrag.name}</p>
          {activeDrag.value && (
            <p className="text-[10px] text-[#efefef] mt-0.5">{formatBRL(activeDrag.value)}</p>
          )}
        </div>
      )}

      {/* Ativação aberta */}
      {openAct && (
        <ActivationPanel activation={openAct} contacts={influencers} clients={clients} members={members} templates={templates} today={today} canFinance={['gustavo', 'gabriel', 'thomas', 'admin'].includes(role)}
          onChanged={upsertActivation} onContactsChanged={upsertContact} onOpenContact={openEdit}
          onDeleted={id => { setActivations(as => as.filter(a => a.id !== id)); setInfluencers(rs => rs.map(r => r.activation_id === id ? { ...r, activation_id: null } : r)); setOpenActId(null) }}
          onClose={() => setOpenActId(null)} />
      )}
      {showNewAct && (
        <NewActivationModal clients={clients} defaultClientId={activeClient !== 'todas' ? activeClient : undefined} onClose={() => setShowNewAct(false)}
          onCreated={a => { upsertActivation(a); setShowNewAct(false); setOpenActId(a.id) }} />
      )}
      {showTemplates && (
        <TemplatesModal templates={templates} onClose={() => setShowTemplates(false)} onSaved={t => setTemplates(ts => ts.map(x => x.key === t.key ? t : x))} />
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
                {statusInfo && <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: statusInfo.color }} />}
                <span className="text-sm font-medium truncate">{selected.name}</span>
              </div>
              <button onClick={() => setSelected(null)} className="text-muted-foreground hover:text-foreground transition-colors shrink-0">
                <X size={16} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">

              {/* Status */}
              <div>
                <label className="text-xs text-muted-foreground block mb-2">Status</label>
                <div className="flex flex-wrap gap-1.5">
                  {STATUSES.map(st => (
                    <button key={st.key}
                      onClick={() => { moveInfluencer(selected.id, st.key); setSelected(prev => prev ? { ...prev, status: st.key } : prev) }}
                      className="text-[10px] px-2.5 py-1 rounded-full border transition-all"
                      style={selected.status === st.key
                        ? { backgroundColor: st.color + '30', borderColor: st.color, color: st.color }
                        : { borderColor: '#2a2a2a', color: '#666' }}>
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              {selected.status === 'fechado' && (
                <div className="flex items-center gap-2 py-2.5 px-3 rounded-lg bg-[#22c55e]/10 border border-[#22c55e]/30 text-[#22c55e] text-sm">
                  <Check size={14} /> Parceria fechada
                </div>
              )}

              {/* Campos */}
              <div className="space-y-3">
                <div>
                  <label className="text-xs text-muted-foreground flex items-center gap-1.5 mb-1.5"><User size={10} /> Nome</label>
                  <input value={editForm.name} onChange={e => setEditForm(f => ({ ...f, name: e.target.value }))}
                    className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#efefef]" />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-xs text-muted-foreground flex items-center gap-1.5 mb-1.5"><Tag size={10} /> Nicho</label>
                    <input placeholder="Restaurantes" value={editForm.niche} onChange={e => setEditForm(f => ({ ...f, niche: e.target.value }))}
                      className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#efefef] placeholder:text-muted-foreground" />
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground flex items-center gap-1.5 mb-1.5"><AtSign size={10} /> Instagram</label>
                    <input placeholder="@influenciador" value={editForm.instagram} onChange={e => setEditForm(f => ({ ...f, instagram: e.target.value }))}
                      className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#efefef] placeholder:text-muted-foreground" />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-xs text-muted-foreground flex items-center gap-1.5 mb-1.5"><Phone size={10} /> WhatsApp</label>
                    <input placeholder="(11) 99999-9999" value={editForm.phone} onChange={e => setEditForm(f => ({ ...f, phone: e.target.value }))}
                      className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#efefef] placeholder:text-muted-foreground" />
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground flex items-center gap-1.5 mb-1.5"><DollarSign size={10} /> Valor negociado</label>
                    <MoneyInput placeholder="0,00" value={editForm.value} onValueChange={v => setEditForm(f => ({ ...f, value: v }))}
                      className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#efefef] placeholder:text-muted-foreground" />
                  </div>
                </div>

                <div>
                  <label className="text-xs text-muted-foreground flex items-center gap-1.5 mb-1.5"><Mail size={10} /> Email</label>
                  <input type="email" placeholder="contato@influenciador.com" value={editForm.email} onChange={e => setEditForm(f => ({ ...f, email: e.target.value }))}
                    className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#efefef] placeholder:text-muted-foreground" />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-xs text-muted-foreground flex items-center gap-1.5 mb-1.5"><Building2 size={10} /> Cliente</label>
                    <select value={editForm.client_id} onChange={e => setEditForm(f => ({ ...f, client_id: e.target.value }))}
                      className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#efefef] text-foreground">
                      <option value="">Sem cliente vinculado</option>
                      {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground flex items-center gap-1.5 mb-1.5"><User size={10} /> Responsável</label>
                    <select value={editForm.responsible} onChange={e => setEditForm(f => ({ ...f, responsible: e.target.value }))}
                      className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#efefef] text-foreground">
                      <option value="">{DEFAULT_RESPONSIBLE} (padrão)</option>
                      {members.map(m => <option key={m.id} value={m.name}>{m.name}</option>)}
                      {editForm.responsible && !members.some(m => m.name === editForm.responsible) && <option value={editForm.responsible}>{editForm.responsible}</option>}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="text-xs text-muted-foreground flex items-center gap-1.5 mb-1.5"><Tag size={10} /> Ativação</label>
                  <select value={editForm.activation_id} onChange={e => {
                    const v = e.target.value
                    const act = activations.find(a => a.id === v)
                    setEditForm(f => ({ ...f, activation_id: v, client_id: act?.client_id ?? f.client_id }))
                  }}
                    className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#efefef] text-foreground">
                    <option value="">Sem ativação (contato solto)</option>
                    {activations.filter(a => a.status === 'andamento' || a.id === editForm.activation_id).filter(a => !editForm.client_id || a.client_id === editForm.client_id || a.id === editForm.activation_id).map(a => (
                      <option key={a.id} value={a.id}>{a.clients?.name ?? 'Sem cliente'} · etapa {a.stage} ({stageOf(a.stage).short}){a.objective ? ` · ${a.objective.slice(0, 30)}` : ''}</option>
                    ))}
                  </select>
                  {selected.activation_id && (
                    <button onClick={() => { setOpenActId(selected.activation_id!); setSelected(null) }} className="text-[11px] text-[#60a5fa] hover:underline mt-1">Abrir a ativação</button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-xs text-muted-foreground flex items-center gap-1.5 mb-1.5"><Users size={10} /> Seguidores</label>
                    <input type="number" inputMode="numeric" min={0} placeholder="25000" value={editForm.followers} onChange={e => setEditForm(f => ({ ...f, followers: e.target.value }))}
                      className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#efefef] placeholder:text-muted-foreground" />
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground flex items-center gap-1.5 mb-1.5"><TrendingUp size={10} /> Engajamento (%)</label>
                    <input type="number" inputMode="decimal" step="0.1" min={0} placeholder="3,5" value={editForm.engagement} onChange={e => setEditForm(f => ({ ...f, engagement: e.target.value }))}
                      className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#efefef] placeholder:text-muted-foreground" />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-xs text-muted-foreground flex items-center gap-1.5 mb-1.5"><CalendarDays size={10} /> Data do pedido</label>
                    <input type="date" value={editForm.requested_at}
                      onChange={e => { const v = e.target.value; setEditForm(f => ({ ...f, requested_at: v, response_due: v ? addDays(v, RESPONSE_DAYS) : f.response_due })) }}
                      className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#efefef] text-foreground" />
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground flex items-center gap-1.5 mb-1.5"><CalendarDays size={10} /> Prazo de resposta</label>
                    <input type="date" value={editForm.response_due} onChange={e => setEditForm(f => ({ ...f, response_due: e.target.value }))}
                      className={`w-full bg-[#1a1a1a] border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#efefef] text-foreground ${selected.status === 'a_contatar' && editForm.response_due && editForm.response_due < today ? 'border-[#ef4444]/50' : 'border-[#2a2a2a]'}`} />
                  </div>
                </div>
                <p className="text-[10px] text-muted-foreground -mt-1">Prazo padrão: 72h depois do pedido. Passou sem resposta, vira &quot;Sem resposta&quot; sozinho e a Mariana é avisada.</p>

                <div>
                  <label className="text-xs text-muted-foreground flex items-center gap-1.5 mb-1.5"><Paperclip size={10} /> Mídia kit</label>
                  <div className="flex gap-2">
                    <input placeholder="Link do mídia kit" value={editForm.media_kit_url} onChange={e => setEditForm(f => ({ ...f, media_kit_url: e.target.value }))}
                      className="flex-1 min-w-0 bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#efefef] placeholder:text-muted-foreground" />
                    <label className={`shrink-0 flex items-center gap-1 text-xs border border-[#2a2a2a] rounded-lg px-2.5 cursor-pointer hover:bg-[#1a1a1a] ${kitUploading ? 'opacity-50 pointer-events-none' : ''}`}>
                      {kitUploading ? 'Enviando...' : 'Arquivo'}
                      <input type="file" className="hidden" accept=".pdf,image/*" onChange={e => { const f = e.target.files?.[0]; if (f) uploadKit(f); e.target.value = '' }} />
                    </label>
                  </div>
                  {editForm.media_kit_url && (
                    <a href={editForm.media_kit_url} target="_blank" rel="noreferrer" className="text-[11px] text-[#60a5fa] hover:underline mt-1 inline-block">Abrir mídia kit</a>
                  )}
                </div>

                <div>
                  <label className="text-xs text-muted-foreground flex items-center gap-1.5 mb-1.5"><FileText size={10} /> Observações</label>
                  <textarea rows={4} placeholder="Notas, próximos passos, contexto..." value={editForm.notes} onChange={e => setEditForm(f => ({ ...f, notes: e.target.value }))}
                    className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#efefef] placeholder:text-muted-foreground resize-none" />
                </div>
              </div>

              {/* Histórico: o mesmo influenciador com outras empresas */}
              <div>
                <label className="text-xs text-muted-foreground flex items-center gap-1.5 mb-2"><History size={10} /> Histórico com a OWL</label>
                {history.length === 0 ? (
                  <p className="text-[11px] text-muted-foreground">Primeira vez com a OWL{igHandle(selected) ? '' : ' (preencha o @ para juntar o histórico)'}.</p>
                ) : (
                  <div className="space-y-1.5">
                    {history.map(h => {
                      const st = statusOf(h.status)
                      return (
                        <button key={h.id} onClick={() => openEdit(h)} className="w-full text-left flex items-center justify-between gap-2 bg-[#1a1a1a] border border-[#2a2a2a] hover:border-[#3a3a3a] rounded-lg px-3 py-2">
                          <div className="min-w-0">
                            <p className="text-xs truncate">{h.clients?.name ?? 'Sem cliente'}</p>
                            <p className="text-[10px] truncate" style={{ color: st?.color }}>{st?.label} · {brDate((h.requested_at ?? h.created_at).slice(0, 10))}/{(h.requested_at ?? h.created_at).slice(2, 4)}</p>
                          </div>
                          {h.value ? <span className="text-xs font-semibold shrink-0">{formatBRL(h.value)}</span> : null}
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>

              {saveErr && <p className="text-xs text-[#ef4444] bg-[#ef4444]/10 border border-[#ef4444]/30 rounded-lg px-3 py-2">{saveErr}</p>}
            </div>

            {/* Footer */}
            <div className="px-5 py-4 border-t border-[#2a2a2a] flex items-center gap-2 shrink-0">
              <button onClick={deleteInfluencer} disabled={deleting}
                className="flex items-center gap-1.5 text-xs border border-[#ef4444]/30 text-[#ef4444]/70 hover:text-[#ef4444] hover:bg-[#ef4444]/10 px-3 py-2 rounded-lg transition-colors disabled:opacity-40">
                <Trash2 size={12} /> {deleting ? 'Apagando...' : 'Apagar'}
              </button>
              <button onClick={() => duplicateInfluencer(selected)}
                title="Duplicar (ex: pra outra empresa)"
                className="flex items-center gap-1.5 text-xs border border-[#2a2a2a] text-muted-foreground hover:text-foreground hover:bg-[#1a1a1a] px-3 py-2 rounded-lg transition-colors">
                <Copy size={12} /> Duplicar
              </button>
              <button onClick={saveEdit} disabled={saving || !editForm.name.trim()}
                className="flex-1 flex items-center justify-center gap-1.5 text-sm bg-[#efefef] hover:bg-[#d9d9d9] text-[#111111] py-2 rounded-lg transition-colors disabled:opacity-50">
                <Check size={13} /> {saving ? 'Salvando...' : 'Salvar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
