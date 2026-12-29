'use client'

import Link from 'next/link'
import { Building2, UserCircle2 } from 'lucide-react'

// Sócios: troca entre as configurações do Hub (para todos) e as pessoais (o próprio perfil)
export function SettingsSwitch({ active }: { active: 'hub' | 'pessoal' }) {
  const opts = [
    { key: 'hub', href: '/configuracoes', label: 'Configurações do Hub', short: 'Do Hub', sub: 'Equipe, empresas, acessos, integrações', icon: Building2 },
    { key: 'pessoal', href: '/perfil', label: 'Configurações pessoais', short: 'Pessoais', sub: 'Seu perfil, foto, status e senha', icon: UserCircle2 },
  ] as const
  return (
    <div className="grid grid-cols-2 gap-2">
      {opts.map(o => {
        const on = o.key === active
        return (
          <Link key={o.key} href={o.href} aria-current={on ? 'page' : undefined}
            className={`rounded-[18px] p-3 md:p-4 flex items-center gap-3 border transition-colors min-w-0 ${on ? 'partner-gold-btn border-transparent shadow-[0_0_22px_rgba(212,175,55,.3)]' : 'bg-surface border-line text-fg-2 hover:text-ink hover:border-line-strong'}`}>
            <span className={`w-9 h-9 md:w-10 md:h-10 rounded-[12px] flex items-center justify-center shrink-0 ${on ? 'bg-on-ink/15' : 'bg-surface-2'}`}><o.icon size={20} strokeWidth={1.8} /></span>
            <span className="min-w-0">
              <span className="block text-caption md:text-body font-semibold truncate"><span className="sm:hidden">{o.short}</span><span className="hidden sm:inline">{o.label}</span></span>
              <span className={`hidden md:block text-caption truncate ${on ? 'opacity-70' : 'text-muted-foreground'}`}>{o.sub}</span>
            </span>
          </Link>
        )
      })}
    </div>
  )
}
