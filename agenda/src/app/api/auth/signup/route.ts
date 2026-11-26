import { z } from 'zod'
import { createSession, hashPassword } from '@/lib/auth'
import { createUser, getUserByEmail, isHandleTaken, newUserId, type User } from '@/lib/db'
import { defaultServices, defaultSettings, HANDLE_RE, RESERVED_HANDLES } from '@/lib/model'

const schema = z.object({
  displayName: z.string().trim().min(2).max(80),
  kind: z.enum(['personal', 'brand']),
  handle: z.string().trim().toLowerCase(),
  email: z.email().max(200),
  password: z.string().min(8).max(200),
})

export async function POST(req: Request) {
  const parsed = schema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return Response.json({ error: 'Revisa los datos. La contraseña debe tener al menos 8 caracteres.' }, { status: 400 })
  const input = parsed.data
  const email = input.email.toLowerCase()

  if (!HANDLE_RE.test(input.handle) || RESERVED_HANDLES.has(input.handle)) {
    return Response.json({ error: 'Ese link no es válido. Usa 3–30 letras, números o guiones.' }, { status: 400 })
  }
  if (await isHandleTaken(input.handle)) return Response.json({ error: 'Ese link ya está en uso.' }, { status: 409 })
  if (await getUserByEmail(email)) return Response.json({ error: 'Ya existe una cuenta con ese correo.' }, { status: 409 })

  const user: User = {
    id: newUserId(),
    handle: input.handle,
    displayName: input.displayName,
    kind: input.kind,
    bio: '',
    city: '',
    contactEmail: email,
    phone: '',
    instagram: '',
    whatsapp: '',
    links: [],
    settings: defaultSettings(),
    services: defaultServices(),
    email,
    passwordHash: hashPassword(input.password),
    createdAt: new Date().toISOString(),
  }
  await createUser(user)
  await createSession(user.id)
  return Response.json({ ok: true })
}
