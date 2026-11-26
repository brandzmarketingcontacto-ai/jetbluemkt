import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight, CalendarPlus, Check, Clock } from 'lucide-react'
import { getBooking, getUserByHandle } from '@/lib/db'
import { formatDateLong, formatTime } from '@/lib/dates'
import { formatDuration, formatMoney, initials } from '@/lib/model'
import { confirmStripeSession } from '@/lib/payments'

export const metadata: Metadata = { title: 'Reserva confirmada' }
export const dynamic = 'force-dynamic'

function googleCalendarUrl(
  b: { date: string; time: string; durationMin: number; serviceName: string; packageName: string },
  owner: string,
  timeZone: string,
) {
  const day = b.date.replaceAll('-', '')
  const [h, m] = b.time.split(':').map(Number)
  const endMin = h * 60 + m + b.durationMin
  const pad = (n: number) => String(n).padStart(2, '0')
  const q = new URLSearchParams({
    action: 'TEMPLATE',
    text: `Sesión ${b.serviceName} · ${owner}`,
    dates: `${day}T${b.time.replace(':', '')}00/${day}T${pad(Math.floor(endMin / 60))}${pad(endMin % 60)}00`,
    ctz: timeZone,
    details: `Paquete ${b.packageName}`,
  })
  return `https://calendar.google.com/calendar/render?${q}`
}

export default async function ConfirmadoPage({
  params,
  searchParams,
}: {
  params: Promise<{ handle: string }>
  searchParams: Promise<{ b?: string; session_id?: string }>
}) {
  const [{ handle }, sp] = await Promise.all([params, searchParams])
  const owner = await getUserByHandle(handle)
  if (sp.session_id) await confirmStripeSession(sp.session_id).catch(() => null)
  const found = sp.b ? await getBooking(sp.b) : null
  const booking = found && owner && found.userId === owner.id ? found : null
  const done = booking && ['paid', 'confirmed', 'completed'].includes(booking.status)
  const money = (c: number) => formatMoney(c, booking?.currency ?? 'usd')

  return (
    <div className="min-h-dvh bg-mist/60">
      <header className="mx-auto flex h-20 max-w-xl items-center gap-3 px-5">
        {owner && (
          <Link href={`/${owner.handle}`} className="flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-xl bg-ink text-xs font-semibold text-paper">{initials(owner.displayName)}</span>
            <span className="font-semibold">{owner.displayName}</span>
          </Link>
        )}
      </header>
      <main className="mx-auto max-w-xl px-5 pb-20">
        {!booking || !owner ? (
          <div className="card p-8 text-center">
            <h1 className="text-2xl font-semibold">No encontramos tu reserva</h1>
            <p className="mt-2 text-muted">Si ya pagaste, revisa tu correo o contacta a quien te atenderá.</p>
            <Link href={owner ? `/${owner.handle}` : '/'} className="btn-primary mt-6">Volver</Link>
          </div>
        ) : (
          <div className="card overflow-hidden">
            <div className="p-8 text-center">
              <span className={`mx-auto grid size-16 place-items-center rounded-full ${done ? 'bg-ink text-paper' : 'bg-fog text-ink'}`}>
                {done ? <Check className="size-7" strokeWidth={2.5} /> : <Clock className="size-7" />}
              </span>
              <h1 className="mt-6 text-3xl font-semibold tracking-tight">{done ? '¡Sesión agendada!' : 'Pago en proceso'}</h1>
              <p className="mt-2 text-muted">
                {done
                  ? `Gracias, ${booking.client.name.split(' ')[0]}. ${owner.displayName} te espera.`
                  : 'Estamos confirmando tu pago. Esta página se actualizará en unos segundos.'}
              </p>
              {!done && booking.status === 'pending' && <meta httpEquiv="refresh" content="4" />}
            </div>
            <dl className="divide-y divide-line border-t border-line text-sm">
              {[
                ['Servicio', `${booking.serviceName} · ${booking.packageName}`],
                ['Fecha', formatDateLong(booking.date)],
                ['Hora', `${formatTime(booking.time)} · ${formatDuration(booking.durationMin)}`],
                ['Pagado', money(booking.amountPaid || 0)],
                ...(booking.price - booking.amountPaid > 0 && done
                  ? [[booking.payMode === 'later' ? 'A pagar' : 'Restante el día de la sesión', money(booking.price - booking.amountPaid)]]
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
              <a href={googleCalendarUrl(booking, owner.displayName, owner.settings.timeZone)} target="_blank" rel="noreferrer" className="btn-ghost flex-1">
                <CalendarPlus className="size-4" /> Añadir al calendario
              </a>
              <Link href={`/${owner.handle}`} className="btn-primary flex-1">
                Listo <ArrowRight className="size-4" />
              </Link>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
