'use client'

import { useState } from 'react'
import { Check, X, Loader2, Star, ExternalLink } from 'lucide-react'

export interface PublicFinalist {
  id: string
  name: string
  instagram: string | null
  followers: number | null
  engagement: number | null
  value: number | null
  recommendation: string | null
  client_decision: 'aprovado' | 'recusado' | null
  client_comment: string | null
  media_kit_url: string | null
}
export interface PublicActivation {
  id: string
  objective: string | null
  package: string | null
  budget: number | null
  period_start: string | null
  period_end: string | null
  finalists: PublicFinalist[]
}

const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const ddmm = (d: string | null) => d ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : ''
const ig = (s: string | null) => {
  const k = (s ?? '').trim().replace(/^https?:\/\/(www\.)?instagram\.com\//, '').replace(/^@/, '').replace(/\/.*$/, '')
  return k || null
}
const followers = (n: number | null) => !n ? null : n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1).replace('.0', '').replace('.', ',')} mi` : n >= 1000 ? `${(n / 1000).toFixed(1).replace('.0', '').replace('.', ',')} mil` : String(n)

// Aba "Influenciadores" do link do cliente: aprovar ou recusar cada finalista, com comentário
export function PublicInfluencers({ token, activations, onUpdated }: { token: string; activations: PublicActivation[]; onUpdated: (f: PublicFinalist) => void }) {
  return (
    <div className="space-y-6">
      {activations.map(a => <ActivationBlock key={a.id} token={token} a={a} onUpdated={onUpdated} />)}
    </div>
  )
}

function ActivationBlock({ token, a, onUpdated }: { token: string; a: PublicActivation; onUpdated: (f: PublicFinalist) => void }) {
  const approved = a.finalists.filter(f => f.client_decision === 'aprovado')
  const total = approved.reduce((s, f) => s + (f.value ?? 0), 0)
  const pending = a.finalists.filter(f => !f.client_decision).length
  const over = a.budget != null && total > a.budget
  return (
    <div className="space-y-3">
      <div className="bg-[#161616] border border-[#262626] rounded-xl p-4">
        <p className="text-[10px] tracking-[0.2em] uppercase text-[#8a8a8a] font-semibold">Ação com influenciadores</p>
        {a.objective && <p className="text-sm font-semibold mt-1">{a.objective}</p>}
        <p className="text-xs text-[#9ca3af] mt-1">
          {[a.package && `Pacote: ${a.package}`, a.period_start && `${ddmm(a.period_start)}${a.period_end ? ` a ${ddmm(a.period_end)}` : ''}`].filter(Boolean).join(' · ')}
        </p>
        <div className="flex items-end justify-between gap-3 mt-3 pt-3 border-t border-[#262626]">
          <div>
            <p className="text-[11px] text-[#8a8a8a]">Aprovados</p>
            <p className={`text-lg font-bold ${over ? 'text-[#f87171]' : 'text-white'}`}>{brl(total)}</p>
          </div>
          {a.budget != null && (
            <div className="text-right">
              <p className="text-[11px] text-[#8a8a8a]">Verba</p>
              <p className="text-sm font-semibold">{brl(a.budget)}</p>
            </div>
          )}
        </div>
        {over && <p className="text-[11px] text-[#f87171] mt-1.5">Os aprovados passam da verba. A gente fala com você antes de fechar.</p>}
        <p className="text-[11px] text-[#8a8a8a] mt-2">
          {pending ? `Aprove ou recuse cada perfil (faltam ${pending}). Os valores são de tabela e ainda dá para negociar.` : 'Obrigado! Recebemos sua resposta e seguimos com a negociação.'}
        </p>
      </div>
      {a.finalists.map(f => <FinalistCard key={f.id} token={token} f={f} onUpdated={onUpdated} />)}
    </div>
  )
}

function FinalistCard({ token, f, onUpdated }: { token: string; f: PublicFinalist; onUpdated: (f: PublicFinalist) => void }) {
  const [comment, setComment] = useState(f.client_comment ?? '')
  const [busy, setBusy] = useState<'aprovado' | 'recusado' | null>(null)
  const [err, setErr] = useState('')
  const handle = ig(f.instagram)

  async function decide(decision: 'aprovado' | 'recusado') {
    setBusy(decision); setErr('')
    const res = await fetch(`/api/public/influencers/${f.id}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, decision, comment }) })
    const j = await res.json().catch(() => ({}))
    setBusy(null)
    if (!res.ok) { setErr(j.error ?? 'Não foi possível salvar.'); return }
    onUpdated(j)
  }

  const decided = f.client_decision
  return (
    <div className={`bg-[#161616] border rounded-xl p-4 ${decided === 'aprovado' ? 'border-[#22c55e]/40' : decided === 'recusado' ? 'border-[#ef4444]/30' : 'border-[#262626]'}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold truncate">{f.name}</p>
          {handle && (
            <a href={`https://instagram.com/${handle}`} target="_blank" rel="noreferrer" className="text-xs text-[#9ca3af] hover:text-white inline-flex items-center gap-1">
              @{handle} <ExternalLink size={10} />
            </a>
          )}
          <p className="text-[11px] text-[#8a8a8a] mt-0.5">{[followers(f.followers) && `${followers(f.followers)} seguidores`, f.engagement && `${String(f.engagement).replace('.', ',')}% de engajamento`].filter(Boolean).join(' · ')}</p>
        </div>
        <div className="text-right shrink-0">
          <p className="text-base font-bold">{f.value ? brl(f.value) : 'a combinar'}</p>
          {decided && <p className={`text-[11px] font-medium ${decided === 'aprovado' ? 'text-[#22c55e]' : 'text-[#f87171]'}`}>{decided === 'aprovado' ? 'Aprovado' : 'Recusado'}</p>}
        </div>
      </div>
      {f.recommendation && (
        <p className="text-xs mt-3 bg-[#0d0d0d] border border-[#262626] rounded-lg px-3 py-2 flex gap-2">
          <Star size={12} className="text-[#f59e0b] shrink-0 mt-0.5" fill="#f59e0b" /><span><span className="text-[#f59e0b] font-medium">Recomendação da OWL: </span>{f.recommendation}</span>
        </p>
      )}
      {f.media_kit_url && <a href={f.media_kit_url} target="_blank" rel="noreferrer" className="text-[11px] text-[#60a5fa] hover:underline mt-2 inline-block">Ver mídia kit</a>}
      <textarea value={comment} onChange={e => setComment(e.target.value)} rows={2} placeholder="Comentário (opcional)"
        className="w-full mt-3 bg-[#0d0d0d] border border-[#262626] rounded-lg px-3 py-2 text-xs focus:outline-none focus:border-[#efefef] placeholder:text-[#5a5a5a] resize-none" />
      <div className="flex gap-2 mt-2">
        <button onClick={() => decide('recusado')} disabled={!!busy}
          className={`flex-1 flex items-center justify-center gap-1.5 text-xs py-2.5 rounded-lg border transition-colors disabled:opacity-50 ${decided === 'recusado' ? 'bg-[#ef4444]/15 border-[#ef4444]/50 text-[#f87171]' : 'border-[#262626] text-[#9ca3af] hover:text-white'}`}>
          {busy === 'recusado' ? <Loader2 size={13} className="animate-spin" /> : <X size={13} />} Recusar
        </button>
        <button onClick={() => decide('aprovado')} disabled={!!busy}
          className={`flex-1 flex items-center justify-center gap-1.5 text-xs py-2.5 rounded-lg transition-colors disabled:opacity-50 ${decided === 'aprovado' ? 'bg-[#22c55e] text-[#0d0d0d] font-semibold' : 'bg-[#efefef] text-[#111111] hover:bg-white'}`}>
          {busy === 'aprovado' ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />} Aprovar
        </button>
      </div>
      {err && <p className="text-[11px] text-[#f87171] mt-1.5">{err}</p>}
    </div>
  )
}
