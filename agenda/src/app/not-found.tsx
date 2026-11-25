import Link from 'next/link'
import { Logo } from '@/components/Logo'

export default function NotFound() {
  return (
    <div className="grid min-h-dvh place-items-center p-5 text-center">
      <div>
        <div className="mb-10 flex justify-center"><Logo /></div>
        <p className="font-mono text-sm text-muted">404</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight">Este link no está disponible</h1>
        <p className="mx-auto mt-3 max-w-sm text-muted">Puede que la galería se haya despublicado o que el enlace sea incorrecto.</p>
        <Link href="/" className="btn-primary mt-8">Ir al inicio</Link>
      </div>
    </div>
  )
}
