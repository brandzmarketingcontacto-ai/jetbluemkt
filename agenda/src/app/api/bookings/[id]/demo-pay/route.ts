import { getBooking, updateBooking } from '@/lib/db'
import { isDemoPayments } from '@/lib/env'

/** Solo en modo demo (sin STRIPE_SECRET_KEY): simula un pago exitoso. */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!isDemoPayments()) return Response.json({ error: 'No disponible' }, { status: 404 })
  const { id } = await ctx.params
  const booking = await getBooking(id)
  if (!booking) return Response.json({ error: 'Reserva no encontrada' }, { status: 404 })
  if (booking.status === 'pending') {
    await updateBooking(id, { status: 'paid', amountPaid: booking.amountDue, paymentRef: `demo_${Date.now()}` })
  }
  return Response.json({ ok: true })
}
