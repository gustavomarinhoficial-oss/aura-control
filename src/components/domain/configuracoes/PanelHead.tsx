import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

// Cabeçalho dos painéis das Configurações: ícone num quadradinho, título, descrição e ação à direita
export function PanelHead({ icon: Icon, title, sub, action }: { icon: LucideIcon; title: string; sub?: string; action?: ReactNode }) {
  return (
    <div className="flex items-start gap-3 mb-4">
      <div className="w-10 h-10 rounded-[12px] bg-surface-2 flex items-center justify-center text-fg-2 shrink-0"><Icon size={18} /></div>
      <div className="flex-1 min-w-0">
        <h2 className="text-[15px] font-bold text-ink leading-tight">{title}</h2>
        {sub && <p className="text-[11.5px] text-muted-foreground mt-0.5">{sub}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  )
}

export const panelCls = 'bg-surface rounded-[20px] shadow-card p-4 md:p-5 min-w-0'
