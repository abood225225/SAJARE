/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  orderBy,
  limit,
  startAfter,
  writeBatch,
  type QueryDocumentSnapshot,
  type DocumentData,
} from 'firebase/firestore';
import { db, auth, isDedicatedHostMysqlActive, subscribeDedicatedHostMysqlStatus } from '../firebase';
import { getStoredAdminToken } from './sectionSecurity';
import { buildPhpRelayApiUrl, isCapacitorNativeApp, resolveBackendApiUrl } from './platformApi';
import {
  ChatAvatarColor,
  ChatMemberCredentialEntry,
  ChatMessage,
  ChatMessageAttachment,
  ChatMessageType,
  ChatProfile,
  ChatRoom,
  ChatSession,
  DEFAULT_FAMILY_CHAT_SETTINGS,
  FamilyChatSettings,
} from '../types';

export enum ChatOperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: ChatOperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
  };
}

export function handleChatFirestoreError(
  error: unknown,
  operationType: ChatOperationType,
  path: string | null
): FirestoreErrorInfo {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
    },
    operationType,
    path,
  };
  console.error('Chat Firestore Error: ', JSON.stringify(errInfo));
  return errInfo;
}

const CHAT_SESSION_STORAGE_KEY = 'shajareh_family_chat_session_v1';
const CHAT_LOCAL_READ_MAP_KEY = 'shajareh_family_chat_read_map_v1';
const CHAT_MUTED_ROOMS_KEY = 'shajareh_family_chat_muted_rooms_v1';
const CHAT_MEDIA_PREFS_KEY = 'shajareh_family_chat_media_prefs_v1';
const CHAT_SETTINGS_CACHE_KEY = 'shajareh_family_chat_settings_v1';

// ============================================================================
// Dual Backend Mode: Dedicated PHP + MySQL/SQLite Host vs Node/Firestore
// ============================================================================

let phpChatBackendActive = false;
let phpAuthFallbackLocked = false;
let phpPollRefreshListeners = new Set<(scope: 'settings' | 'profiles' | 'rooms' | 'messages' | 'all', roomId?: string) => void>();

export function isPhpChatBackendActive(): boolean {
  return phpChatBackendActive || isDedicatedHostMysqlActive();
}

function activatePhpChatBackend(): void {
  if (!phpChatBackendActive) {
    phpChatBackendActive = true;
    notifyPhpChatRefresh('all');
  }
}

subscribeDedicatedHostMysqlStatus((active) => {
  if (active && !phpChatBackendActive) {
    phpChatBackendActive = true;
    notifyPhpChatRefresh('all');
  }
});

function notifyPhpChatRefresh(scope: 'settings' | 'profiles' | 'rooms' | 'messages' | 'all', roomId?: string): void {
  phpPollRefreshListeners.forEach((fn) => {
    try {
      fn(scope, roomId);
    } catch {
      // ignore listener errors
    }
  });
}

function buildPhpRelayUrl(phpAction: string, params?: Record<string, string | number | undefined>): string {
  return buildPhpRelayApiUrl(phpAction, params);
}

function isHostStorageEngine(data: Record<string, any> | null): boolean {
  return Boolean(data && (data.storageEngine === 'mysql' || data.storageEngine === 'sqlite'));
}

async function chatApiFetch(
  nodePath: string,
  phpAction: string,
  init: RequestInit = {},
  phpQueryParams?: Record<string, string | number | undefined>
): Promise<{ res: Response; data: Record<string, any> | null; viaPhp: boolean }> {
  const tryPhp = async () => {
    const res = await fetch(buildPhpRelayUrl(phpAction, phpQueryParams), {
      ...init,
      cache: 'no-store',
    });
    const data = await safeParseApiJson(res);
    if (isHostStorageEngine(data)) {
      activatePhpChatBackend();
    }
    return { res, data, viaPhp: true };
  };

  if (isCapacitorNativeApp()) {
    try {
      const phpRes = await tryPhp();
      if (phpRes.res.status !== 404 && phpRes.res.status !== 405 && phpRes.data) {
        return phpRes;
      }
    } catch {
      // Fallback to remote Node backend only if Iranian PHP host is unreachable
    }
    const res = await fetch(resolveBackendApiUrl(nodePath), { ...init, cache: 'no-store' });
    const data = await safeParseApiJson(res);
    return { res, data, viaPhp: false };
  }

  if (isPhpChatBackendActive() || phpAuthFallbackLocked) {
    return tryPhp();
  }

  try {
    const res = await fetch(resolveBackendApiUrl(nodePath), { ...init, cache: 'no-store' });
    const ct = String(res.headers.get('content-type') || '').toLowerCase();
    if (res.status === 404 || res.status === 405 || ct.includes('text/html')) {
      phpAuthFallbackLocked = true;
      return tryPhp();
    }
    const data = await safeParseApiJson(res);
    if (data && isHostStorageEngine(data)) {
      activatePhpChatBackend();
      return { res, data, viaPhp: true };
    }
    if (!data && res.status >= 400) {
      // Static/cPanel hosts sometimes return empty/plain error pages for /api/chat/*
      phpAuthFallbackLocked = true;
      return tryPhp();
    }
    return { res, data, viaPhp: false };
  } catch {
    phpAuthFallbackLocked = true;
    return tryPhp();
  }
}

async function phpChatRequest(
  phpAction: string,
  options: {
    method?: 'GET' | 'POST';
    token?: string;
    body?: Record<string, any>;
    params?: Record<string, string | number | undefined>;
  } = {}
): Promise<{ res: Response; data: Record<string, any> | null }> {
  const headers: Record<string, string> = {};
  if (options.body) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
    headers['X-Auth-Token'] = options.token;
  }
  const res = await fetch(buildPhpRelayUrl(phpAction, options.params), {
    method: options.method || (options.body ? 'POST' : 'GET'),
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
    cache: 'no-store',
  });
  const data = await safeParseApiJson(res);
  if (isHostStorageEngine(data)) {
    activatePhpChatBackend();
  }
  return { res, data };
}

function getActiveChatToken(): string {
  return getStoredChatSession()?.token || '';
}

function readCachedChatSettings(): FamilyChatSettings | null {
  try {
    const raw = localStorage.getItem(CHAT_SETTINGS_CACHE_KEY);
    if (!raw) return null;
    return normalizeSettings(JSON.parse(raw) as Partial<FamilyChatSettings>);
  } catch {
    return null;
  }
}

function writeCachedChatSettings(settings: FamilyChatSettings): void {
  try {
    localStorage.setItem(CHAT_SETTINGS_CACHE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

const CHAT_PROFILES_CACHE_KEY = 'shajareh_family_chat_profiles_v1';
const CHAT_ROOMS_CACHE_PREFIX = 'shajareh_family_chat_rooms_v1_';
const CHAT_MSGS_CACHE_PREFIX = 'shajareh_family_chat_msgs_v1_';

function readJsonCache<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeJsonCache(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

async function safeParseApiJson(res: Response): Promise<Record<string, any> | null> {
  try {
    const text = await res.text();
    if (!text) return null;
    const trimmed = text.trim();
    if (trimmed.startsWith('<!') || trimmed.startsWith('<html') || trimmed.startsWith('<?php')) {
      return null;
    }
    const parsed = JSON.parse(trimmed);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export const CHAT_REACTION_EMOJIS = ['❤️', '👍', '🙏', '😂', '👏', '🎉'] as const;

export const CHAT_QUICK_EMOJIS = [
  '😊', '❤️', '🙏', '👍', '👏', '🎉',
  '🌹', '🤲', '😂', '😍', '🤝', '✨',
  '🌿', '🕊️', '🔥', '💯', '👌', '😄',
  '🥰', '🎉', '💐', '🌙', '⭐', '🤗',
].filter((e, i, arr) => arr.indexOf(e) === i);

export const CHAT_AVATAR_COLORS: { id: ChatAvatarColor; labelFa: string; labelAr: string; labelEn: string; swatch: string }[] = [
  { id: 'emerald', labelFa: 'زمردی', labelAr: 'زمردي', labelEn: 'Emerald', swatch: 'bg-[#1B4332]' },
  { id: 'amber', labelFa: 'کهربایی', labelAr: 'كهرماني', labelEn: 'Amber', swatch: 'bg-amber-600' },
  { id: 'teal', labelFa: 'فیروزه‌ای', labelAr: 'فيروزي', labelEn: 'Teal', swatch: 'bg-teal-700' },
  { id: 'indigo', labelFa: 'لاجوردی', labelAr: 'نيلي', labelEn: 'Indigo', swatch: 'bg-indigo-700' },
  { id: 'rose', labelFa: 'گلی', labelAr: 'وردي', labelEn: 'Rose', swatch: 'bg-rose-700' },
  { id: 'slate', labelFa: 'سربی', labelAr: 'رمادي', labelEn: 'Slate', swatch: 'bg-slate-700' },
];

export const CHAT_AVATAR_COLOR_CLASSES: Record<ChatAvatarColor, string> = {
  emerald: 'bg-emerald-100 text-[#1B4332] dark:bg-emerald-900/60 dark:text-emerald-200',
  amber: 'bg-amber-100 text-amber-900 dark:bg-amber-900/60 dark:text-amber-200',
  teal: 'bg-teal-100 text-teal-900 dark:bg-teal-900/60 dark:text-teal-200',
  indigo: 'bg-indigo-100 text-indigo-900 dark:bg-indigo-900/60 dark:text-indigo-200',
  rose: 'bg-rose-100 text-rose-900 dark:bg-rose-900/60 dark:text-rose-200',
  slate: 'bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200',
};

export function getAvatarColorClass(color?: ChatAvatarColor): string {
  if (color && CHAT_AVATAR_COLOR_CLASSES[color]) {
    return CHAT_AVATAR_COLOR_CLASSES[color];
  }
  return CHAT_AVATAR_COLOR_CLASSES.emerald;
}

export function isProfileOnline(lastSeenAt?: string, nowMs = Date.now()): boolean {
  if (!lastSeenAt) return false;
  const ts = Date.parse(lastSeenAt);
  if (Number.isNaN(ts)) return false;
  return nowMs - ts <= 180_000;
}

export function getMutedRoomIds(profileId: string): string[] {
  try {
    const raw = localStorage.getItem(`${CHAT_MUTED_ROOMS_KEY}_${profileId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function toggleMutedRoom(profileId: string, roomId: string): string[] {
  const current = new Set(getMutedRoomIds(profileId));
  if (current.has(roomId)) current.delete(roomId);
  else current.add(roomId);
  const next = Array.from(current);
  try {
    localStorage.setItem(`${CHAT_MUTED_ROOMS_KEY}_${profileId}`, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

export interface ChatMediaDownloadPrefs {
  autoDownloadImages: boolean;
  autoDownloadAudio: boolean;
  autoDownloadVideo: boolean;
}

export const DEFAULT_CHAT_MEDIA_PREFS: ChatMediaDownloadPrefs = {
  autoDownloadImages: true,
  autoDownloadAudio: true,
  autoDownloadVideo: true,
};

export function getChatMediaPrefs(profileId: string): ChatMediaDownloadPrefs {
  try {
    const raw = localStorage.getItem(`${CHAT_MEDIA_PREFS_KEY}_${profileId}`);
    if (!raw) return { ...DEFAULT_CHAT_MEDIA_PREFS };
    const parsed = JSON.parse(raw) as Partial<ChatMediaDownloadPrefs>;
    return {
      autoDownloadImages: typeof parsed.autoDownloadImages === 'boolean' ? parsed.autoDownloadImages : true,
      autoDownloadAudio: typeof parsed.autoDownloadAudio === 'boolean' ? parsed.autoDownloadAudio : true,
      autoDownloadVideo: typeof parsed.autoDownloadVideo === 'boolean' ? parsed.autoDownloadVideo : true,
    };
  } catch {
    return { ...DEFAULT_CHAT_MEDIA_PREFS };
  }
}

export function saveChatMediaPrefs(profileId: string, prefs: ChatMediaDownloadPrefs): void {
  try {
    localStorage.setItem(`${CHAT_MEDIA_PREFS_KEY}_${profileId}`, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

export function getStoredChatSession(): ChatSession | null {
  try {
    const raw = localStorage.getItem(CHAT_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ChatSession;
    if (parsed?.profile?.id && parsed?.token) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveStoredChatSession(session: ChatSession | null): void {
  try {
    if (!session) {
      localStorage.removeItem(CHAT_SESSION_STORAGE_KEY);
    } else {
      localStorage.setItem(CHAT_SESSION_STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // ignore storage errors
  }
}

export function getLocalReadMap(profileId: string): Record<string, string> {
  try {
    const raw = localStorage.getItem(`${CHAT_LOCAL_READ_MAP_KEY}_${profileId}`);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export function setLocalReadAt(profileId: string, roomId: string, iso: string): void {
  try {
    const current = getLocalReadMap(profileId);
    current[roomId] = iso;
    localStorage.setItem(`${CHAT_LOCAL_READ_MAP_KEY}_${profileId}`, JSON.stringify(current));
  } catch {
    // ignore storage errors
  }
}

function normalizeSettings(raw?: Partial<FamilyChatSettings> | null): FamilyChatSettings {
  if (!raw) return { ...DEFAULT_FAMILY_CHAT_SETTINGS };
  const relayMode =
    raw.callRelayMode === 'domestic_host' || raw.callRelayMode === 'webrtc'
      ? raw.callRelayMode
      : 'auto';
  return {
    enabled: raw.enabled !== false,
    allowDirectChats: raw.allowDirectChats !== false,
    allowGroupCreation: raw.allowGroupCreation !== false,
    allowReplies: raw.allowReplies !== false,
    allowMessageDeletion: raw.allowMessageDeletion !== false,
    allowCalls: raw.allowCalls !== false,
    callRelayMode: relayMode,
    customTurnUrl: String(raw.customTurnUrl || '').trim().slice(0, 400),
    customTurnUsername: String(raw.customTurnUsername || '').trim().slice(0, 200),
    customTurnCredential: String(raw.customTurnCredential || '').trim().slice(0, 300),
    readOnlyMode: Boolean(raw.readOnlyMode),
    requireTreeMemberLink: Boolean(raw.requireTreeMemberLink),
    hideProtectedFemalesWhenLocked: raw.hideProtectedFemalesWhenLocked !== false,
    maxGroupMembers: Math.min(50, Math.max(2, Math.floor(Number(raw.maxGroupMembers) || 30))),
    maxMessageLength: Math.min(2000, Math.max(100, Math.floor(Number(raw.maxMessageLength) || 1000))),
    welcomeNotice: String(raw.welcomeNotice ?? DEFAULT_FAMILY_CHAT_SETTINGS.welcomeNotice).slice(0, 400),
    pinnedAnnouncement: String(raw.pinnedAnnouncement || '').slice(0, 500),
    ...(raw.updatedAt ? { updatedAt: String(raw.updatedAt) } : {}),
  };
}

function normalizeProfile(raw: Partial<ChatProfile>, fallbackId = ''): ChatProfile {
  const validColors: ChatAvatarColor[] = ['emerald', 'amber', 'teal', 'indigo', 'rose', 'slate'];
  const color = validColors.includes(raw.avatarColor as ChatAvatarColor)
    ? (raw.avatarColor as ChatAvatarColor)
    : 'emerald';
  return {
    id: String(raw.id || fallbackId),
    username: String(raw.username || ''),
    displayName: String(raw.displayName || ''),
    ...(raw.linkedMemberId ? { linkedMemberId: String(raw.linkedMemberId) } : {}),
    isProtectedFemale: Boolean(raw.isProtectedFemale),
    ...(raw.bio ? { bio: String(raw.bio) } : {}),
    ...(raw.statusNote ? { statusNote: String(raw.statusNote) } : {}),
    avatarColor: color,
    role: raw.role === 'admin' ? 'admin' : 'member',
    status: raw.status === 'muted' || raw.status === 'suspended' ? raw.status : 'active',
    lastSeenAt: String(raw.lastSeenAt || raw.createdAt || ''),
    createdAt: String(raw.createdAt || ''),
    ...(raw.updatedAt ? { updatedAt: String(raw.updatedAt) } : {}),
    ...(raw.e2eePublicKey ? { e2eePublicKey: String(raw.e2eePublicKey) } : {}),
    ...(raw.e2eeFingerprint ? { e2eeFingerprint: String(raw.e2eeFingerprint) } : {}),
    ...(raw.e2eeUpdatedAt ? { e2eeUpdatedAt: String(raw.e2eeUpdatedAt) } : {}),
  };
}

function genChatId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 10)
      : Math.random().toString(36).slice(2, 12);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function makeDirectKey(profileIdA: string, profileIdB: string): string {
  const sorted = [profileIdA, profileIdB].sort();
  return `dm_${sorted[0]}_${sorted[1]}`;
}

export function truncatePreview(text: string, maxLen = 120): string {
  const cleaned = String(text || '').replace(/\s+/g, ' ').trim();
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, maxLen - 1)}…`;
}

// ============================================================================
// Server Auth & Super-Admin Settings API Calls (Node or PHP + MySQL Host)
// ============================================================================

export async function registerChatAccount(payload: {
  displayName: string;
  username: string;
  password: string;
  linkedMemberId?: string;
  isProtectedFemale?: boolean;
}): Promise<{ ok: boolean; session?: ChatSession; error?: string }> {
  try {
    const { res, data } = await chatApiFetch('/api/chat/auth/register', 'chat_register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok || !data?.ok || !data?.profile || !data?.token) {
      return {
        ok: false,
        error:
          data?.error ||
          (res.status === 429
            ? 'سهمیه یا تعداد درخواست‌ها موقتاً به سقف مجاز رسیده است. لطفاً کمی بعد تلاش کنید.'
            : `ثبت‌نام انجام نشد (کد وضعیت ${res.status}).`),
      };
    }
    const session: ChatSession = { profile: data.profile, token: data.token };
    saveStoredChatSession(session);
    notifyPhpChatRefresh('profiles');
    return { ok: true, session };
  } catch {
    return { ok: false, error: 'ارتباط با سرور برقرار نشد. لطفاً لحظاتی دیگر تلاش کنید.' };
  }
}

export async function loginChatAccount(payload: {
  username: string;
  password: string;
}): Promise<{ ok: boolean; session?: ChatSession; error?: string }> {
  try {
    const { res, data } = await chatApiFetch('/api/chat/auth/login', 'chat_login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok || !data?.ok || !data?.profile || !data?.token) {
      return {
        ok: false,
        error:
          data?.error ||
          (res.status === 429
            ? 'سهمیه یا تعداد تلاش‌ها موقتاً به سقف مجاز رسیده است. لطفاً کمی بعد تلاش کنید.'
            : `ورود ناموفق بود (کد وضعیت ${res.status}).`),
      };
    }
    const session: ChatSession = { profile: data.profile, token: data.token };
    saveStoredChatSession(session);
    notifyPhpChatRefresh('profiles');
    return { ok: true, session };
  } catch {
    return { ok: false, error: 'ارتباط با سرور برقرار نشد. لطفاً لحظاتی دیگر تلاش کنید.' };
  }
}

export async function verifyStoredChatSession(
  token: string
): Promise<{ ok: boolean; profile?: ChatProfile; error?: string; fatal?: boolean }> {
  try {
    const { res, data } = await chatApiFetch('/api/chat/auth/me', 'chat_me', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 401 || res.status === 403 || res.status === 404) {
      return { ok: false, fatal: true, error: data?.error };
    }
    if (!res.ok || !data?.ok || !data?.profile) {
      return { ok: false, error: data?.error };
    }
    return { ok: true, profile: data.profile };
  } catch {
    return { ok: false };
  }
}

export async function updateChatProfileApi(
  token: string,
  payload: {
    displayName: string;
    bio?: string;
    statusNote?: string;
    avatarColor?: ChatAvatarColor;
  }
): Promise<{ ok: boolean; profile?: ChatProfile; error?: string }> {
  try {
    const { res, data } = await chatApiFetch('/api/chat/auth/update-profile', 'chat_update_profile', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok || !data?.ok || !data?.profile) {
      return { ok: false, error: data?.error || 'ذخیره اطلاعات پروفایل انجام نشد.' };
    }
    notifyPhpChatRefresh('profiles');
    return { ok: true, profile: data.profile as ChatProfile };
  } catch {
    return { ok: false, error: 'ارتباط با سرور برقرار نشد.' };
  }
}

export async function changeChatPasswordApi(
  token: string,
  payload: { currentPassword: string; newPassword: string }
): Promise<{ ok: boolean; error?: string }> {
  try {
    const { res, data } = await chatApiFetch('/api/chat/auth/change-password', 'chat_change_password', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok || !data?.ok) {
      return { ok: false, error: data?.error || 'تغییر رمز عبور انجام نشد.' };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'ارتباط با سرور برقرار نشد.' };
  }
}

export async function fetchChatSettingsFromApi(): Promise<FamilyChatSettings> {
  try {
    const { res, data } = await chatApiFetch('/api/chat/settings', 'chat_settings');
    if (res.ok && data?.ok && data?.settings) {
      const normalized = normalizeSettings(data.settings);
      writeCachedChatSettings(normalized);
      return normalized;
    }
  } catch {
    // fallback to cache/default
  }
  return readCachedChatSettings() || { ...DEFAULT_FAMILY_CHAT_SETTINGS };
}

export async function saveChatSettingsAsSuperAdmin(
  settings: FamilyChatSettings
): Promise<{ ok: boolean; settings?: FamilyChatSettings; error?: string }> {
  const adminToken = getStoredAdminToken();
  if (!adminToken) {
    return { ok: false, error: 'نشست مدیر ارشد منقضی شده است. لطفاً مجدداً با رمز مدیر ارشد وارد شوید.' };
  }
  try {
    const { res, data } = await chatApiFetch('/api/chat/settings', 'chat_settings_save', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify(settings),
    });
    if (!res.ok || !data?.ok) {
      return { ok: false, error: data?.error || `ذخیره تنظیمات ناموفق بود (کد ${res.status}).` };
    }
    const normalized = normalizeSettings(data.settings);
    writeCachedChatSettings(normalized);
    notifyPhpChatRefresh('settings');
    return { ok: true, settings: normalized };
  } catch {
    return { ok: false, error: 'خطا در ارتباط با سرور هنگام ذخیره تنظیمات.' };
  }
}

export async function updateChatMemberStatusAsSuperAdmin(
  profileId: string,
  status: 'active' | 'muted' | 'suspended'
): Promise<{ ok: boolean; profile?: ChatProfile; error?: string }> {
  const adminToken = getStoredAdminToken();
  if (!adminToken) {
    return { ok: false, error: 'نشست مدیر ارشد معتبر نیست.' };
  }
  try {
    const { res, data } = await chatApiFetch('/api/chat/admin/member-status', 'chat_admin_member_status', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ profileId, status }),
    });
    if (!res.ok || !data?.ok) {
      return { ok: false, error: data?.error || 'تغییر وضعیت عضو انجام نشد.' };
    }
    notifyPhpChatRefresh('profiles');
    return { ok: true, profile: data.profile };
  } catch {
    return { ok: false, error: 'خطا در ارتباط با سرور.' };
  }
}

export async function deleteChatRoomAsSuperAdmin(
  roomId: string
): Promise<{ ok: boolean; error?: string }> {
  const adminToken = getStoredAdminToken();
  if (!adminToken) {
    return { ok: false, error: 'نشست مدیر ارشد معتبر نیست.' };
  }
  try {
    const { res, data } = await chatApiFetch('/api/chat/admin/delete-room', 'chat_admin_delete_room', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ roomId }),
    });
    if (!res.ok || !data?.ok) {
      return { ok: false, error: data?.error || 'حذف گفتگو انجام نشد.' };
    }
    notifyPhpChatRefresh('rooms');
    return { ok: true };
  } catch {
    return { ok: false, error: 'خطا در ارتباط با سرور.' };
  }
}

export async function fetchChatMemberCredentialsAsSuperAdmin(): Promise<{
  ok: boolean;
  credentials?: ChatMemberCredentialEntry[];
  error?: string;
}> {
  const adminToken = getStoredAdminToken();
  if (!adminToken) {
    return { ok: false, error: 'نشست مدیر ارشد معتبر نیست.' };
  }
  try {
    const { res, data } = await chatApiFetch(
      '/api/chat/admin/member-credentials',
      'chat_admin_member_credentials',
      {
        headers: {
          Authorization: `Bearer ${adminToken}`,
        },
      }
    );
    if (!res.ok || !data?.ok || !Array.isArray(data.credentials)) {
      return { ok: false, error: data?.error || 'دریافت رمز اعضا انجام نشد.' };
    }
    return { ok: true, credentials: data.credentials as ChatMemberCredentialEntry[] };
  } catch {
    return { ok: false, error: 'خطا در ارتباط با سرور.' };
  }
}

export async function resetChatMemberPasswordAsSuperAdmin(
  profileId: string,
  newPassword: string
): Promise<{
  ok: boolean;
  recoveredPassword?: string;
  passwordUpdatedAt?: string;
  error?: string;
}> {
  const adminToken = getStoredAdminToken();
  if (!adminToken) {
    return { ok: false, error: 'نشست مدیر ارشد معتبر نیست.' };
  }
  try {
    const { res, data } = await chatApiFetch(
      '/api/chat/admin/reset-member-password',
      'chat_admin_reset_password',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ profileId, newPassword }),
      }
    );
    if (!res.ok || !data?.ok) {
      return { ok: false, error: data?.error || 'بازنشانی رمز عبور انجام نشد.' };
    }
    return {
      ok: true,
      recoveredPassword: String(data.recoveredPassword || newPassword),
      ...(data.passwordUpdatedAt ? { passwordUpdatedAt: String(data.passwordUpdatedAt) } : {}),
    };
  } catch {
    return { ok: false, error: 'خطا در ارتباط با سرور.' };
  }
}

// ============================================================================
// Subscriptions & Operations (PHP+MySQL Host Polling OR Firestore Real-Time)
// ============================================================================

function setupPhpPolling(
  scope: 'settings' | 'profiles' | 'rooms' | 'messages',
  intervalMs: number,
  run: () => void | Promise<void>,
  roomId?: string,
  options?: { allowHidden?: boolean; hiddenIntervalMs?: number }
): () => void {
  let cancelled = false;
  let lastRunAt = 0;
  const allowHidden = Boolean(options?.allowHidden);
  const hiddenIntervalMs = options?.hiddenIntervalMs ?? Math.max(intervalMs, 10000);
  const triggerRun = () => {
    if (cancelled) return;
    lastRunAt = Date.now();
    void run();
  };
  const safeRun = () => {
    if (cancelled) return;
    const isHidden = typeof document !== 'undefined' && document.hidden;
    if (isHidden) {
      if (!allowHidden) return;
      if (Date.now() - lastRunAt < hiddenIntervalMs - 250) return;
    }
    triggerRun();
  };
  triggerRun();
  const timer = window.setInterval(safeRun, intervalMs);
  const onVisibilityChange = () => {
    if (!cancelled && typeof document !== 'undefined' && !document.hidden) {
      triggerRun();
    }
  };
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibilityChange);
  }
  const onRefresh = (s: 'settings' | 'profiles' | 'rooms' | 'messages' | 'all', rid?: string) => {
    if (cancelled) return;
    if (s === 'all' || s === scope) {
      if (scope !== 'messages' || !rid || rid === roomId) {
        triggerRun();
      }
    }
  };
  phpPollRefreshListeners.add(onRefresh);
  return () => {
    cancelled = true;
    window.clearInterval(timer);
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    }
    phpPollRefreshListeners.delete(onRefresh);
  };
}

export function subscribeToChatSettings(
  onUpdate: (settings: FamilyChatSettings) => void
): () => void {
  const cached = readCachedChatSettings();
  if (cached) {
    onUpdate(cached);
  }
  if (isPhpChatBackendActive()) {
    return setupPhpPolling('settings', 15000, async () => {
      const next = await fetchChatSettingsFromApi();
      onUpdate(next);
    });
  }

  let unsubFs: (() => void) | null = null;
  let unsubMode: (() => void) | null = null;
  let unsubPoll: (() => void) | null = null;

  const startPhpMode = () => {
    if (unsubFs) {
      unsubFs();
      unsubFs = null;
    }
    if (!unsubPoll) {
      unsubPoll = setupPhpPolling('settings', 15000, async () => {
        const next = await fetchChatSettingsFromApi();
        onUpdate(next);
      });
    }
  };

  unsubMode = subscribeDedicatedHostMysqlStatus((active) => {
    if (active) startPhpMode();
  });

  const ref = doc(db, 'app_settings', 'chat_settings');
  unsubFs = onSnapshot(
    ref,
    (snap) => {
      if (isPhpChatBackendActive()) return;
      if (snap.exists()) {
        const normalized = normalizeSettings(snap.data() as Partial<FamilyChatSettings>);
        writeCachedChatSettings(normalized);
        onUpdate(normalized);
      } else {
        onUpdate(readCachedChatSettings() || { ...DEFAULT_FAMILY_CHAT_SETTINGS });
      }
    },
    (err) => {
      if (!isPhpChatBackendActive()) {
        handleChatFirestoreError(err, ChatOperationType.GET, 'app_settings/chat_settings');
      }
      void fetchChatSettingsFromApi().then((s) => {
        onUpdate(s);
        if (isPhpChatBackendActive()) startPhpMode();
      });
    }
  );

  return () => {
    if (unsubFs) unsubFs();
    if (unsubPoll) unsubPoll();
    if (unsubMode) unsubMode();
  };
}

export function subscribeToChatProfiles(
  onUpdate: (profiles: ChatProfile[]) => void
): () => void {
  let lastSig = '';
  const cached = readJsonCache<ChatProfile[]>(CHAT_PROFILES_CACHE_KEY);
  if (Array.isArray(cached) && cached.length > 0) {
    lastSig = cached.map((p) => `${p.id}:${p.updatedAt || ''}:${p.lastSeenAt || ''}:${p.e2eePublicKey ? p.e2eePublicKey.slice(-12) : ''}:${p.status}`).join('|');
    onUpdate(cached);
  }

  const emitProfiles = (rows: ChatProfile[]) => {
    const sig = rows.map((p) => `${p.id}:${p.updatedAt || ''}:${p.lastSeenAt || ''}:${p.e2eePublicKey ? p.e2eePublicKey.slice(-12) : ''}:${p.status}`).join('|');
    if (sig === lastSig) return;
    lastSig = sig;
    writeJsonCache(CHAT_PROFILES_CACHE_KEY, rows);
    onUpdate(rows);
  };

  const fetchPhpProfiles = async () => {
    try {
      const { res, data } = await phpChatRequest('chat_profiles');
      if (res.ok && data?.ok && Array.isArray(data.profiles)) {
        const rows = data.profiles.map((p: any) => normalizeProfile(p));
        rows.sort((a: ChatProfile, b: ChatProfile) => a.displayName.localeCompare(b.displayName, 'fa'));
        emitProfiles(rows);
      }
    } catch {
      // ignore transient poll errors
    }
  };

  if (isPhpChatBackendActive()) {
    return setupPhpPolling('profiles', 20000, fetchPhpProfiles);
  }

  let unsubFs: (() => void) | null = null;
  let unsubPoll: (() => void) | null = null;
  let unsubMode: (() => void) | null = null;

  const startPhpMode = () => {
    if (unsubFs) {
      unsubFs();
      unsubFs = null;
    }
    if (!unsubPoll) {
      unsubPoll = setupPhpPolling('profiles', 20000, fetchPhpProfiles);
    }
  };

  unsubMode = subscribeDedicatedHostMysqlStatus((active) => {
    if (active) startPhpMode();
  });

  const q = query(collection(db, 'chat_profiles'), limit(200));
  unsubFs = onSnapshot(
    q,
    (snap) => {
      if (isPhpChatBackendActive()) return;
      const rows: ChatProfile[] = snap.docs.map((d) =>
        normalizeProfile(d.data() as Partial<ChatProfile>, d.id)
      );
      rows.sort((a, b) => a.displayName.localeCompare(b.displayName, 'fa'));
      onUpdate(rows);
    },
    (err) => {
      if (!isPhpChatBackendActive()) {
        handleChatFirestoreError(err, ChatOperationType.LIST, 'chat_profiles');
      }
    }
  );

  return () => {
    if (unsubFs) unsubFs();
    if (unsubPoll) unsubPoll();
    if (unsubMode) unsubMode();
  };
}

export function subscribeToUserChatRooms(
  profileId: string,
  onUpdate: (rooms: ChatRoom[]) => void
): () => void {
  const cacheKey = `${CHAT_ROOMS_CACHE_PREFIX}${profileId}`;
  let lastSig = '';
  const cached = readJsonCache<ChatRoom[]>(cacheKey);
  if (Array.isArray(cached) && cached.length > 0) {
    lastSig = cached.map((r) => `${r.id}:${r.updatedAt || ''}:${r.lastMessageAt || ''}:${r.lastMessageText || ''}:${Object.keys(r.e2eeEnvelopes || {}).length}`).join('|');
    onUpdate(cached);
  }

  const emitRooms = (rooms: ChatRoom[]) => {
    const sig = rooms.map((r) => `${r.id}:${r.updatedAt || ''}:${r.lastMessageAt || ''}:${r.lastMessageText || ''}:${Object.keys(r.e2eeEnvelopes || {}).length}`).join('|');
    if (sig === lastSig) return;
    lastSig = sig;
    writeJsonCache(cacheKey, rooms);
    onUpdate(rooms);
  };

  const fetchPhpRooms = async () => {
    const token = getActiveChatToken();
    if (!token) return;
    try {
      const { res, data } = await phpChatRequest('chat_rooms', { token });
      if (res.ok && data?.ok && Array.isArray(data.rooms)) {
        emitRooms(data.rooms as ChatRoom[]);
      }
    } catch {
      // ignore transient errors
    }
  };

  if (isPhpChatBackendActive()) {
    return setupPhpPolling('rooms', 6000, fetchPhpRooms, undefined, {
      allowHidden: true,
      hiddenIntervalMs: 12000,
    });
  }

  let unsubFs: (() => void) | null = null;
  let unsubPoll: (() => void) | null = null;
  let unsubMode: (() => void) | null = null;

  const startPhpMode = () => {
    if (unsubFs) {
      unsubFs();
      unsubFs = null;
    }
    if (!unsubPoll) {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('chat-backend-switched'));
      }
      unsubPoll = setupPhpPolling('rooms', 6000, fetchPhpRooms, undefined, {
        allowHidden: true,
        hiddenIntervalMs: 12000,
      });
    }
  };

  unsubMode = subscribeDedicatedHostMysqlStatus((active) => {
    if (active) startPhpMode();
  });

  const q = query(
    collection(db, 'chat_rooms'),
    where('participantIds', 'array-contains', profileId),
    limit(100)
  );
  unsubFs = onSnapshot(
    q,
    (snap) => {
      if (isPhpChatBackendActive()) return;
      const rooms: ChatRoom[] = snap.docs.map((d) => ({
        ...(d.data() as ChatRoom),
        id: (d.data() as ChatRoom).id || d.id,
      }));
      rooms.sort((a, b) => {
        const ta = a.lastMessageAt || a.updatedAt || a.createdAt || '';
        const tb = b.lastMessageAt || b.updatedAt || b.createdAt || '';
        return tb.localeCompare(ta);
      });
      onUpdate(rooms);
    },
    (err) => {
      if (!isPhpChatBackendActive()) {
        handleChatFirestoreError(err, ChatOperationType.LIST, 'chat_rooms');
      }
    }
  );

  return () => {
    if (unsubFs) unsubFs();
    if (unsubPoll) unsubPoll();
    if (unsubMode) unsubMode();
  };
}

export function subscribeToAllChatRoomsAdmin(
  onUpdate: (rooms: ChatRoom[]) => void
): () => void {
  const fetchPhpAdminRooms = async () => {
    const adminToken = getStoredAdminToken();
    if (!adminToken) return;
    try {
      const { res, data } = await phpChatRequest('chat_rooms', {
        token: adminToken,
        params: { all: '1' },
      });
      if (res.ok && data?.ok && Array.isArray(data.rooms)) {
        onUpdate(data.rooms as ChatRoom[]);
      }
    } catch {
      // ignore transient errors
    }
  };

  if (isPhpChatBackendActive()) {
    return setupPhpPolling('rooms', 6000, fetchPhpAdminRooms);
  }

  let unsubFs: (() => void) | null = null;
  let unsubPoll: (() => void) | null = null;
  let unsubMode: (() => void) | null = null;

  const startPhpMode = () => {
    if (unsubFs) {
      unsubFs();
      unsubFs = null;
    }
    if (!unsubPoll) {
      unsubPoll = setupPhpPolling('rooms', 6000, fetchPhpAdminRooms);
    }
  };

  unsubMode = subscribeDedicatedHostMysqlStatus((active) => {
    if (active) startPhpMode();
  });

  const q = query(collection(db, 'chat_rooms'), limit(150));
  unsubFs = onSnapshot(
    q,
    (snap) => {
      if (isPhpChatBackendActive()) return;
      const rooms: ChatRoom[] = snap.docs.map((d) => ({
        ...(d.data() as ChatRoom),
        id: (d.data() as ChatRoom).id || d.id,
      }));
      rooms.sort((a, b) => {
        const ta = a.lastMessageAt || a.updatedAt || a.createdAt || '';
        const tb = b.lastMessageAt || b.updatedAt || b.createdAt || '';
        return tb.localeCompare(ta);
      });
      onUpdate(rooms);
    },
    (err) => {
      if (!isPhpChatBackendActive()) {
        handleChatFirestoreError(err, ChatOperationType.LIST, 'chat_rooms');
      }
    }
  );

  return () => {
    if (unsubFs) unsubFs();
    if (unsubPoll) unsubPoll();
    if (unsubMode) unsubMode();
  };
}

// Keep latest PHP readStates map per room so subscribeToRoomReadStates stays lightweight
const phpRoomReadStatesCache = new Map<string, Record<string, string>>();
const phpReadStateListeners = new Map<string, Set<(rs: Record<string, string>) => void>>();

function emitPhpReadStates(roomId: string, rs: Record<string, string>): void {
  phpRoomReadStatesCache.set(roomId, rs);
  const set = phpReadStateListeners.get(roomId);
  if (set) {
    set.forEach((fn) => {
      try {
        fn(rs);
      } catch {
        // ignore
      }
    });
  }
}

export function subscribeToRoomMessages(
  roomId: string,
  pageSize: number,
  onUpdate: (messages: ChatMessage[], oldestDoc: QueryDocumentSnapshot<DocumentData> | null, hasMore: boolean) => void
): () => void {
  const msgCacheKey = `${CHAT_MSGS_CACHE_PREFIX}${roomId}`;
  let lastMsgSig = '';
  const cachedMsgs = readJsonCache<ChatMessage[]>(msgCacheKey);
  if (Array.isArray(cachedMsgs) && cachedMsgs.length > 0) {
    lastMsgSig = cachedMsgs.map((m) => `${m.id}:${m.updatedAt || m.createdAt}:${m.isDeleted ? 1 : 0}:${Object.keys(m.reactions || {}).length}`).join('|');
    const oldestIso = cachedMsgs[0]?.createdAt || '';
    const cursor = oldestIso
      ? ({ __phpBeforeIso: oldestIso } as unknown as QueryDocumentSnapshot<DocumentData>)
      : null;
    onUpdate(cachedMsgs, cursor, cachedMsgs.length >= pageSize);
  }

  if (isPhpChatBackendActive()) {
    return setupPhpPolling(
      'messages',
      3000,
      async () => {
        const token = getActiveChatToken() || getStoredAdminToken();
        if (!token) return;
        try {
          const { res, data } = await phpChatRequest('chat_messages', {
            token,
            params: { roomId, limit: pageSize },
          });
          if (res.ok && data?.ok && Array.isArray(data.messages)) {
            const messages = data.messages as ChatMessage[];
            if (data.readStates && typeof data.readStates === 'object') {
              emitPhpReadStates(roomId, data.readStates as Record<string, string>);
            }
            const sig = messages.map((m) => `${m.id}:${m.updatedAt || m.createdAt}:${m.isDeleted ? 1 : 0}:${Object.keys(m.reactions || {}).length}`).join('|');
            if (sig === lastMsgSig) return;
            lastMsgSig = sig;
            writeJsonCache(msgCacheKey, messages.slice(-40));
            const oldestIso = messages.length > 0 ? messages[0].createdAt : '';
            const cursor = oldestIso
              ? ({ __phpBeforeIso: oldestIso } as unknown as QueryDocumentSnapshot<DocumentData>)
              : null;
            onUpdate(messages, cursor, Boolean(data.hasMore));
          }
        } catch {
          // ignore transient poll errors
        }
      },
      roomId
    );
  }

  const path = `chat_rooms/${roomId}/messages`;
  const q = query(
    collection(db, 'chat_rooms', roomId, 'messages'),
    orderBy('createdAt', 'desc'),
    limit(pageSize)
  );
  return onSnapshot(
    q,
    (snap) => {
      const docs = snap.docs;
      const oldest = docs.length > 0 ? docs[docs.length - 1] : null;
      const messages: ChatMessage[] = docs
        .map((d) => ({ ...(d.data() as ChatMessage), id: (d.data() as ChatMessage).id || d.id }))
        .reverse();
      onUpdate(messages, oldest, docs.length >= pageSize);
    },
    (err) => {
      handleChatFirestoreError(err, ChatOperationType.LIST, path);
    }
  );
}

export async function loadOlderRoomMessages(
  roomId: string,
  cursorDoc: QueryDocumentSnapshot<DocumentData>,
  pageSize = 30
): Promise<{ messages: ChatMessage[]; oldestDoc: QueryDocumentSnapshot<DocumentData> | null; hasMore: boolean }> {
  const phpBefore = (cursorDoc as unknown as { __phpBeforeIso?: string })?.__phpBeforeIso;
  if (isPhpChatBackendActive() || phpBefore) {
    const token = getActiveChatToken() || getStoredAdminToken();
    if (!token || !phpBefore) {
      return { messages: [], oldestDoc: null, hasMore: false };
    }
    try {
      const { res, data } = await phpChatRequest('chat_messages', {
        token,
        params: { roomId, limit: pageSize, before: phpBefore },
      });
      if (res.ok && data?.ok && Array.isArray(data.messages)) {
        const messages = data.messages as ChatMessage[];
        const oldestIso = messages.length > 0 ? messages[0].createdAt : '';
        const nextCursor = oldestIso
          ? ({ __phpBeforeIso: oldestIso } as unknown as QueryDocumentSnapshot<DocumentData>)
          : null;
        return { messages, oldestDoc: nextCursor, hasMore: Boolean(data.hasMore) };
      }
    } catch {
      // fall through
    }
    return { messages: [], oldestDoc: null, hasMore: false };
  }

  const path = `chat_rooms/${roomId}/messages`;
  try {
    const q = query(
      collection(db, 'chat_rooms', roomId, 'messages'),
      orderBy('createdAt', 'desc'),
      startAfter(cursorDoc),
      limit(pageSize)
    );
    const snap = await getDocs(q);
    const docs = snap.docs;
    const oldest = docs.length > 0 ? docs[docs.length - 1] : null;
    const messages: ChatMessage[] = docs
      .map((d) => ({ ...(d.data() as ChatMessage), id: (d.data() as ChatMessage).id || d.id }))
      .reverse();
    return { messages, oldestDoc: oldest, hasMore: docs.length >= pageSize };
  } catch (err) {
    handleChatFirestoreError(err, ChatOperationType.LIST, path);
    return { messages: [], oldestDoc: null, hasMore: false };
  }
}

export async function openOrCreateDirectRoom(
  me: ChatProfile,
  other: ChatProfile
): Promise<ChatRoom> {
  if (isPhpChatBackendActive()) {
    const token = getActiveChatToken();
    const { res, data } = await phpChatRequest('chat_open_direct', {
      token,
      body: { otherProfileId: other.id },
    });
    if (!res.ok || !data?.ok || !data?.room) {
      throw new Error(data?.error || 'ایجاد گفتگوی خصوصی انجام نشد.');
    }
    notifyPhpChatRefresh('rooms');
    return data.room as ChatRoom;
  }

  const directKey = makeDirectKey(me.id, other.id);
  const existingQuery = query(
    collection(db, 'chat_rooms'),
    where('directKey', '==', directKey),
    limit(1)
  );
  try {
    const snap = await getDocs(existingQuery);
    if (!snap.empty) {
      const existing = snap.docs[0].data() as ChatRoom;
      return { ...existing, id: existing.id || snap.docs[0].id };
    }
  } catch (err) {
    handleChatFirestoreError(err, ChatOperationType.LIST, 'chat_rooms');
  }

  const nowIso = new Date().toISOString();
  const roomId = directKey.length <= 115 ? directKey : genChatId('dm');
  const room: ChatRoom = {
    id: roomId,
    type: 'direct',
    title: other.displayName.slice(0, 100),
    creatorId: me.id,
    participantIds: [me.id, other.id],
    participantNames: {
      [me.id]: me.displayName.slice(0, 80),
      [other.id]: other.displayName.slice(0, 80),
    },
    adminIds: [me.id, other.id].slice(0, 10),
    directKey,
    memberCount: 2,
    isArchived: false,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  try {
    await setDoc(doc(db, 'chat_rooms', roomId), room);
    return room;
  } catch (err) {
    handleChatFirestoreError(err, ChatOperationType.CREATE, `chat_rooms/${roomId}`);
    throw err;
  }
}

export async function createGroupRoom(params: {
  creator: ChatProfile;
  title: string;
  description?: string;
  members: ChatProfile[];
  maxGroupMembers: number;
}): Promise<ChatRoom> {
  if (isPhpChatBackendActive()) {
    const token = getActiveChatToken();
    const { res, data } = await phpChatRequest('chat_create_group', {
      token,
      body: {
        title: params.title,
        description: params.description || '',
        memberIds: params.members.map((m) => m.id),
      },
    });
    if (!res.ok || !data?.ok || !data?.room) {
      throw new Error(data?.error || 'ایجاد گروه انجام نشد.');
    }
    notifyPhpChatRefresh('rooms');
    return data.room as ChatRoom;
  }

  const maxAllowed = Math.min(50, Math.max(2, params.maxGroupMembers));
  const uniqueMap = new Map<string, ChatProfile>();
  uniqueMap.set(params.creator.id, params.creator);
  for (const m of params.members) {
    if (uniqueMap.size >= maxAllowed) break;
    if (m?.id) uniqueMap.set(m.id, m);
  }
  const participants = Array.from(uniqueMap.values());
  const participantIds = participants.map((p) => p.id);
  const participantNames: Record<string, string> = {};
  for (const p of participants) {
    participantNames[p.id] = p.displayName.slice(0, 80);
  }

  const nowIso = new Date().toISOString();
  const roomId = genChatId('grp');
  const room: ChatRoom = {
    id: roomId,
    type: 'group',
    title: params.title.trim().slice(0, 100),
    ...(params.description?.trim() ? { description: params.description.trim().slice(0, 300) } : {}),
    creatorId: params.creator.id,
    participantIds,
    participantNames,
    adminIds: [params.creator.id],
    memberCount: participantIds.length,
    isArchived: false,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const welcomeMsgId = genChatId('sys');
  const welcomeMsg: ChatMessage = {
    id: welcomeMsgId,
    roomId,
    senderId: params.creator.id,
    senderName: params.creator.displayName.slice(0, 80),
    text: `گروه «${room.title}» توسط ${params.creator.displayName} ایجاد شد.`,
    type: 'system',
    createdAt: nowIso,
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'chat_rooms', roomId), room);
    batch.set(doc(db, 'chat_rooms', roomId, 'messages', welcomeMsgId), welcomeMsg);
    batch.update(doc(db, 'chat_rooms', roomId), {
      lastMessageText: truncatePreview(welcomeMsg.text),
      lastMessageSenderName: welcomeMsg.senderName,
      lastMessageSenderId: welcomeMsg.senderId,
      lastMessageAt: nowIso,
      updatedAt: nowIso,
    });
    await batch.commit();
    return {
      ...room,
      lastMessageText: truncatePreview(welcomeMsg.text),
      lastMessageSenderName: welcomeMsg.senderName,
      lastMessageSenderId: welcomeMsg.senderId,
      lastMessageAt: nowIso,
    };
  } catch (err) {
    handleChatFirestoreError(err, ChatOperationType.CREATE, `chat_rooms/${roomId}`);
    throw err;
  }
}

export function getChatAttachmentPreview(
  type: ChatMessageType,
  attachment?: ChatMessageAttachment | null,
  fallbackText?: string
): string {
  const cleanText = String(fallbackText || '').trim();
  if (cleanText) return truncatePreview(cleanText, 120);
  if (type === 'image') return '📷 تصویر';
  if (type === 'video') return '🎬 ویدیو';
  if (type === 'audio') return '🎤 پیام صوتی';
  if (type === 'file') return `📎 ${attachment?.fileName || 'فایل'}`;
  if (type === 'location') return `📍 ${attachment?.locationLabel || 'موقعیت جغرافیایی'}`;
  if (type === 'contact') return `👤 مخاطب: ${attachment?.contactName || ''}`.trim();
  return '';
}

export async function compressImageForChat(file: File, maxDim = 1600, quality = 0.82): Promise<File> {
  if (!file.type.startsWith('image/') || file.type === 'image/gif') return file;
  if (file.size <= 380 * 1024) return file;
  return new Promise((resolve) => {
    const img = new Image();
    const objUrl = URL.createObjectURL(file);
    img.onload = () => {
      try {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objUrl);
          resolve(file);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objUrl);
            if (!blob || blob.size >= file.size) {
              resolve(file);
              return;
            }
            const nextName = file.name.replace(/\.[^.]+$/, '') + '.jpg';
            resolve(new File([blob], nextName, { type: 'image/jpeg' }));
          },
          'image/jpeg',
          quality
        );
      } catch {
        URL.revokeObjectURL(objUrl);
        resolve(file);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      resolve(file);
    };
    img.src = objUrl;
  });
}

export async function uploadChatMediaFile(
  roomId: string,
  file: File,
  options?: { skipImageCompression?: boolean }
): Promise<{
  url: string;
  mimeType: string;
  fileName: string;
  fileSize: number;
}> {
  const token = getActiveChatToken();
  if (!token) {
    throw new Error('لطفاً ابتدا وارد حساب چت خود شوید.');
  }
  const shouldCompress = !options?.skipImageCompression && file.type.startsWith('image/');
  const safeFile = shouldCompress ? await compressImageForChat(file) : file;
  const maxBytes = 35 * 1024 * 1024;
  if (safeFile.size <= 0 || safeFile.size > maxBytes) {
    throw new Error('حجم فایل باید کمتر از ۳۵ مگابایت باشد.');
  }
  const qp = {
    roomId,
    name: safeFile.name || 'file',
    mime: safeFile.type || 'application/octet-stream',
  };
  const nodeQuery = new URLSearchParams(qp).toString();
  const { res, data } = await chatApiFetch(
    `/api/chat/upload?${nodeQuery}`,
    'chat_upload',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': safeFile.type || 'application/octet-stream',
      },
      body: safeFile,
    },
    qp
  );
  if (!res.ok || !data?.ok || !data?.url) {
    throw new Error(data?.error || 'آپلود فایل ناموفق بود. لطفاً دوباره تلاش کنید.');
  }
  return {
    url: String(data.url),
    mimeType: String(data.mimeType || safeFile.type || 'application/octet-stream'),
    fileName: String(data.fileName || safeFile.name || 'file'),
    fileSize: Number(data.fileSize || safeFile.size),
  };
}

export async function sendChatMessage(params: {
  room: ChatRoom;
  sender: ChatProfile;
  text: string;
  type?: ChatMessageType;
  attachment?: ChatMessageAttachment;
  maxMessageLength: number;
  replyTo?: ChatMessage | null;
  isEncrypted?: boolean;
  replyPreviewOverride?: string;
}): Promise<ChatMessage> {
  const msgType: ChatMessageType = params.type || 'text';
  const isEnc = Boolean(params.isEncrypted) || String(params.text || '').startsWith('🔒E2EE1:') || String(params.text || '').startsWith('🔒E2EE2:');
  const maxLen = isEnc ? 8000 : Math.min(2000, Math.max(100, params.maxMessageLength));
  const cleanText = String(params.text || '').trim().slice(0, maxLen);
  if (msgType === 'text' && !cleanText) {
    throw new Error('متن پیام نمی‌تواند خالی باشد.');
  }
  if (msgType !== 'text' && !params.attachment) {
    throw new Error('پیوست پیام یافت نشد.');
  }

  const replyPreview = isEnc
    ? '🔒 پیام رمزگذاری‌شده'
    : params.replyTo
      ? params.replyTo.isDeleted
        ? 'پیام حذف‌شده'
        : params.replyPreviewOverride ??
          getChatAttachmentPreview(params.replyTo.type, params.replyTo.attachment, params.replyTo.text)
      : '';

  if (isPhpChatBackendActive()) {
    const token = getActiveChatToken();
    const { res, data } = await phpChatRequest('chat_send_message', {
      token,
      body: {
        roomId: params.room.id,
        text: cleanText,
        type: msgType,
        ...(isEnc ? { isEncrypted: true } : {}),
        ...(params.attachment ? { attachment: params.attachment } : {}),
        replyTo: params.replyTo
          ? {
              id: params.replyTo.id,
              text: replyPreview,
              senderName: params.replyTo.senderName,
            }
          : null,
      },
    });
    if (!res.ok || !data?.ok || !data?.message) {
      throw new Error(data?.error || 'ارسال پیام ناموفق بود.');
    }
    const msg = data.message as ChatMessage;
    setLocalReadAt(params.sender.id, params.room.id, msg.createdAt);
    notifyPhpChatRefresh('messages', params.room.id);
    notifyPhpChatRefresh('rooms');
    return msg;
  }

  const nowIso = new Date().toISOString();
  const msgId = genChatId('msg');
  const preview = isEnc
    ? '🔒 پیام رمزگذاری‌شده'
    : getChatAttachmentPreview(msgType, params.attachment, cleanText);
  const msg: ChatMessage = {
    id: msgId,
    roomId: params.room.id,
    senderId: params.sender.id,
    senderName: params.sender.displayName.slice(0, 80),
    ...(params.sender.linkedMemberId ? { senderMemberId: params.sender.linkedMemberId.slice(0, 80) } : {}),
    text: cleanText,
    type: msgType,
    ...(isEnc ? { isEncrypted: true } : {}),
    ...(params.attachment ? { attachment: params.attachment } : {}),
    ...(params.replyTo
      ? {
          replyToId: params.replyTo.id.slice(0, 80),
          replyToText: truncatePreview(replyPreview, 120),
          replyToSenderName: params.replyTo.senderName.slice(0, 80),
        }
      : {}),
    isDeleted: false,
    createdAt: nowIso,
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'chat_rooms', params.room.id, 'messages', msgId), msg);
    batch.update(doc(db, 'chat_rooms', params.room.id), {
      lastMessageText: truncatePreview(preview, 120),
      lastMessageSenderName: msg.senderName,
      lastMessageSenderId: msg.senderId,
      lastMessageAt: nowIso,
      updatedAt: nowIso,
    });
    batch.set(doc(db, 'chat_rooms', params.room.id, 'read_states', params.sender.id), {
      profileId: params.sender.id,
      roomId: params.room.id,
      lastReadAt: nowIso,
    });
    await batch.commit();
    setLocalReadAt(params.sender.id, params.room.id, nowIso);
    return msg;
  } catch (err) {
    handleChatFirestoreError(err, ChatOperationType.WRITE, `chat_rooms/${params.room.id}/messages/${msgId}`);
    throw err;
  }
}

export async function softDeleteChatMessage(roomId: string, messageId: string): Promise<void> {
  if (isPhpChatBackendActive()) {
    const token = getActiveChatToken() || getStoredAdminToken();
    const { res, data } = await phpChatRequest('chat_delete_message', {
      token,
      body: { roomId, messageId },
    });
    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || 'حذف پیام ناموفق بود.');
    }
    notifyPhpChatRefresh('messages', roomId);
    return;
  }

  const nowIso = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'chat_rooms', roomId, 'messages', messageId), {
      text: 'این پیام حذف شد.',
      isDeleted: true,
      updatedAt: nowIso,
    });
  } catch (err) {
    handleChatFirestoreError(err, ChatOperationType.UPDATE, `chat_rooms/${roomId}/messages/${messageId}`);
    throw err;
  }
}

export async function markRoomAsRead(roomId: string, profileId: string, iso?: string): Promise<void> {
  const lastReadAt = iso || new Date().toISOString();
  setLocalReadAt(profileId, roomId, lastReadAt);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('chat-room-read', { detail: { roomId, profileId, iso: lastReadAt } }));
  }
  if (isPhpChatBackendActive()) {
    const token = getActiveChatToken();
    if (!token) return;
    try {
      await phpChatRequest('chat_mark_read', { token, body: { roomId, iso: lastReadAt } });
    } catch {
      // ignore transient error
    }
    return;
  }

  try {
    await setDoc(doc(db, 'chat_rooms', roomId, 'read_states', profileId), {
      profileId,
      roomId,
      lastReadAt,
    });
  } catch (err) {
    handleChatFirestoreError(err, ChatOperationType.WRITE, `chat_rooms/${roomId}/read_states/${profileId}`);
  }
}

export async function updateGroupMembers(params: {
  room: ChatRoom;
  actor: ChatProfile;
  nextMembers: ChatProfile[];
  systemText: string;
  maxGroupMembers: number;
}): Promise<void> {
  if (isPhpChatBackendActive()) {
    const token = getActiveChatToken() || getStoredAdminToken();
    const { res, data } = await phpChatRequest('chat_update_group_members', {
      token,
      body: {
        roomId: params.room.id,
        participantIds: params.nextMembers.map((m) => m.id),
        systemText: params.systemText,
      },
    });
    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || 'به‌روزرسانی اعضای گروه انجام نشد.');
    }
    notifyPhpChatRefresh('rooms');
    notifyPhpChatRefresh('messages', params.room.id);
    return;
  }

  const maxAllowed = Math.min(50, Math.max(2, params.maxGroupMembers));
  const unique = new Map<string, ChatProfile>();
  for (const m of params.nextMembers) {
    if (unique.size >= maxAllowed) break;
    if (m?.id) unique.set(m.id, m);
  }
  const participantIds = Array.from(unique.keys());
  if (participantIds.length === 0) return;

  const participantNames: Record<string, string> = {};
  for (const m of unique.values()) {
    participantNames[m.id] = m.displayName.slice(0, 80);
  }
  const validAdmins = params.room.adminIds.filter((id) => participantIds.includes(id));
  const adminIds = validAdmins.length > 0 ? validAdmins : [participantIds[0]];

  const nowIso = new Date().toISOString();
  const sysId = genChatId('sys');
  const sysMsg: ChatMessage = {
    id: sysId,
    roomId: params.room.id,
    senderId: params.actor.id,
    senderName: params.actor.displayName.slice(0, 80),
    text: params.systemText.slice(0, 300),
    type: 'system',
    createdAt: nowIso,
  };

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'chat_rooms', params.room.id), {
      participantIds,
      participantNames,
      adminIds,
      memberCount: participantIds.length,
      lastMessageText: truncatePreview(sysMsg.text, 120),
      lastMessageSenderName: sysMsg.senderName,
      lastMessageSenderId: sysMsg.senderId,
      lastMessageAt: nowIso,
      updatedAt: nowIso,
    });
    batch.set(doc(db, 'chat_rooms', params.room.id, 'messages', sysId), sysMsg);
    await batch.commit();
  } catch (err) {
    handleChatFirestoreError(err, ChatOperationType.UPDATE, `chat_rooms/${params.room.id}`);
    throw err;
  }
}

export async function updateGroupInfo(params: {
  roomId: string;
  title: string;
  description?: string;
}): Promise<void> {
  if (isPhpChatBackendActive()) {
    const token = getActiveChatToken() || getStoredAdminToken();
    const { res, data } = await phpChatRequest('chat_update_group_info', {
      token,
      body: params,
    });
    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || 'ویرایش اطلاعات گروه انجام نشد.');
    }
    notifyPhpChatRefresh('rooms');
    return;
  }

  const nowIso = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'chat_rooms', params.roomId), {
      title: params.title.trim().slice(0, 100),
      description: (params.description || '').trim().slice(0, 300),
      updatedAt: nowIso,
    });
  } catch (err) {
    handleChatFirestoreError(err, ChatOperationType.UPDATE, `chat_rooms/${params.roomId}`);
    throw err;
  }
}

export async function fetchRoomMeta(roomId: string): Promise<ChatRoom | null> {
  if (isPhpChatBackendActive()) {
    const token = getActiveChatToken() || getStoredAdminToken();
    if (!token) return null;
    try {
      const { res, data } = await phpChatRequest('chat_room_get', {
        token,
        params: { roomId },
      });
      return res.ok && data?.ok && data?.room ? (data.room as ChatRoom) : null;
    } catch {
      return null;
    }
  }

  try {
    const snap = await getDoc(doc(db, 'chat_rooms', roomId));
    return snap.exists() ? ({ ...(snap.data() as ChatRoom), id: snap.id }) : null;
  } catch (err) {
    handleChatFirestoreError(err, ChatOperationType.GET, `chat_rooms/${roomId}`);
    return null;
  }
}

export async function archiveChatRoom(roomId: string, archived: boolean): Promise<void> {
  if (isPhpChatBackendActive()) {
    const token = getStoredAdminToken() || getActiveChatToken();
    const { res, data } = await phpChatRequest('chat_archive_room', {
      token,
      body: { roomId, archived },
    });
    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || 'تغییر وضعیت بایگانی انجام نشد.');
    }
    notifyPhpChatRefresh('rooms');
    return;
  }

  try {
    await updateDoc(doc(db, 'chat_rooms', roomId), {
      isArchived: archived,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleChatFirestoreError(err, ChatOperationType.UPDATE, `chat_rooms/${roomId}`);
    throw err;
  }
}

export async function removeReadState(roomId: string, profileId: string): Promise<void> {
  if (isPhpChatBackendActive()) return;
  try {
    await deleteDoc(doc(db, 'chat_rooms', roomId, 'read_states', profileId));
  } catch {
    // ignore cleanup error
  }
}

let lastPresenceWriteMs = 0;

export async function updateMyLastSeen(profileId: string, force = false): Promise<void> {
  if (!profileId) return;
  const nowMs = Date.now();
  if (!force && nowMs - lastPresenceWriteMs < 75_000) return;
  lastPresenceWriteMs = nowMs;

  if (isPhpChatBackendActive()) {
    const token = getActiveChatToken();
    if (!token) return;
    try {
      await phpChatRequest('chat_heartbeat', { token, method: 'POST' });
    } catch {
      // ignore transient presence errors
    }
    return;
  }

  const nowIso = new Date(nowMs).toISOString();
  try {
    await updateDoc(doc(db, 'chat_profiles', profileId), {
      lastSeenAt: nowIso,
      updatedAt: nowIso,
    });
  } catch {
    // ignore transient presence errors
  }
}

export async function editChatMessage(params: {
  roomId: string;
  messageId: string;
  text: string;
  maxMessageLength: number;
  updateRoomPreview?: boolean;
  isEncrypted?: boolean;
}): Promise<void> {
  const isEnc = Boolean(params.isEncrypted) || String(params.text || '').startsWith('🔒E2EE1:') || String(params.text || '').startsWith('🔒E2EE2:');
  if (isPhpChatBackendActive()) {
    const token = getActiveChatToken();
    const { res, data } = await phpChatRequest('chat_edit_message', {
      token,
      body: {
        roomId: params.roomId,
        messageId: params.messageId,
        text: params.text,
        updateRoomPreview: Boolean(params.updateRoomPreview),
        ...(isEnc ? { isEncrypted: true } : {}),
      },
    });
    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || 'ویرایش پیام انجام نشد.');
    }
    notifyPhpChatRefresh('messages', params.roomId);
    if (params.updateRoomPreview) notifyPhpChatRefresh('rooms');
    return;
  }

  const maxLen = isEnc ? 8000 : Math.min(2000, Math.max(100, params.maxMessageLength));
  const cleanText = String(params.text || '').trim().slice(0, maxLen);
  if (!cleanText) {
    throw new Error('متن پیام نمی‌تواند خالی باشد.');
  }
  const nowIso = new Date().toISOString();
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'chat_rooms', params.roomId, 'messages', params.messageId), {
      text: cleanText,
      isEdited: true,
      ...(isEnc ? { isEncrypted: true } : {}),
      updatedAt: nowIso,
    });
    if (params.updateRoomPreview) {
      batch.update(doc(db, 'chat_rooms', params.roomId), {
        lastMessageText: isEnc ? '🔒 پیام رمزگذاری‌شده' : truncatePreview(cleanText, 120),
        updatedAt: nowIso,
      });
    }
    await batch.commit();
  } catch (err) {
    handleChatFirestoreError(err, ChatOperationType.UPDATE, `chat_rooms/${params.roomId}/messages/${params.messageId}`);
    throw err;
  }
}

export async function toggleMessageReaction(params: {
  roomId: string;
  messageId: string;
  emoji: string;
  profileId: string;
  currentReactions?: Record<string, string[]>;
}): Promise<void> {
  if (isPhpChatBackendActive()) {
    const token = getActiveChatToken();
    const { res, data } = await phpChatRequest('chat_react_message', {
      token,
      body: {
        roomId: params.roomId,
        messageId: params.messageId,
        emoji: params.emoji,
      },
    });
    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || 'ثبت واکنش انجام نشد.');
    }
    notifyPhpChatRefresh('messages', params.roomId);
    return;
  }

  const next: Record<string, string[]> = {};
  const source = params.currentReactions || {};
  for (const [key, users] of Object.entries(source)) {
    if (Array.isArray(users) && users.length > 0 && Object.keys(next).length < 12) {
      next[key] = Array.from(new Set(users.filter((u) => typeof u === 'string')));
    }
  }

  const list = next[params.emoji] ? [...next[params.emoji]] : [];
  const existingIdx = list.indexOf(params.profileId);
  if (existingIdx >= 0) {
    list.splice(existingIdx, 1);
  } else if (Object.keys(next).length < 12 || next[params.emoji]) {
    list.push(params.profileId);
  }

  if (list.length > 0) {
    next[params.emoji] = list;
  } else {
    delete next[params.emoji];
  }

  try {
    await updateDoc(doc(db, 'chat_rooms', params.roomId, 'messages', params.messageId), {
      reactions: next,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleChatFirestoreError(err, ChatOperationType.UPDATE, `chat_rooms/${params.roomId}/messages/${params.messageId}`);
    throw err;
  }
}

export async function pinRoomMessage(params: {
  roomId: string;
  message: ChatMessage;
  previousPinnedId?: string;
}): Promise<void> {
  if (isPhpChatBackendActive()) {
    const token = getActiveChatToken() || getStoredAdminToken();
    const { res, data } = await phpChatRequest('chat_pin_message', {
      token,
      body: {
        roomId: params.roomId,
        messageId: params.message.id,
        previousPinnedId: params.previousPinnedId || '',
        unpin: false,
      },
    });
    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || 'سنجاق کردن پیام انجام نشد.');
    }
    notifyPhpChatRefresh('rooms');
    notifyPhpChatRefresh('messages', params.roomId);
    return;
  }

  const nowIso = new Date().toISOString();
  try {
    const batch = writeBatch(db);
    if (params.previousPinnedId && params.previousPinnedId !== params.message.id) {
      batch.update(doc(db, 'chat_rooms', params.roomId, 'messages', params.previousPinnedId), {
        isPinned: false,
        updatedAt: nowIso,
      });
    }
    batch.update(doc(db, 'chat_rooms', params.roomId, 'messages', params.message.id), {
      isPinned: true,
      updatedAt: nowIso,
    });
    batch.update(doc(db, 'chat_rooms', params.roomId), {
      pinnedMessageId: params.message.id.slice(0, 80),
      pinnedMessageText: truncatePreview(params.message.text, 150),
      pinnedMessageSenderName: params.message.senderName.slice(0, 80),
      updatedAt: nowIso,
    });
    await batch.commit();
  } catch (err) {
    handleChatFirestoreError(err, ChatOperationType.UPDATE, `chat_rooms/${params.roomId}`);
    throw err;
  }
}

export async function unpinRoomMessage(params: {
  roomId: string;
  messageId?: string;
}): Promise<void> {
  if (isPhpChatBackendActive()) {
    const token = getActiveChatToken() || getStoredAdminToken();
    const { res, data } = await phpChatRequest('chat_pin_message', {
      token,
      body: {
        roomId: params.roomId,
        messageId: params.messageId || '',
        unpin: true,
      },
    });
    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || 'برداشتن سنجاق انجام نشد.');
    }
    notifyPhpChatRefresh('rooms');
    notifyPhpChatRefresh('messages', params.roomId);
    return;
  }

  const nowIso = new Date().toISOString();
  try {
    const batch = writeBatch(db);
    if (params.messageId) {
      batch.update(doc(db, 'chat_rooms', params.roomId, 'messages', params.messageId), {
        isPinned: false,
        updatedAt: nowIso,
      });
    }
    batch.update(doc(db, 'chat_rooms', params.roomId), {
      pinnedMessageId: '',
      pinnedMessageText: '',
      pinnedMessageSenderName: '',
      updatedAt: nowIso,
    });
    await batch.commit();
  } catch (err) {
    handleChatFirestoreError(err, ChatOperationType.UPDATE, `chat_rooms/${params.roomId}`);
    throw err;
  }
}

export function subscribeToRoomReadStates(
  roomId: string,
  onUpdate: (readStates: Record<string, string>) => void
): () => void {
  if (isPhpChatBackendActive()) {
    const cached = phpRoomReadStatesCache.get(roomId);
    if (cached) onUpdate(cached);
    let set = phpReadStateListeners.get(roomId);
    if (!set) {
      set = new Set();
      phpReadStateListeners.set(roomId, set);
    }
    set.add(onUpdate);
    return () => {
      const s = phpReadStateListeners.get(roomId);
      if (s) {
        s.delete(onUpdate);
        if (s.size === 0) phpReadStateListeners.delete(roomId);
      }
    };
  }

  const q = query(collection(db, 'chat_rooms', roomId, 'read_states'), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const map: Record<string, string> = {};
      for (const d of snap.docs) {
        const data = d.data() as { profileId?: string; lastReadAt?: string };
        const pid = data.profileId || d.id;
        if (pid && data.lastReadAt) {
          map[pid] = String(data.lastReadAt);
        }
      }
      onUpdate(map);
    },
    (err) => {
      handleChatFirestoreError(err, ChatOperationType.LIST, `chat_rooms/${roomId}/read_states`);
    }
  );
}

// ============================================================================
// End-to-End Encryption (E2EE) Public Key, Backup & Room Envelope Helpers
// ============================================================================

export async function publishChatE2eeKeyApi(
  profileId: string,
  publicKey: string,
  fingerprint: string
): Promise<boolean> {
  if (!profileId || !publicKey) return false;
  if (isPhpChatBackendActive()) {
    const token = getActiveChatToken();
    if (!token) return false;
    try {
      const { res, data } = await phpChatRequest('chat_e2ee_publish_key', {
        token,
        body: { publicKey, fingerprint },
      });
      if (res.ok && data?.ok) {
        notifyPhpChatRefresh('profiles');
        return true;
      }
    } catch {
      return false;
    }
    return false;
  }
  try {
    const nowIso = new Date().toISOString();
    await updateDoc(doc(db, 'chat_profiles', profileId), {
      e2eePublicKey: publicKey,
      e2eeFingerprint: fingerprint,
      e2eeUpdatedAt: nowIso,
      updatedAt: nowIso,
    });
    return true;
  } catch {
    return false;
  }
}

export async function saveChatE2eeBackupApi(
  profileId: string,
  backup: { v: number; salt: string; iv: string; ct: string; fingerprint?: string; updatedAt?: string }
): Promise<{ ok: boolean; error?: string }> {
  if (isPhpChatBackendActive()) {
    const token = getActiveChatToken();
    if (!token) return { ok: false, error: 'نشست کاربری فعال نیست.' };
    try {
      const { res, data } = await phpChatRequest('chat_e2ee_backup_save', {
        token,
        body: { backup },
      });
      if (res.ok && data?.ok) return { ok: true };
      return { ok: false, error: String(data?.error || 'ذخیره نسخه پشتیبان ناموفق بود.') };
    } catch {
      return { ok: false, error: 'ارتباط با سرور برقرار نشد.' };
    }
  }
  try {
    localStorage.setItem(`shajareh_chat_e2ee_backup_local_${profileId}`, JSON.stringify(backup));
    return { ok: true };
  } catch {
    return { ok: false, error: 'ذخیره نسخه پشتیبان ناموفق بود.' };
  }
}

export async function fetchChatE2eeBackupApi(
  profileId: string
): Promise<{ ok: boolean; backup?: { v: number; salt: string; iv: string; ct: string; fingerprint?: string; updatedAt?: string } | null; error?: string }> {
  if (isPhpChatBackendActive()) {
    const token = getActiveChatToken();
    if (!token) return { ok: false, error: 'نشست کاربری فعال نیست.' };
    try {
      const { res, data } = await phpChatRequest('chat_e2ee_backup_get', {
        token,
        method: 'GET',
      });
      if (res.ok && data?.ok) {
        return { ok: true, backup: data.backup || null };
      }
      return { ok: false, error: String(data?.error || 'دریافت نسخه پشتیبان ناموفق بود.') };
    } catch {
      return { ok: false, error: 'ارتباط با سرور برقرار نشد.' };
    }
  }
  try {
    const raw = localStorage.getItem(`shajareh_chat_e2ee_backup_local_${profileId}`);
    return { ok: true, backup: raw ? JSON.parse(raw) : null };
  } catch {
    return { ok: true, backup: null };
  }
}

export async function saveChatRoomEnvelopesApi(
  roomId: string,
  envelopes: Record<string, { senderId: string; senderPubKey: string; iv: string; ct: string }>
): Promise<boolean> {
  if (!roomId || Object.keys(envelopes).length === 0) return false;
  if (isPhpChatBackendActive()) {
    const token = getActiveChatToken();
    if (!token) return false;
    try {
      const { res, data } = await phpChatRequest('chat_e2ee_room_envelopes', {
        token,
        body: { roomId, envelopes },
      });
      if (res.ok && data?.ok) {
        notifyPhpChatRefresh('rooms');
        return true;
      }
    } catch {
      return false;
    }
    return false;
  }
  try {
    const ref = doc(db, 'chat_rooms', roomId);
    const snap = await getDoc(ref);
    if (!snap.exists()) return false;
    const existing = (snap.data().e2eeEnvelopes || {}) as Record<string, unknown>;
    await updateDoc(ref, {
      e2eeEnvelopes: { ...existing, ...envelopes },
      updatedAt: new Date().toISOString(),
    });
    return true;
  } catch {
    return false;
  }
}

