import 'server-only'
import { createHash } from 'node:crypto'
import { customAlphabet } from 'nanoid'
import type { PayMode, PublicProfile } from './model'
import { storage } from './storage'

/**
 * "Base de datos" sobre el mismo bucket: cada registro es un objeto JSON.
 *   db/users/{userId}.json                          → cuenta + perfil del fotógrafo
 *   db/handles/{handle}.json                        → índice link → userId
 *   db/emails/{sha256(email)}.json                  → índice correo → userId
 *   db/u/{userId}/bookings/{YYYY-MM-DD}/{id}.json   → reservas
 *   db/u/{userId}/galleries/{id}.json               → entregas
 *   db/slugs/{slug}.json                            → índice link de entrega → {userId, id}
 *   deliverables/{userId}/{galleryId}/...           → archivos
 */

const rid = customAlphabet('0123456789abcdefghijklmnopqrstuvwxyz', 10)
const slugId = customAlphabet('23456789abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ', 12)

const USER_RE = /^u[0-9a-z]{10}$/
const GALLERY_RE = /^g[0-9a-z]{10}$/

/* ─────────────────────────────── Usuarios ─────────────────────────────── */

export type User = PublicProfile & {
  email: string
  passwordHash: string
  createdAt: string
}

const userKey = (id: string) => `db/users/${id}.json`
const handleKey = (h: string) => `db/handles/${h}.json`
const emailKey = (email: string) => `db/emails/${createHash('sha256').update(email.toLowerCase()).digest('hex')}.json`

export const newUserId = () => `u${rid()}`

export async function getUser(id: string) {
  if (!USER_RE.test(id)) return null
  return storage().getJSON<User>(userKey(id))
}

export async function getUserByHandle(handle: string) {
  const ref = await storage().getJSON<{ id: string }>(handleKey(handle.toLowerCase()))
  return ref ? getUser(ref.id) : null
}

export async function getUserByEmail(email: string) {
  const ref = await storage().getJSON<{ id: string }>(emailKey(email))
  return ref ? getUser(ref.id) : null
}

export async function isHandleTaken(handle: string, exceptUserId?: string) {
  const ref = await storage().getJSON<{ id: string }>(handleKey(handle))
  return !!ref && ref.id !== exceptUserId
}

export async function createUser(user: User) {
  await storage().putJSON(userKey(user.id), user)
  await storage().putJSON(handleKey(user.handle), { id: user.id })
  await storage().putJSON(emailKey(user.email), { id: user.id })
}

export async function saveUser(user: User, previousHandle?: string) {
  await storage().putJSON(userKey(user.id), user)
  if (previousHandle && previousHandle !== user.handle) {
    await storage().putJSON(handleKey(user.handle), { id: user.id })
    await storage().delete(handleKey(previousHandle))
  }
}

export function toPublic(u: User): PublicProfile {
  const { email: _e, passwordHash: _p, createdAt: _c, ...pub } = u
  void _e
  void _p
  void _c
  return pub
}

/* ─────────────────────────────── Reservas ─────────────────────────────── */

/** confirmed = agendada sin pago en línea. */
export type BookingStatus = 'pending' | 'confirmed' | 'paid' | 'completed' | 'cancelled'

export type Booking = {
  id: string
  userId: string
  handle: string
  createdAt: string
  serviceId: string
  serviceName: string
  packageId: string
  packageName: string
  date: string
  time: string
  durationMin: number
  price: number
  currency: string
  payMode: PayMode
  amountDue: number
  amountPaid: number
  status: BookingStatus
  paymentRef?: string
  galleryId?: string
  client: { name: string; email: string; phone: string; notes?: string }
}

const bookingKey = (userId: string, date: string, id: string) => `db/u/${userId}/bookings/${date}/${id}.json`

/** El id contiene dueño y fecha para poder ubicarlo sin índices: {userId}-{YYYYMMDD}-{rand}. */
export function newBookingId(userId: string, date: string) {
  return `${userId}-${date.replaceAll('-', '')}-${rid()}`
}

function parseBookingId(id: string) {
  const m = /^(u[0-9a-z]{10})-(\d{4})(\d{2})(\d{2})-[0-9a-z]{10}$/.exec(id)
  return m ? { userId: m[1], date: `${m[2]}-${m[3]}-${m[4]}` } : null
}

export async function saveBooking(b: Booking) {
  await storage().putJSON(bookingKey(b.userId, b.date, b.id), b)
}

export async function getBooking(id: string) {
  const p = parseBookingId(id)
  if (!p) return null
  return storage().getJSON<Booking>(bookingKey(p.userId, p.date, id))
}

export async function updateBooking(id: string, patch: Partial<Booking>) {
  const current = await getBooking(id)
  if (!current) return null
  const next = { ...current, ...patch, id: current.id, userId: current.userId, date: current.date }
  await saveBooking(next)
  return next
}

export async function listBookingsOn(userId: string, date: string) {
  const keys = await storage().list(`db/u/${userId}/bookings/${date}/`)
  const items = await Promise.all(keys.map((k) => storage().getJSON<Booking>(k)))
  return items.filter((b): b is Booking => !!b)
}

export async function listBookings(userId: string) {
  const keys = (await storage().list(`db/u/${userId}/bookings/`)).filter((k) => k.endsWith('.json'))
  const items = await Promise.all(keys.map((k) => storage().getJSON<Booking>(k)))
  return items
    .filter((b): b is Booking => !!b)
    .sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`))
}

export function blocksCalendar(b: Booking, holdMinutes: number) {
  if (b.status === 'paid' || b.status === 'confirmed' || b.status === 'completed') return true
  if (b.status === 'pending') return Date.now() - new Date(b.createdAt).getTime() < holdMinutes * 60_000
  return false
}

/* ─────────────────────────────── Entregas ─────────────────────────────── */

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
  userId: string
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

const galleryKey = (userId: string, id: string) => `db/u/${userId}/galleries/${id}.json`
const slugKey = (slug: string) => `db/slugs/${slug}.json`

export const newFileId = () => rid()

export async function createGallery(
  userId: string,
  input: { title: string; clientName: string; clientEmail?: string; bookingId?: string; message?: string },
) {
  const now = new Date().toISOString()
  const gallery: Gallery = {
    id: `g${rid()}`,
    userId,
    slug: slugId(),
    ...input,
    published: true,
    allowDownload: true,
    createdAt: now,
    updatedAt: now,
    files: [],
  }
  await storage().putJSON(galleryKey(userId, gallery.id), gallery)
  await storage().putJSON(slugKey(gallery.slug), { userId, id: gallery.id })
  return gallery
}

export async function getGallery(userId: string, id: string) {
  if (!USER_RE.test(userId) || !GALLERY_RE.test(id)) return null
  return storage().getJSON<Gallery>(galleryKey(userId, id))
}

export async function getGalleryBySlug(slug: string) {
  if (!/^[0-9A-Za-z]{12}$/.test(slug)) return null
  const ref = await storage().getJSON<{ userId: string; id: string }>(slugKey(slug))
  return ref ? getGallery(ref.userId, ref.id) : null
}

export async function saveGallery(g: Gallery) {
  g.updatedAt = new Date().toISOString()
  await storage().putJSON(galleryKey(g.userId, g.id), g)
  return g
}

export async function listGalleries(userId: string) {
  const keys = await storage().list(`db/u/${userId}/galleries/`)
  const items = await Promise.all(keys.map((k) => storage().getJSON<Gallery>(k)))
  return items.filter((g): g is Gallery => !!g).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export async function deleteGallery(g: Gallery) {
  await storage().deletePrefix(`deliverables/${g.userId}/${g.id}/`)
  await storage().delete(slugKey(g.slug))
  await storage().delete(galleryKey(g.userId, g.id))
}

export const galleryPrefix = (g: Pick<Gallery, 'userId' | 'id'>) => `deliverables/${g.userId}/${g.id}/`

export function deliverableKey(g: Pick<Gallery, 'userId' | 'id'>, fileId: string, name: string) {
  const safe = name.normalize('NFKD').replace(/[^\w.-]+/g, '-').replace(/-+/g, '-').slice(-80)
  return `${galleryPrefix(g)}${fileId}-${safe}`
}

export function thumbKeyFor(g: Pick<Gallery, 'userId' | 'id'>, fileId: string) {
  return `${galleryPrefix(g)}thumbs/${fileId}.webp`
}
