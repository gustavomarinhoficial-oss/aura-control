import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { createContact, CONTACT_SELECT } from '@/lib/influencers/contactServer'

export async function GET() {
  const supabase = createServiceClient()
  const { data, error } = await supabase
    .from('influencers')
    .select(CONTACT_SELECT)
    .order('created_at', { ascending: false })

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}

export async function POST(request: Request) {
  const res = await createContact(createServiceClient(), await request.json())
  if (res.error !== undefined) return NextResponse.json({ error: res.error }, { status: res.error === 'Nome é obrigatório' ? 400 : 500 })
  return NextResponse.json(res.data, { status: 201 })
}
