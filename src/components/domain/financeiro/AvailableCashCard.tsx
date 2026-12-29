'use client'

import { useCallback, useEffect, useState } from 'react'
import { Landmark, Pencil, Check, X, Loader2 } from 'lucide-react'
import { formatBRL } from '@/lib/utils/format'
import { MoneyInput } from '@/components/ui/MoneyInput'

interface Cash { amount: number; note: string | null; updated_at: string | null }

// Caixa disponível: o que está solto na conta corrente (sem aplicar e sem uso). Valor informado na mão.
export function AvailableCashCard({ workspace }: { workspace: 'owl' | 'fdmc' }) {
  const [cash, setCash] = useState<Cash | null>(null)
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState('')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    const res = await fetch(`/api/available-cash?workspace=${workspace}`)
    const d = await res.json().catch(() => ({}))
    if (res.ok) setCash({ amount: Number(d.amount ?? 0), note: d.note ?? null, updated_at: d.updated_at ?? null })
    else setError(d.error ?? 'Erro ao carregar')
  }, [workspace])

  useEffect(() => { load() }, [load])

  function startEdit() {
    setValue(cash ? String(cash.amount) : '')
    setNote(cash?.note ?? '')
    setError('')
    setEditing(true)
  }

  async function save() {
    const amount = parseFloat(value.replace(',', '.'))
    if (!Number.isFinite(amount)) { setError('Informe um valor'); return }
    setSaving(true)
    const res = await fetch('/api/available-cash', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ workspace, amount, note }),
    })
    const d = await res.json().catch(() => ({}))
    if (res.ok) { setCash({ amount: Number(d.amount), note: d.note ?? null, updated_at: d.updated_at ?? null }); setEditing(false) }
    else setError(d.error ?? 'Erro ao salvar')
    setSaving(false)
  }

  const updated = cash?.updated_at
    ? new Date(cash.updated_at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
    : null

  return (
    <div className="bg-surface border-ink/30 rounded-2xl p-4 sm:p-5 shadow-card">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Landmark size={13} className="text-ink" />
          <p className="text-caption sm:text-caption text-muted-foreground truncate font-medium">Caixa disponível</p>
        </div>
        {!editing && (
          <button onClick={startEdit} className="text-muted-foreground/60 hover:text-foreground p-1 rounded-md hover:bg-surface-3 transition-colors" aria-label="Atualizar caixa disponível" title="Atualizar valor">
            <Pencil size={12} />
          </button>
        )}
      </div>

      {editing ? (
        <div className="space-y-2">
          <MoneyInput autoFocus value={value} onValueChange={v => setValue(v)} placeholder="0,00"
            className="border border-line w-full bg-canvas rounded-lg px-3 py-2 text-body focus:outline-none focus:border-ink" />
          <input value={note} onChange={e => setNote(e.target.value)} placeholder="Nota (opcional): ex. Itaú conta corrente"
            className="w-full bg-canvas border border-line rounded-lg px-3 py-2 text-caption focus:outline-none focus:border-ink" />
          {error && <p className="text-caption text-danger">{error}</p>}
          <div className="flex gap-2">
            <button onClick={save} disabled={saving} className="flex-1 flex items-center justify-center gap-1 bg-ink text-on-ink text-caption font-medium py-2 rounded-lg disabled:opacity-60">
              {saving ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />} Salvar
            </button>
            <button onClick={() => setEditing(false)} className="px-3 border border-line rounded-lg text-caption text-muted-foreground hover:text-foreground"><X size={12} /></button>
          </div>
        </div>
      ) : (
        <>
          <p className="text-title sm:text-title font-semibold">{cash ? formatBRL(cash.amount) : '—'}</p>
          <p className="text-caption sm:text-caption text-muted-foreground mt-1 leading-snug leading-snug">
            solto na conta, sem aplicar{cash?.note ? ` · ${cash.note}` : ''}
          </p>
          <p className="text-caption text-muted-foreground/70 mt-1">{updated ? `atualizado ${updated}` : error || 'toque no lápis para informar o valor'}</p>
        </>
      )}
    </div>
  )
}
