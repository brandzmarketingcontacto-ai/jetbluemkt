
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowUpRight, Check, ChevronDown, Copy, FileSignature, FolderPlus, Link2, Loader2, Mail, Phone, Plus, Search, Trash2, Wallet, X } from 'lucide-react'
import { siteOrigin } from '@/lib/nav'
import { WhatsAppIcon } from '@/components/Icons'
import { QuoteModal } from './QuoteModal'
import { useMemo, useState } from 'react'
import type { Booking, BookingStatus, Payment } from '@/lib/types'
import { formatDateLong, formatTime, nowIn } from '@/lib/dates'
import { formatDuration, formatMoney, whatsappUrl } from '@/lib/model'

const STATUS: Record<BookingStatus, { label: string; cls: string }> = {
  pending: { label: 'Pago pendiente', cls: 'bg-warn/10 text-warn' },
  confirmed: { label: 'Agendada · sin pago', cls: 'border border-ink text-ink' },
  paid: { label: 'Pagada', cls: 'bg-ink text-paper' },
  completed: { label: 'Completada', cls: 'bg-ok/10 text-ok' },
  cancelled: { label: 'Cancelada', cls: 'bg-fog text-muted line-through' },
}

type Filter = 'upcoming' | 'debts' | 'pending' | 'past' | 'cancelled'

const isActive = (b: Booking) => b.status === 'paid' || b.status === 'confirmed'
const paidOf = (b: Booking) => (b.payments ? b.payments.reduce((s, p) => s + p.amount, 0) : b.amountPaid)
const balanceOf = (b: Booking) => Math.max(0, b.price - paidOf(b))
const owes = (b: Booking) => (isActive(b) || b.status === 'completed') && balanceOf(b) > 0
const statusOf = (b: Booking) => (b.status === 'paid' && balanceOf(b) > 0 ? { label: 'Abonada', cls: 'border border-ink bg-mist text-ink' } : STATUS[b.status])

export function BookingsBoard({
  initial,
  galleryCount,
  handle,
  currency,
  timeZone,
  depositPercent,
  canPayOnline = false,
}: {
  initial: Booking[]
  galleryCount: number
  handle: string
  currency: string
  timeZone: string
  depositPercent: number
  canPayOnline?: boolean
}) {
  const formatMoneyC = (c: number) => formatMoney(c, currency)
  const router = useRouter()
  const [bookings, setBookings] = useState(initial)
  const [filter, setFilter] = useState<Filter>('upcoming')
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [paying, setPaying] = useState<Booking | null>(null)
  const [quoting, setQuoting] = useState(false)
  const today = useMemo(() => nowIn(timeZone).date, [timeZone])

  const stats = useMemo(() => {
    const month = today.slice(0, 7)
    const active = bookings.filter((b) => isActive(b) || b.status === 'completed')
    return {
      upcoming: active.filter((b) => b.date >= today && isActive(b)).length,
      collected: bookings.reduce((s, b) => s + (b.payments ?? []).filter((p) => p.date.slice(0, 7) === month).reduce((t, p) => t + p.amount, 0), 0),
      outstanding: bookings.filter(owes).reduce((s, b) => s + balanceOf(b), 0),
      debtors: bookings.filter(owes).length,
    }
  }, [bookings, today])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return bookings
      .filter((b) => {
        if (filter === 'upcoming') return b.date >= today && isActive(b)
        if (filter === 'debts') return owes(b)
        if (filter === 'pending') return b.status === 'pending'
        if (filter === 'past') return (b.date < today && b.status !== 'cancelled' && b.status !== 'pending') || b.status === 'completed'
        return b.status === 'cancelled'
      })
      .filter((b) => !q || `${b.client.name} ${b.client.email} ${b.packageName} ${b.serviceName}`.toLowerCase().includes(q))
      .sort((a, b) => (filter === 'upcoming' || filter === 'debts' ? 1 : -1) * `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`))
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

  async function addPayment(b: Booking, data: { amount: string; method: Payment['method']; date: string; note: string }) {
    const res = await fetch(`/api/admin/bookings/${b.id}/payments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    })
    const out = await res.json()
    if (!res.ok) throw new Error(out.error ?? 'No se pudo registrar')
    setBookings((all) => all.map((x) => (x.id === b.id ? out.booking : x)))
  }

  async function removePayment(b: Booking, pid: string) {
    if (!confirm('¿Borrar este abono?')) return
    const res = await fetch(`/api/admin/bookings/${b.id}/payments?pid=${pid}`, { method: 'DELETE' })
    if (res.ok) {
      const { booking } = await res.json()
      setBookings((all) => all.map((x) => (x.id === b.id ? booking : x)))
    }
  }

  async function addExpense(b: Booking, concept: string, amount: string) {
    const res = await fetch(`/api/admin/bookings/${b.id}/expenses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ concept, amount }),
    })
    const out = await res.json()
    if (!res.ok) throw new Error(out.error ?? 'No se pudo guardar')
    setBookings((all) => all.map((x) => (x.id === b.id ? out.booking : x)))
  }

  async function removeExpense(b: Booking, eid: string) {
    const res = await fetch(`/api/admin/bookings/${b.id}/expenses?eid=${eid}`, { method: 'DELETE' })
    if (res.ok) {
      const { booking } = await res.json()
      setBookings((all) => all.map((x) => (x.id === b.id ? booking : x)))
    }
  }

  async function makeContract(b: Booking) {
    setBusy(b.id)
    const res = await fetch(`/api/admin/bookings/${b.id}/contract`, { method: 'POST' })
    const out = await res.json()
    if (res.ok) setBookings((all) => all.map((x) => (x.id === b.id ? out.booking : x)))
    else alert(out.error ?? 'No se pudo generar el contrato')
    setBusy(null)
  }

  const contractUrl = (b: Booking) => `${siteOrigin()}/c/${b.contract?.token}`
  const contractWa = (b: Booking) =>
    whatsappUrl(b.client.phone ?? '', `Hola ${b.client.name.split(' ')[0]}, aquí está tu contrato para la sesión del ${formatDateLong(b.date).toLowerCase()}. Puedes leerlo y firmarlo desde tu celular: ${contractUrl(b)}`)

  const reminder = (b: Booking) =>
    whatsappUrl(
      b.client.phone ?? '',
      `Hola ${b.client.name.split(' ')[0]}, te comparto el saldo de tu sesión ${b.serviceName} (${b.packageName}) del ${formatDateLong(b.date).toLowerCase()}: ${formatMoneyC(balanceOf(b))}.${canPayOnline ? ` Puedes pagarlo aquí: ${siteOrigin()}/${handle}/pagar?b=${b.id}` : ''} ¡Gracias!`,
    )

  const filters: [Filter, string, number][] = [
    ['upcoming', 'Próximas', bookings.filter((b) => b.date >= today && isActive(b)).length],
    ['debts', 'Te deben', stats.debtors],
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
        <div className="flex flex-wrap gap-2 self-start">
          <button onClick={() => setQuoting(true)} className="btn-primary btn-sm">
            <WhatsAppIcon className="size-4" /> Cotizar
          </button>
          <Link href={`/${handle}`} target="_blank" className="btn-ghost btn-sm">
            Mi página /{handle} <ArrowUpRight className="size-3.5" />
          </Link>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Próximas sesiones" value={String(stats.upcoming)} dark />
        <Stat label="Cobrado este mes" value={formatMoneyC(stats.collected)} />
        <Stat label={`Te deben · ${stats.debtors} ${stats.debtors === 1 ? 'cliente' : 'clientes'}`} value={formatMoneyC(stats.outstanding)} onClick={() => setFilter('debts')} active={filter === 'debts'} />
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

      {filter === 'debts' && stats.debtors > 0 && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-ink px-6 py-5 text-paper">
          <div className="flex items-center gap-3">
            <Wallet className="size-5" />
            <p>
              <span className="text-2xl font-semibold tracking-tight">{formatMoneyC(stats.outstanding)}</span>
              <span className="ml-2 text-sm text-paper/60">pendientes de {stats.debtors} {stats.debtors === 1 ? 'cliente' : 'clientes'}</span>
            </p>
          </div>
          <p className="text-xs text-paper/60">Registra abonos y manda recordatorios por WhatsApp desde cada sesión.</p>
        </div>
      )}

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
                        <p className="text-sm font-medium tabular-nums">{formatMoneyC(paidOf(b))} <span className="text-muted">/ {formatMoneyC(b.price)}</span></p>
                        {owes(b) ? (
                          <p className="text-xs font-medium text-warn">Debe {formatMoneyC(balanceOf(b))}</p>
                        ) : (
                          <p className="text-xs text-muted">{paidOf(b) >= b.price ? 'Liquidado' : b.payMode === 'deposit' ? `Anticipo ${depositPercent}%` : 'Sin pago en línea'}</p>
                        )}
                      </div>
                      <span className={`hidden rounded-full px-2.5 py-1 text-[11px] font-medium md:inline ${statusOf(b).cls}`}>
                        {statusOf(b).label}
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
                              <span className={`mb-1 inline-block rounded-full px-2.5 py-1 text-[11px] font-medium md:hidden ${statusOf(b).cls}`}>
                                {statusOf(b).label}
                              </span>
                              <a href={`mailto:${b.client.email}`} className="flex items-center gap-2 hover:underline"><Mail className="size-4 text-muted" />{b.client.email}</a>
                              <a href={`tel:${b.client.phone}`} className="flex items-center gap-2 hover:underline"><Phone className="size-4 text-muted" />{b.client.phone}</a>
                              {b.client.notes && <p className="max-w-xl rounded-2xl bg-paper p-3 text-muted">{b.client.notes}</p>}
                              <div className="max-w-md rounded-2xl border border-line bg-paper p-3">
                                <div className="flex items-center justify-between">
                                  <p className="text-xs font-semibold tracking-wide text-muted uppercase">Abonos</p>
                                  <p className="text-xs tabular-nums">
                                    {formatMoneyC(paidOf(b))} de {formatMoneyC(b.price)}
                                    {balanceOf(b) > 0 && <span className="ml-1 font-medium text-warn">· debe {formatMoneyC(balanceOf(b))}</span>}
                                  </p>
                                </div>
                                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-fog">
                                  <div className="h-full rounded-full bg-ink" style={{ width: `${Math.min(100, (paidOf(b) / Math.max(1, b.price)) * 100)}%` }} />
                                </div>
                                {(b.payments ?? []).length > 0 && (
                                  <ul className="mt-3 space-y-1.5">
                                    {(b.payments ?? []).map((p) => (
                                      <li key={p.id} className="group flex items-center justify-between gap-2 text-xs">
                                        <span className="text-muted">
                                          {formatDateLong(p.date)} · {p.method}{p.note ? ` · ${p.note}` : ''}
                                        </span>
                                        <span className="flex items-center gap-1 font-medium tabular-nums">
                                          +{formatMoneyC(p.amount)}
                                          <button onClick={() => removePayment(b, p.id)} className="grid size-6 place-items-center rounded-full text-subtle opacity-0 transition group-hover:opacity-100 hover:text-bad" aria-label="Borrar abono">
                                            <Trash2 className="size-3" />
                                          </button>
                                        </span>
                                      </li>
                                    ))}
                                  </ul>
                                )}
                              </div>
                              {b.status !== 'cancelled' && (
                                <ExpensesBlock booking={b} money={formatMoneyC} onAdd={(c, a) => addExpense(b, c, a)} onRemove={(eid) => removeExpense(b, eid)} />
                              )}
                              {b.status !== 'cancelled' && (
                                <ContractBlock
                                  booking={b}
                                  busy={busy === b.id}
                                  url={b.contract ? contractUrl(b) : ''}
                                  wa={b.contract ? contractWa(b) : null}
                                  onCreate={() => makeContract(b)}
                                />
                              )}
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
                              {b.status !== 'cancelled' && balanceOf(b) > 0 && (
                                <button onClick={() => setPaying(b)} className="btn-ghost btn-sm">
                                  <Plus className="size-4" /> Registrar abono
                                </button>
                              )}
                              {b.status !== 'cancelled' && balanceOf(b) > 0 && (
                                <Link href={`/admin/cobros?b=${b.id}`} className="btn-ghost btn-sm">
                                  <Link2 className="size-4" /> Link de cobro
                                </Link>
                              )}
                              {b.status !== 'cancelled' && balanceOf(b) > 0 && reminder(b) && (
                                <a href={reminder(b)!} target="_blank" rel="noreferrer" className="btn-ghost btn-sm">
                                  <WhatsAppIcon className="size-4" /> Recordar saldo
                                </a>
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

      <AnimatePresence>{quoting && <QuoteModal onClose={() => setQuoting(false)} />}</AnimatePresence>

      <AnimatePresence>
        {paying && (
          <PaymentModal
            booking={paying}
            balance={balanceOf(paying)}
            today={today}
            money={formatMoneyC}
            onClose={() => setPaying(null)}
            onSave={async (data) => {
              await addPayment(paying, data)
              setPaying(null)
            }}
          />
        )}
      </AnimatePresence>
    </div>
  )
}

function ExpensesBlock({
  booking,
  money,
  onAdd,
  onRemove,
}: {
  booking: Booking
  money: (c: number) => string
  onAdd: (concept: string, amount: string) => Promise<void>
  onRemove: (eid: string) => void
}) {
  const [concept, setConcept] = useState('')
  const [amount, setAmount] = useState('')
  const [saving, setSaving] = useState(false)
  const expenses = booking.expenses ?? []
  const total = expenses.reduce((s, e) => s + e.amount, 0)
  const profit = booking.price - total - (booking.commission ?? 0)
  return (
    <div className="max-w-md rounded-2xl border border-line bg-paper p-3">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold tracking-wide text-muted uppercase">Gastos y ganancia</p>
        <p className="text-xs tabular-nums">
          Ganancia <span className={`font-semibold ${profit < 0 ? 'text-bad' : ''}`}>{money(profit)}</span>
        </p>
      </div>
      {(expenses.length > 0 || booking.commission) && (
        <ul className="mt-2 space-y-1 text-xs">
          {expenses.map((e) => (
            <li key={e.id} className="group flex items-center justify-between gap-2">
              <span className="text-muted">{e.concept}</span>
              <span className="flex items-center gap-1 tabular-nums">
                −{money(e.amount)}
                <button onClick={() => onRemove(e.id)} className="grid size-6 place-items-center rounded-full text-subtle opacity-0 transition group-hover:opacity-100 hover:text-bad" aria-label="Borrar gasto">
                  <Trash2 className="size-3" />
                </button>
              </span>
            </li>
          ))}
          {booking.commission ? (
            <li className="flex items-center justify-between gap-2">
              <span className="text-muted">Comisión {booking.planner ?? 'planner'}</span>
              <span className="pr-7 tabular-nums">−{money(booking.commission)}</span>
            </li>
          ) : null}
        </ul>
      )}
      <form
        className="mt-2 flex gap-1.5"
        onSubmit={async (e) => {
          e.preventDefault()
          if (!concept.trim() || !Number(amount)) return
          setSaving(true)
          try {
            await onAdd(concept, amount)
            setConcept('')
            setAmount('')
          } finally {
            setSaving(false)
          }
        }}
      >
        <input className="input h-8 min-w-0 flex-1 rounded-xl px-3 text-xs" placeholder="Segundo fotógrafo, álbum, gasolina…" value={concept} onChange={(e) => setConcept(e.target.value)} />
        <input className="input h-8 w-20 rounded-xl px-3 text-xs tabular-nums" inputMode="decimal" placeholder="$" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} />
        <button className="btn-ghost btn-sm h-8 shrink-0 px-3" disabled={saving || !concept.trim() || !Number(amount)} aria-label="Agregar gasto">
          {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Plus className="size-3.5" />}
        </button>
      </form>
      {total > 0 && <p className="mt-1.5 text-[11px] text-subtle">Total gastos {money(total)} · precio {money(booking.price)}</p>}
    </div>
  )
}

function ContractBlock({ booking, busy, url, wa, onCreate }: { booking: Booking; busy: boolean; url: string; wa: string | null; onCreate: () => void }) {
  const [copied, setCopied] = useState(false)
  const c = booking.contract
  return (
    <div className="max-w-md rounded-2xl border border-line bg-paper p-3">
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-xs font-semibold tracking-wide text-muted uppercase">
          <FileSignature className="size-3.5" /> Contrato
        </p>
        {c?.signedAt ? (
          <span className="chip h-6 border-ok/30 bg-ok/10 text-[11px] text-ok"><Check className="size-3" /> Firmado</span>
        ) : c ? (
          <span className="chip h-6 text-[11px]">Enviado · sin firmar</span>
        ) : null}
      </div>
      {!c ? (
        <button onClick={onCreate} disabled={busy} className="btn-ghost btn-sm mt-3 h-8">
          {busy ? <Loader2 className="size-3.5 animate-spin" /> : <FileSignature className="size-3.5" />} Generar contrato
        </button>
      ) : c.signedAt ? (
        <p className="mt-2 text-xs text-muted">
          Firmado por <span className="font-medium text-ink">{c.signerName}</span> el {new Date(c.signedAt).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' })} ·{' '}
          <a href={url} target="_blank" rel="noreferrer" className="font-medium text-ink underline underline-offset-2">Ver contrato</a>
        </p>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            onClick={async () => {
              await navigator.clipboard.writeText(url).catch(() => null)
              setCopied(true)
              setTimeout(() => setCopied(false), 1500)
            }}
            className="btn-ghost btn-sm h-8"
          >
            {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />} {copied ? 'Copiado' : 'Copiar link'}
          </button>
          {wa && (
            <a href={wa} target="_blank" rel="noreferrer" className="btn-primary btn-sm h-8">
              <WhatsAppIcon className="size-3.5" /> Enviar por WhatsApp
            </a>
          )}
          <a href={url} target="_blank" rel="noreferrer" className="btn btn-sm h-8 text-muted hover:text-ink">Ver</a>
        </div>
      )}
    </div>
  )
}

function PaymentModal({
  booking,
  balance,
  today,
  money,
  onClose,
  onSave,
}: {
  booking: Booking
  balance: number
  today: string
  money: (c: number) => string
  onClose: () => void
  onSave: (d: { amount: string; method: Payment['method']; date: string; note: string }) => Promise<void>
}) {
  const [form, setForm] = useState({ amount: String(balance / 100), method: 'transferencia' as Payment['method'], date: today, note: '' })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  return (
    <motion.div
      className="fixed inset-0 z-50 grid place-items-end bg-black/50 p-3 backdrop-blur-sm sm:place-items-center"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.form
        onClick={(e) => e.stopPropagation()}
        onSubmit={async (e) => {
          e.preventDefault()
          setSaving(true)
          setError(null)
          try {
            await onSave(form)
          } catch (err) {
            setError((err as Error).message)
            setSaving(false)
          }
        }}
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 20, opacity: 0 }}
        transition={{ type: 'spring', bounce: 0.15, duration: 0.5 }}
        className="w-full max-w-md rounded-[28px] bg-paper p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-semibold tracking-tight">Registrar abono</h2>
            <p className="text-sm text-muted">
              {booking.client.name} · saldo {money(balance)}
            </p>
          </div>
          <button type="button" onClick={onClose} className="grid size-9 place-items-center rounded-full hover:bg-mist" aria-label="Cerrar">
            <X className="size-4" />
          </button>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <div className="col-span-2">
            <label className="label" htmlFor="pay-amount">Monto</label>
            <input id="pay-amount" className="input text-lg font-semibold tabular-nums" inputMode="decimal" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value.replace(/[^\d.]/g, '') })} autoFocus />
          </div>
          <div>
            <label className="label" htmlFor="pay-method">Método</label>
            <select id="pay-method" className="input" value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value as Payment['method'] })}>
              <option value="transferencia">Transferencia</option>
              <option value="efectivo">Efectivo</option>
              <option value="tarjeta">Tarjeta</option>
              <option value="otro">Otro</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="pay-date">Fecha</label>
            <input id="pay-date" type="date" className="input" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
          </div>
          <div className="col-span-2">
            <label className="label" htmlFor="pay-note">Nota <span className="text-subtle">(opcional)</span></label>
            <input id="pay-note" className="input" placeholder="Segundo abono, referencia…" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
          </div>
        </div>
        {error && <p className="mt-3 text-sm text-bad">{error}</p>}
        <button className="btn-primary mt-6 h-12 w-full" disabled={saving || !Number(form.amount)}>
          {saving ? <Loader2 className="size-4 animate-spin" /> : 'Guardar abono'}
        </button>
      </motion.form>
    </motion.div>
  )
}

function Stat({ label, value, dark, href, onClick, active }: { label: string; value: string; dark?: boolean; href?: string; onClick?: () => void; active?: boolean }) {
  const inner = (
    <div className={`h-full rounded-3xl p-5 text-left transition ${dark ? 'bg-ink text-paper' : `border bg-paper hover:border-ink/40 ${active ? 'border-ink' : 'border-line'}`}`}>
      <p className={`text-xs ${dark ? 'text-paper/60' : 'text-muted'}`}>{label}</p>
      <p className="mt-6 text-2xl font-semibold tracking-tight sm:text-3xl">{value}</p>
    </div>
  )
  if (onClick) return <button onClick={onClick} className="h-full">{inner}</button>
  return href ? <Link href={href}>{inner}</Link> : inner
}
