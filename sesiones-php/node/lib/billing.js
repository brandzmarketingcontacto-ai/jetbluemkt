/**
 * Suscripciones de la plataforma (los fotógrafos pagan su plan a Focuss con la cuenta Stripe de la plataforma).
 */
import crypto from 'node:crypto'
import { appUrl, ctx, dec, fail, gmYmd, hashEquals, int, log, nowIso, out, q, time, ts } from './core.js'
import { getUser, planById, planInfo, plans, saveUser } from './data.js'
import { decryptSecret, stripeApi } from './payments.js'
import { appSetting, notify } from './push.js'
import { isSuper } from './auth.js'

export const FOUNDER_SLOTS = 50

export async function platformBilling() {
  const raw = await appSetting('platform_stripe')
  try {
    return raw ? JSON.parse(raw) || {} : {}
  } catch {
    return {}
  }
}
export async function platformKey() {
  const b = await platformBilling()
  return b.secret ? decryptSecret(b.secret) : null
}
export async function platformWebhookSecret() {
  const b = await platformBilling()
  return b.webhook ? decryptSecret(b.webhook) : null
}
export const billingEnabled = async () => !!(await platformKey())

const allUserData = async () => (await q('SELECT data FROM users')).map((r) => dec(r.data))

export async function founderUsed() {
  let n = 0
  for (const u of await allUserData()) {
    const p = u.plan ?? {}
    if (p.id === 'fundador' && p.source === 'stripe' && ['active', 'trialing', 'past_due'].includes(p.status ?? '')) n++
  }
  return n
}

export async function findUserBySubscription(subId) {
  for (const u of await allUserData()) if ((u.plan?.subscriptionId ?? '') === subId) return u
  return null
}

/** Copia el estado de la suscripción de Stripe al plan del usuario. */
export async function syncSubscription(u, subId) {
  const s = await stripeApi(await platformKey(), 'GET', 'subscriptions/' + subId)
  const meta = s.metadata ?? {}
  const prev = u.plan ?? {}
  const planId = meta.planId ?? prev.id ?? 'fundador'
  const end = int(s.current_period_end ?? 0)
  const status = String(s.status ?? '')
  const plan = {
    id: planId,
    until: end ? gmYmd(end + 2 * 86400) : (prev.until ?? null),
    source: 'stripe',
    subscriptionId: s.id,
    customerId: s.customer && typeof s.customer === 'object' ? s.customer.id : (s.customer ?? prev.customerId ?? null),
    cycle: meta.cycle ?? prev.cycle ?? 'monthly',
    status,
    cancelAtPeriodEnd: !!s.cancel_at_period_end,
    syncedAt: nowIso(),
  }
  if (['canceled', 'unpaid', 'incomplete_expired'].includes(status)) plan.until = end ? gmYmd(end) : gmYmd()
  const isNew = (prev.subscriptionId ?? '') !== s.id || (prev.status ?? '') !== status
  u.plan = plan
  await saveUser(u)
  if (isNew && ['active', 'trialing'].includes(status)) {
    const name = planById(planId).name
    for (const su of await allUserData()) {
      if (isSuper(su)) await notify(su.id, 'subscription', `Nueva suscripción: ${u.displayName}`, `Plan ${name} · ` + (plan.cycle === 'yearly' ? 'anual' : 'mensual'), '/admin/super')
    }
  }
  return u
}

export async function billingCheckout(u, planId, cycle, { fromAdmin = false } = {}) {
  const key = await platformKey()
  if (!key) fail('Los pagos de suscripción aún no están activos. Escríbenos para activar tu plan.')
  let p = null
  for (const x of plans()) if (x.id === planId && int(x.monthly) > 0) p = x
  if (!p) fail('Plan inválido')
  if (planId === 'fundador' && (u.plan?.id ?? '') !== 'fundador' && (await founderUsed()) >= FOUNDER_SLOTS) fail('Los lugares de Fundador ya se agotaron. Elige el plan Pro.')
  const cur = u.plan ?? {}
  if (cur.source === 'stripe' && ['active', 'trialing', 'past_due'].includes(cur.status ?? '')) fail('Ya tienes una suscripción activa. Usa "Administrar suscripción" para cambiarla.')
  const yearly = cycle === 'yearly'
  const amount = (yearly ? int(p.yearly) : int(p.monthly)) * 100
  const meta = { userId: u.id, planId: p.id, cycle: yearly ? 'yearly' : 'monthly' }
  const params = {
    mode: 'subscription',
    client_reference_id: u.id,
    line_items: [{ quantity: 1, price_data: { currency: 'mxn', unit_amount: amount, recurring: { interval: yearly ? 'year' : 'month' }, product_data: { name: `Focuss · ${p.name}` } } }],
    metadata: meta,
    subscription_data: { metadata: { ...meta } },
    allow_promotion_codes: 'true',
    success_url: appUrl() + '/admin/plan?session_id={CHECKOUT_SESSION_ID}',
    cancel_url: appUrl() + '/admin/plan',
  }
  if (cur.customerId) params.customer = cur.customerId
  else params.customer_email = u.email
  const info = planInfo(u)
  if (!fromAdmin && info.trial && (info.daysLeft ?? 0) >= 3) params.subscription_data.trial_end = ts(`${info.until} 23:00:00 UTC`)
  return (await stripeApi(key, 'POST', 'checkout/sessions', params)).url
}

/** Al volver de Stripe: confirma la sesión y activa el plan. */
export async function billingConfirm(u, sessionId) {
  if (!(await billingEnabled()) || !/^cs_[A-Za-z0-9_]+$/.test(sessionId)) return u
  const s = await stripeApi(await platformKey(), 'GET', 'checkout/sessions/' + sessionId)
  if ((s.client_reference_id ?? '') !== u.id || !s.subscription) return u
  return syncSubscription(u, typeof s.subscription === 'object' ? s.subscription.id : s.subscription)
}

export function verifyStripeSignature(payload, header, secret) {
  let t = null
  const sigs = []
  for (const part of String(header).split(',')) {
    const [k, v = ''] = part.trim().split(/=(.*)/s)
    if (k === 't') t = int(v)
    if (k === 'v1') sigs.push(v)
  }
  if (!t || Math.abs(time() - t) > 600) return false
  const expected = crypto.createHmac('sha256', secret).update(`${t}.${payload}`).digest('hex')
  return sigs.some((s) => hashEquals(expected, s))
}

export async function handleBillingWebhook() {
  const payload = ctx().rawBody?.toString('utf8') ?? ''
  const secret = await platformWebhookSecret()
  if (!(await billingEnabled())) out({ ok: true, ignored: 'billing off' })
  if (!secret || !verifyStripeSignature(payload, ctx().req.headers['stripe-signature'] ?? '', secret)) fail('Firma inválida', 400)
  let event = {}
  try {
    event = JSON.parse(payload) || {}
  } catch {}
  const o = event.data?.object ?? {}
  const type = event.type ?? ''
  let subId = null
  let userId = null
  if (type === 'checkout.session.completed' && o.mode === 'subscription') {
    subId = o.subscription ?? null
    userId = o.client_reference_id ?? o.metadata?.userId ?? null
  } else if (type.startsWith('customer.subscription.')) {
    subId = o.id ?? null
    userId = o.metadata?.userId ?? null
  } else if (['invoice.paid', 'invoice.payment_failed'].includes(type)) {
    subId = o.subscription ?? null
  }
  if (subId) {
    let u = userId ? await getUser(String(userId)) : null
    u = u || (await findUserBySubscription(String(subId)))
    if (u) {
      await syncSubscription(u, String(subId))
      if (type === 'invoice.payment_failed') await notify(u.id, 'billing', 'No se pudo cobrar tu plan', 'Actualiza tu tarjeta para no perder tu plan.', '/admin/plan')
    }
  }
  out({ ok: true })
}

/** Respaldo del cron: refresca suscripciones que están por renovarse. */
export async function billingCron() {
  if (!(await billingEnabled())) return 0
  let n = 0
  for (const u of await allUserData()) {
    const p = u.plan ?? {}
    if (p.source !== 'stripe' || !p.subscriptionId || ['canceled', 'incomplete_expired'].includes(p.status ?? '')) continue
    if (p.until && ts(p.until) > time() + 3 * 86400) continue
    try {
      await syncSubscription(u, p.subscriptionId)
      n++
    } catch (e) {
      log('billing cron:', e.message)
    }
  }
  return n
}
