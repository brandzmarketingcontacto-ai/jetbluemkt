import { AnimatePresence, motion } from 'motion/react'
import { ChevronUp, Eye } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { demoGallerySlug, demoHandle } from './mock'

const SCREENS = [
  ['/', 'Inicio'],
  [`/${demoHandle}`, 'Tarjeta + reserva'],
  [`/g/${demoGallerySlug}`, 'Galería del cliente'],
  ['/admin', 'Panel · Agenda'],
  ['/admin/entregas', 'Panel · Entregas'],
  ['/admin/cobros', 'Panel · Cobros'],
  ['/admin/finanzas', 'Panel · Finanzas'],
  ['/admin/perfil', 'Panel · Perfil'],
  ['/admin/plan', 'Panel · Mi plan'],
  ['/p/DemoAlbum0000001', 'Link de cobro (cliente)'],
  ['/admin/super', 'Super admin'],
  ['/registro', 'Registro'],
] as const

/** Conecta la navegación de la app con la demo de una sola página. */
export function DemoShell() {
  const navigate = useNavigate()
  const location = useLocation()
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const w = window as Window & { __appNavigate?: (u: string) => void; __appReload?: () => void; __siteOrigin?: string; __currentPath?: string }
    w.__siteOrigin = 'https://sesiones.site'
    w.__appNavigate = (u: string) => navigate(u.replace(/^https?:\/\/[^/]+/, ''))
    w.__appReload = () => window.dispatchEvent(new Event('app:refresh'))
    // Los enlaces internos (<a href="/…">) navegan dentro de la demo.
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement).closest('a')
      const href = a?.getAttribute('href')
      if (!a || !href || !href.startsWith('/') || href.startsWith('//') || href.startsWith('/api/')) return
      e.preventDefault()
      navigate(href)
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [navigate])

  useEffect(() => {
    ;(window as Window & { __currentPath?: string }).__currentPath = location.pathname
    window.scrollTo(0, 0)
  }, [location.pathname])

  return (
    <div className="fixed bottom-4 left-4 z-[70]" style={{ marginBottom: 'env(safe-area-inset-bottom, 0px)' }}>
      <AnimatePresence>
        {open && (
          <motion.nav
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            className="mb-2 w-60 overflow-hidden rounded-2xl border border-line bg-paper p-1.5 shadow-2xl"
          >
            <p className="px-3 pt-2 pb-1 font-mono text-[10px] tracking-[0.18em] text-muted uppercase">Vista previa · datos de ejemplo</p>
            {SCREENS.map(([path, label]) => (
              <button
                key={path}
                onClick={() => {
                  navigate(path)
                  setOpen(false)
                }}
                className={`block w-full rounded-xl px-3 py-2 text-left text-sm transition ${location.pathname === path ? 'bg-ink text-paper' : 'hover:bg-mist'}`}
              >
                {label}
              </button>
            ))}
          </motion.nav>
        )}
      </AnimatePresence>
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex h-10 items-center gap-2 rounded-full bg-ink pr-4 pl-3 text-xs font-medium text-paper shadow-xl"
      >
        {open ? <ChevronUp className="size-4" /> : <Eye className="size-4" />} Pantallas
      </button>
    </div>
  )
}
