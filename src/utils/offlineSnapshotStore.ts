import { FamilyMember } from '../types';
import { APP_VERSION } from '../version';

const DB_NAME = 'sediqi_offline_vault_v1';
const DB_VERSION = 1;
const STORE_NAME = 'snapshots';
const MEMBERS_RECORD_KEY = 'members_snapshot';
const META_LOCAL_STORAGE_KEY = 'shajareh_offline_meta_v1';
const AVATAR_CACHE_NAME = 'family-avatars-offline-v1';

export type OfflineSnapshotSource = 'cloud' | 'relay' | 'initial' | 'local';

export interface OfflineVaultMeta {
  updatedAt: string;
  memberCount: number;
  appVersion: string;
  source: OfflineSnapshotSource;
}

export interface OfflineVaultSnapshot {
  members: Record<string, FamilyMember>;
  meta: OfflineVaultMeta;
}

function openVaultDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window) || !window.indexedDB) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open offline vault'));
  });
}

export function getStoredOfflineMeta(): OfflineVaultMeta | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(META_LOCAL_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.updatedAt === 'string') {
      return parsed as OfflineVaultMeta;
    }
  } catch {}
  return null;
}

function setStoredOfflineMeta(meta: OfflineVaultMeta): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(META_LOCAL_STORAGE_KEY, JSON.stringify(meta));
  } catch {}
}

export async function saveOfflineMembersSnapshot(
  members: Record<string, FamilyMember>,
  source: OfflineSnapshotSource = 'cloud'
): Promise<OfflineVaultMeta> {
  const memberCount = Object.keys(members || {}).length;
  const meta: OfflineVaultMeta = {
    updatedAt: new Date().toISOString(),
    memberCount,
    appVersion: APP_VERSION,
    source,
  };

  setStoredOfflineMeta(meta);

  try {
    const db = await openVaultDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put({ members, meta } as OfflineVaultSnapshot, MEMBERS_RECORD_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('IndexedDB write failed'));
    });
    db.close();
  } catch (err) {
    console.warn('[OfflineVault] IndexedDB save skipped:', err);
  }

  return meta;
}

export async function loadOfflineMembersSnapshot(): Promise<OfflineVaultSnapshot | null> {
  try {
    const db = await openVaultDB();
    const result = await new Promise<OfflineVaultSnapshot | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(MEMBERS_RECORD_KEY);
      req.onsuccess = () => resolve((req.result as OfflineVaultSnapshot) || null);
      req.onerror = () => reject(req.error || new Error('IndexedDB read failed'));
    });
    db.close();
    if (result && result.members && Object.keys(result.members).length > 0) {
      if (result.meta) setStoredOfflineMeta(result.meta);
      return result;
    }
  } catch (err) {
    console.warn('[OfflineVault] IndexedDB read notice:', err);
  }
  return null;
}

export async function precacheMemberAvatars(members: Record<string, FamilyMember>): Promise<number> {
  if (typeof window === 'undefined' || !('caches' in window)) return 0;
  try {
    const urls = new Set<string>();
    Object.values(members || {}).forEach((m) => {
      if (!m || typeof m.avatar !== 'string') return;
      const src = m.avatar.trim();
      if (src.startsWith('http://') || src.startsWith('https://') || src.startsWith('/')) {
        urls.add(src);
      }
    });

    if (urls.size === 0) return 0;

    const cache = await window.caches.open(AVATAR_CACHE_NAME);
    const list = Array.from(urls).slice(0, 120);
    let cachedCount = 0;

    await Promise.all(
      list.map(async (url) => {
        try {
          const existing = await cache.match(url);
          if (existing) {
            cachedCount++;
            return;
          }
          const resp = await fetch(url, { mode: 'cors', credentials: 'omit' }).catch(() => null);
          if (resp && resp.ok) {
            await cache.put(url, resp);
            cachedCount++;
          }
        } catch {}
      })
    );

    return cachedCount;
  } catch {
    return 0;
  }
}

export async function estimateOfflineCacheSummary(): Promise<{
  cacheEntries: number;
  storageUsedMB: string | null;
}> {
  let cacheEntries = 0;
  let storageUsedMB: string | null = null;

  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const names = await window.caches.keys();
      for (const name of names) {
        const cache = await window.caches.open(name);
        const keys = await cache.keys();
        cacheEntries += keys.length;
      }
    } catch {}
  }

  if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.estimate) {
    try {
      const est = await navigator.storage.estimate();
      if (typeof est.usage === 'number' && est.usage > 0) {
        storageUsedMB = (est.usage / (1024 * 1024)).toFixed(1);
      }
    } catch {}
  }

  return { cacheEntries, storageUsedMB };
}
