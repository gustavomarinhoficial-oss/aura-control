'use client'

import { PageHeader, btnPrimary } from '@/components/ui/kit'

import { useEffect, useState, useCallback, useRef, useSyncExternalStore, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import {
  Plus, X, ChevronLeft, ChevronRight, ChevronDown, List, CalendarDays,
  Trash2, BarChart2, TrendingUp, ImageIcon, Share2, Copy, Check, RefreshCw,
  Download, Play, ExternalLink, Link2, Sparkles, ShieldCheck, ShieldOff, Search,
  Target, CheckCircle2, SlidersHorizontal, Clock, PenLine,
} from 'lucide-react'
import { formatDate } from '@/lib/utils/format'
import { useRole } from '@/lib/hooks/useRole'
import { VideoPackageCounter } from '@/components/domain/conteudo/VideoPackageCounter'
import { effectiveUnlockedMonth, nextMonthStr } from '@/lib/utils/contentUnlock'
import {
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer,
  BarChart, Bar, CartesianGrid,
  LabelList,
} from 'recharts'
import { alpha } from '@/lib/utils'
import { useLogoColors } from '@/lib/logoColor'
import { PillSelect } from '@/components/ui/PillSelect'
import { HubSelect } from '@/components/ui/HubSelect'

// â"€â"€ tipos â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€
interface Client { id: string; name: string; status: string; logo_url?: string | null; content_unlocked_month?: string | null; monthly_content_quota?: number | null; project_sharing_enabled?: boolean; content_approval_enabled?: boolean; priority?: number | null }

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
  adjust_count?: number | null
  platforms?: string[] | null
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

const POST_NETWORKS = [
  { key: 'instagram', label: 'Instagram' },
  { key: 'facebook',  label: 'Facebook' },
  { key: 'linkedin',  label: 'LinkedIn' },
  { key: 'tiktok',    label: 'TikTok' },
  { key: 'youtube',   label: 'YouTube' },
  { key: 'twitter',   label: 'X' },
]
const DEFAULT_NETWORKS = ['instagram', 'facebook', 'tiktok']

const CONTENT_TYPES = [
  { key: 'reels',     label: 'Vídeo curto' },
  { key: 'stories',   label: 'Stories' },
  { key: 'feed',      label: 'Post' },
  { key: 'carrossel', label: 'Carrossel' },
]
// tipos antigos que não aparecem mais para escolher, mas ainda existem em posts velhos
const LEGACY_TYPE_LABELS: Record<string, string> = { video: 'Vídeo' }

const STATUS_OPTIONS_EXCLUDE = ['rascunho']
const STATUSES = [
  { key: 'rascunho',              label: 'Rascunho',              color: '#6b7280' },
  { key: 'em_criacao',            label: 'Em criação',            color: '#f59e0b' },
  { key: 'aguardando_interna',    label: 'Aprovação interna',     color: '#a855f7' },
  { key: 'aguardando_aprovacao',  label: 'Aguardando aprovação',  color: '#3b82f6' },
  { key: 'ajustado',              label: 'Ajustado',              color: '#f97316' },
  { key: 'aprovado',              label: 'Aprovado',              color: '#22c55e' },
  { key: 'agendado',              label: 'Agendado',              color: '#06b6d4' },
  // Publicado em branco (não verde) para não confundir com Aprovado
  { key: 'publicado',             label: 'Publicado ✓',           color: 'var(--ink)' },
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
const CLIENT_DOTS = ['#34d399', '#60a5fa', '#f59e0b', '#a78bfa', '#f472b6', '#22d3ee', '#fb7185', '#a3e635', '#fbbf24', '#818cf8']
const DAY_NAMES   = ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb']

// â"€â"€ helpers â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€â"€
function pColor(key: string)  { return PLATFORMS.find(p => p.key === key)?.color ?? '#6b7280' }
function pLabel(key: string)  { return PLATFORMS.find(p => p.key === key)?.label ?? key }
function sInfo(key: string)   { return STATUSES.find(s => s.key === key) ?? { key, label: key, color: '#6b7280' } }
function ctLabel(key: string | null | undefined) { return key ? (CONTENT_TYPES.find(c => c.key === key)?.label ?? LEGACY_TYPE_LABELS[key] ?? key) : null }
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
        <div className="rounded-lg border border-warning/30 bg-warning/10 px-3 py-2">
          <p className="text-xs font-medium text-warning">Reagendado · estava previsto para {fmtBR(post.original_scheduled_date!)}</p>
          {post.reschedule_reason && <p className="text-[11px] text-fg-2 mt-0.5">Motivo: {post.reschedule_reason}</p>}
        </div>
      )}
      {!open ? (
        <button type="button" onClick={() => setOpen(true)} className="flex items-center gap-1.5 text-xs border border-line hover:border-ink rounded-lg px-3 py-1.5 transition-colors">
          <CalendarDays size={12} /> Reagendar
        </button>
      ) : (
        <div className="rounded-lg border border-line bg-surface p-3 space-y-2.5">
          <div>
            <label className="block text-[11px] text-muted-foreground mb-1 font-medium">Nova data</label>
            <input type="date" value={date} onChange={e => setDate(e.target.value)}
              className="w-full bg-surface border border-line rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-ink" />
          </div>
          <div>
            <label className="block text-[11px] text-muted-foreground mb-1 font-medium">Motivo <span className="normal-case text-muted-foreground/50">(opcional)</span></label>
            <div className="flex flex-wrap gap-1.5 mb-1.5">
              {RESCHEDULE_REASONS.map(r => (
                <button key={r} type="button" onClick={() => setReason(r)}
                  className={`text-[11px] px-2 py-1 rounded-full border transition-colors ${reason === r ? 'border-ink text-ink bg-ink/10' : 'border-line text-muted-foreground hover:text-foreground'}`}>
                  {r}
                </button>
              ))}
            </div>
            <textarea value={reason} onChange={e => setReason(e.target.value)} rows={2} placeholder="Por que mudou a data?"
              className="w-full bg-surface border border-line rounded-lg px-3 py-2 text-sm resize-none focus:outline-none focus:border-ink placeholder:text-muted-foreground" />
          </div>
          <p className="text-[11px] text-muted-foreground">A data original ({fmtBR(post.original_scheduled_date ?? post.scheduled_date ?? date)}) fica registrada e o post continua contando na meta daquele mês.</p>
          {error && <p className="text-[11px] text-danger">{error}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={() => { setOpen(false); setError('') }} className="flex-1 text-xs border border-line py-1.5 rounded-lg hover:bg-surface-2">Cancelar</button>
            <button type="button" onClick={confirm} disabled={saving || !date} className="flex-1 text-xs bg-ink hover:bg-ink-hover text-on-ink py-1.5 rounded-lg disabled:opacity-40">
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
  { key: 'reels',     label: 'Vídeo curto', color: '#ec4899' },
  { key: 'stories',   label: 'Stories',   color: '#f59e0b' },
  { key: 'feed',      label: 'Post',      color: '#3b82f6' },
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
        <span key={g.key || 'none'} style={{ color: g.color, backgroundColor: alpha(g.color, '1a'), borderColor: alpha(g.color, '40') }} className="text-[11px] font-medium px-2 py-0.5 rounded-full border whitespace-nowrap">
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
                  overIndex === i ? 'border-ink border-2' : 'border-line'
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
                  <div className="absolute bottom-0.5 left-0.5 bg-black/70 text-[9px] text-white px-1 rounded pointer-events-none">capa</div>
                )}
                <button
                  onPointerDown={e => e.stopPropagation()}
                  onClick={e => { e.stopPropagation(); remove(i) }}
                  className="absolute top-0.5 right-0.5 bg-black/70 hover:bg-danger/80 text-white rounded-full w-5 h-5 flex items-center justify-center transition-colors">
                  <X size={10} />
                </button>
              </div>
            )
          })}
          {values.length < MAX_IMAGES && (
            <button onClick={() => inputRef.current?.click()} disabled={uploading}
              className="w-20 h-20 border border-dashed border-line hover:border-ink rounded-lg flex flex-col items-center justify-center gap-1 text-muted-foreground hover:text-ink transition-colors shrink-0">
              {uploading
                ? <div className="w-4 h-4 border-2 border-ink border-t-transparent rounded-full animate-spin" />
                : <><Plus size={16} /><span className="text-[10px]">Adicionar</span></>}
            </button>
          )}
        </div>
      ) : (
        <button onClick={() => inputRef.current?.click()} disabled={uploading}
          className="w-full border border-dashed border-line hover:border-ink rounded-lg py-6 flex flex-col items-center gap-2 text-muted-foreground hover:text-ink transition-colors">
          {uploading
            ? <div className="w-5 h-5 border-2 border-ink border-t-transparent rounded-full animate-spin" />
            : <><ImageIcon size={20} /><span className="text-xs">Clique para fazer upload</span><span className="text-[11px] opacity-50">Fotos ou vídeos — até {MAX_IMAGES} arquivos (carrossel)</span></>}
        </button>
      )}
      {values.length > 1 && <p className="text-[11px] text-ink">⊞ Carrossel · {values.length} arquivos · o primeiro é a capa · arraste pra reordenar</p>}
      {uploadErr && <p className="text-[11px] text-danger">{uploadErr}</p>}
      {lightboxIndex !== null && (
        <MediaLightbox urls={values} index={lightboxIndex} onIndexChange={setLightboxIndex} onClose={() => setLightboxIndex(null)} />
      )}

      {/* miniatura fantasma seguindo o dedo/cursor durante o arrasto */}
      {activeDrag !== null && (
        <div
          style={{ position: 'fixed', left: dragPos.x - 40, top: dragPos.y - 40, width: 80, height: 80, zIndex: 9999, pointerEvents: 'none', transform: 'rotate(3deg)' }}
          className="rounded-lg overflow-hidden border-2 border-ink shadow-2xl opacity-90"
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
  const [showResults, setShowResults] = useState(false)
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
  const postNets = form.platforms?.length ? form.platforms : DEFAULT_NETWORKS

  function toggleNet(key: string) {
    const next = postNets.includes(key) ? postNets.filter(k => k !== key) : [...postNets, key]
    if (next.length === 0) return
    const ordered = POST_NETWORKS.map(n => n.key).filter(k => next.includes(k))
    const main = ordered.includes(form.platform) ? form.platform : ordered[0]
    setForm(f => ({ ...f, platforms: ordered, platform: main }))
    save({ platforms: ordered, platform: main })
  }

  function changeStatus(newStatus: string) {
    if (newStatus === form.status) return
    const wasPublished = form.status === 'publicado'
    const pub = newStatus === 'publicado' && !form.published_at && form.scheduled_date ? { published_at: form.scheduled_date + 'T00:00:00Z' } : {}
    setForm(f => ({ ...f, status: newStatus, ...pub }))
    save({ status: newStatus, ...pub })
    if (newStatus === 'publicado' && !wasPublished) {
      setPostLinkInput(form.post_link ?? '')
      setShowPostLinkModal(true)
    }
  }

  return (
    <div className="fixed inset-0 z-50 h-dvh" onClick={onClose}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
      <div
        className="absolute inset-0 md:inset-6 lg:inset-y-8 lg:inset-x-12 md:mx-auto md:max-w-[1180px] bg-canvas md:rounded-[26px] shadow-float flex flex-col overflow-hidden animate-in zoom-in-95 fade-in duration-200"
        onClick={e => e.stopPropagation()}
      >
        {/* header */}
        <div className="flex items-center gap-3.5 px-5 md:px-8 py-4 md:py-5 border-b border-line shrink-0 pt-[max(1rem,env(safe-area-inset-top))]">
          <span className="hidden sm:flex w-12 h-12 rounded-[14px] bg-surface shadow-card items-center justify-center shrink-0"><PlatformIcon platform={form.platform} size={20} /></span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-[17px] md:text-[20px] font-bold tracking-tight truncate">{displayTitle(form.title || 'Sem título', form.content_type)}</h2>
              <span className="text-[11.5px] font-semibold px-2.5 py-1 rounded-full" style={{ background: alpha(si.color, '22'), color: si.color }}>{si.label}</span>
              {saving && <span className="w-3 h-3 border border-ink border-t-transparent rounded-full animate-spin" />}
            </div>
            <p className="text-[12.5px] text-muted-foreground truncate">{clients.find(c => c.id === form.client_id)?.name ?? 'OWL Creative Club'} · {pLabel(form.platform)}{form.content_type ? ` · ${ctLabel(form.content_type)}` : ''}</p>
          </div>
          <button onClick={onClose} aria-label="Fechar" className="w-10 h-10 flex items-center justify-center rounded-full bg-surface-3/60 text-muted-foreground hover:text-ink hover:bg-surface-3 shrink-0">
            <X size={17} strokeWidth={2.2} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 md:px-8 py-5 md:py-6">
          <div className="grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] gap-6 md:gap-8">
          <div className="space-y-5 min-w-0">
            {/* prévia grande do que vai pro ar */}
            {(() => {
              const first = form.media_urls?.[0] ?? form.cover_url ?? null
              return (
                <div className="relative w-full rounded-[18px] overflow-hidden bg-surface-2 flex items-center justify-center aspect-[4/5] max-h-[56vh]">
                  {first ? (isVideoUrl(first)
                    ? <video src={first} controls playsInline preload="metadata" className="w-full h-full object-contain bg-black" />
                    : <img src={toDirectImageUrl(first)} alt="" className="w-full h-full object-contain" />)
                    : <div className="flex flex-col items-center gap-2 text-fg-3 text-[13px]"><ImageIcon size={28} />Sem imagem ainda</div>}
                  {(form.media_urls?.length ?? 0) > 1 && <span className="absolute top-3 right-3 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-black/60 text-white">1/{form.media_urls!.length}</span>}
                </div>
              )
            })()}
            {(() => {
              const first = form.media_urls?.[0] ?? null
              const btn = 'h-10 rounded-full bg-surface shadow-card text-[13px] font-medium flex items-center justify-center gap-2 hover:bg-surface-2'
              return (
                <div className="grid grid-cols-2 gap-2">
                  {first ? <a href={toDirectImageUrl(first)} target="_blank" rel="noopener noreferrer" download className={btn}><Download size={15} /> Baixar</a> : <span className={`${btn} opacity-40`}><Download size={15} /> Baixar</span>}
                  {form.post_link ? <a href={form.post_link} target="_blank" rel="noopener noreferrer" className={btn}><ExternalLink size={15} /> Ver no ar</a> : <span className={`${btn} opacity-40`} title="Aparece quando tiver o link do post"><ExternalLink size={15} /> Ver no ar</span>}
                </div>
              )
            })()}
          {/* imagens / carrossel */}
          <div>
            <label className="block text-[11px] text-muted-foreground mb-1.5 font-medium">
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

          </div>
          <div className="space-y-5 min-w-0">
          {/* título */}
          <input
            value={form.title}
            onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
            onBlur={() => save()}
            placeholder="Titulo do post"
            className="w-full text-[22px] font-bold tracking-tight bg-transparent border-b border-line pb-2 focus:outline-none focus:border-ink transition-colors placeholder:text-muted-foreground/30"
          />
          {form.content_type && (
            <p className="text-[11px] text-muted-foreground -mt-3">
              Vai aparecer pro cliente como: <span className="text-ink">{displayTitle(form.title || 'Título do post', form.content_type)}</span>
            </p>
          )}

          {/* aprovação interna: o Gustavo aprova antes de chegar no cliente */}
          {form.status === 'aguardando_interna' && (
            <div className="rounded-lg p-3 space-y-2.5 border bg-[#a855f7]/10 border-[#a855f7]/25">
              <p className="text-[11px] font-medium text-[#a855f7]">Aprovação interna</p>
              {role === 'gustavo' ? (
                <>
                  <p className="text-xs text-muted-foreground">O cliente ainda não vê este post. Aprovando, ele vai para a aprovação do cliente.</p>
                  {form.internal_note && <p className="text-xs text-muted-foreground">Você tinha pedido: <span className="text-foreground">{form.internal_note}</span></p>}
                  {askAdjust && (
                    <textarea autoFocus value={reviewNote} onChange={e => setReviewNote(e.target.value)} rows={3}
                      placeholder="O que precisa ajustar?"
                      className="w-full bg-surface-2 border border-transparent rounded-[12px] px-3 py-2.5 text-[13px] focus:outline-none focus:border-ink resize-none" />
                  )}
                  {reviewError && <p className="text-xs text-danger">{reviewError}</p>}
                  <div className="flex gap-2">
                    {askAdjust ? (
                      <>
                        <button disabled={reviewing || !reviewNote.trim()} onClick={() => review('ajuste')}
                          className="flex-1 py-2 rounded-lg text-sm font-medium bg-[#f97316] text-black disabled:opacity-40">Enviar ajuste</button>
                        <button onClick={() => { setAskAdjust(false); setReviewNote('') }}
                          className="px-3 py-2 rounded-lg text-sm border border-line text-muted-foreground">Voltar</button>
                      </>
                    ) : (
                      <>
                        <button disabled={reviewing} onClick={() => review('aprovar')}
                          className="flex-1 py-2 rounded-lg text-sm font-medium bg-success text-black disabled:opacity-40 flex items-center justify-center gap-1.5">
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
              <p className="text-[11px] font-medium text-[#a855f7]">Ajuste pedido pelo Gustavo</p>
              <p className="text-sm text-foreground whitespace-pre-wrap">{form.internal_note}</p>
              <p className="text-[11px] text-muted-foreground">Depois de ajustar, mude o status para &quot;Aprovação interna&quot; para ele ver de novo, ou &quot;Aguardando aprovação&quot; para mandar direto ao cliente.</p>
            </div>
          )}

          {/* motivo da reprovação (informado pelo cliente no link público) */}
          {(form.status === 'reprovado' || form.status === 'ajustado') && form.rejection_reason && (
            <div className={`rounded-lg p-3 space-y-2 border ${form.status === 'ajustado' ? 'bg-[#f97316]/10 border-[#f97316]/25' : 'bg-danger/10 border-danger/25'}`}>
              <p className={`text-[11px] font-medium ${form.status === 'ajustado' ? 'text-[#f97316]' : 'text-danger'}`}>
                {form.status === 'ajustado' ? 'Já ajustado — o que o cliente pediu' : 'Reprovado pelo cliente — o que alterar'}
              </p>
              <p className="text-sm text-foreground whitespace-pre-wrap">{form.rejection_reason}</p>
              {(form.rejection_images?.length ?? 0) > 0 && (
                <div className="flex gap-1.5 flex-wrap pt-1">
                  {form.rejection_images!.map((url, i) => (
                    <button key={i} type="button" onClick={() => setRejectionLightbox(i)}
                      className="w-14 h-14 rounded-lg overflow-hidden border border-danger/30 shrink-0 hover:opacity-80 transition-opacity">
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

          {/* legenda */}
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <label className="block text-[11px] text-muted-foreground font-medium">Legenda</label>
              {post.caption_edited_by_client && (
                <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full whitespace-nowrap bg-ink/15 text-ink">
                  Ajustada pelo cliente
                </span>
              )}
            </div>
            <textarea
              value={form.caption ?? ''}
              onChange={e => setForm(f => ({ ...f, caption: e.target.value }))}
              onBlur={() => save()}
              rows={7}
              placeholder="Escreva a legenda do post aqui..."
              className="w-full bg-surface-2 border border-transparent rounded-[12px] px-3 py-2.5 text-[13px] focus:outline-none focus:border-ink transition-colors resize-none placeholder:text-muted-foreground/40"
            />
          </div>

          {/* fluxo do conteúdo: clique numa etapa para mudar */}
          {(() => {
            const steps = [
              { key: 'em_criacao', label: 'Em criação', match: ['rascunho', 'em_criacao'] },
              { key: 'aguardando_aprovacao', label: 'Em aprovação', match: ['aguardando_interna', 'aguardando_aprovacao', 'reprovado', 'ajustado'] },
              { key: 'aprovado', label: 'Aprovado', match: ['aprovado', 'agendado'] },
              { key: 'publicado', label: 'Publicado', match: ['publicado'] },
            ]
            const cur = Math.max(0, steps.findIndex(st => st.match.includes(form.status)))
            const sub = (k: string) => k === 'publicado' ? (form.published_at ? formatDate(form.published_at.split('T')[0]) : form.scheduled_date ? `prev. ${formatDate(form.scheduled_date)}` : '') : k === steps[cur].key ? si.label : ''
            return (
              <div className="rounded-[18px] bg-surface shadow-card p-4">
                <p className="text-[13px] font-semibold mb-3">Fluxo do conteúdo</p>
                <div className="flex items-start">
                  {steps.map((st, i) => (
                    <div key={st.key} className="flex-1 flex flex-col items-center relative min-w-0">
                      {i > 0 && <span className={`absolute top-[13px] right-1/2 w-full h-[2px] ${i <= cur ? 'bg-success' : 'bg-surface-3'}`} />}
                      <button type="button" onClick={() => changeStatus(st.key)} title={`Mudar para ${st.label}`}
                        className={`relative z-10 w-7 h-7 rounded-full flex items-center justify-center transition-transform hover:scale-110 ${i <= cur ? 'bg-success text-black' : 'bg-canvas border-2 border-surface-3'} ${i === cur ? 'ring-4 ring-success/25' : ''}`}>
                        {i <= cur && <Check size={14} strokeWidth={3} />}
                      </button>
                      <span className={`text-[12px] mt-1.5 text-center ${i === cur ? 'font-semibold' : 'text-fg-2'}`}>{st.label}</span>
                      <span className="text-[10.5px] text-muted-foreground text-center truncate max-w-full">{sub(st.key)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )
          })()}

          {/* meta grid */}
          <div className="grid grid-cols-2 gap-4">
            {/* redes: pode marcar mais de uma */}
            <div className="col-span-2">
              <label className="block text-[11px] text-muted-foreground mb-1.5 font-medium">Onde vai ser postado</label>
              <div className="flex flex-wrap gap-1.5">
                {POST_NETWORKS.map(n => {
                  const sel = postNets.includes(n.key)
                  return (
                    <button key={n.key} type="button" onClick={() => toggleNet(n.key)} aria-pressed={sel}
                      className={`h-9 pl-2.5 pr-3 rounded-full text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors ${sel ? 'bg-ink text-on-ink' : 'bg-surface-2 text-fg-2 hover:text-ink'}`}>
                      <span className={sel ? '[&_svg]:text-on-ink' : ''}><PlatformIcon platform={n.key} size={14} /></span>
                      {n.label}
                      {sel && <Check size={13} strokeWidth={3} />}
                    </button>
                  )
                })}
              </div>
            </div>
            {/* tipo de conteúdo: escolhe um */}
            <div className="col-span-2">
              <label className="block text-[11px] text-muted-foreground mb-1.5 font-medium">Tipo de conteúdo</label>
              <div className="flex flex-wrap gap-1.5">
                {CONTENT_TYPES.map(c => {
                  const sel = form.content_type === c.key
                  return (
                    <button key={c.key} type="button" aria-pressed={sel}
                      onClick={() => { setForm(f => ({ ...f, content_type: c.key })); save({ content_type: c.key }) }}
                      className={`h-9 px-3.5 rounded-full text-[12.5px] font-medium transition-colors ${sel ? 'bg-ink text-on-ink font-semibold' : 'bg-surface-2 text-fg-2 hover:text-ink'}`}>
                      {c.label}
                    </button>
                  )
                })}
              </div>
            </div>
            {/* status */}
            <div>
              <label className="block text-[11px] text-muted-foreground mb-1.5 font-medium">Status</label>
              <HubSelect
                value={form.status}
                onChange={e => changeStatus(e.target.value)}
                className="w-full bg-surface-2 border border-transparent rounded-[12px] px-3 h-10 text-[13px] focus:outline-none focus:border-ink transition-colors"
                style={{ color: si.color }}
              >
                {STATUSES.filter(s => !STATUS_OPTIONS_EXCLUDE.includes(s.key) || s.key === form.status).map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
              </HubSelect>
            </div>
            {/* cliente */}
            <div>
              <label className="block text-[11px] text-muted-foreground mb-1.5 font-medium">Cliente</label>
              <HubSelect
                value={form.client_id ?? ''}
                onChange={e => { const v = e.target.value || null; setForm(f => ({ ...f, client_id: v })); save({ client_id: v }) }}
                className="w-full bg-surface-2 border border-transparent rounded-[12px] px-3 h-10 text-[13px] focus:outline-none focus:border-ink transition-colors"
              >
                <option value="">OWL Creative Club</option>
                {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </HubSelect>
            </div>
            {/* data agendada */}
            <div>
              <label className="block text-[11px] text-muted-foreground mb-1.5 font-medium">Data de publicação</label>
              <input
                type="date"
                value={form.scheduled_date ?? ''}
                onChange={e => setForm(f => ({ ...f, scheduled_date: e.target.value || null }))}
                onBlur={() => save(form.status === 'publicado' && form.scheduled_date ? { published_at: form.scheduled_date + 'T00:00:00Z' } : {})}
                className="w-full bg-surface-2 border border-transparent rounded-[12px] px-3 py-2.5 text-[13px] focus:outline-none focus:border-ink transition-colors"
              />
            </div>
            {form.scheduled_date && (
              <div className="col-span-full">
                <RescheduleBox post={form as ContentPost} onDone={u => { setForm(f => ({ ...f, ...u, media_urls: f.media_urls })); onSaved(u) }} />
              </div>
            )}
            {/* horário (opcional) */}
            <div>
              <label className="block text-[11px] text-muted-foreground mb-1.5 font-medium">Horário <span className="normal-case text-muted-foreground/50">(opcional)</span></label>
              <input
                type="time"
                value={form.scheduled_time ?? ''}
                onChange={e => setForm(f => ({ ...f, scheduled_time: e.target.value || null }))}
                onBlur={() => save()}
                className="w-full bg-surface-2 border border-transparent rounded-[12px] px-3 py-2.5 text-[13px] focus:outline-none focus:border-ink transition-colors"
              />
            </div>
          </div>

          {/* link do post (depois de publicado) */}
          {(form.status === 'publicado' || form.post_link) && (
            <div>
              <label className="block text-[11px] text-muted-foreground mb-1.5 font-medium">Link do post</label>
              <div className="flex gap-2">
                <input
                  type="url"
                  value={form.post_link ?? ''}
                  onChange={e => setForm(f => ({ ...f, post_link: e.target.value || null }))}
                  onBlur={() => save()}
                  placeholder="https://instagram.com/p/..."
                  className="flex-1 bg-surface-2 border border-transparent rounded-[12px] px-3 py-2.5 text-[13px] focus:outline-none focus:border-ink transition-colors placeholder:text-muted-foreground/40"
                />
                {form.post_link && (
                  <a href={form.post_link} target="_blank" rel="noopener noreferrer"
                    className="flex items-center justify-center px-3 rounded-lg border border-line text-muted-foreground hover:text-ink hover:border-ink/40 transition-colors shrink-0">
                    <ExternalLink size={14} />
                  </a>
                )}
              </div>
            </div>
          )}

          {/* notas internas */}
          <div>
            <label className="block text-[11px] text-muted-foreground mb-1.5 font-medium">Notas internas <span className="text-muted-foreground/60 font-normal">(opcional)</span></label>
            <textarea
              value={form.notes ?? ''}
              onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
              onBlur={() => save()}
              rows={2}
              placeholder="Briefing, links de referencia, observacoes..."
              className="w-full bg-surface-2 border border-transparent rounded-[12px] px-3 py-2.5 text-[13px] focus:outline-none focus:border-ink transition-colors resize-none placeholder:text-muted-foreground/40"
            />
          </div>

          {/* resultados */}
          <div>
            <button type="button" onClick={() => setShowResults(v => !v)}
              className="w-full flex items-center gap-2 h-11 px-4 rounded-[14px] bg-surface shadow-card text-[13px] font-medium hover:bg-surface-2">
              <BarChart2 size={15} className="text-fg-2" />
              Resultados
              {Object.values(form.result ?? {}).some(v => v > 0) && <span className="text-[11.5px] text-success">preenchido</span>}
              <ChevronDown size={15} className={`ml-auto text-fg-3 transition-transform ${showResults ? 'rotate-180' : ''}`} />
            </button>
            {showResults && <div className="grid grid-cols-2 gap-3 mt-3">
              {resultFields.map(field => (
                <div key={field.key}>
                  <label className="block text-[11px] text-muted-foreground mb-1">{field.label}</label>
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
                    className="w-full bg-surface-2 border border-transparent rounded-[12px] px-3 py-2.5 text-[13px] focus:outline-none focus:border-ink transition-colors placeholder:text-muted-foreground/30"
                  />
                </div>
              ))}
            </div>}
          </div>

          </div>
          </div>
        </div>

        {/* footer */}
        <div className="px-5 md:px-8 py-3.5 md:py-4 border-t border-line shrink-0 flex items-center justify-between gap-3 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
          <button onClick={del} disabled={deleting}
            className="h-10 px-4 rounded-full border border-danger/50 text-danger text-[13px] font-semibold flex items-center gap-2 hover:bg-danger/10">
            <Trash2 size={15} />
            {deleting ? 'Apagando...' : 'Excluir conteúdo'}
          </button>
          <div className="flex items-center gap-3">
            <span className="hidden sm:inline text-[12px] text-muted-foreground">{saving ? 'Salvando…' : 'Tudo salvo automaticamente'}</span>
            <button onClick={onClose} className="h-10 px-5 rounded-full bg-ink text-on-ink text-[13px] font-semibold">Concluir</button>
          </div>
        </div>
      </div>

      {showPostLinkModal && (
        <div className="fixed inset-0 z-[60] bg-black/40 flex items-center justify-center p-4 backdrop-blur-sm" onClick={e => e.stopPropagation()}>
          <div className="bg-surface rounded-2xl w-full max-w-sm p-6 space-y-4 shadow-float">
            <div className="flex items-center gap-2">
              <Link2 size={16} className="text-success" />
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
              className="w-full bg-canvas border border-line rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:border-success transition-colors placeholder:text-muted-foreground/40"
            />
            <div className="flex gap-2">
              <button onClick={() => setShowPostLinkModal(false)} className="flex-1 border border-line text-sm py-2.5 rounded-lg hover:bg-surface-2 transition-colors">
                Pular
              </button>
              <button
                onClick={() => { save({ post_link: postLinkInput.trim() || null }); setShowPostLinkModal(false) }}
                className="flex-1 bg-success hover:bg-success text-white text-sm py-2.5 rounded-lg transition-colors font-medium"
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

function NewPostModal({ clients, activeClientId, onClose, onCreated, initialDate }: {
  clients: Client[]
  activeClientId: string | null
  initialDate?: string
  onClose: () => void
  onCreated: (p: ContentPost) => void
}) {
  const [form, setForm] = useState({
    client_id:      activeClientId ?? '',
    title:          '',
    platforms:      [...DEFAULT_NETWORKS],
    content_type:   '',
    status:         'em_criacao',
    scheduled_date: initialDate ?? '',
    scheduled_time: '',
    caption:        '',
    notes:          '',
    media_urls:     [] as string[],
  })
  const [saving, setSaving]   = useState(false)
  const [createErr, setCreateErr] = useState<string | null>(null)
  const [attempted, setAttempted] = useState(false)

  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [])

  const missing = {
    title:  !form.title.trim(),
    client: !form.client_id,
    type:   !form.content_type,
    date:   !form.scheduled_date,
  }
  const hasMissing = Object.values(missing).some(Boolean)
  const field = 'w-full bg-surface-2 border rounded-[12px] px-3 text-[13px] focus:outline-none transition-colors placeholder:text-muted-foreground/40'
  const err = (m: boolean) => attempted && m ? 'border-danger' : 'border-transparent focus:border-ink'
  const label = 'block text-[11px] text-muted-foreground mb-1.5 font-medium'

  function toggleNet(key: string) {
    setForm(f => {
      const next = f.platforms.includes(key) ? f.platforms.filter(k => k !== key) : [...f.platforms, key]
      return next.length ? { ...f, platforms: POST_NETWORKS.map(n => n.key).filter(k => next.includes(k)) } : f
    })
  }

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
        platform:       form.platforms[0] ?? 'instagram',
        platforms:      form.platforms,
        content_type:   form.content_type,
        status:         form.status,
        scheduled_date: form.scheduled_date,
        scheduled_time: form.scheduled_time || null,
        caption:        form.caption || null,
        notes:          form.notes || null,
        media_urls:     form.media_urls,
        media_url:      form.media_urls[0] || null,
        result: {},
      }),
    })
    if (res.ok) { const post = await res.json(); onCreated(post) }
    else { const j = await res.json().catch(() => ({})); setCreateErr(j.error ?? `Erro ${res.status}`) }
    setSaving(false)
  }

  const first = form.media_urls[0] ?? null

  return (
    <div className="fixed inset-0 z-50 h-dvh" onClick={onClose}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
      <div
        className="absolute inset-0 md:inset-6 lg:inset-y-8 lg:inset-x-12 md:mx-auto md:max-w-[1180px] bg-canvas md:rounded-[26px] shadow-float flex flex-col overflow-hidden animate-in zoom-in-95 fade-in duration-200"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-center gap-3.5 px-5 md:px-8 py-4 md:py-5 border-b border-line shrink-0 pt-[max(1rem,env(safe-area-inset-top))]">
          <span className="hidden sm:flex w-12 h-12 rounded-[14px] bg-surface shadow-card items-center justify-center shrink-0"><Plus size={20} /></span>
          <div className="min-w-0 flex-1">
            <h2 className="text-[17px] md:text-[20px] font-bold tracking-tight">Novo conteúdo</h2>
            <p className="text-[12.5px] text-muted-foreground truncate">Suba a arte ou o vídeo, escreva o título e a legenda e escolha a data.</p>
          </div>
          <button onClick={onClose} aria-label="Fechar" className="w-10 h-10 flex items-center justify-center rounded-full bg-surface-3/60 text-muted-foreground hover:text-ink hover:bg-surface-3 shrink-0">
            <X size={17} strokeWidth={2.2} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 md:px-8 py-5 md:py-6">
          <div className="grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] gap-6 md:gap-8">
            <div className="space-y-4 min-w-0">
              <div className="relative w-full rounded-[18px] overflow-hidden bg-surface-2 flex items-center justify-center aspect-[4/5] max-h-[52vh]">
                {first ? (isVideoUrl(first)
                  ? <video src={first} controls playsInline preload="metadata" className="w-full h-full object-contain bg-black" />
                  : <img src={toDirectImageUrl(first)} alt="" className="w-full h-full object-contain" />)
                  : <div className="flex flex-col items-center gap-2 text-fg-3 text-[13px] text-center px-6"><ImageIcon size={30} />Suba a foto, o carrossel ou o vídeo<br />no botão abaixo</div>}
                {form.media_urls.length > 1 && <span className="absolute top-3 right-3 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-black/60 text-white">1/{form.media_urls.length}</span>}
              </div>
              <div>
                <label className={label}>{form.media_urls.length > 1 ? `Carrossel (${form.media_urls.length} arquivos)` : 'Arte ou vídeo'}</label>
                <CarouselUpload values={form.media_urls} onChange={urls => setForm(f => ({ ...f, media_urls: urls }))} />
              </div>
            </div>

            <div className="space-y-5 min-w-0">
              <div>
                <label className={label}>Título <span className="text-danger">*</span></label>
                <input value={form.title} autoFocus onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                  placeholder="Ex: Promoção de verão" className={`${field} h-11 text-[15px] font-semibold ${err(missing.title)}`} />
              </div>
              <div>
                <label className={label}>Legenda</label>
                <textarea value={form.caption} onChange={e => setForm(f => ({ ...f, caption: e.target.value }))} rows={7}
                  placeholder="Escreva a legenda do post aqui..." className={`${field} py-2.5 resize-none border-transparent focus:border-ink`} />
              </div>
              <div>
                <label className={label}>Tipo de conteúdo <span className="text-danger">*</span></label>
                <div className={`flex flex-wrap gap-1.5 ${attempted && missing.type ? 'p-1 rounded-[14px] ring-1 ring-danger' : ''}`}>
                  {CONTENT_TYPES.map(c => (
                    <button key={c.key} type="button" onClick={() => setForm(f => ({ ...f, content_type: c.key }))}
                      className={`h-9 px-3.5 rounded-full text-[12.5px] font-medium ${form.content_type === c.key ? 'bg-ink text-on-ink font-semibold' : 'bg-surface-2 text-fg-2 hover:text-ink'}`}>{c.label}</button>
                  ))}
                </div>
              </div>
              <div>
                <label className={label}>Onde vai ser postado</label>
                <div className="flex flex-wrap gap-1.5">
                  {POST_NETWORKS.map(n => {
                    const sel = form.platforms.includes(n.key)
                    return (
                      <button key={n.key} type="button" onClick={() => toggleNet(n.key)} aria-pressed={sel}
                        className={`h-9 pl-2.5 pr-3 rounded-full text-[12.5px] font-medium inline-flex items-center gap-1.5 ${sel ? 'bg-ink text-on-ink' : 'bg-surface-2 text-fg-2 hover:text-ink'}`}>
                        <span className={sel ? '[&_svg]:text-on-ink' : ''}><PlatformIcon platform={n.key} size={14} /></span>
                        {n.label}{sel && <Check size={13} strokeWidth={3} />}
                      </button>
                    )
                  })}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className={label}>Cliente <span className="text-danger">*</span></label>
                  <HubSelect value={form.client_id} onChange={e => setForm(f => ({ ...f, client_id: e.target.value }))} className={`${field} h-10 ${err(missing.client)}`}>
                    <option value="" disabled>Selecione...</option>
                    <option value={NO_CLIENT_VALUE}>OWL Creative Club (interno)</option>
                    {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </HubSelect>
                </div>
                <div>
                  <label className={label}>Status</label>
                  <HubSelect value={form.status} onChange={e => setForm(f => ({ ...f, status: e.target.value }))} className={`${field} h-10 border-transparent focus:border-ink`}>
                    {STATUSES.filter(st => !STATUS_OPTIONS_EXCLUDE.includes(st.key)).map(st => <option key={st.key} value={st.key}>{st.label}</option>)}
                  </HubSelect>
                </div>
                <div>
                  <label className={label}>Data de publicação <span className="text-danger">*</span></label>
                  <input type="date" value={form.scheduled_date} onChange={e => setForm(f => ({ ...f, scheduled_date: e.target.value }))} className={`${field} h-10 ${err(missing.date)}`} />
                </div>
                <div>
                  <label className={label}>Horário <span className="text-muted-foreground/60 font-normal">(opcional)</span></label>
                  <input type="time" value={form.scheduled_time} onChange={e => setForm(f => ({ ...f, scheduled_time: e.target.value }))} className={`${field} h-10 border-transparent focus:border-ink`} />
                </div>
              </div>
              <div>
                <label className={label}>Notas internas <span className="text-muted-foreground/60 font-normal">(opcional)</span></label>
                <textarea value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} rows={2}
                  placeholder="Briefing, links de referência, observações..." className={`${field} py-2.5 resize-none border-transparent focus:border-ink`} />
              </div>
            </div>
          </div>
        </div>

        <div className="px-5 md:px-8 py-3.5 md:py-4 border-t border-line shrink-0 flex items-center gap-3 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
          <p className="flex-1 min-w-0 text-[12px] text-danger truncate">
            {createErr ?? (attempted && hasMissing ? `Falta: ${[missing.title && 'título', missing.client && 'cliente', missing.type && 'tipo', missing.date && 'data'].filter(Boolean).join(', ')}` : '')}
          </p>
          <button onClick={onClose} className="h-10 px-5 rounded-full bg-surface-3/60 text-[13px] font-medium hover:bg-surface-3">Cancelar</button>
          <button onClick={create} disabled={saving} className="h-10 px-5 rounded-full bg-ink text-on-ink text-[13px] font-semibold disabled:opacity-40">
            {saving ? 'Criando...' : 'Criar conteúdo'}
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

function ContentCalendar({ posts, month, year, onPostClick, onPostMoved, clientColor, onNew, onPrevMonth, onNextMonth }: {
  posts: ContentPost[]
  clientColor: (clientId: string) => string
  onNew?: (date: string) => void
  onPrevMonth?: () => void
  onNextMonth?: () => void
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
  const ghostRef        = useRef<HTMLDivElement | null>(null)
  const rectsRef        = useRef<[number, DOMRect][]>([])
  // miniaturas só entram depois que a tela abriu (a abertura fica leve)
  const [thumbsOn, setThumbsOn] = useState(false)
  useEffect(() => {
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }
    if (w.requestIdleCallback) { w.requestIdleCallback(() => setThumbsOn(true), { timeout: 1200 }); return }
    const t = setTimeout(() => setThumbsOn(true), 600)
    return () => clearTimeout(t)
  }, [])

  const { byDay, ghostByDay } = useMemo(() => {
    const byDay: Record<number, ContentPost[]> = {}
    const ghostByDay: Record<number, ContentPost[]> = {}
    for (const post of posts) {
      const d = postDate(post)
      if (d) {
        const [y, m, day] = d.split('-').map(Number)
        if (y === year && m - 1 === month) (byDay[day] ??= []).push(post)
      }
      // Registro no dia original dos posts reagendados (prova de que estava previsto ali)
      const o = post.original_scheduled_date
      if (o && o !== post.scheduled_date) {
        const [y, m, day] = o.split('-').map(Number)
        if (y === year && m - 1 === month) (ghostByDay[day] ??= []).push(post)
      }
    }
    return { byDay, ghostByDay }
  }, [posts, year, month])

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
    // guarda a posição dos dias uma vez só (medir a cada movimento trava)
    rectsRef.current = [...dayRefs.current.entries()].map(([d, el]) => [d, el.getBoundingClientRect()] as [number, DOMRect])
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
    // move a etiqueta direto no elemento, sem redesenhar o calendário inteiro
    if (ghostRef.current) { ghostRef.current.style.left = `${x - 70}px`; ghostRef.current.style.top = `${y - 20}px` }
    let found: number | null = null
    for (const [day, r] of rectsRef.current) {
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) { found = day; break }
    }
    if (found !== overDayRef.current) { overDayRef.current = found; setOverDay(found) }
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

  const monthKeyStr = `${year}-${month}`
  const inMonthToday = today.getMonth() === month && today.getFullYear() === year ? today.getDate() : null
  const firstWithPosts = Object.keys(byDay).map(Number).sort((a, b) => a - b)[0]
  const selDay = picked?.key === monthKeyStr ? picked.day : (inMonthToday ?? firstWithPosts ?? 1)
  const dayPosts = [...(byDay[selDay] ?? [])].sort((a, b) => (a.scheduled_time ?? '99').localeCompare(b.scheduled_time ?? '99'))
  const dayGhosts = ghostByDay[selDay] ?? []
  const selDateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(selDay).padStart(2, '0')}`
  const colorFor = (p: ContentPost) => p.client_id ? clientColor(p.client_id) : '#8e8e93'
  function stepDay(delta: number) {
    const d = selDay + delta
    if (d >= 1 && d <= daysInMonth) setPicked({ key: monthKeyStr, day: d })
  }

  // cartão do post (painel do dia e celular)
  const postCard = (post: ContentPost) => {
    const thumb = post.media_urls?.[0] ?? post.media_url
    const si = sInfo(post.status)
    const color = colorFor(post)
    const video = !!thumb && isVideoUrl(thumb)
    return (
      <button key={post.id} type="button"
        onPointerDown={e => startDrag(e, post)} onPointerMove={moveDrag} onPointerUp={e => { if (e.pointerType === 'mouse') endDrag() }}
        onClick={() => { if (!isDraggingRef.current && Date.now() - lastDragEnd.current > 400) onPostClick(post) }}
        onDragStart={e => e.preventDefault()}
        style={{ opacity: activeDrag?.id === post.id ? 0.35 : 1 }}
        className="w-full flex items-stretch gap-2.5 md:gap-3 p-2 md:p-2.5 rounded-[16px] md:rounded-[18px] bg-surface shadow-card text-left hover:bg-surface-2/60 transition-colors select-none touch-manipulation">
        <div className="relative w-[78px] md:w-[104px] aspect-[4/3] rounded-[12px] overflow-hidden bg-surface-2 shrink-0">
          {thumb && (video
            ? <video src={post.cover_url ? thumb : videoPosterSrc(thumb)} poster={post.cover_url ?? undefined} className="w-full h-full object-cover pointer-events-none" muted playsInline preload="metadata" draggable={false} />
            : <img src={toDirectImageUrl(thumb)} alt="" draggable={false} className="w-full h-full object-cover pointer-events-none" onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none' }} />)}
          {!thumb && <span className="absolute inset-0 flex items-center justify-center text-fg-4"><ImageIcon size={20} /></span>}
          {video && <span className="absolute left-1.5 bottom-1.5 w-6 h-6 rounded-full bg-black/60 flex items-center justify-center"><Play size={11} className="text-white fill-white ml-0.5" /></span>}
          {(post.media_urls?.length ?? 0) > 1 && <span className="absolute right-1.5 bottom-1.5 bg-black/60 text-[10px] text-white px-1.5 rounded">⊞ {post.media_urls!.length}</span>}
        </div>
        <div className="min-w-0 flex-1 py-0.5 flex flex-col">
          <p className="flex items-center gap-1.5 text-[12px] md:text-[12.5px] font-semibold min-w-0"><span className="w-2 h-2 rounded-full shrink-0" style={{ background: color }} /><span className="truncate">{post.clients?.name ?? 'Sem cliente'}</span></p>
          <p className="text-[12.5px] md:text-[13.5px] leading-snug mt-0.5 line-clamp-2">{displayTitle(post.title, post.content_type)}</p>
          <div className="mt-auto pt-1.5 flex items-center gap-2 min-w-0">
            <PlatformIcon platform={post.platform} />
            {post.scheduled_time && <span className="text-[12px] text-fg-2 tabular-nums">{post.scheduled_time.slice(0, 5)}</span>}
            <span className="ml-auto text-[10.5px] md:text-[11px] font-semibold px-2 md:px-2.5 py-0.5 md:py-1 rounded-full whitespace-nowrap truncate max-w-[130px]" style={{ color: si.color, background: alpha(si.color.startsWith('var') ? '#ffffff' : si.color, '1f') }}>{si.label}</span>
          </div>
        </div>
      </button>
    )
  }

  const ghostCard = (post: ContentPost) => (
    <button key={`g-${post.id}`} type="button" onClick={() => onPostClick(post)}
      className="w-full text-left px-3.5 py-2.5 rounded-[16px] border border-dashed border-warning/40 bg-warning/5 hover:bg-warning/10">
      <p className="text-[11px] font-semibold text-warning">↪ Reagendado p/ {post.scheduled_date ? `${post.scheduled_date.slice(8, 10)}/${post.scheduled_date.slice(5, 7)}` : '—'}</p>
      <p className="text-[12px] text-muted-foreground line-through truncate">{displayTitle(post.title, post.content_type)}</p>
      {post.reschedule_reason && <p className="text-[11px] text-muted-foreground/80 truncate">{post.reschedule_reason}</p>}
    </button>
  )

  const dayTitle = `${selDay} de ${MONTH_NAMES[month].toLowerCase()} de ${year}`
  const dayCount = `${dayPosts.length} conteúdo${dayPosts.length !== 1 ? 's' : ''} programado${dayPosts.length !== 1 ? 's' : ''}`

  if (isMobile) {
    return (
      <div className="space-y-3">
        <div className="bg-surface shadow-card rounded-[20px] p-2.5">
          <div className="flex items-center justify-between pb-2">
            <button type="button" onClick={onPrevMonth} aria-label="Mês anterior" className="w-9 h-9 flex items-center justify-center"><ChevronLeft size={18} /></button>
            <span className="text-[14.5px] font-semibold">{MONTH_NAMES[month]} {year}</span>
            <button type="button" onClick={onNextMonth} aria-label="Próximo mês" className="w-9 h-9 flex items-center justify-center"><ChevronRight size={18} /></button>
          </div>
          <div className="grid grid-cols-7 text-center text-[9.5px] font-semibold text-muted-foreground pb-1.5 border-b border-line mb-1">
            {DAY_NAMES.map(d => <span key={d}>{d.toUpperCase()}</span>)}
          </div>
          <div className="grid grid-cols-7 gap-y-0.5">
            {cells.map((day, i) => {
              if (!day) return <div key={i} />
              const list = byDay[day] ?? []
              const sel = day === selDay
              return (
                <button key={i} type="button" onClick={() => setPicked({ key: monthKeyStr, day })}
                  className={`h-9 rounded-[10px] flex flex-col items-center justify-center gap-[2px] text-[13px] tabular-nums touch-manipulation ${sel ? 'bg-ink text-on-ink font-bold' : isToday(day) ? 'ring-1 ring-ink font-bold' : 'text-ink'}`}>
                  {day}
                  <span className="flex gap-[2px] h-[5px]">
                    {[...new Set(list.map(colorFor))].slice(0, 3).map(c => <span key={c} className="w-[5px] h-[5px] rounded-full" style={{ background: c }} />)}
                    {(ghostByDay[day]?.length ?? 0) > 0 && list.length === 0 && <span className="w-[5px] h-[5px] rounded-full ring-1 ring-warning" />}
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 px-1">
          <div className="min-w-0">
            <h2 className="text-[16px] font-bold tracking-tight">{dayTitle}</h2>
            <p className="text-[12px] text-muted-foreground">{dayCount}</p>
          </div>
          <div className="flex gap-2 shrink-0">
            <button type="button" onClick={() => stepDay(-1)} className="w-8 h-8 rounded-[10px] bg-surface shadow-card flex items-center justify-center" aria-label="Dia anterior"><ChevronLeft size={15} /></button>
            <button type="button" onClick={() => stepDay(1)} className="w-8 h-8 rounded-[10px] bg-surface shadow-card flex items-center justify-center" aria-label="Próximo dia"><ChevronRight size={15} /></button>
          </div>
        </div>
        <div className="space-y-2.5">
          {dayPosts.length === 0 && dayGhosts.length === 0 && <p className="rounded-[18px] bg-surface shadow-card px-4 py-6 text-[13px] text-muted-foreground text-center">Nenhum conteúdo neste dia.</p>}
          {dayPosts.map(postCard)}
          {dayGhosts.map(ghostCard)}
        </div>
        {onNew && (
          <button type="button" onClick={() => onNew(selDateStr)} className="w-full h-11 rounded-full bg-ink text-on-ink font-semibold text-[14px] flex items-center justify-center gap-2">
            <Plus size={17} /> Criar conteúdo
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_400px] gap-5 items-start">
      <div className="bg-surface shadow-card rounded-[22px] overflow-hidden p-2 min-w-0">
        <div className="grid grid-cols-7 border-b border-line">
          {DAY_NAMES.map(d => <div key={d} className="text-center text-[11px] text-muted-foreground py-2 font-semibold tracking-wide">{d.toUpperCase()}</div>)}
        </div>
        <div className="grid grid-cols-7">
          {cells.map((day, i) => {
            const list = day ? (byDay[day] ?? []) : []
            // agrupa por cliente: um chip por cliente no dia
            const groups: { key: string; color: string; name: string; posts: ContentPost[] }[] = []
            for (const p of list) {
              const k = p.client_id ?? 'none'
              let g = groups.find(x => x.key === k)
              if (!g) { g = { key: k, color: colorFor(p), name: p.clients?.name ?? 'Sem cliente', posts: [] }; groups.push(g) }
              g.posts.push(p)
            }
            const sel = day === selDay
            return (
              <div key={i}
                ref={el => { if (day) { if (el) dayRefs.current.set(day, el); else dayRefs.current.delete(day) } }}
                onClick={() => day && setPicked({ key: monthKeyStr, day })}
                onDoubleClick={() => day && onNew?.(`${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`)}
                className={`min-h-[78px] p-1 transition-colors ${i % 7 ? 'border-l border-line' : ''} ${i < cells.length - 7 ? 'border-b border-line' : ''} ${
                  !day ? '' : overDay === day ? 'bg-ink/10' : sel ? 'ring-2 ring-ink ring-inset rounded-[14px] cursor-pointer' : 'hover:bg-surface-2/40 cursor-pointer'
                }`}>
                {day && (
                  <>
                    <div className={`text-[12px] font-semibold mb-1 px-1 ${isToday(day) ? 'inline-flex w-5 h-5 items-center justify-center rounded-full bg-ink text-on-ink px-0' : 'text-ink'}`}>{day}</div>
                    <div className="space-y-0.5">
                      {groups.slice(0, 3).map(g => {
                        const single = g.posts.length === 1 ? g.posts[0] : null
                        const fp = g.posts[0]
                        const media = fp.cover_url ?? fp.media_urls?.[0] ?? fp.media_url ?? null
                        const thumb = thumbsOn && media && !isVideoUrl(media) ? toDirectImageUrl(media) : null
                        return (
                          <button key={g.key} type="button"
                            onPointerDown={single ? e => startDrag(e, single) : undefined}
                            onPointerMove={single ? moveDrag : undefined}
                            onPointerUp={single ? e => { if (e.pointerType === 'mouse') endDrag() } : undefined}
                            onClick={e => { e.stopPropagation(); if (isDraggingRef.current || Date.now() - lastDragEnd.current < 400) return; if (single) onPostClick(single); else setPicked({ key: monthKeyStr, day }) }}
                            onDragStart={e => e.preventDefault()}
                            title={g.posts.map(p => displayTitle(p.title, p.content_type)).join(' · ')}
                            style={{ opacity: single && activeDrag?.id === single.id ? 0.35 : 1 }}
                            className={`w-full flex items-center gap-1.5 h-[22px] pl-0.5 pr-1.5 rounded-[7px] bg-surface-2 hover:bg-surface-3 text-[10.5px] font-medium select-none ${single ? 'cursor-grab active:cursor-grabbing' : ''}`}>
                            <span className="relative w-[18px] h-[18px] rounded-[5px] overflow-hidden shrink-0 flex items-center justify-center" style={{ background: alpha(g.color, '33'), boxShadow: `inset 0 0 0 1.5px ${g.color}` }}>
                              {thumb
                                ? <img src={thumb} alt="" loading="lazy" decoding="async" draggable={false} className="w-full h-full object-cover pointer-events-none" onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none' }} />
                                : media ? <Play size={9} className="pointer-events-none" style={{ color: g.color }} fill="currentColor" /> : null}
                            </span>
                            <span className="truncate">{g.name}</span>
                            {single ? <span className="ml-auto shrink-0"><PlatformIcon platform={single.platform} size={12} /></span> : <span className="ml-auto text-muted-foreground shrink-0">· {g.posts.length}</span>}
                          </button>
                        )
                      })}
                      {groups.length > 3 && <p className="text-[10.5px] text-muted-foreground pl-1">+{groups.length - 3} clientes</p>}
                      {(ghostByDay[day]?.length ?? 0) > 0 && <p className="text-[10.5px] text-warning pl-1">↪ {ghostByDay[day].length} reagendado{ghostByDay[day].length > 1 ? 's' : ''}</p>}
                    </div>
                  </>
                )}
              </div>
            )
          })}
        </div>
      </div>

      <aside className="bg-surface shadow-card rounded-[22px] p-4 md:p-5 space-y-3 xl:sticky xl:top-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-[21px] font-bold tracking-tight">{dayTitle}</h2>
            <p className="text-[13px] text-muted-foreground">{dayCount}</p>
          </div>
          {onNew && <button type="button" onClick={() => onNew(selDateStr)} aria-label="Criar conteúdo neste dia" className="w-10 h-10 rounded-full bg-surface-2 hover:bg-surface-3 flex items-center justify-center"><Plus size={18} /></button>}
        </div>
        {dayPosts.length === 0 && dayGhosts.length === 0 && <p className="rounded-[16px] bg-surface-2/50 px-4 py-6 text-[13px] text-muted-foreground text-center">Nada programado. Clique duas vezes num dia para criar.</p>}
        <div className="space-y-2.5">
          {dayPosts.map(postCard)}
          {dayGhosts.map(ghostCard)}
        </div>
      </aside>

      {activeDrag && (
        <div ref={ghostRef} style={{ position: 'fixed', left: dragPos.x - 70, top: dragPos.y - 20, width: 140, zIndex: 9999, pointerEvents: 'none', transform: 'rotate(2deg)' }}
          className="bg-canvas border border-ink rounded-lg px-2.5 py-2 shadow-2xl opacity-95">
          <p className="text-[11px] font-medium truncate">{activeDrag.title}</p>
        </div>
      )}
    </div>
  )
}

function PlatformIcon({ platform, size = 15 }: { platform: string; size?: number }) {
  const c = 'currentColor'
  const common = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: c, strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, className: 'text-fg-2 shrink-0' }
  if (platform === 'instagram') return <svg {...common}><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="0.6" fill={c} /></svg>
  if (platform === 'youtube') return <svg {...common}><rect x="2.5" y="5" width="19" height="14" rx="4" /><path d="M10 9.5v5l4.5-2.5z" fill={c} /></svg>
  if (platform === 'tiktok') return <svg {...common}><path d="M14 3v11.5a3.5 3.5 0 1 1-3.5-3.5" /><path d="M14 3c.5 2.5 2.5 4.5 5 4.8" /></svg>
  if (platform === 'facebook') return <svg {...common}><path d="M15 3h-2.5A3.5 3.5 0 0 0 9 6.5V10H6.5v3.5H9V21h3.5v-7.5H15l.5-3.5h-3V7a1 1 0 0 1 1-1H15z" /></svg>
  if (platform === 'linkedin') return <svg {...common}><rect x="3" y="3" width="18" height="18" rx="3" /><path d="M8 10v7M8 7v.01M12 17v-4a2 2 0 0 1 4 0v4M12 10v7" /></svg>
  if (platform === 'twitter') return <svg {...common}><path d="M4 4l16 16M20 4L4 20" /></svg>
  return <span className="w-2 h-2 rounded-full shrink-0" style={{ background: pColor(platform) }} />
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
      <div className="bg-surface shadow-card rounded-[20px] flex items-center justify-center h-40">
        <p className="text-[13px] text-muted-foreground">Nenhum post encontrado</p>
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
    const thumb = post.cover_url ?? post.media_urls?.[0] ?? post.media_url
    const resched = !!post.original_scheduled_date && post.original_scheduled_date !== post.scheduled_date
    return (
      <button key={post.id} onClick={() => onPostClick(post)}
        className="w-full px-3 md:px-4 py-2.5 hover:bg-surface-2/50 transition-colors text-left flex items-center gap-3">
        <span className="relative w-11 h-11 rounded-[11px] overflow-hidden bg-surface-2 shrink-0">
          {thumb && !isVideoUrl(thumb) && <img src={toDirectImageUrl(thumb)} alt="" className="w-full h-full object-cover" onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none' }} />}
          {thumb && isVideoUrl(thumb) && <span className="absolute inset-0 flex items-center justify-center text-fg-3"><Play size={14} /></span>}
          {!thumb && <span className="absolute inset-0 flex items-center justify-center text-fg-4"><ImageIcon size={15} /></span>}
        </span>
        <div className="flex-1 min-w-0">
          <p className="text-[13.5px] font-medium truncate">{displayTitle(post.title, post.content_type)}</p>
          <p className="text-[12px] text-muted-foreground flex items-center gap-1.5 min-w-0 mt-0.5">
            <PlatformIcon platform={post.platform} size={12} />
            {showClient && post.clients && <span className="truncate">{post.clients.name}</span>}
            {resched && <span className="text-warning shrink-0">· reagendado</span>}
            {post.caption_edited_by_client && <span className="shrink-0">· legenda ajustada</span>}
          </p>
        </div>
        <span className="hidden sm:inline text-[11px] font-semibold px-2.5 py-1 rounded-full whitespace-nowrap shrink-0" style={{ color: si.color, background: alpha(si.color.startsWith('var') ? '#ffffff' : si.color, '1f') }}>{si.label}</span>
        <span className="shrink-0 w-[58px] md:w-[72px] text-right">
          <span className={`block text-[12.5px] tabular-nums ${highlightToday ? 'font-semibold text-ink' : 'text-fg-2'}`}>{highlightToday ? 'Hoje' : date ? `${date.slice(8, 10)}/${date.slice(5, 7)}` : '—'}</span>
          {post.scheduled_time && <span className="block text-[11px] text-muted-foreground tabular-nums">{post.scheduled_time.slice(0, 5)}</span>}
          <span className="sm:hidden block text-[10.5px] font-semibold truncate" style={{ color: si.color }}>{si.label}</span>
        </span>
      </button>
    )
  }

  const group = (title: string, list: ContentPost[], today = false) => list.length > 0 && (
    <section className="space-y-2">
      <h3 className="text-[13px] font-semibold text-fg-2 px-1">{title} <span className="text-muted-foreground font-normal">{list.length}</span></h3>
      <div className="bg-surface shadow-card rounded-[20px] overflow-hidden divide-y divide-line">
        {list.map(post => renderRow(post, today))}
      </div>
    </section>
  )

  return (
    <div className="space-y-5">
      {group('Hoje', todayPosts, true)}
      {group('Próximos', futurePosts)}
      {pastPosts.length > 0 && (
        showPast ? group('Anteriores', pastPosts) : (
          <button onClick={() => setShowPast(true)} className="w-full h-10 rounded-full bg-surface shadow-card text-[12.5px] font-medium text-fg-2 hover:text-ink flex items-center justify-center gap-1.5">
            Ver anteriores ({pastPosts.length}) <ChevronDown size={14} />
          </button>
        )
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

function MetricasView({ posts, month, year, clients, clientColor, onPostClick }: {
  posts: ContentPost[]; month: number; year: number
  clients: Client[]; clientColor: (id: string) => string; onPostClick: (p: ContentPost) => void
}) {
  const inMonth = (p: ContentPost, y: number, m: number) => {
    const d = quotaDate(p); if (!d) return false
    const [py, pm] = d.split('-').map(Number); return py === y && pm - 1 === m
  }
  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(year, month - (5 - i), 1)
    return { y: d.getFullYear(), m: d.getMonth(), label: MONTH_NAMES[d.getMonth()].slice(0, 3).toLowerCase() }
  })
  const series = months.map(x => ({ name: x.label, criados: posts.filter(p => inMonth(p, x.y, x.m)).length, publicados: aggMonth(posts, x.y, x.m).total }))

  const monthList = posts.filter(p => inMonth(p, year, month))
  const prevY = month === 0 ? year - 1 : year, prevM = month === 0 ? 11 : month - 1
  const prevCount = posts.filter(p => inMonth(p, prevY, prevM)).length
  const cur = aggMonth(posts, year, month)
  const prev = aggMonth(posts, prevY, prevM)
  const waiting = posts.filter(p => p.status === 'aguardando_aprovacao' || p.status === 'aguardando_interna').length
  const delta = (a: number, b: number) => b > 0 ? Math.round(((a - b) / b) * 100) : null

  const byClient = [...new Set(monthList.map(p => p.client_id ?? 'none'))].map(id => {
    const c = clients.find(x => x.id === id)
    return { id, name: c?.name ?? 'Sem cliente', n: monthList.filter(p => (p.client_id ?? 'none') === id).length, quota: c?.monthly_content_quota ?? null, color: id !== 'none' ? clientColor(id) : '#8e8e93' }
  }).sort((a, b) => b.n - a.n)
  const statusGroups = [
    { label: 'Aprovados', icon: Check, color: '#34c759', keys: ['aprovado', 'agendado', 'publicado'] },
    { label: 'Em ajustes', icon: SlidersHorizontal, color: '#3b82f6', keys: ['reprovado', 'ajustado'] },
    { label: 'Em aprovação', icon: Clock, color: '#f5c451', keys: ['aguardando_interna', 'aguardando_aprovacao'] },
    { label: 'Em criação', icon: PenLine, color: '#dbe2ea', keys: ['rascunho', 'em_criacao'] },
  ].map(g => ({ ...g, n: monthList.filter(p => g.keys.includes(p.status)).length }))
  const approvedMonth = monthList.filter(p => ['aprovado', 'agendado', 'publicado'].includes(p.status))
  const isFirst = (p: ContentPost) => (p.adjust_count ?? 0) === 0
  const firstAll = { total: approvedMonth.length, first: approvedMonth.filter(isFirst).length }
  const firstByClient = [...new Set(approvedMonth.map(p => p.client_id ?? 'none'))].map(id => {
    const list = approvedMonth.filter(p => (p.client_id ?? 'none') === id)
    return { id, name: clients.find(x => x.id === id)?.name ?? 'Sem cliente', total: list.length, first: list.filter(isFirst).length, color: id !== 'none' ? clientColor(id) : '#8e8e93' }
  }).sort((a, b) => b.first / b.total - a.first / a.total || b.total - a.total)
  const top = cur.posts
    .map(p => ({ p, eng: (p.result?.curtidas ?? 0) + (p.result?.comentarios ?? 0) + (p.result?.salvamentos ?? 0) }))
    .sort((a, b) => b.eng - a.eng).slice(0, 5)

  const tiles = [
    { label: 'Criados no mês', value: String(monthList.length), d: delta(monthList.length, prevCount), icon: CalendarDays },
    { label: 'Publicados', value: String(cur.total), d: delta(cur.total, prev.total), icon: Check },
    { label: 'Esperando aprovação', value: String(waiting), d: null, icon: ShieldCheck, deskOnly: true },
    { label: 'Primeira aprovação', value: firstAll.total ? `${Math.round((firstAll.first / firstAll.total) * 100)}%` : '—', d: null, icon: CheckCircle2, note: firstAll.total ? `${firstAll.first} de ${firstAll.total}` : undefined },
  ]
  const card = 'bg-surface rounded-[20px] shadow-card min-w-0'

  return (
    <div className="space-y-3 md:space-y-4">
      <div className="grid grid-cols-3 md:grid-cols-2 xl:grid-cols-4 gap-2 md:gap-4">
        {tiles.map(t => (
          <div key={t.label} className={`${card} p-3 md:p-5 ${'deskOnly' in t ? 'hidden md:block' : ''}`}>
            <t.icon size={18} strokeWidth={1.8} className="md:hidden mb-2 text-fg-2" />
            <div className="flex items-center gap-2 text-fg-2"><t.icon size={16} strokeWidth={1.7} className="hidden md:block" /><p className="text-[11px] md:text-[13px] font-medium leading-tight md:truncate max-md:min-h-[28px]">{t.label}</p></div>
            <div className="md:flex md:items-end md:justify-between gap-2 mt-1 md:mt-2">
              <p className="text-[22px] md:text-[26px] font-extrabold tracking-tight tabular-nums leading-none">{t.value}</p>
              {t.d !== null && t.d !== 0 && (
                <span className={`inline-block mt-2 md:mt-0 text-[10.5px] md:text-[11px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap ${t.d > 0 ? 'bg-success/15 text-success' : 'bg-danger/15 text-danger'}`}>{t.d > 0 ? '↑' : '↓'} {Math.abs(t.d)}%<span className="md:hidden"> vs. {MONTH_NAMES[prevM].slice(0, 3).toLowerCase()}</span></span>
              )}
              {'note' in t && t.note && <span className="inline-block mt-2 md:mt-0 text-[10.5px] md:text-[11px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap bg-surface-2 text-fg-2">{t.note}</span>}
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-3 md:gap-4">
        <div className={`${card} p-4 md:p-6 lg:col-span-3`}>
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 mb-3">
            <h3 className="text-[15px] md:text-[17px] font-bold tracking-tight">Produzidos nos últimos 6 meses</h3>
            <div className="flex items-center gap-3 text-[11px] md:text-[11.5px] text-fg-2">
              <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-ink" />Criados</span>
              <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-success" />Publicados</span>
            </div>
          </div>
          <ResponsiveContainer width="100%" height={210}>
            <AreaChart data={series} margin={{ top: 22, right: 12, left: -26, bottom: 0 }}>
              <defs>
                <linearGradient id="prodGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--ink)" stopOpacity={0.28} />
                  <stop offset="100%" stopColor="var(--ink)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--fg-3)' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: 'var(--fg-3)' }} axisLine={false} tickLine={false} allowDecimals={false} />
              <Tooltip contentStyle={{ background: 'var(--surface-2)', border: 'none', borderRadius: 12, fontSize: 12 }} itemStyle={{ color: 'var(--ink)' }} labelStyle={{ color: 'var(--fg-3)' }} />
              <Area type="monotone" dataKey="criados" name="Criados" stroke="var(--ink)" strokeWidth={2} fill="url(#prodGrad)" dot={{ r: 3.5, fill: 'var(--surface)', stroke: 'var(--ink)', strokeWidth: 2 }}>
                <LabelList dataKey="criados" position="top" offset={9} style={{ fontSize: 11, fontWeight: 600, fill: 'var(--fg-2)' }} />
              </Area>
              <Area type="monotone" dataKey="publicados" name="Publicados" stroke="var(--success)" strokeWidth={2} fill="transparent" />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <div className={`${card} p-4 md:p-6 lg:col-span-2`}>
          <div className="flex items-center gap-2.5 mb-4">
            <Target size={18} strokeWidth={1.8} />
            <div>
              <h3 className="text-[15px] md:text-[17px] font-bold tracking-tight">Status em {MONTH_NAMES[month].toLowerCase()}</h3>
              <p className="text-[12px] text-muted-foreground">Situação dos conteúdos do mês ({monthList.length} no total)</p>
            </div>
          </div>
          {monthList.length === 0 ? <p className="text-[13px] text-muted-foreground py-8 text-center">Nada criado neste mês.</p> : (
            <>
              <div className="md:hidden space-y-3.5">
                {statusGroups.map(g => {
                  const pct = Math.round((g.n / monthList.length) * 100)
                  return (
                    <div key={g.label} className="flex items-center gap-3">
                      <span className="w-9 h-9 rounded-[11px] flex items-center justify-center shrink-0" style={{ background: g.color + '22', color: g.color }}><g.icon size={16} strokeWidth={2} /></span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between text-[13px] mb-1.5">
                          <span className="font-medium">{g.label}</span>
                          <span className="tabular-nums"><b>{g.n}</b> <span className="text-fg-2">({pct}%)</span></span>
                        </div>
                        <div className="h-1.5 rounded-full bg-surface-3 overflow-hidden"><div className="h-full rounded-full" style={{ width: `${pct}%`, background: g.color }} /></div>
                      </div>
                    </div>
                  )
                })}
              </div>
              <div className="hidden md:flex h-3 rounded-full overflow-hidden bg-surface-3 mb-3">
                {statusGroups.filter(g => g.n > 0).map(g => <div key={g.label} style={{ width: `${(g.n / monthList.length) * 100}%`, background: g.color }} />)}
              </div>
              <div className="hidden md:block divide-y divide-line">
                {statusGroups.map(g => (
                  <div key={g.label} className="flex items-center gap-3 py-2.5 text-[13px]">
                    <span className="w-3 h-3 rounded-full shrink-0" style={{ background: g.color }} />
                    <span className="flex-1">{g.label}</span>
                    <span className="font-bold tabular-nums w-10 text-right">{g.n}</span>
                    <span className="text-fg-2 tabular-nums w-12 text-right">{Math.round((g.n / monthList.length) * 100)}%</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3 gap-3 md:gap-4">
        <div className={`${card} p-4 md:p-6`}>
          <h3 className="text-[15px] md:text-[17px] font-bold tracking-tight mb-3">Por cliente</h3>
          {byClient.length === 0 && <p className="text-[13px] text-muted-foreground py-6 text-center">Nada neste mês.</p>}
          <div className="divide-y divide-line">
            {byClient.map(c => (
              <div key={c.id} className="flex items-center gap-3 py-2.5">
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: c.color }} />
                <span className="text-[13px] font-medium truncate w-[38%]">{c.name}</span>
                <div className="flex-1 h-1.5 rounded-full bg-surface-3 overflow-hidden">
                  <div className="h-full rounded-full" style={{ width: `${Math.min(100, c.quota ? (c.n / c.quota) * 100 : (c.n / (byClient[0]?.n || 1)) * 100)}%`, background: c.quota && c.n >= c.quota ? 'var(--success)' : c.color }} />
                </div>
                <span className={`text-[12.5px] font-semibold tabular-nums w-12 text-right ${c.quota && c.n >= c.quota ? 'text-success' : ''}`}>{c.n}{c.quota ? `/${c.quota}` : ''}</span>
              </div>
            ))}
          </div>
        </div>

        <div className={`${card} p-4 md:p-6`}>
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-[15px] md:text-[17px] font-bold tracking-tight">Aprovados de primeira</h3>
            {firstAll.total > 0 && <span className="text-[20px] font-extrabold tabular-nums">{Math.round((firstAll.first / firstAll.total) * 100)}%</span>}
          </div>
          <p className="text-[12px] text-muted-foreground -mt-2 mb-2">{firstAll.total > 0 ? `${firstAll.first} de ${firstAll.total} aprovados em ${MONTH_NAMES[month].toLowerCase()} sem pedir ajuste` : 'Nenhum post aprovado neste mês.'}</p>
          <div className="divide-y divide-line">
            {firstByClient.map(c => {
              const pct = Math.round((c.first / c.total) * 100)
              return (
                <div key={c.id} className="flex items-center gap-3 py-2.5">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: c.color }} />
                  <span className="text-[13px] font-medium truncate w-[38%]">{c.name}</span>
                  <div className="flex-1 h-1.5 rounded-full bg-surface-3 overflow-hidden">
                    <div className="h-full rounded-full" style={{ width: `${pct}%`, background: pct >= 80 ? 'var(--success)' : pct >= 50 ? '#f5c451' : 'var(--danger)' }} />
                  </div>
                  <span className="text-[12.5px] font-semibold tabular-nums w-[92px] whitespace-nowrap text-right">{pct}% <span className="text-muted-foreground font-normal">{c.first}/{c.total}</span></span>
                </div>
              )
            })}
          </div>
        </div>

        <div className={`${card} p-4 md:p-6`}>
          <h3 className="text-[15px] md:text-[17px] font-bold tracking-tight mb-3">{top.some(t => t.eng > 0) ? 'Melhores posts do mês' : 'Últimos publicados'}</h3>
          {top.length === 0 && <p className="text-[13px] text-muted-foreground py-6 text-center">Nenhum post publicado neste mês.</p>}
          <div className="space-y-1.5">
            {top.map(({ p, eng }) => {
              const thumb = p.cover_url ?? p.media_urls?.[0] ?? p.media_url
              return (
                <button key={p.id} type="button" onClick={() => onPostClick(p)} className="w-full flex items-center gap-3 p-1.5 rounded-[14px] hover:bg-surface-2/60 text-left">
                  <span className="w-10 h-10 rounded-[10px] overflow-hidden bg-surface-2 shrink-0">
                    {thumb && !isVideoUrl(thumb) && <img src={toDirectImageUrl(thumb)} alt="" className="w-full h-full object-cover" onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none' }} />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-medium truncate">{displayTitle(p.title, p.content_type)}</span>
                    <span className="block text-[11.5px] text-muted-foreground truncate">{p.clients?.name ?? ''}</span>
                  </span>
                  <span className="text-[12px] text-fg-2 tabular-nums shrink-0">{eng > 0 ? `${eng.toLocaleString('pt-BR')} interações` : p.published_at ? `${p.published_at.slice(8, 10)}/${p.published_at.slice(5, 7)}` : ''}</span>
                </button>
              )
            })}
          </div>
        </div>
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
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4 backdrop-blur-sm" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="bg-surface rounded-2xl w-full max-w-md p-6 space-y-4 shadow-float">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Share2 size={15} className="text-ink" />
            <h2 className="text-sm font-semibold">Compartilhar calendário — {client.name}</h2>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X size={15} /></button>
        </div>
        <p className="text-xs text-muted-foreground">
          Link público, sem login. Mostra só o calendário de conteúdo de <strong>{client.name}</strong> — o cliente pode ver e aprovar/reprovar cada post.
        </p>
        <div className="bg-surface-2/70 rounded-xl px-3 py-2.5 space-y-2">
          <p className="text-xs text-muted-foreground">
            Cliente vê até <strong className="text-foreground">{currentLabel}</strong>. Meses seguintes liberam sozinhos perto do fim do mês.
          </p>
          {!nextAlreadyUnlocked && (
            <button
              onClick={unlockNextMonth}
              disabled={unlocking}
              className="text-xs text-ink hover:text-ink transition-colors disabled:opacity-50"
            >
              {unlocking ? 'Liberando...' : `Liberar ${nextMonthLabel} agora →`}
            </button>
          )}
        </div>
        <label className="flex items-center justify-between gap-3 bg-surface-2/70 rounded-xl px-3 py-2.5 cursor-pointer">
          <span className="text-xs">
            <span className="text-foreground font-medium">Compartilhar cronograma</span>
            <span className="block text-muted-foreground mt-0.5">Nesse mesmo link, o cliente também vê os projetos em andamento e o checklist de cada um.</span>
          </span>
          <input
            type="checkbox"
            checked={sharingSchedule}
            disabled={savingSharing}
            onChange={toggleSharingSchedule}
            className="w-4 h-4 accent-ink shrink-0"
          />
        </label>
        {loading ? (
          <div className="h-10 bg-canvas rounded-lg animate-pulse" />
        ) : (
          <div className="bg-surface-2/70 rounded-xl px-3 py-2.5 text-xs text-foreground break-all">{url}</div>
        )}
        <div className="flex gap-2">
          <button
            onClick={copyLink}
            disabled={loading}
            className={`flex-1 flex items-center justify-center gap-2 text-sm py-2.5 rounded-lg border transition-all disabled:opacity-50 ${
              copied ? 'border-success/40 text-success bg-success/5' : 'border-line hover:bg-surface-2'
            }`}
          >
            {copied ? <><Check size={13} /> Copiado!</> : <><Copy size={13} /> Copiar link</>}
          </button>
          <button
            onClick={regenerate}
            disabled={loading || regenerating}
            title="Gerar novo link (invalida o atual)"
            className="flex items-center justify-center gap-2 text-sm px-3 py-2.5 rounded-lg border border-line text-muted-foreground hover:text-foreground hover:bg-surface-2 transition-colors disabled:opacity-50"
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
  const [viewMode, setViewMode]       = useState<'calendario' | 'lista' | 'metricas'>('metricas')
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
  const [newDate, setNewDate]               = useState<string | undefined>(undefined)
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
  // cor de cada cliente: a da logo; sem logo, uma cor fixa pela ordem
  const logoColors = useLogoColors(clients.map(c => c.logo_url))
  const clientColor = (id: string) => {
    const idx = clients.findIndex(c => c.id === id)
    const c = clients[idx]
    const fromLogo = c?.logo_url ? logoColors[c.logo_url] : null
    return fromLogo ?? CLIENT_DOTS[(idx < 0 ? 0 : idx) % CLIENT_DOTS.length]
  }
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
          <PageHeader
            title="Conteúdo"
            subtitle={isAllClients ? 'Planeje, produza e acompanhe todo o conteúdo da agência em um só lugar.' : activeClientObj?.name ?? ''}
            actions={<>
              {!isAllClients && activeClientObj && (
                <div className="flex items-center h-9 rounded-full bg-surface shadow-card p-0.5 mr-1">
                  <button onClick={() => router.push(`/clientes/${activeClientObj.id}/hub`)} title="Hub da marca" aria-label="Hub da marca"
                    className="h-8 px-3 rounded-full inline-flex items-center gap-1.5 text-[12.5px] font-medium text-fg-2 hover:text-ink hover:bg-surface-2">
                    <Sparkles size={14} strokeWidth={1.8} /><span className="hidden lg:inline">Hub</span>
                  </button>
                  <span className="w-px h-4 bg-line" />
                  <button
                    onClick={() => toggleApproval(activeClientObj)}
                    title={activeClientObj.content_approval_enabled ? 'Cliente pode aprovar/reprovar posts — clique pra desativar' : 'Cliente não pode aprovar/reprovar posts — clique pra ativar'}
                    className={`h-8 px-3 rounded-full inline-flex items-center gap-1.5 text-[12.5px] font-medium hover:bg-surface-2 ${activeClientObj.content_approval_enabled ? 'text-success' : 'text-fg-3'}`}
                  >
                    {activeClientObj.content_approval_enabled ? <ShieldCheck size={14} /> : <ShieldOff size={14} />}
                    <span className="hidden sm:inline">Aprovação {activeClientObj.content_approval_enabled ? 'ligada' : 'desligada'}</span>
                  </button>
                  <span className="w-px h-4 bg-line" />
                  <button onClick={() => setShowShare(true)} title="Compartilhar link com o cliente" aria-label="Compartilhar"
                    className="h-8 px-3 rounded-full inline-flex items-center gap-1.5 text-[12.5px] font-medium text-fg-2 hover:text-ink hover:bg-surface-2">
                    <Share2 size={14} strokeWidth={1.8} /><span className="hidden lg:inline">Link</span>
                  </button>
                </div>
              )}
              <button onClick={() => setShowNew(true)} className={`${btnPrimary} flex-1 sm:flex-none ${viewMode !== 'lista' ? 'max-md:hidden' : ''}`}>
                <Plus size={16} strokeWidth={2.4} />
                Novo post
              </button>
            </>}
          />

          <div className="hidden md:flex flex-wrap gap-2 mt-4 mb-4 empty:hidden">
          {/* aprovados com a data já passada: provavelmente falta marcar como publicado */}
          {(() => {
            const today = localTodayStr()
            const late = posts.filter(p => p.status === 'aprovado' && p.scheduled_date && p.scheduled_date < today)
            if (!late.length || statusFilter === 'aprovado') return null
            return (
              <button onClick={() => { setStatusFilter('aprovado'); setViewMode('lista') }}
                className="inline-flex items-center gap-2.5 rounded-full bg-surface shadow-card pl-1.5 pr-4 h-10 text-left hover:bg-surface-2/60 max-w-full">
                <span className="w-7 h-7 rounded-full bg-success/15 flex items-center justify-center shrink-0"><Check size={16} className="text-success" /></span>
                <div className="min-w-0">
                  <p className="text-[13px] font-medium text-foreground truncate">
                    {late.length} post{late.length > 1 ? 's' : ''} aprovado{late.length > 1 ? 's' : ''} com a data já passada
                  </p>
                  
                </div>
                <span className="text-[13px] font-medium text-success shrink-0">Ver</span>
              </button>
            )
          })()}

          {/* aprovação interna: o que espera o Gustavo antes de ir para o cliente */}
          {pendingInternal.length > 0 && statusFilter !== 'aguardando_interna' && (() => {
            const byClient = new Map<string, number>()
            for (const p of pendingInternal) { const n = p.clients?.name ?? 'OWL'; byClient.set(n, (byClient.get(n) ?? 0) + 1) }
            return (
              <button onClick={showInternal}
                className="inline-flex items-center gap-2.5 rounded-full bg-surface shadow-card pl-1.5 pr-4 h-10 text-left hover:bg-surface-2/60 max-w-full">
                <span className="w-7 h-7 rounded-full bg-[#a855f7]/15 flex items-center justify-center shrink-0"><ShieldCheck size={16} className="text-[#a855f7]" /></span>
                <div className="min-w-0">
                  <p className="text-[13px] font-medium text-foreground truncate">
                    {pendingInternal.length} post{pendingInternal.length > 1 ? 's' : ''} na aprovação interna
                  </p>

                </div>
                <span className="text-[13px] font-medium text-[#a855f7] shrink-0">Revisar</span>
              </button>
            )
          })()}

          </div>

          {/* toolbar */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-4">
            <div role="tablist" className="grid grid-cols-3 md:inline-flex gap-0.5 p-1 rounded-full bg-surface shadow-card">
              {([['metricas', 'Desempenho', TrendingUp], ['calendario', 'Calendário', CalendarDays], ['lista', 'Lista', List]] as const).map(([v, label, Icon]) => (
                <button key={v} role="tab" aria-selected={viewMode === v} onClick={() => setViewMode(v)}
                  className={`h-8 md:h-9 px-2 md:px-5 rounded-full text-[12px] md:text-[13.5px] inline-flex items-center justify-center gap-1.5 md:gap-2 ${viewMode === v ? 'bg-ink text-on-ink font-semibold' : 'text-fg-3 hover:text-ink font-medium'}`}>
                  <Icon size={14} strokeWidth={1.8} />{label}
                </button>
              ))}
            </div>

            {(viewMode === 'calendario' || viewMode === 'metricas') && (
              <div className={`items-center gap-2 ${viewMode === 'calendario' ? 'hidden md:flex' : 'flex'}`}>
                <div className="flex-1 md:flex-none flex items-center justify-between h-9 md:h-11 rounded-full bg-surface shadow-card px-1">
                  <button onClick={prevMonth} aria-label="Mês anterior" className="w-9 h-9 flex items-center justify-center text-fg-2 hover:text-ink rounded-full"><ChevronLeft size={17} /></button>
                  <span className="text-[13px] md:text-[15px] font-bold text-center min-w-[150px]">{MONTH_NAMES[currentMonth.month]} {currentMonth.year}</span>
                  <button onClick={nextMonth} aria-label="Próximo mês" className="w-9 h-9 flex items-center justify-center text-fg-2 hover:text-ink rounded-full"><ChevronRight size={17} /></button>
                </div>
                <button onClick={() => { const n = new Date(); setCurrentMonth({ year: n.getFullYear(), month: n.getMonth() }) }}
                  className="h-9 md:h-11 px-4 md:px-5 rounded-full bg-surface shadow-card text-[12.5px] md:text-[13.5px] font-semibold hover:bg-surface-2">Hoje</button>
              </div>
            )}
          </div>

          {/* filtros: cliente, tipo, status, pesquisa (e mês na lista) */}
          <div className="mb-4 space-y-2">
            <div className="grid grid-cols-2 md:flex md:flex-wrap items-center gap-2">
              <PillSelect label="Cliente" value={activeClient} onChange={setActiveClient} className="md:w-[210px]"
                options={[{ value: 'todos', label: 'Todos os clientes' }, ...tabClients.map(c => ({ value: c.id, label: `${c.name}${c.status === 'encerrado' ? ' (encerrada)' : ''}` }))]} />
              <PillSelect label="Tipo" value={typeFilter ?? '__all'} onChange={v => setTypeFilter(v === '__all' ? null : v)} className="hidden md:flex md:w-[190px]"
                options={[{ value: '__all', label: 'Todos os tipos' }, ...TYPE_GROUPS.flatMap(g => {
                  const count = typeCounts.find(t => t.key === g.key)?.count ?? 0
                  return count === 0 && typeFilter !== g.key ? [] : [{ value: g.key, label: `${g.label} (${count})` }]
                })]} />
              <PillSelect label="Status" value={statusFilter} onChange={setStatusFilter} className="md:w-[190px]"
                options={[{ value: '', label: 'Todos os status' }, ...STATUSES.filter(st => !STATUS_OPTIONS_EXCLUDE.includes(st.key)).map(st => ({ value: st.key, label: st.label }))]} />
              {useListMonth && (
                <PillSelect label="Mês" value={listMonth} onChange={setListMonth} className="md:w-[170px]"
                  options={[{ value: '', label: 'Todos os meses' }, ...monthOptions.map(k => ({ value: k, label: monthLabel(k) }))]} />
              )}
              <div className="relative hidden md:block md:flex-1 md:min-w-[220px]">
                <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar conteúdo…"
                  className="w-full bg-surface shadow-card rounded-full pl-10 pr-9 h-10 text-[13.5px] focus:outline-none placeholder:text-muted-foreground" />
                {searching && <button onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground" aria-label="Limpar pesquisa"><X size={13} /></button>}
              </div>
            </div>
            {(hasFilters || endedClients.length > 0) && (
              <div className="hidden md:flex items-center gap-3 text-[12px] text-muted-foreground px-1">
                {endedClients.length > 0 && (
                  <button onClick={() => { setShowEnded(v => !v); if (showEnded && endedIds.has(activeClient)) setActiveClient('todos') }} className="hover:text-ink">
                    {showEnded ? 'Esconder encerradas' : `Mostrar encerradas (${endedClients.length})`}
                  </button>
                )}
                {hasFilters && <button onClick={clearFilters} className="ml-auto flex items-center gap-1 hover:text-ink"><X size={12} /> Limpar filtros</button>}
              </div>
            )}
            {searching && viewMode !== 'lista' && (
              <p className="text-[11.5px] text-muted-foreground px-1">Pesquisando em todos os meses: o resultado aparece em lista.</p>
            )}
          </div>

          {/* content area */}
          {loading ? (
            <div className="flex items-center justify-center h-40">
              <div className="w-6 h-6 border-2 border-ink border-t-transparent rounded-full animate-spin" />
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
              clientColor={clientColor}
              onNew={d => { setNewDate(d); setShowNew(true) }}
              onPrevMonth={prevMonth}
              onNextMonth={nextMonth}
            />
          ) : viewMode === 'metricas' ? (
            <MetricasView
              posts={filteredPosts}
              month={currentMonth.month}
              year={currentMonth.year}
              clients={clients}
              clientColor={clientColor}
              onPostClick={setSelectedPost}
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
          initialDate={newDate}
          onClose={() => { setShowNew(false); setNewDate(undefined) }}
          onCreated={onCreated}
        />
      )}

      {showShare && activeClientObj && (
        <ShareModal client={activeClientObj} onClose={() => setShowShare(false)} />
      )}
    </>
  )
}
