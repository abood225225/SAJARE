import {
  db,
  attachDirectListener,
  ensureDirectFirestoreAvailable,
  isQuotaLimitExceeded,
  isFirestoreQuotaError,
  isDedicatedHostMysqlActive,
  notifyQuotaExceeded,
  CLOUD_RUN_RELAY_ORIGIN,
} from '../firebase';
import { doc, setDoc, onSnapshot, getDoc } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { isCapacitorNativeApp, resolveBackendApiUrl, resolvePhpRelayPath } from './platformApi';

export interface RecentVisitLog {
  id: string;
  timestamp: number;
  dateStr: string;
  persianDate?: string;
  deviceType: string;
  browser: string;
}

export interface VisitStats {
  schemaVersion?: number;
  isRealAnalytics?: boolean;
  trackingStartedAt?: string;
  totalVisits: number;
  totalUniqueVisitors: number;
  todayVisits: number;
  thisMonthVisits: number;
  thisYearVisits: number;
  lastVisitTime: string;
  dailyMap: Record<string, number>; // "YYYY-MM-DD" => count
  monthlyMap: Record<string, number>; // "YYYY-MM" => count
  yearlyMap: Record<string, number>; // "YYYY" => count
  recentLogs: RecentVisitLog[];
}

const LEGACY_STORAGE_KEY = 'shajareh_visit_stats_v1';
const STORAGE_KEY = 'shajareh_visit_stats_v2';
const VISITOR_ID_KEY = 'shajareh_visitor_guid';
const SESSION_ID_KEY = 'shajareh_visit_session_id';
const LAST_TRACKED_AT_KEY = 'shajareh_last_real_visit_at';
const SESSION_TRACKED_FLAG = 'shajareh_session_tracked_v2';
const UNIQUE_COUNTED_KEY = 'shajareh_unique_counted_v2';
const ANALYTICS_COLLECTION = 'analytics_visits';
const ANALYTICS_SCHEMA_VERSION = 2;

const FB_DATABASE_ID =
  firebaseConfig.firestoreDatabaseId && firebaseConfig.firestoreDatabaseId !== ''
    ? firebaseConfig.firestoreDatabaseId
    : '(default)';
const FB_REST_BASE_URL = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${encodeURIComponent(FB_DATABASE_ID)}/documents`;

let sameOriginNodeAnalyticsUnsupported = isCapacitorNativeApp();
let sameOriginPhpAnalyticsUnsupported = false;

/**
 * Convert numbers to Persian Digits
 */
export function toPersianDigits(num: number | string): string {
  const farsiDigits = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  return String(num).replace(/[0-9]/g, (w) => farsiDigits[parseInt(w, 10)]);
}

/**
 * Format timestamp or Date object to full Persian date string in Asia/Tehran timezone
 */
export function formatPersianDate(dateInput: Date | number | string): string {
  try {
    const d = new Date(dateInput);
    if (isNaN(d.getTime())) return String(dateInput);
    return d.toLocaleDateString('fa-IR', {
      timeZone: 'Asia/Tehran',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      weekday: 'long',
    });
  } catch {
    return String(dateInput);
  }
}

/**
 * Format timestamp to Persian time string (HH:MM) in Asia/Tehran timezone
 */
export function formatPersianTime(dateInput: Date | number | string): string {
  try {
    const d = new Date(dateInput);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleTimeString('fa-IR', {
      timeZone: 'Asia/Tehran',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

/**
 * Helper to get date keys in YYYY-MM-DD, YYYY-MM, YYYY in Asia/Tehran timezone
 */
export function getTehranDateKeys(date = new Date()): {
  dateKey: string;
  monthKey: string;
  yearKey: string;
} {
  try {
    const formatted = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Tehran',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
    if (/^\d{4}-\d{2}-\d{2}$/.test(formatted)) {
      return {
        dateKey: formatted,
        monthKey: formatted.slice(0, 7),
        yearKey: formatted.slice(0, 4),
      };
    }
  } catch {}
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return {
    dateKey: `${year}-${month}-${day}`,
    monthKey: `${year}-${month}`,
    yearKey: `${year}`,
  };
}

function getDeviceType(): string {
  if (typeof navigator === 'undefined') return 'دسکتاپ';
  const ua = navigator.userAgent;
  if (/(tablet|ipad|playbook|silk)|(android(?!.*mobi))/i.test(ua)) {
    return 'تبلت';
  }
  if (/Mobile|iP(hone|od)|Android|BlackBerry|IEMobile|Kindle|Silk-Accelerated|(hpw|web)OS|Opera M(obi|ini)/.test(ua)) {
    return 'موبایل';
  }
  return 'دسکتاپ';
}

function getBrowserName(): string {
  if (isCapacitorNativeApp()) return 'اپلیکیشن اندروید (APK)';
  if (typeof navigator === 'undefined') return 'مرورگر وب';
  const ua = navigator.userAgent;
  if (ua.includes('Edg')) return 'مایکروسافت اج (Edge)';
  if (ua.includes('Chrome')) return 'کروم (Chrome)';
  if (ua.includes('Safari') && !ua.includes('Chrome')) return 'سافاری (Safari)';
  if (ua.includes('Firefox')) return 'فایرفاکس (Firefox)';
  return 'مرورگر وب';
}

function getOrCreateVisitorId(): string {
  try {
    const existing = localStorage.getItem(VISITOR_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{4,80}$/.test(existing)) {
      return existing;
    }
    const created = `v_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(VISITOR_ID_KEY, created);
    return created;
  } catch {
    return `v_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  }
}

function getOrCreateSessionId(): string {
  try {
    const existing = sessionStorage.getItem(SESSION_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{4,80}$/.test(existing)) {
      return existing;
    }
    const created = `s_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem(SESSION_ID_KEY, created);
    return created;
  } catch {
    return `s_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  }
}

/**
 * Initial clean empty visit statistics structure (zero fake data)
 */
export function getInitialVisitStats(): VisitStats {
  return {
    schemaVersion: ANALYTICS_SCHEMA_VERSION,
    isRealAnalytics: true,
    trackingStartedAt: '',
    totalVisits: 0,
    totalUniqueVisitors: 0,
    todayVisits: 0,
    thisMonthVisits: 0,
    thisYearVisits: 0,
    lastVisitTime: '',
    dailyMap: {},
    monthlyMap: {},
    yearlyMap: {},
    recentLogs: [],
  };
}

function normalizeServerStats(raw: any): VisitStats {
  const { dateKey, monthKey, yearKey } = getTehranDateKeys(new Date());
  const dailyMap: Record<string, number> = {};
  if (raw?.dailyMap && typeof raw.dailyMap === 'object') {
    for (const [k, v] of Object.entries(raw.dailyMap)) {
      const n = Number(v);
      if (/^\d{4}-\d{2}-\d{2}$/.test(k) && Number.isFinite(n) && n > 0) {
        dailyMap[k] = Math.floor(n);
      }
    }
  }
  const monthlyMap: Record<string, number> = {};
  if (raw?.monthlyMap && typeof raw.monthlyMap === 'object') {
    for (const [k, v] of Object.entries(raw.monthlyMap)) {
      const n = Number(v);
      if (/^\d{4}-\d{2}$/.test(k) && Number.isFinite(n) && n > 0) {
        monthlyMap[k] = Math.floor(n);
      }
    }
  }
  const yearlyMap: Record<string, number> = {};
  if (raw?.yearlyMap && typeof raw.yearlyMap === 'object') {
    for (const [k, v] of Object.entries(raw.yearlyMap)) {
      const n = Number(v);
      if (/^\d{4}$/.test(k) && Number.isFinite(n) && n > 0) {
        yearlyMap[k] = Math.floor(n);
      }
    }
  }
  const recentLogs: RecentVisitLog[] = Array.isArray(raw?.recentLogs)
    ? raw.recentLogs
        .filter((l: any) => l && typeof l === 'object' && typeof l.timestamp === 'number')
        .slice(0, 30)
        .map((l: any) => ({
          id: String(l.id || `log_${l.timestamp}`),
          timestamp: Number(l.timestamp),
          dateStr: String(l.dateStr || ''),
          persianDate:
            typeof l.persianDate === 'string' && l.persianDate
              ? l.persianDate
              : `${formatPersianDate(l.timestamp)} - ${formatPersianTime(l.timestamp)}`,
          deviceType: String(l.deviceType || 'دسکتاپ'),
          browser: String(l.browser || 'مرورگر وب'),
        }))
    : [];

  return {
    schemaVersion: ANALYTICS_SCHEMA_VERSION,
    isRealAnalytics: true,
    trackingStartedAt: typeof raw?.trackingStartedAt === 'string' ? raw.trackingStartedAt : '',
    totalVisits: Math.max(0, Math.floor(Number(raw?.totalVisits) || 0)),
    totalUniqueVisitors: Math.max(0, Math.floor(Number(raw?.totalUniqueVisitors) || 0)),
    todayVisits: dailyMap[dateKey] ?? Math.max(0, Math.floor(Number(raw?.todayVisits) || 0)),
    thisMonthVisits: monthlyMap[monthKey] ?? Math.max(0, Math.floor(Number(raw?.thisMonthVisits) || 0)),
    thisYearVisits: yearlyMap[yearKey] ?? Math.max(0, Math.floor(Number(raw?.thisYearVisits) || 0)),
    lastVisitTime: typeof raw?.lastVisitTime === 'string' ? raw.lastVisitTime : '',
    dailyMap,
    monthlyMap,
    yearlyMap,
    recentLogs,
  };
}

function saveLocalStatsCache(stats: VisitStats): void {
  try {
    localStorage.removeItem(LEGACY_STORAGE_KEY);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
  } catch {}
}

/**
 * Load cached real stats from localStorage (returns clean zeros if none yet)
 */
export function getLocalVisitStats(): VisitStats {
  try {
    localStorage.removeItem(LEGACY_STORAGE_KEY);
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored);
      if (parsed && typeof parsed === 'object' && Number(parsed.schemaVersion) >= ANALYTICS_SCHEMA_VERSION) {
        return normalizeServerStats(parsed);
      }
    }
  } catch {}
  return getInitialVisitStats();
}

function fsValToJs(v: any): any {
  if (!v || typeof v !== 'object') return undefined;
  if ('nullValue' in v) return null;
  if ('booleanValue' in v) return Boolean(v.booleanValue);
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('stringValue' in v) return String(v.stringValue);
  if ('timestampValue' in v) return String(v.timestampValue);
  if ('referenceValue' in v) return String(v.referenceValue);
  if ('arrayValue' in v) {
    const vals = Array.isArray(v.arrayValue?.values) ? v.arrayValue.values : [];
    return vals.map(fsValToJs).filter((x: any) => x !== undefined);
  }
  if ('mapValue' in v) {
    const fields = v.mapValue?.fields || {};
    const out: Record<string, any> = {};
    for (const [k, fv] of Object.entries(fields)) {
      const parsed = fsValToJs(fv);
      if (parsed !== undefined) out[k] = parsed;
    }
    return out;
  }
  return undefined;
}

function jsToFsVal(val: any): any {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return { integerValue: '0' };
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  if (typeof val === 'string') return { stringValue: val };
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map((item) => jsToFsVal(item)) } };
  }
  if (typeof val === 'object') {
    const fields: Record<string, any> = {};
    for (const [k, v] of Object.entries(val)) {
      if (v !== undefined) fields[k] = jsToFsVal(v);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

function jsObjToFsFields(obj: Record<string, any>): Record<string, any> {
  const fields: Record<string, any> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) fields[k] = jsToFsVal(v);
  }
  return fields;
}

async function fetchAnalyticsSummaryDirectFirestore(timeoutMs = 5000): Promise<Record<string, any> | null> {
  if (isQuotaLimitExceeded()) return null;

  try {
    if (await ensureDirectFirestoreAvailable()) {
      const snap = await Promise.race([
        getDoc(doc(db, ANALYTICS_COLLECTION, 'summary')),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs)),
      ]);
      if (snap && snap.exists()) {
        return snap.data();
      }
    }
  } catch (err) {
    if (isFirestoreQuotaError(err)) return null;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const url = `${FB_REST_BASE_URL}/${ANALYTICS_COLLECTION}/summary?key=${encodeURIComponent(firebaseConfig.apiKey)}`;
    const res = await fetch(url, { method: 'GET', cache: 'no-store', signal: controller.signal });
    if (res.status === 404) return null;
    const text = await res.text();
    if (res.status === 429 || text.includes('RESOURCE_EXHAUSTED') || isFirestoreQuotaError(text)) {
      notifyQuotaExceeded();
      return null;
    }
    if (!res.ok) return null;
    const docJson = JSON.parse(text);
    const parsed = fsValToJs({ mapValue: { fields: docJson?.fields || {} } });
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function writeAnalyticsSummaryDirectFirestore(payload: Record<string, any>, timeoutMs = 5000): Promise<boolean> {
  if (isQuotaLimitExceeded()) return false;

  try {
    if (await ensureDirectFirestoreAvailable()) {
      const summaryRef = doc(db, ANALYTICS_COLLECTION, 'summary');
      await Promise.race([
        setDoc(summaryRef, payload),
        new Promise<void>((_, reject) => setTimeout(() => reject(new Error('ANALYTICS_TIMEOUT')), timeoutMs)),
      ]);
      return true;
    }
  } catch (err) {
    if (isFirestoreQuotaError(err)) return false;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const url = `${FB_REST_BASE_URL}/${ANALYTICS_COLLECTION}/summary?key=${encodeURIComponent(firebaseConfig.apiKey)}`;
    const res = await fetch(url, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields: jsObjToFsFields(payload) }),
      signal: controller.signal,
    });
    const text = await res.text();
    if (res.status === 429 || text.includes('RESOURCE_EXHAUSTED') || isFirestoreQuotaError(text)) {
      notifyQuotaExceeded();
      return false;
    }
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function callAnalyticsEndpoint(
  endpoint: 'visits' | 'visit' | 'reset',
  options: { method?: 'GET' | 'POST'; body?: any; force?: boolean; timeoutMs?: number } = {}
): Promise<any | null> {
  const method = options.method || 'GET';
  const timeoutMs = options.timeoutMs || 7000;
  const init: RequestInit = {
    method,
    cache: 'no-store',
  };
  if (method === 'POST') {
    init.headers = { 'Content-Type': 'application/json' };
    init.body = JSON.stringify(options.body ?? {});
  }

  const tryFetch = async (url: string): Promise<{ unsupported: boolean; quotaExceeded: boolean; json: any | null }> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { ...init, signal: controller.signal });
      const text = await res.text();
      const trimmed = text.trimStart();
      if (
        res.status === 404 ||
        res.status === 405 ||
        trimmed.startsWith('<!') ||
        trimmed.startsWith('<?php')
      ) {
        return { unsupported: true, quotaExceeded: false, json: null };
      }
      const parsed = JSON.parse(text);
      if (res.status === 429 || parsed?.quotaExceeded === true) {
        notifyQuotaExceeded();
        return { unsupported: false, quotaExceeded: true, json: null };
      }
      if (res.status === 400 && parsed?.error === 'Invalid relay request') {
        return { unsupported: true, quotaExceeded: false, json: null };
      }
      return { unsupported: false, quotaExceeded: false, json: res.ok ? parsed : null };
    } catch {
      return { unsupported: false, quotaExceeded: false, json: null };
    } finally {
      clearTimeout(timer);
    }
  };

  const nodeQuery = endpoint === 'visits' ? `?t=${Date.now()}${options.force ? '&force=1' : ''}` : '';
  const nodePath = `/api/analytics/${endpoint}${nodeQuery}`;

  // Tier 1: Same-origin Node / Express server
  if (!sameOriginNodeAnalyticsUnsupported) {
    const res = await tryFetch(resolveBackendApiUrl(nodePath));
    if (res.quotaExceeded) return null;
    if (res.unsupported) {
      sameOriginNodeAnalyticsUnsupported = true;
    } else if (res.json?.ok) {
      return res.json;
    }
  }

  // Tier 2: Same-origin cPanel/LiteSpeed PHP relay (/api/cloud-relay.php)
  if (!sameOriginPhpAnalyticsUnsupported) {
    const phpQuery = endpoint === 'visits' ? `&t=${Date.now()}` : '';
    const phpPath = `/api/cloud-relay.php?action=analytics_${endpoint}${phpQuery}`;
    const res = await tryFetch(resolvePhpRelayPath(phpPath));
    if (res.quotaExceeded && res.json?.storageEngine !== 'mysql' && res.json?.storageEngine !== 'sqlite') return null;
    if (res.unsupported) {
      sameOriginPhpAnalyticsUnsupported = true;
    } else if (res.json?.ok) {
      return res.json;
    }
  }

  if (isDedicatedHostMysqlActive()) {
    return null;
  }

  // Tier 3: Shared Cloud Run relay server
  if (typeof window !== 'undefined' && window.location.origin !== CLOUD_RUN_RELAY_ORIGIN) {
    const fallbackRes = await tryFetch(`${CLOUD_RUN_RELAY_ORIGIN}${nodePath}`);
    if (fallbackRes.quotaExceeded) return null;
    if (fallbackRes.json?.ok) {
      return fallbackRes.json;
    }
  }

  return null;
}

/**
 * Fetch real aggregated visit stats from the server & cloud without incrementing visit counters
 */
export async function fetchVisitStats(force = false): Promise<VisitStats> {
  try {
    const res = await callAnalyticsEndpoint('visits', {
      method: 'GET',
      force,
    });
    if (res?.ok && res?.stats) {
      const normalized = normalizeServerStats(res.stats);
      saveLocalStatsCache(normalized);
      return normalized;
    }
  } catch {}

  // Tier 4 fallback: read real v2 summary directly from Firestore SDK or REST
  try {
    const data = await fetchAnalyticsSummaryDirectFirestore();
    if (data && Number(data?.schemaVersion) >= ANALYTICS_SCHEMA_VERSION) {
      const normalized = normalizeServerStats(data);
      saveLocalStatsCache(normalized);
      return normalized;
    }
  } catch (err) {
    isFirestoreQuotaError(err);
  }

  return getLocalVisitStats();
}

/**
 * Record 1 real site visit for the active session (deduplicated client & server side)
 */
export async function trackPageVisit(): Promise<VisitStats> {
  const visitorId = getOrCreateVisitorId();
  const sessionId = getOrCreateSessionId();
  const deviceType = getDeviceType();
  const browser = getBrowserName();

  // Client-side deduplication: at most 1 visit per session or 10-minute window
  let skipNetworkTrack = false;
  try {
    if (sessionStorage.getItem(SESSION_TRACKED_FLAG) === '1') {
      skipNetworkTrack = true;
    } else {
      const prevTs = Number(localStorage.getItem(LAST_TRACKED_AT_KEY) || '0');
      if (prevTs && Date.now() - prevTs < 600_000) {
        skipNetworkTrack = true;
      }
    }
  } catch {}

  if (skipNetworkTrack) {
    return fetchVisitStats();
  }

  try {
    const res = await callAnalyticsEndpoint('visit', {
      method: 'POST',
      body: {
        visitorId,
        sessionId,
        deviceType,
        browser,
      },
    });

    if (res?.ok && res?.stats) {
      try {
        sessionStorage.setItem(SESSION_TRACKED_FLAG, '1');
        localStorage.setItem(LAST_TRACKED_AT_KEY, String(Date.now()));
        localStorage.setItem(UNIQUE_COUNTED_KEY, '1');
      } catch {}
      const normalized = normalizeServerStats(res.stats);
      saveLocalStatsCache(normalized);
      return normalized;
    }
  } catch {}

  // Tier 4 fallback: write real visit directly to Firestore summary if backend relays are unavailable
  if (!isQuotaLimitExceeded()) {
    try {
      const now = new Date();
      const nowMs = now.getTime();
      const nowIso = now.toISOString();
      const { dateKey, monthKey, yearKey } = getTehranDateKeys(now);
      const existingRaw = await fetchAnalyticsSummaryDirectFirestore();
      const existing =
        existingRaw && Number(existingRaw.schemaVersion) >= ANALYTICS_SCHEMA_VERSION
          ? normalizeServerStats(existingRaw)
          : getInitialVisitStats();

      let isNewUnique = false;
      try {
        isNewUnique = localStorage.getItem(UNIQUE_COUNTED_KEY) !== '1';
      } catch {}

      const dailyMap: Record<string, number> = { ...existing.dailyMap };
      dailyMap[dateKey] = (dailyMap[dateKey] || 0) + 1;
      const sortedDaily = Object.entries(dailyMap)
        .sort(([a], [b]) => (a > b ? -1 : 1))
        .slice(0, 120);
      const trimmedDaily: Record<string, number> = Object.fromEntries(sortedDaily);

      const monthlyMap: Record<string, number> = { ...existing.monthlyMap };
      monthlyMap[monthKey] = (monthlyMap[monthKey] || 0) + 1;

      const yearlyMap: Record<string, number> = { ...existing.yearlyMap };
      yearlyMap[yearKey] = (yearlyMap[yearKey] || 0) + 1;

      const newLog: RecentVisitLog = {
        id: `log_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
        timestamp: nowMs,
        dateStr: dateKey,
        deviceType,
        browser,
      };
      const recentLogs = [newLog, ...(existing.recentLogs || [])]
        .slice(0, 30)
        .map(({ persianDate: _ignored, ...rest }) => rest);

      const updatedPayload = {
        schemaVersion: ANALYTICS_SCHEMA_VERSION,
        trackingStartedAt: existing.trackingStartedAt || nowIso,
        totalVisits: existing.totalVisits + 1,
        totalUniqueVisitors: existing.totalUniqueVisitors + (isNewUnique ? 1 : 0),
        lastVisitTime: nowIso,
        dailyMap: trimmedDaily,
        monthlyMap,
        yearlyMap,
        recentLogs,
      };

      const saved = await writeAnalyticsSummaryDirectFirestore(updatedPayload);
      if (saved) {
        try {
          sessionStorage.setItem(SESSION_TRACKED_FLAG, '1');
          localStorage.setItem(LAST_TRACKED_AT_KEY, String(nowMs));
          localStorage.setItem(UNIQUE_COUNTED_KEY, '1');
        } catch {}
        const normalized = normalizeServerStats(updatedPayload);
        saveLocalStatsCache(normalized);
        return normalized;
      }
    } catch (err) {
      isFirestoreQuotaError(err);
    }
  }

  return getLocalVisitStats();
}

/**
 * Subscribe to real server & cloud aggregated visit statistics
 */
export function subscribeToVisitStats(onUpdate: (stats: VisitStats) => void): () => void {
  const cached = getLocalVisitStats();
  onUpdate(cached);

  let cancelled = false;

  // Immediately pull authoritative aggregated stats from the host server
  fetchVisitStats()
    .then((fresh) => {
      if (!cancelled) {
        onUpdate(fresh);
      }
    })
    .catch(() => {});

  // Also listen to Firestore summary updates if direct Firestore connection is active and v2 schema exists
  let unsubFirestore: (() => void) | null = null;
  try {
    if (!isQuotaLimitExceeded()) {
      const summaryRef = doc(db, ANALYTICS_COLLECTION, 'summary');
      unsubFirestore = attachDirectListener(() =>
        onSnapshot(
          summaryRef,
          (snapshot) => {
            if (cancelled || !snapshot.exists()) return;
            const remoteData = snapshot.data();
            if (Number(remoteData?.schemaVersion) >= ANALYTICS_SCHEMA_VERSION) {
              const normalized = normalizeServerStats(remoteData);
              saveLocalStatsCache(normalized);
              onUpdate(normalized);
            }
          },
          (err) => {
            if (!isFirestoreQuotaError(err)) {
              console.warn('Firestore analytics subscription warning:', err);
            }
          }
        )
      );
    }
  } catch {}

  return () => {
    cancelled = true;
    if (typeof unsubFirestore === 'function') {
      try {
        unsubFirestore();
      } catch {}
    }
  };
}

/**
 * Reset all visit analytics cleanly to zero on server, cloud, and local cache (Admin only)
 */
export async function resetVisitStats(): Promise<VisitStats> {
  const startedAt = new Date().toISOString();
  let fresh: VisitStats = {
    ...getInitialVisitStats(),
    trackingStartedAt: startedAt,
  };
  let syncedViaServer = false;

  try {
    const res = await callAnalyticsEndpoint('reset', {
      method: 'POST',
      body: {},
    });
    if (res?.ok && res?.stats) {
      fresh = normalizeServerStats(res.stats);
      syncedViaServer = true;
    }
  } catch {}

  saveLocalStatsCache(fresh);
  try {
    sessionStorage.removeItem(SESSION_TRACKED_FLAG);
    localStorage.removeItem(LAST_TRACKED_AT_KEY);
    localStorage.removeItem(UNIQUE_COUNTED_KEY);
  } catch {}

  if (!syncedViaServer) {
    try {
      await writeAnalyticsSummaryDirectFirestore({
        schemaVersion: ANALYTICS_SCHEMA_VERSION,
        trackingStartedAt: fresh.trackingStartedAt || startedAt,
        totalVisits: 0,
        totalUniqueVisitors: 0,
        lastVisitTime: '',
        dailyMap: {},
        monthlyMap: {},
        yearlyMap: {},
        recentLogs: [],
      });
    } catch (err) {
      isFirestoreQuotaError(err);
    }
  }

  return fresh;
}
