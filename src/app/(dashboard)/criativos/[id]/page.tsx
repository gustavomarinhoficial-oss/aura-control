'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams, usePathname, useRouter } from 'next/navigation'
import { ArrowLeft, Loader2, Pencil, Plus, Trash2, Link2, Check, AlertTriangle, MessageSquare } from 'lucide-react'
import { AdPreview } from '@/components/domain/ads/AdPreview'
import { CampaignForm } from '@/components/domain/ads/CampaignForm'
import { CreativeForm } from '@/components/domain/ads/CreativeForm'
import {
  OBJECTIVES, CAMPAIGN_STATUS, APPROVAL_STATUS, BUDGET_TYPES, countCreatives, formatBudget, formatPeriod,
  type AdCampaign, type AdCreative, type CampaignStatus,
} from '@/lib/ads/constants'
import { alpha } from '@/lib/utils'
import { HubSelect } from '@/components/ui/HubSelect'

interface ClientInfo { id: string; name: string; logo_url?: string | null; share_slug: string | null; share_token: string | null; content_approval_enabled: boolean | null }

const fmtDateTime = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' })

export default function CampaignPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const back = usePathname().startsWith('/fdmc') ? '/fdmc/criativos' : '/criativos'
  const [campaign, setCampaign] = useState<AdCampaign | null>(null)
  const [creatives, setCreatives] = useState<AdCreative[]>([])
  const [client, setClient] = useState<ClientInfo | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [editingCampaign, setEditingCampaign] = useState(false)
  const [creativeModal, setCreativeModal] = useState<{ initial?: AdCreative } | null>(null)
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const res = await fetch(`/api/ads/campaigns/${id}`).catch(() => null)
    const data = res ? await res.json().catch(() => null) : null
    if (!res?.ok) { setError(data?.error ?? 'Erro ao carregar'); setLoading(false); return }
    setCampaign(data.campaign); setCreatives(data.creatives); setClient(data.client); setError(''); setLoading(false)
  }, [id])

  useEffect(() => { load() }, [load])

  if (loading) return <div className="flex justify-center py-20"><Loader2 size={20} className="animate-spin text-muted-foreground" /></div>
  if (error || !campaign) {
    return (
      <div className="space-y-4">
        <Link href={back} className="text-caption text-muted-foreground hover:text-foreground flex items-center gap-1"><ArrowLeft size={13} /> Criativos de Tráfego</Link>
        <p className="text-body text-danger">{error || 'Campanha não encontrada'}</p>
      </div>
    )
  }

  const st = CAMPAIGN_STATUS[campaign.status]
  const k = countCreatives(creatives)
  const publicUrl = client?.share_slug ? `${window.location.origin}/${client.share_slug}` : client?.share_token ? `${window.location.origin}/publico/${client.share_token}` : null

  async function changeStatus(status: CampaignStatus) {
    setBusy(true)
    const res = await fetch(`/api/ads/campaigns/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }) })
    if (res.ok) setCampaign(await res.json())
    setBusy(false)
  }

  async function removeCampaign() {
    if (!confirm(`Apagar a campanha "${campaign!.name}" e os ${creatives.length} criativo(s) dela? Não dá para desfazer.`)) return
    setBusy(true)
    const res = await fetch(`/api/ads/campaigns/${id}`, { method: 'DELETE' })
    if (res.ok) router.push(back)
    else setBusy(false)
  }

  async function removeCreative(c: AdCreative) {
    if (!confirm(`Apagar o criativo "${c.name}"?`)) return
    const res = await fetch(`/api/ads/creatives/${c.id}`, { method: 'DELETE' })
    if (res.ok) setCreatives(list => list.filter(x => x.id !== c.id))
  }

  function copyLink() {
    if (!publicUrl) return
    navigator.clipboard.writeText(publicUrl).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000) })
  }

  return (
    <div className="space-y-6">
      <Link href={back} className="text-caption text-muted-foreground hover:text-foreground flex items-center gap-1 w-fit"><ArrowLeft size={13} /> Criativos de Tráfego</Link>

      {/* cabeçalho da campanha */}
      <div className="bg-surface rounded-2xl p-5 space-y-4 shadow-card">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="min-w-0">
            <p className="text-caption text-muted-foreground">{client?.name}</p>
            <h1 className="text-title font-semibold tracking-tight">{campaign.name}</h1>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <HubSelect value={campaign.status} disabled={busy} onChange={e => changeStatus(e.target.value as CampaignStatus)}
              className="text-caption font-medium rounded-lg px-3 py-2 border focus:outline-none" style={{ background: alpha(st.color, '1a'), color: st.color, borderColor: alpha(st.color, '55') }}>
              {Object.entries(CAMPAIGN_STATUS).map(([key, v]) => <option key={key} value={key} style={{ background: 'var(--surface)', color: 'var(--ink)' }}>{v.label}</option>)}
            </HubSelect>
            <button onClick={() => setEditingCampaign(true)} className="text-caption px-3 py-2 rounded-lg border border-line hover:border-ink flex items-center gap-2"><Pencil size={12} /> Editar</button>
            <button onClick={removeCampaign} disabled={busy} className="text-caption px-3 py-2 rounded-lg border border-line text-muted-foreground hover:text-danger hover:border-danger/40"><Trash2 size={12} /></button>
          </div>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-body">
          <Info label="Objetivo" value={OBJECTIVES[campaign.objective]} />
          <Info label={BUDGET_TYPES[campaign.budget_type]} value={formatBudget(campaign.budget_type, campaign.budget_amount)} />
          <Info label="Período" value={formatPeriod(campaign.start_date, campaign.end_date)} />
          <Info label="Criativos" value={k.total === 0 ? 'nenhum' : `${k.aprovado}/${k.total} aprovados${k.aguardando ? ` · ${k.aguardando} pendente(s)` : ''}${k.ajuste ? ` · ${k.ajuste} ajuste(s)` : ''}`} />
          {campaign.schedule && <Info label="Dias e horários" value={campaign.schedule} wide />}
          {campaign.audience && <Info label="Público" value={campaign.audience} wide />}
          {campaign.notes && <Info label="Observação interna" value={campaign.notes} wide />}
        </div>

        {/* onde o cliente vê */}
        <div className="flex items-center gap-2 flex-wrap text-caption">
          {campaign.status === 'rascunho' ? (
            <span className="flex items-center gap-2 text-warning"><AlertTriangle size={12} /> Em rascunho: o cliente ainda não vê esta campanha.</span>
          ) : !publicUrl ? (
            <span className="flex items-center gap-2 text-warning"><AlertTriangle size={12} /> O cliente ainda não tem link público (gere na página do cliente).</span>
          ) : (
            <>
              <span className="text-muted-foreground">O cliente vê na aba <span className="text-foreground">Anúncios</span> do link dele.</span>
              <button onClick={copyLink} className="flex items-center gap-2 px-3 py-1 rounded-lg border border-line hover:border-ink">
                {copied ? <Check size={12} className="text-success" /> : <Link2 size={12} />}{copied ? 'Link copiado' : 'Copiar link do cliente'}
              </button>
            </>
          )}
          {client && !client.content_approval_enabled && campaign.status !== 'rascunho' && (
            <span className="flex items-center gap-2 text-warning"><AlertTriangle size={12} /> A aprovação pelo link está desligada para este cliente: ele vê, mas não aprova.</span>
          )}
        </div>
      </div>

      {/* criativos */}
      <div className="flex items-center justify-between">
        <h2 className="text-body font-semibold">Criativos</h2>
        <button onClick={() => setCreativeModal({})} className="flex items-center gap-2 text-body font-medium px-4 py-2 rounded-lg bg-ink text-on-ink"><Plus size={14} /> Novo criativo</button>
      </div>

      {creatives.length === 0 ? (
        <div className="bg-surface rounded-2xl h-40 flex items-center justify-center text-body text-muted-foreground shadow-card">Nenhum criativo nesta campanha ainda.</div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {creatives.map(c => {
            const a = APPROVAL_STATUS[c.approval_status]
            return (
              <div key={c.id} className="bg-surface rounded-2xl p-3 space-y-3 shadow-card">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-body font-medium truncate">{c.name}</p>
                  <div className="flex items-center gap-1 shrink-0">
                    <span className="text-caption font-medium px-2 py-1 rounded-full" style={{ background: alpha(a.color, '22'), color: a.color }}>{a.label}</span>
                    <button onClick={() => setCreativeModal({ initial: c })} className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-surface-3" title="Editar"><Pencil size={12} /></button>
                    <button onClick={() => removeCreative(c)} className="p-2 rounded-lg text-muted-foreground hover:text-danger hover:bg-danger/5" title="Apagar"><Trash2 size={12} /></button>
                  </div>
                </div>
                <AdPreview creative={c} clientName={client?.name ?? ''} logoUrl={client?.logo_url} />
                {c.client_comment && (
                  <div className="text-caption bg-[#fb923c]/10 border border-[#fb923c]/25 text-[#fdba74] rounded-lg px-3 py-2 whitespace-pre-wrap flex gap-2">
                    <MessageSquare size={12} className="shrink-0 mt-1" />
                    <span><span className="font-semibold">Cliente{c.reviewed_at ? ` (${fmtDateTime(c.reviewed_at)})` : ''}:</span> {c.client_comment}</span>
                  </div>
                )}
                {c.approved_at && c.approval_status === 'aprovado' && (
                  <p className="text-caption text-success">Aprovado em {fmtDateTime(c.approved_at)}</p>
                )}
              </div>
            )
          })}
        </div>
      )}

      {editingCampaign && (
        <CampaignForm clients={client ? [client] : []} initial={campaign} onClose={() => setEditingCampaign(false)} onSaved={c => { setCampaign(c); setEditingCampaign(false) }} />
      )}
      {creativeModal && (
        <CreativeForm
          campaignId={campaign.id}
          clientName={client?.name ?? ''}
          logoUrl={client?.logo_url}
          initial={creativeModal.initial}
          onClose={() => setCreativeModal(null)}
          onSaved={() => { setCreativeModal(null); load() }}
        />
      )}
    </div>
  )
}

function Info({ label, value, wide }: { label: string; value: string; wide?: boolean }) {
  return (
    <div className={wide ? 'col-span-2' : ''}>
      <p className="text-caption text-muted-foreground">{label}</p>
      <p className="text-body whitespace-pre-wrap">{value}</p>
    </div>
  )
}
