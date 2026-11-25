import 'server-only'
import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { adminPassword, appSecret } from './env'

const ADMIN_COOKIE = 'admin_session'
const SESSION_DAYS = 14

function hmac(value: string) {
  return createHmac('sha256', appSecret()).update(value).digest('base64url')
}

function safeEqual(a: string, b: string) {
  const ba = Buffer.from(a)
  const bb = Buffer.from(b)
  return ba.length === bb.length && timingSafeEqual(ba, bb)
}

export function checkPassword(input: string) {
  // Compara hashes para que la longitud no filtre información.
  const a = createHash('sha256').update(input).digest('hex')
  const b = createHash('sha256').update(adminPassword()).digest('hex')
  return safeEqual(a, b)
}

export async function createAdminSession() {
  const exp = Date.now() + SESSION_DAYS * 864e5
  const token = `${exp}.${hmac(`admin|${exp}`)}`
  const jar = await cookies()
  jar.set(ADMIN_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_DAYS * 86400,
  })
}

export async function destroyAdminSession() {
  const jar = await cookies()
  jar.delete(ADMIN_COOKIE)
}

export async function isAdmin() {
  const jar = await cookies()
  const token = jar.get(ADMIN_COOKIE)?.value
  if (!token) return false
  const [exp, sig] = token.split('.')
  if (!exp || !sig || Number(exp) < Date.now()) return false
  return safeEqual(sig, hmac(`admin|${exp}`))
}

export async function requireAdminPage() {
  if (!(await isAdmin())) redirect('/admin/login')
}

/** Para route handlers: devuelve una Response 401 si no hay sesión. */
export async function adminGuard() {
  if (await isAdmin()) return null
  return Response.json({ error: 'No autorizado' }, { status: 401 })
}

/* ───── PIN opcional de galerías ───── */

export function hashPin(pin: string) {
  return createHmac('sha256', appSecret()).update(`pin|${pin}`).digest('base64url')
}

export function galleryCookieName(slug: string) {
  return `g_${slug}`
}

export function galleryAccessToken(slug: string, pinHash: string) {
  return hmac(`gallery|${slug}|${pinHash}`)
}

export async function hasGalleryAccess(slug: string, pinHash?: string) {
  if (!pinHash) return true
  const jar = await cookies()
  const token = jar.get(galleryCookieName(slug))?.value
  return !!token && safeEqual(token, galleryAccessToken(slug, pinHash))
}
