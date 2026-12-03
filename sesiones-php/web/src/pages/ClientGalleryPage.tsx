import { useParams } from 'react-router'
import { Loading, NotFound } from '@/components/Status'
import { useApi, useTitle } from '@/lib/api'
import { ClientGallery, type GalleryFile } from '@/views/ClientGallery'
import { PinGate } from '@/views/PinGate'

type Data =
  | { locked: true; title: string; clientName: string }
  | {
      locked: false
      title: string
      clientName: string
      message: string
      date: string
      coverId: string | null
      allowDownload: boolean
      files: GalleryFile[]
      studioName: string
      studioEmail: string
      studioAvatar: string | null
      studioWhatsapp: string
      ownerHandle: string
      favorites: string[]
    }

export function ClientGalleryPage() {
  const { slug = '' } = useParams()
  const { data, error, loading } = useApi<Data>(`/api/g/${encodeURIComponent(slug)}`)
  useTitle(data ? `${data.title} — ${data.clientName}` : undefined)
  if (loading && !data) return <Loading />
  if (error || !data) return <NotFound />
  if (data.locked) return <PinGate slug={slug} title={data.title} clientName={data.clientName} />
  return (
    <ClientGallery
      slug={slug}
      favorites={data.favorites}
      studioAvatar={data.studioAvatar}
      studioWhatsapp={data.studioWhatsapp}
      title={data.title}
      clientName={data.clientName}
      message={data.message || undefined}
      date={data.date}
      coverId={data.coverId ?? undefined}
      allowDownload={data.allowDownload}
      files={data.files}
      studioName={data.studioName}
      studioEmail={data.studioEmail}
      ownerHandle={data.ownerHandle}
    />
  )
}
