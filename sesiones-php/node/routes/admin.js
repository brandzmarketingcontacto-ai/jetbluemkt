/** Rutas del panel del fotógrafo y del super admin. */
import {
  appUrl, body, dec, empty, enc, esc, fail, float, gmYmd, int, time, isEmail, isObj, arr, log, mbLen, mbSubstr, nowIso, out, q, q1, query,
  rid, round, slugId, sqlDate, strIn, tx, Reply,
} from '../lib/core.js'
import {
  CURRENCIES, DEFAULT_CONTRACT, bookingPaid, buildUser, findPackage, galleryPrefix, galleryShort, getBooking, getGallery, getUser,
  getUserByEmail, handleTaken, insertUser, listBookings, listGalleries, normalizeUser, nowIn, passwordHash, planById, plans,
  profileImages, publicProfile, saveBooking, saveGallery, saveUser, storageUsed, updateBooking, validHandle, validTimeZone, withPayments,
} from '../lib/data.js'
import { downloadUrl, storageDelete, storageDeletePrefix, storageEnsureCors, uploadUrl } from '../lib/storage.js'
import { canCharge, demoPayments, encryptSecret, stripeApi } from '../lib/payments.js'
import { appSetting, notify } from '../lib/push.js'
import { MAIL_ACCOUNTS, mailAccountsRaw, mailCfg, mailEnabled, mailLayout, mailQuote, mailSend } from '../lib/mail.js'
import { chargeOut, getCharge, listCharges, recordChargePayment, saveCharge } from '../lib/charges.js'
import { FOUNDER_SLOTS, billingCheckout, billingConfirm, billingEnabled, founderUsed, platformBilling, platformKey, platformWebhookSecret } from '../lib/billing.js'
import { isSuper, planFor, requireSuper, requireUser, sa, tempPassword } from '../lib/auth.js'
import { cronKey } from './public.js'

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const TOKEN_ABC = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const cents = (v) => int(round(float(v ?? 0) * 100))

async function ownBooking(u, id) {
  const b = await getBooking(id)
  if (!b || b.userId !== u.id) fail('No encontrada', 404)
  return b
}
async function galleryOwned(u, id) {
  const g = await getGallery(u.id, id)
  if (!g) fail('No encontrada', 404)
  return g
}

/* ───────────── Planes otorgados por el super admin ───────────── */

/** Fecha + N meses (mismo resultado que strtotime("+N months") de PHP). */
export function addMonthsYmd(ymd, months) {
  const [y, m, d] = ymd.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1 + months, d)).toISOString().slice(0, 10)
}

/**
 * Pago manual: activa el plan desde hoy por N meses. Gratis no vence; la prueba dura 14 días.
 * No se permite si el usuario paga con tarjeta (la suscripción de Stripe lo sobrescribiría).
 */
export function grantManualPlan(u, planId, months) {
  const p = plans().find((x) => x.id === planId)
  if (!p) fail('Plan inválido')
  const cur = u.plan ?? {}
  if (cur.source === 'stripe' && ['active', 'trialing', 'past_due'].includes(cur.status ?? '') && !cur.cancelAtPeriodEnd) {
    fail('Este usuario paga con tarjeta (suscripción activa). Cancélala desde Stripe antes de darle un plan manual.')
  }
  const start = gmYmd()
  const n = Math.max(1, Math.min(60, int(months || 1)))
  let until = null
  if (p.id === 'trial') until = gmYmd(time() + 14 * 86400)
  else if (p.id !== 'gratis') until = addMonthsYmd(start, n)
  u.plan = { id: p.id, until, source: 'manual', startedAt: start, months: p.id === 'gratis' || p.id === 'trial' ? null : n, grantedAt: nowIso() }
  return u
}

/** Link de pago (Stripe Checkout, suscripción mensual o anual) para que el fotógrafo active su plan. */
async function adminPayLink(u, planId, cycle) {
  if (!(await billingEnabled())) fail('Para mandar link de pago primero conecta el Stripe de Focuss en "Cobro de suscripciones".')
  const p = plans().find((x) => x.id === planId)
  if (!p || int(p.monthly) <= 0) fail('Elige un plan de pago (Fundador, Pro o Estudio) para el link.')
  return billingCheckout(u, planId, cycle === 'yearly' ? 'yearly' : 'monthly', { fromAdmin: true })
}

/* ───────────── Contratos ───────────── */

export function moneyFmt(c, currency) {
  const sym = currency === 'eur' ? '€' : '$'
  const n = (c / 100).toFixed(c % 100 ? 2 : 0)
  const [i, d] = n.split('.')
  return sym + i.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (d ? '.' + d : '') + ' ' + String(currency).toUpperCase()
}

export function contractText(user, b) {
  const tpl = String(user.contractTemplate ?? '').trim() || DEFAULT_CONTRACT
  const paid = bookingPaid(b)
  const months = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
  const [y, m, d] = b.date.split('-').map(Number)
  const vars = {
    '{estudio}': user.displayName, '{cliente}': b.client.name, '{servicio}': b.serviceName,
    '{paquete}': b.packageName, '{fecha}': `${d} de ${months[m - 1]} de ${y}`, '{hora}': b.time,
    '{precio}': moneyFmt(int(b.price), b.currency), '{pagado}': moneyFmt(paid, b.currency),
    '{saldo}': moneyFmt(Math.max(0, int(b.price) - paid), b.currency), '{telefono}': b.client.phone ?? '',
    '{correo}': b.client.email ?? '',
  }
  // strtr(): una sola pasada, sin volver a reemplazar dentro de lo ya sustituido.
  return tpl.replace(/\{(estudio|cliente|servicio|paquete|fecha|hora|precio|pagado|saldo|telefono|correo)\}/g, (k) => String(vars[k]))
}

/* ───────────── Validación de perfil ───────────── */

const ascii = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\x00-\x7f]/g, '?')

export function cleanPlanners(list) {
  const o = []
  const codes = new Set()
  for (let p of arr(list).slice(0, 30)) {
    p = isObj(p) ? p : {}
    const name = strIn(p, 'name', 60)
    if (name === '') continue
    let code = String(p.code ?? '').replace(/[^a-z0-9-]/gi, '').toLowerCase() || ascii(name).replace(/[^a-z0-9]+/gi, '-').toLowerCase()
    code = code.slice(0, 30).replace(/^-+|-+$/g, '') || rid(6)
    while (codes.has(code)) code += rid(2)
    codes.add(code)
    o.push({ name, code, percent: Math.max(0, Math.min(50, round(float(p.percent ?? 10), 2))) })
  }
  return o
}

export function cleanPartners(list) {
  const o = []
  let sum = 0
  for (let p of arr(list).slice(0, 6)) {
    p = isObj(p) ? p : {}
    const name = strIn(p, 'name', 60)
    const pct = Math.max(0, Math.min(100, float(p.percent ?? 0)))
    if (name === '' || pct <= 0) continue
    sum += pct
    o.push({ name, percent: round(pct, 2) })
  }
  if (sum > 100.001) fail('Los porcentajes de los socios suman más de 100%.')
  return o
}

export async function cleanProfile(i, user) {
  const handle = strIn(i, 'handle', 40).toLowerCase()
  if (!validHandle(handle)) fail('Ese link no es válido. Usa 3–30 letras, números o guiones.')
  if (handle !== user.handle && (await handleTaken(handle, user.id))) fail('Ese link ya está en uso.', 409)
  const name = strIn(i, 'displayName', 80)
  if (mbLen(name) < 2) fail('Escribe tu nombre o el de tu marca.')
  const email = strIn(i, 'contactEmail', 200)
  if (email !== '' && !isEmail(email)) fail('Correo de contacto inválido.')

  const links = []
  for (const l of arr(i.links).slice(0, 10)) {
    const label = strIn(l, 'label', 40)
    let url = strIn(l, 'url', 300)
    if (label === '' || url === '') continue
    if (!/^https?:\/\//i.test(url)) url = `https://${url}`
    links.push({ label, url })
  }
  for (const k of ['avatarKey', 'coverKey']) {
    if (!empty(i[k]) && !String(i[k]).startsWith(`profiles/${user.id}/`)) fail('Imagen inválida')
  }

  const s = isObj(i.settings) ? i.settings : {}
  const clamp = (k, min, max) => Math.max(min, Math.min(max, int(s[k] ?? min)))
  const hours = {}
  const inHours = s.hours && typeof s.hours === 'object' ? s.hours : {}
  for (let d = 0; d <= 6; d++) {
    const r = inHours[d] ?? inHours[String(d)] ?? null
    if (Array.isArray(r) && r.length === 2 && /^\d{2}:\d{2}$/.test(String(r[0])) && /^\d{2}:\d{2}$/.test(String(r[1]))) {
      if (String(r[0]) >= String(r[1])) fail('Revisa el horario: la hora de cierre debe ser mayor a la de apertura.')
      hours[String(d)] = [String(r[0]), String(r[1])]
    } else hours[String(d)] = null
  }
  const pay = isObj(s.payOptions) ? s.payOptions : {}
  const payOptions = { deposit: !empty(pay.deposit), full: !empty(pay.full), later: !empty(pay.later) }
  if (!Object.values(payOptions).includes(true)) payOptions.later = true
  let tz = strIn(s, 'timeZone', 60)
  if (!validTimeZone(tz)) tz = 'America/Mexico_City'
  const currency = CURRENCIES.includes(s.currency) ? s.currency : 'mxn'
  const step = [15, 30, 60].includes(int(s.slotStepMin ?? 30)) ? int(s.slotStepMin) : 30

  const services = []
  const seen = new Set()
  for (let sv of arr(i.services).slice(0, 8)) {
    sv = isObj(sv) ? sv : {}
    const pkgs = []
    for (let p of arr(sv.packages).slice(0, 8)) {
      p = isObj(p) ? p : {}
      let pid = String(p.id ?? '').toLowerCase().replace(/[^a-z0-9-]/g, '')
      if (empty(pid)) pid = 'pkg-' + rid(6)
      if (seen.has(pid)) pid += '-' + rid(4)
      seen.add(pid)
      const features = arr(p.features).slice(0, 12).map((f) => mbSubstr(String(f ?? '').trim(), 0, 80)).filter((f) => !empty(f))
      pkgs.push({
        id: pid,
        name: strIn(p, 'name', 60) || 'Paquete',
        durationMin: Math.max(15, Math.min(1440, int(p.durationMin ?? 60))),
        price: Math.max(0, int(p.price ?? 0)),
        features,
        popular: !empty(p.popular),
        image: !empty(p.image) && String(p.image).startsWith(`profiles/${user.id}/`) ? String(p.image) : null,
      })
    }
    if (!pkgs.length) continue
    let sid = String(sv.id ?? '').toLowerCase().replace(/[^a-z0-9-]/g, '')
    if (empty(sid)) sid = 'srv-' + rid(6)
    services.push({ id: sid, name: strIn(sv, 'name', 60) || 'Servicio', description: strIn(sv, 'description', 200), packages: pkgs })
  }
  if (!services.length) fail('Agrega al menos un servicio con un paquete.')

  const bi = isObj(i.bankInfo) ? i.bankInfo : {}
  return {
    ...user,
    handle,
    displayName: name,
    kind: i.kind === 'brand' ? 'brand' : 'personal',
    bio: strIn(i, 'bio', 400),
    city: strIn(i, 'city', 80),
    contactEmail: email,
    phone: strIn(i, 'phone', 40),
    instagram: strIn(i, 'instagram', 60),
    whatsapp: strIn(i, 'whatsapp', 30),
    contractTemplate: mbSubstr(String(i.contractTemplate ?? '').trim(), 0, 20000),
    bankInfo: {
      bank: strIn(bi, 'bank', 60),
      holder: strIn(bi, 'holder', 100),
      clabe: strIn(bi, 'clabe', 30).replace(/[^0-9 ]/g, ''),
      oxxoCard: strIn(bi, 'oxxoCard', 30).replace(/[^0-9 ]/g, ''),
      oxxoBank: strIn(bi, 'oxxoBank', 60),
      whatsappPay: !empty(bi.whatsappPay),
    },
    partners: cleanPartners(i.partners ?? user.partners ?? []),
    planners: cleanPlanners(i.planners ?? user.planners ?? []),
    links,
    avatarKey: i.avatarKey ?? user.avatarKey ?? null,
    coverKey: i.coverKey ?? user.coverKey ?? null,
    settings: {
      payOptions,
      timeZone: tz,
      currency,
      depositPercent: clamp('depositPercent', 1, 100),
      holdMinutes: clamp('holdMinutes', 10, 240),
      bufferMin: clamp('bufferMin', 0, 240),
      slotStepMin: step,
      minLeadHours: clamp('minLeadHours', 0, 720),
      horizonDays: clamp('horizonDays', 7, 365),
      hours,
      blockedDates: arr(s.blockedDates).filter((d) => typeof d === 'string' && DATE_RE.test(d)),
    },
    services,
  }
}

/* ───────────── Rutas ───────────── */

export default function register(route) {
  route('GET', '/admin/bookings', async () => {
    const u = await requireUser()
    const n = await q1('SELECT COUNT(*) AS n FROM galleries WHERE user_id = ?', [u.id])
    out({
      bookings: (await listBookings(u.id)).map((b) => {
        b = withPayments(b)
        if (b.contract && b.contract.signature !== undefined && b.contract.signature !== null) b.contract.signature = true
        return b
      }),
      galleryCount: int(n.n),
      handle: u.handle, currency: u.settings.currency,
      timeZone: u.settings.timeZone, depositPercent: int(u.settings.depositPercent),
      canPayOnline: canCharge(u),
    })
  })

  route('PATCH', '/admin/bookings/([0-9a-z-]+)', async (id) => {
    const u = await requireUser()
    await ownBooking(u, id)
    const i = body()
    const patch = {}
    if (['pending', 'confirmed', 'paid', 'completed', 'cancelled'].includes(i.status)) patch.status = i.status
    if (i.amountPaid !== undefined && i.amountPaid !== null) patch.amountPaid = Math.max(0, int(i.amountPaid))
    out({ booking: withPayments(await updateBooking(id, patch)) })
  })

  route('POST', '/admin/bookings/([0-9a-z-]+)/payments', async (id) => {
    const u = await requireUser()
    let b = await ownBooking(u, id)
    const i = body()
    const amount = cents(i.amount)
    if (amount <= 0) fail('Escribe un monto mayor a cero.')
    const method = ['efectivo', 'transferencia', 'tarjeta', 'en línea', 'otro'].includes(i.method) ? i.method : 'efectivo'
    const date = DATE_RE.test(String(i.date ?? '')) ? i.date : nowIn(u.settings.timeZone).date
    b = withPayments(b)
    b.payments.push({ id: 'p' + rid(8), amount, date, method, note: strIn(i, 'note', 200) })
    b.amountPaid = bookingPaid(b)
    if (['pending', 'confirmed'].includes(b.status)) b.status = 'paid'
    await saveBooking(b)
    out({ booking: b })
  })

  route('DELETE', '/admin/bookings/([0-9a-z-]+)/payments', async (id) => {
    const u = await requireUser()
    let b = await ownBooking(u, id)
    const pid = query('pid')
    b = withPayments(b)
    b.payments = b.payments.filter((p) => p.id !== pid)
    b.amountPaid = bookingPaid(b)
    await saveBooking(b)
    out({ booking: b })
  })

  route('POST', '/admin/bookings/([0-9a-z-]+)/expenses', async (id) => {
    const u = await requireUser()
    const b = await ownBooking(u, id)
    const i = body()
    const concept = strIn(i, 'concept', 80)
    const amount = cents(i.amount)
    if (concept === '' || amount <= 0) fail('Escribe el concepto y un monto mayor a cero.')
    b.expenses = b.expenses ?? []
    b.expenses.push({ id: 'e' + rid(8), concept, amount, date: b.date })
    await saveBooking(b)
    out({ booking: withPayments(b) })
  })

  route('DELETE', '/admin/bookings/([0-9a-z-]+)/expenses', async (id) => {
    const u = await requireUser()
    const b = await ownBooking(u, id)
    const eid = query('eid')
    b.expenses = (b.expenses ?? []).filter((e) => e.id !== eid)
    await saveBooking(b)
    out({ booking: withPayments(b) })
  })

  route('POST', '/admin/bookings/([0-9a-z-]+)/contract', async (id) => {
    const u = await requireUser()
    const b = await ownBooking(u, id)
    if (b.contract?.signedAt) fail('Este contrato ya está firmado.')
    const token = b.contract?.token ?? rid(24, TOKEN_ABC)
    b.contract = { token, body: contractText(u, withPayments(b)), createdAt: nowIso() }
    await saveBooking(b)
    await q('INSERT IGNORE INTO contracts (token, booking_id, created_at) VALUES (?, ?, ?)', [token, b.id, sqlDate(nowIso())])
    out({ booking: withPayments(b) })
  })

  /* Entregas (galerías) */

  route('GET', '/admin/galleries', async () => {
    const u = await requireUser()
    const o = []
    for (const g of await listGalleries(u.id)) {
      const files = g.files ?? []
      let cover = files.find((f) => f.id === (g.coverId ?? null)) ?? null
      if (!cover) cover = files.find((f) => f.thumbKey) ?? null
      o.push({
        id: g.id, slug: g.slug, short: await galleryShort(g), title: g.title, clientName: g.clientName,
        createdAt: g.createdAt, published: !!g.published, hasPin: !!g.pinHash,
        photos: files.filter((f) => f.type === 'image').length,
        videos: files.filter((f) => f.type === 'video').length,
        coverUrl: cover ? downloadUrl(cover.thumbKey ?? cover.key) : null,
      })
    }
    out({ galleries: o })
  })

  route('POST', '/admin/galleries', async () => {
    const u = await requireUser()
    const b = body()
    const title = strIn(b, 'title', 120)
    const clientName = strIn(b, 'clientName', 120)
    if (title === '' || clientName === '') fail('Escribe el título y el cliente.')
    const plan = planFor(u)
    if (plan.maxGalleries !== null && plan.maxGalleries !== undefined) {
      const active = int((await q1('SELECT COUNT(*) AS n FROM galleries WHERE user_id = ?', [u.id])).n)
      if (active >= plan.maxGalleries) fail(`Tu plan ${plan.name} incluye ${plan.maxGalleries} galería. Borra la anterior o cambia de plan para crear más.`, 402)
    }
    let booking = !empty(b.bookingId) ? await getBooking(String(b.bookingId)) : null
    if (booking && booking.userId !== u.id) booking = null
    if (booking && booking.galleryId) out({ id: booking.galleryId })
    const email = strIn(b, 'clientEmail', 200)
    const g = {
      id: 'g' + rid(), userId: u.id, slug: slugId(), title, clientName,
      clientEmail: isEmail(email) ? email : null, message: strIn(b, 'message', 1000),
      bookingId: booking?.id ?? null, published: true, allowDownload: true,
      createdAt: nowIso(), updatedAt: nowIso(), files: [],
    }
    await saveGallery(g)
    if (booking) await updateBooking(booking.id, { galleryId: g.id })
    out({ id: g.id })
  })

  const GID = '(g[0-9a-z]{10})'

  route('GET', `/admin/galleries/${GID}`, async (id) => {
    const u = await requireUser()
    const g = await galleryOwned(u, id)
    const booking = g.bookingId ? await getBooking(g.bookingId) : null
    const files = (g.files ?? []).map((f) => ({ ...f, thumbUrl: f.thumbKey ? downloadUrl(f.thumbKey) : f.type === 'image' ? downloadUrl(f.key) : null }))
    const meta = { ...g }
    delete meta.files
    delete meta.pinHash
    meta.hasPin = !!g.pinHash
    meta.short = await galleryShort(g)
    out({ gallery: meta, files, bookingLabel: booking ? `${booking.serviceName} · ${booking.packageName} — ${booking.date}` : null })
  })

  route('PATCH', `/admin/galleries/${GID}`, async (id) => {
    const u = await requireUser()
    const g = await galleryOwned(u, id)
    const i = body()
    for (const [k, max] of [['title', 120], ['clientName', 120], ['message', 1000]]) {
      if (k in i) {
        const v = strIn(i, k, max)
        if (v === '' && k !== 'message') fail('Ese campo no puede quedar vacío.')
        g[k] = v
      }
    }
    if ('clientEmail' in i) {
      const e = strIn(i, 'clientEmail', 200)
      if (e !== '' && !isEmail(e)) fail('Correo inválido.')
      g.clientEmail = e || null
    }
    for (const k of ['published', 'allowDownload', 'lockUntilPaid', 'featured']) if (k in i) g[k] = !empty(i[k])
    if ('includedPhotos' in i) g.includedPhotos = i.includedPhotos === null || i.includedPhotos === '' ? null : Math.max(0, int(i.includedPhotos))
    if ('extraPrice' in i) g.extraPrice = Math.max(0, cents(i.extraPrice))
    if ('coverId' in i) g.coverId = String(i.coverId ?? '')
    if ('pin' in i) {
      if (i.pin === null) delete g.pinHash
      else if (/^\d{4,8}$/.test(String(i.pin))) g.pinHash = passwordHash(String(i.pin))
      else fail('El PIN debe tener 4–8 dígitos.')
    }
    await saveGallery(g)
    out({ ok: true })
  })

  route('DELETE', `/admin/galleries/${GID}`, async (id) => {
    const u = await requireUser()
    const g = await galleryOwned(u, id)
    await storageDeletePrefix(galleryPrefix(g))
    await q('DELETE FROM galleries WHERE id = ?', [g.id])
    if (g.bookingId) await updateBooking(g.bookingId, { galleryId: null })
    out({ ok: true })
  })

  route('POST', `/admin/galleries/${GID}/email`, async (id) => {
    const u = await requireUser()
    const g = await galleryOwned(u, id)
    if (!(await mailEnabled())) fail('El correo no está configurado en el servidor. Comparte el link por WhatsApp.')
    const to = strIn(body(), 'email', 200) || (g.clientEmail ?? '')
    if (!isEmail(to)) fail('Escribe el correo del cliente.')
    const ok = await mailSend(to, `Tu galería está lista: ${g.title}`, mailLayout(
      'Tu galería está lista',
      `<p>Hola ${esc(String(g.clientName).split(' ')[0])}, ya puedes ver y descargar tus fotos de <b>${esc(g.title)}</b>.</p>` + (g.message ? `<p>${esc(g.message)}</p>` : ''),
      'Ver mi galería', `${appUrl()}/g/` + (await galleryShort(g)), esc(u.displayName) + ' · enviado con focuss.online',
    ), u.contactEmail ?? null, u.displayName)
    if (!ok) fail('No se pudo enviar el correo. Revisa la configuración de correo.', 502)
    g.emailedAt = nowIso()
    await saveGallery(g)
    out({ ok: true })
  })

  route('POST', `/admin/galleries/${GID}/upload`, async (id) => {
    const u = await requireUser()
    const g = await galleryOwned(u, id)
    try {
      await storageEnsureCors()
    } catch (e) {
      log('CORS:', e.message)
    }
    const b = body()
    const name = strIn(b, 'name', 255)
    if (name === '') fail('Archivo inválido')
    const plan = planFor(u)
    const quota = plan.storageGb * 1024 ** 3
    if ((await storageUsed(u.id)) + Math.max(0, int(b.size ?? 0)) > quota) {
      fail(`Llegaste al límite de ${plan.storageGb} GB de tu plan ${plan.name}. Borra archivos o cambia de plan.`, 413)
    }
    const fileId = rid()
    const safe = name.replace(/[^\w.-]+/g, '-').replace(/-+/g, '-').slice(-80)
    const key = galleryPrefix(g) + `${fileId}-${safe}`
    const res = { fileId, key, uploadUrl: uploadUrl(key) }
    if (!empty(b.withThumb)) {
      res.thumbKey = galleryPrefix(g) + `thumbs/${fileId}.webp`
      res.thumbUploadUrl = uploadUrl(res.thumbKey)
    }
    if (!empty(b.withLarge)) {
      res.largeKey = galleryPrefix(g) + `large/${fileId}.webp`
      res.largeUploadUrl = uploadUrl(res.largeKey)
    }
    out(res)
  })

  route('POST', `/admin/galleries/${GID}/files`, async (id) => {
    const u = await requireUser()
    const input = arr(body().files).slice(0, 200)
    const added = await tx(async (conn) => {
      const [rows] = await conn.query('SELECT data FROM galleries WHERE id = ? AND user_id = ? FOR UPDATE', [id, u.id])
      if (!rows.length) fail('No encontrada', 404)
      const g = dec(rows[0].data)
      g.files = g.files ?? []
      const prefix = galleryPrefix(g)
      const existing = new Set(g.files.map((f) => f.id))
      const list = []
      for (let f of input) {
        f = isObj(f) ? f : {}
        if (!/^[0-9a-z]{10}$/.test(String(f.id ?? '')) || existing.has(f.id)) continue
        if (!String(f.key ?? '').startsWith(prefix)) continue
        if (!empty(f.thumbKey) && !String(f.thumbKey).startsWith(prefix)) continue
        if (!empty(f.largeKey) && !String(f.largeKey).startsWith(prefix)) continue
        const has = (k) => f[k] !== undefined && f[k] !== null
        const item = {
          id: f.id, key: f.key, thumbKey: f.thumbKey ?? null, largeKey: f.largeKey ?? null,
          name: mbSubstr(String(f.name ?? 'archivo'), 0, 255),
          type: ['image', 'video'].includes(f.type) ? f.type : 'other',
          mime: mbSubstr(String(f.mime ?? ''), 0, 120), size: Math.max(0, int(f.size ?? 0)),
          width: has('width') ? int(f.width) : null, height: has('height') ? int(f.height) : null,
          duration: has('duration') ? int(f.duration) : null, uploadedAt: nowIso(),
        }
        g.files.push(item)
        existing.add(item.id)
        list.push(item)
      }
      if (!g.coverId) {
        const img = g.files.find((f) => f.type === 'image')
        if (img) g.coverId = img.id
      }
      g.updatedAt = nowIso()
      await conn.query('UPDATE galleries SET data = ? WHERE id = ?', [enc(g), g.id])
      return list
    })
    out({ files: added })
  })

  route('DELETE', `/admin/galleries/${GID}/files`, async (id) => {
    const u = await requireUser()
    const g = await galleryOwned(u, id)
    const fileId = query('fileId')
    const file = (g.files ?? []).find((f) => f.id === fileId)
    if (!file) fail('Archivo no encontrado', 404)
    await storageDelete(file.key)
    if (file.thumbKey) await storageDelete(file.thumbKey)
    if (file.largeKey) await storageDelete(file.largeKey)
    g.files = g.files.filter((f) => f.id !== fileId)
    if ((g.coverId ?? null) === fileId) g.coverId = g.files.find((f) => f.type === 'image')?.id ?? null
    await saveGallery(g)
    out({ ok: true })
  })

  /* Avisos */

  route('GET', '/admin/notifications', async () => {
    const u = await requireUser()
    const rows = await q('SELECT id, type, title, body, url, read_at, created_at FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 40', [u.id])
    const unread = int((await q1('SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND read_at IS NULL', [u.id])).n)
    const devices = int((await q1('SELECT COUNT(*) AS n FROM push_subscriptions WHERE user_id = ?', [u.id])).n)
    out({
      notifications: rows.map((r) => ({
        id: int(r.id), type: r.type, title: r.title, body: r.body, url: r.url,
        read: r.read_at !== null, createdAt: String(r.created_at).replace(' ', 'T') + 'Z',
      })),
      unread,
      pushDevices: devices,
    })
  })

  route('POST', '/admin/notifications/read', async () => {
    const u = await requireUser()
    await q('UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL', [sqlDate(nowIso()), u.id])
    out({ ok: true })
  })

  route('POST', '/admin/push/subscribe', async () => {
    const u = await requireUser()
    const i = body()
    const endpoint = String(i.endpoint ?? '')
    const keys = isObj(i.keys) ? i.keys : {}
    if (!/^https:\/\//.test(endpoint) || empty(keys.p256dh) || empty(keys.auth)) fail('Suscripción inválida')
    await q('INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, created_at) VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE user_id = VALUES(user_id), p256dh = VALUES(p256dh), auth = VALUES(auth)',
      [u.id, mbSubstr(endpoint, 0, 600), String(keys.p256dh), String(keys.auth), sqlDate(nowIso())])
    await notify(u.id, 'push', 'Avisos activados en este dispositivo', 'Aquí te avisaremos de reservas, pagos y contratos.', '/admin')
    out({ ok: true })
  })

  route('DELETE', '/admin/push/subscribe', async () => {
    const u = await requireUser()
    await q('DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint = ?', [u.id, String(body().endpoint ?? '')])
    out({ ok: true })
  })

  /* Reseñas */

  route('PATCH', '/admin/reviews/(r[0-9a-z]{8})', async (rid_) => {
    const u = await requireUser()
    u.reviews = u.reviews ?? []
    let found = false
    for (const r of u.reviews) {
      if (r.id === rid_) {
        r.approved = !empty(body().approved)
        found = true
      }
    }
    if (!found) fail('No encontrada', 404)
    await saveUser(u)
    out({ reviews: u.reviews })
  })

  route('DELETE', '/admin/reviews/(r[0-9a-z]{8})', async (rid_) => {
    const u = await requireUser()
    u.reviews = (u.reviews ?? []).filter((r) => r.id !== rid_)
    await saveUser(u)
    out({ reviews: u.reviews })
  })

  /* Calendario */

  route('POST', '/admin/ical', async () => {
    const u = await requireUser()
    u.icalToken = rid(24)
    await saveUser(u)
    out({ url: `${appUrl()}/api/ical/${u.id}/${u.icalToken}.ics` })
  })

  route('GET', '/admin/ical', async () => {
    const u = await requireUser()
    out({ url: u.icalToken ? `${appUrl()}/api/ical/${u.id}/${u.icalToken}.ics` : null })
  })

  /* Links de cobro */

  route('GET', '/admin/charges', async () => {
    const u = await requireUser()
    const list = []
    for (const c of await listCharges(u.id)) list.push(await chargeOut(c))
    out({ charges: list, canPayOnline: canCharge(u), hasBank: !empty(u.bankInfo?.clabe) })
  })

  route('POST', '/admin/charges', async () => {
    const u = await requireUser()
    const i = body()
    let concept = strIn(i, 'concept', 120)
    let b = !empty(i.bookingId) ? await getBooking(String(i.bookingId)) : null
    if (b && b.userId !== u.id) b = null
    const followBalance = !!b && !empty(i.followBalance)
    const amount = followBalance ? Math.max(0, int(b.price) - bookingPaid(b)) : cents(i.amount)
    if (concept === '') concept = b ? `Saldo · ${b.serviceName} ${b.packageName}` : ''
    if (concept === '') fail('Escribe el concepto del cobro.')
    if (amount < 1000) fail(followBalance ? 'Esa reserva ya está liquidada.' : 'El monto mínimo es de $10.')
    const c = {
      id: 'k' + rid(10),
      userId: u.id,
      token: rid(16, TOKEN_ABC),
      concept,
      amount,
      currency: b?.currency ?? u.settings.currency,
      allowPartial: !empty(i.allowPartial),
      bookingId: b?.id ?? null,
      followBalance,
      clientName: strIn(i, 'clientName', 120) || (b?.client?.name ?? ''),
      clientPhone: strIn(i, 'clientPhone', 40) || (b?.client?.phone ?? ''),
      clientEmail: strIn(i, 'clientEmail', 200) || (b?.client?.email ?? ''),
      dueDate: DATE_RE.test(String(i.dueDate ?? '')) ? i.dueDate : null,
      status: 'open',
      payments: [],
      createdAt: nowIso(),
    }
    if (c.clientName === '') fail('Escribe el nombre del cliente.')
    await saveCharge(c)
    out({ charge: await chargeOut(c) })
  })

  const ownCharge = async (u, id) => {
    const c = await getCharge(id)
    if (!c || c.userId !== u.id) fail('No encontrado', 404)
    return c
  }

  route('POST', '/admin/charges/(k[0-9a-z]{10})/payments', async (id) => {
    const u = await requireUser()
    let c = await ownCharge(u, id)
    const i = body()
    const amount = cents(i.amount)
    if (amount <= 0) fail('Escribe un monto mayor a cero.')
    const method = ['efectivo', 'transferencia', 'tarjeta', 'otro'].includes(i.method) ? i.method : 'transferencia'
    c = await recordChargePayment(c, amount, 'm_' + rid(8), method)
    out({ charge: await chargeOut(c) })
  })

  route('PATCH', '/admin/charges/(k[0-9a-z]{10})', async (id) => {
    const u = await requireUser()
    const c = await ownCharge(u, id)
    const i = body()
    if ('cancelled' in i) c.status = !empty(i.cancelled) ? 'cancelled' : 'open'
    await saveCharge(c)
    out({ charge: await chargeOut(c) })
  })

  route('DELETE', '/admin/charges/(k[0-9a-z]{10})', async (id) => {
    const u = await requireUser()
    const c = await ownCharge(u, id)
    if (!empty(c.payments)) fail('Tiene pagos registrados. Cancélalo en lugar de borrarlo.')
    await q('DELETE FROM charges WHERE id = ?', [id])
    out({ ok: true })
  })

  /* Suscripción del fotógrafo a Focuss */

  route('GET', '/admin/billing', async () => {
    let u = await requireUser()
    if (query('session_id')) {
      try {
        u = await billingConfirm(u, query('session_id'))
      } catch (e) {
        log('billing confirm:', e.message)
      }
    }
    const p = u.plan ?? {}
    out({
      plan: planFor(u),
      enabled: await billingEnabled(),
      plans: plans().filter((x) => int(x.monthly) > 0),
      founderLeft: Math.max(0, FOUNDER_SLOTS - (await founderUsed())),
      subscription: p.source === 'stripe' ? { status: p.status ?? null, cycle: p.cycle ?? 'monthly', cancelAtPeriodEnd: !!p.cancelAtPeriodEnd, renewsOn: p.until ?? null, planId: p.id } : null,
      usageBytes: await storageUsed(u.id),
    })
  })

  route('POST', '/admin/billing/checkout', async () => {
    const u = await requireUser()
    if (isSuper(u)) fail('El super admin no necesita plan.')
    const i = body()
    out({ url: await billingCheckout(u, String(i.plan ?? ''), i.cycle === 'yearly' ? 'yearly' : 'monthly') })
  })

  route('POST', '/admin/billing/portal', async () => {
    const u = await requireUser()
    const customer = u.plan?.customerId ?? null
    if (!(await billingEnabled()) || !customer) fail('No tienes una suscripción con tarjeta.')
    const s = await stripeApi(await platformKey(), 'POST', 'billing_portal/sessions', { customer, return_url: appUrl() + '/admin/plan' })
    out({ url: s.url })
  })

  /* Stripe de la plataforma (super admin) */

  route('GET', '/super/billing', async () => {
    await requireSuper()
    const key = await platformKey()
    const subs = { active: 0, mrr: 0 }
    for (const r of await q('SELECT data FROM users')) {
      const p = dec(r.data).plan ?? {}
      if (p.source !== 'stripe' || !['active', 'trialing', 'past_due'].includes(p.status ?? '')) continue
      subs.active++
      const plan = planById(p.id)
      subs.mrr += p.cycle === 'yearly' ? int(round((plan.yearly / 12) * 100)) : int(plan.monthly) * 100
    }
    out({
      connected: !!key,
      hint: key ? key.slice(0, 8) + '…' + key.slice(-4) : null,
      mode: key ? (key.includes('_test_') ? 'test' : 'live') : null,
      hasWebhook: !!(await platformWebhookSecret()),
      webhookUrl: appUrl() + '/api/stripe/webhook',
      founderUsed: await founderUsed(),
      founderSlots: FOUNDER_SLOTS,
      subscribers: subs.active,
      mrr: subs.mrr,
    })
  })

  route('PUT', '/super/billing', async () => {
    await requireSuper()
    const i = body()
    const cur = await platformBilling()
    const secret = String(i.secret ?? '').trim()
    const webhook = String(i.webhook ?? '').trim()
    if (secret !== '') {
      if (!/^(sk|rk)_(live|test)_[A-Za-z0-9]{10,}$/.test(secret)) fail('Esa no parece una clave secreta de Stripe (empieza con sk_live_ o sk_test_).')
      try {
        await stripeApi(secret, 'GET', 'balance')
      } catch (e) {
        fail('Stripe rechazó la clave: ' + e.message)
      }
      cur.secret = encryptSecret(secret)
    }
    if (webhook !== '') {
      if (!webhook.startsWith('whsec_')) fail('El secreto del webhook empieza con whsec_.')
      cur.webhook = encryptSecret(webhook)
    }
    await appSetting('platform_stripe', JSON.stringify(Object.keys(cur).length ? cur : []))
    out({ ok: true })
  })

  route('DELETE', '/super/billing', async () => {
    await requireSuper()
    await appSetting('platform_stripe', '{}')
    out({ ok: true })
  })

  /* Correos de la plataforma (super admin) */

  route('GET', '/super/mail', async () => {
    await requireSuper()
    const rawAcc = await mailAccountsRaw()
    const accounts = {}
    for (const k of MAIL_ACCOUNTS) {
      const a = rawAcc[k] ?? null
      const cfg = await mailCfg(k)
      accounts[k] = {
        from: a?.from ?? '', fromName: a?.fromName ?? '', host: a?.host ?? 'smtp.hostinger.com',
        port: int(a?.port ?? 465), user: a?.user ?? '', hasPass: !empty(a?.pass),
        source: a && a.from ? 'panel' : cfg ? (k === 'notifications' ? 'config' : 'notifications') : 'none',
        effective: cfg?.from ?? null,
      }
    }
    let domain = null
    try {
      domain = new URL(appUrl()).hostname
    } catch {}
    out({ accounts, domain })
  })

  route('PUT', '/super/mail', async () => {
    await requireSuper()
    const i = body()
    const k = String(i.account ?? '')
    if (!MAIL_ACCOUNTS.includes(k)) fail('Cuenta no válida.')
    const from = strIn(i, 'from', 120).toLowerCase()
    if (!isEmail(from)) fail('Escribe un correo válido (ej. cotizaciones@focuss.online).')
    const host = strIn(i, 'host', 120)
    if (host !== '' && !/^[a-z0-9.-]+$/i.test(host)) fail('Servidor SMTP no válido.')
    const port = int(i.port ?? 465)
    if (![465, 587, 25, 2525].includes(port)) fail('Puerto no válido (465 o 587).')
    const rawAcc = await mailAccountsRaw()
    const cur = rawAcc[k] ?? {}
    const pass = String(i.pass ?? '')
    rawAcc[k] = {
      from, fromName: strIn(i, 'fromName', 80) || 'Focuss', host: host || 'smtp.hostinger.com', port,
      user: strIn(i, 'user', 120).toLowerCase() || from,
      pass: pass !== '' ? encryptSecret(pass) : (cur.pass ?? ''),
    }
    await appSetting('mail_accounts', JSON.stringify(rawAcc))
    out({ ok: true })
  })

  route('DELETE', '/super/mail/(notifications|quotes)', async (k) => {
    await requireSuper()
    const rawAcc = await mailAccountsRaw()
    delete rawAcc[k]
    await appSetting('mail_accounts', JSON.stringify(Object.keys(rawAcc).length ? rawAcc : []))
    out({ ok: true })
  })

  route('POST', '/super/mail/test', async () => {
    await requireSuper()
    const i = body()
    const k = MAIL_ACCOUNTS.includes(i.account) ? i.account : 'notifications'
    const to = strIn(i, 'to', 200).toLowerCase()
    if (!isEmail(to)) fail('Escribe a qué correo mandar la prueba.')
    if (!(await mailEnabled(k))) fail('Primero guarda la cuenta.')
    let ok
    try {
      ok = await mailSend(to, 'Prueba de correo · Focuss', mailLayout('¡Funciona!', `<p>Este correo salió de <b>${esc((await mailCfg(k)).from)}</b>.</p>`), null, null, k, [], true)
    } catch (e) {
      fail('No se pudo enviar: ' + e.message, 502)
    }
    if (!ok) fail('El servidor no aceptó el correo.', 502)
    out({ ok: true })
  })

  /* Cotizaciones por correo (fotógrafo) */

  route('POST', '/admin/quotes/email', async () => {
    const u = await requireUser()
    const i = body()
    const to = strIn(i, 'to', 200).toLowerCase()
    if (!isEmail(to)) fail('Escribe el correo del cliente.')
    if (!(await mailEnabled('quotes'))) fail('El correo de cotizaciones aún no está configurado. Mándala por WhatsApp o descarga el PDF.')
    const text = mbSubstr(String(i.text ?? '').trim(), 0, 4000)
    if (text === '') fail('La cotización está vacía.')
    let pdf = null
    if (!empty(i.pdf)) {
      const s = String(i.pdf)
      pdf = /^[A-Za-z0-9+/]*={0,2}$/.test(s.replace(/\s+/g, '')) ? Buffer.from(s, 'base64') : null
      if (!pdf || pdf.subarray(0, 4).toString('latin1') !== '%PDF' || pdf.length > 4 * 1024 * 1024) fail('PDF no válido.')
    }
    // Límite diario para que nadie use el correo de la plataforma para spam.
    const day = gmYmd()
    const sent = (u.quoteMail?.day ?? '') === day ? int(u.quoteMail.count) : 0
    if (sent >= 40) fail('Llegaste al límite de 40 cotizaciones por correo hoy.', 429)
    const found = findPackage(u.services, strIn(i, 'packageId', 60))
    const link = found ? `${appUrl()}/${u.handle}?paquete=${found[1].id}` : `${appUrl()}/${u.handle}`
    let ok
    try {
      ok = await mailQuote(u, to, strIn(i, 'clientName', 100), text, link, pdf, true)
    } catch {
      fail('No se pudo enviar el correo. Intenta de nuevo o mándala por WhatsApp.', 502)
    }
    if (!ok) fail('No se pudo enviar el correo.', 502)
    u.quoteMail = { day, count: sent + 1 }
    await saveUser(u)
    out({ ok: true, from: (await mailCfg('quotes')).from })
  })

  /* Stripe del fotógrafo */

  route('GET', '/admin/payments', async () => {
    const u = await requireUser()
    out({ connected: !empty(u.stripe?.secret), hint: u.stripe?.hint ?? null, mode: u.stripe?.mode ?? null, demo: demoPayments() })
  })

  route('PUT', '/admin/payments', async () => {
    const u = await requireUser()
    const secret = String(body().secret ?? '').trim()
    if (!/^(sk|rk)_(live|test)_[A-Za-z0-9]{10,}$/.test(secret)) fail('Pega tu clave secreta de Stripe (empieza con sk_live_ o rk_live_).')
    try {
      await stripeApi(secret, 'GET', 'checkout/sessions', { limit: 1 })
    } catch (e) {
      fail('Stripe rechazó la clave: ' + e.message)
    }
    u.stripe = { secret: encryptSecret(secret), hint: secret.slice(0, 8) + '…' + secret.slice(-4), mode: secret.includes('_live_') ? 'live' : 'test', connectedAt: nowIso() }
    await saveUser(u)
    out({ connected: true, hint: u.stripe.hint, mode: u.stripe.mode })
  })

  route('DELETE', '/admin/payments', async () => {
    const u = await requireUser()
    delete u.stripe
    await saveUser(u)
    out({ connected: false })
  })

  /* Perfil */

  route('GET', '/admin/profile', async () => {
    const u = await requireUser()
    out({ profile: publicProfile(u), images: profileImages(u), defaultContract: DEFAULT_CONTRACT })
  })

  route('PATCH', '/admin/profile', async () => {
    const u = await requireUser()
    let next = await cleanProfile(body(), u)
    await saveUser(next)
    next = normalizeUser(next)
    out({ profile: publicProfile(next), images: profileImages(next) })
  })

  route('POST', '/admin/profile/image', async () => {
    const u = await requireUser()
    const kind = String(body().kind ?? '')
    if (!['avatar', 'cover', 'package'].includes(kind)) fail('Tipo inválido')
    try {
      await storageEnsureCors()
    } catch (e) {
      log('CORS:', e.message)
    }
    const key = `profiles/${u.id}/${kind}-` + rid() + '.webp'
    out({ key, uploadUrl: uploadUrl(key) })
  })

  /* Super admin: usuarios */

  route('GET', '/super/users', async () => {
    await requireSuper()
    const counts = { bookings: {}, galleries: {} }
    for (const r of await q('SELECT user_id, COUNT(*) AS n FROM bookings GROUP BY user_id')) counts.bookings[r.user_id] = int(r.n)
    for (const r of await q('SELECT user_id, COUNT(*) AS n FROM galleries GROUP BY user_id')) counts.galleries[r.user_id] = int(r.n)
    const rows = []
    for (const r of await q('SELECT data FROM users ORDER BY created_at DESC')) {
      const u = dec(r.data)
      rows.push({
        id: u.id, handle: u.handle, displayName: u.displayName, kind: u.kind,
        email: u.email, createdAt: u.createdAt, suspended: !!u.suspended,
        isSuper: isSuper(u), bookings: counts.bookings[u.id] ?? 0, galleries: counts.galleries[u.id] ?? 0,
        plan: planFor(u), usageBytes: await storageUsed(u.id),
      })
    }
    out({ users: rows, plans: plans(), cronUrl: appUrl() + '/api/cron?key=' + cronKey() })
  })

  route('POST', '/super/users', async () => {
    await requireSuper()
    const b = body()
    const name = strIn(b, 'displayName', 80)
    const handle = strIn(b, 'handle', 40).toLowerCase()
    const email = strIn(b, 'email', 200).toLowerCase()
    let password = String(b.password ?? '')
    if (mbLen(name) < 2 || !isEmail(email)) fail('Revisa el nombre y el correo.')
    if (password !== '' && Buffer.byteLength(password) < 8) fail('La contraseña debe tener al menos 8 caracteres.')
    if (!validHandle(handle)) fail('Link inválido. Usa 3–30 letras, números o guiones.')
    if (await handleTaken(handle)) fail('Ese link ya está en uso.', 409)
    if (email === String(sa().email ?? '').toLowerCase() || (await getUserByEmail(email))) fail('Ya existe una cuenta con ese correo.', 409)
    const payment = b.payment === 'link' ? 'link' : 'manual'
    const planId = String(b.plan ?? 'trial')
    if (!plans().some((p) => p.id === planId)) fail('Plan inválido')
    if (payment === 'link') {
      if (!(await billingEnabled())) fail('Para mandar link de pago primero conecta el Stripe de Focuss en "Cobro de suscripciones".')
      if (!plans().some((p) => p.id === planId && int(p.monthly) > 0)) fail('Elige un plan de pago (Fundador, Pro o Estudio) para el link.')
    }
    password = password || tempPassword()
    let u = buildUser(name, String(b.kind ?? 'personal'), handle, email, password)
    // Pago manual: el plan queda activo desde hoy. Link: empieza en prueba y se activa al pagar.
    if (payment === 'manual' && planId !== 'trial') u = grantManualPlan(u, planId, b.months)
    await insertUser(u)
    let payLink = null
    let payLinkError = null
    if (payment === 'link') {
      try {
        payLink = await adminPayLink(u, planId, b.cycle)
      } catch (e) {
        if (e instanceof Reply) payLinkError = JSON.parse(e.body).error
        else payLinkError = e.message
      }
    }
    out({
      user: { id: u.id, handle: u.handle, displayName: u.displayName, kind: u.kind, email: u.email, createdAt: u.createdAt },
      password, plan: planFor(u), payLink, payLinkError,
    })
  })

  route('PATCH', '/super/users/(u[0-9a-z]{10})', async (id) => {
    await requireSuper()
    const u = await getUser(id)
    if (!u) fail('No encontrado', 404)
    const i = body()
    if ('suspended' in i) {
      if (isSuper(u)) fail('No puedes desactivar al super admin.')
      u.suspended = !empty(i.suspended)
    }
    if (i.plan !== undefined && i.plan !== null) {
      const pid = String(i.plan)
      if (!plans().some((p) => p.id === pid)) fail('Plan inválido')
      if (i.months !== undefined && i.months !== null) grantManualPlan(u, pid, i.months)
      else {
        const until = DATE_RE.test(String(i.until ?? '')) ? i.until : null
        u.plan = { ...(u.plan ?? {}), id: pid, until }
      }
    }
    await saveUser(u)
    out({ ok: true, plan: planFor(u) })
  })

  /** Link de pago con tarjeta para activar (o renovar) el plan de un usuario. */
  route('POST', '/super/users/(u[0-9a-z]{10})/pay-link', async (id) => {
    await requireSuper()
    const u = await getUser(id)
    if (!u) fail('No encontrado', 404)
    if (isSuper(u)) fail('El super admin no necesita plan.')
    const i = body()
    out({ url: await adminPayLink(u, String(i.plan ?? ''), String(i.cycle ?? 'monthly')) })
  })

  route('POST', '/super/users/(u[0-9a-z]{10})/password', async (id) => {
    await requireSuper()
    const u = await getUser(id)
    if (!u) fail('No encontrado', 404)
    if (isSuper(u)) fail('La contraseña del super admin se cambia en config.json (o api/config.php).')
    const password = tempPassword()
    u.passwordHash = passwordHash(password)
    await saveUser(u)
    out({ password })
  })
}
