import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getBooking } from '@/lib/db'
import { formatDateLong, formatTime } from '@/lib/dates'
import { isDemoPayments } from '@/lib/env'
import { formatMoney } from '@/lib/model'
import { DemoPayForm } from './DemoPayForm'

export const metadata: Metadata = { title: 'Pago' }
export const dynamic = 'force-dynamic'

export default async function PagoDemoPage({ searchParams }: { searchParams: Promise<{ b?: string }> }) {
  if (!isDemoPayments()) notFound()
  const { b } = await searchParams
  const booking = b ? await getBooking(b) : null
  if (!booking) notFound()

  return (
    <div className="grid min-h-dvh place-items-center bg-mist/60 p-5">
      <div className="card w-full max-w-md overflow-hidden">
        <div className="bg-ink p-7 text-paper">
          <p className="font-mono text-[11px] tracking-[0.18em] text-paper/50 uppercase">Checkout · modo demo</p>
          <p className="mt-4 text-4xl font-semibold tracking-tight">{formatMoney(booking.amountDue, booking.currency)}</p>
          <p className="mt-2 text-sm text-paper/60">
            {booking.serviceName} · {booking.packageName} — {formatDateLong(booking.date)}, {formatTime(booking.time)}
          </p>
        </div>
        <DemoPayForm bookingId={booking.id} handle={booking.handle} email={booking.client.email} />
      </div>
    </div>
  )
}
