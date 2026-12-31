'use client'

import { useCallback, useEffect, useState } from 'react'
import { OttoMark, OttoPanel, type OttoUser } from './OttoPanel'

// Abre o Otto de qualquer lugar: window.dispatchEvent(new CustomEvent('otto:open', { detail: { prompt?: string } }))
export function openOtto(prompt?: string) {
  window.dispatchEvent(new CustomEvent('otto:open', { detail: { prompt } }))
}

export function OttoButton({ user }: { user: OttoUser }) {
  const [open, setOpen] = useState(false)
  const [prompt, setPrompt] = useState<string | null>(null)
  const close = useCallback(() => { setOpen(false); setPrompt(null) }, [])

  useEffect(() => {
    const onOpen = (e: Event) => {
      const p = (e as CustomEvent<{ prompt?: string }>).detail?.prompt
      setPrompt(p ?? null)
      setOpen(true)
    }
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen(v => !v) }
    }
    window.addEventListener('otto:open', onOpen)
    window.addEventListener('keydown', onKey)
    return () => { window.removeEventListener('otto:open', onOpen); window.removeEventListener('keydown', onKey) }
  }, [])

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Abrir o Otto"
        className="fixed z-40 right-4 lg:right-6 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] lg:bottom-6 flex items-center gap-2.5 rounded-full bg-canvas/90 backdrop-blur-xl shadow-float border border-line p-1.5 lg:pr-4 hover:scale-[1.03] active:scale-95 transition-transform"
      >
        <OttoMark size={40} />
        <span className="hidden lg:flex flex-col items-start leading-tight">
          <span className="text-body font-semibold">Otto</span>
          <span className="text-[11px] text-muted-foreground">Ctrl K</span>
        </span>
      </button>
      <OttoPanel open={open} onClose={close} user={user} initialPrompt={prompt} />
    </>
  )
}
