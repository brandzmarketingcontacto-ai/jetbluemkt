import Link from 'next/link'
import { ArrowRight, Check, Loader2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { Logo } from '@/components/Logo'
import { api, useApi, useTitle } from '@/lib/api'
import { hardNavigate } from '@/lib/nav'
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

function AuthCard({ title, text, children }: { title: string; text: string; children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh place-items-center bg-mist/60 p-5">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center"><Logo /></div>
        <div className="card p-7">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="mt-1 text-sm text-muted">{text}</p>
          {children}
        </div>
        <p className="mt-6 text-center text-sm text-muted">
          <Link href="/entrar" className="font-medium text-ink underline-offset-2 hover:underline">Volver a entrar</Link>
        </p>
      </div>
    </div>
  )
}

export function Olvide() {
  useTitle('Recuperar contraseña')
  const [email, setEmail] = useState('')
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'nomail'>('idle')
  return (
    <AuthCard title="Recupera tu contraseña" text="Te mandamos un link para crear una nueva.">
      {state === 'sent' ? (
        <p className="mt-6 flex items-start gap-2 rounded-2xl bg-mist p-4 text-sm">
          <Check className="mt-0.5 size-4 shrink-0" /> Si hay una cuenta con ese correo, te llegará un link en unos minutos. Revisa también spam.
        </p>
      ) : state === 'nomail' ? (
        <p className="mt-6 rounded-2xl bg-mist p-4 text-sm">Por ahora la recuperación es con el administrador. Escríbenos y te generamos una contraseña nueva.</p>
      ) : (
        <form
          className="mt-6 space-y-3"
          onSubmit={async (e) => {
            e.preventDefault()
            setState('sending')
            const r = await api<{ mail: boolean }>('/api/auth/forgot', { method: 'POST', body: JSON.stringify({ email }) }).catch(() => ({ mail: true }))
            setState(r.mail ? 'sent' : 'nomail')
          }}
        >
          <input type="email" className="input" placeholder="Tu correo" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
          <button className="btn-primary h-12 w-full" disabled={!email || state === 'sending'}>
            {state === 'sending' ? <Loader2 className="size-4 animate-spin" /> : <>Enviar link <ArrowRight className="size-4" /></>}
          </button>
        </form>
      )}
    </AuthCard>
  )
}

export function Restablecer() {
  useTitle('Nueva contraseña')
  const [sp] = useSearchParams()
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  return (
    <AuthCard title="Crea tu contraseña nueva" text="Mínimo 8 caracteres.">
      <form
        className="mt-6 space-y-3"
        onSubmit={async (e) => {
          e.preventDefault()
          setSaving(true)
          setError(null)
          try {
            await api('/api/auth/reset', { method: 'POST', body: JSON.stringify({ u: sp.get('u'), t: sp.get('t'), password }) })
            hardNavigate('/admin')
          } catch (err) {
            setError((err as Error).message)
            setSaving(false)
          }
        }}
      >
        <input type="password" className="input" placeholder="Contraseña nueva" autoComplete="new-password" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} />
        {error && <p className="text-sm text-bad">{error}</p>}
        <button className="btn-primary h-12 w-full" disabled={password.length < 8 || saving}>
          {saving ? <Loader2 className="size-4 animate-spin" /> : 'Guardar y entrar'}
        </button>
      </form>
    </AuthCard>
  )
}
