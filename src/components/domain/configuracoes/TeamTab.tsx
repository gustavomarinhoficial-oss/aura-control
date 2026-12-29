'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Plus, Trash2, Users, Building2, Pencil, Camera, X, Crop, UserCog, Mail, KeyRound, Send, Loader2 } from 'lucide-react'
import type { Member } from '@/lib/supabase/types'
import { isPartner, PartnerBadge, GOLD } from '@/components/ui/PartnerBadge'
import { ACCESS_PROFILES, type AccessKey } from '@/lib/roles'
import { PhotoCropper } from '@/components/domain/PhotoCropper'
import { alpha } from '@/lib/utils'
import { PanelHead, panelCls } from './PanelHead'

function getInitials(name: string) {
  return name.trim().split(' ').map(p => p[0]).join('').toUpperCase().slice(0, 2)
}

interface CompanyRow { id: string; name: string; status: string; logo_url: string | null }

function Avatar({ url, initials, color, size = 40 }: { url?: string | null; initials: string; color: string; size?: number }) {
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" style={{ width: size, height: size }} className="rounded-full object-cover shrink-0 border border-line" />
  }
  return (
    <div
      style={{ width: size, height: size, backgroundColor: alpha(color, '22'), borderColor: alpha(color, '55'), color, fontSize: size * 0.34 }}
      className="rounded-full border flex items-center justify-center font-semibold shrink-0"
    >
      {initials}
    </div>
  )
}

// Botão de foto: escolhe a imagem, abre o editor (posicionar/zoom) e devolve a URL salva.
// Com "current", vira o botão de ajustar a foto que já está lá.
export function PhotoButton({ onUploaded, kind, current, children, className }: { onUploaded: (url: string) => void; kind: 'logo' | 'avatar'; current?: string | null; children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLInputElement>(null)
  const [source, setSource] = useState<File | string | null>(null)

  return (
    <>
      <button type="button" onClick={() => current ? setSource(current) : ref.current?.click()} className={className}>
        {children}
      </button>
      <input ref={ref} type="file" accept="image/*" className="hidden" onChange={e => {
        const file = e.target.files?.[0]
        if (file) setSource(file)
        e.target.value = ''
      }} />
      {source && (
        <PhotoCropper source={source} kind={kind} onCancel={() => setSource(null)} onDone={url => { setSource(null); onUploaded(url) }} />
      )}
    </>
  )
}

type MemberFull = Member & { job_title?: string | null; team?: string | null; nickname?: string | null; bio?: string | null; presence?: string | null; status_message?: string | null; cover_url?: string | null; user_id?: string | null }
const PRESENCE: Record<string, { label: string; color: string }> = {
  disponivel: { label: 'Disponível', color: '#22c55e' }, ocupado: { label: 'Ocupado(a)', color: '#ef4444' },
  reuniao: { label: 'Em reunião', color: '#f59e0b' }, ausente: { label: 'Ausente', color: '#94a3b8' }, ferias: { label: 'De férias', color: '#3b82f6' },
}
const CARD_COLORS = ['#8b5cf6', '#3b82f6', '#14b8a6', '#22c55e', '#eab308', '#f97316', '#ec4899', '#ef4444', '#94a3b8']

export function MembersSection() {
  const [members, setMembers] = useState<MemberFull[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [newName, setNewName] = useState('')
  const [newColor, setNewColor] = useState(CARD_COLORS[0])
  const [adding, setAdding] = useState(false)
  const [showAdd, setShowAdd] = useState(false)
  const [renaming, setRenaming] = useState<string | null>(null)
  const [draftName, setDraftName] = useState('')

  const load = useCallback(() => {
    fetch('/api/members').then(r => r.json()).then(d => { setMembers(Array.isArray(d) ? d : []); setLoading(false) }).catch(() => setLoading(false))
  }, [])
  useEffect(() => { load() }, [load])

  async function patch(id: string, body: Record<string, unknown>) {
    setError('')
    const res = await fetch(`/api/members/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const d = await res.json().catch(() => ({}))
    if (!res.ok) { setError(d.error ?? 'Não consegui salvar.'); return false }
    setMembers(ms => ms.map(m => m.id === id ? { ...m, ...d } : m))
    return true
  }

  async function saveName(m: MemberFull) {
    const name = draftName.trim()
    if (name && name !== m.name) await patch(m.id, { name, initials: getInitials(name) })
    setRenaming(null)
  }

  async function remove(id: string) {
    if (!confirm('Tirar essa pessoa da equipe? As tarefas e reuniões dela ficam sem responsável.')) return
    setMembers(ms => ms.filter(m => m.id !== id))
    await fetch(`/api/members/${id}`, { method: 'DELETE' })
  }

  async function add() {
    if (!newName.trim()) return
    setAdding(true)
    await fetch('/api/members', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newName.trim(), initials: getInitials(newName), color: newColor }),
    })
    setNewName(''); setAdding(false); setShowAdd(false); load()
  }

  return (
    <section className={panelCls}>
      <div className="flex items-start justify-between gap-3">
        <PanelHead icon={Users} title="Equipe do Hub" sub="Clique na foto para trocar, no nome para renomear, ou abra o perfil completo." />
        <button onClick={() => setShowAdd(v => !v)} className="h-9 px-4 rounded-full bg-ink text-on-ink text-caption font-semibold inline-flex items-center gap-2 shrink-0">
          {showAdd ? <X size={14} /> : <Plus size={14} />} {showAdd ? 'Cancelar' : 'Adicionar pessoa'}
        </button>
      </div>

      {showAdd && (
        <div className="mb-4 rounded-[18px] border border-line bg-surface-2/40 p-4 flex flex-wrap items-center gap-3">
          <input autoFocus value={newName} onChange={e => setNewName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') add() }} placeholder="Nome completo"
            className="flex-1 min-w-[200px] h-10 bg-surface rounded-full px-4 text-body placeholder:text-muted-foreground focus:outline-none" />
          <div className="flex gap-2">
            {CARD_COLORS.map(c => (
              <button key={c} type="button" onClick={() => setNewColor(c)} aria-label={c} style={{ backgroundColor: c, boxShadow: newColor === c ? `0 0 0 2px var(--surface), 0 0 0 4px ${c}` : undefined }} className="w-7 h-7 rounded-full" />
            ))}
          </div>
          <button onClick={add} disabled={adding || !newName.trim()} className="h-10 px-5 rounded-full bg-ink text-on-ink text-caption font-semibold disabled:opacity-40">{adding ? 'Adicionando...' : 'Adicionar'}</button>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center h-20"><div className="w-4 h-4 border-2 border-ink border-t-transparent rounded-full animate-spin" /></div>
      ) : (
        <div className="grid gap-4 grid-cols-[repeat(auto-fill,minmax(230px,1fr))]">
          {members.length === 0 && <p className="text-caption text-muted-foreground">Nenhuma pessoa cadastrada.</p>}
          {members.map(m => {
            const color = m.color && m.color !== '#efefef' ? m.color : '#8b5cf6'
            const pres = PRESENCE[m.presence ?? 'disponivel'] ?? PRESENCE.disponivel
            const partner = isPartner(m)
            const ring = partner ? `linear-gradient(135deg, #f8e7a1, ${GOLD}, #8a6a1f)` : `linear-gradient(135deg, ${color}, ${alpha(color, '55')})`
            return (
              <div key={m.id} className={`group relative rounded-[20px] border border-line overflow-hidden bg-surface-2/30 hover:border-line-strong transition-colors ${partner ? 'partner-card' : ''}`}>
                <div className="h-20 relative" style={{ background: m.cover_url ? undefined : partner ? `radial-gradient(120% 160% at 80% 10%, rgba(212,175,55,.45), transparent 60%), linear-gradient(120deg, #0b0b0b, #2a2112)` : `radial-gradient(120% 160% at 80% 20%, ${alpha(color, '88')}, transparent 65%), linear-gradient(120deg, var(--surface-2), ${alpha(color, '44')})` }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {m.cover_url && <img src={m.cover_url} alt="" className="w-full h-full object-cover" />}
                  <button onClick={() => remove(m.id)} title="Tirar da equipe" aria-label="Tirar da equipe"
                    className="absolute top-2 right-2 w-8 h-8 rounded-full bg-canvas/70 backdrop-blur flex items-center justify-center text-fg-2 hover:text-danger opacity-0 group-hover:opacity-100 transition-opacity"><Trash2 size={14} /></button>
                </div>
                <div className="px-4 pb-4 -mt-10">
                  <div className="relative w-fit">
                    <span className="block rounded-full p-[3px]" style={{ background: ring }}>
                      <span className="block rounded-full bg-surface p-[2px]"><Avatar url={m.avatar_url} initials={m.initials} color={color} size={72} /></span>
                    </span>
                    <PhotoButton kind="avatar" onUploaded={url => patch(m.id, { avatar_url: url })}
                      className="absolute -right-1 bottom-0 w-8 h-8 rounded-full bg-canvas border border-line-strong flex items-center justify-center text-fg-2 hover:text-ink">
                      <Camera size={14} />
                    </PhotoButton>
                    <span className="absolute left-1 bottom-1 w-4 h-4 rounded-full border-2 border-surface" style={{ background: pres.color }} title={pres.label} />
                  </div>
                  {renaming === m.id ? (
                    <input autoFocus value={draftName} onChange={e => setDraftName(e.target.value)} onBlur={() => saveName(m)}
                      onKeyDown={e => { if (e.key === 'Enter') saveName(m); if (e.key === 'Escape') setRenaming(null) }}
                      className="mt-3 w-full h-9 bg-surface rounded-[10px] px-3 text-body font-semibold focus:outline-none border border-line-strong" />
                  ) : (
                    <button onClick={() => { setRenaming(m.id); setDraftName(m.name) }} title="Renomear" className="mt-3 text-title font-bold truncate max-w-full flex items-center gap-2 hover:text-fg-2 text-left">
                      {m.nickname || m.name} <Pencil size={12} className="opacity-0 group-hover:opacity-60 shrink-0" />
                    </button>
                  )}
                  <div className="flex flex-wrap items-center gap-2 mt-1">
                    {partner ? <PartnerBadge /> : m.job_title && <span className="px-2 py-0.5 rounded-full text-caption font-semibold text-white" style={{ background: color }}>{m.job_title}</span>}
                    <span className="text-caption text-muted-foreground flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full" style={{ background: pres.color }} />{pres.label}</span>
                  </div>
                  <p className="text-caption text-fg-2 mt-2 line-clamp-2 min-h-[2.5em]">{m.bio || m.status_message || <span className="text-fg-3">Sem bio ainda</span>}</p>
                  <div className="flex items-center gap-1 mt-3">
                    {CARD_COLORS.map(c => (
                      <button key={c} onClick={() => patch(m.id, { color: c })} aria-label={`Cor ${c}`} title="Cor da pessoa"
                        className="w-4 h-4 rounded-full transition-transform hover:scale-125" style={{ background: c, boxShadow: color.toLowerCase() === c ? `0 0 0 2px var(--surface), 0 0 0 3px ${c}` : undefined }} />
                    ))}
                  </div>
                  {!partner && <AccessBox memberId={m.id} name={m.name.split(' ')[0]} />}
                  <div className="flex items-center gap-2 mt-3">
                    <Link href={`/perfil?pessoa=${m.id}`} className="flex-1 h-9 rounded-full bg-surface hover:bg-surface-3 text-caption font-semibold inline-flex items-center justify-center gap-2">
                      <UserCog size={14} /> Editar perfil
                    </Link>
                    {m.avatar_url && (
                      <PhotoButton kind="avatar" current={m.avatar_url} onUploaded={url => patch(m.id, { avatar_url: url })} className="w-9 h-9 rounded-full bg-surface hover:bg-surface-3 flex items-center justify-center text-fg-2" >
                        <Crop size={14} />
                      </PhotoButton>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
      {error && <p className="text-caption text-danger mt-3">{error}</p>}
    </section>
  )
}

type Access = { status: 'sem_acesso' | 'pendente' | 'ativo'; email?: string | null; last_sign_in_at?: string | null; access?: AccessKey | null; error?: string }

// Acesso ao Hub da pessoa: convite por e-mail, reenviar e tirar (só sócios usam; a API confere)
function AccessBox({ memberId, name }: { memberId: string; name: string }) {
  const [acc, setAcc] = useState<Access | null>(null)
  const [open, setOpen] = useState(false)
  const [email, setEmail] = useState('')
  const [fn, setFn] = useState<AccessKey | ''>('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  useEffect(() => {
    fetch(`/api/members/${memberId}/access`).then(async r => { const j = await r.json().catch(() => ({})); setAcc(r.ok ? j : { status: 'sem_acesso', error: j.error }); if (j.email) setEmail(j.email); if (j.access) setFn(j.access) }).catch(() => {})
  }, [memberId])
  async function invite() {
    setBusy(true); setErr('')
    const r = await fetch(`/api/members/${memberId}/access`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, access: fn }) })
    const j = await r.json().catch(() => ({}))
    setBusy(false)
    if (!r.ok) return setErr(j.error ?? 'Não consegui enviar')
    setAcc({ status: 'pendente', email: j.email, access: j.access }); setOpen(false)
  }
  async function revoke() {
    if (!confirm(`Tirar o acesso de ${name} ao Hub? O login é apagado; o cadastro na equipe, as tarefas e o histórico continuam.`)) return
    setBusy(true); setErr('')
    const r = await fetch(`/api/members/${memberId}/access`, { method: 'DELETE' })
    const j = await r.json().catch(() => ({}))
    setBusy(false)
    if (!r.ok) return setErr(j.error ?? 'Não consegui tirar')
    setAcc({ status: 'sem_acesso', email: acc?.email })
  }
  if (!acc) return <div className="mt-3 h-9 rounded-[12px] bg-surface-2/40 animate-pulse" />
  const chip = acc.status === 'ativo'
    ? <span className="text-caption font-semibold text-success inline-flex items-center gap-1"><span className="w-1.5 h-1.5 rounded-full bg-success" /> Com acesso</span>
    : acc.status === 'pendente'
    ? <span className="text-caption font-semibold text-warning inline-flex items-center gap-1"><Mail size={12} /> Convite enviado</span>
    : <span className="text-caption font-medium text-muted-foreground inline-flex items-center gap-1"><KeyRound size={12} /> Sem acesso ao Hub</span>
  return (
    <div className="mt-3 rounded-[14px] border border-line bg-surface/60 p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        {chip}
        {acc.status === 'ativo' && <button onClick={revoke} disabled={busy} className="text-caption text-muted-foreground hover:text-danger">Tirar acesso</button>}
        {acc.status === 'pendente' && <button onClick={revoke} disabled={busy} className="text-caption text-muted-foreground hover:text-danger">Cancelar</button>}
      </div>
      {acc.email && <p className="text-caption text-fg-2 truncate">{acc.email}{acc.access ? ` · ${ACCESS_PROFILES[acc.access].label}` : ''}</p>}
      {acc.status !== 'ativo' && (open ? (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1">
            {(Object.keys(ACCESS_PROFILES) as AccessKey[]).map(k => (
              <button key={k} type="button" onClick={() => setFn(k)} title={`Vê: ${ACCESS_PROFILES[k].nav.map(h => h.slice(1)).join(', ')}`}
                className={`h-7 px-3 rounded-full text-caption font-semibold ${fn === k ? 'bg-ink text-on-ink' : 'bg-surface-2 text-fg-2 hover:text-ink'}`}>{ACCESS_PROFILES[k].label}</button>
            ))}
          </div>
          {fn && <p className="text-caption text-muted-foreground">Vê só: {ACCESS_PROFILES[fn].nav.map(h => h.slice(1)).join(' · ')}. Nunca financeiro, valores nem configurações.</p>}
        <div className="flex gap-2">
          <input autoFocus type="email" value={email} onChange={e => setEmail(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') invite() }} placeholder={`e-mail de ${name}`}
            className="flex-1 min-w-0 h-9 bg-surface-2 rounded-full px-3 text-caption focus:outline-none" />
          <button onClick={invite} disabled={busy || !email || !fn} className="h-9 px-3 rounded-full bg-ink text-on-ink text-caption font-semibold disabled:opacity-40 inline-flex items-center gap-1">
            {busy ? <Loader2 size={12} className="animate-spin" /> : <Send size={12} />} Enviar
          </button>
        </div>
        </div>
      ) : (
        <button onClick={() => setOpen(true)} className="w-full h-9 rounded-full bg-ink/15 text-ink hover:bg-ink/25 text-caption font-semibold inline-flex items-center justify-center gap-2">
          <Send size={13} /> {acc.status === 'pendente' ? 'Reenviar convite' : 'Dar acesso ao Hub'}
        </button>
      ))}
      {(err || acc.error) && <p className="text-caption text-danger">{err || acc.error}</p>}
    </div>
  )
}

export function CompaniesSection() {
  const [companies, setCompanies] = useState<CompanyRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    fetch('/api/clients').then(r => r.json()).then(d => {
      const rows = (Array.isArray(d) ? d : []) as CompanyRow[]
      setCompanies(rows.sort((a, b) => (a.status === 'ativo' ? 0 : 1) - (b.status === 'ativo' ? 0 : 1) || a.name.localeCompare(b.name)))
      setLoading(false)
    }).catch(() => setLoading(false))
  }, [])

  async function setLogo(id: string, logo_url: string | null) {
    setError('')
    const res = await fetch(`/api/clients/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ logo_url }) })
    if (!res.ok) { setError('Não consegui salvar o logo. Rode o SQL novo no Supabase.'); return }
    setCompanies(cs => cs.map(c => c.id === id ? { ...c, logo_url } : c))
  }

  return (
    <section className={panelCls}>
      <PanelHead icon={Building2} title="Logos dos clientes" sub="O logo aparece na lista de clientes e nos links de aprovação." />

      {loading ? (
        <div className="flex items-center justify-center h-20"><div className="w-4 h-4 border-2 border-ink border-t-transparent rounded-full animate-spin" /></div>
      ) : (
        <div className="max-h-[360px] overflow-y-auto pr-1">
          {companies.length === 0 && <p className="text-caption text-muted-foreground">Nenhuma empresa cadastrada.</p>}
          {companies.map(c => (
            <div key={c.id} className="flex items-center gap-3 py-3 border-b border-line last:border-0">
              <div className="w-10 h-10 rounded-xl bg-surface-2/70 flex items-center justify-center overflow-hidden shrink-0">
                {c.logo_url
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={c.logo_url} alt="" className="w-full h-full object-contain" />
                  : <span className="text-body font-bold text-ink">{c.name[0]?.toUpperCase()}</span>}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-body truncate">{c.name}</p>
                {c.status !== 'ativo' && <p className="text-caption text-muted-foreground capitalize">{c.status}</p>}
              </div>
              <PhotoButton kind="logo" onUploaded={url => setLogo(c.id, url)} className="flex items-center gap-2 text-caption border border-line hover:border-ink rounded-lg px-3 py-2 transition-colors">
                <Camera size={12} /> {c.logo_url ? 'Trocar' : 'Colocar logo'}
              </PhotoButton>
              {c.logo_url && (
                <button onClick={() => setLogo(c.id, null)} className="text-muted-foreground hover:text-danger transition-colors" title="Tirar logo"><X size={13} /></button>
              )}
            </div>
          ))}
          {error && <p className="text-caption text-danger mt-2">{error}</p>}
        </div>
      )}
    </section>
  )
}

export function TeamTab() {
  return (
    <div className="space-y-8">
      <MembersSection />
      <CompaniesSection />
    </div>
  )
}
