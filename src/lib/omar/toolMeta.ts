export const TOOL_META: Record<string, { kind: 'consulting' | 'executing'; label: string }> = {
  get_dashboard_summary: { kind: 'consulting', label: 'Consultando visão geral' },
  list_clients: { kind: 'consulting', label: 'Consultando clientes' },
  list_tasks: { kind: 'consulting', label: 'Consultando tarefas' },
  list_meetings: { kind: 'consulting', label: 'Consultando reuniões' },
  list_projects: { kind: 'consulting', label: 'Consultando projetos' },
  get_financeiro_summary: { kind: 'consulting', label: 'Consultando financeiro' },
  list_members: { kind: 'consulting', label: 'Consultando equipe' },
  create_task: { kind: 'executing', label: 'Criando tarefa' },
  update_task: { kind: 'executing', label: 'Atualizando tarefa' },
  create_meeting: { kind: 'executing', label: 'Agendando reunião' },
  update_meeting: { kind: 'executing', label: 'Atualizando reunião' },
  create_client: { kind: 'executing', label: 'Cadastrando cliente' },
  get_client_scope: { kind: 'consulting', label: 'Consultando escopo do cliente' },
  get_week_overview: { kind: 'consulting', label: 'Consultando a semana' },
  list_content: { kind: 'consulting', label: 'Consultando conteúdo' },
  update_content: { kind: 'executing', label: 'Atualizando conteúdo' },
  list_goals: { kind: 'consulting', label: 'Consultando metas' },
  list_pipeline: { kind: 'consulting', label: 'Consultando pipeline' },
  get_financial_history: { kind: 'consulting', label: 'Consultando histórico financeiro' },
}

const EXTRA_META: Record<string, { kind: 'consulting' | 'executing'; label: string }> = {
  ver_tarefa: { kind: 'consulting', label: 'Abrindo a tarefa' },
  listar_modelos: { kind: 'consulting', label: 'Consultando modelos de tarefa' },
  listar_tarefas_recorrentes: { kind: 'consulting', label: 'Consultando tarefas recorrentes' },
  relatorios_tarefas: { kind: 'consulting', label: 'Lendo relatórios semanais' },
  resumo_tarefas_periodo: { kind: 'consulting', label: 'Resumindo as tarefas do período' },
  concluir_tarefa: { kind: 'executing', label: 'Concluindo tarefa' },
  comentar_tarefa: { kind: 'executing', label: 'Comentando na tarefa' },
  criar_tarefa_recorrente: { kind: 'executing', label: 'Criando tarefa recorrente' },
  atualizar_tarefa_recorrente: { kind: 'executing', label: 'Atualizando tarefa recorrente' },
  listar_posts: { kind: 'consulting', label: 'Consultando o calendário' },
  ver_status: { kind: 'consulting', label: 'Vendo status de aprovação' },
  atualizar_post: { kind: 'executing', label: 'Atualizando post' },
  listar_leads: { kind: 'consulting', label: 'Consultando leads' },
  criar_leads_outbound: { kind: 'executing', label: 'Colocando leads no funil' },
  criar_meta: { kind: 'executing', label: 'Criando meta' },
  atualizar_meta: { kind: 'executing', label: 'Atualizando meta' },
}

export function toolMeta(name: string) {
  const hit = TOOL_META[name] ?? EXTRA_META[name]
  if (hit) return hit
  const executing = /^(criar|atualizar|mudar|registrar|marcar|alterar|editar|inf_criar|inf_atualizar|inf_mudar|inf_registrar|fin_criar|fin_marcar|fin_alterar|fin_editar)/.test(name)
  const area = name.startsWith('inf_') ? 'influenciadores' : name.startsWith('fin_') ? 'financeiro' : name.includes('trafego') || name.includes('criativo') ? 'tráfego' : 'Hub'
  return { kind: executing ? 'executing' as const : 'consulting' as const, label: executing ? `Atualizando ${area}` : `Consultando ${area}` }
}
