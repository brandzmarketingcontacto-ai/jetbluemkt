import type { Metadata, Viewport } from 'next'
import { GeistMono } from 'geist/font/mono'
import { GeistSans } from 'geist/font/sans'
import { studio } from '@/lib/studio'
import './globals.css'

export const metadata: Metadata = {
  title: { default: `${studio.fullName} — Agenda tu sesión`, template: `%s · ${studio.fullName}` },
  description: `Agenda y paga tu sesión de fotografía o video con ${studio.fullName}. Recibe tus entregables en una galería privada.`,
}

export const viewport: Viewport = { themeColor: '#ffffff' }

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body className="min-h-dvh font-sans">{children}</body>
    </html>
  )
}
