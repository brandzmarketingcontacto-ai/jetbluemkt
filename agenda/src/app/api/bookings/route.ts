import { z } from 'zod'
import { availableSlots } from '@/lib/availability'
import { type Booking, newBookingId, saveBooking } from '@/lib/db'
import { createCheckout } from '@/lib/payments'
import { depositFor, findPackage } from '@/lib/studio'

const schema = z.object({
  packageId: z.string(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^\d{2}:\d{2}$/),
  payMode: z.enum(['deposit', 'full']),
  client: z.object({
    name: z.string().trim().min(2).max(100),
    email: z.email().max(200),
    phone: z.string().trim().min(6).max(40),
    notes: z.string().trim().max(1000).optional(),
  }),
})

export async function POST(req: Request) {
  const parsed = schema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return Response.json({ error: 'Revisa los datos del formulario.' }, { status: 400 })
  const input = parsed.data

  const found = findPackage(input.packageId)
  if (!found) return Response.json({ error: 'Paquete no encontrado.' }, { status: 400 })

  const slots = await availableSlots(input.date, found.pkg.durationMin)
  if (!slots.includes(input.time)) {
    return Response.json({ error: 'Ese horario acaba de ocuparse. Elige otro, por favor.' }, { status: 409 })
  }

  const amountDue = input.payMode === 'full' ? found.pkg.price : depositFor(found.pkg.price)
  const booking: Booking = {
    id: newBookingId(input.date),
    createdAt: new Date().toISOString(),
    serviceId: found.service.id,
    serviceName: found.service.name,
    packageId: found.pkg.id,
    packageName: found.pkg.name,
    date: input.date,
    time: input.time,
    durationMin: found.pkg.durationMin,
    price: found.pkg.price,
    payMode: input.payMode,
    amountDue,
    amountPaid: 0,
    status: 'pending',
    client: input.client,
  }
  await saveBooking(booking)

  try {
    const url = await createCheckout(booking)
    return Response.json({ id: booking.id, url })
  } catch (err) {
    console.error(err)
    return Response.json({ error: 'No se pudo iniciar el pago. Intenta de nuevo.' }, { status: 502 })
  }
}
