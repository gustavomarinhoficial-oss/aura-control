import { NextResponse } from 'next/server'
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3'
import { createServiceClient } from '@/lib/supabase/server'
import { igHandle } from '@/lib/influencers/contacts'

export const maxDuration = 60

const GRAPH = `https://graph.facebook.com/${process.env.META_GRAPH_VERSION ?? 'v23.0'}`
const PER_CALL = 15

// POST { ids?: string[], force?: boolean }
// Puxa a foto de perfil pelo @ (Business Discovery da Meta: funciona para contas de criador/comerciais)
// e guarda no R2, porque o link do Instagram expira.
export async function POST(request: Request) {
  const igUser = process.env.META_IG_USER_ID
  const token = process.env.META_IG_TOKEN || process.env.META_ADS_TOKEN
  if (!igUser || !token) return NextResponse.json({ error: 'Falta configurar a conexão com o Instagram (META_IG_USER_ID e o token) na Vercel.' }, { status: 501 })
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME, R2_PUBLIC_URL } = process.env
  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET_NAME || !R2_PUBLIC_URL) return NextResponse.json({ error: 'Armazenamento (R2) não configurado.' }, { status: 500 })

  const body = await request.json().catch(() => ({})) as { ids?: string[]; force?: boolean }
  const db = createServiceClient()
  let q = db.from('influencers').select('id, instagram, photo_url').not('instagram', 'is', null)
  if (body.ids?.length) q = q.in('id', body.ids)
  const { data, error } = await q
  if (error) return NextResponse.json({ error: /photo_url/.test(error.message) ? 'Falta rodar o SQL da foto dos influenciadores (migration 086) no Supabase.' : error.message }, { status: 500 })

  const todo = (data ?? []).filter(r => igHandle(r) && (body.force || !r.photo_url)).slice(0, PER_CALL)
  const r2 = new S3Client({ region: 'auto', endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`, credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY } })
  const cache = new Map<string, string | null>()
  let updated = 0
  const failed: { handle: string; reason: string }[] = []

  for (const row of todo) {
    const handle = igHandle(row)!.slice(1)
    try {
      let url = cache.get(handle)
      if (url === undefined) {
        const u = new URL(`${GRAPH}/${igUser}`)
        u.searchParams.set('fields', `business_discovery.username(${handle}){profile_picture_url}`)
        u.searchParams.set('access_token', token)
        const res = await fetch(u)
        const j = await res.json().catch(() => ({}))
        if (!res.ok) {
          const msg: string = j?.error?.message ?? `erro ${res.status}`
          if (/permission|token|OAuth|expired/i.test(msg) && !/username/i.test(msg)) return NextResponse.json({ error: `A Meta recusou o acesso: ${msg}` }, { status: 502 })
          failed.push({ handle, reason: 'perfil pessoal, privado ou @ errado' }); cache.set(handle, null); continue
        }
        const pic: string | undefined = j?.business_discovery?.profile_picture_url
        if (!pic) { failed.push({ handle, reason: 'sem foto disponível' }); cache.set(handle, null); continue }
        const img = await fetch(pic)
        if (!img.ok) { failed.push({ handle, reason: 'não consegui baixar a foto' }); cache.set(handle, null); continue }
        const key = `influencers/${handle.toLowerCase()}-${Date.now()}.jpg`
        await r2.send(new PutObjectCommand({ Bucket: R2_BUCKET_NAME, Key: key, Body: Buffer.from(await img.arrayBuffer()), ContentType: img.headers.get('content-type') ?? 'image/jpeg' }))
        url = `${R2_PUBLIC_URL}/${key}`
        cache.set(handle, url)
      }
      if (!url) { failed.push({ handle, reason: 'sem foto disponível' }); continue }
      await db.from('influencers').update({ photo_url: url }).eq('id', row.id)
      updated++
    } catch {
      failed.push({ handle, reason: 'falha de conexão' })
    }
  }
  const remaining = (data ?? []).filter(r => igHandle(r) && !r.photo_url).length - updated
  return NextResponse.json({ updated, failed, remaining: Math.max(0, remaining - failed.length) })
}
