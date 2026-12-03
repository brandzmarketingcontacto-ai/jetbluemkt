<?php
/**
 * Avisos: notificaciones dentro del panel + Web Push al celular (PWA), en PHP puro.
 * Web Push: cifrado aes128gcm (RFC 8291) y autenticación VAPID (RFC 8292).
 * Las llaves VAPID se generan solas la primera vez y se guardan en la base de datos.
 */

function b64url(string $s): string { return rtrim(strtr(base64_encode($s), '+/', '-_'), '='); }
function b64url_dec(string $s): string { return base64_decode(strtr($s, '-_', '+/') . str_repeat('=', (4 - strlen($s) % 4) % 4)); }

function app_setting(string $k, ?string $set = null): ?string
{
    if ($set !== null) {
        q('INSERT INTO app_settings (k, v) VALUES (?, ?) ON DUPLICATE KEY UPDATE v = VALUES(v)', [$k, $set]);
        return $set;
    }
    $r = q('SELECT v FROM app_settings WHERE k = ?', [$k])->fetch();
    return $r ? $r['v'] : null;
}

function ec_raw_public($key): string
{
    $d = openssl_pkey_get_details($key)['ec'];
    return "\x04" . str_pad($d['x'], 32, "\0", STR_PAD_LEFT) . str_pad($d['y'], 32, "\0", STR_PAD_LEFT);
}

function ec_public_pem(string $raw): string
{
    $der = hex2bin('3059301306072a8648ce3d020106082a8648ce3d030107034200') . $raw;
    return "-----BEGIN PUBLIC KEY-----\n" . chunk_split(base64_encode($der), 64, "\n") . "-----END PUBLIC KEY-----\n";
}

function new_ec_key()
{
    return openssl_pkey_new(['curve_name' => 'prime256v1', 'private_key_type' => OPENSSL_KEYTYPE_EC]);
}

/** Llaves VAPID [privatePem, publicRawB64url]. */
function vapid_keys(): array
{
    $priv = app_setting('vapid_private');
    $pub = app_setting('vapid_public');
    if (!$priv || !$pub) {
        $key = new_ec_key();
        openssl_pkey_export($key, $priv);
        $pub = b64url(ec_raw_public($key));
        app_setting('vapid_private', $priv);
        app_setting('vapid_public', $pub);
    }
    return [$priv, $pub];
}

/** Firma DER de ECDSA → formato JOSE (r||s de 32 bytes cada uno). */
function der_to_jose(string $der): string
{
    $pos = 2;
    if (ord($der[1]) & 0x80) $pos += ord($der[1]) & 0x7f;
    $out = '';
    for ($i = 0; $i < 2; $i++) {
        $len = ord($der[$pos + 1]);
        $int = substr($der, $pos + 2, $len);
        $int = ltrim($int, "\0");
        $out .= str_pad($int, 32, "\0", STR_PAD_LEFT);
        $pos += 2 + $len;
    }
    return $out;
}

function vapid_header(string $endpoint): string
{
    [$priv, $pub] = vapid_keys();
    $p = parse_url($endpoint);
    $aud = $p['scheme'] . '://' . $p['host'] . (isset($p['port']) ? ':' . $p['port'] : '');
    $sub = config()['mail']['from'] ?? 'notificaciones@sesiones.site';
    $jwt = b64url(json_encode(['typ' => 'JWT', 'alg' => 'ES256'])) . '.' . b64url(json_encode(['aud' => $aud, 'exp' => time() + 12 * 3600, 'sub' => "mailto:$sub"]));
    openssl_sign($jwt, $sig, $priv, OPENSSL_ALGO_SHA256);
    return 'vapid t=' . $jwt . '.' . b64url(der_to_jose($sig)) . ', k=' . $pub;
}

/** Cifra el contenido para una suscripción (RFC 8291, aes128gcm). */
function push_encrypt(string $payload, string $uaPublicB64, string $authB64): string
{
    $uaPublic = b64url_dec($uaPublicB64);
    $auth = b64url_dec($authB64);
    $as = new_ec_key();
    $asPublic = ec_raw_public($as);
    $shared = openssl_pkey_derive(openssl_pkey_get_public(ec_public_pem($uaPublic)), $as, 32);
    if ($shared === false) throw new RuntimeException('Push: llave del navegador inválida');
    $ikm = hash_hkdf('sha256', $shared, 32, "WebPush: info\0" . $uaPublic . $asPublic, $auth);
    $salt = random_bytes(16);
    $cek = hash_hkdf('sha256', $ikm, 16, "Content-Encoding: aes128gcm\0", $salt);
    $nonce = hash_hkdf('sha256', $ikm, 12, "Content-Encoding: nonce\0", $salt);
    $ct = openssl_encrypt($payload . "\x02", 'aes-128-gcm', $cek, OPENSSL_RAW_DATA, $nonce, $tag);
    return $salt . pack('N', 4096) . chr(65) . $asPublic . $ct . $tag;
}

/** Envía un push. Devuelve el código HTTP (404/410 = suscripción vencida). */
function push_send(array $sub, array $data): int
{
    $body = push_encrypt(json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), $sub['p256dh'], $sub['auth']);
    $ch = curl_init($sub['endpoint']);
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => $body,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 10,
        CURLOPT_HTTPHEADER => [
            'Authorization: ' . vapid_header($sub['endpoint']),
            'Content-Encoding: aes128gcm',
            'Content-Type: application/octet-stream',
            'TTL: 86400',
            'Urgency: normal',
        ],
    ]);
    if ($ca = getenv('CURL_CA_BUNDLE')) curl_setopt($ch, CURLOPT_CAINFO, $ca);
    curl_exec($ch);
    return (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
}

/** Crea un aviso en el panel y lo manda a los celulares del usuario. Nunca rompe la petición. */
function notify(string $userId, string $type, string $title, string $body = '', string $url = '/admin'): void
{
    try {
        q('INSERT INTO notifications (user_id, type, title, body, url, created_at) VALUES (?, ?, ?, ?, ?, ?)',
            [$userId, $type, mb_substr($title, 0, 160), mb_substr($body, 0, 400), $url, sql_date(now_iso())]);
        foreach (q('SELECT id, endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = ?', [$userId])->fetchAll() as $s) {
            try {
                $code = push_send($s, ['title' => $title, 'body' => $body, 'url' => $url, 'tag' => $type]);
                if ($code === 404 || $code === 410) q('DELETE FROM push_subscriptions WHERE id = ?', [$s['id']]);
            } catch (Throwable $e) {
                error_log('[sesiones] push: ' . $e->getMessage());
            }
        }
    } catch (Throwable $e) {
        error_log('[sesiones] notify: ' . $e->getMessage());
    }
}
