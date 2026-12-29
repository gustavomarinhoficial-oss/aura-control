'use client'

import { Children, isValidElement, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ChangeEvent, ReactElement, ReactNode, SelectHTMLAttributes } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown } from 'lucide-react'

// Caixa de opções do Hub: troca o <select> do navegador (aquele quadrado branco/azul)
// por uma lista no visual da OWL. Aceita as mesmas props e <option>/<optgroup>,
// então dá pra trocar <select> por <Select> sem mexer no resto.

type Opt = { value: string; label: ReactNode; text: string; disabled?: boolean; group?: string }

function textOf(n: ReactNode): string {
  if (n == null || typeof n === 'boolean') return ''
  if (typeof n === 'string' || typeof n === 'number') return String(n)
  if (Array.isArray(n)) return n.map(textOf).join('')
  if (isValidElement(n)) return textOf((n.props as { children?: ReactNode }).children)
  return ''
}

function collect(children: ReactNode, group?: string, out: Opt[] = []): Opt[] {
  Children.forEach(children, child => {
    if (!isValidElement(child)) return
    const el = child as ReactElement<{ value?: string | number; children?: ReactNode; disabled?: boolean; label?: string }>
    if (el.type === 'option') {
      const text = textOf(el.props.children)
      out.push({ value: String(el.props.value ?? text), label: el.props.children, text, disabled: el.props.disabled, group })
    } else if (el.type === 'optgroup') {
      collect(el.props.children, el.props.label, out)
    } else {
      collect(el.props.children, group, out)
    }
  })
  return out
}

type Props = Omit<SelectHTMLAttributes<HTMLSelectElement>, 'onChange'> & {
  onChange?: (e: ChangeEvent<HTMLSelectElement>) => void
  /** Classe só da lista que abre (opcional). */
  menuClassName?: string
}

export function HubSelect({ value, defaultValue, onChange, children, className = '', disabled, name, required, id, menuClassName = '', title, ...rest }: Props) {
  const opts = collect(children)
  const [inner, setInner] = useState(String(defaultValue ?? opts[0]?.value ?? ''))
  const current = value !== undefined ? String(value) : inner
  const selected = opts.find(o => o.value === current)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [pos, setPos] = useState<{ left: number; top: number; width: number; maxH: number; up: boolean } | null>(null)
  const btn = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLDivElement>(null)

  const place = useCallback(() => {
    const r = btn.current?.getBoundingClientRect()
    if (!r) return
    const below = window.innerHeight - r.bottom - 12
    const above = r.top - 12
    const up = below < 220 && above > below
    const width = Math.max(r.width, 180)
    const left = Math.min(Math.max(8, r.left), window.innerWidth - width - 8)
    setPos({ left, width, top: up ? r.top - 6 : r.bottom + 6, maxH: Math.min(340, up ? above : below), up })
  }, [])

  useLayoutEffect(() => { if (open) place() }, [open, place])

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent | TouchEvent) => {
      const t = e.target as Node
      if (btn.current?.contains(t) || list.current?.contains(t)) return
      setOpen(false)
    }
    const onScroll = (e: Event) => { if (list.current?.contains(e.target as Node)) return; place() }
    document.addEventListener('mousedown', close)
    document.addEventListener('touchstart', close)
    window.addEventListener('resize', place)
    window.addEventListener('scroll', onScroll, true)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('touchstart', close)
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [open, place])

  // ao abrir, rola até a opção escolhida
  useEffect(() => {
    if (!open || !list.current) return
    const el = list.current.querySelector<HTMLElement>('[data-active="1"]') ?? list.current.querySelector<HTMLElement>('[aria-selected="true"]')
    el?.scrollIntoView({ block: 'nearest' })
  }, [open, active])

  const pick = (o: Opt) => {
    if (o.disabled) return
    setOpen(false)
    btn.current?.focus()
    if (o.value === current) return
    if (value === undefined) setInner(o.value)
    const target = { value: o.value, name: name ?? '', id: id ?? '' } as unknown as HTMLSelectElement
    onChange?.({ target, currentTarget: target } as ChangeEvent<HTMLSelectElement>)
  }

  const openMenu = () => { setActive(Math.max(0, opts.findIndex(o => o.value === current))); setOpen(true) }

  const onKey = (e: React.KeyboardEvent) => {
    if (disabled) return
    if (!open && ['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); openMenu(); return }
    if (!open) return
    if (e.key === 'Escape' || e.key === 'Tab') { setOpen(false); return }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const dir = e.key === 'ArrowDown' ? 1 : -1
      let i = active
      for (let k = 0; k < opts.length; k++) { i = (i + dir + opts.length) % opts.length; if (!opts[i].disabled) break }
      setActive(i)
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      if (opts[active]) pick(opts[active])
    } else if (e.key.length === 1) {
      const i = opts.findIndex(o => !o.disabled && o.text.toLowerCase().startsWith(e.key.toLowerCase()))
      if (i >= 0) setActive(i)
    }
  }

  // o campo mantém o visual que cada tela já dava; só tiramos a seta nativa
  const hasPad = /\b(px|pr)-/.test(className)
  return (
    <>
      <button ref={btn} type="button" id={id} disabled={disabled} title={title} aria-haspopup="listbox" aria-expanded={open}
        aria-label={rest['aria-label']} onClick={() => (open ? setOpen(false) : openMenu())} onKeyDown={onKey}
        className={`relative inline-flex items-center gap-2 text-left cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 ${hasPad ? '' : 'px-3'} ${className} !pr-8`}>
        <span className={`flex-1 min-w-0 truncate ${selected && selected.value !== '' ? '' : 'text-muted-foreground'}`}>{selected?.label ?? ''}</span>
        <ChevronDown size={15} className={`absolute right-2.5 top-1/2 -translate-y-1/2 text-fg-3 pointer-events-none transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {(name || required) && (
        <select name={name} required={required} value={current} onChange={() => {}} tabIndex={-1} aria-hidden
          className="sr-only" style={{ position: 'absolute', opacity: 0, pointerEvents: 'none', width: 1, height: 1 }}>
          {opts.map(o => <option key={o.value} value={o.value}>{o.text}</option>)}
        </select>
      )}
      {open && pos && typeof document !== 'undefined' && createPortal(
        <div ref={list} role="listbox" onKeyDown={onKey}
          style={{ left: pos.left, width: pos.width, maxHeight: pos.maxH, ...(pos.up ? { bottom: window.innerHeight - pos.top } : { top: pos.top }) }}
          className={`fixed z-[1000] overflow-y-auto overscroll-contain rounded-2xl bg-surface-2 border border-line shadow-[0_18px_50px_-12px_rgba(0,0,0,0.6)] p-1.5 animate-in fade-in zoom-in-95 duration-100 ${menuClassName}`}>
          {opts.map((o, i) => (
            <div key={o.value + i}>
              {o.group && o.group !== opts[i - 1]?.group && (
                <p className="px-2.5 pt-2.5 pb-1 text-[10.5px] font-semibold uppercase tracking-wider text-fg-4">{o.group}</p>
              )}
              <button type="button" role="option" aria-selected={o.value === current} data-active={i === active ? '1' : undefined}
                disabled={o.disabled} onMouseEnter={() => setActive(i)} onClick={() => pick(o)}
                className={`w-full flex items-center gap-2 rounded-xl px-2.5 py-2 text-left text-[13.5px] transition-colors disabled:opacity-40 ${
                  i === active ? 'bg-surface-3' : ''} ${o.value === current ? 'font-semibold text-ink' : 'text-fg-2'}`}>
                <span className="flex-1 min-w-0 truncate">{o.label}</span>
                {o.value === current && <Check size={15} strokeWidth={2.2} className="shrink-0 text-ink" />}
              </button>
            </div>
          ))}
        </div>,
        document.body,
      )}
    </>
  )
}
