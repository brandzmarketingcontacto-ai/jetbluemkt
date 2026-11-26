import 'server-only'
import type { PublicProfile } from './model'
import { storage } from './storage'

/** URLs firmadas (lectura) de la foto de perfil y la portada. */
export async function profileImageUrls(p: Pick<PublicProfile, 'avatarKey' | 'coverKey'>) {
  const s = storage()
  const week = 60 * 60 * 24 * 7
  return {
    avatarUrl: p.avatarKey ? await s.downloadUrl(p.avatarKey, { expiresIn: week }) : null,
    coverUrl: p.coverKey ? await s.downloadUrl(p.coverKey, { expiresIn: week }) : null,
  }
}
