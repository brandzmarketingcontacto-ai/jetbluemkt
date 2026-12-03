
import { AnimatePresence, motion } from 'motion/react'
import { ArrowUpRight, Building2, Check, Copy, KeyRound, Loader2, Plus, Search, ShieldCheck, User, UserCheck, UserX, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { formatDateShort } from '@/lib/dates'
import { initials, platform, slugifyHandle, type ProfileKind } from '@/lib/model'
import { siteOrigin } from '@/lib/nav'

export type UserRow = {
  id: string
  handle: string
  displayName: string
  kind: ProfileKind
  email: string
  createdAt: string
  suspended: boolean
  isSuper: boolean
  bookings: number
  galleries: number
}

type Credentials = { name: string; login: string; password: string; link: string }

export function SuperPanel({ initial }: { initial: UserRow[] }) {
  const [users, setUsers] = useState(initial)
  const [query, setQuery] = useState('')
  const [creating, setCreating] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [creds, setCreds] = useState<Credentials | null>(null)
  const [error, setError] = useState<string | null>(null)

  const stats = useMemo(
    () => ({
      users: users.length,
      active: users.filter((u) => !u.suspended).length,
      bookings: users.reduce((s, u) => s + u.bookings, 0),
      galleries: users.reduce((s, u) => s + u.galleries, 0),
    }),
    [users],
  )

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return users.filter((u) => !q || `${u.displayName} ${u.handle} ${u.email}`.toLowerCase().includes(q))
  }, [users, query])

  async function toggleSuspend(u: UserRow) {
    if (!u.suspended && !confirm(`¿Desactivar a ${u.displayName}? No podrá entrar y su página dejará de mostrarse.`)) return
    setBusy(u.id)
    const res = await fetch(`/api/super/users/${u.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ suspended: !u.suspended }),
    })
    if (res.ok) setUsers((all) => all.map((x) => (x.id === u.id ? { ...x, suspended: !u.suspended } : x)))
    else setError((await res.json()).error ?? 'Error')
    setBusy(null)
  }

  async function resetPassword(u: UserRow) {
    if (!confirm(`¿Generar una contraseña nueva para ${u.displayName}? La actual dejará de funcionar.`)) return
    setBusy(u.id)
    const res = await fetch(`/api/super/users/${u.id}/password`, { method: 'POST' })
    const data = await res.json()
    if (res.ok) setCreds({ name: u.displayName, login: u.email, password: data.password, link: `/${u.handle}` })
    else setError(data.error ?? 'Error')
    setBusy(null)
  }

  return (
    <div>
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="eyebrow flex items-center gap-1.5"><ShieldCheck className="size-3.5" /> Super admin</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">Usuarios de {platform.domain}</h1>
        </div>
        <button onClick={() => setCreating(true)} className="btn-primary self-start">
          <Plus className="size-4" /> Crear cuenta
        </button>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Cuentas" value={stats.users} dark />
        <Stat label="Activas" value={stats.active} />
        <Stat label="Reservas totales" value={stats.bookings} />
        <Stat label="Entregas totales" value={stats.galleries} />
      </div>

      <label className="relative mt-8 block sm:w-80">
        <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-subtle" />
        <input className="input h-10 rounded-full pl-10 text-sm" placeholder="Buscar por nombre, link o correo" value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>

      {error && (
        <p className="mt-4 flex items-center justify-between rounded-2xl border border-bad/20 bg-bad/5 px-4 py-3 text-sm text-bad">
          {error}
          <button onClick={() => setError(null)} aria-label="Cerrar"><X className="size-4" /></button>
        </p>
      )}

      <div className="card mt-4 divide-y divide-line overflow-hidden">
        {visible.length === 0 && <p className="px-5 py-12 text-center text-sm text-muted">Sin resultados.</p>}
        {visible.map((u) => (
          <div key={u.id} className={`flex flex-col gap-4 px-5 py-4 md:flex-row md:items-center ${u.suspended ? 'bg-mist/60' : ''}`}>
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <span className={`grid size-11 shrink-0 place-items-center rounded-2xl text-sm font-semibold ${u.suspended ? 'bg-fog text-muted' : 'bg-ink text-paper'}`}>
                {initials(u.displayName)}
              </span>
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 font-medium">
                  <span className="truncate">{u.displayName}</span>
                  {u.isSuper && <span className="chip h-5 border-ink bg-ink px-2 text-[10px] text-paper">Super admin</span>}
                  {u.suspended && <span className="chip h-5 px-2 text-[10px] text-bad">Desactivada</span>}
                  <span className="chip h-5 px-2 text-[10px]">
                    {u.kind === 'brand' ? <Building2 className="size-3" /> : <User className="size-3" />}
                    {u.kind === 'brand' ? 'Marca' : 'Personal'}
                  </span>
                </p>
                <p className="truncate text-sm text-muted">
                  {u.email} · <span className="font-mono">/{u.handle}</span>
                </p>
              </div>
            </div>
            <div className="flex items-center gap-5 text-sm md:w-64 md:justify-end">
              <span><span className="font-semibold tabular-nums">{u.bookings}</span> <span className="text-muted">reservas</span></span>
              <span><span className="font-semibold tabular-nums">{u.galleries}</span> <span className="text-muted">entregas</span></span>
              <span className="hidden text-xs text-subtle lg:inline">{formatDateShort(u.createdAt.slice(0, 10))}</span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {busy === u.id && <Loader2 className="size-4 animate-spin text-muted" />}
              <a href={`/${u.handle}`} target="_blank" rel="noreferrer" className="btn-ghost btn-sm h-9" title="Ver página">
                <ArrowUpRight className="size-4" />
              </a>
              {!u.isSuper && (
                <>
                  <button onClick={() => resetPassword(u)} className="btn-ghost btn-sm h-9" title="Nueva contraseña">
                    <KeyRound className="size-4" />
                  </button>
                  <button
                    onClick={() => toggleSuspend(u)}
                    className={`btn btn-sm h-9 border ${u.suspended ? 'border-ink text-ink hover:bg-ink hover:text-paper' : 'border-line text-bad hover:border-bad'}`}
                    title={u.suspended ? 'Activar' : 'Desactivar'}
                  >
                    {u.suspended ? <UserCheck className="size-4" /> : <UserX className="size-4" />}
                    <span className="hidden sm:inline">{u.suspended ? 'Activar' : 'Desactivar'}</span>
                  </button>
                </>
              )}
            </div>
          </div>
        ))}
      </div>

      <AnimatePresence>
        {creating && (
          <CreateUserModal
            onClose={() => setCreating(false)}
            onCreated={(row, password) => {
              setUsers((all) => [row, ...all])
              setCreating(false)
              setCreds({ name: row.displayName, login: row.email, password, link: `/${row.handle}` })
            }}
          />
        )}
        {creds && <CredentialsModal creds={creds} onClose={() => setCreds(null)} />}
      </AnimatePresence>
    </div>
  )
}

function Stat({ label, value, dark }: { label: string; value: number; dark?: boolean }) {
  return (
    <div className={`rounded-3xl p-5 ${dark ? 'bg-ink text-paper' : 'border border-line bg-paper'}`}>
      <p className={`text-xs ${dark ? 'text-paper/60' : 'text-muted'}`}>{label}</p>
      <p className="mt-6 text-3xl font-semibold tracking-tight tabular-nums">{value}</p>
    </div>
  )
}

function Modal({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <motion.div
      className="fixed inset-0 z-50 grid place-items-end bg-ink/30 p-3 backdrop-blur-sm sm:place-items-center"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        onClick={(e) => e.stopPropagation()}
        initial={{ y: 40, opacity: 0, scale: 0.98 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        exit={{ y: 20, opacity: 0 }}
        transition={{ type: 'spring', bounce: 0.15, duration: 0.5 }}
        className="w-full max-w-md rounded-[28px] bg-paper p-6 shadow-2xl"
      >
        {children}
      </motion.div>
    </motion.div>
  )
}

function CreateUserModal({ onClose, onCreated }: { onClose: () => void; onCreated: (row: UserRow, password: string) => void }) {
  const [form, setForm] = useState({ displayName: '', kind: 'personal' as ProfileKind, handle: '', email: '', password: '' })
  const [handleTouched, setHandleTouched] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    const res = await fetch('/api/super/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    })
    const data = await res.json()
    if (!res.ok) {
      setError(data.error ?? 'No se pudo crear')
      setLoading(false)
      return
    }
    onCreated({ ...data.user, suspended: false, isSuper: false, bookings: 0, galleries: 0 }, data.password)
  }

  return (
    <Modal onClose={onClose}>
      <form onSubmit={submit}>
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold tracking-tight">Crear cuenta</h2>
          <button type="button" onClick={onClose} className="grid size-9 place-items-center rounded-full hover:bg-mist" aria-label="Cerrar">
            <X className="size-4" />
          </button>
        </div>
        <div className="mt-5 space-y-4">
          <div className="grid grid-cols-2 gap-2 rounded-2xl bg-mist p-1">
            {(
              [
                ['personal', 'Personal', User],
                ['brand', 'Marca', Building2],
              ] as const
            ).map(([k, label, Icon]) => (
              <button
                key={k}
                type="button"
                onClick={() => setForm({ ...form, kind: k })}
                className={`flex h-10 items-center justify-center gap-2 rounded-xl text-sm font-medium transition ${form.kind === k ? 'bg-paper text-ink shadow-sm' : 'text-muted'}`}
              >
                <Icon className="size-4" /> {label}
              </button>
            ))}
          </div>
          <div>
            <label className="label">{form.kind === 'brand' ? 'Nombre de la marca' : 'Nombre'}</label>
            <input
              className="input"
              autoFocus
              value={form.displayName}
              onChange={(e) =>
                setForm({ ...form, displayName: e.target.value, handle: handleTouched ? form.handle : slugifyHandle(e.target.value) })
              }
            />
          </div>
          <div>
            <label className="label">Link</label>
            <div className="flex h-12 items-center rounded-2xl border border-line px-4 focus-within:border-ink">
              <span className="font-mono text-sm text-muted">{platform.domain}/</span>
              <input
                className="min-w-0 flex-1 bg-transparent font-mono text-sm outline-none"
                value={form.handle}
                onChange={(e) => {
                  setHandleTouched(true)
                  setForm({ ...form, handle: slugifyHandle(e.target.value) })
                }}
              />
            </div>
          </div>
          <div>
            <label className="label">Correo (para entrar)</label>
            <input className="input" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
          <div>
            <label className="label">Contraseña <span className="text-subtle">(vacío = generar una)</span></label>
            <input className="input" type="text" autoComplete="off" placeholder="Mínimo 8 caracteres" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          </div>
        </div>
        {error && <p className="mt-3 text-sm text-bad">{error}</p>}
        <button className="btn-primary mt-6 h-12 w-full" disabled={!form.displayName || !form.handle || !form.email || loading}>
          {loading ? <Loader2 className="size-4 animate-spin" /> : 'Crear cuenta'}
        </button>
      </form>
    </Modal>
  )
}

function CredentialsModal({ creds, onClose }: { creds: Credentials; onClose: () => void }) {
  const [copied, setCopied] = useState(false)
  const origin = typeof window !== 'undefined' ? siteOrigin() : ''
  const text = `Tu cuenta en ${platform.domain}\nEntrar: ${origin}/entrar\nCorreo: ${creds.login}\nContraseña: ${creds.password}\nTu link: ${origin}${creds.link}`
  return (
    <Modal onClose={onClose}>
      <span className="grid size-12 place-items-center rounded-2xl bg-ink text-paper"><KeyRound className="size-5" /></span>
      <h2 className="mt-5 text-xl font-semibold tracking-tight">Acceso de {creds.name}</h2>
      <p className="mt-1 text-sm text-muted">Comparte estos datos. La contraseña no se volverá a mostrar.</p>
      <dl className="mt-5 divide-y divide-line rounded-2xl border border-line text-sm">
        {[
          ['Entrar en', `${origin}/entrar`],
          ['Correo', creds.login],
          ['Contraseña', creds.password],
          ['Link', `${origin}${creds.link}`],
        ].map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 px-4 py-3">
            <dt className="text-muted">{k}</dt>
            <dd className="truncate font-mono font-medium">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-6 flex gap-2">
        <button
          onClick={async () => {
            await navigator.clipboard.writeText(text).catch(() => null)
            setCopied(true)
          }}
          className="btn-ghost flex-1"
        >
          {copied ? <Check className="size-4" /> : <Copy className="size-4" />} {copied ? 'Copiado' : 'Copiar todo'}
        </button>
        <button onClick={onClose} className="btn-primary flex-1">Listo</button>
      </div>
    </Modal>
  )
}
