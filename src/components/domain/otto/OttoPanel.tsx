'use client'

import { Fragment, useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  ArrowLeft, ArrowRight, ArrowUp, CalendarClock, Check, ClipboardCheck, Copy, History, Loader2, Mic, Plus, Search, Sparkles, Square, Trash2, X, Zap,
} from 'lucide-react'
import { useOttoChat, type OttoUIMessage } from './useOttoChat'
import { useAudioRecorder } from './useAudioRecorder'
import { formatDate } from '@/lib/utils/format'

export interface OttoUser { name: string; kind: 'socio' | 'comercial' | 'social' | 'producao' | 'assistente' | 'equipe' }

const SUGGESTIONS: Record<OttoUser['kind'], string[]> = {
  socio: ['Como está o mês? Faturamento e o que falta receber', 'O que está atrasado na equipe?', 'Me dá um resumo da semana', 'Quais metas estão em risco?'],
  comercial: ['Quais leads preciso acompanhar hoje?', 'Minhas tarefas para hoje', 'Agendar reunião com um lead amanhã às 10h', 'Como estão as ativações de influenciadores?'],
  social: ['Quais posts estão esperando aprovação?', 'O que tenho para entregar esta semana?', 'Cria uma tarefa para mim', 'Como estão as ativações de influenciadores?'],
  producao: ['Minhas tarefas abertas', 'O que vence esta semana?', 'Quais posts pediram ajuste?', 'Reuniões e captações da semana'],
  assistente: ['O que tem na agenda hoje?', 'O que está atrasado?', 'Cria uma tarefa para a equipe', 'Resumo da semana'],
  equipe: ['Minhas tarefas abertas', 'O que vence esta semana?', 'Cria uma tarefa para mim', 'Reuniões da semana'],
}

const priorityLabel: Record<string, string> = { baixa: 'Baixa', media: 'Média', alta: 'Alta' }

// ── texto com formatação leve (negrito, listas, links) ──────────────────────
function inline(text: string, key: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\)|https?:\/\/\S+)/g).filter(Boolean)
  return parts.map((p, i) => {
    const k = `${key}-${i}`
    if (p.startsWith('**') && p.endsWith('**')) return <strong key={k} className="font-semibold text-foreground">{p.slice(2, -2)}</strong>
    const md = p.match(/^\[([^\]]+)\]\(([^)]+)\)$/)
    const href = md ? md[2] : /^https?:\/\//.test(p) ? p : null
    if (href) {
      const label = md ? md[1] : p.replace(/^https?:\/\/(www\.)?/, '').slice(0, 40)
      const internal = href.startsWith('/') || href.includes('hub.owlcreative.club')
      return internal
        ? <Link key={k} href={href.replace(/^https?:\/\/hub\.owlcreative\.club/, '')} className="text-ink underline underline-offset-2">{label}</Link>
        : <a key={k} href={href} target="_blank" rel="noreferrer" className="text-ink underline underline-offset-2">{label}</a>
    }
    return <Fragment key={k}>{p}</Fragment>
  })
}

function Rich({ text }: { text: string }) {
  const lines = text.replace(/^#+\s*/gm, '').split('\n')
  return (
    <div className="space-y-1.5 leading-relaxed">
      {lines.map((line, i) => {
        if (!line.trim()) return <div key={i} className="h-1" />
        const bullet = line.match(/^\s*[-*•]\s+(.*)/)
        const num = line.match(/^\s*(\d+)[.)]\s+(.*)/)
        if (bullet) return <p key={i} className="pl-4 relative before:content-['•'] before:absolute before:left-0.5 before:text-muted-foreground">{inline(bullet[1], `l${i}`)}</p>
        if (num) return <p key={i} className="pl-5 relative"><span className="absolute left-0 text-muted-foreground tabular-nums">{num[1]}.</span>{inline(num[2], `l${i}`)}</p>
        return <p key={i}>{inline(line, `l${i}`)}</p>
      })}
    </div>
  )
}

export function OttoMark({ size = 32, busy = false }: { size?: number; busy?: boolean }) {
  return (
    <span className="relative inline-flex shrink-0" style={{ width: size, height: size }}>
      {busy && <span className="absolute inset-0 rounded-full bg-ink/30 animate-ping" />}
      <span className="relative w-full h-full rounded-full bg-ink text-on-ink flex items-center justify-center shadow-card">
        <Sparkles size={Math.round(size * 0.48)} strokeWidth={1.8} />
      </span>
    </span>
  )
}

function ToolChips({ tools }: { tools: OttoUIMessage['toolEvents'] }) {
  const [open, setOpen] = useState(false)
  if (!tools.length) return null
  const running = tools.find(t => t.status === 'running')
  const did = tools.filter(t => t.kind === 'executing').length
  const summary = running ? running.label + '…' : did ? `${did} ${did === 1 ? 'ação feita' : 'ações feitas'} · ${tools.length - did} consulta${tools.length - did === 1 ? '' : 's'}` : `${tools.length} consulta${tools.length === 1 ? '' : 's'} no Hub`
  return (
    <div className="mb-2">
      <button type="button" onClick={() => setOpen(v => !v)} className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full bg-surface-2 text-caption text-muted-foreground hover:text-foreground transition-colors">
        {running ? <Loader2 size={12} className="animate-spin text-ink" /> : <Check size={12} className="text-success" />}
        <span>{summary}</span>
      </button>
      {open && (
        <div className="mt-2 pl-1 space-y-1">
          {tools.map((t, i) => {
            const Icon = t.kind === 'executing' ? Zap : Search
            return (
              <div key={i} className="flex items-center gap-2 text-caption text-muted-foreground">
                {t.status === 'running' ? <Loader2 size={11} className="animate-spin" /> : <Icon size={11} />}
                <span>{t.label}</span>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

function Card({ icon, tone, title, sub, href, cta }: { icon: ReactNode; tone: string; title: string; sub: string; href: string; cta: string }) {
  return (
    <div className="mt-2 bg-surface shadow-card rounded-2xl p-3 flex items-center gap-3">
      <div className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${tone}`}>{icon}</div>
      <div className="flex-1 min-w-0">
        <p className="text-body font-medium truncate">{title}</p>
        {sub && <p className="text-caption text-muted-foreground truncate">{sub}</p>}
      </div>
      <Link href={href} className="flex items-center gap-1 text-caption font-semibold text-on-ink bg-ink hover:bg-ink-hover px-3 h-8 rounded-full transition-colors shrink-0">
        {cta}<ArrowRight size={12} />
      </Link>
    </div>
  )
}

function Message({ msg, onClose }: { msg: OttoUIMessage; onClose: () => void }) {
  const [copied, setCopied] = useState(false)
  if (msg.role === 'user') {
    const voice = msg.content.startsWith('🎤')
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-[20px] rounded-br-md bg-ink text-on-ink px-4 py-2.5 text-body whitespace-pre-wrap">
          {voice && <Mic size={13} className="inline -mt-0.5 mr-1.5 opacity-80" />}
          {voice ? msg.content.replace(/^🎤\s*/, '') : msg.content}
        </div>
      </div>
    )
  }
  return (
    <div className="flex gap-3 group">
      <OttoMark size={28} busy={!!msg.streaming && !msg.content} />
      <div className="flex-1 min-w-0 text-body text-foreground pt-0.5">
        <ToolChips tools={msg.toolEvents} />
        {msg.content
          ? <Rich text={msg.content} />
          : msg.streaming && <span className="inline-flex gap-1 py-2">{[0, 1, 2].map(i => <span key={i} className="w-1.5 h-1.5 rounded-full bg-muted-foreground animate-bounce" style={{ animationDelay: `${i * 120}ms` }} />)}</span>}
        <div onClick={onClose}>
          {msg.taskCards.map(t => (
            <Card key={t.id} icon={<ClipboardCheck size={16} className="text-success" />} tone="bg-success/10" title={t.title}
              sub={[t.priority && (priorityLabel[t.priority] ?? t.priority), t.due_date && formatDate(t.due_date)].filter(Boolean).join(' · ')}
              href={`/tarefas?task=${t.id}`} cta="Abrir" />
          ))}
          {msg.meetingCards.map(m => (
            <Card key={m.id} icon={<CalendarClock size={16} className="text-warning" />} tone="bg-warning/10" title={m.title}
              sub={[m.meeting_date && formatDate(m.meeting_date), m.start_time?.slice(0, 5)].filter(Boolean).join(' · ')}
              href={`/reunioes?meeting=${m.id}`} cta="Abrir" />
          ))}
        </div>
        {!msg.streaming && msg.content && (
          <button type="button" onClick={() => { navigator.clipboard?.writeText(msg.content); setCopied(true); setTimeout(() => setCopied(false), 1500) }}
            className="mt-1.5 inline-flex items-center gap-1 text-caption text-muted-foreground opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity">
            {copied ? <Check size={12} /> : <Copy size={12} />}{copied ? 'Copiado' : 'Copiar'}
          </button>
        )}
      </div>
    </div>
  )
}

interface Conversation { id: string; title: string | null; updated_at: string }

function ConversationList({ items, current, onPick, onNew, onDelete }: { items: Conversation[]; current: string | null; onPick: (id: string) => void; onNew: () => void; onDelete: (id: string) => void }) {
  return (
    <div className="flex flex-col h-full">
      <button type="button" onClick={onNew} className="m-3 h-10 rounded-full bg-ink text-on-ink text-body font-semibold inline-flex items-center justify-center gap-2 hover:bg-ink-hover transition-colors">
        <Plus size={16} /> Nova conversa
      </button>
      <p className="px-5 pt-1 pb-2 text-caption font-medium text-muted-foreground">Conversas</p>
      <div className="flex-1 overflow-y-auto px-2 pb-3 space-y-0.5">
        {items.length === 0 && <p className="px-3 text-caption text-muted-foreground">Nenhuma conversa ainda.</p>}
        {items.map(c => (
          <div key={c.id} className={`group/c flex items-center rounded-xl transition-colors ${c.id === current ? 'bg-surface-2' : 'hover:bg-surface'}`}>
            <button type="button" onClick={() => onPick(c.id)}
              className={`flex-1 min-w-0 text-left px-3 py-2 text-body truncate ${c.id === current ? 'text-foreground font-medium' : 'text-muted-foreground hover:text-foreground'}`}>
              {c.title || 'Conversa sem título'}
            </button>
            <button type="button" onClick={() => onDelete(c.id)} aria-label="Apagar conversa"
              className="w-8 h-8 mr-1 shrink-0 rounded-full flex items-center justify-center text-muted-foreground hover:text-danger md:opacity-0 md:group-hover/c:opacity-100 transition-opacity">
              <Trash2 size={14} />
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}

export function OttoPanel({ open, onClose, user, initialPrompt }: { open: boolean; onClose: () => void; user: OttoUser; initialPrompt?: string | null }) {
  const pathname = usePathname()
  const pathRef = useRef(pathname)
  useEffect(() => { pathRef.current = pathname }, [pathname])
  const getPage = useCallback(() => pathRef.current, [])
  const { messages, conversationId, status, sending, sendMessage, loadConversation, newConversation, stop } = useOttoChat(getPage)
  const [input, setInput] = useState('')
  const [mobileHistory, setMobileHistory] = useState(false)
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [transcribing, setTranscribing] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const sentInitial = useRef<string | null>(null)

  const refreshList = useCallback(() => {
    fetch('/api/omar/conversations').then(r => r.json()).then(d => setConversations(Array.isArray(d) ? d : [])).catch(() => null)
  }, [])

  useEffect(() => { if (open) refreshList() }, [open, refreshList, conversationId])

  const removeConversation = useCallback(async (id: string) => {
    if (!window.confirm('Apagar esta conversa?')) return
    await fetch(`/api/omar/conversations/${id}`, { method: 'DELETE' }).catch(() => null)
    if (id === conversationId) newConversation()
    refreshList()
  }, [conversationId, newConversation, refreshList])
  useEffect(() => { scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' }) }, [messages, status])

  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    const t = setTimeout(() => inputRef.current?.focus(), 80)
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey); clearTimeout(t) }
  }, [open, onClose])

  useEffect(() => {
    if (open && initialPrompt && sentInitial.current !== initialPrompt && !sending) {
      sentInitial.current = initialPrompt
      newConversation()
      setTimeout(() => sendMessage(initialPrompt), 0)
    }
  }, [open, initialPrompt, sending, newConversation, sendMessage])

  const onAudio = useCallback(async (audio: Blob) => {
    setTranscribing(true)
    try {
      const form = new FormData()
      form.append('audio', audio)
      const res = await fetch('/api/omar/transcribe', { method: 'POST', body: form })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.text) { recorder.setError(data.error || 'Não consegui entender o áudio.'); return }
      sendMessage(`🎤 ${data.text}`)
    } finally {
      setTranscribing(false)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sendMessage])
  const recorder = useAudioRecorder(onAudio)

  function send(text = input) {
    if (!text.trim() || sending) return
    sendMessage(text)
    setInput('')
    if (inputRef.current) inputRef.current.style.height = ''
  }

  if (!open) return null
  const first = user.name.split(' ')[0]
  const mm = String(Math.floor(recorder.seconds / 60)).padStart(1, '0')
  const ss = String(recorder.seconds % 60).padStart(2, '0')

  return (
    <div className="fixed inset-0 z-[60] h-dvh flex items-center justify-center md:p-6" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm pointer-events-none" />
      <div className="relative w-full h-full md:h-[min(780px,calc(100dvh-3rem))] md:max-w-[1080px] bg-canvas md:rounded-[28px] shadow-float flex overflow-hidden animate-in zoom-in-95 fade-in duration-200" onClick={e => e.stopPropagation()}>
        {/* histórico (computador) */}
        <aside className="hidden md:flex w-[260px] shrink-0 border-r border-line bg-surface/40 flex-col">
          <div className="flex items-center gap-2.5 px-5 pt-5">
            <OttoMark size={30} busy={sending} />
            <div>
              <p className="text-body font-bold leading-tight">Otto</p>
              <p className="text-caption text-muted-foreground">Assistente do OWL Hub</p>
            </div>
          </div>
          <ConversationList items={conversations} current={conversationId} onPick={id => loadConversation(id)} onNew={() => { newConversation(); inputRef.current?.focus() }} onDelete={removeConversation} />
        </aside>

        <section className="flex-1 min-w-0 flex flex-col">
          {/* topo */}
          <header className="flex items-center gap-2 px-3 md:px-5 h-14 md:h-16 shrink-0 border-b border-line md:border-transparent pt-[env(safe-area-inset-top)] box-content">
            <button type="button" onClick={mobileHistory ? () => setMobileHistory(false) : onClose} aria-label="Voltar" className="md:hidden w-10 h-10 flex items-center justify-center rounded-full hover:bg-surface-2"><ArrowLeft size={20} /></button>
            <div className="md:hidden flex items-center gap-2 min-w-0 flex-1">
              <OttoMark size={26} busy={sending} />
              <p className="text-body font-bold">{mobileHistory ? 'Conversas' : 'Otto'}</p>
            </div>
            <div className="hidden md:block flex-1" />
            {!mobileHistory && (
              <>
                <button type="button" onClick={() => setMobileHistory(true)} aria-label="Conversas" className="md:hidden w-10 h-10 flex items-center justify-center rounded-full hover:bg-surface-2 text-muted-foreground"><History size={19} /></button>
                <button type="button" onClick={() => { newConversation(); inputRef.current?.focus() }} aria-label="Nova conversa" className="md:hidden w-10 h-10 flex items-center justify-center rounded-full hover:bg-surface-2 text-muted-foreground"><Plus size={20} /></button>
              </>
            )}
            <button type="button" onClick={onClose} aria-label="Fechar" className="hidden md:flex w-10 h-10 items-center justify-center rounded-full hover:bg-surface-2 text-muted-foreground"><X size={20} /></button>
          </header>

          {mobileHistory ? (
            <div className="flex-1 min-h-0 md:hidden">
              <ConversationList items={conversations} current={conversationId}
                onPick={id => { loadConversation(id); setMobileHistory(false) }}
                onNew={() => { newConversation(); setMobileHistory(false) }} onDelete={removeConversation} />
            </div>
          ) : (
            <>
              <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
                <div className="max-w-[720px] mx-auto px-4 md:px-8 py-6 space-y-6">
                  {messages.length === 0 && (
                    <div className="pt-6 md:pt-14 text-center">
                      <div className="flex justify-center"><OttoMark size={56} /></div>
                      <h2 className="mt-5 text-title md:text-display font-extrabold tracking-tight">Oi{first ? `, ${first}` : ''}. Como posso ajudar?</h2>
                      <p className="mt-2 text-body text-muted-foreground">Peça por texto ou mande um áudio. Eu consulto e faço por você no Hub.</p>
                      <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-2 text-left">
                        {SUGGESTIONS[user.kind].map(s => (
                          <button key={s} type="button" onClick={() => send(s)} className="px-4 py-3 rounded-2xl bg-surface shadow-card text-body text-foreground hover:bg-surface-2 transition-colors">
                            {s}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {messages.map(m => <Message key={m.id} msg={m} onClose={onClose} />)}
                </div>
              </div>

              {/* escrever / gravar */}
              <div className="shrink-0 px-3 md:px-8 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:pb-6">
                <div className="max-w-[720px] mx-auto">
                  {(recorder.error) && <p className="mb-2 px-2 text-caption text-danger">{recorder.error}</p>}
                  {recorder.recording ? (
                    <div className="flex items-center gap-3 h-14 pl-4 pr-2 rounded-[28px] bg-surface shadow-card">
                      <span className="w-2.5 h-2.5 rounded-full bg-danger animate-pulse shrink-0" />
                      <span className="text-body tabular-nums w-10 shrink-0">{mm}:{ss}</span>
                      <div className="flex-1 flex items-center gap-[3px] h-8 overflow-hidden">
                        {Array.from({ length: 28 }).map((_, i) => (
                          <span key={i} className="w-[3px] rounded-full bg-ink/70 transition-all duration-100"
                            style={{ height: `${Math.max(12, Math.min(100, recorder.level * 100 * (0.45 + 0.55 * Math.abs(Math.sin(i * 1.7 + recorder.seconds)))))}%` }} />
                        ))}
                      </div>
                      <button type="button" onClick={recorder.cancel} aria-label="Cancelar áudio" className="w-10 h-10 rounded-full flex items-center justify-center text-muted-foreground hover:bg-surface-2"><X size={18} /></button>
                      <button type="button" onClick={recorder.stop} aria-label="Enviar áudio" className="w-10 h-10 rounded-full bg-ink text-on-ink flex items-center justify-center"><ArrowUp size={18} /></button>
                    </div>
                  ) : (
                    <div className="flex items-end gap-2 pl-4 pr-2 py-2 rounded-[28px] bg-surface shadow-card focus-within:ring-1 focus-within:ring-ink/30">
                      <textarea
                        ref={inputRef}
                        rows={1}
                        value={input}
                        onChange={e => { setInput(e.target.value); e.target.style.height = 'auto'; e.target.style.height = `${Math.min(e.target.scrollHeight, 160)}px` }}
                        onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send() } }}
                        placeholder={transcribing ? 'Transcrevendo o áudio…' : 'Pergunte ou peça algo ao Otto'}
                        disabled={transcribing}
                        className="flex-1 resize-none bg-transparent border-0 !shadow-none !ring-0 !outline-none py-2 px-0 text-body placeholder:text-muted-foreground max-h-40"
                      />
                      {sending ? (
                        <button type="button" onClick={stop} aria-label="Parar" className="w-10 h-10 rounded-full bg-ink text-on-ink flex items-center justify-center shrink-0"><Square size={14} fill="currentColor" /></button>
                      ) : transcribing ? (
                        <span className="w-10 h-10 flex items-center justify-center shrink-0"><Loader2 size={18} className="animate-spin text-muted-foreground" /></span>
                      ) : input.trim() ? (
                        <button type="button" onClick={() => send()} aria-label="Enviar" className="w-10 h-10 rounded-full bg-ink text-on-ink flex items-center justify-center shrink-0"><ArrowUp size={18} /></button>
                      ) : (
                        <button type="button" onClick={recorder.start} aria-label="Gravar áudio" className="w-10 h-10 rounded-full bg-ink text-on-ink flex items-center justify-center shrink-0"><Mic size={18} /></button>
                      )}
                    </div>
                  )}
                  <p className="hidden md:block mt-2 text-center text-[11px] text-muted-foreground">O Otto pode errar. Confira antes de mexer em dinheiro ou falar com cliente.</p>
                </div>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  )
}
