import { TOOLS, type Tool } from './tools'
import { FINANCE_TOOLS } from './financeTools'
import { AD_TOOLS } from './adTools'
import { TASK_TOOLS, TASK_WRITE_TOOLS } from './taskTools'
import { LEAD_TOOLS } from './leadTools'
import { ToolError } from './errors'

// Servidor MCP mínimo, transporte Streamable HTTP, sem sessão (cada POST é independente).
// Cobre o que o claude.ai usa: initialize, ping, tools/list e tools/call.

const SUPPORTED = ['2025-06-18', '2025-03-26', '2024-11-05']
const SERVER_INFO = { name: 'owl-hub', title: 'OWL Hub — Calendário editorial', version: '1.0.0' }

interface RpcRequest { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> }
type RpcResponse = { jsonrpc: '2.0'; id: string | number | null; result?: unknown; error?: { code: number; message: string } }

const ok = (id: RpcRequest['id'], result: unknown): RpcResponse => ({ jsonrpc: '2.0', id: id ?? null, result })
const err = (id: RpcRequest['id'], code: number, message: string): RpcResponse => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } })

// Cada token só enxerga as ferramentas dos seus escopos (conteúdo e/ou financeiro)
function toolsFor(scopes: string[]): Tool[] {
  return [...(scopes.includes('conteudo') ? [...TOOLS, ...AD_TOOLS, ...TASK_TOOLS, ...TASK_WRITE_TOOLS, ...LEAD_TOOLS] : []), ...(scopes.includes('financeiro') ? FINANCE_TOOLS : [])]
}

async function handleOne(msg: RpcRequest, scopes: string[]): Promise<RpcResponse | null> {
  const tools = toolsFor(scopes)
  if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') {
    return err(msg?.id, -32600, 'Requisição inválida.')
  }
  const isNotification = msg.id === undefined
  const { method, params } = msg

  if (method.startsWith('notifications/')) return null

  switch (method) {
    case 'initialize': {
      const wanted = typeof params?.protocolVersion === 'string' ? params.protocolVersion : ''
      return ok(msg.id, {
        protocolVersion: SUPPORTED.includes(wanted) ? wanted : SUPPORTED[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER_INFO,
        instructions: [
          scopes.includes('conteudo') ? 'Conteúdo: subir posts aprovados no calendário editorial dos clientes e ler o status de aprovação. Fluxo: listar_clientes → criar_post (o post vai primeiro para a aprovação interna do Gustavo no Hub e só depois que ele aprova chega ao cliente) → ver_status → atualizar_post para ajustes. Criativos de Tráfego (anúncios pagos, área separada do calendário): criar_campanha_trafego → gerar_url_upload + criar_criativo_trafego → ver_status_criativos; o cliente aprova na aba Anúncios do link.' : '',
          scopes.includes('conteudo') ? 'Tarefas (boards da OWL e do FDMC): listar_tarefas, ver_tarefa e resumo_tarefas_periodo para ler o que foi pedido, o que está aberto e o que foi concluído em cada cliente. Fluxo: listar_clientes / listar_tarefas → criar_tarefa ou atualizar_tarefa (responsáveis pelo nome da equipe, checklist, prazo AAAA-MM-DD) → concluir_tarefa (reabrir=true volta para a fazer). Na OWL toda tarefa tem cliente (interna = "OWL Creative Club"). Status aguardando_cliente pede data_retorno e não conta como atraso; tipo_prazo ate_sexta leva o prazo para a sexta; ao mudar prazo, informe motivo_mudanca_prazo se souber (vai para o histórico). Modelos: listar_modelos e criar_tarefa com modelo_id (copia título, descrição e checklist; pergunte cliente, prazo e responsáveis). Recorrentes: listar_tarefas_recorrentes, criar_tarefa_recorrente (dias da semana ou dia do mês + horário; o Hub cria a tarefa sozinho e avisa no celular) e atualizar_tarefa_recorrente (pausar, retomar, excluir). Comentários: ver_tarefa mostra, comentar_tarefa deixa um (texto/link). Para o histórico ("o que aconteceu em outubro?"), use relatorios_tarefas: são os relatórios semanais salvos toda sexta. Não existe excluir tarefa pelo conector.' : '',
          scopes.includes('conteudo') ? 'Pipeline de Leads: depois de montar a lista de prospecção, use listar_leads pra checar o que já existe e criar_leads_outbound pra colocar os leads no funil Outbound, etapa Entrada de leads (empresa, contato, WhatsApp; valor esperado fica vazio). Leads repetidos são pulados. Não existe editar nem excluir lead pelo conector.' : '',
          scopes.includes('financeiro') ? 'Financeiro (OWL e FDMC): fin_criar_despesa, fin_criar_receita, fin_listar, fin_marcar_pago, fin_editar, fin_alterar_status (em_espera / anulado / pendente, com motivo), fin_excluir e fin_resumo_mes (traz o total em espera à parte). Prefira anular a excluir quando quiser manter o histórico. Na OWL, todo lançamento é de uma frente: OWL Brands (empresas, o padrão), OWL Creators (comissão de agenciamento; a marca paga o creator direto, então lance só a comissão) ou OWL Films (coberturas de evento). Sempre confirme valor, data, empresa, frente e categoria com o Gustavo antes de lançar ou marcar como pago. Datas em AAAA-MM-DD (fuso de Brasília).' : '',
        ].filter(Boolean).join(' '),
      })
    }
    case 'ping':
      return ok(msg.id, {})
    case 'tools/list':
      return ok(msg.id, { tools: tools.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) })
    case 'tools/call': {
      const name = typeof params?.name === 'string' ? params.name : ''
      const tool = tools.find(t => t.name === name)
      if (!tool) return err(msg.id, -32602, `Ferramenta desconhecida: ${name || '(vazio)'}`)
      const args = params?.arguments && typeof params.arguments === 'object' ? (params.arguments as Record<string, unknown>) : {}
      try {
        const out = await tool.run(args)
        return ok(msg.id, { content: [{ type: 'text', text: JSON.stringify(out, null, 2) }] })
      } catch (e) {
        // Erros de validação voltam como resultado (o Claude lê e corrige); falhas inesperadas viram mensagem genérica
        const text = e instanceof ToolError ? e.message : `Erro interno ao executar ${name}: ${e instanceof Error ? e.message : 'desconhecido'}`
        return ok(msg.id, { isError: true, content: [{ type: 'text', text }] })
      }
    }
    default:
      return isNotification ? null : err(msg.id, -32601, `Método não suportado: ${method}`)
  }
}

// Aceita uma mensagem ou um lote. Devolve null quando só havia notificações (resposta 202, sem corpo).
export async function handleRpc(body: unknown, scopes: string[]): Promise<RpcResponse | RpcResponse[] | null> {
  if (Array.isArray(body)) {
    const out = (await Promise.all(body.map(m => handleOne(m, scopes)))).filter((r): r is RpcResponse => r !== null)
    return out.length ? out : null
  }
  return handleOne(body as RpcRequest, scopes)
}
