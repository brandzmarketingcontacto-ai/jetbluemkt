import type { PayMode } from './model'

/** Tipos de datos que devuelve la API PHP (mismo formato JSON). */

export type BookingStatus = 'pending' | 'confirmed' | 'paid' | 'completed' | 'cancelled'

export type Payment = {
  id: string
  amount: number
  date: string
  method: 'efectivo' | 'transferencia' | 'tarjeta' | 'en línea' | 'otro'
  note?: string
}

export type Expense = { id: string; concept: string; amount: number; date: string }

export type Booking = {
  id: string
  userId: string
  handle: string
  createdAt: string
  serviceId: string
  serviceName: string
  packageId: string
  packageName: string
  date: string
  time: string
  durationMin: number
  price: number
  currency: string
  payMode: PayMode
  amountDue: number
  amountPaid: number
  status: BookingStatus
  paymentRef?: string
  galleryId?: string | null
  payments?: Payment[]
  /** Solo en la vista pública de la reserva */
  balance?: number
  canPayOnline?: boolean
  manualPay?: boolean
  manualPayInfo?: import('@/views/ManualPay').ManualPayInfo | null
  expenses?: Expense[]
  /** Comisión del wedding planner (centavos) y su nombre */
  commission?: number
  planner?: string
  contract?: { token: string; body?: string; createdAt: string; signedAt?: string; signerName?: string; signature?: string | boolean }
  client: { name: string; email?: string; phone?: string; notes?: string }
}

export type FileItem = {
  id: string
  key: string
  thumbKey?: string | null
  largeKey?: string | null
  name: string
  type: 'image' | 'video' | 'other'
  mime: string
  size: number
  width?: number | null
  height?: number | null
  duration?: number | null
  uploadedAt: string
}

export type Gallery = {
  id: string
  userId: string
  slug: string
  short?: string
  title: string
  clientName: string
  clientEmail?: string | null
  message?: string
  bookingId?: string | null
  pinHash?: string
  published: boolean
  allowDownload: boolean
  coverId?: string | null
  createdAt: string
  updatedAt: string
  files: FileItem[]
  /** Galería bloqueada (marca de agua, sin descargas) mientras la reserva tenga saldo */
  lockUntilPaid?: boolean
  /** Fotos incluidas en el paquete y precio por foto extra (centavos) */
  includedPhotos?: number | null
  extraPrice?: number
  extrasPaid?: number
  /** Fotos marcadas como favoritas por el cliente */
  favorites?: string[]
  /** Se muestra como portafolio en la tarjeta digital */
  featured?: boolean
}

export type Charge = {
  id: string
  token: string
  concept: string
  amount: number
  currency: string
  allowPartial: boolean
  bookingId: string | null
  bookingLabel?: string
  followBalance?: boolean
  clientName: string
  clientPhone?: string
  clientEmail?: string
  dueDate: string | null
  status: 'open' | 'partial' | 'paid' | 'cancelled'
  paid: number
  remaining: number
  url: string
  viewedAt?: string
  paidAt?: string
  createdAt: string
  payments?: { id: string; amount: number; date: string; method: string; ref?: string }[]
}
