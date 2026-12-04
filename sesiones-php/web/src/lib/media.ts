'use client'

/** Procesamiento en el navegador: detecta tipo, mide y genera miniaturas WebP antes de subir. */

export type MediaInfo = {
  type: 'image' | 'video' | 'other'
  width?: number
  height?: number
  duration?: number
  thumb?: Blob
  large?: Blob
}

const IMAGE_EXT = /\.(jpe?g|png|webp|gif|avif|heic|heif|tiff?|bmp)$/i
const VIDEO_EXT = /\.(mp4|mov|m4v|webm|avi|mkv)$/i

export function detectType(file: File): MediaInfo['type'] {
  if (file.type.startsWith('image/') || IMAGE_EXT.test(file.name)) return 'image'
  if (file.type.startsWith('video/') || VIDEO_EXT.test(file.name)) return 'video'
  return 'other'
}

// Miniatura para la cuadrícula y versión mediana para ver la foto en grande (la original queda para descargar).
const THUMB_MAX = 800
const LARGE_MAX = 2048

function toWebp(source: CanvasImageSource, w: number, h: number, max = THUMB_MAX, quality = 0.8) {
  const scale = Math.min(1, max / Math.max(w, h))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(w * scale)
  canvas.height = Math.round(h * scale)
  canvas.getContext('2d')!.drawImage(source, 0, 0, canvas.width, canvas.height)
  return new Promise<Blob | undefined>((resolve) => canvas.toBlob((b) => resolve(b ?? undefined), 'image/webp', quality))
}

async function imageInfo(file: File): Promise<MediaInfo> {
  try {
    const bmp = await createImageBitmap(file)
    const info: MediaInfo = { type: 'image', width: bmp.width, height: bmp.height, thumb: await toWebp(bmp, bmp.width, bmp.height) }
    // Solo vale la pena si la original es más grande que la versión mediana.
    if (Math.max(bmp.width, bmp.height) > LARGE_MAX || file.size > 1.5 * 1024 * 1024) info.large = await toWebp(bmp, bmp.width, bmp.height, LARGE_MAX, 0.85)
    bmp.close()
    return info
  } catch {
    return { type: 'image' } // p. ej. HEIC/RAW no decodificable en este navegador
  }
}

function videoInfo(file: File): Promise<MediaInfo> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const v = document.createElement('video')
    v.muted = true
    v.playsInline = true
    v.preload = 'auto'
    const done = (info: MediaInfo) => {
      URL.revokeObjectURL(url)
      resolve(info)
    }
    const timer = setTimeout(() => done({ type: 'video' }), 15000)
    v.onloadedmetadata = () => {
      v.currentTime = Math.min(1.5, (v.duration || 0) / 3)
    }
    v.onseeked = async () => {
      clearTimeout(timer)
      const thumb = await toWebp(v, v.videoWidth, v.videoHeight).catch(() => undefined)
      done({ type: 'video', width: v.videoWidth, height: v.videoHeight, duration: Math.round(v.duration), thumb })
    }
    v.onerror = () => {
      clearTimeout(timer)
      done({ type: 'video' })
    }
    v.src = url
  })
}

export function analyze(file: File): Promise<MediaInfo> {
  const type = detectType(file)
  if (type === 'image') return imageInfo(file)
  if (type === 'video') return videoInfo(file)
  return Promise.resolve({ type })
}

/** PUT directo al bucket con progreso. */
export function putWithProgress(url: string, body: Blob, contentType: string, onProgress?: (p: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('PUT', url)
    xhr.setRequestHeader('Content-Type', contentType)
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total)
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`HTTP ${xhr.status}`)))
    xhr.onerror = () => reject(new Error('Error de red (revisa el CORS del bucket)'))
    xhr.send(body)
  })
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let v = bytes / 1024
  let i = 0
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024
    i++
  }
  return `${v.toFixed(v < 10 ? 1 : 0)} ${units[i]}`
}

export function formatClock(sec?: number | null) {
  if (sec == null) return ""
  if (!sec && sec !== 0) return ''
  const m = Math.floor(sec / 60)
  const s = Math.round(sec % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

/** Redimensiona una imagen a WebP. `square` recorta al centro (para foto de perfil). */
export async function resizeToWebp(file: File, max: number, square = false) {
  const bmp = await createImageBitmap(file)
  let sx = 0, sy = 0, sw = bmp.width, sh = bmp.height
  if (square) {
    const side = Math.min(bmp.width, bmp.height)
    sx = (bmp.width - side) / 2
    sy = (bmp.height - side) / 2
    sw = sh = side
  }
  const scale = Math.min(1, max / Math.max(sw, sh))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(sw * scale)
  canvas.height = Math.round(sh * scale)
  canvas.getContext('2d')!.drawImage(bmp, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height)
  bmp.close()
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('No se pudo procesar la imagen'))), 'image/webp', 0.86),
  )
}
