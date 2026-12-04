import { AnimatePresence, motion } from 'motion/react'
import {
  ArrowUp,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  FileIcon,
  Heart,
  Loader2,
  Lock,
  Pause,
  Play,
  Share2,
  Star,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { WhatsAppIcon } from '@/components/Icons'
import { FocusMark } from '@/components/Logo'
import { formatBytes, formatClock } from '@/lib/media'
import { formatMoney, initials, platform, whatsappUrl } from '@/lib/model'
import { hardNavigate } from '@/lib/nav'
import { currentUrl } from '@/lib/nav'
import { ManualPay, type ManualPayInfo } from '@/views/ManualPay'

export type GalleryFile = {
  id: string
  name: string
  type: 'image' | 'video' | 'other'
  size: number
  width?: number | null
  height?: number | null
  duration?: number | null
  thumb: string | null
  src: string
  large?: string | null
  download: string | null
}

type Filter = 'all' | 'image' | 'video' | 'fav'
const ease = [0.16, 1, 0.3, 1] as const
const SLIDE_MS = 4000

export function ClientGallery(props: {
  slug: string
  title: string
  clientName: string
  message?: string
  date: string
  coverId?: string
  allowDownload: boolean
  files: GalleryFile[]
  favorites: string[]
  studioName: string
  studioEmail: string
  studioAvatar?: string | null
  studioWhatsapp?: string
  ownerHandle?: string
  paywall?: { balance: number; currency: string; canPayOnline: boolean; manual?: ManualPayInfo | null; ref?: string } | null
  extras?: { included: number; price: number; paidCount: number; currency: string; canPayOnline: boolean } | null
}) {
  const { files, allowDownload } = props
  const [filter, setFilter] = useState<Filter>('all')
  const [index, setIndex] = useState<number | null>(null)
  const [playing, setPlaying] = useState(false)
  const [favorites, setFavorites] = useState<Set<string>>(new Set(props.favorites))
  const [zipState, setZipState] = useState<{ done: number; total: number } | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [scrolled, setScrolled] = useState(false)
  const gridRef = useRef<HTMLDivElement>(null)

  const counts = useMemo(
    () => ({ image: files.filter((f) => f.type === 'image').length, video: files.filter((f) => f.type === 'video').length }),
    [files],
  )
  const visible = useMemo(() => {
    if (filter === 'fav') return files.filter((f) => favorites.has(f.id))
    return filter === 'all' ? files : files.filter((f) => f.type === filter)
  }, [files, filter, favorites])
  const cover = files.find((f) => f.id === props.coverId && f.thumb) ?? files.find((f) => f.type === 'image' && f.thumb)
  const dateLabel = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(props.date))

  // Abre la conexión con el almacenamiento de fotos antes de pedir las imágenes.
  useEffect(() => {
    const first = files.find((f) => f.thumb)?.thumb
    if (!first || first.startsWith('/')) return
    const origin = new URL(first).origin
    if (document.querySelector(`link[rel=preconnect][href="${origin}"]`)) return
    const l = document.createElement('link')
    l.rel = 'preconnect'
    l.href = origin
    document.head.appendChild(l)
  }, [files])

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > window.innerHeight * 0.85)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const flash = (msg: string) => {
    setToast(msg)
    setTimeout(() => setToast(null), 2200)
  }

  const toggleFavorite = useCallback(
    async (id: string) => {
      const on = !favorites.has(id)
      setFavorites((s) => {
        const n = new Set(s)
        if (on) n.add(id)
        else n.delete(id)
        return n
      })
      try {
        const res = await fetch(`/api/g/${props.slug}/favorite`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fileId: id, on }),
        })
        if (res.ok) setFavorites(new Set((await res.json()).favorites))
      } catch {
        /* se queda el estado local */
      }
      if (on) flash('Agregada a favoritas')
    },
    [favorites, props.slug],
  )

  async function share() {
    const url = currentUrl()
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
      const base = props.title.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w\- ]+/g, ' ').trim().replace(/\s+/g, '-')
      a.download = `${base || 'galeria'}.zip`
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
    } catch {
      flash('No se pudo crear el .zip. Descarga las fotos una por una.')
    } finally {
      setZipState(null)
    }
  }

  const startSlideshow = () => {
    if (!visible.length) return
    setIndex(0)
    setPlaying(true)
  }

  const wa = props.studioWhatsapp ? whatsappUrl(props.studioWhatsapp, `Hola, vi mi galería "${props.title}".`) : null
  const [paying, setPaying] = useState<string | null>(null)
  const [showManual, setShowManual] = useState(false)
  const pay = async (what: 'balance' | 'extras') => {
    setPaying(what)
    try {
      const res = await fetch(`/api/g/${props.slug}/pay`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ what }) })
      const out = await res.json()
      if (!res.ok) throw new Error(out.error ?? 'No se pudo iniciar el pago')
      hardNavigate(out.url)
    } catch (e) {
      flash((e as Error).message)
      setPaying(null)
    }
  }
  const money = (c: number, cur: string) => formatMoney(c, cur)
  const ex = props.extras
  const extraCount = ex ? Math.max(0, favorites.size - ex.included - ex.paidCount) : 0
  const waPay = (msg: string) => (props.studioWhatsapp ? whatsappUrl(props.studioWhatsapp, msg) : null)

  return (
    <div className="min-h-dvh bg-paper">
      {/* Portada a pantalla completa */}
      <section className="on-photo relative h-dvh min-h-[520px] overflow-hidden bg-ink text-paper">
        {cover?.thumb && <CoverImage thumb={cover.thumb} full={cover.type === 'image' ? (cover.large ?? cover.src) : null} sized={!!cover.large} />}
        <div className="absolute inset-0 bg-gradient-to-t from-ink/80 via-ink/10 to-ink/30" />

        <div className="relative flex h-full flex-col justify-between p-6 sm:p-12">
          <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, ease, delay: 0.3 }} className="flex items-center gap-3">
            <span className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-full bg-paper text-xs font-semibold text-ink">
              {props.studioAvatar ? <img src={props.studioAvatar} alt="" className="size-full object-cover" /> : initials(props.studioName)}
            </span>
            <span className="text-sm tracking-[0.12em]">{props.studioName}</span>
          </motion.div>

          <div className="flex flex-col gap-8 sm:flex-row sm:items-end sm:justify-between">
            <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 1, ease, delay: 0.45 }}>
              <h1 className="max-w-4xl text-[clamp(2.4rem,7vw,5.5rem)] leading-[0.95] font-light tracking-[0.02em] uppercase">{props.title}</h1>
              <p className="mt-4 font-mono text-[11px] tracking-[0.25em] uppercase opacity-80">
                {dateLabel} · {props.clientName}
              </p>
            </motion.div>
            <motion.button
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.8, delay: 0.9 }}
              onClick={() => gridRef.current?.scrollIntoView({ behavior: 'smooth' })}
              className="group flex h-12 shrink-0 items-center gap-2 self-start border border-paper/80 px-6 text-xs tracking-[0.25em] uppercase transition hover:bg-paper hover:text-ink sm:self-auto"
            >
              Ver galería <ChevronDown className="size-4 transition group-hover:translate-y-0.5" />
            </motion.button>
          </div>
        </div>
      </section>

      {/* Barra fija */}
      <div ref={gridRef} className="scroll-mt-0" />
      <header className={`sticky top-0 z-30 border-b bg-paper/90 backdrop-blur-xl transition-colors ${scrolled ? 'border-line' : 'border-transparent'}`}>
        <div className="mx-auto flex h-16 max-w-[1600px] items-center justify-between gap-3 px-3 sm:px-6">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium tracking-[0.08em] uppercase">{props.title}</p>
            <p className="truncate font-mono text-[10px] tracking-[0.2em] text-muted uppercase">{props.studioName}</p>
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            <ToolButton label={`Favoritas (${favorites.size})`} active={filter === 'fav'} onClick={() => setFilter(filter === 'fav' ? 'all' : 'fav')}>
              <Heart className={`size-[18px] ${filter === 'fav' ? 'fill-current' : ''}`} />
              {favorites.size > 0 && <span className="text-xs tabular-nums">{favorites.size}</span>}
            </ToolButton>
            {allowDownload && files.length > 0 && (
              <ToolButton label="Descargar todas" onClick={() => downloadZip(filter === 'fav' ? visible : files)} disabled={!!zipState}>
                {zipState ? <Loader2 className="size-[18px] animate-spin" /> : <Download className="size-[18px]" />}
              </ToolButton>
            )}
            <ToolButton label="Compartir" onClick={share}>
              <Share2 className="size-[18px]" />
            </ToolButton>
            <ToolButton label="Presentación" onClick={startSlideshow}>
              <Play className="size-[18px]" />
            </ToolButton>
          </div>
        </div>
        {(counts.video > 0 || favorites.size > 0) && (
          <div className="mx-auto flex max-w-[1600px] gap-1 overflow-x-auto px-3 pb-3 sm:px-6">
            {(
              [
                ['all', 'Todo', files.length],
                ['image', 'Fotos', counts.image],
                ['video', 'Videos', counts.video],
                ['fav', 'Favoritas', favorites.size],
              ] as const
            )
              .filter(([id, , n]) => id === 'all' || n > 0)
              .map(([id, label, n]) => (
                <button
                  key={id}
                  onClick={() => setFilter(id)}
                  className={`h-8 shrink-0 rounded-full px-3.5 text-xs font-medium transition ${filter === id ? 'bg-ink text-paper' : 'text-muted hover:text-ink'}`}
                >
                  {label} <span className="opacity-50">{n}</span>
                </button>
              ))}
          </div>
        )}
      </header>

      {props.paywall && (
        <div className="mx-auto mt-6 max-w-[1600px] px-3 sm:px-6">
          <div className="flex flex-col items-start justify-between gap-3 rounded-2xl border border-line bg-mist px-5 py-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <Lock className="mt-0.5 size-4 shrink-0" />
              <p className="text-sm">
                <span className="font-semibold">Vista previa.</span> Liquida tu saldo de{' '}
                <span className="font-semibold">{money(props.paywall.balance, props.paywall.currency)}</span> para ver y descargar tus fotos en alta resolución.
              </p>
            </div>
            {props.paywall.canPayOnline ? (
              <button onClick={() => pay('balance')} disabled={!!paying} className="btn-primary btn-sm shrink-0">
                {paying === 'balance' ? <Loader2 className="size-4 animate-spin" /> : <Lock className="size-4" />} Pagar ahora
              </button>
            ) : props.paywall.manual ? (
              <button onClick={() => setShowManual((v) => !v)} className="btn-primary btn-sm shrink-0">
                <Lock className="size-4" /> {showManual ? 'Ocultar' : 'Cómo pagar'}
              </button>
            ) : (
              waPay(`Hola, quiero liquidar el saldo de mi galería "${props.title}".`) && (
                <a href={waPay(`Hola, quiero liquidar el saldo de mi galería "${props.title}".`)!} target="_blank" rel="noreferrer" className="btn-primary btn-sm shrink-0">
                  <WhatsAppIcon className="size-4" /> Pagar por WhatsApp
                </a>
              )
            )}
          </div>
          {showManual && props.paywall.manual && (
            <div className="mt-3 rounded-2xl border border-line bg-paper p-5 sm:max-w-md">
              <ManualPay
                info={props.paywall.manual}
                amount={props.paywall.balance}
                currency={props.paywall.currency}
                concept={`saldo de la galería "${props.title}"`}
                reference={props.paywall.ref}
                studioName={props.studioName}
                whatsappFallback={props.studioWhatsapp}
              />
            </div>
          )}
        </div>
      )}

      {props.message && (
        <p className="mx-auto max-w-2xl px-6 pt-10 text-center text-[15px] leading-relaxed text-ink-soft">{props.message}</p>
      )}

      {/* Mosaico */}
      <main className="mx-auto max-w-[1600px] px-1.5 pt-6 sm:px-3">
        {files.length === 0 ? (
          <p className="py-24 text-center text-muted">Tus archivos están en camino.</p>
        ) : visible.length === 0 ? (
          <div className="py-24 text-center">
            <Heart className="mx-auto size-7 text-subtle" />
            <p className="mt-3 font-medium">Aún no tienes favoritas</p>
            <p className="mt-1 text-sm text-muted">Toca el corazón en las fotos que más te gusten.</p>
          </div>
        ) : (
          <div className="columns-2 gap-1.5 md:columns-3 xl:columns-4 2xl:columns-5">
            {visible.map((f, i) => (
              <Tile key={f.id} eager={i < 8} file={f} fav={favorites.has(f.id)} allowDownload={allowDownload} watermark={props.paywall ? props.studioName : undefined} onOpen={() => setIndex(i)} onFav={() => toggleFavorite(f.id)} />
            ))}
          </div>
        )}
      </main>

      <footer className="mx-auto flex max-w-[1600px] flex-col items-center gap-8 px-6 py-16">
        {!props.paywall && <ReviewBox slug={props.slug} studioName={props.studioName} />}
        <button
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="flex h-11 items-center gap-2 border border-line px-5 text-[11px] tracking-[0.25em] text-muted uppercase transition hover:border-ink hover:text-ink"
        >
          <ArrowUp className="size-3.5" /> Ir arriba
        </button>
        <div className="flex flex-wrap items-center justify-center gap-3 text-sm text-muted">
          {props.ownerHandle && (
            <a href={`/${props.ownerHandle}`} className="font-medium text-ink underline-offset-4 hover:underline">
              Agenda otra sesión con {props.studioName}
            </a>
          )}
          {wa && (
            <a href={wa} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 hover:text-ink">
              <WhatsAppIcon className="size-4" /> WhatsApp
            </a>
          )}
        </div>
        <a href="/" className="flex items-center gap-2 text-xs text-subtle hover:text-muted">
          <FocusMark className="size-5" />
          Galería entregada con <span className="font-semibold text-ink">{platform.domain}</span>
        </a>
      </footer>

      {ex && favorites.size > 0 && (
        <div className="fixed inset-x-0 bottom-4 z-40 flex justify-center px-3">
          <div className="flex max-w-xl flex-wrap items-center justify-center gap-x-4 gap-y-2 rounded-3xl bg-ink px-5 py-3 text-sm text-paper shadow-2xl sm:rounded-full">
            <span className="flex items-center gap-2">
              <Heart className="size-4 fill-current" />
              {favorites.size} elegidas · {ex.included} incluidas
              {extraCount > 0 && <span className="font-semibold"> · {extraCount} extra = {money(extraCount * ex.price, ex.currency)}</span>}
            </span>
            {extraCount > 0 && ex.price > 0 &&
              (ex.canPayOnline ? (
                <button onClick={() => pay('extras')} disabled={!!paying} className="btn btn-sm h-8 bg-paper text-ink hover:bg-paper/90">
                  {paying === 'extras' ? <Loader2 className="size-4 animate-spin" /> : null} Pagar extras
                </button>
              ) : (
                waPay(`Hola, elegí ${favorites.size} fotos en "${props.title}" (${extraCount} extra). ¿Cómo pago las extras?`) && (
                  <a href={waPay(`Hola, elegí ${favorites.size} fotos en "${props.title}" (${extraCount} extra). ¿Cómo pago las extras?`)!} target="_blank" rel="noreferrer" className="btn btn-sm h-8 bg-paper text-ink hover:bg-paper/90">
                    <WhatsAppIcon className="size-4" /> Avisar al estudio
                  </a>
                )
              ))}
          </div>
        </div>
      )}

      <AnimatePresence>
        {(zipState || toast) && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            className={`fixed left-1/2 z-[60] -translate-x-1/2 rounded-full bg-ink px-5 py-2.5 text-sm text-paper shadow-xl ${ex && favorites.size > 0 ? 'bottom-24' : 'bottom-6'}`}
          >
            {zipState ? (
              <span className="flex items-center gap-2">
                <Loader2 className="size-4 animate-spin" /> Preparando descarga · {zipState.done}/{zipState.total}
              </span>
            ) : (
              <span className="flex items-center gap-2"><Check className="size-4" /> {toast}</span>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {index !== null && visible[index] && (
          <Lightbox
            files={visible}
            index={index}
            setIndex={setIndex}
            playing={playing}
            setPlaying={setPlaying}
            favorites={favorites}
            onFav={toggleFavorite}
            allowDownload={allowDownload}
            watermark={props.paywall ? props.studioName : undefined}
          />
        )}
      </AnimatePresence>
    </div>
  )
}

function ToolButton({ label, active, disabled, onClick, children }: { label: string; active?: boolean; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className={`flex h-10 min-w-10 items-center justify-center gap-1 rounded-full px-2.5 transition disabled:opacity-50 ${active ? 'bg-ink text-paper' : 'text-ink hover:bg-mist'}`}
    >
      {children}
    </button>
  )
}

/* ─────────────────────────────── Tile ─────────────────────────────── */

function Watermark({ text }: { text: string }) {
  return (
    <div className="pointer-events-none absolute inset-0 grid select-none place-items-center overflow-hidden" aria-hidden="true">
      <div className="grid -rotate-[24deg] gap-10 text-center text-sm font-semibold tracking-[0.3em] whitespace-nowrap text-white/45 uppercase [text-shadow:0_1px_2px_rgba(0,0,0,.35)]">
        {Array.from({ length: 5 }, (_, i) => (
          <span key={i}>{`${text} · vista previa · ${text}`}</span>
        ))}
      </div>
    </div>
  )
}

function Tile({ file, eager, fav, allowDownload, watermark, onOpen, onFav }: { file: GalleryFile; eager?: boolean; fav: boolean; allowDownload: boolean; watermark?: string; onOpen: () => void; onFav: () => void }) {
  const [loaded, setLoaded] = useState(false)
  const videoRef = useRef<HTMLVideoElement>(null)
  const ratio = file.width && file.height ? file.width / file.height : file.type === 'video' ? 16 / 9 : 1

  return (
    <div
      className="on-photo group relative mb-1.5 break-inside-avoid overflow-hidden bg-fog"
      style={{ aspectRatio: String(ratio) }}
      onMouseEnter={() => file.type === 'video' && videoRef.current?.play().catch(() => null)}
      onMouseLeave={() => {
        const v = videoRef.current
        if (v) {
          v.pause()
          v.currentTime = 0
        }
      }}
    >
      <button onClick={onOpen} className="absolute inset-0 size-full cursor-zoom-in" aria-label={`Ver ${file.name}`}>
        {file.thumb ? (
          <img
            src={file.thumb}
            alt={file.name}
            loading={eager ? 'eager' : 'lazy'}
            fetchPriority={eager ? 'high' : 'auto'}
            decoding="async"
            ref={(el) => {
              if (el?.complete && el.naturalWidth) setLoaded(true)
            }}
            onLoad={() => setLoaded(true)}
            onError={() => setLoaded(true)}
            className={`size-full object-cover transition-all duration-700 ease-(--ease-out-expo) group-hover:scale-[1.03] ${loaded ? 'opacity-100' : 'opacity-0'}`}
          />
        ) : (
          <span className="grid size-full place-items-center p-4 text-center text-xs text-muted">
            <span>
              <FileIcon className="mx-auto mb-2 size-6" />
              {file.name}
            </span>
          </span>
        )}
        {!loaded && file.thumb && <span className="skeleton absolute inset-0" />}
        {watermark && <Watermark text={watermark} />}
        {file.type === 'video' && (
          <>
            <video ref={videoRef} src={file.src} muted loop playsInline preload="none" className="pointer-events-none absolute inset-0 size-full object-cover opacity-0 transition-opacity duration-500 group-hover:opacity-100" />
            <span className="absolute inset-0 grid place-items-center">
              <span className="grid size-12 place-items-center rounded-full bg-paper/85 text-ink backdrop-blur transition group-hover:scale-75 group-hover:opacity-0">
                <Play className="ml-0.5 size-5 fill-current" />
              </span>
            </span>
            {file.duration ? (
              <span className="absolute right-2 bottom-2 rounded-full bg-ink/60 px-2 py-0.5 font-mono text-[11px] text-paper backdrop-blur">{formatClock(file.duration)}</span>
            ) : null}
          </>
        )}
      </button>

      {/* Acciones al pasar el cursor (siempre visibles en favoritas) */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-end gap-1 bg-gradient-to-t from-ink/50 to-transparent p-2 opacity-0 transition group-hover:opacity-100 max-sm:opacity-100 max-sm:bg-none">
        {allowDownload && file.download && (
          <a href={file.download} onClick={(e) => e.stopPropagation()} className="pointer-events-auto grid size-9 place-items-center rounded-full text-paper transition hover:bg-paper/20 max-sm:hidden" aria-label="Descargar">
            <Download className="size-4" />
          </a>
        )}
        <button
          onClick={(e) => {
            e.stopPropagation()
            onFav()
          }}
          className="pointer-events-auto grid size-9 place-items-center rounded-full text-paper transition hover:bg-paper/20"
          aria-label={fav ? 'Quitar de favoritas' : 'Agregar a favoritas'}
        >
          <Heart className={`size-4 drop-shadow ${fav ? 'fill-current' : ''}`} />
        </button>
      </div>
      {fav && (
        <span className="pointer-events-none absolute top-2 right-2 grid size-7 place-items-center rounded-full bg-paper text-ink shadow group-hover:opacity-0 max-sm:hidden">
          <Heart className="size-3.5 fill-current" />
        </span>
      )}
    </div>
  )
}

/* ───────────────────────────── Visor ───────────────────────────── */

function Lightbox({
  files,
  index,
  setIndex,
  playing,
  setPlaying,
  favorites,
  onFav,
  allowDownload,
  watermark,
}: {
  watermark?: string
  files: GalleryFile[]
  index: number
  setIndex: (i: number | null) => void
  playing: boolean
  setPlaying: (v: boolean) => void
  favorites: Set<string>
  onFav: (id: string) => void
  allowDownload: boolean
}) {
  const [dir, setDir] = useState(0)
  const file = files[index]
  const fav = favorites.has(file.id)

  const go = useCallback(
    (delta: number, loop = false) => {
      let next = index + delta
      if (next < 0 || next >= files.length) {
        if (!loop) return
        next = (next + files.length) % files.length
      }
      setDir(delta)
      setIndex(next)
    },
    [index, files.length, setIndex],
  )

  const close = useCallback(() => {
    setPlaying(false)
    setIndex(null)
  }, [setIndex, setPlaying])

  // Presentación automática
  useEffect(() => {
    if (!playing || file.type === 'video') return
    const t = setTimeout(() => go(1, true), SLIDE_MS)
    return () => clearTimeout(t)
  }, [playing, index, file.type, go])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
      if (e.key === 'ArrowRight') go(1)
      if (e.key === 'ArrowLeft') go(-1)
      if (e.key === ' ') {
        e.preventDefault()
        setPlaying(!playing)
      }
      if (e.key.toLowerCase() === 'f') onFav(file.id)
    }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [go, close, playing, setPlaying, onFav, file.id])

  useEffect(() => {
    for (const n of [files[index + 1], files[index - 1]]) if (n?.type === 'image') new Image().src = n.large ?? n.src
  }, [index, files])

  return (
    <motion.div
      className="on-photo fixed inset-0 z-50 flex flex-col bg-[#0b0b0b] text-paper"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3 }}
      role="dialog"
      aria-modal="true"
    >
      <div className="flex h-16 shrink-0 items-center justify-between gap-3 px-3 sm:px-6">
        <p className="font-mono text-xs text-paper/60 tabular-nums">
          {index + 1} / {files.length}
        </p>
        <div className="flex items-center gap-1">
          <LbButton label={fav ? 'Quitar de favoritas' : 'Favorita'} onClick={() => onFav(file.id)}>
            <Heart className={`size-5 ${fav ? 'fill-current' : ''}`} />
          </LbButton>
          {allowDownload && file.download && (
            <a href={file.download} className="grid size-11 place-items-center rounded-full transition hover:bg-paper/10" title={`Descargar · ${formatBytes(file.size)}`} aria-label="Descargar">
              <Download className="size-5" />
            </a>
          )}
          <LbButton label="Volver a la galería" onClick={close}>
            <X className="size-5" />
          </LbButton>
        </div>
      </div>

      <div className="relative min-h-0 flex-1">
        <AnimatePresence initial={false} custom={dir} mode="popLayout">
          <motion.div
            key={file.id}
            custom={dir}
            initial={{ opacity: 0, x: playing ? 0 : dir * 60 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: playing ? 0 : dir * -60 }}
            transition={{ duration: playing ? 0.9 : 0.4, ease }}
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.6}
            onDragEnd={(_, info) => {
              if (info.offset.x < -80 || info.velocity.x < -500) go(1)
              else if (info.offset.x > 80 || info.velocity.x > 500) go(-1)
            }}
            className="absolute inset-0 flex items-center justify-center px-2 sm:px-20"
          >
            {file.type === 'image' ? (
              <span className="relative inline-grid max-h-full max-w-full" onContextMenu={(e) => watermark && e.preventDefault()}>
                <img src={file.large ?? file.src} alt={file.name} draggable={false} className="max-h-[calc(100dvh-9rem)] max-w-full object-contain select-none" style={{ backgroundImage: file.thumb ? `url(${file.thumb})` : undefined, backgroundSize: 'cover' }} />
                {watermark && <Watermark text={watermark} />}
              </span>
            ) : file.type === 'video' ? (
              <video src={file.src} poster={file.thumb ?? undefined} controls autoPlay playsInline onEnded={() => playing && go(1, true)} className="max-h-full max-w-full bg-ink" />
            ) : (
              <div className="text-center">
                <FileIcon className="mx-auto size-10" />
                <p className="mt-4 font-medium">{file.name}</p>
                {file.download && <a href={file.download} className="btn mt-6 bg-paper text-ink"><Download className="size-4" /> Descargar</a>}
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="flex h-20 shrink-0 items-center justify-center gap-2">
        <LbButton label="Anterior" onClick={() => go(-1)} disabled={index === 0}>
          <ChevronLeft className="size-6" />
        </LbButton>
        <button
          onClick={() => setPlaying(!playing)}
          className="flex h-11 items-center gap-2 rounded-full border border-paper/25 px-5 text-xs tracking-[0.2em] uppercase transition hover:bg-paper hover:text-ink"
        >
          {playing ? <Pause className="size-4" /> : <Play className="size-4" />}
          {playing ? 'Pausa' : 'Presentación'}
        </button>
        <LbButton label="Siguiente" onClick={() => go(1)} disabled={index === files.length - 1}>
          <ChevronRight className="size-6" />
        </LbButton>
      </div>
      {playing && (
        <motion.div key={`${file.id}-bar`} className="absolute bottom-0 left-0 h-0.5 bg-paper/70" initial={{ width: '0%' }} animate={{ width: '100%' }} transition={{ duration: SLIDE_MS / 1000, ease: 'linear' }} />
      )}
    </motion.div>
  )
}

function LbButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button onClick={onClick} disabled={disabled} title={label} aria-label={label} className="grid size-11 place-items-center rounded-full transition hover:bg-paper/10 disabled:opacity-25">
      {children}
    </button>
  )
}

function ReviewBox({ slug, studioName }: { slug: string; studioName: string }) {
  const [rating, setRating] = useState(0)
  const [text, setText] = useState('')
  const [name, setName] = useState('')
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle')
  const [error, setError] = useState<string | null>(null)
  if (state === 'sent')
    return (
      <p className="flex items-center gap-2 text-sm text-muted">
        <Check className="size-4" /> ¡Gracias por tu reseña!
      </p>
    )
  return (
    <form
      className="w-full max-w-md border border-line p-6 text-center"
      onSubmit={async (e) => {
        e.preventDefault()
        setState('sending')
        setError(null)
        const res = await fetch(`/api/g/${slug}/review`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rating, text, name }) })
        if (res.ok) setState('sent')
        else {
          setError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? 'No se pudo enviar')
          setState('idle')
        }
      }}
    >
      <p className="text-[11px] tracking-[0.25em] text-muted uppercase">¿Cómo fue tu experiencia con {studioName}?</p>
      <div className="mt-4 flex justify-center gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button type="button" key={n} onClick={() => setRating(n)} aria-label={`${n} estrellas`} className="p-1">
            <Star className={`size-6 transition ${n <= rating ? 'fill-ink text-ink' : 'text-line hover:text-muted'}`} />
          </button>
        ))}
      </div>
      {rating > 0 && (
        <div className="mt-4 space-y-2 text-left">
          <textarea className="input min-h-24 py-3" placeholder="Cuéntanos en pocas palabras" value={text} onChange={(e) => setText(e.target.value)} maxLength={600} />
          <input className="input" placeholder="Tu nombre (opcional)" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
          {error && <p className="text-sm text-bad">{error}</p>}
          <button className="btn-primary h-11 w-full" disabled={text.trim().length < 5 || state === 'sending'}>
            {state === 'sending' ? <Loader2 className="size-4 animate-spin" /> : 'Enviar reseña'}
          </button>
        </div>
      )}
    </form>
  )
}

/** Portada: muestra la miniatura al instante y cambia a la versión mediana (o la original) cuando ya cargó. */
function CoverImage({ thumb, full, sized }: { thumb: string; full: string | null; sized: boolean }) {
  const [fullReady, setFullReady] = useState(false)
  useEffect(() => {
    // La mediana (≈400 KB) se carga siempre; la original pesada solo en pantallas grandes.
    if (!full || (!sized && window.innerWidth * (window.devicePixelRatio || 1) <= 1400)) return
    const img = new Image()
    img.onload = () => setFullReady(true)
    img.src = full
    return () => {
      img.onload = null
    }
  }, [full])
  return (
    <>
      <motion.img
        src={thumb}
        alt=""
        fetchPriority="high"
        initial={{ scale: 1.08, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 1.2, ease }}
        className="absolute inset-0 size-full object-cover"
      />
      {fullReady && full && (
        <motion.img src={full} alt="" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.6 }} className="absolute inset-0 size-full object-cover" />
      )}
    </>
  )
}
