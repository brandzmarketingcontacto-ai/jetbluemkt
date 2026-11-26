import { repoHealth } from '@/lib/repo'
import { storage } from '@/lib/storage'

export const dynamic = 'force-dynamic'

/** Diagnóstico de despliegue: GET /api/health → estado de base de datos y almacenamiento. */
export async function GET() {
  const out: Record<string, unknown> = { ok: true }
  try {
    out.database = await repoHealth()
  } catch (e) {
    out.ok = false
    out.database = { error: (e as Error).message }
  }
  try {
    await storage().list('profiles/__health__/')
    out.storage = { kind: storage().kind, ok: true, cors: await storage().ensureCors() }
  } catch (e) {
    out.ok = false
    out.storage = { kind: storage().kind, error: (e as Error).message }
  }
  return Response.json(out, { status: out.ok ? 200 : 500 })
}
