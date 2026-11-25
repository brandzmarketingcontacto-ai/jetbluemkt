import { z } from 'zod'
import { adminGuard } from '@/lib/auth'
import { updateBooking } from '@/lib/db'

const schema = z.object({
  status: z.enum(['pending', 'paid', 'completed', 'cancelled']).optional(),
  amountPaid: z.number().int().min(0).optional(),
})

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const denied = await adminGuard()
  if (denied) return denied
  const parsed = schema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return Response.json({ error: 'Datos inválidos' }, { status: 400 })
  const { id } = await ctx.params
  const booking = await updateBooking(id, parsed.data)
  if (!booking) return Response.json({ error: 'No encontrada' }, { status: 404 })
  return Response.json({ booking })
}
