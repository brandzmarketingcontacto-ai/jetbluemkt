import { z } from 'zod'
import { userOr401 } from '@/lib/auth'
import { createGallery, getBooking, listGalleries, updateBooking } from '@/lib/db'

export async function GET() {
  const { user, denied } = await userOr401()
  if (denied) return denied
  return Response.json({ galleries: await listGalleries(user.id) })
}

const schema = z.object({
  title: z.string().trim().min(1).max(120),
  clientName: z.string().trim().min(1).max(120),
  clientEmail: z.union([z.email(), z.literal('')]).optional(),
  message: z.string().trim().max(1000).optional(),
  bookingId: z.string().optional(),
})

export async function POST(req: Request) {
  const { user, denied } = await userOr401()
  if (denied) return denied
  const parsed = schema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return Response.json({ error: 'Datos inválidos' }, { status: 400 })
  const { bookingId, clientEmail, ...rest } = parsed.data

  const found = bookingId ? await getBooking(bookingId) : null
  const booking = found?.userId === user.id ? found : null
  if (booking?.galleryId) return Response.json({ id: booking.galleryId })

  const gallery = await createGallery(user.id, { ...rest, clientEmail: clientEmail || undefined, bookingId: booking?.id })
  if (booking) await updateBooking(booking.id, { galleryId: gallery.id })
  return Response.json({ id: gallery.id })
}
