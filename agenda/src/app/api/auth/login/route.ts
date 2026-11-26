import { createSession, verifyPassword } from '@/lib/auth'
import { getUserByEmail } from '@/lib/db'

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { email?: string; password?: string }
  const user = body.email ? await getUserByEmail(body.email.trim()) : null
  if (!user || !body.password || !verifyPassword(body.password, user.passwordHash)) {
    await new Promise((r) => setTimeout(r, 500))
    return Response.json({ error: 'Correo o contraseña incorrectos' }, { status: 401 })
  }
  await createSession(user.id)
  return Response.json({ ok: true })
}
