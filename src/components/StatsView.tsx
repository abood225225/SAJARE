/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { FamilyMember, AudioMemory } from '../types';
import {
  Users, Heart, Award, Sparkles, MapPin, Briefcase, Activity, BarChart2,
  Calendar, Cake, Gift, ChevronLeft, User, Flame, Clock, PartyPopper, Printer,
  Mic, Music, Search, PlayCircle, Volume2, Filter, Radio, Lock, KeyRound
} from 'lucide-react';
import { getAvatarConfig } from '../utils/layout';
import AudioPlayerWidget from './AudioPlayerWidget';
import { useLanguage } from '../utils/i18n';
import { formatLocalizedDigits, getLocalizedMemberFullName, getLocalizedText, matchesMemberLocalizedQuery } from '../utils/nameTransliteration';
import {
  useGenderPrivacyUnlocked,
  isFemaleMemberLocked,
  getDisplayMemberName,
  isMotherWithOutsideSpouse,
} from '../utils/genderPrivacy';
import { triggerScopedPrint } from '../utils/printManager';

const SHAMSI_MONTHS_I18N: Record<'fa' | 'ar' | 'en', string[]> = {
  fa: [
    'فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور',
    'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'
  ],
  ar: [
    'فروردين', 'أرديبهشت', 'خرداد', 'تير', 'مرداد', 'شهريور',
    'مهر', 'آبان', 'آذر', 'دي', 'بهمن', 'إسفند'
  ],
  en: [
    'Farvardin', 'Ordibehesht', 'Khordad', 'Tir', 'Mordad', 'Shahrivar',
    'Mehr', 'Aban', 'Azar', 'Dey', 'Bahman', 'Esfand'
  ],
};

interface StatsViewProps {
  members: Record<string, FamilyMember>;
  onSelectMember?: (id: string) => void;
  onPrintPDF?: () => void;
  isAuthenticated?: boolean;
  onRequestAdminAuth?: () => void;
}

interface MonthlyEvent {
  id: string;
  member: FamilyMember;
  type: 'birthday' | 'birthday_memorial' | 'death_anniversary';
  day: number;
  dayStr: string;
  monthName: string;
  year?: number;
  title: string;
  subtitle: string;
  ageOrYears?: number;
}

const normalizeDigits = (str: string) =>
  str.replace(/[۰-۹]/g, (w) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(w).toString())
     .replace(/[٠-٩]/g, (w) => '٠١٢٣٤٥٦٧٨٩'.indexOf(w).toString());

const getCurrentShamsiMonth = (lang: 'fa' | 'ar' | 'en') => {
  const monthNames = SHAMSI_MONTHS_I18N[lang];
  try {
    const formatter = new Intl.DateTimeFormat('en-US-u-ca-persian', {
      month: 'numeric',
      year: 'numeric'
    });
    const parts = formatter.formatToParts(new Date());
    const mPart = parts.find((p) => p.type === 'month');
    const yPart = parts.find((p) => p.type === 'year');
    const m = mPart ? parseInt(mPart.value, 10) : 5;
    const y = yPart ? parseInt(yPart.value, 10) : 1405;
    return {
      monthNum: m >= 1 && m <= 12 ? m : 5,
      monthName: monthNames[(m >= 1 && m <= 12 ? m : 5) - 1],
      currentYear: y
    };
  } catch (e) {
    return { monthNum: 5, monthName: monthNames[4], currentYear: 1405 };
  }
};

export default function StatsView({
  members,
  onSelectMember,
  onPrintPDF,
  isAuthenticated = false,
  onRequestAdminAuth,
}: StatsViewProps) {
  const { language, dir, isRtl, tr } = useLanguage();
  const list = Object.values(members);
  const privacyUnlocked = useGenderPrivacyUnlocked();

  const currentMonthInfo = useMemo(() => getCurrentShamsiMonth(language), [language]);
  const [selectedMonth, setSelectedMonth] = useState<number>(currentMonthInfo.monthNum);

  // Audio Archive states
  const [audioFilter, setAudioFilter] = useState<'all' | 'living' | 'deceased'>('all');
  const [audioSearchQuery, setAudioSearchQuery] = useState('');

  // Extract all audio memories across all members
  const allAudioList = useMemo(() => {
    const res: { audio: AudioMemory; member: FamilyMember }[] = [];
    list.forEach((m) => {
      if (m.audioMemories && m.audioMemories.length > 0) {
        m.audioMemories.forEach((aud) => {
          res.push({ audio: aud, member: m });
        });
      }
    });
    return res;
  }, [list]);

  // Filtered audio memories
  const filteredAudioList = useMemo(() => {
    return allAudioList.filter(({ audio, member }) => {
      if (audioFilter === 'living' && member.isDeceased) return false;
      if (audioFilter === 'deceased' && !member.isDeceased) return false;
      if (audioSearchQuery.trim()) {
        const q = audioSearchQuery.trim().toLowerCase();
        const audioTitle = (audio.title || '').toLowerCase();
        const audioDesc = (audio.description || '').toLowerCase();
        if (isFemaleMemberLocked(member, members, privacyUnlocked)) {
          return audioTitle.includes(q) || audioDesc.includes(q);
        }
        const memberName = `${member.firstName} ${member.lastName}`.toLowerCase();
        const father = member.fatherId && members ? members[member.fatherId] : null;
        const fatherFirst =
          father && !isFemaleMemberLocked(father, members, privacyUnlocked)
            ? (father.firstName || '').toLowerCase()
            : '';
        const fatherSon = fatherFirst ? `فرزند ${fatherFirst}` : '';
        return (
          memberName.includes(q) ||
          fatherFirst.includes(q) ||
          fatherSon.includes(q) ||
          audioTitle.includes(q) ||
          audioDesc.includes(q) ||
          matchesMemberLocalizedQuery(member, q, members)
        );
      }
      return true;
    });
  }, [allAudioList, audioFilter, audioSearchQuery, members, privacyUnlocked]);

  // Compute stats safely
  const stats = useMemo(() => {
    const total = list.length;
    if (total === 0) return null;

    let livingCount = 0;
    let deceasedCount = 0;
    let maleCount = 0;
    let femaleCount = 0;
    let otherGenderCount = 0;
    
    let lifespanSum = 0;
    let lifespanCount = 0;

    const locations: Record<string, number> = {};
    const occupations: Record<string, number> = {};

    list.forEach((m) => {
      // Living vs Deceased
      if (m.isDeceased) {
        deceasedCount++;
        if (m.birthDate && m.deathDate) {
          const birthYear = parseInt(normalizeDigits(m.birthDate.split('/')[0]), 10);
          const deathYear = parseInt(normalizeDigits(m.deathDate.split('/')[0]), 10);
          if (!isNaN(birthYear) && !isNaN(deathYear) && deathYear >= birthYear) {
            lifespanSum += (deathYear - birthYear);
            lifespanCount++;
          }
        }
      } else {
        livingCount++;
      }

      // Gender
      if (m.gender === 'male') maleCount++;
      else if (m.gender === 'female') femaleCount++;
      else otherGenderCount++;

      // Locations (Birth Place)
      if (m.birthPlace) {
        locations[m.birthPlace] = (locations[m.birthPlace] || 0) + 1;
      }

      // Occupations
      if (m.occupation) {
        occupations[m.occupation] = (occupations[m.occupation] || 0) + 1;
      }
    });

    const totalLocationsCount = Object.keys(locations).length;
    const totalOccupationsCount = Object.keys(occupations).length;

    const topLocations = Object.entries(locations)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    const topOccupations = Object.entries(occupations)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    // Deep Analytics: Decades, Migration, and Generational Fertility
    const decadesMap: Record<number, number> = {};
    const migrations: Record<string, number> = {};
    const parentChildMap: Record<string, number> = {};

    list.forEach((m) => {
      if (m.fatherId) parentChildMap[m.fatherId] = (parentChildMap[m.fatherId] || 0) + 1;
      if (m.motherId) parentChildMap[m.motherId] = (parentChildMap[m.motherId] || 0) + 1;

      if (m.birthDate) {
        const y = parseInt(normalizeDigits(m.birthDate.split('/')[0]), 10);
        if (!isNaN(y) && y >= 1250 && y <= 1410) {
          const dec = Math.floor(y / 10) * 10;
          decadesMap[dec] = (decadesMap[dec] || 0) + 1;
        }
      }

      if (m.birthPlace && m.currentResidence && m.birthPlace !== m.currentResidence) {
        const route = `${getLocalizedText(m.birthPlace, language)} ${tr('به', 'إلى', '→')} ${getLocalizedText(m.currentResidence, language)}`;
        migrations[route] = (migrations[route] || 0) + 1;
      }
    });

    const parentsWithChildren = Object.values(parentChildMap);
    const avgChildrenPerParent = parentsWithChildren.length > 0
      ? (parentsWithChildren.reduce((a, b) => a + b, 0) / parentsWithChildren.length).toFixed(1)
      : '0';

    const sortedDecades = Object.entries(decadesMap)
      .map(([dec, cnt]) => ({ decade: parseInt(dec, 10), count: cnt }))
      .sort((a, b) => a.decade - b.decade);

    const topMigrations = Object.entries(migrations)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    const avgLifespan = lifespanCount > 0 ? Math.round(lifespanSum / lifespanCount) : 0;

    return {
      total,
      livingCount,
      deceasedCount,
      maleCount,
      femaleCount,
      otherGenderCount,
      avgLifespan,
      totalLocationsCount,
      totalOccupationsCount,
      topLocations,
      topOccupations,
      sortedDecades,
      avgChildrenPerParent,
      topMigrations,
    };
  }, [list, language, tr]);

  // Compute monthly events
  const monthlyEvents = useMemo(() => {
    const events: MonthlyEvent[] = [];
    const targetMonth = selectedMonth;
    const monthName = SHAMSI_MONTHS_I18N[language][targetMonth - 1];
    const currentYear = currentMonthInfo.currentYear;

    list.forEach((m) => {
      const isMaskedFemale = isFemaleMemberLocked(m, members, privacyUnlocked);
      const displayName = isMaskedFemale
        ? getDisplayMemberName(
            m,
            members,
            privacyUnlocked,
            language,
            isMotherWithOutsideSpouse(m, members) ? 'mother' : 'lady',
            true
          )
        : getLocalizedMemberFullName(m, language);

      // 1. Check birthDate
      if (m.birthDate) {
        const normalized = normalizeDigits(m.birthDate.trim());
        const parts = normalized.split(/[/.-]/);
        if (parts.length >= 2) {
          let yearNum = parts.length >= 3 ? parseInt(parts[0], 10) : undefined;
          let monthNum = parts.length >= 3 ? parseInt(parts[1], 10) : parseInt(parts[0], 10);
          let dayNum = parts.length >= 3 ? parseInt(parts[2], 10) : parseInt(parts[1], 10);

          if (monthNum === targetMonth && !isNaN(dayNum)) {
            if (m.isDeceased) {
              events.push({
                id: `bday-mem-${m.id}`,
                member: m,
                type: 'birthday_memorial',
                day: dayNum,
                dayStr: formatLocalizedDigits(dayNum, language),
                monthName,
                year: yearNum,
                title: tr(`یادبود ولادت ${displayName}`, `ذكرى ميلاد ${displayName}`, `Birth Memorial of ${displayName}`),
                subtitle: yearNum ? tr(`متولد ${formatLocalizedDigits(yearNum, language)}`, `مواليد ${formatLocalizedDigits(yearNum, language)}`, `Born ${formatLocalizedDigits(yearNum, language)}`) : tr('یادش گرامی', 'ذكرى خالدة', 'Remembered with honor'),
              });
            } else {
              const age = yearNum && !isNaN(yearNum) && currentYear >= yearNum ? currentYear - yearNum : undefined;
              events.push({
                id: `bday-${m.id}`,
                member: m,
                type: 'birthday',
                day: dayNum,
                dayStr: formatLocalizedDigits(dayNum, language),
                monthName,
                year: yearNum,
                ageOrYears: age,
                title: tr(`تولد ${displayName}`, `عيد ميلاد ${displayName}`, `Birthday of ${displayName}`),
                subtitle: age !== undefined
                  ? tr(`${formatLocalizedDigits(age, language)} ساله می‌شود`, `يبلغ ${formatLocalizedDigits(age, language)} عاماً`, `Turns ${formatLocalizedDigits(age, language)}`)
                  : tr('سالروز ولادت مبارک', 'كل عام وأنتم بخير', 'Happy Birthday'),
              });
            }
          }
        }
      }

      // 2. Check deathDate
      if (m.isDeceased && m.deathDate) {
        const normalized = normalizeDigits(m.deathDate.trim());
        const parts = normalized.split(/[/.-]/);
        if (parts.length >= 2) {
          let yearNum = parts.length >= 3 ? parseInt(parts[0], 10) : undefined;
          let monthNum = parts.length >= 3 ? parseInt(parts[1], 10) : parseInt(parts[0], 10);
          let dayNum = parts.length >= 3 ? parseInt(parts[2], 10) : parseInt(parts[1], 10);

          if (monthNum === targetMonth && !isNaN(dayNum)) {
            const yearsPassed = yearNum && !isNaN(yearNum) && currentYear >= yearNum ? currentYear - yearNum : undefined;
            events.push({
              id: `death-anniv-${m.id}`,
              member: m,
              type: 'death_anniversary',
              day: dayNum,
              dayStr: formatLocalizedDigits(dayNum, language),
              monthName,
              year: yearNum,
              ageOrYears: yearsPassed,
              title: tr(`سالگرد درگذشت ${displayName}`, `ذكرى وفاة ${displayName}`, `Memorial of ${displayName}`),
              subtitle: yearsPassed !== undefined
                ? tr(`${formatLocalizedDigits(yearsPassed, language)}مین سالگرد`, `الذكرى الـ ${formatLocalizedDigits(yearsPassed, language)}`, `${formatLocalizedDigits(yearsPassed, language)}th Anniversary`)
                : tr('روحش شاد و یادش گرامی', 'رحمه الله وطيب ثراه', 'May their memory be blessed'),
            });
          }
        }
      }
    });

    return events.sort((a, b) => a.day - b.day);
  }, [list, selectedMonth, currentMonthInfo, language, privacyUnlocked, members, tr]);

  if (!stats) {
    return (
      <div className={`flex-1 flex flex-col items-center justify-center p-6 text-natural-sub ${isRtl ? 'text-right' : 'text-left'}`} id="stats-empty" dir={dir}>
        <Activity className="w-12 h-12 text-primary/60 mb-2" />
        <h3 className="font-bold">{tr('اطلاعاتی موجود نیست', 'لا توجد بيانات متاحة', 'No Data Available')}</h3>
        <p className="text-xs">{tr('عضو جدیدی به شجره‌نامه اضافه کنید تا تحلیل آماری نمایش داده شود.', 'أضف عضواً جديداً إلى الشجرة لعرض التحليلات الإحصائية.', 'Add members to the family tree to view analytics.')}</p>
      </div>
    );
  }

  // Calculate percentages
  const malePercent = Math.round((stats.maleCount / stats.total) * 100);
  const femalePercent = Math.round((stats.femaleCount / stats.total) * 100);
  const otherPercent = Math.round((stats.otherGenderCount / stats.total) * 100);

  const livingPercent = Math.round((stats.livingCount / stats.total) * 100);
  const deceasedPercent = Math.round((stats.deceasedCount / stats.total) * 100);

  const selectedMonthName = SHAMSI_MONTHS_I18N[language][selectedMonth - 1];
  const isCurrentMonth = selectedMonth === currentMonthInfo.monthNum;

  return (
    <div className={`flex-1 overflow-y-auto p-4 sm:p-6 space-y-6 ${isRtl ? 'text-right' : 'text-left'} text-natural-text`} id="stats-view-root" dir={dir}>
      {/* Header */}
      <div className="border-b border-natural-border pb-5 flex flex-wrap items-center justify-between gap-3" id="stats-header">
        <div>
          <h2 className="text-xl font-bold text-natural-dark flex items-center gap-2 justify-start">
            <BarChart2 className="w-5 h-5 text-primary" />
            <span>{tr('آمار و گزارش‌های شجره‌نامه', 'إحصاءات وتقارير شجرة العائلة', 'Family Tree Statistics & Analytics')}</span>
          </h2>
          <p className="text-xs text-natural-text/90 mt-1">{tr('نگاه کلی تحلیلی به ریشه‌ها، وقایع خانوادگی، پراکندگی جغرافیایی، و مشخصات کلی خاندان شما', 'نظرة تحليلية شاملة على الجذور، المناسبات العائلية، التوزيع الجغرافي وبيانات العائلة', 'Comprehensive overview of lineage roots, events, geographic spread, and demographics')}</p>
        </div>
        <button
          type="button"
          onClick={() => triggerScopedPrint('stats', { size: 'A4 portrait', margin: '10mm' }, 180)}
          className="print-hide px-3.5 py-2 bg-primary hover:bg-primary-hover text-white rounded-xl text-xs font-black flex items-center gap-1.5 shadow-xs transition-all cursor-pointer active:scale-95"
          id="btn-print-stats-report"
        >
          <Printer className="w-4 h-4" />
          <span>{tr('چاپ گزارش آماری', 'طباعة التقرير الإحصائي', 'Print Statistics Report')}</span>
        </button>
      </div>

      {/* Bento-grid Analytics */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4" id="stats-bento-grid">
        {/* Metric 1: Total population */}
        <div className="traditional-card p-5 rounded-2xl flex items-center gap-4 hover:-translate-y-1 transition-transform duration-300" id="stat-total-population">
          <div className="p-3 bg-primary/10 rounded-xl text-primary shrink-0">
            <Users className="w-6 h-6 animate-pulse" />
          </div>
          <div>
            <span className="text-[11px] font-bold text-natural-sub block uppercase">{tr('جمعیت کل خاندان', 'إجمالي أفراد العائلة', 'Total Family Members')}</span>
            <span className="text-3xl font-black text-natural-dark font-display">{formatLocalizedDigits(stats.total, language)} <span className="text-sm font-sans font-bold text-natural-sub">{tr('نفر', 'فرداً', 'members')}</span></span>
          </div>
        </div>

        {/* Metric 2: Average lifespan */}
        <div className="traditional-card p-5 rounded-2xl flex items-center gap-4 hover:-translate-y-1 transition-transform duration-300" id="stat-avg-lifespan">
          <div className="p-3 bg-rose-400/10 rounded-xl text-rose-500 shrink-0">
            <Heart className="w-6 h-6" />
          </div>
          <div>
            <span className="text-[11px] font-bold text-natural-sub block uppercase">{tr('میانگین طول عمر', 'متوسط العمر', 'Average Lifespan')}</span>
            <span className="text-3xl font-black text-natural-dark font-display">
              {stats.avgLifespan > 0 ? (
                <>
                  {formatLocalizedDigits(stats.avgLifespan, language)}{' '}
                  <span className="text-sm font-sans font-bold text-natural-sub">{tr('سال', 'سنة', 'yrs')}</span>
                </>
              ) : (
                <span className="text-lg font-sans font-bold text-natural-sub">—</span>
              )}
            </span>
          </div>
        </div>

        {/* Metric 3: Birthplaces count */}
        <div className="traditional-card p-5 rounded-2xl flex items-center gap-4 hover:-translate-y-1 transition-transform duration-300" id="stat-total-cities">
          <div className="p-3 bg-sky-400/10 rounded-xl text-sky-500 shrink-0">
            <MapPin className="w-6 h-6" />
          </div>
          <div>
            <span className="text-[11px] font-bold text-natural-sub block uppercase">{tr('شهرهای محل تولد', 'مدن الميلاد', 'Birthplace Cities')}</span>
            <span className="text-3xl font-black text-natural-dark font-display">{formatLocalizedDigits(stats.totalLocationsCount, language)} <span className="text-sm font-sans font-bold text-natural-sub">{tr('شهر', 'مدينة', 'cities')}</span></span>
          </div>
        </div>

        {/* Metric 4: Active professions */}
        <div className="traditional-card p-5 rounded-2xl flex items-center gap-4 hover:-translate-y-1 transition-transform duration-300" id="stat-active-professions">
          <div className="p-3 bg-primary/10 rounded-xl text-primary shrink-0">
            <Briefcase className="w-6 h-6" />
          </div>
          <div>
            <span className="text-[11px] font-bold text-natural-sub block uppercase">{tr('تنوع مشاغل موجود', 'تنوع المهن', 'Professions Diversity')}</span>
            <span className="text-3xl font-black text-natural-dark font-display">{formatLocalizedDigits(stats.totalOccupationsCount, language)} <span className="text-sm font-sans font-bold text-natural-sub">{tr('شغل', 'مهنة', 'roles')}</span></span>
          </div>
        </div>
      </div>

      {/* Upcoming Family Events Section */}
      <div className="bg-white/80 backdrop-blur-md border border-natural-border rounded-2xl p-5 shadow-xs space-y-4" id="stats-panel-monthly-events">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-natural-border/70 pb-3.5">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 bg-amber-500/10 text-amber-700 rounded-xl flex items-center justify-center shrink-0">
              <Cake className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-natural-dark text-sm sm:text-base flex items-center gap-2">
                <span>{tr(`وقایع و مناسبت‌های پیش‌رو (${selectedMonthName})`, `مناسبات وأحداث الشهر (${selectedMonthName})`, `Monthly Family Events (${selectedMonthName})`)}</span>
                {isCurrentMonth && (
                  <span className="bg-emerald-100 text-emerald-800 border border-emerald-300 text-[10px] px-2 py-0.5 rounded-full font-bold">
                    {tr('ماه جاری', 'الشهر الحالي', 'Current Month')}
                  </span>
                )}
              </h3>
              <p className="text-[11px] text-natural-sub mt-0.5">
                {tr(`لیست رویدادها، تولدها و سالگردهای اعضای خاندان در ماه ${selectedMonthName}`, `قائمة أعياد الميلاد وذكريات أفراد العائلة في شهر ${selectedMonthName}`, `Birthdays and memorials for family members in ${selectedMonthName}`)}
              </p>
            </div>
          </div>

          {/* Month Switcher Controls */}
          <div className="flex items-center gap-2 self-start sm:self-auto">
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(parseInt(e.target.value, 10))}
              className="bg-natural-footer/40 border border-natural-border rounded-xl px-3 py-1.5 text-xs font-bold text-natural-dark cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/40"
              id="select-events-month"
            >
              {SHAMSI_MONTHS_I18N[language].map((mName, idx) => {
                const mNum = idx + 1;
                return (
                  <option key={mNum} value={mNum}>
                    {mName} {mNum === currentMonthInfo.monthNum ? `(${tr('ماه جاری', 'الشهر الحالي', 'Current')})` : ''}
                  </option>
                );
              })}
            </select>

            {!isCurrentMonth && (
              <button
                type="button"
                onClick={() => setSelectedMonth(currentMonthInfo.monthNum)}
                className="bg-primary/10 hover:bg-primary/20 text-primary border border-primary/30 rounded-xl px-2.5 py-1.5 text-xs font-bold transition-all cursor-pointer"
                id="btn-goto-current-month"
              >
                {tr('ماه جاری', 'الشهر الحالي', 'Current Month')}
              </button>
            )}
          </div>
        </div>

        {/* Event List */}
        {monthlyEvents.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5" id="monthly-events-grid">
            {monthlyEvents.map((evt) => {
              const { member } = evt;
              const isMaskedFemale = isFemaleMemberLocked(member, members, privacyUnlocked);
              const memberDisplayName = isMaskedFemale
                ? getDisplayMemberName(
                    member,
                    members,
                    privacyUnlocked,
                    language,
                    isMotherWithOutsideSpouse(member, members) ? 'mother' : 'lady',
                    true
                  )
                : getLocalizedMemberFullName(member, language);

              let badgeStyle = 'bg-emerald-50 text-emerald-800 border-emerald-200';
              let badgeIcon = <Cake className="w-3.5 h-3.5 text-emerald-600 shrink-0" />;

              if (evt.type === 'birthday_memorial') {
                badgeStyle = 'bg-amber-50 text-amber-800 border-amber-200';
                badgeIcon = <Sparkles className="w-3.5 h-3.5 text-amber-600 shrink-0" />;
              } else if (evt.type === 'death_anniversary') {
                badgeStyle = 'bg-rose-50 text-rose-800 border-rose-200';
                badgeIcon = <Flame className="w-3.5 h-3.5 text-rose-600 shrink-0" />;
              }

              return (
                <div
                  key={evt.id}
                  onClick={() => onSelectMember && onSelectMember(member.id)}
                  className="bg-white hover:bg-natural-footer/30 border border-natural-border/80 rounded-xl p-3 flex items-center justify-between gap-3 shadow-2xs hover:shadow-md hover:-translate-y-0.5 transition-all cursor-pointer group"
                  id={`event-card-${evt.id}`}
                >
                  <div className="flex items-center gap-3">
                    {/* Day Square Badge */}
                    <div className="w-11 h-11 bg-primary/10 text-primary border border-primary/20 rounded-xl flex flex-col items-center justify-center shrink-0">
                      <span className="text-xs font-black font-display leading-none">{evt.dayStr}</span>
                      <span className="text-[9px] font-bold text-natural-sub mt-0.5">{evt.monthName}</span>
                    </div>

                    {/* Member Info */}
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-bold text-natural-dark truncate group-hover:text-primary transition-colors">
                          {memberDisplayName}
                        </span>
                        {(() => {
                          const father = member.fatherId && members ? members[member.fatherId] : null;
                          if (father && father.firstName && !isFemaleMemberLocked(father, members, privacyUnlocked)) {
                            return (
                              <span className="text-[9.5px] font-bold text-emerald-800 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 shrink-0">
                                {tr('فرزند', 'نجل/بنت', 'Child of')} {getLocalizedText(language === 'en' && father.firstNameEn ? father.firstNameEn : language === 'ar' && father.firstNameAr ? father.firstNameAr : father.firstName, language)}
                              </span>
                            );
                          }
                          return null;
                        })()}
                      </div>
                      <p className="text-[11px] text-natural-sub truncate mt-0.5">
                        {evt.title}
                      </p>
                    </div>
                  </div>

                  {/* Right Event Badge */}
                  <div className="flex flex-col items-end shrink-0">
                    <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-lg border ${badgeStyle}`}>
                      {badgeIcon}
                      <span>{evt.subtitle}</span>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="bg-natural-footer/20 border border-dashed border-natural-border/70 rounded-xl p-6 text-center text-natural-sub space-y-2" id="monthly-events-empty">
            <PartyPopper className="w-8 h-8 text-natural-sub/60 mx-auto" />
            <p className="text-xs font-bold text-natural-dark">
              {tr(`هیچ مناسبت ثبتی برای ماه ${selectedMonthName} یافت نشد.`, `لا توجد مناسبات مسجلة لشهر ${selectedMonthName}.`, `No recorded events found for ${selectedMonthName}.`)}
            </p>
            <p className="text-[11px]">
              {tr('می‌توانید با انتخاب ماه‌های دیگر از منوی بالای این کادر، مناسبت‌های کل سال را بررسی کنید.', 'يمكنك اختيار أشهر أخرى من القائمة أعلاه لاستعراض جميع مناسبات السنة.', 'Select another month from the menu above to inspect events throughout the year.')}
            </p>
          </div>
        )}
      </div>

      {/* Voice Recordings & Audio Archive Section */}
      <div className="bg-white/80 backdrop-blur-md border border-natural-border rounded-2xl p-5 shadow-xs space-y-4" id="stats-panel-audio-archive">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-natural-border/70 pb-3.5">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 bg-primary/10 text-primary rounded-xl flex items-center justify-center shrink-0 shadow-2xs">
              <Mic className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-extrabold text-natural-dark text-sm sm:text-base">
                  {tr('آرشیو و پخش فایل‌ها و خاطرات صوتی خاندان', 'أرشيف وتشغيل الذكريات والتسجيلات الصوتية للعائلة', 'Family Voice & Audio Memories Archive')}
                </h3>
                <span className="bg-primary/10 text-primary border border-primary/25 text-[11px] px-2.5 py-0.5 rounded-full font-black">
                  {formatLocalizedDigits(allAudioList.length, language)} {tr('فایل صوتی', 'ملف صوتي', 'audio files')}
                </span>
              </div>
              <p className="text-[11px] text-natural-sub mt-0.5">
                {tr('مجموعه پیام‌ها، خاطرات و صداهای ماندگار اعضای خاندان همراه با قابلیت پخش و جستجوی لحظه‌ای', 'مجموعة الرسائل والذكريات والأصوات الخالدة لأفراد العائلة مع التشغيل والبحث الفوري', 'Collection of family voice messages and memories with instant playback and search')}
              </p>
            </div>
          </div>

          {/* Filter & Search Bar */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center bg-natural-footer/40 p-1 rounded-xl border border-natural-border/60 text-xs">
              <button
                type="button"
                onClick={() => setAudioFilter('all')}
                className={`px-3 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                  audioFilter === 'all'
                    ? 'bg-primary text-white shadow-2xs'
                    : 'text-natural-sub hover:text-natural-dark'
                }`}
              >
                {tr('همه', 'الكل', 'All')} ({formatLocalizedDigits(allAudioList.length, language)})
              </button>
              <button
                type="button"
                onClick={() => setAudioFilter('living')}
                className={`px-3 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                  audioFilter === 'living'
                    ? 'bg-primary text-white shadow-2xs'
                    : 'text-natural-sub hover:text-natural-dark'
                }`}
              >
                {tr('در قید حیات', 'على قيد الحياة', 'Living')} ({formatLocalizedDigits(allAudioList.filter(a => !a.member.isDeceased).length, language)})
              </button>
              <button
                type="button"
                onClick={() => setAudioFilter('deceased')}
                className={`px-3 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                  audioFilter === 'deceased'
                    ? 'bg-primary text-white shadow-2xs'
                    : 'text-natural-sub hover:text-natural-dark'
                }`}
              >
                {tr('یادبود درگذشتگان', 'ذكرى المتوفين', 'Memorial')} ({formatLocalizedDigits(allAudioList.filter(a => a.member.isDeceased).length, language)})
              </button>
            </div>

            {/* Search Input */}
            <div className="relative min-w-[160px] sm:w-48">
              <Search className={`w-3.5 h-3.5 text-natural-sub absolute ${isRtl ? 'right-3' : 'left-3'} top-1/2 -translate-y-1/2`} />
              <input
                type="text"
                value={audioSearchQuery}
                onChange={(e) => setAudioSearchQuery(e.target.value)}
                placeholder={tr('جستجوی گوینده یا عنوان...', 'ابحث عن المتحدث أو العنوان...', 'Search speaker or title...')}
                className={`w-full ${isRtl ? 'pr-8 pl-3' : 'pl-8 pr-3'} py-1.5 bg-white border border-natural-border rounded-xl text-xs text-natural-dark focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary`}
              />
            </div>
          </div>
        </div>

        {/* Audio Recordings Content */}
        {filteredAudioList.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1" id="audio-archive-grid">
            {filteredAudioList.map(({ audio, member }) => (
              <AudioPlayerWidget
                key={audio.id}
                audio={audio}
                member={member}
                allMembers={members}
                onSelectMember={onSelectMember}
                variant="card"
              />
            ))}
          </div>
        ) : (
          <div className="bg-natural-footer/20 border border-dashed border-natural-border/70 rounded-2xl p-7 text-center text-natural-sub space-y-2.5" id="audio-archive-empty">
            <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto">
              <Music className="w-6 h-6" />
            </div>
            {allAudioList.length === 0 ? (
              <>
                <h4 className="text-sm font-bold text-natural-dark">
                  {tr('هنوز فایل یا خاطره صوتی برای اعضای خاندان ثبت نشده است', 'لم يتم تسجيل أي ملفات أو ذكريات صوتية بعد', 'No audio recordings uploaded yet')}
                </h4>
                <p className="text-xs text-natural-sub max-w-md mx-auto leading-relaxed">
                  {tr('می‌توانید با باز کردن کارت هر شخص در شجره‌نامه یا از طریق بخش مدیریت، با استفاده از میکروفون صدای او را ضبط نموده یا فایل صوتی (MP3/WAV) آپلود فرمایید.', 'يمكنك فتح بطاقة أي فرد في الشجرة أو من قسم الإدارة لتسجيل صوته أو رفع ملف صوتي (MP3/WAV).', 'Open any member profile or management panel to record a voice memo or upload MP3/WAV audio.')}
                </p>
              </>
            ) : (
              <>
                <h4 className="text-sm font-bold text-natural-dark">
                  {tr('فایل صوتی مطابق با جستجوی شما یافت نشد', 'لم يتم العثور على ملف صوتي مطابق لبحثك', 'No matching audio files found')}
                </h4>
                <p className="text-xs text-natural-sub">
                  {tr('لطفاً فیلترها یا عبارت جستجو شده را تغییر دهید.', 'يرجى تغيير الفلاتر أو عبارة البحث.', 'Try changing your filters or search term.')}
                </p>
              </>
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6" id="stats-visual-grids">
        
        {/* Gender Demographics Panel */}
        <div className="bg-white/60 backdrop-blur-sm border border-natural-border rounded-2xl p-5 shadow-xs space-y-4" id="stats-panel-gender">
          <h3 className="font-bold text-natural-dark text-sm border-b border-natural-border pb-3">{tr('ترکیب جنسیت اعضا', 'توزيع الأعضاء حسب الجنس', 'Gender Demographics')}</h3>
          
          <div className="space-y-4" id="gender-meters">
            {/* Male meter */}
            <div className="space-y-1" id="gender-meter-male">
              <div className="flex justify-between text-xs font-bold">
                <span className="text-primary">{tr('مرد', 'ذكر', 'Male')} ({formatLocalizedDigits(stats.maleCount, language)} {tr('نفر', 'فرد', '')})</span>
                <span className="text-natural-sub">{formatLocalizedDigits(malePercent, language)}%</span>
              </div>
              <div className="w-full bg-natural-footer/50 h-2.5 rounded-full overflow-hidden border border-natural-border/20">
                <div className="bg-primary h-full rounded-full transition-all duration-500" style={{ width: `${malePercent}%` }} />
              </div>
            </div>

            {/* Female meter */}
            <div className="space-y-1" id="gender-meter-female">
              <div className="flex justify-between text-xs font-bold">
                <span className="text-[#4A3728]">{tr('زن', 'أنثى', 'Female')} ({formatLocalizedDigits(stats.femaleCount, language)} {tr('نفر', 'فرد', '')})</span>
                <span className="text-natural-sub">{formatLocalizedDigits(femalePercent, language)}%</span>
              </div>
              <div className="w-full bg-natural-footer/50 h-2.5 rounded-full overflow-hidden border border-natural-border/20">
                <div className="bg-[#C3A18C] h-full rounded-full transition-all duration-500" style={{ width: `${femalePercent}%` }} />
              </div>
            </div>

            {/* Other meter (if exists) */}
            {stats.otherGenderCount > 0 && (
              <div className="space-y-1" id="gender-meter-other">
                <div className="flex justify-between text-xs font-bold">
                  <span className="text-natural-sub">{tr('سایر', 'آخر', 'Other')} ({formatLocalizedDigits(stats.otherGenderCount, language)} {tr('نفر', 'فرد', '')})</span>
                  <span className="text-natural-sub">{formatLocalizedDigits(otherPercent, language)}%</span>
                </div>
                <div className="w-full bg-natural-footer/50 h-2.5 rounded-full overflow-hidden border border-natural-border/20">
                  <div className="bg-[#5C4D42] h-full rounded-full transition-all duration-500" style={{ width: `${otherPercent}%` }} />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Life Status Demographics Panel */}
        <div className="bg-white/60 backdrop-blur-sm border border-natural-border rounded-2xl p-5 shadow-xs space-y-4" id="stats-panel-status">
          <h3 className="font-bold text-natural-dark text-sm border-b border-natural-border pb-3">{tr('وضعیت حیات اعضای خانواده', 'الحالة الاجتماعية والحياتية', 'Living vs. Deceased Status')}</h3>
          
          <div className="space-y-4" id="status-meters">
            {/* Living members meter */}
            <div className="space-y-1" id="status-meter-living">
              <div className="flex justify-between text-xs font-bold">
                <span className="text-primary">{tr('در قید حیات', 'على قيد الحياة', 'Living')} ({formatLocalizedDigits(stats.livingCount, language)} {tr('نفر', 'فرد', '')})</span>
                <span className="text-natural-sub">{formatLocalizedDigits(livingPercent, language)}%</span>
              </div>
              <div className="w-full bg-natural-footer/50 h-2.5 rounded-full overflow-hidden border border-natural-border/20">
                <div className="bg-primary h-full rounded-full transition-all duration-500" style={{ width: `${livingPercent}%` }} />
              </div>
            </div>

            {/* Deceased members meter */}
            <div className="space-y-1" id="status-meter-deceased">
              <div className="flex justify-between text-xs font-bold">
                <span className="text-natural-sub">{tr('درگذشته', 'متوفى', 'Deceased')} ({formatLocalizedDigits(stats.deceasedCount, language)} {tr('نفر', 'فرد', '')})</span>
                <span className="text-natural-sub">{formatLocalizedDigits(deceasedPercent, language)}%</span>
              </div>
              <div className="w-full bg-natural-footer/50 h-2.5 rounded-full overflow-hidden border border-natural-border/20">
                <div className="bg-natural-sub/60 h-full rounded-full transition-all duration-500" style={{ width: `${deceasedPercent}%` }} />
              </div>
            </div>
          </div>
        </div>

        {/* Geographic Distribution Panel */}
        <div className="bg-white/60 backdrop-blur-sm border border-natural-border rounded-2xl p-5 shadow-xs space-y-4" id="stats-panel-locations">
          <h3 className="font-bold text-natural-dark text-sm border-b border-natural-border pb-3">{tr('خاستگاه جغرافیایی خاندان (محل تولد)', 'الأصول الجغرافية للعائلة (مكان الميلاد)', 'Geographic Origins (Birthplaces)')}</h3>
          
          {stats.topLocations.length > 0 ? (
            <div className="space-y-3.5" id="locations-rank-list">
              {stats.topLocations.map(([city, count], idx) => {
                const percent = Math.round((count / stats.total) * 100);
                return (
                  <div key={city} className="flex items-center justify-between text-xs font-bold" id={`location-item-${city}`}>
                    <div className="flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-natural-footer text-natural-sub border border-natural-border/30 font-bold flex items-center justify-center text-[10px]">
                        {formatLocalizedDigits(idx + 1, language)}
                      </span>
                      <span className="text-natural-dark font-bold">{getLocalizedText(city, language)}</span>
                    </div>
                    <div className="flex items-center gap-3 w-40 justify-end">
                      <div className="w-24 bg-natural-footer/50 h-1.5 rounded-full overflow-hidden">
                        <div className="bg-[#5C4D42] h-full rounded-full" style={{ width: `${percent}%` }} />
                      </div>
                      <span className="text-natural-sub font-mono text-[10px] w-12 text-end">{formatLocalizedDigits(count, language)} {tr('نفر', 'فرد', '')}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-natural-sub py-6 text-center">{tr('اطلاعاتی از محل تولد اعضا ثبت نشده است.', 'لا توجد بيانات مسجلة لأماكن الميلاد.', 'No birthplace information recorded yet.')}</p>
          )}
        </div>

        {/* Professions Breakdown Panel */}
        <div className="bg-white/60 backdrop-blur-sm border border-natural-border rounded-2xl p-5 shadow-xs space-y-4" id="stats-panel-occupations">
          <h3 className="font-bold text-natural-dark text-sm border-b border-natural-border pb-3">{tr('پراکندگی مشاغل و تخصص‌ها', 'توزيع المهن والتخصصات', 'Professions & Expertise')}</h3>
          
          {stats.topOccupations.length > 0 ? (
            <div className="space-y-3.5" id="occupations-rank-list">
              {stats.topOccupations.map(([job, count], idx) => {
                const percent = Math.round((count / stats.total) * 100);
                return (
                  <div key={job} className="flex items-center justify-between text-xs font-bold" id={`occupation-item-${job}`}>
                    <div className="flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-natural-footer text-natural-sub border border-natural-border/30 font-bold flex items-center justify-center text-[10px]">
                        {formatLocalizedDigits(idx + 1, language)}
                      </span>
                      <span className="text-natural-dark font-bold">{getLocalizedText(job, language)}</span>
                    </div>
                    <div className="flex items-center gap-3 w-40 justify-end">
                      <div className="w-24 bg-natural-footer/50 h-1.5 rounded-full overflow-hidden">
                        <div className="bg-primary h-full rounded-full" style={{ width: `${percent}%` }} />
                      </div>
                      <span className="text-natural-sub font-mono text-[10px] w-12 text-end">{formatLocalizedDigits(count, language)} {tr('نفر', 'فرد', '')}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-natural-sub py-6 text-center">{tr('اطلاعاتی از شغل اعضا ثبت نشده است.', 'لا توجد بيانات مهن مسجلة.', 'No occupation details recorded yet.')}</p>
          )}
        </div>

        {/* Deep Analytics: Decades of Birth Distribution */}
        <div className="bg-white/60 backdrop-blur-sm border border-natural-border rounded-2xl p-5 shadow-xs space-y-4" id="stats-panel-decades">
          <div className="flex items-center justify-between border-b border-natural-border pb-3">
            <h3 className="font-bold text-natural-dark text-sm flex items-center gap-2">
              <BarChart2 className="w-4 h-4 text-emerald-600" />
              <span>{tr('توزیع دهه‌های تولد نیاکان و فرزندان', 'التوزيع الزمني لمواليد الأجيال', 'Birth Decades Distribution')}</span>
            </h3>
            <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-full">
              {tr('تحلیل تاریخی', 'تحليل تاريخي', 'Historical')}
            </span>
          </div>

          <div className="space-y-3">
            {stats.sortedDecades.length > 0 ? (
              stats.sortedDecades.map(({ decade, count }) => {
                const percent = Math.min(100, Math.round((count / stats.total) * 100 * 2));
                const share = Math.round((count / stats.total) * 100);
                return (
                  <div key={decade} className="space-y-1">
                    <div className="flex justify-between text-xs font-bold">
                      <span className="text-natural-dark">{tr(`دهه ${formatLocalizedDigits(decade, language)} خورشیدی`, `عقد ${formatLocalizedDigits(decade, language)} هـ.ش`, `${formatLocalizedDigits(decade, language)}s (Solar Hijri)`)}</span>
                      <span className="text-primary font-mono">{formatLocalizedDigits(count, language)} {tr('نفر', 'فرد', 'members')} ({formatLocalizedDigits(share, language)}%)</span>
                    </div>
                    <div className="w-full bg-natural-footer/50 h-2 rounded-full overflow-hidden">
                      <div
                        className="bg-gradient-to-r from-emerald-600 to-primary h-full rounded-full"
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                  </div>
                );
              })
            ) : (
              <p className="text-xs text-natural-sub text-center py-4">{tr('اطلاعات تاریخی کافی موجود نیست.', 'لا توجد بيانات تاريخية كافية.', 'Not enough historical birth dates available.')}</p>
            )}
          </div>
        </div>

        {/* Deep Analytics: Migration & Fertility Indicators */}
        <div className="bg-white/60 backdrop-blur-sm border border-natural-border rounded-2xl p-5 shadow-xs space-y-4" id="stats-panel-migration-fertility">
          <div className="flex items-center justify-between border-b border-natural-border pb-3">
            <h3 className="font-bold text-natural-dark text-sm flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-600" />
              <span>{tr('شاخص‌های باروری و مسیرهای مهاجرت تاریخی', 'مؤشرات الأجيال ومسارات الهجرة التاريخية', 'Fertility & Historical Migration Routes')}</span>
            </h3>
            <span className="text-[10px] bg-amber-100 text-amber-900 font-bold px-2 py-0.5 rounded-full">
              {tr('کاریان و حومه', 'كاريان والمنطقة', 'Karyan & Region')}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 bg-natural-footer/40 rounded-xl border border-natural-border/60 text-center">
              <span className="text-xl font-black text-primary font-mono block">{formatLocalizedDigits(stats.avgChildrenPerParent, language)}</span>
              <span className="text-[10.5px] text-natural-sub font-bold">{tr('میانگین فرزندان در هر شاخه', 'متوسط الأبناء لكل فرع', 'Avg. Children per Branch')}</span>
            </div>
            <div className="p-3 bg-natural-footer/40 rounded-xl border border-natural-border/60 text-center">
              <span className="text-xl font-black text-amber-700 font-mono block">
                {stats.avgLifespan > 0 ? `${formatLocalizedDigits(stats.avgLifespan, language)} ${tr('سال', 'سنة', 'yrs')}` : '—'}
              </span>
              <span className="text-[10.5px] text-natural-sub font-bold">{tr('طول عمر میانگین نیاکان', 'متوسط عمر الأجداد', 'Avg. Ancestor Lifespan')}</span>
            </div>
          </div>

          <div className="space-y-2 pt-1">
            <span className="text-xs font-bold text-natural-dark block">{tr('مهم‌ترین مسیرهای جابجایی و سکونت:', 'أهم مسارات الانتقال والإقامة:', 'Top Migration & Settlement Routes:')}</span>
            {stats.topMigrations.length > 0 ? (
              stats.topMigrations.map(([route, cnt]) => (
                <div key={route} className="flex items-center justify-between text-xs p-2 rounded-lg bg-natural-footer/30">
                  <span className="text-natural-dark font-bold">{route}</span>
                  <span className="text-primary font-bold">{formatLocalizedDigits(cnt, language)} {tr('خانواده / فرد', 'عائلة / فرد', 'members')}</span>
                </div>
              ))
            ) : (
              <div className="p-2.5 rounded-lg bg-natural-footer/30 text-xs text-natural-sub text-center">
                {tr('هنوز مسیر جابجایی متفاوتی بین محل تولد و سکونت فعلی در پرونده‌ها ثبت نشده است.', 'لم يُسجل حتى الآن اختلاف بين مكان الميلاد ومكان الإقامة الحالي في السجلات.', 'No migration routes between birthplace and current residence recorded yet.')}
              </div>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
