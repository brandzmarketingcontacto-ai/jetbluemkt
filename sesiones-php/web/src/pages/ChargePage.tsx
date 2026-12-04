import { Check, CreditCard, Loader2 } from 'lucide-react'
import { useState } from 'react'
import { useParams, useSearchParams } from 'react-router'
import { WhatsAppIcon } from '@/components/Icons'
import { Loading, NotFound } from '@/components/Status'
import { api, useApi, useTitle } from '@/lib/api'
import { formatDateLong } from '@/lib/dates'
import { formatMoney, initials, platform, whatsappUrl } from '@/lib/model'
import { hardNavigate } from '@/lib/nav'
import type { Charge } from '@/lib/types'
import { ManualPay, type ManualPayInfo } from '@/views/ManualPay'

type Data = {
  charge: Charge
  studio: { displayName: string; handle: string; whatsapp: string; avatarUrl: string | null }
  canPayOnline: boolean
  bank: { bank: string; holder: string; clabe: string } | null
  manual: ManualPayInfo | null
}

/** Página pública de un link de cobro: /p/{token} */
export function ChargePage() {
  const { token = '' } = useParams()
  const [sp] = useSearchParams()
  const session = sp.get('session_id')
  const { data, loading } = useApi<Data>(`/api/p/${encodeURIComponent(token)}${session ? `?session_id=${encodeURIComponent(session)}` : ''}`)
  useTitle(data ? `Pago a ${data.studio.displayName}` : 'Pago')
  const [amount, setAmount] = useState<string | null>(null)
  const [paying, setPaying] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (loading && !data) return <Loading />
  if (!data) return <NotFound title="Link de pago no válido" />
  const { charge: c, studio } = data
  const money = (n: number) => formatMoney(n, c.currency)
  const value = amount ?? String(c.remaining / 100)
  const wa = whatsappUrl(studio.whatsapp, `Hola ${studio.displayName}, quiero pagar ${c.concept}. ¿Cómo te pago?`)
  const done = c.status === 'paid'
  const cancelled = c.status === 'cancelled'

  return (
    <div className="grid min-h-dvh place-items-center bg-mist/60 p-4 sm:p-6">
      <div className="w-full max-w-md">
        <div className="card overflow-hidden">
          <div className="flex items-center gap-3 border-b border-line p-5">
            <span className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-ink text-xs font-semibold text-paper">
              {studio.avatarUrl ? <img src={studio.avatarUrl} alt="" className="size-full object-cover" /> : initials(studio.displayName)}
            </span>
            <div className="min-w-0">
              <p className="truncate font-semibold">{studio.displayName}</p>
              <p className="text-xs text-muted">Solicitud de pago para {c.clientName}</p>
            </div>
          </div>

          <div className="p-6">
            <p className="text-sm text-muted">{c.concept}</p>
            {c.bookingLabel && <p className="text-xs text-subtle">{c.bookingLabel}</p>}
            <p className="mt-4 text-5xl font-semibold tracking-tight tabular-nums">{money(done ? c.paid : c.remaining)}</p>
            <p className="mt-1 text-xs text-muted">
              {done ? 'Pagado' : c.paid ? `Ya pagaste ${money(c.paid)}` : c.dueDate ? `Vence el ${formatDateLong(c.dueDate).toLowerCase()}` : 'Pendiente'}
            </p>

            {done ? (
              <p className="mt-6 flex items-center gap-2 rounded-2xl bg-ok/10 p-4 text-sm font-medium text-ok">
                <Check className="size-4" /> ¡Pago recibido! Gracias.
              </p>
            ) : cancelled ? (
              <p className="mt-6 rounded-2xl bg-mist p-4 text-sm text-muted">Este cobro ya no está activo. Contacta a {studio.displayName}.</p>
            ) : (
              <div className="mt-6 space-y-3">
                {data.canPayOnline && (
                  <>
                    {c.allowPartial && (
                      <div>
                        <label className="label" htmlFor="pay-amt">¿Cuánto quieres pagar?</label>
                        <input id="pay-amt" className="input text-lg font-semibold tabular-nums" inputMode="decimal" value={value} onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))} />
                        <p className="mt-1 text-xs text-muted">Puedes abonar una parte ahora y el resto después.</p>
                      </div>
                    )}
                    <button
                      className="btn-primary h-12 w-full"
                      disabled={paying || !Number(value)}
                      onClick={async () => {
                        setPaying(true)
                        setError(null)
                        try {
                          const { url } = await api<{ url: string }>(`/api/p/${token}/pay`, { method: 'POST', body: JSON.stringify(c.allowPartial ? { amount: value } : {}) })
                          hardNavigate(url)
                        } catch (e) {
                          setError((e as Error).message)
                          setPaying(false)
                        }
                      }}
                    >
                      {paying ? <Loader2 className="size-4 animate-spin" /> : <><CreditCard className="size-4" /> Pagar {money(Math.round(Number(value) * 100) || 0)}</>}
                    </button>
                    <p className="text-center text-xs text-muted">Tarjeta de crédito o débito · pago seguro con Stripe</p>
                    {error && <p className="text-sm text-bad">{error}</p>}
                  </>
                )}

                {data.manual ? (
                  <div className={data.canPayOnline ? 'mt-5 border-t border-line pt-5' : ''}>
                    <ManualPay
                      info={data.manual}
                      amount={c.remaining}
                      currency={c.currency}
                      concept={c.concept}
                      reference={token.slice(-6).toUpperCase()}
                      studioName={studio.displayName}
                      whatsappFallback={studio.whatsapp}
                      title={data.canPayOnline ? 'O paga sin tarjeta' : 'Cómo pagar'}
                    />
                  </div>
                ) : (
                  !data.canPayOnline && (
                    <p className="rounded-2xl bg-mist p-4 text-sm text-muted">
                      Contacta a {studio.displayName} para pagar.
                      {wa && (
                        <a href={wa} target="_blank" rel="noreferrer" className="mt-3 flex items-center gap-2 font-medium text-ink">
                          <WhatsAppIcon className="size-4" /> Escribir por WhatsApp
                        </a>
                      )}
                    </p>
                  )
                )}
              </div>
            )}
          </div>
        </div>
        <p className="mt-6 text-center text-xs text-subtle">
          Cobro con <a href="/" className="font-medium text-muted hover:text-ink">{platform.domain}</a>
        </p>
      </div>
    </div>
  )
}
