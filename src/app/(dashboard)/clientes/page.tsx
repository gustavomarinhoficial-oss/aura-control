'use client'

import { useEffect, useState, useCallback } from 'react'
import { ClientAvatar } from '@/components/domain/ClientAvatar'
import { useRouter } from 'next/navigation'
import { formatBRL, formatDate } from '@/lib/utils/format'
import { Plus, Search, ChevronRight } from 'lucide-react'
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
  ativo: 'text-success bg-success/10',
  pausado: 'text-warning bg-warning/10',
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

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-[22px] sm:text-[26px] md:text-[30px] leading-tight font-bold tracking-tight">Clientes</h1>
          <p className="text-sm text-muted-foreground mt-1">{clients.filter(c => c.status === 'ativo').length} ativos</p>
        </div>
        {!hideFinance && (
          <button
            onClick={() => setShowNew(true)}
            className="flex items-center gap-2 bg-ink hover:bg-ink-hover text-on-ink text-sm font-medium px-4 py-2 rounded-lg transition-colors"
          >
            <Plus size={14} />
            Novo cliente
          </button>
        )}
      </div>

      <div className="flex gap-3">
        <div className="relative flex-1 max-w-xs">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Buscar cliente..."
            className="w-full bg-surface border border-line rounded-lg pl-8 pr-4 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-ink transition-colors"
          />
        </div>
        <div className="flex gap-1 bg-surface border border-line rounded-lg p-1">
          {([['atuais', 'Atuais'], ['ativo', 'Ativos'], ['pausado', 'Pausados'], ['encerrado', `Antigos (${clients.filter(c => c.status === 'encerrado').length})`]] as const).map(([s, label]) => (
            <button
              key={s}
              onClick={() => setFilterStatus(s)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                filterStatus === s ? 'bg-surface-3 text-foreground' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {contractsToRenew.length > 0 && (
        <div className="bg-surface border border-danger/30 rounded-xl p-4 shadow-card">
          <p className="text-xs font-semibold text-danger uppercase tracking-wider mb-3">
            {contractsToRenew.length} contrato{contractsToRenew.length !== 1 ? 's' : ''} para renovar
          </p>
          <div className="space-y-2">
            {contractsToRenew.map(({ c, info }) => (
              <Link key={c.id} href={`/clientes/${c.id}`} className="flex items-center justify-between gap-3 hover:bg-surface-2 rounded-lg px-2 py-1.5 -mx-2 transition-colors">
                <span className="text-sm font-medium truncate">{c.name}</span>
                <span style={{ color: CONTRACT_COLOR[info.level] }} className="text-xs font-medium text-right">{contractLabel(info)}</span>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* ── Mobile: cards ── */}
      <div className="md:hidden space-y-2">
        {loading ? (
          <div className="flex items-center justify-center h-40">
            <div className="w-5 h-5 border-2 border-ink border-t-transparent rounded-full animate-spin" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex items-center justify-center h-40 text-sm text-muted-foreground bg-surface border border-line rounded-xl shadow-card">
            {search || filterStatus !== 'atuais' ? 'Nenhum cliente encontrado' : 'Nenhum cliente cadastrado ainda'}
          </div>
        ) : filtered.map(c => (
          <Link
            key={c.id}
            href={`/clientes/${c.id}`}
            className="block bg-surface border border-line rounded-xl px-4 py-4 flex items-center gap-3 hover:border-line-strong active:bg-surface-2 transition-colors shadow-card"
          >
            {/* avatar */}
            <ClientAvatar name={c.name} logoUrl={c.logo_url} size={40} />
            {/* info */}
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold truncate">{c.name}</p>
              <div className="flex items-center gap-2 mt-0.5">
                <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded-full ${statusColor[c.status]}`}>
                  {statusLabel[c.status]}
                </span>
                {!hideFinance && clientMRR(c) > 0 && (
                  <span className="text-[10px] text-muted-foreground">{formatBRL(clientMRR(c))}/mês</span>
                )}
                {!hideFinance && activeServices(c) > 0 && (
                  <span className="text-[10px] text-muted-foreground">{activeServices(c)} serv.</span>
                )}
              </div>
              {c.status === 'ativo' && <div className="mt-1"><ContractBadge end={effectiveContractEnd(c, c.services)} /></div>}
            </div>
            <ChevronRight size={16} className="text-muted-foreground shrink-0" />
          </Link>
        ))}
      </div>

      {/* ── Desktop: tabela ── */}
      <div className="hidden md:block bg-surface border border-line rounded-xl overflow-hidden shadow-card">
        {loading ? (
          <div className="flex items-center justify-center h-40">
            <div className="w-5 h-5 border-2 border-ink border-t-transparent rounded-full animate-spin" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex items-center justify-center h-40 text-sm text-muted-foreground">
            {search || filterStatus !== 'atuais' ? 'Nenhum cliente encontrado' : 'Nenhum cliente cadastrado ainda'}
          </div>
        ) : (
          <table className="w-full">
            <thead>
              <tr className="border-b border-line">
                {(hideFinance ? ['Nome', 'Status', 'Desde', ''] : ['Nome', 'Status', 'Serviços', 'MRR', 'Desde', '']).map(h => (
                  <th key={h} className="text-left text-xs text-muted-foreground font-medium px-5 py-3">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map(c => (
                <tr
                  key={c.id}
                  onClick={() => router.push(`/clientes/${c.id}`)}
                  className="border-b border-line last:border-0 hover:bg-surface-2 cursor-pointer transition-colors"
                >
                  <td className="px-5 py-4 text-sm font-medium">
                    <div className="flex items-center gap-3">
                      <ClientAvatar name={c.name} logoUrl={c.logo_url} size={36} />
                      <div className="min-w-0">
                        {c.name}
                        {c.status === 'ativo' && <div className="mt-1"><ContractBadge end={effectiveContractEnd(c, c.services)} /></div>}
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-4">
                    <span className={`text-xs font-medium px-2 py-1 rounded-full ${statusColor[c.status]}`}>
                      {statusLabel[c.status]}
                    </span>
                  </td>
                  {!hideFinance && <td className="px-5 py-4 text-sm text-muted-foreground">{activeServices(c)}</td>}
                  {!hideFinance && <td className="px-5 py-4 text-sm font-medium">{formatBRL(clientMRR(c))}</td>}
                  <td className="px-5 py-4 text-sm text-muted-foreground">{formatDate(c.started_at)}</td>
                  <td className="px-5 py-4">
                    <ChevronRight size={14} className="text-muted-foreground" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {showNew && (
        <NewClientModal
          onClose={() => setShowNew(false)}
          onCreated={() => { setShowNew(false); load() }}
        />
      )}
    </div>
  )
}
