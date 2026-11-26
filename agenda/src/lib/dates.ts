import { platform, type Settings } from './model'

/** Utilidades de fecha para cliente y servidor, en la zona horaria de cada fotógrafo. */

export const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

export const toHHMM = (min: number) =>
  `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`

export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** Fecha y minutos actuales en una zona horaria. */
export function nowIn(timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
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

export function absMinutes(date: string, minutes: number) {
  return Math.round(new Date(`${date}T00:00:00Z`).getTime() / 60000) + minutes
}

export function isDateOpen(date: string, s: Settings) {
  const now = nowIn(s.timeZone)
  if (date < now.date || date > addDays(now.date, s.horizonDays)) return false
  if (s.blockedDates.includes(date)) return false
  return !!s.hours[weekday(date)]
}

export function formatDateLong(date: string) {
  return cap(
    new Intl.DateTimeFormat(platform.locale, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(
      new Date(`${date}T12:00:00Z`),
    ),
  )
}

export function formatDateShort(date: string) {
  return new Intl.DateTimeFormat(platform.locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${date}T12:00:00Z`),
  )
}

export function formatTime(hhmm: string) {
  const [h, m] = hhmm.split(':').map(Number)
  return new Intl.DateTimeFormat(platform.locale, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(
    new Date(Date.UTC(2000, 0, 1, h, m)),
  )
}
