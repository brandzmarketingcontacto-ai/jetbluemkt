import { useEffect } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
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
      paywall: { balance: number; currency: string; canPayOnline: boolean; manual?: import('@/views/ManualPay').ManualPayInfo | null; ref?: string } | null
      extras: { included: number; price: number; paidCount: number; currency: string; canPayOnline: boolean } | null
    }

export function ClientGalleryPage() {
  const { slug = '' } = useParams()
  const [sp] = useSearchParams()
  const navigate = useNavigate()
  const sessionId = sp.get('session_id')
  const { data, error, loading } = useApi<Data>(`/api/g/${encodeURIComponent(slug)}${sessionId ? `?session_id=${encodeURIComponent(sessionId)}` : ''}`)
  useEffect(() => {
    if (data && sessionId) navigate(`/g/${slug}`, { replace: true })
  }, [data, sessionId, slug, navigate])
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
      paywall={data.paywall}
      extras={data.extras}
    />
  )
}
