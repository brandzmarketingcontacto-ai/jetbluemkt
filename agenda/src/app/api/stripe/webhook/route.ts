import { confirmStripeSession, stripeClient } from '@/lib/payments'

export async function POST(req: Request) {
  const stripe = stripeClient()
  const secret = process.env.STRIPE_WEBHOOK_SECRET
  if (!stripe || !secret) return new Response('Webhook no configurado', { status: 404 })

  const body = await req.text()
  let event
  try {
    event = stripe.webhooks.constructEvent(body, req.headers.get('stripe-signature') ?? '', secret)
  } catch {
    return new Response('Firma inválida', { status: 400 })
  }

  if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
    await confirmStripeSession(event.data.object.id)
  }
  return Response.json({ received: true })
}
