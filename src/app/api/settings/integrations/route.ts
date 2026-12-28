import { NextResponse } from 'next/server'
import { canAccessFinance } from '@/lib/finance/access'

// Diz só se cada integração está configurada (nunca devolve chave nenhuma). Só sócios.
export async function GET() {
  if (!(await canAccessFinance('owl'))) return NextResponse.json({ error: 'Sem acesso' }, { status: 403 })
  const on = (v?: string) => !!v && v.trim().length > 0
  return NextResponse.json({
    google: on(process.env.GOOGLE_SERVICE_ACCOUNT),
    meta: on(process.env.META_ADS_TOKEN),
    whatsapp: on(process.env.WHAPI_TOKEN),
    email: on(process.env.RESEND_API_KEY),
    push: on(process.env.VAPID_PRIVATE_KEY) && on(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY),
    voz: on(process.env.GROQ_API_KEY),
  })
}
