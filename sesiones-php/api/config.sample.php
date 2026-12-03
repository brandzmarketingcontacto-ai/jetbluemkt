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

    // Planes (opcional). Si no lo pones, se usan los planes por defecto de api/lib/data.php.
    // Precios en pesos, storageGb = espacio para galerías. Ejemplo:
    // 'plans' => [
    //     ['id' => 'trial', 'name' => 'Prueba gratis', 'monthly' => 0, 'yearly' => 0, 'storageGb' => 20, 'public' => false, 'features' => ['14 días gratis']],
    //     ['id' => 'fundador', 'name' => 'Fundador', 'monthly' => 89, 'yearly' => 890, 'storageGb' => 100, 'highlight' => true, 'badge' => 'Primeros 50', 'features' => ['Galerías con 100 GB']],
    // ],

    // Correo (opcional). Crea la cuenta notificaciones@sesiones.site en hPanel → Correos y pon su contraseña.
    // Sin esto no hay "olvidé mi contraseña" ni correos a clientes (todo lo demás funciona).
    'mail' => [
        'from' => 'notificaciones@sesiones.site',
        'fromName' => 'Sesiones',
        'smtp' => ['host' => 'smtp.hostinger.com', 'port' => 465, 'user' => 'notificaciones@sesiones.site', 'pass' => ''],
    ],

    // Solo para pruebas: simula pagos cuando un fotógrafo no tiene Stripe. En producción déjalo en false.
    'demo_payments' => false,

    // Super admin: entra en /entrar con este usuario (o el correo) y contraseña.
    'superadmin' => [
        'user' => 'admin',
        'email' => 'admin@sesiones.site',
        'password' => '',
    ],
];
