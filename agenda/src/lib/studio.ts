/**
 * Configuración del estudio. Edita este archivo para personalizar
 * nombre, servicios, paquetes, precios, horario y política de anticipo.
 * Los precios están en la unidad mínima de la moneda (centavos).
 */

export type Package = {
  id: string
  name: string
  durationMin: number
  price: number
  features: string[]
  popular?: boolean
}

export type Service = {
  id: string
  name: string
  kind: 'foto' | 'video' | 'foto-video'
  description: string
  packages: Package[]
}

export const studio = {
  name: 'Frame',
  fullName: 'Frame Studio',
  tagline: 'Fotografía y video sin fricción.',
  email: 'hola@framestudio.co',
  phone: '+1 (702) 555-0142',
  city: 'Las Vegas, NV',
  locale: 'es-MX',
  currency: 'usd',
  timeZone: 'America/Los_Angeles',

  /** Porcentaje de anticipo cuando el cliente no paga el total. */
  depositPercent: 30,
  /** Minutos que un horario queda reservado mientras el pago está pendiente. */
  holdMinutes: 30,
  /** Margen entre sesiones (minutos). */
  bufferMin: 30,
  /** Intervalo entre horarios ofrecidos (minutos). */
  slotStepMin: 30,
  /** Anticipación mínima para reservar (horas). */
  minLeadHours: 24,
  /** Hasta cuántos días en el futuro se puede reservar. */
  horizonDays: 90,
  /** Horario de atención por día de la semana (0 = domingo). null = cerrado. */
  hours: {
    0: null,
    1: ['09:00', '19:00'],
    2: ['09:00', '19:00'],
    3: ['09:00', '19:00'],
    4: ['09:00', '19:00'],
    5: ['09:00', '19:00'],
    6: ['10:00', '16:00'],
  } as Record<number, [string, string] | null>,
  /** Fechas bloqueadas (YYYY-MM-DD): vacaciones, festivos, etc. */
  blockedDates: [] as string[],
}

export const services: Service[] = [
  {
    id: 'foto',
    name: 'Fotografía',
    kind: 'foto',
    description: 'Retrato, marca personal, producto y editorial.',
    packages: [
      {
        id: 'foto-esencial',
        name: 'Esencial',
        durationMin: 60,
        price: 18000,
        features: ['1 hora de sesión', '20 fotos editadas', '1 locación', 'Entrega en 5 días'],
      },
      {
        id: 'foto-editorial',
        name: 'Editorial',
        durationMin: 120,
        price: 32000,
        popular: true,
        features: ['2 horas de sesión', '50 fotos editadas', '2 cambios de look', 'Entrega en 5 días'],
      },
      {
        id: 'foto-produccion',
        name: 'Producción',
        durationMin: 240,
        price: 59000,
        features: ['4 horas de sesión', '120 fotos editadas', 'Dirección creativa', 'Entrega en 7 días'],
      },
    ],
  },
  {
    id: 'video',
    name: 'Video',
    kind: 'video',
    description: 'Reels, contenido de marca, eventos y clips.',
    packages: [
      {
        id: 'video-reel',
        name: 'Reel',
        durationMin: 60,
        price: 25000,
        features: ['1 hora de grabación', '1 reel vertical 60s', 'Música licenciada', 'Entrega en 5 días'],
      },
      {
        id: 'video-historia',
        name: 'Historia',
        durationMin: 180,
        price: 65000,
        popular: true,
        features: ['3 horas de grabación', 'Video 2–3 min', '3 reels verticales', 'Color grading'],
      },
      {
        id: 'video-produccion',
        name: 'Producción',
        durationMin: 360,
        price: 120000,
        features: ['6 horas de grabación', 'Video 4–6 min', '6 reels', 'Audio + drone'],
      },
    ],
  },
  {
    id: 'combo',
    name: 'Foto + Video',
    kind: 'foto-video',
    description: 'Cobertura completa en una sola sesión.',
    packages: [
      {
        id: 'combo-contenido',
        name: 'Contenido',
        durationMin: 180,
        price: 82000,
        popular: true,
        features: ['3 horas', '40 fotos editadas', '3 reels verticales', 'Entrega en 7 días'],
      },
      {
        id: 'combo-completo',
        name: 'Completo',
        durationMin: 360,
        price: 149000,
        features: ['6 horas', '100 fotos editadas', 'Video 3 min + 5 reels', 'Entrega en 10 días'],
      },
    ],
  },
]

export function findPackage(packageId: string) {
  for (const service of services) {
    const pkg = service.packages.find((p) => p.id === packageId)
    if (pkg) return { service, pkg }
  }
  return null
}

export function formatMoney(cents: number) {
  return new Intl.NumberFormat(studio.locale, {
    style: 'currency',
    currency: studio.currency.toUpperCase(),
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

export function depositFor(price: number) {
  return Math.round((price * studio.depositPercent) / 100)
}
