<?php
/**
 * Correo: SMTP de Hostinger (recomendado) o mail() de PHP como respaldo.
 * Se configura en el panel del super admin (Correos) o en config.php:
 *   'mail' => ['from' => 'notificaciones@focuss.online', 'fromName' => 'Focuss',
 *              'smtp' => ['host' => 'smtp.hostinger.com', 'port' => 465, 'user' => 'notificaciones@focuss.online', 'pass' => '...']],
 */

/**
 * Cuentas de correo de la plataforma. El super admin las llena en su panel
 * (se guardan en app_settings con la contraseña cifrada); si no, se usa config.php.
 *   notifications → avisos, reservas, contraseñas (notificaciones@focuss.online)
 *   quotes        → cotizaciones que mandan los fotógrafos (cotizaciones@focuss.online)
 */
const MAIL_ACCOUNTS = ['notifications', 'quotes'];

function mail_accounts_raw(): array
{
    $raw = function_exists('app_setting') ? app_setting('mail_accounts') : null;
    return $raw ? (json_decode($raw, true) ?: []) : [];
}

function mail_cfg(string $account = 'notifications'): ?array
{
    $a = mail_accounts_raw()[$account] ?? null;
    if (is_array($a) && !empty($a['from'])) {
        $pass = !empty($a['pass']) ? decrypt_secret($a['pass']) : '';
        return ['from' => $a['from'], 'fromName' => $a['fromName'] ?? 'Focuss',
            'smtp' => ['host' => $a['host'] ?? '', 'port' => (int)($a['port'] ?? 465), 'user' => $a['user'] ?: $a['from'], 'pass' => (string)$pass]];
    }
    if ($account !== 'notifications') return mail_cfg('notifications');
    $m = config()['mail'] ?? null;
    return is_array($m) && !empty($m['from']) ? $m : null;
}

function mail_enabled(string $account = 'notifications'): bool { return mail_cfg($account) !== null; }

/**
 * @param array $attachments [['name' => 'cotizacion.pdf', 'type' => 'application/pdf', 'data' => bytes], ...]
 */
function mail_send(string $to, string $subject, string $html, ?string $replyTo = null, ?string $fromName = null, string $account = 'notifications', array $attachments = [], bool $throw = false): bool
{
    $cfg = mail_cfg($account);
    if (!$cfg || !filter_var($to, FILTER_VALIDATE_EMAIL)) return false;
    $from = $cfg['from'];
    $name = $fromName ?: ($cfg['fromName'] ?? 'Focuss');
    $encName = '=?UTF-8?B?' . base64_encode($name) . '?=';
    $encSubject = '=?UTF-8?B?' . base64_encode($subject) . '?=';
    $plain = preg_replace('#<a [^>]*href="([^"]+)"[^>]*>(.*?)</a>#is', "\n$2: $1\n", $html);
    $text = trim(html_entity_decode(strip_tags(preg_replace('#<br\s*/?>|</p>|</h\d>#i', "\n", $plain)), ENT_QUOTES, 'UTF-8'));
    $boundary = 'b' . bin2hex(random_bytes(8));
    $alt = "--$boundary\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n" . chunk_split(base64_encode($text))
        . "--$boundary\r\nContent-Type: text/html; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n" . chunk_split(base64_encode($html))
        . "--$boundary--\r\n";
    $contentType = "multipart/alternative; boundary=\"$boundary\"";
    $body = $alt;
    if ($attachments) {
        $mixed = 'm' . bin2hex(random_bytes(8));
        $body = "--$mixed\r\nContent-Type: $contentType\r\n\r\n" . $alt;
        foreach ($attachments as $at) {
            $fname = preg_replace('/[^A-Za-z0-9._-]/', '-', (string)$at['name']);
            $body .= "--$mixed\r\nContent-Type: {$at['type']}; name=\"$fname\"\r\nContent-Transfer-Encoding: base64\r\nContent-Disposition: attachment; filename=\"$fname\"\r\n\r\n" . chunk_split(base64_encode($at['data']));
        }
        $body .= "--$mixed--\r\n";
        $contentType = "multipart/mixed; boundary=\"$mixed\"";
    }
    $headers = [
        'MIME-Version: 1.0',
        "From: $encName <$from>",
        'Reply-To: ' . ($replyTo && filter_var($replyTo, FILTER_VALIDATE_EMAIL) ? $replyTo : $from),
        "Content-Type: $contentType",
    ];
    try {
        if (!empty($cfg['smtp']['host']) && !empty($cfg['smtp']['pass'])) return smtp_send($cfg['smtp'], $from, $to, $encSubject, $headers, $body);
        return @mail($to, $encSubject, $body, implode("\r\n", $headers), '-f' . $from);
    } catch (Throwable $e) {
        error_log('[focuss] correo: ' . $e->getMessage());
        if ($throw) throw $e;
        return false;
    }
}

function smtp_send(array $s, string $from, string $to, string $subject, array $headers, string $body): bool
{
    $port = (int)($s['port'] ?? 465);
    $host = ($port === 465 ? 'ssl://' : '') . $s['host'];
    $fp = @stream_socket_client("$host:$port", $errno, $errstr, 15);
    if (!$fp) throw new RuntimeException("SMTP: $errstr");
    stream_set_timeout($fp, 15);
    $read = function () use ($fp) {
        $out = '';
        while (($line = fgets($fp, 515)) !== false) {
            $out .= $line;
            if (isset($line[3]) && $line[3] === ' ') break;
        }
        return $out;
    };
    $cmd = function (string $c, array $ok) use ($fp, $read) {
        fwrite($fp, $c . "\r\n");
        $r = $read();
        if (!in_array((int)substr($r, 0, 3), $ok, true)) throw new RuntimeException('SMTP: ' . trim($r));
        return $r;
    };
    $read();
    $cmd('EHLO focuss', [250]);
    if ($port === 587) {
        $cmd('STARTTLS', [220]);
        stream_socket_enable_crypto($fp, true, STREAM_CRYPTO_METHOD_TLS_CLIENT);
        $cmd('EHLO focuss', [250]);
    }
    $cmd('AUTH LOGIN', [334]);
    $cmd(base64_encode($s['user']), [334]);
    $cmd(base64_encode($s['pass']), [235]);
    $cmd("MAIL FROM:<$from>", [250]);
    $cmd("RCPT TO:<$to>", [250, 251]);
    $cmd('DATA', [354]);
    $msg = implode("\r\n", array_merge(["To: <$to>", "Subject: $subject", 'Date: ' . date('r')], $headers)) . "\r\n\r\n" . $body;
    $cmd(preg_replace('/^\./m', '..', $msg) . "\r\n.", [250]);
    $cmd('QUIT', [221]);
    fclose($fp);
    return true;
}

/** Plantilla sencilla en blanco y negro. */
function mail_layout(string $title, string $content, ?string $buttonText = null, ?string $buttonUrl = null, string $footer = ''): string
{
    $btn = $buttonText ? '<p style="margin:28px 0"><a href="' . htmlspecialchars($buttonUrl) . '" style="background:#0a0a0a;color:#fff;text-decoration:none;padding:14px 22px;border-radius:999px;font-weight:600;display:inline-block">' . htmlspecialchars($buttonText) . '</a></p>' : '';
    return '<!doctype html><html><body style="margin:0;background:#f6f6f5;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#0a0a0a">'
        . '<div style="max-width:520px;margin:0 auto;padding:32px 20px"><div style="background:#fff;border:1px solid #e8e8e6;border-radius:24px;padding:32px">'
        . '<h1 style="font-size:22px;margin:0 0 16px;letter-spacing:-0.02em">' . htmlspecialchars($title) . '</h1>'
        . '<div style="font-size:15px;line-height:1.6;color:#262626">' . $content . '</div>' . $btn . '</div>'
        . '<p style="font-size:12px;color:#737373;text-align:center;margin-top:20px">' . ($footer ?: 'Enviado con focuss.online') . '</p></div></body></html>';
}

/** Correo al cliente con su reserva confirmada. */
function mail_booking_confirmation(array $u, array $b): bool
{
    if (empty($b['client']['email'])) return false;
    $e = fn($s) => htmlspecialchars((string)$s);
    $html = mail_layout(
        '¡Tu sesión está agendada!',
        "<p>Hola {$e(explode(' ', $b['client']['name'])[0])},</p><p><b>{$e($b['serviceName'])} · {$e($b['packageName'])}</b><br>{$e(date_label($b['date']))} a las {$e($b['time'])}</p>"
        . mail_manual_pay_block($u, $b)
        . "<p>Te esperamos. Si necesitas cambiar algo, responde a este correo.</p>",
        'Ver mi reserva', app_url() . "/{$u['handle']}/confirmado?b={$b['id']}",
        $e($u['displayName']) . ' · enviado con focuss.online'
    );
    return mail_send($b['client']['email'], "Sesión confirmada con {$u['displayName']}", $html, $u['contactEmail'] ?? null, $u['displayName']);
}

/** Instrucciones de pago sin Stripe (transferencia, OXXO, WhatsApp) para el correo. */
function mail_manual_pay_block(array $u, array $b): string
{
    if (empty($b['manualPay']) || !($m = manual_pay_info($u))) return '';
    $e = fn($s) => htmlspecialchars((string)$s);
    $due = max(0, (int)$b['amountDue'] - (int)($b['amountPaid'] ?? 0));
    if ($due <= 0) return '';
    $ref = strtoupper(substr($b['id'], -8));
    $rows = [];
    if ($m['bank']) $rows[] = "<b>Transferencia</b><br>{$e($m['bank']['bank'])} · {$e($m['bank']['holder'])}<br>CLABE: <b>{$e(chunk_split($m['bank']['clabe'], 4, ' '))}</b>";
    if ($m['oxxo']) $rows[] = "<b>Depósito en OXXO</b><br>Tarjeta: <b>{$e(chunk_split($m['oxxo']['card'], 4, ' '))}</b>" . ($m['oxxo']['bank'] ? " ({$e($m['oxxo']['bank'])})" : '');
    if ($m['whatsapp']) $rows[] = "<b>WhatsApp</b><br>Envía tu comprobante o coordina tu pago al {$e($m['whatsapp'])}";
    return "<p style=\"padding:14px 16px;border:1px solid #e5e5e5;border-radius:14px\">Para asegurar tu fecha, paga <b>$" . number_format($due / 100) . "</b> con referencia <b>$ref</b>:<br><br>" . implode('<br><br>', $rows) . '</p>';
}

/** Recordatorio al cliente un día antes (lo llama el cron). */
function mail_client_reminder(array $u, array $b, int $balance): bool
{
    if (!mail_enabled() || empty($b['client']['email'])) return false;
    $e = fn($s) => htmlspecialchars((string)$s);
    $saldo = $balance > 0 ? '<p>Saldo pendiente: <b>$' . number_format($balance / 100) . '</b>' . (can_charge($u) ? ' — puedes pagarlo en línea con el botón.' : '.') . '</p>' : '';
    $html = mail_layout(
        'Mañana es tu sesión',
        "<p>Hola {$e(explode(' ', $b['client']['name'])[0])}, te recordamos tu sesión de <b>{$e($b['serviceName'])}</b> mañana a las <b>{$e($b['time'])}</b>.</p>$saldo",
        $balance > 0 && can_charge($u) ? 'Pagar saldo' : 'Ver mi reserva',
        $balance > 0 && can_charge($u) ? app_url() . "/{$u['handle']}/pagar?b={$b['id']}" : app_url() . "/{$u['handle']}/confirmado?b={$b['id']}",
        $e($u['displayName']) . ' · enviado con focuss.online'
    );
    return mail_send($b['client']['email'], "Mañana: tu sesión con {$u['displayName']}", $html, $u['contactEmail'] ?? null, $u['displayName']);
}

/** Cotización de un fotógrafo a su cliente, enviada desde cotizaciones@ con el PDF adjunto. */
function mail_quote(array $u, string $to, string $clientName, string $text, string $link, ?string $pdf, bool $throw = false): bool
{
    $e = fn($s) => htmlspecialchars((string)$s);
    $lines = array_map(function ($l) use ($e) {
        $l = $e($l);
        return preg_replace('/\*([^*]+)\*/', '<b>$1</b>', $l);
    }, explode("\n", $text));
    $body = '<p>' . implode('<br>', $lines) . '</p>';
    $html = mail_layout(
        'Tu cotización',
        $body . ($pdf ? '<p style="color:#737373;font-size:13px">Adjuntamos tu cotización en PDF.</p>' : ''),
        $link ? 'Apartar mi fecha' : null, $link ?: null,
        $e($u['displayName']) . ' · enviado con focuss.online'
    );
    $att = $pdf ? [['name' => 'cotizacion-' . ($u['handle'] ?? 'focuss') . '.pdf', 'type' => 'application/pdf', 'data' => $pdf]] : [];
    return mail_send($to, "Cotización de {$u['displayName']}" . ($clientName ? " para $clientName" : ''), $html, $u['contactEmail'] ?: ($u['email'] ?? null),
        "{$u['displayName']} · Cotizaciones", 'quotes', $att, $throw);
}
