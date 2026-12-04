
import { motion } from 'motion/react'
import { ArrowRight, Building2, Check, Loader2, User, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { type ProfileKind, slugifyHandle } from '@/lib/model'
import { hardNavigate } from '@/lib/nav'

export function SignupForm({ initialHandle }: { initialHandle: string }) {
  const [kind, setKind] = useState<ProfileKind>('personal')
  const [displayName, setDisplayName] = useState('')
  const [handle, setHandle] = useState(slugifyHandle(initialHandle))
  const [handleTouched, setHandleTouched] = useState(!!initialHandle)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [status, setStatus] = useState<'idle' | 'checking' | 'ok' | 'taken' | 'invalid'>('idle')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(() => {
    if (!handleTouched) setHandle(slugifyHandle(displayName))
  }, [displayName, handleTouched])

  useEffect(() => {
    clearTimeout(timer.current)
    if (!handle) return setStatus('idle')
    setStatus('checking')
    timer.current = setTimeout(async () => {
      const r = await fetch(`/api/handles?h=${encodeURIComponent(handle)}`).then((x) => x.json()).catch(() => null)
      setStatus(!r ? 'idle' : r.available ? 'ok' : r.reason === 'taken' ? 'taken' : 'invalid')
    }, 350)
  }, [handle])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    const res = await fetch('/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind, displayName, handle, email, password }),
    })
    const data = await res.json()
    if (res.ok) hardNavigate('/admin/perfil?nuevo=1')
    else {
      setError(data.error ?? 'No se pudo crear la cuenta')
      setLoading(false)
    }
  }

  const canSubmit = displayName.trim().length >= 2 && status === 'ok' && /\S+@\S+\.\S+/.test(email) && password.length >= 8

  return (
    <form onSubmit={submit} className="mt-8 space-y-5">
      <div className="grid grid-cols-2 gap-2 rounded-2xl bg-mist p-1">
        {(
          [
            ['personal', 'Personal', User],
            ['brand', 'Marca', Building2],
          ] as const
        ).map(([k, label, Icon]) => (
          <button
            key={k}
            type="button"
            onClick={() => setKind(k)}
            className={`relative flex h-11 items-center justify-center gap-2 rounded-xl text-sm font-medium transition-colors ${kind === k ? 'text-ink' : 'text-muted'}`}
          >
            {kind === k && <motion.span layoutId="kind" className="absolute inset-0 rounded-xl bg-paper shadow-sm" transition={{ type: 'spring', bounce: 0.15, duration: 0.45 }} />}
            <span className="relative flex items-center gap-2">
              <Icon className="size-4" /> {label}
            </span>
          </button>
        ))}
      </div>
      <div>
        <label className="label" htmlFor="dn">{kind === 'brand' ? 'Nombre de tu marca o estudio' : 'Tu nombre'}</label>
        <input
          id="dn"
          className="input"
          autoFocus
          placeholder={kind === 'brand' ? 'Estudio Lumen' : 'Ana Rodríguez'}
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
        />
      </div>
      <div>
        <label className="label" htmlFor="handle">Tu link</label>
        <div className="flex h-12 items-center rounded-2xl border border-line px-4 transition focus-within:border-ink focus-within:ring-4 focus-within:ring-ink/5">
          <span className="font-mono text-sm text-muted">focuss.online/</span>
          <input
            id="handle"
            className="min-w-0 flex-1 bg-transparent font-mono text-sm outline-none"
            placeholder="tu-nombre"
            value={handle}
            onChange={(e) => {
              setHandleTouched(true)
              setHandle(slugifyHandle(e.target.value))
            }}
          />
          <span className="ml-2 shrink-0">
            {status === 'checking' && <Loader2 className="size-4 animate-spin text-muted" />}
            {status === 'ok' && <Check className="size-4 text-ok" />}
            {(status === 'taken' || status === 'invalid') && <X className="size-4 text-bad" />}
          </span>
        </div>
        <p className={`mt-1.5 text-xs ${status === 'ok' ? 'text-ok' : status === 'taken' || status === 'invalid' ? 'text-bad' : 'text-muted'}`}>
          {status === 'ok' && '¡Disponible!'}
          {status === 'taken' && 'Ese link ya está en uso.'}
          {status === 'invalid' && 'Usa entre 3 y 30 letras, números o guiones.'}
          {(status === 'idle' || status === 'checking') && 'Podrás cambiarlo después.'}
        </p>
      </div>
      <div>
        <label className="label" htmlFor="email">Correo</label>
        <input id="email" type="email" className="input" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </div>
      <div>
        <label className="label" htmlFor="pw">Contraseña</label>
        <input
          id="pw"
          type="password"
          className="input"
          autoComplete="new-password"
          placeholder="Mínimo 8 caracteres"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </div>
      {error && <p className="text-sm text-bad">{error}</p>}
      <button className="btn-primary h-12 w-full" disabled={!canSubmit || loading}>
        {loading ? <Loader2 className="size-4 animate-spin" /> : <>Crear mi link <ArrowRight className="size-4" /></>}
      </button>
    </form>
  )
}
