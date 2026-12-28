import React, { useEffect, useState } from 'react';
import {
  WifiOff,
  Download,
  X,
  RefreshCw,
  Clock,
  AlertTriangle,
  Layers,
  ChevronDown,
  ChevronUp,
  RotateCw,
  Trash2,
  ShieldCheck,
} from 'lucide-react';
import { subscribeInstallPrompt, promptPWAInstall, usePWAUpdateState, BeforeInstallPromptEvent } from '../sw-register';
import {
  subscribeSyncQueue,
  forceProcessSyncQueue,
  retryFailedSyncOps,
  SyncQueueStatus,
  getSyncQueueStatus,
  getQueuedOperations,
  removeQueuedOperation,
  clearSyncQueue,
  QueuedSyncOperation,
  subscribeServerRelayStatus,
  isServerRelayActive,
  subscribeToQuotaStatus,
  isQuotaLimitExceeded,
} from '../firebase';

import { useLanguage } from '../utils/i18n';
import { formatLocalizedDigits } from '../utils/nameTransliteration';
import { AppLanguage } from '../types';

interface OfflineSyncBannerProps {
  hasPendingWrites: boolean;
  isFromCache: boolean;
  isAdmin?: boolean;
  onForceSync?: () => void;
  onOpenOfflineHub?: () => void;
}

function formatRemainingTime(seconds: number, lang: AppLanguage = 'fa'): string {
  const fmt = (n: number) => formatLocalizedDigits(n, lang);
  if (seconds <= 0) return lang === 'en' ? 'a few seconds' : lang === 'ar' ? 'بضع ثوانٍ' : 'چند ثانیه';
  if (seconds < 60) return lang === 'en' ? `${fmt(seconds)}s` : lang === 'ar' ? `${fmt(seconds)} ثانية` : `${fmt(seconds)} ثانیه`;
  const mins = Math.floor(seconds / 60);
  const remSecs = seconds % 60;
  if (remSecs === 0) return lang === 'en' ? `${fmt(mins)}m` : lang === 'ar' ? `${fmt(mins)} دقيقة` : `${fmt(mins)} دقیقه`;
  return lang === 'en' ? `${fmt(mins)}m ${fmt(remSecs)}s` : lang === 'ar' ? `${fmt(mins)} دقيقة و${fmt(remSecs)} ثانية` : `${fmt(mins)} دقیقه و ${fmt(remSecs)} ثانیه`;
}

export function formatWaitDurationPersian(totalSeconds: number, lang: AppLanguage = 'fa'): string {
  const fmt = (n: number) => formatLocalizedDigits(n, lang);
  if (totalSeconds < 60) {
    const s = Math.max(1, totalSeconds);
    return lang === 'en' ? `${fmt(s)}s` : lang === 'ar' ? `${fmt(s)} ثانية` : `${fmt(s)} ثانیه`;
  }
  const mins = Math.floor(totalSeconds / 60);
  if (mins < 60) return lang === 'en' ? `${fmt(mins)} min` : lang === 'ar' ? `${fmt(mins)} دقيقة` : `${fmt(mins)} دقیقه`;
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hours < 24) {
    if (lang === 'en') return remMins > 0 ? `${fmt(hours)}h ${fmt(remMins)}m` : `${fmt(hours)}h`;
    if (lang === 'ar') return remMins > 0 ? `${fmt(hours)} ساعة و${fmt(remMins)} دقيقة` : `${fmt(hours)} ساعة`;
    return remMins > 0 ? `${fmt(hours)} ساعت و ${fmt(remMins)} دقیقه` : `${fmt(hours)} ساعت`;
  }
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  if (lang === 'en') return remHours > 0 ? `${fmt(days)}d ${fmt(remHours)}h` : `${fmt(days)}d`;
  if (lang === 'ar') return remHours > 0 ? `${fmt(days)} يوم و${fmt(remHours)} ساعة` : `${fmt(days)} يوم`;
  return remHours > 0 ? `${fmt(days)} روز و ${fmt(remHours)} ساعت` : `${fmt(days)} روز`;
}

export const OfflineSyncBanner: React.FC<OfflineSyncBannerProps> = ({
  hasPendingWrites,
  isFromCache: _isFromCache,
  isAdmin = false,
  onForceSync,
  onOpenOfflineHub,
}) => {
  const { language, dir, isRtl, tr } = useLanguage();
  const { isStandalone } = usePWAUpdateState();
  const [isOnline, setIsOnline] = useState<boolean>(() => navigator.onLine);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissBanner, setDismissBanner] = useState(false);
  const [showQueueDetails, setShowQueueDetails] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const [isClearingQueue, setIsClearingQueue] = useState(false);
  const [queuedItems, setQueuedItems] = useState<QueuedSyncOperation[]>([]);
  const [serverRelayActive, setServerRelayActiveState] = useState<boolean>(() => isServerRelayActive());
  const [quotaExceeded, setQuotaExceeded] = useState<boolean>(() => isQuotaLimitExceeded());

  const [queueStatus, setQueueStatus] = useState<SyncQueueStatus>(() => getSyncQueueStatus());

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const unsubscribeInstall = subscribeInstallPrompt((prompt) => {
      setInstallPrompt(prompt);
    });

    const unsubscribeQueue = subscribeSyncQueue((status) => {
      setQueueStatus(status);
    });

    const unsubscribeRelay = subscribeServerRelayStatus((active) => {
      setServerRelayActiveState(active);
    });

    const unsubscribeQuota = subscribeToQuotaStatus((exceeded) => {
      setQuotaExceeded(exceeded);
    });

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      unsubscribeInstall();
      unsubscribeQueue();
      unsubscribeRelay();
      unsubscribeQuota();
    };
  }, []);

  useEffect(() => {
    if (!isAdmin || !showQueueDetails) return;
    let active = true;
    const loadItems = async () => {
      try {
        const items = await getQueuedOperations();
        if (active) setQueuedItems(items);
      } catch {}
    };
    loadItems();
    const timer = setInterval(loadItems, 4000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [isAdmin, showQueueDetails, queueStatus.pendingCount, queueStatus.processingCount, queueStatus.failedCount]);

  const handleInstallClick = async () => {
    const installed = await promptPWAInstall();
    if (installed) {
      setInstallPrompt(null);
    }
  };

  const handleForceSyncClick = async () => {
    setIsRetrying(true);
    try {
      if (onForceSync) onForceSync();
      await forceProcessSyncQueue();
    } finally {
      setIsRetrying(false);
    }
  };

  const handleRetryFailed = async () => {
    setIsRetrying(true);
    try {
      await retryFailedSyncOps();
    } finally {
      setIsRetrying(false);
    }
  };

  const handleClearQueue = async () => {
    setIsClearingQueue(true);
    try {
      await clearSyncQueue();
      setQueuedItems([]);
      setShowQueueDetails(false);
    } finally {
      setIsClearingQueue(false);
    }
  };

  const handleDeleteSingleItem = async (id: string) => {
    await removeQueuedOperation(id);
    setQueuedItems((prev) => prev.filter((item) => item.id !== id));
  };

  const totalPendingOps = queueStatus.pendingCount + queueStatus.processingCount;
  const hasPendingItems = totalPendingOps > 0 || hasPendingWrites;
  const isSlowNetwork = queueStatus.isSlow && totalPendingOps > 0;

  const showInstallBtn = Boolean(installPrompt && !isStandalone);

  // Don't show the bar if completely idle, online, and has nothing to report
  if (isOnline && !hasPendingItems && !showInstallBtn && queueStatus.failedCount === 0) {
    return null;
  }

  return (
    <>
      {/* Top Status Bar Container */}
      <div id="offline-sync-banner" dir={dir} className="print-hide bg-natural-bg/95 backdrop-blur-md border-b border-natural-border px-3 py-1.5 transition-all text-natural-text">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs">
          {/* Status Indicator & Slowness feedback */}
          <div className="flex items-center flex-wrap gap-2">
            {!isOnline ? (
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30 rounded-full font-bold">
                  <WifiOff className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  <span>{tr('اجرای آفلاین از حافظه دستگاه', 'الوضع أوفلاين من ذاكرة الجهاز', 'Offline Mode (Local Vault)')}</span>
                </span>
                {onOpenOfflineHub && (
                  <button
                    type="button"
                    onClick={onOpenOfflineHub}
                    className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#FAF4E8] dark:bg-slate-800 hover:bg-[#F2E7D5] text-[#1B4332] dark:text-emerald-300 border border-[#9A6B2F]/35 rounded-full text-[11px] font-black cursor-pointer transition-colors"
                  >
                    <span>{tr('وضعیت و آپدیت آفلاین', 'حالة التحديث الأوفلاين', 'Offline & Update Status')}</span>
                  </button>
                )}
                {isAdmin && totalPendingOps > 0 && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-amber-100 dark:bg-amber-950/80 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-800 rounded-full text-[11px] font-bold">
                    <Layers className="w-3.5 h-3.5 text-amber-600" />
                    <span>{formatLocalizedDigits(totalPendingOps, language)} {tr('رکورد باقیمانده در صف', 'سجل متبقٍ في قائمة الانتظار', 'pending in queue')}</span>
                  </span>
                )}
              </div>
            ) : isAdmin && quotaExceeded && hasPendingItems ? (
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-amber-500/20 text-amber-900 dark:text-amber-200 border border-amber-500/40 rounded-full font-bold">
                  <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  <span>{tr('توقف موقت به‌علت سهمیه روزانه پایگاه داده ابری (داده‌ها در صف محلی امن هستند)', 'توقف مؤقت بسبب حصة قاعدة البيانات السحابية اليومية', 'Paused due to daily cloud quota (safely queued locally)')}</span>
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800/80 rounded-full font-bold text-[11px]">
                  <span>{formatLocalizedDigits(totalPendingOps, language)} {tr('رکورد در صف', 'سجل في الانتظار', 'queued')}</span>
                </span>
              </div>
            ) : isAdmin && isSlowNetwork ? (
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-amber-500/20 text-amber-900 dark:text-amber-200 border border-amber-500/40 rounded-full font-bold">
                  <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  <span>{tr('کندی سرعت همگام‌سازی ابری', 'بطء سرعة المزامنة السحابية', 'Slow Cloud Sync')}</span>
                </span>

                <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800/80 rounded-full font-bold text-[11px]">
                  <span>{formatLocalizedDigits(queueStatus.pendingCount, language)} {tr('رکورد در صف', 'سجل في الانتظار', 'queued')}</span>
                </span>

                {queueStatus.processingCount > 0 && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-300 rounded-full font-semibold text-[11px]">
                    <RefreshCw className="w-3 h-3 animate-spin text-blue-600" />
                    <span>{tr('در حال ارسال', 'جارٍ الإرسال', 'Sending')} {formatLocalizedDigits(queueStatus.processingCount, language)}</span>
                  </span>
                )}

                <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-amber-50 dark:bg-amber-900/40 text-amber-700 dark:text-amber-200 border border-amber-200 dark:border-amber-800/60 rounded-full text-[11px]">
                  <span>{tr('زمان تخمینی:', 'الوقت المقدر:', 'Est.:')} ~{formatRemainingTime(queueStatus.estimatedSecondsRemaining, language)}</span>
                </span>
              </div>
            ) : isAdmin && hasPendingItems ? (
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-blue-500/15 text-blue-800 dark:text-blue-300 border border-blue-500/30 rounded-full font-bold">
                  <RefreshCw className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 animate-spin" />
                  <span>
                    {tr('همگام‌سازی در پس‌زمینه', 'مزامنة في الخلفية', 'Background Sync')}
                    {queueStatus.pendingCount > 0 ? ` (${formatLocalizedDigits(queueStatus.pendingCount, language)})` : ''}
                  </span>
                </span>

                {queueStatus.isProcessing && (
                  <div className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-blue-50 dark:bg-blue-950/70 border border-blue-200 dark:border-blue-800/60 rounded-md text-[11px] text-blue-800 dark:text-blue-200">
                    <div className="w-12 h-1.5 bg-blue-200 dark:bg-blue-800 rounded-full overflow-hidden">
                      <div className="h-full bg-blue-600 dark:bg-blue-400 rounded-full animate-pulse w-3/4" />
                    </div>
                    <span>{tr('در حال ارسال', 'جارٍ الإرسال', 'Syncing')}</span>
                  </div>
                )}

                {totalPendingOps > 0 && queueStatus.estimatedSecondsRemaining > 0 && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 rounded-md text-[11px]">
                    <Clock className="w-3 h-3 text-blue-500" />
                    <span>~{formatRemainingTime(queueStatus.estimatedSecondsRemaining, language)}</span>
                  </span>
                )}
              </div>
            ) : !isAdmin && hasPendingItems ? (
              <div className="flex items-center gap-1.5">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 text-neutral-500 dark:text-neutral-400 text-[11px]">
                  <RefreshCw className="w-3 h-3 animate-spin text-neutral-400" />
                  <span>{tr('در حال همگام‌سازی...', 'جارٍ التزامن...', 'Syncing...')}</span>
                </span>
              </div>
            ) : null}

            {isAdmin && isOnline && serverRelayActive && (hasPendingItems || queueStatus.failedCount > 0) && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 rounded-full text-[11px] font-semibold">
                <ShieldCheck className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                <span>{tr('مسیر کمکی سرور فعال', 'المسار المساعد للخادم نشط', 'Server Relay Active')}</span>
              </span>
            )}

            {isAdmin && isOnline && queueStatus.failedCount > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-red-500/15 text-red-700 dark:text-red-300 border border-red-500/30 rounded-full text-[11px] font-semibold">
                <AlertTriangle className="w-3 h-3 text-red-500" />
                <span>{formatLocalizedDigits(queueStatus.failedCount, language)} {tr('خطا در ارسال', 'أخطاء في الإرسال', 'sync errors')}</span>
              </span>
            )}
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2 flex-wrap">
            {isAdmin && (totalPendingOps > 0 || queueStatus.failedCount > 0) && (
              <button
                onClick={() => setShowQueueDetails((prev) => !prev)}
                className="px-2 py-1 text-[11px] text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-lg flex items-center gap-1 transition-colors cursor-pointer"
              >
                <Layers className="w-3 h-3 text-neutral-500" />
                <span>{tr('جزییات صف', 'تفاصيل الانتظار', 'Queue Details')} ({formatLocalizedDigits(totalPendingOps + queueStatus.failedCount, language)})</span>
                {showQueueDetails ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              </button>
            )}

            {isAdmin && isOnline && (hasPendingItems || queueStatus.failedCount > 0) && (
              <button
                onClick={queueStatus.failedCount > 0 ? handleRetryFailed : handleForceSyncClick}
                disabled={isRetrying || queueStatus.isProcessing}
                className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg font-bold text-[11px] flex items-center gap-1.5 shadow-xs transition-all cursor-pointer active:scale-95"
              >
                {isRetrying || queueStatus.isProcessing ? (
                  <RefreshCw className="w-3 h-3 animate-spin" />
                ) : (
                  <RotateCw className="w-3 h-3" />
                )}
                <span>
                  {queueStatus.failedCount > 0
                    ? tr('تلاش مجدد خطاهای صف', 'إعادة محاولة الأخطاء', 'Retry Failed')
                    : isSlowNetwork
                    ? tr('تسریع ارسال صف', 'تسريع الإرسال', 'Flush Queue')
                    : tr('همگام‌سازی دستی', 'مزامنة يدوية', 'Manual Sync')}
                </span>
              </button>
            )}

            {isAdmin && (totalPendingOps > 0 || queueStatus.failedCount > 0) && (
              <button
                onClick={handleClearQueue}
                disabled={isClearingQueue}
                className="px-2.5 py-1 bg-red-600/10 hover:bg-red-600/20 text-red-700 dark:text-red-300 border border-red-500/30 rounded-lg font-bold text-[11px] flex items-center gap-1 transition-all cursor-pointer active:scale-95"
              >
                <Trash2 className="w-3 h-3" />
                <span>{isClearingQueue ? tr('در حال پاکسازی...', 'جارٍ التنظيف...', 'Clearing...') : tr('پاکسازی صف', 'تفريغ القائمة', 'Clear Queue')}</span>
              </button>
            )}

            {showInstallBtn && (
              <button
                onClick={handleInstallClick}
                className="px-2.5 py-1 bg-primary text-white hover:bg-primary-dark rounded-lg font-bold text-[11px] flex items-center gap-1 shadow-xs transition-all cursor-pointer active:scale-95"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{tr('نصب اپلیکیشن', 'تثبيت التطبيق', 'Install App')}</span>
              </button>
            )}
          </div>
        </div>

        {/* Expandable Queue Manager Inspector - Admin Only */}
        {isAdmin && showQueueDetails && (
          <div className="max-w-7xl mx-auto mt-2 pt-2 border-t border-natural-border/70 space-y-2 text-[11px] text-neutral-600 dark:text-neutral-300">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-4 flex-wrap">
                <div>
                  <span className="font-semibold text-neutral-800 dark:text-neutral-100">{tr('رکوردهای در صف:', 'السجلات المنتظرة:', 'Queued records:')}</span>{' '}
                  <span className="font-mono font-bold text-amber-700 dark:text-amber-400">{formatLocalizedDigits(queueStatus.pendingCount, language)}</span>
                </div>
                <div>
                  <span className="font-semibold text-neutral-800 dark:text-neutral-100">{tr('در حال ارسال:', 'جارٍ الإرسال:', 'Processing:')}</span>{' '}
                  <span className="font-mono font-bold text-blue-700 dark:text-blue-400">{formatLocalizedDigits(queueStatus.processingCount, language)}</span>
                </div>
                <div>
                  <span className="font-semibold text-neutral-800 dark:text-neutral-100">{tr('میانگین تأخیر:', 'متوسط التأخير:', 'Avg latency:')}</span>{' '}
                  <span className="font-mono">{formatLocalizedDigits((queueStatus.avgDurationMs / 1000).toFixed(1), language)}s</span>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <button onClick={handleForceSyncClick} className="text-blue-600 dark:text-blue-400 hover:underline font-bold cursor-pointer">
                  {tr('اجرای فوری صف', 'تشغيل فوري', 'Run Now')}
                </button>
                <button onClick={handleClearQueue} className="text-red-600 dark:text-red-400 hover:underline font-bold cursor-pointer">
                  {tr('پاکسازی کامل صف', 'تفريغ كامل', 'Clear All')}
                </button>
              </div>
            </div>

            {queueStatus.lastError && (
              <div className="px-2.5 py-1.5 rounded-lg bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-300 text-[11px] font-medium">
                {tr('آخرین خطای سرور:', 'آخر خطأ من الخادم:', 'Last server error:')} {queueStatus.lastError}
              </div>
            )}

            {queuedItems.length > 0 && (
              <div className="max-h-40 overflow-y-auto bg-neutral-100/80 dark:bg-slate-900/70 rounded-xl border border-natural-border/60 divide-y divide-natural-border/40">
                {queuedItems.map((op) => {
                  const ageSec = Math.max(0, Math.floor((Date.now() - (op.createdAt || Date.now())) / 1000));
                  return (
                    <div key={op.id} className="px-3 py-1.5 flex items-center justify-between gap-2 text-[11px]">
                      <div className="flex flex-col min-w-0 flex-1">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                              op.status === 'failed'
                                ? 'bg-red-500/15 text-red-700 dark:text-red-300'
                                : op.status === 'processing'
                                ? 'bg-blue-500/15 text-blue-700 dark:text-blue-300'
                                : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            }`}
                          >
                            {op.status === 'failed' ? tr('خطا', 'خطأ', 'Failed') : op.status === 'processing' ? tr('در حال ارسال', 'جارٍ الإرسال', 'Sending') : tr('در انتظار', 'قيد الانتظار', 'Pending')}
                          </span>
                          <span className="font-semibold truncate text-neutral-800 dark:text-neutral-100">
                            {op.description || op.type}
                          </span>
                          <span className="text-neutral-400 shrink-0">
                            ({formatWaitDurationPersian(ageSec, language)}{op.attempts > 0 ? ` • #${formatLocalizedDigits(op.attempts, language)}` : ''})
                          </span>
                        </div>
                        {op.error && (
                          <span className="text-[10px] text-red-600 dark:text-red-400 truncate mt-0.5">
                            {op.error}
                          </span>
                        )}
                      </div>
                      <button
                        onClick={() => handleDeleteSingleItem(op.id)}
                        className="p-1 text-red-500 hover:bg-red-500/15 rounded transition-colors shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Offline Alert Floating Toast Banner */}
      {!isOnline && !dismissBanner && (
        <div id="offline-sync-toast" dir={dir} className="print-hide fixed bottom-4 left-4 right-4 md:left-auto md:right-4 z-50 max-w-md bg-[#112A1F] text-amber-50 p-4 rounded-2xl shadow-2xl border border-[#9A6B2F]/45 flex items-start gap-3 backdrop-blur-lg animate-in fade-in slide-in-from-bottom-4">
          <div className="p-2 bg-amber-500/20 text-amber-300 rounded-xl shrink-0 mt-0.5">
            <WifiOff className="w-5 h-5" />
          </div>
          <div className={`flex-1 space-y-1.5 ${isRtl ? 'text-right' : 'text-left'}`}>
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-black text-sm text-amber-200">{tr('حالت مستقل آفلاین فعال است', 'الوضع الأوفلاين نشط', 'Running Completely Offline')}</h4>
              {totalPendingOps > 0 && (
                <span className="text-[11px] font-bold px-2 py-0.5 bg-amber-500/30 text-amber-100 rounded-full">
                  {formatLocalizedDigits(totalPendingOps, language)} {tr('تغییر معلق', 'تغييرات معلقة', 'pending')}
                </span>
              )}
            </div>
            <p className="text-xs text-emerald-100/90 leading-relaxed">
              {tr(
                'شجره‌نامه بدون نیاز به اینترنت از حافظه دستگاه اجرا شده است. هر زمان آنلاین شدید می‌توانید از بخش بروزرسانی، تغییرات جدید را دریافت کنید.',
                'تعمل الشجرة الآن من ذاكرة الجهاز دون إنترنت. وعند عودة الاتصال يمكنك جلب أحدث التعديلات من قسم التحديث.',
                'The family tree is running smoothly from local storage. Whenever you reconnect, use the Update section to sync new records.'
              )}
            </p>
            {onOpenOfflineHub && (
              <button
                type="button"
                onClick={onOpenOfflineHub}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#9A6B2F] hover:bg-[#825824] text-white rounded-xl text-[11px] font-black cursor-pointer transition-colors"
              >
                <span>{tr('مشاهده وضعیت آفلاین و آپدیت', 'عرض حالة الأوفلاين والتحديث', 'Offline & Update Hub')}</span>
              </button>
            )}
          </div>
          <button
            onClick={() => setDismissBanner(true)}
            className="p-1 text-emerald-200 hover:text-white rounded-lg hover:bg-white/10 cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </>
  );
};
