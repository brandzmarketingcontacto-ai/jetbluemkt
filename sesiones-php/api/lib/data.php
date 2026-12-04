<?php
/** Modelo: usuarios, reservas, entregas y disponibilidad. Mismo formato JSON que usa el frontend. */

const RESERVED_HANDLES = ['admin', 'api', 'g', 'c', 'p', 'cobros', 'olvide', 'restablecer', 'entrar', 'registro', 'salir', 'pago-demo', 'reservar', 'login', 'signup',
    'app', 'ayuda', 'precios', 'terminos', 'privacidad', 'static', 'public', 'assets', 'storage', 'favicon.ico',
    'robots.txt', 'sitemap.xml', 'index.html', 'index.php'];
const CURRENCIES = ['mxn', 'usd', 'eur', 'cop', 'ars', 'clp', 'pen', 'gtq', 'crc', 'dop', 'uyu', 'bob', 'pyg'];

function valid_handle(string $h): bool
{
    return (bool)preg_match('/^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])$/', $h) && !in_array($h, RESERVED_HANDLES, true);
}

function default_settings(): array
{
    return [
        'payOptions' => ['deposit' => true, 'full' => true, 'later' => false],
        'timeZone' => 'America/Mexico_City',
        'currency' => 'mxn',
        'depositPercent' => 30,
        'holdMinutes' => 30,
        'bufferMin' => 30,
        'slotStepMin' => 30,
        'minLeadHours' => 24,
        'horizonDays' => 90,
        'hours' => ['0' => null, '1' => ['09:00', '19:00'], '2' => ['09:00', '19:00'], '3' => ['09:00', '19:00'],
            '4' => ['09:00', '19:00'], '5' => ['09:00', '19:00'], '6' => ['10:00', '16:00']],
        'blockedDates' => [],
    ];
}

function default_services(): array
{
    return [
        ['id' => 'foto', 'name' => 'Fotografía', 'description' => 'Retrato, marca personal, producto y editorial.', 'packages' => [
            ['id' => 'foto-esencial', 'name' => 'Esencial', 'durationMin' => 60, 'price' => 180000, 'features' => ['1 hora de sesión', '20 fotos editadas', 'Entrega en 5 días']],
            ['id' => 'foto-editorial', 'name' => 'Editorial', 'durationMin' => 120, 'price' => 320000, 'popular' => true, 'features' => ['2 horas de sesión', '50 fotos editadas', '2 cambios de look']],
        ]],
        ['id' => 'video', 'name' => 'Video', 'description' => 'Reels, contenido de marca y eventos.', 'packages' => [
            ['id' => 'video-reel', 'name' => 'Reel', 'durationMin' => 60, 'price' => 250000, 'features' => ['1 hora de grabación', '1 reel vertical 60s', 'Música licenciada']],
            ['id' => 'video-historia', 'name' => 'Historia', 'durationMin' => 180, 'price' => 650000, 'popular' => true, 'features' => ['3 horas de grabación', 'Video 2–3 min', '3 reels verticales']],
        ]],
    ];
}

const DEFAULT_CONTRACT = "CONTRATO DE PRESTACIÓN DE SERVICIOS FOTOGRÁFICOS\n\n"
    . "Entre {estudio} (\"el estudio\") y {cliente} (\"el cliente\").\n\n"
    . "1. Servicio. {servicio} · paquete {paquete}, el {fecha} a las {hora}.\n"
    . "2. Precio. El precio total es de {precio}. El cliente ha pagado {pagado} y el saldo de {saldo} se cubre a más tardar el día de la sesión.\n"
    . "3. Cambios de fecha. Se puede reprogramar sin costo avisando con al menos 48 horas. El anticipo no es reembolsable.\n"
    . "4. Entrega. Las fotos editadas se entregan en una galería privada en línea en el plazo indicado en el paquete.\n"
    . "5. Uso de imágenes. El cliente puede usar las fotos para fines personales. El estudio puede usar una selección en su portafolio y redes, salvo que el cliente indique lo contrario por escrito.\n"
    . "6. Cancelación. Si el estudio no puede asistir por causa de fuerza mayor, devolverá el 100% de lo pagado o reprogramará la sesión.\n\n"
    . "Al firmar, ambas partes aceptan estos términos.";

/* ───────────── Planes ─────────────
 * Precios en pesos (MXN, sin centavos). Se pueden cambiar en config.php → 'plans'.
 */
function default_plans(): array
{
    return [
        ['id' => 'gratis', 'name' => 'Gratis', 'monthly' => 0, 'yearly' => 0, 'storageGb' => 5, 'maxGalleries' => 1,
            'features' => ['1 galería activa con 5 GB', 'Tu página de reservas y tarjeta digital', 'Agenda con o sin pago', 'Para siempre, sin tarjeta']],
        ['id' => 'trial', 'name' => 'Prueba gratis', 'monthly' => 0, 'yearly' => 0, 'storageGb' => 150, 'days' => 14, 'public' => false,
            'features' => ['14 días con todo lo del plan Fundador']],
        ['id' => 'fundador', 'name' => 'Fundador', 'monthly' => 99, 'yearly' => 990, 'storageGb' => 150, 'badge' => 'Primeros 50 estudios', 'highlight' => true,
            'regularMonthly' => 189, 'regularYearly' => 1890,
            'features' => ['Galerías con 150 GB para fotos y videos', 'Eventos y clientes ilimitados', 'Cobros en línea: anticipo, abonos y saldo', 'Galería bloqueada hasta que te liquiden', 'Contratos que tu cliente firma desde el celular', 'Abonos, gastos, ganancia real y socios', 'Cotizaciones y recordatorios por WhatsApp', 'Avisos en tu celular', 'Precio congelado para siempre']],
        ['id' => 'pro', 'name' => 'Pro', 'monthly' => 189, 'yearly' => 1890, 'storageGb' => 300,
            'features' => ['Galerías con 300 GB', 'Todo lo del plan Fundador', 'Links para wedding planners con comisión', 'Venta de fotos extra en la galería', 'Soporte por WhatsApp']],
        ['id' => 'estudio', 'name' => 'Estudio', 'monthly' => 349, 'yearly' => 3490, 'storageGb' => 1000,
            'features' => ['Galerías con 1 TB', 'Todo lo del plan Pro', 'Ideal para bodas y video', 'Soporte prioritario']],
    ];
}

function plans(): array
{
    $custom = config()['plans'] ?? null;
    return is_array($custom) && $custom ? $custom : default_plans();
}

function plan_by_id(string $id): array
{
    foreach (plans() as $p) if ($p['id'] === $id) return $p;
    return plans()[0];
}

/** Plan vigente. Si la prueba o el plan pagado vencen, la cuenta pasa al plan Gratis. */
function plan_info(array $u): array
{
    $plan = $u['plan'] ?? ['id' => 'trial', 'until' => gmdate('Y-m-d', strtotime($u['createdAt'] ?? 'now') + 14 * 86400)];
    $p = plan_by_id((string)$plan['id']);
    $until = $plan['until'] ?? null;
    $daysLeft = $until ? (int)ceil((strtotime("$until 23:59:59 UTC") - time()) / 86400) : null;
    $endedFrom = null;
    if ($daysLeft !== null && $daysLeft < 0 && $p['id'] !== 'gratis') {
        $endedFrom = $p['name'];
        $p = plan_by_id('gratis');
        $until = null;
        $daysLeft = null;
    }
    return [
        'id' => $p['id'], 'name' => $p['name'], 'storageGb' => (int)$p['storageGb'], 'until' => $until,
        'daysLeft' => $daysLeft, 'expired' => false, 'trial' => $p['id'] === 'trial', 'free' => $p['id'] === 'gratis',
        'maxGalleries' => $p['maxGalleries'] ?? null, 'endedFrom' => $endedFrom,
        'billing' => ($plan['source'] ?? '') === 'stripe' ? [
            'status' => $plan['status'] ?? null, 'cycle' => $plan['cycle'] ?? 'monthly', 'cancelAtPeriodEnd' => !empty($plan['cancelAtPeriodEnd']),
        ] : null,
    ];
}

function storage_used(string $userId): int
{
    $total = 0;
    foreach (q('SELECT data FROM galleries WHERE user_id = ?', [$userId])->fetchAll() as $r) {
        foreach (dec($r['data'])['files'] ?? [] as $f) $total += (int)($f['size'] ?? 0);
    }
    return $total;
}

/* ───────────── Usuarios ───────────── */

function build_user(string $name, string $kind, string $handle, string $email, string $password): array
{
    $email = strtolower($email);
    return [
        'id' => 'u' . rid(),
        'handle' => $handle,
        'displayName' => $name,
        'kind' => $kind === 'brand' ? 'brand' : 'personal',
        'bio' => '', 'city' => '',
        'contactEmail' => str_contains($email, '@') ? $email : '',
        'phone' => '', 'instagram' => '', 'whatsapp' => '', 'links' => [],
        'settings' => default_settings(),
        'services' => default_services(),
        'email' => $email,
        'passwordHash' => password_hash($password, PASSWORD_DEFAULT),
        'createdAt' => now_iso(),
        'plan' => ['id' => 'trial', 'until' => gmdate('Y-m-d', time() + 14 * 86400)],
    ];
}

function normalize_user(?array $u): ?array
{
    if (!$u) return null;
    $u['whatsapp'] = $u['whatsapp'] ?? '';
    $u['links'] = $u['links'] ?? [];
    $u['settings']['hours'] = (object)($u['settings']['hours'] ?? []);
    return $u;
}

function get_user(string $id): ?array
{
    if (!preg_match('/^u[0-9a-z]{10}$/', $id)) return null;
    $r = q('SELECT data FROM users WHERE id = ?', [$id])->fetch();
    return $r ? normalize_user(dec($r['data'])) : null;
}

function get_user_by_handle(string $handle, bool $includeSuspended = false): ?array
{
    $r = q('SELECT data FROM users WHERE handle = ?', [strtolower($handle)])->fetch();
    $u = $r ? normalize_user(dec($r['data'])) : null;
    return $u && ($includeSuspended || empty($u['suspended'])) ? $u : null;
}

function get_user_by_email(string $email): ?array
{
    $r = q('SELECT data FROM users WHERE email = ?', [strtolower(trim($email))])->fetch();
    return $r ? normalize_user(dec($r['data'])) : null;
}

function handle_taken(string $handle, ?string $exceptId = null): bool
{
    $r = q('SELECT id FROM users WHERE handle = ?', [$handle])->fetch();
    return $r && $r['id'] !== $exceptId;
}

function insert_user(array $u): void
{
    q('INSERT INTO users (id, handle, email, data, created_at) VALUES (?, ?, ?, ?, ?)',
        [$u['id'], $u['handle'], $u['email'], enc($u), sql_date($u['createdAt'])]);
}

function save_user(array $u): void
{
    q('UPDATE users SET handle = ?, email = ?, data = ? WHERE id = ?', [$u['handle'], $u['email'], enc($u), $u['id']]);
}

/** Datos públicos (sin correo de acceso, contraseña ni estado interno). */
function public_profile(array $u): array
{
    unset($u['email'], $u['passwordHash'], $u['createdAt'], $u['suspended'], $u['plan'], $u['stripe'], $u['push'], $u['icalToken'], $u['quoteMail']);
    return $u;
}

/** Perfil que ve el público: sin datos internos (socios, planners, contrato). */
function visitor_profile(array $u): array
{
    $p = public_profile($u);
    unset($p['partners'], $p['planners'], $p['contractTemplate'], $p['bankInfo']);
    $p['reviews'] = array_values(array_map(fn($r) => ['name' => $r['name'], 'rating' => $r['rating'], 'text' => $r['text'], 'createdAt' => $r['createdAt']],
        array_filter($u['reviews'] ?? [], fn($r) => !empty($r['approved']))));
    $p['hasOnlinePayments'] = function_exists('can_charge') && can_charge($u);
    $p['manualPay'] = !$p['hasOnlinePayments'] && function_exists('manual_pay_info') && manual_pay_info($u) !== null;
    if (!$p['hasOnlinePayments'] && !$p['manualPay']) $p['settings']['payOptions'] = ['deposit' => false, 'full' => false, 'later' => true];
    return $p;
}

/** Wedding planner por código (para links con comisión incluida). */
function planner_by_code(array $u, string $code): ?array
{
    foreach ($u['planners'] ?? [] as $p) if (strcasecmp($p['code'], $code) === 0) return $p;
    return null;
}

/** Precio con la comisión del planner incluida (redondeado a pesos). */
function with_markup(int $price, ?array $planner): int
{
    if (!$planner) return $price;
    return (int)(round($price * (1 + $planner['percent'] / 100) / 100) * 100);
}

function profile_images(array $u): array
{
    $week = 60 * 60 * 24 * 7;
    return [
        'avatarUrl' => !empty($u['avatarKey']) ? download_url($u['avatarKey'], null, $week) : null,
        'coverUrl' => !empty($u['coverKey']) ? download_url($u['coverKey'], null, $week) : null,
        'packages' => (object)array_reduce($u['services'] ?? [], function ($acc, $s) use ($week) {
            foreach ($s['packages'] as $p) if (!empty($p['image'])) $acc[$p['id']] = download_url($p['image'], null, $week);
            return $acc;
        }, []),
    ];
}

function find_package(array $services, string $packageId): ?array
{
    foreach ($services as $s) foreach ($s['packages'] as $p) if ($p['id'] === $packageId) return [$s, $p];
    return null;
}

function enabled_pay_modes(array $settings): array
{
    $modes = array_values(array_filter(['deposit', 'full', 'later'], fn($m) => !empty($settings['payOptions'][$m])));
    return $modes ?: ['later'];
}

function amount_for(string $mode, int $price, int $pct): int
{
    if ($mode === 'full') return $price;
    if ($mode === 'deposit') return (int)round($price * $pct / 100);
    return 0;
}

/* ───────────── Reservas ───────────── */

function new_booking_id(string $userId, string $date): string { return $userId . '-' . str_replace('-', '', $date) . '-' . rid(); }

function save_booking(array $b): void
{
    q('INSERT INTO bookings (id, user_id, date, time, status, data, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE time = VALUES(time), status = VALUES(status), data = VALUES(data)',
        [$b['id'], $b['userId'], $b['date'], $b['time'], $b['status'], enc($b), sql_date($b['createdAt'])]);
}

function get_booking(string $id): ?array
{
    $r = q('SELECT data FROM bookings WHERE id = ?', [$id])->fetch();
    return $r ? dec($r['data']) : null;
}

function update_booking(string $id, array $patch): ?array
{
    $b = get_booking($id);
    if (!$b) return null;
    $b = array_merge($b, $patch);
    save_booking($b);
    return $b;
}

function list_bookings(string $userId, ?string $date = null): array
{
    $rows = $date
        ? q('SELECT data FROM bookings WHERE user_id = ? AND date = ?', [$userId, $date])->fetchAll()
        : q('SELECT data FROM bookings WHERE user_id = ? ORDER BY date, time', [$userId])->fetchAll();
    return array_map(fn($r) => dec($r['data']), $rows);
}

function blocks_calendar(array $b, int $holdMinutes): bool
{
    if (in_array($b['status'], ['paid', 'confirmed', 'completed'], true)) return true;
    if ($b['status'] === 'pending') return time() - strtotime($b['createdAt']) < $holdMinutes * 60;
    return false;
}

/* ───────────── Disponibilidad ───────────── */

function to_min(string $hhmm): int { [$h, $m] = array_map('intval', explode(':', $hhmm)); return $h * 60 + $m; }
function to_hhmm(int $min): string { return sprintf('%02d:%02d', intdiv($min, 60), $min % 60); }
function now_in(string $tz): array
{
    try { $d = new DateTime('now', new DateTimeZone($tz)); } catch (Throwable) { $d = new DateTime('now', new DateTimeZone('UTC')); }
    return ['date' => $d->format('Y-m-d'), 'minutes' => (int)$d->format('G') * 60 + (int)$d->format('i')];
}
function add_days(string $date, int $n): string { return gmdate('Y-m-d', strtotime("$date 12:00:00 UTC") + $n * 86400); }
function weekday_of(string $date): int { return (int)gmdate('w', strtotime("$date 12:00:00 UTC")); }
function abs_minutes(string $date, int $min): int { return intdiv(strtotime("$date 00:00:00 UTC"), 60) + $min; }

function hours_for(array $s, int $wd): ?array
{
    $h = (array)($s['hours'] ?? []);
    $r = $h[$wd] ?? $h[(string)$wd] ?? null;
    return is_array($r) && count($r) === 2 ? $r : null;
}

function available_slots(array $user, string $date, int $duration): array
{
    $s = $user['settings'];
    $now = now_in($s['timeZone']);
    if ($date < $now['date'] || $date > add_days($now['date'], (int)$s['horizonDays'])) return [];
    if (in_array($date, $s['blockedDates'] ?? [], true)) return [];
    $hours = hours_for($s, weekday_of($date));
    if (!$hours) return [];
    [$open, $close] = [to_min($hours[0]), to_min($hours[1])];

    $busy = [];
    foreach (list_bookings($user['id'], $date) as $b) {
        if (!blocks_calendar($b, (int)$s['holdMinutes'])) continue;
        $start = to_min($b['time']);
        $busy[] = [$start - $s['bufferMin'], $start + $b['durationMin'] + $s['bufferMin']];
    }
    $earliest = abs_minutes($now['date'], $now['minutes']) + $s['minLeadHours'] * 60;
    $slots = [];
    for ($start = $open; $start + $duration <= $close; $start += max(5, (int)$s['slotStepMin'])) {
        $end = $start + $duration;
        if (abs_minutes($date, $start) < $earliest) continue;
        foreach ($busy as [$bs, $be]) if ($start < $be && $end > $bs) continue 2;
        $slots[] = to_hhmm($start);
    }
    return $slots;
}

/* ───────────── Entregas ───────────── */

function save_gallery(array $g): void
{
    $g['updatedAt'] = now_iso();
    q('INSERT INTO galleries (id, user_id, slug, data, created_at) VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE data = VALUES(data)', [$g['id'], $g['userId'], $g['slug'], enc($g), sql_date($g['createdAt'])]);
}

function get_gallery(string $userId, string $id): ?array
{
    if (!preg_match('/^g[0-9a-z]{10}$/', $id)) return null;
    $r = q('SELECT data FROM galleries WHERE id = ? AND user_id = ?', [$id, $userId])->fetch();
    return $r ? dec($r['data']) : null;
}

/** Código corto (7 caracteres) de una galería; lo crea la primera vez. */
function gallery_short(array $g): string
{
    $r = q('SELECT code FROM short_links WHERE slug = ?', [$g['slug']])->fetch();
    if ($r) return $r['code'];
    for ($i = 0; $i < 8; $i++) {
        $code = rid(7, '23456789abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ');
        try {
            q('INSERT INTO short_links (code, slug) VALUES (?, ?)', [$code, $g['slug']]);
            return $code;
        } catch (PDOException $e) {
            $r = q('SELECT code FROM short_links WHERE slug = ?', [$g['slug']])->fetch();
            if ($r) return $r['code'];
        }
    }
    return $g['slug'];
}

function get_gallery_by_slug(string $slug): ?array
{
    if (preg_match('/^[0-9A-Za-z]{7}$/', $slug)) {
        $r = q('SELECT slug FROM short_links WHERE code = ?', [$slug])->fetch();
        if (!$r) return null;
        $slug = $r['slug'];
    }
    if (!preg_match('/^[0-9A-Za-z]{12}$/', $slug)) return null;
    $r = q('SELECT data FROM galleries WHERE slug = ?', [$slug])->fetch();
    return $r ? dec($r['data']) : null;
}

function list_galleries(string $userId): array
{
    return array_map(fn($r) => dec($r['data']), q('SELECT data FROM galleries WHERE user_id = ? ORDER BY created_at DESC', [$userId])->fetchAll());
}

function gallery_prefix(array $g): string { return "deliverables/{$g['userId']}/{$g['id']}/"; }
