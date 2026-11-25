import { studio } from './studio'

/** Utilidades de fecha que funcionan en cliente y servidor (todas en la zona horaria del estudio). */

export const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

export const toHHMM = (min: number) =>
  `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`

/** Fecha y minutos actuales en la zona horaria del estudio. */
export function studioNow() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: studio.timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date())
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00'
  return { date: `${get('year')}-${get('month')}-${get('day')}`, minutes: Number(get('hour')) * 60 + Number(get('minute')) }
}

export function addDays(date: string, days: number) {
  const d = new Date(`${date}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

export function weekday(date: string) {
  return new Date(`${date}T12:00:00Z`).getUTCDay()
}

/** Minutos absolutos desde una época arbitraria, para comparar fecha+hora del estudio. */
export function absMinutes(date: string, minutes: number) {
  return Math.round(new Date(`${date}T00:00:00Z`).getTime() / 60000) + minutes
}

export function isDateOpen(date: string) {
  const now = studioNow()
  if (date < now.date || date > addDays(now.date, studio.horizonDays)) return false
  if (studio.blockedDates.includes(date)) return false
  return !!studio.hours[weekday(date)]
}

export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export function formatDateLong(date: string) {
  return cap(new Intl.DateTimeFormat(studio.locale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(new Date(`${date}T12:00:00Z`)))
}

export function formatDateShort(date: string) {
  return new Intl.DateTimeFormat(studio.locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${date}T12:00:00Z`))
}

export function formatTime(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number)
  return new Intl.DateTimeFormat(studio.locale, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(
    new Date(Date.UTC(2000, 0, 1, h, m)),
  )
}
