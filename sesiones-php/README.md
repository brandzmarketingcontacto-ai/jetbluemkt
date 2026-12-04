# Focuss (focuss.online) — versión HTML + PHP para Hostinger

Misma app (tarjeta digital, reservas con o sin pago, entregas con galería, panel y super admin),
lista para **subir a `public_html`** en un hosting PHP + MySQL.

```
sesiones-php/
├── web/        Frontend (React → se compila a HTML/CSS/JS estático)
├── api/        Backend PHP 8 + MySQL + iDrive e2 (firma S3 en PHP puro, sin librerías)
├── hosting/    .htaccess
├── node/       El mismo backend en Node.js (misma base de datos) — ver node/README.md
└── build.sh    Genera dist/public_html (lo que se sube)
```

> ¿Node.js en lugar de PHP? La carpeta `node/` es el mismo backend en Node, con la misma base de datos MySQL.
> Puedes cambiar entre las dos versiones sin perder datos. Instrucciones en [`node/README.md`](node/README.md).

## Subir a Hostinger

1. Descomprime `sesiones-public_html.zip` **dentro de `public_html`** (Administrador de archivos → Subir → Extraer).
   Debe quedar `public_html/index.html`, `public_html/.htaccess`, `public_html/api/…`, `public_html/assets/…`.
2. Borra cualquier `index.php` / `default.php` viejo que tuviera `public_html`.
3. Abre `https://focuss.online/instalar.php` una vez: crea los `.htaccess` (archivos ocultos que algunos
   administradores de archivos no extraen), prueba MySQL y se borra solo.
4. Abre `https://focuss.online/api/health` → debe decir `"ok": true`.
   - Error de base de datos → en `api/config.php` cambia `db.host` por el host que muestra hPanel → Bases de datos.
5. Entra en `https://focuss.online/entrar` con el usuario `admin` (super admin).

Las tablas de MySQL se crean solas en la primera petición.

## Después de instalar

- **Cron (recordatorios):** Super admin → "Recordatorios automáticos" → copiar el comando →
  hPanel → Avanzado → Cron Jobs → cada hora. Envía recordatorios un día antes y avisos de saldos vencidos.
- **Correo:** crear `notificaciones@focuss.online` y `cotizaciones@focuss.online` en hPanel → Correos y llenarlas en
  Super admin → "Correos de la plataforma" (SMTP, contraseña cifrada en la base de datos). `config.php` → `mail` queda como respaldo.
- **Cotizar:** la cotización se manda por WhatsApp, se descarga en PDF (jsPDF, en el navegador) o se envía por correo
  desde `cotizaciones@` con el PDF adjunto y Reply-To del fotógrafo (máx. 40 al día por fotógrafo).
- **Pagos sin Stripe:** Perfil → Pagos → "Pagos sin Stripe" (CLABE, tarjeta para depósito en OXXO, WhatsApp). El cliente
  aparta con anticipo y ve cómo pagar en la confirmación, el link de saldo, los links de cobro y la galería bloqueada.
- **Links cortos:** cada galería tiene `/g/{7 caracteres}` (tabla `short_links`); el link largo sigue funcionando.
- **Stripe:** cada fotógrafo pone su clave secreta en Perfil → Pagos (se guarda cifrada con `app_secret`).
- **Links de cobro:** pestaña Cobros; página pública `/p/{token}` (Stripe del fotógrafo y/o su CLABE). Los pagos se suman a la reserva y a Finanzas.
- **Suscripciones de la plataforma:** Super admin → "Cobro de suscripciones" (clave de Stripe de Focuss + secreto del webhook
  `https://focuss.online/api/stripe/webhook`). Los fotógrafos pagan en `/admin/plan`; el cron también revisa renovaciones.
  Para pruebas locales, `stripe_base` en `config.php` apunta a un Stripe falso.
- **Calendario:** Perfil → Calendario genera un feed iCal privado (`/api/ical/{usuario}/{token}.ics`).
- **Avisos al celular:** Web Push (PWA); las llaves VAPID se generan solas en la base de datos.

## Rutas y .htaccess

- `/api/*` → `api/index.php`
- Archivos que existen (`/assets/…`, `/icon.svg`) → se sirven directo
- Todo lo demás (`/tu-link`, `/admin`, `/g/…`, `/registro`) → `index.html`
- `api/config.php`, `api/lib/` y `storage/` no son accesibles desde el navegador.

## Desarrollo

```bash
cp api/config.sample.php api/config.php   # y llena los datos
./build.sh
php -S 127.0.0.1:8080 -t dist/public_html dev-router.php
```

Requisitos del hosting: PHP 8.1+ con `pdo_mysql`, `curl` y `mbstring` (Hostinger los trae).
Stripe: pendiente; las reservas con pago usan un checkout de demostración.
