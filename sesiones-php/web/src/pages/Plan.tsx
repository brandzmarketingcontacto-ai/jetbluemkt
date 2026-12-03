import { Check, CreditCard, Loader2, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { ErrorBox, Loading } from '@/components/Status'
import { api, useApi, useTitle } from '@/lib/api'
import { formatDateLong } from '@/lib/dates'
import { hardNavigate } from '@/lib/nav'

type PlanOpt = { id: string; name: string; monthly: number; yearly: number; storageGb: number; badge?: string; highlight?: boolean; regularMonthly?: number; features: string[] }
type Data = {
  plan: { id: string; name: string; storageGb: number; until: string | null; daysLeft: number | null; trial: boolean; free?: boolean; endedFrom?: string | null }
  enabled: boolean
  plans: PlanOpt[]
  founderLeft: number
  subscription: { status: string | null; cycle: string; cancelAtPeriodEnd: boolean; renewsOn: string | null; planId: string } | null
  usageBytes: number
}

const mx = (n: number) => `$${n.toLocaleString('es-MX')}`
const STATUS: Record<string, string> = { active: 'Activa', trialing: 'En prueba', past_due: 'Pago pendiente', canceled: 'Cancelada', unpaid: 'Sin pagar', incomplete: 'Incompleta' }

/** Mi plan: suscribirse a Sesiones con tarjeta (Stripe de la plataforma). */
export function Plan() {
  useTitle('Mi plan')
  const [sp] = useSearchParams()
  const session = sp.get('session_id')
  const { data, error } = useApi<Data>(`/api/admin/billing${session ? `?session_id=${encodeURIComponent(session)}` : ''}`)
  const [cycle, setCycle] = useState<'monthly' | 'yearly'>('monthly')
  const [busy, setBusy] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)

  if (error) return <ErrorBox message={error.message} />
  if (!data) return <Loading />
  const sub = data.subscription
  const activeSub = sub && ['active', 'trialing', 'past_due'].includes(sub.status ?? '')
  const go = async (path: string, body: object, id: string) => {
    setBusy(id)
    setErr(null)
    try {
      const { url } = await api<{ url: string }>(path, { method: 'POST', body: JSON.stringify(body) })
      hardNavigate(url)
    } catch (e) {
      setErr((e as Error).message)
      setBusy(null)
    }
  }

  return (
    <div>
      <p className="eyebrow">Mi plan</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">Tu suscripción</h1>

      {session && activeSub && (
        <p className="mt-5 flex items-center gap-2 rounded-3xl bg-ok/10 p-4 text-sm font-medium text-ok">
          <Check className="size-4" /> ¡Listo! Tu plan {data.plan.name} está activo.
        </p>
      )}

      <div className="card mt-6 flex flex-col gap-5 p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs text-muted">Plan actual</p>
          <p className="mt-1 text-2xl font-semibold tracking-tight">{data.plan.name}</p>
          <p className="mt-1 text-sm text-muted">
            {activeSub
              ? sub!.cancelAtPeriodEnd
                ? `Cancelada: termina el ${formatDateLong(sub!.renewsOn!).toLowerCase()}`
                : `${STATUS[sub!.status ?? ''] ?? ''} · ${sub!.cycle === 'yearly' ? 'anual' : 'mensual'} · se renueva sola${sub!.renewsOn ? ` antes del ${formatDateLong(sub!.renewsOn).toLowerCase()}` : ''}`
              : data.plan.trial
                ? `Prueba gratis · te quedan ${data.plan.daysLeft} días`
                : data.plan.free
                  ? `${data.plan.endedFrom ? `Tu ${data.plan.endedFrom === 'Prueba gratis' ? 'prueba' : 'plan'} terminó. ` : ''}1 galería activa y ${data.plan.storageGb} GB`
                  : data.plan.until
                    ? `Vigente hasta el ${formatDateLong(data.plan.until).toLowerCase()}`
                    : 'Plan activo'}
          </p>
          {sub?.status === 'past_due' && <p className="mt-2 text-sm font-medium text-warn">No pudimos cobrar tu tarjeta. Actualízala para no perder tu plan.</p>}
        </div>
        {activeSub && (
          <button onClick={() => go('/api/admin/billing/portal', {}, 'portal')} className="btn-ghost self-start" disabled={busy !== null}>
            {busy === 'portal' ? <Loader2 className="size-4 animate-spin" /> : <CreditCard className="size-4" />} Administrar suscripción
          </button>
        )}
      </div>

      {err && <p className="mt-4 text-sm text-bad">{err}</p>}

      {!activeSub && (
        <>
          <div className="mt-10 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-xl font-semibold tracking-tight">Elige tu plan</h2>
              <p className="text-sm text-muted">
                {data.plan.trial && (data.plan.daysLeft ?? 0) >= 3 ? 'No pierdes tus días de prueba: el primer cobro es cuando termina. ' : ''}Cancela cuando quieras.
              </p>
            </div>
            <div className="flex rounded-full border border-line bg-paper p-1 text-sm">
              {(['monthly', 'yearly'] as const).map((c) => (
                <button key={c} onClick={() => setCycle(c)} className={`h-8 rounded-full px-4 font-medium transition ${cycle === c ? 'bg-ink text-paper' : 'text-muted'}`}>
                  {c === 'monthly' ? 'Mensual' : 'Anual · 2 meses gratis'}
                </button>
              ))}
            </div>
          </div>

          {!data.enabled && (
            <p className="mt-5 rounded-3xl border border-line bg-mist/60 p-4 text-sm text-muted">Muy pronto podrás pagar con tarjeta desde aquí. Mientras tanto, escríbenos y activamos tu plan.</p>
          )}

          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {data.plans.map((p) => {
              const soldOut = p.id === 'fundador' && data.founderLeft <= 0
              const price = cycle === 'monthly' ? p.monthly : p.yearly
              return (
                <div key={p.id} className={`flex flex-col rounded-3xl p-6 ${p.highlight ? 'bg-ink text-paper' : 'card'}`}>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-lg font-semibold">{p.name}</p>
                    {p.id === 'fundador' ? (
                      <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${p.highlight ? 'bg-paper/10' : 'bg-mist'}`}>
                        {soldOut ? 'Agotado' : `Quedan ${data.founderLeft}`}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-4">
                    <span className="text-4xl font-semibold tracking-tight">{mx(price)}</span>
                    <span className={`ml-1 text-sm ${p.highlight ? 'text-paper/60' : 'text-muted'}`}>MXN/{cycle === 'monthly' ? 'mes' : 'año'}</span>
                  </p>
                  <p className={`text-xs ${p.highlight ? 'text-paper/60' : 'text-muted'}`}>{p.storageGb >= 1000 ? `${p.storageGb / 1000} TB` : `${p.storageGb} GB`} de galerías</p>
                  <ul className="mt-5 flex-1 space-y-2 text-sm">
                    {p.features.slice(0, 5).map((f) => (
                      <li key={f} className="flex gap-2">
                        <Check className="mt-0.5 size-4 shrink-0" /> {f}
                      </li>
                    ))}
                  </ul>
                  <button
                    disabled={!data.enabled || soldOut || busy !== null}
                    onClick={() => go('/api/admin/billing/checkout', { plan: p.id, cycle }, p.id)}
                    className={`btn mt-6 h-12 w-full disabled:opacity-40 ${p.highlight ? 'bg-paper text-ink hover:bg-paper/90' : 'bg-ink text-paper hover:bg-ink-soft'}`}
                  >
                    {busy === p.id ? <Loader2 className="size-4 animate-spin" /> : <><Sparkles className="size-4" /> Suscribirme</>}
                  </button>
                </div>
              )
            })}
          </div>
          <p className="mt-4 text-xs text-muted">Pago seguro con tarjeta a través de Stripe. Precios en pesos mexicanos.</p>
        </>
      )}
    </div>
  )
}
