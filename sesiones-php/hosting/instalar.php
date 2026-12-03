<?php
/**
 * Instalador de Sesiones para Hostinger.
 * Abre https://sesiones.site/instalar.php UNA vez después de subir los archivos.
 * Crea los .htaccess (archivos ocultos que algunos administradores de archivos no extraen),
 * revisa la conexión y se borra solo.
 */
declare(strict_types=1);
header('Content-Type: text/html; charset=utf-8');

$root = __DIR__;
$files = [
    '.htaccess' => <<<'HT'
# Sesiones — sesiones.site (generado por instalar.php)
Options -Indexes
DirectoryIndex index.html

RewriteEngine On
RewriteBase /

RewriteRule ^storage/ - [F,L]
RewriteRule ^api(/.*)?$ api/index.php [L,QSA]

RewriteCond %{REQUEST_FILENAME} -f [OR]
RewriteCond %{REQUEST_FILENAME} -d
RewriteRule ^ - [L]

RewriteRule ^ index.html [L]

<IfModule mod_headers.c>
  <FilesMatch "\.(js|css|woff2)$">
    Header set Cache-Control "public, max-age=31536000, immutable"
  </FilesMatch>
  <FilesMatch "^(index\.html|sw\.js|manifest\.webmanifest)$">
    Header set Cache-Control "no-cache"
  </FilesMatch>
  Header always set X-Content-Type-Options "nosniff"
</IfModule>
HT,
    'api/.htaccess' => <<<'HT'
<IfModule mod_rewrite.c>
  RewriteEngine On
  RewriteRule ^index\.php$ - [L]
  RewriteRule ^ index.php [L,QSA]
</IfModule>
<FilesMatch "^(config|config\.sample)\.php$">
  Require all denied
</FilesMatch>
HT,
    'api/lib/.htaccess' => "Require all denied\n",
    'storage/.htaccess' => "Require all denied\n",
];

$log = [];
$ok = true;
foreach ($files as $rel => $content) {
    $path = "$root/$rel";
    @mkdir(dirname($path), 0755, true);
    if (@file_put_contents($path, $content) === false) {
        $ok = false;
        $log[] = ['✗', "No se pudo escribir $rel"];
    } else {
        $log[] = ['✓', "$rel listo"];
    }
}

foreach (['index.html', 'api/index.php', 'api/config.php'] as $need) {
    if (is_file("$root/$need")) $log[] = ['✓', "$need encontrado"];
    else {
        $ok = false;
        $log[] = ['✗', "Falta $need — sube todos los archivos del zip a public_html"];
    }
}

// Prueba de base de datos
if (is_file("$root/api/config.php")) {
    try {
        $c = (require "$root/api/config.php")['db'];
        new PDO(sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4', $c['host'], (int)($c['port'] ?? 3306), $c['name']), $c['user'], $c['pass']);
        $log[] = ['✓', 'Conexión a MySQL correcta'];
    } catch (Throwable $e) {
        $ok = false;
        $log[] = ['✗', 'MySQL: ' . $e->getMessage() . ' (revisa db.host / contraseña en api/config.php)'];
    }
}

if ($ok) @unlink(__FILE__);
?>
<!doctype html>
<html lang="es">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Instalar Sesiones</title>
<body style="font-family: system-ui, sans-serif; max-width: 560px; margin: 60px auto; padding: 0 20px; color: #0a0a0a">
  <h1 style="font-size: 28px; letter-spacing: -0.02em"><?= $ok ? 'Listo ✓' : 'Falta algo' ?></h1>
  <ul style="list-style: none; padding: 0; line-height: 2">
    <?php foreach ($log as [$icon, $msg]): ?>
      <li><strong style="color: <?= $icon === '✓' ? '#16a34a' : '#dc2626' ?>"><?= $icon ?></strong> <?= htmlspecialchars($msg) ?></li>
    <?php endforeach ?>
  </ul>
  <?php if ($ok): ?>
    <p>El instalador se borró solo. Ya puedes usar el sitio:</p>
    <p><a href="/api/health">Ver diagnóstico</a> · <a href="/entrar">Entrar</a> · <a href="/">Inicio</a></p>
  <?php else: ?>
    <p>Corrige lo marcado y vuelve a abrir esta página.</p>
  <?php endif ?>
</body>
</html>
