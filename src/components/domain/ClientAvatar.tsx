// Avatar redondo do cliente: a logo (como foto de perfil) ou, sem logo, a inicial do nome.
export function ClientAvatar({ name, logoUrl, size = 40, className = '', square = false }: { name: string; logoUrl?: string | null; size?: number; className?: string; square?: boolean }) {
  return (
    <div
      className={`${square ? 'rounded-[12px] ring-1 ring-line-strong/60' : 'rounded-full'} shrink-0 overflow-hidden flex items-center justify-center ${logoUrl ? 'bg-white' : square ? 'bg-surface-2' : 'bg-ink/15'} ${className}`}
      style={{ width: size, height: size }}
    >
      {logoUrl
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={logoUrl} alt="" className="w-full h-full object-cover" />
        : <span className="font-bold text-ink" style={{ fontSize: Math.round(size * 0.38) }}>{(name.trim()[0] ?? '?').toUpperCase()}</span>}
    </div>
  )
}
