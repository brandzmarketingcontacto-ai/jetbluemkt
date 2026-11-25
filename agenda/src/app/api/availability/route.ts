import { availableSlots } from '@/lib/availability'
import { findPackage } from '@/lib/studio'

export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const url = new URL(req.url)
  const date = url.searchParams.get('date') ?? ''
  const found = findPackage(url.searchParams.get('package') ?? '')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !found) {
    return Response.json({ error: 'Parámetros inválidos' }, { status: 400 })
  }
  return Response.json({ slots: await availableSlots(date, found.pkg.durationMin) })
}
