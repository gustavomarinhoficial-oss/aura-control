'use client'

import { useEffect, useState } from 'react'
import { OwlMark } from './OwlMark'

const KEY = 'owl_agency_logo'
const EVENT = 'agency-logo'

// Avisa o resto da tela quando o logo muda nas Configurações
export function setAgencyLogoCache(url: string | null) {
  if (url) localStorage.setItem(KEY, url); else localStorage.removeItem(KEY)
  window.dispatchEvent(new Event(EVENT))
}

export function useAgencyLogo(): string | null {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    const read = () => setUrl(localStorage.getItem(KEY))
    read()
    window.addEventListener(EVENT, read)
    fetch('/api/settings/agency').then(r => r.json()).then(d => {
      const v = d?.logo_url ?? null
      if (v !== localStorage.getItem(KEY)) setAgencyLogoCache(v)
    }).catch(() => {})
    return () => window.removeEventListener(EVENT, read)
  }, [])
  return url
}

// Logo da agência: o que foi enviado nas Configurações ou, sem nada, a coruja da OWL
export function AgencyLogo({ size = 24, className = '' }: { size?: number; className?: string }) {
  const url = useAgencyLogo()
  // eslint-disable-next-line @next/next/no-img-element
  if (url) return <img src={url} alt="" width={size} height={size} className={`shrink-0 object-contain ${className}`} style={{ width: size, height: size }} />
  return <OwlMark size={size} className={className} />
}
