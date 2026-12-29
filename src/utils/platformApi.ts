/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export const REMOTE_BACKEND_ORIGIN =
  'https://ais-pre-gc2mw65bwstjkcrctnijm2-64644908333.europe-west1.run.app';

export const DEFAULT_HOST_ORIGIN = 'https://mashayekhkarian.ir';

const HOST_ONLY_ORIGIN_KEY = 'shajareh_host_only_origin_v1';
const PWABUILDER_SITE_URL_KEY = 'shajareh_pwabuilder_site_url';

function normalizeOrigin(raw?: string | null): string {
  const cleaned = String(raw || '').trim().replace(/\/+$/, '');
  if (!cleaned) return '';
  try {
    const parsed = new URL(cleaned.startsWith('http') ? cleaned : `https://${cleaned}`);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    return parsed.origin;
  } catch {
    return '';
  }
}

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

/**
 * Returns the origin for the user's own Iranian PHP host (`api/cloud-relay.php`):
 * - On Capacitor native Android APK: returns saved custom host or `https://mashayekhkarian.ir`
 *   so requests run directly on the personal host instead of hitting Cloud Run / Firestore quota.
 * - On web/PWA: returns '' (same-origin relative URL).
 */
export function resolvePhpHostOrigin(): string {
  if (!isCapacitorNativeApp()) return '';
  try {
    const pinned = normalizeOrigin(window.localStorage.getItem(HOST_ONLY_ORIGIN_KEY));
    if (pinned && pinned !== 'https://localhost' && pinned !== 'http://localhost') {
      return pinned;
    }
    const savedSite = normalizeOrigin(window.localStorage.getItem(PWABUILDER_SITE_URL_KEY));
    if (savedSite && savedSite !== 'https://localhost' && savedSite !== 'http://localhost') {
      return savedSite;
    }
  } catch {}
  return DEFAULT_HOST_ORIGIN;
}

export function buildPhpRelayApiUrl(
  phpAction: string,
  params?: Record<string, string | number | undefined | null>
): string {
  const origin = resolvePhpHostOrigin();
  const sp = new URLSearchParams();
  sp.set('action', phpAction);
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && v !== '') {
        sp.set(k, String(v));
      }
    }
  }
  sp.set('_t', String(Date.now()));
  return `${origin}/api/cloud-relay.php?${sp.toString()}`;
}

export function resolvePhpRelayPath(relativePath: string): string {
  const clean = relativePath.startsWith('/') ? relativePath : `/${relativePath}`;
  const origin = resolvePhpHostOrigin();
  return `${origin}${clean}`;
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
 * Calls the backend using Node API first on web preview or PHP MySQL backend
 * directly on Capacitor Android / cPanel / LiteSpeed / Apache hosting.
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
    // Prefer the user's own Iranian PHP host first to avoid Cloud Run/Firestore quota errors
    try {
      const phpRes = await tryUrl(buildPhpRelayApiUrl(phpAction));
      const ct = String(phpRes.headers.get('content-type') || '').toLowerCase();
      if (
        phpRes.status !== 404 &&
        phpRes.status !== 405 &&
        !ct.includes('text/html') &&
        (ct.includes('application/json') || phpRes.ok)
      ) {
        return phpRes;
      }
    } catch {
      // Fallback to remote Node backend only if Iranian PHP host is unreachable
    }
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

  return tryUrl(buildPhpRelayApiUrl(phpAction));
}
