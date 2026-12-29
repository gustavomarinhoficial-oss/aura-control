import { createClient } from '@/lib/supabase/server'
import { getRole, isFinanceRestricted, ROLE_NAME, type Role } from '@/lib/roles'

// Quem está logado e se pode ver as metas internas (só sócios)
export async function goalsViewer(): Promise<{ role: Role; partner: boolean; name: string } | null> {
  const { data: { user } } = await (await createClient()).auth.getUser()
  if (!user) return null
  const role = getRole(user.user_metadata, user.app_metadata)
  const name = ROLE_NAME[role] || String(user.user_metadata?.display_name ?? '').split(' ')[0] || user.email?.split('@')[0] || 'Alguém'
  return { role, partner: !isFinanceRestricted(role), name }
}
