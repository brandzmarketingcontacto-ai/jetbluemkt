import Link from 'next/link'
import { platform } from '@/lib/model'

/** Marca de Focuss: esquinas de enfoque de cámara con un punto al centro. */
export function FocusMark({ className = 'size-8', animated }: { className?: string; animated?: boolean }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="9" className="fill-ink" />
      <g className={`stroke-paper ${animated ? 'origin-center transition-transform duration-500 ease-(--ease-out-expo) group-hover:scale-[0.8]' : ''}`}>
        <path d="M8 12.5V8h4.5M19.5 8H24v4.5M24 19.5V24h-4.5M12.5 24H8v-4.5" fill="none" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <circle cx="16" cy="16" r="2.6" className="fill-paper" />
    </svg>
  )
}

export function Logo({ href = '/' }: { href?: string }) {
  return (
    <Link href={href} className="group inline-flex items-center gap-2.5" aria-label={platform.name}>
      <FocusMark animated />
      <span className="text-[19px] font-semibold tracking-[-0.04em] lowercase">{platform.name}</span>
    </Link>
  )
}
