import 'server-only'
import Stripe from 'stripe'
import { type Booking, getBooking, updateBooking } from './db'
import { appUrl, isDemoPayments } from './env'
import { formatDateShort, formatTime } from './dates'
import { studio } from './studio'

let stripe: Stripe | null = null
export function stripeClient() {
  if (!process.env.STRIPE_SECRET_KEY) return null
  stripe ??= new Stripe(process.env.STRIPE_SECRET_KEY)
  return stripe
}

/** Crea la sesión de pago y devuelve la URL a la que redirigir al cliente. */
export async function createCheckout(b: Booking) {
  if (isDemoPayments()) return `/pago-demo?b=${b.id}`

  const session = await stripeClient()!.checkout.sessions.create({
    mode: 'payment',
    customer_email: b.client.email,
    client_reference_id: b.id,
    metadata: { bookingId: b.id },
    expires_at: Math.floor(Date.now() / 1000) + Math.max(30, studio.holdMinutes) * 60,
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: studio.currency,
          unit_amount: b.amountDue,
          product_data: {
            name: `${b.serviceName} · ${b.packageName}${b.payMode === 'deposit' ? ` (anticipo ${studio.depositPercent}%)` : ''}`,
            description: `${formatDateShort(b.date)} · ${formatTime(b.time)} — ${studio.fullName}`,
          },
        },
      },
    ],
    success_url: `${appUrl()}/reservar/confirmado?b=${b.id}&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${appUrl()}/reservar?cancelado=1`,
  })
  await updateBooking(b.id, { paymentRef: session.id })
  return session.url!
}

/** Verifica con Stripe y marca la reserva como pagada. Idempotente. */
export async function confirmStripeSession(sessionId: string) {
  const s = stripeClient()
  if (!s) return null
  const session = await s.checkout.sessions.retrieve(sessionId)
  const bookingId = session.metadata?.bookingId
  if (!bookingId) return null
  const booking = await getBooking(bookingId)
  if (!booking) return null
  if (session.payment_status === 'paid' && booking.status === 'pending') {
    return updateBooking(bookingId, {
      status: 'paid',
      amountPaid: session.amount_total ?? booking.amountDue,
      paymentRef: typeof session.payment_intent === 'string' ? session.payment_intent : session.id,
    })
  }
  return booking
}
