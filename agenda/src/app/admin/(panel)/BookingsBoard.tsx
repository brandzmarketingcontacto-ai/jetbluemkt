'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowUpRight, ChevronDown, FolderPlus, Loader2, Mail, Phone, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { Booking, BookingStatus } from '@/lib/db'
import { formatDateLong, formatTime, nowIn } from '@/lib/dates'
import { formatDuration, formatMoney } from '@/lib/model'

const STATUS: Record<BookingStatus, { label: string; cls: string }> = {
  pending: { label: 'Pago pendiente', cls: 'bg-warn/10 text-warn' },
  confirmed: { label: 'Agendada · sin pago', cls: 'border border-ink text-ink' },
  paid: { label: 'Pagada', cls: 'bg-ink text-paper' },
  completed: { label: 'Completada', cls: 'bg-ok/10 text-ok' },
  cancelled: { label: 'Cancelada', cls: 'bg-fog text-muted line-through' },
}

type Filter = 'upcoming' | 'pending' | 'past' | 'cancelled'

const isActive = (b: Booking) => b.status === 'paid' || b.status === 'confirmed'

export function BookingsBoard({
  initial,
  galleryCount,
  handle,
  currency,
  timeZone,
  depositPercent,
}: {
  initial: Booking[]
  galleryCount: number
  handle: string
  currency: string
  timeZone: string
  depositPercent: number
}) {
  const formatMoneyC = (c: number) => formatMoney(c, currency)
  const router = useRouter()
  const [bookings, setBookings] = useState(initial)
  const [filter, setFilter] = useState<Filter>('upcoming')
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const today = useMemo(() => nowIn(timeZone).date, [timeZone])

  const stats = useMemo(() => {
    const month = today.slice(0, 7)
    const active = bookings.filter((b) => isActive(b) || b.status === 'completed')
    return {
      upcoming: active.filter((b) => b.date >= today && isActive(b)).length,
      collected: active.filter((b) => b.createdAt.slice(0, 7) === month).reduce((s, b) => s + b.amountPaid, 0),
      outstanding: active.filter((b) => b.date >= today).reduce((s, b) => s + (b.price - b.amountPaid), 0),
    }
  }, [bookings, today])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return bookings
      .filter((b) => {
        if (filter === 'upcoming') return b.date >= today && isActive(b)
        if (filter === 'pending') return b.status === 'pending'
        if (filter === 'past') return (b.date < today && b.status !== 'cancelled' && b.status !== 'pending') || b.status === 'completed'
        return b.status === 'cancelled'
      })
      .filter((b) => !q || `${b.client.name} ${b.client.email} ${b.packageName} ${b.serviceName}`.toLowerCase().includes(q))
      .sort((a, b) => (filter === 'upcoming' ? 1 : -1) * `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`))
  }, [bookings, filter, query, today])

  const groups = useMemo(() => {
    const map = new Map<string, Booking[]>()
    for (const b of visible) map.set(b.date, [...(map.get(b.date) ?? []), b])
    return [...map.entries()]
  }, [visible])

  async function patch(b: Booking, data: Partial<Booking>) {
    setBusy(b.id)
    const res = await fetch(`/api/admin/bookings/${b.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    })
    if (res.ok) {
      const { booking } = await res.json()
      setBookings((all) => all.map((x) => (x.id === b.id ? booking : x)))
    }
    setBusy(null)
  }

  async function createDelivery(b: Booking) {
    if (b.galleryId) return router.push(`/admin/entregas/${b.galleryId}`)
    setBusy(b.id)
    const res = await fetch('/api/admin/galleries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: `${b.serviceName} · ${b.packageName}`,
        clientName: b.client.name,
        clientEmail: b.client.email,
        bookingId: b.id,
      }),
    })
    const data = await res.json()
    if (res.ok) router.push(`/admin/entregas/${data.id}`)
    else setBusy(null)
  }

  const filters: [Filter, string, number][] = [
    ['upcoming', 'Próximas', bookings.filter((b) => b.date >= today && isActive(b)).length],
    ['pending', 'Pago pendiente', bookings.filter((b) => b.status === 'pending').length],
    ['past', 'Historial', 0],
    ['cancelled', 'Canceladas', 0],
  ]

  return (
    <div>
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
        <div>
          <p className="eyebrow">Agenda</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">Sesiones</h1>
        </div>
        <Link href={`/${handle}`} target="_blank" className="btn-ghost btn-sm self-start">
          Mi página /{handle} <ArrowUpRight className="size-3.5" />
        </Link>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Próximas sesiones" value={String(stats.upcoming)} dark />
        <Stat label="Cobrado este mes" value={formatMoneyC(stats.collected)} />
        <Stat label="Por cobrar" value={formatMoneyC(stats.outstanding)} />
        <Stat label="Entregas creadas" value={String(galleryCount)} href="/admin/entregas" />
      </div>

      <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="no-scrollbar flex gap-1 overflow-x-auto">
          {filters.map(([id, label, count]) => (
            <button
              key={id}
              onClick={() => setFilter(id)}
              className={`flex h-9 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-medium transition ${
                filter === id ? 'bg-ink text-paper' : 'text-muted hover:bg-paper hover:text-ink'
              }`}
            >
              {label}
              {count > 0 && (
                <span className={`rounded-full px-1.5 text-[11px] ${filter === id ? 'bg-paper/20' : 'bg-fog'}`}>{count}</span>
              )}
            </button>
          ))}
        </div>
        <label className="relative sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-subtle" />
          <input className="input h-10 rounded-full pl-10 text-sm" placeholder="Buscar cliente o paquete" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
      </div>

      <div className="mt-6 space-y-8">
        {groups.length === 0 && (
          <div className="card grid place-items-center px-6 py-16 text-center">
            <p className="font-medium">Nada por aquí</p>
            <p className="mt-1 text-sm text-muted">Las reservas aparecerán aquí en cuanto tus clientes agenden.</p>
          </div>
        )}
        {groups.map(([date, items]) => (
          <section key={date}>
            <h2 className="mb-3 flex items-center gap-3 text-sm font-semibold">
              {formatDateLong(date)}
              {date === today && <span className="chip h-6 border-ink bg-ink text-[11px] text-paper normal-case">Hoy</span>}
            </h2>
            <div className="card divide-y divide-line overflow-hidden">
              {items.map((b) => {
                const isOpen = open === b.id
                return (
                  <div key={b.id}>
                    <button onClick={() => setOpen(isOpen ? null : b.id)} className="flex w-full items-center gap-4 px-5 py-4 text-left transition hover:bg-mist/60">
                      <div className="w-20 shrink-0">
                        <p className="text-sm font-semibold whitespace-nowrap tabular-nums">{formatTime(b.time)}</p>
                        <p className="text-xs text-muted">{formatDuration(b.durationMin)}</p>
                      </div>
                      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-mist text-sm font-semibold">
                        {b.client.name.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase()}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{b.client.name}</p>
                        <p className="truncate text-sm text-muted">
                          {b.serviceName} · {b.packageName}
                        </p>
                      </div>
                      <div className="hidden text-right sm:block">
                        <p className="text-sm font-medium">{formatMoneyC(b.amountPaid)} <span className="text-muted">/ {formatMoneyC(b.price)}</span></p>
                        <p className="text-xs text-muted">{b.payMode === 'full' ? 'Pago total' : b.payMode === 'deposit' ? `Anticipo ${depositPercent}%` : 'Sin pago en línea'}</p>
                      </div>
                      <span className={`hidden rounded-full px-2.5 py-1 text-[11px] font-medium md:inline ${STATUS[b.status].cls}`}>
                        {STATUS[b.status].label}
                      </span>
                      <ChevronDown className={`size-4 shrink-0 text-subtle transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                    </button>
                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                          className="overflow-hidden"
                        >
                          <div className="grid gap-5 border-t border-line bg-mist/40 px-5 py-5 md:grid-cols-[1fr_auto]">
                            <div className="space-y-2 text-sm">
                              <span className={`mb-1 inline-block rounded-full px-2.5 py-1 text-[11px] font-medium md:hidden ${STATUS[b.status].cls}`}>
                                {STATUS[b.status].label}
                              </span>
                              <a href={`mailto:${b.client.email}`} className="flex items-center gap-2 hover:underline"><Mail className="size-4 text-muted" />{b.client.email}</a>
                              <a href={`tel:${b.client.phone}`} className="flex items-center gap-2 hover:underline"><Phone className="size-4 text-muted" />{b.client.phone}</a>
                              {b.client.notes && <p className="max-w-xl rounded-2xl bg-paper p-3 text-muted">{b.client.notes}</p>}
                              <p className="font-mono text-xs text-subtle">
                                Ref. {b.id.slice(-8).toUpperCase()}{b.paymentRef ? ` · ${b.paymentRef}` : ''}
                              </p>
                            </div>
                            <div className="flex flex-wrap items-start gap-2 md:justify-end">
                              {busy === b.id && <Loader2 className="m-2 size-4 animate-spin" />}
                              {b.status !== 'cancelled' && (
                                <button onClick={() => createDelivery(b)} className="btn-primary btn-sm">
                                  <FolderPlus className="size-4" /> {b.galleryId ? 'Ver entrega' : 'Crear entrega'}
                                </button>
                              )}
                              {b.status === 'pending' && (
                                <button onClick={() => patch(b, { status: 'paid', amountPaid: b.amountDue })} className="btn-ghost btn-sm">Marcar pagada</button>
                              )}
                              {isActive(b) && b.amountPaid < b.price && (
                                <button onClick={() => patch(b, { amountPaid: b.price, status: 'paid' })} className="btn-ghost btn-sm">
                                  {b.amountPaid ? 'Registrar saldo' : 'Registrar pago'}
                                </button>
                              )}
                              {isActive(b) && (
                                <button onClick={() => patch(b, { status: 'completed' })} className="btn-ghost btn-sm">Completar</button>
                              )}
                              {b.status !== 'cancelled' && b.status !== 'completed' && (
                                <button
                                  onClick={() => confirm('¿Cancelar esta reserva? El horario quedará libre.') && patch(b, { status: 'cancelled' })}
                                  className="btn btn-sm text-bad hover:bg-bad/5"
                                >
                                  Cancelar
                                </button>
                              )}
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                )
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  )
}

function Stat({ label, value, dark, href }: { label: string; value: string; dark?: boolean; href?: string }) {
  const inner = (
    <div className={`h-full rounded-3xl p-5 transition ${dark ? 'bg-ink text-paper' : 'border border-line bg-paper hover:border-ink/40'}`}>
      <p className={`text-xs ${dark ? 'text-paper/60' : 'text-muted'}`}>{label}</p>
      <p className="mt-6 text-2xl font-semibold tracking-tight sm:text-3xl">{value}</p>
    </div>
  )
  return href ? <Link href={href}>{inner}</Link> : inner
}
