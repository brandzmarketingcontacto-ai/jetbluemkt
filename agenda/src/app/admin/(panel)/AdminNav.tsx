'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { motion } from 'motion/react'
import { LogOut } from 'lucide-react'

const tabs = [
  { href: '/admin', label: 'Agenda' },
  { href: '/admin/entregas', label: 'Entregas' },
]

export function AdminNav() {
  const pathname = usePathname()
  return (
    <div className="flex items-center gap-2">
      <nav className="flex rounded-full bg-mist p-1">
        {tabs.map((t) => {
          const active = t.href === '/admin' ? pathname === '/admin' : pathname.startsWith(t.href)
          return (
            <Link
              key={t.href}
              href={t.href}
              className={`relative rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${active ? 'text-paper' : 'text-muted hover:text-ink'}`}
            >
              {active && (
                <motion.span layoutId="admin-tab" className="absolute inset-0 rounded-full bg-ink" transition={{ type: 'spring', bounce: 0.15, duration: 0.5 }} />
              )}
              <span className="relative">{t.label}</span>
            </Link>
          )
        })}
      </nav>
      <button
        onClick={async () => {
          await fetch('/api/admin/logout', { method: 'POST' })
          window.location.href = '/admin/login'
        }}
        className="grid size-10 place-items-center rounded-full text-muted transition hover:bg-mist hover:text-ink"
        aria-label="Cerrar sesión"
        title="Cerrar sesión"
      >
        <LogOut className="size-4" />
      </button>
    </div>
  )
}
