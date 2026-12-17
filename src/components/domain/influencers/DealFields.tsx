'use client'

import { useState } from 'react'
import { Check, Wallet, ExternalLink, AlertCircle } from 'lucide-react'
import { MoneyInput } from '@/components/ui/MoneyInput'
import { formatBRL } from '@/lib/utils/format'
import { type InfluencerRow, brDate } from '@/lib/influencers/contacts'
import { CONTRACT_STATUSES, CONTENT_STATUSES, PAYMENT_SUGGESTION, isDeal, isContentLate, suggestInstallments, dealValue } from '@/lib/influencers/deals'

const input = 'w-full bg-[#111111] border border-[#2a2a2a] rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:border-[#efefef] placeholder:text-muted-foreground text-foreground'
const label = 'text-[10px] text-muted-foreground block mb-0.5'

// Campos das etapas 4 a 7 de um influenciador dentro da ativação. Cada campo salva sozinho ao sair dele.
export function DealFields({ c, stage, today, canFinance, onSave, onUpdated }: {
  c: InfluencerRow
  stage: number
  today: string
  canFinance: boolean
  onSave: (body: Record<string, unknown>) => void
  onUpdated: (row: InfluencerRow) => void
}) {
  const deal = isDeal(c)
  const late = isContentLate(c, today)
  return (
    <div className="space-y-2.5 pt-1">
      {/* etapa 4: negociação */}
      <Group title="Negociação">
        <div className="grid grid-cols-2 gap-2">
          <div>
            <span className={label}>Valor fechado</span>
            <MoneyField key={`cv-${c.id}-${c.closed_value ?? ''}`} initial={c.closed_value} placeholder={c.value ? `teto ${formatBRL(c.value)}` : '0,00'}
              onSave={v => onSave({ closed_value: v })} />
          </div>
          <div>
            <span className={label}>Contrato</span>
            <select value={c.contract_status ?? ''} onChange={e => onSave({ contract_status: e.target.value || null })} className={input}>
              <option value="">—</option>
              {CONTRACT_STATUSES.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
            </select>
          </div>
        </div>
        <div>
          <span className={label}>Condição de pagamento</span>
          <TextField key={`pt-${c.id}-${c.payment_terms ?? ''}`} initial={c.payment_terms} placeholder={`ex.: ${PAYMENT_SUGGESTION}`} onSave={v => onSave({ payment_terms: v })} />
          {!c.payment_terms && (
            <button onClick={() => onSave({ payment_terms: PAYMENT_SUGGESTION })} className="text-[10px] text-muted-foreground hover:text-foreground mt-0.5">usar &quot;{PAYMENT_SUGGESTION}&quot;</button>
          )}
        </div>
        {canFinance && deal && <FinanceLaunch c={c} today={today} onUpdated={onUpdated} />}
      </Group>

      {/* etapas 5 e 6: data, briefing e conteúdo */}
      {stage >= 5 && deal && (
        <Group title="Data, briefing e conteúdo">
          <div className="grid grid-cols-3 gap-2">
            <div>
              <span className={label}>Data da postagem</span>
              <input type="date" value={c.post_date ?? ''} onChange={e => onSave({ post_date: e.target.value || null })} className={input} />
            </div>
            <div>
              <span className={label}>Horário</span>
              <input type="time" value={c.post_time ?? ''} onChange={e => onSave({ post_time: e.target.value || null })} className={input} />
            </div>
            <div>
              <span className={label}>Vídeo até</span>
              <input type="date" value={c.content_due ?? ''} onChange={e => onSave({ content_due: e.target.value || null })} className={`${input} ${late ? '!border-[#ef4444]/60' : ''}`} />
            </div>
          </div>
          <LinkField title="Link do briefing" value={c.briefing_url} onSave={v => onSave({ briefing_url: v })} />
          <LinkField title="Link do conteúdo para aprovação" value={c.content_url} onSave={v => onSave({ content_url: v })} />
          <div className="grid grid-cols-2 gap-2">
            <div>
              <span className={label}>Status do conteúdo</span>
              <select value={c.content_status ?? ''} onChange={e => onSave({ content_status: e.target.value || null })} className={input}
                style={{ color: CONTENT_STATUSES.find(s => s.key === c.content_status)?.color }}>
                <option value="">Esperando o vídeo</option>
                {CONTENT_STATUSES.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
              </select>
            </div>
            <LinkField title="Link da postagem" value={c.post_url} onSave={v => onSave({ post_url: v })} />
          </div>
          {late && <p className="text-[10px] text-[#ef4444] flex items-center gap-1"><AlertCircle size={10} /> O vídeo devia ter chegado até {brDate(c.content_due)}. A Mariana foi avisada.</p>}
          <p className="text-[10px] text-muted-foreground">Colou o link do conteúdo: o Gabriel e a Julia são avisados para aprovar. Pediu ajuste: a Mariana é avisada.</p>
        </Group>
      )}

      {/* etapa 7: resultado */}
      {stage >= 7 && deal && (
        <Group title="Resultado">
          <div className="grid grid-cols-4 gap-2">
            {([['reach', 'Alcance'], ['views', 'Visualizações'], ['interactions', 'Interações'], ['new_followers', 'Seguidores novos']] as const).map(([k, t]) => (
              <div key={k}>
                <span className={label}>{t}</span>
                <NumberField key={`${k}-${c.id}-${c[k] ?? ''}`} initial={c[k]} onSave={v => onSave({ [k]: v })} />
              </div>
            ))}
          </div>
          <TextField key={`rn-${c.id}-${c.result_notes ?? ''}`} initial={c.result_notes} placeholder="Observações (entregou bem? faria de novo?)" onSave={v => onSave({ result_notes: v })} />
        </Group>
      )}
    </div>
  )
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5 border-t border-[#2a2a2a] pt-2">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{title}</p>
      {children}
    </div>
  )
}

function TextField({ initial, placeholder, onSave }: { initial: string | null | undefined; placeholder?: string; onSave: (v: string | null) => void }) {
  const start = initial ?? ''
  const [v, setV] = useState(start)
  return <input value={v} placeholder={placeholder} onChange={e => setV(e.target.value)} onBlur={() => { if (v.trim() !== start) onSave(v.trim() || null) }} className={input} />
}

function LinkField({ title, value, onSave }: { title: string; value: string | null | undefined; onSave: (v: string | null) => void }) {
  return (
    <div>
      <span className={`${label} flex items-center gap-1`}>
        {title}
        {value && <a href={value} target="_blank" rel="noreferrer" className="hover:text-foreground"><ExternalLink size={9} /></a>}
      </span>
      <TextField key={`${title}-${value ?? ''}`} initial={value} placeholder="https://" onSave={onSave} />
    </div>
  )
}

function NumberField({ initial, onSave }: { initial: number | null | undefined; onSave: (v: number | null) => void }) {
  const start = initial != null ? initial.toLocaleString('pt-BR') : ''
  const [v, setV] = useState(start)
  return (
    <input inputMode="numeric" value={v} onChange={e => setV(e.target.value.replace(/[^\d.]/g, ''))}
      onBlur={() => { if (v !== start) onSave(v === '' ? null : Number(v.replace(/\./g, ''))) }} className={input} />
  )
}

function MoneyField({ initial, placeholder, onSave }: { initial: number | null | undefined; placeholder: string; onSave: (v: string | null) => void }) {
  const start = initial != null ? String(initial) : ''
  const [v, setV] = useState(start)
  return <MoneyInput value={v} onValueChange={setV} onBlur={() => { if (v !== start) onSave(v === '' ? null : v) }} placeholder={placeholder} className={input} />
}

// Lançar os pagamentos no Financeiro: mostra as parcelas sugeridas pela condição de pagamento para conferir antes
function FinanceLaunch({ c, today, onUpdated }: { c: InfluencerRow; today: string; onUpdated: (row: InfluencerRow) => void }) {
  const [rows, setRows] = useState<{ label: string; amount: string; due: string }[] | null>(null)
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')

  if (c.finance_launched_at && !rows) {
    return (
      <p className="text-[10px] text-[#22c55e] flex items-center gap-1">
        <Check size={10} /> Pagamentos lançados no Financeiro em {brDate(new Date(c.finance_launched_at).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }))}
      </p>
    )
  }
  if (!rows) {
    return (
      <button onClick={() => setRows(suggestInstallments(c, today).map(p => ({ label: p.label, amount: String(p.amount), due: p.due })))} disabled={!dealValue(c)}
        title={dealValue(c) ? undefined : 'Preencha o valor fechado antes'}
        className="flex items-center gap-1.5 text-[11px] border border-[#2a2a2a] px-2.5 py-1.5 rounded-lg text-muted-foreground hover:text-foreground disabled:opacity-40">
        <Wallet size={11} /> Lançar pagamentos no Financeiro
      </button>
    )
  }

  const total = rows.reduce((s, r) => s + (Number(r.amount) || 0), 0)
  async function confirm() {
    setSaving(true); setErr('')
    const res = await fetch(`/api/influencers/${c.id}/finance`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ parcelas: rows!.map(r => ({ label: r.label, amount: Number(r.amount), due: r.due })) }) })
    const j = await res.json().catch(() => ({}))
    setSaving(false)
    if (!res.ok) { setErr(j.error ?? 'Não foi possível lançar.'); return }
    onUpdated(j.contact); setRows(null)
  }

  return (
    <div className="bg-[#111111] border border-[#2a2a2a] rounded-lg p-2.5 space-y-2">
      <p className="text-[11px] font-semibold">Confira antes de lançar (despesa da OWL, categoria Marketing)</p>
      {rows.map((r, i) => (
        <div key={i} className="grid grid-cols-[1fr_7rem_8.5rem] gap-1.5 items-center">
          <span className="text-[10px] text-muted-foreground truncate">{r.label}</span>
          <MoneyInput value={r.amount} onValueChange={v => setRows(rs => rs!.map((x, j) => j === i ? { ...x, amount: v } : x))} className={input} />
          <input type="date" value={r.due} onChange={e => setRows(rs => rs!.map((x, j) => j === i ? { ...x, due: e.target.value } : x))} className={input} />
        </div>
      ))}
      <p className={`text-[10px] ${Math.abs(total - dealValue(c)) > 0.01 ? 'text-[#f59e0b]' : 'text-muted-foreground'}`}>
        Total {formatBRL(total)}{Math.abs(total - dealValue(c)) > 0.01 ? ` (o valor fechado é ${formatBRL(dealValue(c))})` : ''}
      </p>
      {err && <p className="text-[10px] text-[#ef4444]">{err}</p>}
      <div className="flex gap-2">
        <button onClick={confirm} disabled={saving || rows.some(r => !(Number(r.amount) > 0) || !r.due)}
          className="text-[11px] bg-[#efefef] text-[#111111] px-3 py-1.5 rounded-lg disabled:opacity-40">{saving ? 'Lançando...' : `Lançar ${rows.length} pagamento${rows.length > 1 ? 's' : ''}`}</button>
        <button onClick={() => setRows(null)} className="text-[11px] text-muted-foreground hover:text-foreground px-2">Cancelar</button>
      </div>
    </div>
  )
}
