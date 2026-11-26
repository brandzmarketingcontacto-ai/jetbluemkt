# Sesiones — sesiones.site

Plataforma para **fotógrafos y videógrafos**: cada uno crea su cuenta y su **link de reservas**
(`sesiones.site/tu-nombre` o `sesiones.site/tu-marca`), sus clientes agendan —con o sin pago— y
reciben sus fotos y videos en una **galería privada** con link único.

Next.js 16 · React 19 · Tailwind v4 · Motion · Stripe · almacenamiento S3‑compatible (iDrive e2, R2, AWS…).

## Qué incluye

- **Registro** (`/registro`): nombre, tipo de perfil (**personal** o **marca/estudio**), link propio con verificación de disponibilidad.
- **Tarjeta digital** (`/<link>`): portada, foto de perfil, botón de WhatsApp, links, guardar contacto (.vcf), compartir, y debajo la reserva en 4 pasos con disponibilidad real según el horario de ese fotógrafo.
- **Pagos configurables por fotógrafo**: anticipo (%), pago total y/o **sin pago** (solo agenda). Si activa varias, el cliente elige.
- **Panel** (`/admin`):
  - *Agenda*: reservas, cobrado/por cobrar, registrar pagos, completar, cancelar, crear entrega.
  - *Entregas*: subida directa al bucket con URLs firmadas, miniaturas, portada, PIN, publicar, permitir descargas.
  - *Perfil*: link, nombre, bio, contacto, opciones de pago, moneda, servicios y paquetes, horario semanal y reglas.
- **Galería del cliente** (`/g/<código>`): mosaico, filtros, preview de video, visor con gestos/teclado/zoom, compartir, descarga individual o `.zip`.

Cada fotógrafo solo ve sus reservas y entregas.

- **Super admin** (`/admin/super`): entra con `SUPERADMIN_USER` / `SUPERADMIN_PASSWORD`, ve todas las
  cuentas y sus números, **crea cuentas**, genera contraseñas nuevas y activa/desactiva usuarios.
  También tiene su propio panel y link como cualquier fotógrafo.

## Arranque local (modo demo)

```bash
npm install
npm run dev
```

Sin variables de entorno: archivos en `./.data` y checkout simulado. Crea una cuenta en `/registro`.

## Producción en sesiones.site

Guía paso a paso para Hostinger: [`deploy/hostinger/LEEME.md`](deploy/hostinger/LEEME.md).
Diagnóstico en vivo: `GET /api/health`.

`.env.local` (ver `.env.example`):

| Variable | Valor |
| --- | --- |
| `APP_URL` | `https://sesiones.site` |
| `APP_SECRET` | cadena aleatoria larga |
| `SUPERADMIN_USER` / `SUPERADMIN_EMAIL` / `SUPERADMIN_PASSWORD` | acceso del super admin |
| `MYSQL_HOST` / `MYSQL_PORT` / `MYSQL_DATABASE` / `MYSQL_USER` / `MYSQL_PASSWORD` | base de datos MySQL (Hostinger). Sin ellas usa JSON en el bucket |
| `S3_BUCKET` / `S3_REGION` / `S3_ENDPOINT` | datos del bucket |
| `S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY` | access key del bucket |
| `S3_FORCE_PATH_STYLE` | `true` para iDrive e2 |
| `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` | pagos reales |

### iDrive e2

1. En el panel de e2: copia el **Endpoint** de la región del bucket (p. ej. `s3.us-west-1.idrivee2.com`) → `S3_ENDPOINT=https://…`, y usa esa región (p. ej. `us-west-1`) en `S3_REGION`.
2. Crea una **Access Key** con permiso de lectura/escritura solo para ese bucket.
3. Deja el bucket **privado** y agrega esta regla **CORS**:

```json
[
  {
    "AllowedOrigins": ["https://sesiones.site", "https://www.sesiones.site"],
    "AllowedMethods": ["GET", "PUT", "HEAD"],
    "AllowedHeaders": ["*"],
    "ExposeHeaders": ["ETag", "Content-Length"],
    "MaxAgeSeconds": 3600
  }
]
```

Estructura dentro del bucket:

```
db/users/…  db/handles/…  db/emails/…     cuentas y links
db/u/<userId>/bookings/<fecha>/…          reservas
db/u/<userId>/galleries/…                 entregas
db/slugs/…                                links de entrega
deliverables/<userId>/<galleryId>/…       archivos y miniaturas
```

### Stripe

Webhook a `https://sesiones.site/api/stripe/webhook` con `checkout.session.completed` y
`checkout.session.async_payment_succeeded`. Hoy los cobros entran a la cuenta Stripe de la plataforma;
para que cada fotógrafo reciba directo en su cuenta, el siguiente paso es **Stripe Connect**.

## Pendientes sugeridos

- Correos de confirmación y de "tu galería está lista".
- Stripe Connect (pagos directos a cada fotógrafo).
- Recuperar contraseña.
- Para mucho volumen, migrar `src/lib/db.ts` a Postgres.
