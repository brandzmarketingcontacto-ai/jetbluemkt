# Focuss — versión Node.js

El mismo backend que `api/` (PHP), reescrito en Node.js. Usa **la misma base de datos MySQL**, las mismas tablas,
las mismas contraseñas (bcrypt), el mismo cifrado de claves (Stripe, correos) y las mismas llaves de avisos.
Puedes pasar de PHP a Node (o regresar) sin perder nada: solo cambia qué servidor atiende el dominio.

```
node/
├── server.js          Servidor HTTP: /api/* + la app web (carpeta public/)
├── lib/               core, data, storage (iDrive e2), payments, charges, billing, push, mail, auth
├── routes/            public.js (tarjeta, reservas, galerías, cobros, cron) · admin.js (panel y super admin)
├── scripts/build-web.sh   Compila ../web y lo copia a public/
├── config.sample.json     Copia a config.json y llénalo (config.json NO se sube a git)
└── package.json       Dependencias: mysql2, bcryptjs. Node 18 o más nuevo.
```

## Correr

```bash
cd node
npm install
npm run build:web          # genera public/ (la app web)
cp config.sample.json config.json   # y llena los datos
npm start                  # puerto: variable PORT (por defecto 3000)
```

Abre `/api/health`: debe decir `"ok": true` con `"node": "v…"`.

## Configuración

Tres formas (la primera que exista gana):

1. Variable de entorno `FOCUSS_CONFIG` con todo el JSON de `config.json`.
2. Archivo `config.json` junto a `server.js` (o la ruta en `FOCUSS_CONFIG_FILE`).
3. Variables sueltas, útiles en paneles que solo permiten variables de entorno:
   `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASS`, `APP_URL`, `APP_SECRET`,
   `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_KEY`, `S3_SECRET`,
   `SUPERADMIN_USER`, `SUPERADMIN_EMAIL`, `SUPERADMIN_PASSWORD`, `SUPERADMIN_OLD_EMAILS` (separados por coma).

Las claves son las mismas que `api/config.php`: `db`, `app_url`, `app_secret`, `s3`, `mail`, `superadmin`, `demo_payments`.
**`app_secret` debe ser idéntico al de la versión PHP** si ya tienes datos: con él se descifran las claves de Stripe
y las contraseñas de los correos, y se firman los links.

Los correos de la plataforma (notificaciones@ y cotizaciones@) se siguen configurando en el panel del super admin.
Sin SMTP, intenta usar `sendmail` del servidor.

## Hostinger (Node.js Web App)

1. hPanel → Sitios web → **Agregar sitio → Node.js App** (disponible en planes Business y Cloud; revisa que tu plan lo tenga).
2. Origen: GitHub (este repositorio) o subir un .zip de la carpeta `node/` ya con `public/` adentro.
3. Ajustes:
   - Directorio raíz: `sesiones-php/node`
   - Comando de build: `npm install` (o `npm install && npm run build:web` si `public/` no viene incluido)
   - Archivo de inicio: `server.js` · comando: `npm start`
   - Versión de Node: 20 o 22
4. Variables de entorno: `FOCUSS_CONFIG` con el JSON completo, o las variables sueltas de arriba.
5. Dominio: apunta `focuss.online` a la app Node. **Mientras el dominio apunte a la app Node, la carpeta `public_html` (PHP) deja de usarse.**
6. Cron de recordatorios: igual que en PHP (`curl -s "https://focuss.online/api/cron?key=…"`, la clave sale en el panel Super).

## Qué cambia respecto a PHP

- Las sesiones de inicio de sesión se guardan en la tabla `node_sessions` (se crea sola). Al cambiar de PHP a Node,
  los usuarios tienen que volver a entrar una vez.
- `/api/health` dice `"node"` en lugar de `"php"`, y `mail: "sendmail"` en lugar de `"mail()"`.
- Todo lo demás (rutas, respuestas, correos, pagos, webhooks) es igual; se probó comparando las respuestas de las dos versiones.
