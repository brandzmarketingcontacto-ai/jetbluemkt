import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Logo } from '@/components/Logo'
import { sessionUserId } from '@/lib/auth'
import { SignupForm } from './SignupForm'

export const metadata: Metadata = { title: 'Crear cuenta' }

export default async function RegistroPage({ searchParams }: { searchParams: Promise<{ h?: string }> }) {
  if (await sessionUserId()) redirect('/admin')
  const { h } = await searchParams
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="flex flex-col px-5 py-6 sm:px-10">
        <Logo />
        <div className="mx-auto my-auto w-full max-w-sm py-10">
          <h1 className="text-3xl font-semibold tracking-tight">Crea tu link</h1>
          <p className="mt-2 text-muted">Tu página de reservas y entregas, lista en minutos.</p>
          <SignupForm initialHandle={h ?? ''} />
          <p className="mt-6 text-center text-sm text-muted">
            ¿Ya tienes cuenta?{' '}
            <Link href="/entrar" className="font-medium text-ink underline-offset-2 hover:underline">
              Entrar
            </Link>
          </p>
        </div>
      </div>
      <div className="relative hidden overflow-hidden bg-ink p-12 text-paper lg:flex lg:flex-col lg:justify-end">
        <div className="absolute inset-0 opacity-40" style={{ background: 'radial-gradient(60% 50% at 70% 30%, #3a3a3a, transparent), radial-gradient(40% 40% at 20% 80%, #2a2a2a, transparent)' }} />
        <div className="relative">
          <p className="font-mono text-sm text-paper/50">sesiones.site/</p>
          <p className="mt-2 text-6xl font-semibold tracking-[-0.04em]">tu-nombre</p>
          <p className="mt-6 max-w-sm text-paper/60">
            Comparte un solo link. Tus clientes eligen paquete, agendan, pagan si lo activas y luego reciben su galería.
          </p>
        </div>
      </div>
    </div>
  )
}
