import { useState, useEffect } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { AppLanguage } from './types';
import { isCapacitorNativeApp } from './utils/platformApi';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export interface PWAUpdateState {
  offlineReady: boolean;
  needRefresh: boolean;
  isStandalone: boolean;
  isIOS: boolean;
  swRegistered: boolean;
}

const OFFLINE_READY_STORAGE_KEY = 'shajareh_sw_offline_ready_v1';

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let promptListeners: Array<(prompt: BeforeInstallPromptEvent | null) => void> = [];
let updateListeners: Array<(state: PWAUpdateState) => void> = [];
let isBackgroundDetectionStarted = false;
let isSWInitialized = false;
let swRegistrationRef: ServiceWorkerRegistration | undefined;
let updateSWFn: ((reloadPage?: boolean) => Promise<void>) | null = null;

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  if (isCapacitorNativeApp()) return true;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

function detectIOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent) && !(window as unknown as { MSStream?: unknown }).MSStream;
}

let currentUpdateState: PWAUpdateState = {
  offlineReady: (() => {
    if (isCapacitorNativeApp()) return true;
    try {
      return typeof window !== 'undefined' && window.localStorage.getItem(OFFLINE_READY_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  })(),
  needRefresh: false,
  isStandalone: detectStandalone(),
  isIOS: detectIOS(),
  swRegistered: false,
};

function notifyPromptListeners() {
  promptListeners.forEach((fn) => {
    try {
      fn(deferredPrompt);
    } catch (e) {
      console.error('[PWA Store] Error notifying prompt listener:', e);
    }
  });
}

function setUpdateState(partial: Partial<PWAUpdateState>) {
  currentUpdateState = { ...currentUpdateState, ...partial };
  if (partial.offlineReady) {
    try {
      window.localStorage.setItem(OFFLINE_READY_STORAGE_KEY, 'true');
    } catch {}
  }
  updateListeners.forEach((fn) => {
    try {
      fn(currentUpdateState);
    } catch (e) {
      console.error('[PWA Store] Error notifying update listener:', e);
    }
  });
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    notifyPromptListeners();
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    setUpdateState({ isStandalone: true });
    notifyPromptListeners();
  });

  const params = new URLSearchParams(window.location.search);
  if (params.get('auto_prompt_pwa') === 'true') {
    let attempts = 0;
    const autoPromptTimer = setInterval(async () => {
      attempts++;
      if (deferredPrompt) {
        clearInterval(autoPromptTimer);
        await promptPWAInstall();
        const cleanUrl = new URL(window.location.href);
        cleanUrl.searchParams.delete('auto_prompt_pwa');
        window.history.replaceState({}, '', cleanUrl.toString());
      } else if (attempts >= 50) {
        clearInterval(autoPromptTimer);
      }
    }, 200);
  }

  autoDetectInstallPromptInBackground();
}

export function autoDetectInstallPromptInBackground() {
  if (typeof window === 'undefined' || isBackgroundDetectionStarted) return;
  isBackgroundDetectionStarted = true;

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.ready
      .then((reg) => {
        swRegistrationRef = reg;
        setUpdateState({ swRegistered: true, offlineReady: true });
        notifyPromptListeners();
      })
      .catch(() => {});
  }

  let attempts = 0;
  const pollInterval = setInterval(() => {
    attempts++;
    if (deferredPrompt) {
      clearInterval(pollInterval);
      notifyPromptListeners();
    } else if (attempts >= 60) {
      clearInterval(pollInterval);
    }
  }, 100);
}

/**
 * Registers the Workbox Offline-First Service Worker (registerType: 'prompt').
 * Keeps the installed app running seamlessly offline and lets the user apply
 * software updates explicitly whenever they tap the Update button.
 */
function isDevPreviewHost(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const h = window.location.hostname || '';
    return /^ais-dev-/i.test(h) || h === 'localhost' || h === '127.0.0.1';
  } catch {
    return false;
  }
}

export function registerServiceWorker() {
  if (isCapacitorNativeApp()) {
    isSWInitialized = true;
    setUpdateState({ offlineReady: true, isStandalone: true, swRegistered: false });
    return;
  }
  if (isDevPreviewHost()) {
    isSWInitialized = true;
    return;
  }
  if (typeof window === 'undefined' || !('serviceWorker' in navigator) || isSWInitialized) {
    return;
  }
  isSWInitialized = true;

  try {
    updateSWFn = registerSW({
      immediate: true,
      onNeedRefresh() {
        setUpdateState({ needRefresh: true, swRegistered: true });
      },
      onOfflineReady() {
        setUpdateState({ offlineReady: true, swRegistered: true });
      },
      onRegisteredSW(_swUrl, registration) {
        if (registration) {
          swRegistrationRef = registration;
          setUpdateState({
            swRegistered: true,
            offlineReady: Boolean(registration.active) || currentUpdateState.offlineReady,
            needRefresh: Boolean(registration.waiting),
          });
        }
      },
      onRegisterError(err) {
        console.warn('[PWA] Service Worker registration notice:', err);
      },
    });
    window.addEventListener('online', () => {
      checkForServiceWorkerUpdate().catch(() => {});
    });
  } catch (err) {
    console.warn('[PWA] registerSW skipped:', err);
  }
}

export async function checkForServiceWorkerUpdate(): Promise<{
  checked: boolean;
  hasWaitingUpdate: boolean;
  offlineReady: boolean;
}> {
  if (isDevPreviewHost() || typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return { checked: false, hasWaitingUpdate: false, offlineReady: false };
  }

  try {
    const reg = swRegistrationRef || (await navigator.serviceWorker.getRegistration());
    if (reg) {
      swRegistrationRef = reg;
      await reg.update().catch(() => {});

      // Wait briefly if a new worker enters installing state
      if (reg.installing) {
        await new Promise<void>((resolve) => {
          const worker = reg.installing;
          if (!worker) {
            resolve();
            return;
          }
          const timeout = setTimeout(resolve, 4500);
          worker.addEventListener('statechange', () => {
            if (worker.state === 'installed' || worker.state === 'redundant') {
              clearTimeout(timeout);
              resolve();
            }
          });
        });
      }

      const hasWaiting = Boolean(reg.waiting);
      const isReady = Boolean(reg.active) || currentUpdateState.offlineReady;
      setUpdateState({
        swRegistered: true,
        needRefresh: hasWaiting || currentUpdateState.needRefresh,
        offlineReady: isReady,
      });

      return { checked: true, hasWaitingUpdate: hasWaiting, offlineReady: isReady };
    }
  } catch (err) {
    console.warn('[PWA] Update check notice:', err);
  }

  return {
    checked: false,
    hasWaitingUpdate: currentUpdateState.needRefresh,
    offlineReady: currentUpdateState.offlineReady,
  };
}

const SW_AUTO_APPLY_TS_KEY = 'shajareh_sw_auto_applied_ts';

export async function applyPendingAppUpdate(): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    try {
      sessionStorage.setItem(SW_AUTO_APPLY_TS_KEY, String(Date.now()));
    } catch {}
    const reg = swRegistrationRef || (await navigator.serviceWorker?.getRegistration?.());
    if (reg?.waiting && updateSWFn) {
      await updateSWFn(true);
      setTimeout(() => {
        window.location.reload();
      }, 600);
      return;
    }
    if (reg) {
      await reg.update().catch(() => {});
      if (reg.waiting && updateSWFn) {
        await updateSWFn(true);
        return;
      }
    }
  } catch (err) {
    console.warn('[PWA] applyPendingAppUpdate fallback reload:', err);
  }
  window.location.reload();
}

export async function tryAutoApplyPendingUpdateIfSafe(isSafeToReload = true): Promise<boolean> {
  if (typeof window === 'undefined' || !isSafeToReload || isCapacitorNativeApp()) return false;
  try {
    const lastApplied = Number(sessionStorage.getItem(SW_AUTO_APPLY_TS_KEY) || '0');
    if (lastApplied > 0 && Date.now() - lastApplied < 60_000) {
      return false;
    }
    const reg = swRegistrationRef || (await navigator.serviceWorker?.getRegistration?.());
    if (reg?.waiting && updateSWFn) {
      await applyPendingAppUpdate();
      return true;
    }
  } catch {}
  return false;
}

export function subscribePWAUpdateState(callback: (state: PWAUpdateState) => void) {
  updateListeners.push(callback);
  callback(currentUpdateState);
  return () => {
    updateListeners = updateListeners.filter((fn) => fn !== callback);
  };
}

export function usePWAUpdateState(): PWAUpdateState {
  const [state, setState] = useState<PWAUpdateState>(currentUpdateState);
  useEffect(() => {
    return subscribePWAUpdateState(setState);
  }, []);
  return state;
}

export interface PWADiagnostics {
  isSupported: boolean;
  isStandalone: boolean;
  isIOS: boolean;
  isInIframe: boolean;
  isSecureContext: boolean;
  hasServiceWorker: boolean;
  hasDeferredPrompt: boolean;
  technicalReason: string;
}

export function isInstallPromptReady(): boolean {
  return deferredPrompt !== null;
}

export function getDeferredPrompt(): BeforeInstallPromptEvent | null {
  return deferredPrompt;
}

export function isRunningInIframe(): boolean {
  try {
    return typeof window !== 'undefined' && window.self !== window.top;
  } catch {
    return true;
  }
}

export function getPWADiagnostics(lang: AppLanguage = 'fa'): PWADiagnostics {
  const isSupported = typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
  const isStandalone = detectStandalone();
  const isIOS = detectIOS();
  const isInIframe = isRunningInIframe();
  const isSecureContext =
    typeof window !== 'undefined' &&
    (window.isSecureContext || window.location.protocol === 'https:' || window.location.hostname === 'localhost');
  const hasServiceWorker =
    typeof navigator !== 'undefined' &&
    'serviceWorker' in navigator &&
    Boolean(navigator.serviceWorker.controller || swRegistrationRef?.active);
  const hasDeferredPrompt = deferredPrompt !== null;

  const trLocal = (fa: string, ar: string, en: string) => (lang === 'ar' ? ar : lang === 'en' ? en : fa);

  let technicalReason = '';
  if (isCapacitorNativeApp()) {
    technicalReason = trLocal(
      'نسخه نصبی اندروید (APK) در حال اجراست و تمامی اطلاعات به‌صورت کاملاً آفلاین در دستگاه قابل مشاهده است.',
      'تطبيق أندرويد المثبت (APK) يعمل الآن بوضع أوفلاين كامل.',
      'Installed Android APK is running with bundled offline data.'
    );
  } else if (isStandalone) {
    technicalReason = trLocal(
      'برنامه روی دستگاه نصب شده و در حالت مستقل (Standalone) آماده کار آفلاین است.',
      'تم تثبيت التطبيق ويعمل الآن في الوضع المستقل الجاهز للعمل دون إنترنت.',
      'The app is installed and running in standalone offline-capable mode.'
    );
  } else if (isInIframe) {
    technicalReason = trLocal(
      'برنامه داخل کادر پیش‌نمایش است. برای نصب روی موبایل، لینک اصلی سایت را در مرورگر گوشی باز کنید.',
      'التطبيق يعمل داخل إطار معاينة. للتثبيت على الجوال، افتح رابط الموقع مباشرة في المتصفح.',
      'Running inside a preview frame. Open the direct URL in your mobile browser to install.'
    );
  } else if (isIOS) {
    technicalReason = trLocal(
      'در آیفون و آیپد، دکمه اشتراک‌گذاری (Share) سافاری را بزنید و گزینه Add to Home Screen را انتخاب کنید.',
      'في آيفون وآيباد، اضغط على زر المشاركة في Safari واختر «إضافة إلى الشاشة الرئيسية».',
      'On iOS Safari, tap the Share icon and choose "Add to Home Screen".'
    );
  } else if (!isSecureContext) {
    technicalReason = trLocal(
      'نصب برنامه نیازمند اتصال امن HTTPS است.',
      'تثبيت التطبيق يتطلب اتصالاً آمناً HTTPS.',
      'App installation requires HTTPS.'
    );
  } else if (!isSupported) {
    technicalReason = trLocal(
      'مرورگر فعلی از نصب اپلیکیشن آفلاین پشتیبانی نمی‌کند.',
      'المتصفح الحالي لا يدعم تثبيت تطبيقات الويب.',
      'This browser does not support offline app installation.'
    );
  } else if (!hasDeferredPrompt) {
    technicalReason = trLocal(
      'می‌توانید از منوی مرورگر گزینه «نصب برنامه» یا «افزودن به صفحه اصلی» را انتخاب کنید.',
      'يمكنك اختيار «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية» من قائمة المتصفح.',
      'Use "Install App" or "Add to Home Screen" from your browser menu.'
    );
  } else {
    technicalReason = trLocal(
      'مرورگر آماده نصب خودکار برنامه مستقل است.',
      'المتصفح جاهز للتثبيت التلقائي للتطبيق المستقل.',
      'Browser is ready for one-tap standalone installation.'
    );
  }

  return {
    isSupported,
    isStandalone,
    isIOS,
    isInIframe,
    isSecureContext,
    hasServiceWorker,
    hasDeferredPrompt,
    technicalReason,
  };
}

export async function waitForInstallPrompt(maxWaitMs = 1500): Promise<boolean> {
  if (deferredPrompt) return true;

  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      await Promise.race([
        navigator.serviceWorker.ready,
        new Promise((resolve) => setTimeout(resolve, maxWaitMs / 2)),
      ]);
    } catch {}
  }

  if (deferredPrompt) return true;

  return new Promise<boolean>((resolve) => {
    const startTime = Date.now();
    const checkInterval = setInterval(() => {
      if (deferredPrompt) {
        clearInterval(checkInterval);
        resolve(true);
      } else if (Date.now() - startTime >= maxWaitMs) {
        clearInterval(checkInterval);
        resolve(false);
      }
    }, 100);
  });
}

export async function clearPWAAndCache(): Promise<void> {
  if ('serviceWorker' in navigator) {
    const registrations = await navigator.serviceWorker.getRegistrations();
    for (const reg of registrations) {
      await reg.unregister();
    }
  }
  if ('caches' in window) {
    const keys = await caches.keys();
    for (const key of keys) {
      await caches.delete(key);
    }
  }
  try {
    window.localStorage.removeItem(OFFLINE_READY_STORAGE_KEY);
  } catch {}
  window.location.reload();
}

export function subscribeInstallPrompt(callback: (prompt: BeforeInstallPromptEvent | null) => void) {
  promptListeners.push(callback);
  callback(deferredPrompt);
  return () => {
    promptListeners = promptListeners.filter((fn) => fn !== callback);
  };
}

export async function promptPWAInstall(): Promise<boolean> {
  if (!deferredPrompt) return false;
  const currentPrompt = deferredPrompt;

  try {
    await currentPrompt.prompt();
    let choiceOutcome = 'dismissed';
    if (currentPrompt.userChoice) {
      const choice = await Promise.race([
        currentPrompt.userChoice,
        new Promise<{ outcome: 'dismissed'; platform: string }>((resolve) =>
          setTimeout(() => resolve({ outcome: 'dismissed', platform: '' }), 10000)
        ),
      ]);
      choiceOutcome = choice ? choice.outcome : 'dismissed';
    }

    deferredPrompt = null;
    notifyPromptListeners();
    return choiceOutcome === 'accepted';
  } catch (err: any) {
    if (err?.name !== 'NotAllowedError' && err?.name !== 'SecurityError') {
      deferredPrompt = null;
      notifyPromptListeners();
    }
    return false;
  }
}

export function bypassRestrictionsAndTriggerInstall(): boolean {
  return true;
}

export function usePWAInstallPrompt() {
  const [isReady, setIsReady] = useState<boolean>(() => isInstallPromptReady());
  const [promptEvent, setPromptEvent] = useState<BeforeInstallPromptEvent | null>(() => deferredPrompt);

  useEffect(() => {
    const unsubscribe = subscribeInstallPrompt((evt) => {
      setPromptEvent(evt);
      setIsReady(evt !== null);
    });
    return unsubscribe;
  }, []);

  return {
    isReady,
    promptEvent,
    promptPWAInstall,
    diagnostics: getPWADiagnostics(),
  };
}
