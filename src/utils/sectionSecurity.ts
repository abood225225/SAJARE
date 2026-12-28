/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { doc, getDoc, setDoc } from 'firebase/firestore';
import {
  DEFAULT_PASSCODE_LOCKS,
  PasscodeLocksMap,
  PasscodeSectionKey,
} from '../types';
import {
  db,
  emitLocalPasscodeLocksUpdate,
  getCachedPasscodeLocks,
  isDedicatedHostMysqlActive,
} from '../firebase';
import { fetchBackendWithPhpFallback } from './platformApi';

const ADMIN_TOKEN_KEY = 'shajareh_admin_session_token_v1';
const CHARITY_MANAGER_TOKEN_KEY = 'shajareh_charity_manager_token_v1';

const FALLBACK_DEFAULTS: Record<PasscodeSectionKey, string> = {
  super: '225225',
  editor: '5869',
  privacy: '9095',
  charity: '3030',
};

export function getStoredAdminToken(): string {
  try {
    return sessionStorage.getItem(ADMIN_TOKEN_KEY) || localStorage.getItem(ADMIN_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setStoredAdminToken(token: string | undefined | null): void {
  try {
    if (token) {
      sessionStorage.setItem(ADMIN_TOKEN_KEY, token);
      localStorage.setItem(ADMIN_TOKEN_KEY, token);
    } else {
      sessionStorage.removeItem(ADMIN_TOKEN_KEY);
      localStorage.removeItem(ADMIN_TOKEN_KEY);
    }
  } catch {}
}

export function getStoredCharityManagerToken(): string {
  try {
    return sessionStorage.getItem(CHARITY_MANAGER_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setStoredCharityManagerToken(token: string | undefined | null): void {
  try {
    if (token) {
      sessionStorage.setItem(CHARITY_MANAGER_TOKEN_KEY, token);
    } else {
      sessionStorage.removeItem(CHARITY_MANAGER_TOKEN_KEY);
    }
  } catch {}
}

export function isSectionPasscodeRequired(section: PasscodeSectionKey): boolean {
  if (section === 'super') return true;
  const locks = getCachedPasscodeLocks();
  return locks[section] !== false;
}

async function derivePBKDF2Hex(plain: string, saltHex: string): Promise<string> {
  const enc = new TextEncoder();
  const keyMaterial = await window.crypto.subtle.importKey(
    'raw',
    enc.encode(plain),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const bits = await window.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: enc.encode(saltHex),
      iterations: 100_000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );
  return Array.from(new Uint8Array(bits))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function generateSaltHex(bytes = 16): string {
  const arr = new Uint8Array(bytes);
  window.crypto.getRandomValues(arr);
  return Array.from(arr)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function verifySectionPasscode(
  section: PasscodeSectionKey | 'admin_login',
  passcode: string
): Promise<{
  valid: boolean;
  role?: 'super' | 'editor' | 'privacy' | 'charity';
  bypass?: boolean;
  locks?: PasscodeLocksMap;
  token?: string;
}> {
  const trimmed = String(passcode || '').trim();

  const hostActive = isDedicatedHostMysqlActive();

  // Primary: Server-side PBKDF2 + timing-safe verification (Node or PHP MySQL)
  try {
    const res = await fetchBackendWithPhpFallback(
      '/api/auth/verify-passcode',
      'auth_verify_passcode',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ section, passcode: trimmed }),
      },
      9000,
      hostActive
    );

    if (res.ok) {
      const data = await res.json().catch(() => null);
      if (data && data.ok !== false) {
        if (data?.locks) {
          emitLocalPasscodeLocksUpdate(data.locks);
        }
        if (data?.valid && data?.token) {
          if (data.role === 'super' || data.role === 'editor') {
            setStoredAdminToken(data.token);
          }
          if (data.role === 'charity' || data.role === 'super') {
            setStoredCharityManagerToken(data.token);
          }
        }
        return {
          valid: Boolean(data?.valid),
          role: data?.role,
          bypass: Boolean(data?.bypass),
          locks: data?.locks,
          token: data?.token,
        };
      }
    }
  } catch {
    // Fallback below if backend unreachable
  }

  // Fallback: Direct Firestore security_passcodes doc + default codes (skipped if Host MySQL is active)
  try {
    if (isDedicatedHostMysqlActive()) {
      throw new Error('MYSQL_HOST_ACTIVE');
    }
    const snap = await getDoc(doc(db, 'app_settings', 'security_passcodes'));
    const secDoc = snap.exists() ? (snap.data() as Record<string, any>) : {};
    const locks: PasscodeLocksMap = {
      super: true,
      editor: secDoc?.editor && typeof secDoc.editor === 'object' ? secDoc.editor.enabled !== false : true,
      privacy: secDoc?.privacy && typeof secDoc.privacy === 'object' ? secDoc.privacy.enabled !== false : true,
      charity: secDoc?.charity && typeof secDoc.charity === 'object' ? secDoc.charity.enabled !== false : true,
    };
    emitLocalPasscodeLocksUpdate(locks);

    const checkOne = async (k: PasscodeSectionKey): Promise<{ valid: boolean; bypass: boolean }> => {
      const entry = secDoc?.[k];
      if (k !== 'super' && entry && typeof entry === 'object' && entry.enabled === false) {
        return { valid: true, bypass: true };
      }
      if (!trimmed) return { valid: false, bypass: false };
      if (entry && typeof entry === 'object' && entry.salt && entry.hash) {
        const derived = await derivePBKDF2Hex(trimmed, String(entry.salt));
        return { valid: derived === String(entry.hash), bypass: false };
      }
      return { valid: trimmed === FALLBACK_DEFAULTS[k], bypass: false };
    };

    if (section === 'admin_login') {
      const superChk = await checkOne('super');
      if (superChk.valid) return { valid: true, role: 'super', bypass: false, locks };
      const editorChk = await checkOne('editor');
      if (editorChk.valid) return { valid: true, role: 'editor', bypass: editorChk.bypass, locks };
      return { valid: false, locks };
    }

    const chk = await checkOne(section);
    if (chk.valid) return { valid: true, role: section, bypass: chk.bypass, locks };
    if (section === 'charity' || section === 'editor') {
      const superOv = await checkOne('super');
      if (superOv.valid) return { valid: true, role: 'super', bypass: false, locks };
    }
    return { valid: false, locks };
  } catch {
    // Ultimate offline static fallback when Firestore is unreachable
    const locks = getCachedPasscodeLocks();
    if (section === 'admin_login') {
      if (trimmed === FALLBACK_DEFAULTS.super) return { valid: true, role: 'super', locks };
      if (!locks.editor) return { valid: true, role: 'editor', bypass: true, locks };
      if (trimmed === FALLBACK_DEFAULTS.editor) return { valid: true, role: 'editor', locks };
      return { valid: false, locks };
    }
    if (section !== 'super' && !locks[section]) {
      return { valid: true, role: section, bypass: true, locks };
    }
    if (trimmed === FALLBACK_DEFAULTS[section]) return { valid: true, role: section, locks };
    if ((section === 'charity' || section === 'editor') && trimmed === FALLBACK_DEFAULTS.super) {
      return { valid: true, role: 'super', locks };
    }
    return { valid: false, locks };
  }
}

export async function updateSectionPasscode(params: {
  section: PasscodeSectionKey;
  mode: 'set' | 'remove' | 'reset_default';
  newPasscode?: string;
  currentSuperPasscode?: string;
}): Promise<{ ok: boolean; locks?: PasscodeLocksMap; error?: string; requiresSuperAuth?: boolean }> {
  const token = getStoredAdminToken();
  const hostActive = isDedicatedHostMysqlActive();
  try {
    const res = await fetchBackendWithPhpFallback(
      '/api/auth/update-passcode',
      'auth_update_passcode',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token
            ? {
                Authorization: `Bearer ${token}`,
                'X-Admin-Token': token,
              }
            : {}),
        },
        body: JSON.stringify({
          ...params,
          ...(token ? { adminToken: token } : {}),
        }),
      },
      10000,
      hostActive
    );
    const data = await res.json().catch(() => null);
    if (res.ok && data?.ok) {
      if (data.token && typeof data.token === 'string') {
        setStoredAdminToken(data.token);
      }
      if (data.locks) emitLocalPasscodeLocksUpdate(data.locks);
      return { ok: true, locks: data.locks };
    }
    if (data?.error) {
      return {
        ok: false,
        error: data.error,
        requiresSuperAuth: Boolean(data.requiresSuperAuth || res.status === 403),
      };
    }
    if (res.status === 403) {
      return {
        ok: false,
        requiresSuperAuth: true,
        error: 'فقط مدیر ارشد مجاز به تغییر یا حذف رمز بخش‌ها است.',
      };
    }
  } catch {
    // Fallback to direct Firestore if backend API offline and MySQL not active
  }

  if (hostActive) {
    return { ok: false, error: 'عدم ارتباط با سرور هاست جهت ذخیره رمز. لطفاً فایل‌های پوشه api را بررسی کنید.' };
  }

  try {
    const docRef = doc(db, 'app_settings', 'security_passcodes');
    const snap = await getDoc(docRef);
    const existing = snap.exists() ? (snap.data() as Record<string, any>) : {};

    if (params.section === 'super' && params.mode === 'remove') {
      return {
        ok: false,
        error: 'برای حفظ امنیت کل پایگاه داده، رمز مدیر ارشد قابل حذف کامل نیست.',
      };
    }

    const nowIso = new Date().toISOString();
    let entry: Record<string, any>;
    if (params.mode === 'remove') {
      entry = { enabled: false, salt: '', hash: '', updatedAt: nowIso };
    } else {
      const plain =
        params.mode === 'reset_default'
          ? FALLBACK_DEFAULTS[params.section]
          : String(params.newPasscode || '').trim();
      if (plain.length < 4) {
        return { ok: false, error: 'رمز عبور باید حداقل ۴ کاراکتر باشد.' };
      }
      const salt = generateSaltHex(16);
      const hash = await derivePBKDF2Hex(plain, salt);
      entry = { enabled: true, salt, hash, updatedAt: nowIso };
    }

    const nextDoc = { ...existing, [params.section]: entry, updatedAt: nowIso };
    await setDoc(docRef, nextDoc, { merge: true });
    const nextLocks: PasscodeLocksMap = {
      ...DEFAULT_PASSCODE_LOCKS,
      super: true,
      editor: nextDoc?.editor && typeof nextDoc.editor === 'object' ? nextDoc.editor.enabled !== false : true,
      privacy: nextDoc?.privacy && typeof nextDoc.privacy === 'object' ? nextDoc.privacy.enabled !== false : true,
      charity: nextDoc?.charity && typeof nextDoc.charity === 'object' ? nextDoc.charity.enabled !== false : true,
    };
    emitLocalPasscodeLocksUpdate(nextLocks);
    return { ok: true, locks: nextLocks };
  } catch (e: any) {
    return { ok: false, error: e?.message || 'خطا در ذخیره رمز جدید' };
  }
}

export function sanitizeExternalPaymentUrl(raw: string | undefined | null): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}
