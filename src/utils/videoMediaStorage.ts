/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { isCapacitorNativeApp, REMOTE_BACKEND_ORIGIN, resolveBackendApiUrl, resolvePhpRelayPath } from './platformApi';

const DB_NAME = 'shajareh_video_vault_v1';
const STORE_NAME = 'videos';
const LOCAL_VIDEO_PREFIX = 'local-video://';

let sameOriginNodeVideoUnsupported = isCapacitorNativeApp();
let sameOriginPhpVideoUnsupported = false;

const memoryObjectUrlCache = new Map<string, string>();

export interface HostUploadResult {
  url: string;
  fileName: string;
  size: number;
  mimeType: string;
}

export interface ParsedVideoSource {
  kind: 'direct' | 'iframe' | 'local';
  playUrl: string;
  downloadUrl?: string;
  formatLabel: string;
  platform: 'direct' | 'local' | 'aparat' | 'youtube' | 'gdrive' | 'vimeo';
  mimeCandidates: string[];
  ext: string;
}

const EXT_TO_MIME: Record<string, string[]> = {
  mp4: ['video/mp4'],
  m4v: ['video/mp4', 'video/x-m4v'],
  mov: ['video/quicktime', 'video/mp4'],
  webm: ['video/webm'],
  ogv: ['video/ogg'],
  ogg: ['video/ogg'],
  mkv: ['video/x-matroska', 'video/webm', 'video/mp4'],
  avi: ['video/x-msvideo', 'video/avi', 'video/mp4'],
  '3gp': ['video/3gpp', 'video/mp4'],
  flv: ['video/x-flv'],
  wmv: ['video/x-ms-wmv'],
  ts: ['video/mp2t', 'video/mp4'],
  m3u8: ['application/vnd.apple.mpegurl', 'application/x-mpegURL'],
};

export function inferVideoExtensionAndMime(
  nameOrUrl: string,
  declaredMime?: string
): { ext: string; formatLabel: string; mimeCandidates: string[] } {
  const lowerMime = (declaredMime || '').toLowerCase().trim();
  const cleanUrl = (nameOrUrl || '').split('?')[0].split('#')[0].toLowerCase();

  let ext = '';
  if (cleanUrl.startsWith('data:video/')) {
    const match = cleanUrl.match(/^data:video\/([^;,]+)/);
    if (match?.[1]) {
      const sub = match[1];
      if (sub === 'quicktime') ext = 'mov';
      else if (sub === 'x-matroska') ext = 'mkv';
      else if (sub === 'x-msvideo') ext = 'avi';
      else if (sub === 'ogg') ext = 'ogv';
      else if (sub === '3gpp') ext = '3gp';
      else if (sub === 'x-m4v') ext = 'm4v';
      else ext = sub.replace(/^x-/, '');
    }
  } else {
    const extMatch = cleanUrl.match(/\.([a-z0-9]{2,5})$/i);
    if (extMatch?.[1]) ext = extMatch[1].toLowerCase();
  }

  if (!ext && lowerMime.startsWith('video/')) {
    const sub = lowerMime.split('/')[1]?.split(';')[0] || '';
    if (sub === 'quicktime') ext = 'mov';
    else if (sub === 'x-matroska') ext = 'mkv';
    else if (sub === 'x-msvideo') ext = 'avi';
    else if (sub === '3gpp') ext = '3gp';
    else if (sub === 'ogg') ext = 'ogv';
    else if (sub === 'x-m4v') ext = 'm4v';
    else ext = sub.replace(/^x-/, '');
  }

  const fromMap = ext && EXT_TO_MIME[ext] ? EXT_TO_MIME[ext] : [];
  const mimeCandidates = Array.from(
    new Set([
      ...(lowerMime ? [lowerMime] : []),
      ...fromMap,
      ...(ext ? [] : ['video/mp4', 'video/webm', 'video/ogg']),
    ])
  ).filter(Boolean);

  const formatLabel = ext ? ext.toUpperCase() : 'VIDEO';
  return { ext, formatLabel, mimeCandidates };
}

export function parseVideoSource(rawUrl: string, declaredMime?: string): ParsedVideoSource {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return {
      kind: 'direct',
      playUrl: '',
      formatLabel: 'VIDEO',
      platform: 'direct',
      mimeCandidates: ['video/mp4'],
      ext: '',
    };
  }

  if (trimmed.startsWith(LOCAL_VIDEO_PREFIX)) {
    const { ext, formatLabel, mimeCandidates } = inferVideoExtensionAndMime(trimmed, declaredMime);
    return {
      kind: 'local',
      playUrl: trimmed,
      formatLabel: formatLabel === 'VIDEO' ? 'LOCAL' : formatLabel,
      platform: 'local',
      mimeCandidates,
      ext,
    };
  }

  // Aparat (aparat.com/v/HASH)
  const aparatMatch = trimmed.match(/aparat\.com\/(?:v|video\/video\/embed\/videohash)\/([A-Za-z0-9]+)/i);
  if (aparatMatch?.[1]) {
    const hash = aparatMatch[1];
    return {
      kind: 'iframe',
      playUrl: `https://www.aparat.com/video/video/embed/videohash/${hash}/vt/frame`,
      downloadUrl: `https://www.aparat.com/v/${hash}`,
      formatLabel: 'APARAT',
      platform: 'aparat',
      mimeCandidates: [],
      ext: 'embed',
    };
  }

  // YouTube (youtube.com/watch?v=, youtu.be/, youtube.com/shorts/, youtube.com/embed/)
  const ytMatch = trimmed.match(
    /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{6,15})/i
  );
  if (ytMatch?.[1]) {
    const ytId = ytMatch[1];
    return {
      kind: 'iframe',
      playUrl: `https://www.youtube.com/embed/${ytId}?rel=0`,
      downloadUrl: `https://www.youtube.com/watch?v=${ytId}`,
      formatLabel: 'YOUTUBE',
      platform: 'youtube',
      mimeCandidates: [],
      ext: 'embed',
    };
  }

  // Google Drive (drive.google.com/file/d/ID or open?id=ID)
  const gdMatch =
    trimmed.match(/drive\.google\.com\/file\/d\/([A-Za-z0-9_-]+)/i) ||
    trimmed.match(/drive\.google\.com\/open\?(?:.*&)?id=([A-Za-z0-9_-]+)/i);
  if (gdMatch?.[1]) {
    const gdId = gdMatch[1];
    return {
      kind: 'iframe',
      playUrl: `https://drive.google.com/file/d/${gdId}/preview`,
      downloadUrl: `https://drive.google.com/uc?export=download&id=${gdId}`,
      formatLabel: 'G-DRIVE',
      platform: 'gdrive',
      mimeCandidates: [],
      ext: 'embed',
    };
  }

  // Vimeo (vimeo.com/ID)
  const vimeoMatch = trimmed.match(/vimeo\.com\/(?:video\/)?(\d+)/i);
  if (vimeoMatch?.[1]) {
    const vId = vimeoMatch[1];
    return {
      kind: 'iframe',
      playUrl: `https://player.vimeo.com/video/${vId}`,
      downloadUrl: `https://vimeo.com/${vId}`,
      formatLabel: 'VIMEO',
      platform: 'vimeo',
      mimeCandidates: [],
      ext: 'embed',
    };
  }

  const { ext, formatLabel, mimeCandidates } = inferVideoExtensionAndMime(trimmed, declaredMime);
  const resolvedPlayUrl =
    trimmed.startsWith('/api/videos/') || trimmed.startsWith('/uploads/videos/')
      ? resolveBackendApiUrl(trimmed)
      : trimmed;
  return {
    kind: 'direct',
    playUrl: resolvedPlayUrl,
    downloadUrl: resolvedPlayUrl,
    formatLabel,
    platform: 'direct',
    mimeCandidates,
    ext,
  };
}

async function parseSafeJsonResponse(res: Response): Promise<{ isUnsupportedHtmlOrMethod: boolean; json: any }> {
  const text = await res.text().catch(() => '');
  const trimmed = text.trimStart();
  if (
    res.status === 404 ||
    res.status === 405 ||
    res.status === 501 ||
    trimmed.startsWith('<!') ||
    trimmed.startsWith('<?php')
  ) {
    return { isUnsupportedHtmlOrMethod: true, json: null };
  }
  try {
    const parsed = JSON.parse(text);
    if (
      res.status === 400 &&
      typeof parsed?.error === 'string' &&
      parsed.error.toLowerCase().includes('invalid relay request')
    ) {
      return { isUnsupportedHtmlOrMethod: true, json: parsed };
    }
    return { isUnsupportedHtmlOrMethod: false, json: parsed };
  } catch {
    return { isUnsupportedHtmlOrMethod: res.status >= 400, json: null };
  }
}

export async function uploadVideoToHost(
  blob: Blob,
  uploadId: string,
  ext: string,
  mimeType?: string,
  onProgress?: (percent: number) => void
): Promise<HostUploadResult> {
  const safeExt = (ext || 'mp4').replace(/^\./, '').toLowerCase();

  const attemptTargetUpload = async (
    tier: 'node' | 'php' | 'remote'
  ): Promise<{ unsupported?: boolean; result?: HostUploadResult }> => {
    const chunkSize = tier === 'php' ? 1536 * 1024 : 3 * 1024 * 1024;
    const totalChunks = Math.max(1, Math.ceil(blob.size / chunkSize));

    onProgress?.(2);
    for (let i = 0; i < totalChunks; i++) {
      const start = i * chunkSize;
      const end = Math.min(blob.size, start + chunkSize);
      const slice = blob.slice(start, end);

      let chunkUrl = '';
      if (tier === 'node') {
        chunkUrl = `/api/videos/upload-chunk?uploadId=${encodeURIComponent(uploadId)}&ext=${encodeURIComponent(safeExt)}&chunkIndex=${i}&totalChunks=${totalChunks}`;
      } else if (tier === 'php') {
        chunkUrl = resolvePhpRelayPath(`/api/cloud-relay.php?action=video_upload_chunk&uploadId=${encodeURIComponent(uploadId)}&ext=${encodeURIComponent(safeExt)}&chunkIndex=${i}&totalChunks=${totalChunks}`);
      } else {
        chunkUrl = `${REMOTE_BACKEND_ORIGIN}/api/videos/upload-chunk?uploadId=${encodeURIComponent(uploadId)}&ext=${encodeURIComponent(safeExt)}&chunkIndex=${i}&totalChunks=${totalChunks}`;
      }

      const res = await fetch(chunkUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: slice,
      });
      const { isUnsupportedHtmlOrMethod, json } = await parseSafeJsonResponse(res);
      if (isUnsupportedHtmlOrMethod) {
        return { unsupported: true };
      }
      if (!res.ok || !json?.ok) {
        throw new Error(json?.error || `Upload chunk ${i + 1}/${totalChunks} failed (${res.status})`);
      }
      onProgress?.(Math.min(92, Math.round(((i + 1) / totalChunks) * 90)));
    }

    const completeUrl =
      tier === 'node'
        ? '/api/videos/upload-complete'
        : tier === 'php'
        ? resolvePhpRelayPath('/api/cloud-relay.php?action=video_upload_complete')
        : `${REMOTE_BACKEND_ORIGIN}/api/videos/upload-complete`;

    const completeRes = await fetch(completeUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        uploadId,
        ext: safeExt,
        mimeType: mimeType || blob.type || '',
      }),
    });
    const { isUnsupportedHtmlOrMethod, json: completeJson } = await parseSafeJsonResponse(completeRes);
    if (isUnsupportedHtmlOrMethod) {
      return { unsupported: true };
    }
    if (!completeRes.ok || !completeJson?.ok || !completeJson?.url) {
      throw new Error(completeJson?.error || `Failed to finalize video upload (${completeRes.status})`);
    }

    let finalUrl = String(completeJson.url);
    if (tier === 'remote' && finalUrl.startsWith('/')) {
      finalUrl = `${REMOTE_BACKEND_ORIGIN}${finalUrl}`;
    }

    onProgress?.(100);
    return {
      result: {
        url: finalUrl,
        fileName: completeJson.fileName,
        size: completeJson.size,
        mimeType: completeJson.mimeType,
      },
    };
  };

  let lastError: any = null;

  // Tier 1: Same-origin Node endpoint (/api/videos/*)
  if (!sameOriginNodeVideoUnsupported) {
    try {
      const attempt = await attemptTargetUpload('node');
      if (attempt.result) return attempt.result;
      if (attempt.unsupported) sameOriginNodeVideoUnsupported = true;
    } catch (e: any) {
      lastError = e;
    }
  }

  // Tier 2: Same-origin PHP endpoint (/api/cloud-relay.php?action=video_upload_*)
  if (!sameOriginPhpVideoUnsupported) {
    try {
      const attempt = await attemptTargetUpload('php');
      if (attempt.result) return attempt.result;
      if (attempt.unsupported) sameOriginPhpVideoUnsupported = true;
    } catch (e: any) {
      lastError = e;
    }
  }

  // Tier 3: Cross-origin Cloud Run Shared Host Relay (/api/videos/* on REMOTE_BACKEND_ORIGIN)
  if (typeof window === 'undefined' || window.location.origin !== REMOTE_BACKEND_ORIGIN) {
    try {
      const attempt = await attemptTargetUpload('remote');
      if (attempt.result) return attempt.result;
    } catch (e: any) {
      lastError = e;
    }
  }

  throw lastError || new Error('آپلود ویدیو روی سرور با خطا مواجه شد.');
}

function openVideoVaultDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open video IndexedDB'));
  });
}

export async function saveLocalVideoBlob(
  id: string,
  blob: Blob,
  mimeType?: string,
  ext?: string
): Promise<string> {
  const db = await openVideoVaultDb();
  const safeExt = ext ? `.${ext.replace(/^\./, '')}` : '';
  const storageKey = `${LOCAL_VIDEO_PREFIX}${id}${safeExt}`;
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put({
      id: storageKey,
      blob,
      mimeType: mimeType || blob.type || 'video/mp4',
      savedAt: Date.now(),
    });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to store video blob'));
  });
  const objUrl = URL.createObjectURL(blob);
  memoryObjectUrlCache.set(storageKey, objUrl);
  return storageKey;
}

export async function getLocalVideoObjectUrl(storageKey: string): Promise<string | null> {
  if (!storageKey.startsWith(LOCAL_VIDEO_PREFIX)) return storageKey;
  const cached = memoryObjectUrlCache.get(storageKey);
  if (cached) return cached;

  try {
    const db = await openVideoVaultDb();
    const record: any = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(storageKey);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
    if (!record?.blob) return null;
    const objUrl = URL.createObjectURL(record.blob);
    memoryObjectUrlCache.set(storageKey, objUrl);
    return objUrl;
  } catch {
    return null;
  }
}

export async function deleteLocalVideoBlob(storageKey: string): Promise<void> {
  if (!storageKey.startsWith(LOCAL_VIDEO_PREFIX)) return;
  const cached = memoryObjectUrlCache.get(storageKey);
  if (cached) {
    URL.revokeObjectURL(cached);
    memoryObjectUrlCache.delete(storageKey);
  }
  try {
    const db = await openVideoVaultDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(storageKey);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {}
}

export function extractVideoMetadataAndPoster(
  blobOrUrl: Blob | string
): Promise<{ duration: number; posterUrl?: string }> {
  return new Promise((resolve) => {
    if (typeof document === 'undefined') {
      resolve({ duration: 0 });
      return;
    }
    const video = document.createElement('video');
    let objectUrl: string | null = null;
    let settled = false;

    const cleanup = () => {
      if (objectUrl) {
        try {
          URL.revokeObjectURL(objectUrl);
        } catch {}
      }
      video.removeAttribute('src');
      video.load();
    };

    const finish = (duration: number, posterUrl?: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutTimer);
      cleanup();
      resolve({ duration: Number.isFinite(duration) ? Math.round(duration) : 0, posterUrl });
    };

    const timeoutTimer = setTimeout(() => {
      finish(Number.isFinite(video.duration) ? video.duration : 0);
    }, 4500);

    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;
    if (typeof blobOrUrl === 'string' && !blobOrUrl.startsWith('data:') && !blobOrUrl.startsWith('blob:')) {
      video.crossOrigin = 'anonymous';
    }

    video.onloadedmetadata = () => {
      const dur = Number.isFinite(video.duration) ? video.duration : 0;
      try {
        video.currentTime = dur > 1 ? Math.min(1, dur * 0.2) : 0.1;
      } catch {
        finish(dur);
      }
    };

    video.onseeked = () => {
      const dur = Number.isFinite(video.duration) ? video.duration : 0;
      try {
        const vw = video.videoWidth || 320;
        const vh = video.videoHeight || 180;
        const maxW = 360;
        const scale = vw > maxW ? maxW / vw : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(120, Math.round(vw * scale));
        canvas.height = Math.max(68, Math.round(vh * scale));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const poster = canvas.toDataURL('image/jpeg', 0.65);
          finish(dur, poster);
          return;
        }
      } catch {}
      finish(dur);
    };

    video.onerror = () => {
      finish(0);
    };

    if (blobOrUrl instanceof Blob) {
      objectUrl = URL.createObjectURL(blobOrUrl);
      video.src = objectUrl;
    } else {
      video.src = blobOrUrl;
    }
  });
}
