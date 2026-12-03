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
  contract?: { token: string; body?: string; createdAt: string; signedAt?: string; signerName?: string; signature?: string | boolean }
  client: { name: string; email?: string; phone?: string; notes?: string }
}

export type FileItem = {
  id: string
  key: string
  thumbKey?: string | null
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
  /** Fotos marcadas como favoritas por el cliente */
  favorites?: string[]
}
