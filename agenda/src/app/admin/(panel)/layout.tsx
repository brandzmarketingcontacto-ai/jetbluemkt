import { Logo } from '@/components/Logo'
import { isSuperAdmin, requireUser } from '@/lib/auth'
import { isDemoPayments, isDemoStorage } from '@/lib/env'
import { AdminNav } from './AdminNav'

export const dynamic = 'force-dynamic'

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser()
  const demo = [isDemoStorage() && 'almacenamiento local', isDemoPayments() && 'pagos simulados'].filter(Boolean)
  return (
    <div className="min-h-dvh bg-mist/50">
      <header className="sticky top-0 z-30 border-b border-line bg-paper/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-5">
          <span className="hidden sm:block"><Logo href="/admin" /></span>
          <AdminNav handle={user.handle} displayName={user.displayName} isSuper={isSuperAdmin(user)} />
        </div>
      </header>
      {demo.length > 0 && (
        <div className="border-b border-line bg-paper">
          <p className="mx-auto max-w-6xl px-5 py-2 text-xs text-muted">
            <span className="mr-2 rounded-full bg-warn/10 px-2 py-0.5 font-medium text-warn">Modo demo</span>
            Usando {demo.join(' y ')}. Configura las variables de entorno para producción.
          </p>
        </div>
      )}
      <main className="mx-auto max-w-6xl px-5 py-8">{children}</main>
    </div>
  )
}
