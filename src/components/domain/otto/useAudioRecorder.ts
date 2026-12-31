'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

function pickMimeType() {
  const options = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']
  return options.find(t => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t)) ?? ''
}

// Grava a voz no navegador (funciona no Chrome, Safari e iPhone) e devolve o arquivo de áudio.
export function useAudioRecorder(onDone: (audio: Blob) => void) {
  const [recording, setRecording] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [level, setLevel] = useState(0)
  const [error, setError] = useState('')
  const rec = useRef<MediaRecorder | null>(null)
  const chunks = useRef<Blob[]>([])
  const cancelled = useRef(false)
  const stream = useRef<MediaStream | null>(null)
  const timer = useRef<ReturnType<typeof setInterval> | null>(null)
  const raf = useRef<number | null>(null)
  const ctx = useRef<AudioContext | null>(null)

  const cleanup = useCallback(() => {
    if (timer.current) clearInterval(timer.current)
    if (raf.current) cancelAnimationFrame(raf.current)
    stream.current?.getTracks().forEach(t => t.stop())
    ctx.current?.close().catch(() => null)
    stream.current = null
    ctx.current = null
    setRecording(false)
    setLevel(0)
  }, [])

  useEffect(() => cleanup, [cleanup])

  const start = useCallback(async () => {
    setError('')
    if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setError('Este navegador não grava áudio. Tente pelo Chrome ou Safari atualizado.')
      return
    }
    try {
      const media = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
      stream.current = media
      const mimeType = pickMimeType()
      const r = new MediaRecorder(media, mimeType ? { mimeType } : undefined)
      chunks.current = []
      cancelled.current = false
      r.ondataavailable = e => { if (e.data.size) chunks.current.push(e.data) }
      r.onstop = () => {
        const blob = new Blob(chunks.current, { type: r.mimeType || mimeType || 'audio/webm' })
        cleanup()
        if (!cancelled.current && blob.size > 0) onDone(blob)
      }
      r.start(250)
      rec.current = r
      setSeconds(0)
      setRecording(true)
      timer.current = setInterval(() => setSeconds(s => {
        if (s + 1 >= 180) rec.current?.stop() // até 3 minutos por áudio
        return s + 1
      }), 1000)
      // nível do microfone, para a animação
      try {
        const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
        const ac = new AC()
        ctx.current = ac
        const analyser = ac.createAnalyser()
        analyser.fftSize = 256
        ac.createMediaStreamSource(media).connect(analyser)
        const data = new Uint8Array(analyser.frequencyBinCount)
        const tick = () => {
          analyser.getByteFrequencyData(data)
          let sum = 0
          for (const v of data) sum += v
          setLevel(Math.min(1, sum / data.length / 90))
          raf.current = requestAnimationFrame(tick)
        }
        tick()
      } catch { /* sem animação, tudo bem */ }
    } catch {
      cleanup()
      setError('Não consegui acessar o microfone. Libere a permissão no navegador.')
    }
  }, [cleanup, onDone])

  const stop = useCallback(() => { if (rec.current?.state === 'recording') rec.current.stop() }, [])
  const cancel = useCallback(() => { cancelled.current = true; stop() }, [stop])

  return { recording, seconds, level, error, setError, start, stop, cancel }
}
