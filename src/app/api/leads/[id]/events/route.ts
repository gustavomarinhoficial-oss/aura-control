import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'

// Histórico do negócio (mais novo primeiro)
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { data, error } = await createServiceClient().from('lead_events').select('id, kind, text, author, created_at').eq('lead_id', id).order('created_at', { ascending: false }).limit(100)
  if (error) return NextResponse.json([])
  return NextResponse.json(data ?? [])
}
