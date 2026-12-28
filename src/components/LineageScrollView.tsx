/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Scroll,
  Search,
  ZoomIn,
  ZoomOut,
  Printer,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  ChevronLeft,
  Copy,
  Check,
  GitBranch,
  ListTree,
  LayoutGrid,
  RotateCcw,
  UserCheck,
  ExternalLink,
  X,
  ChevronsDown,
  ChevronsUp,
} from 'lucide-react';
import { AppLanguage, FamilyMember } from '../types';
import { useLanguage } from '../utils/i18n';
import {
  formatLocalizedDigits,
  getLocalizedMemberFirstLast,
  getLocalizedMemberFullName,
  getLocalizedText,
  matchesMemberLocalizedQuery,
  scoreMemberSearchMatch,
} from '../utils/nameTransliteration';
import { applyHonorificPrefixToName } from '../utils/quranHelper';
import {
  useGenderPrivacyUnlocked,
  isFemaleMemberLocked,
  getDisplayMemberName,
  getMaskedRelativeLabel,
} from '../utils/genderPrivacy';
import { triggerScopedPrint } from '../utils/printManager';

interface LineageScrollViewProps {
  members: Record<string, FamilyMember>;
  onSelectMember?: (id: string) => void;
  onClose?: () => void;
}

interface MemberNodeComputed {
  generationDepth: number;
  ancestorsFromRoot: FamilyMember[];
  directChildrenCount: number;
  totalDescendantsCount: number;
}

function getParentId(m: FamilyMember | undefined, members: Record<string, FamilyMember>): string | null {
  if (!m) return null;
  if (m.fatherId && members[m.fatherId]) return m.fatherId;
  if (m.motherId && members[m.motherId]) return m.motherId;
  return null;
}

function normalizeFaNameToken(str?: string | null): string {
  if (!str) return '';
  return str
    .replace(/[\u064B-\u065F\u0670\u200C\u200F\s\-_.]/g, '')
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[آأإ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .toLowerCase();
}

function isKhaliqName(firstName?: string | null, id?: string): boolean {
  const n = normalizeFaNameToken(firstName);
  return id === 'm_abdalkhaleq' || n.includes('عبدالخالق') || n.includes('عبدخالق');
}

function isRahmanName(firstName?: string | null, id?: string): boolean {
  const n = normalizeFaNameToken(firstName);
  return id === 'm_abdalrahman' || n.includes('عبدالرحمن') || n.includes('عبدالرحمان') || n.includes('عبدرحمان');
}

function isYusufName(firstName?: string | null): boolean {
  const n = normalizeFaNameToken(firstName);
  return n.includes('یوسف');
}

function isQutbName(firstName?: string | null): boolean {
  const n = normalizeFaNameToken(firstName);
  return n.includes('قطبالدین') || n.includes('قطب');
}

/**
 * Resolves the default focal member:
 * شیخ عبدالخالق بن شیخ عبدالرحمن بن شیخ یوسف بن شیخ عبدالرحمن بن شیخ قطب الدین
 */
function findTargetAbdalkhaleqFocalId(members: Record<string, FamilyMember>): string | null {
  const list = Object.values(members || {});
  if (list.length === 0) return null;

  let bestId: string | null = null;
  let bestScore = -1;

  for (const m of list) {
    if (!m || typeof m !== 'object') continue;
    if (!isKhaliqName(m.firstName, m.id)) continue;

    let score = 100;
    if (m.id === 'm_abdalkhaleq') score += 50;

    // Collect up to 6 ascending paternal/parental ancestors
    const chain: FamilyMember[] = [];
    const seen = new Set<string>([m.id]);
    let cursor = getParentId(m, members);
    while (cursor && members[cursor] && !seen.has(cursor) && chain.length < 6) {
      seen.add(cursor);
      chain.push(members[cursor]);
      cursor = getParentId(members[cursor], members);
    }

    const p1 = chain[0]; // شیخ عبدالرحمن
    const p2 = chain[1]; // شیخ یوسف
    const p3 = chain[2]; // شیخ عبدالرحمن
    const p4 = chain[3]; // شیخ قطب الدین

    if (p1 && isRahmanName(p1.firstName, p1.id)) {
      score += 300;
      if (p2 && isYusufName(p2.firstName)) {
        score += 400;
        if (p3 && isRahmanName(p3.firstName, p3.id)) {
          score += 500;
          if (p4 && isQutbName(p4.firstName)) {
            score += 700;
          }
        }
      }
    } else {
      // Fallback: check if these ancestors appear anywhere in upward chain or bio
      if (chain.some((a) => isYusufName(a.firstName))) score += 120;
      if (chain.some((a) => isQutbName(a.firstName))) score += 160;
      const bioNorm = normalizeFaNameToken(m.bio);
      if (bioNorm.includes('عبدالرحمن') || bioNorm.includes('عبدالرحمان')) score += 60;
      if (bioNorm.includes('یوسف')) score += 80;
      if (bioNorm.includes('قطبالدین')) score += 100;
    }

    // Prefer branch with more descendants if tied
    const directKidsCount = list.filter((c) => c.fatherId === m.id).length;
    score += Math.min(40, directKidsCount * 4);

    if (score > bestScore) {
      bestScore = score;
      bestId = m.id;
    }
  }

  return bestId;
}

function parseBirthYearSortKey(birthDate?: string): number {
  if (!birthDate) return Number.MAX_SAFE_INTEGER;
  const normalized = birthDate
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  const match = normalized.match(/\d{3,4}/);
  return match ? parseInt(match[0], 10) : Number.MAX_SAFE_INTEGER;
}

interface ScrollMemberSelectorProps {
  members: Record<string, FamilyMember>;
  memberList: FamilyMember[];
  rootAncestorIds: Set<string>;
  selectedId: string;
  onSelect: (id: string) => void;
  getGenerationDepth: (id: string) => number;
  getMemberLabel: (m: FamilyMember) => string;
  getFatherLabel: (m: FamilyMember) => string;
  isHiddenFromSearch: (m: FamilyMember) => boolean;
  language: AppLanguage;
  isRtl: boolean;
  tr: (fa: string, ar: string, en: string) => string;
  fmt: (v: string | number) => string;
}

function ScrollMemberSelector({
  members,
  memberList,
  rootAncestorIds,
  selectedId,
  onSelect,
  getGenerationDepth,
  getMemberLabel,
  getFatherLabel,
  isHiddenFromSearch,
  language,
  isRtl,
  tr,
  fmt,
}: ScrollMemberSelectorProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<'all' | 'roots'>('all');
  const [highlightedIdx, setHighlightedIdx] = useState(0);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onOutside = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('touchstart', onOutside);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('touchstart', onOutside);
    };
  }, [isOpen]);

  const selectablePool = useMemo(() => {
    const loc = language === 'en' ? 'en-US' : language === 'ar' ? 'ar-SA' : 'fa-IR';
    return memberList
      .filter((m) => !isHiddenFromSearch(m))
      .filter((m) => (scope === 'roots' ? rootAncestorIds.has(m.id) : true))
      .sort((a, b) => {
        const genA = getGenerationDepth(a.id);
        const genB = getGenerationDepth(b.id);
        if (genA !== genB) return genA - genB;
        return getMemberLabel(a).localeCompare(getMemberLabel(b), loc);
      });
  }, [memberList, scope, rootAncestorIds, isHiddenFromSearch, getGenerationDepth, getMemberLabel, language]);

  const { results, totalMatches } = useMemo(() => {
    const q = query.trim();
    if (!q) {
      return {
        results: selectablePool.slice(0, 100),
        totalMatches: selectablePool.length,
      };
    }

    const matched = selectablePool
      .filter((m) => {
        if (matchesMemberLocalizedQuery(m, q, members)) return true;
        const label = getMemberLabel(m).toLowerCase();
        const father = getFatherLabel(m).toLowerCase();
        return label.includes(q.toLowerCase()) || father.includes(q.toLowerCase());
      })
      .map((m) => ({
        member: m,
        score: scoreMemberSearchMatch(m, q, members),
      }))
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return getGenerationDepth(a.member.id) - getGenerationDepth(b.member.id);
      });

    return {
      results: matched.slice(0, 100).map((item) => item.member),
      totalMatches: matched.length,
    };
  }, [selectablePool, query, members, getMemberLabel, getFatherLabel, getGenerationDepth]);

  useEffect(() => {
    setHighlightedIdx(0);
  }, [query, scope, isOpen]);

  useEffect(() => {
    if (!isOpen || !listRef.current) return;
    const active = listRef.current.querySelector<HTMLElement>(`[data-picker-idx="${highlightedIdx}"]`);
    if (active) active.scrollIntoView({ block: 'nearest' });
  }, [highlightedIdx, isOpen]);

  const selectedMember = selectedId ? members[selectedId] : undefined;
  const selectedLabel = selectedMember ? getMemberLabel(selectedMember) : tr('انتخاب عضو خاندان...', 'اختر فرداً من العائلة...', 'Select family member...');

  const handleChoose = (id: string) => {
    onSelect(id);
    setQuery('');
    setIsOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
        return;
      }
      setHighlightedIdx((prev) => (results.length > 0 ? Math.min(prev + 1, results.length - 1) : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIdx((prev) => Math.max(prev - 1, 0));
    } else if (e.key === 'Enter') {
      if (isOpen && results.length > 0) {
        e.preventDefault();
        const target = results[highlightedIdx] || results[0];
        if (target) handleChoose(target.id);
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setIsOpen(false);
    }
  };

  return (
    <div ref={containerRef} className="relative min-w-[220px] sm:min-w-[260px] max-w-sm">
      <button
        type="button"
        onClick={() => {
          const next = !isOpen;
          setIsOpen(next);
          if (next) setTimeout(() => inputRef.current?.focus(), 15);
        }}
        className={`w-full flex items-center justify-between gap-2 px-3 py-1.5 bg-[#FFFDF9] dark:bg-slate-800 border border-[#D4C3A3] dark:border-slate-600 hover:border-[#8D6133] dark:hover:border-amber-500 rounded-xl text-xs transition-colors cursor-pointer ${
          isRtl ? 'text-right' : 'text-left'
        }`}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
      >
        <div className="flex items-center gap-2 min-w-0">
          <UserCheck className="w-3.5 h-3.5 text-[#7C4F23] dark:text-amber-400 shrink-0" />
          <span className="font-black text-[#261A0F] dark:text-stone-100 truncate block">
            {selectedLabel}
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0 text-[#866D4B] dark:text-stone-400">
          {selectedMember && (
            <span className="text-[10.5px] font-bold tabular-nums whitespace-nowrap">
              {tr(`نسل ${fmt(getGenerationDepth(selectedMember.id))}`, `الجيل ${fmt(getGenerationDepth(selectedMember.id))}`, `Gen ${fmt(getGenerationDepth(selectedMember.id))}`)}
            </span>
          )}
          <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`} />
        </div>
      </button>

      {isOpen && (
        <div className="absolute left-0 right-0 top-full mt-1.5 z-50 bg-[#FFFDF9] dark:bg-slate-900 border border-[#C8B28E] dark:border-stone-700 rounded-xl shadow-2xl overflow-hidden">
          <div className="p-2.5 border-b border-[#E7DAC2] dark:border-stone-800 space-y-2 bg-[#F8F2E4]/70 dark:bg-slate-800/80">
            <div className="relative">
              <Search className={`w-3.5 h-3.5 text-[#866D4B] dark:text-stone-400 absolute ${isRtl ? 'right-2.5' : 'left-2.5'} top-1/2 -translate-y-1/2 pointer-events-none`} />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={tr('جستجوی نام فرد یا نام پدر...', 'ابحث عن الاسم أو اسم الأب...', 'Search member or father name...')}
                className={`w-full py-1.5 ${isRtl ? 'pr-8 pl-7' : 'pl-8 pr-7'} text-xs font-bold bg-white dark:bg-slate-950 border border-[#D4C3A3] dark:border-stone-700 focus:border-[#7C4F23] focus:outline-none rounded-lg text-[#261A0F] dark:text-stone-100 placeholder-[#9B8568]`}
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    inputRef.current?.focus();
                  }}
                  className={`absolute ${isRtl ? 'left-2' : 'right-2'} top-1/2 -translate-y-1/2 text-[#9B8568] hover:text-[#261A0F] dark:hover:text-white cursor-pointer`}
                  aria-label={tr('پاک کردن', 'مسح', 'Clear')}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 p-0.5 bg-[#EFE4D2] dark:bg-slate-950 rounded-lg">
                <button
                  type="button"
                  onClick={() => setScope('all')}
                  className={`px-2.5 py-1 text-[11px] font-bold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    scope === 'all'
                      ? 'bg-white dark:bg-slate-800 text-[#261A0F] dark:text-stone-100 shadow-2xs'
                      : 'text-[#7A6347] dark:text-stone-400 hover:text-[#261A0F]'
                  }`}
                >
                  {tr(`همه اعضا (${fmt(memberList.filter((m) => !isHiddenFromSearch(m)).length)})`, `الجميع (${fmt(memberList.filter((m) => !isHiddenFromSearch(m)).length)})`, `All (${fmt(memberList.filter((m) => !isHiddenFromSearch(m)).length)})`)}
                </button>
                <button
                  type="button"
                  onClick={() => setScope('roots')}
                  className={`px-2.5 py-1 text-[11px] font-bold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    scope === 'roots'
                      ? 'bg-white dark:bg-slate-800 text-[#261A0F] dark:text-stone-100 shadow-2xs'
                      : 'text-[#7A6347] dark:text-stone-400 hover:text-[#261A0F]'
                  }`}
                >
                  {tr(`ریشه‌ها (${fmt(rootAncestorIds.size)})`, `الأصول (${fmt(rootAncestorIds.size)})`, `Roots (${fmt(rootAncestorIds.size)})`)}
                </button>
              </div>
              <span className="text-[10.5px] font-bold text-[#866D4B] dark:text-stone-400 tabular-nums whitespace-nowrap">
                {fmt(totalMatches)} {tr('نفر', 'فرد', 'found')}
              </span>
            </div>
          </div>

          <div ref={listRef} role="listbox" className="max-h-72 overflow-y-auto divide-y divide-[#EFE4D2] dark:divide-stone-800">
            {results.length === 0 ? (
              <div className="p-5 text-center text-xs font-bold text-[#866D4B] dark:text-stone-400">
                {tr('شخصی با این مشخصات در شجره یافت نشد.', 'لم يتم العثور على شخص بهذه الاسم.', 'No matching family member found.')}
              </div>
            ) : (
              results.map((m, idx) => {
                const isSelected = m.id === selectedId;
                const isHighlighted = idx === highlightedIdx;
                const label = getMemberLabel(m);
                const fatherLabel = getFatherLabel(m);
                const gen = getGenerationDepth(m.id);

                return (
                  <button
                    key={m.id}
                    data-picker-idx={idx}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setHighlightedIdx(idx)}
                    onClick={() => handleChoose(m.id)}
                    className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer ${
                      isRtl ? 'text-right' : 'text-left'
                    } ${
                      isSelected
                        ? 'bg-[#EFE1C6] dark:bg-amber-950/50'
                        : isHighlighted
                        ? 'bg-[#F8F1E3] dark:bg-slate-800'
                        : 'hover:bg-[#FAF5EB] dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-black text-[#261A0F] dark:text-stone-100 truncate">
                        {label}
                      </div>
                      <div className="text-[10.5px] text-[#7A6347] dark:text-stone-400 truncate mt-0.5">
                        {fatherLabel || tr('جد اعلا و سرسلسله', 'الجد الأعلى وأصل النسب', 'Root Ancestor')}
                        {m.birthPlace ? ` · ${getLocalizedText(m.birthPlace, language)}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[10.5px] font-bold text-[#866D4B] dark:text-stone-400 tabular-nums whitespace-nowrap">
                        {tr(`نسل ${fmt(gen)}`, `الجيل ${fmt(gen)}`, `Gen ${fmt(gen)}`)}
                      </span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-[#7C4F23] dark:text-amber-400 shrink-0" />}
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

export default function LineageScrollView({
  members,
  onSelectMember,
}: LineageScrollViewProps) {
  const { language, dir, isRtl, tr } = useLanguage();
  const fmt = (v: string | number) => formatLocalizedDigits(v, language);
  const privacyUnlocked = useGenderPrivacyUnlocked();

  const [zoomLevel, setZoomLevel] = useState<number>(100);
  const [highlightQuery, setHighlightQuery] = useState<string>('');
  const [selectedMemberId, setSelectedMemberId] = useState<string>('');
  const [viewMode, setViewMode] = useState<'hybrid' | 'tree' | 'ledger'>('hybrid');
  const [expandedNodeIds, setExpandedNodeIds] = useState<Set<string>>(new Set());
  const [copiedNasab, setCopiedNasab] = useState<boolean>(false);

  const memberList = useMemo(() => Object.values(members || {}), [members]);

  // Precompute children map sorted chronologically
  const childrenMap = useMemo(() => {
    const map = new Map<string, FamilyMember[]>();
    for (const m of memberList) {
      if (m.fatherId && members[m.fatherId]) {
        const list = map.get(m.fatherId) || [];
        list.push(m);
        map.set(m.fatherId, list);
      } else if (m.motherId && members[m.motherId]) {
        const list = map.get(m.motherId) || [];
        list.push(m);
        map.set(m.motherId, list);
      }
    }
    for (const [parentId, list] of map.entries()) {
      list.sort((a, b) => {
        const yA = parseBirthYearSortKey(a.birthDate);
        const yB = parseBirthYearSortKey(b.birthDate);
        if (yA !== yB) return yA - yB;
        return (a.firstName || '').localeCompare(b.firstName || '', 'fa-IR');
      });
      map.set(parentId, list);
    }
    return map;
  }, [memberList, members]);

  // Root ancestors
  const rootAncestors = useMemo(() => {
    const roots = memberList.filter((m) => (!m.fatherId || !members[m.fatherId]) || m.isRoot || m.isFocalRoot);
    return roots.sort((a, b) => {
      if (a.isFocalRoot && !b.isFocalRoot) return -1;
      if (!a.isFocalRoot && b.isFocalRoot) return 1;
      if (a.isRoot && !b.isRoot) return -1;
      if (!a.isRoot && b.isRoot) return 1;
      const dA = (childrenMap.get(a.id) || []).length;
      const dB = (childrenMap.get(b.id) || []).length;
      return dB - dA;
    });
  }, [memberList, members, childrenMap]);

  const rootAncestorIds = useMemo(() => new Set(rootAncestors.map((r) => r.id)), [rootAncestors]);
  const primaryRootId = rootAncestors[0]?.id || memberList[0]?.id || '';

  // Resolve Default Scroll Focal Member: شیخ عبدالخالق بن شیخ عبدالرحمن بن شیخ یوسف بن شیخ عبدالرحمن بن شیخ قطب الدین
  const defaultScrollFocalId = useMemo(() => {
    return findTargetAbdalkhaleqFocalId(members) || primaryRootId;
  }, [members, primaryRootId]);

  const focusedMember = useMemo(() => {
    if (selectedMemberId && members[selectedMemberId]) return members[selectedMemberId];
    if (defaultScrollFocalId && members[defaultScrollFocalId]) return members[defaultScrollFocalId];
    return rootAncestors[0] || memberList[0] || null;
  }, [selectedMemberId, members, defaultScrollFocalId, rootAncestors, memberList]);

  const isProtectedMember = (m?: FamilyMember | null): boolean => {
    return isFemaleMemberLocked(m, members, privacyUnlocked);
  };

  const isHiddenFromSearch = (m: FamilyMember): boolean => isProtectedMember(m);

  const getDisplayName = (m?: FamilyMember | null): string => {
    if (!m) return '';
    if (isProtectedMember(m)) {
      return getDisplayMemberName(m, members, privacyUnlocked, language, 'lady');
    }
    const baseName = getLocalizedMemberFullName(m, language);
    return applyHonorificPrefixToName(baseName, m, language);
  };

  const getFirstNameDisplay = (m?: FamilyMember | null): string => {
    if (!m) return '';
    if (isProtectedMember(m)) {
      return getMaskedRelativeLabel(m.gender === 'female' ? 'lady' : 'mother', language, true);
    }
    const { firstName } = getLocalizedMemberFirstLast(m, language);
    return applyHonorificPrefixToName(firstName || m.firstName || '', m, language);
  };

  const getFatherSubLabel = (m: FamilyMember): string => {
    const father = m.fatherId && members[m.fatherId] ? members[m.fatherId] : null;
    const mother = m.motherId && members[m.motherId] ? members[m.motherId] : null;
    if (father) return `${tr('فرزند', 'نجل/بنت', 'Child of')} ${getDisplayName(father)}`;
    if (mother) return `${tr('فرزند', 'نجل/بنت', 'Child of')} ${getFirstNameDisplay(mother)}`;
    return '';
  };

  const getDirectChildren = (parent: FamilyMember): FamilyMember[] => {
    if (parent.gender === 'female') {
      return memberList
        .filter((c) => c.motherId === parent.id || c.fatherId === parent.id)
        .sort((a, b) => {
          const yA = parseBirthYearSortKey(a.birthDate);
          const yB = parseBirthYearSortKey(b.birthDate);
          if (yA !== yB) return yA - yB;
          return (a.firstName || '').localeCompare(b.firstName || '', 'fa-IR');
        });
    }
    return childrenMap.get(parent.id) || [];
  };

  const computeNodeMeta = (memberId: string): MemberNodeComputed => {
    const chainReversed: FamilyMember[] = [];
    const seen = new Set<string>();
    let cursorId: string | null = memberId;
    while (cursorId && members[cursorId] && !seen.has(cursorId) && chainReversed.length < 40) {
      seen.add(cursorId);
      const cur = members[cursorId];
      chainReversed.push(cur);
      cursorId = getParentId(cur, members);
    }
    const ancestorsFromRoot = chainReversed.reverse();

    const descSeen = new Set<string>([memberId]);
    const countSubtree = (id: string, isFocusRoot = false): number => {
      const node = members[id];
      const kids = isFocusRoot && node ? getDirectChildren(node) : (childrenMap.get(id) || []);
      let total = 0;
      for (const kid of kids) {
        if (descSeen.has(kid.id)) continue;
        descSeen.add(kid.id);
        total += 1 + countSubtree(kid.id, false);
      }
      return total;
    };

    const focusNode = members[memberId];
    const directChildrenCount = focusNode ? getDirectChildren(focusNode).length : 0;
    const totalDescendantsCount = countSubtree(memberId, true);

    return {
      generationDepth: ancestorsFromRoot.length,
      ancestorsFromRoot,
      directChildrenCount,
      totalDescendantsCount,
    };
  };

  const generationDepthMap = useMemo(() => {
    const cache = new Map<string, number>();
    const calc = (id: string, stack = new Set<string>()): number => {
      if (cache.has(id)) return cache.get(id)!;
      if (stack.has(id)) return 1;
      const m = members[id];
      if (!m) return 1;
      const pId = getParentId(m, members);
      if (!pId) {
        cache.set(id, 1);
        return 1;
      }
      stack.add(id);
      const depth = 1 + calc(pId, stack);
      cache.set(id, depth);
      return depth;
    };
    for (const m of memberList) calc(m.id);
    return cache;
  }, [memberList, members]);

  const getGenerationDepth = (id: string): number => generationDepthMap.get(id) || 1;

  const focusedMeta = useMemo(() => {
    if (!focusedMember) return null;
    return computeNodeMeta(focusedMember.id);
  }, [focusedMember, members, childrenMap, memberList]);

  // Expand top 3-4 generations by default in Hybrid view (up to ~140 nodes) so viewers see many people at once
  useEffect(() => {
    if (!focusedMember) return;
    const expanded = new Set<string>([focusedMember.id]);
    const queue: Array<{ id: string; depth: number; isFocusRoot: boolean }> = [
      { id: focusedMember.id, depth: 0, isFocusRoot: true },
    ];
    const seen = new Set<string>([focusedMember.id]);
    let visitedCount = 0;

    while (queue.length > 0 && visitedCount < 220) {
      const current = queue.shift()!;
      if (current.depth >= 4) continue;
      const node = members[current.id];
      const kids = current.isFocusRoot && node ? getDirectChildren(node) : (childrenMap.get(current.id) || []);
      if (kids.length > 0) {
        expanded.add(current.id);
      }
      for (const kid of kids) {
        if (seen.has(kid.id)) continue;
        seen.add(kid.id);
        visitedCount += 1;
        queue.push({ id: kid.id, depth: current.depth + 1, isFocusRoot: false });
      }
    }
    setExpandedNodeIds(expanded);
  }, [focusedMember?.id, childrenMap]);

  const matchesHighlight = (m: FamilyMember): boolean => {
    const q = highlightQuery.trim();
    if (!q || isProtectedMember(m)) return false;
    const label = getDisplayName(m).toLowerCase();
    const father = getFatherSubLabel(m).toLowerCase();
    return (
      label.includes(q.toLowerCase()) ||
      father.includes(q.toLowerCase()) ||
      matchesMemberLocalizedQuery(m, q, members)
    );
  };

  const autoExpandedForSearch = useMemo(() => {
    const q = highlightQuery.trim();
    if (!q || !focusedMember) return new Set<string>();
    const toExpand = new Set<string>();
    const dfs = (nodeId: string, visited: Set<string>, isFocusRoot = false): boolean => {
      const node = members[nodeId];
      const kids = isFocusRoot && node ? getDirectChildren(node) : (childrenMap.get(nodeId) || []);
      let childMatched = false;
      for (const k of kids) {
        if (visited.has(k.id)) continue;
        const nextVisited = new Set(visited);
        nextVisited.add(k.id);
        const selfHit = matchesHighlight(k);
        const subHit = dfs(k.id, nextVisited, false);
        if (selfHit || subHit) {
          childMatched = true;
          toExpand.add(nodeId);
        }
      }
      return childMatched;
    };
    dfs(focusedMember.id, new Set([focusedMember.id]), true);
    return toExpand;
  }, [highlightQuery, focusedMember, childrenMap, memberList]);

  const isNodeExpanded = (id: string): boolean => expandedNodeIds.has(id) || autoExpandedForSearch.has(id);

  const toggleNodeExpand = (id: string) => {
    setExpandedNodeIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const expandAllInSubtree = () => {
    if (!focusedMember) return;
    const all = new Set<string>();
    const walk = (id: string, seen: Set<string>, isFocusRoot = false) => {
      all.add(id);
      const node = members[id];
      const kids = isFocusRoot && node ? getDirectChildren(node) : (childrenMap.get(id) || []);
      for (const k of kids) {
        if (!seen.has(k.id)) {
          const nextSeen = new Set(seen);
          nextSeen.add(k.id);
          walk(k.id, nextSeen, false);
        }
      }
    };
    walk(focusedMember.id, new Set([focusedMember.id]), true);
    setExpandedNodeIds(all);
  };

  const collapseToFirstGen = () => {
    if (!focusedMember) return;
    setExpandedNodeIds(new Set([focusedMember.id]));
  };

  // Build formal written Nasab string
  const writtenNasabText = useMemo(() => {
    if (!focusedMeta || focusedMeta.ancestorsFromRoot.length === 0) return '';
    const descOrder = [...focusedMeta.ancestorsFromRoot].reverse();
    if (descOrder.length === 1) return getDisplayName(descOrder[0]);
    const parts: string[] = [];
    for (let i = 0; i < descOrder.length; i++) {
      const person = descOrder[i];
      const nameStr = i === descOrder.length - 1 ? getDisplayName(person) : getFirstNameDisplay(person);
      if (i === 0) {
        parts.push(nameStr);
      } else {
        const prev = descOrder[i - 1];
        const connector =
          language === 'en'
            ? prev.gender === 'female'
              ? 'daughter of'
              : 'son of'
            : prev.gender === 'female'
            ? 'بنت'
            : 'بن';
        parts.push(`${connector} ${nameStr}`);
      }
    }
    return parts.join(' ');
  }, [focusedMeta, language, privacyUnlocked]);

  const handleCopyNasab = () => {
    if (!writtenNasabText || typeof navigator === 'undefined' || !navigator.clipboard) return;
    navigator.clipboard.writeText(writtenNasabText).then(() => {
      setCopiedNasab(true);
      setTimeout(() => setCopiedNasab(false), 1800);
    }).catch(() => {});
  };

  // Generational Ledger groups
  const ledgerGenerations = useMemo(() => {
    if (!focusedMember) return [];
    const groups: Array<{ depthOffset: number; absoluteGen: number; items: Array<{ member: FamilyMember; parent: FamilyMember | null }> }> = [];
    const baseGen = getGenerationDepth(focusedMember.id);
    const seen = new Set<string>([focusedMember.id]);
    let frontier: Array<{ member: FamilyMember; parent: FamilyMember | null }> = getDirectChildren(focusedMember).map((c) => ({
      member: c,
      parent: focusedMember,
    }));

    let offset = 1;
    while (frontier.length > 0 && offset <= 25) {
      const levelItems: Array<{ member: FamilyMember; parent: FamilyMember | null }> = [];
      const nextFrontier: Array<{ member: FamilyMember; parent: FamilyMember | null }> = [];
      for (const item of frontier) {
        if (seen.has(item.member.id)) continue;
        seen.add(item.member.id);
        levelItems.push(item);
        const grandKids = childrenMap.get(item.member.id) || [];
        for (const gk of grandKids) {
          if (!seen.has(gk.id)) nextFrontier.push({ member: gk, parent: item.member });
        }
      }
      if (levelItems.length > 0) {
        groups.push({
          depthOffset: offset,
          absoluteGen: baseGen + offset,
          items: levelItems,
        });
      }
      frontier = nextFrontier;
      offset += 1;
    }
    return groups;
  }, [focusedMember, childrenMap, generationDepthMap, memberList]);

  const getSubtreeSize = (id: string, seen = new Set<string>()): number => {
    if (seen.has(id)) return 0;
    const next = new Set(seen);
    next.add(id);
    const kids = childrenMap.get(id) || [];
    let count = 0;
    for (const k of kids) {
      if (!next.has(k.id)) count += 1 + getSubtreeSize(k.id, next);
    }
    return count;
  };

  // Compact Vertical Pedigree Subtree Renderer (names-only tight boxes for maximum visibility)
  const renderVerticalPedigreeList = (
    member: FamilyMember,
    depthFromFocus: number,
    visited: Set<string>,
    isLastSibling: boolean
  ): React.ReactNode => {
    const nextVisited = new Set(visited);
    nextVisited.add(member.id);

    const children = (childrenMap.get(member.id) || []).filter((c) => !nextVisited.has(c.id));
    const expanded = isNodeExpanded(member.id);
    const hasChildren = children.length > 0;
    const subtreeCount = hasChildren ? getSubtreeSize(member.id) : 0;
    const absGen = getGenerationDepth(member.id);
    const displayName = getDisplayName(member);
    const isHit = matchesHighlight(member);
    const isFemale = member.gender === 'female';

    return (
      <div key={member.id} className="relative">
        <div className={`relative ${isRtl ? 'pr-3' : 'pl-3'} pb-1`}>
          {/* Vertical Spine */}
          <div
            className={`absolute top-0 ${isRtl ? 'right-1' : 'left-1'} w-px bg-[#B49468] dark:bg-stone-600 ${
              isLastSibling ? 'h-3' : 'bottom-0'
            }`}
          />
          {/* Horizontal Elbow */}
          <div
            className={`absolute top-3 ${isRtl ? 'right-1 w-2' : 'left-1 w-2'} h-px bg-[#B49468] dark:bg-stone-600`}
          />

          {/* Compact Name Box */}
          <div
            onClick={() => setSelectedMemberId(member.id)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setSelectedMemberId(member.id);
              }
            }}
            className={`group rounded-md border px-2 py-1 transition-all duration-150 cursor-pointer select-none ${
              isRtl ? 'text-right' : 'text-left'
            } ${
              isHit
                ? 'bg-amber-100/95 dark:bg-amber-950/75 border-amber-600 ring-2 ring-amber-400/50'
                : isFemale
                ? 'bg-[#FFF9F6] dark:bg-slate-800/90 hover:bg-[#FCEEE6] dark:hover:bg-slate-800 border-[#DFC0AD] dark:border-stone-700 hover:border-[#B67C5C]'
                : 'bg-[#FFFDF9] dark:bg-slate-800/90 hover:bg-[#F7EFE0] dark:hover:bg-slate-800 border-[#D8C7A8] dark:border-stone-700 hover:border-[#8D6133]'
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <div className="min-w-0 flex-1 flex items-baseline gap-1">
                <span className="text-[9.5px] font-bold text-[#8A5D2A] dark:text-amber-400/90 tabular-nums shrink-0">
                  {tr(`ن${fmt(absGen)}`, `ج${fmt(absGen)}`, `G${fmt(absGen)}`)}
                </span>
                <span className="text-[11.5px] font-black text-[#231A12] dark:text-stone-100 leading-tight truncate">
                  {displayName}
                </span>
              </div>

              <div className="flex items-center gap-0.5 shrink-0">
                {hasChildren && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleNodeExpand(member.id);
                    }}
                    className="px-1 py-0.5 rounded bg-[#F1E5CF] hover:bg-[#E4D1AE] dark:bg-slate-900 dark:hover:bg-slate-700 text-[#6E4925] dark:text-amber-300 text-[9.5px] font-bold flex items-center gap-0.5 cursor-pointer tabular-nums"
                    title={expanded ? tr('بستن زیرشاخه', 'طي الفرع', 'Collapse') : tr('نمایش فرزندان', 'عرض الأبناء', 'Expand')}
                  >
                    {expanded ? <ChevronUp className="w-2.5 h-2.5" /> : <ChevronDown className="w-2.5 h-2.5" />}
                    <span>{fmt(expanded ? children.length : subtreeCount)}</span>
                  </button>
                )}
                {onSelectMember && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectMember(member.id);
                    }}
                    className="p-0.5 text-[#866D4B] opacity-55 group-hover:opacity-100 hover:text-[#261A0F] dark:text-stone-400 dark:hover:text-white cursor-pointer"
                    title={tr('پرونده فرد', 'ملف الفرد', 'Profile')}
                  >
                    <ExternalLink className="w-2.5 h-2.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {hasChildren && expanded && (
            <div className="mt-1">
              {children.map((c, idx) =>
                renderVerticalPedigreeList(c, depthFromFocus + 1, nextVisited, idx === children.length - 1)
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  // Pure Horizontal Tree Node Renderer (Compact Name Boxes Only)
  const renderHorizontalBranch = (
    member: FamilyMember,
    depthFromFocus: number,
    visited: Set<string>
  ): React.ReactNode => {
    const nextVisited = new Set(visited);
    nextVisited.add(member.id);

    const children = (childrenMap.get(member.id) || []).filter((c) => !nextVisited.has(c.id));
    const expanded = isNodeExpanded(member.id);
    const hasChildren = children.length > 0;
    const subtreeCount = hasChildren ? getSubtreeSize(member.id) : 0;

    const absGen = getGenerationDepth(member.id);
    const displayName = getDisplayName(member);
    const isHit = matchesHighlight(member);
    const isFemale = member.gender === 'female';

    return (
      <div key={member.id} className="inline-flex flex-col items-center shrink-0">
        <div
          onClick={() => setSelectedMemberId(member.id)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setSelectedMemberId(member.id);
            }
          }}
          className={`group relative w-28 sm:w-32 px-2 py-1 rounded-lg border transition-all duration-150 cursor-pointer text-center select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7C4F23] ${
            isHit
              ? 'bg-amber-100/95 dark:bg-amber-950/70 border-amber-600 dark:border-amber-400 ring-2 ring-amber-400/50 shadow-sm'
              : isFemale
              ? 'bg-[#FFF9F6] dark:bg-slate-800/95 hover:bg-[#FDF1EA] dark:hover:bg-slate-800 border-[#DEC0AE] dark:border-stone-700 hover:border-[#B67C5C]'
              : 'bg-[#FFFDF9] dark:bg-slate-800/95 hover:bg-[#F9F2E4] dark:hover:bg-slate-800 border-[#D5C3A5] dark:border-stone-700 hover:border-[#8D6133]'
          }`}
        >
          <div className="flex items-center justify-between gap-1 text-[9.5px] font-bold text-[#866D4B] dark:text-stone-400">
            <span className="tabular-nums">
              {tr(`ن${fmt(absGen)}`, `ج${fmt(absGen)}`, `G${fmt(absGen)}`)}
            </span>
            {onSelectMember && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectMember(member.id);
                }}
                title={tr('پرونده فرد', 'ملف الفرد', 'Profile')}
                className="p-0.5 text-[#866D4B] opacity-55 group-hover:opacity-100 hover:text-[#261A0F] dark:text-stone-400 dark:hover:text-white cursor-pointer"
              >
                <ExternalLink className="w-2.5 h-2.5" />
              </button>
            )}
          </div>

          <h5 className="text-[11px] font-black text-[#261A0F] dark:text-stone-100 leading-tight truncate">
            {displayName}
          </h5>

          {hasChildren && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleNodeExpand(member.id);
              }}
              className="mt-1 w-full py-0.5 px-1 rounded bg-[#F4EAD6]/80 hover:bg-[#EAD8B7] dark:bg-slate-900/80 dark:hover:bg-slate-900 text-[9.5px] font-bold text-[#6E4925] dark:text-amber-300 flex items-center justify-center gap-0.5 transition-colors cursor-pointer whitespace-nowrap tabular-nums"
            >
              {expanded ? <ChevronUp className="w-2.5 h-2.5 shrink-0" /> : <ChevronDown className="w-2.5 h-2.5 shrink-0" />}
              <span>{fmt(expanded ? children.length : subtreeCount)}</span>
            </button>
          )}
        </div>

        {hasChildren && expanded && (
          <div className="flex flex-col items-center">
            <div className="w-px h-3 bg-[#B49468] dark:bg-stone-600" />
            <div className="inline-flex flex-nowrap items-start justify-center">
              {children.map((child, idx) => {
                const isFirst = idx === 0;
                const isLast = idx === children.length - 1;
                const onlyOne = children.length === 1;
                let crossbarClass = '';
                if (!onlyOne) {
                  if (isRtl) {
                    crossbarClass = isFirst ? 'left-0 right-1/2' : isLast ? 'left-1/2 right-0' : 'left-0 right-0';
                  } else {
                    crossbarClass = isFirst ? 'left-1/2 right-0' : isLast ? 'left-0 right-1/2' : 'left-0 right-0';
                  }
                }
                return (
                  <div
                    key={child.id}
                    className="relative flex flex-col items-center px-0.5 sm:px-1 pt-3 shrink-0"
                  >
                    {!onlyOne && <div className={`absolute top-0 h-px bg-[#B49468] dark:bg-stone-600 ${crossbarClass}`} />}
                    <div className="absolute top-0 left-1/2 -translate-x-1/2 w-px h-3 bg-[#B49468] dark:bg-stone-600" />
                    {renderHorizontalBranch(child, depthFromFocus + 1, nextVisited)}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  };

  if (!focusedMember || !focusedMeta) {
    return (
      <div className="flex-1 flex items-center justify-center p-10 bg-[#FBF8F1] dark:bg-slate-900 text-[#866D4B] dark:text-stone-400 font-bold text-sm">
        {tr('هنوز عضوی در شجره‌نامه ثبت نشده است.', 'لا يوجد أعضاء مسجلون في الشجرة بعد.', 'No family members recorded yet.')}
      </div>
    );
  }

  const ancestorsAbove = focusedMeta.ancestorsFromRoot.slice(0, -1);
  const directChildrenOfFocused = getDirectChildren(focusedMember);
  const focusedFather = focusedMember.fatherId && members[focusedMember.fatherId] ? members[focusedMember.fatherId] : null;
  const focusedMother = focusedMember.motherId && members[focusedMember.motherId] ? members[focusedMember.motherId] : null;
  const focusedParent = focusedFather || focusedMother;

  return (
    <div className="flex-1 flex flex-col h-full bg-[#EFE5D5] dark:bg-slate-950 overflow-hidden rounded-2xl border border-[#D8C7A8] dark:border-stone-800 print:border-none print:rounded-none print:bg-white" id="lineage-scroll-root" dir={dir}>
      {/* Top Archival Toolbar */}
      <div id="lineage-scroll-toolbar" className="print-hide bg-[#FBF8F1] dark:bg-slate-900 border-b border-[#D8C7A8] dark:border-stone-800 px-3 sm:px-4 py-2.5 shrink-0 shadow-2xs space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Header Wordmark */}
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#7C4F23]/10 dark:bg-amber-500/15 text-[#7C4F23] dark:text-amber-400 flex items-center justify-center shrink-0">
              <Scroll className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-black text-[#261A0F] dark:text-stone-100 font-display truncate">
                {tr('طومار کهن سلسله‌نسب خاندان صدیقی', 'سجل النسب التاريخي لعائلة الصديقي', 'Historic Seddiqi Family Lineage Scroll')}
              </h3>
              <p className="text-[10.5px] text-[#7A6347] dark:text-stone-400 truncate">
                {tr('نمای گسترده سلسله‌نسب تمامی اعضای خاندان با قابلیت انتخاب هر فرد', 'عرض موسع لسلسلة نسب جميع أفراد العائلة مع إمكانية اختيار أي فرد', 'Expanded family pedigree scroll with full member selection')}
              </p>
            </div>
          </div>

          {/* Right Utility Controls */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {/* 3 View Modes */}
            <div className="flex items-center gap-0.5 p-1 bg-[#EFE4D2] dark:bg-slate-800 rounded-xl border border-[#DECFA9] dark:border-stone-700">
              <button
                type="button"
                onClick={() => setViewMode('hybrid')}
                className={`flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === 'hybrid'
                    ? 'bg-[#FFFDF9] dark:bg-slate-900 text-[#261A0F] dark:text-stone-100 shadow-2xs'
                    : 'text-[#7A6347] dark:text-stone-400 hover:text-[#261A0F]'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>{tr('نمای جامع (تعداد بالا)', 'عرض شامل', 'Expanded Grid')}</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('tree')}
                className={`flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === 'tree'
                    ? 'bg-[#FFFDF9] dark:bg-slate-900 text-[#261A0F] dark:text-stone-100 shadow-2xs'
                    : 'text-[#7A6347] dark:text-stone-400 hover:text-[#261A0F]'
                }`}
              >
                <GitBranch className="w-3.5 h-3.5" />
                <span>{tr('درخت افقی', 'شجرة أفقية', 'Horizontal Tree')}</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('ledger')}
                className={`flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === 'ledger'
                    ? 'bg-[#FFFDF9] dark:bg-slate-900 text-[#261A0F] dark:text-stone-100 shadow-2xs'
                    : 'text-[#7A6347] dark:text-stone-400 hover:text-[#261A0F]'
                }`}
              >
                <ListTree className="w-3.5 h-3.5" />
                <span>{tr('طومار نسل‌ها', 'سجل الأجيال', 'Ledger')}</span>
              </button>
            </div>

            {/* Zoom */}
            <div className="flex items-center gap-0.5 bg-[#FFFDF9] dark:bg-slate-800 p-1 rounded-xl border border-[#D4C3A3] dark:border-stone-700">
              <button
                type="button"
                onClick={() => setZoomLevel((z) => Math.max(60, z - 10))}
                className="p-1 text-[#7A6347] dark:text-stone-300 hover:text-[#261A0F] dark:hover:text-white cursor-pointer"
                title={tr('کوچک‌نمایی', 'تصغير', 'Zoom Out')}
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="text-[10.5px] font-black text-[#7A6347] dark:text-stone-300 w-8 text-center tabular-nums">
                {fmt(zoomLevel)}%
              </span>
              <button
                type="button"
                onClick={() => setZoomLevel((z) => Math.min(150, z + 10))}
                className="p-1 text-[#7A6347] dark:text-stone-300 hover:text-[#261A0F] dark:hover:text-white cursor-pointer"
                title={tr('بزرگ‌نمایی', 'تكبير', 'Zoom In')}
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() =>
                triggerScopedPrint(
                  'lineage-scroll',
                  { size: viewMode === 'tree' ? 'A4 landscape' : 'A4 portrait', margin: '10mm' },
                  180
                )
              }
              className="px-2.5 py-1.5 bg-[#7C4F23] hover:bg-[#643E1A] text-white rounded-xl text-[11px] font-bold flex items-center gap-1 cursor-pointer shadow-xs whitespace-nowrap shrink-0 transition-colors"
              id="btn-print-lineage-scroll"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{tr('چاپ', 'طباعة', 'Print')}</span>
            </button>
          </div>
        </div>

        {/* Second Row: Member Picker + Quick Return + Search + Expand/Collapse */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#ECE0CB] dark:border-stone-800">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[11px] font-bold text-[#7A6347] dark:text-stone-400 whitespace-nowrap">
              {tr('شخص کانونی:', 'المحور:', 'Focus:')}
            </span>
            <ScrollMemberSelector
              members={members}
              memberList={memberList}
              rootAncestorIds={rootAncestorIds}
              selectedId={focusedMember.id}
              onSelect={(id) => setSelectedMemberId(id)}
              getGenerationDepth={getGenerationDepth}
              getMemberLabel={getDisplayName}
              getFatherLabel={getFatherSubLabel}
              isHiddenFromSearch={isHiddenFromSearch}
              language={language}
              isRtl={isRtl}
              tr={tr}
              fmt={fmt}
            />

            {defaultScrollFocalId && focusedMember.id !== defaultScrollFocalId && (
              <button
                type="button"
                onClick={() => setSelectedMemberId(defaultScrollFocalId)}
                className="px-2.5 py-1.5 bg-[#F4E7CF] hover:bg-[#EAD4AE] dark:bg-amber-950/50 dark:hover:bg-amber-950/80 border border-[#D4B88A] dark:border-amber-700/70 text-[#5C3A18] dark:text-amber-200 rounded-xl text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3 h-3" />
                <span>{tr('کانون اصلی (شیخ عبدالخالق)', 'المحور الرئيسي (الشيخ عبدالخالق)', 'Sheikh Abdalkhaleq')}</span>
              </button>
            )}

            {primaryRootId && focusedMember.id !== primaryRootId && (
              <button
                type="button"
                onClick={() => setSelectedMemberId(primaryRootId)}
                className="px-2.5 py-1.5 bg-[#EFE4D2] hover:bg-[#E4D3B6] dark:bg-slate-800 dark:hover:bg-slate-700 text-[#4B341C] dark:text-stone-200 rounded-xl text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>{tr('جد اعلا', 'الجد الأعلى', 'Top Root')}</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <div className="relative">
              <Search className={`w-3.5 h-3.5 absolute ${isRtl ? 'right-2.5' : 'left-2.5'} top-1/2 -translate-y-1/2 text-[#866D4B] dark:text-stone-400 pointer-events-none`} />
              <input
                type="text"
                value={highlightQuery}
                onChange={(e) => setHighlightQuery(e.target.value)}
                placeholder={tr('یافتن در شاخه...', 'بحث في الفرع...', 'Find in branch...')}
                className={`text-xs font-bold ${isRtl ? 'pr-8 pl-7' : 'pl-8 pr-7'} py-1.5 bg-[#FFFDF9] dark:bg-slate-800 border border-[#D4C3A3] dark:border-stone-700 focus:border-[#7C4F23] focus:outline-none rounded-xl text-[#261A0F] dark:text-stone-100 w-40 sm:w-48`}
              />
              {highlightQuery && (
                <button
                  type="button"
                  onClick={() => setHighlightQuery('')}
                  className={`absolute ${isRtl ? 'left-2' : 'right-2'} top-1/2 -translate-y-1/2 text-[#866D4B] hover:text-[#261A0F] dark:hover:text-white cursor-pointer`}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {viewMode !== 'ledger' && directChildrenOfFocused.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={expandAllInSubtree}
                  className="px-2.5 py-1.5 bg-[#FFFDF9] hover:bg-[#F5EBD8] dark:bg-slate-800 dark:hover:bg-slate-700 border border-[#D4C3A3] dark:border-stone-700 text-[#4B341C] dark:text-stone-200 rounded-xl text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <ChevronsDown className="w-3.5 h-3.5" />
                  <span>{tr('گشودن همه', 'فتح الكل', 'Expand All')}</span>
                </button>
                <button
                  type="button"
                  onClick={collapseToFirstGen}
                  className="px-2.5 py-1.5 bg-[#FFFDF9] hover:bg-[#F5EBD8] dark:bg-slate-800 dark:hover:bg-slate-700 border border-[#D4C3A3] dark:border-stone-700 text-[#4B341C] dark:text-stone-200 rounded-xl text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <ChevronsUp className="w-3.5 h-3.5" />
                  <span>{tr('بستن', 'طي', 'Collapse')}</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Main Parchment Scroll Canvas */}
      <div id="lineage-scroll-scrollbox" className="flex-1 overflow-auto p-2.5 sm:p-5 bg-parchment-pattern">
        <div
          id="lineage-scroll-print-area"
          className="mx-auto w-full max-w-[1400px] relative print-area"
          style={{ zoom: zoomLevel / 100 }}
        >
          {/* Top Wooden Roller */}
          <div className="h-5 sm:h-6 bg-gradient-to-r from-[#4E3016] via-[#87582B] to-[#4E3016] rounded-full shadow-md border border-[#38210E] flex items-center justify-between px-4 text-amber-200/95 text-[10px] font-bold">
            <span className="w-2 h-2 rounded-full bg-amber-300/90" />
            <span>{tr('سرطومار کهن تبارنامه مشایخ و خاندان صدیقی', 'سجل النسب التاريخي لمشايخ وعائلة الصديقي', 'Historic Lineage Scroll of the Seddiqi Elders')}</span>
            <span className="w-2 h-2 rounded-full bg-amber-300/90" />
          </div>

          {/* Parchment Body */}
          <div className="bg-[#FBF8F1] dark:bg-slate-900 border-x-4 border-[#C8AF86] dark:border-stone-700 px-3 py-5 sm:px-7 sm:py-7 shadow-2xl space-y-5">
            {/* Compact Editorial Masthead */}
            <header className="text-center border-b border-[#DED0B6] dark:border-stone-700 pb-4 space-y-1.5">
              <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
                <span className="text-base sm:text-lg font-traditional text-[#7C4F23] dark:text-amber-400/90 font-bold">
                  بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ
                </span>
                <span aria-hidden="true" className="text-[#C8AF86]">·</span>
                <h2 className="text-lg sm:text-2xl font-black text-[#231A12] dark:text-stone-100 font-display">
                  {tr('سلسله انساب و تبار شریفه خاندان صدیقی کاریان', 'سلسلة أنساب وتاريخ عائلة الصديقي في كاريان', 'Noble Genealogy of the Seddiqi Family of Karyan')}
                </h2>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-0.5 text-[11.5px] text-[#7A6347] dark:text-stone-400 font-semibold tabular-nums">
                <span>{tr(`کانون: ${getDisplayName(focusedMember)}`, `المحور: ${getDisplayName(focusedMember)}`, `Focus: ${getDisplayName(focusedMember)}`)}</span>
                <span aria-hidden="true">·</span>
                <span>{tr(`نسل ${fmt(focusedMeta.generationDepth)}`, `الجيل ${fmt(focusedMeta.generationDepth)}`, `Generation ${fmt(focusedMeta.generationDepth)}`)}</span>
                <span aria-hidden="true">·</span>
                <span>{tr(`${fmt(focusedMeta.directChildrenCount)} فرزند مستقیم`, `${fmt(focusedMeta.directChildrenCount)} أبناء مباشرين`, `${fmt(focusedMeta.directChildrenCount)} direct children`)}</span>
                <span aria-hidden="true">·</span>
                <span>{tr(`${fmt(focusedMeta.totalDescendantsCount)} نفر در زیرشاخه`, `${fmt(focusedMeta.totalDescendantsCount)} ذرية في الفرع`, `${fmt(focusedMeta.totalDescendantsCount)} total descendants`)}</span>
              </div>
            </header>

            {/* SECTION 1: Compact Connected Ascending Ancestor Chain + Written Nasab */}
            <section className="space-y-2.5" aria-label={tr('عمود نسب صعودی', 'عمود النسب الصاعد', 'Ascending Lineage')}>
              {ancestorsAbove.length > 0 && (
                <div className="flex flex-wrap items-center justify-center gap-1 sm:gap-1.5">
                  {ancestorsAbove.map((anc, idx) => {
                    const ancName = getDisplayName(anc);
                    const ancHit = matchesHighlight(anc);
                    return (
                      <React.Fragment key={anc.id}>
                        <button
                          type="button"
                          onClick={() => setSelectedMemberId(anc.id)}
                          className={`print-keep group px-2.5 py-1 rounded-lg border text-center transition-all cursor-pointer ${
                            ancHit
                              ? 'bg-amber-100 dark:bg-amber-950/70 border-amber-600 ring-2 ring-amber-400/50'
                              : idx === 0
                              ? 'bg-[#F3E7D2] hover:bg-[#EAD7B6] dark:bg-slate-800 dark:hover:bg-slate-700 border-[#BC9965] dark:border-amber-700/70'
                              : 'bg-[#FFFDF9] hover:bg-[#F5EBD8] dark:bg-slate-800/80 dark:hover:bg-slate-800 border-[#D8C7A8] dark:border-stone-700'
                          }`}
                        >
                          <div className="text-[9.5px] font-bold text-[#7C4F23] dark:text-amber-400 tabular-nums leading-none mb-0.5">
                            {idx === 0
                              ? tr('نسل ۱ · جد اعلا', 'الجيل ١', 'Gen 1')
                              : tr(`نسل ${fmt(idx + 1)}`, `ج${fmt(idx + 1)}`, `G${fmt(idx + 1)}`)}
                          </div>
                          <div className="text-[11.5px] font-black text-[#231A12] dark:text-stone-100 whitespace-nowrap leading-tight">
                            {ancName}
                          </div>
                        </button>
                        <span className="text-[#9B7748] dark:text-stone-500 shrink-0" aria-hidden="true">
                          {isRtl ? <ChevronLeft className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                        </span>
                      </React.Fragment>
                    );
                  })}

                  <span className="text-[#7C4F23] dark:text-amber-400 text-[10.5px] font-black px-0.5">
                    {tr('← کانون', '← المحور', '→ Focus')}
                  </span>
                </div>
              )}

              {/* Classical Written Nasab Bar */}
              {writtenNasabText && (
                <div className="border-y border-[#DECFA9] dark:border-stone-700/80 py-2 px-3 sm:px-4 bg-[#F5EFE1]/70 dark:bg-slate-800/40 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <p className={`text-xs font-black text-[#231A12] dark:text-stone-100 leading-relaxed ${isRtl ? 'text-right' : 'text-left'}`}>
                    <span className="text-[#7C4F23] dark:text-amber-400 font-bold">
                      {tr('سلسله‌نسب:', 'سلسلة النسب:', 'Lineage:')}{' '}
                    </span>
                    {writtenNasabText}
                  </p>
                  <button
                    type="button"
                    onClick={handleCopyNasab}
                    className="self-start sm:self-center px-2 py-1 bg-[#FFFDF9] hover:bg-[#EFE4D2] dark:bg-slate-800 dark:hover:bg-slate-700 border border-[#D4C3A3] dark:border-stone-700 rounded-md text-[10.5px] font-bold text-[#5C3D1E] dark:text-stone-200 flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {copiedNasab ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedNasab ? tr('کپی شد', 'تم النسخ', 'Copied') : tr('کپی نسب', 'نسخ النسب', 'Copy')}</span>
                  </button>
                </div>
              )}
            </section>

            {/* SECTION 2: Compact Focal Member Anchor Card */}
            <section className="flex flex-col items-center" aria-label={tr('شخص کانونی طومار', 'الشخص المحوري', 'Focused Member')}>
              <div className="w-full max-w-md rounded-xl border-2 border-[#7C4F23] dark:border-amber-500/80 bg-[#FFFDF8] dark:bg-slate-800 px-4 py-2.5 text-center shadow-sm ring-2 ring-[#7C4F23]/10 dark:ring-amber-500/10">
                <div className="text-[10px] font-bold text-[#7C4F23] dark:text-amber-400 tabular-nums">
                  {ancestorsAbove.length === 0
                    ? tr('نسل ۱ · جد اعلا', 'الجيل ١ · الجد الأعلى', 'Gen 1 · Root')
                    : tr(`شخص کانونی · نسل ${fmt(focusedMeta.generationDepth)}`, `المحور · الجيل ${fmt(focusedMeta.generationDepth)}`, `Focused · Gen ${fmt(focusedMeta.generationDepth)}`)}
                </div>

                <h3 className="text-sm sm:text-base font-black text-[#231A12] dark:text-stone-50 leading-snug mt-0.5">
                  {getDisplayName(focusedMember)}
                </h3>

                <div className="mt-2 pt-2 border-t border-[#ECE0CB] dark:border-stone-700 flex flex-wrap items-center justify-center gap-1.5">
                  {focusedParent && (
                    <button
                      type="button"
                      onClick={() => setSelectedMemberId(focusedParent.id)}
                      className="px-2 py-0.5 bg-[#F4EAD6] hover:bg-[#E9D7B7] dark:bg-slate-700 dark:hover:bg-slate-600 text-[#4B341C] dark:text-stone-100 rounded-md text-[10.5px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      {isRtl ? <ChevronRight className="w-3 h-3" /> : <ChevronLeft className="w-3 h-3" />}
                      <span>{tr('صعود به والد', 'الأب/الأم', 'Focus Parent')}</span>
                    </button>
                  )}
                  {onSelectMember && (
                    <button
                      type="button"
                      onClick={() => onSelectMember(focusedMember.id)}
                      className="px-2.5 py-0.5 bg-[#7C4F23] hover:bg-[#643E1A] text-white rounded-md text-[10.5px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <ExternalLink className="w-2.5 h-2.5" />
                      <span>{tr('مشاهده پرونده', 'عرض الملف', 'Profile')}</span>
                    </button>
                  )}
                </div>
              </div>
            </section>

            {/* SECTION 3: Descending Branches */}
            <section aria-label={tr('فرزندان و نوادگان', 'الأبناء والأحفاد', 'Descendants')}>
              {directChildrenOfFocused.length === 0 ? (
                <div className="text-center py-5 border-t border-dashed border-[#DED0B6] dark:border-stone-700 text-xs font-bold text-[#866D4B] dark:text-stone-400">
                  {tr('برای این عضو فرزندی در شجره‌نامه ثبت نشده است.', 'لا يوجد أبناء مسجلون لهذا العضو في الشجرة.', 'No recorded descendants for this member.')}
                </div>
              ) : viewMode === 'hybrid' ? (
                /* HYBRID MULTI-COLUMN COMPACT VIEW — Compact name boxes up to 5 columns */
                <div className="space-y-2">
                  <div className="flex flex-col items-center">
                    <div className="w-px h-4 bg-[#7C4F23] dark:bg-amber-500/70" />
                  </div>

                  <div
                    className={`grid gap-2 items-start ${
                      directChildrenOfFocused.length === 1
                        ? 'grid-cols-1 max-w-md mx-auto'
                        : directChildrenOfFocused.length === 2
                        ? 'grid-cols-1 sm:grid-cols-2'
                        : directChildrenOfFocused.length === 3
                        ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
                        : directChildrenOfFocused.length === 4
                        ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
                        : 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5'
                    }`}
                  >
                    {directChildrenOfFocused.map((child) => {
                      const grandKids = (childrenMap.get(child.id) || []).filter((k) => k.id !== focusedMember.id);
                      const childExpanded = isNodeExpanded(child.id);
                      const childSubtreeSize = getSubtreeSize(child.id);
                      const childAbsGen = getGenerationDepth(child.id);
                      const childHit = matchesHighlight(child);
                      const isFemale = child.gender === 'female';

                      return (
                        <div
                          key={child.id}
                          className="rounded-lg border border-[#D4C3A5] dark:border-stone-700 bg-[#F7F0E2]/70 dark:bg-slate-800/45 p-1.5 sm:p-2 space-y-1.5"
                        >
                          {/* Direct Child Header Box */}
                          <div
                            onClick={() => setSelectedMemberId(child.id)}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setSelectedMemberId(child.id);
                              }
                            }}
                            className={`group rounded-md border px-2 py-1 transition-all cursor-pointer ${
                              isRtl ? 'text-right' : 'text-left'
                            } ${
                              childHit
                                ? 'bg-amber-100/95 dark:bg-amber-950/75 border-amber-600 ring-2 ring-amber-400/50'
                                : isFemale
                                ? 'bg-[#FFF9F6] dark:bg-slate-800 hover:bg-[#FCEEE6] dark:hover:bg-slate-700/80 border-[#DFC0AD] dark:border-stone-600'
                                : 'bg-[#FFFDF9] dark:bg-slate-800 hover:bg-[#F3E7D2] dark:hover:bg-slate-700/80 border-[#CBB692] dark:border-stone-600'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <div className="min-w-0 flex-1 flex items-baseline gap-1">
                                <span className="text-[9.5px] font-bold text-[#7C4F23] dark:text-amber-400 tabular-nums shrink-0">
                                  {tr(`ن${fmt(childAbsGen)}`, `ج${fmt(childAbsGen)}`, `G${fmt(childAbsGen)}`)}
                                </span>
                                <h4 className="text-xs font-black text-[#231A12] dark:text-stone-100 leading-tight truncate">
                                  {getDisplayName(child)}
                                </h4>
                              </div>

                              <div className="flex items-center gap-0.5 shrink-0">
                                {grandKids.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      toggleNodeExpand(child.id);
                                    }}
                                    className="px-1 py-0.5 rounded bg-[#EFE1C8] hover:bg-[#E3CEAA] dark:bg-slate-900 dark:hover:bg-slate-700 text-[#6E4925] dark:text-amber-300 text-[9.5px] font-bold flex items-center gap-0.5 cursor-pointer tabular-nums"
                                  >
                                    {childExpanded ? <ChevronUp className="w-2.5 h-2.5" /> : <ChevronDown className="w-2.5 h-2.5" />}
                                    <span>{fmt(childExpanded ? grandKids.length : childSubtreeSize)}</span>
                                  </button>
                                )}
                                {onSelectMember && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onSelectMember(child.id);
                                    }}
                                    className="p-0.5 text-[#866D4B] opacity-55 group-hover:opacity-100 hover:text-[#261A0F] dark:text-stone-400 dark:hover:text-white cursor-pointer"
                                    title={tr('پرونده فرد', 'ملف الفرد', 'Profile')}
                                  >
                                    <ExternalLink className="w-2.5 h-2.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Cascading Vertical Pedigree Descendants */}
                          {grandKids.length > 0 && childExpanded && (
                            <div>
                              {grandKids.map((gk, gIdx) =>
                                renderVerticalPedigreeList(
                                  gk,
                                  2,
                                  new Set([focusedMember.id, child.id]),
                                  gIdx === grandKids.length - 1
                                )
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : viewMode === 'tree' ? (
                /* PURE HORIZONTAL ORTHOGONAL TREE VIEW */
                <div className="space-y-1.5">
                  <div className="flex flex-col items-center">
                    <div className="w-px h-4 bg-[#7C4F23] dark:bg-amber-500/70" />
                  </div>

                  <div className="w-full overflow-x-auto pb-4">
                    <div className="min-w-max flex justify-center mx-auto px-1">
                      <div className="inline-flex flex-nowrap items-start justify-center">
                        {directChildrenOfFocused.map((child, idx) => {
                          const isFirst = idx === 0;
                          const isLast = idx === directChildrenOfFocused.length - 1;
                          const onlyOne = directChildrenOfFocused.length === 1;

                          let crossbarClass = '';
                          if (!onlyOne) {
                            if (isRtl) {
                              crossbarClass = isFirst ? 'left-0 right-1/2' : isLast ? 'left-1/2 right-0' : 'left-0 right-0';
                            } else {
                              crossbarClass = isFirst ? 'left-1/2 right-0' : isLast ? 'left-0 right-1/2' : 'left-0 right-0';
                            }
                          }

                          return (
                            <div
                              key={child.id}
                              className="relative flex flex-col items-center px-0.5 sm:px-1 pt-3 shrink-0"
                            >
                              {!onlyOne && (
                                <div className={`absolute top-0 h-px bg-[#B49468] dark:bg-stone-600 ${crossbarClass}`} />
                              )}
                              <div className="absolute top-0 left-1/2 -translate-x-1/2 w-px h-3 bg-[#B49468] dark:bg-stone-600" />
                              {renderHorizontalBranch(child, 1, new Set([focusedMember.id]))}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                /* GENERATIONAL ARCHIVAL LEDGER VIEW (Compact Name Boxes Only) */
                <div className="space-y-4 pt-2 border-t border-[#DED0B6] dark:border-stone-700">
                  {ledgerGenerations.map((genGroup) => (
                    <div key={genGroup.absoluteGen} className="space-y-1.5">
                      <div className="flex items-center justify-between border-b border-[#D8C7A8] dark:border-stone-700 pb-1">
                        <h4 className="text-xs sm:text-sm font-black text-[#7C4F23] dark:text-amber-400 tabular-nums">
                          {tr(
                            `نسل ${fmt(genGroup.absoluteGen)} (${fmt(genGroup.items.length)} نفر)`,
                            `الجيل ${fmt(genGroup.absoluteGen)} (${fmt(genGroup.items.length)} فرداً)`,
                            `Generation ${fmt(genGroup.absoluteGen)} (${fmt(genGroup.items.length)})`
                          )}
                        </h4>
                        <span className="text-[10.5px] font-semibold text-[#866D4B] dark:text-stone-400 tabular-nums">
                          {tr(
                            `${fmt(genGroup.depthOffset)} نسل پس از ${getFirstNameDisplay(focusedMember)}`,
                            `${fmt(genGroup.depthOffset)} أجيال بعد ${getFirstNameDisplay(focusedMember)}`,
                            `${fmt(genGroup.depthOffset)} gen below`
                          )}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-1.5">
                        {genGroup.items.map(({ member: item, parent }) => {
                          const itemKidsCount = (childrenMap.get(item.id) || []).length;
                          const itemHit = matchesHighlight(item);

                          return (
                            <div
                              key={item.id}
                              onClick={() => setSelectedMemberId(item.id)}
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  setSelectedMemberId(item.id);
                                }
                              }}
                              className={`group flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-md border transition-colors cursor-pointer ${
                                itemHit
                                  ? 'bg-amber-100/90 dark:bg-amber-950/60 border-amber-500'
                                  : 'bg-[#FFFDF9]/80 dark:bg-slate-800/70 hover:bg-[#F3E9D6]/80 dark:hover:bg-slate-800 border-[#E5D7BF] dark:border-stone-700'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="text-[11.5px] font-black text-[#231A12] dark:text-stone-100 truncate">
                                  {getDisplayName(item)}
                                </div>
                                {parent && (
                                  <div className="text-[10px] font-medium text-[#7A6347] dark:text-stone-400 truncate">
                                    {tr('فرزند', 'نجل/بنت', 'Child of')} {getFirstNameDisplay(parent)}
                                  </div>
                                )}
                              </div>

                              <div className="flex items-center gap-1 shrink-0 text-[10px] font-bold text-[#7C4F23] dark:text-amber-400 tabular-nums">
                                {itemKidsCount > 0 && <span>{fmt(itemKidsCount)}</span>}
                                {onSelectMember && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onSelectMember(item.id);
                                    }}
                                    className="p-0.5 text-[#7A6347] opacity-55 group-hover:opacity-100 dark:text-stone-300 hover:text-[#261A0F] cursor-pointer"
                                    title={tr('پرونده فرد', 'عرض الملف', 'Open profile')}
                                  >
                                    <ExternalLink className="w-2.5 h-2.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Archival Seal Footer */}
            <footer className="pt-6 border-t border-[#D8C7A8] dark:border-stone-700 flex items-center justify-between gap-4 text-xs text-[#7A6347] dark:text-stone-400 font-bold">
              <span>{tr('ثبت شده در دارالمشایخ کاریان کهن', 'مُثبت في دار المشايخ كاريان', 'Archived in Historic Karyan')}</span>
              <div className="w-16 h-16 rounded-full border-2 border-[#7C4F23] dark:border-amber-500/70 text-[#7C4F23] dark:text-amber-400 flex flex-col items-center justify-center text-[8px] font-black p-1 rotate-3 bg-[#FFFDF9] dark:bg-slate-800 shrink-0">
                <span>{tr('صحت نسب', 'توثيق النسب', 'Verified')}</span>
                <span>{tr('خاندان صدیقی', 'عائلة الصديقي', 'Seddiqi')}</span>
                <span className="text-[7px]">{tr('کاریان', 'كاريان', 'Karyan')}</span>
              </div>
              <span>الحمدلله رب العالمین</span>
            </footer>
          </div>

          {/* Bottom Wooden Roller */}
          <div className="h-5 sm:h-6 bg-gradient-to-r from-[#4E3016] via-[#87582B] to-[#4E3016] rounded-full shadow-md border border-[#38210E] flex items-center justify-between px-4 text-amber-200/95 text-[10px] font-bold">
            <span className="w-2 h-2 rounded-full bg-amber-300/90" />
            <span>{tr('پایان طومار مبارک', 'نهاية المخطوط المبارك', 'End of Scroll')}</span>
            <span className="w-2 h-2 rounded-full bg-amber-300/90" />
          </div>
        </div>
      </div>
    </div>
  );
}
