/**
 * Focuss (focuss.online) — servidor Node.js.
 * Sirve la API (/api/*) y la app web (carpeta public/). Usa la MISMA base de datos MySQL que la versión PHP.
 *   npm install && npm start      (puerto: variable PORT, por defecto 3000)
 */
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { ROOT, Reply, als, config, log, migrate, saveSession } from './lib/core.js'
import { mimeOf } from './lib/storage.js'
import { wirePayments } from './lib/payments.js'
import { notify } from './lib/push.js'
import { mailBookingConfirmation } from './lib/mail.js'
import registerPublic from './routes/public.js'
import registerAdmin from './routes/admin.js'

wirePayments(notify, mailBookingConfirmation)

const routes = []
const route = (m, pattern, fn) => routes.push([m, new RegExp(`^${pattern}$`), fn])
registerPublic(route)
registerAdmin(route)

const PUBLIC = path.join(ROOT, 'public')
const MAX_BODY = 8 * 1024 * 1024
const STATIC_MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.woff2': 'font/woff2', '.xml': 'application/xml' }

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (c) => {
      size += c.length
      if (size > MAX_BODY) {
        reject(new Reply(413, JSON.stringify({ error: 'Archivo demasiado grande' }), { 'Content-Type': 'application/json; charset=utf-8' }))
        req.destroy()
        return
      }
      chunks.push(c)
    })
    req.on('end', () => resolve(Buffer.concat(chunks)))
    req.on('error', reject)
  })
}

function send(res, status, bodyData, headers = {}, cookies = []) {
  if (cookies.length) headers['Set-Cookie'] = cookies
  if (bodyData && typeof bodyData === 'object' && !Buffer.isBuffer(bodyData) && bodyData.file) {
    res.writeHead(status, headers)
    fs.createReadStream(bodyData.file).pipe(res)
    return
  }
  res.writeHead(status, headers)
  res.end(bodyData ?? '')
}

/** Config + tablas, una sola vez. Si falla (p. ej. la base aún no existe), se reintenta en la siguiente petición. */
let ready = null
function ensureReady() {
  if (!ready) {
    ready = (async () => {
      config()
      await migrate()
    })().catch((e) => {
      ready = null
      throw e
    })
  }
  return ready
}

async function handleApi(req, res, url) {
  const p = '/' + url.pathname.replace(/^\/api\/?/, '').replace(/^\/+|\/+$/g, '')
  const streaming = req.method === 'PUT' && p === '/local-storage'
  const c = { req, url, rawBody: Buffer.alloc(0), setCookies: [] }
  await als.run(c, async () => {
    let reply
    try {
      await ensureReady()
      if (!streaming && !['GET', 'HEAD', 'OPTIONS'].includes(req.method)) c.rawBody = await readBody(req)
      const method = req.method === 'HEAD' ? 'GET' : req.method
      for (const [m, re, fn] of routes) {
        const mm = m === method ? p.match(re) : null
        if (mm) {
          await fn(...mm.slice(1))
          break
        }
      }
      reply = new Reply(404, JSON.stringify({ error: 'Ruta no encontrada' }), { 'Content-Type': 'application/json; charset=utf-8' })
    } catch (e) {
      if (e instanceof Reply) reply = e
      else {
        log(e?.stack || e)
        reply = new Reply(500, JSON.stringify({ error: 'Error del servidor', detail: e?.message ?? String(e) }), { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
      }
    }
    try {
      await saveSession()
    } catch (e) {
      log('sesión:', e.message)
    }
    send(res, reply.status, req.method === 'HEAD' ? '' : reply.body, { ...reply.headers }, c.setCookies)
  })
}

function serveStatic(req, res, url) {
  let rel
  try {
    rel = decodeURIComponent(url.pathname)
  } catch {
    rel = '/'
  }
  if (rel.startsWith('/storage/')) return send(res, 404, 'No encontrado', { 'Content-Type': 'text/plain; charset=utf-8' })
  let file = path.join(PUBLIC, path.normalize(rel).replace(/^(\.\.[/\\])+/, ''))
  if (!file.startsWith(PUBLIC)) file = PUBLIC
  let st = fs.existsSync(file) ? fs.statSync(file) : null
  if (st?.isDirectory()) {
    file = path.join(file, 'index.html')
    st = fs.existsSync(file) ? fs.statSync(file) : null
  }
  const isAsset = /\.[a-z0-9]{1,8}$/i.test(rel) && !rel.endsWith('.html')
  if (!st) {
    if (isAsset) return send(res, 404, 'No encontrado', { 'Content-Type': 'text/plain; charset=utf-8' })
    // SPA: cualquier otra ruta (/{handle}, /admin, /g/xxx…) carga index.html
    file = path.join(PUBLIC, 'index.html')
    if (!fs.existsSync(file)) return send(res, 503, 'Falta la app web: corre "npm run build:web" o copia la carpeta public/.', { 'Content-Type': 'text/plain; charset=utf-8' })
    st = fs.statSync(file)
  }
  const ext = path.extname(file).toLowerCase()
  const headers = {
    'Content-Type': STATIC_MIME[ext] || mimeOf(file),
    'Content-Length': String(st.size),
    'Cache-Control': rel.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : ext === '.html' || rel === '/sw.js' ? 'no-cache' : 'public, max-age=3600',
    'X-Content-Type-Options': 'nosniff',
  }
  if (req.method === 'HEAD') return send(res, 200, '', headers)
  send(res, 200, { file }, headers)
}

const server = http.createServer((req, res) => {
  let url
  try {
    url = new URL(req.url, 'http://localhost')
  } catch {
    return send(res, 400, 'Bad request')
  }
  if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
    handleApi(req, res, url).catch((e) => {
      log(e?.stack || e)
      if (!res.headersSent) send(res, 500, JSON.stringify({ error: 'Error del servidor' }), { 'Content-Type': 'application/json; charset=utf-8' })
    })
    return
  }
  if (!['GET', 'HEAD'].includes(req.method)) return send(res, 405, 'Método no permitido')
  serveStatic(req, res, url)
})
server.requestTimeout = 0 // subidas grandes al almacenamiento local
server.headersTimeout = 65000

const port = Number(process.env.PORT) || 3000
const host = process.env.HOST || undefined

// Sin top-level await: Hostinger (LiteSpeed lsnode) carga este archivo con require().
server.listen(port, host, () => log(`Focuss listo en http://${host ?? 'localhost'}:${port}`))
ensureReady().catch((e) => log('No se pudo preparar la base de datos:', e.message))
