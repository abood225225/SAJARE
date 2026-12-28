/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import {
  X,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Download,
  Printer,
  Search,
  User,
  Trees,
  ChevronDown,
  Maximize2,
  Minimize2,
  Info,
  Layers,
  ArrowRight,
  Filter,
  Check,
  Eye,
  Heart,
  Palette,
  Grid,
  FileText,
  Image as ImageIcon,
  SlidersHorizontal,
} from 'lucide-react';
import { FamilyMember } from '../types';
import PortraitLightboxModal from './PortraitLightboxModal';
import { useGenderPrivacyUnlocked, isFemaleMemberLocked, getDisplayMemberName, getMaskedRelativeLabel, isMotherWithOutsideSpouse } from '../utils/genderPrivacy';
import { findRashidSeddiqiFocalMember, parseBirthDateToComparableValue } from '../utils/layout';
import { useLanguage } from '../utils/i18n';
import {
  formatLocalizedDigits,
  getLocalizedMemberFirstLast,
  getLocalizedMemberFullName,
  getLocalizedText,
  matchesMemberLocalizedQuery,
} from '../utils/nameTransliteration';

interface TraditionalLeafTreeModalProps {
  isOpen: boolean;
  onClose: () => void;
  members: Record<string, FamilyMember>;
  initialMemberId?: string | null;
  onSelectMemberDetails?: (memberId: string) => void;
}

// Tree element category based on generational hierarchy
export type BotanicalRole = 
  | 'trunk'     // نسل ۰: اول روی تنه
  | 'major'     // نسل ۱: بعد روی شاخه
  | 'leaf'      // نسل ۲: نسل بعد روی برگ
  | 'flower'    // نسل ۳: نسل بعدی روی گل
  | 'blossom';  // نسل ۴+: بعدی شکوفه

export interface LeafDisplaySettings {
  showFirstName: boolean;
  showLastName: boolean;
  showSpouseName: boolean;
  showClan: boolean;
}

const DEFAULT_LEAF_DISPLAY_SETTINGS: LeafDisplaySettings = {
  showFirstName: true,
  showLastName: true,
  showSpouseName: true,
  showClan: true,
};

const LEAF_DISPLAY_STORAGE_KEY = 'shajareh_leaf_tree_display_v1';

interface PlacedBotanicalNode {
  id: string;
  member: FamilyMember;
  x: number;
  y: number;
  rotation: number;
  role: BotanicalRole;
  generation: number;
  label: string;
  nameLines?: string[];
  clanLabel?: string;
  spouseLabel?: string;
  subLabel?: string;
  plaqueHalfW?: number;
  plaqueHalfH?: number;
  parentPos?: { x: number; y: number };
  branchPath?: string;
  branchWidth?: number;
  colorType?: 'gold' | 'amber' | 'olive' | 'emerald' | 'flower' | 'blossom' | 'martyr';
}

interface InternalTreeNode {
  member: FamilyMember;
  generation: number;
  children: InternalTreeNode[];
  subtreeWeight: number; // For proportional sector distribution
}

export default function TraditionalLeafTreeModal({
  isOpen,
  onClose,
  members,
  initialMemberId,
  onSelectMemberDetails,
}: TraditionalLeafTreeModalProps) {
  const { language, dir, isRtl, tr } = useLanguage();
  const fmtDigits = useCallback(
    (str: string | number) => formatLocalizedDigits(str, language),
    [language]
  );
  const textAlign = isRtl ? 'text-right' : 'text-left';
  // Currently selected root person for the botanical tree
  const [selectedRootId, setSelectedRootId] = useState<string>(() => {
    if (initialMemberId && members[initialMemberId]) return initialMemberId;
    const root = Object.values(members).find((m) => m.isRoot || m.isFocalRoot);
    if (root) return root.id;
    // Common progenitor of Seddighi clan containing both Rashid and Abdullah/Saad/Soad/Soha:
    if (members['m_1784209295531']) return 'm_1784209295531'; // عبدالرحمن صدیقی
    const rashidId = findRashidSeddiqiFocalMember(members);
    if (rashidId && members[rashidId]) return rashidId;
    const oldest = Object.values(members).find((m) => !m.fatherId);
    return oldest?.id || Object.keys(members)[0] || '';
  });

  // Search input to switch root or find leaf
  const [memberSearchQuery, setSearchQuery] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [leafSearchQuery, setLeafSearchQuery] = useState('');

  // Generational Grid Alignment Guides Toggle (راهنمای تراز شبکه‌ای نسل‌ها)
  const [showGridGuides, setShowGridGuides] = useState<boolean>(false);

  // Toggle for traditional Persian Boteh-Jegheh border frame
  const [showBotehFrame, setShowBotehFrame] = useState<boolean>(true);

  // Generation depth filter
  const [maxGenerations, setMaxGenerations] = useState<number>(5);

  // Zoom and Pan
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Active clicked node for popover detail
  const [activeNodeId, setActiveNodeId] = useState<string | null>(null);
  const [isPortraitOpen, setIsPortraitOpen] = useState<boolean>(false);
  const [isExportMenuOpen, setIsExportMenuOpen] = useState<boolean>(false);
  const [exportingFormat, setExportingFormat] = useState<'png' | 'pdf' | null>(null);

  // Display fields configuration (نام - نام خانوادگی - نام همسر - خاندان)
  const [displaySettings, setDisplaySettings] = useState<LeafDisplaySettings>(() => {
    try {
      const saved = typeof window !== 'undefined' ? window.localStorage.getItem(LEAF_DISPLAY_STORAGE_KEY) : null;
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          showFirstName: typeof parsed.showFirstName === 'boolean' ? parsed.showFirstName : true,
          showLastName: typeof parsed.showLastName === 'boolean' ? parsed.showLastName : true,
          showSpouseName: typeof parsed.showSpouseName === 'boolean' ? parsed.showSpouseName : true,
          showClan: typeof parsed.showClan === 'boolean' ? parsed.showClan : true,
        };
      }
    } catch {
      // Ignore storage read errors
    }
    return { ...DEFAULT_LEAF_DISPLAY_SETTINGS };
  });
  const [isDisplaySettingsOpen, setIsDisplaySettingsOpen] = useState<boolean>(false);

  useEffect(() => {
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(LEAF_DISPLAY_STORAGE_KEY, JSON.stringify(displaySettings));
      }
    } catch {
      // Ignore storage write errors
    }
  }, [displaySettings]);

  // Collapsible legend state (collapsed by default on mobile for full view)
  const [isLegendOpen, setIsLegendOpen] = useState<boolean>(() => {
    return typeof window !== 'undefined' ? window.innerWidth >= 768 : false;
  });

  const svgRef = useRef<SVGSVGElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const leafTransformLayerRef = useRef<HTMLDivElement>(null);

  // Sync initialMemberId when modal opens
  useEffect(() => {
    if (initialMemberId && members[initialMemberId]) {
      setSelectedRootId(initialMemberId);
    }
  }, [initialMemberId, members]);

  // Current root member
  const privacyUnlocked = useGenderPrivacyUnlocked();
  const currentRootMember = members[selectedRootId] || Object.values(members)[0] || null;
  const currentRootFather = currentRootMember?.fatherId && members ? members[currentRootMember.fatherId] : null;
  const currentRootFatherName = currentRootFather
    ? getDisplayMemberName(currentRootFather, members, privacyUnlocked, language)
    : '';
  const currentRootDisplayName = currentRootMember
    ? getDisplayMemberName(currentRootMember, members, privacyUnlocked, language)
    : '';
  const rootFullName = currentRootMember
    ? `${currentRootDisplayName}${
        currentRootFatherName
          ? ` (${tr(`فرزند ${currentRootFatherName}`, `ابن/ابنة ${currentRootFatherName}`, `Child of ${currentRootFatherName}`)})`
          : ''
      }`
    : tr('خاندان بزرگ صدیقی کاریان', 'عائلة صديقي الكبري في كاريان', 'Seddiqi Family of Karyan');

  // 1. Build Hierarchical Tree Structure with Subtree Weights (Single canonical parent per node to prevent cousin-marriage duplicates)
  const treeHierarchy = useMemo(() => {
    if (!currentRootMember) return null;

    // Pre-index children by parent ID for O(N) traversal
    const childrenByParent = new Map<string, FamilyMember[]>();
    Object.values(members).forEach((m) => {
      if (!m || !m.id) return;
      if (m.fatherId) {
        const list = childrenByParent.get(m.fatherId) || [];
        list.push(m);
        childrenByParent.set(m.fatherId, list);
      }
      if (m.motherId && m.motherId !== m.fatherId) {
        const list = childrenByParent.get(m.motherId) || [];
        list.push(m);
        childrenByParent.set(m.motherId, list);
      }
    });

    // BFS to assign each reachable descendant strictly ONE canonical parent (shortest depth, preferring fatherId on ties)
    const depthMap = new Map<string, number>();
    const canonicalParent = new Map<string, string>();
    depthMap.set(currentRootMember.id, 0);
    const bfsQueue: Array<{ id: string; gen: number }> = [{ id: currentRootMember.id, gen: 0 }];

    while (bfsQueue.length > 0) {
      const { id, gen } = bfsQueue.shift()!;
      if (gen >= maxGenerations) continue;
      const kids = childrenByParent.get(id) || [];
      for (const child of kids) {
        const existingDepth = depthMap.get(child.id);
        if (existingDepth === undefined) {
          depthMap.set(child.id, gen + 1);
          canonicalParent.set(child.id, id);
          bfsQueue.push({ id: child.id, gen: gen + 1 });
        } else if (existingDepth === gen + 1 && child.fatherId === id) {
          canonicalParent.set(child.id, id);
        }
      }
    }

    const buildTree = (
      memberId: string,
      currentGen: number,
      visited = new Set<string>()
    ): InternalTreeNode | null => {
      const member = members[memberId];
      if (!member || visited.has(memberId) || currentGen > maxGenerations) return null;
      visited.add(memberId);

      // Include only children whose canonical tree parent is this member
      const childMembers = (childrenByParent.get(member.id) || []).filter(
        (m) => canonicalParent.get(m.id) === member.id
      );

      // Sort children chronologically by birthDate (older children to the right / traditional order)
      childMembers.sort((a, b) => {
        const valA = parseBirthDateToComparableValue(a) ?? 99999999;
        const valB = parseBirthDateToComparableValue(b) ?? 99999999;
        return valA - valB;
      });

      const childrenNodes: InternalTreeNode[] = [];
      let totalWeight = 0;

      childMembers.forEach((child) => {
        const childNode = buildTree(child.id, currentGen + 1, visited);
        if (childNode) {
          childrenNodes.push(childNode);
          totalWeight += childNode.subtreeWeight;
        }
      });

      return {
        member,
        generation: currentGen,
        children: childrenNodes,
        subtreeWeight: Math.max(1, totalWeight),
      };
    };

    return buildTree(currentRootMember.id, 0);
  }, [currentRootMember, members, maxGenerations]);

  // Precompute tree density metrics so dense multi-generation trees expand canvas headroom cleanly without crowding names
  const treeDensityMetrics = useMemo(() => {
    const genCounts: Record<number, number> = { 0: 1 };
    let totalNodes = 0;
    let deepestGen = 0;
    const countWalk = (node: InternalTreeNode | null) => {
      if (!node) return;
      totalNodes += 1;
      deepestGen = Math.max(deepestGen, node.generation);
      genCounts[node.generation] = (genCounts[node.generation] || 0) + 1;
      node.children.forEach(countWalk);
    };
    countWalk(treeHierarchy);
    const maxGenCount = Math.max(1, ...Object.values(genCounts));
    const extraDetailFactor =
      (displaySettings.showLastName ? 0.08 : 0) +
      (displaySettings.showClan ? 0.08 : 0) +
      (displaySettings.showSpouseName ? 0.1 : 0);
    const baseScale =
      totalNodes <= 24 && maxGenCount <= 10
        ? (totalNodes >= 7 ? 1 + extraDetailFactor * 0.72 : 1)
        : Math.max(
            1,
            Math.min(2.45, Math.max(totalNodes / 28, maxGenCount / 11) * 0.48 + 0.65)
          );
    const canvasScale = Number(
      Math.min(2.75, baseScale * (totalNodes > 24 ? 1 + extraDetailFactor * 0.48 : 1)).toFixed(3)
    );
    return { totalNodes, deepestGen, genCounts, maxGenCount, canvasScale };
  }, [treeHierarchy, displaySettings]);

  // Dynamic Canvas & Monumental Trunk Dimensions (Expands proportionally so trunk, limbs & canopy stay sturdy and balanced)
  const CANVAS_WIDTH = Math.round(1920 * treeDensityMetrics.canvasScale);
  const CANVAS_HEIGHT = Math.round(1350 * treeDensityMetrics.canvasScale);
  const trunkScale = Number(Math.min(1.58, 1.18 + (treeDensityMetrics.canvasScale - 1) * 0.28).toFixed(3));
  const TRUNK_BASE_X = Math.round(CANVAS_WIDTH / 2);
  const TRUNK_SPLIT_Y = CANVAS_HEIGHT - Math.round(485 * trunkScale + 98);
  const groundDy = TRUNK_SPLIT_Y + Math.round(332 * trunkScale) - 1072;

  // Symmetrical Canopy spread arc: widens gently on denser trees
  const CANOPY_SPAN =
    ((treeDensityMetrics.totalNodes > 25 ? 162 : 146) * Math.PI) / 180;
  const CANOPY_START = Math.PI / 2 + CANOPY_SPAN / 2;

  // Dynamic Elliptical Tier Radii (guarantees full canopy fits below title cartouche with zero top clamping)
  const tierRadii = useMemo(() => {
    const maxSafeHalfW = Math.max(760, CANVAS_WIDTH / 2 - 145);
    const maxSafeHeight = Math.max(460, TRUNK_SPLIT_Y - 175);
    const deepest = Math.max(2, Math.min(5, treeDensityMetrics.deepestGen || 4));
    const genRatio = (g: number) => {
      if (g === 1) return Math.min(0.32, 0.42 / Math.max(1, deepest * 0.34));
      const t = (g - 1) / Math.max(1, deepest - 1);
      return 0.30 + t * 0.66;
    };
    const buildRadius = (g: number) => {
      const f = Math.min(0.96, genRatio(g));
      return {
        rx: Math.round(maxSafeHalfW * f),
        ry: Math.round(maxSafeHeight * f),
      };
    };
    return {
      1: buildRadius(1),
      2: buildRadius(2),
      3: buildRadius(3),
      4: buildRadius(4),
      5: buildRadius(5),
    };
  }, [CANVAS_WIDTH, TRUNK_SPLIT_Y, treeDensityMetrics.deepestGen]);

  // Generational Tier Levels calculation (for visual guides when toggled on)
  const generationalTierLevels = useMemo(() => {
    const tierNames: Record<number, string> = {
      1: tr('مرتبه اول: فرزندان ارشد (بر شاخه)', 'المستوى الأول: الأبناء (على الغصن)', 'Tier 1: Children (On Branch)'),
      2: tr('مرتبه دوم: نوادگان (بر برگ)', 'المستوى الثاني: الأحفاد (على الورقة)', 'Tier 2: Grandchildren (On Leaf)'),
      3: tr('مرتبه سوم: نتیجه‌ها (بر گل)', 'المستوى الثالث: أبناء الأحفاد (على الزهرة)', 'Tier 3: Great-Grandchildren (On Flower)'),
      4: tr('مرتبه چهارم: نبیره‌ها (بر شکوفه)', 'المستوى الرابع: الجيل الرابع (على البرعم)', 'Tier 4: 4th Gen (On Blossom)'),
      5: tr('مرتبه پنجم: ندیده‌ها (بر شکوفه)', 'المستوى الخامس: الجيل الخامس (على البرعم)', 'Tier 5: 5th Gen (On Blossom)'),
    };
    const tiers = [];
    for (let g = 1; g <= 4; g++) {
      const { rx, ry } = tierRadii[g as keyof typeof tierRadii];
      const startX = TRUNK_BASE_X + Math.cos(CANOPY_START) * rx;
      const startY = Math.max(150, TRUNK_SPLIT_Y - Math.sin(CANOPY_START) * ry);
      const endX = TRUNK_BASE_X + Math.cos(CANOPY_START - CANOPY_SPAN) * rx;
      const endY = Math.max(150, TRUNK_SPLIT_Y - Math.sin(CANOPY_START - CANOPY_SPAN) * ry);
      const peakY = Math.max(140, TRUNK_SPLIT_Y - ry);
      const pathD = `M ${startX} ${startY} Q ${TRUNK_BASE_X} ${peakY - 15}, ${endX} ${endY}`;
      tiers.push({
        gen: g,
        name: tierNames[g] || tr(`نسل ${fmtDigits(g)}`, `الجيل ${fmtDigits(g)}`, `Gen ${fmtDigits(g)}`),
        startY,
        badgeY: startY,
        pathD,
      });
    }
    return tiers;
  }, [TRUNK_BASE_X, TRUNK_SPLIT_Y, CANOPY_START, CANOPY_SPAN, tierRadii, language, tr, fmtDigits]);

  // 2. Natural Botanical Living Tree Layout Engine (3-Pass: Hierarchical Arc Placement -> 2D Collision Resolution -> Branch Routing)
  const { placedNodes, branchPaths, blossomClusters, canopyClusters, canopySilhouetteLeaves } = useMemo(() => {
    if (!treeHierarchy) {
      return { placedNodes: [], branchPaths: [], blossomClusters: [], canopyClusters: [], canopySilhouetteLeaves: [] };
    }

    // Deterministic pseudo-random helper [0..1] from string ID so layout never jitters across renders
    const hashId = (str: string, salt = 0): number => {
      let h = 2166136261 ^ salt;
      for (let i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 16777619);
      }
      return ((h >>> 0) % 10000) / 10000;
    };

    const getRole = (gen: number): BotanicalRole => {
      if (gen === 0) return 'trunk';
      if (gen === 1) return 'major';
      if (gen === 2) return 'leaf';
      if (gen === 3) return 'flower';
      return 'blossom';
    };

    const isMartyr = (m: FamilyMember) =>
      m.notes?.includes('شهید') || m.firstName?.includes('شهید') || m.bio?.includes('شهید');

    const splitBotanicalLines = (raw: string, maxChars: number): string[] => {
      const cleaned = raw.replace(/\s+/g, ' ').trim();
      if (!cleaned) return [];
      const chars = Array.from(cleaned);
      if (chars.length <= maxChars || !cleaned.includes(' ')) return [cleaned];
      const words = cleaned.split(' ').filter(Boolean);
      if (words.length <= 1) return [cleaned];

      let bestIdx = 1;
      let bestDiff = Infinity;
      for (let i = 1; i < words.length; i++) {
        const leftLen = Array.from(words.slice(0, i).join(' ')).length;
        const rightLen = Array.from(words.slice(i).join(' ')).length;
        const diff = Math.abs(leftLen - rightLen) + Math.max(leftLen, rightLen) * 0.25;
        if (diff < bestDiff) {
          bestDiff = diff;
          bestIdx = i;
        }
      }
      const line1 = words.slice(0, bestIdx).join(' ');
      const line2 = words.slice(bestIdx).join(' ');
      return [line1, line2].filter(Boolean);
    };

    const formatSpousesLabel = (member: FamilyMember): string | undefined => {
      if (!displaySettings.showSpouseName) return undefined;
      const orderedIds: string[] = [];
      if (Array.isArray(member.spouseIds)) {
        for (const sid of member.spouseIds) {
          if (sid && !orderedIds.includes(sid)) orderedIds.push(sid);
        }
      }
      if (member.spouseId && !orderedIds.includes(member.spouseId)) {
        orderedIds.push(member.spouseId);
      }
      const names: string[] = [];
      for (const sid of orderedIds) {
        const sp = members[sid];
        if (!sp) continue;
        const spLocked = isFemaleMemberLocked(sp, members, privacyUnlocked);
        if (spLocked) {
          names.push(
            getMaskedRelativeLabel(
              isMotherWithOutsideSpouse(sp, members) ? 'mother' : 'lady',
              language,
              false
            )
          );
        } else {
          const spParts = getLocalizedMemberFirstLast(sp, language, { stripClanWord: true });
          const spName = [spParts.firstName.trim(), spParts.lastName.trim()].filter(Boolean).join(' ');
          if (spName) names.push(spName);
        }
      }
      if (names.length === 0) return undefined;
      const prefix =
        names.length > 1
          ? tr('همسران:', 'الأزواج:', 'Spouses:')
          : tr('همسر:', 'الزوج/الزوجة:', 'Spouse:');
      const sep = tr('، ', '، ', ', ');
      return `${prefix} ${names.join(sep)}`;
    };

    const getDisplayLabelInfo = (member: FamilyMember, roleHint?: BotanicalRole) => {
      const isLocked = isFemaleMemberLocked(member, members, privacyUnlocked);
      const parts = getLocalizedMemberFirstLast(member, language, {
        isProtectedFemale: isLocked,
        isMaternalOutsideMother: isLocked && isMotherWithOutsideSpouse(member, members),
        stripClanWord: true,
      });

      if (isLocked) {
        const masked = getMaskedRelativeLabel(
          isMotherWithOutsideSpouse(member, members) ? 'mother' : 'lady',
          language,
          false
        );
        return {
          label: masked,
          nameLines: [masked],
          clanLabel: undefined,
          spouseLabel: undefined,
          subLabel: tr('🔒 محفوظ', '🔒 محفوظ', '🔒 Protected'),
          isLocked: true,
        };
      }

      const firstPart = displaySettings.showFirstName ? parts.firstName.trim() : '';
      const lastPart = displaySettings.showLastName ? parts.lastName.trim() : '';
      const combinedName = [firstPart, lastPart].filter(Boolean).join(' ').trim();

      const rawClan = (member.clan || '')
        .trim()
        .replace(/خاندان\s*/g, '')
        .trim();
      const localizedClan = rawClan ? getLocalizedText(rawClan, language).trim() : '';
      const clanLabel =
        displaySettings.showClan && localizedClan
          ? localizedClan
          : undefined;

      const spouseLabel = formatSpousesLabel(member);
      const subLabel = member.birthDate ? fmtDigits(member.birthDate.substring(0, 4)) : undefined;

      const wrapThreshold =
        roleHint === 'trunk' ? 22 : roleHint === 'major' ? 18 : roleHint === 'leaf' ? 14 : 13;
      const nameLines = combinedName ? splitBotanicalLines(combinedName, wrapThreshold) : [];

      return {
        label: combinedName,
        nameLines,
        clanLabel,
        spouseLabel,
        subLabel,
        isLocked: false,
      };
    };

    // Estimate 2D bounding box half-extents accounting for botanical shape AND multi-line text width (name, clan, spouse, year)
    const computeNodeHalfBox = (
      role: BotanicalRole,
      nameLines: string[],
      clanLabel?: string,
      spouseLabel?: string,
      subLabel?: string
    ) => {
      const linePixelWidth = (txt: string | undefined, px: number) => {
        if (!txt) return 0;
        return Math.ceil(Array.from(txt).length * px * 0.62);
      };

      const mainBasePx = role === 'major' ? 14.5 : role === 'leaf' ? 12 : role === 'flower' ? 12 : 11;
      const maxNameLen = nameLines.reduce((m, l) => Math.max(m, Array.from(l).length), 0);
      const effMainPx = maxNameLen > 12 ? mainBasePx - 1.5 : maxNameLen > 8 ? mainBasePx - 0.7 : mainBasePx;

      const nameW = nameLines.reduce((m, l) => Math.max(m, linePixelWidth(l, effMainPx)), 0);
      const clanW = linePixelWidth(clanLabel, role === 'major' ? 10 : 9);
      const spouseW = linePixelWidth(spouseLabel, role === 'major' ? 10 : 9.2);
      const subW = linePixelWidth(subLabel, 9.5);

      const plaqueInnerW = Math.max(nameW, clanW);
      const maxAllW = Math.max(plaqueInnerW, spouseW, subW);
      const estAllHalfW = Math.ceil(maxAllW / 2) + 12;

      if (role === 'major') {
        const plaqueHalfW = Math.max(58, Math.min(148, Math.ceil(plaqueInnerW / 2) + 22));
        const hasTwoNameLines = nameLines.length > 1;
        const plaqueHalfH = 17 + (hasTwoNameLines ? 8 : 0) + (clanLabel ? 7 : 0);
        const belowH = (spouseLabel ? 14 : 0) + (subLabel ? 13 : 0);
        return {
          halfW: Math.max(plaqueHalfW + 10, estAllHalfW),
          halfH: plaqueHalfH + belowH + 8,
          plaqueHalfW,
          plaqueHalfH,
        };
      }
      if (role === 'leaf') {
        const extraLinesH =
          (nameLines.length > 1 ? 10 : 0) +
          (clanLabel ? 8 : 0) +
          (spouseLabel ? 16 : 0);
        return {
          halfW: Math.max(36, estAllHalfW),
          halfH: 45 + extraLinesH,
          plaqueHalfW: undefined,
          plaqueHalfH: undefined,
        };
      }
      if (role === 'flower') {
        const extraLinesH =
          (nameLines.length > 1 ? 8 : 0) +
          (clanLabel ? 8 : 0) +
          (spouseLabel ? 15 : 0);
        return {
          halfW: Math.max(36, estAllHalfW),
          halfH: 36 + extraLinesH,
          plaqueHalfW: undefined,
          plaqueHalfH: undefined,
        };
      }
      const extraBlossomH =
        (nameLines.length > 1 ? 7 : 0) +
        (clanLabel ? 7 : 0) +
        (spouseLabel ? 14 : 0);
      return {
        halfW: Math.max(31, estAllHalfW),
        halfH: 31 + extraBlossomH,
        plaqueHalfW: undefined,
        plaqueHalfH: undefined,
      };
    };

    const generateTaperedBough = (
      p0x: number, p0y: number,
      p1x: number, p1y: number,
      p2x: number, p2y: number,
      p3x: number, p3y: number,
      wStart: number,
      wEnd: number,
      gnarlSeed = 0.5
    ) => {
      const steps = 12;
      const leftPts: { x: number; y: number }[] = [];
      const rightPts: { x: number; y: number }[] = [];
      const centerPts: { x: number; y: number }[] = [];
      const gnarlSign = gnarlSeed > 0.5 ? 1 : -1;
      const gnarlAmp = Math.min(13, Math.max(2.2, wStart * 0.15)) * (0.65 + gnarlSeed * 0.75);

      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const mt = 1 - t;
        const mt2 = mt * mt;
        const mt3 = mt2 * mt;
        const t2 = t * t;
        const t3 = t2 * t;

        const baseX = mt3 * p0x + 3 * mt2 * t * p1x + 3 * mt * t2 * p2x + t3 * p3x;
        const baseY = mt3 * p0y + 3 * mt2 * t * p1y + 3 * mt * t2 * p2y + t3 * p3y;

        const tx = 3 * mt2 * (p1x - p0x) + 6 * mt * t * (p2x - p1x) + 3 * t2 * (p3x - p2x);
        const ty = 3 * mt2 * (p1y - p0y) + 6 * mt * t * (p2y - p1y) + 3 * t2 * (p3y - p2y);
        const len = Math.hypot(tx, ty) || 1;
        const nx = -ty / len;
        const ny = tx / len;

        const wave = Math.sin(t * Math.PI * 2) * gnarlAmp * gnarlSign * (1 - t * 0.35);
        const px = baseX + nx * wave;
        const py = baseY + ny * wave;
        centerPts.push({ x: Math.round(px), y: Math.round(py) });

        const knotBump = 1 + 0.12 * Math.exp(-Math.pow((t - 0.32) / 0.16, 2));
        const halfW = ((wStart * Math.pow(1 - t, 0.76) + wEnd * t) / 2) * knotBump;
        leftPts.push({ x: Math.round(px + nx * halfW), y: Math.round(py + ny * halfW) });
        rightPts.push({ x: Math.round(px - nx * halfW), y: Math.round(py - ny * halfW) });
      }

      let taperedD = `M ${leftPts[0].x} ${leftPts[0].y}`;
      for (let i = 1; i <= steps; i++) {
        taperedD += ` L ${leftPts[i].x} ${leftPts[i].y}`;
      }
      for (let i = steps; i >= 0; i--) {
        taperedD += ` L ${rightPts[i].x} ${rightPts[i].y}`;
      }
      taperedD += ' Z';

      const pathD = `M ${p0x} ${p0y} C ${p1x} ${p1y}, ${p2x} ${p2y}, ${p3x} ${p3y}`;
      const highlightD = centerPts
        .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x} ${pt.y - 1}`)
        .join(' ');
      const barkRidgeD = centerPts
        .filter((_, i) => i >= 1 && i <= steps - 1)
        .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x + gnarlSign * 2} ${pt.y + 2}`)
        .join(' ');

      return { pathD, taperedD, highlightD, barkRidgeD };
    };

    // Subtree weight accounts for label/clan/spouse footprint + child span so no sibling gets crushed
    const weightCache = new Map<string, number>();
    const getSubtreeWeight = (node: InternalTreeNode): number => {
      const cached = weightCache.get(node.member.id);
      if (cached !== undefined) return cached;
      const info = getDisplayLabelInfo(node.member, getRole(node.generation));
      const longestLineLen = Math.max(
        info.nameLines.reduce((m, l) => Math.max(m, Array.from(l).length), 0),
        Array.from(info.clanLabel || '').length * 0.78,
        Array.from(info.spouseLabel || '').length * 0.76
      );
      const selfWeight = Math.max(1, longestLineLen / 6.2);
      if (!node.children || node.children.length === 0) {
        weightCache.set(node.member.id, selfWeight);
        return selfWeight;
      }
      const childrenSum = node.children.reduce((acc, c) => acc + getSubtreeWeight(c), 0);
      const total = Math.max(selfWeight * 1.18, childrenSum + node.children.length * 0.16);
      weightCache.set(node.member.id, total);
      return total;
    };

    interface InternalPlacedRecord extends PlacedBotanicalNode {
      origX: number;
      origY: number;
      halfW: number;
      halfH: number;
      parentId: string | null;
      trunkAnchorX?: number;
      trunkAnchorY?: number;
      shoulderTanX?: number;
      shoulderTanY?: number;
      childAngle: number;
      parentAngle: number;
      siblingIndex: number;
      siblingCount: number;
      seedA: number;
      seedB: number;
      seedC: number;
    }

    const internalNodes: InternalPlacedRecord[] = [];
    const placedIdSet = new Set<string>([treeHierarchy.member.id]);

    // 1. Root Member on Lower Trunk Wood (respecting 4 display toggles & gender privacy)
    const rootInfo = getDisplayLabelInfo(treeHierarchy.member, 'trunk');
    const rootIsLocked = rootInfo.isLocked;
    const rootSubLabel =
      rootIsLocked
        ? tr('🔒 محفوظ', '🔒 محفوظ', '🔒 Protected')
        : treeHierarchy.member.birthDate
          ? `${tr('متولد', 'مواليد', 'b.')} ${fmtDigits(treeHierarchy.member.birthDate.substring(0, 4))}${
              treeHierarchy.member.deathDate
                ? ` • ${tr('وفات', 'توفي', 'd.')} ${fmtDigits(treeHierarchy.member.deathDate.substring(0, 4))}`
                : ''
            }`
          : undefined;

    internalNodes.push({
      id: treeHierarchy.member.id,
      member: treeHierarchy.member,
      x: TRUNK_BASE_X,
      y: TRUNK_SPLIT_Y + Math.round(215 * trunkScale),
      origX: TRUNK_BASE_X,
      origY: TRUNK_SPLIT_Y + Math.round(215 * trunkScale),
      halfW: Math.round(85 * trunkScale),
      halfH: Math.round(85 * trunkScale),
      rotation: 0,
      role: 'trunk',
      generation: 0,
      label: rootInfo.label,
      nameLines: rootInfo.nameLines,
      clanLabel: rootInfo.clanLabel,
      spouseLabel: rootInfo.spouseLabel,
      subLabel: rootSubLabel,
      colorType: 'gold',
      parentId: null,
      childAngle: Math.PI / 2,
      parentAngle: Math.PI / 2,
      siblingIndex: 0,
      siblingCount: 1,
      seedA: 0.5,
      seedB: 0.5,
      seedC: 0.5,
    });

    // PASS 1: Hierarchical elliptical canopy placement with radial band staggering
    const placeSubtreePass1 = (
      parentItem: InternalTreeNode,
      parentAngle: number,
      sectorMinAngle: number,
      sectorMaxAngle: number,
      gen: number
    ) => {
      const children = parentItem.children;
      if (!children || children.length === 0) return;

      const totalWeight = children.reduce((sum, c) => sum + getSubtreeWeight(c), 0);
      const isGen1 = gen === 1;
      const role = getRole(gen);
      const { rx, ry } = tierRadii[Math.min(5, gen) as keyof typeof tierRadii] || tierRadii[4];
      const genPop = treeDensityMetrics.genCounts[gen] || children.length;

      let currentAngle = sectorMinAngle;

      children.forEach((child, idx) => {
        const seedA = hashId(child.member.id, 11);
        const seedB = hashId(child.member.id, 37);
        const seedC = hashId(child.member.id, 73);

        const childWeight = getSubtreeWeight(child);
        const weightRatio = childWeight / totalWeight;
        const sectorWidth = (sectorMaxAngle - sectorMinAngle) * weightRatio;

        const childMinAngle = currentAngle;
        const childMaxAngle = currentAngle + sectorWidth;
        const angleJitter = (seedA - 0.5) * Math.min(0.035, sectorWidth * 0.16);
        const childAngle = (childMinAngle + childMaxAngle) / 2 + angleJitter;
        currentAngle += sectorWidth;

        let trunkAnchorX: number | undefined;
        let trunkAnchorY: number | undefined;
        let shoulderTanX = 0;
        let shoulderTanY = -1;

        if (isGen1) {
          const u = (childAngle - Math.PI / 2) / (CANOPY_SPAN / 2);
          trunkAnchorX = Math.round(TRUNK_BASE_X - 155 * trunkScale * u + (seedB - 0.5) * 16);
          trunkAnchorY = Math.round(TRUNK_SPLIT_Y + (14 + 38 * Math.abs(u)) * trunkScale + (seedA - 0.5) * 14);
          shoulderTanX = -u * 0.72;
          shoulderTanY = -0.69;
        }

        // Gentle domed profile + multi-band radial stagger on dense tiers so neighbors step cleanly in depth
        const zenithLift = Math.pow(Math.max(0, Math.sin(childAngle)), 1.25) * (gen === 1 ? 18 : 34);
        const bandSpread = gen >= 2 && (children.length >= 3 || genPop >= 10)
          ? ((idx % 3) - 1) * (gen === 2 ? 34 : 38)
          : (children.length > 1 ? (idx % 2 === 0 ? 14 : -14) : 0);
        const organicJitter = (seedB - 0.5) * 16;

        const effRx = rx + bandSpread * 0.55 + organicJitter;
        const effRy = ry + zenithLift + bandSpread + organicJitter * 0.7;

        const childInfo = getDisplayLabelInfo(child.member, role);
        const { halfW, halfH, plaqueHalfW, plaqueHalfH } = computeNodeHalfBox(
          role,
          childInfo.nameLines,
          childInfo.clanLabel,
          childInfo.spouseLabel,
          childInfo.subLabel
        );

        const targetX = Math.round(
          Math.max(100 + halfW, Math.min(CANVAS_WIDTH - 100 - halfW, TRUNK_BASE_X + Math.cos(childAngle) * effRx))
        );
        const targetY = Math.round(
          Math.max(150 + halfH, Math.min(TRUNK_SPLIT_Y - 36 - halfH, TRUNK_SPLIT_Y - Math.sin(childAngle) * effRy))
        );

        let colorType: PlacedBotanicalNode['colorType'] = 'emerald';
        if (isMartyr(child.member)) {
          colorType = 'martyr';
        } else if (child.member.gender === 'female') {
          colorType = 'flower';
        } else if (gen === 1) {
          colorType = idx % 2 === 0 ? 'amber' : 'olive';
        } else if (gen === 2) {
          colorType = idx % 3 === 0 ? 'amber' : idx % 3 === 1 ? 'olive' : 'emerald';
        } else if (gen === 3) {
          colorType = idx % 2 === 0 ? 'emerald' : 'olive';
        } else {
          colorType = idx % 2 === 0 ? 'emerald' : 'blossom';
        }

        const relTilt = ((childAngle - Math.PI / 2) * 180) / Math.PI;
        let rotDeg = 0;
        if (gen === 1) {
          rotDeg = Math.round(Math.max(-14, Math.min(14, relTilt * 0.24)));
        } else if (gen === 2) {
          rotDeg = Math.round(Math.max(-18, Math.min(18, relTilt * 0.30 + (seedC - 0.5) * 8)));
        } else if (gen === 3) {
          rotDeg = Math.round(Math.max(-14, Math.min(14, relTilt * 0.22 + (seedA - 0.5) * 6)));
        } else {
          rotDeg = Math.round(Math.max(-12, Math.min(12, relTilt * 0.18 + (seedB - 0.5) * 6)));
        }

        if (!placedIdSet.has(child.member.id)) {
          placedIdSet.add(child.member.id);
          internalNodes.push({
            id: child.member.id,
            member: child.member,
            x: targetX,
            y: targetY,
            origX: targetX,
            origY: targetY,
            halfW,
            halfH,
            rotation: rotDeg,
            role,
            generation: gen,
            label: childInfo.label,
            nameLines: childInfo.nameLines,
            clanLabel: childInfo.clanLabel,
            spouseLabel: childInfo.spouseLabel,
            subLabel: childInfo.subLabel,
            plaqueHalfW,
            plaqueHalfH,
            colorType,
            parentId: parentItem.member.id,
            trunkAnchorX,
            trunkAnchorY,
            shoulderTanX,
            shoulderTanY,
            childAngle,
            parentAngle,
            siblingIndex: idx,
            siblingCount: children.length,
            seedA,
            seedB,
            seedC,
          });
        }

        placeSubtreePass1(child, childAngle, childMinAngle, childMaxAngle, gen + 1);
      });
    };

    placeSubtreePass1(
      treeHierarchy,
      Math.PI / 2,
      CANOPY_START - CANOPY_SPAN,
      CANOPY_START,
      1
    );

    // PASS 2: Iterative 2D Bounding-Box Collision Solver (guarantees zero overlapping labels/shapes)
    const canopyNodes = internalNodes.filter((n) => n.generation >= 1);
    const MIN_GAP_X = 14;
    const MIN_GAP_Y = 12;
    const MAX_ITERS = 115;

    for (let iter = 0; iter < MAX_ITERS; iter++) {
      let anyOverlap = false;
      const springPull = iter < 55 ? 0.035 : 0;

      for (let i = 0; i < canopyNodes.length; i++) {
        const a = canopyNodes[i];
        if (springPull > 0) {
          a.x += (a.origX - a.x) * springPull;
          a.y += (a.origY - a.y) * springPull;
        }
      }

      for (let i = 0; i < canopyNodes.length; i++) {
        const a = canopyNodes[i];
        for (let j = i + 1; j < canopyNodes.length; j++) {
          const b = canopyNodes[j];
          const reqDx = a.halfW + b.halfW + MIN_GAP_X;
          const reqDy = a.halfH + b.halfH + MIN_GAP_Y;
          let dx = b.x - a.x;
          let dy = b.y - a.y;

          if (Math.abs(dx) < reqDx && Math.abs(dy) < reqDy) {
            anyOverlap = true;
            if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) {
              dx = a.seedA >= b.seedA ? 2 : -2;
              dy = a.generation <= b.generation ? -2 : 2;
            }
            const overlapX = reqDx - Math.abs(dx);
            const overlapY = reqDy - Math.abs(dy);

            // Split push weight so outer generations drift outward rather than shoving inner boughs down
            let wA = 0.5;
            let wB = 0.5;
            if (a.generation < b.generation) {
              wA = 0.25;
              wB = 0.75;
            } else if (b.generation < a.generation) {
              wA = 0.75;
              wB = 0.25;
            }

            if (overlapX <= overlapY * 1.15) {
              const sx = dx >= 0 ? 1 : -1;
              const push = (overlapX + 1.5) * 0.65;
              a.x -= sx * push * wA;
              b.x += sx * push * wB;
              // Tiny vertical offset helps escape symmetric head-on stalls
              const syNudge = (a.seedB > 0.5 ? -1 : 1) * 0.6;
              a.y += syNudge * wA;
              b.y -= syNudge * wB;
            } else {
              const sy = dy >= 0 ? 1 : -1;
              const push = (overlapY + 1.5) * 0.65;
              a.y -= sy * push * wA;
              b.y += sy * push * wB;
            }
          }
        }
      }

      // Clamp cleanly inside ornate frame and above trunk fork
      for (let i = 0; i < canopyNodes.length; i++) {
        const n = canopyNodes[i];
        const minX = 95 + n.halfW;
        const maxX = CANVAS_WIDTH - 95 - n.halfW;
        const minY = 148 + n.halfH;
        const maxY = TRUNK_SPLIT_Y - 32 - n.halfH;
        if (n.x < minX) n.x = minX;
        if (n.x > maxX) n.x = maxX;
        if (n.y < minY) n.y = minY;
        if (n.y > maxY) n.y = maxY;
      }

      if (!anyOverlap && iter > 20) break;
    }

    // Round final coordinates
    for (const n of canopyNodes) {
      n.x = Math.round(n.x);
      n.y = Math.round(n.y);
    }

    // PASS 3: Build branches, canopy foliage clouds & collision-free blossom accents from FINAL node positions
    const finalNodeById = new Map<string, InternalPlacedRecord>();
    internalNodes.forEach((n) => finalNodeById.set(n.id, n));

    const pathsList: {
      d: string;
      taperedD?: string;
      collarD?: string;
      crotchD?: string;
      width: number;
      color: string;
      highlightD?: string;
      barkRidgeD?: string;
      sideTwig?: { x: number; y: number; angle: number; scale?: number };
      accessoryLeaf?: { x: number; y: number; angle: number; scale?: number };
      subTwigs?: Array<{ d: string; width: number }>;
      isGen1?: boolean;
    }[] = [];
    const blossomsList: { x: number; y: number; angle: number; count: number }[] = [];
    const canopyList: { x: number; y: number; r: number; tone: 'deep' | 'mid' | 'sun'; seed: number }[] = [];
    const silhouetteLeavesList: { x: number; y: number; angle: number; scale: number; tone: 'deep' | 'mid' | 'olive' }[] = [];
    const branchScale = Number(Math.min(1.65, 1.15 + (treeDensityMetrics.canvasScale - 1) * 0.34).toFixed(3));

    const minCanopyX = canopyNodes.length > 0 ? Math.min(...canopyNodes.map((n) => n.x)) : TRUNK_BASE_X - 500;
    const maxCanopyX = canopyNodes.length > 0 ? Math.max(...canopyNodes.map((n) => n.x)) : TRUNK_BASE_X + 500;
    const minCanopyY = canopyNodes.length > 0 ? Math.min(...canopyNodes.map((n) => n.y)) : TRUNK_SPLIT_Y - 420;
    const canopySpanW = Math.max(700, maxCanopyX - minCanopyX);
    const canopyCenterX = Math.round((minCanopyX + maxCanopyX) / 2);
    const canopyMidY = Math.round((minCanopyY + TRUNK_SPLIT_Y) / 2);

    // Rich Majestic Crown Dome Backdrop (توده انبوه و باشکوه تاج درخت)
    canopyList.push(
      { x: canopyCenterX, y: Math.round(TRUNK_SPLIT_Y - 190 * trunkScale), r: Math.round(Math.max(240, canopySpanW * 0.24)), tone: 'deep', seed: 0.15 },
      { x: Math.round(canopyCenterX - canopySpanW * 0.24), y: Math.round(canopyMidY + 35), r: Math.round(Math.max(195, canopySpanW * 0.20)), tone: 'deep', seed: 0.31 },
      { x: Math.round(canopyCenterX + canopySpanW * 0.24), y: Math.round(canopyMidY + 35), r: Math.round(Math.max(195, canopySpanW * 0.20)), tone: 'deep', seed: 0.64 },
      { x: Math.round(canopyCenterX - canopySpanW * 0.14), y: Math.round(minCanopyY + 115), r: Math.round(Math.max(185, canopySpanW * 0.18)), tone: 'mid', seed: 0.42 },
      { x: Math.round(canopyCenterX + canopySpanW * 0.14), y: Math.round(minCanopyY + 115), r: Math.round(Math.max(185, canopySpanW * 0.18)), tone: 'mid', seed: 0.78 },
      { x: canopyCenterX, y: Math.round(minCanopyY + 85), r: Math.round(Math.max(200, canopySpanW * 0.21)), tone: 'sun', seed: 0.61 }
    );

    const isPointClearOfNodes = (px: number, py: number, minClearance: number) => {
      for (let k = 0; k < canopyNodes.length; k++) {
        const cn = canopyNodes[k];
        if (Math.hypot(px - cn.x, py - cn.y) < minClearance) return false;
      }
      return true;
    };

    for (const node of canopyNodes) {
      const gen = node.generation;
      const isGen1 = gen === 1;
      const parentRec = node.parentId ? finalNodeById.get(node.parentId) : undefined;
      const actualParentX = isGen1 ? (node.trunkAnchorX ?? TRUNK_BASE_X) : (parentRec?.x ?? TRUNK_BASE_X);
      const actualParentY = isGen1 ? (node.trunkAnchorY ?? TRUNK_SPLIT_Y) : (parentRec?.y ?? TRUNK_SPLIT_Y);

      const finalAngle = Math.atan2(actualParentY - node.y, node.x - actualParentX);
      const baseOffset = gen === 1 ? 0 : gen === 2 ? 26 : gen === 3 ? 20 : 16;
      const tanX = Math.cos(finalAngle);
      const tanY = -Math.sin(finalAngle);
      const branchEndX = Math.round(node.x - tanX * baseOffset * 0.4);
      const branchEndY = Math.round(node.y - tanY * baseOffset * 0.4 + baseOffset);

      if (gen <= 3) {
        const midFoliageX = Math.round((actualParentX + node.x * 2) / 3);
        const midFoliageY = Math.round((actualParentY + node.y * 2) / 3);
        canopyList.push({
          x: midFoliageX,
          y: midFoliageY,
          r: Math.round((gen === 1 ? 168 : gen === 2 ? 136 : 108) * Math.min(1.35, branchScale)),
          tone: gen === 1 ? 'deep' : node.y < TRUNK_SPLIT_Y * 0.56 ? 'sun' : 'mid',
          seed: node.seedA,
        });
        canopyList.push({
          x: Math.round(node.x + (node.seedC - 0.5) * 30),
          y: Math.round(node.y - 14 + (node.seedB - 0.5) * 20),
          r: Math.round((gen === 1 ? 142 : gen === 2 ? 116 : 92) * Math.min(1.35, branchScale)),
          tone: node.y < TRUNK_SPLIT_Y * 0.52 ? 'sun' : 'mid',
          seed: node.seedB,
        });

        // Tuck subtle background foliage silhouette leaves near branch midpoints (strictly behind branches & nodes)
        const sX1 = Math.round(midFoliageX + (node.seedB - 0.5) * 95);
        const sY1 = Math.round(midFoliageY + (node.seedC - 0.5) * 75);
        if (sY1 > 150 && sY1 < TRUNK_SPLIT_Y - 20 && isPointClearOfNodes(sX1, sY1, 56)) {
          silhouetteLeavesList.push({
            x: sX1,
            y: sY1,
            angle: Math.round((node.seedA - 0.5) * 90),
            scale: Number((0.85 + node.seedC * 0.45).toFixed(2)),
            tone: gen === 1 ? 'deep' : node.seedB > 0.5 ? 'mid' : 'olive',
          });
        }
      }

      const dx = branchEndX - actualParentX;
      const dy = branchEndY - actualParentY;
      const dist = Math.hypot(dx, dy) || 1;
      const dirX = dx / dist;
      const dirY = dy / dist;
      const perpX = -dirY;
      const perpY = dirX;
      const archOffset = (node.seedC - 0.5) * Math.min(38, dist * 0.16);

      let t1X = dirX;
      let t1Y = dirY;
      if (isGen1) {
        t1X = 0.50 * (node.shoulderTanX ?? 0) + 0.50 * dirX;
        t1Y = 0.50 * (node.shoulderTanY ?? -1) + 0.50 * dirY;
      } else {
        const pDirX = Math.cos(node.parentAngle);
        const pDirY = -Math.sin(node.parentAngle);
        t1X = 0.44 * pDirX + 0.56 * dirX;
        t1Y = 0.44 * pDirY + 0.56 * dirY;
      }
      const len1 = Math.hypot(t1X, t1Y) || 1;
      t1X /= len1;
      t1Y /= len1;

      let t2X = dirX;
      let t2Y = dirY - 0.16;
      const len2 = Math.hypot(t2X, t2Y) || 1;
      t2X /= len2;
      t2Y /= len2;

      const cp1X = Math.round(actualParentX + t1X * dist * 0.39 + perpX * archOffset);
      const cp1Y = Math.round(actualParentY + t1Y * dist * 0.39 + perpY * archOffset);
      const cp2X = Math.round(branchEndX - t2X * dist * 0.35 - perpX * archOffset * 0.6);
      const cp2Y = Math.round(branchEndY - t2Y * dist * 0.35 - perpY * archOffset * 0.6);

      // Sturdy, muscular, ancient bough thicknesses proportional to tree grandeur
      let wStart = 32;
      let wEnd = 16;
      let branchColor = '#542d13';
      if (gen === 1) {
        wStart = Math.round(Math.min(98, Math.max(58, 102 - node.siblingCount * 2.8)) * branchScale);
        wEnd = Math.round(wStart * 0.56);
        branchColor = '#3a1a09';
      } else if (gen === 2) {
        wStart = Math.round(38 * branchScale);
        wEnd = Math.round(18 * branchScale);
        branchColor = '#4e2810';
      } else if (gen === 3) {
        wStart = Math.round(20 * branchScale);
        wEnd = Math.round(9.5 * branchScale);
        branchColor = '#663818';
      } else {
        wStart = Math.round(10 * branchScale);
        wEnd = Math.round(4.5 * branchScale);
        branchColor = '#78441f';
      }

      const { pathD, taperedD, highlightD, barkRidgeD } = generateTaperedBough(
        actualParentX, actualParentY,
        cp1X, cp1Y,
        cp2X, cp2Y,
        branchEndX, branchEndY,
        wStart, wEnd,
        node.seedA
      );

      node.parentPos = { x: actualParentX, y: actualParentY };
      node.branchPath = pathD;
      node.branchWidth = wStart;

      const collarHalfW = (wStart * 1.34) / 2;
      const collarD = `M ${Math.round(actualParentX - t1Y * collarHalfW)} ${Math.round(actualParentY + t1X * collarHalfW)} Q ${actualParentX} ${actualParentY + 6}, ${Math.round(actualParentX + t1Y * collarHalfW)} ${Math.round(actualParentY - t1X * collarHalfW)} Z`;

      let crotchD: string | undefined;
      if (isGen1) {
        const cHalfW = (wStart * 1.65) / 2;
        const cPerpX = -t1Y;
        const cPerpY = t1X;
        const pLeftX = Math.round(actualParentX - cPerpX * cHalfW);
        const pLeftY = Math.round(actualParentY - cPerpY * cHalfW + 24);
        const pRightX = Math.round(actualParentX + cPerpX * cHalfW);
        const pRightY = Math.round(actualParentY + cPerpY * cHalfW + 24);
        const bLeftX = Math.round(actualParentX - cPerpX * (wStart / 2) + t1X * 42);
        const bLeftY = Math.round(actualParentY - cPerpY * (wStart / 2) + t1Y * 42);
        const bRightX = Math.round(actualParentX + cPerpX * (wStart / 2) + t1X * 42);
        const bRightY = Math.round(actualParentY + cPerpY * (wStart / 2) + t1Y * 42);
        crotchD = `M ${pLeftX} ${pLeftY} C ${Math.round(pLeftX + t1X * 20)} ${Math.round(pLeftY + t1Y * 20)}, ${bLeftX} ${bLeftY}, ${bLeftX} ${bLeftY} L ${bRightX} ${bRightY} C ${bRightX} ${bRightY}, ${Math.round(pRightX + t1X * 20)} ${Math.round(pRightY + t1Y * 20)}, ${pRightX} ${pRightY} Z`;
      }

      const midX = Math.round(0.125 * actualParentX + 0.375 * cp1X + 0.375 * cp2X + 0.125 * branchEndX);
      const midY = Math.round(0.125 * actualParentY + 0.375 * cp1Y + 0.375 * cp2Y + 0.125 * branchEndY);
      const branchAngleDeg = (Math.atan2(branchEndY - actualParentY, branchEndX - actualParentX) * 180) / Math.PI;
      const sideSign = node.siblingIndex % 2 === 0 ? 1 : -1;

      const sideTwig =
        gen <= 3 && isPointClearOfNodes(midX, midY, 48)
          ? {
              x: midX,
              y: midY,
              angle: Math.round(branchAngleDeg + sideSign * (34 + node.seedB * 14)),
              scale: gen === 1 ? 1.28 : 1.05,
            }
          : undefined;

      const subTwigs: Array<{ d: string; width: number }> = [];
      if (gen <= 2 && dist > 90 && isPointClearOfNodes(midX, midY, 44)) {
        const twigLen = gen === 1 ? 52 : 34;
        const twAng1 = ((branchAngleDeg + sideSign * 44) * Math.PI) / 180;
        const twEndX1 = Math.round(midX + Math.cos(twAng1) * twigLen);
        const twEndY1 = Math.round(midY + Math.sin(twAng1) * twigLen - 8);
        if (isPointClearOfNodes(twEndX1, twEndY1, 44)) {
          subTwigs.push({
            d: `M ${midX} ${midY} Q ${Math.round((midX + twEndX1) / 2)} ${Math.round((midY + twEndY1) / 2 - 8)}, ${twEndX1} ${twEndY1}`,
            width: gen === 1 ? 6.5 : 3.8,
          });
        }
      }

      let accessoryLeaf: { x: number; y: number; angle: number; scale?: number } | undefined;
      if (gen <= 2) {
        const tL = 0.72;
        const lx = Math.round(
          (1 - tL) * (1 - tL) * (1 - tL) * actualParentX +
          3 * (1 - tL) * (1 - tL) * tL * cp1X +
          3 * (1 - tL) * tL * tL * cp2X +
          tL * tL * tL * branchEndX
        );
        const ly = Math.round(
          (1 - tL) * (1 - tL) * (1 - tL) * actualParentY +
          3 * (1 - tL) * (1 - tL) * tL * cp1Y +
          3 * (1 - tL) * tL * tL * cp2Y +
          tL * tL * tL * branchEndY
        );
        if (isPointClearOfNodes(lx, ly, 48)) {
          accessoryLeaf = {
            x: lx,
            y: ly,
            angle: Math.round(branchAngleDeg - sideSign * (30 + node.seedC * 16)),
            scale: gen === 1 ? 1.22 : 1.0,
          };
        }
      }

      pathsList.push({
        d: pathD,
        taperedD,
        collarD,
        crotchD,
        width: wStart,
        color: branchColor,
        highlightD: gen <= 4 ? highlightD : undefined,
        barkRidgeD: gen <= 2 ? barkRidgeD : undefined,
        sideTwig,
        accessoryLeaf,
        subTwigs,
        isGen1,
      });

      if (gen <= 3) {
        const t1 = 0.56;
        const bx1 = Math.round(
          (1 - t1) * (1 - t1) * (1 - t1) * actualParentX +
          3 * (1 - t1) * (1 - t1) * t1 * cp1X +
          3 * (1 - t1) * t1 * t1 * cp2X +
          t1 * t1 * t1 * node.x + (node.siblingIndex % 2 === 0 ? 12 : -12)
        );
        const by1 = Math.round(
          (1 - t1) * (1 - t1) * (1 - t1) * actualParentY +
          3 * (1 - t1) * (1 - t1) * t1 * cp1Y +
          3 * (1 - t1) * t1 * t1 * cp2Y +
          t1 * t1 * t1 * node.y - 10
        );
        if (isPointClearOfNodes(bx1, by1, 52)) {
          blossomsList.push({
            x: bx1,
            y: by1,
            angle: Math.round(((finalAngle - Math.PI / 2) * 180) / Math.PI),
            count: gen === 1 ? 5 : 3,
          });
        }
      }
    }

    // Perimeter Crown Silhouette Foliage (تکمیل قوس سرسبز تاج درخت در لبه‌های بیرونی)
    const crownSteps = 26;
    const crownRx = Math.max(380, canopySpanW * 0.52);
    const crownRy = Math.max(280, (TRUNK_SPLIT_Y - minCanopyY) * 0.94);
    for (let s = 0; s <= crownSteps; s++) {
      const ang = (CANOPY_START - CANOPY_SPAN) + (CANOPY_SPAN * s) / crownSteps;
      const seedS = ((s * 7919) % 100) / 100;
      const sx = Math.round(TRUNK_BASE_X + Math.cos(ang) * crownRx * (0.86 + seedS * 0.16));
      const sy = Math.round(TRUNK_SPLIT_Y - Math.sin(ang) * crownRy * (0.88 + seedS * 0.14));
      if (sy > 145 && sy < TRUNK_SPLIT_Y - 20 && isPointClearOfNodes(sx, sy, 58)) {
        silhouetteLeavesList.push({
          x: sx,
          y: sy,
          angle: Math.round(90 - (ang * 180) / Math.PI + (seedS - 0.5) * 32),
          scale: Number((0.95 + seedS * 0.45).toFixed(2)),
          tone: s % 3 === 0 ? 'deep' : s % 3 === 1 ? 'mid' : 'olive',
        });
      }
    }

    return {
      placedNodes: internalNodes,
      branchPaths: pathsList,
      blossomClusters: blossomsList,
      canopyClusters: canopyList,
      canopySilhouetteLeaves: silhouetteLeavesList,
    };
  }, [treeHierarchy, treeDensityMetrics, tierRadii, CANVAS_WIDTH, TRUNK_BASE_X, TRUNK_SPLIT_Y, trunkScale, CANOPY_START, CANOPY_SPAN, members, language, privacyUnlocked, displaySettings, tr, fmtDigits]);

  // Active clicked node
  const activeNode = useMemo(() => {
    if (!activeNodeId) return null;
    return members[activeNodeId] || null;
  }, [activeNodeId, members]);

  // Filtered members for root selector
  const filteredSearchMembers = useMemo(() => {
    const list = Object.values(members).filter(
      (m) => !isFemaleMemberLocked(m, members, privacyUnlocked)
    );
    if (!memberSearchQuery.trim()) return list.slice(0, 40);
    return list
      .filter((m) => matchesMemberLocalizedQuery(m, memberSearchQuery, members))
      .slice(0, 40);
  }, [members, memberSearchQuery, privacyUnlocked]);

  // Search for highlighting a node on the canvas
  const searchMatchedNode = useMemo(() => {
    if (!leafSearchQuery.trim()) return null;
    const q = leafSearchQuery.trim().toLowerCase();
    return (
      placedNodes.find((n) => {
        if (isFemaleMemberLocked(n.member, members, privacyUnlocked)) return false;
        return (
          n.label.toLowerCase().includes(q) ||
          (n.clanLabel && n.clanLabel.toLowerCase().includes(q)) ||
          (n.spouseLabel && n.spouseLabel.toLowerCase().includes(q)) ||
          matchesMemberLocalizedQuery(n.member, q, members)
        );
      }) || null
    );
  }, [placedNodes, leafSearchQuery, members, privacyUnlocked]);

  // Pan to matched search node
  useEffect(() => {
    if (searchMatchedNode && containerRef.current) {
      const container = containerRef.current;
      const w = container.clientWidth > 0 ? container.clientWidth : window.innerWidth;
      const h = container.clientHeight > 0 ? container.clientHeight : (window.innerHeight - 80);
      const targetZoom = 1.35;
      setPan({
        x: w / 2 - searchMatchedNode.x * targetZoom,
        y: h / 2 - searchMatchedNode.y * targetZoom,
      });
      setZoom(targetZoom);
      setActiveNodeId(searchMatchedNode.id);
    }
  }, [searchMatchedNode]);

  // Fit whole tree into container (crucial for mobile screens: 100% centered and fitted)
  const handleFitToScreen = useCallback(() => {
    const container = containerRef.current;
    const w = container && container.clientWidth > 0 ? container.clientWidth : window.innerWidth;
    const h = container && container.clientHeight > 0 ? container.clientHeight : (window.innerHeight - 80);
    const scaleX = w / CANVAS_WIDTH;
    const scaleY = h / CANVAS_HEIGHT;
    // Scale down so entire canvas fits comfortably
    const fit = Math.max(0.12, Math.min(scaleX, scaleY) * 0.96);
    // Exact mathematical centering with transformOrigin '0 0'
    const initialPanX = Math.round((w - CANVAS_WIDTH * fit) / 2);
    const initialPanY = Math.round((h - CANVAS_HEIGHT * fit) / 2);
    setZoom(fit);
    setPan({ x: initialPanX, y: initialPanY });
  }, [CANVAS_WIDTH, CANVAS_HEIGHT]);

  // Zoom / Pan handlers centered on viewport
  const handleZoomIn = () => {
    const container = containerRef.current;
    const w = container && container.clientWidth > 0 ? container.clientWidth : window.innerWidth;
    const h = container && container.clientHeight > 0 ? container.clientHeight : window.innerHeight;
    const nextZoom = Math.min(zoom * 1.3, 3.5);
    const ratio = nextZoom / zoom;
    setPan((prev) => ({
      x: w / 2 - (w / 2 - prev.x) * ratio,
      y: h / 2 - (h / 2 - prev.y) * ratio,
    }));
    setZoom(nextZoom);
  };

  const handleZoomOut = () => {
    const container = containerRef.current;
    const w = container && container.clientWidth > 0 ? container.clientWidth : window.innerWidth;
    const h = container && container.clientHeight > 0 ? container.clientHeight : window.innerHeight;
    const nextZoom = Math.max(zoom / 1.3, 0.08);
    const ratio = nextZoom / zoom;
    setPan((prev) => ({
      x: w / 2 - (w / 2 - prev.x) * ratio,
      y: h / 2 - (h / 2 - prev.y) * ratio,
    }));
    setZoom(nextZoom);
  };

  const handleResetZoom = () => {
    handleFitToScreen();
  };

  // Auto-fit on open and resize with multiple triggers for mobile layout settle
  useEffect(() => {
    if (isOpen) {
      const timer1 = setTimeout(() => {
        handleFitToScreen();
      }, 50);
      const timer2 = setTimeout(() => {
        handleFitToScreen();
      }, 250);
      window.addEventListener('resize', handleFitToScreen);
      return () => {
        clearTimeout(timer1);
        clearTimeout(timer2);
        window.removeEventListener('resize', handleFitToScreen);
      };
    }
  }, [isOpen, handleFitToScreen]);

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    setIsDragging(true);
    setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging) return;
    setPan({
      x: e.clientX - dragStart.x,
      y: e.clientY - dragStart.y,
    });
  };

  const handleMouseUp = () => setIsDragging(false);

  // Mobile Touch Gestures (Native non-passive listeners for buttery iPhone Safari & Standalone PWA pan, pinch & leaf taps)
  const panRef = useRef(pan);
  const zoomRef = useRef(zoom);
  const isTouchDraggingRef = useRef(false);
  if (!isTouchDraggingRef.current) {
    panRef.current = pan;
    zoomRef.current = zoom;
  }

  const touchStartDistRef = useRef<number | null>(null);
  const touchStartZoomRef = useRef<number>(1);
  const touchStartPanRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const touchStartCenterRef = useRef<{ x: number; y: number } | null>(null);
  const touchRectRef = useRef<{ left: number; top: number } | null>(null);
  const leafTouchSessionRef = useRef<boolean>(false);
  const leafPanActivatedRef = useRef<boolean>(false);
  const leafDragDistRef = useRef<number>(0);
  const leafTouchStartOriginRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const leafDragStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const leafLastTouchRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const leafTappedNodeIdRef = useRef<string | null>(null);
  const leafLastTouchSelectAtRef = useRef<number>(0);

  const applyLeafTransform = useCallback((x: number, y: number, z: number) => {
    if (leafTransformLayerRef.current && Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) {
      leafTransformLayerRef.current.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${z})`;
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const el = containerRef.current;
    if (!el) return;

    const isLeafOverlayOrControl = (target: HTMLElement | null): boolean => {
      if (!target || !el.contains(target)) return true;
      return Boolean(
        target.closest('button') ||
        target.closest('input') ||
        target.closest('textarea') ||
        target.closest('select') ||
        target.closest('label') ||
        target.closest('a') ||
        target.closest('[role="button"]') ||
        target.closest('[data-scrollable]') ||
        target.closest('[data-leaf-ui-overlay]')
      );
    };

    const onNativeTouchStart = (e: TouchEvent) => {
      const rawTarget = e.target as Node | null;
      const target = rawTarget instanceof HTMLElement
        ? rawTarget
        : rawTarget instanceof Element
          ? (rawTarget as unknown as HTMLElement)
          : rawTarget?.parentElement || null;
      if (isLeafOverlayOrControl(target)) {
        leafTouchSessionRef.current = false;
        leafTappedNodeIdRef.current = null;
        return;
      }

      leafTouchSessionRef.current = true;
      leafPanActivatedRef.current = false;
      leafDragDistRef.current = 0;

      const nodeGroup = target?.closest('[data-leaf-node-id]') as HTMLElement | null;
      leafTappedNodeIdRef.current = nodeGroup ? nodeGroup.getAttribute('data-leaf-node-id') : null;

      if (e.touches.length === 1) {
        const touch = e.touches[0];
        isTouchDraggingRef.current = false;
        touchStartDistRef.current = null;
        touchStartCenterRef.current = null;
        leafTouchStartOriginRef.current = { x: touch.clientX, y: touch.clientY };
        leafDragStartRef.current = { x: touch.clientX - panRef.current.x, y: touch.clientY - panRef.current.y };
        leafLastTouchRef.current = { x: touch.clientX, y: touch.clientY };
      } else if (e.touches.length === 2) {
        if (e.cancelable) e.preventDefault();
        leafTappedNodeIdRef.current = null;
        leafPanActivatedRef.current = true;
        isTouchDraggingRef.current = true;
        setIsDragging(true);

        const rect = el.getBoundingClientRect();
        touchRectRef.current = { left: rect.left, top: rect.top };
        const dist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        touchStartDistRef.current = dist >= 10 ? dist : null;
        touchStartZoomRef.current = zoomRef.current;
        touchStartPanRef.current = { ...panRef.current };
        touchStartCenterRef.current = {
          x: (e.touches[0].clientX + e.touches[1].clientX) / 2 - rect.left,
          y: (e.touches[0].clientY + e.touches[1].clientY) / 2 - rect.top,
        };
      }
    };

    const onNativeTouchMove = (e: TouchEvent) => {
      if (!leafTouchSessionRef.current) return;
      const rawTarget = e.target as Node | null;
      const target = rawTarget instanceof HTMLElement
        ? rawTarget
        : rawTarget instanceof Element
          ? (rawTarget as unknown as HTMLElement)
          : rawTarget?.parentElement || null;
      if (isLeafOverlayOrControl(target) && !leafPanActivatedRef.current) return;

      if (e.touches.length === 1) {
        const touch = e.touches[0];
        const netDist = Math.hypot(
          touch.clientX - leafTouchStartOriginRef.current.x,
          touch.clientY - leafTouchStartOriginRef.current.y
        );
        leafDragDistRef.current = Math.max(leafDragDistRef.current, netDist);
        leafLastTouchRef.current = { x: touch.clientX, y: touch.clientY };

        if (!leafPanActivatedRef.current) {
          if (netDist <= 9) return;
          leafPanActivatedRef.current = true;
          leafTappedNodeIdRef.current = null;
          isTouchDraggingRef.current = true;
          setIsDragging(true);
          leafDragStartRef.current = { x: touch.clientX - panRef.current.x, y: touch.clientY - panRef.current.y };
          if (e.cancelable) e.preventDefault();
          return;
        }

        if (e.cancelable) e.preventDefault();
        const nextPanX = touch.clientX - leafDragStartRef.current.x;
        const nextPanY = touch.clientY - leafDragStartRef.current.y;
        if (!Number.isFinite(nextPanX) || !Number.isFinite(nextPanY)) return;
        panRef.current = { x: nextPanX, y: nextPanY };
        applyLeafTransform(nextPanX, nextPanY, zoomRef.current);
      } else if (e.touches.length === 2) {
        if (e.cancelable) e.preventDefault();
        leafTappedNodeIdRef.current = null;
        leafPanActivatedRef.current = true;
        if (!isTouchDraggingRef.current) {
          isTouchDraggingRef.current = true;
          setIsDragging(true);
        }

        const t1 = e.touches[0];
        const t2 = e.touches[1];
        const dist = Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
        if (!touchStartDistRef.current || touchStartDistRef.current < 10 || !touchStartCenterRef.current) {
          if (dist < 10) return;
          const rect = el.getBoundingClientRect();
          touchRectRef.current = { left: rect.left, top: rect.top };
          touchStartDistRef.current = dist;
          touchStartZoomRef.current = zoomRef.current;
          touchStartPanRef.current = { ...panRef.current };
          touchStartCenterRef.current = {
            x: (t1.clientX + t2.clientX) / 2 - rect.left,
            y: (t1.clientY + t2.clientY) / 2 - rect.top,
          };
          return;
        }
        const rectLeft = touchRectRef.current?.left ?? 0;
        const rectTop = touchRectRef.current?.top ?? 0;
        const curCenterX = (t1.clientX + t2.clientX) / 2 - rectLeft;
        const curCenterY = (t1.clientY + t2.clientY) / 2 - rectTop;
        const scale = dist / touchStartDistRef.current;
        const newZoom = Math.min(Math.max(touchStartZoomRef.current * scale, 0.08), 3.5);
        const beforeX = (touchStartCenterRef.current.x - touchStartPanRef.current.x) / touchStartZoomRef.current;
        const beforeY = (touchStartCenterRef.current.y - touchStartPanRef.current.y) / touchStartZoomRef.current;
        const nextPanX = curCenterX - beforeX * newZoom;
        const nextPanY = curCenterY - beforeY * newZoom;
        if (!Number.isFinite(nextPanX) || !Number.isFinite(nextPanY) || !Number.isFinite(newZoom)) return;
        zoomRef.current = newZoom;
        panRef.current = { x: nextPanX, y: nextPanY };
        applyLeafTransform(nextPanX, nextPanY, newZoom);
      }
    };

    const onNativeTouchEnd = (e: TouchEvent) => {
      if (!leafTouchSessionRef.current) return;

      if (e.touches.length === 1) {
        const touch = e.touches[0];
        touchStartDistRef.current = null;
        touchStartCenterRef.current = null;
        leafPanActivatedRef.current = true;
        isTouchDraggingRef.current = true;
        setIsDragging(true);
        leafDragStartRef.current = { x: touch.clientX - panRef.current.x, y: touch.clientY - panRef.current.y };
        leafLastTouchRef.current = { x: touch.clientX, y: touch.clientY };
        return;
      }

      leafTouchSessionRef.current = false;
      const didPan = leafPanActivatedRef.current || isTouchDraggingRef.current;
      const tappedId = leafTappedNodeIdRef.current;
      const distMoved = leafDragDistRef.current;

      leafPanActivatedRef.current = false;
      leafTappedNodeIdRef.current = null;
      leafDragDistRef.current = 0;
      isTouchDraggingRef.current = false;
      touchStartDistRef.current = null;
      touchStartCenterRef.current = null;
      touchRectRef.current = null;
      setIsDragging(false);

      if (didPan) {
        setZoom(zoomRef.current);
        setPan({ ...panRef.current });
      }

      if (e.type === 'touchend' && !didPan && tappedId && distMoved < 14) {
        if (e.cancelable) e.preventDefault();
        leafLastTouchSelectAtRef.current = Date.now();
        setActiveNodeId(tappedId);
      }
    };

    el.addEventListener('touchstart', onNativeTouchStart, { passive: false });
    el.addEventListener('touchmove', onNativeTouchMove, { passive: false });
    el.addEventListener('touchend', onNativeTouchEnd, { passive: false });
    el.addEventListener('touchcancel', onNativeTouchEnd, { passive: true });
    return () => {
      el.removeEventListener('touchstart', onNativeTouchStart);
      el.removeEventListener('touchmove', onNativeTouchMove);
      el.removeEventListener('touchend', onNativeTouchEnd);
      el.removeEventListener('touchcancel', onNativeTouchEnd);
    };
  }, [isOpen, applyLeafTransform]);

  const getPosterSafeFileStem = useCallback(() => {
    const rawLastName =
      currentRootMember && !isFemaleMemberLocked(currentRootMember, members, privacyUnlocked)
        ? currentRootMember.lastName || 'seddiqi'
        : 'seddiqi';
    const sanitized = rawLastName
      .trim()
      .replace(/[\\/:*?"<>|]+/g, '-')
      .replace(/\s+/g, '-');
    return `shajareh-botanical-tree-${sanitized || 'seddiqi'}`;
  }, [currentRootMember, members, privacyUnlocked]);

  // High-Resolution SVG -> Canvas Renderer (Adaptive 2x-3x Ultra-HD Poster Quality with Safe Mobile Fallback)
  const renderPosterToCanvas = useCallback(async (): Promise<{ canvas: HTMLCanvasElement; scale: number } | null> => {
    if (!svgRef.current) return null;
    const svgElement = svgRef.current;

    const isMobileDevice =
      typeof navigator !== 'undefined' &&
      /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
    const maxPixelBudget = isMobileDevice ? 14_500_000 : 30_000_000;
    const basePixels = Math.max(1, CANVAS_WIDTH * CANVAS_HEIGHT);
    const optimalScale = Math.min(3, Math.max(1.5, Math.sqrt(maxPixelBudget / basePixels)));
    const candidateScales = Array.from(new Set([Number(optimalScale.toFixed(2)), 2, 1.5, 1]))
      .filter((s) => s <= optimalScale + 0.05)
      .sort((a, b) => b - a);

    for (const scale of candidateScales) {
      const targetW = Math.round(CANVAS_WIDTH * scale);
      const targetH = Math.round(CANVAS_HEIGHT * scale);
      const clonedSvg = svgElement.cloneNode(true) as SVGSVGElement;
      clonedSvg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      clonedSvg.setAttribute('width', String(targetW));
      clonedSvg.setAttribute('height', String(targetH));
      clonedSvg.setAttribute('viewBox', `0 0 ${CANVAS_WIDTH} ${CANVAS_HEIGHT}`);

      const svgString = new XMLSerializer().serializeToString(clonedSvg);
      const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
      const blobURL = window.URL.createObjectURL(svgBlob);

      try {
        const loadedImage = await new Promise<HTMLImageElement>((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve(img);
          img.onerror = (err) => reject(err);
          img.src = blobURL;
        });

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const context = canvas.getContext('2d');
        if (!context) {
          window.URL.revokeObjectURL(blobURL);
          continue;
        }
        context.imageSmoothingEnabled = true;
        context.imageSmoothingQuality = 'high';
        context.fillStyle = '#f2e6cf';
        context.fillRect(0, 0, targetW, targetH);
        context.drawImage(loadedImage, 0, 0, targetW, targetH);
        window.URL.revokeObjectURL(blobURL);
        return { canvas, scale };
      } catch {
        window.URL.revokeObjectURL(blobURL);
      }
    }
    return null;
  }, [CANVAS_WIDTH, CANVAS_HEIGHT]);

  // High-Resolution Export to PNG (Lossless Ultra-HD Poster)
  const handleExportPNG = useCallback(async () => {
    if (exportingFormat) return;
    setExportingFormat('png');
    try {
      const rendered = await renderPosterToCanvas();
      if (!rendered) return;
      const { canvas } = rendered;
      const fileName = `${getPosterSafeFileStem()}.png`;

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/png', 1.0)
      );
      if (blob) {
        const url = window.URL.createObjectURL(blob);
        const downloadLink = document.createElement('a');
        downloadLink.href = url;
        downloadLink.download = fileName;
        document.body.appendChild(downloadLink);
        downloadLink.click();
        document.body.removeChild(downloadLink);
        setTimeout(() => window.URL.revokeObjectURL(url), 1500);
      } else {
        const pngURL = canvas.toDataURL('image/png');
        const downloadLink = document.createElement('a');
        downloadLink.href = pngURL;
        downloadLink.download = fileName;
        document.body.appendChild(downloadLink);
        downloadLink.click();
        document.body.removeChild(downloadLink);
      }
      setIsExportMenuOpen(false);
    } finally {
      setExportingFormat(null);
    }
  }, [exportingFormat, renderPosterToCanvas, getPosterSafeFileStem]);

  // High-Resolution Lossless Export to PDF (Print-Grade Poster without Compression Loss)
  const handleExportPDF = useCallback(async () => {
    if (exportingFormat) return;
    setExportingFormat('pdf');
    try {
      const [rendered, jsPdfModule] = await Promise.all([
        renderPosterToCanvas(),
        import('jspdf'),
      ]);
      if (!rendered) return;
      const { canvas } = rendered;
      const { jsPDF } = jsPdfModule;

      const isLandscape = CANVAS_WIDTH >= CANVAS_HEIGHT;
      // Exact poster millimeter canvas matching A2/poster width (594mm) with zero margin or cropping
      const pdfWidthMm = isLandscape ? 594 : 420;
      const pdfHeightMm = Number(((CANVAS_HEIGHT / Math.max(1, CANVAS_WIDTH)) * pdfWidthMm).toFixed(2));

      const pdf = new jsPDF({
        orientation: isLandscape ? 'landscape' : 'portrait',
        unit: 'mm',
        format: [pdfWidthMm, pdfHeightMm],
        compress: false,
      });

      const pngDataUrl = canvas.toDataURL('image/png');
      pdf.addImage(pngDataUrl, 'PNG', 0, 0, pdfWidthMm, pdfHeightMm, undefined, 'NONE');
      pdf.save(`${getPosterSafeFileStem()}.pdf`);
      setIsExportMenuOpen(false);
    } finally {
      setExportingFormat(null);
    }
  }, [exportingFormat, renderPosterToCanvas, CANVAS_WIDTH, CANVAS_HEIGHT, getPosterSafeFileStem]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-0 sm:p-3 overflow-hidden animate-in fade-in duration-200"
      id="traditional-leaf-tree-modal"
      dir={dir}
    >
      <div
        className={`bg-stone-900 border border-amber-900/60 shadow-2xl flex flex-col overflow-hidden ${textAlign} transition-all ${
          isFullscreen ? 'w-full h-full rounded-none' : 'w-full h-full sm:h-[94dvh] sm:max-w-[98vw] rounded-none sm:rounded-3xl'
        }`}
      >
        {/* Top Ornate Control Toolbar (Responsive & Safe-Area Ready so Exit is always visible on mobile) */}
        <div className="bg-gradient-to-r from-[#140d07] via-[#0e261d] to-[#140d07] border-b border-amber-500/35 pt-[max(0.55rem,env(safe-area-inset-top))] pb-2 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] sm:px-6 sm:py-2.5 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-2 shrink-0 shadow-lg text-amber-100">
          {/* Row 1: Title + Pinned Exit/Close Button (Always visible on mobile & iPhone notch) */}
          <div className="flex items-center justify-between gap-2 w-full xl:w-auto min-w-0">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-br from-amber-300 via-amber-500 to-amber-700 p-0.5 shadow-md ring-1 ring-amber-300/40 flex items-center justify-center text-stone-950 shrink-0">
                <Trees className="w-5 h-5 sm:w-6 sm:h-6 stroke-[2.2]" />
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2.5">
                  <h2 className="text-xs sm:text-base font-black text-amber-100 tracking-wide truncate" style={{ fontFamily: "'Amiri', 'Vazirmatn', serif" }}>
                    {tr('درختواره کهن و طبیعی خاندان', 'الشجرة التراثية الطبيعية للعائلة', 'Botanical Ancestral Family Tree')}
                  </h2>
                  <span className="text-[11px] text-amber-300/70 font-medium hidden md:inline whitespace-nowrap shrink-0">
                    {tr('· تنه · شاخه · برگ · گل · شکوفه', '· جذع · غصن · ورقة · زهرة · برعم', '· Trunk · Branch · Leaf · Flower · Blossom')}
                  </span>
                </div>
                <p className="text-[10.5px] sm:text-[11px] text-amber-200/75 truncate">
                  {tr('ریشه بر تنه:', 'الأصل على الجذع:', 'Trunk Root:')} <span className="font-bold text-amber-300">{rootFullName}</span>
                </p>
              </div>
            </div>

            {/* Mobile & Tablet Always-Visible Exit/Close + Fullscreen Controls */}
            <div className="flex items-center gap-1.5 shrink-0 xl:hidden">
              <button
                type="button"
                onClick={() => setIsFullscreen((prev) => !prev)}
                className="min-w-[40px] min-h-[40px] p-2 bg-stone-900/90 hover:bg-stone-800 border border-amber-600/40 text-amber-200 rounded-xl transition-all cursor-pointer flex items-center justify-center active:scale-95"
                title={tr('نمایش تمام‌صفحه', 'عرض بملء الشاشة', 'Toggle Fullscreen')}
              >
                {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] px-3 py-1.5 bg-rose-600 hover:bg-rose-500 active:scale-95 text-white border border-rose-400/70 rounded-xl transition-all cursor-pointer flex items-center gap-1.5 font-black text-xs shadow-md"
                title={tr('بستن و خروج', 'إغلاق وخروج', 'Close & Exit')}
                id="btn-close-leaf-tree-mobile"
              >
                <X className="w-4 h-4 shrink-0" />
                <span>{tr('خروج', 'خروج', 'Close')}</span>
              </button>
            </div>
          </div>

          {/* Row 2 on Mobile / Center+End on Desktop: Depth, Root Switcher, Zoom, Visual Toggles & Desktop Close */}
          <div className="flex items-center justify-between xl:justify-end gap-1.5 sm:gap-2 w-full xl:w-auto overflow-x-auto no-scrollbar pb-0.5 xl:pb-0">
            {/* Generation Depth Selector */}
            <div className="flex items-center gap-1 bg-stone-900/80 border border-amber-600/40 rounded-xl px-2 py-1 text-xs shrink-0">
              <span className="text-[11px] text-amber-300/80 px-1 font-medium whitespace-nowrap hidden sm:inline">
                {tr('عمق نمایش:', 'عمق العرض:', 'Depth:')}
              </span>
              {[2, 3, 4, 5].map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setMaxGenerations(g)}
                  className={`px-2 py-1 sm:py-0.5 rounded-lg text-[11px] sm:text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                    maxGenerations === g
                      ? 'bg-amber-500 text-stone-950 font-black shadow-xs'
                      : 'text-amber-200/70 hover:text-amber-100 hover:bg-stone-800'
                  }`}
                  title={
                    g === 2
                      ? tr('تا شاخه‌ها', 'حتى الأغصان', 'Up to Branches')
                      : g === 3
                        ? tr('تا برگ‌ها', 'حتى الأوراق', 'Up to Leaves')
                        : g === 4
                          ? tr('تا گل‌ها', 'حتى الأزهار', 'Up to Flowers')
                          : tr('تا شکوفه‌ها', 'حتى البراعم', 'Up to Blossoms')
                  }
                >
                  {g === 2
                    ? tr('شاخه‌ها', 'الأغصان', 'Branches')
                    : g === 3
                      ? tr('برگ‌ها', 'الأوراق', 'Leaves')
                      : g === 4
                        ? tr('گل‌ها', 'الأزهار', 'Flowers')
                        : tr('شکوفه‌ها', 'البراعم', 'Blossoms')}
                </button>
              ))}
            </div>

            {/* Change Root Selector Dropdown */}
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setIsSearchOpen((prev) => !prev)}
                className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 rounded-xl text-[11px] sm:text-xs font-bold text-amber-200 transition-all cursor-pointer whitespace-nowrap"
                title={tr('تغییر شخص ریشه تنه اصلی شجره‌نامه', 'تغيير شخص الأصل في جذع الشجرة', 'Change trunk root person')}
              >
                <User className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="hidden sm:inline">
                  {tr('تغییر شخص ریشه تنه', 'تغيير أصل الجذع', 'Change Trunk Root')}{' '}
                  {currentRootMember
                    ? `(${currentRootDisplayName}${
                        currentRootFatherName
                          ? ` - ${tr('نام پدر:', 'اسم الأب:', 'Father:')} ${currentRootFatherName}`
                          : ` - ${tr('بدون ثبت پدر', 'بدون أب مسجل', 'No father listed')}`
                      })`
                    : ''}
                </span>
                <span className="sm:hidden">
                  {tr('تغییر ریشه', 'تغيير الأصل', 'Root')}
                </span>
                <ChevronDown className="w-3.5 h-3.5 shrink-0" />
              </button>

              {isSearchOpen && (
                <div className={`fixed sm:absolute inset-x-3 sm:inset-x-auto ${isRtl ? 'sm:right-0' : 'sm:left-0'} top-28 sm:top-full sm:mt-2 sm:w-80 bg-stone-900 border border-amber-600/60 rounded-2xl shadow-2xl z-50 p-3 space-y-2 ${textAlign} animate-in fade-in zoom-in-95`}>
                  <div className="relative">
                    <Search className={`w-3.5 h-3.5 absolute ${isRtl ? 'right-3' : 'left-3'} top-3 text-amber-400`} />
                    <input
                      type="text"
                      placeholder={tr('جستجوی شخص (با نام یا نام پدر) برای ریشه تنه...', 'ابحث عن الشخص (بالاسم أو اسم الأب) للجذع...', 'Search person (or father name) for root...')}
                      value={memberSearchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      autoFocus
                      className={`w-full ${isRtl ? 'pr-8 pl-3' : 'pl-8 pr-3'} py-1.5 bg-stone-950 border border-amber-800/80 rounded-xl text-xs text-amber-100 focus:outline-none focus:border-amber-400`}
                    />
                  </div>
                  <div className="max-h-60 overflow-y-auto space-y-1 divide-y divide-stone-800">
                    {filteredSearchMembers.map((m) => {
                      const father = m.fatherId && members ? members[m.fatherId] : null;
                      const fatherName = father
                        ? getDisplayMemberName(father, members, privacyUnlocked, language)
                        : '';
                      const mFullName = getDisplayMemberName(m, members, privacyUnlocked, language);
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            setSelectedRootId(m.id);
                            setIsSearchOpen(false);
                            setSearchQuery('');
                            handleResetZoom();
                          }}
                          className={`w-full p-2 ${textAlign} rounded-lg text-xs flex items-center justify-between hover:bg-amber-500/20 transition-all cursor-pointer ${
                            m.id === selectedRootId ? 'bg-amber-500/25 text-amber-300 font-bold' : 'text-amber-100'
                          }`}
                        >
                          <div className={`flex flex-col ${textAlign} min-w-0 px-1`}>
                            <span className="truncate font-bold text-xs">{mFullName}</span>
                            <span className="text-[10px] text-amber-300/80 font-normal">
                              {fatherName
                                ? `${tr('نام پدر:', 'اسم الأب:', 'Father:')} ${fatherName}`
                                : tr('ریشه تبار (بدون ثبت پدر)', 'جذر النسب (بدون أب مسجل)', 'Lineage Root (No father recorded)')}
                            </span>
                          </div>
                          {m.id === selectedRootId && <Check className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Quick Canvas Member Search */}
            <div className="relative hidden 2xl:block w-44 shrink-0">
              <Search className={`w-3.5 h-3.5 absolute ${isRtl ? 'right-2.5' : 'left-2.5'} top-2.5 text-amber-400`} />
              <input
                type="text"
                placeholder={tr('جستجوی شخص در درخت...', 'البحث عن شخص في الشجرة...', 'Search in tree...')}
                value={leafSearchQuery}
                onChange={(e) => setLeafSearchQuery(e.target.value)}
                className={`w-full ${isRtl ? 'pr-8 pl-3' : 'pl-8 pr-3'} py-1 bg-stone-900/90 border border-amber-700/50 rounded-xl text-xs text-amber-100 focus:outline-none focus:border-amber-400 placeholder-amber-200/40`}
              />
            </div>

            {/* Controls and Desktop Close */}
            <div className="flex items-center gap-1.5 shrink-0">
              {/* Zoom Controls */}
              <div className="hidden sm:flex items-center bg-stone-900/90 border border-amber-600/40 rounded-xl p-0.5">
                <button
                  type="button"
                  onClick={handleZoomIn}
                  className="p-1.5 hover:bg-stone-800 text-amber-200 rounded-lg transition-all cursor-pointer"
                  title={tr('بزرگ‌نمایی', 'تكبير', 'Zoom In')}
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleResetZoom}
                  className="px-2 py-1 hover:bg-stone-800 text-amber-300 text-xs font-mono font-bold cursor-pointer"
                  title={tr('اندازه پیش‌فرض', 'الحجم الافتراضي', 'Default Zoom')}
                >
                  {fmtDigits(Math.round(zoom * 100))}%
                </button>
                <button
                  type="button"
                  onClick={handleZoomOut}
                  className="p-1.5 hover:bg-stone-800 text-amber-200 rounded-lg transition-all cursor-pointer"
                  title={tr('کوچک‌نمایی', 'تصغير', 'Zoom Out')}
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
              </div>

              {/* Generational Grid Alignment Guides Toggle */}
              <button
                type="button"
                onClick={() => setShowGridGuides((prev) => !prev)}
                className={`p-1.5 sm:px-2.5 sm:py-1.5 border rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-md cursor-pointer whitespace-nowrap ${
                  showGridGuides
                    ? 'bg-amber-600/30 border-amber-500 text-amber-200'
                    : 'bg-stone-900/90 hover:bg-stone-800 border-amber-600/40 text-amber-200/60'
                }`}
                title={tr('نمایش یا پنهان کردن خطوط تراز شبکه‌ای نسل‌ها (گرید)', 'إظهار أو إخفاء خطوط محاذاة الأجيال', 'Toggle Generational Grid Guides')}
              >
                <Grid className="w-3.5 h-3.5 text-amber-400" />
                <span className="hidden md:inline">{tr('تراز شبکه‌ای', 'شبكة الأجيال', 'Grid Guides')}</span>
              </button>

              {/* Traditional Boteh-Jegheh Frame Toggle */}
              <button
                type="button"
                onClick={() => setShowBotehFrame((prev) => !prev)}
                className={`p-1.5 sm:px-2.5 sm:py-1.5 border rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-md cursor-pointer whitespace-nowrap ${
                  showBotehFrame
                    ? 'bg-amber-600/30 border-amber-500 text-amber-200'
                    : 'bg-stone-900/90 hover:bg-stone-800 border-amber-600/40 text-amber-200/60'
                }`}
                title={tr('نمایش یا پنهان کردن قاب سنتی بته‌جقه دور بوم', 'إظهار أو إخفاء الإطار الزخرفي التراثي', 'Toggle Traditional Ornamental Frame')}
              >
                <span className="text-sm">⚜️</span>
                <span className="hidden md:inline">{tr('قاب بته‌جقه', 'الإطار التراثي', 'Ornate Frame')}</span>
              </button>

              {/* Display Fields Settings Button (نام - نام خانوادگی - نام همسر - خاندان) */}
              <button
                type="button"
                id="btn-leaf-display-settings"
                onClick={() => setIsDisplaySettingsOpen(true)}
                className="p-1.5 sm:px-2.5 sm:py-1.5 bg-stone-900/90 hover:bg-stone-800 border border-amber-500/55 text-amber-200 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-md cursor-pointer whitespace-nowrap active:scale-95"
                title={tr('تنظیمات نمایش (نام، نام خانوادگی، نام همسر، خاندان)', 'إعدادات العرض (الاسم، العائلة، الزوج، القبيلة)', 'Display Settings (First, Last, Spouse, Clan)')}
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>{tr('تنظیمات نمایش', 'إعدادات العرض', 'Display')}</span>
                <span className="px-1.5 py-0.2 rounded-md bg-amber-500/20 border border-amber-400/40 text-[10px] font-black text-amber-300">
                  {fmtDigits(
                    [
                      displaySettings.showFirstName,
                      displaySettings.showLastName,
                      displaySettings.showSpouseName,
                      displaySettings.showClan,
                    ].filter(Boolean).length
                  )}
                  /{fmtDigits(4)}
                </span>
              </button>

              {/* Export High-Res Poster Button (PDF & PNG Dual Format Selector) */}
              <button
                type="button"
                id="btn-export-leaf-poster"
                disabled={exportingFormat !== null}
                onClick={() => setIsExportMenuOpen((prev) => !prev)}
                className="p-1.5 sm:px-2.5 sm:py-2 bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-500 hover:to-amber-600 disabled:opacity-60 text-stone-950 font-black rounded-xl text-xs transition-all flex items-center gap-1.5 shadow-md cursor-pointer whitespace-nowrap"
                title={tr('دریافت پوستر با کیفیت اصلی (PDF و PNG)', 'تنزيل الملصق بجودة عالية (PDF و PNG)', 'Download High-Res Tree Poster (PDF & PNG)')}
              >
                {exportingFormat ? (
                  <RotateCcw className="w-4 h-4 animate-spin shrink-0" />
                ) : (
                  <Download className="w-4 h-4 shrink-0" />
                )}
                <span>
                  {exportingFormat === 'pdf'
                    ? tr('در حال ساخت PDF...', 'جاري إنشاء PDF...', 'Exporting PDF...')
                    : exportingFormat === 'png'
                      ? tr('در حال ساخت PNG...', 'جاري إنشاء PNG...', 'Exporting PNG...')
                      : tr('دریافت پوستر', 'تنزيل الملصق', 'Export Poster')}
                </span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isExportMenuOpen ? 'rotate-180' : ''}`} />
              </button>

              {/* Desktop Fullscreen Button */}
              <button
                type="button"
                onClick={() => setIsFullscreen((prev) => !prev)}
                className="hidden xl:flex p-2 hover:bg-stone-800 text-amber-200 rounded-xl transition-all cursor-pointer items-center justify-center"
                title={tr('نمایش تمام‌صفحه', 'عرض بملء الشاشة', 'Toggle Fullscreen')}
              >
                {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>

              {/* Desktop Close Button */}
              <button
                type="button"
                onClick={onClose}
                className="hidden xl:flex items-center gap-1.5 px-3 py-2 bg-rose-600/90 hover:bg-rose-600 text-white border border-rose-400/50 rounded-xl transition-all cursor-pointer font-black text-xs shadow-md"
                title={tr('بستن و خروج', 'إغلاق وخروج', 'Close Window')}
                id="btn-close-leaf-tree-desktop"
              >
                <X className="w-4 h-4" />
                <span>{tr('خروج', 'خروج', 'Close')}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Main Canvas Viewport Area */}
        <div
          ref={containerRef}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          className={`flex-1 relative overflow-hidden bg-stone-950 touch-none select-none ${isDragging ? 'cursor-grabbing canvas-is-dragging' : 'cursor-grab'}`}
          style={{ touchAction: 'none', WebkitTouchCallout: 'none' }}
        >
          {/* SVG Botanical Family Tree Canvas (Mathematically centered & fitted) */}
          <div
            ref={leafTransformLayerRef}
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              width: `${CANVAS_WIDTH}px`,
              height: `${CANVAS_HEIGHT}px`,
              transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
              transformOrigin: '0 0',
              transition: isDragging ? 'none' : 'transform 0.1s ease-out',
            }}
            className="pointer-events-auto select-none"
          >
            <svg
              ref={svgRef}
              viewBox={`0 0 ${CANVAS_WIDTH} ${CANVAS_HEIGHT}`}
              className="w-full h-full"
              xmlns="http://www.w3.org/2000/svg"
            >
              <defs>
                {/* 1. Antique Parchment & Atmosphere Background (کاغذ آهارمهره کهن و نورپردازی طبیعی) */}
                <radialGradient id="parchmentGround" cx="50%" cy="44%" r="68%">
                  <stop offset="0%" stopColor="#fffdf7" />
                  <stop offset="42%" stopColor="#fbf5e6" />
                  <stop offset="76%" stopColor="#f2e6cf" />
                  <stop offset="100%" stopColor="#dfc9a6" />
                </radialGradient>

                {/* Subtle Handmade Vellum Paper Texture Pattern */}
                <pattern id="vellumFiberPattern" width="120" height="120" patternUnits="userSpaceOnUse">
                  <path d="M 10 18 Q 35 15, 62 20 M 70 48 Q 95 45, 114 52 M 16 86 Q 48 83, 80 88 M 34 112 Q 66 108, 98 113" stroke="#9e7b4f" strokeWidth="0.45" opacity="0.08" fill="none" />
                  <circle cx="24" cy="38" r="0.7" fill="#8b6233" opacity="0.10" />
                  <circle cx="88" cy="22" r="0.6" fill="#8b6233" opacity="0.09" />
                  <circle cx="56" cy="72" r="0.8" fill="#a0743f" opacity="0.08" />
                  <circle cx="106" cy="96" r="0.6" fill="#8b6233" opacity="0.09" />
                </pattern>

                {/* Warm Antique Sepia Corner Vignette */}
                <radialGradient id="parchmentVignette" cx="50%" cy="48%" r="72%">
                  <stop offset="58%" stopColor="#8a6230" stopOpacity="0" />
                  <stop offset="88%" stopColor="#7a5122" stopOpacity="0.09" />
                  <stop offset="100%" stopColor="#4f3010" stopOpacity="0.22" />
                </radialGradient>

                {/* Golden Horizon Dawn Haze behind Mount Karyan */}
                <linearGradient id="horizonDawnGlow" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#fff8e1" stopOpacity="0" />
                  <stop offset="55%" stopColor="#fde3a7" stopOpacity="0.32" />
                  <stop offset="100%" stopColor="#f3c57a" stopOpacity="0.45" />
                </linearGradient>

                {/* Sunbeam radiance filtering through canopy */}
                <radialGradient id="sunbeamGlow" cx="50%" cy="35%" r="52%">
                  <stop offset="0%" stopColor="#fffbe8" stopOpacity="0.65" />
                  <stop offset="45%" stopColor="#fde09e" stopOpacity="0.24" />
                  <stop offset="100%" stopColor="#f7c873" stopOpacity="0" />
                </radialGradient>

                {/* Crystal Karyan Spring Stream Gradient */}
                <linearGradient id="karezStreamGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#7ec8c8" stopOpacity="0.7" />
                  <stop offset="50%" stopColor="#a9e2e2" stopOpacity="0.85" />
                  <stop offset="100%" stopColor="#4da3a9" stopOpacity="0.75" />
                </linearGradient>

                {/* Earthy Grassy Hill & Meadow Gradient */}
                <linearGradient id="grassyHill" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#44824c" />
                  <stop offset="22%" stopColor="#2e6239" />
                  <stop offset="58%" stopColor="#1c4026" />
                  <stop offset="100%" stopColor="#0d2113" />
                </linearGradient>

                {/* Ancient Trunk Bark Wood Gradients (گره‌های طبیعی و چوب کهنسال گردو) */}
                <linearGradient id="trunkBarkGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#251206" />
                  <stop offset="18%" stopColor="#43220e" />
                  <stop offset="35%" stopColor="#693717" />
                  <stop offset="52%" stopColor="#874d23" />
                  <stop offset="70%" stopColor="#572c12" />
                  <stop offset="88%" stopColor="#371a09" />
                  <stop offset="100%" stopColor="#1e0c03" />
                </linearGradient>

                <linearGradient id="branchBarkGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#965f32" />
                  <stop offset="40%" stopColor="#6a3b1a" />
                  <stop offset="100%" stopColor="#3a1c09" />
                </linearGradient>

                {/* Moss Velvet & Canopy Foliage Cloud Gradients */}
                <linearGradient id="mossVelvetGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#8cb33e" />
                  <stop offset="50%" stopColor="#4f772d" />
                  <stop offset="100%" stopColor="#1b4332" />
                </linearGradient>

                <radialGradient id="canopyDeepGrad" cx="45%" cy="40%" r="55%">
                  <stop offset="0%" stopColor="#1f4f32" stopOpacity="0.92" />
                  <stop offset="65%" stopColor="#153823" stopOpacity="0.78" />
                  <stop offset="100%" stopColor="#0f2919" stopOpacity="0" />
                </radialGradient>

                <radialGradient id="canopyMidGrad" cx="45%" cy="38%" r="55%">
                  <stop offset="0%" stopColor="#4c8c3e" stopOpacity="0.88" />
                  <stop offset="65%" stopColor="#2e6331" stopOpacity="0.72" />
                  <stop offset="100%" stopColor="#1e4724" stopOpacity="0" />
                </radialGradient>

                <radialGradient id="canopySunGrad" cx="42%" cy="32%" r="58%">
                  <stop offset="0%" stopColor="#a7d14d" stopOpacity="0.85" />
                  <stop offset="60%" stopColor="#6ea335" stopOpacity="0.62" />
                  <stop offset="100%" stopColor="#3c6e29" stopOpacity="0" />
                </radialGradient>

                <radialGradient id="trunkGroundShadowGrad" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#091a0d" stopOpacity="0.65" />
                  <stop offset="60%" stopColor="#0d2413" stopOpacity="0.32" />
                  <stop offset="100%" stopColor="#0d2413" stopOpacity="0" />
                </radialGradient>

                {/* Persian Illuminated Gold Leaf (زرین ناب تذهیب) */}
                <linearGradient id="goldRimGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#fff8db" />
                  <stop offset="25%" stopColor="#fed25a" />
                  <stop offset="55%" stopColor="#d4af37" />
                  <stop offset="85%" stopColor="#966e13" />
                  <stop offset="100%" stopColor="#f3c957" />
                </linearGradient>

                {/* Persian Lapis Lazuli Gradient (لاجورد اصیل) */}
                <linearGradient id="persianLapisGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#1d3557" />
                  <stop offset="60%" stopColor="#0d1b2a" />
                  <stop offset="100%" stopColor="#050a10" />
                </linearGradient>

                {/* Persian Illuminated Turquoise Sky Gradient */}
                <linearGradient id="persianTurquoiseSky" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#005866" />
                  <stop offset="28%" stopColor="#0b747e" />
                  <stop offset="55%" stopColor="#259ca6" />
                  <stop offset="72%" stopColor="#6dc1be" />
                  <stop offset="84%" stopColor="#f5aba7" />
                  <stop offset="93%" stopColor="#fad7cd" />
                  <stop offset="100%" stopColor="#fae4dc" />
                </linearGradient>

                {/* Silver-Ash Bark Gradients */}
                <linearGradient id="ashTrunkGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#756e62" />
                  <stop offset="20%" stopColor="#aba396" />
                  <stop offset="48%" stopColor="#eae5de" />
                  <stop offset="75%" stopColor="#beb6a9" />
                  <stop offset="100%" stopColor="#70695c" />
                </linearGradient>

                <linearGradient id="ashBranchGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#dfd9d1" />
                  <stop offset="50%" stopColor="#b8b1a4" />
                  <stop offset="100%" stopColor="#878072" />
                </linearGradient>

                {/* Botanical Leaf Palette */}
                <linearGradient id="amberLeafGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#ffe58f" />
                  <stop offset="30%" stopColor="#e5a73b" />
                  <stop offset="75%" stopColor="#b57a22" />
                  <stop offset="100%" stopColor="#6d450d" />
                </linearGradient>

                <linearGradient id="oliveLeafGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#d2ee7f" />
                  <stop offset="35%" stopColor="#8eae39" />
                  <stop offset="75%" stopColor="#5d7b1d" />
                  <stop offset="100%" stopColor="#36490f" />
                </linearGradient>

                <linearGradient id="emeraldLeafGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#7be1a2" />
                  <stop offset="32%" stopColor="#2e8c53" />
                  <stop offset="75%" stopColor="#195932" />
                  <stop offset="100%" stopColor="#0d351b" />
                </linearGradient>

                <linearGradient id="springLeafGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#e1faaa" />
                  <stop offset="35%" stopColor="#8bcf23" />
                  <stop offset="75%" stopColor="#528312" />
                  <stop offset="100%" stopColor="#36540c" />
                </linearGradient>

                {/* Crimson Red Martyr Leaf (برگ سرخ یاقوتی شهیدان) */}
                <linearGradient id="martyrLeafGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#ff758f" />
                  <stop offset="30%" stopColor="#e6194b" />
                  <stop offset="70%" stopColor="#b5173f" />
                  <stop offset="100%" stopColor="#5c071d" />
                </linearGradient>

                <linearGradient id="goldStarGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#fff8e1" />
                  <stop offset="25%" stopColor="#ffd54f" />
                  <stop offset="65%" stopColor="#d49424" />
                  <stop offset="100%" stopColor="#7a4e0c" />
                </linearGradient>

                <linearGradient id="violetBlossomGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#ffffff" />
                  <stop offset="40%" stopColor="#f7ebff" />
                  <stop offset="78%" stopColor="#cfb6eb" />
                  <stop offset="100%" stopColor="#8d68ba" />
                </linearGradient>

                <linearGradient id="blushBlossomInnerGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#ffffff" />
                  <stop offset="55%" stopColor="#ffe5f1" />
                  <stop offset="100%" stopColor="#e4b7d6" />
                </linearGradient>

                <linearGradient id="sealEmeraldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#1f693e" />
                  <stop offset="40%" stopColor="#0d4023" />
                  <stop offset="85%" stopColor="#052613" />
                  <stop offset="100%" stopColor="#021208" />
                </linearGradient>

                <linearGradient id="flowerPetalGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#ffd6df" />
                  <stop offset="28%" stopColor="#ff7a96" />
                  <stop offset="68%" stopColor="#c41949" />
                  <stop offset="100%" stopColor="#6b0a22" />
                </linearGradient>

                <linearGradient id="flowerInnerPetalGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#fff0f4" />
                  <stop offset="50%" stopColor="#ff9eb5" />
                  <stop offset="100%" stopColor="#e03a68" />
                </linearGradient>

                <linearGradient id="leafSheenGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#ffffff" stopOpacity="0.65" />
                  <stop offset="45%" stopColor="#ffffff" stopOpacity="0.2" />
                  <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
                </linearGradient>

                <linearGradient id="meadowGrassGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#4f7e38" />
                  <stop offset="35%" stopColor="#3d642a" />
                  <stop offset="75%" stopColor="#264417" />
                  <stop offset="100%" stopColor="#14260a" />
                </linearGradient>

                {/* Ancestor Sacred Radiant Halo Aura (هاله نورانی سلسله خاندان) */}
                <radialGradient id="ancestorHaloGlow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#ffffff" stopOpacity="1" />
                  <stop offset="28%" stopColor="#fffdf2" stopOpacity="0.9" />
                  <stop offset="55%" stopColor="#ffea9f" stopOpacity="0.6" />
                  <stop offset="78%" stopColor="#fed25a" stopOpacity="0.3" />
                  <stop offset="100%" stopColor="#d4af37" stopOpacity="0" />
                </radialGradient>

                <radialGradient id="ancestorHaloOuter" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#fff8db" stopOpacity="0.45" />
                  <stop offset="50%" stopColor="#fed25a" stopOpacity="0.18" />
                  <stop offset="100%" stopColor="#fed25a" stopOpacity="0" />
                </radialGradient>

                <radialGradient id="ancestorIvorySilk" cx="50%" cy="40%" r="55%">
                  <stop offset="0%" stopColor="#ffffff" />
                  <stop offset="35%" stopColor="#fffef5" />
                  <stop offset="70%" stopColor="#fdf7e3" />
                  <stop offset="90%" stopColor="#f8ecc8" />
                  <stop offset="100%" stopColor="#ebd6a2" />
                </radialGradient>

                <filter id="sacredWhiteHaloGlow" x="-45%" y="-45%" width="190%" height="190%">
                  <feDropShadow dx="0" dy="0" stdDeviation="5" floodColor="#ffffff" floodOpacity="1" />
                  <feDropShadow dx="0" dy="0" stdDeviation="15" floodColor="#ffd700" floodOpacity="0.8" />
                  <feDropShadow dx="0" dy="0" stdDeviation="28" floodColor="#fed25a" floodOpacity="0.45" />
                </filter>

                {/* Filters */}
                <filter id="naturalShadow" x="-20%" y="-20%" width="140%" height="140%">
                  <feDropShadow dx="0" dy="4" stdDeviation="5" floodColor="#000000" floodOpacity="0.45" />
                </filter>
                <filter id="leafGlow" x="-20%" y="-20%" width="140%" height="140%">
                  <feDropShadow dx="0" dy="2" stdDeviation="3" floodColor="#041f17" floodOpacity="0.32" />
                </filter>
                <filter id="woodCarveShadow" x="-20%" y="-20%" width="140%" height="140%">
                  <feDropShadow dx="0" dy="2" stdDeviation="1" floodColor="#120601" floodOpacity="0.95" />
                  <feDropShadow dx="0" dy="-1" stdDeviation="0.4" floodColor="#ffeaa7" floodOpacity="0.4" />
                </filter>
                <filter id="goldShine" x="-30%" y="-30%" width="160%" height="160%">
                  <feDropShadow dx="0" dy="2.5" stdDeviation="4" floodColor="#543900" floodOpacity="0.55" />
                </filter>
                <filter id="martyrGlow" x="-30%" y="-30%" width="160%" height="160%">
                  <feDropShadow dx="0" dy="0" stdDeviation="6" floodColor="#ff0033" floodOpacity="0.75" />
                </filter>
                {/* Traditional Walnut Lacquer Frame Gradient */}
                <linearGradient id="frameWoodGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#3d1d10" />
                  <stop offset="45%" stopColor="#251006" />
                  <stop offset="85%" stopColor="#140602" />
                  <stop offset="100%" stopColor="#2e1409" />
                </linearGradient>

                {/* Persian Boteh-Jegheh (Paisley) Motif for Perimeter Border */}
                <g id="border-boteh-motif">
                  <path
                    d="M 0 16 C 11 16, 15 7, 13 -2 C 11 -12, 4 -22, -1 -28 C -5 -33, -11 -34, -10 -28 C -9 -22, -2 -17, -4 -12 C -6 -7, -15 -3, -15 7 C -15 14, -9 16, 0 16 Z"
                    fill="#241108"
                    stroke="#d4af37"
                    strokeWidth="1.2"
                  />
                  <path
                    d="M 0 13 C 8 13, 11 6, 9 -1 C 7 -9, 3 -17, -1 -22 C -4 -25, -7 -25, -6 -21 C -5 -17, 0 -13, -2 -9 C -4 -5, -10 -2, -10 5 C -10 11, -6 13, 0 13 Z"
                    fill="#781919"
                  />
                  <circle cx="0" cy="4" r="2.2" fill="#fed25a" />
                  <circle cx="2" cy="-4" r="1.4" fill="#ffd700" />
                  <circle cx="-2" cy="-12" r="1.1" fill="#ffeaa7" />
                </g>

                {/* Persian Corner Latchak (Corner Ornament) Motif */}
                <g id="corner-latchak-motif">
                  <path
                    d="M 0 0 L 74 0 C 70 28, 48 48, 28 58 C 12 65, 0 74, 0 74 Z"
                    fill="#201008"
                    stroke="#d4af37"
                    strokeWidth="1.8"
                  />
                  <path
                    d="M 0 0 L 56 0 C 52 20, 36 36, 20 44 C 9 49, 0 56, 0 56 Z"
                    fill="#10424e"
                  />
                  <circle cx="20" cy="20" r="5" fill="#ffd700" />
                  <circle cx="20" cy="20" r="2.6" fill="#781919" />
                </g>

                {/* Persian Illuminated Circular Shamsah Medallion */}
                <g id="shamsah-medallion" filter="url(#goldShine)">
                  {[0, 22.5, 45, 67.5, 90, 112.5, 135, 157.5, 180, 202.5, 225, 247.5, 270, 292.5, 315, 337.5].map((ang) => (
                    <polygon
                      key={`shamsah_ray_${ang}`}
                      points="0,-38 5,-28 -5,-28"
                      fill="#fed25a"
                      stroke="#b57a22"
                      strokeWidth="0.5"
                      transform={`rotate(${ang})`}
                    />
                  ))}
                  <circle cx="0" cy="0" r="30" fill="url(#goldRimGrad)" stroke="#7a4e0c" strokeWidth="1.6" />
                  <circle cx="0" cy="0" r="25" fill="#0f4c5c" stroke="#ffd700" strokeWidth="1" />
                  <circle cx="0" cy="0" r="19" fill="url(#goldRimGrad)" />
                  <circle cx="0" cy="0" r="14" fill="#781919" stroke="#ffd700" strokeWidth="0.8" />
                  <circle cx="0" cy="0" r="5.5" fill="#ffd700" />
                </g>

                {/* Natural Miniature Persian Accessory Foliage Sprout (خوشه برگچه‌های طبیعی نگارگری روی شاخه‌ها) */}
                <g id="accessory-leaf-cluster">
                  {/* Sinuous woody twig */}
                  <path d="M 0 0 Q 10 -8, 22 -14" stroke="#4a250e" strokeWidth="1.8" fill="none" strokeLinecap="round" />
                  
                  {/* Terminal Leaf */}
                  <g transform="translate(22, -14) rotate(-28) scale(0.48)">
                    <path
                      d="M 0 -42 C 22 -24, 24 10, 0 20 C -24 10, -22 -24, 0 -42 Z"
                      fill="url(#emeraldLeafGrad)"
                      stroke="#9fe870"
                      strokeWidth="1.2"
                    />
                    <path d="M 0 16 L 0 -38" stroke="#e4f7a2" strokeWidth="1.2" opacity="0.75" />
                    <path d="M 0 -22 Q 12 -18, 17 -14" stroke="#e4f7a2" strokeWidth="0.8" opacity="0.6" fill="none" />
                    <path d="M 0 -22 Q -12 -18, -17 -14" stroke="#e4f7a2" strokeWidth="0.8" opacity="0.6" fill="none" />
                    <path d="M 0 -8 Q 14 -4, 19 2" stroke="#e4f7a2" strokeWidth="0.8" opacity="0.6" fill="none" />
                    <path d="M 0 -8 Q -14 -4, -19 2" stroke="#e4f7a2" strokeWidth="0.8" opacity="0.6" fill="none" />
                  </g>

                  {/* Lateral Leaf */}
                  <g transform="translate(11, -7) rotate(36) scale(0.4)">
                    <path
                      d="M 0 -42 C 22 -24, 24 10, 0 20 C -24 10, -22 -24, 0 -42 Z"
                      fill="url(#oliveLeafGrad)"
                      stroke="#a3e870"
                      strokeWidth="1.2"
                    />
                    <path d="M 0 16 L 0 -38" stroke="#e4f7a2" strokeWidth="1.2" opacity="0.75" />
                  </g>

                  {/* Delicate blossom bud */}
                  <circle cx="23" cy="-14" r="2.8" fill="#ffffff" stroke="#c9184a" strokeWidth="0.8" />
                  <circle cx="23" cy="-14" r="1.2" fill="#ffd700" />
                </g>
              </defs>

              {/* BACKGROUND CANVAS SCENERY: Antique Parchment (سبک پوست آهارمهره نگارگری و تذهیب زرین) */}
              <g id="parchment-scenery">
                <rect x="0" y="0" width={CANVAS_WIDTH} height={CANVAS_HEIGHT} fill="url(#parchmentGround)" />
                <rect x="0" y="0" width={CANVAS_WIDTH} height={CANVAS_HEIGHT} fill="url(#vellumFiberPattern)" />
                <rect x="0" y="0" width={CANVAS_WIDTH} height={CANVAS_HEIGHT} fill="url(#parchmentVignette)" />
                <circle cx={TRUNK_BASE_X} cy={Math.round(CANVAS_HEIGHT * 0.36)} r={Math.max(780, CANVAS_WIDTH * 0.44)} fill="url(#sunbeamGlow)" />

                {/* Golden Dawn Mist along Karyan Horizon */}
                <rect
                  x="0"
                  y={Math.max(420, 650 + groundDy)}
                  width={CANVAS_WIDTH}
                  height={380}
                  fill="url(#horizonDawnGlow)"
                />

                {/* Golden Leaf Flecks (افشان زرین نگارگری در حاشیه آسمان) */}
                <g fill="#d4af37" opacity="0.38" pointerEvents="none">
                  {[
                    [0.09, 0.10, 2.2], [0.13, 0.15, 1.4], [0.16, 0.08, 1.8], [0.07, 0.22, 1.6], [0.11, 0.28, 1.2],
                    [0.91, 0.10, 2.2], [0.87, 0.15, 1.4], [0.84, 0.08, 1.8], [0.93, 0.22, 1.6], [0.89, 0.28, 1.2],
                    [0.21, 0.12, 1.3], [0.79, 0.12, 1.3], [0.06, 0.39, 1.8], [0.94, 0.39, 1.8],
                  ].map(([rx, ry, rad], idx) => (
                    <circle
                      key={`afshan_${idx}`}
                      cx={Math.round(CANVAS_WIDTH * rx)}
                      cy={Math.round(CANVAS_HEIGHT * ry)}
                      r={rad}
                    />
                  ))}
                </g>

                {/* Dual Gold Illuminated Border */}
                <rect
                  x="28"
                  y="28"
                  width={CANVAS_WIDTH - 56}
                  height={CANVAS_HEIGHT - 56}
                  rx="24"
                  fill="none"
                  stroke="url(#goldRimGrad)"
                  strokeWidth="2.6"
                  opacity="0.85"
                />
                <rect
                  x="36"
                  y="36"
                  width={CANVAS_WIDTH - 72}
                  height={CANVAS_HEIGHT - 72}
                  rx="18"
                  fill="none"
                  stroke="#8a611a"
                  strokeWidth="1.1"
                  opacity="0.52"
                  strokeDasharray="8 6"
                />

                {/* Corner Arabesque Finials */}
                <g stroke="url(#goldRimGrad)" strokeWidth="1.6" fill="none" opacity="0.82">
                  <path d="M 40 112 Q 56 56, 112 40 M 64 40 Q 64 64, 40 64" />
                  <path d={`M ${CANVAS_WIDTH - 40} 112 Q ${CANVAS_WIDTH - 56} 56, ${CANVAS_WIDTH - 112} 40 M ${CANVAS_WIDTH - 64} 40 Q ${CANVAS_WIDTH - 64} 64, ${CANVAS_WIDTH - 40} 64`} />
                  <path d={`M 40 ${CANVAS_HEIGHT - 112} Q 56 ${CANVAS_HEIGHT - 56}, 112 ${CANVAS_HEIGHT - 40} M 64 ${CANVAS_HEIGHT - 40} Q 64 ${CANVAS_HEIGHT - 64}, 40 ${CANVAS_HEIGHT - 64}`} />
                  <path d={`M ${CANVAS_WIDTH - 40} ${CANVAS_HEIGHT - 112} Q ${CANVAS_WIDTH - 56} ${CANVAS_HEIGHT - 56}, ${CANVAS_WIDTH - 112} ${CANVAS_HEIGHT - 40} M ${CANVAS_WIDTH - 64} ${CANVAS_HEIGHT - 40} Q ${CANVAS_WIDTH - 64} ${CANVAS_HEIGHT - 64}, ${CANVAS_WIDTH - 40} ${CANVAS_HEIGHT - 64}`} />
                </g>

                {/* Mount Karyan Layered Mineral Silhouettes (کوه‌های کهن کاریان در غبار طلایی سحر) */}
                <path
                  d={`M 0 ${920 + groundDy} Q ${CANVAS_WIDTH * 0.12} ${820 + groundDy}, ${CANVAS_WIDTH * 0.25} ${865 + groundDy} T ${TRUNK_BASE_X} ${805 + groundDy} T ${CANVAS_WIDTH * 0.75} ${855 + groundDy} Q ${CANVAS_WIDTH * 0.88} ${812 + groundDy}, ${CANVAS_WIDTH} ${888 + groundDy} L ${CANVAS_WIDTH} ${CANVAS_HEIGHT} L 0 ${CANVAS_HEIGHT} Z`}
                  fill="#cbbca2"
                  opacity="0.34"
                />
                <path
                  d={`M 0 ${968 + groundDy} Q ${CANVAS_WIDTH * 0.17} ${902 + groundDy}, ${CANVAS_WIDTH * 0.33} ${940 + groundDy} T ${CANVAS_WIDTH * 0.67} ${898 + groundDy} Q ${CANVAS_WIDTH * 0.83} ${888 + groundDy}, ${CANVAS_WIDTH} ${952 + groundDy} L ${CANVAS_WIDTH} ${CANVAS_HEIGHT} L 0 ${CANVAS_HEIGHT} Z`}
                  fill="#9eb39e"
                  opacity="0.46"
                />

                {/* Distant Miniature Birds */}
                <g stroke="#5a6e60" strokeWidth="1.8" fill="none" strokeLinecap="round" opacity="0.62">
                  <path d={`M ${TRUNK_BASE_X - 550} ${420 + Math.round(groundDy * 0.45)} Q ${TRUNK_BASE_X - 540} ${410 + Math.round(groundDy * 0.45)}, ${TRUNK_BASE_X - 532} ${420 + Math.round(groundDy * 0.45)} Q ${TRUNK_BASE_X - 524} ${410 + Math.round(groundDy * 0.45)}, ${TRUNK_BASE_X - 514} ${420 + Math.round(groundDy * 0.45)}`} />
                  <path d={`M ${TRUNK_BASE_X - 515} ${440 + Math.round(groundDy * 0.45)} Q ${TRUNK_BASE_X - 507} ${432 + Math.round(groundDy * 0.45)}, ${TRUNK_BASE_X - 500} ${440 + Math.round(groundDy * 0.45)} Q ${TRUNK_BASE_X - 493} ${432 + Math.round(groundDy * 0.45)}, ${TRUNK_BASE_X - 485} ${440 + Math.round(groundDy * 0.45)}`} />
                  <path d={`M ${TRUNK_BASE_X + 520} ${430 + Math.round(groundDy * 0.45)} Q ${TRUNK_BASE_X + 530} ${420 + Math.round(groundDy * 0.45)}, ${TRUNK_BASE_X + 538} ${430 + Math.round(groundDy * 0.45)} Q ${TRUNK_BASE_X + 546} ${420 + Math.round(groundDy * 0.45)}, ${TRUNK_BASE_X + 556} ${430 + Math.round(groundDy * 0.45)}`} />
                </g>

                {/* Rolling Earthy Grassy Hill */}
                <path
                  d={`M 0 ${1050 + groundDy} Q ${CANVAS_WIDTH * 0.25} ${1010 + groundDy}, ${TRUNK_BASE_X} ${1000 + groundDy} T ${CANVAS_WIDTH} ${1045 + groundDy} L ${CANVAS_WIDTH} ${CANVAS_HEIGHT} L 0 ${CANVAS_HEIGHT} Z`}
                  fill="url(#grassyHill)"
                />
                <path
                  d={`M 0 ${1110 + groundDy} Q ${CANVAS_WIDTH * 0.27} ${1080 + groundDy}, ${TRUNK_BASE_X} ${1070 + groundDy} T ${CANVAS_WIDTH} ${1105 + groundDy} L ${CANVAS_WIDTH} ${CANVAS_HEIGHT} L 0 ${CANVAS_HEIGHT} Z`}
                  fill="#14331f"
                  opacity="0.78"
                />

                {/* Winding Karyan Crystal Spring Stream (جوی زلال چشمه در چمنزار) */}
                <g opacity="0.82" pointerEvents="none">
                  <path
                    d={`M ${TRUNK_BASE_X + 260} ${1055 + groundDy} C ${TRUNK_BASE_X + 410} ${1092 + groundDy}, ${TRUNK_BASE_X + 310} ${1165 + groundDy}, ${TRUNK_BASE_X + 560} ${1240 + groundDy} L ${TRUNK_BASE_X + 645} ${1240 + groundDy} C ${TRUNK_BASE_X + 390} ${1165 + groundDy}, ${TRUNK_BASE_X + 445} ${1095 + groundDy}, ${TRUNK_BASE_X + 278} ${1055 + groundDy} Z`}
                    fill="url(#karezStreamGrad)"
                  />
                  <path
                    d={`M ${TRUNK_BASE_X + 312} ${1078 + groundDy} Q ${TRUNK_BASE_X + 392} ${1114 + groundDy}, ${TRUNK_BASE_X + 388} ${1144 + groundDy} M ${TRUNK_BASE_X + 422} ${1172 + groundDy} Q ${TRUNK_BASE_X + 478} ${1198 + groundDy}, ${TRUNK_BASE_X + 545} ${1222 + groundDy}`}
                    stroke="#e6ffff"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    fill="none"
                    opacity="0.65"
                  />
                </g>

                {/* Natural Meadow Wildflowers & Grass Blades on Knoll */}
                <g id="meadow-wildflowers" opacity="0.92" transform={groundDy !== 0 ? `translate(0, ${groundDy})` : undefined}>
                  {/* Soft Tree Cast Shadow over Grass */}
                  <ellipse cx={TRUNK_BASE_X} cy="1125" rx={Math.round(395 * trunkScale)} ry={Math.round(68 * trunkScale)} fill="url(#trunkGroundShadowGrad)" />

                  {/* Grass Tufts flanking roots and rolling across meadow */}
                  {[-480, -390, -310, -245, -185, -135, 135, 190, 255, 325, 405, 495].map((offset, i) => {
                    const gx = TRUNK_BASE_X + offset;
                    const gy = 1110 + (i % 3) * 24;
                    return (
                      <g key={`grass_tuft_${i}`} transform={`translate(${gx}, ${gy})`} stroke="#4b8f4d" strokeWidth="1.8" fill="none" strokeLinecap="round">
                        <path d="M 0 0 Q -6 -14, -12 -22" />
                        <path d="M 2 0 Q 0 -18, -2 -26" stroke="#6db35b" />
                        <path d="M 4 0 Q 10 -15, 14 -21" />
                      </g>
                    );
                  })}

                  {/* Stemmed Meadow Wildflowers */}
                  {[-400, -340, -240, -155, 155, 250, 340, 420, 500].map((offset, i) => {
                    const fx = TRUNK_BASE_X + offset;
                    const fy = 1142 + (i % 4) * 14;
                    return (
                      <g key={`cwf_${i}`} transform={`translate(${fx}, ${fy})`}>
                        <path d="M 0 14 Q -2 7, 0 0" stroke="#3c7a3e" strokeWidth="1.4" fill="none" />
                        <circle cx="0" cy="0" r="4.2" fill="#ffd166" />
                        <circle cx="0" cy="0" r="1.6" fill="#d48806" />
                      </g>
                    );
                  })}
                  {[-300, -205, -115, 185, 295, 385].map((offset, i) => {
                    const px = TRUNK_BASE_X + offset;
                    const py = 1162 + (i % 3) * 12;
                    return (
                      <g key={`pop_${i}`} transform={`translate(${px}, ${py})`}>
                        <path d="M 0 16 Q 2 8, 0 0" stroke="#2d6a36" strokeWidth="1.5" fill="none" />
                        <circle cx="-2.5" cy="-1.5" r="3.8" fill="#e63946" />
                        <circle cx="2.5" cy="-1.5" r="3.8" fill="#d90429" />
                        <circle cx="0" cy="1.8" r="3.6" fill="#ef233c" />
                        <circle cx="0" cy="0" r="1.8" fill="#2b090d" />
                      </g>
                    );
                  })}
                </g>

                {/* Master Persian Illuminated Title Cartouche (کتیبه سرلوحه تذهیب شاهانه با تاج اسلیمی) */}
                <g transform={`translate(${TRUNK_BASE_X}, 72)`} filter="url(#goldShine)">
                  {/* Top Stepped Sarloh Crown Finial (تاج زرین سرلوحه) */}
                  <path
                    d="M -66 -40 C -42 -42, -22 -64, 0 -70 C 22 -64, 42 -42, 66 -40 Z"
                    fill="url(#persianLapisGrad)"
                    stroke="url(#goldRimGrad)"
                    strokeWidth="2.2"
                  />
                  <circle cx="0" cy="-54" r="5" fill="#fed25a" stroke="#781919" strokeWidth="1.2" />

                  {/* Left & Right Arabesque Toranj Finials */}
                  <g transform="translate(-412, 0)">
                    <path
                      d="M 32 0 C 16 -24, -16 -20, -32 0 C -16 20, 16 24, 32 0 Z"
                      fill="url(#persianLapisGrad)"
                      stroke="url(#goldRimGrad)"
                      strokeWidth="2.4"
                    />
                    <circle cx="-7" cy="0" r="5.5" fill="#ffd700" />
                    <circle cx="-7" cy="0" r="2.6" fill="#781919" />
                  </g>
                  <g transform="translate(412, 0) scale(-1, 1)">
                    <path
                      d="M 32 0 C 16 -24, -16 -20, -32 0 C -16 20, 16 24, 32 0 Z"
                      fill="url(#persianLapisGrad)"
                      stroke="url(#goldRimGrad)"
                      strokeWidth="2.4"
                    />
                    <circle cx="-7" cy="0" r="5.5" fill="#ffd700" />
                    <circle cx="-7" cy="0" r="2.6" fill="#781919" />
                  </g>

                  {/* Main Imperial Lapis Cartouche Frame */}
                  <rect
                    x="-384"
                    y="-42"
                    width="768"
                    height="84"
                    rx="42"
                    fill="url(#persianLapisGrad)"
                    stroke="url(#goldRimGrad)"
                    strokeWidth="3.8"
                  />
                  <rect
                    x="-375"
                    y="-34"
                    width="750"
                    height="68"
                    rx="34"
                    fill="none"
                    stroke="#fed25a"
                    strokeWidth="1.2"
                    strokeDasharray="6 4"
                    opacity="0.78"
                  />
                  {/* Jeweled Turquoise & Ruby Cabochons */}
                  <circle cx="-348" cy="0" r="11" fill="#00b4d8" stroke="url(#goldRimGrad)" strokeWidth="2.4" />
                  <circle cx="-348" cy="0" r="4.2" fill="#ffffff" opacity="0.92" />
                  <circle cx="348" cy="0" r="11" fill="#00b4d8" stroke="url(#goldRimGrad)" strokeWidth="2.4" />
                  <circle cx="348" cy="0" r="4.2" fill="#ffffff" opacity="0.92" />
                  <text
                    x="0"
                    y="-6"
                    textAnchor="middle"
                    fill="#fff8db"
                    fontSize="24.5"
                    fontWeight="900"
                    fontFamily="'Amiri', 'Vazirmatn', serif"
                    style={{
                      filter: 'drop-shadow(0 2px 5px rgba(0,0,0,0.92))',
                    }}
                  >
                    {tr('شجره‌نامه مبارک خاندان صدیقی کاریان', 'شجرة النسب المباركة لعائلة صديقي كاريان', 'Seddiqi Family of Karyan — Ancestral Tree')}
                  </text>
                  <text
                    x="0"
                    y="22"
                    textAnchor="middle"
                    fill="#fed25a"
                    fontSize="12.5"
                    fontWeight="bold"
                    fontFamily="'Vazirmatn', 'Noto Sans Arabic', sans-serif"
                    style={{
                      filter: 'drop-shadow(0 1px 3px rgba(0,0,0,0.92))',
                    }}
                  >
                    {tr('تبارنامه منظوم · شاخسار نوادگان و مشایخ کاریان کهن', 'سجل الأنساب · فروع الأحفاد ومشايخ كاريان التاريخية', 'Chronicle of Lineage · Descendants & Elders of Historic Karyan')}
                  </text>
                </g>
              </g>

              {/* GENERATIONAL GRID ALIGNMENT GUIDES (تراز شبکه‌ای نسل‌ها بر بوم) */}
              {showGridGuides && (
                <g id="generational-grid-guides" pointerEvents="none" opacity="0.9">
                  {generationalTierLevels.map((tier) => (
                    <g key={`grid_tier_${tier.gen}`}>
                      {/* Curved dashed tier guide line */}
                      <path
                        d={tier.pathD}
                        fill="none"
                        stroke="#b57a22"
                        strokeWidth="1.8"
                        strokeDasharray="8 6"
                        opacity="0.65"
                      />
                      {/* Right Margin Tier Badge */}
                      <g transform={`translate(${CANVAS_WIDTH - 60}, ${tier.badgeY})`}>
                        <rect
                          x="-180"
                          y="-14"
                          width="190"
                          height="28"
                          rx="14"
                          fill="#241006"
                          stroke="#fed25a"
                          strokeWidth="1.2"
                          filter="url(#leafGlow)"
                        />
                        <text
                          x="-85"
                          y="4"
                          textAnchor="middle"
                          fill="#fed25a"
                          fontSize="11.5"
                          fontWeight="bold"
                          fontFamily="'Vazirmatn', system-ui, sans-serif"
                        >
                          {tier.name}
                        </text>
                      </g>
                      {/* Left Margin Tier Badge */}
                      <g transform={`translate(60, ${tier.badgeY})`}>
                        <rect
                          x="-10"
                          y="-14"
                          width="190"
                          height="28"
                          rx="14"
                          fill="#241006"
                          stroke="#fed25a"
                          strokeWidth="1.2"
                          filter="url(#leafGlow)"
                        />
                        <text
                          x="85"
                          y="4"
                          textAnchor="middle"
                          fill="#fed25a"
                          fontSize="11.5"
                          fontWeight="bold"
                          fontFamily="'Vazirmatn', system-ui, sans-serif"
                        >
                          {tier.name}
                        </text>
                      </g>
                    </g>
                  ))}
                </g>
              )}

              {/* LAYER A2: LUSH ORGANIC CANOPY FOLIAGE CLOUDS & SILHOUETTE LEAVES (توده انبوه و باشکوه تاج درخت در پس‌زمینه) */}
              <g id="canopy-foliage-backdrop" pointerEvents="none">
                {canopyClusters
                  .filter((c) => c.tone === 'deep')
                  .map((c, idx) => (
                    <g key={`canopy_deep_${idx}`} transform={`translate(${c.x}, ${c.y})`} opacity="0.44">
                      <circle cx="0" cy="0" r={c.r} fill="url(#canopyDeepGrad)" />
                      <circle cx={-c.r * 0.42} cy={c.r * 0.16} r={c.r * 0.72} fill="url(#canopyDeepGrad)" />
                      <circle cx={c.r * 0.44} cy={c.r * 0.14} r={c.r * 0.70} fill="url(#canopyDeepGrad)" />
                    </g>
                  ))}
                {canopyClusters
                  .filter((c) => c.tone === 'mid')
                  .map((c, idx) => (
                    <g key={`canopy_mid_${idx}`} transform={`translate(${c.x}, ${c.y})`} opacity="0.38">
                      <circle cx="0" cy="0" r={c.r} fill="url(#canopyMidGrad)" />
                      <circle cx={-c.r * 0.36} cy={-c.r * 0.20} r={c.r * 0.68} fill="url(#canopyMidGrad)" />
                      <circle cx={c.r * 0.38} cy={-c.r * 0.16} r={c.r * 0.65} fill="url(#canopyMidGrad)" />
                    </g>
                  ))}
                {canopyClusters
                  .filter((c) => c.tone === 'sun')
                  .map((c, idx) => (
                    <g key={`canopy_sun_${idx}`} transform={`translate(${c.x}, ${c.y})`} opacity="0.33">
                      <circle cx="0" cy="0" r={c.r} fill="url(#canopySunGrad)" />
                      <circle cx={c.r * 0.24} cy={-c.r * 0.25} r={c.r * 0.62} fill="url(#canopySunGrad)" />
                    </g>
                  ))}
                {/* Background Botanical Filler Leaves for Rich Canopy Volume */}
                {canopySilhouetteLeaves.map((sl, idx) => (
                  <g
                    key={`canopy_sil_leaf_${idx}`}
                    transform={`translate(${sl.x}, ${sl.y}) rotate(${sl.angle}) scale(${sl.scale})`}
                    opacity={sl.tone === 'deep' ? 0.42 : sl.tone === 'mid' ? 0.48 : 0.44}
                  >
                    <path
                      d="M 0 -32 C 14 -19, 16 6, 0 15 C -16 6, -14 -19, 0 -32 Z"
                      fill={sl.tone === 'deep' ? '#1c4d2e' : sl.tone === 'mid' ? '#33753b' : '#588c31'}
                      stroke="#143621"
                      strokeWidth="0.9"
                    />
                    <path d="M 0 12 L 0 -28" stroke="#9fd479" strokeWidth="0.7" opacity="0.45" />
                  </g>
                ))}
              </g>

              {/* LAYER B: DISTAL BRANCH PATHS (شاخه‌های فرعی مرتبه دوم به بعد در تاج) */}
              <g id="branches-distal-layer">
                {branchPaths.filter((bp) => !bp.isGen1).map((bp, bIdx) => (
                  <React.Fragment key={`bp_distal_${bIdx}`}>
                    {/* Fine secondary sub-twigs sprouting into the canopy */}
                    {bp.subTwigs?.map((st, sIdx) => (
                      <path
                        key={`distal_subtwig_${bIdx}_${sIdx}`}
                        d={st.d}
                        stroke="#4f2a11"
                        strokeWidth={st.width}
                        fill="none"
                        strokeLinecap="round"
                        opacity="0.72"
                      />
                    ))}

                    {/* Branch Collar at bifurcation joint (طوقه چوبی طبیعی اتصال شاخه به والد) */}
                    {bp.collarD && (
                      <path
                        d={bp.collarD}
                        fill="#381b08"
                        stroke="#1a0b03"
                        strokeWidth="1.2"
                        opacity="0.88"
                        filter="url(#leafGlow)"
                      />
                    )}

                    {/* Tapered Sculpted Wood Branch or Standard Path */}
                    {bp.taperedD ? (
                      <>
                        {/* Cast Shadow for depth */}
                        <path
                          d={bp.taperedD}
                          fill="#140a04"
                          opacity="0.28"
                          transform="translate(0, 3)"
                          filter="blur(2.5px)"
                        />
                        {/* Solid Sculpted Wood Bough */}
                        <path
                          d={bp.taperedD}
                          fill="url(#branchBarkGrad)"
                          stroke="#240f04"
                          strokeWidth="1.15"
                          filter="url(#leafGlow)"
                        />
                        {/* Central Bark Highlight Striation */}
                        <path
                          d={bp.highlightD || bp.d}
                          stroke="#d49b61"
                          strokeWidth={Math.max(1.4, bp.width * 0.16)}
                          fill="none"
                          strokeLinecap="round"
                          opacity="0.62"
                        />
                        {bp.barkRidgeD && (
                          <path
                            d={bp.barkRidgeD}
                            stroke="#220e04"
                            strokeWidth={Math.max(1.0, bp.width * 0.11)}
                            fill="none"
                            strokeLinecap="round"
                            opacity="0.48"
                          />
                        )}
                      </>
                    ) : (
                      <>
                        {/* Shadow for slender twigs */}
                        <path
                          d={bp.d}
                          stroke="#140a04"
                          strokeWidth={bp.width + 1.5}
                          fill="none"
                          strokeLinecap="round"
                          opacity="0.22"
                        />
                        {/* Slender Wood Branch */}
                        <path
                          d={bp.d}
                          stroke={bp.color}
                          strokeWidth={bp.width}
                          fill="none"
                          strokeLinecap="round"
                          filter="url(#leafGlow)"
                        />
                        {bp.highlightD && (
                          <path
                            d={bp.highlightD}
                            stroke="#c48f5a"
                            strokeWidth={Math.max(1.2, bp.width * 0.2)}
                            fill="none"
                            strokeLinecap="round"
                            opacity="0.6"
                          />
                        )}
                      </>
                    )}

                    {/* Miniature Natural Leafy Sprout Cluster (خوشه برگچه‌های طبیعی روی شاخه‌ها) */}
                    {bp.sideTwig && (
                      <g transform={`translate(${bp.sideTwig.x}, ${bp.sideTwig.y}) rotate(${bp.sideTwig.angle}) scale(${bp.sideTwig.scale || 1})`}>
                        <use href="#accessory-leaf-cluster" />
                      </g>
                    )}

                    {/* Secondary Leafy Sprout Cluster along the Bough */}
                    {bp.accessoryLeaf && (
                      <g transform={`translate(${bp.accessoryLeaf.x}, ${bp.accessoryLeaf.y}) rotate(${bp.accessoryLeaf.angle}) scale(${bp.accessoryLeaf.scale || 1})`}>
                        <use href="#accessory-leaf-cluster" />
                      </g>
                    )}
                  </React.Fragment>
                ))}
              </g>

              {/* LAYER C: THE MONUMENTAL ANCIENT LIVING TRUNK (تنه تنومند، ستبر و کهنسال چنار خاندان متصل به شانه‌های شاخه‌ها) */}
              <g id="tree-trunk-layer" transform={`translate(${TRUNK_BASE_X}, ${TRUNK_SPLIT_Y}) scale(${trunkScale}) translate(-960, -740)`}>
                {/* Deep Sculpted Buttress Roots Plunging into Mossy Earth (ریشه‌های ستبر و پنجه‌ای چنگ‌زده در خاک) */}
                <path
                  d="M 812 1045 C 740 1098, 634 1154, 514 1216 C 618 1212, 738 1164, 835 1102 Z"
                  fill="#241005"
                  filter="url(#naturalShadow)"
                />
                <path
                  d="M 792 1072 C 708 1108, 622 1140, 560 1168 C 642 1162, 725 1138, 822 1104 Z"
                  fill="#3a1c0a"
                  opacity="0.94"
                />
                <path
                  d="M 1108 1045 C 1180 1098, 1286 1154, 1406 1216 C 1302 1212, 1182 1164, 1085 1102 Z"
                  fill="#241005"
                  filter="url(#naturalShadow)"
                />
                <path
                  d="M 1128 1072 C 1212 1108, 1298 1140, 1360 1168 C 1278 1162, 1195 1138, 1098 1104 Z"
                  fill="#3a1c0a"
                  opacity="0.94"
                />
                {/* Central Fore-roots anchoring massively into meadow turf */}
                <path
                  d="M 874 1068 C 858 1118, 834 1158, 782 1205 C 846 1186, 886 1154, 916 1116 C 932 1146, 948 1182, 956 1210 C 970 1180, 984 1148, 1004 1116 C 1034 1154, 1074 1186, 1138 1205 C 1086 1158, 1062 1118, 1046 1068 Z"
                  fill="#2e1507"
                  filter="url(#naturalShadow)"
                />
                <path
                  d="M 608 1198 Q 765 1130, 818 1054 Q 886 986, 868 850 L 1052 850 Q 1034 986, 1102 1054 Q 1155 1130, 1312 1198 Q 1118 1142, 960 1130 Q 802 1142, 608 1198 Z"
                  fill="url(#trunkBarkGrad)"
                  filter="url(#naturalShadow)"
                />

                {/* Monumental Muscular Ancient Trunk with Broad Crown Shoulders (~256px waist, ~530px crown flare) */}
                <path
                  d="M 758 1082 C 804 985, 830 924, 830 854 C 830 818, 804 780, 774 748 C 742 714, 712 702, 694 692 C 728 682, 784 694, 836 724 C 884 752, 922 746, 938 708 C 948 684, 952 666, 960 652 C 968 666, 972 684, 982 708 C 998 746, 1036 752, 1084 724 C 1136 694, 1192 682, 1226 692 C 1208 702, 1178 714, 1146 748 C 1116 780, 1090 818, 1090 854 C 1090 924, 1116 985, 1162 1082 C 1094 1114, 960 1126, 758 1082 Z"
                  fill="url(#trunkBarkGrad)"
                  stroke="#240f04"
                  strokeWidth="2.2"
                  filter="url(#naturalShadow)"
                />

                {/* Deep Organic Bark Fissures & Muscular Wood Grain Ridges */}
                <path d="M 792 1076 C 830 968, 842 848, 742 706" stroke="#180902" strokeWidth="5.2" fill="none" opacity="0.86" />
                <path d="M 836 1082 C 864 975, 870 865, 818 724" stroke="#7d4620" strokeWidth="3.8" fill="none" opacity="0.68" />
                <path d="M 874 1090 C 892 998, 886 912, 902 844 C 910 806, 920 755, 924 714" stroke="#180902" strokeWidth="3.4" fill="none" opacity="0.68" />
                <path d="M 914 1094 C 924 985, 928 858, 938 716" stroke="#a66936" strokeWidth="3.2" fill="none" opacity="0.72" />
                <path d="M 960 1106 C 956 972, 964 835, 960 658" stroke="#cc9157" strokeWidth="4.2" fill="none" opacity="0.76" />
                <path d="M 1004 1094 C 1012 985, 1006 858, 988 716" stroke="#a66936" strokeWidth="3.2" fill="none" opacity="0.72" />
                <path d="M 1044 1090 C 1036 998, 1048 912, 1028 844 C 1018 806, 1038 755, 1060 726" stroke="#180902" strokeWidth="3.4" fill="none" opacity="0.66" />
                <path d="M 1082 1082 C 1074 975, 1070 865, 1110 724" stroke="#7d4620" strokeWidth="3.8" fill="none" opacity="0.68" />
                <path d="M 1126 1076 C 1094 968, 1082 848, 1180 706" stroke="#180902" strokeWidth="5.2" fill="none" opacity="0.86" />

                {/* Fine Warm Sunlit Wood Relief Striations */}
                <path d="M 962 1080 C 960 970, 962 820, 960 668" stroke="#ffd166" strokeWidth="1.6" fill="none" opacity="0.46" />
                <path d="M 852 1032 C 864 940, 862 838, 822 746" stroke="#e6ab6e" strokeWidth="1.3" fill="none" opacity="0.34" />

                {/* Ancient Weathered Wood Hollows & Concentric Bark Whorls (گره و پینه تنومند تنه درخت) */}
                <g id="trunk-knots">
                  <path d="M 1028 798 C 1068 790, 1082 850, 1032 862 C 1016 856, 1018 806, 1028 798 Z" fill="#2b1306" stroke="#6d3b18" strokeWidth="2" opacity="0.92" />
                  <ellipse cx="1042" cy="828" rx="15" ry="23" fill="#140602" />
                  <ellipse cx="1042" cy="826" rx="10" ry="17" fill="#090301" />
                  <path d="M 1020 794 C 1076 794, 1082 864, 1020 864" fill="none" stroke="#8a5024" strokeWidth="2.2" opacity="0.78" />

                  <ellipse cx="876" cy="856" rx="13" ry="19" fill="#180803" />
                  <ellipse cx="876" cy="854" rx="8.5" ry="13" fill="#0c0401" />
                  <path d="M 862 835 C 896 835, 902 874, 862 874" fill="none" stroke="#683918" strokeWidth="2.2" opacity="0.78" />
                </g>

                {/* Natural Velvety Moss & Lichen Cushions clinging to broad buttress roots */}
                <path d="M 776 1074 C 802 1036, 842 1044, 856 1082 C 832 1110, 792 1102, 776 1074 Z" fill="url(#mossVelvetGrad)" opacity="0.9" />
                <path d="M 744 1112 C 768 1086, 800 1094, 806 1122 C 782 1136, 752 1130, 744 1112 Z" fill="url(#mossVelvetGrad)" opacity="0.82" />
                <path d="M 1078 1072 C 1102 1038, 1136 1046, 1124 1088 C 1106 1112, 1072 1104, 1078 1072 Z" fill="url(#mossVelvetGrad)" opacity="0.9" />
                <path d="M 980 1098 C 1002 1078, 1028 1088, 1020 1116 C 1002 1128, 976 1120, 980 1098 Z" fill="url(#mossVelvetGrad)" opacity="0.78" />

                {/* Climbing Ivy Tendrils wrapping the ancient bark */}
                <g id="climbing-ivy">
                  <path d="M 836 1086 C 858 1026, 846 966, 876 896 C 896 842, 882 786, 902 722" stroke="#2d6a4f" strokeWidth="2.8" fill="none" opacity="0.9" />
                  {[{ x: 846, y: 1038, r: -25 }, { x: 858, y: 988, r: 30 }, { x: 868, y: 936, r: -20 }, { x: 882, y: 882, r: 35 }, { x: 888, y: 816, r: -15 }, { x: 900, y: 752, r: 25 }].map((iv, idx) => (
                    <path key={`ivy_${idx}`} d="M 0 -10 C 8 -8, 11 2, 0 10 C -11 2, -8 -8, 0 -10 Z" fill="#52b788" stroke="#1b4332" strokeWidth="0.9" transform={`translate(${iv.x}, ${iv.y}) rotate(${iv.r}) scale(1.12)`} />
                  ))}
                </g>
              </g>

              {/* LAYER C2: THE SPROUTING PRIMARY BOUGHS (شاخه‌های اصلی منشعب از دل تنه - اتصال طبیعی و پیوسته بدون هرگونه معلق‌بودن) */}
              <g id="tree-primary-boughs-layer">
                {branchPaths.filter((bp) => bp.isGen1).map((bp, bIdx) => (
                  <React.Fragment key={`primary_bough_${bIdx}`}>
                    {/* Secondary woody twigs growing off primary boughs */}
                    {bp.subTwigs?.map((st, sIdx) => (
                      <path
                        key={`primary_subtwig_${bIdx}_${sIdx}`}
                        d={st.d}
                        stroke="#44210c"
                        strokeWidth={st.width}
                        fill="none"
                        strokeLinecap="round"
                        opacity="0.82"
                      />
                    ))}

                    {/* Flared Muscular Wood Crotch Base Rooted in Trunk Wood */}
                    {bp.crotchD && (
                      <path
                        d={bp.crotchD}
                        fill="url(#trunkBarkGrad)"
                        stroke="#1a0b03"
                        strokeWidth="1.2"
                        opacity="0.95"
                      />
                    )}

                    {/* Cast Shadow for depth */}
                    <path
                      d={bp.taperedD || bp.d}
                      fill="#140a04"
                      opacity="0.32"
                      transform="translate(0, 4)"
                      filter="blur(3px)"
                    />

                    {/* Solid Sculpted Wood Primary Bough directly out of trunk */}
                    <path
                      d={bp.taperedD || bp.d}
                      fill="url(#trunkBarkGrad)"
                      stroke="#240f04"
                      strokeWidth="1.4"
                      filter="url(#leafGlow)"
                    />

                    {/* Flowing Wood Grain Striation from Trunk into Branch */}
                    <path
                      d={bp.highlightD || bp.d}
                      stroke="#d49b61"
                      strokeWidth={Math.max(1.8, bp.width * 0.17)}
                      fill="none"
                      strokeLinecap="round"
                      opacity="0.72"
                    />
                    {bp.barkRidgeD && (
                      <path
                        d={bp.barkRidgeD}
                        stroke="#220e04"
                        strokeWidth={Math.max(1.4, bp.width * 0.12)}
                        fill="none"
                        strokeLinecap="round"
                        opacity="0.52"
                      />
                    )}

                    {/* Branch Collar at emergence point */}
                    {bp.collarD && (
                      <path
                        d={bp.collarD}
                        fill="#381b08"
                        stroke="#1a0b03"
                        strokeWidth="1.2"
                        opacity="0.9"
                      />
                    )}

                    {/* Miniature leafy sprouts on primary boughs */}
                    {bp.sideTwig && (
                      <g transform={`translate(${bp.sideTwig.x}, ${bp.sideTwig.y}) rotate(${bp.sideTwig.angle}) scale(${bp.sideTwig.scale || 1})`}>
                        <use href="#accessory-leaf-cluster" />
                      </g>
                    )}

                    {bp.accessoryLeaf && (
                      <g transform={`translate(${bp.accessoryLeaf.x}, ${bp.accessoryLeaf.y}) rotate(${bp.accessoryLeaf.angle}) scale(${bp.accessoryLeaf.scale || 1})`}>
                        <use href="#accessory-leaf-cluster" />
                      </g>
                    )}
                  </React.Fragment>
                ))}
              </g>

              {/* LAYER D: DELICATE LILAC BLOSSOMS */}
              <g id="lilac-blossoms-layer">
                {blossomClusters.map((cluster, cIdx) => (
                  <g key={`blossom_cluster_${cIdx}`} transform={`translate(${cluster.x}, ${cluster.y})`}>
                    {Array.from({ length: cluster.count }).map((_, fIdx) => {
                      const offsetAngle = (fIdx / cluster.count) * 2 * Math.PI + (cluster.angle * Math.PI) / 180;
                      const rad = 7 + (fIdx % 3) * 5;
                      const fx = Math.cos(offsetAngle) * rad;
                      const fy = Math.sin(offsetAngle) * rad;
                      return (
                        <g key={`flower_${fIdx}`} transform={`translate(${fx}, ${fy}) scale(0.85)`}>
                          {[0, 72, 144, 216, 288].map((petalDeg) => (
                            <ellipse
                              key={`petal_${petalDeg}`}
                              cx={Math.cos((petalDeg * Math.PI) / 180) * 5}
                              cy={Math.sin((petalDeg * Math.PI) / 180) * 5}
                              rx="3.6"
                              ry="4.8"
                              fill="url(#violetBlossomGrad)"
                              stroke="#7d61ab"
                              strokeWidth="0.5"
                              transform={`rotate(${petalDeg})`}
                            />
                          ))}
                          <circle cx="0" cy="0" r="2.2" fill="#fff3b0" stroke="#c49735" strokeWidth="0.6" />
                          <circle cx="0" cy="0" r="1" fill="#c9184a" />
                        </g>
                      );
                    })}
                  </g>
                ))}
              </g>

              {/* LAYER E: BOTANICAL NODES - تراز شبکه‌ای و ارگانیک متصل به شاخسار */}
              <g id="botanical-nodes-layer">
                {placedNodes.map((node) => {
                  const isRoot = node.role === 'trunk';
                  const isMajorBranch = node.role === 'major';
                  const isSelected = activeNodeId === node.id;
                  const isMartyrNode = node.colorType === 'martyr';

                  // Leaf color palette (سبک پوست کهن)
                  let leafFill = 'url(#emeraldLeafGrad)';
                  let leafStroke = '#7be1a2';
                  let textColor = '#ffffff';
                  let textStroke = '#0d351b';

                  if (isMartyrNode) {
                    leafFill = 'url(#martyrLeafGrad)';
                    leafStroke = '#ffccd5';
                    textColor = '#ffffff';
                    textStroke = '#5c071d';
                  } else if (node.colorType === 'amber') {
                    leafFill = 'url(#amberLeafGrad)';
                    leafStroke = '#ffe58f';
                    textColor = '#2b1603';
                    textStroke = '#fff8db';
                  } else if (node.colorType === 'olive') {
                    leafFill = 'url(#oliveLeafGrad)';
                    leafStroke = '#d2ee7f';
                    textColor = '#ffffff';
                    textStroke = '#2a3a0a';
                  } else if (node.colorType === 'blossom') {
                    leafFill = 'url(#springLeafGrad)';
                    leafStroke = '#e1faaa';
                    textColor = '#1e3305';
                    textStroke = '#f7fee7';
                  } else if (node.colorType === 'flower') {
                    leafFill = 'url(#flowerPetalGrad)';
                    leafStroke = '#ffccd5';
                    textColor = '#ffffff';
                    textStroke = '#590d22';
                  }

                  return (
                    <g
                      key={`node_${node.id}`}
                      data-leaf-node-id={node.id}
                      transform={`translate(${node.x}, ${node.y})`}
                      onClick={() => {
                        if (Date.now() - leafLastTouchSelectAtRef.current < 450) return;
                        setActiveNodeId(node.id);
                      }}
                      className="cursor-pointer"
                      filter={
                        isSelected
                          ? 'drop-shadow(0 0 14px #ffd700)'
                          : isMartyrNode
                          ? 'url(#martyrGlow)'
                          : undefined
                      }
                    >
                      {/* Golden Selection / Search Spotlight Ring */}
                      {isSelected && !isRoot && (
                        node.role === 'major' ? (
                          <ellipse
                            cx="0"
                            cy="0"
                            rx={Math.max(60, (node.plaqueHalfW ?? 58) + 10)}
                            ry={Math.max(32, (node.plaqueHalfH ?? 18) + 14)}
                            fill="none"
                            stroke="#ffd700"
                            strokeWidth="2.2"
                            strokeDasharray="6 4"
                            opacity="0.92"
                          />
                        ) : (
                          <circle
                            cx="0"
                            cy={node.role === 'leaf' ? -10 : 0}
                            r={node.role === 'leaf' ? 46 : node.role === 'flower' ? 40 : 34}
                            fill="none"
                            stroke="#ffd700"
                            strokeWidth="2.2"
                            strokeDasharray="6 4"
                            opacity="0.92"
                          />
                        )
                      )}

                      {/* === 1. تنه درخت: ریشه و سلسله خاندان (دایره به صورت هاله نور درخشان و تذهیب اصیل) === */}
                      {node.role === 'trunk' && (
                        <g
                          id="ancestor-circular-halo-medallion"
                          transform={trunkScale > 1.04 ? `scale(${Number(Math.min(1.32, 0.98 + (trunkScale - 1) * 0.52).toFixed(3))})` : undefined}
                        >
                          {/* 1. Large Soft Ambient Radiant Circular Halo (هاله نورانی مدور سفید و طلایی) */}
                          <circle cx="0" cy="0" r="160" fill="url(#ancestorHaloOuter)" filter="blur(18px)" />
                          <circle cx="0" cy="0" r="130" fill="url(#ancestorHaloGlow)" filter="url(#sacredWhiteHaloGlow)" opacity="0.95" />
                          <circle cx="0" cy="0" r="95" fill="#ffffff" opacity="0.42" filter="blur(8px)" />

                          {/* 2. Shimmering Golden Dust Particles in the Halo (ذرات زرین نورانی در هاله) */}
                          <g opacity="0.85">
                            {[
                              { x: 44, y: -62, r: 2.2 },
                              { x: -58, y: -48, r: 1.8 },
                              { x: 72, y: 38, r: 2.0 },
                              { x: -66, y: 45, r: 1.9 },
                              { x: 0, y: -88, r: 2.5 },
                              { x: 82, y: -24, r: 1.6 },
                              { x: -78, y: -20, r: 1.8 },
                              { x: 42, y: 76, r: 2.1 },
                              { x: -38, y: 80, r: 1.8 },
                              { x: 95, y: 5, r: 1.5 },
                              { x: -95, y: 5, r: 1.5 },
                            ].map((star, sIdx) => (
                              <circle
                                key={`halo_star_${sIdx}`}
                                cx={star.x}
                                cy={star.y}
                                r={star.r}
                                fill="#ffffff"
                                filter="url(#sacredWhiteHaloGlow)"
                              />
                            ))}
                          </g>

                          {/* 3. Delicate Celestial Sunburst / Light Rays emanating 360 degrees */}
                          <g opacity="0.9">
                            {[0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 150, 160, 170, 180, 190, 200, 210, 220, 230, 240, 250, 260, 270, 280, 290, 300, 310, 320, 330, 340, 350].map((ang) => {
                              const isMajor = ang % 30 === 0;
                              const isMedium = ang % 15 === 0;
                              const rayLen = isMajor ? 98 : isMedium ? 85 : 74;
                              return (
                                <g key={`ray_${ang}`}>
                                  <line
                                    x1={Math.cos((ang * Math.PI) / 180) * 62}
                                    y1={Math.sin((ang * Math.PI) / 180) * 62}
                                    x2={Math.cos((ang * Math.PI) / 180) * rayLen}
                                    y2={Math.sin((ang * Math.PI) / 180) * rayLen}
                                    stroke={isMajor ? '#ffffff' : '#ffd700'}
                                    strokeWidth={isMajor ? 2.4 : isMedium ? 1.6 : 1.1}
                                    strokeLinecap="round"
                                    filter="url(#sacredWhiteHaloGlow)"
                                  />
                                  {isMajor && (
                                    <circle
                                      cx={Math.cos((ang * Math.PI) / 180) * (rayLen + 3)}
                                      cy={Math.sin((ang * Math.PI) / 180) * (rayLen + 3)}
                                      r="1.8"
                                      fill="#ffffff"
                                      filter="url(#sacredWhiteHaloGlow)"
                                    />
                                  )}
                                </g>
                              );
                            })}
                          </g>

                          {/* 4. Outer Luminous White Circular Ring */}
                          <circle
                            cx="0"
                            cy="0"
                            r="64"
                            fill="url(#ancestorIvorySilk)"
                            stroke="#ffffff"
                            strokeWidth="4.5"
                            filter="url(#sacredWhiteHaloGlow)"
                          />

                          {/* 5. Concentric Gold Illuminated Rim & Beaded Pearls */}
                          <circle
                            cx="0"
                            cy="0"
                            r="57"
                            fill="none"
                            stroke="url(#goldRimGrad)"
                            strokeWidth="2.4"
                          />
                          <circle
                            cx="0"
                            cy="0"
                            r="51.5"
                            fill="none"
                            stroke="#d4af37"
                            strokeWidth="1.2"
                            strokeDasharray="3 3"
                          />

                          {/* 6. Royal Persian Ruby Illuminated Scroll Ribbon: سلسله خاندان */}
                          <g transform="translate(0, -30)">
                            <path
                              d="M -58 0 L -50 -10.5 L 50 -10.5 L 58 0 L 50 10.5 L -50 10.5 Z"
                              fill="#781919"
                              stroke="url(#goldRimGrad)"
                              strokeWidth="1.5"
                              filter="url(#leafGlow)"
                            />
                            <text
                              x="0"
                              y="4"
                              textAnchor="middle"
                              fill="#fed25a"
                              fontSize="11"
                              fontWeight="800"
                              fontFamily="'Vazirmatn', system-ui, sans-serif"
                            >
                              {tr('سلسله خاندان', 'سلسلة العائلة', 'Family Lineage')}
                            </text>
                          </g>

                          {/* 7. Ancestor Full Name in Magnificent Persian Calligraphy */}
                          {node.nameLines && node.nameLines.length > 0 && (() => {
                            const hasTwo = node.nameLines.length > 1;
                            const maxLineLen = node.nameLines.reduce((m, l) => Math.max(m, Array.from(l).length), 0);
                            const fontSize = hasTwo ? (maxLineLen > 16 ? '13.5' : '15.2') : (maxLineLen > 16 ? '15.5' : '18.5');
                            const startY = node.clanLabel ? (hasTwo ? -8 : 1) : (hasTwo ? -1 : 9);
                            return (
                              <text
                                x="0"
                                y={startY}
                                textAnchor="middle"
                                fill="#1e0b03"
                                fontSize={fontSize}
                                fontWeight="900"
                                fontFamily="'Amiri', 'Vazirmatn', serif"
                                style={{
                                  paintOrder: 'stroke fill',
                                  stroke: '#ffffff',
                                  strokeWidth: '3.6px',
                                  strokeLinejoin: 'round',
                                  filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.42))',
                                }}
                              >
                                {node.nameLines.map((line, idx) => (
                                  <tspan key={idx} x="0" dy={idx === 0 ? 0 : 16}>
                                    {line}
                                  </tspan>
                                ))}
                              </text>
                            );
                          })()}

                          {/* Clan Line inside Trunk Medallion */}
                          {node.clanLabel && (
                            <text
                              x="0"
                              y={
                                !node.nameLines || node.nameLines.length === 0
                                  ? '6'
                                  : node.nameLines.length > 1
                                    ? '21'
                                    : '18'
                              }
                              textAnchor="middle"
                              fill="#781919"
                              fontSize={!node.nameLines || node.nameLines.length === 0 ? '12.5' : '10.2'}
                              fontWeight="800"
                              fontFamily="'Vazirmatn', system-ui, sans-serif"
                              style={{
                                paintOrder: 'stroke fill',
                                stroke: '#ffffff',
                                strokeWidth: '2.6px',
                                strokeLinejoin: 'round',
                              }}
                            >
                              {node.clanLabel}
                            </text>
                          )}

                          {/* 8. Birth / Death Dates in Beveled Cartouche */}
                          {node.subLabel && (
                            <g transform={`translate(0, ${node.clanLabel ? 37 : 32})`}>
                              <path
                                d="M -52 0 L -46 -8.5 L 46 -8.5 L 52 0 L 46 8.5 L -46 8.5 Z"
                                fill="#381b0a"
                                stroke="#fed25a"
                                strokeWidth="1"
                                opacity="0.95"
                              />
                              <text
                                x="0"
                                y="3.5"
                                textAnchor="middle"
                                fill="#ffeaa7"
                                fontSize="9"
                                fontWeight="bold"
                                fontFamily="'Vazirmatn', system-ui, sans-serif"
                              >
                                {node.subLabel}
                              </text>
                            </g>
                          )}

                          {/* 9. Root Spouse Scroll Ribbon underneath Medallion */}
                          {node.spouseLabel && (() => {
                            const spW = Math.max(66, Math.min(130, Math.ceil((Array.from(node.spouseLabel).length * 9.8 * 0.62) / 2) + 18));
                            return (
                              <g transform="translate(0, 77)">
                                <path
                                  d={`M ${-spW} 0 L ${-spW + 8} -10 L ${spW - 8} -10 L ${spW} 0 L ${spW - 8} 10 L ${-spW + 8} 10 Z`}
                                  fill="#fff8e6"
                                  stroke="url(#goldRimGrad)"
                                  strokeWidth="1.5"
                                  filter="url(#leafGlow)"
                                />
                                <text
                                  x="0"
                                  y="3.5"
                                  textAnchor="middle"
                                  fill="#611220"
                                  fontSize="10"
                                  fontWeight="800"
                                  fontFamily="'Vazirmatn', system-ui, sans-serif"
                                >
                                  {node.spouseLabel}
                                </text>
                              </g>
                            );
                          })()}
                        </g>
                      )}

                      {/* === 2. نسل ۱: بعد روی شاخه (پلاک چوبی منبت‌کاری شده و زرکوب متصل به شاخه) === */}
                      {node.role === 'major' && (() => {
                        const pw = node.plaqueHalfW ?? 58;
                        const ph = node.plaqueHalfH ?? 18;
                        const nameLines = node.nameLines ?? (node.label ? [node.label] : []);
                        const hasTwoLines = nameLines.length > 1;
                        const maxLineLen = nameLines.reduce((m, l) => Math.max(m, Array.from(l).length), 0);
                        const majorFontSize = maxLineLen > 14 ? '12.2' : maxLineLen > 10 ? '13.2' : '14.5';
                        const nameStartY = node.clanLabel
                          ? (hasTwoLines ? -8 : -2)
                          : (hasTwoLines ? -3 : 5);
                        const spouseY = ph + 11;
                        const subY = ph + (node.spouseLabel ? 23 : 11);

                        return (
                          <g transform={`rotate(${node.rotation})`}>
                            {/* Organic twig sprouts hugging the bough junction */}
                            <path
                              d={`M ${-pw + 6} 4 C ${-pw - 2} 2, ${-pw - 10} -6, ${-pw - 12} -14 C ${-pw - 4} -12, ${-pw + 2} -6, ${-pw + 8} 1 Z`}
                              fill="#4f772d"
                              stroke="#1b4332"
                              strokeWidth="0.7"
                            />
                            <path
                              d={`M ${pw - 6} 4 C ${pw + 2} 2, ${pw + 10} -6, ${pw + 12} -14 C ${pw + 4} -12, ${pw - 2} -6, ${pw - 8} 1 Z`}
                              fill="#52b788"
                              stroke="#1b4332"
                              strokeWidth="0.7"
                            />

                            {/* Sculpted Organic Bough Swelling (پینه و بافت طبیعی چوب) */}
                            <path
                              d={`M ${-pw - 2} 2 C ${-pw * 0.88} ${-ph + 3}, ${-pw * 0.34} ${-ph - 1}, 0 ${-ph} C ${pw * 0.34} ${-ph - 1}, ${pw * 0.88} ${-ph + 3}, ${pw + 2} 2 C ${pw * 0.84} ${ph - 1}, ${pw * 0.34} ${ph + 2}, 0 ${ph + 1} C ${-pw * 0.34} ${ph + 2}, ${-pw * 0.84} ${ph - 1}, ${-pw - 2} 2 Z`}
                              fill="#1e0b04"
                              opacity="0.4"
                              transform="translate(0, 3)"
                              filter="blur(2px)"
                            />
                            <path
                              d={`M ${-pw} 1 C ${-pw * 0.86} ${-ph + 2}, ${-pw * 0.34} ${-ph - 1}, 0 ${-ph} C ${pw * 0.34} ${-ph - 1}, ${pw * 0.86} ${-ph + 2}, ${pw} 1 C ${pw * 0.83} ${ph - 2}, ${pw * 0.34} ${ph + 1}, 0 ${ph} C ${-pw * 0.34} ${ph + 1}, ${-pw * 0.83} ${ph - 2}, ${-pw} 1 Z`}
                              fill="url(#trunkBarkGrad)"
                              stroke="#240f04"
                              strokeWidth="1.2"
                              filter="url(#leafGlow)"
                            />
                            {/* Delicate Gold Inlay Hairline Rim (زرکوب منبت شاخه) */}
                            <path
                              d={`M ${-pw + 8} 1 C ${-(pw - 8) * 0.86} ${-ph + 6}, ${-(pw - 8) * 0.33} ${-ph + 3.5}, 0 ${-ph + 4} C ${(pw - 8) * 0.33} ${-ph + 3.5}, ${(pw - 8) * 0.86} ${-ph + 6}, ${pw - 8} 1 C ${(pw - 8) * 0.84} ${ph - 6}, ${(pw - 8) * 0.33} ${ph - 3.5}, 0 ${ph - 4} C ${-(pw - 8) * 0.33} ${ph - 3.5}, ${-(pw - 8) * 0.84} ${ph - 6}, ${-pw + 8} 1 Z`}
                              fill="none"
                              stroke={isMartyrNode ? '#ffccd5' : node.member.gender === 'female' ? '#ff9eb5' : '#e6b84c'}
                              strokeWidth="0.9"
                              opacity="0.58"
                            />
                            <circle cx={-pw + 12} cy="1" r="1.5" fill={node.member.gender === 'female' ? '#ff9eb5' : '#fed25a'} opacity="0.8" />
                            <circle cx={pw - 12} cy="1" r="1.5" fill={node.member.gender === 'female' ? '#ff9eb5' : '#fed25a'} opacity="0.8" />

                            {/* Member Name written directly on the inlaid bough wood */}
                            {nameLines.length > 0 && (
                              <text
                                x="0"
                                y={nameStartY}
                                textAnchor="middle"
                                fill={isMartyrNode ? '#ffffff' : '#FFF9E0'}
                                fontSize={majorFontSize}
                                fontWeight="900"
                                fontFamily="'Vazirmatn', 'Noto Sans Arabic', sans-serif"
                                style={{
                                  paintOrder: 'stroke fill',
                                  stroke: isMartyrNode ? '#5c071d' : '#1c0c03',
                                  strokeWidth: '3.2px',
                                  strokeLinejoin: 'round',
                                  filter: 'drop-shadow(0 1.5px 2px rgba(0,0,0,0.9))',
                                }}
                              >
                                {nameLines.map((line, idx) => (
                                  <tspan key={idx} x="0" dy={idx === 0 ? 0 : 12.5}>
                                    {line}
                                  </tspan>
                                ))}
                              </text>
                            )}

                            {/* Clan Label inside plaque */}
                            {node.clanLabel && (
                              <text
                                x="0"
                                y={hasTwoLines ? 14 : 11.5}
                                textAnchor="middle"
                                fill="#fde68a"
                                fontSize="9.5"
                                fontWeight="800"
                                fontFamily="'Vazirmatn', system-ui, sans-serif"
                                style={{
                                  paintOrder: 'stroke fill',
                                  stroke: '#140702',
                                  strokeWidth: '2px',
                                }}
                              >
                                {node.clanLabel}
                              </text>
                            )}

                            {/* Spouse Name below plaque */}
                            {node.spouseLabel && (
                              <text
                                x="0"
                                y={spouseY}
                                textAnchor="middle"
                                fill="#4f0d22"
                                fontSize="9.5"
                                fontWeight="800"
                                fontFamily="'Vazirmatn', system-ui, sans-serif"
                                style={{
                                  paintOrder: 'stroke fill',
                                  stroke: '#fff8ea',
                                  strokeWidth: '2.8px',
                                  strokeLinejoin: 'round',
                                }}
                              >
                                {node.spouseLabel}
                              </text>
                            )}

                            {/* Birth Year on Branch */}
                            {node.subLabel && (
                              <text
                                x="0"
                                y={subY}
                                textAnchor="middle"
                                fill="#fed25a"
                                fontSize="9.2"
                                fontWeight="bold"
                                fontFamily="'Vazirmatn', system-ui, sans-serif"
                                style={{
                                  paintOrder: 'stroke fill',
                                  stroke: '#140702',
                                  strokeWidth: '2px',
                                }}
                              >
                                {node.subLabel}
                              </text>
                            )}
                          </g>
                        );
                      })()}

                      {/* === 3. نسل ۲: نسل بعد روی برگ (نوه‌ها روی برگ‌های شاداب متصل به شاخه - اتصال طبیعی وسط برگ به شاخه) === */}
                      {node.role === 'leaf' && (() => {
                        const nameLines = node.nameLines ?? (node.label ? [node.label] : []);
                        const hasTwoLines = nameLines.length > 1;
                        const maxLineLen = nameLines.reduce((m, l) => Math.max(m, Array.from(l).length), 0);
                        const leafFontSize = maxLineLen > 12 ? '10' : maxLineLen > 9 ? '11' : (isMartyrNode ? '12.8' : '12');
                        const nameStartY = isMartyrNode
                          ? (hasTwoLines ? -17 : -11)
                          : (node.clanLabel ? (hasTwoLines ? -20 : -12) : (hasTwoLines ? -14 : -6));
                        const clanY = hasTwoLines ? 5 : 2;
                        const subY = node.clanLabel ? (hasTwoLines ? 17 : 15) : (hasTwoLines ? 13 : 12);
                        const spouseY = 42;

                        return (
                          <g>
                            <g transform={`rotate(${node.rotation})`}>
                              {/* Soft Cast Leaf Shadow */}
                              <path
                                d="M 2 -46 C 28 -28, 30 12, 2 27 C -28 12, -26 -28, 2 -46 Z"
                                fill="#000000"
                                opacity="0.28"
                                filter="blur(3px)"
                              />

                              {/* Botanical Persian Leaf Blade with natural organic contour variants */}
                              <path
                                d={
                                  ((node.member.firstName?.length || 0) + (node.generation || 0)) % 3 === 0
                                    ? "M 2 -50 C 16 -36, 28 -16, 26 4 C 24 16, 12 23, 0 26 C -13 23, -24 14, -24 0 C -24 -18, -14 -36, 2 -50 Z"
                                    : ((node.member.firstName?.length || 0) + (node.generation || 0)) % 3 === 1
                                    ? "M -2 -50 C 14 -34, 26 -14, 24 4 C 22 17, 10 23, 0 26 C -12 23, -26 14, -27 -2 C -27 -19, -16 -36, -2 -50 Z"
                                    : "M 0 -51 C 18 -34, 28 -12, 25 6 C 22 17, 11 23, 0 26 C -11 23, -22 17, -25 6 C -28 -12, -18 -34, 0 -51 Z"
                                }
                                fill={leafFill}
                                stroke={leafStroke}
                                strokeWidth="1.6"
                                filter="url(#leafGlow)"
                              />

                              {/* Specular Sunlight Sheen on Leaf Surface */}
                              <path
                                d="M 0 -46 C 16 -30, 18 4, 0 21 C -7 8, -6 -18, 0 -46 Z"
                                fill="url(#leafSheenGrad)"
                              />
                              {/* Morning Dewdrop Specular Highlight (شبنم صبحگاهی نگارگری) */}
                              <circle cx="12" cy="-14" r="2.2" fill="#ffffff" opacity="0.6" />
                              <circle cx="12.6" cy="-14.6" r="0.8" fill="#ffffff" />

                              {/* Natural Woody Petiole (دمبرگ چوبی پیوسته و طبیعی از انتهای شاخه تا بطن و وسط برگ) */}
                              <path
                                d="M -3.2 31 C -2.2 22, -1.2 14, 0 8 C 1.2 14, 2.2 22, 3.2 31 Z"
                                fill="#4a250e"
                                stroke="#240f04"
                                strokeWidth="0.8"
                              />

                              {/* Branch Junction Collar & Axillary Green Stipules (طوقه اتصال و گوشوارک‌های برگ) */}
                              <ellipse cx="0" cy="29" rx="4.5" ry="2.2" fill="#381b08" />
                              <path d="M -3 27 Q -7 23, -8 18 Q -4 19, -2 24" fill="#40916c" stroke="#1b4332" strokeWidth="0.5" />
                              <path d="M 3 27 Q 7 23, 8 18 Q 4 19, 2 24" fill="#40916c" stroke="#1b4332" strokeWidth="0.5" />

                              {/* Gently Curved Golden Central Midrib (رگبرگ اصلی خمیده و طبیعی از دمبرگ تا نوک برگ) */}
                              <path
                                d="M 0 11 Q 1.5 -18, 0 -47"
                                stroke={isMartyrNode ? '#ffffff' : '#fff082'}
                                strokeWidth="1.4"
                                strokeLinecap="round"
                                fill="none"
                                opacity="0.82"
                              />

                              {/* Natural Lateral Leaf Veins (رگبرگ‌های فرعی زرین با زاویه طبیعی) */}
                              <path d="M 0 -30 Q 14 -24, 21 -18" stroke={isMartyrNode ? '#ffffff' : '#e4f7a2'} strokeWidth="0.8" opacity="0.56" fill="none" />
                              <path d="M 0 -30 Q -14 -24, -21 -18" stroke={isMartyrNode ? '#ffffff' : '#e4f7a2'} strokeWidth="0.8" opacity="0.56" fill="none" />
                              <path d="M 0 -16 Q 16 -9, 24 -3" stroke={isMartyrNode ? '#ffffff' : '#e4f7a2'} strokeWidth="0.8" opacity="0.56" fill="none" />
                              <path d="M 0 -16 Q -16 -9, -24 -3" stroke={isMartyrNode ? '#ffffff' : '#e4f7a2'} strokeWidth="0.8" opacity="0.56" fill="none" />
                              <path d="M 0 0 Q 15 7, 22 13" stroke={isMartyrNode ? '#ffffff' : '#e4f7a2'} strokeWidth="0.8" opacity="0.56" fill="none" />
                              <path d="M 0 0 Q -15 7, -22 13" stroke={isMartyrNode ? '#ffffff' : '#e4f7a2'} strokeWidth="0.8" opacity="0.56" fill="none" />
                              <path d="M 0 12 Q 11 17, 16 21" stroke={isMartyrNode ? '#ffffff' : '#e4f7a2'} strokeWidth="0.7" opacity="0.48" fill="none" />
                              <path d="M 0 12 Q -11 17, -16 21" stroke={isMartyrNode ? '#ffffff' : '#e4f7a2'} strokeWidth="0.7" opacity="0.48" fill="none" />

                              {/* Martyr Badge if applicable */}
                              {isMartyrNode && (
                                <text
                                  x="0"
                                  y="-30"
                                  textAnchor="middle"
                                  fill="#ffffff"
                                  fontSize="9"
                                  fontWeight="900"
                                  fontFamily="'Vazirmatn', system-ui, sans-serif"
                                  style={{
                                    paintOrder: 'stroke fill',
                                    stroke: '#5c071d',
                                    strokeWidth: '2px',
                                    filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.9))',
                                  }}
                                >
                                  {tr('شهید', 'الشهيد', 'Martyr')}
                                </text>
                              )}

                              {/* Member Name in Persian Calligraphy */}
                              {nameLines.length > 0 && (
                                <text
                                  x="0"
                                  y={nameStartY}
                                  textAnchor="middle"
                                  fill={textColor}
                                  fontSize={leafFontSize}
                                  fontWeight="900"
                                  fontFamily="'Vazirmatn', 'Noto Sans Arabic', sans-serif"
                                  style={{
                                    paintOrder: 'stroke fill',
                                    stroke: textStroke,
                                    strokeWidth: '2.9px',
                                    strokeLinejoin: 'round',
                                    filter: 'drop-shadow(0 1.5px 2px rgba(0,0,0,0.85))',
                                  }}
                                >
                                  {nameLines.map((line, idx) => (
                                    <tspan key={idx} x="0" dy={idx === 0 ? 0 : 12}>
                                      {line}
                                    </tspan>
                                  ))}
                                </text>
                              )}

                              {/* Clan Name on Leaf */}
                              {node.clanLabel && (
                                <text
                                  x="0"
                                  y={clanY}
                                  textAnchor="middle"
                                  fill={textColor}
                                  fontSize="8.6"
                                  fontWeight="800"
                                  fontFamily="'Vazirmatn', system-ui, sans-serif"
                                  style={{
                                    paintOrder: 'stroke fill',
                                    stroke: textStroke,
                                    strokeWidth: '2.2px',
                                    opacity: 0.96,
                                  }}
                                >
                                  {node.clanLabel}
                                </text>
                              )}

                              {/* Birth Year in Persian Digits (در نیمه پایینی بطن برگ) */}
                              {node.subLabel && (
                                <text
                                  x="0"
                                  y={subY}
                                  textAnchor="middle"
                                  fill={textColor}
                                  fontSize="9"
                                  fontWeight="bold"
                                  fontFamily="'Vazirmatn', system-ui, sans-serif"
                                  style={{
                                    paintOrder: 'stroke fill',
                                    stroke: textStroke,
                                    strokeWidth: '1.8px',
                                    opacity: 0.95,
                                  }}
                                >
                                  {node.subLabel}
                                </text>
                              )}
                            </g>

                            {/* Spouse Name cleanly horizontal beneath Leaf petiole */}
                            {node.spouseLabel && (
                              <text
                                x="0"
                                y={spouseY}
                                textAnchor="middle"
                                fill="#2d1106"
                                fontSize="9.2"
                                fontWeight="800"
                                fontFamily="'Vazirmatn', system-ui, sans-serif"
                                style={{
                                  paintOrder: 'stroke fill',
                                  stroke: '#fffdf5',
                                  strokeWidth: '3px',
                                  strokeLinejoin: 'round',
                                }}
                              >
                                {node.spouseLabel}
                              </text>
                            )}
                          </g>
                        );
                      })()}

                      {/* === 4. نسل ۳: نسل بعدی روی گل (نتیجه‌ها روی گل‌های محمدی دوطبقه نگارگری سنتی) === */}
                      {node.role === 'flower' && (() => {
                        const nameLines = node.nameLines ?? (node.label ? [node.label] : []);
                        const hasTwoLines = nameLines.length > 1;
                        const maxLineLen = nameLines.reduce((m, l) => Math.max(m, Array.from(l).length), 0);
                        const flowerFontSize = maxLineLen > 12 ? '9.8' : maxLineLen > 9 ? '10.8' : '12';
                        const nameStartY = node.clanLabel
                          ? (hasTwoLines ? -8 : -2)
                          : (hasTwoLines ? -4 : 4);
                        const clanY = hasTwoLines ? 13 : 10.5;
                        const subY = node.clanLabel ? (hasTwoLines ? 23 : 20.5) : (hasTwoLines ? 19 : 16.5);
                        const spouseY = Math.max(32, subY + 13);

                        return (
                          <g>
                            {/* Soft Flower Shadow */}
                            <circle cx="0" cy="2" r="30" fill="#000000" opacity="0.24" filter="blur(3px)" />

                            {/* Flower Calyx & Layered Double-Tier Sculpted Rose Petals */}
                            <g transform={`rotate(${node.rotation})`}>
                              {/* Woody Pedicel & Calyx Leaves */}
                              <path d="M -3 26 C -2 20, -1 14, 0 10 C 1 14, 2 20, 3 26 Z" fill="#4a250e" stroke="#240f04" strokeWidth="0.8" />
                              <path d="M -5 20 C -3 15, -2 12, 0 10 C 2 12, 3 15, 5 20 Z" fill="#2d6a4f" stroke="#1b4332" strokeWidth="0.8" />
                              <path d="M -4 19 C -14 19, -20 12, -16 5 C -10 8, -6 13, -4 19 Z" fill="#40916c" stroke="#1b4332" strokeWidth="0.6" />
                              <path d="M 4 19 C 14 19, 20 12, 16 5 C 10 8, 6 13, 4 19 Z" fill="#40916c" stroke="#1b4332" strokeWidth="0.6" />

                              {/* Outer Tier: 5 Rich Damask Rose Petals */}
                              {[0, 72, 144, 216, 288].map((deg) => (
                                <g key={`flower_petal_${deg}`} transform={`rotate(${deg})`}>
                                  <path
                                    d="M 0 -5 C 11 -8, 22 -18, 17 -28 C 11 -34, 4 -31, 0 -29 C -4 -31, -11 -34, -17 -28 C -22 -18, -11 -8, 0 -5 Z"
                                    fill={isMartyrNode ? 'url(#martyrLeafGrad)' : 'url(#flowerPetalGrad)'}
                                    stroke={isMartyrNode ? '#ffffff' : '#a8133a'}
                                    strokeWidth="0.9"
                                    filter="url(#leafGlow)"
                                  />
                                  <path d="M 0 -10 L 0 -25 M -4 -14 Q -7 -21, -9 -25 M 4 -14 Q 7 -21, 9 -25" stroke="#fff0f3" strokeWidth="0.65" opacity="0.45" fill="none" />
                                </g>
                              ))}

                              {/* Inner Tier: 5 Offset Soft Blush Petals for Miniature Depth */}
                              {[36, 108, 180, 252, 324].map((deg) => (
                                <g key={`flower_inner_petal_${deg}`} transform={`rotate(${deg}) scale(0.72)`}>
                                  <path
                                    d="M 0 -4 C 9 -7, 17 -15, 13 -23 C 8 -27, 3 -25, 0 -23 C -3 -25, -8 -27, -13 -23 C -17 -15, -9 -7, 0 -4 Z"
                                    fill={isMartyrNode ? 'url(#martyrLeafGrad)' : 'url(#flowerInnerPetalGrad)'}
                                    stroke={isMartyrNode ? '#ffccd5' : '#c9184a'}
                                    strokeWidth="0.7"
                                    opacity="0.92"
                                  />
                                </g>
                              ))}
                            </g>

                            {/* Inner Flower Heart with Golden Ring & Bright Ivory Center for Crisp Calligraphy */}
                            <circle cx="0" cy="0" r="17" fill="#fffdf4" stroke="#d4af37" strokeWidth="1.4" />
                            <circle cx="0" cy="0" r="14.5" fill="url(#goldStarGrad)" opacity="0.32" />

                            {/* Stamen dots around center ring */}
                            {[0, 45, 90, 135, 180, 225, 270, 315].map((sDeg) => (
                              <circle
                                key={`stamen_${sDeg}`}
                                cx={Math.cos((sDeg * Math.PI) / 180) * 13.5}
                                cy={Math.sin((sDeg * Math.PI) / 180) * 13.5}
                                r="1.3"
                                fill="#b57a22"
                              />
                            ))}

                            {/* Member Name directly on the Flower Heart */}
                            {nameLines.length > 0 && (
                              <text
                                x="0"
                                y={nameStartY}
                                textAnchor="middle"
                                fill="#260f04"
                                fontSize={flowerFontSize}
                                fontWeight="900"
                                fontFamily="'Vazirmatn', 'Noto Sans Arabic', sans-serif"
                                style={{
                                  paintOrder: 'stroke fill',
                                  stroke: '#fffdf4',
                                  strokeWidth: '3.2px',
                                  strokeLinejoin: 'round',
                                }}
                              >
                                {nameLines.map((line, idx) => (
                                  <tspan key={idx} x="0" dy={idx === 0 ? 0 : 11}>
                                    {line}
                                  </tspan>
                                ))}
                              </text>
                            )}

                            {/* Clan Name on Flower */}
                            {node.clanLabel && (
                              <text
                                x="0"
                                y={clanY}
                                textAnchor="middle"
                                fill="#782807"
                                fontSize="8.2"
                                fontWeight="800"
                                fontFamily="'Vazirmatn', system-ui, sans-serif"
                                style={{
                                  paintOrder: 'stroke fill',
                                  stroke: '#fffdf4',
                                  strokeWidth: '2.4px',
                                }}
                              >
                                {node.clanLabel}
                              </text>
                            )}

                            {/* Birth Year on Flower */}
                            {node.subLabel && (
                              <text
                                x="0"
                                y={subY}
                                textAnchor="middle"
                                fill="#593405"
                                fontSize="8.2"
                                fontWeight="bold"
                                fontFamily="'Vazirmatn', system-ui, sans-serif"
                                style={{
                                  paintOrder: 'stroke fill',
                                  stroke: '#fffdf4',
                                  strokeWidth: '2px',
                                }}
                              >
                                {node.subLabel}
                              </text>
                            )}

                            {/* Spouse Name cleanly below Flower */}
                            {node.spouseLabel && (
                              <text
                                x="0"
                                y={spouseY}
                                textAnchor="middle"
                                fill="#4f0d22"
                                fontSize="9"
                                fontWeight="800"
                                fontFamily="'Vazirmatn', system-ui, sans-serif"
                                style={{
                                  paintOrder: 'stroke fill',
                                  stroke: '#fffdf5',
                                  strokeWidth: '2.8px',
                                  strokeLinejoin: 'round',
                                }}
                              >
                                {node.spouseLabel}
                              </text>
                            )}
                          </g>
                        );
                      })()}

                      {/* === 5. نسل ۴+: بعدی شکوفه (نبیره‌ها و ندیده‌ها روی شکوفه‌های بهاری دوطیف) === */}
                      {node.role === 'blossom' && (() => {
                        const nameLines = node.nameLines ?? (node.label ? [node.label] : []);
                        const hasTwoLines = nameLines.length > 1;
                        const maxLineLen = nameLines.reduce((m, l) => Math.max(m, Array.from(l).length), 0);
                        const blossomFontSize = maxLineLen > 12 ? '9.2' : maxLineLen > 9 ? '10' : '11.2';
                        const nameStartY = node.clanLabel
                          ? (hasTwoLines ? -8 : -2)
                          : (hasTwoLines ? -4 : 3);
                        const clanY = hasTwoLines ? 11.5 : 9.5;
                        const subY = node.clanLabel ? (hasTwoLines ? 20.5 : 18.5) : (hasTwoLines ? 16.5 : 14.5);
                        const spouseY = Math.max(28, subY + 12);

                        return (
                          <g>
                            {/* Soft Blossom Shadow */}
                            <circle cx="0" cy="2" r="24" fill="#000000" opacity="0.2" filter="blur(2.5px)" />

                            {/* Blossom Calyx & Sculpted Almond Blossom Petals */}
                            <g transform={`rotate(${node.rotation})`}>
                              {/* Woody Pedicel & Calyx Sepals */}
                              <path d="M -2.5 24 C -1.5 18, -1 12, 0 8 C 1 12, 1.5 18, 2.5 24 Z" fill="#4a250e" stroke="#240f04" strokeWidth="0.7" />
                              <path d="M -4 16 C -2 13, -1 10, 0 8 C 1 10, 2 13, 4 16 Z" fill="#40916c" />

                              {/* 5 Sculpted Spring Blossom Petals */}
                              {[0, 72, 144, 216, 288].map((deg) => (
                                <g key={`blossom_petal_${deg}`} transform={`rotate(${deg})`}>
                                  <path
                                    d="M 0 -4 C 9 -7, 17 -15, 13 -22 C 8 -26, 3 -24, 0 -22 C -3 -24, -8 -26, -13 -22 C -17 -15, -9 -7, 0 -4 Z"
                                    fill={isMartyrNode ? 'url(#martyrLeafGrad)' : 'url(#violetBlossomGrad)'}
                                    stroke={isMartyrNode ? '#ffffff' : '#967ac4'}
                                    strokeWidth="0.85"
                                  />
                                  <path
                                    d="M 0 -6 C 5 -8, 10 -12, 8 -16 C 4 -18, 0 -17, 0 -17 C 0 -17, -4 -18, -8 -16 C -10 -12, -5 -8, 0 -6 Z"
                                    fill={isMartyrNode ? '#ff758f' : 'url(#blushBlossomInnerGrad)'}
                                    opacity="0.75"
                                  />
                                </g>
                              ))}
                            </g>

                            {/* Blossom Heart (کاملاً افقی و خوانا برای اسامی متقارن) */}
                            <circle cx="0" cy="0" r="14.5" fill="#fffdf6" stroke="#c49735" strokeWidth="1.15" />

                            {/* Golden Pistil Dots */}
                            {[0, 60, 120, 180, 240, 300].map((pDeg) => (
                              <circle
                                key={`pistil_${pDeg}`}
                                cx={Math.cos((pDeg * Math.PI) / 180) * 11}
                                cy={Math.sin((pDeg * Math.PI) / 180) * 11}
                                r="1.2"
                                fill="#c9184a"
                              />
                            ))}

                            {/* Member Name directly on the Blossom */}
                            {nameLines.length > 0 && (
                              <text
                                x="0"
                                y={nameStartY}
                                textAnchor="middle"
                                fill="#1d092b"
                                fontSize={blossomFontSize}
                                fontWeight="900"
                                fontFamily="'Vazirmatn', 'Noto Sans Arabic', sans-serif"
                                style={{
                                  paintOrder: 'stroke fill',
                                  stroke: '#ffffff',
                                  strokeWidth: '3.2px',
                                  strokeLinejoin: 'round',
                                }}
                              >
                                {nameLines.map((line, idx) => (
                                  <tspan key={idx} x="0" dy={idx === 0 ? 0 : 10}>
                                    {line}
                                  </tspan>
                                ))}
                              </text>
                            )}

                            {/* Clan Name on Blossom */}
                            {node.clanLabel && (
                              <text
                                x="0"
                                y={clanY}
                                textAnchor="middle"
                                fill="#5b1866"
                                fontSize="7.8"
                                fontWeight="800"
                                fontFamily="'Vazirmatn', system-ui, sans-serif"
                                style={{
                                  paintOrder: 'stroke fill',
                                  stroke: '#ffffff',
                                  strokeWidth: '2.2px',
                                }}
                              >
                                {node.clanLabel}
                              </text>
                            )}

                            {/* Birth Year on Blossom */}
                            {node.subLabel && (
                              <text
                                x="0"
                                y={subY}
                                textAnchor="middle"
                                fill="#4a154b"
                                fontSize="7.8"
                                fontWeight="bold"
                                fontFamily="'Vazirmatn', system-ui, sans-serif"
                                style={{
                                  paintOrder: 'stroke fill',
                                  stroke: '#ffffff',
                                  strokeWidth: '1.8px',
                                }}
                              >
                                {node.subLabel}
                              </text>
                            )}

                            {/* Spouse Name cleanly below Blossom */}
                            {node.spouseLabel && (
                              <text
                                x="0"
                                y={spouseY}
                                textAnchor="middle"
                                fill="#3b0d2e"
                                fontSize="8.5"
                                fontWeight="800"
                                fontFamily="'Vazirmatn', system-ui, sans-serif"
                                style={{
                                  paintOrder: 'stroke fill',
                                  stroke: '#ffffff',
                                  strokeWidth: '2.8px',
                                  strokeLinejoin: 'round',
                                }}
                              >
                                {node.spouseLabel}
                              </text>
                            )}
                          </g>
                        );
                      })()}
                    </g>
                  );
                })}
              </g>

              {/* LAYER F: PERIMETER BOTEH-JEGHEH FRAME (قاب سنتی بته‌جقه و ترنج اصیل - دور بوم مطابق نگاره پیوست) */}
              {showBotehFrame && (
                <g id="persian-boteh-frame" pointerEvents="none">
                  {/* Outer Lacquered Frame Wood Band */}
                  <rect
                    x="0"
                    y="0"
                    width={CANVAS_WIDTH}
                    height={CANVAS_HEIGHT}
                    fill="none"
                    stroke="url(#frameWoodGrad)"
                    strokeWidth="56"
                  />

                  {/* Outer Golden Border Pinstripe */}
                  <rect
                    x="4"
                    y="4"
                    width={CANVAS_WIDTH - 8}
                    height={CANVAS_HEIGHT - 8}
                    fill="none"
                    stroke="url(#goldRimGrad)"
                    strokeWidth="2.5"
                    rx="4"
                  />

                  {/* Inner Golden Border Edge */}
                  <rect
                    x="56"
                    y="56"
                    width={CANVAS_WIDTH - 112}
                    height={CANVAS_HEIGHT - 112}
                    fill="none"
                    stroke="url(#goldRimGrad)"
                    strokeWidth="2.2"
                  />
                  <rect
                    x="60"
                    y="60"
                    width={CANVAS_WIDTH - 120}
                    height={CANVAS_HEIGHT - 120}
                    fill="none"
                    stroke="#ffd700"
                    strokeWidth="0.8"
                    strokeDasharray="6 4"
                    opacity="0.65"
                  />

                  {/* Top Border Repeating Boteh-Jegheh (Paisleys) */}
                  {Array.from({ length: Math.max(10, Math.floor((CANVAS_WIDTH - 190) / 72)) }).map((_, i) => (
                    <use
                      key={`top_boteh_${i}`}
                      href="#border-boteh-motif"
                      x={95 + i * 72}
                      y="28"
                      transform={`rotate(90, ${95 + i * 72}, 28)`}
                    />
                  ))}

                  {/* Bottom Border Repeating Boteh-Jegheh (Paisleys) */}
                  {Array.from({ length: Math.max(10, Math.floor((CANVAS_WIDTH - 190) / 72)) }).map((_, i) => (
                    <use
                      key={`bottom_boteh_${i}`}
                      href="#border-boteh-motif"
                      x={95 + i * 72}
                      y={CANVAS_HEIGHT - 28}
                      transform={`rotate(-90, ${95 + i * 72}, ${CANVAS_HEIGHT - 28})`}
                    />
                  ))}

                  {/* Left Border Repeating Boteh-Jegheh (Paisleys) */}
                  {Array.from({ length: Math.max(8, Math.floor((CANVAS_HEIGHT - 190) / 72)) }).map((_, i) => (
                    <use
                      key={`left_boteh_${i}`}
                      href="#border-boteh-motif"
                      x="28"
                      y={95 + i * 72}
                      transform={`rotate(0, 28, ${95 + i * 72})`}
                    />
                  ))}

                  {/* Right Border Repeating Boteh-Jegheh (Paisleys) */}
                  {Array.from({ length: Math.max(8, Math.floor((CANVAS_HEIGHT - 190) / 72)) }).map((_, i) => (
                    <use
                      key={`right_boteh_${i}`}
                      href="#border-boteh-motif"
                      x={CANVAS_WIDTH - 28}
                      y={95 + i * 72}
                      transform={`rotate(180, ${CANVAS_WIDTH - 28}, ${95 + i * 72})`}
                    />
                  ))}

                  {/* Four Corner Persian Latchak Ornaments */}
                  <use href="#corner-latchak-motif" x="0" y="0" />
                  <use href="#corner-latchak-motif" x="0" y="0" transform={`translate(${CANVAS_WIDTH}, 0) scale(-1, 1)`} />
                  <use href="#corner-latchak-motif" x="0" y="0" transform={`translate(0, ${CANVAS_HEIGHT}) scale(1, -1)`} />
                  <use href="#corner-latchak-motif" x="0" y="0" transform={`translate(${CANVAS_WIDTH}, ${CANVAS_HEIGHT}) scale(-1, -1)`} />
                </g>
              )}
            </svg>
          </div>

          {/* Floating Mobile-Friendly Legend & Help */}
          <div data-leaf-ui-overlay="true" className="absolute bottom-[max(0.75rem,env(safe-area-inset-bottom))] right-3 sm:bottom-6 sm:right-6 z-30">
            {isLegendOpen ? (
              <div className={`bg-stone-950/95 border border-amber-600/60 rounded-2xl p-3 sm:p-4 text-amber-100 shadow-2xl backdrop-blur-md max-w-[calc(100vw-1.5rem)] sm:max-w-xs space-y-2 ${textAlign} animate-in fade-in zoom-in-95`}>
                <div className="flex items-center justify-between border-b border-amber-700/40 pb-1.5">
                  <button
                    onClick={() => setIsLegendOpen(false)}
                    className="p-1 hover:bg-stone-800 text-amber-400 rounded-lg cursor-pointer"
                    title={tr('بستن راهنما', 'إغلاق الدليل', 'Close Legend')}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-black text-amber-200">{tr('راهنمای مراتب درختی', 'دليل مراتب الشجرة', 'Tree Hierarchy Guide')}</span>
                    <Trees className="w-3.5 h-3.5 text-amber-400" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                  <div className="flex items-center gap-2 bg-stone-900/75 px-2.5 py-1.5 rounded-lg border border-amber-500/20">
                    <svg viewBox="0 0 20 20" className="w-4 h-4 shrink-0" aria-hidden="true">
                      <circle cx="10" cy="10" r="8" fill="#fff8db" stroke="#d4af37" strokeWidth="1.8" />
                      <circle cx="10" cy="10" r="3.5" fill="#781919" />
                    </svg>
                    <span className="font-bold text-amber-200">{tr('تنه: سلسله خاندان', 'الجذع: عميد الأسرة', 'Trunk: Progenitor')}</span>
                  </div>
                  <div className="flex items-center gap-2 bg-stone-900/75 px-2.5 py-1.5 rounded-lg border border-amber-500/20">
                    <svg viewBox="0 0 20 20" className="w-4 h-4 shrink-0" aria-hidden="true">
                      <path d="M 2 10 C 4 5, 16 5, 18 10 C 16 15, 4 15, 2 10 Z" fill="#693717" stroke="#d4af37" strokeWidth="1.2" />
                    </svg>
                    <span className="font-bold text-amber-300">{tr('شاخه: فرزندان', 'الغصن: الأبناء', 'Branch: Children')}</span>
                  </div>
                  <div className="flex items-center gap-2 bg-stone-900/75 px-2.5 py-1.5 rounded-lg border border-emerald-500/25">
                    <svg viewBox="0 0 20 20" className="w-4 h-4 shrink-0" aria-hidden="true">
                      <path d="M 10 2 C 15 6, 16 13, 10 17 C 4 13, 5 6, 10 2 Z" fill="#2e8c53" stroke="#7be1a2" strokeWidth="1.1" />
                    </svg>
                    <span className="font-bold text-emerald-300">{tr('برگ: نوه‌ها', 'الورقة: الأحفاد', 'Leaf: Grandchildren')}</span>
                  </div>
                  <div className="flex items-center gap-2 bg-stone-900/75 px-2.5 py-1.5 rounded-lg border border-rose-500/25">
                    <svg viewBox="0 0 20 20" className="w-4 h-4 shrink-0" aria-hidden="true">
                      <circle cx="10" cy="10" r="7" fill="#e03a68" stroke="#ffccd5" strokeWidth="1.1" />
                      <circle cx="10" cy="10" r="3" fill="#fff9db" />
                    </svg>
                    <span className="font-bold text-rose-300">{tr('گل: نتیجه‌ها', 'الزهرة: أبناء الأحفاد', 'Flower: Great-Grandchildren')}</span>
                  </div>
                  <div className="flex items-center gap-2 bg-stone-900/75 px-2.5 py-1.5 rounded-lg border border-purple-500/25">
                    <svg viewBox="0 0 20 20" className="w-4 h-4 shrink-0" aria-hidden="true">
                      <circle cx="10" cy="10" r="6.5" fill="#e9d8fd" stroke="#967ac4" strokeWidth="1.1" />
                      <circle cx="10" cy="10" r="2.5" fill="#c9184a" />
                    </svg>
                    <span className="font-bold text-purple-300">{tr('شکوفه: نبیره‌ها', 'البرعم: الجيل الرابع+', 'Blossom: 4th+ Gen')}</span>
                  </div>
                  <div className="flex items-center gap-2 bg-stone-900/75 px-2.5 py-1.5 rounded-lg border border-red-500/25">
                    <svg viewBox="0 0 20 20" className="w-4 h-4 shrink-0" aria-hidden="true">
                      <path d="M 10 2 C 15 6, 16 13, 10 17 C 4 13, 5 6, 10 2 Z" fill="#e6194b" stroke="#ffccd5" strokeWidth="1.1" />
                    </svg>
                    <span className="font-bold text-red-300">{tr('سرخ: شهیدان', 'أحمر: الشهداء', 'Crimson: Martyrs')}</span>
                  </div>
                </div>
                <p className="text-[10px] text-amber-200/60 pt-0.5 leading-normal">
                  {tr(
                    'سلسله مراتب درختی: اول روی تنه، بعد روی شاخه، نسل بعد روی برگ، نسل بعد روی گل، و نوآمدگان روی شکوفه.',
                    'تسلسل الشجرة: أولاً على الجذع، ثم على الغصن، والجيل التالي على الورقة، ثم الزهرة، والأجيال الأحدث على البراعم.',
                    'Botanical hierarchy: first on the trunk, then branches, leaves, flowers, and newest descendants on blossoms.'
                  )}
                </p>
              </div>
            ) : (
              <button
                onClick={() => setIsLegendOpen(true)}
                className="flex items-center gap-1.5 bg-stone-950/90 hover:bg-stone-900 border border-amber-600/60 text-amber-200 px-3 py-1.5 rounded-xl text-xs font-bold shadow-xl transition-all cursor-pointer backdrop-blur-md"
                title={tr('مشاهده راهنمای نمادهای درختی', 'عرض دليل رموز الشجرة', 'Show Tree Symbols Guide')}
              >
                <Trees className="w-3.5 h-3.5 text-amber-400" />
                <span>{tr('راهنمای درختی', 'دليل الشجرة', 'Tree Guide')}</span>
              </button>
            )}
          </div>

          {/* Floating On-Canvas Zoom & Fit Controls */}
          <div data-leaf-ui-overlay="true" className="absolute bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-3 sm:bottom-6 sm:left-6 z-30 flex items-center gap-1 bg-stone-950/90 border border-amber-600/60 rounded-xl p-1 shadow-xl backdrop-blur-md">
            <button
              onClick={handleZoomIn}
              className="p-1.5 hover:bg-stone-800 text-amber-300 rounded-lg transition-all"
              title={tr('بزرگ‌نمایی (+)', 'تكبير (+)', 'Zoom In (+)')}
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              onClick={handleFitToScreen}
              className="px-2 py-1 hover:bg-stone-800 text-amber-200 text-xs font-bold rounded-lg transition-all font-mono"
              title={tr('تطبیق کامل اندازه درخت با صفحه نمایش', 'ملاءمة حجم الشجرة للشاشة', 'Fit Tree to Screen')}
            >
              {tr('تطبیق صفحه', 'ملاءمة الشاشة', 'Fit Screen')}
            </button>
            <button
              onClick={handleZoomOut}
              className="p-1.5 hover:bg-stone-800 text-amber-300 rounded-lg transition-all"
              title={tr('کوچک‌نمایی (-)', 'تصغير (-)', 'Zoom Out (-)')}
            >
              <ZoomOut className="w-4 h-4" />
            </button>
          </div>

          {/* Active Node Detail Popover */}
          {activeNode && (() => {
            const activeMasked = isFemaleMemberLocked(activeNode, members, privacyUnlocked);
            const activeFullName = getDisplayMemberName(activeNode, members, privacyUnlocked, language);
            const activeFather = activeNode.fatherId && members[activeNode.fatherId] ? members[activeNode.fatherId] : null;
            const activeFatherMasked = activeFather ? isFemaleMemberLocked(activeFather, members, privacyUnlocked) : false;
            const activeFatherFullName = activeFather
              ? getDisplayMemberName(activeFather, members, privacyUnlocked, language)
              : '';
            const activeFatherFirst = activeFather
              ? activeFatherMasked
                ? getMaskedRelativeLabel(isMotherWithOutsideSpouse(activeFather, members) ? 'mother' : 'lady', language, false)
                : getLocalizedMemberFirstLast(activeFather, language).firstName
              : '';

            return (
              <>
              <div data-leaf-ui-overlay="true" className={`absolute top-3 left-3 right-3 sm:right-auto sm:top-4 sm:left-4 bg-stone-900/95 border border-amber-500/70 rounded-2xl p-4 text-amber-100 shadow-2xl backdrop-blur-md w-auto sm:w-80 max-h-[75dvh] overflow-y-auto overscroll-contain touch-pan-y select-text ${textAlign} space-y-3 z-40 animate-in fade-in slide-in-from-top-4`}>
                <div className="flex items-start justify-between border-b border-amber-700/40 pb-2.5">
                  <button
                    onClick={() => setActiveNodeId(null)}
                    className="p-1 hover:bg-stone-800 text-amber-400 rounded-lg cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                  <div className="flex items-center gap-2">
                    <div className={textAlign}>
                      <h3 className="text-sm font-black text-amber-200">
                        {activeFullName}
                      </h3>
                      <p className="text-[11px] text-amber-400/80">
                        {activeNode.id === selectedRootId
                          ? tr('🌳 جایگاه در تنه درخت (ریشه)', '🌳 الموقع في جذع الشجرة (الأصل)', '🌳 Position: Tree Trunk (Root)')
                          : activeNode.fatherId === selectedRootId
                            ? tr('🪵 جایگاه در شاخه بزرگ (فرزند)', '🪵 الموقع في الغصن الرئيسي (الابن/الابنة)', '🪵 Position: Main Branch (Child)')
                            : tr('🌿 شاخسار و برگ‌های خاندان', '🌿 أغصان وأوراق شجرة العائلة', '🌿 Family Canopy & Foliage')}
                      </p>
                    </div>
                    {activeNode.avatar && !activeMasked ? (
                      <button
                        type="button"
                        onClick={() => setIsPortraitOpen(true)}
                        className="group relative w-11 h-11 rounded-full bg-amber-500/20 border-2 border-amber-400/70 overflow-hidden flex items-center justify-center shrink-0 cursor-pointer hover:scale-105 transition-transform"
                        title={tr('کلیک برای بزرگ‌نمایی و شفاف‌سازی عکس', 'انقر لتكبير وتحسين الصورة', 'Click to enlarge & enhance portrait')}
                        id="btn-leaf-zoom-portrait"
                      >
                        <img src={activeNode.avatar} alt="" className="w-full h-full object-cover" />
                        <span className="print-hide absolute inset-0 bg-black/0 group-hover:bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                          <ZoomIn className="w-4 h-4 text-white" />
                        </span>
                      </button>
                    ) : (
                      <div className="w-11 h-11 rounded-full bg-amber-500/20 border border-amber-500/60 overflow-hidden flex items-center justify-center shrink-0">
                        <User className="w-5 h-5 text-amber-300" />
                      </div>
                    )}
                  </div>
                </div>

                {/* Information Grid */}
                <div className="space-y-1.5 text-xs text-amber-200/90">
                  {activeFather ? (
                    <div className="flex justify-between">
                      <span className="text-amber-400/70">{tr('فرزند (نام پدر):', 'ابن/ابنة (الأب):', 'Father:')}</span>
                      <span className="font-bold">{activeFatherFullName}</span>
                    </div>
                  ) : (
                    <div className="flex justify-between">
                      <span className="text-amber-400/70">{tr('نسب / والد:', 'النسب / الوالد:', 'Lineage:')}</span>
                      <span className="text-amber-300/80">{tr('ریشه تبار (بدون والد در درخت)', 'أصل النسب (بدون والد مسجل)', 'Lineage Root (No parent recorded)')}</span>
                    </div>
                  )}
                  {!activeMasked && activeNode.birthDate && (
                    <div className="flex justify-between">
                      <span className="text-amber-400/70">{tr('تاریخ تولد:', 'تاريخ الميلاد:', 'Birth Date:')}</span>
                      <span>{fmtDigits(activeNode.birthDate)}</span>
                    </div>
                  )}
                  {!activeMasked && activeNode.deathDate && (
                    <div className="flex justify-between">
                      <span className="text-amber-400/70">{tr('تاریخ وفات:', 'تاريخ الوفاة:', 'Death Date:')}</span>
                      <span>{fmtDigits(activeNode.deathDate)}</span>
                    </div>
                  )}
                  {!activeMasked && activeNode.clan && (
                    <div className="flex justify-between">
                      <span className="text-amber-400/70">{tr('طایفه / تیره:', 'الفخذ / الفرع:', 'Clan / Branch:')}</span>
                      <span>{getLocalizedText(activeNode.clan, language)}</span>
                    </div>
                  )}
                  {!activeMasked && (() => {
                    const sIds = Array.from(
                      new Set([
                        ...(Array.isArray(activeNode.spouseIds) ? activeNode.spouseIds : []),
                        ...(activeNode.spouseId ? [activeNode.spouseId] : []),
                      ])
                    ).filter((sid) => Boolean(members[sid]));
                    if (sIds.length === 0) return null;
                    const sNames = sIds.map((sid) => {
                      const sp = members[sid];
                      return getDisplayMemberName(sp, members, privacyUnlocked, language);
                    });
                    return (
                      <div className="flex justify-between gap-2">
                        <span className="text-amber-400/70 shrink-0">
                          {sNames.length > 1 ? tr('همسران:', 'الأزواج:', 'Spouses:') : tr('همسر:', 'الزوج/الزوجة:', 'Spouse:')}
                        </span>
                        <span className="font-bold text-rose-200 truncate">{sNames.join(tr('، ', '، ', ', '))}</span>
                      </div>
                    );
                  })()}
                </div>

                {/* Action Buttons */}
                <div className="space-y-2 pt-1 border-t border-amber-800/40">
                  {activeNode.id !== selectedRootId && (
                    <button
                      onClick={() => {
                        setSelectedRootId(activeNode.id);
                        setActiveNodeId(null);
                        handleResetZoom();
                      }}
                      className="w-full py-2 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-stone-950 font-black rounded-xl text-xs transition-all flex items-center justify-center gap-1.5 shadow-md cursor-pointer"
                    >
                      <Trees className="w-4 h-4" />
                      <span>
                        {tr('قرار دادن این شخص در تنه درخت (ریشه)', 'تعيين هذا الشخص كأصل في الجذع', 'Set as Tree Trunk Root')}
                        {activeFatherFirst ? ` (${tr(`فرزند ${activeFatherFirst}`, `ابن/ابنة ${activeFatherFirst}`, `Child of ${activeFatherFirst}`)})` : ''}
                      </span>
                    </button>
                  )}

                  {onSelectMemberDetails && (
                    <button
                      onClick={() => {
                        onSelectMemberDetails(activeNode.id);
                        onClose();
                      }}
                      className="w-full py-1.5 bg-stone-800 hover:bg-stone-700 text-amber-200 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>{tr('مشاهده پرونده کامل عضو', 'عرض الملف الكامل للعضو', 'View Full Member Profile')}</span>
                    </button>
                  )}
                </div>
              </div>
              {activeNode.avatar && !activeMasked && (
                <PortraitLightboxModal
                  isOpen={isPortraitOpen}
                  onClose={() => setIsPortraitOpen(false)}
                  src={activeNode.avatar}
                  memberName={activeFullName}
                  subtitle={activeFather ? `${tr('فرزند', 'ابن/ابنة', 'Child of')} ${activeFatherFullName}` : undefined}
                  isDeceased={activeNode.isDeceased}
                />
              )}
              </>
            );
          })()}
        </div>
      </div>

      {/* Dual-Format High-Res Poster Export Chooser (PDF & PNG) - Unclipped on Desktop & Mobile */}
      {isExportMenuOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/65 backdrop-blur-xs p-4 animate-in fade-in duration-150"
          onClick={() => {
            if (!exportingFormat) setIsExportMenuOpen(false);
          }}
          id="leaf-export-format-overlay"
          dir={dir}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-sm bg-stone-900 border border-amber-500/60 rounded-3xl shadow-2xl p-5 space-y-4 text-amber-100 ${textAlign}`}
            id="leaf-export-format-menu"
            role="dialog"
            aria-modal="true"
            aria-label={tr('انتخاب فرمت دریافت پوستر', 'اختر صيغة تنزيل الملصق', 'Choose Poster Export Format')}
          >
            <div className="flex items-center justify-between border-b border-amber-700/40 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-amber-300 shrink-0">
                  <Download className="w-4.5 h-4.5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-amber-100">
                    {tr('دریافت پوستر با کیفیت اصلی', 'تنزيل الملصق بالجودة الأصلية', 'Export High-Res Poster')}
                  </h3>
                  <p className="text-[11px] text-amber-300/75">
                    {tr('فرمت دلخواه را بدون افت کیفیت انتخاب کنید', 'اختر الصيغة المطلوبة بدون فقدان الجودة', 'Select lossless export format')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={exportingFormat !== null}
                onClick={() => setIsExportMenuOpen(false)}
                className="p-1.5 hover:bg-stone-800 disabled:opacity-40 text-amber-300 rounded-xl cursor-pointer"
                title={tr('بستن', 'إغلاق', 'Close')}
                id="btn-close-leaf-export-menu"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>

            <div className="space-y-2.5">
              {/* Lossless Print-Grade PDF */}
              <button
                type="button"
                disabled={exportingFormat !== null}
                onClick={handleExportPDF}
                id="btn-export-leaf-pdf"
                className={`w-full min-h-[56px] p-3.5 rounded-2xl border border-rose-400/45 bg-gradient-to-r from-rose-950/60 via-stone-900 to-stone-900 hover:border-rose-400 hover:bg-rose-950/80 disabled:opacity-55 transition-all flex items-center justify-between gap-3 cursor-pointer active:scale-[0.98] ${textAlign}`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-rose-500/20 border border-rose-400/40 flex items-center justify-center text-rose-300 shrink-0">
                    {exportingFormat === 'pdf' ? (
                      <RotateCcw className="w-5 h-5 animate-spin" />
                    ) : (
                      <FileText className="w-5 h-5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-black text-amber-100">
                      {exportingFormat === 'pdf'
                        ? tr('در حال آماده‌سازی فایل PDF...', 'جاري تجهيز ملف PDF...', 'Preparing PDF...')
                        : tr('دریافت فایل PDF (پوستر چاپی)', 'تنزيل ملف PDF (للطباعة)', 'Download PDF Poster')}
                    </div>
                    <div className="text-[11px] text-amber-200/75 truncate">
                      {tr('بدون افت کیفیت، مناسب چاپ بزرگ و ارسال', 'بدون فقدان الجودة، مثالي للطباعة الكبيرة', 'Lossless print quality, ideal for large printing')}
                    </div>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-lg bg-rose-500/25 border border-rose-400/50 text-rose-200 text-[10px] font-black shrink-0">
                  PDF
                </span>
              </button>

              {/* Lossless Ultra-HD PNG */}
              <button
                type="button"
                disabled={exportingFormat !== null}
                onClick={handleExportPNG}
                id="btn-export-leaf-png"
                className={`w-full min-h-[56px] p-3.5 rounded-2xl border border-amber-500/45 bg-gradient-to-r from-amber-950/55 via-stone-900 to-stone-900 hover:border-amber-400 hover:bg-amber-950/75 disabled:opacity-55 transition-all flex items-center justify-between gap-3 cursor-pointer active:scale-[0.98] ${textAlign}`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-amber-300 shrink-0">
                    {exportingFormat === 'png' ? (
                      <RotateCcw className="w-5 h-5 animate-spin" />
                    ) : (
                      <ImageIcon className="w-5 h-5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-black text-amber-100">
                      {exportingFormat === 'png'
                        ? tr('در حال ساخت تصویر PNG...', 'جاري إنشاء صورة PNG...', 'Rendering PNG...')
                        : tr('دریافت تصویر PNG (وضوح بالا)', 'تنزيل صورة PNG (دقة فائقة)', 'Download Ultra-HD PNG')}
                    </div>
                    <div className="text-[11px] text-amber-200/75 truncate">
                      {tr('تصویر تمام‌قد با کیفیت فوق‌العاده بالا', 'صورة كاملة بدقة فائقة بدون تشويش', 'Full-resolution lossless poster image')}
                    </div>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-lg bg-amber-500/25 border border-amber-400/50 text-amber-200 text-[10px] font-black shrink-0">
                  PNG
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Botanical Display Fields Settings Modal (نام - نام خانوادگی - نام همسر - خاندان) */}
      {isDisplaySettingsOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/65 backdrop-blur-xs p-4 animate-in fade-in duration-150"
          onClick={() => setIsDisplaySettingsOpen(false)}
          id="leaf-display-settings-overlay"
          dir={dir}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-sm bg-stone-900 border border-amber-500/60 rounded-3xl shadow-2xl p-5 space-y-4 text-amber-100 ${textAlign}`}
            id="leaf-display-settings-menu"
            role="dialog"
            aria-modal="true"
            aria-label={tr('تنظیمات نمایش شجره درختی', 'إعدادات عرض الشجرة التراثية', 'Botanical Tree Display Settings')}
          >
            <div className="flex items-center justify-between border-b border-amber-700/40 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-amber-300 shrink-0">
                  <SlidersHorizontal className="w-4.5 h-4.5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-amber-100">
                    {tr('تنظیمات نمایش اطلاعات', 'إعدادات عرض البيانات', 'Display Settings')}
                  </h3>
                  <p className="text-[11px] text-amber-300/75">
                    {tr('انتخاب بخش‌های قابل نمایش روی شاخه، برگ و گل', 'اختر العناصر الظاهرة على الغصن والورقة والزهرة', 'Choose what appears on branches, leaves & blossoms')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsDisplaySettingsOpen(false)}
                className="p-1.5 hover:bg-stone-800 text-amber-300 rounded-xl cursor-pointer"
                title={tr('بستن', 'إغلاق', 'Close')}
                id="btn-close-leaf-display-settings"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>

            <div className="space-y-2">
              {([
                {
                  key: 'showFirstName' as const,
                  label: tr('نام', 'الاسم الأول', 'First Name'),
                  desc: tr('نمایش نام کوچک شخص روی برگ و شاخه', 'إظهار الاسم الأول للشخص', 'Show person given name'),
                  icon: User,
                },
                {
                  key: 'showLastName' as const,
                  label: tr('نام خانوادگی', 'اسم العائلة', 'Last Name'),
                  desc: tr('نمایش نام خانوادگی در کنار نام شخص', 'إظهار اسم العائلة بجانب الاسم', 'Show family surname with name'),
                  icon: FileText,
                },
                {
                  key: 'showSpouseName' as const,
                  label: tr('نام همسر', 'اسم الزوج/الزوجة', 'Spouse Name'),
                  desc: tr('نوشتن نام همسر زیر نام هر شخص (در صورت ثبت)', 'كتابة اسم الزوج/الزوجة أسفل كل شخص', 'Show spouse name when recorded'),
                  icon: Heart,
                },
                {
                  key: 'showClan' as const,
                  label: tr('خاندان', 'العائلة / القبيلة', 'Clan / Lineage'),
                  desc: tr('نمایش عنوان خاندان همراه نام شخص', 'إظهار اسم الخاندان مع الاسم الكامل', 'Show clan/house name'),
                  icon: Trees,
                },
              ]).map((item) => {
                const enabled = displaySettings[item.key];
                const IconComp = item.icon;
                return (
                  <button
                    key={item.key}
                    type="button"
                    id={`toggle-leaf-${item.key}`}
                    onClick={() =>
                      setDisplaySettings((prev) => ({
                        ...prev,
                        [item.key]: !prev[item.key],
                      }))
                    }
                    className={`w-full min-h-[54px] px-3.5 py-2.5 rounded-2xl border transition-all flex items-center justify-between gap-3 cursor-pointer active:scale-[0.98] ${textAlign} ${
                      enabled
                        ? 'bg-amber-500/15 border-amber-500/60 text-amber-100'
                        : 'bg-stone-950/60 border-stone-800 text-amber-200/55 hover:border-amber-700/50'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
                          enabled
                            ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                            : 'bg-stone-900 border-stone-800 text-stone-500'
                        }`}
                      >
                        <IconComp className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-black truncate">{item.label}</div>
                        <div className="text-[10.5px] text-amber-200/70 truncate">{item.desc}</div>
                      </div>
                    </div>

                    <div
                      className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                        enabled ? 'bg-amber-500 justify-end' : 'bg-stone-700 justify-start'
                      }`}
                    >
                      <span className="w-5 h-5 rounded-full bg-white shadow-sm flex items-center justify-center">
                        {enabled && <Check className="w-3 h-3 text-amber-700 stroke-[3]" />}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 pt-2 border-t border-amber-800/40">
              <button
                type="button"
                id="btn-leaf-display-show-all"
                onClick={() => setDisplaySettings({ ...DEFAULT_LEAF_DISPLAY_SETTINGS })}
                className="flex-1 min-h-[44px] px-3 py-2 bg-stone-800 hover:bg-stone-700 text-amber-200 rounded-xl text-xs font-bold transition-all cursor-pointer active:scale-95"
              >
                {tr('نمایش همه موارد', 'إظهار الكل', 'Show All')}
              </button>
              <button
                type="button"
                id="btn-leaf-display-done"
                onClick={() => setIsDisplaySettingsOpen(false)}
                className="flex-1 min-h-[44px] px-3 py-2 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-stone-950 rounded-xl text-xs font-black transition-all cursor-pointer shadow-md active:scale-95"
              >
                {tr('تایید و بستن', 'تأكيد وإغلاق', 'Done')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
