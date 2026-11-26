'use client'

import { AnimatePresence, motion, useScroll, useTransform } from 'motion/react'
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  FileIcon,
  Images,
  Loader2,
  MousePointer2,
  Play,
  Share2,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { formatBytes, formatClock } from '@/lib/media'

export type GalleryFile = {
  id: string
  name: string
  type: 'image' | 'video' | 'other'
  size: number
  width?: number
  height?: number
  duration?: number
  thumb: string | null
  src: string
  download: string | null
}

type Filter = 'all' | 'image' | 'video'
const ease = [0.16, 1, 0.3, 1] as const

export function ClientGallery(props: {
  title: string
  clientName: string
  message?: string
  date: string
  coverId?: string
  allowDownload: boolean
  files: GalleryFile[]
  studioName: string
  studioEmail: string
  ownerHandle?: string
}) {
  const { files, allowDownload } = props
  const [filter, setFilter] = useState<Filter>('all')
  const [index, setIndex] = useState<number | null>(null)
  const [selecting, setSelecting] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [zipState, setZipState] = useState<{ done: number; total: number } | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  const visible = useMemo(() => (filter === 'all' ? files : files.filter((f) => f.type === filter)), [files, filter])
  const counts = useMemo(
    () => ({ image: files.filter((f) => f.type === 'image').length, video: files.filter((f) => f.type === 'video').length }),
    [files],
  )
  const cover = files.find((f) => f.id === props.coverId && f.thumb) ?? files.find((f) => f.type === 'image' && f.thumb)
  const totalSize = files.reduce((s, f) => s + f.size, 0)

  const heroRef = useRef<HTMLDivElement>(null)
  const { scrollYProgress } = useScroll({ target: heroRef, offset: ['start start', 'end start'] })
  const coverScale = useTransform(scrollYProgress, [0, 1], [1, 1.12])
  const coverY = useTransform(scrollYProgress, [0, 1], ['0%', '12%'])
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 240)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const flash = (msg: string) => {
    setToast(msg)
    setTimeout(() => setToast(null), 2200)
  }

  async function share() {
    const url = window.location.href
    if (navigator.share) {
      try {
        await navigator.share({ title: props.title, url })
        return
      } catch {
        /* cancelado */
      }
    }
    await navigator.clipboard.writeText(url).catch(() => null)
    flash('Link copiado')
  }

  async function downloadZip(list: GalleryFile[]) {
    if (!list.length || zipState) return
    const { downloadZip } = await import('client-zip')
    setZipState({ done: 0, total: list.length })
    try {
      const used = new Set<string>()
      async function* entries() {
        for (const f of list) {
          const res = await fetch(f.src)
          if (!res.ok) throw new Error(f.name)
          let name = f.name
          for (let i = 1; used.has(name); i++) name = f.name.replace(/(\.[^.]*)?$/, `-${i}$1`)
          used.add(name)
          yield { name, input: res, size: f.size }
          setZipState((s) => (s ? { ...s, done: s.done + 1 } : s))
        }
      }
      const blob = await downloadZip(entries()).blob()
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      const base = props.title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w\- ]+/g, ' ').replace(/\s+/g, '-')
      a.download = `${base.replace(/^-|-$/g, '') || 'galeria'}.zip`
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
      setSelecting(false)
      setSelected(new Set())
    } catch {
      flash('No se pudo crear el .zip. Descarga los archivos individualmente.')
    } finally {
      setZipState(null)
    }
  }

  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })

  const dateLabel = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(props.date))

  return (
    <div className="min-h-dvh pb-28">
      {/* Barra superior */}
      <header className="fixed inset-x-0 top-0 z-40">
        <div
          className={`mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-5 transition-all duration-500 ${
            scrolled ? 'mt-2 h-14 max-w-[calc(100%-1.5rem)] rounded-full border border-line/80 bg-paper/80 backdrop-blur-xl sm:max-w-3xl' : ''
          }`}
        >
          <div className="min-w-0">
            <AnimatePresence mode="wait">
              {scrolled ? (
                <motion.p key="t" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="truncate text-sm font-semibold">
                  {props.title}
                </motion.p>
              ) : (
                <motion.p key="s" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="flex items-center gap-2 text-sm font-semibold">
                  <span className="grid size-6 place-items-center rounded-[7px] bg-ink"><span className="size-2 rounded-full border-2 border-paper" /></span>
                  {props.studioName}
                </motion.p>
              )}
            </AnimatePresence>
          </div>
          <div className="flex shrink-0 gap-1.5">
            <button onClick={share} className="btn-ghost btn-sm h-9" aria-label="Compartir">
              <Share2 className="size-4" /> <span className="hidden sm:inline">Compartir</span>
            </button>
            {allowDownload && files.length > 0 && (
              <button onClick={() => downloadZip(files)} className="btn-primary btn-sm h-9" disabled={!!zipState}>
                <Download className="size-4" /> <span className="hidden sm:inline">Descargar todo</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Hero */}
      <section ref={heroRef} className="mx-auto max-w-7xl px-3 pt-20 sm:px-5">
        <div className="grid gap-6 px-2 pt-8 pb-8 sm:pt-12 md:grid-cols-[1.4fr_1fr] md:items-end">
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9, ease }}>
            <p className="eyebrow">Entrega · {dateLabel}</p>
            <h1 className="mt-4 text-[clamp(2.4rem,6.5vw,5rem)] leading-[0.95] font-semibold tracking-[-0.045em]">{props.title}</h1>
            <p className="mt-3 text-lg text-muted">Para {props.clientName}</p>
          </motion.div>
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9, ease, delay: 0.1 }} className="md:text-right">
            {props.message && <p className="text-[15px] leading-relaxed text-ink-soft md:ml-auto md:max-w-sm">{props.message}</p>}
            <div className="mt-4 flex flex-wrap gap-2 md:justify-end">
              {counts.image > 0 && <span className="chip">{counts.image} {counts.image === 1 ? 'foto' : 'fotos'}</span>}
              {counts.video > 0 && <span className="chip">{counts.video} {counts.video === 1 ? 'video' : 'videos'}</span>}
              <span className="chip">{formatBytes(totalSize)}</span>
            </div>
          </motion.div>
        </div>
        {cover?.thumb && (
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 1.2, ease, delay: 0.15 }}
            className="relative h-[52vh] min-h-72 overflow-hidden rounded-[28px] bg-fog sm:rounded-[36px]"
          >
            <motion.img
              src={cover.thumb}
              alt=""
              style={{ scale: coverScale, y: coverY }}
              className="size-full cursor-zoom-in object-cover"
              onClick={() => {
                setFilter('all')
                setIndex(files.indexOf(cover))
              }}
            />
          </motion.div>
        )}
      </section>

      {/* Filtros */}
      <div className="sticky top-[72px] z-30 mx-auto mt-10 max-w-7xl px-5">
        <div className="flex items-center justify-between gap-3">
          <div className="inline-flex rounded-full border border-line bg-paper/85 p-1 backdrop-blur-xl">
            {(
              [
                ['all', 'Todo', files.length],
                ['image', 'Fotos', counts.image],
                ['video', 'Videos', counts.video],
              ] as const
            )
              .filter(([id, , n]) => id === 'all' || n > 0)
              .map(([id, label, n]) => (
                <button
                  key={id}
                  onClick={() => setFilter(id)}
                  className={`relative h-9 rounded-full px-4 text-sm font-medium transition-colors ${filter === id ? 'text-paper' : 'text-muted hover:text-ink'}`}
                >
                  {filter === id && <motion.span layoutId="g-filter" className="absolute inset-0 rounded-full bg-ink" transition={{ type: 'spring', bounce: 0.15, duration: 0.5 }} />}
                  <span className="relative">
                    {label} <span className="opacity-50">{n}</span>
                  </span>
                </button>
              ))}
          </div>
          {allowDownload && files.length > 0 && (
            <button
              onClick={() => {
                setSelecting((s) => !s)
                setSelected(new Set())
              }}
              className={`btn btn-sm h-10 border ${selecting ? 'border-ink bg-ink text-paper' : 'border-line bg-paper/85 backdrop-blur-xl hover:border-ink'}`}
            >
              {selecting ? <X className="size-4" /> : <MousePointer2 className="size-4" />}
              <span className="hidden sm:inline">{selecting ? 'Cancelar' : 'Seleccionar'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Grid */}
      <main className="mx-auto mt-6 max-w-7xl px-3 sm:px-5">
        {files.length === 0 ? (
          <div className="grid place-items-center rounded-[28px] bg-mist px-6 py-24 text-center">
            <Images className="size-8 text-subtle" />
            <p className="mt-4 font-medium">Tus archivos están en camino</p>
            <p className="mt-1 text-sm text-muted">Te avisaremos cuando la galería esté lista.</p>
          </div>
        ) : (
          <motion.div layout className="columns-2 gap-2 sm:gap-3 md:columns-3 xl:columns-4">
            <AnimatePresence mode="popLayout">
              {visible.map((f, i) => (
                <Tile
                  key={f.id}
                  file={f}
                  delay={Math.min(i, 12) * 0.03}
                  selecting={selecting}
                  selected={selected.has(f.id)}
                  onOpen={() => (selecting ? toggle(f.id) : setIndex(i))}
                />
              ))}
            </AnimatePresence>
          </motion.div>
        )}
      </main>

      <footer className="mx-auto mt-20 max-w-7xl px-5 text-center text-sm text-muted">
        <p>
          Fotografía y video por{' '}
          {props.ownerHandle ? (
            <a href={`/${props.ownerHandle}`} className="font-medium text-ink underline-offset-2 hover:underline">{props.studioName}</a>
          ) : (
            <span className="font-medium text-ink">{props.studioName}</span>
          )}
          {props.studioEmail && (
            <>
              {' · '}
              <a href={`mailto:${props.studioEmail}`} className="underline-offset-2 hover:underline">{props.studioEmail}</a>
            </>
          )}
        </p>
      </footer>

      {/* Barra de selección */}
      <AnimatePresence>
        {selecting && (
          <motion.div
            initial={{ y: 100, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 100, opacity: 0 }}
            transition={{ type: 'spring', bounce: 0.2, duration: 0.5 }}
            className="fixed inset-x-0 bottom-5 z-40 flex justify-center px-3"
          >
            <div className="flex items-center gap-2 rounded-full bg-ink py-2 pr-2 pl-5 text-paper shadow-2xl">
              <span className="text-sm font-medium tabular-nums">{selected.size} seleccionados</span>
              <button
                onClick={() => setSelected(selected.size === visible.length ? new Set() : new Set(visible.map((f) => f.id)))}
                className="h-9 rounded-full px-3 text-sm text-paper/70 hover:text-paper"
              >
                {selected.size === visible.length ? 'Ninguno' : 'Todos'}
              </button>
              <button
                onClick={() => downloadZip(files.filter((f) => selected.has(f.id)))}
                disabled={!selected.size || !!zipState}
                className="btn btn-sm h-9 bg-paper text-ink hover:bg-paper/90"
              >
                <Download className="size-4" /> Descargar
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Progreso zip / toast */}
      <AnimatePresence>
        {(zipState || toast) && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="fixed top-20 left-1/2 z-[60] -translate-x-1/2 rounded-full bg-ink px-5 py-2.5 text-sm text-paper shadow-xl"
          >
            {zipState ? (
              <span className="flex items-center gap-2">
                <Loader2 className="size-4 animate-spin" /> Preparando .zip · {zipState.done}/{zipState.total}
              </span>
            ) : (
              <span className="flex items-center gap-2"><Check className="size-4" /> {toast}</span>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {index !== null && visible[index] && (
          <Lightbox files={visible} index={index} setIndex={setIndex} allowDownload={allowDownload} />
        )}
      </AnimatePresence>
    </div>
  )
}

/* ─────────────────────────────── Tile ─────────────────────────────── */

function Tile({
  file,
  delay,
  selecting,
  selected,
  onOpen,
}: {
  file: GalleryFile
  delay: number
  selecting: boolean
  selected: boolean
  onOpen: () => void
}) {
  const [loaded, setLoaded] = useState(false)
  const videoRef = useRef<HTMLVideoElement>(null)
  const ratio = file.width && file.height ? file.width / file.height : file.type === 'video' ? 16 / 9 : 1

  return (
    <motion.button
      layout
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ duration: 0.6, ease, delay }}
      onClick={onOpen}
      onMouseEnter={() => file.type === 'video' && videoRef.current?.play().catch(() => null)}
      onMouseLeave={() => {
        const v = videoRef.current
        if (v) {
          v.pause()
          v.currentTime = 0
        }
      }}
      className="group relative mb-2 block w-full break-inside-avoid overflow-hidden rounded-2xl bg-fog text-left sm:mb-3 sm:rounded-[20px]"
      style={{ aspectRatio: String(ratio) }}
      aria-label={file.name}
    >
      {file.thumb ? (
        <img
          src={file.thumb}
          alt={file.name}
          loading="lazy"
          decoding="async"
          ref={(el) => {
            if (el?.complete && el.naturalWidth) setLoaded(true)
          }}
          onLoad={() => setLoaded(true)}
          onError={() => setLoaded(true)}
          className={`absolute inset-0 size-full object-cover transition-all duration-700 ease-(--ease-out-expo) group-hover:scale-[1.04] ${
            loaded ? 'blur-0 opacity-100' : 'scale-105 opacity-0 blur-xl'
          } ${selected ? 'scale-[0.92] rounded-xl' : ''}`}
        />
      ) : (
        <span className="absolute inset-0 grid place-items-center p-4 text-center text-xs text-muted">
          <span>
            <FileIcon className="mx-auto mb-2 size-6" />
            {file.name}
          </span>
        </span>
      )}
      {!loaded && file.thumb && <span className="skeleton absolute inset-0" />}

      {file.type === 'video' && (
        <>
          <video
            ref={videoRef}
            src={file.src}
            muted
            loop
            playsInline
            preload="none"
            className="pointer-events-none absolute inset-0 size-full object-cover opacity-0 transition-opacity duration-500 group-hover:opacity-100"
          />
          <span className="absolute inset-0 grid place-items-center">
            <span className="grid size-12 place-items-center rounded-full bg-paper/85 text-ink shadow-lg backdrop-blur transition duration-500 group-hover:scale-75 group-hover:opacity-0">
              <Play className="ml-0.5 size-5 fill-current" />
            </span>
          </span>
          {file.duration ? (
            <span className="absolute right-2.5 bottom-2.5 rounded-full bg-ink/60 px-2 py-0.5 font-mono text-[11px] text-paper backdrop-blur">
              {formatClock(file.duration)}
            </span>
          ) : null}
        </>
      )}

      {selecting && (
        <span
          className={`absolute top-2.5 right-2.5 grid size-7 place-items-center rounded-full border-2 transition ${
            selected ? 'border-ink bg-ink text-paper' : 'border-paper bg-ink/20 backdrop-blur'
          }`}
        >
          {selected && <Check className="size-4" strokeWidth={3} />}
        </span>
      )}
    </motion.button>
  )
}

/* ───────────────────────────── Lightbox ───────────────────────────── */

function Lightbox({
  files,
  index,
  setIndex,
  allowDownload,
}: {
  files: GalleryFile[]
  index: number
  setIndex: (i: number | null) => void
  allowDownload: boolean
}) {
  const [dir, setDir] = useState(0)
  const [zoom, setZoom] = useState(false)
  const stripRef = useRef<HTMLDivElement>(null)
  const file = files[index]

  const go = useCallback(
    (delta: number) => {
      const next = index + delta
      if (next < 0 || next >= files.length) return
      setDir(delta)
      setZoom(false)
      setIndex(next)
    },
    [index, files.length, setIndex],
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIndex(null)
      if (e.key === 'ArrowRight') go(1)
      if (e.key === 'ArrowLeft') go(-1)
    }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [go, setIndex])

  useEffect(() => {
    stripRef.current?.querySelector<HTMLElement>(`[data-i="${index}"]`)?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })
  }, [index])

  // Precarga vecinos
  useEffect(() => {
    for (const n of [files[index + 1], files[index - 1]]) {
      if (n?.type === 'image') new Image().src = n.src
    }
  }, [index, files])

  return (
    <motion.div
      className="fixed inset-0 z-50 flex flex-col bg-paper/95 backdrop-blur-2xl"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3 }}
      role="dialog"
      aria-modal="true"
    >
      <div className="flex h-16 shrink-0 items-center justify-between gap-4 px-4 sm:px-6">
        <div className="min-w-0">
          <p className="font-mono text-xs text-muted tabular-nums">
            {String(index + 1).padStart(2, '0')} / {String(files.length).padStart(2, '0')}
          </p>
          <p className="truncate text-sm font-medium">{file.name}</p>
        </div>
        <div className="flex items-center gap-1.5">
          {allowDownload && file.download && (
            <a href={file.download} className="btn-ghost btn-sm h-10">
              <Download className="size-4" /> <span className="hidden sm:inline">{formatBytes(file.size)}</span>
            </a>
          )}
          <button onClick={() => setIndex(null)} className="btn-primary size-10 p-0" aria-label="Cerrar">
            <X className="size-4" />
          </button>
        </div>
      </div>

      <div className="relative min-h-0 flex-1">
        <AnimatePresence initial={false} custom={dir} mode="popLayout">
          <motion.div
            key={file.id}
            custom={dir}
            initial={{ opacity: 0, x: dir * 80, scale: 0.98 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: dir * -80, scale: 0.98 }}
            transition={{ duration: 0.45, ease }}
            drag={zoom ? false : 'x'}
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.6}
            onDragEnd={(_, info) => {
              if (info.offset.x < -80 || info.velocity.x < -500) go(1)
              else if (info.offset.x > 80 || info.velocity.x > 500) go(-1)
            }}
            className="absolute inset-0 flex items-center justify-center px-3 pb-3 sm:px-20"
          >
            {file.type === 'image' ? (
              <motion.img
                src={file.src}
                alt={file.name}
                draggable={false}
                onDoubleClick={() => setZoom((z) => !z)}
                animate={{ scale: zoom ? 2 : 1 }}
                transition={{ duration: 0.4, ease }}
                className={`max-h-full max-w-full rounded-xl object-contain shadow-[0_30px_80px_-40px_rgba(0,0,0,0.4)] select-none ${zoom ? 'cursor-zoom-out' : 'cursor-zoom-in'}`}
                style={{ backgroundImage: file.thumb ? `url(${file.thumb})` : undefined, backgroundSize: 'cover' }}
              />
            ) : file.type === 'video' ? (
              <video
                src={file.src}
                poster={file.thumb ?? undefined}
                controls
                autoPlay
                playsInline
                className="max-h-full max-w-full rounded-xl bg-ink shadow-2xl"
              />
            ) : (
              <div className="card grid place-items-center p-12 text-center">
                <FileIcon className="size-10" />
                <p className="mt-4 font-medium">{file.name}</p>
                <p className="text-sm text-muted">{formatBytes(file.size)}</p>
                {file.download && <a href={file.download} className="btn-primary mt-6"><Download className="size-4" /> Descargar</a>}
              </div>
            )}
          </motion.div>
        </AnimatePresence>

        {index > 0 && (
          <button onClick={() => go(-1)} className="absolute top-1/2 left-4 z-10 hidden size-12 -translate-y-1/2 place-items-center rounded-full border border-line bg-paper/90 shadow-lg backdrop-blur transition hover:scale-105 hover:border-ink sm:grid" aria-label="Anterior">
            <ChevronLeft className="size-5" />
          </button>
        )}
        {index < files.length - 1 && (
          <button onClick={() => go(1)} className="absolute top-1/2 right-4 z-10 hidden size-12 -translate-y-1/2 place-items-center rounded-full border border-line bg-paper/90 shadow-lg backdrop-blur transition hover:scale-105 hover:border-ink sm:grid" aria-label="Siguiente">
            <ChevronRight className="size-5" />
          </button>
        )}
      </div>

      {/* Tira de miniaturas */}
      <div ref={stripRef} className="no-scrollbar flex h-20 shrink-0 items-center gap-1.5 overflow-x-auto px-[50vw] pb-3">
        {files.map((f, i) => (
          <button
            key={f.id}
            data-i={i}
            onClick={() => {
              setDir(i > index ? 1 : -1)
              setZoom(false)
              setIndex(i)
            }}
            className={`relative h-14 shrink-0 overflow-hidden rounded-lg bg-fog transition-all duration-300 ${
              i === index ? 'w-20 opacity-100 ring-2 ring-ink ring-offset-2' : 'w-10 opacity-50 hover:opacity-100'
            }`}
            aria-label={f.name}
          >
            {f.thumb && <img src={f.thumb} alt="" loading="lazy" className="size-full object-cover" />}
            {f.type === 'video' && <Play className="absolute inset-0 m-auto size-3 fill-paper text-paper" />}
          </button>
        ))}
      </div>
    </motion.div>
  )
}
