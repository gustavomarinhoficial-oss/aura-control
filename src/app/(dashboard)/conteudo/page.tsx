'use client'

import { useEffect, useState, useCallback, useRef, useSyncExternalStore } from 'react'
import { useRouter } from 'next/navigation'
import {
  Plus, X, ChevronLeft, ChevronRight, ChevronDown, List, CalendarDays,
  Trash2, BarChart2, TrendingUp, ImageIcon, Share2, Copy, Check, RefreshCw,
  Download, Play, ExternalLink, Link2, Sparkles, ShieldCheck, ShieldOff, Search,
} from 'lucide-react'
import { formatDate } from '@/lib/utils/format'
import { useRole } from '@/lib/hooks/useRole'
import { VideoPackageCounter } from '@/components/domain/conteudo/VideoPackageCounter'
import { effectiveUnlockedMonth, nextMonthStr } from '@/lib/utils/contentUnlock'
import {
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer,
  BarChart, Bar, CartesianGrid,
} from 'recharts'

// â"€â"€ tipos â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€
interface Client { id: string; name: string; status: string; content_unlocked_month?: string | null; monthly_content_quota?: number | null; project_sharing_enabled?: boolean; content_approval_enabled?: boolean; priority?: number | null }

interface ContentPost {
  id: string
  client_id: string | null
  title: string
  caption: string | null
  platform: string
  content_type: string | null
  status: string
  scheduled_date: string | null
  scheduled_time: string | null
  published_at: string | null
  post_link: string | null
  responsible: string | null
  result: Record<string, number>
  notes: string | null
  media_url: string | null
  media_urls: string[] | null
  cover_url?: string | null
  rejection_reason: string | null
  rejection_images: string[] | null
  internal_note?: string | null
  caption_edited_by_client: boolean
  created_at: string
  clients?: { id: string; name: string } | null
  original_scheduled_date?: string | null
  reschedule_reason?: string | null
}

// â"€â"€ constantes â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€
const PLATFORMS = [
  { key: 'instagram',  label: 'Instagram',   color: '#e1306c' },
  { key: 'facebook',   label: 'Facebook',    color: '#1877f2' },
  { key: 'linkedin',   label: 'LinkedIn',    color: '#0a66c2' },
  { key: 'tiktok',     label: 'TikTok',      color: '#69c9d0' },
  { key: 'youtube',    label: 'YouTube',     color: '#ff4444' },
  { key: 'twitter',    label: 'Twitter/X',   color: '#94a3b8' },
  { key: 'pinterest',  label: 'Pinterest',   color: '#e60023' },
  { key: 'google_ads', label: 'Google Ads',  color: '#4285f4' },
  { key: 'email',      label: 'E-mail',      color: '#8b5cf6' },
]

const CONTENT_TYPES = [
  { key: 'feed',      label: 'Feed/Post' },
  { key: 'stories',   label: 'Stories' },
  { key: 'reels',     label: 'Reels' },
  { key: 'carrossel', label: 'Carrossel' },
  { key: 'video',     label: 'Vídeo' },
]

const STATUSES = [
  { key: 'rascunho',              label: 'Rascunho',              color: '#6b7280' },
  { key: 'em_criacao',            label: 'Em criação',            color: '#f59e0b' },
  { key: 'aguardando_interna',    label: 'Aprovação interna',     color: '#a855f7' },
  { key: 'aguardando_aprovacao',  label: 'Aguardando aprovação',  color: '#3b82f6' },
  { key: 'ajustado',              label: 'Ajustado',              color: '#f97316' },
  { key: 'aprovado',              label: 'Aprovado',              color: '#22c55e' },
  { key: 'agendado',              label: 'Agendado',              color: '#06b6d4' },
  // Publicado em branco (não verde) para não confundir com Aprovado
  { key: 'publicado',             label: 'Publicado ✓',           color: '#f4f4f5' },
  { key: 'reprovado',             label: 'Reprovado',             color: '#ef4444' },
]

const PARTNERS = ['Gustavo', 'Thomas', 'Gabriel', 'Julia', 'Mariana']

type ResultField = { key: string; label: string }
const RESULT_FIELDS: Record<string, ResultField[]> = {
  instagram:  [
    { key: 'curtidas', label: 'Curtidas' }, { key: 'comentarios', label: 'Comentários' },
    { key: 'compartilhamentos', label: 'Compartilhamentos' }, { key: 'alcance', label: 'Alcance' },
    { key: 'impressoes', label: 'Impressões' }, { key: 'salvamentos', label: 'Salvamentos' },
  ],
  facebook:   [
    { key: 'curtidas', label: 'Curtidas' }, { key: 'comentarios', label: 'Comentários' },
    { key: 'compartilhamentos', label: 'Compartilhamentos' }, { key: 'alcance', label: 'Alcance' },
    { key: 'impressoes', label: 'Impressões' }, { key: 'cliques', label: 'Cliques' },
  ],
  linkedin:   [
    { key: 'curtidas', label: 'Curtidas' }, { key: 'comentarios', label: 'Comentários' },
    { key: 'compartilhamentos', label: 'Compartilhamentos' }, { key: 'visualizacoes', label: 'Visualizações' },
    { key: 'cliques', label: 'Cliques' },
  ],
  tiktok:     [
    { key: 'curtidas', label: 'Curtidas' }, { key: 'comentarios', label: 'Comentários' },
    { key: 'compartilhamentos', label: 'Compartilhamentos' }, { key: 'visualizacoes', label: 'Visualizações' },
    { key: 'salvamentos', label: 'Salvamentos' },
  ],
  youtube:    [
    { key: 'visualizacoes', label: 'Visualizações' }, { key: 'curtidas', label: 'Curtidas' },
    { key: 'comentarios', label: 'Comentários' }, { key: 'inscritos_ganhos', label: 'Inscritos ganhos' },
    { key: 'tempo_assistido', label: 'Tempo assistido (min)' },
  ],
  twitter:    [
    { key: 'curtidas', label: 'Curtidas' }, { key: 'retweets', label: 'Retweets' },
    { key: 'respostas', label: 'Respostas' }, { key: 'impressoes', label: 'Impressões' },
    { key: 'cliques', label: 'Cliques' },
  ],
  pinterest:  [
    { key: 'salvamentos', label: 'Salvamentos' }, { key: 'cliques', label: 'Cliques' },
    { key: 'impressoes', label: 'Impressões' },
  ],
  google_ads: [
    { key: 'cliques', label: 'Cliques' }, { key: 'impressoes', label: 'Impressões' },
    { key: 'conversoes', label: 'Conversões' }, { key: 'ctr', label: 'CTR (%)' },
  ],
  email:      [
    { key: 'enviados', label: 'Enviados' }, { key: 'aberturas', label: 'Aberturas' },
    { key: 'cliques', label: 'Cliques' }, { key: 'descadastros', label: 'Descadastros' },
  ],
}
const DEFAULT_RESULT_FIELDS: ResultField[] = [
  { key: 'alcance', label: 'Alcance' }, { key: 'impressoes', label: 'Impressões' }, { key: 'cliques', label: 'Cliques' },
]

const MONTH_NAMES = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro']
const DAY_NAMES   = ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb']

// â"€â"€ helpers â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€
function pColor(key: string)  { return PLATFORMS.find(p => p.key === key)?.color ?? '#6b7280' }
function pLabel(key: string)  { return PLATFORMS.find(p => p.key === key)?.label ?? key }
function sInfo(key: string)   { return STATUSES.find(s => s.key === key) ?? { key, label: key, color: '#6b7280' } }
function ctLabel(key: string | null | undefined) { return key ? (CONTENT_TYPES.find(c => c.key === key)?.label ?? key) : null }
// Embute o tipo de conteúdo no título exibido, ex: "Stories — Promoção de verão"
function displayTitle(title: string, contentType: string | null | undefined) {
  const label = ctLabel(contentType)
  return label ? `${label} — ${title}` : title
}
// Mês em que o post conta na meta: o previsto originalmente (se foi reagendado) ou a data atual
function quotaDate(post: ContentPost) {
  return post.original_scheduled_date ?? postDate(post)
}
const fmtBR = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`
const RESCHEDULE_REASONS = ['O cliente não aprovou a tempo', 'O cliente pediu para mudar a data']

// Reagendar: nova data + motivo (opcional). A data original fica guardada.
function RescheduleBox({ post, onDone }: { post: ContentPost; onDone: (p: ContentPost) => void }) {
  const [open, setOpen] = useState(false)
  const [date, setDate] = useState(() => localTodayStr())
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const moved = post.original_scheduled_date && post.original_scheduled_date !== post.scheduled_date

  async function confirm() {
    setSaving(true); setError('')
    const res = await fetch(`/api/content/${post.id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'reschedule', new_date: date, reason }),
    })
    const d = await res.json().catch(() => ({}))
    setSaving(false)
    if (!res.ok) { setError(d.error ?? 'Não consegui reagendar.'); return }
    setOpen(false); setReason('')
    onDone(d)
  }

  return (
    <div className="space-y-2">
      {moved && (
        <div className="rounded-lg border border-[#f59e0b]/30 bg-[#f59e0b]/10 px-3 py-2">
          <p className="text-xs font-medium text-[#f59e0b]">Reagendado · estava previsto para {fmtBR(post.original_scheduled_date!)}</p>
          {post.reschedule_reason && <p className="text-[11px] text-[#d4d4d4] mt-0.5">Motivo: {post.reschedule_reason}</p>}
        </div>
      )}
      {!open ? (
        <button type="button" onClick={() => setOpen(true)} className="flex items-center gap-1.5 text-xs border border-[#2a2a2a] hover:border-[#efefef] rounded-lg px-3 py-1.5 transition-colors">
          <CalendarDays size={12} /> Reagendar
        </button>
      ) : (
        <div className="rounded-lg border border-[#2a2a2a] bg-[#151515] p-3 space-y-2.5">
          <div>
            <label className="block text-[10px] text-muted-foreground mb-1 uppercase tracking-wider">Nova data</label>
            <input type="date" value={date} onChange={e => setDate(e.target.value)}
              className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#efefef]" />
          </div>
          <div>
            <label className="block text-[10px] text-muted-foreground mb-1 uppercase tracking-wider">Motivo <span className="normal-case text-muted-foreground/50">(opcional)</span></label>
            <div className="flex flex-wrap gap-1.5 mb-1.5">
              {RESCHEDULE_REASONS.map(r => (
                <button key={r} type="button" onClick={() => setReason(r)}
                  className={`text-[11px] px-2 py-1 rounded-full border transition-colors ${reason === r ? 'border-[#efefef] text-[#efefef] bg-[#efefef]/10' : 'border-[#2a2a2a] text-muted-foreground hover:text-foreground'}`}>
                  {r}
                </button>
              ))}
            </div>
            <textarea value={reason} onChange={e => setReason(e.target.value)} rows={2} placeholder="Por que mudou a data?"
              className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-3 py-2 text-sm resize-none focus:outline-none focus:border-[#efefef] placeholder:text-muted-foreground" />
          </div>
          <p className="text-[11px] text-muted-foreground">A data original ({fmtBR(post.original_scheduled_date ?? post.scheduled_date ?? date)}) fica registrada e o post continua contando na meta daquele mês.</p>
          {error && <p className="text-[11px] text-[#ef4444]">{error}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={() => { setOpen(false); setError('') }} className="flex-1 text-xs border border-[#2a2a2a] py-1.5 rounded-lg hover:bg-[#222]">Cancelar</button>
            <button type="button" onClick={confirm} disabled={saving || !date} className="flex-1 text-xs bg-[#efefef] hover:bg-[#d9d9d9] text-[#111111] py-1.5 rounded-lg disabled:opacity-40">
              {saving ? 'Salvando...' : 'Reagendar'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function postDate(post: ContentPost) {
  return post.scheduled_date ?? (post.published_at ? post.published_at.split('T')[0] : null)
}
// Quantos posts de cada tipo (Reels, Stories, Feed...) — pra saber o que foi criado, não só o total
const TYPE_GROUPS = [
  { key: 'reels',     label: 'Reels',     color: '#ec4899' },
  { key: 'stories',   label: 'Stories',   color: '#f59e0b' },
  { key: 'feed',      label: 'Feed',      color: '#3b82f6' },
  { key: 'carrossel', label: 'Carrossel', color: '#8b5cf6' },
  { key: 'video',     label: 'Vídeo',     color: '#06b6d4' },
  { key: '',          label: 'Sem tipo',  color: '#6b7280' },
]
function typeBreakdown(list: ContentPost[]) {
  return TYPE_GROUPS
    .map(g => ({ ...g, count: list.filter(p => (p.content_type ?? '') === g.key).length }))
    .filter(g => g.count > 0)
}
function TypeChips({ posts }: { posts: ContentPost[] }) {
  const groups = typeBreakdown(posts)
  if (groups.length === 0) return <span className="text-xs text-muted-foreground">nenhum post</span>
  return (
    <div className="flex flex-wrap gap-1.5">
      {groups.map(g => (
        <span key={g.key || 'none'} style={{ color: g.color, backgroundColor: g.color + '1a', borderColor: g.color + '40' }} className="text-[11px] font-medium px-2 py-0.5 rounded-full border whitespace-nowrap">
          {g.label} <span className="font-bold">{g.count}</span>
        </span>
      ))}
    </div>
  )
}

// Data de hoje no fuso local (não UTC), no mesmo formato YYYY-MM-DD usado em scheduled_date
function localTodayStr(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
// Converte link de compartilhamento do Google Drive para URL direta de imagem
function toDirectImageUrl(url: string): string {
  const driveMatch = url.match(/drive\.google\.com\/file\/d\/([^/]+)/)
  if (driveMatch) return `https://drive.google.com/uc?export=view&id=${driveMatch[1]}`
  return url
}

const VIDEO_EXTS = ['mp4', 'mov', 'webm', 'm4v', 'avi', 'mkv']
function isVideoUrl(url: string): boolean {
  const ext = url.split('?')[0].split('.').pop()?.toLowerCase()
  return !!ext && VIDEO_EXTS.includes(ext)
}
// Fragmento de mídia (#t=0.1) faz o navegador desenhar o frame de 0.1s como
// still — sem isso a miniatura do vídeo fica com tela preta antes de tocar.
function videoPosterSrc(url: string): string {
  return `${url}#t=0.1`
}

// Mapa de extensão → MIME pra quando o navegador não identifica o file.type
// (comum em HEIC de iPhone e alguns vídeos) — usado tanto na hora de pedir a
// URL assinada quanto no PUT direto pro R2, sempre o MESMO valor resolvido.
const EXT_MIME: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp',
  heic: 'image/heic', heif: 'image/heif', bmp: 'image/bmp',
  mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', m4v: 'video/x-m4v',
  avi: 'video/x-msvideo', mkv: 'video/x-matroska',
}
function resolveContentType(file: File): string {
  if (file.type) return file.type
  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
  return EXT_MIME[ext] ?? 'application/octet-stream'
}

const MAX_IMAGE_MB = 15
const MAX_VIDEO_MB = 300

// ── MediaLightbox ──────────────────────────────────────────────────────────────────────────────────
function MediaLightbox({ urls, index, onIndexChange, onClose }: {
  urls: string[]; index: number; onIndexChange: (i: number) => void; onClose: () => void
}) {
  const [downloading, setDownloading] = useState(false)
  const url = urls[index]
  const video = isVideoUrl(url)

  // Arrasta pro lado (touch ou mouse) pra trocar de imagem sem fechar
  const swipeStart = useRef<{ x: number; y: number } | null>(null)
  const swipedRef = useRef(false)

  function onSwipeDown(e: React.PointerEvent) {
    swipeStart.current = { x: e.clientX, y: e.clientY }
    swipedRef.current = false
  }
  function onSwipeUp(e: React.PointerEvent) {
    const s = swipeStart.current
    swipeStart.current = null
    if (!s || urls.length < 2) return
    const dx = e.clientX - s.x
    const dy = e.clientY - s.y
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) {
      swipedRef.current = true
      onIndexChange(dx > 0 ? (index - 1 + urls.length) % urls.length : (index + 1) % urls.length)
    }
  }
  function onBackdropClick() {
    if (swipedRef.current) { swipedRef.current = false; return }
    onClose()
  }

  async function download() {
    setDownloading(true)
    try {
      const res = await fetch(url)
      const blob = await res.blob()
      const blobUrl = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = blobUrl
      a.download = url.split('/').pop()?.split('?')[0] || 'arquivo'
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(blobUrl)
    } catch {
      window.open(url, '_blank')
    }
    setDownloading(false)
  }

  return (
    <div
      className="fixed inset-0 z-[80] bg-black/95 flex flex-col h-dvh touch-pan-y"
      onClick={onBackdropClick}
      onPointerDown={onSwipeDown}
      onPointerUp={onSwipeUp}
    >
      {/* barra de cima fora do vídeo e abaixo do notch do iPhone: Baixar e Fechar sempre clicáveis */}
      <div className="shrink-0 flex items-center justify-between px-4 pb-3 pt-[max(1rem,env(safe-area-inset-top))] z-10">
        <button onClick={e => { e.stopPropagation(); download() }} disabled={downloading}
          className="flex items-center gap-1.5 px-4 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white text-sm font-medium transition-colors disabled:opacity-50">
          <Download size={16} /> {downloading ? 'Baixando...' : 'Baixar'}
        </button>
        <button onClick={e => { e.stopPropagation(); onClose() }} aria-label="Fechar"
          className="w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-white flex items-center justify-center transition-colors">
          <X size={20} />
        </button>
      </div>
      <div className="relative flex-1 min-h-0 flex items-center justify-center px-2">
        {video ? (
          <video src={url} controls autoPlay playsInline className="max-w-full max-h-full" onClick={e => e.stopPropagation()} />
        ) : (
          <img
            src={toDirectImageUrl(url)}
            alt=""
            draggable={false}
            onDragStart={e => e.preventDefault()}
            className="max-w-full max-h-full object-contain select-none"
            onClick={e => e.stopPropagation()}
          />
        )}
        {urls.length > 1 && (
          <>
            <button onClick={e => { e.stopPropagation(); onIndexChange((index - 1 + urls.length) % urls.length) }}
              className="absolute left-2 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/60 hover:bg-black/80 border border-white/25 shadow-lg backdrop-blur-sm text-white flex items-center justify-center z-10 transition-colors">
              <ChevronLeft size={20} />
            </button>
            <button onClick={e => { e.stopPropagation(); onIndexChange((index + 1) % urls.length) }}
              className="absolute right-2 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/60 hover:bg-black/80 border border-white/25 shadow-lg backdrop-blur-sm text-white flex items-center justify-center z-10 transition-colors">
              <ChevronRight size={20} />
            </button>
          </>
        )}
      </div>
      <div className="shrink-0 h-[max(1.5rem,env(safe-area-inset-bottom))] flex items-start justify-center">
        {urls.length > 1 && (
          <span className="-mt-1 text-xs text-white/70 bg-black/50 px-2.5 py-1 rounded-full">{index + 1} / {urls.length}</span>
        )}
      </div>
    </div>
  )
}

// ── CarouselUpload ─────────────────────────────────────────────────────────────────────────────────
const MAX_IMAGES = 10
function CarouselUpload({ values, onChange }: { values: string[]; onChange: (urls: string[]) => void }) {
  const [uploading, setUploading] = useState(false)
  const [uploadErr, setUploadErr] = useState<string | null>(null)
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  // arrastar pra reordenar as fotos/vídeos do carrossel (funciona em touch também)
  const [activeDrag, setActiveDrag] = useState<number | null>(null)
  const [dragPos, setDragPos] = useState({ x: 0, y: 0 })
  const [overIndex, setOverIndex] = useState<number | null>(null)
  const pendingDrag = useRef<{ index: number; x: number; y: number; pointerId: number; el: Element } | null>(null)
  const isDraggingRef = useRef(false)
  const thumbRefs = useRef<Map<number, Element>>(new Map())

  function startDrag(e: React.PointerEvent, index: number) {
    pendingDrag.current = { index, x: e.clientX, y: e.clientY, pointerId: e.pointerId, el: e.currentTarget as Element }
    isDraggingRef.current = false
  }

  function moveDrag(e: React.PointerEvent) {
    const p = pendingDrag.current
    if (!p) return
    if (!isDraggingRef.current && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 8) return
    if (!isDraggingRef.current) { isDraggingRef.current = true; p.el.setPointerCapture(p.pointerId) }
    setActiveDrag(p.index)
    setDragPos({ x: e.clientX, y: e.clientY })

    let closestIdx: number | null = null
    let closestDist = Infinity
    let before = true
    for (const [idx, el] of thumbRefs.current.entries()) {
      const r = (el as HTMLElement).getBoundingClientRect()
      const cx = r.left + r.width / 2
      const cy = r.top + r.height / 2
      const dist = Math.hypot(e.clientX - cx, e.clientY - cy)
      if (dist < closestDist) { closestDist = dist; closestIdx = idx; before = e.clientX < cx }
    }
    setOverIndex(closestIdx === null ? null : before ? closestIdx : closestIdx + 1)
  }

  function endDrag() {
    const p = pendingDrag.current
    if (isDraggingRef.current && p && overIndex !== null) {
      const from = p.index
      let to = overIndex
      if (to > from) to -= 1
      if (to !== from) {
        const next = [...values]
        const [moved] = next.splice(from, 1)
        next.splice(to, 0, moved)
        onChange(next)
      }
    }
    pendingDrag.current = null; isDraggingRef.current = false
    setActiveDrag(null); setOverIndex(null)
  }

  async function handleFiles(files: FileList) {
    setUploading(true)
    setUploadErr(null)
    const newUrls: string[] = []
    const toUpload = Array.from(files).slice(0, MAX_IMAGES - values.length)
    for (const file of toUpload) {
      const isVideo = file.type.startsWith('video/') || VIDEO_EXTS.includes(file.name.split('.').pop()?.toLowerCase() ?? '')
      const maxBytes = (isVideo ? MAX_VIDEO_MB : MAX_IMAGE_MB) * 1024 * 1024
      if (file.size > maxBytes) {
        setUploadErr(`"${file.name}" é muito grande (máx. ${isVideo ? MAX_VIDEO_MB : MAX_IMAGE_MB}MB)`)
        continue
      }
      try {
        // resolve o content-type UMA vez e reusa o mesmo valor nos dois passos —
        // se divergir entre o presign e o PUT, o R2 recusa o upload
        const contentType = resolveContentType(file)

        // 1) pede uma URL assinada pro servidor (payload pequeno, só o nome do arquivo)
        const presignRes = await fetch('/api/upload', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ filename: file.name, contentType }),
        })
        const presignJson = await presignRes.json()
        if (!presignRes.ok) { setUploadErr(presignJson.error ?? `Erro ${presignRes.status}`); continue }

        // 2) envia o arquivo direto pro R2, sem passar pela função da Vercel
        const putRes = await fetch(presignJson.uploadUrl, {
          method: 'PUT',
          headers: { 'Content-Type': contentType },
          body: file,
        })
        if (putRes.ok) newUrls.push(presignJson.publicUrl)
        else setUploadErr(`Erro ao enviar "${file.name}" (${putRes.status})`)
      } catch {
        setUploadErr('Falha na conexão')
      }
    }
    if (newUrls.length) onChange([...values, ...newUrls])
    setUploading(false)
  }

  function remove(i: number) { onChange(values.filter((_, idx) => idx !== i)) }

  return (
    <div className="space-y-2">
      <input ref={inputRef} type="file" accept="image/*,video/*" multiple className="hidden"
        onChange={e => { if (e.target.files?.length) { handleFiles(e.target.files); e.target.value = '' } }} />
      {values.length > 0 ? (
        <div className="flex gap-2 flex-wrap">
          {values.map((url, i) => {
            const video = isVideoUrl(url)
            return (
              <div key={url + i}
                ref={el => { if (el) thumbRefs.current.set(i, el); else thumbRefs.current.delete(i) }}
                role="button"
                tabIndex={0}
                onPointerDown={e => startDrag(e, i)}
                onPointerMove={moveDrag}
                onPointerUp={endDrag}
                onPointerCancel={endDrag}
                onDragStart={e => e.preventDefault()}
                onClick={() => { if (!isDraggingRef.current) setLightboxIndex(i) }}
                style={{ touchAction: 'none', opacity: activeDrag === i ? 0.35 : 1 }}
                className={`relative group w-20 h-20 rounded-lg overflow-hidden border shrink-0 cursor-grab active:cursor-grabbing select-none transition-colors ${
                  overIndex === i ? 'border-[#efefef] border-2' : 'border-[#2a2a2a]'
                }`}
              >
                {video ? (
                  <video src={videoPosterSrc(url)} className="w-full h-full object-cover pointer-events-none" muted playsInline preload="metadata" draggable={false} />
                ) : (
                  <img src={toDirectImageUrl(url)} alt="" draggable={false} className="w-full h-full object-cover pointer-events-none"
                    onError={e => { (e.currentTarget as HTMLImageElement).style.opacity = '0.3' }} />
                )}
                {video && (
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <div className="w-6 h-6 rounded-full bg-black/60 flex items-center justify-center">
                      <Play size={11} className="text-white ml-0.5" fill="white" />
                    </div>
                  </div>
                )}
                {i === 0 && values.length > 1 && (
                  <div className="absolute bottom-0.5 left-0.5 bg-black/70 text-[8px] text-white px-1 rounded pointer-events-none">capa</div>
                )}
                <button
                  onPointerDown={e => e.stopPropagation()}
                  onClick={e => { e.stopPropagation(); remove(i) }}
                  className="absolute top-0.5 right-0.5 bg-black/70 hover:bg-[#ef4444]/80 text-white rounded-full w-5 h-5 flex items-center justify-center transition-colors">
                  <X size={10} />
                </button>
              </div>
            )
          })}
          {values.length < MAX_IMAGES && (
            <button onClick={() => inputRef.current?.click()} disabled={uploading}
              className="w-20 h-20 border border-dashed border-[#2a2a2a] hover:border-[#efefef] rounded-lg flex flex-col items-center justify-center gap-1 text-muted-foreground hover:text-[#efefef] transition-colors shrink-0">
              {uploading
                ? <div className="w-4 h-4 border-2 border-[#efefef] border-t-transparent rounded-full animate-spin" />
                : <><Plus size={16} /><span className="text-[9px]">Adicionar</span></>}
            </button>
          )}
        </div>
      ) : (
        <button onClick={() => inputRef.current?.click()} disabled={uploading}
          className="w-full border border-dashed border-[#2a2a2a] hover:border-[#efefef] rounded-lg py-6 flex flex-col items-center gap-2 text-muted-foreground hover:text-[#efefef] transition-colors">
          {uploading
            ? <div className="w-5 h-5 border-2 border-[#efefef] border-t-transparent rounded-full animate-spin" />
            : <><ImageIcon size={20} /><span className="text-xs">Clique para fazer upload</span><span className="text-[10px] opacity-50">Fotos ou vídeos — até {MAX_IMAGES} arquivos (carrossel)</span></>}
        </button>
      )}
      {values.length > 1 && <p className="text-[10px] text-[#efefef]">⊞ Carrossel · {values.length} arquivos · o primeiro é a capa · arraste pra reordenar</p>}
      {uploadErr && <p className="text-[11px] text-[#ef4444]">{uploadErr}</p>}
      {lightboxIndex !== null && (
        <MediaLightbox urls={values} index={lightboxIndex} onIndexChange={setLightboxIndex} onClose={() => setLightboxIndex(null)} />
      )}

      {/* miniatura fantasma seguindo o dedo/cursor durante o arrasto */}
      {activeDrag !== null && (
        <div
          style={{ position: 'fixed', left: dragPos.x - 40, top: dragPos.y - 40, width: 80, height: 80, zIndex: 9999, pointerEvents: 'none', transform: 'rotate(3deg)' }}
          className="rounded-lg overflow-hidden border-2 border-[#efefef] shadow-2xl opacity-90"
        >
          {isVideoUrl(values[activeDrag]) ? (
            <video src={values[activeDrag]} className="w-full h-full object-cover" muted playsInline />
          ) : (
            <img src={toDirectImageUrl(values[activeDrag])} alt="" className="w-full h-full object-cover" />
          )}
        </div>
      )}
    </div>
  )
}

// â"€â"€ PostPanel â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€
function PostPanel({ post, clients, onClose, onSaved, onDeleted }: {
  post: ContentPost
  clients: Client[]
  onClose: () => void
  onSaved: (p: ContentPost) => void
  onDeleted: () => void
}) {
  const [form, setForm] = useState({
    ...post,
    media_urls: post.media_urls?.length ? post.media_urls : (post.media_url ? [post.media_url] : []),
  })
  const [saving, setSaving]   = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [rejectionLightbox, setRejectionLightbox] = useState<number | null>(null)
  const [showPostLinkModal, setShowPostLinkModal] = useState(false)
  const [postLinkInput, setPostLinkInput] = useState('')
  const role = useRole()
  const [reviewNote, setReviewNote] = useState('')
  const [askAdjust, setAskAdjust] = useState(false)
  const [reviewing, setReviewing] = useState(false)
  const [reviewError, setReviewError] = useState('')
  const isMounted = useRef(true)
  useEffect(() => () => { isMounted.current = false }, [])

  // Trava o scroll do fundo enquanto o painel está aberto — sem isso, no
  // celular, o foco num campo de texto rola a página por trás e o painel
  // "fixed" fica desalinhado, com o cabeçalho (e o X de fechar) fora da
  // área visível depois que o teclado fecha.
  useEffect(() => {
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prevOverflow }
  }, [])

  const resultFields = RESULT_FIELDS[form.platform] ?? DEFAULT_RESULT_FIELDS

  async function save(patch: Partial<ContentPost> = {}) {
    setSaving(true)
    const merged = { ...form, ...patch }
    const res = await fetch(`/api/content/${post.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(merged),
    })
    if (!isMounted.current) return
    if (res.ok) { const u = await res.json(); setForm(u); onSaved(u) }
    setSaving(false)
  }

  // Aprovação interna (Gustavo): aprovar manda para o cliente; pedir ajuste volta para criação
  async function review(decision: 'aprovar' | 'ajuste') {
    setReviewing(true); setReviewError('')
    const res = await fetch(`/api/content/${post.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'internal_review', decision, note: reviewNote }),
    })
    const j = await res.json().catch(() => ({}))
    if (!isMounted.current) return
    setReviewing(false)
    if (!res.ok) { setReviewError(j.error ?? 'Não deu para salvar.'); return }
    setForm(j); onSaved(j); setAskAdjust(false); setReviewNote('')
  }

  async function del() {
    if (!confirm(`Apagar o post "${post.title}"?`)) return
    setDeleting(true)
    await fetch(`/api/content/${post.id}`, { method: 'DELETE' })
    onDeleted()
  }

  const si = sInfo(form.status)

  return (
    <div className="fixed inset-0 z-50 h-dvh" onClick={onClose}>
      <div className="absolute inset-0 bg-black/50" />
      <div
        className="absolute right-0 top-0 h-dvh w-full max-w-lg bg-[#111111] border-l border-[#2a2a2a] flex flex-col overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        {/* header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-[#2a2a2a] shrink-0 pt-[max(1.25rem,env(safe-area-inset-top))]">
          <div className="flex items-center gap-2">
            <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: pColor(form.platform) }} />
            <span className="text-xs font-medium" style={{ color: pColor(form.platform) }}>{pLabel(form.platform)}</span>
            <span className="text-xs px-2 py-0.5 rounded-full ml-2 font-medium" style={{ background: si.color + '22', color: si.color }}>
              {si.label}
            </span>
            {saving && <div className="w-3 h-3 border border-[#efefef] border-t-transparent rounded-full animate-spin ml-2" />}
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground p-1.5 rounded-lg hover:bg-[#1a1a1a] transition-colors">
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">

          {/* título */}
          <input
            value={form.title}
            onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
            onBlur={() => save()}
            placeholder="Titulo do post"
            className="w-full text-lg font-semibold bg-transparent border-b border-[#2a2a2a] pb-2 focus:outline-none focus:border-[#efefef] transition-colors placeholder:text-muted-foreground/30"
          />
          {form.content_type && (
            <p className="text-[10px] text-muted-foreground -mt-3">
              Vai aparecer pro cliente como: <span className="text-[#efefef]">{displayTitle(form.title || 'Título do post', form.content_type)}</span>
            </p>
          )}

          {/* aprovação interna: o Gustavo aprova antes de chegar no cliente */}
          {form.status === 'aguardando_interna' && (
            <div className="rounded-lg p-3 space-y-2.5 border bg-[#a855f7]/10 border-[#a855f7]/25">
              <p className="text-[10px] font-medium uppercase tracking-wider text-[#a855f7]">Aprovação interna</p>
              {role === 'gustavo' ? (
                <>
                  <p className="text-xs text-muted-foreground">O cliente ainda não vê este post. Aprovando, ele vai para a aprovação do cliente.</p>
                  {form.internal_note && <p className="text-xs text-muted-foreground">Você tinha pedido: <span className="text-foreground">{form.internal_note}</span></p>}
                  {askAdjust && (
                    <textarea autoFocus value={reviewNote} onChange={e => setReviewNote(e.target.value)} rows={3}
                      placeholder="O que precisa ajustar?"
                      className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#efefef] resize-none" />
                  )}
                  {reviewError && <p className="text-xs text-[#ef4444]">{reviewError}</p>}
                  <div className="flex gap-2">
                    {askAdjust ? (
                      <>
                        <button disabled={reviewing || !reviewNote.trim()} onClick={() => review('ajuste')}
                          className="flex-1 py-2 rounded-lg text-sm font-medium bg-[#f97316] text-black disabled:opacity-40">Enviar ajuste</button>
                        <button onClick={() => { setAskAdjust(false); setReviewNote('') }}
                          className="px-3 py-2 rounded-lg text-sm border border-[#2a2a2a] text-muted-foreground">Voltar</button>
                      </>
                    ) : (
                      <>
                        <button disabled={reviewing} onClick={() => review('aprovar')}
                          className="flex-1 py-2 rounded-lg text-sm font-medium bg-[#22c55e] text-black disabled:opacity-40 flex items-center justify-center gap-1.5">
                          <Check size={14} /> Aprovar e enviar ao cliente
                        </button>
                        <button disabled={reviewing} onClick={() => setAskAdjust(true)}
                          className="px-3 py-2 rounded-lg text-sm border border-[#f97316]/40 text-[#f97316]">Pedir ajuste</button>
                      </>
                    )}
                  </div>
                </>
              ) : (
                <p className="text-xs text-muted-foreground">Esperando o Gustavo aprovar. O cliente só vê depois disso.</p>
              )}
            </div>
          )}
          {form.status !== 'aguardando_interna' && form.internal_note && (
            <div className="rounded-lg p-3 space-y-1 border bg-[#a855f7]/10 border-[#a855f7]/25">
              <p className="text-[10px] font-medium uppercase tracking-wider text-[#a855f7]">Ajuste pedido pelo Gustavo</p>
              <p className="text-sm text-foreground whitespace-pre-wrap">{form.internal_note}</p>
              <p className="text-[10px] text-muted-foreground">Depois de ajustar, mude o status para &quot;Aprovação interna&quot; para ele ver de novo, ou &quot;Aguardando aprovação&quot; para mandar direto ao cliente.</p>
            </div>
          )}

          {/* motivo da reprovação (informado pelo cliente no link público) */}
          {(form.status === 'reprovado' || form.status === 'ajustado') && form.rejection_reason && (
            <div className={`rounded-lg p-3 space-y-2 border ${form.status === 'ajustado' ? 'bg-[#f97316]/10 border-[#f97316]/25' : 'bg-[#ef4444]/10 border-[#ef4444]/25'}`}>
              <p className={`text-[10px] font-medium uppercase tracking-wider ${form.status === 'ajustado' ? 'text-[#f97316]' : 'text-[#ef4444]'}`}>
                {form.status === 'ajustado' ? 'Já ajustado — o que o cliente pediu' : 'Reprovado pelo cliente — o que alterar'}
              </p>
              <p className="text-sm text-foreground whitespace-pre-wrap">{form.rejection_reason}</p>
              {(form.rejection_images?.length ?? 0) > 0 && (
                <div className="flex gap-1.5 flex-wrap pt-1">
                  {form.rejection_images!.map((url, i) => (
                    <button key={i} type="button" onClick={() => setRejectionLightbox(i)}
                      className="w-14 h-14 rounded-lg overflow-hidden border border-[#ef4444]/30 shrink-0 hover:opacity-80 transition-opacity">
                      <img src={url} alt="" className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          {rejectionLightbox !== null && form.rejection_images && (
            <MediaLightbox urls={form.rejection_images} index={rejectionLightbox} onIndexChange={setRejectionLightbox} onClose={() => setRejectionLightbox(null)} />
          )}

          {/* meta grid */}
          <div className="grid grid-cols-2 gap-4">
            {/* plataforma */}
            <div>
              <label className="block text-[10px] text-muted-foreground mb-1.5 uppercase tracking-wider">Plataforma</label>
              <select
                value={form.platform}
                onChange={e => { setForm(f => ({ ...f, platform: e.target.value })); save({ platform: e.target.value }) }}
                className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-2 py-2 text-sm focus:outline-none focus:border-[#efefef] transition-colors"
              >
                {PLATFORMS.map(p => <option key={p.key} value={p.key}>{p.label}</option>)}
              </select>
            </div>
            {/* tipo de conteúdo */}
            <div>
              <label className="block text-[10px] text-muted-foreground mb-1.5 uppercase tracking-wider">Tipo de conteúdo</label>
              <select
                value={form.content_type ?? ''}
                onChange={e => { const v = e.target.value || null; setForm(f => ({ ...f, content_type: v })); save({ content_type: v }) }}
                className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-2 py-2 text-sm focus:outline-none focus:border-[#efefef] transition-colors"
              >
                <option value="">Não definido</option>
                {CONTENT_TYPES.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}
              </select>
            </div>
            {/* status */}
            <div>
              <label className="block text-[10px] text-muted-foreground mb-1.5 uppercase tracking-wider">Status</label>
              <select
                value={form.status}
                onChange={e => {
                  const newStatus = e.target.value
                  setForm(f => ({ ...f, status: newStatus }))
                  save({ status: newStatus })
                  if (newStatus === 'publicado' && form.status !== 'publicado') {
                    setPostLinkInput(form.post_link ?? '')
                    setShowPostLinkModal(true)
                  }
                }}
                className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-2 py-2 text-sm focus:outline-none focus:border-[#efefef] transition-colors"
                style={{ color: si.color }}
              >
                {STATUSES.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
              </select>
            </div>
            {/* cliente */}
            <div>
              <label className="block text-[10px] text-muted-foreground mb-1.5 uppercase tracking-wider">Cliente</label>
              <select
                value={form.client_id ?? ''}
                onChange={e => { const v = e.target.value || null; setForm(f => ({ ...f, client_id: v })); save({ client_id: v }) }}
                className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-2 py-2 text-sm focus:outline-none focus:border-[#efefef] transition-colors"
              >
                <option value="">OWL Creative Club</option>
                {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            {/* data agendada */}
            <div>
              <label className="block text-[10px] text-muted-foreground mb-1.5 uppercase tracking-wider">Data agendada</label>
              <input
                type="date"
                value={form.scheduled_date ?? ''}
                onChange={e => setForm(f => ({ ...f, scheduled_date: e.target.value || null }))}
                onBlur={() => save()}
                className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#efefef] transition-colors"
              />
            </div>
            {form.scheduled_date && (
              <div className="col-span-full">
                <RescheduleBox post={form as ContentPost} onDone={u => { setForm(f => ({ ...f, ...u, media_urls: f.media_urls })); onSaved(u) }} />
              </div>
            )}
            {/* horário (opcional) */}
            <div>
              <label className="block text-[10px] text-muted-foreground mb-1.5 uppercase tracking-wider">Horário <span className="normal-case text-muted-foreground/50">(opcional)</span></label>
              <input
                type="time"
                value={form.scheduled_time ?? ''}
                onChange={e => setForm(f => ({ ...f, scheduled_time: e.target.value || null }))}
                onBlur={() => save()}
                className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#efefef] transition-colors"
              />
            </div>
            {/* data publicação */}
            <div>
              <label className="block text-[10px] text-muted-foreground mb-1.5 uppercase tracking-wider">Data publicação</label>
              <input
                type="date"
                value={form.published_at ? form.published_at.split('T')[0] : ''}
                onChange={e => setForm(f => ({ ...f, published_at: e.target.value ? e.target.value + 'T00:00:00Z' : null }))}
                onBlur={() => save()}
                className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#efefef] transition-colors"
              />
            </div>
            {/* responsável */}
            <div className="col-span-2">
              <label className="block text-[10px] text-muted-foreground mb-1.5 uppercase tracking-wider">Responsável</label>
              <select
                value={form.responsible ?? ''}
                onChange={e => { const v = e.target.value || null; setForm(f => ({ ...f, responsible: v })); save({ responsible: v }) }}
                className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-2 py-2 text-sm focus:outline-none focus:border-[#efefef] transition-colors"
              >
                <option value="">Sem responsável</option>
                {PARTNERS.map(p => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>
          </div>

          {/* imagens / carrossel */}
          <div>
            <label className="block text-[10px] text-muted-foreground mb-1.5 uppercase tracking-wider">
              {(form.media_urls?.length ?? 0) > 1 ? `Carrossel (${form.media_urls?.length} imagens)` : 'Imagem do post'}
            </label>
            <CarouselUpload
              values={form.media_urls ?? []}
              onChange={urls => {
                setForm(f => ({ ...f, media_urls: urls, media_url: urls[0] ?? null }))
                save({ media_urls: urls, media_url: urls[0] ?? null })
              }}
            />
          </div>

          {/* link do post (depois de publicado) */}
          {(form.status === 'publicado' || form.post_link) && (
            <div>
              <label className="block text-[10px] text-muted-foreground mb-1.5 uppercase tracking-wider">Link do post</label>
              <div className="flex gap-2">
                <input
                  type="url"
                  value={form.post_link ?? ''}
                  onChange={e => setForm(f => ({ ...f, post_link: e.target.value || null }))}
                  onBlur={() => save()}
                  placeholder="https://instagram.com/p/..."
                  className="flex-1 bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#efefef] transition-colors placeholder:text-muted-foreground/40"
                />
                {form.post_link && (
                  <a href={form.post_link} target="_blank" rel="noopener noreferrer"
                    className="flex items-center justify-center px-3 rounded-lg border border-[#2a2a2a] text-muted-foreground hover:text-[#efefef] hover:border-[#efefef]/40 transition-colors shrink-0">
                    <ExternalLink size={14} />
                  </a>
                )}
              </div>
            </div>
          )}

          {/* legenda */}
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <label className="block text-[10px] text-muted-foreground uppercase tracking-wider">Legenda</label>
              {post.caption_edited_by_client && (
                <span className="text-[9px] font-medium px-1.5 py-0.5 rounded-full whitespace-nowrap bg-[#efefef]/15 text-[#efefef]">
                  Ajustada pelo cliente
                </span>
              )}
            </div>
            <textarea
              value={form.caption ?? ''}
              onChange={e => setForm(f => ({ ...f, caption: e.target.value }))}
              onBlur={() => save()}
              rows={5}
              placeholder="Escreva a legenda do post aqui..."
              className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#efefef] transition-colors resize-none placeholder:text-muted-foreground/40"
            />
          </div>

          {/* notas internas */}
          <div>
            <label className="block text-[10px] text-muted-foreground mb-1.5 uppercase tracking-wider">Notas internas</label>
            <textarea
              value={form.notes ?? ''}
              onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
              onBlur={() => save()}
              rows={2}
              placeholder="Briefing, links de referencia, observacoes..."
              className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#efefef] transition-colors resize-none placeholder:text-muted-foreground/40"
            />
          </div>

          {/* resultados */}
          <div>
            <div className="flex items-center gap-2 mb-3">
              <BarChart2 size={13} className="text-muted-foreground" />
              <span className="text-[10px] text-muted-foreground uppercase tracking-wider">Resultados</span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {resultFields.map(field => (
                <div key={field.key}>
                  <label className="block text-[10px] text-muted-foreground mb-1">{field.label}</label>
                  <input
                    type="number"
                    min="0"
                    value={form.result?.[field.key] ?? ''}
                    onChange={e => setForm(f => ({
                      ...f,
                      result: { ...f.result, [field.key]: e.target.value === '' ? 0 : Number(e.target.value) },
                    }))}
                    onBlur={() => save()}
                    placeholder="0"
                    className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#efefef] transition-colors placeholder:text-muted-foreground/30"
                  />
                </div>
              ))}
            </div>
          </div>

        </div>

        {/* footer */}
        <div className="px-6 py-4 border-t border-[#2a2a2a] shrink-0 flex items-center justify-between">
          <button
            onClick={del}
            disabled={deleting}
            className="flex items-center gap-2 text-xs text-muted-foreground/50 hover:text-[#ef4444] transition-colors"
          >
            <Trash2 size={13} />
            {deleting ? 'Apagando...' : 'Apagar post'}
          </button>
          {!saving && <span className="text-[10px] text-muted-foreground/40">Auto-salvo</span>}
        </div>
      </div>

      {showPostLinkModal && (
        <div className="fixed inset-0 z-[60] bg-black/60 flex items-center justify-center p-4" onClick={e => e.stopPropagation()}>
          <div className="bg-[#1a1a1a] border border-[#2a2a2a] rounded-xl w-full max-w-sm p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Link2 size={16} className="text-[#22c55e]" />
              <h3 className="text-sm font-semibold">Post publicado — cola o link aqui</h3>
            </div>
            <p className="text-xs text-muted-foreground">Guarda o link do post pra ter tudo salvo num lugar só. Pode deixar em branco e preencher depois.</p>
            <input
              autoFocus
              type="url"
              value={postLinkInput}
              onChange={e => setPostLinkInput(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && (save({ post_link: postLinkInput.trim() || null }), setShowPostLinkModal(false))}
              placeholder="https://instagram.com/p/..."
              className="w-full bg-[#111111] border border-[#2a2a2a] rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-[#22c55e] transition-colors placeholder:text-muted-foreground/40"
            />
            <div className="flex gap-2">
              <button onClick={() => setShowPostLinkModal(false)} className="flex-1 border border-[#2a2a2a] text-sm py-2.5 rounded-lg hover:bg-[#222222] transition-colors">
                Pular
              </button>
              <button
                onClick={() => { save({ post_link: postLinkInput.trim() || null }); setShowPostLinkModal(false) }}
                className="flex-1 bg-[#22c55e] hover:bg-[#16a34a] text-white text-sm py-2.5 rounded-lg transition-colors font-medium"
              >
                Salvar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// â"€â"€ NewPostModal â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€
// Sentinela pro "cliente" OWL Creative Club (posts internos, sem cliente) — precisa
// ser distinto de "" pra podermos exigir que o campo seja escolhido de propósito.
const NO_CLIENT_VALUE = '__aura__'

function NewPostModal({ clients, activeClientId, onClose, onCreated }: {
  clients: Client[]
  activeClientId: string | null
  onClose: () => void
  onCreated: (p: ContentPost) => void
}) {
  const [form, setForm] = useState({
    client_id:      activeClientId ?? '',
    title:          '',
    platform:       'instagram',
    content_type:   '',
    status:         '',
    scheduled_date: '',
    scheduled_time: '',
    caption:        '',
    media_urls:     [] as string[],
    responsible:    '',
  })
  const [saving, setSaving]   = useState(false)
  const [createErr, setCreateErr] = useState<string | null>(null)
  const [attempted, setAttempted] = useState(false)

  const missing = {
    title:  !form.title.trim(),
    client: !form.client_id,
    type:   !form.content_type,
    status: !form.status,
    date:   !form.scheduled_date,
  }
  const hasMissing = Object.values(missing).some(Boolean)
  const errClass = (m: boolean) => attempted && m ? 'border-[#ef4444] focus:border-[#ef4444]' : 'border-[#2a2a2a] focus:border-[#efefef]'

  async function create() {
    if (hasMissing) { setAttempted(true); return }
    setSaving(true)
    setCreateErr(null)
    const res = await fetch('/api/content', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id:      form.client_id === NO_CLIENT_VALUE ? null : form.client_id,
        title:          form.title,
        platform:       form.platform,
        content_type:   form.content_type,
        status:         form.status,
        scheduled_date: form.scheduled_date,
        scheduled_time: form.scheduled_time || null,
        caption:        form.caption        || null,
        media_urls:     form.media_urls,
        media_url:      form.media_urls[0]  || null,
        responsible:    form.responsible    || null,
        result: {},
      }),
    })
    if (res.ok) { const post = await res.json(); onCreated(post) }
    else { const j = await res.json().catch(() => ({})); setCreateErr(j.error ?? `Erro ${res.status}`) }
    setSaving(false)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center" onClick={onClose}>
      <div className="absolute inset-0 bg-black/60" />
      <div
        className="relative bg-[#111111] border border-[#2a2a2a] rounded-2xl p-6 w-full max-w-md shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-5">
          <h3 className="font-semibold">Novo Post</h3>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground transition-colors">
            <X size={16} />
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-[10px] text-muted-foreground mb-1.5 uppercase tracking-wider">Título <span className="text-[#ef4444]">*</span></label>
            <input
              value={form.title}
              onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
              onKeyDown={e => e.key === 'Enter' && create()}
              autoFocus
              placeholder="Ex: Feed semana 3 - Campanha verao"
              className={`w-full bg-[#1a1a1a] border rounded-lg px-3 py-2.5 text-sm focus:outline-none transition-colors placeholder:text-muted-foreground/40 ${errClass(missing.title)}`}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-[10px] text-muted-foreground mb-1.5 uppercase tracking-wider">Cliente <span className="text-[#ef4444]">*</span></label>
              <select
                value={form.client_id}
                onChange={e => setForm(f => ({ ...f, client_id: e.target.value }))}
                className={`w-full bg-[#1a1a1a] border rounded-lg px-2 py-2.5 text-sm focus:outline-none transition-colors ${errClass(missing.client)}`}
              >
                <option value="" disabled>Selecione...</option>
                <option value={NO_CLIENT_VALUE}>OWL Creative Club (interno)</option>
                {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[10px] text-muted-foreground mb-1.5 uppercase tracking-wider">Plataforma</label>
              <select
                value={form.platform}
                onChange={e => setForm(f => ({ ...f, platform: e.target.value }))}
                className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-2 py-2.5 text-sm focus:outline-none focus:border-[#efefef] transition-colors"
              >
                {PLATFORMS.map(p => <option key={p.key} value={p.key}>{p.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[10px] text-muted-foreground mb-1.5 uppercase tracking-wider">Tipo de conteúdo <span className="text-[#ef4444]">*</span></label>
              <select
                value={form.content_type}
                onChange={e => setForm(f => ({ ...f, content_type: e.target.value }))}
                className={`w-full bg-[#1a1a1a] border rounded-lg px-2 py-2.5 text-sm focus:outline-none transition-colors ${errClass(missing.type)}`}
              >
                <option value="" disabled>Selecione...</option>
                {CONTENT_TYPES.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[10px] text-muted-foreground mb-1.5 uppercase tracking-wider">Status <span className="text-[#ef4444]">*</span></label>
              <select
                value={form.status}
                onChange={e => setForm(f => ({ ...f, status: e.target.value }))}
                className={`w-full bg-[#1a1a1a] border rounded-lg px-2 py-2.5 text-sm focus:outline-none transition-colors ${errClass(missing.status)}`}
              >
                <option value="" disabled>Selecione...</option>
                {STATUSES.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[10px] text-muted-foreground mb-1.5 uppercase tracking-wider">Responsável</label>
              <select
                value={form.responsible}
                onChange={e => setForm(f => ({ ...f, responsible: e.target.value }))}
                className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-2 py-2.5 text-sm focus:outline-none focus:border-[#efefef] transition-colors"
              >
                <option value="">Sem responsável</option>
                {PARTNERS.map(p => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-[10px] text-muted-foreground mb-1.5 uppercase tracking-wider">Data agendada <span className="text-[#ef4444]">*</span></label>
              <input
                type="date"
                value={form.scheduled_date}
                onChange={e => setForm(f => ({ ...f, scheduled_date: e.target.value }))}
                className={`w-full bg-[#1a1a1a] border rounded-lg px-3 py-2.5 text-sm focus:outline-none transition-colors ${errClass(missing.date)}`}
              />
            </div>
            <div>
              <label className="block text-[10px] text-muted-foreground mb-1.5 uppercase tracking-wider">Horário <span className="normal-case text-muted-foreground/50">(opcional)</span></label>
              <input
                type="time"
                value={form.scheduled_time}
                onChange={e => setForm(f => ({ ...f, scheduled_time: e.target.value }))}
                className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-[#efefef] transition-colors"
              />
            </div>
          </div>
          <div>
            <label className="block text-[10px] text-muted-foreground mb-1.5 uppercase tracking-wider">Imagens do post</label>
            <CarouselUpload
              values={form.media_urls}
              onChange={urls => setForm(f => ({ ...f, media_urls: urls }))}
            />
          </div>
          <div>
            <label className="block text-[10px] text-muted-foreground mb-1.5 uppercase tracking-wider">Legenda (opcional)</label>
            <textarea
              value={form.caption}
              onChange={e => setForm(f => ({ ...f, caption: e.target.value }))}
              rows={2}
              placeholder="Previa da legenda..."
              className="w-full bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#efefef] transition-colors resize-none placeholder:text-muted-foreground/40"
            />
          </div>
        </div>

        {attempted && hasMissing && (
          <p className="mt-4 text-xs text-[#ef4444] bg-[#ef4444]/10 rounded-lg px-3 py-2">
            Preencha os campos obrigatórios: {[
              missing.title && 'título',
              missing.client && 'cliente',
              missing.type && 'tipo de conteúdo',
              missing.status && 'status',
              missing.date && 'data agendada',
            ].filter(Boolean).join(', ')}
          </p>
        )}
        {createErr && (
          <p className="mt-4 text-xs text-[#ef4444] bg-[#ef4444]/10 rounded-lg px-3 py-2">{createErr}</p>
        )}
        <div className="flex gap-3 mt-4">
          <button onClick={onClose} className="flex-1 py-2.5 text-sm text-muted-foreground hover:text-foreground border border-[#2a2a2a] rounded-lg transition-colors">
            Cancelar
          </button>
          <button
            onClick={create}
            disabled={saving}
            className="flex-1 py-2.5 text-sm bg-[#efefef] hover:bg-[#d9d9d9] text-[#111111] rounded-lg transition-colors disabled:opacity-40 font-medium"
          >
            {saving ? 'Criando...' : 'Criar Post'}
          </button>
        </div>
      </div>
    </div>
  )
}

// â"€â"€ ContentCalendar â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€
const CALENDAR_LONG_PRESS_MS = 400
const WEEKDAY_FULL = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']

// true no celular (tela menor que 768px)
function useIsMobile() {
  return useSyncExternalStore(
    cb => { const m = window.matchMedia('(max-width: 767px)'); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb) },
    () => window.matchMedia('(max-width: 767px)').matches,
    () => false,
  )
}

function ContentCalendar({ posts, month, year, onPostClick, onPostMoved }: {
  posts: ContentPost[]
  month: number
  year: number
  onPostClick: (p: ContentPost) => void
  onPostMoved: (postId: string, newDate: string) => void
}) {
  const firstDay    = new Date(year, month, 1).getDay()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const today       = new Date()

  const [activeDrag, setActiveDrag] = useState<ContentPost | null>(null)
  const [dragPos, setDragPos]       = useState({ x: 0, y: 0 })
  const [overDay, setOverDay]       = useState<number | null>(null)
  // pointerId -1 = toque (celular)
  const pendingDrag = useRef<{ post: ContentPost; x: number; y: number; pointerId: number; el: HTMLElement } | null>(null)
  const lastDragEnd = useRef(0)
  const isMobile = useIsMobile()
  // celular: dia escolhido no calendário (a lista do dia aparece embaixo)
  const [picked, setPicked] = useState<{ key: string; day: number } | null>(null)
  const isDraggingRef = useRef(false)
  const overDayRef     = useRef<number | null>(null)
  const dayRefs         = useRef<Map<number, Element>>(new Map())
  const longPressTimer  = useRef<ReturnType<typeof setTimeout> | null>(null)

  const byDay: Record<number, ContentPost[]> = {}
  for (const post of posts) {
    const d = postDate(post)
    if (!d) continue
    const [y, m, day] = d.split('-').map(Number)
    if (y === year && m - 1 === month) {
      if (!byDay[day]) byDay[day] = []
      byDay[day].push(post)
    }
  }

  // Registro no dia original dos posts reagendados (prova de que estava previsto ali)
  const ghostByDay: Record<number, ContentPost[]> = {}
  for (const post of posts) {
    const o = post.original_scheduled_date
    if (!o || o === post.scheduled_date) continue
    const [y, m, day] = o.split('-').map(Number)
    if (y === year && m - 1 === month) (ghostByDay[day] ??= []).push(post)
  }

  const cells: (number | null)[] = []
  for (let i = 0; i < firstDay; i++) cells.push(null)
  for (let d = 1; d <= daysInMonth; d++) cells.push(d)
  while (cells.length % 7 !== 0) cells.push(null)

  const isToday = (d: number) =>
    d === today.getDate() && month === today.getMonth() && year === today.getFullYear()

  function clearLongPressTimer() {
    if (longPressTimer.current) { clearTimeout(longPressTimer.current); longPressTimer.current = null }
  }

  function armDrag() {
    const p = pendingDrag.current
    if (!p) return
    isDraggingRef.current = true
    if (p.pointerId >= 0) p.el.setPointerCapture(p.pointerId)
    else navigator.vibrate?.(15) // no celular: um toque de vibração avisa que pegou o post
    setActiveDrag(p.post)
    setDragPos({ x: p.x, y: p.y })
  }

  // No celular a rolagem é a do próprio navegador (com inércia). Para arrastar um post,
  // segura parado por ~0,4s: aí a rolagem trava só durante o arraste (listener abaixo).
  useEffect(() => {
    const block = (e: TouchEvent) => { if (isDraggingRef.current && e.cancelable) e.preventDefault() }
    document.addEventListener('touchmove', block, { passive: false })
    return () => document.removeEventListener('touchmove', block)
  }, [])

  // Mouse (computador): arrasta direto, depois de mexer 8px
  function startDrag(e: React.PointerEvent, post: ContentPost) {
    if (e.pointerType !== 'mouse') return
    const el = e.currentTarget as HTMLElement
    pendingDrag.current = { post, x: e.clientX, y: e.clientY, pointerId: e.pointerId, el }
    isDraggingRef.current = false
  }

  function moveDrag(e: React.PointerEvent) {
    if (e.pointerType !== 'mouse') return
    const p = pendingDrag.current
    if (!p) return
    if (!isDraggingRef.current) {
      if (Math.hypot(e.clientX - p.x, e.clientY - p.y) < 8) return
      armDrag()
    }
    trackDrag(e.clientX, e.clientY)
  }

  // Toque (celular): segurar parado arma o arraste; se mexer antes, é rolagem normal
  function touchStart(e: React.TouchEvent, post: ContentPost) {
    const t = e.touches[0]
    if (!t || e.touches.length > 1) return
    const p = { post, x: t.clientX, y: t.clientY, pointerId: -1, el: e.currentTarget as HTMLElement }
    pendingDrag.current = p
    isDraggingRef.current = false
    clearLongPressTimer()
    longPressTimer.current = setTimeout(() => {
      longPressTimer.current = null
      if (pendingDrag.current === p) armDrag()
    }, CALENDAR_LONG_PRESS_MS)
  }

  function touchMove(e: React.TouchEvent) {
    const t = e.touches[0]
    const p = pendingDrag.current
    if (!t || !p) return
    if (!isDraggingRef.current) {
      if (Math.hypot(t.clientX - p.x, t.clientY - p.y) > 10) { clearLongPressTimer(); pendingDrag.current = null }
      return
    }
    trackDrag(t.clientX, t.clientY)
  }

  function trackDrag(x: number, y: number) {
    setDragPos({ x, y })
    let found: number | null = null
    for (const [day, el] of dayRefs.current.entries()) {
      const r = el.getBoundingClientRect()
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) { found = day; break }
    }
    overDayRef.current = found
    setOverDay(found)
  }

  function endDrag() {
    clearLongPressTimer()
    const p = pendingDrag.current
    if (isDraggingRef.current) lastDragEnd.current = Date.now()
    if (isDraggingRef.current && p && overDayRef.current) {
      const newDate = `${year}-${String(month + 1).padStart(2, '0')}-${String(overDayRef.current).padStart(2, '0')}`
      if (newDate !== postDate(p.post)) onPostMoved(p.post.id, newDate)
    }
    pendingDrag.current = null; isDraggingRef.current = false
    setActiveDrag(null); setOverDay(null); overDayRef.current = null
  }

  if (isMobile) {
    const monthKey = `${year}-${month}`
    const inMonthToday = today.getMonth() === month && today.getFullYear() === year ? today.getDate() : null
    const firstWithPosts = Object.keys(byDay).map(Number).sort((a, b) => a - b)[0]
    const selDay = picked?.key === monthKey ? picked.day : (inMonthToday ?? firstWithPosts ?? 1)
    const dayPosts = byDay[selDay] ?? []
    const dayGhosts = ghostByDay[selDay] ?? []
    const selDate = new Date(year, month, selDay)
    return (
      <div className="space-y-3">
        <div className="bg-[#111111] border border-[#1f1f1f] rounded-2xl overflow-hidden">
          <div className="grid grid-cols-7 border-b border-[#1f1f1f]">
            {DAY_NAMES.map(d => <div key={d} className="text-center text-[10px] text-muted-foreground uppercase py-2">{d.slice(0, 3)}</div>)}
          </div>
          <div className="grid grid-cols-7">
            {cells.map((day, i) => {
              if (!day) return <div key={i} className="min-h-[54px] bg-[#0c0c0c] border-b border-[#1a1a1a]" />
              const list = byDay[day] ?? []
              const sel = day === selDay
              return (
                <button key={i} type="button" onClick={() => setPicked({ key: monthKey, day })}
                  className={`min-h-[54px] flex flex-col items-center pt-1.5 gap-1 border-b border-[#1a1a1a] transition-colors touch-manipulation ${sel ? 'bg-[#efefef]/10' : 'active:bg-[#1a1a1a]'}`}>
                  <span className={`text-xs w-6 h-6 flex items-center justify-center rounded-full font-medium ${
                    isToday(day) ? 'bg-[#efefef] text-[#111111]' : sel ? 'ring-1 ring-[#efefef] text-foreground' : list.length ? 'text-foreground' : 'text-muted-foreground'
                  }`}>{day}</span>
                  <span className="flex items-center gap-0.5 flex-wrap justify-center px-0.5">
                    {list.slice(0, 4).map(p => <span key={p.id} className="w-1.5 h-1.5 rounded-full" style={{ background: sInfo(p.status).color }} />)}
                    {list.length > 4 && <span className="text-[8px] text-muted-foreground leading-none">+{list.length - 4}</span>}
                    {(ghostByDay[day]?.length ?? 0) > 0 && <span className="w-1.5 h-1.5 rounded-full ring-1 ring-[#f59e0b]" />}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        <div className="bg-[#111111] border border-[#1f1f1f] rounded-2xl overflow-hidden">
          <p className="px-4 py-3 text-xs font-medium border-b border-[#1f1f1f]">
            {WEEKDAY_FULL[selDate.getDay()]}, {selDay} de {MONTH_NAMES[month].toLowerCase()}
            <span className="text-muted-foreground font-normal"> · {dayPosts.length} {dayPosts.length === 1 ? 'post' : 'posts'}</span>
          </p>
          {dayPosts.length === 0 && dayGhosts.length === 0 && <p className="px-4 py-6 text-xs text-muted-foreground text-center">Nenhum post neste dia.</p>}
          {dayPosts.map(post => {
            const thumb = post.media_urls?.[0] ?? post.media_url
            const si = sInfo(post.status)
            return (
              <button key={post.id} type="button" onClick={() => onPostClick(post)}
                className="w-full flex items-center gap-3 px-4 py-2.5 border-b border-[#1a1a1a] last:border-b-0 text-left active:bg-[#1a1a1a] touch-manipulation">
                <div className="w-12 h-12 rounded-lg overflow-hidden bg-[#1a1a1a] shrink-0" style={{ borderLeft: `3px solid ${si.color}` }}>
                  {thumb && (isVideoUrl(thumb)
                    ? <video src={post.cover_url ? thumb : videoPosterSrc(thumb)} poster={post.cover_url ?? undefined} className="w-full h-full object-cover pointer-events-none" muted playsInline preload="metadata" />
                    : <img src={toDirectImageUrl(thumb)} alt="" className="w-full h-full object-cover pointer-events-none" onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none' }} />)}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate" style={{ color: pColor(post.platform) }}>{displayTitle(post.title, post.content_type)}</p>
                  <p className="text-[11px] mt-0.5 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full" style={{ background: si.color }} />
                    <span style={{ color: si.color }}>{si.label}</span>
                    {post.original_scheduled_date && post.original_scheduled_date !== post.scheduled_date && <span className="text-[#f59e0b]">· reagendado</span>}
                  </p>
                </div>
                <ChevronRight size={14} className="text-muted-foreground shrink-0" />
              </button>
            )
          })}
          {dayGhosts.map(post => (
            <button key={`g-${post.id}`} type="button" onClick={() => onPostClick(post)}
              className="w-full text-left px-4 py-2.5 border-t border-dashed border-[#f59e0b]/40 bg-[#f59e0b]/5 active:bg-[#f59e0b]/10">
              <p className="text-[11px] font-semibold text-[#f59e0b]">↪ Reagendado p/ {post.scheduled_date ? `${post.scheduled_date.slice(8, 10)}/${post.scheduled_date.slice(5, 7)}` : '—'}</p>
              <p className="text-xs text-muted-foreground line-through truncate">{displayTitle(post.title, post.content_type)}</p>
              {post.reschedule_reason && <p className="text-[10px] text-muted-foreground/80 truncate">{post.reschedule_reason}</p>}
            </button>
          ))}
        </div>
        <p className="text-[10px] text-muted-foreground text-center">Para mudar a data, abra o post e use “Reagendar”.</p>
      </div>
    )
  }

  return (
    <div className="bg-[#111111] border border-[#1f1f1f] rounded-2xl overflow-hidden">
      {/* day headers */}
      <div className="grid grid-cols-7 border-b border-[#1f1f1f]">
        {DAY_NAMES.map(d => (
          <div key={d} className="text-center text-[10px] text-muted-foreground uppercase tracking-wider py-3">
            {d}
          </div>
        ))}
      </div>
      {/* cells */}
      <div className="grid grid-cols-7">
        {cells.map((day, i) => {
          const isLast = i % 7 === 6
          return (
            <div
              key={i}
              ref={el => { if (day) { if (el) dayRefs.current.set(day, el); else dayRefs.current.delete(day) } }}
              className={`min-h-[110px] p-1.5 border-b transition-colors ${isLast ? '' : 'border-r border-r-[#1a1a1a]'} ${
                day && overDay === day ? 'bg-[#efefef]/10 border-b-[#efefef]/40' : day ? 'border-b-[#1a1a1a]' : 'bg-[#0c0c0c] border-b-[#1a1a1a]'
              }`}
            >
              {day && (
                <>
                  <div className={`text-[11px] w-5 h-5 flex items-center justify-center rounded-full mb-1 font-medium ${
                    isToday(day) ? 'bg-[#efefef] text-[#111111]' : 'text-muted-foreground'
                  }`}>
                    {day}
                  </div>
                  <div className="space-y-0.5">
                    {(byDay[day] ?? []).slice(0, 3).map(post => (
                      <button
                        key={post.id}
                        onPointerDown={e => startDrag(e, post)}
                        onPointerMove={moveDrag}
                        onPointerUp={e => { if (e.pointerType === 'mouse') endDrag() }}
                        onTouchStart={e => touchStart(e, post)}
                        onTouchMove={touchMove}
                        onTouchEnd={endDrag}
                        onTouchCancel={endDrag}
                        onContextMenu={e => e.preventDefault()}
                        onClick={() => { if (!isDraggingRef.current && Date.now() - lastDragEnd.current > 400) onPostClick(post) }}
                        onDragStart={e => e.preventDefault()}
                        style={{
                          background: sInfo(post.status).color + '18',
                          borderLeft: `3px solid ${sInfo(post.status).color}`,
                          touchAction: 'manipulation',
                          WebkitTouchCallout: 'none',
                          opacity: activeDrag?.id === post.id ? 0.35 : 1,
                        }}
                        className={`w-full text-left rounded overflow-hidden hover:opacity-80 transition-opacity cursor-grab active:cursor-grabbing select-none ${
                          isToday(day) ? 'ring-1 ring-[#efefef]' : ''
                        }`}
                        title={`${displayTitle(post.title, post.content_type)} - ${sInfo(post.status).label}${isToday(day) ? ' - Hoje' : ''}`}
                      >
                        {(() => {
                          const thumb = post.media_urls?.[0] ?? post.media_url
                          const count = post.media_urls?.length ?? (post.media_url ? 1 : 0)
                          return thumb ? (
                            <div className="relative">
                              {isVideoUrl(thumb) ? (
                                <video src={post.cover_url ? thumb : videoPosterSrc(thumb)} poster={post.cover_url ?? undefined} className="w-full h-14 object-cover pointer-events-none" muted playsInline preload="metadata" draggable={false} />
                              ) : (
                                <img src={toDirectImageUrl(thumb)} alt="" draggable={false} className="w-full h-14 object-cover pointer-events-none"
                                  onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none' }} />
                              )}
                              {count > 1 && (
                                <span className="absolute bottom-0.5 right-0.5 bg-black/70 text-[8px] text-white px-1 rounded">⊞ {count}</span>
                              )}
                            </div>
                          ) : null
                        })()}
                        <div className="flex items-center justify-between px-1.5 py-0.5 gap-1">
                          <div className="flex items-center gap-1 min-w-0 flex-1">
                            <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: sInfo(post.status).color }} />
                            <p
                              className="text-[10px] truncate leading-tight font-medium"
                              style={{ color: pColor(post.platform) }}
                            >
                              {displayTitle(post.title, post.content_type)}
                            </p>
                          </div>
                          {post.responsible && (
                            <span className="text-[8px] text-muted-foreground shrink-0 leading-tight">
                              {post.responsible.slice(0, 2).toUpperCase()}
                            </span>
                          )}
                        </div>
                      </button>
                    ))}
                    {(byDay[day]?.length ?? 0) > 3 && (
                      <p className="text-[9px] text-muted-foreground pl-1">
                        +{(byDay[day]?.length ?? 0) - 3} mais
                      </p>
                    )}
                    {(ghostByDay[day] ?? []).map(post => (
                      <button
                        key={`ghost-${post.id}`}
                        onClick={() => onPostClick(post)}
                        title={`${displayTitle(post.title, post.content_type)} estava previsto para este dia e foi reagendado para ${post.scheduled_date ? fmtBR(post.scheduled_date) : 'outra data'}${post.reschedule_reason ? ` · Motivo: ${post.reschedule_reason}` : ''}`}
                        className="w-full text-left rounded border border-dashed border-[#f59e0b]/50 bg-[#f59e0b]/5 px-1.5 py-1 hover:bg-[#f59e0b]/10 transition-colors"
                      >
                        <p className="text-[9px] font-semibold text-[#f59e0b] leading-tight">↪ Reagendado p/ {post.scheduled_date ? `${post.scheduled_date.slice(8, 10)}/${post.scheduled_date.slice(5, 7)}` : '—'}</p>
                        <p className="text-[9px] text-muted-foreground truncate leading-tight line-through">{displayTitle(post.title, post.content_type)}</p>
                        {post.reschedule_reason && <p className="text-[8px] text-muted-foreground/80 truncate leading-tight">{post.reschedule_reason}</p>}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          )
        })}
      </div>

      {/* Ghost card durante o arrasto */}
      {activeDrag && (
        <div
          style={{
            position: 'fixed',
            left: dragPos.x - 70,
            top: dragPos.y - 20,
            width: 140,
            zIndex: 9999,
            pointerEvents: 'none',
            transform: 'rotate(2deg)',
          }}
          className="bg-[#111111] border border-[#efefef] rounded-lg px-2.5 py-2 shadow-2xl opacity-95"
        >
          <p className="text-[10px] font-medium truncate" style={{ color: pColor(activeDrag.platform) }}>{activeDrag.title}</p>
        </div>
      )}
    </div>
  )
}

// â"€â"€ ContentList â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€
function ContentList({ posts, showClient, onPostClick, expandPast = false }: {
  posts: ContentPost[]
  showClient: boolean
  onPostClick: (p: ContentPost) => void
  expandPast?: boolean
}) {
  const [showPastState, setShowPast] = useState(false)
  // com filtro ou pesquisa, os anteriores já aparecem abertos (é lá que fica o conteúdo de meses atrás)
  const showPast = showPastState || expandPast

  if (posts.length === 0) {
    return (
      <div className="bg-[#111111] border border-[#1f1f1f] rounded-2xl flex items-center justify-center h-40">
        <p className="text-sm text-muted-foreground">Nenhum post encontrado</p>
      </div>
    )
  }

  const todayStr = localTodayStr()
  // Sem data (raro, posts antigos) entra junto com os futuros, no final da fila
  const withDate = posts.map(p => ({ post: p, date: postDate(p) ?? '9999-99-99' }))
  const todayPosts  = withDate.filter(x => x.date === todayStr).map(x => x.post)
  const futurePosts = withDate.filter(x => x.date > todayStr).sort((a, b) => a.date.localeCompare(b.date)).map(x => x.post)
  const pastPosts   = withDate.filter(x => x.date < todayStr).sort((a, b) => b.date.localeCompare(a.date)).map(x => x.post)

  function renderRow(post: ContentPost, highlightToday: boolean) {
    const si   = sInfo(post.status)
    const date = postDate(post)
    const hasResults = post.result && Object.values(post.result).some(v => v > 0)
    const topResults = hasResults
      ? Object.entries(post.result).filter(([, v]) => v > 0).slice(0, 3)
      : []
    const rf = RESULT_FIELDS[post.platform] ?? DEFAULT_RESULT_FIELDS

    return (
      <button
        key={post.id}
        onClick={() => onPostClick(post)}
        className={`w-full px-5 py-4 hover:bg-[#1a1a1a] transition-colors text-left flex items-center gap-4 ${
          highlightToday ? 'bg-[#efefef]/[0.07] border-l-2 border-l-[#efefef]' : ''
        }`}
      >
        {/* plataforma */}
        <span
          className="shrink-0 text-[10px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap"
          style={{ background: pColor(post.platform) + '28', color: pColor(post.platform) }}
        >
          {pLabel(post.platform)}
        </span>

        {/* main */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            {highlightToday && (
              <span className="shrink-0 text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#efefef] text-[#111111]">
                Hoje
              </span>
            )}
            <p className="text-sm font-medium truncate">{displayTitle(post.title, post.content_type)}</p>
            {showClient && post.clients && (
              <span className="text-[10px] text-muted-foreground/60 shrink-0">{post.clients.name}</span>
            )}
          </div>
          {post.caption && (
            <p className="text-xs text-muted-foreground truncate mt-0.5">{post.caption}</p>
          )}
          {topResults.length > 0 && (
            <p className="text-[10px] text-[#22c55e] mt-0.5">
              {topResults.map(([k, v]) => {
                const label = rf.find(f => f.key === k)?.label ?? k
                return `${v.toLocaleString('pt-BR')} ${label.toLowerCase()}`
              }).join(' · ')}
            </p>
          )}
        </div>

        {/* responsável */}
        {post.responsible && (
          <span className="hidden sm:inline shrink-0 text-[10px] text-muted-foreground bg-[#1a1a1a] px-2 py-0.5 rounded-full whitespace-nowrap">
            {post.responsible}
          </span>
        )}

        {/* status */}
        <div className="shrink-0 flex flex-col items-end gap-1">
          <span
            className="text-[10px] font-medium px-2 py-0.5 rounded-full whitespace-nowrap"
            style={{ background: si.color + '22', color: si.color }}
          >
            {si.label}
          </span>
          {post.caption_edited_by_client && (
            <span className="text-[9px] font-medium px-2 py-0.5 rounded-full whitespace-nowrap bg-[#efefef]/15 text-[#efefef]">
              Legenda ajustada
            </span>
          )}
          {post.original_scheduled_date && post.original_scheduled_date !== post.scheduled_date && (
            <span title={post.reschedule_reason ?? undefined} className="text-[9px] font-medium px-2 py-0.5 rounded-full whitespace-nowrap bg-[#f59e0b]/15 text-[#f59e0b]">
              Reagendado · era {post.original_scheduled_date.slice(8, 10)}/{post.original_scheduled_date.slice(5, 7)}
            </span>
          )}
        </div>

        {/* data */}
        <span className="shrink-0 text-xs text-muted-foreground w-[95px] text-right">
          {date ? formatDate(date) : '—'}{post.scheduled_time && <span className="block text-[10px] opacity-70">{post.scheduled_time.slice(0, 5)}</span>}
        </span>

      </button>
    )
  }

  return (
    <div className="bg-[#111111] border border-[#1f1f1f] rounded-2xl overflow-hidden">
      <div className="divide-y divide-[#1a1a1a]">
        {todayPosts.map(post => renderRow(post, true))}
        {futurePosts.map(post => renderRow(post, false))}
      </div>

      {pastPosts.length > 0 && (
        <div className="border-t border-[#1a1a1a]">
          <button
            onClick={() => setShowPast(v => !v)}
            className="w-full px-5 py-3 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-[#1a1a1a] transition-colors flex items-center justify-center gap-1.5"
          >
            {showPast ? 'Ocultar anteriores' : `Ver anteriores (${pastPosts.length})`}
            <ChevronDown size={14} className={`transition-transform ${showPast ? 'rotate-180' : ''}`} />
          </button>
          {showPast && (
            <div className="divide-y divide-[#1a1a1a] border-t border-[#1a1a1a]">
              {pastPosts.map(post => renderRow(post, false))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// â"€â"€ MetricasView â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€
function aggMonth(posts: ContentPost[], y: number, m: number) {
  const filtered = posts.filter(p => {
    if (p.status !== 'publicado') return false
    const d = p.published_at ? p.published_at.split('T')[0] : p.scheduled_date
    if (!d) return false
    const [py, pm] = d.split('-').map(Number)
    return py === y && pm - 1 === m
  })
  const curtidas     = filtered.reduce((s, p) => s + (p.result?.curtidas     ?? 0), 0)
  const comentarios  = filtered.reduce((s, p) => s + (p.result?.comentarios  ?? 0), 0)
  const salvamentos  = filtered.reduce((s, p) => s + (p.result?.salvamentos  ?? 0), 0)
  const alcance      = filtered.reduce((s, p) => s + (p.result?.alcance      ?? 0), 0)
  const impressoes   = filtered.reduce((s, p) => s + (p.result?.impressoes   ?? 0), 0)
  const engagements  = curtidas + comentarios + salvamentos
  const rate         = alcance > 0 ? parseFloat((engagements / alcance * 100).toFixed(2)) : 0
  return { total: filtered.length, curtidas, comentarios, salvamentos, alcance, impressoes, engagements, rate, posts: filtered }
}

function MetricasView({ posts, month, year }: { posts: ContentPost[]; month: number; year: number }) {
  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(year, month - (5 - i), 1)
    return { year: d.getFullYear(), month: d.getMonth(), label: MONTH_NAMES[d.getMonth()].slice(0, 3) }
  })

  const chartData = months.map(m => {
    const a = aggMonth(posts, m.year, m.month)
    return { name: m.label, taxa: a.rate, curtidas: a.curtidas, posts: a.total }
  })

  const cur = aggMonth(posts, year, month)
  const prev = aggMonth(posts, month === 0 ? year - 1 : year, month === 0 ? 11 : month - 1)
  const rateDiff = cur.rate - prev.rate

  const noData = cur.total === 0 && chartData.every(d => d.taxa === 0 && d.curtidas === 0)

  return (
    <div className="space-y-5">
      {/* KPI row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: 'Posts publicados',   value: String(cur.total),                          color: '#22c55e' },
          { label: 'Curtidas totais',    value: cur.curtidas.toLocaleString('pt-BR'),        color: '#e1306c' },
          { label: 'Alcance total',      value: cur.alcance.toLocaleString('pt-BR'),         color: '#efefef' },
          { label: 'Taxa de engajamento',value: cur.rate.toFixed(2) + '%',                  color: '#f59e0b',
            sub: prev.rate > 0 ? (rateDiff >= 0 ? '+' : '') + rateDiff.toFixed(2) + '% vs mês ant.' : undefined },
        ].map(k => (
          <div key={k.label} className="bg-[#111111] border border-[#1f1f1f] rounded-xl p-4">
            <p className="text-[11px] text-muted-foreground mb-1">{k.label}</p>
            <p className="text-2xl font-bold" style={{ color: k.color }}>{k.value}</p>
            {'sub' in k && k.sub && (
              <p className={`text-[10px] mt-1 ${rateDiff >= 0 ? 'text-[#22c55e]' : 'text-[#ef4444]'}`}>{k.sub}</p>
            )}
          </div>
        ))}
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Engagement rate trend */}
        <div className="bg-[#111111] border border-[#1f1f1f] rounded-2xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <TrendingUp size={13} className="text-[#efefef]" />
            <h3 className="text-sm font-medium">Taxa de engajamento â€" 6 meses</h3>
          </div>
          {noData ? (
            <div className="h-[180px] flex items-center justify-center">
              <p className="text-xs text-muted-foreground">Publique posts com resultados para ver o gráfico</p>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={180}>
              <AreaChart data={chartData} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="engGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor="#efefef" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#efefef" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#555' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#555' }} axisLine={false} tickLine={false} tickFormatter={v => v + '%'} />
                <Tooltip
                  contentStyle={{ background: '#1a1a1a', border: '1px solid #2a2a2a', borderRadius: 8, fontSize: 12 }}
                  formatter={(v: unknown) => [Number(v).toFixed(2) + '%', 'Engajamento']}
                  labelStyle={{ color: '#888' }}
                />
                <Area type="monotone" dataKey="taxa" stroke="#efefef" strokeWidth={2} fill="url(#engGrad)" dot={{ fill: '#efefef', r: 3 }} />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Curtidas bar chart */}
        <div className="bg-[#111111] border border-[#1f1f1f] rounded-2xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <BarChart2 size={13} className="text-[#e1306c]" />
            <h3 className="text-sm font-medium">Curtidas â€" 6 meses</h3>
          </div>
          {noData ? (
            <div className="h-[180px] flex items-center justify-center">
              <p className="text-xs text-muted-foreground">Sem dados ainda</p>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={180}>
              <BarChart data={chartData} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1f1f1f" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#555' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#555' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{ background: '#1a1a1a', border: '1px solid #2a2a2a', borderRadius: 8, fontSize: 12 }}
                  formatter={(v: unknown) => [Number(v).toLocaleString('pt-BR'), 'Curtidas']}
                  labelStyle={{ color: '#888' }}
                />
                <Bar dataKey="curtidas" fill="#e1306c" fillOpacity={0.8} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Posts table */}
      <div className="bg-[#111111] border border-[#1f1f1f] rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#1a1a1a] flex items-center justify-between">
          <h3 className="text-sm font-medium">Posts publicados neste mês</h3>
          <span className="text-xs text-muted-foreground">{cur.total} post{cur.total !== 1 ? 's' : ''}</span>
        </div>
        {cur.posts.length === 0 ? (
          <div className="flex items-center justify-center h-24">
            <p className="text-sm text-muted-foreground">Nenhum post publicado neste mês</p>
          </div>
        ) : (
          <div className="divide-y divide-[#1a1a1a]">
            {cur.posts.map(post => {
              const c   = post.result?.curtidas    ?? 0
              const al  = post.result?.alcance     ?? 0
              const co  = post.result?.comentarios ?? 0
              const sa  = post.result?.salvamentos ?? 0
              const rate = al > 0 ? ((c + co + sa) / al * 100).toFixed(1) : null
              return (
                <div key={post.id} className="px-5 py-3 flex items-center gap-3">
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0"
                    style={{ background: pColor(post.platform) + '28', color: pColor(post.platform) }}>
                    {pLabel(post.platform)}
                  </span>
                  <p className="text-sm flex-1 truncate">{displayTitle(post.title, post.content_type)}</p>
                  <div className="hidden sm:flex items-center gap-4 text-xs text-muted-foreground shrink-0">
                    {c  > 0 && <span>â™¥ {c.toLocaleString('pt-BR')}</span>}
                    {al > 0 && <span>ðŸ' {al.toLocaleString('pt-BR')}</span>}
                    {co > 0 && <span>ðŸ'¬ {co.toLocaleString('pt-BR')}</span>}
                  </div>
                  {rate && (
                    <span className="text-[11px] font-semibold text-[#f59e0b] shrink-0">{rate}%</span>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

// ── ShareModal ────────────────────────────────────────────────────────────────
function ShareModal({ client, onClose }: { client: Client; onClose: () => void }) {
  const [token, setToken] = useState<string | null>(null)
  const [slug, setSlug] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [regenerating, setRegenerating] = useState(false)
  const [copied, setCopied] = useState(false)
  const [unlockedMonth, setUnlockedMonth] = useState<string | null>(client.content_unlocked_month ?? null)
  const [unlocking, setUnlocking] = useState(false)
  const [sharingSchedule, setSharingSchedule] = useState(client.project_sharing_enabled === true)
  const [savingSharing, setSavingSharing] = useState(false)

  const loadToken = useCallback(async () => {
    const res = await fetch(`/api/clients/${client.id}/share-link`).catch(() => null)
    if (res?.ok) { const d = await res.json(); setToken(d.token); setSlug(d.slug ?? null) }
    setLoading(false)
  }, [client.id])

  useEffect(() => { loadToken() }, [loadToken])

  const url = slug ? `${window.location.origin}/${slug}` : token ? `${window.location.origin}/publico/${token}` : ''

  function copyLink() {
    navigator.clipboard.writeText(url)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  async function regenerate() {
    if (!confirm('Isso invalida o link atual — quem tiver o link antigo perde o acesso. Continuar?')) return
    setRegenerating(true)
    const res = await fetch(`/api/clients/${client.id}/share-link`, { method: 'POST' })
    if (res.ok) { const d = await res.json(); setToken(d.token); setSlug(d.slug ?? null) }
    setRegenerating(false)
  }

  const currentEffective = effectiveUnlockedMonth(unlockedMonth)
  const nextMonth = nextMonthStr()
  const nextAlreadyUnlocked = currentEffective >= nextMonth
  const [nY, nM] = nextMonth.split('-').map(Number)
  const nextMonthLabel = `${MONTH_NAMES[nM - 1]} de ${nY}`
  const [cY, cM] = currentEffective.split('-').map(Number)
  const currentLabel = `${MONTH_NAMES[cM - 1]} de ${cY}`

  async function unlockNextMonth() {
    setUnlocking(true)
    const res = await fetch(`/api/clients/${client.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content_unlocked_month: nextMonth }),
    })
    if (res.ok) setUnlockedMonth(nextMonth)
    setUnlocking(false)
  }

  async function toggleSharingSchedule() {
    const next = !sharingSchedule
    setSavingSharing(true)
    const res = await fetch(`/api/clients/${client.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ project_sharing_enabled: next }),
    })
    if (res.ok) setSharingSchedule(next)
    setSavingSharing(false)
  }

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="bg-[#1a1a1a] border border-[#2a2a2a] rounded-xl w-full max-w-md p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Share2 size={15} className="text-[#efefef]" />
            <h2 className="text-sm font-semibold">Compartilhar calendário — {client.name}</h2>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X size={15} /></button>
        </div>
        <p className="text-xs text-muted-foreground">
          Link público, sem login. Mostra só o calendário de conteúdo de <strong>{client.name}</strong> — o cliente pode ver e aprovar/reprovar cada post.
        </p>
        <div className="bg-[#111111] border border-[#2a2a2a] rounded-lg px-3 py-2.5 space-y-2">
          <p className="text-xs text-muted-foreground">
            Cliente vê até <strong className="text-foreground">{currentLabel}</strong>. Meses seguintes liberam sozinhos perto do fim do mês.
          </p>
          {!nextAlreadyUnlocked && (
            <button
              onClick={unlockNextMonth}
              disabled={unlocking}
              className="text-xs text-[#efefef] hover:text-[#efefef] transition-colors disabled:opacity-50"
            >
              {unlocking ? 'Liberando...' : `Liberar ${nextMonthLabel} agora →`}
            </button>
          )}
        </div>
        <label className="flex items-center justify-between gap-3 bg-[#111111] border border-[#2a2a2a] rounded-lg px-3 py-2.5 cursor-pointer">
          <span className="text-xs">
            <span className="text-foreground font-medium">Compartilhar cronograma</span>
            <span className="block text-muted-foreground mt-0.5">Nesse mesmo link, o cliente também vê os projetos em andamento e o checklist de cada um.</span>
          </span>
          <input
            type="checkbox"
            checked={sharingSchedule}
            disabled={savingSharing}
            onChange={toggleSharingSchedule}
            className="w-4 h-4 accent-[#efefef] shrink-0"
          />
        </label>
        {loading ? (
          <div className="h-10 bg-[#111111] rounded-lg animate-pulse" />
        ) : (
          <div className="bg-[#111111] border border-[#2a2a2a] rounded-lg px-3 py-2.5 text-xs text-foreground break-all">{url}</div>
        )}
        <div className="flex gap-2">
          <button
            onClick={copyLink}
            disabled={loading}
            className={`flex-1 flex items-center justify-center gap-2 text-sm py-2.5 rounded-lg border transition-all disabled:opacity-50 ${
              copied ? 'border-[#22c55e]/40 text-[#22c55e] bg-[#22c55e]/5' : 'border-[#2a2a2a] hover:bg-[#222222]'
            }`}
          >
            {copied ? <><Check size={13} /> Copiado!</> : <><Copy size={13} /> Copiar link</>}
          </button>
          <button
            onClick={regenerate}
            disabled={loading || regenerating}
            title="Gerar novo link (invalida o atual)"
            className="flex items-center justify-center gap-2 text-sm px-3 py-2.5 rounded-lg border border-[#2a2a2a] text-muted-foreground hover:text-foreground hover:bg-[#222222] transition-colors disabled:opacity-50"
          >
            <RefreshCw size={13} className={regenerating ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>
    </div>
  )
}

// ── ConteudoPage ─────────────────────────────────────────────────────────────
// Pesquisa sem diferenciar acento nem maiúscula ("promocao" acha "Promoção")
const norm = (t: string) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
function monthKey(p: ContentPost) { return postDate(p)?.slice(0, 7) ?? null }
function monthLabel(key: string) {
  const [y, m] = key.split('-').map(Number)
  return `${MONTH_NAMES[m - 1]} ${y}`
}

export default function ConteudoPage() {
  const router = useRouter()
  const [clients, setClients]         = useState<Client[]>([])
  const [rawPosts, setPosts]          = useState<ContentPost[]>([])
  // Empresas encerradas saem do Conteúdo (abas, filtros, "Todos" e novo post); o histórico fica em "Encerradas"
  const [showEnded, setShowEnded]     = useState(false)
  const [loading, setLoading]         = useState(true)
  const [activeClient, setActiveClient] = useState<string>('todos')
  const [viewMode, setViewMode]       = useState<'calendario' | 'lista' | 'metricas'>('calendario')
  // celular: resumo por empresa começa recolhido
  const [byClientOpen, setByClientOpen] = useState(false)
  const clientTabsRef = useRef<HTMLDivElement>(null)
  function scrollClientTabs(dir: -1 | 1) {
    clientTabsRef.current?.scrollBy({ left: dir * 280, behavior: 'smooth' })
  }
  const [currentMonth, setCurrentMonth] = useState(() => {
    const now = new Date()
    return { year: now.getFullYear(), month: now.getMonth() }
  })
  const [selectedPost, setSelectedPost]     = useState<ContentPost | null>(null)
  const [showNew, setShowNew]               = useState(false)
  // filtros: tipo (reels, stories, feed...), status, mês (na lista) e pesquisa pelo nome/legenda
  const [typeFilter, setTypeFilter]         = useState<string | null>(null)
  const [statusFilter, setStatusFilter]     = useState('')
  const [listMonth, setListMonth]           = useState('')
  const [search, setSearch]                 = useState('')
  const [showShare, setShowShare]           = useState(false)
  // Posts esperando a aprovação interna (de todas as empresas), para o aviso no topo
  const [pendingInternal, setPendingInternal] = useState<ContentPost[]>([])
  const loadPending = useCallback(async () => {
    const res = await fetch('/api/content?status=aguardando_interna').catch(() => null)
    if (!res?.ok) return
    const d = await res.json()
    setPendingInternal(Array.isArray(d) ? d : [])
  }, [])
  const showInternal = useCallback(() => {
    setActiveClient('todos'); setStatusFilter('aguardando_interna'); setViewMode('lista')
  }, [])
  const loadClients = useCallback(async () => {
    const res = await fetch('/api/clients').catch(() => null)
    // veio pela notificação das 16h: abre direto a lista para aprovar
    const qs = new URLSearchParams(window.location.search)
    if (qs.has('interna')) showInternal()
    // veio pelo aviso de ajuste: abre o post direto
    const postId = qs.get('post')
    if (postId) {
      fetch(`/api/content/${postId}`).then(r => r.ok ? r.json() : null).then(p => { if (p?.id) setSelectedPost(p) }).catch(() => {})
    }
    loadPending()
    if (!res?.ok) return
    const data = await res.json()
    const sorted = Array.isArray(data)
      ? [...data].sort((a: Client, b: Client) => (a.priority ?? 999) - (b.priority ?? 999))
      : []
    setClients(sorted)
  }, [showInternal, loadPending])

  async function toggleApproval(c: Client) {
    const next = !c.content_approval_enabled
    setClients(cs => cs.map(x => x.id === c.id ? { ...x, content_approval_enabled: next } : x))
    await fetch(`/api/clients/${c.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content_approval_enabled: next }),
    })
  }

  const loadPosts = useCallback(async (clientId: string) => {
    setLoading(true)
    const url = clientId === 'todos' ? '/api/content' : `/api/content?client_id=${clientId}`
    const res = await fetch(url).catch(() => null)
    if (res?.ok) { const d = await res.json(); setPosts(Array.isArray(d) ? d : []) }
    setLoading(false)
  }, [])

  useEffect(() => { loadClients() }, [loadClients])
  useEffect(() => { loadPosts(activeClient) }, [activeClient, loadPosts])

  function onSaved(updated: ContentPost) {
    setPosts(ps => ps.map(p => p.id === updated.id ? updated : p))
    setSelectedPost(prev => prev?.id === updated.id ? updated : prev)
    loadPending()
  }

  async function onPostMoved(postId: string, newDate: string) {
    setPosts(ps => ps.map(p => p.id === postId ? { ...p, scheduled_date: newDate } : p))
    const res = await fetch(`/api/content/${postId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ scheduled_date: newDate }),
    })
    if (res.ok) { const updated = await res.json(); onSaved(updated) }
  }

  function onDeleted() {
    if (selectedPost) setPosts(ps => ps.filter(p => p.id !== selectedPost.id))
    setSelectedPost(null)
  }

  function onCreated(post: ContentPost) {
    // Refresh the tab if it's "todos" or the matching client
    if (activeClient === 'todos' || activeClient === post.client_id) {
      setPosts(ps => [post, ...ps])
    }
    setShowNew(false)
    setSelectedPost(post)
  }

  function prevMonth() {
    setCurrentMonth(({ year, month }) =>
      month === 0 ? { year: year - 1, month: 11 } : { year, month: month - 1 }
    )
  }
  function nextMonth() {
    setCurrentMonth(({ year, month }) =>
      month === 11 ? { year: year + 1, month: 0 } : { year, month: month + 1 }
    )
  }

  const isAllClients    = activeClient === 'todos'
  const activeClientObj = clients.find(c => c.id === activeClient)
  const endedClients    = clients.filter(c => c.status === 'encerrado')
  const endedIds        = new Set(endedClients.map(c => c.id))
  const liveClients     = clients.filter(c => c.status !== 'encerrado')
  const tabClients      = showEnded ? clients : clients.filter(c => c.status !== 'encerrado' || c.id === activeClient)
  const posts = isAllClients && !showEnded ? rawPosts.filter(p => !p.client_id || !endedIds.has(p.client_id)) : rawPosts

  // KPI (all loaded posts)
  const kpis = {
    total:     posts.length,
    publicado: posts.filter(p => p.status === 'publicado').length,
    agendado:  posts.filter(p => p.status === 'agendado').length,
    aprovado:  posts.filter(p => p.status === 'aprovado').length,
    aguardando: posts.filter(p => p.status === 'aguardando_aprovacao').length,
  }

  // Meta mensal de conteúdo — conta os posts do cliente ativo dentro do mês
  // que está sendo visto no calendário (currentMonth), não o total geral
  const monthQuota = !isAllClients ? (activeClientObj?.monthly_content_quota ?? null) : null
  const monthPosts = !isAllClients ? posts.filter(p => {
    const d = quotaDate(p)
    if (!d) return false
    const [y, m] = d.split('-').map(Number)
    return y === currentMonth.year && m - 1 === currentMonth.month
  }) : []
  const monthCreated  = monthPosts.length
  const monthApproved = monthPosts.filter(p => p.status === 'aprovado' || p.status === 'publicado').length

  // Visão "todos os clientes": o mês de cada empresa, com a divisão por tipo
  const monthAll = isAllClients ? posts.filter(p => {
    const d = quotaDate(p)
    if (!d) return false
    const [y, m] = d.split('-').map(Number)
    return y === currentMonth.year && m - 1 === currentMonth.month
  }) : []
  const monthByClient = isAllClients
    ? clients
        .map(c => ({ c, list: monthAll.filter(p => p.client_id === c.id) }))
        .filter(x => (x.c.status === 'ativo' || x.list.length > 0) && (showEnded || x.c.status !== 'encerrado'))
        .sort((a, b) => a.c.name.localeCompare(b.c.name))
    : []

  // ── filtros ──
  const searching = search.trim() !== ''
  const q = norm(search.trim())
  const matchSearch = (p: ContentPost) => !searching || norm(`${p.title} ${p.caption ?? ''} ${p.clients?.name ?? ''}`).includes(q)
  const matchStatus = (p: ContentPost) => !statusFilter || p.status === statusFilter
  const matchType = (p: ContentPost) => typeFilter === null || (p.content_type ?? '') === typeFilter
  // mês só filtra na lista e na pesquisa (no calendário e nas métricas o mês é o das setas)
  const useListMonth = viewMode === 'lista' || searching
  const matchMonth = (p: ContentPost) => !useListMonth || !listMonth || monthKey(p) === listMonth
  const baseForTypes = posts.filter(p => matchSearch(p) && matchStatus(p) && matchMonth(p))
  const filteredPosts = baseForTypes.filter(matchType)
  const typeCounts = typeBreakdown(baseForTypes)
  const monthOptions = Array.from(new Set(posts.map(monthKey).filter((k): k is string => !!k))).sort().reverse()
  const hasFilters = typeFilter !== null || !!statusFilter || !!listMonth || searching
  function clearFilters() { setTypeFilter(null); setStatusFilter(''); setListMonth(''); setSearch('') }

  return (
    <>
          <VideoPackageCounter />

          {/* header */}
          <div className="flex items-center justify-between mb-6">
            <div>
              <h1 className="text-2xl font-bold tracking-tight">Central de Conteúdo</h1>
              <p className="text-sm text-muted-foreground mt-0.5">
                {isAllClients ? 'Todos os clientes' : activeClientObj?.name ?? ''}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {!isAllClients && activeClientObj && (
                <>
                  <button
                    onClick={() => router.push(`/clientes/${activeClientObj.id}/hub`)}
                    className="flex items-center gap-2 border border-[#2a2a2a] hover:bg-[#1a1a1a] text-sm px-4 py-2.5 rounded-xl transition-colors font-medium text-muted-foreground hover:text-foreground"
                  >
                    <Sparkles size={15} />
                    <span className="hidden sm:inline">Hub da marca</span>
                  </button>
                  <button
                    onClick={() => toggleApproval(activeClientObj)}
                    title={activeClientObj.content_approval_enabled ? 'Cliente pode aprovar/reprovar posts — clique pra desativar' : 'Cliente não pode aprovar/reprovar posts — clique pra ativar'}
                    className={`flex items-center gap-2 border text-sm px-4 py-2.5 rounded-xl transition-colors font-medium ${
                      activeClientObj.content_approval_enabled
                        ? 'border-[#22c55e]/30 bg-[#22c55e]/10 text-[#22c55e] hover:bg-[#22c55e]/20'
                        : 'border-[#2a2a2a] text-muted-foreground hover:bg-[#1a1a1a] hover:text-foreground'
                    }`}
                  >
                    {activeClientObj.content_approval_enabled ? <ShieldCheck size={15} /> : <ShieldOff size={15} />}
                    <span className="hidden sm:inline">Aprovação {activeClientObj.content_approval_enabled ? 'ativada' : 'desativada'}</span>
                  </button>
                  <button
                    onClick={() => setShowShare(true)}
                    className="flex items-center gap-2 border border-[#2a2a2a] hover:bg-[#1a1a1a] text-sm px-4 py-2.5 rounded-xl transition-colors font-medium text-muted-foreground hover:text-foreground"
                  >
                    <Share2 size={15} />
                    <span className="hidden sm:inline">Compartilhar</span>
                  </button>
                </>
              )}
              <button
                onClick={() => setShowNew(true)}
                className="flex items-center gap-2 bg-[#efefef] hover:bg-[#d9d9d9] text-[#111111] text-sm px-4 py-2.5 rounded-xl transition-colors font-medium"
              >
                <Plus size={16} />
                Novo Post
              </button>
            </div>
          </div>

          {/* client tabs */}
          <div className="flex items-center gap-2 mb-6">
            <select
              value={activeClient}
              onChange={e => setActiveClient(e.target.value)}
              className="shrink-0 bg-[#1a1a1a] border border-[#2a2a2a] rounded-lg pl-3 pr-8 py-1.5 text-sm focus:outline-none focus:border-[#efefef] transition-colors max-w-[180px]"
            >
              <option value="todos">Todos os clientes</option>
              {tabClients.map(c => <option key={c.id} value={c.id}>{c.name}{c.status === 'encerrado' ? ' (encerrada)' : ''}</option>)}
            </select>
            <button
              onClick={() => scrollClientTabs(-1)}
              className="shrink-0 p-1.5 rounded-lg border border-[#2a2a2a] text-muted-foreground hover:text-foreground hover:bg-[#1a1a1a] transition-colors"
              aria-label="Rolar clientes para a esquerda"
            >
              <ChevronLeft size={14} />
            </button>
            <div ref={clientTabsRef} className="flex items-center gap-1 overflow-x-auto pb-1 scroll-smooth" style={{ scrollbarWidth: 'none' }}>
              {/* Todos */}
              <button
                onClick={() => setActiveClient('todos')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm whitespace-nowrap transition-colors shrink-0 ${
                  isAllClients
                    ? 'bg-[#efefef]/15 text-[#efefef] font-medium'
                    : 'text-muted-foreground hover:text-foreground hover:bg-[#1a1a1a]'
                }`}
              >
                Todos
                {isAllClients && (
                  <span className="text-[10px] bg-[#efefef]/20 text-[#efefef] px-1.5 py-0.5 rounded-full">
                    {kpis.total}
                  </span>
                )}
              </button>
              {/* one tab per client */}
              {tabClients.map(client => {
                const isActive = activeClient === client.id
                const count = isAllClients
                  ? posts.filter(p => p.client_id === client.id).length
                  : (isActive ? posts.length : 0)
                return (
                  <button
                    key={client.id}
                    onClick={() => setActiveClient(client.id)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm whitespace-nowrap transition-colors shrink-0 ${
                      isActive
                        ? 'bg-[#efefef]/15 text-[#efefef] font-medium'
                        : 'text-muted-foreground hover:text-foreground hover:bg-[#1a1a1a]'
                    }`}
                  >
                    <span className={client.status === 'encerrado' ? 'line-through opacity-60' : ''}>{client.name}</span>
                    {(isActive || isAllClients) && count > 0 && (
                      <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                        isActive ? 'bg-[#efefef]/20 text-[#efefef]' : 'bg-[#2a2a2a] text-muted-foreground'
                      }`}>
                        {count}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
            {endedClients.length > 0 && (
              <button
                onClick={() => { setShowEnded(v => !v); if (showEnded && endedIds.has(activeClient)) setActiveClient('todos') }}
                className={`shrink-0 text-[11px] px-2 py-1.5 rounded-lg border transition-colors whitespace-nowrap ${showEnded ? 'border-[#efefef]/30 text-foreground' : 'border-[#2a2a2a] text-muted-foreground hover:text-foreground'}`}
                title="Empresas que encerraram: ficam fora do Conteúdo, mas o histórico continua aqui"
              >
                {showEnded ? 'Esconder encerradas' : `Encerradas (${endedClients.length})`}
              </button>
            )}
            <button
              onClick={() => scrollClientTabs(1)}
              className="shrink-0 p-1.5 rounded-lg border border-[#2a2a2a] text-muted-foreground hover:text-foreground hover:bg-[#1a1a1a] transition-colors"
              aria-label="Rolar clientes para a direita"
            >
              <ChevronRight size={14} />
            </button>
          </div>

          {/* aprovados com a data já passada: provavelmente falta marcar como publicado */}
          {(() => {
            const today = localTodayStr()
            const late = posts.filter(p => p.status === 'aprovado' && p.scheduled_date && p.scheduled_date < today)
            if (!late.length || statusFilter === 'aprovado') return null
            return (
              <button onClick={() => { setStatusFilter('aprovado'); setViewMode('lista') }}
                className="w-full mb-4 flex items-center gap-3 rounded-xl border border-[#22c55e]/30 bg-[#22c55e]/10 px-4 py-3 text-left hover:bg-[#22c55e]/15 transition-colors">
                <Check size={18} className="text-[#22c55e] shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground">
                    {late.length} post{late.length > 1 ? 's' : ''} aprovado{late.length > 1 ? 's' : ''} com a data já passada
                  </p>
                  <p className="text-xs text-muted-foreground">Se já foi{late.length > 1 ? 'ram' : ''} ao ar, falta marcar como publicado.</p>
                </div>
                <span className="text-xs text-[#22c55e] shrink-0">Ver</span>
              </button>
            )
          })()}

          {/* aprovação interna: o que espera o Gustavo antes de ir para o cliente */}
          {pendingInternal.length > 0 && statusFilter !== 'aguardando_interna' && (() => {
            const byClient = new Map<string, number>()
            for (const p of pendingInternal) { const n = p.clients?.name ?? 'OWL'; byClient.set(n, (byClient.get(n) ?? 0) + 1) }
            return (
              <button onClick={showInternal}
                className="w-full mb-4 flex items-center gap-3 rounded-xl border border-[#a855f7]/30 bg-[#a855f7]/10 px-4 py-3 text-left hover:bg-[#a855f7]/15 transition-colors">
                <ShieldCheck size={18} className="text-[#a855f7] shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground">
                    {pendingInternal.length} post{pendingInternal.length > 1 ? 's' : ''} na aprovação interna
                  </p>
                  <p className="text-xs text-muted-foreground truncate">
                    {[...byClient.entries()].map(([n, c]) => `${n} ${c}`).join(' · ')}
                  </p>
                </div>
                <span className="text-xs text-[#a855f7] shrink-0">Revisar</span>
              </button>
            )
          })()}

          {/* KPI cards */}
          <div className="grid grid-cols-3 md:grid-cols-5 gap-2 md:gap-4 mb-4 md:mb-6">
            {[
              { label: 'Total de posts',      value: kpis.total,      color: '#efefef' },
              { label: 'Publicados',           value: kpis.publicado,  color: '#f4f4f5' },
              { label: 'Agendados',            value: kpis.agendado,   color: '#06b6d4' },
              { label: 'Aprovados',            value: kpis.aprovado,   color: '#22c55e' },
              { label: 'Aguard. aprovação',    value: kpis.aguardando, color: '#3b82f6' },
            ].map(card => (
              <div key={card.label} className="bg-[#111111] border border-[#1f1f1f] rounded-xl p-2.5 md:p-4">
                <p className="text-[10px] md:text-[11px] text-muted-foreground mb-0.5 md:mb-1 truncate">{card.label}</p>
                <p className="text-lg md:text-2xl font-bold" style={{ color: card.color }}>{card.value}</p>
              </div>
            ))}
          </div>

          {/* meta mensal de conteúdo */}
          {monthQuota !== null && monthQuota > 0 && (
            <div className="bg-[#111111] border border-[#1f1f1f] rounded-xl p-4 mb-6">
              <p className="text-[11px] text-muted-foreground mb-3">
                Meta de {MONTH_NAMES[currentMonth.month]} — {monthQuota} posts
              </p>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs text-muted-foreground">Criados</span>
                    <span className="text-sm font-semibold text-[#efefef]">{monthCreated}/{monthQuota}</span>
                  </div>
                  <div className="h-1.5 bg-[#2a2a2a] rounded-full overflow-hidden">
                    <div className="h-full bg-[#efefef] rounded-full transition-all" style={{ width: `${Math.min((monthCreated / monthQuota) * 100, 100)}%` }} />
                  </div>
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs text-muted-foreground">Aprovados</span>
                    <span className="text-sm font-semibold text-[#22c55e]">{monthApproved}/{monthQuota}</span>
                  </div>
                  <div className="h-1.5 bg-[#2a2a2a] rounded-full overflow-hidden">
                    <div className="h-full bg-[#22c55e] rounded-full transition-all" style={{ width: `${Math.min((monthApproved / monthQuota) * 100, 100)}%` }} />
                  </div>
                </div>
              </div>
              <div className="mt-3 pt-3 border-t border-[#1f1f1f]">
                <p className="text-[11px] text-muted-foreground mb-2">Criados por tipo</p>
                <TypeChips posts={monthPosts} />
              </div>
            </div>
          )}

          {/* cliente sem meta definida: só o total e a divisão por tipo */}
          {!isAllClients && !(monthQuota !== null && monthQuota > 0) && (
            <div className="bg-[#111111] border border-[#1f1f1f] rounded-xl p-4 mb-6">
              <div className="flex items-center justify-between mb-2">
                <p className="text-[11px] text-muted-foreground">Criados em {MONTH_NAMES[currentMonth.month]}</p>
                <span className="text-sm font-semibold text-[#efefef]">{monthCreated}</span>
              </div>
              <TypeChips posts={monthPosts} />
            </div>
          )}

          {/* todas as empresas: o mês de cada uma */}
          {isAllClients && monthByClient.length > 0 && (
            <div className="bg-[#111111] border border-[#1f1f1f] rounded-xl p-4 mb-4 md:mb-6">
              <button type="button" onClick={() => setByClientOpen(v => !v)} className="w-full flex items-center justify-between md:mb-3 md:pointer-events-none text-left">
                <p className="text-[11px] text-muted-foreground flex items-center gap-1">
                  <ChevronRight size={12} className={`md:hidden transition-transform ${byClientOpen ? 'rotate-90' : ''}`} />
                  Criados em {MONTH_NAMES[currentMonth.month]}, por empresa
                </p>
                <span className="text-xs text-muted-foreground">{monthAll.length} no total</span>
              </button>
              <div className={`divide-y divide-[#1f1f1f] ${byClientOpen ? 'mt-3 md:mt-0' : 'hidden md:block'}`}>
                {monthByClient.map(({ c, list }) => {
                  const quota = c.monthly_content_quota ?? null
                  return (
                    <div key={c.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-4">
                      <div className="sm:w-48 shrink-0 flex items-baseline gap-2">
                        <span className="text-sm font-medium truncate">{c.name}</span>
                        <span className={`text-xs font-semibold ${quota && list.length >= quota ? 'text-[#22c55e]' : 'text-[#efefef]'}`}>
                          {list.length}{quota ? `/${quota}` : ''}
                        </span>
                      </div>
                      <TypeChips posts={list} />
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {/* toolbar */}
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center bg-[#111111] border border-[#1f1f1f] rounded-lg p-1 gap-1">
              <button
                onClick={() => setViewMode('calendario')}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-sm transition-colors ${
                  viewMode === 'calendario'
                    ? 'bg-[#efefef]/15 text-[#efefef]'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <CalendarDays size={14} />
                <span className="hidden sm:inline">Calendário</span>
              </button>
              <button
                onClick={() => setViewMode('lista')}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-sm transition-colors ${
                  viewMode === 'lista'
                    ? 'bg-[#efefef]/15 text-[#efefef]'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <List size={14} />
                <span className="hidden sm:inline">Lista</span>
              </button>
              <button
                onClick={() => setViewMode('metricas')}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-sm transition-colors ${
                  viewMode === 'metricas'
                    ? 'bg-[#efefef]/15 text-[#efefef]'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <TrendingUp size={14} />
                <span className="hidden sm:inline">Métricas</span>
              </button>
            </div>

            {(viewMode === 'calendario' || viewMode === 'metricas') && (
              <div className="flex items-center gap-1.5">
                <button
                  onClick={prevMonth}
                  className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-[#1a1a1a] rounded-lg transition-colors"
                >
                  <ChevronLeft size={16} />
                </button>
                <span className="text-sm font-medium text-center min-w-[100px] sm:w-[160px]">
                  {MONTH_NAMES[currentMonth.month]} {currentMonth.year}
                </span>
                <button
                  onClick={nextMonth}
                  className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-[#1a1a1a] rounded-lg transition-colors"
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            )}
          </div>

          {/* filtros: pesquisa, tipo de conteúdo, status e mês */}
          <div className="bg-[#111111] border border-[#1f1f1f] rounded-xl p-3 mb-4 space-y-3">
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                <input
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="Pesquisar pelo nome ou legenda (em todos os meses)"
                  className="w-full bg-[#0d0d0d] border border-[#2a2a2a] rounded-lg pl-9 pr-8 py-2 text-sm focus:outline-none focus:border-[#efefef] transition-colors placeholder:text-muted-foreground/60"
                />
                {searching && (
                  <button onClick={() => setSearch('')} className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground" aria-label="Limpar pesquisa"><X size={13} /></button>
                )}
              </div>
              <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}
                className="bg-[#0d0d0d] border border-[#2a2a2a] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#efefef]">
                <option value="">Todos os status</option>
                {STATUSES.map(st => <option key={st.key} value={st.key}>{st.label}</option>)}
              </select>
              {useListMonth && (
                <select value={listMonth} onChange={e => setListMonth(e.target.value)}
                  className="bg-[#0d0d0d] border border-[#2a2a2a] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-[#efefef]">
                  <option value="">Todos os meses</option>
                  {monthOptions.map(k => <option key={k} value={k}>{monthLabel(k)}</option>)}
                </select>
              )}
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <button onClick={() => setTypeFilter(null)}
                className={`text-xs font-medium px-2.5 py-1 rounded-full border transition-colors ${typeFilter === null ? 'bg-[#efefef] text-[#111] border-[#efefef]' : 'border-[#2a2a2a] text-muted-foreground hover:text-foreground'}`}>
                Todos <span className="opacity-60">{baseForTypes.length}</span>
              </button>
              {TYPE_GROUPS.map(g => {
                const count = typeCounts.find(t => t.key === g.key)?.count ?? 0
                if (count === 0 && typeFilter !== g.key) return null
                const active = typeFilter === g.key
                return (
                  <button key={g.key || 'none'} onClick={() => setTypeFilter(active ? null : g.key)}
                    style={active ? { background: g.color, borderColor: g.color, color: '#111' } : { color: g.color, borderColor: g.color + '40', background: g.color + '14' }}
                    className="text-xs font-medium px-2.5 py-1 rounded-full border transition-colors">
                    {g.label} <span className="opacity-70">{count}</span>
                  </button>
                )
              })}
              {hasFilters && (
                <button onClick={clearFilters} className="text-xs text-muted-foreground hover:text-foreground ml-auto flex items-center gap-1"><X size={12} /> Limpar filtros</button>
              )}
            </div>
            {searching && viewMode !== 'lista' && (
              <p className="text-[11px] text-muted-foreground">Pesquisando em todos os meses: o resultado aparece em lista. Apague a pesquisa para voltar ao {viewMode === 'calendario' ? 'calendário' : 'painel de métricas'}.</p>
            )}
          </div>

          {/* content area */}
          {loading ? (
            <div className="flex items-center justify-center h-40">
              <div className="w-6 h-6 border-2 border-[#efefef] border-t-transparent rounded-full animate-spin" />
            </div>
          ) : searching || viewMode === 'lista' ? (
            <ContentList
              posts={filteredPosts}
              showClient={isAllClients}
              onPostClick={setSelectedPost}
              expandPast={hasFilters}
            />
          ) : viewMode === 'calendario' ? (
            <ContentCalendar
              posts={filteredPosts}
              month={currentMonth.month}
              year={currentMonth.year}
              onPostClick={setSelectedPost}
              onPostMoved={onPostMoved}
            />
          ) : viewMode === 'metricas' ? (
            <MetricasView
              posts={filteredPosts}
              month={currentMonth.month}
              year={currentMonth.year}
            />
          ) : null}

      {selectedPost && (
        <PostPanel
          post={selectedPost}
          clients={clients}
          onClose={() => setSelectedPost(null)}
          onSaved={onSaved}
          onDeleted={onDeleted}
        />
      )}

      {showNew && (
        <NewPostModal
          clients={liveClients}
          activeClientId={isAllClients ? null : activeClient}
          onClose={() => setShowNew(false)}
          onCreated={onCreated}
        />
      )}

      {showShare && activeClientObj && (
        <ShareModal client={activeClientObj} onClose={() => setShowShare(false)} />
      )}
    </>
  )
}
