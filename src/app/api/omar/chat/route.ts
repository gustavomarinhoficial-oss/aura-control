import Groq from 'groq-sdk'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { ACCESS_PROFILES, ROLE_NAME, accessOf, getRole, isFinanceRestricted } from '@/lib/roles'
import { getToolsForRole } from '@/lib/omar/tools'
import { getExtraTools } from '@/lib/omar/extraTools'
import { buildSystemParts, buildSystemPrompt } from '@/lib/omar/systemPrompt'
import { claudeAvailable, describeClaudeError, runClaude } from '@/lib/omar/claude'
import { toolMeta } from '@/lib/omar/toolMeta'

export const runtime = 'nodejs'
export const maxDuration = 300

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY })
const MODEL = 'openai/gpt-oss-120b'

interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool'
  content: string | null
  tool_calls?: Array<{ id: string; type: 'function'; function: { name: string; arguments: string } }>
  tool_call_id?: string
}

function sse(obj: Record<string, unknown>) {
  return `data: ${JSON.stringify(obj)}\n\n`
}

function describeError(err: unknown): string {
  if (err instanceof Groq.RateLimitError) {
    const retryAfter = err.headers?.get?.('retry-after')
    const wait = retryAfter ? ` Tenta de novo em ~${retryAfter}s.` : ' Tenta de novo daqui a pouco.'
    return `Estou recebendo muitos pedidos agora e bati no limite de uso da IA.${wait}`
  }
  if (err instanceof Groq.APIError) {
    console.error("[otto] groq", err.status, err.message)
    return `A IA não respondeu direito agora (erro ${err.status ?? ''}). Tenta de novo em instantes.`
  }
  return err instanceof Error ? err.message : 'Erro inesperado'
}

// Segunda barreira: para quem não é sócio, tira qualquer campo de dinheiro do que as ferramentas devolvem
// (influenciadores ficam de fora: todos da equipe veem esses valores).
const MONEY_KEY = /^(amount|amounts|valor|valores|valor_.*|.*_valor|preco|preço|price|mrr|faturamento|receita|receitas|despesa|despesas|estimated_value|expected_value|budget|orcamento|ticket.*|lucro|caixa|saldo|total_recebido|a_receber|a_pagar|cobrancas.*)$/i
function stripMoney(v: unknown, depth = 0): unknown {
  if (depth > 8 || v === null || typeof v !== 'object') return v
  if (Array.isArray(v)) return v.map(x => stripMoney(x, depth + 1))
  const out: Record<string, unknown> = {}
  for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
    if (MONEY_KEY.test(k)) continue
    out[k] = stripMoney(val, depth + 1)
  }
  return out
}

function isTaskResult(result: unknown): result is { success: true; task: { id: string; title: string } } {
  if (!result || typeof result !== 'object') return false
  const r = result as Record<string, unknown>
  return r.success === true && typeof r.task === 'object' && r.task !== null && 'id' in (r.task as object)
}

function isMeetingResult(result: unknown): result is { success: true; meeting: { id: string; title: string } } {
  if (!result || typeof result !== 'object') return false
  const r = result as Record<string, unknown>
  return r.success === true && typeof r.meeting === 'object' && r.meeting !== null && 'id' in (r.meeting as object)
}

export async function POST(request: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return new Response('Unauthorized', { status: 401 })

  const role = getRole(user.user_metadata, user.app_metadata)
  const body = await request.json()
  const userMessage = (body.message as string)?.trim()
  if (!userMessage) return new Response('Missing message', { status: 400 })

  const page = typeof body.page === 'string' ? body.page.slice(0, 120) : null

  const db = createServiceClient()
  const access = accessOf(user.app_metadata)
  const { data: me } = await db.from('members').select('name, job_title').eq('user_id', user.id).maybeSingle()
  const meta = user.user_metadata as Record<string, unknown> | null
  const name = (me?.name as string | undefined) || (typeof meta?.name === 'string' ? meta.name : '') || ROLE_NAME[role] || ''
  const jobLabel = access ? ACCESS_PROFILES[access].label : (me?.job_title as string | undefined) ?? null
  let conversationId = body.conversation_id as string | undefined

  // conversa de outra pessoa não entra
  if (conversationId) {
    const { data: owner } = await db.from('omar_conversations').select('user_id').eq('id', conversationId).maybeSingle()
    if (!owner || owner.user_id !== user.id) conversationId = undefined
  }
  if (!conversationId) {
    const { data: conv, error } = await db
      .from('omar_conversations')
      .insert({ user_id: user.id, title: userMessage.slice(0, 60) })
      .select('id')
      .single()
    if (error || !conv) return new Response('Erro ao criar conversa', { status: 500 })
    conversationId = conv.id
  }

  const { data: history } = await db
    .from('omar_messages')
    .select('role, content')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: false })
    .limit(16)

  await db.from('omar_messages').insert({ conversation_id: conversationId, role: 'user', content: userMessage })
  await db.from('omar_conversations').update({ updated_at: new Date().toISOString() }).eq('id', conversationId)

  // o assunto da conversa (mensagem atual + últimas) decide quais ferramentas extras entram
  const hint = [userMessage, ...(history ?? []).slice(0, 6).map(m => m.content ?? '')].join('\n')
  const tools = [...getToolsForRole(role), ...getExtraTools(role, access, hint, page)]
  const who = { role, name, jobLabel, page }
  const pastMessages = (history ?? []).reverse().filter(m => m.content).map(m => ({ role: m.role as 'user' | 'assistant', content: m.content as string }))
  const useClaude = await claudeAvailable()

  const encoder = new TextEncoder()
  const stream = new ReadableStream({
    async start(controller) {
      const push = (obj: Record<string, unknown>) => controller.enqueue(encoder.encode(sse(obj)))
      push({ type: 'conversation', id: conversationId })

      let fullText = ''
      const toolCallLog: Array<{ name: string; input: unknown; result: unknown }> = []
      const MAX_TURNS = 25
      const onText = (delta: string) => { fullText += delta; push({ type: 'text_delta', text: delta }) }

      // executa uma ferramenta (só as liberadas para a função da pessoa) e avisa a tela
      const runTool = async (name: string, input: Record<string, unknown>) => {
        const meta = toolMeta(name)
        push({ type: 'tool_start', tool: name, kind: meta.kind, label: meta.label })
        const tool = tools.find(t => t.name === name)
        let result: unknown
        try {
          result = tool ? await tool.execute(input, { role }) : { error: `Ferramenta não liberada: ${name}` }
        } catch (e) {
          result = { error: e instanceof Error ? e.message : 'Erro desconhecido' }
        }
        if (isFinanceRestricted(role) && !name.startsWith('inf_')) result = stripMoney(result)
        toolCallLog.push({ name, input, result })
        push({ type: 'tool_done', tool: name, kind: meta.kind, label: meta.label })
        if ((name === 'create_task' || name === 'update_task') && isTaskResult(result)) push({ type: 'task_card', task: result.task })
        if ((name === 'create_meeting' || name === 'update_meeting') && isMeetingResult(result)) push({ type: 'meeting_card', meeting: result.meeting })
        return result
      }

      // IA grátis (Groq): usada quando não há chave da Anthropic ou o teto do mês acabou
      const runGroq = async (): Promise<boolean> => {
        const groqTools: Groq.Chat.Completions.ChatCompletionTool[] = tools.map(t => ({
          type: 'function',
          function: { name: t.name, description: t.description, parameters: t.input_schema as Record<string, unknown> },
        }))
        const messages: ChatMessage[] = [
          { role: 'system', content: buildSystemPrompt(who) },
          ...pastMessages.slice(-16),
          { role: 'user', content: userMessage },
        ]
        for (let turn = 0; turn < MAX_TURNS; turn++) {
          push({ type: 'status', phase: 'thinking' })
          const completion = await groq.chat.completions.create({
            model: MODEL,
            max_tokens: 4096,
            reasoning_effort: 'medium',
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            messages: messages as any,
            tools: groqTools,
            stream: true,
          })
          let turnContent = ''
          let finishReason: string | null = null
          const acc: Record<number, { id?: string; name?: string; args: string }> = {}
          for await (const chunk of completion) {
            const choice = chunk.choices[0]
            if (!choice) continue
            if (choice.finish_reason) finishReason = choice.finish_reason
            const delta = choice.delta
            if (delta?.content) { turnContent += delta.content; onText(delta.content) }
            for (const tc of delta?.tool_calls ?? []) {
              const idx = tc.index ?? 0
              if (!acc[idx]) acc[idx] = { args: '' }
              if (tc.id) acc[idx].id = tc.id
              if (tc.function?.name) acc[idx].name = tc.function.name
              if (tc.function?.arguments) acc[idx].args += tc.function.arguments
            }
          }
          const calls = Object.values(acc).filter(tc => tc.id && tc.name)
          if (finishReason !== 'tool_calls' || calls.length === 0) return false
          messages.push({ role: 'assistant', content: turnContent || null, tool_calls: calls.map(tc => ({ id: tc.id!, type: 'function', function: { name: tc.name!, arguments: tc.args } })) })
          for (const tc of calls) {
            let input: Record<string, unknown> = {}
            try { input = tc.args ? JSON.parse(tc.args) : {} } catch { input = {} }
            const result = await runTool(tc.name!, input)
            messages.push({ role: 'tool', tool_call_id: tc.id!, content: JSON.stringify(result) })
          }
        }
        return true
      }

      try {
        let hitTurnLimit = false
        let done = false
        if (useClaude) {
          try {
            const parts = buildSystemParts(who)
            const r = await runClaude({
              stableSystem: parts.stable, dynamicSystem: parts.dynamic, history: pastMessages, userMessage, tools, maxTurns: MAX_TURNS,
              events: { onText, onThinking: () => push({ type: 'status', phase: 'thinking' }), runTool: (n, i) => runTool(n, i) },
            })
            hitTurnLimit = r.hitLimit
            done = true
          } catch (err) {
            console.error('[otto] claude', err instanceof Error ? err.message : err)
            // nada foi feito ainda: tenta de novo na IA grátis
            if (fullText || toolCallLog.length) throw new Error(describeClaudeError(err) ?? describeError(err))
          }
        }
        if (!done) hitTurnLimit = await runGroq()

        if (hitTurnLimit) onText('\n\nEsse pedido tinha muitas ações — parei no meio pra não travar. Pode me pedir pra continuar de onde parou.')

        await db.from('omar_messages').insert({
          conversation_id: conversationId,
          role: 'assistant',
          content: fullText,
          tool_calls: toolCallLog.length ? toolCallLog : null,
        })

        push({ type: 'done' })
      } catch (err) {
        push({ type: 'error', message: describeError(err) })
      } finally {
        controller.close()
      }
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    },
  })
}
