import {
  isNativeCallBridgeAvailable,
  showNativeChatMessageNotification,
} from './nativeCallBridge';

export interface ChatNotificationPrefs {
  enabled: boolean;
  showPreview: boolean;
}

export type NotificationPermissionState = 'granted' | 'denied' | 'default' | 'unsupported';

export interface ChatNotificationDiagnostics {
  permission: NotificationPermissionState;
  badgeSupported: boolean;
  isSecureContext: boolean;
  isInIframe: boolean;
  isIOS: boolean;
  isStandalone: boolean;
}

export interface TestNotificationResult {
  ok: boolean;
  badgeSet: boolean;
  messageFa: string;
  messageAr: string;
  messageEn: string;
}

const DEFAULT_PREFS: ChatNotificationPrefs = {
  enabled: true,
  showPreview: true,
};

let baseDocumentTitle: string | null = null;
let lastNotifiedAt = 0;

function getPrefsStorageKey(profileId?: string | null): string {
  return `seddiqi_chat_notif_prefs_v1_${profileId || 'guest'}`;
}

export function parseChatTimestampMs(value?: string | null): number {
  if (!value || typeof value !== 'string') return 0;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function getChatNotificationPrefs(profileId?: string | null): ChatNotificationPrefs {
  if (typeof window === 'undefined') return { ...DEFAULT_PREFS };
  try {
    const raw = window.localStorage.getItem(getPrefsStorageKey(profileId));
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw) as Partial<ChatNotificationPrefs>;
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : DEFAULT_PREFS.enabled,
      showPreview: typeof parsed.showPreview === 'boolean' ? parsed.showPreview : DEFAULT_PREFS.showPreview,
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function saveChatNotificationPrefs(
  prefs: ChatNotificationPrefs,
  profileId?: string | null
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getPrefsStorageKey(profileId), JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

export function getNotificationPermissionState(): NotificationPermissionState {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  return Notification.permission;
}

export function isAppBadgeSupported(): boolean {
  if (typeof navigator === 'undefined') return false;
  return (
    typeof (navigator as Navigator & { setAppBadge?: (count?: number) => Promise<void> }).setAppBadge ===
    'function'
  );
}

export function getChatNotificationDiagnostics(): ChatNotificationDiagnostics {
  if (typeof window === 'undefined') {
    return {
      permission: 'unsupported',
      badgeSupported: false,
      isSecureContext: false,
      isInIframe: false,
      isIOS: false,
      isStandalone: false,
    };
  }
  let isInIframe = false;
  try {
    isInIframe = window.self !== window.top;
  } catch {
    isInIframe = true;
  }
  const isIOS =
    typeof navigator !== 'undefined' &&
    /iPad|iPhone|iPod/.test(navigator.userAgent) &&
    !(window as unknown as { MSStream?: unknown }).MSStream;
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  const isSecureContext =
    Boolean(window.isSecureContext) ||
    window.location.protocol === 'https:' ||
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1';

  return {
    permission: getNotificationPermissionState(),
    badgeSupported: isAppBadgeSupported(),
    isSecureContext,
    isInIframe,
    isIOS,
    isStandalone,
  };
}

export async function requestChatNotificationPermission(): Promise<NotificationPermissionState> {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  try {
    const res = await Notification.requestPermission();
    return res;
  } catch {
    return Notification.permission;
  }
}

function updateDocumentTitleBadge(count: number): void {
  if (typeof document === 'undefined') return;
  const cleanedCurrent = document.title.replace(/^\(\d+\+?\)\s*/, '');
  if (baseDocumentTitle === null || (cleanedCurrent && cleanedCurrent !== baseDocumentTitle)) {
    baseDocumentTitle = cleanedCurrent || document.title;
  }
  if (count > 0) {
    const label = count > 99 ? '99+' : String(count);
    document.title = `(${label}) ${baseDocumentTitle}`;
  } else if (baseDocumentTitle !== null) {
    document.title = baseDocumentTitle;
  }
}

export function syncAppBadge(rawCount: number, profileId?: string | null): boolean {
  const prefs = getChatNotificationPrefs(profileId);
  const count = prefs.enabled && Number.isFinite(rawCount) && rawCount > 0 ? Math.floor(rawCount) : 0;

  updateDocumentTitleBadge(count);

  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & {
    setAppBadge?: (contents?: number) => Promise<void>;
    clearAppBadge?: () => Promise<void>;
  };

  try {
    if (count > 0 && typeof nav.setAppBadge === 'function') {
      nav.setAppBadge(count).catch(() => {});
      return true;
    } else if (count === 0 && typeof nav.clearAppBadge === 'function') {
      nav.clearAppBadge().catch(() => {});
      return true;
    }
  } catch {
    // Ignore unsupported browser badge errors
  }
  return false;
}

async function getActiveSwRegistration(): Promise<ServiceWorkerRegistration | undefined> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return undefined;
  try {
    const existing = await navigator.serviceWorker.getRegistration();
    if (existing?.active) return existing;
    const ready = await Promise.race<ServiceWorkerRegistration | undefined>([
      navigator.serviceWorker.ready,
      new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), 1500)),
    ]);
    return ready || existing;
  } catch {
    return undefined;
  }
}

async function displayBrowserNotification(
  title: string,
  options: NotificationOptions & { renotify?: boolean; vibrate?: number[] }
): Promise<boolean> {
  try {
    const reg = await getActiveSwRegistration();
    if (reg && typeof reg.showNotification === 'function') {
      try {
        await reg.showNotification(title, options);
      } catch {
        const cleanOpts = { ...options };
        delete cleanOpts.vibrate;
        await reg.showNotification(title, cleanOpts);
      }
      return true;
    }
  } catch {
    // Fallback to Window Notification below
  }

  try {
    const notif = new Notification(title, options);
    notif.onclick = () => {
      try {
        window.focus();
        window.dispatchEvent(new CustomEvent('open-family-chat'));
        notif.close();
      } catch {
        // Ignore
      }
    };
    return true;
  } catch {
    return false;
  }
}

export async function triggerNewChatMessageNotification(
  senderName: string,
  messagePreview: string,
  unreadCount: number,
  profileId?: string | null,
  roomId?: string
): Promise<void> {
  if (typeof window === 'undefined') return;
  const prefs = getChatNotificationPrefs(profileId);
  if (!prefs.enabled) return;

  // Coalesce rapid bursts so the device doesn't buzz repeatedly
  const now = Date.now();
  if (now - lastNotifiedAt < 2500) return;
  lastNotifiedAt = now;

  const cleanSender = (senderName || 'اعضای خانواده').trim();
  const title =
    unreadCount > 1
      ? `${cleanSender} (${unreadCount} پیام خوانده‌نشده)`
      : `پیام جدید از ${cleanSender}`;

  const cleanPreview = (messagePreview || 'یک پیام جدید در چت خانواده دارید')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
  const body = prefs.showPreview
    ? cleanPreview
    : unreadCount > 1
      ? `${unreadCount} پیام جدید در چت خانواده دارید`
      : 'یک پیام جدید در چت خانواده دارید';

  // Use native Android notification channel inside Capacitor APK (WebView Notification API does not deliver sound/banners reliably)
  if (isNativeCallBridgeAvailable()) {
    await showNativeChatMessageNotification({
      roomId: roomId || '',
      title,
      body,
      unreadCount,
    });
    return;
  }

  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;

  const options: NotificationOptions & { renotify?: boolean; vibrate?: number[] } = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    dir: 'rtl',
    lang: 'fa',
    tag: roomId ? `seddiqi-family-chat-${roomId}` : 'seddiqi-family-chat',
    renotify: true,
    silent: false,
    vibrate: [240, 120, 240],
    data: { url: '/?chat=true' },
  };

  await displayBrowserNotification(title, options);
}

export async function sendTestChatNotification(
  profileId?: string | null
): Promise<TestNotificationResult> {
  if (isNativeCallBridgeAvailable()) {
    const shown = await showNativeChatMessageNotification({
      roomId: 'test',
      title: 'تست اعلان چت خانواده',
      body: 'اگر این پیام و صدا را دریافت کردید، اعلان پیام‌ها و تماس‌های اندروید فعال است.',
      unreadCount: 1,
    });
    if (shown) {
      return {
        ok: true,
        badgeSet: true,
        messageFa: 'اعلان واقعی اندروید ارسال شد! پیام‌ها و تماس‌ها حتی در حالت بسته بودن برنامه با صدا اطلاع‌رسانی می‌شوند.',
        messageAr: 'تم إرسال إشعار أندرويد حقيقي بنجاح.',
        messageEn: 'Native Android notification sent successfully.',
      };
    }
    return {
      ok: false,
      badgeSet: false,
      messageFa: 'نمایش اعلان در اندروید انجام نشد؛ مجوز اعلان برنامه را در تنظیمات گوشی بررسی کنید.',
      messageAr: 'تعذر عرض إشعار أندرويد؛ تحقق من صلاحية الإشعارات.',
      messageEn: 'Could not display Android notification; check app notification permission.',
    };
  }

  const diag = getChatNotificationDiagnostics();
  if (!diag.isSecureContext) {
    return {
      ok: false,
      badgeSet: false,
      messageFa: 'اعلان و نشان آیکون فقط روی آدرس امن HTTPS کار می‌کند.',
      messageAr: 'الإشعارات والشارة تعمل فقط عبر HTTPS.',
      messageEn: 'Notifications and badges require HTTPS.',
    };
  }
  if (diag.isInIframe) {
    return {
      ok: false,
      badgeSet: false,
      messageFa: 'در حالت پیش‌نمایش نمایش داده نمی‌شود؛ سایت را مستقیم در مرورگر باز کنید.',
      messageAr: 'لا يعمل داخل إطار المعاينة؛ افتح الموقع مباشرة في المتصفح.',
      messageEn: 'Blocked inside preview frame; open the site directly in your browser.',
    };
  }
  if (diag.isIOS && !diag.isStandalone) {
    return {
      ok: false,
      badgeSet: false,
      messageFa: 'در آیفون ابتدا از منوی Share گزینه Add to Home Screen را بزنید و برنامه را از آیکون باز کنید.',
      messageAr: 'في آيفون أضف الموقع للشاشة الرئيسية أولاً وافتحه من الأيقونة.',
      messageEn: 'On iPhone, add to Home Screen first and open the app from its icon.',
    };
  }
  if (diag.permission === 'unsupported') {
    return {
      ok: false,
      badgeSet: false,
      messageFa: 'این مرورگر از اعلان وب پشتیبانی نمی‌کند.',
      messageAr: 'هذا المتصفح لا يدعم إشعارات الويب.',
      messageEn: 'This browser does not support web notifications.',
    };
  }

  let perm: NotificationPermissionState = diag.permission;
  if (perm === 'default') {
    perm = await requestChatNotificationPermission();
  }
  if (perm !== 'granted') {
    return {
      ok: false,
      badgeSet: false,
      messageFa: 'مجوز اعلان داده نشده است؛ از تنظیمات مرورگر یا گوشی آن را مجاز کنید.',
      messageAr: 'لم يتم منح إذن الإشعارات؛ فعّله من إعدادات المتصفح.',
      messageEn: 'Notification permission is denied in browser settings.',
    };
  }

  const badgeSet = syncAppBadge(1, profileId);
  const shown = await displayBrowserNotification('تست اعلان چت خانواده', {
    body: 'اگر این پیام را می‌بینید، اعلان‌ها و نشانگر روی این دستگاه فعال است.',
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    dir: 'rtl',
    lang: 'fa',
    tag: 'seddiqi-family-chat-test',
    renotify: true,
    data: { url: '/?chat=true' },
  });

  if (!shown) {
    return {
      ok: false,
      badgeSet,
      messageFa: 'مرورگر نمایش اعلان آزمایشی را متوقف کرد؛ پس از نصب روی صفحه اصلی دوباره امتحان کنید.',
      messageAr: 'أوقف المتصفح عرض الإشعار؛ جرّب بعد التثبيت على الشاشة الرئيسية.',
      messageEn: 'Browser blocked the notification; try again after installing to Home Screen.',
    };
  }

  return {
    ok: true,
    badgeSet,
    messageFa: badgeSet
      ? 'اعلان آزمایشی ارسال شد و عدد ۱ روی آیکون برنامه (در صورت نصب) قرار گرفت.'
      : 'اعلان آزمایشی ارسال شد (این مرورگر از عدد روی آیکون پشتیبانی نمی‌کند).',
    messageAr: badgeSet
      ? 'تم إرسال إشعار تجريبي ووضع الرقم ١ على الأيقونة.'
      : 'تم إرسال الإشعار التجريبي (هذا المتصفح لا يدعم شارة الأيقونة).',
    messageEn: badgeSet
      ? 'Test notification sent and badge set to 1.'
      : 'Test notification sent (app icon badge is not supported in this browser).',
  };
}
