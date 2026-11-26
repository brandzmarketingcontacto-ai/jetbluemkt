import 'server-only'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetBucketCorsCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutBucketCorsCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { appSecret, appUrl } from './env'

/**
 * Capa de almacenamiento. Todo (archivos entregables y datos de reservas/entregas
 * en JSON) vive en un bucket externo compatible con S3. Sin credenciales, usa
 * un driver local en ./.data para desarrollo.
 */
export interface Storage {
  readonly kind: 's3' | 'local'
  getJSON<T>(key: string): Promise<T | null>
  putJSON(key: string, data: unknown): Promise<void>
  list(prefix: string): Promise<string[]>
  delete(key: string): Promise<void>
  deletePrefix(prefix: string): Promise<void>
  /** URL firmada para que el navegador suba el archivo directo al bucket (PUT). */
  uploadUrl(key: string, contentType: string): Promise<string>
  /** URL firmada de lectura. Con `downloadName` fuerza la descarga. */
  downloadUrl(key: string, opts?: { downloadName?: string; expiresIn?: number }): Promise<string>
  /** Asegura que el bucket acepte subidas/descargas desde el navegador (CORS). */
  ensureCors(): Promise<'ok' | 'created' | 'skipped'>
}

const DEFAULT_EXPIRES = 60 * 60 * 6

class S3Storage implements Storage {
  readonly kind = 's3' as const
  private client: S3Client
  constructor(private bucket: string) {
    this.client = new S3Client({
      region: process.env.S3_REGION || 'auto',
      endpoint: process.env.S3_ENDPOINT || undefined,
      forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
      credentials: {
        accessKeyId: process.env.S3_ACCESS_KEY_ID || '',
        secretAccessKey: process.env.S3_SECRET_ACCESS_KEY || '',
      },
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
    })
  }

  async getJSON<T>(key: string) {
    try {
      const res = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }))
      const body = await res.Body?.transformToString()
      return body ? (JSON.parse(body) as T) : null
    } catch (err) {
      const e = err as { name?: string; $metadata?: { httpStatusCode?: number } }
      if (e.name === 'NoSuchKey' || e.$metadata?.httpStatusCode === 404) return null
      throw err
    }
  }

  async putJSON(key: string, data: unknown) {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: JSON.stringify(data),
        ContentType: 'application/json',
      }),
    )
  }

  async list(prefix: string) {
    const keys: string[] = []
    let token: string | undefined
    do {
      const res = await this.client.send(
        new ListObjectsV2Command({ Bucket: this.bucket, Prefix: prefix, ContinuationToken: token }),
      )
      for (const obj of res.Contents ?? []) if (obj.Key) keys.push(obj.Key)
      token = res.IsTruncated ? res.NextContinuationToken : undefined
    } while (token)
    return keys
  }

  async delete(key: string) {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }))
  }

  async deletePrefix(prefix: string) {
    const keys = await this.list(prefix)
    for (let i = 0; i < keys.length; i += 1000) {
      await this.client.send(
        new DeleteObjectsCommand({
          Bucket: this.bucket,
          Delete: { Objects: keys.slice(i, i + 1000).map((Key) => ({ Key })) },
        }),
      )
    }
  }

  uploadUrl(key: string, contentType: string) {
    return getSignedUrl(
      this.client,
      new PutObjectCommand({ Bucket: this.bucket, Key: key, ContentType: contentType }),
      { expiresIn: 60 * 60 },
    )
  }

  private corsChecked: Promise<'ok' | 'created' | 'skipped'> | null = null

  /** Si el bucket no tiene reglas CORS, crea una para APP_URL (no toca reglas existentes). */
  ensureCors() {
    this.corsChecked ??= (async () => {
      try {
        const res = await this.client.send(new GetBucketCorsCommand({ Bucket: this.bucket }))
        if (res.CORSRules?.length) return 'ok' as const
      } catch (err) {
        const e = err as { name?: string; Code?: string }
        if (e.name !== 'NoSuchCORSConfiguration' && e.Code !== 'NoSuchCORSConfiguration') throw err
      }
      const origin = appUrl()
      const origins = [origin]
      try {
        const u = new URL(origin)
        if (!u.host.startsWith('www.')) origins.push(`${u.protocol}//www.${u.host}`)
      } catch {
        /* ignore */
      }
      await this.client.send(
        new PutBucketCorsCommand({
          Bucket: this.bucket,
          CORSConfiguration: {
            CORSRules: [
              {
                AllowedOrigins: origins,
                AllowedMethods: ['GET', 'PUT', 'HEAD'],
                AllowedHeaders: ['*'],
                ExposeHeaders: ['ETag', 'Content-Length'],
                MaxAgeSeconds: 3600,
              },
            ],
          },
        }),
      )
      return 'created' as const
    })().catch((e) => {
      this.corsChecked = null
      throw e
    })
    return this.corsChecked
  }

  downloadUrl(key: string, opts: { downloadName?: string; expiresIn?: number } = {}) {
    return getSignedUrl(
      this.client,
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
        ResponseContentDisposition: opts.downloadName
          ? `attachment; filename*=UTF-8''${encodeURIComponent(opts.downloadName)}`
          : undefined,
      }),
      { expiresIn: opts.expiresIn ?? DEFAULT_EXPIRES },
    )
  }
}

/* ─────────────────────────── Driver local (demo) ─────────────────────────── */

const LOCAL_ROOT = path.join(process.cwd(), '.data')

function safeLocalPath(key: string) {
  const p = path.normalize(path.join(LOCAL_ROOT, key))
  if (!p.startsWith(LOCAL_ROOT + path.sep)) throw new Error('Ruta inválida')
  return p
}

export function signLocal(op: 'get' | 'put', key: string, exp: number, dl = '') {
  return createHmac('sha256', appSecret()).update(`${op}|${key}|${exp}|${dl}`).digest('base64url')
}

export function verifyLocal(op: 'get' | 'put', key: string, exp: number, dl: string, sig: string) {
  if (!Number.isFinite(exp) || exp < Date.now() / 1000) return false
  const expected = Buffer.from(signLocal(op, key, exp, dl))
  const given = Buffer.from(sig)
  return expected.length === given.length && timingSafeEqual(expected, given)
}

export const localFS = {
  async read(key: string) {
    return fs.readFile(safeLocalPath(key))
  },
  async write(key: string, data: Buffer | Uint8Array | string) {
    const p = safeLocalPath(key)
    await fs.mkdir(path.dirname(p), { recursive: true })
    await fs.writeFile(p, data)
  },
}

class LocalStorage implements Storage {
  readonly kind = 'local' as const

  async ensureCors() {
    return 'skipped' as const
  }

  async getJSON<T>(key: string) {
    try {
      return JSON.parse(await fs.readFile(safeLocalPath(key), 'utf8')) as T
    } catch {
      return null
    }
  }

  async putJSON(key: string, data: unknown) {
    await localFS.write(key, JSON.stringify(data, null, 2))
  }

  async list(prefix: string) {
    const out: string[] = []
    const walk = async (dir: string) => {
      let entries
      try {
        entries = await fs.readdir(dir, { withFileTypes: true })
      } catch {
        return
      }
      for (const e of entries) {
        const full = path.join(dir, e.name)
        if (e.isDirectory()) await walk(full)
        else out.push(path.relative(LOCAL_ROOT, full).split(path.sep).join('/'))
      }
    }
    await walk(LOCAL_ROOT)
    return out.filter((k) => k.startsWith(prefix)).sort()
  }

  async delete(key: string) {
    await fs.rm(safeLocalPath(key), { force: true })
  }

  async deletePrefix(prefix: string) {
    for (const key of await this.list(prefix)) await this.delete(key)
  }

  async uploadUrl(key: string) {
    const exp = Math.floor(Date.now() / 1000) + 60 * 60
    const q = new URLSearchParams({ op: 'put', key, exp: String(exp), sig: signLocal('put', key, exp) })
    return `/api/local-storage?${q}`
  }

  async downloadUrl(key: string, opts: { downloadName?: string; expiresIn?: number } = {}) {
    const exp = Math.floor(Date.now() / 1000) + (opts.expiresIn ?? DEFAULT_EXPIRES)
    const dl = opts.downloadName ?? ''
    const q = new URLSearchParams({ op: 'get', key, exp: String(exp), dl, sig: signLocal('get', key, exp, dl) })
    return `/api/local-storage?${q}`
  }
}

let instance: Storage | null = null

export function storage(): Storage {
  if (!instance) {
    const bucket = process.env.S3_BUCKET
    instance = bucket ? new S3Storage(bucket) : new LocalStorage()
  }
  return instance
}
