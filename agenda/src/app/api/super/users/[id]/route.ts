import { z } from 'zod'
import { isSuperAdmin, superOr403 } from '@/lib/auth'
import { getUser, saveUser } from '@/lib/db'

/** Super admin: activar / desactivar una cuenta. */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { denied } = await superOr403()
  if (denied) return denied
  const parsed = z.object({ suspended: z.boolean() }).safeParse(await req.json().catch(() => null))
  if (!parsed.success) return Response.json({ error: 'Datos inválidos' }, { status: 400 })
  const user = await getUser((await ctx.params).id)
  if (!user) return Response.json({ error: 'No encontrado' }, { status: 404 })
  if (isSuperAdmin(user)) return Response.json({ error: 'No puedes desactivar al super admin.' }, { status: 400 })
  await saveUser({ ...user, suspended: parsed.data.suspended })
  return Response.json({ ok: true })
}
