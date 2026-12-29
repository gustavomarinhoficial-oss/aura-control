import { requireUser } from '@/lib/supabase/server'
import { getRole, ROLE_NAME } from '@/lib/roles'

// Nome de quem está logado (histórico de prazo, comentários)
export async function whoIsLogged(): Promise<string | null> {
  const user = await requireUser().catch(() => null)
  if (!user) return null
  return ROLE_NAME[getRole(user.user_metadata, user.app_metadata)] || (user.user_metadata?.name as string | undefined) || user.email?.split('@')[0] || null
}
