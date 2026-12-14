import { requireUser } from '@/lib/supabase/server'
import { getRole } from '@/lib/roles'

// Antes de ir para o cliente, todo conteúdo passa pela aprovação interna do Gustavo.
export const INTERNAL_STATUS = 'aguardando_interna'
export const INTERNAL_MIGRATION_ERROR = 'Falta rodar o SQL da aprovação interna (migration 075) no Supabase.'

export async function isGustavo(): Promise<boolean> {
  const user = await requireUser().catch(() => null)
  return !!user && getRole(user.user_metadata) === 'gustavo'
}

// Quem não é o Gustavo não manda direto para o cliente: "aguardando aprovação" vira "aprovação interna".
export function gateStatus(requested: unknown, current: string | null, gustavo: boolean): unknown {
  if (requested === 'aguardando_aprovacao' && current !== 'aguardando_aprovacao' && !gustavo) return INTERNAL_STATUS
  return requested
}

export const isInternalMigrationError = (msg: string) => /internal_note|content_posts_status_check/.test(msg)
