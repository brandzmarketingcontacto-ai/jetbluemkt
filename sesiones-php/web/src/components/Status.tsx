import Link from 'next/link'
import { Loader2 } from 'lucide-react'
import { Logo } from './Logo'

export function Loading() {
  return (
    <div className="grid min-h-[60dvh] place-items-center">
      <Loader2 className="size-6 animate-spin text-subtle" />
    </div>
  )
}

export function NotFound({ title = 'Este link no está disponible', text = 'Puede que se haya desactivado o que el enlace sea incorrecto.' }: { title?: string; text?: string }) {
  return (
    <div className="grid min-h-dvh place-items-center p-5 text-center">
      <div>
        <div className="mb-10 flex justify-center"><Logo /></div>
        <p className="font-mono text-sm text-muted">404</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight">{title}</h1>
        <p className="mx-auto mt-3 max-w-sm text-muted">{text}</p>
        <Link href="/" className="btn-primary mt-8">Ir al inicio</Link>
      </div>
    </div>
  )
}

export function ErrorBox({ message }: { message: string }) {
  return <p className="rounded-2xl border border-bad/20 bg-bad/5 px-4 py-3 text-sm text-bad">{message}</p>
}
