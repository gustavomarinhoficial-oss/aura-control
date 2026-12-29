import { createClient } from '@/lib/supabase/server'
import { getRole, isFinanceRestricted } from '@/lib/roles'

// Quem está chamando a API: login + se é sócio (papel só do app_metadata, que a pessoa não edita)
export async function whoCalls() {
  const { data: { user } } = await (await createClient()).auth.getUser()
  const partner = !!user && !isFinanceRestricted(getRole(user.user_metadata, user.app_metadata))
  return { user, partner }
}
