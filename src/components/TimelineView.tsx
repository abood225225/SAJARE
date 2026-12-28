/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { FamilyMember } from '../types';
import { Calendar, Baby, Sunset, Hourglass, ChevronLeft, ChevronRight, User, Clock, Sparkles } from 'lucide-react';
import { getAvatarConfig } from '../utils/layout';
import { useLanguage } from '../utils/i18n';
import { formatLocalizedDigits, getLocalizedMemberFullName, getLocalizedText } from '../utils/nameTransliteration';
import { useGenderPrivacyUnlocked, isFemaleMemberLocked, getDisplayMemberName } from '../utils/genderPrivacy';

interface TimelineViewProps {
  members: Record<string, FamilyMember>;
  onSelectMember: (id: string) => void;
}

interface TimelineEvent {
  id: string;
  year: number;
  yearStr: string;
  type: 'birth' | 'death';
  member: FamilyMember;
  displayName: string;
  title: string;
  description: string;
}

export default function TimelineView({ members, onSelectMember }: TimelineViewProps) {
  const { language, dir, isRtl, tr } = useLanguage();
  const [filterType, setFilterType] = useState<'all' | 'century' | 'decade'>('all');
  const [selectedInterval, setSelectedInterval] = useState<string>('all');
  const privacyUnlocked = useGenderPrivacyUnlocked();

  const events = useMemo(() => {
    const list: TimelineEvent[] = [];

    Object.values(members).forEach((m) => {
      const isMaskedFemale = isFemaleMemberLocked(m, members, privacyUnlocked);
      const displayName = getDisplayMemberName(m, members, privacyUnlocked, language);
      const firstOnly = isMaskedFemale
        ? displayName
        : getLocalizedText(language === 'en' && m.firstNameEn ? m.firstNameEn : language === 'ar' && m.firstNameAr ? m.firstNameAr : m.firstName, language);

      if (m.birthDate) {
        const firstPart = m.birthDate.split('/')[0];
        const year = parseInt(firstPart, 10);
        if (!isNaN(year)) {
          const locBirthPlace = !isMaskedFemale && m.birthPlace ? getLocalizedText(m.birthPlace, language) : '';
          list.push({
            id: `birth-${m.id}-${year}`,
            year,
            yearStr: formatLocalizedDigits(firstPart, language),
            type: 'birth',
            member: m,
            displayName,
            title: tr(`ولادت ${displayName}`, `ميلاد ${displayName}`, `Birth of ${displayName}`),
            description: locBirthPlace
              ? tr(`در شهر زیبای ${locBirthPlace} دیده به جهان گشود.`, `وُلد في مدينة ${locBirthPlace}.`, `Born in ${locBirthPlace}.`)
              : tr('دیده به جهان گشود.', 'وُلد بحمد الله.', 'Entered the world.'),
          });
        }
      }

      if (m.isDeceased && m.deathDate) {
        const firstPart = m.deathDate.split('/')[0];
        const year = parseInt(firstPart, 10);
        if (!isNaN(year)) {
          let ageText = '';
          if (m.birthDate) {
            const birthYear = parseInt(m.birthDate.split('/')[0], 10);
            if (!isNaN(birthYear) && year >= birthYear) {
              const diff = formatLocalizedDigits(year - birthYear, language);
              ageText = tr(` (در سن ${diff} سالگی)`, ` (عن عمر يناهز ${diff} عاماً)`, ` (aged ${diff})`);
            }
          }

          list.push({
            id: `death-${m.id}-${year}`,
            year,
            yearStr: formatLocalizedDigits(firstPart, language),
            type: 'death',
            member: m,
            displayName,
            title: tr(`درگذشت ${displayName}${ageText}`, `وفاة ${displayName}${ageText}`, `Passing of ${displayName}${ageText}`),
            description: m.bio
              ? tr(`${firstOnly} پس از سال‌ها زندگی پربار، دار فانی را وداع گفت.`, `انتقل ${firstOnly} إلى رحمة الله بعد حياة حافلة بالعطاء.`, `${firstOnly} passed away after a fulfilling life.`)
              : tr('جان به جان‌آفرین تسلیم کرد.', 'انتقل إلى رحمة الله تعالى.', 'Passed away peacefully.'),
          });
        }
      }
    });

    return list.sort((a, b) => a.year - b.year);
  }, [members, language, privacyUnlocked, tr]);

  const { centuries, decades } = useMemo(() => {
    const centMap: Record<number, number> = {};
    const decMap: Record<number, number> = {};

    events.forEach((e) => {
      const c = Math.floor(e.year / 100);
      centMap[c] = (centMap[c] || 0) + 1;
      const d = Math.floor(e.year / 10) * 10;
      decMap[d] = (decMap[d] || 0) + 1;
    });

    const cList = Object.entries(centMap)
      .map(([c, count]) => {
        const cNum = parseInt(c, 10);
        const startY = formatLocalizedDigits(cNum * 100, language);
        const endY = formatLocalizedDigits(cNum * 100 + 99, language);
        const cTitleNum = formatLocalizedDigits(cNum + 1, language);
        return {
          key: `century-${c}`,
          value: cNum,
          label: tr(`قرن ${cTitleNum} (${startY}-${endY})`, `القرن ${cTitleNum} (${startY}-${endY})`, `Century ${cTitleNum} (${startY}-${endY})`),
          count,
        };
      })
      .sort((a, b) => a.value - b.value);

    const dList = Object.entries(decMap)
      .map(([d, count]) => {
        const dNum = parseInt(d, 10);
        const dStr = formatLocalizedDigits(dNum, language);
        return {
          key: `decade-${d}`,
          value: dNum,
          label: tr(`دهه ${dStr}`, `عقد ${dStr}`, `${dStr}s`),
          count,
        };
      })
      .sort((a, b) => a.value - b.value);

    return { centuries: cList, decades: dList };
  }, [events, language, tr]);

  // Filter events based on active selection
  const filteredEvents = useMemo(() => {
    if (selectedInterval === 'all') return events;

    if (selectedInterval.startsWith('century-')) {
      const cVal = parseInt(selectedInterval.replace('century-', ''));
      return events.filter((e) => Math.floor(e.year / 100) === cVal);
    }

    if (selectedInterval.startsWith('decade-')) {
      const dVal = parseInt(selectedInterval.replace('decade-', ''));
      return events.filter((e) => Math.floor(e.year / 10) * 10 === dVal);
    }

    return events;
  }, [events, selectedInterval]);

  return (
    <div className={`flex-1 overflow-y-auto p-4 sm:p-6 space-y-6 ${isRtl ? 'text-right' : 'text-left'} text-natural-text`} id="timeline-view-root" dir={dir}>
      {/* Header */}
      <div className="border-b border-natural-border pb-5 flex flex-col md:flex-row md:items-center justify-between gap-4" id="timeline-header">
        <div>
          <h2 className="text-xl font-bold text-natural-dark flex items-center gap-2 justify-start">
            <Calendar className="w-5 h-5 text-primary" />
            <span>{tr('گاه‌شمار وقایع خاندان', 'الخط الزمني لأحداث العائلة', 'Family Chronological Timeline')}</span>
          </h2>
          <p className="text-xs text-natural-text/90 mt-1">{tr('مرور وقایع تاریخی خاندان، از نخستین اجداد تا جدیدترین متولدین بر حسب سال‌شمار', 'استعراض الأحداث التاريخية للعائلة من الأجداد الأوائل حتى أحدث المواليد', 'Trace historical family milestones from early ancestors to the newest generation')}</p>
        </div>

        <div className="flex items-center gap-2 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl self-start md:self-auto text-xs font-bold text-emerald-900">
          <Sparkles className="w-4 h-4 text-emerald-600" />
          <span>{tr(`مجموع رویدادهای ثبت‌شده: ${formatLocalizedDigits(events.length, language)} مورد`, `إجمالي الأحداث المسجلة: ${formatLocalizedDigits(events.length, language)}`, `Total Recorded Events: ${formatLocalizedDigits(events.length, language)}`)}</span>
        </div>
      </div>

      {/* Historical Time Interval Filter Bar */}
      {events.length > 0 && (
        <div className="bg-white p-3 sm:p-4 rounded-2xl border border-natural-border shadow-2xs space-y-3" id="timeline-interval-filter">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-natural-border/50 pb-2.5">
            <div className="flex items-center gap-2">
              <div className="p-1.5 bg-primary/10 text-primary rounded-lg">
                <Clock className="w-4 h-4" />
              </div>
              <span className="text-xs font-black text-natural-dark">{tr('فیلتر بازه‌های زمانی تاریخی:', 'تصفية الفترات الزمنية:', 'Historical Time Filter:')}</span>
            </div>

            {/* Mode Switcher */}
            <div className="flex items-center gap-1 bg-natural-footer/70 p-1 rounded-xl border border-natural-border/80 text-xs">
              <button
                type="button"
                onClick={() => { setFilterType('all'); setSelectedInterval('all'); }}
                className={`px-3 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                  filterType === 'all' && selectedInterval === 'all'
                    ? 'bg-primary text-white shadow-xs'
                    : 'text-natural-sub hover:text-natural-dark'
                }`}
              >
                {tr('همه رویدادها', 'كل الأحداث', 'All Events')} ({formatLocalizedDigits(events.length, language)})
              </button>

              <button
                type="button"
                onClick={() => setFilterType('century')}
                className={`px-3 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                  filterType === 'century'
                    ? 'bg-primary text-white shadow-xs'
                    : 'text-natural-sub hover:text-natural-dark'
                }`}
              >
                {tr('بر اساس قرن', 'حسب القرن', 'By Century')}
              </button>

              <button
                type="button"
                onClick={() => setFilterType('decade')}
                className={`px-3 py-1 rounded-lg font-bold transition-all cursor-pointer ${
                  filterType === 'decade'
                    ? 'bg-primary text-white shadow-xs'
                    : 'text-natural-sub hover:text-natural-dark'
                }`}
              >
                {tr('بر اساس دهه', 'حسب العقد', 'By Decade')}
              </button>
            </div>
          </div>

          {/* Century Intervals List */}
          {filterType === 'century' && (
            <div className="flex flex-wrap items-center gap-2 pt-1 animate-in fade-in duration-200">
              <button
                type="button"
                onClick={() => setSelectedInterval('all')}
                className={`px-3 py-1.5 text-xs font-bold rounded-xl border transition-all cursor-pointer ${
                  selectedInterval === 'all'
                    ? 'bg-amber-600 text-white border-amber-700 shadow-xs'
                    : 'bg-white text-natural-dark border-natural-border hover:bg-natural-footer'
                }`}
              >
                {tr('همه قرن‌ها', 'كل القرون', 'All Centuries')}
              </button>
              {centuries.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => setSelectedInterval(c.key)}
                  className={`px-3 py-1.5 text-xs font-bold rounded-xl border transition-all cursor-pointer flex items-center gap-1.5 ${
                    selectedInterval === c.key
                      ? 'bg-primary text-white border-primary-dark shadow-xs'
                      : 'bg-white text-natural-dark border-natural-border hover:border-primary/50'
                  }`}
                >
                  <span>{c.label}</span>
                  <span className={`px-1.5 py-0.2 text-[10px] rounded-md ${
                    selectedInterval === c.key ? 'bg-white/20 text-white' : 'bg-primary/10 text-primary'
                  }`}>
                    {formatLocalizedDigits(c.count, language)}
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* Decade Intervals List */}
          {filterType === 'decade' && (
            <div className="flex flex-wrap items-center gap-2 pt-1 animate-in fade-in duration-200">
              <button
                type="button"
                onClick={() => setSelectedInterval('all')}
                className={`px-3 py-1.5 text-xs font-bold rounded-xl border transition-all cursor-pointer ${
                  selectedInterval === 'all'
                    ? 'bg-amber-600 text-white border-amber-700 shadow-xs'
                    : 'bg-white text-natural-dark border-natural-border hover:bg-natural-footer'
                }`}
              >
                {tr('همه دهه‌ها', 'كل العقود', 'All Decades')}
              </button>
              {decades.map((d) => (
                <button
                  key={d.key}
                  type="button"
                  onClick={() => setSelectedInterval(d.key)}
                  className={`px-3 py-1.5 text-xs font-bold rounded-xl border transition-all cursor-pointer flex items-center gap-1.5 ${
                    selectedInterval === d.key
                      ? 'bg-primary text-white border-primary-dark shadow-xs'
                      : 'bg-white text-natural-dark border-natural-border hover:border-primary/50'
                  }`}
                >
                  <span>{d.label}</span>
                  <span className={`px-1.5 py-0.2 text-[10px] rounded-md ${
                    selectedInterval === d.key ? 'bg-white/20 text-white' : 'bg-primary/10 text-primary'
                  }`}>
                    {formatLocalizedDigits(d.count, language)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {filteredEvents.length > 0 ? (
        <div
          className={`relative ${isRtl ? 'pr-6 md:pr-32 border-r mr-2 md:mr-12' : 'pl-6 md:pl-32 border-l ml-2 md:ml-12'} border-natural-border py-4 space-y-10`}
          id="vertical-timeline-container"
        >
          {filteredEvents.map((event) => {
            const { member } = event;
            const isMaskedFemale = isFemaleMemberLocked(member, members, privacyUnlocked);
            const { bgGradient } = getAvatarConfig(
              isMaskedFemale ? '؟' : member.firstName,
              isMaskedFemale ? '' : member.lastName,
              member.gender
            );
            const isBirth = event.type === 'birth';

            return (
              <div key={event.id} className="relative flex flex-col md:flex-row items-start gap-4 md:gap-8 group" id={`timeline-item-${event.id}`}>
                <div
                  className={`absolute ${isRtl ? '-right-[35px] md:-right-[167px] justify-end' : '-left-[35px] md:-left-[167px] justify-start'} top-1.5 flex items-center w-24 md:w-40 z-10`}
                  id={`year-badge-${event.id}`}
                >
                  <span className={`hidden md:inline text-xs font-bold text-natural-sub font-mono ${isRtl ? 'text-left ml-3' : 'text-right mr-3'} transition-colors group-hover:text-primary`}>
                    {isBirth ? tr('ولادت خاندان', 'ميلاد', 'Birth') : tr('خزان عمر', 'وفاة', 'Passing')}
                  </span>
                  <span className={`px-2.5 py-1 text-xs font-mono font-bold rounded-lg border shadow-xs ${
                    isBirth ? 'bg-primary/20 border-primary/30 text-primary' : 'bg-natural-footer border-natural-border text-natural-sub'
                  }`}>
                    {event.yearStr}
                  </span>
                </div>

                <div
                  className={`absolute ${isRtl ? '-right-[32px]' : '-left-[32px]'} top-2.5 w-4 h-4 rounded-full border-2 bg-white transition-transform group-hover:scale-125 z-20 ${
                    isBirth ? 'border-primary shadow-primary/20 shadow-md' : 'border-[#5C4D42] shadow-[#5C4D42]/10 shadow-md'
                  }`}
                  id={`timeline-node-${event.id}`}
                />

                <div
                  onClick={() => onSelectMember(member.id)}
                  className="flex-1 bg-white/60 backdrop-blur-sm border border-natural-border hover:border-primary/50 hover:shadow-md rounded-2xl p-4 transition-all cursor-pointer flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 text-natural-text"
                  id={`event-card-${event.id}`}
                >
                  <div className="flex items-start gap-3">
                    <div className={`p-2.5 rounded-xl shrink-0 ${
                      isBirth ? 'bg-primary/20 text-primary' : 'bg-natural-footer text-natural-sub'
                    }`}>
                      {isBirth ? <Baby className="w-4.5 h-4.5" /> : <Sunset className="w-4.5 h-4.5" />}
                    </div>
                    <div>
                      <h3 className="font-bold text-natural-dark text-sm">{event.title}</h3>
                      <p className="text-xs text-natural-text/90 mt-1">{event.description}</p>
                      {isBirth && !isMaskedFemale && member.occupation && (
                        <p className="text-[10px] text-natural-sub mt-1 flex items-center gap-1 justify-start">
                          <span className="font-bold text-natural-sub/80">{tr('شغل آینده/فعلی:', 'المهنة:', 'Occupation:')}</span>
                          <span>{getLocalizedText(member.occupation, language)}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  <div className={`flex items-center gap-2 ${isRtl ? 'border-r sm:border-r-0 sm:border-l pr-4 sm:pr-0 sm:pl-4' : 'border-l sm:border-l-0 sm:border-r pl-4 sm:pl-0 sm:pr-4'} border-natural-border/60`} id={`profile-preview-${event.id}`}>
                    <div className={`${isRtl ? 'text-left sm:text-right' : 'text-right sm:text-left'} hidden sm:block`}>
                      <div className="text-[11px] font-bold text-natural-dark">{event.displayName}</div>
                      <div className="text-[9px] text-natural-sub mt-0.5">{tr('مشاهده شجره‌نامه', 'عرض الشجرة', 'View on Tree')}</div>
                    </div>
                    <div className={`w-8 h-8 rounded-lg bg-gradient-to-tr ${bgGradient} border flex items-center justify-center font-bold text-[10px] shrink-0 shadow-inner`}>
                      <User className="w-4 h-4 text-white/90" />
                    </div>
                    {isRtl ? <ChevronLeft className="w-4 h-4 text-natural-sub/60 hidden sm:block" /> : <ChevronRight className="w-4 h-4 text-natural-sub/60 hidden sm:block" />}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="text-center py-20 px-6 flex flex-col items-center justify-center space-y-3 bg-white border border-dashed border-natural-border rounded-2xl" id="timeline-empty-state">
          <Hourglass className="w-12 h-12 text-primary/60 animate-pulse" />
          <h3 className="font-bold text-natural-dark">{tr('هیچ رویدادی در این بازه زمانی یافت نشد', 'لم يتم العثور على أحداث في هذه الفترة', 'No events found in this period')}</h3>
          <p className="text-xs text-natural-sub">{tr('می‌توانید فیلتر بازه زمانی را به «همه رویدادها» تغییر دهید یا رویداد جدیدی اضافه کنید.', 'يمكنك تغيير تصفية الفترة إلى "كل الأحداث".', 'Switch the interval filter to "All Events" to view everything.')}</p>
          <button
            type="button"
            onClick={() => { setFilterType('all'); setSelectedInterval('all'); }}
            className="px-4 py-2 bg-primary text-white text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer"
          >
            {tr('نمایش تمامی رویدادهای تاریخچه', 'عرض جميع الأحداث التاريخية', 'Show All Historical Events')}
          </button>
        </div>
      )}
    </div>
  );
}

