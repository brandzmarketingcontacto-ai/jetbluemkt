<?php
/**
 * Links de cobro: el fotógrafo cobra un monto (o deja que el cliente abone) con un link /p/{token}.
 * Si está ligado a una reserva, cada pago se registra como abono de esa reserva.
 * Si es suelto (álbum, impresiones, sesión fuera de agenda), los pagos se guardan en el propio cobro.
 */

function save_charge(array $c): void
{
    q('INSERT INTO charges (id, user_id, token, data, created_at) VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE data = VALUES(data)',
        [$c['id'], $c['userId'], $c['token'], enc($c), sql_date($c['createdAt'])]);
}

function get_charge(string $id): ?array
{
    $r = q('SELECT data FROM charges WHERE id = ?', [$id])->fetch();
    return $r ? dec($r['data']) : null;
}

function get_charge_by_token(string $token): ?array
{
    $r = q('SELECT data FROM charges WHERE token = ?', [$token])->fetch();
    return $r ? dec($r['data']) : null;
}

function list_charges(string $userId): array
{
    return array_map(fn($r) => dec($r['data']), q('SELECT data FROM charges WHERE user_id = ? ORDER BY created_at DESC', [$userId])->fetchAll());
}

/** Monto total, pagado y pendiente. Ligado a reserva: el pendiente es el saldo de la reserva (si el cobro es por el saldo). */
function charge_state(array $c): array
{
    $paid = array_sum(array_column($c['payments'] ?? [], 'amount'));
    $b = !empty($c['bookingId']) ? get_booking($c['bookingId']) : null;
    $remaining = max(0, (int)$c['amount'] - $paid);
    if ($b && !empty($c['followBalance'])) $remaining = max(0, (int)$b['price'] - booking_paid($b));
    $status = $c['status'] === 'cancelled' ? 'cancelled' : ($remaining <= 0 ? 'paid' : ($paid > 0 ? 'partial' : 'open'));
    return ['paid' => $paid, 'remaining' => $remaining, 'status' => $status, 'booking' => $b];
}

function charge_out(array $c, bool $admin = true): array
{
    $st = charge_state($c);
    $out = $c;
    unset($out['booking']);
    $out['paid'] = $st['paid'];
    $out['remaining'] = $st['remaining'];
    $out['status'] = $st['status'];
    $out['url'] = app_url() . "/p/{$c['token']}";
    if ($st['booking']) $out['bookingLabel'] = "{$st['booking']['serviceName']} · {$st['booking']['packageName']} · " . date_label($st['booking']['date']);
    if (!$admin) unset($out['payments'], $out['userId'], $out['clientPhone'], $out['clientEmail'], $out['notes']);
    return $out;
}

/** Registra un pago (idempotente por referencia) en el cobro y, si aplica, en la reserva. */
function record_charge_payment(array $c, int $amount, string $ref, string $method): array
{
    foreach ($c['payments'] ?? [] as $p) if (($p['ref'] ?? '') === $ref) return $c;
    $c['payments'][] = ['id' => 'p' . rid(8), 'amount' => $amount, 'date' => gmdate('Y-m-d'), 'method' => $method, 'ref' => $ref];
    if (!empty($c['bookingId']) && ($b = get_booking($c['bookingId']))) {
        if ($method === 'en línea') record_online_payment($b, $amount, $ref, "Link de cobro: {$c['concept']}");
        else {
            $b = with_payments($b);
            $b['payments'][] = ['id' => 'p' . rid(8), 'amount' => $amount, 'date' => gmdate('Y-m-d'), 'method' => $method, 'note' => "Link de cobro: {$c['concept']}", 'ref' => $ref];
            $b['amountPaid'] = booking_paid($b);
            if ($b['status'] === 'pending' || $b['status'] === 'confirmed') $b['status'] = 'paid';
            save_booking($b);
        }
    } elseif ($method === 'en línea' && function_exists('notify')) {
        notify($c['userId'], 'payment', 'Pago recibido: $' . number_format($amount / 100) . ' ' . strtoupper($c['currency']), "{$c['clientName']} · {$c['concept']}", '/admin/finanzas');
    }
    if (charge_state($c)['remaining'] <= 0 && empty($c['paidAt'])) $c['paidAt'] = now_iso();
    save_charge($c);
    return $c;
}

/** Abre Stripe Checkout para un cobro. */
function charge_checkout(array $u, array $c, int $amount): string
{
    $key = stripe_key($u);
    if (!$key) {
        if (!demo_payments()) fail('Este estudio todavía no acepta pagos con tarjeta.');
        return "/pago-demo?charge={$c['token']}&amount=$amount";
    }
    $s = stripe_api($key, 'POST', 'checkout/sessions', [
        'mode' => 'payment',
        'customer_email' => filter_var($c['clientEmail'] ?? '', FILTER_VALIDATE_EMAIL) ? $c['clientEmail'] : null,
        'client_reference_id' => $c['id'],
        'line_items' => [[
            'quantity' => 1,
            'price_data' => ['currency' => $c['currency'], 'unit_amount' => $amount, 'product_data' => ['name' => $c['concept'], 'description' => $u['displayName']]],
        ]],
        'metadata' => ['chargeId' => $c['id'], 'userId' => $u['id']],
        'success_url' => app_url() . "/p/{$c['token']}?session_id={CHECKOUT_SESSION_ID}",
        'cancel_url' => app_url() . "/p/{$c['token']}",
        'expires_at' => time() + 3600,
    ]);
    return $s['url'];
}

function confirm_charge_checkout(array $u, array $c, string $sessionId): array
{
    $key = stripe_key($u);
    if (!$key || !preg_match('/^cs_[A-Za-z0-9_]+$/', $sessionId)) return $c;
    $s = stripe_api($key, 'GET', 'checkout/sessions/' . $sessionId);
    if (($s['metadata']['chargeId'] ?? '') !== $c['id'] || ($s['payment_status'] ?? '') !== 'paid') return $c;
    return record_charge_payment($c, (int)$s['amount_total'], $s['id'], 'en línea');
}
