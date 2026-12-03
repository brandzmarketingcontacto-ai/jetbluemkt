
import { Check, Link2 } from 'lucide-react'
import { useState } from 'react'
import { siteOrigin } from '@/lib/nav'

export function CopyLink({ path, compact }: { path: string; compact?: boolean }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    const url = `${siteOrigin()}${path}`
    try {
      await navigator.clipboard.writeText(url)
    } catch {
      window.prompt('Copia el link', url)
    }
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }
  return (
    <button onClick={copy} className={compact ? 'btn-ghost btn-sm h-8 px-3 text-xs' : 'btn-primary btn-sm'}>
      {copied ? <Check className="size-3.5" /> : <Link2 className="size-3.5" />}
      {copied ? 'Copiado' : 'Copiar link'}
    </button>
  )
}
