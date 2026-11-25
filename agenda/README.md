# Frame — Agenda y entregas para fotógrafos y videógrafos

App web full‑stack (Next.js 16 + React 19 + Tailwind v4 + Motion) para estudios de foto y video:

- **Reserva online** (`/reservar`): paquete → fecha/hora con disponibilidad real → datos → pago (anticipo o total).
- **Pagos** con Stripe Checkout (confirmación por redirección + webhook).
- **Panel del estudio** (`/admin`): agenda de sesiones, cobros, estados, y gestor de entregas.
- **Entregas**: subida directa del navegador al bucket externo (URLs firmadas), miniaturas WebP generadas en el navegador, un **link único por entrega** (`/g/<slug>`), PIN opcional, publicar/despublicar, permitir/bloquear descargas.
- **Galería del cliente**: grid masonry, filtros fotos/videos, preview de video al pasar el cursor, visor a pantalla completa con swipe, teclado, zoom y tira de miniaturas, compartir y descarga individual o `.zip` de la selección.

Diseño minimalista en blanco con contraste negro, responsive y con soporte de `prefers-reduced-motion`.

## Arranque rápido (modo demo)

```bash
cd agenda
npm install
npm run dev
```

Sin variables de entorno funciona en **modo demo**: archivos y datos en `./.data` y un checkout simulado.
Panel: `http://localhost:3000/admin` · contraseña `admin`.

## Producción

Copia `.env.example` a `.env.local` y completa:

| Variable | Uso |
| --- | --- |
| `APP_URL` | URL pública (redirecciones de pago) |
| `ADMIN_PASSWORD`, `APP_SECRET` | Acceso al panel y firma de cookies/URLs |
| `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | Bucket externo |
| `S3_ENDPOINT`, `S3_FORCE_PATH_STYLE` | Solo para proveedores no‑AWS (R2, B2, Wasabi, MinIO…) |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Pagos reales |

### Bucket externo

Todo vive en el bucket (no hace falta base de datos):

```
db/bookings/<fecha>/<id>.json    reservas
db/galleries/<id>.json           entregas
db/slugs/<slug>.json             índice link → entrega
deliverables/<galleryId>/...     archivos y miniaturas
```

El bucket debe ser **privado** y tener CORS para que el navegador suba y descargue con URLs firmadas:

```json
[
  {
    "AllowedOrigins": ["https://tu-dominio.com"],
    "AllowedMethods": ["GET", "PUT", "HEAD"],
    "AllowedHeaders": ["*"],
    "ExposeHeaders": ["ETag", "Content-Length"],
    "MaxAgeSeconds": 3600
  }
]
```

Ejemplo Cloudflare R2: `S3_ENDPOINT=https://<ACCOUNT_ID>.r2.cloudflarestorage.com`, `S3_REGION=auto`.

### Stripe

Crea un webhook a `https://tu-dominio.com/api/stripe/webhook` con los eventos
`checkout.session.completed` y `checkout.session.async_payment_succeeded`.

## Personalización

`src/lib/studio.ts`: nombre, contacto, moneda, zona horaria, servicios, paquetes y precios,
horario por día, fechas bloqueadas, % de anticipo, margen entre sesiones y anticipación mínima.

## Notas

- Un horario queda apartado `holdMinutes` (30 min) mientras el pago está pendiente.
- La "base de datos" en JSON sobre el bucket está pensada para un estudio (un admin). Para alto volumen o varios usuarios simultáneos, conviene migrar `src/lib/db.ts` a Postgres/SQLite.
- No se envían correos automáticos; puedes conectarlos en `confirmStripeSession` (`src/lib/payments.ts`).
