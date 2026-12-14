import { createServiceClient } from '@/lib/supabase/server'
import { sendPushToMembers } from '@/lib/push/send'

type DB = ReturnType<typeof createServiceClient>
export const TASK_FILES_BUCKET = 'task-files'
export const COMMENTS_MIGRATION_ERROR = 'Falta rodar o SQL dos comentários das tarefas (migration 073) no Supabase.'

export interface CommentRow {
  id: string; task_id: string; author: string | null; body: string | null; link: string | null
  attachment_path: string | null; attachment_name: string | null; attachment_size: number | null; created_at: string
}

// Comentários com link temporário (1h) para baixar os anexos
export async function listComments(db: DB, taskId: string) {
  const { data, error } = await db.from('task_comments').select('*').eq('task_id', taskId).order('created_at')
  if (error) throw new Error(/task_comments/.test(error.message) ? COMMENTS_MIGRATION_ERROR : error.message)
  const rows = (data ?? []) as CommentRow[]
  const paths = rows.map(r => r.attachment_path).filter((p): p is string => !!p)
  const urls = new Map<string, string>()
  if (paths.length) {
    const { data: signed } = await db.storage.from(TASK_FILES_BUCKET).createSignedUrls(paths, 3600)
    for (const s of signed ?? []) if (s.path && s.signedUrl) urls.set(s.path, s.signedUrl)
  }
  return rows.map(r => ({ ...r, attachment_url: r.attachment_path ? urls.get(r.attachment_path) ?? null : null }))
}

export const normalizeLink = (v: unknown): string | null => {
  if (typeof v !== 'string' || !v.trim()) return null
  const s = v.trim()
  return /^https?:\/\//i.test(s) ? s : `https://${s}`
}

export async function addComment(db: DB, taskId: string, c: { author: string | null; body?: string | null; link?: string | null; attachment_path?: string | null; attachment_name?: string | null; attachment_size?: number | null }) {
  const body = c.body?.trim() || null
  const link = normalizeLink(c.link)
  if (!body && !link && !c.attachment_path) throw new Error('Escreva o comentário, cole um link ou anexe um arquivo.')
  if (c.attachment_path && !c.attachment_path.startsWith(`${taskId}/`)) throw new Error('Anexo inválido.')
  const { data, error } = await db.from('task_comments').insert({
    task_id: taskId, author: c.author, body, link,
    attachment_path: c.attachment_path ?? null, attachment_name: c.attachment_name ?? null, attachment_size: c.attachment_size ?? null,
  }).select('*').single()
  if (error) throw new Error(/task_comments/.test(error.message) ? COMMENTS_MIGRATION_ERROR : error.message)
  await notifyComment(db, taskId, c.author, body ?? (link ? 'Link' : `Anexo: ${c.attachment_name ?? 'arquivo'}`)).catch(() => {})
  return data as CommentRow
}

// Avisa os responsáveis da tarefa (menos quem comentou)
async function notifyComment(db: DB, taskId: string, author: string | null, text: string) {
  const { data: t } = await db.from('tasks').select('title, workspace, task_assignees(member_id, members(name))').eq('id', taskId).maybeSingle()
  if (!t) return
  const first = (s: string | null | undefined) => (s ?? '').trim().split(' ')[0].toLowerCase()
  const assignees = ((t.task_assignees ?? []) as unknown as { member_id: string; members: { name: string } | null }[])
  const ids = assignees.filter(a => !author || first(a.members?.name) !== first(author)).map(a => a.member_id)
  if (!ids.length) return
  await sendPushToMembers(ids, {
    title: `${author ?? 'Alguém'} comentou: ${t.title}`,
    body: text.length > 140 ? text.slice(0, 137) + '…' : text,
    url: `${t.workspace === 'fdmc' ? '/fdmc/tarefas' : '/tarefas'}?task=${taskId}`,
    tag: `comment-${taskId}`,
  })
}
