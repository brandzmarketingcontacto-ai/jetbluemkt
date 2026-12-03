import { ChevronLeft, ChevronRight, Loader2, Plus, Trash2, Users } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { ErrorBox, Loading } from '@/components/Status'
import { api, useApi, useTitle } from '@/lib/api'
import { formatDateShort, nowIn } from '@/lib/dates'
import { formatMoney, type PublicProfile } from '@/lib/model'
import type { Booking, Charge } from '@/lib/types'

type BookingsData = { bookings: Booking[]; currency: string; timeZone: string }
type Partner = { name: string; percent: number }

const paidIn = (b: Booking, month: string) => (b.payments ?? []).filter((p) => p.date.startsWith(month)).reduce((s, p) => s + p.amount, 0)
const expensesOf = (b: Booking) => (b.expenses ?? []).reduce((s, e) => s + e.amount, 0)

/** Finanzas: ingresos (abonos cobrados), gastos, comisiones, ganancia real y reparto entre socios. */
export function Finanzas() {
  useTitle('Finanzas')
  const { data, error } = useApi<BookingsData>('/api/admin/bookings')
  const profile = useApi<{ profile: PublicProfile }>('/api/admin/profile')
  const chargesApi = useApi<{ charges: Charge[] }>('/api/admin/charges')
  const [month, setMonth] = useState<string | null>(null)

  useEffect(() => {
    if (data && !month) setMonth(nowIn(data.timeZone).date.slice(0, 7))
  }, [data, month])

  const money = (c: number) => formatMoney(c, data?.currency ?? 'mxn')

  const report = useMemo(() => {
    if (!data || !month) return null
    const active = data.bookings.filter((b) => b.status !== 'cancelled')
    const loose = (chargesApi.data?.charges ?? []).filter((c) => !c.bookingId && c.status !== 'cancelled')
    const looseIncome = loose.reduce((s, c) => s + (c.payments ?? []).filter((p) => p.date.startsWith(month)).reduce((t, p) => t + p.amount, 0), 0)
    const looseOwed = loose.reduce((s, c) => s + c.remaining, 0)
    const income = active.reduce((s, b) => s + paidIn(b, month), 0) + looseIncome
    const events = active.filter((b) => b.date.startsWith(month))
    const expenses = events.reduce((s, b) => s + expensesOf(b), 0)
    const commissions = events.reduce((s, b) => s + (b.commission ?? 0), 0)
    const sold = events.reduce((s, b) => s + b.price, 0)
    const owed = active.reduce((s, b) => s + Math.max(0, b.price - (b.payments ?? []).reduce((t, p) => t + p.amount, 0)), 0) + looseOwed
    return { income, expenses, commissions, profit: income - expenses - commissions, sold, owed, events, looseIncome }
  }, [data, month, chargesApi.data])

  if (error) return <ErrorBox message={error.message} />
  if (!data || !report || !month) return <Loading />

  const [y, m] = month.split('-').map(Number)
  const label = new Intl.DateTimeFormat('es-MX', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, 15)))
  const shift = (d: number) => {
    const dt = new Date(Date.UTC(y, m - 1 + d, 1))
    setMonth(dt.toISOString().slice(0, 7))
  }

  return (
    <div>
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="eyebrow">Finanzas</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">Tu ganancia real</h1>
        </div>
        <div className="flex items-center gap-1 self-start rounded-full border border-line bg-paper p-1">
          <button onClick={() => shift(-1)} className="grid size-8 place-items-center rounded-full hover:bg-mist" aria-label="Mes anterior">
            <ChevronLeft className="size-4" />
          </button>
          <span className="min-w-36 text-center text-sm font-medium">{label.charAt(0).toUpperCase() + label.slice(1)}</span>
          <button onClick={() => shift(1)} className="grid size-8 place-items-center rounded-full hover:bg-mist" aria-label="Mes siguiente">
            <ChevronRight className="size-4" />
          </button>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="Ganancia real" value={money(report.profit)} dark hint="Cobrado − gastos − comisiones" />
        <Tile label="Cobrado en el mes" value={money(report.income)} hint={report.looseIncome ? `Incluye ${money(report.looseIncome)} de cobros sueltos` : 'Suma de abonos'} />
        <Tile label="Gastos de eventos" value={money(report.expenses + report.commissions)} hint={report.commissions ? `Incluye ${money(report.commissions)} de comisiones` : 'Segundo fotógrafo, álbum, etc.'} />
        <Tile label="Te deben (total)" value={money(report.owed)} hint="Saldo pendiente de todos tus clientes" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px]">
        <section className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <h2 className="font-semibold">Eventos del mes</h2>
            <span className="text-xs text-muted">Vendido {money(report.sold)}</span>
          </div>
          {report.events.length === 0 ? (
            <p className="px-5 py-12 text-center text-sm text-muted">No hay eventos este mes.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-xs text-muted">
                    <th className="px-5 py-2.5 font-medium">Evento</th>
                    <th className="px-3 py-2.5 text-right font-medium">Precio</th>
                    <th className="px-3 py-2.5 text-right font-medium">Gastos</th>
                    <th className="px-3 py-2.5 text-right font-medium">Ganancia</th>
                    <th className="px-5 py-2.5 text-right font-medium">Saldo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {report.events
                    .slice()
                    .sort((a, b) => a.date.localeCompare(b.date))
                    .map((b) => {
                      const exp = expensesOf(b) + (b.commission ?? 0)
                      const paid = (b.payments ?? []).reduce((s, p) => s + p.amount, 0)
                      return (
                        <tr key={b.id}>
                          <td className="px-5 py-3">
                            <p className="font-medium">{b.client.name}</p>
                            <p className="text-xs text-muted">
                              {formatDateShort(b.date)} · {b.packageName}
                              {b.planner ? ` · ${b.planner}` : ''}
                            </p>
                          </td>
                          <td className="px-3 py-3 text-right tabular-nums">{money(b.price)}</td>
                          <td className="px-3 py-3 text-right text-muted tabular-nums">{exp ? `−${money(exp)}` : '—'}</td>
                          <td className="px-3 py-3 text-right font-medium tabular-nums">{money(b.price - exp)}</td>
                          <td className={`px-5 py-3 text-right tabular-nums ${b.price - paid > 0 ? 'text-warn' : 'text-muted'}`}>
                            {b.price - paid > 0 ? money(b.price - paid) : 'Liquidado'}
                          </td>
                        </tr>
                      )
                    })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {profile.data && <PartnersCard profile={profile.data.profile} profit={report.profit} money={money} onSaved={profile.reload} />}
      </div>
    </div>
  )
}

function Tile({ label, value, hint, dark }: { label: string; value: string; hint?: string; dark?: boolean }) {
  return (
    <div className={`rounded-3xl p-5 ${dark ? 'bg-ink text-paper' : 'border border-line bg-paper'}`}>
      <p className={`text-xs ${dark ? 'text-paper/60' : 'text-muted'}`}>{label}</p>
      <p className="mt-5 text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl">{value}</p>
      {hint && <p className={`mt-1 text-[11px] ${dark ? 'text-paper/50' : 'text-subtle'}`}>{hint}</p>}
    </div>
  )
}

function PartnersCard({ profile, profit, money, onSaved }: { profile: PublicProfile; profit: number; money: (c: number) => string; onSaved: () => void }) {
  const [partners, setPartners] = useState<Partner[]>(profile.partners?.length ? profile.partners : [])
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const sum = partners.reduce((s, p) => s + (Number(p.percent) || 0), 0)

  async function save() {
    setSaving(true)
    setMsg(null)
    try {
      await api('/api/admin/profile', { method: 'PATCH', body: JSON.stringify({ ...profile, partners }) })
      setMsg('Guardado')
      onSaved()
    } catch (e) {
      setMsg((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="card self-start p-5">
      <h2 className="flex items-center gap-2 font-semibold">
        <Users className="size-4" /> Reparto entre socios
      </h2>
      <p className="mt-1 text-xs text-muted">Cuánto le toca a cada quien de la ganancia del mes.</p>
      <ul className="mt-4 space-y-2">
        {partners.map((p, i) => (
          <li key={i} className="flex items-center gap-2">
            <input className="input h-10 min-w-0 flex-1 text-sm" placeholder="Nombre" value={p.name} onChange={(e) => setPartners(partners.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
            <div className="flex h-10 w-20 items-center rounded-2xl border border-line px-2 focus-within:border-ink">
              <input
                className="min-w-0 flex-1 bg-transparent text-sm tabular-nums outline-none"
                inputMode="decimal"
                value={p.percent || ''}
                onChange={(e) => setPartners(partners.map((x, j) => (j === i ? { ...x, percent: Number(e.target.value.replace(/[^\d.]/g, '')) } : x)))}
              />
              <span className="text-xs text-muted">%</span>
            </div>
            <span className="w-20 text-right text-sm font-medium tabular-nums">{money(Math.round((profit * (Number(p.percent) || 0)) / 100))}</span>
            <button onClick={() => setPartners(partners.filter((_, j) => j !== i))} className="grid size-8 place-items-center rounded-full text-subtle hover:text-bad" aria-label="Quitar socio">
              <Trash2 className="size-3.5" />
            </button>
          </li>
        ))}
      </ul>
      {partners.length < 6 && (
        <button onClick={() => setPartners([...partners, { name: '', percent: partners.length ? 0 : 100 }])} className="btn btn-sm mt-2 text-muted hover:text-ink">
          <Plus className="size-4" /> Agregar socio
        </button>
      )}
      {partners.length > 0 && (
        <p className={`mt-2 text-xs ${sum > 100 ? 'text-bad' : 'text-muted'}`}>
          Suma {sum}%{sum < 100 && sum > 0 ? ` · ${100 - sum}% queda para el estudio` : ''}
        </p>
      )}
      <div className="mt-4 flex items-center gap-3">
        <button onClick={save} disabled={saving || sum > 100} className="btn-primary btn-sm">
          {saving ? <Loader2 className="size-4 animate-spin" /> : 'Guardar socios'}
        </button>
        {msg && <span className="text-xs text-muted">{msg}</span>}
      </div>
    </section>
  )
}
