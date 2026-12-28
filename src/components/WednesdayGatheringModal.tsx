/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import {
  X,
  BookOpen,
  Sparkles,
  Users,
  ChevronLeft,
  ChevronRight,
  Bell,
  CheckCircle2,
  MapPin,
  Clock,
  Award
} from 'lucide-react';
import { FamilyMember, QuranGatheringSession, QuranSessionReportRecord } from '../types';
import {
  applyHonorificPrefixToName,
  getCombinedKhatmProgress,
  isMeaningfulHostName,
} from '../utils/quranHelper';
import { useLanguage } from '../utils/i18n';
import { formatLocalizedDigits, getLocalizedText } from '../utils/nameTransliteration';
import { useGenderPrivacyUnlocked, isFemaleMemberLocked, getDisplayMemberName } from '../utils/genderPrivacy';

interface WednesdayGatheringModalProps {
  isOpen: boolean;
  onClose: () => void;
  session: QuranGatheringSession;
  members?: Record<string, FamilyMember>;
  reportsArchive?: QuranSessionReportRecord[];
  onOpenSessionRSVP: () => void;
  onOpenVolunteerHost: () => void;
  onOpenProgress: () => void;
}

export default function WednesdayGatheringModal({
  isOpen,
  onClose,
  session,
  members,
  reportsArchive = [],
  onOpenSessionRSVP,
  onOpenVolunteerHost,
  onOpenProgress,
}: WednesdayGatheringModalProps) {
  const { language, dir, isRtl, tr } = useLanguage();
  const fmt = (val: string | number) => formatLocalizedDigits(val, language);
  const privacyUnlocked = useGenderPrivacyUnlocked();
  const [dontShowAgainToday, setDontShowAgainToday] = useState(false);

  const combinedProgress = useMemo(
    () => getCombinedKhatmProgress(session, reportsArchive),
    [session, reportsArchive]
  );

  if (!isOpen) return null;

  const hasHost = isMeaningfulHostName(session.hostName);
  const isHostReady = Boolean(hasHost && (session.isHostConfirmed || session.hostStatus !== 'rejected'));
  const rawHost = hasHost ? getLocalizedText(session.hostName, language) : '';
  const hostMember = hasHost && session.hostMemberId && members ? members[session.hostMemberId] : null;
  const isHostMasked = Boolean(
    hostMember && members && isFemaleMemberLocked(hostMember, members, privacyUnlocked)
  );
  const displayHost = hostMember
    ? isHostMasked
      ? getDisplayMemberName(hostMember, members!, privacyUnlocked, language)
      : applyHonorificPrefixToName(rawHost, hostMember, language)
    : rawHost;
  const displaySurah = getLocalizedText(session.surahName || combinedProgress.surah.name, language);
  const dateTimeSummary = [
    session.dateStr ? getLocalizedText(session.dateStr, language) : '',
    session.timeStr ? getLocalizedText(session.timeStr, language) : '',
  ]
    .filter(Boolean)
    .join(' • ');

  const handleDismiss = () => {
    if (dontShowAgainToday) {
      try {
        const todayStr = new Date().toISOString().slice(0, 10);
        localStorage.setItem('shajareh_dismissed_wednesday_notice', todayStr);
      } catch {}
    }
    onClose();
  };

  const DirectionalChevron = isRtl ? ChevronLeft : ChevronRight;

  return (
    <div
      className={`fixed inset-0 z-[9990] flex items-end sm:items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-sm animate-in fade-in duration-200 font-vazirmatn ${isRtl ? 'text-right' : 'text-left'}`}
      dir={dir}
      id="wednesday-gathering-modal-overlay"
      onClick={handleDismiss}
    >
      <div
        className="w-full max-w-lg bg-white dark:bg-slate-900 border-2 border-emerald-500 rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 text-slate-800 dark:text-slate-100 mb-2 sm:mb-0"
        onClick={(e) => e.stopPropagation()}
        id="wednesday-gathering-floating-card"
      >
        {/* Banner Top Strip */}
        <div className="bg-gradient-to-l from-emerald-800 via-teal-800 to-emerald-950 text-white p-4 sm:p-5 relative shadow-md">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-amber-400 text-emerald-950 flex items-center justify-center font-black text-xl shadow-lg shrink-0 animate-bounce">
                <BookOpen className="w-6 h-6" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2 py-0.5 rounded-full bg-amber-400 text-emerald-950 font-black text-[10px] shadow-xs">
                    {tr('ویژه روز چهارشنبه • یادآوری هفتگی', 'خاص بيوم الأربعاء • تذكير أسبوعي', 'Wednesday Weekly Reminder')}
                  </span>
                  <span className="text-[11px] text-emerald-200 font-bold">
                    {tr('جلسه', 'الجلسة', 'Session')} {fmt(session.sessionNumber || 1)}
                  </span>
                </div>
                <h3 className="text-base sm:text-lg font-black mt-1 text-white">
                  {tr('محفل هفتگی قرآن‌خوانی خاندان', 'مجلس تلاوة القرآن الأسبوعي للعائلة', 'Weekly Family Quran Gathering')}
                </h3>
                <p className="text-xs text-emerald-100 font-bold mt-0.5">
                  {tr('تلاوت کلام‌الله و صله رحم', 'تلاوة كتاب الله وصلة الرحم', 'Quran Recitation & Family Kinship')}
                </p>
              </div>
            </div>

            <button
              onClick={handleDismiss}
              className="p-1.5 rounded-xl hover:bg-white/20 text-white/80 hover:text-white transition-colors cursor-pointer"
              aria-label={tr('بستن', 'إغلاق', 'Close')}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="p-4 sm:p-5 space-y-3.5">
          <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-2xl text-xs space-y-2">
            <div className="flex items-center gap-1.5 font-black text-emerald-900 dark:text-emerald-200">
              <Bell className="w-4 h-4 text-emerald-600 animate-pulse" />
              <span>{tr('خویشاوندان گرامی و اعضای ارجمند خاندان صدیقی:', 'أقاربنا الكرام وأفراد عائلة الصديقي المحترمين:', 'Dear Relatives & Members of the Seddiqi Family:')}</span>
            </div>
            <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed font-bold">
              {tr(
                'امروز چهارشنبه زمان برنامه‌ریزی و آمادگی برای محفل هفتگی قرآن‌خوانی است.',
                'اليوم الأربعاء هو موعد التخطيط والاستعداد لمجلس تلاوة القرآن الأسبوعي.',
                'Today is Wednesday — time to coordinate and prepare for our weekly Quran gathering.'
              )}
            </p>
          </div>

          {/* Live Synced Host & Khatm Card */}
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 font-black text-slate-900 dark:text-white">
                <Award className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  {tr('میزبان:', 'المضيف:', 'Host:')}{' '}
                  {isHostReady
                    ? displayHost
                    : tr('در انتظار تعیین میزبان', 'بانتظار تحديد المضيف', 'Awaiting host')}
                </span>
              </div>
              <span className="text-[10.5px] font-black px-2 py-0.5 rounded-lg bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300">
                {tr(`شروع از صفحه ${fmt(combinedProgress.activeStartPage)}`, `البداية صفحة ${fmt(combinedProgress.activeStartPage)}`, `Start Page ${fmt(combinedProgress.activeStartPage)}`)}
              </span>
            </div>

            {isHostReady && (dateTimeSummary || session.location) && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                {dateTimeSummary && (
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>{fmt(dateTimeSummary)}</span>
                  </span>
                )}
                {session.location && (
                  <span className="flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>{getLocalizedText(session.location, language)}</span>
                  </span>
                )}
              </div>
            )}

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[10.5px] font-bold text-slate-600 dark:text-slate-300">
                <span>
                  {displaySurah} ({tr(`جزء ${fmt(combinedProgress.juz)}`, `الجزء ${fmt(combinedProgress.juz)}`, `Juz ${fmt(combinedProgress.juz)}`)})
                </span>
                <span className="font-black text-emerald-700 dark:text-emerald-300">
                  {fmt(combinedProgress.percent)}{language === 'en' ? '%' : '٪'} ({fmt(combinedProgress.completedPages)} / {fmt(combinedProgress.totalPages)})
                </span>
              </div>
              <div className="w-full bg-slate-200 dark:bg-slate-700 h-2 rounded-full overflow-hidden">
                <div
                  className="bg-gradient-to-l from-emerald-500 to-teal-400 h-full rounded-full transition-all duration-500"
                  style={{ width: `${combinedProgress.percent}%` }}
                />
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="space-y-2 pt-1">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSessionRSVP();
              }}
              className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-black text-xs transition-all shadow-md active:scale-95 flex items-center justify-center gap-2 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{tr('اعلام آمادگی و حضور در جلسه این هفته', 'تأكيد الحضور في جلسة هذا الأسبوع', 'RSVP for This Week’s Session')}</span>
              <DirectionalChevron className={`w-4 h-4 ${isRtl ? 'mr-auto' : 'ml-auto'}`} />
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenVolunteerHost();
              }}
              className="w-full py-2.5 px-4 bg-amber-500 hover:bg-amber-600 text-slate-950 rounded-xl font-black text-xs transition-all shadow-md active:scale-95 flex items-center justify-center gap-2 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>
                {isHostReady
                  ? tr('ثبت داوطلبی میزبانی برای هفته‌های بعد', 'التطوع للاستضافة للأسابيع القادمة', 'Volunteer to Host Upcoming Weeks')
                  : tr('ثبت داوطلبی برای جلسه قرآن‌خوانی', 'التطوع لاستضافة جلسة القرآن', 'Volunteer to Host This Session')}
              </span>
              <DirectionalChevron className={`w-4 h-4 ${isRtl ? 'mr-auto' : 'ml-auto'}`} />
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenProgress();
              }}
              className="w-full py-2 px-4 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl font-bold text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Users className="w-3.5 h-3.5" />
              <span>{tr('مشاهده لیست حاضرین و پیشرفت ختم قرآن', 'عرض قائمة الحضور وتقدم ختم القرآن', 'View Attendees & Khatmah Progress')}</span>
            </button>
          </div>

          {/* Dismiss checkbox option */}
          <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={dontShowAgainToday}
                onChange={(e) => setDontShowAgainToday(e.target.checked)}
                className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              <span>{tr('امروز دیگر این اعلان نشان داده نشود', 'عدم إظهار هذا التنبيه مجدداً اليوم', 'Don’t show again today')}</span>
            </label>
            <button
              type="button"
              onClick={handleDismiss}
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 font-bold cursor-pointer"
            >
              {tr('بستن', 'إغلاق', 'Close')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

