import type { Metadata } from 'next'
import { requireUser } from '@/lib/auth'
import { toPublic } from '@/lib/db'
import { profileImageUrls } from '@/lib/profile-images'
import { ProfileEditor } from './ProfileEditor'

export const metadata: Metadata = { title: 'Mi perfil' }

export default async function PerfilPage({ searchParams }: { searchParams: Promise<{ nuevo?: string }> }) {
  const user = await requireUser()
  const { nuevo } = await searchParams
  return <ProfileEditor initial={toPublic(user)} images={await profileImageUrls(user)} isNew={nuevo === '1'} />
}
