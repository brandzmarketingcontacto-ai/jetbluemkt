import { cookies } from 'next/headers'
import { galleryAccessToken, galleryCookieName, hashPin } from '@/lib/auth'
import { getGalleryBySlug } from '@/lib/db'

export async function POST(req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params
  const gallery = await getGalleryBySlug(slug)
  if (!gallery || !gallery.published) return Response.json({ error: 'No encontrada' }, { status: 404 })
  const { pin } = (await req.json().catch(() => ({}))) as { pin?: string }
  if (!gallery.pinHash || !pin || hashPin(pin) !== gallery.pinHash) {
    await new Promise((r) => setTimeout(r, 500))
    return Response.json({ error: 'PIN incorrecto' }, { status: 401 })
  }
  const jar = await cookies()
  jar.set(galleryCookieName(slug), galleryAccessToken(slug, gallery.pinHash), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: `/g/${slug}`,
    maxAge: 60 * 60 * 24 * 30,
  })
  return Response.json({ ok: true })
}
