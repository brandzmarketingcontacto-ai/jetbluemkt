import Link from 'next/link'
import { useEffect } from 'react'
import { Navigate, Outlet, useNavigate, useOutletContext, useParams, useSearchParams } from 'react-router'
import { ImageIcon, Lock, Play } from 'lucide-react'
import { Logo } from '@/components/Logo'
import { ErrorBox, Loading } from '@/components/Status'
import { useApi, useTitle } from '@/lib/api'
import { formatDateShort } from '@/lib/dates'
import type { PublicProfile } from '@/lib/model'
import type { Booking, FileItem, Gallery } from '@/lib/types'
import { AdminNav } from '@/views/AdminNav'
import { BookingsBoard } from '@/views/BookingsBoard'
import { CopyLink } from '@/views/CopyLink'
import { GalleryEditor, type EditorFile } from '@/views/GalleryEditor'
import { NewGallery } from '@/views/NewGallery'
import { ProfileEditor } from '@/views/ProfileEditor'
import { SuperPanel, type UserRow } from '@/views/SuperPanel'

type Me = PublicProfile & { email: string; isSuper: boolean }
type Images = { avatarUrl: string | null; coverUrl: string | null }

export function AdminLayout() {
  const { data, loading } = useApi<{ user: Me | null }>('/api/me')
  if (loading && !data) return <Loading />
  if (!data?.user) return <Navigate to="/entrar" replace />
  const user = data.user
  return (
    <div className="min-h-dvh bg-mist/50">
      <header className="sticky top-0 z-30 border-b border-line bg-paper/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-5">
          <span className="hidden sm:block"><Logo href="/admin" /></span>
          <AdminNav handle={user.handle} displayName={user.displayName} isSuper={user.isSuper} />
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-8">
        <Outlet context={user} />
      </main>
    </div>
  )
}

const useMe = () => useOutletContext<Me>()

export function AdminHome() {
  useTitle('Agenda')
  const { data, error } = useApi<{ bookings: Booking[]; galleryCount: number; handle: string; currency: string; timeZone: string; depositPercent: number }>('/api/admin/bookings')
  if (error) return <ErrorBox message={error.message} />
  if (!data) return <Loading />
  return (
    <BookingsBoard
      initial={data.bookings}
      galleryCount={data.galleryCount}
      handle={data.handle}
      currency={data.currency}
      timeZone={data.timeZone}
      depositPercent={data.depositPercent}
    />
  )
}

type GalleryCard = { id: string; slug: string; title: string; clientName: string; createdAt: string; published: boolean; hasPin: boolean; photos: number; videos: number; coverUrl: string | null }

export function Entregas() {
  useTitle('Entregas')
  const { data, error } = useApi<{ galleries: GalleryCard[] }>('/api/admin/galleries')
  if (error) return <ErrorBox message={error.message} />
  if (!data) return <Loading />
  const items = data.galleries
  return (
    <div>
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="eyebrow">Entregas</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">Galerías de clientes</h1>
          <p className="mt-1 text-sm text-muted">Cada entrega tiene su propio link privado.</p>
        </div>
        <NewGallery />
      </div>
      {items.length === 0 ? (
        <div className="card mt-8 grid place-items-center px-6 py-20 text-center">
          <span className="grid size-14 place-items-center rounded-2xl bg-mist"><ImageIcon className="size-6" /></span>
          <p className="mt-4 font-medium">Aún no hay entregas</p>
          <p className="mt-1 max-w-xs text-sm text-muted">Crea una nueva o genera una desde una reserva en la agenda.</p>
        </div>
      ) : (
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((g) => (
            <div key={g.id} className="group card overflow-hidden transition hover:shadow-[0_20px_60px_-30px_rgba(0,0,0,0.35)]">
              <Link href={`/admin/entregas/${g.id}`} className="relative block aspect-[4/3] overflow-hidden bg-mist">
                {g.coverUrl ? (
                  <img src={g.coverUrl} alt="" className="size-full object-cover transition duration-700 ease-(--ease-out-expo) group-hover:scale-105" />
                ) : (
                  <span className="grid size-full place-items-center text-sm text-subtle">Sin archivos</span>
                )}
                <span className="absolute top-3 left-3 flex gap-1.5">
                  {!g.published && <span className="chip border-0 bg-paper/90 backdrop-blur">Borrador</span>}
                  {g.hasPin && <span className="chip border-0 bg-paper/90 backdrop-blur"><Lock className="size-3" /> PIN</span>}
                </span>
              </Link>
              <div className="p-5">
                <Link href={`/admin/entregas/${g.id}`} className="block">
                  <p className="truncate font-semibold">{g.title}</p>
                  <p className="truncate text-sm text-muted">{g.clientName} · {formatDateShort(g.createdAt.slice(0, 10))}</p>
                </Link>
                <div className="mt-4 flex items-center justify-between">
                  <span className="flex items-center gap-3 text-xs text-muted">
                    <span className="flex items-center gap-1"><ImageIcon className="size-3.5" /> {g.photos}</span>
                    <span className="flex items-center gap-1"><Play className="size-3.5" /> {g.videos}</span>
                  </span>
                  <CopyLink path={`/g/${g.slug}`} compact />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export function EntregaEditor() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { data, error } = useApi<{ gallery: Omit<Gallery, 'files' | 'pinHash'> & { hasPin: boolean }; files: (FileItem & { thumbUrl: string | null })[]; bookingLabel: string | null }>(`/api/admin/galleries/${id}`)
  useTitle(data?.gallery.title)
  useEffect(() => {
    if (error?.status === 404) navigate('/admin/entregas', { replace: true })
  }, [error, navigate])
  if (error) return <ErrorBox message={error.message} />
  if (!data) return <Loading />
  return <GalleryEditor key={data.gallery.id} gallery={data.gallery} initialFiles={data.files as EditorFile[]} bookingLabel={data.bookingLabel} />
}

export function Perfil() {
  useTitle('Mi perfil')
  const [sp] = useSearchParams()
  const { data, error } = useApi<{ profile: PublicProfile; images: Images; defaultContract: string }>('/api/admin/profile')
  if (error) return <ErrorBox message={error.message} />
  if (!data) return <Loading />
  return <ProfileEditor initial={data.profile} images={data.images} defaultContract={data.defaultContract} isNew={sp.get('nuevo') === '1'} />
}

export function Super() {
  useTitle('Super admin')
  const me = useMe()
  const { data, error } = useApi<{ users: UserRow[] }>(me.isSuper ? '/api/super/users' : null)
  if (!me.isSuper) return <Navigate to="/admin" replace />
  if (error) return <ErrorBox message={error.message} />
  if (!data) return <Loading />
  return <SuperPanel initial={data.users} />
}
