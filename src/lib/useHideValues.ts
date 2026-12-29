'use client'

import { useCallback, useEffect, useState } from 'react'
import { setValuesHidden } from '@/lib/utils/format'

// Olhinho de "ocultar valores": vale para Dashboard e Financeiro juntos.
// Liga data-hide="1" no <html>; o CSS borra os cards marcados com data-private.
const KEY = 'aura_hideNums'
const EVT = 'aura-hide-values'

function apply(v: boolean) {
  setValuesHidden(v)
  if (v) document.documentElement.dataset.hide = '1'
  else delete document.documentElement.dataset.hide
}

export function useHideValues(): [boolean, () => void] {
  const [hide, setHide] = useState(false)
  useEffect(() => {
    const read = () => { const v = localStorage.getItem(KEY) === '1'; setHide(v); apply(v) }
    read()
    window.addEventListener(EVT, read)
    return () => window.removeEventListener(EVT, read)
  }, [])
  const toggle = useCallback(() => {
    const next = localStorage.getItem(KEY) !== '1'
    localStorage.setItem(KEY, next ? '1' : '0')
    window.dispatchEvent(new Event(EVT))
  }, [])
  return [hide, toggle]
}
