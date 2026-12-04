/**
 * Tipos y valores por defecto compartidos entre cliente y servidor.
 * Cada fotógrafo/videógrafo tiene su perfil, paquetes y horario propios.
 */

export const platform = {
  name: 'Focuss',
  domain: 'focuss.online',
  tagline: 'Agenda, cobra y entrega. Todo desde tu link.',
  locale: 'es-MX',
}

export type Package = {
  id: string
  name: string
  durationMin: number
  price: number // centavos
  features: string[]
  popular?: boolean
  /** Foto del paquete (clave en el almacenamiento) */
  image?: string | null
}

export type Service = {
  id: string
  name: string
  description: string
  packages: Package[]
}

export type Hours = Record<number, [string, string] | null>

export type PayMode = 'deposit' | 'full' | 'later'

/** Qué opciones de pago ofrece el fotógrafo. Solo `later` = agenda sin pago. */
export type PayOptions = Record<PayMode, boolean>

export type Settings = {
  payOptions: PayOptions
  timeZone: string
  currency: string
  depositPercent: number
  holdMinutes: number
  bufferMin: number
  slotStepMin: number
  minLeadHours: number
  horizonDays: number
  hours: Hours
  blockedDates: string[]
}

export type ProfileKind = 'personal' | 'brand'

export type ProfileLink = { label: string; url: string }

/** Datos públicos del perfil (lo que ve el cliente en el link). */
export type Review = { id?: string; name: string; rating: number; text: string; createdAt: string; approved?: boolean; galleryId?: string }

export type PublicProfile = {
  id: string
  handle: string
  displayName: string
  kind: ProfileKind
  bio: string
  city: string
  contactEmail: string
  phone: string
  instagram: string
  /** Wedding planners con link y comisión incluida en el precio */
  planners?: { name: string; code: string; percent: number }[]
  /** Indica si el fotógrafo cobra en línea (Stripe) */
  hasOnlinePayments?: boolean
  manualPay?: boolean
  /** Socios y su porcentaje de la ganancia */
  partners?: { name: string; percent: number }[]
  /** Plantilla del contrato (vacío = plantilla por defecto) */
  contractTemplate?: string
  /** Datos para pagos por transferencia (se muestran en los links de cobro) */
  bankInfo?: { bank: string; holder: string; clabe: string; oxxoCard?: string; oxxoBank?: string; whatsappPay?: boolean }
  /** Reseñas de clientes (el público solo ve las aprobadas) */
  reviews?: Review[]
  /** Número de WhatsApp con lada internacional, ej. +52 55 1234 5678 */
  whatsapp: string
  /** Links extra de la tarjeta digital (portafolio, TikTok, YouTube, web…) */
  links: ProfileLink[]
  /** Claves en el bucket de la foto de perfil y la portada */
  avatarKey?: string
  coverKey?: string
  settings: Settings
  services: Service[]
}

export const RESERVED_HANDLES = new Set([
  'admin', 'api', 'g', 'c', 'p', 'cobros', 'olvide', 'restablecer', 'entrar', 'registro', 'salir', 'pago-demo', 'reservar', 'login', 'signup', 'app',
  'ayuda', 'precios', 'terminos', 'privacidad', 'static', 'public', 'favicon.ico', 'robots.txt', 'sitemap.xml',
])

export const HANDLE_RE = /^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])$/

export function slugifyHandle(input: string) {
  return input
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 30)
}

export function defaultSettings(): Settings {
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
    hours: {
      0: null,
      1: ['09:00', '19:00'],
      2: ['09:00', '19:00'],
      3: ['09:00', '19:00'],
      4: ['09:00', '19:00'],
      5: ['09:00', '19:00'],
      6: ['10:00', '16:00'],
    },
    blockedDates: [],
  }
}

export function defaultServices(): Service[] {
  return [
    {
      id: 'foto',
      name: 'Fotografía',
      description: 'Retrato, marca personal, producto y editorial.',
      packages: [
        { id: 'foto-esencial', name: 'Esencial', durationMin: 60, price: 180000, features: ['1 hora de sesión', '20 fotos editadas', 'Entrega en 5 días'] },
        { id: 'foto-editorial', name: 'Editorial', durationMin: 120, price: 320000, popular: true, features: ['2 horas de sesión', '50 fotos editadas', '2 cambios de look'] },
      ],
    },
    {
      id: 'video',
      name: 'Video',
      description: 'Reels, contenido de marca y eventos.',
      packages: [
        { id: 'video-reel', name: 'Reel', durationMin: 60, price: 250000, features: ['1 hora de grabación', '1 reel vertical 60s', 'Música licenciada'] },
        { id: 'video-historia', name: 'Historia', durationMin: 180, price: 650000, popular: true, features: ['3 horas de grabación', 'Video 2–3 min', '3 reels verticales'] },
      ],
    },
  ]
}

export function findPackage(services: Service[], packageId: string) {
  for (const service of services) {
    const pkg = service.packages.find((p) => p.id === packageId)
    if (pkg) return { service, pkg }
  }
  return null
}

export function formatMoney(cents: number, currency: string) {
  return new Intl.NumberFormat(platform.locale, {
    style: 'currency',
    currency: currency.toUpperCase(),
    currencyDisplay: 'narrowSymbol',
    maximumFractionDigits: cents % 100 === 0 ? 0 : 2,
  }).format(cents / 100)
}

export function formatDuration(min: number) {
  const h = Math.floor(min / 60)
  const m = min % 60
  if (h && m) return `${h} h ${m} min`
  if (h) return `${h} h`
  return `${m} min`
}

export function depositFor(price: number, percent: number) {
  return Math.round((price * percent) / 100)
}

export function enabledPayModes(s: Settings): PayMode[] {
  const modes = (['deposit', 'full', 'later'] as const).filter((m) => s.payOptions?.[m])
  return modes.length ? modes : ['later']
}

export function amountFor(mode: PayMode, price: number, depositPercent: number) {
  if (mode === 'full') return price
  if (mode === 'deposit') return depositFor(price, depositPercent)
  return 0
}

export function whatsappUrl(number: string, text?: string) {
  const digits = number.replace(/\D/g, '')
  if (digits.length < 8) return null
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ''}`
}

export function normalizeUrl(url: string) {
  const u = url.trim()
  if (!u) return ''
  return /^https?:\/\//i.test(u) ? u : `https://${u}`
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
}

export const CURRENCIES = ['mxn', 'usd', 'eur', 'cop', 'ars', 'clp', 'pen', 'gtq', 'crc', 'dop', 'uyu', 'bob', 'pyg']

export const TIME_ZONES = [
  'America/Mexico_City', 'America/Tijuana', 'America/Cancun', 'America/Monterrey', 'America/Bogota',
  'America/Lima', 'America/Santiago', 'America/Argentina/Buenos_Aires', 'America/Guatemala',
  'America/Costa_Rica', 'America/Santo_Domingo', 'America/Montevideo', 'America/Caracas',
  'America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles', 'Europe/Madrid',
]
