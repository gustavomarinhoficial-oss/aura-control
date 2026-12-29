import { NextResponse } from 'next/server'
import { generateWeeklyReports } from '@/lib/weeklyReport/generate'
import { runWeeklyTaskReport } from '@/lib/tasks/weeklyTaskReport'

function checkAuth(request: Request): boolean {
  const cronSecret = process.env.CRON_SECRET
  if (!cronSecret) return false
  return request.headers.get('authorization') === `Bearer ${cronSecret}`
}

async function run() {
  // Relatório leve das tarefas primeiro (não depende da IA)
  const tarefas = await runWeeklyTaskReport().catch(e => ({ error: (e as Error).message }))
  const result = await generateWeeklyReports(true).catch(e => ({ error: (e as Error).message }))
  return NextResponse.json({ tarefas, ...(result as object) })
}

// Vercel Cron dispara via GET
export async function GET(request: Request) {
  if (!checkAuth(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  return run()
}

export async function POST(request: Request) {
  if (!checkAuth(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  return run()
}
