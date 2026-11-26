'use client'

import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useMemo, useState } from 'react'
import { addDays, cap, isDateOpen, nowIn } from '@/lib/dates'
import { platform, type Settings } from '@/lib/model'

const WEEKDAYS = ['L', 'M', 'M', 'J', 'V', 'S', 'D']

function pad(n: number) {
  return String(n).padStart(2, '0')
}

export function Calendar({
  value,
  onChange,
  settings,
}: {
  value: string | null
  onChange: (date: string) => void
  settings: Settings
}) {
  const today = useMemo(() => nowIn(settings.timeZone).date, [settings.timeZone])
  const [cursor, setCursor] = useState(() => {
    let start = value ?? today
    // Sin selección: abre en el mes del primer día con agenda disponible.
    for (let i = 0; !value && i < settings.horizonDays && !isDateOpen(start, settings); i++) start = addDays(today, i + 1)
    const [y, m] = start.split('-').map(Number)
    return { y, m }
  })

  const cells = useMemo(() => {
    const first = new Date(Date.UTC(cursor.y, cursor.m - 1, 1))
    const offset = (first.getUTCDay() + 6) % 7
    const daysInMonth = new Date(Date.UTC(cursor.y, cursor.m, 0)).getUTCDate()
    const out: (string | null)[] = Array(offset).fill(null)
    for (let d = 1; d <= daysInMonth; d++) out.push(`${cursor.y}-${pad(cursor.m)}-${pad(d)}`)
    return out
  }, [cursor])

  const monthLabel = cap(new Intl.DateTimeFormat(platform.locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(Date.UTC(cursor.y, cursor.m - 1, 15)),
  ).replace(' de ', ' '))

  const move = (delta: number) =>
    setCursor(({ y, m }) => {
      const d = new Date(Date.UTC(y, m - 1 + delta, 1))
      return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1 }
    })

  const [ty, tm] = today.split('-').map(Number)
  const canGoBack = cursor.y > ty || (cursor.y === ty && cursor.m > tm)

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <p className="text-[15px] font-semibold">{monthLabel}</p>
        <div className="flex gap-1">
          <button
            onClick={() => move(-1)}
            disabled={!canGoBack}
            className="grid size-9 place-items-center rounded-full transition hover:bg-mist disabled:opacity-30"
            aria-label="Mes anterior"
          >
            <ChevronLeft className="size-4" />
          </button>
          <button
            onClick={() => move(1)}
            className="grid size-9 place-items-center rounded-full transition hover:bg-mist"
            aria-label="Mes siguiente"
          >
            <ChevronRight className="size-4" />
          </button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {WEEKDAYS.map((d, i) => (
          <span key={i} className="pb-2 font-mono text-[11px] text-subtle">
            {d}
          </span>
        ))}
        {cells.map((date, i) => {
          if (!date) return <span key={`e${i}`} />
          const open = isDateOpen(date, settings)
          const selected = value === date
          const isToday = date === today
          return (
            <button
              key={date}
              disabled={!open}
              onClick={() => onChange(date)}
              className={`relative aspect-square rounded-2xl text-sm transition-all duration-200 ${
                selected
                  ? 'bg-ink font-semibold text-paper shadow-lg shadow-ink/20'
                  : open
                    ? 'bg-mist font-medium hover:bg-fog hover:ring-1 hover:ring-ink'
                    : 'text-subtle/60'
              }`}
            >
              {Number(date.slice(8))}
              {isToday && !selected && (
                <span className="absolute bottom-1.5 left-1/2 size-1 -translate-x-1/2 rounded-full bg-ink" />
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
