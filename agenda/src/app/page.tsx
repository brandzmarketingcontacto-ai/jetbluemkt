import Link from 'next/link'
import {
  ArrowRight,
  CalendarCheck,
  CreditCard,
  Download,
  Images,
  Link2,
  Lock,
  MousePointerClick,
  PlayCircle,
  Sparkles,
} from 'lucide-react'
import { HeroVisual } from '@/components/HeroVisual'
import { Logo } from '@/components/Logo'
import { Pricing } from '@/components/Pricing'
import { Reveal } from '@/components/Reveal'
import { SiteHeader } from '@/components/SiteHeader'
import { studio } from '@/lib/studio'

const steps = [
  { icon: MousePointerClick, title: 'Elige', text: 'Selecciona el tipo de sesión y el paquete que se ajusta a ti.' },
  { icon: CalendarCheck, title: 'Agenda', text: 'Ve la disponibilidad real y aparta tu fecha y hora en segundos.' },
  { icon: CreditCard, title: 'Paga', text: `Anticipo del ${studio.depositPercent}% o pago total con tarjeta, seguro y al instante.` },
  { icon: Images, title: 'Recibe', text: 'Tus fotos y videos llegan en una galería privada con link único.' },
]

const deliveryFeatures = [
  { icon: Link2, title: 'Link único por entrega', text: 'Cada cliente recibe una URL privada para su galería.' },
  { icon: PlayCircle, title: 'Preview interactivo', text: 'Fotos y videos en visor a pantalla completa, con gestos y teclado.' },
  { icon: Download, title: 'Descarga en un clic', text: 'Archivo individual o selección completa en .zip.' },
  { icon: Lock, title: 'PIN opcional', text: 'Protege galerías sensibles con un código de acceso.' },
]

const faqs = [
  ['¿Puedo reprogramar mi sesión?', 'Sí, con al menos 48 h de anticipación y sin costo. Escríbenos y movemos tu fecha.'],
  ['¿Qué pasa con el anticipo?', `El anticipo del ${studio.depositPercent}% aparta tu fecha. El resto se paga el día de la sesión.`],
  ['¿Cómo recibo mis archivos?', 'Te enviamos un link a tu galería privada. Desde ahí ves, compartes y descargas todo en máxima calidad.'],
  ['¿Cuánto tiempo están disponibles?', 'Tus archivos quedan alojados en la nube y el link permanece activo. Te recomendamos descargarlos.'],
]

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main>
        {/* Hero */}
        <section className="relative overflow-hidden pt-32 pb-20 sm:pt-40">
          <div className="mx-auto grid max-w-6xl items-center gap-14 px-5 lg:grid-cols-[1.1fr_1fr]">
            <div>
              <Reveal>
                <span className="chip bg-paper">
                  <span className="relative flex size-2">
                    <span className="absolute inline-flex size-full animate-ping rounded-full bg-ok opacity-60" />
                    <span className="relative inline-flex size-2 rounded-full bg-ok" />
                  </span>
                  Agenda abierta · {studio.city}
                </span>
              </Reveal>
              <Reveal delay={0.05}>
                <h1 className="mt-6 text-[clamp(2.75rem,7vw,5.25rem)] leading-[0.95] font-semibold tracking-[-0.045em]">
                  Reserva tu sesión.
                  <br />
                  <span className="text-subtle">Recibe tu galería.</span>
                </h1>
              </Reveal>
              <Reveal delay={0.1}>
                <p className="mt-6 max-w-md text-lg leading-relaxed text-muted">
                  Fotografía y video profesional. Agenda en 60 segundos, paga en línea y recibe tus archivos en un
                  link privado, listo para compartir.
                </p>
              </Reveal>
              <Reveal delay={0.15}>
                <div className="mt-9 flex flex-wrap gap-3">
                  <Link href="/reservar" className="btn-primary h-12 px-6">
                    Reservar sesión <ArrowRight className="size-4" />
                  </Link>
                  <a href="#servicios" className="btn-ghost h-12 px-6">
                    Ver paquetes
                  </a>
                </div>
              </Reveal>
              <Reveal delay={0.2}>
                <dl className="mt-12 grid max-w-md grid-cols-3 gap-6 border-t border-line pt-6">
                  {[
                    ['+480', 'sesiones'],
                    ['5 días', 'entrega'],
                    ['4.9/5', 'clientes'],
                  ].map(([v, l]) => (
                    <div key={l}>
                      <dt className="text-2xl font-semibold tracking-tight">{v}</dt>
                      <dd className="mt-0.5 text-sm text-muted">{l}</dd>
                    </div>
                  ))}
                </dl>
              </Reveal>
            </div>
            <HeroVisual />
          </div>
        </section>

        {/* Servicios */}
        <section id="servicios" className="scroll-mt-24 border-t border-line bg-mist/60 py-24">
          <div className="mx-auto max-w-6xl px-5">
            <Reveal className="mb-10 flex flex-col justify-between gap-6 md:flex-row md:items-end">
              <div>
                <p className="eyebrow">Servicios</p>
                <h2 className="mt-3 max-w-lg text-4xl font-semibold tracking-tight sm:text-5xl">
                  Paquetes claros. Sin sorpresas.
                </h2>
              </div>
              <p className="max-w-sm text-muted">
                Precio final, duración exacta y entregables definidos. Elige uno y agenda directo.
              </p>
            </Reveal>
            <Reveal delay={0.1}>
              <Pricing />
            </Reveal>
          </div>
        </section>

        {/* Proceso */}
        <section id="proceso" className="scroll-mt-24 py-24">
          <div className="mx-auto max-w-6xl px-5">
            <Reveal>
              <p className="eyebrow">Proceso</p>
              <h2 className="mt-3 max-w-xl text-4xl font-semibold tracking-tight sm:text-5xl">
                De la reserva a la entrega, en cuatro pasos.
              </h2>
            </Reveal>
            <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {steps.map((s, i) => (
                <Reveal key={s.title} delay={i * 0.07}>
                  <div className="group card h-full p-6 transition-colors duration-500 hover:bg-ink hover:text-paper">
                    <div className="flex items-center justify-between">
                      <span className="grid size-11 place-items-center rounded-2xl bg-mist text-ink transition-colors group-hover:bg-paper/10 group-hover:text-paper">
                        <s.icon className="size-5" />
                      </span>
                      <span className="font-mono text-xs text-subtle">0{i + 1}</span>
                    </div>
                    <h3 className="mt-10 text-xl font-semibold">{s.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-muted group-hover:text-paper/60">{s.text}</p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* Entregas */}
        <section id="entregas" className="scroll-mt-24 px-3 sm:px-5">
          <div className="mx-auto max-w-6xl overflow-hidden rounded-[36px] bg-ink px-6 py-16 text-paper sm:px-12 sm:py-20">
            <div className="grid gap-12 lg:grid-cols-2 lg:items-center">
              <Reveal>
                <p className="font-mono text-[11px] tracking-[0.18em] text-paper/50 uppercase">Entregas</p>
                <h2 className="mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">
                  Tu galería privada,
                  <br />
                  <span className="text-paper/40">tan cuidada como tus fotos.</span>
                </h2>
                <p className="mt-6 max-w-md text-paper/60">
                  Almacenamiento en la nube, carga instantánea y un visor pensado para ver, compartir y descargar
                  desde cualquier dispositivo.
                </p>
              </Reveal>
              <div className="grid gap-3 sm:grid-cols-2">
                {deliveryFeatures.map((f, i) => (
                  <Reveal key={f.title} delay={i * 0.06}>
                    <div className="h-full rounded-3xl border border-paper/10 bg-paper/[0.04] p-5 transition hover:bg-paper/[0.08]">
                      <f.icon className="size-5" />
                      <h3 className="mt-6 font-medium">{f.title}</h3>
                      <p className="mt-1.5 text-sm text-paper/50">{f.text}</p>
                    </div>
                  </Reveal>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="py-24">
          <div className="mx-auto grid max-w-6xl gap-10 px-5 lg:grid-cols-[1fr_1.4fr]">
            <Reveal>
              <p className="eyebrow">Preguntas</p>
              <h2 className="mt-3 text-4xl font-semibold tracking-tight">Lo que suelen preguntar.</h2>
            </Reveal>
            <div className="divide-y divide-line border-y border-line">
              {faqs.map(([q, a]) => (
                <details key={q} className="group py-5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[17px] font-medium">
                    {q}
                    <span className="grid size-8 shrink-0 place-items-center rounded-full border border-line transition-transform duration-300 group-open:rotate-45">
                      +
                    </span>
                  </summary>
                  <p className="mt-3 max-w-lg text-muted">{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="px-5 pb-24">
          <Reveal className="mx-auto max-w-6xl">
            <div className="card flex flex-col items-start justify-between gap-6 bg-mist p-8 sm:flex-row sm:items-center sm:p-12">
              <div>
                <Sparkles className="size-6" />
                <h2 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">¿Listo para tu sesión?</h2>
                <p className="mt-2 text-muted">Elige fecha, paga en línea y listo. Nosotros nos encargamos del resto.</p>
              </div>
              <Link href="/reservar" className="btn-primary h-12 shrink-0 px-6">
                Reservar ahora <ArrowRight className="size-4" />
              </Link>
            </div>
          </Reveal>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-10 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
          <Logo />
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            <a href={`mailto:${studio.email}`} className="hover:text-ink">{studio.email}</a>
            <span>{studio.phone}</span>
            <Link href="/admin" className="hover:text-ink">Acceso estudio</Link>
          </div>
          <p>© {new Date().getFullYear()} {studio.fullName}</p>
        </div>
      </footer>
    </>
  )
}
