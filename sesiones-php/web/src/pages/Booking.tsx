import Link from 'next/link'
import { useParams, useSearchParams } from 'react-router'
import { ArrowRight, CalendarPlus, Check, Clock } from 'lucide-react'
import { useEffect } from 'react'
import { Loading, NotFound } from '@/components/Status'
import { useApi, useTitle } from '@/lib/api'
import { formatDateLong, formatTime } from '@/lib/dates'
import { formatDuration, formatMoney, initials } from '@/lib/model'
import type { Booking } from '@/lib/types'
import { DemoPayForm } from '@/views/DemoPayForm'

type Owner = { handle: string; displayName: string; timeZone: string; avatarUrl: string | null }
type Data = { booking: Booking; owner: Owner | null }

function googleCalendarUrl(b: Booking, owner: string, timeZone: string) {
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

export function Confirmado() {
  useTitle('Reserva confirmada')
  const { handle = '' } = useParams()
  const [sp] = useSearchParams()
  const id = sp.get('b')
  const { data, loading, reload } = useApi<Data>(id ? `/api/bookings/${encodeURIComponent(id)}` : null)
  const booking = data?.booking
  const owner = data?.owner
  const done = booking && ['paid', 'confirmed', 'completed'].includes(booking.status)

  useEffect(() => {
    if (booking?.status !== 'pending') return
    const t = setTimeout(reload, 4000)
    return () => clearTimeout(t)
  }, [booking, reload])

  if (id && loading && !data) return <Loading />
  const money = (c: number) => formatMoney(c, booking?.currency ?? 'usd')

  return (
    <div className="min-h-dvh bg-mist/60">
      <header className="mx-auto flex h-20 max-w-xl items-center gap-3 px-5">
        {owner && (
          <Link href={`/${owner.handle}`} className="flex items-center gap-3">
            <span className="grid size-9 place-items-center overflow-hidden rounded-xl bg-ink text-xs font-semibold text-paper">
              {owner.avatarUrl ? <img src={owner.avatarUrl} alt="" className="size-full object-cover" /> : initials(owner.displayName)}
            </span>
            <span className="font-semibold">{owner.displayName}</span>
          </Link>
        )}
      </header>
      <main className="mx-auto max-w-xl px-5 pb-20">
        {!booking || !owner || owner.handle !== handle.toLowerCase() ? (
          <div className="card p-8 text-center">
            <h1 className="text-2xl font-semibold">No encontramos tu reserva</h1>
            <p className="mt-2 text-muted">Si ya pagaste, contacta a quien te atenderá.</p>
            <Link href={`/${handle}`} className="btn-primary mt-6">Volver</Link>
          </div>
        ) : (
          <div className="card overflow-hidden">
            <div className="p-8 text-center">
              <span className={`mx-auto grid size-16 place-items-center rounded-full ${done ? 'bg-ink text-paper' : 'bg-fog text-ink'}`}>
                {done ? <Check className="size-7" strokeWidth={2.5} /> : <Clock className="size-7" />}
              </span>
              <h1 className="mt-6 text-3xl font-semibold tracking-tight">{done ? '¡Sesión agendada!' : 'Pago en proceso'}</h1>
              <p className="mt-2 text-muted">
                {done ? `Gracias, ${booking.client.name.split(' ')[0]}. ${owner.displayName} te espera.` : 'Estamos confirmando tu pago…'}
              </p>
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
              <a href={googleCalendarUrl(booking, owner.displayName, owner.timeZone)} target="_blank" rel="noreferrer" className="btn-ghost flex-1">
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

export function PagoDemo() {
  useTitle('Pago')
  const [sp] = useSearchParams()
  const id = sp.get('b')
  const { data, loading } = useApi<Data>(id ? `/api/bookings/${encodeURIComponent(id)}` : null)
  if (id && loading && !data) return <Loading />
  const booking = data?.booking
  if (!booking) return <NotFound title="Reserva no encontrada" />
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
        <DemoPayForm bookingId={booking.id} handle={booking.handle} email="" />
      </div>
    </div>
  )
}
