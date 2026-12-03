import { AnimatePresence, motion } from 'motion/react'
import { Ban, Check, Copy, Link2, Loader2, Plus, Trash2, Wallet, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { WhatsAppIcon } from '@/components/Icons'
import { ErrorBox, Loading } from '@/components/Status'
import { api, useApi, useTitle } from '@/lib/api'
import { formatDateShort } from '@/lib/dates'
import { formatMoney, whatsappUrl } from '@/lib/model'
import type { Booking, Charge } from '@/lib/types'

type Data = { charges: Charge[]; canPayOnline: boolean; hasBank: boolean }

const STATUS: Record<Charge['status'], { label: string; cls: string }> = {
  open: { label: 'Pendiente', cls: 'bg-warn/10 text-warn' },
  partial: { label: 'Abonado', cls: 'border border-ink text-ink' },
  paid: { label: 'Pagado', cls: 'bg-ink text-paper' },
  cancelled: { label: 'Cancelado', cls: 'bg-fog text-muted line-through' },
}

export function shareText(c: Charge, money: (n: number) => string) {
  return `Hola ${c.clientName.split(' ')[0]}, te comparto el link para pagar ${c.concept}: ${money(c.remaining)}.\n${c.url}\n¡Gracias!`
}

/** Links de cobro: crear, compartir, registrar pagos por fuera y ver lo pendiente. */
export function Cobros() {
  useTitle('Cobros')
  const [sp, setSp] = useSearchParams()
  const { data, error, reload } = useApi<Data>('/api/admin/charges')
  const bookings = useApi<{ bookings: Booking[]; currency: string }>('/api/admin/bookings')
  const [creating, setCreating] = useState<string | null>(null)
  const [shared, setShared] = useState<Charge | null>(null)
  const [paying, setPaying] = useState<Charge | null>(null)
  const [filter, setFilter] = useState<'pending' | 'paid' | 'all'>('pending')

  useEffect(() => {
    const b = sp.get('b')
    if (b !== null) {
      setCreating(b)
      sp.delete('b')
      setSp(sp, { replace: true })
    }
  }, [sp, setSp])

  const currency = bookings.data?.currency ?? 'mxn'
  const money = (c: number) => formatMoney(c, currency)
  const list = data?.charges ?? []
  const stats = useMemo(() => {
    const month = new Date().toISOString().slice(0, 7)
    const live = list.filter((c) => c.status !== 'cancelled')
    return {
      pending: live.filter((c) => c.status !== 'paid').reduce((s, c) => s + c.remaining, 0),
      pendingCount: live.filter((c) => c.status !== 'paid').length,
      month: list.reduce((s, c) => s + (c.payments ?? []).filter((p) => p.date.startsWith(month)).reduce((t, p) => t + p.amount, 0), 0),
    }
  }, [list])

  if (error) return <ErrorBox message={error.message} />
  if (!data) return <Loading />

  const shown = list.filter((c) => (filter === 'all' ? true : filter === 'paid' ? c.status === 'paid' : c.status === 'open' || c.status === 'partial'))

  return (
    <div>
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="eyebrow">Cobros</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">Links de cobro</h1>
          <p className="mt-1 max-w-lg text-sm text-muted">Manda un link por WhatsApp y tu cliente paga con tarjeta, OXXO o transferencia. Cada pago se suma solo a la reserva y a tus finanzas.</p>
        </div>
        <button onClick={() => setCreating('')} className="btn-primary self-start">
          <Plus className="size-4" /> Nuevo cobro
        </button>
      </div>

      {!data.canPayOnline && !data.hasBank && (
        <p className="mt-5 rounded-3xl border border-warn/30 bg-warn/5 p-4 text-sm">
          Para que tus clientes puedan pagar desde el link, conecta Stripe o agrega tus datos de transferencia en{' '}
          <a href="/admin/perfil" className="font-medium underline underline-offset-2">Perfil → Pagos</a>.
        </p>
      )}

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <div className="rounded-3xl bg-ink p-5 text-paper">
          <p className="text-xs text-paper/60">Por cobrar · {stats.pendingCount} {stats.pendingCount === 1 ? 'link' : 'links'}</p>
          <p className="mt-6 text-2xl font-semibold tracking-tight sm:text-3xl">{money(stats.pending)}</p>
        </div>
        <div className="rounded-3xl border border-line bg-paper p-5">
          <p className="text-xs text-muted">Cobrado con links este mes</p>
          <p className="mt-6 text-2xl font-semibold tracking-tight sm:text-3xl">{money(stats.month)}</p>
        </div>
        <div className="col-span-2 rounded-3xl border border-line bg-paper p-5 lg:col-span-1">
          <p className="text-xs text-muted">Cómo pagan tus clientes</p>
          <p className="mt-3 text-sm">
            {data.canPayOnline ? 'Tarjeta / OXXO con Stripe' : 'Sin pago con tarjeta'}
            <br />
            {data.hasBank ? 'Transferencia con tu CLABE' : 'Sin datos de transferencia'}
          </p>
        </div>
      </div>

      <div className="mt-8 flex gap-1">
        {(
          [
            ['pending', 'Pendientes'],
            ['paid', 'Pagados'],
            ['all', 'Todos'],
          ] as const
        ).map(([id, label]) => (
          <button key={id} onClick={() => setFilter(id)} className={`h-9 rounded-full px-4 text-sm font-medium transition ${filter === id ? 'bg-ink text-paper' : 'text-muted hover:bg-paper hover:text-ink'}`}>
            {label}
          </button>
        ))}
      </div>

      <div className="mt-4 space-y-2">
        {shown.length === 0 && (
          <div className="card grid place-items-center gap-3 px-6 py-14 text-center">
            <Link2 className="size-6 text-subtle" />
            <p className="text-sm text-muted">{filter === 'pending' ? 'No tienes cobros pendientes.' : 'Aún no hay cobros aquí.'}</p>
          </div>
        )}
        {shown.map((c) => {
          const wa = whatsappUrl(c.clientPhone ?? '', shareText(c, money)) ?? `https://wa.me/?text=${encodeURIComponent(shareText(c, money))}`
          return (
            <div key={c.id} className="card flex flex-col gap-4 p-5 md:flex-row md:items-center">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold">{c.clientName}</p>
                  <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${STATUS[c.status].cls}`}>{STATUS[c.status].label}</span>
                  {c.viewedAt && c.status !== 'paid' && <span className="text-[11px] text-muted">· lo abrió</span>}
                </div>
                <p className="mt-0.5 truncate text-sm text-muted">
                  {c.concept}
                  {c.bookingLabel ? ` · ${c.bookingLabel}` : ''}
                </p>
                <p className="mt-1 text-xs text-subtle">
                  Creado {formatDateShort(c.createdAt.slice(0, 10))}
                  {c.dueDate ? ` · vence ${formatDateShort(c.dueDate)}` : ''}
                  {c.allowPartial ? ' · acepta abonos' : ''}
                </p>
              </div>
              <div className="text-left md:text-right">
                <p className="text-xl font-semibold tracking-tight tabular-nums">{money(c.status === 'paid' ? c.paid : c.remaining)}</p>
                <p className="text-xs text-muted">{c.status === 'paid' ? 'cobrado' : c.paid ? `pendiente · ya pagó ${money(c.paid)}` : 'pendiente'}</p>
              </div>
              <div className="flex flex-wrap gap-2 md:justify-end">
                {(c.status === 'open' || c.status === 'partial') && (
                  <>
                    <a href={wa} target="_blank" rel="noreferrer" className="btn-primary btn-sm">
                      <WhatsAppIcon className="size-4" /> Enviar
                    </a>
                    <CopyBtn text={c.url} />
                    <button onClick={() => setPaying(c)} className="btn-ghost btn-sm">
                      <Wallet className="size-4" /> Registrar pago
                    </button>
                    <button
                      onClick={async () => {
                        if (!confirm('¿Cancelar este cobro? El link dejará de aceptar pagos.')) return
                        await api(`/api/admin/charges/${c.id}`, { method: 'PATCH', body: JSON.stringify({ cancelled: true }) })
                        reload()
                      }}
                      className="grid size-8 place-items-center rounded-full text-muted hover:bg-mist hover:text-bad"
                      title="Cancelar cobro"
                    >
                      <Ban className="size-4" />
                    </button>
                  </>
                )}
                {c.status === 'cancelled' && !c.paid && (
                  <button
                    onClick={async () => {
                      await api(`/api/admin/charges/${c.id}`, { method: 'DELETE' })
                      reload()
                    }}
                    className="btn-ghost btn-sm text-muted"
                  >
                    <Trash2 className="size-4" /> Borrar
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>

      <AnimatePresence>
        {creating !== null && (
          <NewChargeModal
            bookings={(bookings.data?.bookings ?? []).filter((b) => b.status !== 'cancelled' && b.price - (b.payments ?? []).reduce((s, p) => s + p.amount, 0) > 0)}
            initialBooking={creating}
            money={money}
            onClose={() => setCreating(null)}
            onCreated={(c) => {
              setCreating(null)
              setShared(c)
              reload()
            }}
          />
        )}
        {shared && <ShareModal charge={shared} money={money} onClose={() => setShared(null)} />}
        {paying && (
          <ManualPayModal
            charge={paying}
            money={money}
            onClose={() => setPaying(null)}
            onSaved={() => {
              setPaying(null)
              reload()
            }}
          />
        )}
      </AnimatePresence>
    </div>
  )
}

function Modal({ title, sub, onClose, children }: { title: string; sub?: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <motion.div className="fixed inset-0 z-50 grid place-items-end bg-black/50 p-3 backdrop-blur-sm sm:place-items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div
        onClick={(e) => e.stopPropagation()}
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 20, opacity: 0 }}
        transition={{ type: 'spring', bounce: 0.15, duration: 0.5 }}
        className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-[28px] bg-paper p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
            {sub && <p className="text-sm text-muted">{sub}</p>}
          </div>
          <button type="button" onClick={onClose} className="grid size-9 shrink-0 place-items-center rounded-full hover:bg-mist" aria-label="Cerrar">
            <X className="size-4" />
          </button>
        </div>
        {children}
      </motion.div>
    </motion.div>
  )
}

function NewChargeModal({
  bookings,
  initialBooking,
  money,
  onClose,
  onCreated,
}: {
  bookings: Booking[]
  initialBooking: string
  money: (c: number) => string
  onClose: () => void
  onCreated: (c: Charge) => void
}) {
  const [bookingId, setBookingId] = useState(initialBooking)
  const [form, setForm] = useState({ concept: '', amount: '', clientName: '', clientPhone: '', dueDate: '', allowPartial: true, followBalance: true })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const b = bookings.find((x) => x.id === bookingId)
  const balance = b ? b.price - (b.payments ?? []).reduce((s, p) => s + p.amount, 0) : 0
  const set = (k: keyof typeof form, v: string | boolean) => setForm((f) => ({ ...f, [k]: v }))

  return (
    <Modal title="Nuevo link de cobro" sub="Tu cliente lo abre y paga desde su celular." onClose={onClose}>
      <form
        className="mt-5 space-y-3"
        onSubmit={async (e) => {
          e.preventDefault()
          setSaving(true)
          setError(null)
          try {
            const { charge } = await api<{ charge: Charge }>('/api/admin/charges', {
              method: 'POST',
              body: JSON.stringify({ ...form, bookingId: bookingId || null, followBalance: !!b && form.followBalance }),
            })
            onCreated(charge)
          } catch (err) {
            setError((err as Error).message)
            setSaving(false)
          }
        }}
      >
        <div>
          <label className="label" htmlFor="ch-booking">Reserva</label>
          <select id="ch-booking" className="input" value={bookingId} onChange={(e) => setBookingId(e.target.value)}>
            <option value="">Cobro suelto (sin reserva)</option>
            {bookings.map((x) => (
              <option key={x.id} value={x.id}>
                {x.client.name} · {x.packageName} · {formatDateShort(x.date)}
              </option>
            ))}
          </select>
        </div>
        {b ? (
          <label className="flex items-start gap-3 rounded-2xl bg-mist p-4 text-sm">
            <input type="checkbox" className="mt-0.5 size-4 accent-current" checked={form.followBalance} onChange={(e) => set('followBalance', e.target.checked)} />
            <span>
              <b>Cobrar el saldo: {money(balance)}</b>
              <span className="block text-muted">Si registras otro abono, el link se ajusta solo.</span>
            </span>
          </label>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <label className="label" htmlFor="ch-name">Cliente</label>
              <input id="ch-name" className="input" value={form.clientName} onChange={(e) => set('clientName', e.target.value)} placeholder="Nombre" />
            </div>
            <div className="col-span-2">
              <label className="label" htmlFor="ch-phone">WhatsApp <span className="text-subtle">(opcional)</span></label>
              <input id="ch-phone" className="input" inputMode="tel" value={form.clientPhone} onChange={(e) => set('clientPhone', e.target.value)} placeholder="+52 81 1234 5678" />
            </div>
          </div>
        )}
        {(!b || !form.followBalance) && (
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <label className="label" htmlFor="ch-concept">Concepto</label>
              <input id="ch-concept" className="input" value={form.concept} onChange={(e) => set('concept', e.target.value)} placeholder="Álbum impreso, segundo abono…" />
            </div>
            <div>
              <label className="label" htmlFor="ch-amount">Monto</label>
              <input id="ch-amount" className="input font-semibold tabular-nums" inputMode="decimal" value={form.amount} onChange={(e) => set('amount', e.target.value.replace(/[^\d.]/g, ''))} placeholder="$0" />
            </div>
            <div>
              <label className="label" htmlFor="ch-due">Vence <span className="text-subtle">(opcional)</span></label>
              <input id="ch-due" type="date" className="input" value={form.dueDate} onChange={(e) => set('dueDate', e.target.value)} />
            </div>
          </div>
        )}
        <label className="flex items-center justify-between gap-3 py-1 text-sm">
          <span>
            Permitir abonos
            <span className="block text-xs text-muted">Tu cliente puede pagar una parte ahora y el resto después.</span>
          </span>
          <input type="checkbox" className="size-4 accent-current" checked={form.allowPartial} onChange={(e) => set('allowPartial', e.target.checked)} />
        </label>
        {error && <p className="text-sm text-bad">{error}</p>}
        <button className="btn-primary h-12 w-full" disabled={saving}>
          {saving ? <Loader2 className="size-4 animate-spin" /> : 'Crear link'}
        </button>
      </form>
    </Modal>
  )
}

function ShareModal({ charge, money, onClose }: { charge: Charge; money: (c: number) => string; onClose: () => void }) {
  const wa = whatsappUrl(charge.clientPhone ?? '', shareText(charge, money)) ?? `https://wa.me/?text=${encodeURIComponent(shareText(charge, money))}`
  return (
    <Modal title="Link listo" sub={`${charge.clientName} · ${money(charge.remaining)}`} onClose={onClose}>
      <div className="mt-5 flex items-center gap-2 rounded-2xl bg-mist p-1.5 pl-4">
        <code className="min-w-0 flex-1 truncate font-mono text-xs text-muted">{charge.url}</code>
        <CopyBtn text={charge.url} />
      </div>
      <a href={wa} target="_blank" rel="noreferrer" className="btn-primary mt-3 h-12 w-full">
        <WhatsAppIcon className="size-5" /> Enviar por WhatsApp
      </a>
      <a href={charge.url} target="_blank" rel="noreferrer" className="btn-ghost mt-2 h-11 w-full">
        Ver como cliente
      </a>
    </Modal>
  )
}

function ManualPayModal({ charge, money, onClose, onSaved }: { charge: Charge; money: (c: number) => string; onClose: () => void; onSaved: () => void }) {
  const [amount, setAmount] = useState(String(charge.remaining / 100))
  const [method, setMethod] = useState('transferencia')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  return (
    <Modal title="Registrar pago" sub={`Pendiente ${money(charge.remaining)} · ${charge.concept}`} onClose={onClose}>
      <form
        className="mt-5 space-y-3"
        onSubmit={async (e) => {
          e.preventDefault()
          setSaving(true)
          try {
            await api(`/api/admin/charges/${charge.id}/payments`, { method: 'POST', body: JSON.stringify({ amount, method }) })
            onSaved()
          } catch (err) {
            setError((err as Error).message)
            setSaving(false)
          }
        }}
      >
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="mp-amount">Monto</label>
            <input id="mp-amount" className="input font-semibold tabular-nums" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} autoFocus />
          </div>
          <div>
            <label className="label" htmlFor="mp-method">Método</label>
            <select id="mp-method" className="input" value={method} onChange={(e) => setMethod(e.target.value)}>
              <option value="transferencia">Transferencia</option>
              <option value="efectivo">Efectivo</option>
              <option value="tarjeta">Tarjeta</option>
              <option value="otro">Otro</option>
            </select>
          </div>
        </div>
        <p className="text-xs text-muted">{charge.bookingId ? 'También se suma como abono a la reserva.' : 'Se suma a tus ingresos en Finanzas.'}</p>
        {error && <p className="text-sm text-bad">{error}</p>}
        <button className="btn-primary h-12 w-full" disabled={saving || !Number(amount)}>
          {saving ? <Loader2 className="size-4 animate-spin" /> : 'Guardar pago'}
        </button>
      </form>
    </Modal>
  )
}

function CopyBtn({ text }: { text: string }) {
  const [done, setDone] = useState(false)
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(text).catch(() => null)
        setDone(true)
        setTimeout(() => setDone(false), 1400)
      }}
      className="btn-ghost btn-sm"
    >
      {done ? <Check className="size-4" /> : <Copy className="size-4" />} {done ? 'Copiado' : 'Copiar'}
    </button>
  )
}
