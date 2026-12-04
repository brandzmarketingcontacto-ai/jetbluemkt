/**
 * Links de cobro /p/{token}. Ligados a reserva → cada pago es abono de la reserva; sueltos → se guardan en el cobro.
 */
import { appUrl, dec, enc, fail, gmYmd, int, isEmail, nf, nowIso, q, q1, rid, sqlDate, time } from './core.js'
import { bookingPaid, dateLabel, getBooking, saveBooking, withPayments } from './data.js'
import { demoPayments, recordOnlinePayment, stripeApi, stripeKey } from './payments.js'
import { notify } from './push.js'

export async function saveCharge(c) {
  await q('INSERT INTO charges (id, user_id, token, data, created_at) VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE data = VALUES(data)',
    [c.id, c.userId, c.token, enc(c), sqlDate(c.createdAt)])
}
export async function getCharge(id) {
  const r = await q1('SELECT data FROM charges WHERE id = ?', [id])
  return r ? dec(r.data) : null
}
export async function getChargeByToken(token) {
  const r = await q1('SELECT data FROM charges WHERE token = ?', [token])
  return r ? dec(r.data) : null
}
export async function listCharges(userId) {
  return (await q('SELECT data FROM charges WHERE user_id = ? ORDER BY created_at DESC', [userId])).map((r) => dec(r.data))
}

/** Monto total, pagado y pendiente. Ligado a reserva con followBalance: el pendiente es el saldo de la reserva. */
export async function chargeState(c) {
  const paid = (c.payments ?? []).reduce((s, p) => s + int(p.amount), 0)
  const b = c.bookingId ? await getBooking(c.bookingId) : null
  let remaining = Math.max(0, int(c.amount) - paid)
  if (b && c.followBalance) remaining = Math.max(0, int(b.price) - bookingPaid(b))
  const status = c.status === 'cancelled' ? 'cancelled' : remaining <= 0 ? 'paid' : paid > 0 ? 'partial' : 'open'
  return { paid, remaining, status, booking: b }
}

export async function chargeOut(c, admin = true) {
  const st = await chargeState(c)
  const o = { ...c }
  delete o.booking
  o.paid = st.paid
  o.remaining = st.remaining
  o.status = st.status
  o.url = `${appUrl()}/p/${c.token}`
  if (st.booking) o.bookingLabel = `${st.booking.serviceName} · ${st.booking.packageName} · ${dateLabel(st.booking.date)}`
  if (!admin) for (const k of ['payments', 'userId', 'clientPhone', 'clientEmail', 'notes']) delete o[k]
  return o
}

/** Registra un pago (idempotente por referencia) en el cobro y, si aplica, en la reserva. */
export async function recordChargePayment(c, amount, ref, method) {
  if ((c.payments ?? []).some((p) => (p.ref ?? '') === ref)) return c
  c.payments = [...(c.payments ?? []), { id: 'p' + rid(8), amount, date: gmYmd(), method, ref }]
  let b = c.bookingId ? await getBooking(c.bookingId) : null
  if (b) {
    if (method === 'en línea') await recordOnlinePayment(b, amount, ref, `Link de cobro: ${c.concept}`)
    else {
      b = withPayments(b)
      b.payments.push({ id: 'p' + rid(8), amount, date: gmYmd(), method, note: `Link de cobro: ${c.concept}`, ref })
      b.amountPaid = bookingPaid(b)
      if (b.status === 'pending' || b.status === 'confirmed') b.status = 'paid'
      await saveBooking(b)
    }
  } else if (method === 'en línea') {
    await notify(c.userId, 'payment', `Pago recibido: $${nf(amount / 100)} ${String(c.currency).toUpperCase()}`, `${c.clientName} · ${c.concept}`, '/admin/finanzas')
  }
  if ((await chargeState(c)).remaining <= 0 && !c.paidAt) c.paidAt = nowIso()
  await saveCharge(c)
  return c
}

/** Abre Stripe Checkout para un cobro. */
export async function chargeCheckout(u, c, amount) {
  const key = stripeKey(u)
  if (!key) {
    if (!demoPayments()) fail('Este estudio todavía no acepta pagos con tarjeta.')
    return `/pago-demo?charge=${c.token}&amount=${amount}`
  }
  const s = await stripeApi(key, 'POST', 'checkout/sessions', {
    mode: 'payment',
    customer_email: isEmail(c.clientEmail ?? '') ? c.clientEmail : null,
    client_reference_id: c.id,
    line_items: [{ quantity: 1, price_data: { currency: c.currency, unit_amount: amount, product_data: { name: c.concept, description: u.displayName } } }],
    metadata: { chargeId: c.id, userId: u.id },
    success_url: `${appUrl()}/p/${c.token}?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${appUrl()}/p/${c.token}`,
    expires_at: time() + 3600,
  })
  return s.url
}

export async function confirmChargeCheckout(u, c, sessionId) {
  const key = stripeKey(u)
  if (!key || !/^cs_[A-Za-z0-9_]+$/.test(sessionId)) return c
  const s = await stripeApi(key, 'GET', 'checkout/sessions/' + sessionId)
  if ((s.metadata?.chargeId ?? '') !== c.id || (s.payment_status ?? '') !== 'paid') return c
  return recordChargePayment(c, int(s.amount_total), s.id, 'en línea')
}
