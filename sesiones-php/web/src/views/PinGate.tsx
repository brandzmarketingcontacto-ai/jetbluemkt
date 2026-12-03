
import { motion } from 'motion/react'
import { ArrowRight, Loader2, Lock } from 'lucide-react'
import { useRef, useState } from 'react'
import { Logo } from '@/components/Logo'
import { hardReload } from '@/lib/nav'

export function PinGate({ slug, title, clientName }: { slug: string; title: string; clientName: string }) {
  const [pin, setPin] = useState('')
  const [error, setError] = useState(false)
  const [loading, setLoading] = useState(false)
  const ref = useRef<HTMLInputElement>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(false)
    const res = await fetch(`/api/g/${slug}/unlock`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin }),
    })
    if (res.ok) hardReload()
    else {
      setError(true)
      setPin('')
      setLoading(false)
      ref.current?.focus()
    }
  }

  return (
    <div className="grid min-h-dvh place-items-center bg-mist/60 p-5">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-sm text-center"
      >
        <div className="mb-10 flex justify-center"><Logo /></div>
        <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-ink text-paper"><Lock className="size-6" /></span>
        <h1 className="mt-6 text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-1 text-muted">Galería privada de {clientName}</p>
        <motion.form onSubmit={submit} animate={error ? { x: [0, -10, 10, -6, 6, 0] } : {}} transition={{ duration: 0.4 }} className="mt-8 flex gap-2">
          <input
            ref={ref}
            autoFocus
            inputMode="numeric"
            maxLength={8}
            className={`input h-14 text-center font-mono text-xl tracking-[0.5em] ${error ? 'border-bad' : ''}`}
            placeholder="••••"
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
          />
          <button className="btn-primary size-14 shrink-0 rounded-2xl p-0" disabled={pin.length < 4 || loading} aria-label="Entrar">
            {loading ? <Loader2 className="size-5 animate-spin" /> : <ArrowRight className="size-5" />}
          </button>
        </motion.form>
        {error && <p className="mt-3 text-sm text-bad">PIN incorrecto</p>}
      </motion.div>
    </div>
  )
}
