import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { TASK_FILES_BUCKET } from '@/lib/tasks/comments'

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string; commentId: string }> }) {
  const { id, commentId } = await params
  const db = createServiceClient()
  const { data } = await db.from('task_comments').select('attachment_path').eq('id', commentId).eq('task_id', id).maybeSingle()
  const { error } = await db.from('task_comments').delete().eq('id', commentId).eq('task_id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  if (data?.attachment_path) await db.storage.from(TASK_FILES_BUCKET).remove([data.attachment_path])
  return NextResponse.json({ ok: true })
}
