// Marca oficial da OWL Creative Club (public/owl-mark.png) — reusada no
// sidebar e no login. Ícones/favicon usam o mesmo arquivo, mas embutido como
// data URI (ver src/lib/brand/owlMarkDataUri.ts) porque rodam em edge runtime
// e não tem acesso ao filesystem público em tempo de request.
// Desenhada como máscara: a coruja assume a cor do texto (preta no tema claro, branca no escuro).
export function OwlMark({ size = 24, className = '' }: { size?: number; className?: string }) {
  return (
    <span
      aria-hidden
      className={`inline-block shrink-0 bg-ink ${className}`}
      style={{
        width: size,
        height: size,
        WebkitMaskImage: 'url(/owl-mark.png)',
        maskImage: 'url(/owl-mark.png)',
        WebkitMaskSize: 'contain',
        maskSize: 'contain',
        WebkitMaskRepeat: 'no-repeat',
        maskRepeat: 'no-repeat',
        WebkitMaskPosition: 'center',
        maskPosition: 'center',
      }}
    />
  )
}
