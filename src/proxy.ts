import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { RESERVED_SLUGS } from '@/lib/shareSlug'
import { getRole, effectiveRole, canAccessFdmc, isFinanceRestricted, BLOCKED_FOR_JULIA, BLOCKED_FOR_MARIANA, accessOf, ACCESS_PROFILES, APP_ROUTES } from '@/lib/roles'

// APIs de dinheiro: só sócios, venha de onde vier (fecha a porta mesmo que alguma rota esqueça de conferir)
const FINANCE_API = ['/api/charges', '/api/expenses', '/api/services', '/api/cash-movements', '/api/cash-settings', '/api/advance-revenue',
  '/api/financeiro', '/api/forecast', '/api/dashboard', '/api/alerts', '/api/freelancer-packages', '/api/assets', '/api/available-cash', '/api/caixa', '/api/painel']
const FINANCE_API_OPEN = ['/api/freelancer-packages/progress']

export async function proxy(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  const { data: { user } } = await supabase.auth.getUser()

  const pathname = request.nextUrl.pathname
  const isLoginRoute  = pathname === '/login'
  const isApiRoute    = pathname.startsWith('/api')
  // /<nome-da-empresa> (um segmento só, que não seja rota do app) é a página pública de aprovação.
  const firstSegment = pathname.split('/')[1] ?? ''
  const segs = pathname.split('/').filter(Boolean)
  const isClientSlugRoute = (segs.length === 1 || (segs.length === 2 && segs[1] === 'trafego')) && !RESERVED_SLUGS.has(firstSegment.toLowerCase()) && !firstSegment.includes('.')
  // /boas-vindas abre sem sessão: o link do convite traz o login no próprio endereço e a página termina de entrar
  const isWelcome = pathname === '/boas-vindas'
  const isPublicRoute = pathname.startsWith('/publico/') || pathname.startsWith('/agendar/') || isClientSlugRoute || isWelcome
  const isRoot        = pathname === '/'
  // Rotas de API que precisam continuar acessíveis sem sessão: usadas pela
  // página pública de aprovação do cliente (token próprio), ou já protegidas
  // por segredo próprio (crons via CRON_SECRET).
  const isPublicApiRoute =
    pathname.startsWith('/api/public/') ||
    pathname.startsWith('/api/cron/') ||
    pathname === '/api/upload'
  // Conector MCP do Claude: protegido por token próprio (na URL ou no header), não por sessão.
  // /.well-known fica aberto só pra devolver 404 limpo na descoberta de OAuth (o conector não usa OAuth).
  const isMcpRoute = pathname.startsWith('/api/claude/') || pathname === '/mcp' || pathname.startsWith('/mcp/') || pathname.startsWith('/.well-known/')

  // Link do cliente só abre no endereço oficial (hub.owlcreative.club); nos outros endereços da Vercel, não.
  const host = (request.headers.get('host') ?? '').toLowerCase().split(':')[0]
  const officialHost = host === 'hub.owlcreative.club' || host === 'localhost' || host === '127.0.0.1'
  const isClientFacing = isClientSlugRoute || pathname.startsWith('/publico/') || pathname.startsWith('/api/public/')
  if (isClientFacing && !officialHost) {
    return new NextResponse('Link não encontrado', { status: 404 })
  }

  if (!user) {
    // API interna sem sessão: nunca redireciona pra tela de login (isso
    // devolveria HTML pra quem esperava JSON) — responde 401 direto. É essa
    // checagem que faltava: antes, isApiRoute pulava a autenticação inteira
    // e qualquer pessoa conseguia ler/editar dados batendo direto em /api/*.
    if (isMcpRoute) return supabaseResponse
    if (isApiRoute && !isPublicApiRoute) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
    }
    if (!isLoginRoute && !isApiRoute && !isPublicRoute) {
      const url = request.nextUrl.clone()
      url.pathname = '/login'
      return NextResponse.redirect(url)
    }
  }

  if (user && isLoginRoute) {
    const url = request.nextUrl.clone()
    url.pathname = '/dashboard'
    return NextResponse.redirect(url)
  }

  // Primeiro acesso de quem foi convidado: termina o cadastro antes de usar o Hub
  if (user && user.user_metadata?.onboarding === 'pendente' && !isWelcome && !isApiRoute && !isPublicRoute) {
    const url = request.nextUrl.clone()
    url.pathname = '/boas-vindas'
    return NextResponse.redirect(url)
  }

  if (user && isRoot) {
    const url = request.nextUrl.clone()
    url.pathname = '/dashboard'
    return NextResponse.redirect(url)
  }

  // Controle de acesso: Julia não acessa rotas bloqueadas
  if (user) {
    const rawRole = getRole(user.user_metadata, user.app_metadata)
    const role = effectiveRole(rawRole)

    if (isFinanceRestricted(rawRole) && FINANCE_API.some(r => pathname === r || pathname.startsWith(r + '/')) && !FINANCE_API_OPEN.some(r => pathname.startsWith(r))) {
      return NextResponse.json({ error: 'Acesso negado' }, { status: 403 })
    }
    if (!canAccessFdmc(rawRole) && pathname.startsWith('/api/fdmc')) {
      return NextResponse.json({ error: 'Acesso negado' }, { status: 403 })
    }

    // Convidados pelo Hub: só as abas da função (Comercial, Social Media...). Qualquer outra aba interna volta pro início.
    const access = rawRole === 'default' ? accessOf(user.app_metadata) : null
    if (access) {
      const allowed: readonly string[] = ACCESS_PROFILES[access].nav
      const inApp = APP_ROUTES.some(r => pathname === r || pathname.startsWith(r + '/'))
      const ok = allowed.some(r => pathname === r || pathname.startsWith(r + '/'))
      if (inApp && !ok) {
        if (pathname.startsWith('/api')) return NextResponse.json({ error: 'Acesso negado' }, { status: 403 })
        const url = request.nextUrl.clone()
        url.pathname = allowed[0]
        return NextResponse.redirect(url)
      }
      return supabaseResponse
    }

    // FDMC Hub é privado — só Gustavo e Gabriel acessam as páginas /fdmc/* e
    // a API /api/fdmc/*. Ninguém mais (nem admin/Thomas) deve ver esses dados.
    if (!canAccessFdmc(rawRole) && (pathname.startsWith('/fdmc') || pathname.startsWith('/api/fdmc'))) {
      if (pathname.startsWith('/api/fdmc')) {
        return NextResponse.json({ error: 'Acesso negado' }, { status: 403 })
      }
      const url = request.nextUrl.clone()
      url.pathname = '/dashboard'
      return NextResponse.redirect(url)
    }

    if (role === 'julia') {
      const isBlocked = BLOCKED_FOR_JULIA.some(
        (route: string) => pathname === route || pathname.startsWith(route + '/')
      )
      if (isBlocked) {
        const url = request.nextUrl.clone()
        url.pathname = '/conteudo'
        return NextResponse.redirect(url)
      }
    }

    if (role === 'mariana') {
      const isBlocked = BLOCKED_FOR_MARIANA.some(
        (route: string) => pathname === route || pathname.startsWith(route + '/')
      )
      if (isBlocked) {
        const url = request.nextUrl.clone()
        url.pathname = '/tarefas'
        return NextResponse.redirect(url)
      }
    }
  }

  return supabaseResponse
}

export const config = {
  // Além do _next e favicon, exclui qualquer arquivo estático servido direto
  // de /public (logo, ícones, fontes...) — sem isso, pedir esses arquivos sem
  // sessão (ex: logo na tela de login) caía no redirect pra /login e quebrava.
  // Também exclui manifest.webmanifest e as rotas geradas /icon e /apple-icon
  // (usadas pelo "Adicionar à tela de início") — sem extensão no caminho,
  // então não batiam na regra de extensões acima e caíam no mesmo problema.
  matcher: ['/((?!_next/static|_next/image|favicon\\.ico|manifest\\.webmanifest$|icon$|apple-icon$|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2?|ttf|css|js)$).*)'],
}
