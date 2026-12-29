'use client'

import { useEffect, useState, useCallback } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import {
  Plus, Clock, CheckCircle2, XCircle, MapPin, Trash2, Edit2,
  AlertCircle, ChevronDown, ChevronRight, CalendarClock, Video, Users, Link2,
} from 'lucide-react'
import { GoogleSyncBadge } from '@/components/domain/reunioes/GoogleSyncBadge'
import { MeetingsCalendar } from '@/components/domain/reunioes/MeetingsCalendar'
import { VoiceDictation, type VoiceDraft } from '@/components/domain/reunioes/VoiceDictation'
import { formatDate } from '@/lib/utils/format'
import { leadOptionValue, decodeEntitySelect } from '@/lib/utils/entitySelect'
import { useRole } from '@/lib/hooks/useRole'
import { JULIA_TASK_MEMBERS, ROLE_NAME } from '@/lib/roles'
import { Select, SelectContent, SelectItem, SelectTrigger } from '@/components/ui/select'
import type { Meeting, MeetingStatus, MeetingType, Member } from '@/lib/supabase/types'
import { alpha } from '@/lib/utils'
import { btnPrimary, btnSecondary } from '@/components/ui/kit'
import { HubSelect } from '@/components/ui/HubSelect'

const statusConfig: Record<MeetingStatus, { label: string; icon: React.ElementType; color: string }> = {
  agendada:  { label: 'Agendada',  icon: Clock,        color: 'text-warning' },
  realizada: { label: 'Realizada', icon: CheckCircle2, color: 'text-success' },
  cancelada: { label: 'Cancelada', icon: XCircle,       color: 'text-muted-foreground' },
}

const typeConfig: Record<MeetingType, { label: string; icon: React.ElementType; color: string }> = {
  reuniao:  { label: 'Reunião',  icon: Users, color: 'var(--ink)' },
  captacao: { label: 'Captação', icon: Video, color: '#8b5cf6' },
}

interface Client { id: string; name: string }
interface Lead { id: string; company_name: string }

// Data local (não UTC) — evita virar o dia errado perto da meia-noite UTC
function localDateStr(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function MemberAvatar({ member, size = 20 }: { member: { initials: string; color: string; name: string; avatar_url?: string | null }; size?: number }) {
  if (member.avatar_url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={member.avatar_url} alt={member.name} title={member.name} style={{ width: size, height: size }} className="rounded-full object-cover border border-line shrink-0 cursor-default" />
  }
  return (
    <div
      title={member.name}
      style={{ width: size, height: size, backgroundColor: alpha(member.color, '33'), borderColor: alpha(member.color, '66'), fontSize: size * 0.38 }}
      className="rounded-full border flex items-center justify-center font-semibold shrink-0 cursor-default"
    >
      <span style={{ color: member.color }}>{member.initials}</span>
    </div>
  )
}

function AttendeeAvatars({ attendees, size = 18 }: { attendees: Meeting['attendees']; size?: number }) {
  if (!attendees || attendees.length === 0) return null
  return (
    <div className="flex items-center -space-x-2">
      {attendees.map(a => <MemberAvatar key={a.id} member={a} size={size} />)}
    </div>
  )
}

function AttendeeMultiSelect({ members, value, onChange }: { members: Member[]; value: string[]; onChange: (ids: string[]) => void }) {
  function toggle(id: string) {
    onChange(value.includes(id) ? value.filter(v => v !== id) : [...value, id])
  }
  if (members.length === 0) return <p className="text-caption text-muted-foreground">Nenhum membro cadastrado</p>
  return (
    <div className="flex flex-wrap gap-2">
      {members.map(m => {
        const active = value.includes(m.id)
        return (
          <button
            key={m.id}
            type="button"
            onClick={() => toggle(m.id)}
            className={`flex items-center gap-2 pl-2 pr-3 py-1 rounded-full border text-caption font-medium transition-colors ${
              active
                ? 'border-ink bg-ink/15 text-ink'
                : 'border-line text-muted-foreground hover:border-line-strong hover:text-foreground'
            }`}
          >
            <MemberAvatar member={m} size={16} />
            {m.name}
          </button>
        )
      })}
    </div>
  )
}

// Aceita link sem https:// e já deixa pronto pra clicar.
function normalizeLink(raw: string): string | null {
  const v = raw.trim()
  if (!v) return null
  return /^https?:\/\//i.test(v) ? v : `https://${v}`
}

interface MeetingFormData {
  title: string
  type: MeetingType
  client_id: string | null
  lead_id: string | null
  meeting_date: string
  start_time: string | null
  end_time: string | null
  location: string | null
  meeting_link: string | null
  notes: string | null
  attendee_ids: string[]
}

function MeetingForm({ initial, clients, leads, members, onSubmit, submitLabel, saving, error }: {
  initial?: Partial<Meeting>
  clients: Client[]
  leads: Lead[]
  members: Member[]
  onSubmit: (data: MeetingFormData) => void
  submitLabel: string
  saving: boolean
  error: string
}) {
  const [title, setTitle] = useState(initial?.title ?? '')
  const [type, setType] = useState<MeetingType>(initial?.type ?? 'reuniao')
  const [entityValue, setEntityValue] = useState(initial?.lead_id ? leadOptionValue(initial.lead_id) : (initial?.client_id ?? ''))
  const [date, setDate] = useState(initial?.meeting_date ?? localDateStr(new Date()))
  const [time, setTime] = useState(initial?.start_time?.slice(0, 5) ?? '')
  const [endTime, setEndTime] = useState(initial?.end_time?.slice(0, 5) ?? '')
  const [location, setLocation] = useState(initial?.location ?? '')
  const [meetingLink, setMeetingLink] = useState(initial?.meeting_link ?? '')
  const [notes, setNotes] = useState(initial?.notes ?? '')
  const [attendeeIds, setAttendeeIds] = useState<string[]>(initial?.attendees?.map(a => a.id) ?? [])

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!title.trim()) return
    const { client_id, lead_id } = decodeEntitySelect(entityValue)
    onSubmit({
      title: title.trim(),
      type,
      client_id,
      lead_id,
      meeting_date: date,
      start_time: time || null,
      end_time: time && endTime && endTime > time ? endTime : null,
      location: location.trim() || null,
      meeting_link: normalizeLink(meetingLink),
      notes: notes.trim() || null,
      attendee_ids: attendeeIds,
    })
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <label className="block text-caption text-muted-foreground mb-1">Tipo</label>
        <div className="flex gap-2">
          {(Object.keys(typeConfig) as MeetingType[]).map(t => {
            const cfg = typeConfig[t]
            const active = type === t
            return (
              <button
                key={t}
                type="button"
                onClick={() => setType(t)}
                style={active ? { borderColor: alpha(cfg.color, '66'), backgroundColor: alpha(cfg.color, '15'), color: cfg.color } : undefined}
                className={`flex-1 flex items-center justify-center gap-2 text-body py-2 rounded-lg border transition-colors ${active ? '' : 'border-line text-muted-foreground'}`}
              >
                <cfg.icon size={13} /> {cfg.label}
              </button>
            )
          })}
        </div>
      </div>
      <div>
        <label className="block text-caption text-muted-foreground mb-1">Título *</label>
        <input
          value={title} onChange={e => setTitle(e.target.value)}
          placeholder={type === 'captacao' ? 'Ex: Captação de conteúdo — Cliente X' : 'Ex: Reunião de alinhamento — Cliente X'}
          className="w-full bg-canvas border border-line rounded-lg px-3 py-3 text-body focus:outline-none focus:border-ink transition-colors"
        />
      </div>
      <div>
        <label className="block text-caption text-muted-foreground mb-1">Cliente (opcional)</label>
        <HubSelect
          value={entityValue} onChange={e => setEntityValue(e.target.value)}
          className="w-full bg-canvas border border-line rounded-lg px-3 py-3 text-body focus:outline-none focus:border-ink transition-colors"
        >
          <option value="">— Nenhum cliente —</option>
          {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          {leads.length > 0 && (
            <optgroup label="Leads">
              {leads.map(l => <option key={l.id} value={leadOptionValue(l.id)}>(Lead) {l.company_name}</option>)}
            </optgroup>
          )}
        </HubSelect>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <div>
          <label className="block text-caption text-muted-foreground mb-1">Data *</label>
          <input type="date" value={date} onChange={e => setDate(e.target.value)}
            className="w-full bg-canvas border border-line rounded-lg px-3 py-3 text-body focus:outline-none focus:border-ink transition-colors" />
        </div>
        <div>
          <label className="block text-caption text-muted-foreground mb-1">Início</label>
          <input type="time" value={time} onChange={e => setTime(e.target.value)}
            className="w-full bg-canvas border border-line rounded-lg px-3 py-3 text-body focus:outline-none focus:border-ink transition-colors" />
        </div>
        <div>
          <label className="block text-caption text-muted-foreground mb-1">Término</label>
          <input type="time" value={endTime} onChange={e => setEndTime(e.target.value)} min={time || undefined}
            className="w-full bg-canvas border border-line rounded-lg px-3 py-3 text-body focus:outline-none focus:border-ink transition-colors" />
        </div>
      </div>
      <p className="text-caption text-muted-foreground -mt-2">Sem horário de término, o compromisso ocupa 1 hora no calendário.</p>
      <div>
        <label className="block text-caption text-muted-foreground mb-1">Local</label>
        <input
          value={location} onChange={e => setLocation(e.target.value)}
          placeholder="Ex: Escritório, endereço do cliente..."
          className="w-full bg-canvas border border-line rounded-lg px-3 py-3 text-body focus:outline-none focus:border-ink transition-colors"
        />
      </div>
      <div>
        <label className="block text-caption text-muted-foreground mb-1">Link da reunião <span className="text-muted-foreground/60">(se for online)</span></label>
        <input
          value={meetingLink} onChange={e => setMeetingLink(e.target.value)}
          placeholder="Ex: https://meet.google.com/abc-defg-hij"
          className="w-full bg-canvas border border-line rounded-lg px-3 py-3 text-body focus:outline-none focus:border-ink transition-colors"
        />
      </div>
      <div>
        <label className="block text-caption text-muted-foreground mb-1">Participantes</label>
        <AttendeeMultiSelect members={members} value={attendeeIds} onChange={setAttendeeIds} />
      </div>
      <div>
        <label className="block text-caption text-muted-foreground mb-1">Observações (opcional)</label>
        <textarea
          value={notes} onChange={e => setNotes(e.target.value)}
          rows={2}
          placeholder="Pauta, contexto..."
          className="w-full bg-canvas border border-line rounded-lg px-3 py-3 text-body focus:outline-none focus:border-ink transition-colors resize-none"
        />
      </div>
      {error && <p className="text-caption text-danger flex items-center gap-1"><AlertCircle size={12} />{error}</p>}
      <div className="flex gap-3 pt-1">
        <button type="submit" disabled={saving} className="flex-1 bg-ink hover:bg-ink-hover text-on-ink text-body py-3 rounded-lg transition-colors disabled:opacity-60 font-medium">
          {saving ? 'Salvando...' : submitLabel}
        </button>
      </div>
    </form>
  )
}

export function ReunioesView({ workspace = 'owl' }: { workspace?: 'owl' | 'fdmc' } = {}) {
  const role = useRole()
  const isJulia = role === 'julia'
  const searchParams = useSearchParams()
  const highlightId = searchParams.get('meeting')

  const [meetings, setMeetings] = useState<Meeting[]>([])
  const [clients, setClients] = useState<Client[]>([])
  const [leads, setLeads] = useState<Lead[]>([])
  const [members, setMembers] = useState<Member[]>([])
  const [loading, setLoading] = useState(true)
  const [showNew, setShowNew] = useState(false)
  const [editing, setEditing] = useState<Meeting | null>(null)
  const [showPast, setShowPast] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [pulseMeeting, setPulseMeeting] = useState<string | null>(null)
  // Data/hora pré-preenchidas quando o compromisso é criado clicando no calendário
  const [createInit, setCreateInit] = useState<Partial<Meeting> | undefined>(undefined)
  // O que a pessoa falou no ditado (mostrado no formulário pra conferir)
  const [voiceTranscript, setVoiceTranscript] = useState('')
  // Filtro por pessoa: 'todos' ou o id do membro
  const [activeOwner, setActiveOwner] = useState<string>('todos')
  // celular: a lista fica recolhida (o calendário vem primeiro)
  const [tab, setTab] = useState<'calendario' | 'lista'>('calendario')

  const load = useCallback(async () => {
    setLoading(true)
    const [meetingsRes, clientsRes, leadsRes, membersRes] = await Promise.all([
      fetch(`/api/meetings?workspace=${workspace}`).then(r => r.json()).catch(() => []),
      fetch('/api/clients').then(r => r.json()).catch(() => []),
      fetch('/api/leads').then(r => r.json()).catch(() => []),
      fetch('/api/members').then(r => r.json()).catch(() => []),
    ])
    setMeetings(Array.isArray(meetingsRes) ? meetingsRes : [])
    setClients(Array.isArray(clientsRes) ? clientsRes : [])
    setLeads(Array.isArray(leadsRes) ? leadsRes : [])
    setMembers(Array.isArray(membersRes) ? membersRes : [])
    setLoading(false)
  }, [workspace])

  useEffect(() => { load() }, [load])

  const baseMeetings = isJulia
    ? meetings.filter(m => m.attendees?.some(a => JULIA_TASK_MEMBERS.includes(a.name)))
    : meetings

  // Só quem tem compromisso na lista aparece como opção (Julia vê apenas ela e o Gabriel)
  const ownerOptions = (isJulia ? members.filter(m => JULIA_TASK_MEMBERS.includes(m.name)) : members)
    .map(m => ({ ...m, count: baseMeetings.filter(x => x.status !== 'cancelada' && x.meeting_date >= localDateStr(new Date()) && x.attendees?.some(a => a.id === m.id)).length }))

  const visibleMeetings = activeOwner === 'todos'
    ? baseMeetings
    : baseMeetings.filter(m => m.attendees?.some(a => a.id === activeOwner))

  const todayStr = localDateStr(new Date())
  const upcoming = visibleMeetings.filter(m => m.meeting_date >= todayStr).sort((a, b) =>
    a.meeting_date === b.meeting_date ? (a.start_time ?? '').localeCompare(b.start_time ?? '') : a.meeting_date.localeCompare(b.meeting_date)
  )
  const past = visibleMeetings.filter(m => m.meeting_date < todayStr).sort((a, b) => b.meeting_date.localeCompare(a.meeting_date))

  // Veio de um link "Ver reunião" (ex: do Omar) — acha a reunião, abre "anteriores" se precisar e destaca
  useEffect(() => {
    if (!highlightId || loading || meetings.length === 0) return
    const target = meetings.find(m => m.id === highlightId)
    if (!target) return
    if (target.meeting_date < todayStr) setShowPast(true)
    setPulseMeeting(highlightId)
    const timer = setTimeout(() => {
      document.getElementById(`meeting-${highlightId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 50)
    const clear = setTimeout(() => setPulseMeeting(null), 2500)
    return () => { clearTimeout(timer); clearTimeout(clear) }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [highlightId, loading, meetings.length])

  function selectFromCalendar(m: Meeting) {
    if (m.meeting_date < todayStr) setShowPast(true)
    setPulseMeeting(m.id)
    setTimeout(() => document.getElementById(`meeting-${m.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 80)
    setTimeout(() => setPulseMeeting(null), 2500)
  }

  function createFromCalendar(date: string, time: string | null) {
    setVoiceTranscript('')
    setCreateInit({ meeting_date: date, start_time: time })
    setShowNew(true)
  }

  // Ditado por voz: abre o formulário já preenchido com o que foi entendido, pra conferir e salvar.
  function applyVoice(draft: VoiceDraft, transcript: string) {
    setVoiceTranscript(transcript)
    setCreateInit({
      title: draft.title,
      type: draft.type,
      client_id: draft.client_id,
      lead_id: draft.lead_id,
      meeting_date: draft.meeting_date ?? localDateStr(new Date()),
      start_time: draft.start_time,
      end_time: draft.end_time,
      location: draft.location,
      meeting_link: draft.meeting_link,
      notes: draft.notes,
      attendees: members.filter(m => draft.attendee_ids.includes(m.id)).map(m => ({ id: m.id, name: m.name, initials: m.initials, color: m.color, avatar_url: m.avatar_url })),
    })
    setShowNew(true)
  }

  async function createMeeting(data: MeetingFormData) {
    setSaving(true); setError('')
    const res = await fetch('/api/meetings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...data, workspace }) })
    if (!res.ok) { setError('Erro ao criar reunião'); setSaving(false); return }
    setShowNew(false); setSaving(false); load()
  }

  async function updateMeeting(id: string, data: MeetingFormData) {
    setSaving(true); setError('')
    const res = await fetch(`/api/meetings/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
    if (!res.ok) { setError('Erro ao salvar reunião'); setSaving(false); return }
    setEditing(null); setSaving(false); load()
  }

  async function updateStatus(id: string, status: MeetingStatus) {
    setMeetings(prev => prev.map(m => m.id === id ? { ...m, status } : m))
    await fetch(`/api/meetings/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }) })
  }

  async function deleteMeeting(id: string) {
    if (!confirm('Apagar esta reunião?')) return
    setMeetings(prev => prev.filter(m => m.id !== id))
    await fetch(`/api/meetings/${id}`, { method: 'DELETE' })
  }

  function GroupedMeetings({ meetings: list }: { meetings: Meeting[] }) {
    const reunioes = list.filter(m => m.type !== 'captacao')
    const captacoes = list.filter(m => m.type === 'captacao')
    if (reunioes.length === 0 || captacoes.length === 0) {
      return <div className="space-y-2">{list.map(m => <MeetingRow key={m.id} meeting={m} />)}</div>
    }
    return (
      <div className="space-y-5">
        <div className="space-y-2">
          <p className="flex items-center gap-2 text-caption font-medium text-muted-foreground">
            <Users size={11} /> Reuniões
          </p>
          <div className="space-y-2">{reunioes.map(m => <MeetingRow key={m.id} meeting={m} />)}</div>
        </div>
        <div className="space-y-2">
          <p className="flex items-center gap-2 text-caption font-medium" style={{ color: typeConfig.captacao.color }}>
            <Video size={11} /> Captações
          </p>
          <div className="space-y-2">{captacoes.map(m => <MeetingRow key={m.id} meeting={m} />)}</div>
        </div>
      </div>
    )
  }

  function MeetingRow({ meeting }: { meeting: Meeting }) {
    const sc = statusConfig[meeting.status]
    const tc = typeConfig[meeting.type ?? 'reuniao']
    return (
      <div
        id={`meeting-${meeting.id}`}
        className={`group bg-surface border rounded-xl px-4 md:px-5 py-4 md:py-4 transition-all duration-500 ${
          pulseMeeting === meeting.id ? 'border-ink ring-2 ring-ink/40' : 'border-line hover:border-line-strong'
        }`}
      >
        <div className="flex items-start gap-3 md:gap-4">
          <Select value={meeting.status} onValueChange={v => updateStatus(meeting.id, v as MeetingStatus)}>
            <SelectTrigger
              aria-label="Alterar status da reunião"
              className="h-auto w-auto gap-1 p-1 border-0 bg-transparent rounded-md mt-1 hover:bg-surface-3 data-[size=default]:h-auto [&_svg:not([class*='size-'])]:size-3"
            >
              <sc.icon size={18} className={sc.color} strokeWidth={1.5} />
            </SelectTrigger>
            <SelectContent align="start" alignItemWithTrigger={false}>
              {(Object.keys(statusConfig) as MeetingStatus[]).map(s => {
                const opt = statusConfig[s]
                return (
                  <SelectItem key={s} value={s}>
                    <opt.icon size={14} className={opt.color} strokeWidth={1.5} />
                    {opt.label}
                  </SelectItem>
                )
              })}
            </SelectContent>
          </Select>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <p className={`text-body font-medium ${meeting.status === 'cancelada' ? 'line-through text-muted-foreground' : 'text-foreground'}`}>
                {meeting.title}
              </p>
              <button
                onClick={() => setEditing(meeting)}
                className="opacity-100 md:opacity-0 md:group-hover:opacity-100 text-muted-foreground hover:text-ink transition-all shrink-0"
                title="Editar reunião"
              >
                <Edit2 size={11} />
              </button>
            </div>
            <div className="flex items-center gap-3 mt-2 flex-wrap">
              <span className="flex items-center gap-1 text-caption text-muted-foreground">
                <CalendarClock size={10} />
                {formatDate(meeting.meeting_date)}{meeting.start_time && ` · ${meeting.start_time.slice(0, 5)}${meeting.end_time ? `–${meeting.end_time.slice(0, 5)}` : ''}`}
              </span>
              {meeting.type === 'captacao' && (
                <span className="flex items-center gap-1 text-caption font-medium px-2 py-1 rounded-full" style={{ color: tc.color, backgroundColor: alpha(tc.color, '1a') }}>
                  <tc.icon size={10} /> Captação
                </span>
              )}
              {meeting.clients ? (
                <span className="text-caption text-ink bg-ink/10 px-2 py-1 rounded-full">{meeting.clients.name}</span>
              ) : meeting.leads && (
                <span className="text-caption text-warning bg-warning/10 px-2 py-1 rounded-full">(Lead) {meeting.leads.company_name}</span>
              )}
              {meeting.meeting_link && (
                <a
                  href={meeting.meeting_link} target="_blank" rel="noopener noreferrer"
                  onClick={e => e.stopPropagation()}
                  className="flex items-center gap-1 text-caption font-medium text-info bg-info/10 hover:bg-info/20 px-2 py-1 rounded-full transition-colors"
                >
                  <Video size={10} /> Entrar na reunião
                </a>
              )}
              {meeting.location && (
                /^https?:\/\//i.test(meeting.location.trim()) ? (
                  <a
                    href={meeting.location.trim()} target="_blank" rel="noopener noreferrer"
                    onClick={e => e.stopPropagation()}
                    className="flex items-center gap-1 text-caption text-info hover:underline truncate max-w-[220px]"
                  >
                    <MapPin size={10} />{meeting.location}
                  </a>
                ) : (
                  <span className="flex items-center gap-1 text-caption text-muted-foreground">
                    <MapPin size={10} />{meeting.location}
                  </span>
                )
              )}
              <AttendeeAvatars attendees={meeting.attendees} size={18} />
            </div>
            {meeting.notes && <p className="text-caption text-muted-foreground mt-2 line-clamp-1">{meeting.notes}</p>}
          </div>

          <button
            onClick={() => deleteMeeting(meeting.id)}
            className="opacity-100 md:opacity-0 md:group-hover:opacity-100 text-muted-foreground hover:text-danger transition-all mt-1"
          >
            <Trash2 size={14} />
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-5 md:space-y-6">
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
        <div className="min-w-0 flex items-start gap-4">
          <span className="hidden md:flex w-12 h-12 rounded-[14px] bg-surface shadow-card items-center justify-center shrink-0"><CalendarClock size={24} strokeWidth={1.6} /></span>
          <div className="min-w-0">
            <h1 className="text-display md:text-display leading-[1.1] font-extrabold tracking-[-0.025em]">{workspace === 'fdmc' ? 'Reuniões — FDMC' : 'Reuniões e Captações'}</h1>
            <p className="text-body md:text-body text-muted-foreground mt-1">
              <span className="hidden md:inline">Organize reuniões, alinhamentos e sessões de captação de conteúdo. · </span>{upcoming.length} próxima{upcoming.length !== 1 ? 's' : ''}
            </p>
            {workspace === 'owl' && <GoogleSyncBadge onSynced={load} />}
          </div>
        </div>
        <div className="flex items-center gap-2 md:flex-wrap md:justify-end">
          <VoiceDictation me={ROLE_NAME[role] || ''} onResult={applyVoice} />
          {workspace === 'owl' && (
            <Link href="/reunioes/agendamento" title="Links de agendamento" className={`${btnSecondary} shrink-0`}>
              <Link2 size={15} /> <span className="hidden md:inline">Links de agendamento</span><span className="md:hidden">Links</span>
            </Link>
          )}
          <button onClick={() => { setCreateInit(undefined); setVoiceTranscript(''); setShowNew(true) }} className={`${btnPrimary} flex-1 md:flex-none justify-center whitespace-nowrap`}>
            <Plus size={16} strokeWidth={2.2} />
            <span className="md:hidden">Agendar</span><span className="hidden md:inline">Nova agenda</span>
          </button>
        </div>
      </div>

      <div className="flex flex-col md:flex-row md:items-center gap-3">
        <div role="tablist" className="grid grid-cols-2 md:inline-flex gap-1 p-1 rounded-full bg-surface shadow-card">
          {([['calendario', 'Calendário', CalendarClock], ['lista', 'Lista', Clock]] as const).map(([v, label, Icon]) => (
            <button key={v} role="tab" aria-selected={tab === v} onClick={() => setTab(v)}
              className={`h-9 px-5 rounded-full text-body inline-flex items-center justify-center gap-2 ${tab === v ? 'bg-ink text-on-ink font-semibold' : 'text-fg-3 hover:text-ink font-medium'}`}>
              <Icon size={16} strokeWidth={1.8} />{label}
            </button>
          ))}
        </div>
        {!loading && ownerOptions.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 md:ml-auto">
            {[{ id: 'todos', name: 'Todos', count: null as number | null }, ...ownerOptions].map(o => (
              <button key={o.id} onClick={() => setActiveOwner(o.id)}
                className={`h-8 px-4 rounded-full text-caption whitespace-nowrap ${activeOwner === o.id ? 'bg-ink text-on-ink font-semibold' : 'bg-surface shadow-card text-fg-2 hover:text-ink font-medium'}`}>
                {o.name}
                {o.count !== null && o.count > 0 && <span className="ml-2 text-caption opacity-60">{o.count}</span>}
              </button>
            ))}
          </div>
        )}
      </div>

      {loading && tab === 'calendario' && <div className="h-[420px] rounded-[22px] bg-surface shadow-card animate-pulse" />}
      {!loading && tab === 'calendario' && (
        <MeetingsCalendar meetings={visibleMeetings} clients={clients} onSelect={selectFromCalendar} onCreateAt={createFromCalendar} onShowList={() => setTab('lista')} />
      )}

      <div className={tab === 'lista' ? 'space-y-6' : 'hidden'}>

      {loading ? (
        <div className="flex items-center justify-center h-40">
          <div className="w-5 h-5 border-2 border-ink border-t-transparent rounded-full animate-spin" />
        </div>
      ) : upcoming.length === 0 ? (
        <div className="flex flex-col items-center justify-center h-48 gap-3 text-center bg-surface rounded-2xl shadow-card">
          <CalendarClock size={28} className="text-muted-foreground" strokeWidth={1} />
          <div>
            <p className="text-body font-medium">Nenhum compromisso agendado</p>
            <p className="text-caption text-muted-foreground mt-1">Crie sua primeira reunião ou captação</p>
          </div>
        </div>
      ) : (
        <GroupedMeetings meetings={upcoming} />
      )}

      {past.length > 0 && (
        <div className="space-y-2">
          <button
            onClick={() => setShowPast(p => !p)}
            className="flex items-center gap-2 text-caption text-muted-foreground hover:text-foreground transition-colors"
          >
            {showPast ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            Reuniões anteriores ({past.length})
          </button>
          {showPast && (
            <div className="opacity-70">
              <GroupedMeetings meetings={past} />
            </div>
          )}
        </div>
      )}

      </div>

      {showNew && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-end sm:items-center justify-center sm:p-4 backdrop-blur-sm">
          <div className="bg-surface shadow-float rounded-t-[24px] sm:rounded-[22px] w-full max-w-md p-5 sm:p-6 max-h-[92dvh] overflow-y-auto overscroll-contain pb-[max(1.25rem,env(safe-area-inset-bottom))]">
            <h2 className="text-title font-semibold mb-4 sm:mb-5">Novo compromisso</h2>
            {voiceTranscript && (
              <div className="mb-4 rounded-xl bg-surface-2/70 px-3 py-2">
                <p className="text-caption text-muted-foreground mb-1 font-medium">Você disse</p>
                <p className="text-caption italic text-fg-2">“{voiceTranscript}”</p>
                <p className="text-caption text-muted-foreground mt-2">Confira os campos abaixo e corrija se precisar.</p>
              </div>
            )}
            <MeetingForm initial={createInit} clients={clients} leads={leads} members={members} onSubmit={createMeeting} submitLabel="Criar" saving={saving} error={error} />
            <button onClick={() => { setShowNew(false); setError('') }} className="w-full text-center text-body text-muted-foreground hover:text-foreground mt-3 py-1">Cancelar</button>
          </div>
        </div>
      )}

      {editing && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-end sm:items-center justify-center sm:p-4 backdrop-blur-sm">
          <div className="bg-surface shadow-float rounded-t-[24px] sm:rounded-[22px] w-full max-w-md p-5 sm:p-6 max-h-[92dvh] overflow-y-auto overscroll-contain pb-[max(1.25rem,env(safe-area-inset-bottom))]">
            <h2 className="text-title font-semibold mb-4 sm:mb-5">Editar compromisso</h2>
            <MeetingForm initial={editing} clients={clients} leads={leads} members={members} onSubmit={d => updateMeeting(editing.id, d)} submitLabel="Salvar" saving={saving} error={error} />
            <button onClick={() => { setEditing(null); setError('') }} className="w-full text-center text-body text-muted-foreground hover:text-foreground mt-3 py-1">Cancelar</button>
          </div>
        </div>
      )}
    </div>
  )
}

export default function ReunioesPage() {
  return <ReunioesView workspace="owl" />
}
