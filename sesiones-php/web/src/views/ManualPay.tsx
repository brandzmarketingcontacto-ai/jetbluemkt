import { Check, Copy, Landmark, Store } from 'lucide-react'
import { useState } from 'react'
import { WhatsAppIcon } from '@/components/Icons'
import { formatMoney, whatsappUrl } from '@/lib/model'

export type ManualPayInfo = {
  bank: { bank: string; holder: string; clabe: string } | null
  oxxo: { card: string; bank: string; holder: string } | null
  whatsapp: string | null
}

const group = (s: string) => s.replace(/\s/g, '').replace(/(.{4})/g, '$1 ').trim()

function CopyRow({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="mt-3 flex items-center justify-between gap-2 rounded-2xl bg-mist/70 py-2 pr-2 pl-3.5">
      <div className="min-w-0">
        <p className="text-[11px] text-muted">{label}</p>
        <p className="font-mono text-sm font-semibold break-all sm:text-[15px]">{group(value)}</p>
      </div>
      <button
        type="button"
        className="btn-ghost btn-sm h-9 shrink-0 bg-paper px-3"
        aria-label={`Copiar ${label}`}
        onClick={async () => {
          await navigator.clipboard?.writeText(value.replace(/\s/g, '')).catch(() => null)
          setCopied(true)
          setTimeout(() => setCopied(false), 1400)
        }}
      >
        {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
        <span className="hidden sm:inline">{copied ? 'Copiado' : 'Copiar'}</span>
      </button>
    </div>
  )
}

/**
 * Cómo pagar sin Stripe: transferencia (CLABE), depósito en OXXO a tarjeta
 * y WhatsApp para mandar comprobante o coordinar el pago.
 */
export function ManualPay({
  info,
  amount,
  currency,
  concept,
  reference,
  studioName,
  whatsappFallback,
  title,
}: {
  info: ManualPayInfo
  amount: number
  currency: string
  concept: string
  reference?: string
  studioName: string
  whatsappFallback?: string
  title?: string
}) {
  const money = formatMoney(amount, currency)
  const number = info.whatsapp || whatsappFallback || ''
  const onlyWhatsapp = !info.bank && !info.oxxo
  const ref = reference ? ` (ref. ${reference})` : ''
  const wa = whatsappUrl(
    number,
    onlyWhatsapp
      ? `Hola ${studioName}, quiero pagar ${money} de ${concept}${ref}. ¿Cómo te lo envío?`
      : `Hola ${studioName}, ya hice mi pago de ${money} por ${concept}${ref}. Te comparto el comprobante.`,
  )

  return (
    <div className="space-y-3 text-left">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm font-semibold">{title ?? 'Cómo pagar'}</p>
        {reference && (
          <p className="text-xs text-muted">
            Referencia <span className="font-mono font-semibold text-ink">{reference}</span>
          </p>
        )}
      </div>

      {info.bank && (
        <div className="rounded-3xl border border-line p-5">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <Landmark className="size-4" /> Transferencia SPEI
          </p>
          <p className="mt-1 text-xs text-muted">
            {[info.bank.bank, info.bank.holder].filter(Boolean).join(' · ')}
          </p>
          <CopyRow label="CLABE" value={info.bank.clabe} />
        </div>
      )}

      {info.oxxo && (
        <div className="rounded-3xl border border-line p-5">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <Store className="size-4" /> Depósito en OXXO
          </p>
          <p className="mt-1 text-xs text-muted">
            En caja pide un depósito a tarjeta{info.oxxo.bank ? ` ${info.oxxo.bank}` : ''}
            {info.oxxo.holder ? ` a nombre de ${info.oxxo.holder}` : ''}. OXXO cobra una pequeña comisión.
          </p>
          <CopyRow label="Número de tarjeta" value={info.oxxo.card} />
        </div>
      )}

      {wa && (
        <a href={wa} target="_blank" rel="noreferrer" className={`${onlyWhatsapp ? 'btn-primary' : 'btn-ghost'} h-12 w-full`}>
          <WhatsAppIcon className="size-4" /> {onlyWhatsapp ? 'Coordinar pago por WhatsApp' : 'Mandar comprobante por WhatsApp'}
        </a>
      )}
      {!onlyWhatsapp && (
        <p className="text-center text-xs text-muted">
          Paga {money}
          {reference ? ` con la referencia ${reference}` : ''}. {studioName} confirmará tu pago al recibirlo.
        </p>
      )}
    </div>
  )
}
