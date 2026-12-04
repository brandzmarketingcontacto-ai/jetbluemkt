'use client'

import { motion } from 'motion/react'
import { Check, Play } from 'lucide-react'

const ease = [0.16, 1, 0.3, 1] as const

/** Composición tipo "app" que resume el producto: agenda + pago + galería. */
export function HeroVisual() {
  const days = Array.from({ length: 14 }, (_, i) => i + 8)
  return (
    <div className="relative mx-auto h-[440px] w-full max-w-[520px] sm:h-[500px]">
      {/* Tarjeta de agenda */}
      <motion.div
        initial={{ opacity: 0, y: 30, rotate: -4 }}
        animate={{ opacity: 1, y: 0, rotate: -4 }}
        transition={{ duration: 1, ease, delay: 0.2 }}
        className="absolute top-4 left-0 w-[72%] rounded-[28px] border border-line bg-paper p-5 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.25)]"
      >
        <div className="flex items-center justify-between">
          <p className="text-sm font-semibold">Diciembre</p>
          <span className="eyebrow">2026</span>
        </div>
        <div className="mt-4 grid grid-cols-7 gap-1.5">
          {days.map((d) => (
            <div
              key={d}
              className={`grid aspect-square place-items-center rounded-xl text-xs ${
                d === 12 ? 'bg-ink font-semibold text-paper' : d % 7 === 0 ? 'text-subtle line-through' : 'bg-mist'
              }`}
            >
              {d}
            </div>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap gap-1.5">
          {['10:00', '11:30', '14:00', '16:30'].map((t, i) => (
            <span
              key={t}
              className={`rounded-full border px-3 py-1.5 font-mono text-[11px] ${
                i === 2 ? 'border-ink bg-ink text-paper' : 'border-line'
              }`}
            >
              {t}
            </span>
          ))}
        </div>
      </motion.div>

      {/* Tarjeta de galería */}
      <motion.div
        initial={{ opacity: 0, y: 40, rotate: 5 }}
        animate={{ opacity: 1, y: 0, rotate: 3 }}
        transition={{ duration: 1.1, ease, delay: 0.4 }}
        className="absolute right-0 bottom-0 w-[70%] overflow-hidden rounded-[28px] bg-ink p-3 text-paper shadow-[0_40px_90px_-30px_rgba(0,0,0,0.5)]"
      >
        <div className="grid grid-cols-3 gap-1.5">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div
              key={i}
              className={`relative overflow-hidden rounded-2xl ${i === 0 ? 'col-span-2 row-span-2' : ''}`}
              style={{
                aspectRatio: i === 0 ? undefined : '1',
                background: `linear-gradient(${135 + i * 30}deg, #3a3a3a, #111 ${50 + i * 6}%, #5a5a5a)`,
              }}
            >
              {i === 3 && (
                <span className="absolute inset-0 grid place-items-center">
                  <span className="grid size-7 place-items-center rounded-full bg-paper/90 text-ink">
                    <Play className="size-3 fill-current" />
                  </span>
                </span>
              )}
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between px-2 pt-3 pb-1">
          <div>
            <p className="text-sm font-medium">Sesión editorial · Ana</p>
            <p className="text-xs text-paper/50">48 fotos · 3 videos</p>
          </div>
          <span className="rounded-full bg-paper px-3 py-1 text-xs font-medium text-ink">Abrir</span>
        </div>
      </motion.div>

      {/* Link personal */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8, ease, delay: 1.1 }}
        className="absolute -top-2 right-2 flex items-center gap-2 rounded-full bg-ink py-2 pr-4 pl-2 text-paper shadow-xl"
      >
        <span className="grid size-6 place-items-center rounded-full bg-paper text-[10px] font-bold text-ink">AR</span>
        <span className="font-mono text-xs">
          focuss.online/<span className="font-semibold">ana-foto</span>
        </span>
      </motion.div>

      {/* Pago confirmado */}
      <motion.div
        initial={{ opacity: 0, scale: 0.8 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.8, ease, delay: 0.9 }}
        className="absolute top-[46%] left-[8%] flex items-center gap-3 rounded-2xl border border-line bg-paper/90 py-2.5 pr-4 pl-2.5 shadow-xl backdrop-blur-xl"
      >
        <span className="grid size-8 place-items-center rounded-full bg-ink text-paper">
          <Check className="size-4" strokeWidth={3} />
        </span>
        <div className="leading-tight">
          <p className="text-[13px] font-semibold">Pago confirmado</p>
          <p className="text-[11px] text-muted">Anticipo · $96</p>
        </div>
      </motion.div>
    </div>
  )
}
