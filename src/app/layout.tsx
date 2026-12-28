import type { Metadata, Viewport } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
})

export const metadata: Metadata = {
  title: 'OWL Hub',
  description: 'Gestão interna da OWL Creative Club',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    // 'default': a barra de status do iPhone acompanha o tema (claro/escuro)
    statusBarStyle: 'default',
    title: 'OWL Hub',
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f5f5f7' },
    { media: '(prefers-color-scheme: dark)', color: '#000000' },
  ],
  viewportFit: 'cover',
  // Faz o teclado do celular encolher a área visível em vez de sobrepor —
  // sem isso, painéis "fixed" de tela cheia (editar post, etc.) ficam com
  // o cabeçalho fora da área visível depois de digitar em algum campo.
  interactiveWidget: 'resizes-content',
}

// Aplica o tema escolhido no botão (Claro/Escuro) antes da página aparecer, para não piscar
const THEME_SCRIPT = `try{var t=localStorage.getItem('owl-theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}`

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="pt-BR" className={`h-full ${inter.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
      </head>
      <body className="min-h-full flex flex-col bg-background text-foreground antialiased">
        {children}
      </body>
    </html>
  )
}
