'use client'

import { useRouter } from 'next/navigation'
import { ArrowRight } from 'lucide-react'
import { useState } from 'react'
import { slugifyHandle } from '@/lib/model'

/** Campo "sesiones.site/[tu-nombre]" que lleva al registro con el link prellenado. */
export function ClaimHandle({ dark }: { dark?: boolean }) {
  const router = useRouter()
  const [value, setValue] = useState('')
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        router.push(`/registro${value ? `?h=${encodeURIComponent(value)}` : ''}`)
      }}
      className={`flex w-full max-w-md items-center gap-1 rounded-full border p-1.5 pl-5 transition focus-within:ring-4 ${
        dark ? 'border-paper/15 bg-paper/5 focus-within:ring-paper/10' : 'border-line bg-paper focus-within:border-ink focus-within:ring-ink/5'
      }`}
    >
      <span className={`shrink-0 font-mono text-sm ${dark ? 'text-paper/50' : 'text-muted'}`}>sesiones.site/</span>
      <input
        value={value}
        onChange={(e) => setValue(slugifyHandle(e.target.value))}
        placeholder="tu-nombre"
        aria-label="Tu link"
        className={`min-w-0 flex-1 bg-transparent font-mono text-sm outline-none ${dark ? 'placeholder:text-paper/30' : 'placeholder:text-subtle'}`}
      />
      <button className={`btn h-10 shrink-0 px-4 text-sm ${dark ? 'bg-paper text-ink hover:bg-paper/90' : 'bg-ink text-paper hover:bg-ink-soft'}`}>
        Crear <ArrowRight className="size-4" />
      </button>
    </form>
  )
}
