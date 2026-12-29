'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  Plus, Loader2, Megaphone, Clapperboard, Clock, CheckCircle2, SlidersHorizontal, Search,
  Pencil, Trash2, ExternalLink, MessageSquare, Layers,
} from 'lucide-react'
import { CampaignForm } from '@/components/domain/ads/CampaignForm'
import { CreativeForm } from '@/components/domain/ads/CreativeForm'
import { AdPreview } from '@/components/domain/ads/AdPreview'
import { PillSelect } from '@/components/ui/PillSelect'
import { btnPrimary, btnSecondary } from '@/components/ui/kit'
import {
  OBJECTIVES, CAMPAIGN_STATUS, APPROVAL_STATUS, PLACEMENTS, formatBudget, formatPeriod,
  type AdCampaign, type AdCreative, type CreativeCounts, type ApprovalStatus,
} from '@/lib/ads/constants'
import { alpha } from '@/lib/utils'

type Row = AdCampaign & { counts: CreativeCounts; clients: { id: string; name: string } | null }
interface ClientOpt { id: string; name: string; status: string }
interface ClientInfo { id: string; name: string; logo_url?: string | null }
interface Detail { creatives: AdCreative[]; client: ClientInfo | null }

type Tab = 'todos' | ApprovalStatus
const TABS: { key: Tab; label: string }[] = [
  { key: 'todos', label: 'Todos' },
  { key: 'aguardando', label: 'Aguardando' },
  { key: 'aprovado', label: 'Aprovados' },
  { key: 'ajuste', label: 'Em ajustes' },
  { key: 'reprovado', label: 'Reprovados' },
]

const fmtDateTime = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' })

// Criativos de Tráfego: painel com os criativos de cada campanha, no visual do anúncio do Meta
export default function CriativosPage() {
  return <CriativosView />
}

// Também usada no perfil FDMC (/fdmc/criativos)
export function CriativosView({ workspace = 'owl' }: { workspace?: 'owl' | 'fdmc' }) {
  const base = workspace === 'fdmc' ? '/fdmc/criativos' : '/criativos'
  const router = useRouter()
  const [rows, setRows] = useState<Row[]>([])
  const [details, setDetails] = useState<Record<string, Detail>>({})
  const [clients, setClients] = useState<ClientOpt[]>([])
  const [clientFilter, setClientFilter] = useState('')
  const [campaignFilter, setCampaignFilter] = useState('')
  const [showEnded, setShowEnded] = useState(false)
  const [tab, setTab] = useState<Tab>('todos')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [creating, setCreating] = useState(false)
  const [creativeModal, setCreativeModal] = useState<{ campaignId: string; initial?: AdCreative } | null>(null)

  const loadDetail = useCallback(async (id: string) => {
    const res = await fetch(`/api/ads/campaigns/${id}`).catch(() => null)
    const data = res?.ok ? await res.json().catch(() => null) : null
    if (data) setDetails(d => ({ ...d, [id]: { creatives: data.creatives ?? [], client: data.client ?? null } }))
  }, [])

  const load = useCallback(async () => {
    const res = await fetch(workspace === 'fdmc' ? '/api/ads/campaigns?workspace=fdmc' : '/api/ads/campaigns').catch(() => null)
    const data = res ? await res.json().catch(() => null) : null
    if (!res?.ok) { setError(data?.error ?? 'Erro ao carregar'); setLoading(false); return }
    const list: Row[] = Array.isArray(data) ? data : []
    setRows(list); setError('')
    await Promise.all(list.filter(r => r.counts.total > 0).map(r => loadDetail(r.id)))
    setLoading(false)
  }, [loadDetail, workspace])

  useEffect(() => {
    load()
    fetch(workspace === 'fdmc' ? '/api/clients?workspace=fdmc' : '/api/clients').then(r => r.json()).then(d => {
      if (Array.isArray(d)) setClients(d.map((c: ClientOpt) => ({ id: c.id, name: c.name, status: c.status })).sort((a: ClientOpt, b: ClientOpt) => a.name.localeCompare(b.name)))
    }).catch(() => {})
  }, [load, workspace])

  const activeClients = clients.filter(c => c.status !== 'encerrado')
  const clientsWithCampaigns = clients.filter(c => rows.some(r => r.client_id === c.id))
  const campaignOpts = rows.filter(r => (!clientFilter || r.client_id === clientFilter) && (showEnded || r.status !== 'encerrada' || r.id === campaignFilter))
  const endedCount = rows.filter(r => (!clientFilter || r.client_id === clientFilter) && r.status === 'encerrada').length
  const selectedCampaign = rows.find(r => r.id === campaignFilter) ?? null

  const scope = useMemo(() => {
    const ids = campaignFilter ? [campaignFilter] : campaignOpts.map(r => r.id)
    return ids.flatMap(id => (details[id]?.creatives ?? []).map(c => ({ c, campaign: rows.find(r => r.id === id)!, client: details[id]?.client ?? null })))
  }, [campaignFilter, campaignOpts, details, rows])

  const count = (k: Tab) => k === 'todos' ? scope.length : scope.filter(x => x.c.approval_status === k).length
  const q = search.trim().toLowerCase()
  const visible = scope.filter(x => (tab === 'todos' || x.c.approval_status === tab)
    && (!q || `${x.c.name} ${x.c.headline ?? ''} ${x.c.primary_text ?? ''} ${x.campaign.name}`.toLowerCase().includes(q)))

  async function removeCreative(c: AdCreative) {
    if (!confirm(`Apagar o criativo "${c.name}"?`)) return
    const res = await fetch(`/api/ads/creatives/${c.id}`, { method: 'DELETE' })
    if (res.ok) setDetails(d => ({ ...d, [c.campaign_id]: { ...d[c.campaign_id], creatives: d[c.campaign_id].creatives.filter(x => x.id !== c.id) } }))
  }

  const kpis = [
    { label: 'Criativos no total', value: count('todos'), icon: Clapperboard },
    { label: 'Aguardando aprovação', value: count('aguardando'), icon: Clock },
    { label: 'Aprovados', value: count('aprovado'), icon: CheckCircle2 },
    { label: 'Em ajustes', value: count('ajuste'), icon: SlidersHorizontal },
  ]

  return (
    <div className="space-y-4 md:space-y-5">
      {/* cabeçalho */}
      <div className="flex flex-col xl:flex-row xl:items-center gap-4">
        <div className="flex items-center gap-3.5 flex-1 min-w-0">
          <span className="w-12 h-12 md:w-14 md:h-14 rounded-[16px] bg-surface shadow-card flex items-center justify-center shrink-0"><Clapperboard size={22} strokeWidth={1.7} /></span>
          <div className="min-w-0">
            <h1 className="text-[23px] md:text-[32px] leading-tight font-extrabold tracking-tight">Criativos{workspace === 'fdmc' ? ' · FDMC' : ''}</h1>
            <p className="text-[12px] md:text-[13px] text-muted-foreground">Anúncios de tráfego pago e a aprovação do cliente pelo link.</p>
          </div>
        </div>
        <div className={`grid gap-2 ${workspace === 'fdmc' ? 'grid-cols-1 xl:w-[260px]' : 'grid-cols-2 xl:w-[520px]'}`}>
          {workspace !== 'fdmc' && <PillSelect label="Cliente" value={clientFilter} onChange={v => { setClientFilter(v); setCampaignFilter('') }}
            options={[{ value: '', label: 'Todos os clientes' }, ...clientsWithCampaigns.map(c => ({ value: c.id, label: c.name }))]} />}
          <PillSelect label="Campanha" value={campaignFilter} onChange={setCampaignFilter}
            options={[{ value: '', label: 'Todas as campanhas' }, ...campaignOpts.map(r => ({ value: r.id, label: `${clientFilter ? '' : `${r.clients?.name ?? ''} · `}${r.name}` }))]} />
        </div>
      </div>

      {/* números */}
      <div className="grid grid-cols-4 gap-2 md:gap-4">
        {kpis.map(k => (
          <div key={k.label} className="bg-surface rounded-[18px] md:rounded-[20px] shadow-card p-3 md:p-4 xl:p-5 flex flex-col xl:flex-row xl:items-center gap-2 xl:gap-4 min-w-0">
            <span className="w-8 h-8 xl:w-11 xl:h-11 rounded-full bg-surface-2 flex items-center justify-center shrink-0"><k.icon size={16} strokeWidth={1.8} /></span>
            <div className="min-w-0">
              <p className="text-[20px] md:text-[24px] xl:text-[26px] font-extrabold tabular-nums leading-none">{loading ? '–' : k.value}</p>
              <p className="text-[10.5px] md:text-[12px] xl:text-[13px] text-fg-2 mt-1 leading-tight">{k.label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* campanha escolhida */}
      {selectedCampaign && (() => {
        const st = CAMPAIGN_STATUS[selectedCampaign.status]
        return (
          <div className="bg-surface rounded-[18px] shadow-card px-4 py-3 flex items-center gap-3 flex-wrap text-[12.5px]">
            <Megaphone size={15} className="text-fg-2" />
            <span className="font-semibold">{selectedCampaign.name}</span>
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full" style={{ background: alpha(st.color, '22'), color: st.color }}>{st.label}</span>
            <span className="text-muted-foreground">{OBJECTIVES[selectedCampaign.objective]} · {formatBudget(selectedCampaign.budget_type, selectedCampaign.budget_amount)} · {formatPeriod(selectedCampaign.start_date, selectedCampaign.end_date)}</span>
            <Link href={`${base}/${selectedCampaign.id}`} className="ml-auto inline-flex items-center gap-1.5 font-semibold hover:underline">Abrir campanha <ExternalLink size={13} /></Link>
          </div>
        )
      })()}

      {/* abas, busca e ações */}
      <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
        <div className="flex items-center gap-1 p-1 rounded-full bg-surface shadow-card overflow-x-auto no-scrollbar">
          {TABS.filter(t => t.key !== 'reprovado' || count(t.key) > 0).map(t => (
            <button key={t.key} type="button" onClick={() => setTab(t.key)}
              className={`h-8 md:h-9 px-3 md:px-4 rounded-full text-[12px] md:text-[13px] whitespace-nowrap ${tab === t.key ? 'bg-ink text-on-ink font-semibold' : 'text-fg-2 hover:text-ink'}`}>
              {t.label} ({count(t.key)})
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 lg:ml-auto">
          <label className="relative flex-1 lg:w-[260px]">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-fg-3" />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar criativo…"
              className="w-full h-9 md:h-10 rounded-full bg-surface shadow-card pl-10 pr-4 text-[13px] focus:outline-none" />
          </label>
          {selectedCampaign ? (
            <button onClick={() => setCreativeModal({ campaignId: selectedCampaign.id })} className={`${btnPrimary} md:h-10 whitespace-nowrap`}><Plus size={15} /> Novo criativo</button>
          ) : (
            <button onClick={() => setCreating(true)} className={`${btnPrimary} md:h-10 whitespace-nowrap`}><Plus size={15} /> Nova campanha</button>
          )}
        </div>
      </div>
      {endedCount > 0 && (
        <label className="flex items-center gap-2 text-[12px] text-muted-foreground cursor-pointer w-fit -mt-1">
          <input type="checkbox" checked={showEnded} onChange={e => setShowEnded(e.target.checked)} className="accent-ink" />
          Mostrar campanhas encerradas ({endedCount})
        </label>
      )}

      {/* criativos */}
      {loading ? (
        <div className="flex justify-center py-20"><Loader2 size={20} className="animate-spin text-muted-foreground" /></div>
      ) : error ? (
        <div className="bg-danger/10 text-danger text-sm rounded-[18px] px-4 py-3">{error}</div>
      ) : visible.length === 0 ? (
        <div className="bg-surface rounded-[20px] flex flex-col items-center justify-center gap-3 h-52 text-[13px] text-muted-foreground shadow-card">
          <Megaphone size={24} className="opacity-30" />
          {scope.length === 0 ? (selectedCampaign ? 'Nenhum criativo nesta campanha ainda.' : rows.length ? 'Nenhum criativo nas campanhas escolhidas.' : 'Nenhuma campanha ainda.') : 'Nenhum criativo com esse filtro.'}
          {selectedCampaign && scope.length === 0 && (
            <button onClick={() => setCreativeModal({ campaignId: selectedCampaign.id })} className={btnSecondary}><Plus size={14} /> Novo criativo</button>
          )}
        </div>
      ) : (
        <div className="grid gap-3 md:gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 items-start">
          {visible.map(({ c, campaign, client }) => {
            const a = APPROVAL_STATUS[c.approval_status]
            return (
              <div key={c.id} className="bg-surface rounded-[20px] shadow-card p-3 space-y-3 min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full shrink-0" style={{ background: alpha(a.color, '22'), color: a.color }}>{a.label}</span>
                  <span className="text-[11.5px] text-muted-foreground truncate">{PLACEMENTS[c.placement]}</span>
                </div>
                <AdPreview creative={c} clientName={client?.name ?? campaign.clients?.name ?? ''} logoUrl={client?.logo_url} />
                <div className="px-0.5">
                  <p className="text-[14px] font-bold tracking-tight truncate">{c.name}</p>
                  <p className="text-[12px] text-muted-foreground truncate flex items-center gap-1.5"><Layers size={12} />{!clientFilter && campaign.clients?.name ? `${campaign.clients.name} · ` : ''}{campaign.name}</p>
                </div>
                {c.client_comment && (
                  <div className="text-[12px] bg-[#fb923c]/10 text-[#fdba74] rounded-[12px] px-3 py-2 whitespace-pre-wrap flex gap-2">
                    <MessageSquare size={12} className="shrink-0 mt-0.5" />
                    <span><span className="font-semibold">Cliente{c.reviewed_at ? ` (${fmtDateTime(c.reviewed_at)})` : ''}:</span> {c.client_comment}</span>
                  </div>
                )}
                {c.approved_at && c.approval_status === 'aprovado' && <p className="text-[11.5px] text-success px-0.5">Aprovado em {fmtDateTime(c.approved_at)}</p>}
                <div className="flex items-center gap-2 pt-1 border-t border-line">
                  <button onClick={() => setCreativeModal({ campaignId: campaign.id, initial: c })} className={`${btnPrimary} flex-1 mt-2`}><Pencil size={14} /> Editar criativo</button>
                  <Link href={`${base}/${campaign.id}`} title="Abrir campanha" aria-label="Abrir campanha" className="mt-2 w-9 h-9 rounded-full bg-surface-3/60 hover:bg-surface-3 flex items-center justify-center"><ExternalLink size={15} /></Link>
                  <button onClick={() => removeCreative(c)} title="Apagar" aria-label="Apagar criativo" className="mt-2 w-9 h-9 rounded-full bg-surface-3/60 hover:bg-danger/15 hover:text-danger flex items-center justify-center"><Trash2 size={15} /></button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {creating && (
        <CampaignForm
          clients={activeClients}
          defaultClientId={clientFilter || undefined}
          onClose={() => setCreating(false)}
          onSaved={c => { setCreating(false); router.push(`${base}/${c.id}`) }}
        />
      )}
      {creativeModal && (() => {
        const d = details[creativeModal.campaignId]
        const camp = rows.find(r => r.id === creativeModal.campaignId)
        return (
          <CreativeForm
            campaignId={creativeModal.campaignId}
            clientName={d?.client?.name ?? camp?.clients?.name ?? ''}
            logoUrl={d?.client?.logo_url}
            initial={creativeModal.initial}
            onClose={() => setCreativeModal(null)}
            onSaved={() => { const id = creativeModal.campaignId; setCreativeModal(null); loadDetail(id) }}
          />
        )
      })()}
    </div>
  )
}
