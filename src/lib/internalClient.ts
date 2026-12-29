// A própria OWL fica cadastrada como "cliente" para receber tarefas, captações e conteúdo,
// mas não conta como cliente: fica fora de clientes ativos, ticket médio, churn e rankings.
const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

export function isInternalClient(c: { name?: string | null } | null | undefined): boolean {
  if (!c?.name) return false
  const n = norm(c.name)
  return n === 'owl creative club' || n === 'owl' || n === 'owl creative' || isFdmcClient(c)
}

// O FDMC (Fogão do Meu Coração) também fica cadastrado como "cliente" para ter Tráfego, Criativos e Metas
// no perfil FDMC — mas não aparece em nada da OWL e só Gustavo e Gabriel veem.
export const FDMC_CLIENT_NAME = 'Fogão do Meu Coração'
export function isFdmcClient(c: { name?: string | null } | null | undefined): boolean {
  if (!c?.name) return false
  const n = norm(c.name)
  return n === 'fogao do meu coracao' || n === 'fdmc'
}
