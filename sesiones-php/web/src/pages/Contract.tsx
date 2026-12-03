import { motion } from 'motion/react'
import { Check, Eraser, FileSignature, Loader2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router'
import { Loading, NotFound } from '@/components/Status'
import { useApi, useTitle } from '@/lib/api'
import { formatDateLong, formatTime } from '@/lib/dates'
import { initials, platform } from '@/lib/model'

type Data = {
  contract: { body: string; createdAt: string; signedAt: string | null; signerName: string | null; signature: string | null }
  booking: { clientName: string; serviceName: string; packageName: string; date: string; time: string }
  studio: { displayName: string; handle: string; avatarUrl: string | null }
}

export function ContractPage() {
  const { token = '' } = useParams()
  const { data, error, loading, reload } = useApi<Data>(`/api/contracts/${encodeURIComponent(token)}`)
  useTitle(data ? `Contrato · ${data.studio.displayName}` : undefined)
  const [name, setName] = useState('')
  const [accepted, setAccepted] = useState(false)
  const [hasInk, setHasInk] = useState(false)
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    if (data?.booking.clientName) setName((n) => n || data.booking.clientName)
  }, [data])

  if (loading && !data) return <Loading />
  if (error || !data) return <NotFound title="Contrato no encontrado" />
  const { contract, booking, studio } = data

  async function sign(e: React.FormEvent) {
    e.preventDefault()
    if (!canvasRef.current) return
    setSaving(true)
    setErr(null)
    const res = await fetch(`/api/contracts/${token}/sign`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, signature: canvasRef.current.toDataURL('image/png') }),
    })
    const out = await res.json()
    setSaving(false)
    if (!res.ok) return setErr(out.error ?? 'No se pudo firmar')
    reload()
  }

  return (
    <div className="min-h-dvh bg-mist/60 pb-16">
      <header className="mx-auto flex h-20 max-w-2xl items-center gap-3 px-5">
        <span className="grid size-10 place-items-center overflow-hidden rounded-xl bg-ink text-xs font-semibold text-paper">
          {studio.avatarUrl ? <img src={studio.avatarUrl} alt="" className="size-full object-cover" /> : initials(studio.displayName)}
        </span>
        <div className="leading-tight">
          <p className="font-semibold">{studio.displayName}</p>
          <p className="text-xs text-muted">Contrato de servicio</p>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-5">
        <div className="card overflow-hidden">
          <div className="border-b border-line bg-paper px-6 py-5 sm:px-8">
            <p className="eyebrow">Para {booking.clientName}</p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight">
              {booking.serviceName} · {booking.packageName}
            </h1>
            <p className="mt-1 text-sm text-muted">
              {formatDateLong(booking.date)} · {formatTime(booking.time)}
            </p>
          </div>
          <article className="px-6 py-6 text-[15px] leading-relaxed whitespace-pre-line text-ink-soft sm:px-8">{contract.body}</article>

          {contract.signedAt ? (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="border-t border-line bg-mist/50 px-6 py-6 sm:px-8">
              <div className="flex items-center gap-2 text-sm font-medium text-ok">
                <Check className="size-4" /> Contrato firmado
              </div>
              {contract.signature && <img src={contract.signature} alt="Firma" className="mt-4 h-28 w-auto max-w-full rounded-xl border border-line bg-white p-2" />}
              <p className="mt-3 text-sm">
                <span className="font-medium">{contract.signerName}</span>
                <span className="text-muted"> · {new Date(contract.signedAt).toLocaleString('es-MX', { dateStyle: 'long', timeStyle: 'short' })}</span>
              </p>
            </motion.div>
          ) : (
            <form onSubmit={sign} className="space-y-4 border-t border-line bg-mist/40 px-6 py-6 sm:px-8">
              <div>
                <label className="label" htmlFor="signer">Tu nombre completo</label>
                <input id="signer" className="input bg-paper" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
              </div>
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="label mb-0">Tu firma</span>
                  <button
                    type="button"
                    onClick={() => {
                      const c = canvasRef.current
                      c?.getContext('2d')?.clearRect(0, 0, c.width, c.height)
                      setHasInk(false)
                    }}
                    className="flex items-center gap-1 text-xs text-muted hover:text-ink"
                  >
                    <Eraser className="size-3.5" /> Borrar
                  </button>
                </div>
                <SignaturePad canvasRef={canvasRef} onInk={() => setHasInk(true)} />
                <p className="mt-1.5 text-xs text-muted">Firma con el dedo o el mouse dentro del recuadro.</p>
              </div>
              <label className="flex items-start gap-3 text-sm">
                <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} className="mt-0.5 size-4 accent-ink" />
                <span>Leí el contrato y acepto sus términos.</span>
              </label>
              {err && <p className="text-sm text-bad">{err}</p>}
              <button className="btn-primary h-12 w-full" disabled={!accepted || !hasInk || name.trim().length < 3 || saving}>
                {saving ? <Loader2 className="size-4 animate-spin" /> : <FileSignature className="size-4" />} Firmar contrato
              </button>
            </form>
          )}
        </div>
        <p className="mt-6 text-center text-xs text-subtle">Firma electrónica con {platform.domain} · se registran fecha y hora de la firma.</p>
      </main>
    </div>
  )
}

function SignaturePad({ canvasRef, onInk }: { canvasRef: React.RefObject<HTMLCanvasElement | null>; onInk: () => void }) {
  const drawing = useRef(false)
  const last = useRef<{ x: number; y: number } | null>(null)

  useEffect(() => {
    const c = canvasRef.current
    if (!c) return
    const ratio = window.devicePixelRatio || 1
    const rect = c.getBoundingClientRect()
    c.width = rect.width * ratio
    c.height = rect.height * ratio
    const ctx = c.getContext('2d')!
    ctx.scale(ratio, ratio)
    ctx.lineWidth = 2.4
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = '#0a0a0a'
  }, [canvasRef])

  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }

  return (
    <canvas
      ref={canvasRef}
      className="on-photo h-40 w-full touch-none rounded-2xl border border-line bg-white"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        drawing.current = true
        last.current = pos(e)
      }}
      onPointerMove={(e) => {
        if (!drawing.current || !last.current) return
        const ctx = e.currentTarget.getContext('2d')!
        const p = pos(e)
        ctx.beginPath()
        ctx.moveTo(last.current.x, last.current.y)
        ctx.lineTo(p.x, p.y)
        ctx.stroke()
        last.current = p
        onInk()
      }}
      onPointerUp={() => {
        drawing.current = false
        last.current = null
      }}
      onPointerLeave={() => {
        drawing.current = false
        last.current = null
      }}
    />
  )
}
