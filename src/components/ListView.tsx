/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect } from 'react';
import { FamilyMember, Gender } from '../types';
import { Search, Eye, Edit2, Trash2, ShieldAlert, User, ArrowUpDown, SortAsc, BookOpen, ChevronRight, ChevronLeft, Lock, X, Check, FileText, Sparkles, Save, ZoomIn } from 'lucide-react';
import { getAvatarConfig, parseBirthDateToComparableValue } from '../utils/layout';
import { memberMatchesNotesOrBio } from '../utils/branchHelper';
import VoiceSearchButton from './VoiceSearchButton';
import LazyAvatar from './LazyAvatar';
import PortraitLightboxModal from './PortraitLightboxModal';
import {
  isGenderPrivacyUnlocked,
  useGenderPrivacyUnlocked,
  setGenderPrivacyUnlocked,
  verifyGenderPasscodeAsync,
  isFemaleMemberLocked,
  getDisplayMemberName,
  getMaskedRelativeLabel,
} from '../utils/genderPrivacy';
import { isSectionPasscodeRequired } from '../utils/sectionSecurity';
import { useLanguage } from '../utils/i18n';
import {
  formatLocalizedDigits,
  getLocalizedMemberFullName,
  getLocalizedText,
  matchesMemberLocalizedQuery
} from '../utils/nameTransliteration';

interface ListViewProps {
  members: Record<string, FamilyMember>;
  onSelectMember: (id: string) => void;
  onEditMember: (member: FamilyMember) => void;
  onDeleteMember: (id: string) => void;
  onAddMember?: () => void;
  isAdmin?: boolean;
}

type SortOption =
  | 'default'
  | 'lineage-root'
  | 'firstName-asc'
  | 'firstName-desc'
  | 'officialName-asc'
  | 'officialName-desc'
  | 'lastName-asc'
  | 'lastName-desc'
  | 'age-asc'
  | 'age-desc';

export default function ListView({
  members,
  onSelectMember,
  onEditMember,
  onDeleteMember,
  onAddMember,
  isAdmin = false,
}: ListViewProps) {
  const { language, dir, isRtl, tr } = useLanguage();
  const [search, setSearch] = useState('');
  const sessionPrivacyUnlocked = useGenderPrivacyUnlocked();
  const isPrivacyUnlocked = sessionPrivacyUnlocked;
  // Default to 'male' when female privacy is locked so hidden females are not exposed
  const [genderFilter, setGenderFilter] = useState<string>(() => (isAdmin && isGenderPrivacyUnlocked() ? 'all' : 'male'));
  const [isPasscodeModalOpen, setIsPasscodeModalOpen] = useState<boolean>(false);
  const [pendingGenderFilter, setPendingGenderFilter] = useState<string>('all');
  const [passcodeVal, setPasscodeVal] = useState<string>('');
  const [passcodeError, setPasscodeError] = useState<string>('');

  useEffect(() => {
    if (!isPrivacyUnlocked && genderFilter !== 'male') {
      setGenderFilter('male');
    } else if (isAdmin && isPrivacyUnlocked && genderFilter === 'male') {
      setGenderFilter('all');
    }
  }, [isPrivacyUnlocked, isAdmin]);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [sortOption, setSortOption] = useState<SortOption>('default');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Quick edit modal specifically for editing colloquial name & official name separately
  const [quickEditMember, setQuickEditMember] = useState<FamilyMember | null>(null);
  const [quickColloquialName, setQuickColloquialName] = useState<string>('');
  const [quickOfficialName, setQuickOfficialName] = useState<string>('');
  const [quickLastName, setQuickLastName] = useState<string>('');
  const [quickSaveSuccess, setQuickSaveSuccess] = useState<boolean>(false);
  const [quickEditError, setQuickEditError] = useState<string>('');
  const [lightboxMember, setLightboxMember] = useState<FamilyMember | null>(null);

  // Exact gender counts for badges
  const { maleCount, femaleCount, totalCount } = useMemo(() => {
    let mCount = 0;
    let fCount = 0;
    const all = Object.values(members);
    for (const m of all) {
      if (m?.gender === 'female') fCount++;
      else if (m?.gender === 'male') mCount++;
    }
    return { maleCount: mCount, femaleCount: fCount, totalCount: all.length };
  }, [members]);

  // Filter members list
  const filteredList = useMemo(() => {
    try {
      const q = (search || '').trim().toLowerCase();
      return Object.values(members).filter((m) => {
        if (!m || typeof m !== 'object') return false;
        const isLockedFemale = isFemaleMemberLocked(m, members, isPrivacyUnlocked);

        if (isLockedFemale) {
          return false;
        }

        let matchSearch = true;
        if (q) {
          const mFirst = String(m.firstName || '').toLowerCase();
          const mLast = String(m.lastName || '').toLowerCase();
          const fullName = `${mFirst} ${mLast}`.trim().toLowerCase();
          const mClan = m.clan ? String(m.clan).toLowerCase() : '';
          const mOccupation = m.occupation ? String(m.occupation).toLowerCase() : '';
          const mBirthPlace = m.birthPlace ? String(m.birthPlace).toLowerCase() : '';
          const mDeathPlace = m.deathPlace ? String(m.deathPlace).toLowerCase() : '';
          const mResidence = m.currentResidence ? String(m.currentResidence).toLowerCase() : '';

          const father = m.fatherId && members[m.fatherId] ? members[m.fatherId] : null;
          const fatherLocked = father ? isFemaleMemberLocked(father, members, isPrivacyUnlocked) : false;
          const fatherFirst = father && !fatherLocked ? (father.firstName || '').toLowerCase() : '';
          const fatherFull = father && !fatherLocked ? `${father.firstName || ''} ${father.lastName || ''}`.trim().toLowerCase() : '';
          const fatherSon = fatherFirst ? `فرزند ${fatherFirst}` : '';

          const mother = m.motherId && members[m.motherId] ? members[m.motherId] : null;
          const motherLocked = mother ? isFemaleMemberLocked(mother, members, isPrivacyUnlocked) : false;
          const motherFirst = mother && !motherLocked ? (mother.firstName || '').toLowerCase() : '';
          const motherFull = mother && !motherLocked ? `${mother.firstName || ''} ${mother.lastName || ''}`.trim().toLowerCase() : '';
          const motherChild = motherFirst ? `فرزند ${motherFirst}` : '';

          const sIds = Array.isArray(m.spouseIds) ? m.spouseIds : (m.spouseId ? [m.spouseId] : []);
          const spouseNames = sIds
            .map((sId) => {
              const sp = members[sId];
              if (!sp || isFemaleMemberLocked(sp, members, isPrivacyUnlocked)) return '';
              return `${sp.firstName || ''} ${sp.lastName || ''}`.toLowerCase();
            })
            .filter(Boolean)
            .join(' ');

          const isFemaleQuery = ['زن', 'خانم', 'بانو', 'بانوان', 'دختر', 'مؤنث', 'مونث', 'female', 'woman', 'امرأة', 'سيدة', 'أنثى'].some(k => q.includes(k));
          const isMaleQuery = ['مرد', 'آقا', 'آقایان', 'پسر', 'مذکر', 'male', 'man', 'رجل', 'ذكر'].some(k => q.includes(k));
          const matchKeywordGender = (isFemaleQuery && m.gender === 'female') || (isMaleQuery && m.gender === 'male');

          let noteMatch = { matched: false };
          try {
            noteMatch = memberMatchesNotesOrBio(m, q);
          } catch {
            noteMatch = { matched: false };
          }

          matchSearch =
            fullName.includes(q) ||
            mFirst.includes(q) ||
            mLast.includes(q) ||
            Boolean(m.officialName && String(m.officialName).toLowerCase().includes(q)) ||
            Boolean(m.nickname && String(m.nickname).toLowerCase().includes(q)) ||
            fatherFirst.includes(q) ||
            fatherFull.includes(q) ||
            fatherSon.includes(q) ||
            motherFirst.includes(q) ||
            motherFull.includes(q) ||
            motherChild.includes(q) ||
            spouseNames.includes(q) ||
            mClan.includes(q) ||
            mOccupation.includes(q) ||
            mBirthPlace.includes(q) ||
            mDeathPlace.includes(q) ||
            mResidence.includes(q) ||
            matchKeywordGender ||
            matchesMemberLocalizedQuery(m, q, members) ||
            Boolean(noteMatch && noteMatch.matched);
        }

        const matchGender =
          genderFilter === 'all'
            ? true
            : m.gender === genderFilter;
        const matchStatus =
          statusFilter === 'all' ||
          (statusFilter === 'alive' && !m.isDeceased) ||
          (statusFilter === 'deceased' && m.isDeceased);

        return matchSearch && matchGender && matchStatus;
      });
    } catch (err) {
      console.error('ListView filteredList error:', err);
      return [];
    }
  }, [members, search, genderFilter, statusFilter, isPrivacyUnlocked]);

  // Sort list
  const sortedList = useMemo(() => {
    if (sortOption === 'default') return filteredList;

    const localeCode = language === 'en' ? 'en' : language === 'ar' ? 'ar' : 'fa';

    if (sortOption === 'lineage-root') {
      const isLineageRoot = (m: FamilyMember) => {
        const father = m.fatherId && members[m.fatherId] ? members[m.fatherId] : null;
        return !(father && father.firstName);
      };

      const childrenMap = new Map<string, string[]>();
      const pushChild = (parentId: string | undefined, childId: string) => {
        if (!parentId || !members[parentId]) return;
        let arr = childrenMap.get(parentId);
        if (!arr) {
          arr = [];
          childrenMap.set(parentId, arr);
        }
        arr.push(childId);
      };
      for (const member of Object.values(members)) {
        if (!member || typeof member !== 'object') continue;
        pushChild(member.fatherId, member.id);
        pushChild(member.motherId, member.id);
      }

      const descendantCache = new Map<string, number>();
      const countDescendants = (rootId: string): number => {
        const cached = descendantCache.get(rootId);
        if (cached !== undefined) return cached;
        const visited = new Set<string>([rootId]);
        const queue: string[] = [rootId];
        while (queue.length > 0) {
          const curr = queue.shift()!;
          const kids = childrenMap.get(curr);
          if (!kids) continue;
          for (const kid of kids) {
            if (!visited.has(kid)) {
              visited.add(kid);
              queue.push(kid);
            }
          }
        }
        const total = Math.max(0, visited.size - 1);
        descendantCache.set(rootId, total);
        return total;
      };

      return [...filteredList].sort((a, b) => {
        const rootA = isLineageRoot(a);
        const rootB = isLineageRoot(b);
        if (rootA !== rootB) return rootA ? -1 : 1;

        if (rootA && rootB) {
          const descDiff = countDescendants(b.id) - countDescendants(a.id);
          if (descDiff !== 0) return descDiff;

          const birthA = parseBirthDateToComparableValue(a) ?? 99999999;
          const birthB = parseBirthDateToComparableValue(b) ?? 99999999;
          if (birthA !== birthB) return birthA - birthB;
        }

        const nameA = getLocalizedMemberFullName(a, language);
        const nameB = getLocalizedMemberFullName(b, language);
        return nameA.localeCompare(nameB, localeCode, { sensitivity: 'base' });
      });
    }

    return [...filteredList].sort((a, b) => {
      if (sortOption === 'age-asc' || sortOption === 'age-desc') {
        const valA = parseBirthDateToComparableValue(a);
        const valB = parseBirthDateToComparableValue(b);

        if (sortOption === 'age-asc') {
          // مسن‌ترین اول (تاریخ تولد کمتر/قدیمی‌تر اول، نامشخص در انتهای لیست)
          const compA = valA ?? 99999999;
          const compB = valB ?? 99999999;
          return compA - compB;
        } else {
          // جوان‌ترین اول (تاریخ تولد جدیدتر اول، نامشخص در انتهای لیست)
          if (valA === null && valB === null) return 0;
          if (valA === null) return 1;
          if (valB === null) return -1;
          return valB - valA;
        }
      }

      let valA = '';
      let valB = '';

      if (sortOption === 'firstName-asc' || sortOption === 'firstName-desc') {
        valA = getLocalizedMemberFullName(a, language);
        valB = getLocalizedMemberFullName(b, language);
      } else if (sortOption === 'officialName-asc' || sortOption === 'officialName-desc') {
        valA = `${getLocalizedText(a.officialName || a.firstName || '', language)} ${getLocalizedText(a.lastName || '', language)}`.trim();
        valB = `${getLocalizedText(b.officialName || b.firstName || '', language)} ${getLocalizedText(b.lastName || '', language)}`.trim();
      } else if (sortOption === 'lastName-asc' || sortOption === 'lastName-desc') {
        valA = `${getLocalizedText(a.lastName || '', language)} ${getLocalizedText(a.firstName || '', language)}`.trim();
        valB = `${getLocalizedText(b.lastName || '', language)} ${getLocalizedText(b.firstName || '', language)}`.trim();
      }

      const cmp = valA.localeCompare(valB, localeCode, { sensitivity: 'base' });
      return sortOption.endsWith('-desc') ? -cmp : cmp;
    });
  }, [filteredList, sortOption, language, members]);

  // Performance-friendly pagination for mobile and large trees
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(25);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, genderFilter, statusFilter, sortOption]);

  const totalPages = pageSize === -1 ? 1 : Math.max(1, Math.ceil(sortedList.length / pageSize));
  const paginatedList = useMemo(() => {
    if (pageSize === -1) return sortedList;
    const start = (currentPage - 1) * pageSize;
    return sortedList.slice(start, start + pageSize);
  }, [sortedList, currentPage, pageSize]);

  return (
    <div className={`flex-1 overflow-y-auto p-6 space-y-6 ${isRtl ? 'text-right' : 'text-left'} text-natural-text`} id="list-view-root" dir={dir}>
      {/* Page Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-natural-border pb-5" id="list-header">
        <div>
          <h2 className="text-xl font-bold text-natural-dark">{tr('لیست تمامی اعضای خانواده', 'قائمة جميع أفراد العائلة', 'All Family Members Directory')}</h2>
          <p className="text-xs text-natural-text/90 mt-1">{tr('امکان جستجو، فیلتر و مدیریت کلیه اعضا در یک نمای کلی', 'إمكانية البحث والتصفية وإدارة جميع الأعضاء في عرض واحد', 'Search, filter, and browse all family members in one place')}</p>
        </div>
        <div className="flex items-center gap-3">
          {onAddMember && (
            <button
              onClick={onAddMember}
              className="px-3.5 py-1.5 bg-primary hover:bg-primary-hover text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer active:scale-95"
            >
              <User className="w-3.5 h-3.5" />
              <span>{tr('افزودن عضو جدید', 'إضافة عضو جديد', 'Add New Member')}</span>
            </button>
          )}
          <div className="bg-primary/10 text-primary border border-primary/20 px-3 py-1.5 rounded-xl text-xs font-bold shadow-xs" id="list-counter">
            {tr(
              `تعداد کل اعضا: ${formatLocalizedDigits(Object.keys(members).length, language)} نفر`,
              `إجمالي الأعضاء: ${formatLocalizedDigits(Object.keys(members).length, language)} فرداً`,
              `Total Members: ${formatLocalizedDigits(Object.keys(members).length, language)}`
            )}
          </div>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 bg-white/60 backdrop-blur-sm p-4 rounded-2xl border border-natural-border shadow-xs" id="list-filters-toolbar">
        {/* Search Input */}
        <div className="relative" id="filter-search-group">
          <input
            type="text"
            placeholder={tr('جستجو بر اساس نام، نام پدر، وقایع تاریخی، یادداشت‌ها، شغل...', 'ابحث بالاسم، اسم الأب، الأحداث، الملاحظات، المهنة...', 'Search by name, father, history, notes, job...')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={`w-full ${isRtl ? 'pl-16 pr-4 text-right' : 'pr-16 pl-4 text-left'} py-2 border border-natural-border rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary text-natural-dark placeholder-natural-sub`}
            id="filter-search-input"
          />
          <div className={`absolute ${isRtl ? 'left-2' : 'right-2'} top-1 flex items-center gap-1`}>
            <VoiceSearchButton size="sm" onSearchResult={(text) => setSearch(text)} />
            <Search className="w-4 h-4 text-natural-sub" />
          </div>
        </div>

        {/* Gender Filter */}
        <div className="flex gap-1 bg-natural-footer/45 p-1 rounded-xl border border-natural-border/70" id="filter-gender-group">
          {isAdmin && isPrivacyUnlocked ? (
            <>
              <button
                type="button"
                onClick={() => setGenderFilter('all')}
                className={`flex-1 py-1.5 px-2 text-[11px] font-bold rounded-lg transition-all cursor-pointer text-center ${
                  genderFilter === 'all'
                    ? 'bg-white text-natural-dark border border-natural-border/40 shadow-xs font-black'
                    : 'text-natural-sub hover:text-natural-dark'
                }`}
                id="btn-filter-gender-admin-all"
              >
                <span>{tr('همه اعضا', 'جميع الأعضاء', 'All')}</span>
                <span className="text-[10px] opacity-75 font-mono mx-1">({formatLocalizedDigits(totalCount, language)})</span>
              </button>
              <button
                type="button"
                onClick={() => setGenderFilter('male')}
                className={`flex-1 py-1.5 px-2 text-[11px] font-bold rounded-lg transition-all cursor-pointer text-center ${
                  genderFilter === 'male'
                    ? 'bg-[#939A77]/25 text-primary border border-primary/30 shadow-xs font-black'
                    : 'text-natural-sub hover:text-natural-dark'
                }`}
                id="btn-filter-gender-admin-male"
              >
                <span>{tr('آقایان', 'الرجال', 'Men')}</span>
                <span className="text-[10px] opacity-80 font-mono mx-1">({formatLocalizedDigits(maleCount, language)})</span>
              </button>
              <button
                type="button"
                onClick={() => setGenderFilter('female')}
                className={`flex-1 py-1.5 px-2 text-[11px] font-bold rounded-lg transition-all cursor-pointer text-center ${
                  genderFilter === 'female'
                    ? 'bg-[#EBD9CE]/60 text-[#543b2b] border border-[#C3A18C]/60 shadow-xs font-black'
                    : 'text-natural-sub hover:text-natural-dark'
                }`}
                id="btn-filter-gender-admin-female"
              >
                <span>{tr('بانوان', 'النساء', 'Women')}</span>
                <span className="text-[10px] opacity-80 font-mono mx-1">({formatLocalizedDigits(femaleCount, language)})</span>
              </button>
            </>
          ) : isPrivacyUnlocked ? (
            <>
              <button
                type="button"
                onClick={() => setGenderFilter('all')}
                className={`flex-1 py-1.5 px-2 text-[11px] font-bold rounded-lg transition-all cursor-pointer text-center ${
                  genderFilter === 'all'
                    ? 'bg-white text-natural-dark border border-natural-border/40 shadow-xs font-black'
                    : 'text-natural-sub hover:text-natural-dark'
                }`}
                id="btn-filter-gender-all"
              >
                {tr('همه اعضا', 'جميع الأعضاء', 'All')}
              </button>
              <button
                type="button"
                onClick={() => setGenderFilter('male')}
                className={`flex-1 py-1.5 px-2 text-[11px] font-bold rounded-lg transition-all cursor-pointer text-center ${
                  genderFilter === 'male'
                    ? 'bg-[#939A77]/20 text-primary border border-primary/20 shadow-xs font-black'
                    : 'text-natural-sub hover:text-natural-dark'
                }`}
                id="btn-filter-gender-male"
              >
                {tr('آقایان', 'الرجال', 'Men')}
              </button>
              <button
                type="button"
                onClick={() => setGenderFilter('female')}
                className={`flex-1 py-1.5 px-2 text-[11px] font-bold rounded-lg transition-all cursor-pointer text-center ${
                  genderFilter === 'female'
                    ? 'bg-[#EBD9CE]/50 text-[#543b2b] border border-[#C3A18C]/50 shadow-xs font-black'
                    : 'text-natural-sub hover:text-natural-dark'
                }`}
                id="btn-filter-gender-female"
              >
                {tr('بانوان', 'النساء', 'Women')}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  setGenderFilter('male');
                  setGenderPrivacyUnlocked(false);
                }}
                className={`flex-1 py-1.5 text-[11px] font-bold rounded-lg transition-all cursor-pointer ${
                  genderFilter === 'male' ? 'bg-[#939A77]/20 text-primary border border-primary/20 shadow-xs font-black' : 'text-natural-sub hover:text-natural-dark'
                }`}
                id="btn-filter-gender-male"
              >
                {tr('فقط آقایان', 'الرجال فقط', 'Men Only')}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!isSectionPasscodeRequired('privacy')) {
                    setGenderPrivacyUnlocked(true);
                    setGenderFilter('all');
                    return;
                  }
                  setPendingGenderFilter('all');
                  setPasscodeVal('');
                  setPasscodeError('');
                  setIsPasscodeModalOpen(true);
                }}
                className={`flex-1 py-1.5 text-[11px] font-bold rounded-lg transition-all flex items-center justify-center gap-1 cursor-pointer ${
                  genderFilter === 'all' ? 'bg-white text-natural-dark border border-natural-border/30 shadow-xs' : 'text-natural-sub hover:text-natural-dark'
                }`}
                id="btn-filter-gender-all"
              >
                <span>{tr('همه اعضا', 'جميع الأعضاء', 'All Members')}</span>
                <Lock className="w-2.5 h-2.5 text-natural-sub" />
              </button>
            </>
          )}
        </div>

        {/* Status Filter */}
        <div className="flex gap-1 bg-natural-footer/45 p-1 rounded-xl border border-natural-border/70" id="filter-status-group">
          <button
            onClick={() => setStatusFilter('all')}
            className={`flex-1 py-1.5 text-[11px] font-bold rounded-lg transition-all cursor-pointer ${
              statusFilter === 'all' ? 'bg-white text-natural-dark border border-natural-border/30 shadow-xs' : 'text-natural-sub hover:text-natural-dark'
            }`}
            id="btn-filter-status-all"
          >
            {tr('همه وضعیت‌ها', 'كل الحالات', 'All Statuses')}
          </button>
          <button
            onClick={() => setStatusFilter('alive')}
            className={`flex-1 py-1.5 text-[11px] font-bold rounded-lg transition-all cursor-pointer ${
              statusFilter === 'alive' ? 'bg-primary/20 text-primary border border-primary/25 shadow-xs' : 'text-natural-sub hover:text-natural-dark'
            }`}
            id="btn-filter-status-alive"
          >
            {tr('در قید حیات', 'على قيد الحياة', 'Living')}
          </button>
          <button
            onClick={() => setStatusFilter('deceased')}
            className={`flex-1 py-1.5 text-[11px] font-bold rounded-lg transition-all cursor-pointer ${
              statusFilter === 'deceased' ? 'bg-natural-footer/80 text-natural-sub border border-natural-border/50 shadow-xs' : 'text-natural-sub hover:text-natural-dark'
            }`}
            id="btn-filter-status-deceased"
          >
            {tr('درگذشته', 'متوفى', 'Deceased')}
          </button>
        </div>

        {/* Alphabetical Sort Dropdown */}
        <div className="flex items-center gap-1.5 bg-natural-footer/45 p-1 rounded-xl border border-natural-border/70" id="filter-sort-group">
          <div className="flex items-center gap-1 px-1.5 text-natural-sub shrink-0">
            <SortAsc className="w-3.5 h-3.5 text-primary" />
            <span className="text-[10px] font-bold text-natural-dark hidden sm:inline">{tr('مرتب‌سازی:', 'ترتيب:', 'Sort:')}</span>
          </div>
          <select
            value={sortOption}
            onChange={(e) => setSortOption(e.target.value as SortOption)}
            className={`w-full bg-white text-natural-dark border border-natural-border/60 rounded-lg px-2 py-1.5 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary cursor-pointer ${isRtl ? 'text-right' : 'text-left'}`}
            id="select-sort-alphabetical"
          >
            <option value="default">{tr('پیش‌فرض (ترتیب ثبت)', 'الافتراضي (حسب التسجيل)', 'Default (Registration Order)')}</option>
            <option value="lineage-root">{tr('ریشه تبار (سرشاخه‌ها اول)', 'أصل النسب (الجذور أولاً)', 'Lineage Root (Roots First)')}</option>
            <option value="age-asc">{tr('سن: بزرگتر به کوچکتر (مسن‌ترین اول)', 'العمر: من الأكبر إلى الأصغر', 'Age: Oldest First')}</option>
            <option value="age-desc">{tr('سن: کوچکتر به بزرگتر (جوان‌ترین اول)', 'العمر: من الأصغر إلى الأكبر', 'Age: Youngest First')}</option>
            <option value="firstName-asc">{tr('نام عامیانه / معروف به (الف تا ی)', 'الاسم المتداول (أ - ي)', 'Known Name (A-Z)')}</option>
            <option value="firstName-desc">{tr('نام عامیانه / معروف به (ی تا الف)', 'الاسم المتداول (ي - أ)', 'Known Name (Z-A)')}</option>
            <option value="officialName-asc">{tr('نام شناسنامه‌ای / رسمی (الف تا ی)', 'الاسم الرسمي (أ - ي)', 'Official Name (A-Z)')}</option>
            <option value="officialName-desc">{tr('نام شناسنامه‌ای / رسمی (ی تا الف)', 'الاسم الرسمي (ي - أ)', 'Official Name (Z-A)')}</option>
            <option value="lastName-asc">{tr('نام خانوادگی (الف تا ی)', 'اسم العائلة (أ - ي)', 'Last Name (A-Z)')}</option>
            <option value="lastName-desc">{tr('نام خانوادگی (ی تا الف)', 'اسم العائلة (ي - أ)', 'Last Name (Z-A)')}</option>
          </select>
        </div>
      </div>

      {/* Table Container */}
      <div className="bg-white/60 backdrop-blur-sm rounded-2xl border border-natural-border shadow-xs overflow-hidden" id="list-table-container">
        {sortedList.length > 0 ? (
          <>
            <div className="overflow-x-auto" id="responsive-table-wrapper">
              <table className={`w-full ${isRtl ? 'text-right' : 'text-left'} border-collapse`} id="members-data-table">
              <thead>
                <tr className="bg-natural-footer/40 border-b border-natural-border text-xs font-bold text-natural-text uppercase">
                  <th className="px-5 py-3">
                    <button
                      type="button"
                      onClick={() => {
                        if (sortOption === 'default') setSortOption('firstName-asc');
                        else if (sortOption === 'firstName-asc') setSortOption('firstName-desc');
                        else if (sortOption === 'firstName-desc') setSortOption('lastName-asc');
                        else if (sortOption === 'lastName-asc') setSortOption('lastName-desc');
                        else setSortOption('default');
                      }}
                      className="flex items-center gap-1.5 hover:text-primary transition-colors cursor-pointer font-bold text-xs"
                      title={tr('کلیک برای مرتب‌سازی الفبایی بر اساس نام عامیانه و نام خانوادگی', 'انقر للفرز الأبجدي حسب الاسم المتداول واسم العائلة', 'Click to sort alphabetically by name')}
                      id="btn-table-header-sort-name"
                    >
                      <span>{tr('نام عامیانه / معروف به', 'الاسم المتداول / المعروف به', 'Known Name')}</span>
                      <ArrowUpDown className={`w-3.5 h-3.5 ${sortOption.startsWith('firstName') || sortOption.startsWith('lastName') ? 'text-primary font-black' : 'text-natural-sub'}`} />
                      {(sortOption.startsWith('firstName') || sortOption.startsWith('lastName')) && (
                        <span className="text-[10px] bg-primary/15 border border-primary/30 text-primary px-1.5 py-0.2 rounded-md font-bold normal-case">
                          {sortOption === 'firstName-asc' && tr('عامیانه (الف-ی)', 'المتداول (أ-ي)', 'First (A-Z)')}
                          {sortOption === 'firstName-desc' && tr('عامیانه (ی-الف)', 'المتداول (ي-أ)', 'First (Z-A)')}
                          {sortOption === 'lastName-asc' && tr('فامیلی (الف-ی)', 'العائلة (أ-ي)', 'Last (A-Z)')}
                          {sortOption === 'lastName-desc' && tr('فامیلی (ی-الف)', 'العائلة (ي-أ)', 'Last (Z-A)')}
                        </span>
                      )}
                    </button>
                  </th>
                  {isAdmin && (
                    <th className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => {
                          if (sortOption === 'officialName-asc') setSortOption('officialName-desc');
                          else setSortOption('officialName-asc');
                        }}
                        className="flex items-center gap-1 hover:text-amber-700 transition-colors cursor-pointer font-bold text-xs text-amber-900 dark:text-amber-300"
                        title={tr('مرتب‌سازی بر اساس نام رسمی شناسنامه', 'ترتيب حسب الاسم الرسمي في الهوية', 'Sort by official ID name')}
                      >
                        <FileText className="w-3.5 h-3.5 text-amber-600" />
                        <span>{tr('نام شناسنامه‌ای / رسمی', 'الاسم الرسمي بالهوية', 'Official Name')}</span>
                      </button>
                    </th>
                  )}
                  <th className="px-4 py-3">{tr('جنسیت', 'الجنس', 'Gender')}</th>
                  <th className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => {
                        if (sortOption === 'age-asc') setSortOption('age-desc');
                        else if (sortOption === 'age-desc') setSortOption('default');
                        else setSortOption('age-asc');
                      }}
                      className="flex items-center gap-1 hover:text-primary transition-colors cursor-pointer font-bold text-xs"
                      title={tr('مرتب‌سازی بر اساس سن و تاریخ تولد (مسن‌ترین / جوان‌ترین)', 'ترتيب حسب العمر وتاريخ الميلاد', 'Sort by age and birth date')}
                      id="btn-table-header-sort-age"
                    >
                      <span>{tr('تاریخ تولد / سن', 'تاريخ الميلاد / العمر', 'Birth Date / Age')}</span>
                      <ArrowUpDown className={`w-3.5 h-3.5 ${sortOption === 'age-asc' || sortOption === 'age-desc' ? 'text-primary font-black' : 'text-natural-sub'}`} />
                      {(sortOption === 'age-asc' || sortOption === 'age-desc') && (
                        <span className="text-[10px] bg-primary/15 border border-primary/30 text-primary px-1.5 py-0.2 rounded-md font-bold normal-case">
                          {sortOption === 'age-asc' ? tr('مسن‌ترین اول', 'الأكبر أولاً', 'Oldest First') : tr('جوان‌ترین اول', 'الأصغر أولاً', 'Youngest First')}
                        </span>
                      )}
                    </button>
                  </th>
                  <th className="px-4 py-3">{tr('محل تولد', 'مكان الميلاد', 'Birthplace')}</th>
                  <th className="px-4 py-3">{tr('شغل', 'المهنة', 'Occupation')}</th>
                  <th className="px-5 py-3 text-center">{tr('عملیات', 'الإجراءات', 'Actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-natural-border/50 text-sm" id="table-body">
                {paginatedList.map((m) => {
                  const isMasked = isFemaleMemberLocked(m, members, isPrivacyUnlocked);
                  const { bgGradient } = getAvatarConfig(
                    isMasked ? '؟' : m.firstName,
                    isMasked ? '' : m.lastName,
                    m.gender
                  );
                  const rowName = isMasked
                    ? getDisplayMemberName(m, members, isPrivacyUnlocked, language, 'lady')
                    : getLocalizedMemberFullName(m, language);
                  return (
                    <tr key={m.id} className="hover:bg-natural-footer/20 transition-colors" id={`row-member-${m.id}`}>
                      {/* Colloquial Name & Avatar */}
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          {m.avatar && !isMasked ? (
                            <button
                              type="button"
                              onClick={() => setLightboxMember(m)}
                              className={`group relative w-10 h-10 rounded-xl bg-gradient-to-tr ${bgGradient} border flex items-center justify-center font-bold text-xs shrink-0 shadow-inner overflow-hidden cursor-pointer hover:ring-2 hover:ring-amber-400 transition-all`}
                              title={tr('کلیک برای بزرگ‌نمایی و شفاف‌سازی عکس', 'انقر لتكبير وتحسين الصورة', 'Click to enlarge & enhance portrait')}
                              id={`btn-list-zoom-portrait-${m.id}`}
                            >
                              <LazyAvatar
                                src={m.avatar}
                                alt={rowName}
                                size={80}
                                className="w-full h-full object-cover"
                                fallbackIcon={<User className="w-4 h-4 text-white/90" />}
                              />
                              <span className="absolute inset-0 bg-black/0 group-hover:bg-black/35 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                                <ZoomIn className="w-4 h-4 text-white" />
                              </span>
                            </button>
                          ) : (
                            <div className={`w-10 h-10 rounded-xl bg-gradient-to-tr ${bgGradient} border flex items-center justify-center font-bold text-xs shrink-0 shadow-inner overflow-hidden`}>
                              {isMasked ? (
                                <Lock className="w-4 h-4 text-amber-800/80" />
                              ) : (
                                <User className="w-4 h-4 text-white/90" />
                              )}
                            </div>
                          )}
                          <div>
                            <div className="font-bold text-natural-dark flex items-center gap-1.5 flex-wrap">
                              <span className="text-sm font-black text-natural-dark">{rowName}</span>
                              {!isAdmin && !isMasked && m.officialName && (
                                <span
                                  className="text-[9.5px] font-bold text-amber-800 bg-amber-100/80 border border-amber-300/60 px-1.5 py-0.2 rounded"
                                  title={`${tr('نام رسمی در شناسنامه:', 'الاسم الرسمي بالهوية:', 'Official ID Name:')} ${getLocalizedText(m.officialName, language)}`}
                                >
                                  {tr('شناسنامه:', 'الهوية:', 'ID:')} {getLocalizedText(m.officialName, language)}
                                </span>
                              )}
                              {isMasked && (
                                <button
                                  type="button"
                                  title={tr('نام محفوظ است (کلیک برای بازگشایی)', 'الاسم محفوظ (انقر للفتح)', 'Name is protected (click to unlock)')}
                                  onClick={() => {
                                    setPendingGenderFilter('all');
                                    setPasscodeVal('');
                                    setPasscodeError('');
                                    setIsPasscodeModalOpen(true);
                                  }}
                                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-amber-500/20 text-amber-800 rounded text-[9px] font-bold cursor-pointer hover:bg-amber-500/30 transition-colors"
                                >
                                  <Lock className="w-2.5 h-2.5" />
                                  <span>{tr('محفوظ', 'محفوظ', 'Protected')}</span>
                                </button>
                              )}
                              {(() => {
                                const father = m.fatherId && members[m.fatherId] ? members[m.fatherId] : null;
                                if (father && father.firstName) {
                                  const fatherLabel = isFemaleMemberLocked(father, members, isPrivacyUnlocked)
                                    ? getMaskedRelativeLabel('lady', language, false)
                                    : getLocalizedText(father.firstNameEn && language === 'en' ? father.firstNameEn : father.firstNameAr && language === 'ar' ? father.firstNameAr : father.firstName, language);
                                  return (
                                    <span className="text-[10px] font-bold text-emerald-800 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                                      {tr('نام پدر:', 'اسم الأب:', 'Father:')} {fatherLabel}
                                    </span>
                                  );
                                }
                                return (
                                  <span className="text-[10px] font-bold text-amber-800 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">
                                    {tr('ریشه تبار', 'أصل النسب', 'Lineage Root')}
                                  </span>
                                );
                              })()}
                              {!isMasked && m.clan && (
                                <span className="text-[9px] bg-primary/10 border border-primary/20 text-primary px-1.5 py-0.5 rounded-md font-black">
                                  {getLocalizedText(m.clan, language)}
                                </span>
                              )}
                              {m.isDeceased && (
                                <span className="text-[10px] bg-natural-footer border border-natural-border text-natural-sub px-1.5 py-0.5 rounded-full font-bold">
                                  {tr('درگذشته', 'متوفى', 'Deceased')}
                                </span>
                              )}
                            </div>
                            {!isMasked && m.occupation ? (
                              <div className="text-[10px] text-primary/80 font-medium mt-0.5">{getLocalizedText(m.occupation, language)}</div>
                            ) : !isMasked && m.currentResidence ? (
                              <div className="text-[10px] text-natural-sub mt-0.5">{tr('سکونت:', 'الإقامة:', 'Residence:')} {getLocalizedText(m.currentResidence, language)}</div>
                            ) : null}
                            {!isMasked && search.trim() && (() => {
                              const noteMatch = memberMatchesNotesOrBio(m, search.trim());
                              if (noteMatch.matched && noteMatch.snippet) {
                                return (
                                  <div className="text-[10px] text-amber-900 bg-amber-50/90 border border-amber-200/80 rounded-md px-2 py-1 mt-1.5 flex items-start gap-1 max-w-sm">
                                    <BookOpen className="w-3 h-3 text-amber-700 shrink-0 mt-0.5" />
                                    <span className="truncate">{noteMatch.snippet}</span>
                                  </div>
                                );
                              }
                              return null;
                            })()}
                          </div>
                        </div>
                      </td>

                      {/* Official Name Column (Dedicated for Admin Mode) */}
                      {isAdmin && (
                        <td className="px-4 py-4">
                          {m.officialName ? (
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-black text-amber-900 dark:text-amber-200 bg-amber-100/70 dark:bg-amber-900/40 border border-amber-300 dark:border-amber-700 px-2 py-1 rounded-lg">
                                {getLocalizedText(m.officialName, language)}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setQuickEditMember(m);
                                  setQuickColloquialName(m.firstName || '');
                                  setQuickOfficialName(m.officialName || '');
                                  setQuickLastName(m.lastName || 'صدیقی');
                                  setQuickSaveSuccess(false);
                                  setQuickEditError('');
                                }}
                                className="p-1 hover:bg-amber-100 rounded-md text-amber-700 cursor-pointer transition-colors"
                                title={tr('ویرایش مستقیم نام شناسنامه‌ای و عامیانه', 'تعديل الاسم الرسمي والمتداول مباشرة', 'Quick edit known and official names')}
                              >
                                <Edit2 className="w-3 h-3" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setQuickEditMember(m);
                                setQuickColloquialName(m.firstName || '');
                                setQuickOfficialName('');
                                setQuickLastName(m.lastName || 'صدیقی');
                                setQuickSaveSuccess(false);
                                setQuickEditError('');
                              }}
                              className="text-[11px] text-natural-sub/60 hover:text-amber-700 hover:bg-amber-50 border border-dashed border-natural-border hover:border-amber-300 px-2 py-1 rounded-lg transition-colors cursor-pointer inline-flex items-center gap-1 font-bold"
                              title={tr('افزودن نام رسمی در شناسنامه در صورت تفاوت با نام عامیانه', 'إضافة الاسم الرسمي بالهوية إذا اختلف عن الاسم المتداول', 'Add official ID name if different')}
                            >
                              <span>{tr('همان نام عامیانه', 'نفس الاسم المتداول', 'Same as Known Name')}</span>
                              <span className="text-[10px] text-amber-600 font-normal">({tr('+ ثبت', '+ تسجيل', '+ Add')})</span>
                            </button>
                          )}
                        </td>
                      )}

                      {/* Gender */}
                      <td className="px-4 py-4">
                        <span className={`text-xs px-2.5 py-1 rounded-full font-bold border ${
                          m.gender === 'male'
                            ? 'bg-[#939A77]/10 border-[#939A77]/35 text-primary'
                            : m.gender === 'female'
                            ? 'bg-[#EBD9CE]/20 border-[#C3A18C]/40 text-[#4A3728]'
                            : 'bg-natural-footer/60 border-natural-border text-natural-sub'
                        }`}>
                          {m.gender === 'male' ? tr('مرد', 'ذكر', 'Male') : m.gender === 'female' ? tr('زن', 'أنثى', 'Female') : tr('سایر', 'آخر', 'Other')}
                        </span>
                      </td>

                      {/* Dates */}
                      <td className="px-4 py-4 text-natural-text font-mono text-xs">
                        {m.birthDate ? formatLocalizedDigits(m.birthDate, language) : tr('نامشخص', 'غير محدد', 'Unknown')}
                        {m.isDeceased
                          ? ` - ${m.deathDate ? formatLocalizedDigits(m.deathDate, language) : tr('نامشخص', 'غير محدد', 'Unknown')}`
                          : ` (${tr('در قید حیات', 'على قيد الحياة', 'Living')})`}
                      </td>

                      {/* Birth Place */}
                      <td className="px-4 py-4 text-natural-text font-medium text-xs">
                        {m.birthPlace ? getLocalizedText(m.birthPlace, language) : <span className="text-natural-sub/40">{tr('ثبت‌نشده', 'غير مسجل', 'Not set')}</span>}
                      </td>

                      {/* Occupation */}
                      <td className="px-4 py-4 text-natural-text font-medium text-xs">
                        {m.occupation ? getLocalizedText(m.occupation, language) : <span className="text-natural-sub/40">{tr('ثبت‌نشده', 'غير مسجل', 'Not set')}</span>}
                      </td>

                      {/* Actions */}
                      <td className="px-5 py-4">
                        <div className="flex gap-1.5 justify-center" id={`table-actions-for-${m.id}`}>
                          {confirmDeleteId === m.id ? (
                            <div className="flex items-center gap-1.5 bg-rose-50/80 border border-rose-200/60 p-1 rounded-lg shadow-inner" id={`confirm-delete-box-${m.id}`}>
                              <span className="text-[10px] text-rose-700 font-extrabold px-1">{tr('حذف؟', 'حذف؟', 'Delete?')}</span>
                              <button
                                onClick={() => {
                                  onDeleteMember(m.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="px-2 py-1 bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-black rounded-md transition-colors cursor-pointer shadow-xs"
                                id={`btn-delete-confirm-${m.id}`}
                              >
                                {tr('بله', 'نعم', 'Yes')}
                              </button>
                              <button
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 bg-natural-footer hover:bg-natural-border text-natural-text hover:text-natural-dark text-[10px] font-bold rounded-md transition-colors cursor-pointer"
                                id={`btn-delete-cancel-${m.id}`}
                              >
                                {tr('خیر', 'لا', 'No')}
                              </button>
                            </div>
                          ) : (
                            <>
                              <button
                                onClick={() => onSelectMember(m.id)}
                                title={tr('مشاهده شجره‌نامه و پروفایل', 'عرض الشجرة والملف الشخصي', 'View on tree & profile')}
                                className="p-1.5 bg-white hover:bg-natural-footer/50 text-natural-text hover:text-natural-dark rounded-lg border border-natural-border/60 transition-colors shadow-xs cursor-pointer"
                                id={`btn-view-${m.id}`}
                              >
                                <Eye className="w-4 h-4" />
                              </button>
                              {isAdmin && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setQuickEditMember(m);
                                    setQuickColloquialName(m.firstName || '');
                                    setQuickOfficialName(m.officialName || '');
                                    setQuickLastName(m.lastName || 'صدیقی');
                                    setQuickSaveSuccess(false);
                                    setQuickEditError('');
                                  }}
                                  title={tr('ویرایش سریع دو اسم (عامیانه / شناسنامه‌ای)', 'تعديل سريع للاسمين (المتداول / الرسمي)', 'Quick edit both names')}
                                  className="p-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 rounded-lg border border-amber-300 transition-colors shadow-xs cursor-pointer"
                                  id={`btn-edit-names-${m.id}`}
                                >
                                  <FileText className="w-4 h-4 text-amber-700" />
                                </button>
                              )}
                              <button
                                onClick={() => onEditMember(m)}
                                title={tr('ویرایش کامل اطلاعات', 'تعديل جميع البيانات', 'Edit full details')}
                                className="p-1.5 bg-white hover:bg-natural-footer/50 text-natural-text hover:text-primary rounded-lg border border-natural-border transition-colors shadow-xs cursor-pointer"
                                id={`btn-edit-${m.id}`}
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => setConfirmDeleteId(m.id)}
                                title={tr('حذف از شجره‌نامه', 'حذف من الشجرة', 'Delete from tree')}
                                className="p-1.5 bg-[#EBD9CE]/20 hover:bg-[#EBD9CE]/50 text-[#C3A18C] hover:text-rose-600 rounded-lg border border-[#C3A18C]/30 transition-colors cursor-pointer"
                                id={`btn-delete-${m.id}`}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination Controls */}
          {sortedList.length > 25 && (
            <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-natural-footer/30 border-t border-natural-border/70 text-xs font-medium" id="list-pagination-bar">
              <div className="flex items-center gap-2 text-natural-sub">
                <span>{tr('نمایش', 'عرض', 'Show')}</span>
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                  className="bg-white border border-natural-border px-2 py-1 rounded-lg text-natural-dark text-xs focus:ring-1 focus:ring-primary focus:outline-none cursor-pointer"
                >
                  <option value={25}>{tr('۲۵ نفر در صفحه', '٢٥ فرداً في الصفحة', '25 per page')}</option>
                  <option value={50}>{tr('۵۰ نفر در صفحه', '٥٠ فرداً في الصفحة', '50 per page')}</option>
                  <option value={100}>{tr('۱۰۰ نفر در صفحه', '١٠٠ فرد في الصفحة', '100 per page')}</option>
                  <option value={-1}>{tr('همه موارد یکجا', 'عرض الكل معاً', 'Show all')}</option>
                </select>
                <span>
                  {tr(
                    `از کل ${formatLocalizedDigits(sortedList.length, language)} نفر`,
                    `من إجمالي ${formatLocalizedDigits(sortedList.length, language)} فرداً`,
                    `of ${formatLocalizedDigits(sortedList.length, language)} total`
                  )}
                </span>
              </div>

              {pageSize !== -1 && totalPages > 1 && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    className="p-1.5 rounded-lg border border-natural-border bg-white hover:bg-natural-footer/60 disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
                    title={tr('صفحه قبل', 'الصفحة السابقة', 'Previous page')}
                  >
                    {isRtl ? <ChevronRight className="w-4 h-4 text-natural-dark" /> : <ChevronLeft className="w-4 h-4 text-natural-dark" />}
                  </button>
                  <span className="px-3 py-1 font-bold text-natural-dark bg-white border border-natural-border rounded-lg shadow-2xs">
                    {tr(
                      `صفحه ${formatLocalizedDigits(currentPage, language)} از ${formatLocalizedDigits(totalPages, language)}`,
                      `صفحة ${formatLocalizedDigits(currentPage, language)} من ${formatLocalizedDigits(totalPages, language)}`,
                      `Page ${formatLocalizedDigits(currentPage, language)} of ${formatLocalizedDigits(totalPages, language)}`
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages}
                    className="p-1.5 rounded-lg border border-natural-border bg-white hover:bg-natural-footer/60 disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
                    title={tr('صفحه بعد', 'الصفحة التالية', 'Next page')}
                  >
                    {isRtl ? <ChevronLeft className="w-4 h-4 text-natural-dark" /> : <ChevronRight className="w-4 h-4 text-natural-dark" />}
                  </button>
                </div>
              )}
            </div>
          )}
        </>
        ) : (
          <div className="text-center py-12 px-6 flex flex-col items-center justify-center space-y-3" id="table-empty-state">
            <User className="w-12 h-12 text-natural-sub" />
            <h3 className="font-bold text-natural-dark">{tr('عضوی یافت نشد', 'لم يتم العثور على أعضاء', 'No Members Found')}</h3>
            <p className="text-xs text-natural-sub">{tr('با تغییر کلمات فیلتر یا جستجو، اعضای بیشتری را جستجو کنید.', 'حاول تغيير الفلاتر أو كلمات البحث.', 'Try adjusting your filters or search query.')}</p>
          </div>
        )}
      </div>

      {/* Privacy Passcode Modal */}
      {isPasscodeModalOpen && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in" dir={dir}>
          <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full p-6 relative border border-amber-500/30">
            <button
              onClick={() => setIsPasscodeModalOpen(false)}
              className={`absolute top-4 ${isRtl ? 'left-4' : 'right-4'} p-1 text-natural-sub hover:text-natural-dark cursor-pointer`}
            >
              <X className="w-5 h-5" />
            </button>
            <div className="flex flex-col items-center text-center">
              <div className="w-12 h-12 rounded-2xl bg-amber-100 flex items-center justify-center mb-3 text-amber-700">
                <Lock className="w-6 h-6" />
              </div>
              <h3 className="font-black text-natural-dark text-base mb-1">{tr('ورود رمز عبور دسترسی', 'إدخال رمز الدخول', 'Enter Access Passcode')}</h3>
              <p className="text-xs text-natural-sub mb-4">{tr('جهت بازگشایی فهرست کامل اعضا و بانوان، رمز عبور را وارد فرمایید:', 'لفتح القائمة الكاملة للأعضاء والسيدات، يرجى إدخال رمز المرور:', 'Enter passcode to unlock full members & women directory:')}</p>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const ok = await verifyGenderPasscodeAsync(passcodeVal);
                  if (ok) {
                    setGenderPrivacyUnlocked(true);
                    setGenderFilter(pendingGenderFilter);
                    setIsPasscodeModalOpen(false);
                    setPasscodeVal('');
                    setPasscodeError('');
                  } else {
                    setPasscodeError(tr('رمز عبور وارد شده نادرست است.', 'رمز المرور غير صحيح.', 'Incorrect passcode.'));
                  }
                }}
                className="w-full space-y-3"
              >
                <input
                  type="password"
                  maxLength={10}
                  autoFocus
                  placeholder="••••"
                  value={passcodeVal}
                  onChange={(e) => {
                    setPasscodeVal(e.target.value);
                    if (passcodeError) setPasscodeError('');
                  }}
                  className="w-full text-center tracking-[0.3em] text-xl font-black py-2 px-3 border border-amber-400 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
                {passcodeError && (
                  <p className="text-[11px] text-rose-600 font-bold">{passcodeError}</p>
                )}
                <div className="flex gap-2 pt-1">
                  <button
                    type="submit"
                    className="flex-1 py-2 bg-primary text-white font-bold rounded-xl shadow cursor-pointer text-xs flex items-center justify-center gap-1.5"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{tr('تأیید و بازگشایی', 'تأكيد وفتح', 'Verify & Unlock')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsPasscodeModalOpen(false)}
                    className="py-2 px-4 bg-natural-footer text-natural-dark font-bold rounded-xl cursor-pointer text-xs"
                  >
                    {tr('انصراف', 'إلغاء', 'Cancel')}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
      {/* Modal for Quick Edit of Colloquial Name & Official Name */}
      {quickEditMember && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in" dir={dir}>
          <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl max-w-md w-full p-6 relative border border-natural-border dark:border-slate-800 space-y-4">
            <button
              type="button"
              onClick={() => setQuickEditMember(null)}
              className={`absolute top-4 ${isRtl ? 'left-4' : 'right-4'} p-1.5 text-natural-sub hover:text-natural-dark dark:hover:text-white rounded-xl hover:bg-natural-footer/50 transition-colors cursor-pointer`}
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-3 border-b border-natural-border/70 pb-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-600 shrink-0">
                <FileText className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-black text-natural-dark dark:text-white text-base">{tr('ویرایش نام عامیانه و شناسنامه‌ای', 'تعديل الاسم المتداول والرسمي', 'Edit Known & Official Names')}</h3>
                <p className="text-[11px] text-natural-sub">{tr('مدیریت تفکیک‌شده دو اسم برای عضو شجره‌نامه', 'إدارة الاسمين بشكل منفصل لعضو الشجرة', 'Manage colloquial and official ID names separately')}</p>
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!quickColloquialName.trim()) {
                  setQuickEditError(tr('لطفاً نام عامیانه / معروف به را وارد فرمایید.', 'يرجى إدخال الاسم المتداول.', 'Please enter the known name.'));
                  return;
                }
                const updated: FamilyMember = {
                  ...quickEditMember,
                  firstName: quickColloquialName.trim(),
                  officialName: quickOfficialName.trim() || undefined,
                  lastName: quickLastName.trim() || quickEditMember.lastName || 'صدیقی',
                };
                onEditMember(updated);
                setQuickSaveSuccess(true);
                setTimeout(() => {
                  setQuickSaveSuccess(false);
                  setQuickEditMember(null);
                }, 700);
              }}
              className="space-y-4"
            >
              {/* Primary Colloquial Name */}
              <div className="space-y-1.5">
                <label className="text-xs font-black text-natural-dark dark:text-white flex items-center justify-between">
                  <span>{tr('نام عامیانه / معروف به', 'الاسم المتداول / المعروف به', 'Known / Colloquial Name')}</span>
                  <span className="text-[10px] text-primary font-bold">({tr('نمایش درشت در شجره‌نامه', 'عرض بارز في الشجرة', 'Shown prominently on tree')})</span>
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  placeholder={tr('مثال: عبدالخالق...', 'مثال: عبد الخالق...', 'e.g., Abdalkhaleq...')}
                  value={quickColloquialName}
                  onChange={(e) => {
                    setQuickColloquialName(e.target.value);
                    if (quickEditError) setQuickEditError('');
                  }}
                  className={`w-full px-3.5 py-2.5 border border-natural-border dark:border-slate-700 rounded-xl text-sm bg-white dark:bg-slate-800 text-natural-dark dark:text-white focus:outline-none focus:ring-2 focus:ring-primary font-bold ${isRtl ? 'text-right' : 'text-left'}`}
                />
                <p className="text-[10px] text-natural-sub">{tr('این نام در اولویت نمایش عمومی قرار دارد و بر روی شاخه‌ها و کارت‌های درخت بزرگ دیده می‌شود.', 'لهذا الاسم الأولوية في العرض العام ويظهر على البطاقات والفروع.', 'Prioritized on tree cards and public branches.')}</p>
              </div>

              {/* Official Birth-Certificate Name */}
              <div className="space-y-1.5">
                <label className="text-xs font-black text-amber-900 dark:text-amber-300 flex items-center justify-between">
                  <span>{tr('نام شناسنامه‌ای / رسمی', 'الاسم الرسمي بالهوية', 'Official / ID Name')}</span>
                  <span className="text-[10px] text-amber-700 font-bold">({tr('در صورت تفاوت با نام عامیانه', 'في حال اختلافه عن الاسم المتداول', 'If different from known name')})</span>
                </label>
                <input
                  type="text"
                  placeholder={tr('مثال: عبدالله...', 'مثال: عبد الله...', 'e.g., Abdullah...')}
                  value={quickOfficialName}
                  onChange={(e) => setQuickOfficialName(e.target.value)}
                  className={`w-full px-3.5 py-2.5 border border-amber-300 dark:border-amber-700 rounded-xl text-sm bg-amber-50/50 dark:bg-amber-950/20 text-natural-dark dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500 font-bold ${isRtl ? 'text-right' : 'text-left'}`}
                />
                <p className="text-[10px] text-natural-sub">{tr('در شناسنامه، جستجوها و در کنار نام عامیانه با برچسب «شناسنامه» نمایش داده می‌شود.', 'يظهر في الهوية والبحث وبجانب الاسم المتداول.', 'Displayed in searches and beside the known name.')}</p>
              </div>

              {/* Last Name */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-natural-sub">{tr('نام خانوادگی', 'اسم العائلة', 'Last Name')}</label>
                <input
                  type="text"
                  placeholder={tr('صدیقی', 'الصديقي', 'Seddiqi')}
                  value={quickLastName}
                  onChange={(e) => setQuickLastName(e.target.value)}
                  className={`w-full px-3.5 py-2.5 border border-natural-border dark:border-slate-700 rounded-xl text-sm bg-white dark:bg-slate-800 text-natural-dark dark:text-white focus:outline-none focus:ring-2 focus:ring-primary font-bold ${isRtl ? 'text-right' : 'text-left'}`}
                />
              </div>

              {quickEditError && (
                <p className="text-xs font-bold text-rose-600">{quickEditError}</p>
              )}

              {/* Visual preview pill */}
              <div className="p-3 bg-natural-footer/40 dark:bg-slate-800/60 rounded-2xl border border-natural-border/70 dark:border-slate-700 text-xs flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-600 shrink-0" />
                <div className="text-[11px] leading-relaxed">
                  <span className="text-natural-sub">{tr('پیش‌نمایش نمایش عمومی: ', 'معاينة العرض العام: ', 'Public Preview: ')}</span>
                  <strong className="text-natural-dark dark:text-white">{getLocalizedText(quickColloquialName || tr('نام عامیانه', 'الاسم المتداول', 'Known Name'), language)} {getLocalizedText(quickLastName || 'صدیقی', language)}</strong>
                  {quickOfficialName.trim() && (
                    <span className="mx-1.5 text-[9.5px] font-bold text-amber-800 bg-amber-100 dark:bg-amber-900/60 px-1.5 py-0.5 rounded border border-amber-300 dark:border-amber-700">
                      ({tr('شناسنامه:', 'الهوية:', 'ID:')} {getLocalizedText(quickOfficialName.trim(), language)})
                    </span>
                  )}
                </div>
              </div>

              {/* Buttons */}
              <div className="flex gap-2 pt-2">
                <button
                  type="submit"
                  disabled={quickSaveSuccess}
                  className={`flex-1 py-2.5 text-white font-black rounded-xl shadow-md cursor-pointer text-xs flex items-center justify-center gap-1.5 transition-all ${
                    quickSaveSuccess ? 'bg-emerald-600' : 'bg-primary hover:bg-primary-hover active:scale-95'
                  }`}
                >
                  {quickSaveSuccess ? (
                    <>
                      <Check className="w-4 h-4 text-white" />
                      <span>{tr('با موفقیت ذخیره شد', 'تم الحفظ بنجاح', 'Saved successfully')}</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4" />
                      <span>{tr('ذخیره تغییرات دو اسم', 'حفظ التغييرات', 'Save Changes')}</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setQuickEditMember(null)}
                  className="py-2.5 px-4 bg-natural-footer hover:bg-natural-border/60 text-natural-dark font-bold rounded-xl cursor-pointer text-xs transition-colors"
                >
                  {tr('انصراف', 'إلغاء', 'Cancel')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {lightboxMember?.avatar && !isFemaleMemberLocked(lightboxMember, members, isPrivacyUnlocked) && (
        <PortraitLightboxModal
          isOpen={Boolean(lightboxMember)}
          onClose={() => setLightboxMember(null)}
          src={lightboxMember.avatar}
          memberName={getLocalizedMemberFullName(lightboxMember, language)}
          subtitle={
            lightboxMember.fatherId && members[lightboxMember.fatherId] && !isFemaleMemberLocked(members[lightboxMember.fatherId], members, isPrivacyUnlocked)
              ? `${tr('فرزند', 'ابن/ابنة', 'Child of')} ${getLocalizedText(members[lightboxMember.fatherId].firstName, language)}`
              : undefined
          }
          isDeceased={lightboxMember.isDeceased}
        />
      )}
    </div>
  );
}
