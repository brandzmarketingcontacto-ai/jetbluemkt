
import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, ArrowRight, CalendarDays, Check, Clock, Loader2, Lock, ShieldCheck } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Calendar } from '@/components/Calendar'
import { formatDateLong, formatTime } from '@/lib/dates'
import { amountFor, enabledPayModes, findPackage, formatDuration, formatMoney, type PayMode, type PublicProfile } from '@/lib/model'
import { hardNavigate } from '@/lib/nav'

const STEPS = ['Paquete', 'Fecha', 'Datos', 'Pago']
const ease = [0.16, 1, 0.3, 1] as const

type Client = { name: string; email: string; phone: string; notes: string }

export function BookingFlow({
  profile,
  initialPackage,
  cancelled,
  packageImages = {},
  refCode,
}: {
  profile: PublicProfile
  initialPackage?: string
  cancelled?: boolean
  packageImages?: Record<string, string>
  refCode?: string
}) {
  const { services, settings: s } = profile
  const money = (c: number) => formatMoney(c, s.currency)
  const modes = enabledPayModes(s)
  const initial = initialPackage ? findPackage(services, initialPackage) : null
  const [step, setStep] = useState(initial ? 1 : 0)
  const [dir, setDir] = useState(1)
  const [serviceId, setServiceId] = useState(initial?.service.id ?? services[0].id)
  const [packageId, setPackageId] = useState<string | null>(initial?.pkg.id ?? null)
  const [date, setDate] = useState<string | null>(null)
  const [time, setTime] = useState<string | null>(null)
  const [slots, setSlots] = useState<string[] | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [client, setClient] = useState<Client>({ name: '', email: '', phone: '', notes: '' })
  const [payMode, setPayMode] = useState<PayMode>(modes[0])
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(cancelled ? 'El pago fue cancelado. Puedes intentarlo de nuevo.' : null)

  const selected = packageId ? findPackage(services, packageId) : null
  const amountDue = selected ? amountFor(payMode, selected.pkg.price, s.depositPercent) : 0
  const manual = !profile.hasOnlinePayments && !!profile.manualPay
  const payNow = amountDue > 0 && !manual
  const payLater = amountDue > 0 && manual

  // Carga horarios disponibles al elegir fecha
  useEffect(() => {
    if (!date || !packageId) return
    let alive = true
    setSlots(null)
    fetch(`/api/availability?u=${profile.handle}&date=${date}&package=${packageId}`)
      .then((r) => r.json())
      .then((d) => alive && setSlots(d.slots ?? []))
      .catch(() => alive && setSlots([]))
    return () => {
      alive = false
    }
  }, [date, packageId, reloadKey])

  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(client.email)
  const canContinue = useMemo(
    () =>
      [
        !!packageId,
        !!date && !!time,
        client.name.trim().length >= 2 && emailOk && client.phone.trim().length >= 6,
        true,
      ][step],
    [step, packageId, date, time, client, emailOk],
  )

  const go = (to: number) => {
    setDir(to > step ? 1 : -1)
    setStep(to)
    setError(null)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function pay() {
    if (!packageId || !date || !time) return
    setSubmitting(true)
    setError(null)
    try {
      const res = await fetch('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ handle: profile.handle, packageId, date, time, payMode, client, ref: refCode }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error ?? 'Algo salió mal.')
        if (res.status === 409) {
          setTime(null)
          setReloadKey((k) => k + 1)
          go(1)
        }
        setSubmitting(false)
        return
      }
      hardNavigate(data.url)
    } catch {
      setError('Sin conexión. Intenta de nuevo.')
      setSubmitting(false)
    }
  }

  const service = services.find((s) => s.id === serviceId)!

  return (
    <div className="mx-auto grid max-w-6xl gap-8 px-5 pt-8 pb-32 lg:grid-cols-[1fr_360px] lg:pb-16">
      <div>
        {/* Progreso */}
        <div className="mb-8">
          <div className="flex gap-1.5">
            {STEPS.map((s, i) => (
              <button
                key={s}
                disabled={i > step}
                onClick={() => go(i)}
                className="group flex-1 text-left disabled:cursor-default"
              >
                <span className="block h-1 overflow-hidden rounded-full bg-fog">
                  <motion.span
                    className="block h-full bg-ink"
                    initial={false}
                    animate={{ width: i <= step ? '100%' : '0%' }}
                    transition={{ duration: 0.5, ease }}
                  />
                </span>
                <span className={`mt-2 block text-xs font-medium ${i <= step ? 'text-ink' : 'text-subtle'}`}>
                  <span className="font-mono">0{i + 1}</span> <span className="hidden sm:inline">{s}</span>
                </span>
              </button>
            ))}
          </div>
        </div>

        <AnimatePresence mode="wait" custom={dir}>
          <motion.div
            key={step}
            custom={dir}
            initial={{ opacity: 0, x: dir * 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: dir * -24 }}
            transition={{ duration: 0.35, ease }}
          >
            {step === 0 && (
              <section>
                <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">¿Qué sesión necesitas?</h1>
                <p className="mt-2 text-muted">Elige el servicio y el paquete. Podrás ajustar detalles después.</p>
                <div className="no-scrollbar mt-8 flex gap-2 overflow-x-auto">
                  {services.map((s) => (
                    <button
                      key={s.id}
                      onClick={() => setServiceId(s.id)}
                      className={`shrink-0 rounded-2xl border px-5 py-3 text-left transition ${
                        serviceId === s.id ? 'border-ink bg-ink text-paper' : 'border-line hover:border-ink'
                      }`}
                    >
                      <span className="block text-sm font-semibold">{s.name}</span>
                      <span className={`block text-xs ${serviceId === s.id ? 'text-paper/60' : 'text-muted'}`}>
                        {s.packages.length} paquetes
                      </span>
                    </button>
                  ))}
                </div>
                <p className="mt-5 text-sm text-muted">{service.description}</p>
                <div className="mt-4 grid gap-3">
                  {service.packages.map((p) => {
                    const active = packageId === p.id
                    return (
                      <button
                        key={p.id}
                        onClick={() => {
                          setPackageId(p.id)
                          setTime(null)
                        }}
                        className={`group flex items-start gap-4 rounded-3xl border p-4 text-left transition-all sm:p-5 ${
                          active ? 'border-ink ring-4 ring-ink/5' : 'border-line hover:border-ink/40'
                        }`}
                      >
                        {packageImages[p.id] ? (
                          <span className="relative size-20 shrink-0 overflow-hidden rounded-2xl bg-fog sm:size-24">
                            <img src={packageImages[p.id]} alt="" loading="lazy" className="size-full object-cover transition duration-500 group-hover:scale-105" />
                            <span className={`absolute top-1.5 left-1.5 grid size-6 place-items-center rounded-full border-2 transition ${active ? 'border-ink bg-ink text-paper' : 'border-paper bg-ink/20'}`}>
                              {active && <Check className="size-3.5" strokeWidth={3} />}
                            </span>
                          </span>
                        ) : (
                          <span
                            className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border transition ${
                              active ? 'border-ink bg-ink text-paper' : 'border-line'
                            }`}
                          >
                            {active && <Check className="size-3.5" strokeWidth={3} />}
                          </span>
                        )}
                        <span className="flex-1">
                          <span className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold">{p.name}</span>
                            {p.popular && <span className="chip h-6 bg-mist text-[11px]">Más elegido</span>}
                          </span>
                          <span className="mt-1 flex items-center gap-1.5 text-sm text-muted">
                            <Clock className="size-3.5" /> {formatDuration(p.durationMin)}
                          </span>
                          <span className="mt-3 flex flex-wrap gap-1.5">
                            {p.features.map((f) => (
                              <span key={f} className="rounded-full bg-mist px-2.5 py-1 text-xs text-ink-soft">
                                {f}
                              </span>
                            ))}
                          </span>
                        </span>
                        <span className="text-lg font-semibold tracking-tight">{money(p.price)}</span>
                      </button>
                    )
                  })}
                </div>
              </section>
            )}

            {step === 1 && (
              <section>
                <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Elige fecha y hora</h1>
                <p className="mt-2 text-muted">
                  Horario local{profile.city ? ` (${profile.city})` : ''}. Solo mostramos horarios con disponibilidad real.
                </p>
                <div className="mt-8 grid gap-6 md:grid-cols-[1.2fr_1fr]">
                  <div className="card p-5">
                    <Calendar
                      settings={s}
                      value={date}
                      onChange={(d) => {
                        setDate(d)
                        setTime(null)
                      }}
                    />
                  </div>
                  <div className="card p-5">
                    {!date ? (
                      <div className="grid h-full min-h-48 place-items-center text-center text-sm text-muted">
                        <div>
                          <CalendarDays className="mx-auto mb-3 size-6 text-subtle" />
                          Selecciona un día
                        </div>
                      </div>
                    ) : (
                      <>
                        <p className="text-[15px] font-semibold">{formatDateLong(date)}</p>
                        <p className="mt-0.5 text-xs text-muted">Sesión de {formatDuration(selected?.pkg.durationMin ?? 0)}</p>
                        <div className="mt-4 grid grid-cols-3 gap-2 md:grid-cols-2 xl:grid-cols-3">
                          {slots === null &&
                            Array.from({ length: 6 }, (_, i) => <span key={i} className="skeleton h-11 rounded-xl" />)}
                          {slots?.map((s) => (
                            <button
                              key={s}
                              data-slot={s}
                              onClick={() => setTime(s)}
                              className={`h-11 rounded-xl border text-sm font-medium tabular-nums transition ${
                                time === s ? 'border-ink bg-ink text-paper' : 'border-line hover:border-ink'
                              }`}
                            >
                              {formatTime(s)}
                            </button>
                          ))}
                        </div>
                        {slots?.length === 0 && (
                          <p className="mt-2 text-sm text-muted">No quedan horarios este día. Prueba otra fecha.</p>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </section>
            )}

            {step === 2 && (
              <section>
                <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Tus datos</h1>
                <p className="mt-2 text-muted">Los usamos para confirmar tu sesión y enviarte tu galería.</p>
                <div className="mt-8 grid gap-5 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="label" htmlFor="name">Nombre completo</label>
                    <input
                      id="name"
                      className="input"
                      autoComplete="name"
                      placeholder="Ana Rodríguez"
                      value={client.name}
                      onChange={(e) => setClient({ ...client, name: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="label" htmlFor="email">Correo</label>
                    <input
                      id="email"
                      type="email"
                      className="input"
                      autoComplete="email"
                      placeholder="ana@correo.com"
                      value={client.email}
                      onChange={(e) => setClient({ ...client, email: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="label" htmlFor="phone">Teléfono / WhatsApp</label>
                    <input
                      id="phone"
                      type="tel"
                      className="input"
                      autoComplete="tel"
                      placeholder="+1 702 555 0100"
                      value={client.phone}
                      onChange={(e) => setClient({ ...client, phone: e.target.value })}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="label" htmlFor="notes">
                      Cuéntanos de tu proyecto <span className="text-subtle">(opcional)</span>
                    </label>
                    <textarea
                      id="notes"
                      rows={4}
                      className="input h-auto resize-none py-3"
                      placeholder="Locación, estilo, referencias, número de personas…"
                      value={client.notes}
                      onChange={(e) => setClient({ ...client, notes: e.target.value })}
                    />
                  </div>
                </div>
              </section>
            )}

            {step === 3 && selected && (
              <section>
                <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{payNow ? 'Confirma y paga' : payLater ? 'Aparta tu fecha' : 'Confirma tu reserva'}</h1>
                <p className="mt-2 text-muted">
                  {payNow
                    ? `Tu horario queda apartado ${s.holdMinutes} min mientras completas el pago.`
                    : payLater
                      ? `Al confirmar te damos los datos para pagar ${payMode === 'full' ? 'el total' : 'el anticipo'} por transferencia, depósito en OXXO o WhatsApp.`
                      : `Tu sesión queda agendada al confirmar. El pago se arregla directamente con ${profile.displayName}.`}
                </p>
                {modes.length > 1 && (
                  <div className={`mt-8 grid gap-3 ${modes.length === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
                    {modes.map((mode) => {
                      const meta = {
                        deposit: [`Anticipo ${s.depositPercent}%`, manual ? 'Transferencia, OXXO o WhatsApp' : 'El resto el día de la sesión'],
                        full: ['Pago total', manual ? 'Transferencia, OXXO o WhatsApp' : 'Liquida hoy y olvídate'],
                        later: ['Pagar después', manual ? 'Reserva sin anticipo' : 'Reserva sin pago en línea'],
                      }[mode]
                      return (
                        <button
                          key={mode}
                          onClick={() => setPayMode(mode)}
                          className={`rounded-3xl border p-5 text-left transition-all ${
                            payMode === mode ? 'border-ink ring-4 ring-ink/5' : 'border-line hover:border-ink/40'
                          }`}
                        >
                          <span className="flex items-center justify-between">
                            <span className="text-sm font-medium">{meta[0]}</span>
                            <span className={`grid size-5 place-items-center rounded-full border ${payMode === mode ? 'border-ink bg-ink text-paper' : 'border-line'}`}>
                              {payMode === mode && <Check className="size-3" strokeWidth={3} />}
                            </span>
                          </span>
                          <span className="mt-4 block text-3xl font-semibold tracking-tight">
                            {mode === 'later' ? 'Hoy $0' : money(amountFor(mode, selected.pkg.price, s.depositPercent))}
                          </span>
                          <span className="mt-1 block text-xs text-muted">{meta[1]}</span>
                        </button>
                      )
                    })}
                  </div>
                )}
                {modes.length === 1 && (
                  <div className="card mt-8 flex items-center justify-between p-6">
                    <div>
                      <p className="text-sm text-muted">{payNow || payLater ? (payMode === 'full' ? 'Pago total' : `Anticipo ${s.depositPercent}%`) : 'Sin pago en línea'}</p>
                      <p className="mt-1 text-3xl font-semibold tracking-tight">{money(amountDue)}</p>
                    </div>
                    <p className="text-right text-sm text-muted">
                      Precio del paquete
                      <br />
                      <span className="font-medium text-ink">{money(selected.pkg.price)}</span>
                    </p>
                  </div>
                )}
                <div className="mt-6 flex items-start gap-3 rounded-2xl bg-mist p-4 text-sm text-muted">
                  <ShieldCheck className="mt-0.5 size-4 shrink-0 text-ink" />
                  {payNow
                    ? 'Pago procesado de forma segura. No guardamos datos de tu tarjeta.'
                    : payLater
                      ? 'Sin tarjeta: pagas directo al estudio y te confirma al recibirlo.'
                      : 'Recibirás la confirmación con fecha y hora. Si necesitas cambiarla, contacta directamente.'}
                </div>
              </section>
            )}
          </motion.div>
        </AnimatePresence>

        {error && (
          <motion.p
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-6 rounded-2xl border border-bad/20 bg-bad/5 px-4 py-3 text-sm text-bad"
          >
            {error}
          </motion.p>
        )}

        {/* Navegación (escritorio) */}
        <div className="mt-10 hidden items-center justify-between lg:flex">
          {step > 0 ? (
            <button onClick={() => go(step - 1)} className="btn-ghost">
              <ArrowLeft className="size-4" /> Atrás
            </button>
          ) : (
            <span />
          )}
          {step < 3 ? (
            <button onClick={() => go(step + 1)} disabled={!canContinue} className="btn-primary px-7">
              Continuar <ArrowRight className="size-4" />
            </button>
          ) : (
            <button onClick={pay} disabled={submitting} className="btn-primary h-12 px-7">
              {submitting ? <Loader2 className="size-4 animate-spin" /> : payNow ? <Lock className="size-4" /> : <Check className="size-4" />}
              {payNow ? `Pagar ${money(amountDue)}` : payLater ? 'Apartar y ver cómo pagar' : 'Confirmar reserva'}
            </button>
          )}
        </div>
      </div>

      {/* Resumen */}
      <aside className="hidden lg:block">
        <div className="sticky top-24 card overflow-hidden">
          <div className="border-b border-line p-6">
            <p className="eyebrow">Resumen</p>
            {selected ? (
              <>
                <p className="mt-3 text-xl font-semibold tracking-tight">
                  {selected.service.name} · {selected.pkg.name}
                </p>
                <p className="mt-1 text-sm text-muted">{formatDuration(selected.pkg.durationMin)}</p>
              </>
            ) : (
              <p className="mt-3 text-sm text-muted">Aún no eliges paquete.</p>
            )}
          </div>
          <dl className="space-y-3 p-6 text-sm">
            <Row label="Fecha" value={date ? formatDateLong(date) : '—'} />
            <Row label="Hora" value={time ? formatTime(time) : '—'} />
            <Row label="Cliente" value={client.name || '—'} />
            <Row label="Precio" value={selected ? money(selected.pkg.price) : '—'} />
          </dl>
          <div className="flex items-end justify-between bg-mist p-6">
            <div>
              <p className="text-xs text-muted">{payMode === 'full' ? 'Total a pagar' : payMode === 'deposit' ? 'Anticipo hoy' : 'A pagar hoy'}</p>
              <p className="mt-1 text-3xl font-semibold tracking-tight">{money(amountDue)}</p>
            </div>
            {selected && amountDue < selected.pkg.price && (
              <p className="text-right text-xs text-muted">
                Restante
                <br />
                {money(selected.pkg.price - amountDue)}
              </p>
            )}
          </div>
        </div>
      </aside>

      {/* Barra inferior (móvil) */}
      {(packageId || step > 0) && (
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-paper/90 p-3 backdrop-blur-xl lg:hidden">
        <div className="mx-auto flex max-w-xl items-center gap-3">
          {step > 0 && (
            <button onClick={() => go(step - 1)} className="btn-ghost size-12 shrink-0 p-0" aria-label="Atrás">
              <ArrowLeft className="size-4" />
            </button>
          )}
          <div className="min-w-0 flex-1 px-1">
            <p className="truncate text-xs text-muted">
              {selected ? `${selected.service.name} · ${selected.pkg.name}` : 'Elige un paquete'}
              {date && time ? ` · ${formatTime(time)}` : ''}
            </p>
            <p className="text-lg font-semibold tracking-tight">{money(amountDue)}</p>
          </div>
          {step < 3 ? (
            <button onClick={() => go(step + 1)} disabled={!canContinue} className="btn-primary h-12">
              Continuar
            </button>
          ) : (
            <button onClick={pay} disabled={submitting} className="btn-primary h-12">
              {submitting ? <Loader2 className="size-4 animate-spin" /> : payNow ? <Lock className="size-4" /> : <Check className="size-4" />}{' '}
              {payNow ? 'Pagar' : payLater ? 'Apartar' : 'Confirmar'}
            </button>
          )}
        </div>
      </div>
      )}
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted">{label}</dt>
      <dd className="text-right font-medium">{value}</dd>
    </div>
  )
}
