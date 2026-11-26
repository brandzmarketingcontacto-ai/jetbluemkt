import 'server-only'
import { blocksCalendar, listBookingsOn, type User } from './db'
import { absMinutes, isDateOpen, nowIn, toHHMM, toMin, weekday } from './dates'

/** Horarios de inicio disponibles para un fotógrafo, fecha y duración. */
export async function availableSlots(user: User, date: string, durationMin: number) {
  const s = user.settings
  if (!isDateOpen(date, s)) return []
  const hours = s.hours[weekday(date)]
  if (!hours) return []
  const [open, close] = hours.map(toMin)

  const busy = (await listBookingsOn(user.id, date))
    .filter((b) => blocksCalendar(b, s.holdMinutes))
    .map((b) => {
      const start = toMin(b.time)
      return [start - s.bufferMin, start + b.durationMin + s.bufferMin] as const
    })

  const now = nowIn(s.timeZone)
  const earliest = absMinutes(now.date, now.minutes) + s.minLeadHours * 60

  const slots: string[] = []
  for (let start = open; start + durationMin <= close; start += s.slotStepMin) {
    const end = start + durationMin
    if (absMinutes(date, start) < earliest) continue
    if (busy.some(([bs, be]) => start < be && end > bs)) continue
    slots.push(toHHMM(start))
  }
  return slots
}
