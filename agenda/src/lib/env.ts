import 'server-only'

const DEV_SECRET = 'dev-secret-change-me-please-0123456789'

export function appSecret() {
  return process.env.APP_SECRET || DEV_SECRET
}

export function adminPassword() {
  return process.env.ADMIN_PASSWORD || 'admin'
}

export function appUrl() {
  return (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '')
}

export function isDemoPayments() {
  return !process.env.STRIPE_SECRET_KEY
}

export function isDemoStorage() {
  return !process.env.S3_BUCKET
}
