
import { Loader2, Lock } from 'lucide-react'
import { useState } from 'react'
import { hardNavigate } from '@/lib/nav'

export function DemoPayForm({
  bookingId,
  handle,
  email,
  kind = 'reserva',
  amount,
  next,
  extra = {},
}: {
  bookingId: string
  handle: string
  email: string
  kind?: string
  amount?: number
  next?: string
  extra?: Record<string, string>
}) {
  const [loading, setLoading] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    await fetch(`/api/bookings/${bookingId}/demo-pay`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind, amount, ...extra }),
    })
    hardNavigate(next || `/${handle}/confirmado?b=${bookingId}`)
  }

  return (
    <form onSubmit={submit} className="space-y-4 p-7">
      {email && (
        <div>
          <label className="label">Correo</label>
          <input className="input bg-mist" value={email} readOnly />
        </div>
      )}
      <div>
        <label className="label">Tarjeta</label>
        <input className="input font-mono" defaultValue="4242 4242 4242 4242" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <input className="input font-mono" defaultValue="12 / 30" aria-label="Vencimiento" />
        <input className="input font-mono" defaultValue="123" aria-label="CVC" />
      </div>
      <button className="btn-primary h-12 w-full" disabled={loading}>
        {loading ? <Loader2 className="size-4 animate-spin" /> : <Lock className="size-4" />} Pagar ahora
      </button>
      <p className="text-center text-xs text-muted">
        Modo demostración: no se realiza ningún cargo. Configura <code className="font-mono">STRIPE_SECRET_KEY</code> para cobrar de verdad.
      </p>
    </form>
  )
}
