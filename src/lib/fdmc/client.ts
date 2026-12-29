import { createClient, createServiceClient } from '@/lib/supabase/server'
import { getRole, canAccessFdmc } from '@/lib/roles'
import { FDMC_CLIENT_NAME, isFdmcClient } from '@/lib/internalClient'

type Db = ReturnType<typeof createServiceClient>

// Só Gustavo e Gabriel enxergam o FDMC
export async function viewerCanFdmc(): Promise<boolean> {
  const { data: { user } } = await (await createClient()).auth.getUser()
  return !!user && canAccessFdmc(getRole(user.user_metadata, user.app_metadata))
}

// Registro do FDMC na tabela de clientes (criado na primeira vez que alguém abre Tráfego/Criativos/Metas do FDMC)
export async function fdmcClientId(db: Db, create = false): Promise<string | null> {
  const { data } = await db.from('clients').select('id, name').order('created_at', { ascending: true })
  const found = (data ?? []).find(isFdmcClient)
  if (found) return found.id as string
  if (!create) return null
  const { data: made } = await db.from('clients')
    .insert({ name: FDMC_CLIENT_NAME, status: 'ativo', started_at: new Date().toISOString().slice(0, 10) })
    .select('id').single()
  return (made?.id as string) ?? null
}
