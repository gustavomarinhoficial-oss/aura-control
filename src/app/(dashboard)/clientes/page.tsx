'use client'

import { isInternalClient } from '@/lib/internalClient'
import { useEffect, useState, useCallback } from 'react'
import { ClientAvatar } from '@/components/domain/ClientAvatar'
import { useRouter } from 'next/navigation'
import { formatBRL, formatDate } from '@/lib/utils/format'
import { Plus, Search, ChevronRight, Users, CheckCircle2, PauseCircle, Archive, Clock, Wallet, CalendarDays, Mail, Phone } from 'lucide-react'
import { PageHeader, IconBox, btnPrimary } from '@/components/ui/kit'
import { NewClientModal } from '@/components/domain/NewClientModal'
import Link from 'next/link'
import { useRole } from '@/lib/hooks/useRole'
import { isFinanceRestricted } from '@/lib/roles'
import type { Client, Service } from '@/lib/supabase/types'
import { ContractBadge } from '@/components/domain/ContractBadge'
import { contractInfo, contractLabel, CONTRACT_COLOR, effectiveContractEnd, needsAttention } from '@/lib/contracts'

type ClientWithServices = Client & { services: Service[] }

const statusLabel: Record<string, string> = { ativo: 'Ativo', pausado: 'Pausado', encerrado: 'Antigo' }
const statusColor: Record<string, string> = {
  ativo: 'text-success bg-success/12',
  pausado: 'text-warning bg-warning/12',
  encerrado: 'text-muted-foreground bg-surface-3',
}

export default function ClientesPage() {
  const router = useRouter()
  const hideFinance = isFinanceRestricted(useRole())
  const [clients, setClients] = useState<ClientWithServices[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [filterStatus, setFilterStatus] = useState('atuais')
  const [showNew, setShowNew] = useState(false)

  const load = useCallback(() => {
    fetch('/api/clients')
      .then(r => r.json())
      .then(d => { setClients(d); setLoading(false) })
  }, [])

  useEffect(() => { load() }, [load])

  const filtered = clients.filter(c => {
    const matchSearch = c.name.toLowerCase().includes(search.toLowerCase())
    // encerrado = cliente antigo: some da lista do dia a dia e fica só em "Antigos"
    const matchStatus = filterStatus === 'atuais' ? c.status !== 'encerrado' : c.status === filterStatus
    return matchSearch && matchStatus
  })
  // quem paga mais primeiro (quem não vê valores continua em ordem alfabética)
  // OWL (interna) sempre no fim
  filtered.sort((a, b) => Number(isInternalClient(a)) - Number(isInternalClient(b)) || (hideFinance ? 0 : clientMRR(b) - clientMRR(a)) || a.name.localeCompare(b.name))

  // Contratos acabando (ou vencidos) dos clientes ativos, o que vence primeiro no topo
  const contractsToRenew = clients
    .filter(c => c.status === 'ativo')
    .map(c => ({ c, info: contractInfo(effectiveContractEnd(c, c.services)) }))
    .filter(x => needsAttention(x.info))
    .sort((a, b) => (a.info.daysLeft ?? 0) - (b.info.daysLeft ?? 0))

  function clientMRR(c: ClientWithServices) {
    return (c.services ?? [])
      .filter(s => s.type === 'recorrente' && s.active)
      .reduce((sum, s) => sum + Number(s.amount), 0)
  }

  function activeServices(c: ClientWithServices) {
    return (c.services ?? []).filter(s => s.active).length
  }

  // a própria OWL (cliente interno) não entra nos números
  const real = clients.filter(c => !isInternalClient(c))
  const counts = {
    total: real.filter(c => c.status !== 'encerrado').length,
    ativo: real.filter(c => c.status === 'ativo').length,
    pausado: real.filter(c => c.status === 'pausado').length,
    encerrado: real.filter(c => c.status === 'encerrado').length,
  }
  const filters = [
    ['atuais', 'Todos', counts.total], ['ativo', 'Ativos', counts.ativo],
    ['pausado', 'Pausados', counts.pausado], ['encerrado', 'Antigos', counts.encerrado],
  ] as const
  const subtitle = (c: ClientWithServices) => {
    const names = (c.services ?? []).filter(s => s.active).map(s => s.name)
    return names.length ? names.slice(0, 2).join(' · ') + (names.length > 2 ? ` +${names.length - 2}` : '') : `Cliente desde ${formatDate(c.started_at)}`
  }
  const InternalPill = () => <span className="text-[11.5px] font-semibold px-2.5 py-0.5 rounded-full bg-surface-3 text-fg-2 whitespace-nowrap">Interno</span>
  const StatusPill = ({ status }: { status: string }) => (
    <span className={`inline-flex items-center gap-1.5 text-[12px] font-medium px-2.5 py-1 rounded-full whitespace-nowrap ${statusColor[status]}`}>
      <span className="w-1.5 h-1.5 rounded-full bg-current" />{statusLabel[status]}
    </span>
  )

  return (
    <div className="space-y-6">
      <PageHeader title="Clientes" subtitle="Sua carteira de clientes, contratos e serviços." />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
        {([
          [Users, counts.total, 'Clientes atuais'],
          [CheckCircle2, counts.ativo, 'Ativos'],
          [PauseCircle, counts.pausado, 'Pausados'],
          [Archive, counts.encerrado, 'Antigos'],
        ] as const).map(([Icon, n, label]) => (
          <div key={label} className="bg-surface rounded-[20px] shadow-card p-4 md:p-5 flex items-center gap-3.5 min-w-0">
            <IconBox className="rounded-full"><Icon size={18} strokeWidth={1.7} /></IconBox>
            <div className="min-w-0">
              <p className="text-[24px] md:text-[28px] leading-none font-bold tabular-nums">{loading ? '–' : n}</p>
              <p className="text-[12.5px] text-muted-foreground mt-1 truncate">{label}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-col md:flex-row md:items-center gap-3">
        <div className="relative flex-1 md:max-w-sm">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Buscar cliente..."
            className="w-full bg-surface shadow-card rounded-full pl-10 pr-4 h-10 text-[14px] text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
        </div>
        <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-1 px-1">
          {filters.map(([s, label, n]) => (
            <button
              key={s}
              onClick={() => setFilterStatus(s)}
              className={`h-9 px-4 text-[13px] font-medium rounded-full whitespace-nowrap shrink-0 ${
                filterStatus === s ? 'bg-ink text-on-ink font-semibold' : 'bg-surface shadow-card text-fg-2 hover:text-ink'
              }`}
            >
              {label} ({n})
            </button>
          ))}
        </div>
        {!hideFinance && (
          <button onClick={() => setShowNew(true)} className={`${btnPrimary} md:ml-auto h-10 px-5 justify-center`}>
            <Plus size={16} strokeWidth={2.2} /> Adicionar cliente
          </button>
        )}
      </div>

      {contractsToRenew.length > 0 && (
        <div className="bg-surface rounded-[20px] p-4 md:p-5 shadow-card">
          <p className="text-[13px] font-semibold text-danger mb-2 flex items-center gap-2">
            <Clock size={15} /> {contractsToRenew.length} contrato{contractsToRenew.length !== 1 ? 's' : ''} para renovar
          </p>
          <div className="divide-y divide-line">
            {contractsToRenew.map(({ c, info }) => (
              <Link key={c.id} href={`/clientes/${c.id}`} className="flex items-center gap-3 py-2.5 hover:opacity-80">
                <ClientAvatar name={c.name} logoUrl={c.logo_url} size={28} square />
                <span className="text-[13.5px] font-medium truncate flex-1">{c.name}</span>
                <span style={{ color: CONTRACT_COLOR[info.level] }} className="text-[12px] font-medium text-right">{contractLabel(info)}</span>
                <ChevronRight size={15} className="text-muted-foreground" />
              </Link>
            ))}
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center h-40">
          <div className="w-5 h-5 border-2 border-ink border-t-transparent rounded-full animate-spin" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex items-center justify-center h-40 text-sm text-muted-foreground bg-surface rounded-[20px] shadow-card">
          {search || filterStatus !== 'atuais' ? 'Nenhum cliente encontrado' : 'Nenhum cliente cadastrado ainda'}
        </div>
      ) : (
        <>
          {/* ── Celular: cartões ── */}
          <div className="md:hidden space-y-3">
            {filtered.map(c => {
              const end = effectiveContractEnd(c, c.services)
              const info = contractInfo(end)
              return (
                <Link key={c.id} href={`/clientes/${c.id}`} className="block bg-surface rounded-[20px] shadow-card p-4 active:bg-surface-2">
                  <div className="flex items-center gap-3">
                    <ClientAvatar name={c.name} logoUrl={c.logo_url} size={48} square />
                    <div className="flex-1 min-w-0">
                      <p className="text-[16px] font-bold truncate">{c.name}</p>
                      <p className="text-[12.5px] text-muted-foreground truncate">{subtitle(c)}</p>
                    </div>
                    {isInternalClient(c) ? <InternalPill /> : <StatusPill status={c.status} />}
                  </div>
                  <div className="flex items-center gap-3 mt-3 pt-3 border-t border-line text-[12.5px]">
                    {!hideFinance && (
                      <span className="flex items-center gap-1.5 min-w-0">
                        <Wallet size={14} className="text-muted-foreground shrink-0" />
                        <span className="font-semibold tabular-nums">{formatBRL(clientMRR(c))}</span><span className="text-muted-foreground">/ mês</span>
                      </span>
                    )}
                    {!hideFinance && <span className="w-px h-4 bg-line" />}
                    <span className="flex items-center gap-1.5 min-w-0 flex-1 truncate" style={info.level !== 'ok' && info.level !== 'none' ? { color: CONTRACT_COLOR[info.level] } : undefined}>
                      <CalendarDays size={14} className="shrink-0 opacity-70" />
                      <span className="truncate">{end ? (info.level === 'ok' ? `Contrato até ${formatDate(end)}` : contractLabel(info)) : `Desde ${formatDate(c.started_at)}`}</span>
                    </span>
                    <ChevronRight size={16} className="text-muted-foreground shrink-0" />
                  </div>
                </Link>
              )
            })}
          </div>

          {/* ── Computador: tabela ── */}
          <div className="hidden md:block bg-surface rounded-[22px] shadow-card px-3 pb-2">
            <table className="w-full">
              <thead>
                <tr className="border-b border-line">
                  {(hideFinance ? ['Cliente', 'Status', 'Contato', 'Contrato', ''] : ['Cliente', 'Status', 'Contato', 'Contrato', 'MRR', 'Serviços', '']).map((h, i) => (
                    <th key={i} className="text-left text-[12.5px] text-muted-foreground font-medium px-3 py-3.5">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map(c => {
                  const end = effectiveContractEnd(c, c.services)
                  return (
                    <tr key={c.id} onClick={() => router.push(`/clientes/${c.id}`)}
                      className="border-b border-line last:border-0 hover:bg-surface-2/60 cursor-pointer">
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <ClientAvatar name={c.name} logoUrl={c.logo_url} size={42} square />
                          <div className="min-w-0">
                            <p className="text-[14px] font-semibold truncate">{c.name}</p>
                            <p className="text-[12px] text-muted-foreground truncate max-w-[260px]">{subtitle(c)}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3">{isInternalClient(c) ? <InternalPill /> : <StatusPill status={c.status} />}</td>
                      <td className="px-3 py-3 text-[12.5px] text-fg-2">
                        {c.email && <p className="flex items-center gap-1.5 truncate max-w-[220px]"><Mail size={13} className="text-muted-foreground shrink-0" />{c.email}</p>}
                        {c.phone && <p className="flex items-center gap-1.5 mt-0.5"><Phone size={13} className="text-muted-foreground shrink-0" />{c.phone}</p>}
                        {!c.email && !c.phone && <span className="text-fg-4">—</span>}
                      </td>
                      <td className="px-3 py-3 text-[12.5px]">
                        {c.status === 'ativo' && contractInfo(end).level !== 'ok' && contractInfo(end).level !== 'none'
                          ? <ContractBadge end={end} />
                          : <span className="flex items-center gap-1.5 text-fg-2"><CalendarDays size={13} className="text-muted-foreground" />{end ? `até ${formatDate(end)}` : `desde ${formatDate(c.started_at)}`}</span>}
                      </td>
                      {!hideFinance && <td className="px-3 py-3 text-[13.5px] font-semibold tabular-nums whitespace-nowrap">{formatBRL(clientMRR(c))}</td>}
                      {!hideFinance && (
                        <td className="px-3 py-3">
                          <span className="inline-flex items-center justify-center min-w-7 h-7 px-2 rounded-full bg-surface-3/70 text-[12.5px] font-semibold">{activeServices(c)}</span>
                        </td>
                      )}
                      <td className="px-3 py-3 w-8"><ChevronRight size={16} className="text-muted-foreground" /></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {showNew && (
        <NewClientModal
          onClose={() => setShowNew(false)}
          onCreated={() => { setShowNew(false); load() }}
        />
      )}
    </div>
  )
}
