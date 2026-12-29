<?php
/**
 * Pure-PHP Self-Hosted Web Push Engine (RFC 8291 aes128gcm + RFC 8292 VAPID ES256)
 * Zero Composer dependencies. Works on standard cPanel / LiteSpeed / Apache PHP 7.4+ hosts
 * with OpenSSL + cURL to deliver real background/closed-app push notifications to
 * Android Chrome/Edge/Firefox (FCM) and iOS 16.4+ Safari Home Screen PWAs (APNs).
 */

function wpB64UrlEncode($raw) {
    return rtrim(strtr(base64_encode($raw), '+/', '-_'), '=');
}

function wpB64UrlDecode($str) {
    $str = strtr((string)$str, '-_', '+/');
    $pad = strlen($str) % 4;
    if ($pad > 0) {
        $str .= str_repeat('=', 4 - $pad);
    }
    return base64_decode($str, true);
}

function wpCheckServerSupport() {
    $hasOpenSsl = function_exists('openssl_pkey_new')
        && function_exists('openssl_pkey_derive')
        && function_exists('openssl_sign')
        && function_exists('openssl_encrypt');
    $hasCurl = function_exists('curl_init');
    $missing = [];
    if (!$hasOpenSsl) $missing[] = 'openssl';
    if (!$hasCurl) $missing[] = 'curl';
    return [
        'supported' => $hasOpenSsl && $hasCurl,
        'missing' => $missing,
    ];
}

function wpRawP256PublicToPem($raw65) {
    // SubjectPublicKeyInfo ASN.1 DER header for uncompressed prime256v1 (P-256) public key
    $derPrefix = hex2bin('3059301306072a8648ce3d020106082a8648ce3d030107034200');
    $der = $derPrefix . $raw65;
    return "-----BEGIN PUBLIC KEY-----\n"
        . chunk_split(base64_encode($der), 64, "\n")
        . "-----END PUBLIC KEY-----\n";
}

function wpGenerateVapidKeys() {
    $key = openssl_pkey_new([
        'curve_name' => 'prime256v1',
        'private_key_type' => OPENSSL_KEYTYPE_EC,
    ]);
    if ($key === false) {
        throw new RuntimeException('OpenSSL failed to generate P-256 VAPID keypair.');
    }
    $privatePem = '';
    if (!openssl_pkey_export($key, $privatePem)) {
        throw new RuntimeException('OpenSSL failed to export VAPID private key.');
    }
    $details = openssl_pkey_get_details($key);
    if (!is_array($details) || empty($details['ec']['x']) || empty($details['ec']['y'])) {
        throw new RuntimeException('OpenSSL failed to read VAPID EC public coordinates.');
    }
    $x = str_pad($details['ec']['x'], 32, "\x00", STR_PAD_LEFT);
    $y = str_pad($details['ec']['y'], 32, "\x00", STR_PAD_LEFT);
    $publicRaw = "\x04" . $x . $y;
    return [
        'publicKey' => wpB64UrlEncode($publicRaw),
        'privatePem' => $privatePem,
        'createdAt' => gmdate('Y-m-d\TH:i:s.000\Z'),
    ];
}

function wpDerSigToRaw64($der) {
    $pos = 0;
    $len = strlen($der);
    if ($len < 8 || ord($der[$pos++]) !== 0x30) {
        throw new RuntimeException('Invalid ECDSA DER signature sequence.');
    }
    $seqLen = ord($der[$pos++]);
    if ($seqLen & 0x80) {
        $numBytes = $seqLen & 0x7f;
        $pos += $numBytes;
    }
    if ($pos >= $len || ord($der[$pos++]) !== 0x02) {
        throw new RuntimeException('Invalid ECDSA DER signature R tag.');
    }
    $rLen = ord($der[$pos++]);
    $r = substr($der, $pos, $rLen);
    $pos += $rLen;
    if ($pos >= $len || ord($der[$pos++]) !== 0x02) {
        throw new RuntimeException('Invalid ECDSA DER signature S tag.');
    }
    $sLen = ord($der[$pos++]);
    $s = substr($der, $pos, $sLen);

    $r = ltrim($r, "\x00");
    $s = ltrim($s, "\x00");
    $r = str_pad($r, 32, "\x00", STR_PAD_LEFT);
    $s = str_pad($s, 32, "\x00", STR_PAD_LEFT);
    if (strlen($r) !== 32 || strlen($s) !== 32) {
        throw new RuntimeException('Unexpected ECDSA R/S component length.');
    }
    return $r . $s;
}

function wpHkdfExpand32($prk, $info, $length) {
    $hash = hash_hmac('sha256', $info . "\x01", $prk, true);
    return substr($hash, 0, $length);
}

function wpEncryptPayloadAes128Gcm($uaPublicB64Url, $authB64Url, $payloadJson) {
    $uaPublic = wpB64UrlDecode($uaPublicB64Url);
    $authSecret = wpB64UrlDecode($authB64Url);
    if ($uaPublic === false || strlen($uaPublic) !== 65 || ord($uaPublic[0]) !== 0x04) {
        throw new RuntimeException('Invalid subscriber p256dh public key.');
    }
    if ($authSecret === false || strlen($authSecret) !== 16) {
        throw new RuntimeException('Invalid subscriber auth secret.');
    }

    $asKey = openssl_pkey_new([
        'curve_name' => 'prime256v1',
        'private_key_type' => OPENSSL_KEYTYPE_EC,
    ]);
    if ($asKey === false) {
        throw new RuntimeException('Failed to create ephemeral P-256 key.');
    }
    $asDetails = openssl_pkey_get_details($asKey);
    if (!is_array($asDetails) || empty($asDetails['ec']['x']) || empty($asDetails['ec']['y'])) {
        throw new RuntimeException('Failed to extract ephemeral EC coordinates.');
    }
    $asPublic = "\x04"
        . str_pad($asDetails['ec']['x'], 32, "\x00", STR_PAD_LEFT)
        . str_pad($asDetails['ec']['y'], 32, "\x00", STR_PAD_LEFT);

    $uaPubPem = wpRawP256PublicToPem($uaPublic);
    $uaPubKeyRes = openssl_pkey_get_public($uaPubPem);
    if ($uaPubKeyRes === false) {
        throw new RuntimeException('Failed to load subscriber public key PEM.');
    }

    $sharedSecret = openssl_pkey_derive($uaPubKeyRes, $asKey, 32);
    if ($sharedSecret === false || strlen($sharedSecret) === 0) {
        throw new RuntimeException('ECDH key derivation failed.');
    }
    if (strlen($sharedSecret) < 32) {
        $sharedSecret = str_pad($sharedSecret, 32, "\x00", STR_PAD_LEFT);
    }

    $salt = random_bytes(16);

    // RFC 8291 Section 3.3 Key Derivation
    $prkKey = hash_hmac('sha256', $sharedSecret, $authSecret, true);
    $keyInfo = "WebPush: info\x00" . $uaPublic . $asPublic;
    $ikm = wpHkdfExpand32($prkKey, $keyInfo, 32);

    // RFC 8188 Section 2.2/2.3 Content Encryption Key and Nonce
    $prk = hash_hmac('sha256', $ikm, $salt, true);
    $cek = wpHkdfExpand32($prk, "Content-Encoding: aes128gcm\x00", 16);
    $nonce = wpHkdfExpand32($prk, "Content-Encoding: nonce\x00", 12);

    // Single final record delimiter = 0x02 (RFC 8188)
    $padded = $payloadJson . "\x02";
    $tag = '';
    $ciphertext = openssl_encrypt(
        $padded,
        'aes-128-gcm',
        $cek,
        OPENSSL_RAW_DATA,
        $nonce,
        $tag,
        '',
        16
    );
    if ($ciphertext === false || strlen($tag) !== 16) {
        throw new RuntimeException('AES-128-GCM encryption failed.');
    }

    // Header: salt (16) || rs (4, uint32BE = 4096) || idlen (1, 65) || keyid (65)
    $header = $salt . pack('N', 4096) . chr(strlen($asPublic)) . $asPublic;
    return $header . $ciphertext . $tag;
}

function wpBuildVapidAuthorizationHeader($endpoint, $vapidKeys, $subject) {
    $parts = @parse_url($endpoint);
    if (!is_array($parts) || empty($parts['scheme']) || empty($parts['host'])) {
        throw new RuntimeException('Invalid push endpoint URL.');
    }
    $aud = $parts['scheme'] . '://' . $parts['host'];
    if (!empty($parts['port'])) {
        $aud .= ':' . (int)$parts['port'];
    }
    $header = wpB64UrlEncode(json_encode(['typ' => 'JWT', 'alg' => 'ES256']));
    $claims = wpB64UrlEncode(json_encode([
        'aud' => $aud,
        'exp' => time() + 43200,
        'sub' => $subject,
    ], JSON_UNESCAPED_SLASHES));
    $signingInput = $header . '.' . $claims;

    $derSig = '';
    $privKey = openssl_pkey_get_private($vapidKeys['privatePem']);
    if ($privKey === false) {
        throw new RuntimeException('Invalid VAPID private key.');
    }
    if (!openssl_sign($signingInput, $derSig, $privKey, OPENSSL_ALGO_SHA256)) {
        throw new RuntimeException('Failed to sign VAPID JWT.');
    }
    $rawSig = wpDerSigToRaw64($derSig);
    $jwt = $signingInput . '.' . wpB64UrlEncode($rawSig);
    return 'vapid t=' . $jwt . ',k=' . $vapidKeys['publicKey'];
}

function wpGetDefaultSubject() {
    $rawHost = !empty($_SERVER['HTTP_X_FORWARDED_HOST'])
        ? $_SERVER['HTTP_X_FORWARDED_HOST']
        : (!empty($_SERVER['HTTP_HOST']) ? $_SERVER['HTTP_HOST'] : 'example.com');
    $host = strtolower(preg_replace('/[^a-zA-Z0-9.-]/', '', explode(':', explode(',', $rawHost)[0])[0]));
    if ($host === '' || strpos($host, '.') === false || $host === 'localhost') {
        return 'mailto:admin@seddiqi-family.org';
    }
    return 'mailto:admin@' . $host;
}

/**
 * Sends a single encrypted Web Push notification.
 * Returns ['ok' => bool, 'status' => int, 'gone' => bool, 'error' => string]
 */
function wpSendWebPush($subscription, $payloadArray, $vapidKeys, $subject = '', $timeoutSec = 5, $ttlSec = 86400, $urgency = 'high') {
    $endpoint = trim((string)($subscription['endpoint'] ?? ''));
    $p256dh = trim((string)($subscription['p256dh'] ?? ''));
    $auth = trim((string)($subscription['auth'] ?? ''));
    if ($endpoint === '' || $p256dh === '' || $auth === '') {
        return ['ok' => false, 'status' => 0, 'gone' => true, 'error' => 'Incomplete push subscription.'];
    }
    if (stripos($endpoint, 'https://') !== 0) {
        return ['ok' => false, 'status' => 0, 'gone' => true, 'error' => 'Push endpoint must use HTTPS.'];
    }
    if ($subject === '') {
        $subject = wpGetDefaultSubject();
    }
    $cleanTtl = max(0, min(604800, (int)$ttlSec));
    $cleanUrgency = in_array($urgency, ['very-low', 'low', 'normal', 'high'], true) ? $urgency : 'high';

    try {
        $payloadJson = json_encode($payloadArray, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        $body = wpEncryptPayloadAes128Gcm($p256dh, $auth, $payloadJson);
        $authHeader = wpBuildVapidAuthorizationHeader($endpoint, $vapidKeys, $subject);
    } catch (Throwable $e) {
        return ['ok' => false, 'status' => 0, 'gone' => false, 'error' => $e->getMessage()];
    }

    $ch = curl_init($endpoint);
    if ($ch === false) {
        return ['ok' => false, 'status' => 0, 'gone' => false, 'error' => 'curl_init failed'];
    }
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => $body,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => $timeoutSec,
        CURLOPT_CONNECTTIMEOUT => 4,
        CURLOPT_IPRESOLVE => defined('CURL_IPRESOLVE_V4') ? CURL_IPRESOLVE_V4 : 1,
        CURLOPT_HTTPHEADER => [
            'Authorization: ' . $authHeader,
            'Content-Encoding: aes128gcm',
            'Content-Type: application/octet-stream',
            'Content-Length: ' . strlen($body),
            'TTL: ' . $cleanTtl,
            'Urgency: ' . $cleanUrgency,
        ],
    ]);
    $respBody = curl_exec($ch);
    $curlErr = curl_error($ch);
    $status = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    if ($status >= 200 && $status < 300) {
        return ['ok' => true, 'status' => $status, 'gone' => false, 'error' => ''];
    }
    $gone = ($status === 404 || $status === 410);
    $errMsg = $curlErr !== '' ? $curlErr : ('HTTP ' . $status . ($respBody ? ': ' . substr(strip_tags((string)$respBody), 0, 140) : ''));
    return ['ok' => false, 'status' => $status, 'gone' => $gone, 'error' => $errMsg];
}
