/**
 * Utilidades: configuración, respuestas, base de datos, sesión y helpers.
 * Es el mismo comportamiento que api/lib/core.php de la versión PHP (misma base de datos).
 */
import { AsyncLocalStorage } from 'node:async_hooks'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import mysql from 'mysql2/promise'

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

/* ───────────── Configuración ─────────────
 * config.json junto a server.js, o la variable de entorno FOCUSS_CONFIG con el mismo JSON,
 * o variables sueltas (DB_HOST, DB_NAME, …) para paneles que solo permiten variables de entorno.
 */
let cfg = null
export function config() {
  if (cfg) return cfg
  const file = process.env.FOCUSS_CONFIG_FILE || path.join(ROOT, 'config.json')
  if (process.env.FOCUSS_CONFIG) cfg = JSON.parse(process.env.FOCUSS_CONFIG)
  else if (fs.existsSync(file)) cfg = JSON.parse(fs.readFileSync(file, 'utf8'))
  else cfg = {}
  const env = process.env
  if (env.DB_HOST || env.DB_NAME) {
    cfg.db = { host: env.DB_HOST || '127.0.0.1', port: Number(env.DB_PORT || 3306), name: env.DB_NAME, user: env.DB_USER, pass: env.DB_PASS ?? env.DB_PASSWORD }
  }
  if (env.APP_URL) cfg.app_url = env.APP_URL
  if (env.APP_SECRET) cfg.app_secret = env.APP_SECRET
  if (env.S3_BUCKET) cfg.s3 = { endpoint: env.S3_ENDPOINT, region: env.S3_REGION || 'us-east-1', bucket: env.S3_BUCKET, key: env.S3_KEY, secret: env.S3_SECRET }
  if (env.SUPERADMIN_PASSWORD) cfg.superadmin = { user: env.SUPERADMIN_USER || 'admin', email: env.SUPERADMIN_EMAIL, password: env.SUPERADMIN_PASSWORD, oldEmails: (env.SUPERADMIN_OLD_EMAILS || '').split(',').filter(Boolean) }
  if (!cfg.db?.name) throw new Error('Falta la configuración: crea config.json (copia config.sample.json) o define DB_HOST, DB_NAME, DB_USER, DB_PASS.')
  if (!cfg.app_secret) throw new Error('Falta app_secret en la configuración.')
  return cfg
}

export const appUrl = () => String(config().app_url || '').replace(/\/+$/, '')

/* ───────────── Contexto de la petición ───────────── */

export const als = new AsyncLocalStorage()
export const ctx = () => als.getStore()

/** Respuesta anticipada (equivale a json_out()/exit en PHP). */
export class Reply {
  constructor(status, body, headers = {}) {
    this.status = status
    this.body = body
    this.headers = headers
  }
}
export function out(data, status = 200) {
  throw new Reply(status, JSON.stringify(data), { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
}
export function fail(msg, status = 400) {
  out({ error: msg }, status)
}
export function raw(status, body, headers) {
  throw new Reply(status, body, headers)
}

export function body() {
  const c = ctx()
  if (c.json === undefined) {
    try {
      const v = JSON.parse(c.rawBody?.length ? c.rawBody.toString('utf8') : '[]')
      c.json = v && typeof v === 'object' && !Array.isArray(v) ? v : {}
    } catch {
      c.json = {}
    }
  }
  return c.json
}
export const query = (k) => ctx().url.searchParams.get(k) ?? ''
export const hasQuery = (k) => ctx().url.searchParams.has(k) && ctx().url.searchParams.get(k) !== ''

/* ───────────── Helpers (equivalentes de PHP) ───────────── */

export const mbLen = (s) => Array.from(String(s)).length
export const mbSubstr = (s, start, len) => Array.from(String(s)).slice(start, len === undefined ? undefined : start + len).join('')

export function strIn(a, k, max = 1000) {
  const v = a && typeof a === 'object' ? a[k] : undefined
  if (typeof v !== 'string') return ''
  return mbSubstr(v.trim(), 0, max)
}

/** empty() de PHP. */
export function empty(v) {
  if (v === undefined || v === null || v === false || v === 0 || v === '' || v === '0') return true
  if (Array.isArray(v)) return v.length === 0
  return false
}
export const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v)
export const arr = (v) => (Array.isArray(v) ? v : isObj(v) ? Object.values(v) : v == null || v === '' ? [] : [v])
export const obj = (v) => (isObj(v) ? v : Array.isArray(v) ? Object.assign({}, v) : {})

/** (int) de PHP. */
export function int(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? Math.trunc(v) : 0
  if (typeof v === 'boolean') return v ? 1 : 0
  if (typeof v === 'string') {
    const m = v.trim().match(/^[+-]?\d+(\.\d+)?/)
    return m ? Math.trunc(Number(m[0])) : 0
  }
  return 0
}
/** (float) de PHP. */
export function float(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0
  if (typeof v === 'boolean') return v ? 1 : 0
  if (typeof v === 'string') {
    const m = v.trim().match(/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/)
    return m ? Number(m[0]) : 0
  }
  return 0
}
/** round() de PHP (mitad lejos de cero). */
export function round(n, dec = 0) {
  const f = 10 ** dec
  const x = Number((Math.abs(n) * f).toPrecision(15))
  const r = Math.round(x) / f
  return n < 0 ? -r : r
}
export const isEmail = (s) => typeof s === 'string' && /^[^\s@<>(),;:"[\]\\]+@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)+$/.test(s) && s.length <= 254

/** number_format() de PHP con coma de miles. */
export function nf(n, dec = 0) {
  const s = round(Number(n), dec).toFixed(dec)
  const [i, d] = s.split('.')
  const neg = i.startsWith('-')
  const body = (neg ? i.slice(1) : i).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return (neg ? '-' : '') + body + (d ? '.' + d : '')
}
export const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;')

export const time = () => Math.floor(Date.now() / 1000)
export const gmYmd = (ts = time()) => new Date(ts * 1000).toISOString().slice(0, 10)
/** strtotime() para "Y-m-d", "Y-m-d H:i:s" o ISO, siempre en UTC. */
export function ts(s) {
  if (!s) return NaN
  let v = String(s).trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) v += 'T00:00:00Z'
  else if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?( UTC)?$/.test(v)) v = v.replace(' UTC', '').replace(' ', 'T') + (v.length <= 16 ? ':00' : '') + 'Z'
  const t = Date.parse(v)
  return Number.isNaN(t) ? NaN : Math.floor(t / 1000)
}

/* ───────────── IDs ───────────── */

export function rid(len = 10, alphabet = '0123456789abcdefghijklmnopqrstuvwxyz') {
  let s = ''
  for (let i = 0; i < len; i++) s += alphabet[crypto.randomInt(alphabet.length)]
  return s
}
export const slugId = () => rid(12, '23456789abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ')
export const nowIso = () => new Date(Math.floor(Date.now() / 1000) * 1000).toISOString()

/* ───────────── Base de datos ───────────── */

let pool = null
export function db() {
  if (pool) return pool
  const c = config().db
  pool = mysql.createPool({
    host: c.host, port: Number(c.port || 3306), database: c.name, user: c.user, password: c.pass,
    charset: 'utf8mb4', waitForConnections: true, connectionLimit: 8, dateStrings: true, supportBigNumbers: true, bigNumberStrings: false,
  })
  return pool
}

/** Consulta: devuelve las filas (SELECT) o el resultado (INSERT/UPDATE). */
export async function q(sql, params = [], conn = null) {
  const [rows] = await (conn || db()).query(sql, params)
  return rows
}
export async function q1(sql, params = [], conn = null) {
  const rows = await q(sql, params, conn)
  return rows[0] ?? null
}
/** Transacción con conexión propia (para SELECT … FOR UPDATE). */
export async function tx(fn) {
  const conn = await db().getConnection()
  try {
    await conn.beginTransaction()
    const r = await fn(conn)
    await conn.commit()
    return r
  } catch (e) {
    await conn.rollback().catch(() => null)
    throw e
  } finally {
    conn.release()
  }
}

export const enc = (v) => JSON.stringify(v)
export const dec = (s) => (s == null ? null : JSON.parse(s))
export const sqlDate = (iso) => String(iso).slice(0, 19).replace('T', ' ')

/** Crea las tablas si no existen (idempotente). Mismas tablas que la versión PHP. */
export async function migrate() {
  const T = 'DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci'
  const stmts = [
    `CREATE TABLE IF NOT EXISTS users (id VARCHAR(16) PRIMARY KEY, handle VARCHAR(40) NOT NULL UNIQUE, email VARCHAR(200) NOT NULL UNIQUE, data LONGTEXT NOT NULL, created_at DATETIME NOT NULL) ${T}`,
    `CREATE TABLE IF NOT EXISTS bookings (id VARCHAR(48) PRIMARY KEY, user_id VARCHAR(16) NOT NULL, date CHAR(10) NOT NULL, time CHAR(5) NOT NULL, status VARCHAR(16) NOT NULL, data LONGTEXT NOT NULL, created_at DATETIME NOT NULL, INDEX idx_bookings_user_date (user_id, date)) ${T}`,
    `CREATE TABLE IF NOT EXISTS app_settings (k VARCHAR(64) PRIMARY KEY, v LONGTEXT NOT NULL) ${T}`,
    `CREATE TABLE IF NOT EXISTS notifications (id BIGINT AUTO_INCREMENT PRIMARY KEY, user_id VARCHAR(16) NOT NULL, type VARCHAR(32) NOT NULL, title VARCHAR(200) NOT NULL, body VARCHAR(500) NOT NULL DEFAULT '', url VARCHAR(300) NOT NULL DEFAULT '/admin', read_at DATETIME NULL, created_at DATETIME NOT NULL, INDEX idx_notifications_user (user_id, id)) ${T}`,
    `CREATE TABLE IF NOT EXISTS push_subscriptions (id BIGINT AUTO_INCREMENT PRIMARY KEY, user_id VARCHAR(16) NOT NULL, endpoint VARCHAR(600) NOT NULL, p256dh VARCHAR(200) NOT NULL, auth VARCHAR(100) NOT NULL, created_at DATETIME NOT NULL, UNIQUE KEY uq_push_endpoint (endpoint(255)), INDEX idx_push_user (user_id)) ${T}`,
    `CREATE TABLE IF NOT EXISTS contracts (token VARCHAR(32) PRIMARY KEY, booking_id VARCHAR(48) NOT NULL, created_at DATETIME NOT NULL, INDEX idx_contracts_booking (booking_id)) ${T}`,
    `CREATE TABLE IF NOT EXISTS charges (id VARCHAR(16) PRIMARY KEY, user_id VARCHAR(16) NOT NULL, token VARCHAR(24) NOT NULL UNIQUE, data LONGTEXT NOT NULL, created_at DATETIME NOT NULL, INDEX idx_charges_user (user_id)) ${T}`,
    `CREATE TABLE IF NOT EXISTS short_links (code VARCHAR(10) COLLATE utf8mb4_bin PRIMARY KEY, slug VARCHAR(16) NOT NULL UNIQUE) ${T}`,
    `CREATE TABLE IF NOT EXISTS galleries (id VARCHAR(16) PRIMARY KEY, user_id VARCHAR(16) NOT NULL, slug VARCHAR(16) NOT NULL UNIQUE, data LONGTEXT NOT NULL, created_at DATETIME NOT NULL, INDEX idx_galleries_user (user_id)) ${T}`,
    // Sesiones de la versión Node (la versión PHP usa las sesiones de PHP).
    `CREATE TABLE IF NOT EXISTS node_sessions (id VARCHAR(64) PRIMARY KEY, data TEXT NOT NULL, expires_at DATETIME NOT NULL, INDEX idx_node_sessions_exp (expires_at)) ${T}`,
  ]
  for (const s of stmts) await q(s)
}

/* ───────────── Sesión (cookie + tabla node_sessions) ───────────── */

const SESSION_COOKIE = 'focuss_sid'
const SESSION_TTL = 60 * 60 * 24 * 30

export function cookies() {
  const c = ctx()
  if (!c.cookies) {
    c.cookies = {}
    for (const part of String(c.req.headers.cookie || '').split(';')) {
      const i = part.indexOf('=')
      if (i > 0) c.cookies[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim())
    }
  }
  return c.cookies
}

/** Carga la sesión (como session_start()). */
export async function startSession() {
  const c = ctx()
  if (c.session) return c.session
  const id = cookies()[SESSION_COOKIE]
  c.session = {}
  c.sessionId = null
  if (id && /^[A-Za-z0-9_-]{30,64}$/.test(id)) {
    const r = await q1('SELECT data FROM node_sessions WHERE id = ? AND expires_at > UTC_TIMESTAMP()', [id])
    if (r) {
      c.session = JSON.parse(r.data) || {}
      c.sessionId = id
    }
  }
  c.sessionLoaded = JSON.stringify(c.session)
  return c.session
}

function setSessionCookie(id, maxAge) {
  const c = ctx()
  const https = c.req.headers['x-forwarded-proto'] === 'https' || c.req.socket.encrypted
  c.setCookies.push(`${SESSION_COOKIE}=${id}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${https ? '; Secure' : ''}`)
}

/** session_regenerate_id(true) */
export async function regenerateSession() {
  const c = ctx()
  await startSession()
  if (c.sessionId) await q('DELETE FROM node_sessions WHERE id = ?', [c.sessionId])
  c.sessionId = crypto.randomBytes(32).toString('base64url')
  c.sessionLoaded = null
}

export async function destroySession() {
  const c = ctx()
  await startSession()
  if (c.sessionId) await q('DELETE FROM node_sessions WHERE id = ?', [c.sessionId])
  c.session = {}
  c.sessionId = null
  c.sessionLoaded = '{}'
  setSessionCookie('', 0)
}

/** Guarda la sesión al terminar la petición (si cambió). */
export async function saveSession() {
  const c = ctx()
  if (!c.session) return
  const data = JSON.stringify(c.session)
  if (data === c.sessionLoaded && c.sessionId) return
  if (data === '{}' && !c.sessionId) return
  if (!c.sessionId) c.sessionId = crypto.randomBytes(32).toString('base64url')
  await q('INSERT INTO node_sessions (id, data, expires_at) VALUES (?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL 30 DAY)) ON DUPLICATE KEY UPDATE data = VALUES(data), expires_at = VALUES(expires_at)', [c.sessionId, data])
  setSessionCookie(c.sessionId, SESSION_TTL)
  if (Math.random() < 0.01) q('DELETE FROM node_sessions WHERE expires_at < UTC_TIMESTAMP()').catch(() => null)
}

export function hmacSign(value) {
  return crypto.createHmac('sha256', config().app_secret).update(value).digest('base64url')
}
export function hashEquals(a, b) {
  const x = Buffer.from(String(a))
  const y = Buffer.from(String(b))
  return x.length === y.length && crypto.timingSafeEqual(x, y)
}
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
export const log = (...a) => console.error('[focuss]', ...a)
