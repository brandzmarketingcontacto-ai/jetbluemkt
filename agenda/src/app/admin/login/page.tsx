import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { Logo } from '@/components/Logo'
import { isAdmin } from '@/lib/auth'
import { LoginForm } from './LoginForm'

export const metadata: Metadata = { title: 'Acceso estudio', robots: { index: false } }

export default async function LoginPage() {
  if (await isAdmin()) redirect('/admin')
  return (
    <div className="grid min-h-dvh place-items-center bg-mist/60 p-5">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center">
          <Logo />
        </div>
        <div className="card p-7">
          <h1 className="text-2xl font-semibold tracking-tight">Panel del estudio</h1>
          <p className="mt-1 text-sm text-muted">Agenda, pagos y entregas de clientes.</p>
          <LoginForm />
        </div>
      </div>
    </div>
  )
}
