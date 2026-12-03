
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { motion } from 'motion/react'
import { ArrowUpRight, LogOut } from 'lucide-react'
import { initials } from '@/lib/model'
import { ThemeToggle } from '@/components/ThemeToggle'
import { NotificationBell } from './NotificationBell'
import { hardNavigate } from '@/lib/nav'

const tabs = [
  { href: '/admin', label: 'Agenda' },
  { href: '/admin/entregas', label: 'Entregas' },
  { href: '/admin/cobros', label: 'Cobros' },
  { href: '/admin/finanzas', label: 'Finanzas' },
  { href: '/admin/perfil', label: 'Perfil' },
]

export function AdminNav({ handle, displayName, isSuper }: { handle: string; displayName: string; isSuper?: boolean }) {
  const pathname = usePathname()
  const items = isSuper ? [...tabs, { href: '/admin/super', label: 'Super' }] : tabs
  return (
    <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:justify-end">
      <nav className="flex rounded-full bg-mist p-1">
        {items.map((t) => {
          const active = t.href === '/admin' ? pathname === '/admin' : pathname.startsWith(t.href)
          return (
            <Link
              key={t.href}
              href={t.href}
              className={`relative rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors sm:px-4 ${active ? 'text-paper' : 'text-muted hover:text-ink'}`}
            >
              {active && <motion.span layoutId="admin-tab" className="absolute inset-0 rounded-full bg-ink" transition={{ type: 'spring', bounce: 0.15, duration: 0.5 }} />}
              <span className="relative">{t.label}</span>
            </Link>
          )
        })}
      </nav>
      <div className="flex items-center gap-1">
        <a href={`/${handle}`} target="_blank" rel="noreferrer" className="btn-ghost btn-sm hidden h-9 md:inline-flex" title="Ver mi página pública">
          <span className="grid size-5 place-items-center rounded-md bg-ink text-[9px] font-bold text-paper">{initials(displayName)}</span>
          /{handle} <ArrowUpRight className="size-3.5" />
        </a>
        <NotificationBell />
        <ThemeToggle />
        <button
          onClick={async () => {
            await fetch('/api/auth/logout', { method: 'POST' })
            hardNavigate('/entrar')
          }}
          className="grid size-10 place-items-center rounded-full text-muted transition hover:bg-mist hover:text-ink"
          aria-label="Cerrar sesión"
          title="Cerrar sesión"
        >
          <LogOut className="size-4" />
        </button>
      </div>
    </div>
  )
}
