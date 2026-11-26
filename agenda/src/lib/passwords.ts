import 'server-only'
import { randomInt } from 'node:crypto'

/** Contraseña temporal legible (sin caracteres confusos). */
export function tempPassword(length = 12) {
  const chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  return Array.from({ length }, () => chars[randomInt(chars.length)]).join('')
}
