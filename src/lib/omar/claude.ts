// Otto com o Claude Haiku (créditos de API da Anthropic), com teto de gasto por mês.
// Passou do teto, o chat volta para a Groq (grátis) até virar o mês.
import Anthropic from '@anthropic-ai/sdk'
import { createServiceClient } from '@/lib/supabase/server'
import type { OmarTool } from './tools'

export const CLAUDE_MODEL = 'claude-haiku-5-5'
const MONTHLY_CAP_USD = Number(process.env.OTTO_MONTHLY_CAP_USD ?? 10)
// Preço do Claude Haiku 5.5 por milhão de tokens (até 100 mil tokens por pedido)
const PRICE = { input: 0.1, output: 0.5, cacheWrite: 0.125, cacheRead: 0.01 }

const monthKey = () => `otto_spend_${new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit' }).format(new Date())}`

export async function spentThisMonth(): Promise<number> {
  const { data } = await createServiceClient().from('hub_settings').select('value').eq('key', monthKey()).maybeSingle()
  return Number(data?.value ?? 0) || 0
}

export async function claudeAvailable(): Promise<boolean> {
  if (!process.env.ANTHROPIC_API_KEY) return false
  return (await spentThisMonth()) < MONTHLY_CAP_USD
}

async function addSpend(usd: number) {
  if (!(usd > 0)) return
  const db = createServiceClient()
  const key = monthKey()
  const now = await spentThisMonth()
  await db.from('hub_settings').upsert({ key, value: (now + usd).toFixed(6), updated_at: new Date().toISOString() })
}

function costOf(u: Anthropic.Usage): number {
  return ((u.input_tokens ?? 0) * PRICE.input + (u.output_tokens ?? 0) * PRICE.output
    + (u.cache_creation_input_tokens ?? 0) * PRICE.cacheWrite + (u.cache_read_input_tokens ?? 0) * PRICE.cacheRead) / 1_000_000
}

export interface LoopEvents {
  onText: (delta: string) => void
  onThinking: () => void
  runTool: (name: string, input: Record<string, unknown>, id: string) => Promise<unknown>
}

export async function runClaude(opts: {
  stableSystem: string
  dynamicSystem: string
  history: { role: 'user' | 'assistant'; content: string }[]
  userMessage: string
  tools: OmarTool[]
  maxTurns: number
  events: LoopEvents
}): Promise<{ text: string; hitLimit: boolean }> {
  const client = new Anthropic()
  const tools: Anthropic.Tool[] = opts.tools.map(t => ({
    name: t.name,
    description: t.description,
    input_schema: t.input_schema as Anthropic.Tool.InputSchema,
  }))
  // a última ferramenta marca o fim do trecho fixo (ferramentas + regras) que fica em cache
  const system: Anthropic.TextBlockParam[] = [
    { type: 'text', text: opts.stableSystem, cache_control: { type: 'ephemeral' } },
    { type: 'text', text: opts.dynamicSystem },
  ]
  // o histórico precisa começar com a pessoa e alternar
  const hist = opts.history.filter(m => m.content?.trim())
  while (hist.length && hist[0].role !== 'user') hist.shift()
  const messages: Anthropic.MessageParam[] = [...hist.map(m => ({ role: m.role, content: m.content })), { role: 'user', content: opts.userMessage }]

  let text = ''
  let spend = 0
  try {
    for (let turn = 0; turn < opts.maxTurns; turn++) {
      opts.events.onThinking()
      const stream = client.messages.stream({
        model: CLAUDE_MODEL,
        max_tokens: 8000,
        output_config: { effort: 'low' },
        system,
        tools,
        messages,
      })
      stream.on('text', delta => { text += delta; opts.events.onText(delta) })
      const message = await stream.finalMessage()
      spend += costOf(message.usage)

      if (message.stop_reason === 'refusal') {
        const note = text ? '' : 'Não posso ajudar com isso.'
        if (note) { text += note; opts.events.onText(note) }
        return { text, hitLimit: false }
      }
      const calls = message.content.filter((b): b is Anthropic.ToolUseBlock => b.type === 'tool_use')
      if (message.stop_reason !== 'tool_use' || calls.length === 0) return { text, hitLimit: false }

      messages.push({ role: 'assistant', content: message.content })
      const results: Anthropic.ToolResultBlockParam[] = []
      for (const call of calls) {
        const input = call.input && typeof call.input === 'object' ? (call.input as Record<string, unknown>) : {}
        const result = await opts.events.runTool(call.name, input, call.id)
        const isError = !!result && typeof result === 'object' && 'error' in (result as object)
        results.push({ type: 'tool_result', tool_use_id: call.id, content: JSON.stringify(result ?? null).slice(0, 60_000), ...(isError ? { is_error: true } : {}) })
      }
      messages.push({ role: 'user', content: results })
      if (text && !text.endsWith('\n')) { text += '\n\n'; opts.events.onText('\n\n') }
    }
    return { text, hitLimit: true }
  } finally {
    await addSpend(spend).catch(() => null)
  }
}

export function describeClaudeError(err: unknown): string | null {
  if (err instanceof Anthropic.RateLimitError) return 'Muita gente usando o Otto agora. Tenta de novo em alguns segundos.'
  if (err instanceof Anthropic.AuthenticationError) return 'A chave da Anthropic na Vercel não está valendo. Confira o ANTHROPIC_API_KEY.'
  if (err instanceof Anthropic.APIError) {
    if (/credit balance/i.test(err.message)) return 'Os créditos de API da Anthropic acabaram. Por enquanto uso a IA grátis.'
    return `A IA não respondeu direito agora (erro ${err.status ?? ''}). Tenta de novo em instantes.`
  }
  return null
}
