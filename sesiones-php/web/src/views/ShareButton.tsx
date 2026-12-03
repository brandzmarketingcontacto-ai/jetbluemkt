
import { Check, Share2 } from 'lucide-react'
import { useState } from 'react'
import { currentUrl } from '@/lib/nav'

export function ShareButton({ title }: { title: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      type="button"
      onClick={async () => {
        const url = currentUrl().split('?')[0]
        if (navigator.share) {
          try {
            await navigator.share({ title, url })
            return
          } catch {
            /* cancelado */
          }
        }
        await navigator.clipboard.writeText(url).catch(() => null)
        setCopied(true)
        setTimeout(() => setCopied(false), 1600)
      }}
      className="grid size-12 place-items-center rounded-full border border-line bg-paper transition hover:border-ink"
      aria-label="Compartir"
      title="Compartir"
    >
      {copied ? <Check className="size-4" /> : <Share2 className="size-4" />}
    </button>
  )
}
