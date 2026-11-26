import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Logo } from '@/components/Logo'
import { sessionUserId } from '@/lib/auth'
import { LoginForm } from './LoginForm'

export const metadata: Metadata = { title: 'Entrar' }

export default async function EntrarPage() {
  if (await sessionUserId()) redirect('/admin')
  return (
    <div className="grid min-h-dvh place-items-center bg-mist/60 p-5">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center"><Logo /></div>
        <div className="card p-7">
          <h1 className="text-2xl font-semibold tracking-tight">Bienvenido de vuelta</h1>
          <p className="mt-1 text-sm text-muted">Tu agenda, pagos y entregas.</p>
          <LoginForm />
        </div>
        <p className="mt-6 text-center text-sm text-muted">
          ¿No tienes cuenta?{' '}
          <Link href="/registro" className="font-medium text-ink underline-offset-2 hover:underline">Crear mi link</Link>
        </p>
      </div>
    </div>
  )
}
