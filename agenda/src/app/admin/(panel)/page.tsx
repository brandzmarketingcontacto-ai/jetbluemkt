import type { Metadata } from 'next'
import { listAllBookings, listGalleries } from '@/lib/db'
import { BookingsBoard } from './BookingsBoard'

export const metadata: Metadata = { title: 'Agenda' }

export default async function AdminHome() {
  const [bookings, galleries] = await Promise.all([listAllBookings(), listGalleries()])
  return <BookingsBoard initial={bookings} galleryCount={galleries.length} />
}
