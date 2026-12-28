/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { getStoredAdminToken } from '../../utils/sectionSecurity';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  Database,
  Download,
  HardDriveUpload,
  Lock,
  MessageCircle,
  RefreshCw,
  Send,
  Shield,
  ShieldCheck,
  Zap,
  Sparkles,
} from 'lucide-react';
import { FamilyMember } from '../../types';
import { APP_VERSION } from '../../version';
import { clearPWAAndCache } from '../../sw-register';
import {
  configureHostMysqlDatabase,
  downloadHostReadyZipPackage,
  fetchServerCloudDiagnostics,
  isDedicatedHostMysqlActive,
  isHostOriginPinned,
  migrateCurrentDataToHostMysql,
  ServerCloudDiagnosticsPayload,
  setHostOriginPinned,
  subscribeDedicatedHostMysqlStatus,
} from '../../firebase';
import { useLanguage } from '../../utils/i18n';
import { resolveBackendApiUrl } from '../../utils/platformApi';
import { formatLocalizedDigits, getLocalizedText } from '../../utils/nameTransliteration';
import { estimateDataUrlBytes, optimizeUploadedPortrait } from '../../utils/imageOptimizer';
import BackupManager from '../BackupManager';
import ErrorBoundary from '../ErrorBoundary';
import CloudSyncDiagnosticsPanel from './CloudSyncDiagnosticsPanel';

interface SyncNotificationsPrivacyBackupPanelProps {
  members: Record<string, FamilyMember>;
  isCloudSynced?: boolean;
  isQuotaExceeded?: boolean;
  onForceCloudSync?: () => void;
  instantSyncMode: boolean;
  onToggleInstantSyncMode?: (enabled: boolean) => void;
  adminWhatsApp: string;
  onSetAdminWhatsApp?: (phone: string) => void;
  webhookNotificationUrl: string;
  onSetWebhookNotificationUrl?: (url: string) => void;
  telegramBotToken: string;
  onSetTelegramBotToken?: (token: string) => void;
  telegramChatId: string;
  onSetTelegramChatId?: (chatId: string) => void;
  privacyShieldEnabled: boolean;
  onTogglePrivacyShield?: (enabled: boolean) => void;
  onImportMembers?: (newMembers: Record<string, FamilyMember>) => void;
  onReset: () => void;
  onClearAll: () => void;
  onDeleteDemoMembers?: () => void;
  pendingProposalsCount?: number;
  proposalsHistoryCount?: number;
  onRefreshProposals?: () => Promise<void> | void;
  onOpenProposalsTab?: () => void;
  onBatchOptimizeMembers?: (updatedMembers: FamilyMember[]) => Promise<boolean>;
}

export default function SyncNotificationsPrivacyBackupPanel({
  members,
  isCloudSynced,
  isQuotaExceeded = false,
  onForceCloudSync,
  instantSyncMode,
  onToggleInstantSyncMode,
  adminWhatsApp,
  onSetAdminWhatsApp,
  webhookNotificationUrl,
  onSetWebhookNotificationUrl,
  telegramBotToken,
  onSetTelegramBotToken,
  telegramChatId,
  onSetTelegramChatId,
  privacyShieldEnabled,
  onTogglePrivacyShield,
  onImportMembers,
  onReset,
  onClearAll,
  onDeleteDemoMembers,
  pendingProposalsCount = 0,
  proposalsHistoryCount = 0,
  onRefreshProposals,
  onOpenProposalsTab,
  onBatchOptimizeMembers,
}: SyncNotificationsPrivacyBackupPanelProps) {
  const { language, isRtl, tr } = useLanguage();
  const [testWebhookStatus, setTestWebhookStatus] = useState<{ type: 'success' | 'warn'; text: string } | null>(null);
  const [isTestingWebhook, setIsTestingWebhook] = useState(false);
  const [confirmClearCache, setConfirmClearCache] = useState(false);
  const [isOptimizingAvatars, setIsOptimizingAvatars] = useState(false);
  const [avatarBatchResult, setAvatarBatchResult] = useState<string | null>(null);
  const [isMysqlActive, setIsMysqlActive] = useState<boolean>(() => isDedicatedHostMysqlActive());
  const [hostPinned, setHostPinned] = useState<boolean>(() => isHostOriginPinned());
  const [hostServerDiag, setHostServerDiag] = useState<ServerCloudDiagnosticsPayload | null>(null);
  const [isCheckingMysql, setIsCheckingMysql] = useState(false);
  const [isMigratingMysql, setIsMigratingMysql] = useState(false);
  const [clearBeforeMigration, setClearBeforeMigration] = useState(false);
  const [migrationPasscode, setMigrationPasscode] = useState('');
  const [migrationStatus, setMigrationStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [mysqlDbHost, setMysqlDbHost] = useState('localhost');
  const [mysqlDbPort, setMysqlDbPort] = useState('3306');
  const [mysqlDbName, setMysqlDbName] = useState('');
  const [mysqlDbUser, setMysqlDbUser] = useState('');
  const [mysqlDbPass, setMysqlDbPass] = useState('');
  const [isDownloadingHostZip, setIsDownloadingHostZip] = useState(false);
  const [isDownloadingUpgradeZip, setIsDownloadingUpgradeZip] = useState(false);
  const [isSavingMysqlConfig, setIsSavingMysqlConfig] = useState(false);
  const [mysqlSetupFeedback, setMysqlSetupFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [upgradeZipFeedback, setUpgradeZipFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    const unsub = subscribeDedicatedHostMysqlStatus((active) => {
      setIsMysqlActive(active);
      setHostPinned(isHostOriginPinned());
    });
    void fetchServerCloudDiagnostics({ probe: false })
      .then((diag) => {
        if (diag) setHostServerDiag(diag);
      })
      .catch(() => {});
    return unsub;
  }, []);

  const handleToggleHostPin = () => {
    const next = !hostPinned;
    setHostOriginPinned(next);
    setHostPinned(isHostOriginPinned());
    setIsMysqlActive(isDedicatedHostMysqlActive());
    if (onForceCloudSync) onForceCloudSync();
  };

  const handleCheckMysqlStatus = async () => {
    setIsCheckingMysql(true);
    try {
      const diag = await fetchServerCloudDiagnostics({ probe: false });
      if (diag) setHostServerDiag(diag);
    } finally {
      setIsCheckingMysql(false);
    }
  };

  const handleDownloadHostZip = async () => {
    if (isDownloadingHostZip) return;
    setIsDownloadingHostZip(true);
    setMysqlSetupFeedback(null);
    try {
      const res = await downloadHostReadyZipPackage({
        mode: 'full',
        dbHost: mysqlDbHost,
        dbPort: Number(mysqlDbPort) || 3306,
        dbName: mysqlDbName,
        dbUser: mysqlDbUser,
        dbPass: mysqlDbPass,
        superPasscode: migrationPasscode.trim() || undefined,
      });
      if (res.ok) {
        setMysqlSetupFeedback({
          type: 'success',
          text: res.includedDbConfig
            ? tr(
                `فایل کامل ${res.filename || `shajareh-host-ready-${APP_VERSION}.zip`} با تنظیمات آماده دیتابیس شما دانلود شد! کافی است این فایل را در پوشه public_html هاست خود آپلود و Extract کنید و سپس دکمه «انتقال خودکار اطلاعات فعلی» را بزنید.`,
                `تم تنزيل الحزمة الكاملة ${res.filename || `shajareh-host-ready-${APP_VERSION}.zip`} مع إعدادات MySQL مهيأة مسبقاً! ارفعها في public_html وفك الضغط ثم اضغط زر ترحيل البيانات.`,
                `Downloaded ${res.filename || `shajareh-host-ready-${APP_VERSION}.zip`} with pre-configured api/db-config.php! Extract it into public_html on your host and then click Migrate Current Data.`
              )
            : tr(
                `فایل کامل ${res.filename || `shajareh-host-ready-${APP_VERSION}.zip`} دانلود شد! پس از آپلود و اکسترکت در public_html هاست، می‌توانید همین فرم را با مشخصات دیتابیس پر کنید و دکمه اتصال خودکار را بزنید.`,
                `تم تنزيل الحزمة الكاملة ${res.filename || `shajareh-host-ready-${APP_VERSION}.zip`}! ارفعها في public_html ثم اضغط زر الاتصال التلقائي.`,
                `Downloaded ${res.filename || `shajareh-host-ready-${APP_VERSION}.zip`}! Extract it into public_html on your host, then fill the DB fields to auto-connect.`
              ),
        });
      } else {
        setMysqlSetupFeedback({
          type: 'error',
          text: res.error || tr('خطا در آماده‌سازی فایل ZIP هاست', 'خطأ في إنشاء حزمة الاستضافة', 'Failed to prepare host ZIP package'),
        });
      }
    } finally {
      setIsDownloadingHostZip(false);
    }
  };

  const handleDownloadUpgradeOnlyZip = async () => {
    if (isDownloadingUpgradeZip) return;
    setIsDownloadingUpgradeZip(true);
    setUpgradeZipFeedback(null);
    try {
      const res = await downloadHostReadyZipPackage({
        mode: 'upgrade',
        superPasscode: migrationPasscode.trim() || undefined,
      });
      if (res.ok) {
        setUpgradeZipFeedback({
          type: 'success',
          text: tr(
            `فایل آپدیت امن ${res.filename || `shajareh-site-upgrade-only-${APP_VERSION}.zip`} دانلود شد! این فایل بدون db-config.php و پوشه uploads است؛ کافی است آن را بدون حذف فایل‌های قبلی در public_html هاست Extract کنید تا فقط برنامه آپدیت شود و تمام داده‌ها محفوظ بماند.`,
            `تم تنزيل حزمة التحديث الآمن ${res.filename || `shajareh-site-upgrade-only-${APP_VERSION}.zip`} بنجاح! ارفعها في public_html وفك الضغط دون حذف الملفات السابقة ليبقى كل شيء محفوظاً.`,
            `Downloaded ${res.filename || `shajareh-site-upgrade-only-${APP_VERSION}.zip`}! Extract it directly into public_html without deleting existing files to update only the app while keeping all host data safe.`
          ),
        });
      } else {
        setUpgradeZipFeedback({
          type: 'error',
          text: res.error || tr('خطا در آماده‌سازی پکیج ارتقای سایت', 'خطأ في إنشاء حزمة التحديث', 'Failed to prepare upgrade-only ZIP package'),
        });
      }
    } finally {
      setIsDownloadingUpgradeZip(false);
    }
  };

  const handleAutoConfigureMysqlOnHost = async () => {
    if (isSavingMysqlConfig) return;
    if (!mysqlDbName.trim() || !mysqlDbUser.trim()) {
      setMysqlSetupFeedback({
        type: 'error',
        text: tr('لطفاً نام دیتابیس (DB Name) و نام کاربری دیتابیس (DB User) را وارد کنید.', 'يرجى إدخال اسم قاعدة البيانات واسم المستخدم.', 'Please enter DB Name and DB User.'),
      });
      return;
    }
    setIsSavingMysqlConfig(true);
    setMysqlSetupFeedback(null);
    try {
      const res = await configureHostMysqlDatabase({
        dbHost: mysqlDbHost,
        dbPort: Number(mysqlDbPort) || 3306,
        dbName: mysqlDbName,
        dbUser: mysqlDbUser,
        dbPass: mysqlDbPass,
        superPasscode: migrationPasscode.trim() || undefined,
      });
      if (res.ok) {
        setMysqlSetupFeedback({
          type: 'success',
          text: tr(
            'اتصال به MySQL هاست برقرار و تنظیمات با موفقیت ذخیره شد! اکنون دکمه «انتقال خودکار اطلاعات فعلی» در کادر روبه‌رو را بزنید.',
            'تم الاتصال بـ MySQL وحفظ الإعدادات بنجاح! اضغط الآن على زر ترحيل البيانات.',
            'Connected to Host MySQL and saved configuration! Now click Migrate Current Data next to this box.'
          ),
        });
        await handleCheckMysqlStatus();
      } else {
        setMysqlSetupFeedback({
          type: 'error',
          text: res.error || tr('خطا در اتصال به MySQL هاست', 'خطأ في الاتصال بـ MySQL', 'Failed to connect to Host MySQL'),
        });
      }
    } finally {
      setIsSavingMysqlConfig(false);
    }
  };

  const handleMigrateToHostMysql = async () => {
    if (isMigratingMysql) return;
    setIsMigratingMysql(true);
    setMigrationStatus(null);
    try {
      const res = await migrateCurrentDataToHostMysql({
        members,
        clearExistingMembers: clearBeforeMigration,
        superPasscode: migrationPasscode.trim() || undefined,
      });
      if (res.ok) {
        setMigrationPasscode('');
        const c = res.counts || {};
        setMigrationStatus({
          type: 'success',
          text: tr(
            `انتقال با موفقیت انجام شد: ${toLocalizedDigits(c.members ?? 0)} عضو، ${toLocalizedDigits(c.proposals ?? 0)} پیشنهاد/تاریخچه، ${toLocalizedDigits(c.charityMembers ?? 0)} عضو صندوق، ${toLocalizedDigits(c.charityTransactions ?? 0)} تراکنش و ${toLocalizedDigits(c.charityLoans ?? 0)} وام روی دیتابیس MySQL هاست ذخیره شد.`,
            `تم الترحيل بنجاح: ${toLocalizedDigits(c.members ?? 0)} عضو، ${toLocalizedDigits(c.proposals ?? 0)} سجل، و${toLocalizedDigits(c.charityTransactions ?? 0)} معاملة على MySQL.`,
            `Migration completed: ${c.members ?? 0} members, ${c.proposals ?? 0} proposals, ${c.charityMembers ?? 0} fund members, ${c.charityTransactions ?? 0} transactions, and ${c.charityLoans ?? 0} loans imported to Host MySQL.`
          ),
        });
        await handleCheckMysqlStatus();
        if (onForceCloudSync) onForceCloudSync();
      } else {
        setMigrationStatus({
          type: 'error',
          text:
            res.error ||
            tr(
              'انتقال انجام نشد. لطفاً مطمئن شوید فایل api/db-config.php با ENABLED => true روی هاست ذخیره شده است.',
              'فشل الترحيل. يرجى التأكد من تهيئة ملف api/db-config.php على الخادم.',
              'Migration failed. Please ensure api/db-config.php is configured with ENABLED => true on your host.'
            ),
        });
      }
    } finally {
      setIsMigratingMysql(false);
    }
  };

  const toLocalizedDigits = (val: string | number | undefined | null): string =>
    formatLocalizedDigits(val, language);

  const oversizedAvatarStats = React.useMemo(() => {
    const entries = Object.values(members || {});
    let withAvatar = 0;
    let oversizedCount = 0;
    let totalKB = 0;
    for (const m of entries) {
      if (m?.avatar && m.avatar.startsWith('data:image/') && !m.avatar.startsWith('data:image/svg')) {
        withAvatar++;
        const kb = estimateDataUrlBytes(m.avatar) / 1024;
        totalKB += kb;
        if (kb > 60) oversizedCount++;
      }
    }
    return { withAvatar, oversizedCount, totalKB: Math.round(totalKB) };
  }, [members]);

  const handleOptimizeAllAvatars = async () => {
    if (!onBatchOptimizeMembers || isOptimizingAvatars) return;
    setIsOptimizingAvatars(true);
    setAvatarBatchResult(null);
    try {
      const candidates = Object.values(members || {}).filter(
        (m) => m?.avatar && m.avatar.startsWith('data:image/') && !m.avatar.startsWith('data:image/svg') && estimateDataUrlBytes(m.avatar) > 60 * 1024
      );
      if (candidates.length === 0) {
        setAvatarBatchResult(
          tr(
            'همه تصاویر پروفایل اعضا هم‌اکنون بهینه و کم‌حجم هستند.',
            'جميع صور الأعضاء محسّنة ومضغوطة بالفعل.',
            'All member portrait photos are already cleanly optimized.'
          )
        );
        return;
      }
      const updatedList: FamilyMember[] = [];
      let savedKB = 0;
      for (const m of candidates) {
        try {
          const res = await optimizeUploadedPortrait(m.avatar!, { maxDimension: 640, maxSizeKB: 55 });
          if (res.wasOptimized && res.optimizedBytes < res.originalBytes) {
            savedKB += Math.round((res.originalBytes - res.optimizedBytes) / 1024);
            updatedList.push({ ...m, avatar: res.dataUrl });
          }
        } catch {}
      }
      if (updatedList.length > 0) {
        await onBatchOptimizeMembers(updatedList);
        setAvatarBatchResult(
          tr(
            `${toLocalizedDigits(updatedList.length)} تصویر با موفقیت بهینه شد و حدود ${toLocalizedDigits(savedKB)} کیلوبایت از حجم بارگذاری شجره‌نامه کاهش یافت.`,
            `تم تحسين ${toLocalizedDigits(updatedList.length)} صورة بنجاح وتقليص حجم التحميل بنحو ${toLocalizedDigits(savedKB)} كيلوبايت.`,
            `Optimized ${updatedList.length} portraits cleanly, saving ~${savedKB} KB of tree payload.`
          )
        );
      } else {
        setAvatarBatchResult(
          tr(
            'تصاویر موجود هم‌اکنون در بهترین توازن کیفیت و حجم قرار دارند.',
            'الصور الحالية بالفعل في أفضل توازن بين الجودة والحجم.',
            'Existing portraits are already at optimal quality-to-size balance.'
          )
        );
      }
    } finally {
      setIsOptimizingAvatars(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5" id="sync-notifications-privacy-backup-grid">
      {/* 0. Cloud Sync & Proposal Queue Diagnostics */}
      <div className="lg:col-span-2">
        <ErrorBoundary fallbackTitle={tr('خطا در ماژول عیب‌یابی همگام‌سازی', 'خطأ في وحدة تشخيص المزامنة', 'Error in sync diagnostics module')}>
          <CloudSyncDiagnosticsPanel
            livePendingProposalsCount={pendingProposalsCount}
            liveHistoryProposalsCount={proposalsHistoryCount}
            isCloudSynced={isCloudSynced}
            isQuotaExceeded={isQuotaExceeded}
            onRefreshProposals={onRefreshProposals}
            onForceCloudSync={onForceCloudSync}
            onOpenProposalsTab={onOpenProposalsTab}
          />
        </ErrorBoundary>
      </div>
      {/* 1. Cloud Sync & Publishing Speed */}
      <div className="bg-white dark:bg-slate-900 border border-natural-border/80 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-natural-border dark:border-slate-800 pb-2.5">
          <h3 className="text-xs sm:text-sm font-black text-natural-dark dark:text-white flex items-center gap-2">
            <Cloud className="w-4 h-4 text-sky-600" />
            <span>{tr('همگام‌سازی ابری و سرعت انتشار', 'المزامنة السحابية وسرعة النشر', 'Cloud Sync & Publishing')}</span>
          </h3>
          <span
            className={`text-[10.5px] font-bold px-2.5 py-1 rounded-lg border ${
              isCloudSynced
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800'
            }`}
          >
            {isCloudSynced
              ? tr('همگام با ابر', 'متزامن مع السحابة', 'Synced')
              : isQuotaExceeded
              ? tr('حالت محلی (تکمیل سهمیه روزانه)', 'وضع محلي (اكتملت الحصة)', 'Local Mode (Quota Reached)')
              : tr('در حال همگام‌سازی...', 'جارٍ المزامنة...', 'Syncing...')}
          </span>
        </div>

        <div className="p-3 bg-natural-footer/30 dark:bg-slate-800/60 rounded-xl border border-natural-border/60 dark:border-slate-700 space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-natural-sub dark:text-slate-300 font-bold flex items-center gap-1.5">
              <Database className="w-3.5 h-3.5 text-primary" />
              <span>{tr('پایگاه داده آنلاین:', 'قاعدة البيانات المتصلة:', 'Online Database:')}</span>
            </span>
            <span
              className={`font-mono font-bold text-[11px] ${
                isMysqlActive || hostServerDiag?.storageEngine === 'mysql' || hostServerDiag?.storageEngine === 'sqlite'
                  ? 'text-emerald-700 dark:text-emerald-300'
                  : 'text-primary'
              }`}
            >
              {hostServerDiag?.storageEngine === 'sqlite'
                ? 'Host SQLite (Zero-Config Auto)'
                : isMysqlActive || hostServerDiag?.storageEngine === 'mysql'
                ? 'Host MySQL (Dedicated)'
                : 'Firestore Cloud'}
            </span>
          </div>
          <p className="text-[11px] text-natural-sub dark:text-slate-400 leading-relaxed">
            {isMysqlActive || hostServerDiag?.storageEngine === 'mysql' || hostServerDiag?.storageEngine === 'sqlite'
              ? tr(
                  'شجره‌نامه مستقیماً روی دیتابیس اختصاصی هاست خودتان فعال است و بدون هیچ محدودیت سهمیه روزانه ذخیره می‌شود.',
                  'تعمل الشجرة مباشرة على قاعدة بيانات استضافتك دون أي قيود حصة يومية.',
                  'Your family tree runs directly on your own Host database with zero daily quota limits.'
                )
              : tr(
                  'تمامی تغییرات، افزودن اعضا و ویرایش‌ها به‌صورت زنده با سرور ابری همگام‌سازی می‌شوند.',
                  'تُزامَن جميع التعديلات وإضافة الأعضاء تلقائياً وبشكل مباشر مع الخادم السحابي.',
                  'All changes, new members, and edits sync automatically with the cloud database.'
                )}
          </p>

          {(isMysqlActive || hostPinned || hostServerDiag?.storageEngine === 'mysql' || hostServerDiag?.storageEngine === 'sqlite') && (
            <div className="pt-2 mt-1 border-t border-natural-border/60 dark:border-slate-700 flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {tr(
                    'قفل انحصاری روی هاست: اطلاعات فقط از دیتابیس همین دامنه خوانده می‌شود (بدون بازگشت به Firestore یا داده پیش‌فرض)',
                    'قفل الاستضافة الحصري: تُقرأ البيانات فقط من قاعدة بيانات هذا الدومين',
                    'Strict Host Lock: Reads exclusively from this host DB (no Firestore / seed fallback)'
                  )}
                </span>
              </div>
              <button
                type="button"
                onClick={handleToggleHostPin}
                className={`px-2.5 py-1 rounded-lg text-[10.5px] font-black border cursor-pointer transition-all ${
                  hostPinned
                    ? 'bg-emerald-700 text-white border-emerald-700 hover:bg-emerald-800'
                    : 'bg-white dark:bg-slate-900 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700 hover:bg-emerald-50'
                }`}
                id="btn-toggle-host-origin-pin"
              >
                {hostPinned
                  ? tr('قفل هاست فعال است', 'القفل مفعّل', 'Host Locked')
                  : tr('تثبیت قفل این دامنه', 'تفعيل القفل', 'Pin Host Mode')}
              </button>
            </div>
          )}
        </div>

        {onForceCloudSync && (
          <button
            type="button"
            onClick={onForceCloudSync}
            className="w-full min-h-[44px] py-2 px-3 bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/40 dark:hover:bg-sky-950/70 text-sky-900 dark:text-sky-200 border border-sky-200/80 dark:border-sky-800 rounded-xl text-xs font-black flex items-center justify-center gap-2 transition-all active:scale-98 cursor-pointer"
            id="btn-force-cloud-sync"
          >
            <RefreshCw className="w-4 h-4 text-sky-700 dark:text-sky-300" />
            <span>{tr('بروزرسانی و همگام‌سازی دستی مجدد با ابر', 'تحديث وإعادة المزامنة اليدوية مع السحابة', 'Force Manual Cloud Refresh')}</span>
          </button>
        )}

        {/* Direct Live Publish Toggle */}
        <div className="p-3 bg-natural-footer/30 dark:bg-slate-800/60 rounded-xl border border-natural-border/60 dark:border-slate-700 flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-black text-natural-dark dark:text-slate-100 flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-amber-500" />
              <span>{tr('انتشار مستقیم ابری بدون معطلی', 'النشر السحابي المباشر', 'Direct Cloud Publish Without Delay')}</span>
            </div>
            <p className="text-[11px] text-natural-sub dark:text-slate-400 mt-0.5 leading-relaxed">
              {tr(
                'تغییرات مدیران بلافاصله برای همه بازدیدکنندگان منتشر می‌شود.',
                'تُحفظ تعديلات المديرين وتنشر فوراً للجميع.',
                'Admin changes are persisted to the cloud and shown publicly immediately.'
              )}
            </p>
          </div>
          {onToggleInstantSyncMode && (
            <button
              type="button"
              onClick={() => onToggleInstantSyncMode(!instantSyncMode)}
              className={`w-12 h-6.5 rounded-full transition-colors relative cursor-pointer shrink-0 ${
                instantSyncMode ? 'bg-amber-500' : 'bg-slate-300 dark:bg-slate-700'
              }`}
              id="toggle-instant-sync-mode"
            >
              <span
                className={`absolute top-0.5 w-5.5 h-5.5 bg-white rounded-full shadow-xs transition-all ${
                  isRtl ? (instantSyncMode ? 'right-6' : 'right-0.5') : instantSyncMode ? 'left-6' : 'left-0.5'
                }`}
              />
            </button>
          )}
        </div>

        {/* Auto-Compress & Optimize Existing Member Portraits */}
        {onBatchOptimizeMembers && (
          <div className="p-3 bg-emerald-50/60 dark:bg-emerald-950/25 rounded-xl border border-emerald-200/80 dark:border-emerald-800/60 space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="text-xs font-black text-emerald-950 dark:text-emerald-200 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                <span>{tr('بهینه‌سازی رزولوشن و حجم تصاویر اعضا', 'تحسين دقة وحجم صور الأعضاء', 'Portrait Compression & Speed Optimizer')}</span>
              </div>
              <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-md bg-white/80 dark:bg-slate-800 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 tabular-nums">
                {oversizedAvatarStats.oversizedCount > 0
                  ? `${toLocalizedDigits(oversizedAvatarStats.oversizedCount)} ${tr('تصویر حجیم', 'صورة كبيرة', 'large')}`
                  : tr('بهینه و سریع', 'محسّن وسريع', 'Optimal')}
              </span>
            </div>
            <p className="text-[11px] text-emerald-900/90 dark:text-emerald-300/85 leading-relaxed">
              {tr(
                `تصاویر جدید هنگام بارگذاری به‌صورت خودکار فشرده می‌شوند. در صورت وجود ${toLocalizedDigits(oversizedAvatarStats.oversizedCount)} تصویر حجیم قبلی (جمع تصاویر: ${toLocalizedDigits(oversizedAvatarStats.totalKB)} KB)، می‌توانید همه را بدون افت کیفیت بهینه کنید.`,
                `تُضغط الصور الجديدة تلقائياً عند الرفع. يمكنك أيضاً تحسين الصور الكبيرة السابقة دون فقدان الجودة.`,
                `New uploads auto-optimize automatically. Click below to optimize any oversized existing portraits without visible quality loss.`
              )}
            </p>
            <button
              type="button"
              disabled={isOptimizingAvatars}
              onClick={handleOptimizeAllAvatars}
              className="w-full min-h-[40px] py-1.5 px-3 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer"
              id="btn-batch-optimize-avatars"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isOptimizingAvatars ? 'animate-spin' : ''}`} />
              <span>
                {isOptimizingAvatars
                  ? tr('در حال فشرده‌سازی و بهینه‌سازی...', 'جارٍ الضغط والتحسين...', 'Optimizing portraits...')
                  : tr('بهینه‌سازی خودکار تصاویر موجود برای لود سریع‌تر', 'تحسين الصور الحالية لتسريع التحميل', 'Optimize Existing Portraits for Faster Load')}
              </span>
            </button>
            {avatarBatchResult && (
              <p className="text-[11px] font-bold text-emerald-900 dark:text-emerald-200 bg-white/80 dark:bg-slate-900/70 p-2 rounded-lg border border-emerald-200 dark:border-emerald-800">
                {avatarBatchResult}
              </p>
            )}
          </div>
        )}
      </div>

      {/* 2. Unified Notifications & Alerts (WhatsApp + Webhook + Telegram — Zero Duplicates) */}
      <div className="bg-white dark:bg-slate-900 border border-natural-border/80 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 shadow-sm">
        <div className="flex items-center justify-between gap-2 border-b border-natural-border dark:border-slate-800 pb-2.5">
          <h3 className="text-xs sm:text-sm font-black text-natural-dark dark:text-white flex items-center gap-2">
            <MessageCircle className="w-4 h-4 text-emerald-600" />
            <span>{tr('اعلان‌های فوری مدیر (واتساپ، وب‌هوک و تلگرام)', 'إشعارات المدير الفورية (واتساب، Webhook وتلغرام)', 'Admin Alerts (WhatsApp, Webhook & Telegram)')}</span>
          </h3>
        </div>

        {/* Single Admin WhatsApp Input */}
        <div className="space-y-1.5">
          <label className="text-xs font-black text-natural-dark dark:text-slate-100 block">
            {tr('شماره واتساپ مدیر برای دریافت پیشنهادات کاربران:', 'رقم واتساب المدير لتلقي مقترحات المستخدمين:', 'Admin WhatsApp Number:')}
          </label>
          <div className="flex items-center gap-2">
            <input
              type="tel"
              dir="ltr"
              placeholder="00989177144910"
              value={adminWhatsApp || '00989177144910'}
              onChange={(e) => onSetAdminWhatsApp && onSetAdminWhatsApp(e.target.value)}
              className="flex-1 min-h-[44px] px-3 py-2 bg-white dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 rounded-xl text-xs font-mono text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              id="input-admin-whatsapp"
            />
            <a
              href={`https://api.whatsapp.com/send?phone=${(adminWhatsApp || '989177144910').replace(/[^0-9]/g, '').replace(/^00/, '').replace(/^0/, '98')}&text=${encodeURIComponent(
                tr('سلام جناب مدیر، این یک پیام تست از تنظیمات شجره‌نامه خانوادگی است.', 'مرحباً، هذه رسالة اختبار من إعدادات شجرة العائلة.', 'Hello Admin, test message from Family Tree settings.')
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] px-3.5 py-2 text-xs font-black text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl shrink-0 flex items-center gap-1.5 shadow-2xs cursor-pointer transition-all"
              id="btn-test-admin-whatsapp"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>{tr('تست واتساپ', 'اختبار', 'Test')}</span>
            </a>
          </div>
        </div>

        {/* Webhook URL */}
        <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          <label className="text-xs font-black text-natural-dark dark:text-slate-100 block">
            {tr('آدرس وب‌هوک اعلان فوری (Webhook URL):', 'رابط Webhook للإشعار الفوري:', 'Instant Notification Webhook URL:')}
          </label>
          <div className="flex gap-2">
            <input
              type="url"
              dir="ltr"
              placeholder="https://your-webhook-service.com/api/notify"
              value={webhookNotificationUrl}
              onChange={(e) => onSetWebhookNotificationUrl && onSetWebhookNotificationUrl(e.target.value)}
              className="flex-1 min-h-[44px] px-3 py-2 border border-natural-border dark:border-slate-700 rounded-xl text-xs bg-white dark:bg-slate-800 text-natural-dark dark:text-slate-100 font-mono text-left focus:ring-2 focus:ring-primary focus:outline-none"
            />
            <button
              type="button"
              disabled={!webhookNotificationUrl || isTestingWebhook}
              onClick={async () => {
                setIsTestingWebhook(true);
                setTestWebhookStatus(null);
                try {
                  const adminToken = getStoredAdminToken();
                  const res = await fetch(resolveBackendApiUrl('/api/test-webhook'), {
                    method: 'POST',
                    headers: {
                      'Content-Type': 'application/json',
                      ...(adminToken ? { Authorization: `Bearer ${adminToken}` } : {}),
                    },
                    body: JSON.stringify({ webhookUrl: webhookNotificationUrl }),
                  });
                  const data = await res.json();
                  setTestWebhookStatus({
                    type: data.success ? 'success' : 'warn',
                    text:
                      getLocalizedText(data.message, language) ||
                      (data.success
                        ? tr('ارسال آزمایشی با موفقیت انجام شد!', 'تم الإرسال التجريبي بنجاح!', 'Test notification sent!')
                        : tr('خطا در ارسال اعلان آزمایشی', 'حدث خطأ أثناء الإرسال', 'Error sending test notification')),
                  });
                } catch (e: unknown) {
                  const msg = e instanceof Error ? e.message : '';
                  setTestWebhookStatus({
                    type: 'warn',
                    text: tr(`خطای اتصال: ${msg}`, `خطأ في الاتصال: ${msg}`, `Connection error: ${msg}`),
                  });
                } finally {
                  setIsTestingWebhook(false);
                }
              }}
              className="min-h-[44px] px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 flex items-center gap-1.5"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{isTestingWebhook ? tr('تست...', 'اختبار...', 'Testing...') : tr('تست وب‌هوک', 'اختبار', 'Test')}</span>
            </button>
          </div>
          {testWebhookStatus && (
            <p
              className={`text-xs font-bold p-2 rounded-lg border ${
                testWebhookStatus.type === 'success'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-amber-50 text-amber-900 border-amber-200'
              }`}
            >
              {testWebhookStatus.text}
            </p>
          )}
        </div>

        {/* Telegram Bot */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-natural-dark dark:text-slate-200 block">
              {tr('توکن ربات تلگرام (اختیاری):', 'رمز بوت تلغرام (اختياري):', 'Telegram Bot Token:')}
            </label>
            <input
              type="password"
              dir="ltr"
              placeholder="123456789:ABCdef..."
              value={telegramBotToken}
              onChange={(e) => onSetTelegramBotToken && onSetTelegramBotToken(e.target.value)}
              className="w-full min-h-[40px] px-3 py-1.5 border border-natural-border dark:border-slate-700 rounded-xl text-xs bg-white dark:bg-slate-800 text-natural-dark dark:text-slate-100 font-mono text-left"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-bold text-natural-dark dark:text-slate-200 block">
              {tr('شناسه عددی چت مدیر (Chat ID):', 'معرّف المحادثة (Chat ID):', 'Admin Chat ID:')}
            </label>
            <input
              type="text"
              dir="ltr"
              placeholder="12345678"
              value={telegramChatId}
              onChange={(e) => onSetTelegramChatId && onSetTelegramChatId(e.target.value)}
              className="w-full min-h-[40px] px-3 py-1.5 border border-natural-border dark:border-slate-700 rounded-xl text-xs bg-white dark:bg-slate-800 text-natural-dark dark:text-slate-100 font-mono text-left"
            />
          </div>
        </div>
      </div>

      {/* 3. Privacy Shield & Security */}
      <div className="bg-white dark:bg-slate-900 border border-natural-border/80 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 shadow-sm" id="card-privacy-shield">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-natural-border dark:border-slate-800 pb-2.5">
          <h3 className="text-xs sm:text-sm font-black text-natural-dark dark:text-white flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>{tr('امنیت و سپر حریم خصوصی (Privacy Shield)', 'الأمان ودرع الخصوصية', 'Security & Privacy Shield')}</span>
          </h3>
          <span
            className={`text-[10.5px] font-bold px-2.5 py-1 rounded-lg border ${
              privacyShieldEnabled
                ? 'bg-emerald-50 text-emerald-900 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                : 'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
            }`}
          >
            {privacyShieldEnabled ? tr('سپر فعال', 'درع مفعّل', 'Shield Active') : tr('نمایش عمومی تماس‌ها', 'جهات الاتصال ظاهرة', 'Public Contacts Visible')}
          </span>
        </div>

        <div className="p-3 bg-natural-footer/30 dark:bg-slate-800/60 rounded-xl border border-natural-border/60 dark:border-slate-700 flex items-center justify-between gap-3">
          <div>
            <h4 className="text-xs font-black text-natural-dark dark:text-slate-100 flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-emerald-600" />
              <span>{tr('پنهان‌سازی کامل شماره تماس، ایمیل و مدارک از عموم', 'إخفاء أرقام الهواتف والبريد والوثائق عن العامة', 'Hide Phone, Email & Documents from Public')}</span>
            </h4>
            <p className="text-[11px] text-natural-sub dark:text-slate-400 mt-1 leading-relaxed">
              {tr(
                'هنگام فعال بودن، اطلاعات تماس و مدارک هویتی اعضا فقط پس از ورود مدیر نمایش داده می‌شود.',
                'عند التفعيل، لا تظهر معلومات التواصل والوثائق إلا بعد تسجيل دخول المدير.',
                'When enabled, contacts and identity documents are visible only after admin sign-in.'
              )}
            </p>
          </div>
          {onTogglePrivacyShield && (
            <button
              type="button"
              onClick={() => onTogglePrivacyShield(!privacyShieldEnabled)}
              className={`w-12 h-6.5 rounded-full transition-colors relative cursor-pointer shrink-0 ${
                privacyShieldEnabled ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-700'
              }`}
              id="toggle-privacy-shield-mode"
            >
              <span
                className={`absolute top-0.5 w-5.5 h-5.5 bg-white rounded-full shadow-xs transition-all ${
                  isRtl ? (privacyShieldEnabled ? 'right-6' : 'right-0.5') : privacyShieldEnabled ? 'left-6' : 'left-0.5'
                }`}
              />
            </button>
          )}
        </div>

        <div className="p-3 bg-emerald-50/50 dark:bg-emerald-950/30 rounded-xl border border-emerald-200/70 dark:border-emerald-800/60 space-y-1">
          <div className="text-xs font-black text-emerald-950 dark:text-emerald-200 flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
            <span>{tr('ثبت تمام تغییرات در تاریخچه (Audit Log)', 'تسجيل كافة التغييرات في السجل', 'Audit Log Integrity')}</span>
          </div>
          <p className="text-[11px] text-emerald-900 dark:text-emerald-300/90 leading-relaxed">
            {tr(
              'تمامی عملیات ثبت، ویرایش و حذف با شناسه نقش و زمان دقیق در بخش «تاریخچه تغییرات» قابل پیگیری است.',
              'يتم توثيق جميع عمليات الإضافة والتعديل والحذف بالتاريخ والدور في سجل التغييرات.',
              'All edits and deletions are logged with role and timestamp in the Audit Log tab.'
            )}
          </p>
        </div>
      </div>

      {/* 4. Backup & Restore Center */}
      <div className="bg-white dark:bg-slate-900 border border-natural-border/80 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3 shadow-sm">
        <div className="flex items-center justify-between border-b border-natural-border dark:border-slate-800 pb-2.5">
          <h3 className="text-xs sm:text-sm font-black text-natural-dark dark:text-white">
            {tr('مرکز پشتیبان‌گیری و بازیابی اطلاعات', 'مركز النسخ الاحتياطي واستعادة البيانات', 'Backup & Restore Center')}
          </h3>
          <span className="text-[10.5px] bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-bold px-2 py-0.5 rounded-lg border border-emerald-200 dark:border-emerald-800">
            GEDCOM / JSON / Excel
          </span>
        </div>

        <ErrorBoundary fallbackTitle={tr('خطا در ماژول پشتیبان‌گیری', 'خطأ في وحدة النسخ الاحتياطي', 'Error in backup module')}>
          <BackupManager
            members={members}
            onImport={onImportMembers || (() => {})}
            onReset={onReset}
            onClearAll={onClearAll}
            onDeleteDemoMembers={onDeleteDemoMembers}
          />
        </ErrorBoundary>
      </div>

      {/* 5. Version Control & Cache Buster */}
      <div className="bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs text-xs">
        <div className="flex items-center justify-between border-b border-amber-200 dark:border-amber-800 pb-2">
          <h4 className="font-black text-amber-950 dark:text-amber-200 flex items-center gap-1.5">
            <RefreshCw className="w-4 h-4 text-amber-700 shrink-0" />
            <span>{tr('کنترل نسخه و پاکسازی کش مرورگر', 'التحكم بالإصدار ومسح ذاكرة التخزين المؤقت', 'Version Control & Browser Cache')}</span>
          </h4>
          <span className="px-2 py-0.5 bg-amber-200/80 dark:bg-amber-900 rounded-md font-mono font-black text-amber-950 dark:text-amber-100 tabular-nums">
            v{toLocalizedDigits(APP_VERSION)}
          </span>
        </div>
        <p className="text-[11px] text-amber-900 dark:text-amber-200/90 leading-relaxed">
          {tr(
            'در صورت نمایش داده‌های قدیمی در مرورگر، کش برنامه و سرویس‌ورکر را پاکسازی و نسخه جدید را بارگذاری کنید.',
            'في حال ظهور بيانات قديمة في المتصفح، قم بمسح ذاكرة التخزين المؤقت وإعادة تحميل أحدث إصدار.',
            'Clear browser cache and service worker storage if older cached data appears.'
          )}
        </p>
        {!confirmClearCache ? (
          <button
            type="button"
            onClick={() => setConfirmClearCache(true)}
            className="w-full min-h-[44px] py-2 px-3 bg-amber-700 hover:bg-amber-800 text-white rounded-xl font-black text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
          >
            <RefreshCw className="w-4 h-4 text-amber-200" />
            <span>{tr(`پاکسازی کش و بروزرسانی نسخه v${toLocalizedDigits(APP_VERSION)}`, `مسح الذاكرة وتحديث الإصدار v${toLocalizedDigits(APP_VERSION)}`, `Clear Cache & Reload v${APP_VERSION}`)}</span>
          </button>
        ) : (
          <div className="p-3 bg-amber-100/90 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 rounded-xl space-y-2">
            <p className="text-[11px] font-bold text-amber-950 dark:text-amber-200">
              {tr('آیا از پاکسازی کش و بارگذاری مجدد اطمینان دارید؟', 'هل أنت متأكد من مسح الذاكرة وإعادة التحميل؟', 'Clear browser cache and reload?')}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setConfirmClearCache(false);
                  clearPWAAndCache();
                }}
                className="flex-1 min-h-[38px] py-1.5 px-3 bg-amber-800 hover:bg-amber-900 text-white rounded-lg font-black text-xs cursor-pointer"
              >
                {tr('تأیید و پاکسازی', 'تأكيد ومسح', 'Confirm & Clear')}
              </button>
              <button
                type="button"
                onClick={() => setConfirmClearCache(false)}
                className="min-h-[38px] px-3 py-1.5 bg-white dark:bg-slate-800 text-amber-950 dark:text-amber-200 border border-amber-300 dark:border-amber-700 rounded-lg font-bold text-xs cursor-pointer"
              >
                {tr('انصراف', 'إلغاء', 'Cancel')}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 6. Host Persistence Card */}
      <div className="bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-800 rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs text-xs">
        <h4 className="font-black text-emerald-950 dark:text-emerald-200 flex items-center gap-1.5 border-b border-emerald-200 dark:border-emerald-800 pb-2">
          <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
          <span>{tr('تثبیت اطلاعات روی هاست (initial_data.json)', 'تثبيت البيانات على الخادم (initial_data.json)', 'Persist Seed Data (initial_data.json)')}</span>
        </h4>
        <p className="text-[11px] text-emerald-900 dark:text-emerald-200/90 leading-relaxed">
          {tr(
            'فایل خام شجره‌نامه را برای قرار دادن روی سرور دریافت کنید تا در هر دستگاهی در اولین ورود بارگذاری شود.',
            'قم بتنزيل ملف البيانات الأولية لضمان بقاء الشجرة متاحة على الخادم.',
            'Download the full members snapshot for static server hosting.'
          )}
        </p>
        <button
          type="button"
          onClick={() => {
            const dataStr = JSON.stringify(members, null, 2);
            const blob = new Blob([dataStr], { type: 'application/json;charset=utf-8;' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.setAttribute('href', url);
            link.setAttribute('download', 'initial_data.json');
            link.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
          }}
          className="w-full min-h-[44px] py-2 px-3 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-black text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
        >
          <Download className="w-4 h-4 text-amber-300" />
          <span>{tr('دانلود فایل initial_data.json', 'تنزيل ملف initial_data.json', 'Download initial_data.json')}</span>
        </button>
      </div>

      {/* 7. Dedicated Host MySQL Setup & One-Click Migration Card */}
      <div
        className="lg:col-span-2 bg-white dark:bg-slate-900 border border-emerald-300/80 dark:border-emerald-800 rounded-2xl p-4 sm:p-5 space-y-4 shadow-sm text-xs"
        id="card-host-mysql-migration"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-natural-border dark:border-slate-800 pb-3">
          <div className="space-y-0.5">
            <h3 className="text-xs sm:text-sm font-black text-natural-dark dark:text-white flex items-center gap-2">
              <HardDriveUpload className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                {tr(
                  'پایگاه داده اختصاصی MySQL هاست (حذف کامل سهمیه روزانه Firestore)',
                  'قاعدة بيانات MySQL الخاصة على الاستضافة (إلغاء قيود حصة Firestore)',
                  'Dedicated Host MySQL Database (Zero Firestore Quota Limits)'
                )}
              </span>
            </h3>
            <p className="text-[11px] text-natural-sub dark:text-slate-400">
              {tr(
                'با فعال‌سازی فایل api/db-config.php روی هاست سی‌پنل/دایرکت‌ادمین، کل سایت بدون نیاز به گوگل/فایربیس مستقیم روی MySQL خودتان اجرا می‌شود.',
                'بتفعيل ملف api/db-config.php على استضافتك، يعمل الموقع بالكامل مباشرة على MySQL الخاص بك.',
                'Configure api/db-config.php on your cPanel/DirectAdmin host so all data & auth run 100% on your own MySQL database.'
              )}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`text-[10.5px] font-black px-2.5 py-1 rounded-lg border inline-flex items-center gap-1.5 ${
                isMysqlActive || hostServerDiag?.storageEngine === 'mysql' || hostServerDiag?.storageEngine === 'sqlite'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                  : hostServerDiag?.storageEngine === 'mysql_error'
                  ? 'bg-rose-50 text-rose-800 border-rose-300 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800'
                  : 'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
              }`}
            >
              {hostServerDiag?.storageEngine === 'mysql' ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{tr('MySQL هاست متصل و فعال', 'MySQL متصل ومفعّل', 'Host MySQL Connected')}</span>
                </>
              ) : isMysqlActive || hostServerDiag?.storageEngine === 'sqlite' ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{tr('دیتابیس داخلی هاست فعال (SQLite خودکار)', 'قاعدة بيانات الاستضافة مفعّلة (SQLite)', 'Host DB Active (Auto SQLite)')}</span>
                </>
              ) : hostServerDiag?.storageEngine === 'mysql_error' ? (
                <>
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>{tr('خطا در اتصال MySQL', 'خطأ اتصال MySQL', 'MySQL Connection Error')}</span>
                </>
              ) : (
                <span>{tr('هنوز روی این سرور فعال نشده', 'غير مفعّل بعد على هذا الخادم', 'Awaiting Host Config')}</span>
              )}
            </span>

            <button
              type="button"
              onClick={() => void handleCheckMysqlStatus()}
              disabled={isCheckingMysql}
              className="min-h-[34px] px-2.5 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isCheckingMysql ? 'animate-spin' : ''}`} />
              <span>{tr('بررسی وضعیت', 'فحص الحالة', 'Check Status')}</span>
            </button>
          </div>
        </div>

        {hostServerDiag?.storageEngine === 'mysql_error' && hostServerDiag?.mysqlError && (
          <div className="p-3 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/30 text-rose-900 dark:text-rose-200 text-[11px] flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <div className="font-black">{tr('پیام خطای اتصال دیتابیس هاست:', 'رسالة خطأ اتصال قاعدة البيانات:', 'Host DB Connection Error:')}</div>
              <div className="font-mono break-all">{hostServerDiag.mysqlError}</div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Interactive Visual Setup & 1-Click Host ZIP Downloader */}
          <div className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/50 border border-natural-border/70 dark:border-slate-700 space-y-3">
            <div className="font-black text-natural-dark dark:text-slate-100">
              {tr('۱. آماده‌سازی بدون ویرایش کد (پکیج آماده آپلود یا اتصال مستقیم):', '١. التجهيز التلقائي دون تعديل أي ملفات:', '1. Zero-Code Host Setup (Ready ZIP or Auto-Connect):')}
            </div>
            <p className="text-[11px] text-natural-sub dark:text-slate-300 leading-relaxed">
              {tr(
                'فقط نام دیتابیس، نام کاربری و رمز دیتابیس ساخته‌شده در سی‌پنل/دایرکت‌ادمین را وارد کنید و دکمه «دانلود فایل ZIP آماده آپلود» را بزنید تا کل سایت با تنظیمات آماده در یک فایل دانلود شود (فقط کافی است در public_html هاست Extract کنید):',
                'أدخل اسم قاعدة البيانات والمستخدم وكلمة المرور واضغط تنزيل الحزمة الجاهزة للرفع مباشرة إلى public_html وفك الضغط:',
                'Enter your cPanel/DirectAdmin MySQL database name, username, and password, then click Download Ready-to-Upload ZIP (just extract into public_html):'
              )}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                dir="ltr"
                value={mysqlDbName}
                onChange={(e) => setMysqlDbName(e.target.value)}
                placeholder={tr('نام دیتابیس (مثال: cp123_shajareh)', 'اسم قاعدة البيانات', 'DB Name (e.g. cp123_shajareh)')}
                className="w-full min-h-[38px] px-3 py-1.5 bg-white dark:bg-slate-800 border border-natural-border dark:border-slate-600 rounded-xl text-[11px] font-mono text-left text-natural-dark dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
                id="input-mysql-db-name"
              />
              <input
                type="text"
                dir="ltr"
                value={mysqlDbUser}
                onChange={(e) => setMysqlDbUser(e.target.value)}
                placeholder={tr('نام کاربری دیتابیس (DB User)', 'مستخدم قاعدة البيانات', 'DB User')}
                className="w-full min-h-[38px] px-3 py-1.5 bg-white dark:bg-slate-800 border border-natural-border dark:border-slate-600 rounded-xl text-[11px] font-mono text-left text-natural-dark dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
                id="input-mysql-db-user"
              />
              <input
                type="password"
                dir="ltr"
                value={mysqlDbPass}
                onChange={(e) => setMysqlDbPass(e.target.value)}
                placeholder={tr('رمز عبور دیتابیس (DB Password)', 'كلمة مرور قاعدة البيانات', 'DB Password')}
                className="w-full min-h-[38px] px-3 py-1.5 bg-white dark:bg-slate-800 border border-natural-border dark:border-slate-600 rounded-xl text-[11px] font-mono text-left text-natural-dark dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
                id="input-mysql-db-pass"
              />
              <div className="flex gap-1.5">
                <input
                  type="text"
                  dir="ltr"
                  value={mysqlDbHost}
                  onChange={(e) => setMysqlDbHost(e.target.value)}
                  placeholder="localhost"
                  className="flex-1 min-w-0 min-h-[38px] px-2.5 py-1.5 bg-white dark:bg-slate-800 border border-natural-border dark:border-slate-600 rounded-xl text-[11px] font-mono text-left text-natural-dark dark:text-slate-100"
                  title="DB Host (usually localhost)"
                />
                <input
                  type="text"
                  dir="ltr"
                  value={mysqlDbPort}
                  onChange={(e) => setMysqlDbPort(e.target.value.replace(/[^0-9]/g, ''))}
                  placeholder="3306"
                  className="w-16 min-h-[38px] px-2 py-1.5 bg-white dark:bg-slate-800 border border-natural-border dark:border-slate-600 rounded-xl text-[11px] font-mono text-center text-natural-dark dark:text-slate-100"
                  title="Port (usually 3306)"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                onClick={() => void handleDownloadHostZip()}
                disabled={isDownloadingHostZip}
                className="flex-1 min-h-[40px] py-2 px-3 bg-sky-700 hover:bg-sky-800 disabled:opacity-60 text-white rounded-xl font-black text-[11.5px] flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                id="btn-download-host-ready-zip"
              >
                <Download className={`w-4 h-4 ${isDownloadingHostZip ? 'animate-bounce' : ''}`} />
                <span>
                  {isDownloadingHostZip
                    ? tr('در حال ساخت فایل ZIP...', 'جارٍ تجهيز الملف...', 'Building ZIP...')
                    : tr('دانلود فایل ZIP آماده آپلود روی هاست', 'تنزيل حزمة ZIP الجاهزة للرفع', 'Download Ready-to-Upload Host ZIP')}
                </span>
              </button>

              <button
                type="button"
                onClick={() => void handleAutoConfigureMysqlOnHost()}
                disabled={isSavingMysqlConfig}
                className="flex-1 min-h-[40px] py-2 px-3 bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 disabled:opacity-60 text-white rounded-xl font-black text-[11.5px] flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                id="btn-auto-save-mysql-on-host"
              >
                <Database className={`w-4 h-4 ${isSavingMysqlConfig ? 'animate-pulse' : ''}`} />
                <span>
                  {isSavingMysqlConfig
                    ? tr('در حال تست و اتصال...', 'جارٍ الاختبار والاتصال...', 'Connecting...')
                    : tr('اتصال خودکار روی همین هاست', 'اتصال تلقائي على هذا الخادم', 'Auto-Connect on Current Host')}
                </span>
              </button>
            </div>

            {mysqlSetupFeedback && (
              <div
                className={`p-2.5 rounded-xl border text-[11px] font-bold leading-relaxed ${
                  mysqlSetupFeedback.type === 'success'
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 text-emerald-900 dark:text-emerald-200'
                    : 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 text-rose-800 dark:text-rose-200'
                }`}
              >
                {mysqlSetupFeedback.text}
              </div>
            )}
          </div>

          {/* One-Click Migration Action Box */}
          <div className="p-3.5 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/25 border border-emerald-200/80 dark:border-emerald-800/70 space-y-3">
            <div className="font-black text-emerald-950 dark:text-emerald-200 flex items-center justify-between gap-2">
              <span>{tr('انتقال داده‌های فعلی به MySQL هاست', 'ترحيل البيانات الحالية إلى MySQL', 'Migrate Active Data to Host MySQL')}</span>
              <span className="font-mono text-[10.5px] bg-white/80 dark:bg-slate-800 px-2 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-700 tabular-nums">
                {toLocalizedDigits(Object.keys(members || {}).length)} {tr('عضو آماده انتقال', 'عضو جاهز', 'members ready')}
              </span>
            </div>

            <div className="space-y-2">
              <input
                type="password"
                dir="ltr"
                value={migrationPasscode}
                onChange={(e) => setMigrationPasscode(e.target.value)}
                placeholder={tr('رمز مدیر ارشد (اختیاری در صورت نیاز به احراز مجدد)', 'رمز المدير الأعلى (اختياري)', 'Super Admin passcode (optional if session active)')}
                className="w-full min-h-[38px] px-3 py-1.5 bg-white dark:bg-slate-800 border border-emerald-300/80 dark:border-emerald-700 rounded-xl text-[11px] font-mono text-left text-natural-dark dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                id="input-mysql-migration-passcode"
              />
              <label className="flex items-center gap-2 text-[11px] text-emerald-950 dark:text-emerald-200 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={clearBeforeMigration}
                  onChange={(e) => setClearBeforeMigration(e.target.checked)}
                  className="rounded border-emerald-400 text-emerald-700 focus:ring-emerald-500"
                />
                <span>
                  {tr(
                    'پاکسازی اعضای قبلی جدول MySQL پیش از انتقال (جایگزینی کامل)',
                    'مسح الأعضاء السابقين في MySQL قبل الاستيراد',
                    'Clear existing MySQL members before import (full replace)'
                  )}
                </span>
              </label>
            </div>

            <button
              type="button"
              onClick={() => void handleMigrateToHostMysql()}
              disabled={isMigratingMysql}
              className="w-full min-h-[42px] py-2 px-3 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white rounded-xl font-black text-xs flex items-center justify-center gap-2 transition-all cursor-pointer"
              id="btn-migrate-to-host-mysql"
            >
              <HardDriveUpload className={`w-4 h-4 ${isMigratingMysql ? 'animate-pulse' : ''}`} />
              <span>
                {isMigratingMysql
                  ? tr('در حال انتقال اطلاعات به MySQL هاست...', 'جارٍ نقل البيانات إلى MySQL...', 'Migrating Data to Host MySQL...')
                  : tr('انتقال خودکار اطلاعات فعلی به دیتابیس MySQL هاست', 'نقل البيانات الحالية إلى MySQL الاستضافة', 'Migrate Current Data to Host MySQL')}
              </span>
            </button>

            {migrationStatus && (
              <div
                className={`p-2.5 rounded-xl border text-[11px] font-bold leading-relaxed ${
                  migrationStatus.type === 'success'
                    ? 'bg-white/90 dark:bg-slate-900/80 border-emerald-300 text-emerald-900 dark:text-emerald-200'
                    : 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 text-rose-800 dark:text-rose-200'
                }`}
              >
                {migrationStatus.text}
              </div>
            )}
          </div>
        </div>

        {/* Safe Site Upgrade Box (Update Code Only Without Touching Host Data) */}
        <div
          id="safe-host-upgrade-card"
          className="p-3.5 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-300/80 dark:border-amber-800/70 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-black text-amber-950 dark:text-amber-200 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
              <span>
                {tr(
                  '۲. ارتقا و آپدیت امن سایت (بدون از دست رفتن اطلاعات هاست)',
                  '٢. التحديث الآمن للموقع (دون حذف بيانات الاستضافة)',
                  '2. Safe App Upgrade (Update Code Only, Preserve All Host Data)'
                )}
              </span>
            </div>
            <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-md bg-white/80 dark:bg-slate-800 border border-amber-200 dark:border-amber-700 text-amber-900 dark:text-amber-300">
              {tr('مخصوص آپدیت‌های بعدی', 'للتحديثات المستقبلية', 'For Future Updates')}
            </span>
          </div>

          <p className="text-[11px] text-amber-950/90 dark:text-amber-100/85 leading-relaxed">
            {tr(
              'در زمان ارتقای سایت، تمام اعضا، تصاویر، صندوق قرض‌الحسنه و تنظیمات داخل دیتابیس MySQL هاست (phpMyAdmin) نگهداری می‌شوند و جدا از فایل‌های سایت هستند. برای اینکه هیچ اطلاعات و اتصالی از بین نرود، هنگام آپدیت هرگز کل پوشه public_html را پاک نکنید و موارد زیر را روی هاست نگه دارید:',
              'عند تحديث الموقع، تبقى جميع البيانات داخل قاعدة بيانات MySQL منفصلة تماماً عن ملفات الموقع. لا تقم أبداً بحذف مجلد public_html بالكامل وحافظ على الملفات التالية:',
              'Your records, photos, and settings live inside Host MySQL (separate from files). Never wipe public_html when upgrading; preserve the protected items below:'
            )}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-[11px]">
            <div className="p-2 rounded-lg bg-white/85 dark:bg-slate-900/70 border border-amber-200/80 dark:border-amber-800/50 space-y-0.5">
              <div className="font-mono font-black text-rose-700 dark:text-rose-300" dir="ltr">api/db-config.php و api/host-storage/</div>
              <div className="text-[10.5px] text-natural-sub dark:text-slate-300">
                {tr('دیتابیس داخلی هاست (SQLite) و تنظیمات اتصال MySQL', 'قاعدة البيانات المحلية وإعدادات اتصال MySQL', 'Host SQLite DB & MySQL config')}
              </div>
            </div>
            <div className="p-2 rounded-lg bg-white/85 dark:bg-slate-900/70 border border-amber-200/80 dark:border-amber-800/50 space-y-0.5">
              <div className="font-mono font-black text-rose-700 dark:text-rose-300" dir="ltr">uploads/</div>
              <div className="text-[10.5px] text-natural-sub dark:text-slate-300">
                {tr('ویدیوها و فایل‌های آپلودشده کاربران (uploads/videos)', 'ملفات الفيديو والمرفقات المرفوعة', 'Uploaded videos & user media')}
              </div>
            </div>
            <div className="p-2 rounded-lg bg-white/85 dark:bg-slate-900/70 border border-amber-200/80 dark:border-amber-800/50 space-y-0.5">
              <div className="font-black text-emerald-700 dark:text-emerald-300">
                {tr('دیتابیس MySQL (phpMyAdmin)', 'قاعدة بيانات MySQL', 'MySQL Database')}
              </div>
              <div className="text-[10.5px] text-natural-sub dark:text-slate-300">
                {tr('محل ذخیره دائمی شجره‌نامه (دست‌نخورده می‌ماند)', 'حفظ دائم للشجرة (لا يتأثر بتحديث الملفات)', 'All family records stay intact')}
              </div>
            </div>
            <div className="p-2 rounded-lg bg-white/85 dark:bg-slate-900/70 border border-amber-200/80 dark:border-amber-800/50 space-y-0.5">
              <div className="font-mono font-black text-amber-800 dark:text-amber-300" dir="ltr">initial_data.json / sitemap.xml</div>
              <div className="text-[10.5px] text-natural-sub dark:text-slate-300">
                {tr('در پکیج آپدیت حذف شده‌اند تا داده یا سئو تغییر نکند', 'مستثناة من التحديث لحماية البيانات و SEO', 'Excluded from upgrade ZIP')}
              </div>
            </div>
          </div>

          <div className="p-2.5 rounded-xl bg-white/90 dark:bg-slate-900/75 border border-amber-300/70 dark:border-amber-800/60 text-[11px] text-amber-950 dark:text-amber-200 space-y-1">
            <div className="font-black">
              {tr(
                'ساخت خودکار پکیج آپدیت هنگام بیلد در کامپیوتر (npm install && npm run build):',
                'البناء التلقائي لحزمة التحديث عبر (npm install && npm run build):',
                'Automatic Local Build Upgrade Package (npm install && npm run build):'
              )}
            </div>
            <p className="leading-relaxed">
              {tr(
                `با اجرای npm run build روی سیستم خودتان، علاوه بر پوشه dist، یک فایل آماده آپدیت به نام dist-update/shajareh-site-upgrade-only-${APP_VERSION}.zip نیز به‌صورت خودکار ساخته می‌شود که فاقد initial_data.json، api/db-config.php، api/host-storage، فایل‌های دیتابیس SQLite و uploads است. ⚠️ مهم: هرگز پوشه dist را مستقیم روی هاست آپلود نکنید؛ فقط همین فایل shajareh-site-upgrade-only-${APP_VERSION}.zip را در public_html Extract کنید تا تمام اعضا، عکس‌ها و تنظیمات قبلی کاملاً حفظ شوند.`,
                `عند تشغيل npm run build يتم إنشاء حزمة التحديث dist-update/shajareh-site-upgrade-only-${APP_VERSION}.zip تلقائياً خالية من ملفات البيانات وقواعد البيانات والإعدادات. هام: لا ترفع مجلد dist مباشرة؛ ارفع فقط ملف shajareh-site-upgrade-only-${APP_VERSION}.zip وفك ضغطه في public_html.`,
                `Running npm run build automatically outputs dist-update/shajareh-site-upgrade-only-${APP_VERSION}.zip with all host data, SQLite DBs, uploads, and configs excluded. Important: never upload dist/ directly—only extract shajareh-site-upgrade-only-${APP_VERSION}.zip into public_html.`
              )}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 pt-0.5">
            <button
              type="button"
              onClick={() => void handleDownloadUpgradeOnlyZip()}
              disabled={isDownloadingUpgradeZip}
              className="min-h-[40px] py-2 px-4 bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white rounded-xl font-black text-[11.5px] flex items-center justify-center gap-2 transition-all cursor-pointer shrink-0 shadow-xs"
              id="btn-download-site-upgrade-zip"
            >
              <Download className={`w-4 h-4 ${isDownloadingUpgradeZip ? 'animate-bounce' : ''}`} />
              <span>
                {isDownloadingUpgradeZip
                  ? tr('در حال ساخت پکیج ارتقا...', 'جارٍ تجهيز حزمة التحديث...', 'Building Upgrade ZIP...')
                  : tr('دانلود پکیج ارتقای سایت (فقط آپدیت برنامه — بدون حذف اطلاعات)', 'تنزيل حزمة ترقية الموقع فقط (بدون مساس بالبيانات)', 'Download Upgrade-Only ZIP (App Files Only)')}
              </span>
            </button>
            <span className="text-[10.5px] text-natural-sub dark:text-slate-300 leading-relaxed">
              {tr(
                'فقط فایل‌های جدید سایت را شامل می‌شود؛ فایل ZIP را داخل public_html آپلود و Extract (جایگزینی) کنید تا سایت فوراً ارتقا یابد.',
                'يحتوي فقط على ملفات التطبيق الجديدة؛ ارفعه وفك الضغط داخل public_html للترقية الفورية.',
                'Contains app files only; upload and Extract into public_html to upgrade safely.'
              )}
            </span>
          </div>

          {upgradeZipFeedback && (
            <div
              className={`p-2.5 rounded-xl border text-[11px] font-bold leading-relaxed ${
                upgradeZipFeedback.type === 'success'
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 text-emerald-900 dark:text-emerald-200'
                  : 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 text-rose-800 dark:text-rose-200'
              }`}
            >
              {upgradeZipFeedback.text}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
