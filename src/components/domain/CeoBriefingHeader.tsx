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

export function CeoBriefingHeader() {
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
      <div>
        <h1 className="text-[22px] sm:text-[26px] md:text-[30px] leading-tight font-bold tracking-tight">{greeting()}, {name} 👋</h1>
        <p className="text-sm text-muted-foreground mt-1">
          {new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}
        </p>
      </div>

      {/* A "Recomendação do Omar pra hoje" saiu a pedido do Gustavo (28/12/2026); ficam só os números do dia */}
      <>
          {briefing && (briefing.data.stats ?? []).length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {briefing.data.stats.map((s, i) => (
                <Link key={i} href={s.href} className="bg-surface border border-line hover:border-line-strong rounded-xl p-4 transition-colors shadow-card">
                  <p className="text-xs text-muted-foreground mb-1.5">{s.label}</p>
                  <p className="text-lg font-semibold">{s.value}</p>
                </Link>
              ))}
            </div>
          )}

          {(briefing?.data.alerts ?? []).map((a, i) => (
            <p key={i} className="text-xs text-muted-foreground">{a}.</p>
          ))}
        </>
    </div>
  )
}
