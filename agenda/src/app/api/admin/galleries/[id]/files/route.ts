import { z } from 'zod'
import { userOr401 } from '@/lib/auth'
import { type FileItem, galleryPrefix, getGallery, saveGallery } from '@/lib/db'
import { storage } from '@/lib/storage'

type Ctx = { params: Promise<{ id: string }> }

const fileSchema = z.object({
  id: z.string().regex(/^[0-9a-z]{10}$/),
  key: z.string(),
  thumbKey: z.string().optional(),
  name: z.string().max(255),
  type: z.enum(['image', 'video', 'other']),
  mime: z.string().max(120),
  size: z.number().int().min(0),
  width: z.number().optional(),
  height: z.number().optional(),
  duration: z.number().optional(),
})

/** Registra en la entrega los archivos que ya se subieron al bucket. */
export async function POST(req: Request, ctx: Ctx) {
  const { user, denied } = await userOr401()
  if (denied) return denied
  const parsed = z.object({ files: z.array(fileSchema).max(200) }).safeParse(await req.json().catch(() => null))
  if (!parsed.success) return Response.json({ error: 'Datos inválidos' }, { status: 400 })
  const gallery = await getGallery(user.id, (await ctx.params).id)
  if (!gallery) return Response.json({ error: 'No encontrada' }, { status: 404 })

  const prefix = galleryPrefix(gallery)
  const now = new Date().toISOString()
  const added: FileItem[] = parsed.data.files
    .filter((f) => f.key.startsWith(prefix) && (!f.thumbKey || f.thumbKey.startsWith(prefix)))
    .filter((f) => !gallery.files.some((x) => x.id === f.id))
    .map((f) => ({ ...f, uploadedAt: now }))
  gallery.files.push(...added)
  if (!gallery.coverId) gallery.coverId = gallery.files.find((f) => f.type === 'image')?.id
  await saveGallery(gallery)
  return Response.json({ files: added })
}

export async function DELETE(req: Request, ctx: Ctx) {
  const { user, denied } = await userOr401()
  if (denied) return denied
  const fileId = new URL(req.url).searchParams.get('fileId')
  const gallery = await getGallery(user.id, (await ctx.params).id)
  if (!gallery) return Response.json({ error: 'No encontrada' }, { status: 404 })
  const file = gallery.files.find((f) => f.id === fileId)
  if (!file) return Response.json({ error: 'Archivo no encontrado' }, { status: 404 })

  await storage().delete(file.key)
  if (file.thumbKey) await storage().delete(file.thumbKey)
  gallery.files = gallery.files.filter((f) => f.id !== fileId)
  if (gallery.coverId === fileId) gallery.coverId = gallery.files.find((f) => f.type === 'image')?.id
  await saveGallery(gallery)
  return Response.json({ ok: true })
}
