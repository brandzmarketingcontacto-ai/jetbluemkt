import 'server-only'
import { createHash } from 'node:crypto'
import mysql from 'mysql2/promise'
import { storage } from './storage'

/**
 * Persistencia de datos (cuentas, reservas, entregas).
 * - Con MYSQL_DATABASE configurado → MySQL/MariaDB (Hostinger).
 * - Sin él → JSON dentro del bucket / ./.data (modo demo).
 * Los archivos (fotos y videos) siempre van al bucket externo.
 */

type Row = { id: string; userId: string; [k: string]: unknown }

export interface Repo {
  readonly kind: 'mysql' | 'bucket'
  getUser<T>(id: string): Promise<T | null>
  userIdByHandle(handle: string): Promise<string | null>
  userIdByEmail(email: string): Promise<string | null>
  insertUser(u: { id: string; handle: string; email: string; createdAt: string }): Promise<void>
  updateUser(u: { id: string; handle: string; email: string }, previousHandle?: string): Promise<void>

  getBooking<T>(id: string, userId: string, date: string): Promise<T | null>
  putBooking(b: Row & { date: string; time: string; status: string; createdAt: string }): Promise<void>
  listBookings<T>(userId: string, date?: string): Promise<T[]>

  getGallery<T>(userId: string, id: string): Promise<T | null>
  galleryBySlug(slug: string): Promise<{ userId: string; id: string } | null>
  putGallery(g: Row & { slug: string; createdAt: string }): Promise<void>
  listGalleries<T>(userId: string): Promise<T[]>
  deleteGallery(g: { userId: string; id: string; slug: string }): Promise<void>

  /** Super admin: todos los usuarios y conteos por usuario. */
  listUsers<T>(): Promise<T[]>
  countsByUser(): Promise<{ bookings: Record<string, number>; galleries: Record<string, number> }>

  /** Ejecuta `fn` con un candado por clave (evita reservas dobles). */
  withLock<T>(key: string, fn: () => Promise<T>): Promise<T>
}

/* ─────────────────────────────── MySQL ─────────────────────────────── */

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
    id VARCHAR(16) PRIMARY KEY,
    handle VARCHAR(40) NOT NULL UNIQUE,
    email VARCHAR(200) NOT NULL UNIQUE,
    data LONGTEXT NOT NULL,
    created_at DATETIME NOT NULL
  ) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS bookings (
    id VARCHAR(48) PRIMARY KEY,
    user_id VARCHAR(16) NOT NULL,
    date CHAR(10) NOT NULL,
    time CHAR(5) NOT NULL,
    status VARCHAR(16) NOT NULL,
    data LONGTEXT NOT NULL,
    created_at DATETIME NOT NULL,
    INDEX idx_bookings_user_date (user_id, date)
  ) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS galleries (
    id VARCHAR(16) PRIMARY KEY,
    user_id VARCHAR(16) NOT NULL,
    slug VARCHAR(16) NOT NULL UNIQUE,
    data LONGTEXT NOT NULL,
    created_at DATETIME NOT NULL,
    INDEX idx_galleries_user (user_id)
  ) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
]

export const MYSQL_SCHEMA = SCHEMA

const sqlDate = (iso: string) => iso.slice(0, 19).replace('T', ' ')

class MySqlRepo implements Repo {
  readonly kind = 'mysql' as const
  private pool: mysql.Pool
  private ready: Promise<void> | null = null

  constructor() {
    this.pool = mysql.createPool({
      host: process.env.MYSQL_HOST || 'localhost',
      port: Number(process.env.MYSQL_PORT || 3306),
      user: process.env.MYSQL_USER,
      password: process.env.MYSQL_PASSWORD,
      database: process.env.MYSQL_DATABASE,
      charset: 'utf8mb4',
      connectionLimit: 5,
      waitForConnections: true,
    })
  }

  /** Crea las tablas la primera vez (idempotente). */
  private init() {
    this.ready ??= (async () => {
      for (const sql of SCHEMA) await this.pool.query(sql)
    })().catch((e) => {
      this.ready = null
      throw e
    })
    return this.ready
  }

  private async q<T = unknown>(sql: string, params: unknown[] = []) {
    await this.init()
    const [rows] = await this.pool.query(sql, params)
    return rows as T
  }

  private async one<T>(sql: string, params: unknown[]) {
    const rows = await this.q<{ data: string }[]>(sql, params)
    return rows[0] ? (JSON.parse(rows[0].data) as T) : null
  }

  private async many<T>(sql: string, params: unknown[]) {
    const rows = await this.q<{ data: string }[]>(sql, params)
    return rows.map((r) => JSON.parse(r.data) as T)
  }

  getUser<T>(id: string) {
    return this.one<T>('SELECT data FROM users WHERE id = ?', [id])
  }
  async userIdByHandle(handle: string) {
    const rows = await this.q<{ id: string }[]>('SELECT id FROM users WHERE handle = ?', [handle])
    return rows[0]?.id ?? null
  }
  async userIdByEmail(email: string) {
    const rows = await this.q<{ id: string }[]>('SELECT id FROM users WHERE email = ?', [email.toLowerCase()])
    return rows[0]?.id ?? null
  }
  async insertUser(u: { id: string; handle: string; email: string; createdAt: string }) {
    await this.q('INSERT INTO users (id, handle, email, data, created_at) VALUES (?, ?, ?, ?, ?)', [
      u.id, u.handle, u.email.toLowerCase(), JSON.stringify(u), sqlDate(u.createdAt),
    ])
  }
  async updateUser(u: { id: string; handle: string; email: string }) {
    await this.q('UPDATE users SET handle = ?, email = ?, data = ? WHERE id = ?', [u.handle, u.email.toLowerCase(), JSON.stringify(u), u.id])
  }

  getBooking<T>(id: string) {
    return this.one<T>('SELECT data FROM bookings WHERE id = ?', [id])
  }
  async putBooking(b: Row & { date: string; time: string; status: string; createdAt: string }) {
    await this.q(
      `INSERT INTO bookings (id, user_id, date, time, status, data, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE time = VALUES(time), status = VALUES(status), data = VALUES(data)`,
      [b.id, b.userId, b.date, b.time, b.status, JSON.stringify(b), sqlDate(b.createdAt)],
    )
  }
  listBookings<T>(userId: string, date?: string) {
    return date
      ? this.many<T>('SELECT data FROM bookings WHERE user_id = ? AND date = ?', [userId, date])
      : this.many<T>('SELECT data FROM bookings WHERE user_id = ? ORDER BY date, time', [userId])
  }

  getGallery<T>(userId: string, id: string) {
    return this.one<T>('SELECT data FROM galleries WHERE id = ? AND user_id = ?', [id, userId])
  }
  async galleryBySlug(slug: string) {
    const rows = await this.q<{ id: string; user_id: string }[]>('SELECT id, user_id FROM galleries WHERE slug = ?', [slug])
    return rows[0] ? { id: rows[0].id, userId: rows[0].user_id } : null
  }
  async putGallery(g: Row & { slug: string; createdAt: string }) {
    await this.q(
      `INSERT INTO galleries (id, user_id, slug, data, created_at) VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE data = VALUES(data)`,
      [g.id, g.userId, g.slug, JSON.stringify(g), sqlDate(g.createdAt)],
    )
  }
  listGalleries<T>(userId: string) {
    return this.many<T>('SELECT data FROM galleries WHERE user_id = ? ORDER BY created_at DESC', [userId])
  }
  async deleteGallery(g: { id: string }) {
    await this.q('DELETE FROM galleries WHERE id = ?', [g.id])
  }

  listUsers<T>() {
    return this.many<T>('SELECT data FROM users ORDER BY created_at DESC', [])
  }
  async countsByUser() {
    const b = await this.q<{ user_id: string; n: number }[]>('SELECT user_id, COUNT(*) AS n FROM bookings GROUP BY user_id')
    const g = await this.q<{ user_id: string; n: number }[]>('SELECT user_id, COUNT(*) AS n FROM galleries GROUP BY user_id')
    return {
      bookings: Object.fromEntries(b.map((r) => [r.user_id, Number(r.n)])),
      galleries: Object.fromEntries(g.map((r) => [r.user_id, Number(r.n)])),
    }
  }

  async withLock<T>(key: string, fn: () => Promise<T>) {
    await this.init()
    const conn = await this.pool.getConnection()
    const name = `sesiones:${createHash('sha1').update(key).digest('hex').slice(0, 40)}`
    try {
      await conn.query('SELECT GET_LOCK(?, 10)', [name])
      return await fn()
    } finally {
      await conn.query('SELECT RELEASE_LOCK(?)', [name]).catch(() => null)
      conn.release()
    }
  }

  /** Para el chequeo de salud. */
  async ping() {
    await this.init()
    const rows = await this.q<{ n: number }[]>('SELECT COUNT(*) AS n FROM users')
    return rows[0]?.n ?? 0
  }
}

/* ───────────────────────── JSON en el bucket (demo) ───────────────────────── */

const emailHash = (e: string) => createHash('sha256').update(e.toLowerCase()).digest('hex')
const locks = new Map<string, Promise<unknown>>()

class BucketRepo implements Repo {
  readonly kind = 'bucket' as const
  private s = storage()

  getUser<T>(id: string) {
    return this.s.getJSON<T>(`db/users/${id}.json`)
  }
  async userIdByHandle(handle: string) {
    return (await this.s.getJSON<{ id: string }>(`db/handles/${handle}.json`))?.id ?? null
  }
  async userIdByEmail(email: string) {
    return (await this.s.getJSON<{ id: string }>(`db/emails/${emailHash(email)}.json`))?.id ?? null
  }
  async insertUser(u: { id: string; handle: string; email: string }) {
    await this.s.putJSON(`db/users/${u.id}.json`, u)
    await this.s.putJSON(`db/handles/${u.handle}.json`, { id: u.id })
    await this.s.putJSON(`db/emails/${emailHash(u.email)}.json`, { id: u.id })
  }
  async updateUser(u: { id: string; handle: string; email: string }, previousHandle?: string) {
    await this.s.putJSON(`db/users/${u.id}.json`, u)
    if (previousHandle && previousHandle !== u.handle) {
      await this.s.putJSON(`db/handles/${u.handle}.json`, { id: u.id })
      await this.s.delete(`db/handles/${previousHandle}.json`)
    }
  }

  getBooking<T>(id: string, userId: string, date: string) {
    return this.s.getJSON<T>(`db/u/${userId}/bookings/${date}/${id}.json`)
  }
  async putBooking(b: Row & { date: string }) {
    await this.s.putJSON(`db/u/${b.userId}/bookings/${b.date}/${b.id}.json`, b)
  }
  async listBookings<T>(userId: string, date?: string) {
    const keys = (await this.s.list(`db/u/${userId}/bookings/${date ? `${date}/` : ''}`)).filter((k) => k.endsWith('.json'))
    const items = await Promise.all(keys.map((k) => this.s.getJSON<T>(k)))
    return items.filter((x) => x !== null) as T[]
  }

  getGallery<T>(userId: string, id: string) {
    return this.s.getJSON<T>(`db/u/${userId}/galleries/${id}.json`)
  }
  galleryBySlug(slug: string) {
    return this.s.getJSON<{ userId: string; id: string }>(`db/slugs/${slug}.json`)
  }
  async putGallery(g: Row & { slug: string }) {
    await this.s.putJSON(`db/u/${g.userId}/galleries/${g.id}.json`, g)
    await this.s.putJSON(`db/slugs/${g.slug}.json`, { userId: g.userId, id: g.id })
  }
  async listGalleries<T>(userId: string) {
    const keys = await this.s.list(`db/u/${userId}/galleries/`)
    const items = (await Promise.all(keys.map((k) => this.s.getJSON<T>(k)))).filter((x) => x !== null) as T[]
    const created = (x: T) => (x as { createdAt?: string }).createdAt ?? ''
    return items.sort((a, b) => created(b).localeCompare(created(a)))
  }
  async deleteGallery(g: { userId: string; id: string; slug: string }) {
    await this.s.delete(`db/slugs/${g.slug}.json`)
    await this.s.delete(`db/u/${g.userId}/galleries/${g.id}.json`)
  }

  async listUsers<T>() {
    const keys = await this.s.list('db/users/')
    const items = (await Promise.all(keys.map((k) => this.s.getJSON<T>(k)))).filter((x) => x !== null) as T[]
    const created = (x: T) => (x as { createdAt?: string }).createdAt ?? ''
    return items.sort((a, b) => created(b).localeCompare(created(a)))
  }
  async countsByUser() {
    const count = (keys: string[]) => {
      const out: Record<string, number> = {}
      for (const k of keys) {
        const id = k.split('/')[2]
        out[id] = (out[id] ?? 0) + 1
      }
      return out
    }
    const all = await this.s.list('db/u/')
    return {
      bookings: count(all.filter((k) => k.includes('/bookings/'))),
      galleries: count(all.filter((k) => k.includes('/galleries/'))),
    }
  }

  async withLock<T>(key: string, fn: () => Promise<T>) {
    const prev = locks.get(key) ?? Promise.resolve()
    const run = prev.catch(() => null).then(fn)
    locks.set(key, run)
    try {
      return await run
    } finally {
      if (locks.get(key) === run) locks.delete(key)
    }
  }
}

/* ─────────────────────────────────────────────────────────────────────── */

const globalRepo = globalThis as unknown as { __repo?: Repo }

export function repo(): Repo {
  if (!globalRepo.__repo) globalRepo.__repo = process.env.MYSQL_DATABASE ? new MySqlRepo() : new BucketRepo()
  return globalRepo.__repo
}

export async function repoHealth() {
  const r = repo()
  if (r instanceof MySqlRepo) return { kind: 'mysql', users: await r.ping() }
  return { kind: 'bucket' }
}
