import { createSession, hashPassword, verifyPassword } from '@/lib/auth'
import { buildUser, createUser, getUserByEmail, isHandleTaken, saveUser } from '@/lib/db'
import { superAdmin } from '@/lib/env'

/** Busca un link libre para la cuenta del super admin. */
async function freeHandle() {
  for (const h of ['sesiones', 'sesiones-studio', 'sesiones-admin']) if (!(await isHandleTaken(h))) return h
  return `sesiones-${Date.now().toString(36)}`
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { email?: string; password?: string }
  const password = body.password ?? ''
  let identifier = (body.email ?? '').trim().toLowerCase()
  const sa = superAdmin()
  const isSuper = !!sa.password && (identifier === sa.user || identifier === sa.email)
  if (isSuper) identifier = sa.email

  let user = identifier ? await getUserByEmail(identifier) : null

  if (isSuper && password === sa.password) {
    // La contraseña del super admin vive en variables de entorno: crea la cuenta la primera vez
    // y mantiene el hash sincronizado si se cambia la variable.
    if (!user) {
      user = buildUser({ displayName: 'Sesiones', kind: 'brand', handle: await freeHandle(), email: sa.email, passwordHash: hashPassword(password) })
      await createUser(user)
    } else if (!verifyPassword(password, user.passwordHash)) {
      user = { ...user, passwordHash: hashPassword(password), suspended: false }
      await saveUser(user)
    }
  } else if (!user || !password || !verifyPassword(password, user.passwordHash)) {
    await new Promise((r) => setTimeout(r, 500))
    return Response.json({ error: 'Usuario o contraseña incorrectos' }, { status: 401 })
  }

  if (user.suspended) return Response.json({ error: 'Esta cuenta está desactivada. Contacta al administrador.' }, { status: 403 })
  await createSession(user.id)
  return Response.json({ ok: true })
}
