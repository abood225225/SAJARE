/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export const REMOTE_BACKEND_ORIGIN =
  'https://ais-pre-gc2mw65bwstjkcrctnijm2-64644908333.europe-west1.run.app';

export function isCapacitorNativeApp(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as unknown as {
    Capacitor?: {
      isNativePlatform?: () => boolean;
      getPlatform?: () => string;
    };
  }).Capacitor;
  if (cap) {
    try {
      if (typeof cap.isNativePlatform === 'function') {
        return Boolean(cap.isNativePlatform());
      }
      if (typeof cap.getPlatform === 'function') {
        return cap.getPlatform() !== 'web';
      }
    } catch {}
  }
  return window.location.protocol === 'capacitor:' || window.location.protocol === 'file:';
}

export function isTabletOrMobileDevice(): boolean {
  if (typeof window === 'undefined') return false;
  if (isCapacitorNativeApp()) return true;
  if (window.innerWidth < 1280) return true;
  const ua = navigator.userAgent || '';
  const isTabletUA =
    /iPad|Android(?!.*Mobile)|Tablet|PlayBook|Silk|Kindle/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isMobileUA = /Android.*Mobile|iPhone|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
  const hasCoarsePointer =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const isTouchTabletLandscape = hasCoarsePointer && navigator.maxTouchPoints > 0 && window.innerWidth < 1600;
  return isTabletUA || isMobileUA || isTouchTabletLandscape;
}

export function resolveBackendApiUrl(path: string): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  if (isCapacitorNativeApp()) {
    return `${REMOTE_BACKEND_ORIGIN}${cleanPath}`;
  }
  return cleanPath;
}

let cachedPhpAuthFallbackMode = false;

/**
 * Calls Node API path first (`/api/auth/...`, `/api/charity/auth/...`), and seamlessly
 * falls back to same-origin PHP MySQL backend (`/api/cloud-relay.php?action=...`)
 * when deployed on shared cPanel/LiteSpeed/Apache hosting.
 */
export async function fetchBackendWithPhpFallback(
  nodePath: string,
  phpAction: string,
  init: RequestInit = {},
  timeoutMs = 7000,
  preferPhp = false
): Promise<Response> {
  const tryUrl = async (url: string): Promise<Response> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, {
        ...init,
        cache: 'no-store',
        signal: init.signal || controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  };

  if (isCapacitorNativeApp()) {
    return tryUrl(`${REMOTE_BACKEND_ORIGIN}${nodePath.startsWith('/') ? nodePath : `/${nodePath}`}`);
  }

  if (preferPhp) {
    cachedPhpAuthFallbackMode = true;
  }

  if (!cachedPhpAuthFallbackMode) {
    try {
      const nodeRes = await tryUrl(resolveBackendApiUrl(nodePath));
      const ct = String(nodeRes.headers.get('content-type') || '').toLowerCase();
      const isNodeLike =
        nodeRes.status !== 404 &&
        nodeRes.status !== 405 &&
        nodeRes.status !== 501 &&
        !ct.includes('text/html') &&
        (ct.includes('application/json') || (nodeRes.ok && nodeRes.status < 300));
      if (isNodeLike) {
        return nodeRes;
      }
      cachedPhpAuthFallbackMode = true;
    } catch {
      // Fall through to PHP endpoint
    }
  }

  const phpUrl = `/api/cloud-relay.php?action=${encodeURIComponent(phpAction)}&_t=${Date.now()}`;
  return tryUrl(phpUrl);
}
