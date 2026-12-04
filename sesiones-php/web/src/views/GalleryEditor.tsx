
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { siteOrigin } from '@/lib/nav'
import { AnimatePresence, motion } from 'motion/react'
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  CloudUpload,
  FileIcon,
  Loader2,
  Lock,
  LockOpen,
  Heart,
  Mail,
  Play,
  Star,
  Trash2,
  TriangleAlert,
} from 'lucide-react'
import { useCallback, useMemo, useRef, useState } from 'react'
import type { FileItem, Gallery } from '@/lib/types'
import { analyze, formatBytes, formatClock, putWithProgress } from '@/lib/media'
import { CopyLink } from './CopyLink'

export type EditorFile = FileItem & { thumbUrl: string | null }
type GalleryMeta = Omit<Gallery, 'files' | 'pinHash'> & { hasPin: boolean }

type Upload = {
  localId: string
  name: string
  size: number
  preview?: string
  progress: number
  status: 'queued' | 'processing' | 'uploading' | 'error'
  error?: string
}

const CONCURRENCY = 3

export function GalleryEditor({
  gallery,
  initialFiles,
  bookingLabel,
}: {
  gallery: GalleryMeta
  initialFiles: EditorFile[]
  bookingLabel: string | null
}) {
  const router = useRouter()
  const [files, setFiles] = useState(initialFiles)
  const [uploads, setUploads] = useState<Upload[]>([])
  const [dragging, setDragging] = useState(false)
  const [meta, setMeta] = useState({
    title: gallery.title,
    clientName: gallery.clientName,
    clientEmail: gallery.clientEmail ?? '',
    message: gallery.message ?? '',
    published: gallery.published,
    allowDownload: gallery.allowDownload,
  })
  const [coverId, setCoverId] = useState(gallery.coverId)
  const [hasPin, setHasPin] = useState(gallery.hasPin)
  const [pin, setPin] = useState('')
  const [saving, setSaving] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const registerChain = useRef(Promise.resolve())

  const favorites = useMemo(() => new Set(gallery.favorites ?? []), [gallery.favorites])
  const [onlyFavs, setOnlyFavs] = useState(false)
  const shown = onlyFavs ? files.filter((f) => favorites.has(f.id)) : files

  const totals = useMemo(
    () => ({
      photos: files.filter((f) => f.type === 'image').length,
      videos: files.filter((f) => f.type === 'video').length,
      size: files.reduce((s, f) => s + f.size, 0),
    }),
    [files],
  )

  async function patch(body: Record<string, unknown>) {
    const res = await fetch(`/api/admin/galleries/${gallery.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (!res.ok) throw new Error((await res.json()).error ?? 'Error al guardar')
  }

  async function saveMeta(extra: Record<string, unknown> = {}) {
    setSaving('saving')
    setError(null)
    try {
      await patch({ ...meta, ...extra })
      setSaving('saved')
      setTimeout(() => setSaving('idle'), 1500)
    } catch (e) {
      setError((e as Error).message)
      setSaving('idle')
    }
  }

  const setUpload = (localId: string, data: Partial<Upload>) =>
    setUploads((u) => u.map((x) => (x.localId === localId ? { ...x, ...data } : x)))

  const uploadOne = useCallback(
    async (file: File, localId: string) => {
      try {
        setUpload(localId, { status: 'processing' })
        const info = await analyze(file)
        const preview = info.thumb ? URL.createObjectURL(info.thumb) : undefined
        setUpload(localId, { status: 'uploading', preview })

        const mime = file.type || 'application/octet-stream'
        const res = await fetch(`/api/admin/galleries/${gallery.id}/upload`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: file.name, mime, size: file.size, withThumb: !!info.thumb, withLarge: !!info.large }),
        })
        if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? 'No se pudo preparar la subida')
        const signed: { fileId: string; key: string; uploadUrl: string; thumbKey?: string; thumbUploadUrl?: string; largeKey?: string; largeUploadUrl?: string } = await res.json()

        if (info.thumb && signed.thumbUploadUrl) await putWithProgress(signed.thumbUploadUrl, info.thumb, 'image/webp')
        if (info.large && signed.largeUploadUrl) await putWithProgress(signed.largeUploadUrl, info.large, 'image/webp')
        await putWithProgress(signed.uploadUrl, file, mime, (p) => setUpload(localId, { progress: p }))

        const item = {
          id: signed.fileId,
          key: signed.key,
          thumbKey: signed.thumbKey,
          largeKey: info.large ? signed.largeKey : undefined,
          name: file.name,
          type: info.type,
          mime,
          size: file.size,
          width: info.width,
          height: info.height,
          duration: info.duration,
        }
        // Registrar en serie para no pisar el JSON de la entrega.
        const task = registerChain.current.then(async () => {
          const r = await fetch(`/api/admin/galleries/${gallery.id}/files`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ files: [item] }),
          })
          if (!r.ok) throw new Error('No se pudo registrar')
          const { files: added } = (await r.json()) as { files: FileItem[] }
          setFiles((f) => [...f, ...added.map((a) => ({ ...a, thumbUrl: preview ?? null }))])
          setCoverId((c) => c ?? (info.type === 'image' ? signed.fileId : c))
          setUploads((u) => u.filter((x) => x.localId !== localId))
        })
        registerChain.current = task.catch(() => undefined)
        await task
      } catch (e) {
        setUpload(localId, { status: 'error', error: (e as Error).message })
      }
    },
    [gallery.id],
  )

  function enqueue(list: FileList | File[]) {
    const items = [...list].map((file) => ({ file, localId: crypto.randomUUID() }))
    if (!items.length) return
    setUploads((u) => [
      ...u,
      ...items.map(({ file, localId }) => ({ localId, name: file.name, size: file.size, progress: 0, status: 'queued' as const })),
    ])
    let cursor = 0
    const worker = async () => {
      while (cursor < items.length) {
        const { file, localId } = items[cursor++]
        await uploadOne(file, localId)
      }
    }
    for (let i = 0; i < Math.min(CONCURRENCY, items.length); i++) void worker()
  }

  async function removeFile(f: EditorFile) {
    if (!confirm(`¿Eliminar "${f.name}"? Se borrará del bucket.`)) return
    setFiles((all) => all.filter((x) => x.id !== f.id))
    await fetch(`/api/admin/galleries/${gallery.id}/files?fileId=${f.id}`, { method: 'DELETE' })
    if (coverId === f.id) setCoverId(files.find((x) => x.id !== f.id && x.type === 'image')?.id)
  }

  async function makeCover(f: EditorFile) {
    setCoverId(f.id)
    await patch({ coverId: f.id }).catch(() => null)
  }

  async function deleteGallery() {
    if (!confirm('¿Eliminar esta entrega y todos sus archivos? No se puede deshacer.')) return
    await fetch(`/api/admin/galleries/${gallery.id}`, { method: 'DELETE' })
    router.push('/admin/entregas')
    router.refresh()
  }

  async function savePin(value: string | null) {
    try {
      await patch({ pin: value })
      setHasPin(!!value)
      setPin('')
    } catch (e) {
      setError((e as Error).message)
    }
  }

  const activeUploads = uploads.filter((u) => u.status !== 'error').length

  return (
    <div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <Link href="/admin/entregas" className="grid size-10 shrink-0 place-items-center rounded-full border border-line bg-paper hover:border-ink" aria-label="Volver">
            <ArrowLeft className="size-4" />
          </Link>
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-semibold tracking-tight">{meta.title}</h1>
            <p className="truncate text-sm text-muted">
              {meta.clientName} · {totals.photos} fotos · {totals.videos} videos · {formatBytes(totals.size)}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 gap-2">
          <a href={`/g/${gallery.slug}`} target="_blank" rel="noreferrer" className="btn-ghost btn-sm">
            Ver como cliente <ArrowUpRight className="size-3.5" />
          </a>
          <CopyLink path={`/g/${gallery.short ?? gallery.slug}`} />
        </div>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="min-w-0">
          {/* Zona de carga */}
          <div
            onDragOver={(e) => {
              e.preventDefault()
              setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDragging(false)
              enqueue(e.dataTransfer.files)
            }}
            onClick={() => inputRef.current?.click()}
            className={`group grid cursor-pointer place-items-center rounded-3xl border-2 border-dashed px-6 py-12 text-center transition-all ${
              dragging ? 'scale-[1.01] border-ink bg-paper' : 'border-line bg-paper/60 hover:border-ink/40 hover:bg-paper'
            }`}
          >
            <input ref={inputRef} type="file" multiple hidden onChange={(e) => e.target.files && enqueue(e.target.files)} accept="image/*,video/*,.heic,.pdf,.zip" />
            <span className={`grid size-14 place-items-center rounded-2xl transition ${dragging ? 'bg-ink text-paper' : 'bg-mist group-hover:bg-ink group-hover:text-paper'}`}>
              <CloudUpload className="size-6" />
            </span>
            <p className="mt-4 font-medium">Arrastra fotos y videos aquí</p>
            <p className="mt-1 text-sm text-muted">o haz clic para elegir · se suben directo a tu bucket</p>
          </div>

          {/* Subidas en curso */}
          <AnimatePresence>
            {uploads.length > 0 && (
              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                <div className="card mt-4 p-4">
                  <p className="mb-3 flex items-center gap-2 text-sm font-medium">
                    {activeUploads > 0 && <Loader2 className="size-4 animate-spin" />}
                    {activeUploads > 0 ? `Subiendo ${activeUploads} archivo${activeUploads > 1 ? 's' : ''}` : 'Algunas subidas fallaron'}
                  </p>
                  <ul className="max-h-64 space-y-2 overflow-y-auto">
                    {uploads.map((u) => (
                      <li key={u.localId} className="flex items-center gap-3">
                        <span className="size-10 shrink-0 overflow-hidden rounded-lg bg-mist">
                          {u.preview && <img src={u.preview} alt="" className="size-full object-cover" />}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm">{u.name}</p>
                          {u.status === 'error' ? (
                            <p className="flex items-center gap-1 text-xs text-bad"><TriangleAlert className="size-3" /> {u.error}</p>
                          ) : (
                            <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-fog">
                              <motion.div className="h-full bg-ink" animate={{ width: `${Math.max(u.status === 'processing' ? 3 : 0, u.progress * 100)}%` }} />
                            </div>
                          )}
                        </div>
                        <span className="w-16 text-right font-mono text-xs text-muted">
                          {u.status === 'queued' ? 'en cola' : u.status === 'processing' ? 'prep…' : u.status === 'error' ? '' : `${Math.round(u.progress * 100)}%`}
                        </span>
                        {u.status === 'error' && (
                          <button onClick={() => setUploads((all) => all.filter((x) => x.localId !== u.localId))} className="text-xs text-muted hover:text-ink">
                            Quitar
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Favoritas elegidas por el cliente */}
          {favorites.size > 0 && (
            <div className="mt-6 flex items-center justify-between gap-3 rounded-2xl border border-line bg-paper px-4 py-3">
              <p className="flex items-center gap-2 text-sm">
                <Heart className="size-4 fill-current" />
                <span><span className="font-semibold">{favorites.size}</span> favoritas elegidas por el cliente</span>
              </p>
              <button onClick={() => setOnlyFavs((v) => !v)} className={`btn btn-sm h-8 ${onlyFavs ? 'bg-ink text-paper' : 'border border-line hover:border-ink'}`}>
                {onlyFavs ? 'Ver todas' : 'Ver solo favoritas'}
              </button>
            </div>
          )}

          {/* Archivos */}
          {files.length > 0 && (
            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
              <AnimatePresence>
                {shown.map((f) => (
                  <motion.div
                    key={f.id}
                    layout
                    initial={{ opacity: 0, scale: 0.94 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    className="on-photo group relative aspect-square overflow-hidden rounded-2xl bg-fog"
                  >
                    {f.thumbUrl ? (
                      <img src={f.thumbUrl} alt={f.name} loading="lazy" className="size-full object-cover" />
                    ) : (
                      <span className="grid size-full place-items-center p-3 text-center text-xs text-muted">
                        <span>
                          <FileIcon className="mx-auto mb-2 size-6" />
                          {f.name}
                        </span>
                      </span>
                    )}
                    {f.type === 'video' && (
                      <span className="absolute bottom-2 left-2 flex items-center gap-1 rounded-full bg-ink/70 px-2 py-0.5 text-[11px] font-medium text-paper backdrop-blur">
                        <Play className="size-2.5 fill-current" /> {formatClock(f.duration)}
                      </span>
                    )}
                    {favorites.has(f.id) && (
                      <span className="absolute top-2 right-2 grid size-7 place-items-center rounded-full bg-paper shadow group-hover:opacity-0" title="Favorita del cliente">
                        <Heart className="size-3.5 fill-current" />
                      </span>
                    )}
                    {coverId === f.id && (
                      <span className="absolute top-2 left-2 flex items-center gap-1 rounded-full bg-paper px-2 py-0.5 text-[11px] font-medium shadow">
                        <Star className="size-3 fill-current" /> Portada
                      </span>
                    )}
                    <div className="absolute inset-0 flex flex-col justify-between bg-gradient-to-t from-ink/70 via-transparent to-transparent p-2 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
                      <div className="flex justify-end gap-1">
                        {f.type === 'image' && coverId !== f.id && (
                          <button onClick={() => makeCover(f)} className="grid size-8 place-items-center rounded-full bg-paper/90 backdrop-blur hover:bg-paper" title="Usar como portada" aria-label="Usar como portada">
                            <Star className="size-3.5" />
                          </button>
                        )}
                        <button onClick={() => removeFile(f)} className="grid size-8 place-items-center rounded-full bg-paper/90 text-bad backdrop-blur hover:bg-paper" title="Eliminar" aria-label="Eliminar">
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                      <p className="truncate px-1 text-[11px] text-paper">
                        {f.name} · {formatBytes(f.size)}
                      </p>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          )}
        </div>

        {/* Ajustes */}
        <aside className="space-y-4">
          <div className="card p-5">
            <p className="text-sm font-semibold">Link de entrega</p>
            <div className="mt-3 flex items-center gap-2 rounded-2xl bg-mist p-1.5 pl-4">
              <code className="min-w-0 flex-1 truncate font-mono text-xs text-muted">{siteOrigin().replace(/^https?:\/\//, "")}/g/{gallery.short ?? gallery.slug}</code>
              <CopyLink path={`/g/${gallery.short ?? gallery.slug}`} compact />
            </div>
            <EmailGallery galleryId={gallery.id} defaultEmail={meta.clientEmail} />
            <Toggle
              label="Publicada"
              hint="Si se desactiva, el link deja de funcionar."
              checked={meta.published}
              onChange={(v) => {
                setMeta({ ...meta, published: v })
                void saveMeta({ published: v })
              }}
            />
            <Toggle
              label="Permitir descargas"
              hint="El cliente puede descargar archivos originales."
              checked={meta.allowDownload}
              onChange={(v) => {
                setMeta({ ...meta, allowDownload: v })
                void saveMeta({ allowDownload: v })
              }}
            />
            <SalesSettings gallery={gallery} favorites={favorites.size} onSave={patch} />
            <div className="mt-4 border-t border-line pt-4">
              <p className="flex items-center gap-2 text-sm font-medium">
                {hasPin ? <Lock className="size-4" /> : <LockOpen className="size-4 text-muted" />}
                {hasPin ? 'Protegida con PIN' : 'Sin PIN'}
              </p>
              <div className="mt-3 flex gap-2">
                <input
                  className="input h-10 font-mono text-sm"
                  inputMode="numeric"
                  maxLength={8}
                  placeholder={hasPin ? 'Nuevo PIN' : 'PIN 4–8 dígitos'}
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                />
                <button className="btn-primary btn-sm h-10" disabled={pin.length < 4} onClick={() => savePin(pin)}>
                  Fijar
                </button>
              </div>
              {hasPin && (
                <button onClick={() => savePin(null)} className="mt-2 text-xs text-muted underline-offset-2 hover:text-ink hover:underline">
                  Quitar PIN
                </button>
              )}
            </div>
          </div>

          <form
            className="card space-y-4 p-5"
            onSubmit={(e) => {
              e.preventDefault()
              void saveMeta()
            }}
          >
            <p className="text-sm font-semibold">Detalles</p>
            {bookingLabel && <p className="rounded-xl bg-mist px-3 py-2 text-xs text-muted">Reserva: {bookingLabel}</p>}
            <div>
              <label className="label">Título</label>
              <input className="input h-11 text-sm" value={meta.title} onChange={(e) => setMeta({ ...meta, title: e.target.value })} />
            </div>
            <div>
              <label className="label">Cliente</label>
              <input className="input h-11 text-sm" value={meta.clientName} onChange={(e) => setMeta({ ...meta, clientName: e.target.value })} />
            </div>
            <div>
              <label className="label">Correo</label>
              <input className="input h-11 text-sm" type="email" value={meta.clientEmail} onChange={(e) => setMeta({ ...meta, clientEmail: e.target.value })} />
            </div>
            <div>
              <label className="label">Mensaje para el cliente</label>
              <textarea
                rows={3}
                className="input h-auto resize-none py-3 text-sm"
                placeholder="¡Gracias por confiar en nosotros! Aquí están tus fotos…"
                value={meta.message}
                onChange={(e) => setMeta({ ...meta, message: e.target.value })}
              />
            </div>
            {error && <p className="text-sm text-bad">{error}</p>}
            <button className="btn-primary w-full" disabled={saving === 'saving'}>
              {saving === 'saving' ? <Loader2 className="size-4 animate-spin" /> : saving === 'saved' ? <Check className="size-4" /> : null}
              {saving === 'saved' ? 'Guardado' : 'Guardar cambios'}
            </button>
          </form>

          <button onClick={deleteGallery} className="btn w-full text-bad hover:bg-bad/5">
            <Trash2 className="size-4" /> Eliminar entrega
          </button>
        </aside>
      </div>
    </div>
  )
}

function EmailGallery({ galleryId, defaultEmail }: { galleryId: string; defaultEmail: string }) {
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle')
  const [error, setError] = useState<string | null>(null)
  return (
    <div className="mt-2">
      <button
        type="button"
        disabled={state === 'sending'}
        onClick={async () => {
          setState('sending')
          setError(null)
          const r = await fetch(`/api/admin/galleries/${galleryId}/email`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: defaultEmail }) })
          const out = await r.json()
          if (!r.ok) {
            setError(out.error ?? 'No se pudo enviar')
            setState('idle')
          } else setState('sent')
        }}
        className="btn-ghost btn-sm h-8 w-full"
      >
        {state === 'sending' ? <Loader2 className="size-3.5 animate-spin" /> : state === 'sent' ? <Check className="size-3.5" /> : <Mail className="size-3.5" />}
        {state === 'sent' ? 'Enviada por correo' : 'Enviar por correo al cliente'}
      </button>
      {error && <p className="mt-1 text-xs text-bad">{error}</p>}
    </div>
  )
}

function SalesSettings({ gallery, favorites, onSave }: { gallery: GalleryMeta; favorites: number; onSave: (b: Record<string, unknown>) => Promise<void> }) {
  const [lock, setLock] = useState(!!gallery.lockUntilPaid)
  const [featured, setFeatured] = useState(!!gallery.featured)
  const [included, setIncluded] = useState(gallery.includedPhotos != null ? String(gallery.includedPhotos) : '')
  const [price, setPrice] = useState(gallery.extraPrice ? String(gallery.extraPrice / 100) : '')
  const [saved, setSaved] = useState(false)
  const linked = !!gallery.bookingId
  const extra = included !== '' ? Math.max(0, favorites - Number(included)) : 0
  return (
    <div className="mt-4 border-t border-line pt-4">
      <p className="text-sm font-medium">Cobro</p>
      <Toggle
        label="Bloquear hasta que liquide"
        hint={linked ? 'Marca de agua y sin descargas mientras haya saldo pendiente.' : 'Disponible en entregas creadas desde una reserva.'}
        checked={lock && linked}
        onChange={(v) => {
          if (!linked) return
          setLock(v)
          void onSave({ lockUntilPaid: v })
        }}
      />
      <Toggle
        label="Mostrar en mi tarjeta (portafolio)"
        hint="Las fotos de esta galería aparecen en tu página pública. Pide permiso a tu cliente."
        checked={featured}
        onChange={(v) => {
          setFeatured(v)
          void onSave({ featured: v })
        }}
      />
      <div className="mt-4 grid grid-cols-2 gap-2">
        <div>
          <label className="label" htmlFor="g-included">Fotos incluidas</label>
          <input id="g-included" className="input h-10 text-sm tabular-nums" inputMode="numeric" placeholder="Sin límite" value={included} onChange={(e) => setIncluded(e.target.value.replace(/\D/g, ''))} />
        </div>
        <div>
          <label className="label" htmlFor="g-extra">Precio por extra</label>
          <input id="g-extra" className="input h-10 text-sm tabular-nums" inputMode="decimal" placeholder="$0" value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d.]/g, ''))} />
        </div>
      </div>
      <p className="mt-2 text-xs text-muted">
        {included === ''
          ? 'Si pones un número, el cliente elige sus favoritas y paga las que pasen del límite.'
          : `El cliente lleva ${favorites} favoritas · ${extra} extra${gallery.extrasPaid ? ` · ${gallery.extrasPaid} ya pagadas` : ''}.`}
      </p>
      <button
        type="button"
        onClick={async () => {
          await onSave({ includedPhotos: included === '' ? null : Number(included), extraPrice: Number(price) || 0 })
          setSaved(true)
          setTimeout(() => setSaved(false), 1500)
        }}
        className="btn-ghost btn-sm mt-2 h-8"
      >
        {saved ? <Check className="size-3.5" /> : null} {saved ? 'Guardado' : 'Guardar cobro de extras'}
      </button>
    </div>
  )
}

function Toggle({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="mt-4 flex cursor-pointer items-start justify-between gap-4">
      <span>
        <span className="block text-sm font-medium">{label}</span>
        <span className="block text-xs text-muted">{hint}</span>
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${checked ? 'bg-ink' : 'bg-fog'}`}
      >
        <motion.span
          className="absolute top-0.5 left-0.5 size-5 rounded-full bg-paper shadow"
          animate={{ x: checked ? 20 : 0 }}
          transition={{ type: 'spring', bounce: 0.25, duration: 0.35 }}
        />
      </button>
    </label>
  )
}
