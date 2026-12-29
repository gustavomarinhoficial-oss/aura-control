import { createClient } from '@/lib/supabase/server'
import { getRole, isFinanceRestricted, type Role } from '@/lib/roles'

// Quem está logado e se pode ver as metas internas (só sócios)
export async function goalsViewer(): Promise<{ role: Role; partner: boolean } | null> {
  const { data: { user } } = await (await createClient()).auth.getUser()
  if (!user) return null
  const role = getRole(user.user_metadata, user.app_metadata)
  return { role, partner: !isFinanceRestricted(role) }
}
