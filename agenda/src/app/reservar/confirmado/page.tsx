import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight, CalendarPlus, Check, Clock } from 'lucide-react'
import { Logo } from '@/components/Logo'
import { getBooking } from '@/lib/db'
import { formatDateLong, formatTime } from '@/lib/dates'
import { confirmStripeSession } from '@/lib/payments'
import { formatDuration, formatMoney, studio } from '@/lib/studio'

export const metadata: Metadata = { title: 'Reserva confirmada' }
export const dynamic = 'force-dynamic'

function googleCalendarUrl(b: { date: string; time: string; durationMin: number; serviceName: string; packageName: string }) {
  const start = `${b.date.replaceAll('-', '')}T${b.time.replace(':', '')}00`
  const [h, m] = b.time.split(':').map(Number)
  const endMin = h * 60 + m + b.durationMin
  const end = `${b.date.replaceAll('-', '')}T${String(Math.floor(endMin / 60)).padStart(2, '0')}${String(endMin % 60).padStart(2, '0')}00`
  const q = new URLSearchParams({
    action: 'TEMPLATE',
    text: `Sesión ${b.serviceName} · ${studio.fullName}`,
    dates: `${start}/${end}`,
    ctz: studio.timeZone,
    details: `Paquete ${b.packageName}`,
  })
  return `https://calendar.google.com/calendar/render?${q}`
}

export default async function ConfirmadoPage({
  searchParams,
}: {
  searchParams: Promise<{ b?: string; session_id?: string }>
}) {
  const sp = await searchParams
  if (sp.session_id) await confirmStripeSession(sp.session_id).catch(() => null)
  const booking = sp.b ? await getBooking(sp.b) : null
  const paid = booking && (booking.status === 'paid' || booking.status === 'completed')

  return (
    <div className="min-h-dvh bg-mist/60">
      <header className="mx-auto flex h-16 max-w-xl items-center px-5">
        <Logo />
      </header>
      <main className="mx-auto max-w-xl px-5 pt-6 pb-20">
        {!booking ? (
          <div className="card p-8 text-center">
            <h1 className="text-2xl font-semibold">No encontramos tu reserva</h1>
            <p className="mt-2 text-muted">Si ya pagaste, revisa tu correo o escríbenos a {studio.email}.</p>
            <Link href="/reservar" className="btn-primary mt-6">Volver a reservar</Link>
          </div>
        ) : (
          <div className="card overflow-hidden">
            <div className="p-8 text-center">
              <span className={`mx-auto grid size-16 place-items-center rounded-full ${paid ? 'bg-ink text-paper' : 'bg-fog text-ink'}`}>
                {paid ? <Check className="size-7" strokeWidth={2.5} /> : <Clock className="size-7" />}
              </span>
              <h1 className="mt-6 text-3xl font-semibold tracking-tight">
                {paid ? '¡Sesión confirmada!' : 'Pago en proceso'}
              </h1>
              <p className="mt-2 text-muted">
                {paid
                  ? `Gracias, ${booking.client.name.split(' ')[0]}. Te esperamos.`
                  : 'Estamos confirmando tu pago. Esta página se actualizará en unos segundos.'}
              </p>
              {!paid && <meta httpEquiv="refresh" content="4" />}
            </div>
            <dl className="divide-y divide-line border-t border-line text-sm">
              {[
                ['Servicio', `${booking.serviceName} · ${booking.packageName}`],
                ['Fecha', formatDateLong(booking.date)],
                ['Hora', `${formatTime(booking.time)} · ${formatDuration(booking.durationMin)}`],
                ['Pagado', formatMoney(booking.amountPaid || 0)],
                ...(booking.price - booking.amountPaid > 0 && paid
                  ? [['Restante el día de la sesión', formatMoney(booking.price - booking.amountPaid)]]
                  : []),
                ['Referencia', booking.id.slice(-8).toUpperCase()],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 px-8 py-4">
                  <dt className="text-muted">{k}</dt>
                  <dd className="text-right font-medium">{v}</dd>
                </div>
              ))}
            </dl>
            <div className="flex flex-col gap-2 border-t border-line bg-mist/50 p-6 sm:flex-row">
              <a href={googleCalendarUrl(booking)} target="_blank" rel="noreferrer" className="btn-ghost flex-1">
                <CalendarPlus className="size-4" /> Añadir al calendario
              </a>
              <Link href="/" className="btn-primary flex-1">
                Listo <ArrowRight className="size-4" />
              </Link>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
