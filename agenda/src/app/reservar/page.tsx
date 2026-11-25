import type { Metadata } from 'next'
import Link from 'next/link'
import { X } from 'lucide-react'
import { Logo } from '@/components/Logo'
import { BookingFlow } from './BookingFlow'

export const metadata: Metadata = { title: 'Reservar sesión' }

export default async function ReservarPage({
  searchParams,
}: {
  searchParams: Promise<{ paquete?: string; cancelado?: string }>
}) {
  const sp = await searchParams
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 border-b border-line bg-paper/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          <Logo />
          <Link href="/" className="grid size-10 place-items-center rounded-full transition hover:bg-mist" aria-label="Salir">
            <X className="size-5" />
          </Link>
        </div>
      </header>
      <BookingFlow initialPackage={sp.paquete} cancelled={sp.cancelado === '1'} />
    </div>
  )
}
