import {
  DEFAULT_REGIONAL_BRANCHES,
  RegionalBranch,
  RegionalBranchCemeteryMeta,
  RegionalBranchCemeteryPin,
  RegionalBranchModule,
} from '../types';
import { fetchBackendWithPhpFallback } from './platformApi';
import { isDedicatedHostMysqlActive } from '../firebase';
import { getStoredAdminToken, setStoredAdminToken } from './sectionSecurity';

const BRANCHES_CACHE_KEY = 'seddiqi_regional_branches_v1';
const ACTIVE_BRANCH_PREFIX = 'seddiqi_active_branch_';
const BRANCH_MANAGER_TOKEN_PREFIX = 'seddiqi_branch_mgr_tok_';

type BranchListener = (branches: RegionalBranch[]) => void;
const listeners = new Set<BranchListener>();
let memoryBranches: RegionalBranch[] | null = null;
let inFlightLoad: Promise<RegionalBranch[]> | null = null;

function readCachedBranches(): RegionalBranch[] {
  if (memoryBranches) return memoryBranches;
  try {
    const raw = localStorage.getItem(BRANCHES_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        memoryBranches = ensureDefaultBranches(parsed);
        return memoryBranches;
      }
    }
  } catch {}
  return ensureDefaultBranches([]);
}

function writeCachedBranches(list: RegionalBranch[]) {
  const normalized = ensureDefaultBranches(list);
  memoryBranches = normalized;
  try {
    localStorage.setItem(BRANCHES_CACHE_KEY, JSON.stringify(normalized));
  } catch {}
  listeners.forEach((fn) => {
    try {
      fn(normalized);
    } catch {}
  });
}

export function ensureDefaultBranches(list: RegionalBranch[]): RegionalBranch[] {
  const mods: RegionalBranchModule[] = ['charity', 'quran', 'cemetery'];
  const out: RegionalBranch[] = [];
  for (const mod of mods) {
    out.push({ ...DEFAULT_REGIONAL_BRANCHES[mod] });
    for (const b of list) {
      if (b && b.module === mod && b.id && b.id !== 'karian') {
        out.push({
          ...b,
          title: (b.title || '').trim() || buildDefaultBranchTitle(mod, b.cityName || b.id),
          isDefault: false,
        });
      }
    }
  }
  return out;
}

export function buildDefaultBranchTitle(module: RegionalBranchModule, cityName: string): string {
  const clean = cityName.trim();
  if (!clean) return DEFAULT_REGIONAL_BRANCHES[module].title;
  if (module === 'charity') return `صندوق خیریه و قرض‌الحسنه ${clean}`;
  if (module === 'quran') return `محفل هفتگی قرآن‌خوانی ${clean}`;
  return `آرامستان و مزار درگذشتگان ${clean}`;
}

export function getLocalizedBranchTitle(branch: RegionalBranch, language: 'fa' | 'ar' | 'en'): string {
  if (language === 'ar' && branch.titleAr) return branch.titleAr;
  if (language === 'en' && branch.titleEn) return branch.titleEn;
  return branch.title || buildDefaultBranchTitle(branch.module, branch.cityName);
}

export function getBranchesForModule(all: RegionalBranch[], module: RegionalBranchModule): RegionalBranch[] {
  const filtered = all.filter((b) => b.module === module);
  if (!filtered.some((b) => b.id === 'karian')) {
    return [{ ...DEFAULT_REGIONAL_BRANCHES[module] }, ...filtered];
  }
  return filtered;
}

export function getActiveBranchId(module: RegionalBranchModule): string {
  try {
    const val = localStorage.getItem(`${ACTIVE_BRANCH_PREFIX}${module}`);
    return val && val.trim() ? val.trim() : 'karian';
  } catch {
    return 'karian';
  }
}

export function setActiveBranchId(module: RegionalBranchModule, branchId: string): void {
  try {
    localStorage.setItem(`${ACTIVE_BRANCH_PREFIX}${module}`, branchId || 'karian');
  } catch {}
}

export function getBranchManagerToken(module: RegionalBranchModule, branchId: string): string {
  const key = `${BRANCH_MANAGER_TOKEN_PREFIX}${module}__${branchId}`;
  try {
    return sessionStorage.getItem(key) || localStorage.getItem(key) || '';
  } catch {
    return '';
  }
}

export function setBranchManagerToken(
  module: RegionalBranchModule,
  branchId: string,
  token: string
): void {
  const key = `${BRANCH_MANAGER_TOKEN_PREFIX}${module}__${branchId}`;
  try {
    if (token) {
      sessionStorage.setItem(key, token);
      localStorage.setItem(key, token);
    } else {
      sessionStorage.removeItem(key);
      localStorage.removeItem(key);
    }
  } catch {}
}

function getEffectiveToken(module: RegionalBranchModule, branchId: string): string {
  return getBranchManagerToken(module, branchId) || getStoredAdminToken() || '';
}

export function subscribeRegionalBranches(listener: BranchListener): () => void {
  listeners.add(listener);
  listener(readCachedBranches());
  void fetchRegionalBranches();
  return () => {
    listeners.delete(listener);
  };
}

export async function fetchRegionalBranches(force = false): Promise<RegionalBranch[]> {
  if (inFlightLoad && !force) return inFlightLoad;
  const run = async (): Promise<RegionalBranch[]> => {
    try {
      const preferPhp = isDedicatedHostMysqlActive();
      const res = await fetchBackendWithPhpFallback(
        '/api/branches',
        `branches_list&_t=${Date.now()}`,
        { method: 'GET', cache: 'no-store' },
        8000,
        preferPhp
      );
      if (res.ok) {
        const data = await res.json();
        if (data?.ok && Array.isArray(data.branches)) {
          writeCachedBranches(data.branches);
          return readCachedBranches();
        }
      }
    } catch {}
    return readCachedBranches();
  };
  inFlightLoad = run().finally(() => {
    inFlightLoad = null;
  });
  return inFlightLoad;
}

export interface SaveBranchPayload {
  id?: string;
  module: RegionalBranchModule;
  cityName: string;
  title?: string;
  titleAr?: string;
  titleEn?: string;
  regionLabel?: string;
  managerPasscode?: string;
  clearPasscode?: boolean;
  cloneTemplate?: boolean;
  coords?: { lat: number; lng: number };
  currentSuperPasscode?: string;
}

export async function saveRegionalBranch(payload: SaveBranchPayload): Promise<{
  ok: boolean;
  branch?: RegionalBranch;
  branches?: RegionalBranch[];
  requiresSuperAuth?: boolean;
  error?: string;
}> {
  try {
    const adminToken = getStoredAdminToken();
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (adminToken) {
      headers['Authorization'] = `Bearer ${adminToken}`;
      headers['X-Admin-Token'] = adminToken;
    }
    const preferPhp = isDedicatedHostMysqlActive();
    const res = await fetchBackendWithPhpFallback(
      '/api/branches/save',
      'branches_save',
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          ...payload,
          ...(adminToken ? { adminToken } : {}),
        }),
      },
      15000,
      preferPhp
    );
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok) {
      return {
        ok: false,
        requiresSuperAuth: Boolean(data?.requiresSuperAuth),
        error: data?.error || 'خطا در ذخیره شعبه جدید.',
      };
    }
    if (data.token) {
      setStoredAdminToken(data.token);
    }
    // Refresh full list across all modules
    await fetchRegionalBranches(true);
    return { ok: true, branch: data.branch, branches: readCachedBranches() };
  } catch (e: any) {
    return { ok: false, error: e?.message || 'خطا در ارتباط با سرور.' };
  }
}

export async function deleteRegionalBranch(
  module: RegionalBranchModule,
  branchId: string,
  currentSuperPasscode?: string
): Promise<{
  ok: boolean;
  requiresSuperAuth?: boolean;
  error?: string;
}> {
  try {
    const adminToken = getStoredAdminToken();
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (adminToken) {
      headers['Authorization'] = `Bearer ${adminToken}`;
      headers['X-Admin-Token'] = adminToken;
    }
    const preferPhp = isDedicatedHostMysqlActive();
    const res = await fetchBackendWithPhpFallback(
      '/api/branches/delete',
      'branches_delete',
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          module,
          branchId,
          ...(currentSuperPasscode ? { currentSuperPasscode } : {}),
          ...(adminToken ? { adminToken } : {}),
        }),
      },
      12000,
      preferPhp
    );
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok) {
      return {
        ok: false,
        requiresSuperAuth: Boolean(data?.requiresSuperAuth),
        error: data?.error || 'خطا در حذف شعبه.',
      };
    }
    if (data.token) setStoredAdminToken(data.token);
    setBranchManagerToken(module, branchId, '');
    await fetchRegionalBranches(true);
    return { ok: true };
  } catch (e: any) {
    return { ok: false, error: e?.message || 'خطا در ارتباط با سرور.' };
  }
}

export async function verifyBranchManagerPasscode(
  module: RegionalBranchModule,
  branchId: string,
  passcode: string
): Promise<{ ok: boolean; role?: string; token?: string; error?: string }> {
  try {
    const preferPhp = isDedicatedHostMysqlActive();
    const res = await fetchBackendWithPhpFallback(
      '/api/branches/verify-passcode',
      'branches_verify_passcode',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ module, branchId, passcode }),
      },
      10000,
      preferPhp
    );
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok || !data.token) {
      return { ok: false, error: data?.error || 'رمز عبور نادرست است.' };
    }
    setBranchManagerToken(module, branchId, data.token);
    return { ok: true, role: data.role, token: data.token };
  } catch (e: any) {
    return { ok: false, error: e?.message || 'خطا در بررسی رمز عبور.' };
  }
}

export async function fetchBranchData<T = any>(
  module: RegionalBranchModule,
  branchId: string,
  options?: { includeMap?: boolean }
): Promise<{ ok: boolean; data?: T; isManager?: boolean; error?: string }> {
  try {
    const tok = getEffectiveToken(module, branchId);
    const headers: Record<string, string> = {};
    if (tok) {
      headers['Authorization'] = `Bearer ${tok}`;
      headers['X-Branch-Token'] = tok;
      headers['X-Admin-Token'] = tok;
    }
    const qs = `module=${encodeURIComponent(module)}&branchId=${encodeURIComponent(branchId)}&includeMap=${
      options?.includeMap ? '1' : '0'
    }&_t=${Date.now()}`;
    const preferPhp = isDedicatedHostMysqlActive();
    const res = await fetchBackendWithPhpFallback(
      `/api/branches/data?${qs}`,
      `branch_data&${qs}`,
      { method: 'GET', headers, cache: 'no-store' },
      20000,
      preferPhp
    );
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok) {
      return { ok: false, error: data?.error || 'خطا در دریافت اطلاعات شعبه.' };
    }
    return { ok: true, data, isManager: Boolean(data.isManager) };
  } catch (e: any) {
    return { ok: false, error: e?.message || 'خطا در ارتباط با سرور.' };
  }
}

export async function saveBranchDataItem(
  module: RegionalBranchModule,
  branchId: string,
  kind: string,
  data: Record<string, any>,
  id?: string
): Promise<{ ok: boolean; id?: string; error?: string }> {
  try {
    const tok = getEffectiveToken(module, branchId);
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (tok) {
      headers['Authorization'] = `Bearer ${tok}`;
      headers['X-Branch-Token'] = tok;
      headers['X-Admin-Token'] = tok;
    }
    const preferPhp = isDedicatedHostMysqlActive();
    const res = await fetchBackendWithPhpFallback(
      '/api/branches/data/save',
      'branch_data_save',
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          module,
          branchId,
          kind,
          id,
          data,
          ...(tok ? { branchToken: tok, adminToken: tok } : {}),
        }),
      },
      20000,
      preferPhp
    );
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok) {
      return { ok: false, error: json?.error || 'خطا در ذخیره اطلاعات شعبه.' };
    }
    return { ok: true, id: json.id };
  } catch (e: any) {
    return { ok: false, error: e?.message || 'خطا در ارتباط با سرور.' };
  }
}

export async function deleteBranchDataItem(
  module: RegionalBranchModule,
  branchId: string,
  kind: string,
  id?: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const tok = getEffectiveToken(module, branchId);
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (tok) {
      headers['Authorization'] = `Bearer ${tok}`;
      headers['X-Branch-Token'] = tok;
      headers['X-Admin-Token'] = tok;
    }
    const preferPhp = isDedicatedHostMysqlActive();
    const res = await fetchBackendWithPhpFallback(
      '/api/branches/data/delete',
      'branch_data_delete',
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          module,
          branchId,
          kind,
          id,
          ...(tok ? { branchToken: tok, adminToken: tok } : {}),
        }),
      },
      15000,
      preferPhp
    );
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.ok) {
      return { ok: false, error: json?.error || 'خطا در حذف اطلاعات شعبه.' };
    }
    return { ok: true };
  } catch (e: any) {
    return { ok: false, error: e?.message || 'خطا در ارتباط با سرور.' };
  }
}

export async function uploadBranchCemeteryMap(
  branchId: string,
  fileName: string,
  fileType: string,
  dataUrl: string,
  coords?: { lat: number; lng: number }
): Promise<{ ok: boolean; meta?: RegionalBranchCemeteryMeta; error?: string }> {
  try {
    const chunkSize = 240_000;
    const totalChunks = Math.max(1, Math.ceil(dataUrl.length / chunkSize));
    // First clear any previous chunks
    await deleteBranchDataItem('cemetery', branchId, 'map');
    for (let i = 0; i < totalChunks; i++) {
      const chunk = dataUrl.slice(i * chunkSize, (i + 1) * chunkSize);
      const r = await saveBranchDataItem('cemetery', branchId, 'chunk', { index: i, chunk });
      if (!r.ok) return { ok: false, error: r.error || 'خطا در آپلود بخش نقشه.' };
    }
    const meta: RegionalBranchCemeteryMeta = {
      fileName,
      fileType,
      totalSize: dataUrl.length,
      totalChunks,
      ...(coords ? { coords } : {}),
      updatedAt: new Date().toISOString(),
    };
    const metaRes = await saveBranchDataItem('cemetery', branchId, 'meta', meta);
    if (!metaRes.ok) return { ok: false, error: metaRes.error || 'خطا در ذخیره مشخصات نقشه.' };
    return { ok: true, meta };
  } catch (e: any) {
    return { ok: false, error: e?.message || 'خطا در آپلود نقشه.' };
  }
}

export async function saveBranchCemeteryPins(
  branchId: string,
  pins: RegionalBranchCemeteryPin[]
): Promise<{ ok: boolean; error?: string }> {
  return saveBranchDataItem('cemetery', branchId, 'pins', { pins });
}
