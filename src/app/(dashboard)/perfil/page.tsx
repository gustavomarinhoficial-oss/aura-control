'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import {
  Settings, ArrowLeft, Camera, ImageIcon, Building2, User, Sparkles, SlidersHorizontal, Lock, Eye, Smile, Palette,
  Laptop, Clapperboard, Headphones, Gamepad2, PenLine, Rocket, Coffee, Music, Feather, Megaphone, Briefcase, Check, Loader2, CircleDot, Crown,
  type LucideIcon,
} from 'lucide-react'
import { useRole } from '@/lib/hooks/useRole'
import { ROLE_NAME, FULL_ACCESS } from '@/lib/roles'
import { HubSelect } from '@/components/ui/HubSelect'
import { PhotoCropper } from '@/components/domain/PhotoCropper'
import { ThemeToggle } from '@/components/layout/ThemeToggle'
import { NotificationsToggle } from '@/components/domain/NotificationsToggle'
import { createClient } from '@/lib/supabase/client'
import { isPartner, PartnerBadge, GOLD } from '@/components/ui/PartnerBadge'
import { SettingsSwitch } from '@/components/domain/configuracoes/SettingsSwitch'

interface Member {
  id: string; name: string; initials: string; color: string; avatar_url?: string | null
  job_title?: string | null; team?: string | null; nickname?: string | null; bio?: string | null
  cover_url?: string | null; presence?: string | null; status_message?: string | null; avatar_icon?: string | null; user_id?: string | null
}

const ICONS: [string, LucideIcon][] = [
  ['feather', Feather], ['laptop', Laptop], ['clapper', Clapperboard], ['headphones', Headphones], ['camera', Camera], ['game', Gamepad2],
  ['pen', PenLine], ['megaphone', Megaphone], ['briefcase', Briefcase], ['rocket', Rocket], ['coffee', Coffee], ['music', Music],
]
const iconOf = (k?: string | null) => ICONS.find(i => i[0] === k)?.[1]
const COLORS = ['#8b5cf6', '#3b82f6', '#14b8a6', '#22c55e', '#eab308', '#f97316', '#ec4899', '#ef4444', '#94a3b8']
const PRESENCE: { key: string; label: string; color: string }[] = [
  { key: 'disponivel', label: 'Disponível', color: '#22c55e' },
  { key: 'ocupado', label: 'Ocupado(a), foco total', color: '#ef4444' },
  { key: 'reuniao', label: 'Em reunião', color: '#f59e0b' },
  { key: 'ausente', label: 'Ausente', color: '#94a3b8' },
  { key: 'ferias', label: 'De férias', color: '#3b82f6' },
]
const presenceOf = (k?: string | null) => PRESENCE.find(p => p.key === k) ?? PRESENCE[0]
const JOBS = ['Sócio', 'Direção criativa', 'Social Media', 'Marketing', 'Assistente Executiva', 'Editor(a) de vídeo', 'Designer', 'Tráfego pago', 'Atendimento', 'Comercial']
const TEAMS = ['Equipe OWL', 'OWL Brands', 'OWL Creators', 'OWL Films', 'FDMC']
type Tab = 'perfil' | 'personalizacao' | 'preferencias' | 'seguranca'

const input = 'w-full h-11 bg-surface-2/60 border border-line rounded-[14px] px-4 text-body focus:outline-none focus:border-line-strong placeholder:text-muted-foreground'
const label = 'block text-caption font-semibold text-fg-2 mb-2'
const card = 'bg-surface rounded-[22px] shadow-card p-5'

function Avatar({ m, size, ring }: { m: Member; size: number; ring?: boolean }) {
  const Icon = iconOf(m.avatar_icon)
  return (
    <span className="relative inline-block shrink-0" style={{ width: size, height: size }}>
      <span className="block w-full h-full rounded-full p-[3px]" style={{ background: !ring ? 'transparent' : isPartner(m) ? `linear-gradient(135deg, #f8e7a1, ${GOLD}, #8a6a1f)` : `linear-gradient(135deg, ${m.color}, color-mix(in srgb, ${m.color} 40%, transparent))` }}>
        {m.avatar_url
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={m.avatar_url} alt="" className="w-full h-full rounded-full object-cover bg-surface-2" />
          : <span className="w-full h-full rounded-full flex items-center justify-center font-bold text-white" style={{ background: m.color, fontSize: size * 0.36 }}>{m.name[0]}</span>}
      </span>
      {Icon && <span className="absolute -right-0.5 -bottom-0.5 rounded-full bg-canvas border-2 flex items-center justify-center" style={{ width: size * 0.3, height: size * 0.3, borderColor: m.color, color: m.color }}><Icon size={size * 0.15} /></span>}
    </span>
  )
}

export default function PerfilPage() {
  const role = useRole()
  const [members, setMembers] = useState<Member[]>([])
  const [editId, setEditId] = useState<string | null>(null)
  const [form, setForm] = useState<Member | null>(null)
  const [tab, setTab] = useState<Tab>('perfil')
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [cropSrc, setCropSrc] = useState<File | null>(null)
  const [coverBusy, setCoverBusy] = useState(false)
  const photoInput = useRef<HTMLInputElement>(null)
  const coverInput = useRef<HTMLInputElement>(null)
  const isAdmin = FULL_ACCESS.includes(role)

  // vindo de Configurações → Equipe: /perfil?pessoa=id (só sócios)
  useEffect(() => { const id = new URLSearchParams(window.location.search).get('pessoa'); if (id && isAdmin) setEditId(id) }, [isAdmin])
  useEffect(() => {
    fetch('/api/members').then(r => r.json()).then((list: Member[]) => { if (Array.isArray(list)) setMembers(list) }).catch(() => {})
  }, [])

  // quem está logado edita o próprio perfil; sócios podem escolher outra pessoa
  const [myMemberId, setMyMemberId] = useState<string | null>(null)
  useEffect(() => { createClient().auth.getUser().then(({ data: { user } }) => setMyMemberId((user?.user_metadata?.member_id as string | undefined) ?? null)) }, [])
  const myName = ROLE_NAME[role]?.toLowerCase()
  const mine = members.find(m => myMemberId && m.id === myMemberId) ?? (myName ? members.find(m => m.name.trim().split(' ')[0].toLowerCase() === myName) : undefined)
  const currentId = editId ?? mine?.id ?? null
  const original = members.find(m => m.id === currentId) ?? null
  useEffect(() => { if (original) setForm({ ...original }) }, [original?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const set = <K extends keyof Member>(k: K, v: Member[K]) => setForm(f => (f ? { ...f, [k]: v } : f))
  const dirty = !!form && !!original && JSON.stringify(form) !== JSON.stringify(original)

  async function patch(body: Partial<Member>) {
    if (!form) return false
    const res = await fetch(`/api/members/${form.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const j = await res.json().catch(() => ({}))
    if (!res.ok) { setMsg({ ok: false, text: j.error ?? 'Não consegui salvar' }); return false }
    setMembers(ms => ms.map(m => (m.id === j.id ? { ...m, ...j } : m)))
    return true
  }

  async function save() {
    if (!form) return
    setSaving(true); setMsg(null)
    const ok = await patch({
      name: form.name, job_title: form.job_title ?? '', team: form.team ?? '', nickname: form.nickname ?? '', bio: form.bio ?? '',
      presence: form.presence ?? 'disponivel', status_message: form.status_message ?? '', avatar_icon: form.avatar_icon ?? '', color: form.color,
    })
    setSaving(false)
    if (ok) { setMsg({ ok: true, text: 'Perfil salvo' }); setTimeout(() => setMsg(null), 2500) }
  }

  async function uploadCover(file: File) {
    setCoverBusy(true); setMsg(null)
    try {
      const contentType = file.type || 'image/jpeg'
      const pre = await fetch('/api/upload', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ filename: file.name, contentType }) })
      const j = await pre.json()
      if (!pre.ok) throw new Error(j.error)
      const put = await fetch(j.uploadUrl, { method: 'PUT', headers: { 'Content-Type': contentType }, body: file })
      if (!put.ok) throw new Error('Falha ao enviar a imagem')
      if (await patch({ cover_url: j.publicUrl })) set('cover_url', j.publicUrl)
    } catch (e) { setMsg({ ok: false, text: e instanceof Error && e.message ? e.message : 'Não consegui enviar a capa' }) }
    finally { setCoverBusy(false) }
  }

  if (!form) {
    return (
      <div className="flex flex-col items-center justify-center h-[60vh] gap-3 text-muted-foreground">
        {members.length === 0 ? <Loader2 className="animate-spin" /> : <p className="text-body">Não achei o seu cadastro na equipe. Peça para o Gustavo te adicionar em Configurações → Equipe.</p>}
      </div>
    )
  }

  const pres = presenceOf(form.presence)
  const gold = isPartner(form)
  const cardCls = `${card} ${gold ? 'partner-panel' : ''}`
  const TABS: [Tab, string, LucideIcon][] = [['perfil', 'Perfil', User], ['personalizacao', 'Personalização', Sparkles], ['preferencias', 'Preferências', SlidersHorizontal], ['seguranca', 'Segurança', Lock]]

  return (
    <div className="space-y-5 pb-24">
      {/* cabeçalho */}
      <div className="flex flex-wrap items-center gap-3 md:gap-4">
        <span className={`w-11 h-11 md:w-14 md:h-14 rounded-[16px] flex items-center justify-center shrink-0 ${gold ? 'partner-gold-btn shadow-[0_0_24px_rgba(212,175,55,.35)]' : 'bg-ink/15 text-ink'}`}>{gold ? <Crown size={24} strokeWidth={1.9} /> : <Settings size={24} strokeWidth={1.7} />}</span>
        <div className="flex-1 min-w-[160px]">
          <h1 className="text-title md:text-display font-extrabold tracking-tight leading-tight"><span className={gold ? 'partner-text' : ''}><span className="md:hidden">Meu perfil</span><span className="hidden md:inline">Configurações do perfil</span></span></h1>
          <p className="hidden sm:block text-caption md:text-body text-muted-foreground">Personalize seu perfil, preferências e experiência na OWL.</p>
        </div>
        {isAdmin && members.length > 1 && (
          <HubSelect value={currentId ?? ''} onChange={e => { setEditId(e.target.value); setMsg(null) }} className="h-11 rounded-full bg-surface shadow-card px-4 text-body w-full md:w-auto md:min-w-[200px] order-last md:order-none">
            {members.map(m => <option key={m.id} value={m.id}>{m.id === mine?.id ? `${m.name} (você)` : m.name}</option>)}
          </HubSelect>
        )}
        <Link href="/dashboard" className="hidden md:inline-flex h-11 px-5 rounded-full bg-surface shadow-card text-body font-semibold items-center gap-2 hover:bg-surface-2"><ArrowLeft size={16} /> Voltar ao painel</Link>
      </div>

      {isAdmin && <SettingsSwitch active="pessoal" />}

      {/* capa */}
      <div className={`relative rounded-[26px] overflow-hidden border border-line min-h-[190px] md:min-h-[210px] ${gold ? 'partner-card' : ''}`}
        style={{ background: form.cover_url ? undefined : `radial-gradient(120% 140% at 85% 30%, color-mix(in srgb, ${form.color} 55%, transparent), transparent 60%), linear-gradient(120deg, var(--surface) 30%, color-mix(in srgb, ${form.color} 30%, var(--surface)))` }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {form.cover_url && <img src={form.cover_url} alt="" className="absolute inset-0 w-full h-full object-cover" />}
        {form.cover_url && <div className="absolute inset-0 bg-gradient-to-r from-canvas/90 via-canvas/50 to-transparent" />}
        <div className="relative flex flex-col sm:flex-row sm:items-center gap-5 p-5 md:p-8">
          <div className="relative w-fit">
            <Avatar m={form} size={132} ring />
            <button onClick={() => photoInput.current?.click()} aria-label="Trocar foto" title="Trocar foto"
              className="absolute right-1 bottom-1 w-10 h-10 rounded-full bg-canvas/90 border border-line-strong flex items-center justify-center hover:bg-surface-2"><Camera size={18} /></button>
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-display font-extrabold tracking-tight leading-tight truncate"><span className={gold ? 'partner-text' : ''}>{form.nickname || form.name}</span></p>
            {isPartner(form) ? <span className="inline-block mt-2"><PartnerBadge size="md" /></span> : form.job_title && <span className="inline-block mt-2 px-3 py-1 rounded-full text-caption font-semibold text-white" style={{ background: form.color }}>{form.job_title}</span>}
            <p className="mt-2 text-body text-fg-2 flex items-center gap-2"><Building2 size={16} /> {form.team || 'Equipe OWL Creative Club'}</p>
          </div>
          <button onClick={() => coverInput.current?.click()} disabled={coverBusy}
            className="self-start sm:self-center h-11 px-5 rounded-full bg-canvas/70 backdrop-blur border border-line-strong text-body font-semibold inline-flex items-center gap-2 hover:bg-canvas">
            {coverBusy ? <Loader2 size={16} className="animate-spin" /> : <ImageIcon size={16} />} Alterar capa
          </button>
        </div>
        <input ref={photoInput} type="file" accept="image/*" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) setCropSrc(f); e.target.value = '' }} />
        <input ref={coverInput} type="file" accept="image/*" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) uploadCover(f); e.target.value = '' }} />
      </div>

      {/* abas */}
      <div className={`grid grid-cols-4 gap-1 bg-surface rounded-full shadow-card p-1 ${gold ? 'partner-panel' : ''}`}>
        {TABS.map(([k, lbl, Icon]) => (
          <button key={k} onClick={() => setTab(k)}
            className={`h-11 rounded-full text-caption md:text-body font-semibold inline-flex items-center justify-center gap-2 ${tab === k ? (gold ? 'partner-gold-btn' : 'bg-ink text-on-ink') : 'text-fg-2 hover:text-ink'}`}>
            <Icon size={16} /> <span className="hidden sm:inline">{lbl}</span>
          </button>
        ))}
      </div>

      <div className="grid lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-5 items-start">
        <div className="space-y-5 min-w-0">
          {tab === 'perfil' && (
            <>
              <div className={cardCls}>
                <p className="text-title font-bold flex items-center gap-2 mb-4"><User size={18} /> Informações básicas</p>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div><label className={label}>Nome</label><input className={input} value={form.name} onChange={e => set('name', e.target.value)} /></div>
                  <div><label className={label}>Cargo / Função</label>
                    <HubSelect value={form.job_title ?? ''} onChange={e => set('job_title', e.target.value)} className={input}>
                      <option value="">Escolher...</option>
                      {[...new Set([...(form.job_title && !JOBS.includes(form.job_title) ? [form.job_title] : []), ...JOBS])].filter(j => isAdmin || j !== 'Sócio').map(j => <option key={j} value={j}>{j}</option>)}
                    </HubSelect>
                  </div>
                  <div><label className={label}>Equipe</label>
                    <HubSelect value={form.team ?? ''} onChange={e => set('team', e.target.value)} className={input}>
                      <option value="">Escolher...</option>
                      {TEAMS.map(t => <option key={t} value={t}>{t}</option>)}
                    </HubSelect>
                  </div>
                  <div><label className={label}>Apelido (opcional)</label><input className={input} maxLength={30} value={form.nickname ?? ''} onChange={e => set('nickname', e.target.value)} placeholder="Como a equipe te chama" /></div>
                  <div className="sm:col-span-2">
                    <label className={label}>Bio interna</label>
                    <div className="relative">
                      <textarea className={`${input} h-24 py-3 resize-none`} maxLength={120} value={form.bio ?? ''} onChange={e => set('bio', e.target.value)} placeholder="O que você faz, do que gosta... 🚀" />
                      <span className="absolute right-3 bottom-2 text-caption text-muted-foreground">{(form.bio ?? '').length}/120</span>
                    </div>
                  </div>
                </div>
              </div>
              <div className={cardCls}>
                <p className="text-title font-bold flex items-center gap-2 mb-4"><CircleDot size={18} style={{ color: pres.color }} /> Status e disponibilidade</p>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div><label className={label}>Status</label>
                    <HubSelect value={form.presence ?? 'disponivel'} onChange={e => set('presence', e.target.value)} className={input}>
                      {PRESENCE.map(p => <option key={p.key} value={p.key}>{p.label}</option>)}
                    </HubSelect>
                  </div>
                  <div><label className={label}>Mensagem de status (opcional)</label><input className={input} maxLength={80} value={form.status_message ?? ''} onChange={e => set('status_message', e.target.value)} placeholder="🚀 Foco nas entregas da semana!" /></div>
                </div>
              </div>
            </>
          )}

          {tab === 'personalizacao' && (
            <>
              <div className={cardCls}>
                <p className="text-title font-bold flex items-center gap-2"><Smile size={18} /> Seu avatar da equipe</p>
                <p className="text-caption text-muted-foreground mb-4">Um símbolo que aparece no cantinho da sua foto.</p>
                <div className="grid grid-cols-4 sm:grid-cols-6 gap-3">
                  {ICONS.map(([k, Icon]) => {
                    const on = form.avatar_icon === k
                    return (
                      <button key={k} onClick={() => set('avatar_icon', on ? '' : k)} aria-label={k}
                        className={`aspect-square rounded-[16px] border-2 flex items-center justify-center transition-colors ${on ? '' : 'border-line bg-surface-2/50 text-fg-2 hover:text-ink'}`}
                        style={on ? { borderColor: form.color, color: form.color, background: `color-mix(in srgb, ${form.color} 14%, transparent)` } : undefined}>
                        <Icon size={24} strokeWidth={1.7} />
                      </button>
                    )
                  })}
                </div>
              </div>
              <div className={cardCls}>
                <p className="text-title font-bold flex items-center gap-2"><Palette size={18} /> Cor do seu perfil</p>
                <p className="text-caption text-muted-foreground mb-4">A cor que representa você nas tarefas, no quadro e no seu perfil.</p>
                <div className="flex flex-wrap gap-3">
                  {COLORS.map(c => (
                    <button key={c} onClick={() => set('color', c)} aria-label={c}
                      className="w-11 h-11 rounded-full flex items-center justify-center transition-transform hover:scale-110"
                      style={{ background: c, boxShadow: form.color.toLowerCase() === c ? `0 0 0 3px var(--surface), 0 0 0 5px ${c}` : undefined }}>
                      {form.color.toLowerCase() === c && <Check size={18} className="text-white" />}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {tab === 'preferencias' && (
            <div className={`${cardCls} space-y-4`}>
              <p className="text-title font-bold flex items-center gap-2"><SlidersHorizontal size={18} /> Preferências deste aparelho</p>
              <div className="flex items-center justify-between gap-4 rounded-[16px] bg-surface-2/50 border border-line p-4">
                <div><p className="text-body font-semibold">Tema</p><p className="text-caption text-muted-foreground">Claro ou escuro.</p></div>
                <ThemeToggle compact />
              </div>
              <div className="rounded-[16px] bg-surface-2/50 border border-line p-4">
                <p className="text-body font-semibold mb-2">Avisos no celular / computador</p>
                <NotificationsToggle />
              </div>
            </div>
          )}

          {tab === 'seguranca' && <SecurityCard gold={gold} />}
        </div>

        {/* prévia */}
        <div className={`${cardCls} lg:sticky lg:top-6`}>
          <p className="text-title font-bold flex items-center gap-2 mb-4"><Eye size={18} /> Prévia do seu perfil</p>
          <div className={`rounded-[20px] p-5 flex items-center gap-5 border border-line ${gold ? 'partner-card' : ''}`}
            style={{ background: `linear-gradient(120deg, color-mix(in srgb, ${form.color} 22%, var(--surface)), var(--surface))` }}>
            <Avatar m={form} size={96} ring />
            <div className="min-w-0">
              <p className="text-title font-extrabold truncate"><span className={gold ? 'partner-text' : ''}>{form.nickname || form.name}</span></p>
              {isPartner(form) ? <span className="inline-block mt-1"><PartnerBadge /></span> : form.job_title && <span className="inline-block mt-1 px-3 py-0.5 rounded-full text-caption font-semibold text-white" style={{ background: form.color }}>{form.job_title}</span>}
              <p className="mt-2 text-caption flex items-center gap-2"><span className="w-2 h-2 rounded-full" style={{ background: pres.color }} />{pres.label}</p>
              {form.status_message && <p className="text-caption text-fg-2 mt-1 line-clamp-2">{form.status_message}</p>}
            </div>
          </div>
          {form.bio && <p className="text-body text-fg-2 mt-4 px-1">{form.bio}</p>}
          <p className="text-caption text-muted-foreground mt-4 px-1">É assim que a equipe vê você no Hub.</p>
        </div>
      </div>

      {/* salvar */}
      {(dirty || msg) && (
        <div className="fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] lg:bottom-6 left-1/2 -translate-x-1/2 lg:left-[calc(50%+120px)] z-40 glass border border-line rounded-full shadow-float pl-5 pr-2 py-2 flex items-center gap-4 animate-in fade-in slide-in-from-bottom-2">
          <span className={`text-body ${msg ? (msg.ok ? 'text-success' : 'text-danger') : 'text-fg-2'}`}>{msg ? msg.text : 'Alterações não salvas'}</span>
          {dirty && <>
            <button onClick={() => { setForm({ ...original! }); setMsg(null) }} className="h-10 px-4 rounded-full text-body font-medium text-fg-2 hover:text-ink">Descartar</button>
            <button onClick={save} disabled={saving} className={`h-10 px-5 rounded-full ${gold ? 'partner-gold-btn' : 'bg-ink text-on-ink'} text-body font-semibold inline-flex items-center gap-2`}>
              {saving ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} Salvar
            </button>
          </>}
        </div>
      )}

      {cropSrc && (
        <PhotoCropper source={cropSrc} kind="avatar" onCancel={() => setCropSrc(null)}
          onDone={async url => { setCropSrc(null); if (await patch({ avatar_url: url })) set('avatar_url', url) }} />
      )}
    </div>
  )
}

// Trocar a própria senha (a pessoa digita; nada fica salvo aqui)
function SecurityCard({ gold }: { gold: boolean }) {
  const cardCls = `${card} ${gold ? 'partner-panel' : ''}`
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  async function change() {
    if (pw.length < 8) return setMsg({ ok: false, text: 'A senha precisa ter pelo menos 8 caracteres' })
    if (pw !== pw2) return setMsg({ ok: false, text: 'As senhas não são iguais' })
    setBusy(true); setMsg(null)
    const { error } = await createClient().auth.updateUser({ password: pw })
    setBusy(false)
    if (error) setMsg({ ok: false, text: error.message })
    else { setMsg({ ok: true, text: 'Senha trocada' }); setPw(''); setPw2('') }
  }
  return (
    <div className={`${cardCls} space-y-4`}>
      <p className="text-title font-bold flex items-center gap-2"><Lock size={18} /> Trocar senha</p>
      <p className="text-caption text-muted-foreground -mt-2">Vale para o seu login no Hub.</p>
      <div className="grid sm:grid-cols-2 gap-4">
        <div><label className={label}>Nova senha</label><input type="password" autoComplete="new-password" className={input} value={pw} onChange={e => setPw(e.target.value)} /></div>
        <div><label className={label}>Repita a nova senha</label><input type="password" autoComplete="new-password" className={input} value={pw2} onChange={e => setPw2(e.target.value)} /></div>
      </div>
      <div className="flex items-center gap-3">
        <button onClick={change} disabled={busy || !pw} className={`h-11 px-5 rounded-full ${gold ? 'partner-gold-btn' : 'bg-ink text-on-ink'} text-body font-semibold inline-flex items-center gap-2 disabled:opacity-40`}>
          {busy ? <Loader2 size={16} className="animate-spin" /> : <Lock size={16} />} Trocar senha
        </button>
        {msg && <span className={`text-body ${msg.ok ? 'text-success' : 'text-danger'}`}>{msg.text}</span>}
      </div>
    </div>
  )
}
