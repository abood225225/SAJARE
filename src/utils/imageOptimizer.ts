/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * High-performance Image Optimizer & Thumbnail Cache
 * 
 * Provides:
 * 1. In-memory LRU-like Map cache for decoded thumbnail data URLs
 * 2. Asynchronous client-side canvas thumbnail generator (downscales multi-MB photos to ~96-128px)
 * 3. Lazy loading and decoding assistance for fast initial rendering of 100+ tree avatars
 */

const THUMBNAIL_MEMORY_CACHE = new Map<string, string>();
const MAX_CACHE_SIZE = 400;
const STORAGE_PREFIX = 'seddiqi_thumb_v1_';

// Concurrency queue to prevent decoding dozens of avatars simultaneously on mobile devices
const getMaxConcurrentImageTasks = (): number => {
  if (typeof window === 'undefined') return 4;
  return window.innerWidth < 768 ? 2 : 4;
};

let activeImageTasks = 0;
const pendingImageQueue: Array<() => void> = [];

function runNextImageTask() {
  while (activeImageTasks < getMaxConcurrentImageTasks() && pendingImageQueue.length > 0) {
    const task = pendingImageQueue.shift();
    if (task) {
      activeImageTasks++;
      task();
    }
  }
}

function enqueueImageTask<T>(fn: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const exec = () => {
      fn()
        .then(resolve, reject)
        .finally(() => {
          activeImageTasks = Math.max(0, activeImageTasks - 1);
          runNextImageTask();
        });
    };
    pendingImageQueue.push(exec);
    runNextImageTask();
  });
}

// Simple hash generator for reliable cache keys
function generateKey(src: string, maxDimension: number): string {
  let hash = 0;
  const sample = src.length > 300 ? src.slice(0, 150) + src.slice(-150) : src;
  for (let i = 0; i < sample.length; i++) {
    hash = ((hash << 5) - hash + sample.charCodeAt(i)) | 0;
  }
  return `${hash}_${src.length}_${maxDimension}`;
}

/**
 * Try reading from persistent browser storage
 */
function readPersistentCache(key: string): string | null {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      return sessionStorage.getItem(STORAGE_PREFIX + key);
    }
  } catch {
    // Ignore storage quota or security errors
  }
  return null;
}

/**
 * Save thumbnail to persistent browser storage
 */
function writePersistentCache(key: string, dataUrl: string): void {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage && dataUrl.length < 50000) {
      sessionStorage.setItem(STORAGE_PREFIX + key, dataUrl);
    }
  } catch {
    // Quota reached; clear older items
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        Object.keys(sessionStorage).forEach((k) => {
          if (k.startsWith(STORAGE_PREFIX)) sessionStorage.removeItem(k);
        });
      }
    } catch {
      // Ignore
    }
  }
}

/**
 * Generate a compressed thumbnail from any image source (DataURL or HTTP URL)
 * Caps dimensions to maxDimension (default: 88px) for lightning-fast tree canvas rendering.
 */
export async function createOptimizedThumbnail(
  src: string,
  maxDimension = 88,
  quality = 0.78
): Promise<string> {
  if (!src || typeof window === 'undefined') return src;

  // Skip re-encoding tiny SVGs or already-compact WebP/JPEG data URLs (< 12KB)
  if (
    src.startsWith('data:image/svg') ||
    (src.startsWith('data:image/webp') && src.length < 12000) ||
    (src.startsWith('data:image/jpeg') && src.length < 9500)
  ) {
    return src;
  }

  // 1. Check in-memory cache
  const cacheKey = generateKey(src, maxDimension);
  if (THUMBNAIL_MEMORY_CACHE.has(cacheKey)) {
    return THUMBNAIL_MEMORY_CACHE.get(cacheKey)!;
  }

  // 2. Check persistent session storage cache
  const persistent = readPersistentCache(cacheKey);
  if (persistent) {
    THUMBNAIL_MEMORY_CACHE.set(cacheKey, persistent);
    return persistent;
  }

  return enqueueImageTask<string>(() => new Promise<string>((resolve) => {
    if (THUMBNAIL_MEMORY_CACHE.has(cacheKey)) {
      resolve(THUMBNAIL_MEMORY_CACHE.get(cacheKey)!);
      return;
    }

    const img = new Image();
    if (!src.startsWith('data:') && !src.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }
    img.referrerPolicy = 'no-referrer';
    img.decoding = 'async';

    img.onload = () => {
      try {
        let width = img.naturalWidth || img.width;
        let height = img.naturalHeight || img.height;

        if (width <= maxDimension && height <= maxDimension && src.length < 24000) {
          THUMBNAIL_MEMORY_CACHE.set(cacheKey, src);
          resolve(src);
          return;
        }

        if (width > height) {
          if (width > maxDimension) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          }
        } else {
          if (height > maxDimension) {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }

        const dstW = Math.max(16, width);
        const dstH = Math.max(16, height);

        // 2-step crisp downscale for large photos prevents stair-stepped thumbnail blur
        let sourceCanvas: HTMLImageElement | HTMLCanvasElement = img;
        let curW = img.naturalWidth || img.width;
        let curH = img.naturalHeight || img.height;
        if (curW > dstW * 2.5 || curH > dstH * 2.5) {
          const midW = Math.max(dstW * 2, Math.round(curW * 0.5));
          const midH = Math.max(dstH * 2, Math.round(curH * 0.5));
          const midCanvas = document.createElement('canvas');
          midCanvas.width = midW;
          midCanvas.height = midH;
          const midCtx = midCanvas.getContext('2d', { alpha: true });
          if (midCtx) {
            midCtx.imageSmoothingEnabled = true;
            midCtx.imageSmoothingQuality = 'high';
            midCtx.drawImage(img, 0, 0, midW, midH);
            sourceCanvas = midCanvas;
            curW = midW;
            curH = midH;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = dstW;
        canvas.height = dstH;
        const ctx = canvas.getContext('2d', { alpha: true });

        if (!ctx) {
          resolve(src);
          return;
        }

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(sourceCanvas, 0, 0, curW, curH, 0, 0, dstW, dstH);

        let thumbUrl = '';
        try {
          thumbUrl = canvas.toDataURL('image/webp', quality);
          if (!thumbUrl.startsWith('data:image/webp') || thumbUrl.length < 50) {
            thumbUrl = canvas.toDataURL('image/jpeg', quality);
          }
        } catch {
          thumbUrl = canvas.toDataURL('image/jpeg', quality);
        }

        if (THUMBNAIL_MEMORY_CACHE.size >= MAX_CACHE_SIZE) {
          const firstKey = THUMBNAIL_MEMORY_CACHE.keys().next().value;
          if (firstKey) THUMBNAIL_MEMORY_CACHE.delete(firstKey);
        }

        THUMBNAIL_MEMORY_CACHE.set(cacheKey, thumbUrl);
        writePersistentCache(cacheKey, thumbUrl);
        resolve(thumbUrl);
      } catch (err) {
        console.debug('Thumbnail creation fallback:', err);
        resolve(src);
      }
    };

    img.onerror = () => {
      resolve(src);
    };

    img.src = src;
  }));
}

/**
 * Get synchronously from cache if available, or return compact original directly
 */
export function getCachedThumbnailSync(src: string, maxDimension = 88): string | null {
  if (!src) return null;
  if (
    src.startsWith('data:image/svg') ||
    (src.startsWith('data:image/webp') && src.length < 14000) ||
    src.length < 9500
  ) {
    return src;
  }
  const cacheKey = generateKey(src, maxDimension);
  if (THUMBNAIL_MEMORY_CACHE.has(cacheKey)) {
    return THUMBNAIL_MEMORY_CACHE.get(cacheKey)!;
  }
  const persistent = readPersistentCache(cacheKey);
  if (persistent) {
    THUMBNAIL_MEMORY_CACHE.set(cacheKey, persistent);
    return persistent;
  }
  return null;
}

/**
 * Preload and warm up thumbnail cache for a list of member avatars in the background
 */
export function warmupAvatarCache(avatars: (string | undefined)[], maxDimension = 88): void {
  if (typeof window === 'undefined' || !('requestIdleCallback' in window)) {
    return;
  }

  try {
    const conn = (navigator as unknown as { connection?: { saveData?: boolean } }).connection;
    if (conn?.saveData || window.innerWidth < 768) {
      return;
    }
    const isLite = localStorage.getItem('family-tree-lite-mode') === 'true' ||
      (typeof document !== 'undefined' && document.documentElement.classList.contains('lite-mode-active'));
    if (isLite) {
      return;
    }
  } catch {}

  (window as any).requestIdleCallback(() => {
    avatars.forEach((avatar) => {
      if (avatar && avatar.length > 12000) {
        createOptimizedThumbnail(avatar, maxDimension).catch(() => {});
      }
    });
  });
}

// =========================================================================
// Smart Automatic Portrait Compression & Resolution Optimization
// =========================================================================

export interface OptimizePortraitOptions {
  maxDimension?: number;
  maxSizeKB?: number;
  cropSquare?: boolean;
  mirrorHorizontal?: boolean;
  initialQuality?: number;
  minQuality?: number;
}

export interface OptimizedPortraitResult {
  dataUrl: string;
  width: number;
  height: number;
  originalWidth: number;
  originalHeight: number;
  originalBytes: number;
  optimizedBytes: number;
  format: 'webp' | 'jpeg';
  savedPercent: number;
  wasOptimized: boolean;
}

let cachedWebPSupport: boolean | null = null;

function supportsWebPEncoding(): boolean {
  if (cachedWebPSupport !== null) return cachedWebPSupport;
  if (typeof document === 'undefined') return false;
  try {
    const testCanvas = document.createElement('canvas');
    testCanvas.width = 4;
    testCanvas.height = 4;
    const out = testCanvas.toDataURL('image/webp', 0.85);
    cachedWebPSupport = out.startsWith('data:image/webp');
  } catch {
    cachedWebPSupport = false;
  }
  return cachedWebPSupport;
}

export function estimateDataUrlBytes(src: string): number {
  if (!src) return 0;
  if (!src.startsWith('data:')) return src.length;
  const commaIdx = src.indexOf(',');
  if (commaIdx === -1) return src.length;
  const base64Len = src.length - (commaIdx + 1);
  return Math.round((base64Len * 3) / 4);
}

function progressiveResizeToCanvas(
  source: HTMLImageElement | HTMLCanvasElement,
  srcX: number,
  srcY: number,
  srcW: number,
  srcH: number,
  targetW: number,
  targetH: number,
  mirrorHorizontal = false
): HTMLCanvasElement {
  // First normalize cropped region if cropped/mirrored
  let curCanvas = document.createElement('canvas');
  let curW = Math.max(1, Math.round(srcW));
  let curH = Math.max(1, Math.round(srcH));
  curCanvas.width = curW;
  curCanvas.height = curH;
  const initCtx = curCanvas.getContext('2d');
  if (!initCtx) return curCanvas;
  initCtx.imageSmoothingEnabled = true;
  initCtx.imageSmoothingQuality = 'high';
  if (mirrorHorizontal) {
    initCtx.translate(curW, 0);
    initCtx.scale(-1, 1);
  }
  initCtx.drawImage(source, srcX, srcY, srcW, srcH, 0, 0, curW, curH);

  // Progressive 0.5x multi-step downscaling prevents moiré & jaggedness on large DSLR/phone photos
  while (curW * 0.55 > targetW && curH * 0.55 > targetH) {
    const nextW = Math.max(targetW, Math.round(curW * 0.5));
    const nextH = Math.max(targetH, Math.round(curH * 0.5));
    const stepCanvas = document.createElement('canvas');
    stepCanvas.width = nextW;
    stepCanvas.height = nextH;
    const stepCtx = stepCanvas.getContext('2d');
    if (!stepCtx) break;
    stepCtx.imageSmoothingEnabled = true;
    stepCtx.imageSmoothingQuality = 'high';
    stepCtx.drawImage(curCanvas, 0, 0, curW, curH, 0, 0, nextW, nextH);
    curCanvas = stepCanvas;
    curW = nextW;
    curH = nextH;
  }

  if (curW !== targetW || curH !== targetH) {
    const finalCanvas = document.createElement('canvas');
    finalCanvas.width = targetW;
    finalCanvas.height = targetH;
    const finalCtx = finalCanvas.getContext('2d');
    if (finalCtx) {
      finalCtx.imageSmoothingEnabled = true;
      finalCtx.imageSmoothingQuality = 'high';
      finalCtx.drawImage(curCanvas, 0, 0, curW, curH, 0, 0, targetW, targetH);
      return finalCanvas;
    }
  }
  return curCanvas;
}

function loadOptimizeImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (!src.startsWith('data:') && !src.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }
    img.referrerPolicy = 'no-referrer';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

/**
 * Automatically optimizes resolution and compresses uploaded/captured member portraits
 * using progressive multi-step downscaling + adaptive WebP/JPEG byte budgeting so tree
 * loading stays blazingly fast without sacrificing visible facial quality.
 */
export async function optimizeUploadedPortrait(
  src: string,
  options: OptimizePortraitOptions = {}
): Promise<OptimizedPortraitResult> {
  const {
    maxDimension = 640,
    maxSizeKB = 55,
    cropSquare = false,
    mirrorHorizontal = false,
    initialQuality = 0.88,
    minQuality = 0.70,
  } = options;

  const originalBytes = estimateDataUrlBytes(src);

  if (!src || typeof window === 'undefined' || src.startsWith('data:image/svg+xml')) {
    return {
      dataUrl: src,
      width: 0,
      height: 0,
      originalWidth: 0,
      originalHeight: 0,
      originalBytes,
      optimizedBytes: originalBytes,
      format: 'webp',
      savedPercent: 0,
      wasOptimized: false,
    };
  }

  let img: HTMLImageElement;
  try {
    img = await loadOptimizeImage(src);
  } catch {
    return {
      dataUrl: src,
      width: 0,
      height: 0,
      originalWidth: 0,
      originalHeight: 0,
      originalBytes,
      optimizedBytes: originalBytes,
      format: 'jpeg',
      savedPercent: 0,
      wasOptimized: false,
    };
  }

  const origW = Math.max(1, img.naturalWidth || img.width || 1);
  const origH = Math.max(1, img.naturalHeight || img.height || 1);
  const targetMaxBytes = Math.max(12_000, Math.round(maxSizeKB * 1024));

  // If input is already compact WebP/JPEG within maxDimension & byte budget and no crop/mirror requested, keep intact
  const alreadyCompactDataUrl =
    !cropSquare &&
    !mirrorHorizontal &&
    src.startsWith('data:image/') &&
    Math.max(origW, origH) <= maxDimension &&
    originalBytes > 0 &&
    originalBytes <= targetMaxBytes * 0.92;

  if (alreadyCompactDataUrl) {
    return {
      dataUrl: src,
      width: origW,
      height: origH,
      originalWidth: origW,
      originalHeight: origH,
      originalBytes,
      optimizedBytes: originalBytes,
      format: src.startsWith('data:image/webp') ? 'webp' : 'jpeg',
      savedPercent: 0,
      wasOptimized: false,
    };
  }

  const cropSize = Math.min(origW, origH);
  const srcX = cropSquare ? Math.floor((origW - cropSize) / 2) : 0;
  const srcY = cropSquare ? Math.floor((origH - cropSize) / 2) : 0;
  const srcW = cropSquare ? cropSize : origW;
  const srcH = cropSquare ? cropSize : origH;

  const canWebP = supportsWebPEncoding();
  const mimeType = canWebP ? 'image/webp' : 'image/jpeg';
  const format: 'webp' | 'jpeg' = canWebP ? 'webp' : 'jpeg';

  // Never upscale small images; cap down cleanly to maxDimension
  const baseMax = Math.max(srcW, srcH);
  const startDim = Math.min(maxDimension, baseMax);
  const dimCandidates = [startDim];
  if (startDim > 520) dimCandidates.push(520);
  if (startDim > 420) dimCandidates.push(420);

  let bestDataUrl = src;
  let bestBytes = Number.MAX_SAFE_INTEGER;
  let bestW = origW;
  let bestH = origH;

  for (const dimCap of dimCandidates) {
    const scale = Math.min(1, dimCap / baseMax);
    const dstW = Math.max(96, Math.round(srcW * scale));
    const dstH = Math.max(96, Math.round(srcH * scale));
    const canvas = progressiveResizeToCanvas(img, srcX, srcY, srcW, srcH, dstW, dstH, mirrorHorizontal);

    const qualities: number[] = [];
    for (let q = initialQuality; q >= minQuality - 0.001; q -= 0.05) {
      qualities.push(+q.toFixed(2));
    }

    let hitBudget = false;
    for (const q of qualities) {
      try {
        const candidate = canvas.toDataURL(mimeType, q);
        if (!candidate || candidate.length < 60) continue;
        const bytes = estimateDataUrlBytes(candidate);
        if (bytes < bestBytes) {
          bestDataUrl = candidate;
          bestBytes = bytes;
          bestW = dstW;
          bestH = dstH;
        }
        if (bytes <= targetMaxBytes) {
          bestDataUrl = candidate;
          bestBytes = bytes;
          bestW = dstW;
          bestH = dstH;
          hitBudget = true;
          break;
        }
      } catch {
        break;
      }
    }
    if (hitBudget) break;
  }

  // Keep original if it was already smaller (and within maxDimension & no crop/mirror requested)
  if (
    !cropSquare &&
    !mirrorHorizontal &&
    src.startsWith('data:image/') &&
    Math.max(origW, origH) <= maxDimension &&
    originalBytes > 0 &&
    originalBytes <= bestBytes
  ) {
    return {
      dataUrl: src,
      width: origW,
      height: origH,
      originalWidth: origW,
      originalHeight: origH,
      originalBytes,
      optimizedBytes: originalBytes,
      format: src.startsWith('data:image/webp') ? 'webp' : 'jpeg',
      savedPercent: 0,
      wasOptimized: false,
    };
  }

  const finalBytes = bestBytes < Number.MAX_SAFE_INTEGER ? bestBytes : originalBytes;
  const savedPercent =
    originalBytes > 0 && finalBytes < originalBytes
      ? Math.max(1, Math.round(((originalBytes - finalBytes) / originalBytes) * 100))
      : 0;

  return {
    dataUrl: bestDataUrl,
    width: bestW,
    height: bestH,
    originalWidth: origW,
    originalHeight: origH,
    originalBytes,
    optimizedBytes: finalBytes,
    format,
    savedPercent,
    wasOptimized: bestDataUrl !== src,
  };
}

/**
 * Convenience helper to read and optimize an image File uploaded from input[type="file"].
 */
export async function optimizeUploadedImageFile(
  file: File,
  options: OptimizePortraitOptions = {}
): Promise<OptimizedPortraitResult> {
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => resolve((e.target?.result as string) || '');
    reader.onerror = (err) => reject(err);
    reader.readAsDataURL(file);
  });
  const res = await optimizeUploadedPortrait(rawDataUrl, options);
  const fileOrigBytes = file.size || res.originalBytes;
  const savedPercent =
    fileOrigBytes > 0 && res.optimizedBytes < fileOrigBytes
      ? Math.max(1, Math.round(((fileOrigBytes - res.optimizedBytes) / fileOrigBytes) * 100))
      : res.savedPercent;
  return {
    ...res,
    originalBytes: fileOrigBytes,
    savedPercent,
  };
}

