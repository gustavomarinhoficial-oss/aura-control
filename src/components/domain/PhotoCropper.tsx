'use client'

import { useEffect, useRef, useState } from 'react'
import { Loader2, Minus, Plus, X } from 'lucide-react'
import { uploadBlob } from '@/lib/utils/uploadImage'

const VIEW = 280 // tamanho do quadro na tela
const OUT = 512  // tamanho da imagem salva

// Editor da foto antes de salvar: arrasta pra posicionar, zoom pra aumentar (botões, rodinha
// do mouse ou pinça no celular). O que fica dentro do círculo é o que vai pro Hub.
export function PhotoCropper({ source, kind, onDone, onCancel }: {
  source: File | string
  kind: 'logo' | 'avatar'
  onDone: (url: string) => void
  onCancel: () => void
}) {
  const [img, setImg] = useState<HTMLImageElement | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [zoom, setZoom] = useState(1)
  const [pos, setPos] = useState({ x: 0, y: 0 }) // canto da imagem dentro do quadro
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef<{ dist: number; zoom: number } | null>(null)

  useEffect(() => {
    const url = typeof source === 'string' ? source : URL.createObjectURL(source)
    const el = new Image()
    if (typeof source === 'string') el.crossOrigin = 'anonymous'
    el.onload = () => {
      // abre centralizada, cobrindo o quadro
      const s = Math.max(VIEW / el.width, VIEW / el.height)
      setZoom(1)
      setPos({ x: (VIEW - el.width * s) / 2, y: (VIEW - el.height * s) / 2 })
      setImg(el)
    }
    el.onerror = () => setError('Não consegui abrir essa imagem.')
    el.src = url
    return () => { if (typeof source !== 'string') URL.revokeObjectURL(url) }
  }, [source])

  // escala base: a imagem cobre o quadro inteiro
  const base = img ? Math.max(VIEW / img.width, VIEW / img.height) : 1
  const scale = base * zoom
  const w = img ? img.width * scale : VIEW
  const h = img ? img.height * scale : VIEW
  // logo pode diminuir até caber inteira; foto sempre cobre o círculo
  const minZoom = img && kind === 'logo' ? Math.min(VIEW / img.width, VIEW / img.height) / base : 1
  const axis = (v: number, size: number) => size >= VIEW ? Math.min(0, Math.max(VIEW - size, v)) : (VIEW - size) / 2
  const clamp = (p: { x: number; y: number }, ww = w, hh = h) => ({ x: axis(p.x, ww), y: axis(p.y, hh) })

  // muda o zoom mantendo fixo o ponto (cx, cy) do quadro
  function zoomTo(next: number, cx = VIEW / 2, cy = VIEW / 2) {
    if (!img) return
    const z = Math.min(5, Math.max(minZoom, next))
    const ns = base * z
    const ix = (cx - pos.x) / scale, iy = (cy - pos.y) / scale
    setZoom(z)
    setPos(clamp({ x: cx - ix * ns, y: cy - iy * ns }, img.width * ns, img.height * ns))
  }

  function onPointerDown(e: React.PointerEvent) {
    e.currentTarget.setPointerCapture(e.pointerId)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()]
      pinch.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), zoom }
    }
  }
  function onPointerMove(e: React.PointerEvent) {
    const prev = pointers.current.get(e.pointerId)
    if (!prev) return
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.current.size === 2 && pinch.current) {
      const [a, b] = [...pointers.current.values()]
      const rect = e.currentTarget.getBoundingClientRect()
      zoomTo(pinch.current.zoom * Math.hypot(a.x - b.x, a.y - b.y) / pinch.current.dist, (a.x + b.x) / 2 - rect.left, (a.y + b.y) / 2 - rect.top)
    } else if (pointers.current.size === 1) {
      setPos(p => clamp({ x: p.x + e.clientX - prev.x, y: p.y + e.clientY - prev.y }))
    }
  }
  function onPointerUp(e: React.PointerEvent) {
    pointers.current.delete(e.pointerId)
    if (pointers.current.size < 2) pinch.current = null
  }
  function onWheel(e: React.WheelEvent) {
    const rect = e.currentTarget.getBoundingClientRect()
    zoomTo(zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1), e.clientX - rect.left, e.clientY - rect.top)
  }

  async function save() {
    if (!img) return
    setSaving(true)
    setError('')
    try {
      const canvas = document.createElement('canvas')
      canvas.width = OUT; canvas.height = OUT
      const ctx = canvas.getContext('2d')!
      if (kind === 'avatar') { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, OUT, OUT) }
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(img, -pos.x / scale, -pos.y / scale, VIEW / scale, VIEW / scale, 0, 0, OUT, OUT)
      const type = kind === 'logo' ? 'image/png' : 'image/jpeg'
      const blob = await new Promise<Blob | null>(res => canvas.toBlob(res, type, 0.92))
      if (!blob) throw new Error('Não consegui preparar a imagem.')
      onDone(await uploadBlob(blob, type, kind))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao salvar a foto')
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[90] bg-black/70 flex items-center justify-center p-4" onClick={e => { if (e.target === e.currentTarget && !saving) onCancel() }}>
      <div className="bg-[#1a1a1a] border border-[#2a2a2a] rounded-xl p-5 w-full max-w-sm space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">{kind === 'avatar' ? 'Ajustar foto' : 'Ajustar logo'}</h2>
          <button onClick={onCancel} disabled={saving} className="text-muted-foreground hover:text-foreground"><X size={15} /></button>
        </div>

        <div
          className="relative mx-auto overflow-hidden rounded-lg bg-[#0d0d0d] touch-none select-none cursor-grab active:cursor-grabbing"
          style={{ width: VIEW, height: VIEW }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onWheel={onWheel}
        >
          {img ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={img.src} alt="" draggable={false} className="absolute max-w-none pointer-events-none"
              style={{ left: pos.x, top: pos.y, width: w, height: h }} />
          ) : !error && (
            <div className="absolute inset-0 flex items-center justify-center"><Loader2 size={18} className="animate-spin text-muted-foreground" /></div>
          )}
          {/* escurece fora do círculo: o que aparece no Hub é só o de dentro */}
          <div className="absolute inset-0 pointer-events-none rounded-full" style={{ boxShadow: '0 0 0 9999px rgba(0,0,0,0.6)' }} />
          <div className="absolute inset-0 pointer-events-none rounded-full border-2 border-white/80" />
        </div>

        <div className="flex items-center gap-3">
          <button onClick={() => zoomTo(zoom / 1.2)} disabled={!img} className="w-8 h-8 rounded-lg border border-[#2a2a2a] hover:border-[#efefef] flex items-center justify-center" aria-label="Diminuir">
            <Minus size={13} />
          </button>
          <input type="range" min={minZoom} max={5} step={0.01} value={zoom} disabled={!img}
            onChange={e => zoomTo(Number(e.target.value))} className="flex-1 accent-[#efefef]" aria-label="Zoom" />
          <button onClick={() => zoomTo(zoom * 1.2)} disabled={!img} className="w-8 h-8 rounded-lg border border-[#2a2a2a] hover:border-[#efefef] flex items-center justify-center" aria-label="Aumentar">
            <Plus size={13} />
          </button>
        </div>
        <p className="text-[11px] text-muted-foreground text-center">Arraste a foto pra posicionar. Use o zoom (ou a pinça no celular) pra aproximar.</p>

        {error && <p className="text-xs text-[#ef4444]">{error}</p>}

        <div className="flex gap-3">
          <button onClick={onCancel} disabled={saving} className="flex-1 border border-[#2a2a2a] text-sm py-2.5 rounded-lg hover:bg-[#222222] transition-colors">Cancelar</button>
          <button onClick={save} disabled={!img || saving}
            className="flex-1 bg-[#efefef] hover:bg-[#d9d9d9] text-[#111111] text-sm py-2.5 rounded-lg transition-colors disabled:opacity-60 font-medium flex items-center justify-center gap-2">
            {saving && <Loader2 size={13} className="animate-spin" />}{saving ? 'Salvando...' : 'Salvar'}
          </button>
        </div>
      </div>
    </div>
  )
}
