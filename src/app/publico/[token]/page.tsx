'use client'

import { useEffect, useState, useCallback, useRef } from 'react'
import { useParams } from 'next/navigation'
import {
  Check, X, RefreshCw, Loader2, CalendarDays, ChevronDown, ChevronRight,
  ChevronLeft, List, AlertCircle, Expand, Play, Paperclip, Lock, Edit2,
  CheckSquare, Square, ListTodo, CalendarClock, Megaphone, Users,
} from 'lucide-react'
import { PublicAds, type PublicCampaign } from '@/components/domain/ads/PublicAds'
import { PublicInfluencers, type PublicActivation } from '@/components/domain/influencers/PublicInfluencers'
import { ClientAvatar } from '@/components/domain/ClientAvatar'

interface Post {
  id: string
  title: string
  caption: string | null
  platform: string
  content_type: string | null
  status: string
  scheduled_date: string | null
  scheduled_time: string | null
  published_at: string | null
  media_url: string | null
  media_urls: string[] | null
  cover_url?: string | null
  rejection_reason: string | null
  rejection_images: string[] | null
  caption_edited_by_client: boolean
  created_at: string
  original_scheduled_date?: string | null
}

interface ClientInfo { id: string; name: string; logo_url?: string | null }

interface CheckItem { id: string; title: string; done: boolean; date?: string | null }
interface ScheduleProject {
  id: string
  title: string
  description: string | null
  status: string
  deadline: string | null
  responsaveis: string[]
  checklist: CheckItem[]
  created_at: string
  updated_at: string
}

function formatDateShort(dateStr: string) {
  const d = new Date(dateStr + 'T12:00:00')
  return d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' })
}

const PROJECT_STATUS_LABEL: Record<string, { label: string; color: string }> = {
  afazer:     { label: 'A fazer',        color: '#6b7280' },
  andamento:  { label: 'Em andamento',   color: '#efefef' },
  aprovacao:  { label: 'Em aprovação',   color: '#f59e0b' },
  concluido:  { label: 'Concluído',      color: '#22c55e' },
}

const PLATFORM_LABEL: Record<string, string> = {
  instagram: 'Instagram', facebook: 'Facebook', linkedin: 'LinkedIn', tiktok: 'TikTok',
  youtube: 'YouTube', twitter: 'Twitter/X', pinterest: 'Pinterest', google_ads: 'Google Ads', email: 'E-mail',
}
const PLATFORM_COLOR: Record<string, string> = {
  instagram: '#e1306c', facebook: '#1877f2', linkedin: '#0a66c2', tiktok: '#69c9d0',
  youtube: '#ff4444', twitter: '#94a3b8', pinterest: '#e60023', google_ads: '#4285f4', email: '#8b5cf6',
}
const STATUS_LABEL: Record<string, { label: string; color: string }> = {
  rascunho:              { label: 'Rascunho',              color: '#6b7280' },
  em_criacao:            { label: 'Em criação',             color: '#f59e0b' },
  aguardando_aprovacao:  { label: 'Aguardando aprovação',   color: '#3b82f6' },
  ajustado:              { label: 'Ajustado — revise novamente', color: '#f97316' },
  aprovado:              { label: 'Aprovado',               color: '#22c55e' },
  agendado:              { label: 'Agendado',               color: '#06b6d4' },
  publicado:             { label: 'Publicado ✓',            color: '#f4f4f5' },
  reprovado:             { label: 'Reprovado',              color: '#ef4444' },
}
const CONTENT_TYPE_LABEL: Record<string, string> = {
  feed: 'Feed/Post', stories: 'Stories', reels: 'Reels', carrossel: 'Carrossel', video: 'Vídeo',
}
function displayTitle(post: Post) {
  const label = post.content_type ? (CONTENT_TYPE_LABEL[post.content_type] ?? post.content_type) : null
  return label ? `${label} — ${post.title}` : post.title
}
const MONTH_NAMES = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro']
const DAY_NAMES = ['D','S','T','Q','Q','S','S']

function formatDateLong(dateStr: string) {
  const d = new Date(dateStr + 'T12:00:00')
  return d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
}

function postMedia(post: Post): string[] {
  if (post.media_urls && post.media_urls.length > 0) return post.media_urls
  if (post.media_url) return [post.media_url]
  return []
}

const VIDEO_EXTS = ['mp4', 'mov', 'webm', 'm4v', 'avi', 'mkv']
function isVideoUrl(url: string): boolean {
  const ext = url.split('?')[0].split('.').pop()?.toLowerCase()
  return !!ext && VIDEO_EXTS.includes(ext)
}
// Fragmento de mídia (#t=0.1) faz o navegador buscar e desenhar o frame de
// 0.1s como still — sem isso o <video> fica com tela preta antes de tocar,
// já que preload="metadata" nem sempre baixa/renderiza o primeiro frame.
function videoPosterSrc(url: string): string {
  return `${url}#t=0.1`
}

// ── Lightbox ─────────────────────────────────────────────────────────────────
// Setas escuras com borda: aparecem em cima de foto branca ou preta
const ARROW = 'absolute top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center rounded-full bg-black/60 hover:bg-black/80 border border-white/25 shadow-lg backdrop-blur-sm text-white transition-colors z-10'

function Dots({ count, current, small }: { count: number; current: number; small?: boolean }) {
  if (count > 12) return <span className="text-[11px] text-white/85">{current + 1} / {count}</span>
  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <span key={i} className={`h-1.5 rounded-full transition-all ${i === current ? (small ? 'w-3.5' : 'w-4') + ' bg-white' : 'w-1.5 bg-white/40'}`} />
      ))}
    </>
  )
}

function Lightbox({ images, index, onIndexChange, onClose }: { images: string[]; index: number; onIndexChange: (i: number) => void; onClose: () => void }) {
  const n = images.length
  const go = (d: number) => onIndexChange((index + d + n) % n)
  // Arrasta pro lado (dedo ou mouse) pra passar; o clique que termina um arrasto não fecha
  const start = useRef<{ x: number; y: number } | null>(null)
  const swiped = useRef(false)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      else if (n > 1 && e.key === 'ArrowLeft') onIndexChange((index - 1 + n) % n)
      else if (n > 1 && e.key === 'ArrowRight') onIndexChange((index + 1) % n)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [index, n, onClose, onIndexChange])

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/95 flex items-center justify-center touch-pan-y select-none"
      onPointerDown={e => { start.current = { x: e.clientX, y: e.clientY }; swiped.current = false }}
      onPointerUp={e => {
        const s = start.current
        start.current = null
        if (!s || n < 2) return
        const dx = e.clientX - s.x
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(e.clientY - s.y)) { swiped.current = true; go(dx > 0 ? -1 : 1) }
      }}
      onClick={() => { if (swiped.current) { swiped.current = false; return } onClose() }}
    >
      <button
        onClick={e => { e.stopPropagation(); onClose() }}
        className="absolute top-[calc(1rem+env(safe-area-inset-top))] right-4 w-9 h-9 flex items-center justify-center rounded-full bg-black/60 border border-white/25 text-white hover:bg-black/80 transition-colors z-10"
      >
        <X size={18} />
      </button>

      {n > 1 && (
        <>
          <button onClick={e => { e.stopPropagation(); go(-1) }} className={`${ARROW} left-2`} aria-label="Anterior">
            <ChevronLeft size={20} />
          </button>
          <button onClick={e => { e.stopPropagation(); go(1) }} className={`${ARROW} right-2`} aria-label="Próxima">
            <ChevronRight size={20} />
          </button>
          <div className="absolute bottom-[calc(1.5rem+env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 flex items-center gap-1.5 bg-black/60 border border-white/15 px-2.5 py-1.5 rounded-full z-10 pointer-events-none">
            <Dots count={n} current={index} />
          </div>
        </>
      )}

      {isVideoUrl(images[index]) ? (
        <video
          key={images[index]}
          src={images[index]}
          controls
          autoPlay
          className="max-w-full max-h-full"
          onClick={e => e.stopPropagation()}
        />
      ) : (
        <img
          src={images[index]}
          alt=""
          draggable={false}
          className="max-w-full max-h-full object-contain"
          onClick={e => e.stopPropagation()}
        />
      )}
    </div>
  )
}

// Carrossel no card: arrasta pro lado pra passar (rolagem com encaixe), setas no computador,
// bolinhas embaixo; tocar abre em tela cheia na imagem que está aparecendo.
function MediaCarousel({ media, title, coverUrl, onOpen }: { media: string[]; title: string; coverUrl: string | null; onOpen: (i: number) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const [current, setCurrent] = useState(0)
  const n = media.length
  const goTo = (i: number) => {
    const el = ref.current
    if (el) el.scrollTo({ left: el.clientWidth * Math.max(0, Math.min(n - 1, i)), behavior: 'smooth' })
  }

  return (
    <div className="relative w-full aspect-[4/5] bg-[#0d0d0d] group">
      <div
        ref={ref}
        onScroll={e => setCurrent(Math.round(e.currentTarget.scrollLeft / Math.max(1, e.currentTarget.clientWidth)))}
        className="flex w-full h-full overflow-x-auto snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {media.map((url, i) => (
          <button key={i} onClick={() => onOpen(i)} className="relative shrink-0 w-full h-full snap-center block">
            {isVideoUrl(url) ? (
              <>
                <video src={coverUrl && i === 0 ? url : videoPosterSrc(url)} poster={i === 0 ? coverUrl ?? undefined : undefined} className="w-full h-full object-cover" muted playsInline preload="metadata" />
                <div className="absolute inset-0 bg-black/25 flex items-center justify-center">
                  <div className="w-12 h-12 rounded-full bg-black/60 flex items-center justify-center">
                    <Play size={20} className="text-white ml-0.5" fill="white" />
                  </div>
                </div>
              </>
            ) : (
              <img src={url} alt={i === 0 ? title : ''} draggable={false} loading={i === 0 ? undefined : 'lazy'} className="w-full h-full object-cover" />
            )}
          </button>
        ))}
      </div>

      {n > 1 && (
        <>
          {current > 0 && (
            <button onClick={() => goTo(current - 1)} className={`${ARROW} left-2 !w-8 !h-8 !hidden sm:!flex`} aria-label="Anterior">
              <ChevronLeft size={16} />
            </button>
          )}
          {current < n - 1 && (
            <button onClick={() => goTo(current + 1)} className={`${ARROW} right-2 !w-8 !h-8 !hidden sm:!flex`} aria-label="Próxima">
              <ChevronRight size={16} />
            </button>
          )}
          <span className="absolute top-2 right-2 bg-black/70 border border-white/15 text-[11px] text-white px-2 py-0.5 rounded-full pointer-events-none">
            {current + 1}/{n}
          </span>
          <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex items-center gap-1 bg-black/55 px-2 py-1 rounded-full pointer-events-none">
            <Dots count={n} current={current} small />
          </div>
        </>
      )}
      {n === 1 && !isVideoUrl(media[0]) && (
        <div className="absolute top-2 right-2 w-8 h-8 rounded-full bg-black/55 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
          <Expand size={14} className="text-white" />
        </div>
      )}
    </div>
  )
}

// ── upload de prints (cliente anexa direto do link público) ──────────────────
async function uploadImage(file: File): Promise<string | null> {
  try {
    const contentType = file.type || 'image/jpeg'
    const presignRes = await fetch('/api/upload', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename: file.name, contentType }),
    })
    const presign = await presignRes.json()
    if (!presignRes.ok) return null
    const putRes = await fetch(presign.uploadUrl, { method: 'PUT', headers: { 'Content-Type': contentType }, body: file })
    return putRes.ok ? presign.publicUrl : null
  } catch {
    return null
  }
}

// ── RejectModal ──────────────────────────────────────────────────────────────
function RejectModal({ onConfirm, onClose, saving }: { onConfirm: (reason: string, images: string[]) => void; onClose: () => void; saving: boolean }) {
  const [reason, setReason] = useState('')
  const [images, setImages] = useState<string[]>([])
  const [uploading, setUploading] = useState(false)

  async function handleFiles(files: FileList) {
    setUploading(true)
    const uploaded: string[] = []
    for (const file of Array.from(files).slice(0, 6 - images.length)) {
      const url = await uploadImage(file)
      if (url) uploaded.push(url)
    }
    if (uploaded.length) setImages(imgs => [...imgs, ...uploaded])
    setUploading(false)
  }

  return (
    <div className="fixed inset-0 z-[70] bg-black/70 flex items-end sm:items-center justify-center" onClick={onClose}>
      <div className="bg-[#161616] border border-[#262626] rounded-t-2xl sm:rounded-2xl w-full sm:max-w-sm p-5 space-y-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))]" onClick={e => e.stopPropagation()}>
        <div className="flex items-center gap-2">
          <AlertCircle size={16} className="text-[#ef4444]" />
          <h3 className="text-sm font-semibold text-white">Por que está reprovando?</h3>
        </div>
        <p className="text-xs text-[#7a7a7a]">Conta pra gente o que precisa mudar — assim já ajustamos certinho.</p>
        <textarea
          value={reason}
          onChange={e => setReason(e.target.value)}
          rows={4}
          autoFocus
          placeholder="Ex: trocar a foto, mudar o texto da legenda, cor não combina..."
          className="w-full bg-[#0d0d0d] border border-[#262626] rounded-lg px-3 py-2.5 text-sm text-white placeholder:text-[#5a5a5a] focus:outline-none focus:border-[#ef4444] transition-colors resize-none"
        />

        <div className="space-y-2">
          <label className="flex items-center gap-2 text-xs text-[#9ca3af] cursor-pointer w-fit hover:text-white transition-colors">
            <input type="file" accept="image/*" multiple className="hidden"
              onChange={e => { if (e.target.files?.length) { handleFiles(e.target.files); e.target.value = '' } }} />
            <Paperclip size={13} />
            {uploading ? 'Enviando print...' : 'Anexar print (opcional)'}
          </label>
          {images.length > 0 && (
            <div className="flex gap-1.5 flex-wrap">
              {images.map((url, i) => (
                <div key={i} className="relative w-14 h-14 rounded-lg overflow-hidden border border-[#2a2a2a] shrink-0">
                  <img src={url} alt="" className="w-full h-full object-cover" />
                  <button onClick={() => setImages(imgs => imgs.filter((_, idx) => idx !== i))}
                    className="absolute top-0.5 right-0.5 bg-black/70 hover:bg-[#ef4444]/80 text-white rounded-full w-4 h-4 flex items-center justify-center">
                    <X size={8} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex gap-2 pt-1">
          <button onClick={onClose} className="flex-1 border border-[#2a2a2a] text-white text-sm py-2.5 rounded-xl hover:bg-[#1f1f1f] transition-colors">
            Cancelar
          </button>
          <button
            onClick={() => reason.trim() && onConfirm(reason.trim(), images)}
            disabled={!reason.trim() || saving || uploading}
            className="flex-1 bg-[#ef4444] hover:bg-[#dc2626] text-white text-sm py-2.5 rounded-xl transition-colors disabled:opacity-40 font-medium"
          >
            {saving ? 'Enviando...' : 'Reprovar'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── PostCard ─────────────────────────────────────────────────────────────────
function PostCard({ post, onApprove, onReject, onCaptionSave, acting, canReview }: {
  post: Post
  onApprove: (id: string) => void
  onReject: (id: string) => void
  onCaptionSave: (id: string, caption: string) => Promise<void>
  acting: boolean
  canReview: boolean
}) {
  const media = postMedia(post)
  const st = STATUS_LABEL[post.status] ?? { label: post.status, color: '#6b7280' }
  const canAct = canReview && post.status !== 'publicado'
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null)
  const [rejectionLightboxIndex, setRejectionLightboxIndex] = useState<number | null>(null)
  const [editingCaption, setEditingCaption] = useState(false)
  const [captionDraft, setCaptionDraft] = useState(post.caption ?? '')
  const [savingCaption, setSavingCaption] = useState(false)

  function startEditingCaption() {
    setCaptionDraft(post.caption ?? '')
    setEditingCaption(true)
  }

  async function saveCaption() {
    setSavingCaption(true)
    await onCaptionSave(post.id, captionDraft.trim())
    setSavingCaption(false)
    setEditingCaption(false)
  }

  return (
    <div className="bg-[#161616] border border-[#262626] rounded-2xl overflow-hidden">
      {media.length > 0 && (
        <MediaCarousel media={media} title={post.title} coverUrl={post.cover_url ?? null} onOpen={setLightboxIndex} />
      )}
      <div className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-xs font-medium" style={{ color: PLATFORM_COLOR[post.platform] ?? '#9ca3af' }}>
            <span className="w-1.5 h-1.5 rounded-full" style={{ background: PLATFORM_COLOR[post.platform] ?? '#9ca3af' }} />
            {PLATFORM_LABEL[post.platform] ?? post.platform}
          </span>
          <span className="text-[11px] font-medium px-2 py-0.5 rounded-full" style={{ background: st.color + '20', color: st.color }}>
            {st.label}
          </span>
        </div>

        <p className="text-base font-semibold leading-snug">{displayTitle(post)}</p>

        {editingCaption ? (
          <div className="space-y-2">
            <textarea
              value={captionDraft}
              onChange={e => setCaptionDraft(e.target.value)}
              rows={4}
              autoFocus
              className="w-full bg-[#0d0d0d] border border-[#efefef] rounded-lg px-3 py-2.5 text-sm text-[#e5e5e5] focus:outline-none resize-none"
            />
            <div className="flex gap-2">
              <button
                onClick={() => { setCaptionDraft(post.caption ?? ''); setEditingCaption(false) }}
                disabled={savingCaption}
                className="flex-1 border border-[#2a2a2a] text-white text-xs py-2 rounded-lg hover:bg-[#1f1f1f] transition-colors disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                onClick={saveCaption}
                disabled={savingCaption || !captionDraft.trim()}
                className="flex-1 bg-[#efefef] hover:bg-[#d9d9d9] text-[#111111] text-xs py-2 rounded-lg transition-colors disabled:opacity-50 font-medium"
              >
                {savingCaption ? 'Salvando...' : 'Salvar legenda'}
              </button>
            </div>
          </div>
        ) : (
          post.caption && (
            <div>
              <p className="text-sm text-[#b3b3b3] leading-relaxed whitespace-pre-wrap">{post.caption}</p>
              {canAct && (
                <button
                  onClick={startEditingCaption}
                  className="mt-1.5 flex items-center gap-1 text-[11px] text-[#efefef] hover:text-[#efefef] transition-colors"
                >
                  <Edit2 size={11} /> Editar legenda
                </button>
              )}
              {post.caption_edited_by_client && (
                <p className="mt-1.5 flex items-center gap-1 text-[11px] text-[#efefef]">
                  <Check size={11} /> Legenda ajustada por você
                </p>
              )}
            </div>
          )
        )}

        {post.scheduled_date && (
          <p className="text-xs text-[#7a7a7a] flex items-center gap-1.5">
            <CalendarDays size={12} />
            {formatDateLong(post.scheduled_date)}{post.scheduled_time && ` às ${post.scheduled_time.slice(0, 5)}`}
          </p>
        )}
        {post.original_scheduled_date && post.original_scheduled_date !== post.scheduled_date && (
          <p className="text-[11px] text-[#f59e0b] flex items-center gap-1.5">
            <CalendarDays size={11} /> Reagendado · estava previsto para {formatDateLong(post.original_scheduled_date)}
          </p>
        )}

        {/* Passou da data e ainda espera a aprovação do cliente: atraso do cliente */}
        {post.scheduled_date && (post.status === 'aguardando_aprovacao' || post.status === 'ajustado') && (() => {
          const now = new Date()
          const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
          const [y, m, d] = (post.original_scheduled_date ?? post.scheduled_date).split('-').map(Number)
          const days = Math.round((today - Date.UTC(y, m - 1, d)) / 86_400_000)
          if (days <= 0) return null
          return (
            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#ef4444] bg-[#ef4444]/10 border border-[#ef4444]/30 rounded-full px-2.5 py-1">
              <AlertCircle size={11} /> Atrasado há {days} {days === 1 ? 'dia' : 'dias'}, aguardando sua aprovação
            </p>
          )
        })()}

        {(post.status === 'reprovado' || post.status === 'ajustado') && post.rejection_reason && (() => {
          const isAdjusted = post.status === 'ajustado'
          const tone = isAdjusted ? '#f97316' : '#ef4444'
          return (
            <div className="rounded-lg p-2.5 space-y-2" style={{ background: tone + '1a', border: `1px solid ${tone}33` }}>
              <p className="text-[10px] font-medium uppercase tracking-wider mb-0.5" style={{ color: tone }}>
                {isAdjusted ? 'Já ajustamos — o que você pediu' : 'Seu motivo'}
              </p>
              <p className="text-xs text-[#e5e5e5] whitespace-pre-wrap">{post.rejection_reason}</p>
              {(post.rejection_images?.length ?? 0) > 0 && (
                <div className="flex gap-1.5 flex-wrap pt-0.5">
                  {post.rejection_images!.map((url, i) => (
                    <button key={i} onClick={() => setRejectionLightboxIndex(i)}
                      className="w-12 h-12 rounded-lg overflow-hidden shrink-0 hover:opacity-80 transition-opacity" style={{ border: `1px solid ${tone}40` }}>
                      <img src={url} alt="" className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )
        })()}

        {canAct && (
          <div className="flex gap-2 pt-1">
            <button
              onClick={() => onApprove(post.id)}
              disabled={acting}
              className={`flex-1 flex items-center justify-center gap-1.5 text-sm font-medium py-2.5 rounded-xl transition-colors disabled:opacity-50 ${
                post.status === 'aprovado'
                  ? 'bg-[#22c55e] text-white'
                  : 'bg-[#22c55e]/10 text-[#22c55e] hover:bg-[#22c55e]/20 border border-[#22c55e]/25'
              }`}
            >
              <Check size={15} /> {post.status === 'aprovado' ? 'Aprovado' : 'Aprovar'}
            </button>
            <button
              onClick={() => onReject(post.id)}
              disabled={acting}
              className={`flex-1 flex items-center justify-center gap-1.5 text-sm font-medium py-2.5 rounded-xl transition-colors disabled:opacity-50 ${
                post.status === 'reprovado'
                  ? 'bg-[#ef4444] text-white'
                  : 'bg-[#ef4444]/10 text-[#ef4444] hover:bg-[#ef4444]/20 border border-[#ef4444]/25'
              }`}
            >
              <X size={15} /> {post.status === 'reprovado' ? 'Reprovado' : 'Reprovar'}
            </button>
          </div>
        )}
      </div>

      {lightboxIndex !== null && (
        <Lightbox images={media} index={lightboxIndex} onIndexChange={setLightboxIndex} onClose={() => setLightboxIndex(null)} />
      )}
      {rejectionLightboxIndex !== null && post.rejection_images && (
        <Lightbox images={post.rejection_images} index={rejectionLightboxIndex} onIndexChange={setRejectionLightboxIndex} onClose={() => setRejectionLightboxIndex(null)} />
      )}
    </div>
  )
}

// ── CalendarView ─────────────────────────────────────────────────────────────
function CalendarView({ posts, onApprove, onReject, onCaptionSave, actingId, canReview }: {
  posts: Post[]
  onApprove: (id: string) => void
  onReject: (id: string) => void
  onCaptionSave: (id: string, caption: string) => Promise<void>
  actingId: string | null
  canReview: boolean
}) {
  const now = new Date()
  const [year, setYear] = useState(now.getFullYear())
  const [month, setMonth] = useState(now.getMonth())
  const [selectedDay, setSelectedDay] = useState<number | null>(now.getMonth() === month && now.getFullYear() === year ? now.getDate() : null)

  const firstDay = new Date(year, month, 1).getDay()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`

  const byDay: Record<number, Post[]> = {}
  for (const post of posts) {
    if (!post.scheduled_date) continue
    const [y, m, d] = post.scheduled_date.split('-').map(Number)
    if (y === year && m - 1 === month) {
      if (!byDay[d]) byDay[d] = []
      byDay[d].push(post)
    }
  }

  // Registro no dia original dos posts reagendados
  const ghostByDay: Record<number, Post[]> = {}
  for (const post of posts) {
    const o = post.original_scheduled_date
    if (!o || o === post.scheduled_date) continue
    const [y, m, d] = o.split('-').map(Number)
    if (y === year && m - 1 === month) (ghostByDay[d] ??= []).push(post)
  }

  const cells: (number | null)[] = [...Array(firstDay).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)]
  while (cells.length % 7 !== 0) cells.push(null)

  function prevMonth() {
    setSelectedDay(null)
    if (month === 0) { setYear(y => y - 1); setMonth(11) } else setMonth(m => m - 1)
  }
  function nextMonth() {
    setSelectedDay(null)
    if (month === 11) { setYear(y => y + 1); setMonth(0) } else setMonth(m => m + 1)
  }

  const selectedPosts = selectedDay ? (byDay[selectedDay] ?? []) : []
  const selectedGhosts = selectedDay ? (ghostByDay[selectedDay] ?? []) : []

  return (
    <div className="space-y-4">
      <div className="bg-[#161616] border border-[#262626] rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between px-3 py-3 border-b border-[#262626]">
          <button onClick={prevMonth} className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-[#222] text-[#9ca3af] hover:text-white transition-colors">
            <ChevronLeft size={16} />
          </button>
          <p className="text-sm font-semibold">{MONTH_NAMES[month]} {year}</p>
          <button onClick={nextMonth} className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-[#222] text-[#9ca3af] hover:text-white transition-colors">
            <ChevronRight size={16} />
          </button>
        </div>
        <div className="grid grid-cols-7 border-b border-[#1f1f1f]">
          {DAY_NAMES.map((d, i) => (
            <div key={i} className="text-center text-[10px] text-[#6a6a6a] font-medium py-2">{d}</div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {cells.map((day, i) => {
            const dayStr = day ? `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}` : ''
            const isToday = dayStr === todayStr
            const isSelected = day !== null && selectedDay === day
            const dayPosts = day ? (byDay[day] ?? []) : []
            return (
              <button
                key={i}
                disabled={!day}
                onClick={() => setSelectedDay(isSelected ? null : day)}
                className={`min-h-[52px] p-1 flex flex-col items-center gap-0.5 border-b border-r border-[#1a1a1a] transition-colors ${
                  isSelected ? 'bg-[#efefef]/15' : day ? 'hover:bg-[#1c1c1c]' : ''
                }`}
              >
                {day && (
                  <>
                    <span className={`text-[11px] w-5 h-5 flex items-center justify-center rounded-full ${isToday ? 'bg-[#efefef] text-[#111111] font-semibold' : 'text-[#9ca3af]'}`}>
                      {day}
                    </span>
                    <div className="flex gap-0.5 flex-wrap justify-center">
                      {dayPosts.slice(0, 3).map(p => (
                        <span key={p.id} className="w-1.5 h-1.5 rounded-full" style={{ background: (STATUS_LABEL[p.status] ?? STATUS_LABEL.rascunho).color }} />
                      ))}
                      {(ghostByDay[day] ?? []).slice(0, 2).map(p => (
                        <span key={`g-${p.id}`} className="w-1.5 h-1.5 rounded-full border border-[#f59e0b]" />
                      ))}
                    </div>
                  </>
                )}
              </button>
            )
          })}
        </div>
      </div>

      {selectedDay && (
        <div className="space-y-3">
          <p className="text-xs text-[#7a7a7a]">
            {selectedPosts.length === 0 ? (selectedGhosts.length ? `${selectedDay} de ${MONTH_NAMES[month]}` : 'Nenhum post nesse dia') : `${selectedPosts.length} post${selectedPosts.length !== 1 ? 's' : ''} — ${selectedDay} de ${MONTH_NAMES[month]}`}
          </p>
          {selectedGhosts.map(p => (
            <div key={`g-${p.id}`} className="rounded-xl border border-dashed border-[#f59e0b]/40 bg-[#f59e0b]/5 px-4 py-3">
              <p className="text-xs font-semibold text-[#f59e0b] flex items-center gap-1.5"><CalendarDays size={12} /> Post reagendado</p>
              <p className="text-sm mt-1">&ldquo;{p.title}&rdquo; estava previsto para este dia e foi reagendado para {p.scheduled_date ? formatDateLong(p.scheduled_date) : 'outra data'}.</p>
            </div>
          ))}
          {selectedPosts.map(post => (
            <PostCard key={post.id} post={post} onApprove={onApprove} onReject={onReject} onCaptionSave={onCaptionSave} acting={actingId === post.id} canReview={canReview} />
          ))}
        </div>
      )}
    </div>
  )
}

// ── ScheduleProjectCard (cronograma) ────────────────────────────────────────
function ScheduleProjectCard({ project }: { project: ScheduleProject }) {
  const done = project.checklist.filter(i => i.done).length
  const total = project.checklist.length
  const pct = total > 0 ? Math.round((done / total) * 100) : 0

  return (
    <div className="bg-[#161616] border border-[#262626] rounded-2xl p-4 space-y-3">
      <p className="text-sm font-semibold leading-snug">{project.title}</p>

      <p className="text-[10px] text-[#5a5a5a]">Atualizado em {formatDateShort(project.updated_at.split('T')[0])}</p>

      {project.description && (
        <p className="text-xs text-[#9ca3af] leading-relaxed whitespace-pre-wrap">{project.description}</p>
      )}

      {project.deadline && (
        <p className="text-xs text-[#7a7a7a] flex items-center gap-1.5">
          <CalendarClock size={12} />
          Prazo: {formatDateLong(project.deadline)}
        </p>
      )}

      {project.responsaveis.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {project.responsaveis.map(r => (
            <span key={r} className="text-[10px] text-[#efefef] bg-[#efefef]/10 px-2 py-0.5 rounded-full">{r}</span>
          ))}
        </div>
      )}

      {total > 0 && (
        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between text-[11px] text-[#7a7a7a]">
            <span className="flex items-center gap-1.5"><ListTodo size={12} />{done}/{total} concluído{done !== 1 ? 's' : ''}</span>
            <span>{pct}%</span>
          </div>
          <div className="h-1.5 bg-[#262626] rounded-full overflow-hidden">
            <div className="h-full bg-[#efefef] rounded-full transition-all" style={{ width: `${pct}%` }} />
          </div>
          <div className="space-y-1.5 pt-1">
            {[...project.checklist]
              .sort((a, b) => (a.date && b.date) ? a.date.localeCompare(b.date) : a.date ? -1 : b.date ? 1 : 0)
              .map(item => (
                <div key={item.id} className="flex items-center gap-2">
                  {item.done ? <CheckSquare size={14} className="text-[#22c55e] shrink-0" /> : <Square size={14} className="text-[#4a4a4a] shrink-0" />}
                  <span className={`flex-1 text-xs ${item.done ? 'text-[#7a7a7a] line-through' : 'text-[#e5e5e5]'}`}>{item.title}</span>
                  {item.date && (
                    <span className="shrink-0 text-[10px] text-[#7a7a7a]">{formatDateShort(item.date)}</span>
                  )}
                </div>
              ))}
          </div>
        </div>
      )}
    </div>
  )
}

const SCHEDULE_COLUMNS = ['afazer', 'andamento', 'aprovacao', 'concluido']

function ScheduleView({ projects, loading }: { projects: ScheduleProject[]; loading: boolean }) {
  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 size={20} className="animate-spin text-[#efefef]" />
      </div>
    )
  }
  if (projects.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <ListTodo size={26} className="text-[#3a3a3a] mb-3" strokeWidth={1} />
        <p className="text-sm text-[#7a7a7a]">Nenhum projeto no cronograma ainda.</p>
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-3 sm:grid sm:grid-cols-2 sm:gap-3">
      {SCHEDULE_COLUMNS.map(statusKey => {
        const st = PROJECT_STATUS_LABEL[statusKey]
        const colProjects = projects.filter(p => p.status === statusKey)
        return (
          <div key={statusKey} className="bg-[#111111] border border-[#262626] rounded-2xl p-3">
            <div className="flex items-center gap-2 px-1 pb-3">
              <div className="w-2 h-2 rounded-full shrink-0" style={{ background: st.color }} />
              <span className="text-xs font-semibold">{st.label}</span>
              <span className="text-[10px] text-[#7a7a7a] bg-[#1a1a1a] px-1.5 py-0.5 rounded-full">{colProjects.length}</span>
            </div>
            <div className="space-y-3">
              {colProjects.map(p => <ScheduleProjectCard key={p.id} project={p} />)}
              {colProjects.length === 0 && (
                <div className="flex items-center justify-center h-14 text-[11px] text-[#4a4a4a]">Vazio</div>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}

export default function PublicCalendarPage() {
  const params = useParams<{ token?: string; slug?: string }>()
  const token = (params.token ?? params.slug ?? '') as string

  const [client, setClient] = useState<ClientInfo | null>(null)
  const [posts, setPosts] = useState<Post[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [notFound, setNotFound] = useState(false)
  const [actingId, setActingId] = useState<string | null>(null)
  const [showPast, setShowPast] = useState(false)
  const [viewMode, setViewMode] = useState<'lista' | 'calendario'>('lista')
  const [rejectingId, setRejectingId] = useState<string | null>(null)
  const [hiddenCount, setHiddenCount] = useState(0)
  const [canReview, setCanReview] = useState(false)
  const [canViewSchedule, setCanViewSchedule] = useState(false)
  const [activeSection, setActiveSection] = useState<'conteudo' | 'cronograma' | 'anuncios' | 'influenciadores'>('conteudo')
  const [infActs, setInfActs] = useState<PublicActivation[]>([])
  const [ads, setAds] = useState<PublicCampaign[]>([])
  const [adsCanReview, setAdsCanReview] = useState(false)
  const [projects, setProjects] = useState<ScheduleProject[]>([])
  const [loadingProjects, setLoadingProjects] = useState(false)

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true)
    const res = await fetch(`/api/public/content?token=${token}`).catch(() => null)
    if (!res?.ok) { setNotFound(true); setLoading(false); setRefreshing(false); return }
    const data = await res.json()
    setClient(data.client)
    setPosts(Array.isArray(data.posts) ? data.posts : [])
    setHiddenCount(typeof data.hiddenCount === 'number' ? data.hiddenCount : 0)
    setCanReview(data.canReview === true)
    setCanViewSchedule(data.canViewSchedule === true)
    setLoading(false)
    setRefreshing(false)
  }, [token])

  useEffect(() => { load() }, [load])

  // Anúncios (Criativos de Tráfego): a aba só aparece se o cliente tiver alguma campanha liberada
  useEffect(() => {
    fetch(`/api/public/ads?token=${token}`)
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        setAds(data && Array.isArray(data.campaigns) ? data.campaigns : [])
        setAdsCanReview(data?.canReview === true)
      })
      .catch(() => {})
  }, [token])

  // Influenciadores: a aba só aparece quando a OWL envia finalistas para o cliente aprovar
  useEffect(() => {
    fetch(`/api/public/influencers?token=${token}`)
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        const list: PublicActivation[] = data && Array.isArray(data.activations) ? data.activations : []
        setInfActs(list)
        // tem finalista esperando resposta: abre direto na aba
        if (list.some(a => a.finalists.some(f => !f.client_decision))) setActiveSection(s => s === 'conteudo' ? 'influenciadores' : s)
      })
      .catch(() => {})
  }, [token])

  useEffect(() => {
    if (!canViewSchedule) return
    setLoadingProjects(true)
    fetch(`/api/public/projects?token=${token}`)
      .then(r => r.ok ? r.json() : null)
      .then(data => setProjects(data && Array.isArray(data.projects) ? data.projects : []))
      .catch(() => {})
      .finally(() => setLoadingProjects(false))
  }, [canViewSchedule, token])

  async function submitStatus(id: string, status: 'aprovado' | 'reprovado', reason?: string, images?: string[]) {
    setActingId(id)
    const res = await fetch(`/api/public/content/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, status, reason, images }),
    })
    if (res.ok) {
      const updated = await res.json()
      setPosts(ps => ps.map(p => p.id === id ? updated : p))
    }
    setActingId(null)
    setRejectingId(null)
  }

  async function saveCaption(id: string, caption: string) {
    const res = await fetch(`/api/public/content/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, caption }),
    })
    if (res.ok) {
      const updated = await res.json()
      setPosts(ps => ps.map(p => p.id === id ? updated : p))
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0d0d0d]">
        <Loader2 size={22} className="animate-spin text-[#efefef]" />
      </div>
    )
  }

  if (notFound || !client) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#0d0d0d] text-center px-6">
        <p className="text-lg font-semibold text-white">Link inválido</p>
        <p className="text-sm text-[#7a7a7a] mt-1">Esse link de calendário não existe ou não é mais válido.</p>
      </div>
    )
  }

  const todayStr = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}-${String(new Date().getDate()).padStart(2, '0')}`
  const withDate = posts.filter(p => p.scheduled_date)
  const noDate = posts.filter(p => !p.scheduled_date)
  // "Conteúdos já aprovados" = aprovado, agendado ou publicado: saem da lista principal.
  // O resto fica na lista até ser aprovado (o que passou da data aparece como atrasado no card).
  const isPast = (p: typeof posts[number]) => ['aprovado', 'agendado', 'publicado'].includes(p.status)
  const upcoming = [...withDate.filter(p => !isPast(p)), ...noDate]
  const past = withDate.filter(isPast).sort((a, b) => b.scheduled_date!.localeCompare(a.scheduled_date!))

  return (
    <div className="min-h-screen bg-[#0d0d0d] text-white">
      <div className="max-w-2xl mx-auto px-4 pt-[calc(1.5rem+env(safe-area-inset-top))] pb-[calc(2rem+env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-between mb-1">
          <div className="flex items-center gap-3 min-w-0">
            <ClientAvatar name={client.name} logoUrl={client.logo_url} size={48} className="border border-[#262626]" />
            <div className="min-w-0">
              <p className="text-[10px] tracking-[0.25em] text-[#efefef] uppercase font-semibold">Calendário de conteúdo</p>
              <h1 className="text-2xl font-bold tracking-tight mt-0.5 truncate">{client.name}</h1>
            </div>
          </div>
          <button
            onClick={() => load(true)}
            disabled={refreshing}
            className="w-9 h-9 flex items-center justify-center rounded-full bg-[#161616] border border-[#262626] text-[#9ca3af] hover:text-white transition-colors disabled:opacity-50 shrink-0"
            title="Atualizar"
          >
            <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
          </button>
        </div>
        <p className="text-xs text-[#7a7a7a] mb-4">
          {activeSection === 'influenciadores'
            ? 'Veja os perfis que separamos e aprove ou recuse cada um.'
            : activeSection === 'anuncios'
            ? adsCanReview ? 'Veja como cada anúncio vai aparecer e aprove ou peça ajuste.' : 'Veja como cada anúncio vai aparecer.'
            : activeSection === 'cronograma'
            ? 'Acompanhe o andamento dos projetos em produção.'
            : canReview ? 'Acompanhe, aprove ou reprove os posts planejados.' : 'Acompanhe os posts planejados.'}
        </p>

        {(canViewSchedule || ads.length > 0 || infActs.length > 0) && (
          <div className="flex items-center bg-[#161616] border border-[#262626] rounded-xl p-1 gap-1 mb-5 w-fit">
            <button
              onClick={() => setActiveSection('conteudo')}
              className={`flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg transition-colors ${activeSection === 'conteudo' ? 'bg-[#efefef] text-[#111111]' : 'text-[#8a8a8a] hover:text-white'}`}
            >
              Conteúdo
            </button>
            {canViewSchedule && (
            <button
              onClick={() => setActiveSection('cronograma')}
              className={`flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg transition-colors ${activeSection === 'cronograma' ? 'bg-[#efefef] text-[#111111]' : 'text-[#8a8a8a] hover:text-white'}`}
            >
              <ListTodo size={13} /> Cronograma
            </button>
            )}
            {ads.length > 0 && (
            <button
              onClick={() => setActiveSection('anuncios')}
              className={`flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg transition-colors ${activeSection === 'anuncios' ? 'bg-[#efefef] text-[#111111]' : 'text-[#8a8a8a] hover:text-white'}`}
            >
              <Megaphone size={13} /> Anúncios
            </button>
            )}
            {infActs.length > 0 && (
            <button
              onClick={() => setActiveSection('influenciadores')}
              className={`flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg transition-colors ${activeSection === 'influenciadores' ? 'bg-[#efefef] text-[#111111]' : 'text-[#8a8a8a] hover:text-white'}`}
            >
              <Users size={13} /> Influenciadores
              {infActs.some(a => a.finalists.some(f => !f.client_decision)) && <span className="w-1.5 h-1.5 rounded-full bg-[#f59e0b]" />}
            </button>
            )}
          </div>
        )}

        {activeSection === 'influenciadores' ? (
          <PublicInfluencers token={token} activations={infActs}
            onUpdated={f => setInfActs(list => list.map(a => ({ ...a, finalists: a.finalists.map(x => x.id === f.id ? { ...x, ...f } : x) })))} />
        ) : activeSection === 'anuncios' ? (
          <PublicAds
            token={token}
            clientName={client.name}
            logoUrl={client.logo_url}
            campaigns={ads}
            canReview={adsCanReview}
            onUpdated={cr => setAds(list => list.map(c => ({ ...c, creatives: c.creatives.map(x => x.id === cr.id ? { ...x, ...cr } : x) })))}
          />
        ) : activeSection === 'cronograma' ? (
          <ScheduleView projects={projects} loading={loadingProjects} />
        ) : (
        <>
        <div className="flex items-center bg-[#161616] border border-[#262626] rounded-xl p-1 gap-1 mb-5 w-fit">
          <button
            onClick={() => setViewMode('lista')}
            className={`flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg transition-colors ${viewMode === 'lista' ? 'bg-[#2a2a2a] text-white' : 'text-[#8a8a8a] hover:text-white'}`}
          >
            <List size={13} /> Lista
          </button>
          <button
            onClick={() => setViewMode('calendario')}
            className={`flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg transition-colors ${viewMode === 'calendario' ? 'bg-[#2a2a2a] text-white' : 'text-[#8a8a8a] hover:text-white'}`}
          >
            <CalendarDays size={13} /> Calendário
          </button>
        </div>

        {hiddenCount > 0 && (
          <div className="flex items-center gap-2 text-xs text-[#7a7a7a] bg-[#161616] border border-[#262626] rounded-lg px-3 py-2 mb-4">
            <Lock size={12} className="shrink-0" />
            {hiddenCount} conteúdo{hiddenCount !== 1 ? 's' : ''} do mês que vem ainda não liberado{hiddenCount !== 1 ? 's' : ''} — aparece{hiddenCount !== 1 ? 'm' : ''} automaticamente perto do fim do mês.
          </div>
        )}

        {upcoming.length === 0 && past.length === 0 && (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <CalendarDays size={26} className="text-[#3a3a3a] mb-3" strokeWidth={1} />
            <p className="text-sm text-[#7a7a7a]">Nenhum conteúdo planejado ainda.</p>
          </div>
        )}

        {viewMode === 'calendario' ? (
          (upcoming.length > 0 || past.length > 0) && (
            <CalendarView
              posts={posts}
              onApprove={id => submitStatus(id, 'aprovado')}
              onReject={id => setRejectingId(id)}
              onCaptionSave={saveCaption}
              actingId={actingId}
              canReview={canReview}
            />
          )
        ) : (
          <>
            {upcoming.length > 0 && (
              <div className="space-y-3">
                {upcoming.map(post => (
                  <PostCard
                    key={post.id}
                    post={post}
                    onApprove={id => submitStatus(id, 'aprovado')}
                    onReject={id => setRejectingId(id)}
                    onCaptionSave={saveCaption}
                    acting={actingId === post.id}
                    canReview={canReview}
                  />
                ))}
              </div>
            )}

            {past.length > 0 && (
              <div className="mt-6 space-y-3">
                <button
                  onClick={() => setShowPast(v => !v)}
                  className="flex items-center gap-1.5 text-xs text-[#7a7a7a] hover:text-white transition-colors"
                >
                  {showPast ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                  Conteúdos já aprovados ({past.length})
                </button>
                {showPast && (
                  <div className="space-y-3 opacity-80">
                    {past.map(post => (
                      <PostCard
                        key={post.id}
                        post={post}
                        onApprove={id => submitStatus(id, 'aprovado')}
                        onReject={id => setRejectingId(id)}
                        onCaptionSave={saveCaption}
                        acting={actingId === post.id}
                        canReview={canReview}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}
        </>
        )}

        <p className="text-center text-[10px] text-[#4a4a4a] mt-10">OWL Hub</p>
      </div>

      {rejectingId && (
        <RejectModal
          saving={actingId === rejectingId}
          onClose={() => setRejectingId(null)}
          onConfirm={(reason, images) => submitStatus(rejectingId, 'reprovado', reason, images)}
        />
      )}
    </div>
  )
}
