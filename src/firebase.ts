import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import {
  initializeFirestore,
  getFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentMultipleTabManager,
  collection,
  doc,
  setDoc,
  deleteDoc,
  onSnapshot,
  writeBatch,
  getDoc,
  getDocs,
  getDocFromServer,
  query,
  where,
  orderBy,
  limit,
  disableNetwork,
  enableNetwork,
  setLogLevel,
  arrayUnion,
  arrayRemove,
  increment,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import {
  FamilyMember,
  TreeCardDisplayConfig,
  MemberDetailDisplayConfig,
  QuranGatheringSession,
  QuranGatheringParticipant,
  QuranHostVolunteer,
  QuranSessionReportRecord,
  DEFAULT_QURAN_SESSION,
  ReunionSettings,
  ReunionAttendee,
  DEFAULT_REUNION_SETTINGS,
  FeaturesVisibilityConfig,
  DEFAULT_FEATURES_VISIBILITY,
  PersianFont,
  ThemeMode,
  PasscodeLocksMap,
  DEFAULT_PASSCODE_LOCKS,
  CharityFundSettings,
  CharityPublicReportVisibility,
  DEFAULT_CHARITY_FUND_SETTINGS,
  CharityFundMember,
  CharityFundTransaction,
  CharityLoanRecord,
  CharityMemberCredentialEntry,
  CommunityAd,
  CommunityAdsSettings,
  DEFAULT_COMMUNITY_ADS_SETTINGS,
} from './types';
import type { BranchColorConfig } from './utils/branchHelper';
import { normalizeFamilyMembers, fetchNormalizedInitialData } from './utils/memberDataNormalizer';
import { isCapacitorNativeApp, resolvePhpRelayPath } from './utils/platformApi';
import { sanitizeCharityTransactionPublic, sanitizeCharityLoanPublic } from './utils/charityFundAnalytics';
import { APP_VERSION } from './version';

// Initialize Firebase App
const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);

// Use specified firestoreDatabaseId if available
const databaseId = firebaseConfig.firestoreDatabaseId && firebaseConfig.firestoreDatabaseId !== ''
  ? firebaseConfig.firestoreDatabaseId
  : '(default)';

// Suppress internal @firebase/firestore SDK console.error noise ("Could not reach Cloud Firestore backend")
// when direct streaming is offline/blocked; app-level error handlers & multi-tier Server Relay handle errors cleanly.
setLogLevel('silent');

function initFirestoreSafely() {
  // Prefer persistent IndexedDB local cache so page reloads reuse cached docs without re-reading the entire DB
  try {
    return initializeFirestore(
      app,
      {
        ignoreUndefinedProperties: true,
        experimentalAutoDetectLongPolling: true,
        localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
      },
      databaseId
    );
  } catch {
    try {
      return initializeFirestore(
        app,
        {
          ignoreUndefinedProperties: true,
          experimentalAutoDetectLongPolling: true,
          localCache: memoryLocalCache(),
        },
        databaseId
      );
    } catch {
      try {
        return getFirestore(app, databaseId);
      } catch {
        return getFirestore(app);
      }
    }
  }
}

export const db = initFirestoreSafely();

export const HOST_ONLY_ORIGIN_KEY = 'shajareh_host_only_origin_v1';

function isHostedPhpPinnedOnThisOrigin(): boolean {
  if (typeof window === 'undefined' || isCapacitorNativeApp()) return false;
  try {
    const envHostOnly = String((import.meta as any)?.env?.VITE_HOST_ONLY_MODE || '').toLowerCase() === 'true';
    if (envHostOnly) return true;
    const pinnedOrigin = localStorage.getItem(HOST_ONLY_ORIGIN_KEY);
    return Boolean(pinnedOrigin && pinnedOrigin === window.location.origin);
  } catch {
    return false;
  }
}

const initialHostPinned = isHostedPhpPinnedOnThisOrigin();

// Track direct Firestore connectivity vs Server Relay / Dedicated Host MySQL mode
let directFirestoreReachable: boolean | null = initialHostPinned ? false : null;
let directConnectionCheckPromise: Promise<boolean> | null = null;
const activeDirectUnsubscribers = new Set<() => void>();
let serverRelayActive = initialHostPinned;
let dedicatedHostMysqlActive = initialHostPinned;
let hostStorageEngineState: 'mysql' | 'sqlite' | 'mysql_error' | null = null;
let hostStorageErrorMessage: string | null = null;
let lastKnownGlobalSettings: GlobalSettings | null = null;
const relayStatusListeners = new Set<(active: boolean) => void>();
const dedicatedMysqlListeners = new Set<(active: boolean) => void>();

export function isHostOriginPinned(): boolean {
  return isHostedPhpPinnedOnThisOrigin();
}

export function getHostStorageDiagnosticsState(): {
  pinned: boolean;
  dedicatedActive: boolean;
  engine: 'mysql' | 'sqlite' | 'mysql_error' | null;
  error: string | null;
} {
  return {
    pinned: isHostedPhpPinnedOnThisOrigin(),
    dedicatedActive: dedicatedHostMysqlActive,
    engine: hostStorageEngineState,
    error: hostStorageErrorMessage,
  };
}

export function setHostOriginPinned(pinned: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (pinned) {
      localStorage.setItem(HOST_ONLY_ORIGIN_KEY, window.location.origin);
      activateDedicatedHostMysqlMode();
    } else {
      localStorage.removeItem(HOST_ONLY_ORIGIN_KEY);
      dedicatedHostMysqlActive = false;
      hostStorageEngineState = null;
      hostStorageErrorMessage = null;
      dedicatedMysqlListeners.forEach((fn) => {
        try {
          fn(false);
        } catch {}
      });
    }
  } catch {}
}

export function isServerRelayActive(): boolean {
  return serverRelayActive;
}

export function isDedicatedHostMysqlActive(): boolean {
  return dedicatedHostMysqlActive;
}

export function subscribeDedicatedHostMysqlStatus(listener: (active: boolean) => void): () => void {
  dedicatedMysqlListeners.add(listener);
  listener(dedicatedHostMysqlActive);
  return () => {
    dedicatedMysqlListeners.delete(listener);
  };
}

export function subscribeServerRelayStatus(listener: (active: boolean) => void): () => void {
  relayStatusListeners.add(listener);
  listener(serverRelayActive);
  return () => {
    relayStatusListeners.delete(listener);
  };
}

function setServerRelayActive(active: boolean) {
  if (serverRelayActive !== active) {
    serverRelayActive = active;
    relayStatusListeners.forEach((fn) => {
      try {
        fn(active);
      } catch {}
    });
  }
}

function isPhpHostStorageResponse(data: any): boolean {
  return Boolean(
    data &&
      (data.storageEngine === 'mysql' ||
        data.storageEngine === 'sqlite' ||
        data.mysqlConnected === true ||
        data.hostStorageConnected === true)
  );
}

function recordPhpHostEngineInfo(data: any) {
  if (!data || typeof data !== 'object') return;
  if (data.storageEngine === 'mysql' || data.storageEngine === 'sqlite' || data.storageEngine === 'mysql_error') {
    hostStorageEngineState = data.storageEngine;
  }
  if (data.storageEngine === 'mysql_error') {
    hostStorageErrorMessage = String(data.mysqlError || data.error || 'خطا در اتصال به دیتابیس MySQL هاست');
  } else if (data.storageEngine === 'mysql' || data.storageEngine === 'sqlite') {
    hostStorageErrorMessage = null;
  }
}

function activateDedicatedHostMysqlMode() {
  if (typeof window !== 'undefined' && !isCapacitorNativeApp()) {
    try {
      if (window.location.origin !== CLOUD_RUN_RELAY_ORIGIN) {
        localStorage.setItem(HOST_ONLY_ORIGIN_KEY, window.location.origin);
      }
    } catch {}
  }
  sameOriginNodeApiUnsupported = true;
  if (!dedicatedHostMysqlActive) {
    dedicatedHostMysqlActive = true;
    dedicatedMysqlListeners.forEach((fn) => {
      try {
        fn(true);
      } catch {}
    });
  }
  readQuotaCooldownUntil = 0;
  writeQuotaCooldownUntil = 0;
  syncQuotaListeners();
  switchToServerRelayMode();
}

/**
 * Helper to identify Firestore Quota Exceeded / Resource Exhausted limits
 * Separates READ quota (50k/day) from WRITE quota (20k/day) with short auto-recovering cooldowns
 * so a read boundary 429 NEVER blocks user proposal submissions or admin approvals.
 */
let readQuotaCooldownUntil = 0;
let writeQuotaCooldownUntil = 0;
let quotaExceededState = false;
const CLIENT_QUOTA_COOLDOWN_MS = 25_000;
let quotaResetTimer: any = null;
const quotaListeners = new Set<(isExceeded: boolean) => void>();

function syncQuotaListeners() {
  const now = Date.now();
  const next = !dedicatedHostMysqlActive && (now < readQuotaCooldownUntil || now < writeQuotaCooldownUntil);
  if (next !== quotaExceededState) {
    quotaExceededState = next;
    quotaListeners.forEach((listener) => {
      try {
        listener(next);
      } catch {}
    });
  }
  if (next) {
    const remaining = Math.max(readQuotaCooldownUntil - now, writeQuotaCooldownUntil - now, 1000);
    if (quotaResetTimer) clearTimeout(quotaResetTimer);
    quotaResetTimer = setTimeout(() => {
      syncQuotaListeners();
    }, remaining + 100);
  }
}

export function isReadQuotaCooldownActive(): boolean {
  if (dedicatedHostMysqlActive) return false;
  const active = Date.now() < readQuotaCooldownUntil;
  if (!active && quotaExceededState && Date.now() >= writeQuotaCooldownUntil) {
    syncQuotaListeners();
  }
  return active;
}

export function isWriteQuotaCooldownActive(): boolean {
  if (dedicatedHostMysqlActive) return false;
  const active = Date.now() < writeQuotaCooldownUntil;
  if (!active && quotaExceededState && Date.now() >= readQuotaCooldownUntil) {
    syncQuotaListeners();
  }
  return active;
}

export function isQuotaLimitExceeded(): boolean {
  syncQuotaListeners();
  return quotaExceededState;
}

export function subscribeToQuotaStatus(listener: (isExceeded: boolean) => void): () => void {
  quotaListeners.add(listener);
  syncQuotaListeners();
  listener(quotaExceededState);
  return () => {
    quotaListeners.delete(listener);
  };
}

export function notifyReadQuotaExceeded() {
  if (dedicatedHostMysqlActive) return;
  readQuotaCooldownUntil = Date.now() + CLIENT_QUOTA_COOLDOWN_MS;
  syncQuotaListeners();
}

export function notifyWriteQuotaExceeded() {
  if (dedicatedHostMysqlActive) return;
  writeQuotaCooldownUntil = Date.now() + CLIENT_QUOTA_COOLDOWN_MS;
  syncQuotaListeners();
}

export function notifyQuotaExceeded() {
  notifyReadQuotaExceeded();
}

export function isFirestoreQuotaError(error: any, opKind: 'read' | 'write' = 'read'): boolean {
  if (dedicatedHostMysqlActive || !error) return false;
  const msg = (
    String(error?.message || '') + ' ' +
    String(error?.details || '') + ' ' +
    String(error?.code || '') + ' ' +
    String(error?.name || '') + ' ' +
    String(error || '')
  ).toLowerCase();

  const isQuota = (
    msg.includes('resource-exhausted') ||
    msg.includes('quota limit exceeded') ||
    msg.includes('quota exceeded') ||
    msg.includes('free daily read units') ||
    msg.includes('free daily write units') ||
    msg.includes('quota metric') ||
    msg.includes('free tier database') ||
    msg.includes('database cannot exceed free quota') ||
    msg.includes('quota checks') ||
    msg.includes('billing instrument')
  );

  if (isQuota) {
    if (msg.includes('free daily read units')) {
      notifyReadQuotaExceeded();
    } else if (msg.includes('free daily write units') || opKind === 'write') {
      notifyWriteQuotaExceeded();
    } else {
      notifyReadQuotaExceeded();
    }
  }
  return isQuota;
}

export interface CloudSnapshotPayload {
  ok: boolean;
  via?: string;
  storageEngine?: 'mysql' | 'sqlite' | 'mysql_error' | 'firestore';
  hostStorageConnected?: boolean;
  quotaExceeded?: boolean;
  version?: string;
  buildTimestamp?: string;
  dataRevision?: string;
  settingsRevision?: string;
  serverTime?: string;
  members?: Record<string, FamilyMember> | null;
  settings?: GlobalSettings | null;
  featuresVisibility?: FeaturesVisibilityConfig | null;
  deletedIds?: string[] | null;
  proposals?: ChangeProposal[] | null;
  quranSession?: QuranGatheringSession | null;
  quranVolunteers?: QuranHostVolunteer[] | null;
  quranReports?: QuranSessionReportRecord[] | null;
  reunionSettings?: ReunionSettings | null;
  reunionAttendees?: ReunionAttendee[] | null;
  resemblanceVotes?: Record<string, number> | null;
  passcodeLocks?: PasscodeLocksMap | null;
  charitySettings?: CharityFundSettings | null;
  charityMembers?: CharityFundMember[] | null;
  charityTransactions?: CharityFundTransaction[] | null;
  charityLoans?: CharityLoanRecord[] | null;
  communityAdsSettings?: CommunityAdsSettings | null;
  communityAds?: CommunityAd[] | null;
  error?: string;
}

export const CLOUD_RUN_RELAY_ORIGIN =
  'https://ais-pre-gc2mw65bwstjkcrctnijm2-64644908333.europe-west1.run.app';

export const SYNCED_DATA_REVISION_KEY = 'shajareh_synced_data_revision_v1';
export const SYNCED_SETTINGS_REVISION_KEY = 'shajareh_synced_settings_revision_v1';
const localDataRevisionListeners = new Set<(rev: string) => void>();
const localSettingsRevisionListeners = new Set<(rev: string) => void>();

export function getSyncedDataRevision(): string {
  if (typeof window === 'undefined') return '';
  try {
    return localStorage.getItem(SYNCED_DATA_REVISION_KEY) || '';
  } catch {
    return '';
  }
}

export function getSyncedSettingsRevision(): string {
  if (typeof window === 'undefined') return '';
  try {
    return localStorage.getItem(SYNCED_SETTINGS_REVISION_KEY) || '';
  } catch {
    return '';
  }
}

export function markLocallySyncedDataRevision(rev: string): void {
  if (!rev || typeof window === 'undefined') return;
  try {
    localStorage.setItem(SYNCED_DATA_REVISION_KEY, rev);
  } catch {}
  localDataRevisionListeners.forEach((fn) => {
    try {
      fn(rev);
    } catch {}
  });
}

export function markLocallySyncedSettingsRevision(rev: string): void {
  if (!rev || typeof window === 'undefined') return;
  try {
    localStorage.setItem(SYNCED_SETTINGS_REVISION_KEY, rev);
  } catch {}
  localSettingsRevisionListeners.forEach((fn) => {
    try {
      fn(rev);
    } catch {}
  });
}

export function subscribeLocalDataRevision(listener: (rev: string) => void): () => void {
  localDataRevisionListeners.add(listener);
  return () => {
    localDataRevisionListeners.delete(listener);
  };
}

export function subscribeLocalSettingsRevision(listener: (rev: string) => void): () => void {
  localSettingsRevisionListeners.add(listener);
  return () => {
    localSettingsRevisionListeners.delete(listener);
  };
}

const SETTINGS_MUTATING_RELAY_ACTIONS = new Set([
  'save_settings',
  'save_features_visibility',
  'save_charity_settings',
  'save_community_ads_settings',
]);

const CONTENT_MUTATING_RELAY_ACTIONS = new Set([
  'save_member',
  'save_members_batch',
  'delete_member',
  'delete_members_batch',
  'clear_all_members',
  'save_all_members',
  'save_deleted_ids',
  'remove_deleted_ids',
  'approve_proposal',
  'save_quran_session',
  'save_quran_volunteer',
  'delete_quran_volunteer',
  'save_quran_report',
  'delete_quran_report',
  'save_cemetery_map',
  'delete_cemetery_map',
  'save_reunion_settings',
  'save_reunion_attendee',
  'approve_all_reunion_attendees',
  'delete_reunion_attendee',
  'save_community_ad',
  'delete_community_ad',
]);

export async function bumpRemoteDataRevision(reason = 'direct_client_write'): Promise<void> {
  if (typeof window === 'undefined') return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;
  const isSettingsOnly = SETTINGS_MUTATING_RELAY_ACTIONS.has(reason);
  if (isSettingsOnly) {
    markLocallySyncedSettingsRevision(`srev_${Date.now().toString(36)}_local`);
  } else if (reason !== 'submit_proposal' && reason !== 'reject_proposal') {
    markLocallySyncedDataRevision(`rev_${Date.now().toString(36)}_local`);
  }
  const postOpts: RequestInit = {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' },
    body: JSON.stringify({ reason }),
  };
  try {
    if (!sameOriginNodeApiUnsupported) {
      const res = await fetchJsonWithTimeout('/api/cloud/bump-revision', postOpts, 4000);
      if (res && res.status !== 404 && res.status !== 405 && res.json?.ok) {
        if (!isSettingsOnly && res.json?.dataRevision && reason !== 'submit_proposal' && reason !== 'reject_proposal') {
          markLocallySyncedDataRevision(String(res.json.dataRevision));
        }
        if (isSettingsOnly && res.json?.settingsRevision) {
          markLocallySyncedSettingsRevision(String(res.json.settingsRevision));
        }
        return;
      }
      if (res && (res.status === 404 || res.status === 405)) {
        sameOriginNodeApiUnsupported = true;
      }
    }
    if (!sameOriginPhpRelayUnsupported) {
      const res = await fetchJsonWithTimeout(resolvePhpRelayPath('/api/cloud-relay.php?action=bump_revision'), postOpts, 4000);
      if (res && res.status !== 404 && res.status !== 405 && res.json?.ok) {
        if (isPhpHostStorageResponse(res.json)) activateDedicatedHostMysqlMode();
        if (!isSettingsOnly && res.json?.dataRevision && reason !== 'submit_proposal' && reason !== 'reject_proposal') {
          markLocallySyncedDataRevision(String(res.json.dataRevision));
        }
        if (isSettingsOnly && res.json?.settingsRevision) {
          markLocallySyncedSettingsRevision(String(res.json.settingsRevision));
        }
        return;
      }
    }
    if (!dedicatedHostMysqlActive && window.location.origin !== CLOUD_RUN_RELAY_ORIGIN) {
      const res = await fetchJsonWithTimeout(`${CLOUD_RUN_RELAY_ORIGIN}/api/cloud/bump-revision`, postOpts, 4500);
      if (!isSettingsOnly && res?.json?.dataRevision && reason !== 'submit_proposal' && reason !== 'reject_proposal') {
        markLocallySyncedDataRevision(String(res.json.dataRevision));
      }
      if (isSettingsOnly && res?.json?.settingsRevision) {
        markLocallySyncedSettingsRevision(String(res.json.settingsRevision));
      }
    }
  } catch {}
}

const relaySnapshotListeners = new Set<(snapshot: CloudSnapshotPayload) => void>();
let inFlightRelaySnapshotPromise: Promise<CloudSnapshotPayload | null> | null = null;
let inFlightRelayIncludesProposals = false;
let lastRelaySuccessAt = 0;
let lastRelayIncludedProposals = false;
const activeProposalsListeners = new Set<(items: ChangeProposal[]) => void>();

function isAdminSessionHint(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const storedRole = localStorage.getItem('shajareh_admin_role') || sessionStorage.getItem('shajareh_admin_role');
    if (storedRole === 'super' || storedRole === 'editor') return true;
    return localStorage.getItem('shajareh_admin_authenticated') === 'true';
  } catch {
    return false;
  }
}

// Remember unsupported same-origin endpoints (e.g., 404 on static hosting or native Capacitor APK) so we don't re-hit 404s
let sameOriginNodeApiUnsupported = isCapacitorNativeApp() || initialHostPinned;
let sameOriginPhpRelayUnsupported = false;

const FB_DOC_BASE_PATH = `projects/${firebaseConfig.projectId}/databases/${databaseId}/documents`;
const FB_REST_BASE_URL = `https://firestore.googleapis.com/v1/${FB_DOC_BASE_PATH}`;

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

function fsDocToJs(docJson: any): { id: string; data: Record<string, any> } | null {
  if (!docJson || typeof docJson.name !== 'string') return null;
  const parts = docJson.name.split('/');
  const id = decodeURIComponent(parts[parts.length - 1] || '');
  const fields = docJson.fields || {};
  const data: Record<string, any> = {};
  for (const [k, fv] of Object.entries(fields)) {
    const parsed = fsValToJs(fv);
    if (parsed !== undefined) data[k] = parsed;
  }
  return { id, data };
}

function jsToFsVal(v: any): any {
  if (v === null) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) return { nullValue: null };
    return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  }
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) {
    return {
      arrayValue: {
        values: v.filter((x) => x !== undefined).map(jsToFsVal),
      },
    };
  }
  if (typeof v === 'object') {
    return { mapValue: { fields: jsObjToFsFields(v) } };
  }
  return { stringValue: String(v) };
}

function jsObjToFsFields(obj: Record<string, any>): Record<string, any> {
  const fields: Record<string, any> = {};
  for (const [k, v] of Object.entries(obj || {})) {
    if (v !== undefined) {
      fields[k] = jsToFsVal(v);
    }
  }
  return fields;
}

async function fetchJsonWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 9000): Promise<{ status: number; json: any } | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    const text = await res.text();
    if (text.trimStart().startsWith('<?php') || text.trimStart().startsWith('<!')) {
      return { status: res.status || 404, json: null };
    }
    if (!ct.includes('json') && !text.trimStart().startsWith('{') && !text.trimStart().startsWith('[')) {
      return { status: res.status || 404, json: null };
    }
    try {
      return { status: res.status, json: JSON.parse(text) };
    } catch {
      return { status: res.status || 500, json: null };
    }
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function directRestRunStructuredQuery(
  structuredQuery: Record<string, any>,
  timeoutMs = 12000
): Promise<Array<{ id: string; data: Record<string, any> }>> {
  if (dedicatedHostMysqlActive) {
    throw new Error('DEDICATED_HOST_ACTIVE');
  }
  const url = `${FB_REST_BASE_URL}:runQuery?key=${encodeURIComponent(firebaseConfig.apiKey)}`;
  const res = await fetchJsonWithTimeout(
    url,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ structuredQuery }),
    },
    timeoutMs
  );
  if (!res || res.status < 200 || res.status >= 300 || !Array.isArray(res.json)) {
    if (res?.status === 429) {
      notifyQuotaExceeded();
      throw new Error('Quota exceeded');
    }
    throw new Error(`REST runQuery failed (${res?.status ?? 'network'})`);
  }
  const out: Array<{ id: string; data: Record<string, any> }> = [];
  for (const row of res.json) {
    if (row?.document) {
      const parsed = fsDocToJs(row.document);
      if (parsed) out.push(parsed);
    }
  }
  return out;
}

async function directRestRunQuery(collectionName: string, timeoutMs = 10000): Promise<Array<{ id: string; data: Record<string, any> }>> {
  return directRestRunStructuredQuery({ from: [{ collectionId: collectionName }] }, timeoutMs);
}

async function directRestRunPendingProposals(timeoutMs = 15000): Promise<Array<{ id: string; data: Record<string, any> }>> {
  const rows = await directRestRunStructuredQuery(
    {
      from: [{ collectionId: PROPOSALS_COLLECTION }],
      where: {
        fieldFilter: {
          field: { fieldPath: 'status' },
          op: 'EQUAL',
          value: { stringValue: 'pending' },
        },
      },
    },
    timeoutMs
  );
  rows.sort((a, b) => new Date(b.data?.timestamp || 0).getTime() - new Date(a.data?.timestamp || 0).getTime());
  return rows;
}

async function directRestRunPendingAndRecentProposals(recentLimit = 100, timeoutMs = 15000): Promise<Array<{ id: string; data: Record<string, any> }>> {
  const [pendingRes, recentRes] = await Promise.allSettled([
    directRestRunPendingProposals(timeoutMs),
    directRestRunStructuredQuery(
      {
        from: [{ collectionId: PROPOSALS_COLLECTION }],
        orderBy: [{ field: { fieldPath: 'timestamp' }, direction: 'DESCENDING' }],
        limit: recentLimit,
      },
      timeoutMs
    ).catch((err) => {
      if (err?.message === 'Quota exceeded') throw err;
      return directRestRunQuery(PROPOSALS_COLLECTION, timeoutMs);
    }),
  ]);
  if (pendingRes.status === 'rejected' && recentRes.status === 'rejected') {
    throw pendingRes.reason;
  }
  const merged = new Map<string, { id: string; data: Record<string, any> }>();
  if (pendingRes.status === 'fulfilled') {
    for (const item of pendingRes.value) {
      if (item?.id) merged.set(item.id, item);
    }
  }
  if (recentRes.status === 'fulfilled') {
    for (const item of recentRes.value) {
      if (item?.id && !merged.has(item.id)) merged.set(item.id, item);
    }
  }
  return Array.from(merged.values());
}

async function directRestGetDoc(col: string, docId: string, timeoutMs = 6000): Promise<Record<string, any> | null> {
  if (dedicatedHostMysqlActive) return null;
  const url = `${FB_REST_BASE_URL}/${encodeURIComponent(col)}/${encodeURIComponent(docId)}?key=${encodeURIComponent(firebaseConfig.apiKey)}`;
  const res = await fetchJsonWithTimeout(url, { method: 'GET' }, timeoutMs);
  if (!res) throw new Error('REST get network error');
  if (res.status === 404) return null;
  if (res.status === 429) {
    notifyQuotaExceeded();
    throw new Error('Quota exceeded');
  }
  if (res.status < 200 || res.status >= 300 || !res.json) {
    throw new Error(`REST get ${col}/${docId} failed (${res.status})`);
  }
  return fsDocToJs(res.json)?.data || null;
}

async function directRestSetDoc(col: string, docId: string, data: Record<string, any>, merge = false): Promise<void> {
  if (dedicatedHostMysqlActive) throw new Error('DEDICATED_HOST_ACTIVE');
  const params = new URLSearchParams({ key: firebaseConfig.apiKey });
  if (merge) {
    Object.keys(data || {}).forEach((k) => {
      if ((data as any)[k] !== undefined) {
        const safePath = /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(k) ? k : `\`${k.replace(/`/g, '')}\``;
        params.append('updateMask.fieldPaths', safePath);
      }
    });
  }
  const url = `${FB_REST_BASE_URL}/${encodeURIComponent(col)}/${encodeURIComponent(docId)}?${params.toString()}`;
  const res = await fetchJsonWithTimeout(
    url,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields: jsObjToFsFields(data) }),
    },
    9000
  );
  if (!res || res.status < 200 || res.status >= 300) {
    if (res?.status === 429) {
      notifyQuotaExceeded();
      throw new Error('Quota exceeded');
    }
    throw new Error(`REST set ${col}/${docId} failed (${res?.status ?? 'network'})`);
  }
}

async function directRestDeleteDoc(col: string, docId: string): Promise<void> {
  if (dedicatedHostMysqlActive) throw new Error('DEDICATED_HOST_ACTIVE');
  const url = `${FB_REST_BASE_URL}/${encodeURIComponent(col)}/${encodeURIComponent(docId)}?key=${encodeURIComponent(firebaseConfig.apiKey)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const res = await fetch(url, { method: 'DELETE', signal: controller.signal });
    if (res.status === 429) {
      notifyQuotaExceeded();
      throw new Error('Quota exceeded');
    }
    if (!res.ok && res.status !== 404) {
      throw new Error(`REST delete ${col}/${docId} failed (${res.status})`);
    }
  } finally {
    clearTimeout(timer);
  }
}

async function directRestCommitWrites(writes: any[]): Promise<void> {
  if (dedicatedHostMysqlActive) throw new Error('DEDICATED_HOST_ACTIVE');
  if (!writes || writes.length === 0) return;
  const url = `${FB_REST_BASE_URL}:commit?key=${encodeURIComponent(firebaseConfig.apiKey)}`;
  for (let i = 0; i < writes.length; i += 250) {
    const chunk = writes.slice(i, i + 250);
    const res = await fetchJsonWithTimeout(
      url,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ writes: chunk }),
      },
      12000
    );
    if (!res || res.status < 200 || res.status >= 300) {
      if (res?.status === 429) {
        notifyQuotaExceeded();
        throw new Error('Quota exceeded');
      }
      throw new Error(`REST commit failed (${res?.status ?? 'network'})`);
    }
  }
}

async function fetchSnapshotDirectRest(includeProposals = false): Promise<CloudSnapshotPayload | null> {
  try {
    const [
      membersRes,
      settingsRes,
      featuresRes,
      deletedRes,
      proposalsRes,
      quranSessionRes,
      quranVolsRes,
      quranReportsRes,
      reunionSettingsRes,
      reunionAttendeesRes,
      resemblanceVotesRes,
      securityPasscodesRes,
      charitySettingsRes,
      charityMembersRes,
      charityTransactionsRes,
      charityLoansRes,
      communityAdsSettingsRes,
      communityAdsRes,
    ] =
      await Promise.allSettled([
        directRestRunQuery('members'),
        directRestGetDoc('app_settings', 'global'),
        directRestGetDoc('app_settings', 'features_visibility'),
        directRestGetDoc('settings', 'deleted_manifest'),
        includeProposals ? directRestRunPendingAndRecentProposals(100) : Promise.resolve(null),
        directRestGetDoc('quran_gatherings', 'current-session'),
        directRestRunQuery('quran_host_volunteers'),
        directRestRunQuery('quran_session_reports'),
        directRestGetDoc('app_settings', 'reunion_settings'),
        directRestRunQuery('reunion_attendees'),
        directRestGetDoc('app_settings', 'resemblance_votes'),
        directRestGetDoc('app_settings', 'security_passcodes'),
        directRestGetDoc('app_settings', 'charity_fund_settings'),
        directRestRunQuery('charity_fund_members'),
        directRestRunQuery('charity_fund_transactions'),
        directRestRunQuery('charity_fund_loans'),
        directRestGetDoc('app_settings', 'community_ads_settings'),
        directRestRunQuery('community_ads'),
      ]);

    const members: Record<string, FamilyMember> | null =
      membersRes.status === 'fulfilled'
        ? membersRes.value.reduce((acc, item) => {
            const mId = item.data?.id || item.id;
            if (mId) acc[mId] = { ...(item.data as FamilyMember), id: mId };
            return acc;
          }, {} as Record<string, FamilyMember>)
        : null;

    if (!members || Object.keys(members).length === 0) {
      return null;
    }

    let resemblanceVotes: Record<string, number> | null = null;
    if (resemblanceVotesRes.status === 'fulfilled' && resemblanceVotesRes.value) {
      resemblanceVotes = {};
      for (const [vk, vv] of Object.entries(resemblanceVotesRes.value)) {
        if (vk !== 'updatedAt' && typeof vv === 'number' && Number.isFinite(vv) && vv > 0) {
          resemblanceVotes[vk] = Math.floor(vv);
        }
      }
    }

    const secDoc = securityPasscodesRes.status === 'fulfilled' ? securityPasscodesRes.value : null;
    const passcodeLocks: PasscodeLocksMap = {
      super: true,
      editor: secDoc?.editor && typeof secDoc.editor === 'object' ? secDoc.editor.enabled !== false : true,
      privacy: secDoc?.privacy && typeof secDoc.privacy === 'object' ? secDoc.privacy.enabled !== false : true,
      charity: secDoc?.charity && typeof secDoc.charity === 'object' ? secDoc.charity.enabled !== false : true,
    };

    const stripSecrets = (raw: any, id: string): CharityFundMember => {
      const { passwordHash: _ph, salt: _s, managerEncryptedPassword: _mep, recoveredPassword: _rp, ...rest } = raw || {};
      return { ...(rest as CharityFundMember), id: rest?.id || id };
    };

    return {
      ok: true,
      serverTime: new Date().toISOString(),
      members,
      settings: settingsRes.status === 'fulfilled' ? (settingsRes.value as GlobalSettings | null) : null,
      featuresVisibility:
        featuresRes.status === 'fulfilled' ? (featuresRes.value as FeaturesVisibilityConfig | null) : null,
      deletedIds:
        deletedRes.status === 'fulfilled' && Array.isArray(deletedRes.value?.deletedIds)
          ? deletedRes.value!.deletedIds
          : null,
      proposals:
        includeProposals && proposalsRes.status === 'fulfilled' && Array.isArray(proposalsRes.value)
          ? proposalsRes.value.map((p) => ({ ...(p.data as ChangeProposal), id: p.id }))
          : null,
      quranSession:
        quranSessionRes.status === 'fulfilled' ? (quranSessionRes.value as QuranGatheringSession | null) : null,
      quranVolunteers:
        quranVolsRes.status === 'fulfilled'
          ? quranVolsRes.value.map((v) => ({ ...(v.data as QuranHostVolunteer), id: v.data?.id || v.id }))
          : null,
      quranReports:
        quranReportsRes.status === 'fulfilled'
          ? quranReportsRes.value.map((r) => ({ ...(r.data as QuranSessionReportRecord), id: r.data?.id || r.id }))
          : null,
      reunionSettings:
        reunionSettingsRes.status === 'fulfilled' ? (reunionSettingsRes.value as ReunionSettings | null) : null,
      reunionAttendees:
        reunionAttendeesRes.status === 'fulfilled'
          ? reunionAttendeesRes.value.map((a) => ({ ...(a.data as ReunionAttendee), id: a.data?.id || a.id }))
          : null,
      resemblanceVotes,
      passcodeLocks,
      charitySettings:
        charitySettingsRes.status === 'fulfilled' ? (charitySettingsRes.value as CharityFundSettings | null) : null,
      charityMembers:
        charityMembersRes.status === 'fulfilled'
          ? charityMembersRes.value.map((m) => stripSecrets(m.data, m.id))
          : null,
      charityTransactions:
        charityTransactionsRes.status === 'fulfilled'
          ? charityTransactionsRes.value.map((t) =>
              sanitizeCharityTransactionPublic(
                { ...(t.data as CharityFundTransaction), id: t.data?.id || t.id },
                charitySettingsRes.status === 'fulfilled' ? (charitySettingsRes.value as CharityFundSettings | null) : null
              )
            )
          : null,
      charityLoans:
        charityLoansRes.status === 'fulfilled'
          ? charityLoansRes.value.map((l) =>
              sanitizeCharityLoanPublic(
                { ...(l.data as CharityLoanRecord), id: l.data?.id || l.id },
                charitySettingsRes.status === 'fulfilled' ? (charitySettingsRes.value as CharityFundSettings | null) : null
              )
            )
          : null,
      communityAdsSettings:
        communityAdsSettingsRes.status === 'fulfilled'
          ? (communityAdsSettingsRes.value as CommunityAdsSettings | null)
          : null,
      communityAds:
        communityAdsRes.status === 'fulfilled'
          ? communityAdsRes.value.map((a) => ({ ...(a.data as CommunityAd), id: a.data?.id || a.id }))
          : null,
    };
  } catch {
    return null;
  }
}

async function writeDirectRest(action: string, payload: any): Promise<void> {
  switch (action) {
    case 'save_member': {
      const m = payload as FamilyMember;
      if (!m?.id) throw new Error('Invalid member payload');
      await directRestSetDoc('members', m.id, deepSanitize(m), false);
      return;
    }
    case 'save_members_batch': {
      const list: FamilyMember[] = Array.isArray(payload?.members)
        ? payload.members
        : (payload?.members && typeof payload.members === 'object' ? Object.values(payload.members) : []);
      const writes = list
        .filter((m) => m && m.id)
        .map((m) => ({
          update: {
            name: `${FB_DOC_BASE_PATH}/members/${encodeURIComponent(String(m.id))}`,
            fields: jsObjToFsFields(deepSanitize(m)),
          },
        }));
      await directRestCommitWrites(writes);
      return;
    }
    case 'delete_member': {
      const mId = typeof payload === 'string' ? payload : payload?.id;
      if (!mId) throw new Error('Missing memberId');
      await directRestDeleteDoc('members', String(mId));
      return;
    }
    case 'delete_members_batch': {
      const ids: string[] = Array.isArray(payload?.memberIds) ? payload.memberIds : [];
      await directRestCommitWrites(
        ids.map((id) => ({ delete: `${FB_DOC_BASE_PATH}/members/${encodeURIComponent(id)}` }))
      );
      return;
    }
    case 'clear_all_members': {
      const existing = await directRestRunQuery('members');
      await directRestCommitWrites(
        existing.map((d) => ({ delete: `${FB_DOC_BASE_PATH}/members/${encodeURIComponent(d.id)}` }))
      );
      return;
    }
    case 'save_all_members': {
      const membersObj = payload?.members || {};
      if (payload?.clearExisting) {
        const existing = await directRestRunQuery('members');
        await directRestCommitWrites(
          existing.map((d) => ({ delete: `${FB_DOC_BASE_PATH}/members/${encodeURIComponent(d.id)}` }))
        );
      }
      const writes = Object.entries(membersObj).map(([id, m]) => ({
        update: {
          name: `${FB_DOC_BASE_PATH}/members/${encodeURIComponent(id)}`,
          fields: jsObjToFsFields(deepSanitize(m || {})),
        },
      }));
      await directRestCommitWrites(writes);
      return;
    }
    case 'save_settings':
      await directRestSetDoc('app_settings', 'global', deepSanitize({ ...(payload || {}), updatedAt: new Date().toISOString() }), true);
      return;
    case 'save_features_visibility':
      await directRestSetDoc('app_settings', 'features_visibility', deepSanitize({ ...(payload || {}), updatedAt: new Date().toISOString() }), true);
      return;
    case 'save_deleted_ids': {
      const ids: string[] = Array.isArray(payload?.ids) ? payload.ids : [];
      if (ids.length > 0) {
        const existing = await directRestGetDoc('settings', 'deleted_manifest').catch(() => null);
        const existingIds: string[] = Array.isArray(existing?.deletedIds) ? existing!.deletedIds : [];
        const merged = Array.from(new Set([...existingIds, ...ids]));
        await directRestSetDoc('settings', 'deleted_manifest', { deletedIds: merged, updatedAt: new Date().toISOString() }, true);
      }
      return;
    }
    case 'remove_deleted_ids': {
      const clearAll = Boolean(payload?.clearAll);
      if (clearAll) {
        await directRestSetDoc('settings', 'deleted_manifest', { deletedIds: [], updatedAt: new Date().toISOString() }, true);
        return;
      }
      const idsToRemove = new Set<string>(Array.isArray(payload?.ids) ? payload.ids.map(String) : []);
      if (idsToRemove.size > 0) {
        const existing = await directRestGetDoc('settings', 'deleted_manifest').catch(() => null);
        const existingIds: string[] = Array.isArray(existing?.deletedIds) ? existing!.deletedIds : [];
        const filtered = existingIds.filter((id) => !idsToRemove.has(String(id)));
        if (filtered.length !== existingIds.length) {
          await directRestSetDoc('settings', 'deleted_manifest', { deletedIds: filtered, updatedAt: new Date().toISOString() }, true);
        }
      }
      return;
    }
    case 'submit_proposal':
    case 'record_audit_log':
      if (!payload?.id) throw new Error('Invalid proposal payload');
      await directRestSetDoc('change_proposals', String(payload.id), deepSanitize(payload), false);
      return;
    case 'approve_proposal': {
      const prop = payload?.proposal || payload;
      if (!prop?.id) throw new Error('Invalid proposal');
      const restoreDirectRestMember = async (mData: Record<string, any>): Promise<Record<string, any>> => {
        if (!mData || typeof mData !== 'object') return mData;
        const omitted: string[] = Array.isArray(mData._omittedMediaFields) ? mData._omittedMediaFields.map(String) : [];
        const cleaned = { ...mData };
        delete cleaned._omittedMediaFields;
        if (omitted.length > 0 && cleaned.id) {
          try {
            const live = await directRestGetDoc('members', String(cleaned.id));
            if (live) {
              for (const f of omitted) {
                if (cleaned[f] === undefined && live[f] !== undefined) cleaned[f] = live[f];
              }
            }
          } catch {}
        }
        return cleaned;
      };
      if (prop.type === 'add' || prop.type === 'edit') {
        if (prop.proposedData?.id) {
          const restored = await restoreDirectRestMember(prop.proposedData);
          await directRestSetDoc('members', restored.id, deepSanitize(restored), false);
        }
        if (prop.batchUpdates) {
          for (const m of Object.values(prop.batchUpdates) as any[]) {
            if (m?.id) {
              const restoredRel = await restoreDirectRestMember(m);
              await directRestSetDoc('members', restoredRel.id, deepSanitize(restoredRel), false);
            }
          }
        }
      } else if (prop.type === 'delete' && prop.memberId) {
        await directRestDeleteDoc('members', prop.memberId);
      } else if (prop.type === 'bulk' && prop.proposedData) {
        const writes = Object.entries(prop.proposedData).map(([id, m]) => ({
          update: { name: `${FB_DOC_BASE_PATH}/members/${encodeURIComponent(id)}`, fields: jsObjToFsFields(deepSanitize(m || {})) },
        }));
        await directRestCommitWrites(writes);
      } else if (prop.type === 'settings' && prop.proposedData) {
        await directRestSetDoc('app_settings', 'global', deepSanitize({ ...prop.proposedData, updatedAt: new Date().toISOString() }), true);
      }
      await directRestSetDoc('change_proposals', String(prop.id), {
        status: 'approved',
        approvedAt: new Date().toISOString(),
        approvedBy: prop.approvedBy || 'مدیر سامانه (تأیید شده)',
      }, true);
      return;
    }
    case 'reject_proposal': {
      const pId = typeof payload === 'string' ? payload : payload?.proposalId;
      if (!pId) throw new Error('Missing proposalId');
      await directRestSetDoc('change_proposals', String(pId), {
        status: 'rejected',
        approvedAt: new Date().toISOString(),
        approvedBy: 'مدیر سامانه (رد درخواست)',
      }, true);
      return;
    }
    case 'save_quran_session':
      if (!payload?.id) throw new Error('Invalid session payload');
      await directRestSetDoc('quran_gatherings', String(payload.id), deepSanitize(payload), false);
      return;
    case 'save_quran_volunteer':
      if (!payload?.id) throw new Error('Invalid volunteer payload');
      await directRestSetDoc('quran_host_volunteers', String(payload.id), deepSanitize(payload), true);
      return;
    case 'delete_quran_volunteer': {
      const vId = typeof payload === 'string' ? payload : payload?.id;
      if (!vId) throw new Error('Missing volunteerId');
      await directRestDeleteDoc('quran_host_volunteers', String(vId));
      return;
    }
    case 'save_quran_report':
      if (!payload?.id) throw new Error('Invalid quran report payload');
      await directRestSetDoc('quran_session_reports', String(payload.id), deepSanitize(payload), true);
      return;
    case 'delete_quran_report': {
      const rId = typeof payload === 'string' ? payload : payload?.id;
      if (!rId) throw new Error('Missing reportId');
      await directRestDeleteDoc('quran_session_reports', String(rId));
      return;
    }
    case 'save_cemetery_map': {
      const rec = payload || {};
      const rawUrl = typeof rec.url === 'string' ? rec.url : '';
      if (!rawUrl) throw new Error('Missing cemetery map url');
      const existingChunks = await directRestRunQuery('cemetery_map_chunks').catch(() => []);
      const CHUNK_SIZE = 450000;
      const needsChunking = rawUrl.length > 550000;
      const chunks: string[] = [];
      if (needsChunking) {
        for (let i = 0; i < rawUrl.length; i += CHUNK_SIZE) {
          chunks.push(rawUrl.slice(i, i + CHUNK_SIZE));
        }
      }
      if (existingChunks.length > 0) {
        await directRestCommitWrites(
          existingChunks.map((d) => ({
            delete: `${FB_DOC_BASE_PATH}/cemetery_map_chunks/${encodeURIComponent(d.id)}`,
          }))
        );
      }
      if (chunks.length > 0) {
        await directRestCommitWrites(
          chunks.map((chunkStr, idx) => ({
            update: {
              name: `${FB_DOC_BASE_PATH}/cemetery_map_chunks/chunk_${idx}`,
              fields: jsObjToFsFields({ index: idx, data: chunkStr }),
            },
          }))
        );
      }
      await directRestSetDoc(
        'app_settings',
        'cemetery_map_meta',
        deepSanitize({
          url: needsChunking ? '' : rawUrl,
          chunkCount: chunks.length,
          fileType: rec.fileType === 'pdf' ? 'pdf' : 'image',
          fileName: rec.fileName || (rec.fileType === 'pdf' ? 'cemetery-map.pdf' : 'cemetery-map.jpg'),
          fileSize: rec.fileSize || null,
          fileSizeBytes: typeof rec.fileSizeBytes === 'number' ? rec.fileSizeBytes : null,
          updatedAt: rec.updatedAt || new Date().toISOString(),
        }),
        false
      );
      return;
    }
    case 'delete_cemetery_map': {
      await directRestDeleteDoc('app_settings', 'cemetery_map_meta').catch(() => {});
      const existingChunks = await directRestRunQuery('cemetery_map_chunks').catch(() => []);
      if (existingChunks.length > 0) {
        await directRestCommitWrites(
          existingChunks.map((d) => ({
            delete: `${FB_DOC_BASE_PATH}/cemetery_map_chunks/${encodeURIComponent(d.id)}`,
          }))
        );
      }
      return;
    }
    case 'save_reunion_settings':
      await directRestSetDoc('app_settings', 'reunion_settings', deepSanitize({ ...(payload || {}), updatedAt: new Date().toISOString() }), true);
      return;
    case 'save_reunion_attendee':
      if (!payload?.id) throw new Error('Invalid reunion attendee payload');
      await directRestSetDoc('reunion_attendees', String(payload.id), deepSanitize({ ...payload, updatedAt: new Date().toISOString() }), true);
      return;
    case 'approve_all_reunion_attendees': {
      const existing = await directRestRunQuery('reunion_attendees');
      const nowIso = new Date().toISOString();
      const writes = existing
        .filter((d) => d.data?.status === 'pending')
        .map((d) => ({
          update: {
            name: `${FB_DOC_BASE_PATH}/reunion_attendees/${encodeURIComponent(d.id)}`,
            fields: jsObjToFsFields(deepSanitize({ ...d.data, id: d.data?.id || d.id, status: 'approved', updatedAt: nowIso })),
          },
        }));
      await directRestCommitWrites(writes);
      return;
    }
    case 'delete_reunion_attendee': {
      const aId = typeof payload === 'string' ? payload : payload?.id;
      if (!aId) throw new Error('Missing attendeeId');
      await directRestDeleteDoc('reunion_attendees', String(aId));
      return;
    }
    case 'save_resemblance_vote': {
      const pairKey = String(payload?.pairKey || '').trim();
      if (!/^[a-zA-Z0-9_-]{3,140}$/.test(pairKey)) throw new Error('Invalid resemblance pairKey');
      const existing = await directRestGetDoc('app_settings', 'resemblance_votes').catch(() => null);
      const currentVal = existing && typeof existing[pairKey] === 'number' && Number.isFinite(existing[pairKey])
        ? Math.max(0, Math.floor(existing[pairKey]))
        : 0;
      await directRestSetDoc('app_settings', 'resemblance_votes', { [pairKey]: currentVal + 1, updatedAt: new Date().toISOString() }, true);
      return;
    }
    case 'save_charity_settings':
      await directRestSetDoc('app_settings', 'charity_fund_settings', deepSanitize({ ...(payload || {}), updatedAt: new Date().toISOString() }), true);
      return;
    case 'save_charity_member': {
      if (!payload?.id) throw new Error('Invalid charity member payload');
      const { passwordHash: _ph, salt: _s, managerEncryptedPassword: _mep, recoveredPassword: _rp, ...safeMember } = payload;
      await directRestSetDoc('charity_fund_members', String(payload.id), deepSanitize({ ...safeMember, updatedAt: new Date().toISOString() }), true);
      return;
    }
    case 'delete_charity_member': {
      const mId = typeof payload === 'string' ? payload : payload?.id;
      if (!mId) throw new Error('Missing charity member id');
      await directRestDeleteDoc('charity_fund_members', String(mId));
      return;
    }
    case 'save_charity_transaction':
      if (!payload?.id) throw new Error('Invalid charity transaction payload');
      await directRestSetDoc('charity_fund_transactions', String(payload.id), deepSanitize({ ...payload, updatedAt: new Date().toISOString() }), true);
      return;
    case 'delete_charity_transaction': {
      const txId = typeof payload === 'string' ? payload : payload?.id;
      if (!txId) throw new Error('Missing charity transaction id');
      await directRestDeleteDoc('charity_fund_transactions', String(txId));
      return;
    }
    case 'save_charity_loan':
      if (!payload?.id) throw new Error('Invalid charity loan payload');
      await directRestSetDoc('charity_fund_loans', String(payload.id), deepSanitize({ ...payload, updatedAt: new Date().toISOString() }), true);
      return;
    case 'delete_charity_loan': {
      const lId = typeof payload === 'string' ? payload : payload?.id;
      if (!lId) throw new Error('Missing charity loan id');
      await directRestDeleteDoc('charity_fund_loans', String(lId));
      return;
    }
    case 'save_community_ads_settings':
      await directRestSetDoc(
        'app_settings',
        'community_ads_settings',
        deepSanitize({ ...(payload || {}), updatedAt: new Date().toISOString() }),
        true
      );
      return;
    case 'save_community_ad':
      if (!payload?.id) throw new Error('Invalid community ad payload');
      await directRestSetDoc(
        'community_ads',
        String(payload.id),
        deepSanitize({ ...payload, updatedAt: new Date().toISOString() }),
        true
      );
      return;
    case 'delete_community_ad': {
      const aId = typeof payload === 'string' ? payload : payload?.id;
      if (!aId) throw new Error('Missing community ad id');
      await directRestDeleteDoc('community_ads', String(aId));
      return;
    }
    default:
      throw new Error(`Unsupported write action: ${action}`);
  }
}

export function subscribeRelaySnapshots(listener: (snapshot: CloudSnapshotPayload) => void): () => void {
  relaySnapshotListeners.add(listener);
  return () => {
    relaySnapshotListeners.delete(listener);
  };
}

function broadcastRelaySnapshot(data: CloudSnapshotPayload) {
  relaySnapshotListeners.forEach((fn) => {
    try {
      fn(data);
    } catch (e) {
      console.warn('[Relay] Snapshot listener error:', e);
    }
  });
}

function finalizeRelaySnapshot(data: CloudSnapshotPayload): CloudSnapshotPayload {
  if (isPhpHostStorageResponse(data)) {
    activateDedicatedHostMysqlMode();
  }
  if (data.settings && typeof data.settings === 'object') {
    lastKnownGlobalSettings = { ...(lastKnownGlobalSettings || {}), ...data.settings };
  }
  if (data.members && typeof data.members === 'object') {
    const normalizedMembers: Record<string, FamilyMember> = {};
    Object.entries(data.members).forEach(([k, v]) => {
      if (v && (v.id || k)) {
        normalizedMembers[v.id || k] = { ...v, id: v.id || k };
      }
    });
    applyBidirectionalSpouses(normalizedMembers);
    data.members = normalizedMembers;
  }
  lastRelaySuccessAt = Date.now();
  if (typeof data.dataRevision === 'string' && data.dataRevision && data.members && Object.keys(data.members).length > 0) {
    markLocallySyncedDataRevision(data.dataRevision);
  }
  const snapSettingsRev = data.settingsRevision || data.settings?.settingsRevision;
  if (typeof snapSettingsRev === 'string' && snapSettingsRev) {
    markLocallySyncedSettingsRevision(snapSettingsRev);
  }
  if (directFirestoreReachable !== true) {
    setServerRelayActive(true);
  }
  broadcastRelaySnapshot(data);
  return data;
}

export async function fetchCloudSnapshotViaRelay(options?: {
  includeProposals?: boolean;
  force?: boolean;
}): Promise<CloudSnapshotPayload | null> {
  if (typeof window === 'undefined') return null;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return null;
  if (isReadQuotaCooldownActive() && !options?.force) return { ok: false, quotaExceeded: true };

  const includeProposals = options?.includeProposals ?? isAdminSessionHint();
  const force = Boolean(options?.force);

  // Respect client-side cooldown unless forced or upgrading to admin proposals view
  if (
    !force &&
    !(includeProposals && !lastRelayIncludedProposals) &&
    lastRelaySuccessAt > 0 &&
    Date.now() - lastRelaySuccessAt < 180_000
  ) {
    return null;
  }

  if (inFlightRelaySnapshotPromise && (!force && !(includeProposals && !inFlightRelayIncludesProposals))) {
    return inFlightRelaySnapshotPromise;
  }

  inFlightRelayIncludesProposals = includeProposals;
  inFlightRelaySnapshotPromise = (async () => {
    try {
      const noCacheHeaders = {
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        Pragma: 'no-cache',
      };
      const proposalsParam = includeProposals ? '&includeProposals=1' : '';

      // Tier 1: Same-origin Node backend (/api/cloud/snapshot)
      if (!sameOriginNodeApiUnsupported) {
        const res = await fetchJsonWithTimeout(`/api/cloud/snapshot?t=${Date.now()}${proposalsParam}`, { cache: 'no-store', headers: noCacheHeaders }, 9000);
        if (res) {
          if (res.status === 404 || res.status === 405 || !res.json) {
            sameOriginNodeApiUnsupported = true;
          } else {
            const data = res.json as CloudSnapshotPayload;
            if (data?.quotaExceeded) {
              notifyQuotaExceeded();
              return data;
            }
            if (data?.ok) {
              lastRelayIncludedProposals = includeProposals;
              return finalizeRelaySnapshot(data);
            }
          }
        }
      }

      // Tier 2: Same-origin PHP backend (/api/cloud-relay.php?action=snapshot) on static/cPanel hosting
      if (!sameOriginPhpRelayUnsupported) {
        let res = await fetchJsonWithTimeout(resolvePhpRelayPath(`/api/cloud-relay.php?action=snapshot&t=${Date.now()}${proposalsParam}`), { cache: 'no-store', headers: noCacheHeaders }, 12000);
        if (!res && dedicatedHostMysqlActive) {
          await new Promise((r) => setTimeout(r, 450));
          res = await fetchJsonWithTimeout(resolvePhpRelayPath(`/api/cloud-relay.php?action=snapshot&t=${Date.now()}${proposalsParam}`), { cache: 'no-store', headers: noCacheHeaders }, 14000);
        }
        if (res) {
          if (res.status === 404 || res.status === 405 || !res.json || typeof res.json.ok !== 'boolean') {
            if (!dedicatedHostMysqlActive) {
              sameOriginPhpRelayUnsupported = true;
            }
          } else {
            const data = res.json as CloudSnapshotPayload;
            recordPhpHostEngineInfo(data);
            if (isPhpHostStorageResponse(data) || data?.storageEngine === 'mysql_error') {
              activateDedicatedHostMysqlMode();
              if (data?.ok) {
                lastRelayIncludedProposals = includeProposals;
                return finalizeRelaySnapshot(data);
              }
              return data;
            }
            if (data?.quotaExceeded) {
              notifyQuotaExceeded();
              return data;
            }
            if (data?.ok) {
              lastRelayIncludedProposals = includeProposals;
              return finalizeRelaySnapshot(data);
            }
          }
        }
      }

      if (dedicatedHostMysqlActive) {
        return null;
      }

      // Tier 3: Cloud Run Backend Proxy via CORS (for static domains without local MySQL)
      if (window.location.origin !== CLOUD_RUN_RELAY_ORIGIN) {
        const res = await fetchJsonWithTimeout(`${CLOUD_RUN_RELAY_ORIGIN}/api/cloud/snapshot?t=${Date.now()}${proposalsParam}`, { cache: 'no-store', headers: noCacheHeaders }, 10000);
        if (res?.json) {
          const data = res.json as CloudSnapshotPayload;
          if (data?.quotaExceeded) {
            notifyQuotaExceeded();
            return data;
          }
          if (data?.ok) {
            lastRelayIncludedProposals = includeProposals;
            return finalizeRelaySnapshot(data);
          }
        }
      }

      // Tier 4: Direct Firestore Stateless HTTPS REST (:runQuery) — avoids hanging WebChannel streams
      const restSnap = await fetchSnapshotDirectRest(includeProposals);
      if (restSnap?.ok) {
        lastRelayIncludedProposals = includeProposals;
        return finalizeRelaySnapshot(restSnap);
      }

      return null;
    } catch (err) {
      console.warn('[Relay] fetchCloudSnapshotViaRelay notice:', err);
      return null;
    } finally {
      inFlightRelaySnapshotPromise = null;
      inFlightRelayIncludesProposals = false;
    }
  })();

  return inFlightRelaySnapshotPromise;
}

export async function fetchProposalsOnlyViaRelay(force = true, onlyPending = false): Promise<ChangeProposal[] | null> {
  if (typeof window === 'undefined') return null;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return null;
  if (!force && isReadQuotaCooldownActive()) return null;

  const noCacheHeaders = {
    'Cache-Control': 'no-cache, no-store, must-revalidate',
    Pragma: 'no-cache',
  };
  const forceParam = force ? '1' : '0';
  const pendingParam = onlyPending ? '&onlyPending=1' : '';

  try {
    // Tier 1: Same-origin Node backend (/api/cloud/proposals)
    if (!sameOriginNodeApiUnsupported) {
      const res = await fetchJsonWithTimeout(`/api/cloud/proposals?force=${forceParam}${pendingParam}&t=${Date.now()}`, { cache: 'no-store', headers: noCacheHeaders }, 14000);
      if (res) {
        if (res.status === 404 || res.status === 405 || !res.json) {
          sameOriginNodeApiUnsupported = true;
        } else if (res.json?.quotaExceeded) {
          notifyQuotaExceeded();
          return null;
        } else if (res.json?.ok && Array.isArray(res.json.proposals)) {
          if (directFirestoreReachable !== true) setServerRelayActive(true);
          return res.json.proposals.map((p: any) => ({ ...p, id: p?.id }));
        }
      }
    }

    // Tier 2: Same-origin PHP backend (/api/cloud-relay.php?action=proposals)
    if (!sameOriginPhpRelayUnsupported) {
      const res = await fetchJsonWithTimeout(resolvePhpRelayPath(`/api/cloud-relay.php?action=proposals${pendingParam}&t=${Date.now()}`), { cache: 'no-store', headers: noCacheHeaders }, 15000);
      if (res) {
        if (res.status === 404 || res.status === 405 || !res.json || typeof res.json.ok !== 'boolean') {
          if (!dedicatedHostMysqlActive) sameOriginPhpRelayUnsupported = true;
        } else if (isPhpHostStorageResponse(res.json) || res.json?.storageEngine === 'mysql_error') {
          activateDedicatedHostMysqlMode();
          if (res.json?.ok && Array.isArray(res.json.proposals)) {
            return res.json.proposals.map((p: any) => ({ ...p, id: p?.id }));
          }
          return null;
        } else if (res.json?.quotaExceeded) {
          notifyQuotaExceeded();
          return null;
        } else if (res.json?.ok && Array.isArray(res.json.proposals)) {
          if (directFirestoreReachable !== true) setServerRelayActive(true);
          return res.json.proposals.map((p: any) => ({ ...p, id: p?.id }));
        }
      }
    }

    if (dedicatedHostMysqlActive) return null;

    // Tier 3: Cloud Run Backend Proxy via CORS
    if (window.location.origin !== CLOUD_RUN_RELAY_ORIGIN) {
      const res = await fetchJsonWithTimeout(`${CLOUD_RUN_RELAY_ORIGIN}/api/cloud/proposals?force=${forceParam}${pendingParam}&t=${Date.now()}`, { cache: 'no-store', headers: noCacheHeaders }, 15000);
      if (res?.json?.quotaExceeded) {
        notifyQuotaExceeded();
        return null;
      }
      if (res?.json?.ok && Array.isArray(res.json.proposals)) {
        if (directFirestoreReachable !== true) setServerRelayActive(true);
        return res.json.proposals.map((p: any) => ({ ...p, id: p?.id }));
      }
    }

    // Tier 4: Direct Firestore Stateless REST (:runQuery)
    const restItems = onlyPending
      ? await directRestRunPendingProposals(15000)
      : await directRestRunPendingAndRecentProposals(100, 15000);
    return restItems.map((p) => ({ ...(p.data as ChangeProposal), id: p.id }));
  } catch (err) {
    console.warn('[Relay] fetchProposalsOnlyViaRelay notice:', err);
    return null;
  }
}

export async function writeViaServerRelay(action: string, payload: any): Promise<void> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('DIRECT_FIRESTORE_OFFLINE');
  }
  if (!dedicatedHostMysqlActive && directFirestoreReachable === null && directConnectionCheckPromise) {
    await Promise.race([
      directConnectionCheckPromise.catch(() => false),
      new Promise<boolean>((r) => setTimeout(() => r(false), 1500)),
    ]);
  }
  if (isWriteQuotaCooldownActive()) {
    throw new Error('Quota exceeded');
  }
  const sanitized = deepSanitize(payload);

  // Chunk large save_all_members payloads when syncing to the personal PHP host
  // so shared hosting limits (post_max_size / HTTP 413 / memory_limit / timeout) never fail a bulk save.
  if (
    action === 'save_all_members' &&
    (dedicatedHostMysqlActive || !sameOriginPhpRelayUnsupported) &&
    sanitized &&
    typeof sanitized.members === 'object' &&
    sanitized.members !== null
  ) {
    const entries = Object.entries(sanitized.members as Record<string, any>);
    const CHUNK_SIZE = 35;
    if (entries.length > CHUNK_SIZE && (dedicatedHostMysqlActive || sameOriginNodeApiUnsupported)) {
      const clearFirst = Boolean(sanitized.clearExisting);
      for (let i = 0; i < entries.length; i += CHUNK_SIZE) {
        const slice = entries.slice(i, i + CHUNK_SIZE);
        if (i === 0 && clearFirst) {
          const firstMap: Record<string, any> = {};
          for (const [k, v] of slice) firstMap[k] = v;
          await writeViaServerRelay('save_all_members', { members: firstMap, clearExisting: true });
        } else {
          const chunkList = slice.map(([id, m]) => ({ ...(m && typeof m === 'object' ? m : {}), id }));
          await writeViaServerRelay('save_members_batch', { members: chunkList });
        }
      }
      return;
    }
  }

  const reqBody = JSON.stringify({ action, payload: sanitized });
  const isHeavyAction =
    action === 'save_all_members' ||
    action === 'save_members_batch' ||
    action === 'save_cemetery_map' ||
    action === 'approve_proposal';
  const isMediumAction = action === 'submit_proposal' || action === 'reject_proposal';
  const relayTimeoutMs = isHeavyAction ? 28000 : isMediumAction ? 14000 : 8000;
  const postOpts: RequestInit = {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' },
    body: reqBody,
  };

  let lastRelayError: Error | null = null;
  let receivedServerErrorResponse = false;

  const inspectRelayResponse = (res: { status: number; json: any } | null, tierUnsupportedSetter?: () => void): 'ok' | 'unsupported' | 'failed' => {
    if (!res) {
      lastRelayError = new Error('پاسخی از سرور هاست دریافت نشد (احتمالاً تایم‌اوت یا قطع موقت شبکه).');
      return 'failed';
    }
    if (res.status === 404 || res.status === 405 || !res.json) {
      if (tierUnsupportedSetter) tierUnsupportedSetter();
      if (!res.json && res.status && res.status !== 404 && res.status !== 405) {
        if (res.status === 413) {
          lastRelayError = new Error('حجم درخواست بیشتر از محدودیت آپلود هاست است (HTTP 413).');
        } else if (res.status >= 500) {
          lastRelayError = new Error(`خطای سرور یا دیتابیس هاست (HTTP ${res.status}).`);
        } else {
          lastRelayError = new Error(`پاسخ نامعتبر از سرور هاست (HTTP ${res.status}).`);
        }
      }
      return 'unsupported';
    }
    if (res.status === 429 || res.json?.quotaExceeded) {
      notifyWriteQuotaExceeded();
      throw new Error('Quota exceeded');
    }
    if (res.status >= 200 && res.status < 300 && res.json?.ok) {
      if (directFirestoreReachable !== true) setServerRelayActive(true);
      if (typeof res.json?.dataRevision === 'string' && res.json.dataRevision && CONTENT_MUTATING_RELAY_ACTIONS.has(action)) {
        markLocallySyncedDataRevision(res.json.dataRevision);
      }
      if (typeof res.json?.settingsRevision === 'string' && res.json.settingsRevision && (SETTINGS_MUTATING_RELAY_ACTIONS.has(action) || action === 'approve_proposal')) {
        markLocallySyncedSettingsRevision(res.json.settingsRevision);
      }
      return 'ok';
    }
    receivedServerErrorResponse = true;
    const errText = String(res.json?.error || `HTTP ${res.status}`);
    const lowerErr = errText.toLowerCase();
    if (
      res.status === 400 ||
      res.json?.nonRetryable ||
      lowerErr.includes('maximum allowed size') ||
      lowerErr.includes('exceeds the maximum') ||
      lowerErr.includes('invalid_argument') ||
      lowerErr.includes('invalid ')
    ) {
      const nonRetryableErr: any = new Error(errText);
      nonRetryableErr.nonRetryable = true;
      throw nonRetryableErr;
    }
    lastRelayError = new Error(errText);
    return 'failed';
  };

  // Tier 1: Same-origin Node backend (/api/cloud/write)
  if (!sameOriginNodeApiUnsupported) {
    const res = await fetchJsonWithTimeout('/api/cloud/write', postOpts, relayTimeoutMs);
    if (inspectRelayResponse(res, () => { sameOriginNodeApiUnsupported = true; }) === 'ok') return;
  }

  // Tier 2: Same-origin PHP backend (/api/cloud-relay.php?action=write)
  if (!sameOriginPhpRelayUnsupported) {
    const res = await fetchJsonWithTimeout(resolvePhpRelayPath('/api/cloud-relay.php?action=write'), postOpts, relayTimeoutMs);
    recordPhpHostEngineInfo(res?.json);
    if (isPhpHostStorageResponse(res?.json) || res?.json?.storageEngine === 'mysql_error') {
      activateDedicatedHostMysqlMode();
    }
    if (inspectRelayResponse(res, () => { if (!dedicatedHostMysqlActive) sameOriginPhpRelayUnsupported = true; }) === 'ok') return;
  }

  if (dedicatedHostMysqlActive) {
    throw lastRelayError || new Error('خطا در ذخیره‌سازی روی دیتابیس هاست');
  }

  // If our own same-origin server explicitly responded with a backend error (not 404), don't burn time looping CORS/direct REST
  if (receivedServerErrorResponse && lastRelayError) {
    throw lastRelayError;
  }

  // Tier 3: Cloud Run Backend Proxy via CORS (only if same-origin endpoints are unsupported)
  if (!isWriteQuotaCooldownActive() && typeof window !== 'undefined' && window.location.origin !== CLOUD_RUN_RELAY_ORIGIN) {
    const res = await fetchJsonWithTimeout(`${CLOUD_RUN_RELAY_ORIGIN}/api/cloud/write`, postOpts, relayTimeoutMs);
    if (inspectRelayResponse(res) === 'ok') return;
  }

  // Tier 4: Direct Firestore Stateless REST API (PATCH / DELETE / :commit)
  if (isWriteQuotaCooldownActive()) {
    throw lastRelayError || new Error('Quota exceeded');
  }
  try {
    await writeDirectRest(action, sanitized);
    if (directFirestoreReachable !== true) setServerRelayActive(true);
    if (CONTENT_MUTATING_RELAY_ACTIONS.has(action) || SETTINGS_MUTATING_RELAY_ACTIONS.has(action)) {
      void bumpRemoteDataRevision(action);
    }
  } catch (directRestErr: any) {
    isFirestoreQuotaError(directRestErr, 'write');
    throw lastRelayError || directRestErr;
  }
}

function switchToServerRelayMode() {
  directFirestoreReachable = false;
  setServerRelayActive(true);
  activeDirectUnsubscribers.forEach((cleanup) => {
    try {
      cleanup();
    } catch {}
  });
  activeDirectUnsubscribers.clear();
  disableNetwork(db).catch(() => {});
}

export async function ensureDirectFirestoreAvailable(): Promise<boolean> {
  if (dedicatedHostMysqlActive) {
    return false;
  }
  if (directFirestoreReachable !== null) {
    return directFirestoreReachable;
  }
  if (directConnectionCheckPromise) {
    return directConnectionCheckPromise;
  }
  return false;
}

export function attachDirectListener(attach: () => () => void): () => void {
  let cancelled = false;
  let unsub: (() => void) | null = null;
  let trackedCleanup: (() => void) | null = null;

  const cleanup = () => {
    cancelled = true;
    if (trackedCleanup) {
      activeDirectUnsubscribers.delete(trackedCleanup);
      trackedCleanup = null;
    }
    if (unsub) {
      try {
        unsub();
      } catch {}
      unsub = null;
    }
  };

  ensureDirectFirestoreAvailable().then((reachable) => {
    if (cancelled || !reachable) return;
    try {
      unsub = attach();
      trackedCleanup = () => {
        if (unsub) {
          try {
            unsub();
          } catch {}
          unsub = null;
        }
      };
      activeDirectUnsubscribers.add(trackedCleanup);
    } catch (err) {
      console.warn('[Firestore] Direct listener attach warning:', err);
    }
  });

  return cleanup;
}

async function runWithDirectTimeout<T>(
  fn: () => Promise<T>,
  timeoutMs = 5000,
  opKind: 'read' | 'write' = 'read'
): Promise<T> {
  if (dedicatedHostMysqlActive) {
    throw new Error('DEDICATED_MYSQL_ACTIVE');
  }
  if (opKind === 'write' ? isWriteQuotaCooldownActive() : isReadQuotaCooldownActive()) {
    throw new Error('Quota exceeded');
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    switchToServerRelayMode();
    throw new Error('DIRECT_FIRESTORE_OFFLINE');
  }
  if (directFirestoreReachable === false) {
    throw new Error('DIRECT_FIRESTORE_BLOCKED');
  }
  if (directFirestoreReachable === null) {
    const reachable = await ensureDirectFirestoreAvailable();
    if (!reachable) {
      throw new Error('DIRECT_FIRESTORE_BLOCKED');
    }
  }
  let timer: any;
  try {
    return await Promise.race([
      fn(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          switchToServerRelayMode();
          reject(new Error('DIRECT_FIRESTORE_TIMEOUT'));
        }, timeoutMs);
      }),
    ]);
  } catch (err) {
    if (!isFirestoreQuotaError(err, opKind)) {
      const code = String((err as any)?.code || '').toLowerCase();
      const msg = String((err as any)?.message || err || '').toLowerCase();
      if (
        code === 'unavailable' ||
        msg.includes('unavailable') ||
        msg.includes('offline') ||
        msg.includes('network')
      ) {
        switchToServerRelayMode();
      }
    }
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// Firestore security rules allow public access cleanly without anonymous sign-in (avoids failing identitytoolkit calls in Iran)
export const authReadyPromise = Promise.resolve();

// Test whether host MySQL/SQLite PHP backend is active first (zero Firestore reads), otherwise probe direct Firestore
async function testConnection(): Promise<boolean> {
  if (typeof window !== 'undefined' && !sameOriginPhpRelayUnsupported) {
    try {
      let verRes = await fetchJsonWithTimeout(resolvePhpRelayPath(`/api/cloud-relay.php?action=version&t=${Date.now()}`), { cache: 'no-store' }, 8000);
      if (!verRes && typeof navigator !== 'undefined' && navigator.onLine) {
        await new Promise((r) => setTimeout(r, 400));
        verRes = await fetchJsonWithTimeout(resolvePhpRelayPath(`/api/cloud-relay.php?action=version&t=${Date.now()}`), { cache: 'no-store' }, 9000);
      }
      if (verRes && verRes.status === 200 && verRes.json && typeof verRes.json.ok === 'boolean') {
        recordPhpHostEngineInfo(verRes.json);
        const isValidHostStorage =
          isPhpHostStorageResponse(verRes.json) &&
          !(verRes.json.storageEngine === 'sqlite' && verRes.json.hostStorageMemberCount === 0);
        if (isValidHostStorage || verRes.json.storageEngine === 'mysql_error') {
          activateDedicatedHostMysqlMode();
          if (verRes.json.storageEngine !== 'mysql_error') {
            fetchCloudSnapshotViaRelay({ force: true }).catch(() => {});
          }
          return false;
        }
        // Heal stale host-only pin if PHP explicitly reports unconfigured Firestore engine
        const envHostOnly = String((import.meta as any)?.env?.VITE_HOST_ONLY_MODE || '').toLowerCase() === 'true';
        if (
          !envHostOnly &&
          dedicatedHostMysqlActive &&
          verRes.json.storageEngine === 'firestore' &&
          verRes.json.mysqlConfigured !== true
        ) {
          setHostOriginPinned(false);
        }
      } else if (verRes && (verRes.status === 404 || verRes.status === 405 || !verRes.json)) {
        if (!dedicatedHostMysqlActive) {
          sameOriginPhpRelayUnsupported = true;
        }
      }
    } catch {}
  }

  if (dedicatedHostMysqlActive) {
    fetchCloudSnapshotViaRelay({ force: true }).catch(() => {});
    return false;
  }
  if (quotaExceededState) {
    return false;
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    switchToServerRelayMode();
    return false;
  }
  try {
    await Promise.race([
      getDocFromServer(doc(db, 'test', 'connection')),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('DIRECT_BOOT_TIMEOUT')), 3500)
      ),
    ]);
    directFirestoreReachable = true;
    setServerRelayActive(false);
    return true;
  } catch (error) {
    if (isFirestoreQuotaError(error)) {
      switchToServerRelayMode();
      console.info('[Firestore] Daily quota limit reached; serving seamlessly from local cache.');
      return false;
    }
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('[Firestore] Client appears offline; activating Server Relay.');
    } else {
      console.info('[Firestore] Direct cloud connection unavailable or throttled; activating multi-tier Server Relay.');
    }
    switchToServerRelayMode();
    fetchCloudSnapshotViaRelay().catch(() => {});
    return false;
  }
}
directConnectionCheckPromise = testConnection();

// Structured Firestore error handling helpers
export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map((provider) => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export const MEMBERS_COLLECTION = 'members';

/**
 * Clean undefined values from member object because Firestore doesn't support undefined
 */
/**
 * Recursively removes undefined values from objects/arrays so Firestore doesn't throw errors
 */
export function deepSanitize<T = any>(obj: T): T {
  if (obj === null || obj === undefined) return null as any;
  if (obj instanceof Date) return obj.toISOString() as any;
  if (typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) {
    return obj.map((item) => deepSanitize(item)).filter((v) => v !== undefined && v !== null) as any;
  }
  const clean: Record<string, any> = {};
  Object.entries(obj as Record<string, any>).forEach(([key, value]) => {
    if (value !== undefined) {
      clean[key] = typeof value === 'object' && value !== null ? deepSanitize(value) : value;
    }
  });
  return clean as T;
}

/**
 * ============================================================================
 * Offline IndexedDB Queue Manager & Background Sync Engine
 * ============================================================================
 * Provides an enterprise-grade resilient write queue for Firestore:
 * - Persists all mutations in browser IndexedDB across reloads and tab closes
 * - Prioritized processing (Settings: 10 > Delete: 9 > Member Edit: 8 > Proposals: 6 > Bulk: 2)
 * - Detects network slowness and Firestore throttling
 * - Computes dynamic moving average operation duration and estimated remaining time
 * - Retries with exponential backoff on transient errors and Firestore rate-limits
 * - Background triggers on online events, tab visibility change, and periodic intervals
 */

const QUEUE_DB_NAME = 'FamilyTreeOfflineQueueDB';
const QUEUE_DB_VERSION = 1;
const QUEUE_STORE_NAME = 'sync_queue';

export type SyncOperationType =
  | 'save_member'
  | 'delete_member'
  | 'save_all_members'
  | 'save_settings'
  | 'save_features_visibility'
  | 'submit_proposal'
  | 'approve_proposal'
  | 'reject_proposal'
  | 'record_audit_log';

export interface QueuedSyncOperation {
  id: string;
  type: SyncOperationType;
  payload: any;
  priority: number; // 10 (highest) to 1 (lowest)
  createdAt: number;
  attempts: number;
  maxAttempts: number;
  lastAttempt: number | null;
  status: 'pending' | 'processing' | 'failed';
  error?: string | null;
  description: string;
}

export interface SyncQueueStatus {
  pendingCount: number;
  processingCount: number;
  failedCount: number;
  isProcessing: boolean;
  isSlow: boolean;
  estimatedSecondsRemaining: number;
  lastSyncTime: number | null;
  activeOperationTitle?: string;
  lastError?: string | null;
  avgDurationMs: number;
}

// In-memory fallback if IndexedDB is not supported or restricted in environment
const inMemoryQueue = new Map<string, QueuedSyncOperation>();

// Sliding window of recent operation durations to calculate moving average and detect slowness
const recentOpDurations: number[] = [450]; // initial baseline 0.45s
let isProcessingQueue = false;
let processingQueueStartedAt = 0;
let queueQuotaBackoffUntil = 0;
let queueStatusListeners: Set<(status: SyncQueueStatus) => void> = new Set();
let lastSyncTimeRecord: number | null = null;
let currentActiveTitle: string | undefined = undefined;
let currentLastError: string | null = null;

function isIndexedDBAvailable(): boolean {
  try {
    return typeof window !== 'undefined' && 'indexedDB' in window && window.indexedDB !== null;
  } catch (e) {
    return false;
  }
}

function openQueueDB(): Promise<IDBDatabase | null> {
  if (!isIndexedDBAvailable()) {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(QUEUE_DB_NAME, QUEUE_DB_VERSION);

      request.onupgradeneeded = (event: IDBVersionChangeEvent) => {
        const db = (event.target as IDBOpenDBRequest).result;
        if (!db.objectStoreNames.contains(QUEUE_STORE_NAME)) {
          const store = db.createObjectStore(QUEUE_STORE_NAME, { keyPath: 'id' });
          store.createIndex('status', 'status', { unique: false });
          store.createIndex('priority', 'priority', { unique: false });
          store.createIndex('createdAt', 'createdAt', { unique: false });
        }
      };

      request.onsuccess = () => {
        resolve(request.result);
      };

      request.onerror = (err) => {
        console.warn('IndexedDB open error, falling back to memory queue:', err);
        resolve(null);
      };
    } catch (err) {
      console.warn('IndexedDB initialization exception:', err);
      resolve(null);
    }
  });
}

/**
 * Fetch all queued sync operations from IndexedDB (or fallback memory)
 */
export async function getQueuedOperations(): Promise<QueuedSyncOperation[]> {
  const db = await openQueueDB();
  if (!db) {
    return Array.from(inMemoryQueue.values());
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(QUEUE_STORE_NAME, 'readonly');
      const store = tx.objectStore(QUEUE_STORE_NAME);
      const req = store.getAll();

      req.onsuccess = () => {
        resolve((req.result as QueuedSyncOperation[]) || []);
      };

      req.onerror = () => {
        resolve(Array.from(inMemoryQueue.values()));
      };
    } catch (e) {
      resolve(Array.from(inMemoryQueue.values()));
    }
  });
}

function getTargetMemberIdForOp(type: SyncOperationType, payload: any): string | null {
  if (type === 'save_member') {
    return payload?.id ? String(payload.id) : null;
  }
  if (type === 'delete_member') {
    if (typeof payload === 'string') return payload;
    return payload?.id ? String(payload.id) : null;
  }
  return null;
}

/**
 * Remove any queued save_member/delete_member operations for the given member IDs
 * (used when a newer direct/batch cloud write succeeds so stale queued ops never overwrite newer state).
 */
export async function clearQueuedOpsForMemberIds(memberIds: string[]): Promise<void> {
  if (!memberIds || memberIds.length === 0) return;
  const targetSet = new Set(memberIds.filter(Boolean).map(String));
  if (targetSet.size === 0) return;
  try {
    const ops = await getQueuedOperations();
    for (const existing of ops) {
      const tId = getTargetMemberIdForOp(existing.type, existing.payload);
      if (tId && targetSet.has(tId)) {
        await removeQueuedOperation(existing.id);
      }
    }
  } catch {}
}

/**
 * Enqueue a new mutation operation into IndexedDB (coalescing superseded ops cleanly)
 */
export async function enqueueSyncOp(options: {
  type: SyncOperationType;
  payload: any;
  priority?: number;
  description: string;
  maxAttempts?: number;
}): Promise<string> {
  const sanitizedPayload = deepSanitize(options.payload);
  const targetMemberId = getTargetMemberIdForOp(options.type, sanitizedPayload);

  try {
    const existingOps = await getQueuedOperations();
    const auditLogsToCheck: QueuedSyncOperation[] = [];
    for (const oldOp of existingOps) {
      if (oldOp.status !== 'pending' && oldOp.status !== 'failed') continue;

      if (targetMemberId) {
        const oldTargetId = getTargetMemberIdForOp(oldOp.type, oldOp.payload);
        if (oldTargetId && oldTargetId === targetMemberId) {
          await removeQueuedOperation(oldOp.id);
          continue;
        }
      }

      if (options.type === 'save_settings' && oldOp.type === 'save_settings') {
        await removeQueuedOperation(oldOp.id);
        continue;
      }

      if (options.type === 'save_features_visibility' && oldOp.type === 'save_features_visibility') {
        await removeQueuedOperation(oldOp.id);
        continue;
      }

      if (
        options.type === 'save_all_members' &&
        (oldOp.type === 'save_all_members' || oldOp.type === 'save_member' || oldOp.type === 'delete_member')
      ) {
        await removeQueuedOperation(oldOp.id);
        continue;
      }

      if (options.type === 'record_audit_log' && oldOp.type === 'record_audit_log') {
        if (sanitizedPayload?.id && oldOp.payload?.id === sanitizedPayload.id) {
          await removeQueuedOperation(oldOp.id);
        } else {
          auditLogsToCheck.push(oldOp);
        }
      }
    }

    // Cap queued audit logs at 12 newest entries so history logs never flood IndexedDB
    if (options.type === 'record_audit_log' && auditLogsToCheck.length >= 12) {
      auditLogsToCheck.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
      const excessCount = auditLogsToCheck.length - 11;
      for (let i = 0; i < excessCount; i++) {
        await removeQueuedOperation(auditLogsToCheck[i].id);
      }
    }
  } catch {}

  const id = `sync_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
  const op: QueuedSyncOperation = {
    id,
    type: options.type,
    payload: sanitizedPayload,
    priority: options.priority ?? 5,
    createdAt: Date.now(),
    attempts: 0,
    maxAttempts: options.maxAttempts ?? 5,
    lastAttempt: null,
    status: 'pending',
    description: options.description,
  };

  const db = await openQueueDB();
  if (!db) {
    inMemoryQueue.set(id, op);
  } else {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(QUEUE_STORE_NAME, 'readwrite');
        const store = tx.objectStore(QUEUE_STORE_NAME);
        store.put(op);
        tx.oncomplete = () => resolve();
        tx.onerror = () => {
          inMemoryQueue.set(id, op);
          resolve();
        };
      } catch (e) {
        inMemoryQueue.set(id, op);
        resolve();
      }
    });
  }

  // Broadcast updated status to UI subscribers
  notifyQueueStatusListeners();

  // Trigger background processor immediately
  triggerBackgroundSync();

  return id;
}

/**
 * Update an existing operation in IndexedDB
 */
async function updateQueuedOperation(op: QueuedSyncOperation): Promise<void> {
  const db = await openQueueDB();
  if (!db) {
    inMemoryQueue.set(op.id, op);
    return;
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(QUEUE_STORE_NAME, 'readwrite');
      const store = tx.objectStore(QUEUE_STORE_NAME);
      store.put(op);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch (e) {
      resolve();
    }
  });
}

/**
 * Remove a specific operation from IndexedDB after execution or manual discard
 */
export async function removeQueuedOperation(id: string): Promise<void> {
  inMemoryQueue.delete(id);
  const db = await openQueueDB();
  if (!db) {
    notifyQueueStatusListeners();
    return;
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(QUEUE_STORE_NAME, 'readwrite');
      const store = tx.objectStore(QUEUE_STORE_NAME);
      store.delete(id);
      tx.oncomplete = () => {
        notifyQueueStatusListeners();
        resolve();
      };
      tx.onerror = () => {
        notifyQueueStatusListeners();
        resolve();
      };
    } catch (e) {
      notifyQueueStatusListeners();
      resolve();
    }
  });
}

/**
 * Reset failed operations back to pending for retry
 */
async function resetFailedAndStuckOps(): Promise<void> {
  const ops = await getQueuedOperations();
  for (const op of ops) {
    if (op.status === 'failed' || op.status === 'processing') {
      op.status = 'pending';
      op.attempts = 0;
      op.error = null;
      await updateQueuedOperation(op);
    }
  }
  notifyQueueStatusListeners();
}

export async function retryFailedSyncOps(): Promise<void> {
  await resetFailedAndStuckOps();
  triggerBackgroundSync();
}

/**
 * Clear all operations from queue
 */
export async function clearSyncQueue(): Promise<void> {
  inMemoryQueue.clear();
  const db = await openQueueDB();
  if (db) {
    try {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(QUEUE_STORE_NAME, 'readwrite');
        tx.objectStore(QUEUE_STORE_NAME).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch (e) {}
  }
  currentActiveTitle = undefined;
  currentLastError = null;
  notifyQueueStatusListeners();
}

/**
 * Calculate moving average duration and queue metrics
 */
function calculateQueueMetrics(ops: QueuedSyncOperation[]): {
  pendingCount: number;
  processingCount: number;
  failedCount: number;
  avgDurationMs: number;
  isSlow: boolean;
  estimatedSecondsRemaining: number;
} {
  const pending = ops.filter((o) => o.status === 'pending');
  const processing = ops.filter((o) => o.status === 'processing');
  const failed = ops.filter((o) => o.status === 'failed');

  const pendingTotal = pending.length + processing.length;

  const sumDurations = recentOpDurations.reduce((acc, d) => acc + d, 0);
  const avgDurationMs = recentOpDurations.length > 0 ? Math.round(sumDurations / recentOpDurations.length) : 450;

  // Only flag slowness when average op latency is genuinely elevated (>= 3s) or a real backlog lags >= 1.6s/op
  const isSlow =
    !quotaExceededState &&
    pendingTotal > 0 &&
    (avgDurationMs >= 3000 || (pendingTotal >= 6 && isProcessingQueue && avgDurationMs >= 1600));

  // Estimated remaining time: pending items * avgDuration
  const estimatedSecondsRemaining = pendingTotal > 0
    ? Math.max(1, Math.round((pendingTotal * avgDurationMs) / 1000))
    : 0;

  return {
    pendingCount: pending.length,
    processingCount: processing.length,
    failedCount: failed.length,
    avgDurationMs,
    isSlow,
    estimatedSecondsRemaining,
  };
}

/**
 * Current Queue Status Snapshot
 */
export function getSyncQueueStatus(): SyncQueueStatus {
  // Synchronous best-effort metric calculation
  const inMemOps = Array.from(inMemoryQueue.values());
  const metrics = calculateQueueMetrics(inMemOps);

  return {
    pendingCount: metrics.pendingCount,
    processingCount: metrics.processingCount,
    failedCount: metrics.failedCount,
    isProcessing: isProcessingQueue,
    isSlow: metrics.isSlow,
    estimatedSecondsRemaining: metrics.estimatedSecondsRemaining,
    lastSyncTime: lastSyncTimeRecord,
    activeOperationTitle: currentActiveTitle,
    lastError: currentLastError,
    avgDurationMs: metrics.avgDurationMs,
  };
}

/**
 * Subscribe to real-time changes in queue state (used by OfflineSyncBanner)
 */
export function subscribeSyncQueue(listener: (status: SyncQueueStatus) => void): () => void {
  queueStatusListeners.add(listener);

  // Send current status immediately
  getQueuedOperations().then((ops) => {
    const metrics = calculateQueueMetrics(ops);
    listener({
      pendingCount: metrics.pendingCount,
      processingCount: metrics.processingCount,
      failedCount: metrics.failedCount,
      isProcessing: isProcessingQueue,
      isSlow: metrics.isSlow,
      estimatedSecondsRemaining: metrics.estimatedSecondsRemaining,
      lastSyncTime: lastSyncTimeRecord,
      activeOperationTitle: currentActiveTitle,
      lastError: currentLastError,
      avgDurationMs: metrics.avgDurationMs,
    });
  });

  return () => {
    queueStatusListeners.delete(listener);
  };
}

async function notifyQueueStatusListeners(): Promise<void> {
  if (queueStatusListeners.size === 0) return;
  const ops = await getQueuedOperations();
  const metrics = calculateQueueMetrics(ops);
  const status: SyncQueueStatus = {
    pendingCount: metrics.pendingCount,
    processingCount: metrics.processingCount,
    failedCount: metrics.failedCount,
    isProcessing: isProcessingQueue,
    isSlow: metrics.isSlow,
    estimatedSecondsRemaining: metrics.estimatedSecondsRemaining,
    lastSyncTime: lastSyncTimeRecord,
    activeOperationTitle: currentActiveTitle,
    lastError: currentLastError,
    avgDurationMs: metrics.avgDurationMs,
  };

  queueStatusListeners.forEach((fn) => {
    try {
      fn(status);
    } catch (e) {
      console.warn('Queue status listener error:', e);
    }
  });
}

/**
 * Execute a single mutation on Firestore directly, with instant fallback to Server Relay (/api/cloud/write)
 * so operations never get permanently stuck on filtered/slow networks (such as Iran internet).
 */
async function executeFirestoreOp(op: QueuedSyncOperation): Promise<void> {
  // Safety guard: never replay ancient (> 12h) bulk overwrites from stale IndexedDB queues
  const ageMs = Date.now() - (op.createdAt || Date.now());
  if (op.type === 'save_all_members' && ageMs > 12 * 3600 * 1000) {
    const staleErr: any = new Error(
      'این عملیات دسته‌جمعی مربوط به بیش از ۱۲ ساعت پیش است و برای جلوگیری از بازنویسی اطلاعات جدیدتر متوقف شد.'
    );
    staleErr.isStaleBulk = true;
    throw staleErr;
  }

  const executeDirect = async () => {
    switch (op.type) {
      case 'save_member': {
        const member = op.payload as FamilyMember;
        if (!member || !member.id) throw new Error('شناسه عضو نامعتبر است.');
        const docRef = doc(db, MEMBERS_COLLECTION, member.id);
        await setDoc(docRef, deepSanitize(member));
        break;
      }
      case 'delete_member': {
        const memberId = typeof op.payload === 'string' ? op.payload : op.payload?.id;
        if (!memberId) throw new Error('شناسه عضو برای حذف یافت نشد.');
        const docRef = doc(db, MEMBERS_COLLECTION, memberId);
        await deleteDoc(docRef);
        break;
      }
      case 'save_settings': {
        const settings = op.payload as GlobalSettings;
        const docRef = doc(db, SETTINGS_COLLECTION, SETTINGS_DOC_ID);
        await setDoc(docRef, deepSanitize({ ...settings, updatedAt: new Date().toISOString() }), { merge: true });
        break;
      }
      case 'save_features_visibility': {
        const cfg = (op.payload || {}) as Partial<FeaturesVisibilityConfig>;
        const docRef = doc(db, FEATURES_CONFIG_COLLECTION, FEATURES_CONFIG_DOC_ID);
        await setDoc(docRef, deepSanitize({ ...cfg, updatedAt: new Date().toISOString() }), { merge: true });
        break;
      }
      case 'save_all_members': {
        const { members, clearExisting } = op.payload;
        if (clearExisting) {
          try {
            const colRef = collection(db, MEMBERS_COLLECTION);
            const snapshot = await getDocs(colRef);
            const batch = writeBatch(db);
            snapshot.forEach((docSnap) => batch.delete(docSnap.ref));
            await batch.commit();
          } catch (clearErr) {
            console.warn('Batch clear warning:', clearErr);
          }
        }
        const entries = Object.entries(members as Record<string, FamilyMember>);
        for (let i = 0; i < entries.length; i += 200) {
          const chunk = entries.slice(i, i + 200);
          const batch = writeBatch(db);
          chunk.forEach(([id, member]) => {
            batch.set(doc(db, MEMBERS_COLLECTION, id), deepSanitize(member));
          });
          await batch.commit();
        }
        break;
      }
      case 'submit_proposal': {
        const proposal = compactProposalForFirestore(op.payload as ChangeProposal);
        const docRef = doc(db, PROPOSALS_COLLECTION, proposal.id);
        await setDoc(docRef, deepSanitize(proposal));
        break;
      }
      case 'approve_proposal': {
        const { proposal } = op.payload;
        const docRef = doc(db, PROPOSALS_COLLECTION, proposal.id);
        await setDoc(
          docRef,
          {
            status: 'approved',
            approvedAt: new Date().toISOString(),
            approvedBy: proposal.approvedBy || 'مدیر سامانه (تأیید شده)',
          },
          { merge: true }
        );
        break;
      }
      case 'reject_proposal': {
        const { proposalId } = op.payload;
        const docRef = doc(db, PROPOSALS_COLLECTION, proposalId);
        await setDoc(
          docRef,
          {
            status: 'rejected',
            approvedAt: new Date().toISOString(),
            approvedBy: 'مدیر سامانه (رد درخواست)',
          },
          { merge: true }
        );
        break;
      }
      case 'record_audit_log': {
        const entry = op.payload as ChangeProposal;
        const docRef = doc(db, PROPOSALS_COLLECTION, entry.id);
        await setDoc(docRef, deepSanitize(entry));
        break;
      }
      default:
        throw new Error(`نوع عملیات همگام‌سازی پشتیبانی نمی‌شود: ${(op as any).type}`);
    }
  };

  if (!dedicatedHostMysqlActive && directFirestoreReachable === null && directConnectionCheckPromise) {
    await Promise.race([
      directConnectionCheckPromise.catch(() => false),
      new Promise<boolean>((r) => setTimeout(() => r(false), 1500)),
    ]);
  }

  // Fast-path: When Host MySQL is active or direct Firestore is unreachable/in write-quota cooldown,
  // bypass the 4.5-6s direct SDK timeout completely and execute immediately via Server Relay / PHP MySQL.
  if (dedicatedHostMysqlActive || directFirestoreReachable !== true || isWriteQuotaCooldownActive()) {
    await writeViaServerRelay(op.type, op.payload);
    return;
  }

  try {
    await runWithDirectTimeout(executeDirect, 4500, 'write');
    if (CONTENT_MUTATING_RELAY_ACTIONS.has(op.type) || SETTINGS_MUTATING_RELAY_ACTIONS.has(op.type)) {
      void bumpRemoteDataRevision(op.type);
    }
  } catch (directErr: any) {
    if (isFirestoreQuotaError(directErr, 'write')) {
      throw directErr;
    }
    // Fallback immediately to Server Relay (/api/cloud/write or PHP MySQL)
    directFirestoreReachable = false;
    setServerRelayActive(true);
    await writeViaServerRelay(op.type, op.payload);
  }
}

/**
 * Main Background Queue Processing Engine
 * Processes all pending operations in strict chronological order upon reconnecting
 */
export function isMediaPlaceholderToken(val: unknown): boolean {
  return (
    val === '[media-preview-omitted]' ||
    val === '[media-omitted-in-audit]' ||
    val === '[omitted]'
  );
}

/**
 * Prevents placeholder tokens or accidentally omitted media fields from wiping
 * an existing member's real photo, grave photo, documents, audio, or video.
 */
export function sanitizeMemberMediaPlaceholders<T extends Record<string, any>>(
  incoming: T,
  existing?: Record<string, any> | null
): T {
  if (!incoming || typeof incoming !== 'object') return incoming;
  const result: Record<string, any> = { ...incoming };
  delete result._omittedMediaFields;

  const scalarFields = ['avatar', 'photoUrl', 'gravePhoto'] as const;
  for (const field of scalarFields) {
    const val = result[field];
    const hasPlaceholder = isMediaPlaceholderToken(val);
    if (hasPlaceholder || !(field in result) || val === undefined) {
      if (existing && existing[field] && !isMediaPlaceholderToken(existing[field])) {
        result[field] = existing[field];
      } else if (hasPlaceholder) {
        delete result[field];
      }
    }
  }

  const arrayFields = ['documents', 'audioMemories', 'videoMemories'] as const;
  for (const field of arrayFields) {
    if (!(field in result) || result[field] === undefined) {
      if (existing && Array.isArray(existing[field])) {
        result[field] = existing[field];
      }
      continue;
    }
    if (Array.isArray(result[field]) && existing && Array.isArray(existing[field])) {
      const liveById = new Map<string, any>();
      for (const item of existing[field]) {
        if (item && item.id) liveById.set(String(item.id), item);
      }
      result[field] = result[field].map((item: any) => {
        if (!item || typeof item !== 'object') return item;
        const live = item.id ? liveById.get(String(item.id)) : null;
        const copy = { ...item };
        if (isMediaPlaceholderToken(copy.url)) {
          copy.url = live && !isMediaPlaceholderToken(live.url) ? live.url : '';
        }
        if (isMediaPlaceholderToken(copy.posterUrl)) {
          copy.posterUrl = live && !isMediaPlaceholderToken(live.posterUrl) ? live.posterUrl : '';
        }
        return copy;
      });
    }
  }

  return result as T;
}

/**
 * Overlays unsynced local IndexedDB queue edits (save_member / delete_member)
 * onto an incoming server snapshot so reloads or app updates NEVER clobber
 * newly added members or chosen photos that have not finished syncing yet.
 */
export async function overlayPendingQueuedOps(
  membersMap: Record<string, FamilyMember>
): Promise<{ merged: Record<string, FamilyMember>; pendingCount: number }> {
  try {
    const allOps = await getQueuedOperations();
    const now = Date.now();
    const maxAgeMs = 14 * 24 * 3600 * 1000;
    const memberOps = allOps
      .filter((op) => {
        if (op.type !== 'save_member' && op.type !== 'delete_member') return false;
        if (op.status !== 'pending' && op.status !== 'processing' && op.status !== 'failed') return false;
        const ageMs = now - (op.createdAt || 0);
        return ageMs <= maxAgeMs;
      })
      .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));

    if (memberOps.length === 0) {
      return { merged: membersMap, pendingCount: 0 };
    }

    const merged: Record<string, FamilyMember> = { ...membersMap };
    for (const op of memberOps) {
      if (op.type === 'save_member' && op.payload && op.payload.id) {
        const mId = String(op.payload.id);
        merged[mId] = sanitizeMemberMediaPlaceholders(op.payload, merged[mId]) as FamilyMember;
      } else if (op.type === 'delete_member') {
        const mId = typeof op.payload === 'string' ? op.payload : op.payload?.id;
        if (mId) delete merged[String(mId)];
      }
    }
    return { merged, pendingCount: memberOps.length };
  } catch {
    return { merged: membersMap, pendingCount: 0 };
  }
}

export async function pruneObsoleteQueueOps(): Promise<number> {
  try {
    const allOps = await getQueuedOperations();
    const now = Date.now();
    let removedCount = 0;
    const memberMaxAgeMs = 14 * 24 * 3600 * 1000; // Preserve unsynced member/photo edits for 14 days
    for (const op of allOps) {
      const ageMs = now - (op.createdAt || 0);
      const isMemberEdit = op.type === 'save_member' || op.type === 'delete_member';
      const isAncientBulk = op.type === 'save_all_members' && ageMs > 2 * 3600 * 1000;
      const isFailedStaleBulk =
        op.status === 'failed' &&
        (op.type === 'save_all_members' || String(op.error || '').includes('۱۲ ساعت پیش'));
      const isStaleAudit =
        op.type === 'record_audit_log' && (op.status === 'failed' || ageMs > 2 * 3600 * 1000);
      const isDeadFailed = !isMemberEdit && op.status === 'failed' && ageMs > 6 * 3600 * 1000;
      const isExpiredOp = !op.createdAt || ageMs > (isMemberEdit ? memberMaxAgeMs : 48 * 3600 * 1000);
      if (isAncientBulk || isFailedStaleBulk || isStaleAudit || isDeadFailed || isExpiredOp) {
        await removeQueuedOperation(op.id);
        removedCount++;
      }
    }
    if (removedCount > 0) {
      console.info(`[SyncQueue] Auto-pruned ${removedCount} obsolete/expired operation(s) from IndexedDB.`);
      notifyQueueStatusListeners();
    }
    return removedCount;
  } catch {
    return 0;
  }
}

export async function processSyncQueue(): Promise<void> {
  if (isProcessingQueue) {
    // Recover if a previous queue run stalled for more than 45 seconds
    if (Date.now() - processingQueueStartedAt < 45_000) {
      return;
    }
    console.warn('[SyncQueue] Recovering stalled queue lock after >45s');
  }

  // Check network connection and write quota cooldown
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return;
  }
  if (!dedicatedHostMysqlActive && (isWriteQuotaCooldownActive() || Date.now() < queueQuotaBackoffUntil)) {
    return;
  }

  isProcessingQueue = true;
  processingQueueStartedAt = Date.now();

  try {
    await pruneObsoleteQueueOps();

    const allOps = await getQueuedOperations();

    // Reset stuck 'processing' operations from crashed/closed tabs (> 20s)
    const now = Date.now();
    for (const op of allOps) {
      if (op.status === 'processing' && now - (op.lastAttempt || 0) > 20_000) {
        op.status = 'pending';
        await updateQueuedOperation(op);
      }
    }

    const pendingOps = allOps
      .filter((o) => o.status === 'pending')
      .sort((a, b) => {
        if (Math.abs(b.priority - a.priority) >= 4) {
          return b.priority - a.priority;
        }
        return a.createdAt - b.createdAt;
      });

    if (pendingOps.length === 0) {
      currentActiveTitle = undefined;
      isProcessingQueue = false;
      notifyQueueStatusListeners();
      return;
    }

    notifyQueueStatusListeners();

    for (const op of pendingOps) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        op.status = 'pending';
        await updateQueuedOperation(op);
        break;
      }

      if (!dedicatedHostMysqlActive && (isWriteQuotaCooldownActive() || Date.now() < queueQuotaBackoffUntil)) {
        break;
      }

      currentActiveTitle = op.description;
      op.status = 'processing';
      op.lastAttempt = Date.now();
      op.attempts += 1;
      await updateQueuedOperation(op);
      notifyQueueStatusListeners();

      const startTime = Date.now();
      const opWatchdogMs =
        op.type === 'save_all_members'
          ? 95_000
          : op.type === 'approve_proposal'
            ? 35_000
            : 18_000;

      try {
        await Promise.race([
          executeFirestoreOp(op),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('QUEUE_OP_WATCHDOG_TIMEOUT')), opWatchdogMs)
          ),
        ]);

        const duration = Date.now() - startTime;
        recentOpDurations.push(duration);
        if (recentOpDurations.length > 8) {
          recentOpDurations.shift();
        }

        lastSyncTimeRecord = Date.now();
        currentLastError = null;

        await removeQueuedOperation(op.id);

        await new Promise((r) => setTimeout(r, dedicatedHostMysqlActive ? 15 : 25));
      } catch (err: any) {
        if (err?.isStaleBulk) {
          // Ancient bulk saves should be silently discarded rather than polluting error badges
          await removeQueuedOperation(op.id);
          notifyQueueStatusListeners();
          continue;
        }

        if (isFirestoreQuotaError(err, 'write')) {
          queueQuotaBackoffUntil = Date.now() + 120_000; // Pause auto-retries for 2 min on daily quota exhaustion
          op.attempts = Math.max(0, op.attempts - 1);
          op.status = 'pending';
          op.error = 'سهمیه روزانه پایگاه داده ابری (Firestore) تکمیل شده است؛ عملیات در صف محلی محفوظ می‌ماند.';
          currentLastError = op.error;
          await updateQueuedOperation(op);
          break;
        }

        if (op.type === 'record_audit_log' && (err?.nonRetryable || op.attempts >= 2)) {
          // Audit log history should never leave persistent error alerts blocking the main sync bar
          await removeQueuedOperation(op.id);
          notifyQueueStatusListeners();
          continue;
        }

        if (err?.nonRetryable) {
          op.status = 'failed';
          op.attempts = op.maxAttempts;
          op.error = err.message;
          currentLastError = err.message;
          await updateQueuedOperation(op);
          notifyQueueStatusListeners();
          continue;
        }

        console.warn(`Queue sync operation "${op.description}" attempt ${op.attempts} failed:`, err);
        const errMsg =
          err?.message === 'QUEUE_OP_WATCHDOG_TIMEOUT'
            ? 'پاسخ از سرور با تأخیر بیش از حد مواجه شد؛ در نوبت بعدی مجدداً تلاش می‌شود.'
            : err?.message || String(err);
        currentLastError = errMsg;

        if (op.attempts >= op.maxAttempts) {
          op.status = 'failed';
          op.error = errMsg;
          await updateQueuedOperation(op);
        } else {
          op.status = 'pending';
          op.error = errMsg;
          await updateQueuedOperation(op);
          const backoff = Math.min(750 * Math.pow(2, op.attempts - 1), 3500);
          await new Promise((r) => setTimeout(r, backoff));
        }
      }

      notifyQueueStatusListeners();
    }
  } catch (globalErr) {
    if (isFirestoreQuotaError(globalErr, 'write')) {
      queueQuotaBackoffUntil = Date.now() + 120_000;
      console.warn('processSyncQueue paused due to Firestore quota limit.');
    } else {
      console.warn('Notice in processSyncQueue:', globalErr);
    }
  } finally {
    isProcessingQueue = false;
    processingQueueStartedAt = 0;
    currentActiveTitle = undefined;
    notifyQueueStatusListeners();
  }
}

/**
 * Manual trigger for user to force process the sync queue
 */
export async function forceProcessSyncQueue(): Promise<void> {
  if (bgSyncTimer) {
    clearTimeout(bgSyncTimer);
    bgSyncTimer = null;
  }
  readQuotaCooldownUntil = 0;
  writeQuotaCooldownUntil = 0;
  queueQuotaBackoffUntil = 0;
  syncQuotaListeners();
  await resetFailedAndStuckOps();
  await processSyncQueue();
}

/**
 * Debounced background trigger
 */
let bgSyncTimer: any = null;
function triggerBackgroundSync() {
  if (bgSyncTimer) clearTimeout(bgSyncTimer);
  bgSyncTimer = setTimeout(() => {
    processSyncQueue().catch((e) => console.warn('Background sync error:', e));
  }, 100);
}

// Background event registrations
if (typeof window !== 'undefined') {
  window.addEventListener('offline', () => {
    switchToServerRelayMode();
  });

  window.addEventListener('online', () => {
    console.log('Network online detected, starting queue sync & relay refresh...');
    queueQuotaBackoffUntil = 0;
    if (!quotaExceededState || dedicatedHostMysqlActive) {
      triggerBackgroundSync();
    }
    if (quotaExceededState || dedicatedHostMysqlActive) return;
    if (directFirestoreReachable === false) {
      directFirestoreReachable = null;
      enableNetwork(db)
        .then(() => {
          directConnectionCheckPromise = testConnection();
          return directConnectionCheckPromise;
        })
        .catch(() => {
          fetchCloudSnapshotViaRelay().catch(() => {});
        });
    } else if (directFirestoreReachable !== true) {
      fetchCloudSnapshotViaRelay().catch(() => {});
    }
  });

  window.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      if ((!quotaExceededState && Date.now() >= queueQuotaBackoffUntil) || dedicatedHostMysqlActive) {
        triggerBackgroundSync();
      }
      if (!quotaExceededState && directFirestoreReachable !== true && Date.now() - lastRelaySuccessAt > 300_000) {
        fetchCloudSnapshotViaRelay().catch(() => {});
      }
    }
  });

  window.addEventListener('focus', () => {
    if (!quotaExceededState && directFirestoreReachable !== true && Date.now() - lastRelaySuccessAt > 300_000) {
      fetchCloudSnapshotViaRelay().catch(() => {});
    }
  });

  // Periodic check every 15s for local IndexedDB queue & every 10 minutes for relay live updates
  setInterval(() => {
    const canRetryQueue =
      navigator.onLine &&
      !isProcessingQueue &&
      (dedicatedHostMysqlActive || (!quotaExceededState && !isWriteQuotaCooldownActive() && Date.now() >= queueQuotaBackoffUntil));
    if (canRetryQueue) {
      getQueuedOperations().then((ops) => {
        const hasPending = ops.some(
          (o) => o.status === 'pending' || (o.status === 'processing' && Date.now() - (o.lastAttempt || 0) > 20_000)
        );
        if (hasPending) {
          processSyncQueue().catch(() => {});
        }
      });
    }
    if (
      !quotaExceededState &&
      navigator.onLine &&
      document.visibilityState === 'visible' &&
      directFirestoreReachable !== true &&
      Date.now() - lastRelaySuccessAt > 600_000
    ) {
      fetchCloudSnapshotViaRelay().catch(() => {});
    }
  }, 15000);

  // Initial resume on boot
  setTimeout(() => {
    if (!quotaExceededState) {
      triggerBackgroundSync();
    }
  }, 1500);
}

export interface SnapshotMeta {
  hasPendingWrites: boolean;
  fromCache: boolean;
}

function applyBidirectionalSpouses(membersMap: Record<string, FamilyMember>) {
  Object.values(membersMap).forEach((m) => {
    const sIds = Array.isArray(m.spouseIds) ? m.spouseIds : (m.spouseId ? [m.spouseId] : []);
    sIds.forEach((sId) => {
      const sp = membersMap[sId];
      if (sp) {
        if (!sp.spouseIds) sp.spouseIds = [];
        if (!sp.spouseIds.includes(m.id)) sp.spouseIds.push(m.id);
        if (!sp.spouseId) sp.spouseId = m.id;
      }
    });
  });
}

/**
 * Subscribe to real-time changes of all family members in Firestore (with automatic Server Relay fallback for Iran)
 */
export function subscribeToMembers(
  onUpdate: (members: Record<string, FamilyMember>, meta: SnapshotMeta) => void,
  onError?: (error: Error) => void
) {
  let deliveredFromDirectServer = false;
  let deliveredFromRelay = false;
  let fallbackTriggered = false;

  const deliverLocalFallbackMembers = () => {
    if (fallbackTriggered || deliveredFromDirectServer || deliveredFromRelay) return;
    fallbackTriggered = true;
    let deletedSet = new Set<string>();
    try {
      const delRaw = localStorage.getItem('shajareh_deleted_members_ids');
      if (delRaw) {
        const parsedDel = JSON.parse(delRaw);
        if (Array.isArray(parsedDel)) deletedSet = new Set(parsedDel.map(String));
      }
    } catch {}

    let localSnapshot: Record<string, FamilyMember> = {};
    try {
      const cached = localStorage.getItem('shajareh_cached_members_snapshot') || localStorage.getItem('family_members_v2');
      if (cached) {
        const parsed = normalizeFamilyMembers(cached, { synthesizeMissingRelatives: false });
        Object.entries(parsed).forEach(([id, m]) => {
          if (!deletedSet.has(id)) localSnapshot[id] = m;
        });
      }
    } catch {}

    // Never overwrite or merge bundled initial_data.json over an active Host DB or populated local cache
    if (Object.keys(localSnapshot).length > 0) {
      applyBidirectionalSpouses(localSnapshot);
      onUpdate(localSnapshot, { hasPendingWrites: false, fromCache: true });
      return;
    }

    if (dedicatedHostMysqlActive) {
      // Dedicated Host DB is authoritative on this domain; do not flash bundled initial_data.json while waiting for host snapshot
      return;
    }

    fetchNormalizedInitialData()
      .then((initData) => {
        if (deliveredFromDirectServer || deliveredFromRelay) return;
        const cleanInit: Record<string, FamilyMember> = {};
        if (initData && typeof initData === 'object') {
          Object.entries(initData).forEach(([id, m]) => {
            if (!deletedSet.has(id)) cleanInit[id] = m;
          });
        }
        if (Object.keys(cleanInit).length > 0) {
          applyBidirectionalSpouses(cleanInit);
          try {
            localStorage.setItem('shajareh_cached_members_snapshot', JSON.stringify(cleanInit));
          } catch {}
          onUpdate(cleanInit, { hasPendingWrites: false, fromCache: true });
        }
      })
      .catch(() => {});
  };

  const unsubRelay = subscribeRelaySnapshots((snapshot) => {
    if (snapshot.ok && snapshot.hostStorageConnected && snapshot.members && typeof snapshot.members === 'object') {
      deliveredFromRelay = true;
      const copy: Record<string, FamilyMember> = {};
      Object.entries(snapshot.members).forEach(([k, v]) => {
        if (v && (v.id || k)) {
          copy[v.id || k] = { ...v, id: v.id || k };
        }
      });
      applyBidirectionalSpouses(copy);
      onUpdate(copy, { hasPendingWrites: false, fromCache: false });
      return;
    }
    if (snapshot.members && Object.keys(snapshot.members).length > 0) {
      deliveredFromRelay = true;
      const copy: Record<string, FamilyMember> = {};
      Object.entries(snapshot.members).forEach(([k, v]) => {
        if (v && (v.id || k)) {
          copy[v.id || k] = { ...v, id: v.id || k };
        }
      });
      applyBidirectionalSpouses(copy);
      onUpdate(copy, { hasPendingWrites: false, fromCache: false });
    }
  });

  const unsubQuota = subscribeToQuotaStatus((exceeded) => {
    if (exceeded && !dedicatedHostMysqlActive) {
      deliverLocalFallbackMembers();
    }
  });

  // Fallback watchdog: wait cleanly for Host DB or Server Relay before falling back to local cache
  const watchdog = setTimeout(() => {
    if (deliveredFromDirectServer || deliveredFromRelay) return;
    if (quotaExceededState && !dedicatedHostMysqlActive) {
      deliverLocalFallbackMembers();
      return;
    }
    fetchCloudSnapshotViaRelay({ force: dedicatedHostMysqlActive })
      .then((snap) => {
        if (!deliveredFromDirectServer && !deliveredFromRelay && (!snap?.ok || snap?.quotaExceeded)) {
          deliverLocalFallbackMembers();
        }
      })
      .catch(() => {
        if (!deliveredFromDirectServer && !deliveredFromRelay) {
          deliverLocalFallbackMembers();
        }
      });
  }, dedicatedHostMysqlActive ? 7500 : 4500);

  const colRef = collection(db, MEMBERS_COLLECTION);
  const unsubFirestore = attachDirectListener(() =>
    onSnapshot(
      colRef,
      { includeMetadataChanges: true },
    (snapshot) => {
      if (!snapshot.metadata.fromCache) {
        deliveredFromDirectServer = true;
        directFirestoreReachable = true;
        setServerRelayActive(false);
      }
      const membersMap: Record<string, FamilyMember> = {};
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as FamilyMember;
        membersMap[data.id || docSnap.id] = { ...data, id: data.id || docSnap.id };
      });

      if (Object.keys(membersMap).length === 0) {
        fetchNormalizedInitialData().then((initData) => {
          if (initData && Object.keys(initData).length > 0) {
            onUpdate(initData, {
              hasPendingWrites: snapshot.metadata.hasPendingWrites,
              fromCache: true,
            });
          } else {
            onUpdate(membersMap, {
              hasPendingWrites: snapshot.metadata.hasPendingWrites,
              fromCache: snapshot.metadata.fromCache,
            });
          }
        }).catch(() => {
          onUpdate(membersMap, {
            hasPendingWrites: snapshot.metadata.hasPendingWrites,
            fromCache: snapshot.metadata.fromCache,
          });
        });
        return;
      }

      applyBidirectionalSpouses(membersMap);

      onUpdate(membersMap, {
        hasPendingWrites: snapshot.metadata.hasPendingWrites,
        fromCache: snapshot.metadata.fromCache,
      });
    },
    (error) => {
      if (isFirestoreQuotaError(error)) {
        switchToServerRelayMode();
        console.info('[Firestore] Daily read quota limit reached for free tier; serving seamlessly from offline local cache or initial_data.json.');
        deliverLocalFallbackMembers();
        return;
      }
      console.warn('Firestore snapshot notice (switching to Server Relay):', error?.message || error);
      switchToServerRelayMode();
      fetchCloudSnapshotViaRelay()
        .then((snap) => {
          if (!snap?.ok) deliverLocalFallbackMembers();
        })
        .catch(() => deliverLocalFallbackMembers());
      if (onError) onError(error);
    }
    )
  );

  return () => {
    clearTimeout(watchdog);
    unsubQuota();
    unsubRelay();
    unsubFirestore();
  };
}

/**
 * Fetch all family members once directly from Firestore (with Server Relay fallback for Iran)
 */
export async function fetchMembersOnce(): Promise<Record<string, FamilyMember>> {
  if (!dedicatedHostMysqlActive) {
    try {
      const colRef = collection(db, MEMBERS_COLLECTION);
      const snapshot = await runWithDirectTimeout(() => getDocs(colRef), 5000);
      const membersMap: Record<string, FamilyMember> = {};
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as FamilyMember;
        membersMap[data.id || docSnap.id] = { ...data, id: data.id || docSnap.id };
      });
      if (Object.keys(membersMap).length > 0) {
        directFirestoreReachable = true;
        setServerRelayActive(false);
        applyBidirectionalSpouses(membersMap);
        try {
          localStorage.setItem('shajareh_cached_members_snapshot', JSON.stringify(membersMap));
        } catch {}
        return membersMap;
      }
    } catch (error) {
      if (isFirestoreQuotaError(error)) {
        console.warn('fetchMembersOnce quota limit reached, loading from local cache.');
      } else {
        console.warn('fetchMembersOnce direct notice, trying Server Relay:', error);
      }
    }
  }

  // Fallback 1: Server Relay (/api/cloud-relay.php or /api/cloud/snapshot)
  try {
    const relay = await fetchCloudSnapshotViaRelay({ force: dedicatedHostMysqlActive });
    if (relay?.ok && relay.members && Object.keys(relay.members).length > 0) {
      const copy: Record<string, FamilyMember> = {};
      Object.entries(relay.members).forEach(([k, v]) => {
        if (v && (v.id || k)) {
          copy[v.id || k] = { ...v, id: v.id || k };
        }
      });
      applyBidirectionalSpouses(copy);
      try {
        localStorage.setItem('shajareh_cached_members_snapshot', JSON.stringify(copy));
      } catch {}
      return copy;
    }
  } catch (relayErr) {
    console.warn('fetchMembersOnce Server Relay fallback failed:', relayErr);
  }

  // Fallback 2: LocalStorage snapshot
  try {
    const cached = localStorage.getItem('shajareh_cached_members_snapshot');
    if (cached) return JSON.parse(cached);
  } catch {}
  return {};
}

/**
 * Direct Instant Cloud Push of Admin Changes to Firestore (with Server Relay fallback)
 */
export async function saveMemberToFirestoreDirect(member: FamilyMember): Promise<boolean> {
  if (!member.id) return false;
  if (isWriteQuotaCooldownActive()) {
    return saveMemberToFirestore(member);
  }
  const sanitized = deepSanitize(member);
  try {
    const docRef = doc(db, MEMBERS_COLLECTION, member.id);
    await runWithDirectTimeout(() => setDoc(docRef, sanitized), 6000, 'write');
    clearQueuedOpsForMemberIds([member.id]).catch(() => {});
    removeDeletedMemberIdsFromFirestore([member.id]).catch(() => {});
    void bumpRemoteDataRevision('save_member');
    return true;
  } catch (error) {
    if (isFirestoreQuotaError(error, 'write')) {
      return saveMemberToFirestore(member);
    }
    console.warn('saveMemberToFirestoreDirect direct notice, trying Server Relay:', error);
    try {
      await writeViaServerRelay('save_member', sanitized);
      clearQueuedOpsForMemberIds([member.id]).catch(() => {});
      removeDeletedMemberIdsFromFirestore([member.id]).catch(() => {});
      return true;
    } catch (relayErr) {
      if (isFirestoreQuotaError(relayErr)) {
        console.info('Firestore quota limit reached; member saved locally and queued for sync.');
      } else {
        console.warn('saveMemberToFirestoreDirect relay fallback failed, enqueuing:', relayErr);
      }
      return saveMemberToFirestore(member);
    }
  }
}

/**
 * Atomic Batch Save of multiple members to Firestore in chunks (with Server Relay & Queue fallback).
 * Prevents partial onSnapshot overwrites while multi-member relationship updates are being saved.
 */
export async function saveMembersBatchDirect(membersList: FamilyMember[]): Promise<boolean> {
  const dedupedMap = new Map<string, FamilyMember>();
  for (const m of membersList || []) {
    if (m && m.id) {
      dedupedMap.set(m.id, deepSanitize(sanitizeMemberMediaPlaceholders(m)));
    }
  }
  const sanitizedList = Array.from(dedupedMap.values());
  if (sanitizedList.length === 0) return true;
  if (isWriteQuotaCooldownActive()) {
    for (const m of sanitizedList) {
      await saveMemberToFirestore(m);
    }
    return false;
  }
  const ids = sanitizedList.map((m) => m.id);

  try {
    await runWithDirectTimeout(async () => {
      for (let i = 0; i < sanitizedList.length; i += 300) {
        const chunk = sanitizedList.slice(i, i + 300);
        const batch = writeBatch(db);
        chunk.forEach((m) => {
          batch.set(doc(db, MEMBERS_COLLECTION, m.id), m);
        });
        await batch.commit();
      }
    }, 8000, 'write');
    clearQueuedOpsForMemberIds(ids).catch(() => {});
    removeDeletedMemberIdsFromFirestore(ids).catch(() => {});
    void bumpRemoteDataRevision('save_members_batch');
    return true;
  } catch (error) {
    if (isFirestoreQuotaError(error, 'write')) {
      for (const m of sanitizedList) {
        await saveMemberToFirestore(m);
      }
      return false;
    }
    console.warn('saveMembersBatchDirect direct notice, trying Server Relay:', error);
    try {
      await writeViaServerRelay('save_members_batch', { members: sanitizedList });
      clearQueuedOpsForMemberIds(ids).catch(() => {});
      removeDeletedMemberIdsFromFirestore(ids).catch(() => {});
      return true;
    } catch (relayErr) {
      if (isFirestoreQuotaError(relayErr, 'write')) {
        console.info('Firestore quota limit reached; batch saved locally and queued for sync.');
      } else {
        console.warn('saveMembersBatchDirect relay fallback failed, enqueuing:', relayErr);
      }
      for (const m of sanitizedList) {
        await saveMemberToFirestore(m);
      }
      return false;
    }
  }
}

/**
 * Direct Instant Cloud Delete of Member from Firestore (with Server Relay fallback)
 */
export async function deleteMemberFromFirestoreDirect(memberId: string): Promise<boolean> {
  if (!memberId) return false;
  if (isWriteQuotaCooldownActive()) {
    return deleteMemberFromFirestore(memberId);
  }
  try {
    const docRef = doc(db, MEMBERS_COLLECTION, memberId);
    await runWithDirectTimeout(() => deleteDoc(docRef), 6000, 'write');
    clearQueuedOpsForMemberIds([memberId]).catch(() => {});
    void bumpRemoteDataRevision('delete_member');
    return true;
  } catch (error) {
    if (isFirestoreQuotaError(error, 'write')) {
      return deleteMemberFromFirestore(memberId);
    }
    console.warn('deleteMemberFromFirestoreDirect direct notice, trying Server Relay:', error);
    try {
      await writeViaServerRelay('delete_member', memberId);
      clearQueuedOpsForMemberIds([memberId]).catch(() => {});
      return true;
    } catch (relayErr) {
      if (isFirestoreQuotaError(relayErr)) {
        console.info('Firestore quota limit reached; delete queued locally.');
      } else {
        console.warn('deleteMemberFromFirestoreDirect relay fallback failed, enqueuing:', relayErr);
      }
      return deleteMemberFromFirestore(memberId);
    }
  }
}

/**
 * Direct Batch Delete of multiple members from Firestore in chunks (with Server Relay fallback)
 */
export async function deleteMembersBatchDirect(memberIds: string[]): Promise<boolean> {
  if (!memberIds || memberIds.length === 0) return true;
  try {
    await runWithDirectTimeout(async () => {
      for (let i = 0; i < memberIds.length; i += 300) {
        const chunk = memberIds.slice(i, i + 300);
        const batch = writeBatch(db);
        chunk.forEach((id) => {
          batch.delete(doc(db, MEMBERS_COLLECTION, id));
        });
        await batch.commit();
      }
    }, 8000);
    clearQueuedOpsForMemberIds(memberIds).catch(() => {});
    void bumpRemoteDataRevision('delete_members_batch');
    return true;
  } catch (error) {
    console.warn('deleteMembersBatchDirect direct notice, trying Server Relay:', error);
    try {
      await writeViaServerRelay('delete_members_batch', { memberIds });
      clearQueuedOpsForMemberIds(memberIds).catch(() => {});
      return true;
    } catch (relayErr) {
      console.error('deleteMembersBatchDirect relay fallback error:', relayErr);
      return false;
    }
  }
}

/**
 * Direct wipe of all members in Firestore collection (with Server Relay fallback)
 */
export async function clearAllMembersDirectly(): Promise<boolean> {
  try {
    await runWithDirectTimeout(async () => {
      const colRef = collection(db, MEMBERS_COLLECTION);
      const snapshot = await getDocs(colRef);
      if (snapshot.empty) return;
      for (let i = 0; i < snapshot.docs.length; i += 300) {
        const chunk = snapshot.docs.slice(i, i + 300);
        const batch = writeBatch(db);
        chunk.forEach((docSnap) => batch.delete(docSnap.ref));
        await batch.commit();
      }
    }, 8000);
    void bumpRemoteDataRevision('clear_all_members');
    return true;
  } catch (error) {
    console.warn('clearAllMembersDirectly direct notice, trying Server Relay:', error);
    try {
      await writeViaServerRelay('clear_all_members', {});
      return true;
    } catch (relayErr) {
      console.error('clearAllMembersDirectly relay fallback error:', relayErr);
      return false;
    }
  }
}

/**
 * Record deleted member IDs in Firestore settings to prevent resurrection across clients
 */
export async function saveDeletedMemberIdsToFirestore(ids: string[]): Promise<void> {
  if (!ids || ids.length === 0) return;
  try {
    await runWithDirectTimeout(async () => {
      const docRef = doc(db, 'settings', 'deleted_manifest');
      await setDoc(docRef, { deletedIds: arrayUnion(...ids), updatedAt: new Date().toISOString() }, { merge: true });
    }, 5000);
  } catch (err) {
    console.warn('saveDeletedMemberIdsToFirestore direct notice, trying Server Relay:', err);
    try {
      await writeViaServerRelay('save_deleted_ids', { ids });
    } catch (relayErr) {
      console.warn('saveDeletedMemberIdsToFirestore relay notice:', relayErr);
    }
  }
}

/**
 * Remove restored or re-saved member IDs from Firestore deleted_manifest so they are not suppressed.
 */
export async function removeDeletedMemberIdsFromFirestore(ids: string[]): Promise<void> {
  if (!ids || ids.length === 0) return;
  const cleanIds = Array.from(new Set(ids.filter(Boolean).map(String)));
  if (cleanIds.length === 0) return;
  try {
    await runWithDirectTimeout(async () => {
      const docRef = doc(db, 'settings', 'deleted_manifest');
      await setDoc(docRef, { deletedIds: arrayRemove(...cleanIds), updatedAt: new Date().toISOString() }, { merge: true });
    }, 5000);
  } catch {
    try {
      await writeViaServerRelay('remove_deleted_ids', { ids: cleanIds });
    } catch {}
  }
}

/**
 * Clear all deleted member IDs from Firestore deleted_manifest (e.g., on full reset/import).
 */
export async function clearDeletedMemberIdsInFirestore(): Promise<void> {
  try {
    await runWithDirectTimeout(async () => {
      const docRef = doc(db, 'settings', 'deleted_manifest');
      await setDoc(docRef, { deletedIds: [], updatedAt: new Date().toISOString() }, { merge: true });
    }, 5000);
  } catch {
    try {
      await writeViaServerRelay('remove_deleted_ids', { clearAll: true });
    } catch {}
  }
}

/**
 * Fetch deleted member IDs list from Firestore settings (with Server Relay fallback)
 */
export async function getDeletedMemberIdsFromFirestore(): Promise<string[]> {
  try {
    const snap = await runWithDirectTimeout(() => {
      const docRef = doc(db, 'settings', 'deleted_manifest');
      return getDocFromServer(docRef);
    }, 4500);
    if (snap && snap.exists()) {
      return snap.data().deletedIds || [];
    }
  } catch {}
  try {
    const relay = await fetchCloudSnapshotViaRelay();
    if (relay?.ok && Array.isArray(relay.deletedIds)) {
      return relay.deletedIds;
    }
  } catch {}
  return [];
}

/**
 * Subscribe in real-time to deleted member IDs list from Firestore settings (plus Server Relay)
 */
export function subscribeToDeletedMemberIds(
  onUpdate: (deletedIds: string[]) => void
): () => void {
  const unsubRelay = subscribeRelaySnapshots((snapshot) => {
    if (Array.isArray(snapshot.deletedIds)) {
      onUpdate(snapshot.deletedIds);
    }
  });

  try {
    const docRef = doc(db, 'settings', 'deleted_manifest');
    const unsubFs = attachDirectListener(() =>
      onSnapshot(
        docRef,
        (snap) => {
          if (snap.exists()) {
            const ids: string[] = snap.data().deletedIds || [];
            onUpdate(ids);
          } else {
            onUpdate([]);
          }
        },
        (err) => {
          console.warn('subscribeToDeletedMemberIds snapshot notice:', err);
          switchToServerRelayMode();
        }
      )
    );
    return () => {
      unsubRelay();
      unsubFs();
    };
  } catch (err) {
    console.warn('subscribeToDeletedMemberIds error:', err);
    return () => {
      unsubRelay();
    };
  }
}


/**
 * Save or update a single member in Firestore (prioritized via IndexedDB Queue)
 */
export async function saveMemberToFirestore(member: FamilyMember): Promise<boolean> {
  if (!member.id) return false;
  try {
    const sanitized = deepSanitize(sanitizeMemberMediaPlaceholders(member));

    if (typeof navigator !== 'undefined' && navigator.onLine && !isProcessingQueue && (dedicatedHostMysqlActive || !isWriteQuotaCooldownActive())) {
      try {
        if (!dedicatedHostMysqlActive && directFirestoreReachable === true) {
          const docRef = doc(db, MEMBERS_COLLECTION, member.id);
          await runWithDirectTimeout(() => setDoc(docRef, sanitized), 4500, 'write');
          clearQueuedOpsForMemberIds([member.id]).catch(() => {});
          void bumpRemoteDataRevision('save_member');
          return true;
        }
        await writeViaServerRelay('save_member', sanitized);
        clearQueuedOpsForMemberIds([member.id]).catch(() => {});
        return true;
      } catch (fastErr: any) {
        isFirestoreQuotaError(fastErr, 'write');
        if (fastErr?.nonRetryable) {
          console.error('Non-retryable saveMember error:', fastErr);
          return false;
        }
      }
    }

    // Optimistic local cache write only when direct Firestore isn't disabled
    if (!dedicatedHostMysqlActive && directFirestoreReachable === true) {
      try {
        const docRef = doc(db, MEMBERS_COLLECTION, member.id);
        setDoc(docRef, sanitized).catch((err) => {
          console.warn('Optimistic local setDoc warning:', err);
        });
      } catch (cacheErr) {
        console.warn('Optimistic local write error:', cacheErr);
      }
    }

    await enqueueSyncOp({
      type: 'save_member',
      payload: sanitized,
      priority: 8, // High priority for individual member card updates
      description: `ذخیره عضو: ${member.firstName || ''} ${member.lastName || ''}`.trim() || `عضو ${member.id}`,
    });
    return true;
  } catch (error) {
    console.error('Firestore saveMember queue error:', error);
    return false;
  }
}

/**
 * Delete a single member from Firestore / MySQL (fast-path when online, IndexedDB queue fallback)
 */
export async function deleteMemberFromFirestore(memberId: string): Promise<boolean> {
  if (!memberId) return false;
  try {
    if (typeof navigator !== 'undefined' && navigator.onLine && !isProcessingQueue && (dedicatedHostMysqlActive || !isWriteQuotaCooldownActive())) {
      try {
        if (!dedicatedHostMysqlActive && directFirestoreReachable === true) {
          const docRef = doc(db, MEMBERS_COLLECTION, memberId);
          await runWithDirectTimeout(() => deleteDoc(docRef), 4500, 'write');
          clearQueuedOpsForMemberIds([memberId]).catch(() => {});
          void bumpRemoteDataRevision('delete_member');
          return true;
        }
        await writeViaServerRelay('delete_member', memberId);
        clearQueuedOpsForMemberIds([memberId]).catch(() => {});
        return true;
      } catch (fastErr: any) {
        isFirestoreQuotaError(fastErr, 'write');
        if (fastErr?.nonRetryable) return false;
      }
    }

    // Optimistic local cache delete only when direct Firestore isn't disabled
    if (!dedicatedHostMysqlActive && directFirestoreReachable === true) {
      try {
        const docRef = doc(db, MEMBERS_COLLECTION, memberId);
        deleteDoc(docRef).catch((err) => {
          console.warn('Optimistic local deleteDoc warning:', err);
        });
      } catch (cacheErr) {
        console.warn('Optimistic local delete error:', cacheErr);
      }
    }

    await enqueueSyncOp({
      type: 'delete_member',
      payload: memberId,
      priority: 9, // Higher priority than edits so deletions take effect first
      description: `حذف عضو با شناسه ${memberId}`,
    });
    return true;
  } catch (error) {
    console.error('Firestore deleteMember queue error:', error);
    return false;
  }
}

/**
 * Seed or replace all members in Firestore (enqueued via IndexedDB Queue)
 */
export async function saveAllMembersToFirestore(
  rawMembers: Record<string, FamilyMember> | FamilyMember[] | any,
  clearExisting = false
): Promise<boolean> {
  const members = normalizeFamilyMembers(rawMembers);
  try {
    await enqueueSyncOp({
      type: 'save_all_members',
      payload: { members, clearExisting },
      priority: 2, // Bulk operations have lower priority to prevent blocking interactive single writes
      description: `ذخیره دسته‌جمعی ${Object.keys(members).length} عضو در شجره‌نامه`,
    });
    return true;
  } catch (error) {
    console.error('Firestore saveAllMembers queue error:', error);
    try {
      if (clearExisting) {
        const colRef = collection(db, MEMBERS_COLLECTION);
        const snapshot = await getDocs(colRef);
        const batch = writeBatch(db);
        snapshot.forEach((docSnap) => {
          batch.delete(docSnap.ref);
        });
        await batch.commit();
      }

      const entries = Object.entries(members);
      if (entries.length === 0) return true;

      for (let i = 0; i < entries.length; i += 400) {
        const chunk = entries.slice(i, i + 400);
        const batch = writeBatch(db);
        chunk.forEach(([id, member]) => {
          const docRef = doc(db, MEMBERS_COLLECTION, id);
          batch.set(docRef, deepSanitize(member));
        });
        await batch.commit();
      }
      return true;
    } catch (err2) {
      console.error('Direct fallback saveAllMembers error:', err2);
      return false;
    }
  }
}

/**
 * Force manual push/sync of all members to Cloud Firestore database
 */
export async function forceSyncToCloud(
  members: Record<string, FamilyMember>
): Promise<{ success: boolean; count: number; message: string }> {
  try {
    const success = await saveAllMembersToFirestore(members, false);
    const count = Object.keys(members).length;
    // Trigger immediate queue processing
    await forceProcessSyncQueue();
    if (success) {
      return {
        success: true,
        count,
        message: `تعداد ${count} عضو در صف همگام‌سازی ابری قرار گرفت و به سرور ارسال گردید.`,
      };
    } else {
      return {
        success: false,
        count: 0,
        message: 'خطا در برقراری ارتباط با دیتابیس ابری.',
      };
    }
  } catch (e: any) {
    return {
      success: false,
      count: 0,
      message: e?.message || 'خطا در همگام‌سازی با فضای ابری.',
    };
  }
}

// ==========================================
// User Change Proposals & Approval Workflow
// ==========================================
export const PROPOSALS_COLLECTION = 'change_proposals';
export const SETTINGS_COLLECTION = 'app_settings';
export const SETTINGS_DOC_ID = 'global';

export interface GlobalSettings {
  bgPattern?: string;
  theme?: string;
  appFont?: PersianFont;
  themeMode?: ThemeMode;
  nightStartHour?: number;
  nightEndHour?: number;
  liteMode?: boolean;
  branchColorConfig?: BranchColorConfig;
  hiddenMemberIds?: string[];
  connectorStyle?: 'straight' | 'bezier' | 'rounded';
  showGrid?: boolean;
  genderBorders?: boolean;
  cardScale?: 'compact' | 'standard' | 'spacious';
  treeOrientation?: 'vertical' | 'horizontal';
  nodeHorizontalSpacing?: number;
  nodeVerticalSpacing?: number;
  animatedFlow?: boolean;
  nodeIcon?: string;
  defaultRootMemberId?: string;
  defaultInitialZoom?: number; // e.g. 0.7 for 70%
  instantSyncMode?: boolean; // When true: auto-approve/publish changes directly to Cloud for ultra-fast sync
  adminWhatsApp?: string; // Admin phone/WhatsApp number for instant 1-click notification
  webhookNotificationUrl?: string; // Webhook URL for instant push notification (Telegram/Discord/Zapier/etc)
  telegramBotToken?: string; // Telegram Bot Token for direct notifications
  telegramChatId?: string; // Telegram Chat ID
  privacyShieldEnabled?: boolean; // When true: masks phone and private contacts of living members for guests
  visualAtmosphere?: 'standard' | 'luxury-gold' | 'emerald-palace' | 'modern-clean';
  glowConnectors?: boolean; // Subtle glow on connecting lines
  cardDisplayConfig?: Partial<TreeCardDisplayConfig>; // تنظیمات سفارشی‌سازی نمایش اجزای کارت کوچک شجره‌نامه
  memberDetailDisplayConfig?: Partial<MemberDetailDisplayConfig>; // تنظیمات سفارشی‌سازی نمایش اجزای بوم و پنجره مشخصات شخصی فرد
  featuresVisibility?: Partial<FeaturesVisibilityConfig>; // تنظیمات نمایش و عدم‌نمایش امکانات سامانه
  twaPackageName?: string; // Android TWA Package Name (e.g., app.sediqi.familytree)
  twaSha256Fingerprints?: string; // Android keystore SHA-256 fingerprints for /.well-known/assetlinks.json
  settingsRevision?: string;
  updatedAt?: string;
}

export interface ChangeProposal {
  id: string;
  type: 'add' | 'edit' | 'delete' | 'bulk' | 'settings';
  memberId?: string;
  memberName?: string;
  previousData?: FamilyMember | Record<string, any> | null;
  proposedData?: FamilyMember | Record<string, any> | null;
  batchUpdates?: Record<string, FamilyMember>;
  authorName?: string;
  authorMemberId?: string;
  authorRelation?: string;
  authorPhone?: string;
  timestamp: string;
  status: 'pending' | 'approved' | 'rejected';
  clientNote?: string;
  priority?: 'normal' | 'urgent';
  approvedAt?: string;
  approvedBy?: string;
}

/**
 * Subscribe to real-time global settings from Firestore (plus Server Relay fallback)
 */
export function subscribeToSettings(
  onUpdate: (settings: GlobalSettings) => void,
  onError?: (error: Error) => void
) {
  let deliveredSettings = false;
  const deliverLocalSettingsFallback = () => {
    if (deliveredSettings) return;
    deliveredSettings = true;
    onUpdate({});
  };

  const unsubRelay = subscribeRelaySnapshots((snapshot) => {
    if (snapshot.settings) {
      deliveredSettings = true;
      lastKnownGlobalSettings = { ...(lastKnownGlobalSettings || {}), ...snapshot.settings };
      onUpdate(snapshot.settings);
    }
  });

  const unsubQuota = subscribeToQuotaStatus((exceeded) => {
    if (exceeded) {
      deliverLocalSettingsFallback();
    }
  });

  const fallbackTimer = setTimeout(() => {
    if (!deliveredSettings && (quotaExceededState || directFirestoreReachable === false)) {
      deliverLocalSettingsFallback();
    }
  }, 3000);

  const docRef = doc(db, SETTINGS_COLLECTION, SETTINGS_DOC_ID);
  const unsubFs = attachDirectListener(() =>
    onSnapshot(
      docRef,
      (docSnap) => {
        deliveredSettings = true;
        if (!docSnap.metadata.fromCache) {
          directFirestoreReachable = true;
          setServerRelayActive(false);
        }
        if (docSnap.exists()) {
          const nextSettings = docSnap.data() as GlobalSettings;
          lastKnownGlobalSettings = { ...(lastKnownGlobalSettings || {}), ...nextSettings };
          onUpdate(nextSettings);
        }
      },
      (error) => {
        if (isFirestoreQuotaError(error)) {
          console.info('[Firestore] Settings subscription quota reached; seamlessly using local settings cache.');
          deliverLocalSettingsFallback();
          return;
        }
        console.warn('Firestore settings subscription notice (switching to Server Relay):', error?.message || error);
        switchToServerRelayMode();
        if (onError) onError(error);
      }
    )
  );

  return () => {
    clearTimeout(fallbackTimer);
    unsubQuota();
    unsubRelay();
    unsubFs();
  };
}

/**
 * Save global settings to Firestore (with Server Relay & Queue Manager fallback)
 */
export async function saveSettingsToFirestore(settings: GlobalSettings): Promise<boolean> {
  lastKnownGlobalSettings = { ...(lastKnownGlobalSettings || {}), ...settings };
  const data = deepSanitize({
    ...settings,
    updatedAt: new Date().toISOString(),
  });
  try {
    const docRef = doc(db, SETTINGS_COLLECTION, SETTINGS_DOC_ID);
    await runWithDirectTimeout(() => setDoc(docRef, data, { merge: true }), 6000);
    void bumpRemoteDataRevision('save_settings');
    return true;
  } catch (error) {
    if (!isFirestoreQuotaError(error)) {
      console.warn('saveSettingsToFirestore direct notice, trying Server Relay:', error);
    }
    try {
      await writeViaServerRelay('save_settings', data);
      return true;
    } catch (relayErr) {
      console.warn('saveSettingsToFirestore relay notice, enqueuing:', relayErr);
      try {
        await enqueueSyncOp({
          type: 'save_settings',
          payload: deepSanitize(settings),
          priority: 10,
          description: 'ذخیره تنظیمات سراسری نرم‌افزار',
        });
        return true;
      } catch (e) {
        return false;
      }
    }
  }
}

/**
 * Subscribe to real-time pending change proposals and historical audit log from Firestore (plus Server Relay)
 */
function stripHeavyMediaFromSnapshotPreview(obj: any): any {
  if (!obj || typeof obj !== 'object') return obj;
  const copy: any = { ...obj };
  for (const key of ['avatar', 'photoUrl', 'gravePhoto']) {
    if (typeof copy[key] === 'string' && copy[key].startsWith('data:') && copy[key].length > 4000) {
      copy[key] = '[media-preview-omitted]';
    }
  }
  if (Array.isArray(copy.documents)) {
    copy.documents = copy.documents.map((d: any) => ({
      ...d,
      url: typeof d?.url === 'string' && d.url.startsWith('data:') && d.url.length > 4000 ? '[media-preview-omitted]' : d?.url,
    }));
  }
  if (Array.isArray(copy.audioMemories)) {
    copy.audioMemories = copy.audioMemories.map((a: any) => ({
      ...a,
      url: typeof a?.url === 'string' && a.url.startsWith('data:') && a.url.length > 4000 ? '[media-preview-omitted]' : a?.url,
    }));
  }
  if (Array.isArray(copy.videoMemories)) {
    copy.videoMemories = copy.videoMemories.map((v: any) => ({
      ...v,
      url: typeof v?.url === 'string' && v.url.startsWith('data:') && v.url.length > 4000 ? '[media-preview-omitted]' : v?.url,
      posterUrl: typeof v?.posterUrl === 'string' && v.posterUrl.startsWith('data:') && v.posterUrl.length > 5000 ? '[media-preview-omitted]' : v?.posterUrl,
    }));
  }
  return copy;
}

function estimateJsonByteSize(val: any): number {
  try {
    const json = JSON.stringify(val);
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(json).length;
    }
    return json.length * 2;
  } catch {
    return 0;
  }
}

const offlineQueuedProposalIds = new Set<string>();
const proposalsCacheById = new Map<string, ChangeProposal>();

export function isProposalQueuedOffline(proposalId: string | null | undefined): boolean {
  return Boolean(proposalId && offlineQueuedProposalIds.has(proposalId));
}

export function compactProposalForFirestore<T extends ChangeProposal>(proposal: T): T {
  const originalPrev = proposal.previousData && typeof proposal.previousData === 'object' ? (proposal.previousData as Record<string, any>) : null;
  const copy: any = { ...proposal };
  // previousData is only used for UI diffs (ManagementView also falls back to live member record), so heavy inline data: blobs don't need duplication
  if (copy.previousData && typeof copy.previousData === 'object') {
    copy.previousData = stripHeavyMediaFromSnapshotPreview(copy.previousData);
  }
  // batchUpdates in App.tsx includes the primary member alongside relatives; remove duplicate primary entry since proposedData carries it
  if (copy.batchUpdates && typeof copy.batchUpdates === 'object') {
    const primaryId = copy.proposedData?.id || copy.memberId;
    const dedupedBatch: Record<string, any> = {};
    for (const [k, v] of Object.entries(copy.batchUpdates)) {
      const mId = (v as any)?.id || k;
      if (primaryId && mId === primaryId && copy.proposedData && (copy.type === 'add' || copy.type === 'edit')) {
        continue;
      }
      dedupedBatch[k] = v;
    }
    copy.batchUpdates = Object.keys(dedupedBatch).length > 0 ? dedupedBatch : undefined;
  }
  // If proposedData still approaches Firestore's 1 MiB limit, omit UNCHANGED heavy media arrays/blobs and mark _omittedMediaFields so approval preserves them losslessly
  if (copy.proposedData && typeof copy.proposedData === 'object' && originalPrev && estimateJsonByteSize(copy) > 740_000) {
    const pObj: any = { ...copy.proposedData };
    const omitted: string[] = Array.isArray(pObj._omittedMediaFields) ? [...pObj._omittedMediaFields] : [];
    const mediaFields = ['audioMemories', 'videoMemories', 'gravePhoto', 'documents', 'avatar'] as const;
    for (const field of mediaFields) {
      if (pObj[field] === undefined || originalPrev[field] === undefined) continue;
      if (estimateJsonByteSize(pObj[field]) < 8000) continue;
      try {
        if (JSON.stringify(pObj[field]) === JSON.stringify(originalPrev[field])) {
          delete pObj[field];
          if (!omitted.includes(field)) omitted.push(field);
        }
      } catch {}
    }
    if (omitted.length > 0) {
      pObj._omittedMediaFields = omitted;
      copy.proposedData = pObj;
    }
  }
  return copy as T;
}

async function getLocalQueuedProposals(): Promise<ChangeProposal[]> {
  try {
    const ops = await getQueuedOperations();
    const list: ChangeProposal[] = [];
    for (const op of ops) {
      if (op.type === 'submit_proposal' && op.payload && op.payload.id) {
        list.push({ ...(op.payload as ChangeProposal), status: op.payload.status || 'pending' });
      }
    }
    return list;
  } catch {
    return [];
  }
}

function broadcastProposalsList(items: ChangeProposal[], replaceMode: 'all' | 'pendingOnly' | 'upsert' = 'all') {
  if (replaceMode === 'upsert') {
    for (const item of items) {
      if (item && item.id) proposalsCacheById.set(item.id, item);
    }
  } else if (replaceMode === 'pendingOnly') {
    const freshPendingIds = new Set(items.filter((i) => i?.id && i.status === 'pending').map((i) => i.id));
    for (const [existingId, existingItem] of Array.from(proposalsCacheById.entries())) {
      if (existingItem.status === 'pending' && !freshPendingIds.has(existingId)) {
        proposalsCacheById.delete(existingId);
      }
    }
    for (const item of items) {
      if (item && item.id) proposalsCacheById.set(item.id, item);
    }
  } else {
    proposalsCacheById.clear();
    for (const item of items) {
      if (item && item.id) proposalsCacheById.set(item.id, item);
    }
  }
  const mergedSnapshot = Array.from(proposalsCacheById.values());
  activeProposalsListeners.forEach((fn) => {
    try {
      fn(mergedSnapshot);
    } catch (e) {
      console.warn('[Firestore] Proposals listener error:', e);
    }
  });
}

export async function refreshProposalsNow(force = true, onlyPending = false): Promise<ChangeProposal[] | null> {
  if (typeof window === 'undefined') return null;
  if (!force && isReadQuotaCooldownActive()) return null;

  let fetched: ChangeProposal[] | null = null;
  let fetchedMode: 'all' | 'pendingOnly' = onlyPending ? 'pendingOnly' : 'all';

  if (directFirestoreReachable !== false && navigator.onLine) {
    try {
      const colRef = collection(db, PROPOSALS_COLLECTION);
      if (onlyPending) {
        const pendingSnap = await runWithDirectTimeout(
          () => getDocs(query(colRef, where('status', '==', 'pending'))),
          7500
        );
        const list: ChangeProposal[] = [];
        pendingSnap.forEach((docSnap) => {
          const data = docSnap.data() as ChangeProposal;
          if (data) list.push({ ...data, id: docSnap.id });
        });
        fetched = list;
        fetchedMode = 'pendingOnly';
      } else {
        const [pendingRes, recentRes] = await Promise.allSettled([
          runWithDirectTimeout(() => getDocs(query(colRef, where('status', '==', 'pending'))), 7500),
          runWithDirectTimeout(() => getDocs(query(colRef, orderBy('timestamp', 'desc'), limit(100))), 7500),
        ]);
        if (pendingRes.status === 'fulfilled' || recentRes.status === 'fulfilled') {
          const map = new Map<string, ChangeProposal>();
          if (pendingRes.status === 'fulfilled') {
            pendingRes.value.forEach((docSnap) => {
              const data = docSnap.data() as ChangeProposal;
              if (data) map.set(docSnap.id, { ...data, id: docSnap.id });
            });
          }
          if (recentRes.status === 'fulfilled') {
            recentRes.value.forEach((docSnap) => {
              const data = docSnap.data() as ChangeProposal;
              if (data && !map.has(docSnap.id)) map.set(docSnap.id, { ...data, id: docSnap.id });
            });
          }
          fetched = Array.from(map.values());
          fetchedMode = pendingRes.status === 'fulfilled' && recentRes.status !== 'fulfilled' ? 'pendingOnly' : 'all';
        }
      }
    } catch {
      // Fallback to Server Relay
    }
  }

  if (!fetched) {
    fetched = await fetchProposalsOnlyViaRelay(force, onlyPending);
    fetchedMode = onlyPending ? 'pendingOnly' : 'all';
  }

  const queuedLocal = await getLocalQueuedProposals();
  if (fetched) {
    const mergedMap = new Map<string, ChangeProposal>();
    for (const item of fetched) {
      if (item && item.id) mergedMap.set(item.id, item);
    }
    for (const qItem of queuedLocal) {
      if (qItem && qItem.id && !mergedMap.has(qItem.id)) {
        mergedMap.set(qItem.id, qItem);
      }
    }
    const merged = Array.from(mergedMap.values());
    broadcastProposalsList(merged, fetchedMode);
    return Array.from(proposalsCacheById.values());
  }

  return null;
}

/**
 * Subscribe to real-time pending change proposals and historical audit log from Firestore (plus Server Relay)
 */
export function subscribeToProposals(
  onUpdate: (pending: ChangeProposal[], history: ChangeProposal[]) => void,
  onError?: (error: Error) => void
) {
  let hasDeliveredAny = false;
  let latestCloudItems: ChangeProposal[] = [];

  const deliverLocalProposalsFallback = async () => {
    if (hasDeliveredAny) return;
    hasDeliveredAny = true;
    try {
      const queuedLocal = await getLocalQueuedProposals();
      const saved = localStorage.getItem('shajareh_audit_log');
      const history = saved ? JSON.parse(saved) : [];
      onUpdate(queuedLocal, Array.isArray(history) ? history : []);
    } catch {
      onUpdate([], []);
    }
  };

  const processList = async (items: ChangeProposal[]) => {
    hasDeliveredAny = true;
    latestCloudItems = items;
    const queuedLocal = await getLocalQueuedProposals();
    const mergedMap = new Map<string, ChangeProposal>();
    for (const item of items) {
      if (item && item.id) mergedMap.set(item.id, item);
    }
    for (const qItem of queuedLocal) {
      if (qItem && qItem.id && !mergedMap.has(qItem.id)) {
        mergedMap.set(qItem.id, qItem);
      }
    }

    const pendingList: ChangeProposal[] = [];
    const historyList: ChangeProposal[] = [];
    for (const item of mergedMap.values()) {
      if (!item || !item.id) continue;
      if (item.status === 'pending') {
        pendingList.push(item);
      } else {
        historyList.push(item);
      }
    }
    pendingList.sort((a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime());
    historyList.sort((a, b) => new Date(b.approvedAt || b.timestamp || 0).getTime() - new Date(a.approvedAt || a.timestamp || 0).getTime());
    onUpdate(pendingList, historyList);
  };

  const directBroadcastListener = (items: ChangeProposal[]) => {
    void processList(items);
  };
  activeProposalsListeners.add(directBroadcastListener);

  const unsubRelay = subscribeRelaySnapshots((snapshot) => {
    if (Array.isArray(snapshot.proposals)) {
      broadcastProposalsList(snapshot.proposals, 'all');
    }
  });

  const unsubQuota = subscribeToQuotaStatus((exceeded) => {
    if (exceeded) {
      void deliverLocalProposalsFallback();
    }
  });

  // Immediate fast pending fetch first (<1s), followed cleanly by bounded history
  void refreshProposalsNow(true, true).then((items) => {
    if (!items && !hasDeliveredAny) {
      void deliverLocalProposalsFallback();
    }
    void refreshProposalsNow(true, false);
  });

  const colRef = collection(db, PROPOSALS_COLLECTION);
  const pendingDocsMap = new Map<string, ChangeProposal>();
  const recentDocsMap = new Map<string, ChangeProposal>();
  const emitMergedDirectSnapshots = (fromCacheOnly: boolean) => {
    const combined = new Map<string, ChangeProposal>();
    pendingDocsMap.forEach((v, k) => combined.set(k, v));
    recentDocsMap.forEach((v, k) => {
      if (!combined.has(k)) combined.set(k, v);
    });
    const list = Array.from(combined.values());
    if (fromCacheOnly && list.length === 0 && latestCloudItems.length > 0) {
      return;
    }
    broadcastProposalsList(list, 'all');
  };

  const unsubFsPending = attachDirectListener(() =>
    onSnapshot(
      query(colRef, where('status', '==', 'pending')),
      (snapshot) => {
        if (!snapshot.metadata.fromCache) {
          directFirestoreReachable = true;
          setServerRelayActive(false);
        }
        pendingDocsMap.clear();
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as ChangeProposal;
          if (data) pendingDocsMap.set(docSnap.id, { ...data, id: docSnap.id });
        });
        emitMergedDirectSnapshots(snapshot.metadata.fromCache);
      },
      (error) => {
        if (isFirestoreQuotaError(error)) {
          void deliverLocalProposalsFallback();
          return;
        }
        console.warn('Firestore pending proposals subscription notice:', error?.message || error);
        switchToServerRelayMode();
        void refreshProposalsNow(true, true);
        if (onError) onError(error);
      }
    )
  );

  const unsubFsRecent = attachDirectListener(() =>
    onSnapshot(
      query(colRef, orderBy('timestamp', 'desc'), limit(80)),
      (snapshot) => {
        recentDocsMap.clear();
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as ChangeProposal;
          if (data) recentDocsMap.set(docSnap.id, { ...data, id: docSnap.id });
        });
        emitMergedDirectSnapshots(snapshot.metadata.fromCache);
      },
      () => {
        // Pending listener remains primary; silent fallback here
      }
    )
  );

  // Poll pending requests every 15s while admin session is subscribed and not streaming via live WebChannel
  const pollInterval = setInterval(() => {
    if (
      typeof document !== 'undefined' &&
      document.visibilityState === 'visible' &&
      typeof navigator !== 'undefined' &&
      navigator.onLine &&
      !isReadQuotaCooldownActive() &&
      directFirestoreReachable !== true
    ) {
      void refreshProposalsNow(true, true);
    }
  }, 15_000);

  const onAdminWindowActive = () => {
    if (
      typeof document !== 'undefined' &&
      document.visibilityState === 'visible' &&
      typeof navigator !== 'undefined' &&
      navigator.onLine
    ) {
      void refreshProposalsNow(true, true);
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('focus', onAdminWindowActive);
    window.addEventListener('visibilitychange', onAdminWindowActive);
  }

  return () => {
    clearInterval(pollInterval);
    if (typeof window !== 'undefined') {
      window.removeEventListener('focus', onAdminWindowActive);
      window.removeEventListener('visibilitychange', onAdminWindowActive);
    }
    activeProposalsListeners.delete(directBroadcastListener);
    unsubQuota();
    unsubRelay();
    unsubFsPending();
    unsubFsRecent();
  };
}

/**
 * Record a direct audit log entry in Firestore (prioritized via IndexedDB Queue)
 */
export async function recordAuditLog(
  log: Omit<ChangeProposal, 'id'>
): Promise<string | null> {
  const id = `audit_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const stripHeavyMedia = (obj: any): any => {
    if (!obj || typeof obj !== 'object') return obj;
    const copy: any = { ...obj };
    for (const key of ['avatar', 'photoUrl', 'gravePhoto']) {
      if (typeof copy[key] === 'string' && copy[key].startsWith('data:') && copy[key].length > 2000) {
        copy[key] = '[media-omitted-in-audit]';
      }
    }
    if (Array.isArray(copy.documents)) {
      copy.documents = copy.documents.map((d: any) => ({ ...d, url: typeof d?.url === 'string' && d.url.startsWith('data:') ? '[omitted]' : d?.url }));
    }
    if (Array.isArray(copy.audioMemories)) {
      copy.audioMemories = copy.audioMemories.map((a: any) => ({ ...a, url: typeof a?.url === 'string' && a.url.startsWith('data:') ? '[omitted]' : a?.url }));
    }
    if (Array.isArray(copy.videoMemories)) {
      copy.videoMemories = copy.videoMemories.map((v: any) => ({
        ...v,
        url: typeof v?.url === 'string' && v.url.startsWith('data:') ? '[omitted]' : v?.url,
        posterUrl: typeof v?.posterUrl === 'string' && v.posterUrl.startsWith('data:') && v.posterUrl.length > 5000 ? '[omitted]' : v?.posterUrl,
      }));
    }
    return copy;
  };
  const sanitizedLog = {
    ...log,
    previousData: stripHeavyMedia(log.previousData),
    proposedData: stripHeavyMedia(log.proposedData),
    batchUpdates: undefined, // Avoid duplicating bulk member graphs inside audit docs (prevents >1MB Firestore limit)
  };
  const entry: ChangeProposal = {
    ...sanitizedLog,
    id,
    status: log.status || 'approved',
    approvedAt: log.approvedAt || new Date().toISOString(),
    approvedBy: log.approvedBy || 'مدیر سامانه (مستقیم)',
  };

  const cleanEntry = deepSanitize(entry);

  if (typeof navigator !== 'undefined' && navigator.onLine) {
    if (!dedicatedHostMysqlActive && isWriteQuotaCooldownActive()) {
      return id;
    }
    try {
      if (!dedicatedHostMysqlActive && directFirestoreReachable === true) {
        const docRef = doc(db, PROPOSALS_COLLECTION, id);
        await runWithDirectTimeout(() => setDoc(docRef, cleanEntry), 4500, 'write');
        return id;
      }
      await writeViaServerRelay('record_audit_log', cleanEntry);
      return id;
    } catch (err: any) {
      if (isFirestoreQuotaError(err, 'write') || err?.nonRetryable) {
        return id;
      }
    }
  }

  try {
    await enqueueSyncOp({
      type: 'record_audit_log',
      payload: cleanEntry,
      priority: 3,
      maxAttempts: 2,
      description: `ثبت تاریخچه تغییرات: ${entry.type || 'ویرایش'}`,
    });
    return id;
  } catch (err) {
    console.error('recordAuditLog queue error:', err);
    return null;
  }
}

/**
 * Submit a proposed change from a guest/user immediately via Direct Firestore or Multi-Tier Server Relay,
 * falling back to IndexedDB Sync Queue only when genuinely offline/transiently unreachable.
 */
export async function submitProposal(proposal: Omit<ChangeProposal, 'id'>): Promise<string | null> {
  const id = `prop_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const cleanProposal: ChangeProposal = deepSanitize(
    compactProposalForFirestore({
      ...proposal,
      id,
      status: proposal.status || 'pending',
      timestamp: proposal.timestamp || new Date().toISOString(),
    })
  );

  // Guard against Firestore's 1 MiB document size limit so oversized base64 media never fails silently
  const payloadBytes = estimateJsonByteSize(cleanProposal);
  if (payloadBytes > 920_000) {
    const err: any = new Error(
      'حجم تصویر یا فایل‌های پیوست‌شده بیش از حد مجاز است؛ لطفاً فایل کم‌حجم‌تری انتخاب فرمایید.'
    );
    err.nonRetryable = true;
    throw err;
  }

  let directErr: any = null;
  if (!isWriteQuotaCooldownActive() && directFirestoreReachable !== false && (typeof navigator === 'undefined' || navigator.onLine)) {
    try {
      const docRef = doc(db, PROPOSALS_COLLECTION, id);
      await runWithDirectTimeout(() => setDoc(docRef, cleanProposal), 7000, 'write');
      offlineQueuedProposalIds.delete(id);
      if (activeProposalsListeners.size > 0) {
        broadcastProposalsList([cleanProposal], 'upsert');
        void refreshProposalsNow(true, true);
      }
      return id;
    } catch (err: any) {
      directErr = err;
      if (!isFirestoreQuotaError(err, 'write')) {
        const msg = String(err?.message || '').toLowerCase();
        if (err?.code === 'invalid-argument' || msg.includes('maximum allowed size')) {
          err.nonRetryable = true;
          throw err;
        }
      }
    }
  }

  // Fallback immediately to Server Relay (Node /api/cloud/write -> PHP relay -> CloudRun -> Direct REST)
  if (!isWriteQuotaCooldownActive() && (typeof navigator === 'undefined' || navigator.onLine)) {
    try {
      await writeViaServerRelay('submit_proposal', cleanProposal);
      offlineQueuedProposalIds.delete(id);
      if (activeProposalsListeners.size > 0) {
        broadcastProposalsList([cleanProposal], 'upsert');
        void refreshProposalsNow(true, true);
      }
      return id;
    } catch (relayErr: any) {
      if (relayErr?.nonRetryable) {
        throw relayErr;
      }
      console.warn('submitProposal relay notice, falling back to offline queue:', relayErr || directErr);
    }
  }

  // Offline or transient cloud outage: persist into IndexedDB queue AND flag so callers warn user honestly
  try {
    await enqueueSyncOp({
      type: 'submit_proposal',
      payload: cleanProposal,
      priority: 7,
      description: `ثبت درخواست تغییر جدید از طرف ${proposal.authorName || 'کاربر'}`,
    });
    offlineQueuedProposalIds.add(id);
    if (activeProposalsListeners.size > 0) {
      broadcastProposalsList([cleanProposal], 'upsert');
    }
    return id;
  } catch (queueErr) {
    console.error('submitProposal queue fallback error:', queueErr);
    throw directErr || queueErr;
  }
}

async function restoreOmittedMediaDirect(memberData: Record<string, any>): Promise<FamilyMember> {
  const omitted: string[] = Array.isArray(memberData?._omittedMediaFields)
    ? memberData._omittedMediaFields.map(String)
    : [];
  const cleaned: any = { ...memberData };
  delete cleaned._omittedMediaFields;
  if (omitted.length > 0 && cleaned.id) {
    try {
      const snap = await getDoc(doc(db, MEMBERS_COLLECTION, String(cleaned.id)));
      const live = snap.exists() ? (snap.data() as Record<string, any>) : null;
      if (live) {
        for (const f of omitted) {
          if (cleaned[f] === undefined && live[f] !== undefined) cleaned[f] = live[f];
        }
      }
    } catch {}
  }
  return cleaned as FamilyMember;
}

/**
 * Approve a proposed change (Admin action, with Server Relay fallback)
 */
export async function approveProposal(proposal: ChangeProposal): Promise<boolean> {
  try {
    await runWithDirectTimeout(async () => {
      if (proposal.type === 'add' || proposal.type === 'edit') {
        const toSave: FamilyMember[] = [];
        if (proposal.proposedData && (proposal.proposedData as FamilyMember).id) {
          toSave.push(await restoreOmittedMediaDirect(proposal.proposedData as Record<string, any>));
        }
        if (proposal.batchUpdates) {
          for (const mData of Object.values(proposal.batchUpdates)) {
            if (mData && mData.id) {
              toSave.push(await restoreOmittedMediaDirect(mData as Record<string, any>));
            }
          }
        }
        if (toSave.length > 0) {
          await saveMembersBatchDirect(toSave);
        }
      } else if (proposal.type === 'delete') {
        if (proposal.memberId) {
          await deleteMemberFromFirestoreDirect(proposal.memberId);
        }
      } else if (proposal.type === 'bulk') {
        if (proposal.proposedData) {
          await saveAllMembersToFirestore(proposal.proposedData as Record<string, FamilyMember>, false);
        }
      } else if (proposal.type === 'settings') {
        if (proposal.proposedData) {
          await saveSettingsToFirestore(proposal.proposedData as GlobalSettings);
        }
      }

      const docRef = doc(db, PROPOSALS_COLLECTION, proposal.id);
      await setDoc(
        docRef,
        {
          status: 'approved',
          approvedAt: new Date().toISOString(),
          approvedBy: proposal.approvedBy || 'مدیر سامانه (تأیید شده)',
        },
        { merge: true }
      );
    }, 8000, 'write');
    proposalsCacheById.set(proposal.id, {
      ...proposal,
      status: 'approved',
      approvedAt: new Date().toISOString(),
      approvedBy: proposal.approvedBy || 'مدیر سامانه (تأیید شده)',
    });
    void bumpRemoteDataRevision('approve_proposal');
    return true;
  } catch (error) {
    console.warn('approveProposal direct notice, trying Server Relay:', error);
    try {
      await writeViaServerRelay('approve_proposal', { proposal });
      proposalsCacheById.set(proposal.id, {
        ...proposal,
        status: 'approved',
        approvedAt: new Date().toISOString(),
        approvedBy: proposal.approvedBy || 'مدیر سامانه (تأیید شده)',
      });
      return true;
    } catch (relayErr) {
      console.error('approveProposal relay fallback error:', relayErr);
      return false;
    }
  }
}

/**
 * Reject a proposed change (Admin action, with Server Relay fallback)
 */
export async function rejectProposal(proposalId: string): Promise<boolean> {
  const rejectedMeta = {
    status: 'rejected' as const,
    approvedAt: new Date().toISOString(),
    approvedBy: 'مدیر سامانه (رد درخواست)',
  };
  const applyLocalReject = () => {
    const existing = proposalsCacheById.get(proposalId);
    if (existing) {
      proposalsCacheById.set(proposalId, { ...existing, ...rejectedMeta });
    }
  };
  try {
    const docRef = doc(db, PROPOSALS_COLLECTION, proposalId);
    await runWithDirectTimeout(
      () => setDoc(docRef, rejectedMeta, { merge: true }),
      6000,
      'write'
    );
    applyLocalReject();
    return true;
  } catch (error) {
    console.warn('rejectProposal direct notice, trying Server Relay:', error);
    try {
      await writeViaServerRelay('reject_proposal', { proposalId });
      applyLocalReject();
      return true;
    } catch (relayErr) {
      console.error('rejectProposal relay fallback error:', relayErr);
      return false;
    }
  }
}

/**
 * Approve all pending proposed changes at once (Admin batch action - ultra fast parallel execution)
 */
export async function approveAllProposals(proposals: ChangeProposal[]): Promise<{ success: boolean; approvedCount: number; message: string }> {
  if (!proposals || proposals.length === 0) {
    return { success: true, approvedCount: 0, message: 'هیچ درخواست در انتظاری برای انتشار وجود ندارد.' };
  }

  try {
    const results = await Promise.allSettled(proposals.map((p) => approveProposal(p)));
    const count = results.filter((r) => r.status === 'fulfilled' && r.value === true).length;
    return {
      success: true,
      approvedCount: count,
      message: `تعداد ${count} درخواست تغییر با سرعت فوق‌العاده بالا تأیید و در شجره‌نامه ابری منتشر گردید.`,
    };
  } catch (error: any) {
    console.error('approveAllProposals error:', error);
    return {
      success: false,
      approvedCount: 0,
      message: 'خطا در انتشار دسته‌جمعی درخواست‌ها.',
    };
  }
}

/**
 * One-click publish function for Admin:
 * 1. Approves all pending proposals
 * 2. Syncs all current family members to Cloud Firestore
 */
export async function oneClickPublishAll(
  members: Record<string, FamilyMember>,
  pendingProposals: ChangeProposal[]
): Promise<{ success: boolean; count: number; proposalsApproved: number; message: string }> {
  try {
    let approvedProposalsCount = 0;
    // 1. Process all pending proposals if any
    if (pendingProposals && pendingProposals.length > 0) {
      const propRes = await approveAllProposals(pendingProposals);
      approvedProposalsCount = propRes.approvedCount;
    }

    // 2. Save all members to Firestore to ensure complete Cloud synchronization
    const membersSaved = await saveAllMembersToFirestore(members, false);

    if (membersSaved) {
      const totalMembers = Object.keys(members).length;
      return {
        success: true,
        count: totalMembers,
        proposalsApproved: approvedProposalsCount,
        message: approvedProposalsCount > 0
          ? `انتشار با یک کلیک با موفقیت انجام شد: ${approvedProposalsCount} درخواست تغییر تأیید و ${totalMembers} عضو در سرور ابری منتشر گردید.`
          : `انتشار با یک کلیک با موفقیت انجام شد: تمامی ${totalMembers} عضو در سرور ابری ذخیره و سراسری منتشر شدند.`,
      };
    } else {
      return {
        success: false,
        count: 0,
        proposalsApproved: approvedProposalsCount,
        message: 'خطا در همگام‌سازی اعضا با دیتابیس ابری.',
      };
    }
  } catch (error: any) {
    console.error('oneClickPublishAll error:', error);
    return {
      success: false,
      count: 0,
      proposalsApproved: 0,
      message: error?.message || 'خطا در انتشار یک‌کلیکی.',
    };
  }
}

// ============================================================================
// Weekly Family Quran Gathering (محفل هفتگی قرآن‌خوانی خاندان) Firestore Sync
// ============================================================================

export const QURAN_GATHERINGS_COLLECTION = 'quran_gatherings';
export const QURAN_VOLUNTEERS_COLLECTION = 'quran_host_volunteers';
const LOCAL_QURAN_SESSION_KEY = 'shajareh_quran_session_v1';
const LOCAL_QURAN_VOLUNTEERS_KEY = 'shajareh_quran_volunteers_v1';

/**
 * Remove undefined values deeply from an object to ensure Firestore compatibility
 */
export function removeUndefinedDeep<T>(obj: T): T {
  if (obj === null || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) {
    return obj.map((item) => removeUndefinedDeep(item)) as unknown as T;
  }
  const result: any = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) {
      result[key] = removeUndefinedDeep(value);
    }
  }
  return result;
}

/**
 * Save current Quran gathering session to Cloud Firestore & LocalStorage
 */
export async function saveQuranSessionToFirestore(session: QuranGatheringSession): Promise<boolean> {
  const cleanParticipants = (session.participants || [])
    .filter((p) => !isDummyParticipant(p))
    .map((p) => ({
      id: p.id || `p-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      name: p.name || '',
      memberId: p.memberId || '',
      guestCount: Math.max(1, Number(p.guestCount) || 1),
      phone: p.phone || '',
      note: p.note || '',
      registeredAt: p.registeredAt || new Date().toISOString(),
      isConfirmed: Boolean(p.isConfirmed),
      confirmedAt: p.confirmedAt || '',
      status: p.status || (p.isConfirmed ? 'confirmed' : 'pending'),
      rejectionReason: p.rejectionReason || '',
      targetWeek: p.targetWeek || 'current',
      targetWeekLabel: p.targetWeekLabel || (p.targetWeek === 'next_week' ? 'هفته آینده (جلسه بعدی)' : 'جلسه جاری (همین هفته)'),
    }));

  const cleanSession: QuranGatheringSession = removeUndefinedDeep({
    ...session,
    id: session.id || 'current-session',
    isHostConfirmed: Boolean(session.isHostConfirmed),
    hostStatus: session.hostStatus || (session.isHostConfirmed ? 'confirmed' : 'pending'),
    hostRejectionReason: session.hostRejectionReason || '',
    hostConfirmedAt: session.hostConfirmedAt || '',
    reciters: session.reciters || '',
    refreshmentsNote: session.refreshmentsNote || '',
    hostReportNotes: session.hostReportNotes || '',
    participants: cleanParticipants,
    updatedAt: new Date().toISOString(),
  });

  try {
    localStorage.setItem(LOCAL_QURAN_SESSION_KEY, JSON.stringify(cleanSession));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('quran-session-updated', { detail: cleanSession }));
    }
  } catch (e) {
    console.warn('LocalStorage save error for Quran session:', e);
  }

  try {
    const docRef = doc(db, QURAN_GATHERINGS_COLLECTION, cleanSession.id);
    await runWithDirectTimeout(() => setDoc(docRef, cleanSession), 6000);
    void bumpRemoteDataRevision('save_quran_session');
    return true;
  } catch (error) {
    console.warn('Firestore save notice for Quran session, trying Server Relay:', error);
    try {
      await writeViaServerRelay('save_quran_session', cleanSession);
      return true;
    } catch (relayErr) {
      console.warn('Server Relay Quran session save warning (saved locally):', relayErr);
      return false;
    }
  }
}

export function isDummyParticipant(p: QuranGatheringParticipant): boolean {
  if (!p) return true;
  if (p.id === 'p-1' || p.id === 'p-2' || p.id === 'p-3') return true;
  const name = (p.name || '').trim();
  if (name.includes('منصور صدیقی') || name.includes('عبدالرحیم صدیقی') || name.includes('محمد نور صدیقی')) return true;
  if (name === 'منصور' || name === 'عبدالرحیم' || name === 'محمد نور') return true;
  return false;
}

/**
 * Merge two participant arrays by unique id
 */
function mergeQuranParticipants(remoteList: QuranGatheringParticipant[] = [], localList: QuranGatheringParticipant[] = []): QuranGatheringParticipant[] {
  const map = new Map<string, QuranGatheringParticipant>();
  for (const p of remoteList || []) {
    if (p && (p.id || p.name) && !isDummyParticipant(p)) {
      const key = p.id || `${p.name}-${p.registeredAt}`;
      map.set(key, p);
    }
  }
  for (const p of localList || []) {
    if (p && (p.id || p.name) && !isDummyParticipant(p)) {
      const key = p.id || `${p.name}-${p.registeredAt}`;
      if (!map.has(key)) {
        map.set(key, p);
      }
    }
  }
  return Array.from(map.values());
}

function sanitizeQuranSessionData(s: QuranGatheringSession): QuranGatheringSession {
  const isMockHost =
    !s.hostName ||
    s.hostName.trim() === 'حاج عبدالحمید صدیقی' ||
    s.hostName.includes('اعلام به زودی');

  const isMockDate =
    !s.dateStr ||
    s.dateStr.trim() === 'پنجشنبه این هفته - بعد از نماز عشاء' ||
    s.dateStr.includes('هفته آینده');

  const isMockTime =
    !s.timeStr ||
    s.timeStr.trim() === 'ساعت ۲۰:۳۰ الی ۲۲:۰۰' ||
    s.timeStr.trim() === 'ساعت ۲۰:۳۰';

  const isMockLocation =
    !s.location ||
    s.location.includes('عبدالحمید') ||
    s.location.trim() === 'کاریان کهن، محله سادات، منزل حاج عبدالحمید صدیقی';

  const isMockPhone =
    s.hostPhone === '۰۹۱۷۱۸۱۰۰۰۰' ||
    isMockHost;

  return {
    ...s,
    hostName: isMockHost ? '' : s.hostName,
    hostPhone: isMockPhone ? '' : (s.hostPhone || ''),
    location: (isMockHost || isMockLocation) ? '' : (s.location || ''),
    dateStr: (isMockHost || isMockDate) ? '' : (s.dateStr || ''),
    timeStr: (isMockHost || isMockTime) ? '' : (s.timeStr || ''),
  };
}

/**
 * Reference-counted shared listener hub so multiple UI components (App, QuranModal, ManagementView)
 * share a single Firestore onSnapshot stream without opening duplicate reads.
 */
function createSharedSubscription<T>(
  startUpstream: (emit: (value: T) => void) => () => void
): (callback: (value: T) => void) => () => void {
  const subscribers = new Set<(value: T) => void>();
  let upstreamCleanup: (() => void) | null = null;
  let hasLatestValue = false;
  let latestValue: T;

  const emit = (val: T) => {
    hasLatestValue = true;
    latestValue = val;
    subscribers.forEach((cb) => {
      try {
        cb(val);
      } catch {}
    });
  };

  return (callback: (value: T) => void) => {
    subscribers.add(callback);
    if (hasLatestValue) {
      try {
        callback(latestValue);
      } catch {}
    }
    if (!upstreamCleanup) {
      upstreamCleanup = startUpstream(emit);
    }
    return () => {
      subscribers.delete(callback);
      if (subscribers.size === 0 && upstreamCleanup) {
        try {
          upstreamCleanup();
        } catch {}
        upstreamCleanup = null;
      }
    };
  };
}

const sharedDefaultQuranSessionSub = createSharedSubscription<QuranGatheringSession>((emit) => {
  const sessionId = 'current-session';
  let initialSession = sanitizeQuranSessionData(DEFAULT_QURAN_SESSION);
  try {
    const cached = localStorage.getItem(LOCAL_QURAN_SESSION_KEY);
    if (cached) {
      initialSession = sanitizeQuranSessionData({ ...DEFAULT_QURAN_SESSION, ...JSON.parse(cached) });
      initialSession.participants = (initialSession.participants || []).filter(p => !isDummyParticipant(p));
    }
  } catch {}
  emit(initialSession);

  const onLocalUpdate = (e: any) => {
    if (e.detail) {
      emit(sanitizeQuranSessionData(e.detail));
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('quran-session-updated', onLocalUpdate);
  }

  const unsubRelay = subscribeRelaySnapshots((snapshot) => {
    if (snapshot.quranSession) {
      const remoteData = snapshot.quranSession;
      const cleanRemoteParticipants = (remoteData.participants || []).filter(p => !isDummyParticipant(p));
      const finalData = sanitizeQuranSessionData({
        ...DEFAULT_QURAN_SESSION,
        ...remoteData,
        participants: cleanRemoteParticipants,
      });
      try {
        localStorage.setItem(LOCAL_QURAN_SESSION_KEY, JSON.stringify(finalData));
      } catch {}
      emit(finalData);
    }
  });

  let unsubscribeFs: () => void = () => {};
  try {
    const docRef = doc(db, QURAN_GATHERINGS_COLLECTION, sessionId);
    unsubscribeFs = attachDirectListener(() =>
      onSnapshot(
        docRef,
        (snapshot) => {
          if (snapshot.exists()) {
            const remoteData = snapshot.data() as QuranGatheringSession;
            const cleanRemoteParticipants = (remoteData.participants || []).filter(p => !isDummyParticipant(p));
            const finalData = sanitizeQuranSessionData({
              ...DEFAULT_QURAN_SESSION,
              ...remoteData,
              participants: cleanRemoteParticipants,
            });
            try {
              localStorage.setItem(LOCAL_QURAN_SESSION_KEY, JSON.stringify(finalData));
            } catch {}
            emit(finalData);
          } else {
            emit(DEFAULT_QURAN_SESSION);
          }
        },
        (error) => {
          if (!isFirestoreQuotaError(error)) {
            console.warn('Firestore Quran session snapshot notice (using Server Relay/local):', error);
            switchToServerRelayMode();
          }
        }
      )
    );
  } catch (err) {
    console.warn('Firestore subscription failed, running offline/relay:', err);
  }

  return () => {
    unsubRelay();
    unsubscribeFs();
    if (typeof window !== 'undefined') {
      window.removeEventListener('quran-session-updated', onLocalUpdate);
    }
  };
});

/**
 * Subscribe to real-time updates of the active Quran Gathering session (multiplexed + Server Relay)
 */
export function subscribeToQuranSession(
  callback: (session: QuranGatheringSession) => void,
  sessionId = 'current-session'
): () => void {
  if (sessionId === 'current-session') {
    return sharedDefaultQuranSessionSub(callback);
  }

  let initialSession = sanitizeQuranSessionData(DEFAULT_QURAN_SESSION);
  try {
    const cached = localStorage.getItem(LOCAL_QURAN_SESSION_KEY);
    if (cached) {
      initialSession = sanitizeQuranSessionData({ ...DEFAULT_QURAN_SESSION, ...JSON.parse(cached) });
      initialSession.participants = (initialSession.participants || []).filter(p => !isDummyParticipant(p));
    }
  } catch {}
  callback(initialSession);

  try {
    const docRef = doc(db, QURAN_GATHERINGS_COLLECTION, sessionId);
    const unsubscribe = attachDirectListener(() =>
      onSnapshot(
        docRef,
        (snapshot) => {
          if (snapshot.exists()) {
            const remoteData = snapshot.data() as QuranGatheringSession;
            const cleanRemoteParticipants = (remoteData.participants || []).filter(p => !isDummyParticipant(p));
            const finalData = sanitizeQuranSessionData({
              ...DEFAULT_QURAN_SESSION,
              ...remoteData,
              participants: cleanRemoteParticipants,
            });
            callback(finalData);
          } else {
            callback(DEFAULT_QURAN_SESSION);
          }
        },
        (error) => {
          if (!isFirestoreQuotaError(error)) {
            switchToServerRelayMode();
          }
        }
      )
    );
    return unsubscribe;
  } catch {
    return () => {};
  }
}

/**
 * Save volunteer host request (with Server Relay fallback)
 */
export async function saveQuranVolunteerHost(volunteer: QuranHostVolunteer): Promise<boolean> {
  const cleanVolunteer = removeUndefinedDeep({
    ...volunteer,
    location: volunteer.location || '',
    note: volunteer.note || '',
    memberId: volunteer.memberId || '',
    status: volunteer.status || 'pending',
    createdAt: volunteer.createdAt || new Date().toISOString(),
  });

  try {
    const existingStr = localStorage.getItem(LOCAL_QURAN_VOLUNTEERS_KEY);
    const list: QuranHostVolunteer[] = existingStr ? JSON.parse(existingStr) : [];
    const idx = list.findIndex((v) => v.id === cleanVolunteer.id);
    if (idx >= 0) {
      list[idx] = cleanVolunteer;
    } else {
      list.unshift(cleanVolunteer);
    }
    localStorage.setItem(LOCAL_QURAN_VOLUNTEERS_KEY, JSON.stringify(list));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('quran-volunteers-updated', { detail: list }));
    }
  } catch {}

  try {
    const docRef = doc(db, QURAN_VOLUNTEERS_COLLECTION, cleanVolunteer.id);
    await runWithDirectTimeout(() => setDoc(docRef, cleanVolunteer, { merge: true }), 6000);
    void bumpRemoteDataRevision('save_quran_volunteer');
    return true;
  } catch (e) {
    console.warn('Firestore save volunteer host notice, trying Server Relay:', e);
    try {
      await writeViaServerRelay('save_quran_volunteer', cleanVolunteer);
      return true;
    } catch (relayErr) {
      console.warn('Server Relay volunteer host save warning:', relayErr);
      return false;
    }
  }
}

const LOCAL_DELETED_VOLUNTEERS_KEY = 'karian_family_quran_deleted_volunteers_v1';

/**
 * Delete a volunteer host request (remove from volunteer queue, with Server Relay fallback)
 */
export async function deleteQuranVolunteerHost(volunteerId: string): Promise<boolean> {
  try {
    const existingStr = localStorage.getItem(LOCAL_QURAN_VOLUNTEERS_KEY);
    const list: QuranHostVolunteer[] = existingStr ? JSON.parse(existingStr) : [];
    const filtered = list.filter((v) => v.id !== volunteerId);
    localStorage.setItem(LOCAL_QURAN_VOLUNTEERS_KEY, JSON.stringify(filtered));

    const deletedStr = localStorage.getItem(LOCAL_DELETED_VOLUNTEERS_KEY);
    const deletedList: string[] = deletedStr ? JSON.parse(deletedStr) : [];
    if (!deletedList.includes(volunteerId)) {
      deletedList.push(volunteerId);
      localStorage.setItem(LOCAL_DELETED_VOLUNTEERS_KEY, JSON.stringify(deletedList));
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('quran-volunteers-updated', { detail: filtered }));
    }
  } catch {}

  try {
    const docRef = doc(db, QURAN_VOLUNTEERS_COLLECTION, volunteerId);
    await runWithDirectTimeout(() => deleteDoc(docRef), 6000);
    void bumpRemoteDataRevision('delete_quran_volunteer');
    return true;
  } catch (e) {
    console.warn('Firestore delete volunteer host notice, trying Server Relay:', e);
    try {
      await writeViaServerRelay('delete_quran_volunteer', { id: volunteerId });
      return true;
    } catch (relayErr) {
      console.warn('Server Relay delete volunteer host warning:', relayErr);
      return false;
    }
  }
}

const sharedQuranVolunteersSub = createSharedSubscription<QuranHostVolunteer[]>((emit) => {
  let initialList: QuranHostVolunteer[] = [];
  try {
    const cached = localStorage.getItem(LOCAL_QURAN_VOLUNTEERS_KEY);
    if (cached) {
      initialList = JSON.parse(cached);
    }
  } catch {}
  emit(initialList);

  const onLocalVolunteersUpdate = (e: any) => {
    if (Array.isArray(e.detail)) {
      emit(e.detail);
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('quran-volunteers-updated', onLocalVolunteersUpdate);
  }

  const mergeAndEmit = (remoteVolunteers: QuranHostVolunteer[]) => {
    let currentLocal: QuranHostVolunteer[] = [];
    try {
      const cached = localStorage.getItem(LOCAL_QURAN_VOLUNTEERS_KEY);
      if (cached) currentLocal = JSON.parse(cached);
    } catch {}

    let deletedIds = new Set<string>();
    try {
      const deletedStr = localStorage.getItem(LOCAL_DELETED_VOLUNTEERS_KEY);
      if (deletedStr) {
        const arr = JSON.parse(deletedStr);
        if (Array.isArray(arr)) deletedIds = new Set(arr);
      }
    } catch {}

    const map = new Map<string, QuranHostVolunteer>();
    for (const v of remoteVolunteers) {
      if (v && v.id && !deletedIds.has(v.id)) map.set(v.id, v);
    }
    for (const v of currentLocal) {
      if (v && v.id && !deletedIds.has(v.id) && !map.has(v.id)) {
        map.set(v.id, v);
      }
    }

    const merged = Array.from(map.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    try {
      localStorage.setItem(LOCAL_QURAN_VOLUNTEERS_KEY, JSON.stringify(merged));
    } catch {}
    emit(merged);
  };

  const unsubRelay = subscribeRelaySnapshots((snapshot) => {
    if (Array.isArray(snapshot.quranVolunteers)) {
      mergeAndEmit(snapshot.quranVolunteers);
    }
  });

  let unsubscribeFs: () => void = () => {};
  try {
    const colRef = collection(db, QURAN_VOLUNTEERS_COLLECTION);
    unsubscribeFs = attachDirectListener(() =>
      onSnapshot(
        colRef,
        (snapshot) => {
          const remoteVolunteers: QuranHostVolunteer[] = [];
          snapshot.forEach((d) => {
            remoteVolunteers.push(d.data() as QuranHostVolunteer);
          });
          mergeAndEmit(remoteVolunteers);
        },
        (error) => {
          if (!isFirestoreQuotaError(error)) {
            console.warn('Firestore Quran volunteers snapshot notice:', error);
            switchToServerRelayMode();
          }
        }
      )
    );
  } catch {}

  return () => {
    unsubRelay();
    unsubscribeFs();
    if (typeof window !== 'undefined') {
      window.removeEventListener('quran-volunteers-updated', onLocalVolunteersUpdate);
    }
  };
});

/**
 * Subscribe to real-time list of volunteer hosts for Quran sessions (multiplexed + Server Relay)
 */
export function subscribeToQuranVolunteerHosts(
  callback: (volunteers: QuranHostVolunteer[]) => void
): () => void {
  return sharedQuranVolunteersSub(callback);
}

// ============================================================================
// Quran Gathering Archived Reports (آرشیو گزارش جلسات محفل قرآن)
// ============================================================================

export const QURAN_REPORTS_COLLECTION = 'quran_session_reports';
const LOCAL_QURAN_REPORTS_KEY = 'shajareh_quran_reports_v1';
const LOCAL_DELETED_QURAN_REPORTS_KEY = 'karian_family_quran_deleted_reports_v1';

function sortQuranReports(list: QuranSessionReportRecord[]): QuranSessionReportRecord[] {
  return [...list].sort((a, b) => {
    const numA = typeof a.sessionNumber === 'number' && !Number.isNaN(a.sessionNumber) ? a.sessionNumber : -1;
    const numB = typeof b.sessionNumber === 'number' && !Number.isNaN(b.sessionNumber) ? b.sessionNumber : -1;
    if (numA !== numB) return numB - numA;
    return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
  });
}

/**
 * Save or update a Quran gathering report record in the archive (Firestore + Server Relay + LocalStorage)
 */
export async function saveQuranSessionReport(report: QuranSessionReportRecord): Promise<boolean> {
  const cleanReport: QuranSessionReportRecord = removeUndefinedDeep({
    ...report,
    id: report.id || `qr-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    dateStr: (report.dateStr || '').trim(),
    hostName: (report.hostName || '').trim(),
    hostMemberId: report.hostMemberId || '',
    location: (report.location || '').trim(),
    totalAttended: Math.max(1, Number(report.totalAttended) || 1),
    oldestParticipant: (report.oldestParticipant || '').trim(),
    oldestMemberId: report.oldestMemberId || '',
    youngestParticipant: (report.youngestParticipant || '').trim(),
    youngestMemberId: report.youngestMemberId || '',
    startPage: Math.min(Math.max(Number(report.startPage) || 1, 1), 604),
    endPage: Math.min(Math.max(Number(report.endPage) || 1, 1), 604),
    summary: (report.summary || '').trim(),
    isHistoricalEntry: Boolean(report.isHistoricalEntry),
    createdAt: report.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });

  try {
    const existingStr = localStorage.getItem(LOCAL_QURAN_REPORTS_KEY);
    const list: QuranSessionReportRecord[] = existingStr ? JSON.parse(existingStr) : [];
    const idx = list.findIndex((r) => r.id === cleanReport.id);
    if (idx >= 0) {
      list[idx] = cleanReport;
    } else {
      list.unshift(cleanReport);
    }
    const sorted = sortQuranReports(list);
    localStorage.setItem(LOCAL_QURAN_REPORTS_KEY, JSON.stringify(sorted));

    // Remove from deleted tombstones if re-saved
    const deletedStr = localStorage.getItem(LOCAL_DELETED_QURAN_REPORTS_KEY);
    if (deletedStr) {
      const delArr: string[] = JSON.parse(deletedStr);
      if (Array.isArray(delArr) && delArr.includes(cleanReport.id)) {
        localStorage.setItem(
          LOCAL_DELETED_QURAN_REPORTS_KEY,
          JSON.stringify(delArr.filter((id) => id !== cleanReport.id))
        );
      }
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('quran-reports-updated', { detail: sorted }));
    }
  } catch {}

  try {
    const docRef = doc(db, QURAN_REPORTS_COLLECTION, cleanReport.id);
    await runWithDirectTimeout(() => setDoc(docRef, cleanReport, { merge: true }), 6000);
    void bumpRemoteDataRevision('save_quran_report');
    return true;
  } catch (e) {
    console.warn('Firestore save Quran report notice, trying Server Relay:', e);
    try {
      await writeViaServerRelay('save_quran_report', cleanReport);
      return true;
    } catch (relayErr) {
      console.warn('Server Relay Quran report save warning:', relayErr);
      return false;
    }
  }
}

/**
 * Delete an archived Quran session report (with Server Relay fallback)
 */
export async function deleteQuranSessionReport(reportId: string): Promise<boolean> {
  try {
    const existingStr = localStorage.getItem(LOCAL_QURAN_REPORTS_KEY);
    const list: QuranSessionReportRecord[] = existingStr ? JSON.parse(existingStr) : [];
    const filtered = sortQuranReports(list.filter((r) => r.id !== reportId));
    localStorage.setItem(LOCAL_QURAN_REPORTS_KEY, JSON.stringify(filtered));

    const deletedStr = localStorage.getItem(LOCAL_DELETED_QURAN_REPORTS_KEY);
    const deletedList: string[] = deletedStr ? JSON.parse(deletedStr) : [];
    if (!deletedList.includes(reportId)) {
      deletedList.push(reportId);
      localStorage.setItem(LOCAL_DELETED_QURAN_REPORTS_KEY, JSON.stringify(deletedList));
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('quran-reports-updated', { detail: filtered }));
    }
  } catch {}

  try {
    const docRef = doc(db, QURAN_REPORTS_COLLECTION, reportId);
    await runWithDirectTimeout(() => deleteDoc(docRef), 6000);
    void bumpRemoteDataRevision('delete_quran_report');
    return true;
  } catch (e) {
    console.warn('Firestore delete Quran report notice, trying Server Relay:', e);
    try {
      await writeViaServerRelay('delete_quran_report', { id: reportId });
      return true;
    } catch (relayErr) {
      console.warn('Server Relay delete Quran report warning:', relayErr);
      return false;
    }
  }
}

const sharedQuranReportsSub = createSharedSubscription<QuranSessionReportRecord[]>((emit) => {
  let initialList: QuranSessionReportRecord[] = [];
  try {
    const cached = localStorage.getItem(LOCAL_QURAN_REPORTS_KEY);
    if (cached) {
      initialList = sortQuranReports(JSON.parse(cached));
    }
  } catch {}
  emit(initialList);

  const onLocalReportsUpdate = (e: any) => {
    if (Array.isArray(e.detail)) {
      emit(sortQuranReports(e.detail));
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('quran-reports-updated', onLocalReportsUpdate);
  }

  const mergeAndEmit = (remoteReports: QuranSessionReportRecord[]) => {
    let currentLocal: QuranSessionReportRecord[] = [];
    try {
      const cached = localStorage.getItem(LOCAL_QURAN_REPORTS_KEY);
      if (cached) currentLocal = JSON.parse(cached);
    } catch {}

    let deletedIds = new Set<string>();
    try {
      const deletedStr = localStorage.getItem(LOCAL_DELETED_QURAN_REPORTS_KEY);
      if (deletedStr) {
        const arr = JSON.parse(deletedStr);
        if (Array.isArray(arr)) deletedIds = new Set(arr);
      }
    } catch {}

    const map = new Map<string, QuranSessionReportRecord>();
    for (const r of remoteReports) {
      if (r && r.id && !deletedIds.has(r.id)) map.set(r.id, r);
    }
    for (const r of currentLocal) {
      if (r && r.id && !deletedIds.has(r.id) && !map.has(r.id)) {
        map.set(r.id, r);
      }
    }

    const merged = sortQuranReports(Array.from(map.values()));
    try {
      localStorage.setItem(LOCAL_QURAN_REPORTS_KEY, JSON.stringify(merged));
    } catch {}
    emit(merged);
  };

  const unsubRelay = subscribeRelaySnapshots((snapshot) => {
    if (Array.isArray(snapshot.quranReports)) {
      mergeAndEmit(snapshot.quranReports);
    }
  });

  let unsubscribeFs: () => void = () => {};
  try {
    const colRef = collection(db, QURAN_REPORTS_COLLECTION);
    unsubscribeFs = attachDirectListener(() =>
      onSnapshot(
        colRef,
        (snapshot) => {
          const remoteReports: QuranSessionReportRecord[] = [];
          snapshot.forEach((d) => {
            const data = d.data() as QuranSessionReportRecord;
            remoteReports.push({ ...data, id: data?.id || d.id });
          });
          mergeAndEmit(remoteReports);
        },
        (error) => {
          if (!isFirestoreQuotaError(error)) {
            console.warn('Firestore Quran reports snapshot notice:', error);
            switchToServerRelayMode();
          }
        }
      )
    );
  } catch {}

  return () => {
    unsubRelay();
    unsubscribeFs();
    if (typeof window !== 'undefined') {
      window.removeEventListener('quran-reports-updated', onLocalReportsUpdate);
    }
  };
});

/**
 * Subscribe to real-time archive of Quran session reports (multiplexed + Server Relay)
 */
export function subscribeToQuranSessionReports(
  callback: (reports: QuranSessionReportRecord[]) => void
): () => void {
  return sharedQuranReportsSub(callback);
}

// ============================================================================
// Features Visibility Configuration Firestore & LocalStorage Sync
// ============================================================================

export const FEATURES_CONFIG_COLLECTION = 'app_settings';
export const FEATURES_CONFIG_DOC_ID = 'features_visibility';
const LOCAL_FEATURES_CONFIG_KEY = 'shajareh_features_visibility_v1';

export async function saveFeaturesVisibilityToFirestore(config: Partial<FeaturesVisibilityConfig>): Promise<boolean> {
  const data = deepSanitize({ ...config, updatedAt: new Date().toISOString() });
  try {
    const existing = localStorage.getItem(LOCAL_FEATURES_CONFIG_KEY);
    const merged = existing ? { ...JSON.parse(existing), ...config } : config;
    localStorage.setItem(LOCAL_FEATURES_CONFIG_KEY, JSON.stringify(merged));
  } catch (e) {
    console.warn('LocalStorage save error for features visibility:', e);
  }

  try {
    const docRef = doc(db, FEATURES_CONFIG_COLLECTION, FEATURES_CONFIG_DOC_ID);
    await runWithDirectTimeout(() => setDoc(docRef, data, { merge: true }), 6000, 'write');
    void bumpRemoteDataRevision('save_features_visibility');
    return true;
  } catch (error) {
    if (!isFirestoreQuotaError(error, 'write')) {
      console.warn('Firestore save notice for features visibility, trying Server Relay:', error);
    }
    try {
      await writeViaServerRelay('save_features_visibility', data);
      return true;
    } catch (relayErr) {
      console.warn('Server Relay features visibility save warning, enqueuing:', relayErr);
      try {
        await enqueueSyncOp({
          type: 'save_features_visibility',
          payload: deepSanitize(config),
          priority: 10,
          description: 'ذخیره تنظیمات نمایش امکانات سامانه',
        });
        return true;
      } catch {
        return false;
      }
    }
  }
}

export function subscribeToFeaturesVisibility(
  callback: (config: FeaturesVisibilityConfig) => void
): () => void {
  try {
    const cached = localStorage.getItem(LOCAL_FEATURES_CONFIG_KEY);
    if (cached) {
      callback({ ...DEFAULT_FEATURES_VISIBILITY, ...JSON.parse(cached) });
    } else {
      callback(DEFAULT_FEATURES_VISIBILITY);
    }
  } catch {
    callback(DEFAULT_FEATURES_VISIBILITY);
  }

  const unsubRelay = subscribeRelaySnapshots((snapshot) => {
    if (snapshot.featuresVisibility) {
      const merged = { ...DEFAULT_FEATURES_VISIBILITY, ...snapshot.featuresVisibility };
      try {
        localStorage.setItem(LOCAL_FEATURES_CONFIG_KEY, JSON.stringify(merged));
      } catch {}
      callback(merged);
    }
  });

  try {
    const docRef = doc(db, FEATURES_CONFIG_COLLECTION, FEATURES_CONFIG_DOC_ID);
    const unsubscribe = attachDirectListener(() =>
      onSnapshot(
        docRef,
        (snapshot) => {
          if (snapshot.exists()) {
            const data = snapshot.data() as FeaturesVisibilityConfig;
            const merged = { ...DEFAULT_FEATURES_VISIBILITY, ...data };
            try {
              localStorage.setItem(LOCAL_FEATURES_CONFIG_KEY, JSON.stringify(merged));
            } catch {}
            callback(merged);
          }
        },
        (error) => {
          if (!isFirestoreQuotaError(error)) {
            console.warn('Firestore features visibility snapshot notice:', error);
            switchToServerRelayMode();
          }
        }
      )
    );
    return () => {
      unsubRelay();
      unsubscribe();
    };
  } catch {
    return () => {
      unsubRelay();
    };
  }
}

// ============================================================================
// Cemetery Map (PDF & Image) Cloud Sync with Chunking + Multi-Tier Relay
// ============================================================================

export interface CloudCemeteryMapRecord {
  url: string;
  fileType: 'image' | 'pdf';
  fileName: string;
  fileSize?: string;
  fileSizeBytes?: number;
  updatedAt: string;
}

export async function saveCemeteryMapToCloud(record: CloudCemeteryMapRecord): Promise<boolean> {
  if (!record?.url) return false;
  try {
    await writeViaServerRelay('save_cemetery_map', record);
    return true;
  } catch (relayErr) {
    if (dedicatedHostMysqlActive) {
      return false;
    }
    console.warn('Relay save failed for cemetery map, trying direct Firestore SDK:', relayErr);
    try {
      const rawUrl = record.url;
      const CHUNK_SIZE = 450000;
      const needsChunking = rawUrl.length > 550000;
      const chunks: string[] = [];
      if (needsChunking) {
        for (let i = 0; i < rawUrl.length; i += CHUNK_SIZE) {
          chunks.push(rawUrl.slice(i, i + CHUNK_SIZE));
        }
      }
      const existingSnap = await getDocs(collection(db, 'cemetery_map_chunks')).catch(() => null);
      if (existingSnap && !existingSnap.empty) {
        const delBatch = writeBatch(db);
        existingSnap.forEach((d) => delBatch.delete(d.ref));
        await delBatch.commit();
      }
      for (let i = 0; i < chunks.length; i += 4) {
        const batch = writeBatch(db);
        for (let j = i; j < Math.min(i + 4, chunks.length); j++) {
          batch.set(doc(db, 'cemetery_map_chunks', `chunk_${j}`), { index: j, data: chunks[j] });
        }
        await batch.commit();
      }
      await setDoc(doc(db, FEATURES_CONFIG_COLLECTION, 'cemetery_map_meta'), {
        url: needsChunking ? '' : rawUrl,
        chunkCount: chunks.length,
        fileType: record.fileType === 'pdf' ? 'pdf' : 'image',
        fileName: record.fileName || (record.fileType === 'pdf' ? 'cemetery-map.pdf' : 'cemetery-map.jpg'),
        fileSize: record.fileSize || null,
        fileSizeBytes: typeof record.fileSizeBytes === 'number' ? record.fileSizeBytes : null,
        updatedAt: record.updatedAt || new Date().toISOString(),
      });
      void bumpRemoteDataRevision('save_cemetery_map');
      return true;
    } catch (sdkErr) {
      console.warn('Could not save cemetery map to cloud:', sdkErr);
      return false;
    }
  }
}

export async function loadCemeteryMapFromCloud(): Promise<CloudCemeteryMapRecord | null> {
  // Tier 1: Same-origin Node backend (/api/cloud/cemetery-map)
  if (!sameOriginNodeApiUnsupported) {
    const res = await fetchJsonWithTimeout('/api/cloud/cemetery-map', { cache: 'no-store' }, 14000);
    if (res) {
      if (res.status === 404 || res.status === 405 || !res.json || typeof res.json.ok !== 'boolean') {
        sameOriginNodeApiUnsupported = true;
      } else if (res.json.ok) {
        return res.json.record || null;
      }
    }
  }

  // Tier 2: Same-origin PHP relay
  if (!sameOriginPhpRelayUnsupported) {
    const res = await fetchJsonWithTimeout(resolvePhpRelayPath('/api/cloud-relay.php?action=cemetery_map'), { cache: 'no-store' }, 14000);
    if (res) {
      if (res.status === 404 || res.status === 405 || !res.json || typeof res.json.ok !== 'boolean') {
        if (!dedicatedHostMysqlActive) sameOriginPhpRelayUnsupported = true;
      } else if (res.json.ok) {
        if (isPhpHostStorageResponse(res.json)) activateDedicatedHostMysqlMode();
        return res.json.record || null;
      }
    }
  }

  if (dedicatedHostMysqlActive) return null;

  // Tier 3: Cloud Run CORS proxy
  if (typeof window !== 'undefined' && window.location.origin !== CLOUD_RUN_RELAY_ORIGIN) {
    const res = await fetchJsonWithTimeout(`${CLOUD_RUN_RELAY_ORIGIN}/api/cloud/cemetery-map`, { cache: 'no-store' }, 14000);
    if (res?.json?.ok) {
      return res.json.record || null;
    }
  }

  // Tier 4: Direct Firestore REST fallback
  try {
    const meta = await directRestGetDoc('app_settings', 'cemetery_map_meta');
    if (!meta) return null;
    let fullUrl = typeof meta.url === 'string' ? meta.url : '';
    const chunkCount = typeof meta.chunkCount === 'number' ? meta.chunkCount : 0;
    if (!fullUrl && chunkCount > 0) {
      const chunkDocs = await Promise.all(
        Array.from({ length: chunkCount }, (_, i) => directRestGetDoc('cemetery_map_chunks', `chunk_${i}`))
      );
      const parts = chunkDocs.map((d) => (d && typeof d.data === 'string' ? d.data : ''));
      if (parts.some((p) => !p)) return null;
      fullUrl = parts.join('');
    }
    if (!fullUrl) return null;
    return {
      url: fullUrl,
      fileType: meta.fileType === 'pdf' ? 'pdf' : 'image',
      fileName: meta.fileName || (meta.fileType === 'pdf' ? 'cemetery-map.pdf' : 'cemetery-map.jpg'),
      fileSize: meta.fileSize,
      fileSizeBytes: meta.fileSizeBytes,
      updatedAt: meta.updatedAt || new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export async function deleteCemeteryMapFromCloud(): Promise<boolean> {
  try {
    await writeViaServerRelay('delete_cemetery_map', {});
    return true;
  } catch {
    if (dedicatedHostMysqlActive) return false;
    try {
      await deleteDoc(doc(db, FEATURES_CONFIG_COLLECTION, 'cemetery_map_meta')).catch(() => {});
      const existingSnap = await getDocs(collection(db, 'cemetery_map_chunks')).catch(() => null);
      if (existingSnap && !existingSnap.empty) {
        const delBatch = writeBatch(db);
        existingSnap.forEach((d) => delBatch.delete(d.ref));
        await delBatch.commit();
      }
      void bumpRemoteDataRevision('delete_cemetery_map');
      return true;
    } catch {
      return false;
    }
  }
}

// ============================================================================
// Annual Family Reunion Cloud Sync (Firestore + Multi-Tier Relay + Local Cache)
// ============================================================================

export const REUNION_ATTENDEES_COLLECTION = 'reunion_attendees';
export const REUNION_SETTINGS_DOC_ID = 'reunion_settings';
const LOCAL_REUNION_SETTINGS_KEY = 'shajareh_reunion_settings';
const LOCAL_REUNION_ATTENDEES_KEY = 'shajareh_reunion_attendees';
const LOCAL_DELETED_REUNION_ATTENDEES_KEY = 'karian_family_reunion_deleted_attendees_v1';

function sortReunionAttendees(list: ReunionAttendee[]): ReunionAttendee[] {
  return [...list].sort((a, b) => {
    const aTime = Number(String(a.id || '').replace(/^att[_-]?/, '').split('_')[0]) || 0;
    const bTime = Number(String(b.id || '').replace(/^att[_-]?/, '').split('_')[0]) || 0;
    if (aTime !== bTime) return bTime - aTime;
    return String(b.id || '').localeCompare(String(a.id || ''));
  });
}

const sharedReunionSettingsSub = createSharedSubscription<ReunionSettings>((emit) => {
  let initialSettings: ReunionSettings = DEFAULT_REUNION_SETTINGS;
  try {
    const cached = localStorage.getItem(LOCAL_REUNION_SETTINGS_KEY);
    if (cached) {
      initialSettings = { ...DEFAULT_REUNION_SETTINGS, ...JSON.parse(cached) };
    }
  } catch {}
  emit(initialSettings);

  const onLocalUpdate = (e: any) => {
    if (e.detail) {
      emit({ ...DEFAULT_REUNION_SETTINGS, ...e.detail });
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('reunion-settings-updated', onLocalUpdate);
  }

  const unsubRelay = subscribeRelaySnapshots((snapshot) => {
    if (snapshot.reunionSettings) {
      const merged = { ...DEFAULT_REUNION_SETTINGS, ...snapshot.reunionSettings };
      try {
        localStorage.setItem(LOCAL_REUNION_SETTINGS_KEY, JSON.stringify(merged));
      } catch {}
      emit(merged);
    }
  });

  let unsubFs: () => void = () => {};
  try {
    const docRef = doc(db, FEATURES_CONFIG_COLLECTION, REUNION_SETTINGS_DOC_ID);
    unsubFs = attachDirectListener(() =>
      onSnapshot(
        docRef,
        (snap) => {
          if (snap.exists()) {
            const merged = { ...DEFAULT_REUNION_SETTINGS, ...(snap.data() as Partial<ReunionSettings>) };
            try {
              localStorage.setItem(LOCAL_REUNION_SETTINGS_KEY, JSON.stringify(merged));
            } catch {}
            emit(merged);
          }
        },
        (error) => {
          if (!isFirestoreQuotaError(error)) {
            switchToServerRelayMode();
          }
        }
      )
    );
  } catch {}

  return () => {
    unsubRelay();
    unsubFs();
    if (typeof window !== 'undefined') {
      window.removeEventListener('reunion-settings-updated', onLocalUpdate);
    }
  };
});

export function subscribeToReunionSettings(callback: (settings: ReunionSettings) => void): () => void {
  return sharedReunionSettingsSub(callback);
}

export async function saveReunionSettingsToFirestore(settings: ReunionSettings): Promise<boolean> {
  const cleanSettings = deepSanitize({
    ...DEFAULT_REUNION_SETTINGS,
    ...settings,
    maxCapacity: Math.max(50, Math.min(3000, Math.floor(Number(settings.maxCapacity) || 450))),
  });

  try {
    localStorage.setItem(LOCAL_REUNION_SETTINGS_KEY, JSON.stringify(cleanSettings));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('reunion-settings-updated', { detail: cleanSettings }));
    }
  } catch {}

  try {
    const docRef = doc(db, FEATURES_CONFIG_COLLECTION, REUNION_SETTINGS_DOC_ID);
    await runWithDirectTimeout(
      () => setDoc(docRef, { ...cleanSettings, updatedAt: new Date().toISOString() }, { merge: true }),
      6000
    );
    void bumpRemoteDataRevision('save_reunion_settings');
    return true;
  } catch (e) {
    console.warn('Firestore save reunion settings notice, trying Server Relay:', e);
    try {
      await writeViaServerRelay('save_reunion_settings', cleanSettings);
      return true;
    } catch (relayErr) {
      console.warn('Server Relay reunion settings save warning:', relayErr);
      return false;
    }
  }
}

const sharedReunionAttendeesSub = createSharedSubscription<ReunionAttendee[]>((emit) => {
  let initialList: ReunionAttendee[] = [];
  try {
    const cached = localStorage.getItem(LOCAL_REUNION_ATTENDEES_KEY);
    if (cached) {
      initialList = sortReunionAttendees(JSON.parse(cached));
    }
  } catch {}
  emit(initialList);

  const onLocalUpdate = (e: any) => {
    if (Array.isArray(e.detail)) {
      emit(sortReunionAttendees(e.detail));
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('reunion-attendees-updated', onLocalUpdate);
  }

  const mergeAndEmit = (remoteAttendees: ReunionAttendee[]) => {
    let deletedIds = new Set<string>();
    try {
      const deletedStr = localStorage.getItem(LOCAL_DELETED_REUNION_ATTENDEES_KEY);
      if (deletedStr) {
        const arr = JSON.parse(deletedStr);
        if (Array.isArray(arr)) deletedIds = new Set(arr.map(String));
      }
    } catch {}

    const map = new Map<string, ReunionAttendee>();
    for (const a of remoteAttendees) {
      if (a && a.id && !deletedIds.has(String(a.id))) {
        map.set(String(a.id), a);
      }
    }

    const merged = sortReunionAttendees(Array.from(map.values()));
    try {
      localStorage.setItem(LOCAL_REUNION_ATTENDEES_KEY, JSON.stringify(merged));
    } catch {}
    emit(merged);
  };

  const unsubRelay = subscribeRelaySnapshots((snapshot) => {
    if (Array.isArray(snapshot.reunionAttendees)) {
      mergeAndEmit(snapshot.reunionAttendees);
    }
  });

  let unsubFs: () => void = () => {};
  try {
    const colRef = collection(db, REUNION_ATTENDEES_COLLECTION);
    unsubFs = attachDirectListener(() =>
      onSnapshot(
        colRef,
        (snap) => {
          const list: ReunionAttendee[] = [];
          snap.forEach((d) => {
            const data = d.data() as ReunionAttendee;
            list.push({ ...data, id: data?.id || d.id });
          });
          mergeAndEmit(list);
        },
        (error) => {
          if (!isFirestoreQuotaError(error)) {
            switchToServerRelayMode();
          }
        }
      )
    );
  } catch {}

  return () => {
    unsubRelay();
    unsubFs();
    if (typeof window !== 'undefined') {
      window.removeEventListener('reunion-attendees-updated', onLocalUpdate);
    }
  };
});

export function subscribeToReunionAttendees(callback: (attendees: ReunionAttendee[]) => void): () => void {
  return sharedReunionAttendeesSub(callback);
}

export async function saveReunionAttendeeToFirestore(attendee: ReunionAttendee): Promise<boolean> {
  const safeId = /^[a-zA-Z0-9_-]{3,80}$/.test(String(attendee.id || ''))
    ? String(attendee.id)
    : `att_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
  const cleanAttendee: ReunionAttendee = deepSanitize({
    ...attendee,
    id: safeId,
    name: (attendee.name || '').trim().slice(0, 120),
    clanOrBranch: (attendee.clanOrBranch || '').trim().slice(0, 120),
    guestCount: Math.max(1, Math.min(50, Math.floor(Number(attendee.guestCount) || 1))),
    contact: (attendee.contact || '').trim().slice(0, 80),
    message: (attendee.message || '').trim().slice(0, 500),
    registeredAt: (attendee.registeredAt || '').trim().slice(0, 60),
    status: attendee.status === 'approved' || attendee.status === 'rejected' ? attendee.status : 'pending',
    ...(attendee.rejectionReason ? { rejectionReason: attendee.rejectionReason.trim().slice(0, 300) } : {}),
    ...(attendee.notes ? { notes: attendee.notes.trim().slice(0, 300) } : {}),
  });

  try {
    const existingStr = localStorage.getItem(LOCAL_REUNION_ATTENDEES_KEY);
    const list: ReunionAttendee[] = existingStr ? JSON.parse(existingStr) : [];
    const idx = list.findIndex((a) => a.id === cleanAttendee.id);
    if (idx >= 0) list[idx] = cleanAttendee;
    else list.unshift(cleanAttendee);
    const sorted = sortReunionAttendees(list);
    localStorage.setItem(LOCAL_REUNION_ATTENDEES_KEY, JSON.stringify(sorted));

    const delStr = localStorage.getItem(LOCAL_DELETED_REUNION_ATTENDEES_KEY);
    if (delStr) {
      const delArr: string[] = JSON.parse(delStr);
      if (Array.isArray(delArr) && delArr.includes(cleanAttendee.id)) {
        localStorage.setItem(
          LOCAL_DELETED_REUNION_ATTENDEES_KEY,
          JSON.stringify(delArr.filter((id) => id !== cleanAttendee.id))
        );
      }
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('reunion-attendees-updated', { detail: sorted }));
    }
  } catch {}

  try {
    const docRef = doc(db, REUNION_ATTENDEES_COLLECTION, cleanAttendee.id);
    await runWithDirectTimeout(
      () => setDoc(docRef, { ...cleanAttendee, updatedAt: new Date().toISOString() }, { merge: true }),
      6000
    );
    void bumpRemoteDataRevision('save_reunion_attendee');
    return true;
  } catch (e) {
    console.warn('Firestore save reunion attendee notice, trying Server Relay:', e);
    try {
      await writeViaServerRelay('save_reunion_attendee', cleanAttendee);
      return true;
    } catch (relayErr) {
      console.warn('Server Relay reunion attendee save warning:', relayErr);
      return false;
    }
  }
}

export async function approveAllPendingReunionAttendees(currentList?: ReunionAttendee[]): Promise<boolean> {
  let updatedList: ReunionAttendee[] = [];
  let prevPendingIds = new Set<string>();
  try {
    const existingStr = localStorage.getItem(LOCAL_REUNION_ATTENDEES_KEY);
    const baseList: ReunionAttendee[] = currentList || (existingStr ? JSON.parse(existingStr) : []);
    prevPendingIds = new Set(baseList.filter((att) => att.status === 'pending').map((att) => att.id));
    updatedList = sortReunionAttendees(
      baseList.map((att) => (att.status === 'pending' ? { ...att, status: 'approved' as const } : att))
    );
    localStorage.setItem(LOCAL_REUNION_ATTENDEES_KEY, JSON.stringify(updatedList));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('reunion-attendees-updated', { detail: updatedList }));
    }
  } catch {}

  const approvedItems = updatedList.filter((a) => prevPendingIds.has(a.id));
  try {
    await runWithDirectTimeout(async () => {
      if (approvedItems.length > 0) {
        const batch = writeBatch(db);
        const nowIso = new Date().toISOString();
        approvedItems.forEach((a) => {
          batch.set(doc(db, REUNION_ATTENDEES_COLLECTION, a.id), { ...deepSanitize(a), updatedAt: nowIso }, { merge: true });
        });
        await batch.commit();
      }
    }, 6000);
    if (approvedItems.length > 0) {
      void bumpRemoteDataRevision('approve_all_reunion_attendees');
    }
    return true;
  } catch (e) {
    console.warn('Firestore approve all reunion attendees notice, trying Server Relay:', e);
    try {
      await writeViaServerRelay('approve_all_reunion_attendees', {});
      return true;
    } catch (relayErr) {
      console.warn('Server Relay approve all reunion attendees warning:', relayErr);
      return false;
    }
  }
}

export async function deleteReunionAttendeeFromFirestore(attendeeId: string): Promise<boolean> {
  try {
    const existingStr = localStorage.getItem(LOCAL_REUNION_ATTENDEES_KEY);
    const list: ReunionAttendee[] = existingStr ? JSON.parse(existingStr) : [];
    const filtered = sortReunionAttendees(list.filter((a) => a.id !== attendeeId));
    localStorage.setItem(LOCAL_REUNION_ATTENDEES_KEY, JSON.stringify(filtered));

    const delStr = localStorage.getItem(LOCAL_DELETED_REUNION_ATTENDEES_KEY);
    const delArr: string[] = delStr ? JSON.parse(delStr) : [];
    if (!delArr.includes(attendeeId)) {
      delArr.push(attendeeId);
      localStorage.setItem(LOCAL_DELETED_REUNION_ATTENDEES_KEY, JSON.stringify(delArr));
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('reunion-attendees-updated', { detail: filtered }));
    }
  } catch {}

  try {
    await runWithDirectTimeout(() => deleteDoc(doc(db, REUNION_ATTENDEES_COLLECTION, attendeeId)), 6000);
    void bumpRemoteDataRevision('delete_reunion_attendee');
    return true;
  } catch (e) {
    console.warn('Firestore delete reunion attendee notice, trying Server Relay:', e);
    try {
      await writeViaServerRelay('delete_reunion_attendee', { id: attendeeId });
      return true;
    } catch (relayErr) {
      console.warn('Server Relay delete reunion attendee warning:', relayErr);
      return false;
    }
  }
}

// ============================================================================
// Facial Resemblance Poll Cloud Votes (Firestore + Multi-Tier Relay)
// ============================================================================

const RESEMBLANCE_VOTES_DOC_ID = 'resemblance_votes';
const LOCAL_RESEMBLANCE_VOTES_KEY = 'shajareh_resemblance_votes_v1';

function extractNumericVotesMap(raw: any): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw)) {
    if (k !== 'updatedAt' && typeof v === 'number' && Number.isFinite(v) && v > 0) {
      out[k] = Math.floor(v);
    }
  }
  return out;
}

const sharedResemblanceVotesSub = createSharedSubscription<Record<string, number>>((emit) => {
  let initialVotes: Record<string, number> = {};
  try {
    const cached = localStorage.getItem(LOCAL_RESEMBLANCE_VOTES_KEY);
    if (cached) {
      initialVotes = extractNumericVotesMap(JSON.parse(cached));
    }
  } catch {}
  emit(initialVotes);

  const onLocalUpdate = (e: any) => {
    if (e.detail && typeof e.detail === 'object') {
      emit(extractNumericVotesMap(e.detail));
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('resemblance-votes-updated', onLocalUpdate);
  }

  const unsubRelay = subscribeRelaySnapshots((snapshot) => {
    if (snapshot.resemblanceVotes && typeof snapshot.resemblanceVotes === 'object') {
      const clean = extractNumericVotesMap(snapshot.resemblanceVotes);
      try {
        localStorage.setItem(LOCAL_RESEMBLANCE_VOTES_KEY, JSON.stringify(clean));
      } catch {}
      emit(clean);
    }
  });

  let unsubFs: () => void = () => {};
  try {
    const docRef = doc(db, FEATURES_CONFIG_COLLECTION, RESEMBLANCE_VOTES_DOC_ID);
    unsubFs = attachDirectListener(() =>
      onSnapshot(
        docRef,
        (snap) => {
          if (snap.exists()) {
            const clean = extractNumericVotesMap(snap.data());
            try {
              localStorage.setItem(LOCAL_RESEMBLANCE_VOTES_KEY, JSON.stringify(clean));
            } catch {}
            emit(clean);
          }
        },
        (error) => {
          if (!isFirestoreQuotaError(error)) {
            switchToServerRelayMode();
          }
        }
      )
    );
  } catch {}

  return () => {
    unsubRelay();
    unsubFs();
    if (typeof window !== 'undefined') {
      window.removeEventListener('resemblance-votes-updated', onLocalUpdate);
    }
  };
});

export function subscribeToResemblanceVotes(callback: (votes: Record<string, number>) => void): () => void {
  return sharedResemblanceVotesSub(callback);
}

export async function voteFacialResemblance(pairKey: string): Promise<boolean> {
  const safeKey = String(pairKey || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 140);
  if (!safeKey || safeKey.length < 3) return false;

  try {
    const cachedStr = localStorage.getItem(LOCAL_RESEMBLANCE_VOTES_KEY);
    const current = cachedStr ? extractNumericVotesMap(JSON.parse(cachedStr)) : {};
    current[safeKey] = (current[safeKey] || 0) + 1;
    localStorage.setItem(LOCAL_RESEMBLANCE_VOTES_KEY, JSON.stringify(current));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('resemblance-votes-updated', { detail: current }));
    }
  } catch {}

  try {
    const docRef = doc(db, FEATURES_CONFIG_COLLECTION, RESEMBLANCE_VOTES_DOC_ID);
    await runWithDirectTimeout(
      () => setDoc(docRef, { [safeKey]: increment(1), updatedAt: new Date().toISOString() }, { merge: true }),
      6000
    );
    return true;
  } catch (e) {
    console.warn('Firestore vote resemblance notice, trying Server Relay:', e);
    try {
      await writeViaServerRelay('save_resemblance_vote', { pairKey: safeKey });
      return true;
    } catch (relayErr) {
      console.warn('Server Relay vote resemblance warning:', relayErr);
      return false;
    }
  }
}

export interface ClientSyncDiagnosticsSnapshot {
  navigatorOnline: boolean;
  directFirestoreReachable: boolean | null;
  serverRelayActive: boolean;
  readQuotaBlocked: boolean;
  readQuotaRemainingSec: number;
  writeQuotaBlocked: boolean;
  writeQuotaRemainingSec: number;
  lastRelaySuccessAt: number;
  proposalsCacheCount: number;
  pendingInCacheCount: number;
  offlineQueuedProposalIdsCount: number;
  queuedOps: QueuedSyncOperation[];
  queueStatus: SyncQueueStatus;
}

export interface ServerCloudDiagnosticsPayload {
  ok: boolean;
  runtime: string;
  storageEngine?: 'mysql' | 'sqlite' | 'mysql_error' | 'firestore' | string;
  hostStorageConnected?: boolean;
  mysqlConfigured?: boolean;
  mysqlConnected?: boolean;
  mysqlError?: string | null;
  appVersion?: string;
  serverTime?: string;
  firebaseConfigured?: boolean;
  databaseId?: string;
  quotas?: {
    readBlocked: boolean;
    readCooldownRemainingSec: number;
    writeBlocked: boolean;
    writeCooldownRemainingSec: number;
  };
  caches?: {
    snapshotCached: boolean;
    snapshotAgeSec: number | null;
    cachedMembersCount: number;
    proposalsCacheCount: number | null;
    pendingProposalsCacheCount: number | null;
    pendingProposalsAgeSec: number | null;
  };
  pendingMirror?: {
    pendingCount: number;
    resolvedHistoryCount: number;
    items: Array<{
      id: string;
      type: string;
      memberName: string;
      submittedBy: string;
      timestamp: string;
      status: string;
    }>;
  };
  probes?: {
    read?: { status: 'ok' | 'quota_exceeded' | 'error' | 'skipped'; durationMs: number; pendingCount: number; error?: string };
    write?: { status: 'ok' | 'quota_exceeded' | 'error' | 'skipped'; durationMs: number; error?: string } | null;
  } | null;
  error?: string;
}

export async function getClientSyncDiagnostics(): Promise<ClientSyncDiagnosticsSnapshot> {
  const now = Date.now();
  const queuedOps = await getQueuedOperations().catch(() => [] as QueuedSyncOperation[]);
  const metrics = calculateQueueMetrics(queuedOps);
  let pendingInCacheCount = 0;
  proposalsCacheById.forEach((item) => {
    if (item?.status === 'pending') pendingInCacheCount += 1;
  });
  const readBlocked = now < readQuotaCooldownUntil;
  const writeBlocked = now < writeQuotaCooldownUntil;
  return {
    navigatorOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    directFirestoreReachable,
    serverRelayActive,
    readQuotaBlocked: readBlocked,
    readQuotaRemainingSec: readBlocked ? Math.ceil((readQuotaCooldownUntil - now) / 1000) : 0,
    writeQuotaBlocked: writeBlocked,
    writeQuotaRemainingSec: writeBlocked ? Math.ceil((writeQuotaCooldownUntil - now) / 1000) : 0,
    lastRelaySuccessAt,
    proposalsCacheCount: proposalsCacheById.size,
    pendingInCacheCount,
    offlineQueuedProposalIdsCount: offlineQueuedProposalIds.size,
    queuedOps: queuedOps.slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)),
    queueStatus: {
      pendingCount: metrics.pendingCount,
      processingCount: metrics.processingCount,
      failedCount: metrics.failedCount,
      isProcessing: isProcessingQueue,
      isSlow: metrics.isSlow,
      estimatedSecondsRemaining: metrics.estimatedSecondsRemaining,
      lastSyncTime: lastSyncTimeRecord,
      activeOperationTitle: currentActiveTitle,
      lastError: currentLastError,
      avgDurationMs: metrics.avgDurationMs,
    },
  };
}

export async function fetchServerCloudDiagnostics(options?: {
  probe?: boolean;
  probeWrite?: boolean;
}): Promise<ServerCloudDiagnosticsPayload | null> {
  if (typeof window === 'undefined') return null;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return null;

  const probeParam = options?.probe ? '&probe=1' : '';
  const probeWriteParam = options?.probeWrite ? '&probeWrite=1' : '';
  const noCacheHeaders = {
    'Cache-Control': 'no-cache, no-store, must-revalidate',
    Pragma: 'no-cache',
  };
  const timeoutMs = options?.probe ? 18000 : 8000;

  const applyProbeQuotaSignals = (data: ServerCloudDiagnosticsPayload) => {
    if (data?.probes?.read?.status === 'ok') {
      readQuotaCooldownUntil = 0;
      syncQuotaListeners();
    } else if (data?.probes?.read?.status === 'quota_exceeded') {
      notifyReadQuotaExceeded();
    }
    if (data?.probes?.write?.status === 'ok') {
      writeQuotaCooldownUntil = 0;
      syncQuotaListeners();
    } else if (data?.probes?.write?.status === 'quota_exceeded') {
      notifyWriteQuotaExceeded();
    }
  };

  if (!sameOriginNodeApiUnsupported) {
    const res = await fetchJsonWithTimeout(
      `/api/cloud/diagnostics?t=${Date.now()}${probeParam}${probeWriteParam}`,
      { cache: 'no-store', headers: noCacheHeaders },
      timeoutMs
    );
    if (res) {
      if (res.status === 404 || res.status === 405 || !res.json) {
        sameOriginNodeApiUnsupported = true;
      } else if (res.json?.ok) {
        applyProbeQuotaSignals(res.json);
        return res.json as ServerCloudDiagnosticsPayload;
      }
    }
  }

  if (!sameOriginPhpRelayUnsupported) {
    const res = await fetchJsonWithTimeout(
      resolvePhpRelayPath(`/api/cloud-relay.php?action=diagnostics&t=${Date.now()}${probeParam}${probeWriteParam}`),
      { cache: 'no-store', headers: noCacheHeaders },
      timeoutMs
    );
    if (res) {
      if (res.status === 404 || res.status === 405 || !res.json || typeof res.json.ok !== 'boolean') {
        if (!dedicatedHostMysqlActive) sameOriginPhpRelayUnsupported = true;
      } else {
        recordPhpHostEngineInfo(res.json);
        if (isPhpHostStorageResponse(res.json) || res.json?.storageEngine === 'mysql_error') {
          activateDedicatedHostMysqlMode();
        }
        if (res.json?.ok) {
          applyProbeQuotaSignals(res.json);
          return res.json as ServerCloudDiagnosticsPayload;
        }
      }
    }
  }

  if (dedicatedHostMysqlActive) {
    return null;
  }

  if (window.location.origin !== CLOUD_RUN_RELAY_ORIGIN) {
    const res = await fetchJsonWithTimeout(
      `${CLOUD_RUN_RELAY_ORIGIN}/api/cloud/diagnostics?t=${Date.now()}${probeParam}${probeWriteParam}`,
      { cache: 'no-store', headers: noCacheHeaders },
      timeoutMs
    );
    if (res?.json?.ok) {
      applyProbeQuotaSignals(res.json);
      return res.json as ServerCloudDiagnosticsPayload;
    }
  }

  return null;
}

export async function migrateCurrentDataToHostMysql(params: {
  members: Record<string, FamilyMember>;
  clearExistingMembers?: boolean;
  superPasscode?: string;
}): Promise<{
  ok: boolean;
  counts?: Record<string, number>;
  error?: string;
}> {
  if (typeof window === 'undefined') return { ok: false, error: 'Unsupported context' };
  const safeParse = (key: string) => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  };
  const proposalsMap = new Map<string, ChangeProposal>();
  const storedProposals = safeParse('shajareh_audit_log');
  if (Array.isArray(storedProposals)) {
    storedProposals.forEach((p: any) => {
      if (p?.id) proposalsMap.set(String(p.id), p);
    });
  }
  proposalsCacheById.forEach((p, id) => {
    if (p) proposalsMap.set(id, p);
  });

  const backupPayload: Record<string, any> = {
    clearExistingMembers: Boolean(params.clearExistingMembers),
    members: params.members || {},
    settings: lastKnownGlobalSettings || safeParse('shajareh_cached_settings_v1'),
    featuresVisibility: safeParse(LOCAL_FEATURES_CONFIG_KEY),
    deletedIds: safeParse('shajareh_deleted_members_ids'),
    proposals: Array.from(proposalsMap.values()),
    quranSession: safeParse(LOCAL_QURAN_SESSION_KEY),
    quranVolunteers: safeParse(LOCAL_QURAN_VOLUNTEERS_KEY),
    quranReports: safeParse(LOCAL_QURAN_REPORTS_KEY),
    reunionSettings: safeParse(LOCAL_REUNION_SETTINGS_KEY),
    reunionAttendees: safeParse(LOCAL_REUNION_ATTENDEES_KEY),
    resemblanceVotes: safeParse(LOCAL_RESEMBLANCE_VOTES_KEY),
    charitySettings: safeParse(LOCAL_CHARITY_SETTINGS_KEY),
    charityMembers: safeParse(LOCAL_CHARITY_MEMBERS_KEY),
    charityTransactions: safeParse(LOCAL_CHARITY_TX_KEY),
    charityLoans: safeParse(LOCAL_CHARITY_LOANS_KEY),
    communityAdsSettings: safeParse(LOCAL_COMMUNITY_ADS_SETTINGS_KEY),
    communityAds: safeParse(LOCAL_COMMUNITY_ADS_KEY),
  };

  let token = '';
  try {
    token = sessionStorage.getItem('shajareh_admin_session_token_v1') || '';
  } catch {}

  try {
    const res = await fetch(resolvePhpRelayPath('/api/cloud-relay.php?action=import_backup'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({
        payload: backupPayload,
        ...(params.superPasscode ? { superPasscode: params.superPasscode } : {}),
      }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok) {
      return {
        ok: false,
        error: data?.error || `HTTP ${res.status}`,
      };
    }
    activateDedicatedHostMysqlMode();
    await fetchCloudSnapshotViaRelay({ force: true, includeProposals: true }).catch(() => {});
    return {
      ok: true,
      counts: data.counts,
    };
  } catch (e: any) {
    return {
      ok: false,
      error: e?.message || 'خطا در برقراری ارتباط با فایل PHP هاست',
    };
  }
}

export async function configureHostMysqlDatabase(params: {
  dbHost?: string;
  dbPort?: number;
  dbName: string;
  dbUser: string;
  dbPass: string;
  superPasscode?: string;
}): Promise<{ ok: boolean; error?: string }> {
  if (typeof window === 'undefined') return { ok: false, error: 'Unsupported context' };
  let token = '';
  try {
    token = sessionStorage.getItem('shajareh_admin_session_token_v1') || '';
  } catch {}
  try {
    const res = await fetch(resolvePhpRelayPath('/api/cloud-relay.php?action=save_mysql_config'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({
        dbHost: (params.dbHost || 'localhost').trim() || 'localhost',
        dbPort: Number(params.dbPort || 3306) || 3306,
        dbName: params.dbName.trim(),
        dbUser: params.dbUser.trim(),
        dbPass: params.dbPass || '',
        ...(params.superPasscode ? { superPasscode: params.superPasscode } : {}),
      }),
    });
    const text = await res.text();
    let data: any = null;
    try {
      data = JSON.parse(text);
    } catch {
      return {
        ok: false,
        error: 'فایل PHP سرور هنوز روی این دامنه آپلود نشده است. ابتدا دکمه «دانلود فایل ZIP آماده آپلود روی هاست» را بزنید و روی هاست اکسترکت کنید.',
      };
    }
    if (!res.ok || !data?.ok) {
      return {
        ok: false,
        error: data?.error || `HTTP ${res.status}`,
      };
    }
    activateDedicatedHostMysqlMode();
    return { ok: true };
  } catch (e: any) {
    return {
      ok: false,
      error: e?.message || 'خطا در برقراری ارتباط با فایل PHP هاست',
    };
  }
}

export async function downloadHostReadyZipPackage(params: {
  mode?: 'full' | 'upgrade';
  dbHost?: string;
  dbPort?: number;
  dbName?: string;
  dbUser?: string;
  dbPass?: string;
  superPasscode?: string;
}): Promise<{ ok: boolean; includedDbConfig?: boolean; mode?: 'full' | 'upgrade'; filename?: string; error?: string }> {
  if (typeof window === 'undefined') return { ok: false, error: 'Unsupported context' };
  let token = '';
  try {
    token = sessionStorage.getItem('shajareh_admin_session_token_v1') || '';
  } catch {}

  const mode: 'full' | 'upgrade' = params.mode === 'upgrade' ? 'upgrade' : 'full';
  const safeVersion = String(APP_VERSION || '').replace(/[^0-9A-Za-z._-]/g, '');
  const targetFilename =
    mode === 'upgrade'
      ? `shajareh-site-upgrade-only-${safeVersion}.zip`
      : `shajareh-host-ready-${safeVersion}.zip`;

  const bodyPayload = JSON.stringify({
    mode,
    dbHost: (params.dbHost || 'localhost').trim() || 'localhost',
    dbPort: Number(params.dbPort || 3306) || 3306,
    dbName: (params.dbName || '').trim(),
    dbUser: (params.dbUser || '').trim(),
    dbPass: params.dbPass || '',
    ...(params.superPasscode ? { superPasscode: params.superPasscode } : {}),
  });

  const tryDownloadFrom = async (url: string): Promise<'unsupported' | { ok: true } | { ok: false; error: string }> => {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: bodyPayload,
      });
      if (res.status === 404 || res.status === 405) {
        return 'unsupported';
      }
      const ctype = (res.headers.get('content-type') || '').toLowerCase();
      if (ctype.includes('text/html')) {
        return 'unsupported';
      }
      if (!res.ok || ctype.includes('application/json')) {
        const errJson = await res.json().catch(() => null);
        return { ok: false, error: errJson?.error || `HTTP ${res.status}` };
      }
      const blob = await res.blob();
      const dlUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = dlUrl;
      a.download = targetFilename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(dlUrl), 3000);
      return { ok: true };
    } catch (e: any) {
      return { ok: false, error: e?.message || 'خطا در دریافت فایل ZIP' };
    }
  };

  let result = await tryDownloadFrom('/api/host-package/download');
  if (result === 'unsupported' && !dedicatedHostMysqlActive && window.location.origin !== CLOUD_RUN_RELAY_ORIGIN) {
    result = await tryDownloadFrom(`${CLOUD_RUN_RELAY_ORIGIN}/api/host-package/download`);
  }
  if (result === 'unsupported') {
    return {
      ok: false,
      error:
        `سرویس ساخت آنلاین ZIP روی هاست PHP فعال نیست. اگر کد سایت را روی سیستم خودتان دارید، با دستور npm run build فایل آماده آپدیت در مسیر dist-update/shajareh-site-upgrade-only-${safeVersion}.zip ساخته می‌شود؛ کافی است همان فایل را روی هاست آپلود و Extract کنید.`,
    };
  }
  if (result.ok) {
    return {
      ok: true,
      mode,
      filename: targetFilename,
      includedDbConfig: mode === 'full' && Boolean((params.dbName || '').trim() && (params.dbUser || '').trim()),
    };
  }
  return result;
}

// ============================================================================
// Section Passcode Locks & Clan Charity Fund Sync
// ============================================================================

const LOCAL_PASSCODE_LOCKS_KEY = 'shajareh_passcode_locks_v1';
const CHARITY_SETTINGS_DOC_ID = 'charity_fund_settings';
const CHARITY_MEMBERS_COLLECTION = 'charity_fund_members';
const CHARITY_TRANSACTIONS_COLLECTION = 'charity_fund_transactions';
const CHARITY_LOANS_COLLECTION = 'charity_fund_loans';

const LOCAL_CHARITY_SETTINGS_KEY = 'shajareh_charity_settings_v1';
const LOCAL_CHARITY_MEMBERS_KEY = 'shajareh_charity_members_v1';
const LOCAL_CHARITY_TX_KEY = 'shajareh_charity_transactions_v1';
const LOCAL_CHARITY_LOANS_KEY = 'shajareh_charity_loans_v1';
const LOCAL_DELETED_CHARITY_MEMBERS_KEY = 'shajareh_deleted_charity_members_v1';
const LOCAL_DELETED_CHARITY_TX_KEY = 'shajareh_deleted_charity_tx_v1';
const LOCAL_DELETED_CHARITY_LOANS_KEY = 'shajareh_deleted_charity_loans_v1';

export function emitLocalPasscodeLocksUpdate(locks: PasscodeLocksMap): void {
  const clean: PasscodeLocksMap = {
    super: true,
    editor: locks?.editor !== false,
    privacy: locks?.privacy !== false,
    charity: locks?.charity !== false,
  };
  try {
    localStorage.setItem(LOCAL_PASSCODE_LOCKS_KEY, JSON.stringify(clean));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('shajareh-passcode-locks-updated', { detail: clean }));
    }
  } catch {}
}

export function getCachedPasscodeLocks(): PasscodeLocksMap {
  try {
    const raw = localStorage.getItem(LOCAL_PASSCODE_LOCKS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        super: true,
        editor: parsed?.editor !== false,
        privacy: parsed?.privacy !== false,
        charity: parsed?.charity !== false,
      };
    }
  } catch {}
  return { ...DEFAULT_PASSCODE_LOCKS };
}

const sharedPasscodeLocksSub = createSharedSubscription<PasscodeLocksMap>((emit) => {
  emit(getCachedPasscodeLocks());

  const onLocalUpdate = (e: any) => {
    if (e?.detail && typeof e.detail === 'object') {
      emit({
        super: true,
        editor: e.detail.editor !== false,
        privacy: e.detail.privacy !== false,
        charity: e.detail.charity !== false,
      });
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('shajareh-passcode-locks-updated', onLocalUpdate);
  }

  const unsubRelay = subscribeRelaySnapshots((snapshot) => {
    if (snapshot.passcodeLocks && typeof snapshot.passcodeLocks === 'object') {
      emitLocalPasscodeLocksUpdate(snapshot.passcodeLocks);
    }
  });

  let unsubFs: () => void = () => {};
  const detachFs = () => {
    try {
      unsubFs();
    } catch {}
    unsubFs = () => {};
  };

  if (!isDedicatedHostMysqlActive()) {
    try {
      const docRef = doc(db, FEATURES_CONFIG_COLLECTION, 'security_passcodes');
      unsubFs = attachDirectListener(() =>
        onSnapshot(
          docRef,
          (snap) => {
            if (isDedicatedHostMysqlActive()) return;
            if (snap.exists()) {
              const d = snap.data() || {};
              emitLocalPasscodeLocksUpdate({
                super: true,
                editor: d?.editor && typeof d.editor === 'object' ? d.editor.enabled !== false : true,
                privacy: d?.privacy && typeof d.privacy === 'object' ? d.privacy.enabled !== false : true,
                charity: d?.charity && typeof d.charity === 'object' ? d.charity.enabled !== false : true,
              });
            }
          },
          (error) => {
            if (!isFirestoreQuotaError(error)) {
              switchToServerRelayMode();
            }
          }
        )
      );
    } catch {}
  }

  const unsubHostMode = subscribeDedicatedHostMysqlStatus((active) => {
    if (active) {
      detachFs();
    }
  });

  return () => {
    unsubRelay();
    unsubHostMode();
    detachFs();
    if (typeof window !== 'undefined') {
      window.removeEventListener('shajareh-passcode-locks-updated', onLocalUpdate);
    }
  };
});

export function subscribeToPasscodeLocks(callback: (locks: PasscodeLocksMap) => void): () => void {
  return sharedPasscodeLocksSub(callback);
}

const stripCharityMemberSecrets = (raw: any, fallbackId?: string): CharityFundMember => {
  const { passwordHash: _ph, salt: _s, managerEncryptedPassword: _mep, recoveredPassword: _rp, ...rest } = raw || {};
  return { ...(rest as CharityFundMember), id: String(rest?.id || fallbackId || '') };
};

function normalizeCharitySettingsObj(raw?: Partial<CharityFundSettings> | null): CharityFundSettings {
  const desktopVis: CharityPublicReportVisibility = {
    ...DEFAULT_CHARITY_FUND_SETTINGS.publicReportSections,
    ...(raw?.publicReportSections || {}),
  };
  const mobileVis: CharityPublicReportVisibility = {
    ...desktopVis,
    ...(raw?.publicReportSectionsMobile || {}),
  };
  return {
    ...DEFAULT_CHARITY_FUND_SETTINGS,
    ...(raw || {}),
    publicReportSections: desktopVis,
    publicReportSectionsMobile: mobileVis,
  };
}

function getCachedCharitySettingsSafe(): CharityFundSettings {
  try {
    const raw = localStorage.getItem(LOCAL_CHARITY_SETTINGS_KEY);
    if (raw) {
      return normalizeCharitySettingsObj(JSON.parse(raw));
    }
  } catch {}
  return normalizeCharitySettingsObj(DEFAULT_CHARITY_FUND_SETTINGS);
}

const sanitizeCharityTxForPublicCache = (raw: any, docId?: string): CharityFundTransaction =>
  sanitizeCharityTransactionPublic(
    { ...(raw as CharityFundTransaction), id: String(raw?.id || docId || '') },
    getCachedCharitySettingsSafe()
  );

const sanitizeCharityLoanForPublicCache = (raw: any, docId?: string): CharityLoanRecord =>
  sanitizeCharityLoanPublic(
    { ...(raw as CharityLoanRecord), id: String(raw?.id || docId || '') },
    getCachedCharitySettingsSafe()
  );

const sharedCharitySettingsSub = createSharedSubscription<CharityFundSettings>((emit) => {
  let initial: CharityFundSettings = normalizeCharitySettingsObj(DEFAULT_CHARITY_FUND_SETTINGS);
  try {
    const cached = localStorage.getItem(LOCAL_CHARITY_SETTINGS_KEY);
    if (cached) {
      initial = normalizeCharitySettingsObj(JSON.parse(cached));
    }
  } catch {}
  emit(initial);

  const onLocal = (e: any) => {
    if (e?.detail && typeof e.detail === 'object') emit(normalizeCharitySettingsObj(e.detail));
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('charity-settings-updated', onLocal);
  }

  const mergeSaveEmit = (raw: Partial<CharityFundSettings>) => {
    const merged = normalizeCharitySettingsObj(raw);
    try {
      localStorage.setItem(LOCAL_CHARITY_SETTINGS_KEY, JSON.stringify(merged));
    } catch {}
    emit(merged);
  };

  const unsubRelay = subscribeRelaySnapshots((snapshot) => {
    if (snapshot.charitySettings) mergeSaveEmit(snapshot.charitySettings);
  });

  let unsubFs: () => void = () => {};
  try {
    const docRef = doc(db, FEATURES_CONFIG_COLLECTION, CHARITY_SETTINGS_DOC_ID);
    unsubFs = attachDirectListener(() =>
      onSnapshot(
        docRef,
        (snap) => {
          if (snap.exists()) {
            mergeSaveEmit(snap.data() as Partial<CharityFundSettings>);
          }
        },
        (error) => {
          if (!isFirestoreQuotaError(error)) switchToServerRelayMode();
        }
      )
    );
  } catch {}

  return () => {
    unsubRelay();
    unsubFs();
    if (typeof window !== 'undefined') {
      window.removeEventListener('charity-settings-updated', onLocal);
    }
  };
});

export function subscribeToCharityFundSettings(callback: (settings: CharityFundSettings) => void): () => void {
  return sharedCharitySettingsSub(callback);
}

export async function saveCharityFundSettingsToFirestore(settings: CharityFundSettings): Promise<boolean> {
  const normalized = normalizeCharitySettingsObj(settings);
  const cleanSettings: CharityFundSettings = deepSanitize({
    ...normalized,
    monthlyFeeAmount: Math.max(0, Math.floor(Number(normalized.monthlyFeeAmount) || 0)),
    annualFeeAmount: Math.max(0, Math.floor(Number(normalized.annualFeeAmount) || 0)),
  });
  try {
    localStorage.setItem(LOCAL_CHARITY_SETTINGS_KEY, JSON.stringify(cleanSettings));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('charity-settings-updated', { detail: cleanSettings }));
    }
  } catch {}

  try {
    await writeViaServerRelay('save_charity_settings', cleanSettings);
    return true;
  } catch (relayErr) {
    try {
      const docRef = doc(db, FEATURES_CONFIG_COLLECTION, CHARITY_SETTINGS_DOC_ID);
      await runWithDirectTimeout(
        () => setDoc(docRef, { ...cleanSettings, updatedAt: new Date().toISOString() }, { merge: true }),
        6000
      );
      void bumpRemoteDataRevision('save_charity_settings');
      return true;
    } catch {
      console.warn('Could not save charity settings:', relayErr);
      return false;
    }
  }
}

function createCharityCollectionSubscription<T extends { id: string }>(
  collectionName: string,
  localKey: string,
  deletedLocalKey: string,
  customEventName: string,
  snapshotPicker: (snap: CloudSnapshotPayload) => T[] | null | undefined,
  transformItem?: (raw: any, docId: string) => T
) {
  const sortList = (items: T[]): T[] =>
    [...items].sort((a: any, b: any) =>
      String(b?.createdAt || b?.joinedAt || '').localeCompare(String(a?.createdAt || a?.joinedAt || ''))
    );

  return createSharedSubscription<T[]>((emit) => {
    let initial: T[] = [];
    try {
      const cached = localStorage.getItem(localKey);
      if (cached) initial = sortList(JSON.parse(cached));
    } catch {}
    emit(initial);

    const onLocalUpdate = (e: any) => {
      if (Array.isArray(e?.detail)) emit(sortList(e.detail));
    };
    if (typeof window !== 'undefined') {
      window.addEventListener(customEventName, onLocalUpdate);
    }

    const mergeAndEmit = (remoteItems: T[]) => {
      let deletedSet = new Set<string>();
      try {
        const delStr = localStorage.getItem(deletedLocalKey);
        if (delStr) {
          const parsed = JSON.parse(delStr);
          if (Array.isArray(parsed)) deletedSet = new Set(parsed.map(String));
        }
      } catch {}
      const map = new Map<string, T>();
      for (const item of remoteItems) {
        if (item && item.id && !deletedSet.has(String(item.id))) {
          map.set(String(item.id), transformItem ? transformItem(item, item.id) : item);
        }
      }
      const merged = sortList(Array.from(map.values()));
      try {
        localStorage.setItem(localKey, JSON.stringify(merged));
      } catch {}
      emit(merged);
    };

    const unsubRelay = subscribeRelaySnapshots((snapshot) => {
      const arr = snapshotPicker(snapshot);
      if (Array.isArray(arr)) mergeAndEmit(arr);
    });

    let unsubFs: () => void = () => {};
    try {
      const colRef = collection(db, collectionName);
      unsubFs = attachDirectListener(() =>
        onSnapshot(
          colRef,
          (snap) => {
            const list: T[] = [];
            snap.forEach((d) => {
              const raw = d.data();
              list.push(transformItem ? transformItem(raw, d.id) : ({ ...(raw as T), id: (raw as any)?.id || d.id }));
            });
            mergeAndEmit(list);
          },
          (error) => {
            if (!isFirestoreQuotaError(error)) switchToServerRelayMode();
          }
        )
      );
    } catch {}

    return () => {
      unsubRelay();
      unsubFs();
      if (typeof window !== 'undefined') {
        window.removeEventListener(customEventName, onLocalUpdate);
      }
    };
  });
}

const sharedCharityMembersSub = createCharityCollectionSubscription<CharityFundMember>(
  CHARITY_MEMBERS_COLLECTION,
  LOCAL_CHARITY_MEMBERS_KEY,
  LOCAL_DELETED_CHARITY_MEMBERS_KEY,
  'charity-members-updated',
  (s) => s.charityMembers,
  stripCharityMemberSecrets
);

export function subscribeToCharityMembers(callback: (members: CharityFundMember[]) => void): () => void {
  return sharedCharityMembersSub(callback);
}

export function upsertLocalCharityMemberCache(member: CharityFundMember): void {
  const clean = stripCharityMemberSecrets(member, member.id);
  try {
    const existingStr = localStorage.getItem(LOCAL_CHARITY_MEMBERS_KEY);
    const list: CharityFundMember[] = existingStr ? JSON.parse(existingStr) : [];
    const idx = list.findIndex((m) => m.id === clean.id);
    if (idx >= 0) list[idx] = clean;
    else list.unshift(clean);
    localStorage.setItem(LOCAL_CHARITY_MEMBERS_KEY, JSON.stringify(list));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('charity-members-updated', { detail: list }));
    }
  } catch {}
}

export async function saveCharityMemberToFirestore(member: CharityFundMember): Promise<boolean> {
  const safeId = /^[a-zA-Z0-9_-]{3,80}$/.test(String(member.id || ''))
    ? String(member.id)
    : `cmem_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const cleanMember = deepSanitize(stripCharityMemberSecrets({ ...member, id: safeId }, safeId));
  upsertLocalCharityMemberCache(cleanMember);

  try {
    await writeViaServerRelay('save_charity_member', cleanMember);
    return true;
  } catch (e) {
    try {
      await runWithDirectTimeout(
        () => setDoc(doc(db, CHARITY_MEMBERS_COLLECTION, cleanMember.id), { ...cleanMember, updatedAt: new Date().toISOString() }, { merge: true }),
        6000
      );
      void bumpRemoteDataRevision('save_charity_member');
      return true;
    } catch {
      console.warn('Could not save charity member:', e);
      return false;
    }
  }
}

export async function deleteCharityMemberFromFirestore(memberId: string): Promise<boolean> {
  try {
    const existingStr = localStorage.getItem(LOCAL_CHARITY_MEMBERS_KEY);
    const list: CharityFundMember[] = existingStr ? JSON.parse(existingStr) : [];
    const filtered = list.filter((m) => m.id !== memberId);
    localStorage.setItem(LOCAL_CHARITY_MEMBERS_KEY, JSON.stringify(filtered));
    const delStr = localStorage.getItem(LOCAL_DELETED_CHARITY_MEMBERS_KEY);
    const delArr: string[] = delStr ? JSON.parse(delStr) : [];
    if (!delArr.includes(memberId)) {
      delArr.push(memberId);
      localStorage.setItem(LOCAL_DELETED_CHARITY_MEMBERS_KEY, JSON.stringify(delArr));
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('charity-members-updated', { detail: filtered }));
    }
  } catch {}

  try {
    await writeViaServerRelay('delete_charity_member', { id: memberId });
    return true;
  } catch {
    try {
      await runWithDirectTimeout(() => deleteDoc(doc(db, CHARITY_MEMBERS_COLLECTION, memberId)), 6000);
      void bumpRemoteDataRevision('delete_charity_member');
      return true;
    } catch {
      return false;
    }
  }
}

const sharedCharityTxSub = createCharityCollectionSubscription<CharityFundTransaction>(
  CHARITY_TRANSACTIONS_COLLECTION,
  LOCAL_CHARITY_TX_KEY,
  LOCAL_DELETED_CHARITY_TX_KEY,
  'charity-tx-updated',
  (s) => s.charityTransactions,
  sanitizeCharityTxForPublicCache
);

export function subscribeToCharityTransactions(callback: (txs: CharityFundTransaction[]) => void): () => void {
  return sharedCharityTxSub(callback);
}

export async function saveCharityTransactionToFirestore(tx: CharityFundTransaction): Promise<boolean> {
  const safeId = /^[a-zA-Z0-9_-]{3,80}$/.test(String(tx.id || ''))
    ? String(tx.id)
    : `ctx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const cleanTx: CharityFundTransaction = deepSanitize({
    ...tx,
    id: safeId,
    amount: Math.max(0, Math.floor(Number(tx.amount) || 0)),
  });

  try {
    const publicCachedTx = sanitizeCharityTxForPublicCache(cleanTx, cleanTx.id);
    const existingStr = localStorage.getItem(LOCAL_CHARITY_TX_KEY);
    const list: CharityFundTransaction[] = existingStr ? JSON.parse(existingStr) : [];
    const idx = list.findIndex((t) => t.id === cleanTx.id);
    if (idx >= 0) list[idx] = publicCachedTx;
    else list.unshift(publicCachedTx);
    localStorage.setItem(LOCAL_CHARITY_TX_KEY, JSON.stringify(list));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('charity-tx-updated', { detail: list }));
    }
  } catch {}

  try {
    await writeViaServerRelay('save_charity_transaction', cleanTx);
    return true;
  } catch {
    try {
      await runWithDirectTimeout(
        () => setDoc(doc(db, CHARITY_TRANSACTIONS_COLLECTION, cleanTx.id), { ...cleanTx, updatedAt: new Date().toISOString() }, { merge: true }),
        6000
      );
      void bumpRemoteDataRevision('save_charity_transaction');
      return true;
    } catch {
      return false;
    }
  }
}

export async function deleteCharityTransactionFromFirestore(txId: string): Promise<boolean> {
  try {
    const existingStr = localStorage.getItem(LOCAL_CHARITY_TX_KEY);
    const list: CharityFundTransaction[] = existingStr ? JSON.parse(existingStr) : [];
    const filtered = list.filter((t) => t.id !== txId);
    localStorage.setItem(LOCAL_CHARITY_TX_KEY, JSON.stringify(filtered));
    const delStr = localStorage.getItem(LOCAL_DELETED_CHARITY_TX_KEY);
    const delArr: string[] = delStr ? JSON.parse(delStr) : [];
    if (!delArr.includes(txId)) {
      delArr.push(txId);
      localStorage.setItem(LOCAL_DELETED_CHARITY_TX_KEY, JSON.stringify(delArr));
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('charity-tx-updated', { detail: filtered }));
    }
  } catch {}

  try {
    await writeViaServerRelay('delete_charity_transaction', { id: txId });
    return true;
  } catch {
    try {
      await runWithDirectTimeout(() => deleteDoc(doc(db, CHARITY_TRANSACTIONS_COLLECTION, txId)), 6000);
      void bumpRemoteDataRevision('delete_charity_transaction');
      return true;
    } catch {
      return false;
    }
  }
}

const sharedCharityLoansSub = createCharityCollectionSubscription<CharityLoanRecord>(
  CHARITY_LOANS_COLLECTION,
  LOCAL_CHARITY_LOANS_KEY,
  LOCAL_DELETED_CHARITY_LOANS_KEY,
  'charity-loans-updated',
  (s) => s.charityLoans,
  sanitizeCharityLoanForPublicCache
);

export function subscribeToCharityLoans(callback: (loans: CharityLoanRecord[]) => void): () => void {
  return sharedCharityLoansSub(callback);
}

export async function saveCharityLoanToFirestore(loan: CharityLoanRecord): Promise<boolean> {
  const safeId = /^[a-zA-Z0-9_-]{3,80}$/.test(String(loan.id || ''))
    ? String(loan.id)
    : `cloan_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const cleanLoan: CharityLoanRecord = deepSanitize({
    ...loan,
    id: safeId,
    principalAmount: Math.max(0, Math.floor(Number(loan.principalAmount) || 0)),
    paidAmount: Math.max(0, Math.floor(Number(loan.paidAmount) || 0)),
    installmentCount: Math.max(1, Math.min(240, Math.floor(Number(loan.installmentCount) || 12))),
    monthlyInstallmentAmount: Math.max(0, Math.floor(Number(loan.monthlyInstallmentAmount) || 0)),
  });

  try {
    const publicCachedLoan = sanitizeCharityLoanForPublicCache(cleanLoan, cleanLoan.id);
    const existingStr = localStorage.getItem(LOCAL_CHARITY_LOANS_KEY);
    const list: CharityLoanRecord[] = existingStr ? JSON.parse(existingStr) : [];
    const idx = list.findIndex((l) => l.id === cleanLoan.id);
    if (idx >= 0) list[idx] = publicCachedLoan;
    else list.unshift(publicCachedLoan);
    localStorage.setItem(LOCAL_CHARITY_LOANS_KEY, JSON.stringify(list));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('charity-loans-updated', { detail: list }));
    }
  } catch {}

  try {
    await writeViaServerRelay('save_charity_loan', cleanLoan);
    return true;
  } catch {
    try {
      await runWithDirectTimeout(
        () => setDoc(doc(db, CHARITY_LOANS_COLLECTION, cleanLoan.id), { ...cleanLoan, updatedAt: new Date().toISOString() }, { merge: true }),
        6000
      );
      void bumpRemoteDataRevision('save_charity_loan');
      return true;
    } catch {
      return false;
    }
  }
}

export async function deleteCharityLoanFromFirestore(loanId: string): Promise<boolean> {
  try {
    const existingStr = localStorage.getItem(LOCAL_CHARITY_LOANS_KEY);
    const list: CharityLoanRecord[] = existingStr ? JSON.parse(existingStr) : [];
    const filtered = list.filter((l) => l.id !== loanId);
    localStorage.setItem(LOCAL_CHARITY_LOANS_KEY, JSON.stringify(filtered));
    const delStr = localStorage.getItem(LOCAL_DELETED_CHARITY_LOANS_KEY);
    const delArr: string[] = delStr ? JSON.parse(delStr) : [];
    if (!delArr.includes(loanId)) {
      delArr.push(loanId);
      localStorage.setItem(LOCAL_DELETED_CHARITY_LOANS_KEY, JSON.stringify(delArr));
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('charity-loans-updated', { detail: filtered }));
    }
  } catch {}

  try {
    await writeViaServerRelay('delete_charity_loan', { id: loanId });
    return true;
  } catch {
    try {
      await runWithDirectTimeout(() => deleteDoc(doc(db, CHARITY_LOANS_COLLECTION, loanId)), 6000);
      void bumpRemoteDataRevision('delete_charity_loan');
      return true;
    } catch {
      return false;
    }
  }
}

export interface AuthorizedCharityRecordsPayload {
  ok: boolean;
  scope: 'manager' | 'member';
  charityTransactions: CharityFundTransaction[];
  charityLoans: CharityLoanRecord[];
  charityMemberCredentials?: CharityMemberCredentialEntry[];
}

export async function fetchAuthorizedCharityRecords(token: string): Promise<AuthorizedCharityRecordsPayload | null> {
  if (!token || typeof window === 'undefined') return null;
  const headers = {
    Authorization: `Bearer ${token}`,
    'Cache-Control': 'no-cache, no-store, must-revalidate',
    Pragma: 'no-cache',
  };

  if (!sameOriginNodeApiUnsupported) {
    try {
      const res = await fetchJsonWithTimeout(`/api/charity/authorized-records?t=${Date.now()}`, { cache: 'no-store', headers }, 9000);
      if (res) {
        if (res.status === 404 || res.status === 405 || !res.json) {
          sameOriginNodeApiUnsupported = true;
        } else if (res.json?.ok) {
          return res.json as AuthorizedCharityRecordsPayload;
        } else if (res.status === 401 || res.status === 403) {
          return null;
        }
      }
    } catch {}
  }

  if (!sameOriginPhpRelayUnsupported) {
    try {
      const res = await fetchJsonWithTimeout(resolvePhpRelayPath(`/api/cloud-relay.php?action=charity_authorized_records&t=${Date.now()}`), { cache: 'no-store', headers }, 9000);
      if (res) {
        if (res.status === 404 || res.status === 405 || !res.json || typeof res.json.ok !== 'boolean') {
          if (!dedicatedHostMysqlActive) sameOriginPhpRelayUnsupported = true;
        } else if (res.json?.ok) {
          return res.json as AuthorizedCharityRecordsPayload;
        } else if (res.status === 401 || res.status === 403) {
          return null;
        }
      }
    } catch {}
  }

  if (!dedicatedHostMysqlActive && window.location.origin !== CLOUD_RUN_RELAY_ORIGIN) {
    try {
      const res = await fetchJsonWithTimeout(`${CLOUD_RUN_RELAY_ORIGIN}/api/charity/authorized-records?t=${Date.now()}`, { cache: 'no-store', headers }, 10000);
      if (res?.json?.ok) {
        return res.json as AuthorizedCharityRecordsPayload;
      }
    } catch {}
  }

  return null;
}

// ==========================================
// Community Ads ("تبلیغات شما") Persistence & Real-time Sync
// ==========================================

const COMMUNITY_ADS_COLLECTION = 'community_ads';
const COMMUNITY_ADS_SETTINGS_DOC_ID = 'community_ads_settings';
const LOCAL_COMMUNITY_ADS_SETTINGS_KEY = 'shajareh_community_ads_settings_v1';
const LOCAL_COMMUNITY_ADS_KEY = 'shajareh_community_ads_v1';
const LOCAL_DELETED_COMMUNITY_ADS_KEY = 'shajareh_deleted_community_ads_v1';

function normalizeCommunityAdsSettingsObj(raw?: Partial<CommunityAdsSettings> | null): CommunityAdsSettings {
  const merged = {
    ...DEFAULT_COMMUNITY_ADS_SETTINGS,
    ...(raw && typeof raw === 'object' ? raw : {}),
  };
  const parsedMax = Number(merged.maxDisplayedAds);
  const maxDisplayedAds =
    Number.isFinite(parsedMax) && parsedMax >= 1 ? Math.min(50, Math.floor(parsedMax)) : 3;
  return {
    ...merged,
    sectionTitle: String(merged.sectionTitle || DEFAULT_COMMUNITY_ADS_SETTINGS.sectionTitle).trim() || 'تبلیغات شما',
    sectionSubtitle: String(merged.sectionSubtitle ?? DEFAULT_COMMUNITY_ADS_SETTINGS.sectionSubtitle).trim(),
    maxDisplayedAds,
    enableGoogleSeo: merged.enableGoogleSeo !== false,
    allowImageAds: merged.allowImageAds !== false,
    allowAudioAds: merged.allowAudioAds !== false,
    allowVideoAds: merged.allowVideoAds !== false,
    showAdvertiserContact: merged.showAdvertiserContact !== false,
    showCategoryFilter: merged.showCategoryFilter !== false,
    showTreeMemberBadge: merged.showTreeMemberBadge !== false,
    layoutStyle: merged.layoutStyle === 'carousel' ? 'carousel' : 'grid',
  };
}

function sortCommunityAds(list: CommunityAd[]): CommunityAd[] {
  return [...list].sort((a, b) => {
    const featDiff = (b.isFeatured ? 1 : 0) - (a.isFeatured ? 1 : 0);
    if (featDiff !== 0) return featDiff;
    const orderA = typeof a.sortOrder === 'number' && Number.isFinite(a.sortOrder) ? a.sortOrder : 9999;
    const orderB = typeof b.sortOrder === 'number' && Number.isFinite(b.sortOrder) ? b.sortOrder : 9999;
    if (orderA !== orderB) return orderA - orderB;
    return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
  });
}

const sharedCommunityAdsSettingsSub = createSharedSubscription<CommunityAdsSettings>((emit) => {
  let initial: CommunityAdsSettings = normalizeCommunityAdsSettingsObj(DEFAULT_COMMUNITY_ADS_SETTINGS);
  try {
    const cached = localStorage.getItem(LOCAL_COMMUNITY_ADS_SETTINGS_KEY);
    if (cached) initial = normalizeCommunityAdsSettingsObj(JSON.parse(cached));
  } catch {}
  emit(initial);

  const onLocal = (e: any) => {
    if (e?.detail && typeof e.detail === 'object') {
      emit(normalizeCommunityAdsSettingsObj(e.detail));
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('community-ads-settings-updated', onLocal);
  }

  const mergeSaveEmit = (raw: Partial<CommunityAdsSettings>) => {
    const merged = normalizeCommunityAdsSettingsObj(raw);
    try {
      localStorage.setItem(LOCAL_COMMUNITY_ADS_SETTINGS_KEY, JSON.stringify(merged));
    } catch {}
    emit(merged);
  };

  const unsubRelay = subscribeRelaySnapshots((snapshot) => {
    if (snapshot.communityAdsSettings) mergeSaveEmit(snapshot.communityAdsSettings);
  });

  let unsubFs: () => void = () => {};
  try {
    const docRef = doc(db, FEATURES_CONFIG_COLLECTION, COMMUNITY_ADS_SETTINGS_DOC_ID);
    unsubFs = attachDirectListener(() =>
      onSnapshot(
        docRef,
        (snap) => {
          if (snap.exists()) {
            mergeSaveEmit(snap.data() as Partial<CommunityAdsSettings>);
          }
        },
        (error) => {
          if (!isFirestoreQuotaError(error)) switchToServerRelayMode();
        }
      )
    );
  } catch {}

  return () => {
    unsubRelay();
    unsubFs();
    if (typeof window !== 'undefined') {
      window.removeEventListener('community-ads-settings-updated', onLocal);
    }
  };
});

export function subscribeToCommunityAdsSettings(
  callback: (settings: CommunityAdsSettings) => void
): () => void {
  return sharedCommunityAdsSettingsSub(callback);
}

export async function saveCommunityAdsSettingsToFirestore(
  settings: CommunityAdsSettings,
  onError?: (message: string) => void
): Promise<boolean> {
  const cleanSettings: CommunityAdsSettings = deepSanitize({
    ...normalizeCommunityAdsSettingsObj(settings),
    updatedAt: new Date().toISOString(),
  });
  try {
    localStorage.setItem(LOCAL_COMMUNITY_ADS_SETTINGS_KEY, JSON.stringify(cleanSettings));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('community-ads-settings-updated', { detail: cleanSettings }));
    }
  } catch {}

  try {
    await writeViaServerRelay('save_community_ads_settings', cleanSettings);
    return true;
  } catch (relayErr: any) {
    if (relayErr?.nonRetryable) {
      const msg = String(relayErr?.message || 'درخواست نامعتبر است.');
      if (onError) onError(msg);
      return false;
    }
    try {
      const docRef = doc(db, FEATURES_CONFIG_COLLECTION, COMMUNITY_ADS_SETTINGS_DOC_ID);
      await runWithDirectTimeout(() => setDoc(docRef, cleanSettings, { merge: true }), 6000);
      void bumpRemoteDataRevision('save_community_ads_settings');
      return true;
    } catch (fsErr: any) {
      const msg = String(relayErr?.message || fsErr?.message || 'خطای اتصال به سرور');
      console.warn('Could not save community ads settings:', relayErr, fsErr);
      if (onError) onError(msg);
      return false;
    }
  }
}

const sharedCommunityAdsSub = createSharedSubscription<CommunityAd[]>((emit) => {
  const getDeleted = (): Set<string> => {
    try {
      const raw = localStorage.getItem(LOCAL_DELETED_COMMUNITY_ADS_KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) return new Set(arr.map(String));
      }
    } catch {}
    return new Set();
  };

  let initial: CommunityAd[] = [];
  try {
    const cached = localStorage.getItem(LOCAL_COMMUNITY_ADS_KEY);
    if (cached) {
      const deleted = getDeleted();
      const parsed = JSON.parse(cached);
      if (Array.isArray(parsed)) {
        initial = sortCommunityAds(parsed.filter((a: any) => a?.id && !deleted.has(String(a.id))));
      }
    }
  } catch {}
  emit(initial);

  const onLocal = (e: any) => {
    if (Array.isArray(e?.detail)) {
      emit(sortCommunityAds(e.detail));
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('community-ads-updated', onLocal);
  }

  const persistAndEmit = (items: CommunityAd[]) => {
    const deleted = getDeleted();
    const cleaned = sortCommunityAds(items.filter((a) => a?.id && !deleted.has(String(a.id))));
    try {
      localStorage.setItem(LOCAL_COMMUNITY_ADS_KEY, JSON.stringify(cleaned));
    } catch {}
    emit(cleaned);
  };

  const unsubRelay = subscribeRelaySnapshots((snapshot) => {
    if (Array.isArray(snapshot.communityAds)) {
      persistAndEmit(snapshot.communityAds);
    }
  });

  let unsubFs: () => void = () => {};
  try {
    const colRef = collection(db, COMMUNITY_ADS_COLLECTION);
    unsubFs = attachDirectListener(() =>
      onSnapshot(
        colRef,
        (snap) => {
          const rows: CommunityAd[] = [];
          snap.forEach((d) => {
            const data = d.data() as CommunityAd;
            rows.push({ ...data, id: data?.id || d.id });
          });
          persistAndEmit(rows);
        },
        (error) => {
          if (!isFirestoreQuotaError(error)) switchToServerRelayMode();
        }
      )
    );
  } catch {}

  return () => {
    unsubRelay();
    unsubFs();
    if (typeof window !== 'undefined') {
      window.removeEventListener('community-ads-updated', onLocal);
    }
  };
});

export function subscribeToCommunityAds(callback: (ads: CommunityAd[]) => void): () => void {
  return sharedCommunityAdsSub(callback);
}

export async function saveCommunityAdToFirestore(
  ad: CommunityAd,
  onError?: (message: string) => void
): Promise<boolean> {
  const nowIso = new Date().toISOString();
  const cleanAd: CommunityAd = deepSanitize({
    ...ad,
    id: String(ad.id || `ad_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`),
    title: String(ad.title || '').trim().slice(0, 140),
    description: String(ad.description || '').trim().slice(0, 1200),
    advertiserName: String(ad.advertiserName || '').trim().slice(0, 140),
    createdAt: ad.createdAt || nowIso,
    updatedAt: nowIso,
  });

  try {
    const rawDel = localStorage.getItem(LOCAL_DELETED_COMMUNITY_ADS_KEY);
    if (rawDel) {
      const nextDel = (JSON.parse(rawDel) as string[]).filter((id) => id !== cleanAd.id);
      localStorage.setItem(LOCAL_DELETED_COMMUNITY_ADS_KEY, JSON.stringify(nextDel));
    }
    const existingStr = localStorage.getItem(LOCAL_COMMUNITY_ADS_KEY);
    const list: CommunityAd[] = existingStr ? JSON.parse(existingStr) : [];
    const idx = list.findIndex((item) => item.id === cleanAd.id);
    if (idx >= 0) list[idx] = cleanAd;
    else list.unshift(cleanAd);
    const sorted = sortCommunityAds(list);
    localStorage.setItem(LOCAL_COMMUNITY_ADS_KEY, JSON.stringify(sorted));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('community-ads-updated', { detail: sorted }));
    }
  } catch {}

  try {
    await writeViaServerRelay('save_community_ad', cleanAd);
    return true;
  } catch (relayErr: any) {
    if (relayErr?.nonRetryable) {
      const msg = String(relayErr?.message || 'درخواست نامعتبر است.');
      if (onError) onError(msg);
      return false;
    }
    try {
      const docRef = doc(db, COMMUNITY_ADS_COLLECTION, cleanAd.id);
      await runWithDirectTimeout(() => setDoc(docRef, cleanAd, { merge: true }), 6000);
      void bumpRemoteDataRevision('save_community_ad');
      return true;
    } catch (fsErr: any) {
      const msg = String(relayErr?.message || fsErr?.message || 'خطای اتصال به سرور');
      console.warn('Could not save community ad:', relayErr, fsErr);
      if (onError) onError(msg);
      return false;
    }
  }
}

export async function deleteCommunityAdFromFirestore(
  adId: string,
  onError?: (message: string) => void
): Promise<boolean> {
  const safeId = String(adId || '').trim();
  if (!safeId) return false;
  try {
    const rawDel = localStorage.getItem(LOCAL_DELETED_COMMUNITY_ADS_KEY);
    const delSet = new Set<string>(rawDel ? JSON.parse(rawDel) : []);
    delSet.add(safeId);
    localStorage.setItem(LOCAL_DELETED_COMMUNITY_ADS_KEY, JSON.stringify(Array.from(delSet).slice(-300)));

    const existingStr = localStorage.getItem(LOCAL_COMMUNITY_ADS_KEY);
    const list: CommunityAd[] = existingStr ? JSON.parse(existingStr) : [];
    const filtered = list.filter((item) => item.id !== safeId);
    localStorage.setItem(LOCAL_COMMUNITY_ADS_KEY, JSON.stringify(filtered));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('community-ads-updated', { detail: filtered }));
    }
  } catch {}

  try {
    await writeViaServerRelay('delete_community_ad', { id: safeId });
    return true;
  } catch (relayErr: any) {
    if (relayErr?.nonRetryable) {
      const msg = String(relayErr?.message || 'درخواست نامعتبر است.');
      if (onError) onError(msg);
      return false;
    }
    try {
      const docRef = doc(db, COMMUNITY_ADS_COLLECTION, safeId);
      await runWithDirectTimeout(() => deleteDoc(docRef), 6000);
      void bumpRemoteDataRevision('delete_community_ad');
      return true;
    } catch (fsErr: any) {
      const msg = String(relayErr?.message || fsErr?.message || 'خطای اتصال به سرور');
      console.warn('Could not delete community ad:', relayErr, fsErr);
      if (onError) onError(msg);
      return false;
    }
  }
}






