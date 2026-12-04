/** Rutas públicas: salud, sesión, tarjeta, reservas, galería del cliente, contratos, cobros, cron. */
import { createHash } from 'node:crypto'
import {
  appUrl, body, ctx, dec, enc, esc, fail, float, hashEquals, hmacSign, int, isEmail, mbLen, mbSubstr, nf, nowIso, out, q, q1,
  query, raw, rid, sleep, startSession, strIn, time, ts, tx, log, destroySession, empty, db, Reply,
} from '../lib/core.js'
import {
  addDays, amountFor, availableSlots, bookingPaid, buildUser, dateLabel, findPackage, getBooking, getGalleryBySlug, getUser,
  getUserByEmail, getUserByHandle, handleTaken, insertUser, listBookings, newBookingId, nowIn, passwordHash, passwordVerify, plannerByCode,
  plans, profileImages, publicProfile, saveBooking, saveGallery, saveUser, storageUsed, validHandle, withMarkup, withPayments,
} from '../lib/data.js'
import { downloadUrl, handleLocalStorage, storageEnsureCors, storageKind, storageList } from '../lib/storage.js'
import { canCharge, confirmCheckout, createCheckout, demoPayments, manualPayInfo, payModesFor, recordOnlinePayment, visitorProfile } from '../lib/payments.js'
import { notify, vapidKeys } from '../lib/push.js'
import { mailBookingConfirmation, mailCfg, mailClientReminder, mailEnabled, mailLayout, mailSend } from '../lib/mail.js'
import { chargeCheckout, chargeOut, chargeState, confirmChargeCheckout, getChargeByToken, recordChargePayment, saveCharge } from '../lib/charges.js'
import { billingCron, handleBillingWebhook } from '../lib/billing.js'
import { currentUser, isSuper, loginAs, planFor, sa } from '../lib/auth.js'

export const cronKey = () => hmacSign('cron').slice(0, 24)
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const clientIp = () => ctx().req.headers['x-forwarded-for'] ?? ctx().req.socket.remoteAddress ?? ''

export default function register(route) {
  route('GET', '/health', async () => {
    const o = { ok: true }
    try {
      const r = await q1('SELECT COUNT(*) AS n FROM users')
      o.database = { kind: 'mysql', users: int(r.n) }
    } catch (e) {
      o.ok = false
      o.database = { error: e.message }
    }
    try {
      await storageList('profiles/__health__/')
      o.storage = { kind: storageKind(), ok: true, cors: await storageEnsureCors() }
    } catch (e) {
      o.ok = false
      o.storage = { kind: storageKind(), error: e.message }
    }
    const cfg = await mailCfg()
    o.mail = cfg ? (cfg.smtp?.pass ? 'smtp' : 'sendmail') : 'off'
    const qc = await mailCfg('quotes')
    o.mailQuotes = qc ? qc.from : 'off'
    o.node = process.version
    out(o, o.ok ? 200 : 500)
  })

  route('GET', '/plans', () => out({ plans: plans().filter((p) => (p.public ?? true) !== false), currency: 'MXN' }))

  route('GET', '/local-storage', handleLocalStorage)
  route('PUT', '/local-storage', handleLocalStorage)

  /* Sesión */

  route('GET', '/me', async () => {
    const u = await currentUser()
    if (!u) out({ user: null })
    out({
      user: { ...publicProfile(u), email: u.email, isSuper: isSuper(u) },
      images: profileImages(u),
      plan: planFor(u),
      usage: { bytes: await storageUsed(u.id) },
    })
  })

  route('POST', '/auth/signup', async () => {
    const b = body()
    const name = strIn(b, 'displayName', 80)
    const handle = strIn(b, 'handle', 40).toLowerCase()
    const email = strIn(b, 'email', 200).toLowerCase()
    const password = String(b.password ?? '')
    if (mbLen(name) < 2 || !isEmail(email) || Buffer.byteLength(password) < 8) fail('Revisa los datos. La contraseña debe tener al menos 8 caracteres.')
    if (!validHandle(handle)) fail('Ese link no es válido. Usa 3–30 letras, números o guiones.')
    if (await handleTaken(handle)) fail('Ese link ya está en uso.', 409)
    if (email === String(sa().email ?? '').toLowerCase() || (await getUserByEmail(email))) fail('Ya existe una cuenta con ese correo.', 409)
    const u = buildUser(name, String(b.kind ?? 'personal'), handle, email, password)
    await insertUser(u)
    await loginAs(u)
    out({ ok: true })
  })

  route('POST', '/auth/login', async () => {
    const b = body()
    let id = strIn(b, 'email', 200).toLowerCase()
    const password = String(b.password ?? '')
    const s = sa()
    const superLogin = !!s.password && (id === String(s.user ?? 'admin').toLowerCase() || id === String(s.email ?? '').toLowerCase())
    if (superLogin) id = String(s.email).toLowerCase()
    let u = id ? await getUserByEmail(id) : null

    if (superLogin && hashEquals(String(s.password), password)) {
      // Si el correo del super admin cambió (p. ej. nuevo dominio), se conserva su misma cuenta.
      if (!u) {
        for (const old of [].concat(s.oldEmails ?? [])) {
          u = await getUserByEmail(String(old).toLowerCase())
          if (u) {
            u.email = id
            await saveUser(u)
            break
          }
        }
      }
      if (!u) {
        let handle = 'focuss'
        for (const h of ['focuss', 'focuss-studio', 'focuss-admin']) {
          if (!(await handleTaken(h))) {
            handle = h
            break
          }
        }
        u = buildUser('Focuss', 'brand', handle, id, password)
        await insertUser(u)
      } else if (!passwordVerify(password, u.passwordHash)) {
        u.passwordHash = passwordHash(password)
        u.suspended = false
        await saveUser(u)
      }
    } else if (!u || password === '' || !passwordVerify(password, u.passwordHash)) {
      await sleep(400)
      fail('Usuario o contraseña incorrectos', 401)
    }
    if (u.suspended) fail('Esta cuenta está desactivada. Contacta al administrador.', 403)
    await loginAs(u)
    out({ ok: true })
  })

  route('POST', '/auth/forgot', async () => {
    const email = strIn(body(), 'email', 200).toLowerCase()
    if (!(await mailEnabled())) out({ ok: true, mail: false })
    const u = isEmail(email) ? await getUserByEmail(email) : null
    if (u && !u.suspended && !isSuper(u)) {
      const token = rid(32, 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789')
      u.reset = { hash: sha256(token), exp: time() + 3600 }
      await saveUser(u)
      const link = `${appUrl()}/restablecer?u=${u.id}&t=${token}`
      await mailSend(u.email, 'Restablece tu contraseña de Focuss', mailLayout(
        'Restablece tu contraseña',
        `<p>Recibimos una solicitud para cambiar la contraseña de <b>${esc(u.displayName)}</b>. El link vence en 1 hora.</p><p>Si no fuiste tú, ignora este correo.</p>`,
        'Crear contraseña nueva', link,
      ))
    }
    await sleep(300)
    out({ ok: true, mail: true })
  })

  route('POST', '/auth/reset', async () => {
    const i = body()
    const u = await getUser(String(i.u ?? ''))
    const t = String(i.t ?? '')
    const password = String(i.password ?? '')
    if (!u || !u.reset || u.reset.exp < time() || !hashEquals(u.reset.hash, sha256(t))) fail('El link no es válido o ya venció. Pide uno nuevo.')
    if (Buffer.byteLength(password) < 8) fail('La contraseña debe tener al menos 8 caracteres.')
    u.passwordHash = passwordHash(password)
    delete u.reset
    await saveUser(u)
    await loginAs(u)
    out({ ok: true })
  })

  route('POST', '/auth/logout', async () => {
    await destroySession()
    out({ ok: true })
  })

  route('GET', '/handles', async () => {
    const h = query('h').toLowerCase()
    if (!validHandle(h)) out({ available: false, reason: 'invalid' })
    const me = await currentUser()
    const taken = await handleTaken(h, me?.id ?? null)
    out({ available: !taken, reason: taken ? 'taken' : null })
  })

  /* Público: tarjeta, disponibilidad y reservas */

  route('GET', '/profiles/([a-z0-9-]+)', async (handle) => {
    const u = await getUserByHandle(handle)
    if (!u) fail('Perfil no encontrado', 404)
    const planner = query('ref') ? plannerByCode(u, query('ref')) : null
    const profile = visitorProfile(u)
    if (planner) {
      profile.services = profile.services.map((s) => ({ ...s, packages: s.packages.map((p) => ({ ...p, price: withMarkup(int(p.price), planner) })) }))
    }
    const portfolio = []
    outer: for (const r of await q('SELECT data FROM galleries WHERE user_id = ? ORDER BY created_at DESC', [u.id])) {
      const g = dec(r.data)
      if (!g.featured || !g.published) continue
      for (const f of g.files ?? []) {
        if (f.type !== 'image' || !f.thumbKey) continue
        portfolio.push({ thumb: downloadUrl(f.thumbKey, null, 604800), width: f.width ?? null, height: f.height ?? null })
        if (portfolio.length >= 12) break outer
      }
    }
    out({ profile, images: profileImages(u), ref: planner ? planner.code : null, portfolio })
  })

  route('GET', '/vcard/([a-z0-9-]+)', async (handle) => {
    const u = await getUserByHandle(handle)
    if (!u) fail('No encontrado', 404)
    const e = (s) => String(s ?? '').replace(/\\/g, '\\\\').replace(/,/g, '\\,').replace(/;/g, '\\;').replace(/\n/g, '\\n')
    const lines = [
      'BEGIN:VCARD', 'VERSION:3.0',
      'FN:' + e(u.displayName),
      u.kind === 'brand' ? 'ORG:' + e(u.displayName) : 'N:' + e(u.displayName) + ';;;;',
      u.whatsapp ? 'TEL;TYPE=CELL:' + e(u.whatsapp) : null,
      u.phone && u.phone !== u.whatsapp ? 'TEL;TYPE=WORK:' + e(u.phone) : null,
      u.contactEmail ? 'EMAIL:' + e(u.contactEmail) : null,
      'URL:' + appUrl() + '/' + u.handle,
      u.city ? 'ADR;TYPE=WORK:;;;' + e(u.city) + ';;;' : null,
      u.bio ? 'NOTE:' + e(u.bio) : null,
      'END:VCARD',
    ].filter(Boolean)
    raw(200, lines.join('\r\n'), { 'Content-Type': 'text/vcard; charset=utf-8', 'Content-Disposition': `attachment; filename="${u.handle}.vcf"` })
  })

  route('GET', '/availability', async () => {
    const date = query('date')
    const u = await getUserByHandle(query('u'))
    const found = u ? findPackage(u.services, query('package')) : null
    if (!u || !found || !DATE_RE.test(date)) fail('Parámetros inválidos')
    out({ slots: await availableSlots(u, date, int(found[1].durationMin)) })
  })

  route('POST', '/bookings', async () => {
    const b = body()
    const u = await getUserByHandle(strIn(b, 'handle', 40))
    if (!u) fail('Perfil no encontrado.', 404)
    const found = findPackage(u.services, strIn(b, 'packageId', 60))
    if (!found) fail('Paquete no encontrado.')
    const service = found[0]
    const pkg = { ...found[1] }
    const planner = !empty(b.ref) ? plannerByCode(u, String(b.ref)) : null
    const basePrice = int(pkg.price)
    pkg.price = withMarkup(basePrice, planner)
    const date = strIn(b, 'date', 10)
    const tm = strIn(b, 'time', 5)
    const payMode = strIn(b, 'payMode', 10)
    const c = b.client && typeof b.client === 'object' ? b.client : {}
    const client = { name: strIn(c, 'name', 100), email: strIn(c, 'email', 200), phone: strIn(c, 'phone', 40), notes: strIn(c, 'notes', 1000) }
    if (!DATE_RE.test(date) || !/^\d{2}:\d{2}$/.test(tm) || mbLen(client.name) < 2 || !isEmail(client.email) || mbLen(client.phone) < 6) fail('Revisa los datos del formulario.')
    if (!payModesFor(u).includes(payMode)) fail('Esa opción de pago no está disponible.')

    const amountDue = amountFor(payMode, int(pkg.price), int(u.settings.depositPercent))
    const withoutPayment = payMode === 'later' || amountDue === 0
    // Sin Stripe pero con transferencia/OXXO/WhatsApp: se aparta y el cliente paga por fuera.
    const manual = !withoutPayment && !canCharge(u)
    const booking = {
      id: newBookingId(u.id, date), userId: u.id, handle: u.handle, createdAt: nowIso(),
      serviceId: service.id, serviceName: service.name, packageId: pkg.id, packageName: pkg.name,
      date, time: tm, durationMin: int(pkg.durationMin), price: int(pkg.price),
      currency: u.settings.currency, payMode, amountDue, amountPaid: 0,
      status: withoutPayment || manual ? 'confirmed' : 'pending', client,
    }
    if (manual) booking.manualPay = true
    if (planner) {
      booking.planner = planner.name
      booking.commission = int(pkg.price) - basePrice
    }

    // Candado por fotógrafo para que dos clientes no tomen el mismo horario.
    const lock = 'sesiones_' + u.id
    const conn = await db().getConnection()
    try {
      await conn.query('SELECT GET_LOCK(?, 10)', [lock])
      try {
        if (!(await availableSlots(u, date, int(pkg.durationMin))).includes(tm)) fail('Ese horario acaba de ocuparse. Elige otro, por favor.', 409)
        await saveBooking(booking)
        const when = dateLabel(booking.date) + ' · ' + booking.time
        await notify(u.id, 'booking', 'Nueva reserva: ' + client.name, `${service.name} · ${pkg.name} — ${when}` +
          (manual ? ' · espera su ' + (payMode === 'deposit' ? 'anticipo' : 'pago') + ` de $${nf(amountDue / 100)} por transferencia, OXXO o WhatsApp` : ''), '/admin')
      } finally {
        await conn.query('SELECT RELEASE_LOCK(?)', [lock]).catch(() => null)
      }
    } finally {
      conn.release()
    }
    if (withoutPayment || manual) {
      await mailBookingConfirmation(u, booking)
      out({ id: booking.id, url: `/${u.handle}/confirmado?b=${booking.id}` })
    }
    const label = payMode === 'deposit' ? `anticipo ${u.settings.depositPercent}%` : 'pago total'
    let url
    try {
      url = await createCheckout(u, booking, amountDue, `${service.name} · ${pkg.name} (${label})`, 'reserva',
        `/${u.handle}/confirmado?b=${booking.id}&session_id={SESSION}`, `/${u.handle}?cancelado=1`)
    } catch (e) {
      if (e instanceof Reply) throw e
      log('checkout:', e.message)
      fail('No se pudo iniciar el pago: ' + e.message, 502)
    }
    out({ id: booking.id, url })
  })

  route('GET', '/bookings/([0-9a-z-]+)', async (id) => {
    let b = await getBooking(id)
    if (!b) fail('No encontrada', 404)
    const owner = await getUser(b.userId)
    if (owner && query('session_id')) {
      try {
        const [, paid] = await confirmCheckout(owner, query('session_id'))
        if (paid) b = paid
      } catch (e) {
        log('confirm:', e.message)
      }
    }
    const pub = JSON.parse(JSON.stringify(b))
    pub.amountPaid = bookingPaid(b)
    pub.balance = Math.max(0, int(b.price) - pub.amountPaid)
    pub.canPayOnline = owner ? canCharge(owner) : false
    pub.manualPayInfo = owner && !pub.canPayOnline ? manualPayInfo(owner) : null
    if (pub.client) for (const k of ['email', 'phone', 'notes']) delete pub.client[k]
    for (const k of ['paymentRef', 'contract', 'payments', 'expenses', 'commission', 'planner']) delete pub[k]
    out({
      booking: pub,
      owner: owner ? { handle: owner.handle, displayName: owner.displayName, timeZone: owner.settings.timeZone, ...profileImages(owner) } : null,
    })
  })

  /** Link de pago del saldo (público: lo recibe el cliente). */
  route('POST', '/bookings/([0-9a-z-]+)/pay', async (id) => {
    const b = await getBooking(id)
    if (!b || b.status === 'cancelled') fail('Reserva no encontrada', 404)
    const u = await getUser(b.userId)
    const balance = Math.max(0, int(b.price) - bookingPaid(b))
    if (balance <= 0) fail('Esta sesión ya está liquidada.')
    const url = await createCheckout(u, b, balance, `Saldo · ${b.serviceName} ${b.packageName}`, 'saldo',
      `/${u.handle}/confirmado?b=${b.id}&session_id={SESSION}`, `/${u.handle}/pagar?b=${b.id}`)
    out({ url })
  })

  route('POST', '/bookings/([0-9a-z-]+)/demo-pay', async (id) => {
    if (!demoPayments()) fail('No disponible', 404)
    let b = await getBooking(id)
    if (!b) fail('Reserva no encontrada', 404)
    const i = body()
    if (!empty(i.kind) && i.kind !== 'reserva') {
      const amount = Math.max(0, int(i.amount ?? 0))
      if (i.kind === 'extras') {
        b = withPayments(b)
        b.price = int(b.price) + amount
        const g = !empty(i.slug) ? await getGalleryBySlug(String(i.slug)) : null
        if (g) {
          g.extrasPaid = int(g.extrasPaid ?? 0) + Math.max(0, int(i.count ?? 0))
          await saveGallery(g)
        }
      }
      await recordOnlinePayment(b, amount, 'demo_' + rid(8), i.kind === 'extras' ? 'Fotos extra' : 'Pago de saldo en línea')
      out({ ok: true })
    }
    if (b.status === 'pending') await recordOnlinePayment(b, int(b.amountDue), 'demo_' + rid(8), 'Pago al reservar')
    out({ ok: true })
  })

  /* Galería del cliente */
  const SLUG = '([0-9A-Za-z]{7}|[0-9A-Za-z]{12})'

  route('GET', `/g/${SLUG}`, async (slug) => {
    let g = await getGalleryBySlug(slug)
    if (!g || !g.published) fail('No encontrada', 404)
    const owner = await getUser(g.userId)
    if (!owner || owner.suspended) fail('No encontrada', 404)
    const sess = await startSession()
    if (g.pinHash && !(sess.galleries ?? []).includes(g.slug)) out({ locked: true, title: g.title, clientName: g.clientName })
    let booking = g.bookingId ? await getBooking(g.bookingId) : null
    const sid = query('session_id')
    if (booking && sid) {
      try {
        const [ok, paid, meta] = await confirmCheckout(owner, sid)
        if (ok) {
          booking = paid
          if ((meta.kind ?? '') === 'extras' && (meta.gallerySlug ?? '') === g.slug && !(g.extrasRefs ?? []).includes(sid)) {
            g.extrasPaid = int(g.extrasPaid ?? 0) + int(meta.extraCount ?? 0)
            g.extrasRefs = [...(g.extrasRefs ?? []), sid]
            await saveGallery(g)
          }
        }
      } catch (e) {
        log('confirm galería:', e.message)
      }
    }
    if (!g.firstViewedAt && !(await currentUser())?.id) {
      g.firstViewedAt = nowIso()
      await saveGallery(g)
      await notify(g.userId, 'gallery', `${g.clientName} abrió su galería`, g.title, `/admin/entregas/${g.id}`)
    }
    const balance = booking ? Math.max(0, int(booking.price) - bookingPaid(booking)) : 0
    const locked = !!g.lockUntilPaid && balance > 0
    if (locked) g.allowDownload = false
    let files = (g.files ?? []).map((f) => ({
      id: f.id, name: f.name, type: f.type, size: f.size,
      width: f.width ?? null, height: f.height ?? null, duration: f.duration ?? null,
      thumb: f.thumbKey ? downloadUrl(f.thumbKey) : f.type === 'image' ? downloadUrl(f.key) : null,
      src: locked ? (f.thumbKey ? downloadUrl(f.thumbKey) : null) : downloadUrl(f.key),
      large: !locked && f.largeKey ? downloadUrl(f.largeKey) : null,
      download: g.allowDownload ? downloadUrl(f.key, f.name) : null,
    }))
    if (locked) files = files.filter((f) => f.src !== null)
    const cc = canCharge(owner)
    out({
      locked: false,
      title: g.title, clientName: g.clientName, message: g.message ?? '', date: g.createdAt,
      coverId: g.coverId ?? null, allowDownload: !!g.allowDownload, files,
      studioName: owner.displayName, studioEmail: owner.contactEmail, ownerHandle: owner.handle,
      studioAvatar: profileImages(owner).avatarUrl, studioWhatsapp: owner.whatsapp ?? '',
      favorites: Object.values(g.favorites ?? []),
      paywall: locked ? { balance, currency: booking.currency, canPayOnline: cc, manual: cc ? null : manualPayInfo(owner), ref: String(booking.id).slice(-8).toUpperCase() } : null,
      extras: g.includedPhotos !== undefined && g.includedPhotos !== null
        ? { included: int(g.includedPhotos), price: int(g.extraPrice ?? 0), paidCount: int(g.extrasPaid ?? 0), currency: booking?.currency ?? owner.settings.currency, canPayOnline: booking ? cc : false }
        : null,
    })
  })

  /** Reseña del cliente desde su galería (el fotógrafo la aprueba antes de mostrarla). */
  route('POST', `/g/${SLUG}/review`, async (slug) => {
    const g = await getGalleryBySlug(slug)
    if (!g || !g.published) fail('No encontrada', 404)
    const i = body()
    const rating = Math.max(1, Math.min(5, int(i.rating ?? 0)))
    const name = strIn(i, 'name', 60) || g.clientName
    const text = strIn(i, 'text', 600)
    if (mbLen(text) < 5) fail('Cuéntanos un poco más.')
    const u = await getUser(g.userId)
    u.reviews = (u.reviews ?? []).filter((r) => (r.galleryId ?? '') !== g.id)
    u.reviews.unshift({ id: 'r' + rid(8), galleryId: g.id, name, rating, text, createdAt: nowIso(), approved: false })
    u.reviews = u.reviews.slice(0, 100)
    await saveUser(u)
    await notify(u.id, 'review', `Nueva reseña de ${name}`, '★'.repeat(rating) + ' ' + mbSubstr(text, 0, 80), '/admin/perfil')
    out({ ok: true })
  })

  /** El cliente paga su saldo o sus fotos extra desde la galería. */
  route('POST', `/g/${SLUG}/pay`, async (slug) => {
    const g = await getGalleryBySlug(slug)
    if (!g || !g.published) fail('No encontrada', 404)
    const owner = await getUser(g.userId)
    const b = g.bookingId ? await getBooking(g.bookingId) : null
    if (!b) fail('Pide a tu fotógrafo el link de pago.')
    const what = String(body().what ?? '')
    if (what === 'balance') {
      const balance = Math.max(0, int(b.price) - bookingPaid(b))
      if (balance <= 0) fail('Ya está liquidado.')
      const url = await createCheckout(owner, b, balance, `Saldo · ${g.title}`, 'saldo', `/g/${slug}?session_id={SESSION}`, `/g/${slug}`)
      out({ url })
    }
    if (what === 'extras') {
      const count = Math.max(0, (g.favorites ?? []).length - int(g.includedPhotos ?? 0) - int(g.extrasPaid ?? 0))
      const amount = count * int(g.extraPrice ?? 0)
      if (count <= 0 || amount <= 0) fail('No hay fotos extra por pagar.')
      const url = await createCheckout(owner, b, amount, `${count} fotos extra · ${g.title}`, 'extras', `/g/${slug}?session_id={SESSION}`, `/g/${slug}`,
        { gallerySlug: g.slug, extraCount: String(count) })
      out({ url, count, amount })
    }
    fail('Opción inválida')
  })

  /** El cliente marca o desmarca una foto como favorita. */
  route('POST', `/g/${SLUG}/favorite`, async (slug) => {
    const g0 = await getGalleryBySlug(slug)
    if (!g0 || !g0.published) fail('No encontrada', 404)
    const sess = await startSession()
    if (g0.pinHash && !(sess.galleries ?? []).includes(g0.slug)) fail('Galería protegida', 401)
    const b = body()
    const fileId = String(b.fileId ?? '')
    if (!(g0.files ?? []).some((f) => f.id === fileId)) fail('Archivo no encontrado', 404)
    const fav = await tx(async (conn) => {
      const [rows] = await conn.query('SELECT data FROM galleries WHERE id = ? FOR UPDATE', [g0.id])
      const g = dec(rows[0].data)
      const list = Object.values(g.favorites ?? []).filter((x) => x !== fileId)
      if (!empty(b.on)) list.push(fileId)
      g.favorites = list
      await conn.query('UPDATE galleries SET data = ? WHERE id = ?', [enc(g), g.id])
      return list
    })
    out({ favorites: fav })
  })

  route('POST', `/g/${SLUG}/unlock`, async (slug) => {
    const g = await getGalleryBySlug(slug)
    if (!g || !g.published) fail('No encontrada', 404)
    const pin = String(body().pin ?? '')
    if (!g.pinHash || !passwordVerify(pin, g.pinHash)) {
      await sleep(400)
      fail('PIN incorrecto', 401)
    }
    const sess = await startSession()
    sess.galleries = [...new Set([...(sess.galleries ?? []), g.slug])]
    out({ ok: true })
  })

  /* Contratos con firma (público) */

  route('GET', '/contracts/([A-Za-z0-9]+)', async (token) => {
    const b = await contractByToken(token)
    const owner = await getUser(b.userId)
    const c = b.contract
    out({
      contract: { body: c.body, createdAt: c.createdAt, signedAt: c.signedAt ?? null, signerName: c.signerName ?? null, signature: c.signature ?? null },
      booking: { clientName: b.client.name, serviceName: b.serviceName, packageName: b.packageName, date: b.date, time: b.time },
      studio: { displayName: owner.displayName, handle: owner.handle, avatarUrl: profileImages(owner).avatarUrl },
    })
  })

  route('POST', '/contracts/([A-Za-z0-9]+)/sign', async (token) => {
    const b = await contractByToken(token)
    if (b.contract.signedAt) fail('Este contrato ya fue firmado.')
    const i = body()
    const name = strIn(i, 'name', 120)
    const sig = String(i.signature ?? '')
    if (mbLen(name) < 3) fail('Escribe tu nombre completo.')
    if (!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(sig) || sig.length > 400000) fail('Dibuja tu firma.')
    b.contract = { signedAt: nowIso(), signerName: name, signature: sig, signerIp: clientIp(), ...b.contract }
    await saveBooking(b)
    await notify(b.userId, 'contract', `Contrato firmado: ${name}`, `${b.serviceName} · ` + dateLabel(b.date), '/admin')
    out({ ok: true, signedAt: b.contract.signedAt })
  })

  /* Avisos push: llave pública */
  route('GET', '/push/key', async () => out({ key: (await vapidKeys())[1] }))

  /**
   * Recordatorios automáticos. Configurar un cron cada hora:
   *   curl -s "https://focuss.online/api/cron?key=LA_CLAVE"   (la clave se ve en el panel Super)
   */
  route('GET', '/cron', async () => {
    if (!hashEquals(cronKey(), query('key'))) fail('Clave inválida', 403)
    const sent = { tomorrow: 0, overdue: 0, clientEmails: 0, subscriptions: await billingCron() }
    for (const r of await q('SELECT data FROM users')) {
      const u = dec(r.data)
      if (u.suspended) continue
      const today = nowIn(u.settings?.timeZone ?? 'America/Mexico_City').date
      const tomorrow = addDays(today, 1)
      for (const b of await listBookings(u.id)) {
        if (!['paid', 'confirmed'].includes(b.status)) continue
        const balance = Math.max(0, int(b.price) - bookingPaid(b))
        if (b.date === tomorrow && !b.remindedAt) {
          b.remindedAt = nowIso()
          await saveBooking(b)
          await notify(u.id, 'reminder', `Mañana: ${b.client.name} a las ${b.time}`, `${b.serviceName} · ${b.packageName}` + (balance ? ' · saldo $' + nf(balance / 100) : ''), '/admin')
          sent.tomorrow++
          if (await mailClientReminder(u, b, balance)) sent.clientEmails++
        }
        if (b.date < today && balance > 0 && (!b.overdueAt || ts(b.overdueAt) < time() - 7 * 86400)) {
          b.overdueAt = nowIso()
          await saveBooking(b)
          await notify(u.id, 'overdue', `${b.client.name} te debe $` + nf(balance / 100), `${b.serviceName} del ` + dateLabel(b.date), '/admin')
          sent.overdue++
        }
      }
    }
    out({ ok: true, sent })
  })

  /* Calendario iCal privado */
  route('GET', '/ical/(u[0-9a-z]{10})/([0-9a-z]{24})\\.ics', async (uid, token) => {
    const u = await getUser(uid)
    if (!u || !u.icalToken || !hashEquals(u.icalToken, token)) fail('No encontrado', 404)
    const tz = u.settings.timeZone
    const e = (s) => String(s ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n')
    const fmt = (t) => new Date(t * 1000).toISOString().replace(/[-:]/g, '').slice(0, 15)
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Focuss//focuss.online//ES', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
      'X-WR-CALNAME:' + e(u.displayName + ' · Focuss'), `X-WR-TIMEZONE:${tz}`]
    for (const b of await listBookings(u.id)) {
      if (!['paid', 'confirmed', 'completed', 'pending'].includes(b.status)) continue
      const start = ts(`${b.date} ${b.time}:00 UTC`)
      const balance = Math.max(0, int(b.price) - bookingPaid(b))
      const desc = `${b.client.name} · ${b.client.phone}\n${b.serviceName} · ${b.packageName}` + (balance ? '\nSaldo: $' + nf(balance / 100) : '\nLiquidado')
      lines.push('BEGIN:VEVENT', `UID:${b.id}@focuss.online`, 'DTSTAMP:' + fmt(time()) + 'Z',
        `DTSTART;TZID=${tz}:` + fmt(start), `DTEND;TZID=${tz}:` + fmt(start + int(b.durationMin) * 60),
        'SUMMARY:' + e((b.status === 'pending' ? '(Pendiente) ' : '') + `${b.client.name} · ${b.serviceName}`),
        'DESCRIPTION:' + e(desc), 'STATUS:' + (b.status === 'pending' ? 'TENTATIVE' : 'CONFIRMED'), 'END:VEVENT')
    }
    lines.push('END:VCALENDAR')
    raw(200, lines.map(foldLine).join('\r\n') + '\r\n', { 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': 'inline; filename="focuss.ics"' })
  })

  /* Página pública del link de cobro */
  route('GET', '/p/([A-Za-z0-9]{16})', async (token) => {
    let c = await getChargeByToken(token)
    if (!c) fail('Link no válido', 404)
    const u = await getUser(c.userId)
    if (!u) fail('Link no válido', 404)
    if (query('session_id')) {
      try {
        c = await confirmChargeCheckout(u, c, query('session_id'))
      } catch (e) {
        log('cobro:', e.message)
      }
    }
    if (!c.viewedAt) {
      c.viewedAt = nowIso()
      await saveCharge(c)
    }
    const bank = u.bankInfo ?? {}
    out({
      charge: await chargeOut(c, false),
      studio: { displayName: u.displayName, handle: u.handle, whatsapp: u.whatsapp ?? '', ...profileImages(u) },
      canPayOnline: canCharge(u),
      bank: bank.clabe ? Object.fromEntries(Object.entries(bank).filter(([k]) => ['bank', 'holder', 'clabe'].includes(k))) : null,
      manual: manualPayInfo(u),
    })
  })

  route('POST', '/p/([A-Za-z0-9]{16})/pay', async (token) => {
    const c = await getChargeByToken(token)
    if (!c) fail('Link no válido', 404)
    const u = await getUser(c.userId)
    const st = await chargeState(c)
    if (st.status === 'cancelled') fail('Este cobro fue cancelado.')
    if (st.remaining <= 0) fail('Este cobro ya está pagado.')
    let amount = st.remaining
    const i = body()
    if (c.allowPartial && i.amount !== undefined && i.amount !== null) {
      amount = Math.round(float(i.amount) * 100)
      if (amount < 1000) fail('El abono mínimo es de $10.')
      if (amount > st.remaining) fail('El abono no puede ser mayor a lo pendiente.')
    }
    out({ url: await chargeCheckout(u, c, amount) })
  })

  route('POST', '/p/([A-Za-z0-9]{16})/demo-pay', async (token) => {
    if (!demoPayments()) fail('No disponible', 404)
    const c = await getChargeByToken(token)
    if (!c) fail('Link no válido', 404)
    const amount = Math.min(int(body().amount ?? 0), (await chargeState(c)).remaining)
    if (amount > 0) await recordChargePayment(c, amount, 'demo_' + rid(8), 'en línea')
    out({ ok: true })
  })

  route('POST', '/stripe/webhook', handleBillingWebhook)

}

/** Dobla líneas de iCal a 75 bytes sin cortar caracteres UTF-8. */
export function foldLine(l) {
  let buf = Buffer.from(l, 'utf8')
  let o = ''
  while (buf.length > 75) {
    let cut = 74
    while (cut > 0 && (buf[cut] & 0xc0) === 0x80) cut--
    o += buf.subarray(0, cut).toString('utf8') + '\r\n '
    buf = buf.subarray(cut)
  }
  return o + buf.toString('utf8')
}

export async function contractByToken(token) {
  if (!/^[A-Za-z0-9]{24}$/.test(token)) fail('Contrato no encontrado', 404)
  const r = await q1('SELECT booking_id FROM contracts WHERE token = ?', [token])
  const b = r ? await getBooking(r.booking_id) : null
  if (!b || (b.contract?.token ?? '') !== token) fail('Contrato no encontrado', 404)
  return b
}

function sha256(s) {
  return createHash('sha256').update(s).digest('hex')
}
