import { hashPassword, isSuperAdmin, superOr403 } from '@/lib/auth'
import { getUser, saveUser } from '@/lib/db'
import { tempPassword } from '@/lib/passwords'

/** Super admin: genera una contraseña nueva para un usuario y la devuelve una sola vez. */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { denied } = await superOr403()
  if (denied) return denied
  const user = await getUser((await ctx.params).id)
  if (!user) return Response.json({ error: 'No encontrado' }, { status: 404 })
  if (isSuperAdmin(user)) return Response.json({ error: 'La contraseña del super admin se cambia en las variables de entorno.' }, { status: 400 })
  const password = tempPassword()
  await saveUser({ ...user, passwordHash: hashPassword(password) })
  return Response.json({ password })
}
