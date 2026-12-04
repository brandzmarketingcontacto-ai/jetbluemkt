<?php
/**
 * Almacenamiento de archivos: iDrive e2 (S3, firma AWS v4 en PHP puro) o, si no hay bucket,
 * la carpeta storage/ del hosting servida con URLs firmadas.
 */

function s3_cfg(): array { return config()['s3'] ?? []; }
function storage_kind(): string { return !empty(s3_cfg()['bucket']) && !empty(s3_cfg()['key']) ? 's3' : 'local'; }

function s3_encode_key(string $key): string
{
    return implode('/', array_map('rawurlencode', explode('/', $key)));
}

function s3_signing_key(string $date): string
{
    $c = s3_cfg();
    $k = hash_hmac('sha256', $date, 'AWS4' . $c['secret'], true);
    $k = hash_hmac('sha256', $c['region'], $k, true);
    $k = hash_hmac('sha256', 's3', $k, true);
    return hash_hmac('sha256', 'aws4_request', $k, true);
}

function s3_canonical_query(array $q): string
{
    ksort($q, SORT_STRING);
    $parts = [];
    foreach ($q as $k => $v) $parts[] = rawurlencode((string)$k) . '=' . rawurlencode((string)$v);
    return implode('&', $parts);
}

/** URL prefirmada (GET para ver/descargar, PUT para subir desde el navegador). */
function s3_presign(string $method, string $key, int $expires = 21600, array $extra = []): string
{
    $c = s3_cfg();
    $endpoint = rtrim($c['endpoint'], '/');
    $host = parse_url($endpoint, PHP_URL_HOST);
    $path = '/' . $c['bucket'] . '/' . s3_encode_key($key);
    // Para ver/descargar: la firma se fija al inicio del día (UTC) para que la URL no cambie en cada visita
    // y el navegador use su caché. Se alarga la vigencia un día para que siempre queden al menos $expires segundos.
    $get = $method === 'GET';
    $t = $get ? intdiv(time(), 86400) * 86400 : time();
    if ($get) {
        $expires += 86400;
        $extra += ['response-cache-control' => 'private, max-age=86400'];
    }
    $amzDate = gmdate('Ymd\THis\Z', $t);
    $date = substr($amzDate, 0, 8);
    $scope = "$date/{$c['region']}/s3/aws4_request";
    $q = array_merge($extra, [
        'X-Amz-Algorithm' => 'AWS4-HMAC-SHA256',
        'X-Amz-Credential' => "{$c['key']}/$scope",
        'X-Amz-Date' => $amzDate,
        'X-Amz-Expires' => (string)min($expires, 604800),
        'X-Amz-SignedHeaders' => 'host',
    ]);
    $cq = s3_canonical_query($q);
    $canonical = "$method\n$path\n$cq\nhost:$host\n\nhost\nUNSIGNED-PAYLOAD";
    $toSign = "AWS4-HMAC-SHA256\n$amzDate\n$scope\n" . hash('sha256', $canonical);
    $sig = hash_hmac('sha256', $toSign, s3_signing_key($date));
    return "$endpoint$path?$cq&X-Amz-Signature=$sig";
}

/** Petición firmada del servidor al bucket. Devuelve [status, body]. */
function s3_request(string $method, string $key = '', array $query = [], string $body = '', array $headers = []): array
{
    $c = s3_cfg();
    $endpoint = rtrim($c['endpoint'], '/');
    $host = parse_url($endpoint, PHP_URL_HOST);
    $path = '/' . $c['bucket'] . ($key !== '' ? '/' . s3_encode_key($key) : '');
    $amzDate = gmdate('Ymd\THis\Z');
    $date = substr($amzDate, 0, 8);
    $scope = "$date/{$c['region']}/s3/aws4_request";
    $payloadHash = hash('sha256', $body);

    $h = array_change_key_case($headers, CASE_LOWER);
    $h['host'] = $host;
    $h['x-amz-date'] = $amzDate;
    $h['x-amz-content-sha256'] = $payloadHash;
    ksort($h, SORT_STRING);
    $canonHeaders = '';
    foreach ($h as $k => $v) $canonHeaders .= $k . ':' . trim((string)$v) . "\n";
    $signed = implode(';', array_keys($h));
    $cq = s3_canonical_query($query);
    $canonical = "$method\n$path\n$cq\n$canonHeaders\n$signed\n$payloadHash";
    $toSign = "AWS4-HMAC-SHA256\n$amzDate\n$scope\n" . hash('sha256', $canonical);
    $sig = hash_hmac('sha256', $toSign, s3_signing_key($date));
    $h['authorization'] = "AWS4-HMAC-SHA256 Credential={$c['key']}/$scope, SignedHeaders=$signed, Signature=$sig";

    $ch = curl_init($endpoint . $path . ($cq !== '' ? "?$cq" : ''));
    $curlHeaders = [];
    foreach ($h as $k => $v) if ($k !== 'host') $curlHeaders[] = "$k: $v";
    curl_setopt_array($ch, [
        CURLOPT_CUSTOMREQUEST => $method,
        CURLOPT_HTTPHEADER => $curlHeaders,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 25,
    ]);
    if ($body !== '' || in_array($method, ['PUT', 'POST'], true)) curl_setopt($ch, CURLOPT_POSTFIELDS, $body);
    if ($ca = getenv('CURL_CA_BUNDLE')) curl_setopt($ch, CURLOPT_CAINFO, $ca);
    $res = curl_exec($ch);
    if ($res === false) {
        $err = curl_error($ch);
        throw new RuntimeException("Bucket: $err");
    }
    $status = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    return [$status, (string)$res];
}

/* ───────────── Driver local (sin bucket) ───────────── */

function local_root(): string { return dirname(__DIR__, 2) . '/storage'; }

function local_path(string $key): string
{
    if (str_contains($key, '..') || !preg_match('#^(deliverables|profiles)/#', $key)) throw new RuntimeException('Ruta inválida');
    return local_root() . '/' . $key;
}

function local_sig(string $op, string $key, int $exp, string $dl = ''): string { return hmac_sign("$op|$key|$exp|$dl"); }

function local_url(string $op, string $key, int $expires, string $dl = ''): string
{
    $exp = time() + $expires;
    return '/api/local-storage?' . http_build_query(['op' => $op, 'key' => $key, 'exp' => $exp, 'dl' => $dl, 'sig' => local_sig($op, $key, $exp, $dl)]);
}

/* ───────────── API común ───────────── */

function upload_url(string $key): string
{
    return storage_kind() === 's3' ? s3_presign('PUT', $key, 3600) : local_url('put', $key, 3600);
}

function download_url(string $key, ?string $downloadName = null, int $expires = 21600): string
{
    if (storage_kind() === 'local') return local_url('get', $key, $expires, $downloadName ?? '');
    $extra = $downloadName ? ['response-content-disposition' => "attachment; filename*=UTF-8''" . rawurlencode($downloadName)] : [];
    return s3_presign('GET', $key, $expires, $extra);
}

function storage_delete(string $key): void
{
    if (storage_kind() === 'local') {
        @unlink(local_path($key));
        return;
    }
    s3_request('DELETE', $key);
}

function storage_list(string $prefix): array
{
    if (storage_kind() === 'local') {
        $dir = local_root() . '/' . $prefix;
        if (!is_dir($dir)) return [];
        $out = [];
        $it = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($dir, FilesystemIterator::SKIP_DOTS));
        foreach ($it as $f) $out[] = substr($f->getPathname(), strlen(local_root()) + 1);
        return $out;
    }
    $keys = [];
    $token = null;
    do {
        $q = ['list-type' => '2', 'prefix' => $prefix];
        if ($token) $q['continuation-token'] = $token;
        [$status, $xml] = s3_request('GET', '', $q);
        if ($status !== 200) throw new RuntimeException("Bucket respondió $status");
        $doc = simplexml_load_string($xml);
        foreach ($doc->Contents ?? [] as $obj) $keys[] = (string)$obj->Key;
        $token = ((string)($doc->IsTruncated ?? 'false')) === 'true' ? (string)$doc->NextContinuationToken : null;
    } while ($token);
    return $keys;
}

function storage_delete_prefix(string $prefix): void
{
    $keys = storage_list($prefix);
    if (storage_kind() === 'local') {
        foreach ($keys as $k) storage_delete($k);
        return;
    }
    foreach (array_chunk($keys, 1000) as $chunk) {
        $xml = '<Delete><Quiet>true</Quiet>';
        foreach ($chunk as $k) $xml .= '<Object><Key>' . htmlspecialchars($k, ENT_XML1) . '</Key></Object>';
        $xml .= '</Delete>';
        s3_request('POST', '', ['delete' => ''], $xml, ['Content-MD5' => base64_encode(md5($xml, true)), 'Content-Type' => 'application/xml']);
    }
}

/** Crea la regla CORS del bucket si no tiene ninguna. */
function storage_ensure_cors(): string
{
    if (storage_kind() === 'local') return 'skipped';
    $origin = app_url();
    $host = parse_url($origin, PHP_URL_HOST);
    $need = [$origin];
    if ($host && !str_starts_with($host, 'www.')) $need[] = parse_url($origin, PHP_URL_SCHEME) . '://www.' . $host;
    [$status, $body] = s3_request('GET', '', ['cors' => '']);
    $current = [];
    if ($status === 200 && preg_match_all('#<AllowedOrigin>(.*?)</AllowedOrigin>#s', $body, $m)) {
        $current = array_map(fn($o) => html_entity_decode(trim($o), ENT_XML1 | ENT_QUOTES, 'UTF-8'), $m[1]);
    }
    // Si el bucket ya permite este dominio, listo; si tiene otra regla (p. ej. otro dominio), se agrega sin borrar la anterior.
    if ($status === 200 && !array_diff($need, $current) || in_array('*', $current, true)) return 'ok';
    $origins = array_values(array_unique(array_merge($need, $current)));
    $xml = '<CORSConfiguration><CORSRule>';
    foreach ($origins as $o) $xml .= '<AllowedOrigin>' . htmlspecialchars($o, ENT_XML1) . '</AllowedOrigin>';
    $xml .= '<AllowedMethod>GET</AllowedMethod><AllowedMethod>PUT</AllowedMethod><AllowedMethod>HEAD</AllowedMethod>'
        . '<AllowedHeader>*</AllowedHeader><ExposeHeader>ETag</ExposeHeader><ExposeHeader>Content-Length</ExposeHeader>'
        . '<MaxAgeSeconds>3600</MaxAgeSeconds></CORSRule></CORSConfiguration>';
    [$st] = s3_request('PUT', '', ['cors' => ''], $xml, ['Content-MD5' => base64_encode(md5($xml, true)), 'Content-Type' => 'application/xml']);
    return $st === 200 ? ($current ? 'updated' : 'created') : "error $st";
}

/** Sirve/recibe archivos del driver local. */
function handle_local_storage(): void
{
    if (storage_kind() !== 'local') fail('No disponible', 404);
    $op = $_GET['op'] ?? '';
    $key = $_GET['key'] ?? '';
    $exp = (int)($_GET['exp'] ?? 0);
    $dl = $_GET['dl'] ?? '';
    $sig = $_GET['sig'] ?? '';
    if ($exp < time() || !hash_equals(local_sig($op, $key, $exp, $dl), $sig)) fail('Firma inválida', 403);
    $path = local_path($key);
    if ($op === 'put' && $_SERVER['REQUEST_METHOD'] === 'PUT') {
        @mkdir(dirname($path), 0775, true);
        $in = fopen('php://input', 'rb');
        $out = fopen($path, 'wb');
        stream_copy_to_stream($in, $out);
        fclose($out);
        http_response_code(200);
        exit;
    }
    if ($op === 'get' && is_file($path)) {
        $mime = mime_content_type($path) ?: 'application/octet-stream';
        header("Content-Type: $mime");
        header('Cache-Control: private, max-age=3600');
        if ($dl) header("Content-Disposition: attachment; filename*=UTF-8''" . rawurlencode($dl));
        header('Content-Length: ' . filesize($path));
        readfile($path);
        exit;
    }
    fail('No encontrado', 404);
}
