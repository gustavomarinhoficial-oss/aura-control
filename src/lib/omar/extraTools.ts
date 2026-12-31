// Ferramentas extras do Otto: reaproveita as ferramentas do conector do Claude (src/lib/mcp),
// liberando para cada pessoa só o que ela pode fazer na tela.
import { TOOLS as CONTENT_TOOLS, type Tool as McpTool } from '@/lib/mcp/tools'
import { AD_TOOLS } from '@/lib/mcp/adTools'
import { TASK_TOOLS, TASK_WRITE_TOOLS } from '@/lib/mcp/taskTools'
import { LEAD_TOOLS } from '@/lib/mcp/leadTools'
import { INFLUENCER_TOOLS } from '@/lib/mcp/influencerTools'
import { FINANCE_TOOLS } from '@/lib/mcp/financeTools'
import { GOAL_TOOLS } from '@/lib/mcp/hubTools'
import { FULL_ACCESS, canAccessFdmc, type AccessKey, type Role } from '@/lib/roles'
import type { OmarTool } from './tools'

// O Otto já tem versões próprias destas (com cartão na tela); não duplica.
const OVERLAP = new Set(['listar_tarefas', 'criar_tarefa', 'atualizar_tarefa', 'listar_reunioes', 'criar_reuniao', 'atualizar_reuniao', 'criar_cliente', 'listar_clientes', 'listar_metas'])
// Precisam de arquivo/imagem em base64: ficam só no conector.
const FILE_ONLY = new Set(['gerar_url_upload', 'enviar_imagem', 'criar_post', 'atualizar_logo_cliente', 'criar_criativo_trafego'])
// Leituras que juntam OWL e FDMC na mesma lista: só para quem vê o FDMC.
const MIXED_READS = new Set(['resumo_tarefas_periodo', 'relatorios_tarefas'])
// Apagar de vez fica na tela.
const DESTRUCTIVE = new Set(['excluir_post', 'fin_excluir'])

const TASK_EXTRAS = new Set(['ver_tarefa', 'listar_modelos', 'listar_tarefas_recorrentes', 'concluir_tarefa', 'comentar_tarefa', 'criar_tarefa_recorrente', 'atualizar_tarefa_recorrente'])
const CONTENT_READ_WRITE = new Set(['listar_posts', 'ver_status', 'atualizar_post'])

const mentionsFdmc = (v: unknown): boolean => {
  if (!v || typeof v !== 'object') return false
  const o = v as Record<string, unknown>
  return o.empresa === 'FDMC' || o.empresa === 'fdmc' || o.workspace === 'fdmc'
}

function wrap(t: McpTool, fdmcOk: boolean): OmarTool {
  const schema = t.inputSchema as { properties?: Record<string, unknown>; required?: string[] }
  return {
    name: t.name,
    description: t.description.replace(/com o Gustavo/g, 'com a pessoa'),
    input_schema: { type: 'object', properties: schema.properties ?? {}, ...(schema.required ? { required: schema.required } : {}) },
    async execute(input) {
      const args = { ...input }
      if (!fdmcOk) {
        if (String(args.empresa ?? '').toLowerCase() === 'fdmc') return { error: 'O FDMC não está liberado para você.' }
        if (schema.properties && 'empresa' in schema.properties && args.empresa === undefined) args.empresa = 'owl'
      }
      try {
        const result = await t.run(args)
        if (!fdmcOk && mentionsFdmc(result)) return { error: 'Isso é do FDMC, que não está liberado para você.' }
        return result
      } catch (e) {
        return { error: e instanceof Error ? e.message : 'Não deu certo.' }
      }
    },
  }
}

// Grupos de ferramentas: só entram na conversa quando o assunto aparece (economiza a IA e deixa ela mais certeira).
const GROUPS: { test: (name: string) => boolean; words: RegExp; pages: string[] }[] = [
  { test: n => TASK_EXTRAS.has(n) || MIXED_READS.has(n), words: /tarefa|conclu|termin|feito|finaliz|coment|recorren|toda (segunda|ter|quar|quin|sex)|todo dia|modelo|relat[oó]rio|resumo|semana|atras|checklist/i, pages: ['/tarefas', '/fdmc/tarefas'] },
  { test: n => CONTENT_READ_WRITE.has(n), words: /post|conte[uú]do|calend[aá]rio|legenda|aprova|reels?|story|stories|feed|carrossel|publica/i, pages: ['/conteudo'] },
  { test: n => n.includes('trafego') || n.includes('criativo'), words: /tr[aá]fego|campanha|criativo|an[uú]ncio|ads?\b|meta ads/i, pages: ['/trafego', '/criativos'] },
  { test: n => n === 'listar_leads' || n === 'criar_leads_outbound', words: /lead|prospec|outbound|funil|pipeline/i, pages: ['/pipeline'] },
  { test: n => n.startsWith('inf_'), words: /influenc|creator|ativa[cç][aã]o|candidat|finalista|ugc/i, pages: ['/influenciadores'] },
  { test: n => n.startsWith('fin_'), words: /receita|despesa|pag(ar|o|ou|amento)|financeiro|lan[cç]a|cobran|boleto|caixa|fatura|gasto|conta de|pix|vencid|recebi/i, pages: ['/financeiro', '/caixa', '/fdmc/financeiro'] },
  { test: n => n === 'criar_meta' || n === 'atualizar_meta', words: /\bmetas?\b|objetivo/i, pages: ['/metas'] },
]

function wanted(name: string, hint: string, page: string | null) {
  const g = GROUPS.find(x => x.test(name))
  if (!g) return true
  return g.words.test(hint) || (!!page && g.pages.some(p => page === p || page.startsWith(p + '/')))
}

export function getExtraTools(role: Role, access: AccessKey | null, hint?: string, page?: string | null): OmarTool[] {
  const partner = FULL_ACCESS.includes(role)
  const fdmcOk = canAccessFdmc(role)
  const all: McpTool[] = [...CONTENT_TOOLS, ...AD_TOOLS, ...TASK_TOOLS, ...TASK_WRITE_TOOLS, ...LEAD_TOOLS, ...INFLUENCER_TOOLS, ...(partner ? [...FINANCE_TOOLS, ...GOAL_TOOLS] : [])]
  const seen = new Set<string>()
  const allowed = all.filter(t => {
    if (seen.has(t.name)) return false
    seen.add(t.name)
    if (OVERLAP.has(t.name) || FILE_ONLY.has(t.name) || DESTRUCTIVE.has(t.name)) return false
    if (MIXED_READS.has(t.name)) return fdmcOk
    if (partner) return true
    // Equipe: só o que a função da pessoa usa na tela
    if (TASK_EXTRAS.has(t.name)) return true
    if (t.name.startsWith('inf_')) return true // influenciadores: todos veem e editam
    const content = role === 'julia' || role === 'mariana' || access === 'social' || access === 'producao' || access === 'assistente'
    if (CONTENT_READ_WRITE.has(t.name)) return content
    if (t.name === 'listar_leads' || t.name === 'criar_leads_outbound') return access === 'comercial'
    return false
  })
  return allowed.filter(t => hint === undefined || wanted(t.name, hint, page ?? null)).map(t => wrap(t, fdmcOk))
}
