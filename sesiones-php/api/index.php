<?php
/**
 * API de Focuss (focuss.online) — PHP 8 + MySQL + iDrive e2.
 * Todas las peticiones /api/* llegan aquí (ver .htaccess).
 */
declare(strict_types=1);
error_reporting(E_ALL);
ini_set('display_errors', '0');

require __DIR__ . '/lib/core.php';
require __DIR__ . '/lib/storage.php';
require __DIR__ . '/lib/data.php';
require __DIR__ . '/lib/payments.php';
require __DIR__ . '/lib/push.php';
require __DIR__ . '/lib/mail.php';
require __DIR__ . '/lib/charges.php';
require __DIR__ . '/lib/billing.php';

set_exception_handler(function (Throwable $e) {
    error_log('[focuss] ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
    json_out(['error' => 'Error del servidor', 'detail' => $e->getMessage()], 500);
});

$method = $_SERVER['REQUEST_METHOD'];
$path = '/' . trim(preg_replace('#^.*?/api/?#', '', parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH)), '/');

/* ───────────── Sesión y permisos ───────────── */

function current_user(): ?array
{
    start_session();
    $id = $_SESSION['uid'] ?? null;
    $u = $id ? get_user($id) : null;
    return $u && empty($u['suspended']) ? $u : null;
}

function require_user(): array
{
    $u = current_user();
    if (!$u) fail('No autorizado', 401);
    return $u;
}

function sa(): array { return config()['superadmin'] ?? []; }

function is_super(?array $u): bool
{
    return $u && !empty(sa()['password']) && strtolower($u['email']) === strtolower(sa()['email'] ?? '');
}

function date_label(string $date): string
{
    $m = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
    [$y, $mo, $d] = array_map('intval', explode('-', $date));
    return "$d {$m[$mo - 1]}";
}

/** Plan efectivo: el super admin no tiene límites. */
function plan_for(array $u): array
{
    if (is_super($u)) return ['id' => 'super', 'name' => 'Super admin', 'storageGb' => 1000000, 'until' => null, 'daysLeft' => null, 'expired' => false, 'trial' => false, 'free' => false, 'maxGalleries' => null, 'endedFrom' => null];
    return plan_info($u);
}

function require_super(): array
{
    $u = current_user();
    if (!is_super($u)) fail('Solo super admin', 403);
    return $u;
}

function login_as(array $u): void
{
    start_session();
    session_regenerate_id(true);
    $_SESSION['uid'] = $u['id'];
}

/* Planes otorgados por el super admin */

/** Fecha + N meses (igual que la versión Node). */
function add_months_ymd(string $ymd, int $months): string
{
    [$y, $m, $d] = array_map('intval', explode('-', $ymd));
    return gmdate('Y-m-d', gmmktime(0, 0, 0, $m + $months, $d, $y));
}

/** Pago manual: activa el plan desde hoy por N meses. Gratis no vence; la prueba dura 14 días. */
function grant_manual_plan(array $u, string $planId, $months): array
{
    $p = null;
    foreach (plans() as $x) if ($x['id'] === $planId) $p = $x;
    if (!$p) fail('Plan inválido');
    $cur = $u['plan'] ?? [];
    if (($cur['source'] ?? '') === 'stripe' && in_array($cur['status'] ?? '', ['active', 'trialing', 'past_due'], true) && empty($cur['cancelAtPeriodEnd'])) {
        fail('Este usuario paga con tarjeta (suscripción activa). Cancélala desde Stripe antes de darle un plan manual.');
    }
    $start = gmdate('Y-m-d');
    $n = max(1, min(60, (int)($months ?: 1)));
    $until = null;
    if ($p['id'] === 'trial') $until = gmdate('Y-m-d', time() + 14 * 86400);
    elseif ($p['id'] !== 'gratis') $until = add_months_ymd($start, $n);
    $u['plan'] = ['id' => $p['id'], 'until' => $until, 'source' => 'manual', 'startedAt' => $start,
        'months' => in_array($p['id'], ['gratis', 'trial'], true) ? null : $n, 'grantedAt' => now_iso()];
    return $u;
}

/** Revisa que se pueda mandar link de pago para ese plan (antes de crear nada). */
function check_pay_link(string $planId): void
{
    if (!billing_enabled()) fail('Para mandar link de pago primero conecta el Stripe de Focuss en "Cobro de suscripciones".');
    $ok = false;
    foreach (plans() as $x) if ($x['id'] === $planId && (int)$x['monthly'] > 0) $ok = true;
    if (!$ok) fail('Elige un plan de pago (Fundador, Pro o Estudio) para el link.');
}

function temp_password(): string { return rid(12, 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'); }

/* ───────────── Validación de perfil ───────────── */

function clean_profile(array $in, array $user): array
{
    $handle = strtolower(str_in($in, 'handle', 40));
    if (!valid_handle($handle)) fail('Ese link no es válido. Usa 3–30 letras, números o guiones.');
    if ($handle !== $user['handle'] && handle_taken($handle, $user['id'])) fail('Ese link ya está en uso.', 409);
    $name = str_in($in, 'displayName', 80);
    if (mb_strlen($name) < 2) fail('Escribe tu nombre o el de tu marca.');
    $email = str_in($in, 'contactEmail', 200);
    if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) fail('Correo de contacto inválido.');

    $links = [];
    foreach (array_slice((array)($in['links'] ?? []), 0, 10) as $l) {
        $label = str_in((array)$l, 'label', 40);
        $url = str_in((array)$l, 'url', 300);
        if ($label === '' || $url === '') continue;
        if (!preg_match('#^https?://#i', $url)) $url = "https://$url";
        $links[] = ['label' => $label, 'url' => $url];
    }
    foreach (['avatarKey', 'coverKey'] as $k) {
        if (!empty($in[$k]) && !str_starts_with((string)$in[$k], "profiles/{$user['id']}/")) fail('Imagen inválida');
    }

    $s = (array)($in['settings'] ?? []);
    $int = fn($k, $min, $max) => max($min, min($max, (int)($s[$k] ?? $min)));
    $hours = [];
    $inHours = (array)($s['hours'] ?? []);
    for ($d = 0; $d <= 6; $d++) {
        $r = $inHours[$d] ?? $inHours[(string)$d] ?? null;
        if (is_array($r) && count($r) === 2 && preg_match('/^\d{2}:\d{2}$/', (string)$r[0]) && preg_match('/^\d{2}:\d{2}$/', (string)$r[1])) {
            if ($r[0] >= $r[1]) fail('Revisa el horario: la hora de cierre debe ser mayor a la de apertura.');
            $hours[(string)$d] = [$r[0], $r[1]];
        } else {
            $hours[(string)$d] = null;
        }
    }
    $pay = (array)($s['payOptions'] ?? []);
    $payOptions = ['deposit' => !empty($pay['deposit']), 'full' => !empty($pay['full']), 'later' => !empty($pay['later'])];
    if (!in_array(true, $payOptions, true)) $payOptions['later'] = true;
    $tz = str_in($s, 'timeZone', 60);
    if (!in_array($tz, timezone_identifiers_list(), true)) $tz = 'America/Mexico_City';
    $currency = in_array($s['currency'] ?? '', CURRENCIES, true) ? $s['currency'] : 'mxn';
    $step = in_array((int)($s['slotStepMin'] ?? 30), [15, 30, 60], true) ? (int)$s['slotStepMin'] : 30;

    $services = [];
    $seen = [];
    foreach (array_slice((array)($in['services'] ?? []), 0, 8) as $sv) {
        $sv = (array)$sv;
        $pkgs = [];
        foreach (array_slice((array)($sv['packages'] ?? []), 0, 8) as $p) {
            $p = (array)$p;
            $pid = preg_replace('/[^a-z0-9-]/', '', strtolower((string)($p['id'] ?? ''))) ?: 'pkg-' . rid(6);
            if (isset($seen[$pid])) $pid .= '-' . rid(4);
            $seen[$pid] = true;
            $features = array_values(array_filter(array_map(fn($f) => mb_substr(trim((string)$f), 0, 80), array_slice((array)($p['features'] ?? []), 0, 12))));
            $pkgs[] = [
                'id' => $pid,
                'name' => str_in($p, 'name', 60) ?: 'Paquete',
                'durationMin' => max(15, min(1440, (int)($p['durationMin'] ?? 60))),
                'price' => max(0, (int)($p['price'] ?? 0)),
                'features' => $features,
                'popular' => !empty($p['popular']),
                'image' => (!empty($p['image']) && str_starts_with((string)$p['image'], "profiles/{$user['id']}/")) ? (string)$p['image'] : null,
            ];
        }
        if (!$pkgs) continue;
        $services[] = [
            'id' => preg_replace('/[^a-z0-9-]/', '', strtolower((string)($sv['id'] ?? ''))) ?: 'srv-' . rid(6),
            'name' => str_in($sv, 'name', 60) ?: 'Servicio',
            'description' => str_in($sv, 'description', 200),
            'packages' => $pkgs,
        ];
    }
    if (!$services) fail('Agrega al menos un servicio con un paquete.');

    return array_merge($user, [
        'handle' => $handle,
        'displayName' => $name,
        'kind' => ($in['kind'] ?? '') === 'brand' ? 'brand' : 'personal',
        'bio' => str_in($in, 'bio', 400),
        'city' => str_in($in, 'city', 80),
        'contactEmail' => $email,
        'phone' => str_in($in, 'phone', 40),
        'instagram' => str_in($in, 'instagram', 60),
        'whatsapp' => str_in($in, 'whatsapp', 30),
        'contractTemplate' => mb_substr(trim((string)($in['contractTemplate'] ?? '')), 0, 20000),
        'bankInfo' => [
            'bank' => str_in((array)($in['bankInfo'] ?? []), 'bank', 60),
            'holder' => str_in((array)($in['bankInfo'] ?? []), 'holder', 100),
            'clabe' => preg_replace('/[^0-9 ]/', '', str_in((array)($in['bankInfo'] ?? []), 'clabe', 30)),
            'oxxoCard' => preg_replace('/[^0-9 ]/', '', str_in((array)($in['bankInfo'] ?? []), 'oxxoCard', 30)),
            'oxxoBank' => str_in((array)($in['bankInfo'] ?? []), 'oxxoBank', 60),
            'whatsappPay' => !empty(((array)($in['bankInfo'] ?? []))['whatsappPay']),
        ],
        'partners' => clean_partners($in['partners'] ?? ($user['partners'] ?? [])),
        'planners' => clean_planners($in['planners'] ?? ($user['planners'] ?? [])),
        'links' => $links,
        'avatarKey' => $in['avatarKey'] ?? ($user['avatarKey'] ?? null),
        'coverKey' => $in['coverKey'] ?? ($user['coverKey'] ?? null),
        'settings' => [
            'payOptions' => $payOptions,
            'timeZone' => $tz,
            'currency' => $currency,
            'depositPercent' => $int('depositPercent', 1, 100),
            'holdMinutes' => $int('holdMinutes', 10, 240),
            'bufferMin' => $int('bufferMin', 0, 240),
            'slotStepMin' => $step,
            'minLeadHours' => $int('minLeadHours', 0, 720),
            'horizonDays' => $int('horizonDays', 7, 365),
            'hours' => (object)$hours,
            'blockedDates' => array_values(array_filter((array)($s['blockedDates'] ?? []), fn($d) => is_string($d) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $d))),
        ],
        'services' => $services,
    ]);
}

/** Wedding planners: nombre, código del link y % de comisión. */
function clean_planners($list): array
{
    $out = [];
    $codes = [];
    foreach (array_slice((array)$list, 0, 30) as $p) {
        $p = (array)$p;
        $name = str_in($p, 'name', 60);
        if ($name === '') continue;
        $code = strtolower(preg_replace('/[^a-z0-9-]/i', '', (string)($p['code'] ?? ''))) ?: strtolower(preg_replace('/[^a-z0-9]+/i', '-', iconv('UTF-8', 'ASCII//TRANSLIT', $name)));
        $code = trim(substr($code, 0, 30), '-') ?: rid(6);
        while (isset($codes[$code])) $code .= rid(2);
        $codes[$code] = true;
        $out[] = ['name' => $name, 'code' => $code, 'percent' => max(0, min(50, round((float)($p['percent'] ?? 10), 2)))];
    }
    return $out;
}

/** Socios: nombre y porcentaje (la suma no puede pasar de 100). */
function clean_partners($list): array
{
    $out = [];
    $sum = 0;
    foreach (array_slice((array)$list, 0, 6) as $p) {
        $p = (array)$p;
        $name = str_in($p, 'name', 60);
        $pct = max(0, min(100, (float)($p['percent'] ?? 0)));
        if ($name === '' || $pct <= 0) continue;
        $sum += $pct;
        $out[] = ['name' => $name, 'percent' => round($pct, 2)];
    }
    if ($sum > 100.001) fail('Los porcentajes de los socios suman más de 100%.');
    return $out;
}

function gallery_owned(array $user, string $id): array
{
    $g = get_gallery($user['id'], $id);
    if (!$g) fail('No encontrada', 404);
    return $g;
}

/* ───────────── Rutas ───────────── */

$routes = [];
function route(string $m, string $pattern, callable $fn): void { $GLOBALS['routes'][] = [$m, "#^$pattern$#", $fn]; }

route('GET', '/health', function () {
    $out = ['ok' => true];
    try {
        $n = (int)q('SELECT COUNT(*) AS n FROM users')->fetch()['n'];
        $out['database'] = ['kind' => 'mysql', 'users' => $n];
    } catch (Throwable $e) {
        $out['ok'] = false;
        $out['database'] = ['error' => $e->getMessage()];
    }
    try {
        storage_list('profiles/__health__/');
        $out['storage'] = ['kind' => storage_kind(), 'ok' => true, 'cors' => storage_ensure_cors()];
    } catch (Throwable $e) {
        $out['ok'] = false;
        $out['storage'] = ['kind' => storage_kind(), 'error' => $e->getMessage()];
    }
    $out['mail'] = mail_enabled() ? (empty(mail_cfg()['smtp']['pass']) ? 'mail()' : 'smtp') : 'off';
    $out['mailQuotes'] = mail_enabled('quotes') ? mail_cfg('quotes')['from'] : 'off';
    $out['php'] = PHP_VERSION;
    json_out($out, $out['ok'] ? 200 : 500);
});

route('GET', '/plans', fn() => json_out(['plans' => array_values(array_filter(plans(), fn($p) => ($p['public'] ?? true) !== false)), 'currency' => 'MXN']));

route('GET', '/local-storage', fn() => handle_local_storage());
route('PUT', '/local-storage', fn() => handle_local_storage());

/* Sesión */

route('GET', '/me', function () {
    $u = current_user();
    if (!$u) json_out(['user' => null]);
    json_out([
        'user' => public_profile($u) + ['email' => $u['email'], 'isSuper' => is_super($u)],
        'images' => profile_images($u),
        'plan' => plan_for($u),
        'usage' => ['bytes' => storage_used($u['id'])],
    ]);
});

route('POST', '/auth/signup', function () {
    $b = body();
    $name = str_in($b, 'displayName', 80);
    $handle = strtolower(str_in($b, 'handle', 40));
    $email = strtolower(str_in($b, 'email', 200));
    $password = (string)($b['password'] ?? '');
    if (mb_strlen($name) < 2 || !filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($password) < 8) {
        fail('Revisa los datos. La contraseña debe tener al menos 8 caracteres.');
    }
    if (!valid_handle($handle)) fail('Ese link no es válido. Usa 3–30 letras, números o guiones.');
    if (handle_taken($handle)) fail('Ese link ya está en uso.', 409);
    if ($email === strtolower(sa()['email'] ?? '') || get_user_by_email($email)) fail('Ya existe una cuenta con ese correo.', 409);
    $u = build_user($name, (string)($b['kind'] ?? 'personal'), $handle, $email, $password);
    insert_user($u);
    login_as($u);
    json_out(['ok' => true]);
});

route('POST', '/auth/login', function () {
    $b = body();
    $id = strtolower(str_in($b, 'email', 200));
    $password = (string)($b['password'] ?? '');
    $sa = sa();
    $isSuper = !empty($sa['password']) && ($id === strtolower($sa['user'] ?? 'admin') || $id === strtolower($sa['email'] ?? ''));
    if ($isSuper) $id = strtolower($sa['email']);
    $u = $id ? get_user_by_email($id) : null;

    if ($isSuper && hash_equals((string)$sa['password'], $password)) {
        // Si el correo del super admin cambió (p. ej. nuevo dominio), se conserva su misma cuenta.
        if (!$u) foreach ((array)($sa['oldEmails'] ?? []) as $old) {
            if ($u = get_user_by_email(strtolower((string)$old))) {
                $u['email'] = $id;
                save_user($u);
                break;
            }
        }
        if (!$u) {
            $handle = 'focuss';
            foreach (['focuss', 'focuss-studio', 'focuss-admin'] as $h) if (!handle_taken($h)) { $handle = $h; break; }
            $u = build_user('Focuss', 'brand', $handle, $id, $password);
            insert_user($u);
        } elseif (!password_verify($password, $u['passwordHash'])) {
            $u['passwordHash'] = password_hash($password, PASSWORD_DEFAULT);
            $u['suspended'] = false;
            save_user($u);
        }
    } elseif (!$u || $password === '' || !password_verify($password, $u['passwordHash'])) {
        usleep(400000);
        fail('Usuario o contraseña incorrectos', 401);
    }
    if (!empty($u['suspended'])) fail('Esta cuenta está desactivada. Contacta al administrador.', 403);
    login_as($u);
    json_out(['ok' => true]);
});

route('POST', '/auth/forgot', function () {
    $email = strtolower(str_in(body(), 'email', 200));
    if (!mail_enabled()) json_out(['ok' => true, 'mail' => false]);
    $u = filter_var($email, FILTER_VALIDATE_EMAIL) ? get_user_by_email($email) : null;
    if ($u && empty($u['suspended']) && !is_super($u)) {
        $token = rid(32, 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789');
        $u['reset'] = ['hash' => hash('sha256', $token), 'exp' => time() + 3600];
        save_user($u);
        $link = app_url() . "/restablecer?u={$u['id']}&t=$token";
        mail_send($u['email'], 'Restablece tu contraseña de Focuss', mail_layout(
            'Restablece tu contraseña',
            '<p>Recibimos una solicitud para cambiar la contraseña de <b>' . htmlspecialchars($u['displayName']) . '</b>. El link vence en 1 hora.</p><p>Si no fuiste tú, ignora este correo.</p>',
            'Crear contraseña nueva', $link
        ));
    }
    usleep(300000);
    json_out(['ok' => true, 'mail' => true]);
});

route('POST', '/auth/reset', function () {
    $in = body();
    $u = get_user((string)($in['u'] ?? ''));
    $t = (string)($in['t'] ?? '');
    $password = (string)($in['password'] ?? '');
    if (!$u || empty($u['reset']) || $u['reset']['exp'] < time() || !hash_equals($u['reset']['hash'], hash('sha256', $t))) fail('El link no es válido o ya venció. Pide uno nuevo.');
    if (strlen($password) < 8) fail('La contraseña debe tener al menos 8 caracteres.');
    $u['passwordHash'] = password_hash($password, PASSWORD_DEFAULT);
    unset($u['reset']);
    save_user($u);
    login_as($u);
    json_out(['ok' => true]);
});

route('POST', '/auth/logout', function () {
    start_session();
    $_SESSION = [];
    session_destroy();
    json_out(['ok' => true]);
});

route('GET', '/handles', function () {
    $h = strtolower((string)($_GET['h'] ?? ''));
    if (!valid_handle($h)) json_out(['available' => false, 'reason' => 'invalid']);
    $me = current_user();
    $taken = handle_taken($h, $me['id'] ?? null);
    json_out(['available' => !$taken, 'reason' => $taken ? 'taken' : null]);
});

/* Público: tarjeta, disponibilidad y reservas */

route('GET', '/profiles/([a-z0-9-]+)', function ($handle) {
    $u = get_user_by_handle($handle);
    if (!$u) fail('Perfil no encontrado', 404);
    $planner = !empty($_GET['ref']) ? planner_by_code($u, (string)$_GET['ref']) : null;
    $profile = visitor_profile($u);
    if ($planner) {
        foreach ($profile['services'] as &$s) foreach ($s['packages'] as &$p) $p['price'] = with_markup((int)$p['price'], $planner);
        unset($s, $p);
    }
    $portfolio = [];
    foreach (q('SELECT data FROM galleries WHERE user_id = ? ORDER BY created_at DESC', [$u['id']])->fetchAll() as $r) {
        $g = dec($r['data']);
        if (empty($g['featured']) || empty($g['published'])) continue;
        foreach ($g['files'] as $f) {
            if ($f['type'] !== 'image' || empty($f['thumbKey'])) continue;
            $portfolio[] = ['thumb' => download_url($f['thumbKey'], null, 604800), 'width' => $f['width'] ?? null, 'height' => $f['height'] ?? null];
            if (count($portfolio) >= 12) break 2;
        }
    }
    json_out(['profile' => $profile, 'images' => profile_images($u), 'ref' => $planner ? $planner['code'] : null, 'portfolio' => $portfolio]);
});

route('GET', '/vcard/([a-z0-9-]+)', function ($handle) {
    $u = get_user_by_handle($handle);
    if (!$u) fail('No encontrado', 404);
    $esc = fn($s) => str_replace(["\\", ',', ';', "\n"], ["\\\\", '\,', '\;', '\n'], (string)$s);
    $lines = array_filter([
        'BEGIN:VCARD', 'VERSION:3.0',
        'FN:' . $esc($u['displayName']),
        $u['kind'] === 'brand' ? 'ORG:' . $esc($u['displayName']) : 'N:' . $esc($u['displayName']) . ';;;;',
        $u['whatsapp'] ? 'TEL;TYPE=CELL:' . $esc($u['whatsapp']) : null,
        $u['phone'] && $u['phone'] !== $u['whatsapp'] ? 'TEL;TYPE=WORK:' . $esc($u['phone']) : null,
        $u['contactEmail'] ? 'EMAIL:' . $esc($u['contactEmail']) : null,
        'URL:' . app_url() . '/' . $u['handle'],
        $u['city'] ? 'ADR;TYPE=WORK:;;;' . $esc($u['city']) . ';;;' : null,
        $u['bio'] ? 'NOTE:' . $esc($u['bio']) : null,
        'END:VCARD',
    ]);
    header('Content-Type: text/vcard; charset=utf-8');
    header('Content-Disposition: attachment; filename="' . $u['handle'] . '.vcf"');
    echo implode("\r\n", $lines);
    exit;
});

route('GET', '/availability', function () {
    $date = (string)($_GET['date'] ?? '');
    $u = get_user_by_handle((string)($_GET['u'] ?? ''));
    $found = $u ? find_package($u['services'], (string)($_GET['package'] ?? '')) : null;
    if (!$u || !$found || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) fail('Parámetros inválidos');
    json_out(['slots' => available_slots($u, $date, (int)$found[1]['durationMin'])]);
});

route('POST', '/bookings', function () {
    $b = body();
    $u = get_user_by_handle(str_in($b, 'handle', 40));
    if (!$u) fail('Perfil no encontrado.', 404);
    $found = find_package($u['services'], str_in($b, 'packageId', 60));
    if (!$found) fail('Paquete no encontrado.');
    [$service, $pkg] = $found;
    $planner = !empty($b['ref']) ? planner_by_code($u, (string)$b['ref']) : null;
    $basePrice = (int)$pkg['price'];
    $pkg['price'] = with_markup($basePrice, $planner);
    $date = str_in($b, 'date', 10);
    $time = str_in($b, 'time', 5);
    $payMode = str_in($b, 'payMode', 10);
    $c = (array)($b['client'] ?? []);
    $client = ['name' => str_in($c, 'name', 100), 'email' => str_in($c, 'email', 200), 'phone' => str_in($c, 'phone', 40), 'notes' => str_in($c, 'notes', 1000)];
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $date) || !preg_match('/^\d{2}:\d{2}$/', $time)
        || mb_strlen($client['name']) < 2 || !filter_var($client['email'], FILTER_VALIDATE_EMAIL) || mb_strlen($client['phone']) < 6) {
        fail('Revisa los datos del formulario.');
    }
    if (!in_array($payMode, pay_modes_for($u), true)) fail('Esa opción de pago no está disponible.');

    $amountDue = amount_for($payMode, (int)$pkg['price'], (int)$u['settings']['depositPercent']);
    $withoutPayment = $payMode === 'later' || $amountDue === 0;
    // Sin Stripe pero con transferencia/OXXO/WhatsApp: se aparta y el cliente paga por fuera.
    $manual = !$withoutPayment && !can_charge($u);
    $booking = [
        'id' => new_booking_id($u['id'], $date), 'userId' => $u['id'], 'handle' => $u['handle'], 'createdAt' => now_iso(),
        'serviceId' => $service['id'], 'serviceName' => $service['name'], 'packageId' => $pkg['id'], 'packageName' => $pkg['name'],
        'date' => $date, 'time' => $time, 'durationMin' => (int)$pkg['durationMin'], 'price' => (int)$pkg['price'],
        'currency' => $u['settings']['currency'], 'payMode' => $payMode, 'amountDue' => $amountDue, 'amountPaid' => 0,
        'status' => $withoutPayment || $manual ? 'confirmed' : 'pending', 'client' => $client,
    ];
    if ($manual) $booking['manualPay'] = true;
    if ($planner) {
        $booking['planner'] = $planner['name'];
        $booking['commission'] = (int)$pkg['price'] - $basePrice;
    }

    // Candado por fotógrafo para que dos clientes no tomen el mismo horario.
    $lock = 'sesiones_' . $u['id'];
    q('SELECT GET_LOCK(?, 10)', [$lock]);
    try {
        if (!in_array($time, available_slots($u, $date, (int)$pkg['durationMin']), true)) {
            fail('Ese horario acaba de ocuparse. Elige otro, por favor.', 409);
        }
        save_booking($booking);
        $when = date_label($booking['date']) . ' · ' . $booking['time'];
        notify($u['id'], 'booking', 'Nueva reserva: ' . $client['name'], "{$service['name']} · {$pkg['name']} — $when"
            . ($manual ? ' · espera su ' . ($payMode === 'deposit' ? 'anticipo' : 'pago') . ' de $' . number_format($amountDue / 100) . ' por transferencia, OXXO o WhatsApp' : ''), '/admin');
    } finally {
        q('SELECT RELEASE_LOCK(?)', [$lock]);
    }
    if ($withoutPayment || $manual) {
        mail_booking_confirmation($u, $booking);
        json_out(['id' => $booking['id'], 'url' => "/{$u['handle']}/confirmado?b={$booking['id']}"]);
    }
    $label = $payMode === 'deposit' ? "anticipo {$u['settings']['depositPercent']}%" : 'pago total';
    try {
        $url = create_checkout($u, $booking, $amountDue, "{$service['name']} · {$pkg['name']} ($label)", 'reserva',
            "/{$u['handle']}/confirmado?b={$booking['id']}&session_id={SESSION}", "/{$u['handle']}?cancelado=1");
    } catch (Throwable $e) {
        error_log('[focuss] checkout: ' . $e->getMessage());
        fail('No se pudo iniciar el pago: ' . $e->getMessage(), 502);
    }
    json_out(['id' => $booking['id'], 'url' => $url]);
});

route('GET', '/bookings/([0-9a-z-]+)', function ($id) {
    $b = get_booking($id);
    if (!$b) fail('No encontrada', 404);
    $owner = get_user($b['userId']);
    if ($owner && !empty($_GET['session_id'])) {
        try {
            [, $paid] = confirm_checkout($owner, (string)$_GET['session_id']);
            if ($paid) $b = $paid;
        } catch (Throwable $e) {
            error_log('[focuss] confirm: ' . $e->getMessage());
        }
    }
    $pub = $b;
    $pub['amountPaid'] = booking_paid($b);
    $pub['balance'] = max(0, (int)$b['price'] - $pub['amountPaid']);
    $pub['canPayOnline'] = $owner ? can_charge($owner) : false;
    $pub['manualPayInfo'] = $owner && !$pub['canPayOnline'] ? manual_pay_info($owner) : null;
    unset($pub['client']['email'], $pub['client']['phone'], $pub['client']['notes'], $pub['paymentRef'], $pub['contract'], $pub['payments'], $pub['expenses'], $pub['commission'], $pub['planner']);
    json_out(['booking' => $pub, 'owner' => $owner ? ['handle' => $owner['handle'], 'displayName' => $owner['displayName'], 'timeZone' => $owner['settings']['timeZone']] + profile_images($owner) : null]);
});

/** Link de pago del saldo (público: lo recibe el cliente). */
route('POST', '/bookings/([0-9a-z-]+)/pay', function ($id) {
    $b = get_booking($id);
    if (!$b || $b['status'] === 'cancelled') fail('Reserva no encontrada', 404);
    $u = get_user($b['userId']);
    $balance = max(0, (int)$b['price'] - booking_paid($b));
    if ($balance <= 0) fail('Esta sesión ya está liquidada.');
    $url = create_checkout($u, $b, $balance, "Saldo · {$b['serviceName']} {$b['packageName']}", 'saldo',
        "/{$u['handle']}/confirmado?b={$b['id']}&session_id={SESSION}", "/{$u['handle']}/pagar?b={$b['id']}");
    json_out(['url' => $url]);
});

route('POST', '/bookings/([0-9a-z-]+)/demo-pay', function ($id) {
    if (!demo_payments()) fail('No disponible', 404);
    $b = get_booking($id);
    if (!$b) fail('Reserva no encontrada', 404);
    $in = body();
    if (!empty($in['kind']) && $in['kind'] !== 'reserva') {
        $amount = max(0, (int)($in['amount'] ?? 0));
        if ($in['kind'] === 'extras') {
            $b = with_payments($b);
            $b['price'] += $amount;
            if (!empty($in['slug']) && ($g = get_gallery_by_slug((string)$in['slug']))) {
                $g['extrasPaid'] = (int)($g['extrasPaid'] ?? 0) + max(0, (int)($in['count'] ?? 0));
                save_gallery($g);
            }
        }
        record_online_payment($b, $amount, 'demo_' . rid(8), $in['kind'] === 'extras' ? 'Fotos extra' : 'Pago de saldo en línea');
        json_out(['ok' => true]);
    }
    if ($b['status'] === 'pending') record_online_payment($b, (int)$b['amountDue'], 'demo_' . rid(8), 'Pago al reservar');
    json_out(['ok' => true]);
});

/* Galería del cliente */

route('GET', '/g/([0-9A-Za-z]{7}|[0-9A-Za-z]{12})', function ($slug) {
    $g = get_gallery_by_slug($slug);
    if (!$g || empty($g['published'])) fail('No encontrada', 404);
    $owner = get_user($g['userId']);
    if (!$owner || !empty($owner['suspended'])) fail('No encontrada', 404);
    start_session();
    if (!empty($g['pinHash']) && !in_array($g['slug'], $_SESSION['galleries'] ?? [], true)) {
        json_out(['locked' => true, 'title' => $g['title'], 'clientName' => $g['clientName']]);
    }
    $booking = !empty($g['bookingId']) ? get_booking($g['bookingId']) : null;
    if ($booking && !empty($_GET['session_id'])) {
        try {
            [$ok, $paid, $meta] = confirm_checkout($owner, (string)$_GET['session_id']);
            if ($ok) {
                $booking = $paid;
                if (($meta['kind'] ?? '') === 'extras' && ($meta['gallerySlug'] ?? '') === $g['slug'] && !in_array($_GET['session_id'], $g['extrasRefs'] ?? [], true)) {
                    $g['extrasPaid'] = (int)($g['extrasPaid'] ?? 0) + (int)($meta['extraCount'] ?? 0);
                    $g['extrasRefs'] = array_merge($g['extrasRefs'] ?? [], [$_GET['session_id']]);
                    save_gallery($g);
                }
            }
        } catch (Throwable $e) {
            error_log('[focuss] confirm galería: ' . $e->getMessage());
        }
    }
    if (empty($g['firstViewedAt']) && !(current_user()['id'] ?? null)) {
        $g['firstViewedAt'] = now_iso();
        save_gallery($g);
        notify($g['userId'], 'gallery', "{$g['clientName']} abrió su galería", $g['title'], "/admin/entregas/{$g['id']}");
    }
    $balance = $booking ? max(0, (int)$booking['price'] - booking_paid($booking)) : 0;
    $locked = !empty($g['lockUntilPaid']) && $balance > 0;
    if ($locked) $g['allowDownload'] = false;
    $files = array_map(fn($f) => [
        'id' => $f['id'], 'name' => $f['name'], 'type' => $f['type'], 'size' => $f['size'],
        'width' => $f['width'] ?? null, 'height' => $f['height'] ?? null, 'duration' => $f['duration'] ?? null,
        'thumb' => !empty($f['thumbKey']) ? download_url($f['thumbKey']) : ($f['type'] === 'image' ? download_url($f['key']) : null),
        'src' => $locked ? (!empty($f['thumbKey']) ? download_url($f['thumbKey']) : null) : download_url($f['key']),
        'large' => !$locked && !empty($f['largeKey']) ? download_url($f['largeKey']) : null,
        'download' => !empty($g['allowDownload']) ? download_url($f['key'], $f['name']) : null,
    ], $g['files']);
    if ($locked) $files = array_values(array_filter($files, fn($f) => $f['src'] !== null));
    json_out([
        'locked' => false,
        'title' => $g['title'], 'clientName' => $g['clientName'], 'message' => $g['message'] ?? '', 'date' => $g['createdAt'],
        'coverId' => $g['coverId'] ?? null, 'allowDownload' => !empty($g['allowDownload']), 'files' => $files,
        'studioName' => $owner['displayName'], 'studioEmail' => $owner['contactEmail'], 'ownerHandle' => $owner['handle'],
        'studioAvatar' => profile_images($owner)['avatarUrl'], 'studioWhatsapp' => $owner['whatsapp'] ?? '',
        'favorites' => array_values($g['favorites'] ?? []),
        'paywall' => $locked ? ['balance' => $balance, 'currency' => $booking['currency'], 'canPayOnline' => can_charge($owner), 'manual' => can_charge($owner) ? null : manual_pay_info($owner), 'ref' => strtoupper(substr($booking['id'], -8))] : null,
        'extras' => isset($g['includedPhotos']) && $g['includedPhotos'] !== null ? [
            'included' => (int)$g['includedPhotos'], 'price' => (int)($g['extraPrice'] ?? 0), 'paidCount' => (int)($g['extrasPaid'] ?? 0),
            'currency' => $booking['currency'] ?? $owner['settings']['currency'], 'canPayOnline' => $booking ? can_charge($owner) : false,
        ] : null,
    ]);
});

/** Reseña del cliente desde su galería (el fotógrafo la aprueba antes de mostrarla). */
route('POST', '/g/([0-9A-Za-z]{7}|[0-9A-Za-z]{12})/review', function ($slug) {
    $g = get_gallery_by_slug($slug);
    if (!$g || empty($g['published'])) fail('No encontrada', 404);
    $in = body();
    $rating = max(1, min(5, (int)($in['rating'] ?? 0)));
    $name = str_in($in, 'name', 60) ?: $g['clientName'];
    $text = str_in($in, 'text', 600);
    if (mb_strlen($text) < 5) fail('Cuéntanos un poco más.');
    $u = get_user($g['userId']);
    $u['reviews'] = array_values(array_filter($u['reviews'] ?? [], fn($r) => ($r['galleryId'] ?? '') !== $g['id']));
    array_unshift($u['reviews'], ['id' => 'r' . rid(8), 'galleryId' => $g['id'], 'name' => $name, 'rating' => $rating, 'text' => $text, 'createdAt' => now_iso(), 'approved' => false]);
    $u['reviews'] = array_slice($u['reviews'], 0, 100);
    save_user($u);
    notify($u['id'], 'review', "Nueva reseña de $name", str_repeat('★', $rating) . ' ' . mb_substr($text, 0, 80), '/admin/perfil');
    json_out(['ok' => true]);
});

/** El cliente paga su saldo o sus fotos extra desde la galería. */
route('POST', '/g/([0-9A-Za-z]{7}|[0-9A-Za-z]{12})/pay', function ($slug) {
    $g = get_gallery_by_slug($slug);
    if (!$g || empty($g['published'])) fail('No encontrada', 404);
    $owner = get_user($g['userId']);
    $b = !empty($g['bookingId']) ? get_booking($g['bookingId']) : null;
    if (!$b) fail('Pide a tu fotógrafo el link de pago.');
    $what = (string)(body()['what'] ?? '');
    if ($what === 'balance') {
        $balance = max(0, (int)$b['price'] - booking_paid($b));
        if ($balance <= 0) fail('Ya está liquidado.');
        $url = create_checkout($owner, $b, $balance, "Saldo · {$g['title']}", 'saldo', "/g/$slug?session_id={SESSION}", "/g/$slug");
        json_out(['url' => $url]);
    }
    if ($what === 'extras') {
        $count = max(0, count($g['favorites'] ?? []) - (int)($g['includedPhotos'] ?? 0) - (int)($g['extrasPaid'] ?? 0));
        $amount = $count * (int)($g['extraPrice'] ?? 0);
        if ($count <= 0 || $amount <= 0) fail('No hay fotos extra por pagar.');
        $url = create_checkout($owner, $b, $amount, "$count fotos extra · {$g['title']}", 'extras', "/g/$slug?session_id={SESSION}", "/g/$slug",
            ['gallerySlug' => $g['slug'], 'extraCount' => (string)$count]);
        json_out(['url' => $url, 'count' => $count, 'amount' => $amount]);
    }
    fail('Opción inválida');
});

/** El cliente marca o desmarca una foto como favorita (el fotógrafo la ve en su panel). */
route('POST', '/g/([0-9A-Za-z]{7}|[0-9A-Za-z]{12})/favorite', function ($slug) {
    $g = get_gallery_by_slug($slug);
    if (!$g || empty($g['published'])) fail('No encontrada', 404);
    start_session();
    if (!empty($g['pinHash']) && !in_array($g['slug'], $_SESSION['galleries'] ?? [], true)) fail('Galería protegida', 401);
    $b = body();
    $fileId = (string)($b['fileId'] ?? '');
    if (!in_array($fileId, array_column($g['files'], 'id'), true)) fail('Archivo no encontrado', 404);
    $pdo = db();
    $pdo->beginTransaction();
    $row = q('SELECT data FROM galleries WHERE id = ? FOR UPDATE', [$g['id']])->fetch();
    $g = dec($row['data']);
    $fav = array_values(array_diff($g['favorites'] ?? [], [$fileId]));
    if (!empty($b['on'])) $fav[] = $fileId;
    $g['favorites'] = $fav;
    q('UPDATE galleries SET data = ? WHERE id = ?', [enc($g), $g['id']]);
    $pdo->commit();
    json_out(['favorites' => $fav]);
});

route('POST', '/g/([0-9A-Za-z]{7}|[0-9A-Za-z]{12})/unlock', function ($slug) {
    $g = get_gallery_by_slug($slug);
    if (!$g || empty($g['published'])) fail('No encontrada', 404);
    $pin = (string)(body()['pin'] ?? '');
    if (empty($g['pinHash']) || !password_verify($pin, $g['pinHash'])) {
        usleep(400000);
        fail('PIN incorrecto', 401);
    }
    start_session();
    $_SESSION['galleries'] = array_values(array_unique(array_merge($_SESSION['galleries'] ?? [], [$g['slug']])));
    json_out(['ok' => true]);
});

/* Panel del fotógrafo */

route('GET', '/admin/bookings', function () {
    $u = require_user();
    $galleries = q('SELECT COUNT(*) AS n FROM galleries WHERE user_id = ?', [$u['id']])->fetch();
    json_out([
        'bookings' => array_map(function ($b) {
            $b = with_payments($b);
            if (isset($b['contract']['signature'])) $b['contract']['signature'] = true;
            return $b;
        }, list_bookings($u['id'])),
        'galleryCount' => (int)$galleries['n'],
        'handle' => $u['handle'], 'currency' => $u['settings']['currency'],
        'timeZone' => $u['settings']['timeZone'], 'depositPercent' => (int)$u['settings']['depositPercent'],
        'canPayOnline' => can_charge($u),
    ]);
});

route('PATCH', '/admin/bookings/([0-9a-z-]+)', function ($id) {
    $u = require_user();
    $b = get_booking($id);
    if (!$b || $b['userId'] !== $u['id']) fail('No encontrada', 404);
    $in = body();
    $patch = [];
    if (isset($in['status']) && in_array($in['status'], ['pending', 'confirmed', 'paid', 'completed', 'cancelled'], true)) $patch['status'] = $in['status'];
    if (isset($in['amountPaid'])) $patch['amountPaid'] = max(0, (int)$in['amountPaid']);
    json_out(['booking' => with_payments(update_booking($id, $patch))]);
});

/* Abonos: historial de pagos por reserva; amountPaid = suma de abonos. */
function booking_paid(array $b): int
{
    if (!isset($b['payments'])) return (int)($b['amountPaid'] ?? 0);
    return array_sum(array_map(fn($p) => (int)$p['amount'], $b['payments']));
}

function with_payments(array $b): array
{
    if (!isset($b['payments'])) {
        $b['payments'] = [];
        if (!empty($b['amountPaid'])) {
            $b['payments'][] = ['id' => 'p' . rid(8), 'amount' => (int)$b['amountPaid'], 'date' => substr($b['createdAt'], 0, 10),
                'method' => str_starts_with((string)($b['paymentRef'] ?? ''), 'demo_') ? 'en línea' : 'otro', 'note' => ''];
        }
    }
    return $b;
}

route('POST', '/admin/bookings/([0-9a-z-]+)/payments', function ($id) {
    $u = require_user();
    $b = get_booking($id);
    if (!$b || $b['userId'] !== $u['id']) fail('No encontrada', 404);
    $in = body();
    $amount = (int)round(((float)($in['amount'] ?? 0)) * 100);
    if ($amount <= 0) fail('Escribe un monto mayor a cero.');
    $method = in_array($in['method'] ?? '', ['efectivo', 'transferencia', 'tarjeta', 'en línea', 'otro'], true) ? $in['method'] : 'efectivo';
    $date = preg_match('/^\d{4}-\d{2}-\d{2}$/', (string)($in['date'] ?? '')) ? $in['date'] : now_in($u['settings']['timeZone'])['date'];
    $b = with_payments($b);
    $b['payments'][] = ['id' => 'p' . rid(8), 'amount' => $amount, 'date' => $date, 'method' => $method, 'note' => str_in($in, 'note', 200)];
    $b['amountPaid'] = booking_paid($b);
    if (in_array($b['status'], ['pending', 'confirmed'], true)) $b['status'] = 'paid';
    save_booking($b);
    json_out(['booking' => $b]);
});

route('DELETE', '/admin/bookings/([0-9a-z-]+)/payments', function ($id) {
    $u = require_user();
    $b = get_booking($id);
    if (!$b || $b['userId'] !== $u['id']) fail('No encontrada', 404);
    $pid = (string)($_GET['pid'] ?? '');
    $b = with_payments($b);
    $b['payments'] = array_values(array_filter($b['payments'], fn($p) => $p['id'] !== $pid));
    $b['amountPaid'] = booking_paid($b);
    save_booking($b);
    json_out(['booking' => $b]);
});

/* Gastos por evento (para ganancia real) */
route('POST', '/admin/bookings/([0-9a-z-]+)/expenses', function ($id) {
    $u = require_user();
    $b = get_booking($id);
    if (!$b || $b['userId'] !== $u['id']) fail('No encontrada', 404);
    $in = body();
    $concept = str_in($in, 'concept', 80);
    $amount = (int)round(((float)($in['amount'] ?? 0)) * 100);
    if ($concept === '' || $amount <= 0) fail('Escribe el concepto y un monto mayor a cero.');
    $b['expenses'] = $b['expenses'] ?? [];
    $b['expenses'][] = ['id' => 'e' . rid(8), 'concept' => $concept, 'amount' => $amount, 'date' => $b['date']];
    save_booking($b);
    json_out(['booking' => with_payments($b)]);
});

route('DELETE', '/admin/bookings/([0-9a-z-]+)/expenses', function ($id) {
    $u = require_user();
    $b = get_booking($id);
    if (!$b || $b['userId'] !== $u['id']) fail('No encontrada', 404);
    $eid = (string)($_GET['eid'] ?? '');
    $b['expenses'] = array_values(array_filter($b['expenses'] ?? [], fn($e) => $e['id'] !== $eid));
    save_booking($b);
    json_out(['booking' => with_payments($b)]);
});

/* Contratos con firma */
function money_fmt(int $cents, string $currency): string
{
    $sym = in_array($currency, ['eur'], true) ? '€' : '$';
    return $sym . number_format($cents / 100, $cents % 100 ? 2 : 0) . ' ' . strtoupper($currency);
}

function contract_text(array $user, array $b): string
{
    $tpl = trim((string)($user['contractTemplate'] ?? '')) ?: DEFAULT_CONTRACT;
    $paid = booking_paid($b);
    $months = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
    [$y, $m, $d] = array_map('intval', explode('-', $b['date']));
    $vars = [
        '{estudio}' => $user['displayName'], '{cliente}' => $b['client']['name'], '{servicio}' => $b['serviceName'],
        '{paquete}' => $b['packageName'], '{fecha}' => "$d de {$months[$m - 1]} de $y", '{hora}' => $b['time'],
        '{precio}' => money_fmt((int)$b['price'], $b['currency']), '{pagado}' => money_fmt($paid, $b['currency']),
        '{saldo}' => money_fmt(max(0, (int)$b['price'] - $paid), $b['currency']), '{telefono}' => $b['client']['phone'] ?? '',
        '{correo}' => $b['client']['email'] ?? '',
    ];
    return strtr($tpl, $vars);
}

route('POST', '/admin/bookings/([0-9a-z-]+)/contract', function ($id) {
    $u = require_user();
    $b = get_booking($id);
    if (!$b || $b['userId'] !== $u['id']) fail('No encontrada', 404);
    if (!empty($b['contract']['signedAt'])) fail('Este contrato ya está firmado.');
    $token = $b['contract']['token'] ?? rid(24, 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789');
    $b['contract'] = ['token' => $token, 'body' => contract_text($u, with_payments($b)), 'createdAt' => now_iso()];
    save_booking($b);
    q('INSERT IGNORE INTO contracts (token, booking_id, created_at) VALUES (?, ?, ?)', [$token, $b['id'], sql_date(now_iso())]);
    json_out(['booking' => with_payments($b)]);
});

function contract_by_token(string $token): array
{
    if (!preg_match('/^[A-Za-z0-9]{24}$/', $token)) fail('Contrato no encontrado', 404);
    $r = q('SELECT booking_id FROM contracts WHERE token = ?', [$token])->fetch();
    $b = $r ? get_booking($r['booking_id']) : null;
    if (!$b || ($b['contract']['token'] ?? '') !== $token) fail('Contrato no encontrado', 404);
    return $b;
}

route('GET', '/contracts/([A-Za-z0-9]+)', function ($token) {
    $b = contract_by_token($token);
    $owner = get_user($b['userId']);
    $c = $b['contract'];
    json_out([
        'contract' => ['body' => $c['body'], 'createdAt' => $c['createdAt'], 'signedAt' => $c['signedAt'] ?? null,
            'signerName' => $c['signerName'] ?? null, 'signature' => $c['signature'] ?? null],
        'booking' => ['clientName' => $b['client']['name'], 'serviceName' => $b['serviceName'], 'packageName' => $b['packageName'], 'date' => $b['date'], 'time' => $b['time']],
        'studio' => ['displayName' => $owner['displayName'], 'handle' => $owner['handle'], 'avatarUrl' => profile_images($owner)['avatarUrl']],
    ]);
});

route('POST', '/contracts/([A-Za-z0-9]+)/sign', function ($token) {
    $b = contract_by_token($token);
    if (!empty($b['contract']['signedAt'])) fail('Este contrato ya fue firmado.');
    $in = body();
    $name = str_in($in, 'name', 120);
    $sig = (string)($in['signature'] ?? '');
    if (mb_strlen($name) < 3) fail('Escribe tu nombre completo.');
    if (!preg_match('#^data:image/png;base64,[A-Za-z0-9+/=]+$#', $sig) || strlen($sig) > 400000) fail('Dibuja tu firma.');
    $b['contract'] += ['signedAt' => now_iso(), 'signerName' => $name, 'signature' => $sig,
        'signerIp' => $_SERVER['HTTP_X_FORWARDED_FOR'] ?? $_SERVER['REMOTE_ADDR'] ?? ''];
    save_booking($b);
    notify($b['userId'], 'contract', "Contrato firmado: $name", "{$b['serviceName']} · " . date_label($b['date']), '/admin');
    json_out(['ok' => true, 'signedAt' => $b['contract']['signedAt']]);
});

route('GET', '/admin/galleries', function () {
    $u = require_user();
    $out = [];
    foreach (list_galleries($u['id']) as $g) {
        $cover = null;
        foreach ($g['files'] as $f) if ($f['id'] === ($g['coverId'] ?? null)) $cover = $f;
        if (!$cover) foreach ($g['files'] as $f) if (!empty($f['thumbKey'])) { $cover = $f; break; }
        $out[] = [
            'id' => $g['id'], 'slug' => $g['slug'], 'short' => gallery_short($g), 'title' => $g['title'], 'clientName' => $g['clientName'],
            'createdAt' => $g['createdAt'], 'published' => !empty($g['published']), 'hasPin' => !empty($g['pinHash']),
            'photos' => count(array_filter($g['files'], fn($f) => $f['type'] === 'image')),
            'videos' => count(array_filter($g['files'], fn($f) => $f['type'] === 'video')),
            'coverUrl' => $cover ? download_url($cover['thumbKey'] ?? $cover['key']) : null,
        ];
    }
    json_out(['galleries' => $out]);
});

route('POST', '/admin/galleries', function () {
    $u = require_user();
    $b = body();
    $title = str_in($b, 'title', 120);
    $clientName = str_in($b, 'clientName', 120);
    if ($title === '' || $clientName === '') fail('Escribe el título y el cliente.');
    $plan = plan_for($u);
    if ($plan['maxGalleries'] !== null) {
        $active = (int)q('SELECT COUNT(*) AS n FROM galleries WHERE user_id = ?', [$u['id']])->fetch()['n'];
        if ($active >= $plan['maxGalleries']) fail("Tu plan {$plan['name']} incluye {$plan['maxGalleries']} galería. Borra la anterior o cambia de plan para crear más.", 402);
    }
    $booking = !empty($b['bookingId']) ? get_booking((string)$b['bookingId']) : null;
    if ($booking && $booking['userId'] !== $u['id']) $booking = null;
    if ($booking && !empty($booking['galleryId'])) json_out(['id' => $booking['galleryId']]);
    $email = str_in($b, 'clientEmail', 200);
    $g = [
        'id' => 'g' . rid(), 'userId' => $u['id'], 'slug' => slug_id(), 'title' => $title, 'clientName' => $clientName,
        'clientEmail' => filter_var($email, FILTER_VALIDATE_EMAIL) ? $email : null, 'message' => str_in($b, 'message', 1000),
        'bookingId' => $booking['id'] ?? null, 'published' => true, 'allowDownload' => true,
        'createdAt' => now_iso(), 'updatedAt' => now_iso(), 'files' => [],
    ];
    save_gallery($g);
    if ($booking) update_booking($booking['id'], ['galleryId' => $g['id']]);
    json_out(['id' => $g['id']]);
});

route('GET', '/admin/galleries/(g[0-9a-z]{10})', function ($id) {
    $u = require_user();
    $g = gallery_owned($u, $id);
    $booking = !empty($g['bookingId']) ? get_booking($g['bookingId']) : null;
    $files = array_map(fn($f) => $f + ['thumbUrl' => !empty($f['thumbKey']) ? download_url($f['thumbKey']) : ($f['type'] === 'image' ? download_url($f['key']) : null)], $g['files']);
    $meta = $g;
    unset($meta['files'], $meta['pinHash']);
    $meta['hasPin'] = !empty($g['pinHash']);
    $meta['short'] = gallery_short($g);
    json_out([
        'gallery' => $meta, 'files' => $files,
        'bookingLabel' => $booking ? "{$booking['serviceName']} · {$booking['packageName']} — {$booking['date']}" : null,
    ]);
});

route('PATCH', '/admin/galleries/(g[0-9a-z]{10})', function ($id) {
    $u = require_user();
    $g = gallery_owned($u, $id);
    $in = body();
    foreach (['title' => 120, 'clientName' => 120, 'message' => 1000] as $k => $max) {
        if (array_key_exists($k, $in)) {
            $v = str_in($in, $k, $max);
            if ($v === '' && $k !== 'message') fail('Ese campo no puede quedar vacío.');
            $g[$k] = $v;
        }
    }
    if (array_key_exists('clientEmail', $in)) {
        $e = str_in($in, 'clientEmail', 200);
        if ($e !== '' && !filter_var($e, FILTER_VALIDATE_EMAIL)) fail('Correo inválido.');
        $g['clientEmail'] = $e ?: null;
    }
    foreach (['published', 'allowDownload', 'lockUntilPaid', 'featured'] as $k) if (array_key_exists($k, $in)) $g[$k] = (bool)$in[$k];
    if (array_key_exists('includedPhotos', $in)) $g['includedPhotos'] = $in['includedPhotos'] === null || $in['includedPhotos'] === '' ? null : max(0, (int)$in['includedPhotos']);
    if (array_key_exists('extraPrice', $in)) $g['extraPrice'] = max(0, (int)round(((float)$in['extraPrice']) * 100));
    if (array_key_exists('coverId', $in)) $g['coverId'] = (string)$in['coverId'];
    if (array_key_exists('pin', $in)) {
        if ($in['pin'] === null) unset($g['pinHash']);
        elseif (preg_match('/^\d{4,8}$/', (string)$in['pin'])) $g['pinHash'] = password_hash((string)$in['pin'], PASSWORD_DEFAULT);
        else fail('El PIN debe tener 4–8 dígitos.');
    }
    save_gallery($g);
    json_out(['ok' => true]);
});

route('DELETE', '/admin/galleries/(g[0-9a-z]{10})', function ($id) {
    $u = require_user();
    $g = gallery_owned($u, $id);
    storage_delete_prefix(gallery_prefix($g));
    q('DELETE FROM galleries WHERE id = ?', [$g['id']]);
    if (!empty($g['bookingId'])) update_booking($g['bookingId'], ['galleryId' => null]);
    json_out(['ok' => true]);
});

route('POST', '/admin/galleries/(g[0-9a-z]{10})/email', function ($id) {
    $u = require_user();
    $g = gallery_owned($u, $id);
    if (!mail_enabled()) fail('El correo no está configurado en el servidor. Comparte el link por WhatsApp.');
    $to = str_in(body(), 'email', 200) ?: ($g['clientEmail'] ?? '');
    if (!filter_var($to, FILTER_VALIDATE_EMAIL)) fail('Escribe el correo del cliente.');
    $e = fn($s) => htmlspecialchars((string)$s);
    $ok = mail_send($to, "Tu galería está lista: {$g['title']}", mail_layout(
        'Tu galería está lista',
        "<p>Hola {$e(explode(' ', $g['clientName'])[0])}, ya puedes ver y descargar tus fotos de <b>{$e($g['title'])}</b>.</p>" . ($g['message'] ? "<p>{$e($g['message'])}</p>" : ''),
        'Ver mi galería', app_url() . "/g/" . gallery_short($g), $e($u['displayName']) . ' · enviado con focuss.online'
    ), $u['contactEmail'] ?? null, $u['displayName']);
    if (!$ok) fail('No se pudo enviar el correo. Revisa la configuración de correo.', 502);
    $g['emailedAt'] = now_iso();
    save_gallery($g);
    json_out(['ok' => true]);
});

route('POST', '/admin/galleries/(g[0-9a-z]{10})/upload', function ($id) {
    $u = require_user();
    $g = gallery_owned($u, $id);
    try { storage_ensure_cors(); } catch (Throwable $e) { error_log('[focuss] CORS: ' . $e->getMessage()); }
    $b = body();
    $name = str_in($b, 'name', 255);
    if ($name === '') fail('Archivo inválido');
    $plan = plan_for($u);
    $quota = $plan['storageGb'] * 1024 ** 3;
    if (storage_used($u['id']) + max(0, (int)($b['size'] ?? 0)) > $quota) {
        fail("Llegaste al límite de {$plan['storageGb']} GB de tu plan {$plan['name']}. Borra archivos o cambia de plan.", 413);
    }
    $fileId = rid();
    $safe = substr(preg_replace('/-+/', '-', preg_replace('/[^\w.-]+/', '-', $name)), -80);
    $key = gallery_prefix($g) . "$fileId-$safe";
    $res = ['fileId' => $fileId, 'key' => $key, 'uploadUrl' => upload_url($key)];
    if (!empty($b['withThumb'])) {
        $res['thumbKey'] = gallery_prefix($g) . "thumbs/$fileId.webp";
        $res['thumbUploadUrl'] = upload_url($res['thumbKey']);
    }
    if (!empty($b['withLarge'])) {
        $res['largeKey'] = gallery_prefix($g) . "large/$fileId.webp";
        $res['largeUploadUrl'] = upload_url($res['largeKey']);
    }
    json_out($res);
});

route('POST', '/admin/galleries/(g[0-9a-z]{10})/files', function ($id) {
    $u = require_user();
    $prefix = null;
    $added = [];
    // Bloquea la fila para que subidas simultáneas no se pisen.
    $pdo = db();
    $pdo->beginTransaction();
    $r = q('SELECT data FROM galleries WHERE id = ? AND user_id = ? FOR UPDATE', [$id, $u['id']])->fetch();
    if (!$r) { $pdo->rollBack(); fail('No encontrada', 404); }
    $g = dec($r['data']);
    $prefix = gallery_prefix($g);
    $existing = array_column($g['files'], 'id');
    foreach (array_slice((array)(body()['files'] ?? []), 0, 200) as $f) {
        $f = (array)$f;
        if (!preg_match('/^[0-9a-z]{10}$/', (string)($f['id'] ?? '')) || in_array($f['id'], $existing, true)) continue;
        if (!str_starts_with((string)($f['key'] ?? ''), $prefix)) continue;
        if (!empty($f['thumbKey']) && !str_starts_with((string)$f['thumbKey'], $prefix)) continue;
        if (!empty($f['largeKey']) && !str_starts_with((string)$f['largeKey'], $prefix)) continue;
        $item = [
            'id' => $f['id'], 'key' => $f['key'], 'thumbKey' => $f['thumbKey'] ?? null, 'largeKey' => $f['largeKey'] ?? null,
            'name' => mb_substr((string)($f['name'] ?? 'archivo'), 0, 255),
            'type' => in_array($f['type'] ?? '', ['image', 'video'], true) ? $f['type'] : 'other',
            'mime' => mb_substr((string)($f['mime'] ?? ''), 0, 120), 'size' => max(0, (int)($f['size'] ?? 0)),
            'width' => isset($f['width']) ? (int)$f['width'] : null, 'height' => isset($f['height']) ? (int)$f['height'] : null,
            'duration' => isset($f['duration']) ? (int)$f['duration'] : null, 'uploadedAt' => now_iso(),
        ];
        $g['files'][] = $item;
        $added[] = $item;
    }
    if (empty($g['coverId'])) foreach ($g['files'] as $f) if ($f['type'] === 'image') { $g['coverId'] = $f['id']; break; }
    $g['updatedAt'] = now_iso();
    q('UPDATE galleries SET data = ? WHERE id = ?', [enc($g), $g['id']]);
    $pdo->commit();
    json_out(['files' => $added]);
});

route('DELETE', '/admin/galleries/(g[0-9a-z]{10})/files', function ($id) {
    $u = require_user();
    $g = gallery_owned($u, $id);
    $fileId = (string)($_GET['fileId'] ?? '');
    $file = null;
    foreach ($g['files'] as $f) if ($f['id'] === $fileId) $file = $f;
    if (!$file) fail('Archivo no encontrado', 404);
    storage_delete($file['key']);
    if (!empty($file['thumbKey'])) storage_delete($file['thumbKey']);
    if (!empty($file['largeKey'])) storage_delete($file['largeKey']);
    $g['files'] = array_values(array_filter($g['files'], fn($f) => $f['id'] !== $fileId));
    if (($g['coverId'] ?? null) === $fileId) {
        $g['coverId'] = null;
        foreach ($g['files'] as $f) if ($f['type'] === 'image') { $g['coverId'] = $f['id']; break; }
    }
    save_gallery($g);
    json_out(['ok' => true]);
});

/* Avisos */
route('GET', '/admin/notifications', function () {
    $u = require_user();
    $rows = q('SELECT id, type, title, body, url, read_at, created_at FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 40', [$u['id']])->fetchAll();
    $unread = (int)q('SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND read_at IS NULL', [$u['id']])->fetch()['n'];
    json_out(['notifications' => array_map(fn($r) => [
        'id' => (int)$r['id'], 'type' => $r['type'], 'title' => $r['title'], 'body' => $r['body'], 'url' => $r['url'],
        'read' => $r['read_at'] !== null, 'createdAt' => str_replace(' ', 'T', $r['created_at']) . 'Z',
    ], $rows), 'unread' => $unread, 'pushDevices' => (int)q('SELECT COUNT(*) AS n FROM push_subscriptions WHERE user_id = ?', [$u['id']])->fetch()['n']]);
});

route('POST', '/admin/notifications/read', function () {
    $u = require_user();
    q('UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL', [sql_date(now_iso()), $u['id']]);
    json_out(['ok' => true]);
});

route('GET', '/push/key', fn() => json_out(['key' => vapid_keys()[1]]));

route('POST', '/admin/push/subscribe', function () {
    $u = require_user();
    $in = body();
    $endpoint = (string)($in['endpoint'] ?? '');
    $keys = (array)($in['keys'] ?? []);
    if (!preg_match('#^https://#', $endpoint) || empty($keys['p256dh']) || empty($keys['auth'])) fail('Suscripción inválida');
    q('INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, created_at) VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE user_id = VALUES(user_id), p256dh = VALUES(p256dh), auth = VALUES(auth)',
        [$u['id'], mb_substr($endpoint, 0, 600), (string)$keys['p256dh'], (string)$keys['auth'], sql_date(now_iso())]);
    notify($u['id'], 'push', 'Avisos activados en este dispositivo', 'Aquí te avisaremos de reservas, pagos y contratos.', '/admin');
    json_out(['ok' => true]);
});

route('DELETE', '/admin/push/subscribe', function () {
    $u = require_user();
    q('DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint = ?', [$u['id'], (string)(body()['endpoint'] ?? '')]);
    json_out(['ok' => true]);
});

/**
 * Recordatorios automáticos. Configurar en hPanel → Avanzado → Cron Jobs, cada hora:
 *   curl -s "https://focuss.online/api/cron?key=LA_CLAVE"   (la clave se ve en el panel Super)
 */
function cron_key(): string { return substr(hmac_sign('cron'), 0, 24); }

route('GET', '/cron', function () {
    if (!hash_equals(cron_key(), (string)($_GET['key'] ?? ''))) fail('Clave inválida', 403);
    $sent = ['tomorrow' => 0, 'overdue' => 0, 'clientEmails' => 0, 'subscriptions' => billing_cron()];
    foreach (q('SELECT data FROM users')->fetchAll() as $r) {
        $u = dec($r['data']);
        if (!empty($u['suspended'])) continue;
        $today = now_in($u['settings']['timeZone'] ?? 'America/Mexico_City')['date'];
        $tomorrow = add_days($today, 1);
        foreach (list_bookings($u['id']) as $b) {
            if (!in_array($b['status'], ['paid', 'confirmed'], true)) continue;
            $balance = max(0, (int)$b['price'] - booking_paid($b));
            if ($b['date'] === $tomorrow && empty($b['remindedAt'])) {
                $b['remindedAt'] = now_iso();
                save_booking($b);
                notify($u['id'], 'reminder', "Mañana: {$b['client']['name']} a las {$b['time']}", "{$b['serviceName']} · {$b['packageName']}" . ($balance ? ' · saldo $' . number_format($balance / 100) : ''), '/admin');
                $sent['tomorrow']++;
                if (function_exists('mail_client_reminder') && mail_client_reminder($u, $b, $balance)) $sent['clientEmails']++;
            }
            if ($b['date'] < $today && $balance > 0 && (empty($b['overdueAt']) || strtotime($b['overdueAt']) < time() - 7 * 86400)) {
                $b['overdueAt'] = now_iso();
                save_booking($b);
                notify($u['id'], 'overdue', "{$b['client']['name']} te debe $" . number_format($balance / 100), "{$b['serviceName']} del " . date_label($b['date']), '/admin');
                $sent['overdue']++;
            }
        }
    }
    json_out(['ok' => true, 'sent' => $sent]);
});

/* Reseñas (aprobar / ocultar / borrar) */
route('PATCH', '/admin/reviews/(r[0-9a-z]{8})', function ($rid) {
    $u = require_user();
    $found = false;
    $u['reviews'] = $u['reviews'] ?? [];
    foreach ($u['reviews'] as &$r) if ($r['id'] === $rid) { $r['approved'] = !empty(body()['approved']); $found = true; }
    unset($r);
    if (!$found) fail('No encontrada', 404);
    save_user($u);
    json_out(['reviews' => $u['reviews']]);
});

route('DELETE', '/admin/reviews/(r[0-9a-z]{8})', function ($rid) {
    $u = require_user();
    $u['reviews'] = array_values(array_filter($u['reviews'] ?? [], fn($r) => $r['id'] !== $rid));
    save_user($u);
    json_out(['reviews' => $u['reviews']]);
});

/* Calendario: feed iCal privado para Google Calendar / Apple / Outlook */
route('POST', '/admin/ical', function () {
    $u = require_user();
    $u['icalToken'] = rid(24);
    save_user($u);
    json_out(['url' => app_url() . "/api/ical/{$u['id']}/{$u['icalToken']}.ics"]);
});

route('GET', '/admin/ical', function () {
    $u = require_user();
    json_out(['url' => !empty($u['icalToken']) ? app_url() . "/api/ical/{$u['id']}/{$u['icalToken']}.ics" : null]);
});

route('GET', '/ical/(u[0-9a-z]{10})/([0-9a-z]{24})\.ics', function ($uid, $token) {
    $u = get_user($uid);
    if (!$u || empty($u['icalToken']) || !hash_equals($u['icalToken'], $token)) fail('No encontrado', 404);
    $tz = $u['settings']['timeZone'];
    $esc = fn($s) => str_replace(["\\", ';', ',', "\n"], ['\\\\', '\;', '\,', '\n'], (string)$s);
    $lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Focuss//focuss.online//ES', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
        'X-WR-CALNAME:' . $esc($u['displayName'] . ' · Focuss'), "X-WR-TIMEZONE:$tz"];
    foreach (list_bookings($u['id']) as $b) {
        if (!in_array($b['status'], ['paid', 'confirmed', 'completed', 'pending'], true)) continue;
        $start = strtotime("{$b['date']} {$b['time']}:00 UTC");
        $fmt = fn($t) => gmdate('Ymd\THis', $t);
        $balance = max(0, (int)$b['price'] - booking_paid($b));
        $desc = "{$b['client']['name']} · {$b['client']['phone']}\n{$b['serviceName']} · {$b['packageName']}" . ($balance ? "\nSaldo: $" . number_format($balance / 100) : "\nLiquidado");
        array_push($lines, 'BEGIN:VEVENT', "UID:{$b['id']}@focuss.online", 'DTSTAMP:' . gmdate('Ymd\THis\Z'),
            "DTSTART;TZID=$tz:" . $fmt($start), "DTEND;TZID=$tz:" . $fmt($start + $b['durationMin'] * 60),
            'SUMMARY:' . $esc(($b['status'] === 'pending' ? '(Pendiente) ' : '') . "{$b['client']['name']} · {$b['serviceName']}"),
            'DESCRIPTION:' . $esc($desc), 'STATUS:' . ($b['status'] === 'pending' ? 'TENTATIVE' : 'CONFIRMED'), 'END:VEVENT');
    }
    $lines[] = 'END:VCALENDAR';
    header('Content-Type: text/calendar; charset=utf-8');
    header('Content-Disposition: inline; filename="focuss.ics"');
    $fold = function (string $l): string {
        $out = '';
        while (strlen($l) > 75) { $c = mb_strcut($l, 0, 74, 'UTF-8'); $out .= $c . "\r\n "; $l = substr($l, strlen($c)); }
        return $out . $l;
    };
    echo implode("\r\n", array_map($fold, $lines)) . "\r\n";
    exit;
});

/* Links de cobro */
route('GET', '/admin/charges', function () {
    $u = require_user();
    json_out(['charges' => array_map('charge_out', list_charges($u['id'])), 'canPayOnline' => can_charge($u), 'hasBank' => !empty($u['bankInfo']['clabe'])]);
});

route('POST', '/admin/charges', function () {
    $u = require_user();
    $in = body();
    $concept = str_in($in, 'concept', 120);
    $b = !empty($in['bookingId']) ? get_booking((string)$in['bookingId']) : null;
    if ($b && $b['userId'] !== $u['id']) $b = null;
    $followBalance = $b && !empty($in['followBalance']);
    $amount = $followBalance ? max(0, (int)$b['price'] - booking_paid($b)) : (int)round(((float)($in['amount'] ?? 0)) * 100);
    if ($concept === '') $concept = $b ? "Saldo · {$b['serviceName']} {$b['packageName']}" : '';
    if ($concept === '') fail('Escribe el concepto del cobro.');
    if ($amount < 1000) fail($followBalance ? 'Esa reserva ya está liquidada.' : 'El monto mínimo es de $10.');
    $c = [
        'id' => 'k' . rid(10),
        'userId' => $u['id'],
        'token' => rid(16, 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'),
        'concept' => $concept,
        'amount' => $amount,
        'currency' => $b['currency'] ?? $u['settings']['currency'],
        'allowPartial' => !empty($in['allowPartial']),
        'bookingId' => $b['id'] ?? null,
        'followBalance' => $followBalance,
        'clientName' => str_in($in, 'clientName', 120) ?: ($b['client']['name'] ?? ''),
        'clientPhone' => str_in($in, 'clientPhone', 40) ?: ($b['client']['phone'] ?? ''),
        'clientEmail' => str_in($in, 'clientEmail', 200) ?: ($b['client']['email'] ?? ''),
        'dueDate' => preg_match('/^\d{4}-\d{2}-\d{2}$/', (string)($in['dueDate'] ?? '')) ? $in['dueDate'] : null,
        'status' => 'open',
        'payments' => [],
        'createdAt' => now_iso(),
    ];
    if ($c['clientName'] === '') fail('Escribe el nombre del cliente.');
    save_charge($c);
    json_out(['charge' => charge_out($c)]);
});

/** Registrar un pago recibido por fuera (efectivo o transferencia). */
route('POST', '/admin/charges/(k[0-9a-z]{10})/payments', function ($id) {
    $u = require_user();
    $c = get_charge($id);
    if (!$c || $c['userId'] !== $u['id']) fail('No encontrado', 404);
    $in = body();
    $amount = (int)round(((float)($in['amount'] ?? 0)) * 100);
    if ($amount <= 0) fail('Escribe un monto mayor a cero.');
    $method = in_array($in['method'] ?? '', ['efectivo', 'transferencia', 'tarjeta', 'otro'], true) ? $in['method'] : 'transferencia';
    $c = record_charge_payment($c, $amount, 'm_' . rid(8), $method);
    json_out(['charge' => charge_out($c)]);
});

route('PATCH', '/admin/charges/(k[0-9a-z]{10})', function ($id) {
    $u = require_user();
    $c = get_charge($id);
    if (!$c || $c['userId'] !== $u['id']) fail('No encontrado', 404);
    $in = body();
    if (array_key_exists('cancelled', $in)) $c['status'] = $in['cancelled'] ? 'cancelled' : 'open';
    save_charge($c);
    json_out(['charge' => charge_out($c)]);
});

route('DELETE', '/admin/charges/(k[0-9a-z]{10})', function ($id) {
    $u = require_user();
    $c = get_charge($id);
    if (!$c || $c['userId'] !== $u['id']) fail('No encontrado', 404);
    if (!empty($c['payments'])) fail('Tiene pagos registrados. Cancélalo en lugar de borrarlo.');
    q('DELETE FROM charges WHERE id = ?', [$id]);
    json_out(['ok' => true]);
});

/** Página pública del link de cobro. */
route('GET', '/p/([A-Za-z0-9]{16})', function ($token) {
    $c = get_charge_by_token($token);
    if (!$c) fail('Link no válido', 404);
    $u = get_user($c['userId']);
    if (!$u) fail('Link no válido', 404);
    if (!empty($_GET['session_id'])) {
        try { $c = confirm_charge_checkout($u, $c, (string)$_GET['session_id']); } catch (Throwable $e) { error_log('[focuss] cobro: ' . $e->getMessage()); }
    }
    if (empty($c['viewedAt'])) {
        $c['viewedAt'] = now_iso();
        save_charge($c);
    }
    $bank = $u['bankInfo'] ?? [];
    json_out([
        'charge' => charge_out($c, false),
        'studio' => ['displayName' => $u['displayName'], 'handle' => $u['handle'], 'whatsapp' => $u['whatsapp'] ?? ''] + profile_images($u),
        'canPayOnline' => can_charge($u),
        'bank' => !empty($bank['clabe']) ? array_intersect_key($bank, ['bank' => 1, 'holder' => 1, 'clabe' => 1]) : null,
        'manual' => manual_pay_info($u),
    ]);
});

route('POST', '/p/([A-Za-z0-9]{16})/pay', function ($token) {
    $c = get_charge_by_token($token);
    if (!$c) fail('Link no válido', 404);
    $u = get_user($c['userId']);
    $st = charge_state($c);
    if ($st['status'] === 'cancelled') fail('Este cobro fue cancelado.');
    if ($st['remaining'] <= 0) fail('Este cobro ya está pagado.');
    $amount = $st['remaining'];
    if (!empty($c['allowPartial']) && isset(body()['amount'])) {
        $amount = (int)round(((float)body()['amount']) * 100);
        if ($amount < 1000) fail('El abono mínimo es de $10.');
        if ($amount > $st['remaining']) fail('El abono no puede ser mayor a lo pendiente.');
    }
    json_out(['url' => charge_checkout($u, $c, $amount)]);
});

route('POST', '/p/([A-Za-z0-9]{16})/demo-pay', function ($token) {
    if (!demo_payments()) fail('No disponible', 404);
    $c = get_charge_by_token($token);
    if (!$c) fail('Link no válido', 404);
    $amount = min((int)(body()['amount'] ?? 0), charge_state($c)['remaining']);
    if ($amount > 0) record_charge_payment($c, $amount, 'demo_' . rid(8), 'en línea');
    json_out(['ok' => true]);
});

/* Suscripción del fotógrafo a Focuss */
route('GET', '/admin/billing', function () {
    $u = require_user();
    if (!empty($_GET['session_id'])) {
        try { $u = billing_confirm($u, (string)$_GET['session_id']); } catch (Throwable $e) { error_log('[focuss] billing confirm: ' . $e->getMessage()); }
    }
    $p = $u['plan'] ?? [];
    json_out([
        'plan' => plan_for($u),
        'enabled' => billing_enabled(),
        'plans' => array_values(array_filter(plans(), fn($x) => (int)$x['monthly'] > 0)),
        'founderLeft' => max(0, FOUNDER_SLOTS - founder_used()),
        'subscription' => ($p['source'] ?? '') === 'stripe' ? ['status' => $p['status'] ?? null, 'cycle' => $p['cycle'] ?? 'monthly', 'cancelAtPeriodEnd' => !empty($p['cancelAtPeriodEnd']), 'renewsOn' => $p['until'] ?? null, 'planId' => $p['id']] : null,
        'usageBytes' => storage_used($u['id']),
    ]);
});

route('POST', '/admin/billing/checkout', function () {
    $u = require_user();
    if (is_super($u)) fail('El super admin no necesita plan.');
    $in = body();
    json_out(['url' => billing_checkout($u, (string)($in['plan'] ?? ''), ($in['cycle'] ?? '') === 'yearly' ? 'yearly' : 'monthly')]);
});

route('POST', '/admin/billing/portal', function () {
    $u = require_user();
    $customer = $u['plan']['customerId'] ?? null;
    if (!billing_enabled() || !$customer) fail('No tienes una suscripción con tarjeta.');
    $s = stripe_api(platform_key(), 'POST', 'billing_portal/sessions', ['customer' => $customer, 'return_url' => app_url() . '/admin/plan']);
    json_out(['url' => $s['url']]);
});

route('POST', '/stripe/webhook', fn() => handle_billing_webhook());

/* Stripe de la plataforma (super admin) */
route('GET', '/super/billing', function () {
    require_super();
    $key = platform_key();
    $subs = ['active' => 0, 'mrr' => 0];
    foreach (q('SELECT data FROM users')->fetchAll() as $r) {
        $p = dec($r['data'])['plan'] ?? [];
        if (($p['source'] ?? '') !== 'stripe' || !in_array($p['status'] ?? '', ['active', 'trialing', 'past_due'], true)) continue;
        $subs['active']++;
        $plan = plan_by_id($p['id']);
        $subs['mrr'] += ($p['cycle'] ?? '') === 'yearly' ? (int)round($plan['yearly'] / 12 * 100) : (int)$plan['monthly'] * 100;
    }
    json_out([
        'connected' => (bool)$key,
        'hint' => $key ? substr($key, 0, 8) . '…' . substr($key, -4) : null,
        'mode' => $key ? (str_contains($key, '_test_') ? 'test' : 'live') : null,
        'hasWebhook' => (bool)platform_webhook_secret(),
        'webhookUrl' => app_url() . '/api/stripe/webhook',
        'founderUsed' => founder_used(),
        'founderSlots' => FOUNDER_SLOTS,
        'subscribers' => $subs['active'],
        'mrr' => $subs['mrr'],
    ]);
});

route('PUT', '/super/billing', function () {
    require_super();
    $in = body();
    $cur = platform_billing();
    $secret = trim((string)($in['secret'] ?? ''));
    $webhook = trim((string)($in['webhook'] ?? ''));
    if ($secret !== '') {
        if (!preg_match('/^(sk|rk)_(live|test)_[A-Za-z0-9]{10,}$/', $secret)) fail('Esa no parece una clave secreta de Stripe (empieza con sk_live_ o sk_test_).');
        try { stripe_api($secret, 'GET', 'balance'); } catch (Throwable $e) { fail('Stripe rechazó la clave: ' . $e->getMessage()); }
        $cur['secret'] = encrypt_secret($secret);
    }
    if ($webhook !== '') {
        if (!str_starts_with($webhook, 'whsec_')) fail('El secreto del webhook empieza con whsec_.');
        $cur['webhook'] = encrypt_secret($webhook);
    }
    app_setting('platform_stripe', json_encode($cur));
    json_out(['ok' => true]);
});

route('DELETE', '/super/billing', function () {
    require_super();
    app_setting('platform_stripe', '{}');
    json_out(['ok' => true]);
});

// ---- Correos de la plataforma (super admin) ----
route('GET', '/super/mail', function () {
    require_super();
    $raw = mail_accounts_raw();
    $out = [];
    foreach (MAIL_ACCOUNTS as $k) {
        $a = $raw[$k] ?? null;
        $cfg = mail_cfg($k);
        $out[$k] = [
            'from' => $a['from'] ?? '', 'fromName' => $a['fromName'] ?? '', 'host' => $a['host'] ?? 'smtp.hostinger.com',
            'port' => (int)($a['port'] ?? 465), 'user' => $a['user'] ?? '', 'hasPass' => !empty($a['pass']),
            'source' => $a && !empty($a['from']) ? 'panel' : ($cfg ? ($k === 'notifications' ? 'config' : 'notifications') : 'none'),
            'effective' => $cfg['from'] ?? null,
        ];
    }
    json_out(['accounts' => $out, 'domain' => parse_url(app_url(), PHP_URL_HOST)]);
});

route('PUT', '/super/mail', function () {
    require_super();
    $in = body();
    $k = (string)($in['account'] ?? '');
    if (!in_array($k, MAIL_ACCOUNTS, true)) fail('Cuenta no válida.');
    $from = strtolower(str_in($in, 'from', 120));
    if (!filter_var($from, FILTER_VALIDATE_EMAIL)) fail('Escribe un correo válido (ej. cotizaciones@focuss.online).');
    $host = str_in($in, 'host', 120);
    if ($host !== '' && !preg_match('/^[a-z0-9.-]+$/i', $host)) fail('Servidor SMTP no válido.');
    $port = (int)($in['port'] ?? 465);
    if (!in_array($port, [465, 587, 25, 2525], true)) fail('Puerto no válido (465 o 587).');
    $raw = mail_accounts_raw();
    $cur = $raw[$k] ?? [];
    $pass = (string)($in['pass'] ?? '');
    $raw[$k] = [
        'from' => $from, 'fromName' => str_in($in, 'fromName', 80) ?: 'Focuss', 'host' => $host ?: 'smtp.hostinger.com', 'port' => $port,
        'user' => strtolower(str_in($in, 'user', 120)) ?: $from,
        'pass' => $pass !== '' ? encrypt_secret($pass) : ($cur['pass'] ?? ''),
    ];
    app_setting('mail_accounts', json_encode($raw));
    json_out(['ok' => true]);
});

route('DELETE', '/super/mail/(notifications|quotes)', function ($k) {
    require_super();
    $raw = mail_accounts_raw();
    unset($raw[$k]);
    app_setting('mail_accounts', json_encode($raw));
    json_out(['ok' => true]);
});

route('POST', '/super/mail/test', function () {
    $sa = require_super();
    $in = body();
    $k = in_array($in['account'] ?? '', MAIL_ACCOUNTS, true) ? $in['account'] : 'notifications';
    $to = strtolower(str_in($in, 'to', 200));
    if (!filter_var($to, FILTER_VALIDATE_EMAIL)) fail('Escribe a qué correo mandar la prueba.');
    if (!mail_enabled($k)) fail('Primero guarda la cuenta.');
    try {
        $ok = mail_send($to, 'Prueba de correo · Focuss', mail_layout('¡Funciona!', '<p>Este correo salió de <b>' . htmlspecialchars(mail_cfg($k)['from']) . '</b>.</p>'), null, null, $k, [], true);
    } catch (Throwable $e) {
        fail('No se pudo enviar: ' . $e->getMessage(), 502);
    }
    if (!$ok) fail('El servidor no aceptó el correo.', 502);
    json_out(['ok' => true]);
});

// ---- Cotizaciones por correo (fotógrafo) ----
route('POST', '/admin/quotes/email', function () {
    $u = require_user();
    $in = body();
    $to = strtolower(str_in($in, 'to', 200));
    if (!filter_var($to, FILTER_VALIDATE_EMAIL)) fail('Escribe el correo del cliente.');
    if (!mail_enabled('quotes')) fail('El correo de cotizaciones aún no está configurado. Mándala por WhatsApp o descarga el PDF.');
    $text = mb_substr(trim((string)($in['text'] ?? '')), 0, 4000);
    if ($text === '') fail('La cotización está vacía.');
    $pdf = null;
    if (!empty($in['pdf'])) {
        $pdf = base64_decode((string)$in['pdf'], true);
        if ($pdf === false || !str_starts_with($pdf, '%PDF') || strlen($pdf) > 4 * 1024 * 1024) fail('PDF no válido.');
    }
    // Límite diario para que nadie use el correo de la plataforma para spam.
    $day = gmdate('Y-m-d');
    $sent = ($u['quoteMail']['day'] ?? '') === $day ? (int)$u['quoteMail']['count'] : 0;
    if ($sent >= 40) fail('Llegaste al límite de 40 cotizaciones por correo hoy.', 429);
    $found = find_package($u['services'], str_in($in, 'packageId', 60));
    $link = $found ? app_url() . "/{$u['handle']}?paquete={$found[1]['id']}" : app_url() . "/{$u['handle']}";
    try {
        $ok = mail_quote($u, $to, str_in($in, 'clientName', 100), $text, $link, $pdf, true);
    } catch (Throwable $e) {
        fail('No se pudo enviar el correo. Intenta de nuevo o mándala por WhatsApp.', 502);
    }
    if (!$ok) fail('No se pudo enviar el correo.', 502);
    $u['quoteMail'] = ['day' => $day, 'count' => $sent + 1];
    save_user($u);
    json_out(['ok' => true, 'from' => mail_cfg('quotes')['from']]);
});

route('GET', '/admin/payments', function () {
    $u = require_user();
    json_out(['connected' => !empty($u['stripe']['secret']), 'hint' => $u['stripe']['hint'] ?? null, 'mode' => $u['stripe']['mode'] ?? null, 'demo' => demo_payments()]);
});

route('PUT', '/admin/payments', function () {
    $u = require_user();
    $secret = trim((string)(body()['secret'] ?? ''));
    if (!preg_match('/^(sk|rk)_(live|test)_[A-Za-z0-9]{10,}$/', $secret)) fail('Pega tu clave secreta de Stripe (empieza con sk_live_ o rk_live_).');
    try {
        stripe_api($secret, 'GET', 'checkout/sessions', ['limit' => 1]);
    } catch (Throwable $e) {
        fail('Stripe rechazó la clave: ' . $e->getMessage());
    }
    $u['stripe'] = ['secret' => encrypt_secret($secret), 'hint' => substr($secret, 0, 8) . '…' . substr($secret, -4), 'mode' => str_contains($secret, '_live_') ? 'live' : 'test', 'connectedAt' => now_iso()];
    save_user($u);
    json_out(['connected' => true, 'hint' => $u['stripe']['hint'], 'mode' => $u['stripe']['mode']]);
});

route('DELETE', '/admin/payments', function () {
    $u = require_user();
    unset($u['stripe']);
    save_user($u);
    json_out(['connected' => false]);
});

route('GET', '/admin/profile', function () {
    $u = require_user();
    json_out(['profile' => public_profile($u), 'images' => profile_images($u), 'defaultContract' => DEFAULT_CONTRACT]);
});

route('PATCH', '/admin/profile', function () {
    $u = require_user();
    $next = clean_profile(body(), $u);
    save_user($next);
    $next = normalize_user($next);
    json_out(['profile' => public_profile($next), 'images' => profile_images($next)]);
});

route('POST', '/admin/profile/image', function () {
    $u = require_user();
    $kind = (string)(body()['kind'] ?? '');
    if (!in_array($kind, ['avatar', 'cover', 'package'], true)) fail('Tipo inválido');
    try { storage_ensure_cors(); } catch (Throwable $e) { error_log('[focuss] CORS: ' . $e->getMessage()); }
    $key = "profiles/{$u['id']}/$kind-" . rid() . '.webp';
    json_out(['key' => $key, 'uploadUrl' => upload_url($key)]);
});

/* Super admin */

route('GET', '/super/users', function () {
    require_super();
    $counts = ['bookings' => [], 'galleries' => []];
    foreach (q('SELECT user_id, COUNT(*) AS n FROM bookings GROUP BY user_id')->fetchAll() as $r) $counts['bookings'][$r['user_id']] = (int)$r['n'];
    foreach (q('SELECT user_id, COUNT(*) AS n FROM galleries GROUP BY user_id')->fetchAll() as $r) $counts['galleries'][$r['user_id']] = (int)$r['n'];
    $rows = [];
    foreach (q('SELECT data FROM users ORDER BY created_at DESC')->fetchAll() as $r) {
        $u = dec($r['data']);
        $rows[] = [
            'id' => $u['id'], 'handle' => $u['handle'], 'displayName' => $u['displayName'], 'kind' => $u['kind'],
            'email' => $u['email'], 'createdAt' => $u['createdAt'], 'suspended' => !empty($u['suspended']),
            'isSuper' => is_super($u), 'bookings' => $counts['bookings'][$u['id']] ?? 0, 'galleries' => $counts['galleries'][$u['id']] ?? 0,
            'plan' => plan_for($u), 'usageBytes' => storage_used($u['id']),
        ];
    }
    json_out(['users' => $rows, 'plans' => plans(), 'cronUrl' => app_url() . '/api/cron?key=' . cron_key()]);
});

route('POST', '/super/users', function () {
    require_super();
    $b = body();
    $name = str_in($b, 'displayName', 80);
    $handle = strtolower(str_in($b, 'handle', 40));
    $email = strtolower(str_in($b, 'email', 200));
    $password = (string)($b['password'] ?? '');
    if (mb_strlen($name) < 2 || !filter_var($email, FILTER_VALIDATE_EMAIL)) fail('Revisa el nombre y el correo.');
    if ($password !== '' && strlen($password) < 8) fail('La contraseña debe tener al menos 8 caracteres.');
    if (!valid_handle($handle)) fail('Link inválido. Usa 3–30 letras, números o guiones.');
    if (handle_taken($handle)) fail('Ese link ya está en uso.', 409);
    if ($email === strtolower(sa()['email'] ?? '') || get_user_by_email($email)) fail('Ya existe una cuenta con ese correo.', 409);
    $payment = ($b['payment'] ?? '') === 'link' ? 'link' : 'manual';
    $planId = (string)($b['plan'] ?? 'trial');
    if (!in_array($planId, array_column(plans(), 'id'), true)) fail('Plan inválido');
    if ($payment === 'link') check_pay_link($planId);
    $password = $password ?: temp_password();
    $u = build_user($name, (string)($b['kind'] ?? 'personal'), $handle, $email, $password);
    // Pago manual: el plan queda activo desde hoy. Link: empieza en prueba y se activa al pagar.
    if ($payment === 'manual' && $planId !== 'trial') $u = grant_manual_plan($u, $planId, $b['months'] ?? 1);
    insert_user($u);
    $payLink = null;
    $payLinkError = null;
    if ($payment === 'link') {
        try { $payLink = billing_checkout($u, $planId, ($b['cycle'] ?? '') === 'yearly' ? 'yearly' : 'monthly', true); }
        catch (Throwable $e) { $payLinkError = $e->getMessage(); }
    }
    json_out([
        'user' => ['id' => $u['id'], 'handle' => $u['handle'], 'displayName' => $u['displayName'], 'kind' => $u['kind'], 'email' => $u['email'], 'createdAt' => $u['createdAt']],
        'password' => $password, 'plan' => plan_for($u), 'payLink' => $payLink, 'payLinkError' => $payLinkError,
    ]);
});

route('PATCH', '/super/users/(u[0-9a-z]{10})', function ($id) {
    require_super();
    $u = get_user($id);
    if (!$u) fail('No encontrado', 404);
    $in = body();
    if (array_key_exists('suspended', $in)) {
        if (is_super($u)) fail('No puedes desactivar al super admin.');
        $u['suspended'] = !empty($in['suspended']);
    }
    if (isset($in['plan'])) {
        $pid = (string)$in['plan'];
        if (!in_array($pid, array_column(plans(), 'id'), true)) fail('Plan inválido');
        if (isset($in['months'])) $u = grant_manual_plan($u, $pid, $in['months']);
        else {
            $until = preg_match('/^\d{4}-\d{2}-\d{2}$/', (string)($in['until'] ?? '')) ? $in['until'] : null;
            $u['plan'] = array_merge($u['plan'] ?? [], ['id' => $pid, 'until' => $until]);
        }
    }
    save_user($u);
    json_out(['ok' => true, 'plan' => plan_for($u)]);
});

/** Link de pago con tarjeta para activar (o renovar) el plan de un usuario. */
route('POST', '/super/users/(u[0-9a-z]{10})/pay-link', function ($id) {
    require_super();
    $u = get_user($id);
    if (!$u) fail('No encontrado', 404);
    if (is_super($u)) fail('El super admin no necesita plan.');
    $in = body();
    $planId = (string)($in['plan'] ?? '');
    check_pay_link($planId);
    json_out(['url' => billing_checkout($u, $planId, ($in['cycle'] ?? '') === 'yearly' ? 'yearly' : 'monthly', true)]);
});

route('POST', '/super/users/(u[0-9a-z]{10})/password', function ($id) {
    require_super();
    $u = get_user($id);
    if (!$u) fail('No encontrado', 404);
    if (is_super($u)) fail('La contraseña del super admin se cambia en api/config.php.');
    $password = temp_password();
    $u['passwordHash'] = password_hash($password, PASSWORD_DEFAULT);
    save_user($u);
    json_out(['password' => $password]);
});

/* ───────────── Despacho ───────────── */

foreach ($routes as [$m, $re, $fn]) {
    if ($m === $method && preg_match($re, $path, $mm)) {
        array_shift($mm);
        $fn(...$mm);
        exit;
    }
}
fail('Ruta no encontrada', 404);
