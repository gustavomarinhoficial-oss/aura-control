'use client'

import { useState } from 'react'
import { Sparkles } from 'lucide-react'
import { OmarPanel } from './OmarPanel'

export function OmarButton() {
  const [open, setOpen] = useState(false)

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="fixed right-4 lg:right-6 bottom-[calc(4.5rem+env(safe-area-inset-bottom)+12px)] lg:bottom-6 z-40 flex items-center gap-2 h-11 pl-3 pr-4 rounded-full bg-ink text-on-ink shadow-lg shadow-ink/30 hover:bg-ink-hover transition-colors"
      >
        <Sparkles size={17} />
        <span className="text-body font-semibold">Omar</span>
      </button>
      <OmarPanel open={open} onOpenChange={setOpen} />
    </>
  )
}
