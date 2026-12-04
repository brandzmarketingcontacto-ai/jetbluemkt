/**
 * Avisos: notificaciones del panel + Web Push al celular (aes128gcm RFC 8291 + VAPID RFC 8292).
 * Usa las mismas llaves VAPID (en app_settings) que la versión PHP.
 */
import crypto from 'node:crypto'
import { config, log, mbSubstr, nowIso, q, q1, sqlDate, time } from './core.js'

export async function appSetting(k, set = null) {
  if (set !== null) {
    await q('INSERT INTO app_settings (k, v) VALUES (?, ?) ON DUPLICATE KEY UPDATE v = VALUES(v)', [k, set])
    return set
  }
  const r = await q1('SELECT v FROM app_settings WHERE k = ?', [k])
  return r ? r.v : null
}

const b64url = (b) => Buffer.from(b).toString('base64url')
const b64urlDec = (s) => Buffer.from(String(s), 'base64url')

/** Llaves VAPID [privatePem, publicRawB64url]. */
export async function vapidKeys() {
  let priv = await appSetting('vapid_private')
  let pub = await appSetting('vapid_public')
  if (!priv || !pub) {
    const ecdh = crypto.createECDH('prime256v1')
    ecdh.generateKeys()
    const key = crypto.createPrivateKey({ key: { kty: 'EC', crv: 'P-256', d: b64url(ecdh.getPrivateKey()), x: b64url(ecdh.getPublicKey().subarray(1, 33)), y: b64url(ecdh.getPublicKey().subarray(33)) }, format: 'jwk' })
    priv = key.export({ type: 'sec1', format: 'pem' })
    pub = b64url(ecdh.getPublicKey())
    await appSetting('vapid_private', priv)
    await appSetting('vapid_public', pub)
  }
  return [priv, pub]
}

async function vapidHeader(endpoint) {
  const [priv, pub] = await vapidKeys()
  const u = new URL(endpoint)
  const aud = `${u.protocol}//${u.host}`
  const sub = config().mail?.from ?? 'notificaciones@focuss.online'
  const jwt = b64url(JSON.stringify({ typ: 'JWT', alg: 'ES256' })) + '.' + b64url(JSON.stringify({ aud, exp: time() + 12 * 3600, sub: `mailto:${sub}` }))
  const sig = crypto.sign('sha256', Buffer.from(jwt), { key: crypto.createPrivateKey(priv), dsaEncoding: 'ieee-p1363' })
  return `vapid t=${jwt}.${b64url(sig)}, k=${pub}`
}

const hkdf = (salt, ikm, info, len) => Buffer.from(crypto.hkdfSync('sha256', ikm, salt, info, len))

/** Cifra el contenido para una suscripción (RFC 8291, aes128gcm). */
export function pushEncrypt(payload, uaPublicB64, authB64) {
  const uaPublic = b64urlDec(uaPublicB64)
  const auth = b64urlDec(authB64)
  const as = crypto.createECDH('prime256v1')
  as.generateKeys()
  const asPublic = as.getPublicKey()
  const shared = as.computeSecret(uaPublic)
  const ikm = hkdf(auth, shared, Buffer.concat([Buffer.from('WebPush: info\0'), uaPublic, asPublic]), 32)
  const salt = crypto.randomBytes(16)
  const cek = hkdf(salt, ikm, Buffer.from('Content-Encoding: aes128gcm\0'), 16)
  const nonce = hkdf(salt, ikm, Buffer.from('Content-Encoding: nonce\0'), 12)
  const c = crypto.createCipheriv('aes-128-gcm', cek, nonce)
  const ct = Buffer.concat([c.update(Buffer.concat([Buffer.from(payload), Buffer.from([2])])), c.final()])
  const rs = Buffer.alloc(4)
  rs.writeUInt32BE(4096)
  return Buffer.concat([salt, rs, Buffer.from([65]), asPublic, ct, c.getAuthTag()])
}

/** Envía un push. Devuelve el código HTTP (404/410 = suscripción vencida). */
export async function pushSend(sub, data) {
  const body = pushEncrypt(JSON.stringify(data), sub.p256dh, sub.auth)
  const res = await fetch(sub.endpoint, {
    method: 'POST',
    body,
    headers: { Authorization: await vapidHeader(sub.endpoint), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '86400', Urgency: 'normal' },
    signal: AbortSignal.timeout(10000),
  })
  return res.status
}

/** Crea un aviso en el panel y lo manda a los celulares del usuario. Nunca rompe la petición. */
export async function notify(userId, type, title, body = '', url = '/admin') {
  try {
    await q('INSERT INTO notifications (user_id, type, title, body, url, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      [userId, type, mbSubstr(title, 0, 160), mbSubstr(body, 0, 400), url, sqlDate(nowIso())])
    for (const s of await q('SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = ?', [userId])) {
      try {
        const code = await pushSend(s, { title, body, url, tag: type })
        if (code === 404 || code === 410) await q('DELETE FROM push_subscriptions WHERE id = ?', [s.id])
      } catch (e) {
        log('push:', e.message)
      }
    }
  } catch (e) {
    log('notify:', e.message)
  }
}
