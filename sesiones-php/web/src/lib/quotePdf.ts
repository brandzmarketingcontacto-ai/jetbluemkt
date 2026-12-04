import { formatDateLong } from '@/lib/dates'
import { formatDuration, formatMoney } from '@/lib/model'

export type QuoteData = {
  studio: { name: string; handle: string; email?: string; whatsapp?: string; city?: string }
  client: string
  service: string
  pkg: string
  price: number
  durationMin: number
  features: string[]
  date: string
  depositPct: number
  deposit: number
  installments: number
  each: number
  rest: number
  currency: string
  link: string
  today: string
}

/** Cotización en PDF, blanco y negro, una hoja. Se carga solo cuando se usa. */
export async function buildQuotePdf(q: QuoteData) {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'pt', format: 'letter' })
  const W = doc.internal.pageSize.getWidth()
  const H = doc.internal.pageSize.getHeight()
  const M = 56
  const money = (c: number) => formatMoney(c, q.currency)
  const ink: [number, number, number] = [10, 10, 10]
  const muted: [number, number, number] = [115, 115, 115]
  const line: [number, number, number] = [229, 229, 229]

  // Encabezado negro
  doc.setFillColor(...ink)
  doc.rect(0, 0, W, 132, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(22)
  doc.text(q.studio.name, M, 64)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.setTextColor(170, 170, 170)
  doc.text([q.studio.city, q.studio.email, q.studio.whatsapp].filter(Boolean).join('   ·   '), M, 86)
  doc.setFontSize(9)
  doc.text('COTIZACIÓN', W - M, 60, { align: 'right', charSpace: 2 })
  doc.setTextColor(255, 255, 255)
  doc.setFontSize(11)
  doc.text(formatDateLong(q.today), W - M, 80, { align: 'right' })

  let y = 180
  doc.setTextColor(...muted)
  doc.setFontSize(10)
  doc.text('Para', M, y)
  doc.setTextColor(...ink)
  doc.setFontSize(14)
  doc.setFont('helvetica', 'bold')
  doc.text(q.client || 'Cliente', M, y + 20)
  if (q.date) {
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(...muted)
    doc.setFontSize(10)
    doc.text('Fecha tentativa', W - M, y, { align: 'right' })
    doc.setTextColor(...ink)
    doc.setFontSize(12)
    doc.text(formatDateLong(q.date), W - M, y + 20, { align: 'right' })
  }

  // Paquete
  y += 64
  doc.setDrawColor(...line)
  doc.line(M, y, W - M, y)
  y += 32
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(16)
  doc.text(`${q.service} · ${q.pkg}`, M, y, { maxWidth: W - M * 2 - 140 })
  doc.text(money(q.price), W - M, y, { align: 'right' })
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.setTextColor(...muted)
  doc.text(`Duración: ${formatDuration(q.durationMin)}`, M, y + 18)
  y += 44
  doc.setTextColor(...ink)
  doc.setFontSize(11)
  for (const f of q.features.slice(0, 14)) {
    const lines = doc.splitTextToSize(f, W - M * 2 - 18) as string[]
    doc.setFillColor(...ink)
    doc.circle(M + 3, y - 3.5, 1.8, 'F')
    doc.text(lines, M + 16, y)
    y += lines.length * 15 + 4
  }

  // Plan de pagos
  y += 22
  doc.setDrawColor(...line)
  doc.line(M, y, W - M, y)
  y += 30
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.text('Plan de pagos', M, y)
  y += 12
  const rows: [string, string][] = [[`Anticipo para apartar (${q.depositPct}%)`, money(q.deposit)]]
  if (q.installments > 0) {
    for (let i = 1; i <= q.installments; i++) rows.push([`Abono ${i} de ${q.installments}`, money(i === q.installments ? q.rest - q.each * (q.installments - 1) : q.each)])
  } else if (q.rest > 0) rows.push(['Resto el día de la sesión', money(q.rest)])
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(11)
  for (const [k, v] of rows) {
    y += 26
    doc.setTextColor(...muted)
    doc.text(k, M, y)
    doc.setTextColor(...ink)
    doc.text(v, W - M, y, { align: 'right' })
    doc.setDrawColor(...line)
    doc.line(M, y + 10, W - M, y + 10)
  }
  y += 40
  doc.setFillColor(245, 245, 244)
  doc.roundedRect(M, y - 22, W - M * 2, 44, 12, 12, 'F')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.text('Total', M + 18, y + 4)
  doc.setFontSize(16)
  doc.text(money(q.price), W - M - 18, y + 5, { align: 'right' })

  // Llamado a la acción
  y += 64
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.setTextColor(...muted)
  doc.text('Aparta tu fecha en línea:', M, y)
  doc.setTextColor(...ink)
  doc.setFont('helvetica', 'bold')
  doc.textWithLink(q.link.replace(/^https?:\/\//, ''), M, y + 16, { url: q.link })

  // Pie
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.setTextColor(...muted)
  doc.text('Precios sujetos a disponibilidad de fecha. Cotización válida por 15 días.', M, H - 48)
  doc.text('Hecho con focuss.online', W - M, H - 48, { align: 'right' })

  return doc
}

export const quoteFileName = (studioHandle: string, client: string) =>
  `cotizacion-${studioHandle}${client ? `-${client.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-')}` : ''}.pdf`
