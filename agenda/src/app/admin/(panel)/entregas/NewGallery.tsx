'use client'

import { useRouter } from 'next/navigation'
import { AnimatePresence, motion } from 'motion/react'
import { Loader2, Plus, X } from 'lucide-react'
import { useState } from 'react'

export function NewGallery() {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ title: '', clientName: '', clientEmail: '' })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    const res = await fetch('/api/admin/galleries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    })
    const data = await res.json()
    if (res.ok) router.push(`/admin/entregas/${data.id}`)
    else {
      setError(data.error ?? 'Error')
      setLoading(false)
    }
  }

  return (
    <>
      <button onClick={() => setOpen(true)} className="btn-primary self-start">
        <Plus className="size-4" /> Nueva entrega
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            className="fixed inset-0 z-50 grid place-items-end bg-ink/30 p-3 backdrop-blur-sm sm:place-items-center"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setOpen(false)}
          >
            <motion.form
              onSubmit={submit}
              onClick={(e) => e.stopPropagation()}
              initial={{ y: 40, opacity: 0, scale: 0.98 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: 20, opacity: 0 }}
              transition={{ type: 'spring', bounce: 0.15, duration: 0.5 }}
              className="w-full max-w-md rounded-[28px] bg-paper p-6 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-semibold tracking-tight">Nueva entrega</h2>
                <button type="button" onClick={() => setOpen(false)} className="grid size-9 place-items-center rounded-full hover:bg-mist" aria-label="Cerrar">
                  <X className="size-4" />
                </button>
              </div>
              <div className="mt-5 space-y-4">
                <div>
                  <label className="label">Título</label>
                  <input className="input" autoFocus placeholder="Boda Ana & Luis" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
                </div>
                <div>
                  <label className="label">Cliente</label>
                  <input className="input" placeholder="Ana Rodríguez" value={form.clientName} onChange={(e) => setForm({ ...form, clientName: e.target.value })} />
                </div>
                <div>
                  <label className="label">Correo <span className="text-subtle">(opcional)</span></label>
                  <input className="input" type="email" placeholder="ana@correo.com" value={form.clientEmail} onChange={(e) => setForm({ ...form, clientEmail: e.target.value })} />
                </div>
              </div>
              {error && <p className="mt-3 text-sm text-bad">{error}</p>}
              <button className="btn-primary mt-6 h-12 w-full" disabled={!form.title || !form.clientName || loading}>
                {loading ? <Loader2 className="size-4 animate-spin" /> : 'Crear y subir archivos'}
              </button>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
