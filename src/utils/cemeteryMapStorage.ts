/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AppLanguage } from '../types';

// Persistent IndexedDB & Local Storage Manager for Cemetery Map (Images & PDFs)
// Handles large files (PDFs, High-Res Maps) without hitting Firestore 1MB or localStorage 5MB quota limits.

const DB_NAME = 'shajareh_cemetery_db_v1';
const STORE_NAME = 'cemetery_map_store';
const RECORD_KEY = 'current_cemetery_map';

export interface CemeteryMapRecord {
  url: string; // Base64 Data URL or Web URL
  fileType: 'image' | 'pdf';
  fileName: string;
  fileSize?: string;
  fileSizeBytes?: number;
  updatedAt: string;
}

const SENTINEL_REFS = new Set([
  '__INDEXED_DB_PDF__',
  '__INDEXED_DB_IMG__',
  '__INDEXED_DB_STORED__',
  '__CLOUD_CHUNKED_PDF__',
  '__CLOUD_CHUNKED_IMG__',
]);

export function isSentinelMapRef(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false;
  const t = url.trim();
  return SENTINEL_REFS.has(t) || (t.startsWith('__') && t.endsWith('__'));
}

export function isPdf(urlOrData?: string | null, mimeOrName?: string | null): boolean {
  if (!urlOrData && !mimeOrName) return false;
  const s = (urlOrData || '').trim().toLowerCase();
  const m = (mimeOrName || '').trim().toLowerCase();
  if (m === 'pdf' || m.includes('pdf') || m.endsWith('.pdf')) return true;
  if (s === '__indexed_db_pdf__' || s === '__cloud_chunked_pdf__') return true;
  if (s.startsWith('data:application/pdf')) return true;
  if (s.startsWith('data:') && s.slice(0, 64).includes('pdf')) return true;
  const cleanUrl = s.split('#')[0].split('?')[0];
  if (cleanUrl.endsWith('.pdf')) return true;
  return false;
}

/**
 * Safely converts a base64 Data URL into raw bytes (Uint8Array) and detected MIME type.
 */
export function dataUrlToBytes(dataUrl: string): { bytes: Uint8Array; mimeType: string } | null {
  if (!dataUrl || !dataUrl.startsWith('data:')) return null;
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return null;

  const header = dataUrl.slice(0, commaIdx);
  const body = dataUrl.slice(commaIdx + 1);
  const mimeMatch = header.match(/^data:([^;]+)/i);
  const mimeType = mimeMatch ? mimeMatch[1] : 'application/pdf';

  if (header.toLowerCase().includes(';base64')) {
    const cleanB64 = body.replace(/\s+/g, '');
    const byteCharacters = atob(cleanB64);
    const byteNumbers = new Uint8Array(byteCharacters.length);
    for (let i = 0; i < byteCharacters.length; i++) {
      byteNumbers[i] = byteCharacters.charCodeAt(i);
    }
    return { bytes: byteNumbers, mimeType };
  }

  const decoded = decodeURIComponent(body);
  const bytes = new Uint8Array(decoded.length);
  for (let i = 0; i < decoded.length; i++) {
    bytes[i] = decoded.charCodeAt(i) & 0xff;
  }
  return { bytes, mimeType };
}

/**
 * Converts common cloud share URLs (e.g. Google Drive view link) into an embed-friendly preview URL.
 */
export function normalizeExternalPdfEmbedUrl(url: string): string {
  if (!url) return url;
  try {
    const driveMatch = url.match(/drive\.google\.com\/file\/d\/([^/]+)/i);
    if (driveMatch && driveMatch[1]) {
      return `https://drive.google.com/file/d/${driveMatch[1]}/preview`;
    }
    const driveOpenMatch = url.match(/drive\.google\.com\/open\?id=([^&]+)/i);
    if (driveOpenMatch && driveOpenMatch[1]) {
      return `https://drive.google.com/file/d/${driveOpenMatch[1]}/preview`;
    }
  } catch {}
  return url;
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      return reject(new Error('IndexedDB is not supported in this environment'));
    }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export function formatBytesToPersian(bytes: number, lang: AppLanguage = 'fa'): string {
  if (!bytes || bytes <= 0) {
    return lang === 'en' ? '0 B' : lang === 'ar' ? '٠ بايت' : '۰ بایت';
  }
  const k = 1024;
  const sizes =
    lang === 'en'
      ? ['B', 'KB', 'MB', 'GB']
      : lang === 'ar'
      ? ['بايت', 'كيلوبايت', 'ميغابايت', 'غيغابايت']
      : ['بایت', 'کیلوبایت', 'مگابایت', 'گیگابایت'];
  const i = Math.min(sizes.length - 1, Math.floor(Math.log(bytes) / Math.log(k)));
  const val = parseFloat((bytes / Math.pow(k, i)).toFixed(1));
  const localeDigits =
    lang === 'en'
      ? String(val)
      : lang === 'ar'
      ? String(val).replace(/\d/g, (d) => ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'][parseInt(d, 10)])
      : String(val).replace(/\d/g, (d) => ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'][parseInt(d, 10)]);
  return `${localeDigits} ${sizes[i]}`;
}

function triggerAnchorOpen(href: string, downloadName?: string): void {
  const a = document.createElement('a');
  a.href = href;
  if (downloadName) {
    a.download = downloadName;
  } else {
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
  }
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

/**
 * Opens a PDF or map file in a new tab via anchor link & Blob URL (no window.open).
 */
export function openPdfInNewTab(urlOrData: string, title?: string, lang: AppLanguage = 'fa'): void {
  if (!urlOrData || isSentinelMapRef(urlOrData)) return;

  try {
    if (urlOrData.startsWith('http://') || urlOrData.startsWith('https://')) {
      triggerAnchorOpen(urlOrData);
      return;
    }

    if (urlOrData.startsWith('data:')) {
      const decoded = dataUrlToBytes(urlOrData);
      if (decoded) {
        const mimeType =
          decoded.mimeType && decoded.mimeType !== 'application/octet-stream'
            ? decoded.mimeType
            : 'application/pdf';
        const copy = new Uint8Array(decoded.bytes.byteLength);
        copy.set(decoded.bytes);
        const blob = new Blob([copy.buffer], { type: mimeType });
        const blobUrl = URL.createObjectURL(blob);

        triggerAnchorOpen(blobUrl);
        setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
        return;
      }
    }

    triggerAnchorOpen(urlOrData);
  } catch (err) {
    console.error('Failed to open PDF in new tab via Blob:', err);
    try {
      const htmlDoc = `<!DOCTYPE html>
<html lang="${lang}" dir="${lang === 'en' ? 'ltr' : 'rtl'}" style="height:100%;margin:0;padding:0;">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title || (lang === 'en' ? 'Ancient Karian Cemetery Map (PDF)' : lang === 'ar' ? 'خريطة مقبرة كاريان العتيقة (PDF)' : 'نقشه آرامستان کاریان کهن (PDF)')}</title>
  <style>html, body { height: 100%; width: 100%; margin: 0; padding: 0; background: #0f172a; overflow: hidden; } iframe { width: 100%; height: 100%; border: none; display: block; }</style>
</head>
<body>
  <iframe src="${urlOrData}" title="${title || 'Cemetery Map'}"></iframe>
</body>
</html>`;
      const htmlBlob = new Blob([htmlDoc], { type: 'text/html;charset=utf-8' });
      const htmlUrl = URL.createObjectURL(htmlBlob);
      triggerAnchorOpen(htmlUrl);
      setTimeout(() => URL.revokeObjectURL(htmlUrl), 60000);
    } catch {
      triggerAnchorOpen(urlOrData);
    }
  }
}

/**
 * Downloads a file (PDF or image) properly handling both base64 and web URLs (no window.open).
 */
export function downloadCemeteryFile(urlOrData: string, fileName: string, lang: AppLanguage = 'fa'): void {
  if (!urlOrData || isSentinelMapRef(urlOrData)) return;
  const fallbackName =
    fileName ||
    (lang === 'en' ? 'karian-cemetery-map.pdf' : lang === 'ar' ? 'خريطة-مقبرة-كاريان.pdf' : 'نقشه-آرامستان-کاریان.pdf');

  try {
    if (urlOrData.startsWith('data:')) {
      const decoded = dataUrlToBytes(urlOrData);
      if (decoded) {
        const copy = new Uint8Array(decoded.bytes.byteLength);
        copy.set(decoded.bytes);
        const blob = new Blob([copy.buffer], { type: decoded.mimeType || 'application/octet-stream' });
        const blobUrl = URL.createObjectURL(blob);

        triggerAnchorOpen(blobUrl, fallbackName);
        setTimeout(() => URL.revokeObjectURL(blobUrl), 30000);
        return;
      }
    }

    triggerAnchorOpen(urlOrData, fallbackName);
  } catch (err) {
    console.error('Download failed:', err);
    triggerAnchorOpen(urlOrData);
  }
}

export async function saveCemeteryMapToStorage(
  record: {
    url: string;
    fileType: 'image' | 'pdf';
    fileName: string;
    fileSizeBytes?: number;
    fileSize?: string;
    updatedAt?: string;
  },
  lang: AppLanguage = 'fa'
): Promise<void> {
  if (!record.url || isSentinelMapRef(record.url)) return;

  const fullRecord: CemeteryMapRecord = {
    url: record.url,
    fileType: record.fileType,
    fileName: record.fileName || (record.fileType === 'pdf' ? 'cemetery-map.pdf' : 'cemetery-map.jpg'),
    fileSize: record.fileSize || (record.fileSizeBytes ? formatBytesToPersian(record.fileSizeBytes, lang) : undefined),
    fileSizeBytes: record.fileSizeBytes,
    updatedAt: record.updatedAt || new Date().toISOString(),
  };

  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(fullRecord, RECORD_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn('Could not save to IndexedDB, fallback to local storage:', err);
  }

  try {
    const metaOnly = {
      fileType: fullRecord.fileType,
      fileName: fullRecord.fileName,
      fileSize: fullRecord.fileSize,
      fileSizeBytes: fullRecord.fileSizeBytes,
      updatedAt: fullRecord.updatedAt,
      isIndexedDb: true,
      url: record.url.length < 350000 ? record.url : '__INDEXED_DB_STORED__',
    };
    localStorage.setItem('shajareh_cemetery_map_meta_v1', JSON.stringify(metaOnly));

    if (record.url.length < 350000) {
      localStorage.setItem('shajareh_custom_cemetery_map_url', record.url);
    } else {
      localStorage.removeItem('shajareh_custom_cemetery_map_url');
    }
  } catch (err) {
    console.warn('LocalStorage quota limit reached, relying on IndexedDB:', err);
  }
}

export async function loadCemeteryMapFromStorage(): Promise<CemeteryMapRecord | null> {
  try {
    const db = await openDB();
    const result = await new Promise<CemeteryMapRecord | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(RECORD_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
    if (result && result.url && !isSentinelMapRef(result.url)) {
      return result;
    }
  } catch (err) {
    console.warn('IndexedDB read error:', err);
  }

  try {
    const metaStr = localStorage.getItem('shajareh_cemetery_map_meta_v1');
    if (metaStr) {
      const parsed = JSON.parse(metaStr);
      if (parsed.url && !isSentinelMapRef(parsed.url)) {
        return {
          url: parsed.url,
          fileType: parsed.fileType || (isPdf(parsed.url, parsed.fileName) ? 'pdf' : 'image'),
          fileName: parsed.fileName || 'cemetery-map',
          fileSize: parsed.fileSize,
          fileSizeBytes: parsed.fileSizeBytes,
          updatedAt: parsed.updatedAt || new Date().toISOString(),
        };
      }
    }

    const directUrl = localStorage.getItem('shajareh_custom_cemetery_map_url');
    if (directUrl && !isSentinelMapRef(directUrl)) {
      const pdfType = isPdf(directUrl);
      return {
        url: directUrl,
        fileType: pdfType ? 'pdf' : 'image',
        fileName: pdfType ? 'cemetery-map.pdf' : 'cemetery-map.jpg',
        updatedAt: new Date().toISOString(),
      };
    }
  } catch {}

  return null;
}

export async function clearCemeteryMapFromStorage(): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(RECORD_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch (err) {
    console.warn('Could not clear IndexedDB record:', err);
  }

  try {
    localStorage.removeItem('shajareh_cemetery_map_meta_v1');
    localStorage.removeItem('shajareh_custom_cemetery_map_url');
  } catch {}
}
