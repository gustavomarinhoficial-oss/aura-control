'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Lock, Camera, User, Sparkles, Check, Loader2, ArrowRight, ArrowLeft } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { OwlMark } from '@/components/ui/OwlMark'
import { PhotoCropper } from '@/components/domain/PhotoCropper'
import { HubSelect } from '@/components/ui/HubSelect'

interface Member { id: string; name: string; color: string; avatar_url?: string | null; job_title?: string | null; nickname?: string | null; bio?: string | null; status_message?: string | null }

const JOBS = ['Social Media', 'Marketing', 'Assistente Executiva', 'Editor(a) de vídeo', 'Designer', 'Tráfego pago', 'Atendimento', 'Comercial', 'Estágio']
const STEPS = [
  { icon: Lock, title: 'Crie sua senha', sub: 'É com ela que você entra no Hub daqui pra frente.' },
  { icon: Camera, title: 'Sua foto', sub: 'Aparece nas tarefas, reuniões e no seu perfil.' },
  { icon: User, title: 'Sobre você', sub: 'Cargo, como te chamam e uma bio curtinha.' },
  { icon: Sparkles, title: 'Tudo pronto!', sub: 'Seu perfil está montado.' },
]
const input = 'w-full h-12 bg-surface-2/60 border border-line rounded-[14px] px-4 text-body focus:outline-none focus:border-line-strong placeholder:text-muted-foreground'
const label = 'block text-caption font-semibold text-fg-2 mb-2'

// Primeiro acesso de quem foi convidado pelo Hub: senha → foto → sobre você → entrar
export default function BoasVindasPage() {
  const router = useRouter()
  const supabase = useRef(createClient()).current
  const [ready, setReady] = useState<'carregando' | 'ok' | 'sem_sessao'>('carregando')
  const [member, setMember] = useState<Member | null>(null)
  const [step, setStep] = useState(0)
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [form, setForm] = useState({ job_title: '', nickname: '', bio: '', status_message: '' })
  const [crop, setCrop] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let done = false
    async function init() {
      // o link do convite traz o login no endereço (#access_token=... ou ?token_hash=...): entra com ele
      try {
        const hash = new URLSearchParams(window.location.hash.slice(1))
        const q = new URLSearchParams(window.location.search)
        if (hash.get('access_token') && hash.get('refresh_token')) {
          await supabase.auth.setSession({ access_token: hash.get('access_token')!, refresh_token: hash.get('refresh_token')! })
        } else if (q.get('token_hash')) {
          await supabase.auth.verifyOtp({ token_hash: q.get('token_hash')!, type: (q.get('type') as 'invite') ?? 'invite' })
        }
        if (window.location.hash || q.get('token_hash')) window.history.replaceState(null, '', '/boas-vindas')
      } catch {}
      for (let i = 0; i < 20 && !done; i++) {
        const { data: { session } } = await supabase.auth.getSession()
        if (session) {
          done = true
          const mid = session.user.user_metadata?.member_id as string | undefined
          const list: Member[] = await fetch('/api/members').then(r => r.json()).catch(() => [])
          const m = Array.isArray(list) ? list.find(x => x.id === mid) ?? null : null
          setMember(m)
          if (m) setForm({ job_title: m.job_title ?? '', nickname: m.nickname ?? '', bio: m.bio ?? '', status_message: m.status_message ?? '' })
          setReady('ok')
          return
        }
        await new Promise(r => setTimeout(r, 300))
      }
      if (!done) setReady('sem_sessao')
    }
    init()
    return () => { done = true }
  }, [supabase])

  async function patch(body: Record<string, unknown>) {
    if (!member) return true
    const res = await fetch(`/api/members/${member.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const j = await res.json().catch(() => ({}))
    if (!res.ok) { setError(j.error ?? 'Não consegui salvar'); return false }
    setMember(m => (m ? { ...m, ...j } : m))
    return true
  }

  async function next() {
    setError('')
    if (step === 0) {
      if (pw.length < 8) return setError('A senha precisa ter pelo menos 8 caracteres')
      if (pw !== pw2) return setError('As senhas não são iguais')
      setBusy(true)
      const { error } = await supabase.auth.updateUser({ password: pw })
      setBusy(false)
      if (error) return setError(error.message)
    }
    if (step === 2) {
      setBusy(true)
      const ok = await patch(form)
      setBusy(false)
      if (!ok) return
    }
    setStep(s => s + 1)
  }

  async function finish() {
    setBusy(true)
    await supabase.auth.updateUser({ data: { onboarding: 'ok' } })
    await supabase.auth.refreshSession()
    router.replace('/dashboard')
    router.refresh()
  }

  const first = member?.name.split(' ')[0] ?? ''

  return (
    <div className="min-h-dvh bg-canvas flex items-center justify-center px-4 py-10"
      style={{ background: 'radial-gradient(80% 60% at 80% 0%, color-mix(in srgb, #8b5cf6 18%, transparent), transparent 60%), var(--canvas)' }}>
      <div className="w-full max-w-[560px]">
        <div className="flex flex-col items-center text-center mb-8">
          <OwlMark size={52} />
          <p className="text-caption text-muted-foreground mt-3 font-medium">OWL Hub · creative club</p>
        </div>

        {ready === 'carregando' && <div className="flex justify-center py-20"><Loader2 className="animate-spin text-muted-foreground" /></div>}

        {ready === 'sem_sessao' && (
          <div className="bg-surface rounded-[26px] shadow-card p-8 text-center space-y-3">
            <p className="text-title font-bold">Esse link de convite não vale mais</p>
            <p className="text-body text-muted-foreground">Ele pode ter expirado ou já ter sido usado. Peça um novo convite para quem te chamou, ou entre com sua senha.</p>
            <a href="/login" className="inline-flex h-11 px-5 rounded-full bg-ink text-on-ink text-body font-semibold items-center">Ir para o login</a>
          </div>
        )}

        {ready === 'ok' && (
          <div className="bg-surface rounded-[26px] shadow-card p-6 md:p-8">
            <p className="text-display font-extrabold tracking-tight leading-tight">{step === 3 ? `Bem-vindo(a), ${first || 'à equipe'}!` : `Oi${first ? `, ${first}` : ''}! 👋`}</p>
            <p className="text-body text-muted-foreground mt-1">{step === 3 ? 'Agora é só entrar.' : 'Vamos deixar seu acesso pronto em 3 passos rápidos.'}</p>

            <div className="flex items-center gap-2 mt-6 mb-6">
              {STEPS.map((s, i) => (
                <div key={s.title} className={`h-1.5 flex-1 rounded-full transition-colors ${i <= step ? 'bg-ink' : 'bg-surface-3'}`} />
              ))}
            </div>

            <div className="flex items-center gap-3 mb-5">
              {(() => { const S = STEPS[step]; return <span className="w-11 h-11 rounded-[14px] bg-ink/15 text-ink flex items-center justify-center"><S.icon size={20} /></span> })()}
              <div><p className="text-title font-bold">{STEPS[step].title}</p><p className="text-caption text-muted-foreground">{STEPS[step].sub}</p></div>
            </div>

            {step === 0 && (
              <div className="space-y-4">
                <div><label className={label}>Senha</label><input type="password" autoComplete="new-password" className={input} value={pw} onChange={e => setPw(e.target.value)} placeholder="Pelo menos 8 caracteres" /></div>
                <div><label className={label}>Repita a senha</label><input type="password" autoComplete="new-password" className={input} value={pw2} onChange={e => setPw2(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') next() }} /></div>
              </div>
            )}

            {step === 1 && (
              <div className="flex flex-col items-center gap-4 py-2">
                <button onClick={() => fileRef.current?.click()} className="relative w-36 h-36 rounded-full p-[3px]" style={{ background: `linear-gradient(135deg, ${member?.color ?? '#8b5cf6'}, transparent)` }}>
                  {member?.avatar_url
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={member.avatar_url} alt="" className="w-full h-full rounded-full object-cover" />
                    : <span className="w-full h-full rounded-full bg-surface-2 flex flex-col items-center justify-center text-muted-foreground gap-1"><Camera size={28} /><span className="text-caption">Escolher foto</span></span>}
                  <span className="absolute right-1 bottom-1 w-10 h-10 rounded-full bg-canvas border border-line-strong flex items-center justify-center"><Camera size={16} /></span>
                </button>
                <p className="text-caption text-muted-foreground">Dá pra trocar depois no seu perfil.</p>
                <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) setCrop(f); e.target.value = '' }} />
              </div>
            )}

            {step === 2 && (
              <div className="space-y-4">
                <div className="grid sm:grid-cols-2 gap-4">
                  <div><label className={label}>Cargo / Função</label>
                    <HubSelect value={form.job_title} onChange={e => setForm(f => ({ ...f, job_title: e.target.value }))} className={input}>
                      <option value="">Escolher...</option>
                      {[...new Set([...(form.job_title && !/s[óo]ci/i.test(form.job_title) && !JOBS.includes(form.job_title) ? [form.job_title] : []), ...JOBS])].map(j => <option key={j} value={j}>{j}</option>)}
                    </HubSelect>
                  </div>
                  <div><label className={label}>Como te chamam (opcional)</label><input className={input} maxLength={30} value={form.nickname} onChange={e => setForm(f => ({ ...f, nickname: e.target.value }))} placeholder="Apelido" /></div>
                </div>
                <div><label className={label}>Bio curtinha</label>
                  <textarea className={`${input} h-24 py-3 resize-none`} maxLength={120} value={form.bio} onChange={e => setForm(f => ({ ...f, bio: e.target.value }))} placeholder="O que você faz, do que gosta... 🚀" />
                </div>
                <div><label className={label}>Mensagem de status (opcional)</label><input className={input} maxLength={80} value={form.status_message} onChange={e => setForm(f => ({ ...f, status_message: e.target.value }))} placeholder="🚀 Chegando com tudo!" /></div>
              </div>
            )}

            {step === 3 && (
              <div className="flex items-center gap-4 rounded-[20px] border border-line p-5" style={{ background: `linear-gradient(120deg, color-mix(in srgb, ${member?.color ?? '#8b5cf6'} 22%, var(--surface)), var(--surface))` }}>
                {member?.avatar_url
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={member.avatar_url} alt="" className="w-20 h-20 rounded-full object-cover" />
                  : <span className="w-20 h-20 rounded-full flex items-center justify-center text-display font-bold text-white" style={{ background: member?.color ?? '#8b5cf6' }}>{first[0] ?? '?'}</span>}
                <div className="min-w-0">
                  <p className="text-title font-extrabold truncate">{form.nickname || member?.name}</p>
                  {form.job_title && <span className="inline-block mt-1 px-3 py-0.5 rounded-full text-caption font-semibold text-white" style={{ background: member?.color ?? '#8b5cf6' }}>{form.job_title}</span>}
                  {form.bio && <p className="text-caption text-fg-2 mt-2 line-clamp-2">{form.bio}</p>}
                </div>
              </div>
            )}

            {error && <p className="text-caption text-danger mt-4">{error}</p>}

            <div className="flex items-center justify-between gap-3 mt-7">
              {step > 1 && step < 3 ? <button onClick={() => setStep(s => s - 1)} className="h-11 px-4 rounded-full text-body font-medium text-fg-2 hover:text-ink inline-flex items-center gap-2"><ArrowLeft size={16} /> Voltar</button> : <span />}
              {step === 1 && !member?.avatar_url && <button onClick={() => setStep(2)} className="h-11 px-4 rounded-full text-body font-medium text-fg-2 hover:text-ink ml-auto">Pular por agora</button>}
              {step < 3
                ? <button onClick={next} disabled={busy} className="h-11 px-6 rounded-full bg-ink text-on-ink text-body font-semibold inline-flex items-center gap-2 disabled:opacity-50">
                    {busy ? <Loader2 size={16} className="animate-spin" /> : null} Continuar <ArrowRight size={16} />
                  </button>
                : <button onClick={finish} disabled={busy} className="h-12 px-7 rounded-full bg-ink text-on-ink text-body font-semibold inline-flex items-center gap-2 ml-auto">
                    {busy ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />} Entrar no Hub
                  </button>}
            </div>
          </div>
        )}
      </div>

      {crop && <PhotoCropper source={crop} kind="avatar" onCancel={() => setCrop(null)} onDone={async url => { setCrop(null); if (await patch({ avatar_url: url })) setStep(2) }} />}
    </div>
  )
}
