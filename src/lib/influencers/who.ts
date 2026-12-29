import { requireUser } from '@/lib/supabase/server'
import { getRole, ROLE_NAME } from '@/lib/roles'

// Nome de quem está logado (para registrar quem fez)
export async function whoName(): Promise<string | null> {
  const user = await requireUser().catch(() => null)
  if (!user) return null
  return ROLE_NAME[getRole(user.user_metadata, user.app_metadata)] || user.email || null
}
