import 'server-only'

const DEV_SECRET = 'dev-secret-change-me-please-0123456789'

export function appSecret() {
  return process.env.APP_SECRET || DEV_SECRET
}

export function appUrl() {
  return (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '')
}

export function isDemoPayments() {
  return !process.env.STRIPE_SECRET_KEY
}

/** Super admin: entra con usuario `SUPERADMIN_USER` (o su correo) y `SUPERADMIN_PASSWORD`. */
export function superAdmin() {
  return {
    user: (process.env.SUPERADMIN_USER || 'admin').toLowerCase(),
    email: (process.env.SUPERADMIN_EMAIL || 'admin@sesiones.site').toLowerCase(),
    password: process.env.SUPERADMIN_PASSWORD || '',
  }
}

export function isDemoStorage() {
  return !process.env.S3_BUCKET
}
