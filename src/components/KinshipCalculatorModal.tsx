/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  X,
  GitBranch,
  ArrowLeftRight,
  Search,
  User,
  Trees,
  Check,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Sparkles,
  Info,
  Heart,
  Crown,
  Lock,
} from 'lucide-react';
import { AppLanguage, FamilyMember, HighlightedKinshipPath } from '../types';
import {
  calculateKinship,
  KinshipPathStep,
  findAbdalkhaleqSediqiId,
  findDefaultMaleSecondPersonId,
} from '../utils/relationship';
import { calculateAge } from '../utils/dateHelper';
import { useLanguage } from '../utils/i18n';
import {
  getLocalizedMemberFirstLast,
  getLocalizedMemberFullName,
  getLocalizedText,
  formatLocalizedDigits,
  matchesMemberLocalizedQuery,
  scoreMemberSearchMatch,
  translateKinshipLabel,
} from '../utils/nameTransliteration';
import { applyHonorificPrefixToName } from '../utils/quranHelper';
import {
  useGenderPrivacyUnlocked,
  isFemaleMemberLocked,
  getDisplayMemberName,
  setGenderPrivacyUnlocked,
  verifyGenderPasscodeAsync,
} from '../utils/genderPrivacy';
import LazyAvatar from './LazyAvatar';

interface KinshipCalculatorModalProps {
  isOpen: boolean;
  onClose: () => void;
  members: Record<string, FamilyMember>;
  initialPersonAId?: string;
  initialPersonBId?: string;
  viaMemberId?: string | null;
  onSelectMember?: (id: string) => void;
  onShowPathOnTree?: (pathData: HighlightedKinshipPath) => void;
}

interface PersonSearchPickerProps {
  idPrefix: 'a' | 'b';
  label: string;
  selectedId: string;
  otherSelectedId: string;
  onSelect: (id: string) => void;
  members: Record<string, FamilyMember>;
  memberList: FamilyMember[];
  isMemberMasked: (m?: FamilyMember | null) => boolean;
  getDisplayName: (m?: FamilyMember | null) => string;
  getFatherSubLabel: (m: FamilyMember) => string;
  getAgeTag: (m: FamilyMember) => string;
  language: AppLanguage;
  isRtl: boolean;
  t: (key: string, params?: Record<string, string | number>) => string;
  tr: (fa: string, ar: string, en: string) => string;
  fmtDigits: (s: string | number) => string;
}

function PersonSearchPicker({
  idPrefix,
  label,
  selectedId,
  otherSelectedId,
  onSelect,
  members,
  memberList,
  isMemberMasked,
  getDisplayName,
  getFatherSubLabel,
  getAgeTag,
  language,
  isRtl,
  t,
  tr,
  fmtDigits,
}: PersonSearchPickerProps) {
  const [query, setQuery] = useState<string>('');
  const [isDropdownOpen, setIsDropdownOpen] = useState<boolean>(false);
  const [highlightedIdx, setHighlightedIdx] = useState<number>(0);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const selectedMember = selectedId ? members[selectedId] : undefined;

  useEffect(() => {
    if (!isDropdownOpen) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [isDropdownOpen]);

  const { results, totalMatches } = useMemo(() => {
    const visiblePool = memberList.filter((m) => !isMemberMasked(m));
    const trimmed = query.trim();
    if (!trimmed) {
      return {
        results: visiblePool.slice(0, 60),
        totalMatches: visiblePool.length,
      };
    }

    const matched = visiblePool
      .filter((m) => matchesMemberLocalizedQuery(m, trimmed, members))
      .map((m) => ({
        member: m,
        score: scoreMemberSearchMatch(m, trimmed, members),
      }))
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return 0;
      });

    return {
      results: matched.slice(0, 60).map((item) => item.member),
      totalMatches: matched.length,
    };
  }, [memberList, query, members, isMemberMasked]);

  useEffect(() => {
    setHighlightedIdx(0);
  }, [query, isDropdownOpen]);

  useEffect(() => {
    if (!isDropdownOpen || !listRef.current) return;
    const activeEl = listRef.current.querySelector<HTMLElement>(`[data-idx="${highlightedIdx}"]`);
    if (activeEl) {
      activeEl.scrollIntoView({ block: 'nearest' });
    }
  }, [highlightedIdx, isDropdownOpen]);

  const handleChooseMember = (id: string) => {
    onSelect(id);
    setQuery('');
    setIsDropdownOpen(false);
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!isDropdownOpen) {
        setIsDropdownOpen(true);
        return;
      }
      setHighlightedIdx((prev) => (results.length > 0 ? Math.min(prev + 1, results.length - 1) : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIdx((prev) => Math.max(prev - 1, 0));
    } else if (e.key === 'Enter') {
      if (isDropdownOpen && results.length > 0) {
        e.preventDefault();
        const target = results[highlightedIdx] || results[0];
        if (target) handleChooseMember(target.id);
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setIsDropdownOpen(false);
      inputRef.current?.blur();
    }
  };

  const selectedDisplayName = selectedMember ? getDisplayName(selectedMember) : '';
  const selectedMasked = isMemberMasked(selectedMember);

  return (
    <div
      ref={containerRef}
      className={`relative space-y-2 p-3.5 bg-natural-footer/40 dark:bg-slate-800/40 border rounded-2xl transition-colors ${
        isDropdownOpen
          ? 'z-30 border-amber-500 dark:border-amber-500 ring-2 ring-amber-400/30'
          : 'z-10 border-natural-border/70 dark:border-slate-800'
      }`}
    >
      {/* Header Label + Gender */}
      <div className="flex items-center justify-between text-xs font-bold text-natural-sub dark:text-slate-400">
        <label htmlFor={`kinship-search-${idPrefix}`}>{label}</label>
        {selectedMember && (
          <span className="text-[10px] text-amber-800 dark:text-amber-400 font-black">
            {selectedMember.gender === 'female' ? t('kinship.female') : t('kinship.male')}
          </span>
        )}
      </div>

      {/* Selected Member Summary Pill / Toggle */}
      <button
        type="button"
        id={`select-person-${idPrefix}`}
        onClick={() => {
          const next = !isDropdownOpen;
          setIsDropdownOpen(next);
          if (next) {
            setTimeout(() => inputRef.current?.focus(), 10);
          }
        }}
        className={`w-full p-2.5 bg-white dark:bg-slate-900 border border-natural-border dark:border-slate-700 hover:border-amber-400 dark:hover:border-amber-600 rounded-xl flex items-center justify-between gap-2 transition-all cursor-pointer ${
          isRtl ? 'text-right' : 'text-left'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-200 flex items-center justify-center font-black text-xs shrink-0 overflow-hidden border border-amber-200 dark:border-amber-800">
            {selectedMember?.avatar && !selectedMasked ? (
              <LazyAvatar
                src={selectedMember.avatar}
                alt={selectedDisplayName}
                size={56}
                className="w-full h-full object-cover"
                fallbackIcon={<span>{selectedDisplayName[0] || '؟'}</span>}
              />
            ) : (
              <span>{selectedDisplayName[0] || '؟'}</span>
            )}
          </div>
          <div className="min-w-0">
            <div className="text-xs font-black text-natural-dark dark:text-slate-100 truncate">
              {selectedMember
                ? selectedDisplayName
                : tr('انتخاب شخص از خاندان...', 'اختر شخصاً من العائلة...', 'Select a family member...')}
            </div>
            {selectedMember && (
              <div className="text-[10.5px] text-natural-sub dark:text-slate-400 truncate flex items-center gap-1.5">
                <span>{getFatherSubLabel(selectedMember)}</span>
                {getAgeTag(selectedMember) && (
                  <span className="text-amber-800/80 dark:text-amber-300/80 font-bold">
                    • {getAgeTag(selectedMember)}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
        <span className="inline-flex items-center gap-1 text-[10px] font-black text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 px-2 py-1 rounded-lg border border-amber-200/80 dark:border-amber-800/60 shrink-0">
          <span>{tr('تغییر', 'تغيير', 'Change')}</span>
          <ChevronDown
            className={`w-3.5 h-3.5 transition-transform duration-150 ${isDropdownOpen ? 'rotate-180' : ''}`}
          />
        </span>
      </button>

      {/* Instant Search Input */}
      <div className="relative">
        <input
          ref={inputRef}
          id={`kinship-search-${idPrefix}`}
          type="text"
          role="combobox"
          aria-expanded={isDropdownOpen}
          aria-autocomplete="list"
          placeholder={t('kinship.searchInput')}
          value={query}
          onFocus={() => setIsDropdownOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!isDropdownOpen) setIsDropdownOpen(true);
          }}
          onKeyDown={handleInputKeyDown}
          className={`w-full py-2 ${isRtl ? 'pr-8 pl-8' : 'pl-8 pr-8'} text-xs bg-white dark:bg-slate-900 border border-natural-border/80 dark:border-slate-700 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 focus:outline-none rounded-xl text-natural-dark dark:text-slate-100 placeholder-slate-400 font-bold transition-all`}
        />
        <Search
          className={`w-3.5 h-3.5 text-amber-600 dark:text-amber-400 absolute ${isRtl ? 'right-2.5' : 'left-2.5'} top-2.5 pointer-events-none`}
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setIsDropdownOpen(true);
              inputRef.current?.focus();
            }}
            aria-label={tr('پاک کردن جستجو', 'مسح البحث', 'Clear search')}
            className={`absolute ${isRtl ? 'left-2' : 'right-2'} top-2 p-0.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer`}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Live Dropdown Results List */}
      {isDropdownOpen && (
        <div className="absolute left-0 right-0 top-full mt-1.5 z-40 bg-white dark:bg-slate-900 border-2 border-amber-400/90 dark:border-amber-600/80 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-100">
          <div className="px-3 py-1.5 bg-amber-50/90 dark:bg-slate-800/90 border-b border-amber-200/70 dark:border-slate-700 flex items-center justify-between text-[10.5px] font-bold text-amber-900 dark:text-amber-300">
            <span>
              {query.trim()
                ? totalMatches > 60
                  ? tr(
                      `نمایش ۶۰ مورد اول از ${fmtDigits(totalMatches)} نفر (نام پدر را هم بنویسید)`,
                      `عرض أول ٦٠ من ${fmtDigits(totalMatches)} نتيجة`,
                      `Showing top 60 of ${fmtDigits(totalMatches)} matches`
                    )
                  : tr(
                      `${fmtDigits(totalMatches)} نفر یافت شد`,
                      `تم العثور على ${fmtDigits(totalMatches)}`,
                      `${fmtDigits(totalMatches)} match(es) found`
                    )
                : tr(
                    `فهرست اعضا (${fmtDigits(totalMatches)} نفر) — نام را تایپ کنید`,
                    `قائمة الأعضاء (${fmtDigits(totalMatches)}) — اكتب للبحث`,
                    `${fmtDigits(totalMatches)} members — type to filter`
                  )}
            </span>
            <button
              type="button"
              onClick={() => setIsDropdownOpen(false)}
              className="text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer p-0.5"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div ref={listRef} className="max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {results.length === 0 ? (
              <div className="p-5 text-center space-y-2">
                <p className="text-xs font-bold text-slate-600 dark:text-slate-400">
                  {tr(
                    'شخصی با این نام یا مشخصات یافت نشد.',
                    'لم يتم العثور على شخص بهذه المواصفات.',
                    'No matching family member found.'
                  )}
                </p>
                {query && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      inputRef.current?.focus();
                    }}
                    className="px-3 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 text-[11px] font-black cursor-pointer"
                  >
                    {tr('پاک کردن جستجو', 'مسح البحث', 'Clear search')}
                  </button>
                )}
              </div>
            ) : (
              results.map((m, idx) => {
                const isSelected = m.id === selectedId;
                const isOtherSelected = m.id === otherSelectedId;
                const isHighlighted = idx === highlightedIdx;
                const mName = getDisplayName(m);
                const fatherSub = getFatherSubLabel(m);
                const ageTag = getAgeTag(m);

                return (
                  <button
                    key={`pick_${idPrefix}_${m.id}`}
                    data-idx={idx}
                    type="button"
                    onMouseEnter={() => setHighlightedIdx(idx)}
                    onClick={() => handleChooseMember(m.id)}
                    className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer ${
                      isRtl ? 'text-right' : 'text-left'
                    } ${
                      isSelected
                        ? 'bg-amber-100/90 dark:bg-amber-950/60'
                        : isHighlighted
                        ? 'bg-amber-50 dark:bg-slate-800/90'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`w-7 h-7 rounded-lg flex items-center justify-center font-black text-[11px] shrink-0 overflow-hidden ${
                          isSelected
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {m.avatar && !isMemberMasked(m) ? (
                          <LazyAvatar
                            src={m.avatar}
                            alt={mName}
                            size={48}
                            className="w-full h-full object-cover"
                            fallbackIcon={<span>{mName[0] || '؟'}</span>}
                          />
                        ) : (
                          <span>{mName[0] || '؟'}</span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="font-black text-slate-900 dark:text-slate-100 truncate flex items-center gap-1.5">
                          <span className="truncate">{mName}</span>
                          {isOtherSelected && (
                            <span className="text-[9px] px-1.5 py-0.2 rounded bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 font-bold shrink-0">
                              {tr('طرف مقابل', 'الطرف الآخر', 'Other')}
                            </span>
                          )}
                        </div>
                        <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate flex items-center gap-1.5">
                          <span>{fatherSub}</span>
                          {ageTag && (
                            <span className="text-amber-800/80 dark:text-amber-300/80 font-bold">
                              • {ageTag}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`text-[9.5px] px-1.5 py-0.5 rounded-md font-bold ${
                          m.gender === 'female'
                            ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                            : 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                        }`}
                      >
                        {m.gender === 'female' ? t('kinship.female') : t('kinship.male')}
                      </span>
                      {isSelected && <Check className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function KinshipCalculatorModal({
  isOpen,
  onClose,
  members = {},
  initialPersonAId,
  initialPersonBId,
  viaMemberId,
  onSelectMember,
  onShowPathOnTree,
}: KinshipCalculatorModalProps) {
  const { language, dir, isRtl, t, tr } = useLanguage();
  const fmtDigits = (s: string | number) => formatLocalizedDigits(s, language);
  const privacyUnlocked = useGenderPrivacyUnlocked();
  const [passcodeInput, setPasscodeInput] = useState<string>('');
  const [passcodeError, setPasscodeError] = useState<string>('');

  const isMemberMasked = (m?: FamilyMember | null): boolean =>
    Boolean(m && isFemaleMemberLocked(m, members, privacyUnlocked));

  const getDisplayNameWithHonorific = (m?: FamilyMember | null): string => {
    if (!m) return '';
    if (isMemberMasked(m)) {
      return getDisplayMemberName(m, members, privacyUnlocked, language);
    }
    return applyHonorificPrefixToName(getLocalizedMemberFullName(m, language), m, language);
  };

  const memberList = useMemo(() => {
    if (!members || typeof members !== 'object') return [];
    const loc = language === 'en' ? 'en-US' : language === 'ar' ? 'ar-SA' : 'fa-IR';
    return Object.values(members).sort((a, b) =>
      getLocalizedMemberFullName(a, language).localeCompare(getLocalizedMemberFullName(b, language), loc)
    );
  }, [members, language]);

  const unmaskedDefaults = useMemo(
    () => memberList.filter((m) => !isMemberMasked(m)),
    [memberList, members, privacyUnlocked]
  );

  const abdalkhaleqId = useMemo(() => findAbdalkhaleqSediqiId(members), [members]);

  const { defaultA, defaultB } = useMemo(() => {
    // 1. Explicit pair (e.g. editing an already-highlighted path)
    if (initialPersonAId && initialPersonBId && members[initialPersonAId] && members[initialPersonBId]) {
      return { defaultA: initialPersonAId, defaultB: initialPersonBId };
    }

    // 2. Arrived via a specific member (from their detail modal / action)
    const resolvedViaId =
      (viaMemberId && members[viaMemberId] ? viaMemberId : undefined) ||
      (initialPersonAId && members[initialPersonAId] && !initialPersonBId ? initialPersonAId : undefined) ||
      (initialPersonBId && members[initialPersonBId] ? initialPersonBId : undefined);

    if (resolvedViaId) {
      const aId =
        abdalkhaleqId ||
        findDefaultMaleSecondPersonId(members, resolvedViaId, privacyUnlocked) ||
        unmaskedDefaults.find((m) => m.id !== resolvedViaId && m.gender === 'male')?.id ||
        resolvedViaId;

      const bId =
        resolvedViaId !== aId
          ? resolvedViaId
          : findDefaultMaleSecondPersonId(members, aId, privacyUnlocked) ||
            unmaskedDefaults.find((m) => m.id !== aId && m.gender === 'male')?.id ||
            unmaskedDefaults.find((m) => m.id !== aId)?.id ||
            '';

      return { defaultA: aId, defaultB: bId };
    }

    // 3. Direct entry: Person A = عبدالخالق صدیقی، Person B = strictly male
    const aId =
      abdalkhaleqId ||
      findDefaultMaleSecondPersonId(members, '', privacyUnlocked) ||
      unmaskedDefaults.find((m) => m.gender === 'male')?.id ||
      unmaskedDefaults[0]?.id ||
      memberList[0]?.id ||
      '';

    const bId =
      findDefaultMaleSecondPersonId(members, aId, privacyUnlocked) ||
      unmaskedDefaults.find((m) => m.id !== aId && m.gender === 'male')?.id ||
      memberList.find((m) => m.id !== aId && m.gender === 'male')?.id ||
      '';

    return { defaultA: aId, defaultB: bId };
  }, [
    abdalkhaleqId,
    initialPersonAId,
    initialPersonBId,
    viaMemberId,
    members,
    privacyUnlocked,
    unmaskedDefaults,
    memberList,
  ]);

  const [personAId, setPersonAId] = useState<string>(defaultA);
  const [personBId, setPersonBId] = useState<string>(defaultB);
  // User selected lineage mode: 'paternal' (default priority), 'maternal', 'both', or 'none'
  // Rule: Paternal lineage is always prioritized. When no paternal lineage exists, maternal is shown.
  // When both exist: DO NOT merge them, allow user to view paternal, maternal, or both side-by-side!
  const [lineageViewMode, setLineageViewMode] = useState<'both' | 'paternal' | 'maternal' | 'none'>('paternal');

  // Re-initialize Person A / Person B whenever the modal opens or initial entry params change
  useEffect(() => {
    if (!isOpen) return;
    setPasscodeInput('');
    setPasscodeError('');
    setPersonAId(defaultA);
    setPersonBId(defaultB);
  }, [isOpen, initialPersonAId, initialPersonBId, viaMemberId, defaultA, defaultB]);

  const personA = members[personAId];
  const personB = members[personBId];

  // Defensive privacy gate: if a female/protected member is targeted while privacy is locked, require passcode first
  const requiresPasscodeUnlock =
    isOpen &&
    !privacyUnlocked &&
    [personA, personB, viaMemberId ? members[viaMemberId] : undefined].some((m) =>
      Boolean(m && (m.gender === 'female' || isFemaleMemberLocked(m, members, false)))
    );

  // Calculate kinship relationship
  const kinshipResult = useMemo(() => {
    if (!personAId || !personBId || !personA || !personB) return null;
    return calculateKinship(personAId, personBId, members, privacyUnlocked);
  }, [personAId, personBId, personA, personB, members, privacyUnlocked]);

  // Dual lineage paths & active view path
  const hasBothBranches = Boolean(kinshipResult?.paternalBranch && kinshipResult?.maternalBranch);

  // Set default branch priority:
  // If person has lineage from both sides, show both lineages with distinction by default!
  // If only paternal exists, show paternal. If only maternal exists, show maternal.
  useEffect(() => {
    if (hasBothBranches) {
      setLineageViewMode('both');
    } else if (kinshipResult?.paternalBranch) {
      setLineageViewMode('paternal');
    } else if (kinshipResult?.maternalBranch) {
      setLineageViewMode('maternal');
    } else {
      setLineageViewMode('paternal');
    }
  }, [personAId, personBId, kinshipResult, hasBothBranches, isOpen]);

  const paternalPath = useMemo(() => {
    if (!kinshipResult?.paternalBranch) return [];
    const b = kinshipResult.paternalBranch;
    const pathA = b.pathToAncestorA || [];
    const pathB = b.pathToAncestorB || [];
    if (pathA.length > 0 && pathB.length > 0) {
      const reversedB = [...pathB].reverse();
      return [...pathA, ...reversedB.slice(1)];
    }
    if (pathA.length > 0) return pathA;
    if (pathB.length > 0) return pathB;
    return kinshipResult.path || [];
  }, [kinshipResult]);

  const maternalPath = useMemo(() => {
    if (!kinshipResult?.maternalBranch) return [];
    const b = kinshipResult.maternalBranch;
    const pathA = b.pathToAncestorA || [];
    const pathB = b.pathToAncestorB || [];
    if (pathA.length > 0 && pathB.length > 0) {
      const reversedB = [...pathB].reverse();
      return [...pathA, ...reversedB.slice(1)];
    }
    if (pathA.length > 0) return pathA;
    if (pathB.length > 0) return pathB;
    return kinshipResult.path || [];
  }, [kinshipResult]);

  const activeBranch = useMemo(() => {
    if (lineageViewMode === 'maternal' && kinshipResult?.maternalBranch) {
      return kinshipResult.maternalBranch;
    }
    return kinshipResult?.paternalBranch || kinshipResult?.maternalBranch || null;
  }, [lineageViewMode, kinshipResult]);

  // Generational distance to common ancestor (NOT the sum of both branches!):
  // "از اولین شخص تا جد مشترک چند نفرند اون اندازه نسل بزنیم نه جمع دوتاش شون"
  const ancestorGenDistance = useMemo(() => {
    if (activeBranch) {
      return activeBranch.depthFromA;
    }
    return kinshipResult?.degree || 0;
  }, [activeBranch, kinshipResult]);

  const activeTitle = useMemo(() => {
    if (activeBranch) {
      return activeBranch.relationshipTitle;
    }
    return kinshipResult?.relationshipTitle || '';
  }, [activeBranch, kinshipResult]);

  const activePath = useMemo(() => {
    if (lineageViewMode === 'maternal' && maternalPath.length > 0) return maternalPath;
    if (paternalPath.length > 0) return paternalPath;
    if (maternalPath.length > 0) return maternalPath;
    return kinshipResult?.path || [];
  }, [lineageViewMode, paternalPath, maternalPath, kinshipResult]);

  const handleSwap = () => {
    setPersonAId(personBId);
    setPersonBId(personAId);
  };

  const renderStepChain = (
    path: KinshipPathStep[],
    branchType: 'paternal' | 'maternal' | 'general',
    title: string,
    subtitle: string,
    badgeText: string
  ) => {
    if (!path || path.length === 0) return null;
    const caIdx = path.findIndex((s) => s.isCommonAncestor);
    const stepsToCA = caIdx > 0 ? caIdx : 1;

    const isPaternal = branchType === 'paternal';
    const isMaternal = branchType === 'maternal';

    return (
      <div className={`p-4 bg-white dark:bg-slate-800/80 border-2 rounded-2xl space-y-3 shadow-xs ${
        isPaternal 
          ? 'border-blue-300 dark:border-blue-700/80 bg-blue-50/20 dark:bg-slate-800/80' 
          : isMaternal 
          ? 'border-rose-300 dark:border-rose-700/80 bg-rose-50/20 dark:bg-slate-800/80' 
          : 'border-natural-border dark:border-slate-700'
      }`}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2.5 border-slate-100 dark:border-slate-700">
          <div className="flex items-center gap-2">
            <div className={`p-1.5 rounded-lg ${
              isPaternal 
                ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/60 dark:text-blue-300' 
                : isMaternal 
                ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/60 dark:text-rose-300' 
                : 'bg-amber-100 text-amber-700'
            }`}>
              {isPaternal ? <User className="w-4 h-4" /> : isMaternal ? <Heart className="w-4 h-4" /> : <GitBranch className="w-4 h-4" />}
            </div>
              <div>
              <div className="text-xs font-black text-natural-dark dark:text-slate-100 flex items-center gap-1.5">
                <span>{title}</span>
                <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                  isPaternal 
                    ? 'bg-blue-100 dark:bg-blue-900/60 text-blue-800 dark:text-blue-200' 
                    : isMaternal 
                    ? 'bg-rose-100 dark:bg-rose-900/60 text-rose-800 dark:text-rose-200' 
                    : 'bg-amber-100 text-amber-800'
                }`}>
                  {badgeText}
                </span>
              </div>
              {subtitle && (
                <div className="text-[11px] text-natural-sub dark:text-slate-400 font-medium">
                  {subtitle}
                </div>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {caIdx !== -1 && (
              <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold border ${
                isPaternal 
                  ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800' 
                  : isMaternal 
                  ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800' 
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}>
                {t('kinship.stepsToCA', { n: fmtDigits(stepsToCA) })}
              </span>
            )}
            <div className="text-[10px] bg-slate-100 dark:bg-slate-700/80 text-slate-700 dark:text-slate-300 px-2.5 py-0.5 rounded-full font-bold">
              {t('kinship.membersCount', { n: fmtDigits(path.length) })}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1" dir={dir}>
          {path.map((step, idx) => {
            const isFirst = idx === 0;
            const isLast = idx === path.length - 1;
            const isCA = step.isCommonAncestor;
            const memberData = members[step.memberId];
            const stepMasked = isMemberMasked(memberData);
            const displayStepName = memberData
              ? getDisplayNameWithHonorific(memberData)
              : getLocalizedText(step.memberName, language);
            const displayStepLabel = translateKinshipLabel(step.stepLabel, language);

            return (
              <React.Fragment key={`step_${branchType}_${step.memberId}_${idx}`}>
                <div
                  className={`p-2 rounded-xl border text-center flex items-center gap-2 shadow-2xs transition-all ${
                    isCA
                      ? 'bg-gradient-to-r from-amber-500/15 via-purple-500/15 to-amber-500/15 dark:from-purple-950/60 dark:to-amber-950/60 border-amber-500 dark:border-amber-400 ring-2 ring-amber-400/50 shadow-md'
                      : isFirst
                      ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700'
                      : isLast
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700'
                      : 'bg-white dark:bg-slate-900 border-natural-border dark:border-slate-700'
                  }`}
                >
                  <div className={`w-7 h-7 rounded-lg overflow-hidden shrink-0 flex items-center justify-center text-xs font-black ${
                    isCA ? 'bg-amber-500 text-slate-950 font-black shadow-xs' : 'bg-slate-200 dark:bg-slate-700'
                  }`}>
                    {memberData?.avatar && !stepMasked ? (
                      <LazyAvatar
                        src={memberData.avatar}
                        alt={displayStepName}
                        size={56}
                        className="w-full h-full object-cover"
                        fallbackIcon={<span>{displayStepName[0]}</span>}
                      />
                    ) : (
                      <span>{displayStepName[0]}</span>
                    )}
                  </div>
                  <div className={isRtl ? 'text-right' : 'text-left'}>
                    <div className={`text-xs font-black flex items-center gap-1 ${
                      isCA ? 'text-amber-950 dark:text-amber-300' : 'text-natural-dark dark:text-slate-100'
                    }`}>
                      <span>{displayStepName}</span>
                      {isCA && <Crown className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />}
                    </div>
                    <div className="text-[10px] text-natural-sub dark:text-slate-400 flex items-center gap-1">
                      <span>{displayStepLabel}</span>
                      {isCA && (
                        <span className="text-[8.5px] bg-gradient-to-r from-amber-500 to-amber-600 text-white px-1.5 py-0.2 rounded font-black shadow-2xs">
                          {t('kinpath.commonAncestor')}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {!isLast && (
                  (() => {
                    const isConnectingToSecond = caIdx !== -1 && idx >= caIdx;

                    return (
                      <div className="flex flex-col items-center justify-center px-1 select-none">
                        {isRtl ? (
                          isConnectingToSecond ? (
                            <div className="flex items-center text-emerald-600 dark:text-emerald-400">
                              <ChevronRight className="w-5 h-5 shrink-0 stroke-[2.5]" />
                            </div>
                          ) : (
                            <div className={`flex items-center ${isPaternal ? 'text-blue-600 dark:text-blue-400' : isMaternal ? 'text-rose-600 dark:text-rose-400' : 'text-amber-600 dark:text-amber-400'}`}>
                              <ChevronLeft className="w-5 h-5 shrink-0 stroke-[2.5]" />
                            </div>
                          )
                        ) : (
                          <div className={`flex items-center ${isConnectingToSecond ? 'text-emerald-600 dark:text-emerald-400' : isPaternal ? 'text-blue-600 dark:text-blue-400' : isMaternal ? 'text-rose-600 dark:text-rose-400' : 'text-amber-600 dark:text-amber-400'}`}>
                            <ChevronRight className="w-5 h-5 shrink-0 stroke-[2.5]" />
                          </div>
                        )}
                      </div>
                    );
                  })()
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>
    );
  };

  const getAgeTag = (m: FamilyMember): string => {
    const ageObj = calculateAge(
      m.birthDate,
      m.deathDate,
      m.isDeceased,
      m.birthCalendarType || 'shamsi',
      m.deathCalendarType || 'shamsi',
      language
    );
    if (ageObj) {
      return ageObj.isDeceased
        ? t('detail.deceased')
        : fmtDigits(ageObj.shortText.replace(/^(سن|العمر|Age):\s*/i, ''));
    }
    if (m.birthDate) {
      return `${t('canvas.born')} ${fmtDigits(m.birthDate.split('/')[0])}`;
    }
    if (m.isDeceased) {
      return t('detail.deceased');
    }
    return '';
  };

  const getFatherSubLabel = (m: FamilyMember): string => {
    const father = m.fatherId ? members[m.fatherId] : null;
    if (!father) return t('detail.lineageRoot');
    if (isMemberMasked(father)) {
      const maskedFather = getDisplayMemberName(father, members, privacyUnlocked, language);
      return `${t('canvas.sonOf')}: ${maskedFather}`;
    }
    const fFirst =
      getLocalizedMemberFirstLast(father, language).firstName ||
      getLocalizedText(father.firstName, language);
    const gf = father.fatherId ? members[father.fatherId] : null;
    const gfFirst =
      gf && !isMemberMasked(gf)
        ? getLocalizedMemberFirstLast(gf, language).firstName || getLocalizedText(gf.firstName, language)
        : '';
    return gfFirst ? `${t('canvas.sonOf')}: ${fFirst} (${gfFirst})` : `${t('canvas.sonOf')}: ${fFirst}`;
  };

  const handleShowPathOnCanvas = (
    steps: KinshipPathStep[],
    branchType: 'paternal' | 'maternal' | 'general',
    titleFa: string,
    commonAncestorId?: string | null
  ) => {
    if (!onShowPathOnTree || !steps || steps.length === 0) return;
    onShowPathOnTree({
      personAId,
      personBId,
      commonAncestorId: commonAncestorId || null,
      orderedMemberIds: steps.map((s) => s.memberId).filter(Boolean),
      relationshipTitle: titleFa,
      branchType,
    });
    onClose();
  };

  if (!isOpen) return null;

  if (requiresPasscodeUnlock) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-200"
        id="kinship-privacy-guard-overlay"
        dir={dir}
      >
        <div
          className={`bg-white dark:bg-slate-900 border border-amber-500/40 rounded-3xl w-full max-w-md p-6 relative shadow-2xl animate-in zoom-in-95 duration-150 ${isRtl ? 'text-right' : 'text-left'} font-vazir`}
          id="kinship-privacy-guard-card"
        >
          <button
            type="button"
            onClick={onClose}
            className={`absolute top-4 ${isRtl ? 'left-4' : 'right-4'} p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer`}
            title={t('kinship.close')}
            id="btn-close-kinship-privacy-guard"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex flex-col items-center text-center">
            <div className="w-14 h-14 rounded-2xl bg-amber-100 dark:bg-amber-950/70 border border-amber-400/50 flex items-center justify-center mb-4 text-amber-700 dark:text-amber-400 shadow-md">
              <Lock className="w-7 h-7" />
            </div>

            <h3 className="text-lg font-black text-slate-900 dark:text-slate-100 mb-1.5">
              {tr('ورود رمز حریم بانوان', 'إدخال رمز خصوصية السيدات', 'Female Privacy Passcode Required')}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed mb-5 max-w-xs">
              {tr(
                'شخص انتخاب‌شده جهت محاسبه نسبت فامیلی از بانوان محترم خاندان است. برای نمایش مشخصات و محاسبه نسبت، لطفاً رمز عبور را وارد فرمایید:',
                'الشخص المختار لحساب القرابة من سيدات العائلة الكرام. لعرض البيانات وحساب صلة القرابة، يرجى إدخال رمز المرور:',
                'The selected person for kinship calculation is a protected female family member. Please enter the passcode to unlock and calculate kinship:'
              )}
            </p>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const ok = await verifyGenderPasscodeAsync(passcodeInput);
                if (ok) {
                  setGenderPrivacyUnlocked(true);
                  setPasscodeInput('');
                  setPasscodeError('');
                } else {
                  setPasscodeError(
                    tr(
                      'رمز عبور وارد شده نادرست است. لطفاً دوباره تلاش نمایید.',
                      'رمز المرور الذي تم إدخاله غير صحيح. يرجى المحاولة مرة أخرى.',
                      'Incorrect passcode. Please try again.'
                    )
                  );
                }
              }}
              className="w-full space-y-4"
            >
              <div>
                <input
                  type="password"
                  maxLength={10}
                  autoFocus
                  placeholder="••••"
                  value={passcodeInput}
                  onChange={(e) => {
                    setPasscodeInput(e.target.value);
                    if (passcodeError) setPasscodeError('');
                  }}
                  className={`w-full text-center tracking-[0.4em] text-2xl font-black py-2.5 px-4 bg-slate-50 dark:bg-slate-800 border rounded-xl focus:outline-none transition-all ${
                    passcodeError
                      ? 'border-rose-500 ring-2 ring-rose-300 dark:ring-rose-900'
                      : 'border-amber-400/60 focus:border-amber-600 focus:ring-2 focus:ring-amber-400/30'
                  }`}
                  id="input-kinship-privacy-passcode"
                />
                {passcodeError && (
                  <p className="text-[11px] text-rose-600 font-bold mt-1.5 animate-in fade-in">
                    {passcodeError}
                  </p>
                )}
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="submit"
                  className="flex-1 py-2.5 px-4 bg-gradient-to-r from-emerald-700 to-emerald-800 hover:from-emerald-600 hover:to-emerald-700 text-white font-bold rounded-xl shadow-md transition-all active:scale-95 cursor-pointer flex items-center justify-center gap-2 text-xs"
                  id="btn-confirm-kinship-privacy-passcode"
                >
                  <Check className="w-4 h-4" />
                  <span>{tr('تأیید و محاسبه نسبت', 'تأكيد وحساب القرابة', 'Verify & Calculate')}</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="py-2.5 px-4 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold rounded-xl transition-colors cursor-pointer text-xs"
                >
                  {tr('انصراف', 'إلغاء', 'Cancel')}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-slate-950/65 backdrop-blur-xs animate-in fade-in duration-200"
      id="kinship-calculator-modal-overlay"
      dir={dir}
    >
      <div
        className={`bg-white dark:bg-slate-900 border border-natural-border dark:border-slate-800 rounded-3xl w-full max-w-2xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150 ${isRtl ? 'text-right' : 'text-left'} font-vazir`}
        id="kinship-calculator-modal-card"
      >
        {/* Modal Header */}
        <div className="p-4 sm:p-5 border-b border-natural-border/70 dark:border-slate-800 flex items-center justify-between bg-amber-50/50 dark:bg-slate-800/40 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 bg-amber-500/15 text-amber-800 dark:text-amber-400 rounded-2xl border border-amber-300/40 shrink-0">
              <GitBranch className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-black text-natural-dark dark:text-slate-100 flex items-center gap-2 flex-wrap">
                <span>{t('kinship.title')}</span>
                <span className="text-[10px] bg-amber-200 dark:bg-amber-900/60 text-amber-900 dark:text-amber-300 px-2 py-0.5 rounded-full font-bold">
                  {t('kinship.badge')}
                </span>
              </h2>
              <p className="text-xs text-natural-sub dark:text-slate-400">
                {t('kinship.subtitle')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-natural-sub hover:text-natural-dark hover:bg-natural-footer/80 dark:hover:bg-slate-800 rounded-xl transition-colors cursor-pointer"
            id="btn-close-kinship-modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 min-h-[380px] overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* Member Selectors Grid */}
          <div className="grid grid-cols-1 md:grid-cols-[1fr,auto,1fr] gap-3 items-start">
            <PersonSearchPicker
              idPrefix="a"
              label={t('kinship.personA')}
              selectedId={personAId}
              otherSelectedId={personBId}
              onSelect={setPersonAId}
              members={members}
              memberList={memberList}
              isMemberMasked={isMemberMasked}
              getDisplayName={getDisplayNameWithHonorific}
              getFatherSubLabel={getFatherSubLabel}
              getAgeTag={getAgeTag}
              language={language}
              isRtl={isRtl}
              t={t}
              tr={tr}
              fmtDigits={fmtDigits}
            />

            {/* Swap Button */}
            <div className="flex justify-center md:pt-8">
              <button
                type="button"
                onClick={handleSwap}
                className="p-2.5 bg-white dark:bg-slate-800 hover:bg-amber-100 dark:hover:bg-slate-700 border border-natural-border dark:border-slate-700 text-amber-800 dark:text-amber-300 rounded-2xl shadow-2xs transition-all active:scale-95 cursor-pointer"
                title={t('kinship.swapTitle')}
                id="btn-swap-kinship-persons"
              >
                <ArrowLeftRight className="w-4 h-4" />
              </button>
            </div>

            <PersonSearchPicker
              idPrefix="b"
              label={t('kinship.personB')}
              selectedId={personBId}
              otherSelectedId={personAId}
              onSelect={setPersonBId}
              members={members}
              memberList={memberList}
              isMemberMasked={isMemberMasked}
              getDisplayName={getDisplayNameWithHonorific}
              getFatherSubLabel={getFatherSubLabel}
              getAgeTag={getAgeTag}
              language={language}
              isRtl={isRtl}
              t={t}
              tr={tr}
              fmtDigits={fmtDigits}
            />
          </div>

          {/* Same Person Check */}
          {personAId === personBId && (
            <div className="p-4 bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 rounded-2xl text-center text-xs font-bold text-amber-900 dark:text-amber-300 flex items-center justify-center gap-2">
              <Info className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
              <span>{t('kinship.samePerson')}</span>
            </div>
          )}

          {/* Kinship Result Card */}
          {personAId !== personBId && kinshipResult && (
            <div className="space-y-4 animate-in fade-in duration-300">
              {/* Primary Relationship Banner */}
              <div className="p-4 sm:p-5 bg-gradient-to-r from-amber-100/90 via-amber-50/90 to-amber-100/90 dark:from-slate-800/80 dark:via-slate-800/50 dark:to-slate-800/80 border-2 border-amber-300/80 dark:border-amber-700/60 rounded-3xl text-center shadow-xs space-y-3">
                <div className="text-xs text-amber-900/80 dark:text-amber-300 font-bold">
                  {t('kinship.relationOfWith', {
                    b: getDisplayNameWithHonorific(personB),
                    a: getDisplayNameWithHonorific(personA),
                  })}
                </div>

                {hasBothBranches && (
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-gradient-to-r from-amber-500 to-amber-600 text-white rounded-full text-xs font-black shadow-xs">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{t('kinship.dualBlood')}</span>
                  </div>
                )}

                {!hasBothBranches && kinshipResult.paternalBranch && (
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-blue-700 text-white rounded-full text-xs font-black shadow-xs">
                    <Crown className="w-3.5 h-3.5" />
                    <span>{t('kinship.paternalBlood')}</span>
                  </div>
                )}

                {!hasBothBranches && !kinshipResult.paternalBranch && kinshipResult.maternalBranch && (
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-rose-700 text-white rounded-full text-xs font-black shadow-xs">
                    <Heart className="w-3.5 h-3.5" />
                    <span>{t('kinship.maternalBlood')}</span>
                  </div>
                )}

                {!hasBothBranches && !kinshipResult.paternalBranch && !kinshipResult.maternalBranch && kinshipResult.category === 'سببی (از ازدواج)' && (
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-purple-700 text-white rounded-full text-xs font-black shadow-xs">
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                    <span>{t('kinship.affinalMarriage')}</span>
                  </div>
                )}

                <div className="text-xl sm:text-2xl font-black text-amber-950 dark:text-amber-200 tracking-tight flex items-center justify-center gap-2">
                  <Sparkles className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>{translateKinshipLabel(kinshipResult.relationshipTitle, language)}</span>
                  <Sparkles className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
                </div>

                {/* Sub-summary badges for dual branches */}
                {hasBothBranches && kinshipResult.paternalBranch && kinshipResult.maternalBranch && (
                  <div className={`grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 ${isRtl ? 'text-right' : 'text-left'}`}>
                    <div className="p-2.5 bg-blue-100/80 dark:bg-blue-950/50 border border-blue-300 dark:border-blue-800 rounded-xl text-xs space-y-0.5">
                      <div className="font-black text-blue-950 dark:text-blue-200 flex items-center gap-1">
                        <User className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
                        <span>{t('kinship.paternalBranch')}: {translateKinshipLabel(kinshipResult.paternalBranch.relationshipTitle, language)}</span>
                      </div>
                      <div className="text-[10px] text-blue-800/80 dark:text-blue-300/80 truncate">
                        {t('kinpath.commonAncestor')}: {getDisplayNameWithHonorific(kinshipResult.paternalBranch.commonAncestor)}
                      </div>
                    </div>
                    <div className="p-2.5 bg-rose-100/80 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-800 rounded-xl text-xs space-y-0.5">
                      <div className="font-black text-rose-950 dark:text-rose-200 flex items-center gap-1">
                        <Heart className="w-3.5 h-3.5 text-rose-700 dark:text-rose-400" />
                        <span>{t('kinship.maternalBranch')}: {translateKinshipLabel(kinshipResult.maternalBranch.relationshipTitle, language)}</span>
                      </div>
                      <div className="text-[10px] text-rose-800/80 dark:text-rose-300/80 truncate">
                        {t('kinpath.commonAncestor')}: {getDisplayNameWithHonorific(kinshipResult.maternalBranch.commonAncestor)}
                      </div>
                    </div>
                  </div>
                )}

                {/* Relative distance and degree info */}
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1 text-xs font-bold select-none">
                  <span className="bg-amber-600 text-white px-2.5 py-0.5 rounded-full text-[11px] font-black shadow-2xs">
                    {translateKinshipLabel(kinshipResult.category, language)}
                  </span>
                  {activeBranch ? (
                    <span className="border px-3 py-0.5 rounded-full text-[11px] bg-white/90 dark:bg-slate-700 border-amber-300/80 dark:border-slate-600 text-amber-900 dark:text-slate-200">
                      {t('kinship.distanceSummary', { n: fmtDigits(activeBranch.depthFromA) })}
                    </span>
                  ) : kinshipResult.degree > 0 ? (
                    <span className="border px-3 py-0.5 rounded-full text-[11px] bg-white/90 dark:bg-slate-700 border-amber-300/80 dark:border-slate-600 text-amber-900 dark:text-slate-200">
                      {kinshipResult.category === 'سببی (از ازدواج)'
                        ? t('kinship.chainLength', { n: fmtDigits(kinshipResult.degree) })
                        : t('kinship.distanceSummary', { n: fmtDigits(kinshipResult.degree) })}
                    </span>
                  ) : null}
                </div>

                {/* Visual Path On Tree Action Bar */}
                {onShowPathOnTree && activePath.length > 0 && (
                  <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
                    {hasBothBranches && paternalPath.length > 0 && maternalPath.length > 0 ? (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            handleShowPathOnCanvas(
                              paternalPath,
                              'paternal',
                              kinshipResult.paternalBranch?.relationshipTitle || kinshipResult.relationshipTitle,
                              kinshipResult.paternalBranch?.commonAncestor?.id
                            )
                          }
                          className="px-4 py-2 bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-700 hover:to-amber-800 text-white text-xs font-black rounded-xl shadow-md transition-all active:scale-95 flex items-center gap-1.5 cursor-pointer"
                          id="btn-show-paternal-path-on-tree"
                        >
                          <Trees className="w-4 h-4" />
                          <span>{t('kinpath.showPaternalOnTreeBtn')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleShowPathOnCanvas(
                              maternalPath,
                              'maternal',
                              kinshipResult.maternalBranch?.relationshipTitle || kinshipResult.relationshipTitle,
                              kinshipResult.maternalBranch?.commonAncestor?.id
                            )
                          }
                          className="px-4 py-2 bg-rose-700 hover:bg-rose-800 text-white text-xs font-black rounded-xl shadow-md transition-all active:scale-95 flex items-center gap-1.5 cursor-pointer"
                          id="btn-show-maternal-path-on-tree"
                        >
                          <Trees className="w-4 h-4" />
                          <span>{t('kinpath.showMaternalOnTreeBtn')}</span>
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          handleShowPathOnCanvas(
                            activePath,
                            activeBranch && activeBranch.lineageType !== 'common' ? activeBranch.lineageType : 'general',
                            activeTitle || kinshipResult.relationshipTitle,
                            activeBranch?.commonAncestor?.id || kinshipResult.commonAncestor?.id
                          )
                        }
                        className="px-5 py-2.5 bg-gradient-to-r from-amber-600 to-emerald-700 hover:from-amber-700 hover:to-emerald-800 text-white text-xs font-black rounded-xl shadow-md transition-all active:scale-95 flex items-center gap-2 cursor-pointer"
                        id="btn-show-kinship-path-on-tree"
                      >
                        <Trees className="w-4 h-4 text-amber-200" />
                        <span>{t('kinpath.showOnTreeBtn')}</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Dual Lineage Connection (Paternal and Maternal) Cards & Switcher */}
              {(kinshipResult.paternalBranch || kinshipResult.maternalBranch) && (
                <div className="space-y-3" dir={dir}>
                  <div className="flex items-center justify-between text-xs px-1 flex-wrap gap-1">
                    <span className="font-bold text-natural-dark dark:text-slate-200">
                      {hasBothBranches
                        ? t('kinship.dualBlood')
                        : kinshipResult.paternalBranch
                        ? t('kinship.paternalBlood')
                        : t('kinship.maternalBlood')}
                    </span>
                  </div>

                  {/* Summary cards for available branches */}
                  <div className={`grid gap-3 ${hasBothBranches ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}>
                    {/* Paternal Path Card */}
                    {kinshipResult.paternalBranch && (
                      <div
                        onClick={() => {
                          setLineageViewMode('paternal');
                        }}
                        role="button"
                        tabIndex={0}
                        className={`p-3.5 bg-blue-50/80 dark:bg-slate-800/90 border-2 rounded-2xl space-y-1.5 shadow-2xs transition-all cursor-pointer select-none ${isRtl ? 'text-right' : 'text-left'} ${
                          lineageViewMode === 'paternal' || lineageViewMode === 'both'
                            ? 'border-blue-600 ring-2 ring-blue-500/40 shadow-md bg-blue-100/60 dark:bg-blue-950/40'
                            : 'border-blue-300/80 dark:border-blue-700/60 hover:border-blue-400 hover:shadow-xs'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs font-black text-blue-950 dark:text-blue-200 gap-2 flex-wrap">
                          <span className="flex items-center gap-1.5">
                            <User className="w-4 h-4 text-blue-600 shrink-0" />
                            <span>{t('kinship.paternalBranch')}</span>
                            {(lineageViewMode === 'paternal' || lineageViewMode === 'both') && (
                              <span className="text-[9px] bg-blue-600 text-white px-1.5 py-0.2 rounded font-bold">
                                {t('kinship.active')}
                              </span>
                            )}
                          </span>
                          <span className="text-[10px] bg-blue-200/80 dark:bg-blue-900/60 text-blue-900 dark:text-blue-100 px-2 py-0.5 rounded-full font-bold tabular-nums">
                            {t('kinship.stepsToCA', { n: fmtDigits(kinshipResult.paternalBranch.depthFromA) })}
                          </span>
                        </div>
                        <div className="text-[11px] font-bold text-blue-900 dark:text-blue-300 flex items-center gap-1.5 flex-wrap">
                          <Crown className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                          <span>{t('kinpath.commonAncestor')}:</span>
                          <span className="bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 text-amber-950 dark:text-amber-200 px-2 py-0.5 rounded-lg font-black">
                            {getDisplayNameWithHonorific(kinshipResult.paternalBranch.commonAncestor)}
                          </span>
                        </div>
                        <p className="text-[10px] text-blue-800/80 dark:text-blue-300/80 leading-relaxed">
                          {translateKinshipLabel(kinshipResult.paternalBranch.relationshipTitle || kinshipResult.paternalBranch.lineageLabel, language)}
                        </p>
                        <div className="pt-1 text-[9.5px] text-blue-600 dark:text-blue-400 flex items-center justify-between">
                          <span>{t('kinship.paternalBranch')}</span>
                          <span className="font-mono text-[9px] tabular-nums">
                            {t('kinship.membersCount', { n: fmtDigits(paternalPath.length) })}
                          </span>
                        </div>
                      </div>
                    )}

                    {/* Maternal Path Card */}
                    {kinshipResult.maternalBranch && (
                      <div
                        onClick={() => {
                          setLineageViewMode('maternal');
                        }}
                        role="button"
                        tabIndex={0}
                        className={`p-3.5 bg-rose-50/80 dark:bg-slate-800/90 border-2 rounded-2xl space-y-1.5 shadow-2xs transition-all cursor-pointer select-none ${isRtl ? 'text-right' : 'text-left'} ${
                          lineageViewMode === 'maternal' || lineageViewMode === 'both'
                            ? 'border-rose-600 ring-2 ring-rose-500/40 shadow-md bg-rose-100/60 dark:bg-rose-950/40'
                            : 'border-rose-300/80 dark:border-rose-700/60 hover:border-rose-400 hover:shadow-xs'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs font-black text-rose-950 dark:text-rose-200 gap-2 flex-wrap">
                          <span className="flex items-center gap-1.5">
                            <Heart className="w-4 h-4 text-rose-600 shrink-0" />
                            <span>{t('kinship.maternalBranch')}</span>
                            {(lineageViewMode === 'maternal' || lineageViewMode === 'both') && (
                              <span className="text-[9px] bg-rose-600 text-white px-1.5 py-0.2 rounded font-bold">
                                {t('kinship.active')}
                              </span>
                            )}
                          </span>
                          <span className="text-[10px] bg-rose-200/80 dark:bg-rose-900/60 text-rose-900 dark:text-rose-100 px-2 py-0.5 rounded-full font-bold tabular-nums">
                            {t('kinship.stepsToCA', { n: fmtDigits(kinshipResult.maternalBranch.depthFromA) })}
                          </span>
                        </div>
                        <div className="text-[11px] font-bold text-rose-900 dark:text-rose-300 flex items-center gap-1.5 flex-wrap">
                          <Crown className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                          <span>{t('kinpath.commonAncestor')}:</span>
                          <span className="bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700 text-amber-950 dark:text-amber-200 px-2 py-0.5 rounded-lg font-black">
                            {getDisplayNameWithHonorific(kinshipResult.maternalBranch.commonAncestor)}
                          </span>
                        </div>
                        <p className="text-[10px] text-rose-800/80 dark:text-rose-300/80 leading-relaxed">
                          {translateKinshipLabel(kinshipResult.maternalBranch.relationshipTitle || kinshipResult.maternalBranch.lineageLabel, language)}
                        </p>
                        <div className="pt-1 text-[9.5px] text-rose-600 dark:text-rose-400 flex items-center justify-between">
                          <span>{t('kinship.maternalBranch')}</span>
                          <span className="font-mono text-[9px] tabular-nums">
                            {t('kinship.membersCount', { n: fmtDigits(maternalPath.length) })}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Mode switcher tabs when both branches are present */}
                  {hasBothBranches && (
                    <div className="flex items-center justify-center p-1 bg-slate-100 dark:bg-slate-800/80 rounded-2xl gap-1 border border-slate-200 dark:border-slate-700/80 flex-wrap sm:flex-nowrap">
                      <button
                        type="button"
                        onClick={() => setLineageViewMode('both')}
                        className={`flex-1 py-1.5 px-2 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                          lineageViewMode === 'both'
                            ? 'bg-amber-600 text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <Sparkles className="w-3.5 h-3.5 shrink-0" />
                        <span>{t('kinship.showBoth')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setLineageViewMode('paternal')}
                        className={`flex-1 py-1.5 px-2 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                          lineageViewMode === 'paternal'
                            ? 'bg-blue-600 text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <User className="w-3.5 h-3.5 shrink-0" />
                        <span>{t('kinship.onlyPaternal')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setLineageViewMode('maternal')}
                        className={`flex-1 py-1.5 px-2 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                          lineageViewMode === 'maternal'
                            ? 'bg-rose-600 text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <Heart className="w-3.5 h-3.5 shrink-0" />
                        <span>{t('kinship.onlyMaternal')}</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Render Chains */}
              <div className="space-y-4">
                {/* Both branches rendered together */}
                {hasBothBranches && lineageViewMode === 'both' && (
                  <>
                    {renderStepChain(
                      paternalPath,
                      'paternal',
                      t('kinship.paternalBranch'),
                      translateKinshipLabel(kinshipResult.paternalBranch?.lineageLabel || '', language),
                      t('kinship.paternalBranch')
                    )}
                    {renderStepChain(
                      maternalPath,
                      'maternal',
                      t('kinship.maternalBranch'),
                      translateKinshipLabel(kinshipResult.maternalBranch?.lineageLabel || '', language),
                      t('kinship.maternalBranch')
                    )}
                  </>
                )}

                {/* Only Paternal branch */}
                {((hasBothBranches && lineageViewMode === 'paternal') || (!hasBothBranches && kinshipResult.paternalBranch && lineageViewMode !== 'none')) && (
                  renderStepChain(
                    paternalPath,
                    'paternal',
                    t('kinship.paternalBranch'),
                    translateKinshipLabel(kinshipResult.paternalBranch?.lineageLabel || '', language),
                    t('kinship.paternalBranch')
                  )
                )}

                {/* Only Maternal branch */}
                {((hasBothBranches && lineageViewMode === 'maternal') || (!hasBothBranches && !kinshipResult.paternalBranch && kinshipResult.maternalBranch && lineageViewMode !== 'none')) && (
                  renderStepChain(
                    maternalPath,
                    'maternal',
                    t('kinship.maternalBranch'),
                    translateKinshipLabel(kinshipResult.maternalBranch?.lineageLabel || '', language),
                    t('kinship.maternalBranch')
                  )
                )}

                {/* Direct relationship path (spouses, affinal, in-laws, etc.) */}
                {!kinshipResult.paternalBranch && !kinshipResult.maternalBranch && kinshipResult.path && kinshipResult.path.length > 0 && (
                  renderStepChain(
                    kinshipResult.path,
                    'general',
                    kinshipResult.category === 'سببی (از ازدواج)' ? t('kinship.affinalMarriage') : translateKinshipLabel(kinshipResult.relationshipTitle, language),
                    t('kinship.subtitle'),
                    translateKinshipLabel(kinshipResult.category, language)
                  )
                )}

                {/* No path found alert */}
                {(!kinshipResult.path || kinshipResult.path.length === 0) && !kinshipResult.paternalBranch && !kinshipResult.maternalBranch && (
                  <div className="p-4 bg-rose-50 dark:bg-rose-950/30 border border-rose-300 dark:border-rose-800 rounded-2xl text-center text-xs font-bold text-rose-900 dark:text-rose-300 flex items-center justify-center gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>{t('kinship.noPath')}</span>
                  </div>
                )}
              </div>

              {/* Detailed Explanation Note */}
              {kinshipResult.explanation && (
                <div className="p-3.5 bg-amber-50/70 dark:bg-slate-800/60 border border-amber-200 dark:border-slate-700 rounded-2xl text-xs space-y-1.5 text-natural-dark dark:text-slate-300">
                  <div className="font-black flex items-center gap-1.5 text-amber-900 dark:text-amber-300">
                    <Info className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>{t('kinship.explanationHeader')}</span>
                  </div>
                  <div className={`text-[11px] leading-relaxed text-natural-dark/90 dark:text-slate-300 whitespace-pre-line ${isRtl ? 'pr-5' : 'pl-5'}`}>
                    {translateKinshipLabel(kinshipResult.explanation, language)}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-3.5 sm:p-4 border-t border-natural-border/70 dark:border-slate-800 bg-natural-footer/30 dark:bg-slate-800/30 flex flex-wrap justify-between items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-white dark:bg-slate-800 hover:bg-natural-footer dark:hover:bg-slate-700 border border-natural-border dark:border-slate-700 text-natural-dark dark:text-slate-200 text-xs font-bold rounded-xl transition-all cursor-pointer"
            id="btn-close-kinship-footer"
          >
            {t('kinship.close')}
          </button>

          <div className="flex items-center gap-2">
            {onShowPathOnTree && personAId !== personBId && activePath.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  handleShowPathOnCanvas(
                    activePath,
                    activeBranch && activeBranch.lineageType !== 'common' ? activeBranch.lineageType : 'general',
                    activeTitle || kinshipResult?.relationshipTitle || '',
                    activeBranch?.commonAncestor?.id || kinshipResult?.commonAncestor?.id
                  )
                }
                className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black rounded-xl transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
                id="btn-footer-show-path-on-tree"
              >
                <GitBranch className="w-3.5 h-3.5 text-amber-300" />
                <span>{t('kinpath.showOnTreeBtn')}</span>
              </button>
            )}

            {personA && onSelectMember && (
              <button
                type="button"
                onClick={() => {
                  onSelectMember(personA.id);
                  onClose();
                }}
                className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs"
                id="btn-focus-person-a-tree"
              >
                <Trees className="w-3.5 h-3.5 text-amber-100" />
                <span>{t('kinship.focusPersonA')}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export { KinshipCalculatorModal };
