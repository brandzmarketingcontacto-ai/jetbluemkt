import 'server-only'
import { blocksCalendar, listBookingsOn } from './db'
import { absMinutes, isDateOpen, studioNow, toHHMM, toMin, weekday } from './dates'
import { studio } from './studio'

/** Horarios de inicio disponibles para una fecha y duración. */
export async function availableSlots(date: string, durationMin: number) {
  if (!isDateOpen(date)) return []
  const hours = studio.hours[weekday(date)]
  if (!hours) return []
  const [open, close] = hours.map(toMin)

  const busy = (await listBookingsOn(date)).filter(blocksCalendar).map((b) => {
    const start = toMin(b.time)
    return [start - studio.bufferMin, start + b.durationMin + studio.bufferMin] as const
  })

  const now = studioNow()
  const earliest = absMinutes(now.date, now.minutes) + studio.minLeadHours * 60

  const slots: string[] = []
  for (let start = open; start + durationMin <= close; start += studio.slotStepMin) {
    const end = start + durationMin
    if (absMinutes(date, start) < earliest) continue
    if (busy.some(([bs, be]) => start < be && end > bs)) continue
    slots.push(toHHMM(start))
  }
  return slots
}
