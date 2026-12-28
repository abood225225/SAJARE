/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import { FamilyMember } from '../types';
import { X, Search, Sliders, User, ArrowRight, BookOpen } from 'lucide-react';
import { memberMatchesNotesOrBio } from '../utils/branchHelper';
import VoiceSearchButton from './VoiceSearchButton';
import { useLanguage } from '../utils/i18n';
import {
  formatLocalizedDigits,
  getLocalizedMemberFirstLast,
  getLocalizedText,
  toArabicScriptName,
  transliterateFaToEn,
} from '../utils/nameTransliteration';
import {
  useGenderPrivacyUnlocked,
  isFemaleMemberLocked,
  getDisplayMemberName,
} from '../utils/genderPrivacy';

interface AdvancedSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  members: Record<string, FamilyMember>;
  onSelectResult: (memberId: string) => void;
  initialQuery?: string;
}

export default function AdvancedSearchModal({
  isOpen,
  onClose,
  members,
  onSelectResult,
  initialQuery = '',
}: AdvancedSearchModalProps) {
  const { language, dir, isRtl, tr } = useLanguage();
  const fmt = (val: string | number) => formatLocalizedDigits(String(val), language);
  const isPrivacyUnlocked = useGenderPrivacyUnlocked();

  // Input States
  const [name, setName] = useState(initialQuery);
  const [lastName, setLastName] = useState('');
  const [fatherName, setFatherName] = useState('');
  const [grandfatherName, setGrandfatherName] = useState('');
  const [notesQuery, setNotesQuery] = useState('');

  const matchesMemberField = (
    m: FamilyMember | null | undefined,
    q: string,
    field: 'first' | 'last',
    isLocked: boolean
  ): boolean => {
    if (!m || !q) return false;
    if (isLocked) {
      const masked = getLocalizedMemberFirstLast(m, language, {
        isProtectedFemale: true,
        isMaternalOutsideMother: true,
      });
      if (field === 'first') {
        return (
          masked.firstName.toLowerCase().includes(q) ||
          'والده محترمه'.includes(q) ||
          'الوالدة المحترمة'.includes(q) ||
          'respected mother'.includes(q)
        );
      }
      return (
        masked.lastName.toLowerCase().includes(q) ||
        'محفوظ'.includes(q) ||
        'protected'.includes(q)
      );
    }

    if (field === 'first') {
      const candidates = [
        m.firstName,
        m.firstNameEn,
        m.firstNameAr,
        transliterateFaToEn(m.firstName),
        toArabicScriptName(m.firstName),
        m.officialName,
        transliterateFaToEn(m.officialName),
        toArabicScriptName(m.officialName),
        m.nickname,
        transliterateFaToEn(m.nickname),
        toArabicScriptName(m.nickname),
      ];
      return candidates.some((c) => Boolean(c && c.toLowerCase().includes(q)));
    }

    const lastCandidates = [
      m.lastName,
      m.lastNameEn,
      m.lastNameAr,
      transliterateFaToEn(m.lastName),
      toArabicScriptName(m.lastName),
    ];
    return lastCandidates.some((c) => Boolean(c && c.toLowerCase().includes(q)));
  };

  // Search Logic
  const filteredResults = useMemo(() => {
    try {
      if (!members || typeof members !== 'object') return [];
      const qName = (name || '').trim().toLowerCase();
      const qLastName = (lastName || '').trim().toLowerCase();
      const qFather = (fatherName || '').trim().toLowerCase();
      const qGrandfather = (grandfatherName || '').trim().toLowerCase();
      const qNotes = (notesQuery || '').trim().toLowerCase();

      // If all fields are empty, show nothing
      if (!qName && !qLastName && !qFather && !qGrandfather && !qNotes) {
        return [];
      }

      return (Object.values(members) as FamilyMember[]).filter((m) => {
        if (!m || typeof m !== 'object' || !m.id) return false;
        if (isFemaleMemberLocked(m, members, isPrivacyUnlocked)) {
          return false;
        }

        // 1. Name Match (matches Persian, Arabic, English/transliterated firstName, officialName, or nickname)
        if (qName && !matchesMemberField(m, qName, 'first', false)) {
          return false;
        }

        // 2. Last Name Match
        if (qLastName && !matchesMemberField(m, qLastName, 'last', false)) {
          return false;
        }

        // Fetch Father and Grandfather
        const father = m.fatherId && members[m.fatherId] ? members[m.fatherId] : null;
        const grandfather = father && father.fatherId && members[father.fatherId] ? members[father.fatherId] : null;

        // 3. Father Name Match
        if (qFather) {
          const isFatherLocked = Boolean(father && isFemaleMemberLocked(father, members, isPrivacyUnlocked));
          if (isFatherLocked || !matchesMemberField(father, qFather, 'first', false)) {
            return false;
          }
        }

        // 4. Grandfather Name Match
        if (qGrandfather) {
          const isGrandfatherLocked = Boolean(
            grandfather && isFemaleMemberLocked(grandfather, members, isPrivacyUnlocked)
          );
          if (isGrandfatherLocked || !matchesMemberField(grandfather, qGrandfather, 'first', false)) {
            return false;
          }
        }

        // 5. Notes, Bio & Historical Events Match
        if (qNotes) {
          try {
            const noteMatch = memberMatchesNotesOrBio(m, qNotes, language);
            if (!noteMatch || !noteMatch.matched) {
              return false;
            }
          } catch {
            return false;
          }
        }

        return true;
      });
    } catch (err) {
      console.error('AdvancedSearchModal filtering error:', err);
      return [];
    }
  }, [name, lastName, fatherName, grandfatherName, notesQuery, members, isPrivacyUnlocked, language]);

  // Quick reset helper
  const handleClear = () => {
    setName('');
    setLastName('');
    setFatherName('');
    setGrandfatherName('');
    setNotesQuery('');
  };

  if (!isOpen) return null;

  return (
    <div
      dir={dir}
      className={`fixed inset-0 bg-natural-dark/45 backdrop-blur-xs flex items-center justify-center z-50 p-4 ${
        isRtl ? 'text-right' : 'text-left'
      }`}
      id="advanced-search-modal-overlay"
    >
      <div
        className="bg-white border border-natural-border/90 rounded-2xl w-full max-w-2xl shadow-2xl flex flex-col max-h-[90vh] overflow-hidden animate-in fade-in zoom-in-95 duration-200"
        id="advanced-search-modal-box"
      >
        {/* Header */}
        <div
          className="flex justify-between items-center px-6 py-4 border-b border-natural-border/60 bg-gradient-to-r from-amber-500/5 to-transparent"
          id="advanced-search-header"
        >
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-amber-500/15 border border-amber-500/30 rounded-xl text-amber-800">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-black text-natural-dark text-base">
                {tr(
                  'جستجوی پیشرفته اعضای خاندان',
                  'البحث المتقدم في أعضاء العائلة',
                  'Advanced Family Member Search'
                )}
              </h2>
              <p className="text-[10.5px] text-natural-sub mt-0.5">
                {tr(
                  'جستجوی جامع در وقایع تاریخی، یادداشت‌ها، شرح‌حال و نسب خانوادگی',
                  'بحث شامل في الأحداث التاريخية والملاحظات والسيرة الذاتية وسلسلة النسب',
                  'Comprehensive search across historical events, notes, biographies & lineage'
                )}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 hover:bg-natural-footer/80 rounded-xl text-natural-sub hover:text-natural-dark transition-colors cursor-pointer"
            id="advanced-search-btn-close"
            title={tr('بستن', 'إغلاق', 'Close')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Inputs Panel */}
        <div className="p-5 sm:p-6 bg-natural-footer/30 border-b border-natural-border/40 space-y-4" id="advanced-search-inputs-container">
          {/* 1. Identity & Genealogy Inputs Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 animate-in fade-in duration-200">
              {/* Name */}
              <div className="space-y-1">
                <label className="block text-[11px] font-black text-natural-dark">
                  {tr('نام عضو', 'اسم العضو', 'First Name')}
                </label>
                <div className="relative">
                  <input
                    type="text"
                    placeholder={tr('مثال: عبدالخالق...', 'مثال: عبد الخالق...', 'e.g. Abdalkhaleq...')}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className={`w-full pr-9 pl-9 py-2.5 bg-white border border-natural-border rounded-xl text-xs text-natural-dark placeholder-natural-sub/60 focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary transition-all ${
                      isRtl ? 'text-right' : 'text-left'
                    } font-medium`}
                    id="search-input-firstname"
                    autoFocus
                  />
                  <User className={`absolute top-3 w-3.5 h-3.5 text-natural-sub ${isRtl ? 'right-3' : 'left-3'}`} />
                  <div className={`absolute top-2 ${isRtl ? 'left-2' : 'right-2'}`}>
                    <VoiceSearchButton size="sm" onSearchResult={(text) => setName(text)} />
                  </div>
                </div>
              </div>

              {/* Father Name */}
              <div className="space-y-1">
                <label className="text-[11px] font-black text-emerald-950 flex items-center justify-between">
                  <span>{tr('نام پدر', 'اسم الأب', "Father's Name")}</span>
                  <span className="text-[9.5px] px-2 py-0.2 rounded-full bg-emerald-100 text-emerald-800 font-bold">
                    {tr('جستجو بر اساس نام پدر', 'البحث باسم الأب', 'Filter by Father')}
                  </span>
                </label>
                <div className="relative">
                  <input
                    type="text"
                    placeholder={tr('مثال: عبدالله...', 'مثال: عبد الله...', 'e.g. Abdullah...')}
                    value={fatherName}
                    onChange={(e) => setFatherName(e.target.value)}
                    className={`w-full pr-9 pl-9 py-2.5 bg-white border border-emerald-300 rounded-xl text-xs text-natural-dark placeholder-natural-sub/60 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-all ${
                      isRtl ? 'text-right' : 'text-left'
                    } font-medium shadow-2xs`}
                    id="search-input-father"
                  />
                  <User className={`absolute top-3 w-3.5 h-3.5 text-emerald-700 ${isRtl ? 'right-3' : 'left-3'}`} />
                  <div className={`absolute top-2 ${isRtl ? 'left-2' : 'right-2'}`}>
                    <VoiceSearchButton size="sm" onSearchResult={(text) => setFatherName(text)} />
                  </div>
                </div>
              </div>

              {/* Last Name */}
              <div className="space-y-1">
                <label className="block text-[11px] font-bold text-natural-dark">
                  {tr('نام خانوادگی', 'اسم العائلة', 'Last Name')}
                </label>
                <div className="relative">
                  <input
                    type="text"
                    placeholder={tr('مثال: صدیقی...', 'مثال: الصديقي...', 'e.g. Seddiqi...')}
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    className={`w-full pr-9 pl-9 py-2 bg-white border border-natural-border rounded-xl text-xs text-natural-dark placeholder-natural-sub/60 focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary transition-all ${
                      isRtl ? 'text-right' : 'text-left'
                    }`}
                    id="search-input-lastname"
                  />
                  <User className={`absolute top-2.5 w-3.5 h-3.5 text-natural-sub ${isRtl ? 'right-3' : 'left-3'}`} />
                  <div className={`absolute top-1.5 ${isRtl ? 'left-2' : 'right-2'}`}>
                    <VoiceSearchButton size="sm" onSearchResult={(text) => setLastName(text)} />
                  </div>
                </div>
              </div>

              {/* Grandfather Name */}
              <div className="space-y-1">
                <label className="block text-[11px] font-bold text-natural-dark">
                  {tr('نام پدربزرگ (پدری)', 'اسم الجد (للأب)', "Paternal Grandfather's Name")}
                </label>
                <div className="relative">
                  <input
                    type="text"
                    placeholder={tr('مثال: عبدالله...', 'مثال: عبد الله...', 'e.g. Abdullah...')}
                    value={grandfatherName}
                    onChange={(e) => setGrandfatherName(e.target.value)}
                    className={`w-full ${isRtl ? 'pr-9 pl-3 text-right' : 'pl-9 pr-3 text-left'} py-2 bg-white border border-natural-border rounded-xl text-xs text-natural-dark placeholder-natural-sub/60 focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary transition-all`}
                    id="search-input-grandfather"
                  />
                  <User className={`absolute top-2.5 w-3.5 h-3.5 text-natural-sub ${isRtl ? 'right-3' : 'left-3'}`} />
                </div>
              </div>
          </div>

          {/* 2. Dedicated & Highlighted Historical Events & Notes Field */}
          <div className="bg-amber-50/90 dark:bg-amber-950/25 border border-amber-300 dark:border-amber-700/60 p-3 rounded-2xl shadow-xs space-y-2 animate-in fade-in duration-200">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-black text-amber-950 dark:text-amber-200 flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                  <span>
                    {tr(
                      'جستجو در وقایع تاریخی، اسناد و یادداشت‌ها:',
                      'البحث في الأحداث التاريخية والوثائق والملاحظات:',
                      'Search Historical Events, Documents & Notes:'
                    )}
                  </span>
                </label>
                <span className="text-[9px] px-2 py-0.5 rounded-full bg-amber-200/80 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200 font-bold">
                  {tr('متن رویدادها', 'نص الأحداث', 'Full-Text Notes')}
                </span>
              </div>

              <div className="relative">
                <input
                  type="text"
                  placeholder={tr(
                    'مثال: سفر حج، روستای کاریان، دبیر، کدخدا، شعر حافظ، اسناد خطی...',
                    'مثال: رحلة الحج، قرية كاريان، معلم، وثائق تاريخية...',
                    'e.g. Hajj, Karian village, teacher, manuscripts...'
                  )}
                  value={notesQuery}
                  onChange={(e) => setNotesQuery(e.target.value)}
                  className={`w-full pr-9 pl-12 py-2 bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 rounded-xl text-xs text-natural-dark dark:text-slate-100 placeholder-natural-sub/60 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-amber-500 transition-all ${
                    isRtl ? 'text-right' : 'text-left'
                  } shadow-2xs font-medium`}
                  id="search-input-notes"
                />
                <BookOpen className={`absolute top-2.5 w-3.5 h-3.5 text-amber-600 ${isRtl ? 'right-3' : 'left-3'}`} />
                <div className={`absolute top-1.5 flex items-center gap-1 ${isRtl ? 'left-2' : 'right-2'}`}>
                  {notesQuery && (
                    <button
                      type="button"
                      onClick={() => setNotesQuery('')}
                      className="p-1 hover:bg-natural-footer rounded-lg text-natural-sub text-[10px] cursor-pointer"
                      title={tr('پاک کردن', 'مسح', 'Clear')}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <VoiceSearchButton size="sm" onSearchResult={(text) => setNotesQuery(text)} />
                </div>
              </div>
          </div>

          {/* Controls / Reset Buttons */}
          <div className="flex items-center justify-between pt-1">
            <span className="text-[10px] text-natural-sub">
              {filteredResults.length > 0 &&
                tr(
                  `${fmt(filteredResults.length)} عضو منطبق پیدا شد`,
                  `تم العثور على ${fmt(filteredResults.length)} عضو مطابق`,
                  `${fmt(filteredResults.length)} matching member(s) found`
                )}
            </span>
            <button
              onClick={handleClear}
              disabled={!name && !lastName && !fatherName && !grandfatherName && !notesQuery}
              className="px-3.5 py-1.5 rounded-xl text-[10px] font-bold bg-white hover:bg-natural-border/40 text-natural-text border border-natural-border disabled:opacity-40 transition-colors cursor-pointer shadow-2xs"
              id="search-btn-clear"
            >
              {tr('پاک کردن همه فیلترها', 'مسح جميع الفلاتر', 'Clear All Filters')}
            </button>
          </div>
        </div>

        {/* Results Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-3" id="advanced-search-results-wrapper">
          <h3 className="text-xs font-bold text-natural-dark flex items-center justify-between">
            <span>
              {filteredResults.length > 0
                ? tr(
                    `نتایج یافت شده (${fmt(filteredResults.length)} عضو)`,
                    `النتائج (${fmt(filteredResults.length)} عضو)`,
                    `Search Results (${fmt(filteredResults.length)} members)`
                  )
                : tr('لیست نتایج جستجو', 'قائمة نتائج البحث', 'Search Results')}
            </span>
            {notesQuery && (
              <span className="text-[10px] text-amber-800 bg-amber-100/70 px-2 py-0.5 rounded-md font-normal">
                {tr(`منطبق با واقعه: «${notesQuery}»`, `مطابق للحدث: "${notesQuery}"`, `Matched note: "${notesQuery}"`)}
              </span>
            )}
          </h3>

          {filteredResults.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" id="advanced-search-results-grid">
              {filteredResults.map((m) => {
                if (!m) return null;
                const isLockedFemale = isFemaleMemberLocked(m, members, isPrivacyUnlocked);
                const displayFull = getDisplayMemberName(m, members, isPrivacyUnlocked, language, 'lady');

                const father = m.fatherId && members ? members[m.fatherId] : null;
                const grandfather = father && father.fatherId && members ? members[father.fatherId] : null;
                const fatherLoc = father && !isFemaleMemberLocked(father, members, isPrivacyUnlocked)
                  ? getLocalizedMemberFirstLast(father, language)
                  : null;
                const grandfatherLoc = grandfather && !isFemaleMemberLocked(grandfather, members, isPrivacyUnlocked)
                  ? getLocalizedMemberFirstLast(grandfather, language)
                  : null;

                const birthYear = m.birthDate ? fmt(m.birthDate.split('/')[0]) : '?';
                let notesMatch = null;
                try {
                  notesMatch = !isLockedFemale && notesQuery.trim()
                    ? memberMatchesNotesOrBio(m, notesQuery.trim(), language)
                    : null;
                } catch {
                  notesMatch = null;
                }

                return (
                  <button
                    key={m.id}
                    onClick={() => {
                      onSelectResult(m.id);
                      onClose();
                    }}
                    className={`w-full ${isRtl ? 'text-right' : 'text-left'} p-3.5 bg-white border rounded-2xl transition-all hover:shadow-md flex flex-col gap-1.5 text-natural-text relative group cursor-pointer ${
                      notesMatch?.matched
                        ? 'border-amber-300 hover:border-amber-500 bg-amber-50/20'
                        : 'border-natural-border/70 hover:border-primary'
                    }`}
                    id={`advanced-search-result-item-${m.id}`}
                  >
                    <div className="flex justify-between items-start w-full gap-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-black text-natural-dark text-xs group-hover:text-primary transition-colors">
                          {displayFull}
                        </span>
                        {!isLockedFemale && m.officialName && (
                          <span className="text-[9.5px] font-bold text-amber-800 bg-amber-100/90 border border-amber-300 px-1.5 py-0.2 rounded shrink-0">
                            {tr('شناسنامه:', 'الاسم الرسمي:', 'Official:')}{' '}
                            {getLocalizedText(m.officialName, language)}
                          </span>
                        )}
                        {fatherLoc && fatherLoc.firstName ? (
                          <span className="text-[10px] font-black text-emerald-900 bg-emerald-100/90 px-2.5 py-0.5 rounded-lg border border-emerald-300 shrink-0">
                            {tr('نام پدر:', 'الأب:', 'Father:')} {fatherLoc.firstName}
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold text-amber-800 bg-amber-50 px-1.5 py-0.5 rounded-lg border border-amber-200 shrink-0">
                            {tr('ریشه تبار', 'جذر النسب', 'Lineage Root')}
                          </span>
                        )}
                        {!isLockedFemale && m.occupation && (
                          <span className="text-[9.5px] text-natural-sub">
                            ({getLocalizedText(m.occupation, language)})
                          </span>
                        )}
                      </div>
                      <span className="text-[9px] font-mono bg-natural-footer px-2 py-0.5 rounded-md border border-natural-border/30 text-natural-sub shrink-0">
                        {m.isDeceased
                          ? tr('درگذشته', 'متوفى', 'Deceased')
                          : tr('زنده', 'على قيد الحياة', 'Living')}{' '}
                        ({birthYear})
                      </span>
                    </div>

                    {/* Parents Genealogy line */}
                    <div className={`text-[10px] text-natural-sub space-y-0.5 ${isRtl ? 'text-right' : 'text-left'}`}>
                      {fatherLoc && fatherLoc.firstName && (
                        <div>
                          <span>{tr('نام پدر:', 'اسم الأب:', 'Father:')} </span>
                          <span className="font-semibold text-natural-text">{fatherLoc.firstName}</span>
                        </div>
                      )}
                      {grandfatherLoc && grandfatherLoc.firstName && (
                        <div>
                          <span>{tr('نام پدربزرگ:', 'اسم الجد:', 'Grandfather:')} </span>
                          <span className="font-semibold text-natural-text">{grandfatherLoc.firstName}</span>
                        </div>
                      )}
                    </div>

                    {/* Matched Note / Bio / Historical Event Snippet */}
                    {notesMatch?.matched && notesMatch.snippet && (
                      <div
                        className={`text-[10px] text-amber-950 bg-amber-100/70 border border-amber-300/80 rounded-xl p-2.5 mt-1 flex items-start gap-2 ${
                          isRtl ? 'text-right' : 'text-left'
                        } w-full shadow-2xs`}
                      >
                        <BookOpen className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
                        <div className="flex flex-col gap-0.5">
                          <span className="font-bold text-[9px] text-amber-800">
                            {tr('واقعه تاریخی / یادداشت منطبق:', 'الحدث التاريخي / الملاحظة المطابقة:', 'Matched Historical Event / Note:')}
                          </span>
                          <span className="line-clamp-2 font-medium leading-relaxed">{notesMatch.snippet}</span>
                        </div>
                      </div>
                    )}

                    <div className={`absolute bottom-3 opacity-0 group-hover:opacity-100 transition-opacity ${isRtl ? 'left-3' : 'right-3'}`}>
                      <ArrowRight className={`w-4 h-4 text-primary ${isRtl ? 'rotate-180' : ''}`} />
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="text-center py-12 text-natural-sub space-y-2" id="search-no-query-placeholder">
              <Search className="w-8 h-8 mx-auto opacity-30" />
              <p className="text-xs">
                {name || lastName || fatherName || grandfatherName || notesQuery
                  ? tr(
                      'عضوی با این مشخصات یا در وقایع تاریخی یافت نشد.',
                      'لم يتم العثور على أي عضو بهذه المواصفات.',
                      'No matching family member or historical record was found.'
                    )
                  : tr(
                      'لطفاً عبارت واقعه تاریخی، نام یا نسب مورد نظر را وارد نمایید.',
                      'يرجى إدخال الاسم أو اسم الأب أو عبارة من السيرة للبحث.',
                      'Enter a name, ancestor, or historical keyword to search.'
                    )}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
