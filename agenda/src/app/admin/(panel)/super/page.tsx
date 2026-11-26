import type { Metadata } from 'next'
import { isSuperAdmin, requireSuperAdmin } from '@/lib/auth'
import { countsByUser, listUsers } from '@/lib/db'
import { SuperPanel, type UserRow } from './SuperPanel'

export const metadata: Metadata = { title: 'Super admin' }

export default async function SuperPage() {
  await requireSuperAdmin()
  const [users, counts] = await Promise.all([listUsers(), countsByUser()])
  const rows: UserRow[] = users.map((u) => ({
    id: u.id,
    handle: u.handle,
    displayName: u.displayName,
    kind: u.kind,
    email: u.email,
    createdAt: u.createdAt,
    suspended: !!u.suspended,
    isSuper: isSuperAdmin(u),
    bookings: counts.bookings[u.id] ?? 0,
    galleries: counts.galleries[u.id] ?? 0,
  }))
  return <SuperPanel initial={rows} />
}
