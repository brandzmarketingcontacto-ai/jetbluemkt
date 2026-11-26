import { sessionUserId } from '@/lib/auth'
import { isHandleTaken } from '@/lib/db'
import { HANDLE_RE, RESERVED_HANDLES } from '@/lib/model'

/** ¿Está libre este link? GET /api/handles?h=mi-marca */
export async function GET(req: Request) {
  const h = (new URL(req.url).searchParams.get('h') ?? '').toLowerCase()
  if (!HANDLE_RE.test(h) || RESERVED_HANDLES.has(h)) return Response.json({ available: false, reason: 'invalid' })
  const taken = await isHandleTaken(h, (await sessionUserId()) ?? undefined)
  return Response.json({ available: !taken, reason: taken ? 'taken' : null })
}
