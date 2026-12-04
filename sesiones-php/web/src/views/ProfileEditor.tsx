
import { AnimatePresence, motion } from 'motion/react'
import {
  ArrowUpRight,
  Building2,
  CalendarClock,
  Camera,
  GripVertical,
  ImagePlus,
  Check,
  Copy,
  CreditCard,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  Sparkles,
  Star,
  Trash2,
  User,
  Wallet,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  CURRENCIES,
  formatMoney,
  initials,
  type Package,
  type PayMode,
  type PublicProfile,
  type Service,
  slugifyHandle,
  TIME_ZONES,
} from '@/lib/model'
import { putWithProgress, resizeToWebp } from '@/lib/media'
import { WhatsAppIcon } from '@/components/Icons'
import { siteOrigin } from '@/lib/nav'

const DAYS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0]
const DURATIONS = [30, 45, 60, 90, 120, 150, 180, 240, 300, 360, 480, 600]

const uid = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2, 8)}`

export function ProfileEditor({
  initial,
  images,
  defaultContract = '',
  isNew,
}: {
  initial: PublicProfile
  images: { avatarUrl: string | null; coverUrl: string | null; packages?: Record<string, string> }
  defaultContract?: string
  isNew: boolean
}) {
  const [p, setP] = useState(initial)
  const setBank = (patch: Partial<NonNullable<PublicProfile['bankInfo']>>) =>
    setP((cur) => ({ ...cur, bankInfo: { bank: '', holder: '', clabe: '', ...cur.bankInfo, ...patch } }))
  const [base, setBase] = useState(initial)
  const [imgs, setImgs] = useState(images)
  const [uploading, setUploading] = useState<string | null>(null)
  const avatarInput = useRef<HTMLInputElement>(null)
  const coverInput = useRef<HTMLInputElement>(null)
  const [savedHandle, setSavedHandle] = useState(initial.handle)
  const [saving, setSaving] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [error, setError] = useState<string | null>(null)
  const [handleStatus, setHandleStatus] = useState<'ok' | 'checking' | 'taken' | 'invalid'>('ok')
  const [copied, setCopied] = useState(false)
  const [origin, setOrigin] = useState('')
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const s = p.settings

  useEffect(() => setOrigin(siteOrigin()), [])

  const dirty = useMemo(() => JSON.stringify(p) !== JSON.stringify(base) || saving === 'saved', [p, base, saving])

  useEffect(() => {
    clearTimeout(timer.current)
    if (p.handle === savedHandle) return setHandleStatus('ok')
    setHandleStatus('checking')
    timer.current = setTimeout(async () => {
      const r = await fetch(`/api/handles?h=${encodeURIComponent(p.handle)}`).then((x) => x.json()).catch(() => null)
      setHandleStatus(!r ? 'ok' : r.available ? 'ok' : r.reason === 'taken' ? 'taken' : 'invalid')
    }, 350)
  }, [p.handle, savedHandle])

  const set = <K extends keyof PublicProfile>(k: K, v: PublicProfile[K]) => setP((x) => ({ ...x, [k]: v }))
  const setS = <K extends keyof PublicProfile['settings']>(k: K, v: PublicProfile['settings'][K]) =>
    setP((x) => ({ ...x, settings: { ...x.settings, [k]: v } }))

  const updateService = (i: number, patch: Partial<Service>) =>
    set('services', p.services.map((sv, j) => (j === i ? { ...sv, ...patch } : sv)))
  const updatePackage = (si: number, pi: number, patch: Partial<Package>) =>
    updateService(si, { packages: p.services[si].packages.map((pk, j) => (j === pi ? { ...pk, ...patch } : pk)) })

  const payModesOn = (['deposit', 'full', 'later'] as PayMode[]).filter((m) => s.payOptions[m])
  const togglePay = (m: PayMode) => {
    const next = { ...s.payOptions, [m]: !s.payOptions[m] }
    if (!next.deposit && !next.full && !next.later) return
    setS('payOptions', next)
  }

  async function save(next: PublicProfile = p) {
    setSaving('saving')
    setError(null)
    const body = { ...next, links: next.links.filter((l) => l.label.trim() && l.url.trim()) }
    const res = await fetch('/api/admin/profile', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const data = await res.json()
    if (!res.ok) {
      setError(data.error ?? 'No se pudo guardar')
      setSaving('idle')
      return
    }
    setP(data.profile)
    setBase(data.profile)
    if (data.images) setImgs(data.images)
    setSavedHandle(data.profile.handle)
    setSaving('saved')
    setTimeout(() => setSaving('idle'), 1800)
  }

  async function uploadPackageImage(si: number, pi: number, file?: File) {
    if (!file) return
    const pkgId = p.services[si].packages[pi].id
    setUploading(`pkg:${pkgId}`)
    setError(null)
    try {
      const blob = await resizeToWebp(file, 900)
      const r = await fetch('/api/admin/profile/image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'package' }),
      })
      if (!r.ok) throw new Error('No se pudo preparar la subida')
      const { key, uploadUrl } = await r.json()
      await putWithProgress(uploadUrl, blob, 'image/webp')
      setImgs((x) => ({ ...x, packages: { ...(x.packages ?? {}), [pkgId]: URL.createObjectURL(blob) } }))
      const next = {
        ...p,
        services: p.services.map((sv, j) =>
          j === si ? { ...sv, packages: sv.packages.map((pk, k) => (k === pi ? { ...pk, image: key } : pk)) } : sv,
        ),
      }
      setP(next)
      await save(next)
    } catch (e) {
      setError((e as Error).message || 'No se pudo subir la imagen')
    } finally {
      setUploading(null)
    }
  }

  async function uploadImage(kind: 'avatar' | 'cover', file?: File) {
    if (!file) return
    setUploading(kind)
    setError(null)
    try {
      const blob = await resizeToWebp(file, kind === 'avatar' ? 600 : 2000, kind === 'avatar')
      const r = await fetch('/api/admin/profile/image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind }),
      })
      if (!r.ok) throw new Error('No se pudo preparar la subida')
      const { key, uploadUrl } = await r.json()
      await putWithProgress(uploadUrl, blob, 'image/webp')
      const preview = URL.createObjectURL(blob)
      setImgs((x) => ({ ...x, [kind === 'avatar' ? 'avatarUrl' : 'coverUrl']: preview }))
      const next = { ...p, [kind === 'avatar' ? 'avatarKey' : 'coverKey']: key }
      setP(next)
      await save(next)
    } catch (e) {
      setError((e as Error).message || 'No se pudo subir la imagen')
    } finally {
      setUploading(null)
    }
  }

  const setLink = (i: number, patch: Partial<PublicProfile['links'][number]>) =>
    set('links', p.links.map((l, j) => (j === i ? { ...l, ...patch } : l)))

  const link = `${origin}/${savedHandle}`

  return (
    <div className="pb-28">
      <AnimatePresence>
        {isNew && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mb-6 flex items-start gap-3 rounded-3xl bg-ink p-5 text-paper"
          >
            <Sparkles className="mt-0.5 size-5 shrink-0" />
            <div>
              <p className="font-semibold">¡Tu link está listo!</p>
              <p className="mt-0.5 text-sm text-paper/60">
                Ajusta tus paquetes, precios, horario y cómo quieres cobrar. Luego compártelo en tu bio o por WhatsApp.
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div>
        <p className="eyebrow">Perfil</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Tu página de reservas</h1>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          {/* Tarjeta digital */}
          <Section title="Tarjeta digital" desc="Portada, foto de perfil, WhatsApp y tus links. Así te verán al abrir tu link.">
            <div className="relative">
              <button
                type="button"
                onClick={() => coverInput.current?.click()}
                className="group relative block h-40 w-full overflow-hidden rounded-3xl bg-ink sm:h-48"
              >
                {imgs.coverUrl ? (
                  <img src={imgs.coverUrl} alt="" className="size-full object-cover" />
                ) : (
                  <span className="grid size-full place-items-center text-sm text-paper/50">Sin portada</span>
                )}
                <span className="absolute right-3 bottom-3 flex items-center gap-2 rounded-full bg-paper/90 px-3.5 py-2 text-xs font-medium text-ink backdrop-blur transition group-hover:bg-paper">
                  {uploading === 'cover' ? <Loader2 className="size-3.5 animate-spin" /> : <ImagePlus className="size-3.5" />}
                  {imgs.coverUrl ? 'Cambiar portada' : 'Subir portada'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => avatarInput.current?.click()}
                className="group absolute -bottom-10 left-5 size-24 overflow-hidden rounded-[26px] bg-ink ring-[5px] ring-paper"
                aria-label="Cambiar foto de perfil"
              >
                {imgs.avatarUrl ? (
                  <img src={imgs.avatarUrl} alt="" className="size-full object-cover" />
                ) : (
                  <span className="grid size-full place-items-center text-2xl font-semibold text-paper">{initials(p.displayName || '?')}</span>
                )}
                <span className="on-photo absolute inset-0 grid place-items-center bg-ink/50 text-paper opacity-0 transition group-hover:opacity-100">
                  {uploading === 'avatar' ? <Loader2 className="size-5 animate-spin" /> : <Camera className="size-5" />}
                </span>
              </button>
              <input ref={coverInput} type="file" accept="image/*" hidden onChange={(e) => uploadImage('cover', e.target.files?.[0])} />
              <input ref={avatarInput} type="file" accept="image/*" hidden onChange={(e) => uploadImage('avatar', e.target.files?.[0])} />
            </div>
            <p className="mt-12 text-xs text-muted">Toca la portada o la foto para cambiarlas. Recomendado: portada horizontal, foto cuadrada.</p>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <Field label="WhatsApp" hint="Con lada del país. Aparecerá un botón para escribirte.">
                <div className="flex h-12 items-center gap-2 rounded-2xl border border-line px-4 focus-within:border-ink focus-within:ring-4 focus-within:ring-ink/5">
                  <WhatsAppIcon className="size-4 text-muted" />
                  <input
                    className="min-w-0 flex-1 bg-transparent text-[15px] outline-none"
                    inputMode="tel"
                    placeholder="+52 55 1234 5678"
                    value={p.whatsapp}
                    onChange={(e) => set('whatsapp', e.target.value)}
                  />
                </div>
              </Field>
            </div>

            <div className="mt-6">
              <p className="label">Links</p>
              <div className="space-y-2">
                {p.links.map((l, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <GripVertical className="size-4 shrink-0 text-subtle" />
                    <input className="input h-11 w-40 shrink-0 text-sm sm:w-48" placeholder="Portafolio" value={l.label} onChange={(e) => setLink(i, { label: e.target.value })} />
                    <input className="input h-11 min-w-0 flex-1 text-sm" placeholder="https://…" value={l.url} onChange={(e) => setLink(i, { url: e.target.value })} />
                    <IconBtn label="Quitar link" onClick={() => set('links', p.links.filter((_, j) => j !== i))}>
                      <Trash2 className="size-4" />
                    </IconBtn>
                  </div>
                ))}
              </div>
              {p.links.length < 10 && (
                <button type="button" onClick={() => set('links', [...p.links, { label: '', url: '' }])} className="btn btn-sm mt-2 text-muted hover:text-ink">
                  <Plus className="size-4" /> Agregar link
                </button>
              )}
            </div>
          </Section>

          {/* Link + identidad */}
          <Section title="Tu link" desc="Personal o con el nombre de tu marca. Es lo que compartes con tus clientes.">
            <div className="grid grid-cols-2 gap-2 rounded-2xl bg-mist p-1 sm:max-w-sm">
              {(
                [
                  ['personal', 'Personal', User],
                  ['brand', 'Marca / estudio', Building2],
                ] as const
              ).map(([k, label, Icon]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => set('kind', k)}
                  className={`relative flex h-10 items-center justify-center gap-2 rounded-xl text-sm font-medium ${p.kind === k ? 'text-ink' : 'text-muted'}`}
                >
                  {p.kind === k && <motion.span layoutId="pkind" className="absolute inset-0 rounded-xl bg-paper shadow-sm" />}
                  <span className="relative flex items-center gap-2"><Icon className="size-4" /> {label}</span>
                </button>
              ))}
            </div>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <Field label={p.kind === 'brand' ? 'Nombre de la marca' : 'Tu nombre'}>
                <input className="input" value={p.displayName} onChange={(e) => set('displayName', e.target.value)} />
              </Field>
              <Field
                label="Link"
                hint={
                  handleStatus === 'taken' ? 'Ese link ya está en uso.' : handleStatus === 'invalid' ? '3–30 letras, números o guiones.' : undefined
                }
                bad={handleStatus === 'taken' || handleStatus === 'invalid'}
              >
                <div className="flex h-12 items-center rounded-2xl border border-line px-4 focus-within:border-ink focus-within:ring-4 focus-within:ring-ink/5">
                  <span className="font-mono text-sm text-muted">/</span>
                  <input
                    className="min-w-0 flex-1 bg-transparent font-mono text-sm outline-none"
                    value={p.handle}
                    onChange={(e) => set('handle', slugifyHandle(e.target.value))}
                  />
                  {handleStatus === 'checking' && <Loader2 className="size-4 animate-spin text-muted" />}
                  {handleStatus === 'ok' && p.handle !== savedHandle && <Check className="size-4 text-ok" />}
                  {(handleStatus === 'taken' || handleStatus === 'invalid') && <X className="size-4 text-bad" />}
                </div>
              </Field>
              <Field label="Descripción corta" className="sm:col-span-2">
                <textarea
                  rows={2}
                  maxLength={400}
                  className="input h-auto resize-none py-3"
                  placeholder="Fotografía de retrato y marca personal. Sesiones en estudio y exterior."
                  value={p.bio}
                  onChange={(e) => set('bio', e.target.value)}
                />
              </Field>
              <Field label="Ciudad">
                <input className="input" placeholder="Ciudad de México" value={p.city} onChange={(e) => set('city', e.target.value)} />
              </Field>
              <Field label="Instagram">
                <input className="input" placeholder="@tu_usuario" value={p.instagram} onChange={(e) => set('instagram', e.target.value)} />
              </Field>
              <Field label="Correo de contacto">
                <input className="input" type="email" value={p.contactEmail} onChange={(e) => set('contactEmail', e.target.value)} />
              </Field>
              <Field label="Teléfono / WhatsApp">
                <input className="input" value={p.phone} onChange={(e) => set('phone', e.target.value)} />
              </Field>
            </div>
          </Section>

          {/* Pagos */}
          <Section title="Pagos" desc="Elige cómo pueden reservar tus clientes. Puedes activar varias opciones.">
            <div className="grid gap-3 sm:grid-cols-3">
              {(
                [
                  ['deposit', 'Anticipo', 'Pagan un % al reservar', Wallet],
                  ['full', 'Pago total', 'Liquidan al reservar', CreditCard],
                  ['later', 'Sin pago', 'Solo agendan, cobras aparte', CalendarClock],
                ] as const
              ).map(([m, title, hint, Icon]) => {
                const on = s.payOptions[m]
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => togglePay(m)}
                    className={`rounded-3xl border p-4 text-left transition-all ${on ? 'border-ink ring-4 ring-ink/5' : 'border-line hover:border-ink/40'}`}
                  >
                    <span className="flex items-center justify-between">
                      <Icon className="size-5" />
                      <span className={`grid size-5 place-items-center rounded-md border ${on ? 'border-ink bg-ink text-paper' : 'border-line'}`}>
                        {on && <Check className="size-3" strokeWidth={3} />}
                      </span>
                    </span>
                    <span className="mt-5 block text-sm font-semibold">{title}</span>
                    <span className="block text-xs text-muted">{hint}</span>
                  </button>
                )
              })}
            </div>
            <div className="mt-5 grid gap-4 sm:grid-cols-3">
              <Field label="% de anticipo">
                <NumberInput value={s.depositPercent} min={1} max={100} suffix="%" disabled={!s.payOptions.deposit} onChange={(v) => setS('depositPercent', v)} />
              </Field>
              <Field label="Moneda">
                <select className="input" value={s.currency} onChange={(e) => setS('currency', e.target.value)}>
                  {CURRENCIES.map((c) => (
                    <option key={c} value={c}>{c.toUpperCase()}</option>
                  ))}
                </select>
              </Field>
              <Field label="Apartar horario mientras paga">
                <NumberInput value={s.holdMinutes} min={10} max={240} suffix="min" onChange={(v) => setS('holdMinutes', v)} />
              </Field>
            </div>
            <StripeConnect />
            <div className="mt-5 rounded-3xl border border-line p-4">
              <p className="text-sm font-semibold">Pagos sin Stripe</p>
              <p className="mt-0.5 text-xs text-muted">
                Si no conectas Stripe, tus clientes pueden apartar con anticipo y pagarte por transferencia, depósito en OXXO o WhatsApp. Tú marcas el pago como recibido.
              </p>
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <Field label="Banco">
                  <input className="input" value={p.bankInfo?.bank ?? ''} onChange={(e) => setBank({ bank: e.target.value })} placeholder="BBVA" />
                </Field>
                <Field label="Titular">
                  <input className="input" value={p.bankInfo?.holder ?? ''} onChange={(e) => setBank({ holder: e.target.value })} placeholder="Nombre completo" />
                </Field>
                <Field label="CLABE (transferencia)">
                  <input className="input font-mono" inputMode="numeric" value={p.bankInfo?.clabe ?? ''} onChange={(e) => setBank({ clabe: e.target.value.replace(/[^0-9 ]/g, '') })} placeholder="18 dígitos" />
                </Field>
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <Field label="Tarjeta para depósito en OXXO">
                    <input className="input font-mono" inputMode="numeric" value={p.bankInfo?.oxxoCard ?? ''} onChange={(e) => setBank({ oxxoCard: e.target.value.replace(/[^0-9 ]/g, '') })} placeholder="16 dígitos de tu tarjeta de débito" />
                  </Field>
                </div>
                <Field label="Banco de la tarjeta">
                  <input className="input" value={p.bankInfo?.oxxoBank ?? ''} onChange={(e) => setBank({ oxxoBank: e.target.value })} placeholder="Spin, BBVA, Nu…" />
                </Field>
              </div>
              <label className="mt-4 flex cursor-pointer items-start gap-3 text-sm">
                <input type="checkbox" className="mt-0.5 size-4 accent-ink" checked={!!p.bankInfo?.whatsappPay} onChange={(e) => setBank({ whatsappPay: e.target.checked })} />
                <span>
                  <span className="font-medium">Coordinar pagos por WhatsApp</span>
                  <span className="block text-xs text-muted">
                    {p.whatsapp ? `Tus clientes te escriben al ${p.whatsapp} para pagar o mandar su comprobante.` : 'Agrega tu WhatsApp en Contacto para usarlo.'}
                  </span>
                </span>
              </label>
            </div>
            <p className="mt-4 text-xs text-muted">
              {payModesOn.length === 1 && payModesOn[0] === 'later'
                ? 'Tus clientes agendarán sin pagar en línea.'
                : `Tus clientes podrán elegir: ${payModesOn.map((m) => ({ deposit: 'anticipo', full: 'pago total', later: 'pagar después' })[m]).join(', ')}.`}
            </p>
          </Section>

          {/* Servicios */}
          <Section title="Servicios y paquetes" desc="Lo que tus clientes pueden reservar. Precio y duración por paquete.">
            <div className="space-y-5">
              {p.services.map((sv, si) => (
                <div key={sv.id} className="rounded-3xl border border-line p-4 sm:p-5">
                  <div className="flex items-start gap-3">
                    <div className="grid flex-1 gap-3 sm:grid-cols-[200px_1fr]">
                      <input className="input h-11 font-semibold" value={sv.name} placeholder="Servicio" onChange={(e) => updateService(si, { name: e.target.value })} />
                      <input className="input h-11 text-sm" value={sv.description} placeholder="Descripción" onChange={(e) => updateService(si, { description: e.target.value })} />
                    </div>
                    {p.services.length > 1 && (
                      <IconBtn label="Eliminar servicio" onClick={() => set('services', p.services.filter((_, j) => j !== si))}>
                        <Trash2 className="size-4" />
                      </IconBtn>
                    )}
                  </div>
                  <div className="mt-4 space-y-3">
                    {sv.packages.map((pk, pi) => (
                      <div key={pk.id} className="flex gap-3 rounded-2xl bg-mist/70 p-3 sm:p-4">
                        <label
                          className="group relative grid size-[4.5rem] shrink-0 cursor-pointer place-items-center overflow-hidden rounded-2xl border border-dashed border-line bg-paper text-subtle transition hover:border-ink hover:text-ink sm:size-24"
                          title="Foto del paquete"
                        >
                          {imgs.packages?.[pk.id] ? (
                            <img src={imgs.packages[pk.id]} alt="" className="absolute inset-0 size-full object-cover" />
                          ) : (
                            <ImagePlus className="size-5" />
                          )}
                          {uploading === `pkg:${pk.id}` && (
                            <span className="absolute inset-0 grid place-items-center bg-paper/70"><Loader2 className="size-5 animate-spin" /></span>
                          )}
                          <input type="file" accept="image/*" hidden onChange={(e) => uploadPackageImage(si, pi, e.target.files?.[0])} />
                        </label>
                        <div className="min-w-0 flex-1">
                        <div className="grid gap-3 sm:grid-cols-[1fr_130px_150px_auto]">
                          <input className="input h-11 bg-paper" value={pk.name} placeholder="Paquete" onChange={(e) => updatePackage(si, pi, { name: e.target.value })} />
                          <select className="input h-11 bg-paper text-sm" value={pk.durationMin} onChange={(e) => updatePackage(si, pi, { durationMin: Number(e.target.value) })}>
                            {[...new Set([...DURATIONS, pk.durationMin])].sort((a, b) => a - b).map((d) => (
                              <option key={d} value={d}>{d < 60 ? `${d} min` : `${d / 60} h`}</option>
                            ))}
                          </select>
                          <div className="flex h-11 items-center rounded-2xl border border-line bg-paper px-3 focus-within:border-ink">
                            <span className="text-sm text-muted">{formatMoney(0, s.currency).replace(/[\d.,\s]/g, '') || '$'}</span>
                            <input
                              inputMode="decimal"
                              className="min-w-0 flex-1 bg-transparent px-1 text-sm tabular-nums outline-none"
                              value={pk.price / 100}
                              onChange={(e) => updatePackage(si, pi, { price: Math.max(0, Math.round(Number(e.target.value.replace(/[^\d.]/g, '')) * 100) || 0) })}
                            />
                          </div>
                          <div className="flex gap-1">
                            <IconBtn label="Destacar" active={pk.popular} onClick={() => updatePackage(si, pi, { popular: !pk.popular })}>
                              <Star className={`size-4 ${pk.popular ? 'fill-current' : ''}`} />
                            </IconBtn>
                            {sv.packages.length > 1 && (
                              <IconBtn label="Eliminar paquete" onClick={() => updateService(si, { packages: sv.packages.filter((_, j) => j !== pi) })}>
                                <Trash2 className="size-4" />
                              </IconBtn>
                            )}
                          </div>
                        </div>
                        <textarea
                          rows={Math.max(2, pk.features.length)}
                          className="input mt-3 h-auto resize-none bg-paper py-2.5 text-sm"
                          placeholder="Qué incluye (una línea por punto)"
                          value={pk.features.join('\n')}
                          onChange={(e) => updatePackage(si, pi, { features: e.target.value.split('\n').slice(0, 12) })}
                          onBlur={(e) => updatePackage(si, pi, { features: e.target.value.split('\n').map((x) => x.trim()).filter(Boolean) })}
                        />
                        </div>
                      </div>
                    ))}
                    {sv.packages.length < 8 && (
                      <button
                        type="button"
                        onClick={() =>
                          updateService(si, {
                            packages: [...sv.packages, { id: uid('pkg'), name: 'Nuevo paquete', durationMin: 60, price: 0, features: [] }],
                          })
                        }
                        className="btn btn-sm text-muted hover:text-ink"
                      >
                        <Plus className="size-4" /> Agregar paquete
                      </button>
                    )}
                  </div>
                </div>
              ))}
              {p.services.length < 8 && (
                <button
                  type="button"
                  onClick={() =>
                    set('services', [
                      ...p.services,
                      { id: uid('srv'), name: 'Nuevo servicio', description: '', packages: [{ id: uid('pkg'), name: 'Básico', durationMin: 60, price: 0, features: [] }] },
                    ])
                  }
                  className="btn-ghost w-full border-dashed"
                >
                  <Plus className="size-4" /> Agregar servicio
                </button>
              )}
            </div>
          </Section>

          {/* Wedding planners */}
          <Section title="Wedding planners" desc="Un link para cada planner. Sus clientes ven tus precios con su comisión ya incluida.">
            <div className="space-y-2">
              {(p.planners ?? []).map((pl, i) => (
                <div key={i} className="rounded-2xl border border-line p-3">
                  <div className="flex items-center gap-2">
                    <input
                      className="input h-10 min-w-0 flex-1 text-sm"
                      placeholder="Nombre del planner"
                      value={pl.name}
                      onChange={(e) => set('planners', (p.planners ?? []).map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
                    />
                    <div className="flex h-10 w-24 items-center rounded-2xl border border-line px-3 focus-within:border-ink">
                      <input
                        className="min-w-0 flex-1 bg-transparent text-sm tabular-nums outline-none"
                        inputMode="decimal"
                        value={pl.percent}
                        onChange={(e) => set('planners', (p.planners ?? []).map((x, j) => (j === i ? { ...x, percent: Number(e.target.value.replace(/[^\d.]/g, '')) || 0 } : x)))}
                      />
                      <span className="text-xs text-muted">%</span>
                    </div>
                    <IconBtn label="Quitar planner" onClick={() => set('planners', (p.planners ?? []).filter((_, j) => j !== i))}>
                      <Trash2 className="size-4" />
                    </IconBtn>
                  </div>
                  {pl.code ? (
                    <p className="mt-2 flex items-center gap-2 truncate font-mono text-xs text-muted">
                      {origin.replace(/^https?:\/\//, '')}/{savedHandle}?ref={pl.code}
                      <button
                        type="button"
                        onClick={() => navigator.clipboard.writeText(`${origin}/${savedHandle}?ref=${pl.code}`).catch(() => null)}
                        className="rounded-full p-1 hover:bg-mist hover:text-ink"
                        aria-label="Copiar link del planner"
                      >
                        <Copy className="size-3.5" />
                      </button>
                    </p>
                  ) : (
                    <p className="mt-2 text-xs text-subtle">Guarda para generar su link.</p>
                  )}
                </div>
              ))}
            </div>
            <button type="button" onClick={() => set('planners', [...(p.planners ?? []), { name: '', code: '', percent: 10 }])} className="btn btn-sm mt-2 text-muted hover:text-ink">
              <Plus className="size-4" /> Agregar planner
            </button>
          </Section>

          {/* Contrato */}
          <Section title="Contrato" desc="Se genera para cada reserva y tu cliente lo firma desde su celular.">
            <textarea
              id="contract-template"
              rows={12}
              className="input h-auto resize-y py-3 font-mono text-[13px] leading-relaxed"
              value={p.contractTemplate || defaultContract}
              onChange={(e) => set('contractTemplate', e.target.value)}
            />
            <p className="mt-3 text-xs text-muted">
              Variables que se llenan solas:{' '}
              {['{cliente}', '{estudio}', '{servicio}', '{paquete}', '{fecha}', '{hora}', '{precio}', '{pagado}', '{saldo}', '{telefono}', '{correo}'].map((v) => (
                <code key={v} className="mr-1 rounded bg-mist px-1.5 py-0.5 font-mono text-[11px] text-ink">{v}</code>
              ))}
            </p>
            {p.contractTemplate && p.contractTemplate !== defaultContract && (
              <button type="button" onClick={() => set('contractTemplate', '')} className="mt-2 text-xs text-muted underline-offset-2 hover:text-ink hover:underline">
                Usar la plantilla original
              </button>
            )}
          </Section>

          <Section title="Reseñas" desc="Tus clientes dejan su reseña desde su galería. Tú eliges cuáles se ven en tu tarjeta.">
            <ReviewsManager initial={initial.reviews ?? []} />
          </Section>

          <Section title="Calendario" desc="Ve tus sesiones en Google Calendar, Apple o Outlook. Se actualiza solo.">
            <CalendarFeed />
          </Section>

          {/* Horario */}
          <Section title="Horario y reglas" desc="Solo se ofrecerán horarios dentro de tu disponibilidad.">
            <div className="divide-y divide-line rounded-3xl border border-line">
              {DAY_ORDER.map((d) => {
                const range = s.hours[d]
                return (
                  <div key={d} className="flex flex-wrap items-center gap-3 px-4 py-3">
                    <Switch checked={!!range} onChange={(on) => setS('hours', { ...s.hours, [d]: on ? ['09:00', '18:00'] : null })} />
                    <span className={`w-24 text-sm font-medium ${range ? '' : 'text-subtle'}`}>{DAYS[d]}</span>
                    {range ? (
                      <div className="flex items-center gap-2">
                        <input type="time" step={1800} className="input h-10 w-36 text-sm" value={range[0]} onChange={(e) => setS('hours', { ...s.hours, [d]: [e.target.value, range[1]] })} />
                        <span className="text-muted">–</span>
                        <input type="time" step={1800} className="input h-10 w-36 text-sm" value={range[1]} onChange={(e) => setS('hours', { ...s.hours, [d]: [range[0], e.target.value] })} />
                      </div>
                    ) : (
                      <span className="text-sm text-subtle">Cerrado</span>
                    )}
                  </div>
                )
              })}
            </div>
            <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Zona horaria" className="sm:col-span-2">
                <select className="input" value={s.timeZone} onChange={(e) => setS('timeZone', e.target.value)}>
                  {[...new Set([s.timeZone, ...TIME_ZONES])].map((tz) => (
                    <option key={tz} value={tz}>{tz.replace(/_/g, ' ')}</option>
                  ))}
                </select>
              </Field>
              <Field label="Anticipación mínima">
                <NumberInput value={s.minLeadHours} min={0} max={720} suffix="h" onChange={(v) => setS('minLeadHours', v)} />
              </Field>
              <Field label="Margen entre sesiones">
                <NumberInput value={s.bufferMin} min={0} max={240} suffix="min" onChange={(v) => setS('bufferMin', v)} />
              </Field>
              <Field label="Intervalo de horarios">
                <select className="input" value={s.slotStepMin} onChange={(e) => setS('slotStepMin', Number(e.target.value))}>
                  {[15, 30, 60].map((n) => <option key={n} value={n}>Cada {n} min</option>)}
                </select>
              </Field>
              <Field label="Agenda abierta hasta">
                <NumberInput value={s.horizonDays} min={7} max={365} suffix="días" onChange={(v) => setS('horizonDays', v)} />
              </Field>
            </div>
          </Section>
        </div>

        {/* Vista previa */}
        <aside className="hidden lg:block">
          <div className="sticky top-24 space-y-4">
            <div className="card overflow-hidden">
              <div className="bg-ink p-5 text-paper">
                <p className="font-mono text-[11px] tracking-[0.18em] text-paper/50 uppercase">Tu link</p>
                <p className="mt-2 truncate font-mono text-sm">{(origin || '').replace(/^https?:\/\//, '')}/{savedHandle}</p>
                <div className="mt-4 flex gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(link).catch(() => null)
                      setCopied(true)
                      setTimeout(() => setCopied(false), 1500)
                    }}
                    className="btn btn-sm flex-1 bg-paper text-ink hover:bg-paper/90"
                  >
                    {copied ? <Check className="size-4" /> : <Copy className="size-4" />} {copied ? 'Copiado' : 'Copiar'}
                  </button>
                  <a href={`/${savedHandle}`} target="_blank" rel="noreferrer" className="btn btn-sm border border-paper/20 text-paper hover:bg-paper/10">
                    Abrir <ArrowUpRight className="size-4" />
                  </a>
                </div>
              </div>
              <div className="p-5">
                <div className="flex items-center gap-3">
                  <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-2xl bg-ink font-semibold text-paper">
                    {imgs.avatarUrl ? <img src={imgs.avatarUrl} alt="" className="size-full object-cover" /> : initials(p.displayName || '?')}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{p.displayName || 'Tu nombre'}</p>
                    <p className="text-xs text-muted">{p.kind === 'brand' ? 'Marca / estudio' : 'Personal'}{p.city ? ` · ${p.city}` : ''}</p>
                  </div>
                </div>
                <ul className="mt-4 space-y-2 text-sm">
                  {p.services.flatMap((sv) => sv.packages.map((pk) => ({ sv, pk }))).slice(0, 5).map(({ sv, pk }) => (
                    <li key={pk.id} className="flex justify-between gap-3">
                      <span className="truncate text-muted">{sv.name} · {pk.name}</span>
                      <span className="font-medium tabular-nums">{formatMoney(pk.price, s.currency)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </aside>
      </div>

      {/* Barra de guardado */}
      <AnimatePresence>
        {(dirty || error) && (
          <motion.div
            initial={{ y: 100, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 100, opacity: 0 }}
            transition={{ type: 'spring', bounce: 0.2, duration: 0.5 }}
            className="fixed inset-x-0 bottom-5 z-40 flex justify-center px-3"
          >
            <div className="flex max-w-xl items-center gap-3 rounded-full bg-ink py-2 pr-2 pl-5 text-paper shadow-2xl">
              <span className={`text-sm ${error ? 'text-[#fca5a5]' : 'text-paper/70'}`}>
                {error ?? (saving === 'saved' ? 'Cambios guardados' : 'Tienes cambios sin guardar')}
              </span>
              <button
                type="button"
                onClick={() => save()}
                disabled={saving === 'saving' || handleStatus === 'taken' || handleStatus === 'invalid' || handleStatus === 'checking'}
                className="btn btn-sm h-9 bg-paper text-ink hover:bg-paper/90"
              >
                {saving === 'saving' ? <Loader2 className="size-4 animate-spin" /> : saving === 'saved' ? <Check className="size-4" /> : null}
                {saving === 'saved' ? 'Guardado' : 'Guardar'}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function ReviewsManager({ initial }: { initial: NonNullable<PublicProfile['reviews']> }) {
  const [list, setList] = useState(initial)
  const act = async (id: string, method: 'PATCH' | 'DELETE', approved?: boolean) => {
    const r = await fetch(`/api/admin/reviews/${id}`, { method, headers: { 'Content-Type': 'application/json' }, body: method === 'PATCH' ? JSON.stringify({ approved }) : undefined })
    if (r.ok) setList(((await r.json()) as { reviews: typeof list }).reviews)
  }
  if (!list.length) return <p className="rounded-3xl bg-mist/60 p-5 text-sm text-muted">Aún no hay reseñas. Aparecen aquí cuando un cliente califica su galería.</p>
  return (
    <ul className="space-y-2">
      {list.map((r) => (
        <li key={r.id} className={`flex items-start gap-3 rounded-3xl border p-4 ${r.approved ? 'border-line' : 'border-dashed border-line bg-mist/40'}`}>
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
              {r.name}
              <span className="flex">{Array.from({ length: 5 }, (_, k) => <Star key={k} className={`size-3 ${k < r.rating ? 'fill-ink text-ink' : 'text-line'}`} />)}</span>
              {!r.approved && <span className="chip h-5 text-[10px]">Oculta</span>}
            </p>
            <p className="mt-1 text-sm text-ink-soft">{r.text}</p>
          </div>
          <button type="button" onClick={() => act(r.id!, 'PATCH', !r.approved)} className="btn-ghost btn-sm h-8 shrink-0" title={r.approved ? 'Ocultar' : 'Mostrar en mi tarjeta'}>
            {r.approved ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />} {r.approved ? 'Ocultar' : 'Mostrar'}
          </button>
          <button type="button" onClick={() => act(r.id!, 'DELETE')} className="grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-mist hover:text-bad" aria-label="Borrar">
            <Trash2 className="size-3.5" />
          </button>
        </li>
      ))}
    </ul>
  )
}

function CalendarFeed() {
  const [url, setUrl] = useState<string | null | undefined>(undefined)
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    fetch('/api/admin/ical').then((r) => r.json()).then((d) => setUrl(d.url ?? null)).catch(() => setUrl(null))
  }, [])
  const create = async () => setUrl(((await (await fetch('/api/admin/ical', { method: 'POST' })).json()) as { url: string }).url)
  if (url === undefined) return null
  if (!url)
    return (
      <button type="button" onClick={create} className="btn-ghost h-11">
        <CalendarClock className="size-4" /> Conectar mi calendario
      </button>
    )
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 rounded-2xl bg-mist p-1.5 pl-4">
        <code className="min-w-0 flex-1 truncate font-mono text-xs text-muted">{url}</code>
        <button
          type="button"
          className="btn-primary btn-sm h-9"
          onClick={async () => {
            await navigator.clipboard.writeText(url).catch(() => null)
            setCopied(true)
            setTimeout(() => setCopied(false), 1500)
          }}
        >
          {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />} {copied ? 'Copiado' : 'Copiar'}
        </button>
      </div>
      <ol className="list-decimal space-y-1 pl-5 text-xs text-muted">
        <li>Google Calendar (en computadora) → Otros calendarios → <b>+</b> → Desde URL → pega el link.</li>
        <li>iPhone: Ajustes → Calendario → Cuentas → Añadir → Otra → Calendario suscrito.</li>
        <li>Google lo actualiza cada pocas horas. No compartas este link: muestra tus clientes.</li>
      </ol>
      <div className="flex gap-2">
        <a href={`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(url.replace(/^https?:/, 'webcal:'))}`} target="_blank" rel="noreferrer" className="btn-ghost btn-sm h-8">
          Abrir en Google Calendar <ArrowUpRight className="size-3.5" />
        </a>
        <button type="button" onClick={() => confirm('El link anterior dejará de funcionar. ¿Generar uno nuevo?') && create()} className="btn-ghost btn-sm h-8 text-muted">
          Generar nuevo link
        </button>
      </div>
    </div>
  )
}

function StripeConnect() {
  const [state, setState] = useState<{ connected: boolean; hint?: string | null; mode?: string | null; demo?: boolean } | null>(null)
  const [secret, setSecret] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    fetch('/api/admin/payments').then((r) => r.json()).then(setState).catch(() => null)
  }, [])
  if (!state) return null
  return (
    <div className={`mt-5 rounded-3xl border p-4 ${state.connected ? 'border-ok/30 bg-ok/5' : 'border-line bg-mist/50'}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold">{state.connected ? 'Stripe conectado' : 'Cobra en línea con Stripe'}</p>
          <p className="mt-0.5 text-xs text-muted">
            {state.connected
              ? `Los pagos llegan directo a tu cuenta (${state.hint}${state.mode === 'test' ? ' · modo prueba' : ''}).`
              : 'Tarjeta, OXXO y más. El dinero llega directo a tu cuenta de Stripe. Sin Stripe, tus clientes solo pueden reservar sin pago.'}
          </p>
        </div>
        {state.connected && (
          <button
            type="button"
            onClick={async () => {
              setBusy(true)
              await fetch('/api/admin/payments', { method: 'DELETE' })
              setState({ connected: false })
              setBusy(false)
            }}
            className="btn btn-sm shrink-0 text-bad hover:bg-bad/5"
            disabled={busy}
          >
            Desconectar
          </button>
        )}
      </div>
      {!state.connected && (
        <>
          <div className="mt-3 flex gap-2">
            <input
              id="stripe-secret"
              type="password"
              autoComplete="off"
              className="input h-10 min-w-0 flex-1 bg-paper font-mono text-xs"
              placeholder="sk_live_… o rk_live_…"
              value={secret}
              onChange={(e) => setSecret(e.target.value.trim())}
            />
            <button
              type="button"
              disabled={busy || secret.length < 20}
              onClick={async () => {
                setBusy(true)
                setError(null)
                const r = await fetch('/api/admin/payments', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ secret }) })
                const out = await r.json()
                setBusy(false)
                if (!r.ok) return setError(out.error ?? 'No se pudo conectar')
                setSecret('')
                setState(out)
              }}
              className="btn-primary btn-sm h-10"
            >
              {busy ? <Loader2 className="size-4 animate-spin" /> : 'Conectar'}
            </button>
          </div>
          {error && <p className="mt-2 text-xs text-bad">{error}</p>}
          <p className="mt-2 text-[11px] text-subtle">
            En Stripe: Desarrolladores → Claves de API → crea una clave restringida con permiso de escritura en "Checkout Sessions". Se guarda cifrada.
            {state.demo && ' (Este servidor está en modo demostración: los pagos se simulan.)'}
          </p>
        </>
      )}
    </div>
  )
}

function Section({ title, desc, children }: { title: string; desc: string; children: React.ReactNode }) {
  return (
    <section className="card p-5 sm:p-7">
      <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
      <p className="mt-0.5 mb-5 text-sm text-muted">{desc}</p>
      {children}
    </section>
  )
}

function Field({ label, hint, bad, className, children }: { label: string; hint?: string; bad?: boolean; className?: string; children: React.ReactNode }) {
  return (
    <div className={className}>
      <label className="label">{label}</label>
      {children}
      {hint && <p className={`mt-1.5 text-xs ${bad ? 'text-bad' : 'text-muted'}`}>{hint}</p>}
    </div>
  )
}

function NumberInput({ value, min, max, suffix, disabled, onChange }: { value: number; min: number; max: number; suffix: string; disabled?: boolean; onChange: (v: number) => void }) {
  return (
    <div className={`flex h-12 items-center rounded-2xl border border-line px-4 focus-within:border-ink ${disabled ? 'opacity-40' : ''}`}>
      <input
        type="number"
        min={min}
        max={max}
        disabled={disabled}
        className="min-w-0 flex-1 bg-transparent text-[15px] tabular-nums outline-none"
        value={value}
        onChange={(e) => onChange(Math.min(max, Math.max(min, Math.round(Number(e.target.value) || 0))))}
      />
      <span className="text-sm text-muted">{suffix}</span>
    </div>
  )
}

function IconBtn({ label, active, onClick, children }: { label: string; active?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      className={`grid size-11 shrink-0 place-items-center rounded-2xl border transition ${active ? 'border-ink bg-ink text-paper' : 'border-line bg-paper text-muted hover:border-ink hover:text-ink'}`}
    >
      {children}
    </button>
  )
}

function Switch({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${checked ? 'bg-ink' : 'bg-fog'}`}
    >
      <motion.span
        className="absolute top-0.5 left-0.5 size-5 rounded-full bg-paper shadow"
        animate={{ x: checked ? 20 : 0 }}
        transition={{ type: 'spring', bounce: 0.25, duration: 0.35 }}
      />
    </button>
  )
}
