import 'server-only'
import { customAlphabet } from 'nanoid'
import { defaultServices, defaultSettings, type PayMode, type PublicProfile } from './model'
import { repo } from './repo'
import { storage } from './storage'

/**
 * Modelo de datos y operaciones. La persistencia la resuelve `repo()`:
 * MySQL (producción en Hostinger) o JSON en el bucket (demo local).
 * Los archivos entregables viven en el bucket: deliverables/{userId}/{galleryId}/…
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
  /** Cuenta desactivada por el super admin: no entra y su página no se muestra. */
  suspended?: boolean
}

export const newUserId = () => `u${rid()}`

/** Completa campos agregados en versiones posteriores. */
function normalizeUser(u: User | null): User | null {
  if (!u) return null
  return { ...u, whatsapp: u.whatsapp ?? '', links: u.links ?? [] }
}

export async function getUser(id: string) {
  if (!USER_RE.test(id)) return null
  return normalizeUser(await repo().getUser<User>(id))
}

export async function getUserByHandle(handle: string) {
  const id = await repo().userIdByHandle(handle.toLowerCase())
  const user = id ? await getUser(id) : null
  return user && !user.suspended ? user : null
}

export async function listUsers() {
  return (await repo().listUsers<User>()).map((u) => normalizeUser(u)!)
}

export function countsByUser() {
  return repo().countsByUser()
}

/** Crea el objeto de una cuenta nueva con perfil y configuración por defecto. */
export function buildUser(input: { displayName: string; kind: 'personal' | 'brand'; handle: string; email: string; passwordHash: string }): User {
  return {
    id: newUserId(),
    handle: input.handle,
    displayName: input.displayName,
    kind: input.kind,
    bio: '',
    city: '',
    contactEmail: input.email.includes('@') ? input.email : '',
    phone: '',
    instagram: '',
    whatsapp: '',
    links: [],
    settings: defaultSettings(),
    services: defaultServices(),
    email: input.email.toLowerCase(),
    passwordHash: input.passwordHash,
    createdAt: new Date().toISOString(),
  }
}

export async function getUserByEmail(email: string) {
  const id = await repo().userIdByEmail(email.toLowerCase())
  return id ? getUser(id) : null
}

export async function isHandleTaken(handle: string, exceptUserId?: string) {
  const id = await repo().userIdByHandle(handle)
  return !!id && id !== exceptUserId
}

export async function createUser(user: User) {
  await repo().insertUser(user)
}

export async function saveUser(user: User, previousHandle?: string) {
  await repo().updateUser(user, previousHandle)
}

export function toPublic(u: User): PublicProfile {
  const { email: _e, passwordHash: _p, createdAt: _c, suspended: _s, ...pub } = u
  void _e
  void _p
  void _c
  void _s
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

/** El id contiene dueño y fecha: {userId}-{YYYYMMDD}-{rand}. */
export function newBookingId(userId: string, date: string) {
  return `${userId}-${date.replaceAll('-', '')}-${rid()}`
}

function parseBookingId(id: string) {
  const m = /^(u[0-9a-z]{10})-(\d{4})(\d{2})(\d{2})-[0-9a-z]{10}$/.exec(id)
  return m ? { userId: m[1], date: `${m[2]}-${m[3]}-${m[4]}` } : null
}

export async function saveBooking(b: Booking) {
  await repo().putBooking(b)
}

export async function getBooking(id: string) {
  const p = parseBookingId(id)
  if (!p) return null
  return repo().getBooking<Booking>(id, p.userId, p.date)
}

export async function updateBooking(id: string, patch: Partial<Booking>) {
  const current = await getBooking(id)
  if (!current) return null
  const next = { ...current, ...patch, id: current.id, userId: current.userId, date: current.date }
  await saveBooking(next)
  return next
}

export function listBookingsOn(userId: string, date: string) {
  return repo().listBookings<Booking>(userId, date)
}

export async function listBookings(userId: string) {
  const items = await repo().listBookings<Booking>(userId)
  return items.sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`))
}

export function blocksCalendar(b: Booking, holdMinutes: number) {
  if (b.status === 'paid' || b.status === 'confirmed' || b.status === 'completed') return true
  if (b.status === 'pending') return Date.now() - new Date(b.createdAt).getTime() < holdMinutes * 60_000
  return false
}

/** Serializa la creación de reservas por fotógrafo para evitar dobles reservas. */
export function withUserLock<T>(userId: string, fn: () => Promise<T>) {
  return repo().withLock(`bookings:${userId}`, fn)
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
  await repo().putGallery(gallery)
  return gallery
}

export async function getGallery(userId: string, id: string) {
  if (!USER_RE.test(userId) || !GALLERY_RE.test(id)) return null
  return repo().getGallery<Gallery>(userId, id)
}

export async function getGalleryBySlug(slug: string) {
  if (!/^[0-9A-Za-z]{12}$/.test(slug)) return null
  const ref = await repo().galleryBySlug(slug)
  return ref ? getGallery(ref.userId, ref.id) : null
}

export async function saveGallery(g: Gallery) {
  g.updatedAt = new Date().toISOString()
  await repo().putGallery(g)
  return g
}

export function listGalleries(userId: string) {
  return repo().listGalleries<Gallery>(userId)
}

export async function deleteGallery(g: Gallery) {
  await storage().deletePrefix(galleryPrefix(g))
  await repo().deleteGallery(g)
}

export const galleryPrefix = (g: Pick<Gallery, 'userId' | 'id'>) => `deliverables/${g.userId}/${g.id}/`

export function deliverableKey(g: Pick<Gallery, 'userId' | 'id'>, fileId: string, name: string) {
  const safe = name.normalize('NFKD').replace(/[^\w.-]+/g, '-').replace(/-+/g, '-').slice(-80)
  return `${galleryPrefix(g)}${fileId}-${safe}`
}

export function thumbKeyFor(g: Pick<Gallery, 'userId' | 'id'>, fileId: string) {
  return `${galleryPrefix(g)}thumbs/${fileId}.webp`
}

/** Imágenes del perfil (foto y portada). */
export function profileImageKey(userId: string, kind: 'avatar' | 'cover') {
  return `profiles/${userId}/${kind}-${rid()}.webp`
}
