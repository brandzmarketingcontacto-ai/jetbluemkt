import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { requireUser } from '@/lib/auth'
import { getBooking, getGallery } from '@/lib/db'
import { storage } from '@/lib/storage'
import { GalleryEditor, type EditorFile } from './GalleryEditor'

export const metadata: Metadata = { title: 'Editar entrega' }

export default async function EditGalleryPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser()
  const gallery = await getGallery(user.id, (await params).id)
  if (!gallery) notFound()
  const booking = gallery.bookingId ? await getBooking(gallery.bookingId) : null

  const files: EditorFile[] = await Promise.all(
    gallery.files.map(async (f) => ({
      ...f,
      thumbUrl: f.thumbKey ? await storage().downloadUrl(f.thumbKey) : f.type === 'image' ? await storage().downloadUrl(f.key) : null,
    })),
  )
  const { pinHash, files: _omit, ...rest } = gallery
  void _omit

  return (
    <GalleryEditor
      gallery={{ ...rest, hasPin: !!pinHash }}
      initialFiles={files}
      bookingLabel={booking ? `${booking.serviceName} · ${booking.packageName} — ${booking.date}` : null}
    />
  )
}
