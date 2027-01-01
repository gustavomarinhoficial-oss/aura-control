'use client'

import { useId } from 'react'

// A corujinha do Otto: o rosto em "V" vem do símbolo da OWL. Pisca sozinha e balança quando está pensando.
export function OttoOwl({ size = 40, busy = false, className = '' }: { size?: number; busy?: boolean; className?: string }) {
  const id = useId().replace(/:/g, '')
  const g = (n: string) => `${n}-${id}`
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className={`otto-owl ${busy ? 'otto-owl-busy' : ''} ${className}`} aria-hidden="true">
      <defs>
        <radialGradient id={g('body')} cx="36%" cy="28%" r="78%">
          <stop offset="0%" stopColor="#5b5b66" />
          <stop offset="45%" stopColor="#26262d" />
          <stop offset="100%" stopColor="#0a0a0c" />
        </radialGradient>
        <linearGradient id={g('face')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#c9c9d2" />
        </linearGradient>
        <radialGradient id={g('iris')} cx="40%" cy="35%" r="70%">
          <stop offset="0%" stopColor="#fff3c4" />
          <stop offset="45%" stopColor="#e2b93f" />
          <stop offset="100%" stopColor="#8a6418" />
        </radialGradient>
        <linearGradient id={g('beak')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f6d77a" />
          <stop offset="100%" stopColor="#b8892b" />
        </linearGradient>
        <radialGradient id={g('shine')} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>
      </defs>

      <ellipse cx="50" cy="95" rx="26" ry="3.5" fill="#000" opacity="0.35" />
      <g className="otto-owl-body">
        {/* orelhinhas */}
        <path d="M24 30 L17 7 L39 21 Z" fill={`url(#${g('body')})`} />
        <path d="M76 30 L83 7 L61 21 Z" fill={`url(#${g('body')})`} />
        {/* corpo */}
        <path d="M50 11 C75 11 88 31 88 54 C88 78 72 93 50 93 C28 93 12 78 12 54 C12 31 25 11 50 11 Z" fill={`url(#${g('body')})`} />
        {/* asinhas */}
        <path d="M14 56 C10 68 16 82 26 86 C22 76 21 66 24 56 Z" fill="#0d0d10" opacity="0.85" />
        <path d="M86 56 C90 68 84 82 74 86 C78 76 79 66 76 56 Z" fill="#0d0d10" opacity="0.85" />
        {/* peitinho */}
        <g stroke="#3a3a44" strokeWidth="1.6" fill="none" strokeLinecap="round" opacity="0.9">
          <path d="M41 78 l3 3 l3 -3" /><path d="M53 78 l3 3 l3 -3" /><path d="M47 85 l3 3 l3 -3" />
        </g>
        {/* rosto em V (símbolo da OWL) */}
        <path d="M17 35 C28 45 41 42 50 57 C59 42 72 45 83 35 C86 52 77 66 64 67.5 C58 68.5 54 71 50 77 C46 71 42 68.5 36 67.5 C23 66 14 52 17 35 Z" fill={`url(#${g('face')})`} />
        {/* olhos */}
        <g className="otto-owl-eye">
          <circle cx="35.5" cy="51" r="9.5" fill={`url(#${g('iris')})`} />
          <circle cx="35.5" cy="51.5" r="5" fill="#0b0b0d" className="otto-owl-pupil" />
          <circle cx="32.6" cy="48.2" r="2.3" fill="#fff" />
          <circle cx="38" cy="54" r="1" fill="#fff" opacity="0.8" />
        </g>
        <g className="otto-owl-eye">
          <circle cx="64.5" cy="51" r="9.5" fill={`url(#${g('iris')})`} />
          <circle cx="64.5" cy="51.5" r="5" fill="#0b0b0d" className="otto-owl-pupil" />
          <circle cx="61.6" cy="48.2" r="2.3" fill="#fff" />
          <circle cx="67" cy="54" r="1" fill="#fff" opacity="0.8" />
        </g>
        {/* bico */}
        <path d="M46.2 61 Q50 59.6 53.8 61 L50 67.5 Z" fill={`url(#${g('beak')})`} />
        {/* brilho 3D */}
        <ellipse cx="34" cy="24" rx="16" ry="9" fill={`url(#${g('shine')})`} transform="rotate(-20 34 24)" />
      </g>
    </svg>
  )
}
