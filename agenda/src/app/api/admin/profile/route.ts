import { z } from 'zod'
import { userOr401 } from '@/lib/auth'
import { isHandleTaken, saveUser, toPublic } from '@/lib/db'
import { CURRENCIES, HANDLE_RE, normalizeUrl, RESERVED_HANDLES } from '@/lib/model'
import { profileImageUrls } from '@/lib/profile-images'

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)
const id = z.string().regex(/^[a-z0-9-]{1,40}$/)

const schema = z.object({
  handle: z.string().trim().toLowerCase(),
  displayName: z.string().trim().min(2).max(80),
  kind: z.enum(['personal', 'brand']),
  bio: z.string().trim().max(400),
  city: z.string().trim().max(80),
  contactEmail: z.union([z.email(), z.literal('')]),
  phone: z.string().trim().max(40),
  instagram: z.string().trim().max(60),
  whatsapp: z.string().trim().max(30),
  links: z
    .array(z.object({ label: z.string().trim().min(1).max(40), url: z.string().trim().min(3).max(300) }))
    .max(10),
  avatarKey: z.string().max(200).optional(),
  coverKey: z.string().max(200).optional(),
  settings: z.object({
    payOptions: z.object({ deposit: z.boolean(), full: z.boolean(), later: z.boolean() }),
    timeZone: z.string().max(60),
    currency: z.enum(CURRENCIES as [string, ...string[]]),
    depositPercent: z.number().int().min(1).max(100),
    holdMinutes: z.number().int().min(10).max(240),
    bufferMin: z.number().int().min(0).max(240),
    slotStepMin: z.number().int().refine((n) => [15, 30, 60].includes(n)),
    minLeadHours: z.number().int().min(0).max(720),
    horizonDays: z.number().int().min(7).max(365),
    hours: z.record(z.string(), z.union([z.tuple([hhmm, hhmm]), z.null()])),
    blockedDates: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).max(200),
  }),
  services: z
    .array(
      z.object({
        id,
        name: z.string().trim().min(1).max(60),
        description: z.string().trim().max(200),
        packages: z
          .array(
            z.object({
              id,
              name: z.string().trim().min(1).max(60),
              durationMin: z.number().int().min(15).max(24 * 60),
              price: z.number().int().min(0).max(1e9),
              features: z.array(z.string().trim().min(1).max(80)).max(12),
              popular: z.boolean().optional(),
            }),
          )
          .min(1)
          .max(8),
      }),
    )
    .min(1)
    .max(8),
})

export async function PATCH(req: Request) {
  const { user, denied } = await userOr401()
  if (denied) return denied
  const parsed = schema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    return Response.json({ error: `Revisa el campo: ${issue?.path.join(' › ') || 'formulario'}` }, { status: 400 })
  }
  const data = parsed.data

  if (!HANDLE_RE.test(data.handle) || RESERVED_HANDLES.has(data.handle)) {
    return Response.json({ error: 'Ese link no es válido. Usa 3–30 letras, números o guiones.' }, { status: 400 })
  }
  if (data.handle !== user.handle && (await isHandleTaken(data.handle, user.id))) {
    return Response.json({ error: 'Ese link ya está en uso.' }, { status: 409 })
  }
  for (const [day, range] of Object.entries(data.settings.hours)) {
    if (range && range[0] >= range[1]) return Response.json({ error: `Horario inválido (día ${day}).` }, { status: 400 })
  }
  const pkgIds = data.services.flatMap((s) => s.packages.map((p) => p.id))
  if (new Set(pkgIds).size !== pkgIds.length) return Response.json({ error: 'Hay paquetes duplicados.' }, { status: 400 })

  for (const k of [data.avatarKey, data.coverKey]) {
    if (k && !k.startsWith(`profiles/${user.id}/`)) return Response.json({ error: 'Imagen inválida' }, { status: 400 })
  }
  data.links = data.links.map((l) => ({ label: l.label, url: normalizeUrl(l.url) }))

  const previousHandle = user.handle
  const next = {
    ...user,
    ...data,
    settings: {
      ...data.settings,
      hours: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, data.settings.hours[d] ?? null])),
    },
  }
  await saveUser(next, previousHandle)
  return Response.json({ profile: toPublic(next), images: await profileImageUrls(next) })
}
