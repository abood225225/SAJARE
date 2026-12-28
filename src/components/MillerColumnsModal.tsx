/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Columns3,
  Crosshair,
  Eye,
  Heart,
  Search,
  User,
  Users,
  X,
  ZoomIn,
} from 'lucide-react';
import { FamilyMember } from '../types';
import PortraitLightboxModal from './PortraitLightboxModal';
import {
  getAvatarConfig,
  resolveDefaultFocalMemberId,
  sortChildrenByAgeRTL,
} from '../utils/layout';
import { useLanguage } from '../utils/i18n';
import {
  formatLocalizedDigits,
  getLocalizedMemberFirstLast,
  getLocalizedMemberFullName,
  getLocalizedText,
  matchesMemberLocalizedQuery,
} from '../utils/nameTransliteration';
import {
  useGenderPrivacyUnlocked,
  isFemaleMemberLocked,
  getDisplayMemberName,
} from '../utils/genderPrivacy';
import IslamicDeathIcon from './IslamicDeathIcon';

interface MillerColumnsModalProps {
  isOpen: boolean;
  onClose: () => void;
  members: Record<string, FamilyMember>;
  selectedMemberId: string | null;
  focalMemberId?: string | null;
  isPrivacyUnlocked: boolean;
  canvasGenderFilter: 'male' | 'all';
  onSelectMember: (id: string) => void;
  onFocusOnCanvas: (id: string) => void;
}

export const MillerColumnsModal: React.FC<MillerColumnsModalProps> = ({
  isOpen,
  onClose,
  members,
  selectedMemberId,
  focalMemberId,
  isPrivacyUnlocked,
  canvasGenderFilter,
  onSelectMember,
  onFocusOnCanvas,
}) => {
  const { language, dir, isRtl, tr } = useLanguage();
  const sessionPrivacyUnlocked = useGenderPrivacyUnlocked();
  const effectivePrivacyUnlocked = isPrivacyUnlocked && sessionPrivacyUnlocked;
  const [selectedPathIds, setSelectedPathIds] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [lightboxMember, setLightboxMember] = useState<FamilyMember | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const wasOpenRef = useRef<boolean>(false);

  const isMemberVisibleInBrowser = (m: FamilyMember | undefined | null): boolean => {
    if (!m || !m.id) return false;
    if (isFemaleMemberLocked(m, members, effectivePrivacyUnlocked)) return false;
    if (canvasGenderFilter === 'male' && m.gender === 'female') return false;
    return true;
  };

  // Build parent -> sorted direct children lookup, root ancestors list, and descendant counts
  const { rootIds, childrenByParentMap, descendantCountMap, primaryParentMap } = useMemo(() => {
    const childSetByParent = new Map<string, Set<string>>();
    const parentLookup = new Map<string, string>();
    const hasParentInMembers = new Set<string>();

    Object.values(members).forEach((m) => {
      if (!isMemberVisibleInBrowser(m)) return;

      const father = m.fatherId && members[m.fatherId] && isMemberVisibleInBrowser(members[m.fatherId])
        ? members[m.fatherId]
        : null;
      const mother = m.motherId && members[m.motherId] && isMemberVisibleInBrowser(members[m.motherId])
        ? members[m.motherId]
        : null;

      if (father) {
        hasParentInMembers.add(m.id);
        parentLookup.set(m.id, father.id);
        if (!childSetByParent.has(father.id)) childSetByParent.set(father.id, new Set());
        childSetByParent.get(father.id)!.add(m.id);
      }
      if (mother && mother.id !== father?.id) {
        hasParentInMembers.add(m.id);
        if (!parentLookup.has(m.id)) {
          parentLookup.set(m.id, mother.id);
        }
        if (!childSetByParent.has(mother.id)) childSetByParent.set(mother.id, new Set());
        childSetByParent.get(mother.id)!.add(m.id);
      }
    });

    const sortedChildrenMap = new Map<string, FamilyMember[]>();
    childSetByParent.forEach((idSet, parentId) => {
      const childObjs = Array.from(idSet)
        .map((cid) => members[cid])
        .filter(Boolean);
      sortedChildrenMap.set(parentId, sortChildrenByAgeRTL(childObjs, 'horizontal'));
    });

    // Descendant counts
    const descCounts = new Map<string, number>();
    Object.keys(members).forEach((rootId) => {
      const initialKids = sortedChildrenMap.get(rootId) || [];
      if (initialKids.length === 0) {
        descCounts.set(rootId, 0);
        return;
      }
      const seen = new Set<string>([rootId]);
      const queue = initialKids.map((c) => c.id);
      let guard = 0;
      while (queue.length > 0 && guard < 3000) {
        guard++;
        const cur = queue.shift()!;
        if (seen.has(cur)) continue;
        seen.add(cur);
        const nextKids = sortedChildrenMap.get(cur) || [];
        for (let i = 0; i < nextKids.length; i++) {
          if (!seen.has(nextKids[i].id)) queue.push(nextKids[i].id);
        }
      }
      descCounts.set(rootId, Math.max(0, seen.size - 1));
    });

    // Roots: visible members without visible parents who either have children or are primary focal root
    // Exclude outside spouses who have no independent parents unless their spouse isn't a root
    const defaultRootId = resolveDefaultFocalMemberId(members, focalMemberId, selectedMemberId);
    const candidateRoots: FamilyMember[] = [];
    Object.values(members).forEach((m) => {
      if (!isMemberVisibleInBrowser(m)) return;
      if (hasParentInMembers.has(m.id)) return;

      // Skip spouse-only outsiders if they married someone who HAS a parent in the tree (they appear beside their spouse)
      const spouseIds = m.spouseIds && m.spouseIds.length > 0 ? m.spouseIds : (m.spouseId ? [m.spouseId] : []);
      const marriedIntoTree = spouseIds.some((sid) => sid && hasParentInMembers.has(sid));
      if (marriedIntoTree) return;

      // Skip secondary spouse of the focal root if they have no children outside the focal root
      const hasDescendants = (descCounts.get(m.id) || 0) > 0;
      if (!hasDescendants && m.id !== defaultRootId) {
        const spouseIsHigherRoot = spouseIds.some((sid) => (descCounts.get(sid) || 0) > 0 && sid !== m.id);
        if (spouseIsHigherRoot) return;
      }

      candidateRoots.push(m);
    });

    const sortedRoots = sortChildrenByAgeRTL(candidateRoots, 'horizontal').sort((a, b) => {
      if (a.id === defaultRootId) return -1;
      if (b.id === defaultRootId) return 1;
      return (descCounts.get(b.id) || 0) - (descCounts.get(a.id) || 0);
    });

    return {
      rootIds: sortedRoots.map((r) => r.id),
      childrenByParentMap: sortedChildrenMap,
      descendantCountMap: descCounts,
      primaryParentMap: parentLookup,
    };
  }, [members, effectivePrivacyUnlocked, canvasGenderFilter, focalMemberId, selectedMemberId]);

  const buildPathToMember = (targetId: string): string[] => {
    const chain: string[] = [];
    const seen = new Set<string>();
    let curr: string | undefined = targetId;
    let guard = 0;
    while (curr && members[curr] && !seen.has(curr) && guard < 40) {
      guard++;
      seen.add(curr);
      if (isMemberVisibleInBrowser(members[curr])) {
        chain.unshift(curr);
      }
      curr = primaryParentMap.get(curr);
    }
    return chain;
  };

  // Initialize column path on open
  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      setSearchQuery('');
      return;
    }
    if (wasOpenRef.current) return;
    wasOpenRef.current = true;

    const anchorId =
      (selectedMemberId && members[selectedMemberId] && isMemberVisibleInBrowser(members[selectedMemberId]))
        ? selectedMemberId
        : (focalMemberId && members[focalMemberId] && isMemberVisibleInBrowser(members[focalMemberId]))
        ? focalMemberId
        : rootIds[0] || null;

    if (anchorId) {
      const path = buildPathToMember(anchorId);
      setSelectedPathIds(path.length > 0 ? path : rootIds.length > 0 ? [rootIds[0]] : []);
    } else if (rootIds.length > 0) {
      setSelectedPathIds([rootIds[0]]);
    } else {
      setSelectedPathIds([]);
    }
  }, [isOpen, selectedMemberId, focalMemberId, rootIds, members]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  // Build visible columns from rootIds + selectedPathIds
  const columns = useMemo(() => {
    const cols: Array<{
      colIndex: number;
      parentId: string | null;
      items: FamilyMember[];
      selectedId: string | null;
    }> = [];

    const rootItems = rootIds.map((id) => members[id]).filter(Boolean);
    if (rootItems.length === 0) return cols;

    cols.push({
      colIndex: 0,
      parentId: null,
      items: rootItems,
      selectedId: selectedPathIds[0] || null,
    });

    for (let i = 0; i < selectedPathIds.length; i++) {
      const parentId = selectedPathIds[i];
      const children = childrenByParentMap.get(parentId) || [];
      if (children.length === 0) break;
      cols.push({
        colIndex: i + 1,
        parentId,
        items: children,
        selectedId: selectedPathIds[i + 1] || null,
      });
    }

    return cols;
  }, [rootIds, members, selectedPathIds, childrenByParentMap]);

  // Smoothly scroll to the right-most (LTR) or left-most (RTL) active column when selection advances
  useEffect(() => {
    if (!isOpen) return;
    const container = scrollContainerRef.current;
    if (!container) return;
    const timer = setTimeout(() => {
      try {
        const targetEl = container.lastElementChild as HTMLElement | null;
        if (targetEl) {
          targetEl.scrollIntoView({ behavior: 'smooth', inline: 'end', block: 'nearest' });
        }
      } catch {}
    }, 60);
    return () => clearTimeout(timer);
  }, [isOpen, columns.length, selectedPathIds]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim();
    if (!q) return [];
    const results: FamilyMember[] = [];
    Object.values(members).forEach((m) => {
      if (!isMemberVisibleInBrowser(m)) return;
      if (matchesMemberLocalizedQuery(m, q, members)) {
        results.push(m);
      }
    });
    return results.slice(0, 18);
  }, [searchQuery, members, effectivePrivacyUnlocked, canvasGenderFilter]);

  if (!isOpen) return null;

  const fmtDigits = (val: string | number) => formatLocalizedDigits(val, language);
  const activeMemberId = selectedPathIds.length > 0 ? selectedPathIds[selectedPathIds.length - 1] : null;
  const activeMember = activeMemberId ? members[activeMemberId] : null;

  const handleSelectItemInColumn = (colIndex: number, memberId: string) => {
    setSelectedPathIds((prev) => [...prev.slice(0, colIndex), memberId]);
  };

  const handleJumpToSearchResult = (memberId: string) => {
    const path = buildPathToMember(memberId);
    if (path.length > 0) {
      setSelectedPathIds(path);
    }
    setSearchQuery('');
  };

  const StepIcon = isRtl ? ChevronLeft : ChevronRight;

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4 animate-in fade-in duration-200"
      id="miller-columns-modal"
      onClick={onClose}
      dir={dir}
    >
      <div
        className="bg-white dark:bg-slate-950 w-full h-full sm:h-[90dvh] sm:max-w-6xl sm:rounded-3xl shadow-2xl border-0 sm:border border-natural-border/80 flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Header */}
        <div className="px-3.5 sm:px-5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 sm:py-3 border-b border-natural-border/70 dark:border-slate-800 bg-gradient-to-l from-emerald-50/90 via-white to-amber-50/50 dark:from-slate-900 dark:via-slate-950 dark:to-slate-900 flex flex-col gap-2.5 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-emerald-700 text-white flex items-center justify-center shadow-xs shrink-0">
                <Columns3 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-black text-natural-dark dark:text-white truncate">
                  {tr('مرورگر ستونی نسل‌ها (ستون‌های پشت‌سرهم)', 'متصفح الأجيال العمودي (أعمدة متتالية)', 'Columnar Generation Browser')}
                </h2>
                <p className="text-[11px] text-natural-sub dark:text-slate-400 truncate">
                  {tr(
                    'روی هر نام بزنید تا فرزندانش در ستون بعدی باز شوند — بهینه برای موبایل و شجره‌های بزرگ',
                    'انقر على أي اسم لفتح أبنائه في العمود التالي — مثالي للجوال والأشجار الكبيرة',
                    'Tap any member to open their children in the next column — ideal for mobile & large trees'
                  )}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-xl bg-white dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-natural-sub hover:text-rose-700 border border-natural-border/70 dark:border-slate-700 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              title={tr('بستن', 'إغلاق', 'Close')}
              id="btn-close-miller-browser"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Quick Jump Search + Ancestor Breadcrumb Bar */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="relative sm:w-64 shrink-0">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                dir={dir}
                placeholder={tr('پرش سریع به نام عضو...', 'انتقال سريع لاسم العضو...', 'Quick jump to member...')}
                className={`w-full py-1.5 bg-white dark:bg-slate-900 border border-natural-border dark:border-slate-700 rounded-xl text-xs text-natural-dark dark:text-white placeholder-natural-sub focus:outline-none focus:ring-2 focus:ring-emerald-600 ${
                  isRtl ? 'pr-3 pl-8 text-right' : 'pl-3 pr-8 text-left'
                }`}
                id="input-miller-quick-search"
              />
              <Search className={`w-3.5 h-3.5 text-natural-sub absolute top-2 ${isRtl ? 'left-2.5' : 'right-2.5'}`} />

              {searchQuery && searchResults.length > 0 && (
                <div className="absolute top-full right-0 left-0 mt-1 bg-white dark:bg-slate-900 border border-natural-border dark:border-slate-700 rounded-xl shadow-xl max-h-56 overflow-y-auto z-40 p-1">
                  {searchResults.map((res) => {
                    const father = res.fatherId && members[res.fatherId] ? members[res.fatherId] : null;
                    const fatherFirst = father && !isFemaleMemberLocked(father, members, effectivePrivacyUnlocked)
                      ? getLocalizedMemberFirstLast(father, language).firstName
                      : '';
                    return (
                      <button
                        key={`miller_search_${res.id}`}
                        type="button"
                        onClick={() => handleJumpToSearchResult(res.id)}
                        className={`w-full px-2.5 py-2 text-xs rounded-lg hover:bg-emerald-50 dark:hover:bg-emerald-950/60 flex items-center justify-between gap-2 cursor-pointer ${
                          isRtl ? 'text-right' : 'text-left'
                        }`}
                      >
                        <span className="font-bold text-natural-dark dark:text-white truncate">
                          {getDisplayMemberName(res, members, effectivePrivacyUnlocked, language, 'lady')}
                        </span>
                        {fatherFirst && (
                          <span className="text-[10px] text-emerald-700 dark:text-emerald-400 shrink-0">
                            {tr('فرزند', 'بن', 'of')} {fatherFirst}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Interactive Ancestor Breadcrumb Strip */}
            <div
              className="flex-1 flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5 text-[11px]"
              id="miller-breadcrumb-strip"
            >
              {selectedPathIds.map((pid, idx) => {
                const mem = members[pid];
                if (!mem) return null;
                const isLast = idx === selectedPathIds.length - 1;
                const isCrumbLocked = isFemaleMemberLocked(mem, members, effectivePrivacyUnlocked);
                const shortName = isCrumbLocked
                  ? getDisplayMemberName(mem, members, effectivePrivacyUnlocked, language, 'lady', false)
                  : (getLocalizedMemberFirstLast(mem, language).firstName || getLocalizedMemberFullName(mem, language));
                return (
                  <React.Fragment key={`crumb_${pid}_${idx}`}>
                    {idx > 0 && <StepIcon className="w-3.5 h-3.5 text-natural-sub shrink-0" />}
                    <button
                      type="button"
                      onClick={() => handleSelectItemInColumn(idx, pid)}
                      className={`px-2 py-1 rounded-lg font-bold whitespace-nowrap transition-colors cursor-pointer shrink-0 border ${
                        isLast
                          ? 'bg-emerald-700 text-white border-emerald-800 shadow-2xs'
                          : 'bg-white dark:bg-slate-900 hover:bg-emerald-50 dark:hover:bg-slate-800 text-natural-dark dark:text-slate-200 border-natural-border/70 dark:border-slate-700'
                      }`}
                    >
                      {shortName}
                    </button>
                  </React.Fragment>
                );
              })}
            </div>
          </div>
        </div>

        {/* Columns Viewport */}
        <div
          ref={scrollContainerRef}
          className="flex-1 flex overflow-x-auto overflow-y-hidden snap-x snap-mandatory bg-natural-footer/20 dark:bg-slate-900/40 divide-x rtl:divide-x-reverse divide-natural-border/60 dark:divide-slate-800"
          id="miller-columns-viewport"
        >
          {columns.map((col) => {
            const parentMember = col.parentId ? members[col.parentId] : null;
            const parentName = parentMember
              ? isFemaleMemberLocked(parentMember, members, effectivePrivacyUnlocked)
                ? getDisplayMemberName(parentMember, members, effectivePrivacyUnlocked, language, 'mother', false)
                : getLocalizedMemberFirstLast(parentMember, language).firstName
              : '';
            const parentSpouses = parentMember
              ? (parentMember.spouseIds && parentMember.spouseIds.length > 0
                  ? parentMember.spouseIds
                  : parentMember.spouseId
                  ? [parentMember.spouseId]
                  : []
                )
                  .map((sid) => members[sid])
                  .filter((sp) => sp && isMemberVisibleInBrowser(sp))
              : [];

            return (
              <div
                key={`miller_col_${col.colIndex}_${col.parentId || 'roots'}`}
                className="w-[84vw] sm:w-72 md:w-80 shrink-0 snap-start flex flex-col h-full bg-white/85 dark:bg-slate-950/90"
                id={`miller-column-${col.colIndex}`}
              >
                {/* Column Header */}
                <div className="px-3 py-2.5 border-b border-natural-border/60 dark:border-slate-800 bg-natural-footer/40 dark:bg-slate-900/90 flex items-center justify-between gap-2 shrink-0">
                  <div className="min-w-0">
                    <div className="text-xs font-black text-emerald-900 dark:text-emerald-300 truncate">
                      {col.colIndex === 0
                        ? tr('نسل ۱ · نیاکان پایه', 'الجيل ١ · الأجداد الأساس', 'Gen 1 · Founding Roots')
                        : tr(
                            `نسل ${fmtDigits(col.colIndex + 1)} · فرزندان ${parentName}`,
                            `الجيل ${fmtDigits(col.colIndex + 1)} · أبناء ${parentName}`,
                            `Gen ${col.colIndex + 1} · Children of ${parentName}`
                          )}
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-900 dark:text-emerald-300 text-[10px] font-black shrink-0 border border-emerald-200 dark:border-emerald-800">
                    {fmtDigits(col.items.length)} {tr('نفر', 'شخص', 'mem')}
                  </span>
                </div>

                {/* Column Members List */}
                <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
                  {col.items.map((m) => {
                    const isActive = col.selectedId === m.id;
                    const directChildren = childrenByParentMap.get(m.id) || [];
                    const totalDesc = descendantCountMap.get(m.id) || 0;
                    const isMasked = isFemaleMemberLocked(m, members, effectivePrivacyUnlocked);
                    const { initials, bgGradient } = getAvatarConfig(
                      isMasked ? '؟' : m.firstName,
                      isMasked ? '' : m.lastName,
                      m.gender
                    );
                    const fullName = getDisplayMemberName(m, members, effectivePrivacyUnlocked, language, 'lady');
                    const birthYear = m.birthDate ? fmtDigits(m.birthDate.split(/[-/.\s]+/)[0]) : '';
                    const deathYear = m.deathDate ? fmtDigits(m.deathDate.split(/[-/.\s]+/)[0]) : '';

                    const visibleSpouses = (
                      m.spouseIds && m.spouseIds.length > 0 ? m.spouseIds : m.spouseId ? [m.spouseId] : []
                    )
                      .map((sid) => members[sid])
                      .filter((sp) => sp && isMemberVisibleInBrowser(sp));

                    const motherTag =
                      parentSpouses.length > 1 && m.motherId && members[m.motherId] && isMemberVisibleInBrowser(members[m.motherId])
                        ? getLocalizedMemberFirstLast(members[m.motherId], language).firstName
                        : '';

                    return (
                      <div
                        key={`miller_item_${m.id}`}
                        onClick={() => handleSelectItemInColumn(col.colIndex, m.id)}
                        className={`group rounded-2xl border p-2.5 transition-all cursor-pointer select-none ${
                          isActive
                            ? 'bg-emerald-50/95 dark:bg-emerald-950/60 border-emerald-600 ring-1 ring-emerald-500/35 shadow-sm'
                            : 'bg-white dark:bg-slate-900/90 hover:bg-natural-footer/35 dark:hover:bg-slate-800/80 border-natural-border/70 dark:border-slate-800'
                        }`}
                        id={`miller-item-${m.id}`}
                      >
                        <div className="flex items-start gap-2.5">
                          {/* Mini Avatar */}
                          {m.avatar && !isMasked ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setLightboxMember(m);
                              }}
                              title={tr('کلیک برای بزرگ‌نمایی و شفاف‌سازی عکس', 'انقر لتكبير وتحسين الصورة', 'Click to enlarge & enhance portrait')}
                              className={`group/m-avatar relative w-10 h-10 rounded-xl overflow-hidden border shrink-0 cursor-pointer hover:ring-2 hover:ring-amber-400 transition-all ${
                                m.gender === 'female' ? 'border-rose-300' : 'border-emerald-300'
                              }`}
                              id={`btn-miller-zoom-portrait-${m.id}`}
                            >
                              <img
                                src={m.avatar}
                                alt={fullName}
                                className="w-full h-full object-cover"
                              />
                              <span className="absolute inset-0 bg-black/0 group-hover/m-avatar:bg-black/35 flex items-center justify-center opacity-0 group-hover/m-avatar:opacity-100 transition-opacity">
                                <ZoomIn className="w-3.5 h-3.5 text-white" />
                              </span>
                            </button>
                          ) : (
                            <div
                              className="w-10 h-10 rounded-xl flex items-center justify-center text-white text-xs font-black shrink-0 shadow-2xs"
                              style={{ background: bgGradient }}
                            >
                              {isMasked ? <User className="w-4 h-4" /> : (initials || <User className="w-4 h-4" />)}
                            </div>
                          )}

                          {/* Member Core Info */}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs sm:text-[13px] font-black text-natural-dark dark:text-white truncate">
                                {fullName}
                              </span>
                              {directChildren.length > 0 && (
                                <StepIcon
                                  className={`w-4 h-4 shrink-0 ${
                                    isActive ? 'text-emerald-700 dark:text-emerald-300' : 'text-natural-sub'
                                  }`}
                                />
                              )}
                            </div>

                            {/* Years / Deceased Islamic Icon / Mother tag */}
                            <div className="flex items-center flex-wrap gap-1.5 mt-0.5 text-[10px] text-natural-sub dark:text-slate-400">
                              {m.isDeceased && (
                                <span className="inline-flex items-center gap-0.5 text-emerald-800 dark:text-emerald-400 font-bold">
                                  <IslamicDeathIcon className="w-3 h-3 shrink-0" />
                                  <span>{deathYear || tr('مرحوم', 'المرحوم', 'Late')}</span>
                                </span>
                              )}
                              {birthYear && (
                                <span>
                                  {tr('تولد', 'مواليد', 'b.')} {birthYear}
                                </span>
                              )}
                              {motherTag && (
                                <span className="px-1.5 py-0.2 rounded bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 font-bold">
                                  {tr('مادر:', 'الأم:', 'Mother:')} {motherTag}
                                </span>
                              )}
                            </div>

                            {visibleSpouses.length > 0 && (
                              <div className="flex items-center gap-1 mt-1 text-[10px] text-rose-700 dark:text-rose-300 font-bold truncate">
                                <Heart className="w-2.5 h-2.5 shrink-0 fill-rose-500/30" />
                                <span className="truncate">
                                  {visibleSpouses
                                    .map((sp) => getLocalizedMemberFirstLast(sp, language).firstName)
                                    .join('، ')}
                                </span>
                              </div>
                            )}

                            {/* Bottom row: descendant counts + quick actions */}
                            <div className="flex items-center justify-between gap-1.5 mt-2 pt-1.5 border-t border-natural-border/40 dark:border-slate-800/80">
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-800 dark:text-emerald-400">
                                <Users className="w-3 h-3 shrink-0" />
                                {directChildren.length > 0
                                  ? tr(
                                      `${fmtDigits(directChildren.length)} فرزند${totalDesc > directChildren.length ? ` · ${fmtDigits(totalDesc)} نواده` : ''}`,
                                      `${fmtDigits(directChildren.length)} أبناء${totalDesc > directChildren.length ? ` · ${fmtDigits(totalDesc)} أحفاد` : ''}`,
                                      `${directChildren.length} ch.${totalDesc > directChildren.length ? ` · ${totalDesc} desc.` : ''}`
                                    )
                                  : tr('بدون فرزند ثبت‌شده', 'لا يوجد أبناء مسجلون', 'No recorded children')}
                              </span>

                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onSelectMember(m.id);
                                  }}
                                  title={tr('مشاهده شناسنامه کامل', 'عرض السجل الكامل', 'View full profile')}
                                  className="px-2 py-1 rounded-lg bg-natural-footer/60 dark:bg-slate-800 hover:bg-primary hover:text-white text-natural-dark dark:text-slate-200 text-[10px] font-bold transition-colors cursor-pointer flex items-center gap-1"
                                >
                                  <Eye className="w-3 h-3" />
                                  <span>{tr('مشخصات', 'التفاصيل', 'Info')}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onFocusOnCanvas(m.id);
                                    onClose();
                                  }}
                                  title={tr('نمایش و تمرکز روی نمودار درخت', 'عرض والتركيز في الشجرة', 'Show on tree canvas')}
                                  className="p-1 rounded-lg bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-600 hover:text-white text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 transition-colors cursor-pointer"
                                >
                                  <Crosshair className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Sticky Bottom Action Bar (especially handy on mobile) */}
        <div className="px-3.5 sm:px-5 py-2.5 border-t border-natural-border/70 dark:border-slate-800 bg-white dark:bg-slate-950 flex items-center justify-between gap-2 shrink-0 flex-wrap">
          <div className="flex items-center gap-2 min-w-0">
            {selectedPathIds.length > 1 && (
              <button
                type="button"
                onClick={() => setSelectedPathIds((prev) => prev.slice(0, -1))}
                className="px-3 py-1.5 rounded-xl bg-natural-footer/70 dark:bg-slate-800 hover:bg-natural-footer text-natural-dark dark:text-white text-xs font-bold border border-natural-border/70 dark:border-slate-700 cursor-pointer flex items-center gap-1 shrink-0"
                id="btn-miller-back-gen"
              >
                {isRtl ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
                <span>{tr('بازگشت یک نسل', 'رجوع جيل واحد', 'Back 1 Gen')}</span>
              </button>
            )}
            {activeMember && (
              <span className="text-xs font-bold text-natural-sub dark:text-slate-400 truncate hidden sm:inline">
                {tr('انتخاب فعلی:', 'المحدد حالياً:', 'Selected:')}{' '}
                <strong className="text-natural-dark dark:text-white">
                  {getDisplayMemberName(activeMember, members, effectivePrivacyUnlocked, language, 'lady')}
                </strong>
              </span>
            )}
          </div>

          {activeMember && (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onSelectMember(activeMember.id)}
                className="px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 text-emerald-900 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700 text-xs font-black cursor-pointer flex items-center gap-1.5"
                id="btn-miller-open-active-profile"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>{tr('باز کردن شناسنامه', 'فتح الملف الشخصي', 'Open Profile')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onFocusOnCanvas(activeMember.id);
                  onClose();
                }}
                className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-black shadow-xs cursor-pointer flex items-center gap-1.5"
                id="btn-miller-focus-active-tree"
              >
                <Crosshair className="w-3.5 h-3.5" />
                <span>{tr('نمایش در درخت', 'عرض في الشجرة', 'Show in Tree')}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {lightboxMember?.avatar && !isFemaleMemberLocked(lightboxMember, members, effectivePrivacyUnlocked) && (
        <PortraitLightboxModal
          isOpen={Boolean(lightboxMember)}
          onClose={() => setLightboxMember(null)}
          src={lightboxMember.avatar}
          memberName={getLocalizedMemberFullName(lightboxMember, language)}
          subtitle={
            lightboxMember.fatherId && members[lightboxMember.fatherId] && !isFemaleMemberLocked(members[lightboxMember.fatherId], members, effectivePrivacyUnlocked)
              ? `${tr('فرزند', 'ابن/ابنة', 'Child of')} ${getLocalizedText(members[lightboxMember.fatherId].firstName, language)}`
              : undefined
          }
          isDeceased={lightboxMember.isDeceased}
        />
      )}
    </div>
  );
};

export default MillerColumnsModal;
