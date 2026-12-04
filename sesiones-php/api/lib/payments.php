<?php
/**
 * Pagos en línea con la cuenta de Stripe de CADA fotógrafo (el dinero llega directo a él).
 * La clave secreta se guarda cifrada con app_secret. Sin clave, solo se permite "reservar sin pago"
 * (salvo 'demo_payments' => true en config.php, solo para pruebas).
 */

function crypt_key(): string { return hash('sha256', 'stripe|' . config()['app_secret'], true); }

function encrypt_secret(string $plain): string
{
    $iv = random_bytes(12);
    $ct = openssl_encrypt($plain, 'aes-256-gcm', crypt_key(), OPENSSL_RAW_DATA, $iv, $tag);
    return base64_encode($iv . $tag . $ct);
}

function decrypt_secret(string $enc): ?string
{
    $raw = base64_decode($enc, true);
    if ($raw === false || strlen($raw) < 29) return null;
    $pt = openssl_decrypt(substr($raw, 28), 'aes-256-gcm', crypt_key(), OPENSSL_RAW_DATA, substr($raw, 0, 12), substr($raw, 12, 16));
    return $pt === false ? null : $pt;
}

function demo_payments(): bool { return !empty(config()['demo_payments']); }

function stripe_key(array $u): ?string
{
    return !empty($u['stripe']['secret']) ? decrypt_secret($u['stripe']['secret']) : null;
}

function can_charge(array $u): bool { return (bool)stripe_key($u) || demo_payments(); }

/**
 * Pagos sin Stripe: transferencia (CLABE), depósito en OXXO a tarjeta y/o
 * coordinar por WhatsApp. Devuelve lo que el cliente puede ver, o null.
 */
function manual_pay_info(array $u): ?array
{
    $b = $u['bankInfo'] ?? [];
    $clabe = preg_replace('/\D/', '', (string)($b['clabe'] ?? ''));
    $card = preg_replace('/\D/', '', (string)($b['oxxoCard'] ?? ''));
    $wa = !empty($b['whatsappPay']) ? preg_replace('/[^\d+]/', '', (string)($u['whatsapp'] ?? '')) : '';
    $info = [
        'bank' => strlen($clabe) >= 16 ? ['bank' => (string)($b['bank'] ?? ''), 'holder' => (string)($b['holder'] ?? ''), 'clabe' => $clabe] : null,
        'oxxo' => strlen($card) >= 15 ? ['card' => $card, 'bank' => (string)($b['oxxoBank'] ?? ''), 'holder' => (string)($b['holder'] ?? '')] : null,
        'whatsapp' => strlen(preg_replace('/\D/', '', $wa)) >= 8 ? $wa : null,
    ];
    return $info['bank'] || $info['oxxo'] || $info['whatsapp'] ? $info : null;
}

/** Opciones de pago reales: con Stripe o con pagos manuales se respetan; si no, solo "sin pago". */
function pay_modes_for(array $u): array
{
    $modes = enabled_pay_modes($u['settings']);
    if (!can_charge($u) && !manual_pay_info($u)) return ['later'];
    return $modes;
}

function stripe_api(string $key, string $method, string $path, array $params = []): array
{
    $ch = curl_init(rtrim(config()['stripe_base'] ?? 'https://api.stripe.com', '/') . '/v1/' . $path . ($method === 'GET' && $params ? '?' . http_build_query($params) : ''));
    curl_setopt_array($ch, [
        CURLOPT_CUSTOMREQUEST => $method,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 25,
        CURLOPT_HTTPHEADER => ['Authorization: Bearer ' . $key, 'Stripe-Version: 2024-06-20'],
    ]);
    if ($method === 'POST') curl_setopt($ch, CURLOPT_POSTFIELDS, http_build_query($params));
    if ($ca = getenv('CURL_CA_BUNDLE')) curl_setopt($ch, CURLOPT_CAINFO, $ca);
    $res = curl_exec($ch);
    if ($res === false) throw new RuntimeException('Stripe: ' . curl_error($ch));
    $data = json_decode($res, true) ?: [];
    $status = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    if ($status >= 400) throw new RuntimeException($data['error']['message'] ?? "Stripe respondió $status");
    return $data;
}

/**
 * Crea un cobro y devuelve la URL a la que se manda al cliente.
 * $kind: 'reserva' | 'saldo' | 'extras'.  $successPath recibe {SESSION} donde va el id de la sesión.
 */
function create_checkout(array $u, array $b, int $amount, string $title, string $kind, string $successPath, string $cancelPath, array $extraMeta = []): string
{
    $key = stripe_key($u);
    if (!$key) {
        if (!demo_payments()) fail('Este estudio todavía no acepta pagos en línea.');
        $q = http_build_query(['b' => $b['id'], 'kind' => $kind, 'amount' => $amount, 'next' => str_replace('{SESSION}', 'demo', $successPath)] + $extraMeta);
        return "/pago-demo?$q";
    }
    $session = stripe_api($key, 'POST', 'checkout/sessions', [
        'mode' => 'payment',
        'customer_email' => filter_var($b['client']['email'] ?? '', FILTER_VALIDATE_EMAIL) ? $b['client']['email'] : null,
        'client_reference_id' => $b['id'],
        'line_items' => [[
            'quantity' => 1,
            'price_data' => [
                'currency' => $b['currency'],
                'unit_amount' => $amount,
                'product_data' => ['name' => $title, 'description' => "{$u['displayName']} · {$b['date']}"],
            ],
        ]],
        'metadata' => ['bookingId' => $b['id'], 'kind' => $kind, 'userId' => $u['id']] + $extraMeta,
        'success_url' => app_url() . str_replace('{SESSION}', '{CHECKOUT_SESSION_ID}', $successPath),
        'cancel_url' => app_url() . $cancelPath,
        'expires_at' => time() + 60 * 60,
    ]);
    return $session['url'];
}

/** Registra un pago (una sola vez por referencia) y ajusta el estado de la reserva. */
function record_online_payment(array $b, int $amount, string $ref, string $note): array
{
    $b = with_payments($b);
    foreach ($b['payments'] as $p) if (($p['ref'] ?? '') === $ref) return $b;
    $b['payments'][] = ['id' => 'p' . rid(8), 'amount' => $amount, 'date' => gmdate('Y-m-d'), 'method' => 'en línea', 'note' => $note, 'ref' => $ref];
    $b['amountPaid'] = booking_paid($b);
    if ($b['status'] === 'pending' || $b['status'] === 'confirmed') $b['status'] = 'paid';
    $b['paymentRef'] = $ref;
    save_booking($b);
    if (function_exists('notify')) {
        $money = '$' . number_format($amount / 100, 0) . ' ' . strtoupper($b['currency']);
        notify($b['userId'], 'payment', "Pago recibido: $money", "{$b['client']['name']} · $note", '/admin');
    }
    if ($note === 'Pago al reservar' && function_exists('mail_booking_confirmation') && ($owner = get_user($b['userId']))) mail_booking_confirmation($owner, $b);
    return $b;
}

/** Verifica una sesión de Stripe y, si está pagada, registra el pago. Devuelve [ok, booking, metadata]. */
function confirm_checkout(array $u, string $sessionId): array
{
    $key = stripe_key($u);
    if (!$key || !preg_match('/^cs_[A-Za-z0-9_]+$/', $sessionId)) return [false, null, []];
    $s = stripe_api($key, 'GET', 'checkout/sessions/' . $sessionId);
    $meta = $s['metadata'] ?? [];
    $b = !empty($meta['bookingId']) ? get_booking($meta['bookingId']) : null;
    if (!$b || $b['userId'] !== $u['id'] || ($s['payment_status'] ?? '') !== 'paid') return [false, $b, $meta];
    $notes = ['reserva' => 'Pago al reservar', 'saldo' => 'Pago de saldo en línea', 'extras' => 'Fotos extra'];
    if (($meta['kind'] ?? '') === 'extras') {
        $b = with_payments($b);
        if (!in_array($s['id'], array_column($b['payments'], 'ref'), true)) $b['price'] += (int)$s['amount_total'];
    }
    $b = record_online_payment($b, (int)$s['amount_total'], $s['id'], $notes[$meta['kind'] ?? ''] ?? 'Pago en línea');
    return [true, $b, $meta];
}
