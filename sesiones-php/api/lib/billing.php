<?php
/**
 * Suscripciones de la plataforma: los fotógrafos pagan su plan a Focuss con la cuenta de Stripe
 * de la plataforma (la configura el super admin; es distinta de la cuenta de cobro de cada estudio).
 * Stripe cobra solo cada mes/año. El plan se actualiza al volver del pago, con el webhook y, como respaldo, con el cron.
 */

const FOUNDER_SLOTS = 50;

function platform_billing(): array
{
    $raw = app_setting('platform_stripe');
    return $raw ? (json_decode($raw, true) ?: []) : [];
}

function platform_key(): ?string
{
    $b = platform_billing();
    return !empty($b['secret']) ? decrypt_secret($b['secret']) : null;
}

function platform_webhook_secret(): ?string
{
    $b = platform_billing();
    return !empty($b['webhook']) ? decrypt_secret($b['webhook']) : null;
}

function billing_enabled(): bool { return (bool)platform_key(); }

/** Estudios que ya ocupan un lugar de fundador (suscripción activa en ese plan). */
function founder_used(): int
{
    $n = 0;
    foreach (q('SELECT data FROM users')->fetchAll() as $r) {
        $p = dec($r['data'])['plan'] ?? [];
        if (($p['id'] ?? '') === 'fundador' && ($p['source'] ?? '') === 'stripe' && in_array($p['status'] ?? '', ['active', 'trialing', 'past_due'], true)) $n++;
    }
    return $n;
}

function find_user_by_subscription(string $subId): ?array
{
    foreach (q('SELECT data FROM users')->fetchAll() as $r) {
        $u = dec($r['data']);
        if (($u['plan']['subscriptionId'] ?? '') === $subId) return $u;
    }
    return null;
}

/** Copia el estado de la suscripción de Stripe al plan del usuario. */
function sync_subscription(array $u, string $subId): array
{
    $s = stripe_api(platform_key(), 'GET', 'subscriptions/' . $subId);
    $meta = $s['metadata'] ?? [];
    $planId = $meta['planId'] ?? ($u['plan']['id'] ?? 'fundador');
    $end = (int)($s['current_period_end'] ?? 0);
    $status = (string)($s['status'] ?? '');
    $prev = $u['plan'] ?? [];
    $plan = [
        'id' => $planId,
        'until' => $end ? gmdate('Y-m-d', $end + 2 * 86400) : ($prev['until'] ?? null),
        'source' => 'stripe',
        'subscriptionId' => $s['id'],
        'customerId' => is_array($s['customer'] ?? null) ? $s['customer']['id'] : ($s['customer'] ?? ($prev['customerId'] ?? null)),
        'cycle' => $meta['cycle'] ?? ($prev['cycle'] ?? 'monthly'),
        'status' => $status,
        'cancelAtPeriodEnd' => !empty($s['cancel_at_period_end']),
        'syncedAt' => now_iso(),
    ];
    if (in_array($status, ['canceled', 'unpaid', 'incomplete_expired'], true)) {
        // Termina al final del periodo pagado: luego pasa solo al plan Gratis.
        $plan['until'] = $end ? gmdate('Y-m-d', $end) : gmdate('Y-m-d');
    }
    $isNew = ($prev['subscriptionId'] ?? '') !== $s['id'] || ($prev['status'] ?? '') !== $status;
    $u['plan'] = $plan;
    save_user($u);
    if ($isNew && in_array($status, ['active', 'trialing'], true)) {
        $name = plan_by_id($planId)['name'];
        foreach (q('SELECT data FROM users')->fetchAll() as $r) {
            $su = dec($r['data']);
            if (is_super($su)) notify($su['id'], 'subscription', "Nueva suscripción: {$u['displayName']}", "Plan $name · " . ($plan['cycle'] === 'yearly' ? 'anual' : 'mensual'), '/admin/super');
        }
    }
    return $u;
}

function billing_checkout(array $u, string $planId, string $cycle, bool $fromAdmin = false): string
{
    $key = platform_key();
    if (!$key) fail('Los pagos de suscripción aún no están activos. Escríbenos para activar tu plan.');
    $p = null;
    foreach (plans() as $x) if ($x['id'] === $planId && (int)$x['monthly'] > 0) $p = $x;
    if (!$p) fail('Plan inválido');
    if ($planId === 'fundador' && ($u['plan']['id'] ?? '') !== 'fundador' && founder_used() >= FOUNDER_SLOTS) fail('Los lugares de Fundador ya se agotaron. Elige el plan Pro.');
    $cur = $u['plan'] ?? [];
    if (($cur['source'] ?? '') === 'stripe' && in_array($cur['status'] ?? '', ['active', 'trialing', 'past_due'], true)) fail('Ya tienes una suscripción activa. Usa "Administrar suscripción" para cambiarla.');
    $yearly = $cycle === 'yearly';
    $amount = ($yearly ? (int)$p['yearly'] : (int)$p['monthly']) * 100;
    $params = [
        'mode' => 'subscription',
        'client_reference_id' => $u['id'],
        'line_items' => [[
            'quantity' => 1,
            'price_data' => [
                'currency' => 'mxn',
                'unit_amount' => $amount,
                'recurring' => ['interval' => $yearly ? 'year' : 'month'],
                'product_data' => ['name' => "Focuss · {$p['name']}"],
            ],
        ]],
        'metadata' => ['userId' => $u['id'], 'planId' => $p['id'], 'cycle' => $yearly ? 'yearly' : 'monthly'],
        'subscription_data' => ['metadata' => ['userId' => $u['id'], 'planId' => $p['id'], 'cycle' => $yearly ? 'yearly' : 'monthly']],
        'allow_promotion_codes' => 'true',
        'success_url' => app_url() . '/admin/plan?session_id={CHECKOUT_SESSION_ID}',
        'cancel_url' => app_url() . '/admin/plan',
    ];
    if (!empty($cur['customerId'])) $params['customer'] = $cur['customerId'];
    else $params['customer_email'] = $u['email'];
    // Si todavía le quedan días de prueba, Stripe empieza a cobrar cuando termina la prueba.
    $info = plan_info($u);
    if (!$fromAdmin && $info['trial'] && ($info['daysLeft'] ?? 0) >= 3) $params['subscription_data']['trial_end'] = strtotime("{$info['until']} 23:00:00 UTC");
    return stripe_api($key, 'POST', 'checkout/sessions', $params)['url'];
}

/** Al volver de Stripe: confirma la sesión y activa el plan. */
function billing_confirm(array $u, string $sessionId): array
{
    if (!billing_enabled() || !preg_match('/^cs_[A-Za-z0-9_]+$/', $sessionId)) return $u;
    $s = stripe_api(platform_key(), 'GET', 'checkout/sessions/' . $sessionId);
    if (($s['client_reference_id'] ?? '') !== $u['id'] || empty($s['subscription'])) return $u;
    return sync_subscription($u, is_array($s['subscription']) ? $s['subscription']['id'] : $s['subscription']);
}

function verify_stripe_signature(string $payload, string $header, string $secret): bool
{
    $t = null;
    $sigs = [];
    foreach (explode(',', $header) as $part) {
        [$k, $v] = array_pad(explode('=', trim($part), 2), 2, '');
        if ($k === 't') $t = (int)$v;
        if ($k === 'v1') $sigs[] = $v;
    }
    if (!$t || abs(time() - $t) > 600) return false;
    $expected = hash_hmac('sha256', "$t.$payload", $secret);
    foreach ($sigs as $s) if (hash_equals($expected, $s)) return true;
    return false;
}

function handle_billing_webhook(): void
{
    $payload = file_get_contents('php://input') ?: '';
    $secret = platform_webhook_secret();
    if (!billing_enabled()) json_out(['ok' => true, 'ignored' => 'billing off']);
    if (!$secret || !verify_stripe_signature($payload, $_SERVER['HTTP_STRIPE_SIGNATURE'] ?? '', $secret)) fail('Firma inválida', 400);
    $event = json_decode($payload, true) ?: [];
    $obj = $event['data']['object'] ?? [];
    $type = $event['type'] ?? '';
    $subId = null;
    $userId = null;
    if ($type === 'checkout.session.completed' && ($obj['mode'] ?? '') === 'subscription') {
        $subId = $obj['subscription'] ?? null;
        $userId = $obj['client_reference_id'] ?? ($obj['metadata']['userId'] ?? null);
    } elseif (str_starts_with($type, 'customer.subscription.')) {
        $subId = $obj['id'] ?? null;
        $userId = $obj['metadata']['userId'] ?? null;
    } elseif (in_array($type, ['invoice.paid', 'invoice.payment_failed'], true)) {
        $subId = $obj['subscription'] ?? null;
    }
    if ($subId) {
        $u = $userId ? get_user((string)$userId) : null;
        $u = $u ?: find_user_by_subscription((string)$subId);
        if ($u) {
            sync_subscription($u, (string)$subId);
            if ($type === 'invoice.payment_failed') notify($u['id'], 'billing', 'No se pudo cobrar tu plan', 'Actualiza tu tarjeta para no perder tu plan.', '/admin/plan');
        }
    }
    json_out(['ok' => true]);
}

/** Respaldo del cron: refresca suscripciones que están por renovarse. */
function billing_cron(): int
{
    if (!billing_enabled()) return 0;
    $n = 0;
    foreach (q('SELECT data FROM users')->fetchAll() as $r) {
        $u = dec($r['data']);
        $p = $u['plan'] ?? [];
        if (($p['source'] ?? '') !== 'stripe' || empty($p['subscriptionId']) || in_array($p['status'] ?? '', ['canceled', 'incomplete_expired'], true)) continue;
        if (!empty($p['until']) && strtotime($p['until']) > time() + 3 * 86400) continue;
        try { sync_subscription($u, $p['subscriptionId']); $n++; } catch (Throwable $e) { error_log('[focuss] billing cron: ' . $e->getMessage()); }
    }
    return $n;
}
