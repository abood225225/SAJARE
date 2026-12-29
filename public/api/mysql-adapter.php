<?php
/**
 * Parameterized PDO MySQL Adapter for Shajareh & Charity Fund PHP Backend
 * Works on MySQL 5.6+, MySQL 8.0+, and MariaDB 10.1+ without needing external Composer packages.
 */

if (PHP_SAPI !== 'cli' && isset($_SERVER['SCRIPT_FILENAME']) && realpath(__FILE__) === realpath($_SERVER['SCRIPT_FILENAME'])) {
    http_response_code(403);
    exit('Forbidden');
}

function loadMysqlConfig() {
    $defaults = [
        'ENABLED' => false,
        'DB_HOST' => 'localhost',
        'DB_PORT' => 3306,
        'DB_NAME' => '',
        'DB_USER' => '',
        'DB_PASS' => '',
        'DB_CHARSET' => 'utf8mb4',
        'AUTH_SECRET' => '',
    ];

    $cfgPath = __DIR__ . '/db-config.php';
    if (file_exists($cfgPath) && is_readable($cfgPath)) {
        $loaded = include $cfgPath;
        if (is_array($loaded)) {
            $defaults = array_merge($defaults, $loaded);
        }
    }

    // Optional server environment variable overrides
    if (getenv('SHAJAREH_MYSQL_ENABLED') !== false) {
        $defaults['ENABLED'] = filter_var(getenv('SHAJAREH_MYSQL_ENABLED'), FILTER_VALIDATE_BOOLEAN);
    }
    foreach (['DB_HOST', 'DB_PORT', 'DB_NAME', 'DB_USER', 'DB_PASS', 'AUTH_SECRET'] as $envKey) {
        $envVal = getenv('SHAJAREH_' . $envKey);
        if ($envVal !== false && $envVal !== '') {
            $defaults[$envKey] = ($envKey === 'DB_PORT') ? (int)$envVal : (string)$envVal;
        }
    }

    return $defaults;
}

function mysqlGetDriverName(PDO $pdo) {
    try {
        return strtolower((string)$pdo->getAttribute(PDO::ATTR_DRIVER_NAME)) === 'sqlite' ? 'sqlite' : 'mysql';
    } catch (Throwable $e) {
        return 'mysql';
    }
}

function mysqlEnsureProtectedStorageDir($dirPath) {
    if (!is_dir($dirPath)) {
        if (!@mkdir($dirPath, 0750, true) && !is_dir($dirPath)) {
            return false;
        }
    }
    $htaccessPath = $dirPath . '/.htaccess';
    if (!file_exists($htaccessPath)) {
        @file_put_contents(
            $htaccessPath,
            "<IfModule mod_authz_core.c>\n  Require all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\n  Order allow,deny\n  Deny from all\n</IfModule>\n",
            LOCK_EX
        );
    }
    $indexPath = $dirPath . '/index.php';
    if (!file_exists($indexPath)) {
        @file_put_contents($indexPath, "<?php\nhttp_response_code(403);\nexit('Forbidden');\n", LOCK_EX);
    }
    return is_writable($dirPath);
}

function mysqlAutoSeedFromInitialJsonIfEmpty(PDO $pdo) {
    try {
        if (mysqlGetMeta($pdo, 'initial_seeded') === '1') {
            return;
        }
        if (mysqlCountCollection($pdo, 'members') > 0) {
            mysqlSetMeta($pdo, 'initial_seeded', '1');
            return;
        }
        $initPath = dirname(__DIR__) . '/initial_data.json';
        if (!file_exists($initPath) || !is_readable($initPath)) {
            return;
        }
        $raw = @file_get_contents($initPath);
        if (!$raw) return;
        $decoded = json_decode($raw, true);
        if (!is_array($decoded) || empty($decoded)) return;

        $pdo->beginTransaction();
        $seededCount = 0;
        foreach ($decoded as $k => $m) {
            if (!is_array($m)) continue;
            $mId = !empty($m['id']) ? (string)$m['id'] : (string)$k;
            if ($mId === '' || strlen($mId) > 191) continue;
            $m['id'] = $mId;
            mysqlSetDoc($pdo, 'members', $mId, $m, false);
            $seededCount++;
        }
        mysqlSetMeta($pdo, 'initial_seeded', '1');
        $pdo->commit();
        if ($seededCount > 0) {
            mysqlBumpRevision($pdo, 'initial_auto_seed', false);
        }
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
    }
}

function mysqlCopyAllRecords(PDO $sourcePdo, PDO $targetPdo) {
    $copiedRecords = 0;
    $copiedMeta = 0;
    $targetPdo->beginTransaction();
    try {
        $recStmt = $sourcePdo->query('SELECT collection_name, doc_id, status_idx, sort_ts, data_json, updated_at FROM shajareh_records');
        $targetDriver = mysqlGetDriverName($targetPdo);
        $insRecSql = $targetDriver === 'sqlite'
            ? 'INSERT INTO shajareh_records (collection_name, doc_id, status_idx, sort_ts, data_json, updated_at)
               VALUES (?, ?, ?, ?, ?, ?)
               ON CONFLICT(collection_name, doc_id) DO UPDATE SET
                 status_idx = excluded.status_idx,
                 sort_ts = excluded.sort_ts,
                 data_json = excluded.data_json,
                 updated_at = excluded.updated_at'
            : 'INSERT INTO shajareh_records (collection_name, doc_id, status_idx, sort_ts, data_json, updated_at)
               VALUES (?, ?, ?, ?, ?, ?)
               ON DUPLICATE KEY UPDATE
                 status_idx = VALUES(status_idx),
                 sort_ts = VALUES(sort_ts),
                 data_json = VALUES(data_json),
                 updated_at = VALUES(updated_at)';
        $insRec = $targetPdo->prepare($insRecSql);
        if ($recStmt) {
            while ($row = $recStmt->fetch(PDO::FETCH_ASSOC)) {
                $insRec->execute([
                    (string)$row['collection_name'],
                    (string)$row['doc_id'],
                    (string)($row['status_idx'] ?? ''),
                    (string)($row['sort_ts'] ?? ''),
                    (string)$row['data_json'],
                    (string)($row['updated_at'] ?: gmdate('Y-m-d H:i:s')),
                ]);
                $copiedRecords++;
            }
        }

        $metaStmt = $sourcePdo->query('SELECT meta_key, meta_value, updated_at FROM shajareh_meta');
        $insMetaSql = $targetDriver === 'sqlite'
            ? 'INSERT INTO shajareh_meta (meta_key, meta_value, updated_at)
               VALUES (?, ?, ?)
               ON CONFLICT(meta_key) DO UPDATE SET meta_value = excluded.meta_value, updated_at = excluded.updated_at'
            : 'INSERT INTO shajareh_meta (meta_key, meta_value, updated_at)
               VALUES (?, ?, ?)
               ON DUPLICATE KEY UPDATE meta_value = VALUES(meta_value), updated_at = VALUES(updated_at)';
        $insMeta = $targetPdo->prepare($insMetaSql);
        if ($metaStmt) {
            while ($row = $metaStmt->fetch(PDO::FETCH_ASSOC)) {
                $insMeta->execute([
                    (string)$row['meta_key'],
                    (string)$row['meta_value'],
                    (string)($row['updated_at'] ?: gmdate('Y-m-d H:i:s')),
                ]);
                $copiedMeta++;
            }
        }

        $targetPdo->commit();
    } catch (Throwable $e) {
        if ($targetPdo->inTransaction()) {
            $targetPdo->rollBack();
        }
        throw $e;
    }
    return ['records' => $copiedRecords, 'meta' => $copiedMeta];
}

function mysqlTryConnect($allowCreateSqlite = false) {
    static $cached = null;
    if ($cached !== null && (!$allowCreateSqlite || $cached['pdo'] !== null || !empty($cached['configured']))) {
        return $cached;
    }

    $config = loadMysqlConfig();
    if (empty($config['ENABLED']) || empty($config['DB_NAME']) || empty($config['DB_USER'])) {
        // Only attach host-local SQLite automatically when an existing DB already holds saved data
        // (or when an admin explicitly triggers import_backup with $allowCreateSqlite = true).
        // Never silently create & seed from stale initial_data.json on upgrade, which would hijack
        // Firestore/browser data and overwrite newly added members and chosen photos.
        if (class_exists('PDO') && in_array('sqlite', PDO::getAvailableDrivers(), true)) {
            $storageDir = __DIR__ . '/host-storage';
            $sqlitePath = $storageDir . '/shajareh.sqlite';
            $sqliteExists = is_file($sqlitePath) && is_readable($sqlitePath) && @filesize($sqlitePath) > 0;
            if ($sqliteExists || $allowCreateSqlite) {
                $dirOk = $sqliteExists ? is_writable($storageDir) || is_writable($sqlitePath) : mysqlEnsureProtectedStorageDir($storageDir);
                if ($dirOk) {
                    try {
                        $pdo = new PDO('sqlite:' . $sqlitePath, null, null, [
                            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                            PDO::ATTR_EMULATE_PREPARES => false,
                        ]);
                        @chmod($sqlitePath, 0640);
                        try { $pdo->exec('PRAGMA busy_timeout = 5000'); } catch (Throwable $e) {}
                        // Flush any pre-existing WAL entries directly into shajareh.sqlite, then use DELETE mode
                        // so 100% of records/photos live inside the single .sqlite file with zero orphaned -wal loss.
                        try { $pdo->exec('PRAGMA wal_checkpoint(FULL)'); } catch (Throwable $e) {}
                        try { $pdo->exec('PRAGMA journal_mode = DELETE'); } catch (Throwable $e) {}
                        try { $pdo->exec('PRAGMA synchronous = FULL'); } catch (Throwable $e) {}

                        mysqlEnsureSchema($pdo);
                        $memberCount = 0;
                        try { $memberCount = mysqlCountCollection($pdo, 'members'); } catch (Throwable $e) {}

                        if ($memberCount > 0 || $allowCreateSqlite) {
                            if ($memberCount > 0 && mysqlGetMeta($pdo, 'initial_seeded') !== '1') {
                                try { mysqlSetMeta($pdo, 'initial_seeded', '1'); } catch (Throwable $e) {}
                            }
                            $cached = [
                                'pdo' => $pdo,
                                'driver' => 'sqlite',
                                'sqlitePath' => $sqlitePath,
                                'config' => $config,
                                'configured' => false,
                                'memberCount' => $memberCount,
                                'error' => null,
                            ];
                            return $cached;
                        }
                    } catch (Throwable $e) {
                        // Fall through cleanly if host filesystem disallows SQLite
                    }
                }
            }
        }
        $cached = ['pdo' => null, 'driver' => null, 'sqlitePath' => null, 'config' => $config, 'configured' => false, 'memberCount' => 0, 'error' => null];
        return $cached;
    }

    if (!class_exists('PDO')) {
        $cached = ['pdo' => null, 'driver' => null, 'sqlitePath' => null, 'config' => $config, 'configured' => true, 'error' => 'PHP PDO extension is not enabled'];
        return $cached;
    }

    try {
        $host = trim((string)($config['DB_HOST'] ?: 'localhost'));
        $port = max(1, (int)($config['DB_PORT'] ?: 3306));
        $dbName = trim((string)$config['DB_NAME']);
        $charset = preg_replace('/[^a-zA-Z0-9_]/', '', (string)($config['DB_CHARSET'] ?: 'utf8mb4')) ?: 'utf8mb4';
        $dsn = sprintf('mysql:host=%s;port=%d;dbname=%s;charset=%s', $host, $port, $dbName, $charset);

        $pdo = new PDO($dsn, (string)$config['DB_USER'], (string)($config['DB_PASS'] ?? ''), [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);

        mysqlEnsureSchema($pdo);
        $cached = ['pdo' => $pdo, 'driver' => 'mysql', 'sqlitePath' => null, 'config' => $config, 'configured' => true, 'error' => null];
        return $cached;
    } catch (Throwable $e) {
        $cached = [
            'pdo' => null,
            'driver' => null,
            'sqlitePath' => null,
            'config' => $config,
            'configured' => true,
            'error' => substr($e->getMessage(), 0, 220),
        ];
        return $cached;
    }
}

function mysqlEnsureSchema(PDO $pdo) {
    static $initialized = [];
    $connKey = function_exists('spl_object_id') ? spl_object_id($pdo) : 1;
    if (!empty($initialized[$connKey])) return;

    if (mysqlGetDriverName($pdo) === 'sqlite') {
        $pdo->exec(
            "CREATE TABLE IF NOT EXISTS shajareh_records (
                collection_name TEXT NOT NULL,
                doc_id TEXT NOT NULL,
                status_idx TEXT NOT NULL DEFAULT '',
                sort_ts TEXT NOT NULL DEFAULT '',
                data_json TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                PRIMARY KEY (collection_name, doc_id)
            )"
        );
        $pdo->exec("CREATE INDEX IF NOT EXISTS idx_shajareh_col_status ON shajareh_records (collection_name, status_idx)");
        $pdo->exec("CREATE INDEX IF NOT EXISTS idx_shajareh_col_sort ON shajareh_records (collection_name, sort_ts)");
        $pdo->exec(
            "CREATE TABLE IF NOT EXISTS shajareh_meta (
                meta_key TEXT NOT NULL PRIMARY KEY,
                meta_value TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )"
        );
    } else {
        $pdo->exec(
            "CREATE TABLE IF NOT EXISTS shajareh_records (
                collection_name VARCHAR(64) NOT NULL,
                doc_id VARCHAR(191) NOT NULL,
                status_idx VARCHAR(64) NOT NULL DEFAULT '',
                sort_ts VARCHAR(64) NOT NULL DEFAULT '',
                data_json LONGTEXT NOT NULL,
                updated_at DATETIME NOT NULL,
                PRIMARY KEY (collection_name, doc_id),
                INDEX idx_shajareh_col_status (collection_name, status_idx),
                INDEX idx_shajareh_col_sort (collection_name, sort_ts)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci"
        );

        $pdo->exec(
            "CREATE TABLE IF NOT EXISTS shajareh_meta (
                meta_key VARCHAR(128) NOT NULL,
                meta_value LONGTEXT NOT NULL,
                updated_at DATETIME NOT NULL,
                PRIMARY KEY (meta_key)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci"
        );
    }

    $initialized[$connKey] = true;
}

function mysqlJsonEncode($value) {
    $encoded = json_encode($value, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if ($encoded === false) {
        throw new Exception('JSON encoding failed for MySQL storage');
    }
    return $encoded;
}

function mysqlSafeCollectionName($col) {
    $clean = trim((string)$col);
    if (!preg_match('/^[a-zA-Z0-9_-]{1,64}$/', $clean)) {
        throw new Exception('Invalid collection identifier');
    }
    return $clean;
}

function mysqlSafeDocId($docId) {
    $clean = trim((string)$docId);
    if ($clean === '' || strlen($clean) > 191) {
        throw new Exception('Invalid document identifier');
    }
    return $clean;
}

function mysqlExtractIndexFields($col, array $data) {
    $statusIdx = '';
    $sortTs = '';
    if (($col === 'chat_messages' || $col === 'chat_read_states') && isset($data['roomId']) && is_string($data['roomId'])) {
        $statusIdx = substr(hash('sha256', trim($data['roomId'])), 0, 32);
    } elseif (isset($data['status']) && is_string($data['status'])) {
        $statusIdx = substr(trim($data['status']), 0, 64);
    }
    if ($col === 'change_proposals') {
        $sortTs = isset($data['timestamp']) ? substr(trim((string)$data['timestamp']), 0, 64) : gmdate('c');
    } elseif (isset($data['createdAt'])) {
        $sortTs = substr(trim((string)$data['createdAt']), 0, 64);
    } elseif (isset($data['joinedAt'])) {
        $sortTs = substr(trim((string)$data['joinedAt']), 0, 64);
    } elseif (isset($data['updatedAt'])) {
        $sortTs = substr(trim((string)$data['updatedAt']), 0, 64);
    }
    return [$statusIdx, $sortTs];
}

function mysqlGetDoc(PDO $pdo, $col, $docId) {
    $safeCol = mysqlSafeCollectionName($col);
    $safeId = mysqlSafeDocId($docId);
    $stmt = $pdo->prepare('SELECT data_json FROM shajareh_records WHERE collection_name = ? AND doc_id = ? LIMIT 1');
    $stmt->execute([$safeCol, $safeId]);
    $row = $stmt->fetch();
    if (!$row || !isset($row['data_json'])) return null;
    $decoded = json_decode($row['data_json'], true);
    return is_array($decoded) ? $decoded : null;
}

function mysqlSetDoc(PDO $pdo, $col, $docId, array $data, $merge = false) {
    $safeCol = mysqlSafeCollectionName($col);
    $safeId = mysqlSafeDocId($docId);

    $finalData = $data;
    if ($merge) {
        $existing = mysqlGetDoc($pdo, $safeCol, $safeId);
        if (is_array($existing)) {
            $finalData = array_merge($existing, $data);
        }
    }

    [$statusIdx, $sortTs] = mysqlExtractIndexFields($safeCol, $finalData);
    $json = mysqlJsonEncode($finalData);
    $nowSql = gmdate('Y-m-d H:i:s');

    if (mysqlGetDriverName($pdo) === 'sqlite') {
        $stmt = $pdo->prepare(
            'INSERT INTO shajareh_records (collection_name, doc_id, status_idx, sort_ts, data_json, updated_at)
             VALUES (?, ?, ?, ?, ?, ?)
             ON CONFLICT(collection_name, doc_id) DO UPDATE SET
               status_idx = excluded.status_idx,
               sort_ts = excluded.sort_ts,
               data_json = excluded.data_json,
               updated_at = excluded.updated_at'
        );
    } else {
        $stmt = $pdo->prepare(
            'INSERT INTO shajareh_records (collection_name, doc_id, status_idx, sort_ts, data_json, updated_at)
             VALUES (?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
               status_idx = VALUES(status_idx),
               sort_ts = VALUES(sort_ts),
               data_json = VALUES(data_json),
               updated_at = VALUES(updated_at)'
        );
    }
    $stmt->execute([$safeCol, $safeId, $statusIdx, $sortTs, $json, $nowSql]);
}

function mysqlDeleteDoc(PDO $pdo, $col, $docId) {
    $safeCol = mysqlSafeCollectionName($col);
    $safeId = mysqlSafeDocId($docId);
    $stmt = $pdo->prepare('DELETE FROM shajareh_records WHERE collection_name = ? AND doc_id = ?');
    $stmt->execute([$safeCol, $safeId]);
}

function mysqlListCollection(PDO $pdo, $col) {
    $safeCol = mysqlSafeCollectionName($col);
    $stmt = $pdo->prepare('SELECT doc_id, data_json FROM shajareh_records WHERE collection_name = ?');
    $stmt->execute([$safeCol]);
    $out = [];
    while ($row = $stmt->fetch()) {
        $decoded = json_decode($row['data_json'], true);
        if (is_array($decoded)) {
            $out[] = ['id' => (string)$row['doc_id'], 'data' => $decoded];
        }
    }
    return $out;
}

function mysqlListCollectionByStatusIdx(PDO $pdo, $col, $statusIdx) {
    $safeCol = mysqlSafeCollectionName($col);
    $safeIdx = substr(trim((string)$statusIdx), 0, 64);
    $stmt = $pdo->prepare('SELECT doc_id, data_json FROM shajareh_records WHERE collection_name = ? AND status_idx = ? ORDER BY sort_ts ASC');
    $stmt->execute([$safeCol, $safeIdx]);
    $out = [];
    while ($row = $stmt->fetch()) {
        $decoded = json_decode($row['data_json'], true);
        if (is_array($decoded)) {
            $out[] = ['id' => (string)$row['doc_id'], 'data' => $decoded];
        }
    }
    return $out;
}

function mysqlDeleteCollectionByStatusIdx(PDO $pdo, $col, $statusIdx) {
    $safeCol = mysqlSafeCollectionName($col);
    $safeIdx = substr(trim((string)$statusIdx), 0, 64);
    $stmt = $pdo->prepare('DELETE FROM shajareh_records WHERE collection_name = ? AND status_idx = ?');
    $stmt->execute([$safeCol, $safeIdx]);
}

function mysqlCountCollection(PDO $pdo, $col) {
    $safeCol = mysqlSafeCollectionName($col);
    $stmt = $pdo->prepare('SELECT COUNT(*) AS cnt FROM shajareh_records WHERE collection_name = ?');
    $stmt->execute([$safeCol]);
    $row = $stmt->fetch();
    return $row ? (int)$row['cnt'] : 0;
}

function mysqlClearCollection(PDO $pdo, $col) {
    $safeCol = mysqlSafeCollectionName($col);
    $stmt = $pdo->prepare('DELETE FROM shajareh_records WHERE collection_name = ?');
    $stmt->execute([$safeCol]);
}

function mysqlTryInsertDocIfAbsent(PDO $pdo, $col, $docId, array $data) {
    $safeCol = mysqlSafeCollectionName($col);
    $safeId = mysqlSafeDocId($docId);
    [$statusIdx, $sortTs] = mysqlExtractIndexFields($safeCol, $data);
    $json = mysqlJsonEncode($data);
    $nowSql = gmdate('Y-m-d H:i:s');
    try {
        $stmt = $pdo->prepare(
            'INSERT INTO shajareh_records (collection_name, doc_id, status_idx, sort_ts, data_json, updated_at)
             VALUES (?, ?, ?, ?, ?, ?)'
        );
        $stmt->execute([$safeCol, $safeId, $statusIdx, $sortTs, $json, $nowSql]);
        return true;
    } catch (PDOException $e) {
        $sqlState = (string)$e->getCode();
        $errInfo = is_array($e->errorInfo ?? null) ? $e->errorInfo : [];
        $driverCode = isset($errInfo[1]) ? (int)$errInfo[1] : 0;
        $msg = strtolower((string)$e->getMessage());
        if (
            $sqlState === '23000' ||
            $sqlState === '23505' ||
            $driverCode === 1062 ||
            $driverCode === 19 ||
            strpos($msg, 'duplicate') !== false ||
            strpos($msg, 'unique constraint') !== false
        ) {
            return false;
        }
        throw $e;
    }
}

function mysqlBatchGetDocs(PDO $pdo, $col, array $docIds) {
    $out = [];
    if (empty($docIds)) return $out;
    $safeCol = mysqlSafeCollectionName($col);
    $cleanIds = [];
    foreach ($docIds as $id) {
        $s = trim((string)$id);
        if ($s !== '' && strlen($s) <= 191) {
            $cleanIds[$s] = $s;
        }
    }
    if (empty($cleanIds)) return $out;
    $chunks = array_chunk(array_values($cleanIds), 100);
    foreach ($chunks as $chunk) {
        $placeholders = implode(',', array_fill(0, count($chunk), '?'));
        $params = array_merge([$safeCol], $chunk);
        $stmt = $pdo->prepare(
            "SELECT doc_id, data_json FROM shajareh_records
             WHERE collection_name = ? AND doc_id IN ($placeholders)"
        );
        $stmt->execute($params);
        while ($row = $stmt->fetch()) {
            $decoded = json_decode($row['data_json'], true);
            if (is_array($decoded)) {
                $out[(string)$row['doc_id']] = $decoded;
            }
        }
    }
    return $out;
}

function mysqlBatchSetDocs(PDO $pdo, $col, array $docsById, $merge = false) {
    if (empty($docsById)) return;
    $safeCol = mysqlSafeCollectionName($col);
    $pdo->beginTransaction();
    try {
        foreach ($docsById as $id => $doc) {
            if (is_array($doc)) {
                mysqlSetDoc($pdo, $safeCol, (string)$id, $doc, $merge);
            }
        }
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }
}

function mysqlBatchDeleteDocs(PDO $pdo, $col, array $ids) {
    if (empty($ids)) return;
    $safeCol = mysqlSafeCollectionName($col);
    $pdo->beginTransaction();
    try {
        $stmt = $pdo->prepare('DELETE FROM shajareh_records WHERE collection_name = ? AND doc_id = ?');
        foreach ($ids as $id) {
            $cleanId = trim((string)$id);
            if ($cleanId !== '' && strlen($cleanId) <= 191) {
                $stmt->execute([$safeCol, $cleanId]);
            }
        }
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }
}

function mysqlListPendingProposals(PDO $pdo) {
    $stmt = $pdo->prepare(
        "SELECT doc_id, data_json FROM shajareh_records
         WHERE collection_name = 'change_proposals' AND status_idx = 'pending'
         ORDER BY sort_ts DESC"
    );
    $stmt->execute();
    $out = [];
    while ($row = $stmt->fetch()) {
        $decoded = json_decode($row['data_json'], true);
        if (is_array($decoded)) {
            $out[] = ['id' => (string)$row['doc_id'], 'data' => $decoded];
        }
    }
    return $out;
}

function mysqlListRecentProposals(PDO $pdo, $limit = 100) {
    $lim = max(1, min(500, (int)$limit));
    $stmt = $pdo->prepare(
        "SELECT doc_id, data_json FROM shajareh_records
         WHERE collection_name = 'change_proposals'
         ORDER BY sort_ts DESC
         LIMIT ?"
    );
    $stmt->bindValue(1, $lim, PDO::PARAM_INT);
    $stmt->execute();
    $out = [];
    while ($row = $stmt->fetch()) {
        $decoded = json_decode($row['data_json'], true);
        if (is_array($decoded)) {
            $out[] = ['id' => (string)$row['doc_id'], 'data' => $decoded];
        }
    }
    return $out;
}

function mysqlListPendingAndRecentProposals(PDO $pdo, $limit = 100) {
    $merged = [];
    $seen = [];
    foreach (mysqlListPendingProposals($pdo) as $item) {
        $id = (string)$item['id'];
        $seen[$id] = true;
        $merged[] = $item;
    }
    foreach (mysqlListRecentProposals($pdo, $limit) as $item) {
        $id = (string)$item['id'];
        if (!isset($seen[$id])) {
            $seen[$id] = true;
            $merged[] = $item;
        }
    }
    return $merged;
}

function mysqlGetMeta(PDO $pdo, $key) {
    $stmt = $pdo->prepare('SELECT meta_value FROM shajareh_meta WHERE meta_key = ? LIMIT 1');
    $stmt->execute([substr((string)$key, 0, 128)]);
    $row = $stmt->fetch();
    return $row ? (string)$row['meta_value'] : null;
}

function mysqlSetMeta(PDO $pdo, $key, $value) {
    if (mysqlGetDriverName($pdo) === 'sqlite') {
        $stmt = $pdo->prepare(
            'INSERT INTO shajareh_meta (meta_key, meta_value, updated_at)
             VALUES (?, ?, ?)
             ON CONFLICT(meta_key) DO UPDATE SET meta_value = excluded.meta_value, updated_at = excluded.updated_at'
        );
    } else {
        $stmt = $pdo->prepare(
            'INSERT INTO shajareh_meta (meta_key, meta_value, updated_at)
             VALUES (?, ?, ?)
             ON DUPLICATE KEY UPDATE meta_value = VALUES(meta_value), updated_at = VALUES(updated_at)'
        );
    }
    $stmt->execute([substr((string)$key, 0, 128), (string)$value, gmdate('Y-m-d H:i:s')]);
}

function mysqlGetRevisions(PDO $pdo) {
    $dataRev = mysqlGetMeta($pdo, 'data_revision');
    $settingsRev = mysqlGetMeta($pdo, 'settings_revision');
    if (!$dataRev) {
        $dataRev = 'rev_mysql_' . base_convert((string)time(), 10, 36);
        mysqlSetMeta($pdo, 'data_revision', $dataRev);
    }
    if (!$settingsRev) {
        $settingsRev = 'srev_mysql_' . base_convert((string)time(), 10, 36);
        mysqlSetMeta($pdo, 'settings_revision', $settingsRev);
    }
    return [
        'dataRevision' => $dataRev,
        'settingsRevision' => $settingsRev,
    ];
}

function mysqlBumpRevision(PDO $pdo, $reason = 'write', $settingsOnly = false) {
    $revs = mysqlGetRevisions($pdo);
    $suffix = base_convert((string)time(), 10, 36) . '_' . substr(bin2hex(random_bytes(3)), 0, 5);
    if ($settingsOnly) {
        $nextSettingsRev = 'srev_' . $suffix;
        mysqlSetMeta($pdo, 'settings_revision', $nextSettingsRev);
        $revs['settingsRevision'] = $nextSettingsRev;
    } else {
        $nextDataRev = 'rev_' . $suffix;
        mysqlSetMeta($pdo, 'data_revision', $nextDataRev);
        $revs['dataRevision'] = $nextDataRev;
    }
    return $revs;
}

function mysqlGetAuthSecret(PDO $pdo, array $config) {
    if (!empty($config['AUTH_SECRET']) && is_string($config['AUTH_SECRET']) && strlen($config['AUTH_SECRET']) >= 16) {
        return $config['AUTH_SECRET'];
    }
    $stored = mysqlGetMeta($pdo, 'auth_secret');
    if ($stored && strlen($stored) >= 32) {
        return $stored;
    }
    $generated = bin2hex(random_bytes(32));
    mysqlSetMeta($pdo, 'auth_secret', $generated);
    return $generated;
}

function mysqlSanitizeCharityMemberPublic($raw, $fallbackId = '') {
    $id = trim((string)($raw['id'] ?? $fallbackId));
    if ($id === '') return null;
    $out = [
        'id' => $id,
        'fullName' => mb_substr(trim((string)($raw['fullName'] ?? '')), 0, 120, 'UTF-8'),
        'username' => mb_substr(trim((string)($raw['username'] ?? '')), 0, 50, 'UTF-8'),
        'membershipPlan' => (isset($raw['membershipPlan']) && $raw['membershipPlan'] === 'annual') ? 'annual' : 'monthly',
        'status' => (isset($raw['status']) && ($raw['status'] === 'pending' || $raw['status'] === 'suspended')) ? $raw['status'] : 'active',
        'joinedAt' => !empty($raw['joinedAt']) ? (string)$raw['joinedAt'] : gmdate('c'),
    ];
    if (!empty($raw['linkedTreeMemberId'])) {
        $out['linkedTreeMemberId'] = substr((string)$raw['linkedTreeMemberId'], 0, 80);
    }
    if (!empty($raw['phone'])) {
        $out['phone'] = mb_substr(trim((string)$raw['phone']), 0, 40, 'UTF-8');
    }
    if (isset($raw['commitmentAmount']) && is_numeric($raw['commitmentAmount']) && $raw['commitmentAmount'] >= 0) {
        $out['commitmentAmount'] = (int)floor((float)$raw['commitmentAmount']);
    }
    if (!empty($raw['notes'])) {
        $out['notes'] = mb_substr(trim((string)$raw['notes']), 0, 400, 'UTF-8');
    }
    if (!empty($raw['updatedAt'])) {
        $out['updatedAt'] = (string)$raw['updatedAt'];
    }
    return $out;
}

function mysqlExtractPasscodeLocks($secDoc) {
    $docData = is_array($secDoc) ? $secDoc : [];
    $isEnabled = function($k) use ($docData) {
        if ($k === 'super') return true;
        if (!isset($docData[$k]) || !is_array($docData[$k])) return true;
        return !isset($docData[$k]['enabled']) || $docData[$k]['enabled'] !== false;
    };
    return [
        'super' => true,
        'editor' => $isEnabled('editor'),
        'privacy' => $isEnabled('privacy'),
        'charity' => $isEnabled('charity'),
    ];
}

function mysqlIsCharityTxConfidential($tx, $charitySettings = null) {
    if (isset($tx['isConfidential']) && is_bool($tx['isConfidential'])) {
        return $tx['isConfidential'];
    }
    $type = isset($tx['type']) ? (string)$tx['type'] : '';
    if ($type === 'charity_grant') return true;
    $maskLoans = true;
    if (
        is_array($charitySettings) &&
        isset($charitySettings['publicReportSections']) &&
        is_array($charitySettings['publicReportSections']) &&
        array_key_exists('maskLoanBorrowersInPublic', $charitySettings['publicReportSections']) &&
        $charitySettings['publicReportSections']['maskLoanBorrowersInPublic'] === false
    ) {
        $maskLoans = false;
    }
    if ($maskLoans && ($type === 'loan_disbursement' || $type === 'loan_repayment')) {
        return true;
    }
    return false;
}

function mysqlSanitizeCharityTransactionForCaller($raw, $charitySettings = null, $callerScope = null) {
    if (!is_array($raw)) return $raw;
    $isManager = is_array($callerScope) && !empty($callerScope['isManager']);
    if ($isManager) return $raw;

    $selfMemberId = is_array($callerScope) && !empty($callerScope['selfMemberId']) ? (string)$callerScope['selfMemberId'] : '';
    $txMemberId = !empty($raw['memberId']) ? (string)$raw['memberId'] : '';
    $txType = isset($raw['type']) ? (string)$raw['type'] : '';
    if ($selfMemberId !== '' && $txMemberId === $selfMemberId && $txType !== 'charity_grant') {
        return $raw;
    }

    $maskedCommittee = null;
    if (!empty($raw['investigationCommittee']) && is_array($raw['investigationCommittee'])) {
        $rc = $raw['investigationCommittee'];
        $maskedCommittee = [
            'firstApproved' => !empty($rc['firstApproved']),
            'secondApproved' => !empty($rc['secondApproved']),
        ];
        if (!empty($rc['verifiedAt'])) $maskedCommittee['verifiedAt'] = (string)$rc['verifiedAt'];
        if (!empty($rc['firstApprover'])) $maskedCommittee['firstApprover'] = (string)$rc['firstApprover'];
        if (!empty($rc['secondApprover'])) $maskedCommittee['secondApprover'] = (string)$rc['secondApprover'];
    }

    if (!mysqlIsCharityTxConfidential($raw, $charitySettings)) {
        if ($maskedCommittee !== null) {
            $raw['investigationCommittee'] = $maskedCommittee;
        }
        return $raw;
    }

    $txId = (string)($raw['id'] ?? '0000');
    $codeSource = !empty($raw['confidentialCaseCode']) ? (string)$raw['confidentialCaseCode'] : $txId;
    $code = strtoupper(substr($codeSource, -4));
    $isLoan = ($txType === 'loan_disbursement' || $txType === 'loan_repayment');
    $defaultTitle = $isLoan
        ? ($txType === 'loan_disbursement' ? 'اعطای قرض‌الحسنه به عضو (محفوظ)' : 'بازپرداخت قسط قرض‌الحسنه (محفوظ)')
        : 'کمک مومنانه و اکرام محرمانه';
    $pubTitle = !empty($raw['publicCategoryTitle']) && trim((string)$raw['publicCategoryTitle']) !== ''
        ? trim((string)$raw['publicCategoryTitle'])
        : $defaultTitle;

    $bucket = (isset($raw['fundBucket']) && ($raw['fundBucket'] === 'qard' || $raw['fundBucket'] === 'zakat'))
        ? $raw['fundBucket']
        : (in_array($txType, ['membership_dues', 'loan_disbursement', 'loan_repayment'], true) ? 'qard' : 'zakat');

    $out = [
        'id' => $txId,
        'type' => $txType !== '' ? $txType : 'charity_grant',
        'fundBucket' => $bucket,
        'amount' => max(0, (int)floor((float)($raw['amount'] ?? 0))),
        'dateStr' => (string)($raw['dateStr'] ?? ''),
        'paymentMethod' => (string)($raw['paymentMethod'] ?? 'card'),
        'status' => (string)($raw['status'] ?? 'pending'),
        'isConfidential' => true,
        'publicCategoryTitle' => $pubTitle,
        'confidentialCaseCode' => $code,
        'createdAt' => (string)($raw['createdAt'] ?? ''),
    ];
    if (!empty($raw['planAtPayment'])) $out['planAtPayment'] = $raw['planAtPayment'];
    if (!empty($raw['loanId'])) $out['loanId'] = (string)$raw['loanId'];
    if ($maskedCommittee !== null) $out['investigationCommittee'] = $maskedCommittee;
    if (!empty($raw['updatedAt'])) $out['updatedAt'] = (string)$raw['updatedAt'];
    return $out;
}

function mysqlSanitizeCharityLoanForCaller($raw, $charitySettings = null, $callerScope = null) {
    if (!is_array($raw)) return $raw;
    $isManager = is_array($callerScope) && !empty($callerScope['isManager']);
    if ($isManager) return $raw;

    $selfMemberId = is_array($callerScope) && !empty($callerScope['selfMemberId']) ? (string)$callerScope['selfMemberId'] : '';
    $borrowerId = !empty($raw['borrowerMemberId']) ? (string)$raw['borrowerMemberId'] : '';
    if ($selfMemberId !== '' && $borrowerId === $selfMemberId) {
        return $raw;
    }

    $maskLoans = true;
    if (
        is_array($charitySettings) &&
        isset($charitySettings['publicReportSections']) &&
        is_array($charitySettings['publicReportSections']) &&
        array_key_exists('maskLoanBorrowersInPublic', $charitySettings['publicReportSections']) &&
        $charitySettings['publicReportSections']['maskLoanBorrowersInPublic'] === false
    ) {
        $maskLoans = false;
    }
    $explicitFalse = isset($raw['isConfidential']) && $raw['isConfidential'] === false;
    $explicitTrue = isset($raw['isConfidential']) && $raw['isConfidential'] === true;
    $shouldMask = !$explicitFalse && ($maskLoans || $explicitTrue);
    if (!$shouldMask) return $raw;

    $loanId = (string)($raw['id'] ?? '0000');
    $codeSource = !empty($raw['confidentialCaseCode']) ? (string)$raw['confidentialCaseCode'] : $loanId;
    $code = strtoupper(substr($codeSource, -4));
    $lType = ($raw['type'] ?? '') === 'loan' ? 'loan' : (($raw['type'] ?? '') === 'grant' ? 'grant' : 'qard_al_hasan');
    $maskedTitle = $lType === 'grant'
        ? 'پرونده کمک بلاعوض #' . $code
        : ($lType === 'loan' ? 'پرونده وام #' . $code : 'پرونده قرض‌الحسنه #' . $code);
    $out = [
        'id' => $loanId,
        'borrowerName' => $maskedTitle,
        'type' => $lType,
        'principalAmount' => max(0, (int)floor((float)($raw['principalAmount'] ?? 0))),
        'paidAmount' => max(0, (int)floor((float)($raw['paidAmount'] ?? 0))),
        'installmentCount' => $lType === 'grant' ? 0 : max(1, (int)floor((float)($raw['installmentCount'] ?? 12))),
        'monthlyInstallmentAmount' => $lType === 'grant' ? 0 : max(0, (int)floor((float)($raw['monthlyInstallmentAmount'] ?? 0))),
        'startDate' => (string)($raw['startDate'] ?? ''),
        'status' => (string)($raw['status'] ?? 'requested'),
        'isConfidential' => true,
        'confidentialCaseCode' => $code,
        'createdAt' => (string)($raw['createdAt'] ?? ''),
    ];
    if (!empty($raw['updatedAt'])) $out['updatedAt'] = (string)$raw['updatedAt'];
    return $out;
}

function mysqlBuildSnapshotPayload(PDO $pdo, $includeProposals, $appVer, $buildTs, $callerScope = null) {
    $revs = mysqlGetRevisions($pdo);

    $memberItems = mysqlListCollection($pdo, 'members');
    $members = [];
    foreach ($memberItems as $item) {
        $mId = !empty($item['data']['id']) ? (string)$item['data']['id'] : $item['id'];
        if ($mId !== '') {
            $item['data']['id'] = $mId;
            $members[$mId] = $item['data'];
        }
    }

    $settings = mysqlGetDoc($pdo, 'app_settings', 'global');
    $featuresVisibility = mysqlGetDoc($pdo, 'app_settings', 'features_visibility');
    $delDoc = mysqlGetDoc($pdo, 'settings', 'deleted_manifest');
    $deletedIds = (is_array($delDoc) && isset($delDoc['deletedIds']) && is_array($delDoc['deletedIds'])) ? $delDoc['deletedIds'] : [];

    $proposals = null;
    if ($includeProposals) {
        $pList = mysqlListPendingAndRecentProposals($pdo, 100);
        $proposals = [];
        foreach ($pList as $item) {
            $item['data']['id'] = $item['id'];
            $proposals[] = $item['data'];
        }
    }

    $quranSession = mysqlGetDoc($pdo, 'quran_gatherings', 'current-session');
    $quranVolunteers = array_map(function($item) {
        $item['data']['id'] = !empty($item['data']['id']) ? $item['data']['id'] : $item['id'];
        return $item['data'];
    }, mysqlListCollection($pdo, 'quran_host_volunteers'));

    $quranReports = array_map(function($item) {
        $item['data']['id'] = !empty($item['data']['id']) ? $item['data']['id'] : $item['id'];
        return $item['data'];
    }, mysqlListCollection($pdo, 'quran_session_reports'));

    $reunionSettings = mysqlGetDoc($pdo, 'app_settings', 'reunion_settings');
    $reunionAttendees = array_map(function($item) {
        $item['data']['id'] = !empty($item['data']['id']) ? $item['data']['id'] : $item['id'];
        return $item['data'];
    }, mysqlListCollection($pdo, 'reunion_attendees'));

    $resemblanceDoc = mysqlGetDoc($pdo, 'app_settings', 'resemblance_votes');
    $resemblanceVotes = new stdClass();
    if (is_array($resemblanceDoc)) {
        $rv = [];
        foreach ($resemblanceDoc as $vk => $vv) {
            if ($vk !== 'updatedAt' && is_numeric($vv) && intval($vv) > 0) {
                $rv[(string)$vk] = intval($vv);
            }
        }
        if (!empty($rv)) $resemblanceVotes = $rv;
    }

    $secDoc = mysqlGetDoc($pdo, 'app_settings', 'security_passcodes');
    $passcodeLocks = mysqlExtractPasscodeLocks($secDoc);

    $charitySettings = mysqlGetDoc($pdo, 'app_settings', 'charity_fund_settings');
    $charityMembers = [];
    foreach (mysqlListCollection($pdo, 'charity_fund_members') as $item) {
        $pub = mysqlSanitizeCharityMemberPublic($item['data'], $item['id']);
        if ($pub) $charityMembers[] = $pub;
    }

    $charityTransactions = array_map(function($item) use ($charitySettings, $callerScope) {
        $item['data']['id'] = !empty($item['data']['id']) ? $item['data']['id'] : $item['id'];
        return mysqlSanitizeCharityTransactionForCaller($item['data'], $charitySettings, $callerScope);
    }, mysqlListCollection($pdo, 'charity_fund_transactions'));

    $charityLoans = array_map(function($item) use ($charitySettings, $callerScope) {
        $item['data']['id'] = !empty($item['data']['id']) ? $item['data']['id'] : $item['id'];
        return mysqlSanitizeCharityLoanForCaller($item['data'], $charitySettings, $callerScope);
    }, mysqlListCollection($pdo, 'charity_fund_loans'));

    $communityAdsSettings = mysqlGetDoc($pdo, 'app_settings', 'community_ads_settings');
    $communityAds = array_map(function($item) {
        $item['data']['id'] = !empty($item['data']['id']) ? $item['data']['id'] : $item['id'];
        return $item['data'];
    }, mysqlListCollection($pdo, 'community_ads'));

    $engine = mysqlGetDriverName($pdo);
    return [
        'ok' => true,
        'via' => $engine === 'sqlite' ? 'php-sqlite' : 'php-mysql',
        'storageEngine' => $engine,
        'hostStorageConnected' => true,
        'serverTime' => gmdate('c'),
        'version' => $appVer,
        'buildTimestamp' => $buildTs,
        'dataRevision' => $revs['dataRevision'],
        'settingsRevision' => $revs['settingsRevision'],
        'members' => empty($members) ? new stdClass() : $members,
        'settings' => $settings,
        'featuresVisibility' => $featuresVisibility,
        'deletedIds' => $deletedIds,
        'proposals' => $proposals,
        'quranSession' => $quranSession,
        'quranVolunteers' => $quranVolunteers,
        'quranReports' => $quranReports,
        'reunionSettings' => $reunionSettings,
        'reunionAttendees' => $reunionAttendees,
        'resemblanceVotes' => $resemblanceVotes,
        'passcodeLocks' => $passcodeLocks,
        'charitySettings' => $charitySettings,
        'charityMembers' => $charityMembers,
        'charityTransactions' => $charityTransactions,
        'charityLoans' => $charityLoans,
        'communityAdsSettings' => $communityAdsSettings,
        'communityAds' => $communityAds,
    ];
}

function mysqlImportBackupPayload(PDO $pdo, array $payload) {
    $counts = [
        'members' => 0,
        'charityMembers' => 0,
        'charityTransactions' => 0,
        'charityLoans' => 0,
        'proposals' => 0,
    ];

    $pdo->beginTransaction();
    try {
        if (!empty($payload['clearExistingMembers'])) {
            mysqlClearCollection($pdo, 'members');
        }
        if (isset($payload['members']) && is_array($payload['members'])) {
            $clearMembers = !empty($payload['clearExistingMembers']);
            foreach ($payload['members'] as $k => $m) {
                if (is_array($m)) {
                    $mId = !empty($m['id']) ? (string)$m['id'] : (string)$k;
                    if ($mId !== '') {
                        $m['id'] = $mId;
                        if (!$clearMembers) {
                            $existing = mysqlGetDoc($pdo, 'members', $mId);
                            if (is_array($existing)) {
                                foreach (['avatar', 'photoUrl', 'gravePhoto'] as $mf) {
                                    $isPlaceholder = isset($m[$mf]) && is_string($m[$mf]) && in_array($m[$mf], ['[media-preview-omitted]', '[media-omitted-in-audit]', '[omitted]'], true);
                                    if ((!array_key_exists($mf, $m) || $isPlaceholder) && isset($existing[$mf]) && $existing[$mf] !== '') {
                                        $m[$mf] = $existing[$mf];
                                    }
                                }
                                foreach (['documents', 'audioMemories', 'videoMemories'] as $af) {
                                    if (!array_key_exists($af, $m) && array_key_exists($af, $existing)) {
                                        $m[$af] = $existing[$af];
                                    }
                                }
                            }
                        }
                        mysqlSetDoc($pdo, 'members', $mId, $m, false);
                        $counts['members']++;
                    }
                }
            }
        }
        if (isset($payload['settings']) && is_array($payload['settings'])) {
            $s = $payload['settings'];
            $s['updatedAt'] = gmdate('c');
            mysqlSetDoc($pdo, 'app_settings', 'global', $s, true);
        }
        if (isset($payload['featuresVisibility']) && is_array($payload['featuresVisibility'])) {
            $fv = $payload['featuresVisibility'];
            $fv['updatedAt'] = gmdate('c');
            mysqlSetDoc($pdo, 'app_settings', 'features_visibility', $fv, true);
        }
        if (isset($payload['deletedIds']) && is_array($payload['deletedIds'])) {
            mysqlSetDoc($pdo, 'settings', 'deleted_manifest', [
                'deletedIds' => array_values(array_unique(array_map('strval', $payload['deletedIds']))),
                'updatedAt' => gmdate('c'),
            ], true);
        }
        if (isset($payload['proposals']) && is_array($payload['proposals'])) {
            foreach ($payload['proposals'] as $p) {
                if (is_array($p) && !empty($p['id'])) {
                    mysqlSetDoc($pdo, 'change_proposals', (string)$p['id'], $p, true);
                    $counts['proposals']++;
                }
            }
        }
        if (isset($payload['quranSession']) && is_array($payload['quranSession'])) {
            $qs = $payload['quranSession'];
            $qsId = !empty($qs['id']) ? (string)$qs['id'] : 'current-session';
            mysqlSetDoc($pdo, 'quran_gatherings', $qsId, $qs, false);
        }
        if (isset($payload['quranVolunteers']) && is_array($payload['quranVolunteers'])) {
            foreach ($payload['quranVolunteers'] as $v) {
                if (is_array($v) && !empty($v['id'])) {
                    mysqlSetDoc($pdo, 'quran_host_volunteers', (string)$v['id'], $v, true);
                }
            }
        }
        if (isset($payload['quranReports']) && is_array($payload['quranReports'])) {
            foreach ($payload['quranReports'] as $r) {
                if (is_array($r) && !empty($r['id'])) {
                    mysqlSetDoc($pdo, 'quran_session_reports', (string)$r['id'], $r, true);
                }
            }
        }
        if (isset($payload['reunionSettings']) && is_array($payload['reunionSettings'])) {
            $rs = $payload['reunionSettings'];
            $rs['updatedAt'] = gmdate('c');
            mysqlSetDoc($pdo, 'app_settings', 'reunion_settings', $rs, true);
        }
        if (isset($payload['reunionAttendees']) && is_array($payload['reunionAttendees'])) {
            foreach ($payload['reunionAttendees'] as $a) {
                if (is_array($a) && !empty($a['id'])) {
                    mysqlSetDoc($pdo, 'reunion_attendees', (string)$a['id'], $a, true);
                }
            }
        }
        if (isset($payload['resemblanceVotes']) && is_array($payload['resemblanceVotes'])) {
            $rv = $payload['resemblanceVotes'];
            $rv['updatedAt'] = gmdate('c');
            mysqlSetDoc($pdo, 'app_settings', 'resemblance_votes', $rv, true);
        }
        if (isset($payload['charitySettings']) && is_array($payload['charitySettings'])) {
            $cs = $payload['charitySettings'];
            $cs['updatedAt'] = gmdate('c');
            mysqlSetDoc($pdo, 'app_settings', 'charity_fund_settings', $cs, true);
        }
        if (isset($payload['charityMembers']) && is_array($payload['charityMembers'])) {
            foreach ($payload['charityMembers'] as $cm) {
                if (is_array($cm) && !empty($cm['id'])) {
                    mysqlSetDoc($pdo, 'charity_fund_members', (string)$cm['id'], $cm, true);
                    $counts['charityMembers']++;
                }
            }
        }
        if (isset($payload['charityTransactions']) && is_array($payload['charityTransactions'])) {
            foreach ($payload['charityTransactions'] as $ct) {
                if (is_array($ct) && !empty($ct['id'])) {
                    mysqlSetDoc($pdo, 'charity_fund_transactions', (string)$ct['id'], $ct, true);
                    $counts['charityTransactions']++;
                }
            }
        }
        if (isset($payload['charityLoans']) && is_array($payload['charityLoans'])) {
            foreach ($payload['charityLoans'] as $cl) {
                if (is_array($cl) && !empty($cl['id'])) {
                    mysqlSetDoc($pdo, 'charity_fund_loans', (string)$cl['id'], $cl, true);
                    $counts['charityLoans']++;
                }
            }
        }
        if (isset($payload['securityPasscodes']) && is_array($payload['securityPasscodes'])) {
            mysqlSetDoc($pdo, 'app_settings', 'security_passcodes', $payload['securityPasscodes'], true);
        }

        mysqlSetMeta($pdo, 'initial_seeded', '1');
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }

    $revs = mysqlBumpRevision($pdo, 'import_backup', false);
    mysqlBumpRevision($pdo, 'import_backup_settings', true);
    return ['counts' => $counts, 'revisions' => $revs];
}
