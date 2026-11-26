import { isDemoStorage } from '@/lib/env'
import { localFS, verifyLocal } from '@/lib/storage'

/** Emula un bucket con URLs firmadas cuando no hay S3 configurado (modo demo). */

function params(req: Request) {
  const q = new URL(req.url).searchParams
  return {
    key: q.get('key') ?? '',
    exp: Number(q.get('exp')),
    dl: q.get('dl') ?? '',
    sig: q.get('sig') ?? '',
  }
}

export async function PUT(req: Request) {
  if (!isDemoStorage()) return new Response('No disponible', { status: 404 })
  const p = params(req)
  if (!/^(deliverables|profiles)\//.test(p.key) || !verifyLocal('put', p.key, p.exp, '', p.sig)) {
    return new Response('Firma inválida', { status: 403 })
  }
  await localFS.write(p.key, Buffer.from(await req.arrayBuffer()))
  return new Response(null, { status: 200 })
}

const MIME: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif',
  avif: 'image/avif', heic: 'image/heic', mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm',
  m4v: 'video/mp4', pdf: 'application/pdf', zip: 'application/zip',
}

export async function GET(req: Request) {
  if (!isDemoStorage()) return new Response('No disponible', { status: 404 })
  const p = params(req)
  if (!/^(deliverables|profiles)\//.test(p.key) || !verifyLocal('get', p.key, p.exp, p.dl, p.sig)) {
    return new Response('Firma inválida', { status: 403 })
  }
  let data: Buffer
  try {
    data = await localFS.read(p.key)
  } catch {
    return new Response('No encontrado', { status: 404 })
  }
  const ext = p.key.split('.').pop()?.toLowerCase() ?? ''
  const headers: Record<string, string> = {
    'Content-Type': MIME[ext] ?? 'application/octet-stream',
    'Cache-Control': 'private, max-age=3600',
    'Accept-Ranges': 'bytes',
  }
  if (p.dl) headers['Content-Disposition'] = `attachment; filename*=UTF-8''${encodeURIComponent(p.dl)}`

  // Soporte de rangos para que los videos se puedan adelantar.
  const range = req.headers.get('range')
  const m = range && /bytes=(\d*)-(\d*)/.exec(range)
  if (m) {
    const start = m[1] ? Number(m[1]) : 0
    const end = m[2] ? Math.min(Number(m[2]), data.length - 1) : data.length - 1
    headers['Content-Range'] = `bytes ${start}-${end}/${data.length}`
    return new Response(new Uint8Array(data.subarray(start, end + 1)), { status: 206, headers })
  }
  return new Response(new Uint8Array(data), { headers })
}
