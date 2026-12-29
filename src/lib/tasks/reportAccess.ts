import { requireUser } from '@/lib/supabase/server'
import { getRole, type Role } from '@/lib/roles'

// Relatórios de tarefas: só os sócios (quem não é Julia nem Mariana, igual ao resto do Hub)
export const canSeeTaskReports = (role: Role) => role !== 'julia' && role !== 'mariana'

export async function isPartner() {
  const user = await requireUser().catch(() => null)
  return !!user && canSeeTaskReports(getRole(user.user_metadata, user.app_metadata))
}
