import { z } from 'zod'
import { hashPassword, superOr403 } from '@/lib/auth'
import { buildUser, createUser, getUserByEmail, isHandleTaken } from '@/lib/db'
import { superAdmin } from '@/lib/env'
import { HANDLE_RE, RESERVED_HANDLES } from '@/lib/model'
import { tempPassword } from '@/lib/passwords'

const schema = z.object({
  displayName: z.string().trim().min(2).max(80),
  kind: z.enum(['personal', 'brand']),
  handle: z.string().trim().toLowerCase(),
  email: z.email().max(200),
  password: z.union([z.string().min(8).max(200), z.literal('')]).optional(),
})

/** Super admin: crea una cuenta de fotógrafo/estudio. Devuelve la contraseña para compartirla. */
export async function POST(req: Request) {
  const { denied } = await superOr403()
  if (denied) return denied
  const parsed = schema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return Response.json({ error: 'Revisa los datos. La contraseña debe tener al menos 8 caracteres.' }, { status: 400 })
  const input = parsed.data
  const email = input.email.toLowerCase()

  if (!HANDLE_RE.test(input.handle) || RESERVED_HANDLES.has(input.handle)) {
    return Response.json({ error: 'Link inválido. Usa 3–30 letras, números o guiones.' }, { status: 400 })
  }
  if (await isHandleTaken(input.handle)) return Response.json({ error: 'Ese link ya está en uso.' }, { status: 409 })
  if (email === superAdmin().email || (await getUserByEmail(email))) {
    return Response.json({ error: 'Ya existe una cuenta con ese correo.' }, { status: 409 })
  }

  const password = input.password || tempPassword()
  const user = buildUser({ displayName: input.displayName, kind: input.kind, handle: input.handle, email, passwordHash: hashPassword(password) })
  await createUser(user)
  return Response.json({
    user: { id: user.id, handle: user.handle, displayName: user.displayName, kind: user.kind, email: user.email, createdAt: user.createdAt },
    password,
  })
}
