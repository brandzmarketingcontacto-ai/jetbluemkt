import Link from 'next/link'
import { useParams, useSearchParams } from 'react-router'
import { ArrowRight, CalendarPlus, Check, Clock, Loader2, Lock } from 'lucide-react'
import { useEffect, useState } from 'react'
import { hardNavigate } from '@/lib/nav'
import { Loading, NotFound } from '@/components/Status'
import { api, useApi, useTitle } from '@/lib/api'
import { formatDateLong, formatTime } from '@/lib/dates'
import { formatDuration, formatMoney, initials } from '@/lib/model'
import type { Booking } from '@/lib/types'
import { DemoPayForm } from '@/views/DemoPayForm'
import { ManualPay } from '@/views/ManualPay'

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
  const sessionId = sp.get('session_id')
  const { data, loading, reload } = useApi<Data>(id ? `/api/bookings/${encodeURIComponent(id)}${sessionId ? `?session_id=${encodeURIComponent(sessionId)}` : ''}` : null)
  const booking = data?.booking
  const owner = data?.owner
  const done = booking && ['paid', 'confirmed', 'completed'].includes(booking.status)
  const manualDue = booking?.manualPay && booking.manualPayInfo ? Math.max(0, booking.amountDue - (booking.amountPaid || 0)) : 0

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
                {done && !manualDue ? <Check className="size-7" strokeWidth={2.5} /> : <Clock className="size-7" />}
              </span>
              <h1 className="mt-6 text-3xl font-semibold tracking-tight">{manualDue ? '¡Fecha apartada!' : done ? '¡Sesión agendada!' : 'Pago en proceso'}</h1>
              <p className="mt-2 text-muted">
                {manualDue
                  ? `Gracias, ${booking.client.name.split(' ')[0]}. Paga ${booking.payMode === 'full' ? 'el total' : 'tu anticipo'} para asegurar tu fecha.`
                  : done
                    ? `Gracias, ${booking.client.name.split(' ')[0]}. ${owner.displayName} te espera.`
                    : 'Estamos confirmando tu pago…'}
              </p>
            </div>
            <dl className="divide-y divide-line border-t border-line text-sm">
              {[
                ['Servicio', `${booking.serviceName} · ${booking.packageName}`],
                ['Fecha', formatDateLong(booking.date)],
                ['Hora', `${formatTime(booking.time)} · ${formatDuration(booking.durationMin)}`],
                ['Pagado', money(booking.amountPaid || 0)],
                ...(manualDue
                  ? [[booking.payMode === 'full' ? 'Total por pagar' : 'Anticipo por pagar', money(manualDue)]]
                  : []),
                ...(manualDue && booking.price - booking.amountDue > 0
                  ? [['Restante el día de la sesión', money(booking.price - booking.amountDue)]]
                  : []),
                ...(!manualDue && booking.price - booking.amountPaid > 0 && done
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
            {manualDue > 0 && booking.manualPayInfo && (
              <div className="border-t border-line px-6 py-6 sm:px-8">
                <ManualPay
                  info={booking.manualPayInfo}
                  amount={manualDue}
                  currency={booking.currency}
                  concept={`${booking.payMode === 'full' ? 'pago' : 'anticipo'} de ${booking.serviceName} (${formatDateLong(booking.date)})`}
                  reference={booking.id.slice(-8).toUpperCase()}
                  studioName={owner.displayName}
                  title={booking.payMode === 'full' ? 'Paga tu sesión' : 'Paga tu anticipo'}
                />
              </div>
            )}
            {done && (booking.balance ?? 0) > 0 && booking.canPayOnline && (
              <div className="flex flex-col items-start justify-between gap-3 border-t border-line px-8 py-5 sm:flex-row sm:items-center">
                <p className="text-sm text-muted">¿Quieres liquidar tu saldo de <span className="font-semibold text-ink">{money(booking.balance ?? 0)}</span> ahora?</p>
                <PayBalanceButton bookingId={booking.id} />
              </div>
            )}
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

function PayBalanceButton({ bookingId }: { bookingId: string }) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  return (
    <div>
      <button
        onClick={async () => {
          setLoading(true)
          setError(null)
          try {
            const { url } = await api<{ url: string }>(`/api/bookings/${bookingId}/pay`, { method: 'POST', body: '{}' })
            hardNavigate(url)
          } catch (e) {
            setError((e as Error).message)
            setLoading(false)
          }
        }}
        className="btn-primary btn-sm"
        disabled={loading}
      >
        {loading ? <Loader2 className="size-4 animate-spin" /> : <Lock className="size-4" />} Pagar saldo en línea
      </button>
      {error && <p className="mt-1 text-xs text-bad">{error}</p>}
    </div>
  )
}

/** Link de pago del saldo que el fotógrafo manda por WhatsApp. */
export function PagarSaldo() {
  useTitle('Pagar saldo')
  const { handle = '' } = useParams()
  const [sp] = useSearchParams()
  const id = sp.get('b')
  const { data, loading } = useApi<Data>(id ? `/api/bookings/${encodeURIComponent(id)}` : null)
  if (id && loading && !data) return <Loading />
  const b = data?.booking
  const owner = data?.owner
  if (!b || !owner || owner.handle !== handle.toLowerCase()) return <NotFound title="Link de pago no válido" />
  const money = (c: number) => formatMoney(c, b.currency)
  return (
    <div className="grid min-h-dvh place-items-center bg-mist/60 p-5">
      <div className="card w-full max-w-md overflow-hidden">
        <div className="flex items-center gap-3 border-b border-line p-6">
          <span className="grid size-11 place-items-center overflow-hidden rounded-xl bg-ink text-xs font-semibold text-paper">
            {owner.avatarUrl ? <img src={owner.avatarUrl} alt="" className="size-full object-cover" /> : initials(owner.displayName)}
          </span>
          <div>
            <p className="font-semibold">{owner.displayName}</p>
            <p className="text-xs text-muted">Pago de saldo</p>
          </div>
        </div>
        <div className="p-6">
          <p className="text-sm text-muted">
            {b.serviceName} · {b.packageName} — {formatDateLong(b.date)}
          </p>
          <p className="mt-4 text-4xl font-semibold tracking-tight tabular-nums">{money(b.balance ?? 0)}</p>
          <p className="mt-1 text-xs text-muted">
            Total {money(b.price)} · pagado {money(b.amountPaid)}
          </p>
          <div className="mt-6">
            {(b.balance ?? 0) <= 0 ? (
              <p className="flex items-center gap-2 text-sm font-medium text-ok"><Check className="size-4" /> Esta sesión ya está liquidada. ¡Gracias!</p>
            ) : b.canPayOnline ? (
              <PayBalanceButton bookingId={b.id} />
            ) : b.manualPayInfo ? (
              <ManualPay
                info={b.manualPayInfo}
                amount={b.balance ?? 0}
                currency={b.currency}
                concept={`saldo de ${b.serviceName} (${formatDateLong(b.date)})`}
                reference={b.id.slice(-8).toUpperCase()}
                studioName={owner.displayName}
              />
            ) : (
              <p className="text-sm text-muted">Este estudio aún no recibe pagos en línea. Contáctalo para pagar.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

function ChargeDemo({ token, amount }: { token: string; amount: number }) {
  const [busy, setBusy] = useState(false)
  return (
    <div className="grid min-h-dvh place-items-center bg-mist/60 p-5">
      <div className="card w-full max-w-md overflow-hidden">
        <div className="bg-ink p-7 text-paper">
          <p className="font-mono text-[11px] tracking-[0.18em] text-paper/50 uppercase">Checkout · modo demo</p>
          <p className="mt-4 text-4xl font-semibold tracking-tight">{formatMoney(amount, 'mxn')}</p>
          <p className="mt-1 text-sm text-paper/60">Link de cobro</p>
        </div>
        <div className="p-6">
          <button
            className="btn-primary h-12 w-full"
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              await api(`/api/p/${token}/demo-pay`, { method: 'POST', body: JSON.stringify({ amount }) })
              hardNavigate(`/p/${token}`)
            }}
          >
            {busy ? <Loader2 className="size-4 animate-spin" /> : 'Pagar (prueba)'}
          </button>
        </div>
      </div>
    </div>
  )
}

export function PagoDemo() {
  const [sp] = useSearchParams()
  const charge = sp.get('charge')
  if (charge) return <ChargeDemo token={charge} amount={Number(sp.get('amount') ?? 0)} />
  return <PagoDemoBooking />
}

function PagoDemoBooking() {
  useTitle('Pago')
  const [sp] = useSearchParams()
  const id = sp.get('b')
  const kind = sp.get('kind') ?? 'reserva'
  const amountParam = Number(sp.get('amount') ?? 0)
  const { data, loading } = useApi<Data>(id ? `/api/bookings/${encodeURIComponent(id)}` : null)
  if (id && loading && !data) return <Loading />
  const booking = data?.booking
  if (!booking) return <NotFound title="Reserva no encontrada" />
  return (
    <div className="grid min-h-dvh place-items-center bg-mist/60 p-5">
      <div className="card w-full max-w-md overflow-hidden">
        <div className="bg-ink p-7 text-paper">
          <p className="font-mono text-[11px] tracking-[0.18em] text-paper/50 uppercase">Checkout · modo demo</p>
          <p className="mt-4 text-4xl font-semibold tracking-tight">{formatMoney(kind === 'reserva' ? booking.amountDue : amountParam, booking.currency)}</p>
          {kind !== 'reserva' && <p className="mt-1 text-sm text-paper/60">{kind === 'extras' ? 'Fotos extra' : 'Saldo pendiente'}</p>}
          <p className="mt-2 text-sm text-paper/60">
            {booking.serviceName} · {booking.packageName} — {formatDateLong(booking.date)}, {formatTime(booking.time)}
          </p>
        </div>
        <DemoPayForm
          bookingId={booking.id}
          handle={booking.handle}
          email=""
          kind={kind}
          amount={amountParam}
          next={sp.get('next') ?? undefined}
          extra={{ slug: sp.get('gallerySlug') ?? '', count: sp.get('extraCount') ?? '' }}
        />
      </div>
    </div>
  )
}
