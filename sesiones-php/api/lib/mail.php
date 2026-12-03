<?php
/**
 * Correo: SMTP de Hostinger (recomendado) o mail() de PHP como respaldo.
 * Configurar en config.php:
 *   'mail' => ['from' => 'notificaciones@sesiones.site', 'fromName' => 'Sesiones',
 *              'smtp' => ['host' => 'smtp.hostinger.com', 'port' => 465, 'user' => 'notificaciones@sesiones.site', 'pass' => '...']],
 */

function mail_cfg(): ?array
{
    $m = config()['mail'] ?? null;
    return is_array($m) && !empty($m['from']) ? $m : null;
}

function mail_enabled(): bool { return mail_cfg() !== null; }

function mail_send(string $to, string $subject, string $html, ?string $replyTo = null, ?string $fromName = null): bool
{
    $cfg = mail_cfg();
    if (!$cfg || !filter_var($to, FILTER_VALIDATE_EMAIL)) return false;
    $from = $cfg['from'];
    $name = $fromName ?: ($cfg['fromName'] ?? 'Sesiones');
    $encName = '=?UTF-8?B?' . base64_encode($name) . '?=';
    $encSubject = '=?UTF-8?B?' . base64_encode($subject) . '?=';
    $plain = preg_replace('#<a [^>]*href="([^"]+)"[^>]*>(.*?)</a>#is', "\n$2: $1\n", $html);
    $text = trim(html_entity_decode(strip_tags(preg_replace('#<br\s*/?>|</p>|</h\d>#i', "\n", $plain)), ENT_QUOTES, 'UTF-8'));
    $boundary = 'b' . bin2hex(random_bytes(8));
    $headers = [
        'MIME-Version: 1.0',
        "From: $encName <$from>",
        'Reply-To: ' . ($replyTo && filter_var($replyTo, FILTER_VALIDATE_EMAIL) ? $replyTo : $from),
        "Content-Type: multipart/alternative; boundary=\"$boundary\"",
    ];
    $body = "--$boundary\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n" . chunk_split(base64_encode($text))
        . "--$boundary\r\nContent-Type: text/html; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n" . chunk_split(base64_encode($html))
        . "--$boundary--\r\n";
    try {
        if (!empty($cfg['smtp']['host']) && !empty($cfg['smtp']['pass'])) return smtp_send($cfg['smtp'], $from, $to, $encSubject, $headers, $body);
        return @mail($to, $encSubject, $body, implode("\r\n", $headers), '-f' . $from);
    } catch (Throwable $e) {
        error_log('[sesiones] correo: ' . $e->getMessage());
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
    $cmd('EHLO sesiones', [250]);
    if ($port === 587) {
        $cmd('STARTTLS', [220]);
        stream_socket_enable_crypto($fp, true, STREAM_CRYPTO_METHOD_TLS_CLIENT);
        $cmd('EHLO sesiones', [250]);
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
        . '<p style="font-size:12px;color:#737373;text-align:center;margin-top:20px">' . ($footer ?: 'Enviado con sesiones.site') . '</p></div></body></html>';
}

/** Correo al cliente con su reserva confirmada. */
function mail_booking_confirmation(array $u, array $b): bool
{
    if (empty($b['client']['email'])) return false;
    $e = fn($s) => htmlspecialchars((string)$s);
    $html = mail_layout(
        '¡Tu sesión está agendada!',
        "<p>Hola {$e(explode(' ', $b['client']['name'])[0])},</p><p><b>{$e($b['serviceName'])} · {$e($b['packageName'])}</b><br>{$e(date_label($b['date']))} a las {$e($b['time'])}</p>"
        . "<p>Te esperamos. Si necesitas cambiar algo, responde a este correo.</p>",
        'Ver mi reserva', app_url() . "/{$u['handle']}/confirmado?b={$b['id']}",
        $e($u['displayName']) . ' · enviado con sesiones.site'
    );
    return mail_send($b['client']['email'], "Sesión confirmada con {$u['displayName']}", $html, $u['contactEmail'] ?? null, $u['displayName']);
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
        $e($u['displayName']) . ' · enviado con sesiones.site'
    );
    return mail_send($b['client']['email'], "Mañana: tu sesión con {$u['displayName']}", $html, $u['contactEmail'] ?? null, $u['displayName']);
}
