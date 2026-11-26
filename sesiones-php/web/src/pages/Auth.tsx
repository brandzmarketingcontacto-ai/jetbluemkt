import Link from 'next/link'
import { useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { Logo } from '@/components/Logo'
import { useApi, useTitle } from '@/lib/api'
import { LoginForm } from '@/views/LoginForm'
import { SignupForm } from '@/views/SignupForm'

function useRedirectIfLogged() {
  const navigate = useNavigate()
  const { data } = useApi<{ user: unknown }>('/api/me')
  useEffect(() => {
    if (data?.user) navigate('/admin', { replace: true })
  }, [data, navigate])
}

export function Registro() {
  useTitle('Crear cuenta')
  useRedirectIfLogged()
  const [sp] = useSearchParams()
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="flex flex-col px-5 py-6 sm:px-10">
        <Logo />
        <div className="mx-auto my-auto w-full max-w-sm py-10">
          <h1 className="text-3xl font-semibold tracking-tight">Crea tu link</h1>
          <p className="mt-2 text-muted">Tu página de reservas y entregas, lista en minutos.</p>
          <SignupForm initialHandle={sp.get('h') ?? ''} />
          <p className="mt-6 text-center text-sm text-muted">
            ¿Ya tienes cuenta?{' '}
            <Link href="/entrar" className="font-medium text-ink underline-offset-2 hover:underline">Entrar</Link>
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

export function Entrar() {
  useTitle('Entrar')
  useRedirectIfLogged()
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
