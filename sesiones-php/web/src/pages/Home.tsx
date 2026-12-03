import Link from 'next/link'
import {
  Building2,
  CalendarCheck,
  CalendarClock,
  CreditCard,
  Download,
  Images,
  Link2,
  Lock,
  PlayCircle,
  Share2,
  SlidersHorizontal,
  User,
  Wallet,
} from 'lucide-react'
import { ClaimHandle } from '@/components/ClaimHandle'
import { HeroVisual } from '@/components/HeroVisual'
import { PricingPlans } from '@/components/PricingPlans'
import { Logo } from '@/components/Logo'
import { Reveal } from '@/components/Reveal'
import { SiteHeader } from '@/components/SiteHeader'
import { platform } from '@/lib/model'

const steps = [
  { icon: Link2, title: 'Crea tu link', text: 'Con tu nombre o el de tu marca: sesiones.site/tu-nombre.' },
  { icon: SlidersHorizontal, title: 'Configura', text: 'Paquetes, precios, horario y cómo quieres cobrar.' },
  { icon: Share2, title: 'Comparte', text: 'En tu bio de Instagram, WhatsApp o tu web. Tus clientes agendan solos.' },
  { icon: Images, title: 'Entrega', text: 'Sube fotos y videos y envía una galería privada con un link.' },
]

const payModes = [
  { icon: Wallet, title: 'Anticipo', text: 'Aparta la fecha con un % que tú decides. El resto, el día de la sesión.' },
  { icon: CreditCard, title: 'Pago total', text: 'Tu cliente liquida al reservar. Sin perseguir pagos.' },
  { icon: CalendarClock, title: 'Sin pago', text: 'Solo agenda. Ideal para llamadas, cotizaciones o clientes de confianza.' },
]

const deliveryFeatures = [
  { icon: Link2, title: 'Link único por entrega', text: 'Cada cliente recibe su propia URL privada.' },
  { icon: PlayCircle, title: 'Preview interactivo', text: 'Visor a pantalla completa con gestos, teclado y zoom.' },
  { icon: Download, title: 'Descarga en un clic', text: 'Archivo individual o selección en .zip.' },
  { icon: Lock, title: 'PIN opcional', text: 'Protege galerías sensibles con un código.' },
]

const faqs = [
  ['¿Puedo usar el nombre de mi marca?', 'Sí. Al crear tu cuenta eliges si tu perfil es personal o de marca, y tu link puede ser cualquiera disponible. Lo puedes cambiar cuando quieras.'],
  ['¿Tengo que cobrar en línea?', 'No. Puedes ofrecer anticipo, pago total, agendar sin pago, o cualquier combinación. Tu cliente elige entre las opciones que actives.'],
  ['¿Dónde se guardan mis archivos?', 'En almacenamiento en la nube compatible con S3. Tus clientes los ven y descargan desde su galería privada.'],
  ['¿Cuánto espacio tengo para galerías?', 'Depende de tu plan: 100 GB en Fundador, 200 GB en Pro y 1 TB en Estudio. En tu panel ves cuánto llevas usado.'],
  ['¿Mis clientes necesitan cuenta?', 'No. Reservan con nombre, correo y teléfono, y abren su galería con el link que les envías.'],
]

export function Home() {
  return (
    <>
      <SiteHeader />
      <main>
        {/* Hero */}
        <section className="relative overflow-hidden pt-32 pb-20 sm:pt-40">
          <div className="mx-auto grid max-w-6xl items-center gap-14 px-5 lg:grid-cols-[1.1fr_1fr]">
            <div>
              <Reveal>
                <span className="chip bg-paper">Para fotógrafos y videógrafos</span>
              </Reveal>
              <Reveal delay={0.05}>
                <h1 className="mt-6 text-[clamp(2.75rem,7vw,5.25rem)] leading-[0.95] font-semibold tracking-[-0.045em]">
                  Tu link de reservas.
                  <br />
                  <span className="text-subtle">Tu galería de entregas.</span>
                </h1>
              </Reveal>
              <Reveal delay={0.1}>
                <p className="mt-6 max-w-md text-lg leading-relaxed text-muted">
                  Crea tu página con tu nombre o tu marca. Tus clientes eligen paquete, agendan y pagan —o no— y reciben
                  sus fotos y videos en un link privado.
                </p>
              </Reveal>
              <Reveal delay={0.15}>
                <div className="mt-9">
                  <ClaimHandle />
                  <p className="mt-3 pl-5 text-xs text-muted">14 días gratis · sin tarjeta</p>
                </div>
              </Reveal>
            </div>
            <HeroVisual />
          </div>
        </section>

        {/* Personal o marca */}
        <section className="border-t border-line bg-mist/60 py-24">
          <div className="mx-auto max-w-6xl px-5">
            <Reveal>
              <p className="eyebrow">Tu identidad</p>
              <h2 className="mt-3 max-w-xl text-4xl font-semibold tracking-tight sm:text-5xl">Personal o como marca. Tú eliges.</h2>
            </Reveal>
            <div className="mt-10 grid gap-4 md:grid-cols-2">
              {[
                { icon: User, kind: 'Personal', name: 'Ana Rodríguez', handle: 'ana-rodriguez', text: 'Tu nombre al frente. Ideal si trabajas por tu cuenta.', mono: 'AR' },
                { icon: Building2, kind: 'Marca', name: 'Estudio Lumen', handle: 'estudio-lumen', text: 'El nombre de tu estudio o productora, con tu equipo detrás.', mono: 'EL', dark: true },
              ].map((c, i) => (
                <Reveal key={c.kind} delay={i * 0.08}>
                  <div className={`h-full rounded-3xl p-7 ${c.dark ? 'bg-ink text-paper' : 'card'}`}>
                    <span className={`chip ${c.dark ? 'border-paper/15' : ''}`}>
                      <c.icon className="size-3.5" /> {c.kind}
                    </span>
                    <div className="mt-10 flex items-center gap-4">
                      <span className={`grid size-14 place-items-center rounded-2xl text-lg font-semibold ${c.dark ? 'bg-paper text-ink' : 'bg-ink text-paper'}`}>{c.mono}</span>
                      <div>
                        <p className="text-xl font-semibold tracking-tight">{c.name}</p>
                        <p className={`font-mono text-sm ${c.dark ? 'text-paper/50' : 'text-muted'}`}>sesiones.site/{c.handle}</p>
                      </div>
                    </div>
                    <p className={`mt-6 ${c.dark ? 'text-paper/60' : 'text-muted'}`}>{c.text}</p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* Cómo funciona */}
        <section id="como-funciona" className="scroll-mt-24 py-24">
          <div className="mx-auto max-w-6xl px-5">
            <Reveal>
              <p className="eyebrow">Cómo funciona</p>
              <h2 className="mt-3 max-w-xl text-4xl font-semibold tracking-tight sm:text-5xl">Listo en cinco minutos.</h2>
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

        {/* Pagos */}
        <section id="pagos" className="scroll-mt-24 border-y border-line bg-mist/60 py-24">
          <div className="mx-auto max-w-6xl px-5">
            <Reveal className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
              <div>
                <p className="eyebrow">Pagos</p>
                <h2 className="mt-3 max-w-lg text-4xl font-semibold tracking-tight sm:text-5xl">Agenda con pago o sin pago.</h2>
              </div>
              <p className="max-w-sm text-muted">Activa una, dos o las tres opciones. Tu cliente elige entre las que ofrezcas.</p>
            </Reveal>
            <div className="mt-10 grid gap-4 md:grid-cols-3">
              {payModes.map((m, i) => (
                <Reveal key={m.title} delay={i * 0.07}>
                  <div className="card h-full p-6">
                    <m.icon className="size-5" />
                    <h3 className="mt-8 text-lg font-semibold">{m.title}</h3>
                    <p className="mt-1.5 text-sm text-muted">{m.text}</p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* Entregas */}
        <section id="entregas" className="scroll-mt-24 px-3 py-24 sm:px-5">
          <div className="mx-auto max-w-6xl overflow-hidden rounded-[36px] bg-ink px-6 py-16 text-paper sm:px-12 sm:py-20">
            <div className="grid gap-12 lg:grid-cols-2 lg:items-center">
              <Reveal>
                <p className="font-mono text-[11px] tracking-[0.18em] text-paper/50 uppercase">Entregas</p>
                <h2 className="mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">
                  Galerías privadas,
                  <br />
                  <span className="text-paper/40">tan cuidadas como tu trabajo.</span>
                </h2>
                <p className="mt-6 max-w-md text-paper/60">
                  Arrastra tus archivos, se suben directo a la nube y tu cliente recibe un link con un visor moderno para ver,
                  compartir y descargar.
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

        {/* Precios */}
        <section id="precios" className="scroll-mt-24 border-y border-line bg-mist/60 py-24">
          <div className="mx-auto max-w-6xl px-5">
            <Reveal className="mb-10 flex flex-col justify-between gap-6 md:flex-row md:items-end">
              <div>
                <p className="eyebrow">Precios</p>
                <h2 className="mt-3 max-w-lg text-4xl font-semibold tracking-tight sm:text-5xl">Un precio claro. Todo incluido.</h2>
              </div>
              <p className="max-w-sm text-muted">Agenda, cobros, contratos y galerías en un solo lugar. Cambia o cancela cuando quieras.</p>
            </Reveal>
            <Reveal delay={0.05}>
              <PricingPlans />
            </Reveal>
          </div>
        </section>

        {/* FAQ */}
        <section className="pb-24">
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
                    <span className="grid size-8 shrink-0 place-items-center rounded-full border border-line transition-transform duration-300 group-open:rotate-45">+</span>
                  </summary>
                  <p className="mt-3 max-w-lg text-muted">{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="px-3 pb-24 sm:px-5">
          <Reveal className="mx-auto max-w-6xl">
            <div className="flex flex-col items-start justify-between gap-8 rounded-[36px] bg-ink p-8 text-paper sm:p-12 lg:flex-row lg:items-center">
              <div>
                <CalendarCheck className="size-6" />
                <h2 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">Reclama tu link.</h2>
                <p className="mt-2 text-paper/60">Antes de que alguien más use tu nombre.</p>
              </div>
              <ClaimHandle dark />
            </div>
          </Reveal>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-10 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
          <Logo />
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            <Link href="/registro" className="hover:text-ink">Crear cuenta</Link>
            <Link href="/entrar" className="hover:text-ink">Entrar</Link>
          </div>
          <p>
            © {new Date().getFullYear()} {platform.name}
          </p>
        </div>
      </footer>
    </>
  )
}
