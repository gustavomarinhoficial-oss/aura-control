'use client'

import { AlertCircle } from 'lucide-react'
import { type Activation, STAGES, isStageLate, budgetStatus } from '@/lib/influencers/activations'
import { formatBRL } from '@/lib/utils/format'
import { brDate, type InfluencerRow } from '@/lib/influencers/contacts'
import { isContentLate } from '@/lib/influencers/deals'
import { alpha } from '@/lib/utils'

// Quadro das ativações em andamento: uma coluna por etapa do processo
export function ActivationBoard({ activations, contacts, today, onOpen }: { activations: Activation[]; contacts: InfluencerRow[]; today: string; onOpen: (a: Activation) => void }) {
  const open = activations.filter(a => a.status === 'andamento')
  return (
    <div className="overflow-x-auto -mx-4 px-4 md:mx-0 md:px-0 pb-2" style={{ scrollbarWidth: 'thin' }}>
      <div className="grid grid-flow-col auto-cols-[78%] sm:auto-cols-[240px] xl:grid-cols-7 xl:auto-cols-auto gap-2.5">
        {STAGES.map(st => {
          const cards = open.filter(a => a.stage === st.n)
          return (
            <div key={st.n} className="rounded-xl p-2 space-y-1.5 min-h-[120px]" style={{ background: alpha(st.color, '10'), border: `1px solid ${alpha(st.color, '30')}` }}>
              <div className="px-1 pt-0.5 pb-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-bold" style={{ color: st.color }}>{st.n}</span>
                  <span className="text-[11px] font-semibold leading-tight">{st.short}</span>
                  <span className="text-[11px] text-muted-foreground bg-canvas px-1.5 rounded-full ml-auto">{cards.length}</span>
                </div>
                <p className="text-[11px] text-muted-foreground">{st.owner}{st.alt ? ` ou ${st.alt}` : ''}</p>
              </div>
              {cards.map(a => {
                const late = isStageLate(a, today)
                const cands = contacts.filter(c => c.activation_id === a.id)
                const b = budgetStatus(a, cands)
                const over = b.closedOver || b.approvedOver
                const waitingClient = a.stage === 3 && a.sent_to_client_at && !a.client_reviewed_at
                const lateContent = cands.filter(c => isContentLate(c, today)).length
                return (
                  <button key={a.id} onClick={() => onOpen(a)}
                    className={`w-full text-left bg-canvas border rounded-lg p-2.5 hover:border-line-strong transition-colors ${late || over || lateContent ? 'border-danger/50' : 'border-line'}`}>
                    <p className="text-xs font-semibold truncate">{a.clients?.name ?? 'Sem cliente'}</p>
                    {a.objective && <p className="text-[11px] text-muted-foreground line-clamp-2 mt-0.5">{a.objective}</p>}
                    <p className="text-[11px] text-muted-foreground mt-1">👤 {a.stage_owner ?? st.owner}{a.budget ? ` · ${formatBRL(a.budget)}` : a.budget_open ? ' · sem verba' : ''}</p>
                    {over && <p className="text-[11px] mt-0.5 text-danger flex items-center gap-1"><AlertCircle size={10} /> verba estourada</p>}
                    {waitingClient && <p className="text-[11px] mt-0.5 text-warning">esperando o cliente</p>}
                    {lateContent > 0 && <p className="text-[11px] mt-0.5 text-danger flex items-center gap-1"><AlertCircle size={10} /> conteúdo atrasado{lateContent > 1 ? ` (${lateContent})` : ''}</p>}
                    {a.stage_due && (
                      <p className={`text-[11px] mt-0.5 flex items-center gap-1 ${late ? 'text-danger' : 'text-muted-foreground'}`}>
                        {late && <AlertCircle size={10} />}{late ? `prazo vencido (${brDate(a.stage_due)})` : `prazo ${brDate(a.stage_due)}`}
                      </p>
                    )}
                  </button>
                )
              })}
              {cards.length === 0 && <p className="text-[11px] text-muted-foreground text-center py-3">—</p>}
            </div>
          )
        })}
      </div>
    </div>
  )
}
