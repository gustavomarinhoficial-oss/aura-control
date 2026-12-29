export type Role = 'gustavo' | 'gabriel' | 'thomas' | 'admin' | 'julia' | 'mariana' | 'default'

const VALID_ROLES = new Set<string>(['gustavo', 'gabriel', 'thomas', 'admin', 'julia', 'mariana'])

// Papel: vem do app_metadata (só o servidor grava) e, para os logins antigos, do user_metadata.
// Quem entrou por convite do Hub tem app_metadata.access (função) e NUNCA ganha papel pelo user_metadata,
// que a própria pessoa conseguiria editar — assim ninguém convidado vira sócio.
export function getRole(userMetadata?: Record<string, unknown> | null, appMetadata?: Record<string, unknown> | null): Role {
  const a = appMetadata?.role
  if (typeof a === 'string' && VALID_ROLES.has(a)) return a as Role
  if (appMetadata?.access) return 'default'
  const r = userMetadata?.role
  if (typeof r === 'string' && VALID_ROLES.has(r)) return r as Role
  return 'default'
}

// Funções de quem é convidado pelo Hub: cada uma só vê as abas da sua área (nunca financeiro/valores/configurações).
export const ACCESS_PROFILES = {
  comercial:  { label: 'Comercial',              job: 'Comercial',            nav: ['/dashboard', '/pipeline', '/clientes', '/reunioes', '/tarefas', '/influenciadores'] },
  social:     { label: 'Social Media',           job: 'Social Media',         nav: ['/dashboard', '/conteudo', '/clientes', '/tarefas', '/reunioes', '/influenciadores', '/metas'] },
  producao:   { label: 'Produção (vídeo/design)', job: 'Editor(a) de vídeo',  nav: ['/dashboard', '/tarefas', '/conteudo', '/reunioes', '/clientes'] },
  assistente: { label: 'Assistente executiva',   job: 'Assistente Executiva', nav: ['/dashboard', '/tarefas', '/reunioes', '/clientes', '/influenciadores', '/conteudo', '/metas'] },
} as const
export type AccessKey = keyof typeof ACCESS_PROFILES
export function accessOf(appMetadata?: Record<string, unknown> | null): AccessKey | null {
  const a = appMetadata?.access
  return typeof a === 'string' && a in ACCESS_PROFILES ? (a as AccessKey) : null
}
// Abas internas do Hub (as que dependem de permissão)
export const APP_ROUTES = ['/dashboard', '/tarefas', '/reunioes', '/pipeline', '/clientes', '/influenciadores', '/conteudo', '/financeiro', '/caixa', '/trafego', '/criativos', '/configuracoes', '/relatorios', '/metas', '/projetos', '/ia', '/fdmc', '/calendario']

// Só os sócios (Gustavo, Gabriel e Thomas) veem valores e financeiro (MRR, cobranças, preços, reserva, pipeline).
// Qualquer outro login, inclusive sem papel, fica restrito.
export const FULL_ACCESS: Role[] = ['gustavo', 'gabriel', 'thomas']
export function isFinanceRestricted(role: Role): boolean {
  return !FULL_ACCESS.includes(role)
}

// Papel usado para montar menu, dashboard e bloqueios: quem não é sócio nem Julia segue as regras da Mariana
export function effectiveRole(role: Role): Role {
  if (FULL_ACCESS.includes(role) || role === 'julia' || role === 'mariana') return role
  return 'mariana'
}

// FDMC Hub: sub-área interna só do Gustavo e do Gabriel (financeiro, tarefas
// e reuniões próprios do FDMC, separados da OWL) — ninguém mais deve ver.
export function canAccessFdmc(role: Role): boolean {
  return role === 'gustavo' || role === 'gabriel'
}

export const ROLE_NAME: Record<Role, string> = {
  gustavo: 'Gustavo',
  gabriel: 'Gabriel',
  thomas:  'Thomas',
  admin:   'Admin',
  julia:   'Julia',
  mariana: 'Mariana',
  default: '',
}

// Abas desativadas por enquanto: somem do menu de todo mundo (os dados e as páginas continuam lá).
// Para reativar, é só tirar daqui.
export const DISABLED_NAV = ['/projetos', '/ia', '/relatorios']

// Rotas visíveis para a Julia, na ordem que aparece na sidebar
export const JULIA_NAV = [
  '/dashboard',
  '/conteudo',
  '/clientes',
  '/tarefas',
  '/reunioes',
  '/influenciadores',
  '/projetos',
  '/metas',
  '/ia',
]

// Rotas bloqueadas para a Julia (middleware redireciona)
export const BLOCKED_FOR_JULIA = [
  '/pipeline',
  '/financeiro',
  '/configuracoes',
  '/relatorios',
  '/caixa',
  '/trafego',
  '/criativos',
]

// Membros cujas tarefas a Julia pode ver
export const JULIA_TASK_MEMBERS = ['Julia', 'Gabriel']

// Rotas visíveis pra Mariana (assistente executiva), na ordem da sidebar —
// foco em agenda/organização; conteúdo é a última prioridade dela.
export const MARIANA_NAV = [
  '/dashboard',
  '/tarefas',
  '/reunioes',
  '/clientes',
  '/influenciadores',
  '/conteudo',
  '/projetos',
  '/metas',
  '/ia',
]

// Rotas bloqueadas pra Mariana (middleware redireciona) — sem acesso a
// números internos da empresa (financeiro, pipeline, relatórios) nem config
export const BLOCKED_FOR_MARIANA = [
  '/pipeline',
  '/financeiro',
  '/configuracoes',
  '/relatorios',
  '/caixa',
  '/trafego',
  '/criativos',
]
