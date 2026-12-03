import Link from 'next/link'
import {
  ArrowRight,
  Bell,
  CalendarDays,
  Check,
  FileSignature,
  HandCoins,
  Images,
  Link2,
  Lock,
  MessageCircle,
  PiggyBank,
  Smartphone,
  Star,
  Users,
  Wallet,
  X,
} from 'lucide-react'
import { ClaimHandle } from '@/components/ClaimHandle'
import { HeroVisual } from '@/components/HeroVisual'
import { PricingPlans } from '@/components/PricingPlans'
import { Logo } from '@/components/Logo'
import { Reveal } from '@/components/Reveal'
import { SiteHeader } from '@/components/SiteHeader'
import { platform } from '@/lib/model'

const pains = [
  { q: '¿Quién me falta por pagar?', a: 'Anticipos en la libreta, transferencias en el banco y saldos en tu memoria.' },
  { q: '¿Otra vez mando los precios?', a: 'El mismo mensaje con paquetes y fechas, cliente por cliente, todos los días.' },
  { q: '¿Cuánto me quedó de verdad?', a: 'Entre renta, asistente y gasolina, el número real nunca está claro.' },
]

const beforeAfter: [string, string][] = [
  ['Apuntas abonos en una libreta o en notas del celular.', 'Cada abono queda registrado y ves al instante quién te debe.'],
  ['Copias y pegas tu lista de precios en cada chat.', 'Mandas una cotización bonita por WhatsApp en un toque.'],
  ['Persigues saldos con mensajes incómodos.', 'Recordatorios automáticos y un link para que paguen en línea.'],
  ['Revisas tres apps para no empalmar sesiones.', 'Tu agenda solo ofrece horarios libres y se sincroniza con Google Calendar.'],
  ['Entregas por Drive o WeTransfer que caducan.', 'Galería privada con tu marca, favoritas y descarga en .zip.'],
]

const bookingPoints = [
  { b: 'Paquetes con foto y precio', t: 'agrupados por tipo: bodas, XV años, retratos, video.' },
  { b: 'Solo horarios libres', t: 'calculados con la duración de cada paquete y tu tiempo entre sesiones.' },
  { b: 'Con pago o sin pago', t: 'anticipo, pago total o solo apartar. Tú decides qué ofrecer.' },
  { b: 'Aviso al celular', t: 'en cuanto alguien reserva, paga o firma su contrato.' },
  { b: 'Links para wedding planners', t: 'cada uno con su comisión ya incluida en el precio.' },
]

const features = [
  { icon: CalendarDays, title: 'Agenda sin empalmes', text: 'Horario, días libres y descanso entre sesiones.' },
  { icon: Wallet, title: 'Cobros en línea', text: 'Tarjeta y OXXO con tu propia cuenta de Stripe.' },
  { icon: HandCoins, title: 'Abonos y saldos', text: 'Registra pagos parciales y ve quién te debe.' },
  { icon: FileSignature, title: 'Contratos', text: 'Tu cliente los firma desde su celular.' },
  { icon: Images, title: 'Galerías privadas', text: 'Favoritas, descargas, PIN y venta de fotos extra.' },
  { icon: Lock, title: 'Bloqueo hasta liquidar', text: 'Marca de agua y sin descargas mientras haya saldo.' },
  { icon: PiggyBank, title: 'Ganancia real', text: 'Gastos por sesión y reparto entre socios.' },
  { icon: MessageCircle, title: 'WhatsApp', text: 'Cotizaciones y recordatorios listos para enviar.' },
  { icon: Star, title: 'Reseñas y portafolio', text: 'Tu tarjeta digital muestra tu trabajo y opiniones.' },
  { icon: Bell, title: 'Avisos al celular', text: 'Reservas, pagos y firmas en tiempo real.' },
  { icon: Smartphone, title: 'Celular y compu', text: 'Se instala como app. Modo claro y oscuro.' },
  { icon: Users, title: 'Personal o estudio', text: 'Tu link con tu nombre o con tu marca.' },
]

const faqs: [string, string][] = [
  ['¿Ya puedo usarla?', 'Sí. Creas tu cuenta en un minuto, eliges tu link y empiezas a recibir reservas hoy mismo.'],
  ['¿Tengo que dar mi tarjeta?', 'No. La prueba de 14 días no pide tarjeta y, si no contratas, pasas al plan Gratis sin perder tu página.'],
  ['¿El precio de fundador es para siempre?', 'Sí. Mientras mantengas tu suscripción activa conservas $99 al mes, aunque el precio suba después.'],
  ['¿Puedo pagar por año?', 'Sí. El plan anual cuesta $990: pagas 10 meses y usas 12.'],
  ['¿Los precios son en pesos?', 'Sí, todos los precios son en pesos mexicanos (MXN).'],
  ['¿Funciona en el celular?', 'Sí. Funciona en cualquier navegador y la puedes instalar en tu pantalla de inicio como una app.'],
  ['¿Funciona sin internet?', 'Necesitas conexión para guardar cambios y que tus clientes reserven, igual que con WhatsApp.'],
  ['¿Quién ve la información de mis clientes?', 'Solo tú. Tus clientes ven únicamente su reserva, su contrato y su galería.'],
  ['¿Sirve si trabajo solo?', 'Claro. Puedes usar tu nombre personal o el de tu estudio, y repartir ganancias si tienes socios.'],
  ['¿Mis clientes pueden apartar fecha solos?', 'Sí. Comparten tu link, eligen paquete, fecha y hora libre, y pagan si lo activaste.'],
  ['¿Cómo funcionan los contratos?', 'Usas nuestra plantilla o la tuya. Se llena sola con los datos de la reserva y tu cliente firma con el dedo.'],
  ['¿Se conecta con Google Calendar?', 'Sí. Desde tu perfil copias un link y tus sesiones aparecen en Google Calendar, Apple o Outlook.'],
  ['¿Cómo cobro en línea?', 'Conectas tu propia cuenta de Stripe y el dinero llega directo a ti. Sesiones no cobra comisión por venta.'],
  ['¿Dónde se guardan mis fotos?', 'En almacenamiento en la nube. Tu plan incluye de 5 GB (Gratis) hasta 1 TB (Estudio).'],
]

export function Home() {
  return (
    <>
      <SiteHeader />
      <main>
        {/* 1. Hero */}
        <section className="relative overflow-hidden pt-32 pb-20 sm:pt-40">
          <div className="mx-auto grid max-w-6xl items-center gap-14 px-5 lg:grid-cols-[1.1fr_1fr]">
            <div className="min-w-0">
              <Reveal>
                <span className="chip bg-paper">14 días gratis · sin tarjeta</span>
              </Reveal>
              <Reveal delay={0.05}>
                <h1 className="mt-6 text-[clamp(2.6rem,6.5vw,5rem)] leading-[0.95] font-semibold tracking-[-0.045em]">
                  Tu estudio,
                  <br />
                  <span className="text-subtle">por fin en orden.</span>
                </h1>
              </Reveal>
              <Reveal delay={0.1}>
                <p className="mt-6 max-w-md text-lg leading-relaxed text-muted">
                  Reservas sin empalmes, anticipos y abonos, cobros en línea, contratos firmados desde el celular y galerías
                  para entregar. Todo con tu link: {platform.domain}/tu-nombre.
                </p>
              </Reveal>
              <Reveal delay={0.15}>
                <div className="mt-9">
                  <ClaimHandle />
                  <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 pl-5 text-sm">
                    <a href="#funciones" className="inline-flex items-center gap-1.5 font-medium underline-offset-4 hover:underline">
                      Ver todo lo que incluye <ArrowRight className="size-3.5" />
                    </a>
                    <span className="text-muted">Para fotógrafos y videógrafos</span>
                  </div>
                </div>
              </Reveal>
            </div>
            <div className="relative min-w-0">
              <HeroVisual />
            </div>
          </div>
        </section>

        {/* 2. ¿Te pasa? */}
        <section className="border-t border-line py-24">
          <div className="mx-auto max-w-6xl px-5">
            <Reveal>
              <p className="eyebrow">¿Te pasa?</p>
              <h2 className="mt-3 max-w-xl text-4xl font-semibold tracking-tight sm:text-5xl">Lo que nadie te enseñó en la escuela de foto.</h2>
            </Reveal>
            <div className="mt-10 grid gap-4 md:grid-cols-3">
              {pains.map((p, i) => (
                <Reveal key={p.q} delay={i * 0.07}>
                  <div className="card h-full p-7">
                    <span className="font-serif text-5xl leading-none text-subtle">“</span>
                    <h3 className="mt-2 text-xl font-semibold tracking-tight">{p.q}</h3>
                    <p className="mt-2 text-muted">{p.a}</p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* 3. Antes / después */}
        <section className="border-y border-line bg-mist/60 py-24">
          <div className="mx-auto max-w-6xl px-5">
            <Reveal>
              <p className="eyebrow">Antes y después</p>
              <h2 className="mt-3 max-w-xl text-4xl font-semibold tracking-tight sm:text-5xl">Menos chats. Más sesiones.</h2>
            </Reveal>
            <div className="mt-10 grid gap-4 md:grid-cols-2">
              <Reveal>
                <div className="card h-full p-7">
                  <p className="text-sm font-semibold text-muted">Antes</p>
                  <ul className="mt-5 space-y-4">
                    {beforeAfter.map(([b]) => (
                      <li key={b} className="flex gap-3 text-muted">
                        <X className="mt-0.5 size-4 shrink-0 text-subtle" /> {b}
                      </li>
                    ))}
                  </ul>
                </div>
              </Reveal>
              <Reveal delay={0.08}>
                <div className="h-full rounded-3xl bg-ink p-7 text-paper">
                  <p className="text-sm font-semibold text-paper/60">Con {platform.name}</p>
                  <ul className="mt-5 space-y-4">
                    {beforeAfter.map(([b, a]) => (
                      <li key={b} className="flex gap-3">
                        <Check className="mt-0.5 size-4 shrink-0" /> {a}
                      </li>
                    ))}
                  </ul>
                </div>
              </Reveal>
            </div>
          </div>
        </section>

        {/* 4. Reservas */}
        <section id="reservas" className="scroll-mt-24 py-24">
          <div className="mx-auto grid max-w-6xl items-center gap-14 px-5 lg:grid-cols-2">
            <Reveal>
              <p className="eyebrow">Reservas</p>
              <h2 className="mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">Tus clientes apartan fecha solos.</h2>
              <p className="mt-4 max-w-md text-muted">Tu página queda lista en cinco minutos. La pones en tu bio de Instagram y dejas de contestar “¿qué fechas tienes?”.</p>
              <ul className="mt-8 space-y-3">
                {bookingPoints.map((p) => (
                  <li key={p.b} className="flex gap-3">
                    <Check className="mt-1 size-4 shrink-0" />
                    <span>
                      <b className="font-semibold">{p.b}</b> <span className="text-muted">— {p.t}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </Reveal>
            <Reveal delay={0.1}>
              <div className="mx-auto w-full max-w-sm rounded-[32px] border border-line bg-paper p-5 shadow-[0_40px_90px_-40px_rgba(0,0,0,0.35)]">
                <div className="flex items-center gap-2 rounded-full bg-mist px-4 py-2 font-mono text-xs text-muted">
                  <Link2 className="size-3.5" /> {platform.domain}/tu-estudio
                </div>
                <div className="mt-5 rounded-3xl bg-ink p-5 text-paper">
                  <p className="font-mono text-[10px] tracking-[0.2em] text-paper/50 uppercase">Nueva reserva</p>
                  <p className="mt-2 text-xl font-semibold tracking-tight">Ana Torres</p>
                  <p className="text-sm text-paper/60">Boda · Paquete Completo</p>
                  <div className="mt-5 grid grid-cols-2 gap-2 text-sm">
                    <div className="rounded-2xl bg-paper/10 p-3">
                      <p className="text-[11px] text-paper/50">Fecha</p>
                      <p className="font-medium">Sáb 14 · 5:00 pm</p>
                    </div>
                    <div className="rounded-2xl bg-paper/10 p-3">
                      <p className="text-[11px] text-paper/50">Anticipo</p>
                      <p className="font-medium">$4,500 pagado</p>
                    </div>
                  </div>
                </div>
                <div className="mt-3 flex gap-2">
                  <span className="btn-primary h-11 flex-1">Ver reserva</span>
                  <span className="btn h-11 flex-1 border border-line">
                    <MessageCircle className="size-4" /> WhatsApp
                  </span>
                </div>
              </div>
            </Reveal>
          </div>
        </section>

        {/* 5. Así de fácil */}
        <section className="border-y border-line bg-mist/60 py-24">
          <div className="mx-auto max-w-6xl px-5">
            <Reveal>
              <p className="eyebrow">Así de fácil</p>
              <h2 className="mt-3 max-w-xl text-4xl font-semibold tracking-tight sm:text-5xl">Tres pasos y listo.</h2>
            </Reveal>
            <div className="mt-10 grid gap-4 md:grid-cols-3">
              {[
                ['Comparte tu link', 'En tu bio, en tus historias o por WhatsApp. Con tu nombre o el de tu marca.'],
                ['Tu cliente reserva', 'Elige paquete y horario libre, paga su anticipo y firma su contrato.'],
                ['Tú solo fotografías', 'Te llegan los avisos, cobras el saldo y entregas su galería con un link.'],
              ].map(([t, d], i) => (
                <Reveal key={t} delay={i * 0.07}>
                  <div className="card h-full p-7">
                    <span className="grid size-10 place-items-center rounded-full bg-ink font-mono text-sm text-paper">{i + 1}</span>
                    <h3 className="mt-8 text-xl font-semibold tracking-tight">{t}</h3>
                    <p className="mt-2 text-muted">{d}</p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* 6. Funciones */}
        <section id="funciones" className="scroll-mt-24 py-24">
          <div className="mx-auto max-w-6xl px-5">
            <Reveal className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
              <div>
                <p className="eyebrow">Funciones</p>
                <h2 className="mt-3 max-w-lg text-4xl font-semibold tracking-tight sm:text-5xl">Todo tu negocio en una app.</h2>
              </div>
              <p className="max-w-sm text-muted">Sin pagar cinco herramientas distintas ni perder tiempo copiando datos de una a otra.</p>
            </Reveal>
            <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {features.map((f, i) => (
                <Reveal key={f.title} delay={(i % 4) * 0.05}>
                  <div className="group card h-full p-6 transition-colors duration-500 hover:bg-ink hover:text-paper">
                    <f.icon className="size-5" />
                    <h3 className="mt-8 font-semibold">{f.title}</h3>
                    <p className="mt-1.5 text-sm text-muted group-hover:text-paper/60">{f.text}</p>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* 7. Galerías */}
        <section className="px-3 pb-24 sm:px-5">
          <div className="mx-auto max-w-6xl overflow-hidden rounded-[36px] bg-ink px-6 py-16 text-paper sm:px-12 sm:py-20">
            <Reveal>
              <p className="font-mono text-[11px] tracking-[0.18em] text-paper/50 uppercase">Entregas</p>
              <h2 className="mt-3 max-w-2xl text-4xl font-semibold tracking-tight sm:text-5xl">
                Galerías que se sienten
                <span className="text-paper/40"> tan bien como tus fotos.</span>
              </h2>
              <p className="mt-6 max-w-xl text-paper/60">
                Tu cliente abre su link, elige favoritas con un corazón y descarga en alta. Si aún te debe, ve sus fotos con marca de
                agua hasta que liquide. Y si elige más de las incluidas, paga las extra ahí mismo.
              </p>
            </Reveal>
          </div>
        </section>

        {/* 8. Precio */}
        <section id="precios" className="scroll-mt-24 border-y border-line bg-mist/60 py-24">
          <div className="mx-auto max-w-6xl px-5">
            <Reveal className="mb-10 flex flex-col justify-between gap-6 md:flex-row md:items-end">
              <div>
                <p className="eyebrow">Precio de fundador</p>
                <h2 className="mt-3 max-w-lg text-4xl font-semibold tracking-tight sm:text-5xl">Más espacio. Mismo precio.</h2>
              </div>
              <p className="max-w-sm text-muted">
                Los primeros 50 estudios congelan $99 al mes para siempre, con 150 GB de galerías. Cancela cuando quieras.
              </p>
            </Reveal>
            <Reveal delay={0.05}>
              <PricingPlans />
            </Reveal>
          </div>
        </section>

        {/* 9. Preguntas */}
        <section id="preguntas" className="scroll-mt-24 py-24">
          <div className="mx-auto grid max-w-6xl gap-10 px-5 lg:grid-cols-[1fr_1.4fr]">
            <Reveal>
              <p className="eyebrow">Preguntas</p>
              <h2 className="mt-3 text-4xl font-semibold tracking-tight">Lo que suelen preguntar.</h2>
            </Reveal>
            <div>
              <div className="divide-y divide-line border-y border-line">
                {faqs.slice(0, 7).map(([q, a]) => (
                  <Faq key={q} q={q} a={a} />
                ))}
              </div>
              <details className="group/more">
                <summary className="mt-6 inline-flex cursor-pointer list-none items-center gap-2 rounded-full border border-line px-5 py-2.5 text-sm font-medium transition hover:border-ink group-open/more:hidden">
                  Ver más preguntas
                </summary>
                <div className="divide-y divide-line border-b border-line">
                  {faqs.slice(7).map(([q, a]) => (
                    <Faq key={q} q={q} a={a} />
                  ))}
                </div>
              </details>
            </div>
          </div>
        </section>

        {/* 10. Cierre */}
        <section className="px-3 pb-24 sm:px-5">
          <Reveal className="mx-auto max-w-6xl">
            <div className="grid gap-10 rounded-[36px] bg-ink p-6 text-paper sm:p-12 lg:grid-cols-[1.2fr_1fr] lg:items-center [&>*]:min-w-0">
              <div>
                <h2 className="text-3xl font-semibold tracking-tight sm:text-5xl">Pruébalo 14 días gratis.</h2>
                <p className="mt-3 max-w-md text-paper/60">Crea tu cuenta, sube tus paquetes y comparte tu link hoy. En una semana vas a ver quién te debe sin abrir la libreta.</p>
                <ul className="mt-6 space-y-2 text-sm">
                  {['Sin tarjeta y sin compromiso', 'En el celular y en la computadora', 'Tu información y la de tus clientes, privada'].map((t) => (
                    <li key={t} className="flex items-center gap-2">
                      <Check className="size-4" /> {t}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="space-y-3">
                <ClaimHandle dark />
                <Link href="/entrar" className="block pl-5 text-sm text-paper/60 underline-offset-4 hover:text-paper hover:underline">
                  Ya tengo cuenta
                </Link>
              </div>
            </div>
          </Reveal>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-10 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <Logo />
            <span className="hidden text-subtle sm:inline">Hecho en México para fotógrafos y videógrafos</span>
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            <a href="#precios" className="hover:text-ink">Precios</a>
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

function Faq({ q, a }: { q: string; a: string }) {
  return (
    <details className="group py-5">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[17px] font-medium">
        {q}
        <span className="grid size-8 shrink-0 place-items-center rounded-full border border-line transition-transform duration-300 group-open:rotate-45">+</span>
      </summary>
      <p className="mt-3 max-w-lg text-muted">{a}</p>
    </details>
  )
}
