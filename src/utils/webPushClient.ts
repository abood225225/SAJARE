import { isDedicatedHostMysqlActive } from '../firebase';
import { getChatNotificationPrefs, getNotificationPermissionState } from './chatNotifications';
import { getMutedRoomIds, getStoredChatSession } from './chatService';
import { isCapacitorNativeApp, resolveBackendApiUrl, resolvePhpRelayPath } from './platformApi';

export interface WebPushSyncResult {
  ok: boolean;
  supported: boolean;
  subscribed: boolean;
  endpoint?: string;
  error?: string;
}

export interface ServerPushTestResult {
  ok: boolean;
  sent: number;
  failed: number;
  error?: string;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function arrayBufferToBase64Url(buffer: ArrayBuffer | null): string {
  if (!buffer) return '';
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function isWebPushSupported(): boolean {
  if (typeof window === 'undefined' || isCapacitorNativeApp()) return false;
  return (
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    typeof Notification !== 'undefined'
  );
}

async function callPushApi(
  phpAction: string,
  nodePath: string,
  options: { method?: 'GET' | 'POST'; token?: string; body?: Record<string, unknown> } = {}
): Promise<{ res: Response; data: Record<string, any> | null }> {
  const headers: Record<string, string> = {};
  if (options.body) headers['Content-Type'] = 'application/json';
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
    headers['X-Auth-Token'] = options.token;
  }
  const method = options.method || (options.body ? 'POST' : 'GET');
  const bodyStr = options.body ? JSON.stringify(options.body) : undefined;

  const tryPhp = async () => {
    const res = await fetch(resolvePhpRelayPath(`/api/cloud-relay.php?action=${encodeURIComponent(phpAction)}&_t=${Date.now()}`), {
      method,
      headers,
      body: bodyStr,
      cache: 'no-store',
    });
    const text = await res.text();
    let data: Record<string, any> | null = null;
    try {
      const trimmed = text.trim();
      if (trimmed && !trimmed.startsWith('<')) data = JSON.parse(trimmed);
    } catch {
      data = null;
    }
    return { res, data };
  };

  if (isDedicatedHostMysqlActive()) {
    return tryPhp();
  }

  try {
    const res = await fetch(resolveBackendApiUrl(nodePath), {
      method,
      headers,
      body: bodyStr,
      cache: 'no-store',
    });
    const ct = String(res.headers.get('content-type') || '').toLowerCase();
    if (res.status === 404 || res.status === 405 || ct.includes('text/html')) {
      return tryPhp();
    }
    const text = await res.text();
    let data: Record<string, any> | null = null;
    try {
      const trimmed = text.trim();
      if (trimmed && !trimmed.startsWith('<')) data = JSON.parse(trimmed);
    } catch {
      data = null;
    }
    return { res, data };
  } catch {
    return tryPhp();
  }
}

async function getReadySwRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (!isWebPushSupported()) return null;
  try {
    const existing = await navigator.serviceWorker.getRegistration();
    if (existing?.active) return existing;
    const ready = await Promise.race<ServiceWorkerRegistration | null>([
      navigator.serviceWorker.ready,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 4000)),
    ]);
    return ready || existing || null;
  } catch {
    return null;
  }
}

export async function getCurrentPushEndpoint(): Promise<string> {
  const reg = await getReadySwRegistration();
  if (!reg?.pushManager) return '';
  try {
    const sub = await reg.pushManager.getSubscription();
    return sub?.endpoint || '';
  } catch {
    return '';
  }
}

export async function syncWebPushSubscription(profileId?: string | null): Promise<WebPushSyncResult> {
  if (!isWebPushSupported()) {
    return { ok: false, supported: false, subscribed: false, error: 'PushManager unsupported' };
  }
  const session = getStoredChatSession();
  const pid = profileId || session?.profile?.id;
  const token = session?.token;
  if (!pid || !token) {
    return { ok: false, supported: true, subscribed: false, error: 'No active chat session' };
  }
  const prefs = getChatNotificationPrefs(pid);
  if (!prefs.enabled) {
    await unsubscribeWebPush(token);
    return { ok: true, supported: true, subscribed: false };
  }
  if (getNotificationPermissionState() !== 'granted') {
    return { ok: false, supported: true, subscribed: false, error: 'Permission not granted' };
  }

  const reg = await getReadySwRegistration();
  if (!reg || !reg.pushManager) {
    return { ok: false, supported: true, subscribed: false, error: 'Service worker not ready' };
  }

  try {
    const keyResp = await callPushApi('chat_push_vapid_key', '/api/chat/push/vapid-key', {
      method: 'GET',
      token,
    });
    if (!keyResp.res.ok || !keyResp.data?.ok || !keyResp.data?.pushSupported || !keyResp.data?.publicKey) {
      return {
        ok: false,
        supported: false,
        subscribed: false,
        error: String(keyResp.data?.error || 'Server push unavailable'),
      };
    }

    const vapidKeyB64 = String(keyResp.data.publicKey);
    const appServerKey = urlBase64ToUint8Array(vapidKeyB64);

    let sub = await reg.pushManager.getSubscription();
    if (sub && sub.options?.applicationServerKey) {
      const existingKeyB64 = arrayBufferToBase64Url(sub.options.applicationServerKey);
      if (existingKeyB64 && existingKeyB64 !== vapidKeyB64) {
        // Server VAPID key changed (e.g., fresh host install); re-subscribe cleanly
        await sub.unsubscribe().catch(() => {});
        sub = null;
      }
    }
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: appServerKey,
      });
    }

    const p256dh = arrayBufferToBase64Url(sub.getKey('p256dh'));
    const auth = arrayBufferToBase64Url(sub.getKey('auth'));
    if (!sub.endpoint || !p256dh || !auth) {
      return { ok: false, supported: true, subscribed: false, error: 'Incomplete browser subscription' };
    }

    const mutedRoomIds = getMutedRoomIds(pid);
    const saveResp = await callPushApi('chat_push_subscribe', '/api/chat/push/subscribe', {
      method: 'POST',
      token,
      body: {
        endpoint: sub.endpoint,
        p256dh,
        auth,
        enabled: prefs.enabled,
        showPreview: prefs.showPreview,
        mutedRoomIds,
      },
    });
    if (!saveResp.res.ok || !saveResp.data?.ok) {
      return {
        ok: false,
        supported: true,
        subscribed: false,
        error: String(saveResp.data?.error || 'Failed to save push subscription'),
      };
    }

    return { ok: true, supported: true, subscribed: true, endpoint: sub.endpoint };
  } catch (err) {
    return {
      ok: false,
      supported: true,
      subscribed: false,
      error: err instanceof Error ? err.message : 'Push subscribe failed',
    };
  }
}

export async function unsubscribeWebPush(explicitToken?: string): Promise<void> {
  if (!isWebPushSupported()) return;
  try {
    const reg = await getReadySwRegistration();
    const sub = await reg?.pushManager?.getSubscription();
    if (!sub) return;
    const token = explicitToken || getStoredChatSession()?.token || '';
    const endpoint = sub.endpoint;
    if (token && endpoint) {
      await callPushApi('chat_push_unsubscribe', '/api/chat/push/unsubscribe', {
        method: 'POST',
        token,
        body: { endpoint },
      }).catch(() => {});
    }
    await sub.unsubscribe().catch(() => {});
  } catch {
    // Ignore unsubscribe errors
  }
}

export async function sendServerTestPush(profileId?: string | null): Promise<ServerPushTestResult> {
  const syncRes = await syncWebPushSubscription(profileId);
  if (!syncRes.ok || !syncRes.subscribed) {
    return {
      ok: false,
      sent: 0,
      failed: 0,
      error: syncRes.error || 'ثبت دستگاه در سرویس پوش انجام نشد.',
    };
  }
  const token = getStoredChatSession()?.token || '';
  if (!token) {
    return { ok: false, sent: 0, failed: 0, error: 'نشست کاربری چت فعال نیست.' };
  }
  const resp = await callPushApi('chat_push_test', '/api/chat/push/test', {
    method: 'POST',
    token,
    body: { endpoint: syncRes.endpoint || '' },
  });
  if (!resp.res.ok || !resp.data) {
    return { ok: false, sent: 0, failed: 0, error: 'خطا در ارتباط با سرویس پوش سرور.' };
  }
  return {
    ok: Boolean(resp.data.ok),
    sent: Number(resp.data.sent || 0),
    failed: Number(resp.data.failed || 0),
    error: String(resp.data.error || ''),
  };
}
