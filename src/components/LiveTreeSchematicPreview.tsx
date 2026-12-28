/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo } from 'react';
import { FamilyMember, Gender } from '../types';
import { parseBirthDateToComparableValue } from '../utils/layout';
import { getCalendarFormattedDate, CalendarType } from '../utils/dateHelper';
import {
  Heart,
  GitBranch,
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  Baby,
} from 'lucide-react';
import { useLanguage } from '../utils/i18n';
import {
  formatLocalizedDigits,
  getLocalizedMemberFirstLast,
  getLocalizedText,
} from '../utils/nameTransliteration';
import { useGenderPrivacyUnlocked, isFemaleMemberLocked, getDisplayMemberName, getMaskedRelativeLabel, isMotherWithOutsideSpouse } from '../utils/genderPrivacy';
import { getSpouseRelationStatus } from '../utils/spouseStatus';

interface LiveTreeSchematicPreviewProps {
  currentMember: {
    id?: string;
    firstName: string;
    officialName?: string;
    lastName: string;
    gender: Gender;
    isDeceased: boolean;
    birthDate?: string;
    birthDateShamsi?: string;
    birthDateQamari?: string;
    birthDateGregorian?: string;
    avatar?: string;
    clan?: string;
    divorcedSpouseIds?: string[];
  };
  fatherId?: string;
  motherId?: string;
  customMotherName?: string;
  spouseId?: string;
  spouseIds?: string[];
  customSpouses?: FamilyMember[];
  customSpouseName?: string;
  allMembers: Record<string, FamilyMember>;
  calendarType?: CalendarType;
  className?: string;
}

export default function LiveTreeSchematicPreview({
  currentMember,
  fatherId = '',
  motherId = '',
  customMotherName = '',
  spouseId = '',
  spouseIds,
  customSpouses,
  customSpouseName = '',
  allMembers = {},
  calendarType = 'shamsi',
  className = '',
}: LiveTreeSchematicPreviewProps) {
  const { language, dir, isRtl, tr } = useLanguage();
  const fmt = (val: string | number | undefined | null) => formatLocalizedDigits(val, language);
  const privacyUnlocked = useGenderPrivacyUnlocked();
  const alignText = isRtl ? 'text-right' : 'text-left';
  // Resolved Father
  const father = useMemo(() => {
    try {
      if (fatherId && allMembers && allMembers[fatherId]) {
        return allMembers[fatherId];
      }
    } catch {}
    return null;
  }, [fatherId, allMembers]);

  // Resolved Mother
  const mother = useMemo(() => {
    try {
      if (motherId && allMembers && allMembers[motherId]) {
        return allMembers[motherId];
      }
      const typedMoth = (customMotherName || '').trim();
      if (typedMoth) {
        return {
          id: 'virtual_mother',
          firstName: typedMoth,
          lastName: '',
          gender: 'female' as Gender,
          isDeceased: false,
        } as FamilyMember;
      }
    } catch {}
    return null;
  }, [motherId, customMotherName, allMembers]);

  // Resolved Spouses List
  const allSpousesList = useMemo(() => {
    try {
      const list: FamilyMember[] = [];
      const seen = new Set<string>();

      const targetSpouseIds = [
        ...(Array.isArray(spouseIds) ? spouseIds : []),
        ...(spouseId ? [spouseId] : []),
      ];

      targetSpouseIds.forEach((id) => {
        if (id && !seen.has(id)) {
          seen.add(id);
          const mem = (allMembers && allMembers[id]) || (Array.isArray(customSpouses) ? customSpouses.find((c) => c && c.id === id) : undefined);
          if (mem) list.push(mem);
        }
      });

      const typedSpouse = (customSpouseName || '').trim();
      if (typedSpouse) {
        const alreadyInList = list.some((s) => {
          if (!s) return false;
          const fn = s.firstName ? String(s.firstName).trim() : '';
          return fn.toLowerCase() === typedSpouse.toLowerCase();
        });
        if (!alreadyInList) {
          list.push({
            id: 'virtual_spouse',
            firstName: typedSpouse,
            lastName: '',
            gender: (currentMember && currentMember.gender === 'male' ? 'female' : 'male') as Gender,
            isDeceased: false,
          } as FamilyMember);
        }
      }

      if (Array.isArray(customSpouses) && customSpouses.length > 0) {
        customSpouses.forEach((sp) => {
          if (sp && sp.id && !seen.has(sp.id)) {
            seen.add(sp.id);
            list.push(sp);
          }
        });
      }

      return list;
    } catch {
      return [];
    }
  }, [spouseIds, spouseId, customSpouses, customSpouseName, currentMember?.gender, allMembers]);

  const spouse = allSpousesList[0] || null;

  // Resolved Children (existing members who have currentMember as father or mother), sorted by age from oldest to youngest
  const children = useMemo(() => {
    try {
      if (!currentMember?.id || !allMembers) return [];
      const list = Object.values(allMembers).filter(
        (m) => m && (m.fatherId === currentMember.id || m.motherId === currentMember.id)
      );
      return list.sort((a, b) => {
        const valA = parseBirthDateToComparableValue(a);
        const valB = parseBirthDateToComparableValue(b);
        if (valA !== null && valB !== null) return valA - valB; // Older first
        if (valA !== null && valB === null) return -1;
        if (valA === null && valB !== null) return 1;
        return (a.firstName || '').localeCompare(b.firstName || '', 'fa');
      });
    } catch {
      return [];
    }
  }, [currentMember?.id, allMembers]);

  // Health and validation diagnostics
  const diagnostics = useMemo(() => {
    try {
      const warnings: string[] = [];
      const infos: string[] = [];
      const curId = currentMember?.id;

      if (curId && fatherId === curId) {
        warnings.push(
          tr('خطا: فرد نمی‌تواند پدر خودش باشد.', 'خطأ: لا يمكن أن يكون الفرد أباً لنفسه.', 'Error: A member cannot be their own father.')
        );
      }
      if (curId && motherId === curId) {
        warnings.push(
          tr('خطا: فرد نمی‌تواند مادر خودش باشد.', 'خطأ: لا يمكن أن يكون الفرد أماً لنفسه.', 'Error: A member cannot be their own mother.')
        );
      }
      if (curId && spouseId === curId) {
        warnings.push(
          tr('خطا: فرد نمی‌تواند همسر خودش باشد.', 'خطأ: لا يمكن أن يكون الفرد زوجاً لنفسه.', 'Error: A member cannot be their own spouse.')
        );
      }

      const visited = new Set<string>();
      const queue: string[] = [];
      if (fatherId && allMembers?.[fatherId]) queue.push(fatherId);
      if (motherId && allMembers?.[motherId]) queue.push(motherId);
      let hasCycle = false;
      while (queue.length > 0 && !hasCycle) {
        const ancId = queue.shift()!;
        if (curId && ancId === curId) {
          hasCycle = true;
          break;
        }
        if (visited.has(ancId)) continue;
        visited.add(ancId);
        const anc = allMembers?.[ancId];
        if (anc?.fatherId && allMembers?.[anc.fatherId]) queue.push(anc.fatherId);
        if (anc?.motherId && allMembers?.[anc.motherId]) queue.push(anc.motherId);
      }
      if (hasCycle) {
        warnings.push(
          tr(
            'هشدار: چرخه نامعتبر اجدادی (پیوند دایره‌ای والد و فرزند) تشخیص داده شد.',
            'تحذير: تم اكتشاف حلقة نسب دائرية غير صالحة بين الوالد والابن.',
            'Warning: Circular ancestor/descendant lineage loop detected.'
          )
        );
      }

      if (curId && allSpousesList.length > 0 && allMembers) {
        const directLineageSet = new Set<string>(visited);
        const descQ: string[] = [curId];
        const descSeen = new Set<string>();
        while (descQ.length > 0) {
          const dId = descQ.shift()!;
          if (descSeen.has(dId)) continue;
          descSeen.add(dId);
          if (dId !== curId) directLineageSet.add(dId);
          Object.values(allMembers).forEach((m) => {
            if (m && (m.fatherId === dId || m.motherId === dId) && !descSeen.has(m.id)) {
              descQ.push(m.id);
            }
          });
        }
        allSpousesList.forEach((sp) => {
          if (sp && sp.id && directLineageSet.has(sp.id)) {
            const spFull =
              isFemaleMemberLocked(sp, allMembers, privacyUnlocked) || (!privacyUnlocked && sp.gender === 'female')
                ? getMaskedRelativeLabel('wife', language, false)
                : (() => {
                    const spNames = getLocalizedMemberFirstLast(sp, language);
                    return `${spNames.firstName} ${spNames.lastName}`.trim();
                  })();
            warnings.push(
              tr(
                `هشدار: همسر انتخاب‌شده (${spFull}) جزو اجداد یا نوادگان مستقیم است و باعث چرخه در شجره‌نامه می‌شود.`,
                `تحذير: الزوج المختار (${spFull}) من الأجداد أو الأحفاد المباشرين مما يسبب حلقة غير صالحة.`,
                `Warning: Selected spouse (${spFull}) is a direct ancestor or descendant, creating a cycle.`
              )
            );
          }
        });
      }

      if (!father && !mother) {
        infos.push(
          tr(
            'این عضو به عنوان سرشاخه آغازین (یا بدون ثبت والدین) در بالای درختواره جای می‌گیرد.',
            'يوضع هذا العضو كجذر رئيسي (أو دون والدين مسجلين) في أعلى الشجرة.',
            'This member is placed at the top of the tree as a root or unlinked branch.'
          )
        );
      } else if (father && mother) {
        infos.push(
          tr(
            'پیوند والدینی دوگانه (پدر و مادر) کامل است.',
            'تم ربط الوالدين (الأب والأم) بشكل مكتمل.',
            'Dual parental link (father and mother) is complete.'
          )
        );
      } else if (father) {
        const fName = isFemaleMemberLocked(father, allMembers, privacyUnlocked)
          ? getDisplayMemberName(father, allMembers, privacyUnlocked, language)
          : (() => {
              const fNames = getLocalizedMemberFirstLast(father, language);
              return `${fNames.firstName} ${fNames.lastName}`.trim();
            })();
        infos.push(tr(`متصل به پدر: ${fName || 'پدر'}`, `مرتبط بالأب: ${fName || 'الأب'}`, `Linked to father: ${fName || 'Father'}`));
      }

      if (children && children.length > 0) {
        infos.push(
          tr(
            `${fmt(children.length)} فرزند موجود در درخت به این عضو متصل هستند.`,
            `${fmt(children.length)} أبناء في الشجرة مرتبطون بهذا العضو.`,
            `${children.length} existing child node(s) are connected.`
          )
        );
      }

      return { warnings, infos, isValid: warnings.length === 0 };
    } catch {
      return { warnings: [], infos: [], isValid: true };
    }
  }, [currentMember?.id, father, mother, spouse, allSpousesList, children, fatherId, motherId, spouseId, allMembers, language]);

  const birthInfo = useMemo(() => {
    try {
      return getCalendarFormattedDate(
        calendarType,
        currentMember?.birthDate,
        currentMember?.birthDateShamsi,
        currentMember?.birthDateQamari,
        currentMember?.birthDateGregorian,
        language
      );
    } catch {
      return { formatted: '', label: '', suffix: '' };
    }
  }, [calendarType, currentMember, language]);

  const isMotherProtected = Boolean(
    mother && !privacyUnlocked && (mother.gender === 'female' || isMotherWithOutsideSpouse(mother, allMembers))
  );
  const fatherNames = father ? getLocalizedMemberFirstLast(father, language) : { firstName: '', lastName: '' };
  const motherNames = mother
    ? isMotherProtected
      ? { firstName: getMaskedRelativeLabel('mother', language, false), lastName: '' }
      : getLocalizedMemberFirstLast(mother, language)
    : { firstName: '', lastName: '' };
  const isCurrentProtected = Boolean(
    !privacyUnlocked &&
      currentMember?.id &&
      allMembers[currentMember.id] &&
      isFemaleMemberLocked(allMembers[currentMember.id], allMembers, privacyUnlocked)
  );
  const currentNames = isCurrentProtected
    ? { firstName: getMaskedRelativeLabel(isMotherWithOutsideSpouse(allMembers[currentMember.id!], allMembers) ? 'mother' : 'lady', language), lastName: '' }
    : getLocalizedMemberFirstLast(currentMember as FamilyMember, language);

  return (
    <div
      className={`rounded-2xl border-2 border-amber-300/80 dark:border-slate-700 bg-gradient-to-b from-[#FFFDF9] via-[#FAF6ED] to-[#F5EEDC] dark:from-slate-900 dark:to-slate-950 p-4 sm:p-5 shadow-inner flex flex-col gap-4 ${alignText} select-none ${className}`}
      dir={dir}
    >
      {/* Header bar of Live Preview */}
      <div className="flex items-center justify-between border-b border-amber-300/60 dark:border-slate-800 pb-2.5 gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-amber-600 text-white flex items-center justify-center shadow-xs shrink-0">
            <GitBranch className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-xs sm:text-sm font-black text-[#1E3A2F] dark:text-emerald-300 flex items-center gap-1.5 flex-wrap">
              <span>{tr('پیش‌نمایش زنده و لحظه‌ای درختواره', 'معاينة حية ولحظية للشجرة', 'Live Tree Schematic Preview')}</span>
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold animate-pulse">
                <Sparkles className="w-2.5 h-2.5" />
                <span>{tr('برخط', 'مباشر', 'Live')}</span>
              </span>
            </h4>
            <span className="text-[10px] text-natural-sub dark:text-slate-400 block">
              {tr('هر تغییری در فرم، بلافاصله در نمودار شماتیک زیر منعکس می‌شود', 'أي تغيير في النموذج ينعكس فوراً في المخطط أدناه', 'Form edits reflect immediately in the schematic diagram below')}
            </span>
          </div>
        </div>

        <div className="text-[10.5px] font-bold px-2.5 py-1 rounded-lg bg-white/80 dark:bg-slate-800 border border-amber-200 dark:border-slate-700 text-amber-900 dark:text-amber-200">
          {tr('تقویم:', 'التقويم:', 'Calendar:')}{' '}
          {calendarType === 'shamsi'
            ? tr('شمسی', 'شمسي', 'Solar Hijri')
            : calendarType === 'qamari'
            ? tr('قمری', 'قمري', 'Hijri Qamari')
            : tr('میلادی', 'ميلادي', 'Gregorian')}
        </div>
      </div>

      {/* Diagnostics Alerts */}
      {diagnostics.warnings.length > 0 && (
        <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-300 text-rose-800 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          <div className="space-y-0.5">
            {diagnostics.warnings.map((w, idx) => (
              <span key={idx} className="block font-bold">{w}</span>
            ))}
          </div>
        </div>
      )}

      {/* THE LIVE SCHEMATIC TREE CANVAS */}
      <div className="relative p-4 sm:p-6 rounded-xl bg-white/70 dark:bg-slate-900/60 border border-amber-200/80 dark:border-slate-800 flex flex-col items-center justify-center gap-5 overflow-x-auto min-h-[280px]">
        
        {/* ==============================================================
            TIER 1: PARENTS
            ============================================================== */}
        <div className="flex items-center justify-center gap-4 sm:gap-8 relative z-10">
          {/* Father Node */}
          <div className="flex flex-col items-center">
            <span className="text-[10px] font-bold text-natural-sub dark:text-slate-400 mb-1">
              {tr('پدر', 'الأب', 'Father')}
            </span>
            {father ? (
              <div className="px-3 py-2 rounded-xl bg-blue-50 dark:bg-blue-950/50 border-2 border-blue-300 dark:border-blue-700 shadow-2xs flex items-center gap-2 min-w-[130px] max-w-[175px]">
                <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center text-xs font-bold shrink-0">
                  {father.avatar ? (
                    <img src={father.avatar} alt={tr('پدر', 'الأب', 'Father')} className="w-full h-full object-cover rounded-lg" />
                  ) : (
                    String(fatherNames.firstName || tr('پ', 'أ', 'F')).slice(0, 1)
                  )}
                </div>
                <div className={`overflow-hidden ${alignText}`}>
                  <span className="text-xs font-black text-blue-950 dark:text-blue-200 truncate block">
                    {fatherNames.firstName} {fatherNames.lastName}
                  </span>
                  <span className="text-[9.5px] text-blue-700 dark:text-blue-300 block truncate">
                    {father.birthDate ? fmt(String(father.birthDate).split('/')[0]) : tr('کاریان', 'كاريان', 'Karian')}
                  </span>
                </div>
              </div>
            ) : (
              <div className="px-3 py-2 rounded-xl border-2 border-dashed border-stone-300 dark:border-slate-700 bg-stone-50/70 dark:bg-slate-800/40 text-center min-w-[130px]">
                <span className="text-[11px] font-bold text-stone-500 dark:text-slate-400">
                  {tr('پدر انتخاب نشده', 'لم يتم اختيار الأب', 'No father selected')}
                </span>
                <span className="text-[9px] text-stone-400 block">
                  {tr('(سرشاخه یا نامشخص)', '(جذر أو غير محدد)', '(Root or unspecified)')}
                </span>
              </div>
            )}
          </div>

          {(father || mother) && (
            <div className="h-0.5 w-6 sm:w-10 bg-amber-400 dark:bg-amber-600 relative flex items-center justify-center self-center mt-4">
              <Heart className="w-3 h-3 text-rose-500 fill-rose-500 bg-white dark:bg-slate-900 rounded-full" />
            </div>
          )}

          {/* Mother Node */}
          <div className="flex flex-col items-center">
            <span className="text-[10px] font-bold text-natural-sub dark:text-slate-400 mb-1">
              {tr('مادر', 'الأم', 'Mother')}
            </span>
            {mother ? (
              <div className="px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/50 border-2 border-rose-300 dark:border-rose-700 shadow-2xs flex items-center gap-2 min-w-[130px] max-w-[175px]">
                <div className="w-8 h-8 rounded-lg bg-rose-600 text-white flex items-center justify-center text-xs font-bold shrink-0">
                  {mother.avatar && !isMotherProtected ? (
                    <img src={mother.avatar} alt={tr('مادر', 'الأم', 'Mother')} className="w-full h-full object-cover rounded-lg" />
                  ) : (
                    String(motherNames.firstName || tr('م', 'م', 'M')).slice(0, 1)
                  )}
                </div>
                <div className={`overflow-hidden ${alignText}`}>
                  <span className="text-xs font-black text-rose-950 dark:text-rose-200 truncate block">
                    {motherNames.firstName} {motherNames.lastName}
                  </span>
                  <span className="text-[9.5px] text-rose-700 dark:text-rose-300 block truncate">
                    {isMotherProtected
                      ? tr('نام محفوظ', 'اسم محفوظ', 'Protected')
                      : mother.clan
                      ? getLocalizedText(mother.clan, language)
                      : tr('مادر خانواده', 'والدة الأسرة', 'Family Mother')}
                  </span>
                </div>
              </div>
            ) : (
              <div className="px-3 py-2 rounded-xl border-2 border-dashed border-stone-300 dark:border-slate-700 bg-stone-50/70 dark:bg-slate-800/40 text-center min-w-[130px]">
                <span className="text-[11px] font-bold text-stone-500 dark:text-slate-400">
                  {tr('مادر انتخاب نشده', 'لم يتم اختيار الأم', 'No mother selected')}
                </span>
                <span className="text-[9px] text-stone-400 block">{tr('(اختیاری)', '(اختياري)', '(Optional)')}</span>
              </div>
            )}
          </div>
        </div>

        {(father || mother) && (
          <div className="w-0.5 h-6 bg-gradient-to-b from-amber-400 to-emerald-600 dark:from-amber-600 dark:to-emerald-400 relative -my-2 flex items-center justify-center">
            <div className="w-2 h-2 rounded-full bg-emerald-600" />
          </div>
        )}

        {/* ==============================================================
            TIER 2: TARGET MEMBER & SPOUSE
            ============================================================== */}
        <div className="flex items-center justify-center gap-4 sm:gap-6 relative z-10 flex-wrap">
          <div className="relative group">
            <div className="absolute -inset-1.5 rounded-2xl bg-gradient-to-r from-emerald-500 via-amber-400 to-emerald-600 opacity-60 blur-xs animate-pulse" />

            <div
              className={`relative px-4 py-3 rounded-2xl border-2 shadow-lg min-w-[170px] max-w-[225px] ${alignText} transition-all ${
                currentMember.gender === 'female'
                  ? 'bg-gradient-to-b from-rose-50 to-rose-100/90 border-rose-400 dark:from-slate-900 dark:to-rose-950/40 dark:border-rose-500'
                  : 'bg-gradient-to-b from-emerald-50 to-teal-100/90 border-emerald-500 dark:from-slate-900 dark:to-emerald-950/40 dark:border-emerald-500'
              }`}
            >
              <div
                className={`absolute -top-2.5 ${isRtl ? 'right-3' : 'left-3'} bg-emerald-700 text-white text-[9px] font-black px-2 py-0.5 rounded-full shadow-xs flex items-center gap-1`}
              >
                <Sparkles className="w-2.5 h-2.5 text-amber-300" />
                <span>{tr('عضو در کانون ویرایش', 'العضو قيد التحرير', 'Editing Member')}</span>
              </div>

              <div className="flex items-center gap-2.5 mt-1">
                <div
                  className={`w-10 h-10 rounded-xl overflow-hidden border-2 flex items-center justify-center text-sm font-black shrink-0 ${
                    currentMember.gender === 'female'
                      ? 'border-rose-300 bg-rose-600 text-white'
                      : 'border-emerald-300 bg-emerald-700 text-white'
                  }`}
                >
                  {currentMember.avatar && !isCurrentProtected ? (
                    <img src={currentMember.avatar} alt={tr('عضو', 'العضو', 'Member')} className="w-full h-full object-cover" />
                  ) : (
                    <span>{String(currentNames.firstName || tr('ع', 'ع', 'M')).slice(0, 1)}</span>
                  )}
                </div>

                <div className="overflow-hidden">
                  <div className="text-xs sm:text-sm font-black text-natural-dark dark:text-white truncate flex items-center gap-1.5 flex-wrap">
                    <span>
                      {currentNames.firstName || tr('نام عضو', 'اسم العضو', 'Member Name')} {currentNames.lastName || ''}
                    </span>
                    {currentMember.officialName && !isCurrentProtected && (
                      <span className="text-[9px] font-bold text-amber-800 dark:text-amber-300 bg-amber-100 dark:bg-amber-950/60 px-1.5 py-0.2 rounded border border-amber-300/60 shrink-0">
                        {tr('شناسنامه:', 'الهوية:', 'Official:')}{' '}
                        {getLocalizedText(currentMember.officialName, language)}
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] text-natural-sub dark:text-slate-300 flex items-center gap-1">
                    <span>
                      {currentMember.gender === 'female'
                        ? tr('بانو', 'سيدة', 'Female')
                        : tr('آقا', 'سيد', 'Male')}
                    </span>
                    <span>•</span>
                    <span
                      className={
                        currentMember.isDeceased
                          ? 'text-stone-600 dark:text-stone-400 font-bold'
                          : 'text-emerald-700 dark:text-emerald-300 font-bold'
                      }
                    >
                      {currentMember.isDeceased
                        ? tr('مرحوم (درگذشته)', 'رحمه الله (متوفى)', 'Deceased')
                        : tr('در قید حیات', 'على قيد الحياة', 'Living')}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-2 pt-1.5 border-t border-natural-border/60 dark:border-slate-700/60 flex items-center justify-between text-[10px]">
                <span className="text-natural-sub dark:text-slate-400">
                  {tr('تاریخ ولادت:', 'تاريخ الميلاد:', 'Born:')}
                </span>
                <span className="font-bold text-natural-dark dark:text-white">
                  {birthInfo.formatted
                    ? `${birthInfo.formatted} ${birthInfo.suffix}`
                    : tr('ثبت نشده', 'غير مسجل', 'Not set')}
                </span>
              </div>
            </div>
          </div>

          {/* Marriage connection lines and Spouse Nodes */}
          {allSpousesList.map((sp, sIdx) => {
            if (!sp) return null;
            const spProtected = Boolean(!privacyUnlocked && (sp.gender === 'female' || isFemaleMemberLocked(sp, allMembers, privacyUnlocked)));
            const spNames = spProtected
              ? { firstName: getMaskedRelativeLabel('wife', language), lastName: '' }
              : getLocalizedMemberFirstLast(sp, language);
            const spInitial = spNames.firstName ? spNames.firstName.slice(0, 1) : tr('هـ', 'ز', 'S');
            const spStatus = getSpouseRelationStatus(currentMember, sp, allSpousesList);
            const isDivorced = spStatus.isDivorced;
            const isDeceasedFormer = spStatus.isDeceasedFormer;
            return (
              <React.Fragment key={`live_spouse_${sp.id || 'sp'}_${sIdx}`}>
                <div
                  className={`h-0.5 w-6 sm:w-8 relative flex items-center justify-center self-center shrink-0 ${
                    isDivorced
                      ? 'border-t-2 border-dashed border-amber-500'
                      : isDeceasedFormer
                      ? 'border-t-2 border-dashed border-stone-400'
                      : 'bg-rose-400 dark:bg-rose-500'
                  }`}
                >
                  {isDivorced ? (
                    <span className="text-[8.5px] font-black text-amber-900 bg-amber-100 border border-amber-400 px-1 rounded-full shadow-2xs select-none">
                      {tr('متارکه', 'انفصال', 'Sep.')}
                    </span>
                  ) : isDeceasedFormer ? (
                    <span className="text-[8.5px] font-black text-stone-700 bg-stone-200 border border-stone-400 px-1 rounded-full shadow-2xs select-none">
                      {tr('قبلی', 'سابق', 'Prev.')}
                    </span>
                  ) : (
                    <Heart className="w-3.5 h-3.5 text-rose-600 fill-rose-500 bg-white dark:bg-slate-900 rounded-full" />
                  )}
                </div>

                <div className="flex flex-col items-center shrink-0">
                  <span
                    className={`text-[10px] font-bold mb-1 ${
                      isDivorced
                        ? 'text-amber-800 dark:text-amber-300 font-black'
                        : isDeceasedFormer
                        ? 'text-stone-600 dark:text-stone-300 font-black'
                        : spStatus.isCurrentExplicit
                        ? 'text-emerald-700 dark:text-emerald-300 font-black'
                        : 'text-natural-sub dark:text-slate-400'
                    }`}
                  >
                    {isDivorced
                      ? tr('همسر قبلی (طلاق)', 'زوج سابق (انفصال)', 'Previous Spouse')
                      : isDeceasedFormer
                      ? tr('همسر قبلی', 'زوج سابق', 'Previous Spouse')
                      : spStatus.isCurrentExplicit
                      ? spStatus.activeCount > 1
                        ? `${tr('همسر فعلی', 'الزوج الحالي', 'Current Spouse')} ${fmt(spStatus.activeIndex)}`
                        : tr('همسر فعلی', 'الزوج الحالي', 'Current Spouse')
                      : tr('همسر', 'الزوج/ة', 'Spouse')}
                  </span>
                  <div
                    className={`px-3 py-2 rounded-xl border-2 shadow-2xs flex items-center gap-2 min-w-[125px] max-w-[170px] ${
                      isDivorced
                        ? 'bg-amber-50/90 dark:bg-amber-950/50 border-amber-300 dark:border-amber-700'
                        : isDeceasedFormer
                        ? 'bg-stone-100/90 dark:bg-stone-900/60 border-stone-300 dark:border-stone-700'
                        : 'bg-purple-50 dark:bg-purple-950/50 border-purple-300 dark:border-purple-700'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-lg text-white flex items-center justify-center text-xs font-bold shrink-0 ${
                        isDivorced ? 'bg-amber-600' : isDeceasedFormer ? 'bg-stone-500' : 'bg-purple-600'
                      }`}
                    >
                      {sp.avatar && !spProtected ? (
                        <img src={sp.avatar} alt={tr('همسر', 'الزوج/ة', 'Spouse')} className="w-full h-full object-cover rounded-lg" />
                      ) : (
                        spInitial
                      )}
                    </div>
                    <div className={`overflow-hidden ${alignText}`}>
                      <span
                        className={`text-xs font-black truncate block ${
                          isDivorced
                            ? 'text-amber-950 dark:text-amber-200'
                            : isDeceasedFormer
                            ? 'text-stone-800 dark:text-stone-200'
                            : 'text-purple-950 dark:text-purple-200'
                        }`}
                      >
                        {spNames.firstName} {spNames.lastName}
                      </span>
                      <span
                        className={`text-[9.5px] block truncate ${
                          isDivorced
                            ? 'text-amber-700 dark:text-amber-300 font-bold'
                            : isDeceasedFormer
                            ? 'text-stone-600 dark:text-stone-400 font-bold'
                            : 'text-purple-700 dark:text-purple-300'
                        }`}
                      >
                        {isDivorced
                          ? tr('همسر قبلی (متارکه)', 'زوج سابق', 'Previous Spouse')
                          : isDeceasedFormer
                          ? !spProtected
                            ? tr('همسر قبلی (درگذشته)', 'زوج سابق (متوفى)', 'Previous (Deceased)')
                            : tr('همسر قبلی', 'زوج سابق', 'Previous Spouse')
                          : sp.clan && !spProtected
                          ? `${tr('طایفه', 'عشيرة', 'Clan')} ${getLocalizedText(sp.clan, language)}`
                          : spStatus.isCurrentExplicit
                          ? tr('همسر فعلی', 'الزوج الحالي', 'Current Spouse')
                          : tr('همسر قانونی', 'الزوج/ة الشرعي', 'Spouse')}
                      </span>
                    </div>
                  </div>
                </div>
              </React.Fragment>
            );
          })}
        </div>

        {/* ==============================================================
            TIER 3: CHILDREN
            ============================================================== */}
        {children.length > 0 && (
          <div className="w-full flex flex-col items-center relative mt-1">
            <div className="w-0.5 h-5 bg-emerald-600 dark:bg-emerald-400" />
            <div className="w-3/4 max-w-sm h-0.5 bg-emerald-400 dark:bg-emerald-600 relative flex items-center justify-center">
              <div className="text-[9.5px] font-bold bg-emerald-50 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-200 px-2 py-0.5 rounded-full border border-emerald-300">
                {fmt(children.length)} {tr('فرزند متصل در درخت', 'أبناء مرتبطون بالشجرة', 'linked child(ren)')}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2 mt-2 max-w-lg">
              {children.map((child, cIdx) => {
                const cProtected = isFemaleMemberLocked(child, allMembers, privacyUnlocked);
                const cNames = cProtected
                  ? { firstName: getMaskedRelativeLabel(isMotherWithOutsideSpouse(child, allMembers) ? 'mother' : 'lady', language), lastName: '' }
                  : getLocalizedMemberFirstLast(child, language);
                return (
                  <div
                    key={`live_child_${child.id || cIdx}_${cIdx}`}
                    className="px-2.5 py-1.5 rounded-lg bg-amber-50/80 dark:bg-slate-800 border border-amber-300/70 dark:border-slate-700 flex items-center gap-1.5 text-xs shadow-2xs"
                  >
                    <Baby className="w-3 h-3 text-amber-700 dark:text-amber-400" />
                    <span className="font-bold text-natural-dark dark:text-slate-200">
                      {cNames.firstName} {cNames.lastName}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Footer Info / Status note */}
      <div className="flex items-center justify-between text-[11px] text-natural-sub dark:text-slate-400 px-1 gap-2">
        <div className="flex items-center gap-1.5 text-emerald-800 dark:text-emerald-300 font-bold">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>
            {tr(
              'تغییرات قبل از ذخیره نهایی در این بخش اعتبارسنجی و پیش‌نمایش می‌شوند.',
              'يتم التحقق من صحة التعديلات ومعاينتها هنا قبل الحفظ النهائي.',
              'Changes are validated and previewed here before final save.'
            )}
          </span>
        </div>
        <span className="hidden sm:inline-block text-[10px] text-amber-900/80 dark:text-amber-300">
          {tr('خاندان صدیقی کاریان', 'آل الصديقي في كاريان', 'Seddiqi Clan of Karian')}
        </span>
      </div>
    </div>
  );
}
