'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { CalendarClock, MapPin, Video } from 'lucide-react'
import { useRole } from '@/lib/hooks/useRole'
import { ROLE_NAME } from '@/lib/roles'
import type { Meeting } from '@/lib/supabase/types'

export function TodayMeetingsCard() {
  const role = useRole()
  const name = ROLE_NAME[role] || ''
  const [meetings, setMeetings] = useState<Meeting[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch('/api/meetings?today=true')
      .then(r => r.json())
      .then(d => setMeetings(Array.isArray(d) ? d : []))
      .finally(() => setLoading(false))
  }, [])

  const isOwner = role === 'gustavo' || role === 'admin'
  const mine = (isOwner ? meetings : meetings.filter(m => m.attendees?.some(a => a.name === name)))
    .filter(m => m.status !== 'cancelada')

  if (loading || mine.length === 0) return null

  return (
    <div className="bg-surface border border-line rounded-xl p-4 shadow-card">
      <Link href="/reunioes" className="flex items-center gap-2 mb-3 hover:opacity-80 transition-opacity">
        <CalendarClock size={14} className="text-ink" />
        <h2 className="text-sm font-medium">Reunião hoje</h2>
      </Link>
      <div className="space-y-2.5">
        {mine.map(m => (
          <Link key={m.id} href="/reunioes" className="flex items-center justify-between gap-3 text-sm hover:opacity-80 transition-opacity">
            <div className="min-w-0">
              <p className="font-medium truncate">{m.title}</p>
              {(m.location || m.clients?.name) && (
                <p className="text-xs text-muted-foreground truncate flex items-center gap-1 mt-0.5">
                  <MapPin size={10} />{[m.clients?.name, m.location].filter(Boolean).join(' · ')}
                </p>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {m.meeting_link && (
                <a
                  href={m.meeting_link} target="_blank" rel="noopener noreferrer"
                  onClick={e => e.stopPropagation()}
                  className="flex items-center gap-1 text-[11px] font-medium text-info bg-info/10 hover:bg-info/20 px-2 py-0.5 rounded-full"
                >
                  <Video size={10} /> Entrar
                </a>
              )}
              {m.start_time && <span className="text-xs text-ink font-medium">{m.start_time.slice(0, 5)}{m.end_time ? `–${m.end_time.slice(0, 5)}` : ''}</span>}
            </div>
          </Link>
        ))}
      </div>
    </div>
  )
}
