import Link from 'next/link'
import { Logo } from './Logo'

export function SiteHeader() {
  return (
    <header className="fixed inset-x-0 top-0 z-50">
      <div className="mx-3 mt-3 flex h-14 max-w-6xl items-center justify-between rounded-full border border-line/70 bg-paper/75 pr-2 pl-5 backdrop-blur-xl sm:mx-6 lg:mx-auto">
        <Logo />
        <nav className="hidden items-center gap-7 text-sm text-muted md:flex">
          <a href="#servicios" className="transition hover:text-ink">Servicios</a>
          <a href="#proceso" className="transition hover:text-ink">Proceso</a>
          <a href="#entregas" className="transition hover:text-ink">Entregas</a>
        </nav>
        <Link href="/reservar" className="btn-primary btn-sm">
          Reservar
        </Link>
      </div>
    </header>
  )
}
