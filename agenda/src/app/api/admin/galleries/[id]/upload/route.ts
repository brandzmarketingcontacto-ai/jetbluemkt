import { z } from 'zod'
import { adminGuard } from '@/lib/auth'
import { deliverableKey, getGallery, newFileId, thumbKeyFor } from '@/lib/db'
import { storage } from '@/lib/storage'

const schema = z.object({
  name: z.string().min(1).max(255),
  mime: z.string().max(120),
  withThumb: z.boolean().default(false),
})

/** Devuelve URLs firmadas para que el navegador suba directo al bucket externo. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const denied = await adminGuard()
  if (denied) return denied
  const parsed = schema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return Response.json({ error: 'Datos inválidos' }, { status: 400 })
  const gallery = await getGallery((await ctx.params).id)
  if (!gallery) return Response.json({ error: 'No encontrada' }, { status: 404 })

  const fileId = newFileId()
  const mime = parsed.data.mime || 'application/octet-stream'
  const key = deliverableKey(gallery.id, fileId, parsed.data.name)
  const res: Record<string, string> = { fileId, key, uploadUrl: await storage().uploadUrl(key, mime) }
  if (parsed.data.withThumb) {
    res.thumbKey = thumbKeyFor(gallery.id, fileId)
    res.thumbUploadUrl = await storage().uploadUrl(res.thumbKey, 'image/webp')
  }
  return Response.json(res)
}
