import type { Metadata } from 'next'
import { requireUser } from '@/lib/auth'
import { listBookings, listGalleries } from '@/lib/db'
import { BookingsBoard } from './BookingsBoard'

export const metadata: Metadata = { title: 'Agenda' }

export default async function AdminHome() {
  const user = await requireUser()
  const [bookings, galleries] = await Promise.all([listBookings(user.id), listGalleries(user.id)])
  return (
    <BookingsBoard
      initial={bookings}
      galleryCount={galleries.length}
      handle={user.handle}
      currency={user.settings.currency}
      timeZone={user.settings.timeZone}
      depositPercent={user.settings.depositPercent}
    />
  )
}
