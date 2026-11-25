import 'server-only'
import { customAlphabet } from 'nanoid'
import { storage } from './storage'
import { studio } from './studio'

/**
 * "Base de datos" sobre el mismo bucket: cada registro es un objeto JSON.
 *   db/bookings/{YYYY-MM-DD}/{id}.json   → reservas, agrupadas por fecha
 *   db/galleries/{id}.json               → entregas
 *   db/slugs/{slug}.json                 → índice slug → id de entrega
 *   deliverables/{galleryId}/...         → archivos de cada entrega
 */

const id = customAlphabet('0123456789abcdefghijklmnopqrstuvwxyz', 10)
const slugId = customAlphabet('23456789abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ', 12)

export type BookingStatus = 'pending' | 'paid' | 'completed' | 'cancelled'

export type Booking = {
  id: string
  createdAt: string
  serviceId: string
  serviceName: string
  packageId: string
  packageName: string
  date: string
  time: string
  durationMin: number
  price: number
  payMode: 'deposit' | 'full'
  amountDue: number
  amountPaid: number
  status: BookingStatus
  paymentRef?: string
  galleryId?: string
  client: { name: string; email: string; phone: string; notes?: string }
}

export type FileItem = {
  id: string
  key: string
  thumbKey?: string
  name: string
  type: 'image' | 'video' | 'other'
  mime: string
  size: number
  width?: number
  height?: number
  duration?: number
  uploadedAt: string
}

export type Gallery = {
  id: string
  slug: string
  title: string
  clientName: string
  clientEmail?: string
  message?: string
  bookingId?: string
  pinHash?: string
  published: boolean
  allowDownload: boolean
  coverId?: string
  createdAt: string
  updatedAt: string
  files: FileItem[]
}

const bookingKey = (date: string, bookingId: string) => `db/bookings/${date}/${bookingId}.json`
const galleryKey = (galleryId: string) => `db/galleries/${galleryId}.json`
const slugKey = (slug: string) => `db/slugs/${slug}.json`

/* ─────────────────────────────── Reservas ─────────────────────────────── */

export function newBookingId(date: string) {
  return `bk${date.replaceAll('-', '')}${id()}`
}

function dateFromBookingId(bookingId: string) {
  const m = /^bk(\d{4})(\d{2})(\d{2})[0-9a-z]{10}$/.exec(bookingId)
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null
}

export async function saveBooking(b: Booking) {
  await storage().putJSON(bookingKey(b.date, b.id), b)
}

export async function getBooking(bookingId: string) {
  const date = dateFromBookingId(bookingId)
  if (!date) return null
  return storage().getJSON<Booking>(bookingKey(date, bookingId))
}

export async function updateBooking(bookingId: string, patch: Partial<Booking>) {
  const current = await getBooking(bookingId)
  if (!current) return null
  const next = { ...current, ...patch, id: current.id, date: current.date }
  await saveBooking(next)
  return next
}

export async function listBookingsOn(date: string) {
  const keys = await storage().list(`db/bookings/${date}/`)
  const items = await Promise.all(keys.map((k) => storage().getJSON<Booking>(k)))
  return items.filter((b): b is Booking => !!b)
}

export async function listAllBookings() {
  const keys = (await storage().list('db/bookings/')).filter((k) => k.endsWith('.json'))
  const items = await Promise.all(keys.map((k) => storage().getJSON<Booking>(k)))
  return items
    .filter((b): b is Booking => !!b)
    .sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`))
}

/** Una reserva bloquea agenda si está pagada/completada o pendiente dentro del tiempo de retención. */
export function blocksCalendar(b: Booking) {
  if (b.status === 'paid' || b.status === 'completed') return true
  if (b.status === 'pending') {
    return Date.now() - new Date(b.createdAt).getTime() < studio.holdMinutes * 60_000
  }
  return false
}

/* ─────────────────────────────── Entregas ─────────────────────────────── */

export function newFileId() {
  return id()
}

export async function createGallery(input: {
  title: string
  clientName: string
  clientEmail?: string
  bookingId?: string
  message?: string
}) {
  const now = new Date().toISOString()
  const gallery: Gallery = {
    id: `g${id()}`,
    slug: slugId(),
    title: input.title,
    clientName: input.clientName,
    clientEmail: input.clientEmail,
    bookingId: input.bookingId,
    message: input.message,
    published: true,
    allowDownload: true,
    createdAt: now,
    updatedAt: now,
    files: [],
  }
  await storage().putJSON(galleryKey(gallery.id), gallery)
  await storage().putJSON(slugKey(gallery.slug), { id: gallery.id })
  return gallery
}

export async function getGallery(galleryId: string) {
  if (!/^g[0-9a-z]{10}$/.test(galleryId)) return null
  return storage().getJSON<Gallery>(galleryKey(galleryId))
}

export async function getGalleryBySlug(slug: string) {
  if (!/^[0-9A-Za-z]{12}$/.test(slug)) return null
  const ref = await storage().getJSON<{ id: string }>(slugKey(slug))
  return ref ? getGallery(ref.id) : null
}

export async function saveGallery(g: Gallery) {
  g.updatedAt = new Date().toISOString()
  await storage().putJSON(galleryKey(g.id), g)
  return g
}

export async function listGalleries() {
  const keys = await storage().list('db/galleries/')
  const items = await Promise.all(keys.map((k) => storage().getJSON<Gallery>(k)))
  return items
    .filter((g): g is Gallery => !!g)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export async function deleteGallery(g: Gallery) {
  await storage().deletePrefix(`deliverables/${g.id}/`)
  await storage().delete(slugKey(g.slug))
  await storage().delete(galleryKey(g.id))
}

export function deliverableKey(galleryId: string, fileId: string, name: string) {
  const safe = name
    .normalize('NFKD')
    .replace(/[^\w.-]+/g, '-')
    .replace(/-+/g, '-')
    .slice(-80)
  return `deliverables/${galleryId}/${fileId}-${safe}`
}

export function thumbKeyFor(galleryId: string, fileId: string) {
  return `deliverables/${galleryId}/thumbs/${fileId}.webp`
}
