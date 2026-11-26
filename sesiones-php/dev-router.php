<?php
// Solo para pruebas locales con `php -S`: imita el .htaccess de Hostinger.
$root = __DIR__ . '/dist/public_html';
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
if (str_starts_with($path, '/api/') || $path === '/api') { require $root . '/api/index.php'; return; }
if ($path !== '/' && is_file($root . $path)) return false;
readfile($root . '/index.html');
