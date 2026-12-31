import { NextResponse } from 'next/server'
import Groq, { toFile } from 'groq-sdk'
import { createClient, createServiceClient } from '@/lib/supabase/server'

export const runtime = 'nodejs'
export const maxDuration = 60

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY })

// Áudio do Otto → texto (Whisper). Só para quem está logado.
export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
  if (!process.env.GROQ_API_KEY) return NextResponse.json({ error: 'Transcrição não configurada.' }, { status: 500 })

  const form = await request.formData().catch(() => null)
  const audio = form?.get('audio')
  if (!(audio instanceof Blob) || audio.size === 0) return NextResponse.json({ error: 'Áudio não recebido.' }, { status: 400 })
  if (audio.size > 24 * 1024 * 1024) return NextResponse.json({ error: 'Áudio muito longo. Tente em partes menores.' }, { status: 400 })

  // nomes da casa ajudam o Whisper a acertar clientes e equipe
  const db = createServiceClient()
  const [clients, members] = await Promise.all([
    db.from('clients').select('name').eq('status', 'ativo').limit(40),
    db.from('members').select('name').limit(30),
  ])
  const hint = `OWL Hub. Clientes: ${(clients.data ?? []).map(c => c.name).join(', ')}. Equipe: ${(members.data ?? []).map(m => m.name).join(', ')}.`.slice(0, 700)

  try {
    const ext = audio.type.includes('mp4') ? 'm4a' : audio.type.includes('ogg') ? 'ogg' : audio.type.includes('wav') ? 'wav' : 'webm'
    const file = await toFile(Buffer.from(await audio.arrayBuffer()), `otto.${ext}`, { type: audio.type || 'audio/webm' })
    const res = await groq.audio.transcriptions.create({ file, model: 'whisper-large-v3', language: 'pt', temperature: 0, prompt: hint, response_format: 'json' })
    const text = (res.text ?? '').trim()
    if (!text) return NextResponse.json({ error: 'Não consegui ouvir nada. Fale mais perto do microfone.' }, { status: 422 })
    return NextResponse.json({ text })
  } catch (err) {
    return NextResponse.json({ error: `Não consegui transcrever o áudio${err instanceof Error ? `: ${err.message}` : '.'}` }, { status: 502 })
  }
}
