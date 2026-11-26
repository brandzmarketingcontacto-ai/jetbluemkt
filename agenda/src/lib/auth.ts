import 'server-only'
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { getUser, type User } from './db'
import { appSecret, superAdmin } from './env'

const SESSION_COOKIE = 'session'
const SESSION_DAYS = 30

function hmac(value: string) {
  return createHmac('sha256', appSecret()).update(value).digest('base64url')
}

function safeEqual(a: string, b: string) {
  const ba = Buffer.from(a)
  const bb = Buffer.from(b)
  return ba.length === bb.length && timingSafeEqual(ba, bb)
}

/* ───── Contraseñas (scrypt) ───── */

export function hashPassword(password: string) {
  const salt = randomBytes(16).toString('base64url')
  const hash = scryptSync(password, salt, 64).toString('base64url')
  return `scrypt$${salt}$${hash}`
}

export function verifyPassword(password: string, stored: string) {
  const [, salt, hash] = stored.split('$')
  if (!salt || !hash) return false
  return safeEqual(scryptSync(password, salt, 64).toString('base64url'), hash)
}

/* ───── Sesión del fotógrafo ───── */

export async function createSession(userId: string) {
  const exp = Date.now() + SESSION_DAYS * 864e5
  const jar = await cookies()
  jar.set(SESSION_COOKIE, `${userId}.${exp}.${hmac(`s|${userId}|${exp}`)}`, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_DAYS * 86400,
  })
}

export async function destroySession() {
  const jar = await cookies()
  jar.delete(SESSION_COOKIE)
}

export async function sessionUserId() {
  const jar = await cookies()
  const token = jar.get(SESSION_COOKIE)?.value
  if (!token) return null
  const [userId, exp, sig] = token.split('.')
  if (!userId || !exp || !sig || Number(exp) < Date.now()) return null
  return safeEqual(sig, hmac(`s|${userId}|${exp}`)) ? userId : null
}

export async function currentUser() {
  const id = await sessionUserId()
  const user = id ? await getUser(id) : null
  return user && !user.suspended ? user : null
}

export function isSuperAdmin(user: Pick<User, 'email'> | null | undefined) {
  return !!user && !!superAdmin().password && user.email.toLowerCase() === superAdmin().email
}

/** Páginas del panel de super admin. */
export async function requireSuperAdmin() {
  const user = await requireUser()
  if (!isSuperAdmin(user)) redirect('/admin')
  return user
}

/** Route handlers del super admin. */
export async function superOr403() {
  const user = await currentUser()
  if (isSuperAdmin(user)) return { user: user!, denied: null }
  return { user: null, denied: Response.json({ error: 'Solo super admin' }, { status: 403 }) }
}

/** Para páginas del panel: redirige a /entrar si no hay sesión. */
export async function requireUser() {
  const user = await currentUser()
  if (!user) redirect('/entrar')
  return user
}

/** Para route handlers: devuelve el usuario o una Response 401. */
export async function userOr401() {
  const user = await currentUser()
  if (user) return { user, denied: null }
  return { user: null, denied: Response.json({ error: 'No autorizado' }, { status: 401 }) }
}

/* ───── PIN opcional de galerías ───── */

export function hashPin(pin: string) {
  return hmac(`pin|${pin}`)
}

export const galleryCookieName = (slug: string) => `g_${slug}`

export function galleryAccessToken(slug: string, pinHash: string) {
  return hmac(`gallery|${slug}|${pinHash}`)
}

export async function hasGalleryAccess(slug: string, pinHash?: string) {
  if (!pinHash) return true
  const jar = await cookies()
  const token = jar.get(galleryCookieName(slug))?.value
  return !!token && safeEqual(token, galleryAccessToken(slug, pinHash))
}
