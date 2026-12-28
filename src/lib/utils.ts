import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** Cor com transparência (ex.: alpha('#22c55e', '22')). Funciona com cores fixas e com as
 *  cores do tema (var(--ink)), que mudam entre claro e escuro. */
export function alpha(color: string, hex: string) {
  const pct = Math.round((parseInt(hex, 16) / 255) * 1000) / 10
  return `color-mix(in srgb, ${color} ${pct}%, transparent)`
}
