<?php
/**
 * Configuración de Sesiones (sesiones.site).
 * Copia este archivo como config.php y completa los datos.
 * config.php nunca se sirve al navegador: todas las rutas /api/* pasan por index.php.
 */
return [
    'app_url' => 'https://sesiones.site',
    // Cadena larga y aleatoria para firmar enlaces de archivos.
    'app_secret' => 'CAMBIA-ESTO-POR-UNA-CADENA-LARGA-Y-ALEATORIA',

    'db' => [
        'host' => 'localhost',
        'port' => 3306,
        'name' => 'u731277802_bd',
        'user' => 'u731277802_bd1234',
        'pass' => 'ESCRIBE_AQUI_LA_CONTRASEÑA',
    ],

    // iDrive e2 / cualquier bucket compatible con S3. Si 'bucket' está vacío, los archivos
    // se guardan en la carpeta storage/ del hosting (solo para pruebas).
    's3' => [
        'bucket' => 'fotoss',
        'region' => 'us-west-4',
        'endpoint' => 'https://s3.us-west-4.idrivee2.com',
        'key' => '',
        'secret' => '',
    ],

    // Super admin: entra en /entrar con este usuario (o el correo) y contraseña.
    'superadmin' => [
        'user' => 'admin',
        'email' => 'admin@sesiones.site',
        'password' => '',
    ],
];
