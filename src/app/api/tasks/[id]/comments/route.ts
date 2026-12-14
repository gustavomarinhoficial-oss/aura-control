import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { addComment, listComments, TASK_FILES_BUCKET } from '@/lib/tasks/comments'
import { whoIsLogged } from '@/lib/tasks/who'

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  try {
    return NextResponse.json(await listComments(createServiceClient(), id))
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 })
  }
}

// { body?, link?, attachment_path?, attachment_name?, attachment_size? }
// ou { upload: 'nome.pdf' } para pegar o link de envio do anexo (o arquivo vai direto pro Storage)
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const db = createServiceClient()
  const body = await request.json().catch(() => ({}))
  if (typeof body.upload === 'string') {
    const safe = body.upload.replace(/[^a-zA-Z0-9._\-À-ÿ]/g, '_').slice(-120)
    const path = `${id}/${Date.now()}_${safe}`
    const { data, error } = await db.storage.from(TASK_FILES_BUCKET).createSignedUploadUrl(path)
    if (error) return NextResponse.json({ error: /bucket/i.test(error.message) ? 'Falta rodar o SQL dos comentários das tarefas (migration 073) no Supabase.' : error.message }, { status: 500 })
    return NextResponse.json({ path: data.path, token: data.token })
  }
  try {
    const c = await addComment(db, id, { ...body, author: await whoIsLogged() })
    return NextResponse.json(c, { status: 201 })
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 400 })
  }
}
