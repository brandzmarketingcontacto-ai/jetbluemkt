import Link from 'next/link'
import { useParams, useSearchParams } from 'react-router'
import { ArrowUpRight, AtSign, CalendarDays, Contact, Mail, MapPin, Phone, Star } from 'lucide-react'
import { WhatsAppIcon } from '@/components/Icons'
import { Loading, NotFound } from '@/components/Status'
import { useApi, useTitle } from '@/lib/api'
import { initials, platform, type PublicProfile, whatsappUrl } from '@/lib/model'
import { BookingFlow } from '@/views/BookingFlow'
import { ShareButton } from '@/views/ShareButton'

function hostOf(url: string) {
  try {
    return new URL(url).host.replace(/^www\./, '')
  } catch {
    return url
  }
}

type Data = {
  profile: PublicProfile
  images: { avatarUrl: string | null; coverUrl: string | null; packages?: Record<string, string> }
  ref?: string | null
  portfolio?: { thumb: string; width?: number | null; height?: number | null }[]
}

export function ProfilePage() {
  const { handle = '' } = useParams()
  const [sp] = useSearchParams()
  const ref = sp.get('ref') ?? ''
  const { data, error, loading } = useApi<Data>(`/api/profiles/${encodeURIComponent(handle.toLowerCase())}${ref ? `?ref=${encodeURIComponent(ref)}` : ''}`)
  useTitle(data ? `${data.profile.displayName} — Agenda tu sesión` : undefined)
  if (loading && !data) return <Loading />
  if (error || !data) return <NotFound title="Perfil no encontrado" />
  const profile = data.profile
  const { avatarUrl, coverUrl } = data.images
  const ig = profile.instagram.replace(/^@/, '').trim()
  const wa = whatsappUrl(profile.whatsapp, `Hola ${profile.displayName}, vi tu página en ${platform.domain} y quiero información sobre una sesión.`)
  const paquete = sp.get('paquete') ?? undefined
  const cancelled = sp.get('cancelado') === '1'

  return (
    <div className="min-h-dvh">
      {/* Tarjeta digital */}
      <section className="mx-auto max-w-6xl px-3 pt-3 sm:px-5 sm:pt-5">
        <div className="on-photo relative h-48 overflow-hidden rounded-[28px] bg-ink sm:h-72 sm:rounded-[36px]">
          {coverUrl ? (
            <img src={coverUrl} alt="" className="size-full object-cover" />
          ) : (
            <div
              className="size-full"
              style={{ background: 'radial-gradient(70% 90% at 80% 10%, #3b3b3b 0%, transparent 60%), radial-gradient(60% 80% at 10% 100%, #262626 0%, transparent 60%), #0a0a0a' }}
            />
          )}
          <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-ink/40 to-transparent" />
        </div>

        <div className="px-2 sm:px-8">
          <div className="-mt-14 flex flex-col gap-5 sm:-mt-16 sm:flex-row sm:items-end sm:justify-between">
            <div className="relative size-28 shrink-0 overflow-hidden rounded-[30px] bg-ink ring-[6px] ring-paper sm:size-32">
              {avatarUrl ? (
                <img src={avatarUrl} alt={profile.displayName} className="size-full object-cover" />
              ) : (
                <span className="grid size-full place-items-center text-3xl font-semibold text-paper">{initials(profile.displayName)}</span>
              )}
            </div>
            <div className="grid w-full grid-cols-[1fr_1fr_auto_auto] items-center gap-2 sm:flex sm:w-auto sm:pb-2">
              {wa && (
                <a href={wa} target="_blank" rel="noreferrer" className="btn-primary h-12 px-4 sm:px-5">
                  <WhatsAppIcon className="size-5" /> WhatsApp
                </a>
              )}
              <a href="#reservar" className={`btn h-12 px-4 sm:px-5 ${wa ? 'border border-line bg-paper hover:border-ink' : 'bg-ink text-paper hover:bg-ink-soft'}`}>
                <CalendarDays className="size-4" /> Reservar
              </a>
              <a href={`/api/vcard/${profile.handle}`} className="grid size-12 place-items-center rounded-full border border-line bg-paper transition hover:border-ink" title="Guardar contacto" aria-label="Guardar contacto">
                <Contact className="size-4" />
              </a>
              <ShareButton title={profile.displayName} />
            </div>
          </div>

          <div className="mt-5 grid gap-8 pb-10 lg:grid-cols-[1.2fr_1fr]">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{profile.displayName}</h1>
                <span className="chip h-6 text-[11px]">{profile.kind === 'brand' ? 'Estudio' : 'Fotógrafo/a · Videógrafo/a'}</span>
              </div>
              {profile.bio && <p className="mt-3 max-w-xl text-[17px] leading-relaxed text-ink-soft">{profile.bio}</p>}
              <div className="mt-4 flex flex-wrap gap-2">
                {profile.city && (
                  <span className="chip h-9 bg-mist px-3.5 text-sm font-normal">
                    <MapPin className="size-3.5" /> {profile.city}
                  </span>
                )}
                {ig && (
                  <a href={`https://instagram.com/${ig}`} target="_blank" rel="noreferrer" className="chip h-9 px-3.5 text-sm font-normal transition hover:border-ink">
                    <AtSign className="size-3.5" /> {ig}
                  </a>
                )}
                {profile.contactEmail && (
                  <a href={`mailto:${profile.contactEmail}`} className="chip h-9 px-3.5 text-sm font-normal transition hover:border-ink">
                    <Mail className="size-3.5" /> {profile.contactEmail}
                  </a>
                )}
                {profile.phone && (
                  <a href={`tel:${profile.phone}`} className="chip h-9 px-3.5 text-sm font-normal transition hover:border-ink">
                    <Phone className="size-3.5" /> {profile.phone}
                  </a>
                )}
              </div>
            </div>

            {profile.links.length > 0 && (
              <ul className="grid gap-2 self-start">
                {profile.links.map((l) => (
                  <li key={l.url + l.label}>
                    <a
                      href={l.url}
                      target="_blank"
                      rel="noreferrer"
                      className="group flex items-center justify-between gap-4 rounded-2xl border border-line px-5 py-3.5 transition hover:border-ink hover:bg-ink hover:text-paper"
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{l.label}</span>
                        <span className="block truncate text-xs text-muted group-hover:text-paper/60">{hostOf(l.url)}</span>
                      </span>
                      <ArrowUpRight className="size-4 shrink-0 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      {(data.portfolio?.length ?? 0) > 0 && (
        <section className="border-t border-line">
          <div className="mx-auto max-w-6xl px-5 py-10">
            <p className="eyebrow">Portafolio</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Trabajo reciente</h2>
            <div className="mt-6 columns-2 gap-2 sm:columns-3 sm:gap-3 lg:columns-4">
              {data.portfolio!.map((p, i) => (
                <img
                  key={i}
                  src={p.thumb}
                  alt=""
                  loading="lazy"
                  className="mb-2 w-full break-inside-avoid rounded-2xl bg-mist object-cover sm:mb-3"
                  style={p.width && p.height ? { aspectRatio: `${p.width} / ${p.height}` } : undefined}
                />
              ))}
            </div>
          </div>
        </section>
      )}

      {(profile.reviews?.length ?? 0) > 0 && <Reviews reviews={profile.reviews!} />}

      {/* Reserva */}
      <section id="reservar" className="scroll-mt-4 border-t border-line">
        <div className="mx-auto max-w-6xl px-5 pt-10">
          <p className="eyebrow">Agenda</p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Reserva tu sesión</h2>
        </div>
        <BookingFlow profile={profile} initialPackage={paquete} cancelled={cancelled} packageImages={data.images.packages ?? {}} refCode={data.ref ?? undefined} />
      </section>

      {wa && (
        <a
          href={wa}
          target="_blank"
          rel="noreferrer"
          className="fixed right-4 bottom-24 z-30 grid size-14 place-items-center rounded-full bg-ink text-paper shadow-[0_15px_40px_-10px_rgba(0,0,0,0.5)] transition hover:scale-105 lg:right-6 lg:bottom-6"
          aria-label="Escribir por WhatsApp"
          title="Escribir por WhatsApp"
        >
          <WhatsAppIcon className="size-6" />
        </a>
      )}

      <footer className="pb-28 text-center text-xs text-subtle lg:pb-10">
        Tarjeta y reservas con{' '}
        <Link href="/" className="font-medium text-muted hover:text-ink">{platform.domain}</Link>
      </footer>
    </div>
  )
}

function Reviews({ reviews }: { reviews: NonNullable<PublicProfile['reviews']> }) {
  const avg = reviews.reduce((a, r) => a + r.rating, 0) / reviews.length
  return (
    <section className="border-t border-line">
      <div className="mx-auto max-w-6xl px-5 py-10">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="eyebrow">Reseñas</p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Lo que dicen los clientes</h2>
          </div>
          <p className="flex items-center gap-1.5 text-sm text-muted">
            <Star className="size-4 fill-ink text-ink" />
            <span className="font-semibold text-ink">{avg.toFixed(1)}</span> · {reviews.length} {reviews.length === 1 ? 'reseña' : 'reseñas'}
          </p>
        </div>
        <div className="mt-6 flex snap-x gap-3 overflow-x-auto pb-2 [scrollbar-width:none]">
          {reviews.slice(0, 12).map((r, i) => (
            <figure key={i} className="card w-72 shrink-0 snap-start p-5">
              <div className="flex gap-0.5">
                {Array.from({ length: 5 }, (_, k) => (
                  <Star key={k} className={`size-3.5 ${k < r.rating ? 'fill-ink text-ink' : 'text-line'}`} />
                ))}
              </div>
              <blockquote className="mt-3 text-[15px] leading-relaxed text-ink-soft">“{r.text}”</blockquote>
              <figcaption className="mt-3 text-sm font-medium">{r.name}</figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  )
}
