import { z } from 'zod'
import { availableSlots } from '@/lib/availability'
import { type Booking, getUserByHandle, newBookingId, saveBooking, withUserLock } from '@/lib/db'
import { amountFor, enabledPayModes, findPackage } from '@/lib/model'
import { createCheckout } from '@/lib/payments'

const schema = z.object({
  handle: z.string(),
  packageId: z.string(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^\d{2}:\d{2}$/),
  payMode: z.enum(['deposit', 'full', 'later']),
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

  const user = await getUserByHandle(input.handle)
  if (!user) return Response.json({ error: 'Perfil no encontrado.' }, { status: 404 })
  const found = findPackage(user.services, input.packageId)
  if (!found) return Response.json({ error: 'Paquete no encontrado.' }, { status: 400 })
  if (!enabledPayModes(user.settings).includes(input.payMode)) {
    return Response.json({ error: 'Esa opción de pago no está disponible.' }, { status: 400 })
  }

  const amountDue = amountFor(input.payMode, found.pkg.price, user.settings.depositPercent)
  const withoutPayment = input.payMode === 'later' || amountDue === 0
  const booking: Booking = {
    id: newBookingId(user.id, input.date),
    userId: user.id,
    handle: user.handle,
    createdAt: new Date().toISOString(),
    serviceId: found.service.id,
    serviceName: found.service.name,
    packageId: found.pkg.id,
    packageName: found.pkg.name,
    date: input.date,
    time: input.time,
    durationMin: found.pkg.durationMin,
    price: found.pkg.price,
    currency: user.settings.currency,
    payMode: input.payMode,
    amountDue,
    amountPaid: 0,
    status: withoutPayment ? 'confirmed' : 'pending',
    client: input.client,
  }
  // Verificar y guardar bajo candado para que dos clientes no tomen el mismo horario.
  const ok = await withUserLock(user.id, async () => {
    const slots = await availableSlots(user, input.date, found.pkg.durationMin)
    if (!slots.includes(input.time)) return false
    await saveBooking(booking)
    return true
  })
  if (!ok) return Response.json({ error: 'Ese horario acaba de ocuparse. Elige otro, por favor.' }, { status: 409 })

  if (withoutPayment) return Response.json({ id: booking.id, url: `/${user.handle}/confirmado?b=${booking.id}` })

  try {
    const url = await createCheckout(booking, {
      ownerName: user.displayName,
      holdMinutes: user.settings.holdMinutes,
      depositPercent: user.settings.depositPercent,
    })
    return Response.json({ id: booking.id, url })
  } catch (err) {
    console.error(err)
    return Response.json({ error: 'No se pudo iniciar el pago. Intenta de nuevo.' }, { status: 502 })
  }
}
