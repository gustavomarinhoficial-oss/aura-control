'use client'

import { useEffect, type ReactNode } from 'react'
import { ArrowLeft, X, type LucideIcon } from 'lucide-react'

// Janela grande no padrão das tarefas: no computador centralizada, no celular tela cheia com o botão embaixo
export function BigModal({ icon: Icon, iconClass = '', title, subtitle, onClose, footer, children, width = 680 }: {
  icon: LucideIcon; iconClass?: string; title: string; subtitle?: string; onClose: () => void; footer: ReactNode; children: ReactNode; width?: number
}) {
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [])
  return (
    <div className="fixed inset-0 z-50 h-dvh" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm pointer-events-none" />
      <div className="absolute inset-0 md:inset-auto md:left-1/2 md:top-1/2 md:-translate-x-1/2 md:-translate-y-1/2 md:max-h-[calc(100dvh-3rem)] bg-canvas md:rounded-[26px] shadow-float flex flex-col overflow-hidden animate-in zoom-in-95 fade-in duration-200"
        style={{ width: `min(${width}px, 100vw)` }}>
        <div className="flex items-center gap-3 md:gap-4 px-4 md:px-7 py-4 md:py-5 border-b border-line shrink-0 pt-[max(0.875rem,env(safe-area-inset-top))]">
          <button type="button" onClick={onClose} aria-label="Voltar" className="md:hidden w-9 h-9 -ml-1 flex items-center justify-center rounded-full hover:bg-surface-2"><ArrowLeft size={20} /></button>
          <span className={`hidden md:flex w-14 h-14 rounded-full bg-surface shadow-card items-center justify-center shrink-0 ${iconClass}`}><Icon size={26} strokeWidth={1.6} /></span>
          <div className="min-w-0 flex-1">
            <h2 className="text-title md:text-display font-extrabold tracking-tight leading-tight">{title}</h2>
            {subtitle && <p className="text-caption md:text-body text-muted-foreground truncate">{subtitle}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" className="w-10 h-10 flex items-center justify-center rounded-full hover:bg-surface-2 shrink-0"><X size={20} /></button>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 md:px-7 py-4 md:py-6">{children}</div>
        <div className="shrink-0 border-t border-line px-4 md:px-7 py-3 md:py-4 flex items-center justify-end gap-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <button type="button" onClick={onClose} className="hidden md:inline-flex h-11 px-6 items-center rounded-full border border-line-strong text-body font-medium hover:bg-surface-2">Cancelar</button>
          {footer}
        </div>
      </div>
    </div>
  )
}

export const bigSubmitCls = 'flex-1 md:flex-none h-12 md:h-11 px-6 rounded-full bg-ink text-on-ink text-body md:text-body font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60'
export const bigInputCls = 'w-full bg-surface shadow-card rounded-[14px] px-4 py-3 text-body text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ink/30'

// Casca do pop-up central (para janelas que já têm cabeçalho e rodapé próprios).
// Substitui as antigas abas laterais: no computador fica no meio da tela, no celular ocupa a tela toda.
export function ModalShell({ onClose, width = 760, children, z = 50 }: { onClose: () => void; width?: number; children: ReactNode; z?: number }) {
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey) }
  }, [onClose])
  return (
    <div className="fixed inset-0 h-dvh flex items-center justify-center md:p-6" style={{ zIndex: z }} onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm pointer-events-none" />
      <div className="relative w-full h-full md:h-auto md:max-h-[calc(100dvh-3rem)] bg-canvas md:rounded-[26px] shadow-float flex flex-col overflow-hidden animate-in zoom-in-95 fade-in duration-200"
        style={{ maxWidth: `min(${width}px, 100vw)` }} onClick={e => e.stopPropagation()}>
        {children}
      </div>
    </div>
  )
}
