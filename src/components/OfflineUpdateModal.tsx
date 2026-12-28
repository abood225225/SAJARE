/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import {
  X,
  RefreshCw,
  Download,
  CheckCircle2,
  Wifi,
  WifiOff,
  Smartphone,
  HardDrive,
  Clock,
  ShieldCheck,
  Sparkles,
  Share,
  PlusSquare,
  RotateCw,
  Users,
  AlertCircle,
  MoreVertical,
} from 'lucide-react';
import {
  usePWAUpdateState,
  usePWAInstallPrompt,
  promptPWAInstall,
  waitForInstallPrompt,
  applyPendingAppUpdate,
  isRunningInIframe,
} from '../sw-register';
import {
  OfflineVaultMeta,
  estimateOfflineCacheSummary,
} from '../utils/offlineSnapshotStore';
import { APP_VERSION } from '../version';
import { useLanguage } from '../utils/i18n';
import { formatLocalizedDigits } from '../utils/nameTransliteration';
import { isCapacitorNativeApp } from '../utils/platformApi';

export interface OfflineUpdateResult {
  ok: boolean;
  offline?: boolean;
  quotaHit?: boolean;
  updatedMembersCount: number;
  hasNewAppUpdate: boolean;
  message: string;
}

interface OfflineUpdateModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentMemberCount: number;
  offlineVaultMeta: OfflineVaultMeta | null;
  onPerformFullUpdate: () => Promise<OfflineUpdateResult>;
}

export default function OfflineUpdateModal({
  isOpen,
  onClose,
  currentMemberCount,
  offlineVaultMeta,
  onPerformFullUpdate,
}: OfflineUpdateModalProps) {
  const { language, dir, isRtl, tr } = useLanguage();
  const fmt = (v: string | number) => formatLocalizedDigits(String(v), language);

  const pwaState = usePWAUpdateState();
  const { isReady: installPromptReady } = usePWAInstallPrompt();

  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [isUpdating, setIsUpdating] = useState(false);
  const [isInstalling, setIsInstalling] = useState(false);
  const [isApplyingReload, setIsApplyingReload] = useState(false);
  const [installDone, setInstallDone] = useState(false);
  const [installNotice, setInstallNotice] = useState<string | null>(null);
  const [updateResult, setUpdateResult] = useState<OfflineUpdateResult | null>(null);
  const [cacheSummary, setCacheSummary] = useState<{
    cacheEntries: number;
    storageUsedMB: string | null;
  } | null>(null);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setUpdateResult(null);
    setInstallNotice(null);
    estimateOfflineCacheSummary()
      .then((summary) => setCacheSummary(summary))
      .catch(() => {});
  }, [isOpen, currentMemberCount]);

  if (!isOpen) return null;

  const isNativeApk = isCapacitorNativeApp();
  const isInIframe = !isNativeApk && isRunningInIframe();
  const effectiveMemberCount = Math.max(currentMemberCount, offlineVaultMeta?.memberCount || 0);
  const formattedUpdatedAt = (() => {
    if (!offlineVaultMeta?.updatedAt) {
      return tr('ذخیره‌شده در این نشست', 'محفوظ في هذه الجلسة', 'Saved in current session');
    }
    try {
      const dt = new Date(offlineVaultMeta.updatedAt);
      const locale =
        language === 'fa' ? 'fa-IR' : language === 'ar' ? 'ar-SA' : 'en-US';
      return new Intl.DateTimeFormat(locale, {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(dt);
    } catch {
      return offlineVaultMeta.updatedAt;
    }
  })();

  const handleManualUpdate = async () => {
    if (isUpdating) return;
    setIsUpdating(true);
    setUpdateResult(null);
    try {
      const res = await onPerformFullUpdate();
      setUpdateResult(res);
      const summary = await estimateOfflineCacheSummary().catch(() => null);
      if (summary) setCacheSummary(summary);
    } catch {
      setUpdateResult({
        ok: false,
        updatedMembersCount: effectiveMemberCount,
        hasNewAppUpdate: pwaState.needRefresh,
        message: tr(
          'در بررسی بروزرسانی خطایی رخ داد، اما نسخه آفلاین فعلی شما بدون تغییر حفظ شده است.',
          'حدث خطأ أثناء التحقق من التحديث، ولكن نسختك المحلية محفوظة بأمان.',
          'Could not complete the update check, but your local offline copy remains safely preserved.'
        ),
      });
    } finally {
      setIsUpdating(false);
    }
  };

  const handleApplyNewVersion = async () => {
    setIsApplyingReload(true);
    await applyPendingAppUpdate();
  };

  const handleInstallApp = async () => {
    setInstallNotice(null);
    setIsInstalling(true);
    try {
      let ready = installPromptReady;
      if (!ready) {
        ready = await waitForInstallPrompt(900);
      }
      if (ready) {
        const accepted = await promptPWAInstall();
        if (accepted) {
          setInstallDone(true);
        } else {
          setInstallNotice(
            tr(
              'نصب خودکار لغو شد. در هر زمان می‌توانید از منوی مرورگر گزینه Install app را انتخاب کنید.',
              'تم إلغاء التثبيت. يمكنك التثبيت في أي وقت عبر قائمة المتصفح.',
              'Installation dismissed. You can install anytime from your browser menu.'
            )
          );
        }
      } else {
        setInstallNotice(
          tr(
            'برای نصب مستقیم روی موبایل، طبق راهنمای ۳ مرحله‌ای زیر از منوی مرورگر استفاده کنید.',
            'للتثبيت المباشر على الجوال، اتبع الخطوات أدناه من قائمة المتصفح.',
            'Follow the browser menu steps below to add the standalone app icon.'
          )
        );
      }
    } finally {
      setIsInstalling(false);
    }
  };

  const showNewAppReloadCta = Boolean(updateResult?.hasNewAppUpdate || pwaState.needRefresh);

  return (
    <div
      dir={dir}
      className="fixed inset-0 z-[9995] flex items-end sm:items-center justify-center sm:p-4 bg-black/65 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={onClose}
      id="offline-update-modal-overlay"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="offline-update-modal-title"
        onClick={(e) => e.stopPropagation()}
        className={`w-full sm:max-w-xl max-h-[92dvh] bg-[#FDFBF7] dark:bg-slate-900 border border-[#9A6B2F]/35 dark:border-slate-700 rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom)] ${
          isRtl ? 'text-right' : 'text-left'
        }`}
        id="offline-update-modal"
      >
        {/* Archival Header */}
        <div className="bg-gradient-to-l from-[#1B4332] via-[#173B2C] to-[#112A1F] text-white px-5 py-4 border-b border-[#9A6B2F]/40 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-white/10 border border-amber-300/30 flex items-center justify-center shrink-0">
              <HardDrive className="w-5 h-5 text-amber-200" />
            </div>
            <div className="min-w-0">
              <h3
                id="offline-update-modal-title"
                className="text-sm sm:text-base font-black text-amber-100 truncate"
              >
                {tr(
                  'اپلیکیشن مستقل و مرکز بروزرسانی آفلاین',
                  'التطبيق المستقل ومركز التحديث أوفلاين',
                  'Standalone App & Offline Update Hub'
                )}
              </h3>
              <p className="text-[11px] text-emerald-100/85 font-semibold truncate mt-0.5">
                {tr(
                  'اجرای کاملاً بدون اینترنت • دریافت تغییرات جدید با یک لمس',
                  'يعمل بالكامل بدون إنترنت • تحديث البيانات بضغطة واحدة',
                  'Works 100% offline • One-tap manual updates anytime'
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
            title={tr('بستن', 'إغلاق', 'Close')}
            id="btn-close-offline-update-modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto overscroll-contain space-y-4 flex-1">
          {/* Status Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Connection & Offline Engine Status */}
            <div className="rounded-2xl border border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 p-3.5 space-y-2 shadow-2xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-stone-500 dark:text-slate-400">
                  {tr('وضعیت اتصال و موتور آفلاین', 'حالة الاتصال والوضع أوفلاين', 'Connection & Offline Engine')}
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-black ${
                    isOnline
                      ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-500/30'
                      : 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30'
                  }`}
                >
                  {isOnline ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                  <span>
                    {isOnline
                      ? tr('متصل (آنلاین)', 'متصل (أونلاين)', 'Online')
                      : tr('بدون اینترنت (آفلاین)', 'غير متصل (أوفلاين)', 'Offline')}
                  </span>
                </span>
              </div>

              <div className="flex items-center gap-2 text-xs font-black text-stone-800 dark:text-slate-100">
                <ShieldCheck
                  className={`w-4.5 h-4.5 shrink-0 ${
                    pwaState.offlineReady ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600'
                  }`}
                />
                <span>
                  {pwaState.offlineReady
                    ? tr(
                        'آماده اجرای مستقل بدون اینترنت',
                        'جاهز للعمل الكامل بدون إنترنت',
                        'Ready to run completely offline'
                      )
                    : tr(
                        'در حال تکمیل آماده‌سازی حافظه آفلاین...',
                        'جارٍ تجهيز الذاكرة للعمل دون إنترنت...',
                        'Preparing offline storage...'
                      )}
                </span>
              </div>

              <div className="text-[11px] text-stone-600 dark:text-slate-300 flex items-center justify-between pt-1 border-t border-stone-100 dark:border-slate-700/70">
                <span>{tr('نسخه برنامه:', 'إصدار التطبيق:', 'App Version:')}</span>
                <span className="font-mono font-bold text-[#1B4332] dark:text-emerald-300">
                  v{fmt(APP_VERSION)}
                </span>
              </div>
            </div>

            {/* Stored Offline Vault Info */}
            <div className="rounded-2xl border border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 p-3.5 space-y-2 shadow-2xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-stone-500 dark:text-slate-400">
                  {tr('حافظه ذخیره‌شده روی دستگاه', 'البيانات المحفوظة على الجهاز', 'Device Offline Vault')}
                </span>
                {cacheSummary?.storageUsedMB && (
                  <span className="text-[10.5px] font-bold text-stone-500 dark:text-slate-400">
                    {fmt(cacheSummary.storageUsedMB)} MB
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 text-xs font-black text-stone-800 dark:text-slate-100">
                <Users className="w-4.5 h-4.5 text-[#9A6B2F] dark:text-amber-400 shrink-0" />
                <span>
                  {fmt(effectiveMemberCount)}{' '}
                  {tr('عضو شجره‌نامه ذخیره شده', 'عضو محفوظ في الشجرة', 'family members saved offline')}
                </span>
              </div>

              <div className="text-[11px] text-stone-600 dark:text-slate-300 flex items-center gap-1.5 pt-1 border-t border-stone-100 dark:border-slate-700/70">
                <Clock className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                <span className="truncate">
                  {tr('آخرین بروزرسانی:', 'آخر تحديث:', 'Last updated:')} {formattedUpdatedAt}
                </span>
              </div>
            </div>
          </div>

          {/* Dedicated Manual Update Box */}
          <div className="rounded-2xl border-2 border-[#1B4332]/25 dark:border-emerald-700/60 bg-gradient-to-br from-emerald-50/80 via-[#FDFBF7] to-amber-50/50 dark:from-emerald-950/35 dark:via-slate-900 dark:to-slate-900 p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1">
                <h4 className="text-xs sm:text-sm font-black text-[#1B4332] dark:text-emerald-300 flex items-center gap-2">
                  <RotateCw className={`w-4 h-4 shrink-0 ${isUpdating ? 'animate-spin' : ''}`} />
                  <span>
                    {tr(
                      'بخش بروزرسانی دستی شجره‌نامه و برنامه',
                      'قسم التحديث اليدوي للشجرة والتطبيق',
                      'Manual App & Family Tree Updater'
                    )}
                  </span>
                </h4>
                <p className="text-[11.5px] text-stone-600 dark:text-slate-300 leading-relaxed">
                  {tr(
                    'هر زمان (حتی چند روز یا چند هفته بعد) که به اینترنت متصل شدید و این دکمه را بزنید، جدیدترین تغییرات اعضا و نسخه تازه برنامه دریافت شده و در حافظه دستگاه برای استفاده کاملاً آفلاین ذخیره می‌شود.',
                    'في أي وقت تتصل فيه بالإنترنت (حتى بعد أيام أو أسابيع)، اضغط هنا لجلب أحدث التعديلات وإصدار التطبيق وحفظها في جهازك للعمل أوفلاين.',
                    'Whenever you are online—even days or weeks later—tap below to download the latest family updates and app build into permanent offline storage.'
                  )}
                </p>
              </div>
            </div>

            {showNewAppReloadCta && (
              <div className="rounded-xl bg-amber-500/15 border border-amber-500/40 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-2 text-xs font-black text-amber-950 dark:text-amber-200">
                  <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>
                    {tr(
                      'نسخه جدید اپلیکیشن دریافت شد و آماده اعمال است.',
                      'يتوفر إصدار جديد من التطبيق وجاهز للتفعيل.',
                      'A new app build has been downloaded and is ready to activate.'
                    )}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleApplyNewVersion}
                  disabled={isApplyingReload}
                  className="min-h-[44px] px-4 py-2 bg-[#9A6B2F] hover:bg-[#825824] text-white rounded-xl text-xs font-black shadow-xs transition-all cursor-pointer active:scale-95 shrink-0 flex items-center justify-center gap-1.5"
                  id="btn-apply-waiting-sw-update"
                >
                  <RefreshCw className={`w-4 h-4 ${isApplyingReload ? 'animate-spin' : ''}`} />
                  <span>
                    {isApplyingReload
                      ? tr('در حال اعمال...', 'جارٍ التفعيل...', 'Applying...')
                      : tr('اعمال نسخه جدید', 'تفعيل الإصدار الجديد', 'Activate New Version')}
                  </span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={handleManualUpdate}
              disabled={isUpdating}
              className="w-full min-h-[46px] px-4 py-2.5 bg-[#1B4332] hover:bg-[#143326] disabled:opacity-60 text-white rounded-xl text-xs sm:text-sm font-black shadow-sm transition-all cursor-pointer active:scale-[0.99] flex items-center justify-center gap-2"
              id="btn-offline-modal-check-update"
            >
              <RefreshCw className={`w-4 h-4 text-amber-200 shrink-0 ${isUpdating ? 'animate-spin' : ''}`} />
              <span>
                {isUpdating
                  ? tr(
                      'در حال بررسی نسخه جدید و ذخیره آفلاین...',
                      'جارٍ التحقق من التحديثات وحفظها أوفلاين...',
                      'Checking updates & saving offline snapshot...'
                    )
                  : tr(
                      'بررسی و دریافت آخرین بروزرسانی (آپدیت)',
                      'التحقق وجلب أحدث تحديث وحفظه أوفلاين',
                      'Check & Download Latest Update'
                    )}
              </span>
            </button>

            {updateResult && (
              <div
                className={`rounded-xl p-3 border text-xs font-bold flex items-start gap-2.5 animate-in fade-in ${
                  updateResult.ok
                    ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-950 dark:text-emerald-200'
                    : 'bg-amber-500/12 border-amber-500/35 text-amber-950 dark:text-amber-200'
                }`}
                id="offline-update-result-box"
              >
                {updateResult.ok ? (
                  <CheckCircle2 className="w-4.5 h-4.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4.5 h-4.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                )}
                <div className="space-y-1 flex-1">
                  <p className="leading-relaxed">{updateResult.message}</p>
                  {updateResult.ok && (
                    <p className="text-[11px] font-semibold opacity-85">
                      {tr(
                        `تعداد ${fmt(updateResult.updatedMembersCount)} عضو به همراه تصاویر و فایل‌های برنامه در حافظه آفلاین تثبیت شد.`,
                        `تم تثبيت ${fmt(updateResult.updatedMembersCount)} عضواً مع ملفات التطبيق في الذاكرة المحلية للعمل بدون إنترنت.`,
                        `${fmt(updateResult.updatedMembersCount)} members and app assets are safely saved for offline use.`
                      )}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Standalone Installation Section */}
          {isNativeApk || pwaState.isStandalone || installDone ? (
            <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/10 dark:bg-emerald-950/30 p-3.5 flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div className="space-y-0.5">
                <div className="text-xs font-black text-emerald-950 dark:text-emerald-200">
                  {isNativeApk
                    ? tr(
                        'نسخه نصبی اندروید (APK) — آماده اجرای صددرصد آفلاین',
                        'نسخة أندرويد المثبتة (APK) — جاهزة للعمل أوفلاين بالكامل',
                        'Android APK Installed — 100% Offline Ready'
                      )
                    : tr(
                        'اپلیکیشن مستقل روی دستگاه شما نصب شده است',
                        'تم تثبيت التطبيق المستقل على جهازك بنجاح',
                        'Standalone App Installed on Device'
                      )}
                </div>
                <p className="text-[11px] text-emerald-900/80 dark:text-emerald-300/85 leading-relaxed">
                  {tr(
                    'از این پس می‌توانید بدون نیاز به اینترنت برنامه را مستقیماً از آیکون صفحه اصلی باز کنید و هر زمان خواستید با دکمه بالا آپدیت بگیرید.',
                    'يمكنك الآن فتح التطبيق مباشرة من الشاشة الرئيسية دون إنترنت، وتحديث البيانات متى شئت عبر الزر أعلاه.',
                    'Launch directly from your home screen anytime without internet, and tap Update above whenever online.'
                  )}
                </p>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-stone-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 p-4 space-y-3">
              <div className="flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#FAF4E8] dark:bg-amber-950/50 border border-[#9A6B2F]/35 text-[#9A6B2F] dark:text-amber-300 flex items-center justify-center shrink-0">
                  <Smartphone className="w-4.5 h-4.5" />
                </div>
                <div>
                  <h4 className="text-xs sm:text-sm font-black text-stone-800 dark:text-slate-100">
                    {tr(
                      'نصب به عنوان اپلیکیشن مستقل روی موبایل و دسکتاپ',
                      'التثبيت كتطبيق مستقل على الجوال والحاسوب',
                      'Install as a Standalone Mobile / Desktop App'
                    )}
                  </h4>
                  <p className="text-[11px] text-stone-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                    {tr(
                      'پس از نصب، آیکون اختصاصی شجره‌نامه صدیقی به گوشی شما اضافه می‌شود و تمام درخت خانوادگی حتی در حالت هواپیما و بدون اینترنت باز خواهد شد.',
                      'بعد التثبيت، تضاف أيقونة التطبيق إلى شاشة هاتفك ويعمل السجل العائلي بالكامل حتى في وضع الطيران.',
                      'Once installed, Seddiqi Family Tree runs with its own home-screen icon and opens offline.'
                    )}
                  </p>
                </div>
              </div>

              {installPromptReady && !pwaState.isIOS && (
                <button
                  type="button"
                  onClick={handleInstallApp}
                  disabled={isInstalling}
                  className="w-full min-h-[44px] px-4 py-2.5 bg-[#9A6B2F] hover:bg-[#825824] text-white rounded-xl text-xs font-black shadow-xs transition-all cursor-pointer active:scale-[0.99] flex items-center justify-center gap-2"
                  id="btn-offline-modal-install-native"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>
                    {tr(
                      'نصب خودکار اپلیکیشن مستقل روی این دستگاه',
                      'تثبيت التطبيق المستقل تلقائياً على هذا الجهاز',
                      'Install Standalone App Now'
                    )}
                  </span>
                </button>
              )}

              {!pwaState.isIOS && (
                <a
                  href="/downloads/shajareh-sediqi-signed.apk"
                  download={`شجره‌نامه صدیقی ${APP_VERSION}.apk`}
                  className="w-full min-h-[44px] px-4 py-2.5 bg-[#1B4332] hover:bg-[#143326] text-amber-100 hover:text-white rounded-xl text-xs font-black shadow-xs transition-all cursor-pointer flex items-center justify-center gap-2 border border-emerald-700/60"
                  id="link-offline-modal-download-apk"
                >
                  <Smartphone className="w-4 h-4 text-amber-300 shrink-0" />
                  <span>
                    {tr(
                      `دانلود مستقیم فایل نصبی اندروید (APK نسخه ${fmt(APP_VERSION)})`,
                      `تنزيل ملف تثبيت أندرويد المباشر (APK إصدار ${fmt(APP_VERSION)})`,
                      `Download Direct Signed Android APK (v${APP_VERSION})`
                    )}
                  </span>
                </a>
              )}

              {pwaState.isIOS ? (
                <div className="rounded-xl bg-stone-50 dark:bg-slate-900/70 border border-stone-200 dark:border-slate-700 p-3 space-y-2 text-[11.5px] text-stone-700 dark:text-slate-200">
                  <div className="font-black text-[#1B4332] dark:text-emerald-300">
                    {tr('راهنمای نصب در آیفون و آیپد (Safari):', 'دليل التثبيت على آيفون (Safari):', 'iPhone / iPad Safari Guide:')}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-amber-100 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200 font-black text-[10px] flex items-center justify-center shrink-0">
                      {fmt(1)}
                    </span>
                    <span className="flex items-center flex-wrap gap-1">
                      <span>{tr('در پایین مرورگر Safari دکمه اشتراک‌گذاری (Share)', 'اضغط على زر المشاركة (Share)', 'Tap the Share button')}</span>
                      <Share className="w-3.5 h-3.5 text-blue-600 inline" />
                      <span>{tr('را لمس کنید.', 'في أسفل Safari.', 'in Safari.')}</span>
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-amber-100 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200 font-black text-[10px] flex items-center justify-center shrink-0">
                      {fmt(2)}
                    </span>
                    <span className="flex items-center flex-wrap gap-1">
                      <span>{tr('گزینه «Add to Home Screen»', 'اختر «Add to Home Screen»', 'Select "Add to Home Screen"')}</span>
                      <PlusSquare className="w-3.5 h-3.5 text-stone-700 dark:text-slate-300 inline" />
                      <span>{tr('و سپس Add را بزنید.', 'ثم اضغط Add.', 'and tap Add.')}</span>
                    </span>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl bg-stone-50 dark:bg-slate-900/70 border border-stone-200 dark:border-slate-700 p-3 space-y-1.5 text-[11.5px] text-stone-700 dark:text-slate-200">
                  <div className="font-black text-[#1B4332] dark:text-emerald-300">
                    {tr('راهنمای سریع نصب در اندروید و کامپیوتر:', 'دليل التثبيت السريع في أندرويد والحاسوب:', 'Quick Install on Android & Desktop:')}
                  </div>
                  {isInIframe && (
                    <p className="text-[11px] text-amber-800 dark:text-amber-300 font-semibold">
                      {tr(
                        'اگر از داخل کادر پیش‌نمایش مشاهده می‌کنید، لینک مستقیم سایت را در مرورگر Chrome گوشی باز کنید تا دکمه نصب فعال شود.',
                        'إذا كنت تتصفح داخل إطار المعاينة، افتح رابط الموقع مباشرة في Chrome لتفعيل التثبيت.',
                        'If viewing in a preview frame, open the direct link in Chrome to trigger installation.'
                      )}
                    </p>
                  )}
                  <p className="flex items-center flex-wrap gap-1">
                    <span>
                      {tr(
                        'در مرورگر Chrome منوی سه نقطه',
                        'في متصفح Chrome افتح قائمة النقاط الثلاث',
                        'In Chrome, open the menu'
                      )}
                    </span>
                    <MoreVertical className="w-3.5 h-3.5 inline text-stone-500" />
                    <span>
                      {tr(
                        'یا آیکون ⊕ در نوار آدرس را بزنید و گزینه «نصب برنامه / Install app» را انتخاب کنید.',
                        'أو أيقونة ⊕ في شريط العنوان واختر «تثبيت التطبيق / Install app».',
                        'or click ⊕ in the address bar and choose "Install app".'
                      )}
                    </span>
                  </p>
                </div>
              )}

              {installNotice && (
                <p className="text-[11px] font-bold text-amber-800 dark:text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-xl px-3 py-2">
                  {installNotice}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
