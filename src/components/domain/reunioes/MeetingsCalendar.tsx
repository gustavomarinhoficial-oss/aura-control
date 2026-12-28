'use client'

import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Video, Users, Link2, Plus, MapPin, Clock, Handshake, ArrowRight, Monitor } from 'lucide-react'
import type { Meeting } from '@/lib/supabase/types'
import { alpha } from '@/lib/utils'

interface Client { id: string; name: string }

const WEEKDAYS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']
const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']

// Cada cliente ganha uma cor fixa (pela ordem do cadastro); lead sempre laranja.
const CLIENT_PALETTE = ['#22c55e', '#3b82f6', '#a855f7', '#ec4899', '#14b8a6', '#eab308', '#ef4444', '#06b6d4', '#84cc16', '#f472b6', '#8b5cf6', '#10b981']
const LEAD_COLOR = '#f5c451'
// Cores por tipo (como na referência): reunião roxo, captação verde, lead amarelo
const TYPE_COLOR = { reuniao: '#a78bfa', captacao: '#34d399' } as const
const NEUTRAL_COLOR = '#6b7280'

const HOUR_PX = 44
const DEFAULT_DURATION_MIN = 60

// Duração em minutos: usa o término informado; sem ele, 1 hora.
function durationOf(m: { start_time: string | null; end_time?: string | null }): number {
  const s = minutesOf(m.start_time)
  const e = minutesOf(m.end_time ?? null)
  return s !== null && e !== null && e > s ? e - s : DEFAULT_DURATION_MIN
}

function pad(n: number) { return String(n).padStart(2, '0') }
function dateStr(d: Date) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
function addDays(d: Date, n: number) { const x = new Date(d); x.setDate(x.getDate() + n); return x }
function startOfWeek(d: Date) { const x = new Date(d); const dow = (x.getDay() + 6) % 7; x.setDate(x.getDate() - dow); x.setHours(12, 0, 0, 0); return x }
function minutesOf(t: string | null) { if (!t) return null; const [h, m] = t.split(':').map(Number); return h * 60 + m }

function Chip({ m, color, label, compact = false, onSelect }: { m: Meeting; color: string; label: string; compact?: boolean; onSelect: (m: Meeting) => void }) {
  const cancelled = m.status === 'cancelada'
  const done = m.status === 'realizada'
  const Icon = m.type === 'captacao' ? Video : Users
  return (
    <button
      type="button"
      onClick={e => { e.stopPropagation(); onSelect(m) }}
      title={[m.title, m.start_time ? `${m.start_time.slice(0, 5)}${m.end_time ? `–${m.end_time.slice(0, 5)}` : ''}` : null, label, m.location].filter(Boolean).join(' · ')}
      className={`w-full h-full overflow-hidden flex flex-col justify-start items-stretch text-left rounded-lg px-2 py-1 text-[11.5px] leading-tight transition-opacity hover:opacity-80 text-ink ${cancelled ? 'opacity-40 line-through' : done ? 'opacity-70' : ''}`}
      style={{ backgroundColor: alpha(color, '30') }}
    >
      <span className="flex items-center gap-1 min-w-0">
        <Icon size={10} style={{ color }} className="shrink-0" />
        {m.start_time && <span className="font-semibold shrink-0">{m.start_time.slice(0, 5)}{!compact && m.end_time ? `–${m.end_time.slice(0, 5)}` : ''}</span>}
        <span className="truncate">{compact && label ? label.replace(/^Lead · /, '') : m.title}</span>
        {m.meeting_link && <Link2 size={9} className="shrink-0 opacity-70" />}
      </span>
      {!compact && label && <span className="block truncate text-[11px] opacity-70 mt-0.5">{label}</span>}
    </button>
  )
}

export function MeetingsCalendar({ meetings, clients, onSelect, onCreateAt, onShowList }: {
  meetings: Meeting[]
  clients: Client[]
  onShowList?: () => void
  onSelect: (m: Meeting) => void
  onCreateAt: (date: string, time: string | null) => void
}) {
  const [view, setView] = useState<'semana' | 'mes'>('mes')
  const [cursor, setCursor] = useState(() => { const d = new Date(); d.setHours(12, 0, 0, 0); return d })
  const todayStr = dateStr(new Date())
  // celular: dia escolhido (a agenda do dia aparece embaixo do calendário)
  const [selected, setSelected] = useState(todayStr)

  const clientColor = useMemo(() => {
    const sorted = [...clients].sort((a, b) => a.id.localeCompare(b.id))
    const map = new Map<string, string>()
    sorted.forEach((c, i) => map.set(c.id, CLIENT_PALETTE[i % CLIENT_PALETTE.length]))
    return map
  }, [clients])

  function colorOf(m: Meeting): string {
    if (m.lead_id && !m.client_id) return LEAD_COLOR
    return TYPE_COLOR[m.type] ?? NEUTRAL_COLOR
  }
  void clientColor
  function labelOf(m: Meeting): string {
    return m.clients?.name ?? (m.leads?.company_name ? `Lead · ${m.leads.company_name}` : '')
  }

  const byDay = useMemo(() => {
    const map = new Map<string, Meeting[]>()
    for (const m of meetings) {
      if (!map.has(m.meeting_date)) map.set(m.meeting_date, [])
      map.get(m.meeting_date)!.push(m)
    }
    for (const list of map.values()) list.sort((a, b) => (a.start_time ?? '99').localeCompare(b.start_time ?? '99'))
    return map
  }, [meetings])

  const weekStart = startOfWeek(cursor)
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))

  function go(delta: number) {
    const d = new Date(cursor)
    if (view === 'semana') {
      d.setDate(d.getDate() + delta * 7)
      const sel = new Date(selected + 'T12:00:00'); sel.setDate(sel.getDate() + delta * 7); setSelected(dateStr(sel))
    } else d.setMonth(d.getMonth() + delta, 1)
    setCursor(d)
  }

  const title = view === 'semana'
    ? (() => {
        const a = weekDays[0], b = weekDays[6]
        return a.getMonth() === b.getMonth()
          ? `${a.getDate()} – ${b.getDate()} de ${MONTHS[a.getMonth()]} de ${a.getFullYear()}`
          : `${a.getDate()} ${MONTHS[a.getMonth()].slice(0, 3)} – ${b.getDate()} ${MONTHS[b.getMonth()].slice(0, 3)} de ${b.getFullYear()}`
      })()
    : `${MONTHS[cursor.getMonth()]} de ${cursor.getFullYear()}`

  // Legenda: só o que aparece no período mostrado
  const visibleRange = view === 'semana'
    ? weekDays.map(dateStr)
    : null
  const inRange = meetings.filter(m => visibleRange ? visibleRange.includes(m.meeting_date) : m.meeting_date.startsWith(`${cursor.getFullYear()}-${pad(cursor.getMonth() + 1)}`))
  const legend = new Map<string, string>()
  let hasLead = false
  for (const m of inRange) {
    if (m.client_id && m.clients) legend.set(m.clients.name, colorOf(m))
    else if (m.lead_id) hasLead = true
  }

  const chip = (m: Meeting, compact = false) => (
    <Chip key={m.id} m={m} color={colorOf(m)} label={labelOf(m)} compact={compact} onSelect={onSelect} />
  )

  const weekMeetings = weekDays.flatMap(d => byDay.get(dateStr(d)) ?? []).filter(m => m.status !== 'cancelada')
  const busiest = weekDays.map(d => ({ d, n: (byDay.get(dateStr(d)) ?? []).filter(m => m.status !== 'cancelada').length })).sort((a, b) => b.n - a.n)[0]

  function busyColor(n: number) { return n === 0 ? 'var(--line)' : n <= 2 ? '#22c55e' : n <= 4 ? '#f59e0b' : '#ef4444' }
  function busyLabel(n: number) { return n === 0 ? 'Livre' : n <= 2 ? `${n} compromisso${n > 1 ? 's' : ''}` : n <= 4 ? `${n} · cheio` : `${n} · lotado` }

  // ── semana: grade por horário (desktop) ──
  function renderWeekGrid() {
    const timed = weekDays.flatMap(d => byDay.get(dateStr(d)) ?? []).filter(m => m.start_time)
    const mins = timed.map(m => minutesOf(m.start_time)!)
    const startH = Math.max(0, Math.min(8, mins.length ? Math.floor(Math.min(...mins) / 60) : 8))
    const endH = Math.min(24, Math.max(19, mins.length ? Math.ceil(Math.max(...timed.map(m => minutesOf(m.start_time)! + durationOf(m))) / 60) : 19))
    const hours = Array.from({ length: endH - startH }, (_, i) => startH + i)
    const untimed = (d: Date) => (byDay.get(dateStr(d)) ?? []).filter(m => !m.start_time)

    return (
      <div className="overflow-hidden rounded-2xl">
        <div className="grid" style={{ gridTemplateColumns: '48px repeat(7, minmax(0, 1fr))' }}>
          {/* cabeçalho dos dias */}
          <div className="border-b border-line" />
          {weekDays.map((d, i) => {
            const ds = dateStr(d)
            const n = (byDay.get(ds) ?? []).filter(m => m.status !== 'cancelada').length
            const isToday = ds === todayStr
            return (
              <button
                key={ds}
                type="button"
                onClick={() => onCreateAt(ds, null)}
                className={`border-b border-l border-line px-2 py-2 text-left hover:bg-surface transition-colors ${isToday ? 'bg-surface' : ''}`}
                title="Criar compromisso neste dia"
              >
                <div className="flex items-baseline gap-1.5">
                  <span className="text-[11px] text-muted-foreground font-medium">{WEEKDAYS[i]}</span>
                  <span className={`text-lg font-semibold leading-none ${isToday ? 'text-on-ink bg-ink rounded-full w-7 h-7 inline-flex items-center justify-center text-sm' : ''}`}>{d.getDate()}</span>
                </div>
                <div className="mt-1.5 h-1 rounded-full bg-surface-3 overflow-hidden">
                  <div className="h-full rounded-full" style={{ width: `${Math.min(100, (n / 5) * 100)}%`, backgroundColor: busyColor(n) }} />
                </div>
                <p className="mt-1 text-[11px]" style={{ color: n === 0 ? '#6b7280' : busyColor(n) }}>{busyLabel(n)}</p>
              </button>
            )
          })}

          {/* sem horário */}
          {weekDays.some(d => untimed(d).length > 0) && (
            <>
              <div className="border-b border-line text-[11px] text-muted-foreground px-1 pt-2">s/ hora</div>
              {weekDays.map(d => (
                <div key={dateStr(d)} className="border-b border-l border-line p-1 space-y-1 min-h-[28px]">
                  {untimed(d).map(m => chip(m, true))}
                </div>
              ))}
            </>
          )}

          {/* horas */}
          <div>
            {hours.map(h => (
              <div key={h} className="relative" style={{ height: HOUR_PX }}>
                <span className="absolute right-1.5 -top-1.5 text-[11px] text-muted-foreground">{pad(h)}:00</span>
              </div>
            ))}
          </div>
          {weekDays.map(d => {
            const ds = dateStr(d)
            const list = (byDay.get(ds) ?? []).filter(m => m.start_time)
            // colunas lado a lado quando há horários que se sobrepõem
            const placed: { m: Meeting; col: number; cols: number; top: number; height: number }[] = []
            const sorted = [...list].sort((a, b) => minutesOf(a.start_time)! - minutesOf(b.start_time)!)
            let group: typeof placed = []
            let groupEnd = -1
            const flush = () => { const cols = Math.max(1, ...group.map(g => g.col + 1)); group.forEach(g => { g.cols = cols }); placed.push(...group); group = []; groupEnd = -1 }
            for (const m of sorted) {
              const st = minutesOf(m.start_time)!
              const dur = durationOf(m)
              const e = st + dur
              if (group.length && st >= groupEnd) flush()
              const used = new Set(group.filter(g => minutesOf(g.m.start_time)! + durationOf(g.m) > st).map(g => g.col))
              let col = 0
              while (used.has(col)) col++
              group.push({ m, col, cols: 1, top: ((st / 60) - startH) * HOUR_PX, height: Math.max(24, (dur / 60) * HOUR_PX - 2) })
              groupEnd = Math.max(groupEnd, e)
            }
            if (group.length) flush()

            return (
              <div key={ds} className="relative border-l border-line" style={{ height: hours.length * HOUR_PX }}>
                {hours.map(h => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => onCreateAt(ds, `${pad(h)}:00`)}
                    className="block w-full border-t border-line hover:bg-surface transition-colors"
                    style={{ height: HOUR_PX }}
                    aria-label={`Criar às ${pad(h)}:00`}
                  />
                ))}
                {ds === todayStr && (() => {
                  const now = new Date()
                  const top = ((now.getHours() + now.getMinutes() / 60) - startH) * HOUR_PX
                  return top >= 0 && top <= hours.length * HOUR_PX ? <div className="absolute left-0 right-0 h-px bg-danger pointer-events-none" style={{ top }}><span className="absolute -left-1 -top-[3px] w-[7px] h-[7px] rounded-full bg-danger" /></div> : null
                })()}
                {placed.map(p => (
                  <div
                    key={p.m.id}
                    className="absolute px-0.5"
                    style={{ top: p.top, height: p.height, left: `${Math.min(p.col * 16, 48)}%`, width: `${100 - Math.min(p.col * 16, 48)}%`, zIndex: p.col + 1 }}
                  >
                    <div className="h-full">{chip(p.m)}</div>
                  </div>
                ))}
              </div>
            )
          })}
        </div>
      </div>
    )
  }

  // ── mês (computador) ──
  function renderMonthGrid() {
    const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1, 12)
    const gridStart = startOfWeek(first)
    const weeks = Math.ceil((((first.getDay() + 6) % 7) + new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate()) / 7)
    const cells = Array.from({ length: weeks * 7 }, (_, i) => addDays(gridStart, i))
    return (
      <div className="hidden md:block">
        <div className="grid grid-cols-7 border-y border-line">
          {WEEKDAYS.map(w => <div key={w} className="py-1.5 text-center text-[10.5px] text-muted-foreground font-semibold tracking-wide">{w.toUpperCase()}</div>)}
        </div>
        <div className="grid grid-cols-7">
          {cells.map((d, i) => {
            const ds = dateStr(d)
            const list = (byDay.get(ds) ?? [])
            const inMonth = d.getMonth() === cursor.getMonth()
            const isToday = ds === todayStr
            const sel = ds === selected
            return (
              <div
                key={ds}
                onClick={() => setSelected(ds)}
                onDoubleClick={() => onCreateAt(ds, null)}
                className={`group relative h-[clamp(64px,calc((100vh-330px)/6),96px)] overflow-hidden p-1 cursor-pointer transition-colors ${i % 7 ? 'border-l border-line' : ''} ${i < cells.length - 7 ? 'border-b border-line' : ''} ${sel ? 'ring-2 ring-ink ring-inset rounded-[14px] bg-surface-2/40' : 'hover:bg-surface-2/40'}`}
              >
                <div className="flex items-center justify-between mb-0.5 px-1">
                  <span className={`text-[13px] font-semibold ${isToday ? 'bg-ink text-on-ink rounded-full w-6 h-6 inline-flex items-center justify-center' : inMonth ? 'text-ink' : 'text-fg-4'}`}>{d.getDate()}</span>
                  <button type="button" onClick={e => { e.stopPropagation(); onCreateAt(ds, null) }} aria-label="Marcar neste dia"
                    className="opacity-0 group-hover:opacity-100 w-5 h-5 rounded-full flex items-center justify-center text-muted-foreground hover:text-ink hover:bg-surface-3"><Plus size={12} /></button>
                </div>
                <div className={`space-y-0.5 ${inMonth ? '' : 'opacity-50'}`}>
                  {list.slice(0, 2).map(m => <div key={m.id} className="h-[22px]">{chip(m, true)}</div>)}
                  {list.length > 2 && <p className="text-[10.5px] text-muted-foreground pl-1 leading-tight">+{list.length - 2} mais</p>}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    )
  }

  // ── celular: mês compacto com pontinhos ──
  function renderMiniMonth() {
    const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1, 12)
    const gridStart = startOfWeek(first)
    const total = Math.ceil((((first.getDay() + 6) % 7) + new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate()) / 7) * 7
    const cells = Array.from({ length: total }, (_, i) => addDays(gridStart, i))
    return (
      <div className="md:hidden">
        <div className="grid grid-cols-7 text-center text-[10.5px] font-semibold text-muted-foreground pb-2 border-b border-line mb-1">
          {WEEKDAYS.map(w => <span key={w}>{w.toUpperCase()}</span>)}
        </div>
        <div className="grid grid-cols-7 gap-y-0.5">
          {cells.map(d => {
            const ds = dateStr(d)
            const list = (byDay.get(ds) ?? []).filter(m => m.status !== 'cancelada')
            const sel = ds === selected
            const inMonth = d.getMonth() === cursor.getMonth()
            return (
              <button key={ds} type="button" onClick={() => setSelected(ds)}
                className={`h-11 rounded-[12px] flex flex-col items-center justify-center gap-[3px] text-[15px] tabular-nums touch-manipulation ${sel ? 'bg-ink text-on-ink font-bold' : ds === todayStr ? 'ring-1 ring-ink font-bold' : inMonth ? 'text-ink' : 'text-fg-4'}`}>
                {d.getDate()}
                <span className="flex gap-[2px] h-[5px]">
                  {[...new Set(list.map(colorOf))].slice(0, 3).map(c => <span key={c} className="w-[5px] h-[5px] rounded-full" style={{ backgroundColor: c }} />)}
                </span>
              </button>
            )
          })}
        </div>
      </div>
    )
  }

  // Cartão de compromisso (lateral e celular)
  function renderEvent(m: Meeting, big = false) {
    const color = colorOf(m)
    const Icon = m.lead_id && !m.client_id ? Handshake : m.type === 'captacao' ? Video : Users
    const cancelled = m.status === 'cancelada'
    const typeLabel = m.lead_id && !m.client_id ? 'Lead' : m.type === 'captacao' ? 'Captação' : 'Reunião'
    const place = m.meeting_link ? 'Online' : m.location && !/^https?:\/\//i.test(m.location.trim()) ? m.location : null
    return (
      <div key={m.id} className={`relative overflow-hidden rounded-[18px] shadow-card ${cancelled ? 'opacity-45' : m.status === 'realizada' ? 'opacity-70' : ''}`}
        style={{ background: `linear-gradient(100deg, ${alpha(color, '1f')}, var(--surface) 55%)` }}>
        <span className="absolute left-0 top-0 bottom-0 w-[3px]" style={{ backgroundColor: color }} />
        <button type="button" onClick={() => onSelect(m)} className="w-full flex items-start gap-3 text-left pl-4 pr-3 py-3.5">
          <span className="w-11 h-11 rounded-[12px] flex items-center justify-center shrink-0" style={{ backgroundColor: alpha(color, '26'), color }}>
            <Icon size={20} strokeWidth={1.8} />
          </span>
          <span className="flex-1 min-w-0">
            {big && <span className="inline-block text-[11px] font-semibold px-2 py-0.5 rounded-full mb-1" style={{ color, backgroundColor: alpha(color, '22') }}>{typeLabel}</span>}
            <span className={`block text-[14.5px] font-bold leading-snug truncate ${cancelled ? 'line-through' : ''}`}>{m.title}</span>
            {labelOf(m) && <span className="flex items-center gap-1.5 text-[12.5px] text-fg-2 mt-0.5 truncate"><span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: color }} />{labelOf(m)}</span>}
            <span className="flex items-center gap-3 text-[12px] text-muted-foreground mt-1.5 flex-wrap">
              {m.start_time && <span className="flex items-center gap-1"><Clock size={12} />{m.start_time.slice(0, 5)}{m.end_time ? ` – ${m.end_time.slice(0, 5)}` : ''}</span>}
              {place && <span className="flex items-center gap-1 truncate max-w-[180px]">{m.meeting_link ? <Monitor size={12} /> : <MapPin size={12} />}{place}</span>}
            </span>
          </span>
          <ChevronRight size={16} className="text-muted-foreground self-center shrink-0" />
        </button>
        {m.meeting_link && !cancelled && (
          <a href={m.meeting_link} target="_blank" rel="noopener noreferrer"
            className="absolute right-9 top-3 flex items-center gap-1 text-[11px] font-semibold text-info bg-info/12 px-2.5 py-1 rounded-full">
            <Video size={11} /> Entrar
          </a>
        )}
      </div>
    )
  }

  const selDate = new Date(selected + 'T12:00:00')
  const selList = byDay.get(selected) ?? []
  const selTitle = `${['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'][selDate.getDay()]}, ${selDate.getDate()} de ${MONTHS[selDate.getMonth()].toLowerCase()}`
  const upcomingList = meetings
    .filter(m => m.status !== 'cancelada' && (m.meeting_date > selected || (m.meeting_date >= todayStr && m.meeting_date !== selected)))
    .sort((a, b) => a.meeting_date.localeCompare(b.meeting_date) || (a.start_time ?? '99').localeCompare(b.start_time ?? '99'))
    .slice(0, 4)

  function renderDayPanel() {
    return (
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-3 px-1">
          <div>
            <h2 className="text-[19px] md:text-[21px] font-bold tracking-tight">{selected === todayStr ? `Hoje, ${selDate.getDate()} de ${MONTHS[selDate.getMonth()].toLowerCase()}` : selTitle}</h2>
            <p className="text-[13px] text-muted-foreground">{selList.length === 0 ? 'Nenhum compromisso' : `${selList.length} compromisso${selList.length > 1 ? 's' : ''}`}</p>
          </div>
          <button type="button" onClick={() => onCreateAt(selected, null)} aria-label="Marcar neste dia" className="w-10 h-10 rounded-full bg-surface shadow-card flex items-center justify-center hover:bg-surface-2"><Plus size={18} /></button>
        </div>
        {selList.length === 0 ? (
          <button type="button" onClick={() => onCreateAt(selected, null)} className="w-full rounded-[18px] bg-surface shadow-card px-4 py-6 text-[13px] text-muted-foreground text-center hover:bg-surface-2/60">
            Dia livre. Toque para agendar.
          </button>
        ) : <div className="space-y-2.5">{selList.map(m => renderEvent(m, true))}</div>}
      </div>
    )
  }

  function renderUpcoming() {
    if (upcomingList.length === 0) return null
    return (
      <div className="space-y-2.5 pt-2">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-[17px] font-bold tracking-tight">Próximas agendas</h2>
          {onShowList && <button type="button" onClick={onShowList} className="text-[13px] text-fg-2 hover:text-ink flex items-center gap-1">Ver todas <ArrowRight size={14} /></button>}
        </div>
        {upcomingList.map(m => {
          const color = colorOf(m)
          const Icon = m.lead_id && !m.client_id ? Handshake : m.type === 'captacao' ? Video : Users
          const d = new Date(m.meeting_date + 'T12:00:00')
          return (
            <button key={m.id} type="button" onClick={() => { setSelected(m.meeting_date); setCursor(d) }}
              className="w-full flex items-center gap-3 rounded-[16px] bg-surface shadow-card px-3 py-2.5 text-left hover:bg-surface-2/60">
              <span className="w-10 h-10 rounded-[12px] flex items-center justify-center shrink-0" style={{ backgroundColor: alpha(color, '26'), color }}><Icon size={18} strokeWidth={1.8} /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13.5px] font-semibold truncate">{m.title}{labelOf(m) && !m.title.includes(labelOf(m)) ? ` – ${labelOf(m).replace(/^Lead · /, '')}` : ''}</span>
                <span className="block text-[12px] text-muted-foreground">{['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'][d.getDay()]}, {d.getDate()} {MONTHS[d.getMonth()].slice(0, 3).toLowerCase()}{m.start_time ? ` · ${m.start_time.slice(0, 5)}` : ''}</span>
              </span>
            </button>
          )
        })}
      </div>
    )
  }

  const monthTitle = `${MONTHS[cursor.getMonth()]} ${cursor.getFullYear()}`

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_380px] gap-5 items-start">
      <div className="bg-surface rounded-[22px] shadow-card overflow-hidden min-w-0">
        <div className="flex items-center justify-between gap-3 flex-wrap px-4 md:px-6 pt-4 md:pt-5 pb-3">
          <div className="flex items-center gap-1 md:gap-3 flex-1 md:flex-none justify-between md:justify-start">
            <button type="button" onClick={() => go(-1)} className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-surface-2" aria-label="Anterior"><ChevronLeft size={19} /></button>
            <h2 className="text-[18px] md:text-[26px] font-extrabold tracking-tight whitespace-nowrap md:min-w-[230px] text-center md:text-left">{view === 'semana' ? title : monthTitle}</h2>
            <button type="button" onClick={() => go(1)} className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-surface-2" aria-label="Próximo"><ChevronRight size={19} /></button>
          </div>
          <div className="hidden md:flex items-center gap-2">
            <div className="inline-flex p-1 rounded-full bg-surface-2/80">
              {(['mes', 'semana'] as const).map(v => (
                <button key={v} type="button" onClick={() => setView(v)}
                  className={`h-8 px-4 rounded-full text-[13px] ${view === v ? 'bg-ink text-on-ink font-semibold' : 'text-fg-3 hover:text-ink font-medium'}`}>
                  {v === 'semana' ? 'Semana' : 'Mês'}
                </button>
              ))}
            </div>
            <button type="button" onClick={() => { const d = new Date(); d.setHours(12, 0, 0, 0); setCursor(d); setSelected(todayStr) }}
              className="h-10 px-4 rounded-full bg-surface-2/80 hover:bg-surface-3 text-[13px] font-semibold">Hoje</button>
          </div>
        </div>
        <div className="hidden md:flex items-center gap-5 px-6 pb-3 text-[13px] text-fg-2 flex-wrap">
          <span className="flex items-center gap-2"><span className="w-3 h-3 rounded-full" style={{ backgroundColor: TYPE_COLOR.reuniao }} />Reunião</span>
          <span className="flex items-center gap-2"><span className="w-3 h-3 rounded-full" style={{ backgroundColor: TYPE_COLOR.captacao }} />Captação</span>
          <span className="flex items-center gap-2"><span className="w-3 h-3 rounded-full" style={{ backgroundColor: LEAD_COLOR }} />Lead</span>
          {view === 'semana' && weekMeetings.length > 0 && <span className="text-muted-foreground">· {weekMeetings.length} na semana{busiest && busiest.n > 1 ? ` · mais cheio: ${WEEKDAYS[(busiest.d.getDay() + 6) % 7]} ${busiest.d.getDate()}` : ''}</span>}
          {legend.size > 0 && null}{hasLead && null}
        </div>
        <div className="md:hidden px-3 pb-3">{renderMiniMonth()}</div>
        {view === 'semana' ? <div className="hidden md:block px-3 pb-3">{renderWeekGrid()}</div> : renderMonthGrid()}
      </div>

      <aside className="space-y-4 xl:sticky xl:top-6">
        {renderDayPanel()}
        <div>{renderUpcoming()}</div>
      </aside>
    </div>
  )
}
