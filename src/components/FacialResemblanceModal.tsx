/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  X,
  Sparkles,
  Users,
  Eye,
  Sliders,
  Share2,
  Download,
  Copy,
  Check,
  ChevronLeft,
  ChevronRight,
  ArrowLeftRight,
  RotateCw,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Heart,
  MessageCircle,
  Camera,
  Layers,
  Search,
  Filter
} from 'lucide-react';
import { FamilyMember } from '../types';
import LazyAvatar from './LazyAvatar';
import { formatWhatsAppNumber, DEFAULT_ADMIN_WHATSAPP } from '../utils/whatsappHelper';
import { useLanguage } from '../utils/i18n';
import {
  formatLocalizedDigits,
  getLocalizedMemberFirstLast,
  getLocalizedMemberFullName,
  getLocalizedText,
} from '../utils/nameTransliteration';
import { useGenderPrivacyUnlocked, isFemaleMemberLocked, getDisplayMemberName, getMaskedRelativeLabel, isMotherWithOutsideSpouse } from '../utils/genderPrivacy';
import { subscribeToResemblanceVotes, voteFacialResemblance } from '../firebase';

interface FacialResemblanceModalProps {
  isOpen: boolean;
  onClose: () => void;
  members: Record<string, FamilyMember>;
  initialAncestorId?: string | null;
  initialDescendantId?: string | null;
  adminWhatsApp?: string;
  onSelectMemberOnTree?: (id: string) => void;
}

type ViewMode = 'slider' | 'side_by_side' | 'lineage_matrix';
type FilterEffect = 'natural' | 'grayscale' | 'sepia' | 'high_contrast';

export default function FacialResemblanceModal({
  isOpen,
  onClose,
  members,
  initialAncestorId,
  initialDescendantId,
  adminWhatsApp,
  onSelectMemberOnTree,
}: FacialResemblanceModalProps) {
  const { language, dir, isRtl, tr } = useLanguage();
  const fmtDigits = (str: string | number) => formatLocalizedDigits(str, language);
  const textAlign = isRtl ? 'text-right' : 'text-left';
  const privacyUnlocked = useGenderPrivacyUnlocked();
  const isMemberMasked = (m?: FamilyMember | null) =>
    Boolean(m && isFemaleMemberLocked(m, members, privacyUnlocked));
  const getMemberName = (m: FamilyMember) =>
    getDisplayMemberName(m, members, privacyUnlocked, language);
  const getMemberFirst = (m: FamilyMember) => {
    if (isMemberMasked(m)) {
      return getMaskedRelativeLabel(isMotherWithOutsideSpouse(m, members) ? 'mother' : 'lady', language, false);
    }
    return getLocalizedMemberFirstLast(m, language).firstName;
  };
  const [viewMode, setViewMode] = useState<ViewMode>('slider');
  const [filterEffect, setFilterEffect] = useState<FilterEffect>('grayscale');
  const [sliderPosition, setSliderPosition] = useState<number>(50); // percentage 0 - 100
  const [isMirrorDescendant, setIsMirrorDescendant] = useState(false);
  const [zoomLevel, setZoomLevel] = useState<number>(1);
  const [selectedAncestorId, setSelectedAncestorId] = useState<string>('');
  const [selectedDescendantId, setSelectedDescendantId] = useState<string>('');
  const [resemblanceVotes, setResemblanceVotes] = useState<Record<string, number>>({});
  const [votedTraitKeys, setVotedTraitKeys] = useState<string[]>(() => {
    try {
      const raw = sessionStorage.getItem('shajareh_session_resemblance_voted_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.map(String);
      }
    } catch {}
    return [];
  });
  const [copiedShareLink, setCopiedShareLink] = useState(false);
  const [matrixMemberId, setMatrixMemberId] = useState<string>('');

  useEffect(() => {
    const unsubVotes = subscribeToResemblanceVotes((votes) => {
      setResemblanceVotes(votes);
    });
    return () => {
      unsubVotes();
    };
  }, []);

  const sliderContainerRef = useRef<HTMLDivElement>(null);
  const isDraggingRef = useRef(false);

  // Collect members who have a valid photo/avatar (respecting gender privacy)
  const membersWithPhotos = useMemo(() => {
    return Object.values(members).filter((m) => {
      if (isFemaleMemberLocked(m, members, privacyUnlocked)) return false;
      if (!m.avatar) return false;
      // If it's just an emoji or single char, not a real photo
      return m.avatar.startsWith('http') || m.avatar.startsWith('data:') || m.avatar.startsWith('/assets') || m.avatar.includes('/');
    });
  }, [members, privacyUnlocked]);

  // Find direct ancestral relationship and line of descent between any two members
  const getLineagePath = (fromId: string, toId: string): FamilyMember[] | null => {
    if (!fromId || !toId || fromId === toId) return null;
    
    // Check if toId is descendant of fromId (search upwards from toId to fromId)
    const path: FamilyMember[] = [];
    let curr: FamilyMember | undefined = members[toId];
    const visited = new Set<string>();

    // BFS or simple parent chain traversal
    const queue: { id: string; chain: FamilyMember[] }[] = [{ id: toId, chain: [members[toId]] }];
    while (queue.length > 0) {
      const { id, chain } = queue.shift()!;
      if (id === fromId) {
        return chain.reverse(); // from ancestor down to descendant
      }
      if (visited.has(id)) continue;
      visited.add(id);

      const m = members[id];
      if (!m) continue;
      if (m.fatherId && members[m.fatherId]) {
        queue.push({ id: m.fatherId, chain: [...chain, members[m.fatherId]] });
      }
      if (m.motherId && members[m.motherId]) {
        queue.push({ id: m.motherId, chain: [...chain, members[m.motherId]] });
      }
    }
    return null;
  };

  // Pre-calculate suggested ancestor-descendant pairs who both have photos
  const suggestedPairs = useMemo(() => {
    const pairs: {
      ancestor: FamilyMember;
      descendant: FamilyMember;
      generationDistance: number;
      label: string;
    }[] = [];

    const list = membersWithPhotos;
    for (const descendant of list) {
      for (const ancestor of list) {
        if (ancestor.id === descendant.id) continue;
        const chain = getLineagePath(ancestor.id, descendant.id);
        if (chain && chain.length >= 2) {
          const distance = chain.length - 1;
          let label = tr(`${fmtDigits(distance)} نسل فاصله`, `فارق ${fmtDigits(distance)} أجيال`, `${fmtDigits(distance)} generations apart`);
          if (distance === 1) label = tr('پدر / مادر و فرزند', 'الوالد والابن/الابنة', 'Parent & Child');
          else if (distance === 2) label = tr('پدربزرگ / مادربزرگ و نوه', 'الجد/الجدة والحفيد', 'Grandparent & Grandchild');
          else if (distance === 3) label = tr('جد بزرگ و نتیجه', 'الجد الأكبر وابن الحفيد', 'Great-Grandparent & 3rd Gen');
          else if (distance >= 4) label = tr(`جد بزرگ و نبیره (${fmtDigits(distance)} نسل)`, `الجد الأكبر والنسل (${fmtDigits(distance)} أجيال)`, `Ancestor & Descendant (${fmtDigits(distance)} gens)`);

          pairs.push({
            ancestor,
            descendant,
            generationDistance: distance,
            label,
          });
        }
      }
    }

    // Sort by generation distance descending (further apart shows cooler resemblance)
    return pairs.sort((a, b) => b.generationDistance - a.generationDistance);
  }, [membersWithPhotos, members, language]);

  // Set default pair on mount or when props change
  useEffect(() => {
    if (initialAncestorId && members[initialAncestorId]) {
      setSelectedAncestorId(initialAncestorId);
    }
    if (initialDescendantId && members[initialDescendantId]) {
      setSelectedDescendantId(initialDescendantId);
    }

    if (!initialAncestorId && !initialDescendantId) {
      if (suggestedPairs.length > 0) {
        setSelectedAncestorId(suggestedPairs[0].ancestor.id);
        setSelectedDescendantId(suggestedPairs[0].descendant.id);
        setMatrixMemberId(suggestedPairs[0].descendant.id);
      } else if (membersWithPhotos.length >= 2) {
        setSelectedAncestorId(membersWithPhotos[0].id);
        setSelectedDescendantId(membersWithPhotos[1].id);
        setMatrixMemberId(membersWithPhotos[1].id);
      }
    } else if (initialDescendantId) {
      setMatrixMemberId(initialDescendantId);
    }
  }, [initialAncestorId, initialDescendantId, suggestedPairs, membersWithPhotos, isOpen]);

  const currentAncestor = members[selectedAncestorId];
  const currentDescendant = members[selectedDescendantId];

  // Active lineage path
  const currentLineageChain = useMemo(() => {
    if (!selectedAncestorId || !selectedDescendantId) return null;
    return getLineagePath(selectedAncestorId, selectedDescendantId);
  }, [selectedAncestorId, selectedDescendantId, members]);

  // Lineage face strip for matrix mode (chain of ancestors for matrixMemberId)
  const lineageMatrixChain = useMemo(() => {
    if (!matrixMemberId || !members[matrixMemberId]) return [];
    const chain: FamilyMember[] = [];
    let curr: FamilyMember | undefined = members[matrixMemberId];
    const visited = new Set<string>();

    while (curr && !visited.has(curr.id)) {
      chain.push(curr);
      visited.add(curr.id);
      // prioritize paternal father chain, or mother if father absent
      if (curr.fatherId && members[curr.fatherId]) {
        curr = members[curr.fatherId];
      } else if (curr.motherId && members[curr.motherId]) {
        curr = members[curr.motherId];
      } else {
        break;
      }
    }
    return chain.reverse(); // oldest ancestor first, down to current member
  }, [matrixMemberId, members]);

  // Dragging interaction for split curtain slider
  const handlePointerDown = (e: React.PointerEvent) => {
    isDraggingRef.current = true;
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    updateSliderFromPointer(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDraggingRef.current) return;
    updateSliderFromPointer(e.clientX);
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    isDraggingRef.current = false;
  };

  const updateSliderFromPointer = (clientX: number) => {
    if (!sliderContainerRef.current) return;
    const rect = sliderContainerRef.current.getBoundingClientRect();
    const x = clientX - rect.left;
    let percentage = (x / rect.width) * 100;
    if (percentage < 3) percentage = 3;
    if (percentage > 97) percentage = 97;
    setSliderPosition(percentage);
  };

  // Resemblance voting reactions (shared crowd counter in Firestore/Server Relay)
  const buildVoteKey = (traitKey: string) =>
    `${selectedAncestorId}_${selectedDescendantId}_${traitKey}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 140);

  const handleVote = (traitKey: string) => {
    const pairKey = buildVoteKey(traitKey);
    if (!pairKey || votedTraitKeys.includes(pairKey)) return;

    const nextVoted = [...votedTraitKeys, pairKey];
    setVotedTraitKeys(nextVoted);
    try {
      sessionStorage.setItem('shajareh_session_resemblance_voted_v1', JSON.stringify(nextVoted));
    } catch {}

    setResemblanceVotes((prev) => ({
      ...prev,
      [pairKey]: (prev[pairKey] || 0) + 1,
    }));
    void voteFacialResemblance(pairKey);
  };

  // Filter styles
  const getFilterStyle = () => {
    switch (filterEffect) {
      case 'grayscale':
        return 'grayscale contrast-110 brightness-95';
      case 'sepia':
        return 'sepia contrast-115 brightness-90';
      case 'high_contrast':
        return 'contrast-130 brightness-105 saturate-75';
      case 'natural':
      default:
        return '';
    }
  };

  // WhatsApp share URL (anchor link instead of window.open)
  const whatsappShareUrl = useMemo(() => {
    if (!currentAncestor || !currentDescendant) return '#';
    const ancMasked = isFemaleMemberLocked(currentAncestor, members, privacyUnlocked);
    const descMasked = isFemaleMemberLocked(currentDescendant, members, privacyUnlocked);
    const ancBirth = !ancMasked && currentAncestor.birthDate ? currentAncestor.birthDate : tr('کاریان', 'كاريان', 'Karyan');
    const descBirth = !descMasked && currentDescendant.birthDate ? currentDescendant.birthDate : tr('کاریان', 'كاريان', 'Karyan');
    const text = encodeURIComponent(
      tr(
        `🌟 مقایسه شگفت‌انگیز شباهت چهره نیاکان با نوادگان در شجره‌نامه خاندان صدیقی:\n\n👤 نیاکان: ${getMemberName(currentAncestor)} (متولد ${ancBirth})\n👤 نواده: ${getMemberName(currentDescendant)} (متولد ${descBirth})\n🔗 مشاهده و آزمایش تطبیق چهره در سامانه شجره‌نامه:\n${typeof window !== 'undefined' ? window.location.origin + window.location.pathname : ''}`,
        `🌟 مقارنة مذهلة لتشابه ملامح الأجداد والأحفاد في شجرة عائلة صديقي:\n\n👤 الجد/الأصل: ${getMemberName(currentAncestor)} (مواليد ${ancBirth})\n👤 الحفيد/الفرع: ${getMemberName(currentDescendant)} (مواليد ${descBirth})\n🔗 شاهد وقارن الملامح في نظام شجرة العائلة:\n${typeof window !== 'undefined' ? window.location.origin + window.location.pathname : ''}`,
        `🌟 Amazing Facial Resemblance Comparison in Seddiqi Family Tree:\n\n👤 Ancestor: ${getMemberName(currentAncestor)} (b. ${ancBirth})\n👤 Descendant: ${getMemberName(currentDescendant)} (b. ${descBirth})\n🔗 Explore facial resemblance in the family tree:\n${typeof window !== 'undefined' ? window.location.origin + window.location.pathname : ''}`
      )
    );
    return `https://wa.me/?text=${text}`;
  }, [currentAncestor, currentDescendant, language, members, privacyUnlocked]);

  if (!isOpen) return null;

  return (
    <div
      className={`fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-2 sm:p-4 overflow-y-auto animate-in fade-in duration-200 ${textAlign}`}
      id="modal-facial-resemblance-overlay"
      dir={dir}
    >
      <div
        className="relative bg-white dark:bg-slate-900 border border-amber-300/80 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-4xl my-auto overflow-hidden flex flex-col max-h-[94vh] animate-in zoom-in-95 duration-200"
        id="facial-resemblance-dialog"
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-amber-800 via-amber-900 to-slate-900 text-white p-4 sm:p-5 relative shrink-0 border-b border-amber-500/30">
          <button
            type="button"
            onClick={onClose}
            className={`absolute top-4 ${isRtl ? 'left-4' : 'right-4'} p-1.5 rounded-full bg-white/10 hover:bg-white/25 text-white transition-colors cursor-pointer`}
            id="btn-close-facial-resemblance"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-amber-500/20 border border-amber-400/40 backdrop-blur-xs flex items-center justify-center text-amber-300 shrink-0 shadow-inner">
              <Camera className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-black text-white">
                  {tr('آلبوم چهره‌شناسی و مقایسه شباهت نسل‌ها', 'ألبوم الملامح ومقارنة التشابه عبر الأجيال', 'Facial Resemblance & Generational Comparison')}
                </h2>
                <span className="text-[10px] font-black bg-amber-500/25 border border-amber-400/40 text-amber-200 px-2 py-0.5 rounded-full flex items-center gap-1">
                  <Sparkles className="w-2.5 h-2.5 text-amber-300" />
                  <span>{tr('تطبیق ژنتیکی پرتره‌ها', 'مطابقة ملامح الصور', 'Portrait Feature Match')}</span>
                </span>
              </div>
              <p className="text-xs text-amber-100/80 mt-0.5 font-medium">
                {tr(
                  'مقایسه تصویری خطوط چهره، چشم‌ها و نگاه نیاکان در جوانی با نوادگان کنونی در گذر نسل‌ها',
                  'مقارنة بصرية لملامح الوجه والعينين بين الأجداد والأحفاد عبر الأجيال',
                  'Visual comparison of facial lines, eyes, and expressions between ancestors and descendants'
                )}
              </p>
            </div>
          </div>

          {/* Navigation View Modes */}
          <div className="mt-4 flex items-center justify-between flex-wrap gap-2 pt-2 border-t border-white/10">
            <div className="flex items-center gap-1.5 bg-black/30 backdrop-blur-xs p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setViewMode('slider')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                  viewMode === 'slider'
                    ? 'bg-amber-500 text-slate-950 font-black shadow-xs'
                    : 'text-amber-100 hover:text-white'
                }`}
                id="btn-tab-curtain-slider"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>{tr('اسلایدر پرده‌ای دو چهره', 'منزلق مقارنة الوجهين', 'Split Curtain Slider')}</span>
              </button>

              <button
                type="button"
                onClick={() => setViewMode('side_by_side')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                  viewMode === 'side_by_side'
                    ? 'bg-amber-500 text-slate-950 font-black shadow-xs'
                    : 'text-amber-100 hover:text-white'
                }`}
                id="btn-tab-side-by-side"
              >
                <Users className="w-3.5 h-3.5" />
                <span>{tr('مقایسه پهلو به پهلو', 'مقارنة جنباً إلى جنب', 'Side-by-Side')}</span>
              </button>

              <button
                type="button"
                onClick={() => setViewMode('lineage_matrix')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                  viewMode === 'lineage_matrix'
                    ? 'bg-amber-500 text-slate-950 font-black shadow-xs'
                    : 'text-amber-100 hover:text-white'
                }`}
                id="btn-tab-lineage-matrix"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>{tr('زنجیره چهره‌های یک شاخه', 'سلسلة وجوه الفرع', 'Lineage Portrait Strip')}</span>
              </button>
            </div>

            {/* Quick Share to WhatsApp */}
            {currentAncestor && currentDescendant && (
              <a
                href={whatsappShareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 bg-emerald-600/90 hover:bg-emerald-600 text-white rounded-xl text-xs font-black flex items-center gap-1.5 transition-all active:scale-95 shadow-xs cursor-pointer"
                id="btn-share-resemblance-whatsapp"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>{tr('اشتراک‌گذاری در گروه فامیلی', 'مشاركة عبر واتساب', 'Share on WhatsApp')}</span>
              </a>
            )}
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-4">
          {/* Smart Pair Suggestions Carousel */}
          {viewMode !== 'lineage_matrix' && suggestedPairs.length > 0 && (
            <div className="bg-amber-50/60 dark:bg-slate-800/40 border border-amber-200/70 dark:border-slate-700/80 rounded-2xl p-3">
              <div className="text-[11px] font-black text-amber-900 dark:text-amber-300 flex items-center justify-between mb-2">
                <span className="flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                  <span>{tr('جفت‌های پیشنهادی بر اساس نیاکان و نوادگان دارای عکس:', 'أزواج مقترحة من الأجداد والأحفاد ذوي الصور:', 'Suggested Ancestor–Descendant Photo Pairs:')}</span>
                </span>
                <span className="text-[10px] text-natural-sub">
                  {tr(
                    `${fmtDigits(suggestedPairs.length)} جفت نیاکان-نواده کشف شد`,
                    `تم العثور على ${fmtDigits(suggestedPairs.length)} زوج`,
                    `${fmtDigits(suggestedPairs.length)} pairs found`
                  )}
                </span>
              </div>

              <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-thin">
                {suggestedPairs.map((pair, idx) => {
                  const isSelected =
                    selectedAncestorId === pair.ancestor.id &&
                    selectedDescendantId === pair.descendant.id;

                  return (
                    <button
                      key={`pair_${pair.ancestor.id}_${pair.descendant.id}_${idx}`}
                      type="button"
                      onClick={() => {
                        setSelectedAncestorId(pair.ancestor.id);
                        setSelectedDescendantId(pair.descendant.id);
                      }}
                      className={`shrink-0 p-2 rounded-xl border ${textAlign} transition-all flex items-center gap-2 cursor-pointer ${
                        isSelected
                          ? 'bg-amber-500/15 border-amber-500 shadow-xs ring-1 ring-amber-500/40 font-black'
                          : 'bg-white dark:bg-slate-900 border-natural-border/70 dark:border-slate-700 hover:border-amber-400'
                      }`}
                    >
                      {/* Ancestor Thumb */}
                      <div className="relative">
                        <img
                          src={pair.ancestor.avatar}
                          alt={getMemberFirst(pair.ancestor)}
                          className="w-8 h-8 rounded-full object-cover border border-amber-600 shadow-xs"
                        />
                        <span className="absolute -bottom-1 -right-1 text-[8px] bg-amber-700 text-white px-1 rounded-full font-bold">
                          {tr('نیا', 'أصل', 'Anc')}
                        </span>
                      </div>

                      {/* Descendant Thumb */}
                      <div className="relative">
                        <img
                          src={pair.descendant.avatar}
                          alt={getMemberFirst(pair.descendant)}
                          className="w-8 h-8 rounded-full object-cover border border-sky-600 shadow-xs"
                        />
                        <span className="absolute -bottom-1 -right-1 text-[8px] bg-sky-700 text-white px-1 rounded-full font-bold">
                          {tr('نواده', 'حفيد', 'Desc')}
                        </span>
                      </div>

                      <div className={textAlign}>
                        <div className="text-[11px] font-bold text-natural-dark dark:text-white truncate max-w-[130px]">
                          {getMemberFirst(pair.ancestor)} {tr('و', 'و', '&')} {getMemberFirst(pair.descendant)}
                        </div>
                        <div className="text-[9.5px] text-natural-sub dark:text-slate-400">
                          {pair.label}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Member Selectors Row */}
          {viewMode !== 'lineage_matrix' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 dark:bg-slate-800/40 p-3 rounded-2xl border border-natural-border/60 dark:border-slate-700">
              {/* Ancestor Selector */}
              <div>
                <label className="text-xs font-black text-amber-900 dark:text-amber-300 mb-1 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-amber-600 inline-block" />
                    <span>{tr('شخص اول (عکس نیاکان / پدربزرگ / مادربزرگ)', 'الشخص الأول (صورة الجد / الأصل)', 'First Person (Ancestor / Grandparent)')}</span>
                  </span>
                  {currentAncestor && (
                    <span className="text-[10px] font-bold text-natural-sub">
                      {tr('متولد:', 'مواليد:', 'Born:')} {currentAncestor.birthDate ? fmtDigits(currentAncestor.birthDate) : tr('؟', '؟', '?')}
                    </span>
                  )}
                </label>
                <select
                  value={selectedAncestorId}
                  onChange={(e) => setSelectedAncestorId(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-natural-border dark:border-slate-700 bg-white dark:bg-slate-900 text-natural-dark dark:text-white focus:ring-2 focus:ring-amber-500 font-bold"
                  id="select-resemblance-ancestor"
                >
                  <option value="">{tr('-- انتخاب از اعضای دارای عکس --', '-- اختر من الأعضاء ذوي الصور --', '-- Select member with photo --')}</option>
                  {membersWithPhotos.map((m) => {
                    const father = m.fatherId && members ? members[m.fatherId] : null;
                    const fatherName = father ? getMemberFirst(father) : '';
                    return (
                      <option key={`anc_${m.id}`} value={m.id}>
                        {getMemberName(m)} {fatherName ? `(${tr('فرزند:', 'ابن/ابنة:', 'Child of:')} ${fatherName})` : `(${tr('ریشه تبار', 'أصل النسب', 'Root')})`} {m.birthDate ? `(${tr('متولد', 'مواليد', 'b.')} ${fmtDigits(m.birthDate)})` : ''}
                      </option>
                    );
                  })}
                </select>
              </div>

              {/* Descendant Selector */}
              <div>
                <label className="text-xs font-black text-sky-900 dark:text-sky-300 mb-1 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-sky-600 inline-block" />
                    <span>{tr('شخص دوم (عکس نواده / فرزند کنونی)', 'الشخص الثاني (صورة الحفيد / الفرع)', 'Second Person (Descendant)')}</span>
                  </span>
                  {currentDescendant && (
                    <span className="text-[10px] font-bold text-natural-sub">
                      {tr('متولد:', 'مواليد:', 'Born:')} {currentDescendant.birthDate ? fmtDigits(currentDescendant.birthDate) : tr('؟', '؟', '?')}
                    </span>
                  )}
                </label>
                <select
                  value={selectedDescendantId}
                  onChange={(e) => setSelectedDescendantId(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-natural-border dark:border-slate-700 bg-white dark:bg-slate-900 text-natural-dark dark:text-white focus:ring-2 focus:ring-sky-500 font-bold"
                  id="select-resemblance-descendant"
                >
                  <option value="">{tr('-- انتخاب از اعضای دارای عکس --', '-- اختر من الأعضاء ذوي الصور --', '-- Select member with photo --')}</option>
                  {membersWithPhotos.map((m) => {
                    const father = m.fatherId && members ? members[m.fatherId] : null;
                    const fatherName = father ? getMemberFirst(father) : '';
                    return (
                      <option key={`desc_${m.id}`} value={m.id}>
                        {getMemberName(m)} {fatherName ? `(${tr('فرزند:', 'ابن/ابنة:', 'Child of:')} ${fatherName})` : `(${tr('ریشه تبار', 'أصل النسب', 'Root')})`} {m.birthDate ? `(${tr('متولد', 'مواليد', 'b.')} ${fmtDigits(m.birthDate)})` : ''}
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>
          )}

          {/* VIEW 1: SPLIT CURTAIN SLIDER */}
          {viewMode === 'slider' && (
            <div className="space-y-3">
              {/* Photo Filter Toolbar */}
              <div className="flex items-center justify-between flex-wrap gap-2 bg-slate-100 dark:bg-slate-800 p-2 rounded-xl text-xs">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <Sliders className="w-3.5 h-3.5 text-natural-sub shrink-0" />
                  <span className="font-bold text-natural-sub text-[11px]">{tr('فیلتر چهره‌شناسی:', 'مرشح الملامح:', 'Portrait Filter:')}</span>
                  <button
                    type="button"
                    onClick={() => setFilterEffect('grayscale')}
                    className={`px-2 py-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                      filterEffect === 'grayscale'
                        ? 'bg-amber-600 text-white font-black shadow-xs'
                        : 'bg-white dark:bg-slate-700 text-natural-sub'
                    }`}
                  >
                    {tr('تک‌رنگ سیاه‌سفید (بهترین برای تطبیق فرم استخوان)', 'أبيض وأسود (أفضل لمطابقة البنية)', 'Monochrome (Best for Structure)')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterEffect('sepia')}
                    className={`px-2 py-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                      filterEffect === 'sepia'
                        ? 'bg-amber-600 text-white font-black shadow-xs'
                        : 'bg-white dark:bg-slate-700 text-natural-sub'
                    }`}
                  >
                    {tr('قهوه‌ای کهن', 'بني عتيق', 'Vintage Sepia')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterEffect('natural')}
                    className={`px-2 py-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                      filterEffect === 'natural'
                        ? 'bg-amber-600 text-white font-black shadow-xs'
                        : 'bg-white dark:bg-slate-700 text-natural-sub'
                    }`}
                  >
                    {tr('رنگ طبیعی عکس‌ها', 'الألوان الطبيعية', 'Original Color')}
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setIsMirrorDescendant(!isMirrorDescendant)}
                    className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition-all cursor-pointer flex items-center gap-1 ${
                      isMirrorDescendant
                        ? 'bg-amber-500 text-slate-950 border-amber-600 font-black'
                        : 'bg-white dark:bg-slate-700 border-natural-border/70 dark:border-slate-600 text-natural-sub'
                    }`}
                    title={tr('قرینه‌سازی افقی تصویر نواده جهت هماهنگی زاویه نگاه', 'عكس صورة الحفيد أفقياً لمطابقة زاوية النظر', 'Flip descendant horizontally to align angle')}
                  >
                    <RotateCw className="w-3 h-3" />
                    <span>{tr('قرینه‌سازی زاویه سر', 'عكس زاوية الرأس', 'Mirror Pose')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setZoomLevel((prev) => (prev >= 1.4 ? 1 : prev + 0.2))}
                    className="p-1 rounded-lg bg-white dark:bg-slate-700 border border-natural-border/70 text-natural-sub hover:text-natural-dark text-[10px] font-bold flex items-center gap-1"
                    title={tr('بزرگنمایی روی چشم‌ها و دهان', 'تكبير على العينين والفم', 'Zoom on eyes & features')}
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                    <span>{fmtDigits(Math.round(zoomLevel * 100))}%</span>
                  </button>
                </div>
              </div>

              {/* The Interactive Curtain Split Container (keep dir="ltr" so slider math is uniform) */}
              {currentAncestor?.avatar && currentDescendant?.avatar && !isMemberMasked(currentAncestor) && !isMemberMasked(currentDescendant) ? (
                <div className="relative rounded-3xl overflow-hidden border-2 border-amber-300 dark:border-slate-700 bg-slate-950 shadow-xl select-none">
                  <div
                    ref={sliderContainerRef}
                    onPointerDown={handlePointerDown}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    className="relative w-full aspect-4/3 sm:aspect-16/10 cursor-ew-resize overflow-hidden"
                    id="facial-curtain-container"
                  >
                    {/* Background Image: Descendant */}
                    <div className="absolute inset-0 flex items-center justify-center bg-slate-950">
                      <img
                        src={currentDescendant.avatar}
                        alt={getMemberFirst(currentDescendant)}
                        className={`w-full h-full object-cover object-center ${getFilterStyle()} ${
                          isMirrorDescendant ? 'scale-x-[-1]' : ''
                        }`}
                        style={{
                          transform: `${isMirrorDescendant ? 'scaleX(-1)' : ''} scale(${zoomLevel})`,
                          transition: 'transform 0.2s ease',
                        }}
                        draggable={false}
                      />
                      {/* Name Label */}
                      <div className="absolute bottom-3 left-3 bg-slate-950/80 backdrop-blur-md px-3 py-1.5 rounded-xl border border-sky-500/40 text-left pointer-events-none z-10">
                        <div className="text-[10px] font-black text-sky-300">{tr('نواده کنونی', 'الحفيد الحالي', 'Descendant')}</div>
                        <div className="text-xs font-black text-white">
                          {getMemberName(currentDescendant)}
                        </div>
                        {currentDescendant.birthDate && (
                          <div className="text-[9px] text-slate-300">
                            {tr('متولد:', 'مواليد:', 'Born:')} {fmtDigits(currentDescendant.birthDate)}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Foreground Image: Ancestor (Clipped by slider position) */}
                    <div
                      className="absolute inset-y-0 right-0 overflow-hidden bg-slate-950 border-l-2 border-amber-400 shadow-2xl"
                      style={{
                        width: `${sliderPosition}%`,
                      }}
                    >
                      <div
                        className="absolute inset-0 flex items-center justify-center"
                        style={{
                          width: `${sliderContainerRef.current ? sliderContainerRef.current.clientWidth : 800}px`,
                          right: 0,
                        }}
                      >
                        <img
                          src={currentAncestor.avatar}
                          alt={getMemberFirst(currentAncestor)}
                          className={`w-full h-full object-cover object-center ${getFilterStyle()}`}
                          style={{
                            transform: `scale(${zoomLevel})`,
                            transition: 'transform 0.2s ease',
                          }}
                          draggable={false}
                        />
                      </div>

                      {/* Name Label */}
                      <div className={`absolute bottom-3 right-3 bg-slate-950/80 backdrop-blur-md px-3 py-1.5 rounded-xl border border-amber-500/40 ${textAlign} pointer-events-none z-10`}>
                        <div className="text-[10px] font-black text-amber-300">{tr('نیاکان / چهره تاریخی', 'الأجداد / صورة تاريخية', 'Ancestor / Historic')}</div>
                        <div className="text-xs font-black text-white">
                          {getMemberName(currentAncestor)}
                        </div>
                        {currentAncestor.birthDate && (
                          <div className="text-[9px] text-slate-300">
                            {tr('متولد:', 'مواليد:', 'Born:')} {fmtDigits(currentAncestor.birthDate)}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Draggable Divider Handle Line */}
                    <div
                      className="absolute inset-y-0 z-20 pointer-events-none flex items-center justify-center"
                      style={{
                        right: `calc(${sliderPosition}% - 16px)`,
                        width: '32px',
                      }}
                    >
                      <div className="w-1 h-full bg-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.8)]" />
                      <div className="absolute w-8 h-8 rounded-full bg-amber-500 text-slate-950 border-2 border-white shadow-xl flex items-center justify-center font-black">
                        <ArrowLeftRight className="w-4 h-4" />
                      </div>
                    </div>
                  </div>

                  {/* Drag Help Instruction Banner */}
                  <div className="p-2.5 bg-slate-900/90 text-center text-[11px] text-amber-200/90 font-medium flex items-center justify-center gap-2">
                    <ArrowLeftRight className="w-4 h-4 text-amber-400 animate-pulse" />
                    <span>{tr('نشانگر پرده میانی را به چپ و راست بکشید تا فرم چشم‌ها، لب و استخوان‌بندی چهره منطبق گردد', 'اسحب الفاصل يميناً ويساراً لمطابقة ملامح العينين والفم وبنية الوجه', 'Drag the center curtain left & right to align eyes, mouth, and facial structure')}</span>
                  </div>
                </div>
              ) : (
                <div className="p-8 text-center bg-slate-100 dark:bg-slate-800 rounded-2xl text-natural-sub text-xs">
                  {tr('برای یکی یا هر دو نفر هنوز تصویری ثبت نشده است. لطفاً از کادر بالا دو عضو دارای تصویر انتخاب فرمایید.', 'لم تُسجل صورة لأحد الشخصين أو كليهما بعد. يرجى اختيار عضوين لديهما صور أعلاه.', 'No photo recorded for one or both members yet. Please select two members with photos above.')}
                </div>
              )}

              {/* Resemblance Feedback & Family Poll */}
              <div className="bg-amber-50/50 dark:bg-slate-800/40 border border-amber-200/70 dark:border-slate-700 rounded-2xl p-3 flex items-center justify-between flex-wrap gap-2">
                <div className="text-xs font-black text-amber-950 dark:text-amber-200 flex items-center gap-1.5">
                  <Heart className="w-4 h-4 text-rose-500" />
                  <span>{tr('بزرگ‌ترین شباهت این دو چهره را در چه می‌بینید؟', 'ما أبرز أوجه التشابه بين هذين الوجهين؟', 'What is the strongest resemblance between these two faces?')}</span>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  {[
                    { key: 'eyes', label: tr('فرم چشم‌ها و نگاه', 'نظرة العينين والشكل', 'Eyes & Gaze'), icon: '👀' },
                    { key: 'smile', label: tr('خط لبخند و دهان', 'الابتسامة والفم', 'Smile & Mouth'), icon: '😊' },
                    { key: 'bone', label: tr('زاویه فک و پیشانی', 'زاوية الفك والجبهة', 'Jaw & Forehead'), icon: '👤' },
                    { key: 'all', label: tr('شباهت کلی خیره‌کننده', 'تشابه عام مذهل', 'Striking Overall Match'), icon: '✨' },
                  ].map((trait) => {
                    const pairKey = buildVoteKey(trait.key);
                    const count = resemblanceVotes[pairKey] || 0;
                    const alreadyVoted = votedTraitKeys.includes(pairKey);

                    return (
                      <button
                        key={trait.key}
                        type="button"
                        onClick={() => handleVote(trait.key)}
                        disabled={alreadyVoted}
                        className={`px-2.5 py-1 border rounded-xl text-xs font-bold transition-all flex items-center gap-1 shadow-2xs ${
                          alreadyVoted
                            ? 'bg-amber-100 dark:bg-amber-950/60 border-amber-400 dark:border-amber-700 text-amber-900 dark:text-amber-200 cursor-default'
                            : 'bg-white dark:bg-slate-900 hover:bg-amber-100 dark:hover:bg-slate-700 border-amber-200/80 dark:border-slate-700 text-natural-dark dark:text-white active:scale-95 cursor-pointer'
                        }`}
                      >
                        <span>{trait.icon}</span>
                        <span>{trait.label}</span>
                        {count > 0 && (
                          <span className="text-[10px] bg-amber-500 text-slate-950 font-black px-1.5 py-0.2 rounded-full">
                            +{fmtDigits(count)}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* VIEW 2: SIDE-BY-SIDE MATRIX */}
          {viewMode === 'side_by_side' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Ancestor Card */}
                {currentAncestor && (() => {
                  const ancMasked = isMemberMasked(currentAncestor);
                  return (
                    <div className="bg-amber-50/50 dark:bg-slate-800/60 rounded-3xl p-4 border-2 border-amber-300 dark:border-slate-700 text-center space-y-3 shadow-md">
                      <div className="relative mx-auto w-44 h-44 rounded-2xl overflow-hidden border-2 border-amber-600 shadow-md bg-amber-100 dark:bg-slate-800 flex items-center justify-center">
                        {!ancMasked && currentAncestor.avatar ? (
                          <img
                            src={currentAncestor.avatar}
                            alt={getMemberFirst(currentAncestor)}
                            className={`w-full h-full object-cover ${getFilterStyle()}`}
                          />
                        ) : (
                          <span className="text-3xl font-black text-amber-700 dark:text-amber-300">🔒</span>
                        )}
                        <span className="absolute top-2 right-2 bg-amber-700 text-white text-[10px] font-black px-2 py-0.5 rounded-full shadow-xs">
                          {tr('نیاکان', 'الأجداد', 'Ancestor')}
                        </span>
                      </div>

                      <div>
                        <h3 className="text-base font-black text-natural-dark dark:text-white">
                          {getMemberName(currentAncestor)}
                        </h3>
                        <div className="text-xs text-amber-800 dark:text-amber-300 font-bold mt-0.5">
                          {!ancMasked && currentAncestor.birthDate
                            ? `${tr('متولد سال', 'مواليد عام', 'Born')} ${fmtDigits(currentAncestor.birthDate)}`
                            : tr('کاریان کهن', 'كاريان التاريخية', 'Historic Karyan')}
                        </div>
                        {!ancMasked && (
                          <div className="text-[11px] text-natural-sub mt-1">
                            {currentAncestor.occupation ? getLocalizedText(currentAncestor.occupation, language) : tr('شغل ثبت نشده', 'المهنة غير مسجلة', 'Occupation unrecorded')} • {tr('محل:', 'المكان:', 'Place:')} {currentAncestor.birthPlace ? getLocalizedText(currentAncestor.birthPlace, language) : tr('کاریان', 'كاريان', 'Karyan')}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {/* Descendant Card */}
                {currentDescendant && (() => {
                  const descMasked = isMemberMasked(currentDescendant);
                  return (
                    <div className="bg-sky-50/50 dark:bg-slate-800/60 rounded-3xl p-4 border-2 border-sky-300 dark:border-slate-700 text-center space-y-3 shadow-md">
                      <div className="relative mx-auto w-44 h-44 rounded-2xl overflow-hidden border-2 border-sky-600 shadow-md bg-sky-100 dark:bg-slate-800 flex items-center justify-center">
                        {!descMasked && currentDescendant.avatar ? (
                          <img
                            src={currentDescendant.avatar}
                            alt={getMemberFirst(currentDescendant)}
                            className={`w-full h-full object-cover ${getFilterStyle()}`}
                          />
                        ) : (
                          <span className="text-3xl font-black text-sky-700 dark:text-sky-300">🔒</span>
                        )}
                        <span className="absolute top-2 right-2 bg-sky-700 text-white text-[10px] font-black px-2 py-0.5 rounded-full shadow-xs">
                          {tr('نواده', 'الحفيد', 'Descendant')}
                        </span>
                      </div>

                      <div>
                        <h3 className="text-base font-black text-natural-dark dark:text-white">
                          {getMemberName(currentDescendant)}
                        </h3>
                        <div className="text-xs text-sky-800 dark:text-sky-300 font-bold mt-0.5">
                          {!descMasked && currentDescendant.birthDate
                            ? `${tr('متولد سال', 'مواليد عام', 'Born')} ${fmtDigits(currentDescendant.birthDate)}`
                            : tr('نسل جدید', 'الجيل الجديد', 'New Generation')}
                        </div>
                        {!descMasked && (
                          <div className="text-[11px] text-natural-sub mt-1">
                            {currentDescendant.occupation ? getLocalizedText(currentDescendant.occupation, language) : tr('شغل ثبت نشده', 'المهنة غير مسجلة', 'Occupation unrecorded')} • {tr('سکونت:', 'الإقامة:', 'Residence:')} {currentDescendant.currentResidence || currentDescendant.birthPlace ? getLocalizedText(currentDescendant.currentResidence || currentDescendant.birthPlace || '', language) : tr('کاریان', 'كاريان', 'Karyan')}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Lineage Chain Between the Two */}
              {currentLineageChain && currentLineageChain.length > 0 && (
                <div className="bg-slate-50 dark:bg-slate-800/50 rounded-2xl p-3.5 border border-natural-border/70 dark:border-slate-700 text-center space-y-2">
                  <div className="text-xs font-black text-natural-dark dark:text-white flex items-center justify-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                    <span>{tr('مسیر خطی نسب و توالی نسل‌ها بین این دو شخص:', 'مسار النسب وتسلسل الأجيال بين الشخصين:', 'Direct Lineage Path Between Both Members:')}</span>
                  </div>

                  <div className="flex items-center justify-center flex-wrap gap-2 pt-1">
                    {currentLineageChain.map((m, idx) => {
                      const isFirst = idx === 0;
                      const isLast = idx === currentLineageChain.length - 1;

                      return (
                        <React.Fragment key={`chain_node_${m.id}_${idx}`}>
                          <div
                            className={`px-3 py-1.5 rounded-xl border text-xs flex items-center gap-1.5 ${
                              isFirst
                                ? 'bg-amber-100 dark:bg-amber-950/60 border-amber-400 font-black text-amber-900 dark:text-amber-200'
                                : isLast
                                ? 'bg-sky-100 dark:bg-sky-950/60 border-sky-400 font-black text-sky-900 dark:text-sky-200'
                                : 'bg-white dark:bg-slate-900 border-natural-border/60 text-natural-dark dark:text-white font-medium'
                            }`}
                          >
                            <span className="w-1.5 h-1.5 rounded-full bg-current inline-block" />
                            <span>
                              {getMemberName(m)}
                            </span>
                          </div>
                          {!isLast && (
                            <span className="text-natural-sub font-black text-xs">➔</span>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* VIEW 3: LINEAGE FACE STRIP MATRIX */}
          {viewMode === 'lineage_matrix' && (
            <div className="space-y-4">
              <div className="bg-slate-50 dark:bg-slate-800/50 p-3 rounded-2xl border border-natural-border/70 dark:border-slate-700 flex items-center justify-between flex-wrap gap-2">
                <label className="text-xs font-black text-natural-dark dark:text-white flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-amber-600" />
                  <span>{tr('انتخاب فرد جهت مشاهده زنجیره پرتره نیاکان تا او:', 'اختر شخصاً لعرض سلسلة صور أجداده حتى جيله:', 'Select member to trace ancestral portrait strip:')}</span>
                </label>

                <select
                  value={matrixMemberId}
                  onChange={(e) => setMatrixMemberId(e.target.value)}
                  className="px-3 py-1.5 text-xs rounded-xl border border-natural-border dark:border-slate-700 bg-white dark:bg-slate-900 font-bold"
                  id="select-matrix-member"
                >
                  {membersWithPhotos.map((m) => {
                    const father = m.fatherId && members ? members[m.fatherId] : null;
                    const fatherName = father ? getMemberFirst(father) : '';
                    return (
                      <option key={`mat_${m.id}`} value={m.id}>
                        {getMemberName(m)} {fatherName ? `(${tr('فرزند:', 'ابن/ابنة:', 'Child of:')} ${fatherName})` : `(${tr('ریشه تبار', 'أصل النسب', 'Root')})`}
                      </option>
                    );
                  })}
                </select>
              </div>

              {/* The Chronological Portrait Strip */}
              <div className="bg-gradient-to-b from-amber-50/40 to-slate-50 dark:from-slate-800/50 dark:to-slate-900 p-4 rounded-3xl border border-amber-200/80 dark:border-slate-800 space-y-3">
                <div className="text-xs font-black text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-amber-600" />
                  <span>{tr('زنجیره چهره‌های پیوسته نیاکان تا نسل امروز:', 'سلسلة الوجوه المتصلة من الأجداد إلى الجيل الحالي:', 'Continuous Ancestral Portrait Chain to Today:')}</span>
                </div>

                <div className="flex items-start gap-3 overflow-x-auto pb-3 pt-2 scrollbar-thin">
                  {lineageMatrixChain.map((m, idx) => {
                    const isFinal = idx === lineageMatrixChain.length - 1;
                    const isMasked = isMemberMasked(m);
                    const mFull = getMemberName(m);
                    const mFirst = getMemberFirst(m);

                    return (
                      <React.Fragment key={`mat_card_${m.id}`}>
                        <div className="shrink-0 w-36 bg-white dark:bg-slate-900 rounded-2xl p-2.5 border border-natural-border/80 dark:border-slate-700 text-center shadow-xs space-y-2">
                          <div className="relative mx-auto w-24 h-24 rounded-xl overflow-hidden border-2 border-amber-400 dark:border-slate-700 shadow-inner">
                            {m.avatar && !isMasked ? (
                              <img
                                src={m.avatar}
                                alt={mFirst}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full bg-amber-100 dark:bg-slate-800 flex items-center justify-center text-amber-700 dark:text-slate-300 font-black text-sm">
                                {mFirst[0] || '👤'}
                              </div>
                            )}
                            <span className="absolute top-1 right-1 text-[8px] font-black bg-black/60 text-white px-1.5 py-0.5 rounded-full">
                              {tr('نسل', 'الجيل', 'Gen')} {fmtDigits(idx + 1)}
                            </span>
                          </div>

                          <div>
                            <div className="text-xs font-black text-natural-dark dark:text-white truncate">
                              {mFull}
                            </div>
                            <div className="text-[10px] text-natural-sub truncate">
                              {m.birthDate && !isMasked ? `${tr('متولد', 'مواليد', 'b.')} ${fmtDigits(m.birthDate)}` : tr('کاریان', 'كاريان', 'Karyan')}
                            </div>
                          </div>
                        </div>

                        {!isFinal && (
                          <div className="shrink-0 self-center text-amber-600 dark:text-amber-400 font-black text-lg px-1">
                            ➔
                          </div>
                        )}
                      </React.Fragment>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
