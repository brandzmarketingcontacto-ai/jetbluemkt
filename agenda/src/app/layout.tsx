import type { Metadata, Viewport } from 'next'
import { GeistMono } from 'geist/font/mono'
import { GeistSans } from 'geist/font/sans'
import { platform } from '@/lib/model'
import './globals.css'

export const metadata: Metadata = {
  title: { default: `${platform.name} — Link de reservas para fotógrafos y videógrafos`, template: `%s · ${platform.name}` },
  description: platform.tagline,
}

export const viewport: Viewport = { themeColor: '#ffffff' }

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body className="min-h-dvh font-sans">{children}</body>
    </html>
  )
}
