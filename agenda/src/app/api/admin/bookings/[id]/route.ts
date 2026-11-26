import { z } from 'zod'
import { userOr401 } from '@/lib/auth'
import { getBooking, updateBooking } from '@/lib/db'

const schema = z.object({
  status: z.enum(['pending', 'confirmed', 'paid', 'completed', 'cancelled']).optional(),
  amountPaid: z.number().int().min(0).optional(),
})

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { user, denied } = await userOr401()
  if (denied) return denied
  const parsed = schema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return Response.json({ error: 'Datos inválidos' }, { status: 400 })
  const { id } = await ctx.params
  const current = await getBooking(id)
  if (!current || current.userId !== user.id) return Response.json({ error: 'No encontrada' }, { status: 404 })
  return Response.json({ booking: await updateBooking(id, parsed.data) })
}
