'use client'

import { useEffect, useState } from 'react'

// Cor principal de cada logo de cliente, lida da própria imagem no navegador.
// Ignora fundo branco/preto/cinza e devolve a cor mais presente, clareada se preciso
// pra aparecer bem no fundo escuro do Hub. Fica guardada no navegador por logo.

const CACHE_KEY = 'logo-colors-v1'
const memory = new Map<string, string | null>()

function readCache(): Record<string, string | null> {
  try { return JSON.parse(localStorage.getItem(CACHE_KEY) ?? '{}') } catch { return {} }
}
function writeCache(url: string, color: string | null) {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify({ ...readCache(), [url]: color })) } catch {}
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255
  const max = Math.max(r, g, b), min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [h * 60, s, l]
}

async function extract(url: string): Promise<string | null> {
  const img = new Image()
  img.crossOrigin = 'anonymous'
  img.src = url
  await img.decode()
  const size = 40
  const canvas = document.createElement('canvas')
  canvas.width = size; canvas.height = size
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  ctx.drawImage(img, 0, 0, size, size)
  const { data } = ctx.getImageData(0, 0, size, size)

  // agrupa por faixa de matiz (24 faixas) e soma as cores de cada faixa
  const buckets = new Map<number, { n: number; h: number; s: number; l: number }>()
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue
    const [h, s, l] = rgbToHsl(data[i], data[i + 1], data[i + 2])
    if (s < 0.25 || l < 0.12 || l > 0.92) continue // fundo, texto preto, cinzas
    const k = Math.floor(h / 15)
    const b = buckets.get(k) ?? { n: 0, h: 0, s: 0, l: 0 }
    b.n++; b.h += h; b.s += s; b.l += l
    buckets.set(k, b)
  }
  const best = [...buckets.values()].sort((a, b) => b.n - a.n)[0]
  if (!best || best.n < 12) return null // logo sem cor (preta, branca ou cinza)
  const h = Math.round(best.h / best.n)
  const s = Math.round(Math.min(0.85, Math.max(0.45, best.s / best.n)) * 100)
  const l = Math.round(Math.min(0.68, Math.max(0.55, best.l / best.n)) * 100)
  return `hsl(${h} ${s}% ${l}%)`
}

async function colorOf(url: string): Promise<string | null> {
  if (memory.has(url)) return memory.get(url)!
  const cached = readCache()
  if (url in cached) { memory.set(url, cached[url]); return cached[url] }
  let color: string | null = null
  try { color = await extract(url) } catch { color = null }
  memory.set(url, color)
  writeCache(url, color)
  return color
}

// { [logoUrl]: cor | null }
export function useLogoColors(urls: (string | null | undefined)[]): Record<string, string | null> {
  const key = [...new Set(urls.filter(Boolean) as string[])].sort().join('|')
  const [colors, setColors] = useState<Record<string, string | null>>({})
  useEffect(() => {
    let alive = true
    const list = key ? key.split('|') : []
    Promise.all(list.map(async u => [u, await colorOf(u)] as const)).then(pairs => {
      if (alive) setColors(Object.fromEntries(pairs))
    })
    return () => { alive = false }
  }, [key])
  return colors
}
