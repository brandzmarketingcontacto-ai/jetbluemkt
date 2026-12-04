/**
 * Correo: SMTP de Hostinger (recomendado) o sendmail como respaldo.
 * Las cuentas se configuran en el panel del super admin (app_settings.mail_accounts) o en config.json.
 *   notifications → avisos, reservas, contraseñas · quotes → cotizaciones de los fotógrafos
 */
import crypto from 'node:crypto'
import net from 'node:net'
import tls from 'node:tls'
import { spawn } from 'node:child_process'
import { appUrl, config, esc, int, isEmail, log, nf } from './core.js'
import { dateLabel } from './data.js'
import { canCharge, decryptSecret, manualPayInfo } from './payments.js'
import { appSetting } from './push.js'

export const MAIL_ACCOUNTS = ['notifications', 'quotes']

export async function mailAccountsRaw() {
  const raw = await appSetting('mail_accounts')
  try {
    return raw ? JSON.parse(raw) || {} : {}
  } catch {
    return {}
  }
}

export async function mailCfg(account = 'notifications') {
  const a = (await mailAccountsRaw())[account]
  if (a && typeof a === 'object' && a.from) {
    const pass = a.pass ? decryptSecret(a.pass) : ''
    return { from: a.from, fromName: a.fromName ?? 'Focuss', smtp: { host: a.host ?? '', port: int(a.port ?? 465), user: a.user || a.from, pass: String(pass ?? '') } }
  }
  if (account !== 'notifications') return mailCfg('notifications')
  const m = config().mail
  return m && typeof m === 'object' && m.from ? m : null
}

export const mailEnabled = async (account = 'notifications') => (await mailCfg(account)) !== null

const b64lines = (buf) => (Buffer.isBuffer(buf) ? buf : Buffer.from(String(buf), 'utf8')).toString('base64').replace(/.{1,76}/g, '$&\r\n')
const decodeEntities = (s) =>
  s.replace(/&(#\d+|#x[0-9a-f]+|amp|lt|gt|quot|#039|apos|nbsp);/gi, (m, e) => {
    const l = e.toLowerCase()
    if (l[0] === '#') return String.fromCodePoint(l[1] === 'x' ? parseInt(l.slice(2), 16) : parseInt(l.slice(1), 10))
    return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }[l]
  })

/**
 * attachments: [{ name, type, data: Buffer }]
 */
export async function mailSend(to, subject, html, replyTo = null, fromName = null, account = 'notifications', attachments = [], throwErr = false) {
  const cfg = await mailCfg(account)
  if (!cfg || !isEmail(to)) return false
  const from = cfg.from
  const name = fromName || cfg.fromName || 'Focuss'
  const encName = '=?UTF-8?B?' + Buffer.from(name).toString('base64') + '?='
  const encSubject = '=?UTF-8?B?' + Buffer.from(subject).toString('base64') + '?='
  const plain = html.replace(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, '\n$2: $1\n')
  const text = decodeEntities(plain.replace(/<br\s*\/?>|<\/p>|<\/h\d>/gi, '\n').replace(/<[^>]*>/g, '')).trim()
  const boundary = 'b' + crypto.randomBytes(8).toString('hex')
  const alt = `--${boundary}\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n` + b64lines(text) +
    `--${boundary}\r\nContent-Type: text/html; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n` + b64lines(html) + `--${boundary}--\r\n`
  let contentType = `multipart/alternative; boundary="${boundary}"`
  let msgBody = alt
  if (attachments.length) {
    const mixed = 'm' + crypto.randomBytes(8).toString('hex')
    msgBody = `--${mixed}\r\nContent-Type: ${contentType}\r\n\r\n` + alt
    for (const at of attachments) {
      const fname = String(at.name).replace(/[^A-Za-z0-9._-]/g, '-')
      msgBody += `--${mixed}\r\nContent-Type: ${at.type}; name="${fname}"\r\nContent-Transfer-Encoding: base64\r\nContent-Disposition: attachment; filename="${fname}"\r\n\r\n` + b64lines(at.data)
    }
    msgBody += `--${mixed}--\r\n`
    contentType = `multipart/mixed; boundary="${mixed}"`
  }
  const headers = ['MIME-Version: 1.0', `From: ${encName} <${from}>`, 'Reply-To: ' + (replyTo && isEmail(replyTo) ? replyTo : from), `Content-Type: ${contentType}`]
  try {
    if (cfg.smtp?.host && cfg.smtp?.pass) return await smtpSend(cfg.smtp, from, to, encSubject, headers, msgBody)
    return await sendmail(from, to, encSubject, headers, msgBody)
  } catch (e) {
    log('correo:', e.message)
    if (throwErr) throw e
    return false
  }
}

function sendmail(from, to, subject, headers, msgBody) {
  return new Promise((resolve) => {
    const msg = [`To: ${to}`, `Subject: ${subject}`, ...headers].join('\r\n') + '\r\n\r\n' + msgBody
    let p
    try {
      p = spawn('/usr/sbin/sendmail', ['-t', '-i', '-f', from])
    } catch {
      return resolve(false)
    }
    p.on('error', () => resolve(false))
    p.on('close', (code) => resolve(code === 0))
    p.stdin.end(msg)
  })
}

const rfc2822 = () => new Date().toUTCString().replace('GMT', '+0000')

export function smtpSend(s, from, to, subject, headers, msgBody) {
  const port = int(s.port ?? 465)
  return new Promise((resolve, reject) => {
    let sock = port === 465 ? tls.connect({ host: s.host, port, servername: s.host }) : net.connect({ host: s.host, port })
    let buf = ''
    let waiter = null
    const timer = setTimeout(() => done(new Error('SMTP: tiempo de espera agotado')), 30000)
    let finished = false
    const done = (err, val) => {
      if (finished) return
      finished = true
      clearTimeout(timer)
      try {
        sock.destroy()
      } catch {}
      err ? reject(err) : resolve(val)
    }
    const onData = (d) => {
      buf += d.toString('utf8')
      // Respuesta completa: última línea con "NNN " (espacio tras el código)
      const lines = buf.split('\r\n')
      for (let i = 0; i < lines.length - 1; i++) {
        if (/^\d{3} /.test(lines[i])) {
          const resp = lines.slice(0, i + 1).join('\r\n')
          buf = lines.slice(i + 1).join('\r\n')
          const w = waiter
          waiter = null
          if (w) w(resp)
          return
        }
      }
    }
    const attach = (so) => {
      so.on('data', onData)
      so.on('error', (e) => done(new Error('SMTP: ' + e.message)))
    }
    attach(sock)
    const read = () => new Promise((r) => (waiter = r))
    const cmd = async (c, ok) => {
      const p = read()
      sock.write(c + '\r\n')
      const r = await p
      if (!ok.includes(int(r.slice(0, 3)))) throw new Error('SMTP: ' + r.trim())
      return r
    }
    ;(async () => {
      await read()
      await cmd('EHLO focuss', [250])
      if (port === 587) {
        await cmd('STARTTLS', [220])
        sock.removeListener('data', onData)
        sock = tls.connect({ socket: sock, servername: s.host })
        attach(sock)
        await new Promise((r, j) => {
          sock.once('secureConnect', r)
          sock.once('error', j)
        })
        await cmd('EHLO focuss', [250])
      }
      await cmd('AUTH LOGIN', [334])
      await cmd(Buffer.from(s.user).toString('base64'), [334])
      await cmd(Buffer.from(s.pass).toString('base64'), [235])
      await cmd(`MAIL FROM:<${from}>`, [250])
      await cmd(`RCPT TO:<${to}>`, [250, 251])
      await cmd('DATA', [354])
      const msg = [`To: <${to}>`, `Subject: ${subject}`, 'Date: ' + rfc2822(), ...headers].join('\r\n') + '\r\n\r\n' + msgBody
      await cmd(msg.replace(/^\./gm, '..') + '\r\n.', [250])
      await cmd('QUIT', [221])
      done(null, true)
    })().catch((e) => done(e))
  })
}

/** Plantilla sencilla en blanco y negro. */
export function mailLayout(title, content, buttonText = null, buttonUrl = null, footer = '') {
  const btn = buttonText
    ? `<p style="margin:28px 0"><a href="${esc(buttonUrl)}" style="background:#0a0a0a;color:#fff;text-decoration:none;padding:14px 22px;border-radius:999px;font-weight:600;display:inline-block">${esc(buttonText)}</a></p>`
    : ''
  return '<!doctype html><html><body style="margin:0;background:#f6f6f5;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#0a0a0a">' +
    '<div style="max-width:520px;margin:0 auto;padding:32px 20px"><div style="background:#fff;border:1px solid #e8e8e6;border-radius:24px;padding:32px">' +
    `<h1 style="font-size:22px;margin:0 0 16px;letter-spacing:-0.02em">${esc(title)}</h1>` +
    `<div style="font-size:15px;line-height:1.6;color:#262626">${content}</div>${btn}</div>` +
    `<p style="font-size:12px;color:#737373;text-align:center;margin-top:20px">${footer || 'Enviado con focuss.online'}</p></div></body></html>`
}

const firstName = (n) => String(n ?? '').split(' ')[0]
// chunk_split($s, 4, ' ') siempre agrega un espacio al final de cada bloque (incluido el último).
const chunkSplit = (s, n = 4, e = ' ') => (String(s).match(new RegExp(`.{1,${n}}`, 'g')) ?? []).map((x) => x + e).join('')

/** Correo al cliente con su reserva confirmada. */
export async function mailBookingConfirmation(u, b) {
  if (!b.client?.email) return false
  const html = mailLayout(
    '¡Tu sesión está agendada!',
    `<p>Hola ${esc(firstName(b.client.name))},</p><p><b>${esc(b.serviceName)} · ${esc(b.packageName)}</b><br>${esc(dateLabel(b.date))} a las ${esc(b.time)}</p>` +
      mailManualPayBlock(u, b) +
      '<p>Te esperamos. Si necesitas cambiar algo, responde a este correo.</p>',
    'Ver mi reserva', `${appUrl()}/${u.handle}/confirmado?b=${b.id}`,
    esc(u.displayName) + ' · enviado con focuss.online',
  )
  return mailSend(b.client.email, `Sesión confirmada con ${u.displayName}`, html, u.contactEmail ?? null, u.displayName)
}

/** Instrucciones de pago sin Stripe (transferencia, OXXO, WhatsApp) para el correo. */
export function mailManualPayBlock(u, b) {
  const m = b.manualPay ? manualPayInfo(u) : null
  if (!m) return ''
  const due = Math.max(0, int(b.amountDue) - int(b.amountPaid ?? 0))
  if (due <= 0) return ''
  const ref = String(b.id).slice(-8).toUpperCase()
  const rows = []
  if (m.bank) rows.push(`<b>Transferencia</b><br>${esc(m.bank.bank)} · ${esc(m.bank.holder)}<br>CLABE: <b>${esc(chunkSplit(m.bank.clabe))}</b>`)
  if (m.oxxo) rows.push(`<b>Depósito en OXXO</b><br>Tarjeta: <b>${esc(chunkSplit(m.oxxo.card))}</b>` + (m.oxxo.bank ? ` (${esc(m.oxxo.bank)})` : ''))
  if (m.whatsapp) rows.push(`<b>WhatsApp</b><br>Envía tu comprobante o coordina tu pago al ${esc(m.whatsapp)}`)
  return `<p style="padding:14px 16px;border:1px solid #e5e5e5;border-radius:14px">Para asegurar tu fecha, paga <b>$${nf(due / 100)}</b> con referencia <b>${ref}</b>:<br><br>` + rows.join('<br><br>') + '</p>'
}

/** Recordatorio al cliente un día antes (lo llama el cron). */
export async function mailClientReminder(u, b, balance) {
  if (!(await mailEnabled()) || !b.client?.email) return false
  const cc = canCharge(u)
  const saldo = balance > 0 ? `<p>Saldo pendiente: <b>$${nf(balance / 100)}</b>` + (cc ? ' — puedes pagarlo en línea con el botón.' : '.') + '</p>' : ''
  const html = mailLayout(
    'Mañana es tu sesión',
    `<p>Hola ${esc(firstName(b.client.name))}, te recordamos tu sesión de <b>${esc(b.serviceName)}</b> mañana a las <b>${esc(b.time)}</b>.</p>${saldo}`,
    balance > 0 && cc ? 'Pagar saldo' : 'Ver mi reserva',
    balance > 0 && cc ? `${appUrl()}/${u.handle}/pagar?b=${b.id}` : `${appUrl()}/${u.handle}/confirmado?b=${b.id}`,
    esc(u.displayName) + ' · enviado con focuss.online',
  )
  return mailSend(b.client.email, `Mañana: tu sesión con ${u.displayName}`, html, u.contactEmail ?? null, u.displayName)
}

/** Cotización de un fotógrafo a su cliente, enviada desde cotizaciones@ con el PDF adjunto. */
export async function mailQuote(u, to, clientName, text, link, pdf, throwErr = false) {
  const lines = String(text).split('\n').map((l) => esc(l).replace(/\*([^*]+)\*/g, '<b>$1</b>'))
  const bodyHtml = '<p>' + lines.join('<br>') + '</p>'
  const html = mailLayout(
    'Tu cotización',
    bodyHtml + (pdf ? '<p style="color:#737373;font-size:13px">Adjuntamos tu cotización en PDF.</p>' : ''),
    link ? 'Apartar mi fecha' : null, link || null,
    esc(u.displayName) + ' · enviado con focuss.online',
  )
  const att = pdf ? [{ name: `cotizacion-${u.handle ?? 'focuss'}.pdf`, type: 'application/pdf', data: pdf }] : []
  return mailSend(to, `Cotización de ${u.displayName}` + (clientName ? ` para ${clientName}` : ''), html, u.contactEmail || (u.email ?? null),
    `${u.displayName} · Cotizaciones`, 'quotes', att, throwErr)
}
