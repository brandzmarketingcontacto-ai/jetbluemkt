import Link from 'next/link'
import { motion } from 'motion/react'
import { Check } from 'lucide-react'
import { useState } from 'react'
import { useApi } from '@/lib/api'

export type Plan = {
  id: string
  name: string
  monthly: number
  yearly: number
  storageGb: number
  features: string[]
  badge?: string
  highlight?: boolean
  regularMonthly?: number
  regularYearly?: number
}

const mxn = (n: number) => `$${n.toLocaleString('es-MX')}`

/** Precios de la plataforma (se leen de /api/plans, editables en api/config.php). */
export function PricingPlans() {
  const { data } = useApi<{ plans: Plan[] }>('/api/plans')
  const [yearly, setYearly] = useState(false)
  const plans = data?.plans ?? []

  return (
    <div>
      <div className="inline-flex rounded-full border border-line bg-paper p-1">
        {[false, true].map((y) => (
          <button
            key={String(y)}
            onClick={() => setYearly(y)}
            className={`relative h-10 rounded-full px-5 text-sm font-medium transition-colors ${yearly === y ? 'text-paper' : 'text-muted hover:text-ink'}`}
          >
            {yearly === y && <motion.span layoutId="billing" className="absolute inset-0 rounded-full bg-ink" transition={{ type: 'spring', bounce: 0.15, duration: 0.5 }} />}
            <span className="relative">{y ? 'Anual · 2 meses gratis' : 'Mensual'}</span>
          </button>
        ))}
      </div>

      <div className={`mt-8 grid gap-4 md:grid-cols-2 ${plans.length >= 4 ? 'xl:grid-cols-4' : 'lg:grid-cols-3'}`}>
        {plans.length === 0 &&
          Array.from({ length: 3 }, (_, i) => <div key={i} className="skeleton h-96 rounded-3xl" />)}
        {plans.map((p) => (
          <div key={p.id} className={`flex flex-col rounded-3xl p-7 ${p.highlight ? 'bg-ink text-paper' : 'border border-line bg-paper'}`}>
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-lg font-semibold">{p.name}</h3>
              {p.badge && <span className={`rounded-full px-3 py-1 text-[11px] font-medium ${p.highlight ? 'bg-paper/10' : 'bg-mist'}`}>{p.badge}</span>}
            </div>
            <p className="mt-6 flex items-baseline gap-1.5">
              <span className="text-4xl font-semibold tracking-tight tabular-nums">{mxn(yearly ? p.yearly : p.monthly)}</span>
              <span className={`text-sm ${p.highlight ? 'text-paper/60' : 'text-muted'}`}>MXN / {yearly ? 'año' : 'mes'}</span>
            </p>
            <p className={`mt-1 text-sm ${p.highlight ? 'text-paper/60' : 'text-muted'}`}>
              {p.monthly === 0
                ? 'Para siempre'
                : yearly
                  ? `Equivale a ${mxn(Math.round(p.yearly / 12))} al mes`
                  : `O ${mxn(p.yearly)} al año (2 meses gratis)`}
            </p>
            {p.regularMonthly && (
              <p className={`mt-1 text-xs ${p.highlight ? 'text-paper/50' : 'text-subtle'}`}>
                Precio normal: <span className="line-through">{mxn(yearly ? (p.regularYearly ?? 0) : p.regularMonthly)}</span>
              </p>
            )}
            <ul className="mt-6 flex-1 space-y-2.5 text-sm">
              {p.features.map((f) => (
                <li key={f} className="flex items-start gap-2.5">
                  <Check className="mt-0.5 size-4 shrink-0" />
                  <span className={p.highlight ? 'text-paper/85' : 'text-ink-soft'}>{f}</span>
                </li>
              ))}
            </ul>
            <Link href="/registro" className={`btn mt-8 w-full ${p.highlight ? 'bg-paper text-ink hover:bg-paper/90' : 'bg-ink text-paper hover:bg-ink-soft'}`}>
              {p.monthly === 0 ? 'Empezar gratis' : 'Probar 14 días gratis'}
            </Link>
          </div>
        ))}
      </div>
      <p className="mt-5 text-sm text-muted">Cada cuenta nueva tiene 14 días con todo incluido. Si no eliges plan, se queda en Gratis. Precios en pesos mexicanos.</p>
    </div>
  )
}
