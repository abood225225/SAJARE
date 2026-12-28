import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT_DIR = process.cwd();
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const DIST_UPDATE_DIR = path.join(ROOT_DIR, 'dist-update');
const VERSION_TS_PATH = path.join(ROOT_DIR, 'src', 'version.ts');
const OUT_ZIP_BASE = 'shajareh-site-upgrade-only';

const EXCLUDED_EXACT = new Set([
  'initial_data.json',
  'api/db-config.php',
  'api/db-config.example.php',
  'server.cjs',
  'server.cjs.map',
  'sitemap.xml',
  'robots.txt',
]);

const EXCLUDED_PREFIXES = [
  'api/host-storage/',
  'uploads/',
  'downloads/',
];

const ALLOWED_EXACT = new Set([
  'downloads/shajareh-sediqi-signed.apk',
]);

function readVersionInfo() {
  let version = '8.10.2';
  let buildTimestamp = '2026-12-09-1600';
  try {
    const raw = fs.readFileSync(VERSION_TS_PATH, 'utf8');
    const verMatch = raw.match(/APP_VERSION\s*=\s*['"]([^'"]+)['"]/);
    const tsMatch = raw.match(/BUILD_TIMESTAMP\s*=\s*['"]([^'"]+)['"]/);
    if (verMatch?.[1]) version = verMatch[1].trim();
    if (tsMatch?.[1]) buildTimestamp = tsMatch[1].trim();
  } catch (err) {
    console.warn('[create-update-package] Could not parse src/version.ts, using defaults:', err?.message || err);
  }
  return { version, buildTimestamp };
}

const EXCLUDED_EXTENSIONS = [
  '.zip',
  '.sqlite',
  '.sqlite3',
  '.sqlite-wal',
  '.sqlite-shm',
  '.db',
  '.db-wal',
  '.db-shm',
];

function shouldExclude(relPosix) {
  const lower = relPosix.toLowerCase();
  if (ALLOWED_EXACT.has(lower)) return false;
  if (EXCLUDED_EXACT.has(relPosix) || EXCLUDED_EXACT.has(lower)) return true;
  if (EXCLUDED_PREFIXES.some((prefix) => lower.startsWith(prefix))) return true;
  if (EXCLUDED_EXTENSIONS.some((ext) => lower.endsWith(ext))) return true;
  if (lower.includes('/host-storage/') || lower.endsWith('/db-config.php')) return true;
  return false;
}

function collectFiles(dir, baseDir = dir, results = []) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    const relPosix = path.relative(baseDir, fullPath).split(path.sep).join('/');
    if (entry.isDirectory()) {
      const dirLower = (relPosix + '/').toLowerCase();
      if (dirLower !== 'downloads/' && EXCLUDED_PREFIXES.some((prefix) => dirLower.startsWith(prefix))) {
        continue;
      }
      collectFiles(fullPath, baseDir, results);
    } else if (entry.isFile()) {
      if (!shouldExclude(relPosix)) {
        results.push({ fullPath, relPosix });
      }
    }
  }
  return results;
}

// Standard IEEE 802.3 CRC-32 lookup table
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function dosTimeAndDate(date = new Date()) {
  const year = Math.max(1980, date.getFullYear());
  const dosTime =
    ((date.getHours() & 0x1f) << 11) |
    ((date.getMinutes() & 0x3f) << 5) |
    ((date.getSeconds() >> 1) & 0x1f);
  const dosDate =
    (((year - 1980) & 0x7f) << 9) |
    (((date.getMonth() + 1) & 0x0f) << 5) |
    (date.getDate() & 0x1f);
  return { dosTime, dosDate };
}

function buildZipBuffer(fileEntries) {
  const localChunks = [];
  const centralChunks = [];
  let offset = 0;
  const { dosTime, dosDate } = dosTimeAndDate(new Date());

  for (const item of fileEntries) {
    const rawData = item.buffer;
    const nameBuf = Buffer.from(item.relPosix, 'utf8');
    const crc = crc32(rawData);
    const uncompressedSize = rawData.length;

    const useDeflate = uncompressedSize > 64;
    const compressedData = useDeflate ? zlib.deflateRawSync(rawData, { level: 6 }) : rawData;
    const method = (useDeflate && compressedData.length < rawData.length) ? 8 : 0;
    const payload = method === 8 ? compressedData : rawData;
    const compressedSize = payload.length;

    // Local file header (30 bytes + filename)
    const lfh = Buffer.alloc(30);
    lfh.writeUInt32LE(0x04034b50, 0);
    lfh.writeUInt16LE(20, 4); // version needed (2.0)
    lfh.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    lfh.writeUInt16LE(method, 8);
    lfh.writeUInt16LE(dosTime, 10);
    lfh.writeUInt16LE(dosDate, 12);
    lfh.writeUInt32LE(crc, 14);
    lfh.writeUInt32LE(compressedSize, 18);
    lfh.writeUInt32LE(uncompressedSize, 22);
    lfh.writeUInt16LE(nameBuf.length, 26);
    lfh.writeUInt16LE(0, 28); // extra len

    localChunks.push(lfh, nameBuf, payload);

    // Central directory header (46 bytes + filename)
    const cdh = Buffer.alloc(46);
    cdh.writeUInt32LE(0x02014b50, 0);
    cdh.writeUInt16LE(0x0314, 4); // Unix + 2.0
    cdh.writeUInt16LE(20, 6);
    cdh.writeUInt16LE(0x0800, 8);
    cdh.writeUInt16LE(method, 10);
    cdh.writeUInt16LE(dosTime, 12);
    cdh.writeUInt16LE(dosDate, 14);
    cdh.writeUInt32LE(crc, 16);
    cdh.writeUInt32LE(compressedSize, 20);
    cdh.writeUInt32LE(uncompressedSize, 24);
    cdh.writeUInt16LE(nameBuf.length, 28);
    cdh.writeUInt16LE(0, 30);
    cdh.writeUInt16LE(0, 32);
    cdh.writeUInt16LE(0, 34);
    cdh.writeUInt16LE(0, 36);
    cdh.writeUInt32LE(0, 38);
    cdh.writeUInt32LE(offset, 42);

    centralChunks.push(cdh, nameBuf);
    offset += 30 + nameBuf.length + payload.length;
  }

  const centralDirBuffer = Buffer.concat(centralChunks);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(fileEntries.length, 8);
  eocd.writeUInt16LE(fileEntries.length, 10);
  eocd.writeUInt32LE(centralDirBuffer.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localChunks, centralDirBuffer, eocd]);
}

function main() {
  if (!fs.existsSync(DIST_DIR)) {
    throw new Error('dist directory does not exist. Run vite build first.');
  }

  const { version, buildTimestamp } = readVersionInfo();

  // Keep dist/app-version.json synchronized with src/version.ts
  const versionManifestJson = JSON.stringify({ version, buildTimestamp }, null, 2) + '\n';
  fs.writeFileSync(path.join(DIST_DIR, 'app-version.json'), versionManifestJson, 'utf8');

  // Clean and recreate dist-update/
  fs.rmSync(DIST_UPDATE_DIR, { recursive: true, force: true });
  fs.mkdirSync(DIST_UPDATE_DIR, { recursive: true });

  const upgradeFiles = collectFiles(DIST_DIR);
  const zipInputs = [];

  for (const { fullPath, relPosix } of upgradeFiles) {
    const destPath = path.join(DIST_UPDATE_DIR, ...relPosix.split('/'));
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    const buffer = fs.readFileSync(fullPath);
    fs.writeFileSync(destPath, buffer);
    zipInputs.push({ relPosix, buffer });
  }

  const safeVersion = String(version || '').replace(/[^0-9A-Za-z._-]/g, '');
  const outZipName = safeVersion ? `${OUT_ZIP_BASE}-${safeVersion}.zip` : `${OUT_ZIP_BASE}.zip`;

  const readmeContent = [
    `راهنمای آپدیت امن سایت شجره‌نامه خانوادگی (نسخه ${version} - ${buildTimestamp})`,
    '====================================================================',
    '',
    'این پوشه / فایل ZIP فقط شامل کدهای جدید برنامه (index.html, assets, sw.js, api/cloud-relay.php, api/mysql-adapter.php) است.',
    'موارد زیر عمداً از این پکیج حذف شده‌اند تا اطلاعات، تنظیمات و فایل‌های هاست شما دست‌نخورده بمانند:',
    '  - initial_data.json',
    '  - api/db-config.php و api/db-config.example.php',
    '  - api/host-storage/ (دیتابیس داخلی SQLite هاست)',
    '  - uploads/ و downloads/ (ویدیوها و فایل‌های آپلودشده)',
    '  - sitemap.xml و robots.txt و server.cjs',
    '',
    'روش آپدیت روی هاست (cPanel یا DirectAdmin):',
    `⚠️ مهم: هنگام آپدیت هرگز پوشه dist را مستقیم آپلود نکنید؛ فقط همین فایل ${outZipName} را آپلود کنید.`,
    '۱) وارد File Manager شوید و به پوشه public_html بروید.',
    '۲) هیچ فایل یا پوشه‌ای را پاک نکنید (به‌خصوص api/db-config.php، api/host-storage، uploads، initial_data.json و دیتابیس MySQL).',
    `۳) فایل ${outZipName} را در public_html آپلود و Extract (جایگزینی روی فایل‌های هم‌نام) کنید.`,
    '۴) پس از Extract، سایت بلافاصله به نسخه جدید ارتقا می‌یابد و تمام اعضا، عکس‌ها و بخش‌های قبلی شما بدون تغییر باقی می‌مانند.',
    '',
  ].join('\n');

  const readmeBuf = Buffer.from(readmeContent, 'utf8');
  fs.writeFileSync(path.join(DIST_UPDATE_DIR, 'README_UPGRADE_FA.txt'), readmeBuf);
  zipInputs.push({ relPosix: 'README_UPGRADE_FA.txt', buffer: readmeBuf });

  const zipBuffer = buildZipBuffer(zipInputs);
  const outZipPath = path.join(DIST_UPDATE_DIR, outZipName);
  fs.writeFileSync(outZipPath, zipBuffer);

  const kb = (zipBuffer.length / 1024).toFixed(1);
  console.log(`[create-update-package] Generated dist-update/${outZipName} (${kb} KB, ${zipInputs.length} files, v${version})`);
}

main();
