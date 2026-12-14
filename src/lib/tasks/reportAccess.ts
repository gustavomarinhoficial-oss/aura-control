import { requireUser } from '@/lib/supabase/server'
import { getRole } from '@/lib/roles'

// Relatórios de tarefas: só os sócios veem e geram
export const PARTNER_ROLES = ['gustavo', 'gabriel', 'thomas', 'admin']

export async function isPartner() {
  const user = await requireUser().catch(() => null)
  return !!user && PARTNER_ROLES.includes(getRole(user.user_metadata))
}
