import { motion } from 'motion/react'
import { Check, Copy, FileDown, Loader2, Mail, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { WhatsAppIcon } from '@/components/Icons'
import { api, useApi } from '@/lib/api'
import { formatDateLong, nowIn } from '@/lib/dates'
import { formatDuration, formatMoney, type PublicProfile } from '@/lib/model'
import { siteOrigin } from '@/lib/nav'
import { buildQuotePdf, quoteFileName, type QuoteData } from '@/lib/quotePdf'

/** Cotización con plan de abonos: WhatsApp, PDF o correo (sale de cotizaciones@focuss.online). */
export function QuoteModal({ onClose }: { onClose: () => void }) {
  const { data } = useApi<{ profile: PublicProfile }>('/api/admin/profile')
  const profile = data?.profile
  const packages = useMemo(() => (profile?.services ?? []).flatMap((s) => s.packages.map((p) => ({ s, p }))), [profile])
  const [pkgId, setPkgId] = useState('')
  const [client, setClient] = useState('')
  const [phone, setPhone] = useState('')
  const [date, setDate] = useState('')
  const [deposit, setDeposit] = useState<number | null>(null)
  const [installments, setInstallments] = useState(2)
  const [copied, setCopied] = useState(false)
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState<'pdf' | 'mail' | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  if (!profile) {
    return (
      <Shell onClose={onClose}>
        <div className="grid h-40 place-items-center"><Loader2 className="size-5 animate-spin text-muted" /></div>
      </Shell>
    )
  }

  const sel = packages.find((x) => x.p.id === pkgId) ?? packages[0]
  const money = (c: number) => formatMoney(c, profile.settings.currency)
  const pct = deposit ?? profile.settings.depositPercent
  const dep = Math.round((sel.p.price * pct) / 100)
  const rest = sel.p.price - dep
  const each = installments > 0 ? Math.ceil(rest / installments / 100) * 100 : 0
  const link = `${siteOrigin()}/${profile.handle}?paquete=${sel.p.id}`
  const today = nowIn(profile.settings.timeZone).date

  const text = [
    `Hola${client ? ` ${client.split(' ')[0]}` : ''}, te comparto la cotización de *${profile.displayName}*:`,
    '',
    `📸 *${sel.s.name} · ${sel.p.name}* — ${money(sel.p.price)}`,
    `⏱ ${formatDuration(sel.p.durationMin)}`,
    ...sel.p.features.map((f) => `• ${f}`),
    ...(date ? ['', `📅 ${formatDateLong(date)} (sujeto a disponibilidad)`] : []),
    '',
    '*Plan de pagos*',
    `• Anticipo para apartar: ${money(dep)} (${pct}%)`,
    installments > 0 ? `• ${installments} ${installments === 1 ? 'abono' : 'abonos'} de ${money(each)}` : `• Resto el día de la sesión: ${money(rest)}`,
    '',
    `Aparta tu fecha aquí: ${link}`,
  ].join('\n')

  const quote: QuoteData = {
    studio: { name: profile.displayName, handle: profile.handle, email: profile.contactEmail || undefined, whatsapp: profile.whatsapp || undefined, city: profile.city || undefined },
    client,
    service: sel.s.name,
    pkg: sel.p.name,
    price: sel.p.price,
    durationMin: sel.p.durationMin,
    features: sel.p.features,
    date,
    depositPct: pct,
    deposit: dep,
    installments,
    each,
    rest,
    currency: profile.settings.currency,
    link,
    today,
  }
  const downloadPdf = async () => {
    setBusy('pdf')
    setMsg(null)
    try {
      const doc = await buildQuotePdf(quote)
      doc.save(quoteFileName(profile.handle, client))
    } catch {
      setMsg({ ok: false, text: 'No se pudo generar el PDF.' })
    }
    setBusy(null)
  }
  const sendEmail = async () => {
    setBusy('mail')
    setMsg(null)
    try {
      const doc = await buildQuotePdf(quote)
      const pdf = (doc.output('datauristring') as string).split(',')[1]
      const out = await api<{ from: string }>('/api/admin/quotes/email', {
        method: 'POST',
        body: JSON.stringify({ to: email, clientName: client, packageId: sel.p.id, text, pdf }),
      })
      setMsg({ ok: true, text: `Enviada a ${email} desde ${out.from} con el PDF adjunto.` })
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message })
    }
    setBusy(null)
  }
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)

  const digits = phone.replace(/\D/g, '')
  const wa = `https://wa.me/${digits.length >= 8 ? digits : ''}?text=${encodeURIComponent(text)}`

  return (
    <Shell onClose={onClose}>
      <h2 className="text-xl font-semibold tracking-tight">Cotizar</h2>
      <p className="mt-1 text-sm text-muted">Arma la cotización con plan de abonos y mándala por WhatsApp, PDF o correo.</p>
      <div className="mt-5 grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <label className="label" htmlFor="q-pkg">Paquete</label>
          <select id="q-pkg" className="input" value={sel.p.id} onChange={(e) => setPkgId(e.target.value)}>
            {packages.map(({ s, p }) => (
              <option key={p.id} value={p.id}>
                {s.name} · {p.name} — {money(p.price)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="q-name">Cliente</label>
          <input id="q-name" className="input" placeholder="Ana" value={client} onChange={(e) => setClient(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="q-phone">WhatsApp</label>
          <input id="q-phone" className="input" inputMode="tel" placeholder="+52 81…" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </div>
        <div className="col-span-2">
          <label className="label" htmlFor="q-email">Correo <span className="text-subtle">(para enviarla por correo)</span></label>
          <input id="q-email" type="email" className="input" placeholder="ana@correo.com" value={email} onChange={(e) => setEmail(e.target.value.trim())} />
        </div>
        <div>
          <label className="label" htmlFor="q-date">Fecha <span className="text-subtle">(opcional)</span></label>
          <input id="q-date" type="date" min={today} className="input" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="label" htmlFor="q-dep">Anticipo</label>
            <div className="flex h-12 items-center rounded-2xl border border-line px-3 focus-within:border-ink">
              <input id="q-dep" className="min-w-0 flex-1 bg-transparent tabular-nums outline-none" inputMode="numeric" value={pct} onChange={(e) => setDeposit(Math.min(100, Number(e.target.value.replace(/\D/g, '')) || 0))} />
              <span className="text-xs text-muted">%</span>
            </div>
          </div>
          <div>
            <label className="label" htmlFor="q-n">Abonos</label>
            <select id="q-n" className="input px-3" value={installments} onChange={(e) => setInstallments(Number(e.target.value))}>
              {[0, 1, 2, 3, 4, 6].map((n) => <option key={n} value={n}>{n === 0 ? 'Ninguno' : n}</option>)}
            </select>
          </div>
        </div>
      </div>
      <pre className="mt-4 max-h-56 overflow-y-auto rounded-2xl bg-mist p-4 font-sans text-[13px] leading-relaxed whitespace-pre-wrap text-ink-soft">{text}</pre>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <button onClick={downloadPdf} disabled={busy !== null} className="btn-ghost">
          {busy === 'pdf' ? <Loader2 className="size-4 animate-spin" /> : <FileDown className="size-4" />} Descargar PDF
        </button>
        <button onClick={sendEmail} disabled={busy !== null || !emailOk} className="btn-ghost" title={emailOk ? '' : 'Escribe el correo del cliente'}>
          {busy === 'mail' ? <Loader2 className="size-4 animate-spin" /> : <Mail className="size-4" />} Enviar por correo
        </button>
      </div>
      {msg && <p className={`mt-2 text-sm ${msg.ok ? 'text-ok' : 'text-bad'}`}>{msg.text}</p>}
      <div className="mt-2 flex gap-2">
        <button
          onClick={async () => {
            await navigator.clipboard.writeText(text).catch(() => null)
            setCopied(true)
            setTimeout(() => setCopied(false), 1500)
          }}
          className="btn-ghost flex-1"
        >
          {copied ? <Check className="size-4" /> : <Copy className="size-4" />} {copied ? 'Copiado' : 'Copiar'}
        </button>
        <a href={wa} target="_blank" rel="noreferrer" className="btn-primary flex-1">
          <WhatsAppIcon className="size-4" /> WhatsApp
        </a>
      </div>
    </Shell>
  )
}

function Shell({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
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
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 20, opacity: 0 }}
        transition={{ type: 'spring', bounce: 0.15, duration: 0.5 }}
        className="relative max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-[28px] bg-paper p-6 shadow-2xl"
      >
        <button onClick={onClose} className="absolute top-5 right-5 grid size-9 place-items-center rounded-full hover:bg-mist" aria-label="Cerrar">
          <X className="size-4" />
        </button>
        {children}
      </motion.div>
    </motion.div>
  )
}
