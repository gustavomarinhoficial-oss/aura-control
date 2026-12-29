import { requireUser } from '@/lib/supabase/server'
import { getRole } from '@/lib/roles'

// "Aprovação interna": o post passa pelo Gustavo antes de ir para o cliente.
// Quem escolhe "Aguardando aprovação" manda direto para o cliente.
export const INTERNAL_STATUS = 'aguardando_interna'
export const INTERNAL_MIGRATION_ERROR = 'Falta rodar o SQL da aprovação interna (migration 075) no Supabase.'

export async function isGustavo(): Promise<boolean> {
  const user = await requireUser().catch(() => null)
  return !!user && getRole(user.user_metadata, user.app_metadata) === 'gustavo'
}

export const isInternalMigrationError = (msg: string) => /internal_note|content_posts_status_check/.test(msg)
