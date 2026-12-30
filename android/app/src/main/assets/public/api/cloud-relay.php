<?php
// Same-Origin Backend for cPanel/LiteSpeed/Apache Hosting (MySQL Primary + Firestore Fallback Relay)
// When api/db-config.php is configured with ENABLED => true, 100% of reads, writes, auth & analytics
// run directly on the host's MySQL database with zero Google Firestore quota usage.

require_once __DIR__ . '/mysql-adapter.php';
require_once __DIR__ . '/web-push.php';

// Enable gzip compression when supported to speed up JSON transfers on weak Iranian mobile internet
if (
    !headers_sent() &&
    extension_loaded('zlib') &&
    !ini_get('zlib.output_compression') &&
    isset($_SERVER['HTTP_ACCEPT_ENCODING']) &&
    stripos((string)$_SERVER['HTTP_ACCEPT_ENCODING'], 'gzip') !== false
) {
    @ob_start('ob_gzhandler');
}

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-cache, no-store, must-revalidate, max-age=0');
header('Pragma: no-cache');
header('Expires: 0');

// Restrict CORS strictly to same-origin host and Capacitor native shells (never wildcard on auth/write endpoints)
$reqOrigin = isset($_SERVER['HTTP_ORIGIN']) ? trim((string)$_SERVER['HTTP_ORIGIN']) : '';
$rawServerHost = !empty($_SERVER['HTTP_X_FORWARDED_HOST']) ? $_SERVER['HTTP_X_FORWARDED_HOST'] : (!empty($_SERVER['HTTP_HOST']) ? $_SERVER['HTTP_HOST'] : '');
$serverHost = strtolower(preg_replace('/[^a-zA-Z0-9.:-]/', '', explode(',', $rawServerHost)[0]));
if ($reqOrigin !== '') {
    $originParts = @parse_url($reqOrigin);
    $originHost = isset($originParts['host']) ? strtolower($originParts['host'] . (isset($originParts['port']) ? ':' . $originParts['port'] : '')) : '';
    $isCapacitorOrigin = in_array(strtolower($reqOrigin), ['capacitor://localhost', 'ionic://localhost', 'http://localhost', 'https://localhost'], true);
    $isSameHost = ($serverHost !== '' && $originHost !== '' && $originHost === $serverHost);
    if ($isSameHost || $isCapacitorOrigin) {
        header('Access-Control-Allow-Origin: ' . $reqOrigin);
        header('Vary: Origin');
        header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
        header('Access-Control-Allow-Headers: Content-Type, Cache-Control, Pragma, Authorization, X-Admin-Token, X-Auth-Token');
    }
}

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

$manifestVer = '8.10.2';
$manifestBuildTs = '2026-12-09-1600';
$appVersionJsonPath = dirname(__DIR__) . '/app-version.json';
if (is_file($appVersionJsonPath) && is_readable($appVersionJsonPath)) {
    $parsedVer = json_decode((string)@file_get_contents($appVersionJsonPath), true);
    if (is_array($parsedVer)) {
        if (!empty($parsedVer['version']) && is_string($parsedVer['version'])) {
            $manifestVer = trim($parsedVer['version']);
        }
        if (!empty($parsedVer['buildTimestamp']) && is_string($parsedVer['buildTimestamp'])) {
            $manifestBuildTs = trim($parsedVer['buildTimestamp']);
        }
    }
}
define('APP_VER', $manifestVer);
define('BUILD_TS', $manifestBuildTs);
define('FB_PROJECT', 'scenic-skyline-nx4wp');
define('FB_DB', 'ai-studio-remix-03dd66ca-422f-434f-aadd-f5a4993552f4');
define('FB_API_KEY', 'AIzaSyAnymrtVwhsU53_hIV6aud8SOa-SH7yIsU');
define('FB_DOC_BASE', 'projects/' . FB_PROJECT . '/databases/' . FB_DB . '/documents');
define('FB_REST_BASE', 'https://firestore.googleapis.com/v1/' . FB_DOC_BASE);

$mysqlConn = mysqlTryConnect();
$pdo = $mysqlConn['pdo'];
$dbDriver = !empty($mysqlConn['driver']) ? $mysqlConn['driver'] : ($pdo ? mysqlGetDriverName($pdo) : null);
$mysqlConfigured = !empty($mysqlConn['configured']);
$mysqlError = $mysqlConn['error'];
$storageEngine = $pdo ? ($dbDriver === 'sqlite' ? 'sqlite' : 'mysql') : ($mysqlConfigured ? 'mysql_error' : 'firestore');

function jsonExit($payload, $statusCode = 200) {
    http_response_code($statusCode);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function getBearerTokenFromHeaders($bodyFallbackToken = '') {
    $auth = '';
    if (!empty($_SERVER['HTTP_AUTHORIZATION'])) {
        $auth = (string)$_SERVER['HTTP_AUTHORIZATION'];
    } elseif (!empty($_SERVER['REDIRECT_HTTP_AUTHORIZATION'])) {
        $auth = (string)$_SERVER['REDIRECT_HTTP_AUTHORIZATION'];
    } elseif (function_exists('getallheaders')) {
        $headers = getallheaders();
        if (is_array($headers)) {
            foreach ($headers as $k => $v) {
                $lk = strtolower((string)$k);
                if ($lk === 'authorization') {
                    $auth = (string)$v;
                    break;
                }
                if (($lk === 'x-admin-token' || $lk === 'x-auth-token') && trim((string)$v) !== '') {
                    return trim((string)$v);
                }
            }
        }
    } elseif (function_exists('apache_request_headers')) {
        $headers = apache_request_headers();
        if (is_array($headers)) {
            foreach ($headers as $k => $v) {
                $lk = strtolower((string)$k);
                if ($lk === 'authorization') {
                    $auth = (string)$v;
                    break;
                }
                if (($lk === 'x-admin-token' || $lk === 'x-auth-token') && trim((string)$v) !== '') {
                    return trim((string)$v);
                }
            }
        }
    }
    if (stripos($auth, 'Bearer ') === 0) {
        return trim(substr($auth, 7));
    }
    if (!empty($_SERVER['HTTP_X_ADMIN_TOKEN'])) {
        return trim((string)$_SERVER['HTTP_X_ADMIN_TOKEN']);
    }
    if (!empty($_SERVER['HTTP_X_AUTH_TOKEN'])) {
        return trim((string)$_SERVER['HTTP_X_AUTH_TOKEN']);
    }
    if (is_string($bodyFallbackToken) && trim($bodyFallbackToken) !== '') {
        return trim($bodyFallbackToken);
    }
    return '';
}

function b64UrlEncode($data) {
    return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
}

function b64UrlDecode($str) {
    $pad = strlen($str) % 4;
    if ($pad) $str .= str_repeat('=', 4 - $pad);
    return base64_decode(strtr($str, '-_', '+/'));
}

function getDefaultPasscodesMap() {
    return [
        'super' => '225225',
        'editor' => '5869',
        'privacy' => '9095',
        'charity' => '3030',
    ];
}

function phpHashPasswordPBKDF2($plain, $existingSalt = null) {
    $salt = ($existingSalt && is_string($existingSalt)) ? $existingSalt : bin2hex(random_bytes(16));
    $hash = hash_pbkdf2('sha256', (string)$plain, $salt, 100000, 64, false);
    return ['salt' => $salt, 'hash' => $hash];
}

function phpVerifyPasswordPBKDF2($plain, $salt, $expectedHex) {
    if (!$plain || !$salt || !$expectedHex || strlen($expectedHex) !== 64) return false;
    $derived = hash_pbkdf2('sha256', (string)$plain, (string)$salt, 100000, 64, false);
    return hash_equals(strtolower($expectedHex), strtolower($derived));
}

function phpEncryptCredentialForManager($plain, $secret) {
    $key = hash('sha256', (string)$secret . ':charity_cred_v1', true);
    $iv = random_bytes(12);
    $tag = '';
    if (function_exists('openssl_encrypt') && in_array('aes-256-gcm', openssl_get_cipher_methods(), true)) {
        $enc = openssl_encrypt((string)$plain, 'aes-256-gcm', $key, OPENSSL_RAW_DATA, $iv, $tag, '', 16);
        if ($enc !== false && $tag !== '') {
            return b64UrlEncode($iv) . '.' . b64UrlEncode($tag) . '.' . b64UrlEncode($enc);
        }
    }
    if (function_exists('openssl_encrypt')) {
        $iv16 = random_bytes(16);
        $enc = openssl_encrypt((string)$plain, 'aes-256-cbc', $key, OPENSSL_RAW_DATA, $iv16);
        if ($enc !== false) {
            $mac = hash_hmac('sha256', $iv16 . $enc, $key, true);
            return 'cbc.' . b64UrlEncode($iv16) . '.' . b64UrlEncode($mac) . '.' . b64UrlEncode($enc);
        }
    }
    return '';
}

function phpDecryptCredentialForManager($token, $secret) {
    if (!$token || !is_string($token)) return null;
    $parts = explode('.', $token);
    $key = hash('sha256', (string)$secret . ':charity_cred_v1', true);
    if (count($parts) === 3 && function_exists('openssl_decrypt') && in_array('aes-256-gcm', openssl_get_cipher_methods(), true)) {
        $iv = b64UrlDecode($parts[0]);
        $tag = b64UrlDecode($parts[1]);
        $enc = b64UrlDecode($parts[2]);
        if ($iv !== false && $tag !== false && $enc !== false) {
            $plain = openssl_decrypt($enc, 'aes-256-gcm', $key, OPENSSL_RAW_DATA, $iv, $tag);
            if ($plain !== false && $plain !== '') return $plain;
        }
    } elseif (count($parts) === 4 && $parts[0] === 'cbc' && function_exists('openssl_decrypt')) {
        $iv16 = b64UrlDecode($parts[1]);
        $mac = b64UrlDecode($parts[2]);
        $enc = b64UrlDecode($parts[3]);
        if ($iv16 !== false && $mac !== false && $enc !== false) {
            $expectedMac = hash_hmac('sha256', $iv16 . $enc, $key, true);
            if (hash_equals($expectedMac, $mac)) {
                $plain = openssl_decrypt($enc, 'aes-256-cbc', $key, OPENSSL_RAW_DATA, $iv16);
                if ($plain !== false && $plain !== '') return $plain;
            }
        }
    }
    return null;
}

function phpSignScopedToken(array $claims, $secret, $ttlSeconds = 43200) {
    $now = time();
    $payloadArr = array_merge($claims, ['iat' => $now, 'exp' => $now + $ttlSeconds]);
    $payload = b64UrlEncode(json_encode($payloadArr));
    $sig = b64UrlEncode(hash_hmac('sha256', $payload, $secret, true));
    return $payload . '.' . $sig;
}

function phpVerifyScopedToken($token, $secret) {
    if (!$token || !is_string($token) || !$secret) return null;
    $parts = explode('.', $token);
    if (count($parts) !== 2) return null;
    [$payload, $sig] = $parts;
    $expected = b64UrlEncode(hash_hmac('sha256', $payload, $secret, true));
    if (!hash_equals($expected, $sig)) return null;
    $json = b64UrlDecode($payload);
    $parsed = $json ? json_decode($json, true) : null;
    if (!is_array($parsed)) return null;
    if (isset($parsed['exp']) && is_numeric($parsed['exp']) && intval($parsed['exp']) < time()) {
        return null;
    }
    return $parsed;
}

function phpVerifySingleSectionPasscode($secDoc, $section, $inputPasscode) {
    $defaults = getDefaultPasscodesMap();
    $entry = (is_array($secDoc) && isset($secDoc[$section]) && is_array($secDoc[$section])) ? $secDoc[$section] : null;
    if ($section !== 'super' && $entry && isset($entry['enabled']) && $entry['enabled'] === false) {
        return ['valid' => true, 'bypass' => true];
    }
    $trimmed = trim((string)$inputPasscode);
    if ($trimmed === '') return ['valid' => false, 'bypass' => false];
    if ($entry && !empty($entry['hash']) && strlen((string)$entry['hash']) === 64 && !empty($entry['salt'])) {
        return ['valid' => phpVerifyPasswordPBKDF2($trimmed, (string)$entry['salt'], (string)$entry['hash']), 'bypass' => false];
    }
    return ['valid' => isset($defaults[$section]) && hash_equals($defaults[$section], $trimmed), 'bypass' => false];
}

function phpSanitizeHttpUrl($raw) {
    if ($raw === null) return ['valid' => true, 'value' => ''];
    $str = trim((string)$raw);
    if ($str === '') return ['valid' => true, 'value' => ''];
    if (strlen($str) > 500) return ['valid' => false, 'value' => ''];
    $parsed = @parse_url($str);
    if (!$parsed || empty($parsed['scheme']) || empty($parsed['host'])) {
        return ['valid' => false, 'value' => ''];
    }
    $scheme = strtolower($parsed['scheme']);
    if ($scheme !== 'http' && $scheme !== 'https') {
        return ['valid' => false, 'value' => ''];
    }
    return ['valid' => true, 'value' => $str];
}

function httpRequest($url, $method = 'GET', $body = null) {
    $headers = ['Content-Type: application/json'];
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_CUSTOMREQUEST, $method);
        curl_setopt($ch, CURLOPT_TIMEOUT, 25);
        curl_setopt($ch, CURLOPT_CONNECTTIMEOUT, 8);
        curl_setopt($ch, CURLOPT_HTTPHEADER, $headers);
        if ($body !== null) {
            curl_setopt($ch, CURLOPT_POSTFIELDS, $body);
        }
        $resp = curl_exec($ch);
        $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $err = curl_error($ch);
        curl_close($ch);
        return ['status' => (int)$code, 'body' => $resp === false ? '' : $resp, 'error' => $err];
    }

    $opts = [
        'http' => [
            'method' => $method,
            'header' => "Content-Type: application/json\r\n",
            'timeout' => 25,
            'ignore_errors' => true,
        ],
    ];
    if ($body !== null) {
        $opts['http']['content'] = $body;
    }
    $ctx = stream_context_create($opts);
    $resp = @file_get_contents($url, false, $ctx);
    $code = 0;
    if (isset($http_response_header) && is_array($http_response_header) && isset($http_response_header[0])) {
        if (preg_match('/HTTP\/\S+\s+(\d+)/', $http_response_header[0], $m)) {
            $code = (int)$m[1];
        }
    }
    return ['status' => $code, 'body' => $resp === false ? '' : $resp, 'error' => ''];
}

function isQuotaError($status, $text) {
    if ($status === 429) return true;
    $lower = strtolower((string)$text);
    return strpos($lower, 'resource_exhausted') !== false || strpos($lower, 'quota') !== false;
}

function fsValueToPhp($val) {
    if (!is_array($val)) return null;
    if (array_key_exists('nullValue', $val)) return null;
    if (array_key_exists('booleanValue', $val)) return (bool)$val['booleanValue'];
    if (array_key_exists('integerValue', $val)) return (int)$val['integerValue'];
    if (array_key_exists('doubleValue', $val)) return (float)$val['doubleValue'];
    if (array_key_exists('stringValue', $val)) return (string)$val['stringValue'];
    if (array_key_exists('timestampValue', $val)) return (string)$val['timestampValue'];
    if (array_key_exists('referenceValue', $val)) return (string)$val['referenceValue'];
    if (array_key_exists('arrayValue', $val)) {
        $arr = [];
        if (isset($val['arrayValue']['values']) && is_array($val['arrayValue']['values'])) {
            foreach ($val['arrayValue']['values'] as $v) {
                $arr[] = fsValueToPhp($v);
            }
        }
        return $arr;
    }
    if (array_key_exists('mapValue', $val)) {
        $obj = [];
        if (isset($val['mapValue']['fields']) && is_array($val['mapValue']['fields'])) {
            foreach ($val['mapValue']['fields'] as $k => $v) {
                $obj[$k] = fsValueToPhp($v);
            }
        }
        return $obj;
    }
    return null;
}

function fsDocToAssoc($docJson) {
    if (!is_array($docJson) || empty($docJson['name'])) return null;
    $parts = explode('/', $docJson['name']);
    $id = urldecode(end($parts));
    $data = [];
    if (isset($docJson['fields']) && is_array($docJson['fields'])) {
        foreach ($docJson['fields'] as $k => $v) {
            $data[$k] = fsValueToPhp($v);
        }
    }
    return ['id' => $id, 'data' => $data];
}

function isAssocArray($arr) {
    if (!is_array($arr) || empty($arr)) return false;
    return array_keys($arr) !== range(0, count($arr) - 1);
}

function phpToFsValue($val) {
    if ($val === null) return ['nullValue' => null];
    if (is_bool($val)) return ['booleanValue' => $val];
    if (is_int($val)) return ['integerValue' => (string)$val];
    if (is_float($val)) {
        return is_finite($val) ? ['doubleValue' => $val] : ['nullValue' => null];
    }
    if (is_string($val)) return ['stringValue' => $val];
    if ($val instanceof stdClass) {
        return ['mapValue' => ['fields' => new stdClass()]];
    }
    if (is_array($val)) {
        if (isAssocArray($val)) {
            return ['mapValue' => ['fields' => phpToFsFields($val)]];
        }
        $values = [];
        foreach ($val as $item) {
            $values[] = phpToFsValue($item);
        }
        return ['arrayValue' => ['values' => $values]];
    }
    return ['stringValue' => (string)$val];
}

function phpToFsFields($arr) {
    $fields = new stdClass();
    if (!is_array($arr)) return $fields;
    foreach ($arr as $k => $v) {
        if ($v !== null) {
            $fields->{(string)$k} = phpToFsValue($v);
        }
    }
    return $fields;
}

function fsRunStructuredQuery($structuredQuery) {
    $url = FB_REST_BASE . ':runQuery?key=' . urlencode(FB_API_KEY);
    $payload = json_encode(['structuredQuery' => $structuredQuery]);
    $res = httpRequest($url, 'POST', $payload);
    if ($res['status'] < 200 || $res['status'] >= 300) {
        if (isQuotaError($res['status'], $res['body'])) {
            throw new Exception('QUOTA_EXCEEDED');
        }
        throw new Exception('Firestore query failed (' . $res['status'] . ')');
    }
    $rows = json_decode($res['body'], true);
    $out = [];
    if (is_array($rows)) {
        foreach ($rows as $row) {
            if (isset($row['document'])) {
                $parsed = fsDocToAssoc($row['document']);
                if ($parsed) $out[] = $parsed;
            }
        }
    }
    return $out;
}

function fsRunQueryCollection($col) {
    return fsRunStructuredQuery(['from' => [['collectionId' => $col]]]);
}

function fsRunQueryPendingProposals() {
    $rows = fsRunStructuredQuery([
        'from' => [['collectionId' => 'change_proposals']],
        'where' => [
            'fieldFilter' => [
                'field' => ['fieldPath' => 'status'],
                'op' => 'EQUAL',
                'value' => ['stringValue' => 'pending'],
            ],
        ],
    ]);
    usort($rows, function($a, $b) {
        $ta = isset($a['data']['timestamp']) ? strtotime((string)$a['data']['timestamp']) : 0;
        $tb = isset($b['data']['timestamp']) ? strtotime((string)$b['data']['timestamp']) : 0;
        return $tb <=> $ta;
    });
    return $rows;
}

function fsRunQueryRecentProposals($limit = 100) {
    try {
        return fsRunStructuredQuery([
            'from' => [['collectionId' => 'change_proposals']],
            'orderBy' => [['field' => ['fieldPath' => 'timestamp'], 'direction' => 'DESCENDING']],
            'limit' => (int)$limit,
        ]);
    } catch (Exception $e) {
        if ($e->getMessage() === 'QUOTA_EXCEEDED') throw $e;
        return fsRunQueryCollection('change_proposals');
    }
}

function fsRunQueryPendingAndRecentProposals($limit = 100) {
    $merged = [];
    $seen = [];
    $pending = fsRunQueryPendingProposals();
    foreach ($pending as $item) {
        if (!empty($item['id'])) {
            $seen[$item['id']] = true;
            $merged[] = $item;
        }
    }
    try {
        $recent = fsRunQueryRecentProposals($limit);
        foreach ($recent as $item) {
            if (!empty($item['id']) && empty($seen[$item['id']])) {
                $seen[$item['id']] = true;
                $merged[] = $item;
            }
        }
    } catch (Exception $e) {
        if ($e->getMessage() === 'QUOTA_EXCEEDED') throw $e;
    }
    return $merged;
}

function isMediaPlaceholderStr($val) {
    if (!is_string($val)) return false;
    return in_array($val, ['[media-preview-omitted]', '[media-omitted-in-audit]', '[omitted]'], true);
}

function memberHasMediaPlaceholder($memberData) {
    if (!is_array($memberData)) return false;
    foreach (['avatar', 'photoUrl', 'gravePhoto'] as $f) {
        if (isset($memberData[$f]) && isMediaPlaceholderStr($memberData[$f])) return true;
    }
    foreach (['documents', 'audioMemories', 'videoMemories'] as $af) {
        if (isset($memberData[$af]) && is_array($memberData[$af])) {
            foreach ($memberData[$af] as $item) {
                if (!is_array($item)) continue;
                if (isset($item['url']) && isMediaPlaceholderStr($item['url'])) return true;
                if (isset($item['posterUrl']) && isMediaPlaceholderStr($item['posterUrl'])) return true;
            }
        }
    }
    return false;
}

function restoreOmittedMediaBeforeSaveUniversal($memberData, $pdo = null, $prefetchedById = null) {
    if (!is_array($memberData)) return $memberData;
    $omitted = isset($memberData['_omittedMediaFields']) && is_array($memberData['_omittedMediaFields'])
        ? $memberData['_omittedMediaFields']
        : [];
    unset($memberData['_omittedMediaFields']);
    if (empty($memberData['id'])) return $memberData;

    $scalarMediaFields = ['avatar', 'photoUrl', 'gravePhoto'];
    $arrayMediaFields = ['documents', 'audioMemories', 'videoMemories'];
    $hasMissingScalarOrArray = false;
    if ($pdo) {
        foreach (array_merge($scalarMediaFields, $arrayMediaFields) as $mf) {
            if (!array_key_exists($mf, $memberData)) {
                $hasMissingScalarOrArray = true;
                break;
            }
        }
    }
    $hasPlaceholder = memberHasMediaPlaceholder($memberData);
    if (empty($omitted) && !$hasMissingScalarOrArray && !$hasPlaceholder) {
        return $memberData;
    }

    try {
        $docId = (string)$memberData['id'];
        if (is_array($prefetchedById)) {
            $live = isset($prefetchedById[$docId]) && is_array($prefetchedById[$docId]) ? $prefetchedById[$docId] : null;
        } else {
            $live = $pdo ? mysqlGetDoc($pdo, 'members', $docId) : fsGetDoc('members', $docId);
        }
        if (is_array($live)) {
            foreach ($omitted as $field) {
                $f = (string)$field;
                if (!array_key_exists($f, $memberData) && array_key_exists($f, $live)) {
                    $memberData[$f] = $live[$f];
                }
            }
            foreach ($scalarMediaFields as $f) {
                $incomingIsPlaceholder = array_key_exists($f, $memberData) && isMediaPlaceholderStr($memberData[$f]);
                if ((!array_key_exists($f, $memberData) || $incomingIsPlaceholder) && array_key_exists($f, $live) && $live[$f] !== '' && $live[$f] !== null) {
                    $memberData[$f] = $live[$f];
                } elseif ($incomingIsPlaceholder) {
                    unset($memberData[$f]);
                }
            }
            foreach ($arrayMediaFields as $af) {
                if (!array_key_exists($af, $memberData)) {
                    if ($pdo && array_key_exists($af, $live)) {
                        $memberData[$af] = $live[$af];
                    }
                    continue;
                }
                if (is_array($memberData[$af]) && isset($live[$af]) && is_array($live[$af])) {
                    $liveById = [];
                    foreach ($live[$af] as $li) {
                        if (is_array($li) && !empty($li['id'])) $liveById[(string)$li['id']] = $li;
                    }
                    foreach ($memberData[$af] as $idx => $item) {
                        if (!is_array($item)) continue;
                        $li = (!empty($item['id']) && isset($liveById[(string)$item['id']])) ? $liveById[(string)$item['id']] : null;
                        if (isset($item['url']) && isMediaPlaceholderStr($item['url'])) {
                            $memberData[$af][$idx]['url'] = ($li && isset($li['url'])) ? $li['url'] : '';
                        }
                        if (isset($item['posterUrl']) && isMediaPlaceholderStr($item['posterUrl'])) {
                            $memberData[$af][$idx]['posterUrl'] = ($li && isset($li['posterUrl'])) ? $li['posterUrl'] : '';
                        }
                    }
                }
            }
        } else {
            // Even without a live doc, strip placeholder tokens so garbage strings are never persisted
            foreach ($scalarMediaFields as $f) {
                if (isset($memberData[$f]) && isMediaPlaceholderStr($memberData[$f])) {
                    unset($memberData[$f]);
                }
            }
        }
    } catch (Throwable $e) {
        foreach ($scalarMediaFields as $f) {
            if (isset($memberData[$f]) && isMediaPlaceholderStr($memberData[$f])) {
                unset($memberData[$f]);
            }
        }
    }
    return $memberData;
}

function fsGetDoc($col, $docId) {
    $url = FB_REST_BASE . '/' . rawurlencode($col) . '/' . rawurlencode($docId) . '?key=' . urlencode(FB_API_KEY);
    $res = httpRequest($url, 'GET');
    if ($res['status'] === 404) return null;
    if ($res['status'] < 200 || $res['status'] >= 300) {
        if (isQuotaError($res['status'], $res['body'])) {
            throw new Exception('QUOTA_EXCEEDED');
        }
        throw new Exception('Firestore get failed (' . $res['status'] . ')');
    }
    $json = json_decode($res['body'], true);
    $parsed = fsDocToAssoc($json);
    return $parsed ? $parsed['data'] : null;
}

function fsSetDoc($col, $docId, $data, $merge = false) {
    $qs = 'key=' . urlencode(FB_API_KEY);
    if ($merge && is_array($data)) {
        foreach (array_keys($data) as $k) {
            $safe = preg_match('/^[a-zA-Z_][a-zA-Z0-9_]*$/', $k) ? $k : '`' . str_replace('`', '', $k) . '`';
            $qs .= '&updateMask.fieldPaths=' . urlencode($safe);
        }
    }
    $url = FB_REST_BASE . '/' . rawurlencode($col) . '/' . rawurlencode($docId) . '?' . $qs;
    $body = json_encode(['fields' => phpToFsFields($data)]);
    $res = httpRequest($url, 'PATCH', $body);
    if ($res['status'] < 200 || $res['status'] >= 300) {
        if (isQuotaError($res['status'], $res['body'])) {
            throw new Exception('QUOTA_EXCEEDED');
        }
        throw new Exception('Firestore set failed (' . $res['status'] . ')');
    }
}

function fsDeleteDoc($col, $docId) {
    $url = FB_REST_BASE . '/' . rawurlencode($col) . '/' . rawurlencode($docId) . '?key=' . urlencode(FB_API_KEY);
    $res = httpRequest($url, 'DELETE');
    if ($res['status'] !== 404 && ($res['status'] < 200 || $res['status'] >= 300)) {
        if (isQuotaError($res['status'], $res['body'])) {
            throw new Exception('QUOTA_EXCEEDED');
        }
        throw new Exception('Firestore delete failed (' . $res['status'] . ')');
    }
}

function fsCommitWrites($writes) {
    if (empty($writes)) return;
    $url = FB_REST_BASE . ':commit?key=' . urlencode(FB_API_KEY);
    for ($i = 0; $i < count($writes); $i += 300) {
        $chunk = array_slice($writes, $i, 300);
        $res = httpRequest($url, 'POST', json_encode(['writes' => $chunk]));
        if ($res['status'] < 200 || $res['status'] >= 300) {
            if (isQuotaError($res['status'], $res['body'])) {
                throw new Exception('QUOTA_EXCEEDED');
            }
            throw new Exception('Firestore commit failed (' . $res['status'] . ')');
        }
    }
}

function ensureMysqlOrFailIfConfigured($pdo, $mysqlConfigured, $mysqlError) {
    if ($mysqlConfigured && !$pdo) {
        jsonExit([
            'ok' => false,
            'storageEngine' => 'mysql',
            'mysqlConfigured' => true,
            'mysqlConnected' => false,
            'error' => 'خطا در اتصال به دیتابیس MySQL هاست: ' . ($mysqlError ?: 'مشخصات db-config.php را بررسی کنید.'),
        ], 503);
    }
}

$action = isset($_GET['action']) ? $_GET['action'] : '';

// =========================================================================
// Sitemap & Robots.txt
// =========================================================================
if ($action === 'sitemap' || $action === 'robots') {
    $rawHost = !empty($_SERVER['HTTP_X_FORWARDED_HOST']) ? $_SERVER['HTTP_X_FORWARDED_HOST'] : (!empty($_SERVER['HTTP_HOST']) ? $_SERVER['HTTP_HOST'] : '');
    $host = preg_replace('/[^a-zA-Z0-9.:-]/', '', explode(',', $rawHost)[0]);
    $isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (!empty($_SERVER['HTTP_X_FORWARDED_PROTO']) && strtolower(explode(',', $_SERVER['HTTP_X_FORWARDED_PROTO'])[0]) === 'https')
        || (isset($_SERVER['SERVER_PORT']) && (int)$_SERVER['SERVER_PORT'] === 443);
    $proto = $isHttps ? 'https' : 'http';
    $baseUrl = $host ? ($proto . '://' . $host) : '';

    if ($action === 'robots') {
        header('Content-Type: text/plain; charset=utf-8');
        header('Cache-Control: public, max-age=3600');
        echo "User-agent: *\nAllow: /\nDisallow: /api/\n\n";
        if ($baseUrl) {
            echo "Sitemap: " . $baseUrl . "/sitemap.xml\n";
        }
        exit;
    }

    header('Content-Type: application/xml; charset=utf-8');
    header('Cache-Control: public, max-age=3600');
    $today = gmdate('Y-m-d');
    $members = [];
    if ($pdo) {
        foreach (mysqlListCollection($pdo, 'members') as $item) {
            $mId = !empty($item['data']['id']) ? (string)$item['data']['id'] : $item['id'];
            if ($mId !== '') $members[$mId] = $item['data'];
        }
    }
    if (empty($members)) {
        $initPath = dirname(__DIR__) . '/initial_data.json';
        if (file_exists($initPath)) {
            $decoded = json_decode(file_get_contents($initPath), true);
            if (is_array($decoded)) $members = $decoded;
        }
    }

    $isProtectedFemale = function($member) use (&$members) {
        if (!is_array($member) || ($member['gender'] ?? '') !== 'female') return false;
        $mId = $member['id'] ?? '';
        if (!$mId) return false;
        $children = [];
        foreach ($members as $c) {
            if (is_array($c) && ($c['motherId'] ?? '') === $mId) $children[] = $c;
        }
        if (empty($children)) return false;

        $isExternalFather = function($father) use ($member) {
            if (!$father || !is_array($father)) return true;
            $fId = (string)($father['id'] ?? '');
            if (strpos($fId, 'm_sp_') === 0 && empty($father['fatherId']) && empty($father['motherId'])) return true;
            if (empty($father['fatherId']) && empty($father['motherId'])) {
                $fClan = trim((string)($father['clan'] ?? ''));
                $mClan = trim((string)($member['clan'] ?? ''));
                if ($fClan && $mClan && $fClan !== $mClan) return true;
                $fLast = trim((string)($father['lastName'] ?? ''));
                $mLast = trim((string)($member['lastName'] ?? ''));
                if ($fLast && $mLast && $fLast !== $mLast) return true;
            }
            return false;
        };

        foreach ($children as $c) {
            $fId = $c['fatherId'] ?? '';
            if (!$fId || !isset($members[$fId]) || $isExternalFather($members[$fId])) {
                return true;
            }
        }
        return false;
    };

    $xmlEsc = function($str) {
        return htmlspecialchars((string)$str, ENT_XML1 | ENT_QUOTES, 'UTF-8');
    };

    echo "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n";
    echo "<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n";
    $staticUrls = [
        ['loc' => $baseUrl . '/', 'freq' => 'daily', 'pri' => '1.0'],
        ['loc' => $baseUrl . '/?tab=about', 'freq' => 'weekly', 'pri' => '0.9'],
        ['loc' => $baseUrl . '/?tab=reports', 'freq' => 'weekly', 'pri' => '0.8'],
        ['loc' => $baseUrl . '/ads', 'freq' => 'daily', 'pri' => '0.8'],
    ];
    foreach ($staticUrls as $u) {
        echo "  <url>\n";
        echo "    <loc>" . $xmlEsc($u['loc']) . "</loc>\n";
        echo "    <lastmod>" . $today . "</lastmod>\n";
        echo "    <changefreq>" . $u['freq'] . "</changefreq>\n";
        echo "    <priority>" . $u['pri'] . "</priority>\n";
        echo "  </url>\n";
    }
    if ($pdo) {
        $adsSettingsDoc = mysqlGetDoc($pdo, 'app_settings', 'community_ads_settings');
        $adsSeoEnabled = !is_array($adsSettingsDoc) || !isset($adsSettingsDoc['enableGoogleSeo']) || $adsSettingsDoc['enableGoogleSeo'] !== false;
        if ($adsSeoEnabled) {
            foreach (mysqlListCollection($pdo, 'community_ads') as $adItem) {
                $ad = is_array($adItem['data'] ?? null) ? $adItem['data'] : [];
                $adId = !empty($ad['id']) ? (string)$ad['id'] : (string)$adItem['id'];
                if ($adId === '' || ($ad['status'] ?? 'active') !== 'active') continue;
                if (isset($ad['allowGoogleIndexing']) && $ad['allowGoogleIndexing'] === false) continue;
                echo "  <url>\n";
                echo "    <loc>" . $xmlEsc($baseUrl . '/ads/' . rawurlencode($adId)) . "</loc>\n";
                echo "    <lastmod>" . $today . "</lastmod>\n";
                echo "    <changefreq>weekly</changefreq>\n";
                echo "    <priority>0.7</priority>\n";
                echo "  </url>\n";
            }
        }
    }
    foreach ($members as $id => $m) {
        if ($isProtectedFemale($m)) continue;
        echo "  <url>\n";
        echo "    <loc>" . $xmlEsc($baseUrl . '/?member=' . rawurlencode((string)$id)) . "</loc>\n";
        echo "    <lastmod>" . $today . "</lastmod>\n";
        echo "    <changefreq>weekly</changefreq>\n";
        echo "    <priority>0.8</priority>\n";
        echo "  </url>\n";
    }
    echo "</urlset>";
    exit;
}

// =========================================================================
// Version & Engine Discovery
// =========================================================================
if ($action === 'version') {
    $revs = $pdo ? mysqlGetRevisions($pdo) : ['dataRevision' => null, 'settingsRevision' => null];
    $hostMemberCount = $pdo ? mysqlCountCollection($pdo, 'members') : null;
    jsonExit([
        'ok' => true,
        'version' => APP_VER,
        'buildTimestamp' => BUILD_TS,
        'serverTime' => gmdate('c'),
        'storageEngine' => $storageEngine,
        'hostStorageConnected' => BooleanVal($pdo),
        'hostStorageMemberCount' => $hostMemberCount,
        'mysqlConfigured' => $mysqlConfigured,
        'mysqlConnected' => ($storageEngine === 'mysql'),
        'mysqlError' => $mysqlError,
        'dataRevision' => $revs['dataRevision'],
        'settingsRevision' => $revs['settingsRevision'],
    ]);
}

function BooleanVal($v) {
    return !empty($v);
}

if ($action === 'bump_revision' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    if ($pdo) {
        $rawBody = file_get_contents('php://input');
        $reqData = json_decode($rawBody, true);
        $reason = is_array($reqData) && !empty($reqData['reason']) ? (string)$reqData['reason'] : 'client_write';
        $settingsOnly = in_array($reason, ['save_settings', 'save_features_visibility', 'save_charity_settings', 'save_community_ads_settings'], true);
        $revs = mysqlBumpRevision($pdo, $reason, $settingsOnly);
        jsonExit([
            'ok' => true,
            'storageEngine' => $storageEngine,
            'hostStorageConnected' => true,
            'dataRevision' => $revs['dataRevision'],
            'settingsRevision' => $revs['settingsRevision'],
            'serverTime' => gmdate('c'),
        ]);
    }
    jsonExit(['ok' => true, 'storageEngine' => $storageEngine, 'serverTime' => gmdate('c')]);
}

function phpResolveCharityCallerScope($pdo, $mysqlConn) {
    $bearer = getBearerTokenFromHeaders();
    if ($bearer === '') return ['isManager' => false, 'selfMemberId' => ''];
    $secret = phpGetAuthSecretUniversal($pdo, $mysqlConn);
    $claims = phpVerifyScopedToken($bearer, $secret);
    if (!is_array($claims)) return ['isManager' => false, 'selfMemberId' => ''];
    $scope = (string)($claims['scope'] ?? '');
    $role = (string)($claims['role'] ?? '');
    if ($scope === 'charity' || (($scope === 'admin' || $scope === 'super') && $role === 'super')) {
        return ['isManager' => true, 'selfMemberId' => ''];
    }
    if ($scope === 'charity_member' && !empty($claims['memberId'])) {
        return ['isManager' => false, 'selfMemberId' => trim((string)$claims['memberId'])];
    }
    return ['isManager' => false, 'selfMemberId' => ''];
}

// =========================================================================
// Snapshot (MySQL/SQLite Host Primary, else Firestore Relay)
// =========================================================================
if ($action === 'snapshot') {
    ensureMysqlOrFailIfConfigured($pdo, $mysqlConfigured, $mysqlError);
    $includeProposals = !empty($_GET['includeProposals']) && $_GET['includeProposals'] !== '0' && $_GET['includeProposals'] !== 'false';
    $callerCharityScope = phpResolveCharityCallerScope($pdo, $mysqlConn);

    if ($pdo) {
        try {
            jsonExit(mysqlBuildSnapshotPayload($pdo, $includeProposals, APP_VER, BUILD_TS, $callerCharityScope));
        } catch (Throwable $e) {
            jsonExit(['ok' => false, 'storageEngine' => $storageEngine, 'error' => $e->getMessage()], 500);
        }
    }

    try {
        $membersRaw = null;
        try {
            $list = fsRunQueryCollection('members');
            $membersRaw = [];
            foreach ($list as $item) {
                $mId = isset($item['data']['id']) ? $item['data']['id'] : $item['id'];
                if ($mId) {
                    $item['data']['id'] = $mId;
                    $membersRaw[$mId] = $item['data'];
                }
            }
        } catch (Exception $e) {
            if ($e->getMessage() === 'QUOTA_EXCEEDED') throw $e;
        }

        $settings = null;
        try { $settings = fsGetDoc('app_settings', 'global'); } catch (Exception $e) { if ($e->getMessage() === 'QUOTA_EXCEEDED') throw $e; }

        $featuresVisibility = null;
        try { $featuresVisibility = fsGetDoc('app_settings', 'features_visibility'); } catch (Exception $e) { if ($e->getMessage() === 'QUOTA_EXCEEDED') throw $e; }

        $deletedIds = null;
        try {
            $delDoc = fsGetDoc('settings', 'deleted_manifest');
            if (is_array($delDoc) && isset($delDoc['deletedIds']) && is_array($delDoc['deletedIds'])) {
                $deletedIds = $delDoc['deletedIds'];
            }
        } catch (Exception $e) { if ($e->getMessage() === 'QUOTA_EXCEEDED') throw $e; }

        $proposals = null;
        if ($includeProposals) {
            try {
                $pList = fsRunQueryPendingAndRecentProposals(100);
                $proposals = [];
                foreach ($pList as $item) {
                    $item['data']['id'] = $item['id'];
                    $proposals[] = $item['data'];
                }
            } catch (Exception $e) { if ($e->getMessage() === 'QUOTA_EXCEEDED') throw $e; }
        }

        $quranSession = null;
        try { $quranSession = fsGetDoc('quran_gatherings', 'current-session'); } catch (Exception $e) { if ($e->getMessage() === 'QUOTA_EXCEEDED') throw $e; }

        $quranVolunteers = null;
        try {
            $vList = fsRunQueryCollection('quran_host_volunteers');
            $quranVolunteers = [];
            foreach ($vList as $item) {
                $vId = isset($item['data']['id']) ? $item['data']['id'] : $item['id'];
                $item['data']['id'] = $vId;
                $quranVolunteers[] = $item['data'];
            }
        } catch (Exception $e) { if ($e->getMessage() === 'QUOTA_EXCEEDED') throw $e; }

        $quranReports = null;
        try {
            $rList = fsRunQueryCollection('quran_session_reports');
            $quranReports = [];
            foreach ($rList as $item) {
                $rId = isset($item['data']['id']) ? $item['data']['id'] : $item['id'];
                $item['data']['id'] = $rId;
                $quranReports[] = $item['data'];
            }
        } catch (Exception $e) { if ($e->getMessage() === 'QUOTA_EXCEEDED') throw $e; }

        $reunionSettings = null;
        try { $reunionSettings = fsGetDoc('app_settings', 'reunion_settings'); } catch (Exception $e) { if ($e->getMessage() === 'QUOTA_EXCEEDED') throw $e; }

        $reunionAttendees = null;
        try {
            $aList = fsRunQueryCollection('reunion_attendees');
            $reunionAttendees = [];
            foreach ($aList as $item) {
                $aId = isset($item['data']['id']) ? $item['data']['id'] : $item['id'];
                $item['data']['id'] = $aId;
                $reunionAttendees[] = $item['data'];
            }
        } catch (Exception $e) { if ($e->getMessage() === 'QUOTA_EXCEEDED') throw $e; }

        $resemblanceVotes = null;
        try {
            $vDoc = fsGetDoc('app_settings', 'resemblance_votes');
            if (is_array($vDoc)) {
                $resemblanceVotes = [];
                foreach ($vDoc as $vk => $vv) {
                    if ($vk !== 'updatedAt' && is_numeric($vv) && intval($vv) > 0) {
                        $resemblanceVotes[(string)$vk] = intval($vv);
                    }
                }
            }
        } catch (Exception $e) { if ($e->getMessage() === 'QUOTA_EXCEEDED') throw $e; }

        $passcodeLocks = null;
        try {
            $secDoc = fsGetDoc('app_settings', 'security_passcodes');
            $passcodeLocks = mysqlExtractPasscodeLocks($secDoc);
        } catch (Exception $e) { if ($e->getMessage() === 'QUOTA_EXCEEDED') throw $e; }

        $charitySettings = null;
        try { $charitySettings = fsGetDoc('app_settings', 'charity_fund_settings'); } catch (Exception $e) { if ($e->getMessage() === 'QUOTA_EXCEEDED') throw $e; }

        $charityMembers = null;
        try {
            $cmList = fsRunQueryCollection('charity_fund_members');
            $charityMembers = [];
            foreach ($cmList as $item) {
                $pub = mysqlSanitizeCharityMemberPublic($item['data'] ?? [], $item['id']);
                if ($pub) $charityMembers[] = $pub;
            }
        } catch (Exception $e) { if ($e->getMessage() === 'QUOTA_EXCEEDED') throw $e; }

        $charityTransactions = null;
        try {
            $ctList = fsRunQueryCollection('charity_fund_transactions');
            $charityTransactions = [];
            foreach ($ctList as $item) {
                $item['data']['id'] = isset($item['data']['id']) ? $item['data']['id'] : $item['id'];
                $charityTransactions[] = mysqlSanitizeCharityTransactionForCaller($item['data'], $charitySettings, $callerCharityScope);
            }
        } catch (Exception $e) { if ($e->getMessage() === 'QUOTA_EXCEEDED') throw $e; }

        $charityLoans = null;
        try {
            $clList = fsRunQueryCollection('charity_fund_loans');
            $charityLoans = [];
            foreach ($clList as $item) {
                $item['data']['id'] = isset($item['data']['id']) ? $item['data']['id'] : $item['id'];
                $charityLoans[] = mysqlSanitizeCharityLoanForCaller($item['data'], $charitySettings, $callerCharityScope);
            }
        } catch (Exception $e) { if ($e->getMessage() === 'QUOTA_EXCEEDED') throw $e; }

        $communityAdsSettings = null;
        try { $communityAdsSettings = fsGetDoc('app_settings', 'community_ads_settings'); } catch (Exception $e) { if ($e->getMessage() === 'QUOTA_EXCEEDED') throw $e; }

        $communityAds = null;
        try {
            $adsList = fsRunQueryCollection('community_ads');
            $communityAds = [];
            foreach ($adsList as $item) {
                $data = is_array($item['data'] ?? null) ? $item['data'] : [];
                $data['id'] = !empty($data['id']) ? $data['id'] : $item['id'];
                $communityAds[] = $data;
            }
        } catch (Exception $e) { if ($e->getMessage() === 'QUOTA_EXCEEDED') throw $e; }

        if ($membersRaw === null && $settings === null) {
            jsonExit(['ok' => false, 'storageEngine' => 'firestore', 'error' => 'Upstream Firestore unreachable from host'], 502);
        }

        jsonExit([
            'ok' => true,
            'via' => 'php-relay',
            'storageEngine' => 'firestore',
            'serverTime' => gmdate('c'),
            'version' => APP_VER,
            'buildTimestamp' => BUILD_TS,
            'members' => $membersRaw,
            'settings' => $settings,
            'featuresVisibility' => $featuresVisibility,
            'deletedIds' => $deletedIds,
            'proposals' => $proposals,
            'quranSession' => $quranSession,
            'quranVolunteers' => $quranVolunteers,
            'quranReports' => $quranReports,
            'reunionSettings' => $reunionSettings,
            'reunionAttendees' => $reunionAttendees,
            'resemblanceVotes' => empty($resemblanceVotes) ? new stdClass() : $resemblanceVotes,
            'passcodeLocks' => $passcodeLocks,
            'charitySettings' => $charitySettings,
            'charityMembers' => $charityMembers,
            'charityTransactions' => $charityTransactions,
            'charityLoans' => $charityLoans,
            'communityAdsSettings' => $communityAdsSettings,
            'communityAds' => $communityAds,
        ]);
    } catch (Exception $e) {
        if ($e->getMessage() === 'QUOTA_EXCEEDED') {
            jsonExit(['ok' => false, 'storageEngine' => 'firestore', 'quotaExceeded' => true, 'error' => 'Firestore daily quota exceeded'], 200);
        }
        jsonExit(['ok' => false, 'storageEngine' => 'firestore', 'error' => $e->getMessage()], 502);
    }
}

function phpPendingMirrorPath() {
    return rtrim(sys_get_temp_dir(), '/\\') . '/shajareh_pending_proposals_mirror.json';
}

function phpLoadPendingMirror() {
    $path = phpPendingMirrorPath();
    $state = ['pending' => [], 'resolvedIds' => []];
    if (!file_exists($path)) return $state;
    $raw = @file_get_contents($path);
    $parsed = $raw ? json_decode($raw, true) : null;
    if (is_array($parsed)) {
        if (isset($parsed['pending']) && is_array($parsed['pending'])) $state['pending'] = $parsed['pending'];
        if (isset($parsed['resolvedIds']) && is_array($parsed['resolvedIds'])) $state['resolvedIds'] = $parsed['resolvedIds'];
    }
    return $state;
}

function phpSavePendingMirror($state) {
    $path = phpPendingMirrorPath();
    $fp = @fopen($path, 'c+');
    if (!$fp) return;
    @flock($fp, LOCK_EX);
    ftruncate($fp, 0);
    rewind($fp);
    fwrite($fp, json_encode($state));
    @flock($fp, LOCK_UN);
    @fclose($fp);
}

function phpMirrorUpsertPending($entry) {
    if (!is_array($entry) || empty($entry['id'])) return;
    $status = isset($entry['status']) ? (string)$entry['status'] : 'pending';
    if ($status !== 'pending') return;
    $id = (string)$entry['id'];
    $state = phpLoadPendingMirror();
    $state['resolvedIds'] = array_values(array_filter($state['resolvedIds'], function($rid) use ($id) { return (string)$rid !== $id; }));
    $entry['id'] = $id;
    $entry['status'] = 'pending';
    $state['pending'][$id] = $entry;
    if (count($state['pending']) > 200) {
        $state['pending'] = array_slice($state['pending'], -200, 200, true);
    }
    phpSavePendingMirror($state);
}

function phpMirrorResolvePending($proposalId) {
    if (!$proposalId) return;
    $id = (string)$proposalId;
    $state = phpLoadPendingMirror();
    if (isset($state['pending'][$id])) unset($state['pending'][$id]);
    if (!in_array($id, $state['resolvedIds'], true)) {
        $state['resolvedIds'][] = $id;
        if (count($state['resolvedIds']) > 300) {
            $state['resolvedIds'] = array_slice($state['resolvedIds'], -300);
        }
    }
    phpSavePendingMirror($state);
}

function phpMergePendingMirror($remoteList, $pruneAgainstFullHistory = false) {
    $state = phpLoadPendingMirror();
    $resolvedSet = array_flip(array_map('strval', $state['resolvedIds']));
    $byId = [];
    $nonPendingIds = [];
    $dirty = false;
    foreach ($remoteList as $p) {
        if (!is_array($p) || empty($p['id'])) continue;
        $id = (string)$p['id'];
        $st = isset($p['status']) ? (string)$p['status'] : '';
        if ($st !== '' && $st !== 'pending') {
            $nonPendingIds[$id] = true;
            if (isset($state['pending'][$id])) {
                unset($state['pending'][$id]);
                $dirty = true;
            }
        }
        if ($st === 'pending' && isset($resolvedSet[$id])) {
            continue;
        }
        $byId[$id] = $p;
    }
    foreach ($state['pending'] as $id => $mirrored) {
        $sid = (string)$id;
        if (isset($resolvedSet[$sid]) || ($pruneAgainstFullHistory && isset($nonPendingIds[$sid]))) {
            unset($state['pending'][$id]);
            $dirty = true;
            continue;
        }
        if (!isset($byId[$sid])) {
            $byId[$sid] = $mirrored;
        }
    }
    if ($dirty) phpSavePendingMirror($state);
    $out = array_values($byId);
    usort($out, function($a, $b) {
        $ta = isset($a['timestamp']) ? strtotime((string)$a['timestamp']) : 0;
        $tb = isset($b['timestamp']) ? strtotime((string)$b['timestamp']) : 0;
        return ($tb ?: 0) <=> ($ta ?: 0);
    });
    return $out;
}

// =========================================================================
// Proposals Query
// =========================================================================
if ($action === 'proposals') {
    ensureMysqlOrFailIfConfigured($pdo, $mysqlConfigured, $mysqlError);
    $onlyPending = !empty($_GET['onlyPending']) && $_GET['onlyPending'] !== '0' && $_GET['onlyPending'] !== 'false';

    if ($pdo) {
        try {
            $pList = $onlyPending ? mysqlListPendingProposals($pdo) : mysqlListPendingAndRecentProposals($pdo, 100);
            $proposals = [];
            foreach ($pList as $item) {
                $item['data']['id'] = $item['id'];
                $proposals[] = $item['data'];
            }
            jsonExit([
                'ok' => true,
                'onlyPending' => $onlyPending,
                'via' => $storageEngine === 'sqlite' ? 'php-sqlite' : 'php-mysql',
                'storageEngine' => $storageEngine,
                'hostStorageConnected' => true,
                'serverTime' => gmdate('c'),
                'proposals' => $proposals,
            ]);
        } catch (Throwable $e) {
            jsonExit(['ok' => false, 'storageEngine' => $storageEngine, 'error' => $e->getMessage()], 500);
        }
    }

    try {
        $pList = $onlyPending ? fsRunQueryPendingProposals() : fsRunQueryPendingAndRecentProposals(100);
        $proposals = [];
        foreach ($pList as $item) {
            $item['data']['id'] = $item['id'];
            $proposals[] = $item['data'];
        }
        $proposals = phpMergePendingMirror($proposals, !$onlyPending);
        jsonExit([
            'ok' => true,
            'onlyPending' => $onlyPending,
            'via' => 'php-relay',
            'storageEngine' => 'firestore',
            'serverTime' => gmdate('c'),
            'proposals' => $proposals,
        ]);
    } catch (Exception $e) {
        if ($e->getMessage() === 'QUOTA_EXCEEDED') {
            $fallback = phpMergePendingMirror([], false);
            if (!empty($fallback)) {
                jsonExit([
                    'ok' => true,
                    'onlyPending' => !empty($onlyPending),
                    'via' => 'php-relay',
                    'storageEngine' => 'firestore',
                    'quotaFallback' => true,
                    'serverTime' => gmdate('c'),
                    'proposals' => $fallback,
                ]);
            }
            jsonExit(['ok' => false, 'quotaExceeded' => true, 'error' => 'Firestore daily quota exceeded']);
        }
        jsonExit(['ok' => false, 'error' => $e->getMessage()], 502);
    }
}

// =========================================================================
// Diagnostics
// =========================================================================
if ($action === 'diagnostics') {
    $probe = !empty($_GET['probe']) && $_GET['probe'] !== '0' && $_GET['probe'] !== 'false';
    $probeWrite = !empty($_GET['probeWrite']) && $_GET['probeWrite'] !== '0' && $_GET['probeWrite'] !== 'false';

    if ($pdo) {
        $membersCnt = mysqlCountCollection($pdo, 'members');
        $pendingCnt = count(mysqlListPendingProposals($pdo));
        $resp = [
            'ok' => true,
            'runtime' => $storageEngine === 'sqlite' ? 'php-sqlite' : 'php-mysql',
            'storageEngine' => $storageEngine,
            'hostStorageConnected' => true,
            'mysqlConfigured' => $mysqlConfigured,
            'mysqlConnected' => ($storageEngine === 'mysql'),
            'appVersion' => APP_VER,
            'serverTime' => gmdate('c'),
            'firebaseConfigured' => false,
            'databaseId' => $storageEngine === 'sqlite' ? 'host-sqlite' : 'host-mysql',
            'quotas' => [
                'readBlocked' => false,
                'readCooldownRemainingSec' => 0,
                'writeBlocked' => false,
                'writeCooldownRemainingSec' => 0,
            ],
            'caches' => [
                'snapshotCached' => true,
                'snapshotAgeSec' => 0,
                'cachedMembersCount' => $membersCnt,
                'proposalsCacheCount' => null,
                'pendingProposalsCacheCount' => $pendingCnt,
                'pendingProposalsAgeSec' => 0,
            ],
            'pendingMirror' => [
                'pendingCount' => $pendingCnt,
                'resolvedHistoryCount' => 0,
                'items' => [],
            ],
            'probes' => null,
        ];
        if ($probe) {
            $t0 = microtime(true);
            $readProbe = ['status' => 'ok', 'durationMs' => 0, 'pendingCount' => $pendingCnt];
            try {
                $pdo->query('SELECT 1');
                $readProbe['durationMs'] = (int)round((microtime(true) - $t0) * 1000);
            } catch (Throwable $e) {
                $readProbe['status'] = 'error';
                $readProbe['error'] = substr($e->getMessage(), 0, 200);
            }
            $writeProbe = null;
            if ($probeWrite) {
                $tw = microtime(true);
                $probeId = 'diag_probe_' . time();
                try {
                    mysqlSetDoc($pdo, 'test', $probeId, ['ok' => true, 'probeAt' => gmdate('c')], false);
                    mysqlDeleteDoc($pdo, 'test', $probeId);
                    $writeProbe = ['status' => 'ok', 'durationMs' => (int)round((microtime(true) - $tw) * 1000)];
                } catch (Throwable $e) {
                    $writeProbe = ['status' => 'error', 'durationMs' => (int)round((microtime(true) - $tw) * 1000), 'error' => substr($e->getMessage(), 0, 200)];
                }
            }
            $resp['probes'] = ['read' => $readProbe, 'write' => $writeProbe];
        }
        jsonExit($resp);
    }

    $mirrorState = phpLoadPendingMirror();
    $mirrorItems = [];
    foreach (array_values($mirrorState['pending']) as $mp) {
        if (!is_array($mp)) continue;
        $mirrorItems[] = [
            'id' => (string)($mp['id'] ?? ''),
            'type' => (string)($mp['type'] ?? 'edit'),
            'memberName' => (string)($mp['memberName'] ?? ($mp['proposedData']['name'] ?? '')),
            'submittedBy' => (string)(
                (!empty($mp['authorName']) ? $mp['authorName'] : null)
                ?? (!empty($mp['submittedBy']) ? $mp['submittedBy'] : null)
                ?? (isset($mp['clientNote']) && preg_match('/\[(?:نام فرستنده[^\]]*|فرستنده|ارسال‌کننده)\]:\s*([^\n]+)/u', (string)$mp['clientNote'], $m) ? trim($m[1]) : '')
            ),
            'timestamp' => (string)($mp['timestamp'] ?? ''),
            'status' => (string)($mp['status'] ?? 'pending'),
        ];
    }
    usort($mirrorItems, function($a, $b) {
        return (strtotime($b['timestamp']) ?: 0) <=> (strtotime($a['timestamp']) ?: 0);
    });

    $resp = [
        'ok' => true,
        'runtime' => 'php-relay',
        'storageEngine' => $storageEngine,
        'mysqlConfigured' => $mysqlConfigured,
        'mysqlConnected' => false,
        'mysqlError' => $mysqlError,
        'appVersion' => APP_VER,
        'serverTime' => gmdate('c'),
        'firebaseConfigured' => true,
        'databaseId' => FB_DB,
        'quotas' => [
            'readBlocked' => false,
            'readCooldownRemainingSec' => 0,
            'writeBlocked' => false,
            'writeCooldownRemainingSec' => 0,
        ],
        'caches' => [
            'snapshotCached' => false,
            'snapshotAgeSec' => null,
            'cachedMembersCount' => 0,
            'proposalsCacheCount' => null,
            'pendingProposalsCacheCount' => null,
            'pendingProposalsAgeSec' => null,
        ],
        'pendingMirror' => [
            'pendingCount' => count($mirrorItems),
            'resolvedHistoryCount' => count($mirrorState['resolvedIds']),
            'items' => array_slice($mirrorItems, 0, 50),
        ],
        'probes' => null,
    ];

    if ($probe && !$mysqlConfigured) {
        $readProbe = ['status' => 'skipped', 'durationMs' => 0, 'pendingCount' => 0];
        $t0 = microtime(true);
        try {
            $pList = fsRunQueryPendingProposals();
            $readProbe['status'] = 'ok';
            $readProbe['durationMs'] = (int)round((microtime(true) - $t0) * 1000);
            $readProbe['pendingCount'] = count($pList);
        } catch (Exception $e) {
            $readProbe['durationMs'] = (int)round((microtime(true) - $t0) * 1000);
            if ($e->getMessage() === 'QUOTA_EXCEEDED') {
                $readProbe['status'] = 'quota_exceeded';
                $readProbe['error'] = 'Firestore daily read quota reached (429)';
                $resp['quotas']['readBlocked'] = true;
            } else {
                $readProbe['status'] = 'error';
                $readProbe['error'] = substr($e->getMessage(), 0, 200);
            }
        }

        $writeProbe = null;
        if ($probeWrite) {
            $writeProbe = ['status' => 'skipped', 'durationMs' => 0];
            $tw = microtime(true);
            $probeId = 'diag_probe_' . time() . '_' . substr(bin2hex(random_bytes(2)), 0, 4);
            try {
                fsSetDoc('test', $probeId, ['ok' => true, 'probeAt' => gmdate('c'), 'source' => 'php_diagnostics'], false);
                try { fsDeleteDoc('test', $probeId); } catch (Exception $e2) {}
                $writeProbe['status'] = 'ok';
                $writeProbe['durationMs'] = (int)round((microtime(true) - $tw) * 1000);
            } catch (Exception $e) {
                $writeProbe['durationMs'] = (int)round((microtime(true) - $tw) * 1000);
                if ($e->getMessage() === 'QUOTA_EXCEEDED') {
                    $writeProbe['status'] = 'quota_exceeded';
                    $writeProbe['error'] = 'Firestore daily write quota reached (429)';
                    $resp['quotas']['writeBlocked'] = true;
                } else {
                    $writeProbe['status'] = 'error';
                    $writeProbe['error'] = substr($e->getMessage(), 0, 200);
                }
            }
        }
        $resp['probes'] = ['read' => $readProbe, 'write' => $writeProbe];
    }

    jsonExit($resp);
}

// =========================================================================
// Cemetery Map
// =========================================================================
if ($action === 'cemetery_map') {
    ensureMysqlOrFailIfConfigured($pdo, $mysqlConfigured, $mysqlError);
    try {
        $meta = $pdo ? mysqlGetDoc($pdo, 'app_settings', 'cemetery_map_meta') : fsGetDoc('app_settings', 'cemetery_map_meta');
        if (!$meta) {
            jsonExit(['ok' => true, 'record' => null]);
        }
        $fullUrl = isset($meta['url']) && is_string($meta['url']) ? $meta['url'] : '';
        $chunkCount = isset($meta['chunkCount']) ? intval($meta['chunkCount']) : 0;
        if (!$fullUrl && $chunkCount > 0) {
            $parts = [];
            for ($i = 0; $i < $chunkCount; $i++) {
                $chunkDoc = $pdo ? mysqlGetDoc($pdo, 'cemetery_map_chunks', 'chunk_' . $i) : fsGetDoc('cemetery_map_chunks', 'chunk_' . $i);
                $chunkData = (is_array($chunkDoc) && isset($chunkDoc['data']) && is_string($chunkDoc['data'])) ? $chunkDoc['data'] : '';
                if (!$chunkData) {
                    jsonExit(['ok' => true, 'record' => null]);
                }
                $parts[] = $chunkData;
            }
            $fullUrl = implode('', $parts);
        }
        if (!$fullUrl) {
            jsonExit(['ok' => true, 'record' => null]);
        }
        jsonExit([
            'ok' => true,
            'via' => $pdo ? ($storageEngine === 'sqlite' ? 'php-sqlite' : 'php-mysql') : 'php-relay',
            'storageEngine' => $storageEngine,
            'record' => [
                'url' => $fullUrl,
                'fileType' => (isset($meta['fileType']) && $meta['fileType'] === 'pdf') ? 'pdf' : 'image',
                'fileName' => !empty($meta['fileName']) ? $meta['fileName'] : 'cemetery-map.pdf',
                'fileSize' => isset($meta['fileSize']) ? $meta['fileSize'] : null,
                'fileSizeBytes' => isset($meta['fileSizeBytes']) ? $meta['fileSizeBytes'] : null,
                'updatedAt' => !empty($meta['updatedAt']) ? $meta['updatedAt'] : gmdate('c'),
            ],
        ]);
    } catch (Exception $e) {
        if ($e->getMessage() === 'QUOTA_EXCEEDED') {
            jsonExit(['ok' => false, 'quotaExceeded' => true, 'error' => 'Quota exceeded'], 429);
        }
        jsonExit(['ok' => false, 'error' => $e->getMessage()], 502);
    }
}

// =========================================================================
// Section Passcodes Authentication & Management (MySQL + Firestore Relay)
// =========================================================================
function phpGetAuthSecretUniversal($pdo, $mysqlConn) {
    if ($pdo) {
        return mysqlGetAuthSecret($pdo, $mysqlConn['config'] ?? []);
    }
    return hash('sha256', FB_PROJECT . ':' . FB_API_KEY . ':' . FB_DB . ':shajareh_auth_v1');
}

if ($action === 'auth_locks') {
    ensureMysqlOrFailIfConfigured($pdo, $mysqlConfigured, $mysqlError);
    $secDoc = $pdo ? (mysqlGetDoc($pdo, 'app_settings', 'security_passcodes') ?: []) : (fsGetDoc('app_settings', 'security_passcodes') ?: []);
    jsonExit(['ok' => true, 'locks' => mysqlExtractPasscodeLocks($secDoc), 'storageEngine' => $storageEngine]);
}

if ($action === 'auth_verify_passcode' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    ensureMysqlOrFailIfConfigured($pdo, $mysqlConfigured, $mysqlError);
    $req = json_decode(file_get_contents('php://input'), true);
    if (!is_array($req)) $req = [];
    $section = isset($req['section']) ? (string)$req['section'] : 'admin_login';
    $passcode = isset($req['passcode']) ? (string)$req['passcode'] : '';
    $secDoc = $pdo ? (mysqlGetDoc($pdo, 'app_settings', 'security_passcodes') ?: []) : (fsGetDoc('app_settings', 'security_passcodes') ?: []);
    $locks = mysqlExtractPasscodeLocks($secDoc);
    $secret = phpGetAuthSecretUniversal($pdo, $mysqlConn);

    if ($section === 'admin_login') {
        $superChk = phpVerifySingleSectionPasscode($secDoc, 'super', $passcode);
        if ($superChk['valid']) {
            jsonExit([
                'ok' => true,
                'valid' => true,
                'role' => 'super',
                'bypass' => false,
                'locks' => $locks,
                'token' => phpSignScopedToken(['scope' => 'admin', 'role' => 'super'], $secret, 43200),
            ]);
        }
        $editorChk = phpVerifySingleSectionPasscode($secDoc, 'editor', $passcode);
        if ($editorChk['valid']) {
            jsonExit([
                'ok' => true,
                'valid' => true,
                'role' => 'editor',
                'bypass' => $editorChk['bypass'],
                'locks' => $locks,
                'token' => phpSignScopedToken(['scope' => 'admin', 'role' => 'editor'], $secret, 43200),
            ]);
        }
        jsonExit(['ok' => true, 'valid' => false, 'locks' => $locks]);
    }

    if (in_array($section, ['super', 'editor', 'privacy', 'charity'], true)) {
        $chk = phpVerifySingleSectionPasscode($secDoc, $section, $passcode);
        $superOverride = (!$chk['valid'] && ($section === 'charity' || $section === 'editor'))
            ? phpVerifySingleSectionPasscode($secDoc, 'super', $passcode)['valid']
            : false;
        $valid = $chk['valid'] || $superOverride;
        $resp = [
            'ok' => true,
            'valid' => $valid,
            'bypass' => $chk['bypass'],
            'role' => $superOverride ? 'super' : $section,
            'locks' => $locks,
        ];
        if ($valid) {
            $resp['token'] = phpSignScopedToken([
                'scope' => ($superOverride || $section === 'super' || $section === 'editor') ? 'admin' : $section,
                'role' => $superOverride ? 'super' : $section,
            ], $secret, 43200);
        }
        jsonExit($resp);
    }

    jsonExit(['ok' => false, 'error' => 'Invalid passcode section'], 400);
}

if ($action === 'auth_update_passcode' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    ensureMysqlOrFailIfConfigured($pdo, $mysqlConfigured, $mysqlError);
    try {
        $req = json_decode(file_get_contents('php://input'), true);
        if (!is_array($req)) $req = [];
        $secDoc = $pdo ? (mysqlGetDoc($pdo, 'app_settings', 'security_passcodes') ?: []) : (fsGetDoc('app_settings', 'security_passcodes') ?: []);
        $secret = phpGetAuthSecretUniversal($pdo, $mysqlConn);
        $bodyToken = isset($req['adminToken']) && is_string($req['adminToken']) ? $req['adminToken'] : '';
        $bearer = getBearerTokenFromHeaders($bodyToken);
        $claims = phpVerifyScopedToken($bearer, $secret);
        $currentSuperPass = isset($req['currentSuperPasscode']) ? (string)$req['currentSuperPasscode'] : '';

        $hasValidSuperToken = ($claims && (($claims['scope'] ?? '') === 'admin' || ($claims['scope'] ?? '') === 'super') && ($claims['role'] ?? '') === 'super');
        $hasValidSuperPass = $currentSuperPass !== '' && phpVerifySingleSectionPasscode($secDoc, 'super', $currentSuperPass)['valid'];
        $isSuperAuth = $hasValidSuperToken || $hasValidSuperPass;

        if (!$isSuperAuth) {
            jsonExit(['ok' => false, 'requiresSuperAuth' => true, 'error' => 'فقط مدیر ارشد مجاز به تغییر یا حذف رمز بخش‌ها است.'], 403);
        }

        $section = isset($req['section']) ? (string)$req['section'] : '';
        $mode = isset($req['mode']) ? (string)$req['mode'] : 'set';
        if (!in_array($section, ['super', 'editor', 'privacy', 'charity'], true)) {
            jsonExit(['ok' => false, 'error' => 'بخش انتخاب‌شده نامعتبر است.'], 400);
        }
        if ($section === 'super' && $mode === 'remove') {
            jsonExit(['ok' => false, 'error' => 'برای حفظ امنیت کل پایگاه داده، رمز مدیر ارشد قابل حذف کامل نیست اما می‌توانید آن را تغییر دهید.'], 400);
        }

        $nowIso = gmdate('c');
        $defaults = getDefaultPasscodesMap();
        if ($mode === 'remove') {
            $entry = ['enabled' => false, 'salt' => '', 'hash' => '', 'updatedAt' => $nowIso];
        } elseif ($mode === 'reset_default') {
            $h = phpHashPasswordPBKDF2($defaults[$section]);
            $entry = ['enabled' => true, 'salt' => $h['salt'], 'hash' => $h['hash'], 'updatedAt' => $nowIso];
        } else {
            $newPass = trim((string)($req['newPasscode'] ?? ''));
            $len = function_exists('mb_strlen') ? mb_strlen($newPass, 'UTF-8') : strlen($newPass);
            if ($len < 4 || $len > 64) {
                jsonExit(['ok' => false, 'error' => 'رمز عبور جدید باید بین ۴ تا ۶۴ کاراکتر باشد.'], 400);
            }
            $h = phpHashPasswordPBKDF2($newPass);
            $entry = ['enabled' => true, 'salt' => $h['salt'], 'hash' => $h['hash'], 'updatedAt' => $nowIso];
        }

        $secDoc[$section] = $entry;
        $secDoc['updatedAt'] = $nowIso;
        if ($pdo) {
            mysqlSetDoc($pdo, 'app_settings', 'security_passcodes', $secDoc, true);
            mysqlBumpRevision($pdo, 'update_passcode_' . $section, true);
        } else {
            fsSetDoc('app_settings', 'security_passcodes', $secDoc, true);
        }
        $resp = [
            'ok' => true,
            'section' => $section,
            'locks' => mysqlExtractPasscodeLocks($secDoc),
            'updatedAt' => $nowIso,
            'storageEngine' => $storageEngine,
        ];
        if ($hasValidSuperPass && !$hasValidSuperToken) {
            $resp['token'] = phpSignScopedToken(['scope' => 'admin', 'role' => 'super'], $secret, 43200);
        }
        jsonExit($resp);
    } catch (Throwable $e) {
        jsonExit(['ok' => false, 'error' => 'خطا در ذخیره رمز در پایگاه‌داده هاست: ' . $e->getMessage()], 500);
    }
}

// =========================================================================
// Charity Fund Member Authentication Endpoints (MySQL + Firestore Relay)
// =========================================================================
if ($action === 'charity_register' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    ensureMysqlOrFailIfConfigured($pdo, $mysqlConfigured, $mysqlError);
    $req = json_decode(file_get_contents('php://input'), true);
    if (!is_array($req)) $req = [];
    $fullName = mb_substr(trim((string)($req['fullName'] ?? '')), 0, 120, 'UTF-8');
    $username = strtolower(trim((string)($req['username'] ?? '')));
    $password = (string)($req['password'] ?? '');
    $phone = mb_substr(trim((string)($req['phone'] ?? '')), 0, 40, 'UTF-8');
    $linkedTreeMemberId = substr(trim((string)($req['linkedTreeMemberId'] ?? '')), 0, 80);
    $membershipPlan = (isset($req['membershipPlan']) && $req['membershipPlan'] === 'annual') ? 'annual' : 'monthly';
    $commitmentAmount = (isset($req['commitmentAmount']) && is_numeric($req['commitmentAmount']))
        ? max(0, (int)floor((float)$req['commitmentAmount']))
        : null;
    $notes = mb_substr(trim((string)($req['notes'] ?? '')), 0, 400, 'UTF-8');

    if (mb_strlen($fullName, 'UTF-8') < 2) {
        jsonExit(['ok' => false, 'error' => 'لطفاً نام و نام خانوادگی معتبر وارد کنید.'], 400);
    }
    if (!preg_match('/^[a-z0-9._-]{3,40}$/', $username)) {
        jsonExit(['ok' => false, 'error' => 'نام کاربری باید بین ۳ تا ۴۰ کاراکتر و شامل حروف انگلیسی، عدد یا . _ - باشد.'], 400);
    }
    if (strlen($password) < 4 || strlen($password) > 64) {
        jsonExit(['ok' => false, 'error' => 'رمز عبور باید حداقل ۴ کاراکتر باشد.'], 400);
    }

    $existing = $pdo ? mysqlListCollection($pdo, 'charity_fund_members') : fsRunQueryCollection('charity_fund_members');
    foreach ($existing as $m) {
        $u = strtolower(trim((string)($m['data']['username'] ?? '')));
        if ($u === $username) {
            jsonExit(['ok' => false, 'error' => 'این نام کاربری قبلاً ثبت شده است. نام کاربری دیگری انتخاب کنید.'], 409);
        }
    }

    $nowIso = gmdate('c');
    $memberId = 'cmem_' . base_convert((string)time(), 10, 36) . '_' . bin2hex(random_bytes(4));
    $h = phpHashPasswordPBKDF2($password);
    $secret = phpGetAuthSecretUniversal($pdo, $mysqlConn);
    $managerEncryptedPassword = phpEncryptCredentialForManager($password, $secret);
    $fullDoc = [
        'id' => $memberId,
        'fullName' => $fullName,
        'username' => $username,
        'passwordHash' => $h['hash'],
        'salt' => $h['salt'],
        'passwordUpdatedAt' => $nowIso,
        'membershipPlan' => $membershipPlan,
        'status' => 'active',
        'joinedAt' => $nowIso,
        'updatedAt' => $nowIso,
    ];
    if ($managerEncryptedPassword !== '') $fullDoc['managerEncryptedPassword'] = $managerEncryptedPassword;
    if ($linkedTreeMemberId !== '') $fullDoc['linkedTreeMemberId'] = $linkedTreeMemberId;
    if ($phone !== '') $fullDoc['phone'] = $phone;
    if ($commitmentAmount !== null) $fullDoc['commitmentAmount'] = $commitmentAmount;
    if ($notes !== '') $fullDoc['notes'] = $notes;

    if ($pdo) {
        mysqlSetDoc($pdo, 'charity_fund_members', $memberId, $fullDoc, false);
        mysqlBumpRevision($pdo, 'charity_member_register', false);
    } else {
        fsSetDoc('charity_fund_members', $memberId, $fullDoc, false);
    }

    $pubMember = mysqlSanitizeCharityMemberPublic($fullDoc, $memberId);
    $memberToken = phpSignScopedToken(['scope' => 'charity_member', 'memberId' => $memberId, 'username' => $username], $secret, 2592000);
    jsonExit(['ok' => true, 'member' => $pubMember, 'memberToken' => $memberToken]);
}

if ($action === 'charity_login' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    ensureMysqlOrFailIfConfigured($pdo, $mysqlConfigured, $mysqlError);
    $req = json_decode(file_get_contents('php://input'), true);
    if (!is_array($req)) $req = [];
    $username = strtolower(trim((string)($req['username'] ?? '')));
    $password = (string)($req['password'] ?? '');
    if ($username === '' || $password === '') {
        jsonExit(['ok' => false, 'error' => 'نام کاربری و رمز عبور الزامی است.'], 400);
    }

    $existing = $pdo ? mysqlListCollection($pdo, 'charity_fund_members') : fsRunQueryCollection('charity_fund_members');
    $matched = null;
    foreach ($existing as $m) {
        if (strtolower(trim((string)($m['data']['username'] ?? ''))) === $username) {
            $matched = $m;
            break;
        }
    }
    if (!$matched || !is_array($matched['data'])) {
        jsonExit(['ok' => false, 'error' => 'نام کاربری یا رمز عبور نادرست است.'], 401);
    }
    $data = $matched['data'];
    if (($data['status'] ?? '') === 'suspended') {
        jsonExit(['ok' => false, 'error' => 'حساب کاربری شما توسط مدیر صندوق غیرفعال شده است.'], 403);
    }
    if (!phpVerifyPasswordPBKDF2($password, (string)($data['salt'] ?? ''), (string)($data['passwordHash'] ?? ''))) {
        jsonExit(['ok' => false, 'error' => 'نام کاربری یا رمز عبور نادرست است.'], 401);
    }

    $secret = phpGetAuthSecretUniversal($pdo, $mysqlConn);
    $pubMember = mysqlSanitizeCharityMemberPublic($data, $matched['id']);
    $memberToken = phpSignScopedToken(['scope' => 'charity_member', 'memberId' => $pubMember['id'], 'username' => $username], $secret, 2592000);
    jsonExit(['ok' => true, 'member' => $pubMember, 'memberToken' => $memberToken]);
}

if ($action === 'charity_reset_password' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    ensureMysqlOrFailIfConfigured($pdo, $mysqlConfigured, $mysqlError);
    $req = json_decode(file_get_contents('php://input'), true);
    if (!is_array($req)) $req = [];
    $memberId = trim((string)($req['memberId'] ?? ''));
    $newPassword = (string)($req['newPassword'] ?? '');
    $oldPassword = (string)($req['oldPassword'] ?? '');
    if (!preg_match('/^[a-zA-Z0-9_-]{3,80}$/', $memberId)) {
        jsonExit(['ok' => false, 'error' => 'شناسه عضو نامعتبر است.'], 400);
    }
    if (strlen($newPassword) < 4 || strlen($newPassword) > 64) {
        jsonExit(['ok' => false, 'error' => 'رمز عبور جدید باید حداقل ۴ کاراکتر باشد.'], 400);
    }

    $secret = phpGetAuthSecretUniversal($pdo, $mysqlConn);
    $claims = phpVerifyScopedToken(getBearerTokenFromHeaders(), $secret);
    $isManager = $claims && (($claims['scope'] ?? '') === 'charity' || (($claims['scope'] ?? '') === 'admin' && ($claims['role'] ?? '') === 'super'));
    $isSelf = $claims && ($claims['scope'] ?? '') === 'charity_member' && ($claims['memberId'] ?? '') === $memberId;

    if (!$isManager && !$isSelf) {
        jsonExit(['ok' => false, 'error' => 'دسترسی غیرمجاز برای تغییر رمز.'], 403);
    }

    $existing = $pdo ? mysqlGetDoc($pdo, 'charity_fund_members', $memberId) : fsGetDoc('charity_fund_members', $memberId);
    if (!$existing) {
        jsonExit(['ok' => false, 'error' => 'عضو مورد نظر یافت نشد.'], 404);
    }
    if (!$isManager && !phpVerifyPasswordPBKDF2($oldPassword, (string)($existing['salt'] ?? ''), (string)($existing['passwordHash'] ?? ''))) {
        jsonExit(['ok' => false, 'error' => 'رمز عبور فعلی نادرست است.'], 401);
    }

    $h = phpHashPasswordPBKDF2($newPassword);
    $nowIso = gmdate('c');
    $managerEncryptedPassword = phpEncryptCredentialForManager($newPassword, $secret);
    $patch = [
        'salt' => $h['salt'],
        'passwordHash' => $h['hash'],
        'passwordUpdatedAt' => $nowIso,
        'updatedAt' => $nowIso,
    ];
    if ($managerEncryptedPassword !== '') $patch['managerEncryptedPassword'] = $managerEncryptedPassword;
    if ($pdo) {
        mysqlSetDoc($pdo, 'charity_fund_members', $memberId, $patch, true);
    } else {
        fsSetDoc('charity_fund_members', $memberId, $patch, true);
    }
    $resp = ['ok' => true, 'updatedAt' => $nowIso];
    if ($isManager) $resp['recoveredPassword'] = $newPassword;
    jsonExit($resp);
}

if ($action === 'charity_authorized_records') {
    ensureMysqlOrFailIfConfigured($pdo, $mysqlConfigured, $mysqlError);
    $scope = phpResolveCharityCallerScope($pdo, $mysqlConn);
    if (empty($scope['isManager']) && empty($scope['selfMemberId'])) {
        jsonExit(['ok' => false, 'error' => 'نیاز به احراز هویت مدیر یا عضو صندوق برای مشاهده جزئیات محرمانه است.'], 401);
    }
    $secret = phpGetAuthSecretUniversal($pdo, $mysqlConn);
    try {
        if ($pdo) {
            $cSettings = mysqlGetDoc($pdo, 'app_settings', 'charity_fund_settings');
            $rawTxs = mysqlListCollection($pdo, 'charity_fund_transactions');
            $rawLoans = mysqlListCollection($pdo, 'charity_fund_loans');
        } else {
            $cSettings = fsGetDoc('app_settings', 'charity_fund_settings');
            $rawTxs = fsRunQueryCollection('charity_fund_transactions');
            $rawLoans = fsRunQueryCollection('charity_fund_loans');
        }
        $charityTransactions = [];
        foreach ($rawTxs as $item) {
            $d = is_array($item['data'] ?? null) ? $item['data'] : [];
            $d['id'] = !empty($d['id']) ? $d['id'] : $item['id'];
            $charityTransactions[] = mysqlSanitizeCharityTransactionForCaller($d, $cSettings, $scope);
        }
        $charityLoans = [];
        foreach ($rawLoans as $item) {
            $d = is_array($item['data'] ?? null) ? $item['data'] : [];
            $d['id'] = !empty($d['id']) ? $d['id'] : $item['id'];
            $charityLoans[] = mysqlSanitizeCharityLoanForCaller($d, $cSettings, $scope);
        }
        $respPayload = [
            'ok' => true,
            'scope' => !empty($scope['isManager']) ? 'manager' : 'member',
            'charityTransactions' => $charityTransactions,
            'charityLoans' => $charityLoans,
        ];
        if (!empty($scope['isManager'])) {
            $rawMembers = $pdo ? mysqlListCollection($pdo, 'charity_fund_members') : fsRunQueryCollection('charity_fund_members');
            $creds = [];
            foreach ($rawMembers as $item) {
                $d = is_array($item['data'] ?? null) ? $item['data'] : [];
                $pub = mysqlSanitizeCharityMemberPublic($d, $item['id']);
                if (!$pub) continue;
                $entry = [
                    'id' => $pub['id'],
                    'fullName' => $pub['fullName'],
                    'username' => $pub['username'],
                    'membershipPlan' => $pub['membershipPlan'],
                    'status' => $pub['status'],
                    'recoveredPassword' => phpDecryptCredentialForManager($d['managerEncryptedPassword'] ?? null, $secret),
                    'joinedAt' => $pub['joinedAt'],
                ];
                if (!empty($pub['phone'])) $entry['phone'] = $pub['phone'];
                if (!empty($d['passwordUpdatedAt'])) $entry['passwordUpdatedAt'] = (string)$d['passwordUpdatedAt'];
                $creds[] = $entry;
            }
            $respPayload['charityMemberCredentials'] = $creds;
        }
        jsonExit($respPayload);
    } catch (Exception $e) {
        if ($e->getMessage() === 'QUOTA_EXCEEDED') {
            jsonExit(['ok' => false, 'quotaExceeded' => true, 'error' => 'Firestore daily quota exceeded'], 200);
        }
        jsonExit(['ok' => false, 'error' => $e->getMessage()], 500);
    }
}

// =========================================================================
// Super Admin Backup Import / Migration into Host MySQL (Protected)
// =========================================================================
if ($action === 'import_backup' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    ensureMysqlOrFailIfConfigured($pdo, $mysqlConfigured, $mysqlError);
    if (!$pdo && !$mysqlConfigured) {
        $sqliteConn = mysqlTryConnect(true);
        if (!empty($sqliteConn['pdo'])) {
            $pdo = $sqliteConn['pdo'];
            $dbDriver = !empty($sqliteConn['driver']) ? $sqliteConn['driver'] : mysqlGetDriverName($pdo);
            $storageEngine = $dbDriver === 'sqlite' ? 'sqlite' : 'mysql';
        }
    }
    if (!$pdo) {
        jsonExit(['ok' => false, 'error' => 'دیتابیس MySQL در فایل db-config.php هنوز فعال نشده است و امکان ساخت دیتابیس محلی SQLite وجود نداشت.'], 400);
    }
    $req = json_decode(file_get_contents('php://input'), true);
    if (!is_array($req)) {
        jsonExit(['ok' => false, 'error' => 'Invalid JSON payload'], 400);
    }

    $secDoc = mysqlGetDoc($pdo, 'app_settings', 'security_passcodes') ?: [];
    if (empty($secDoc) && !$mysqlConfigured) {
        try { $secDoc = fsGetDoc('app_settings', 'security_passcodes') ?: []; } catch (Throwable $e) {}
    }
    $secret = phpGetAuthSecretUniversal($pdo, $mysqlConn);
    $claims = phpVerifyScopedToken(getBearerTokenFromHeaders(), $secret);
    $passcodeInput = isset($req['superPasscode']) ? (string)$req['superPasscode'] : '';
    $isSuper = ($claims && ($claims['scope'] ?? '') === 'admin' && ($claims['role'] ?? '') === 'super')
        || phpVerifySingleSectionPasscode($secDoc, 'super', $passcodeInput)['valid'];

    if (!$isSuper) {
        jsonExit(['ok' => false, 'error' => 'فقط مدیر ارشد مجاز به انتقال کامل اطلاعات به دیتابیس هاست است.'], 403);
    }

    $payloadData = isset($req['payload']) && is_array($req['payload']) ? $req['payload'] : $req;
    try {
        $result = mysqlImportBackupPayload($pdo, $payloadData);
        jsonExit([
            'ok' => true,
            'storageEngine' => $storageEngine,
            'hostStorageConnected' => true,
            'counts' => $result['counts'],
            'dataRevision' => $result['revisions']['dataRevision'],
            'settingsRevision' => $result['revisions']['settingsRevision'],
            'serverTime' => gmdate('c'),
        ]);
    } catch (Throwable $e) {
        jsonExit(['ok' => false, 'error' => 'خطا در انتقال به دیتابیس هاست: ' . $e->getMessage()], 500);
    }
}

// =========================================================================
// Visual Host MySQL Configuration Endpoint (Super Admin Protected)
// =========================================================================
if ($action === 'save_mysql_config' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $req = json_decode(file_get_contents('php://input'), true);
    if (!is_array($req)) {
        jsonExit(['ok' => false, 'error' => 'Invalid JSON payload'], 400);
    }

    $secDoc = [];
    $secLoadQuotaExceeded = false;
    try {
        if ($pdo) {
            $secDoc = mysqlGetDoc($pdo, 'app_settings', 'security_passcodes') ?: [];
        } else {
            $secDoc = fsGetDoc('app_settings', 'security_passcodes') ?: [];
        }
    } catch (Exception $e) {
        if ($e->getMessage() === 'QUOTA_EXCEEDED') {
            $secLoadQuotaExceeded = true;
        }
    }

    $secret = phpGetAuthSecretUniversal($pdo, $mysqlConn);
    $claims = phpVerifyScopedToken(getBearerTokenFromHeaders(), $secret);
    $passcodeInput = isset($req['superPasscode']) ? trim((string)$req['superPasscode']) : '';

    $isSuper = ($claims && ($claims['scope'] ?? '') === 'admin' && ($claims['role'] ?? '') === 'super');
    if (!$isSuper && !$secLoadQuotaExceeded) {
        $isSuper = phpVerifySingleSectionPasscode($secDoc, 'super', $passcodeInput)['valid'];
    }

    if (!$isSuper) {
        if ($secLoadQuotaExceeded) {
            jsonExit([
                'ok' => false,
                'error' => 'به‌دلیل تکمیل سهمیه موقت Firestore امکان تایید رمز روی هاست نبود. لطفاً از دکمه «دانلود فایل ZIP آماده آپلود روی هاست» با مشخصات دیتابیس استفاده کنید.',
            ], 403);
        }
        jsonExit(['ok' => false, 'error' => 'فقط مدیر ارشد مجاز به پیکربندی دیتابیس هاست است.'], 403);
    }

    $dbHost = trim((string)($req['dbHost'] ?? 'localhost'));
    if ($dbHost === '') $dbHost = 'localhost';
    if (!preg_match('/^[a-zA-Z0-9._:-]{1,120}$/', $dbHost)) {
        jsonExit(['ok' => false, 'error' => 'آدرس سرور دیتابیس (DB_HOST) نامعتبر است.'], 400);
    }
    $dbPort = isset($req['dbPort']) ? intval($req['dbPort']) : 3306;
    if ($dbPort < 1 || $dbPort > 65535) $dbPort = 3306;
    $dbName = str_replace("\0", '', trim((string)($req['dbName'] ?? '')));
    $dbUser = str_replace("\0", '', trim((string)($req['dbUser'] ?? '')));
    $dbPass = str_replace("\0", '', (string)($req['dbPass'] ?? ''));

    if ($dbName === '' || strlen($dbName) > 128 || $dbUser === '' || strlen($dbUser) > 128) {
        jsonExit(['ok' => false, 'error' => 'نام دیتابیس و نام کاربری دیتابیس الزامی است.'], 400);
    }

    try {
        $dsn = sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4', $dbHost, $dbPort, $dbName);
        $testPdo = new PDO($dsn, $dbUser, $dbPass, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);
        mysqlEnsureSchema($testPdo);
        if ($pdo && $dbDriver === 'sqlite' && mysqlCountCollection($testPdo, 'members') === 0) {
            try {
                mysqlCopyAllRecords($pdo, $testPdo);
            } catch (Throwable $copyErr) {
                // Non-fatal if empty or already seeded
            }
        }
    } catch (Throwable $e) {
        jsonExit([
            'ok' => false,
            'error' => 'اتصال به MySQL برقرار نشد (مشخصات دیتابیس یا دسترسی کاربر را بررسی کنید): ' . substr($e->getMessage(), 0, 220),
        ], 400);
    }

    $existingAuthSecret = '';
    if (!empty($mysqlConn['config']['AUTH_SECRET']) && is_string($mysqlConn['config']['AUTH_SECRET'])) {
        $existingAuthSecret = $mysqlConn['config']['AUTH_SECRET'];
    } elseif ($pdo) {
        $existingAuthSecret = (string)(mysqlGetMeta($pdo, 'auth_secret') ?: '');
    }
    $cfgPayload = [
        'ENABLED' => true,
        'DB_HOST' => $dbHost,
        'DB_PORT' => $dbPort,
        'DB_NAME' => $dbName,
        'DB_USER' => $dbUser,
        'DB_PASS' => $dbPass,
        'DB_CHARSET' => 'utf8mb4',
        'AUTH_SECRET' => strlen($existingAuthSecret) >= 32 ? $existingAuthSecret : bin2hex(random_bytes(32)),
    ];
    $b64Cfg = base64_encode(json_encode($cfgPayload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
    $phpCfg = "<?php\n"
        . "if (PHP_SAPI !== 'cli' && isset(\$_SERVER['SCRIPT_FILENAME']) && realpath(__FILE__) === realpath(\$_SERVER['SCRIPT_FILENAME'])) {\n"
        . "    http_response_code(403);\n"
        . "    exit('Forbidden');\n"
        . "}\n"
        . "\$cfg = json_decode(base64_decode('" . $b64Cfg . "'), true);\n"
        . "return is_array(\$cfg) ? \$cfg : ['ENABLED' => false];\n";

    $cfgPath = __DIR__ . '/db-config.php';
    if (@file_put_contents($cfgPath, $phpCfg, LOCK_EX) === false) {
        jsonExit([
            'ok' => false,
            'error' => 'اتصال MySQL برقرار شد اما پوشه api روی هاست مجوز نوشتن نداشت. لطفاً از گزینه «دانلود پکیج آماده ZIP» استفاده کنید.',
        ], 500);
    }
    @chmod($cfgPath, 0640);

    jsonExit([
        'ok' => true,
        'storageEngine' => 'mysql',
        'hostStorageConnected' => true,
        'mysqlConfigured' => true,
        'mysqlConnected' => true,
        'serverTime' => gmdate('c'),
    ]);
}

// =========================================================================
// Unified Write Relay (MySQL Primary when configured, else Firestore)
// =========================================================================
if ($action === 'write' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    ensureMysqlOrFailIfConfigured($pdo, $mysqlConfigured, $mysqlError);
    $rawBody = file_get_contents('php://input');
    $reqData = json_decode($rawBody, true);
    $writeAction = isset($reqData['action']) ? $reqData['action'] : '';
    $payload = isset($reqData['payload']) ? $reqData['payload'] : null;

    if (!$writeAction) {
        jsonExit(['ok' => false, 'error' => 'Missing action'], 400);
    }

    $setDoc = function($col, $id, $data, $merge = false) use ($pdo) {
        if ($pdo) mysqlSetDoc($pdo, $col, $id, $data, $merge);
        else fsSetDoc($col, $id, $data, $merge);
    };
    $getDoc = function($col, $id) use ($pdo) {
        return $pdo ? mysqlGetDoc($pdo, $col, $id) : fsGetDoc($col, $id);
    };
    $delDoc = function($col, $id) use ($pdo) {
        if ($pdo) mysqlDeleteDoc($pdo, $col, $id);
        else fsDeleteDoc($col, $id);
    };

    try {
        switch ($writeAction) {
            case 'save_member':
                if (!$payload || empty($payload['id'])) throw new Exception('Invalid member payload');
                $cleanedMember = restoreOmittedMediaBeforeSaveUniversal($payload, $pdo);
                $setDoc('members', (string)$cleanedMember['id'], $cleanedMember, false);
                if ($pdo) mysqlSetMeta($pdo, 'initial_seeded', '1');
                break;
            case 'save_members_batch':
                $list = isset($payload['members']) && is_array($payload['members']) ? $payload['members'] : [];
                if ($pdo) {
                    $batchIds = [];
                    foreach ($list as $m) {
                        if (is_array($m) && !empty($m['id'])) {
                            $batchIds[] = (string)$m['id'];
                        }
                    }
                    $prefetched = mysqlBatchGetDocs($pdo, 'members', $batchIds);
                    $byId = [];
                    foreach ($list as $m) {
                        if (is_array($m) && !empty($m['id'])) {
                            $cleaned = restoreOmittedMediaBeforeSaveUniversal($m, $pdo, $prefetched);
                            $byId[(string)$cleaned['id']] = $cleaned;
                        }
                    }
                    mysqlBatchSetDocs($pdo, 'members', $byId, false);
                    mysqlSetMeta($pdo, 'initial_seeded', '1');
                } else {
                    $setWrites = [];
                    foreach ($list as $m) {
                        if (is_array($m) && !empty($m['id'])) {
                            $cleaned = restoreOmittedMediaBeforeSaveUniversal($m, null);
                            $setWrites[] = [
                                'update' => [
                                    'name' => FB_DOC_BASE . '/members/' . rawurlencode((string)$cleaned['id']),
                                    'fields' => phpToFsFields($cleaned),
                                ],
                            ];
                        }
                    }
                    fsCommitWrites($setWrites);
                }
                break;
            case 'delete_member':
                $mId = is_string($payload) ? $payload : (isset($payload['id']) ? $payload['id'] : '');
                if (!$mId) throw new Exception('Missing memberId');
                $delDoc('members', (string)$mId);
                break;
            case 'delete_members_batch':
                $ids = isset($payload['memberIds']) && is_array($payload['memberIds']) ? $payload['memberIds'] : [];
                if ($pdo) {
                    mysqlBatchDeleteDocs($pdo, 'members', $ids);
                } else {
                    $writes = [];
                    foreach ($ids as $id) {
                        $writes[] = ['delete' => FB_DOC_BASE . '/members/' . rawurlencode((string)$id)];
                    }
                    fsCommitWrites($writes);
                }
                break;
            case 'clear_all_members':
                if ($pdo) {
                    mysqlClearCollection($pdo, 'members');
                    mysqlSetMeta($pdo, 'initial_seeded', '1');
                } else {
                    $existing = fsRunQueryCollection('members');
                    $writes = [];
                    foreach ($existing as $d) {
                        $writes[] = ['delete' => FB_DOC_BASE . '/members/' . rawurlencode($d['id'])];
                    }
                    fsCommitWrites($writes);
                }
                break;
            case 'save_all_members':
                $membersObj = isset($payload['members']) && is_array($payload['members']) ? $payload['members'] : [];
                $clearExisting = !empty($payload['clearExisting']);
                if ($pdo) {
                    if ($clearExisting) mysqlClearCollection($pdo, 'members');
                    $prefetched = [];
                    if (!$clearExisting) {
                        $batchIds = [];
                        foreach ($membersObj as $id => $m) {
                            if (is_array($m)) {
                                $batchIds[] = !empty($m['id']) ? (string)$m['id'] : (string)$id;
                            }
                        }
                        $prefetched = mysqlBatchGetDocs($pdo, 'members', $batchIds);
                    }
                    $byId = [];
                    foreach ($membersObj as $id => $m) {
                        if (is_array($m)) {
                            $m['id'] = !empty($m['id']) ? (string)$m['id'] : (string)$id;
                            $byId[(string)$id] = $clearExisting ? $m : restoreOmittedMediaBeforeSaveUniversal($m, $pdo, $prefetched);
                        }
                    }
                    mysqlBatchSetDocs($pdo, 'members', $byId, false);
                    mysqlSetMeta($pdo, 'initial_seeded', '1');
                } else {
                    if ($clearExisting) {
                        $existing = fsRunQueryCollection('members');
                        $delWrites = [];
                        foreach ($existing as $d) {
                            $delWrites[] = ['delete' => FB_DOC_BASE . '/members/' . rawurlencode($d['id'])];
                        }
                        fsCommitWrites($delWrites);
                    }
                    $setWrites = [];
                    foreach ($membersObj as $id => $m) {
                        $safeM = is_array($m) ? $m : [];
                        if (!$clearExisting && !empty($safeM)) {
                            $safeM['id'] = !empty($safeM['id']) ? (string)$safeM['id'] : (string)$id;
                            $safeM = restoreOmittedMediaBeforeSaveUniversal($safeM, null);
                        }
                        $setWrites[] = [
                            'update' => [
                                'name' => FB_DOC_BASE . '/members/' . rawurlencode((string)$id),
                                'fields' => phpToFsFields($safeM),
                            ],
                        ];
                    }
                    fsCommitWrites($setWrites);
                }
                break;
            case 'save_settings':
                $data = is_array($payload) ? $payload : [];
                $data['updatedAt'] = gmdate('c');
                $setDoc('app_settings', 'global', $data, true);
                break;
            case 'save_features_visibility':
                $data = is_array($payload) ? $payload : [];
                $data['updatedAt'] = gmdate('c');
                $setDoc('app_settings', 'features_visibility', $data, true);
                break;
            case 'save_deleted_ids':
                $ids = isset($payload['ids']) && is_array($payload['ids']) ? $payload['ids'] : [];
                if (!empty($ids)) {
                    $existing = $getDoc('settings', 'deleted_manifest');
                    $existingIds = (is_array($existing) && isset($existing['deletedIds']) && is_array($existing['deletedIds'])) ? $existing['deletedIds'] : [];
                    $merged = array_values(array_unique(array_merge($existingIds, $ids)));
                    $setDoc('settings', 'deleted_manifest', ['deletedIds' => $merged, 'updatedAt' => gmdate('c')], true);
                }
                break;
            case 'remove_deleted_ids':
                $clearAll = !empty($payload['clearAll']);
                $removeIds = isset($payload['ids']) && is_array($payload['ids']) ? array_map('strval', $payload['ids']) : [];
                if ($clearAll) {
                    $setDoc('settings', 'deleted_manifest', ['deletedIds' => [], 'updatedAt' => gmdate('c')], true);
                } elseif (!empty($removeIds)) {
                    $existing = $getDoc('settings', 'deleted_manifest');
                    $existingIds = (is_array($existing) && isset($existing['deletedIds']) && is_array($existing['deletedIds'])) ? $existing['deletedIds'] : [];
                    $filtered = array_values(array_filter($existingIds, function($id) use ($removeIds) {
                        return !in_array((string)$id, $removeIds, true);
                    }));
                    if (count($filtered) !== count($existingIds)) {
                        $setDoc('settings', 'deleted_manifest', ['deletedIds' => $filtered, 'updatedAt' => gmdate('c')], true);
                    }
                }
                break;
            case 'submit_proposal':
            case 'record_audit_log':
                if (!$payload || empty($payload['id'])) throw new Exception('Invalid proposal payload');
                $setDoc('change_proposals', (string)$payload['id'], $payload, false);
                if (!$pdo && $writeAction === 'submit_proposal') {
                    phpMirrorUpsertPending($payload);
                }
                break;
            case 'approve_proposal':
                $prop = isset($payload['proposal']) ? $payload['proposal'] : $payload;
                if (!$prop || empty($prop['id'])) throw new Exception('Invalid proposal');
                $pType = isset($prop['type']) ? $prop['type'] : '';
                if ($pType === 'add' || $pType === 'edit') {
                    if (!empty($prop['proposedData']['id'])) {
                        $cleanedPrimary = restoreOmittedMediaBeforeSaveUniversal($prop['proposedData'], $pdo);
                        $setDoc('members', (string)$cleanedPrimary['id'], $cleanedPrimary, false);
                    }
                    if (!empty($prop['batchUpdates']) && is_array($prop['batchUpdates'])) {
                        foreach ($prop['batchUpdates'] as $mData) {
                            if (!empty($mData['id'])) {
                                $cleanedRel = restoreOmittedMediaBeforeSaveUniversal($mData, $pdo);
                                $setDoc('members', (string)$cleanedRel['id'], $cleanedRel, false);
                            }
                        }
                    }
                } elseif ($pType === 'delete' && !empty($prop['memberId'])) {
                    $delDoc('members', (string)$prop['memberId']);
                } elseif ($pType === 'bulk' && !empty($prop['proposedData']) && is_array($prop['proposedData'])) {
                    if ($pdo) {
                        $byId = [];
                        foreach ($prop['proposedData'] as $id => $m) {
                            if (is_array($m)) {
                                $m['id'] = !empty($m['id']) ? (string)$m['id'] : (string)$id;
                                $byId[(string)$id] = restoreOmittedMediaBeforeSaveUniversal($m, $pdo);
                            }
                        }
                        mysqlBatchSetDocs($pdo, 'members', $byId, false);
                    } else {
                        $setWrites = [];
                        foreach ($prop['proposedData'] as $id => $m) {
                            $safeM = is_array($m) ? $m : [];
                            if (!empty($safeM)) {
                                $safeM['id'] = !empty($safeM['id']) ? (string)$safeM['id'] : (string)$id;
                                $safeM = restoreOmittedMediaBeforeSaveUniversal($safeM, null);
                            }
                            $setWrites[] = [
                                'update' => [
                                    'name' => FB_DOC_BASE . '/members/' . rawurlencode((string)$id),
                                    'fields' => phpToFsFields($safeM),
                                ],
                            ];
                        }
                        fsCommitWrites($setWrites);
                    }
                } elseif ($pType === 'settings' && !empty($prop['proposedData'])) {
                    $sData = $prop['proposedData'];
                    $sData['updatedAt'] = gmdate('c');
                    $setDoc('app_settings', 'global', $sData, true);
                }
                $setDoc('change_proposals', (string)$prop['id'], [
                    'status' => 'approved',
                    'approvedAt' => gmdate('c'),
                    'approvedBy' => !empty($prop['approvedBy']) ? $prop['approvedBy'] : 'مدیر سامانه (تأیید شده)',
                ], true);
                if ($pdo) mysqlSetMeta($pdo, 'initial_seeded', '1');
                else phpMirrorResolvePending((string)$prop['id']);
                break;
            case 'reject_proposal':
                $pId = is_string($payload) ? $payload : (isset($payload['proposalId']) ? $payload['proposalId'] : '');
                if (!$pId) throw new Exception('Missing proposalId');
                $setDoc('change_proposals', (string)$pId, [
                    'status' => 'rejected',
                    'approvedAt' => gmdate('c'),
                    'approvedBy' => 'مدیر سامانه (رد درخواست)',
                ], true);
                if (!$pdo) phpMirrorResolvePending((string)$pId);
                break;
            case 'save_quran_session':
                if (!$payload || empty($payload['id'])) throw new Exception('Invalid session payload');
                $setDoc('quran_gatherings', (string)$payload['id'], $payload, false);
                break;
            case 'save_quran_volunteer':
                if (!$payload || empty($payload['id'])) throw new Exception('Invalid volunteer payload');
                $setDoc('quran_host_volunteers', (string)$payload['id'], $payload, true);
                break;
            case 'delete_quran_volunteer':
                $vId = is_string($payload) ? $payload : (isset($payload['id']) ? $payload['id'] : '');
                if (!$vId) throw new Exception('Missing volunteerId');
                $delDoc('quran_host_volunteers', (string)$vId);
                break;
            case 'save_cemetery_map':
                $rawUrl = is_array($payload) && isset($payload['url']) && is_string($payload['url']) ? $payload['url'] : '';
                if (!$rawUrl) throw new Exception('Missing cemetery map url');
                if ($pdo) {
                    mysqlClearCollection($pdo, 'cemetery_map_chunks');
                } else {
                    $existingChunks = fsRunQueryCollection('cemetery_map_chunks');
                    if (!empty($existingChunks)) {
                        $delWrites = [];
                        foreach ($existingChunks as $d) {
                            $delWrites[] = ['delete' => FB_DOC_BASE . '/cemetery_map_chunks/' . rawurlencode($d['id'])];
                        }
                        fsCommitWrites($delWrites);
                    }
                }
                $chunkSize = 450000;
                $needsChunking = !$pdo && strlen($rawUrl) > 550000;
                $chunks = $needsChunking ? str_split($rawUrl, $chunkSize) : [];
                if (!empty($chunks)) {
                    $chunkWrites = [];
                    foreach ($chunks as $idx => $chunkStr) {
                        $chunkWrites[] = [
                            'update' => [
                                'name' => FB_DOC_BASE . '/cemetery_map_chunks/chunk_' . $idx,
                                'fields' => phpToFsFields(['index' => $idx, 'data' => $chunkStr]),
                            ],
                        ];
                    }
                    fsCommitWrites($chunkWrites);
                }
                $setDoc('app_settings', 'cemetery_map_meta', [
                    'url' => $needsChunking ? '' : $rawUrl,
                    'chunkCount' => count($chunks),
                    'fileType' => (isset($payload['fileType']) && $payload['fileType'] === 'pdf') ? 'pdf' : 'image',
                    'fileName' => !empty($payload['fileName']) ? $payload['fileName'] : 'cemetery-map.pdf',
                    'fileSize' => isset($payload['fileSize']) ? $payload['fileSize'] : null,
                    'fileSizeBytes' => isset($payload['fileSizeBytes']) ? $payload['fileSizeBytes'] : null,
                    'updatedAt' => !empty($payload['updatedAt']) ? $payload['updatedAt'] : gmdate('c'),
                ], false);
                break;
            case 'delete_cemetery_map':
                try { $delDoc('app_settings', 'cemetery_map_meta'); } catch (Exception $e) {}
                if ($pdo) {
                    mysqlClearCollection($pdo, 'cemetery_map_chunks');
                } else {
                    $existingChunks = fsRunQueryCollection('cemetery_map_chunks');
                    if (!empty($existingChunks)) {
                        $delWrites = [];
                        foreach ($existingChunks as $d) {
                            $delWrites[] = ['delete' => FB_DOC_BASE . '/cemetery_map_chunks/' . rawurlencode($d['id'])];
                        }
                        fsCommitWrites($delWrites);
                    }
                }
                break;
            case 'save_quran_report':
                if (!$payload || empty($payload['id'])) throw new Exception('Invalid report payload');
                $setDoc('quran_session_reports', (string)$payload['id'], $payload, true);
                break;
            case 'delete_quran_report':
                $rId = is_string($payload) ? $payload : (isset($payload['id']) ? $payload['id'] : '');
                if (!$rId) throw new Exception('Missing reportId');
                $delDoc('quran_session_reports', (string)$rId);
                break;
            case 'save_reunion_settings':
                $sData = is_array($payload) ? $payload : [];
                $sData['updatedAt'] = gmdate('c');
                $setDoc('app_settings', 'reunion_settings', $sData, true);
                break;
            case 'save_reunion_attendee':
                $attId = is_array($payload) && isset($payload['id']) ? trim((string)$payload['id']) : '';
                if (!preg_match('/^[a-zA-Z0-9_-]{3,80}$/', $attId)) {
                    throw new Exception('Invalid reunion attendee id');
                }
                $statusVal = isset($payload['status']) ? (string)$payload['status'] : 'pending';
                if ($statusVal !== 'approved' && $statusVal !== 'rejected') $statusVal = 'pending';
                $cleanAtt = [
                    'id' => $attId,
                    'name' => mb_substr(trim((string)($payload['name'] ?? '')), 0, 120, 'UTF-8'),
                    'clanOrBranch' => mb_substr(trim((string)($payload['clanOrBranch'] ?? '')), 0, 120, 'UTF-8'),
                    'guestCount' => max(1, min(50, intval($payload['guestCount'] ?? 1))),
                    'contact' => mb_substr(trim((string)($payload['contact'] ?? '')), 0, 80, 'UTF-8'),
                    'message' => mb_substr(trim((string)($payload['message'] ?? '')), 0, 500, 'UTF-8'),
                    'registeredAt' => mb_substr(trim((string)($payload['registeredAt'] ?? '')), 0, 60, 'UTF-8'),
                    'status' => $statusVal,
                    'updatedAt' => gmdate('c'),
                ];
                if (!empty($payload['rejectionReason'])) {
                    $cleanAtt['rejectionReason'] = mb_substr(trim((string)$payload['rejectionReason']), 0, 300, 'UTF-8');
                }
                if (!empty($payload['notes'])) {
                    $cleanAtt['notes'] = mb_substr(trim((string)$payload['notes']), 0, 300, 'UTF-8');
                }
                $setDoc('reunion_attendees', $attId, $cleanAtt, true);
                break;
            case 'approve_all_reunion_attendees':
                $existingList = $pdo ? mysqlListCollection($pdo, 'reunion_attendees') : fsRunQueryCollection('reunion_attendees');
                $nowIso = gmdate('c');
                if ($pdo) {
                    $byId = [];
                    foreach ($existingList as $item) {
                        if (($item['data']['status'] ?? '') === 'pending') {
                            $docData = $item['data'];
                            $docData['id'] = !empty($docData['id']) ? $docData['id'] : $item['id'];
                            $docData['status'] = 'approved';
                            $docData['updatedAt'] = $nowIso;
                            $byId[$item['id']] = $docData;
                        }
                    }
                    mysqlBatchSetDocs($pdo, 'reunion_attendees', $byId, false);
                } else {
                    $writes = [];
                    foreach ($existingList as $item) {
                        if (isset($item['data']['status']) && $item['data']['status'] === 'pending') {
                            $docData = $item['data'];
                            $docData['id'] = !empty($docData['id']) ? $docData['id'] : $item['id'];
                            $docData['status'] = 'approved';
                            $docData['updatedAt'] = $nowIso;
                            $writes[] = [
                                'update' => [
                                    'name' => FB_DOC_BASE . '/reunion_attendees/' . rawurlencode($item['id']),
                                    'fields' => phpToFsFields($docData),
                                ],
                            ];
                        }
                    }
                    fsCommitWrites($writes);
                }
                break;
            case 'delete_reunion_attendee':
                $rawAttId = is_string($payload) ? $payload : (isset($payload['id']) ? $payload['id'] : '');
                $attId = trim((string)$rawAttId);
                if (!preg_match('/^[a-zA-Z0-9_-]{3,80}$/', $attId)) {
                    throw new Exception('Missing or invalid attendeeId');
                }
                $delDoc('reunion_attendees', $attId);
                break;
            case 'save_resemblance_vote':
                $pairKey = is_array($payload) && isset($payload['pairKey']) ? trim((string)$payload['pairKey']) : '';
                if (!preg_match('/^[a-zA-Z0-9_-]{3,140}$/', $pairKey)) {
                    throw new Exception('Invalid resemblance pairKey');
                }
                $existingVotes = null;
                try { $existingVotes = $getDoc('app_settings', 'resemblance_votes'); } catch (Exception $e) {}
                $prevCount = (is_array($existingVotes) && isset($existingVotes[$pairKey]) && is_numeric($existingVotes[$pairKey]))
                    ? max(0, intval($existingVotes[$pairKey]))
                    : 0;
                $nextCount = $prevCount + 1;
                $setDoc('app_settings', 'resemblance_votes', [
                    $pairKey => $nextCount,
                    'updatedAt' => gmdate('c'),
                ], true);
                jsonExit(['ok' => true, 'via' => $pdo ? ($storageEngine === 'sqlite' ? 'php-sqlite' : 'php-mysql') : 'php-relay', 'storageEngine' => $storageEngine, 'pairKey' => $pairKey, 'count' => $nextCount, 'serverTime' => gmdate('c')]);
            case 'save_charity_settings':
                $s = is_array($payload) ? $payload : [];
                $bankChk = phpSanitizeHttpUrl($s['bankPaymentUrl'] ?? '');
                if (!$bankChk['valid']) jsonExit(['ok' => false, 'error' => 'لینک درگاه بانکی نامعتبر است (فقط http/https مجاز است).'], 400);
                $secChk = phpSanitizeHttpUrl($s['secondaryPaymentUrl'] ?? '');
                if (!$secChk['valid']) jsonExit(['ok' => false, 'error' => 'لینک پرداخت دوم نامعتبر است (فقط http/https مجاز است).'], 400);
                $cleanCampaigns = [];
                if (isset($s['campaigns']) && is_array($s['campaigns'])) {
                    foreach (array_slice($s['campaigns'], 0, 20) as $c) {
                        if (!is_array($c)) continue;
                        $cTitle = mb_substr(trim((string)($c['title'] ?? '')), 0, 140, 'UTF-8');
                        if ($cTitle === '') continue;
                        $cleanCampaigns[] = [
                            'id' => substr((string)($c['id'] ?? ('ccamp_' . time())), 0, 80),
                            'title' => $cTitle,
                            'description' => mb_substr(trim((string)($c['description'] ?? '')), 0, 400, 'UTF-8'),
                            'targetAmount' => max(0, (int)floor((float)($c['targetAmount'] ?? 0))),
                            'collectedAmount' => max(0, (int)floor((float)($c['collectedAmount'] ?? 0))),
                            'deadline' => mb_substr(trim((string)($c['deadline'] ?? '')), 0, 40, 'UTF-8'),
                            'status' => (($c['status'] ?? '') === 'completed') ? 'completed' : 'active',
                        ];
                    }
                }
                $cleanCharitySettings = [
                    'fundName' => mb_substr(trim((string)($s['fundName'] ?? '')), 0, 140, 'UTF-8'),
                    'subtitle' => mb_substr(trim((string)($s['subtitle'] ?? '')), 0, 200, 'UTF-8'),
                    'description' => mb_substr(trim((string)($s['description'] ?? '')), 0, 800, 'UTF-8'),
                    'currencyUnit' => (($s['currencyUnit'] ?? '') === 'ریال') ? 'ریال' : 'تومان',
                    'monthlyFeeAmount' => max(0, (int)floor((float)($s['monthlyFeeAmount'] ?? 0))),
                    'annualFeeAmount' => max(0, (int)floor((float)($s['annualFeeAmount'] ?? 0))),
                    'maxLoanAmount' => max(0, (int)floor((float)($s['maxLoanAmount'] ?? 0))),
                    'maxLoanInstallments' => max(1, min(240, (int)floor((float)($s['maxLoanInstallments'] ?? 24)))),
                    'monthlyDueDay' => max(1, min(31, (int)floor((float)($s['monthlyDueDay'] ?? 5)))),
                    'loanRulesSummary' => mb_substr(trim((string)($s['loanRulesSummary'] ?? '')), 0, 800, 'UTF-8'),
                    'managerSupportPhone' => mb_substr(trim((string)($s['managerSupportPhone'] ?? '')), 0, 40, 'UTF-8'),
                    'committeeMember1Name' => mb_substr(trim((string)($s['committeeMember1Name'] ?? '')), 0, 100, 'UTF-8'),
                    'committeeMember2Name' => mb_substr(trim((string)($s['committeeMember2Name'] ?? '')), 0, 100, 'UTF-8'),
                    'announcementText' => mb_substr(trim((string)($s['announcementText'] ?? '')), 0, 400, 'UTF-8'),
                    'campaigns' => $cleanCampaigns,
                    'bankPaymentUrl' => $bankChk['value'],
                    'secondaryPaymentUrl' => $secChk['value'],
                    'cardNumber' => mb_substr(trim((string)($s['cardNumber'] ?? '')), 0, 40, 'UTF-8'),
                    'shabaNumber' => mb_substr(trim((string)($s['shabaNumber'] ?? '')), 0, 40, 'UTF-8'),
                    'accountHolderName' => mb_substr(trim((string)($s['accountHolderName'] ?? '')), 0, 120, 'UTF-8'),
                    'publicReportSections' => (isset($s['publicReportSections']) && is_array($s['publicReportSections'])) ? $s['publicReportSections'] : new stdClass(),
                    'publicReportSectionsMobile' => (isset($s['publicReportSectionsMobile']) && is_array($s['publicReportSectionsMobile'])) ? $s['publicReportSectionsMobile'] : new stdClass(),
                    'updatedAt' => gmdate('c'),
                ];
                $setDoc('app_settings', 'charity_fund_settings', $cleanCharitySettings, true);
                break;
            case 'save_charity_member':
                $raw = is_array($payload) ? $payload : [];
                $mId = trim((string)($raw['id'] ?? ''));
                if (!preg_match('/^[a-zA-Z0-9_-]{3,80}$/', $mId)) {
                    jsonExit(['ok' => false, 'error' => 'Invalid charity member id'], 400);
                }
                $raw['updatedAt'] = gmdate('c');
                $cleanMember = mysqlSanitizeCharityMemberPublic($raw, $mId);
                if (!$cleanMember || $cleanMember['fullName'] === '' || $cleanMember['username'] === '') {
                    jsonExit(['ok' => false, 'error' => 'Missing required member fields'], 400);
                }
                $setDoc('charity_fund_members', $mId, $cleanMember, true);
                break;
            case 'delete_charity_member':
                $mId = trim((string)(is_string($payload) ? $payload : ($payload['id'] ?? '')));
                if (!preg_match('/^[a-zA-Z0-9_-]{3,80}$/', $mId)) {
                    jsonExit(['ok' => false, 'error' => 'Invalid charity member id'], 400);
                }
                $delDoc('charity_fund_members', $mId);
                break;
            case 'save_charity_transaction':
                $raw = is_array($payload) ? $payload : [];
                $txId = trim((string)($raw['id'] ?? ''));
                if (!preg_match('/^[a-zA-Z0-9_-]{3,80}$/', $txId)) {
                    jsonExit(['ok' => false, 'error' => 'Invalid transaction id'], 400);
                }
                $allowedTypes = ['membership_dues', 'charity_donation', 'loan_disbursement', 'loan_repayment', 'charity_grant', 'fund_expense'];
                $resolvedType = in_array($raw['type'] ?? '', $allowedTypes, true) ? $raw['type'] : 'membership_dues';
                $resolvedBucket = (isset($raw['fundBucket']) && ($raw['fundBucket'] === 'qard' || $raw['fundBucket'] === 'zakat'))
                    ? $raw['fundBucket']
                    : (in_array($resolvedType, ['membership_dues', 'loan_disbursement', 'loan_repayment'], true) ? 'qard' : 'zakat');
                $cleanTx = [
                    'id' => $txId,
                    'type' => $resolvedType,
                    'fundBucket' => $resolvedBucket,
                    'amount' => max(0, (int)floor((float)($raw['amount'] ?? 0))),
                    'dateStr' => mb_substr(trim((string)($raw['dateStr'] ?? '')), 0, 40, 'UTF-8'),
                    'paymentMethod' => (isset($raw['paymentMethod']) && ($raw['paymentMethod'] === 'gateway' || $raw['paymentMethod'] === 'cash')) ? $raw['paymentMethod'] : 'card',
                    'status' => (isset($raw['status']) && ($raw['status'] === 'approved' || $raw['status'] === 'rejected')) ? $raw['status'] : 'pending',
                    'createdAt' => (string)($raw['createdAt'] ?? gmdate('c')),
                    'updatedAt' => gmdate('c'),
                ];
                if (!empty($raw['memberId'])) $cleanTx['memberId'] = substr((string)$raw['memberId'], 0, 80);
                if (!empty($raw['memberName'])) $cleanTx['memberName'] = mb_substr(trim((string)$raw['memberName']), 0, 120, 'UTF-8');
                if (!empty($raw['trackingCode'])) $cleanTx['trackingCode'] = mb_substr(trim((string)$raw['trackingCode']), 0, 60, 'UTF-8');
                if (!empty($raw['planAtPayment'])) $cleanTx['planAtPayment'] = ($raw['planAtPayment'] === 'annual') ? 'annual' : 'monthly';
                if (!empty($raw['notes'])) $cleanTx['notes'] = mb_substr(trim((string)$raw['notes']), 0, 400, 'UTF-8');
                if (!empty($raw['loanId'])) $cleanTx['loanId'] = substr(trim((string)$raw['loanId']), 0, 80);
                if (isset($raw['isConfidential'])) $cleanTx['isConfidential'] = (bool)$raw['isConfidential'];
                if (!empty($raw['publicCategoryTitle'])) $cleanTx['publicCategoryTitle'] = mb_substr(trim((string)$raw['publicCategoryTitle']), 0, 100, 'UTF-8');
                if (!empty($raw['confidentialCaseCode'])) $cleanTx['confidentialCaseCode'] = mb_substr(trim((string)$raw['confidentialCaseCode']), 0, 40, 'UTF-8');
                if (!empty($raw['investigationCommittee']) && is_array($raw['investigationCommittee'])) {
                    $rc = $raw['investigationCommittee'];
                    $cleanComm = [
                        'firstApproved' => !empty($rc['firstApproved']),
                        'secondApproved' => !empty($rc['secondApproved']),
                    ];
                    if (!empty($rc['firstApprover'])) $cleanComm['firstApprover'] = mb_substr(trim((string)$rc['firstApprover']), 0, 100, 'UTF-8');
                    if (!empty($rc['secondApprover'])) $cleanComm['secondApprover'] = mb_substr(trim((string)$rc['secondApprover']), 0, 100, 'UTF-8');
                    if (!empty($rc['verifiedAt'])) $cleanComm['verifiedAt'] = mb_substr(trim((string)$rc['verifiedAt']), 0, 60, 'UTF-8');
                    if (!empty($rc['notes'])) $cleanComm['notes'] = mb_substr(trim((string)$rc['notes']), 0, 300, 'UTF-8');
                    $cleanTx['investigationCommittee'] = $cleanComm;
                }
                $setDoc('charity_fund_transactions', $txId, $cleanTx, true);
                break;
            case 'delete_charity_transaction':
                $txId = trim((string)(is_string($payload) ? $payload : ($payload['id'] ?? '')));
                if (!preg_match('/^[a-zA-Z0-9_-]{3,80}$/', $txId)) {
                    jsonExit(['ok' => false, 'error' => 'Invalid transaction id'], 400);
                }
                $delDoc('charity_fund_transactions', $txId);
                break;
            case 'save_charity_loan':
                $raw = is_array($payload) ? $payload : [];
                $loanId = trim((string)($raw['id'] ?? ''));
                if (!preg_match('/^[a-zA-Z0-9_-]{3,80}$/', $loanId)) {
                    jsonExit(['ok' => false, 'error' => 'Invalid loan id'], 400);
                }
                $lStatus = 'requested';
                if (isset($raw['status']) && in_array($raw['status'], ['active', 'settled', 'rejected'], true)) {
                    $lStatus = $raw['status'];
                }
                $lType = ($raw['type'] ?? '') === 'loan' ? 'loan' : (($raw['type'] ?? '') === 'grant' ? 'grant' : 'qard_al_hasan');
                $cleanLoan = [
                    'id' => $loanId,
                    'borrowerName' => mb_substr(trim((string)($raw['borrowerName'] ?? '')), 0, 120, 'UTF-8'),
                    'type' => $lType,
                    'principalAmount' => max(0, (int)floor((float)($raw['principalAmount'] ?? 0))),
                    'paidAmount' => max(0, (int)floor((float)($raw['paidAmount'] ?? 0))),
                    'installmentCount' => $lType === 'grant' ? 0 : max(1, min(240, (int)floor((float)($raw['installmentCount'] ?? 12)))),
                    'monthlyInstallmentAmount' => $lType === 'grant' ? 0 : max(0, (int)floor((float)($raw['monthlyInstallmentAmount'] ?? 0))),
                    'startDate' => mb_substr(trim((string)($raw['startDate'] ?? '')), 0, 40, 'UTF-8'),
                    'status' => $lStatus,
                    'createdAt' => (string)($raw['createdAt'] ?? gmdate('c')),
                    'updatedAt' => gmdate('c'),
                ];
                if (!empty($raw['borrowerMemberId'])) $cleanLoan['borrowerMemberId'] = substr((string)$raw['borrowerMemberId'], 0, 80);
                if ($lType !== 'grant' && !empty($raw['guarantorName'])) $cleanLoan['guarantorName'] = mb_substr(trim((string)$raw['guarantorName']), 0, 120, 'UTF-8');
                if (!empty($raw['purpose'])) $cleanLoan['purpose'] = mb_substr(trim((string)$raw['purpose']), 0, 300, 'UTF-8');
                if (!empty($raw['notes'])) $cleanLoan['notes'] = mb_substr(trim((string)$raw['notes']), 0, 400, 'UTF-8');
                if (isset($raw['isConfidential'])) $cleanLoan['isConfidential'] = (bool)$raw['isConfidential'];
                if (!empty($raw['confidentialCaseCode'])) $cleanLoan['confidentialCaseCode'] = mb_substr(trim((string)$raw['confidentialCaseCode']), 0, 40, 'UTF-8');
                $setDoc('charity_fund_loans', $loanId, $cleanLoan, true);
                break;
            case 'delete_charity_loan':
                $loanId = trim((string)(is_string($payload) ? $payload : ($payload['id'] ?? '')));
                if (!preg_match('/^[a-zA-Z0-9_-]{3,80}$/', $loanId)) {
                    jsonExit(['ok' => false, 'error' => 'Invalid loan id'], 400);
                }
                $delDoc('charity_fund_loans', $loanId);
                break;
            case 'save_community_ads_settings':
                $s = is_array($payload) ? $payload : [];
                $parsedMax = isset($s['maxDisplayedAds']) ? (int)floor((float)$s['maxDisplayedAds']) : 3;
                $secTitle = mb_substr(trim((string)($s['sectionTitle'] ?? 'تبلیغات شما')), 0, 120, 'UTF-8');
                $cleanAdsSettings = [
                    'sectionTitle' => $secTitle !== '' ? $secTitle : 'تبلیغات شما',
                    'sectionSubtitle' => mb_substr(trim((string)($s['sectionSubtitle'] ?? '')), 0, 240, 'UTF-8'),
                    'maxDisplayedAds' => $parsedMax >= 1 ? min(50, $parsedMax) : 3,
                    'enableGoogleSeo' => !isset($s['enableGoogleSeo']) || $s['enableGoogleSeo'] !== false,
                    'seoTitle' => mb_substr(trim((string)($s['seoTitle'] ?? '')), 0, 140, 'UTF-8'),
                    'seoDescription' => mb_substr(trim((string)($s['seoDescription'] ?? '')), 0, 320, 'UTF-8'),
                    'seoKeywords' => mb_substr(trim((string)($s['seoKeywords'] ?? '')), 0, 500, 'UTF-8'),
                    'allowImageAds' => !isset($s['allowImageAds']) || $s['allowImageAds'] !== false,
                    'allowAudioAds' => !isset($s['allowAudioAds']) || $s['allowAudioAds'] !== false,
                    'allowVideoAds' => !isset($s['allowVideoAds']) || $s['allowVideoAds'] !== false,
                    'showAdvertiserContact' => !isset($s['showAdvertiserContact']) || $s['showAdvertiserContact'] !== false,
                    'showCategoryFilter' => !isset($s['showCategoryFilter']) || $s['showCategoryFilter'] !== false,
                    'showTreeMemberBadge' => !isset($s['showTreeMemberBadge']) || $s['showTreeMemberBadge'] !== false,
                    'defaultCtaLabel' => mb_substr(trim((string)($s['defaultCtaLabel'] ?? 'مشاهده و تماس')), 0, 80, 'UTF-8'),
                    'announcementText' => mb_substr(trim((string)($s['announcementText'] ?? '')), 0, 600, 'UTF-8'),
                    'adminContactPhone' => mb_substr(trim((string)($s['adminContactPhone'] ?? '')), 0, 40, 'UTF-8'),
                    'layoutStyle' => (($s['layoutStyle'] ?? 'grid') === 'carousel') ? 'carousel' : 'grid',
                    'updatedAt' => gmdate('c'),
                ];
                $setDoc('app_settings', 'community_ads_settings', $cleanAdsSettings, true);
                break;
            case 'save_community_ad':
                $raw = is_array($payload) ? $payload : [];
                $adId = trim((string)($raw['id'] ?? ''));
                if (!preg_match('/^[a-zA-Z0-9_-]{3,100}$/', $adId)) {
                    jsonExit(['ok' => false, 'error' => 'Missing or invalid community ad id'], 400);
                }
                $safeMediaUrl = trim((string)($raw['mediaUrl'] ?? ''));
                if (strlen($safeMediaUrl) > 750000) {
                    jsonExit(['ok' => false, 'error' => 'حجم فایل رسانه بیش از حد مجاز است. لطفاً تصویر کم‌حجم‌تر انتخاب کنید یا فایل را آپلود نمایید.'], 400);
                }
                if ($safeMediaUrl !== '' && !preg_match('/^(https?:\/\/|\/api\/|\/uploads\/|data:(image|audio|video)\/)/i', $safeMediaUrl)) {
                    jsonExit(['ok' => false, 'error' => 'آدرس فایل رسانه نامعتبر است.'], 400);
                }
                $webChk = phpSanitizeHttpUrl($raw['websiteUrl'] ?? '');
                if (!$webChk['valid']) {
                    jsonExit(['ok' => false, 'error' => 'آدرس وب‌سایت نامعتبر است (فقط http/https مجاز است).'], 400);
                }
                $safeThumb = trim((string)($raw['thumbnailUrl'] ?? ''));
                if (strlen($safeThumb) > 750000) {
                    jsonExit(['ok' => false, 'error' => 'حجم تصویر کاور بیش از حد مجاز است.'], 400);
                }
                if ($safeThumb !== '' && !preg_match('/^(https?:\/\/|\/api\/|\/uploads\/|data:image\/)/i', $safeThumb)) {
                    $safeThumb = '';
                }
                $mType = ($raw['mediaType'] ?? 'image');
                $mediaType = $mType === 'audio' ? 'audio' : ($mType === 'video' ? 'video' : 'image');
                $st = ($raw['status'] ?? 'active');
                $status = $st === 'draft' ? 'draft' : ($st === 'expired' ? 'expired' : 'active');
                $cleanAd = [
                    'id' => $adId,
                    'title' => mb_substr(trim((string)($raw['title'] ?? '')), 0, 140, 'UTF-8'),
                    'description' => mb_substr(trim((string)($raw['description'] ?? '')), 0, 1200, 'UTF-8'),
                    'mediaType' => $mediaType,
                    'mediaUrl' => $safeMediaUrl,
                    'thumbnailUrl' => $safeThumb,
                    'ownerType' => (($raw['ownerType'] ?? 'external') === 'member') ? 'member' : 'external',
                    'linkedMemberId' => mb_substr(trim((string)($raw['linkedMemberId'] ?? '')), 0, 120, 'UTF-8'),
                    'advertiserName' => mb_substr(trim((string)($raw['advertiserName'] ?? '')), 0, 140, 'UTF-8'),
                    'contactPhone' => mb_substr(trim((string)($raw['contactPhone'] ?? '')), 0, 40, 'UTF-8'),
                    'contactWhatsapp' => mb_substr(trim((string)($raw['contactWhatsapp'] ?? '')), 0, 40, 'UTF-8'),
                    'websiteUrl' => $webChk['value'],
                    'category' => mb_substr(trim((string)($raw['category'] ?? '')), 0, 80, 'UTF-8'),
                    'keywords' => mb_substr(trim((string)($raw['keywords'] ?? '')), 0, 400, 'UTF-8'),
                    'city' => mb_substr(trim((string)($raw['city'] ?? '')), 0, 80, 'UTF-8'),
                    'status' => $status,
                    'isFeatured' => !empty($raw['isFeatured']),
                    'sortOrder' => isset($raw['sortOrder']) && is_numeric($raw['sortOrder']) ? max(0, (int)floor((float)$raw['sortOrder'])) : 10,
                    'allowGoogleIndexing' => !isset($raw['allowGoogleIndexing']) || $raw['allowGoogleIndexing'] !== false,
                    'startDate' => mb_substr(trim((string)($raw['startDate'] ?? '')), 0, 40, 'UTF-8'),
                    'endDate' => mb_substr(trim((string)($raw['endDate'] ?? '')), 0, 40, 'UTF-8'),
                    'createdAt' => (string)($raw['createdAt'] ?? gmdate('c')),
                    'updatedAt' => gmdate('c'),
                ];
                $setDoc('community_ads', $adId, $cleanAd, true);
                break;
            case 'delete_community_ad':
                $adId = trim((string)(is_string($payload) ? $payload : ($payload['id'] ?? '')));
                if (!preg_match('/^[a-zA-Z0-9_-]{3,100}$/', $adId)) {
                    jsonExit(['ok' => false, 'error' => 'Missing or invalid community ad id'], 400);
                }
                $delDoc('community_ads', $adId);
                break;
            default:
                jsonExit(['ok' => false, 'error' => 'Unsupported action'], 400);
        }

        $revs = ['dataRevision' => null, 'settingsRevision' => null];
        if ($pdo) {
            $isSettingsOnly = in_array($writeAction, ['save_settings', 'save_features_visibility', 'save_charity_settings', 'save_community_ads_settings'], true);
            $revs = mysqlBumpRevision($pdo, $writeAction, $isSettingsOnly);
        }
        jsonExit([
            'ok' => true,
            'via' => $pdo ? 'php-mysql' : 'php-relay',
            'storageEngine' => $storageEngine,
            'dataRevision' => $revs['dataRevision'],
            'settingsRevision' => $revs['settingsRevision'],
            'serverTime' => gmdate('c'),
        ]);
    } catch (Exception $e) {
        if ($e->getMessage() === 'QUOTA_EXCEEDED') {
            jsonExit(['ok' => false, 'quotaExceeded' => true, 'error' => 'Quota exceeded'], 429);
        }
        jsonExit(['ok' => false, 'error' => $e->getMessage()], 502);
    }
}

// =========================================================================
// Analytics & Video Uploads (MySQL Primary when configured)
// =========================================================================
function getTehranAnalyticsKeys() {
    try {
        $dt = new DateTime('now', new DateTimeZone('Asia/Tehran'));
    } catch (Exception $e) {
        $dt = new DateTime('@' . (time() + 12600));
    }
    return [
        'dateKey' => $dt->format('Y-m-d'),
        'monthKey' => $dt->format('Y-m'),
        'yearKey' => $dt->format('Y'),
    ];
}

function buildPublicAnalyticsFromFsDoc($doc, $keys) {
    $isV2 = is_array($doc) && isset($doc['schemaVersion']) && intval($doc['schemaVersion']) >= 2;
    if (!$isV2) {
        return [
            'schemaVersion' => 2,
            'isRealAnalytics' => true,
            'trackingStartedAt' => gmdate('c'),
            'totalVisits' => 0,
            'totalUniqueVisitors' => 0,
            'todayVisits' => 0,
            'thisMonthVisits' => 0,
            'thisYearVisits' => 0,
            'lastVisitTime' => '',
            'dailyMap' => new stdClass(),
            'monthlyMap' => new stdClass(),
            'yearlyMap' => new stdClass(),
            'recentLogs' => [],
        ];
    }
    $dailyMap = (isset($doc['dailyMap']) && is_array($doc['dailyMap'])) ? $doc['dailyMap'] : [];
    $monthlyMap = (isset($doc['monthlyMap']) && is_array($doc['monthlyMap'])) ? $doc['monthlyMap'] : [];
    $yearlyMap = (isset($doc['yearlyMap']) && is_array($doc['yearlyMap'])) ? $doc['yearlyMap'] : [];
    $recentLogs = (isset($doc['recentLogs']) && is_array($doc['recentLogs'])) ? array_slice($doc['recentLogs'], 0, 30) : [];

    return [
        'schemaVersion' => 2,
        'isRealAnalytics' => true,
        'trackingStartedAt' => !empty($doc['trackingStartedAt']) ? (string)$doc['trackingStartedAt'] : gmdate('c'),
        'totalVisits' => max(0, intval($doc['totalVisits'] ?? 0)),
        'totalUniqueVisitors' => max(0, intval($doc['totalUniqueVisitors'] ?? 0)),
        'todayVisits' => isset($dailyMap[$keys['dateKey']]) ? intval($dailyMap[$keys['dateKey']]) : 0,
        'thisMonthVisits' => isset($monthlyMap[$keys['monthKey']]) ? intval($monthlyMap[$keys['monthKey']]) : 0,
        'thisYearVisits' => isset($yearlyMap[$keys['yearKey']]) ? intval($yearlyMap[$keys['yearKey']]) : 0,
        'lastVisitTime' => isset($doc['lastVisitTime']) ? (string)$doc['lastVisitTime'] : '',
        'dailyMap' => empty($dailyMap) ? new stdClass() : $dailyMap,
        'monthlyMap' => empty($monthlyMap) ? new stdClass() : $monthlyMap,
        'yearlyMap' => empty($yearlyMap) ? new stdClass() : $yearlyMap,
        'recentLogs' => $recentLogs,
    ];
}

function detectPhpDeviceAndBrowser($body) {
    $ua = isset($_SERVER['HTTP_USER_AGENT']) ? (string)$_SERVER['HTTP_USER_AGENT'] : '';
    $allowedDevices = ['موبایل', 'تبلت', 'دسکتاپ'];
    $deviceType = (is_array($body) && isset($body['deviceType']) && in_array($body['deviceType'], $allowedDevices, true))
        ? $body['deviceType']
        : '';
    if ($deviceType === '') {
        if (preg_match('/(tablet|ipad|playbook|silk)|(android(?!.*mobi))/i', $ua)) {
            $deviceType = 'تبلت';
        } elseif (preg_match('/Mobile|iP(hone|od)|Android|BlackBerry|IEMobile|Kindle/i', $ua)) {
            $deviceType = 'موبایل';
        } else {
            $deviceType = 'دسکتاپ';
        }
    }

    $allowedBrowsers = [
        'کروم (Chrome)',
        'سافاری (Safari)',
        'فایرفاکس (Firefox)',
        'مایکروسافت اج (Edge)',
        'اپلیکیشن اندروید (APK)',
        'مرورگر وب',
    ];
    $browser = (is_array($body) && isset($body['browser']) && in_array($body['browser'], $allowedBrowsers, true))
        ? $body['browser']
        : '';
    if ($browser === '') {
        if (strpos($ua, 'Edg') !== false) $browser = 'مایکروسافت اج (Edge)';
        elseif (strpos($ua, 'Chrome') !== false) $browser = 'کروم (Chrome)';
        elseif (strpos($ua, 'Safari') !== false && strpos($ua, 'Chrome') === false) $browser = 'سافاری (Safari)';
        elseif (strpos($ua, 'Firefox') !== false) $browser = 'فایرفاکس (Firefox)';
        else $browser = 'مرورگر وب';
    }
    return [$deviceType, $browser];
}

if ($action === 'analytics_visits') {
    ensureMysqlOrFailIfConfigured($pdo, $mysqlConfigured, $mysqlError);
    try {
        $keys = getTehranAnalyticsKeys();
        $doc = $pdo ? mysqlGetDoc($pdo, 'analytics_visits', 'summary') : fsGetDoc('analytics_visits', 'summary');
        jsonExit([
            'ok' => true,
            'via' => $pdo ? 'php-mysql' : 'php-relay',
            'stats' => buildPublicAnalyticsFromFsDoc($doc, $keys),
        ]);
    } catch (Exception $e) {
        if ($e->getMessage() === 'QUOTA_EXCEEDED') {
            jsonExit(['ok' => false, 'quotaExceeded' => true, 'error' => 'Quota exceeded'], 429);
        }
        jsonExit(['ok' => false, 'error' => $e->getMessage()], 502);
    }
}

if ($action === 'analytics_visit' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    ensureMysqlOrFailIfConfigured($pdo, $mysqlConfigured, $mysqlError);
    $rawBody = file_get_contents('php://input');
    $body = json_decode($rawBody, true);
    if (!is_array($body)) $body = [];

    $keys = getTehranAnalyticsKeys();
    $nowSec = time();
    $nowMs = (int)round(microtime(true) * 1000);
    $rawVisitorId = isset($body['visitorId']) && is_string($body['visitorId']) ? trim($body['visitorId']) : '';
    $validVisitorId = preg_match('/^[a-zA-Z0-9_-]{4,80}$/', $rawVisitorId) ? $rawVisitorId : '';
    $rawSessionId = isset($body['sessionId']) && is_string($body['sessionId']) ? trim($body['sessionId']) : '';
    $validSessionId = preg_match('/^[a-zA-Z0-9_-]{4,80}$/', $rawSessionId) ? $rawSessionId : '';

    $remoteAddr = isset($_SERVER['REMOTE_ADDR']) ? (string)$_SERVER['REMOTE_ADDR'] : 'unknown';
    $ua = isset($_SERVER['HTTP_USER_AGENT']) ? (string)$_SERVER['HTTP_USER_AGENT'] : '';
    $fallbackId = $remoteAddr . '|' . $ua . '|' . $keys['dateKey'];
    $visitorHash = substr(hash('sha256', $validVisitorId !== '' ? $validVisitorId : $fallbackId), 0, 20);

    $dedupFile = rtrim(sys_get_temp_dir(), '/\\') . '/shajareh_analytics_dedup_v2.json';
    $isDuplicate = false;
    $fp = @fopen($dedupFile, 'c+');
    if ($fp) {
        @flock($fp, LOCK_EX);
        $rawDedup = stream_get_contents($fp);
        $dedup = $rawDedup ? json_decode($rawDedup, true) : [];
        if (!is_array($dedup)) $dedup = [];
        foreach ($dedup as $dk => $dts) {
            if (!is_numeric($dts) || ($nowSec - intval($dts)) > 1800) {
                unset($dedup[$dk]);
            }
        }
        $vKey = 'v:' . $visitorHash;
        $sKey = $validSessionId !== '' ? ('s:' . $validSessionId) : '';
        if ((isset($dedup[$vKey]) && ($nowSec - intval($dedup[$vKey])) < 600)
            || ($sKey !== '' && isset($dedup[$sKey]) && ($nowSec - intval($dedup[$sKey])) < 1800)) {
            $isDuplicate = true;
        } else {
            if (count($dedup) > 5000) $dedup = [];
            $dedup[$vKey] = $nowSec;
            if ($sKey !== '') $dedup[$sKey] = $nowSec;
            ftruncate($fp, 0);
            rewind($fp);
            fwrite($fp, json_encode($dedup));
        }
        @flock($fp, LOCK_UN);
        @fclose($fp);
    }

    try {
        $doc = $pdo ? mysqlGetDoc($pdo, 'analytics_visits', 'summary') : fsGetDoc('analytics_visits', 'summary');
        $stats = buildPublicAnalyticsFromFsDoc($doc, $keys);
        if ($isDuplicate) {
            jsonExit([
                'ok' => true,
                'counted' => false,
                'via' => $pdo ? 'php-mysql' : 'php-relay',
                'stats' => $stats,
            ]);
        }

        $idxDoc = null;
        try {
            $idxDoc = $pdo ? mysqlGetDoc($pdo, 'analytics_visits', 'visitor_index') : fsGetDoc('analytics_visits', 'visitor_index');
        } catch (Exception $e) {}
        $hashes = (is_array($idxDoc) && isset($idxDoc['hashes']) && is_array($idxDoc['hashes'])) ? $idxDoc['hashes'] : [];
        if (!in_array($visitorHash, $hashes, true)) {
            $hashes[] = $visitorHash;
            if (count($hashes) > 3000) {
                $hashes = array_slice($hashes, -3000);
            }
            $stats['totalUniqueVisitors'] += 1;
            $idxPayload = ['hashes' => $hashes, 'updatedAt' => gmdate('c')];
            if ($pdo) mysqlSetDoc($pdo, 'analytics_visits', 'visitor_index', $idxPayload, false);
            else fsSetDoc('analytics_visits', 'visitor_index', $idxPayload, false);
        }

        $dailyMap = ($stats['dailyMap'] instanceof stdClass) ? [] : (array)$stats['dailyMap'];
        $monthlyMap = ($stats['monthlyMap'] instanceof stdClass) ? [] : (array)$stats['monthlyMap'];
        $yearlyMap = ($stats['yearlyMap'] instanceof stdClass) ? [] : (array)$stats['yearlyMap'];

        $dailyMap[$keys['dateKey']] = (isset($dailyMap[$keys['dateKey']]) ? intval($dailyMap[$keys['dateKey']]) : 0) + 1;
        $monthlyMap[$keys['monthKey']] = (isset($monthlyMap[$keys['monthKey']]) ? intval($monthlyMap[$keys['monthKey']]) : 0) + 1;
        $yearlyMap[$keys['yearKey']] = (isset($yearlyMap[$keys['yearKey']]) ? intval($yearlyMap[$keys['yearKey']]) : 0) + 1;

        krsort($dailyMap);
        if (count($dailyMap) > 120) {
            $dailyMap = array_slice($dailyMap, 0, 120, true);
        }

        [$deviceType, $browser] = detectPhpDeviceAndBrowser($body);
        $newLog = [
            'id' => 'log_' . $nowMs . '_' . substr(bin2hex(random_bytes(2)), 0, 4),
            'timestamp' => $nowMs,
            'dateStr' => $keys['dateKey'],
            'deviceType' => $deviceType,
            'browser' => $browser,
        ];
        $recentLogs = array_slice(array_merge([$newLog], is_array($stats['recentLogs']) ? $stats['recentLogs'] : []), 0, 30);

        $updatedSummary = [
            'schemaVersion' => 2,
            'trackingStartedAt' => $stats['trackingStartedAt'],
            'totalVisits' => $stats['totalVisits'] + 1,
            'totalUniqueVisitors' => $stats['totalUniqueVisitors'],
            'lastVisitTime' => gmdate('c'),
            'dailyMap' => empty($dailyMap) ? new stdClass() : $dailyMap,
            'monthlyMap' => empty($monthlyMap) ? new stdClass() : $monthlyMap,
            'yearlyMap' => empty($yearlyMap) ? new stdClass() : $yearlyMap,
            'recentLogs' => $recentLogs,
        ];

        if ($pdo) mysqlSetDoc($pdo, 'analytics_visits', 'summary', $updatedSummary, false);
        else fsSetDoc('analytics_visits', 'summary', $updatedSummary, false);

        jsonExit([
            'ok' => true,
            'counted' => true,
            'via' => $pdo ? 'php-mysql' : 'php-relay',
            'stats' => buildPublicAnalyticsFromFsDoc($updatedSummary, $keys),
        ]);
    } catch (Exception $e) {
        if ($e->getMessage() === 'QUOTA_EXCEEDED') {
            jsonExit(['ok' => false, 'quotaExceeded' => true, 'error' => 'Quota exceeded'], 429);
        }
        jsonExit(['ok' => false, 'error' => $e->getMessage()], 502);
    }
}

if ($action === 'analytics_reset' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    ensureMysqlOrFailIfConfigured($pdo, $mysqlConfigured, $mysqlError);
    try {
        $keys = getTehranAnalyticsKeys();
        $fresh = [
            'schemaVersion' => 2,
            'trackingStartedAt' => gmdate('c'),
            'totalVisits' => 0,
            'totalUniqueVisitors' => 0,
            'lastVisitTime' => '',
            'dailyMap' => new stdClass(),
            'monthlyMap' => new stdClass(),
            'yearlyMap' => new stdClass(),
            'recentLogs' => [],
        ];
        if ($pdo) {
            mysqlSetDoc($pdo, 'analytics_visits', 'summary', $fresh, false);
            mysqlSetDoc($pdo, 'analytics_visits', 'visitor_index', ['hashes' => [], 'updatedAt' => gmdate('c')], false);
        } else {
            fsSetDoc('analytics_visits', 'summary', $fresh, false);
            fsSetDoc('analytics_visits', 'visitor_index', ['hashes' => [], 'updatedAt' => gmdate('c')], false);
        }
        $dedupFile = rtrim(sys_get_temp_dir(), '/\\') . '/shajareh_analytics_dedup_v2.json';
        @unlink($dedupFile);
        jsonExit([
            'ok' => true,
            'via' => $pdo ? 'php-mysql' : 'php-relay',
            'stats' => buildPublicAnalyticsFromFsDoc($fresh, $keys),
        ]);
    } catch (Exception $e) {
        jsonExit(['ok' => false, 'error' => $e->getMessage()], 502);
    }
}

$allowedVideoMimeMap = [
    'mp4' => 'video/mp4',
    'm4v' => 'video/mp4',
    'mov' => 'video/quicktime',
    'webm' => 'video/webm',
    'ogv' => 'video/ogg',
    'ogg' => 'video/ogg',
    'mkv' => 'video/x-matroska',
    'avi' => 'video/x-msvideo',
    '3gp' => 'video/3gpp',
    'flv' => 'video/x-flv',
    'wmv' => 'video/x-ms-wmv',
    'ts' => 'video/mp2t',
    'mp3' => 'audio/mpeg',
    'm4a' => 'audio/mp4',
    'wav' => 'audio/wav',
    'aac' => 'audio/aac',
    'opus' => 'audio/opus',
    'flac' => 'audio/flac',
    'jpg' => 'image/jpeg',
    'jpeg' => 'image/jpeg',
    'png' => 'image/png',
    'webp' => 'image/webp',
    'gif' => 'image/gif',
];

if ($action === 'video_upload_chunk' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $uploadId = isset($_GET['uploadId']) ? trim((string)$_GET['uploadId']) : '';
    $rawExt = isset($_GET['ext']) ? strtolower(ltrim(trim((string)$_GET['ext']), '.')) : 'mp4';
    $ext = isset($allowedVideoMimeMap[$rawExt]) ? $rawExt : 'mp4';
    $chunkIndex = isset($_GET['chunkIndex']) ? intval($_GET['chunkIndex']) : -1;
    $totalChunks = isset($_GET['totalChunks']) ? intval($_GET['totalChunks']) : 0;

    if (!preg_match('/^[a-zA-Z0-9_-]{4,80}$/', $uploadId)) {
        jsonExit(['ok' => false, 'error' => 'شناسه آپلود نامعتبر است.'], 400);
    }
    if ($chunkIndex < 0 || $totalChunks < 1 || $chunkIndex >= $totalChunks || $totalChunks > 120) {
        jsonExit(['ok' => false, 'error' => 'شماره بخش ویدیو نامعتبر یا حجم فایل بیش از حد مجاز است.'], 400);
    }

    $chunkData = file_get_contents('php://input');
    if ($chunkData === false || strlen($chunkData) === 0) {
        jsonExit(['ok' => false, 'error' => 'بخش ارسالی خالی است.'], 400);
    }

    $videoDir = dirname(__DIR__) . '/uploads/videos';
    if (!is_dir($videoDir)) {
        @mkdir($videoDir, 0755, true);
    }
    if (!is_dir($videoDir) || !is_writable($videoDir)) {
        jsonExit(['ok' => false, 'error' => 'پوشه ذخیره ویدیو روی هاست قابل نوشتن نیست.'], 500);
    }

    $partPath = $videoDir . '/' . $uploadId . '.' . $ext . '.part';
    $flags = ($chunkIndex === 0) ? LOCK_EX : (FILE_APPEND | LOCK_EX);
    $written = @file_put_contents($partPath, $chunkData, $flags);
    if ($written === false) {
        jsonExit(['ok' => false, 'error' => 'خطا در نوشتن قطعه ویدیو روی هاست.'], 500);
    }

    jsonExit([
        'ok' => true,
        'via' => $pdo ? 'php-mysql' : 'php-relay',
        'uploadId' => $uploadId,
        'chunkIndex' => $chunkIndex,
        'receivedBytes' => strlen($chunkData),
    ]);
}

if ($action === 'video_upload_complete' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $rawBody = file_get_contents('php://input');
    $body = json_decode($rawBody, true);
    if (!is_array($body)) $body = [];

    $uploadId = isset($body['uploadId']) ? trim((string)$body['uploadId']) : '';
    $rawExt = isset($body['ext']) ? strtolower(ltrim(trim((string)$body['ext']), '.')) : 'mp4';
    $ext = isset($allowedVideoMimeMap[$rawExt]) ? $rawExt : 'mp4';
    $rawMime = isset($body['mimeType']) && is_string($body['mimeType']) ? trim($body['mimeType']) : '';

    if (!preg_match('/^[a-zA-Z0-9_-]{4,80}$/', $uploadId)) {
        jsonExit(['ok' => false, 'error' => 'شناسه آپلود نامعتبر است.'], 400);
    }

    $videoDir = dirname(__DIR__) . '/uploads/videos';
    $fileName = $uploadId . '.' . $ext;
    $partPath = $videoDir . '/' . $fileName . '.part';
    $finalPath = $videoDir . '/' . $fileName;

    if (!file_exists($partPath)) {
        jsonExit(['ok' => false, 'error' => 'فایل موقت ویدیو روی هاست یافت نشد.'], 404);
    }

    if (!@rename($partPath, $finalPath)) {
        jsonExit(['ok' => false, 'error' => 'خطا در نهایی‌سازی فایل ویدیو روی هاست.'], 500);
    }

    $size = @filesize($finalPath);
    $resolvedMime = ($rawMime !== '' && (strpos($rawMime, 'video/') === 0 || strpos($rawMime, 'audio/') === 0 || strpos($rawMime, 'image/') === 0))
        ? $rawMime
        : ($allowedVideoMimeMap[$ext] ?? 'application/octet-stream');

    $rawHost = !empty($_SERVER['HTTP_X_FORWARDED_HOST']) ? $_SERVER['HTTP_X_FORWARDED_HOST'] : (!empty($_SERVER['HTTP_HOST']) ? $_SERVER['HTTP_HOST'] : '');
    $host = preg_replace('/[^a-zA-Z0-9.:-]/', '', explode(',', $rawHost)[0]);
    $isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (!empty($_SERVER['HTTP_X_FORWARDED_PROTO']) && strtolower(explode(',', $_SERVER['HTTP_X_FORWARDED_PROTO'])[0]) === 'https')
        || (isset($_SERVER['SERVER_PORT']) && (int)$_SERVER['SERVER_PORT'] === 443);
    $proto = $isHttps ? 'https' : 'http';
    $publicUrl = $host !== '' ? ($proto . '://' . $host . '/uploads/videos/' . $fileName) : ('/uploads/videos/' . $fileName);

    jsonExit([
        'ok' => true,
        'via' => $pdo ? 'php-mysql' : 'php-relay',
        'url' => $publicUrl,
        'fileName' => $fileName,
        'size' => $size === false ? 0 : intval($size),
        'mimeType' => $resolvedMime,
    ]);
}

// =========================================================================
// Family Chat Backend (MySQL/SQLite Host Primary, else Firestore Relay)
// Zero Firestore quota usage when api/db-config.php is enabled or SQLite active.
// =========================================================================

function phpChatDefaultSettings() {
    return [
        'enabled' => true,
        'allowDirectChats' => true,
        'allowGroupCreation' => true,
        'allowReplies' => true,
        'allowMessageDeletion' => true,
        'allowCalls' => true,
        'callRelayMode' => 'auto',
        'customTurnUrl' => '',
        'customTurnUsername' => '',
        'customTurnCredential' => '',
        'readOnlyMode' => false,
        'requireTreeMemberLink' => false,
        'hideProtectedFemalesWhenLocked' => true,
        'maxGroupMembers' => 30,
        'maxMessageLength' => 1000,
        'welcomeNotice' => 'به فضای گفتگوی خانوادگی شجره‌نامه خوش آمدید. لطفاً احترام و حریم خصوصی اعضا را رعایت فرمایید.',
        'pinnedAnnouncement' => '',
    ];
}

function phpChatNormalizeSettings($raw) {
    $def = phpChatDefaultSettings();
    if (!is_array($raw)) return $def;
    $relayMode = isset($raw['callRelayMode']) && in_array($raw['callRelayMode'], ['auto', 'domestic_host', 'webrtc'], true)
        ? $raw['callRelayMode']
        : 'auto';
    $out = [
        'enabled' => !isset($raw['enabled']) || $raw['enabled'] !== false,
        'allowDirectChats' => !isset($raw['allowDirectChats']) || $raw['allowDirectChats'] !== false,
        'allowGroupCreation' => !isset($raw['allowGroupCreation']) || $raw['allowGroupCreation'] !== false,
        'allowReplies' => !isset($raw['allowReplies']) || $raw['allowReplies'] !== false,
        'allowMessageDeletion' => !isset($raw['allowMessageDeletion']) || $raw['allowMessageDeletion'] !== false,
        'allowCalls' => !isset($raw['allowCalls']) || $raw['allowCalls'] !== false,
        'callRelayMode' => $relayMode,
        'customTurnUrl' => mb_substr(trim((string)($raw['customTurnUrl'] ?? '')), 0, 400, 'UTF-8'),
        'customTurnUsername' => mb_substr(trim((string)($raw['customTurnUsername'] ?? '')), 0, 200, 'UTF-8'),
        'customTurnCredential' => mb_substr(trim((string)($raw['customTurnCredential'] ?? '')), 0, 300, 'UTF-8'),
        'readOnlyMode' => !empty($raw['readOnlyMode']),
        'requireTreeMemberLink' => !empty($raw['requireTreeMemberLink']),
        'hideProtectedFemalesWhenLocked' => !isset($raw['hideProtectedFemalesWhenLocked']) || $raw['hideProtectedFemalesWhenLocked'] !== false,
        'maxGroupMembers' => min(50, max(2, isset($raw['maxGroupMembers']) ? (int)$raw['maxGroupMembers'] : 30)),
        'maxMessageLength' => min(2000, max(100, isset($raw['maxMessageLength']) ? (int)$raw['maxMessageLength'] : 1000)),
        'welcomeNotice' => mb_substr(isset($raw['welcomeNotice']) ? (string)$raw['welcomeNotice'] : $def['welcomeNotice'], 0, 400, 'UTF-8'),
        'pinnedAnnouncement' => mb_substr(isset($raw['pinnedAnnouncement']) ? (string)$raw['pinnedAnnouncement'] : '', 0, 500, 'UTF-8'),
    ];
    if (!empty($raw['updatedAt'])) $out['updatedAt'] = (string)$raw['updatedAt'];
    return $out;
}

function phpChatSanitizeProfile($data, $fallbackId = '') {
    if (!is_array($data)) return null;
    $id = !empty($data['id']) ? (string)$data['id'] : (string)$fallbackId;
    if ($id === '') return null;
    $validColors = ['emerald', 'amber', 'teal', 'indigo', 'rose', 'slate'];
    $color = isset($data['avatarColor']) && in_array($data['avatarColor'], $validColors, true) ? $data['avatarColor'] : 'emerald';
    $status = isset($data['status']) && in_array($data['status'], ['active', 'muted', 'suspended'], true) ? $data['status'] : 'active';
    $out = [
        'id' => $id,
        'username' => (string)($data['username'] ?? ''),
        'displayName' => (string)($data['displayName'] ?? ''),
        'isProtectedFemale' => !empty($data['isProtectedFemale']),
        'avatarColor' => $color,
        'role' => (isset($data['role']) && $data['role'] === 'admin') ? 'admin' : 'member',
        'status' => $status,
        'lastSeenAt' => (string)($data['lastSeenAt'] ?? ($data['createdAt'] ?? gmdate('c'))),
        'createdAt' => (string)($data['createdAt'] ?? gmdate('c')),
    ];
    if (!empty($data['linkedMemberId'])) $out['linkedMemberId'] = (string)$data['linkedMemberId'];
    if (!empty($data['bio'])) $out['bio'] = (string)$data['bio'];
    if (!empty($data['statusNote'])) $out['statusNote'] = (string)$data['statusNote'];
    if (!empty($data['e2eePublicKey']) && is_string($data['e2eePublicKey'])) $out['e2eePublicKey'] = $data['e2eePublicKey'];
    if (!empty($data['e2eeFingerprint']) && is_string($data['e2eeFingerprint'])) $out['e2eeFingerprint'] = $data['e2eeFingerprint'];
    if (!empty($data['e2eeUpdatedAt']) && is_string($data['e2eeUpdatedAt'])) $out['e2eeUpdatedAt'] = $data['e2eeUpdatedAt'];
    if (!empty($data['updatedAt'])) $out['updatedAt'] = (string)$data['updatedAt'];
    return $out;
}

function phpChatIsE2eeCiphertext($text) {
    return is_string($text) && (strpos($text, '🔒E2EE1:') === 0 || strpos($text, '🔒E2EE2:') === 0);
}

function phpChatCallRelayDir($callId) {
    $safe = preg_replace('/[^a-zA-Z0-9_-]/', '', (string)$callId);
    if ($safe === '' || strlen($safe) > 64) return '';
    $base = __DIR__ . '/data/call_relay';
    if (!is_dir($base)) {
        @mkdir($base, 0750, true);
    }
    $ht = $base . '/.htaccess';
    if (!file_exists($ht)) {
        @file_put_contents($ht, "Options -Indexes\n<IfModule mod_authz_core.c>\nRequire all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\nOrder allow,deny\nDeny from all\n</IfModule>\n");
    }
    return $base . '/' . $safe;
}

function phpChatCleanupCallRelayDir($callId) {
    $dir = phpChatCallRelayDir($callId);
    if ($dir === '' || !is_dir($dir)) return;
    $files = @glob($dir . '/*.json');
    if (is_array($files)) {
        foreach ($files as $f) {
            @unlink($f);
        }
    }
    @rmdir($dir);
}

function phpChatRoomHash($roomId) {
    return substr(hash('sha256', trim((string)$roomId)), 0, 32);
}

function phpChatReadStateDocId($roomId, $profileId) {
    return substr(hash('sha256', trim((string)$roomId) . '|' . trim((string)$profileId)), 0, 32);
}

function phpChatGenId($prefix) {
    return $prefix . '_' . base_convert((string)time(), 10, 36) . '_' . bin2hex(random_bytes(5));
}

function phpChatTruncate($text, $maxLen = 120) {
    $cleaned = trim((string)preg_replace('/\s+/u', ' ', (string)$text));
    if (mb_strlen($cleaned, 'UTF-8') <= $maxLen) return $cleaned;
    return mb_substr($cleaned, 0, $maxLen - 1, 'UTF-8') . '…';
}

function phpChatGetSuperAdminClaims($pdo, $mysqlConn) {
    $bearer = getBearerTokenFromHeaders();
    if ($bearer === '') return null;
    $secret = phpGetAuthSecretUniversal($pdo, $mysqlConn);
    $claims = phpVerifyScopedToken($bearer, $secret);
    if (!is_array($claims)) return null;
    $scope = (string)($claims['scope'] ?? '');
    $role = (string)($claims['role'] ?? '');
    if (($scope === 'admin' || $scope === 'super') && $role === 'super') {
        return $claims;
    }
    return null;
}

function phpChatGetUserClaims($pdo, $mysqlConn) {
    $bearer = getBearerTokenFromHeaders();
    if ($bearer === '') return null;
    $secret = phpGetAuthSecretUniversal($pdo, $mysqlConn);
    $claims = phpVerifyScopedToken($bearer, $secret);
    if (!is_array($claims)) return null;
    if (($claims['scope'] ?? '') === 'chat_member' && !empty($claims['profileId'])) {
        return $claims;
    }
    return null;
}

function phpChatLoadJsonBody() {
    $req = json_decode(file_get_contents('php://input'), true);
    return is_array($req) ? $req : [];
}

function phpChatNowIso() {
    $now = microtime(true);
    $ms = (int)floor(($now - floor($now)) * 1000);
    return gmdate('Y-m-d\TH:i:s', (int)floor($now)) . sprintf('.%03dZ', $ms);
}

function phpChatPushSubId($endpoint) {
    return 'sub_' . substr(hash('sha256', (string)$endpoint), 0, 28);
}

function phpChatGetOrCreateVapidKeys($chatGetDoc, $chatSetDoc) {
    $support = wpCheckServerSupport();
    if (!$support['supported']) return null;
    $existing = $chatGetDoc('app_settings', 'web_push_vapid');
    if (is_array($existing) && !empty($existing['publicKey']) && !empty($existing['privatePem'])) {
        return $existing;
    }
    try {
        $generated = wpGenerateVapidKeys();
        $chatSetDoc('app_settings', 'web_push_vapid', $generated, false);
        return $generated;
    } catch (Throwable $e) {
        return null;
    }
}

function phpChatComputeRecipientUnreadCount($participantId, $rooms, $readStatesByKey) {
    $count = 0;
    foreach ($rooms as $r) {
        $rd = is_array($r['data'] ?? null) ? $r['data'] : null;
        if (!$rd) continue;
        $rid = !empty($rd['id']) ? (string)$rd['id'] : (string)($r['id'] ?? '');
        if ($rid === '') continue;
        $pIds = isset($rd['participantIds']) && is_array($rd['participantIds']) ? $rd['participantIds'] : [];
        if (!in_array($participantId, $pIds, true)) continue;
        $lastAt = (string)($rd['lastMessageAt'] ?? '');
        $lastSender = (string)($rd['lastMessageSenderId'] ?? '');
        if ($lastAt === '' || $lastSender === $participantId) continue;
        $rsKey = phpChatReadStateDocId($rid, $participantId);
        $lastReadAt = isset($readStatesByKey[$rsKey]) ? (string)$readStatesByKey[$rsKey] : '';
        $msgTs = @strtotime($lastAt);
        $readTs = $lastReadAt !== '' ? @strtotime($lastReadAt) : 0;
        if ($msgTs !== false && ($readTs === false || $msgTs > $readTs)) {
            $count++;
        }
    }
    return max(1, $count);
}

if (strpos($action, 'chat_') === 0) {
    ensureMysqlOrFailIfConfigured($pdo, $mysqlConfigured, $mysqlError);

    $chatGetDoc = function($col, $id) use ($pdo) {
        return $pdo ? mysqlGetDoc($pdo, $col, $id) : fsGetDoc($col, $id);
    };
    $chatSetDoc = function($col, $id, $data, $merge = false) use ($pdo) {
        if ($pdo) mysqlSetDoc($pdo, $col, $id, $data, $merge);
        else fsSetDoc($col, $id, $data, $merge);
    };
    $chatDelDoc = function($col, $id) use ($pdo) {
        if ($pdo) mysqlDeleteDoc($pdo, $col, $id);
        else fsDeleteDoc($col, $id);
    };
    $chatListCol = function($col) use ($pdo) {
        return $pdo ? mysqlListCollection($pdo, $col) : fsRunQueryCollection($col);
    };

    try {
        // 1. GET / POST Settings
        if ($action === 'chat_settings') {
            $raw = $chatGetDoc('app_settings', 'chat_settings');
            jsonExit(['ok' => true, 'settings' => phpChatNormalizeSettings($raw), 'storageEngine' => $storageEngine]);
        }

        if ($action === 'chat_settings_save' && $_SERVER['REQUEST_METHOD'] === 'POST') {
            if (!phpChatGetSuperAdminClaims($pdo, $mysqlConn)) {
                jsonExit(['ok' => false, 'error' => 'فقط مدیر ارشد مجاز به تغییر تنظیمات چت است.'], 403);
            }
            $req = phpChatLoadJsonBody();
            $normalized = phpChatNormalizeSettings($req);
            $normalized['updatedAt'] = gmdate('c');
            $chatSetDoc('app_settings', 'chat_settings', $normalized, false);
            if ($pdo) mysqlBumpRevision($pdo, 'save_chat_settings', true);
            jsonExit(['ok' => true, 'settings' => $normalized, 'storageEngine' => $storageEngine]);
        }

        // 2. Auth: Register / Login / Me / Update Profile / Change Password
        if ($action === 'chat_register' && $_SERVER['REQUEST_METHOD'] === 'POST') {
            $req = phpChatLoadJsonBody();
            $displayName = mb_substr(trim((string)($req['displayName'] ?? '')), 0, 80, 'UTF-8');
            $username = strtolower(trim((string)($req['username'] ?? '')));
            $password = (string)($req['password'] ?? '');
            $linkedMemberId = substr(trim((string)($req['linkedMemberId'] ?? '')), 0, 80);
            $isProtectedFemale = !empty($req['isProtectedFemale']);

            $settings = phpChatNormalizeSettings($chatGetDoc('app_settings', 'chat_settings'));
            if (!$settings['enabled']) {
                jsonExit(['ok' => false, 'error' => 'سرویس چت خانوادگی موقتاً توسط مدیر ارشد غیرفعال شده است.'], 403);
            }
            if (!empty($settings['requireTreeMemberLink']) && $linkedMemberId === '') {
                jsonExit(['ok' => false, 'error' => 'اتصال حساب کاربری به یک نام از شجره‌نامه الزامی است.'], 400);
            }
            if (mb_strlen($displayName, 'UTF-8') < 2) {
                jsonExit(['ok' => false, 'error' => 'لطفاً نام نمایشی معتبر (حداقل ۲ حرف) وارد کنید.'], 400);
            }
            if (!preg_match('/^[a-z0-9._-]{3,32}$/', $username)) {
                jsonExit(['ok' => false, 'error' => 'نام کاربری باید بین ۳ تا ۳۲ کاراکتر و فقط شامل حروف انگلیسی کوچک، عدد یا . _ - باشد.'], 400);
            }
            if (strlen($password) < 6 || strlen($password) > 64) {
                jsonExit(['ok' => false, 'error' => 'برای امنیت بیشتر، رمز عبور باید حداقل ۶ کاراکتر باشد.'], 400);
            }

            $existingProfiles = $chatListCol('chat_profiles');
            foreach ($existingProfiles as $row) {
                $existingUser = strtolower(trim((string)($row['data']['username'] ?? '')));
                if ($existingUser === $username) {
                    jsonExit(['ok' => false, 'error' => 'این نام کاربری قبلاً انتخاب شده است. نام دیگری وارد کنید.'], 409);
                }
            }

            $nowIso = gmdate('c');
            $profileId = phpChatGenId('chat');
            $usernameLockKey = 'u_' . sha1($username);
            $acquiredLock = false;

            // Atomic PRIMARY KEY reservation eliminates concurrent duplicate-username races
            if ($pdo) {
                $acquiredLock = mysqlTryInsertDocIfAbsent($pdo, 'chat_usernames', $usernameLockKey, [
                    'username' => $username,
                    'profileId' => $profileId,
                    'createdAt' => $nowIso,
                ]);
                if (!$acquiredLock) {
                    jsonExit(['ok' => false, 'error' => 'این نام کاربری قبلاً انتخاب شده است. نام دیگری وارد کنید.'], 409);
                }
            }

            $palette = ['emerald', 'amber', 'teal', 'indigo', 'rose', 'slate'];
            $avatarColor = $palette[abs(crc32($username)) % count($palette)];
            $h = phpHashPasswordPBKDF2($password);

            $profile = [
                'id' => $profileId,
                'username' => $username,
                'displayName' => $displayName,
                'isProtectedFemale' => $isProtectedFemale,
                'avatarColor' => $avatarColor,
                'role' => 'member',
                'status' => 'active',
                'lastSeenAt' => $nowIso,
                'createdAt' => $nowIso,
                'updatedAt' => $nowIso,
            ];
            if ($linkedMemberId !== '') $profile['linkedMemberId'] = $linkedMemberId;

            $secret = phpGetAuthSecretUniversal($pdo, $mysqlConn);
            $managerEncryptedPassword = phpEncryptCredentialForManager($password, $secret);
            $cred = [
                'id' => $profileId,
                'username' => $username,
                'salt' => $h['salt'],
                'passwordHash' => $h['hash'],
                'passwordUpdatedAt' => $nowIso,
            ];
            if ($managerEncryptedPassword !== '') {
                $cred['managerEncryptedPassword'] = $managerEncryptedPassword;
            }

            try {
                $chatSetDoc('chat_profiles', $profileId, $profile, false);
                $chatSetDoc('chat_credentials', $profileId, $cred, false);
                if ($pdo) mysqlBumpRevision($pdo, 'chat_register', false);
            } catch (Throwable $regErr) {
                if ($pdo && $acquiredLock) {
                    try {
                        mysqlDeleteDoc($pdo, 'chat_usernames', $usernameLockKey);
                    } catch (Throwable $cleanupErr) {}
                }
                throw $regErr;
            }

            $token = phpSignScopedToken(['scope' => 'chat_member', 'profileId' => $profileId, 'username' => $username], $secret, 2592000);
            jsonExit(['ok' => true, 'profile' => $profile, 'token' => $token, 'storageEngine' => $storageEngine]);
        }

        if ($action === 'chat_login' && $_SERVER['REQUEST_METHOD'] === 'POST') {
            $req = phpChatLoadJsonBody();
            $username = strtolower(trim((string)($req['username'] ?? '')));
            $password = (string)($req['password'] ?? '');
            if ($username === '' || $password === '') {
                jsonExit(['ok' => false, 'error' => 'نام کاربری و رمز عبور الزامی است.'], 400);
            }

            $existingProfiles = $chatListCol('chat_profiles');
            $matched = null;
            foreach ($existingProfiles as $row) {
                if (strtolower(trim((string)($row['data']['username'] ?? ''))) === $username) {
                    $matched = $row;
                    break;
                }
            }
            if (!$matched || !is_array($matched['data'])) {
                jsonExit(['ok' => false, 'error' => 'نام کاربری یا رمز عبور نادرست است.'], 401);
            }
            $profileId = !empty($matched['data']['id']) ? (string)$matched['data']['id'] : (string)$matched['id'];
            $cred = $chatGetDoc('chat_credentials', $profileId);
            if (!is_array($cred) || !phpVerifyPasswordPBKDF2($password, (string)($cred['salt'] ?? ''), (string)($cred['passwordHash'] ?? ''))) {
                jsonExit(['ok' => false, 'error' => 'نام کاربری یا رمز عبور نادرست است.'], 401);
            }
            if (($matched['data']['status'] ?? '') === 'suspended') {
                jsonExit(['ok' => false, 'error' => 'حساب چت شما توسط مدیر ارشد مسدود شده است.'], 403);
            }

            $nowIso = gmdate('c');
            $secret = phpGetAuthSecretUniversal($pdo, $mysqlConn);
            $existingEnc = isset($cred['managerEncryptedPassword']) ? (string)$cred['managerEncryptedPassword'] : '';
            if ($existingEnc === '' || phpDecryptCredentialForManager($existingEnc, $secret) === null) {
                $newEnc = phpEncryptCredentialForManager($password, $secret);
                if ($newEnc !== '') {
                    $chatSetDoc('chat_credentials', $profileId, ['managerEncryptedPassword' => $newEnc, 'updatedAt' => $nowIso], true);
                }
            }
            $chatSetDoc('chat_profiles', $profileId, ['lastSeenAt' => $nowIso, 'updatedAt' => $nowIso], true);
            $matched['data']['lastSeenAt'] = $nowIso;
            $matched['data']['updatedAt'] = $nowIso;
            $pubProfile = phpChatSanitizeProfile($matched['data'], $profileId);

            $token = phpSignScopedToken(['scope' => 'chat_member', 'profileId' => $profileId, 'username' => $username], $secret, 2592000);
            jsonExit(['ok' => true, 'profile' => $pubProfile, 'token' => $token, 'storageEngine' => $storageEngine]);
        }

        if ($action === 'chat_me') {
            $claims = phpChatGetUserClaims($pdo, $mysqlConn);
            if (!$claims) {
                jsonExit(['ok' => false, 'error' => 'نشست کاربری معتبر نیست.'], 401);
            }
            $profileId = (string)$claims['profileId'];
            $raw = $chatGetDoc('chat_profiles', $profileId);
            if (!is_array($raw)) {
                jsonExit(['ok' => false, 'error' => 'پروفایل یافت نشد.'], 404);
            }
            if (($raw['status'] ?? '') === 'suspended') {
                jsonExit(['ok' => false, 'error' => 'حساب کاربری مسدود شده است.'], 403);
            }
            jsonExit(['ok' => true, 'profile' => phpChatSanitizeProfile($raw, $profileId), 'storageEngine' => $storageEngine]);
        }

        if ($action === 'chat_update_profile' && $_SERVER['REQUEST_METHOD'] === 'POST') {
            $claims = phpChatGetUserClaims($pdo, $mysqlConn);
            if (!$claims) jsonExit(['ok' => false, 'error' => 'نشست کاربری معتبر نیست.'], 401);
            $profileId = (string)$claims['profileId'];
            $existing = $chatGetDoc('chat_profiles', $profileId);
            if (!is_array($existing)) jsonExit(['ok' => false, 'error' => 'پروفایل یافت نشد.'], 404);
            if (($existing['status'] ?? '') === 'suspended') jsonExit(['ok' => false, 'error' => 'حساب کاربری مسدود شده است.'], 403);

            $req = phpChatLoadJsonBody();
            $displayName = mb_substr(trim((string)($req['displayName'] ?? ($existing['displayName'] ?? ''))), 0, 80, 'UTF-8');
            if (mb_strlen($displayName, 'UTF-8') < 2) {
                jsonExit(['ok' => false, 'error' => 'نام نمایشی باید حداقل ۲ حرف باشد.'], 400);
            }
            $validColors = ['emerald', 'amber', 'teal', 'indigo', 'rose', 'slate'];
            $avatarColor = isset($req['avatarColor']) && in_array($req['avatarColor'], $validColors, true)
                ? $req['avatarColor']
                : ($existing['avatarColor'] ?? 'emerald');
            $nowIso = gmdate('c');
            $patch = [
                'displayName' => $displayName,
                'bio' => mb_substr(trim((string)($req['bio'] ?? '')), 0, 160, 'UTF-8'),
                'statusNote' => mb_substr(trim((string)($req['statusNote'] ?? '')), 0, 60, 'UTF-8'),
                'avatarColor' => $avatarColor,
                'lastSeenAt' => $nowIso,
                'updatedAt' => $nowIso,
            ];
            $chatSetDoc('chat_profiles', $profileId, $patch, true);
            $merged = array_merge($existing, $patch);
            jsonExit(['ok' => true, 'profile' => phpChatSanitizeProfile($merged, $profileId), 'storageEngine' => $storageEngine]);
        }

        if ($action === 'chat_change_password' && $_SERVER['REQUEST_METHOD'] === 'POST') {
            $claims = phpChatGetUserClaims($pdo, $mysqlConn);
            if (!$claims) jsonExit(['ok' => false, 'error' => 'نشست کاربری معتبر نیست.'], 401);
            $profileId = (string)$claims['profileId'];
            $req = phpChatLoadJsonBody();
            $currentPass = (string)($req['currentPassword'] ?? '');
            $newPass = (string)($req['newPassword'] ?? '');
            if (strlen($newPass) < 6 || strlen($newPass) > 64) {
                jsonExit(['ok' => false, 'error' => 'رمز عبور جدید باید حداقل ۶ کاراکتر باشد.'], 400);
            }
            $cred = $chatGetDoc('chat_credentials', $profileId);
            if (!is_array($cred) || !phpVerifyPasswordPBKDF2($currentPass, (string)($cred['salt'] ?? ''), (string)($cred['passwordHash'] ?? ''))) {
                jsonExit(['ok' => false, 'error' => 'رمز عبور فعلی نادرست است.'], 401);
            }
            $h = phpHashPasswordPBKDF2($newPass);
            $secret = phpGetAuthSecretUniversal($pdo, $mysqlConn);
            $managerEncryptedPassword = phpEncryptCredentialForManager($newPass, $secret);
            $nowIso = gmdate('c');
            $credPatch = [
                'salt' => $h['salt'],
                'passwordHash' => $h['hash'],
                'passwordUpdatedAt' => $nowIso,
            ];
            if ($managerEncryptedPassword !== '') {
                $credPatch['managerEncryptedPassword'] = $managerEncryptedPassword;
            }
            $chatSetDoc('chat_credentials', $profileId, $credPatch, true);
            jsonExit(['ok' => true, 'storageEngine' => $storageEngine]);
        }

        // 3. Super Admin Moderation
        if ($action === 'chat_admin_member_status' && $_SERVER['REQUEST_METHOD'] === 'POST') {
            if (!phpChatGetSuperAdminClaims($pdo, $mysqlConn)) {
                jsonExit(['ok' => false, 'error' => 'فقط مدیر ارشد مجاز به تغییر وضعیت اعضا است.'], 403);
            }
            $req = phpChatLoadJsonBody();
            $profileId = trim((string)($req['profileId'] ?? ''));
            $status = (string)($req['status'] ?? '');
            if ($profileId === '' || !in_array($status, ['active', 'muted', 'suspended'], true)) {
                jsonExit(['ok' => false, 'error' => 'درخواست نامعتبر است.'], 400);
            }
            $existing = $chatGetDoc('chat_profiles', $profileId);
            if (!is_array($existing)) jsonExit(['ok' => false, 'error' => 'عضو یافت نشد.'], 404);
            $nowIso = gmdate('c');
            $chatSetDoc('chat_profiles', $profileId, ['status' => $status, 'updatedAt' => $nowIso], true);
            $existing['status'] = $status;
            $existing['updatedAt'] = $nowIso;
            jsonExit(['ok' => true, 'profile' => phpChatSanitizeProfile($existing, $profileId), 'storageEngine' => $storageEngine]);
        }

        if ($action === 'chat_admin_member_credentials') {
            if (!phpChatGetSuperAdminClaims($pdo, $mysqlConn)) {
                jsonExit(['ok' => false, 'error' => 'فقط مدیر ارشد مجاز به مشاهده رمز اعضای چت است.'], 403);
            }
            $secret = phpGetAuthSecretUniversal($pdo, $mysqlConn);
            $profileRows = $chatListCol('chat_profiles');
            $credRows = $chatListCol('chat_credentials');
            $credMap = [];
            foreach ($credRows as $cRow) {
                $cData = is_array($cRow['data'] ?? null) ? $cRow['data'] : [];
                $cId = !empty($cData['id']) ? (string)$cData['id'] : (string)($cRow['id'] ?? '');
                if ($cId !== '') {
                    $credMap[$cId] = $cData;
                }
            }
            $list = [];
            foreach ($profileRows as $pRow) {
                $pData = is_array($pRow['data'] ?? null) ? $pRow['data'] : [];
                $pId = !empty($pData['id']) ? (string)$pData['id'] : (string)($pRow['id'] ?? '');
                if ($pId === '') continue;
                $cData = isset($credMap[$pId]) ? $credMap[$pId] : [];
                $enc = isset($cData['managerEncryptedPassword']) ? (string)$cData['managerEncryptedPassword'] : '';
                $recovered = $enc !== '' ? phpDecryptCredentialForManager($enc, $secret) : null;
                $item = [
                    'id' => $pId,
                    'username' => (string)($pData['username'] ?? ''),
                    'displayName' => (string)($pData['displayName'] ?? ''),
                    'recoveredPassword' => $recovered,
                ];
                if (!empty($cData['passwordUpdatedAt'])) {
                    $item['passwordUpdatedAt'] = (string)$cData['passwordUpdatedAt'];
                }
                $list[] = $item;
            }
            jsonExit(['ok' => true, 'credentials' => $list, 'storageEngine' => $storageEngine]);
        }

        if ($action === 'chat_admin_reset_password' && $_SERVER['REQUEST_METHOD'] === 'POST') {
            if (!phpChatGetSuperAdminClaims($pdo, $mysqlConn)) {
                jsonExit(['ok' => false, 'error' => 'فقط مدیر ارشد مجاز به بازنشانی رمز اعضا است.'], 403);
            }
            $req = phpChatLoadJsonBody();
            $profileId = trim((string)($req['profileId'] ?? ''));
            $newPass = (string)($req['newPassword'] ?? '');
            if (!preg_match('/^[a-zA-Z0-9_-]{4,80}$/', $profileId)) {
                jsonExit(['ok' => false, 'error' => 'شناسه عضو نامعتبر است.'], 400);
            }
            if (strlen($newPass) < 6 || strlen($newPass) > 64) {
                jsonExit(['ok' => false, 'error' => 'رمز عبور جدید باید بین ۶ تا ۶۴ کاراکتر باشد.'], 400);
            }
            $existing = $chatGetDoc('chat_profiles', $profileId);
            if (!is_array($existing)) jsonExit(['ok' => false, 'error' => 'عضو یافت نشد.'], 404);
            $h = phpHashPasswordPBKDF2($newPass);
            $secret = phpGetAuthSecretUniversal($pdo, $mysqlConn);
            $managerEncryptedPassword = phpEncryptCredentialForManager($newPass, $secret);
            $nowIso = gmdate('c');
            $credPatch = [
                'id' => $profileId,
                'username' => (string)($existing['username'] ?? ''),
                'salt' => $h['salt'],
                'passwordHash' => $h['hash'],
                'passwordUpdatedAt' => $nowIso,
            ];
            if ($managerEncryptedPassword !== '') {
                $credPatch['managerEncryptedPassword'] = $managerEncryptedPassword;
            }
            $chatSetDoc('chat_credentials', $profileId, $credPatch, true);
            jsonExit([
                'ok' => true,
                'recoveredPassword' => $newPass,
                'passwordUpdatedAt' => $nowIso,
                'storageEngine' => $storageEngine,
            ]);
        }

        if ($action === 'chat_admin_delete_room' && $_SERVER['REQUEST_METHOD'] === 'POST') {
            if (!phpChatGetSuperAdminClaims($pdo, $mysqlConn)) {
                jsonExit(['ok' => false, 'error' => 'فقط مدیر ارشد مجاز به حذف گفتگوها است.'], 403);
            }
            $req = phpChatLoadJsonBody();
            $roomId = trim((string)($req['roomId'] ?? ''));
            if ($roomId === '' || strlen($roomId) > 160) {
                jsonExit(['ok' => false, 'error' => 'شناسه گفتگو نامعتبر است.'], 400);
            }
            if ($pdo) {
                $rHash = phpChatRoomHash($roomId);
                mysqlDeleteCollectionByStatusIdx($pdo, 'chat_messages', $rHash);
                mysqlDeleteCollectionByStatusIdx($pdo, 'chat_read_states', $rHash);
            }
            $chatDelDoc('chat_rooms', $roomId);
            jsonExit(['ok' => true, 'storageEngine' => $storageEngine]);
        }

        // 4. Profiles & Rooms Listing (Public profiles sanitized; rooms scoped to caller or Super Admin)
        if ($action === 'chat_profiles') {
            $rows = $chatListCol('chat_profiles');
            $profiles = [];
            foreach ($rows as $row) {
                $p = phpChatSanitizeProfile($row['data'] ?? null, $row['id'] ?? '');
                if ($p) $profiles[] = $p;
            }
            usort($profiles, function($a, $b) {
                return strcmp((string)($a['displayName'] ?? ''), (string)($b['displayName'] ?? ''));
            });
            jsonExit(['ok' => true, 'profiles' => $profiles, 'storageEngine' => $storageEngine]);
        }

        if ($action === 'chat_rooms') {
            $wantAll = !empty($_GET['all']) && $_GET['all'] !== '0';
            $superClaims = phpChatGetSuperAdminClaims($pdo, $mysqlConn);
            $userClaims = phpChatGetUserClaims($pdo, $mysqlConn);
            if ($wantAll) {
                if (!$superClaims) jsonExit(['ok' => false, 'error' => 'دسترسی مدیر ارشد لازم است.'], 403);
            } else {
                if (!$userClaims && !$superClaims) jsonExit(['ok' => false, 'error' => 'نشست کاربری معتبر نیست.'], 401);
            }
            $rows = $chatListCol('chat_rooms');
            $rooms = [];
            $selfId = $userClaims ? (string)$userClaims['profileId'] : '';
            foreach ($rows as $row) {
                $d = is_array($row['data'] ?? null) ? $row['data'] : null;
                if (!$d) continue;
                $d['id'] = !empty($d['id']) ? (string)$d['id'] : (string)$row['id'];
                if ($wantAll || ($selfId !== '' && isset($d['participantIds']) && is_array($d['participantIds']) && in_array($selfId, $d['participantIds'], true))) {
                    $rooms[] = $d;
                }
            }
            usort($rooms, function($a, $b) {
                $ta = (string)($a['lastMessageAt'] ?? ($a['updatedAt'] ?? ($a['createdAt'] ?? '')));
                $tb = (string)($b['lastMessageAt'] ?? ($b['updatedAt'] ?? ($b['createdAt'] ?? '')));
                return strcmp($tb, $ta);
            });
            jsonExit(['ok' => true, 'rooms' => array_slice($rooms, 0, $wantAll ? 150 : 100), 'storageEngine' => $storageEngine]);
        }

        if ($action === 'chat_room_get') {
            $roomId = trim((string)($_GET['roomId'] ?? ''));
            if ($roomId === '' || strlen($roomId) > 160) jsonExit(['ok' => false, 'error' => 'شناسه گفتگو نامعتبر است.'], 400);
            $superClaims = phpChatGetSuperAdminClaims($pdo, $mysqlConn);
            $userClaims = phpChatGetUserClaims($pdo, $mysqlConn);
            if (!$userClaims && !$superClaims) jsonExit(['ok' => false, 'error' => 'نشست کاربری معتبر نیست.'], 401);
            $room = $chatGetDoc('chat_rooms', $roomId);
            if (!is_array($room)) jsonExit(['ok' => true, 'room' => null, 'storageEngine' => $storageEngine]);
            $room['id'] = !empty($room['id']) ? (string)$room['id'] : $roomId;
            if (!$superClaims) {
                $selfId = (string)$userClaims['profileId'];
                if (!isset($room['participantIds']) || !is_array($room['participantIds']) || !in_array($selfId, $room['participantIds'], true)) {
                    jsonExit(['ok' => false, 'error' => 'شما عضو این گفتگو نیستید.'], 403);
                }
            }
            jsonExit(['ok' => true, 'room' => $room, 'storageEngine' => $storageEngine]);
        }

        if ($action === 'chat_messages') {
            $roomId = trim((string)($_GET['roomId'] ?? ''));
            $limitNum = min(150, max(10, isset($_GET['limit']) ? (int)$_GET['limit'] : 40));
            $beforeIso = trim((string)($_GET['before'] ?? ''));
            if ($roomId === '' || strlen($roomId) > 160) jsonExit(['ok' => false, 'error' => 'شناسه گفتگو نامعتبر است.'], 400);
            $superClaims = phpChatGetSuperAdminClaims($pdo, $mysqlConn);
            $userClaims = phpChatGetUserClaims($pdo, $mysqlConn);
            if (!$userClaims && !$superClaims) jsonExit(['ok' => false, 'error' => 'نشست کاربری معتبر نیست.'], 401);

            $room = $chatGetDoc('chat_rooms', $roomId);
            if (!is_array($room)) jsonExit(['ok' => true, 'messages' => [], 'readStates' => new stdClass(), 'hasMore' => false, 'storageEngine' => $storageEngine]);
            if (!$superClaims) {
                $selfId = (string)$userClaims['profileId'];
                if (!isset($room['participantIds']) || !is_array($room['participantIds']) || !in_array($selfId, $room['participantIds'], true)) {
                    jsonExit(['ok' => false, 'error' => 'شما عضو این گفتگو نیستید.'], 403);
                }
            }

            $rHash = phpChatRoomHash($roomId);
            $msgRows = $pdo ? mysqlListCollectionByStatusIdx($pdo, 'chat_messages', $rHash) : [];
            $msgs = [];
            foreach ($msgRows as $row) {
                $d = $row['data'] ?? null;
                if (!is_array($d) || (string)($d['roomId'] ?? '') !== $roomId) continue;
                $d['id'] = !empty($d['id']) ? (string)$d['id'] : (string)$row['id'];
                if ($beforeIso !== '' && strcmp((string)($d['createdAt'] ?? ''), $beforeIso) >= 0) continue;
                $msgs[] = $d;
            }
            usort($msgs, function($a, $b) {
                return strcmp((string)($a['createdAt'] ?? ''), (string)($b['createdAt'] ?? ''));
            });
            $total = count($msgs);
            $hasMore = $total > $limitNum;
            $slice = $hasMore ? array_slice($msgs, $total - $limitNum) : $msgs;

            $rsRows = $pdo ? mysqlListCollectionByStatusIdx($pdo, 'chat_read_states', $rHash) : [];
            $readStates = [];
            foreach ($rsRows as $row) {
                $d = $row['data'] ?? null;
                if (!is_array($d) || (string)($d['roomId'] ?? '') !== $roomId) continue;
                $pid = (string)($d['profileId'] ?? '');
                if ($pid !== '' && !empty($d['lastReadAt'])) {
                    $readStates[$pid] = (string)$d['lastReadAt'];
                }
            }

            jsonExit([
                'ok' => true,
                'messages' => $slice,
                'readStates' => empty($readStates) ? new stdClass() : $readStates,
                'hasMore' => $hasMore,
                'storageEngine' => $storageEngine,
            ]);
        }

        // 5. Room & Message Mutations (Authenticated Chat Member)
        if ($action === 'chat_open_direct' && $_SERVER['REQUEST_METHOD'] === 'POST') {
            $claims = phpChatGetUserClaims($pdo, $mysqlConn);
            if (!$claims) jsonExit(['ok' => false, 'error' => 'نشست کاربری معتبر نیست.'], 401);
            $selfId = (string)$claims['profileId'];
            $req = phpChatLoadJsonBody();
            $otherId = trim((string)($req['otherProfileId'] ?? ''));
            if ($otherId === '' || $otherId === $selfId) jsonExit(['ok' => false, 'error' => 'مخاطب نامعتبر است.'], 400);

            $settings = phpChatNormalizeSettings($chatGetDoc('app_settings', 'chat_settings'));
            if (!$settings['enabled'] || !$settings['allowDirectChats']) {
                jsonExit(['ok' => false, 'error' => 'گفتگوهای خصوصی موقتاً غیرفعال است.'], 403);
            }
            $me = $chatGetDoc('chat_profiles', $selfId);
            $other = $chatGetDoc('chat_profiles', $otherId);
            if (!is_array($me) || !is_array($other)) jsonExit(['ok' => false, 'error' => 'کاربر مورد نظر یافت نشد.'], 404);
            if (($me['status'] ?? '') === 'suspended') jsonExit(['ok' => false, 'error' => 'حساب کاربری مسدود است.'], 403);

            $ids = [$selfId, $otherId];
            sort($ids);
            $directKey = 'dm_' . $ids[0] . '_' . $ids[1];
            $rooms = $chatListCol('chat_rooms');
            foreach ($rooms as $row) {
                $d = $row['data'] ?? null;
                if (is_array($d) && (string)($d['directKey'] ?? '') === $directKey) {
                    $d['id'] = !empty($d['id']) ? (string)$d['id'] : (string)$row['id'];
                    jsonExit(['ok' => true, 'room' => $d, 'storageEngine' => $storageEngine]);
                }
            }

            $nowIso = gmdate('c');
            $roomId = strlen($directKey) <= 115 ? $directKey : phpChatGenId('dm');
            $room = [
                'id' => $roomId,
                'type' => 'direct',
                'title' => mb_substr((string)($other['displayName'] ?? ''), 0, 100, 'UTF-8'),
                'creatorId' => $selfId,
                'participantIds' => [$selfId, $otherId],
                'participantNames' => [
                    $selfId => mb_substr((string)($me['displayName'] ?? ''), 0, 80, 'UTF-8'),
                    $otherId => mb_substr((string)($other['displayName'] ?? ''), 0, 80, 'UTF-8'),
                ],
                'adminIds' => [$selfId, $otherId],
                'directKey' => $directKey,
                'memberCount' => 2,
                'isArchived' => false,
                'createdAt' => $nowIso,
                'updatedAt' => $nowIso,
            ];
            $chatSetDoc('chat_rooms', $roomId, $room, false);
            jsonExit(['ok' => true, 'room' => $room, 'storageEngine' => $storageEngine]);
        }

        if ($action === 'chat_create_group' && $_SERVER['REQUEST_METHOD'] === 'POST') {
            $claims = phpChatGetUserClaims($pdo, $mysqlConn);
            if (!$claims) jsonExit(['ok' => false, 'error' => 'نشست کاربری معتبر نیست.'], 401);
            $selfId = (string)$claims['profileId'];
            $settings = phpChatNormalizeSettings($chatGetDoc('app_settings', 'chat_settings'));
            if (!$settings['enabled'] || !$settings['allowGroupCreation']) {
                jsonExit(['ok' => false, 'error' => 'ایجاد گروه جدید توسط مدیر ارشد غیرفعال است.'], 403);
            }
            $me = $chatGetDoc('chat_profiles', $selfId);
            if (!is_array($me) || ($me['status'] ?? '') === 'suspended') {
                jsonExit(['ok' => false, 'error' => 'دسترسی شما به چت محدود شده است.'], 403);
            }
            $req = phpChatLoadJsonBody();
            $title = mb_substr(trim((string)($req['title'] ?? '')), 0, 100, 'UTF-8');
            $desc = mb_substr(trim((string)($req['description'] ?? '')), 0, 300, 'UTF-8');
            if (mb_strlen($title, 'UTF-8') < 2) {
                jsonExit(['ok' => false, 'error' => 'نام گروه باید حداقل ۲ حرف باشد.'], 400);
            }
            $maxAllowed = min(50, max(2, (int)$settings['maxGroupMembers']));
            $memberIds = isset($req['memberIds']) && is_array($req['memberIds']) ? $req['memberIds'] : [];
            $participants = [$selfId => mb_substr((string)($me['displayName'] ?? ''), 0, 80, 'UTF-8')];
            foreach ($memberIds as $mid) {
                if (count($participants) >= $maxAllowed) break;
                $mIdStr = trim((string)$mid);
                if ($mIdStr === '' || isset($participants[$mIdStr])) continue;
                $mp = $chatGetDoc('chat_profiles', $mIdStr);
                if (is_array($mp)) {
                    $participants[$mIdStr] = mb_substr((string)($mp['displayName'] ?? ''), 0, 80, 'UTF-8');
                }
            }
            $participantIds = array_keys($participants);
            $nowIso = phpChatNowIso();
            $roomId = phpChatGenId('grp');
            $welcomeText = 'گروه «' . $title . '» توسط ' . (string)($me['displayName'] ?? '') . ' ایجاد شد.';
            $room = [
                'id' => $roomId,
                'type' => 'group',
                'title' => $title,
                'creatorId' => $selfId,
                'participantIds' => $participantIds,
                'participantNames' => $participants,
                'adminIds' => [$selfId],
                'memberCount' => count($participantIds),
                'isArchived' => false,
                'lastMessageText' => phpChatTruncate($welcomeText, 120),
                'lastMessageSenderName' => mb_substr((string)($me['displayName'] ?? ''), 0, 80, 'UTF-8'),
                'lastMessageSenderId' => $selfId,
                'lastMessageAt' => $nowIso,
                'createdAt' => $nowIso,
                'updatedAt' => $nowIso,
            ];
            if ($desc !== '') $room['description'] = $desc;
            $welcomeId = phpChatGenId('sys');
            $welcomeMsg = [
                'id' => $welcomeId,
                'roomId' => $roomId,
                'senderId' => $selfId,
                'senderName' => mb_substr((string)($me['displayName'] ?? ''), 0, 80, 'UTF-8'),
                'text' => $welcomeText,
                'type' => 'system',
                'createdAt' => $nowIso,
            ];
            $chatSetDoc('chat_rooms', $roomId, $room, false);
            $chatSetDoc('chat_messages', $welcomeId, $welcomeMsg, false);
            jsonExit(['ok' => true, 'room' => $room, 'storageEngine' => $storageEngine]);
        }

        if ($action === 'chat_upload' && $_SERVER['REQUEST_METHOD'] === 'POST') {
            $claims = phpChatGetUserClaims($pdo, $mysqlConn);
            if (!$claims) jsonExit(['ok' => false, 'error' => 'نشست کاربری معتبر نیست.'], 401);
            $selfId = (string)$claims['profileId'];
            $settings = phpChatNormalizeSettings($chatGetDoc('app_settings', 'chat_settings'));
            if (!$settings['enabled']) jsonExit(['ok' => false, 'error' => 'سرویس چت موقتاً غیرفعال است.'], 403);
            if (!empty($settings['readOnlyMode'])) jsonExit(['ok' => false, 'error' => 'چت در حالت فقط‌خواندنی است.'], 403);
            $me = $chatGetDoc('chat_profiles', $selfId);
            if (!is_array($me) || ($me['status'] ?? '') === 'suspended' || ($me['status'] ?? '') === 'muted') {
                jsonExit(['ok' => false, 'error' => 'امکان ارسال فایل برای حساب شما محدود شده است.'], 403);
            }

            $roomId = isset($_GET['roomId']) ? trim((string)$_GET['roomId']) : trim((string)($_POST['roomId'] ?? ''));
            if ($roomId === '') jsonExit(['ok' => false, 'error' => 'شناسه گفتگو الزامی است.'], 400);
            $room = $chatGetDoc('chat_rooms', $roomId);
            if (!is_array($room) || !isset($room['participantIds']) || !is_array($room['participantIds']) || !in_array($selfId, $room['participantIds'], true)) {
                jsonExit(['ok' => false, 'error' => 'شما عضو این گفتگو نیستید.'], 403);
            }

            $allowedExts = [
                'jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp', 'gif' => 'image/gif',
                'mp4' => 'video/mp4', 'm4v' => 'video/mp4', 'mov' => 'video/quicktime', 'webm' => 'video/webm',
                'mp3' => 'audio/mpeg', 'm4a' => 'audio/mp4', 'ogg' => 'audio/ogg', 'oga' => 'audio/ogg', 'wav' => 'audio/wav', 'aac' => 'audio/aac', 'opus' => 'audio/opus',
                'pdf' => 'application/pdf', 'doc' => 'application/msword', 'docx' => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                'xls' => 'application/vnd.ms-excel', 'xlsx' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                'ppt' => 'application/vnd.ms-powerpoint', 'pptx' => 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
                'txt' => 'text/plain', 'zip' => 'application/zip', 'rar' => 'application/x-rar-compressed',
                'bin' => 'application/octet-stream', 'enc' => 'application/octet-stream',
            ];

            $origName = '';
            $rawMime = '';
            $fileBytes = '';
            if (!empty($_FILES['file']) && is_uploaded_file($_FILES['file']['tmp_name'])) {
                $origName = basename((string)($_FILES['file']['name'] ?? 'file'));
                $rawMime = strtolower(trim((string)($_FILES['file']['type'] ?? '')));
                $fileSizeTmp = (int)($_FILES['file']['size'] ?? 0);
                if ($fileSizeTmp <= 0 || $fileSizeTmp > 35 * 1024 * 1024) {
                    jsonExit(['ok' => false, 'error' => 'حجم فایل نامعتبر یا بیشتر از حد مجاز (۳۵ مگابایت) است.'], 400);
                }
                $fileBytes = (string)file_get_contents($_FILES['file']['tmp_name']);
            } else {
                $origName = basename(isset($_GET['name']) ? (string)$_GET['name'] : 'file');
                $rawMime = strtolower(trim(isset($_GET['mime']) ? (string)$_GET['mime'] : ''));
                $fileBytes = (string)file_get_contents('php://input');
            }

            if ($fileBytes === '' || strlen($fileBytes) > 35 * 1024 * 1024) {
                jsonExit(['ok' => false, 'error' => 'فایل خالی یا حجیم‌تر از حد مجاز (۳۵ مگابایت) است.'], 400);
            }

            $ext = strtolower((string)pathinfo($origName, PATHINFO_EXTENSION));
            if ($ext === '' || !isset($allowedExts[$ext])) {
                if (strpos($rawMime, 'image/jpeg') === 0) $ext = 'jpg';
                elseif (strpos($rawMime, 'image/png') === 0) $ext = 'png';
                elseif (strpos($rawMime, 'image/webp') === 0) $ext = 'webp';
                elseif (strpos($rawMime, 'image/gif') === 0) $ext = 'gif';
                elseif (strpos($rawMime, 'audio/webm') === 0 || strpos($rawMime, 'video/webm') === 0) $ext = 'webm';
                elseif (strpos($rawMime, 'audio/ogg') === 0) $ext = 'ogg';
                elseif (strpos($rawMime, 'audio/mpeg') === 0) $ext = 'mp3';
                elseif (strpos($rawMime, 'audio/mp4') === 0) $ext = 'm4a';
                elseif (strpos($rawMime, 'audio/wav') === 0) $ext = 'wav';
                elseif (strpos($rawMime, 'video/mp4') === 0) $ext = 'mp4';
                elseif (strpos($rawMime, 'video/quicktime') === 0) $ext = 'mov';
                elseif (strpos($rawMime, 'application/pdf') === 0) $ext = 'pdf';
                elseif (strpos($rawMime, 'application/octet-stream') === 0) $ext = 'bin';
            }
            if ($ext === '' || !isset($allowedExts[$ext])) {
                jsonExit(['ok' => false, 'error' => 'فرمت فایل مجاز نیست.'], 400);
            }

            $safeMime = $allowedExts[$ext];
            if ($ext === 'webm' && strpos($rawMime, 'audio/') === 0) {
                $safeMime = 'audio/webm';
            }
            $chatDir = dirname(__DIR__) . '/uploads/chat';
            if (!is_dir($chatDir)) {
                @mkdir($chatDir, 0755, true);
            }
            $htPath = $chatDir . '/.htaccess';
            if (!file_exists($htPath)) {
                @file_put_contents($htPath, "Options -ExecCGI -Indexes\n<IfModule mod_php7.c>\nphp_flag engine off\n</IfModule>\n<IfModule mod_php.c>\nphp_flag engine off\n</IfModule>\nAddType text/plain .php .phtml .php5 .phar .html .htm .svg .js\n");
            }
            $fileId = phpChatGenId('cm');
            $storedName = $fileId . '.' . $ext;
            $destPath = $chatDir . '/' . $storedName;
            if (@file_put_contents($destPath, $fileBytes) === false) {
                jsonExit(['ok' => false, 'error' => 'ذخیره فایل روی هاست انجام نشد.'], 500);
            }

            $safeOrigName = mb_substr(preg_replace('/[^\p{L}\p{N}._\- ]/u', '_', $origName), 0, 120, 'UTF-8');
            jsonExit([
                'ok' => true,
                'url' => '/uploads/chat/' . $storedName,
                'mimeType' => $safeMime,
                'fileName' => $safeOrigName !== '' ? $safeOrigName : $storedName,
                'fileSize' => strlen($fileBytes),
                'storageEngine' => $storageEngine,
            ]);
        }

        if ($action === 'chat_send_message' && $_SERVER['REQUEST_METHOD'] === 'POST') {
            $claims = phpChatGetUserClaims($pdo, $mysqlConn);
            if (!$claims) jsonExit(['ok' => false, 'error' => 'نشست کاربری معتبر نیست.'], 401);
            $selfId = (string)$claims['profileId'];
            $settings = phpChatNormalizeSettings($chatGetDoc('app_settings', 'chat_settings'));
            if (!$settings['enabled']) jsonExit(['ok' => false, 'error' => 'سرویس چت موقتاً غیرفعال است.'], 403);
            if (!empty($settings['readOnlyMode'])) jsonExit(['ok' => false, 'error' => 'چت در حالت فقط‌خواندنی است.'], 403);
            $me = $chatGetDoc('chat_profiles', $selfId);
            if (!is_array($me) || ($me['status'] ?? '') === 'suspended' || ($me['status'] ?? '') === 'muted') {
                jsonExit(['ok' => false, 'error' => 'امکان ارسال پیام برای حساب شما محدود شده است.'], 403);
            }

            $req = phpChatLoadJsonBody();
            $roomId = trim((string)($req['roomId'] ?? ''));
            $rawTextIn = trim((string)($req['text'] ?? ''));
            $isEncryptedMsg = phpChatIsE2eeCiphertext($rawTextIn) || !empty($req['isEncrypted']);
            $maxLen = $isEncryptedMsg ? 8000 : min(2000, max(100, (int)$settings['maxMessageLength']));
            $allowedTypes = ['text', 'image', 'video', 'audio', 'file', 'location', 'contact'];
            $msgType = isset($req['type']) && in_array((string)$req['type'], $allowedTypes, true) ? (string)$req['type'] : 'text';
            $cleanText = mb_substr($rawTextIn, 0, $maxLen, 'UTF-8');

            $attachment = null;
            if ($msgType !== 'text' && isset($req['attachment']) && is_array($req['attachment'])) {
                $rawAtt = $req['attachment'];
                $cleanAtt = [];
                if (isset($rawAtt['url']) && is_string($rawAtt['url'])) {
                    $u = trim($rawAtt['url']);
                    if ($u !== '' && preg_match('/^(https?:\/\/|\/uploads\/chat\/|\/api\/chat\/media\/|data:(image\/(jpeg|png|webp|gif)|audio\/|video\/(mp4|webm|quicktime)))/i', $u)) {
                        $cleanAtt['url'] = substr($u, 0, 2000);
                    }
                }
                if (!empty($rawAtt['mimeType'])) $cleanAtt['mimeType'] = substr((string)$rawAtt['mimeType'], 0, 100);
                if (!empty($rawAtt['fileName'])) $cleanAtt['fileName'] = mb_substr((string)$rawAtt['fileName'], 0, 120, 'UTF-8');
                if (isset($rawAtt['fileSize']) && is_numeric($rawAtt['fileSize'])) $cleanAtt['fileSize'] = max(0, (int)$rawAtt['fileSize']);
                if (isset($rawAtt['durationSec']) && is_numeric($rawAtt['durationSec'])) $cleanAtt['durationSec'] = max(0, min(3600, round((float)$rawAtt['durationSec'], 1)));
                if (isset($rawAtt['latitude']) && is_numeric($rawAtt['latitude'])) $cleanAtt['latitude'] = max(-90, min(90, (float)$rawAtt['latitude']));
                if (isset($rawAtt['longitude']) && is_numeric($rawAtt['longitude'])) $cleanAtt['longitude'] = max(-180, min(180, (float)$rawAtt['longitude']));
                if (!empty($rawAtt['locationLabel'])) $cleanAtt['locationLabel'] = mb_substr(trim((string)$rawAtt['locationLabel']), 0, 160, 'UTF-8');
                if (!empty($rawAtt['contactName'])) $cleanAtt['contactName'] = mb_substr(trim((string)$rawAtt['contactName']), 0, 100, 'UTF-8');
                if (!empty($rawAtt['contactPhone'])) $cleanAtt['contactPhone'] = substr(trim((string)$rawAtt['contactPhone']), 0, 40);
                if (!empty($rawAtt['contactNote'])) $cleanAtt['contactNote'] = mb_substr(trim((string)$rawAtt['contactNote']), 0, 120, 'UTF-8');
                if (!empty($cleanAtt)) {
                    $attachment = $cleanAtt;
                }
            }

            if ($roomId === '' || ($msgType === 'text' && $cleanText === '') || ($msgType !== 'text' && !$attachment)) {
                jsonExit(['ok' => false, 'error' => 'متن یا پیوست پیام نامعتبر است.'], 400);
            }
            $room = $chatGetDoc('chat_rooms', $roomId);
            if (!is_array($room) || !isset($room['participantIds']) || !is_array($room['participantIds']) || !in_array($selfId, $room['participantIds'], true)) {
                jsonExit(['ok' => false, 'error' => 'شما عضو این گفتگو نیستید.'], 403);
            }

            if ($isEncryptedMsg) {
                $previewText = '🔒 پیام رمزگذاری‌شده';
            } else {
                $previewText = $cleanText;
                if ($previewText === '') {
                    if ($msgType === 'image') $previewText = '📷 تصویر';
                    elseif ($msgType === 'video') $previewText = '🎬 ویدیو';
                    elseif ($msgType === 'audio') $previewText = '🎤 پیام صوتی';
                    elseif ($msgType === 'file') $previewText = '📎 ' . ($attachment['fileName'] ?? 'فایل');
                    elseif ($msgType === 'location') $previewText = '📍 موقعیت جغرافیایی';
                    elseif ($msgType === 'contact') $previewText = '👤 مخاطب: ' . ($attachment['contactName'] ?? '');
                }
            }

            $nowIso = phpChatNowIso();
            $msgId = phpChatGenId('msg');
            $msg = [
                'id' => $msgId,
                'roomId' => $roomId,
                'senderId' => $selfId,
                'senderName' => mb_substr((string)($me['displayName'] ?? ''), 0, 80, 'UTF-8'),
                'text' => $cleanText,
                'type' => $msgType,
                'isDeleted' => false,
                'isEncrypted' => $isEncryptedMsg,
                'createdAt' => $nowIso,
            ];
            if ($attachment !== null) $msg['attachment'] = $attachment;
            if (!empty($me['linkedMemberId'])) $msg['senderMemberId'] = substr((string)$me['linkedMemberId'], 0, 80);
            if (!empty($settings['allowReplies']) && isset($req['replyTo']) && is_array($req['replyTo']) && !empty($req['replyTo']['id'])) {
                $msg['replyToId'] = substr((string)$req['replyTo']['id'], 0, 80);
                $msg['replyToText'] = $isEncryptedMsg ? '🔒 پیام رمزگذاری‌شده' : phpChatTruncate((string)($req['replyTo']['text'] ?? ''), 120);
                $msg['replyToSenderName'] = mb_substr((string)($req['replyTo']['senderName'] ?? ''), 0, 80, 'UTF-8');
            }

            $chatSetDoc('chat_messages', $msgId, $msg, false);
            $chatSetDoc('chat_rooms', $roomId, [
                'lastMessageText' => phpChatTruncate($previewText, 120),
                'lastMessageSenderName' => $msg['senderName'],
                'lastMessageSenderId' => $selfId,
                'lastMessageAt' => $nowIso,
                'updatedAt' => $nowIso,
            ], true);
            $chatSetDoc('chat_read_states', phpChatReadStateDocId($roomId, $selfId), [
                'profileId' => $selfId,
                'roomId' => $roomId,
                'lastReadAt' => $nowIso,
            ], false);

            // Dispatch real Web Push notifications to recipients (wakes closed Android & iPhone PWAs)
            $pushSupport = wpCheckServerSupport();
            if ($pushSupport['supported']) {
                $vapid = phpChatGetOrCreateVapidKeys($chatGetDoc, $chatSetDoc);
                if (is_array($vapid)) {
                    $participantIds = isset($room['participantIds']) && is_array($room['participantIds']) ? $room['participantIds'] : [];
                    $recipients = [];
                    foreach ($participantIds as $pid) {
                        $pidStr = (string)$pid;
                        if ($pidStr !== '' && $pidStr !== $selfId) {
                            $recipients[$pidStr] = true;
                        }
                    }
                    if (!empty($recipients)) {
                        $allSubs = $chatListCol('chat_push_subscriptions');
                        $targetSubs = [];
                        foreach ($allSubs as $row) {
                            $sd = is_array($row['data'] ?? null) ? $row['data'] : null;
                            if (!$sd || empty($sd['profileId']) || empty($sd['endpoint'])) continue;
                            $subPid = (string)$sd['profileId'];
                            if (!isset($recipients[$subPid])) continue;
                            if (isset($sd['enabled']) && $sd['enabled'] === false) continue;
                            if (isset($sd['mutedRoomIds']) && is_array($sd['mutedRoomIds']) && in_array($roomId, $sd['mutedRoomIds'], true)) {
                                continue;
                            }
                            $sd['id'] = !empty($sd['id']) ? (string)$sd['id'] : (string)($row['id'] ?? '');
                            $targetSubs[] = $sd;
                            if (count($targetSubs) >= 25) break;
                        }
                        if (!empty($targetSubs)) {
                            $allRoomsForBadge = $chatListCol('chat_rooms');
                            $allReadRows = $chatListCol('chat_read_states');
                            $readStatesByKey = [];
                            foreach ($allReadRows as $rr) {
                                $rd = is_array($rr['data'] ?? null) ? $rr['data'] : null;
                                if (!$rd) continue;
                                $rk = (string)($rr['id'] ?? '');
                                if ($rk !== '') {
                                    $readStatesByKey[$rk] = (string)($rd['lastReadAt'] ?? '');
                                }
                            }
                            $unreadCache = [];
                            $isGroup = (($room['type'] ?? '') === 'group');
                            $roomTitle = trim((string)($room['title'] ?? ''));
                            $senderLabel = $isGroup && $roomTitle !== ''
                                ? ($roomTitle . ' • ' . $msg['senderName'])
                                : ('پیام جدید از ' . $msg['senderName']);
                            $bodyPreview = phpChatTruncate($previewText, 120);
                            $subject = wpGetDefaultSubject();

                            foreach ($targetSubs as $sd) {
                                $subPid = (string)$sd['profileId'];
                                if (!isset($unreadCache[$subPid])) {
                                    $unreadCache[$subPid] = phpChatComputeRecipientUnreadCount($subPid, $allRoomsForBadge, $readStatesByKey);
                                }
                                $unreadNum = $unreadCache[$subPid];
                                $showPrev = !isset($sd['showPreview']) || $sd['showPreview'] !== false;
                                $payload = [
                                    'title' => $unreadNum > 1 ? ($senderLabel . ' (' . $unreadNum . ')') : $senderLabel,
                                    'body' => $showPrev ? $bodyPreview : ($unreadNum > 1 ? ($unreadNum . ' پیام جدید در چت خانواده دارید') : 'یک پیام جدید در چت خانواده دارید'),
                                    'url' => '/?chat=true',
                                    'tag' => 'seddiqi-family-chat-' . $roomId,
                                    'unreadCount' => $unreadNum,
                                ];
                                $sendRes = wpSendWebPush($sd, $payload, $vapid, $subject, 5, 86400, 'high');
                                if (!empty($sendRes['gone']) && !empty($sd['id'])) {
                                    $chatDelDoc('chat_push_subscriptions', $sd['id']);
                                }
                            }
                        }
                    }
                }
            }

            jsonExit(['ok' => true, 'message' => $msg, 'storageEngine' => $storageEngine]);
        }

        if ($action === 'chat_push_vapid_key') {
            $support = wpCheckServerSupport();
            if (!$support['supported']) {
                jsonExit([
                    'ok' => true,
                    'pushSupported' => false,
                    'publicKey' => '',
                    'missing' => $support['missing'],
                    'storageEngine' => $storageEngine,
                ]);
            }
            $vapid = phpChatGetOrCreateVapidKeys($chatGetDoc, $chatSetDoc);
            if (!is_array($vapid) || empty($vapid['publicKey'])) {
                jsonExit([
                    'ok' => true,
                    'pushSupported' => false,
                    'publicKey' => '',
                    'error' => 'کلید رمزنگاری اعلان روی سرور ساخته نشد.',
                    'storageEngine' => $storageEngine,
                ]);
            }
            jsonExit([
                'ok' => true,
                'pushSupported' => true,
                'publicKey' => (string)$vapid['publicKey'],
                'storageEngine' => $storageEngine,
            ]);
        }

        if ($action === 'chat_push_subscribe' && $_SERVER['REQUEST_METHOD'] === 'POST') {
            $claims = phpChatGetUserClaims($pdo, $mysqlConn);
            if (!$claims) jsonExit(['ok' => false, 'error' => 'نشست کاربری معتبر نیست.'], 401);
            $selfId = (string)$claims['profileId'];
            $req = phpChatLoadJsonBody();
            $endpoint = trim((string)($req['endpoint'] ?? ''));
            $p256dh = trim((string)($req['p256dh'] ?? ''));
            $authKey = trim((string)($req['auth'] ?? ''));
            if ($endpoint === '' || stripos($endpoint, 'https://') !== 0 || strlen($endpoint) > 2000) {
                jsonExit(['ok' => false, 'error' => 'آدرس پوش معتبر نیست.'], 400);
            }
            if ($p256dh === '' || $authKey === '') {
                jsonExit(['ok' => false, 'error' => 'کلیدهای اشتراک پوش ناقص است.'], 400);
            }
            $mutedRaw = isset($req['mutedRoomIds']) && is_array($req['mutedRoomIds']) ? $req['mutedRoomIds'] : [];
            $mutedRoomIds = [];
            foreach (array_slice($mutedRaw, 0, 200) as $mid) {
                $ms = trim((string)$mid);
                if ($ms !== '' && strlen($ms) <= 160) $mutedRoomIds[] = $ms;
            }
            $subId = phpChatPushSubId($endpoint);
            $doc = [
                'id' => $subId,
                'profileId' => $selfId,
                'endpoint' => $endpoint,
                'p256dh' => $p256dh,
                'auth' => $authKey,
                'enabled' => !isset($req['enabled']) || $req['enabled'] !== false,
                'showPreview' => !isset($req['showPreview']) || $req['showPreview'] !== false,
                'mutedRoomIds' => $mutedRoomIds,
                'userAgent' => substr((string)($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 240),
                'updatedAt' => phpChatNowIso(),
            ];
            $chatSetDoc('chat_push_subscriptions', $subId, $doc, false);
            jsonExit(['ok' => true, 'id' => $subId, 'storageEngine' => $storageEngine]);
        }

        if ($action === 'chat_push_unsubscribe' && $_SERVER['REQUEST_METHOD'] === 'POST') {
            $claims = phpChatGetUserClaims($pdo, $mysqlConn);
            if (!$claims) jsonExit(['ok' => false, 'error' => 'نشست کاربری معتبر نیست.'], 401);
            $selfId = (string)$claims['profileId'];
            $req = phpChatLoadJsonBody();
            $endpoint = trim((string)($req['endpoint'] ?? ''));
            if ($endpoint !== '') {
                $subId = phpChatPushSubId($endpoint);
                $existing = $chatGetDoc('chat_push_subscriptions', $subId);
                if (is_array($existing) && (string)($existing['profileId'] ?? '') === $selfId) {
                    $chatDelDoc('chat_push_subscriptions', $subId);
                }
            }
            jsonExit(['ok' => true, 'storageEngine' => $storageEngine]);
        }

        if ($action === 'chat_push_test' && $_SERVER['REQUEST_METHOD'] === 'POST') {
            $claims = phpChatGetUserClaims($pdo, $mysqlConn);
            if (!$claims) jsonExit(['ok' => false, 'error' => 'نشست کاربری معتبر نیست.'], 401);
            $selfId = (string)$claims['profileId'];
            $support = wpCheckServerSupport();
            if (!$support['supported']) {
                jsonExit([
                    'ok' => false,
                    'error' => 'هاست فاقد افزونه PHP لازم (' . implode(', ', $support['missing']) . ') برای ارسال پوش است.',
                    'missing' => $support['missing'],
                    'storageEngine' => $storageEngine,
                ]);
            }
            $vapid = phpChatGetOrCreateVapidKeys($chatGetDoc, $chatSetDoc);
            if (!is_array($vapid)) {
                jsonExit(['ok' => false, 'error' => 'تولید کلید پوش روی سرور ناموفق بود.', 'storageEngine' => $storageEngine]);
            }
            $req = phpChatLoadJsonBody();
            $onlyEndpoint = trim((string)($req['endpoint'] ?? ''));
            $allSubs = $chatListCol('chat_push_subscriptions');
            $targets = [];
            foreach ($allSubs as $row) {
                $sd = is_array($row['data'] ?? null) ? $row['data'] : null;
                if (!$sd || (string)($sd['profileId'] ?? '') !== $selfId) continue;
                if ($onlyEndpoint !== '' && (string)($sd['endpoint'] ?? '') !== $onlyEndpoint) continue;
                $sd['id'] = !empty($sd['id']) ? (string)$sd['id'] : (string)($row['id'] ?? '');
                $targets[] = $sd;
            }
            if (empty($targets)) {
                jsonExit([
                    'ok' => false,
                    'sent' => 0,
                    'failed' => 0,
                    'error' => 'این دستگاه هنوز در سرویس پوش ثبت نشده است.',
                    'storageEngine' => $storageEngine,
                ]);
            }
            $sent = 0;
            $failed = 0;
            $lastErr = '';
            $subject = wpGetDefaultSubject();
            $payload = [
                'title' => 'تست اعلان واقعی چت خانواده',
                'body' => 'سرویس پوش سرور با موفقیت روی این دستگاه فعال است.',
                'url' => '/?chat=true',
                'tag' => 'seddiqi-family-chat-test',
                'unreadCount' => 1,
            ];
            foreach ($targets as $sd) {
                $r = wpSendWebPush($sd, $payload, $vapid, $subject, 6);
                if (!empty($r['ok'])) {
                    $sent++;
                } else {
                    $failed++;
                    $lastErr = (string)($r['error'] ?? '');
                    if (!empty($r['gone']) && !empty($sd['id'])) {
                        $chatDelDoc('chat_push_subscriptions', $sd['id']);
                    }
                }
            }
            jsonExit([
                'ok' => $sent > 0,
                'sent' => $sent,
                'failed' => $failed,
                'total' => count($targets),
                'error' => $sent > 0 ? '' : $lastErr,
                'storageEngine' => $storageEngine,
            ]);
        }

        // ====================================================================
        // End-to-End Encryption (E2EE) Public Keys, Envelopes & Zero-Knowledge Backup
        // ====================================================================
        if ($action === 'chat_e2ee_publish_key' && $_SERVER['REQUEST_METHOD'] === 'POST') {
            $claims = phpChatGetUserClaims($pdo, $mysqlConn);
            if (!$claims) jsonExit(['ok' => false, 'error' => 'نشست کاربری معتبر نیست.'], 401);
            $selfId = (string)$claims['profileId'];
            $req = phpChatLoadJsonBody();
            $pubKey = trim((string)($req['publicKey'] ?? ''));
            $fingerprint = mb_substr(trim((string)($req['fingerprint'] ?? '')), 0, 60, 'UTF-8');
            if ($pubKey === '' || strlen($pubKey) > 600) {
                jsonExit(['ok' => false, 'error' => 'کلید عمومی نامعتبر است.'], 400);
            }
            $decoded = json_decode($pubKey, true);
            if (!is_array($decoded) || ($decoded['kty'] ?? '') !== 'EC' || ($decoded['crv'] ?? '') !== 'P-256' || empty($decoded['x']) || empty($decoded['y'])) {
                jsonExit(['ok' => false, 'error' => 'ساختار کلید عمومی معتبر نیست.'], 400);
            }
            $nowIso = phpChatNowIso();
            $chatSetDoc('chat_profiles', $selfId, [
                'e2eePublicKey' => $pubKey,
                'e2eeFingerprint' => $fingerprint,
                'e2eeUpdatedAt' => $nowIso,
                'updatedAt' => $nowIso,
            ], true);
            jsonExit(['ok' => true, 'e2eePublicKey' => $pubKey, 'e2eeFingerprint' => $fingerprint, 'storageEngine' => $storageEngine]);
        }

        if ($action === 'chat_e2ee_backup_save' && $_SERVER['REQUEST_METHOD'] === 'POST') {
            $claims = phpChatGetUserClaims($pdo, $mysqlConn);
            if (!$claims) jsonExit(['ok' => false, 'error' => 'نشست کاربری معتبر نیست.'], 401);
            $selfId = (string)$claims['profileId'];
            $req = phpChatLoadJsonBody();
            $backup = isset($req['backup']) && is_array($req['backup']) ? $req['backup'] : null;
            if (!$backup || empty($backup['salt']) || empty($backup['iv']) || empty($backup['ct'])) {
                jsonExit(['ok' => false, 'error' => 'داده پشتیبان رمزگذاری‌شده ناقص است.'], 400);
            }
            $cleanBackup = [
                'v' => 1,
                'salt' => substr((string)$backup['salt'], 0, 128),
                'iv' => substr((string)$backup['iv'], 0, 128),
                'ct' => substr((string)$backup['ct'], 0, 4000),
                'fingerprint' => substr((string)($backup['fingerprint'] ?? ''), 0, 60),
                'updatedAt' => phpChatNowIso(),
            ];
            $chatSetDoc('chat_e2ee_backups', $selfId, $cleanBackup, false);
            jsonExit(['ok' => true, 'backup' => $cleanBackup, 'storageEngine' => $storageEngine]);
        }

        if ($action === 'chat_e2ee_backup_get') {
            $claims = phpChatGetUserClaims($pdo, $mysqlConn);
            if (!$claims) jsonExit(['ok' => false, 'error' => 'نشست کاربری معتبر نیست.'], 401);
            $selfId = (string)$claims['profileId'];
            $backup = $chatGetDoc('chat_e2ee_backups', $selfId);
            jsonExit(['ok' => true, 'backup' => is_array($backup) ? $backup : null, 'storageEngine' => $storageEngine]);
        }

        if ($action === 'chat_e2ee_room_envelopes' && $_SERVER['REQUEST_METHOD'] === 'POST') {
            $claims = phpChatGetUserClaims($pdo, $mysqlConn);
            if (!$claims) jsonExit(['ok' => false, 'error' => 'نشست کاربری معتبر نیست.'], 401);
            $selfId = (string)$claims['profileId'];
            $req = phpChatLoadJsonBody();
            $roomId = trim((string)($req['roomId'] ?? ''));
            $envelopes = isset($req['envelopes']) && is_array($req['envelopes']) ? $req['envelopes'] : [];
            if ($roomId === '' || empty($envelopes)) {
                jsonExit(['ok' => false, 'error' => 'اطلاعات کلید گروه ناقص است.'], 400);
            }
            $room = $chatGetDoc('chat_rooms', $roomId);
            if (!is_array($room) || !isset($room['participantIds']) || !is_array($room['participantIds']) || !in_array($selfId, $room['participantIds'], true)) {
                jsonExit(['ok' => false, 'error' => 'شما عضو این گفتگو نیستید.'], 403);
            }
            $existingEnv = isset($room['e2eeEnvelopes']) && is_array($room['e2eeEnvelopes']) ? $room['e2eeEnvelopes'] : [];
            $changed = false;
            foreach ($envelopes as $memberId => $env) {
                $mId = (string)$memberId;
                if (!in_array($mId, $room['participantIds'], true)) continue;
                if (!is_array($env) || empty($env['senderPubKey']) || empty($env['iv']) || empty($env['ct'])) continue;
                $existingEnv[$mId] = [
                    'senderId' => $selfId,
                    'senderPubKey' => substr((string)$env['senderPubKey'], 0, 600),
                    'iv' => substr((string)$env['iv'], 0, 128),
                    'ct' => substr((string)$env['ct'], 0, 600),
                ];
                $changed = true;
            }
            if ($changed) {
                $chatSetDoc('chat_rooms', $roomId, [
                    'e2eeEnvelopes' => $existingEnv,
                    'updatedAt' => phpChatNowIso(),
                ], true);
            }
            jsonExit(['ok' => true, 'e2eeEnvelopes' => $existingEnv, 'storageEngine' => $storageEngine]);
        }

        // ====================================================================
        // 1-on-1 Voice & Video Call Signaling (WebRTC + Domestic PHP HTTPS Relay)
        // ====================================================================
        if ($action === 'chat_call_ice_config') {
            $claims = phpChatGetUserClaims($pdo, $mysqlConn);
            if (!$claims) jsonExit(['ok' => false, 'error' => 'نشست کاربری معتبر نیست.'], 401);
            $rawSettings = $chatGetDoc('app_settings', 'chat_settings');
            $normalized = phpChatNormalizeSettings($rawSettings);
            $iceServers = [];
            if (is_array($rawSettings) && !empty($rawSettings['customTurnUrl'])) {
                $rawUrls = preg_split('/[\s,;]+/', trim((string)$rawSettings['customTurnUrl']));
                $validUrls = [];
                foreach ($rawUrls as $u) {
                    $u = trim($u);
                    if ($u !== '' && (stripos($u, 'turn:') === 0 || stripos($u, 'turns:') === 0 || stripos($u, 'stun:') === 0)) {
                        $validUrls[] = $u;
                    }
                }
                if (!empty($validUrls)) {
                    $turnEntry = ['urls' => count($validUrls) === 1 ? $validUrls[0] : $validUrls];
                    if (!empty($rawSettings['customTurnUsername'])) {
                        $turnEntry['username'] = (string)$rawSettings['customTurnUsername'];
                    }
                    if (!empty($rawSettings['customTurnCredential'])) {
                        $turnEntry['credential'] = (string)$rawSettings['customTurnCredential'];
                    }
                    $iceServers[] = $turnEntry;
                }
            }
            $iceServers[] = ['urls' => ['stun:stun.cloudflare.com:3478']];
            $iceServers[] = ['urls' => ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302']];
            jsonExit([
                'ok' => true,
                'allowCalls' => !empty($normalized['allowCalls']),
                'callRelayMode' => $normalized['callRelayMode'],
                'iceServers' => $iceServers,
                'storageEngine' => $storageEngine,
            ]);
        }

        if ($action === 'chat_call_poll') {
            $claims = phpChatGetUserClaims($pdo, $mysqlConn);
            if (!$claims) jsonExit(['ok' => false, 'error' => 'نشست کاربری معتبر نیست.'], 401);
            $selfId = (string)$claims['profileId'];
            $nowMs = (int)round(microtime(true) * 1000);
            $nowIso = phpChatNowIso();
            $rows = $chatListCol('chat_calls');
            $activeCalls = [];
            foreach ($rows as $row) {
                $d = is_array($row['data'] ?? null) ? $row['data'] : null;
                if (!$d) continue;
                $id = !empty($d['id']) ? (string)$d['id'] : (string)($row['id'] ?? '');
                if ($id === '') continue;
                $d['id'] = $id;
                $updatedMs = !empty($d['updatedAt']) ? ((int)@strtotime((string)$d['updatedAt']) * 1000) : 0;
                $createdMs = !empty($d['createdAt']) ? ((int)@strtotime((string)$d['createdAt']) * 1000) : $updatedMs;
                $status = (string)($d['status'] ?? '');

                // Prune very old finished call records (> 24 hours)
                if ($updatedMs > 0 && ($nowMs - $updatedMs) > 86400000) {
                    $chatDelDoc('chat_calls', $id);
                    continue;
                }

                // Auto-expire unanswered ringing calls after 65 seconds (matches Android CallStyle & full-screen UI)
                if ($status === 'ringing' && $createdMs > 0 && ($nowMs - $createdMs) > 65000) {
                    $d['status'] = 'missed';
                    $d['endedAt'] = $nowIso;
                    $d['updatedAt'] = $nowIso;
                    $d['endReason'] = 'timeout';
                    $chatSetDoc('chat_calls', $id, $d, false);
                    $status = 'missed';
                    $updatedMs = $nowMs;
                }

                $isMine = ((string)($d['callerId'] ?? '') === $selfId) || ((string)($d['calleeId'] ?? '') === $selfId);
                if (!$isMine) continue;

                if ($status === 'ringing' || $status === 'active') {
                    // Consider stale active call abandoned if untouched > 3 minutes
                    if ($status === 'active' && $updatedMs > 0 && ($nowMs - $updatedMs) > 1800000) {
                        continue;
                    }
                    $activeCalls[] = $d;
                } elseif ($updatedMs > 0 && ($nowMs - $updatedMs) < 18000) {
                    $activeCalls[] = $d;
                }
            }
            usort($activeCalls, function($a, $b) {
                return strcmp((string)($b['updatedAt'] ?? ''), (string)($a['updatedAt'] ?? ''));
            });
            jsonExit(['ok' => true, 'calls' => array_slice($activeCalls, 0, 5), 'storageEngine' => $storageEngine]);
        }

        if ($action === 'chat_call_start' && $_SERVER['REQUEST_METHOD'] === 'POST') {
            $claims = phpChatGetUserClaims($pdo, $mysqlConn);
            if (!$claims) jsonExit(['ok' => false, 'error' => 'نشست کاربری معتبر نیست.'], 401);
            $selfId = (string)$claims['profileId'];
            $rawSettings = $chatGetDoc('app_settings', 'chat_settings');
            if (is_array($rawSettings) && isset($rawSettings['allowCalls']) && $rawSettings['allowCalls'] === false) {
                jsonExit(['ok' => false, 'error' => 'قابلیت تماس توسط مدیر غیرفعال است.'], 403);
            }
            $req = phpChatLoadJsonBody();
            $roomId = trim((string)($req['roomId'] ?? ''));
            $kind = (($req['kind'] ?? 'audio') === 'video') ? 'video' : 'audio';
            $relayMode = (($req['relayMode'] ?? 'webrtc') === 'php-https') ? 'php-https' : 'webrtc';
            $callerE2eePub = substr(trim((string)($req['callerE2eePub'] ?? '')), 0, 600);
            $offerSdp = (string)($req['offerSdp'] ?? '');
            if ($relayMode === 'php-https' && $offerSdp === '') $offerSdp = 'RELAY_ONLY';
            if ($roomId === '' || $offerSdp === '' || strlen($offerSdp) > 65000) {
                jsonExit(['ok' => false, 'error' => 'اطلاعات تماس ناقص است.'], 400);
            }
            $room = $chatGetDoc('chat_rooms', $roomId);
            if (!is_array($room) || ($room['type'] ?? '') !== 'direct') {
                jsonExit(['ok' => false, 'error' => 'تماس فقط در گفتگوی خصوصی دونفره فعال است.'], 400);
            }
            $pIds = isset($room['participantIds']) && is_array($room['participantIds']) ? $room['participantIds'] : [];
            if (!in_array($selfId, $pIds, true)) {
                jsonExit(['ok' => false, 'error' => 'شما عضو این گفتگو نیستید.'], 403);
            }
            $calleeId = '';
            foreach ($pIds as $pid) {
                if ((string)$pid !== $selfId) {
                    $calleeId = (string)$pid;
                    break;
                }
            }
            if ($calleeId === '') jsonExit(['ok' => false, 'error' => 'مخاطب تماس یافت نشد.'], 400);

            $callerProfile = $chatGetDoc('chat_profiles', $selfId);
            $calleeProfile = $chatGetDoc('chat_profiles', $calleeId);
            $callerName = mb_substr((string)($callerProfile['displayName'] ?? ($room['participantNames'][$selfId] ?? 'عضو خانواده')), 0, 80, 'UTF-8');
            $calleeName = mb_substr((string)($calleeProfile['displayName'] ?? ($room['participantNames'][$calleeId] ?? 'عضو خانواده')), 0, 80, 'UTF-8');

            // Check if callee is already busy on another live call
            $nowMs = (int)round(microtime(true) * 1000);
            $existingCalls = $chatListCol('chat_calls');
            foreach ($existingCalls as $row) {
                $ed = is_array($row['data'] ?? null) ? $row['data'] : null;
                if (!$ed) continue;
                $es = (string)($ed['status'] ?? '');
                if ($es !== 'ringing' && $es !== 'active') continue;
                $eCreated = !empty($ed['createdAt']) ? ((int)@strtotime((string)$ed['createdAt']) * 1000) : 0;
                $eUpdated = !empty($ed['updatedAt']) ? ((int)@strtotime((string)$ed['updatedAt']) * 1000) : $eCreated;
                if ($es === 'ringing' && $eCreated > 0 && ($nowMs - $eCreated) > 65000) continue;
                if ($es === 'active' && $eUpdated > 0 && ($nowMs - $eUpdated) > 1800000) continue;
                $involvesCallee = ((string)($ed['callerId'] ?? '') === $calleeId) || ((string)($ed['calleeId'] ?? '') === $calleeId);
                if ($involvesCallee) {
                    jsonExit(['ok' => false, 'busy' => true, 'error' => 'مخاطب در حال مکالمه دیگری است.'], 409);
                }
            }

            $cands = [];
            if (isset($req['callerCandidates']) && is_array($req['callerCandidates'])) {
                foreach (array_slice($req['callerCandidates'], 0, 40) as $c) {
                    if (is_string($c) && strlen($c) < 2000) $cands[] = $c;
                }
            }

            $nowIso = phpChatNowIso();
            $callId = phpChatGenId('call');
            $callDoc = [
                'id' => $callId,
                'roomId' => $roomId,
                'kind' => $kind,
                'status' => 'ringing',
                'callerId' => $selfId,
                'callerName' => $callerName,
                'calleeId' => $calleeId,
                'calleeName' => $calleeName,
                'offerSdp' => $offerSdp,
                'callerCandidates' => $cands,
                'calleeCandidates' => [],
                'relayMode' => $relayMode,
                'callerE2eePub' => $callerE2eePub,
                'createdAt' => $nowIso,
                'updatedAt' => $nowIso,
            ];
            $chatSetDoc('chat_calls', $callId, $callDoc, false);

            // Wake callee's Android/iPhone PWA immediately via self-hosted Web Push
            $pushSupport = wpCheckServerSupport();
            if ($pushSupport['supported']) {
                $vapid = phpChatGetOrCreateVapidKeys($chatGetDoc, $chatSetDoc);
                if (is_array($vapid)) {
                    $allSubs = $chatListCol('chat_push_subscriptions');
                    $subject = wpGetDefaultSubject();
                    $callLabel = $kind === 'video' ? 'تماس تصویری ورودی' : 'تماس صوتی ورودی';
                    $payload = [
                        'type' => 'incoming_call',
                        'callId' => $callId,
                        'roomId' => $roomId,
                        'kind' => $kind,
                        'callerName' => $callerName,
                        'title' => ($kind === 'video' ? '📹 ' : '📞 ') . $callLabel,
                        'body' => $callerName . ' در حال تماس با شماست...',
                        'url' => '/?chat=true&call=' . rawurlencode($callId),
                        'tag' => 'seddiqi-chat-call-' . $callId,
                        'requireInteraction' => true,
                    ];
                    $sentCount = 0;
                    foreach ($allSubs as $srow) {
                        $sd = is_array($srow['data'] ?? null) ? $srow['data'] : null;
                        if (!$sd || (string)($sd['profileId'] ?? '') !== $calleeId) continue;
                        if (isset($sd['enabled']) && $sd['enabled'] === false) continue;
                        $sd['id'] = !empty($sd['id']) ? (string)$sd['id'] : (string)($srow['id'] ?? '');
                        $sr = wpSendWebPush($sd, $payload, $vapid, $subject, 6, 65, 'high');
                        if (!empty($sr['gone']) && !empty($sd['id'])) {
                            $chatDelDoc('chat_push_subscriptions', $sd['id']);
                        }
                        $sentCount++;
                        if ($sentCount >= 6) break;
                    }
                }
            }

            jsonExit(['ok' => true, 'call' => $callDoc, 'storageEngine' => $storageEngine]);
        }

        if ($action === 'chat_call_answer' && $_SERVER['REQUEST_METHOD'] === 'POST') {
            $claims = phpChatGetUserClaims($pdo, $mysqlConn);
            if (!$claims) jsonExit(['ok' => false, 'error' => 'نشست کاربری معتبر نیست.'], 401);
            $selfId = (string)$claims['profileId'];
            $req = phpChatLoadJsonBody();
            $callId = trim((string)($req['callId'] ?? ''));
            $answerSdp = (string)($req['answerSdp'] ?? '');
            $calleeE2eePub = substr(trim((string)($req['calleeE2eePub'] ?? '')), 0, 600);
            if ($answerSdp === '' && isset($req['relayMode']) && $req['relayMode'] === 'php-https') {
                $answerSdp = 'RELAY_ONLY';
            }
            if ($callId === '' || $answerSdp === '' || strlen($answerSdp) > 65000) {
                jsonExit(['ok' => false, 'error' => 'اطلاعات پاسخ تماس ناقص است.'], 400);
            }
            $call = $chatGetDoc('chat_calls', $callId);
            if (!is_array($call)) jsonExit(['ok' => false, 'error' => 'تماس یافت نشد.'], 404);
            if ((string)($call['calleeId'] ?? '') !== $selfId) {
                jsonExit(['ok' => false, 'error' => 'فقط گیرنده مجاز به پاسخ است.'], 403);
            }
            if ((string)($call['status'] ?? '') !== 'ringing') {
                jsonExit(['ok' => false, 'error' => 'این تماس دیگر در حال زنگ خوردن نیست.'], 409);
            }
            $nowIso = phpChatNowIso();
            $call['status'] = 'active';
            $call['answerSdp'] = $answerSdp;
            $call['answeredAt'] = $nowIso;
            $call['updatedAt'] = $nowIso;
            if ($calleeE2eePub !== '') $call['calleeE2eePub'] = $calleeE2eePub;
            if (isset($req['relayMode']) && $req['relayMode'] === 'php-https') {
                $call['relayMode'] = 'php-https';
            }
            if (isset($req['calleeCandidates']) && is_array($req['calleeCandidates'])) {
                $existing = isset($call['calleeCandidates']) && is_array($call['calleeCandidates']) ? $call['calleeCandidates'] : [];
                foreach ($req['calleeCandidates'] as $c) {
                    if (is_string($c) && strlen($c) < 2000 && !in_array($c, $existing, true) && count($existing) < 40) {
                        $existing[] = $c;
                    }
                }
                $call['calleeCandidates'] = $existing;
            }
            $chatSetDoc('chat_calls', $callId, $call, false);
            jsonExit(['ok' => true, 'call' => $call, 'storageEngine' => $storageEngine]);
        }

        if ($action === 'chat_call_switch_relay' && $_SERVER['REQUEST_METHOD'] === 'POST') {
            $claims = phpChatGetUserClaims($pdo, $mysqlConn);
            if (!$claims) jsonExit(['ok' => false, 'error' => 'نشست کاربری معتبر نیست.'], 401);
            $selfId = (string)$claims['profileId'];
            $req = phpChatLoadJsonBody();
            $callId = trim((string)($req['callId'] ?? ''));
            if ($callId === '') jsonExit(['ok' => false, 'error' => 'شناسه تماس نامعتبر است.'], 400);
            $call = $chatGetDoc('chat_calls', $callId);
            if (!is_array($call)) jsonExit(['ok' => false, 'error' => 'تماس یافت نشد.'], 404);
            $isCaller = ((string)($call['callerId'] ?? '') === $selfId);
            $isCallee = ((string)($call['calleeId'] ?? '') === $selfId);
            if (!$isCaller && !$isCallee) jsonExit(['ok' => false, 'error' => 'دسترسی غیرمجاز.'], 403);
            $call['relayMode'] = 'php-https';
            $e2eePub = substr(trim((string)($req['e2eePub'] ?? '')), 0, 600);
            if ($e2eePub !== '') {
                $call[$isCaller ? 'callerE2eePub' : 'calleeE2eePub'] = $e2eePub;
            }
            $call['updatedAt'] = phpChatNowIso();
            $chatSetDoc('chat_calls', $callId, $call, false);
            jsonExit(['ok' => true, 'call' => $call, 'storageEngine' => $storageEngine]);
        }

        if ($action === 'chat_call_relay_push' && $_SERVER['REQUEST_METHOD'] === 'POST') {
            $claims = phpChatGetUserClaims($pdo, $mysqlConn);
            if (!$claims) jsonExit(['ok' => false, 'error' => 'نشست کاربری معتبر نیست.'], 401);
            $selfId = (string)$claims['profileId'];
            $req = phpChatLoadJsonBody();
            $callId = trim((string)($req['callId'] ?? ''));
            $seq = isset($req['seq']) ? (int)$req['seq'] : 0;
            if ($callId === '' || $seq <= 0) jsonExit(['ok' => false, 'error' => 'داده نامعتبر است.'], 400);
            $call = $chatGetDoc('chat_calls', $callId);
            if (!is_array($call) || !in_array((string)($call['status'] ?? ''), ['ringing', 'active'], true)) {
                jsonExit(['ok' => false, 'error' => 'تماس فعال نیست.'], 404);
            }
            $isCaller = ((string)($call['callerId'] ?? '') === $selfId);
            $isCallee = ((string)($call['calleeId'] ?? '') === $selfId);
            if (!$isCaller && !$isCallee) jsonExit(['ok' => false, 'error' => 'دسترسی غیرمجاز.'], 403);
            $role = $isCaller ? 'caller' : 'callee';

            $aData = isset($req['a']) && is_string($req['a']) ? $req['a'] : '';
            $vData = isset($req['v']) && is_string($req['v']) ? $req['v'] : '';
            if ((strlen($aData) + strlen($vData)) > 110000) {
                jsonExit(['ok' => false, 'error' => 'بسته رسانه بیش از حد بزرگ است.'], 400);
            }
            $dir = phpChatCallRelayDir($callId);
            if ($dir === '') jsonExit(['ok' => false, 'error' => 'شناسه تماس نامعتبر است.'], 400);
            if (!is_dir($dir)) @mkdir($dir, 0750, true);

            $now = time();
            $pkt = ['seq' => $seq, 'ts' => $now, 'iv' => substr((string)($req['iv'] ?? ''), 0, 64)];
            if ($aData !== '') $pkt['a'] = $aData;
            if ($vData !== '') $pkt['v'] = $vData;
            $fileName = $role . '_' . sprintf('%09d', $seq) . '.json';
            @file_put_contents($dir . '/' . $fileName, json_encode($pkt));

            // Keep ring buffer tiny (latest 14 packets per role)
            $ownFiles = @glob($dir . '/' . $role . '_*.json');
            if (is_array($ownFiles) && count($ownFiles) > 14) {
                sort($ownFiles);
                $toDrop = count($ownFiles) - 14;
                for ($i = 0; $i < $toDrop; $i++) {
                    @unlink($ownFiles[$i]);
                }
            }
            jsonExit(['ok' => true, 'storageEngine' => $storageEngine]);
        }

        if ($action === 'chat_call_relay_pull') {
            $claims = phpChatGetUserClaims($pdo, $mysqlConn);
            if (!$claims) jsonExit(['ok' => false, 'error' => 'نشست کاربری معتبر نیست.'], 401);
            $selfId = (string)$claims['profileId'];
            $callId = isset($_GET['callId']) ? trim((string)$_GET['callId']) : '';
            $afterSeq = isset($_GET['after']) ? max(0, (int)$_GET['after']) : 0;
            if ($callId === '') jsonExit(['ok' => true, 'packets' => [], 'storageEngine' => $storageEngine]);
            $call = $chatGetDoc('chat_calls', $callId);
            if (!is_array($call)) jsonExit(['ok' => true, 'packets' => [], 'storageEngine' => $storageEngine]);
            $isCaller = ((string)($call['callerId'] ?? '') === $selfId);
            $isCallee = ((string)($call['calleeId'] ?? '') === $selfId);
            if (!$isCaller && !$isCallee) jsonExit(['ok' => false, 'error' => 'دسترسی غیرمجاز.'], 403);
            $peerRole = $isCaller ? 'callee' : 'caller';

            $dir = phpChatCallRelayDir($callId);
            $packets = [];
            if ($dir !== '' && is_dir($dir)) {
                $now = time();
                $files = @glob($dir . '/' . $peerRole . '_*.json');
                if (is_array($files)) {
                    sort($files);
                    foreach ($files as $f) {
                        $raw = @file_get_contents($f);
                        if (!$raw) {
                            @unlink($f);
                            continue;
                        }
                        $p = json_decode($raw, true);
                        if (!is_array($p)) {
                            @unlink($f);
                            continue;
                        }
                        $ts = isset($p['ts']) ? (int)$p['ts'] : 0;
                        if ($ts > 0 && ($now - $ts) > 15) {
                            @unlink($f);
                            continue;
                        }
                        $pSeq = isset($p['seq']) ? (int)$p['seq'] : 0;
                        if ($pSeq > $afterSeq) {
                            $packets[] = $p;
                            if (count($packets) >= 12) break;
                        }
                    }
                }
            }
            jsonExit(['ok' => true, 'packets' => $packets, 'storageEngine' => $storageEngine]);
        }

        if ($action === 'chat_call_candidate' && $_SERVER['REQUEST_METHOD'] === 'POST') {
            $claims = phpChatGetUserClaims($pdo, $mysqlConn);
            if (!$claims) jsonExit(['ok' => false, 'error' => 'نشست کاربری معتبر نیست.'], 401);
            $selfId = (string)$claims['profileId'];
            $req = phpChatLoadJsonBody();
            $callId = trim((string)($req['callId'] ?? ''));
            $incoming = isset($req['candidates']) && is_array($req['candidates']) ? $req['candidates'] : [];
            if ($callId === '' || empty($incoming)) {
                jsonExit(['ok' => true, 'storageEngine' => $storageEngine]);
            }
            $call = $chatGetDoc('chat_calls', $callId);
            if (!is_array($call)) jsonExit(['ok' => false, 'error' => 'تماس یافت نشد.'], 404);
            $isCaller = ((string)($call['callerId'] ?? '') === $selfId);
            $isCallee = ((string)($call['calleeId'] ?? '') === $selfId);
            if (!$isCaller && !$isCallee) jsonExit(['ok' => false, 'error' => 'دسترسی غیرمجاز.'], 403);
            $field = $isCaller ? 'callerCandidates' : 'calleeCandidates';
            $list = isset($call[$field]) && is_array($call[$field]) ? $call[$field] : [];
            $changed = false;
            foreach (array_slice($incoming, 0, 20) as $c) {
                if (is_string($c) && strlen($c) < 2000 && !in_array($c, $list, true) && count($list) < 40) {
                    $list[] = $c;
                    $changed = true;
                }
            }
            if ($changed) {
                $call[$field] = $list;
                $call['updatedAt'] = phpChatNowIso();
                $chatSetDoc('chat_calls', $callId, $call, false);
            }
            jsonExit(['ok' => true, 'storageEngine' => $storageEngine]);
        }

        if ($action === 'chat_call_end' && $_SERVER['REQUEST_METHOD'] === 'POST') {
            $claims = phpChatGetUserClaims($pdo, $mysqlConn);
            if (!$claims) jsonExit(['ok' => false, 'error' => 'نشست کاربری معتبر نیست.'], 401);
            $selfId = (string)$claims['profileId'];
            $req = phpChatLoadJsonBody();
            $callId = trim((string)($req['callId'] ?? ''));
            $reason = trim((string)($req['status'] ?? 'ended'));
            if (!in_array($reason, ['ended', 'rejected', 'missed'], true)) $reason = 'ended';
            if ($callId === '') jsonExit(['ok' => false, 'error' => 'شناسه تماس نامعتبر است.'], 400);
            $call = $chatGetDoc('chat_calls', $callId);
            if (!is_array($call)) jsonExit(['ok' => true, 'storageEngine' => $storageEngine]);
            $isCaller = ((string)($call['callerId'] ?? '') === $selfId);
            $isCallee = ((string)($call['calleeId'] ?? '') === $selfId);
            if (!$isCaller && !$isCallee) jsonExit(['ok' => false, 'error' => 'دسترسی غیرمجاز.'], 403);

            $prevStatus = (string)($call['status'] ?? '');
            $nowIso = phpChatNowIso();
            if ($prevStatus === 'ringing' || $prevStatus === 'active') {
                $finalStatus = $reason;
                if ($prevStatus === 'ringing' && $isCaller && $reason === 'ended') {
                    $finalStatus = 'missed';
                }
                $call['status'] = $finalStatus;
                $call['endedAt'] = $nowIso;
                $call['endedBy'] = $selfId;
                $call['updatedAt'] = $nowIso;
                $chatSetDoc('chat_calls', $callId, $call, false);
                phpChatCleanupCallRelayDir($callId);

                // Append a concise system call-log entry into the direct room
                $roomId = (string)($call['roomId'] ?? '');
                if ($roomId !== '') {
                    $kindIcon = (($call['kind'] ?? '') === 'video') ? '📹' : '📞';
                    $kindWord = (($call['kind'] ?? '') === 'video') ? 'تماس تصویری' : 'تماس صوتی';
                    $durText = '';
                    if ($prevStatus === 'active' && !empty($call['answeredAt'])) {
                        $sec = max(1, (int)@strtotime($nowIso) - (int)@strtotime((string)$call['answeredAt']));
                        $m = (int)floor($sec / 60);
                        $s = $sec % 60;
                        $durText = ' (' . sprintf('%02d:%02d', $m, $s) . ')';
                    }
                    $logText = $finalStatus === 'rejected'
                        ? ($kindIcon . ' ' . $kindWord . ' رد شد')
                        : ($finalStatus === 'missed'
                            ? ($kindIcon . ' ' . $kindWord . ' بی‌پاسخ')
                            : ($kindIcon . ' ' . $kindWord . $durText));
                    $sysId = phpChatGenId('sys');
                    $chatSetDoc('chat_messages', $sysId, [
                        'id' => $sysId,
                        'roomId' => $roomId,
                        'senderId' => (string)($call['callerId'] ?? $selfId),
                        'senderName' => (string)($call['callerName'] ?? 'عضو خانواده'),
                        'text' => $logText,
                        'type' => 'system',
                        'isDeleted' => false,
                        'createdAt' => $nowIso,
                    ], false);
                    $chatSetDoc('chat_rooms', $roomId, [
                        'lastMessageText' => $logText,
                        'lastMessageSenderName' => (string)($call['callerName'] ?? ''),
                        'lastMessageSenderId' => (string)($call['callerId'] ?? $selfId),
                        'lastMessageAt' => $nowIso,
                        'updatedAt' => $nowIso,
                    ], true);
                }
                // Dismiss persistent incoming-call Web Push notifications immediately when caller cancels or call ends
                $pushSupport = wpCheckServerSupport();
                if ($pushSupport['supported'] && ($prevStatus === 'ringing' || $prevStatus === 'active')) {
                    $vapid = phpChatGetOrCreateVapidKeys($chatGetDoc, $chatSetDoc);
                    if (is_array($vapid)) {
                        $allSubs = $chatListCol('chat_push_subscriptions');
                        $subject = wpGetDefaultSubject();
                        $calleeTargetId = (string)($call['calleeId'] ?? '');
                        $callerTargetId = (string)($call['callerId'] ?? '');
                        $notifyTargets = array_unique(array_filter([$calleeTargetId, $callerTargetId], function ($id) use ($selfId) {
                            return $id !== '' && $id !== $selfId;
                        }));
                        $endPayload = [
                            'type' => 'call_ended',
                            'callId' => $callId,
                            'status' => $finalStatus,
                            'tag' => 'seddiqi-chat-call-' . $callId,
                        ];
                        $sentEnd = 0;
                        foreach ($allSubs as $srow) {
                            $sd = is_array($srow['data'] ?? null) ? $srow['data'] : null;
                            if (!$sd || !in_array((string)($sd['profileId'] ?? ''), $notifyTargets, true)) continue;
                            if (isset($sd['enabled']) && $sd['enabled'] === false) continue;
                            $sd['id'] = !empty($sd['id']) ? (string)$sd['id'] : (string)($srow['id'] ?? '');
                            $sr = wpSendWebPush($sd, $endPayload, $vapid, $subject, 3, 30, 'high');
                            if (!empty($sr['gone']) && !empty($sd['id'])) {
                                $chatDelDoc('chat_push_subscriptions', $sd['id']);
                            }
                            $sentEnd++;
                            if ($sentEnd >= 6) break;
                        }
                    }
                }
            }
            jsonExit(['ok' => true, 'call' => $call, 'storageEngine' => $storageEngine]);
        }

        // ==================== GROUP VOICE & VIDEO CALLS ====================
        $phpGroupSafeId = function ($raw) {
            return substr(preg_replace('/[^a-zA-Z0-9_-]/', '', (string)$raw), 0, 48);
        };
        $phpGroupMaxParticipants = 6;
        $phpGroupStaleParticipantSec = 28;
        $phpGroupRelayDir = function ($callId) use ($phpGroupSafeId) {
            $safe = $phpGroupSafeId($callId);
            if ($safe === '') return '';
            return phpChatCallRelayDir('grp_' . $safe);
        };
        $phpGroupCleanupDir = function ($callId) use ($phpGroupSafeId) {
            $safe = $phpGroupSafeId($callId);
            if ($safe === '') return;
            phpChatCleanupCallRelayDir('grp_' . $safe);
        };
        $phpGroupPruneParticipants = function (&$call, $nowTs) use ($phpGroupStaleParticipantSec) {
            $participants = isset($call['participants']) && is_array($call['participants']) ? $call['participants'] : [];
            $changed = false;
            foreach ($participants as $pid => $p) {
                $hb = !empty($p['lastHeartbeatAt']) ? (int)@strtotime((string)$p['lastHeartbeatAt']) : 0;
                if ($hb > 0 && ($nowTs - $hb) > $phpGroupStaleParticipantSec) {
                    unset($participants[$pid]);
                    $changed = true;
                }
            }
            if ($changed) {
                $call['participants'] = $participants;
            }
            return $changed;
        };
        $phpGroupStripForClient = function ($call, $includeKey = true) {
            if (!is_array($call)) return null;
            $out = $call;
            if (!$includeKey) {
                unset($out['mediaKey']);
            }
            return $out;
        };

        if ($action === 'chat_group_call_poll') {
            $claims = phpChatGetUserClaims($pdo, $mysqlConn);
            if (!$claims) jsonExit(['ok' => false, 'error' => 'نشست کاربری معتبر نیست.'], 401);
            $selfId = (string)$claims['profileId'];
            $nowTs = time();
            $nowIso = phpChatNowIso();
            $watchCallId = isset($_GET['callId']) ? trim((string)$_GET['callId']) : '';

            // Collect room IDs where user is a member
            $roomsRows = $chatListCol('chat_rooms');
            $myRoomIds = [];
            foreach ($roomsRows as $rr) {
                $rd = is_array($rr['data'] ?? null) ? $rr['data'] : null;
                if (!$rd || (string)($rd['type'] ?? '') !== 'group') continue;
                $pids = isset($rd['participantIds']) && is_array($rd['participantIds']) ? $rd['participantIds'] : [];
                if (in_array($selfId, $pids, true)) {
                    $rid = (string)($rd['id'] ?? ($rr['id'] ?? ''));
                    if ($rid !== '') $myRoomIds[$rid] = true;
                }
            }

            $allGroupCalls = $chatListCol('chat_group_calls');
            $activeCalls = [];
            foreach ($allGroupCalls as $row) {
                $cd = is_array($row['data'] ?? null) ? $row['data'] : null;
                if (!$cd) continue;
                $cid = (string)($cd['id'] ?? ($row['id'] ?? ''));
                $rid = (string)($cd['roomId'] ?? '');
                if ($cid === '' || !isset($myRoomIds[$rid])) continue;
                if ((string)($cd['status'] ?? '') !== 'active') continue;

                $createdTs = !empty($cd['createdAt']) ? (int)@strtotime((string)$cd['createdAt']) : $nowTs;
                $pruned = $phpGroupPruneParticipants($cd, $nowTs);
                $pCount = isset($cd['participants']) && is_array($cd['participants']) ? count($cd['participants']) : 0;

                if ($pCount === 0 || ($nowTs - $createdTs) > 14400) {
                    $cd['status'] = 'ended';
                    $cd['endedAt'] = $nowIso;
                    $cd['updatedAt'] = $nowIso;
                    $chatSetDoc('chat_group_calls', $cid, $cd, false);
                    $phpGroupCleanupDir($cid);
                    continue;
                }
                if ($pruned) {
                    $cd['updatedAt'] = $nowIso;
                    $chatSetDoc('chat_group_calls', $cid, $cd, false);
                }

                $isParticipant = isset($cd['participants'][$selfId]);
                $item = $phpGroupStripForClient($cd, $isParticipant);
                $activeCalls[] = $item;
            }

            // Collect & consume pending WebRTC signals for watchCallId
            $signals = [];
            if ($watchCallId !== '') {
                $dir = $phpGroupRelayDir($watchCallId);
                $safeSelf = $phpGroupSafeId($selfId);
                if ($dir !== '' && $safeSelf !== '' && is_dir($dir)) {
                    $sigFiles = @glob($dir . '/sig_' . $safeSelf . '_*.json');
                    if (is_array($sigFiles)) {
                        sort($sigFiles);
                        foreach ($sigFiles as $sf) {
                            $raw = @file_get_contents($sf);
                            @unlink($sf);
                            if (!$raw) continue;
                            $sp = json_decode($raw, true);
                            if (!is_array($sp)) continue;
                            $ts = isset($sp['ts']) ? (int)$sp['ts'] : 0;
                            if ($ts > 0 && ($nowTs - $ts) > 30) continue;
                            $signals[] = $sp;
                            if (count($signals) >= 40) break;
                        }
                    }
                }
            }

            jsonExit([
                'ok' => true,
                'calls' => $activeCalls,
                'signals' => $signals,
                'storageEngine' => $storageEngine,
            ]);
        }

        if ($action === 'chat_group_call_start' && $_SERVER['REQUEST_METHOD'] === 'POST') {
            $claims = phpChatGetUserClaims($pdo, $mysqlConn);
            if (!$claims) jsonExit(['ok' => false, 'error' => 'نشست کاربری معتبر نیست.'], 401);
            $selfId = (string)$claims['profileId'];
            $settings = phpChatNormalizeSettings($chatGetDoc('app_settings', 'chat_settings'));
            if (isset($settings['allowCalls']) && $settings['allowCalls'] === false) {
                jsonExit(['ok' => false, 'error' => 'قابلیت تماس توسط مدیر غیرفعال شده است.'], 403);
            }
            $req = phpChatLoadJsonBody();
            $roomId = trim((string)($req['roomId'] ?? ''));
            $kind = trim((string)($req['kind'] ?? 'audio'));
            if ($kind !== 'video') $kind = 'audio';
            $forceDomestic = (isset($req['relayMode']) && $req['relayMode'] === 'php-https')
                || (($settings['callRelayMode'] ?? 'auto') === 'domestic_host');

            if ($roomId === '') jsonExit(['ok' => false, 'error' => 'شناسه گروه نامعتبر است.'], 400);
            $room = $chatGetDoc('chat_rooms', $roomId);
            if (!is_array($room) || (string)($room['type'] ?? '') !== 'group') {
                jsonExit(['ok' => false, 'error' => 'گروه گفتگو یافت نشد.'], 404);
            }
            $pids = isset($room['participantIds']) && is_array($room['participantIds']) ? $room['participantIds'] : [];
            if (!in_array($selfId, $pids, true)) {
                jsonExit(['ok' => false, 'error' => 'شما عضو این گروه نیستید.'], 403);
            }

            $profile = $chatGetDoc('chat_profiles', $selfId);
            $displayName = mb_substr((string)($profile['displayName'] ?? ($room['participantNames'][$selfId] ?? 'عضو خانواده')), 0, 80, 'UTF-8');
            $avatarColor = (string)($profile['avatarColor'] ?? 'emerald');
            $roomTitle = mb_substr((string)($room['title'] ?? 'گفتگوی گروهی'), 0, 100, 'UTF-8');
            $nowTs = time();
            $nowIso = phpChatNowIso();

            // Reuse existing active group call in this room if one already exists
            $allGroupCalls = $chatListCol('chat_group_calls');
            foreach ($allGroupCalls as $row) {
                $cd = is_array($row['data'] ?? null) ? $row['data'] : null;
                if (!$cd || (string)($cd['roomId'] ?? '') !== $roomId) continue;
                if ((string)($cd['status'] ?? '') !== 'active') continue;
                $cid = (string)($cd['id'] ?? ($row['id'] ?? ''));
                $phpGroupPruneParticipants($cd, $nowTs);
                $participants = isset($cd['participants']) && is_array($cd['participants']) ? $cd['participants'] : [];
                if (count($participants) === 0) {
                    $cd['status'] = 'ended';
                    $cd['endedAt'] = $nowIso;
                    $cd['updatedAt'] = $nowIso;
                    $chatSetDoc('chat_group_calls', $cid, $cd, false);
                    $phpGroupCleanupDir($cid);
                    continue;
                }
                if (!isset($participants[$selfId]) && count($participants) >= $phpGroupMaxParticipants) {
                    jsonExit(['ok' => false, 'error' => 'ظرفیت تماس گروهی (حداکثر ۶ نفر) تکمیل است.'], 409);
                }
                $participants[$selfId] = [
                    'profileId' => $selfId,
                    'displayName' => $displayName,
                    'avatarColor' => $avatarColor,
                    'muted' => false,
                    'cameraOff' => ($cd['kind'] !== 'video'),
                    'joinedAt' => isset($participants[$selfId]['joinedAt']) ? $participants[$selfId]['joinedAt'] : $nowIso,
                    'lastHeartbeatAt' => $nowIso,
                ];
                $cd['participants'] = $participants;
                if ($forceDomestic) $cd['relayMode'] = 'php-https';
                $cd['updatedAt'] = $nowIso;
                $chatSetDoc('chat_group_calls', $cid, $cd, false);
                jsonExit(['ok' => true, 'joinedExisting' => true, 'call' => $cd, 'storageEngine' => $storageEngine]);
            }

            $callId = phpChatGenId('gcall');
            $mediaKey = rtrim(strtr(base64_encode(random_bytes(32)), '+/', '-_'), '=');
            $callDoc = [
                'id' => $callId,
                'roomId' => $roomId,
                'roomTitle' => $roomTitle,
                'kind' => $kind,
                'status' => 'active',
                'hostId' => $selfId,
                'hostName' => $displayName,
                'participants' => [
                    $selfId => [
                        'profileId' => $selfId,
                        'displayName' => $displayName,
                        'avatarColor' => $avatarColor,
                        'muted' => false,
                        'cameraOff' => ($kind !== 'video'),
                        'joinedAt' => $nowIso,
                        'lastHeartbeatAt' => $nowIso,
                    ],
                ],
                'relayMode' => $forceDomestic ? 'php-https' : 'webrtc',
                'mediaKey' => $mediaKey,
                'createdAt' => $nowIso,
                'updatedAt' => $nowIso,
            ];
            $chatSetDoc('chat_group_calls', $callId, $callDoc, false);

            // Add concise system message in group room
            $kindIcon = $kind === 'video' ? '📹' : '📞';
            $kindLabel = $kind === 'video' ? 'تماس تصویری گروهی' : 'تماس صوتی گروهی';
            $sysId = phpChatGenId('sys');
            $sysText = $kindIcon . ' ' . $displayName . ' ' . $kindLabel . ' را شروع کرد';
            $chatSetDoc('chat_messages', $sysId, [
                'id' => $sysId,
                'roomId' => $roomId,
                'senderId' => $selfId,
                'senderName' => $displayName,
                'text' => $sysText,
                'type' => 'system',
                'isDeleted' => false,
                'createdAt' => $nowIso,
            ], false);
            $chatSetDoc('chat_rooms', $roomId, [
                'lastMessageText' => $sysText,
                'lastMessageSenderName' => $displayName,
                'lastMessageSenderId' => $selfId,
                'lastMessageAt' => $nowIso,
                'updatedAt' => $nowIso,
            ], true);

            // Notify other group members via self-hosted Web Push
            $pushSupport = wpCheckServerSupport();
            if ($pushSupport['supported']) {
                $vapid = phpChatGetOrCreateVapidKeys($chatGetDoc, $chatSetDoc);
                if (is_array($vapid)) {
                    $allSubs = $chatListCol('chat_push_subscriptions');
                    $subject = wpGetDefaultSubject();
                    $targets = array_values(array_filter($pids, function ($id) use ($selfId) {
                        return (string)$id !== '' && (string)$id !== $selfId;
                    }));
                    $payload = [
                        'type' => 'chat_message',
                        'roomId' => $roomId,
                        'title' => $kindIcon . ' ' . $kindLabel . ' — ' . $roomTitle,
                        'body' => $displayName . ' تماس را شروع کرد. برای پیوستن ضربه بزنید.',
                        'url' => '/?chat=true',
                        'tag' => 'seddiqi-group-call-' . $callId,
                        'requireInteraction' => true,
                    ];
                    $sentCount = 0;
                    foreach ($allSubs as $srow) {
                        $sd = is_array($srow['data'] ?? null) ? $srow['data'] : null;
                        if (!$sd || !in_array((string)($sd['profileId'] ?? ''), $targets, true)) continue;
                        if (isset($sd['enabled']) && $sd['enabled'] === false) continue;
                        $sd['id'] = !empty($sd['id']) ? (string)$sd['id'] : (string)($srow['id'] ?? '');
                        $sr = wpSendWebPush($sd, $payload, $vapid, $subject, 5, 60, 'high');
                        if (!empty($sr['gone']) && !empty($sd['id'])) {
                            $chatDelDoc('chat_push_subscriptions', $sd['id']);
                        }
                        $sentCount++;
                        if ($sentCount >= 20) break;
                    }
                }
            }

            jsonExit(['ok' => true, 'joinedExisting' => false, 'call' => $callDoc, 'storageEngine' => $storageEngine]);
        }

        if ($action === 'chat_group_call_join' && $_SERVER['REQUEST_METHOD'] === 'POST') {
            $claims = phpChatGetUserClaims($pdo, $mysqlConn);
            if (!$claims) jsonExit(['ok' => false, 'error' => 'نشست کاربری معتبر نیست.'], 401);
            $selfId = (string)$claims['profileId'];
            $req = phpChatLoadJsonBody();
            $callId = trim((string)($req['callId'] ?? ''));
            if ($callId === '') jsonExit(['ok' => false, 'error' => 'شناسه تماس نامعتبر است.'], 400);
            $call = $chatGetDoc('chat_group_calls', $callId);
            if (!is_array($call) || (string)($call['status'] ?? '') !== 'active') {
                jsonExit(['ok' => false, 'error' => 'این تماس گروهی به پایان رسیده است.'], 404);
            }
            $roomId = (string)($call['roomId'] ?? '');
            $room = $chatGetDoc('chat_rooms', $roomId);
            $pids = is_array($room) && isset($room['participantIds']) && is_array($room['participantIds']) ? $room['participantIds'] : [];
            if (!in_array($selfId, $pids, true)) {
                jsonExit(['ok' => false, 'error' => 'شما عضو این گروه نیستید.'], 403);
            }

            $nowTs = time();
            $nowIso = phpChatNowIso();
            $phpGroupPruneParticipants($call, $nowTs);
            $participants = isset($call['participants']) && is_array($call['participants']) ? $call['participants'] : [];
            if (!isset($participants[$selfId]) && count($participants) >= $phpGroupMaxParticipants) {
                jsonExit(['ok' => false, 'error' => 'ظرفیت تماس گروهی (حداکثر ۶ نفر) تکمیل است.'], 409);
            }
            $profile = $chatGetDoc('chat_profiles', $selfId);
            $displayName = mb_substr((string)($profile['displayName'] ?? ($room['participantNames'][$selfId] ?? 'عضو خانواده')), 0, 80, 'UTF-8');
            $avatarColor = (string)($profile['avatarColor'] ?? 'emerald');
            $participants[$selfId] = [
                'profileId' => $selfId,
                'displayName' => $displayName,
                'avatarColor' => $avatarColor,
                'muted' => !empty($req['muted']),
                'cameraOff' => isset($req['cameraOff']) ? (bool)$req['cameraOff'] : (($call['kind'] ?? 'audio') !== 'video'),
                'joinedAt' => isset($participants[$selfId]['joinedAt']) ? $participants[$selfId]['joinedAt'] : $nowIso,
                'lastHeartbeatAt' => $nowIso,
            ];
            $call['participants'] = $participants;
            $call['updatedAt'] = $nowIso;
            $chatSetDoc('chat_group_calls', $callId, $call, false);
            jsonExit(['ok' => true, 'call' => $call, 'storageEngine' => $storageEngine]);
        }

        if ($action === 'chat_group_call_heartbeat' && $_SERVER['REQUEST_METHOD'] === 'POST') {
            $claims = phpChatGetUserClaims($pdo, $mysqlConn);
            if (!$claims) jsonExit(['ok' => false, 'error' => 'نشست کاربری معتبر نیست.'], 401);
            $selfId = (string)$claims['profileId'];
            $req = phpChatLoadJsonBody();
            $callId = trim((string)($req['callId'] ?? ''));
            if ($callId === '') jsonExit(['ok' => false, 'error' => 'شناسه تماس نامعتبر است.'], 400);
            $call = $chatGetDoc('chat_group_calls', $callId);
            if (!is_array($call) || (string)($call['status'] ?? '') !== 'active') {
                jsonExit(['ok' => false, 'ended' => true, 'error' => 'تماس به پایان رسیده است.'], 404);
            }
            $participants = isset($call['participants']) && is_array($call['participants']) ? $call['participants'] : [];
            if (!isset($participants[$selfId])) {
                jsonExit(['ok' => false, 'error' => 'ابتدا به تماس بپیوندید.'], 403);
            }

            $nowTs = time();
            $nowIso = phpChatNowIso();
            $phpGroupPruneParticipants($call, $nowTs);
            $participants = isset($call['participants']) && is_array($call['participants']) ? $call['participants'] : [];
            if (isset($participants[$selfId])) {
                $participants[$selfId]['lastHeartbeatAt'] = $nowIso;
                if (isset($req['muted'])) $participants[$selfId]['muted'] = (bool)$req['muted'];
                if (isset($req['cameraOff'])) $participants[$selfId]['cameraOff'] = (bool)$req['cameraOff'];
                $call['participants'] = $participants;
            }
            if (isset($req['relayMode']) && $req['relayMode'] === 'php-https') {
                $call['relayMode'] = 'php-https';
            }
            $call['updatedAt'] = $nowIso;
            $chatSetDoc('chat_group_calls', $callId, $call, false);

            // Optional WebRTC peer signal queued in call relay folder
            if (isset($req['signal']) && is_array($req['signal'])) {
                $sig = $req['signal'];
                $toId = trim((string)($sig['toId'] ?? ''));
                $sigType = trim((string)($sig['type'] ?? ''));
                $sigPayload = isset($sig['payload']) && is_string($sig['payload']) ? $sig['payload'] : '';
                if (
                    $toId !== '' &&
                    $toId !== $selfId &&
                    isset($participants[$toId]) &&
                    in_array($sigType, ['offer', 'answer', 'candidate'], true) &&
                    strlen($sigPayload) > 0 &&
                    strlen($sigPayload) < 65000
                ) {
                    $dir = $phpGroupRelayDir($callId);
                    $safeTo = $phpGroupSafeId($toId);
                    if ($dir !== '' && $safeTo !== '') {
                        if (!is_dir($dir)) @mkdir($dir, 0750, true);
                        $sigObj = [
                            'id' => phpChatGenId('sig'),
                            'fromId' => $selfId,
                            'toId' => $toId,
                            'type' => $sigType,
                            'payload' => $sigPayload,
                            'ts' => $nowTs,
                        ];
                        $fname = 'sig_' . $safeTo . '_' . sprintf('%010d', $nowTs) . '_' . bin2hex(random_bytes(3)) . '.json';
                        @file_put_contents($dir . '/' . $fname, json_encode($sigObj));
                    }
                }
            }

            jsonExit(['ok' => true, 'call' => $call, 'storageEngine' => $storageEngine]);
        }

        if ($action === 'chat_group_call_leave' && $_SERVER['REQUEST_METHOD'] === 'POST') {
            $claims = phpChatGetUserClaims($pdo, $mysqlConn);
            if (!$claims) jsonExit(['ok' => false, 'error' => 'نشست کاربری معتبر نیست.'], 401);
            $selfId = (string)$claims['profileId'];
            $req = phpChatLoadJsonBody();
            $callId = trim((string)($req['callId'] ?? ''));
            if ($callId === '') jsonExit(['ok' => true, 'storageEngine' => $storageEngine]);
            $call = $chatGetDoc('chat_group_calls', $callId);
            if (!is_array($call)) jsonExit(['ok' => true, 'storageEngine' => $storageEngine]);

            $nowTs = time();
            $nowIso = phpChatNowIso();
            $phpGroupPruneParticipants($call, $nowTs);
            $participants = isset($call['participants']) && is_array($call['participants']) ? $call['participants'] : [];
            unset($participants[$selfId]);
            $call['participants'] = $participants;
            $call['updatedAt'] = $nowIso;

            if (count($participants) === 0 && (string)($call['status'] ?? '') === 'active') {
                $call['status'] = 'ended';
                $call['endedAt'] = $nowIso;
                $chatSetDoc('chat_group_calls', $callId, $call, false);
                $phpGroupCleanupDir($callId);

                $roomId = (string)($call['roomId'] ?? '');
                if ($roomId !== '') {
                    $kindIcon = (($call['kind'] ?? '') === 'video') ? '📹' : '📞';
                    $kindWord = (($call['kind'] ?? '') === 'video') ? 'تماس تصویری گروهی' : 'تماس صوتی گروهی';
                    $durText = '';
                    if (!empty($call['createdAt'])) {
                        $sec = max(1, $nowTs - (int)@strtotime((string)$call['createdAt']));
                        $m = (int)floor($sec / 60);
                        $s = $sec % 60;
                        $durText = ' (' . sprintf('%02d:%02d', $m, $s) . ')';
                    }
                    $logText = $kindIcon . ' ' . $kindWord . ' پایان یافت' . $durText;
                    $sysId = phpChatGenId('sys');
                    $chatSetDoc('chat_messages', $sysId, [
                        'id' => $sysId,
                        'roomId' => $roomId,
                        'senderId' => (string)($call['hostId'] ?? $selfId),
                        'senderName' => (string)($call['hostName'] ?? 'عضو خانواده'),
                        'text' => $logText,
                        'type' => 'system',
                        'isDeleted' => false,
                        'createdAt' => $nowIso,
                    ], false);
                    $chatSetDoc('chat_rooms', $roomId, [
                        'lastMessageText' => $logText,
                        'lastMessageSenderName' => (string)($call['hostName'] ?? ''),
                        'lastMessageSenderId' => (string)($call['hostId'] ?? $selfId),
                        'lastMessageAt' => $nowIso,
                        'updatedAt' => $nowIso,
                    ], true);
                }
            } else {
                $chatSetDoc('chat_group_calls', $callId, $call, false);
            }
            jsonExit(['ok' => true, 'call' => $call, 'storageEngine' => $storageEngine]);
        }

        if ($action === 'chat_group_call_relay_push' && $_SERVER['REQUEST_METHOD'] === 'POST') {
            $claims = phpChatGetUserClaims($pdo, $mysqlConn);
            if (!$claims) jsonExit(['ok' => false, 'error' => 'نشست کاربری معتبر نیست.'], 401);
            $selfId = (string)$claims['profileId'];
            $req = phpChatLoadJsonBody();
            $callId = trim((string)($req['callId'] ?? ''));
            $seq = isset($req['seq']) ? (int)$req['seq'] : 0;
            if ($callId === '' || $seq <= 0) jsonExit(['ok' => false, 'error' => 'داده نامعتبر است.'], 400);
            $call = $chatGetDoc('chat_group_calls', $callId);
            if (!is_array($call) || (string)($call['status'] ?? '') !== 'active') {
                jsonExit(['ok' => false, 'error' => 'تماس گروهی فعال نیست.'], 404);
            }
            $participants = isset($call['participants']) && is_array($call['participants']) ? $call['participants'] : [];
            if (!isset($participants[$selfId])) {
                jsonExit(['ok' => false, 'error' => 'دسترسی غیرمجاز.'], 403);
            }

            $aData = isset($req['a']) && is_string($req['a']) ? $req['a'] : '';
            $vData = isset($req['v']) && is_string($req['v']) ? $req['v'] : '';
            if ((strlen($aData) + strlen($vData)) > 100000) {
                jsonExit(['ok' => false, 'error' => 'بسته رسانه بیش از حد بزرگ است.'], 400);
            }
            $dir = $phpGroupRelayDir($callId);
            $safeSelf = $phpGroupSafeId($selfId);
            if ($dir === '' || $safeSelf === '') jsonExit(['ok' => false, 'error' => 'شناسه نامعتبر است.'], 400);
            if (!is_dir($dir)) @mkdir($dir, 0750, true);

            $nowTs = time();
            $pkt = [
                'fromId' => $selfId,
                'seq' => $seq,
                'ts' => $nowTs,
                'iv' => substr((string)($req['iv'] ?? ''), 0, 64),
            ];
            if ($aData !== '') $pkt['a'] = $aData;
            if ($vData !== '') $pkt['v'] = $vData;
            $fileName = 'p_' . $safeSelf . '_' . sprintf('%09d', $seq) . '.json';
            @file_put_contents($dir . '/' . $fileName, json_encode($pkt));

            // Keep ring buffer small (latest 8 packets per participant)
            $ownFiles = @glob($dir . '/p_' . $safeSelf . '_*.json');
            if (is_array($ownFiles) && count($ownFiles) > 8) {
                sort($ownFiles);
                $toDrop = count($ownFiles) - 8;
                for ($i = 0; $i < $toDrop; $i++) {
                    @unlink($ownFiles[$i]);
                }
            }
            jsonExit(['ok' => true, 'storageEngine' => $storageEngine]);
        }

        if ($action === 'chat_group_call_relay_pull') {
            $claims = phpChatGetUserClaims($pdo, $mysqlConn);
            if (!$claims) jsonExit(['ok' => false, 'error' => 'نشست کاربری معتبر نیست.'], 401);
            $selfId = (string)$claims['profileId'];
            $callId = isset($_GET['callId']) ? trim((string)$_GET['callId']) : '';
            $afterRaw = isset($_GET['afterMap']) ? (string)$_GET['afterMap'] : '{}';
            $afterMap = json_decode($afterRaw, true);
            if (!is_array($afterMap)) $afterMap = [];
            if ($callId === '') jsonExit(['ok' => true, 'packets' => [], 'storageEngine' => $storageEngine]);

            $call = $chatGetDoc('chat_group_calls', $callId);
            if (!is_array($call) || (string)($call['status'] ?? '') !== 'active') {
                jsonExit(['ok' => true, 'ended' => true, 'packets' => [], 'storageEngine' => $storageEngine]);
            }
            $participants = isset($call['participants']) && is_array($call['participants']) ? $call['participants'] : [];
            if (!isset($participants[$selfId])) {
                jsonExit(['ok' => false, 'error' => 'دسترسی غیرمجاز.'], 403);
            }

            $dir = $phpGroupRelayDir($callId);
            $packets = [];
            if ($dir !== '' && is_dir($dir)) {
                $nowTs = time();
                $safeSelf = $phpGroupSafeId($selfId);
                $files = @glob($dir . '/p_*.json');
                if (is_array($files)) {
                    sort($files);
                    foreach ($files as $f) {
                        $bn = basename($f);
                        if (strpos($bn, 'p_' . $safeSelf . '_') === 0) continue;
                        $raw = @file_get_contents($f);
                        if (!$raw) {
                            @unlink($f);
                            continue;
                        }
                        $p = json_decode($raw, true);
                        if (!is_array($p)) {
                            @unlink($f);
                            continue;
                        }
                        $ts = isset($p['ts']) ? (int)$p['ts'] : 0;
                        if ($ts > 0 && ($nowTs - $ts) > 12) {
                            @unlink($f);
                            continue;
                        }
                        $fromId = (string)($p['fromId'] ?? '');
                        if ($fromId === '' || $fromId === $selfId) continue;
                        $pSeq = isset($p['seq']) ? (int)$p['seq'] : 0;
                        $afterSeq = isset($afterMap[$fromId]) ? max(0, (int)$afterMap[$fromId]) : 0;
                        if ($pSeq > $afterSeq) {
                            $packets[] = $p;
                            if (count($packets) >= 18) break;
                        }
                    }
                }
            }
            jsonExit(['ok' => true, 'packets' => $packets, 'storageEngine' => $storageEngine]);
        }

        if ($action === 'chat_edit_message' && $_SERVER['REQUEST_METHOD'] === 'POST') {
            $claims = phpChatGetUserClaims($pdo, $mysqlConn);
            if (!$claims) jsonExit(['ok' => false, 'error' => 'نشست کاربری معتبر نیست.'], 401);
            $selfId = (string)$claims['profileId'];
            $settings = phpChatNormalizeSettings($chatGetDoc('app_settings', 'chat_settings'));
            $req = phpChatLoadJsonBody();
            $roomId = trim((string)($req['roomId'] ?? ''));
            $messageId = trim((string)($req['messageId'] ?? ''));
            $rawTextIn = trim((string)($req['text'] ?? ''));
            $isEncryptedMsg = phpChatIsE2eeCiphertext($rawTextIn) || !empty($req['isEncrypted']);
            $maxLen = $isEncryptedMsg ? 8000 : min(2000, max(100, (int)$settings['maxMessageLength']));
            $cleanText = mb_substr($rawTextIn, 0, $maxLen, 'UTF-8');
            if ($roomId === '' || $messageId === '' || $cleanText === '') jsonExit(['ok' => false, 'error' => 'اطلاعات نامعتبر است.'], 400);
            $msg = $chatGetDoc('chat_messages', $messageId);
            if (!is_array($msg) || (string)($msg['roomId'] ?? '') !== $roomId) jsonExit(['ok' => false, 'error' => 'پیام یافت نشد.'], 404);
            if ((string)($msg['senderId'] ?? '') !== $selfId) jsonExit(['ok' => false, 'error' => 'فقط فرستنده می‌تواند پیام را ویرایش کند.'], 403);
            $nowIso = phpChatNowIso();
            $chatSetDoc('chat_messages', $messageId, [
                'text' => $cleanText,
                'isEdited' => true,
                'isEncrypted' => $isEncryptedMsg,
                'updatedAt' => $nowIso,
            ], true);
            if (!empty($req['updateRoomPreview'])) {
                $preview = $isEncryptedMsg ? '🔒 پیام رمزگذاری‌شده' : phpChatTruncate($cleanText, 120);
                $chatSetDoc('chat_rooms', $roomId, ['lastMessageText' => $preview, 'updatedAt' => $nowIso], true);
            }
            jsonExit(['ok' => true, 'storageEngine' => $storageEngine]);
        }

        if ($action === 'chat_delete_message' && $_SERVER['REQUEST_METHOD'] === 'POST') {
            $superClaims = phpChatGetSuperAdminClaims($pdo, $mysqlConn);
            $userClaims = phpChatGetUserClaims($pdo, $mysqlConn);
            if (!$userClaims && !$superClaims) jsonExit(['ok' => false, 'error' => 'نشست کاربری معتبر نیست.'], 401);
            $settings = phpChatNormalizeSettings($chatGetDoc('app_settings', 'chat_settings'));
            if (!$superClaims && empty($settings['allowMessageDeletion'])) {
                jsonExit(['ok' => false, 'error' => 'حذف پیام توسط اعضا غیرفعال شده است.'], 403);
            }
            $req = phpChatLoadJsonBody();
            $roomId = trim((string)($req['roomId'] ?? ''));
            $messageId = trim((string)($req['messageId'] ?? ''));
            $msg = $chatGetDoc('chat_messages', $messageId);
            $room = $chatGetDoc('chat_rooms', $roomId);
            if (!is_array($msg) || !is_array($room) || (string)($msg['roomId'] ?? '') !== $roomId) {
                jsonExit(['ok' => false, 'error' => 'پیام یافت نشد.'], 404);
            }
            if (!$superClaims) {
                $selfId = (string)$userClaims['profileId'];
                $isAdmin = isset($room['adminIds']) && is_array($room['adminIds']) && in_array($selfId, $room['adminIds'], true);
                if ((string)($msg['senderId'] ?? '') !== $selfId && !$isAdmin) {
                    jsonExit(['ok' => false, 'error' => 'اجازه حذف این پیام را ندارید.'], 403);
                }
            }
            $nowIso = gmdate('c');
            $chatSetDoc('chat_messages', $messageId, ['text' => 'این پیام حذف شد.', 'isDeleted' => true, 'updatedAt' => $nowIso], true);
            jsonExit(['ok' => true, 'storageEngine' => $storageEngine]);
        }

        if ($action === 'chat_react_message' && $_SERVER['REQUEST_METHOD'] === 'POST') {
            $claims = phpChatGetUserClaims($pdo, $mysqlConn);
            if (!$claims) jsonExit(['ok' => false, 'error' => 'نشست کاربری معتبر نیست.'], 401);
            $selfId = (string)$claims['profileId'];
            $req = phpChatLoadJsonBody();
            $roomId = trim((string)($req['roomId'] ?? ''));
            $messageId = trim((string)($req['messageId'] ?? ''));
            $emoji = mb_substr(trim((string)($req['emoji'] ?? '')), 0, 16, 'UTF-8');
            if ($roomId === '' || $messageId === '' || $emoji === '') jsonExit(['ok' => false, 'error' => 'درخواست نامعتبر است.'], 400);
            $room = $chatGetDoc('chat_rooms', $roomId);
            $msg = $chatGetDoc('chat_messages', $messageId);
            if (!is_array($room) || !is_array($msg) || (string)($msg['roomId'] ?? '') !== $roomId) jsonExit(['ok' => false, 'error' => 'پیام یافت نشد.'], 404);
            if (!isset($room['participantIds']) || !is_array($room['participantIds']) || !in_array($selfId, $room['participantIds'], true)) {
                jsonExit(['ok' => false, 'error' => 'عضو گفتگو نیستید.'], 403);
            }
            $reactions = isset($msg['reactions']) && is_array($msg['reactions']) ? $msg['reactions'] : [];
            $list = isset($reactions[$emoji]) && is_array($reactions[$emoji]) ? array_values(array_unique(array_map('strval', $reactions[$emoji]))) : [];
            $pos = array_search($selfId, $list, true);
            if ($pos !== false) {
                array_splice($list, $pos, 1);
            } elseif (count($reactions) < 12 || isset($reactions[$emoji])) {
                $list[] = $selfId;
            }
            if (!empty($list)) $reactions[$emoji] = $list;
            else unset($reactions[$emoji]);
            $chatSetDoc('chat_messages', $messageId, ['reactions' => $reactions, 'updatedAt' => gmdate('c')], true);
            jsonExit(['ok' => true, 'reactions' => empty($reactions) ? new stdClass() : $reactions, 'storageEngine' => $storageEngine]);
        }

        if ($action === 'chat_pin_message' && $_SERVER['REQUEST_METHOD'] === 'POST') {
            $superClaims = phpChatGetSuperAdminClaims($pdo, $mysqlConn);
            $userClaims = phpChatGetUserClaims($pdo, $mysqlConn);
            if (!$userClaims && !$superClaims) jsonExit(['ok' => false, 'error' => 'نشست کاربری معتبر نیست.'], 401);
            $req = phpChatLoadJsonBody();
            $roomId = trim((string)($req['roomId'] ?? ''));
            $messageId = trim((string)($req['messageId'] ?? ''));
            $unpin = !empty($req['unpin']);
            $room = $chatGetDoc('chat_rooms', $roomId);
            if (!is_array($room)) jsonExit(['ok' => false, 'error' => 'گفتگو یافت نشد.'], 404);
            if (!$superClaims) {
                $selfId = (string)$userClaims['profileId'];
                $isAdmin = isset($room['adminIds']) && is_array($room['adminIds']) && in_array($selfId, $room['adminIds'], true);
                if (!$isAdmin && ($room['type'] ?? '') !== 'direct') jsonExit(['ok' => false, 'error' => 'فقط مدیر گروه می‌تواند پیام را سنجاق کند.'], 403);
            }
            $nowIso = gmdate('c');
            if ($unpin) {
                if ($messageId !== '') {
                    $oldMsg = $chatGetDoc('chat_messages', $messageId);
                    if (is_array($oldMsg)) $chatSetDoc('chat_messages', $messageId, ['isPinned' => false, 'updatedAt' => $nowIso], true);
                }
                $chatSetDoc('chat_rooms', $roomId, [
                    'pinnedMessageId' => '',
                    'pinnedMessageText' => '',
                    'pinnedMessageSenderName' => '',
                    'updatedAt' => $nowIso,
                ], true);
            } else {
                $prevId = trim((string)($req['previousPinnedId'] ?? ''));
                if ($prevId !== '' && $prevId !== $messageId) {
                    $pm = $chatGetDoc('chat_messages', $prevId);
                    if (is_array($pm)) $chatSetDoc('chat_messages', $prevId, ['isPinned' => false, 'updatedAt' => $nowIso], true);
                }
                $msg = $chatGetDoc('chat_messages', $messageId);
                if (!is_array($msg) || (string)($msg['roomId'] ?? '') !== $roomId) jsonExit(['ok' => false, 'error' => 'پیام یافت نشد.'], 404);
                $chatSetDoc('chat_messages', $messageId, ['isPinned' => true, 'updatedAt' => $nowIso], true);
                $chatSetDoc('chat_rooms', $roomId, [
                    'pinnedMessageId' => $messageId,
                    'pinnedMessageText' => phpChatTruncate((string)($msg['text'] ?? ''), 150),
                    'pinnedMessageSenderName' => mb_substr((string)($msg['senderName'] ?? ''), 0, 80, 'UTF-8'),
                    'updatedAt' => $nowIso,
                ], true);
            }
            jsonExit(['ok' => true, 'storageEngine' => $storageEngine]);
        }

        if ($action === 'chat_mark_read' && $_SERVER['REQUEST_METHOD'] === 'POST') {
            $claims = phpChatGetUserClaims($pdo, $mysqlConn);
            if (!$claims) jsonExit(['ok' => false, 'error' => 'نشست کاربری معتبر نیست.'], 401);
            $selfId = (string)$claims['profileId'];
            $req = phpChatLoadJsonBody();
            $roomId = trim((string)($req['roomId'] ?? ''));
            $lastReadAt = !empty($req['iso']) ? (string)$req['iso'] : gmdate('c');
            if ($roomId === '') jsonExit(['ok' => false, 'error' => 'شناسه گفتگو الزامی است.'], 400);
            $chatSetDoc('chat_read_states', phpChatReadStateDocId($roomId, $selfId), [
                'profileId' => $selfId,
                'roomId' => $roomId,
                'lastReadAt' => $lastReadAt,
            ], false);
            jsonExit(['ok' => true, 'storageEngine' => $storageEngine]);
        }

        if ($action === 'chat_update_group_members' && $_SERVER['REQUEST_METHOD'] === 'POST') {
            $superClaims = phpChatGetSuperAdminClaims($pdo, $mysqlConn);
            $userClaims = phpChatGetUserClaims($pdo, $mysqlConn);
            if (!$userClaims && !$superClaims) jsonExit(['ok' => false, 'error' => 'نشست کاربری معتبر نیست.'], 401);
            $req = phpChatLoadJsonBody();
            $roomId = trim((string)($req['roomId'] ?? ''));
            $room = $chatGetDoc('chat_rooms', $roomId);
            if (!is_array($room)) jsonExit(['ok' => false, 'error' => 'گروه یافت نشد.'], 404);
            $settings = phpChatNormalizeSettings($chatGetDoc('app_settings', 'chat_settings'));
            $maxAllowed = min(50, max(2, (int)$settings['maxGroupMembers']));
            $nextIdsRaw = isset($req['participantIds']) && is_array($req['participantIds']) ? $req['participantIds'] : [];
            $nextNames = [];
            foreach ($nextIdsRaw as $mid) {
                if (count($nextNames) >= $maxAllowed) break;
                $mStr = trim((string)$mid);
                if ($mStr === '' || isset($nextNames[$mStr])) continue;
                $mp = $chatGetDoc('chat_profiles', $mStr);
                if (is_array($mp)) $nextNames[$mStr] = mb_substr((string)($mp['displayName'] ?? ''), 0, 80, 'UTF-8');
            }
            $participantIds = array_keys($nextNames);
            if (empty($participantIds)) jsonExit(['ok' => false, 'error' => 'حداقل یک عضو باید باقی بماند.'], 400);

            $selfId = $userClaims ? (string)$userClaims['profileId'] : 'super_admin';
            $selfName = 'مدیر';
            if ($userClaims) {
                $me = $chatGetDoc('chat_profiles', $selfId);
                if (is_array($me)) $selfName = mb_substr((string)($me['displayName'] ?? ''), 0, 80, 'UTF-8');
                $isRoomAdmin = isset($room['adminIds']) && is_array($room['adminIds']) && in_array($selfId, $room['adminIds'], true);
                $isSelfLeave = !in_array($selfId, $participantIds, true) && count($participantIds) === count($room['participantIds'] ?? []) - 1;
                if (!$isRoomAdmin && !$isSelfLeave && !$superClaims) {
                    jsonExit(['ok' => false, 'error' => 'فقط مدیر گروه مجاز به تغییر اعضا است.'], 403);
                }
            }
            $validAdmins = array_values(array_filter(isset($room['adminIds']) && is_array($room['adminIds']) ? $room['adminIds'] : [], function($id) use ($participantIds) {
                return in_array((string)$id, $participantIds, true);
            }));
            if (empty($validAdmins)) $validAdmins = [$participantIds[0]];

            $nowIso = phpChatNowIso();
            $sysText = mb_substr(trim((string)($req['systemText'] ?? 'فهرست اعضای گروه به‌روزرسانی شد.')), 0, 300, 'UTF-8');
            $sysId = phpChatGenId('sys');
            $sysMsg = [
                'id' => $sysId,
                'roomId' => $roomId,
                'senderId' => $selfId,
                'senderName' => $selfName,
                'text' => $sysText,
                'type' => 'system',
                'createdAt' => $nowIso,
            ];
            $chatSetDoc('chat_rooms', $roomId, [
                'participantIds' => $participantIds,
                'participantNames' => $nextNames,
                'adminIds' => $validAdmins,
                'memberCount' => count($participantIds),
                'lastMessageText' => phpChatTruncate($sysText, 120),
                'lastMessageSenderName' => $selfName,
                'lastMessageSenderId' => $selfId,
                'lastMessageAt' => $nowIso,
                'updatedAt' => $nowIso,
            ], true);
            $chatSetDoc('chat_messages', $sysId, $sysMsg, false);
            jsonExit(['ok' => true, 'storageEngine' => $storageEngine]);
        }

        if ($action === 'chat_update_group_info' && $_SERVER['REQUEST_METHOD'] === 'POST') {
            $superClaims = phpChatGetSuperAdminClaims($pdo, $mysqlConn);
            $userClaims = phpChatGetUserClaims($pdo, $mysqlConn);
            if (!$userClaims && !$superClaims) jsonExit(['ok' => false, 'error' => 'نشست کاربری معتبر نیست.'], 401);
            $req = phpChatLoadJsonBody();
            $roomId = trim((string)($req['roomId'] ?? ''));
            $title = mb_substr(trim((string)($req['title'] ?? '')), 0, 100, 'UTF-8');
            $desc = mb_substr(trim((string)($req['description'] ?? '')), 0, 300, 'UTF-8');
            $room = $chatGetDoc('chat_rooms', $roomId);
            if (!is_array($room) || mb_strlen($title, 'UTF-8') < 2) jsonExit(['ok' => false, 'error' => 'اطلاعات گروه نامعتبر است.'], 400);
            if (!$superClaims) {
                $selfId = (string)$userClaims['profileId'];
                $isAdmin = isset($room['adminIds']) && is_array($room['adminIds']) && in_array($selfId, $room['adminIds'], true);
                if (!$isAdmin) jsonExit(['ok' => false, 'error' => 'فقط مدیر گروه می‌تواند اطلاعات گروه را ویرایش کند.'], 403);
            }
            $chatSetDoc('chat_rooms', $roomId, ['title' => $title, 'description' => $desc, 'updatedAt' => gmdate('c')], true);
            jsonExit(['ok' => true, 'storageEngine' => $storageEngine]);
        }

        if ($action === 'chat_archive_room' && $_SERVER['REQUEST_METHOD'] === 'POST') {
            $superClaims = phpChatGetSuperAdminClaims($pdo, $mysqlConn);
            $userClaims = phpChatGetUserClaims($pdo, $mysqlConn);
            if (!$superClaims && !$userClaims) jsonExit(['ok' => false, 'error' => 'دسترسی غیرمجاز است.'], 403);
            $req = phpChatLoadJsonBody();
            $roomId = trim((string)($req['roomId'] ?? ''));
            $archived = !empty($req['archived']);
            $room = $chatGetDoc('chat_rooms', $roomId);
            if (!is_array($room)) jsonExit(['ok' => false, 'error' => 'گفتگو یافت نشد.'], 404);
            if (!$superClaims) {
                $selfId = (string)$userClaims['profileId'];
                $isAdmin = isset($room['adminIds']) && is_array($room['adminIds']) && in_array($selfId, $room['adminIds'], true);
                if (!$isAdmin) jsonExit(['ok' => false, 'error' => 'فقط مدیر ارشد یا مدیر گروه مجاز است.'], 403);
            }
            $chatSetDoc('chat_rooms', $roomId, ['isArchived' => $archived, 'updatedAt' => gmdate('c')], true);
            jsonExit(['ok' => true, 'storageEngine' => $storageEngine]);
        }

        if ($action === 'chat_heartbeat' && $_SERVER['REQUEST_METHOD'] === 'POST') {
            $claims = phpChatGetUserClaims($pdo, $mysqlConn);
            if ($claims) {
                $nowIso = gmdate('c');
                $chatSetDoc('chat_profiles', (string)$claims['profileId'], ['lastSeenAt' => $nowIso, 'updatedAt' => $nowIso], true);
            }
            jsonExit(['ok' => true, 'storageEngine' => $storageEngine]);
        }

        jsonExit(['ok' => false, 'error' => 'Unsupported chat action'], 400);
    } catch (Exception $e) {
        if ($e->getMessage() === 'QUOTA_EXCEEDED') {
            jsonExit(['ok' => false, 'quotaExceeded' => true, 'error' => 'سهمیه روزانه رایگان خواندن اطلاعات دیتابیس پر شده است. لطفاً از دیتابیس MySQL هاست خود استفاده کنید یا منتظر بازنشانی سهمیه باشید.'], 429);
        }
        jsonExit(['ok' => false, 'error' => $e->getMessage()], 500);
    }
}

// =========================================================================
// Multi-Branch / Multi-City Cloning System APIs (branches_*, branch_*)
// Mirrors /api/branches/* on server.ts for MySQL/SQLite & Firestore hosts
// =========================================================================
if (strpos($action, 'branches_') === 0 || strpos($action, 'branch_') === 0) {
    ensureMysqlOrFailIfConfigured($pdo, $mysqlConfigured, $mysqlError);

    $brGetDoc = function($col, $id) use ($pdo) {
        return $pdo ? mysqlGetDoc($pdo, $col, $id) : fsGetDoc($col, $id);
    };
    $brSetDoc = function($col, $id, $data, $merge = false) use ($pdo) {
        if ($pdo) mysqlSetDoc($pdo, $col, $id, $data, $merge);
        else fsSetDoc($col, $id, $data, $merge);
    };
    $brDelDoc = function($col, $id) use ($pdo) {
        if ($pdo) mysqlDeleteDoc($pdo, $col, $id);
        else fsDeleteDoc($col, $id);
    };
    $brListCol = function($col) use ($pdo) {
        return $pdo ? mysqlListCollection($pdo, $col) : fsRunQueryCollection($col);
    };

    $brModules = ['charity', 'quran', 'cemetery'];
    $brDefaults = [
        'charity' => [
            'id' => 'karian',
            'module' => 'charity',
            'cityName' => 'کاریان',
            'title' => 'صندوق خیریه و قرض‌الحسنه خاندان صدیقی',
            'titleAr' => 'صندوق الخيرية والقرض الحسن لعائلة الصديقي',
            'titleEn' => 'Seddiqi Family Charity & Loan Fund',
            'regionLabel' => 'بخش مرکزی',
            'isDefault' => true,
            'hasPasscode' => true,
        ],
        'quran' => [
            'id' => 'karian',
            'module' => 'quran',
            'cityName' => 'کاریان',
            'title' => 'محفل هفتگی قرآن‌خوانی خاندان',
            'titleAr' => 'مجلس تلاوة القرآن الأسبوعي للعائلة',
            'titleEn' => 'Weekly Family Quran Gathering',
            'regionLabel' => 'بخش مرکزی',
            'isDefault' => true,
            'hasPasscode' => false,
        ],
        'cemetery' => [
            'id' => 'karian',
            'module' => 'cemetery',
            'cityName' => 'کاریان',
            'title' => 'آرامستان و مزار درگذشتگان کاریان',
            'titleAr' => 'مقبرة وأضرحة المتوفين – كاريان',
            'titleEn' => 'Karian Cemetery & Graves Map',
            'regionLabel' => 'بخش مرکزی',
            'isDefault' => true,
            'hasPasscode' => false,
            'coords' => ['lat' => 28.055825, 'lng' => 53.702447],
        ],
    ];

    $brBuildTitle = function($mod, $cityName) {
        $clean = trim((string)$cityName);
        if ($mod === 'charity') return 'صندوق خیریه و قرض‌الحسنه ' . $clean;
        if ($mod === 'quran') return 'محفل هفتگی قرآن‌خوانی ' . $clean;
        return 'آرامستان و مزار درگذشتگان ' . $clean;
    };

    $brSanitizeId = function($raw) {
        $cleaned = strtolower(preg_replace('/[^a-zA-Z0-9_-]/', '', (string)$raw));
        return substr($cleaned, 0, 28);
    };

    $brGenerateId = function($cityName) {
        $slug = strtolower(trim(preg_replace('/[^a-zA-Z0-9]+/', '_', (string)$cityName), '_'));
        $slug = substr($slug, 0, 14);
        $rand = bin2hex(random_bytes(3));
        $id = $slug !== '' ? ($slug . '_' . $rand) : ('b_' . $rand);
        return $id === 'karian' ? ('b_' . $rand) : $id;
    };

    $brPassKey = function($mod, $branchId) {
        return $mod . '__' . $branchId;
    };

    $brGetToken = function($req = null) {
        $fallback = '';
        if (is_array($req)) {
            $fallback = trim((string)($req['adminToken'] ?? ($req['branchToken'] ?? '')));
        }
        if ($fallback === '' && !empty($_SERVER['HTTP_X_BRANCH_TOKEN'])) {
            $fallback = trim((string)$_SERVER['HTTP_X_BRANCH_TOKEN']);
        }
        return getBearerTokenFromHeaders($fallback);
    };

    $brGetClaims = function($req = null) use ($pdo, $mysqlConn, $brGetToken) {
        $token = $brGetToken($req);
        if ($token === '') return null;
        $secret = phpGetAuthSecretUniversal($pdo, $mysqlConn);
        $claims = phpVerifyScopedToken($token, $secret);
        return is_array($claims) ? $claims : null;
    };

    $brIsSuperClaims = function($claims) {
        return is_array($claims)
            && (($claims['scope'] ?? '') === 'admin' || ($claims['scope'] ?? '') === 'super')
            && (($claims['role'] ?? '') === 'super');
    };

    $brIsManagerClaims = function($claims, $mod, $branchId) use ($brIsSuperClaims) {
        if (!is_array($claims)) return false;
        if ($brIsSuperClaims($claims)) return true;
        return (($claims['scope'] ?? '') === 'branch_manager')
            && ((string)($claims['module'] ?? '') === $mod)
            && ((string)($claims['branchId'] ?? '') === $branchId);
    };

    $brLoadRegistry = function() use ($brGetDoc, $brModules, $brSanitizeId, $brBuildTitle, $brPassKey) {
        $regDoc = $brGetDoc('app_settings', 'regional_branches');
        $passDoc = $brGetDoc('app_settings', 'regional_branch_passcodes');
        $rawList = (is_array($regDoc) && isset($regDoc['branches']) && is_array($regDoc['branches'])) ? $regDoc['branches'] : [];
        $passEntries = (is_array($passDoc) && isset($passDoc['entries']) && is_array($passDoc['entries'])) ? $passDoc['entries'] : [];
        $sanitized = [];
        foreach ($rawList as $b) {
            if (!is_array($b)) continue;
            $mod = (string)($b['module'] ?? '');
            $id = $brSanitizeId($b['id'] ?? '');
            if (!in_array($mod, $brModules, true) || $id === '' || $id === 'karian') continue;
            $cityName = trim((string)($b['cityName'] ?? ''));
            if ($cityName === '') $cityName = $id;
            $title = trim((string)($b['title'] ?? ''));
            if ($title === '') $title = $brBuildTitle($mod, $cityName);
            $pEntry = isset($passEntries[$brPassKey($mod, $id)]) && is_array($passEntries[$brPassKey($mod, $id)])
                ? $passEntries[$brPassKey($mod, $id)]
                : null;
            $item = [
                'id' => $id,
                'module' => $mod,
                'cityName' => $cityName,
                'title' => $title,
                'isDefault' => false,
                'hasPasscode' => $pEntry && (($pEntry['enabled'] ?? true) !== false) && !empty($pEntry['hash']),
                'clonedFromId' => (string)($b['clonedFromId'] ?? 'karian'),
            ];
            if (!empty($b['regionLabel'])) $item['regionLabel'] = trim((string)$b['regionLabel']);
            if (!empty($b['titleAr'])) $item['titleAr'] = trim((string)$b['titleAr']);
            if (!empty($b['titleEn'])) $item['titleEn'] = trim((string)$b['titleEn']);
            if (!empty($b['createdAt'])) $item['createdAt'] = $b['createdAt'];
            if (!empty($b['updatedAt'])) $item['updatedAt'] = $b['updatedAt'];
            if (isset($b['coords']) && is_array($b['coords']) && is_numeric($b['coords']['lat'] ?? null) && is_numeric($b['coords']['lng'] ?? null)) {
                $item['coords'] = ['lat' => (float)$b['coords']['lat'], 'lng' => (float)$b['coords']['lng']];
            }
            $sanitized[] = $item;
        }
        return ['branches' => $sanitized, 'passcodes' => $passEntries];
    };

    $brBuildPublicList = function($customBranches, $filterMod = '') use ($brModules, $brDefaults) {
        $mods = in_array($filterMod, $brModules, true) ? [$filterMod] : $brModules;
        $out = [];
        foreach ($mods as $m) {
            $out[] = $brDefaults[$m];
            foreach ($customBranches as $b) {
                if (($b['module'] ?? '') === $m) $out[] = $b;
            }
        }
        return $out;
    };

    try {
        if ($action === 'branches_list') {
            $filterMod = trim((string)($_GET['module'] ?? ''));
            $reg = $brLoadRegistry();
            jsonExit(['ok' => true, 'branches' => $brBuildPublicList($reg['branches'], $filterMod), 'storageEngine' => $storageEngine]);
        }

        if ($action === 'branches_save' && $_SERVER['REQUEST_METHOD'] === 'POST') {
            $req = phpChatLoadJsonBody();
            $claims = $brGetClaims($req);
            $secDoc = $brGetDoc('app_settings', 'security_passcodes') ?: [];
            $currentSuperPass = (string)($req['currentSuperPasscode'] ?? '');
            $hasSuperToken = $brIsSuperClaims($claims);
            $superCheck = $currentSuperPass !== '' ? phpVerifySingleSectionPasscode($secDoc, 'super', $currentSuperPass) : ['valid' => false];
            $hasSuperPass = !empty($superCheck['valid']);
            if (!$hasSuperToken && !$hasSuperPass) {
                jsonExit([
                    'ok' => false,
                    'requiresSuperAuth' => true,
                    'error' => 'برای ایجاد یا ویرایش شهر و شعبه جدید، تأیید رمز مدیر ارشد الزامی است.',
                ], 403);
            }

            $mod = trim((string)($req['module'] ?? ''));
            if (!in_array($mod, $brModules, true)) {
                jsonExit(['ok' => false, 'error' => 'بخش انتخاب‌شده نامعتبر است.'], 400);
            }
            $cityName = mb_substr(trim((string)($req['cityName'] ?? '')), 0, 60, 'UTF-8');
            if (mb_strlen($cityName, 'UTF-8') < 2) {
                jsonExit(['ok' => false, 'error' => 'نام شهر یا روستا باید حداقل ۲ کاراکتر باشد.'], 400);
            }
            $rawTitle = mb_substr(trim((string)($req['title'] ?? '')), 0, 120, 'UTF-8');
            $title = $rawTitle !== '' ? $rawTitle : $brBuildTitle($mod, $cityName);
            $regionLabel = mb_substr(trim((string)($req['regionLabel'] ?? '')), 0, 80, 'UTF-8');
            $titleAr = mb_substr(trim((string)($req['titleAr'] ?? '')), 0, 120, 'UTF-8');
            $titleEn = mb_substr(trim((string)($req['titleEn'] ?? '')), 0, 120, 'UTF-8');
            $requestedId = $brSanitizeId($req['id'] ?? '');
            if ($requestedId === 'karian') {
                jsonExit(['ok' => false, 'error' => 'شعبه اصلی کاریان از بخش مدیریت کل قابل تنظیم است.'], 400);
            }

            $nowIso = gmdate('c');
            $reg = $brLoadRegistry();
            $branches = $reg['branches'];
            $passcodes = $reg['passcodes'];
            $existingIdx = -1;
            if ($requestedId !== '') {
                foreach ($branches as $idx => $b) {
                    if ($b['module'] === $mod && $b['id'] === $requestedId) {
                        $existingIdx = $idx;
                        break;
                    }
                }
            }
            $isCreate = ($existingIdx === -1);
            $branchId = $isCreate ? (($requestedId !== '' && $requestedId !== 'karian') ? $requestedId : $brGenerateId($cityName)) : $requestedId;

            $managerPasscode = trim((string)($req['managerPasscode'] ?? ''));
            $clearPasscode = !empty($req['clearPasscode']);
            if ($managerPasscode !== '' && (mb_strlen($managerPasscode, 'UTF-8') < 4 || mb_strlen($managerPasscode, 'UTF-8') > 64)) {
                jsonExit(['ok' => false, 'error' => 'رمز مدیر شعبه باید بین ۴ تا ۶۴ کاراکتر باشد.'], 400);
            }

            $coords = null;
            if (isset($req['coords']) && is_array($req['coords']) && is_numeric($req['coords']['lat'] ?? null) && is_numeric($req['coords']['lng'] ?? null)) {
                $coords = ['lat' => (float)$req['coords']['lat'], 'lng' => (float)$req['coords']['lng']];
            } elseif (!$isCreate && isset($branches[$existingIdx]['coords'])) {
                $coords = $branches[$existingIdx]['coords'];
            }

            $record = [
                'id' => $branchId,
                'module' => $mod,
                'cityName' => $cityName,
                'title' => $title,
                'isDefault' => false,
                'clonedFromId' => $isCreate ? (string)($req['cloneFromId'] ?? 'karian') : (string)($branches[$existingIdx]['clonedFromId'] ?? 'karian'),
                'createdAt' => $isCreate ? $nowIso : ($branches[$existingIdx]['createdAt'] ?? $nowIso),
                'updatedAt' => $nowIso,
            ];
            if ($regionLabel !== '') $record['regionLabel'] = $regionLabel;
            if ($titleAr !== '') $record['titleAr'] = $titleAr;
            if ($titleEn !== '') $record['titleEn'] = $titleEn;
            if ($coords !== null) $record['coords'] = $coords;

            $pKey = $brPassKey($mod, $branchId);
            if ($clearPasscode) {
                unset($passcodes[$pKey]);
                $record['hasPasscode'] = false;
            } elseif ($managerPasscode !== '') {
                $hashed = phpHashPasswordPBKDF2($managerPasscode);
                $passcodes[$pKey] = ['enabled' => true, 'salt' => $hashed['salt'], 'hash' => $hashed['hash'], 'updatedAt' => $nowIso];
                $record['hasPasscode'] = true;
            } else {
                $prev = isset($passcodes[$pKey]) && is_array($passcodes[$pKey]) ? $passcodes[$pKey] : null;
                $record['hasPasscode'] = $prev && (($prev['enabled'] ?? true) !== false) && !empty($prev['hash']);
            }

            if ($isCreate) $branches[] = $record;
            else $branches[$existingIdx] = $record;

            $brSetDoc('app_settings', 'regional_branches', ['branches' => $branches, 'updatedAt' => $nowIso], false);
            if ($clearPasscode || $managerPasscode !== '') {
                $brSetDoc('app_settings', 'regional_branch_passcodes', ['entries' => $passcodes, 'updatedAt' => $nowIso], false);
            }

            if ($isCreate && (($req['cloneTemplate'] ?? true) !== false)) {
                if ($mod === 'charity') {
                    $baseSettings = $brGetDoc('app_settings', 'charity_fund_settings');
                    $cloned = is_array($baseSettings) ? $baseSettings : [];
                    $cloned['fundName'] = $title;
                    $cloned['fundNameAr'] = $titleAr !== '' ? $titleAr : ($cityName . ' - صندوق الخيرية والقرض الحسن');
                    $cloned['fundNameEn'] = $titleEn !== '' ? $titleEn : ($cityName . ' Charity & Loan Fund');
                    $cloned['cardNumber'] = '';
                    $cloned['shabaNumber'] = '';
                    $cloned['iban'] = '';
                    $cloned['accountNumber'] = '';
                    $cloned['accountHolderName'] = '';
                    $cloned['cardHolderName'] = '';
                    $cloned['bankName'] = '';
                    $cloned['bankPaymentUrl'] = '';
                    $cloned['secondaryPaymentUrl'] = '';
                    $cloned['paymentGatewayUrl'] = '';
                    $cloned['onlinePaymentUrl'] = '';
                    $cloned['gatewayUrl'] = '';
                    $cloned['managerPhone'] = '';
                    $cloned['managerTelegram'] = '';
                    $cloned['managerWhatsapp'] = '';
                    $cloned['updatedAt'] = $nowIso;
                    $brSetDoc('app_settings', 'charity_settings__' . $branchId, $cloned, false);
                } elseif ($mod === 'quran') {
                    $baseSession = $brGetDoc('quran_gatherings', 'current');
                    $brSetDoc('quran_gatherings', 'branch_' . $branchId, [
                        'id' => 'branch_' . $branchId,
                        'sessionNumber' => 1,
                        'title' => $title,
                        'hostName' => '',
                        'location' => $cityName,
                        'dateStr' => '',
                        'timeStr' => is_array($baseSession) ? ($baseSession['timeStr'] ?? '۱۹:۳۰') : '۱۹:۳۰',
                        'startPage' => 1,
                        'surahName' => is_array($baseSession) ? ($baseSession['surahName'] ?? 'سوره فاتحه') : 'سوره فاتحه',
                        'currentJuz' => 1,
                        'hostReportNotes' => '',
                        'participants' => [],
                        'updatedAt' => $nowIso,
                    ], false);
                } elseif ($mod === 'cemetery') {
                    $brSetDoc('app_settings', 'cemetery_meta_' . $branchId, [
                        'title' => $title,
                        'cityName' => $cityName,
                        'coords' => $coords,
                        'fileName' => '',
                        'fileType' => '',
                        'totalSize' => 0,
                        'totalChunks' => 0,
                        'pins' => [],
                        'updatedAt' => $nowIso,
                    ], false);
                }
            }

            $resp = [
                'ok' => true,
                'branch' => $record,
                'branches' => $brBuildPublicList($branches, $mod),
                'storageEngine' => $storageEngine,
            ];
            if ($hasSuperPass && !$hasSuperToken) {
                $secret = phpGetAuthSecretUniversal($pdo, $mysqlConn);
                $resp['token'] = phpSignScopedToken(['scope' => 'admin', 'role' => 'super'], $secret, 43200);
            }
            jsonExit($resp);
        }

        if ($action === 'branches_delete' && $_SERVER['REQUEST_METHOD'] === 'POST') {
            $req = phpChatLoadJsonBody();
            $claims = $brGetClaims($req);
            $secDoc = $brGetDoc('app_settings', 'security_passcodes') ?: [];
            $currentSuperPass = (string)($req['currentSuperPasscode'] ?? '');
            $hasSuperToken = $brIsSuperClaims($claims);
            $superCheck = $currentSuperPass !== '' ? phpVerifySingleSectionPasscode($secDoc, 'super', $currentSuperPass) : ['valid' => false];
            $hasSuperPass = !empty($superCheck['valid']);
            if (!$hasSuperToken && !$hasSuperPass) {
                jsonExit(['ok' => false, 'requiresSuperAuth' => true, 'error' => 'فقط مدیر ارشد مجاز به حذف شعبه است.'], 403);
            }
            $mod = trim((string)($req['module'] ?? ''));
            $branchId = $brSanitizeId($req['branchId'] ?? '');
            if (!in_array($mod, $brModules, true) || $branchId === '' || $branchId === 'karian') {
                jsonExit(['ok' => false, 'error' => 'شعبه اصلی کاریان قابل حذف نیست.'], 400);
            }
            $reg = $brLoadRegistry();
            $nextBranches = [];
            foreach ($reg['branches'] as $b) {
                if (!($b['module'] === $mod && $b['id'] === $branchId)) $nextBranches[] = $b;
            }
            $passcodes = $reg['passcodes'];
            unset($passcodes[$brPassKey($mod, $branchId)]);
            $nowIso = gmdate('c');
            $brSetDoc('app_settings', 'regional_branches', ['branches' => $nextBranches, 'updatedAt' => $nowIso], false);
            $brSetDoc('app_settings', 'regional_branch_passcodes', ['entries' => $passcodes, 'updatedAt' => $nowIso], false);
            $resp = ['ok' => true, 'branches' => $brBuildPublicList($nextBranches, $mod), 'storageEngine' => $storageEngine];
            if ($hasSuperPass && !$hasSuperToken) {
                $secret = phpGetAuthSecretUniversal($pdo, $mysqlConn);
                $resp['token'] = phpSignScopedToken(['scope' => 'admin', 'role' => 'super'], $secret, 43200);
            }
            jsonExit($resp);
        }

        if ($action === 'branches_verify_passcode' && $_SERVER['REQUEST_METHOD'] === 'POST') {
            $req = phpChatLoadJsonBody();
            $mod = trim((string)($req['module'] ?? ''));
            $branchId = $brSanitizeId($req['branchId'] ?? '');
            $passcode = trim((string)($req['passcode'] ?? ''));
            if (!in_array($mod, $brModules, true) || $branchId === '') {
                jsonExit(['ok' => false, 'error' => 'اطلاعات شعبه نامعتبر است.'], 400);
            }
            $secret = phpGetAuthSecretUniversal($pdo, $mysqlConn);
            $secDoc = $brGetDoc('app_settings', 'security_passcodes') ?: [];
            if ($passcode !== '') {
                $superCheck = phpVerifySingleSectionPasscode($secDoc, 'super', $passcode);
                if (!empty($superCheck['valid'])) {
                    jsonExit([
                        'ok' => true,
                        'role' => 'super',
                        'token' => phpSignScopedToken(['scope' => 'branch_manager', 'module' => $mod, 'branchId' => $branchId, 'role' => 'super'], $secret, 43200),
                    ]);
                }
            }
            $reg = $brLoadRegistry();
            $pKey = $brPassKey($mod, $branchId);
            $entry = isset($reg['passcodes'][$pKey]) && is_array($reg['passcodes'][$pKey]) ? $reg['passcodes'][$pKey] : null;
            if (!$entry || (($entry['enabled'] ?? true) === false) || empty($entry['hash']) || empty($entry['salt'])) {
                jsonExit(['ok' => false, 'error' => 'برای این شعبه رمز مدیریتی جداگانه تعیین نشده است؛ با رمز مدیر ارشد وارد شوید.'], 403);
            }
            if (!phpVerifyPasswordPBKDF2($passcode, (string)$entry['salt'], (string)$entry['hash'])) {
                jsonExit(['ok' => false, 'error' => 'رمز عبور مدیر این شعبه نادرست است.'], 403);
            }
            jsonExit([
                'ok' => true,
                'role' => 'branch_manager',
                'token' => phpSignScopedToken(['scope' => 'branch_manager', 'module' => $mod, 'branchId' => $branchId, 'role' => 'branch_manager'], $secret, 43200),
            ]);
        }

        if ($action === 'branch_data') {
            $mod = trim((string)($_GET['module'] ?? ''));
            $branchId = $brSanitizeId($_GET['branchId'] ?? '');
            if (!in_array($mod, $brModules, true) || $branchId === '' || $branchId === 'karian') {
                jsonExit(['ok' => false, 'error' => 'Invalid branch module or id'], 400);
            }
            $claims = $brGetClaims();
            $isManager = $brIsManagerClaims($claims, $mod, $branchId);

            if ($mod === 'charity') {
                $settings = $brGetDoc('app_settings', 'charity_settings__' . $branchId) ?: [];
                $rawMembers = $brListCol('charity_m_' . $branchId);
                $rawTxs = $brListCol('charity_tx_' . $branchId);
                $rawLoans = $brListCol('charity_l_' . $branchId);
                $members = [];
                foreach ($rawMembers as $i) {
                    $d = is_array($i['data'] ?? null) ? $i['data'] : [];
                    $d['id'] = $i['id'];
                    if (!$isManager) {
                        unset($d['passwordHash'], $d['passwordSalt'], $d['authHash'], $d['pin']);
                    }
                    $members[] = $d;
                }
                $transactions = [];
                foreach ($rawTxs as $i) {
                    $d = is_array($i['data'] ?? null) ? $i['data'] : [];
                    $d['id'] = $i['id'];
                    if (!$isManager && ($d['status'] ?? '') === 'pending' && !empty($d['isPrivate'])) continue;
                    $transactions[] = $d;
                }
                $loans = [];
                foreach ($rawLoans as $i) {
                    $d = is_array($i['data'] ?? null) ? $i['data'] : [];
                    $d['id'] = $i['id'];
                    if (!$isManager && empty($settings['publicReportSections']['loans']) && ($d['visibility'] ?? '') === 'private') continue;
                    $loans[] = $d;
                }
                jsonExit([
                    'ok' => true,
                    'module' => $mod,
                    'branchId' => $branchId,
                    'isManager' => $isManager,
                    'settings' => $settings,
                    'members' => $members,
                    'transactions' => $transactions,
                    'loans' => $loans,
                    'storageEngine' => $storageEngine,
                ]);
            }

            if ($mod === 'quran') {
                $session = $brGetDoc('quran_gatherings', 'branch_' . $branchId);
                $rawVols = $brListCol('quran_vol_' . $branchId);
                $rawReps = $brListCol('quran_rep_' . $branchId);
                $vols = [];
                foreach ($rawVols as $i) {
                    $d = is_array($i['data'] ?? null) ? $i['data'] : [];
                    $d['id'] = $i['id'];
                    $vols[] = $d;
                }
                $reps = [];
                foreach ($rawReps as $i) {
                    $d = is_array($i['data'] ?? null) ? $i['data'] : [];
                    $d['id'] = $i['id'];
                    $reps[] = $d;
                }
                jsonExit([
                    'ok' => true,
                    'module' => $mod,
                    'branchId' => $branchId,
                    'isManager' => $isManager,
                    'session' => $session,
                    'volunteers' => $vols,
                    'reports' => $reps,
                    'storageEngine' => $storageEngine,
                ]);
            }

            $meta = $brGetDoc('app_settings', 'cemetery_meta_' . $branchId);
            $includeMap = ((string)($_GET['includeMap'] ?? '0')) === '1';
            $mapDataUrl = '';
            if ($includeMap && is_array($meta) && (int)($meta['totalChunks'] ?? 0) > 0) {
                $rawChunks = $brListCol('cemetery_ch_' . $branchId);
                $ordered = [];
                foreach ($rawChunks as $c) {
                    $idx = isset($c['data']['index']) ? (int)$c['data']['index'] : (int)str_replace('chunk_', '', (string)$c['id']);
                    $ordered[] = ['idx' => $idx, 'chunk' => (string)($c['data']['chunk'] ?? '')];
                }
                usort($ordered, function($a, $b) { return $a['idx'] - $b['idx']; });
                foreach ($ordered as $oc) $mapDataUrl .= $oc['chunk'];
            }
            jsonExit([
                'ok' => true,
                'module' => $mod,
                'branchId' => $branchId,
                'isManager' => $isManager,
                'meta' => $meta,
                'pins' => (is_array($meta) && isset($meta['pins']) && is_array($meta['pins'])) ? $meta['pins'] : [],
                'mapDataUrl' => $mapDataUrl,
                'storageEngine' => $storageEngine,
            ]);
        }

        if ($action === 'branch_data_save' && $_SERVER['REQUEST_METHOD'] === 'POST') {
            $req = phpChatLoadJsonBody();
            $mod = trim((string)($req['module'] ?? ''));
            $branchId = $brSanitizeId($req['branchId'] ?? '');
            $kind = trim((string)($req['kind'] ?? ''));
            $id = substr(preg_replace('/[^a-zA-Z0-9_-]/', '', trim((string)($req['id'] ?? ''))), 0, 80);
            $data = (isset($req['data']) && is_array($req['data'])) ? $req['data'] : [];
            if (!in_array($mod, $brModules, true) || $branchId === '' || $branchId === 'karian') {
                jsonExit(['ok' => false, 'error' => 'Invalid branch module or id'], 400);
            }
            $claims = $brGetClaims($req);
            $isManager = $brIsManagerClaims($claims, $mod, $branchId);
            $nowIso = gmdate('c');
            $data['updatedAt'] = $nowIso;

            if ($mod === 'charity') {
                if ($kind === 'settings') {
                    if (!$isManager) jsonExit(['ok' => false, 'error' => 'نیاز به ورود مدیر شعبه دارد.'], 403);
                    $brSetDoc('app_settings', 'charity_settings__' . $branchId, $data, true);
                    jsonExit(['ok' => true]);
                }
                if ($kind === 'member') {
                    if (!$isManager) jsonExit(['ok' => false, 'error' => 'نیاز به ورود مدیر شعبه دارد.'], 403);
                    $docId = $id !== '' ? $id : ('m_' . time() . '_' . bin2hex(random_bytes(2)));
                    $data['id'] = $docId;
                    $brSetDoc('charity_m_' . $branchId, $docId, $data, true);
                    jsonExit(['ok' => true, 'id' => $docId]);
                }
                if ($kind === 'transaction') {
                    $docId = $id !== '' ? $id : ('tx_' . time() . '_' . bin2hex(random_bytes(2)));
                    if (!$isManager) $data['status'] = 'pending';
                    $data['id'] = $docId;
                    $brSetDoc('charity_tx_' . $branchId, $docId, $data, true);
                    jsonExit(['ok' => true, 'id' => $docId]);
                }
                if ($kind === 'loan') {
                    if (!$isManager) jsonExit(['ok' => false, 'error' => 'نیاز به ورود مدیر شعبه دارد.'], 403);
                    $docId = $id !== '' ? $id : ('l_' . time() . '_' . bin2hex(random_bytes(2)));
                    $data['id'] = $docId;
                    $brSetDoc('charity_l_' . $branchId, $docId, $data, true);
                    jsonExit(['ok' => true, 'id' => $docId]);
                }
            }

            if ($mod === 'quran') {
                if ($kind === 'session') {
                    $brSetDoc('quran_gatherings', 'branch_' . $branchId, $data, true);
                    jsonExit(['ok' => true]);
                }
                if ($kind === 'volunteer') {
                    $docId = $id !== '' ? $id : ('v_' . time() . '_' . bin2hex(random_bytes(2)));
                    $data['id'] = $docId;
                    $brSetDoc('quran_vol_' . $branchId, $docId, $data, true);
                    jsonExit(['ok' => true, 'id' => $docId]);
                }
                if ($kind === 'report') {
                    $docId = $id !== '' ? $id : ('r_' . time() . '_' . bin2hex(random_bytes(2)));
                    $data['id'] = $docId;
                    $brSetDoc('quran_rep_' . $branchId, $docId, $data, true);
                    jsonExit(['ok' => true, 'id' => $docId]);
                }
            }

            if ($mod === 'cemetery') {
                if (!$isManager) jsonExit(['ok' => false, 'error' => 'ویرایش نقشه و مزارهای این شعبه نیازمند رمز مدیر شعبه است.'], 403);
                if ($kind === 'meta') {
                    $brSetDoc('app_settings', 'cemetery_meta_' . $branchId, $data, true);
                    jsonExit(['ok' => true]);
                }
                if ($kind === 'chunk') {
                    $idx = (int)($data['index'] ?? 0);
                    $brSetDoc('cemetery_ch_' . $branchId, 'chunk_' . $idx, ['index' => $idx, 'chunk' => (string)($data['chunk'] ?? ''), 'updatedAt' => $nowIso], false);
                    jsonExit(['ok' => true]);
                }
                if ($kind === 'pins') {
                    $pins = (isset($data['pins']) && is_array($data['pins'])) ? $data['pins'] : [];
                    $brSetDoc('app_settings', 'cemetery_meta_' . $branchId, ['pins' => $pins, 'updatedAt' => $nowIso], true);
                    jsonExit(['ok' => true]);
                }
            }

            jsonExit(['ok' => false, 'error' => 'Unsupported branch data kind'], 400);
        }

        if ($action === 'branch_data_delete' && $_SERVER['REQUEST_METHOD'] === 'POST') {
            $req = phpChatLoadJsonBody();
            $mod = trim((string)($req['module'] ?? ''));
            $branchId = $brSanitizeId($req['branchId'] ?? '');
            $kind = trim((string)($req['kind'] ?? ''));
            $id = substr(preg_replace('/[^a-zA-Z0-9_-]/', '', trim((string)($req['id'] ?? ''))), 0, 80);
            if (!in_array($mod, $brModules, true) || $branchId === '' || $branchId === 'karian') {
                jsonExit(['ok' => false, 'error' => 'Invalid branch module or id'], 400);
            }
            $claims = $brGetClaims($req);
            if (!$brIsManagerClaims($claims, $mod, $branchId)) {
                jsonExit(['ok' => false, 'error' => 'حذف اطلاعات نیازمند ورود مدیر شعبه یا مدیر ارشد است.'], 403);
            }
            if ($mod === 'charity') {
                if ($kind === 'member') $brDelDoc('charity_m_' . $branchId, $id);
                elseif ($kind === 'transaction') $brDelDoc('charity_tx_' . $branchId, $id);
                elseif ($kind === 'loan') $brDelDoc('charity_l_' . $branchId, $id);
                else jsonExit(['ok' => false, 'error' => 'Invalid kind'], 400);
                jsonExit(['ok' => true]);
            }
            if ($mod === 'quran') {
                if ($kind === 'volunteer') $brDelDoc('quran_vol_' . $branchId, $id);
                elseif ($kind === 'report') $brDelDoc('quran_rep_' . $branchId, $id);
                else jsonExit(['ok' => false, 'error' => 'Invalid kind'], 400);
                jsonExit(['ok' => true]);
            }
            if ($mod === 'cemetery' && $kind === 'map') {
                $existing = $brListCol('cemetery_ch_' . $branchId);
                foreach ($existing as $c) $brDelDoc('cemetery_ch_' . $branchId, $c['id']);
                $brSetDoc('app_settings', 'cemetery_meta_' . $branchId, [
                    'fileName' => '',
                    'fileType' => '',
                    'totalSize' => 0,
                    'totalChunks' => 0,
                    'updatedAt' => gmdate('c'),
                ], true);
                jsonExit(['ok' => true]);
            }
            jsonExit(['ok' => false, 'error' => 'Invalid delete target'], 400);
        }

        jsonExit(['ok' => false, 'error' => 'Unsupported branch action'], 400);
    } catch (Exception $e) {
        jsonExit(['ok' => false, 'error' => $e->getMessage()], 500);
    }
}

jsonExit(['ok' => false, 'error' => 'Invalid relay request'], 400);
