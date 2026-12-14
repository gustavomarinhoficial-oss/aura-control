import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { loadContractAlerts } from '@/lib/contractsServer'
import { contractInfo, contractLabel } from '@/lib/contracts'
import { weekendToMonday } from '@/lib/finance/businessDay'
import { counts } from '@/lib/finance/hold'

export async function GET() {
  const supabase = createServiceClient()
  const today = new Date().toISOString().split('T')[0]
  const in7 = new Date(Date.now() + 2 * 86400000).toISOString().split('T')[0]
  const in30 = new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0]

  const [overdueRes, upcomingRes, renewalRes] = await Promise.all([
    // CobranÃ§as atrasadas â€” exclui cobranÃ§as de serviÃ§os inativos (encerrados)
    supabase
      .from('charges')
      .select('*, clients(name), services(active)')
      .is('paid_at', null)
      .lt('due_date', today)
      .order('due_date'),

    // CobranÃ§as vencendo em 7 dias â€” exclui serviÃ§os inativos
    supabase
      .from('charges')
      .select('*, clients(name), services(active)')
      .is('paid_at', null)
      .gte('due_date', today)
      .lte('due_date', in7)
      .order('due_date'),

    // Contratos encerrando em 30 dias (sÃ³ se migration 003 rodou)
    supabase
      .from('services')
      .select('id, name, contract_end, clients(name)')
      .eq('active', true)
      .gte('contract_end', today)
      .lte('contract_end', in30)
      .order('contract_end'),
  ])

  // Se contract_end nÃ£o existir ainda, ignora renovals

  // Filtra: sÃ³ mostra como alerta se nÃ£o tem serviÃ§o vinculado OU se o serviÃ§o ainda estÃ¡ ativo
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const filterActive = (list: any[] | null) =>
    (list ?? []).filter((c: { service_id: string | null; services?: { active: boolean } | null }) =>
      (!c.service_id || c.services?.active !== false) && counts(c as { hold_status?: string | null })
    )

  return NextResponse.json({
    // atraso só depois do dia útil (sábado/domingo conta a partir da segunda)
    overdue: filterActive(overdueRes.data).filter((c: { due_date: string }) => weekendToMonday(c.due_date) < today),
    upcoming: filterActive(upcomingRes.data),
    // Contratos dos clientes que acabaram ou estão no último mês / perto de renovar
    renewals: (await loadContractAlerts()).map(a => ({
      id: a.id,
      name: contractLabel(contractInfo(a.end)),
      contract_end: a.end,
      level: a.level,
      daysLeft: a.daysLeft,
      clients: { name: a.name },
    })),
  })
}
