/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  VisitStats,
  getLocalVisitStats,
  subscribeToVisitStats,
  fetchVisitStats,
  resetVisitStats,
  getTehranDateKeys,
} from '../utils/visitTracker';
import {
  BarChart3,
  TrendingUp,
  Calendar,
  Users,
  Clock,
  RefreshCw,
  Smartphone,
  Monitor,
  RotateCcw,
  CheckCircle2,
  CalendarDays,
} from 'lucide-react';
import { useLanguage } from '../utils/i18n';
import { formatLocalizedDigits } from '../utils/nameTransliteration';

interface VisitStatsViewProps {
  onRefresh?: () => void;
}

export default function VisitStatsView({ onRefresh }: VisitStatsViewProps) {
  const { language, dir, isRtl, tr } = useLanguage();
  const fmt = (val: string | number | undefined | null) => formatLocalizedDigits(val, language);
  const alignText = isRtl ? 'text-right' : 'text-left';

  const [stats, setStats] = useState<VisitStats>(() => getLocalVisitStats());
  const [activeTab, setActiveTab] = useState<'daily' | 'monthly' | 'yearly' | 'recent'>('daily');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const localeCode = language === 'en' ? 'en-US' : language === 'ar' ? 'ar-SA' : 'fa-IR';

  const formatLocDate = (dateInput: Date | number | string): string => {
    try {
      const d = new Date(dateInput);
      if (isNaN(d.getTime())) return String(dateInput);
      return fmt(
        d.toLocaleDateString(localeCode, {
          timeZone: 'Asia/Tehran',
          year: 'numeric',
          month: 'long',
          day: 'numeric',
          weekday: 'long',
        })
      );
    } catch {
      return String(dateInput);
    }
  };

  const formatLocTime = (dateInput: Date | number | string): string => {
    if (!dateInput) return '—';
    try {
      const d = new Date(dateInput);
      if (isNaN(d.getTime())) return '—';
      return fmt(
        d.toLocaleTimeString(localeCode, {
          timeZone: 'Asia/Tehran',
          hour: '2-digit',
          minute: '2-digit',
        })
      );
    } catch {
      return '—';
    }
  };

  const localizeDeviceType = (raw: string): string => {
    if (raw === 'موبایل') return tr('موبایل', 'الهاتف', 'Mobile');
    if (raw === 'تبلت') return tr('تبلت', 'الجهاز اللوحي', 'Tablet');
    if (raw === 'دسکتاپ') return tr('دسکتاپ', 'الحاسوب', 'Desktop');
    return raw;
  };

  const localizeBrowser = (raw: string): string => {
    if (raw.includes('APK') || raw.includes('اندروید')) return tr('اپلیکیشن اندروید (APK)', 'تطبيق أندرويد (APK)', 'Android App (APK)');
    if (raw.includes('Chrome')) return tr('کروم (Chrome)', 'كروم (Chrome)', 'Chrome');
    if (raw.includes('Safari')) return tr('سافاری (Safari)', 'سفاري (Safari)', 'Safari');
    if (raw.includes('Firefox')) return tr('فایرفاکس (Firefox)', 'فايرفوكس (Firefox)', 'Firefox');
    if (raw.includes('Edg')) return tr('مایکروسافت اج (Edge)', 'إيدج (Edge)', 'Microsoft Edge');
    return tr('مرورگر وب', 'متصفح ويب', 'Web Browser');
  };

  useEffect(() => {
    let cancelled = false;
    const unsubscribe = subscribeToVisitStats((updatedStats) => {
      if (!cancelled) {
        setStats(updatedStats);
      }
    });

    const interval = setInterval(() => {
      fetchVisitStats(false)
        .then((fresh) => {
          if (!cancelled) {
            setStats(fresh);
          }
        })
        .catch(() => {});
    }, 30_000);

    return () => {
      cancelled = true;
      clearInterval(interval);
      if (typeof unsubscribe === 'function') {
        unsubscribe();
      }
    };
  }, []);

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    const updated = await fetchVisitStats(true);
    setStats(updated);
    if (onRefresh) onRefresh();
    setToastMessage(tr('آمار واقعی بازدیدها از سرور بروزرسانی شد.', 'تم تحديث إحصائيات الزيارات الحقيقية من الخادم.', 'Live visit stats refreshed from server.'));
    setTimeout(() => {
      setIsRefreshing(false);
      setToastMessage(null);
    }, 2000);
  };

  const confirmAndResetStats = async () => {
    setConfirmReset(false);
    const fresh = await resetVisitStats();
    setStats(fresh);
    setToastMessage(tr('آمار بازدیدها با موفقیت صفر و بازنشانی شد.', 'تم تصفير إحصائيات الزيارات وإعادة ضبطها.', 'Visit statistics have been reset to zero.'));
    setTimeout(() => setToastMessage(null), 3000);
  };

  const parseDateKeyNoonUtc = (dateKey: string): Date => {
    const [yStr, mStr, dStr] = dateKey.split('-');
    const y = parseInt(yStr, 10);
    const m = parseInt(mStr, 10);
    const d = parseInt(dStr, 10);
    if (Number.isFinite(y) && Number.isFinite(m) && Number.isFinite(d)) {
      return new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
    }
    return new Date(dateKey);
  };

  const dailyList = Object.entries(stats.dailyMap || {})
    .map(([dateKey, val]) => {
      const count = Number(val) || 0;
      const d = parseDateKeyNoonUtc(dateKey);
      return {
        dateKey,
        count,
        persianDate: formatLocDate(d),
        rawTime: d.getTime() || 0,
      };
    })
    .filter((item) => item.count > 0)
    .sort((a, b) => b.rawTime - a.rawTime)
    .slice(0, 30);

  const maxDailyCount = Math.max(1, ...dailyList.map((item) => item.count));

  const monthlyList = Object.entries(stats.monthlyMap || {})
    .map(([monthKey, val]) => {
      const count = Number(val) || 0;
      const [year, month] = monthKey.split('-');
      const d = new Date(Date.UTC(parseInt(year, 10), parseInt(month, 10) - 1, 15, 12, 0, 0));
      const monthLabel = fmt(
        d.toLocaleDateString(localeCode, { timeZone: 'Asia/Tehran', year: 'numeric', month: 'long' })
      );
      return {
        monthKey,
        count,
        monthLabel,
        rawTime: d.getTime() || 0,
      };
    })
    .filter((item) => item.count > 0)
    .sort((a, b) => b.rawTime - a.rawTime);

  const maxMonthlyCount = Math.max(1, ...monthlyList.map((item) => item.count));

  const yearlyList = Object.entries(stats.yearlyMap || {})
    .map(([yearKey, val]) => {
      const count = Number(val) || 0;
      return {
        yearKey,
        count,
        yearLabel: tr(`سال ${fmt(yearKey)}`, `عام ${fmt(yearKey)}`, `Year ${yearKey}`),
      };
    })
    .filter((item) => item.count > 0)
    .sort((a, b) => parseInt(b.yearKey, 10) - parseInt(a.yearKey, 10));

  const maxYearlyCount = Math.max(1, ...yearlyList.map((item) => item.count));

  const { monthKey: currentMonthKey } = getTehranDateKeys();
  const currentMonthActiveDays = Math.max(
    1,
    Object.entries(stats.dailyMap || {}).filter(([k, v]) => k.startsWith(currentMonthKey) && Number(v) > 0).length
  );

  const todayFull = formatLocDate(new Date());

  return (
    <div className={`space-y-6 ${alignText} animate-in fade-in duration-300`} dir={dir} id="visit-stats-container">
      {/* Toast Notification */}
      {toastMessage && (
        <div
          className={`fixed bottom-6 ${isRtl ? 'left-6' : 'right-6'} z-50 bg-emerald-900 text-white border border-emerald-500 px-4 py-2.5 rounded-2xl shadow-2xl flex items-center gap-2 text-xs font-black animate-in fade-in slide-in-from-bottom-3 duration-200`}
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Header Banner */}
      <div className="bg-gradient-to-r from-emerald-900 via-teal-900 to-slate-900 text-white p-5 sm:p-6 rounded-3xl border border-emerald-700/40 shadow-xl relative overflow-hidden flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="absolute -left-10 -bottom-10 w-48 h-48 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -right-10 -top-10 w-48 h-48 bg-teal-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 space-y-1">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-emerald-500/20 text-emerald-300 rounded-xl border border-emerald-500/30">
              <BarChart3 className="w-6 h-6" />
            </div>
            <h3 className="text-base sm:text-xl font-black tracking-tight text-amber-100">
              {tr(
                'آمار و تحلیل بازدیدهای سامانه (روزانه، ماهانه و سالیانه)',
                'إحصائيات وتحليل الزيارات (يومي، شهري، سنوي)',
                'System Visit Analytics (Daily, Monthly & Yearly)'
              )}
            </h3>
          </div>
          <p className={`text-xs text-emerald-200/80 ${isRtl ? 'pr-10' : 'pl-10'} font-medium`}>
            {tr(
              'گزارش واقعی و تجمیعی بازدید همه کاربران از سرور (بدون داده‌های ساختگی و با حذف مراجعات تکراری هم‌زمان)',
              'تقرير حقيقي ومجمّع من الخادم لجميع زيارات المستخدمين بدون بيانات وهمية',
              'Authentic server-aggregated analytics across all visitors (session-deduplicated, zero simulated data)'
            )}
          </p>
          {stats.trackingStartedAt && (
            <p className={`text-[11px] text-amber-200/90 ${isRtl ? 'pr-10' : 'pl-10'} font-bold flex items-center gap-1.5 pt-0.5`}>
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block" />
              <span>
                {tr('شروع ثبت آمار واقعی:', 'بداية الإحصاء الحقيقي:', 'Tracking active since:')}{' '}
                {formatLocDate(stats.trackingStartedAt)} - {formatLocTime(stats.trackingStartedAt)}
              </span>
            </p>
          )}
        </div>

        {/* Action Controls */}
        <div className="relative z-10 flex items-center gap-2 self-stretch sm:self-auto justify-end flex-wrap">
          <button
            type="button"
            onClick={handleManualRefresh}
            disabled={isRefreshing}
            className="px-3.5 py-2.5 bg-emerald-700/80 hover:bg-emerald-600 text-white rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer shadow-md border border-emerald-500/40 active:scale-95 disabled:opacity-50"
            title={tr('بروزرسانی آمار بازدیدها', 'تحديث الإحصائيات', 'Refresh Visit Stats')}
          >
            <RefreshCw className={`w-4 h-4 text-amber-300 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>
              {isRefreshing ? tr('در حال بروزرسانی...', 'جارٍ التحديث...', 'Refreshing...') : tr('بروزرسانی آمار', 'تحديث الإحصائيات', 'Refresh')}
            </span>
          </button>

          {confirmReset ? (
            <div className="flex items-center gap-1.5 bg-slate-900/90 border border-rose-500/60 px-2.5 py-1.5 rounded-xl">
              <span className="text-[11px] text-rose-200 font-bold">
                {tr('بازنشانی شود؟', 'إعادة ضبط؟', 'Reset?')}
              </span>
              <button
                type="button"
                onClick={confirmAndResetStats}
                className="px-2 py-1 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-[10px] font-black cursor-pointer"
              >
                {tr('بله', 'نعم', 'Yes')}
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-2 py-1 bg-slate-700 hover:bg-slate-600 text-white rounded-lg text-[10px] font-bold cursor-pointer"
              >
                {tr('خیر', 'لا', 'No')}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="px-3.5 py-2.5 bg-slate-800/80 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer border border-slate-600/50 active:scale-95"
              title={tr('بازنشانی آمار', 'إعادة ضبط الإحصائيات', 'Reset Stats')}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{tr('بازنشانی', 'إعادة ضبط', 'Reset')}</span>
            </button>
          )}
        </div>
      </div>

      {/* 4 Main Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Today Visits */}
        <div className="bg-white border border-natural-border p-4 sm:p-5 rounded-2xl shadow-sm hover:shadow-md transition-all space-y-3 relative overflow-hidden group">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-natural-sub flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-emerald-600" />
              <span>{tr('آمار بازدید امروز', 'زيارات اليوم', "Today's Visits")}</span>
            </span>
            <span className="p-1.5 bg-emerald-50 text-emerald-700 rounded-lg text-[10px] font-bold border border-emerald-200">
              {tr('امروز', 'اليوم', 'Today')}
            </span>
          </div>

          <div className="flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-black text-natural-dark font-mono">{fmt(stats.todayVisits)}</span>
            <span className="text-xs font-bold text-natural-sub">{tr('بازدید', 'زيارة', 'visits')}</span>
          </div>

          <div className="pt-2 border-t border-natural-border/60 flex items-center justify-between text-[11px] text-emerald-800 font-bold">
            <span>{tr('تاریخ:', 'التاريخ:', 'Date:')}</span>
            <span className="text-natural-dark font-medium truncate max-w-[150px]">{todayFull}</span>
          </div>
        </div>

        {/* This Month Visits */}
        <div className="bg-white border border-natural-border p-4 sm:p-5 rounded-2xl shadow-sm hover:shadow-md transition-all space-y-3 relative overflow-hidden group">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-natural-sub flex items-center gap-1.5">
              <CalendarDays className="w-4 h-4 text-teal-600" />
              <span>{tr('بازدید این ماه', 'زيارات هذا الشهر', 'This Month')}</span>
            </span>
            <span className="p-1.5 bg-teal-50 text-teal-700 rounded-lg text-[10px] font-bold border border-teal-200">
              {tr('ماه جاری', 'الشهر الحالي', 'Current Month')}
            </span>
          </div>

          <div className="flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-black text-natural-dark font-mono">{fmt(stats.thisMonthVisits)}</span>
            <span className="text-xs font-bold text-natural-sub">{tr('بازدید', 'زيارة', 'visits')}</span>
          </div>

          <div className="pt-2 border-t border-natural-border/60 flex items-center justify-between text-[11px] text-teal-800 font-bold">
            <span>{tr('میانگین روزانه:', 'المتوسط اليومي:', 'Daily Avg:')}</span>
            <span className="text-natural-dark font-mono">
              ~{fmt(Math.round(stats.thisMonthVisits / currentMonthActiveDays))} {tr('بازدید/روز', 'زيارة/يوم', '/day')}
            </span>
          </div>
        </div>

        {/* This Year Visits */}
        <div className="bg-white border border-natural-border p-4 sm:p-5 rounded-2xl shadow-sm hover:shadow-md transition-all space-y-3 relative overflow-hidden group">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-natural-sub flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4 text-sky-600" />
              <span>{tr('بازدید امسال', 'زيارات هذا العام', 'This Year')}</span>
            </span>
            <span className="p-1.5 bg-sky-50 text-sky-700 rounded-lg text-[10px] font-bold border border-sky-200">
              {tr('سال جاری', 'العام الحالي', 'Current Year')}
            </span>
          </div>

          <div className="flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-black text-natural-dark font-mono">{fmt(stats.thisYearVisits)}</span>
            <span className="text-xs font-bold text-natural-sub">{tr('بازدید ثبت‌شده', 'زيارة مسجلة', 'recorded visits')}</span>
          </div>

          <div className="pt-2 border-t border-natural-border/60 flex items-center justify-between text-[11px] text-sky-800 font-bold">
            <span>{tr('کل بازدید تاریخ:', 'إجمالي الزيارات:', 'All-time Total:')}</span>
            <span className="text-natural-dark font-mono font-bold">{fmt(stats.totalVisits)}</span>
          </div>
        </div>

        {/* Unique Visitors */}
        <div className="bg-white border border-natural-border p-4 sm:p-5 rounded-2xl shadow-sm hover:shadow-md transition-all space-y-3 relative overflow-hidden group">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-natural-sub flex items-center gap-1.5">
              <Users className="w-4 h-4 text-purple-600" />
              <span>{tr('بازدیدکنندگان یکتا', 'الزوار الفريدون', 'Unique Visitors')}</span>
            </span>
            <span className="p-1.5 bg-purple-50 text-purple-700 rounded-lg text-[10px] font-bold border border-purple-200">
              Unique Visitors
            </span>
          </div>

          <div className="flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-black text-natural-dark font-mono">{fmt(stats.totalUniqueVisitors)}</span>
            <span className="text-xs font-bold text-natural-sub">{tr('کاربر', 'مستخدم', 'visitors')}</span>
          </div>

          <div className="pt-2 border-t border-natural-border/60 flex items-center justify-between text-[11px] text-purple-800 font-bold">
            <span>{tr('آخرین بازدید:', 'آخر زيارة:', 'Last Visit:')}</span>
            <span className="text-natural-dark font-mono text-[10px]">{formatLocTime(stats.lastVisitTime)}</span>
          </div>
        </div>
      </div>

      {/* Sub-Tabs Selector */}
      <div className="bg-white p-2 rounded-2xl border border-natural-border shadow-xs flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setActiveTab('daily')}
          className={`flex-1 sm:flex-initial flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
            activeTab === 'daily'
              ? 'bg-primary text-white shadow-xs'
              : 'text-natural-sub hover:text-natural-dark hover:bg-natural-footer/50'
          }`}
        >
          <Calendar className="w-4 h-4" />
          <span>{tr(`آمار روزانه (${fmt(30)} روز اخیر)`, `الإحصاء اليومي (آخر ${fmt(30)} يوماً)`, 'Daily Stats (Last 30 Days)')}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('monthly')}
          className={`flex-1 sm:flex-initial flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
            activeTab === 'monthly'
              ? 'bg-primary text-white shadow-xs'
              : 'text-natural-sub hover:text-natural-dark hover:bg-natural-footer/50'
          }`}
        >
          <CalendarDays className="w-4 h-4" />
          <span>{tr(`آمار ماهانه (${fmt(12)} ماه سال)`, `الإحصاء الشهري (${fmt(12)} شهراً)`, 'Monthly Stats (12 Months)')}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('yearly')}
          className={`flex-1 sm:flex-initial flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
            activeTab === 'yearly'
              ? 'bg-primary text-white shadow-xs'
              : 'text-natural-sub hover:text-natural-dark hover:bg-natural-footer/50'
          }`}
        >
          <TrendingUp className="w-4 h-4" />
          <span>{tr('آمار سالیانه (روند سال‌ها)', 'الإحصاء السنوي', 'Yearly Trends')}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('recent')}
          className={`flex-1 sm:flex-initial flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
            activeTab === 'recent'
              ? 'bg-primary text-white shadow-xs'
              : 'text-natural-sub hover:text-natural-dark hover:bg-natural-footer/50'
          }`}
        >
          <Clock className="w-4 h-4" />
          <span>{tr('آخرین بازدیدها و دستگاه‌ها', 'أحدث الزيارات والأجهزة', 'Recent Visits & Devices')}</span>
        </button>
      </div>

      {/* Tab 1: Daily Breakdown */}
      {activeTab === 'daily' && (
        <div className="bg-white border border-natural-border rounded-2xl p-5 shadow-sm space-y-5">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 border-b border-natural-border pb-3">
            <div>
              <h4 className="text-sm font-black text-natural-dark flex items-center gap-2">
                <BarChart3 className="w-4.5 h-4.5 text-primary" />
                <span>{tr(`جدول و روند تفکیکی بازدیدهای روزانه (${fmt(30)} روز اخیر)`, `تفاصيل الزيارات اليومية (آخر ${fmt(30)} يوماً)`, 'Daily Visits Breakdown (Last 30 Days)')}</span>
              </h4>
              <p className="text-xs text-natural-sub mt-0.5">
                {tr('مشاهده میزان استقبال و تعداد ورود اعضا به شجره‌نامه در هر روز', 'عرض حجم الزيارات اليومية للشجرة', 'Daily member and visitor traffic to the family tree')}
              </p>
            </div>
            <span className="text-[11px] font-bold px-3 py-1 bg-emerald-50 text-emerald-900 border border-emerald-200 rounded-lg">
              {fmt(dailyList.length)} {tr('روز ثبت‌شده', 'أيام مسجلة', 'recorded days')}
            </span>
          </div>

          {dailyList.length === 0 ? (
            <div className="p-8 text-center text-xs text-natural-sub bg-natural-footer/20 border border-dashed border-natural-border rounded-2xl">
              {tr(
                'هنوز هیچ بازدید واقعی ثبت نشده است. با ورود اولین کاربران به سایت، جدول و نمودار روزانه به‌صورت خودکار تکمیل می‌شود.',
                'لم يتم تسجيل زيارات حقيقية بعد. سيتم تحديث الجدول والرسوم البيانية تلقائياً مع دخول الزوار.',
                'No real visits recorded yet. Daily traffic will populate automatically as visitors open the site.'
              )}
            </div>
          ) : (
            <>
              <div className="bg-natural-footer/30 border border-natural-border/60 p-4 rounded-2xl space-y-2">
                <span className="text-[11px] font-black text-natural-dark block mb-3">
                  {tr('نمودار تصویری حجم بازدید روزها:', 'الرسم البياني للزيارات اليومية:', 'Daily Traffic Bar Chart:')}
                </span>
                <div className="flex items-end gap-1.5 h-32 overflow-x-auto pb-2 pt-4 px-1 scrollbar-thin" dir="ltr">
                  {[...dailyList].reverse().slice(-30).map((item, idx) => {
                    const heightPercent = Math.max(12, Math.round((item.count / maxDailyCount) * 100));
                    return (
                      <div key={item.dateKey || idx} className="flex-1 min-w-[32px] flex flex-col items-center gap-1 group">
                        <span className="text-[9px] font-mono text-natural-sub opacity-0 group-hover:opacity-100 transition-opacity">
                          {fmt(item.count)}
                        </span>
                        <div
                          style={{ height: `${heightPercent}%` }}
                          className="w-full bg-gradient-to-t from-emerald-800 to-emerald-600 hover:from-teal-700 hover:to-teal-500 rounded-t-lg transition-all shadow-xs relative cursor-pointer"
                        >
                          <div className="hidden group-hover:block absolute -top-8 left-1/2 -translate-x-1/2 bg-slate-900 text-white text-[9px] font-bold px-2 py-0.5 rounded shadow-lg whitespace-nowrap z-20">
                            {item.persianDate}: {fmt(item.count)} {tr('بازدید', 'زيارة', 'visits')}
                          </div>
                        </div>
                        <span className="text-[9px] text-natural-sub font-mono truncate w-full text-center dir-ltr">
                          {item.dateKey.split('-').slice(1).join('/')}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="overflow-x-auto border border-natural-border/70 rounded-2xl bg-white">
                <table className={`w-full ${alignText} text-xs`}>
                  <thead className="bg-natural-footer/50 text-natural-dark font-black border-b border-natural-border">
                    <tr>
                      <th className="p-3">{tr('ردیف', 'م', '#')}</th>
                      <th className="p-3">{tr('تاریخ شمسی / میلادی', 'التاريخ', 'Date')}</th>
                      <th className="p-3">{tr('تعداد بازدید', 'عدد الزيارات', 'Visits')}</th>
                      <th className="p-3">{tr('سهم از اوج روزانه', 'النسبة من الذروة', 'Traffic Share')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-natural-border/40">
                    {dailyList.map((item, idx) => {
                      const percent = Math.round((item.count / maxDailyCount) * 100);
                      return (
                        <tr key={item.dateKey} className="hover:bg-emerald-50/40 transition-colors">
                          <td className="p-3 font-mono text-natural-sub font-bold">{fmt(idx + 1)}</td>
                          <td className="p-3 font-black text-natural-dark">
                            <span>{item.persianDate}</span>
                            <span className={`text-[10px] text-natural-sub font-mono block dir-ltr ${alignText}`}>{item.dateKey}</span>
                          </td>
                          <td className="p-3 font-mono font-black text-emerald-900 text-sm">
                            {fmt(item.count)} {tr('بازدید', 'زيارة', 'visits')}
                          </td>
                          <td className="p-3">
                            <div className="flex items-center gap-3">
                              <div className="flex-1 bg-slate-100 h-2.5 rounded-full overflow-hidden border border-slate-200">
                                <div
                                  className="bg-emerald-600 h-full rounded-full transition-all duration-500"
                                  style={{ width: `${percent}%` }}
                                />
                              </div>
                              <span className={`text-[11px] font-mono text-natural-sub font-bold w-12 ${isRtl ? 'text-left' : 'text-right'}`}>
                                {language === 'en' ? `${percent}%` : `${fmt(percent)}٪`}
                              </span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* Tab 2: Monthly Breakdown */}
      {activeTab === 'monthly' && (
        <div className="bg-white border border-natural-border rounded-2xl p-5 shadow-sm space-y-5">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 border-b border-natural-border pb-3">
            <div>
              <h4 className="text-sm font-black text-natural-dark flex items-center gap-2">
                <CalendarDays className="w-4.5 h-4.5 text-primary" />
                <span>{tr('گزارش و تفکیک آمار بازدید ماهانه سال', 'تقرير الزيارات الشهرية', 'Monthly Visits Breakdown')}</span>
              </h4>
              <p className="text-xs text-natural-sub mt-0.5">
                {tr('مقایسه عملکرد و ترافیک بازدیدکنندگان در ماه‌های مختلف سال', 'مقارنة حجم الزيارات عبر أشهر السنة', 'Compare traffic across months of the year')}
              </p>
            </div>
            <span className="text-[11px] font-bold px-3 py-1 bg-teal-50 text-teal-900 border border-teal-200 rounded-lg">
              {fmt(monthlyList.length)} {tr('ماه ثبت شده', 'أشهر مسجلة', 'months recorded')}
            </span>
          </div>

          {monthlyList.length === 0 ? (
            <div className="p-8 text-center text-xs text-natural-sub bg-natural-footer/20 border border-dashed border-natural-border rounded-2xl">
              {tr('هنوز هیچ بازدید ماهانه‌ای ثبت نشده است.', 'لم يتم تسجيل زيارات شهرية بعد.', 'No monthly visits recorded yet.')}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {monthlyList.map((item) => {
                const percent = Math.round((item.count / maxMonthlyCount) * 100);
                return (
                  <div
                    key={item.monthKey}
                    className="bg-white border border-natural-border hover:border-primary p-4 rounded-2xl shadow-2xs space-y-3 transition-all"
                  >
                    <div className="flex items-center justify-between border-b border-natural-border/60 pb-2">
                      <span className="text-xs font-black text-natural-dark flex items-center gap-1.5">
                        <Calendar className="w-4 h-4 text-teal-600" />
                        <span>{item.monthLabel}</span>
                      </span>
                      <span className="text-[10px] font-mono text-natural-sub bg-slate-100 px-2 py-0.5 rounded-md">
                        {item.monthKey}
                      </span>
                    </div>

                    <div className="flex items-baseline justify-between">
                      <span className="text-xl font-black text-emerald-950 font-mono">{fmt(item.count)}</span>
                      <span className="text-xs text-natural-sub font-bold">{tr('بازدید کل', 'إجمالي الزيارات', 'Total Visits')}</span>
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-[10px] font-bold text-natural-sub">
                        <span>{tr('نسبت به اوج:', 'نسبة للذروة:', 'vs. Peak:')}</span>
                        <span>{language === 'en' ? `${percent}%` : `${fmt(percent)}٪`}</span>
                      </div>
                      <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden border border-slate-200">
                        <div className="bg-teal-600 h-full rounded-full transition-all duration-500" style={{ width: `${percent}%` }} />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Yearly Breakdown */}
      {activeTab === 'yearly' && (
        <div className="bg-white border border-natural-border rounded-2xl p-5 shadow-sm space-y-5">
          <div className="flex items-center justify-between border-b border-natural-border pb-3">
            <div>
              <h4 className="text-sm font-black text-natural-dark flex items-center gap-2">
                <TrendingUp className="w-4.5 h-4.5 text-primary" />
                <span>{tr('تحلیل آمار و روند سالیانه شجره‌نامه', 'تحليل الاتجاه السنوي', 'Annual Traffic Trends')}</span>
              </h4>
              <p className="text-xs text-natural-sub mt-0.5">
                {tr('مقایسه رشد مجموع بازدیدها سال به سال', 'مقارنة نمو الزيارات عاماً بعد عام', 'Year-over-year cumulative visits comparison')}
              </p>
            </div>
          </div>

          {yearlyList.length === 0 ? (
            <div className="p-8 text-center text-xs text-natural-sub bg-natural-footer/20 border border-dashed border-natural-border rounded-2xl">
              {tr('هنوز هیچ بازدید سالیانه‌ای ثبت نشده است.', 'لم يتم تسجيل زيارات سنوية بعد.', 'No yearly visits recorded yet.')}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {yearlyList.map((item) => {
                const percent = Math.round((item.count / maxYearlyCount) * 100);
                return (
                  <div
                    key={item.yearKey}
                    className="bg-gradient-to-br from-emerald-900 to-slate-900 text-white p-5 rounded-2xl border border-emerald-700/40 shadow-md space-y-3"
                  >
                    <div className="flex items-center justify-between border-b border-emerald-700/50 pb-2">
                      <span className="text-sm font-black text-amber-200">{item.yearLabel}</span>
                      <span className="text-xs font-mono text-emerald-300 font-bold">
                        {tr(`سال ${fmt(item.yearKey)}`, `عام ${fmt(item.yearKey)}`, item.yearKey)}
                      </span>
                    </div>

                    <div className="flex items-baseline gap-2">
                      <span className="text-2xl font-black text-white font-mono">{fmt(item.count)}</span>
                      <span className="text-xs text-emerald-200 font-bold">{tr('بازدید', 'زيارة', 'visits')}</span>
                    </div>

                    <div className="space-y-1 pt-1">
                      <div className="w-full bg-emerald-950/80 h-2.5 rounded-full overflow-hidden border border-emerald-600/50">
                        <div className="bg-amber-400 h-full rounded-full transition-all duration-500" style={{ width: `${percent}%` }} />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Recent Visits & Devices Log */}
      {activeTab === 'recent' && (
        <div className="bg-white border border-natural-border rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-natural-border pb-3">
            <div>
              <h4 className="text-sm font-black text-natural-dark flex items-center gap-2">
                <Clock className="w-4.5 h-4.5 text-primary" />
                <span>{tr('گزارش زنده آخرین ورودها و نوع دستگاه‌ها', 'سجل الزيارات الأخيرة ونوع الأجهزة', 'Recent Visits & Device Log')}</span>
              </h4>
              <p className="text-xs text-natural-sub mt-0.5">
                {tr('مشاهده مشخصات دستگاه‌ها و زمان دقیق آخرین بازدیدها', 'تفاصيل الأجهزة وأوقات آخر الزيارات', 'Inspect client browsers, device types, and visit timestamps')}
              </p>
            </div>
          </div>

          <div className="divide-y divide-natural-border/50 border border-natural-border/60 rounded-2xl overflow-hidden bg-white">
            {stats.recentLogs && stats.recentLogs.length > 0 ? (
              stats.recentLogs.map((log) => (
                <div key={log.id} className="p-3.5 flex items-center justify-between hover:bg-natural-footer/30 transition-colors gap-2">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 bg-primary/10 text-primary rounded-xl shrink-0">
                      {log.deviceType === 'موبایل' ? <Smartphone className="w-4 h-4" /> : <Monitor className="w-4 h-4" />}
                    </div>
                    <div>
                      <span className="text-xs font-black text-natural-dark block">
                        {tr('دستگاه', 'جهاز', 'Device:')} {localizeDeviceType(log.deviceType)} ({localizeBrowser(log.browser)})
                      </span>
                      <span className="text-[10px] text-natural-sub font-mono block mt-0.5">
                        {log.timestamp ? `${formatLocDate(log.timestamp)} - ${formatLocTime(log.timestamp)}` : log.persianDate}
                      </span>
                    </div>
                  </div>

                  <span className="px-2.5 py-1 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg text-[10px] font-bold flex items-center gap-1 shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    <span>{tr('ورود موفق', 'دخول ناجح', 'Active Visit')}</span>
                  </span>
                </div>
              ))
            ) : (
              <div className="p-8 text-center text-xs text-natural-sub">
                {tr('هیچ ورودی ثبت نشده است.', 'لم يتم تسجيل أي زيارات.', 'No recent visits recorded.')}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
