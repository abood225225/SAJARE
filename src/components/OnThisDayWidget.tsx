/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { Calendar, Heart, Cake, Share2, Check, User } from 'lucide-react';
import { FamilyMember } from '../types';
import { gregorianToHijri, gregorianToJalali, parseDateComponents } from '../utils/dateHelper';
import { useLanguage } from '../utils/i18n';
import { formatLocalizedDigits, getLocalizedMemberFullName } from '../utils/nameTransliteration';
import { isFemaleMemberLocked, useGenderPrivacyUnlocked } from '../utils/genderPrivacy';
import { buildMemberShareUrl } from '../utils/urlRouting';

interface OnThisDayWidgetProps {
  members: Record<string, FamilyMember>;
  onSelectMember: (memberId: string) => void;
}

const SHAMSI_MONTHS = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
];

const QAMARI_MONTHS = [
  'محرم',
  'صفر',
  'ربیع‌الاول',
  'ربیع‌الثانی',
  'جمادی‌الاول',
  'جمادی‌الثانی',
  'رجب',
  'شعبان',
  'رمضان',
  'شوال',
  'ذی‌القعده',
  'ذی‌الحجه',
];

interface AnniversaryEvent {
  key: string;
  member: FamilyMember;
  kind: 'birth' | 'memorial';
  calendar: 'shamsi' | 'qamari';
  year: number;
  month: number;
  day: number;
  yearsAgo: number;
  isExactToday: boolean;
  displayDate: string;
}

export default function OnThisDayWidget({ members, onSelectMember }: OnThisDayWidgetProps) {
  const { language, isRtl, tr } = useLanguage();
  const isGenderUnlocked = useGenderPrivacyUnlocked();
  const toDigits = (val: number | string) => formatLocalizedDigits(val, language);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const today = useMemo(() => {
    const now = new Date();
    const gy = now.getFullYear();
    const gm = now.getMonth() + 1;
    const gd = now.getDate();
    return {
      shamsi: gregorianToJalali(gy, gm, gd),
      qamari: gregorianToHijri(gy, gm, gd),
    };
  }, []);

  const { todayEvents, monthEvents } = useMemo(() => {
    const allToday: AnniversaryEvent[] = [];
    const allMonth: AnniversaryEvent[] = [];

    const checkDate = (
      member: FamilyMember,
      raw: string | undefined,
      calendar: 'shamsi' | 'qamari',
      kind: 'birth' | 'memorial'
    ) => {
      if (!raw) return;
      const parsed = parseDateComponents(raw);
      if (!parsed || !parsed.hasMonth || !parsed.hasDay) return;

      const refYear = calendar === 'shamsi' ? today.shamsi.jy : today.qamari.hy;
      const refMonth = calendar === 'shamsi' ? today.shamsi.jm : today.qamari.hm;
      const refDay = calendar === 'shamsi' ? today.shamsi.jd : today.qamari.hd;

      if (parsed.month !== refMonth) return;

      const isExactToday = parsed.day === refDay;
      const monthLabel = calendar === 'shamsi' ? SHAMSI_MONTHS[parsed.month - 1] : QAMARI_MONTHS[parsed.month - 1];
      const calLabel = calendar === 'shamsi' ? 'شمسی' : 'قمری';
      const ev: AnniversaryEvent = {
        key: `${member.id}_${kind}_${calendar}`,
        member,
        kind,
        calendar,
        year: parsed.year,
        month: parsed.month,
        day: parsed.day,
        yearsAgo: Math.max(0, refYear - parsed.year),
        isExactToday,
        displayDate: `${toDigits(parsed.day)} ${monthLabel} ${toDigits(parsed.year)} (${calLabel})`,
      };

      if (isExactToday) allToday.push(ev);
      else allMonth.push(ev);
    };

    for (const m of Object.values(members)) {
      if (!m || !m.id) continue;
      if (isFemaleMemberLocked(m, members, isGenderUnlocked)) continue;
      // Avoid duplicate entry if both shamsi and qamari match for same member
      const birthShamsi = m.birthDateShamsi || (m.birthCalendarType !== 'qamari' && m.birthCalendarType !== 'gregorian' ? m.birthDate : undefined);
      const birthQamari = m.birthDateQamari || (m.birthCalendarType === 'qamari' ? m.birthDate : undefined);
      checkDate(m, birthShamsi, 'shamsi', 'birth');
      if (!birthShamsi) checkDate(m, birthQamari, 'qamari', 'birth');

      if (m.isDeceased) {
        const deathShamsi = m.deathDateShamsi || (m.deathCalendarType !== 'qamari' && m.deathCalendarType !== 'gregorian' ? m.deathDate : undefined);
        const deathQamari = m.deathDateQamari || (m.deathCalendarType === 'qamari' ? m.deathDate : undefined);
        checkDate(m, deathShamsi, 'shamsi', 'memorial');
        if (!deathShamsi) checkDate(m, deathQamari, 'qamari', 'memorial');
      }
    }

    allMonth.sort((a, b) => a.day - b.day);
    return { todayEvents: allToday, monthEvents: allMonth };
  }, [members, isGenderUnlocked, today]);

  const [scope, setScope] = useState<'today' | 'month'>(() => (todayEvents.length > 0 ? 'today' : 'month'));

  const visibleEvents = scope === 'today' ? todayEvents : [...todayEvents, ...monthEvents].slice(0, 8);

  const handleShareMemorial = async (ev: AnniversaryEvent) => {
    const name = getLocalizedMemberFullName(ev.member, language);
    const shareUrl = buildMemberShareUrl(ev.member, members, {
      isLocked: (m) => isFemaleMemberLocked(m, members, isGenderUnlocked),
    });
    const text =
      ev.kind === 'memorial'
        ? `یادبود و گرامیداشت یاد مرحوم ${name} (${ev.displayDate})؛ روحش شاد و یادش گرامی. لطفاً با قرائت فاتحه یاد ایشان را زنده نگه دارید.\n${shareUrl}`
        : `تبریک سالروز تولد ${name} (${ev.displayDate})؛ با آرزوی سلامتی و طول عمر باعزت.\n${shareUrl}`;

    try {
      if (navigator.share) {
        await navigator.share({ title: name, text, url: shareUrl });
        return;
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopiedKey(ev.key);
      window.setTimeout(() => setCopiedKey(null), 2200);
    } catch {}
  };

  return (
    <section
      className="rounded-3xl bg-white/75 dark:bg-slate-900/55 border border-stone-200/80 dark:border-slate-700/60 p-4 sm:p-5 space-y-4"
      id="on-this-day-widget"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-9 h-9 rounded-xl bg-[#1B4332]/10 dark:bg-emerald-500/15 flex items-center justify-center shrink-0">
            <Calendar className="w-4.5 h-4.5 text-[#1B4332] dark:text-emerald-400" />
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-extrabold text-natural-dark dark:text-slate-100 truncate">
              {tr('در چنین روزی', 'في مثل هذا اليوم', 'On This Day')}
            </h3>
            <p className="text-xs text-natural-sub truncate">
              {`${toDigits(today.shamsi.jd)} ${SHAMSI_MONTHS[today.shamsi.jm - 1]} ${toDigits(today.shamsi.jy)} · ${toDigits(today.qamari.hd)} ${QAMARI_MONTHS[today.qamari.hm - 1]} ${toDigits(today.qamari.hy)}`}
            </p>
          </div>
        </div>

        {/* Interactive segmented filter */}
        <div className="flex items-center gap-1 p-1 bg-stone-100/90 dark:bg-slate-800 rounded-xl">
          <button
            type="button"
            onClick={() => setScope('today')}
            className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
              scope === 'today'
                ? 'bg-white dark:bg-slate-900 text-[#1B4332] dark:text-amber-300 shadow-2xs'
                : 'text-stone-600 dark:text-slate-300 hover:text-stone-900'
            }`}
          >
            {tr('امروز', 'اليوم', 'Today')} ({toDigits(todayEvents.length)})
          </button>
          <button
            type="button"
            onClick={() => setScope('month')}
            className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
              scope === 'month'
                ? 'bg-white dark:bg-slate-900 text-[#1B4332] dark:text-amber-300 shadow-2xs'
                : 'text-stone-600 dark:text-slate-300 hover:text-stone-900'
            }`}
          >
            {tr('این ماه', 'هذا الشهر', 'This Month')} ({toDigits(todayEvents.length + monthEvents.length)})
          </button>
        </div>
      </div>

      {visibleEvents.length === 0 ? (
        <div className="py-6 text-center space-y-2">
          <p className="text-xs font-medium text-natural-sub">
            {scope === 'today'
              ? tr('امروز سالگرد تولد یا یادبود ثبت‌شده‌ای وجود ندارد.', 'لا توجد مناسبات مسجلة لهذا اليوم.', 'No recorded birthdays or memorials today.')
              : tr('برای این ماه تاریخ دقیق تولد یا درگذشتی ثبت نشده است.', 'لا توجد تواريخ مسجلة لهذا الشهر.', 'No exact dates recorded for this month.')}
          </p>
          {scope === 'today' && monthEvents.length > 0 && (
            <button
              type="button"
              onClick={() => setScope('month')}
              className="text-xs font-bold text-[#1B4332] dark:text-amber-300 hover:underline cursor-pointer"
            >
              {tr(`مشاهده ${toDigits(monthEvents.length)} مناسبت این ماه`, `عرض مناسبات هذا الشهر`, `View ${monthEvents.length} events this month`)}
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {visibleEvents.map((ev) => {
            const isCopied = copiedKey === ev.key;
            return (
              <div
                key={ev.key}
                className="flex items-center justify-between gap-2.5 p-3 rounded-2xl bg-stone-50/90 dark:bg-slate-800/55 border border-stone-200/70 dark:border-slate-700/50"
              >
                <button
                  type="button"
                  onClick={() => onSelectMember(ev.member.id)}
                  className={`flex items-center gap-3 min-w-0 flex-1 cursor-pointer ${isRtl ? 'text-right' : 'text-left'}`}
                >
                  <span className="w-10 h-10 rounded-xl bg-white dark:bg-slate-800 flex items-center justify-center shrink-0 overflow-hidden border border-stone-200/70 dark:border-slate-700">
                    {ev.member.avatar ? (
                      <img
                        src={ev.member.avatar}
                        alt={getLocalizedMemberFullName(ev.member, language)}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <User className="w-4.5 h-4.5 text-[#1B4332] dark:text-emerald-400" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-natural-dark dark:text-slate-100 truncate">
                      {getLocalizedMemberFullName(ev.member, language)}
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-natural-sub truncate mt-0.5 tabular-nums">
                      {ev.kind === 'memorial' ? (
                        <Heart className="w-3 h-3 text-[#9A6B2F] dark:text-amber-400 shrink-0" />
                      ) : (
                        <Cake className="w-3 h-3 text-[#1B4332] dark:text-emerald-400 shrink-0" />
                      )}
                      <span>
                        {ev.kind === 'memorial'
                          ? ev.yearsAgo > 0
                            ? tr(`${toDigits(ev.yearsAgo)} سال از درگذشت`, `ذكرى الوفاة`, `${ev.yearsAgo} yrs ago`)
                            : tr('سالگرد درگذشت', 'ذكرى الوفاة', 'Memorial')
                          : ev.member.isDeceased
                            ? tr('سالروز تولد', 'ذكرى الميلاد', 'Birth anniversary')
                            : ev.yearsAgo > 0
                              ? tr(`تولد ${toDigits(ev.yearsAgo)} سالگی`, `عيد ميلاد`, `${ev.yearsAgo}th birthday`)
                              : tr('تولد', 'ميلاد', 'Birthday')}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{ev.displayDate}</span>
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => handleShareMemorial(ev)}
                  className="min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center text-stone-600 dark:text-slate-300 hover:bg-stone-200/70 dark:hover:bg-slate-700 transition-colors cursor-pointer shrink-0"
                  title={
                    isCopied
                      ? tr('متن کپی شد', 'تم النسخ', 'Copied')
                      : ev.kind === 'memorial'
                        ? tr('اشتراک‌گذاری یادبود و فاتحه', 'مشاركة التذكير والدعاء', 'Share memorial')
                        : tr('اشتراک‌گذاری تبریک تولد', 'مشاركة التهنئة', 'Share birthday')
                  }
                >
                  {isCopied ? <Check className="w-4 h-4 text-[#1B4332] dark:text-emerald-400" /> : <Share2 className="w-4 h-4" />}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
