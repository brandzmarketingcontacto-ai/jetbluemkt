import Link from 'next/link'
import { platform } from '@/lib/model'

export function Logo({ href = '/' }: { href?: string }) {
  return (
    <Link href={href} className="group inline-flex items-center gap-2.5" aria-label={platform.name}>
      <span className="relative grid size-8 place-items-center rounded-[10px] bg-ink text-paper transition-transform duration-500 ease-(--ease-out-expo) group-hover:rotate-90">
        <span className="size-3 rounded-full border-[2.5px] border-paper" />
      </span>
      <span className="text-[17px] font-semibold tracking-tight">{platform.name}</span>
    </Link>
  )
}
