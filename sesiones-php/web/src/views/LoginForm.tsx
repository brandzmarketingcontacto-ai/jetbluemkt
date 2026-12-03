
import { ArrowRight, Loader2 } from 'lucide-react'
import { useState } from 'react'
import { hardNavigate } from '@/lib/nav'

export function LoginForm() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    })
    if (res.ok) hardNavigate('/admin')
    else {
      setError((await res.json()).error ?? 'No se pudo entrar')
      setLoading(false)
    }
  }

  return (
    <form onSubmit={submit} className="mt-6 space-y-3">
      <input type="text" className="input" placeholder="Correo o usuario" autoFocus autoComplete="username" autoCapitalize="none" value={email} onChange={(e) => setEmail(e.target.value)} />
      <input type="password" className="input" placeholder="Contraseña" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      {error && <p className="text-sm text-bad">{error}</p>}
      <p className="text-right">
        <a href="/olvide" className="text-xs text-muted underline-offset-2 hover:text-ink hover:underline">¿Olvidaste tu contraseña?</a>
      </p>
      <button className="btn-primary h-12 w-full" disabled={!email || !password || loading}>
        {loading ? <Loader2 className="size-4 animate-spin" /> : <>Entrar <ArrowRight className="size-4" /></>}
      </button>
    </form>
  )
}
