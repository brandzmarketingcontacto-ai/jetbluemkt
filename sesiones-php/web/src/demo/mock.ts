/**
 * Servidor simulado para la vista previa (demo). Replica la API PHP en el navegador
 * con datos de ejemplo en memoria. Solo se incluye en la compilación de demo.
 */
import { addDays, absMinutes, isDateOpen, nowIn, toHHMM, toMin, weekday } from '@/lib/dates'
import { amountFor, defaultServices, defaultSettings, enabledPayModes, findPackage, type PublicProfile } from '@/lib/model'
import type { Booking, FileItem, Gallery } from '@/lib/types'
import demoFiles from '../../demo-public/demo-files.json'

type User = PublicProfile & { email: string; password: string; createdAt: string; suspended?: boolean; isSuper?: boolean }
type Json = Record<string, unknown>

const rid = (n = 10) => Array.from({ length: n }, () => '0123456789abcdefghijklmnopqrstuvwxyz'[Math.floor(Math.random() * 36)]).join('')
const now = () => new Date().toISOString()
const img = (p: string) => `demo/${p}`

/* ───────────── Datos de ejemplo ───────────── */

const ana: User = {
  id: 'u0000000001',
  handle: 'retratos-con-amor',
  displayName: 'Retratos Con Amor',
  kind: 'brand',
  bio: 'Fotografía de retrato, XV años y bodas en Monterrey. Sesiones en estudio y exterior.',
  city: 'Monterrey, NL',
  contactEmail: 'hola@retratosconamor.mx',
  phone: '+52 81 1234 5678',
  instagram: '@retratosconamor',
  whatsapp: '+52 81 1234 5678',
  links: [
    { label: 'Portafolio', url: 'https://retratosconamor.mx' },
    { label: 'Bodas 2027', url: 'https://retratosconamor.mx/bodas' },
    { label: 'TikTok', url: 'https://tiktok.com/@retratosconamor' },
  ],
  avatarKey: 'avatar.webp',
  coverKey: 'cover.webp',
  settings: { ...defaultSettings(), payOptions: { deposit: true, full: true, later: true } },
  services: defaultServices().map((sv, si) => ({
    ...sv,
    packages: sv.packages.map((pk, pi) => ({ ...pk, image: `t-sesion-${String([1, 5, 12, 8][si * 2 + pi] ?? 2).padStart(2, '0')}.webp` })),
  })),
  partners: [{ name: 'Ana', percent: 60 }, { name: 'Luis', percent: 40 }],
  planners: [{ name: 'Bodas Gaby', code: 'gaby', percent: 10 }],
  reviews: [
    { id: 'r00000001', name: 'Daniela Garza', rating: 5, text: 'Nos hicieron sentir súper cómodos y las fotos quedaron preciosas. La galería en línea es lo máximo.', createdAt: '2026-11-28T18:00:00.000Z', approved: true },
    { id: 'r00000002', name: 'Lucía y Marco', rating: 5, text: 'Puntuales, creativos y la entrega fue rapidísima. Ya agendamos la de nuestra boda.', createdAt: '2026-11-15T18:00:00.000Z', approved: true },
    { id: 'r00000003', name: 'Sofía Leal', rating: 4, text: 'Muy lindas fotos, solo tardamos un poco en encontrar el lugar.', createdAt: '2026-12-01T18:00:00.000Z', approved: false },
  ],
  email: 'admin@focuss.online',
  password: 'demo',
  createdAt: '2026-11-01T10:00:00.000Z',
  isSuper: true,
}

const lumen: User = {
  ...ana,
  reviews: [],
  partners: [],
  planners: [],
  id: 'u0000000002',
  handle: 'estudio-lumen',
  displayName: 'Estudio Lumen',
  bio: 'Video y foto para marcas.',
  avatarKey: 'avatar-lumen.webp',
  coverKey: undefined,
  services: defaultServices(),
  links: [],
  email: 'hola@lumen.mx',
  isSuper: false,
  createdAt: '2026-11-20T10:00:00.000Z',
}

const users: User[] = [ana, lumen]
let sessionUserId: string | null = ana.id

const today = nowIn(ana.settings.timeZone).date
function mkBooking(days: number, time: string, pkgId: string, client: string, status: Booking['status'], payMode: Booking['payMode'], paid: number): Booking {
  const found = findPackage(ana.services, pkgId)!
  const date = addDays(today, days)
  return {
    id: `${ana.id}-${date.replaceAll('-', '')}-${rid()}`,
    userId: ana.id,
    handle: ana.handle,
    createdAt: now(),
    serviceId: found.service.id,
    serviceName: found.service.name,
    packageId: found.pkg.id,
    packageName: found.pkg.name,
    date,
    time,
    durationMin: found.pkg.durationMin,
    price: found.pkg.price,
    currency: ana.settings.currency,
    payMode,
    amountDue: amountFor(payMode, found.pkg.price, ana.settings.depositPercent),
    amountPaid: paid,
    payments: paid ? [{ id: `p${rid(8)}`, amount: paid, date: addDays(today, Math.min(days, 0) - 7), method: 'transferencia', note: 'Anticipo' }] : [],
    status,
    client: { name: client, email: `${client.split(' ')[0].toLowerCase()}@correo.com`, phone: '+52 81 5555 0101', notes: '' },
  }
}

const bookings: Booking[] = [
  mkBooking(2, '11:00', 'foto-editorial', 'Daniela Garza', 'paid', 'deposit', 96000),
  mkBooking(3, '16:00', 'video-historia', 'Marcos Treviño', 'confirmed', 'later', 0),
  mkBooking(6, '10:00', 'foto-esencial', 'Sofía Leal', 'paid', 'full', 180000),
  mkBooking(9, '12:30', 'video-reel', 'Andrea Villarreal', 'pending', 'deposit', 0),
  mkBooking(-5, '17:00', 'foto-editorial', 'Lucía Cantú', 'completed', 'full', 320000),
]

const galleryFiles: FileItem[] = (demoFiles as { name: string; width: number; height: number; size: number }[]).map((f, i) => ({
  id: `f${String(i).padStart(9, '0')}`,
  key: img(f.name),
  thumbKey: img(`t-${f.name.replace('.jpg', '')}.webp`),
  name: f.name,
  type: 'image',
  mime: 'image/jpeg',
  size: f.size,
  width: f.width,
  height: f.height,
  uploadedAt: now(),
}))

const galleries: Gallery[] = [
  {
    id: 'g0000000001',
    userId: ana.id,
    slug: 'DanielaXmas26',
    title: 'Daniela · Sesión de invierno',
    clientName: 'Daniela Garza',
    clientEmail: 'daniela@correo.com',
    message: 'Gracias por esta tarde tan bonita. Elige tus favoritas con el corazón y descarga todo en alta resolución.',
    bookingId: bookings[4].id,
    published: true,
    allowDownload: true,
    coverId: galleryFiles[0].id,
    createdAt: now(),
    updatedAt: now(),
    files: galleryFiles,
    favorites: [galleryFiles[3].id, galleryFiles[7].id],
  },
]
bookings[4].galleryId = galleries[0].id
galleries[0].featured = true
bookings[0].expenses = [
  { id: 'e00000001', concept: 'Renta de estudio', amount: 60000, date: bookings[0].date },
  { id: 'e00000002', concept: 'Maquillaje', amount: 45000, date: bookings[0].date },
]
bookings[4].expenses = [{ id: 'e00000003', concept: 'Asistente', amount: 50000, date: bookings[4].date }]

const notifications = [
  { id: 4, type: 'booking', title: 'Nueva reserva: Andrea Villarreal', body: 'Video · Reel', url: '/admin', read: false, createdAt: new Date(Date.now() - 18 * 60e3).toISOString() },
  { id: 3, type: 'payment', title: 'Pago recibido: $1,800', body: 'Sofía Leal · Pago al reservar', url: '/admin', read: false, createdAt: new Date(Date.now() - 3 * 3600e3).toISOString() },
  { id: 2, type: 'contract', title: 'Contrato firmado', body: 'Daniela Garza firmó su contrato', url: '/admin', read: true, createdAt: new Date(Date.now() - 26 * 3600e3).toISOString() },
  { id: 1, type: 'gallery', title: 'Daniela abrió su galería', body: 'Daniela · Sesión de invierno', url: '/admin/entregas', read: true, createdAt: new Date(Date.now() - 50 * 3600e3).toISOString() },
]

/* Archivos subidos en la demo: se guardan como blobs locales */
const blobs = new Map<string, string>()
const url = (key?: string | null) => (key ? blobs.get(key) ?? (key.startsWith('demo/') ? key : img(key)) : null)

/* ───────────── Utilidades ───────────── */

const me = () => users.find((u) => u.id === sessionUserId && !u.suspended) ?? null
const pub = (u: User): PublicProfile => {
  const { email: _e, password: _p, createdAt: _c, suspended: _s, isSuper: _i, ...rest } = u
  void _e, void _p, void _c, void _s, void _i
  return rest
}
const images = (u: User) => ({
  avatarUrl: url(u.avatarKey),
  coverUrl: url(u.coverKey),
  packages: Object.fromEntries(u.services.flatMap((s) => s.packages.filter((p) => p.image).map((p) => [p.id, url(p.image)]))),
})
const byHandle = (h: string) => users.find((u) => u.handle === h.toLowerCase() && !u.suspended)

function slots(u: User, date: string, duration: number) {
  const s = u.settings
  if (!isDateOpen(date, s)) return []
  const hours = s.hours[weekday(date)]
  if (!hours) return []
  const [open, close] = hours.map(toMin)
  const busy = bookings
    .filter((b) => b.userId === u.id && b.date === date && ['paid', 'confirmed', 'completed', 'pending'].includes(b.status))
    .map((b) => [toMin(b.time) - s.bufferMin, toMin(b.time) + b.durationMin + s.bufferMin] as const)
  const n = nowIn(s.timeZone)
  const earliest = absMinutes(n.date, n.minutes) + s.minLeadHours * 60
  const out: string[] = []
  for (let t = open; t + duration <= close; t += s.slotStepMin) {
    if (absMinutes(date, t) < earliest) continue
    if (busy.some(([a, b]) => t < b && t + duration > a)) continue
    out.push(toHHMM(t))
  }
  return out
}

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}
const fail = (m: string, status = 400): never => {
  throw new HttpError(status, m)
}
const needUser = () => me() ?? fail('No autorizado', 401)
const needSuper = () => {
  const u = me()
  if (!u?.isSuper) fail('Solo super admin', 403)
  return u!
}
const ownGallery = (id: string) => galleries.find((g) => g.id === id && g.userId === needUser().id) ?? fail('No encontrada', 404)

/* ───────────── Rutas ───────────── */

type Handler = (m: RegExpMatchArray, body: Json, q: URLSearchParams) => unknown
const routes: [string, RegExp, Handler][] = []
const DEMO_MANUAL = {
  bank: { bank: 'BBVA', holder: 'Retratos Con Amor', clabe: '012580001234567891' },
  oxxo: { card: '4152313800112233', bank: 'BBVA', holder: 'Retratos Con Amor' },
  whatsapp: '+528112345678',
}
const route = (method: string, re: string, h: Handler) => routes.push([method, new RegExp(`^${re}$`), h])

const PLANS = [
  { id: 'gratis', name: 'Gratis', monthly: 0, yearly: 0, storageGb: 5, maxGalleries: 1, features: ['1 galería activa con 5 GB', 'Tu página de reservas y tarjeta digital', 'Agenda con o sin pago', 'Para siempre, sin tarjeta'] },
  { id: 'trial', name: 'Prueba gratis', monthly: 0, yearly: 0, storageGb: 150, public: false, features: ['14 días con todo lo del plan Fundador'] },
  { id: 'fundador', name: 'Fundador', monthly: 99, yearly: 990, storageGb: 150, badge: 'Primeros 50 estudios', highlight: true, regularMonthly: 189, regularYearly: 1890, features: ['Galerías con 150 GB para fotos y videos', 'Eventos y clientes ilimitados', 'Cobros en línea: anticipo, abonos y saldo', 'Galería bloqueada hasta que te liquiden', 'Contratos que tu cliente firma desde el celular', 'Abonos, gastos, ganancia real y socios', 'Cotizaciones y recordatorios por WhatsApp', 'Avisos en tu celular', 'Precio congelado para siempre'] },
  { id: 'pro', name: 'Pro', monthly: 189, yearly: 1890, storageGb: 300, features: ['Galerías con 300 GB', 'Todo lo del plan Fundador', 'Links para wedding planners con comisión', 'Venta de fotos extra en la galería', 'Soporte por WhatsApp'] },
  { id: 'estudio', name: 'Estudio', monthly: 349, yearly: 3490, storageGb: 1000, features: ['Galerías con 1 TB', 'Todo lo del plan Pro', 'Ideal para bodas y video', 'Soporte prioritario'] },
]
const userPlans = new Map<string, { id: string; until: string | null }>([
  ['u0000000001', { id: 'fundador', until: addDays(today, 320) }],
  ['u0000000002', { id: 'trial', until: addDays(today, 9) }],
])
function planInfo(userId: string) {
  const up = userPlans.get(userId) ?? { id: 'trial', until: addDays(today, 14) }
  const p = PLANS.find((x) => x.id === up.id) ?? PLANS[0]
  const daysLeft = up.until ? Math.ceil((new Date(`${up.until}T23:59:59Z`).getTime() - Date.now()) / 864e5) : null
  return { id: p.id, name: p.name, storageGb: p.storageGb, until: up.until, daysLeft, expired: false, trial: p.id === 'trial', free: p.id === 'gratis', maxGalleries: (p as { maxGalleries?: number }).maxGalleries ?? null, endedFrom: null }
}
const usage = (userId: string) => galleries.filter((g) => g.userId === userId).reduce((s, g) => s + g.files.reduce((t, f) => t + f.size, 0), 0)

route('GET', '/plans', () => ({ plans: PLANS.filter((p) => p.public !== false), currency: 'MXN' }))
route('GET', '/health', () => ({ ok: true, database: { kind: 'demo' }, storage: { kind: 'demo' } }))
route('GET', '/me', () => {
  const u = me()
  return u ? { user: { ...pub(u), email: u.email, isSuper: !!u.isSuper }, images: images(u), plan: planInfo(u.id), usage: { bytes: usage(u.id) } } : { user: null }
})
route('POST', '/auth/login', (_m, b) => {
  const id = String(b.email ?? '').toLowerCase()
  const u = users.find((x) => x.email === id || (id === 'admin' && x.isSuper))
  if (!u) fail('Usuario o contraseña incorrectos', 401)
  sessionUserId = u!.id
  return { ok: true }
})
route('POST', '/auth/logout', () => {
  sessionUserId = null
  return { ok: true }
})
route('POST', '/auth/signup', (_m, b) => {
  const handle = String(b.handle)
  if (users.some((u) => u.handle === handle)) fail('Ese link ya está en uso.', 409)
  const u: User = {
    ...pub(lumen),
    id: `u${rid()}`,
    handle,
    displayName: String(b.displayName),
    kind: b.kind === 'brand' ? 'brand' : 'personal',
    bio: '',
    city: '',
    links: [],
    whatsapp: '',
    avatarKey: undefined,
    coverKey: undefined,
    settings: defaultSettings(),
    services: defaultServices(),
    email: String(b.email),
    password: '',
    createdAt: now(),
  }
  users.push(u)
  sessionUserId = u.id
  return { ok: true }
})
route('GET', '/handles', (_m, _b, q) => {
  const h = q.get('h') ?? ''
  if (!/^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])$/.test(h)) return { available: false, reason: 'invalid' }
  const taken = users.some((u) => u.handle === h && u.id !== me()?.id)
  return { available: !taken, reason: taken ? 'taken' : null }
})
route('GET', '/profiles/([a-z0-9-]+)', (m) => {
  const u = byHandle(m[1]) ?? fail('Perfil no encontrado', 404)
  const { partners: _pa, planners: _pl, contractTemplate: _ct, ...profile } = pub(u)
  void _pa, void _pl, void _ct
  const portfolio = galleries
    .filter((g) => g.userId === u.id && g.featured && g.published)
    .flatMap((g) => g.files.filter((f) => f.type === 'image'))
    .slice(0, 12)
    .map((f) => ({ thumb: url(f.thumbKey), width: f.width, height: f.height }))
  return {
    profile: { ...profile, hasOnlinePayments: true, reviews: (u.reviews ?? []).filter((r) => r.approved).map(({ name, rating, text, createdAt }) => ({ name, rating, text, createdAt })) },
    images: images(u),
    portfolio,
  }
})
route('GET', '/availability', (_m, _b, q) => {
  const u = byHandle(q.get('u') ?? '') ?? fail('Perfil no encontrado', 404)
  const found = findPackage(u.services, q.get('package') ?? '') ?? fail('Paquete no encontrado')
  return { slots: slots(u, q.get('date') ?? '', found.pkg.durationMin) }
})
route('POST', '/bookings', (_m, b) => {
  const u = byHandle(String(b.handle)) ?? fail('Perfil no encontrado', 404)
  const found = findPackage(u.services, String(b.packageId)) ?? fail('Paquete no encontrado')
  const payMode = b.payMode as Booking['payMode']
  if (!enabledPayModes(u.settings).includes(payMode)) fail('Esa opción de pago no está disponible.')
  const date = String(b.date)
  if (!slots(u, date, found.pkg.durationMin).includes(String(b.time))) fail('Ese horario acaba de ocuparse. Elige otro, por favor.', 409)
  const amountDue = amountFor(payMode, found.pkg.price, u.settings.depositPercent)
  const later = payMode === 'later' || amountDue === 0
  const bk: Booking = {
    id: `${u.id}-${date.replaceAll('-', '')}-${rid()}`,
    userId: u.id,
    handle: u.handle,
    createdAt: now(),
    serviceId: found.service.id,
    serviceName: found.service.name,
    packageId: found.pkg.id,
    packageName: found.pkg.name,
    date,
    time: String(b.time),
    durationMin: found.pkg.durationMin,
    price: found.pkg.price,
    currency: u.settings.currency,
    payMode,
    amountDue,
    amountPaid: 0,
    status: later ? 'confirmed' : 'pending',
    client: b.client as Booking['client'],
  }
  bookings.push(bk)
  return { id: bk.id, url: later ? `/${u.handle}/confirmado?b=${bk.id}` : `/pago-demo?b=${bk.id}` }
})
route('GET', '/bookings/([0-9a-z-]+)', (m) => {
  const bk = bookings.find((x) => x.id === m[1]) ?? fail('No encontrada', 404)
  const o = users.find((u) => u.id === bk.userId)!
  return { booking: bk, owner: { handle: o.handle, displayName: o.displayName, timeZone: o.settings.timeZone, ...images(o) } }
})
route('POST', '/bookings/([0-9a-z-]+)/demo-pay', (m) => {
  const bk = bookings.find((x) => x.id === m[1]) ?? fail('No encontrada', 404)
  if (bk.status === 'pending') {
    bk.payments = [...(bk.payments ?? []), { id: `p${rid(8)}`, amount: bk.amountDue, date: today, method: 'en línea', note: 'Pago al reservar' }]
    Object.assign(bk, { status: 'paid', amountPaid: sumPaid(bk), paymentRef: `demo_${Date.now()}` })
  }
  return { ok: true }
})

/* Galería del cliente */
route('GET', '/g/([0-9A-Za-z]+)', (m) => {
  const g = galleries.find((x) => (x.slug === m[1] || x.slug.slice(0, 7) === m[1]) && x.published) ?? fail('No encontrada', 404)
  const o = users.find((u) => u.id === g.userId)!
  return {
    locked: false,
    title: g.title,
    clientName: g.clientName,
    message: g.message ?? '',
    date: g.createdAt,
    coverId: g.coverId,
    allowDownload: g.allowDownload,
    favorites: g.favorites ?? [],
    files: g.files.map((f) => ({ ...f, thumb: url(f.thumbKey) ?? (f.type === 'image' ? url(f.key) : null), src: url(f.key), download: g.allowDownload ? url(f.key) : null })),
    studioName: o.displayName,
    studioEmail: o.contactEmail,
    studioAvatar: url(o.avatarKey),
    studioWhatsapp: o.whatsapp,
    ownerHandle: o.handle,
  }
})
route('POST', '/g/([0-9A-Za-z]+)/unlock', () => ({ ok: true }))
route('POST', '/g/([0-9A-Za-z]+)/favorite', (m, b) => {
  const g = galleries.find((x) => x.slug === m[1]) ?? fail('No encontrada', 404)
  const fav = new Set(g.favorites ?? [])
  if (b.on) fav.add(String(b.fileId))
  else fav.delete(String(b.fileId))
  g.favorites = [...fav]
  return { favorites: g.favorites }
})

/* Panel */
route('GET', '/admin/bookings', () => {
  const u = needUser()
  return {
    bookings: bookings.filter((b) => b.userId === u.id).map((b) => ({ ...b, canPayOnline: true })),
    galleryCount: galleries.filter((g) => g.userId === u.id).length,
    handle: u.handle,
    currency: u.settings.currency,
    timeZone: u.settings.timeZone,
    depositPercent: u.settings.depositPercent,
  }
})
route('PATCH', '/admin/bookings/([0-9a-z-]+)', (m, b) => {
  const u = needUser()
  const bk = bookings.find((x) => x.id === m[1] && x.userId === u.id) ?? fail('No encontrada', 404)
  Object.assign(bk, b)
  return { booking: bk }
})
const sumPaid = (b: Booking) => (b.payments ?? []).reduce((s, p) => s + p.amount, 0)
route('POST', '/admin/bookings/([0-9a-z-]+)/payments', (m, b) => {
  const u = needUser()
  const bk = bookings.find((x) => x.id === m[1] && x.userId === u.id) ?? fail('No encontrada', 404)
  const amount = Math.round(Number(b.amount) * 100)
  if (!(amount > 0)) fail('Escribe un monto mayor a cero.')
  bk.payments = [...(bk.payments ?? []), { id: `p${rid(8)}`, amount, date: String(b.date), method: b.method as 'efectivo', note: String(b.note ?? '') }]
  bk.amountPaid = sumPaid(bk)
  if (bk.status === 'pending' || bk.status === 'confirmed') bk.status = 'paid'
  return { booking: bk }
})
route('DELETE', '/admin/bookings/([0-9a-z-]+)/payments', (m, _b, q) => {
  const u = needUser()
  const bk = bookings.find((x) => x.id === m[1] && x.userId === u.id) ?? fail('No encontrada', 404)
  bk.payments = (bk.payments ?? []).filter((p) => p.id !== q.get('pid'))
  bk.amountPaid = sumPaid(bk)
  return { booking: bk }
})

route('POST', '/admin/bookings/([0-9a-z-]+)/expenses', (m, b) => {
  const u = needUser()
  const bk = bookings.find((x) => x.id === m[1] && x.userId === u.id) ?? fail('No encontrada', 404)
  const amount = Math.round(Number(b.amount) * 100)
  const concept = String(b.concept ?? '').trim()
  if (!concept || !(amount > 0)) fail('Escribe el concepto y un monto mayor a cero.')
  bk.expenses = [...(bk.expenses ?? []), { id: `e${rid(8)}`, concept, amount, date: bk.date }]
  return { booking: bk }
})
route('DELETE', '/admin/bookings/([0-9a-z-]+)/expenses', (m, _b, q) => {
  const u = needUser()
  const bk = bookings.find((x) => x.id === m[1] && x.userId === u.id) ?? fail('No encontrada', 404)
  bk.expenses = (bk.expenses ?? []).filter((e) => e.id !== q.get('eid'))
  return { booking: bk }
})

/* Avisos, pagos en línea, reseñas y calendario */
route('GET', '/admin/notifications', () => {
  needUser()
  return { notifications, unread: notifications.filter((n) => !n.read).length, pushDevices: 0 }
})
route('POST', '/admin/notifications/read', () => {
  notifications.forEach((n) => (n.read = true))
  return { ok: true }
})
route('GET', '/push/key', () => ({ key: null }))
route('POST', '/admin/push/subscribe', () => fail('En la vista previa no se pueden activar avisos al celular. En focuss.online sí.'))
let stripe: { connected: boolean; hint: string | null; mode: string | null } = { connected: true, hint: 'sk_test_…4242', mode: 'test' }
route('GET', '/admin/payments', () => ({ ...stripe, demo: true }))
route('PUT', '/admin/payments', (_m, b) => {
  const k = String(b.secretKey ?? b.secret ?? '')
  if (!/^(sk|rk)_(test|live)_/.test(k)) fail('Esa no parece una clave secreta de Stripe (empieza con sk_live_ o sk_test_).')
  stripe = { connected: true, hint: `${k.slice(0, 8)}…${k.slice(-4)}`, mode: k.includes('_test_') ? 'test' : 'live' }
  return { ...stripe, demo: true }
})
route('DELETE', '/admin/payments', () => {
  stripe = { connected: false, hint: null, mode: null }
  return { ...stripe, demo: true }
})
route('PATCH', '/admin/reviews/(r[0-9a-z]+)', (m, b) => {
  const u = needUser()
  u.reviews = (u.reviews ?? []).map((r) => (r.id === m[1] ? { ...r, approved: !!b.approved } : r))
  return { reviews: u.reviews }
})
route('DELETE', '/admin/reviews/(r[0-9a-z]+)', (m) => {
  const u = needUser()
  u.reviews = (u.reviews ?? []).filter((r) => r.id !== m[1])
  return { reviews: u.reviews }
})
let icalUrl: string | null = null
route('GET', '/admin/ical', () => ({ url: icalUrl }))
route('POST', '/admin/ical', () => {
  icalUrl = `https://focuss.online/api/ical/${needUser().id}/${rid(24)}.ics`
  return { url: icalUrl }
})
route('POST', '/auth/forgot', () => ({ ok: true, mail: true }))
route('POST', '/auth/reset', () => fail('En la vista previa no se cambian contraseñas.'))
route('POST', '/g/([0-9A-Za-z]+)/review', (m, b) => {
  const g = galleries.find((x) => x.slug === m[1]) ?? fail('No encontrada', 404)
  const text = String(b.text ?? '').trim()
  if (text.length < 5) fail('Cuéntanos un poco más.')
  const o = users.find((u) => u.id === g.userId)!
  o.reviews = [{ id: `r${rid(8)}`, name: String(b.name || g.clientName), rating: Math.max(1, Math.min(5, Number(b.rating) || 5)), text, createdAt: now(), approved: false }, ...(o.reviews ?? [])]
  notifications.unshift({ id: notifications.length + 1, type: 'review', title: `Nueva reseña de ${o.reviews[0].name}`, body: text.slice(0, 80), url: '/admin/perfil', read: false, createdAt: now() })
  return { ok: true }
})
route('POST', '/g/([0-9A-Za-z]+)/pay', () => fail('Esta galería ya está liquidada.'))
route('POST', '/admin/galleries/(g[0-9a-z]+)/email', (_m, b) => {
  if (!/^\S+@\S+\.\S+$/.test(String(b.email ?? ''))) fail('Escribe el correo del cliente.')
  return { ok: true }
})

/* Links de cobro */
type DemoCharge = { id: string; token: string; concept: string; amount: number; currency: string; allowPartial: boolean; bookingId: string | null; followBalance?: boolean; clientName: string; clientPhone?: string; dueDate: string | null; status: string; payments: { id: string; amount: number; date: string; method: string }[]; createdAt: string; viewedAt?: string }
const charges: DemoCharge[] = [
  { id: 'k0000000001', token: 'DemoAlbum0000001', concept: 'Álbum impreso 30×30', amount: 180000, currency: 'mxn', allowPartial: false, bookingId: null, clientName: 'Laura Méndez', clientPhone: '+52 81 5555 9999', dueDate: addDays(today, 5), status: 'open', payments: [], createdAt: now(), viewedAt: now() },
]
const chargeOut = (c: DemoCharge) => {
  const paid = c.payments.reduce((s, p) => s + p.amount, 0)
  const bk = c.bookingId ? bookings.find((b) => b.id === c.bookingId) : null
  const remaining = bk && c.followBalance ? Math.max(0, bk.price - sumPaid(bk)) : Math.max(0, c.amount - paid)
  return {
    ...c,
    paid,
    remaining,
    status: c.status === 'cancelled' ? 'cancelled' : remaining <= 0 ? 'paid' : paid ? 'partial' : 'open',
    url: `https://focuss.online/p/${c.token}`,
    bookingLabel: bk ? `${bk.serviceName} · ${bk.packageName}` : undefined,
  }
}
route('GET', '/admin/charges', () => ({ charges: charges.filter(() => needUser()).map(chargeOut), canPayOnline: true, hasBank: true }))
route('POST', '/admin/charges', (_m, b) => {
  const u = needUser()
  const bk = b.bookingId ? bookings.find((x) => x.id === b.bookingId) : null
  const follow = !!bk && !!b.followBalance
  const amount = follow ? bk!.price - sumPaid(bk!) : Math.round(Number(b.amount) * 100)
  if (!(amount >= 1000)) fail('El monto mínimo es de $10.')
  const c: DemoCharge = {
    id: `k${rid(10)}`, token: rid(16), concept: String(b.concept || (bk ? `Saldo · ${bk.serviceName} ${bk.packageName}` : '')) || fail('Escribe el concepto del cobro.'),
    amount, currency: u.settings.currency, allowPartial: !!b.allowPartial, bookingId: bk?.id ?? null, followBalance: follow,
    clientName: String(b.clientName || bk?.client.name || '') || fail('Escribe el nombre del cliente.'), clientPhone: String(b.clientPhone || bk?.client.phone || ''),
    dueDate: (b.dueDate as string) || null, status: 'open', payments: [], createdAt: now(),
  }
  charges.unshift(c)
  return { charge: chargeOut(c) }
})
route('POST', '/admin/charges/(k[0-9a-z]+)/payments', (m, b) => {
  const c = charges.find((x) => x.id === m[1]) ?? fail('No encontrado', 404)
  const amount = Math.round(Number(b.amount) * 100)
  c.payments.push({ id: `p${rid(8)}`, amount, date: today, method: String(b.method) })
  const bk = c.bookingId ? bookings.find((x) => x.id === c.bookingId) : null
  if (bk) {
    bk.payments = [...(bk.payments ?? []), { id: `p${rid(8)}`, amount, date: today, method: b.method as 'efectivo', note: `Link de cobro: ${c.concept}` }]
    bk.amountPaid = sumPaid(bk)
  }
  return { charge: chargeOut(c) }
})
route('PATCH', '/admin/charges/(k[0-9a-z]+)', (m, b) => {
  const c = charges.find((x) => x.id === m[1]) ?? fail('No encontrado', 404)
  c.status = b.cancelled ? 'cancelled' : 'open'
  return { charge: chargeOut(c) }
})
route('DELETE', '/admin/charges/(k[0-9a-z]+)', (m) => {
  charges.splice(charges.findIndex((x) => x.id === m[1]), 1)
  return { ok: true }
})
route('GET', '/p/([A-Za-z0-9]+)', (m) => {
  const c = charges.find((x) => x.token === m[1]) ?? fail('Link no válido', 404)
  const { payments: _p, ...rest } = chargeOut(c)
  void _p
  return { charge: rest, studio: { displayName: ana.displayName, handle: ana.handle, whatsapp: ana.whatsapp, avatarUrl: url(ana.avatarKey) }, canPayOnline: true, bank: { bank: 'BBVA', holder: 'Retratos Con Amor', clabe: '012 580 00123456789 1' }, manual: DEMO_MANUAL }
})
route('POST', '/p/([A-Za-z0-9]+)/pay', () => fail('En la vista previa no se cobra. En focuss.online abre el pago de Stripe.'))

/* Suscripción a Focuss */
route('GET', '/admin/billing', () => ({
  plan: planInfo(needUser().id), enabled: true, founderLeft: 37, subscription: null, usageBytes: usage(needUser().id),
  plans: PLANS.filter((p) => p.monthly > 0),
}))
route('POST', '/admin/billing/checkout', () => fail('En la vista previa no se cobra. En focuss.online abre el pago con tarjeta de Stripe.'))
route('GET', '/super/mail', () => ({
  domain: 'focuss.online',
  accounts: {
    notifications: { from: 'notificaciones@focuss.online', fromName: 'Focuss', host: 'smtp.hostinger.com', port: 465, user: '', hasPass: true, source: 'panel', effective: 'notificaciones@focuss.online' },
    quotes: { from: '', fromName: '', host: 'smtp.hostinger.com', port: 465, user: '', hasPass: false, source: 'notifications', effective: 'notificaciones@focuss.online' },
  },
}))
route('PUT', '/super/mail', () => ({ ok: true }))
route('DELETE', '/super/mail/(notifications|quotes)', () => ({ ok: true }))
route('POST', '/super/mail/test', () => fail('En la vista previa no se mandan correos. En focuss.online sí.'))
route('POST', '/admin/quotes/email', () => fail('En la vista previa no se mandan correos. En focuss.online sale de cotizaciones@focuss.online con el PDF.'))
route('GET', '/super/billing', () => ({ connected: true, hint: 'sk_live_…9f2a', mode: 'live', hasWebhook: true, webhookUrl: 'https://focuss.online/api/stripe/webhook', founderUsed: 13, founderSlots: 50, subscribers: 21, mrr: 278700 }))
route('PUT', '/super/billing', () => ({ ok: true }))

const contracts = new Map<string, string>()
const DEMO_CONTRACT =
  'CONTRATO DE PRESTACIÓN DE SERVICIOS FOTOGRÁFICOS\n\nEntre {estudio} ("el estudio") y {cliente} ("el cliente").\n\n' +
  '1. Servicio. {servicio} · paquete {paquete}, el {fecha} a las {hora}.\n' +
  '2. Precio. El precio total es de {precio}. El cliente ha pagado {pagado} y el saldo de {saldo} se cubre a más tardar el día de la sesión.\n' +
  '3. Cambios de fecha. Se puede reprogramar sin costo avisando con al menos 48 horas. El anticipo no es reembolsable.\n' +
  '4. Entrega. Las fotos editadas se entregan en una galería privada en línea.\n' +
  '5. Uso de imágenes. El estudio puede usar una selección en su portafolio, salvo que el cliente indique lo contrario.\n\n' +
  'Al firmar, ambas partes aceptan estos términos.'
const mx = (c: number) => `$${(c / 100).toLocaleString('es-MX')} MXN`
route('POST', '/admin/bookings/([0-9a-z-]+)/contract', (m) => {
  const u = needUser()
  const bk = bookings.find((x) => x.id === m[1] && x.userId === u.id) ?? fail('No encontrada', 404)
  const token = bk.contract?.token ?? rid(24)
  const paid = sumPaid(bk)
  const body = (u.contractTemplate || DEMO_CONTRACT)
    .replaceAll('{estudio}', u.displayName)
    .replaceAll('{cliente}', bk.client.name)
    .replaceAll('{servicio}', bk.serviceName)
    .replaceAll('{paquete}', bk.packageName)
    .replaceAll('{fecha}', bk.date)
    .replaceAll('{hora}', bk.time)
    .replaceAll('{precio}', mx(bk.price))
    .replaceAll('{pagado}', mx(paid))
    .replaceAll('{saldo}', mx(bk.price - paid))
  bk.contract = { token, body, createdAt: now() }
  contracts.set(token, bk.id)
  return { booking: bk }
})
route('GET', '/contracts/([A-Za-z0-9]+)', (m) => {
  const bk = bookings.find((x) => x.id === contracts.get(m[1])) ?? fail('Contrato no encontrado', 404)
  const o = users.find((u) => u.id === bk.userId)!
  const c = bk.contract!
  return {
    contract: { body: c.body, createdAt: c.createdAt, signedAt: c.signedAt ?? null, signerName: c.signerName ?? null, signature: (c.signature as string) ?? null },
    booking: { clientName: bk.client.name, serviceName: bk.serviceName, packageName: bk.packageName, date: bk.date, time: bk.time },
    studio: { displayName: o.displayName, handle: o.handle, avatarUrl: url(o.avatarKey) },
  }
})
route('POST', '/contracts/([A-Za-z0-9]+)/sign', (m, b) => {
  const bk = bookings.find((x) => x.id === contracts.get(m[1])) ?? fail('Contrato no encontrado', 404)
  Object.assign(bk.contract!, { signedAt: now(), signerName: String(b.name), signature: String(b.signature) })
  return { ok: true }
})

route('GET', '/admin/galleries', () => {
  const u = needUser()
  return {
    galleries: galleries
      .filter((g) => g.userId === u.id)
      .map((g) => {
        const cover = g.files.find((f) => f.id === g.coverId) ?? g.files.find((f) => f.thumbKey)
        return {
          id: g.id,
          slug: g.slug,
          short: g.slug.slice(0, 7),
          title: g.title,
          clientName: g.clientName,
          createdAt: g.createdAt,
          published: g.published,
          hasPin: !!g.pinHash,
          photos: g.files.filter((f) => f.type === 'image').length,
          videos: g.files.filter((f) => f.type === 'video').length,
          coverUrl: cover ? url(cover.thumbKey ?? cover.key) : null,
        }
      }),
  }
})
route('POST', '/admin/galleries', (_m, b) => {
  const u = needUser()
  const bk = b.bookingId ? bookings.find((x) => x.id === b.bookingId) : undefined
  if (bk?.galleryId) return { id: bk.galleryId }
  const g: Gallery = {
    id: `g${rid()}`,
    userId: u.id,
    slug: rid(12),
    title: String(b.title),
    clientName: String(b.clientName),
    clientEmail: (b.clientEmail as string) || null,
    message: '',
    bookingId: bk?.id ?? null,
    published: true,
    allowDownload: true,
    createdAt: now(),
    updatedAt: now(),
    files: [],
    favorites: [],
  }
  galleries.unshift(g)
  if (bk) bk.galleryId = g.id
  return { id: g.id }
})
route('GET', '/admin/galleries/(g[0-9a-z]+)', (m) => {
  const g = ownGallery(m[1])
  const bk = g.bookingId ? bookings.find((x) => x.id === g.bookingId) : null
  const { files, pinHash, ...meta } = g
  return {
    gallery: { ...meta, short: g.slug.slice(0, 7), hasPin: !!pinHash },
    files: files.map((f) => ({ ...f, thumbUrl: url(f.thumbKey) ?? (f.type === 'image' ? url(f.key) : null) })),
    bookingLabel: bk ? `${bk.serviceName} · ${bk.packageName} — ${bk.date}` : null,
  }
})
route('PATCH', '/admin/galleries/(g[0-9a-z]+)', (m, b) => {
  const g = ownGallery(m[1])
  const { pin, ...rest } = b
  Object.assign(g, rest)
  if (pin !== undefined) g.pinHash = pin ? 'demo' : undefined
  return { ok: true }
})
route('DELETE', '/admin/galleries/(g[0-9a-z]+)', (m) => {
  const g = ownGallery(m[1])
  galleries.splice(galleries.indexOf(g), 1)
  return { ok: true }
})
route('POST', '/admin/galleries/(g[0-9a-z]+)/upload', (m, b) => {
  const g = ownGallery(m[1])
  const fileId = rid()
  const key = `deliverables/${g.id}/${fileId}-${b.name}`
  const res: Json = { fileId, key, uploadUrl: `/__demo_upload/${key}` }
  if (b.withThumb) {
    res.thumbKey = `deliverables/${g.id}/thumbs/${fileId}.webp`
    res.thumbUploadUrl = `/__demo_upload/${res.thumbKey}`
  }
  return res
})
route('POST', '/admin/galleries/(g[0-9a-z]+)/files', (m, b) => {
  const g = ownGallery(m[1])
  const added = ((b.files as FileItem[]) ?? []).map((f) => ({ ...f, uploadedAt: now() }))
  g.files.push(...added)
  if (!g.coverId) g.coverId = g.files.find((f) => f.type === 'image')?.id
  return { files: added }
})
route('DELETE', '/admin/galleries/(g[0-9a-z]+)/files', (m, _b, q) => {
  const g = ownGallery(m[1])
  g.files = g.files.filter((f) => f.id !== q.get('fileId'))
  return { ok: true }
})
route('GET', '/admin/profile', () => {
  const u = needUser()
  return { profile: pub(u), images: images(u), defaultContract: DEMO_CONTRACT }
})
route('PATCH', '/admin/profile', (_m, b) => {
  const u = needUser()
  Object.assign(u, b)
  return { profile: pub(u), images: images(u) }
})
route('POST', '/admin/profile/image', (_m, b) => {
  const u = needUser()
  const key = `profiles/${u.id}/${b.kind}-${rid()}.webp`
  return { key, uploadUrl: `/__demo_upload/${key}` }
})

/* Super admin */
route('GET', '/super/users', () => {
  needSuper()
  return {
    users: users.map((u) => ({
      id: u.id,
      handle: u.handle,
      displayName: u.displayName,
      kind: u.kind,
      email: u.email,
      createdAt: u.createdAt,
      suspended: !!u.suspended,
      isSuper: !!u.isSuper,
      bookings: bookings.filter((b) => b.userId === u.id).length,
      galleries: galleries.filter((g) => g.userId === u.id).length,
      plan: planInfo(u.id),
      usageBytes: usage(u.id),
    })),
    plans: PLANS,
  }
})
route('POST', '/super/users', (_m, b) => {
  needSuper()
  if (users.some((u) => u.handle === b.handle)) fail('Ese link ya está en uso.', 409)
  const u: User = { ...lumen, id: `u${rid()}`, handle: String(b.handle), displayName: String(b.displayName), kind: b.kind === 'brand' ? 'brand' : 'personal', email: String(b.email), createdAt: now(), avatarKey: undefined, isSuper: false }
  users.push(u)
  const password = (b.password as string) || rid(12)
  return { user: { id: u.id, handle: u.handle, displayName: u.displayName, kind: u.kind, email: u.email, createdAt: u.createdAt }, password }
})
route('PATCH', '/super/users/(u[0-9a-z]+)', (m, b) => {
  needSuper()
  const u = users.find((x) => x.id === m[1]) ?? fail('No encontrado', 404)
  if ('suspended' in b) u.suspended = !!b.suspended
  if (b.plan) userPlans.set(u.id, { id: String(b.plan), until: (b.until as string) || null })
  return { ok: true, plan: planInfo(u.id) }
})
route('POST', '/super/users/(u[0-9a-z]+)/password', () => {
  needSuper()
  return { password: rid(12) }
})

/* ───────────── Instalación ───────────── */

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } })

export function installMockApi() {
  const realFetch = window.fetch.bind(window)
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const raw = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    const u = new URL(raw, 'https://demo.local')
    if (!u.pathname.startsWith('/api/')) return realFetch(input, init)
    const method = (init?.method ?? 'GET').toUpperCase()
    const path = u.pathname.slice(4)
    let body: Json = {}
    try {
      body = init?.body ? JSON.parse(String(init.body)) : {}
    } catch {
      body = {}
    }
    await new Promise((r) => setTimeout(r, 120))
    for (const [m, re, h] of routes) {
      const match = path.match(re)
      if (m === method && match) {
        try {
          return json(h(match, body, u.searchParams))
        } catch (e) {
          return e instanceof HttpError ? json({ error: e.message }, e.status) : json({ error: String(e) }, 500)
        }
      }
    }
    return json({ error: 'Ruta no encontrada' }, 404)
  }

  // Subidas: se simulan con progreso y quedan como blobs locales.
  const open = XMLHttpRequest.prototype.open
  const send = XMLHttpRequest.prototype.send
  XMLHttpRequest.prototype.open = function (this: XMLHttpRequest & { __demo?: string }, method: string, target: string | URL, ...rest: unknown[]) {
    const t = String(target)
    if (t.startsWith('/__demo_upload/')) this.__demo = t.slice('/__demo_upload/'.length)
    // @ts-expect-error firma variable de open
    return open.call(this, method, t.startsWith('/__demo_upload/') ? 'data:,' : target, ...rest)
  }
  XMLHttpRequest.prototype.send = function (this: XMLHttpRequest & { __demo?: string }, data?: Document | XMLHttpRequestBodyInit | null) {
    const key = this.__demo
    if (!key) return send.call(this, data)
    if (data instanceof Blob) blobs.set(key, URL.createObjectURL(data))
    let p = 0
    const tick = () => {
      p = Math.min(1, p + 0.25)
      const onp = this.upload.onprogress as ((e: { lengthComputable: boolean; loaded: number; total: number }) => void) | null
      onp?.({ lengthComputable: true, loaded: p, total: 1 })
      if (p < 1) setTimeout(tick, 120)
      else {
        Object.defineProperty(this, 'status', { value: 200 })
        this.onload?.(new ProgressEvent('load') as ProgressEvent<EventTarget>)
      }
    }
    setTimeout(tick, 80)
  }
}

export const demoGallerySlug = galleries[0].slug
export const demoHandle = ana.handle
