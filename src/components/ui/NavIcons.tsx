import type { ReactNode } from 'react'

// Ícones do menu no estilo dos símbolos da Apple: traço fino e arredondado;
// no item ativo, a forma principal ganha um preenchimento suave.
type P = { size?: number; strokeWidth?: number; className?: string; active?: boolean }

function make(draw: (fill: { fill: string; fillOpacity: number }) => ReactNode) {
  return function Icon({ size = 20, strokeWidth, className = '', active = false }: P) {
    const fill = { fill: active ? 'currentColor' : 'none', fillOpacity: active ? 0.2 : 0 }
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth ?? (active ? 1.8 : 1.5)}
        strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${className}`} aria-hidden>
        {draw(fill)}
      </svg>
    )
  }
}

export const IconHome = make(f => <>
  <rect x="3.5" y="3.5" width="7" height="7" rx="2" {...f} /><rect x="13.5" y="3.5" width="7" height="7" rx="2" {...f} />
  <rect x="3.5" y="13.5" width="7" height="7" rx="2" {...f} /><rect x="13.5" y="13.5" width="7" height="7" rx="2" {...f} />
</>)
export const IconPeople = make(f => <>
  <circle cx="9" cy="8" r="3.2" {...f} /><path d="M3.5 19.5c0-3.2 2.5-5.3 5.5-5.3s5.5 2.1 5.5 5.3z" {...f} />
  <circle cx="16.8" cy="8.6" r="2.5" /><path d="M17 13.9c2.3.2 3.9 2 3.9 4.6" />
</>)
export const IconPhoto = make(f => <>
  <rect x="3" y="4.5" width="18" height="15" rx="3.5" {...f} /><circle cx="8.8" cy="9.8" r="1.5" /><path d="M3.6 17.2l4.8-4.3 3.8 3.3 2.9-2.4 5.3 4.4" />
</>)
export const IconCheck = make(f => <><circle cx="12" cy="12" r="8.75" {...f} /><path d="M8.2 12.3l2.6 2.6 5-5.3" /></>)
export const IconCalendar = make(f => <>
  <rect x="3.5" y="5" width="17" height="15.5" rx="3.5" {...f} /><path d="M3.5 10h17M8 3v3.6M16 3v3.6" />
</>)
export const IconMegaphone = make(f => <>
  <path d="M4 10.2v3.6c0 .6.4 1 1 1h2.2l6.8 4V5.2L7.2 9.2H5c-.6 0-1 .4-1 1z" {...f} /><path d="M17.3 9.4a3.6 3.6 0 010 5.2M19.6 7.2a6.8 6.8 0 010 9.6" />
</>)
export const IconSparkles = make(f => <>
  <path d="M11 3.5l1.9 4.9 4.9 1.9-4.9 1.9L11 17.1l-1.9-4.9-4.9-1.9 4.9-1.9z" {...f} /><path d="M18 14.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" />
</>)
export const IconStar = make(f => <path d="M12 3.6l2.5 5.2 5.7.8-4.1 4 1 5.7L12 16.6l-5.1 2.7 1-5.7-4.1-4 5.7-.8z" {...f} />)
export const IconFunnel = make(f => <path d="M4 5.5h16l-6 7.2v5.6l-4 1.7v-7.3z" {...f} />)
export const IconTarget = make(f => <><circle cx="12" cy="12" r="8.75" {...f} /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1.3" fill="currentColor" /></>)
export const IconMoney = make(f => <>
  <circle cx="12" cy="12" r="8.75" {...f} />
  <path d="M14.6 9.3c-.4-1-1.4-1.6-2.6-1.6-1.5 0-2.6.8-2.6 1.9 0 1.3 1.1 1.7 2.6 2s2.7.8 2.7 2.1c0 1.2-1.2 2-2.7 2-1.3 0-2.3-.6-2.7-1.7M12 6.2v1.5M12 16v1.6" />
</>)
export const IconGear = make(f => <>
  <path d="M10.3 3.6h3.4l.5 2.3 1.6.9 2.2-.8 1.7 2.9-1.8 1.6v1.9l1.8 1.6-1.7 2.9-2.2-.8-1.6.9-.5 2.3h-3.4l-.5-2.3-1.6-.9-2.2.8-1.7-2.9 1.8-1.6v-1.9L4.3 8.9 6 6l2.2.8 1.6-.9z" {...f} /><circle cx="12" cy="12" r="2.6" />
</>)

export type NavIcon = typeof IconHome
