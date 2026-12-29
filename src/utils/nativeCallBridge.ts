/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { isCapacitorNativeApp } from './platformApi';

const DEFAULT_IRAN_PHP_ORIGIN = 'https://mashayekhkarian.ir';

interface NativeCallBridgePluginInterface {
  configure(options: {
    baseUrl: string;
    authToken: string;
    profileId: string;
    enabled: boolean;
    notificationsEnabled?: boolean;
    showPreview?: boolean;
  }): Promise<{ ok: boolean; enabled: boolean }>;
  clearSession(): Promise<{ ok: boolean }>;
  setAppInForeground(options: { inForeground: boolean }): Promise<{ ok: boolean }>;
  dismissCallNotification(options: { callId: string }): Promise<{ ok: boolean }>;
  getPendingCallAction(): Promise<{ callId: string; action: string }>;
  showMessageNotification?(options: {
    roomId?: string;
    title: string;
    body: string;
    unreadCount?: number;
  }): Promise<{ ok: boolean }>;
  clearMessageNotifications?(): Promise<{ ok: boolean }>;
  consumePendingOpenChat?(): Promise<{ open: boolean }>;
  getPermissionStatus(): Promise<{
    notificationsGranted: boolean;
    fullScreenIntentGranted: boolean;
    isXiaomi?: boolean;
    sdkInt?: number;
  }>;
  openBackgroundPermissions?(): Promise<{ ok: boolean; isXiaomi?: boolean }>;
  requestPermissions(options?: {
    openFullScreenSettings?: boolean;
  }): Promise<{ ok: boolean; isXiaomi?: boolean; openedFullScreenSettings?: boolean }>;
}

const HOST_ORIGIN_STORAGE_KEY = 'shajareh_host_only_origin_v1';
const SITE_URL_STORAGE_KEY = 'shajareh_pwabuilder_site_url';

function getPlugin(): NativeCallBridgePluginInterface | null {
  if (typeof window === 'undefined' || !isCapacitorNativeApp()) return null;
  const cap = (window as unknown as {
    Capacitor?: { Plugins?: { NativeCallBridge?: NativeCallBridgePluginInterface } };
  }).Capacitor;
  return cap?.Plugins?.NativeCallBridge || null;
}

export function isNativeCallBridgeAvailable(): boolean {
  return Boolean(getPlugin());
}

export function resolveNativeCallBaseUrl(overrideUrl?: string): string {
  const candidates: Array<string | undefined> = [overrideUrl];
  if (typeof window !== 'undefined') {
    try {
      candidates.push(localStorage.getItem(HOST_ORIGIN_STORAGE_KEY) || '');
      candidates.push(localStorage.getItem(SITE_URL_STORAGE_KEY) || '');
    } catch {
      // ignore
    }
    const origin = window.location.origin || '';
    if (
      origin.startsWith('https://') &&
      !origin.includes('://localhost') &&
      !origin.includes('://127.0.0.1') &&
      !origin.includes('.run.app')
    ) {
      candidates.push(origin);
    }
  }
  candidates.push(DEFAULT_IRAN_PHP_ORIGIN);

  for (const raw of candidates) {
    const clean = String(raw || '').trim().replace(/\/+$/, '');
    if (clean.startsWith('https://') || clean.startsWith('http://')) {
      return clean;
    }
  }
  return DEFAULT_IRAN_PHP_ORIGIN;
}

export async function syncNativeCallListener(params: {
  authToken?: string;
  profileId?: string;
  baseUrl?: string;
  enabled?: boolean;
  notificationsEnabled?: boolean;
  showPreview?: boolean;
}): Promise<boolean> {
  const plugin = getPlugin();
  if (!plugin) return false;
  const token = String(params.authToken || '').trim();
  const profileId = String(params.profileId || '').trim();
  const baseUrl = resolveNativeCallBaseUrl(params.baseUrl);
  if (!token || !profileId || !baseUrl || params.enabled === false) {
    try {
      await plugin.clearSession();
    } catch {
      // ignore
    }
    return false;
  }
  try {
    const res = await plugin.configure({
      baseUrl,
      authToken: token,
      profileId,
      enabled: true,
      notificationsEnabled: params.notificationsEnabled !== false,
      showPreview: params.showPreview !== false,
    });
    return Boolean(res?.ok && res?.enabled);
  } catch {
    return false;
  }
}

export async function clearNativeCallListener(): Promise<void> {
  const plugin = getPlugin();
  if (!plugin) return;
  try {
    await plugin.clearSession();
  } catch {
    // ignore
  }
}

export async function setNativeAppInForeground(inForeground: boolean): Promise<void> {
  const plugin = getPlugin();
  if (!plugin) return;
  try {
    await plugin.setAppInForeground({ inForeground });
  } catch {
    // ignore
  }
}

export async function dismissNativeCallNotification(callId: string): Promise<void> {
  const plugin = getPlugin();
  if (!plugin || !callId) return;
  try {
    await plugin.dismissCallNotification({ callId });
  } catch {
    // ignore
  }
}

export async function consumeNativePendingCallAction(): Promise<{
  callId: string;
  action: 'answer' | 'decline' | 'open';
} | null> {
  const plugin = getPlugin();
  if (!plugin) return null;
  try {
    const res = await plugin.getPendingCallAction();
    if (res?.callId) {
      const act = res.action === 'answer' || res.action === 'decline' ? res.action : 'open';
      return { callId: String(res.callId), action: act };
    }
  } catch {
    // ignore
  }
  return null;
}

export async function getNativeCallPermissionStatus(): Promise<{
  notificationsGranted: boolean;
  fullScreenIntentGranted: boolean;
  isXiaomi?: boolean;
  sdkInt?: number;
} | null> {
  const plugin = getPlugin();
  if (!plugin) return null;
  try {
    return await plugin.getPermissionStatus();
  } catch {
    return null;
  }
}

export async function openNativeBackgroundPermissions(): Promise<{
  ok: boolean;
  isXiaomi?: boolean;
}> {
  const plugin = getPlugin();
  if (!plugin || typeof plugin.openBackgroundPermissions !== 'function') {
    return { ok: false };
  }
  try {
    return await plugin.openBackgroundPermissions();
  } catch {
    return { ok: false };
  }
}

export async function requestNativeCallPermissions(options?: {
  openFullScreenSettings?: boolean;
}): Promise<{
  ok: boolean;
  isXiaomi?: boolean;
  openedFullScreenSettings?: boolean;
}> {
  const plugin = getPlugin();
  if (!plugin) return { ok: false };
  try {
    return await plugin.requestPermissions({
      openFullScreenSettings: options?.openFullScreenSettings !== false,
    });
  } catch {
    return { ok: false };
  }
}

export async function showNativeChatMessageNotification(params: {
  roomId?: string;
  title: string;
  body: string;
  unreadCount?: number;
}): Promise<boolean> {
  const plugin = getPlugin();
  if (!plugin || typeof plugin.showMessageNotification !== 'function') return false;
  try {
    const res = await plugin.showMessageNotification({
      roomId: params.roomId || '',
      title: params.title,
      body: params.body,
      unreadCount: typeof params.unreadCount === 'number' ? params.unreadCount : 1,
    });
    return Boolean(res?.ok);
  } catch {
    return false;
  }
}

export async function clearNativeChatNotifications(): Promise<void> {
  const plugin = getPlugin();
  if (!plugin || typeof plugin.clearMessageNotifications !== 'function') return;
  try {
    await plugin.clearMessageNotifications();
  } catch {
    // ignore
  }
}

export async function consumeNativePendingOpenChat(): Promise<boolean> {
  const plugin = getPlugin();
  if (!plugin || typeof plugin.consumePendingOpenChat !== 'function') return false;
  try {
    const res = await plugin.consumePendingOpenChat();
    return Boolean(res?.open);
  } catch {
    return false;
  }
}
