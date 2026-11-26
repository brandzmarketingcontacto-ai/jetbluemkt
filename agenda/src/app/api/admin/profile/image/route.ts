import { userOr401 } from '@/lib/auth'
import { profileImageKey } from '@/lib/db'
import { storage } from '@/lib/storage'

/** URL firmada para subir la foto de perfil o la portada (WebP generada en el navegador). */
export async function POST(req: Request) {
  const { user, denied } = await userOr401()
  if (denied) return denied
  const { kind } = (await req.json().catch(() => ({}))) as { kind?: string }
  if (kind !== 'avatar' && kind !== 'cover') return Response.json({ error: 'Tipo inválido' }, { status: 400 })
  await storage().ensureCors().catch((e) => console.error('CORS del bucket:', e))
  const key = profileImageKey(user.id, kind)
  return Response.json({ key, uploadUrl: await storage().uploadUrl(key, 'image/webp') })
}
