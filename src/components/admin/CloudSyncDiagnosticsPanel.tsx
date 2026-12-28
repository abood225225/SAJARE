/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Cloud,
  Copy,
  Database,
  HardDrive,
  RefreshCw,
  RotateCcw,
  Send,
  Server,
  Trash2,
  Wifi,
  WifiOff,
  XCircle,
} from 'lucide-react';
import {
  ClientSyncDiagnosticsSnapshot,
  ServerCloudDiagnosticsPayload,
  QueuedSyncOperation,
  getClientSyncDiagnostics,
  fetchServerCloudDiagnostics,
  subscribeSyncQueue,
  forceProcessSyncQueue,
  retryFailedSyncOps,
  removeQueuedOperation,
  clearSyncQueue,
  refreshProposalsNow,
} from '../../firebase';
import { useLanguage } from '../../utils/i18n';
import { formatLocalizedDigits } from '../../utils/nameTransliteration';

interface CloudSyncDiagnosticsPanelProps {
  livePendingProposalsCount?: number;
  liveHistoryProposalsCount?: number;
  isCloudSynced?: boolean;
  isQuotaExceeded?: boolean;
  onRefreshProposals?: () => Promise<void> | void;
  onForceCloudSync?: () => void;
  onOpenProposalsTab?: () => void;
  compactHeader?: boolean;
}

export default function CloudSyncDiagnosticsPanel({
  livePendingProposalsCount = 0,
  liveHistoryProposalsCount = 0,
  isCloudSynced = false,
  isQuotaExceeded = false,
  onRefreshProposals,
  onForceCloudSync,
  onOpenProposalsTab,
  compactHeader = false,
}: CloudSyncDiagnosticsPanelProps) {
  const { language, tr } = useLanguage();
  const toDigits = useCallback(
    (val: string | number | undefined | null) => formatLocalizedDigits(val, language),
    [language]
  );

  const [clientDiag, setClientDiag] = useState<ClientSyncDiagnosticsSnapshot | null>(null);
  const [serverDiag, setServerDiag] = useState<ServerCloudDiagnosticsPayload | null>(null);
  const [serverFetchError, setServerFetchError] = useState<string | null>(null);
  const [isLoadingPassive, setIsLoadingPassive] = useState(false);
  const [isProbingLive, setIsProbingLive] = useState(false);
  const [isFlushingQueue, setIsFlushingQueue] = useState(false);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);
  const [confirmClearQueue, setConfirmClearQueue] = useState(false);
  const [copiedReport, setCopiedReport] = useState(false);

  const loadPassiveDiagnostics = useCallback(async () => {
    setIsLoadingPassive(true);
    setServerFetchError(null);
    try {
      const [cDiag, sDiag] = await Promise.all([
        getClientSyncDiagnostics(),
        fetchServerCloudDiagnostics({ probe: false }),
      ]);
      setClientDiag(cDiag);
      if (sDiag) {
        setServerDiag(sDiag);
      } else {
        setServerFetchError(
          tr(
            'سرور واسط (Node/PHP) در دسترس نبود یا پاسخ نداد.',
            'الخادم الوسيط (Node/PHP) غير متاح حالياً.',
            'Server relay endpoint unreachable.'
          )
        );
      }
      setLastCheckedAt(new Date().toISOString());
    } catch (e: any) {
      setServerFetchError(e?.message || 'Error');
    } finally {
      setIsLoadingPassive(false);
    }
  }, [tr]);

  useEffect(() => {
    void loadPassiveDiagnostics();
    const unsubQueue = subscribeSyncQueue(() => {
      void getClientSyncDiagnostics().then(setClientDiag).catch(() => {});
    });
    const timer = setInterval(() => {
      void getClientSyncDiagnostics().then(setClientDiag).catch(() => {});
    }, 10000);
    return () => {
      unsubQueue();
      clearInterval(timer);
    };
  }, [loadPassiveDiagnostics]);

  const handleRunLiveProbe = async () => {
    setIsProbingLive(true);
    setServerFetchError(null);
    try {
      const sDiag = await fetchServerCloudDiagnostics({ probe: true, probeWrite: true });
      if (sDiag) {
        setServerDiag(sDiag);
      } else {
        setServerFetchError(
          tr(
            'ارتباط با سرور برای اجرای تست زنده برقرار نشد.',
            'تعذر الاتصال بالخادم لتنفيذ الاختبار الحي.',
            'Could not reach server for live probe.'
          )
        );
      }
      await refreshProposalsNow(true, true).catch(() => {});
      if (onRefreshProposals) {
        await Promise.resolve(onRefreshProposals()).catch(() => {});
      }
      const cDiag = await getClientSyncDiagnostics();
      setClientDiag(cDiag);
      setLastCheckedAt(new Date().toISOString());
    } finally {
      setIsProbingLive(false);
    }
  };

  const handleFlushQueue = async () => {
    setIsFlushingQueue(true);
    try {
      await forceProcessSyncQueue();
      if (onForceCloudSync) {
        onForceCloudSync();
      }
      if (onRefreshProposals) {
        await Promise.resolve(onRefreshProposals()).catch(() => {});
      }
      await loadPassiveDiagnostics();
    } finally {
      setIsFlushingQueue(false);
    }
  };

  const handleRetryFailed = async () => {
    setIsFlushingQueue(true);
    try {
      await retryFailedSyncOps();
      await forceProcessSyncQueue();
      await loadPassiveDiagnostics();
    } finally {
      setIsFlushingQueue(false);
    }
  };

  const handleRemoveQueueOp = async (id: string) => {
    await removeQueuedOperation(id);
    const cDiag = await getClientSyncDiagnostics();
    setClientDiag(cDiag);
  };

  const handleConfirmClearQueue = async () => {
    await clearSyncQueue();
    setConfirmClearQueue(false);
    const cDiag = await getClientSyncDiagnostics();
    setClientDiag(cDiag);
  };

  const formatTimeShort = (isoOrMs?: string | number | null) => {
    if (!isoOrMs) return '—';
    try {
      const d = typeof isoOrMs === 'number' ? new Date(isoOrMs) : new Date(isoOrMs);
      if (Number.isNaN(d.getTime())) return '—';
      const locale = language === 'en' ? 'en-US' : language === 'ar' ? 'ar-SA' : 'fa-IR';
      return d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    } catch {
      return '—';
    }
  };

  const formatDateTimeShort = (isoOrMs?: string | number | null) => {
    if (!isoOrMs) return '—';
    try {
      const d = typeof isoOrMs === 'number' ? new Date(isoOrMs) : new Date(isoOrMs);
      if (Number.isNaN(d.getTime())) return '—';
      const locale = language === 'en' ? 'en-US' : language === 'ar' ? 'ar-SA' : 'fa-IR';
      return d.toLocaleString(locale, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '—';
    }
  };

  const formatOpTypeLabel = (type: QueuedSyncOperation['type']) => {
    switch (type) {
      case 'submit_proposal':
        return tr('ارسال پیشنهاد کاربر', 'إرسال مقترح مستخدم', 'Submit User Proposal');
      case 'approve_proposal':
        return tr('تأیید پیشنهاد', 'اعتماد مقترح', 'Approve Proposal');
      case 'reject_proposal':
        return tr('رد پیشنهاد', 'رفض مقترح', 'Reject Proposal');
      case 'record_audit_log':
        return tr('ثبت تاریخچه تغییرات', 'توثيق سجل التغييرات', 'Record Audit Log');
      case 'save_member':
        return tr('ذخیره عضو', 'حفظ عضو', 'Save Member');
      case 'delete_member':
        return tr('حذف عضو', 'حذف عضو', 'Delete Member');
      case 'save_all_members':
        return tr('ذخیره دسته‌جمعی اعضا', 'حفظ جماعي للأعضاء', 'Bulk Save Members');
      case 'save_settings':
        return tr('ذخیره تنظیمات', 'حفظ الإعدادات', 'Save Settings');
      default:
        return type;
    }
  };

  const queuedOps = clientDiag?.queuedOps || [];
  const queuedProposalOpsCount = queuedOps.filter((op) => op.type === 'submit_proposal').length;
  const isMysqlEngine = serverDiag?.storageEngine === 'mysql' || serverDiag?.storageEngine === 'sqlite';
  const isSqliteEngine = serverDiag?.storageEngine === 'sqlite';
  const isMysqlError = serverDiag?.storageEngine === 'mysql_error';
  const effectiveReadBlocked = isMysqlEngine ? false : Boolean(clientDiag?.readQuotaBlocked || serverDiag?.quotas?.readBlocked || isQuotaExceeded);
  const effectiveWriteBlocked = isMysqlEngine ? false : Boolean(clientDiag?.writeQuotaBlocked || serverDiag?.quotas?.writeBlocked);
  const effectiveReadCooldownSec = Math.max(
    clientDiag?.readQuotaRemainingSec || 0,
    serverDiag?.quotas?.readCooldownRemainingSec || 0
  );
  const effectiveWriteCooldownSec = Math.max(
    clientDiag?.writeQuotaRemainingSec || 0,
    serverDiag?.quotas?.writeCooldownRemainingSec || 0
  );

  const activeRouteLabel = !clientDiag?.navigatorOnline
    ? tr('آفلاین (بدون اینترنت)', 'غير متصل بالإنترنت', 'Offline')
    : isSqliteEngine
    ? tr('دیتابیس داخلی هاست (SQLite خودکار - بدون سهمیه)', 'قاعدة بيانات الاستضافة المحلية (SQLite)', 'Dedicated Host SQLite Database')
    : isMysqlEngine
    ? tr('دیتابیس MySQL اختصاصی هاست (بدون سهمیه)', 'قاعدة بيانات MySQL على الاستضافة (بلا حدود)', 'Dedicated Host MySQL Database')
    : isMysqlError
    ? tr('خطای اتصال به MySQL هاست', 'خطأ في اتصال MySQL على الاستضافة', 'Host MySQL Connection Error')
    : clientDiag.directFirestoreReachable === true && !clientDiag.serverRelayActive
    ? tr('اتصال مستقیم Firebase', 'اتصال مباشر Firebase', 'Direct Firebase SDK')
    : serverDiag?.runtime === 'php-relay'
    ? tr('رله سرور PHP', 'مرحل الخادم PHP', 'PHP Server Relay')
    : serverDiag?.runtime === 'node-express'
    ? tr('رله سرور Node', 'مرحل الخادم Node', 'Node Server Relay')
    : tr('مسیر پشتیبان REST / رله', 'مسار احتياطي REST', 'REST / Relay Fallback');

  const handleCopyReport = async () => {
    const summary = {
      checkedAt: new Date().toISOString(),
      cloudSynced: isCloudSynced,
      livePendingProposalsCount,
      liveHistoryProposalsCount,
      client: clientDiag
        ? {
            navigatorOnline: clientDiag.navigatorOnline,
            directFirestoreReachable: clientDiag.directFirestoreReachable,
            serverRelayActive: clientDiag.serverRelayActive,
            readQuotaBlocked: clientDiag.readQuotaBlocked,
            writeQuotaBlocked: clientDiag.writeQuotaBlocked,
            lastRelaySuccessAt: clientDiag.lastRelaySuccessAt ? new Date(clientDiag.lastRelaySuccessAt).toISOString() : null,
            proposalsCacheCount: clientDiag.proposalsCacheCount,
            pendingInCacheCount: clientDiag.pendingInCacheCount,
            offlineQueuedProposalIdsCount: clientDiag.offlineQueuedProposalIdsCount,
            queueStatus: clientDiag.queueStatus,
            queuedOpsSummary: queuedOps.map((o) => ({
              id: o.id,
              type: o.type,
              status: o.status,
              attempts: o.attempts,
              maxAttempts: o.maxAttempts,
              error: o.error || null,
            })),
          }
        : null,
      server: serverDiag,
    };
    const text = JSON.stringify(summary, null, 2);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedReport(true);
      setTimeout(() => setCopiedReport(false), 2500);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        setCopiedReport(true);
        setTimeout(() => setCopiedReport(false), 2500);
      } catch {}
      document.body.removeChild(ta);
    }
  };

  const renderProbeStatus = (status?: string) => {
    if (status === 'ok') {
      return (
        <span className="inline-flex items-center gap-1 font-black text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>{tr('موفق (۲۰۰)', 'ناجح (200)', 'OK (200)')}</span>
        </span>
      );
    }
    if (status === 'quota_exceeded') {
      return (
        <span className="inline-flex items-center gap-1 font-black text-amber-700 dark:text-amber-300">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>{tr('تکمیل سهمیه روزانه (۴۲۹)', 'اكتملت الحصة (429)', 'Quota Exceeded (429)')}</span>
        </span>
      );
    }
    if (status === 'error') {
      return (
        <span className="inline-flex items-center gap-1 font-black text-rose-700 dark:text-rose-300">
          <XCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{tr('خطا در ارتباط', 'خطأ في الاتصال', 'Connection Error')}</span>
        </span>
      );
    }
    return <span className="text-natural-sub dark:text-slate-400">{tr('اجرا نشده', 'لم يتم التنفيذ', 'Not Run')}</span>;
  };

  const mirrorItems = serverDiag?.pendingMirror?.items || [];

  return (
    <section
      className="bg-white dark:bg-slate-900 border border-natural-border/80 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4"
      id="cloud-sync-diagnostics-panel"
    >
      {/* Header + Action Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-natural-border/70 dark:border-slate-800 pb-3">
        <div className="space-y-1">
          <h3 className={`${compactHeader ? 'text-xs sm:text-sm' : 'text-sm sm:text-base'} font-black text-natural-dark dark:text-white flex items-center gap-2`}>
            <Activity className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
            <span>
              {tr(
                'عیب‌یابی و گزارش وضعیت همگام‌سازی ابری و صف پیشنهادات',
                'تشخيص وتقرير حالة المزامنة السحابية وقائمة انتظار المقترحات',
                'Cloud Sync & Proposal Queue Diagnostics'
              )}
            </span>
          </h3>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-natural-sub dark:text-slate-400 tabular-nums">
            <span>
              {tr('نسخه سامانه:', 'إصدار النظام:', 'Version:')} {toDigits(serverDiag?.appVersion || '—')}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {tr('آخرین بررسی:', 'آخر فحص:', 'Last check:')} {formatTimeShort(lastCheckedAt)}
            </span>
            {clientDiag?.lastRelaySuccessAt ? (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  {tr('آخرین دریافت از سرور:', 'آخر استلام من الخادم:', 'Last relay sync:')}{' '}
                  {formatTimeShort(clientDiag.lastRelaySuccessAt)}
                </span>
              </>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadPassiveDiagnostics()}
            disabled={isLoadingPassive}
            className="min-h-[40px] px-3 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
            id="btn-diag-refresh-passive"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoadingPassive ? 'animate-spin' : ''}`} />
            <span>{tr('بروزرسانی گزارش', 'تحديث التقرير', 'Refresh Report')}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleRunLiveProbe()}
            disabled={isProbingLive}
            className="min-h-[40px] px-3.5 py-2 bg-sky-700 hover:bg-sky-800 text-white rounded-xl text-xs font-black flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
            id="btn-diag-live-probe"
          >
            <Send className={`w-3.5 h-3.5 ${isProbingLive ? 'animate-pulse' : ''}`} />
            <span>
              {isProbingLive
                ? tr('در حال تست زنده...', 'جارٍ الاختبار الحي...', 'Probing Cloud...')
                : tr('تست زنده خواندن و نوشتن ابری', 'اختبار القراءة والكتابة السحابية', 'Run Live Cloud Probe')}
            </span>
          </button>

          <button
            type="button"
            onClick={() => void handleFlushQueue()}
            disabled={isFlushingQueue}
            className="min-h-[40px] px-3 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-black flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
            id="btn-diag-flush-queue"
          >
            <RotateCcw className={`w-3.5 h-3.5 ${isFlushingQueue ? 'animate-spin' : ''}`} />
            <span>{tr('تخلیه صف و همگام‌سازی', 'تفريغ قائمة الانتظار والمزامنة', 'Sync & Flush Queue')}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleCopyReport()}
            className="min-h-[40px] px-3 py-2 border border-natural-border dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-natural-dark dark:text-slate-100 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            id="btn-diag-copy-report"
          >
            {copiedReport ? <ClipboardCheck className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedReport ? tr('کپی شد', 'تم النسخ', 'Copied') : tr('کپی گزارش', 'نسخ التقرير', 'Copy Report')}</span>
          </button>
        </div>
      </div>

      {serverFetchError && (
        <div className="p-3 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-amber-950 dark:text-amber-200 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>{serverFetchError}</span>
        </div>
      )}

      {/* 4-Column Flat KPI Grid (Tabular Numerals, Explicit Status Text + Icon) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 tabular-nums">
        {/* 1. Connection & Active Route */}
        <div className="p-3.5 rounded-xl border border-natural-border/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 space-y-1.5">
          <div className="text-[11px] font-bold text-natural-sub dark:text-slate-400 flex items-center justify-between gap-2">
            <span>{tr('مسیر ارتباط ابری', 'مسار الاتصال السحابي', 'Cloud Connection Route')}</span>
            {clientDiag?.navigatorOnline === false ? (
              <WifiOff className="w-3.5 h-3.5 text-rose-600" />
            ) : (
              <Wifi className="w-3.5 h-3.5 text-emerald-600" />
            )}
          </div>
          <div className="text-xs font-black text-natural-dark dark:text-white">{activeRouteLabel}</div>
          <div className="text-[11px] text-natural-sub dark:text-slate-400 flex items-center gap-1.5">
            <span>{isCloudSynced || isMysqlEngine ? tr('داده همگام', 'متزامن', 'Synced') : tr('در انتظار همگام‌سازی', 'قيد المزامنة', 'Pending sync')}</span>
            <span aria-hidden="true">·</span>
            <span>
              {isMysqlEngine
                ? tr('MySQL هاست فعال', 'MySQL متصل', 'MySQL Active')
                : isMysqlError
                ? tr('خطای تنظیمات MySQL', 'خطأ إعدادات MySQL', 'MySQL Config Error')
                : serverDiag?.firebaseConfigured
                ? tr('پیکربندی متصل', 'مهيأ', 'Configured')
                : tr('محلی', 'محلي', 'Local')}
            </span>
          </div>
        </div>

        {/* 2. Separate Read / Write Quota Status */}
        <div className="p-3.5 rounded-xl border border-natural-border/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 space-y-1.5">
          <div className="text-[11px] font-bold text-natural-sub dark:text-slate-400 flex items-center justify-between gap-2">
            <span>{tr('سهمیه خواندن و نوشتن', 'حصة القراءة والكتابة', 'Read / Write Quotas')}</span>
            <Database className="w-3.5 h-3.5 text-sky-600" />
          </div>
          <div className="text-xs font-black flex flex-wrap items-center gap-x-2 gap-y-0.5">
            {isMysqlEngine ? (
              <span className="text-emerald-700 dark:text-emerald-300">
                {tr('نامحدود (دیتابیس اختصاصی هاست)', 'بلا حدود (MySQL الاستضافة)', 'Unlimited (Host MySQL)')}
              </span>
            ) : (
              <>
                <span className={effectiveReadBlocked ? 'text-amber-700 dark:text-amber-300' : 'text-emerald-700 dark:text-emerald-300'}>
                  {tr('خواندن:', 'القراءة:', 'Read:')}{' '}
                  {effectiveReadBlocked
                    ? tr(`محدود (${toDigits(effectiveReadCooldownSec)}ث)`, `محدود (${toDigits(effectiveReadCooldownSec)}ث)`, `Cooldown (${effectiveReadCooldownSec}s)`)
                    : tr('عادی', 'طبيعي', 'OK')}
                </span>
                <span className="text-natural-sub dark:text-slate-500" aria-hidden="true">·</span>
                <span className={effectiveWriteBlocked ? 'text-rose-700 dark:text-rose-300' : 'text-emerald-700 dark:text-emerald-300'}>
                  {tr('نوشتن:', 'الكتابة:', 'Write:')}{' '}
                  {effectiveWriteBlocked
                    ? tr(`محدود (${toDigits(effectiveWriteCooldownSec)}ث)`, `محدود (${toDigits(effectiveWriteCooldownSec)}ث)`, `Cooldown (${effectiveWriteCooldownSec}s)`)
                    : tr('عادی', 'طبيعي', 'OK')}
                </span>
              </>
            )}
          </div>
          <div className="text-[11px] text-natural-sub dark:text-slate-400">
            {isMysqlEngine
              ? tr(
                  'محدودیت سهمیه روزانه Firestore روی سرور اختصاصی اعمال نمی‌شود',
                  'لا تطبق حدود حصة Firestore اليومية مع قاعدة بيانات MySQL',
                  'No Firestore daily free-tier limits apply on Host MySQL'
                )
              : tr(
                  'محدودیت خواندن مانع ارسال پیشنهاد کاربر نمی‌شود',
                  'حدود القراءة لا تمنع إرسال مقترحات المستخدمين',
                  'Read cooldown never blocks proposal writes'
                )}
          </div>
        </div>

        {/* 3. Device Local Queue (IndexedDB) */}
        <div className="p-3.5 rounded-xl border border-natural-border/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 space-y-1.5">
          <div className="text-[11px] font-bold text-natural-sub dark:text-slate-400 flex items-center justify-between gap-2">
            <span>{tr('صف محلی این دستگاه', 'قائمة الانتظار المحلية', 'Device Sync Queue')}</span>
            <HardDrive className="w-3.5 h-3.5 text-indigo-600" />
          </div>
          <div className="text-xs font-black text-natural-dark dark:text-white flex flex-wrap items-center gap-x-2">
            <span>
              {tr('منتظر:', 'منتظر:', 'Pending:')} {toDigits(clientDiag?.queueStatus.pendingCount ?? 0)}
            </span>
            <span className="text-natural-sub dark:text-slate-500" aria-hidden="true">·</span>
            <span className={(clientDiag?.queueStatus.failedCount ?? 0) > 0 ? 'text-rose-700 dark:text-rose-300' : ''}>
              {tr('ناموفق:', 'فاشل:', 'Failed:')} {toDigits(clientDiag?.queueStatus.failedCount ?? 0)}
            </span>
          </div>
          <div className="text-[11px] text-natural-sub dark:text-slate-400">
            {tr('پیشنهاد در صف این مرورگر:', 'مقترحات بانتظار الإرسال:', 'Queued user proposals:')}{' '}
            <strong className="text-natural-dark dark:text-slate-200">{toDigits(queuedProposalOpsCount)}</strong>
          </div>
        </div>

        {/* 4. Proposals Pipeline & Server Mirror */}
        <div className="p-3.5 rounded-xl border border-natural-border/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 space-y-1.5">
          <div className="text-[11px] font-bold text-natural-sub dark:text-slate-400 flex items-center justify-between gap-2">
            <span>{tr('صف پیشنهادات و آینه سرور', 'المقترحات ومرآة الخادم', 'Proposals & Server Mirror')}</span>
            <Server className="w-3.5 h-3.5 text-amber-600" />
          </div>
          <div className="text-xs font-black text-natural-dark dark:text-white flex flex-wrap items-center gap-x-2">
            <span>
              {tr('در انتظار تایید:', 'بانتظار الاعتماد:', 'Pending:')} {toDigits(livePendingProposalsCount)}
            </span>
            <span className="text-natural-sub dark:text-slate-500" aria-hidden="true">·</span>
            <span>
              {tr('آینه سرور:', 'مرآة الخادم:', 'Mirror:')} {toDigits(serverDiag?.pendingMirror?.pendingCount ?? 0)}
            </span>
          </div>
          <div className="text-[11px] text-natural-sub dark:text-slate-400">
            {tr('کش اعضا:', 'الذاكرة المؤقتة:', 'Cached members:')}{' '}
            {toDigits(serverDiag?.caches?.cachedMembersCount ?? 0)}
            <span className="mx-1.5" aria-hidden="true">·</span>
            {tr('تاریخچه:', 'السجل:', 'History:')} {toDigits(liveHistoryProposalsCount)}
          </div>
        </div>
      </div>

      {/* Live Probe Result Strip (Visible whenever admin executes Live Probe) */}
      {serverDiag?.probes && (
        <div className="p-3.5 rounded-xl border border-sky-200 dark:border-sky-900/70 bg-sky-50/50 dark:bg-sky-950/20 space-y-2 text-xs tabular-nums">
          <div className="font-black text-sky-950 dark:text-sky-200 flex items-center gap-1.5">
            <Cloud className="w-4 h-4 text-sky-600 shrink-0" />
            <span>{tr('نتیجه تست زنده ارتباط مستقیم سرور با پایگاه داده ابری', 'نتيجة الاختبار الحي مع قاعدة البيانات السحابية', 'Live Server-to-Firestore Probe Results')}</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1 border-t border-sky-200/70 dark:border-sky-900/50">
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-natural-dark dark:text-slate-200">
                  {tr('۱. تست خواندن صف پیشنهادات در انتظار:', '١. اختبار قراءة المقترحات المعلقة:', '1. Pending Proposals Read Query:')}
                </span>
                {renderProbeStatus(serverDiag.probes.read?.status)}
              </div>
              <div className="text-[11px] text-natural-sub dark:text-slate-400 flex flex-wrap items-center gap-x-2">
                <span>
                  {tr('زمان پاسخ:', 'زمن الاستجابة:', 'Latency:')} {toDigits(serverDiag.probes.read?.durationMs ?? 0)} ms
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {tr('تعداد یافت‌شده در ابر:', 'العدد في السحابة:', 'Cloud pending count:')}{' '}
                  {toDigits(serverDiag.probes.read?.pendingCount ?? 0)}
                </span>
              </div>
              {serverDiag.probes.read?.error && (
                <div className="text-[11px] text-amber-800 dark:text-amber-300 font-medium">
                  {serverDiag.probes.read.error}
                </div>
              )}
            </div>

            {serverDiag.probes.write && (
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-natural-dark dark:text-slate-200">
                    {tr('۲. تست نوشتن و حذف آزمایشی:', '٢. اختبار الكتابة والحذف التجريبي:', '2. Write & Cleanup Round-Trip:')}
                  </span>
                  {renderProbeStatus(serverDiag.probes.write.status)}
                </div>
                <div className="text-[11px] text-natural-sub dark:text-slate-400">
                  {tr('زمان پاسخ:', 'زمن الاستجابة:', 'Latency:')} {toDigits(serverDiag.probes.write.durationMs ?? 0)} ms
                </div>
                {serverDiag.probes.write.error && (
                  <div className="text-[11px] text-rose-700 dark:text-rose-300 font-medium">
                    {serverDiag.probes.write.error}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Last Queue Error Banner (if any real client error exists) */}
      {clientDiag?.queueStatus?.lastError && (
        <div className="p-3 rounded-xl border border-rose-200 dark:border-rose-900/70 bg-rose-50/70 dark:bg-rose-950/25 text-xs text-rose-900 dark:text-rose-200 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <div className="font-black">
              {tr('آخرین خطای صف همگام‌سازی مرورگر:', 'آخر خطأ في قائمة انتظار المزامنة:', 'Last Client Queue Error:')}
            </div>
            <div className="text-[11px] break-all">{clientDiag.queueStatus.lastError}</div>
          </div>
        </div>
      )}

      {/* Two-Column Inspector: Client IndexedDB Queue + Server Pending Mirror */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1">
        {/* Left: Client IndexedDB Sync Queue */}
        <div className="border border-natural-border/70 dark:border-slate-800 rounded-xl p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-natural-border/60 dark:border-slate-800 pb-2">
            <h4 className="text-xs font-black text-natural-dark dark:text-white">
              {tr('صف عملیات محلی این مرورگر', 'قائمة العمليات المحلية في المتصفح', 'Local Browser Queue (IndexedDB)')}{' '}
              <span className="font-mono text-natural-sub dark:text-slate-400">({toDigits(queuedOps.length)})</span>
            </h4>

            {queuedOps.length > 0 && (
              <div className="flex items-center gap-1.5">
                {queuedOps.some((o) => o.status === 'failed') && (
                  <button
                    type="button"
                    onClick={() => void handleRetryFailed()}
                    disabled={isFlushingQueue}
                    className="px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 dark:bg-amber-950/60 dark:hover:bg-amber-900/60 text-amber-900 dark:text-amber-200 text-[11px] font-bold cursor-pointer"
                  >
                    {tr('تلاش مجدد ناموفق‌ها', 'إعادة المحاولة للفاشلة', 'Retry Failed')}
                  </button>
                )}

                {!confirmClearQueue ? (
                  <button
                    type="button"
                    onClick={() => setConfirmClearQueue(true)}
                    className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 text-[11px] font-bold cursor-pointer"
                  >
                    {tr('پاکسازی صف', 'مسح القائمة', 'Clear Queue')}
                  </button>
                ) : (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void handleConfirmClearQueue()}
                      className="px-2 py-1 rounded-lg bg-rose-700 text-white text-[11px] font-black cursor-pointer"
                    >
                      {tr('تأیید حذف', 'تأكيد', 'Confirm')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearQueue(false)}
                      className="px-2 py-1 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 text-[11px] font-bold cursor-pointer"
                    >
                      {tr('لغو', 'إلغاء', 'Cancel')}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {queuedOps.length === 0 ? (
            <div className="py-5 text-center text-[11px] text-natural-sub dark:text-slate-400 space-y-1">
              <CheckCircle2 className="w-6 h-6 text-emerald-600 mx-auto opacity-80" />
              <p>
                {tr(
                  'صف محلی این مرورگر خالی است؛ هیچ درخواست یا تغییری در دستگاه گیر نکرده است.',
                  'قائمة الانتظار المحلية فارغة؛ تم إرسال كافة التغييرات إلى الخادم.',
                  'Local device queue is empty; all changes have been dispatched.'
                )}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-natural-border/50 dark:divide-slate-800 max-h-60 overflow-y-auto tabular-nums">
              {queuedOps.map((op) => (
                <div key={op.id} className="py-2.5 flex items-start justify-between gap-2 text-xs">
                  <div className="min-w-0 space-y-0.5">
                    <div className="font-bold text-natural-dark dark:text-slate-100 truncate">
                      {op.description || formatOpTypeLabel(op.type)}
                    </div>
                    <div className="text-[11px] text-natural-sub dark:text-slate-400 flex flex-wrap items-center gap-x-1.5">
                      <span>{formatOpTypeLabel(op.type)}</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          op.status === 'failed'
                            ? 'text-rose-700 dark:text-rose-300 font-bold'
                            : op.status === 'processing'
                            ? 'text-sky-700 dark:text-sky-300 font-bold'
                            : 'text-amber-700 dark:text-amber-300 font-bold'
                        }
                      >
                        {op.status === 'failed'
                          ? tr('ناموفق', 'فشل', 'Failed')
                          : op.status === 'processing'
                          ? tr('در حال ارسال', 'قيد الإرسال', 'Sending')
                          : tr('در انتظار', 'معلق', 'Pending')}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {tr('تلاش:', 'المحاولات:', 'Attempts:')} {toDigits(op.attempts)}/{toDigits(op.maxAttempts)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{formatDateTimeShort(op.createdAt)}</span>
                    </div>
                    {op.error && (
                      <div className="text-[10.5px] text-rose-700 dark:text-rose-300 break-words">{op.error}</div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleRemoveQueueOp(op.id)}
                    title={tr('حذف این مورد از صف', 'حذف من القائمة', 'Remove queued item')}
                    className="p-1.5 rounded-lg text-natural-sub hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right: Server Pending Mirror Inspector */}
        <div className="border border-natural-border/70 dark:border-slate-800 rounded-xl p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-natural-border/60 dark:border-slate-800 pb-2">
            <h4 className="text-xs font-black text-natural-dark dark:text-white">
              {tr('آینه پشتیبان پیشنهادات در انتظار سرور', 'مرآة المقترحات المعلقة على الخادم', 'Server Pending Proposals Mirror')}{' '}
              <span className="font-mono text-natural-sub dark:text-slate-400">({toDigits(mirrorItems.length)})</span>
            </h4>

            <div className="flex items-center gap-2">
              {onOpenProposalsTab && (
                <button
                  type="button"
                  onClick={onOpenProposalsTab}
                  className="text-[11px] font-bold text-amber-800 dark:text-amber-300 hover:underline cursor-pointer"
                >
                  {tr('مشاهده در بخش درخواست‌ها', 'عرض في قسم الطلبات', 'Open Proposals Tab')}
                </button>
              )}
            </div>
          </div>

          {mirrorItems.length === 0 ? (
            <div className="py-5 text-center text-[11px] text-natural-sub dark:text-slate-400 space-y-1">
              <Server className="w-6 h-6 text-slate-400 mx-auto opacity-80" />
              <p>
                {tr(
                  'مورد معلقی در آینه موقت سرور وجود ندارد؛ پیشنهادات پس از ارسال توسط کاربران از سرور یا ابر همگام می‌شوند.',
                  'لا توجد عناصر معلقة في مرآة الخادم حالياً.',
                  'No pending entries held in the server fallback mirror.'
                )}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-natural-border/50 dark:divide-slate-800 max-h-60 overflow-y-auto tabular-nums">
              {mirrorItems.map((item) => (
                <div key={item.id} className="py-2.5 flex items-start justify-between gap-2 text-xs">
                  <div className="min-w-0 space-y-0.5">
                    <div className="font-bold text-natural-dark dark:text-slate-100 truncate">
                      {item.memberName || item.id}
                    </div>
                    <div className="text-[11px] text-natural-sub dark:text-slate-400 flex flex-wrap items-center gap-x-1.5">
                      <span>{item.submittedBy || tr('کاربر', 'مستخدم', 'Visitor')}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.type}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatDateTimeShort(item.timestamp)}</span>
                    </div>
                  </div>
                  <span className="text-[10.5px] font-mono text-natural-sub dark:text-slate-400 shrink-0">
                    {item.id.slice(0, 14)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
