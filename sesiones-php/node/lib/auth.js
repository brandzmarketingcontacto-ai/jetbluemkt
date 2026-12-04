/** Sesión y permisos (current_user, require_user, super admin). */
import { config, ctx, fail, regenerateSession, rid, startSession } from './core.js'
import { getUser, planInfo } from './data.js'

export async function currentUser() {
  const c = ctx()
  if (c.userLoaded) return c.user
  const s = await startSession()
  const u = s.uid ? await getUser(s.uid) : null
  c.user = u && !u.suspended ? u : null
  c.userLoaded = true
  return c.user
}

export async function requireUser() {
  const u = await currentUser()
  if (!u) fail('No autorizado', 401)
  return u
}

export const sa = () => config().superadmin ?? {}

export const isSuper = (u) => !!(u && sa().password && String(u.email).toLowerCase() === String(sa().email ?? '').toLowerCase())

/** Plan efectivo: el super admin no tiene límites. */
export function planFor(u) {
  if (isSuper(u)) return { id: 'super', name: 'Super admin', storageGb: 1000000, until: null, daysLeft: null, expired: false, trial: false, free: false, maxGalleries: null, endedFrom: null }
  return planInfo(u)
}

export async function requireSuper() {
  const u = await currentUser()
  if (!isSuper(u)) fail('Solo super admin', 403)
  return u
}

export async function loginAs(u) {
  await regenerateSession()
  ctx().session = { ...ctx().session, uid: u.id }
  ctx().user = u
  ctx().userLoaded = true
}

export const tempPassword = () => rid(12, 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789')
