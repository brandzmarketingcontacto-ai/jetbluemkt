import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { hasGalleryAccess } from '@/lib/auth'
import { getGalleryBySlug, getUser } from '@/lib/db'
import { storage } from '@/lib/storage'
import { ClientGallery, type GalleryFile } from './ClientGallery'
import { PinGate } from './PinGate'

export const dynamic = 'force-dynamic'

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const g = await getGalleryBySlug((await params).slug)
  return {
    title: g?.published ? `${g.title} — ${g.clientName}` : 'Galería',
    robots: { index: false, follow: false },
  }
}

export default async function GalleryPage({ params }: Props) {
  const { slug } = await params
  const gallery = await getGalleryBySlug(slug)
  if (!gallery || !gallery.published) notFound()

  if (!(await hasGalleryAccess(slug, gallery.pinHash))) {
    return <PinGate slug={slug} title={gallery.title} clientName={gallery.clientName} />
  }

  const owner = await getUser(gallery.userId)
  const s = storage()
  const files: GalleryFile[] = await Promise.all(
    gallery.files.map(async (f) => ({
      id: f.id,
      name: f.name,
      type: f.type,
      size: f.size,
      width: f.width,
      height: f.height,
      duration: f.duration,
      thumb: f.thumbKey ? await s.downloadUrl(f.thumbKey) : f.type === 'image' ? await s.downloadUrl(f.key) : null,
      src: await s.downloadUrl(f.key),
      download: gallery.allowDownload ? await s.downloadUrl(f.key, { downloadName: f.name }) : null,
    })),
  )

  return (
    <ClientGallery
      title={gallery.title}
      clientName={gallery.clientName}
      message={gallery.message}
      date={gallery.createdAt}
      coverId={gallery.coverId}
      allowDownload={gallery.allowDownload}
      files={files}
      studioName={owner?.displayName ?? ''}
      studioEmail={owner?.contactEmail ?? ''}
      ownerHandle={owner?.handle}
    />
  )
}
