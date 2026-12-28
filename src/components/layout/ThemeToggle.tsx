'use client'

import { useEffect, useState } from 'react'
import { Monitor, Moon, Sun } from 'lucide-react'

type Theme = 'auto' | 'light' | 'dark'
const KEY = 'owl-theme'

const OPTIONS: { value: Theme; label: string; icon: typeof Sun }[] = [
  { value: 'auto',  label: 'Automático', icon: Monitor },
  { value: 'light', label: 'Claro',      icon: Sun },
  { value: 'dark',  label: 'Escuro',     icon: Moon },
]

/** Aplica o tema na página. "auto" segue o aparelho (claro de dia / escuro, conforme o celular ou computador). */
function apply(theme: Theme) {
  const root = document.documentElement
  if (theme === 'auto') delete root.dataset.theme
  else root.dataset.theme = theme
  const dark = theme === 'dark' || (theme === 'auto' && !window.matchMedia('(prefers-color-scheme: light)').matches)
  document.querySelectorAll('meta[name="theme-color"]').forEach(m => m.setAttribute('content', dark ? '#000000' : '#f5f5f7'))
}

/** Botão de tema no estilo Apple: Automático · Claro · Escuro. Cada pessoa escolhe o seu (fica salvo no aparelho). */
export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const [theme, setTheme] = useState<Theme>('auto')

  useEffect(() => {
    const saved = localStorage.getItem(KEY)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (saved === 'light' || saved === 'dark') setTheme(saved)
  }, [])

  function choose(t: Theme) {
    setTheme(t)
    if (t === 'auto') localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, t)
    apply(t)
  }

  return (
    <div role="radiogroup" aria-label="Tema" className="flex items-center gap-0.5 p-0.5 rounded-[10px] bg-surface-2 w-full">
      {OPTIONS.map(({ value, label, icon: Icon }) => {
        const active = theme === value
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={active}
            title={label}
            onClick={() => choose(value)}
            className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg text-xs font-medium ${compact ? 'h-7' : 'h-8'} ${
              active ? 'bg-surface text-ink shadow-card' : 'text-muted-foreground hover:text-ink'
            }`}
          >
            <Icon size={13} strokeWidth={active ? 2.2 : 1.8} />
            {!compact && <span>{label}</span>}
          </button>
        )
      })}
    </div>
  )
}

