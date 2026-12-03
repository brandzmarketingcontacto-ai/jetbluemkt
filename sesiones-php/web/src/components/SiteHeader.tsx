import Link from 'next/link'
import { Logo } from './Logo'
import { ThemeToggle } from './ThemeToggle'

export function SiteHeader() {
  return (
    <header className="fixed inset-x-0 top-0 z-50">
      <div className="mx-3 mt-3 flex h-14 max-w-6xl items-center justify-between rounded-full border border-line/70 bg-paper/75 pr-2 pl-5 backdrop-blur-xl sm:mx-6 lg:mx-auto">
        <Logo />
        <nav className="hidden items-center gap-7 text-sm text-muted md:flex">
          <a href="/#funciones" className="transition hover:text-ink">Funciones</a>
          <a href="/#reservas" className="transition hover:text-ink">Reservas</a>
          <a href="/#precios" className="transition hover:text-ink">Precio</a>
          <a href="/#preguntas" className="transition hover:text-ink">Preguntas</a>
        </nav>
        <div className="flex items-center gap-1">
          <ThemeToggle />
          <Link href="/entrar" className="btn btn-sm hidden text-muted hover:text-ink sm:inline-flex">
            Entrar
          </Link>
          <Link href="/registro" className="btn-primary btn-sm">
            Prueba gratis
          </Link>
        </div>
      </div>
    </header>
  )
}
