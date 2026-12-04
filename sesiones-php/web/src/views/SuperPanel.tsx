
import { AnimatePresence, motion } from 'motion/react'
import { ArrowUpRight, Building2, Check, Copy, KeyRound, Loader2, Plus, Search, ShieldCheck, User, UserCheck, UserX, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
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
  plan?: { id: string; name: string; storageGb: number; until: string | null; daysLeft: number | null; expired: boolean; trial: boolean; billing?: { status: string | null; cycle: string; cancelAtPeriodEnd: boolean } | null }
  usageBytes?: number
}

type PlanOption = { id: string; name: string; storageGb: number }
const gbText = (n: number) => (n / 1024 ** 3 < 1 ? `${Math.round(n / 1024 ** 2)} MB` : `${(n / 1024 ** 3).toFixed(1)} GB`)

type Credentials = { name: string; login: string; password: string; link: string }

export function SuperPanel({ initial, plans = [], cronUrl }: { initial: UserRow[]; plans?: PlanOption[]; cronUrl?: string }) {
  const [users, setUsers] = useState(initial)
  const [query, setQuery] = useState('')
  const [creating, setCreating] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [creds, setCreds] = useState<Credentials | null>(null)
  const [planFor, setPlanFor] = useState<UserRow | null>(null)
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

      <PlatformBilling />
      <MailAccounts />

      {cronUrl && (
        <details className="mt-4 rounded-3xl border border-line p-4 text-sm">
          <summary className="cursor-pointer font-medium">Recordatorios automáticos (cron)</summary>
          <p className="mt-2 text-muted">
            En hPanel → Avanzado → Cron Jobs crea una tarea <b>cada hora</b> con este comando. Manda recordatorios un día antes (a ti y a tu cliente) y te avisa de saldos vencidos.
          </p>
          <code className="mt-2 block rounded-2xl bg-mist p-3 font-mono text-xs break-all">curl -s "{cronUrl}" &gt; /dev/null</code>
        </details>
      )}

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
            {u.plan && !u.isSuper && (
              <button onClick={() => setPlanFor(u)} className="flex shrink-0 flex-col items-start rounded-2xl border border-line px-3 py-1.5 text-left transition hover:border-ink md:w-44" title="Cambiar plan">
                <span className="flex items-center gap-1.5 text-xs font-medium">
                  {u.plan.name}
                  {u.plan.expired && <span className="text-bad">· vencido</span>}
                  {!u.plan.expired && u.plan.daysLeft !== null && <span className="text-muted">· {u.plan.daysLeft} d</span>}
                  {u.plan.billing && ['active', 'trialing'].includes(u.plan.billing.status ?? '') && !u.plan.billing.cancelAtPeriodEnd && <span className="rounded-full bg-ink px-1.5 text-[10px] text-paper">Paga</span>}
                  {u.plan.billing?.status === 'past_due' && <span className="text-warn">· pago falló</span>}
                </span>
                <span className="text-[11px] text-muted tabular-nums">{gbText(u.usageBytes ?? 0)} de {u.plan.storageGb} GB</span>
              </button>
            )}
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
        {planFor && (
          <PlanModal
            user={planFor}
            plans={plans}
            onClose={() => setPlanFor(null)}
            onSaved={(plan) => {
              setUsers((all) => all.map((x) => (x.id === planFor.id ? { ...x, plan } : x)))
              setPlanFor(null)
            }}
          />
        )}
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
      className="fixed inset-0 z-50 grid place-items-end bg-black/50 p-3 backdrop-blur-sm sm:place-items-center"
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

function PlanModal({ user, plans, onClose, onSaved }: { user: UserRow; plans: PlanOption[]; onClose: () => void; onSaved: (p: NonNullable<UserRow['plan']>) => void }) {
  const addMonths = (m: number) => {
    const d = new Date()
    d.setMonth(d.getMonth() + m)
    return d.toISOString().slice(0, 10)
  }
  const [plan, setPlan] = useState(user.plan?.id ?? plans[0]?.id ?? 'trial')
  const [until, setUntil] = useState(user.plan?.until ?? addMonths(1))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  return (
    <Modal onClose={onClose}>
      <h2 className="text-xl font-semibold tracking-tight">Plan de {user.displayName}</h2>
      <p className="mt-1 text-sm text-muted">Mientras los pagos en línea están pendientes, activa aquí el plan cuando el fotógrafo te pague.</p>
      <div className="mt-5 grid gap-2">
        {plans.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setPlan(p.id)}
            className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-left transition ${plan === p.id ? 'border-ink ring-4 ring-ink/5' : 'border-line hover:border-ink/40'}`}
          >
            <span className="text-sm font-medium">{p.name}</span>
            <span className="text-xs text-muted">{p.storageGb >= 1000 ? `${p.storageGb / 1000} TB` : `${p.storageGb} GB`}</span>
          </button>
        ))}
      </div>
      <div className="mt-4">
        <label className="label" htmlFor="plan-until">Vigente hasta</label>
        <input id="plan-until" type="date" className="input" value={until ?? ''} onChange={(e) => setUntil(e.target.value)} />
        <div className="mt-2 flex flex-wrap gap-1.5">
          {[
            ['+1 mes', 1],
            ['+3 meses', 3],
            ['+1 año', 12],
          ].map(([l, m]) => (
            <button key={l} type="button" onClick={() => setUntil(addMonths(m as number))} className="chip h-7 hover:border-ink">
              {l}
            </button>
          ))}
        </div>
      </div>
      {error && <p className="mt-3 text-sm text-bad">{error}</p>}
      <button
        className="btn-primary mt-6 h-12 w-full"
        disabled={saving}
        onClick={async () => {
          setSaving(true)
          setError(null)
          const res = await fetch(`/api/super/users/${user.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ plan, until }),
          })
          const out = await res.json()
          setSaving(false)
          if (!res.ok) return setError(out.error ?? 'No se pudo guardar')
          onSaved(out.plan)
        }}
      >
        {saving ? <Loader2 className="size-4 animate-spin" /> : 'Guardar plan'}
      </button>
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

type Billing = { connected: boolean; hint: string | null; mode: string | null; hasWebhook: boolean; webhookUrl: string; founderUsed: number; founderSlots: number; subscribers: number; mrr: number }

/** Stripe de la plataforma: aquí cobra Focuss las suscripciones de los fotógrafos. */
function PlatformBilling() {
  const [b, setB] = useState<Billing | null>(null)
  const [secret, setSecret] = useState('')
  const [webhook, setWebhook] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const load = () => fetch('/api/super/billing').then((r) => r.json()).then(setB).catch(() => null)
  useEffect(() => {
    void load()
  }, [])
  if (!b) return null
  const save = async () => {
    setBusy(true)
    setError(null)
    const r = await fetch('/api/super/billing', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ secret, webhook }) })
    const out = await r.json()
    if (!r.ok) setError(out.error ?? 'No se pudo guardar')
    else {
      setSecret('')
      setWebhook('')
      await load()
    }
    setBusy(false)
  }
  return (
    <div className="mt-6 rounded-3xl border border-line p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-semibold">Cobro de suscripciones · Stripe de Focuss</p>
          <p className="mt-0.5 text-sm text-muted">
            {b.connected
              ? `Conectado (${b.hint}${b.mode === 'test' ? ' · modo prueba' : ''}). Los fotógrafos pagan su plan en "Mi plan".`
              : 'Pega la clave secreta de la cuenta de Stripe con la que Focuss cobra los planes. Es distinta de la de tu estudio.'}
          </p>
        </div>
        {b.connected && (
          <div className="flex gap-6 text-right">
            <div>
              <p className="text-xs text-muted">Suscriptores</p>
              <p className="text-xl font-semibold">{b.subscribers}</p>
            </div>
            <div>
              <p className="text-xs text-muted">Ingreso mensual</p>
              <p className="text-xl font-semibold">${(b.mrr / 100).toLocaleString('es-MX')}</p>
            </div>
            <div>
              <p className="text-xs text-muted">Fundadores</p>
              <p className="text-xl font-semibold">{b.founderUsed}/{b.founderSlots}</p>
            </div>
          </div>
        )}
      </div>
      <div className="mt-4 grid gap-3 md:grid-cols-[1fr_1fr_auto]">
        <input className="input font-mono text-sm" type="password" placeholder={b.connected ? 'Cambiar clave (sk_live_…)' : 'Clave secreta sk_live_…'} value={secret} onChange={(e) => setSecret(e.target.value.trim())} />
        <input className="input font-mono text-sm" type="password" placeholder={b.hasWebhook ? 'Webhook guardado ✓ (cambiar: whsec_…)' : 'Secreto del webhook whsec_…'} value={webhook} onChange={(e) => setWebhook(e.target.value.trim())} />
        <button className="btn-primary h-12" disabled={busy || (!secret && !webhook)} onClick={save}>
          {busy ? <Loader2 className="size-4 animate-spin" /> : 'Guardar'}
        </button>
      </div>
      {error && <p className="mt-2 text-sm text-bad">{error}</p>}
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer font-medium">Cómo configurarlo (5 minutos)</summary>
        <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-muted">
          <li>Stripe → Desarrolladores → Claves de API → copia la <b>clave secreta</b> y pégala arriba.</li>
          <li>
            Stripe → Desarrolladores → Webhooks → <b>Agregar destino</b> con esta URL:
            <code className="mt-1 block rounded-xl bg-mist p-2 font-mono text-xs break-all text-ink">{b.webhookUrl}</code>
            Eventos: <code className="font-mono text-xs">checkout.session.completed, customer.subscription.updated, customer.subscription.deleted, invoice.paid, invoice.payment_failed</code>. Copia el <b>secreto de firma</b> (whsec_…) y pégalo arriba.
          </li>
          <li>Stripe → Configuración → Facturación → <b>Portal de clientes</b> → Guardar (permite cancelar y cambiar tarjeta).</li>
          <li>Sin webhook también funciona: el plan se activa al pagar y el cron revisa las renovaciones.</li>
        </ol>
      </details>
    </div>
  )
}

type MailAcc = { from: string; fromName: string; host: string; port: number; user: string; hasPass: boolean; source: 'panel' | 'config' | 'notifications' | 'none'; effective: string | null }

const MAIL_META = {
  notifications: { title: 'Notificaciones', hint: 'Reservas, recordatorios, galerías y contraseñas.', sample: 'notificaciones' },
  quotes: { title: 'Cotizaciones', hint: 'Las cotizaciones que los fotógrafos envían a sus clientes (con PDF).', sample: 'cotizaciones' },
} as const

/** Correos oficiales de la plataforma: se llenan aquí, sin tocar archivos. */
function MailAccounts() {
  const [data, setData] = useState<{ accounts: Record<'notifications' | 'quotes', MailAcc>; domain: string } | null>(null)
  const load = () => fetch('/api/super/mail').then((r) => r.json()).then(setData).catch(() => null)
  useEffect(() => {
    void load()
  }, [])
  if (!data) return null
  return (
    <div className="mt-6 rounded-3xl border border-line p-5">
      <p className="font-semibold">Correos de la plataforma</p>
      <p className="mt-0.5 text-sm text-muted">
        Crea las cuentas en hPanel → Correos y llena los datos. La contraseña se guarda cifrada.
      </p>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {(['notifications', 'quotes'] as const).map((k) => (
          <MailAccountForm key={k} kind={k} acc={data.accounts[k]} domain={data.domain} onSaved={load} />
        ))}
      </div>
    </div>
  )
}

function MailAccountForm({ kind, acc, domain, onSaved }: { kind: 'notifications' | 'quotes'; acc: MailAcc; domain: string; onSaved: () => void }) {
  const meta = MAIL_META[kind]
  const [f, setF] = useState({ from: acc.from || `${meta.sample}@${domain || 'focuss.online'}`, fromName: acc.fromName || (kind === 'quotes' ? 'Focuss Cotizaciones' : 'Focuss'), host: acc.host, port: acc.port, user: acc.user, pass: '' })
  const [testTo, setTestTo] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const call = async (id: string, url: string, method: string, body?: object, okText?: string) => {
    setBusy(id)
    setMsg(null)
    const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
    const out = await r.json().catch(() => ({}))
    if (!r.ok) setMsg({ ok: false, text: out.error ?? 'Error' })
    else {
      if (okText) setMsg({ ok: true, text: okText })
      if (id === 'save') setF((x) => ({ ...x, pass: '' }))
      onSaved()
    }
    setBusy(null)
  }
  const status =
    acc.source === 'panel'
      ? `Activo: ${acc.effective}${acc.hasPass ? '' : ' (sin contraseña: usa mail() del servidor)'}`
      : acc.source === 'config'
        ? `Usando config.php (${acc.effective})`
        : acc.source === 'notifications'
          ? `Sin configurar: sale de ${acc.effective}`
          : 'Sin configurar'
  return (
    <div className="rounded-3xl bg-mist/50 p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold">{meta.title}</p>
          <p className="text-xs text-muted">{meta.hint}</p>
        </div>
        <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${acc.source === 'panel' || acc.source === 'config' ? 'bg-ink text-paper' : 'bg-paper text-muted'}`}>
          {acc.source === 'panel' || acc.source === 'config' ? 'Activo' : 'Pendiente'}
        </span>
      </div>
      <p className="mt-2 text-xs text-muted">{status}</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <label className="block text-[11px] font-medium text-muted">Correo
          <input className="input mt-1 bg-paper" placeholder="Correo" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value.trim() })} />
        </label>
        <label className="block text-[11px] font-medium text-muted">Nombre que aparece
          <input className="input mt-1 bg-paper" placeholder="Nombre que aparece" value={f.fromName} onChange={(e) => setF({ ...f, fromName: e.target.value })} />
        </label>
        <label className="block text-[11px] font-medium text-muted">Servidor SMTP
          <input className="input mt-1 bg-paper" placeholder="Servidor SMTP" value={f.host} onChange={(e) => setF({ ...f, host: e.target.value.trim() })} />
        </label>
        <label className="block text-[11px] font-medium text-muted">Puerto
          <select className="input mt-1 bg-paper" value={f.port} onChange={(e) => setF({ ...f, port: Number(e.target.value) })}>
          <option value={465}>465 · SSL</option>
          <option value={587}>587 · TLS</option>
          {![465, 587].includes(f.port) && <option value={f.port}>{f.port}</option>}
        </select>
        </label>
        <label className="block text-[11px] font-medium text-muted">Usuario
          <input className="input mt-1 bg-paper" placeholder="Usuario (igual al correo)" value={f.user} onChange={(e) => setF({ ...f, user: e.target.value.trim() })} />
        </label>
        <label className="block text-[11px] font-medium text-muted">Contraseña
          <input className="input mt-1 bg-paper" type="password" autoComplete="new-password" placeholder={acc.hasPass ? 'Contraseña guardada ✓' : 'Contraseña del correo'} value={f.pass} onChange={(e) => setF({ ...f, pass: e.target.value })} />
        </label>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button className="btn-primary btn-sm h-10" disabled={busy !== null} onClick={() => call('save', '/api/super/mail', 'PUT', { account: kind, ...f }, 'Guardado')}>
          {busy === 'save' ? <Loader2 className="size-4 animate-spin" /> : 'Guardar'}
        </button>
        {acc.source === 'panel' && (
          <button className="btn-ghost btn-sm h-10" disabled={busy !== null} onClick={() => call('del', `/api/super/mail/${kind}`, 'DELETE')}>
            Quitar
          </button>
        )}
      </div>
      <div className="mt-3 flex gap-2">
        <input className="input h-10 bg-paper text-sm" placeholder="Mandar prueba a…" value={testTo} onChange={(e) => setTestTo(e.target.value.trim())} aria-label="Correo de prueba" />
        <button className="btn-ghost btn-sm h-10 shrink-0" disabled={busy !== null || !testTo} onClick={() => call('test', '/api/super/mail/test', 'POST', { account: kind, to: testTo }, `Prueba enviada a ${testTo}`)}>
          {busy === 'test' ? <Loader2 className="size-4 animate-spin" /> : 'Probar'}
        </button>
      </div>
      {msg && <p className={`mt-2 text-xs ${msg.ok ? 'text-ok' : 'text-bad'}`}>{msg.text}</p>}
    </div>
  )
}
