import { Crown } from 'lucide-react'
import { FULL_ACCESS, ROLE_NAME } from '@/lib/roles'

// Sócio = Gustavo, Gabriel e Thomas (acesso total no Hub) ou quem tiver o cargo "Sócio"
const PARTNER_NAMES = FULL_ACCESS.map(r => ROLE_NAME[r].toLowerCase())
export function isPartner(m: { name: string; job_title?: string | null }) {
  return PARTNER_NAMES.includes(m.name.trim().split(' ')[0].toLowerCase()) || /s[óo]ci[oa]/i.test(m.job_title ?? '')
}

export const GOLD = '#d4af37'

// Selo dourado com brilho passando
export function PartnerBadge({ size = 'sm' }: { size?: 'sm' | 'md' }) {
  return (
    <span className={`partner-badge inline-flex items-center gap-1 rounded-full font-bold uppercase tracking-wider text-[#1a1306] ${size === 'md' ? 'px-3 py-1 text-caption' : 'px-2 py-0.5 text-[10px]'}`}>
      <Crown size={size === 'md' ? 13 : 11} strokeWidth={2.4} /> Sócio
    </span>
  )
}
