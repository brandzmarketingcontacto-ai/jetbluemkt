import type { Metadata } from 'next'
import Link from 'next/link'
import { ImageIcon, Lock, Play } from 'lucide-react'
import { requireUser } from '@/lib/auth'
import { listGalleries } from '@/lib/db'
import { formatDateShort } from '@/lib/dates'
import { storage } from '@/lib/storage'
import { CopyLink } from './CopyLink'
import { NewGallery } from './NewGallery'

export const metadata: Metadata = { title: 'Entregas' }

export default async function EntregasPage() {
  const user = await requireUser()
  const galleries = await listGalleries(user.id)
  const items = await Promise.all(
    galleries.map(async (g) => {
      const cover = g.files.find((f) => f.id === g.coverId) ?? g.files.find((f) => f.thumbKey)
      const coverUrl = cover ? await storage().downloadUrl(cover.thumbKey ?? cover.key) : null
      return { g, coverUrl }
    }),
  )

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
          {items.map(({ g, coverUrl }) => {
            const photos = g.files.filter((f) => f.type === 'image').length
            const videos = g.files.filter((f) => f.type === 'video').length
            return (
              <div key={g.id} className="group card overflow-hidden transition hover:shadow-[0_20px_60px_-30px_rgba(0,0,0,0.35)]">
                <Link href={`/admin/entregas/${g.id}`} className="relative block aspect-[4/3] overflow-hidden bg-mist">
                  {coverUrl ? (
                    <img src={coverUrl} alt="" className="size-full object-cover transition duration-700 ease-(--ease-out-expo) group-hover:scale-105" />
                  ) : (
                    <span className="grid size-full place-items-center text-sm text-subtle">Sin archivos</span>
                  )}
                  <span className="absolute top-3 left-3 flex gap-1.5">
                    {!g.published && <span className="chip border-0 bg-paper/90 backdrop-blur">Borrador</span>}
                    {g.pinHash && <span className="chip border-0 bg-paper/90 backdrop-blur"><Lock className="size-3" /> PIN</span>}
                  </span>
                </Link>
                <div className="p-5">
                  <Link href={`/admin/entregas/${g.id}`} className="block">
                    <p className="truncate font-semibold">{g.title}</p>
                    <p className="truncate text-sm text-muted">{g.clientName} · {formatDateShort(g.createdAt.slice(0, 10))}</p>
                  </Link>
                  <div className="mt-4 flex items-center justify-between">
                    <span className="flex items-center gap-3 text-xs text-muted">
                      <span className="flex items-center gap-1"><ImageIcon className="size-3.5" /> {photos}</span>
                      <span className="flex items-center gap-1"><Play className="size-3.5" /> {videos}</span>
                    </span>
                    <CopyLink path={`/g/${g.slug}`} compact />
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
