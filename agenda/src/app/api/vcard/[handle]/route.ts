import { getUserByHandle } from '@/lib/db'
import { appUrl } from '@/lib/env'

const esc = (s: string) => s.replace(/([,;\\])/g, '\\$1').replace(/\n/g, '\\n')

/** Descarga de contacto (.vcf) para "Guardar contacto" desde la tarjeta digital. */
export async function GET(_req: Request, ctx: { params: Promise<{ handle: string }> }) {
  const user = await getUserByHandle((await ctx.params).handle)
  if (!user) return new Response('No encontrado', { status: 404 })
  const lines = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `FN:${esc(user.displayName)}`,
    user.kind === 'brand' ? `ORG:${esc(user.displayName)}` : `N:${esc(user.displayName)};;;;`,
    user.whatsapp && `TEL;TYPE=CELL:${esc(user.whatsapp)}`,
    user.phone && user.phone !== user.whatsapp && `TEL;TYPE=WORK:${esc(user.phone)}`,
    user.contactEmail && `EMAIL:${esc(user.contactEmail)}`,
    `URL:${appUrl()}/${user.handle}`,
    user.city && `ADR;TYPE=WORK:;;;${esc(user.city)};;;`,
    user.bio && `NOTE:${esc(user.bio)}`,
    'END:VCARD',
  ].filter(Boolean)
  return new Response(lines.join('\r\n'), {
    headers: {
      'Content-Type': 'text/vcard; charset=utf-8',
      'Content-Disposition': `attachment; filename="${user.handle}.vcf"`,
    },
  })
}
