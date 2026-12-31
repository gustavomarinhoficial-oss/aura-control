import { redirect } from 'next/navigation'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { Sidebar } from '@/components/layout/Sidebar'
import { MobileNav } from '@/components/layout/MobileNav'
import { OttoButton } from '@/components/domain/otto/OttoButton'
import type { OttoUser } from '@/components/domain/otto/OttoPanel'
import { FULL_ACCESS, ROLE_NAME, accessOf, getRole } from '@/lib/roles'

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const role = getRole(user.user_metadata, user.app_metadata)
  const access = accessOf(user.app_metadata)
  const { data: me } = await createServiceClient().from('members').select('name').eq('user_id', user.id).maybeSingle()
  const meta = user.user_metadata as Record<string, unknown> | null
  const otto: OttoUser = {
    name: (me?.name as string | undefined) || (typeof meta?.name === 'string' ? meta.name : '') || ROLE_NAME[role] || '',
    kind: FULL_ACCESS.includes(role) ? 'socio' : access ?? (role === 'julia' ? 'social' : 'equipe'),
  }

  return (
    <div className="min-h-screen bg-background">
      <Sidebar />
      <MobileNav />
      <OttoButton user={otto} />
      <main className="main-shell min-h-screen pb-safe-nav lg:pb-0">
        <div className="main-inner max-w-[1800px] mx-auto px-4 md:px-8 xl:px-10 pb-6 md:py-8 pt-safe-top">
          {children}
        </div>
      </main>
    </div>
  )
}
