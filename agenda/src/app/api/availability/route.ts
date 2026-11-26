import { availableSlots } from '@/lib/availability'
import { getUserByHandle } from '@/lib/db'
import { findPackage } from '@/lib/model'

export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const url = new URL(req.url)
  const date = url.searchParams.get('date') ?? ''
  const user = await getUserByHandle(url.searchParams.get('u') ?? '')
  const found = user && findPackage(user.services, url.searchParams.get('package') ?? '')
  if (!user || !found || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return Response.json({ error: 'Parámetros inválidos' }, { status: 400 })
  }
  return Response.json({ slots: await availableSlots(user, date, found.pkg.durationMin) })
}
