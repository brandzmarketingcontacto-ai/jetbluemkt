/**
 * Pagos en línea con la cuenta de Stripe de CADA fotógrafo y pagos sin Stripe (CLABE, OXXO, WhatsApp).
 * La clave secreta se guarda cifrada con app_secret (mismo formato que PHP: AES-256-GCM, iv|tag|ct en base64).
 */
import crypto from 'node:crypto'
import { appUrl, config, fail, int, isEmail, nf, rid, time } from './core.js'
import { bookingPaid, enabledPayModes, getBooking, getUser, publicProfile, saveBooking, withPayments } from './data.js'

const cryptKey = () => crypto.createHash('sha256').update('stripe|' + config().app_secret).digest()

export function encryptSecret(plain) {
  const iv = crypto.randomBytes(12)
  const c = crypto.createCipheriv('aes-256-gcm', cryptKey(), iv)
  const ct = Buffer.concat([c.update(String(plain), 'utf8'), c.final()])
  return Buffer.concat([iv, c.getAuthTag(), ct]).toString('base64')
}
export function decryptSecret(encd) {
  try {
    const raw = Buffer.from(String(encd), 'base64')
    if (raw.length < 29) return null
    const d = crypto.createDecipheriv('aes-256-gcm', cryptKey(), raw.subarray(0, 12))
    d.setAuthTag(raw.subarray(12, 28))
    return Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString('utf8')
  } catch {
    return null
  }
}

export const demoPayments = () => !!config().demo_payments
export const stripeKey = (u) => (u?.stripe?.secret ? decryptSecret(u.stripe.secret) : null)
export const canCharge = (u) => !!stripeKey(u) || demoPayments()

/** Pagos sin Stripe: lo que el cliente puede ver, o null. */
export function manualPayInfo(u) {
  const b = u.bankInfo ?? {}
  const clabe = String(b.clabe ?? '').replace(/\D/g, '')
  const card = String(b.oxxoCard ?? '').replace(/\D/g, '')
  const wa = b.whatsappPay ? String(u.whatsapp ?? '').replace(/[^\d+]/g, '') : ''
  const info = {
    bank: clabe.length >= 16 ? { bank: String(b.bank ?? ''), holder: String(b.holder ?? ''), clabe } : null,
    oxxo: card.length >= 15 ? { card, bank: String(b.oxxoBank ?? ''), holder: String(b.holder ?? '') } : null,
    whatsapp: wa.replace(/\D/g, '').length >= 8 ? wa : null,
  }
  return info.bank || info.oxxo || info.whatsapp ? info : null
}

/** Opciones de pago reales: con Stripe o con pagos manuales se respetan; si no, solo "sin pago". */
export function payModesFor(u) {
  const modes = enabledPayModes(u.settings)
  if (!canCharge(u) && !manualPayInfo(u)) return ['later']
  return modes
}

/** Perfil que ve el público: sin datos internos (socios, planners, contrato, banco). */
export function visitorProfile(u) {
  const p = publicProfile(u)
  delete p.partners
  delete p.planners
  delete p.contractTemplate
  delete p.bankInfo
  p.reviews = (u.reviews ?? []).filter((r) => r.approved).map((r) => ({ name: r.name, rating: r.rating, text: r.text, createdAt: r.createdAt }))
  p.hasOnlinePayments = canCharge(u)
  p.manualPay = !p.hasOnlinePayments && manualPayInfo(u) !== null
  if (!p.hasOnlinePayments && !p.manualPay) p.settings = { ...p.settings, payOptions: { deposit: false, full: false, later: true } }
  return p
}

/** http_build_query() de PHP (anidado con corchetes; null se omite; true → 1). */
export function buildQuery(params, prefix = '') {
  const parts = []
  for (const [k, v] of Object.entries(params)) {
    if (v === null || v === undefined) continue
    const key = prefix ? `${prefix}[${k}]` : k
    if (typeof v === 'object') parts.push(buildQuery(v, key))
    else parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(v === true ? '1' : v === false ? '0' : String(v))}`)
  }
  return parts.filter(Boolean).join('&')
}

export async function stripeApi(key, method, path, params = {}) {
  const base = String(config().stripe_base || 'https://api.stripe.com').replace(/\/+$/, '')
  const qs = buildQuery(params)
  const res = await fetch(`${base}/v1/${path}${method === 'GET' && qs ? '?' + qs : ''}`, {
    method,
    headers: { Authorization: 'Bearer ' + key, 'Stripe-Version': '2024-06-20', ...(method === 'POST' ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) },
    body: method === 'POST' ? qs : undefined,
    signal: AbortSignal.timeout(25000),
  }).catch((e) => {
    throw new Error('Stripe: ' + e.message)
  })
  const data = await res.json().catch(() => ({}))
  if (res.status >= 400) throw new Error(data?.error?.message ?? `Stripe respondió ${res.status}`)
  return data
}

/**
 * Crea un cobro y devuelve la URL a la que se manda al cliente.
 * kind: 'reserva' | 'saldo' | 'extras'. successPath recibe {SESSION} donde va el id de la sesión.
 */
export async function createCheckout(u, b, amount, title, kind, successPath, cancelPath, extraMeta = {}) {
  const key = stripeKey(u)
  if (!key) {
    if (!demoPayments()) fail('Este estudio todavía no acepta pagos en línea.')
    return '/pago-demo?' + buildQuery({ b: b.id, kind, amount, next: successPath.replace('{SESSION}', 'demo'), ...extraMeta })
  }
  const session = await stripeApi(key, 'POST', 'checkout/sessions', {
    mode: 'payment',
    customer_email: isEmail(b.client?.email ?? '') ? b.client.email : null,
    client_reference_id: b.id,
    line_items: [{ quantity: 1, price_data: { currency: b.currency, unit_amount: amount, product_data: { name: title, description: `${u.displayName} · ${b.date}` } } }],
    metadata: { bookingId: b.id, kind, userId: u.id, ...extraMeta },
    success_url: appUrl() + successPath.replace('{SESSION}', '{CHECKOUT_SESSION_ID}'),
    cancel_url: appUrl() + cancelPath,
    expires_at: time() + 3600,
  })
  return session.url
}

let notifyFn = null
let mailConfirmFn = null
export function wirePayments(notify, mailBookingConfirmation) {
  notifyFn = notify
  mailConfirmFn = mailBookingConfirmation
}

/** Registra un pago (una sola vez por referencia) y ajusta el estado de la reserva. */
export async function recordOnlinePayment(b, amount, ref, note) {
  b = withPayments(b)
  if (b.payments.some((p) => (p.ref ?? '') === ref)) return b
  b.payments.push({ id: 'p' + rid(8), amount, date: new Date().toISOString().slice(0, 10), method: 'en línea', note, ref })
  b.amountPaid = bookingPaid(b)
  if (b.status === 'pending' || b.status === 'confirmed') b.status = 'paid'
  b.paymentRef = ref
  await saveBooking(b)
  if (notifyFn) await notifyFn(b.userId, 'payment', `Pago recibido: $${nf(amount / 100)} ${String(b.currency).toUpperCase()}`, `${b.client.name} · ${note}`, '/admin')
  if (note === 'Pago al reservar' && mailConfirmFn) {
    const owner = await getUser(b.userId)
    if (owner) await mailConfirmFn(owner, b)
  }
  return b
}

/** Verifica una sesión de Stripe y, si está pagada, registra el pago. Devuelve [ok, booking, metadata]. */
export async function confirmCheckout(u, sessionId) {
  const key = stripeKey(u)
  if (!key || !/^cs_[A-Za-z0-9_]+$/.test(sessionId)) return [false, null, {}]
  const s = await stripeApi(key, 'GET', 'checkout/sessions/' + sessionId)
  const meta = s.metadata ?? {}
  let b = meta.bookingId ? await getBooking(meta.bookingId) : null
  if (!b || b.userId !== u.id || (s.payment_status ?? '') !== 'paid') return [false, b, meta]
  const notes = { reserva: 'Pago al reservar', saldo: 'Pago de saldo en línea', extras: 'Fotos extra' }
  if ((meta.kind ?? '') === 'extras') {
    b = withPayments(b)
    if (!b.payments.some((p) => p.ref === s.id)) b.price = int(b.price) + int(s.amount_total)
  }
  b = await recordOnlinePayment(b, int(s.amount_total), s.id, notes[meta.kind ?? ''] ?? 'Pago en línea')
  return [true, b, meta]
}
