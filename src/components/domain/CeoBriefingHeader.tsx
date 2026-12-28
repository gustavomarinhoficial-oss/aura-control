'use client'

import { useEffect, useState, useCallback } from 'react'
import Link from 'next/link'
import { useRole } from '@/lib/hooks/useRole'
import { ROLE_NAME } from '@/lib/roles'

interface Foco {
  title: string
  due_date: string | null
  priority: string
  cliente: string | null
}

interface Stat {
  label: string
  value: string
  href: string
}

interface Briefing {
  recommendation: string
  focos: Foco[]
  data: { stats: Stat[]; alerts: string[] }
}

function greeting() {
  const h = new Date().getHours()
  if (h < 12) return 'Bom dia'
  if (h < 18) return 'Boa tarde'
  return 'Boa noite'
}

export function CeoBriefingHeader({ statsOnly = false }: { statsOnly?: boolean } = {}) {
  const role = useRole()
  const name = ROLE_NAME[role] || ''
  const [briefing, setBriefing] = useState<Briefing | null>(null)

  const load = useCallback(() => {
    fetch('/api/ceo-briefing')
      .then(r => r.json())
      .then(d => { if (!d.error) setBriefing(d) })
      .catch(() => {})
  }, [])

  useEffect(() => { load() }, [load])

  if (!name) return null

  return (
    <div className="space-y-4">
      {!statsOnly && <div>
        <h1 className="text-[24px] md:text-[28px] leading-[1.15] font-bold tracking-tight">{greeting()}, {name} 👋</h1>
        <p className="text-[13px] text-muted-foreground mt-1 first-letter:uppercase">
          {new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}
        </p>
      </div>}

      {/* A "Recomendação do Omar pra hoje" saiu a pedido do Gustavo (28/12/2026); ficam só os números do dia */}
      <>
          {briefing && (briefing.data.stats ?? []).length > 0 && (
            <div className="grid grid-cols-3 gap-2 sm:gap-4">
              {briefing.data.stats.map((s, i) => (
                <Link key={i} href={s.href} className="bg-surface rounded-[20px] p-3 sm:p-4 shadow-card hover:bg-surface-2/40 min-w-0">
                  <p className="text-[11px] sm:text-[13px] font-medium text-muted-foreground leading-tight line-clamp-2">{s.label}</p>
                  <p className="text-[16px] sm:text-[20px] font-semibold tracking-tight tabular-nums mt-1 truncate">{s.value}</p>
                </Link>
              ))}
            </div>
          )}

          {(briefing?.data.alerts ?? []).map((a, i) => (
            <p key={i} className="text-[13px] text-muted-foreground px-1">{a}.</p>
          ))}
        </>
    </div>
  )
}
