import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { AtSign, Building2, Mail, MapPin, Phone } from 'lucide-react'
import { getUserByHandle, toPublic } from '@/lib/db'
import { initials, platform } from '@/lib/model'
import { BookingFlow } from './BookingFlow'

export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ handle: string }>; searchParams: Promise<{ paquete?: string; cancelado?: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const user = await getUserByHandle((await params).handle)
  if (!user) return { title: 'Perfil no encontrado' }
  return {
    title: `${user.displayName} — Agenda tu sesión`,
    description: user.bio || `Agenda tu sesión de foto o video con ${user.displayName}.`,
  }
}

export default async function ProfilePage({ params, searchParams }: Props) {
  const user = await getUserByHandle((await params).handle)
  if (!user) notFound()
  const profile = toPublic(user)
  const sp = await searchParams
  const ig = profile.instagram.replace(/^@/, '')

  return (
    <div className="min-h-dvh">
      <header className="border-b border-line">
        <div className="mx-auto max-w-6xl px-5 pt-8 pb-8 sm:pt-12">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-5">
              <span className="grid size-16 shrink-0 place-items-center rounded-[20px] bg-ink text-xl font-semibold text-paper sm:size-20 sm:text-2xl">
                {initials(profile.displayName)}
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{profile.displayName}</h1>
                  {profile.kind === 'brand' && (
                    <span className="chip h-6 text-[11px]">
                      <Building2 className="size-3" /> Estudio
                    </span>
                  )}
                </div>
                {profile.bio && <p className="mt-1 max-w-xl text-muted">{profile.bio}</p>}
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
                  {profile.city && <span className="flex items-center gap-1.5"><MapPin className="size-3.5" />{profile.city}</span>}
                  {ig && (
                    <a href={`https://instagram.com/${ig}`} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 hover:text-ink">
                      <AtSign className="size-3.5" />{ig}
                    </a>
                  )}
                  {profile.contactEmail && (
                    <a href={`mailto:${profile.contactEmail}`} className="flex items-center gap-1.5 hover:text-ink"><Mail className="size-3.5" />Correo</a>
                  )}
                  {profile.phone && (
                    <a href={`tel:${profile.phone}`} className="flex items-center gap-1.5 hover:text-ink"><Phone className="size-3.5" />{profile.phone}</a>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </header>
      <BookingFlow profile={profile} initialPackage={sp.paquete} cancelled={sp.cancelado === '1'} />
      <footer className="pb-28 text-center text-xs text-subtle lg:pb-10">
        Reservas con{' '}
        <Link href="/" className="font-medium text-muted hover:text-ink">{platform.name}</Link>
      </footer>
    </div>
  )
}
