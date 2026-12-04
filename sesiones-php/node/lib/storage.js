/**
 * Almacenamiento: iDrive e2 (S3, firma AWS v4) o, sin bucket, la carpeta storage/ con URLs firmadas.
 * Mismo formato de llaves y firmas que la versión PHP.
 */
import crypto from 'node:crypto'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'
import { ROOT, appUrl, config, ctx, fail, hashEquals, hmacSign, query, raw, time } from './core.js'

const s3cfg = () => config().s3 || {}
export const storageKind = () => (s3cfg().bucket && s3cfg().key ? 's3' : 'local')

const rawurlencode = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase())
const encodeKey = (key) => key.split('/').map(rawurlencode).join('/')
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex')
const hmac = (k, s) => crypto.createHmac('sha256', k).update(s).digest()

function signingKey(date) {
  const c = s3cfg()
  let k = hmac('AWS4' + c.secret, date)
  k = hmac(k, c.region)
  k = hmac(k, 's3')
  return hmac(k, 'aws4_request')
}
function canonicalQuery(q) {
  return Object.keys(q)
    .sort()
    .map((k) => `${rawurlencode(k)}=${rawurlencode(String(q[k]))}`)
    .join('&')
}
const amzNow = (ms = Date.now()) => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')

/** URL prefirmada (GET para ver/descargar, PUT para subir desde el navegador). */
export function s3Presign(method, key, expires = 21600, extra = {}) {
  const c = s3cfg()
  const endpoint = c.endpoint.replace(/\/+$/, '')
  const host = new URL(endpoint).host
  const p = `/${c.bucket}/${encodeKey(key)}`
  // Para ver/descargar: la firma se fija al inicio del día (UTC) para que la URL no cambie en cada visita
  // y el navegador use su caché. Se alarga la vigencia un día para que siempre queden al menos `expires` segundos.
  const get = method === 'GET'
  const amzDate = get ? amzNow(Math.floor(Date.now() / 86400000) * 86400000) : amzNow()
  if (get) {
    expires += 86400
    extra = { 'response-cache-control': 'private, max-age=86400', ...extra }
  }
  const date = amzDate.slice(0, 8)
  const scope = `${date}/${c.region}/s3/aws4_request`
  const qs = {
    ...extra,
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
    'X-Amz-Credential': `${c.key}/${scope}`,
    'X-Amz-Date': amzDate,
    'X-Amz-Expires': String(Math.min(expires, 604800)),
    'X-Amz-SignedHeaders': 'host',
  }
  const cq = canonicalQuery(qs)
  const canonical = `${method}\n${p}\n${cq}\nhost:${host}\n\nhost\nUNSIGNED-PAYLOAD`
  const toSign = `AWS4-HMAC-SHA256\n${amzDate}\n${scope}\n${sha256(canonical)}`
  const sig = crypto.createHmac('sha256', signingKey(date)).update(toSign).digest('hex')
  return `${endpoint}${p}?${cq}&X-Amz-Signature=${sig}`
}

/** Petición firmada del servidor al bucket. Devuelve [status, body]. */
export async function s3Request(method, key = '', qs = {}, body = '', headers = {}) {
  const c = s3cfg()
  const endpoint = c.endpoint.replace(/\/+$/, '')
  const host = new URL(endpoint).host
  const p = `/${c.bucket}${key !== '' ? '/' + encodeKey(key) : ''}`
  const amzDate = amzNow()
  const date = amzDate.slice(0, 8)
  const scope = `${date}/${c.region}/s3/aws4_request`
  const payloadHash = sha256(body)
  const h = {}
  for (const [k, v] of Object.entries(headers)) h[k.toLowerCase()] = v
  h.host = host
  h['x-amz-date'] = amzDate
  h['x-amz-content-sha256'] = payloadHash
  const names = Object.keys(h).sort()
  const canonHeaders = names.map((k) => `${k}:${String(h[k]).trim()}\n`).join('')
  const signed = names.join(';')
  const cq = canonicalQuery(qs)
  const canonical = `${method}\n${p}\n${cq}\n${canonHeaders}\n${signed}\n${payloadHash}`
  const toSign = `AWS4-HMAC-SHA256\n${amzDate}\n${scope}\n${sha256(canonical)}`
  const sig = crypto.createHmac('sha256', signingKey(date)).update(toSign).digest('hex')
  h.authorization = `AWS4-HMAC-SHA256 Credential=${c.key}/${scope}, SignedHeaders=${signed}, Signature=${sig}`
  delete h.host
  const res = await fetch(endpoint + p + (cq ? `?${cq}` : ''), {
    method,
    headers: h,
    body: body !== '' || method === 'PUT' || method === 'POST' ? body : undefined,
    signal: AbortSignal.timeout(25000),
  }).catch((e) => {
    throw new Error('Bucket: ' + e.message)
  })
  return [res.status, await res.text()]
}

/* ───────────── Driver local (sin bucket) ───────────── */

export const localRoot = () => config().storage_dir || path.join(ROOT, 'storage')

export function localPath(key) {
  if (key.includes('..') || !/^(deliverables|profiles)\//.test(key)) throw new Error('Ruta inválida')
  return path.join(localRoot(), key)
}
const localSig = (op, key, exp, dl = '') => hmacSign(`${op}|${key}|${exp}|${dl}`)

function localUrl(op, key, expires, dl = '') {
  const exp = time() + expires
  const qs = new URLSearchParams({ op, key, exp: String(exp), dl, sig: localSig(op, key, exp, dl) })
  return '/api/local-storage?' + qs.toString()
}

/* ───────────── API común ───────────── */

export const uploadUrl = (key) => (storageKind() === 's3' ? s3Presign('PUT', key, 3600) : localUrl('put', key, 3600))

export function downloadUrl(key, downloadName = null, expires = 21600) {
  if (storageKind() === 'local') return localUrl('get', key, expires, downloadName ?? '')
  const extra = downloadName ? { 'response-content-disposition': `attachment; filename*=UTF-8''${rawurlencode(downloadName)}` } : {}
  return s3Presign('GET', key, expires, extra)
}

export async function storageDelete(key) {
  if (storageKind() === 'local') {
    await fsp.unlink(localPath(key)).catch(() => null)
    return
  }
  await s3Request('DELETE', key)
}

export async function storageList(prefix) {
  if (storageKind() === 'local') {
    const dir = path.join(localRoot(), prefix)
    if (!fs.existsSync(dir)) return []
    const outList = []
    const walk = async (d) => {
      for (const e of await fsp.readdir(d, { withFileTypes: true })) {
        const full = path.join(d, e.name)
        if (e.isDirectory()) await walk(full)
        else outList.push(path.relative(localRoot(), full).split(path.sep).join('/'))
      }
    }
    await walk(dir)
    return outList
  }
  const keys = []
  let token = null
  do {
    const qs = { 'list-type': '2', prefix }
    if (token) qs['continuation-token'] = token
    const [status, xml] = await s3Request('GET', '', qs)
    if (status !== 200) throw new Error(`Bucket respondió ${status}`)
    for (const m of xml.matchAll(/<Key>([\s\S]*?)<\/Key>/g)) keys.push(xmlDecode(m[1]))
    token = /<IsTruncated>true<\/IsTruncated>/.test(xml) ? xmlDecode(xml.match(/<NextContinuationToken>([\s\S]*?)<\/NextContinuationToken>/)?.[1] ?? '') || null : null
  } while (token)
  return keys
}
const xmlDecode = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
const xmlEsc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;')

export async function storageDeletePrefix(prefix) {
  const keys = await storageList(prefix)
  if (storageKind() === 'local') {
    for (const k of keys) await storageDelete(k)
    return
  }
  for (let i = 0; i < keys.length; i += 1000) {
    const xml = '<Delete><Quiet>true</Quiet>' + keys.slice(i, i + 1000).map((k) => `<Object><Key>${xmlEsc(k)}</Key></Object>`).join('') + '</Delete>'
    await s3Request('POST', '', { delete: '' }, xml, { 'Content-MD5': crypto.createHash('md5').update(xml).digest('base64'), 'Content-Type': 'application/xml' })
  }
}

/**
 * Regla CORS del bucket: permite subir desde el navegador en el dominio de la app.
 * Si el bucket ya tiene una regla pero no incluye este dominio (p. ej. se cambió de dominio), lo agrega
 * conservando los orígenes que ya tenía.
 */
export async function storageEnsureCors() {
  if (storageKind() === 'local') return 'skipped'
  const origin = appUrl()
  const need = [origin]
  try {
    const u = new URL(origin)
    if (!u.hostname.startsWith('www.')) need.push(`${u.protocol}//www.${u.hostname}`)
  } catch {}
  const [status, b] = await s3Request('GET', '', { cors: '' })
  const current = status === 200 ? [...b.matchAll(/<AllowedOrigin>([\s\S]*?)<\/AllowedOrigin>/g)].map((m) => xmlDecode(m[1].trim())) : []
  if (status === 200 && need.every((o) => current.includes(o) || current.includes('*'))) return 'ok'
  const origins = [...new Set([...need, ...current])]
  const xml = '<CORSConfiguration><CORSRule>' + origins.map((o) => `<AllowedOrigin>${xmlEsc(o)}</AllowedOrigin>`).join('') +
    '<AllowedMethod>GET</AllowedMethod><AllowedMethod>PUT</AllowedMethod><AllowedMethod>HEAD</AllowedMethod>' +
    '<AllowedHeader>*</AllowedHeader><ExposeHeader>ETag</ExposeHeader><ExposeHeader>Content-Length</ExposeHeader>' +
    '<MaxAgeSeconds>3600</MaxAgeSeconds></CORSRule></CORSConfiguration>'
  const [st] = await s3Request('PUT', '', { cors: '' }, xml, { 'Content-MD5': crypto.createHash('md5').update(xml).digest('base64'), 'Content-Type': 'application/xml' })
  return st === 200 ? (current.length ? 'updated' : 'created') : `error ${st}`
}

const MIME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif', heic: 'image/heic', mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', m4v: 'video/x-m4v', pdf: 'application/pdf', zip: 'application/zip' }
export const mimeOf = (p) => MIME[path.extname(p).slice(1).toLowerCase()] || 'application/octet-stream'

/** Sirve/recibe archivos del driver local. */
export async function handleLocalStorage() {
  if (storageKind() !== 'local') fail('No disponible', 404)
  const op = query('op')
  const key = query('key')
  const exp = Number(query('exp')) || 0
  const dl = query('dl')
  const sig = query('sig')
  if (exp < time() || !hashEquals(localSig(op, key, exp, dl), sig)) fail('Firma inválida', 403)
  const p = localPath(key)
  const c = ctx()
  if (op === 'put' && c.req.method === 'PUT') {
    await fsp.mkdir(path.dirname(p), { recursive: true })
    // Se escribe en streaming (puede ser un video grande).
    await new Promise((resolve, reject) => {
      const w = fs.createWriteStream(p)
      c.req.pipe(w)
      w.on('finish', resolve)
      w.on('error', reject)
      c.req.on('error', reject)
    })
    raw(200, '', {})
  }
  if (op === 'get' && fs.existsSync(p) && fs.statSync(p).isFile()) {
    const headers = { 'Content-Type': mimeOf(p), 'Cache-Control': 'private, max-age=3600', 'Content-Length': String(fs.statSync(p).size) }
    if (dl) headers['Content-Disposition'] = `attachment; filename*=UTF-8''${rawurlencode(dl)}`
    raw(200, { file: p }, headers)
  }
  fail('No encontrado', 404)
}
