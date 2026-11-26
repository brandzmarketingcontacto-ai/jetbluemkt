import { z } from 'zod'
import { hashPin, userOr401 } from '@/lib/auth'
import { deleteGallery, getGallery, saveGallery, updateBooking } from '@/lib/db'

type Ctx = { params: Promise<{ id: string }> }

const schema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  clientName: z.string().trim().min(1).max(120).optional(),
  clientEmail: z.union([z.email(), z.literal('')]).optional(),
  message: z.string().trim().max(1000).optional(),
  published: z.boolean().optional(),
  allowDownload: z.boolean().optional(),
  coverId: z.string().optional(),
  pin: z.union([z.string().regex(/^\d{4,8}$/), z.null()]).optional(),
})

export async function PATCH(req: Request, ctx: Ctx) {
  const { user, denied } = await userOr401()
  if (denied) return denied
  const parsed = schema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return Response.json({ error: 'Datos inválidos (el PIN debe tener 4–8 dígitos)' }, { status: 400 })
  const gallery = await getGallery(user.id, (await ctx.params).id)
  if (!gallery) return Response.json({ error: 'No encontrada' }, { status: 404 })

  const { pin, clientEmail, ...rest } = parsed.data
  Object.assign(gallery, rest)
  if (clientEmail !== undefined) gallery.clientEmail = clientEmail || undefined
  if (pin !== undefined) gallery.pinHash = pin ? hashPin(pin) : undefined
  await saveGallery(gallery)
  return Response.json({ ok: true })
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const { user, denied } = await userOr401()
  if (denied) return denied
  const gallery = await getGallery(user.id, (await ctx.params).id)
  if (!gallery) return Response.json({ error: 'No encontrada' }, { status: 404 })
  await deleteGallery(gallery)
  if (gallery.bookingId) await updateBooking(gallery.bookingId, { galleryId: undefined })
  return Response.json({ ok: true })
}
