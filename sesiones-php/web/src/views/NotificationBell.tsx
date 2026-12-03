import Link from 'next/link'
import { AnimatePresence, motion } from 'motion/react'
import { Bell, BellRing, Check, Loader2, Smartphone } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'

type Item = { id: number; type: string; title: string; body: string; url: string; read: boolean; createdAt: string }
type Data = { notifications: Item[]; unread: number; pushDevices: number }

function ago(iso: string) {
  const s = Math.max(1, (Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 60) return 'ahora'
  if (s < 3600) return `hace ${Math.floor(s / 60)} min`
  if (s < 86400) return `hace ${Math.floor(s / 3600)} h`
  return `hace ${Math.floor(s / 86400)} d`
}

const b64ToBytes = (b64: string) => {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4)
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}

const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent)
const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true

/** Campanita de avisos + activar notificaciones push en este dispositivo. */
export function NotificationBell() {
  const [data, setData] = useState<Data | null>(null)
  const [open, setOpen] = useState(false)
  const [pushState, setPushState] = useState<'unknown' | 'on' | 'off' | 'unsupported' | 'ios-install' | 'denied'>('unknown')
  const [busy, setBusy] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  const load = useCallback(() => {
    fetch('/api/admin/notifications')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setData(d))
      .catch(() => null)
  }, [])

  useEffect(() => {
    load()
    const t = setInterval(load, 60_000)
    return () => clearInterval(t)
  }, [load])

  useEffect(() => {
    ;(async () => {
      if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
        return setPushState(isIos() && !isStandalone() ? 'ios-install' : 'unsupported')
      }
      if (Notification.permission === 'denied') return setPushState('denied')
      const reg = await navigator.serviceWorker.getRegistration()
      const sub = await reg?.pushManager.getSubscription()
      setPushState(sub ? 'on' : 'off')
    })().catch(() => setPushState('unsupported'))
  }, [])

  useEffect(() => {
    if (!open) return
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [open])

  async function enablePush() {
    setBusy(true)
    try {
      const perm = await Notification.requestPermission()
      if (perm !== 'granted') {
        setPushState(perm === 'denied' ? 'denied' : 'off')
        return
      }
      const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register('/sw.js'))
      await navigator.serviceWorker.ready
      const { key } = await (await fetch('/api/push/key')).json()
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key) })
      await fetch('/api/admin/push/subscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(sub.toJSON()) })
      setPushState('on')
      load()
    } catch {
      setPushState('off')
    } finally {
      setBusy(false)
    }
  }

  const unread = data?.unread ?? 0

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => {
          const next = !open
          setOpen(next)
          if (next && unread > 0) {
            fetch('/api/admin/notifications/read', { method: 'POST' }).then(() => setTimeout(load, 400))
          }
        }}
        className="relative grid size-10 place-items-center rounded-full text-muted transition hover:bg-mist hover:text-ink"
        aria-label={`Avisos${unread ? ` (${unread} sin leer)` : ''}`}
        title="Avisos"
      >
        {unread > 0 ? <BellRing className="size-4 text-ink" /> : <Bell className="size-4" />}
        {unread > 0 && (
          <span className="absolute top-1.5 right-1.5 grid min-w-4 place-items-center rounded-full bg-bad px-1 text-[10px] leading-4 font-semibold text-white tabular-nums">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
            className="absolute top-12 right-0 z-50 w-[min(92vw,380px)] overflow-hidden rounded-3xl border border-line bg-paper shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <p className="text-sm font-semibold">Avisos</p>
              {data && data.pushDevices > 0 && <span className="text-[11px] text-muted">{data.pushDevices} dispositivo{data.pushDevices > 1 ? 's' : ''} con push</span>}
            </div>

            {pushState !== 'on' && pushState !== 'unknown' && (
              <div className="border-b border-line bg-mist/60 px-4 py-3">
                <p className="flex items-center gap-2 text-sm font-medium">
                  <Smartphone className="size-4" /> Avisos en tu celular
                </p>
                {pushState === 'off' && (
                  <>
                    <p className="mt-1 text-xs text-muted">Recibe reservas, pagos y contratos firmados al momento.</p>
                    <button onClick={enablePush} disabled={busy} className="btn-primary btn-sm mt-2 h-8">
                      {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Bell className="size-3.5" />} Activar en este dispositivo
                    </button>
                  </>
                )}
                {pushState === 'ios-install' && (
                  <p className="mt-1 text-xs text-muted">
                    En iPhone: toca <span className="font-medium text-ink">Compartir → Agregar a inicio</span>, abre Sesiones desde el ícono y activa los avisos aquí.
                  </p>
                )}
                {pushState === 'denied' && <p className="mt-1 text-xs text-muted">Bloqueaste las notificaciones. Actívalas en los ajustes del navegador para este sitio.</p>}
                {pushState === 'unsupported' && <p className="mt-1 text-xs text-muted">Este navegador no admite avisos push. Usa Chrome en Android o instala la app en iPhone.</p>}
              </div>
            )}

            <ul className="max-h-[60dvh] divide-y divide-line overflow-y-auto">
              {!data && (
                <li className="grid h-24 place-items-center">
                  <Loader2 className="size-4 animate-spin text-muted" />
                </li>
              )}
              {data?.notifications.length === 0 && <li className="px-4 py-10 text-center text-sm text-muted">Sin avisos por ahora.</li>}
              {data?.notifications.map((n) => (
                <li key={n.id}>
                  <Link href={n.url} onClick={() => setOpen(false)} className="flex gap-3 px-4 py-3 transition hover:bg-mist/60">
                    <span className={`mt-1.5 size-2 shrink-0 rounded-full ${n.read ? 'bg-transparent' : 'bg-ink'}`} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">{n.title}</span>
                      {n.body && <span className="block truncate text-xs text-muted">{n.body}</span>}
                      <span className="mt-0.5 block text-[11px] text-subtle">{ago(n.createdAt)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            {pushState === 'on' && (
              <p className="flex items-center gap-1.5 border-t border-line px-4 py-2.5 text-[11px] text-muted">
                <Check className="size-3" /> Avisos push activos en este dispositivo
              </p>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
