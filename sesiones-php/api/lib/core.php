<?php
/** Utilidades: configuración, respuestas JSON, base de datos, sesión y IDs. */

function config(): array
{
    static $cfg = null;
    if ($cfg === null) {
        $file = __DIR__ . '/../config.php';
        if (!is_file($file)) fail('Falta api/config.php (copia config.sample.php).', 500);
        $cfg = require $file;
    }
    return $cfg;
}

function app_url(): string { return rtrim(config()['app_url'] ?? '', '/'); }

/* ───────────── Respuestas ───────────── */

function json_out($data, int $status = 200): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function fail(string $msg, int $status = 400): void { json_out(['error' => $msg], $status); }

function body(): array
{
    static $b = null;
    if ($b === null) {
        $raw = file_get_contents('php://input');
        $b = json_decode($raw ?: '[]', true);
        if (!is_array($b)) $b = [];
    }
    return $b;
}

function str_in(array $a, string $k, int $max = 1000): string
{
    $v = $a[$k] ?? '';
    if (!is_string($v)) return '';
    $v = trim($v);
    return mb_substr($v, 0, $max);
}

/* ───────────── IDs ───────────── */

function rid(int $len = 10, string $alphabet = '0123456789abcdefghijklmnopqrstuvwxyz'): string
{
    $out = '';
    $n = strlen($alphabet);
    for ($i = 0; $i < $len; $i++) $out .= $alphabet[random_int(0, $n - 1)];
    return $out;
}

function slug_id(): string { return rid(12, '23456789abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ'); }

function now_iso(): string { return gmdate('Y-m-d\TH:i:s.000\Z'); }

/* ───────────── Base de datos ───────────── */

function db(): PDO
{
    static $pdo = null;
    if ($pdo) return $pdo;
    $c = config()['db'];
    $dsn = sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4', $c['host'], (int)($c['port'] ?? 3306), $c['name']);
    $pdo = new PDO($dsn, $c['user'], $c['pass'], [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);
    migrate($pdo);
    return $pdo;
}

/** Crea las tablas si no existen (idempotente). */
function migrate(PDO $pdo): void
{
    $pdo->exec("CREATE TABLE IF NOT EXISTS users (
        id VARCHAR(16) PRIMARY KEY,
        handle VARCHAR(40) NOT NULL UNIQUE,
        email VARCHAR(200) NOT NULL UNIQUE,
        data LONGTEXT NOT NULL,
        created_at DATETIME NOT NULL
    ) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
    $pdo->exec("CREATE TABLE IF NOT EXISTS bookings (
        id VARCHAR(48) PRIMARY KEY,
        user_id VARCHAR(16) NOT NULL,
        date CHAR(10) NOT NULL,
        time CHAR(5) NOT NULL,
        status VARCHAR(16) NOT NULL,
        data LONGTEXT NOT NULL,
        created_at DATETIME NOT NULL,
        INDEX idx_bookings_user_date (user_id, date)
    ) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
    $pdo->exec("CREATE TABLE IF NOT EXISTS app_settings (
        k VARCHAR(64) PRIMARY KEY,
        v LONGTEXT NOT NULL
    ) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
    $pdo->exec("CREATE TABLE IF NOT EXISTS notifications (
        id BIGINT AUTO_INCREMENT PRIMARY KEY,
        user_id VARCHAR(16) NOT NULL,
        type VARCHAR(32) NOT NULL,
        title VARCHAR(200) NOT NULL,
        body VARCHAR(500) NOT NULL DEFAULT '',
        url VARCHAR(300) NOT NULL DEFAULT '/admin',
        read_at DATETIME NULL,
        created_at DATETIME NOT NULL,
        INDEX idx_notifications_user (user_id, id)
    ) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
    $pdo->exec("CREATE TABLE IF NOT EXISTS push_subscriptions (
        id BIGINT AUTO_INCREMENT PRIMARY KEY,
        user_id VARCHAR(16) NOT NULL,
        endpoint VARCHAR(600) NOT NULL,
        p256dh VARCHAR(200) NOT NULL,
        auth VARCHAR(100) NOT NULL,
        created_at DATETIME NOT NULL,
        UNIQUE KEY uq_push_endpoint (endpoint(255)),
        INDEX idx_push_user (user_id)
    ) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
    $pdo->exec("CREATE TABLE IF NOT EXISTS contracts (
        token VARCHAR(32) PRIMARY KEY,
        booking_id VARCHAR(48) NOT NULL,
        created_at DATETIME NOT NULL,
        INDEX idx_contracts_booking (booking_id)
    ) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
    $pdo->exec("CREATE TABLE IF NOT EXISTS charges (
        id VARCHAR(16) PRIMARY KEY,
        user_id VARCHAR(16) NOT NULL,
        token VARCHAR(24) NOT NULL UNIQUE,
        data LONGTEXT NOT NULL,
        created_at DATETIME NOT NULL,
        INDEX idx_charges_user (user_id)
    ) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
    // Links cortos de galerías: focuss.online/g/Ab3dE7k (7 caracteres) → slug largo.
    $pdo->exec("CREATE TABLE IF NOT EXISTS short_links (
        code VARCHAR(10) COLLATE utf8mb4_bin PRIMARY KEY,
        slug VARCHAR(16) NOT NULL UNIQUE
    ) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
    $pdo->exec("CREATE TABLE IF NOT EXISTS galleries (
        id VARCHAR(16) PRIMARY KEY,
        user_id VARCHAR(16) NOT NULL,
        slug VARCHAR(16) NOT NULL UNIQUE,
        data LONGTEXT NOT NULL,
        created_at DATETIME NOT NULL,
        INDEX idx_galleries_user (user_id)
    ) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
}

function q(string $sql, array $params = []): PDOStatement
{
    $st = db()->prepare($sql);
    $st->execute($params);
    return $st;
}

function enc($data): string { return json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES); }
function dec(?string $s): ?array { return $s === null ? null : json_decode($s, true); }
function sql_date(string $iso): string { return str_replace('T', ' ', substr($iso, 0, 19)); }

/* ───────────── Sesión ───────────── */

function start_session(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) return;
    $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
    session_name('sesiones');
    session_set_cookie_params([
        'lifetime' => 60 * 60 * 24 * 30,
        'path' => '/',
        'secure' => $https,
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    ini_set('session.gc_maxlifetime', (string)(60 * 60 * 24 * 30));
    session_start();
}

function hmac_sign(string $value): string
{
    return rtrim(strtr(base64_encode(hash_hmac('sha256', $value, config()['app_secret'], true)), '+/', '-_'), '=');
}
