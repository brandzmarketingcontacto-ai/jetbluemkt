/** Modelo: usuarios, reservas, entregas y disponibilidad. Mismo formato JSON que la versión PHP. */
import bcrypt from 'bcryptjs'
import { config, dec, enc, gmYmd, int, nowIso, q, q1, rid, sqlDate, time, ts } from './core.js'
import { downloadUrl } from './storage.js'

export const RESERVED_HANDLES = ['admin', 'api', 'g', 'c', 'p', 'cobros', 'olvide', 'restablecer', 'entrar', 'registro', 'salir', 'pago-demo', 'reservar', 'login', 'signup',
  'app', 'ayuda', 'precios', 'terminos', 'privacidad', 'static', 'public', 'assets', 'storage', 'favicon.ico',
  'robots.txt', 'sitemap.xml', 'index.html', 'index.php']
export const CURRENCIES = ['mxn', 'usd', 'eur', 'cop', 'ars', 'clp', 'pen', 'gtq', 'crc', 'dop', 'uyu', 'bob', 'pyg']

export const validHandle = (h) => /^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])$/.test(h) && !RESERVED_HANDLES.includes(h)

/* Contraseñas: bcrypt compatible con password_hash() de PHP ($2y$). */
export const passwordHash = (p) => bcrypt.hashSync(String(p), 10).replace(/^\$2b\$/, '$2y$')
export function passwordVerify(p, hash) {
  if (!hash || typeof hash !== 'string') return false
  try {
    return bcrypt.compareSync(String(p), hash.replace(/^\$2y\$/, '$2b$'))
  } catch {
    return false
  }
}

export function defaultSettings() {
  return {
    payOptions: { deposit: true, full: true, later: false },
    timeZone: 'America/Mexico_City',
    currency: 'mxn',
    depositPercent: 30,
    holdMinutes: 30,
    bufferMin: 30,
    slotStepMin: 30,
    minLeadHours: 24,
    horizonDays: 90,
    hours: { 0: null, 1: ['09:00', '19:00'], 2: ['09:00', '19:00'], 3: ['09:00', '19:00'], 4: ['09:00', '19:00'], 5: ['09:00', '19:00'], 6: ['10:00', '16:00'] },
    blockedDates: [],
  }
}

export function defaultServices() {
  return [
    { id: 'foto', name: 'Fotografía', description: 'Retrato, marca personal, producto y editorial.', packages: [
      { id: 'foto-esencial', name: 'Esencial', durationMin: 60, price: 180000, features: ['1 hora de sesión', '20 fotos editadas', 'Entrega en 5 días'] },
      { id: 'foto-editorial', name: 'Editorial', durationMin: 120, price: 320000, popular: true, features: ['2 horas de sesión', '50 fotos editadas', '2 cambios de look'] },
    ] },
    { id: 'video', name: 'Video', description: 'Reels, contenido de marca y eventos.', packages: [
      { id: 'video-reel', name: 'Reel', durationMin: 60, price: 250000, features: ['1 hora de grabación', '1 reel vertical 60s', 'Música licenciada'] },
      { id: 'video-historia', name: 'Historia', durationMin: 180, price: 650000, popular: true, features: ['3 horas de grabación', 'Video 2–3 min', '3 reels verticales'] },
    ] },
  ]
}

export const DEFAULT_CONTRACT = 'CONTRATO DE PRESTACIÓN DE SERVICIOS FOTOGRÁFICOS\n\n' +
  'Entre {estudio} ("el estudio") y {cliente} ("el cliente").\n\n' +
  '1. Servicio. {servicio} · paquete {paquete}, el {fecha} a las {hora}.\n' +
  '2. Precio. El precio total es de {precio}. El cliente ha pagado {pagado} y el saldo de {saldo} se cubre a más tardar el día de la sesión.\n' +
  '3. Cambios de fecha. Se puede reprogramar sin costo avisando con al menos 48 horas. El anticipo no es reembolsable.\n' +
  '4. Entrega. Las fotos editadas se entregan en una galería privada en línea en el plazo indicado en el paquete.\n' +
  '5. Uso de imágenes. El cliente puede usar las fotos para fines personales. El estudio puede usar una selección en su portafolio y redes, salvo que el cliente indique lo contrario por escrito.\n' +
  '6. Cancelación. Si el estudio no puede asistir por causa de fuerza mayor, devolverá el 100% de lo pagado o reprogramará la sesión.\n\n' +
  'Al firmar, ambas partes aceptan estos términos.'

/* ───────────── Planes ───────────── */

export function defaultPlans() {
  return [
    { id: 'gratis', name: 'Gratis', monthly: 0, yearly: 0, storageGb: 5, maxGalleries: 1,
      features: ['1 galería activa con 5 GB', 'Tu página de reservas y tarjeta digital', 'Agenda con o sin pago', 'Para siempre, sin tarjeta'] },
    { id: 'trial', name: 'Prueba gratis', monthly: 0, yearly: 0, storageGb: 150, days: 14, public: false,
      features: ['14 días con todo lo del plan Fundador'] },
    { id: 'fundador', name: 'Fundador', monthly: 99, yearly: 990, storageGb: 150, badge: 'Primeros 50 estudios', highlight: true,
      regularMonthly: 189, regularYearly: 1890,
      features: ['Galerías con 150 GB para fotos y videos', 'Eventos y clientes ilimitados', 'Cobros en línea: anticipo, abonos y saldo', 'Galería bloqueada hasta que te liquiden', 'Contratos que tu cliente firma desde el celular', 'Abonos, gastos, ganancia real y socios', 'Cotizaciones y recordatorios por WhatsApp', 'Avisos en tu celular', 'Precio congelado para siempre'] },
    { id: 'pro', name: 'Pro', monthly: 189, yearly: 1890, storageGb: 300,
      features: ['Galerías con 300 GB', 'Todo lo del plan Fundador', 'Links para wedding planners con comisión', 'Venta de fotos extra en la galería', 'Soporte por WhatsApp'] },
    { id: 'estudio', name: 'Estudio', monthly: 349, yearly: 3490, storageGb: 1000,
      features: ['Galerías con 1 TB', 'Todo lo del plan Pro', 'Ideal para bodas y video', 'Soporte prioritario'] },
  ]
}

export function plans() {
  const custom = config().plans
  return Array.isArray(custom) && custom.length ? custom : defaultPlans()
}
export function planById(id) {
  return plans().find((p) => p.id === id) ?? plans()[0]
}

/** Plan vigente. Si la prueba o el plan pagado vencen, la cuenta pasa al plan Gratis. */
export function planInfo(u) {
  const plan = u.plan ?? { id: 'trial', until: gmYmd((Number.isNaN(ts(u.createdAt)) ? time() : ts(u.createdAt)) + 14 * 86400) }
  let p = planById(String(plan.id))
  let until = plan.until ?? null
  let daysLeft = until ? Math.ceil((ts(`${until} 23:59:59 UTC`) - time()) / 86400) : null
  let endedFrom = null
  if (daysLeft !== null && daysLeft < 0 && p.id !== 'gratis') {
    endedFrom = p.name
    p = planById('gratis')
    until = null
    daysLeft = null
  }
  return {
    id: p.id, name: p.name, storageGb: int(p.storageGb), until, daysLeft, expired: false, trial: p.id === 'trial', free: p.id === 'gratis',
    maxGalleries: p.maxGalleries ?? null, endedFrom,
    billing: (plan.source ?? '') === 'stripe' ? { status: plan.status ?? null, cycle: plan.cycle ?? 'monthly', cancelAtPeriodEnd: !!plan.cancelAtPeriodEnd } : null,
  }
}

export async function storageUsed(userId) {
  let total = 0
  for (const r of await q('SELECT data FROM galleries WHERE user_id = ?', [userId])) {
    for (const f of dec(r.data).files ?? []) total += int(f.size ?? 0)
  }
  return total
}

/* ───────────── Usuarios ───────────── */

export function buildUser(name, kind, handle, email, password) {
  email = email.toLowerCase()
  return {
    id: 'u' + rid(),
    handle,
    displayName: name,
    kind: kind === 'brand' ? 'brand' : 'personal',
    bio: '', city: '',
    contactEmail: email.includes('@') ? email : '',
    phone: '', instagram: '', whatsapp: '', links: [],
    settings: defaultSettings(),
    services: defaultServices(),
    email,
    passwordHash: passwordHash(password),
    createdAt: nowIso(),
    plan: { id: 'trial', until: gmYmd(time() + 14 * 86400) },
  }
}

export function normalizeUser(u) {
  if (!u) return null
  u.whatsapp = u.whatsapp ?? ''
  u.links = u.links ?? []
  u.settings = u.settings ?? {}
  const h = u.settings.hours
  u.settings.hours = Array.isArray(h) ? Object.assign({}, h) : h ?? {}
  return u
}

export async function getUser(id) {
  if (!/^u[0-9a-z]{10}$/.test(String(id))) return null
  const r = await q1('SELECT data FROM users WHERE id = ?', [id])
  return r ? normalizeUser(dec(r.data)) : null
}
export async function getUserByHandle(handle, includeSuspended = false) {
  const r = await q1('SELECT data FROM users WHERE handle = ?', [String(handle).toLowerCase()])
  const u = r ? normalizeUser(dec(r.data)) : null
  return u && (includeSuspended || !u.suspended) ? u : null
}
export async function getUserByEmail(email) {
  const r = await q1('SELECT data FROM users WHERE email = ?', [String(email).trim().toLowerCase()])
  return r ? normalizeUser(dec(r.data)) : null
}
export async function handleTaken(handle, exceptId = null) {
  const r = await q1('SELECT id FROM users WHERE handle = ?', [handle])
  return !!r && r.id !== exceptId
}
export async function insertUser(u) {
  await q('INSERT INTO users (id, handle, email, data, created_at) VALUES (?, ?, ?, ?, ?)', [u.id, u.handle, u.email, enc(u), sqlDate(u.createdAt)])
}
export async function saveUser(u) {
  await q('UPDATE users SET handle = ?, email = ?, data = ? WHERE id = ?', [u.handle, u.email, enc(u), u.id])
}
export async function allUsers() {
  return (await q('SELECT data FROM users')).map((r) => dec(r.data))
}

const omit = (o, keys) => {
  const c = { ...o }
  for (const k of keys) delete c[k]
  return c
}

/** Datos públicos (sin correo de acceso, contraseña ni estado interno). */
export const publicProfile = (u) => omit(u, ['email', 'passwordHash', 'createdAt', 'suspended', 'plan', 'stripe', 'push', 'icalToken', 'quoteMail', 'reset'])

export function plannerByCode(u, code) {
  return (u.planners ?? []).find((p) => String(p.code).toLowerCase() === String(code).toLowerCase()) ?? null
}
/** Precio con la comisión del planner incluida (redondeado a pesos). */
export function withMarkup(price, planner) {
  if (!planner) return price
  return Math.round((price * (1 + planner.percent / 100)) / 100) * 100
}

export function profileImages(u) {
  const week = 60 * 60 * 24 * 7
  const packages = {}
  for (const s of u.services ?? []) for (const p of s.packages ?? []) if (p.image) packages[p.id] = downloadUrl(p.image, null, week)
  return {
    avatarUrl: u.avatarKey ? downloadUrl(u.avatarKey, null, week) : null,
    coverUrl: u.coverKey ? downloadUrl(u.coverKey, null, week) : null,
    packages,
  }
}

export function findPackage(services, packageId) {
  for (const s of services ?? []) for (const p of s.packages ?? []) if (p.id === packageId) return [s, p]
  return null
}

export function enabledPayModes(settings) {
  const modes = ['deposit', 'full', 'later'].filter((m) => settings?.payOptions?.[m])
  return modes.length ? modes : ['later']
}
export function amountFor(mode, price, pct) {
  if (mode === 'full') return price
  if (mode === 'deposit') return Math.round((price * pct) / 100)
  return 0
}

/* ───────────── Reservas ───────────── */

export const newBookingId = (userId, date) => `${userId}-${date.replaceAll('-', '')}-${rid()}`

export async function saveBooking(b) {
  await q(
    `INSERT INTO bookings (id, user_id, date, time, status, data, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE time = VALUES(time), status = VALUES(status), data = VALUES(data)`,
    [b.id, b.userId, b.date, b.time, b.status, enc(b), sqlDate(b.createdAt)],
  )
}
export async function getBooking(id) {
  const r = await q1('SELECT data FROM bookings WHERE id = ?', [String(id)])
  return r ? dec(r.data) : null
}
export async function updateBooking(id, patch) {
  const b = await getBooking(id)
  if (!b) return null
  const n = { ...b, ...patch }
  await saveBooking(n)
  return n
}
export async function listBookings(userId, date = null) {
  const rows = date
    ? await q('SELECT data FROM bookings WHERE user_id = ? AND date = ?', [userId, date])
    : await q('SELECT data FROM bookings WHERE user_id = ? ORDER BY date, time', [userId])
  return rows.map((r) => dec(r.data))
}
export function blocksCalendar(b, holdMinutes) {
  if (['paid', 'confirmed', 'completed'].includes(b.status)) return true
  if (b.status === 'pending') return time() - ts(b.createdAt) < holdMinutes * 60
  return false
}

/* ───────────── Disponibilidad ───────────── */

export const toMin = (hhmm) => {
  const [h, m] = String(hhmm).split(':').map((x) => int(x))
  return h * 60 + m
}
export const toHHMM = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`

export function validTimeZone(tz) {
  try {
    if (!tz) return false
    new Intl.DateTimeFormat('en-US', { timeZone: tz })
    return true
  } catch {
    return false
  }
}
export function nowIn(tz) {
  const zone = validTimeZone(tz) ? tz : 'UTC'
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date())
      .map((p) => [p.type, p.value]),
  )
  return { date: `${parts.year}-${parts.month}-${parts.day}`, minutes: int(parts.hour) * 60 + int(parts.minute) }
}
export const addDays = (date, n) => gmYmd(ts(`${date} 12:00:00 UTC`) + n * 86400)
export const weekdayOf = (date) => new Date(ts(`${date} 12:00:00 UTC`) * 1000).getUTCDay()
const absMinutes = (date, min) => Math.floor(ts(date) / 60) + min

export function hoursFor(s, wd) {
  const h = s.hours ?? {}
  const r = h[wd] ?? h[String(wd)] ?? null
  return Array.isArray(r) && r.length === 2 ? r : null
}

export async function availableSlots(user, date, duration) {
  const s = user.settings
  const now = nowIn(s.timeZone)
  if (date < now.date || date > addDays(now.date, int(s.horizonDays))) return []
  if ((s.blockedDates ?? []).includes(date)) return []
  const hours = hoursFor(s, weekdayOf(date))
  if (!hours) return []
  const [open, close] = [toMin(hours[0]), toMin(hours[1])]
  const busy = []
  for (const b of await listBookings(user.id, date)) {
    if (!blocksCalendar(b, int(s.holdMinutes))) continue
    const start = toMin(b.time)
    busy.push([start - int(s.bufferMin), start + int(b.durationMin) + int(s.bufferMin)])
  }
  const earliest = absMinutes(now.date, now.minutes) + int(s.minLeadHours) * 60
  const slots = []
  outer: for (let start = open; start + duration <= close; start += Math.max(5, int(s.slotStepMin))) {
    const end = start + duration
    if (absMinutes(date, start) < earliest) continue
    for (const [bs, be] of busy) if (start < be && end > bs) continue outer
    slots.push(toHHMM(start))
  }
  return slots
}

/* ───────────── Entregas ───────────── */

export async function saveGallery(g, conn = null) {
  g.updatedAt = nowIso()
  await q(`INSERT INTO galleries (id, user_id, slug, data, created_at) VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE data = VALUES(data)`,
    [g.id, g.userId, g.slug, enc(g), sqlDate(g.createdAt)], conn)
}
export async function getGallery(userId, id) {
  if (!/^g[0-9a-z]{10}$/.test(String(id))) return null
  const r = await q1('SELECT data FROM galleries WHERE id = ? AND user_id = ?', [id, userId])
  return r ? dec(r.data) : null
}

/** Código corto (7 caracteres) de una galería; lo crea la primera vez. */
export async function galleryShort(g) {
  let r = await q1('SELECT code FROM short_links WHERE slug = ?', [g.slug])
  if (r) return r.code
  for (let i = 0; i < 8; i++) {
    const code = rid(7, '23456789abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ')
    try {
      await q('INSERT INTO short_links (code, slug) VALUES (?, ?)', [code, g.slug])
      return code
    } catch {
      r = await q1('SELECT code FROM short_links WHERE slug = ?', [g.slug])
      if (r) return r.code
    }
  }
  return g.slug
}

export async function getGalleryBySlug(slug) {
  slug = String(slug)
  if (/^[0-9A-Za-z]{7}$/.test(slug)) {
    const r = await q1('SELECT slug FROM short_links WHERE code = ?', [slug])
    if (!r) return null
    slug = r.slug
  }
  if (!/^[0-9A-Za-z]{12}$/.test(slug)) return null
  const r = await q1('SELECT data FROM galleries WHERE slug = ?', [slug])
  return r ? dec(r.data) : null
}

export async function listGalleries(userId) {
  return (await q('SELECT data FROM galleries WHERE user_id = ? ORDER BY created_at DESC', [userId])).map((r) => dec(r.data))
}
export const galleryPrefix = (g) => `deliverables/${g.userId}/${g.id}/`

/* Abonos: historial de pagos por reserva; amountPaid = suma de abonos. */
export function bookingPaid(b) {
  if (b.payments === undefined || b.payments === null) return int(b.amountPaid ?? 0)
  return (Array.isArray(b.payments) ? b.payments : Object.values(b.payments)).reduce((s, p) => s + int(p.amount), 0)
}
export function withPayments(b) {
  b = { ...b }
  if (b.payments === undefined || b.payments === null) {
    b.payments = []
    if (b.amountPaid) {
      b.payments.push({ id: 'p' + rid(8), amount: int(b.amountPaid), date: String(b.createdAt).slice(0, 10),
        method: String(b.paymentRef ?? '').startsWith('demo_') ? 'en línea' : 'otro', note: '' })
    }
  }
  return b
}

export function dateLabel(date) {
  const m = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
  const [, mo, d] = String(date).split('-').map((x) => int(x))
  return `${d} ${m[mo - 1]}`
}
