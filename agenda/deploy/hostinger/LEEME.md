# Publicar Sesiones en Hostinger (Business Web Hosting)

La app es **Node.js (Next.js)**. En Hostinger se publica como **app Node.js**,
no copiando archivos sueltos a `public_html` (así solo verías 404 o una página en blanco).

## 1. Base de datos (ya creada)

- Base: `u731277802_bd`
- Usuario: `u731277802_bd1234`
- Las tablas se crean solas al primer arranque. Si prefieres crearlas a mano:
  phpMyAdmin → base `u731277802_bd` → Importar → `schema.sql`.

## 2. Contraseña

Abre `.env.production` (incluido en el .zip) y cambia
`MYSQL_PASSWORD=ESCRIBE_AQUI_LA_CONTRASEÑA` por la contraseña real de la base.
Recomendado: antes cámbiala en hPanel por una larga y aleatoria.

## 3. Crear la app Node.js

hPanel → **Sitios web** → **Agregar sitio web** → **Node.js** (o *Node.js Web App*):

| Campo | Valor |
| --- | --- |
| Dominio | `sesiones.site` |
| Origen | **Subir archivos** → `sesiones-hostinger.zip` (o conectar GitHub) |
| Versión de Node | 22 (mínimo 20) |
| Comando de instalación | `npm install` |
| Comando de build | `npm run build` |
| Comando de inicio | `npm start` |

Si el panel pide variables de entorno, puedes copiarlas de `.env.production`
(las del panel tienen prioridad).

## 4. Verificar

Abre `https://sesiones.site/api/health`. Debe responder:

```json
{ "ok": true, "database": { "kind": "mysql", ... }, "storage": { ... } }
```

- `database.error` con *ECONNREFUSED* o *ENOTFOUND* → en `MYSQL_HOST` pon el host que muestra
  hPanel → Bases de datos (en lugar de `localhost`).
- *Access denied* → contraseña o usuario incorrectos.

## 5. Evitar 404

- Si el dominio tenía un sitio anterior, borra `index.html` / `index.php` viejos de `public_html`.
- `.htaccess` (en esta carpeta) solo fuerza HTTPS y quita `www`. Si lo usas, ponlo en
  `public_html` y **no** agregues reglas que redirijan todo a `index.html`/`index.php`.
- Rutas que debe resolver la app: `/`, `/registro`, `/entrar`, `/admin`, `/<link-del-fotógrafo>`,
  `/g/<código>`, `/api/...`.

## 6. Super admin

- Entra en `https://sesiones.site/entrar` con usuario **`admin`** y la contraseña de `SUPERADMIN_PASSWORD`.
- La cuenta se crea sola en el primer ingreso. Tiene su panel normal (Agenda, Entregas, Perfil)
  y la pestaña **Super**: ver todos los usuarios, **crear cuentas**, generar contraseñas nuevas y
  activar/desactivar cuentas.
- Para cambiar su contraseña, edita `SUPERADMIN_PASSWORD` y reinicia la app.

## 7. Archivos (iDrive e2)

Llena las variables `S3_*` en `.env.production` (ver README principal) y configura el CORS del bucket
con `https://sesiones.site`. Sin ellas, los archivos se guardan en la carpeta `.data` del hosting:
sirve para probar, pero se pueden perder al volver a desplegar.
