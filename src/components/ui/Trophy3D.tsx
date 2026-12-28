// Troféu dourado com volume (gradientes e brilho), para o topo das metas da equipe
export function Trophy3D({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 130" className={className} aria-hidden>
      <defs>
        <linearGradient id="tg-cup" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#b7791f" /><stop offset=".28" stopColor="#fcd34d" /><stop offset=".5" stopColor="#fff3c4" />
          <stop offset=".7" stopColor="#f59e0b" /><stop offset="1" stopColor="#92400e" />
        </linearGradient>
        <linearGradient id="tg-handle" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fde68a" /><stop offset="1" stopColor="#b45309" />
        </linearGradient>
        <linearGradient id="tg-base" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#3f3f46" /><stop offset=".45" stopColor="#71717a" /><stop offset="1" stopColor="#27272a" />
        </linearGradient>
        <linearGradient id="tg-plate" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#d97706" /><stop offset=".5" stopColor="#fde68a" /><stop offset="1" stopColor="#b45309" />
        </linearGradient>
        <radialGradient id="tg-glow" cx=".5" cy=".45" r=".5">
          <stop offset="0" stopColor="#fbbf24" stopOpacity=".55" /><stop offset="1" stopColor="#fbbf24" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="60" cy="58" rx="58" ry="54" fill="url(#tg-glow)" />
      {/* alças */}
      <path d="M30 26H16c0 22 8 34 22 37" fill="none" stroke="url(#tg-handle)" strokeWidth="7" strokeLinecap="round" />
      <path d="M90 26h14c0 22-8 34-22 37" fill="none" stroke="url(#tg-handle)" strokeWidth="7" strokeLinecap="round" />
      {/* taça */}
      <path d="M28 16h64v14c0 22-14 38-32 40-18-2-32-18-32-40z" fill="url(#tg-cup)" />
      <ellipse cx="60" cy="16" rx="32" ry="5" fill="#fde68a" />
      <ellipse cx="60" cy="16.5" rx="27" ry="3.2" fill="#b45309" opacity=".55" />
      <path d="M40 24c0 16 6 28 14 34" fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="4" strokeLinecap="round" />
      {/* estrela */}
      <path d="M60 30l3.6 7.3 8 1.2-5.8 5.6 1.4 8-7.2-3.8-7.2 3.8 1.4-8-5.8-5.6 8-1.2z" fill="#fff8db" stroke="#d97706" strokeWidth="1.2" />
      {/* haste */}
      <path d="M54 69h12l-2 14h-8z" fill="url(#tg-cup)" />
      <rect x="44" y="82" width="32" height="7" rx="3" fill="url(#tg-cup)" />
      {/* base */}
      <path d="M34 92h52l4 26H30z" fill="url(#tg-base)" />
      <rect x="28" y="116" width="64" height="8" rx="3" fill="#18181b" />
      <rect x="46" y="99" width="28" height="11" rx="2.5" fill="url(#tg-plate)" />
    </svg>
  )
}
