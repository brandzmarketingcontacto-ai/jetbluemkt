'use client'

import Link from 'next/link'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowUpRight, Check, Clock } from 'lucide-react'
import { useState } from 'react'
import { formatDuration, formatMoney, services, studio } from '@/lib/studio'

export function Pricing() {
  const [active, setActive] = useState(services[0].id)
  const service = services.find((s) => s.id === active)!

  return (
    <div>
      <div className="inline-flex rounded-full border border-line bg-mist p-1">
        {services.map((s) => (
          <button
            key={s.id}
            onClick={() => setActive(s.id)}
            className={`relative h-10 rounded-full px-5 text-sm font-medium transition-colors ${
              active === s.id ? 'text-paper' : 'text-muted hover:text-ink'
            }`}
          >
            {active === s.id && (
              <motion.span
                layoutId="pricing-pill"
                className="absolute inset-0 rounded-full bg-ink"
                transition={{ type: 'spring', bounce: 0.18, duration: 0.6 }}
              />
            )}
            <span className="relative">{s.name}</span>
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={service.id}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="mt-8 grid gap-4 md:grid-cols-3"
        >
          {service.packages.map((p) => (
            <div
              key={p.id}
              className={`group relative flex flex-col rounded-3xl p-7 transition-all duration-500 ${
                p.popular ? 'bg-ink text-paper' : 'border border-line bg-paper hover:border-ink'
              }`}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-semibold">{p.name}</h3>
                {p.popular && (
                  <span className="rounded-full bg-paper/10 px-3 py-1 text-[11px] font-medium">Más elegido</span>
                )}
              </div>
              <p className="mt-6 text-4xl font-semibold tracking-tight">{formatMoney(p.price)}</p>
              <p className={`mt-2 flex items-center gap-1.5 text-sm ${p.popular ? 'text-paper/60' : 'text-muted'}`}>
                <Clock className="size-3.5" /> {formatDuration(p.durationMin)} · anticipo {studio.depositPercent}%
              </p>
              <ul className="mt-6 space-y-2.5 text-sm">
                {p.features.map((f) => (
                  <li key={f} className="flex items-start gap-2.5">
                    <Check className={`mt-0.5 size-4 shrink-0 ${p.popular ? 'text-paper' : 'text-ink'}`} />
                    <span className={p.popular ? 'text-paper/85' : 'text-ink-soft'}>{f}</span>
                  </li>
                ))}
              </ul>
              <Link
                href={`/reservar?paquete=${p.id}`}
                className={`btn mt-8 w-full ${
                  p.popular ? 'bg-paper text-ink hover:bg-paper/90' : 'bg-mist text-ink group-hover:bg-ink group-hover:text-paper'
                }`}
              >
                Reservar {p.name} <ArrowUpRight className="size-4" />
              </Link>
            </div>
          ))}
        </motion.div>
      </AnimatePresence>
    </div>
  )
}
