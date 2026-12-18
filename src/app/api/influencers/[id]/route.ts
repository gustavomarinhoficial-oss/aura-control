import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { updateContact } from '@/lib/influencers/contactServer'

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const res = await updateContact(createServiceClient(), id, await request.json())
  if (res.error !== undefined) return NextResponse.json({ error: res.error }, { status: res.error === 'Contato não encontrado.' ? 404 : 500 })
  return NextResponse.json(res.data)
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = createServiceClient()
  const { error } = await supabase.from('influencers').delete().eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
