/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect, useLayoutEffect, useMemo, useCallback } from 'react';
import { FamilyMember, COLOR_THEMES, ThemeMode, TreeCardDisplayConfig, DEFAULT_TREE_CARD_DISPLAY_CONFIG, HighlightedKinshipPath, AppLanguage, FeaturesVisibilityConfig, DEFAULT_FEATURES_VISIBILITY } from '../types';
import { triggerScopedPrint } from '../utils/printManager';
import { isCapacitorNativeApp, isTabletOrMobileDevice } from '../utils/platformApi';
import type { PrintSettings } from './PrintSetupModal';
import { 
  calculateFamilyTreeLayout, 
  calculateSpouseSVGPath,
  getAvatarConfig, 
  PositionedNode,
  CoupleRelation,
  findRashidSeddiqiFocalMember,
  resolveDefaultFocalMemberId,
  DEFAULT_HORIZONTAL_NODE_SPACING,
  DEFAULT_VERTICAL_NODE_SPACING,
  MIN_HORIZONTAL_NODE_SPACING,
  MAX_HORIZONTAL_NODE_SPACING,
  MIN_VERTICAL_NODE_SPACING,
  MAX_VERTICAL_NODE_SPACING,
} from '../utils/layout';
import {
  DEFAULT_LAZY_THRESHOLD,
  collectRevealPathIds,
  computeLazyCollapsedParents
} from '../utils/lazyBranchLoader';
import { 
  ZoomIn, 
  ZoomOut, 
  Maximize, 
  Search, 
  Plus, 
  UserPlus, 
  Heart, 
  Award, 
  Info, 
  ChevronDown, 
  ChevronUp, 
  Sliders, 
  Sparkles, 
  Check, 
  Eye, 
  EyeOff, 
  Network, 
  X, 
  Layers, 
  Filter, 
  RefreshCw, 
  Copy, 
  Palette, 
  User, 
  Users,
  Printer, 
  FileText, 
  Trees, 
  Download, 
  Image as ImageIcon, 
  MoveHorizontal, 
  MoveVertical, 
  Share2, 
  Flower2, 
  Leaf, 
  Star, 
  Crown,
  Zap,
  Sun,
  Moon,
  Clock,
  Laptop,
  Camera,
  MessageCircle,
  Loader2,
  BookOpen,
  QrCode,
  Scroll,
  Type,
  Lock,
  Compass,
  Crosshair,
  Minimize2,
  GitBranch,
  Columns3,
  MoreHorizontal
} from 'lucide-react';
import QuickPeekPopover from './QuickPeekPopover';
import MillerColumnsModal from './MillerColumnsModal';
import PortraitLightboxModal from './PortraitLightboxModal';
import NodeSpacingCustomizer from './NodeSpacingCustomizer';
import { useAutoTheme } from '../utils/themeEngine';
import VoiceSearchButton from './VoiceSearchButton';
import LazyAvatar from './LazyAvatar';
import {
  BranchColorConfig,
  DEFAULT_BRANCH_CONFIG,
  getMemberBranchType,
  memberMatchesNotesOrBio,
  BRANCH_COLOR_PRESETS
} from '../utils/branchHelper';
import {
  checkMaternalLineage,
  computeSheikhLineageDepthMap,
  formatMemberNameWithFather
} from '../utils/relationship';
import { getSpouseRelationStatus } from '../utils/spouseStatus';
import { calculateAge } from '../utils/dateHelper';
import {
  isGenderPrivacyUnlocked,
  setGenderPrivacyUnlocked,
  verifyGenderPasscodeAsync,
  isMotherWithOutsideSpouse,
  getMaskedMotherName,
  useGenderPrivacyUnlocked,
  isFemaleMemberLocked,
  getDisplayMemberName,
  getMaskedRelativeLabel,
} from '../utils/genderPrivacy';
import { isSectionPasscodeRequired } from '../utils/sectionSecurity';
import { useLanguage } from '../utils/i18n';
import {
  getLocalizedMemberFirstLast,
  getLocalizedMemberFullName,
  getLocalizedText,
  formatLocalizedDigits,
  matchesMemberLocalizedQuery,
  translateKinshipLabel
} from '../utils/nameTransliteration';

interface FamilyTreeCanvasProps {
  members: Record<string, FamilyMember>;
  onSelectMember: (id: string) => void;
  onAddRelative: (memberId: string, type: 'father' | 'mother' | 'spouse' | 'child') => void;
  selectedMemberId: string | null;
  onAddFirstMember?: () => void;
  isCloudSynced?: boolean;
  isLoading?: boolean;
  customHiddenMemberIds?: Set<string>;
  onToggleHideMember?: (id: string) => void;
  onUnhideAllMembers?: () => void;
  bgPattern?: string;
  onSelectBgPattern?: (pattern: string) => void;
  theme?: string;
  onSelectTheme?: (theme: string) => void;
  connectorStyle?: 'straight' | 'bezier' | 'rounded';
  onSelectConnectorStyle?: (style: 'straight' | 'bezier' | 'rounded') => void;
  showGrid?: boolean;
  onToggleShowGrid?: (show: boolean) => void;
  genderBorders?: boolean;
  onToggleGenderBorders?: (borders: boolean) => void;
  cardScale?: 'compact' | 'standard' | 'spacious';
  onSelectCardScale?: (scale: 'compact' | 'standard' | 'spacious') => void;
  animatedFlow?: boolean;
  onToggleAnimatedFlow?: (animated: boolean) => void;
  treeOrientation?: 'vertical' | 'horizontal';
  onSelectTreeOrientation?: (orientation: 'vertical' | 'horizontal') => void;
  nodeHorizontalSpacing?: number;
  nodeVerticalSpacing?: number;
  nodeIcon?: string;
  onSelectNodeIcon?: (icon: string) => void;
  initialZoomLevel?: number;
  focalMemberId?: string | null;
  onOpenThemeSettings?: () => void;
  branchColorConfig?: BranchColorConfig;
  onUpdateBranchColorConfig?: (config: Partial<BranchColorConfig>) => void;
  adminWhatsApp?: string;
  onOpenHeritageCard?: (memberId?: string) => void;
  onOpenTraditionalLeafTree?: (memberId?: string) => void;
  onOpenReunionHub?: () => void;
  onOpenContribution?: (memberId?: string) => void;
  onOpenFacialResemblance?: (memberId?: string) => void;
  cardDisplayConfig?: Partial<TreeCardDisplayConfig>;
  onUpdateCardDisplayConfig?: (config: Partial<TreeCardDisplayConfig>) => void;
  isLiteMode?: boolean;
  onToggleLiteMode?: () => void;
  featuresVisibility?: FeaturesVisibilityConfig;
  highlightedKinshipPath?: HighlightedKinshipPath | null;
  onClearHighlightedKinshipPath?: () => void;
  onOpenKinshipFinder?: () => void;
  externalPrintConfig?: (PrintSettings & { triggerNonce: number }) | null;
}

const getLocalizedOrdinal = (n: number, lang: AppLanguage = 'fa') => {
  if (lang === 'en') {
    const mod100 = n % 100;
    if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
    const mod10 = n % 10;
    if (mod10 === 1) return `${n}st`;
    if (mod10 === 2) return `${n}nd`;
    if (mod10 === 3) return `${n}rd`;
    return `${n}th`;
  }
  if (lang === 'ar') {
    const ordinalsAr = ['', 'الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس', 'السابع', 'الثامن', 'التاسع', 'العاشر'];
    return ordinalsAr[n] || `${formatLocalizedDigits(n, 'ar')}`;
  }
  const ordinalsFa = ['', 'اول', 'دوم', 'سوم', 'چهارم', 'پنجم', 'ششم', 'هفتم', 'هشتم', 'نهم', 'دهم'];
  return ordinalsFa[n] || `${formatLocalizedDigits(n, 'fa')}ام`;
};

const getLifePeriodString = (
  member: FamilyMember,
  showYears: boolean = true,
  showAge: boolean = true,
  lang: AppLanguage = 'fa'
): string => {
  const ageObj = showAge ? calculateAge(
    member.birthDate,
    member.deathDate,
    member.isDeceased,
    member.birthCalendarType || 'shamsi',
    member.deathCalendarType || 'shamsi',
    lang
  ) : null;

  const ageBadge = ageObj
    ? lang === 'en'
      ? `(${ageObj.years} yrs)`
      : lang === 'ar'
      ? `(${formatLocalizedDigits(ageObj.years, 'ar')} سنة)`
      : `(${ageObj.shortText})`
    : '';

  if (!member.birthDate && !member.deathDate) {
    if (member.isDeceased) {
      return lang === 'en' ? 'Deceased' : lang === 'ar' ? 'متوفى' : 'درگذشته';
    }
    return '';
  }

  if (!showYears) {
    return ageBadge;
  }

  const unknownMark = lang === 'en' ? '?' : '؟';
  const birth = member.birthDate ? member.birthDate.split('/')[0] : unknownMark;
  if (member.isDeceased) {
    const death = member.deathDate ? member.deathDate.split('/')[0] : unknownMark;
    const datesStr = formatLocalizedDigits(`(${birth} - ${death})`, lang);
    return ageBadge ? `${datesStr} • ${ageBadge}` : datesStr;
  }
  const bornPrefix = lang === 'en' ? 'b.' : lang === 'ar' ? 'مواليد' : 'متولد';
  const bornStr = formatLocalizedDigits(`${bornPrefix} ${birth}`, lang);
  return ageBadge ? `${bornStr} • ${ageBadge}` : bornStr;
};

const getTreeDepth = (membersMap: Record<string, FamilyMember>): number => {
  const memo: Record<string, number> = {};
  const visiting = new Set<string>();

  const getDepth = (id: string): number => {
    if (memo[id] !== undefined) return memo[id];
    if (visiting.has(id)) return 0; // Break parent-child cycles safely
    const member = membersMap[id];
    if (!member) return 0;

    visiting.add(id);
    let fatherDepth = 0;
    let motherDepth = 0;

    if (member.fatherId && membersMap[member.fatherId] && !visiting.has(member.fatherId)) {
      fatherDepth = getDepth(member.fatherId);
    }
    if (member.motherId && membersMap[member.motherId] && !visiting.has(member.motherId)) {
      motherDepth = getDepth(member.motherId);
    }
    visiting.delete(id);

    memo[id] = 1 + Math.max(fatherDepth, motherDepth);
    return memo[id];
  };

  let maxDepth = 0;
  Object.keys(membersMap).forEach((id) => {
    maxDepth = Math.max(maxDepth, getDepth(id));
  });

  return maxDepth;
};

// Helper to determine if a generation index (1-based) is in the default hide ranges for solo generations (2-13, 16-20, 23-32)
const isDefaultHideGeneration = (genNum: number): boolean => {
  return (
    (genNum >= 2 && genNum <= 13) ||
    (genNum >= 16 && genNum <= 20) ||
    (genNum >= 23 && genNum <= 32)
  );
};

// Pure helper to compute aligned tree layout with consistent vertical generation tiers
const computeAlignedTreeLayout = (
  membersInput: Record<string, FamilyMember>,
  collapsedParentIds: Set<string>,
  customHiddenMemberIds: Set<string>,
  genLevelHeight: number,
  treeOrientation: 'vertical' | 'horizontal',
  nodeHorizontalSpacing: number = DEFAULT_HORIZONTAL_NODE_SPACING
) => {
  const rawResult = calculateFamilyTreeLayout(
    membersInput,
    collapsedParentIds,
    customHiddenMemberIds,
    genLevelHeight,
    treeOrientation,
    {
      horizontalSpacing: nodeHorizontalSpacing,
      verticalSpacing: genLevelHeight,
    }
  );
  if (!rawResult || !rawResult.nodes || rawResult.nodes.length === 0) {
    return rawResult;
  }

  if (treeOrientation === 'vertical') {
    const depthNodeMap = new Map<number, PositionedNode[]>();
    rawResult.nodes.forEach((n) => {
      const d = n.depth ?? 0;
      if (!depthNodeMap.has(d)) depthNodeMap.set(d, []);
      depthNodeMap.get(d)!.push(n);
    });

    const sortedDepths = Array.from(depthNodeMap.keys()).sort((a, b) => a - b);
    sortedDepths.forEach((d, depthIndex) => {
      const tierY = depthIndex * genLevelHeight + 70;
      const tierNodes = depthNodeMap.get(d) || [];
      tierNodes.forEach((n) => {
        n.y = tierY;
      });
    });

    const nodeByExactId = new Map<string, PositionedNode>();
    const primaryNodeByMemberId = new Map<string, PositionedNode>();
    rawResult.nodes.forEach((n) => {
      nodeByExactId.set(n.id, n);
      if (n.member?.id && (!primaryNodeByMemberId.has(n.member.id) || !n.isSpouseNode)) {
        primaryNodeByMemberId.set(n.member.id, n);
      }
    });

    const resolveNodeForRel = (id: string): PositionedNode | undefined =>
      nodeByExactId.get(id) || primaryNodeByMemberId.get(id);

    const relById = new Map<string, CoupleRelation>();
    if (rawResult.coupleRelations && rawResult.coupleRelations.length > 0) {
      rawResult.coupleRelations.forEach((cr) => {
        const n1 = resolveNodeForRel(cr.m1Id);
        const n2 =
          resolveNodeForRel(cr.m2Id) ||
          (cr.spouseNodeId && cr.spouseNodeId !== cr.m1Id ? resolveNodeForRel(cr.spouseNodeId) : undefined);
        if (n1 && n2 && n1.id !== n2.id) {
          const spousePath = calculateSpouseSVGPath({
            node1: n1,
            node2: n2,
            orientation: 'vertical',
            hasChildren: true,
            isConsanguineous: cr.isConsanguineous,
            archOffset: cr.archOffset,
          });
          cr.x1 = spousePath.startX;
          cr.y1 = spousePath.startY;
          cr.x2 = spousePath.endX;
          cr.y2 = spousePath.endY;
          cr.heartX = spousePath.heartX;
          cr.heartY = spousePath.heartY;
          cr.pathData = spousePath.pathD;
          cr.casingPathData = spousePath.casingPathD;
          cr.childExitX = spousePath.childExitX;
          cr.childExitY = spousePath.childExitY;
        }
        relById.set(cr.id, cr);
      });
    }

    if (rawResult.lines && rawResult.lines.length > 0) {
      rawResult.lines.forEach((line) => {
        if (line.type === 'marriage') {
          const matchRel = rawResult.coupleRelations?.find(
            (r) =>
              (r.m1Id === line.m1Id && r.m2Id === line.m2Id) ||
              (r.m1Id === line.m2Id && r.m2Id === line.m1Id)
          );
          if (matchRel) {
            line.x1 = matchRel.x1;
            line.y1 = matchRel.y1;
            line.x2 = matchRel.x2;
            line.y2 = matchRel.y2;
            line.heartX = matchRel.heartX;
            line.heartY = matchRel.heartY;
            line.pathData = matchRel.pathData;
            line.casingPathData = matchRel.casingPathData;
            line.archOffset = matchRel.archOffset;
          } else if (line.m1Id && line.m2Id) {
            const n1 = resolveNodeForRel(line.m1Id);
            const n2 = resolveNodeForRel(line.m2Id);
            if (n1 && n2 && n1.id !== n2.id) {
              const sp = calculateSpouseSVGPath({
                node1: n1,
                node2: n2,
                orientation: 'vertical',
                archOffset: line.archOffset,
              });
              line.x1 = sp.startX;
              line.y1 = sp.startY;
              line.x2 = sp.endX;
              line.y2 = sp.endY;
              line.heartX = sp.heartX;
              line.heartY = sp.heartY;
              line.pathData = sp.pathD;
              line.casingPathData = sp.casingPathD;
            }
          }
        } else if (line.type === 'child-drop' && line.parentId) {
          const rel = relById.get(line.parentId);
          const pNode = !rel ? resolveNodeForRel(line.parentId) : undefined;
          const refNode = rel ? resolveNodeForRel(rel.m1Id) : pNode;
          if (refNode) {
            const dropY1 = refNode.y + refNode.height;
            const dropY2 = dropY1 + (genLevelHeight - refNode.height) / 2;
            line.y1 = dropY1;
            line.y2 = dropY2;
            if (rel) {
              const dropX = rel.heartX ?? (rel.x1 + rel.x2) / 2;
              line.x1 = dropX;
              line.x2 = dropX;
            }
          }
        } else if (line.type === 'parent-bridge' && line.parentId) {
          const rel = relById.get(line.parentId);
          const pNode = !rel ? resolveNodeForRel(line.parentId) : undefined;
          const refNode = rel ? resolveNodeForRel(rel.m1Id) : pNode;
          if (refNode) {
            const dropY2 = refNode.y + refNode.height + (genLevelHeight - refNode.height) / 2;
            line.y1 = dropY2;
            line.y2 = dropY2;
          }
        } else if (line.type === 'child-connect' && line.childId) {
          const cNode = resolveNodeForRel(line.childId);
          const rel = line.parentId ? relById.get(line.parentId) : undefined;
          const pNode = !rel && line.parentId ? resolveNodeForRel(line.parentId) : undefined;
          const refNode = rel ? resolveNodeForRel(rel.m1Id) : pNode;
          if (cNode) {
            line.x1 = cNode.x + cNode.width / 2;
            line.x2 = cNode.x + cNode.width / 2;
            line.y2 = cNode.y;
            if (refNode) {
              line.y1 = refNode.y + refNode.height + (genLevelHeight - refNode.height) / 2;
            }
          }
        }
      });
    }

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    rawResult.nodes.forEach((n) => {
      if (n.x < minX) minX = n.x;
      if (n.x + n.width > maxX) maxX = n.x + n.width;
      if (n.y < minY) minY = n.y;
      if (n.y + n.height > maxY) maxY = n.y + n.height;
    });
    rawResult.bounds = {
      minX: minX === Infinity ? 0 : minX,
      maxX: maxX === -Infinity ? 1000 : maxX,
      minY: minY === Infinity ? 0 : minY,
      maxY: maxY === -Infinity ? 1000 : maxY,
    };
  }

  return rawResult;
};

interface AccordionItemProps {
  title: string;
  icon: React.ReactNode;
  badge?: React.ReactNode;
  isOpen: boolean;
  onToggle: () => void;
  children: React.ReactNode;
  summary?: string;
  variant?: 'amber' | 'primary' | 'default';
}

const AccordionItem: React.FC<AccordionItemProps> = ({
  title,
  icon,
  badge,
  isOpen,
  onToggle,
  children,
  summary,
  variant = 'default',
}) => {
  const getHeaderStyle = () => {
    if (variant === 'amber') {
      return isOpen
        ? 'bg-amber-100/90 border-amber-300 text-amber-950'
        : 'bg-amber-50/80 hover:bg-amber-100/60 border-amber-200/90 text-amber-950';
    }
    if (variant === 'primary') {
      return isOpen
        ? 'bg-primary/10 border-primary/30 text-primary font-bold'
        : 'bg-primary/5 hover:bg-primary/10 border-primary/20 text-natural-dark';
    }
    return isOpen
      ? 'bg-natural-footer/40 border-natural-border text-primary font-bold'
      : 'bg-natural-footer/15 hover:bg-natural-footer/30 border-natural-border/60 text-natural-dark';
  };

  return (
    <div className="border border-natural-border/70 rounded-2xl overflow-hidden transition-all shadow-2xs bg-white">
      <button
        type="button"
        onClick={onToggle}
        className={`w-full p-2.5 px-3 flex items-center justify-between text-start transition-all cursor-pointer select-none border-b ${getHeaderStyle()} ${
          isOpen ? '' : 'border-b-transparent'
        }`}
      >
        <div className="flex items-center gap-2 text-xs font-black truncate min-w-0">
          <div className="shrink-0">{icon}</div>
          <span className="truncate">{title}</span>
          {badge && <div className="shrink-0">{badge}</div>}
        </div>
        <div className="flex items-center gap-1.5 shrink-0 mr-1">
          {!isOpen && summary && (
            <span className="text-[10px] text-natural-sub font-normal truncate max-w-[85px] hidden sm:inline">
              {summary}
            </span>
          )}
          <div className={`p-1 rounded-lg transition-transform duration-200 ${isOpen ? 'rotate-180 text-primary bg-white/70 shadow-2xs' : 'text-natural-sub'}`}>
            <ChevronDown className="w-3.5 h-3.5" />
          </div>
        </div>
      </button>

      {isOpen && (
        <div className="p-3 space-y-3 bg-white animate-in fade-in slide-in-from-top-1 duration-200">
          {children}
        </div>
      )}
    </div>
  );
};

export default function FamilyTreeCanvas({
  members,
  onSelectMember,
  onAddRelative,
  selectedMemberId,
  onAddFirstMember,
  isCloudSynced,
  isLoading = false,
  customHiddenMemberIds: propsHiddenMemberIds,
  onToggleHideMember,
  onUnhideAllMembers: propsUnhideAllMembers,
  bgPattern = 'parchment',
  onSelectBgPattern,
  theme: propsTheme,
  onSelectTheme,
  connectorStyle: propsConnectorStyle,
  onSelectConnectorStyle,
  showGrid: propsShowGrid,
  onToggleShowGrid,
  genderBorders: propsGenderBorders,
  onToggleGenderBorders,
  cardScale: propsCardScale,
  onSelectCardScale,
  animatedFlow: propsAnimatedFlow,
  onToggleAnimatedFlow,
  treeOrientation: propsTreeOrientation,
  onSelectTreeOrientation,
  nodeHorizontalSpacing: propsNodeHorizontalSpacing,
  nodeVerticalSpacing: propsNodeVerticalSpacing,
  nodeIcon = 'tree',
  onSelectNodeIcon,
  initialZoomLevel = 0.7,
  focalMemberId = null,
  onOpenThemeSettings,
  branchColorConfig = DEFAULT_BRANCH_CONFIG,
  onUpdateBranchColorConfig,
  adminWhatsApp = '989177144910',
  onOpenHeritageCard,
  onOpenTraditionalLeafTree,
  onOpenReunionHub,
  onOpenContribution,
  onOpenFacialResemblance,
  cardDisplayConfig = {},
  onUpdateCardDisplayConfig,
  isLiteMode: propsLiteMode,
  onToggleLiteMode: propsToggleLiteMode,
  featuresVisibility = DEFAULT_FEATURES_VISIBILITY,
  highlightedKinshipPath = null,
  onClearHighlightedKinshipPath,
  onOpenKinshipFinder,
  externalPrintConfig = null,
}: FamilyTreeCanvasProps) {
  const canShowDepthAndAccordion = featuresVisibility?.showDepthAndAccordionControls !== false;
  const canShowBranchQuickTabs = featuresVisibility?.showBranchQuickTabs !== false;
  const canShowMillerBrowser = featuresVisibility?.showMillerColumnBrowser !== false;
  const { language, dir, isRtl, t, tr } = useLanguage();
  const fmtDigits = useCallback((v: string | number) => formatLocalizedDigits(v, language), [language]);
  const [canvasNotice, setCanvasNotice] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);
  const showCanvasNotice = useCallback((message: string, type: 'success' | 'error' | 'info' = 'info') => {
    setCanvasNotice({ type, message });
    setTimeout(() => setCanvasNotice((prev) => (prev?.message === message ? null : prev)), 4500);
  }, []);
  const containerRef = useRef<HTMLDivElement>(null);
  const [lightboxMember, setLightboxMember] = useState<FamilyMember | null>(null);

  const [localCardConfig, setLocalCardConfig] = useState<Partial<TreeCardDisplayConfig>>({});

  const mergedCardConfig: TreeCardDisplayConfig = useMemo(() => ({
    ...DEFAULT_TREE_CARD_DISPLAY_CONFIG,
    ...cardDisplayConfig,
    ...localCardConfig,
  }), [cardDisplayConfig, localCardConfig]);

  const effectiveCardFontSize: 'small' | 'medium' | 'large' | 'extralarge' = (mergedCardConfig.cardFontSize || mergedCardConfig.nameFontSize || 'medium') as any;

  const cardFontStyles = useMemo(() => {
    switch (effectiveCardFontSize) {
      case 'small':
        return {
          nameSizeClass: 'text-[11px] sm:text-[11.5px]',
          clanBadgeClass: 'text-[8px] sm:text-[8.5px] px-1 py-0.2',
          lifePeriodClass: 'text-[8.5px] sm:text-[9px]',
          occupationClass: 'text-[8px] sm:text-[8.5px]',
          spouseSubtitleClass: 'text-[7.5px] sm:text-[8px]',
          maternalBadgeClass: 'text-[7.5px] sm:text-[8px]',
        };
      case 'large':
        return {
          nameSizeClass: 'text-[14.5px] sm:text-[15.5px]',
          clanBadgeClass: 'text-[10px] sm:text-[10.5px] px-2 py-0.5',
          lifePeriodClass: 'text-[11px] sm:text-[11.5px]',
          occupationClass: 'text-[10.5px] sm:text-[11px]',
          spouseSubtitleClass: 'text-[9.5px] sm:text-[10px]',
          maternalBadgeClass: 'text-[9.5px] sm:text-[10px]',
        };
      case 'extralarge':
        return {
          nameSizeClass: 'text-[16px] sm:text-[17px]',
          clanBadgeClass: 'text-[11px] sm:text-[11.5px] px-2 py-0.5',
          lifePeriodClass: 'text-[12px] sm:text-[12.5px]',
          occupationClass: 'text-[11.5px] sm:text-[12px]',
          spouseSubtitleClass: 'text-[10.5px] sm:text-[11px]',
          maternalBadgeClass: 'text-[10.5px] sm:text-[11px]',
        };
      case 'medium':
      default:
        return {
          nameSizeClass: 'text-[12.5px] sm:text-[13.5px]',
          clanBadgeClass: 'text-[9px] sm:text-[9.5px] px-1.5 py-0.5',
          lifePeriodClass: 'text-[9.5px] sm:text-[10px]',
          occupationClass: 'text-[9px] sm:text-[9.5px]',
          spouseSubtitleClass: 'text-[8.5px] sm:text-[9px]',
          maternalBadgeClass: 'text-[8.5px] sm:text-[9px]',
        };
    }
  }, [effectiveCardFontSize]);

  const handleSetCardFontSize = useCallback((size: 'small' | 'medium' | 'large' | 'extralarge') => {
    setLocalCardConfig((prev) => ({
      ...prev,
      cardFontSize: size,
      nameFontSize: size,
    }));
    try {
      const saved = localStorage.getItem('shajareh_card_display_config');
      const current = saved ? JSON.parse(saved) : {};
      localStorage.setItem('shajareh_card_display_config', JSON.stringify({
        ...current,
        cardFontSize: size,
        nameFontSize: size,
      }));
    } catch {}
    if (onUpdateCardDisplayConfig) {
      onUpdateCardDisplayConfig({
        cardFontSize: size,
        nameFontSize: size,
      });
    }
  }, [onUpdateCardDisplayConfig]);
  
  const renderNodeIcon = useCallback((iconStyle: string) => {
    switch (iconStyle) {
      case 'tree':
        return <Trees className="w-3.5 h-3.5 text-white/95" />;
      case 'flower':
        return <Flower2 className="w-3.5 h-3.5 text-white/95" />;
      case 'arabesque':
        return <Sparkles className="w-3.5 h-3.5 text-white/95" />;
      case 'leaf':
        return <Leaf className="w-3.5 h-3.5 text-white/95" />;
      case 'star':
        return <Star className="w-3.5 h-3.5 text-white/95" />;
      case 'crown':
        return <Crown className="w-3.5 h-3.5 text-white/95" />;
      case 'user':
      default:
        return <User className="w-3.5 h-3.5 text-white/95" />;
    }
  }, []);
  
  const treeDepth = useMemo(() => getTreeDepth(members), [members]);

  // Panning & Zooming State
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 100, y: 50 });
  const [isDragging, setIsDragging] = useState<boolean>(false);

  // Gender privacy states (reactive across entire app via useGenderPrivacyUnlocked)
  const isPrivacyUnlocked = useGenderPrivacyUnlocked();
  const [canvasGenderFilter, setCanvasGenderFilter] = useState<'all' | 'male'>(() =>
    isGenderPrivacyUnlocked() ? 'all' : 'male'
  );
  useEffect(() => {
    setCanvasGenderFilter(isPrivacyUnlocked ? 'all' : 'male');
  }, [isPrivacyUnlocked]);
  const [isPrivacyPasscodeModalOpen, setIsPrivacyPasscodeModalOpen] = useState<boolean>(false);
  const [pendingGenderFilter, setPendingGenderFilter] = useState<'all' | null>(null);
  const [privacyPasscode, setPrivacyPasscode] = useState<string>('');
  const [passcodeError, setPasscodeError] = useState<string>('');

  // Quick-Peek Popover State
  const [quickPeekData, setQuickPeekData] = useState<{
    member: FamilyMember;
    generationLevel?: number;
    screenPos: { x: number; y: number };
  } | null>(null);
  const [quickPeekEnabled, setQuickPeekEnabled] = useState<boolean>(true);
  const hoverTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const leaveTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const handleCardMouseEnter = useCallback((e: React.MouseEvent, member: FamilyMember, depth?: number) => {
    // Disable hover quick-peek on mobile devices or touch screens
    const isTouchOrMobile = (typeof window !== 'undefined' && window.innerWidth < 768) || 
      (typeof navigator !== 'undefined' && /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent));
    if (!quickPeekEnabled || isTouchOrMobile) return;

    // Do NOT show hover popup for female members or protected mothers when privacy is locked in male view
    const isMaternalOutsideMother = !isPrivacyUnlocked && isMotherWithOutsideSpouse(member, members);
    const isFemaleInMaleView = !isPrivacyUnlocked && canvasGenderFilter === 'male' && member.gender === 'female';
    if (isMaternalOutsideMother || isFemaleInMaleView) return;

    if (leaveTimeoutRef.current) {
      clearTimeout(leaveTimeoutRef.current);
      leaveTimeoutRef.current = null;
    }
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const screenPos = {
      x: rect.left + rect.width / 2,
      y: rect.top,
    };
    hoverTimeoutRef.current = setTimeout(() => {
      setQuickPeekData({
        member,
        generationLevel: depth !== undefined ? depth + 1 : undefined,
        screenPos,
      });
    }, 220);
  }, [quickPeekEnabled, isPrivacyUnlocked, canvasGenderFilter, members]);

  const handleCardMouseLeave = useCallback(() => {
    if (hoverTimeoutRef.current) {
      clearTimeout(hoverTimeoutRef.current);
      hoverTimeoutRef.current = null;
    }
    leaveTimeoutRef.current = setTimeout(() => {
      setQuickPeekData(null);
    }, 180);
  }, []);

  const handlePopoverMouseEnter = useCallback(() => {
    if (leaveTimeoutRef.current) {
      clearTimeout(leaveTimeoutRef.current);
      leaveTimeoutRef.current = null;
    }
  }, []);

  const handlePopoverMouseLeave = useCallback(() => {
    setQuickPeekData(null);
  }, []);

  const dragStart = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lastTouchPos = useRef<{ x: number; y: number; time: number }>({ x: 0, y: 0, time: 0 });
  const velocity = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const inertiaAnimRef = useRef<number | null>(null);
  const cameraAnimRef = useRef<number | null>(null);

  // Multi-touch Pinch Zoom Ref
  const pinchStartDist = useRef<number | null>(null);
  const pinchStartZoom = useRef<number>(1);
  const pinchStartCenter = useRef<{ x: number; y: number } | null>(null);
  const pinchStartPan = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const pinchRectRef = useRef<{ left: number; top: number } | null>(null);
  const lastGestureSyncRef = useRef<{ x: number; y: number; zoom: number; time: number }>({ x: 0, y: 0, zoom: 1, time: 0 });

  // Direct GPU Transformed Layer Reference for latency-free mobile panning and pinching
  const transformedLayerRef = useRef<HTMLDivElement | null>(null);

  const updateTransformStyle = useCallback((panX: number, panY: number, currentZoom: number) => {
    if (transformedLayerRef.current) {
      if (!Number.isFinite(panX) || !Number.isFinite(panY) || !Number.isFinite(currentZoom)) {
        return;
      }
      transformedLayerRef.current.style.transform = `translate3d(${panX}px, ${panY}px, 0) scale(${currentZoom})`;
    }
  }, []);

  // High-performance animation frame throttling for touch, mouse, and wheel
  const touchRafRef = useRef<number | null>(null);
  const pendingTouchRef = useRef<{ panX: number; panY: number; zoom?: number } | null>(null);
  const mouseRafRef = useRef<number | null>(null);
  const pendingMousePanRef = useRef<{ x: number; y: number } | null>(null);
  const wheelRafRef = useRef<number | null>(null);
  const pendingWheelRef = useRef<{ panX: number; panY: number; zoom: number } | null>(null);

  // Double tap detection
  const lastTapTime = useRef<number>(0);

  const stopInertia = useCallback(() => {
    if (inertiaAnimRef.current !== null) {
      cancelAnimationFrame(inertiaAnimRef.current);
      inertiaAnimRef.current = null;
      const curX = Number.isFinite(panRef.current.x) ? panRef.current.x : 0;
      const curY = Number.isFinite(panRef.current.y) ? panRef.current.y : 0;
      setPan({ x: curX, y: curY });
    }
  }, []);

  const stopCameraAnimation = useCallback(() => {
    if (cameraAnimRef.current !== null) {
      cancelAnimationFrame(cameraAnimRef.current);
      cameraAnimRef.current = null;
      const curX = Number.isFinite(panRef.current.x) ? panRef.current.x : 0;
      const curY = Number.isFinite(panRef.current.y) ? panRef.current.y : 0;
      const curZoom = Number.isFinite(zoomRef.current) && zoomRef.current > 0 ? zoomRef.current : 1;
      setPan({ x: curX, y: curY });
      setZoom(curZoom);
    }
  }, []);

  const animateCameraTo = useCallback((targetPanX: number, targetPanY: number, targetZoom: number, duration = 280) => {
    stopCameraAnimation();
    stopInertia();

    if (!Number.isFinite(targetPanX) || !Number.isFinite(targetPanY) || !Number.isFinite(targetZoom)) {
      console.warn('animateCameraTo received non-finite coordinates, ignoring:', { targetPanX, targetPanY, targetZoom });
      return;
    }

    if (duration <= 0) {
      panRef.current = { x: targetPanX, y: targetPanY };
      zoomRef.current = targetZoom;
      updateTransformStyle(targetPanX, targetPanY, targetZoom);
      setPan({ x: targetPanX, y: targetPanY });
      setZoom(targetZoom);
      return;
    }

    const startPanX = Number.isFinite(panRef.current.x) ? panRef.current.x : 0;
    const startPanY = Number.isFinite(panRef.current.y) ? panRef.current.y : 0;
    const startZoom = Number.isFinite(zoomRef.current) ? zoomRef.current : 1;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const ease = 1 - Math.pow(1 - progress, 3); // Ease-out cubic for silk smooth motion

      const currentPanX = startPanX + (targetPanX - startPanX) * ease;
      const currentPanY = startPanY + (targetPanY - startPanY) * ease;
      const currentZoom = startZoom + (targetZoom - startZoom) * ease;

      panRef.current = { x: currentPanX, y: currentPanY };
      zoomRef.current = currentZoom;
      updateTransformStyle(currentPanX, currentPanY, currentZoom);

      if (progress < 1) {
        cameraAnimRef.current = requestAnimationFrame(step);
      } else {
        cameraAnimRef.current = null;
        setPan({ x: currentPanX, y: currentPanY });
        setZoom(currentZoom);
      }
    };

    cameraAnimRef.current = requestAnimationFrame(step);
  }, [stopCameraAnimation, stopInertia, updateTransformStyle]);

  const startInertia = useCallback((vx: number, vy: number) => {
    stopInertia();
    if (!Number.isFinite(vx) || !Number.isFinite(vy)) return;
    const maxVelocity = 40;
    let currentVx = Math.min(Math.max(vx, -maxVelocity), maxVelocity);
    let currentVy = Math.min(Math.max(vy, -maxVelocity), maxVelocity);
    const friction = 0.92;

    const step = () => {
      if (
        !Number.isFinite(currentVx) ||
        !Number.isFinite(currentVy) ||
        (Math.abs(currentVx) < 0.05 && Math.abs(currentVy) < 0.05)
      ) {
        stopInertia();
        const curX = Number.isFinite(panRef.current.x) ? panRef.current.x : 0;
        const curY = Number.isFinite(panRef.current.y) ? panRef.current.y : 0;
        panRef.current = { x: curX, y: curY };
        setPan({ x: curX, y: curY });
        return;
      }

      const curX = Number.isFinite(panRef.current.x) ? panRef.current.x : 0;
      const curY = Number.isFinite(panRef.current.y) ? panRef.current.y : 0;
      const nextX = curX + currentVx;
      const nextY = curY + currentVy;

      if (!Number.isFinite(nextX) || !Number.isFinite(nextY)) {
        stopInertia();
        return;
      }

      panRef.current = { x: nextX, y: nextY };
      updateTransformStyle(nextX, nextY, zoomRef.current);

      currentVx *= friction;
      currentVy *= friction;
      inertiaAnimRef.current = requestAnimationFrame(step);
    };

    inertiaAnimRef.current = requestAnimationFrame(step);
  }, [stopInertia, updateTransformStyle]);

  // Generation & level filtering & highlight states
  const [filterType, setFilterType] = useState<'all' | 'from' | 'only'>('all');
  const [selectedGeneration, setSelectedGeneration] = useState<number>(1);
  const [highlightedGenIndex, setHighlightedGenIndex] = useState<number | null>(null); // 0-based depth index
  const [highlightColor, setHighlightColor] = useState<string>('#F59E0B'); // Default warm gold/amber
  const [isGenPanelOpen, setIsGenPanelOpen] = useState(false);

  // Search State inside Canvas
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Mobile Initial Advanced Search Fields
  const [advFirstName, setAdvFirstName] = useState<string>('');
  const [advFatherName, setAdvFatherName] = useState<string>('');
  const [advGrandfatherName, setAdvGrandfatherName] = useState<string>('');
  const [advLastName, setAdvLastName] = useState<string>('');

  const handleClearMobileAdvSearch = () => {
    setAdvFirstName('');
    setAdvFatherName('');
    setAdvGrandfatherName('');
    setAdvLastName('');
    setSearchQuery('');
  };

  // Fallback local state if props are not passed
  const [localHiddenMemberIds, setLocalHiddenMemberIds] = useState<Set<string>>(new Set());

  const customHiddenMemberIds = useMemo(() => {
    return propsHiddenMemberIds ?? localHiddenMemberIds;
  }, [propsHiddenMemberIds, localHiddenMemberIds]);

  const hideMember = useCallback((id: string) => {
    if (onToggleHideMember) {
      onToggleHideMember(id);
    } else {
      setLocalHiddenMemberIds((prev) => {
        const next = new Set(prev);
        next.add(id);
        return next;
      });
    }
  }, [onToggleHideMember]);

  const unhideMember = useCallback((id: string) => {
    if (onToggleHideMember) {
      onToggleHideMember(id);
    } else {
      setLocalHiddenMemberIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  }, [onToggleHideMember]);

  const unhideAllMembers = useCallback(() => {
    if (propsUnhideAllMembers) {
      propsUnhideAllMembers();
    } else {
      setLocalHiddenMemberIds(new Set());
    }
  }, [propsUnhideAllMembers]);

  // Lineage path panel states (نسب‌نامه)
  const [showLineagePanel, setShowLineagePanel] = useState<boolean>(false);
  const [copiedLineageText, setCopiedLineageText] = useState<boolean>(false);
  const [copiedLineageListText, setCopiedLineageListText] = useState<boolean>(false);

  // Helper to check if a member belongs to the Sheikh (شیخ / شیوخ) clan
  const isSheikhMember = useCallback((member?: FamilyMember | null): boolean => {
    if (!member) return false;
    const clanText = (member.clan || '').trim().toLowerCase();
    const lastNameText = (member.lastName || '').trim().toLowerCase();
    const sheikhPatterns = ['شیخ', 'شیوخ', 'شیخی', 'الشیخ', 'مشایخ', 'صدیقی'];
    return (
      sheikhPatterns.some((pattern) => clanText.includes(pattern) || lastNameText.includes(pattern))
    );
  }, []);

  // Robust helper to trace lineage chain up to root ancestor (prioritizing Sheikh clan: if father is not Sheikh and mother is Sheikh, continue via mother; otherwise prioritize father)
  const getLineageChainForMember = useCallback((targetId: string, memberMap: Record<string, FamilyMember>): FamilyMember[] => {
    if (!targetId || !memberMap[targetId]) return [];

    const getPath = (id: string, visited: Set<string>): string[] => {
      if (!id || !memberMap[id] || visited.has(id)) return [];
      const nextVisited = new Set(visited);
      nextVisited.add(id);
      const m = memberMap[id];

      const father = m.fatherId ? memberMap[m.fatherId] : undefined;
      const mother = m.motherId ? memberMap[m.motherId] : undefined;

      let fatherPath: string[] = [];
      if (father) {
        fatherPath = getPath(father.id, nextVisited);
      }

      let motherPath: string[] = [];
      if (mother) {
        motherPath = getPath(mother.id, nextVisited);
      }

      // Priority Rule:
      // If father is NOT from Sheikh clan and mother IS from Sheikh clan,
      // continue through mother who is Sheikha.
      // Otherwise, prioritize father path if available; fallback to mother only if no father path.
      let chosenParentPath: string[] = [];
      if (father && mother && !isSheikhMember(father) && isSheikhMember(mother) && motherPath.length > 0) {
        chosenParentPath = motherPath;
      } else if (fatherPath.length > 0) {
        chosenParentPath = fatherPath;
      } else {
        chosenParentPath = motherPath;
      }

      return [id, ...chosenParentPath];
    };

    const idChain = getPath(targetId, new Set());
    return idChain.map((id) => memberMap[id]).reverse(); // from root ancestor to target
  }, [isSheikhMember]);

  // Lineage Chain Calculation from selected member up to root ancestor (فرد اول)
  const lineageChain = useMemo(() => {
    if (!selectedMemberId || !members[selectedMemberId]) return [];
    return getLineageChainForMember(selectedMemberId, members);
  }, [selectedMemberId, members, getLineageChainForMember]);

  const lineageMemberIds = useMemo(() => {
    return new Set(lineageChain.map((m) => m.id));
  }, [lineageChain]);

  // Helper to format localized Clan without redundant 'خاندان' prefix to allow full name visibility
  const getClanPrefix = useCallback((clan?: string, lastName?: string): string => {
    if (!clan || !clan.trim()) return '';
    const clean = clan.trim().replace(/خاندان\s*/g, '').trim();
    if (!clean) return '';
    if (lastName && clean.toLowerCase() === lastName.trim().toLowerCase()) return '';
    const localizedClan = getLocalizedText(clean, language);
    return localizedClan ? `${localizedClan} • ` : '';
  }, [language]);

  const isMemberPrivacyMasked = useCallback((m?: FamilyMember | null): boolean => {
    return isFemaleMemberLocked(m, members, isPrivacyUnlocked);
  }, [isPrivacyUnlocked, members]);

  // Formal Multilingual Lineage String Builder with explicit clan prefix, privacy masking, and maternal notation
  const formatFormalPersianLineage = useCallback((chainFromRootToTarget: FamilyMember[]): string => {
    if (chainFromRootToTarget.length === 0) return '';
    const rootSuffix = tr(' (نیاکانی / فرد اول)', ' (الجد المؤسس / الأصل)', ' (Root Ancestor)');
    const maternalSuffix = tr(' (از طرف مادر)', ' (من جهة الأم)', ' (Maternal Line)');

    if (chainFromRootToTarget.length === 1) {
      const root = chainFromRootToTarget[0];
      const masked = isMemberPrivacyMasked(root);
      const clanPrefix = masked ? '' : getClanPrefix(root.clan, root.lastName);
      const rootName = getLocalizedMemberFullName(root, language, {
        isProtectedFemale: masked,
        isMaternalOutsideMother: !isPrivacyUnlocked && isMotherWithOutsideSpouse(root, members),
      });
      const femaleTag = root.gender === 'female' ? maternalSuffix : '';
      return `${clanPrefix}${rootName}${femaleTag}${rootSuffix}`;
    }

    // Traverse from Target Person (current) back to Root Ancestor
    const reversed = [...chainFromRootToTarget].reverse();
    const segments: string[] = [];

    reversed.forEach((m, idx) => {
      const isTarget = idx === 0;
      const isRoot = idx === reversed.length - 1;
      const isFemale = m.gender === 'female';
      const masked = isMemberPrivacyMasked(m);
      const clanPrefix = masked ? '' : getClanPrefix(m.clan, m.lastName);

      const localizedParts = getLocalizedMemberFirstLast(m, language, {
        isProtectedFemale: masked,
        isMaternalOutsideMother: !isPrivacyUnlocked && isMotherWithOutsideSpouse(m, members),
      });
      const baseName = isRoot
        ? getLocalizedMemberFullName(m, language, {
            isProtectedFemale: masked,
            isMaternalOutsideMother: !isPrivacyUnlocked && isMotherWithOutsideSpouse(m, members),
          })
        : localizedParts.firstName;
      const femaleSuffix = (!isTarget && isFemale) ? maternalSuffix : '';
      const formattedName = `${clanPrefix}${baseName}${femaleSuffix}`;

      if (isTarget) {
        segments.push(formattedName);
      } else if (language === 'en') {
        segments.push(`child of ${formattedName}`);
      } else if (language === 'ar') {
        segments.push(`بن/بنت ${formattedName}`);
      } else {
        segments.push(`فرزندِ ${formattedName}`);
      }
    });

    return segments.join(' ');
  }, [language, tr, getClanPrefix, isMemberPrivacyMasked, isPrivacyUnlocked, members]);

  // Formal Multilingual Lineage String
  const lineageText = useMemo(() => {
    return formatFormalPersianLineage(lineageChain);
  }, [lineageChain, formatFormalPersianLineage]);

  // Multiline Formatted List for Full Ancestry Chain
  const lineageFormattedList = useMemo(() => {
    if (lineageChain.length === 0) return '';
    const selected = lineageChain[lineageChain.length - 1];
    const selectedMasked = isMemberPrivacyMasked(selected);
    const selectedClanPrefix = selectedMasked ? '' : getClanPrefix(selected.clan, selected.lastName);
    const selectedFullName = getLocalizedMemberFullName(selected, language, {
      isProtectedFemale: selectedMasked,
      isMaternalOutsideMother: !isPrivacyUnlocked && isMotherWithOutsideSpouse(selected, members),
    });
    const genCountStr = fmtDigits(lineageChain.length);
    const header = language === 'en'
      ? `Complete lineage of ${selectedClanPrefix}${selectedFullName} up to the root ancestor (${genCountStr} generations):`
      : language === 'ar'
      ? `شجرة النسب الكاملة لـ ${selectedClanPrefix}${selectedFullName} حتى الجيل الأول (${genCountStr} جيلًا):`
      : `شجره کامل ${selectedClanPrefix}${selectedFullName} تا نسل اول (${genCountStr} نسل):`;
    const lines = [header];
    lineageChain.forEach((m, idx) => {
      const isRoot = idx === 0;
      const isTarget = idx === lineageChain.length - 1;
      const masked = isMemberPrivacyMasked(m);
      const mClanPrefix = masked ? '' : getClanPrefix(m.clan, m.lastName);
      const fullName = getLocalizedMemberFullName(m, language, {
        isProtectedFemale: masked,
        isMaternalOutsideMother: !isPrivacyUnlocked && isMotherWithOutsideSpouse(m, members),
      });
      const femaleTag = (!isTarget && m.gender === 'female') ? tr(' (از طرف مادر)', ' (من جهة الأم)', ' (Maternal Line)') : '';
      const tag = isRoot
        ? tr(' (نیاکانی / فرد اول)', ' (الأصل / الجيل الأول)', ' (Root Ancestor)')
        : isTarget
        ? tr(' (شخص انتخاب‌شده)', ' (الشخص المحدد)', ' (Selected Member)')
        : '';
      const genNumStr = fmtDigits(idx + 1);
      lines.push(
        language === 'en'
          ? `• Gen ${genNumStr}: ${mClanPrefix}${fullName}${femaleTag}${tag}`
          : language === 'ar'
          ? `• الجيل ${genNumStr}: ${mClanPrefix}${fullName}${femaleTag}${tag}`
          : `• نسل ${genNumStr}: ${mClanPrefix}${fullName}${femaleTag}${tag}`
      );
    });
    return lines.join('\n');
  }, [lineageChain, language, tr, fmtDigits, getClanPrefix, isMemberPrivacyMasked, isPrivacyUnlocked, members]);

  const handleCopyLineage = () => {
    if (!lineageText) return;
    navigator.clipboard.writeText(lineageText).then(() => {
      setCopiedLineageText(true);
      setTimeout(() => setCopiedLineageText(false), 2000);
    });
  };

  const handleCopyLineageList = () => {
    if (!lineageFormattedList) return;
    navigator.clipboard.writeText(lineageFormattedList).then(() => {
      setCopiedLineageListText(true);
      setTimeout(() => setCopiedLineageListText(false), 2000);
    });
  };

  // Collapsed Parent IDs State & Lazy Branch Loading Mode (off by default so initial load renders the complete unbroken tree)
  const [lazyBranchLoadingEnabled, setLazyBranchLoadingEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('shajareh_lazy_branch_loading_v2') === 'true';
    } catch {
      return false;
    }
  });
  const [collapsedParentIds, setCollapsedParentIds] = useState<Set<string>>(new Set());
  const collapsedParentIdsRef = useRef<Set<string>>(collapsedParentIds);
  collapsedParentIdsRef.current = collapsedParentIds;
  const hasInitializedLazyCollapseRef = useRef<boolean>(false);

  // Smooth branch expansion highlight & staggered reveal state
  const [recentlyExpandedParentIds, setRecentlyExpandedParentIds] = useState<Set<string>>(new Set());
  const [isBranchExpandAnimating, setIsBranchExpandAnimating] = useState<boolean>(false);
  const expandedWaveDepthRef = useRef<number>(0);
  const expandWaveTimerRef = useRef<number | null>(null);

  const triggerBranchExpandWave = useCallback((parentIds: string[], anchorDepth = 0) => {
    if (expandWaveTimerRef.current !== null) {
      window.clearTimeout(expandWaveTimerRef.current);
      expandWaveTimerRef.current = null;
    }
    expandedWaveDepthRef.current = Math.max(0, anchorDepth);
    setRecentlyExpandedParentIds(new Set(parentIds.filter(Boolean)));
    setIsBranchExpandAnimating(true);
    expandWaveTimerRef.current = window.setTimeout(() => {
      setRecentlyExpandedParentIds(new Set());
      setIsBranchExpandAnimating(false);
      expandWaveTimerRef.current = null;
    }, 950);
  }, []);

  useEffect(() => {
    return () => {
      if (expandWaveTimerRef.current !== null) {
        window.clearTimeout(expandWaveTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('shajareh_lazy_branch_loading_v2', String(lazyBranchLoadingEnabled));
    } catch {
      // Ignore storage errors
    }
  }, [lazyBranchLoadingEnabled]);

  // Large-tree navigation states (Branch Focus Mode, Tribe/Clan Quick Filter, Interactive Minimap, Semantic Zoom LOD, Depth Slider, Accordion Mode, Miller Columns)
  const [focusedBranchRootId, setFocusedBranchRootId] = useState<string | null>(null);
  const [activeTribeFilter, setActiveTribeFilter] = useState<{ kind: 'lastName' | 'clan'; value: string } | null>(null);
  const [showMinimap, setShowMinimap] = useState<boolean>(false);
  const [showQuickToolbarBars, setShowQuickToolbarBars] = useState<boolean>(() => {
    try {
      return localStorage.getItem('shajareh_tree_quick_bars_v1') === 'true';
    } catch {
      return false;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem('shajareh_tree_quick_bars_v1', showQuickToolbarBars ? 'true' : 'false');
    } catch {}
  }, [showQuickToolbarBars]);
  const [showBranchExplorerModal, setShowBranchExplorerModal] = useState<boolean>(false);
  const [branchHubSearchQuery, setBranchHubSearchQuery] = useState<string>('');
  const [showMillerModal, setShowMillerModal] = useState<boolean>(false);
  const [depthLimitGen, setDepthLimitGen] = useState<number | null>(null);
  const [accordionModeEnabled, setAccordionModeEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('shajareh_accordion_mode') !== 'false';
    } catch {
      return true;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('shajareh_accordion_mode', String(accordionModeEnabled));
    } catch {
      // Ignore storage errors
    }
  }, [accordionModeEnabled]);

  useEffect(() => {
    if (!canShowMillerBrowser && showMillerModal) {
      setShowMillerModal(false);
    }
  }, [canShowMillerBrowser, showMillerModal]);

  useEffect(() => {
    if (!canShowDepthAndAccordion && depthLimitGen !== null) {
      setDepthLimitGen(null);
    }
  }, [canShowDepthAndAccordion, depthLimitGen]);

  // Visual Kinship Path Highlighting Lookups
  const isKinshipPathActive = Boolean(
    highlightedKinshipPath && highlightedKinshipPath.orderedMemberIds && highlightedKinshipPath.orderedMemberIds.length > 0
  );
  const kinshipPathMemberIdSet = useMemo(
    () => new Set(highlightedKinshipPath?.orderedMemberIds || []),
    [highlightedKinshipPath]
  );
  const kinshipPathStepIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    (highlightedKinshipPath?.orderedMemberIds || []).forEach((id, idx) => {
      if (id && !map.has(id)) map.set(id, idx + 1);
    });
    return map;
  }, [highlightedKinshipPath]);
  const kinshipPathEdgePairs = useMemo(() => {
    const set = new Set<string>();
    const ids = highlightedKinshipPath?.orderedMemberIds || [];
    for (let i = 0; i < ids.length - 1; i++) {
      const u = ids[i];
      const v = ids[i + 1];
      if (u && v) {
        set.add(`${u}::${v}`);
        set.add(`${v}::${u}`);
      }
    }
    return set;
  }, [highlightedKinshipPath]);
  const kinshipRevealAncestorSet = useMemo(() => {
    const set = new Set<string>();
    if (!highlightedKinshipPath?.orderedMemberIds?.length) return set;
    highlightedKinshipPath.orderedMemberIds.forEach((id) => {
      if (!id) return;
      set.add(id);
      if (members[id]) {
        collectRevealPathIds(members, id, { includeSpouseAncestors: true }).forEach((ancId) => set.add(ancId));
      }
    });
    return set;
  }, [highlightedKinshipPath, members]);
  const pendingFitKinshipPathRef = useRef<string | null>(null);
  const [semanticZoomEnabled, setSemanticZoomEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('shajareh_semantic_zoom') !== 'false';
    } catch {
      return true;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('shajareh_semantic_zoom', String(semanticZoomEnabled));
    } catch {
      // Ignore storage errors
    }
  }, [semanticZoomEnabled]);

  useEffect(() => {
    if (!showBranchExplorerModal) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowBranchExplorerModal(false);
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [showBranchExplorerModal]);

  // Semantic Zoom / LOD tier derived from live zoom scale
  const lodTier: 'detail' | 'compact' | 'overview' = !semanticZoomEnabled
    ? 'detail'
    : zoom < 0.28
    ? 'overview'
    : zoom < 0.52
    ? 'compact'
    : 'detail';

  // Clear branch focus automatically if target member no longer exists
  useEffect(() => {
    if (focusedBranchRootId && !members[focusedBranchRootId]) {
      setFocusedBranchRootId(null);
    }
  }, [focusedBranchRootId, members]);

  // Precompute descendant counts and direct child counts safely for all members
  const { descendantCountById, directChildCountById } = useMemo(() => {
    const childrenByParent = new Map<string, string[]>();
    Object.values(members).forEach((m) => {
      if (!m || !m.id) return;
      if (m.fatherId && members[m.fatherId]) {
        if (!childrenByParent.has(m.fatherId)) childrenByParent.set(m.fatherId, []);
        childrenByParent.get(m.fatherId)!.push(m.id);
      }
      if (m.motherId && members[m.motherId] && m.motherId !== m.fatherId) {
        if (!childrenByParent.has(m.motherId)) childrenByParent.set(m.motherId, []);
        childrenByParent.get(m.motherId)!.push(m.id);
      }
    });

    const descMap = new Map<string, number>();
    const directMap = new Map<string, number>();
    Object.keys(members).forEach((rootId) => {
      const dKids = childrenByParent.get(rootId) || [];
      directMap.set(rootId, dKids.length);
      if (dKids.length === 0) {
        descMap.set(rootId, 0);
        return;
      }
      const seen = new Set<string>([rootId]);
      const q = [...dKids];
      let guard = 0;
      while (q.length > 0 && guard < 3000) {
        guard++;
        const cur = q.shift()!;
        if (seen.has(cur)) continue;
        seen.add(cur);
        const nextKids = childrenByParent.get(cur) || [];
        for (let i = 0; i < nextKids.length; i++) {
          if (!seen.has(nextKids[i])) q.push(nextKids[i]);
        }
      }
      descMap.set(rootId, Math.max(0, seen.size - 1));
    });

    return { descendantCountById: descMap, directChildCountById: directMap };
  }, [members]);

  // Extract real surnames & clans for quick filtering (respecting gender privacy when locked)
  const surnameAndClanOptions = useMemo(() => {
    const surnameCounts = new Map<string, number>();
    const clanCounts = new Map<string, number>();
    Object.values(members).forEach((m) => {
      if (!m || !m.id) return;
      const isMasked = isFemaleMemberLocked(m, members, isPrivacyUnlocked);
      if (isMasked) return;
      const ln = (m.lastName || '').replace(/خاندان\s*/g, '').trim();
      if (ln) surnameCounts.set(ln, (surnameCounts.get(ln) || 0) + 1);
      const cl = (m.clan || '').replace(/خاندان\s*/g, '').trim();
      if (cl && cl !== ln) clanCounts.set(cl, (clanCounts.get(cl) || 0) + 1);
    });

    const options: Array<{ kind: 'lastName' | 'clan'; value: string; count: number }> = [];
    Array.from(surnameCounts.entries())
      .filter(([, count]) => count >= 2)
      .sort((a, b) => b[1] - a[1])
      .forEach(([value, count]) => options.push({ kind: 'lastName', value, count }));
    Array.from(clanCounts.entries())
      .filter(([, count]) => count >= 3)
      .sort((a, b) => b[1] - a[1])
      .forEach(([value, count]) => options.push({ kind: 'clan', value, count }));

    return options;
  }, [members, isPrivacyUnlocked, canvasGenderFilter]);

  // Identify major branch hubs (ancestors with >= 2 direct children and significant descendant subtrees)
  const majorBranchHubs = useMemo(() => {
    const totalCount = Object.keys(members).length;
    const minDesc = totalCount > 150 ? 10 : 3;
    const maxTrunkRatio = totalCount > 150 ? 0.85 : 1.1;

    return Object.values(members)
      .filter((m) => {
        if (!m || !m.id) return false;
        const isMasked = isFemaleMemberLocked(m, members, isPrivacyUnlocked);
        if (isMasked) return false;
        const dKids = directChildCountById.get(m.id) || 0;
        const desc = descendantCountById.get(m.id) || 0;
        return dKids >= 2 && desc >= minDesc && desc <= totalCount * maxTrunkRatio;
      })
      .map((m) => ({
        member: m,
        directKids: directChildCountById.get(m.id) || 0,
        descendants: descendantCountById.get(m.id) || 0,
      }))
      .sort((a, b) => b.descendants - a.descendants)
      .slice(0, 28);
  }, [members, directChildCountById, descendantCountById, isPrivacyUnlocked, canvasGenderFilter]);

  // Subset of members when Branch Focus Mode or Tribe/Surname Quick Filter is active
  const effectiveMembers = useMemo(() => {
    let workingMembers = members;

    // 1. Apply Tribe / Surname filter first if selected (keep matched + spouses + upward lineage for connected layout)
    if (activeTribeFilter) {
      const keepTribe = new Set<string>();
      const addSpousesOf = (id: string) => {
        const m = workingMembers[id];
        if (!m) return;
        const sIds = m.spouseIds && m.spouseIds.length > 0 ? m.spouseIds : (m.spouseId ? [m.spouseId] : []);
        sIds.forEach((sid) => {
          if (workingMembers[sid]) keepTribe.add(sid);
        });
      };
      const ancVisited = new Set<string>();
      const addAncestorsUp = (currId: string) => {
        if (!currId || !workingMembers[currId] || ancVisited.has(currId)) return;
        ancVisited.add(currId);
        keepTribe.add(currId);
        addSpousesOf(currId);
        const m = workingMembers[currId];
        if (m.fatherId && workingMembers[m.fatherId]) addAncestorsUp(m.fatherId);
        if (m.motherId && workingMembers[m.motherId]) addAncestorsUp(m.motherId);
      };

      Object.values(workingMembers).forEach((m) => {
        if (!m || !m.id) return;
        const isMasked = isFemaleMemberLocked(m, workingMembers, isPrivacyUnlocked);
        if (isMasked) return;
        const fieldVal = activeTribeFilter.kind === 'lastName'
          ? (m.lastName || '').replace(/خاندان\s*/g, '').trim()
          : (m.clan || '').replace(/خاندان\s*/g, '').trim();
        if (fieldVal === activeTribeFilter.value) {
          keepTribe.add(m.id);
          addSpousesOf(m.id);
          addAncestorsUp(m.id);
        }
      });

      if (keepTribe.size > 0) {
        const filteredSubset: Record<string, FamilyMember> = {};
        keepTribe.forEach((id) => {
          if (workingMembers[id]) filteredSubset[id] = workingMembers[id];
        });
        workingMembers = filteredSubset;
      }
    }

    // 2. Apply Branch Focus Mode (direct ancestors + spouses + full descendant branch)
    if (!focusedBranchRootId || !workingMembers[focusedBranchRootId]) {
      return workingMembers;
    }

    const keep = new Set<string>();

    const addSpousesOf = (id: string) => {
      const m = workingMembers[id];
      if (!m) return;
      const sIds = m.spouseIds && m.spouseIds.length > 0 ? m.spouseIds : (m.spouseId ? [m.spouseId] : []);
      sIds.forEach((sid) => {
        if (workingMembers[sid]) keep.add(sid);
      });
    };

    const ancestorVisited = new Set<string>();
    const collectAncestorsUp = (currId: string) => {
      if (!currId || !workingMembers[currId] || ancestorVisited.has(currId)) return;
      ancestorVisited.add(currId);
      keep.add(currId);
      addSpousesOf(currId);
      const m = workingMembers[currId];
      if (m.fatherId && workingMembers[m.fatherId]) collectAncestorsUp(m.fatherId);
      if (m.motherId && workingMembers[m.motherId]) collectAncestorsUp(m.motherId);
    };
    collectAncestorsUp(focusedBranchRootId);

    const queue: string[] = [focusedBranchRootId];
    const descVisited = new Set<string>();
    let safety = 0;
    while (queue.length > 0 && safety < 2000) {
      safety++;
      const currId = queue.shift()!;
      if (descVisited.has(currId) || !workingMembers[currId]) continue;
      descVisited.add(currId);
      keep.add(currId);
      addSpousesOf(currId);

      Object.values(workingMembers).forEach((cand) => {
        if (cand && (cand.fatherId === currId || cand.motherId === currId) && !descVisited.has(cand.id)) {
          queue.push(cand.id);
        }
      });
    }

    const subset: Record<string, FamilyMember> = {};
    keep.forEach((id) => {
      if (workingMembers[id]) subset[id] = workingMembers[id];
    });
    return subset;
  }, [focusedBranchRootId, activeTribeFilter, members, isPrivacyUnlocked, canvasGenderFilter]);

  // Print Preview Modal & Configuration States
  const [showPrintPreviewModal, setShowPrintPreviewModal] = useState<boolean>(false);
  const [printOrientation, setPrintOrientation] = useState<'landscape' | 'portrait'>('landscape');
  const [printPaperSize, setPrintPaperSize] = useState<'A4' | 'A5' | 'B5'>('A4');
  const [printMargins, setPrintMargins] = useState<'standard' | 'narrow' | 'none'>('narrow');
  const [printScaleFactor, setPrintScaleFactor] = useState<number>(1.0);
  const [includePrintHeader, setIncludePrintHeader] = useState<boolean>(true);
  const [isExportingImage, setIsExportingImage] = useState<boolean>(false);
  const lastHandledExternalPrintNonceRef = useRef<number>(0);

  // Selected Member for Lineage Print Output
  const [selectedPrintMemberId, setSelectedPrintMemberId] = useState<string | null>(null);
  const [printSearchQuery, setPrintSearchQuery] = useState<string>('');
  const [isPrintSearchOpen, setIsPrintSearchOpen] = useState<boolean>(false);

  // Effective target member ID for printing lineage tree
  const effectivePrintTargetId = useMemo(() => {
    if (selectedPrintMemberId && members[selectedPrintMemberId]) {
      return selectedPrintMemberId;
    }
    if (selectedMemberId && members[selectedMemberId]) {
      return selectedMemberId;
    }
    const allList = Object.values(members);
    if (allList.length === 0) return null;
    const root = allList.find((m) => !m.fatherId && !m.motherId) || allList[0];
    return root.id;
  }, [selectedPrintMemberId, selectedMemberId, members]);

  // Handler for exporting tree lineage as Image (PNG) using dom-to-image
  const handleExportImage = useCallback(async () => {
    const printElement = document.getElementById('print-only-tree-view');
    if (!printElement) return;

    const targetMember = effectivePrintTargetId ? members[effectivePrintTargetId] : null;
    const targetNameSlug = targetMember
      ? getLocalizedMemberFullName(targetMember, language, {
          isProtectedFemale: isMemberPrivacyMasked(targetMember),
          isMaternalOutsideMother: !isPrivacyUnlocked && isMotherWithOutsideSpouse(targetMember, members),
        }).replace(/\s+/g, '_')
      : '';
    const fileName = targetNameSlug
      ? (language === 'en' ? `Family_Tree_${targetNameSlug}.png` : language === 'ar' ? `شجرة_العائلة_${targetNameSlug}.png` : `شجره_نامه_${targetNameSlug}.png`)
      : (language === 'en' ? 'Family_Tree_Seddiqi.png' : language === 'ar' ? 'شجرة_عائلة_الصديقي.png' : 'شجره_نامه_خاندان.png');

    const isMobileDevice = typeof navigator !== 'undefined' && /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);

    let fileHandle: any = null;

    // 1. Try File System Access API first on Desktop (opens Save As path selection dialog)
    if (!isMobileDevice && 'showSaveFilePicker' in window && typeof (window as any).showSaveFilePicker === 'function') {
      try {
        fileHandle = await (window as any).showSaveFilePicker({
          suggestedName: fileName,
          types: [
            {
              description: tr('تصویر PNG شجره‌نامه', 'صورة PNG لشجرة العائلة', 'Family Tree PNG Image'),
              accept: { 'image/png': ['.png'] },
            },
          ],
        });
      } catch (saveErr: any) {
        if (saveErr.name === 'AbortError') {
          return; // User explicitly cancelled dialog
        }
        console.warn('showSaveFilePicker unavailable or restricted in iframe:', saveErr);
      }
    }

    setIsExportingImage(true);
    const originalClasses = printElement.className;

    // Make element temporarily visible offscreen to capture high-def canvas directly from DOM
    printElement.className = `w-[1200px] p-8 bg-white text-natural-dark ${isRtl ? 'dir-rtl' : 'dir-ltr'} font-vazirmatn flex flex-col items-center fixed top-0 left-0 opacity-100 z-[-9999] pointer-events-none`;

    try {
      await new Promise((resolve) => setTimeout(resolve, 200));

      let blob: Blob | null = null;

      // Primary strategy: dom-to-image to generate image directly from DOM (loaded on-demand)
      try {
        const domtoimageModule: any = await import('dom-to-image');
        const domtoimage: any = domtoimageModule.default || domtoimageModule;
        blob = await domtoimage.toBlob(printElement, {
          bgcolor: '#ffffff',
          width: 1200,
          style: {
            opacity: '1',
            transform: 'none',
            visibility: 'visible',
            position: 'static',
          },
        });
      } catch (domErr) {
        console.warn('dom-to-image conversion error, falling back to html2canvas:', domErr);
      }

      // Secondary fallback strategy: html2canvas (loaded on-demand)
      if (!blob) {
        const html2canvasModule: any = await import('html2canvas');
        const html2canvas: any = html2canvasModule.default || html2canvasModule;
        const canvas = await html2canvas(printElement, {
          scale: 2,
          useCORS: true,
          backgroundColor: '#ffffff',
          logging: false,
          windowWidth: 1200,
        });
        blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png', 1.0));
      }

      if (!blob) {
        throw new Error('Failed to create image blob');
      }

      // If user selected path via showSaveFilePicker
      if (fileHandle) {
        const writableStream = await fileHandle.createWritable();
        await writableStream.write(blob);
        await writableStream.close();
        showCanvasNotice(
          tr('عکس شجره‌نامه با موفقیت در آدرس انتخابی شما ذخیره شد.', 'تم حفظ صورة شجرة العائلة في المسار المحدد بنجاح.', 'Family tree image saved successfully.'),
          'success'
        );
        return;
      }

      const imageFile = new File([blob], fileName, { type: 'image/png' });
      const targetDisplayName = targetMember
        ? getLocalizedMemberFullName(targetMember, language, {
            isProtectedFemale: isMemberPrivacyMasked(targetMember),
            isMaternalOutsideMother: !isPrivacyUnlocked && isMotherWithOutsideSpouse(targetMember, members),
          })
        : tr('خاندان', 'العائلة', 'Family');

      // Try Web Share API for Mobile / iOS / Android devices
      if (isMobileDevice && typeof navigator !== 'undefined' && navigator.canShare && navigator.canShare({ files: [imageFile] })) {
        try {
          await navigator.share({
            files: [imageFile],
            title: tr('عکس شجره‌نامه خانوادگی', 'صورة شجرة العائلة', 'Family Tree Image'),
            text: tr(`عکس شجره‌نامه ${targetDisplayName}`, `صورة شجرة نسب ${targetDisplayName}`, `Lineage chart for ${targetDisplayName}`),
          });
          return;
        } catch (shareErr: any) {
          if (shareErr.name === 'AbortError') {
            return; // User cancelled share
          }
        }
      }

      // Fallback standard browser download
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.download = fileName;
      link.href = objectUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(objectUrl), 2000);

      showCanvasNotice(
        tr(`تصویر شجره‌نامه با نام "${fileName}" آماده و دانلود شد.`, `تم تجهيز وتنزيل صورة شجرة العائلة باسم "${fileName}".`, `Family tree image "${fileName}" downloaded.`),
        'success'
      );
    } catch (err) {
      console.error('Error exporting tree image:', err);
      showCanvasNotice(
        tr('خطا در تولید تصویر شجره‌نامه. مجدداً تلاش کنید.', 'حدث خطأ أثناء إنشاء صورة شجرة العائلة. يرجى المحاولة مرة أخرى.', 'Failed to generate tree image. Please try again.'),
        'error'
      );
    } finally {
      printElement.className = originalClasses;
      setIsExportingImage(false);
    }
  }, [effectivePrintTargetId, members, language, isRtl, tr, isMemberPrivacyMasked, isPrivacyUnlocked, showCanvasNotice]);

  // Handle Share Tree Link via Web Share API
  const handleShareTree = async () => {
    let shareUrl = window.location.href;
    try {
      const u = new URL(window.location.href);
      if (selectedMemberId && members[selectedMemberId]) {
        u.pathname = '/';
        u.searchParams.set('member', selectedMemberId);
        shareUrl = u.toString();
      }
    } catch {}

    const shareData = {
      title: tr('شجره‌نامه خانوادگی صدیقی', 'شجرة عائلة الصديقي', 'Seddiqi Family Tree'),
      text: tr('مشاهده و بررسی شجره‌نامه خانوادگی خاندان صدیقی', 'استعراض شجرة عائلة الصديقي في كاريان', 'Explore the Seddiqi family tree & lineage'),
      url: shareUrl,
    };

    if (typeof navigator !== 'undefined' && navigator.share && navigator.canShare && navigator.canShare(shareData)) {
      try {
        await navigator.share(shareData);
      } catch (err: any) {
        if (err.name !== 'AbortError') {
          console.error('Error sharing tree link:', err);
        }
      }
    } else {
      try {
        await navigator.clipboard.writeText(shareUrl);
        showCanvasNotice(
          tr('لینک مستقیم شجره‌نامه با موفقیت کپی شد و آماده ارسال برای اقوام است.', 'تم نسخ الرابط المباشر لشجرة العائلة بنجاح لمشاركته مع الأقارب.', 'Direct tree link copied to clipboard! Ready to share.'),
          'success'
        );
      } catch {
        showCanvasNotice(
          tr('امکان کپی خودکار نبود؛ آدرس صفحه را از نوار مرورگر کپی کنید.', 'تعذر النسخ التلقائي؛ يرجى نسخ الرابط من شريط العناوين.', 'Copy blocked by browser; please copy the URL from the address bar.'),
          'info'
        );
      }
    }
  };

  // Extract ONLY members belonging to target person's lineage tree (Ancestors + Target + Descendants + Spouses)
  const printLineageMembersMap = useMemo(() => {
    if (!effectivePrintTargetId || !members[effectivePrintTargetId]) return {};

    const visited = new Set<string>();

    // 1. Collect Ancestors: Prioritize Sheikh clan.
    // If father is not from Sheikh clan and mother is from Sheikh clan, collect mother's ancestors.
    // Otherwise, collect father's ancestors if present, fallback to mother's ancestors.
    const collectAncestors = (currId: string) => {
      if (!currId || !members[currId] || visited.has(currId)) return;
      visited.add(currId);
      const m = members[currId];
      const mSpouses = new Set<string>();
      if (m.spouseId) mSpouses.add(m.spouseId);
      if (Array.isArray(m.spouseIds)) {
        m.spouseIds.forEach((id) => { if (id) mSpouses.add(id); });
      }
      mSpouses.forEach((spId) => {
        if (members[spId]) visited.add(spId);
      });

      const father = m.fatherId ? members[m.fatherId] : undefined;
      const mother = m.motherId ? members[m.motherId] : undefined;

      if (father && mother && !isSheikhMember(father) && isSheikhMember(mother)) {
        collectAncestors(mother.id);
      } else if (father) {
        collectAncestors(father.id);
      } else if (mother) {
        collectAncestors(mother.id);
      }
    };

    collectAncestors(effectivePrintTargetId);

    // 2. Collect Descendants (children, grandchildren, and their spouses)
    const collectDescendants = (currId: string) => {
      const children = Object.values(members).filter(
        (m) => m.fatherId === currId || m.motherId === currId
      );
      for (const child of children) {
        if (!visited.has(child.id)) {
          visited.add(child.id);
          const cSpouses = new Set<string>();
          if (child.spouseId) cSpouses.add(child.spouseId);
          if (Array.isArray(child.spouseIds)) {
            child.spouseIds.forEach((id) => { if (id) cSpouses.add(id); });
          }
          cSpouses.forEach((spId) => {
            if (members[spId]) visited.add(spId);
          });
          collectDescendants(child.id);
        }
      }
    };

    collectDescendants(effectivePrintTargetId);

    const resultMap: Record<string, FamilyMember> = {};
    visited.forEach((id) => {
      if (members[id]) {
        resultMap[id] = members[id];
      }
    });

    return resultMap;
  }, [effectivePrintTargetId, members, isSheikhMember]);

  // Dedicated compact layout specifically for the extracted lineage tree
  const printTreeLayout = useMemo(() => {
    if (Object.keys(printLineageMembersMap).length === 0) {
      return { nodes: [], lines: [], bounds: { minX: 0, maxX: 200, minY: 0, maxY: 200 } };
    }
    const memberCount = Object.keys(printLineageMembersMap).length;
    // Smart dynamic level height: 125px for larger trees, 140px for medium, 155px for standard
    const dynamicLevelHeight = memberCount > 18 ? 125 : memberCount > 9 ? 140 : 155;
    return calculateFamilyTreeLayout(printLineageMembersMap, new Set(), new Set(), dynamicLevelHeight);
  }, [printLineageMembersMap]);

  // Printable area dimensions (in CSS px @96dpi) reserving space for header, lineage bar, and footer
  const printableArea = useMemo(() => {
    const isLandscape = printOrientation === 'landscape';
    const marginBonus = printMargins === 'none' ? 36 : printMargins === 'narrow' ? 16 : 0;
    const headerReserve = includePrintHeader ? 215 : 130;
    if (printPaperSize === 'A5') {
      const baseW = isLandscape ? 730 : 495;
      const baseH = isLandscape ? 490 : 730;
      return {
        width: baseW + marginBonus,
        height: Math.max(190, baseH + marginBonus - headerReserve),
      };
    }
    if (printPaperSize === 'B5') {
      const baseW = isLandscape ? 880 : 600;
      const baseH = isLandscape ? 600 : 880;
      return {
        width: baseW + marginBonus,
        height: Math.max(240, baseH + marginBonus - headerReserve),
      };
    }
    // Default A4 (210mm x 297mm)
    const baseW = isLandscape ? 1045 : 720;
    const baseH = isLandscape ? 720 : 1045;
    return {
      width: baseW + marginBonus,
      height: Math.max(300, baseH + marginBonus - headerReserve),
    };
  }, [printPaperSize, printOrientation, printMargins, includePrintHeader]);

  // Actual bounds of the tree with balanced outer margin
  const treeContentBounds = useMemo(() => {
    const minX = printTreeLayout.bounds.minX;
    const maxX = printTreeLayout.bounds.maxX;
    const minY = printTreeLayout.bounds.minY;
    const maxY = printTreeLayout.bounds.maxY;
    const width = Math.max(1, maxX - minX);
    const height = Math.max(1, maxY - minY);
    const paddedWidth = Math.max(width + 100, 500);
    const paddedHeight = Math.max(height + 100, 320);
    return { minX, maxX, minY, maxY, width, height, paddedWidth, paddedHeight };
  }, [printTreeLayout]);

  const printWidth = treeContentBounds.paddedWidth;
  const printHeight = treeContentBounds.paddedHeight;

  // Center tree nodes mathematically inside [printWidth, printHeight]
  const printOffsetX = useMemo(() => {
    return (printWidth - treeContentBounds.width) / 2 - treeContentBounds.minX;
  }, [printWidth, treeContentBounds]);

  const printOffsetY = useMemo(() => {
    return (printHeight - treeContentBounds.height) / 2 - treeContentBounds.minY;
  }, [printHeight, treeContentBounds]);

  // Smart scale calculation to fit tree cleanly on a single printable page without horizontal/vertical clipping
  const printFitScale = useMemo(() => {
    const scaleX = printableArea.width / printWidth;
    const scaleY = printableArea.height / printHeight;
    const autoFit = Math.min(1, scaleX, scaleY);
    const scaled = autoFit * (printScaleFactor || 1);
    return Math.max(0.15, Math.min(1.2, Math.round(scaled * 100) / 100));
  }, [printableArea, printWidth, printHeight, printScaleFactor]);

  // Member lineage chain array from root ancestor (Gen 1) to selected target member
  const lineageChainArray = useMemo(() => {
    if (!effectivePrintTargetId || !members[effectivePrintTargetId]) return [];
    return getLineageChainForMember(effectivePrintTargetId, members);
  }, [effectivePrintTargetId, members, getLineageChainForMember]);

  // Check if lineage involves a mother connection (از طرف مادر)
  const isPrintLineageMaternal = useMemo(() => {
    if (lineageChainArray.length <= 1) {
      return lineageChainArray.some((m) => m.gender === 'female');
    }
    return lineageChainArray.slice(0, -1).some((m) => m.gender === 'female');
  }, [lineageChainArray]);

  // Formal Lineage String for the Print Target Member (including maternal clause when a female is present)
  const printTargetLineageText = useMemo(() => {
    if (!effectivePrintTargetId || !members[effectivePrintTargetId]) return '';
    return formatFormalPersianLineage(lineageChainArray);
  }, [effectivePrintTargetId, members, lineageChainArray, formatFormalPersianLineage]);

  const getActivePrintMarginRule = useCallback((marginsVal: 'standard' | 'narrow' | 'none') => {
    if (marginsVal === 'none') return '0mm';
    if (marginsVal === 'narrow') return '5mm 5mm 6mm 5mm';
    return '10mm 10mm 12mm 10mm';
  }, []);

  // Sync print request coming from PrintSetupModal in App.tsx
  useEffect(() => {
    if (!externalPrintConfig || !externalPrintConfig.triggerNonce) return;
    if (externalPrintConfig.triggerNonce === lastHandledExternalPrintNonceRef.current) return;
    lastHandledExternalPrintNonceRef.current = externalPrintConfig.triggerNonce;

    setPrintOrientation(externalPrintConfig.orientation);
    setPrintPaperSize(externalPrintConfig.paperSize);
    setPrintMargins(externalPrintConfig.margins);
    setPrintScaleFactor(externalPrintConfig.scale || 0.85);
    setIncludePrintHeader(externalPrintConfig.includeHeader);
    if (externalPrintConfig.targetMemberId && members[externalPrintConfig.targetMemberId]) {
      setSelectedPrintMemberId(externalPrintConfig.targetMemberId);
    }
    setIsControlPanelOpen(false);

    triggerScopedPrint(
      'tree',
      {
        size: `${externalPrintConfig.paperSize} ${externalPrintConfig.orientation}`,
        margin: getActivePrintMarginRule(externalPrintConfig.margins),
      },
      240
    );
  }, [externalPrintConfig, members, getActivePrintMarginRule]);

  // Handler to trigger browser print directly with the configured settings
  const handleTriggerPrint = useCallback(() => {
    setIsControlPanelOpen(false);
    triggerScopedPrint(
      'tree',
      {
        size: `${printPaperSize} ${printOrientation}`,
        margin: getActivePrintMarginRule(printMargins),
      },
      200
    );
  }, [printPaperSize, printOrientation, printMargins, getActivePrintMarginRule]);

  // Dynamic Generation Alignment & Node Spacing States
  const defaultHorizontalSpacingProp = Math.max(
    MIN_HORIZONTAL_NODE_SPACING,
    Math.min(MAX_HORIZONTAL_NODE_SPACING, Math.round(propsNodeHorizontalSpacing ?? DEFAULT_HORIZONTAL_NODE_SPACING))
  );
  const defaultVerticalSpacingProp = Math.max(
    MIN_VERTICAL_NODE_SPACING,
    Math.min(MAX_VERTICAL_NODE_SPACING, Math.round(propsNodeVerticalSpacing ?? DEFAULT_VERTICAL_NODE_SPACING))
  );

  const [nodeHorizontalSpacing, setNodeHorizontalSpacingState] = useState<number>(() => {
    try {
      const globalBase = localStorage.getItem('shajareh_node_spacing_x_global_base');
      const saved = parseInt(localStorage.getItem('shajareh_node_spacing_x') || '', 10);
      if (globalBase === String(defaultHorizontalSpacingProp) && Number.isFinite(saved)) {
        return Math.max(MIN_HORIZONTAL_NODE_SPACING, Math.min(MAX_HORIZONTAL_NODE_SPACING, saved));
      }
      localStorage.setItem('shajareh_node_spacing_x_global_base', String(defaultHorizontalSpacingProp));
      if (globalBase !== String(defaultHorizontalSpacingProp)) {
        localStorage.removeItem('shajareh_node_spacing_x');
      }
    } catch {}
    return defaultHorizontalSpacingProp;
  });

  const [genLevelHeight, setGenLevelHeightState] = useState<number>(() => {
    try {
      const globalBase = localStorage.getItem('shajareh_node_spacing_y_global_base');
      const saved = parseInt(localStorage.getItem('shajareh_node_spacing_y') || '', 10);
      if (globalBase === String(defaultVerticalSpacingProp) && Number.isFinite(saved)) {
        return Math.max(MIN_VERTICAL_NODE_SPACING, Math.min(MAX_VERTICAL_NODE_SPACING, saved));
      }
      localStorage.setItem('shajareh_node_spacing_y_global_base', String(defaultVerticalSpacingProp));
      if (globalBase !== String(defaultVerticalSpacingProp)) {
        localStorage.removeItem('shajareh_node_spacing_y');
      }
    } catch {}
    return defaultVerticalSpacingProp;
  });

  const prevGlobalHSpacingRef = useRef<number>(defaultHorizontalSpacingProp);
  const prevGlobalVSpacingRef = useRef<number>(defaultVerticalSpacingProp);

  useEffect(() => {
    try {
      const storedBase = localStorage.getItem('shajareh_node_spacing_x_global_base');
      if (
        prevGlobalHSpacingRef.current !== defaultHorizontalSpacingProp ||
        storedBase !== String(defaultHorizontalSpacingProp) ||
        localStorage.getItem('shajareh_node_spacing_x') === null
      ) {
        prevGlobalHSpacingRef.current = defaultHorizontalSpacingProp;
        localStorage.setItem('shajareh_node_spacing_x_global_base', String(defaultHorizontalSpacingProp));
        localStorage.removeItem('shajareh_node_spacing_x');
        setNodeHorizontalSpacingState(defaultHorizontalSpacingProp);
      }
    } catch {
      setNodeHorizontalSpacingState(defaultHorizontalSpacingProp);
    }
  }, [defaultHorizontalSpacingProp]);

  useEffect(() => {
    try {
      const storedBase = localStorage.getItem('shajareh_node_spacing_y_global_base');
      if (
        prevGlobalVSpacingRef.current !== defaultVerticalSpacingProp ||
        storedBase !== String(defaultVerticalSpacingProp) ||
        localStorage.getItem('shajareh_node_spacing_y') === null
      ) {
        prevGlobalVSpacingRef.current = defaultVerticalSpacingProp;
        localStorage.setItem('shajareh_node_spacing_y_global_base', String(defaultVerticalSpacingProp));
        localStorage.removeItem('shajareh_node_spacing_y');
        setGenLevelHeightState(defaultVerticalSpacingProp);
      }
    } catch {
      setGenLevelHeightState(defaultVerticalSpacingProp);
    }
  }, [defaultVerticalSpacingProp]);

  const setNodeHorizontalSpacing = useCallback((val: number) => {
    const clamped = Math.max(
      MIN_HORIZONTAL_NODE_SPACING,
      Math.min(MAX_HORIZONTAL_NODE_SPACING, Math.round(val))
    );
    setNodeHorizontalSpacingState(clamped);
    try {
      localStorage.setItem('shajareh_node_spacing_x_global_base', String(defaultHorizontalSpacingProp));
      localStorage.setItem('shajareh_node_spacing_x', String(clamped));
    } catch {}
  }, [defaultHorizontalSpacingProp]);

  const setGenLevelHeight = useCallback((val: number) => {
    const clamped = Math.max(
      MIN_VERTICAL_NODE_SPACING,
      Math.min(MAX_VERTICAL_NODE_SPACING, Math.round(val))
    );
    setGenLevelHeightState(clamped);
    try {
      localStorage.setItem('shajareh_node_spacing_y_global_base', String(defaultVerticalSpacingProp));
      localStorage.setItem('shajareh_node_spacing_y', String(clamped));
    } catch {}
  }, [defaultVerticalSpacingProp]);

  const resetNodeSpacingToDefault = useCallback(() => {
    try {
      localStorage.removeItem('shajareh_node_spacing_x');
      localStorage.removeItem('shajareh_node_spacing_y');
      localStorage.setItem('shajareh_node_spacing_x_global_base', String(defaultHorizontalSpacingProp));
      localStorage.setItem('shajareh_node_spacing_y_global_base', String(defaultVerticalSpacingProp));
    } catch {}
    setNodeHorizontalSpacingState(defaultHorizontalSpacingProp);
    setGenLevelHeightState(defaultVerticalSpacingProp);
  }, [defaultHorizontalSpacingProp, defaultVerticalSpacingProp]);

  const [showGenGuideLines, setShowGenGuideLines] = useState<boolean>(false);

  // Mobile initial load & member search required view states
  const [isGraphReady, setIsGraphReady] = useState<boolean>(false);
  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth < 768;
  });
  const [isCompactDevice, setIsCompactDevice] = useState<boolean>(() => isTabletOrMobileDevice());

  useEffect(() => {
    const syncCompact = () => setIsCompactDevice(isTabletOrMobileDevice());
    window.addEventListener('resize', syncCompact);
    window.addEventListener('orientationchange', syncCompact);
    return () => {
      window.removeEventListener('resize', syncCompact);
      window.removeEventListener('orientationchange', syncCompact);
    };
  }, []);
  const [hasSearchedOrSelectedOnMobile, setHasSearchedOrSelectedOnMobile] = useState<boolean>(true);

  // Performance / Lite Mode state (defaults to true on mobile for fast, fluid navigation)
  const [internalLiteMode, setInternalLiteMode] = useState<boolean>(() => {
    if (propsLiteMode !== undefined) return propsLiteMode;
    if (typeof window === 'undefined') return false;
    try {
      const saved = localStorage.getItem('family-tree-lite-mode');
      if (saved !== null) return saved === 'true';
    } catch {}
    return window.innerWidth < 768;
  });

  const isLiteMode = propsLiteMode !== undefined ? propsLiteMode : internalLiteMode;

  const toggleLiteMode = useCallback(() => {
    if (propsToggleLiteMode) {
      propsToggleLiteMode();
      return;
    }
    setInternalLiteMode((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('family-tree-lite-mode', String(next));
      } catch {}
      return next;
    });
  }, [propsToggleLiteMode]);

  const isEffectiveLite = isLiteMode;

  useEffect(() => {
    if (propsLiteMode !== undefined) return;
    const handleResize = () => {
      const mobile = window.innerWidth < 768;
      setIsMobile(mobile);
      setIsCompactDevice(isTabletOrMobileDevice());
      try {
        if (localStorage.getItem('family-tree-lite-mode') === null) {
          setInternalLiteMode(mobile);
        }
      } catch {}
    };
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
    };
  }, [propsLiteMode]);

  useEffect(() => {
    if (propsLiteMode !== undefined) return;
    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'family-tree-lite-mode' && e.newValue !== null) {
        setInternalLiteMode(e.newValue === 'true');
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [propsLiteMode]);

  // Graphical settings states (synced with parent App props & fallback)
  const [internalTheme, setInternalTheme] = useState<string>(() => {
    if (propsTheme) return propsTheme;
    try {
      return localStorage.getItem('family-tree-theme-id') || 'olive';
    } catch {
      return 'olive';
    }
  });
  const theme = propsTheme !== undefined ? propsTheme : internalTheme;
  const setTheme = (val: string) => {
    setInternalTheme(val);
    if (onSelectTheme) onSelectTheme(val);
  };

  const [internalConnectorStyle, setInternalConnectorStyle] = useState<'straight' | 'bezier' | 'rounded'>(() => {
    if (propsConnectorStyle) return propsConnectorStyle;
    try {
      const saved = localStorage.getItem('shajareh_connector');
      if (saved === 'straight' || saved === 'bezier' || saved === 'rounded') return saved;
    } catch {}
    return 'bezier';
  });
  const connectorStyle = propsConnectorStyle !== undefined ? propsConnectorStyle : internalConnectorStyle;
  const setConnectorStyle = (val: 'straight' | 'bezier' | 'rounded') => {
    setInternalConnectorStyle(val);
    if (onSelectConnectorStyle) onSelectConnectorStyle(val);
  };

  const [internalShowGrid, setInternalShowGrid] = useState<boolean>(() => {
    if (propsShowGrid !== undefined) return propsShowGrid;
    try {
      return localStorage.getItem('shajareh_show_grid') !== 'false';
    } catch {
      return true;
    }
  });
  const showGrid = propsShowGrid !== undefined ? propsShowGrid : internalShowGrid;
  const setShowGrid = (val: boolean) => {
    setInternalShowGrid(val);
    if (onToggleShowGrid) onToggleShowGrid(val);
  };

  const [internalGenderBorders, setInternalGenderBorders] = useState<boolean>(() => {
    if (propsGenderBorders !== undefined) return propsGenderBorders;
    try {
      return localStorage.getItem('shajareh_gender_borders') === 'true';
    } catch {
      return false;
    }
  });
  const genderBorders = propsGenderBorders !== undefined ? propsGenderBorders : internalGenderBorders;
  const setGenderBorders = (val: boolean) => {
    setInternalGenderBorders(val);
    if (onToggleGenderBorders) onToggleGenderBorders(val);
  };

  const [internalCardScale, setInternalCardScale] = useState<'compact' | 'standard' | 'spacious'>(() => {
    if (propsCardScale) return propsCardScale;
    try {
      return (localStorage.getItem('shajareh_card_scale') as 'compact' | 'standard' | 'spacious') || 'standard';
    } catch {
      return 'standard';
    }
  });
  const cardScale = propsCardScale !== undefined ? propsCardScale : internalCardScale;
  const setCardScale = (val: 'compact' | 'standard' | 'spacious') => {
    setInternalCardScale(val);
    if (onSelectCardScale) onSelectCardScale(val);
  };

  const [internalAnimatedFlow, setInternalAnimatedFlow] = useState<boolean>(() => {
    if (propsAnimatedFlow !== undefined) return propsAnimatedFlow;
    try {
      return localStorage.getItem('shajareh_animated_flow') === 'true';
    } catch {
      return false;
    }
  });
  const animatedFlow = propsAnimatedFlow !== undefined ? propsAnimatedFlow : internalAnimatedFlow;
  const setAnimatedFlow = (val: boolean) => {
    setInternalAnimatedFlow(val);
    if (onToggleAnimatedFlow) onToggleAnimatedFlow(val);
  };

  const [internalTreeOrientation, setInternalTreeOrientation] = useState<'vertical' | 'horizontal'>(() => {
    if (propsTreeOrientation) return propsTreeOrientation;
    try {
      return (localStorage.getItem('shajareh_tree_orientation') as 'vertical' | 'horizontal') || 'vertical';
    } catch {
      return 'vertical';
    }
  });
  const treeOrientation = propsTreeOrientation !== undefined ? propsTreeOrientation : internalTreeOrientation;
  const setTreeOrientation = (val: 'vertical' | 'horizontal') => {
    setInternalTreeOrientation(val);
    if (onSelectTreeOrientation) onSelectTreeOrientation(val);
  };

  useEffect(() => {
    try {
      localStorage.setItem('shajareh_tree_orientation', treeOrientation);
    } catch {}
  }, [treeOrientation]);

  const autoTheme = useAutoTheme(language);
  const [isControlPanelOpen, setIsControlPanelOpen] = useState(false);
  const [isDockToolsMenuOpen, setIsDockToolsMenuOpen] = useState(false);
  const dockToolsMenuRef = useRef<HTMLDivElement | null>(null);
  const [controlTab, setControlTab] = useState<'gen' | 'art' | 'tools'>('gen');

  useEffect(() => {
    if (!isControlPanelOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsControlPanelOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isControlPanelOpen]);

  useEffect(() => {
    if (!isDockToolsMenuOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsDockToolsMenuOpen(false);
      }
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (dockToolsMenuRef.current && !dockToolsMenuRef.current.contains(e.target as Node)) {
        setIsDockToolsMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isDockToolsMenuOpen]);

  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    liteMode: true,
    cardFontSize: true,
    themeMode: true,
    lineage: true,
    largeTree: true,
    hiddenMembers: false,
    filterGen: false,
    highlightGen: false,
    bgPattern: true,
    colorTheme: false,
    connectorStyle: false,
    nodeSpacing: true,
    gridLines: false,
    printPreview: false,
    genHeight: false,
    guideLines: false,
    zoomControls: false,
  });

  const toggleSection = useCallback((sectionId: string) => {
    setOpenSections((prev) => ({
      ...prev,
      [sectionId]: !prev[sectionId],
    }));
  }, []);

  const HIGHLIGHT_COLOR_PRESETS = useMemo(() => [
    { id: 'amber', name: tr('طلایی/کهربایی', 'ذهبي / كهرماني', 'Amber / Gold'), color: '#F59E0B' },
    { id: 'emerald', name: tr('سبز زمردی', 'أخضر زمردي', 'Emerald Green'), color: '#10B981' },
    { id: 'purple', name: tr('بنفش شاهانه', 'بنفسجي ملكي', 'Royal Purple'), color: '#8B5CF6' },
    { id: 'rose', name: tr('سرخ یاقوتی', 'أحمر ياقوتي', 'Ruby Rose'), color: '#EC4899' },
    { id: 'sky', name: tr('آبی فیروزه‌ای', 'أزرق فيروزي', 'Sky Turquoise'), color: '#06B6D4' },
    { id: 'red', name: tr('قرمز اناری', 'أحمر رمّاني', 'Pomegranate Red'), color: '#EF4444' },
  ], [tr]);

  // Sync settings to localStorage & CSS variables
  useEffect(() => {
    const selected = COLOR_THEMES.find(t => t.id === theme) || COLOR_THEMES[0];
    try {
      localStorage.setItem('family-tree-theme-id', selected.id);
      localStorage.setItem('family-tree-theme', JSON.stringify({
        primary: selected.primary,
        hover: selected.hover,
      }));
    } catch {}
    const root = document.documentElement;
    root.style.setProperty('--primary-theme', selected.primary);
    root.style.setProperty('--primary-theme-hover', selected.hover);
    root.style.setProperty('--color-primary', selected.primary);
    root.style.setProperty('--color-primary-hover', selected.hover);
  }, [theme]);

  useEffect(() => {
    try { localStorage.setItem('shajareh_connector', connectorStyle); } catch {}
  }, [connectorStyle]);
  useEffect(() => {
    try { localStorage.setItem('shajareh_show_grid', String(showGrid)); } catch {}
  }, [showGrid]);
  useEffect(() => {
    try { localStorage.setItem('shajareh_gender_borders', String(genderBorders)); } catch {}
  }, [genderBorders]);
  useEffect(() => {
    try { localStorage.setItem('shajareh_card_scale', cardScale); } catch {}
  }, [cardScale]);
  useEffect(() => {
    try { localStorage.setItem('shajareh_animated_flow', String(animatedFlow)); } catch {}
  }, [animatedFlow]);

  const memberBaseDepthMapRef = useRef<Map<string, number>>(new Map());
  const accordionModeEnabledRef = useRef<boolean>(accordionModeEnabled);
  accordionModeEnabledRef.current = accordionModeEnabled;
  const canShowDepthAndAccordionRef = useRef<boolean>(canShowDepthAndAccordion);
  canShowDepthAndAccordionRef.current = canShowDepthAndAccordion;
  const depthLimitGenRef = useRef<number | null>(depthLimitGen);
  depthLimitGenRef.current = depthLimitGen;
  const effectiveMinDepthRef = useRef<number>(0);

  // Toggle Collapse children function (with optional Accordion Mode to keep tree width tidy)
  const toggleCollapse = useCallback((id: string) => {
    skipNextAutoCenterRef.current = true;
    const member = members[id];
    const rawSpouseIds = (member?.spouseIds && member.spouseIds.length > 0)
      ? member.spouseIds
      : (member?.spouseId ? [member.spouseId] : []);
    const spouseIds = rawSpouseIds.filter((sId) => {
      const sp = members[sId];
      if (!sp) return false;
      const isDiv = Boolean(
        member?.divorcedSpouseIds?.includes(sId) ||
        sp.divorcedSpouseIds?.includes(id)
      );
      return !isDiv;
    });

    const prevCollapsed = collapsedParentIdsRef.current;
    const willExpand = prevCollapsed.has(id) || spouseIds.some((sId) => prevCollapsed.has(sId));
    const targetDepth = memberBaseDepthMapRef.current.get(id);

    if (willExpand) {
      triggerBranchExpandWave([id, ...spouseIds], targetDepth ?? 0);
    }

    setCollapsedParentIds((prev) => {
      const next = new Set(prev);
      const isAnyCollapsed = next.has(id) || spouseIds.some((sId) => next.has(sId));
      if (isAnyCollapsed) {
        next.delete(id);
        spouseIds.forEach((sId) => next.delete(sId));

        // Accordion auto-collapse: when expanding a branch, collapse unrelated peer branches at the same generation
        if (accordionModeEnabledRef.current && canShowDepthAndAccordionRef.current) {
          const revealAncestors = new Set<string>(
            collectRevealPathIds(members, id, { includeSpouseAncestors: true })
          );
          const descendantIds = new Set<string>([id]);
          const q = [id];
          let guard = 0;
          while (q.length > 0 && guard < 1500) {
            guard++;
            const cur = q.shift()!;
            Object.values(members).forEach((cand) => {
              if (cand && (cand.fatherId === cur || cand.motherId === cur) && !descendantIds.has(cand.id)) {
                descendantIds.add(cand.id);
                q.push(cand.id);
              }
            });
          }

          nodesRef.current.forEach((n) => {
            if (!n.hasChildren || n.isSpouseNode || n.isCollapsed) return;
            const nid = n.member?.id;
            if (!nid || nid === id || spouseIds.includes(nid)) return;
            if (revealAncestors.has(nid) || descendantIds.has(nid)) return;
            const nDepth = memberBaseDepthMapRef.current.get(nid) ?? (n.depth || 0);
            if (targetDepth !== undefined && nDepth === targetDepth) {
              next.add(nid);
            }
          });
        }
      } else {
        next.add(id);
      }
      return next;
    });

    if (willExpand && depthLimitGenRef.current !== null && canShowDepthAndAccordionRef.current) {
      if (targetDepth !== undefined) {
        const neededGenCount = (targetDepth - effectiveMinDepthRef.current) + 2;
        if (neededGenCount > depthLimitGenRef.current) {
          setDepthLimitGen(neededGenCount);
        }
      }
    }
  }, [members, triggerBranchExpandWave]);

  // Expand the full ancestor path (+ spouses) so a searched/selected member in any deferred branch becomes visible
  const revealMemberBranch = useCallback((targetId?: string | null) => {
    if (!targetId || !members[targetId]) return;
    const pathIds = collectRevealPathIds(members, targetId, { includeSpouseAncestors: true });
    if (pathIds.length === 0) return;

    const prevCollapsed = collapsedParentIdsRef.current;
    const newlyOpened = pathIds.filter((pid) => prevCollapsed.has(pid));
    if (newlyOpened.length > 0) {
      let minWaveDepth = Infinity;
      newlyOpened.forEach((pid) => {
        const pd = memberBaseDepthMapRef.current.get(pid);
        if (pd !== undefined && pd < minWaveDepth) minWaveDepth = pd;
      });
      triggerBranchExpandWave(newlyOpened, minWaveDepth === Infinity ? 0 : minWaveDepth);
    }

    setCollapsedParentIds((prev) => {
      let changed = false;
      const next = new Set(prev);
      pathIds.forEach((pid) => {
        if (next.delete(pid)) changed = true;
      });
      return changed ? next : prev;
    });
  }, [members, triggerBranchExpandWave]);

  const membersCanvasRef = useRef(members);
  membersCanvasRef.current = members;
  const revealMemberBranchRef = useRef(revealMemberBranch);
  revealMemberBranchRef.current = revealMemberBranch;

  // Initialize lazy collapsed branches once members load on large trees (> 60 members)
  useEffect(() => {
    const memberCount = Object.keys(members).length;
    if (memberCount === 0 || hasInitializedLazyCollapseRef.current) return;
    hasInitializedLazyCollapseRef.current = true;

    if (!lazyBranchLoadingEnabled || memberCount <= DEFAULT_LAZY_THRESHOLD) {
      return;
    }

    const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    const urlMemberId = params?.get('member') || params?.get('id') || null;
    const initialAnchorId = (urlMemberId && members[urlMemberId])
      ? urlMemberId
      : (selectedMemberId && members[selectedMemberId])
      ? selectedMemberId
      : null;
    const defaultFocal = resolveDefaultFocalMemberId(members, focalMemberId, initialAnchorId);
    const initialCollapsed = computeLazyCollapsedParents(members, defaultFocal, initialAnchorId);
    if (initialCollapsed.size > 0) {
      setCollapsedParentIds(initialCollapsed);
    }
  }, [members, lazyBranchLoadingEnabled, focalMemberId, selectedMemberId]);

  // 1. Base layout from all effectiveMembers (independent of zoom so generation depths are stable)
  const baseLayoutResult = useMemo(() => {
    return computeAlignedTreeLayout(
      effectiveMembers,
      collapsedParentIds,
      customHiddenMemberIds,
      genLevelHeight,
      treeOrientation,
      nodeHorizontalSpacing
    );
  }, [effectiveMembers, collapsedParentIds, customHiddenMemberIds, genLevelHeight, treeOrientation, nodeHorizontalSpacing]);

  const baseLayoutNodesRef = useRef<PositionedNode[]>([]);
  baseLayoutNodesRef.current = baseLayoutResult.nodes;

  const maxDepth = useMemo(() => {
    return baseLayoutResult.nodes.length > 0 ? Math.max(...baseLayoutResult.nodes.map((n) => n.depth || 0)) : 0;
  }, [baseLayoutResult.nodes]);
  const maxGeneration = maxDepth + 1;
  const effectiveSelectedGeneration = Math.min(selectedGeneration, Math.max(1, maxGeneration));

  // Base nodes after manual hide & explicit generation filter (before zoom-based depth culling)
  const baseVisibleNodes = useMemo(() => {
    return baseLayoutResult.nodes.filter((node) => {
      if (kinshipPathMemberIdSet.has(node.id) || (node.member?.id && kinshipPathMemberIdSet.has(node.member.id))) {
        return true;
      }
      if (customHiddenMemberIds.has(node.id) || (node.member?.id && customHiddenMemberIds.has(node.member.id))) {
        return false;
      }
      const d = node.depth || 0;
      if (filterType === 'from' && d < effectiveSelectedGeneration - 1) return false;
      if (filterType === 'only' && d !== effectiveSelectedGeneration - 1) return false;
      return true;
    });
  }, [baseLayoutResult.nodes, filterType, effectiveSelectedGeneration, customHiddenMemberIds, kinshipPathMemberIdSet]);

  const memberBaseDepthMap = useMemo(() => {
    const sheikhMap = computeSheikhLineageDepthMap(members);
    const map = new Map<string, number>();
    sheikhMap.forEach((d, id) => {
      map.set(id, d);
    });
    baseLayoutResult.nodes.forEach((n) => {
      const d = n.depth || 0;
      if (n.member?.id && !map.has(n.member.id)) {
        map.set(n.member.id, d);
      }
      if (!map.has(n.id)) {
        map.set(n.id, (n.member?.id && map.get(n.member.id)) ?? d);
      }
    });
    return map;
  }, [members, baseLayoutResult.nodes]);
  memberBaseDepthMapRef.current = memberBaseDepthMap;

  // Quick-select top tabs combining distinct clans/surnames and top shallow major branch heads
  const topQuickBranchTabs = useMemo(() => {
    const totalCount = Object.keys(members).length;
    const tabs: Array<
      | { id: string; type: 'tribe'; kind: 'lastName' | 'clan'; value: string; label: string; count: number }
      | { id: string; type: 'branch'; memberId: string; label: string; count: number }
    > = [];

    surnameAndClanOptions.forEach((opt) => {
      if (opt.kind === 'lastName' && totalCount > 20 && opt.count / totalCount > 0.85) {
        return; // Skip redundant surname if almost everyone shares the exact same surname
      }
      tabs.push({
        id: `tribe_${opt.kind}_${opt.value}`,
        type: 'tribe',
        kind: opt.kind,
        value: opt.value,
        label: getLocalizedText(opt.value, language),
        count: opt.count,
      });
    });

    const sortedHubsForTabs = [...majorBranchHubs]
      .sort((a, b) => {
        const da = memberBaseDepthMap.get(a.member.id) ?? 99;
        const db = memberBaseDepthMap.get(b.member.id) ?? 99;
        if (da !== db) return da - db;
        return b.descendants - a.descendants;
      })
      .slice(0, 8);

    sortedHubsForTabs.forEach((hub) => {
      const { firstName } = getLocalizedMemberFirstLast(hub.member, language);
      const isLockedFemaleHub = isFemaleMemberLocked(hub.member, members, isPrivacyUnlocked);
      tabs.push({
        id: `branch_${hub.member.id}`,
        type: 'branch',
        memberId: hub.member.id,
        label: isLockedFemaleHub
          ? getMaskedRelativeLabel('lady', language, false)
          : firstName || getLocalizedMemberFullName(hub.member, language),
        count: hub.descendants + 1,
      });
    });

    return tabs.slice(0, 12);
  }, [members, surnameAndClanOptions, majorBranchHubs, memberBaseDepthMap, language, isPrivacyUnlocked]);

  // Generation range inside current effectiveMembers for the Generation Depth Slider
  const { effectiveMinDepth, effectiveMaxDepth, totalEffectiveGenerations } = useMemo(() => {
    let minD = Infinity;
    let maxD = -Infinity;
    Object.keys(effectiveMembers).forEach((id) => {
      const d = memberBaseDepthMap.get(id);
      if (d !== undefined) {
        if (d < minD) minD = d;
        if (d > maxD) maxD = d;
      }
    });
    if (!Number.isFinite(minD) || !Number.isFinite(maxD)) {
      return { effectiveMinDepth: 0, effectiveMaxDepth: 0, totalEffectiveGenerations: 1 };
    }
    return {
      effectiveMinDepth: minD,
      effectiveMaxDepth: maxD,
      totalEffectiveGenerations: Math.max(1, maxD - minD + 1),
    };
  }, [effectiveMembers, memberBaseDepthMap]);
  effectiveMinDepthRef.current = effectiveMinDepth;

  const sliderMaxVisibleDepth = useMemo(() => {
    if (!canShowDepthAndAccordion || depthLimitGen === null || depthLimitGen >= totalEffectiveGenerations) {
      return Infinity;
    }
    return effectiveMinDepth + Math.max(1, depthLimitGen) - 1;
  }, [canShowDepthAndAccordion, depthLimitGen, totalEffectiveGenerations, effectiveMinDepth]);

  const getZoomDepthForNode = useCallback(
    (n: PositionedNode): number => {
      if (n.member?.id) {
        const byMember = memberBaseDepthMap.get(n.member.id);
        if (byMember !== undefined) return byMember;
      }
      const byNode = memberBaseDepthMap.get(n.id);
      if (byNode !== undefined) return byNode;
      return n.depth || 0;
    },
    [memberBaseDepthMap]
  );

  // Progressive 1-Generation-Per-Step Semantic Zoom Depth Culling (along Sheikh paternal/maternal lineage)
  const { zoomMaxVisibleDepth, zoomHiddenGenCount, zoomVisibleGenLimit, stepZoomPerGen } = useMemo(() => {
    const defaultStep = 0.04;
    if (!semanticZoomEnabled || filterType === 'only' || baseVisibleNodes.length === 0) {
      return {
        zoomMaxVisibleDepth: Infinity,
        zoomHiddenGenCount: 0,
        zoomVisibleGenLimit: null as number | null,
        stepZoomPerGen: defaultStep,
      };
    }

    const depthCounts = new Map<number, number>();
    for (let i = 0; i < baseVisibleNodes.length; i++) {
      const d = getZoomDepthForNode(baseVisibleNodes[i]);
      depthCounts.set(d, (depthCounts.get(d) || 0) + 1);
    }
    const sortedDepths = Array.from(depthCounts.keys()).sort((a, b) => a - b);
    const totalTiers = sortedDepths.length;

    const firstBranchIdx = sortedDepths.findIndex((d) => (depthCounts.get(d) || 0) >= 3);
    const minKeepCount = firstBranchIdx >= 0
      ? Math.min(totalTiers, Math.max(2, firstBranchIdx + 2))
      : Math.min(totalTiers, Math.max(2, Math.ceil(totalTiers * 0.35)));

    const maxHideable = Math.max(0, totalTiers - minKeepCount);
    if (totalTiers <= 2 || maxHideable === 0) {
      return {
        zoomMaxVisibleDepth: Infinity,
        zoomHiddenGenCount: 0,
        zoomVisibleGenLimit: null as number | null,
        stepZoomPerGen: defaultStep,
      };
    }

    // Space thresholds evenly; on mobile keep all generations visible down to 0.24 so pinch-out overview doesn't abruptly drop names
    const semanticCutoffZoom = isMobile ? 0.24 : 0.52;
    const stepPerGen = Math.min(0.045, Math.max(0.015, (semanticCutoffZoom - 0.10) / maxHideable));

    if (zoom >= semanticCutoffZoom) {
      return {
        zoomMaxVisibleDepth: Infinity,
        zoomHiddenGenCount: 0,
        zoomVisibleGenLimit: null as number | null,
        stepZoomPerGen: stepPerGen,
      };
    }

    // Strict 1-generation-per-step ceiling math
    const hideCount = Math.min(
      maxHideable,
      Math.max(1, Math.ceil((semanticCutoffZoom - zoom - 1e-6) / stepPerGen))
    );

    const cutoffIdx = totalTiers - 1 - hideCount;
    const cutoffDepth = sortedDepths[Math.max(0, cutoffIdx)];
    return {
      zoomMaxVisibleDepth: cutoffDepth,
      zoomHiddenGenCount: hideCount,
      zoomVisibleGenLimit: cutoffDepth + 1,
      stepZoomPerGen: stepPerGen,
    };
  }, [semanticZoomEnabled, filterType, baseVisibleNodes, zoom, isMobile, getZoomDepthForNode]);

  // Combined depth ceiling from Semantic Zoom AND manual Generation Depth Slider
  const effectiveDepthCeiling = Math.min(zoomMaxVisibleDepth, sliderMaxVisibleDepth);
  const effectiveHiddenGenCount = effectiveDepthCeiling === Infinity
    ? 0
    : Math.max(zoomHiddenGenCount, Math.max(0, effectiveMaxDepth - effectiveDepthCeiling));

  // Precompute members that directly parent depth-hidden children and how many descendants are hidden by depth culling / slider
  const { zoomHiddenDirectParentSet, zoomHiddenDescendantCountById } = useMemo(() => {
    const parentSet = new Set<string>();
    const countMap = new Map<string, number>();
    if (effectiveHiddenGenCount === 0 || effectiveDepthCeiling === Infinity) {
      return { zoomHiddenDirectParentSet: parentSet, zoomHiddenDescendantCountById: countMap };
    }

    const childrenByParent = new Map<string, string[]>();
    Object.values(effectiveMembers).forEach((m) => {
      if (!m || !m.id) return;
      if (m.fatherId && effectiveMembers[m.fatherId]) {
        if (!childrenByParent.has(m.fatherId)) childrenByParent.set(m.fatherId, []);
        childrenByParent.get(m.fatherId)!.push(m.id);
      }
      if (m.motherId && effectiveMembers[m.motherId] && m.motherId !== m.fatherId) {
        if (!childrenByParent.has(m.motherId)) childrenByParent.set(m.motherId, []);
        childrenByParent.get(m.motherId)!.push(m.id);
      }
    });

    Object.entries(effectiveMembers).forEach(([id]) => {
      const mDepth = memberBaseDepthMap.get(id) ?? 0;
      if (mDepth > effectiveDepthCeiling) return;
      const directKids = childrenByParent.get(id) || [];
      if (directKids.length === 0) return;

      let hasDirectHidden = false;
      let hiddenDescCount = 0;
      const seen = new Set<string>([id]);
      const queue = [...directKids];
      for (let i = 0; i < directKids.length; i++) {
        if ((memberBaseDepthMap.get(directKids[i]) ?? 0) > effectiveDepthCeiling) {
          hasDirectHidden = true;
          break;
        }
      }

      let idx = 0;
      while (idx < queue.length && idx < 2000) {
        const cur = queue[idx++];
        if (seen.has(cur)) continue;
        seen.add(cur);
        if ((memberBaseDepthMap.get(cur) ?? 0) > effectiveDepthCeiling) {
          hiddenDescCount++;
        }
        const nextKids = childrenByParent.get(cur) || [];
        for (let i = 0; i < nextKids.length; i++) {
          if (!seen.has(nextKids[i])) queue.push(nextKids[i]);
        }
      }

      if (hasDirectHidden) parentSet.add(id);
      if (hiddenDescCount > 0) countMap.set(id, hiddenDescCount);
    });

    return { zoomHiddenDirectParentSet: parentSet, zoomHiddenDescendantCountById: countMap };
  }, [effectiveHiddenGenCount, effectiveDepthCeiling, effectiveMembers, memberBaseDepthMap]);

  const stepZoomPerGenRef = useRef<number>(stepZoomPerGen);
  stepZoomPerGenRef.current = stepZoomPerGen;
  const semanticZoomEnabledRef = useRef<boolean>(semanticZoomEnabled);
  semanticZoomEnabledRef.current = semanticZoomEnabled;
  const semanticCutoffZoomRef = useRef<number>(isMobile ? 0.24 : 0.52);
  semanticCutoffZoomRef.current = isMobile ? 0.24 : 0.52;
  const initialLandingTargetIdRef = useRef<string | null>(null);
  const wheelReturnLockUntilRef = useRef<number>(0);
  const isTouchPinchingRef = useRef<boolean>(false);
  const pendingReturnToLandingOnTouchEndRef = useRef<boolean>(false);

  // Handle Depth Slider change: trims/expands visible generations symmetrically
  const handleDepthSliderChange = useCallback(
    (targetGen: number) => {
      skipNextAutoCenterRef.current = true;
      const prevDepthLimit = depthLimitGenRef.current;
      if (targetGen >= totalEffectiveGenerations) {
        if (prevDepthLimit !== null || collapsedParentIdsRef.current.size > 0) {
          triggerBranchExpandWave(
            Array.from(collapsedParentIdsRef.current),
            Math.max(0, (prevDepthLimit ?? 1) + effectiveMinDepth - 1)
          );
        }
        setDepthLimitGen(null);
        setCollapsedParentIds(new Set());
        return;
      }
      const clamped = Math.max(2, Math.min(totalEffectiveGenerations, targetGen));
      const newMaxDepth = effectiveMinDepth + clamped - 1;
      const openedParents: string[] = [];
      collapsedParentIdsRef.current.forEach((pid) => {
        const pd = memberBaseDepthMapRef.current.get(pid);
        if (pd !== undefined && pd < newMaxDepth) {
          openedParents.push(pid);
        }
      });
      if ((prevDepthLimit !== null && clamped > prevDepthLimit) || openedParents.length > 0) {
        triggerBranchExpandWave(
          openedParents,
          Math.max(0, (prevDepthLimit ?? clamped) + effectiveMinDepth - 1)
        );
      }
      setDepthLimitGen(clamped);
      setCollapsedParentIds((prev) => {
        if (prev.size === 0) return prev;
        const next = new Set(prev);
        let changed = false;
        prev.forEach((pid) => {
          const pd = memberBaseDepthMapRef.current.get(pid);
          if (pd !== undefined && pd < newMaxDepth) {
            next.delete(pid);
            changed = true;
          }
        });
        return changed ? next : prev;
      });
    },
    [totalEffectiveGenerations, effectiveMinDepth, triggerBranchExpandWave]
  );

  // 2. When trailing generations are hidden by zoom or depth slider, re-run layout on the remaining generations
  // so sibling/parent cards pull closely together proportionally instead of staying stretched apart!
  const { nodes, lines, coupleRelations, bounds } = useMemo(() => {
    if (effectiveHiddenGenCount === 0 || effectiveDepthCeiling === Infinity) {
      return baseLayoutResult;
    }

    const zoomSubset: Record<string, FamilyMember> = {};
    Object.values(effectiveMembers).forEach((m) => {
      if (!m || !m.id) return;
      const d = memberBaseDepthMap.get(m.id);
      if ((d !== undefined && d <= effectiveDepthCeiling) || kinshipRevealAncestorSet.has(m.id)) {
        zoomSubset[m.id] = m;
      }
    });

    if (Object.keys(zoomSubset).length === 0) {
      return baseLayoutResult;
    }

    return computeAlignedTreeLayout(
      zoomSubset,
      collapsedParentIds,
      customHiddenMemberIds,
      genLevelHeight,
      treeOrientation,
      nodeHorizontalSpacing
    );
  }, [
    effectiveHiddenGenCount,
    effectiveDepthCeiling,
    baseLayoutResult,
    effectiveMembers,
    memberBaseDepthMap,
    collapsedParentIds,
    customHiddenMemberIds,
    genLevelHeight,
    treeOrientation,
    nodeHorizontalSpacing,
    kinshipRevealAncestorSet,
  ]);

  useEffect(() => {
    if (nodes.length > 0 && !isGraphReady) {
      setIsGraphReady(true);
    }
  }, [nodes.length, isGraphReady]);

  // Fast lookup of currently expanded/laid-out base nodes by canonical member ID
  const baseVisibleNodeByMemberId = useMemo(() => {
    const map = new Map<string, PositionedNode>();
    for (let i = 0; i < baseVisibleNodes.length; i++) {
      const n = baseVisibleNodes[i];
      if (!n.isSpouseNode && n.member?.id) {
        map.set(n.member.id, n);
      }
    }
    for (let i = 0; i < baseVisibleNodes.length; i++) {
      const n = baseVisibleNodes[i];
      if (n.member?.id && !map.has(n.member.id)) {
        map.set(n.member.id, n);
      }
    }
    return map;
  }, [baseVisibleNodes]);

  // Unified searchable node list covering BOTH expanded nodes and lazy-collapsed branch members
  const searchableNodes = useMemo(() => {
    const list: PositionedNode[] = [...baseVisibleNodes];
    const existingMemberIds = new Set<string>();
    baseVisibleNodes.forEach((n) => {
      if (n.member?.id) existingMemberIds.add(n.member.id);
    });

    Object.values(effectiveMembers).forEach((m) => {
      if (!m || !m.id || existingMemberIds.has(m.id)) return;
      if (customHiddenMemberIds.has(m.id)) return;
      const d = memberBaseDepthMap.get(m.id) ?? 0;
      if (filterType === 'from' && d < effectiveSelectedGeneration - 1) return;
      if (filterType === 'only' && d !== effectiveSelectedGeneration - 1) return;
      list.push({
        id: m.id,
        member: m,
        x: 0,
        y: 0,
        width: 180,
        height: 110,
        hasChildren: (directChildCountById.get(m.id) || 0) > 0,
        isCollapsed: true,
        depth: d,
      });
    });

    return list;
  }, [
    baseVisibleNodes,
    effectiveMembers,
    customHiddenMemberIds,
    memberBaseDepthMap,
    filterType,
    effectiveSelectedGeneration,
    directChildCountById,
  ]);

  const mobileAdvFilteredNodes = useMemo(() => {
    try {
      const qFirst = (advFirstName || '').trim().toLowerCase();
      const qFather = (advFatherName || '').trim().toLowerCase();
      const qGrandfather = (advGrandfatherName || '').trim().toLowerCase();
      const qLast = (advLastName || '').trim().toLowerCase();
      const qSimple = (searchQuery || '').trim().toLowerCase();

      if (!qFirst && !qFather && !qGrandfather && !qLast && !qSimple) {
        return [];
      }

      return searchableNodes.filter((n) => {
        const m = n?.member;
        if (!m) return false;
        if (isFemaleMemberLocked(m, members, isPrivacyUnlocked)) return false;

        const mFirst = (m.firstName || '').toLowerCase();
        const mLast = (m.lastName || '').toLowerCase();

        if (qSimple) {
          const full = `${mFirst} ${mLast}`.toLowerCase();
          const father = m.fatherId && members ? members[m.fatherId] : null;
          const fatherFirst =
            father && !isFemaleMemberLocked(father, members, isPrivacyUnlocked)
              ? (father.firstName || '').toLowerCase()
              : '';
          const fatherSon = fatherFirst ? `فرزند ${fatherFirst}` : '';
          let noteMatch = { matched: false };
          try {
            noteMatch = memberMatchesNotesOrBio(m, qSimple, language);
          } catch {
            noteMatch = { matched: false };
          }
          const localizedMatched = matchesMemberLocalizedQuery(m, qSimple, members);
          if (
            !mFirst.includes(qSimple) &&
            !mLast.includes(qSimple) &&
            !full.includes(qSimple) &&
            !fatherFirst.includes(qSimple) &&
            !fatherSon.includes(qSimple) &&
            !(m.clan && m.clan.toLowerCase().includes(qSimple)) &&
            !(m.occupation && m.occupation.toLowerCase().includes(qSimple)) &&
            !(m.birthPlace && m.birthPlace.toLowerCase().includes(qSimple)) &&
            !noteMatch.matched &&
            !localizedMatched
          ) {
            return false;
          }
        }

        if (qFirst) {
          const mFirstEn = (m.firstNameEn || '').toLowerCase();
          const mFirstAr = (m.firstNameAr || '').toLowerCase();
          if (!mFirst.includes(qFirst) && !(mFirstEn.includes(qFirst) || mFirstAr.includes(qFirst) || matchesMemberLocalizedQuery(m, qFirst, members))) {
            return false;
          }
        }

        if (qLast && !mLast.includes(qLast) && !(m.lastNameEn || '').toLowerCase().includes(qLast) && !(m.lastNameAr || '').toLowerCase().includes(qLast)) {
          return false;
        }

        const father = m.fatherId && members ? members[m.fatherId] : null;
        if (qFather) {
          const fName = (father?.firstName || '').toLowerCase();
          const fNameEn = (father?.firstNameEn || '').toLowerCase();
          if (!fName.includes(qFather) && !fNameEn.includes(qFather)) {
            return false;
          }
        }

        const grandfather = father && father.fatherId && members ? members[father.fatherId] : null;
        if (qGrandfather) {
          const gName = (grandfather?.firstName || '').toLowerCase();
          const gNameEn = (grandfather?.firstNameEn || '').toLowerCase();
          if (!gName.includes(qGrandfather) && !gNameEn.includes(qGrandfather)) {
            return false;
          }
        }

        return true;
      }).slice(0, 35);
    } catch (err) {
      console.error('mobileAdvFilteredNodes search error:', err);
      return [];
    }
  }, [advFirstName, advFatherName, advGrandfatherName, advLastName, searchQuery, searchableNodes, members, isPrivacyUnlocked, canvasGenderFilter]);

  // Find member IDs that belong to solo generations (generations with only 1 member)
  const soloGenMemberIds = useMemo(() => {
    const depthMap: Record<number, string[]> = {};
    baseLayoutResult.nodes.forEach((n) => {
      const d = n.depth || 0;
      if (!depthMap[d]) depthMap[d] = [];
      depthMap[d].push(n.id);
    });

    const soloIds = new Set<string>();
    Object.values(depthMap).forEach((ids) => {
      if (ids.length === 1) {
        soloIds.add(ids[0]);
      }
    });
    return soloIds;
  }, [baseLayoutResult.nodes]);

  const sortedSoloMemberItems = useMemo(() => {
    const items: Array<{ id: string; genNum: number; member: FamilyMember; isDefaultRange: boolean }> = [];
    soloGenMemberIds.forEach((mId) => {
      const m = members[mId];
      if (!m) return;
      const node = baseLayoutResult.nodes.find((n) => n.id === mId);
      const genNum = node ? (node.depth || 0) + 1 : 1;
      const isDefaultRange = isDefaultHideGeneration(genNum);
      items.push({ id: mId, genNum, member: m, isDefaultRange });
    });
    items.sort((a, b) => a.genNum - b.genNum);
    return items;
  }, [soloGenMemberIds, members, baseLayoutResult.nodes]);

  const allHiddenMemberItems = useMemo(() => {
    const items: Array<{ id: string; genNum: number; member: FamilyMember }> = [];
    customHiddenMemberIds.forEach((mId) => {
      const m = members[mId];
      if (!m) return;
      const node = baseLayoutResult.nodes.find((n) => n.id === mId);
      const genNum = node ? (node.depth || 0) + 1 : 1;
      items.push({ id: mId, genNum, member: m });
    });
    items.sort((a, b) => a.genNum - b.genNum);
    return items;
  }, [customHiddenMemberIds, members, baseLayoutResult.nodes]);

  const [hiddenTabMode, setHiddenTabMode] = useState<'solo' | 'all'>('solo');

  const applyDefaultSoloHideRanges = useCallback(() => {
    baseLayoutResult.nodes.forEach((node) => {
      const genNum = (node.depth || 0) + 1;
      if (soloGenMemberIds.has(node.id) && isDefaultHideGeneration(genNum)) {
        if (!customHiddenMemberIds.has(node.id)) {
          hideMember(node.id);
        }
      }
    });
  }, [baseLayoutResult.nodes, soloGenMemberIds, customHiddenMemberIds, hideMember]);

  const isAllSoloHidden = useMemo(() => {
    if (soloGenMemberIds.size === 0) return false;
    return Array.from(soloGenMemberIds).every((id) => customHiddenMemberIds.has(id));
  }, [soloGenMemberIds, customHiddenMemberIds]);

  const toggleHideAllSoloGenerations = useCallback(() => {
    if (isAllSoloHidden) {
      soloGenMemberIds.forEach((id) => {
        if (customHiddenMemberIds.has(id)) {
          unhideMember(id);
        }
      });
    } else {
      soloGenMemberIds.forEach((id) => {
        if (!customHiddenMemberIds.has(id)) {
          hideMember(id);
        }
      });
    }
  }, [isAllSoloHidden, soloGenMemberIds, customHiddenMemberIds, hideMember, unhideMember]);

  const visibleNodeIds = useMemo(() => {
    return new Set(
      nodes
        .filter((node) => {
          if (kinshipPathMemberIdSet.has(node.id) || (node.member?.id && kinshipPathMemberIdSet.has(node.member.id))) {
            return true;
          }
          const d = node.depth || 0;
          const zDepth = getZoomDepthForNode(node);
          if (semanticZoomEnabled && (node.isSpouseNode ? d > zoomMaxVisibleDepth : zDepth > zoomMaxVisibleDepth)) return false;
          if (selectedMemberId && (node.id === selectedMemberId || node.member?.id === selectedMemberId)) return true;
          if (customHiddenMemberIds.has(node.id) || (node.member?.id && customHiddenMemberIds.has(node.member.id))) return false;
          if (filterType === 'from' && d < effectiveSelectedGeneration - 1) return false;
          if (filterType === 'only' && d !== effectiveSelectedGeneration - 1) return false;
          return true;
        })
        .map((n) => n.id)
    );
  }, [nodes, filterType, effectiveSelectedGeneration, customHiddenMemberIds, selectedMemberId, semanticZoomEnabled, zoomMaxVisibleDepth, getZoomDepthForNode, kinshipPathMemberIdSet]);

  const visibleNodes = useMemo(() => {
    return nodes.filter((n) => visibleNodeIds.has(n.id));
  }, [nodes, visibleNodeIds]);

  // Nodes to display on canvas (deduplicated by exact node.id to guarantee unique keys)
  const nodesToRender = useMemo(() => {
    const seenIds = new Set<string>();
    const uniqueNodes: PositionedNode[] = [];
    for (const node of visibleNodes) {
      if (!seenIds.has(node.id)) {
        seenIds.add(node.id);
        uniqueNodes.push(node);
      }
    }
    return uniqueNodes;
  }, [visibleNodes]);

  // Set of all visible node IDs and member IDs for O(1) line visibility lookups
  const visibleMemberIdSet = useMemo(() => {
    const set = new Set<string>();
    for (let i = 0; i < visibleNodes.length; i++) {
      const n = visibleNodes[i];
      set.add(n.id);
      if (n.member?.id) set.add(n.member.id);
    }
    return set;
  }, [visibleNodes]);

  const visibleNodeById = useMemo(() => {
    const map = new Map<string, PositionedNode>();
    for (let i = 0; i < visibleNodes.length; i++) {
      map.set(visibleNodes[i].id, visibleNodes[i]);
    }
    return map;
  }, [visibleNodes]);

  // Calculate the primary focal person to focus on upon load
  const targetFocalId = useMemo(() => {
    // 1. Explicit admin configured default root / focal member takes highest priority
    if (focalMemberId && members[focalMemberId]) return focalMemberId;
    if (selectedMemberId && members[selectedMemberId]) return selectedMemberId;

    // 2. Rashid Seddiqi (son of Ibrahim, son of Abdul Khaliq, son of Abdul Rahman)
    const rashidId = findRashidSeddiqiFocalMember(members);
    if (rashidId && members[rashidId]) return rashidId;

    const explicitRoot = Object.values(members).find((m) => m.isRoot === true || m.isFocalRoot === true);
    if (explicitRoot) return explicitRoot.id;
    if (members['m_1784209111002']) return 'm_1784209111002';
    if (members['m_rashed']) return 'm_rashed';
    if (members['m_ebrahim']) return 'm_ebrahim';
    if (members['m_abdalkhaleq']) return 'm_abdalkhaleq';
    if (members['m_abdalrahman']) return 'm_abdalrahman';
    if (members['m_najmuddin']) return 'm_najmuddin';
    if (members['m_saad']) return 'm_saad';
    if (nodes.length > 0) return nodes[0].id;
    return null;
  }, [focalMemberId, selectedMemberId, members, nodes]);

  const targetFocalIdRef = useRef(targetFocalId);
  targetFocalIdRef.current = targetFocalId;

  // Quantized pan coordinates to prevent unnecessary React re-filtering on every single pixel during active drag
  const quantizeStep = isMobile ? 100 : 120;
  const qPanX = Math.round(pan.x / quantizeStep) * quantizeStep;
  const qPanY = Math.round(pan.y / quantizeStep) * quantizeStep;

  // Viewport culling buffer for ultra-smooth scrolling on mobile, desktop and Lite Mode
  const renderedNodes = useMemo(() => {
    // Desktop (rich mode) keeps up to 300 nodes mounted; Mobile / Lite mode activates culling above 110 nodes with generous buffer
    if (!isEffectiveLite && !isMobile && nodesToRender.length <= 300) return nodesToRender;
    if ((isEffectiveLite || isMobile) && nodesToRender.length <= 110) return nodesToRender;

    const width = containerRef.current?.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 800);
    const height = containerRef.current?.clientHeight || (typeof window !== 'undefined' ? window.innerHeight : 600);
    const margin = isMobile ? 850 : 900;

    const minX = (-qPanX - margin) / zoom;
    const maxX = (-qPanX + width + margin) / zoom;
    const minY = (-qPanY - margin) / zoom;
    const maxY = (-qPanY + height + margin) / zoom;

    const filtered = nodesToRender.filter((node) => {
      // Always render selected, highlighted, lineage, kinship-path or focal node
      if (kinshipPathMemberIdSet.has(node.id) || (node.member?.id && kinshipPathMemberIdSet.has(node.member.id))) return true;
      if (selectedMemberId === node.member.id) return true;
      if (searchQuery) return true;
      if (highlightedGenIndex !== null) return true;
      if (showLineagePanel && lineageMemberIds.has(node.id)) return true;
      if (targetFocalId && (node.member?.id === targetFocalId || node.id === targetFocalId)) return true;

      return (
        node.x + node.width >= minX &&
        node.x <= maxX &&
        node.y + node.height >= minY &&
        node.y <= maxY
      );
    });

    // Safety guard: If viewport filter resulted in 0 nodes while nodes exist, never show an empty blank canvas
    if (filtered.length === 0 && nodesToRender.length > 0) {
      return nodesToRender.slice(0, 60);
    }

    return filtered;
  }, [
    nodesToRender,
    isEffectiveLite,
    isMobile,
    qPanX,
    qPanY,
    zoom,
    selectedMemberId,
    targetFocalId,
    searchQuery,
    highlightedGenIndex,
    showLineagePanel,
    lineageMemberIds,
    kinshipPathMemberIdSet
  ]);

  // Precompute O(1) parent/couple -> children adjacency maps for instant edge visibility checks
  const lineLookupMaps = useMemo(() => {
    const memberKeys = Object.keys(effectiveMembers);
    const childrenByParent = new Map<string, string[]>();
    const childrenByCouple = new Map<string, string[]>();

    for (let i = 0; i < memberKeys.length; i++) {
      const m = effectiveMembers[memberKeys[i]];
      if (!m || !m.id) continue;
      if (m.fatherId) {
        let list = childrenByParent.get(m.fatherId);
        if (!list) {
          list = [];
          childrenByParent.set(m.fatherId, list);
        }
        list.push(m.id);
      }
      if (m.motherId && m.motherId !== m.fatherId) {
        let list = childrenByParent.get(m.motherId);
        if (!list) {
          list = [];
          childrenByParent.set(m.motherId, list);
        }
        list.push(m.id);
      }
      if (m.fatherId && m.motherId) {
        const pairKey = m.fatherId < m.motherId
          ? `${m.fatherId}::${m.motherId}`
          : `${m.motherId}::${m.fatherId}`;
        let cList = childrenByCouple.get(pairKey);
        if (!cList) {
          cList = [];
          childrenByCouple.set(pairKey, cList);
        }
        cList.push(m.id);
      }
    }

    return { memberKeys, childrenByParent, childrenByCouple };
  }, [effectiveMembers]);

  const isLineVisible = useCallback((line: any) => {
    const { memberKeys, childrenByParent, childrenByCouple } = lineLookupMaps;
    if (line.type === 'marriage') {
      let m1 = line.m1Id;
      let m2 = line.m2Id;
      if (!m1 || !m2) {
        const rem = line.id.replace('line_marriage_', '');
        for (let i = 0; i < memberKeys.length; i++) {
          const id1 = memberKeys[i];
          if (rem.startsWith(id1 + '_')) {
            const id2 = rem.slice(id1.length + 1);
            if (effectiveMembers[id2]) {
              m1 = id1;
              m2 = id2;
              break;
            }
          }
        }
      }
      if (!m1 || !m2) return true;
      return visibleMemberIdSet.has(m1) && visibleMemberIdSet.has(m2);
    }

    if (line.type === 'child-connect') {
      let childId = line.childId;
      if (!childId) {
        const rem = line.id.replace('line_child_connect_', '');
        for (let i = 0; i < memberKeys.length; i++) {
          if (rem.startsWith(memberKeys[i])) {
            childId = memberKeys[i];
            break;
          }
        }
      }
      if (!childId) return true;
      const child = effectiveMembers[childId];
      if (!child) return false;
      const hasVisibleChild = visibleMemberIdSet.has(childId);
      const hasVisibleParent = (child.fatherId && visibleMemberIdSet.has(child.fatherId)) ||
                               (child.motherId && visibleMemberIdSet.has(child.motherId));
      return hasVisibleChild && Boolean(hasVisibleParent);
    }

    if (line.type === 'child-drop' || line.type === 'parent-bridge') {
      const pId = line.parentId;
      if (pId) {
        if (pId.startsWith('couple_')) {
          const rem = pId.replace('couple_', '');
          let m1 = '';
          let m2 = '';
          for (let i = 0; i < memberKeys.length; i++) {
            const id1 = memberKeys[i];
            if (rem.startsWith(id1 + '_')) {
              const id2 = rem.slice(id1.length + 1);
              if (effectiveMembers[id2]) {
                m1 = id1;
                m2 = id2;
                break;
              }
            }
          }
          if (m1 && m2) {
            const pairKey = m1 < m2 ? `${m1}::${m2}` : `${m2}::${m1}`;
            const children = childrenByCouple.get(pairKey) || [];
            let hasVisibleChild = false;
            for (let i = 0; i < children.length; i++) {
              if (visibleMemberIdSet.has(children[i])) {
                hasVisibleChild = true;
                break;
              }
            }
            return (visibleMemberIdSet.has(m1) || visibleMemberIdSet.has(m2)) && hasVisibleChild;
          }
        } else {
          const canonicalPId = visibleNodeById.get(pId)?.member?.id || pId;
          const children = childrenByParent.get(canonicalPId) || [];
          let hasVisibleChild = false;
          for (let i = 0; i < children.length; i++) {
            if (visibleMemberIdSet.has(children[i])) {
              hasVisibleChild = true;
              break;
            }
          }
          return visibleMemberIdSet.has(canonicalPId) && hasVisibleChild;
        }
      }
      return true;
    }

    return true;
  }, [visibleMemberIdSet, visibleNodeById, effectiveMembers, lineLookupMaps]);

  const visibleMarriageLines = useMemo(() => {
    return lines.filter((l) => {
      if (l.type !== 'marriage') return false;
      if (!isLineVisible(l)) return false;
      const dist = Math.hypot(l.x2 - l.x1, l.y2 - l.y1);
      return dist <= 1400;
    });
  }, [lines, isLineVisible]);

  // Recursively find the nearest visible ancestor nodes for a member ID
  const getVisibleAncestors = useCallback(
    (mId: string, visited = new Set<string>()): PositionedNode[] => {
      if (!mId || visited.has(mId)) return [];
      visited.add(mId);

      // If this member is currently visible (either as primary node or spouse node), return all matches
      const matchingNodes = visibleNodes.filter(
        (n) => n.id === mId || n.member?.id === mId || n.id.endsWith(`_${mId}`)
      );
      if (matchingNodes.length > 0) return matchingNodes;

      // If this member is hidden, search higher up its father and mother
      const member = effectiveMembers[mId];
      if (!member) return [];

      const fatherAncestors = member.fatherId ? getVisibleAncestors(member.fatherId, new Set(visited)) : [];
      const motherAncestors = member.motherId ? getVisibleAncestors(member.motherId, new Set(visited)) : [];

      return [...fatherAncestors, ...motherAncestors];
    },
    [visibleNodes, effectiveMembers]
  );

  // Parents coordinates lookups for Bezier/Orthogonal curve drawing with smart ancestor bypass for hidden nodes
  const parentCoords = useMemo(() => {
    const coords: Record<string, { x: number; y: number; isBypassed: boolean; skippedGens: number }> = {};

    visibleNodes.forEach((node) => {
      // Never draw child-parent lines to secondary spouse proxy cards (prevents cross-branch tangled lines)
      if (node.isSpouseNode) return;

      const { member } = node;
      const childGen = (node.depth || 0) + 1;

      const fatherAncestors = member.fatherId ? getVisibleAncestors(member.fatherId) : [];
      const motherAncestors = member.motherId ? getVisibleAncestors(member.motherId) : [];

      const visibleNodeIdSet = new Set(visibleNodes.map((vn) => vn.id));

      // Helper to find the ancestor node closest in generation & geometry to this child
      const getClosestNode = (candidates: PositionedNode[], preferNative = false): PositionedNode | null => {
        if (candidates.length === 0) return null;
        if (candidates.length === 1) return candidates[0];
        const childDepth = node.depth ?? 0;
        return candidates.slice().sort((a, b) => {
          if (preferNative && Boolean(a.isSpouseNode) !== Boolean(b.isSpouseNode)) {
            return a.isSpouseNode ? 1 : -1;
          }
          // Prefer ancestor nodes sitting strictly above the child (ideally depth === childDepth - 1)
          const aAbove = (a.depth ?? 0) < childDepth;
          const bAbove = (b.depth ?? 0) < childDepth;
          if (aAbove !== bAbove) return aAbove ? -1 : 1;
          if (aAbove && bAbove) {
            const aDepthDiff = childDepth - (a.depth ?? 0);
            const bDepthDiff = childDepth - (b.depth ?? 0);
            if (aDepthDiff !== bDepthDiff) return aDepthDiff - bDepthDiff;
          }
          const distA = Math.hypot(
            a.x + a.width / 2 - (node.x + node.width / 2),
            a.y + a.height / 2 - (node.y + node.height / 2)
          );
          const distB = Math.hypot(
            b.x + b.width / 2 - (node.x + node.width / 2),
            b.y + b.height / 2 - (node.y + node.height / 2)
          );
          return distA - distB;
        })[0];
      };

      const isChildDetachedFromSpouse = Boolean(member.isNotFromSpouse);
      const bestFather = getClosestNode(fatherAncestors, isChildDetachedFromSpouse);
      const bestMother = getClosestNode(motherAncestors, isChildDetachedFromSpouse);

      let effectiveAncestors: PositionedNode[] = [];

      // Check if child belongs to an exact visible CoupleRelation (Independent Marriage Node)
      if (!isChildDetachedFromSpouse && member.fatherId && member.motherId && coupleRelations?.length) {
        const matchingCouple = coupleRelations.find((cr) => {
          if (!visibleNodeIdSet.has(cr.m1Id) || !visibleNodeIdSet.has(cr.m2Id)) return false;
          const n1 = visibleNodeById.get(cr.m1Id);
          const n2 = visibleNodeById.get(cr.m2Id);
          if (!n1 || !n2) return false;
          const m1 = n1.member.id;
          const m2 = n2.member.id;
          return (
            (m1 === member.fatherId && m2 === member.motherId) ||
            (m1 === member.motherId && m2 === member.fatherId)
          );
        });

        if (matchingCouple) {
          const isHorizontal = treeOrientation === 'horizontal';
          const exitX = matchingCouple.childExitX ?? matchingCouple.heartX;
          const exitY = matchingCouple.childExitY ?? (isHorizontal ? matchingCouple.heartY : matchingCouple.y2);
          coords[node.id] = { x: exitX, y: exitY, isBypassed: false, skippedGens: 1 };
          coords[member.id] = { x: exitX, y: exitY, isBypassed: false, skippedGens: 1 };
          return;
        }
      }

      if (isChildDetachedFromSpouse) {
        // Child is explicitly detached from spouse: anchor strictly to the single direct parent (preferring native node)
        if (member.motherId && bestMother) {
          effectiveAncestors = [bestMother];
        } else if (member.fatherId && bestFather) {
          effectiveAncestors = [bestFather];
        } else if (bestMother) {
          effectiveAncestors = [bestMother];
        } else if (bestFather) {
          effectiveAncestors = [bestFather];
        }
      } else if (bestFather && bestMother) {
        // If both parents are adjacent couple on canvas, anchor to their combined center
        const distBetween = Math.hypot(
          bestFather.x + bestFather.width / 2 - (bestMother.x + bestMother.width / 2),
          bestFather.y + bestFather.height / 2 - (bestMother.y + bestMother.height / 2)
        );
        if (distBetween < 450) {
          effectiveAncestors = [bestFather, bestMother];
        } else {
          // If parents are in separate distant branches, pick the parent closest to this child's branch
          const distF = Math.hypot(
            bestFather.x + bestFather.width / 2 - (node.x + node.width / 2),
            bestFather.y + bestFather.height / 2 - (node.y + node.height / 2)
          );
          const distM = Math.hypot(
            bestMother.x + bestMother.width / 2 - (node.x + node.width / 2),
            bestMother.y + bestMother.height / 2 - (node.y + node.height / 2)
          );
          effectiveAncestors = distF <= distM ? [bestFather] : [bestMother];
        }
      } else if (bestFather) {
        // Connect child to couple ONLY if motherId matches OR father has a single unambiguous spouse
        const fatherSpouseIds = (bestFather.member?.spouseIds && bestFather.member.spouseIds.length > 0)
          ? bestFather.member.spouseIds
          : (bestFather.member?.spouseId ? [bestFather.member.spouseId] : []);

        let targetSpouseId = member.motherId && fatherSpouseIds.includes(member.motherId)
          ? member.motherId
          : undefined;

        if (!targetSpouseId && !member.motherId && fatherSpouseIds.length === 1) {
          targetSpouseId = fatherSpouseIds[0];
        }

        if (targetSpouseId) {
          const spouseAncestors = getVisibleAncestors(targetSpouseId);
          const candidateSpouse = getClosestNode(spouseAncestors);
          if (candidateSpouse) {
            const distBetween = Math.hypot(
              bestFather.x + bestFather.width / 2 - (candidateSpouse.x + candidateSpouse.width / 2),
              bestFather.y + bestFather.height / 2 - (candidateSpouse.y + candidateSpouse.height / 2)
            );
            if (distBetween < 450) {
              effectiveAncestors = [bestFather, candidateSpouse];
            } else {
              effectiveAncestors = [bestFather];
            }
          } else {
            effectiveAncestors = [bestFather];
          }
        } else {
          effectiveAncestors = [bestFather];
        }
      } else if (bestMother) {
        // Connect child to couple ONLY if fatherId matches OR mother has a single unambiguous spouse
        const motherSpouseIds = (bestMother.member?.spouseIds && bestMother.member.spouseIds.length > 0)
          ? bestMother.member.spouseIds
          : (bestMother.member?.spouseId ? [bestMother.member.spouseId] : []);

        let targetSpouseId = member.fatherId && motherSpouseIds.includes(member.fatherId)
          ? member.fatherId
          : undefined;

        if (!targetSpouseId && !member.fatherId && motherSpouseIds.length === 1) {
          targetSpouseId = motherSpouseIds[0];
        }

        if (targetSpouseId) {
          const spouseAncestors = getVisibleAncestors(targetSpouseId);
          const candidateSpouse = getClosestNode(spouseAncestors);
          if (candidateSpouse) {
            const distBetween = Math.hypot(
              bestMother.x + bestMother.width / 2 - (candidateSpouse.x + candidateSpouse.width / 2),
              bestMother.y + bestMother.height / 2 - (candidateSpouse.y + candidateSpouse.height / 2)
            );
            if (distBetween < 450) {
              effectiveAncestors = [bestMother, candidateSpouse];
            } else {
              effectiveAncestors = [bestMother];
            }
          } else {
            effectiveAncestors = [bestMother];
          }
        } else {
          effectiveAncestors = [bestMother];
        }
      }

      if (effectiveAncestors.length > 0) {
        const isBypassed = effectiveAncestors.some(
          (a) =>
            a.id !== member.fatherId &&
            a.id !== member.motherId &&
            a.member?.id !== member.fatherId &&
            a.member?.id !== member.motherId &&
            a.member?.id !== bestFather?.member?.spouseId &&
            a.member?.id !== bestMother?.member?.spouseId
        );
        const minAncestorGen = Math.min(...effectiveAncestors.map((a) => (a.depth || 0) + 1));
        const skippedGens = Math.max(1, childGen - minAncestorGen - 1);

        if (treeOrientation === 'horizontal') {
          // In RTL horizontal layout, children exit from the left edge of parent cards (minX)
          const avgY = effectiveAncestors.reduce((sum, a) => sum + a.y + a.height / 2, 0) / effectiveAncestors.length;
          const minX = Math.min(...effectiveAncestors.map((a) => a.x));
          coords[node.id] = { x: minX, y: avgY, isBypassed, skippedGens };
          coords[member.id] = { x: minX, y: avgY, isBypassed, skippedGens };
        } else {
          // In vertical layout, children exit downwards from bottom of parent cards (maxY)
          const avgX = effectiveAncestors.reduce((sum, a) => sum + a.x + a.width / 2, 0) / effectiveAncestors.length;
          const maxY = Math.max(...effectiveAncestors.map((a) => a.y + a.height));
          coords[node.id] = { x: avgX, y: maxY, isBypassed, skippedGens };
          coords[member.id] = { x: avgX, y: maxY, isBypassed, skippedGens };
        }
      }
    });

    return coords;
  }, [visibleNodes, members, getVisibleAncestors, treeOrientation, coupleRelations]);

  // Center the layout on first load, reset, or layout changes
  const centerView = useCallback((duration = 300) => {
    if (!containerRef.current || nodes.length === 0) return;
    const containerWidth = containerRef.current.clientWidth;
    const containerHeight = containerRef.current.clientHeight;

    if (containerWidth === 0 || containerHeight === 0) return;

    // Calculate bounds from baseVisibleNodes (pre-zoom culling) so Fit-to-Screen stays deterministic
    const activeNodes = baseVisibleNodes.length > 0 ? baseVisibleNodes : (visibleNodes.length > 0 ? visibleNodes : nodes);
    const validNodes = activeNodes.filter(
      (n) => Number.isFinite(n.x) && Number.isFinite(n.y) && Number.isFinite(n.width) && Number.isFinite(n.height)
    );

    if (validNodes.length === 0) {
      animateCameraTo(0, 0, initialZoomLevel || 0.7, duration);
      return;
    }

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    validNodes.forEach((n) => {
      if (n.x < minX) minX = n.x;
      if (n.x + n.width > maxX) maxX = n.x + n.width;
      if (n.y < minY) minY = n.y;
      if (n.y + n.height > maxY) maxY = n.y + n.height;
    });

    if (!Number.isFinite(minX) || !Number.isFinite(maxX) || !Number.isFinite(minY) || !Number.isFinite(maxY)) {
      animateCameraTo(0, 0, initialZoomLevel || 0.7, duration);
      return;
    }

    const treeWidth = Math.max(maxX - minX, 100);
    const treeHeight = Math.max(maxY - minY, 100);

    const isMobileScreen = containerWidth < 768;
    let newZoom: number;

    if (isMobileScreen) {
      // Mobile screen fit-fit calculation (نه بزرگتر نه کوچکتر - کاملاً فیت ابعاد صفحه نمایش موبایل)
      const padX = 14;
      const padTop = 56; // accounts for top search bar
      const padBottom = 66; // accounts for floating dock
      const availW = Math.max(containerWidth - padX * 2, 60);
      const availH = Math.max(containerHeight - (padTop + padBottom), 60);

      // Fit zoom calculated from exact mobile dimensions so full tree fits cleanly
      const fitZoom = Math.min(availW / treeWidth, availH / treeHeight);
      newZoom = Math.min(Math.max(fitZoom, 0.25), 0.95);
    } else {
      const padX = 40;
      const padY = 80;
      const availW = Math.max(containerWidth - padX * 2, 100);
      const availH = Math.max(containerHeight - padY * 2, 100);
      const fitZoom = Math.min(availW / treeWidth, availH / treeHeight);
      newZoom = Math.min(Math.max(fitZoom, 0.30), 1.0);
    }

    // Calculate center pan vertically and horizontally
    const centerX = (containerWidth - treeWidth * newZoom) / 2 - minX * newZoom;
    const yOffset = isMobileScreen ? (56 - 66) / 2 : 0;
    const centerY = (containerHeight - treeHeight * newZoom) / 2 - minY * newZoom + yOffset;

    if (Number.isFinite(centerX) && Number.isFinite(centerY) && Number.isFinite(newZoom)) {
      animateCameraTo(centerX, centerY, newZoom, duration);
    }
  }, [baseVisibleNodes, visibleNodes, nodes, animateCameraTo, initialZoomLevel]);

  const centerViewRef = useRef(centerView);
  centerViewRef.current = centerView;

  // Close control drawer cleanly if native print fires
  useEffect(() => {
    const handleBeforePrint = () => {
      setIsControlPanelOpen(false);
    };

    window.addEventListener('beforeprint', handleBeforePrint);
    return () => {
      window.removeEventListener('beforeprint', handleBeforePrint);
    };
  }, []);

  const handlePrintTree = useCallback(() => {
    setIsControlPanelOpen(false);
    triggerScopedPrint(
      'tree',
      {
        size: `${printPaperSize} ${printOrientation}`,
        margin: getActivePrintMarginRule(printMargins),
      },
      180
    );
  }, [printPaperSize, printOrientation, printMargins, getActivePrintMarginRule]);

  // Keep nodes in a ref to decouple camera centering from layout recalculations
  const nodesRef = useRef(nodes);
  nodesRef.current = nodes;
  const pendingCenterMemberIdRef = useRef<string | null>(null);

  // Anchor viewport center card seamlessly when semantic zoom or depth slider compacts/expands generations,
  // and return smoothly to the initial load landing spot when zooming back in from hidden generations.
  const prevZoomDepthLimitRef = useRef<number>(Infinity);
  const prevZoomMaxVisibleDepthRef = useRef<number>(Infinity);
  const prevCompactedNodesRef = useRef<PositionedNode[]>(nodes);
  useLayoutEffect(() => {
    const prevLimit = prevZoomDepthLimitRef.current;
    const prevZoomLimit = prevZoomMaxVisibleDepthRef.current;
    const oldNodes = prevCompactedNodesRef.current;
    prevZoomDepthLimitRef.current = effectiveDepthCeiling;
    prevZoomMaxVisibleDepthRef.current = zoomMaxVisibleDepth;
    prevCompactedNodesRef.current = nodes;

    if (prevLimit === effectiveDepthCeiling && prevZoomLimit === zoomMaxVisibleDepth) return;
    const el = containerRef.current;
    if (!el || nodes.length === 0) return;

    const returningFromSemanticZoomHide = prevZoomLimit !== Infinity && zoomMaxVisibleDepth === Infinity;
    if (zoomMaxVisibleDepth !== Infinity) {
      pendingReturnToLandingOnTouchEndRef.current = false;
    }

    if (returningFromSemanticZoomHide && !pendingCenterMemberIdRef.current && !pendingFitKinshipPathRef.current) {
      if (isTouchPinchingRef.current) {
        pendingReturnToLandingOnTouchEndRef.current = true;
        return;
      }
      wheelReturnLockUntilRef.current = Date.now() + 340;
      const landingTargetId =
        (initialLandingTargetIdRef.current &&
          nodes.some((n) => n.id === initialLandingTargetIdRef.current || n.member?.id === initialLandingTargetIdRef.current)
          ? initialLandingTargetIdRef.current
          : null) ||
        (targetFocalIdRef.current &&
          nodes.some((n) => n.id === targetFocalIdRef.current || n.member?.id === targetFocalIdRef.current)
          ? targetFocalIdRef.current
          : null) ||
        nodes[0]?.id ||
        null;

      if (landingTargetId) {
        centerOnMemberRef.current(landingTargetId, 320);
      } else {
        centerViewRef.current(320);
      }
      return;
    }

    if (prevLimit === effectiveDepthCeiling || oldNodes.length === 0) return;

    const cW = el.clientWidth;
    const cH = el.clientHeight;
    const curZoom = Number.isFinite(zoomRef.current) && zoomRef.current > 0 ? zoomRef.current : 1;
    const curPanX = Number.isFinite(panRef.current.x) ? panRef.current.x : 0;
    const curPanY = Number.isFinite(panRef.current.y) ? panRef.current.y : 0;
    if (cW <= 0 || cH <= 0) return;

    const worldCX = (-curPanX + cW / 2) / curZoom;
    const worldCY = (-curPanY + cH / 2) / curZoom;

    const newById = new Map<string, PositionedNode>();
    for (let i = 0; i < nodes.length; i++) {
      newById.set(nodes[i].id, nodes[i]);
    }

    let bestOld: PositionedNode | null = null;
    let bestNew: PositionedNode | null = null;
    let bestDist = Infinity;

    for (let i = 0; i < oldNodes.length; i++) {
      const o = oldNodes[i];
      const n = newById.get(o.id);
      if (!n) continue;
      const cx = o.x + (o.width || 180) / 2;
      const cy = o.y + (o.height || 100) / 2;
      const dist = (cx - worldCX) * (cx - worldCX) + (cy - worldCY) * (cy - worldCY);
      if (dist < bestDist) {
        bestDist = dist;
        bestOld = o;
        bestNew = n;
      }
    }

    if (bestOld && bestNew) {
      const dx = (bestNew.x + (bestNew.width || 180) / 2) - (bestOld.x + (bestOld.width || 180) / 2);
      const dy = (bestNew.y + (bestNew.height || 100) / 2) - (bestOld.y + (bestOld.height || 100) / 2);
      if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
        const nextPanX = curPanX - dx * curZoom;
        const nextPanY = curPanY - dy * curZoom;
        panRef.current = { x: nextPanX, y: nextPanY };
        updateTransformStyle(nextPanX, nextPanY, curZoom);
        setPan({ x: nextPanX, y: nextPanY });
      }
    }
  }, [nodes, effectiveDepthCeiling, zoomMaxVisibleDepth, updateTransformStyle]);

  const centerOnMember = useCallback((memberId: string, duration = 300) => {
    const el = containerRef.current;
    if (!el) return;
    const currentNodes = nodesRef.current;
    if (currentNodes.length === 0 && baseLayoutNodesRef.current.length === 0) return;

    // Search both by primary node ID and internal member ID (essential for spouses with prefix 'spouse_...')
    const selectedNode = currentNodes.find((n) => n.id === memberId || n.member?.id === memberId);

    // If node is hidden due to zoom-out depth culling, zoom in first so full layout renders before centering
    if (!selectedNode) {
      const inBase = baseLayoutNodesRef.current.find((n) => n.id === memberId || n.member?.id === memberId);
      if (inBase) {
        pendingCenterMemberIdRef.current = memberId;
        const revealZoom = Math.max(initialZoomLevel || 0.72, 0.62);
        zoomRef.current = revealZoom;
        setZoom(revealZoom);
        return;
      }

      // If node is currently in a lazy-collapsed branch, reveal its entire ancestor path before centering
      const targetId = inBase?.member?.id || members[memberId]?.id || memberId;
      const revealIds = collectRevealPathIds(members, targetId, { includeSpouseAncestors: true });
      if (revealIds.length > 0) {
        pendingCenterMemberIdRef.current = targetId;
        setCollapsedParentIds((prev) => {
          let changed = false;
          const next = new Set(prev);
          revealIds.forEach((rid) => {
            if (next.delete(rid)) changed = true;
          });
          return changed ? next : prev;
        });
      }
      return;
    }

    if (!selectedNode || !Number.isFinite(selectedNode.x) || !Number.isFinite(selectedNode.y)) return;

    const containerWidth = el.clientWidth;
    const containerHeight = el.clientHeight;
    if (containerWidth > 0 && containerHeight > 0) {
      const isMobileScreen = containerWidth < 768;
      const nodeW = selectedNode.width || 180;
      const nodeH = selectedNode.height || 110;

      // On mobile screens, dynamically calculate fit-fit zoom based on screen width
      let targetZoom = Math.max(initialZoomLevel || 0.75, semanticZoomEnabled ? 0.58 : 0);
      if (isMobileScreen) {
        // Ideal card zoom fits card with pleasant 20px margin on each side of the mobile viewport
        const idealMobileZoom = (containerWidth - 40) / (nodeW * 1.4);
        targetZoom = Math.min(Math.max(idealMobileZoom, 0.65), 0.88);
      }

      // Slightly offset on mobile for top search bar and bottom toolbar
      const yOffset = isMobileScreen ? 8 : 0;
      const newPanX = containerWidth / 2 - (selectedNode.x + nodeW / 2) * targetZoom;
      const newPanY = (containerHeight / 2 - (selectedNode.y + nodeH / 2) * targetZoom) + yOffset;

      if (Number.isFinite(newPanX) && Number.isFinite(newPanY) && Number.isFinite(targetZoom)) {
        animateCameraTo(newPanX, newPanY, targetZoom, duration);
      }
    }
  }, [animateCameraTo, initialZoomLevel, members, semanticZoomEnabled]);

  const centerOnMemberRef = useRef(centerOnMember);
  centerOnMemberRef.current = centerOnMember;

  const returnToInitialLandingView = useCallback((duration = 320) => {
    const currentNodes = nodesRef.current;
    const targetId =
      (initialLandingTargetIdRef.current &&
        currentNodes.some((n) => n.id === initialLandingTargetIdRef.current || n.member?.id === initialLandingTargetIdRef.current)
        ? initialLandingTargetIdRef.current
        : null) ||
      (targetFocalIdRef.current &&
        currentNodes.some((n) => n.id === targetFocalIdRef.current || n.member?.id === targetFocalIdRef.current)
        ? targetFocalIdRef.current
        : null) ||
      (currentNodes.length > 0 ? currentNodes[0].id : null);

    if (targetId) {
      centerOnMemberRef.current(targetId, duration);
    } else {
      centerViewRef.current(duration);
    }
  }, []);

  const centerOnSelectedMember = useCallback(() => {
    const currentNodes = nodesRef.current;
    const targetId = selectedMemberId && currentNodes.some((n) => n.id === selectedMemberId)
      ? selectedMemberId
      : targetFocalIdRef.current && currentNodes.some((n) => n.id === targetFocalIdRef.current)
      ? targetFocalIdRef.current
      : currentNodes[0]?.id;

    if (targetId) {
      centerOnMember(targetId, 300);
    } else {
      centerViewRef.current(300);
    }
  }, [selectedMemberId, centerOnMember]);

  // Initial centering tracker
  const hasInitialCenteredRef = useRef(false);
  const prevSelectedMemberIdRef = useRef<string | null>(selectedMemberId);
  const selectedMemberIdCanvasRef = useRef(selectedMemberId);
  selectedMemberIdCanvasRef.current = selectedMemberId;
  const skipNextAutoCenterRef = useRef(false);

  // 1. Single Initial Mount & Dataset Transition Centering (Guarantees ALL members and names are visible)
  const lastCenteredCountRef = useRef<number>(0);
  const lastZoomDepthForCenterRef = useRef<number>(Infinity);
  useEffect(() => {
    const el = containerRef.current;
    if (!el || nodes.length === 0) return;

    if (pendingFitKinshipPathRef.current) {
      return;
    }

    if (pendingCenterMemberIdRef.current) {
      const pendingId = pendingCenterMemberIdRef.current;
      if (nodes.some((n) => n.id === pendingId || n.member?.id === pendingId)) {
        pendingCenterMemberIdRef.current = null;
        lastCenteredCountRef.current = nodes.length;
        lastZoomDepthForCenterRef.current = effectiveDepthCeiling;
        centerOnMemberRef.current(pendingId, 260);
        return;
      }
    }

    if (lastZoomDepthForCenterRef.current !== effectiveDepthCeiling) {
      lastZoomDepthForCenterRef.current = effectiveDepthCeiling;
      lastCenteredCountRef.current = nodes.length;
      return;
    }

    const width = el.clientWidth;
    const height = el.clientHeight;
    if (width > 0 && height > 0) {
      if (skipNextAutoCenterRef.current) {
        skipNextAutoCenterRef.current = false;
        lastCenteredCountRef.current = nodes.length;
        return;
      }

      const isFirstCentering = !hasInitialCenteredRef.current;
      const countChanged = Math.abs(nodes.length - lastCenteredCountRef.current) > 2;

      if (isFirstCentering || countChanged) {
        hasInitialCenteredRef.current = true;
        lastCenteredCountRef.current = nodes.length;

        const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
        const urlMemberParam = params?.get('member') || params?.get('id') || null;
        const memberParam = (selectedMemberId && members[selectedMemberId] ? selectedMemberId : null) || urlMemberParam;

        if (memberParam && nodes.some((n) => n.id === memberParam || n.member?.id === memberParam)) {
          prevSelectedMemberIdRef.current = memberParam;
          if (!initialLandingTargetIdRef.current) initialLandingTargetIdRef.current = memberParam;
          centerOnMemberRef.current(memberParam, 0);
        } else if (memberParam && members[memberParam]) {
          // Deep-linked/selected member exists in dataset but may be hidden in a collapsed branch
          prevSelectedMemberIdRef.current = memberParam;
          pendingCenterMemberIdRef.current = memberParam;
          if (!initialLandingTargetIdRef.current) initialLandingTargetIdRef.current = memberParam;
          revealMemberBranchRef.current(memberParam);
        } else {
          prevSelectedMemberIdRef.current = selectedMemberId && members[selectedMemberId] ? selectedMemberId : null;
          const targetId = targetFocalId || (nodes.length > 0 ? nodes[0].id : null);
          if (targetId) {
            if (!initialLandingTargetIdRef.current) initialLandingTargetIdRef.current = targetId;
            centerOnMemberRef.current(targetId, 0);
          } else {
            centerViewRef.current(0);
          }
        }
        setIsGraphReady(true);
      }
    }
  }, [nodes.length, selectedMemberId, targetFocalId, zoomMaxVisibleDepth, members]);

  // Re-center smoothly when Branch Focus Mode or Tribe/Clan Filter toggles (and reveal filtered paths)
  const prevFocusedBranchRootRef = useRef<string | null>(null);
  useEffect(() => {
    if (prevFocusedBranchRootRef.current !== focusedBranchRootId) {
      prevFocusedBranchRootRef.current = focusedBranchRootId;
      if (focusedBranchRootId && members[focusedBranchRootId]) {
        const revealIds = collectRevealPathIds(members, focusedBranchRootId, { includeSpouseAncestors: true });
        setCollapsedParentIds((prev) => {
          const next = new Set(prev);
          revealIds.forEach((id) => next.delete(id));
          next.delete(focusedBranchRootId);
          return next;
        });
      }
      const target = focusedBranchRootId || selectedMemberIdCanvasRef.current || targetFocalIdRef.current;
      const t = setTimeout(() => {
        if (target && nodesRef.current.some((n) => n.id === target || n.member?.id === target)) {
          centerOnMemberRef.current(target, 280);
        } else {
          centerViewRef.current(280);
        }
      }, 60);
      return () => clearTimeout(t);
    }
  }, [focusedBranchRootId, members]);

  // Visual Kinship Path Activation: clear conflicting filters, auto-reveal collapsed ancestors, and queue camera fit
  useEffect(() => {
    if (!highlightedKinshipPath || !highlightedKinshipPath.orderedMemberIds?.length) {
      pendingFitKinshipPathRef.current = null;
      return;
    }

    const pathKey = `${highlightedKinshipPath.personAId}_${highlightedKinshipPath.personBId}_${highlightedKinshipPath.branchType}_${highlightedKinshipPath.orderedMemberIds.join(',')}`;
    pendingFitKinshipPathRef.current = pathKey;
    skipNextAutoCenterRef.current = true;
    setHasSearchedOrSelectedOnMobile(true);

    // Clear filters that could hide members along the selected kinship path
    setFocusedBranchRootId(null);
    setActiveTribeFilter(null);
    setFilterType('all');
    setHighlightedGenIndex(null);

    if (kinshipRevealAncestorSet.size > 0) {
      setCollapsedParentIds((prev) => {
        let changed = false;
        const next = new Set(prev);
        kinshipRevealAncestorSet.forEach((pid) => {
          if (next.delete(pid)) changed = true;
        });
        return changed ? next : prev;
      });
    }
  }, [highlightedKinshipPath, kinshipRevealAncestorSet]);

  // Animate camera smoothly to bound the highlighted kinship path subgraph once all path nodes are laid out
  useEffect(() => {
    if (!highlightedKinshipPath || !pendingFitKinshipPathRef.current) return;
    const pathKey = `${highlightedKinshipPath.personAId}_${highlightedKinshipPath.personBId}_${highlightedKinshipPath.branchType}_${highlightedKinshipPath.orderedMemberIds.join(',')}`;
    if (pendingFitKinshipPathRef.current !== pathKey) return;

    const el = containerRef.current;
    if (!el || nodes.length === 0) return;
    const cW = el.clientWidth;
    const cH = el.clientHeight;
    if (cW <= 0 || cH <= 0) return;

    const expectedIds = highlightedKinshipPath.orderedMemberIds.filter((id) => Boolean(members[id]));
    const matchedNodes: PositionedNode[] = [];
    expectedIds.forEach((mId) => {
      const primary = nodes.find((n) => !n.isSpouseNode && (n.member?.id === mId || n.id === mId));
      const fallback = primary || nodes.find((n) => n.member?.id === mId || n.id === mId);
      if (fallback && Number.isFinite(fallback.x) && Number.isFinite(fallback.y)) {
        matchedNodes.push(fallback);
      }
    });

    if (expectedIds.length > 0 && matchedNodes.length < expectedIds.length) {
      // Wait for uncollapse layout pass to include all path members
      return;
    }
    if (matchedNodes.length === 0) return;

    pendingFitKinshipPathRef.current = null;
    lastCenteredCountRef.current = nodes.length;

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    matchedNodes.forEach((n) => {
      const w = n.width || 180;
      const h = n.height || 100;
      if (n.x < minX) minX = n.x;
      if (n.x + w > maxX) maxX = n.x + w;
      if (n.y < minY) minY = n.y;
      if (n.y + h > maxY) maxY = n.y + h;
    });

    if (!Number.isFinite(minX) || !Number.isFinite(maxX) || !Number.isFinite(minY) || !Number.isFinite(maxY)) return;

    const padX = isMobile ? 52 : 110;
    const padY = isMobile ? 96 : 130;
    const boxW = Math.max(180, maxX - minX + padX * 2);
    const boxH = Math.max(140, maxY - minY + padY * 2);
    const availW = Math.max(120, cW - (isMobile ? 24 : 48));
    const availH = Math.max(120, cH - (isMobile ? 120 : 140));

    const fitZoom = Math.max(0.24, Math.min(0.92, Math.min(availW / boxW, availH / boxH)));
    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;
    const targetPanX = cW / 2 - centerX * fitZoom;
    const targetPanY = (cH / 2 + (isMobile ? 24 : 28)) - centerY * fitZoom;

    animateCameraTo(targetPanX, targetPanY, fitZoom, 420);
  }, [highlightedKinshipPath, nodes, members, animateCameraTo, isMobile]);

  const prevTribeFilterKeyRef = useRef<string>('');
  useEffect(() => {
    const nextKey = activeTribeFilter ? `${activeTribeFilter.kind}:${activeTribeFilter.value}` : '';
    if (prevTribeFilterKeyRef.current !== nextKey) {
      prevTribeFilterKeyRef.current = nextKey;
      if (activeTribeFilter) {
        // Ensure all members belonging to the selected tribe/surname filter are un-collapsed cleanly
        const matchedIds = Object.keys(effectiveMembers);
        if (matchedIds.length > 0 && matchedIds.length <= 220) {
          setCollapsedParentIds((prev) => {
            const next = new Set(prev);
            matchedIds.forEach((id) => next.delete(id));
            return next;
          });
        }
      }
      const t = setTimeout(() => {
        if (activeTribeFilter && nodesRef.current.length > 0) {
          const firstMatch = nodesRef.current.find((n) => {
            const val = activeTribeFilter.kind === 'lastName'
              ? (n.member?.lastName || '').replace(/خاندان\s*/g, '').trim()
              : (n.member?.clan || '').replace(/خاندان\s*/g, '').trim();
            return val === activeTribeFilter.value;
          });
          if (firstMatch) {
            centerOnMemberRef.current(firstMatch.id, 280);
            return;
          }
        }
        const target = selectedMemberIdCanvasRef.current || targetFocalIdRef.current;
        if (target && nodesRef.current.some((n) => n.id === target || n.member?.id === target)) {
          centerOnMemberRef.current(target, 280);
        } else {
          centerViewRef.current(280);
        }
      }, 70);
      return () => clearTimeout(t);
    }
  }, [activeTribeFilter, effectiveMembers]);

  // Progressive Collapse / Step-by-Step Expansion & Lazy Branch Reset helpers
  const collectDirectAncestorsBfs = useCallback((startId?: string | null) => {
    return new Set<string>(collectRevealPathIds(members, startId, { includeSpouseAncestors: false }));
  }, [members]);

  const collapseDeepBranches = useCallback(() => {
    const focalId = selectedMemberId || targetFocalIdRef.current;
    const nextCollapsed = computeLazyCollapsedParents(
      effectiveMembers,
      focalId,
      selectedMemberId,
      { minTreeSize: 25 }
    );
    setCollapsedParentIds(nextCollapsed);
  }, [effectiveMembers, selectedMemberId]);

  const toggleLazyBranchLoading = useCallback(() => {
    setLazyBranchLoadingEnabled((prev) => {
      const next = !prev;
      if (next) {
        const focalId = selectedMemberId || targetFocalIdRef.current;
        setCollapsedParentIds(computeLazyCollapsedParents(effectiveMembers, focalId, selectedMemberId));
      } else {
        setCollapsedParentIds(new Set());
      }
      return next;
    });
  }, [effectiveMembers, selectedMemberId]);

  const stepExpandOneLevel = useCallback(() => {
    const collapsedVisibleNodes = nodesRef.current.filter((n) => !n.isSpouseNode && n.hasChildren && n.isCollapsed);
    if (collapsedVisibleNodes.length === 0) return;

    // Prefer opening the shallowest collapsed generation tier across the current view
    let minDepth = Infinity;
    collapsedVisibleNodes.forEach((n) => {
      const d = n.depth ?? 0;
      if (d < minDepth) minDepth = d;
    });

    const openedIds: string[] = [];
    collapsedVisibleNodes.forEach((n) => {
      if ((n.depth ?? 0) === minDepth) {
        openedIds.push(n.member.id);
        const sIds = n.member.spouseIds && n.member.spouseIds.length > 0
          ? n.member.spouseIds
          : (n.member.spouseId ? [n.member.spouseId] : []);
        sIds.forEach((sid) => openedIds.push(sid));
      }
    });
    if (openedIds.length > 0) {
      triggerBranchExpandWave(openedIds, minDepth);
    }

    skipNextAutoCenterRef.current = true;
    setCollapsedParentIds((prev) => {
      const next = new Set(prev);
      openedIds.forEach((pid) => next.delete(pid));
      return next;
    });
  }, [triggerBranchExpandWave]);

  const stepCollapseOneLevel = useCallback(() => {
    const focalId = selectedMemberId || targetFocalIdRef.current;
    const ancestorIdsToKeepOpen = collectDirectAncestorsBfs(focalId);

    const expandedVisibleParents = nodesRef.current.filter(
      (n) => !n.isSpouseNode && n.hasChildren && !n.isCollapsed && !ancestorIdsToKeepOpen.has(n.member.id)
    );
    if (expandedVisibleParents.length === 0) return;

    let maxDepth = -Infinity;
    expandedVisibleParents.forEach((n) => {
      const d = n.depth ?? 0;
      if (d > maxDepth) maxDepth = d;
    });

    skipNextAutoCenterRef.current = true;
    setCollapsedParentIds((prev) => {
      const next = new Set(prev);
      expandedVisibleParents.forEach((n) => {
        if ((n.depth ?? 0) === maxDepth) {
          next.add(n.member.id);
        }
      });
      return next;
    });
  }, [selectedMemberId, collectDirectAncestorsBfs]);

  // 2. Controlled member selection animation (reveals lazy-collapsed branches if needed)
  useEffect(() => {
    if (!hasInitialCenteredRef.current) return;
    if (selectedMemberId && selectedMemberId !== prevSelectedMemberIdRef.current) {
      prevSelectedMemberIdRef.current = selectedMemberId;
      if (nodesRef.current.some((n) => n.id === selectedMemberId || n.member?.id === selectedMemberId)) {
        centerOnMemberRef.current(selectedMemberId, 300);
      } else if (members[selectedMemberId]) {
        pendingCenterMemberIdRef.current = selectedMemberId;
        revealMemberBranch(selectedMemberId);
      }
    } else if (!selectedMemberId) {
      prevSelectedMemberIdRef.current = null;
    }
  }, [selectedMemberId, members, revealMemberBranch]);

  // 3. Container Resize observer (Tracks canvas readiness without triggering re-centering loops)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          if (!hasInitialCenteredRef.current && nodesRef.current.length > 0) {
            hasInitialCenteredRef.current = true;
            const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
            const urlMemberParam = params?.get('member') || params?.get('id') || null;
            const selId = selectedMemberIdCanvasRef.current;
            const memberParam = (selId && membersCanvasRef.current[selId] ? selId : null) || urlMemberParam;
            if (memberParam && nodesRef.current.some((n) => n.id === memberParam || n.member?.id === memberParam)) {
              prevSelectedMemberIdRef.current = memberParam;
              if (!initialLandingTargetIdRef.current) initialLandingTargetIdRef.current = memberParam;
              centerOnMemberRef.current(memberParam, 0);
            } else if (memberParam && membersCanvasRef.current[memberParam]) {
              prevSelectedMemberIdRef.current = memberParam;
              pendingCenterMemberIdRef.current = memberParam;
              if (!initialLandingTargetIdRef.current) initialLandingTargetIdRef.current = memberParam;
              revealMemberBranchRef.current(memberParam);
            } else {
              const targetId = targetFocalIdRef.current || (nodesRef.current.length > 0 ? nodesRef.current[0].id : null);
              if (targetId) {
                if (!initialLandingTargetIdRef.current) initialLandingTargetIdRef.current = targetId;
                centerOnMemberRef.current(targetId, 0);
              } else {
                centerViewRef.current(0);
              }
            }
            setIsGraphReady(true);
          }
        }
      }
    });

    observer.observe(el);
    return () => {
      observer.disconnect();
    };
  }, []);

  // Auto-fit to screen when mobile device rotates between portrait & landscape
  useEffect(() => {
    const handleScreenRotate = () => {
      setTimeout(() => {
        if (window.innerWidth < 768 && nodesRef.current.length > 0) {
          centerViewRef.current(250);
        }
      }, 150);
    };

    window.addEventListener('orientationchange', handleScreenRotate);
    return () => window.removeEventListener('orientationchange', handleScreenRotate);
  }, []);


  const isDraggingRef = useRef(false);
  const panRef = useRef(pan);
  const zoomRef = useRef(zoom);
  if (!isDraggingRef.current && inertiaAnimRef.current === null && cameraAnimRef.current === null) {
    panRef.current = pan;
    zoomRef.current = zoom;
  }
  const dragDistanceRef = useRef<number>(0);
  const touchStartOriginRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const touchStartCardMemberIdRef = useRef<string | null>(null);
  const touchSessionActiveRef = useRef<boolean>(false);
  const touchPanActivatedRef = useRef<boolean>(false);
  const lastTouchPosScreenRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lastTapPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lastTouchSelectTimeRef = useRef<number>(0);

  const handleTappedCardMemberRef = useRef<(memberId: string) => void>(() => {});
  handleTappedCardMemberRef.current = (memberId: string) => {
    const m = members[memberId];
    const isProtected = Boolean(
      m && isFemaleMemberLocked(m, members, isPrivacyUnlocked)
    );
    if (isProtected) {
      setPendingGenderFilter('all');
      setPrivacyPasscode('');
      setPasscodeError('');
      setIsPrivacyPasscodeModalOpen(true);
      return;
    }
    onSelectMember(memberId);
  };

  // Native Non-Passive Touch Event Handlers for Buttery Smooth Touch Dragging, Pinching & Double-Tap (iOS Safari & Standalone PWA + Android safe)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const isTouchExcludedTarget = (target: HTMLElement | null): boolean => {
      if (!target || !el.contains(target)) return true;
      const fixedAncestor = target.closest('.fixed');
      if (fixedAncestor && !fixedAncestor.contains(el)) return true;
      return Boolean(
        target.closest('button') ||
        target.closest('input') ||
        target.closest('textarea') ||
        target.closest('select') ||
        target.closest('label') ||
        target.closest('a') ||
        target.closest('summary') ||
        target.closest('[role="button"]') ||
        target.closest('[role="menuitem"]') ||
        target.closest('[contenteditable="true"]') ||
        target.closest('[role="dialog"]') ||
        target.closest('[data-scrollable]') ||
        target.closest('[data-no-canvas-touch]') ||
        target.closest('#branch-explorer-modal-overlay') ||
        target.closest('#unified-tree-control-container') ||
        target.closest('#floating-mobile-zoom-dock') ||
        target.closest('#dock-desktop-more-tools-menu') ||
        target.closest('#canvas-minimap-panel') ||
        target.closest('#mobile-initial-search-modal') ||
        target.closest('#lineage-path-panel') ||
        target.closest('#control-panel-modal-overlay') ||
        target.closest('#print-preview-modal-backdrop') ||
        target.closest('#wednesday-gathering-modal-overlay') ||
        target.closest('#quran-gathering-modal') ||
        target.closest('#karian-cemetery-modal-overlay') ||
        target.closest('#shafii-inheritance-modal-overlay') ||
        target.closest('#member-detail-sidebar') ||
        target.closest('#member-detail-backdrop')
      );
    };

    const onNativeTouchStart = (e: TouchEvent) => {
      const rawTarget = e.target as Node | null;
      const target = rawTarget instanceof HTMLElement
        ? rawTarget
        : rawTarget instanceof Element
          ? (rawTarget as unknown as HTMLElement)
          : rawTarget?.parentElement || null;
      if (isTouchExcludedTarget(target)) {
        touchSessionActiveRef.current = false;
        touchStartCardMemberIdRef.current = null;
        return;
      }

      touchSessionActiveRef.current = true;
      touchPanActivatedRef.current = false;

      // Track if touch started on a member card
      const cardEl = target?.closest('.traditional-card') as HTMLElement | null;
      if (cardEl) {
        const directMemberId = cardEl.getAttribute('data-member-id');
        const idAttr = cardEl.getAttribute('id');
        touchStartCardMemberIdRef.current = directMemberId || (idAttr ? idAttr.replace('member-card-', '') : null);
      } else {
        touchStartCardMemberIdRef.current = null;
      }

      stopInertia();
      stopCameraAnimation();
      if (touchRafRef.current !== null) {
        cancelAnimationFrame(touchRafRef.current);
        touchRafRef.current = null;
      }
      pendingTouchRef.current = null;
      dragDistanceRef.current = 0;

      if (e.touches.length === 1) {
        const now = Date.now();
        const touch = e.touches[0];

        // Double-tap zoom ONLY on empty canvas background (never hijack rapid card taps) and within 48px radius
        const tapGapDist = Math.hypot(touch.clientX - lastTapPosRef.current.x, touch.clientY - lastTapPosRef.current.y);
        if (!cardEl && now - lastTapTime.current < 280 && tapGapDist < 48) {
          if (e.cancelable) e.preventDefault();
          touchSessionActiveRef.current = false;
          touchStartCardMemberIdRef.current = null;
          isDraggingRef.current = false;
          setIsDragging(false);
          const rect = el.getBoundingClientRect();
          const tapX = touch.clientX - rect.left;
          const tapY = touch.clientY - rect.top;

          const currentZoom = Number.isFinite(zoomRef.current) && zoomRef.current > 0 ? zoomRef.current : 1;
          const curPanX = Number.isFinite(panRef.current.x) ? panRef.current.x : 0;
          const curPanY = Number.isFinite(panRef.current.y) ? panRef.current.y : 0;
          const nextZoom = currentZoom < 1.1 ? 1.4 : 0.82;

          const beforeX = (tapX - curPanX) / currentZoom;
          const beforeY = (tapY - curPanY) / currentZoom;

          const nextPanX = tapX - beforeX * nextZoom;
          const nextPanY = tapY - beforeY * nextZoom;

          animateCameraTo(nextPanX, nextPanY, nextZoom, 250);
          lastTapTime.current = 0;
          return;
        }
        lastTapTime.current = cardEl ? 0 : now;
        lastTapPosRef.current = { x: touch.clientX, y: touch.clientY };

        // Do NOT set isDragging(true) on touchstart — wait for real movement (> 8px) so iOS WebKit taps never jitter or break hit-testing
        isDraggingRef.current = false;
        const curPanX = Number.isFinite(panRef.current.x) ? panRef.current.x : 0;
        const curPanY = Number.isFinite(panRef.current.y) ? panRef.current.y : 0;
        const curZoom = Number.isFinite(zoomRef.current) && zoomRef.current > 0 ? zoomRef.current : 1;
        lastGestureSyncRef.current = { x: curPanX, y: curPanY, zoom: curZoom, time: now };
        dragStart.current = {
          x: touch.clientX - curPanX,
          y: touch.clientY - curPanY,
        };
        lastTouchPosScreenRef.current = { x: touch.clientX, y: touch.clientY };
        touchStartOriginRef.current = { x: touch.clientX, y: touch.clientY };
        lastTouchPos.current = { x: touch.clientX, y: touch.clientY, time: now };
        velocity.current = { x: 0, y: 0 };
        pinchStartDist.current = null;
        pinchStartCenter.current = null;
      } else if (e.touches.length === 2) {
        if (e.cancelable) e.preventDefault();
        touchStartCardMemberIdRef.current = null;
        touchPanActivatedRef.current = true;
        setIsDragging(true);
        isDraggingRef.current = true;

        const t1 = e.touches[0];
        const t2 = e.touches[1];
        const dist = Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
        pinchStartDist.current = dist >= 10 ? dist : null;
        const curZoom = Number.isFinite(zoomRef.current) && zoomRef.current > 0 ? zoomRef.current : 1;
        const curPanX = Number.isFinite(panRef.current.x) ? panRef.current.x : 0;
        const curPanY = Number.isFinite(panRef.current.y) ? panRef.current.y : 0;
        pinchStartZoom.current = curZoom;

        const rect = el.getBoundingClientRect();
        pinchRectRef.current = { left: rect.left, top: rect.top };
        const centerX = (t1.clientX + t2.clientX) / 2 - rect.left;
        const centerY = (t1.clientY + t2.clientY) / 2 - rect.top;
        pinchStartCenter.current = { x: centerX, y: centerY };
        pinchStartPan.current = { x: curPanX, y: curPanY };
        lastGestureSyncRef.current = { x: curPanX, y: curPanY, zoom: curZoom, time: Date.now() };
      }
    };

    const onNativeTouchMove = (e: TouchEvent) => {
      if (!touchSessionActiveRef.current) return;
      const target = e.target as HTMLElement | null;
      if (isTouchExcludedTarget(target) && !touchPanActivatedRef.current) {
        return;
      }

      // 1. Single-touch panning (starts cleanly only after exceeding 8px tap tolerance)
      if (e.touches.length === 1) {
        const touch = e.touches[0];
        const now = Date.now();

        const moveDx = touch.clientX - lastTouchPos.current.x;
        const moveDy = touch.clientY - lastTouchPos.current.y;
        const netDisplacement = Math.hypot(
          touch.clientX - touchStartOriginRef.current.x,
          touch.clientY - touchStartOriginRef.current.y
        );
        dragDistanceRef.current = Math.max(dragDistanceRef.current, netDisplacement);

        if (!touchPanActivatedRef.current) {
          if (netDisplacement <= 10) {
            lastTouchPos.current = { x: touch.clientX, y: touch.clientY, time: now };
            return;
          }
          // Anchor smoothly at threshold crossing so canvas doesn't jump
          touchPanActivatedRef.current = true;
          touchStartCardMemberIdRef.current = null;
          isDraggingRef.current = true;
          setIsDragging(true);
          const curPanX = Number.isFinite(panRef.current.x) ? panRef.current.x : 0;
          const curPanY = Number.isFinite(panRef.current.y) ? panRef.current.y : 0;
          dragStart.current = {
            x: touch.clientX - curPanX,
            y: touch.clientY - curPanY,
          };
          lastTouchPos.current = { x: touch.clientX, y: touch.clientY, time: now };
          velocity.current = { x: 0, y: 0 };
          if (e.cancelable) e.preventDefault();
          return;
        }

        if (e.cancelable) e.preventDefault();
        const dt = Math.max(now - lastTouchPos.current.time, 1);

        const newPanX = touch.clientX - dragStart.current.x;
        const newPanY = touch.clientY - dragStart.current.y;

        if (!Number.isFinite(newPanX) || !Number.isFinite(newPanY)) return;

        const vx = Math.min(Math.max((moveDx / dt) * 16, -40), 40);
        const vy = Math.min(Math.max((moveDy / dt) * 16, -40), 40);

        velocity.current = { x: vx, y: vy };
        lastTouchPos.current = { x: touch.clientX, y: touch.clientY, time: now };

        panRef.current = { x: newPanX, y: newPanY };
        const safeZoom = Number.isFinite(zoomRef.current) && zoomRef.current > 0 ? zoomRef.current : 1;
        updateTransformStyle(newPanX, newPanY, safeZoom);

        // Throttled viewport culling sync during long drags so entering cards mount without disappearing
        const lastSync = lastGestureSyncRef.current;
        if (
          now - lastSync.time >= 140 &&
          Math.hypot(newPanX - lastSync.x, newPanY - lastSync.y) >= 160
        ) {
          lastGestureSyncRef.current = { x: newPanX, y: newPanY, zoom: safeZoom, time: now };
          setPan({ x: newPanX, y: newPanY });
        }
      } else if (e.touches.length === 2) {
        if (e.cancelable) e.preventDefault();
        isTouchPinchingRef.current = true;
        touchStartCardMemberIdRef.current = null;
        touchPanActivatedRef.current = true;
        if (!isDraggingRef.current) {
          isDraggingRef.current = true;
          setIsDragging(true);
        }
        const t1 = e.touches[0];
        const t2 = e.touches[1];
        const currentDist = Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);

        // Dynamic pinch initialization if fingers touched asynchronously or started too close
        if (pinchStartDist.current === null || pinchStartDist.current < 10 || !pinchStartCenter.current) {
          if (currentDist < 10) return;
          const rect = el.getBoundingClientRect();
          pinchRectRef.current = { left: rect.left, top: rect.top };
          pinchStartDist.current = currentDist;
          pinchStartZoom.current = Number.isFinite(zoomRef.current) && zoomRef.current > 0 ? zoomRef.current : 1;
          pinchStartCenter.current = {
            x: (t1.clientX + t2.clientX) / 2 - rect.left,
            y: (t1.clientY + t2.clientY) / 2 - rect.top,
          };
          pinchStartPan.current = {
            x: Number.isFinite(panRef.current.x) ? panRef.current.x : 0,
            y: Number.isFinite(panRef.current.y) ? panRef.current.y : 0,
          };
          return;
        }

        const rectLeft = pinchRectRef.current?.left ?? 0;
        const rectTop = pinchRectRef.current?.top ?? 0;
        const currentCenterX = (t1.clientX + t2.clientX) / 2 - rectLeft;
        const currentCenterY = (t1.clientY + t2.clientY) / 2 - rectTop;

        const scale = currentDist / pinchStartDist.current;
        let newZoom = pinchStartZoom.current * scale;
        newZoom = Math.min(Math.max(newZoom, 0.12), 3.5);

        const beforeZoomX =
          (pinchStartCenter.current.x - pinchStartPan.current.x) / pinchStartZoom.current;
        const beforeZoomY =
          (pinchStartCenter.current.y - pinchStartPan.current.y) / pinchStartZoom.current;

        const nextPanX = currentCenterX - beforeZoomX * newZoom;
        const nextPanY = currentCenterY - beforeZoomY * newZoom;

        if (!Number.isFinite(nextPanX) || !Number.isFinite(nextPanY) || !Number.isFinite(newZoom)) return;

        zoomRef.current = newZoom;
        panRef.current = { x: nextPanX, y: nextPanY };
        updateTransformStyle(nextPanX, nextPanY, newZoom);

        // Throttled viewport culling sync during 2-finger pinch/drag so cards & names never vanish while panning or zooming out
        const now = Date.now();
        const lastSync = lastGestureSyncRef.current;
        if (
          now - lastSync.time >= 130 &&
          (Math.hypot(nextPanX - lastSync.x, nextPanY - lastSync.y) >= 140 ||
            Math.abs(newZoom - lastSync.zoom) >= 0.12)
        ) {
          lastGestureSyncRef.current = { x: nextPanX, y: nextPanY, zoom: newZoom, time: now };
          setPan({ x: nextPanX, y: nextPanY });
          setZoom(newZoom);
        }
      }
    };

    const onNativeTouchEnd = (e: TouchEvent) => {
      if (!touchSessionActiveRef.current) return;

      if (touchRafRef.current !== null) {
        cancelAnimationFrame(touchRafRef.current);
        touchRafRef.current = null;
      }
      pendingTouchRef.current = null;

      if (e.touches.length === 0) {
        touchSessionActiveRef.current = false;
        isTouchPinchingRef.current = false;
        pinchStartDist.current = null;
        pinchStartCenter.current = null;
        pinchRectRef.current = null;

        const tappedMemberId = touchStartCardMemberIdRef.current;
        touchStartCardMemberIdRef.current = null;
        const totalDistance = dragDistanceRef.current;
        const didPan = touchPanActivatedRef.current || isDraggingRef.current;
        touchPanActivatedRef.current = false;
        isDraggingRef.current = false;
        setIsDragging(false);

        const finalPanX = Number.isFinite(panRef.current.x) ? panRef.current.x : 0;
        const finalPanY = Number.isFinite(panRef.current.y) ? panRef.current.y : 0;
        const finalZoom = Number.isFinite(zoomRef.current) && zoomRef.current > 0 ? zoomRef.current : 1;

        panRef.current = { x: finalPanX, y: finalPanY };
        zoomRef.current = finalZoom;
        if (didPan) {
          setPan({ x: finalPanX, y: finalPanY });
          setZoom(finalZoom);
          updateTransformStyle(finalPanX, finalPanY, finalZoom);
        }

        if (pendingReturnToLandingOnTouchEndRef.current) {
          pendingReturnToLandingOnTouchEndRef.current = false;
          dragDistanceRef.current = 0;
          returnToInitialLandingView(300);
          return;
        }

        // Clean card tap on iPhone & Android: open detail drawer and suppress delayed synthetic click (prevents ghost-closing modal backdrop!)
        const rawEndTarget = e.target as Node | null;
        const endTarget = rawEndTarget instanceof HTMLElement
          ? rawEndTarget
          : rawEndTarget?.parentElement || null;
        if (
          e.type === 'touchend' &&
          !didPan &&
          tappedMemberId &&
          totalDistance < 14 &&
          !endTarget?.closest('button')
        ) {
          if (e.cancelable) e.preventDefault();
          lastTouchSelectTimeRef.current = Date.now();
          dragDistanceRef.current = 0;
          handleTappedCardMemberRef.current(tappedMemberId);
          return;
        }

        dragDistanceRef.current = 0;
        if (didPan) {
          const vx = velocity.current.x;
          const vy = velocity.current.y;
          if (Number.isFinite(vx) && Number.isFinite(vy) && (Math.abs(vx) > 0.8 || Math.abs(vy) > 0.8)) {
            startInertia(vx, vy);
          }
        }
      } else if (e.touches.length === 1) {
        // Smoothly continue 1-finger drag without jumping when releasing second pinch finger
        isTouchPinchingRef.current = false;
        pinchStartDist.current = null;
        pinchStartCenter.current = null;
        const touch = e.touches[0];
        touchPanActivatedRef.current = true;
        setIsDragging(true);
        isDraggingRef.current = true;
        const curPanX = Number.isFinite(panRef.current.x) ? panRef.current.x : 0;
        const curPanY = Number.isFinite(panRef.current.y) ? panRef.current.y : 0;
        dragStart.current = {
          x: touch.clientX - curPanX,
          y: touch.clientY - curPanY,
        };
        lastTouchPos.current = { x: touch.clientX, y: touch.clientY, time: Date.now() };
        velocity.current = { x: 0, y: 0 };
      }
    };

    const onWindowTouchEnd = (e: TouchEvent) => {
      if (!touchSessionActiveRef.current) return;
      if (e.target instanceof Node && el.contains(e.target)) return;
      onNativeTouchEnd(e);
    };

    el.addEventListener('touchstart', onNativeTouchStart, { passive: false });
    el.addEventListener('touchmove', onNativeTouchMove, { passive: false });
    el.addEventListener('touchend', onNativeTouchEnd, { passive: false });
    el.addEventListener('touchcancel', onNativeTouchEnd, { passive: true });
    window.addEventListener('touchend', onWindowTouchEnd, { passive: true });
    window.addEventListener('touchcancel', onWindowTouchEnd, { passive: true });

    return () => {
      if (touchRafRef.current !== null) {
        cancelAnimationFrame(touchRafRef.current);
        touchRafRef.current = null;
      }
      el.removeEventListener('touchstart', onNativeTouchStart);
      el.removeEventListener('touchmove', onNativeTouchMove);
      el.removeEventListener('touchend', onNativeTouchEnd);
      el.removeEventListener('touchcancel', onNativeTouchEnd);
      window.removeEventListener('touchend', onWindowTouchEnd);
      window.removeEventListener('touchcancel', onWindowTouchEnd);
    };
  }, [stopInertia, stopCameraAnimation, startInertia, updateTransformStyle]);

  // Mouse Drag Handlers with Window-level Tracking & Inertia
  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (
      target.closest('button') ||
      target.closest('input') ||
      target.closest('a') ||
      target.closest('select') ||
      target.closest('[role="dialog"]') ||
      target.closest('#branch-explorer-modal-overlay') ||
      target.closest('#unified-tree-control-container') ||
      target.closest('#dock-desktop-more-tools-menu') ||
      target.closest('#canvas-minimap-panel')
    ) {
      return;
    }

    stopInertia();
    stopCameraAnimation();
    dragDistanceRef.current = 0;
    setIsDragging(true);
    isDraggingRef.current = true;

    const curPanX = Number.isFinite(panRef.current.x) ? panRef.current.x : 0;
    const curPanY = Number.isFinite(panRef.current.y) ? panRef.current.y : 0;
    dragStart.current = { x: e.clientX - curPanX, y: e.clientY - curPanY };
    lastTouchPos.current = { x: e.clientX, y: e.clientY, time: Date.now() };
    velocity.current = { x: 0, y: 0 };

    const onGlobalMouseMove = (moveEvent: MouseEvent) => {
      if (!isDraggingRef.current) return;
      const now = Date.now();
      const dt = Math.max(now - lastTouchPos.current.time, 1);

      const mDx = moveEvent.clientX - lastTouchPos.current.x;
      const mDy = moveEvent.clientY - lastTouchPos.current.y;
      dragDistanceRef.current += Math.hypot(mDx, mDy);

      velocity.current = {
        x: (mDx / dt) * 14,
        y: (mDy / dt) * 14,
      };
      lastTouchPos.current = { x: moveEvent.clientX, y: moveEvent.clientY, time: now };

      const newPanX = moveEvent.clientX - dragStart.current.x;
      const newPanY = moveEvent.clientY - dragStart.current.y;

      if (!Number.isFinite(newPanX) || !Number.isFinite(newPanY)) return;

      panRef.current = { x: newPanX, y: newPanY };
      updateTransformStyle(newPanX, newPanY, zoomRef.current);
      pendingMousePanRef.current = { x: newPanX, y: newPanY };
      if (mouseRafRef.current === null) {
        mouseRafRef.current = requestAnimationFrame(() => {
          mouseRafRef.current = null;
          if (pendingMousePanRef.current) {
            setPan(pendingMousePanRef.current);
          }
        });
      }
    };

    const onGlobalMouseUp = () => {
      window.removeEventListener('mousemove', onGlobalMouseMove);
      window.removeEventListener('mouseup', onGlobalMouseUp);

      if (mouseRafRef.current !== null) {
        cancelAnimationFrame(mouseRafRef.current);
        mouseRafRef.current = null;
      }
      if (pendingMousePanRef.current) {
        setPan(pendingMousePanRef.current);
        pendingMousePanRef.current = null;
      } else {
        setPan({ x: panRef.current.x, y: panRef.current.y });
      }
      updateTransformStyle(panRef.current.x, panRef.current.y, zoomRef.current);

      if (isDraggingRef.current) {
        setIsDragging(false);
        isDraggingRef.current = false;
        dragDistanceRef.current = 0;
        if (Math.abs(velocity.current.x) > 1.2 || Math.abs(velocity.current.y) > 1.2) {
          startInertia(velocity.current.x, velocity.current.y);
        }
      } else {
        dragDistanceRef.current = 0;
      }
    };

    window.addEventListener('mousemove', onGlobalMouseMove, { passive: true });
    window.addEventListener('mouseup', onGlobalMouseUp);
  };

  // Native Non-Passive Wheel Listener for Smooth, Stutter-Free Zooming on Desktop & Trackpads
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const onNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (Date.now() < wheelReturnLockUntilRef.current) {
        return;
      }
      stopInertia();
      stopCameraAnimation();

      const rect = el.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;

      const currentZoom = zoomRef.current;
      const currentPan = panRef.current;

      let newZoom = currentZoom;
      const genStep = stepZoomPerGenRef.current || 0.04;
      const cutoff = semanticCutoffZoomRef.current;
      const inProgressiveBand = semanticZoomEnabledRef.current && (
        (e.deltaY > 0 && currentZoom <= cutoff + 0.0005) || (e.deltaY < 0 && currentZoom < cutoff + 0.0005)
      );

      if (e.ctrlKey) {
        // Smooth Trackpad pinch zoom
        const zoomDelta = -e.deltaY * 0.012;
        newZoom = currentZoom * (1 + zoomDelta);
      } else if (inProgressiveBand) {
        // Strict generation-by-generation wheel stepping in the Semantic Zoom range
        const dir = e.deltaY < 0 ? 1 : -1;
        const absDelta = Math.abs(e.deltaY);
        const deltaStep = absDelta >= 40 ? genStep : Math.min(genStep * 0.5, (absDelta / 100) * genStep);
        newZoom = currentZoom + dir * deltaStep;
        if (dir > 0 && newZoom > cutoff) {
          newZoom = cutoff;
        }
      } else {
        // Standard mouse scroll wheel above cutoff
        const factor = Math.min(Math.max(Math.abs(e.deltaY) * 0.0012, 0.04), 0.12);
        const zoomDelta = e.deltaY < 0 ? factor : -factor;
        newZoom = currentZoom * (1 + zoomDelta);
        // Crossing down past cutoff snaps to first single-generation step so fast scroll never skips generations
        if (semanticZoomEnabledRef.current && e.deltaY > 0 && currentZoom > cutoff + 0.0005 && newZoom < cutoff) {
          newZoom = Math.max(0.1, cutoff - genStep);
        }
      }
      newZoom = Math.min(Math.max(newZoom, 0.1), 3.0);

      const beforeZoomX = (mouseX - currentPan.x) / currentZoom;
      const beforeZoomY = (mouseY - currentPan.y) / currentZoom;

      const nextPanX = mouseX - beforeZoomX * newZoom;
      const nextPanY = mouseY - beforeZoomY * newZoom;

      zoomRef.current = newZoom;
      panRef.current = { x: nextPanX, y: nextPanY };
      updateTransformStyle(nextPanX, nextPanY, newZoom);
      pendingWheelRef.current = { panX: nextPanX, panY: nextPanY, zoom: newZoom };

      if (wheelRafRef.current === null) {
        wheelRafRef.current = requestAnimationFrame(() => {
          wheelRafRef.current = null;
          if (pendingWheelRef.current) {
            setZoom(pendingWheelRef.current.zoom);
            setPan({ x: pendingWheelRef.current.panX, y: pendingWheelRef.current.panY });
          }
        });
      }
    };

    el.addEventListener('wheel', onNativeWheel, { passive: false });
    return () => {
      if (wheelRafRef.current !== null) {
        cancelAnimationFrame(wheelRafRef.current);
        wheelRafRef.current = null;
      }
      el.removeEventListener('wheel', onNativeWheel);
    };
  }, [stopInertia, stopCameraAnimation, updateTransformStyle]);

  // Zoom Button Controls & Semantic Zoom Preset Switcher
  const adjustZoom = (factor: number) => {
    if (!containerRef.current) return;

    const currentZoom = zoomRef.current;
    const currentPan = panRef.current;

    const genStep = stepZoomPerGenRef.current || 0.04;
    const cutoff = semanticCutoffZoomRef.current;
    let newZoom: number;
    if (semanticZoomEnabledRef.current) {
      if (factor < 1 && currentZoom <= cutoff + 0.0005) {
        newZoom = currentZoom - genStep;
      } else if (factor > 1 && currentZoom < cutoff - 1e-4) {
        newZoom = Math.min(cutoff, currentZoom + genStep);
      } else {
        newZoom = currentZoom * factor;
        if (factor < 1 && currentZoom > cutoff + 0.0005 && newZoom < cutoff) {
          newZoom = Math.max(0.1, cutoff - genStep);
        }
      }
    } else {
      newZoom = currentZoom * factor;
    }
    newZoom = Math.min(Math.max(newZoom, 0.1), 3.0);

    const containerWidth = containerRef.current.clientWidth;
    const containerHeight = containerRef.current.clientHeight;

    const mouseX = containerWidth / 2;
    const mouseY = containerHeight / 2;

    const beforeZoomX = (mouseX - currentPan.x) / currentZoom;
    const beforeZoomY = (mouseY - currentPan.y) / currentZoom;

    const nextPanX = mouseX - beforeZoomX * newZoom;
    const nextPanY = mouseY - beforeZoomY * newZoom;

    animateCameraTo(nextPanX, nextPanY, newZoom, 180);
  };

  const setZoomPreset = (targetZoom: number) => {
    if (!containerRef.current) return;
    const currentZoom = Number.isFinite(zoomRef.current) && zoomRef.current > 0 ? zoomRef.current : 1;
    const currentPan = panRef.current;
    const newZoom = Math.min(Math.max(targetZoom, 0.1), 3.0);
    const centerX = containerRef.current.clientWidth / 2;
    const centerY = containerRef.current.clientHeight / 2;
    const beforeX = (centerX - currentPan.x) / currentZoom;
    const beforeY = (centerY - currentPan.y) / currentZoom;
    animateCameraTo(centerX - beforeX * newZoom, centerY - beforeY * newZoom, newZoom, 260);
  };

  const cycleZoomTier = () => {
    if (lodTier === 'detail') {
      setZoomPreset(0.38);
    } else if (lodTier === 'compact') {
      setZoomPreset(0.18);
    } else {
      returnToInitialLandingView(320);
    }
  };

  // Highlighting searched nodes across ALL allowed members (including lazy-collapsed branches)
  const filteredNodes = useMemo(() => {
    try {
      if (!searchQuery || !searchQuery.trim()) return [];
      const q = searchQuery.trim().toLowerCase();
      return searchableNodes.filter((n) => {
        const m = n?.member;
        if (!m) return false;
        if (isFemaleMemberLocked(m, members, isPrivacyUnlocked)) return false;

        const mFirst = (m.firstName || '').toLowerCase();
        const mLast = (m.lastName || '').toLowerCase();
        const full = `${mFirst} ${mLast}`.toLowerCase();
        const father = m.fatherId && members ? members[m.fatherId] : null;
        const isFatherLocked = isFemaleMemberLocked(father, members, isPrivacyUnlocked);
        const fatherFirst = !isFatherLocked ? (father?.firstName || '').toLowerCase() : '';
        const fatherFull = !isFatherLocked && father ? `${father.firstName || ''} ${father.lastName || ''}`.trim().toLowerCase() : '';
        const fatherSonText = fatherFirst ? `فرزند ${fatherFirst}` : '';

        const mother = m.motherId && members ? members[m.motherId] : null;
        const isMotherLocked = isFemaleMemberLocked(mother, members, isPrivacyUnlocked);
        const motherFirst = !isMotherLocked ? (mother?.firstName || '').toLowerCase() : '';
        const motherFull = !isMotherLocked && mother ? `${mother.firstName || ''} ${mother.lastName || ''}`.trim().toLowerCase() : '';
        const motherChildText = motherFirst ? `فرزند ${motherFirst}` : '';

        const sIds = Array.isArray(m.spouseIds) ? m.spouseIds : (m.spouseId ? [m.spouseId] : []);
        const spouseNames = sIds
          .map((sId) => {
            const sp = members[sId];
            if (!sp || isFemaleMemberLocked(sp, members, isPrivacyUnlocked)) return '';
            return `${sp.firstName || ''} ${sp.lastName || ''}`.toLowerCase();
          })
          .filter(Boolean)
          .join(' ');

        const isFemaleQuery = ['زن', 'خانم', 'بانو', 'بانوان', 'دختر', 'مؤنث', 'مونث', 'female'].some(k => q.includes(k));
        const isMaleQuery = ['مرد', 'آقا', 'آقایان', 'پسر', 'مذکر', 'male'].some(k => q.includes(k));
        const matchKeywordGender = (isFemaleQuery && m.gender === 'female') || (isMaleQuery && m.gender === 'male');

        let noteMatch = { matched: false };
        try {
          noteMatch = memberMatchesNotesOrBio(m, q, language);
        } catch {
          noteMatch = { matched: false };
        }
        const localizedQueryMatch = matchesMemberLocalizedQuery(m, q, members);
        return (
          mFirst.includes(q) ||
          mLast.includes(q) ||
          full.includes(q) ||
          Boolean(m.officialName && m.officialName.toLowerCase().includes(q)) ||
          Boolean(m.nickname && m.nickname.toLowerCase().includes(q)) ||
          fatherFirst.includes(q) ||
          fatherFull.includes(q) ||
          fatherSonText.includes(q) ||
          (Boolean(motherFirst) && motherFirst.includes(q)) ||
          (Boolean(motherFull) && motherFull.includes(q)) ||
          (Boolean(motherChildText) && motherChildText.includes(q)) ||
          (Boolean(spouseNames) && spouseNames.includes(q)) ||
          (m.clan && m.clan.toLowerCase().includes(q)) ||
          (m.occupation && m.occupation.toLowerCase().includes(q)) ||
          (m.birthPlace && m.birthPlace.toLowerCase().includes(q)) ||
          (m.deathPlace && m.deathPlace.toLowerCase().includes(q)) ||
          (m.currentResidence && m.currentResidence.toLowerCase().includes(q)) ||
          matchKeywordGender ||
          noteMatch.matched ||
          localizedQueryMatch
        );
      });
    } catch (err) {
      console.error('filteredNodes canvas search error:', err);
      return [];
    }
  }, [searchQuery, searchableNodes, members, isPrivacyUnlocked]);

  // Fast O(1) set lookup for searched node highlighting
  const filteredNodeIdSet = useMemo(() => {
    if (!searchQuery || filteredNodes.length === 0) return new Set<string>();
    return new Set(filteredNodes.map((n) => n.id));
  }, [searchQuery, filteredNodes]);

  // Handle selecting a search result (works for both mobile prompt and top bar)
  const handleSelectSearchResult = (node: PositionedNode) => {
    setHasSearchedOrSelectedOnMobile(true);
    focusOnMember(node);
    setSearchQuery('');
  };

  // Jump camera to a specific highlighted member (auto-revealing lazy-collapsed branches on demand)
  const focusOnMember = (node: PositionedNode) => {
    setHasSearchedOrSelectedOnMobile(true);
    const targetMemberId = node.member?.id || node.id;
    const liveNode = nodesRef.current.find((n) => n.id === node.id || n.member?.id === targetMemberId);

    if (!liveNode) {
      pendingCenterMemberIdRef.current = targetMemberId;
      revealMemberBranch(targetMemberId);
      if (semanticZoomEnabled && zoom < 0.58) {
        const revealZoom = Math.max(initialZoomLevel || 0.75, 0.65);
        zoomRef.current = revealZoom;
        setZoom(revealZoom);
      }
      onSelectMember(targetMemberId);
      return;
    }

    if (!containerRef.current) return;
    const containerWidth = containerRef.current.clientWidth;
    const containerHeight = containerRef.current.clientHeight;

    const targetZoom = Math.max(zoom, 0.85);
    const newPanX = containerWidth / 2 - (liveNode.x + liveNode.width / 2) * targetZoom;
    const newPanY = containerHeight / 2 - (liveNode.y + liveNode.height / 2) * targetZoom;

    animateCameraTo(newPanX, newPanY, targetZoom, 300);
    onSelectMember(targetMemberId);
  };

  return (
    <div className={`relative w-full h-full flex flex-col bg-pattern-${bgPattern} overflow-hidden`} id="family-tree-canvas-root">
      {canvasNotice && (
        <div
          dir={dir}
          role="status"
          className={`fixed top-16 left-1/2 -translate-x-1/2 z-[10000] px-4 py-2.5 rounded-2xl shadow-xl border text-xs font-bold flex items-center gap-2 max-w-[90vw] animate-in fade-in slide-in-from-top-2 duration-200 ${
            canvasNotice.type === 'error'
              ? 'bg-rose-50 text-rose-900 border-rose-300'
              : canvasNotice.type === 'success'
              ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
              : 'bg-amber-50 text-amber-950 border-amber-300'
          }`}
          id="canvas-inline-notice"
        >
          <span>{canvasNotice.message}</span>
          <button
            type="button"
            onClick={() => setCanvasNotice(null)}
            className="p-0.5 rounded-md hover:bg-black/10 transition-colors cursor-pointer"
            title={tr('بستن', 'إغلاق', 'Close')}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Top Toolbar - Search Input, Quick Branch Tabs, and Depth/Accordion Controls */}
      <div
        className="absolute top-3 right-3 left-3 z-10 flex flex-col gap-1.5 pointer-events-none"
        id="tree-canvas-toolbar"
        dir={dir}
      >
        {/* Row 1: Minimal Frosted Search Bar + Columns + Filters Toggle + Active Status */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className={`${isCompactDevice ? 'hidden' : 'hidden xl:flex'} relative flex-1 min-w-[220px] max-w-md pointer-events-auto items-center gap-1.5`} id="canvas-search-bar">
            <div className="relative flex-1">
              <input
                type="text"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                enterKeyHint="search"
                placeholder={t('canvas.searchPlaceholder')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                dir={dir}
                className={`w-full py-2 bg-white/68 dark:bg-slate-900/62 backdrop-blur-xl border border-white/80 dark:border-white/12 rounded-2xl shadow-[0_8px_28px_rgba(18,46,35,0.08)] text-sm text-stone-900 dark:text-slate-100 placeholder-stone-500 dark:placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1B4332]/30 focus:bg-white/85 dark:focus:bg-slate-900/80 transition-all ${
                  isRtl ? 'pl-16 pr-4 text-right' : 'pr-16 pl-4 text-left'
                }`}
                id="search-input-box"
              />
              <div className={`absolute top-1 flex items-center gap-1 ${isRtl ? 'left-2' : 'right-2'}`}>
                <VoiceSearchButton size="sm" onSearchResult={(spokenText) => setSearchQuery(spokenText)} />
                <Search className="w-4 h-4 text-stone-500 dark:text-slate-400" />
              </div>
              
              {searchQuery && filteredNodes.length > 0 && (
                <div
                  className={`absolute top-full right-0 left-0 mt-1.5 bg-white/90 dark:bg-slate-900/88 backdrop-blur-2xl border border-white/80 dark:border-white/12 rounded-2xl shadow-[0_14px_40px_rgba(18,46,35,0.14)] max-h-56 overflow-y-auto z-30 p-1.5 ${isRtl ? 'text-right' : 'text-left'}`}
                  id="search-results-popover"
                >
                  {filteredNodes.slice(0, 30).map((n, idx) => {
                    let noteMatch: { matched: boolean; snippet?: string } = { matched: false };
                    try {
                      noteMatch = memberMatchesNotesOrBio(n.member, searchQuery.trim(), language);
                    } catch {
                      noteMatch = { matched: false };
                    }
                    const father = n.member?.fatherId && members ? members[n.member.fatherId] : null;
                    const isProtectedRes = isMemberPrivacyMasked(n.member);
                    const displayFullName = getLocalizedMemberFullName(n.member, language, {
                      isProtectedFemale: isProtectedRes,
                      isMaternalOutsideMother: !isPrivacyUnlocked && isMotherWithOutsideSpouse(n.member, members),
                    });
                    const fatherFirstDisplay = father && !isMemberPrivacyMasked(father)
                      ? getLocalizedMemberFirstLast(father, language).firstName
                      : '';
                    const isInCollapsedBranch = !baseVisibleNodeByMemberId.has(n.member.id);
                    return (
                      <button
                        key={`search_res_${n.id}_${idx}`}
                        onClick={() => handleSelectSearchResult(n)}
                        className={`w-full px-3 py-2 text-xs text-stone-800 dark:text-slate-200 hover:bg-[#1B4332]/10 hover:text-[#1B4332] dark:hover:text-emerald-300 rounded-lg transition-colors flex flex-col gap-0.5 cursor-pointer ${isRtl ? 'text-right' : 'text-left'}`}
                        id={`search-item-${n.id}`}
                      >
                        <div className="flex justify-between items-center w-full gap-2">
                          <div className="flex items-center gap-1.5 flex-wrap truncate">
                            <span className="font-bold text-stone-950 dark:text-white">{displayFullName}</span>
                            {fatherFirstDisplay && (
                              <span className="text-[10px] font-medium text-[#1B4332] dark:text-emerald-400">
                                {t('canvas.sonOf')} {fatherFirstDisplay}
                              </span>
                            )}
                            {isInCollapsedBranch && (
                              <span className="text-[10px] font-medium text-[#9A6B2F] dark:text-amber-400">
                                {t('canvas.collapsedTag')}
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] text-stone-500 dark:text-slate-400 shrink-0 tabular-nums">
                            {n.member?.occupation
                              ? getLocalizedText(n.member.occupation, language)
                              : (typeof n.member?.birthDate === 'string'
                                  ? `${t('canvas.born')} ${formatLocalizedDigits(n.member.birthDate.split(/[-/.\s]+/)[0], language)}`
                                  : '')}
                          </span>
                        </div>
                        {noteMatch.matched && noteMatch.snippet && (
                          <div className={`text-[10px] text-[#7A521E] dark:text-amber-200 bg-amber-50/70 dark:bg-amber-950/50 px-2 py-0.5 rounded border border-amber-200/80 dark:border-amber-800 mt-0.5 flex items-center gap-1 w-full ${isRtl ? 'text-right' : 'text-left'}`}>
                            <BookOpen className="w-2.5 h-2.5 text-[#9A6B2F] shrink-0" />
                            <span className="truncate">{noteMatch.snippet}</span>
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {searchQuery && filteredNodes.length === 0 && (
                <div className="absolute top-full right-0 left-0 mt-1.5 bg-white/90 dark:bg-slate-900/88 backdrop-blur-2xl border border-white/80 dark:border-white/12 rounded-2xl shadow-[0_14px_40px_rgba(18,46,35,0.14)] p-3 text-center text-xs text-stone-500 dark:text-slate-400 z-30">
                  {t('canvas.searchEmpty')}
                </div>
              )}
            </div>

            {((canShowBranchQuickTabs && topQuickBranchTabs.length > 0) || (canShowDepthAndAccordion && totalEffectiveGenerations >= 3)) && (
              <button
                type="button"
                onClick={() => setShowQuickToolbarBars((prev) => !prev)}
                title={showQuickToolbarBars
                  ? tr('بستن نوار شاخه‌ها و عمق نسل', 'إخفاء شريط الفروع والعمق', 'Hide branch & depth bars')
                  : tr('نمایش فیلتر شاخه‌ها و عمق نسل', 'إظهار شريط الفروع والعمق', 'Show branch & depth bars')}
                className={`relative pointer-events-auto min-h-[40px] sm:h-[38px] px-2.5 sm:px-3 backdrop-blur-xl rounded-2xl shadow-[0_8px_24px_rgba(18,46,35,0.08)] border text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0 active:scale-95 transition-all ${
                  showQuickToolbarBars
                    ? 'bg-[#1B4332]/12 dark:bg-emerald-500/20 text-[#1B4332] dark:text-emerald-200 border-[#1B4332]/30 dark:border-emerald-400/35'
                    : 'bg-white/68 hover:bg-white/88 dark:bg-slate-900/62 dark:hover:bg-slate-800/80 text-stone-700 dark:text-slate-200 border-white/80 dark:border-white/12'
                }`}
                id="btn-toggle-quick-toolbar-bars"
              >
                <Filter className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">{tr('فیلترها', 'الفلاتر', 'Filters')}</span>
                {showQuickToolbarBars ? (
                  <ChevronUp className="w-3 h-3 opacity-70 shrink-0" />
                ) : (
                  <ChevronDown className="w-3 h-3 opacity-70 shrink-0" />
                )}
                {!showQuickToolbarBars && (activeTribeFilter || focusedBranchRootId || (depthLimitGen !== null && depthLimitGen < totalEffectiveGenerations)) && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-amber-500" />
                )}
              </button>
            )}

            {canShowMillerBrowser && Object.keys(members).length > 0 && (
              <button
                type="button"
                onClick={() => setShowMillerModal(true)}
                title={tr('مرورگر ستونی نسل‌ها (مناسب موبایل و شجره بزرگ)', 'متصفح الأجيال العمودي (مناسب للجوال والأشجار الكبيرة)', 'Open Columnar Generation Browser (ideal for mobile & large trees)')}
                className="pointer-events-auto min-h-[40px] sm:h-[38px] px-2.5 sm:px-3 bg-[#1B4332]/88 hover:bg-[#1B4332] backdrop-blur-xl text-white rounded-2xl shadow-[0_8px_24px_rgba(27,67,50,0.20)] border border-white/25 text-xs font-black flex items-center gap-1.5 cursor-pointer shrink-0 active:scale-95 transition-all"
                id="btn-top-open-miller"
              >
                <Columns3 className="w-3.5 h-3.5 text-amber-200 shrink-0" />
                <span className="hidden xs:inline sm:inline">{tr('مرور ستونی', 'أعمدة الأجيال', 'Columns')}</span>
              </button>
            )}

            {isMobile && hasSearchedOrSelectedOnMobile && (
              <button
                type="button"
                onClick={() => {
                  setHasSearchedOrSelectedOnMobile(false);
                  setSearchQuery('');
                }}
                className="bg-white/70 dark:bg-slate-900/65 backdrop-blur-xl border border-white/80 dark:border-white/12 min-h-[40px] px-2.5 py-2 rounded-2xl shadow-[0_8px_24px_rgba(18,46,35,0.08)] text-xs font-bold text-[#1B4332] dark:text-emerald-300 hover:bg-white/90 active:scale-95 transition-all flex items-center gap-1 cursor-pointer pointer-events-auto shrink-0 whitespace-nowrap"
                title={t('canvas.change')}
                id="btn-mobile-reset-search"
              >
                <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                <span className="text-[11px] font-bold">{t('canvas.change')}</span>
              </button>
            )}
          </div>

          {/* Active Kinship Path / Branch Focus / Tribe Filter / Progressive Collapse / Zoom Depth Culling Banner */}
          {(isKinshipPathActive || focusedBranchRootId || activeTribeFilter || collapsedParentIds.size > 0 || zoomHiddenGenCount > 0) && (
            <div
              className="pointer-events-auto bg-amber-50/75 dark:bg-amber-950/55 backdrop-blur-xl border border-amber-300/65 dark:border-amber-700/50 px-2.5 py-1.5 rounded-2xl shadow-[0_8px_24px_rgba(154,107,47,0.10)] flex items-center flex-wrap gap-1.5 text-xs shrink-0 max-w-[92vw] sm:max-w-2xl animate-in fade-in duration-200"
              id="branch-focus-active-banner"
              dir={dir}
            >
              {isKinshipPathActive && highlightedKinshipPath && (() => {
                const pA = members[highlightedKinshipPath.personAId];
                const pB = members[highlightedKinshipPath.personBId];
                const pCA = highlightedKinshipPath.commonAncestorId
                  ? members[highlightedKinshipPath.commonAncestorId]
                  : null;
                const nameA = pA ? getDisplayMemberName(pA, members, isPrivacyUnlocked, language) : highlightedKinshipPath.personAId;
                const nameB = pB ? getDisplayMemberName(pB, members, isPrivacyUnlocked, language) : highlightedKinshipPath.personBId;
                const nameCA = pCA ? getDisplayMemberName(pCA, members, isPrivacyUnlocked, language) : '';
                const translatedRel = translateKinshipLabel(highlightedKinshipPath.relationshipTitle, language);

                return (
                  <div
                    className="flex items-center flex-wrap gap-1.5 px-1.5 py-0.5 bg-white/90 border border-amber-400 rounded-lg shadow-2xs"
                    id="kinship-path-active-banner"
                  >
                    <GitBranch className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                    <span className="font-black text-amber-950 text-[11px]">
                      {t('kinpath.bannerPrefix')} <span className="text-emerald-800">{nameA}</span> ⇄ <span className="text-sky-800">{nameB}</span>
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-950 border border-amber-300 text-[10px] font-black">
                      {translatedRel}
                    </span>
                    {nameCA && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-900">
                        <Crown className="w-3 h-3 text-amber-600 shrink-0" />
                        <span>{t('kinpath.commonAncestor')}: {nameCA}</span>
                      </span>
                    )}
                    {onOpenKinshipFinder && (
                      <button
                        type="button"
                        onClick={onOpenKinshipFinder}
                        className="px-2 py-0.5 bg-white hover:bg-amber-100 text-amber-950 border border-amber-300 rounded-lg text-[10px] font-bold transition-colors cursor-pointer shrink-0 whitespace-nowrap active:scale-95"
                        id="btn-kinship-path-change"
                      >
                        {t('kinpath.changeBtn')}
                      </button>
                    )}
                    {onClearHighlightedKinshipPath && (
                      <button
                        type="button"
                        onClick={onClearHighlightedKinshipPath}
                        className="px-2 py-0.5 bg-amber-700 hover:bg-amber-800 text-white rounded-lg text-[10px] font-black transition-colors cursor-pointer shrink-0 whitespace-nowrap active:scale-95 flex items-center gap-1"
                        id="btn-kinship-path-exit"
                      >
                        <X className="w-3 h-3 shrink-0" />
                        <span>{t('kinpath.exitBtn')}</span>
                      </button>
                    )}
                  </div>
                );
              })()}

              {focusedBranchRootId && members[focusedBranchRootId] && (() => {
                const focusMem = members[focusedBranchRootId];
                const isFocusMasked = isMemberPrivacyMasked(focusMem);
                const focusLabel = getLocalizedMemberFullName(focusMem, language, {
                  isProtectedFemale: isFocusMasked,
                  isMaternalOutsideMother: !isPrivacyUnlocked && isMotherWithOutsideSpouse(focusMem, members),
                });
                return (
                  <>
                    <Crosshair className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                    <span className="font-extrabold text-amber-950 truncate text-[11px]">
                      {t('canvas.branchLabel')}: {focusLabel} ({formatLocalizedDigits(nodes.length, language)})
                    </span>
                    <button
                      type="button"
                      onClick={() => setFocusedBranchRootId(null)}
                      className="px-2 py-0.5 bg-amber-700 hover:bg-amber-800 text-white rounded-lg text-[10px] font-black transition-colors cursor-pointer shrink-0 whitespace-nowrap active:scale-95"
                      id="btn-exit-branch-focus-banner"
                    >
                      {t('canvas.fullTreeBtn')}
                    </button>
                  </>
                );
              })()}

              {activeTribeFilter && (
                <>
                  <Filter className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span className="font-extrabold text-emerald-950 truncate text-[11px]">
                    {getLocalizedText(activeTribeFilter.value, language)} ({formatLocalizedDigits(nodes.length, language)})
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveTribeFilter(null)}
                    className="px-2 py-0.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-[10px] font-black transition-colors cursor-pointer shrink-0 whitespace-nowrap active:scale-95"
                    id="btn-exit-tribe-filter-banner"
                  >
                    {t('canvas.clearFilter')}
                  </button>
                </>
              )}

              {collapsedParentIds.size > 0 && (
                <>
                  <span className="text-[10.5px] font-bold text-natural-dark px-1" id="lazy-branch-status-text">
                    {t('canvas.lazyStatus', {
                      visible: formatLocalizedDigits(nodes.length, language),
                      total: formatLocalizedDigits(Object.keys(effectiveMembers).length, language),
                      collapsed: formatLocalizedDigits(collapsedParentIds.size, language),
                    })}
                  </span>
                  <button
                    type="button"
                    onClick={stepExpandOneLevel}
                    className="px-2 py-0.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-[10px] font-black transition-colors cursor-pointer shrink-0 whitespace-nowrap active:scale-95"
                    id="btn-banner-step-expand"
                  >
                    {t('canvas.stepExpand')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDepthLimitGen(null);
                      setCollapsedParentIds(new Set());
                    }}
                    className="px-2 py-0.5 bg-white hover:bg-amber-100 text-amber-950 border border-amber-300 rounded-lg text-[10px] font-bold transition-colors cursor-pointer shrink-0 whitespace-nowrap active:scale-95"
                    id="btn-banner-expand-all"
                  >
                    {t('canvas.expandAll')}
                  </button>
                </>
              )}

              {zoomHiddenGenCount > 0 && zoomVisibleGenLimit !== null && (
                <>
                  <ZoomOut className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                  <span className="text-[10.5px] font-extrabold text-sky-950" id="zoom-hidden-gens-indicator">
                    {t('canvas.zoomHiddenGens', {
                      limit: formatLocalizedDigits(zoomVisibleGenLimit, language),
                      hidden: formatLocalizedDigits(zoomHiddenGenCount, language),
                    })}
                  </span>
                  <button
                    type="button"
                    onClick={() => returnToInitialLandingView(320)}
                    className="px-2 py-0.5 bg-sky-700 hover:bg-sky-800 text-white rounded-lg text-[10px] font-black transition-colors cursor-pointer shrink-0 whitespace-nowrap active:scale-95"
                    id="btn-banner-zoom-reveal-all"
                  >
                    {t('canvas.revealAllGens')}
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {/* Row 2: Quick Clan & Major Branch Tabs Strip (Collapsible Minimal Glass) */}
        {showQuickToolbarBars && canShowBranchQuickTabs && topQuickBranchTabs.length > 0 && (
          <div
            className="pointer-events-auto w-fit max-w-full flex items-center gap-1 bg-white/62 dark:bg-slate-900/58 backdrop-blur-xl border border-white/75 dark:border-white/12 px-2 py-1 rounded-2xl shadow-[0_8px_24px_rgba(18,46,35,0.07)] overflow-x-auto no-scrollbar animate-in fade-in slide-in-from-top-1 duration-200"
            id="top-quick-branch-tabs-bar"
          >
            <span className="text-[10px] font-black text-stone-500 dark:text-slate-400 px-1 shrink-0 hidden sm:inline">
              {tr('تیره / شاخه:', 'العشيرة / الفرع:', 'Clan / Branch:')}
            </span>
            <button
              type="button"
              onClick={() => {
                setActiveTribeFilter(null);
                setFocusedBranchRootId(null);
              }}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap transition-all cursor-pointer shrink-0 border tabular-nums ${
                !activeTribeFilter && !focusedBranchRootId
                  ? 'bg-[#1B4332] text-white border-[#143326] shadow-2xs'
                  : 'bg-stone-100/70 hover:bg-stone-200/70 dark:bg-slate-800 text-stone-700 dark:text-slate-200 border-transparent'
              }`}
              id="btn-quick-tab-all"
            >
              {tr(
                `همه شجره (${fmtDigits(Object.keys(members).length)})`,
                `الشجرة كاملة (${fmtDigits(Object.keys(members).length)})`,
                `All (${Object.keys(members).length})`
              )}
            </button>

            {topQuickBranchTabs.map((tab) => {
              const isTabActive =
                tab.type === 'tribe'
                  ? activeTribeFilter?.kind === tab.kind && activeTribeFilter?.value === tab.value
                  : focusedBranchRootId === tab.memberId;

              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    if (tab.type === 'tribe') {
                      setFocusedBranchRootId(null);
                      setActiveTribeFilter(isTabActive ? null : { kind: tab.kind, value: tab.value });
                    } else {
                      setActiveTribeFilter(null);
                      setFocusedBranchRootId(isTabActive ? null : tab.memberId);
                    }
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap transition-all cursor-pointer shrink-0 border flex items-center gap-1 tabular-nums ${
                    isTabActive
                      ? 'bg-[#9A6B2F] text-white border-[#7A521E] shadow-2xs'
                      : 'bg-white/90 dark:bg-slate-800 hover:bg-stone-100 dark:hover:bg-slate-700 text-stone-800 dark:text-slate-200 border-stone-200/80 dark:border-slate-700'
                  }`}
                  id={`btn-quick-tab-${tab.id}`}
                >
                  <span>{tab.label}</span>
                  <span className={`text-[9.5px] px-1 rounded ${isTabActive ? 'bg-black/20 text-white' : 'bg-stone-100 dark:bg-slate-700 text-stone-600 dark:text-slate-300'}`}>
                    {fmtDigits(tab.count)}
                  </span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setShowBranchExplorerModal(true)}
              className="px-2 py-1 rounded-lg text-[10.5px] font-bold text-[#1B4332] dark:text-emerald-300 hover:bg-[#1B4332]/10 whitespace-nowrap cursor-pointer shrink-0"
              id="btn-quick-tab-more"
            >
              {tr('شاخه‌های بیشتر...', 'فروع أخرى...', 'More...')}
            </button>
          </div>
        )}

        {/* Row 3: Generation Depth Control Slider + Accordion Auto-Collapse Toggle (Collapsible Minimal Glass) */}
        {showQuickToolbarBars && canShowDepthAndAccordion && totalEffectiveGenerations >= 3 && (
          <div
            className="pointer-events-auto w-fit max-w-full flex items-center gap-2 bg-white/62 dark:bg-slate-900/58 backdrop-blur-xl border border-white/75 dark:border-white/12 px-2.5 py-1 rounded-2xl shadow-[0_8px_24px_rgba(18,46,35,0.07)] overflow-x-auto no-scrollbar animate-in fade-in slide-in-from-top-1 duration-200"
            id="depth-accordion-control-bar"
          >
            <div className="flex items-center gap-1.5 shrink-0">
              <Layers className="w-3.5 h-3.5 text-[#1B4332] dark:text-emerald-400 shrink-0" />
              <span className="text-[11px] font-black text-stone-800 dark:text-slate-100 whitespace-nowrap">
                {tr('عمق نسل:', 'عمق الأجيال:', 'Depth:')}
              </span>
              <span className="text-[10.5px] font-black px-1.5 py-0.5 rounded-md bg-[#FAF4E8] dark:bg-amber-950/60 text-[#7A521E] dark:text-amber-200 border border-[#9A6B2F]/35 dark:border-amber-800 whitespace-nowrap tabular-nums">
                {depthLimitGen !== null && depthLimitGen < totalEffectiveGenerations
                  ? tr(`تا نسل ${fmtDigits(depthLimitGen)} از ${fmtDigits(totalEffectiveGenerations)}`, `حتى الجيل ${fmtDigits(depthLimitGen)} من ${fmtDigits(totalEffectiveGenerations)}`, `Gen ${depthLimitGen}/${totalEffectiveGenerations}`)
                  : tr(`همه (${fmtDigits(totalEffectiveGenerations)} نسل)`, `الكل (${fmtDigits(totalEffectiveGenerations)} أجيال)`, `All (${totalEffectiveGenerations})`)}
              </span>
            </div>

            <input
              type="range"
              min={2}
              max={totalEffectiveGenerations}
              step={1}
              value={depthLimitGen !== null ? Math.min(depthLimitGen, totalEffectiveGenerations) : totalEffectiveGenerations}
              onChange={(e) => handleDepthSliderChange(Number(e.target.value))}
              aria-label={tr('تنظیم عمق نسل‌های قابل نمایش', 'تحديد عمق الأجيال المعروضة', 'Visible generation depth slider')}
              className="w-24 sm:w-36 accent-[#1B4332] cursor-pointer shrink-0 h-1.5"
              id="input-generation-depth-slider"
            />

            {(depthLimitGen !== null && depthLimitGen < totalEffectiveGenerations) || collapsedParentIds.size > 0 ? (
              <button
                type="button"
                onClick={() => handleDepthSliderChange(totalEffectiveGenerations)}
                className="px-2 py-0.5 rounded-lg text-[10.5px] font-bold bg-stone-100 hover:bg-stone-200 dark:bg-slate-800 text-stone-800 dark:text-slate-200 border border-stone-300/80 dark:border-slate-700 cursor-pointer shrink-0 whitespace-nowrap"
                id="btn-depth-slider-show-all"
              >
                {tr('نمایش همه', 'عرض الكل', 'All')}
              </button>
            ) : null}

            <div className="w-px h-4 bg-stone-300/80 dark:bg-slate-700 shrink-0" />

            <button
              type="button"
              onClick={() => setAccordionModeEnabled((prev) => !prev)}
              title={tr(
                'در حالت آکاردئونی، با باز کردن یک شاخه، شاخه‌های هم‌تراز قبلی به صورت خودکار بسته می‌شوند تا عرض درخت همیشه جمع‌وجور بماند.',
                'في الوضع الأكورديوني، عند فتح فرع جديد تُطوى الفروع الموازية السابقة تلقائياً للحفاظ على تناسق عرض الشجرة.',
                'Accordion mode automatically collapses peer branches when opening a branch so tree width stays compact.'
              )}
              className={`px-2.5 py-0.5 rounded-lg text-[10.5px] font-black border transition-all cursor-pointer shrink-0 flex items-center gap-1 whitespace-nowrap ${
                accordionModeEnabled
                  ? 'bg-[#1B4332] text-white border-[#143326] shadow-2xs'
                  : 'bg-white/90 dark:bg-slate-800 text-stone-600 dark:text-slate-300 border-stone-200/90 dark:border-slate-700 hover:bg-stone-100'
              }`}
              id="btn-toggle-accordion-mode"
            >
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  accordionModeEnabled ? 'bg-amber-300' : 'bg-stone-400'
                }`}
              />
              <span>
                {accordionModeEnabled
                  ? tr('آکاردئونی: فعال', 'أكورديون: مفعّل', 'Accordion: On')
                  : tr('آکاردئونی: خاموش', 'أكورديون: متوقف', 'Accordion: Off')}
              </span>
            </button>
          </div>
        )}
      </div>

      {/* Desktop Floating Zoom/Pan Dock (Hidden in Android APK and on mobile screens where MobileBottomNav is used) */}
      {!isCapacitorNativeApp() && !isCompactDevice && (
      <div
        className="hidden xl:flex absolute bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-4 z-20 items-center gap-1.5 bg-white/70 dark:bg-slate-900/65 backdrop-blur-xl border border-white/80 dark:border-white/12 p-1.5 rounded-2xl shadow-[0_12px_36px_rgba(18,46,35,0.12)] print-hide pointer-events-auto"
        id="floating-mobile-zoom-dock"
        dir={dir}
      >
        {/* Quick Fit to Screen Button - Mobile only (hidden on computer), icon only */}
        {isMobile && (
          <button
            onClick={() => centerView(300)}
            title={t('canvas.fitScreen')}
            className="sm:hidden w-11 h-11 p-0 flex items-center justify-center bg-white/55 hover:bg-white/85 dark:bg-white/5 dark:hover:bg-white/15 text-stone-800 dark:text-slate-100 rounded-xl border border-black/5 dark:border-white/10 transition-all cursor-pointer active:scale-95 shrink-0"
            id="btn-mobile-fit-screen"
          >
            <Maximize className="w-4 h-4 text-[#1B4332] dark:text-emerald-400 shrink-0" />
          </button>
        )}

        <button
          onClick={() => adjustZoom(1.2)}
          title={t('canvas.zoomIn')}
          className="w-11 h-11 sm:w-9 sm:h-9 flex items-center justify-center bg-white/55 hover:bg-white/85 dark:bg-white/5 dark:hover:bg-white/15 text-stone-800 dark:text-slate-100 active:scale-95 rounded-xl border border-black/5 dark:border-white/10 transition-all cursor-pointer shrink-0"
          id="btn-mobile-zoom-in"
        >
          <ZoomIn className="w-4 h-4 text-[#1B4332] dark:text-emerald-400 shrink-0" />
        </button>

        <button
          type="button"
          onClick={cycleZoomTier}
          title={t('canvas.resetZoom')}
          className={`h-11 sm:h-9 px-2.5 flex items-center justify-center rounded-xl border transition-all cursor-pointer shrink-0 active:scale-95 text-[11px] font-black tabular-nums ${
            lodTier === 'overview'
              ? 'bg-[#9A6B2F]/90 text-white border-white/25'
              : lodTier === 'compact'
              ? 'bg-[#1B4332]/90 text-white border-white/25'
              : 'bg-white/55 hover:bg-white/85 dark:bg-white/5 dark:hover:bg-white/15 text-stone-800 dark:text-slate-100 border-black/5 dark:border-white/10'
          }`}
          id="btn-dock-zoom-tier"
        >
          <span>{formatLocalizedDigits(Math.round(zoom * 100), language)}{language === 'en' ? '%' : '٪'}</span>
        </button>

        <button
          onClick={() => adjustZoom(0.8)}
          title={t('canvas.zoomOut')}
          className="w-11 h-11 sm:w-9 sm:h-9 flex items-center justify-center bg-white/55 hover:bg-white/85 dark:bg-white/5 dark:hover:bg-white/15 text-stone-800 dark:text-slate-100 active:scale-95 rounded-xl border border-black/5 dark:border-white/10 transition-all cursor-pointer shrink-0"
          id="btn-mobile-zoom-out"
        >
          <ZoomOut className="w-4 h-4 text-[#1B4332] dark:text-emerald-400 shrink-0" />
        </button>

        {/* Subtle divider on desktop */}
        <div className="hidden sm:block w-px h-5 bg-stone-300/80 dark:bg-white/15 mx-0.5 shrink-0" />

        {/* Quick Traditional Leaf Tree Button (direct on mobile, inside More Tools menu on desktop) */}
        {featuresVisibility?.showTraditionalLeafTree && onOpenTraditionalLeafTree && (
          <button
            onClick={() => onOpenTraditionalLeafTree(selectedMemberId || undefined)}
            title={tr(
              'شجره‌نامه درختی سنتی (طبیعی با تنه، شاخه‌ها و برگ‌ها)',
              'شجرة العائلة التراثية (طبيعية بالجذع والأغصان والأوراق)',
              'Traditional Heritage Leaf Tree (natural trunk, branches & leaves)'
            )}
            className="flex sm:hidden w-11 h-11 p-0 bg-[#1B4332] hover:bg-[#143326] text-white active:scale-95 rounded-xl border border-[#9A6B2F]/60 transition-all cursor-pointer items-center justify-center shrink-0"
            id="btn-dock-traditional-leaf-tree"
          >
            <Trees className="w-4 h-4 text-amber-200 shrink-0" />
          </button>
        )}

        {/* Quick Gender Filter Button: ONLY TWO OPTIONS ("فقط آقایان" and "همه اعضا") */}
        <button
          onClick={() => {
            if (canvasGenderFilter === 'male') {
              if (!isSectionPasscodeRequired('privacy')) {
                setGenderPrivacyUnlocked(true);
                setCanvasGenderFilter('all');
                return;
              }
              setPendingGenderFilter('all');
              setPrivacyPasscode('');
              setPasscodeError('');
              setIsPrivacyPasscodeModalOpen(true);
            } else {
              setCanvasGenderFilter('male');
              setGenderPrivacyUnlocked(false);
            }
          }}
          title={
            canvasGenderFilter === 'male'
              ? tr(
                  'فیلتر جنسیت: فقط آقایان (کلیک برای بازگشایی همه اعضا با رمز عبور)',
                  'تصفية الجنس: الرجال فقط (انقر لفتح جميع الأعضاء برمز المرور)',
                  'Gender filter: Men only (click to unlock all members with passcode)'
                )
              : tr(
                  'فیلتر جنسیت: همه اعضا (کلیک برای بازگشت به فقط آقایان)',
                  'تصفية الجنس: جميع الأعضاء (انقر للعودة إلى الرجال فقط)',
                  'Gender filter: All members (click to switch back to men only)'
                )
          }
          className={`h-11 sm:h-9 px-3 rounded-xl border transition-all cursor-pointer flex items-center justify-center gap-1.5 shrink-0 active:scale-95 ${
            canvasGenderFilter === 'male'
              ? 'bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 text-white border-slate-900 font-bold'
              : 'bg-[#1B4332] hover:bg-[#143326] text-white border-[#143326] font-bold'
          }`}
          id="btn-dock-toggle-gender-filter"
        >
          <Users className="w-3.5 h-3.5 text-amber-200 shrink-0" />
          <span className="text-[11px] font-bold whitespace-nowrap">
            {canvasGenderFilter === 'male'
              ? tr('فقط آقایان', 'الرجال فقط', 'Men Only')
              : tr('همه اعضا', 'جميع الأعضاء', 'All Members')}
          </span>
          {canvasGenderFilter === 'male' && (
            <Lock className="w-3 h-3 text-amber-300/90 shrink-0" />
          )}
        </button>

        {/* Quick Toggle Lite Mode (direct on mobile, inside More Tools menu on desktop) */}
        <button
          onClick={toggleLiteMode}
          title={
            isEffectiveLite
              ? tr('حالت سبک و فوق‌سریع فعال است (کلیک برای گرافیکی)', 'الوضع الخفيف السريع مفعّل (انقر للوضع الرسومي)', 'Fast Lite Mode enabled (click for rich graphics)')
              : tr('فعال‌سازی حالت فوق‌سریع (توصیه موبایل)', 'تفعيل الوضع الخفيف فائق السرعة (يُنصح به للجوال)', 'Enable Fast Lite Mode (recommended for mobile)')
          }
          className={`flex sm:hidden w-11 h-11 p-0 rounded-xl border transition-all cursor-pointer items-center justify-center shrink-0 active:scale-95 ${
            isEffectiveLite
              ? 'bg-[#9A6B2F] hover:bg-[#7A521E] text-white border-[#7A521E]'
              : 'bg-white/90 dark:bg-slate-800 hover:bg-stone-100 dark:hover:bg-slate-700 text-stone-700 dark:text-slate-100 border-stone-200/80 dark:border-slate-700'
          }`}
          id="btn-dock-toggle-lite-mode"
        >
          <Zap className={`w-4 h-4 ${isEffectiveLite ? 'text-white fill-white' : 'text-[#9A6B2F] dark:text-amber-400'} shrink-0`} />
        </button>

        {/* Quick Toggle Tree Orientation Button (direct on mobile, inside More Tools menu on desktop) */}
        <button
          onClick={() => {
            const nextOrientation = treeOrientation === 'vertical' ? 'horizontal' : 'vertical';
            setTreeOrientation(nextOrientation);
          }}
          title={
            treeOrientation === 'vertical'
              ? tr('تغییر جهت نمودار به افقی (مناسب برای نسل‌های زیاد)', 'تغيير اتجاه المخطط إلى أفقي (مناسب للأجيال الكثيرة)', 'Switch tree orientation to horizontal (ideal for many generations)')
              : tr('تغییر جهت نمودار به عمودی (نمایش استاندارد)', 'تغيير اتجاه المخطط إلى عمودي (العرض القياسي)', 'Switch tree orientation to vertical (standard view)')
          }
          className="flex sm:hidden w-11 h-11 p-0 bg-white/90 dark:bg-slate-800 hover:bg-stone-100 dark:hover:bg-slate-700 text-stone-800 dark:text-slate-100 active:scale-95 rounded-xl border border-stone-200/80 dark:border-slate-700 transition-all cursor-pointer items-center justify-center shrink-0"
          id="btn-quick-toggle-orientation"
        >
          {treeOrientation === 'vertical' ? (
            <MoveHorizontal className="w-4 h-4 text-[#9A6B2F] dark:text-amber-400 shrink-0" />
          ) : (
            <MoveVertical className="w-4 h-4 text-[#1B4332] dark:text-emerald-400 shrink-0" />
          )}
        </button>

        {/* Quick Card Font Size Button (direct on mobile, inside More Tools menu on desktop) */}
        <button
          onClick={() => {
            const sizes: ('small' | 'medium' | 'large' | 'extralarge')[] = ['small', 'medium', 'large', 'extralarge'];
            const currentIndex = sizes.indexOf(effectiveCardFontSize as any);
            const nextIndex = (currentIndex + 1) % sizes.length;
            const nextSize = sizes[nextIndex];
            handleSetCardFontSize(nextSize);
          }}
          title={`${tr('اندازه قلم و متون کارت‌ها:', 'حجم خط ونصوص البطاقات:', 'Card text font size:')} ${
            effectiveCardFontSize === 'small' ? tr('ریز', 'صغير', 'Small') :
            effectiveCardFontSize === 'large' ? tr('درشت', 'كبير', 'Large') :
            effectiveCardFontSize === 'extralarge' ? tr('خیلی درشت', 'كبير جدًا', 'Extra Large') : tr('استاندارد', 'قياسي', 'Standard')
          } ${tr('(کلیک برای تغییر اندازه)', '(انقر لتغيير الحجم)', '(click to change)')}`}
          className="flex sm:hidden h-11 px-2.5 bg-white/90 dark:bg-slate-800 hover:bg-stone-100 dark:hover:bg-slate-700 text-stone-800 dark:text-slate-100 active:scale-95 rounded-xl border border-stone-200/80 dark:border-slate-700 transition-all cursor-pointer items-center justify-center gap-1 shrink-0"
          id="btn-quick-toggle-font-size"
        >
          <Type className="w-3.5 h-3.5 text-[#1B4332] dark:text-emerald-400 shrink-0" />
          <span className="text-[10px] font-black px-1.5 py-0.5 rounded-md bg-stone-100 dark:bg-slate-700 text-[#1B4332] dark:text-emerald-300 border border-stone-200 dark:border-slate-600 leading-none">
            {effectiveCardFontSize === 'small' ? tr('ریز', 'صغير', 'XS') :
             effectiveCardFontSize === 'large' ? tr('درشت', 'كبير', 'LG') :
             effectiveCardFontSize === 'extralarge' ? tr('خیلی‌درشت', 'كبير جدًا', 'XL') : tr('عادی', 'عادي', 'MD')}
          </span>
        </button>

        {/* Quick Heritage Card Button (direct on mobile, inside More Tools menu on desktop) */}
        {featuresVisibility?.showDigitalHeritageCard !== false && onOpenHeritageCard && (
          <button
            onClick={() => onOpenHeritageCard(selectedMemberId || undefined)}
            title={tr('شناسنامه دیجیتال، نشان تبار و کد QR اختصاصی', 'بطاقة الهوية الرقمية وشعار النسب ورمز QR الخاص', 'Digital Heritage ID Card, Lineage Crest & QR Code')}
            className="flex sm:hidden w-11 h-11 p-0 bg-white/90 dark:bg-slate-800 hover:bg-stone-100 dark:hover:bg-slate-700 text-[#1B4332] dark:text-emerald-300 active:scale-95 rounded-xl border border-stone-200/80 dark:border-slate-700 transition-all cursor-pointer items-center justify-center shrink-0"
            id="btn-dock-heritage-card"
          >
            <QrCode className="w-4 h-4 text-[#1B4332] dark:text-emerald-400 shrink-0" />
          </button>
        )}

        {/* Quick Share Tree Button (direct on mobile, inside More Tools menu on desktop) */}
        <button
          onClick={handleShareTree}
          title={tr('اشتراک‌گذاری لینک مستقیم شجره‌نامه', 'مشاركة الرابط المباشر لشجرة العائلة', 'Share direct link to the family tree')}
          className="flex sm:hidden w-11 h-11 p-0 bg-white/90 dark:bg-slate-800 hover:bg-stone-100 dark:hover:bg-slate-700 text-[#7A521E] dark:text-amber-300 active:scale-95 rounded-xl border border-stone-200/80 dark:border-slate-700 transition-all cursor-pointer items-center justify-center shrink-0"
          id="btn-quick-share-tree"
        >
          <Share2 className="w-4 h-4 text-[#9A6B2F] dark:text-amber-400 shrink-0" />
        </button>

        {/* Quick Lineage Tree Button (direct on mobile, inside More Tools menu on desktop) */}
        <button
          onClick={() => setShowPrintPreviewModal(true)}
          title={tr('مشاهده و دریافت نسب‌نامه', 'عرض وتحميل شجرة النسب', 'View & export pedigree lineage')}
          className="flex sm:hidden w-11 h-11 p-0 bg-[#9A6B2F] hover:bg-[#7A521E] text-white active:scale-95 rounded-xl border border-[#7A521E] transition-all cursor-pointer items-center justify-center shrink-0"
          id="btn-quick-print-preview-tree"
        >
          <Award className="w-4 h-4 text-white shrink-0" />
        </button>

        {/* Quick Facial Resemblance Modal (direct on mobile, inside More Tools menu on desktop) */}
        {featuresVisibility?.showFacialResemblance !== false && onOpenFacialResemblance && (
          <button
            onClick={() => onOpenFacialResemblance(selectedMemberId || undefined)}
            title={tr('آلبوم چهره‌شناسی و مقایسه شباهت نسل‌ها', 'ألبوم ملامح الوجوه ومقارنة التشابه بين الأجيال', 'Facial Resemblance & Generational Similarity Album')}
            className="flex sm:hidden w-11 h-11 p-0 bg-white/90 dark:bg-slate-800 hover:bg-stone-100 dark:hover:bg-slate-700 text-stone-800 dark:text-slate-200 active:scale-95 rounded-xl border border-stone-200/80 dark:border-slate-700 transition-all cursor-pointer items-center justify-center shrink-0"
            id="btn-dock-facial-resemblance"
          >
            <Camera className="w-4 h-4 text-[#1B4332] dark:text-emerald-400 shrink-0" />
          </button>
        )}

        {/* Quick Branch Explorer, Tribe Filter & Step-by-Step Expansion Sheet */}
        <button
          type="button"
          onClick={() => setShowBranchExplorerModal(true)}
          title={tr('فیلتر سریع طایفه، شاخه‌های اصلی، باز کردن مرحله‌ای و سطوح زوم', 'تصفية سريعة للعشيرة والفروع الرئيسية والتوسيع التدريجي ومستويات التكبير', 'Quick clan filter, major branches, step expansion & zoom levels')}
          className={`h-11 sm:h-9 px-2.5 active:scale-95 rounded-xl border transition-all cursor-pointer flex items-center justify-center gap-1.5 shrink-0 text-[11px] font-bold ${
            activeTribeFilter || collapsedParentIds.size > 0 || showBranchExplorerModal
              ? 'bg-[#1B4332] text-white border-[#143326]'
              : 'bg-white/90 dark:bg-slate-800 hover:bg-stone-100 dark:hover:bg-slate-700 border-stone-200/80 dark:border-slate-700 text-stone-800 dark:text-slate-200'
          }`}
          id="btn-dock-branch-explorer"
        >
          <GitBranch className={`w-3.5 h-3.5 ${activeTribeFilter || collapsedParentIds.size > 0 || showBranchExplorerModal ? 'text-amber-200' : 'text-[#1B4332] dark:text-emerald-400'} shrink-0`} />
          <span>{tr('شاخه‌ها و طایفه', 'الفروع والعشيرة', 'Branches & Clans')}</span>
        </button>

        {/* Quick Toggle Interactive Minimap */}
        <button
          onClick={() => setShowMinimap((prev) => !prev)}
          title={
            showMinimap
              ? tr('بستن نقشه راهنمای شجره', 'إغلاق الخريطة المصغرة للشجرة', 'Close tree overview minimap')
              : tr('نمایش نقشه راهنمای کل شجره (جابجایی سریع در شجره بزرگ)', 'عرض الخريطة المصغرة للشجرة كاملة (تنقل سريع)', 'Show overview minimap (quick navigation for large trees)')
          }
          className={`w-11 h-11 sm:w-9 sm:h-9 p-0 active:scale-95 rounded-xl border transition-all cursor-pointer flex items-center justify-center shrink-0 ${
            showMinimap
              ? 'bg-[#1B4332] text-white border-[#143326]'
              : 'bg-white/90 dark:bg-slate-800 hover:bg-stone-100 dark:hover:bg-slate-700 border-stone-200/80 dark:border-slate-700 text-stone-800 dark:text-slate-200'
          }`}
          id="btn-dock-toggle-minimap"
        >
          <Compass className={`w-4 h-4 ${showMinimap ? 'text-amber-200' : 'text-[#1B4332] dark:text-emerald-400'} shrink-0`} />
        </button>

        {/* Quick Toggle Branch Focus Mode (direct on mobile, inside More Tools menu on desktop) */}
        <button
          onClick={() => {
            if (focusedBranchRootId) {
              setFocusedBranchRootId(null);
            } else {
              const targetFocus = selectedMemberId || targetFocalId;
              if (targetFocus && members[targetFocus]) {
                setFocusedBranchRootId(targetFocus);
              }
            }
          }}
          title={
            focusedBranchRootId
              ? tr('بازگشت از نمای متمرکز به کل شجره', 'العودة من العرض المركّز إلى الشجرة كاملة', 'Exit branch focus back to full tree')
              : tr('نمای متمرکز روی شاخه عضو انتخاب‌شده (مناسب برای شجره‌نامه‌های بزرگ)', 'التركيز على فرع العضو المحدد (مناسب للأشجار الكبيرة)', 'Focus on selected member branch (ideal for large trees)')
          }
          className={`flex sm:hidden w-11 h-11 p-0 active:scale-95 rounded-xl border transition-all cursor-pointer items-center justify-center shrink-0 ${
            focusedBranchRootId
              ? 'bg-[#9A6B2F] text-white border-[#7A521E]'
              : 'bg-white/90 dark:bg-slate-800 hover:bg-stone-100 dark:hover:bg-slate-700 border-stone-200/80 dark:border-slate-700 text-stone-800 dark:text-slate-200'
          }`}
          id="btn-dock-toggle-focus-branch"
        >
          <Crosshair className={`w-4 h-4 ${focusedBranchRootId ? 'text-white' : 'text-[#9A6B2F] dark:text-amber-400'} shrink-0`} />
        </button>

        {/* Columnar Generation Browser (Miller Columns) Button (direct on mobile, inside More Tools menu on desktop) */}
        {canShowMillerBrowser && (
          <button
            type="button"
            onClick={() => setShowMillerModal(true)}
            title={tr('مرورگر ستونی نسل‌ها (ستون‌های پشت‌سرهم، مناسب موبایل)', 'متصفح الأجيال العمودي (أعمدة متتالية، مناسب للجوال)', 'Columnar Generation Browser (side-by-side columns, mobile-friendly)')}
            className={`flex sm:hidden h-11 px-2.5 active:scale-95 rounded-xl border transition-all cursor-pointer items-center justify-center gap-1.5 shrink-0 text-[11px] font-bold ${
              showMillerModal
                ? 'bg-[#1B4332] text-white border-[#143326]'
                : 'bg-white/90 dark:bg-slate-800 hover:bg-stone-100 dark:hover:bg-slate-700 border-stone-200/80 dark:border-slate-700 text-stone-800 dark:text-slate-200'
            }`}
            id="btn-dock-miller-columns"
          >
            <Columns3 className={`w-3.5 h-3.5 ${showMillerModal ? 'text-amber-200' : 'text-[#1B4332] dark:text-emerald-400'} shrink-0`} />
            <span>{tr('مرور ستونی', 'أعمدة الأجيال', 'Columns')}</span>
          </button>
        )}

        {/* Quick-Peek Popover Toggle (direct on mobile, inside More Tools menu on desktop) */}
        <button
          onClick={() => setQuickPeekEnabled(!quickPeekEnabled)}
          title={
            quickPeekEnabled
              ? tr('پیش‌نمایش سریع کارتی: فعال (برای غیرفعال کردن کلیک کنید)', 'المعاينة السريعة للبطاقة: مفعّلة (انقر للتعطيل)', 'Card Quick-Peek hover popover: Enabled (click to disable)')
              : tr('پیش‌نمایش سریع کارتی: غیرفعال (برای فعال کردن کلیک کنید)', 'المعاينة السريعة للبطاقة: معطّلة (انقر للتفعيل)', 'Card Quick-Peek hover popover: Disabled (click to enable)')
          }
          className={`flex sm:hidden w-9 h-9 p-0 active:scale-95 rounded-xl border transition-all cursor-pointer shadow-2xs items-center justify-center shrink-0 ${
            quickPeekEnabled
              ? 'bg-amber-100 border-amber-400 text-amber-900 font-bold'
              : 'bg-white hover:bg-natural-footer/50 border-natural-border/60 text-natural-sub'
          }`}
          id="btn-toggle-quick-peek"
        >
          <Sparkles className={`w-4 h-4 ${quickPeekEnabled ? 'text-amber-700' : 'text-natural-sub'} shrink-0`} />
        </button>

        {/* Direct WhatsApp Message to Admin (direct on mobile, inside More Tools menu on desktop) */}
        {featuresVisibility?.showWhatsappAdminContact !== false && (
          <a
            href={`https://api.whatsapp.com/send?phone=${(adminWhatsApp || '989177144910').replace(/[^0-9]/g, '').replace(/^00/, '').replace(/^0/, '98')}&text=${encodeURIComponent(
              tr(
                'سلام جناب مدیر، پیام مستقیم از نمای شجره‌نامه خانوادگی صدیقی.',
                'مرحبًا حضرة المدير، رسالة مباشرة من عرض شجرة عائلة صديقي.',
                'Hello Admin, direct message from the Seddiqi Family Tree view.'
              )
            )}`}
            target="_blank"
            rel="noopener noreferrer"
            title={tr(
              `ارسال پیام مستقیم به مدیر در واتساپ (${adminWhatsApp || '00989177144910'})`,
              `إرسال رسالة مباشرة إلى المدير عبر واتساب (${adminWhatsApp || '00989177144910'})`,
              `Send direct WhatsApp message to admin (${adminWhatsApp || '00989177144910'})`
            )}
            className="flex sm:hidden w-9 h-9 p-0 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 active:scale-95 rounded-xl border border-emerald-300 transition-all cursor-pointer shadow-2xs items-center justify-center shrink-0"
            id="btn-tree-quick-whatsapp"
          >
            <MessageCircle className="w-4 h-4 text-emerald-600 shrink-0" />
          </a>
        )}

        {/* Subtle divider on desktop */}
        <div className="hidden sm:block w-px h-5 bg-stone-300/80 dark:bg-white/15 mx-0.5 shrink-0" />

        {/* Desktop Compact "More Tools" Popover Menu (keeps all secondary actions one click away without cluttering the dock) */}
        <div className="hidden sm:block relative shrink-0" ref={dockToolsMenuRef}>
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setIsControlPanelOpen(false);
              setIsDockToolsMenuOpen((prev) => !prev);
            }}
            title={tr('ابزارهای بیشتر درختواره', 'أدوات إضافية للشجرة', 'More tree tools')}
            aria-expanded={isDockToolsMenuOpen}
            className={`relative h-9 px-2.5 rounded-xl border transition-all cursor-pointer flex items-center justify-center gap-1.5 shrink-0 active:scale-95 text-[11px] font-bold ${
              isDockToolsMenuOpen || Boolean(focusedBranchRootId)
                ? 'bg-[#1B4332] text-white border-[#143326]'
                : 'bg-white/90 dark:bg-slate-800 hover:bg-stone-100 dark:hover:bg-slate-700 border-stone-200/80 dark:border-slate-700 text-stone-800 dark:text-slate-100'
            }`}
            id="btn-dock-desktop-more-tools"
          >
            <MoreHorizontal className="w-4 h-4 shrink-0" />
            <span>{tr('ابزارها', 'الأدوات', 'Tools')}</span>
            {(Boolean(focusedBranchRootId) || isEffectiveLite) && (
              <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-amber-500 ring-2 ring-white dark:ring-slate-900" />
            )}
          </button>

          {isDockToolsMenuOpen && (
            <div
              id="dock-desktop-more-tools-menu"
              dir={dir}
              onClick={(e) => e.stopPropagation()}
              className={`absolute bottom-full mb-2.5 ${isRtl ? 'left-0' : 'right-0'} w-72 bg-white/95 dark:bg-slate-900/95 backdrop-blur-2xl border border-stone-200/90 dark:border-slate-700 rounded-2xl shadow-[0_20px_50px_rgba(18,46,35,0.22)] p-2 z-50 animate-in fade-in slide-in-from-bottom-2 duration-150 ${isRtl ? 'text-right' : 'text-left'}`}
            >
              {/* View & Display group */}
              <div className="px-2 pt-1 pb-1.5 text-[10px] font-black text-stone-500 dark:text-slate-400">
                {tr('نمایش و ناوبری', 'العرض والتنقل', 'View & Navigation')}
              </div>
              <div className="space-y-0.5">
                {featuresVisibility?.showTraditionalLeafTree && onOpenTraditionalLeafTree && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsDockToolsMenuOpen(false);
                      onOpenTraditionalLeafTree(selectedMemberId || undefined);
                    }}
                    className="w-full px-2.5 py-2 rounded-xl hover:bg-stone-100 dark:hover:bg-slate-800 flex items-center gap-2.5 text-xs font-bold text-stone-800 dark:text-slate-100 transition-colors cursor-pointer"
                    id="menu-dock-traditional-leaf-tree"
                  >
                    <Trees className="w-4 h-4 text-[#1B4332] dark:text-emerald-400 shrink-0" />
                    <span className="truncate">{tr('شجره‌نامه درختی سنتی', 'شجرة العائلة التراثية', 'Traditional Leaf Tree')}</span>
                  </button>
                )}

                {canShowMillerBrowser && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsDockToolsMenuOpen(false);
                      setShowMillerModal(true);
                    }}
                    className="w-full px-2.5 py-2 rounded-xl hover:bg-stone-100 dark:hover:bg-slate-800 flex items-center gap-2.5 text-xs font-bold text-stone-800 dark:text-slate-100 transition-colors cursor-pointer"
                    id="menu-dock-miller-columns"
                  >
                    <Columns3 className="w-4 h-4 text-[#1B4332] dark:text-emerald-400 shrink-0" />
                    <span className="truncate">{tr('مرور ستونی نسل‌ها', 'متصفح الأجيال العمودي', 'Columnar Browser')}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    if (focusedBranchRootId) {
                      setFocusedBranchRootId(null);
                    } else {
                      const targetFocus = selectedMemberId || targetFocalId;
                      if (targetFocus && members[targetFocus]) {
                        setFocusedBranchRootId(targetFocus);
                      }
                    }
                    setIsDockToolsMenuOpen(false);
                  }}
                  className="w-full px-2.5 py-2 rounded-xl hover:bg-stone-100 dark:hover:bg-slate-800 flex items-center justify-between gap-2 text-xs font-bold text-stone-800 dark:text-slate-100 transition-colors cursor-pointer"
                  id="menu-dock-focus-branch"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Crosshair className="w-4 h-4 text-[#9A6B2F] dark:text-amber-400 shrink-0" />
                    <span className="truncate">{tr('تمرکز روی شاخه انتخابی', 'التركيز على الفرع المحدد', 'Focus Selected Branch')}</span>
                  </span>
                  {focusedBranchRootId && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 shrink-0">
                      {tr('فعال', 'مفعّل', 'On')}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setTreeOrientation(treeOrientation === 'vertical' ? 'horizontal' : 'vertical');
                  }}
                  className="w-full px-2.5 py-2 rounded-xl hover:bg-stone-100 dark:hover:bg-slate-800 flex items-center justify-between gap-2 text-xs font-bold text-stone-800 dark:text-slate-100 transition-colors cursor-pointer"
                  id="menu-dock-orientation"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    {treeOrientation === 'vertical' ? (
                      <MoveHorizontal className="w-4 h-4 text-[#9A6B2F] dark:text-amber-400 shrink-0" />
                    ) : (
                      <MoveVertical className="w-4 h-4 text-[#1B4332] dark:text-emerald-400 shrink-0" />
                    )}
                    <span className="truncate">{tr('جهت نمودار', 'اتجاه المخطط', 'Tree Orientation')}</span>
                  </span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-stone-100 dark:bg-slate-800 text-stone-600 dark:text-slate-300 shrink-0">
                    {treeOrientation === 'vertical' ? tr('عمودی', 'عمودي', 'Vertical') : tr('افقی', 'أفقي', 'Horizontal')}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const sizes: ('small' | 'medium' | 'large' | 'extralarge')[] = ['small', 'medium', 'large', 'extralarge'];
                    const nextSize = sizes[(sizes.indexOf(effectiveCardFontSize as any) + 1) % sizes.length];
                    handleSetCardFontSize(nextSize);
                  }}
                  className="w-full px-2.5 py-2 rounded-xl hover:bg-stone-100 dark:hover:bg-slate-800 flex items-center justify-between gap-2 text-xs font-bold text-stone-800 dark:text-slate-100 transition-colors cursor-pointer"
                  id="menu-dock-font-size"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Type className="w-4 h-4 text-[#1B4332] dark:text-emerald-400 shrink-0" />
                    <span className="truncate">{tr('اندازه قلم کارت‌ها', 'حجم خط البطاقات', 'Card Font Size')}</span>
                  </span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-stone-100 dark:bg-slate-800 text-[#1B4332] dark:text-emerald-300 shrink-0">
                    {effectiveCardFontSize === 'small' ? tr('ریز', 'صغير', 'XS') :
                     effectiveCardFontSize === 'large' ? tr('درشت', 'كبير', 'LG') :
                     effectiveCardFontSize === 'extralarge' ? tr('خیلی‌درشت', 'كبير جدًا', 'XL') : tr('عادی', 'عادي', 'MD')}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setQuickPeekEnabled(!quickPeekEnabled)}
                  className="w-full px-2.5 py-2 rounded-xl hover:bg-stone-100 dark:hover:bg-slate-800 flex items-center justify-between gap-2 text-xs font-bold text-stone-800 dark:text-slate-100 transition-colors cursor-pointer"
                  id="menu-dock-quick-peek"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span className="truncate">{tr('پیش‌نمایش سریع کارتی', 'المعاينة السريعة للبطاقة', 'Card Quick-Peek')}</span>
                  </span>
                  <span className={`text-[10px] px-1.5 py-0.5 rounded-md shrink-0 ${quickPeekEnabled ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200' : 'bg-stone-100 dark:bg-slate-800 text-stone-500 dark:text-slate-400'}`}>
                    {quickPeekEnabled ? tr('فعال', 'مفعّل', 'On') : tr('خاموش', 'متوقف', 'Off')}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={toggleLiteMode}
                  className="w-full px-2.5 py-2 rounded-xl hover:bg-stone-100 dark:hover:bg-slate-800 flex items-center justify-between gap-2 text-xs font-bold text-stone-800 dark:text-slate-100 transition-colors cursor-pointer"
                  id="menu-dock-lite-mode"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Zap className="w-4 h-4 text-[#9A6B2F] dark:text-amber-400 shrink-0" />
                    <span className="truncate">{tr('حالت سبک و سریع', 'الوضع الخفيف السريع', 'Fast Lite Mode')}</span>
                  </span>
                  <span className={`text-[10px] px-1.5 py-0.5 rounded-md shrink-0 ${isEffectiveLite ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200' : 'bg-stone-100 dark:bg-slate-800 text-stone-500 dark:text-slate-400'}`}>
                    {isEffectiveLite ? tr('فعال', 'مفعّل', 'On') : tr('خاموش', 'متوقف', 'Off')}
                  </span>
                </button>
              </div>

              <div className="my-1.5 border-t border-stone-200/70 dark:border-slate-700/80" />

              {/* Export & Sharing group */}
              <div className="px-2 pb-1.5 text-[10px] font-black text-stone-500 dark:text-slate-400">
                {tr('خروجی و امکانات', 'التصدير والميزات', 'Export & Features')}
              </div>
              <div className="space-y-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setIsDockToolsMenuOpen(false);
                    setShowPrintPreviewModal(true);
                  }}
                  className="w-full px-2.5 py-2 rounded-xl hover:bg-stone-100 dark:hover:bg-slate-800 flex items-center gap-2.5 text-xs font-bold text-stone-800 dark:text-slate-100 transition-colors cursor-pointer"
                  id="menu-dock-print-preview"
                >
                  <Award className="w-4 h-4 text-[#9A6B2F] dark:text-amber-400 shrink-0" />
                  <span className="truncate">{tr('مشاهده و دریافت نسب‌نامه', 'عرض وتحميل شجرة النسب', 'View & Export Lineage')}</span>
                </button>

                {featuresVisibility?.showDigitalHeritageCard !== false && onOpenHeritageCard && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsDockToolsMenuOpen(false);
                      onOpenHeritageCard(selectedMemberId || undefined);
                    }}
                    className="w-full px-2.5 py-2 rounded-xl hover:bg-stone-100 dark:hover:bg-slate-800 flex items-center gap-2.5 text-xs font-bold text-stone-800 dark:text-slate-100 transition-colors cursor-pointer"
                    id="menu-dock-heritage-card"
                  >
                    <QrCode className="w-4 h-4 text-[#1B4332] dark:text-emerald-400 shrink-0" />
                    <span className="truncate">{tr('شناسنامه دیجیتال و QR', 'بطاقة الهوية الرقمية و QR', 'Digital Heritage Card')}</span>
                  </button>
                )}

                {featuresVisibility?.showFacialResemblance !== false && onOpenFacialResemblance && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsDockToolsMenuOpen(false);
                      onOpenFacialResemblance(selectedMemberId || undefined);
                    }}
                    className="w-full px-2.5 py-2 rounded-xl hover:bg-stone-100 dark:hover:bg-slate-800 flex items-center gap-2.5 text-xs font-bold text-stone-800 dark:text-slate-100 transition-colors cursor-pointer"
                    id="menu-dock-facial-resemblance"
                  >
                    <Camera className="w-4 h-4 text-[#1B4332] dark:text-emerald-400 shrink-0" />
                    <span className="truncate">{tr('آلبوم چهره‌شناسی', 'ألبوم ملامح الوجوه', 'Facial Resemblance')}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setIsDockToolsMenuOpen(false);
                    handleShareTree();
                  }}
                  className="w-full px-2.5 py-2 rounded-xl hover:bg-stone-100 dark:hover:bg-slate-800 flex items-center gap-2.5 text-xs font-bold text-stone-800 dark:text-slate-100 transition-colors cursor-pointer"
                  id="menu-dock-share-tree"
                >
                  <Share2 className="w-4 h-4 text-[#9A6B2F] dark:text-amber-400 shrink-0" />
                  <span className="truncate">{tr('اشتراک‌گذاری لینک شجره‌نامه', 'مشاركة رابط الشجرة', 'Share Tree Link')}</span>
                </button>

                {featuresVisibility?.showWhatsappAdminContact !== false && (
                  <a
                    href={`https://api.whatsapp.com/send?phone=${(adminWhatsApp || '989177144910').replace(/[^0-9]/g, '').replace(/^00/, '').replace(/^0/, '98')}&text=${encodeURIComponent(
                      tr(
                        'سلام جناب مدیر، پیام مستقیم از نمای شجره‌نامه خانوادگی صدیقی.',
                        'مرحبًا حضرة المدير، رسالة مباشرة من عرض شجرة عائلة صديقي.',
                        'Hello Admin, direct message from the Seddiqi Family Tree view.'
                      )
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setIsDockToolsMenuOpen(false)}
                    className="w-full px-2.5 py-2 rounded-xl hover:bg-emerald-50 dark:hover:bg-emerald-950/40 flex items-center gap-2.5 text-xs font-bold text-emerald-800 dark:text-emerald-300 transition-colors cursor-pointer"
                    id="menu-dock-whatsapp-admin"
                  >
                    <MessageCircle className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span className="truncate">{tr('پیام به مدیر (واتساپ)', 'رسالة إلى المدير (واتساب)', 'Message Admin (WhatsApp)')}</span>
                  </a>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Unified Tree Control Panel Settings Button */}
        <div className="relative print-hide shrink-0" id="unified-tree-control-container">
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setIsDockToolsMenuOpen(false);
              setIsControlPanelOpen((prev) => !prev);
            }}
            title={tr('تنظیمات، شخصی‌سازی و طرح‌های گرافیکی شجره‌نامه', 'إعدادات وتخصيص وتصاميم شجرة العائلة', 'Tree settings, customization & visual themes')}
            className={`w-9 h-9 p-0 bg-white dark:bg-slate-800 hover:bg-natural-footer/50 dark:hover:bg-slate-700 border rounded-xl shadow-2xs transition-all active:scale-95 flex items-center justify-center cursor-pointer shrink-0 ${
              isControlPanelOpen || filterType !== 'all' || highlightedGenIndex !== null || showLineagePanel
                ? 'border-primary ring-2 ring-primary/20 bg-primary/10 font-bold text-primary'
                : 'border-natural-border/60 dark:border-slate-700 text-natural-dark dark:text-slate-100'
            }`}
            id="btn-toggle-unified-control-panel"
          >
            <Sliders className="w-4 h-4 text-primary" />
            {(filterType !== 'all' || highlightedGenIndex !== null || showLineagePanel) && (
              <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-amber-500 animate-pulse"></span>
            )}
          </button>
        </div>
      </div>
      )}

      {/* Upward Settings Modal (Clean centered modal visible on both computer & mobile) */}
      {isControlPanelOpen && (
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-6 bg-black/60 backdrop-blur-xs pointer-events-auto animate-in fade-in duration-200"
          onClick={() => setIsControlPanelOpen(false)}
          id="control-panel-modal-overlay"
        >
          <div
            className={`bg-white/86 dark:bg-slate-900/84 backdrop-blur-2xl border border-white/80 dark:border-white/12 rounded-3xl p-4 sm:p-5 shadow-[0_24px_64px_rgba(18,46,35,0.22)] z-50 ${isRtl ? 'text-right' : 'text-left'} w-full max-w-lg flex flex-col gap-3.5 transition-all animate-in zoom-in-95 duration-200 max-h-[85vh] sm:max-h-[80vh] overflow-y-auto pointer-events-auto my-auto`}
            id="generation-management-dropdown"
            dir={dir}
            onClick={(e) => e.stopPropagation()}
          >
              {/* Header Info & Tabs */}
              <div className="border-b border-natural-border/60 pb-3 space-y-2.5">
                <div className="flex justify-between items-center">
                  <div className="flex items-center gap-1.5 font-black text-natural-dark text-xs sm:text-sm">
                    <Sliders className="w-4 h-4 text-primary" />
                    <span>{tr('پنل جامع تنظیمات شجره‌نامه', 'لوحة إعدادات شجرة العائلة الشاملة', 'Family Tree Settings Panel')}</span>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setIsControlPanelOpen(false);
                    }}
                    className="p-1.5 text-natural-sub hover:text-natural-dark rounded-xl hover:bg-natural-footer/80 transition-colors cursor-pointer"
                    id="btn-close-unified-control-panel"
                    title={tr('بستن پنل تنظیمات', 'إغلاق لوحة الإعدادات', 'Close settings panel')}
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Navigation Tabs inside Modal */}
                <div className="grid grid-cols-3 gap-1 bg-natural-footer/40 p-1 rounded-xl border border-natural-border/50 text-[11px] font-bold">
                  <button
                    onClick={() => setControlTab('gen')}
                    className={`py-1.5 px-1 rounded-lg transition-all flex items-center justify-center gap-1 cursor-pointer ${
                      controlTab === 'gen'
                        ? 'bg-white text-primary border border-natural-border/40 shadow-xs font-black'
                        : 'text-natural-sub hover:text-natural-dark'
                    }`}
                  >
                    <Award className="w-3.5 h-3.5 text-amber-600" />
                    <span>{tr('شجره کامل', 'النسب الكامل', 'Full Lineage')}</span>
                  </button>
                  <button
                    onClick={() => setControlTab('art')}
                    className={`py-1.5 px-1 rounded-lg transition-all flex items-center justify-center gap-1 cursor-pointer ${
                      controlTab === 'art'
                        ? 'bg-white text-primary border border-natural-border/40 shadow-xs font-black'
                        : 'text-natural-sub hover:text-natural-dark'
                    }`}
                  >
                    <Palette className="w-3.5 h-3.5" />
                    <span>{tr('گرافیک', 'المظهر', 'Appearance')}</span>
                  </button>
                  <button
                    onClick={() => setControlTab('tools')}
                    className={`py-1.5 px-1 rounded-lg transition-all flex items-center justify-center gap-1 cursor-pointer ${
                      controlTab === 'tools'
                        ? 'bg-white text-primary border border-natural-border/40 shadow-xs font-black'
                        : 'text-natural-sub hover:text-natural-dark'
                    }`}
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>{tr('خروجی و چاپ', 'الطباعة والتصدير', 'Print & Export')}</span>
                  </button>
                </div>
              </div>

              {/* TAB 1: FULL ANCESTRY & GENERATIONS */}
              {controlTab === 'gen' && (
                <div className="space-y-2.5 animate-in fade-in duration-200">
                  {/* Summary bar */}
                  <div className="p-2.5 bg-amber-50/60 rounded-2xl border border-amber-200/80 flex items-center justify-between text-xs">
                    <span className="text-amber-900 font-bold text-[11px]">
                      {tr('عمق کلی شجره‌نامه:', 'العمق الإجمالي للشجرة:', 'Total Tree Depth:')}
                    </span>
                    <span className="font-extrabold text-amber-950 font-mono">
                      {tr(
                        `${fmtDigits(treeDepth)} نسل (${fmtDigits(nodes.length)} عضو)`,
                        `${fmtDigits(treeDepth)} أجيال (${fmtDigits(nodes.length)} عضوًا)`,
                        `${fmtDigits(treeDepth)} gens (${fmtDigits(nodes.length)} members)`
                      )}
                    </span>
                  </div>

                  {/* Accordion 1: Lineage Section */}
                  <div className="border border-natural-border/70 rounded-2xl overflow-hidden bg-white shadow-2xs transition-all">
                    <button
                      type="button"
                      onClick={() => toggleSection('lineage')}
                      className="w-full p-2.5 bg-natural-footer/30 hover:bg-natural-footer/50 transition-colors flex items-center justify-between cursor-pointer select-none"
                      id="btn-accordion-lineage"
                    >
                      <div className="flex items-center gap-1.5 font-black text-natural-dark text-xs">
                        <Award className="w-4 h-4 text-amber-700" />
                        <span>{tr('شجره کامل تا نسل اول (نیاکانی)', 'النسب الكامل حتى الجيل الأول (الأجداد)', 'Full Lineage to Root Ancestor')}</span>
                        {lineageChain.length > 0 && (
                          <span className="text-[10px] bg-amber-100 text-amber-900 border border-amber-300 px-2 py-0.5 rounded-full font-bold">
                            {tr(`${fmtDigits(lineageChain.length)} نسل`, `${fmtDigits(lineageChain.length)} جيل`, `${fmtDigits(lineageChain.length)} gens`)}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1 text-natural-sub">
                        {openSections['lineage'] ? (
                          <ChevronUp className="w-4 h-4 text-primary" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-natural-sub" />
                        )}
                      </div>
                    </button>

                    {openSections['lineage'] && (
                      <div className="p-3 border-t border-natural-border/40 space-y-3 bg-amber-50/30 animate-in fade-in duration-150">
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-amber-900 block">
                            {tr('انتخاب شخص برای نمایش شجره:', 'اختر شخصًا لعرض سلسله نسبه:', 'Select a member to trace lineage:')}
                          </label>
                          <select
                            onChange={(e) => {
                              if (e.target.value) onSelectMember(e.target.value);
                            }}
                            value={selectedMemberId || ''}
                            className="w-full px-2.5 py-1.5 bg-white border border-amber-300 rounded-xl text-xs text-natural-dark font-bold focus:outline-none focus:ring-2 focus:ring-amber-500 cursor-pointer shadow-2xs"
                            id="select-member-settings-lineage"
                          >
                            <option value="" disabled>{tr('یک شخص را انتخاب کنید...', 'اختر شخصًا...', 'Choose a member...')}</option>
                            {Object.values(members).map((m) => (
                              <option key={m.id} value={m.id}>
                                {formatMemberNameWithFather(m, members, {
                                  showBirthYear: true,
                                  fallbackIfNoFather: tr('(ریشه تبار)', '(أصل النسب)', '(Root Ancestor)'),
                                  lang: language,
                                  isProtectedFemale: isMemberPrivacyMasked(m),
                                  isMaternalOutsideMother: !isPrivacyUnlocked && isMotherWithOutsideSpouse(m, members),
                                })}
                              </option>
                            ))}
                          </select>
                        </div>

                        {selectedMemberId && members[selectedMemberId] && lineageChain.length > 0 ? (
                          <div className="space-y-2 pt-1">
                            <button
                              type="button"
                              onClick={() => setShowLineagePanel(!showLineagePanel)}
                              className={`w-full py-2 px-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-between border ${
                                showLineagePanel
                                  ? 'bg-amber-800 text-white border-amber-900 shadow-xs'
                                  : 'bg-white hover:bg-amber-100/60 border-amber-300 text-amber-950'
                              }`}
                              id="btn-toggle-lineage-canvas-highlight"
                            >
                              <span className="flex items-center gap-1.5">
                                <Award className={`w-3.5 h-3.5 ${showLineagePanel ? 'text-white' : 'text-amber-700'}`} />
                                <span>{showLineagePanel ? tr('پنهان‌سازی نسب‌نامه', 'إخفاء شجرة النسب', 'Hide Lineage Panel') : tr('نمایش نسب‌نامه', 'عرض شجرة النسب', 'Show Lineage Panel')}</span>
                              </span>
                              <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                                showLineagePanel ? 'bg-white/20 text-white' : 'bg-amber-200/60 text-amber-900'
                              }`}>
                                {showLineagePanel ? tr('فعال', 'مفعّل', 'On') : tr('غیرفعال', 'معطّل', 'Off')}
                              </span>
                            </button>
                          </div>
                        ) : (
                          <div className="p-2.5 bg-white/80 border border-amber-200 rounded-xl text-center text-amber-900 text-xs">
                            <p className="font-medium">
                              {tr(
                                'هیچ شخصی انتخاب نشده است. لطفا از کادر بالا یک فرد را انتخاب کنید.',
                                'لم يتم تحديد أي شخص. يرجى اختيار فرد من القائمة أعلاه.',
                                'No member selected. Please choose a person above.'
                              )}
                            </p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Accordion 2: Hidden Members Section */}
                  <div className="border border-natural-border/70 rounded-2xl overflow-hidden bg-white shadow-2xs transition-all">
                    <button
                      type="button"
                      onClick={() => toggleSection('hiddenMembers')}
                      className="w-full p-2.5 bg-natural-footer/30 hover:bg-natural-footer/50 transition-colors flex items-center justify-between cursor-pointer select-none"
                      id="btn-accordion-hidden-members"
                    >
                      <div className="flex items-center gap-1.5 font-black text-natural-dark text-xs">
                        <EyeOff className="w-4 h-4 text-slate-700" />
                        <span>{tr('مدیریت مخفی‌سازی و نمایش اعضا', 'إدارة إخفاء وإظهار الأعضاء', 'Hide & Show Members Manager')}</span>
                        {customHiddenMemberIds.size > 0 && (
                          <span className="text-[10px] bg-amber-100 border border-amber-300 text-amber-900 px-2 py-0.5 rounded-full font-bold">
                            {tr(`${fmtDigits(customHiddenMemberIds.size)} مخفی`, `${fmtDigits(customHiddenMemberIds.size)} مخفي`, `${fmtDigits(customHiddenMemberIds.size)} hidden`)}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1 text-natural-sub">
                        {openSections['hiddenMembers'] ? (
                          <ChevronUp className="w-4 h-4 text-primary" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-natural-sub" />
                        )}
                      </div>
                    </button>

                    {openSections['hiddenMembers'] && (
                      <div className="p-3 border-t border-natural-border/40 space-y-2.5 bg-white animate-in fade-in duration-150">
                        <div className="grid grid-cols-2 gap-1 bg-natural-footer/40 p-1 rounded-xl border border-natural-border/50 text-xs">
                          <button
                            type="button"
                            onClick={() => setHiddenTabMode('solo')}
                            className={`py-1 px-2 rounded-lg font-bold text-[11px] transition-all cursor-pointer ${
                              hiddenTabMode === 'solo'
                                ? 'bg-amber-600 text-white shadow-2xs'
                                : 'text-natural-sub hover:text-natural-dark'
                            }`}
                          >
                            {tr(
                              `اعضا به تفکیک نسل (${fmtDigits(soloGenMemberIds.size)})`,
                              `الأعضاء حسب الجيل (${fmtDigits(soloGenMemberIds.size)})`,
                              `Members by Gen (${fmtDigits(soloGenMemberIds.size)})`
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setHiddenTabMode('all')}
                            className={`py-1 px-2 rounded-lg font-bold text-[11px] transition-all cursor-pointer ${
                              hiddenTabMode === 'all'
                                ? 'bg-amber-600 text-white shadow-2xs'
                                : 'text-natural-sub hover:text-natural-dark'
                            }`}
                          >
                            {tr(
                              `همه مخفی‌شده‌ها (${fmtDigits(customHiddenMemberIds.size)})`,
                              `جميع المخفيين (${fmtDigits(customHiddenMemberIds.size)})`,
                              `All Hidden (${fmtDigits(customHiddenMemberIds.size)})`
                            )}
                          </button>
                        </div>

                        {hiddenTabMode === 'solo' ? (
                          <>
                            <p className="text-[10px] text-natural-sub leading-relaxed">
                              {tr(
                                'نسل‌های ۲ تا ۱۳، ۱۶ تا ۲۰ و ۲۳ تا ۳۲ به صورت پیش‌فرض مخفی می‌باشند.',
                                'الأجيال ٢ إلى ١٣، و١٦ إلى ٢٠، و٢٣ إلى ٣٢ مخفية افتراضيًا.',
                                `Generations ${fmtDigits('2-13, 16-20 & 23-32')} are hidden by default.`
                              )}
                            </p>

                            {soloGenMemberIds.size > 0 && (
                              <div className="flex flex-col gap-1.5">
                                <button
                                  type="button"
                                  onClick={applyDefaultSoloHideRanges}
                                  className="w-full py-1.5 px-2 bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 rounded-xl text-[11px] font-bold transition-all cursor-pointer flex items-center justify-center gap-1 shadow-2xs"
                                  title={tr(
                                    'بازنشانی به الگوی پیش‌فرض (مخفی‌سازی نسل‌های ۲-۱۳، ۱۶-۲۰، ۲۳-۳۲)',
                                    'إعادة الضبط إلى النمط الافتراضي (إخفاء الأجيال ٢-١٣، ١٦-٢٠، ٢٣-٣٢)',
                                    'Reset to default pattern (hide gens 2-13, 16-20, 23-32)'
                                  )}
                                  id="btn-apply-default-solo-ranges"
                                >
                                  <EyeOff className="w-3.5 h-3.5 text-amber-700" />
                                  <span>{tr('الگوی پیش‌فرض (۲-۱۳، ۱۶-۲۰، ۲۳-۳۲)', 'النمط الافتراضي (٢-١٣، ١٦-٢٠، ٢٣-٣٢)', 'Default Pattern (2-13, 16-20, 23-32)')}</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={toggleHideAllSoloGenerations}
                                  className={`w-full py-1.5 px-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-between border ${
                                    isAllSoloHidden
                                      ? 'bg-slate-800 text-white border-slate-900 shadow-xs'
                                      : 'bg-natural-footer/20 hover:bg-natural-footer/50 border-natural-border/60 text-natural-dark'
                                  }`}
                                  id="btn-toggle-all-solo-gen"
                                >
                                  <span className="flex items-center gap-1.5">
                                    <EyeOff className="w-3.5 h-3.5" />
                                    <span>
                                      {isAllSoloHidden
                                        ? tr('آشکارسازی همه اعضای این بخش', 'إظهار جميع أعضاء هذا القسم', 'Show all in this section')
                                        : tr('مخفی‌سازی همه اعضای این بخش', 'إخفاء جميع أعضاء هذا القسم', 'Hide all in this section')}
                                    </span>
                                  </span>
                                  <span className="text-[10px] opacity-80">
                                    {isAllSoloHidden
                                      ? tr('همه مخفی', 'الكل مخفي', 'All hidden')
                                      : tr('نمایان/مخلوط', 'ظاهر / مختلط', 'Visible/Mixed')}
                                  </span>
                                </button>
                              </div>
                            )}

                            {sortedSoloMemberItems.length > 0 ? (
                              <div className="space-y-1.5 max-h-44 overflow-y-auto pr-0.5" id="solo-gen-members-list">
                                {sortedSoloMemberItems.map((item, idx) => {
                                  const mId = item.id;
                                  const m = item.member;
                                  const isHidden = customHiddenMemberIds.has(mId);
                                  const genNum = item.genNum;
                                  const isDefaultRange = item.isDefaultRange;
                                  const isProtected = isMemberPrivacyMasked(m);
                                  const isOutsideMother = !isPrivacyUnlocked && isMotherWithOutsideSpouse(m, members);
                                  const mDisplay = getLocalizedMemberFullName(m, language, {
                                    isProtectedFemale: isProtected,
                                    isMaternalOutsideMother: isOutsideMother,
                                  });

                                  return (
                                    <div
                                      key={`solo_${mId}_${idx}`}
                                      className={`p-1.5 px-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 transition-colors ${
                                        isHidden
                                          ? 'bg-slate-100/80 border-slate-300 text-slate-500'
                                          : 'bg-white border-natural-border/60 text-natural-dark'
                                      }`}
                                    >
                                      <div className="flex items-center gap-1.5 truncate min-w-0">
                                        <span className="text-[10px] font-bold text-natural-sub shrink-0">
                                          {t('canvas.generationLabel', { n: fmtDigits(genNum) })}:
                                        </span>
                                        <span className={`font-bold truncate ${isHidden ? 'line-through opacity-70' : ''}`}>
                                          {mDisplay}
                                        </span>
                                        {isDefaultRange && (
                                          <span className="text-[9px] px-1.5 py-0.2 rounded-md bg-amber-100/70 text-amber-800 font-bold shrink-0">
                                            {tr('پیش‌فرض', 'افتراضي', 'Default')}
                                          </span>
                                        )}
                                      </div>

                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (isHidden) unhideMember(mId);
                                          else hideMember(mId);
                                        }}
                                        className={`px-2 py-0.5 rounded-lg text-[10px] font-bold transition-colors cursor-pointer flex items-center gap-1 shrink-0 ${
                                          isHidden
                                            ? 'bg-amber-600 hover:bg-amber-700 text-white shadow-2xs'
                                            : 'bg-natural-footer hover:bg-slate-200 text-natural-sub hover:text-natural-dark border border-natural-border/50'
                                        }`}
                                      >
                                        {isHidden ? (
                                          <>
                                            <Eye className="w-3 h-3 text-white" />
                                            <span>{tr('آشکارسازی', 'إظهار', 'Show')}</span>
                                          </>
                                        ) : (
                                          <>
                                            <EyeOff className="w-3 h-3 text-slate-600" />
                                            <span>{tr('مخفی‌سازی', 'إخفاء', 'Hide')}</span>
                                          </>
                                        )}
                                      </button>
                                    </div>
                                  );
                                })}
                              </div>
                            ) : (
                              <div className="p-2 bg-natural-footer/20 border border-natural-border/50 rounded-xl text-center text-[10px] text-natural-sub">
                                {tr(
                                  'در این شجره‌نامه، هیچ عضوی در این بخش یافت نشد.',
                                  'لم يتم العثور على أي عضو في هذا القسم من الشجرة.',
                                  'No members found in this section.'
                                )}
                              </div>
                            )}
                          </>
                        ) : (
                          <div className="space-y-1.5">
                            {allHiddenMemberItems.length > 0 ? (
                              <>
                                <div className="flex items-center justify-between pb-1">
                                  <span className="text-[10px] text-natural-sub">
                                    {tr('لیست کامل افراد مخفی در تمام نسل‌ها', 'القائمة الكاملة للأشخاص المخفيين في جميع الأجيال', 'Full list of hidden members across all generations')}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={unhideAllMembers}
                                    className="px-2 py-0.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-[10px] font-bold transition-colors cursor-pointer flex items-center gap-1"
                                  >
                                    <Eye className="w-3 h-3" />
                                    <span>{tr('آشکارسازی همه', 'إظهار الكل', 'Show All')}</span>
                                  </button>
                                </div>
                                <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
                                  {allHiddenMemberItems.map((item, idx) => {
                                    const isProtected = isMemberPrivacyMasked(item.member);
                                    const isOutsideMother = !isPrivacyUnlocked && isMotherWithOutsideSpouse(item.member, members);
                                    const itemDisplay = getLocalizedMemberFullName(item.member, language, {
                                      isProtectedFemale: isProtected,
                                      isMaternalOutsideMother: isOutsideMother,
                                    });
                                    return (
                                      <div
                                        key={`all_hidden_${item.id}_${idx}`}
                                        className="p-1.5 px-2.5 bg-amber-50/60 border border-amber-200/80 rounded-xl text-xs flex items-center justify-between gap-2"
                                      >
                                        <div className="flex items-center gap-1.5 truncate min-w-0">
                                          <span className="text-[10px] font-bold text-amber-800 shrink-0">
                                            {t('canvas.generationLabel', { n: fmtDigits(item.genNum) })}:
                                          </span>
                                          <span className="font-bold text-natural-dark truncate">
                                            {itemDisplay}
                                          </span>
                                        </div>

                                        <button
                                          type="button"
                                          onClick={() => unhideMember(item.id)}
                                          className="px-2 py-0.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-[10px] font-bold transition-colors cursor-pointer flex items-center gap-1 shrink-0"
                                        >
                                          <Eye className="w-3 h-3" />
                                          <span>{tr('آشکارسازی', 'إظهار', 'Show')}</span>
                                        </button>
                                      </div>
                                    );
                                  })}
                                </div>
                              </>
                            ) : (
                              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-center text-xs text-emerald-800 font-bold">
                                {tr(
                                  'در حال حاضر هیچ عضوی در شجره‌نامه مخفی نشده است.',
                                  'لا يوجد أي عضو مخفي حاليًا في شجرة العائلة.',
                                  'Currently no members are hidden in the tree.'
                                )}
                              </div>
                            )}
                          </div>
                        )}

                        {customHiddenMemberIds.size > 0 && hiddenTabMode === 'solo' && (
                          <div className="pt-1">
                            <button
                              type="button"
                              onClick={unhideAllMembers}
                              className="w-full py-1.5 px-2 bg-amber-100 hover:bg-amber-200 border border-amber-300 text-amber-900 rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                              id="btn-restore-all-hidden-in-gen-panel"
                            >
                              <Eye className="w-3.5 h-3.5 text-amber-800" />
                              <span>
                                {tr(
                                  `آشکارسازی مجدد تمام اعضای مخفی (${fmtDigits(customHiddenMemberIds.size)} نفر)`,
                                  `إعادة إظهار جميع الأعضاء المخفيين (${fmtDigits(customHiddenMemberIds.size)} شخصًا)`,
                                  `Restore all hidden members (${fmtDigits(customHiddenMemberIds.size)})`
                                )}
                              </span>
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Accordion 2.5: Large Tree Navigation & Collapse Controls */}
                  <div className="border border-emerald-200/90 rounded-2xl overflow-hidden bg-white shadow-2xs transition-all">
                    <button
                      type="button"
                      onClick={() => toggleSection('largeTree')}
                      className="w-full p-2.5 bg-emerald-50/50 hover:bg-emerald-50/80 transition-colors flex items-center justify-between cursor-pointer select-none"
                      id="btn-accordion-large-tree"
                    >
                      <div className="flex items-center gap-1.5 font-black text-natural-dark text-xs">
                        <GitBranch className="w-4 h-4 text-emerald-700" />
                        <span>{tr('ابزارهای نمایش بهتر شجره بزرگ', 'أدوات عرض أفضل للشجرة الكبيرة', 'Large Tree Display Tools')}</span>
                        {focusedBranchRootId && (
                          <span className="text-[10px] bg-amber-100 text-amber-900 border border-amber-300 px-2 py-0.5 rounded-full font-bold">
                            {tr('تمرکز فعال', 'التركيز مفعّل', 'Focus On')}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1 text-natural-sub">
                        {openSections['largeTree'] ? (
                          <ChevronUp className="w-4 h-4 text-primary" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-natural-sub" />
                        )}
                      </div>
                    </button>

                    {openSections['largeTree'] && (
                      <div className="p-3 border-t border-emerald-100 space-y-3 bg-white animate-in fade-in duration-150">
                        <p className="text-[10.5px] text-natural-sub leading-relaxed">
                          {tr(
                            `با بزرگ شدن شجره‌نامه (${fmtDigits(Object.keys(members).length)} عضو)، می‌توانید از زوم هوشمند چندسطحی، باز کردن مرحله‌ای نسل‌ها و فیلتر سریع طایفه یا شاخه‌های اصلی استفاده کنید.`,
                            `مع اتساع شجرة العائلة (${fmtDigits(Object.keys(members).length)} عضوًا)، يمكنك استخدام التكبير الذكي متعدد المستويات وفتح الأجيال تدريجيًا والتصفية السريعة للعشيرة والفروع الرئيسية.`,
                            `As your tree grows (${fmtDigits(Object.keys(members).length)} members), use multi-level semantic zoom, step-by-step generation expansion, and quick clan/branch filters.`
                          )}
                        </p>

                        {/* 1. Semantic Zoom (LOD) Toggle & Presets */}
                        <div className="p-2.5 rounded-xl bg-natural-footer/30 border border-natural-border/50 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-black text-natural-dark">
                              {tr('زوم هوشمند چندسطحی (تنظیم جزئیات و نسل‌ها با زوم)', 'التكبير الذكي متعدد المستويات (ضبط التفاصيل والأجيال مع التكبير)', 'Smart Multi-Level Zoom (LOD)')}
                            </span>
                            <button
                              type="button"
                              onClick={() => setSemanticZoomEnabled((prev) => !prev)}
                              className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold border transition-colors cursor-pointer ${
                                semanticZoomEnabled
                                  ? 'bg-emerald-700 text-white border-emerald-800'
                                  : 'bg-white text-natural-sub border-natural-border'
                              }`}
                              id="btn-panel-toggle-semantic-zoom"
                            >
                              {semanticZoomEnabled ? tr('فعال', 'مفعّل', 'On') : tr('غیرفعال', 'معطّل', 'Off')}
                            </button>
                          </div>
                          <p className="text-[10px] text-natural-sub leading-relaxed">
                            {tr(
                              'با زوم به عقب، نسل‌های انتهایی به‌تدریج مخفی می‌شوند تا نمای کلی شجره واضح‌تر شود؛ با زوم به جلو دوباره نمایش داده می‌شوند.',
                              'عند التصغير، تُخفى الأجيال الأخيرة تدريجيًا لتصبح النظرة العامة أوضح؛ وعند التكبير تظهر مجددًا.',
                              'Zooming out progressively hides outer generations for a clearer overview; zooming back in reveals them automatically.'
                            )}
                          </p>
                          <div className="grid grid-cols-3 gap-1.5">
                            <button
                              type="button"
                              onClick={() => { setZoomPreset(0.18); setIsControlPanelOpen(false); }}
                              className={`py-1.5 px-2 rounded-lg text-[10.5px] font-bold border transition-all cursor-pointer ${
                                lodTier === 'overview'
                                  ? 'bg-amber-600 text-white border-amber-700'
                                  : 'bg-white hover:bg-amber-50 text-natural-dark border-natural-border'
                              }`}
                              id="btn-panel-zoom-overview"
                            >
                              {tr(`نمای کلی (${fmtDigits(18)}٪)`, `نظرة عامة (${fmtDigits(18)}٪)`, 'Overview (18%)')}
                            </button>
                            <button
                              type="button"
                              onClick={() => { setZoomPreset(0.38); setIsControlPanelOpen(false); }}
                              className={`py-1.5 px-2 rounded-lg text-[10.5px] font-bold border transition-all cursor-pointer ${
                                lodTier === 'compact'
                                  ? 'bg-emerald-700 text-white border-emerald-800'
                                  : 'bg-white hover:bg-emerald-50 text-natural-dark border-natural-border'
                              }`}
                              id="btn-panel-zoom-compact"
                            >
                              {tr(`نمای خلاصه (${fmtDigits(38)}٪)`, `عرض مختصر (${fmtDigits(38)}٪)`, 'Summary (38%)')}
                            </button>
                            <button
                              type="button"
                              onClick={() => { setZoomPreset(0.85); setIsControlPanelOpen(false); }}
                              className={`py-1.5 px-2 rounded-lg text-[10.5px] font-bold border transition-all cursor-pointer ${
                                lodTier === 'detail'
                                  ? 'bg-primary text-white border-primary'
                                  : 'bg-white hover:bg-natural-footer/50 text-natural-dark border-natural-border'
                              }`}
                              id="btn-panel-zoom-detail"
                            >
                              {tr(`نمای کامل (${fmtDigits(85)}٪)`, `العرض الكامل (${fmtDigits(85)}٪)`, 'Full Detail (85%)')}
                            </button>
                          </div>
                        </div>

                        {/* 2. Focus Branch & Minimap */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              if (focusedBranchRootId) {
                                setFocusedBranchRootId(null);
                              } else {
                                const targetFocus = selectedMemberId || targetFocalId;
                                if (targetFocus && members[targetFocus]) {
                                  setFocusedBranchRootId(targetFocus);
                                  setIsControlPanelOpen(false);
                                }
                              }
                            }}
                            className={`py-2 px-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 border ${
                              focusedBranchRootId
                                ? 'bg-amber-600 text-white border-amber-700 shadow-xs'
                                : 'bg-amber-50/70 hover:bg-amber-100/80 border-amber-300 text-amber-950'
                            }`}
                            id="btn-panel-toggle-focus-branch"
                          >
                            <Crosshair className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {focusedBranchRootId
                                ? tr('بازگشت به کل شجره', 'العودة إلى الشجرة كاملة', 'Back to Full Tree')
                                : tr('تمرکز روی شاخه عضو فعلی', 'التركيز على فرع العضو الحالي', 'Focus Current Branch')}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setShowMinimap((prev) => !prev);
                              setIsControlPanelOpen(false);
                            }}
                            className={`py-2 px-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 border ${
                              showMinimap
                                ? 'bg-emerald-700 text-white border-emerald-800 shadow-xs'
                                : 'bg-emerald-50/70 hover:bg-emerald-100/80 border-emerald-300 text-emerald-950'
                            }`}
                            id="btn-panel-toggle-minimap"
                          >
                            <Compass className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {showMinimap
                                ? tr('بستن نقشه راهنما', 'إغلاق الخريطة المصغرة', 'Close Minimap')
                                : tr('نمایش نقشه راهنما (Minimap)', 'عرض الخريطة المصغرة (Minimap)', 'Show Minimap')}
                            </span>
                          </button>
                        </div>

                        {/* 3. Progressive Step-by-Step Expansion */}
                        <div className="grid grid-cols-2 gap-1.5 pt-1">
                          <button
                            type="button"
                            onClick={collapseDeepBranches}
                            className="py-1.5 px-2 bg-natural-footer/40 hover:bg-natural-footer/80 border border-natural-border text-natural-dark rounded-xl text-[11px] font-bold transition-all cursor-pointer flex items-center justify-center gap-1"
                            id="btn-panel-collapse-deep"
                          >
                            <Minimize2 className="w-3.5 h-3.5 text-primary shrink-0" />
                            <span>{tr('حالت مرحله‌ای (جمع‌شده)', 'الوضع التدريجي (مطوي)', 'Collapsed Step Mode')}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setCollapsedParentIds(new Set())}
                            className="py-1.5 px-2 bg-white hover:bg-natural-footer/40 border border-natural-border text-natural-dark rounded-xl text-[11px] font-bold transition-all cursor-pointer flex items-center justify-center gap-1"
                            id="btn-panel-expand-all"
                          >
                            <Maximize className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                            <span>
                              {tr(
                                `باز کردن همه (${fmtDigits(collapsedParentIds.size)} بسته)`,
                                `فتح الكل (${fmtDigits(collapsedParentIds.size)} مطوي)`,
                                `Expand All (${fmtDigits(collapsedParentIds.size)} collapsed)`
                              )}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={stepExpandOneLevel}
                            disabled={collapsedParentIds.size === 0}
                            className="py-1.5 px-2 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-45 border border-emerald-300 text-emerald-950 rounded-xl text-[11px] font-bold transition-all cursor-pointer flex items-center justify-center gap-1"
                            id="btn-panel-step-expand"
                          >
                            <ChevronDown className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                            <span>{tr(`باز کردن +${fmtDigits(1)} نسل`, `فتح +${fmtDigits(1)} جيل`, 'Expand +1 Gen')}</span>
                          </button>
                          <button
                            type="button"
                            onClick={stepCollapseOneLevel}
                            className="py-1.5 px-2 bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-950 rounded-xl text-[11px] font-bold transition-all cursor-pointer flex items-center justify-center gap-1"
                            id="btn-panel-step-collapse"
                          >
                            <ChevronUp className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                            <span>{tr(`بستن −${fmtDigits(1)} نسل`, `طي −${fmtDigits(1)} جيل`, 'Collapse −1 Gen')}</span>
                          </button>
                        </div>

                        {/* 4. Open Full Clan / Major Branches Picker */}
                        <button
                          type="button"
                          onClick={() => {
                            setIsControlPanelOpen(false);
                            setShowBranchExplorerModal(true);
                          }}
                          className="w-full py-2 px-3 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-xs"
                          id="btn-panel-open-branch-explorer"
                        >
                          <GitBranch className="w-4 h-4 shrink-0" />
                          <span>{tr('فیلتر سریع طایفه، فامیل و شاخه‌های اصلی', 'التصفية السريعة للعشيرة واللقب والفروع الرئيسية', 'Quick Clan, Surname & Branch Filter')}</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Accordion 3: Filter Generations Section */}
                  <div className="border border-natural-border/70 rounded-2xl overflow-hidden bg-white shadow-2xs transition-all">
                    <button
                      type="button"
                      onClick={() => toggleSection('filterGen')}
                      className="w-full p-2.5 bg-natural-footer/30 hover:bg-natural-footer/50 transition-colors flex items-center justify-between cursor-pointer select-none"
                      id="btn-accordion-filter-gen"
                    >
                      <div className="flex items-center gap-1.5 font-black text-natural-dark text-xs">
                        <Filter className="w-4 h-4 text-primary" />
                        <span>{tr('فیلتر محدوده نمایش نسل‌ها', 'تصفية نطاق عرض الأجيال', 'Generation Range Filter')}</span>
                        <span className="text-[10px] bg-primary/10 text-primary border border-primary/30 px-2 py-0.5 rounded-full font-bold">
                          {filterType === 'all'
                            ? tr('همه', 'الكل', 'All')
                            : filterType === 'from'
                            ? tr(`از نسل ${fmtDigits(selectedGeneration)}`, `من الجيل ${fmtDigits(selectedGeneration)}`, `From Gen ${fmtDigits(selectedGeneration)}`)
                            : tr(`فقط نسل ${getLocalizedOrdinal(selectedGeneration, 'fa')}`, `الجيل ${getLocalizedOrdinal(selectedGeneration, 'ar')} فقط`, `${getLocalizedOrdinal(selectedGeneration, 'en')} Gen Only`)}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 text-natural-sub">
                        {openSections['filterGen'] ? (
                          <ChevronUp className="w-4 h-4 text-primary" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-natural-sub" />
                        )}
                      </div>
                    </button>

                    {openSections['filterGen'] && (
                      <div className="p-3 border-t border-natural-border/40 space-y-2.5 bg-white animate-in fade-in duration-150">
                        <div className="flex items-center justify-between">
                          <span className="text-xs text-natural-sub font-bold">{tr('حالت فیلتر:', 'وضع التصفية:', 'Filter Mode:')}</span>
                          {filterType !== 'all' && (
                            <button
                              onClick={() => setFilterType('all')}
                              className="text-[10px] text-primary hover:underline font-bold"
                            >
                              {tr('نمایش همه', 'عرض الكل', 'Show All')}
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-3 gap-0.5 bg-natural-footer/40 p-1 rounded-xl border border-natural-border/50" id="filter-type-tabs">
                          <button
                            onClick={() => setFilterType('all')}
                            className={`py-1.5 px-2 text-[10px] rounded-lg transition-all font-bold cursor-pointer text-center ${
                              filterType === 'all'
                                ? 'bg-primary text-white shadow-xs'
                                : 'text-natural-sub hover:text-natural-dark'
                            }`}
                            id="tab-filter-all"
                          >
                            {tr('همه', 'الكل', 'All')}
                          </button>
                          <button
                            onClick={() => setFilterType('from')}
                            className={`py-1.5 px-2 text-[10px] rounded-lg transition-all font-bold cursor-pointer text-center ${
                              filterType === 'from'
                                ? 'bg-primary text-white shadow-xs'
                                : 'text-natural-sub hover:text-natural-dark'
                            }`}
                            id="tab-filter-from"
                          >
                            {tr('از نسل', 'من الجيل', 'From Gen')}
                          </button>
                          <button
                            onClick={() => setFilterType('only')}
                            className={`py-1.5 px-2 text-[10px] rounded-lg transition-all font-bold cursor-pointer text-center ${
                              filterType === 'only'
                                ? 'bg-primary text-white shadow-xs'
                                : 'text-natural-sub hover:text-natural-dark'
                            }`}
                            id="tab-filter-only"
                          >
                            {tr('فقط نسل', 'جيل محدد', 'Only Gen')}
                          </button>
                        </div>

                        {filterType !== 'all' ? (
                          <div className="space-y-2 p-2 bg-primary/5 rounded-xl border border-primary/15" id="filter-slider-container">
                            <div className="flex justify-between items-center text-xs font-bold">
                              <span className="text-[10px] text-natural-sub">{tr('انتخاب محدوده:', 'تحديد النطاق:', 'Select Range:')}</span>
                              <span className="text-primary font-bold">
                                {filterType === 'from'
                                  ? tr(`از نسل ${fmtDigits(selectedGeneration)} تا حال`, `من الجيل ${fmtDigits(selectedGeneration)} حتى الآن`, `From Gen ${fmtDigits(selectedGeneration)} to Present`)
                                  : tr(`فقط نسل ${getLocalizedOrdinal(selectedGeneration, 'fa')}`, `الجيل ${getLocalizedOrdinal(selectedGeneration, 'ar')} فقط`, `${getLocalizedOrdinal(selectedGeneration, 'en')} Gen Only`)}
                              </span>
                            </div>

                            <div className="relative flex items-center gap-2" id="slider-wrapper">
                              <span className="text-[10px] text-natural-sub font-mono">{fmtDigits(1)}</span>
                              <input
                                type="range"
                                min={1}
                                max={Math.max(1, maxGeneration)}
                                step={1}
                                value={selectedGeneration}
                                onChange={(e) => setSelectedGeneration(parseInt(e.target.value) || 1)}
                                className="flex-1 h-1.5 bg-natural-border rounded-lg appearance-none cursor-pointer accent-primary focus:outline-none"
                                style={{ direction: dir }}
                                id="generation-slider-input"
                              />
                              <span className="text-[10px] text-natural-sub font-mono">{fmtDigits(maxGeneration)}</span>
                            </div>
                          </div>
                        ) : null}
                      </div>
                    )}
                  </div>

                  {/* Accordion 4: Highlight Generation Section */}
                  <div className="border border-natural-border/70 rounded-2xl overflow-hidden bg-white shadow-2xs transition-all">
                    <button
                      type="button"
                      onClick={() => toggleSection('highlightGen')}
                      className="w-full p-2.5 bg-natural-footer/30 hover:bg-natural-footer/50 transition-colors flex items-center justify-between cursor-pointer select-none"
                      id="btn-accordion-highlight-gen"
                    >
                      <div className="flex items-center gap-1.5 font-black text-natural-dark text-xs">
                        <Sparkles className="w-4 h-4 text-amber-500" />
                        <span>{tr('هایلایت رنگی اعضای نسل', 'تمييز أعضاء الجيل بالألوان', 'Color-Highlight Generation')}</span>
                        {highlightedGenIndex !== null && (
                          <span className="text-[10px] bg-amber-100 text-amber-900 border border-amber-300 px-2 py-0.5 rounded-full font-bold">
                            {tr(
                              `نسل ${getLocalizedOrdinal(highlightedGenIndex + 1, 'fa')}`,
                              `الجيل ${getLocalizedOrdinal(highlightedGenIndex + 1, 'ar')}`,
                              `${getLocalizedOrdinal(highlightedGenIndex + 1, 'en')} Gen`
                            )}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1 text-natural-sub">
                        {openSections['highlightGen'] ? (
                          <ChevronUp className="w-4 h-4 text-primary" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-natural-sub" />
                        )}
                      </div>
                    </button>

                    {openSections['highlightGen'] && (
                      <div className="p-3 border-t border-natural-border/40 space-y-2.5 bg-white animate-in fade-in duration-150">
                        {highlightedGenIndex !== null && (
                          <div className="flex justify-end pb-1">
                            <button
                              onClick={() => setHighlightedGenIndex(null)}
                              className="text-[10px] text-red-600 hover:underline font-bold flex items-center gap-0.5"
                            >
                              <span>{tr('حذف هایلایت', 'إزالة التمييز', 'Clear Highlight')}</span>
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        )}

                        <div className="space-y-1 max-h-40 overflow-y-auto pr-0.5" id="highlight-gen-list">
                          {Array.from({ length: maxGeneration }).map((_, idx) => {
                            const count = nodes.filter((n) => (n.depth || 0) === idx).length;
                            const isSelected = highlightedGenIndex === idx;
                            const genLabel = tr(
                              `نسل ${getLocalizedOrdinal(idx + 1, 'fa')}`,
                              `الجيل ${getLocalizedOrdinal(idx + 1, 'ar')}`,
                              `${getLocalizedOrdinal(idx + 1, 'en')} Gen`
                            );

                            return (
                              <button
                                key={idx}
                                onClick={() => {
                                  if (isSelected) {
                                    setHighlightedGenIndex(null);
                                  } else {
                                    setHighlightedGenIndex(idx);
                                  }
                                }}
                                className={`w-full py-1.5 px-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-between border ${
                                  isSelected
                                    ? 'text-white border-transparent shadow-xs'
                                    : 'bg-natural-footer/20 hover:bg-natural-footer/50 border-natural-border/60 text-natural-dark'
                                }`}
                                style={isSelected ? { backgroundColor: highlightColor } : undefined}
                              >
                                <span className="flex items-center gap-1.5">
                                  {isSelected && <Check className="w-3.5 h-3.5 text-white stroke-[3]" />}
                                  <span>{genLabel}</span>
                                </span>
                                <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono ${isSelected ? 'bg-black/20 text-white font-bold' : 'bg-natural-border/50 text-natural-sub'}`}>
                                  {tr(`${fmtDigits(count)} نفر`, `${fmtDigits(count)} شخصًا`, `${fmtDigits(count)}`)}
                                </span>
                              </button>
                            );
                          })}
                        </div>

                        <div className="pt-2 border-t border-natural-border/40 space-y-1.5">
                          <label className="block text-[10px] font-bold text-natural-sub">
                            {tr('رنگ هایلایت نسل:', 'لون تمييز الجيل:', 'Highlight Color:')}
                          </label>
                          <div className="grid grid-cols-6 gap-1.5">
                            {HIGHLIGHT_COLOR_PRESETS.map((p) => (
                              <button
                                key={p.id}
                                onClick={() => setHighlightColor(p.color)}
                                title={p.name}
                                className={`w-7 h-7 rounded-full transition-transform cursor-pointer flex items-center justify-center border ${
                                  highlightColor === p.color
                                    ? 'scale-110 ring-2 ring-offset-1 ring-amber-500 shadow-xs border-white'
                                    : 'hover:scale-105 border-transparent'
                                }`}
                                style={{ backgroundColor: p.color }}
                              >
                                {highlightColor === p.color && <Check className="w-3.5 h-3.5 text-white stroke-[3]" />}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 2: ARTWORK & GRAPHICS */}
              {controlTab === 'art' && (
                <div className="space-y-2.5 animate-in fade-in duration-200">
                  {/* Accordion: Lite Mode / Performance */}
                  <div className="border border-natural-border/70 rounded-2xl overflow-hidden bg-white shadow-2xs transition-all">
                    <button
                      type="button"
                      onClick={() => toggleSection('liteMode')}
                      className="w-full p-2.5 bg-natural-footer/30 hover:bg-natural-footer/50 transition-colors flex items-center justify-between cursor-pointer select-none"
                      id="btn-accordion-lite-mode"
                    >
                      <div className="flex items-center gap-1.5 font-black text-natural-dark text-xs">
                        <Zap className={`w-4 h-4 ${isEffectiveLite ? 'text-amber-500 fill-amber-500' : 'text-natural-sub'}`} />
                        <span>{tr('روان‌سازی و حالت سبک (Lite Mode)', 'تحسين الأداء والوضع الخفيف (Lite Mode)', 'Performance & Lite Mode')}</span>
                      </div>
                      <div className="flex items-center gap-1.5 text-natural-sub">
                        <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold border ${
                          isEffectiveLite ? 'bg-amber-100 text-amber-900 border-amber-300' : 'bg-gray-100 text-gray-700 border-gray-300'
                        }`}>
                          {isEffectiveLite ? tr('⚡ فعال (فوق‌سریع)', '⚡ مفعّل (فائق السرعة)', '⚡ Active (Ultra-Fast)') : tr('خاموش (گرافیکی)', 'متوقف (رسومي)', 'Off (Rich Graphics)')}
                        </span>
                        {openSections['liteMode'] ? (
                          <ChevronUp className="w-4 h-4 text-primary" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-natural-sub" />
                        )}
                      </div>
                    </button>

                    {openSections['liteMode'] && (
                      <div className={`p-3 border-t border-natural-border/40 space-y-3 bg-white animate-in fade-in duration-150 ${isRtl ? 'text-right' : 'text-left'}`}>
                        <div className="flex items-center justify-between gap-2 p-2.5 bg-amber-50/70 border border-amber-200/80 rounded-xl">
                          <div className="text-[11px] leading-relaxed text-amber-950 font-medium">
                            <span className="font-bold block text-amber-900 mb-0.5">
                              {tr('عملکرد فوق‌سریع و صرفه‌جویی باتری:', 'أداء فائق السرعة وتوفير البطارية:', 'Ultra-Fast Performance & Battery Saver:')}
                            </span>
                            {tr(
                              'فقط کارت‌های موجود در کادر دید رندر می‌شوند و افکت‌های پس‌زمینه سنگین خاموش می‌شوند تا در موبایل و کامپیوتر کاملاً روان و بدون لگ کار کند.',
                              'يتم عرض البطاقات الظاهرة داخل الإطار فقط وإيقاف تأثيرات الخلفية الثقيلة ليعمل بسلاسة تامة على الجوال والكمبيوتر.',
                              'Only renders cards visible in the viewport and disables heavy background effects for silky-smooth panning on mobile and desktop.'
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={toggleLiteMode}
                          className={`w-full py-2.5 px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-2 ${
                            isEffectiveLite
                              ? 'bg-amber-500 hover:bg-amber-600 text-white border-amber-600 shadow-sm'
                              : 'bg-natural-footer/40 hover:bg-natural-footer/70 text-natural-dark border-natural-border/80'
                          }`}
                          id="btn-toggle-lite-mode-accordion"
                        >
                          <Zap className={`w-4 h-4 ${isEffectiveLite ? 'text-white fill-white' : 'text-amber-500'}`} />
                          <span>
                            {isEffectiveLite
                              ? tr('حالت فوق‌سریع فعال است (تغییر به گرافیکی)', 'الوضع فائق السرعة مفعّل (التبديل إلى الرسومي)', 'Lite Mode active (switch to Rich Graphics)')
                              : tr('روشن کردن حالت سبک و روان‌سازی (توصیه موبایل)', 'تفعيل الوضع الخفيف السريع (موصى به للجوال)', 'Enable Fast Lite Mode (recommended for mobile)')}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Accordion 0: Theme Mode (Day / Night / Auto) */}
                  <div className="border border-natural-border/70 rounded-2xl overflow-hidden bg-white shadow-2xs transition-all">
                    <button
                      type="button"
                      onClick={() => toggleSection('themeMode')}
                      className="w-full p-2.5 bg-natural-footer/30 hover:bg-natural-footer/50 transition-colors flex items-center justify-between cursor-pointer select-none"
                      id="btn-accordion-theme-mode"
                    >
                      <div className="flex items-center gap-1.5 font-black text-natural-dark text-xs">
                        <Sun className="w-4 h-4 text-amber-500" />
                        <span>{tr('پوسته روز/شب و تغییر خودکار', 'مظهر النهار/الليل والتبديل التلقائي', 'Day/Night Theme & Auto Switch')}</span>
                      </div>
                      <div className="flex items-center gap-1.5 text-natural-sub">
                        <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold border ${
                          autoTheme.isDarkMode ? 'bg-indigo-950 text-indigo-300 border-indigo-700' : 'bg-amber-100 text-amber-900 border-amber-300'
                        }`}>
                          {autoTheme.isDarkMode ? tr('🌙 شب', '🌙 ليل', '🌙 Dark') : tr('☀️ روز', '☀️ نهار', '☀️ Light')}
                        </span>
                        {openSections['themeMode'] ? (
                          <ChevronUp className="w-4 h-4 text-primary" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-natural-sub" />
                        )}
                      </div>
                    </button>

                    {openSections['themeMode'] && (
                      <div className="p-3 border-t border-natural-border/40 space-y-2.5 bg-white animate-in fade-in duration-150">
                        <div className="grid grid-cols-2 gap-1.5">
                          {[
                            { id: 'auto-time' as ThemeMode, label: tr('خودکار (ساعت)', 'تلقائي (حسب الساعة)', 'Auto (Schedule)'), icon: Clock },
                            { id: 'auto-system' as ThemeMode, label: tr('خودکار (سیستم)', 'تلقائي (حسب النظام)', 'Auto (System)'), icon: Laptop },
                            { id: 'light' as ThemeMode, label: tr('همیشه روشن', 'فاتح دائمًا', 'Always Light'), icon: Sun },
                            { id: 'dark' as ThemeMode, label: tr('همیشه تیره', 'داكن دائمًا', 'Always Dark'), icon: Moon },
                          ].map((m) => {
                            const IconC = m.icon;
                            const isSelected = autoTheme.themeMode === m.id;
                            return (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => autoTheme.setThemeMode(m.id)}
                                className={`p-2 rounded-xl border text-xs font-bold transition-all cursor-pointer flex items-center justify-between gap-1 ${
                                  isSelected
                                    ? 'bg-primary/10 border-primary ring-2 ring-primary/20 text-primary'
                                    : 'bg-natural-footer/20 hover:bg-natural-footer/50 border-natural-border/60 text-natural-dark'
                                }`}
                              >
                                <div className="flex items-center gap-1.5">
                                  <IconC className="w-3.5 h-3.5 shrink-0" />
                                  <span className="text-[11px]">{m.label}</span>
                                </div>
                                {isSelected && <Check className="w-3 h-3 text-primary shrink-0" />}
                              </button>
                            );
                          })}
                        </div>
                        {autoTheme.themeMode === 'auto-time' && (
                          <div className="text-[10px] text-natural-sub bg-amber-50/70 p-2.5 rounded-xl border border-amber-200/80 space-y-2">
                            <div className="flex items-center justify-between text-xs font-bold text-natural-dark">
                              <span>{tr('تنظیم ساعت بازه شب:', 'ضبط ساعات الفترة الليلية:', 'Night schedule hours:')}</span>
                              <span className="font-mono text-primary font-black">
                                {tr(
                                  `${fmtDigits(autoTheme.nightStartHour)}:۰۰ تا ${fmtDigits(autoTheme.nightEndHour)}:۰۰`,
                                  `${fmtDigits(autoTheme.nightStartHour)}:٠٠ إلى ${fmtDigits(autoTheme.nightEndHour)}:٠٠`,
                                  `${autoTheme.nightStartHour}:00 to ${autoTheme.nightEndHour}:00`
                                )}
                              </span>
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <label className="text-[9.5px] text-natural-sub block mb-0.5">
                                  {tr('شروع شب:', 'بداية الليل:', 'Night start:')}
                                </label>
                                <input
                                  type="range"
                                  min={15}
                                  max={23}
                                  value={autoTheme.nightStartHour}
                                  onChange={(e) => autoTheme.setNightStartHour(parseInt(e.target.value, 10))}
                                  className="w-full h-1.5 bg-amber-200 rounded-lg appearance-none cursor-pointer accent-primary"
                                />
                                <span className={`text-[9px] font-mono text-amber-900 font-bold block ${isRtl ? 'text-left' : 'text-right'}`}>
                                  {fmtDigits(autoTheme.nightStartHour)}:{fmtDigits('00')}
                                </span>
                              </div>
                              <div>
                                <label className="text-[9.5px] text-natural-sub block mb-0.5">
                                  {tr('پایان شب:', 'نهاية الليل:', 'Night end:')}
                                </label>
                                <input
                                  type="range"
                                  min={4}
                                  max={11}
                                  value={autoTheme.nightEndHour}
                                  onChange={(e) => autoTheme.setNightEndHour(parseInt(e.target.value, 10))}
                                  className="w-full h-1.5 bg-amber-200 rounded-lg appearance-none cursor-pointer accent-primary"
                                />
                                <span className={`text-[9px] font-mono text-amber-900 font-bold block ${isRtl ? 'text-left' : 'text-right'}`}>
                                  {fmtDigits(autoTheme.nightEndHour)}:{fmtDigits('00')}
                                </span>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Accordion 1: Background Pattern */}
                  <div className="border border-natural-border/70 rounded-2xl overflow-hidden bg-white shadow-2xs transition-all">
                    <button
                      type="button"
                      onClick={() => toggleSection('bgPattern')}
                      className="w-full p-2.5 bg-natural-footer/30 hover:bg-natural-footer/50 transition-colors flex items-center justify-between cursor-pointer select-none"
                      id="btn-accordion-bg-pattern"
                    >
                      <div className="flex items-center gap-1.5 font-black text-natural-dark text-xs">
                        <Palette className="w-4 h-4 text-primary" />
                        <span>{tr('بافت و پس‌زمینه درخت', 'نسيج وخلفية الشجرة', 'Tree Canvas Background')}</span>
                      </div>
                      <div className="flex items-center gap-1 text-natural-sub">
                        {openSections['bgPattern'] ? (
                          <ChevronUp className="w-4 h-4 text-primary" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-natural-sub" />
                        )}
                      </div>
                    </button>

                    {openSections['bgPattern'] && (
                      <div className="p-3 border-t border-natural-border/40 space-y-2 bg-white animate-in fade-in duration-150">
                        <div className="grid grid-cols-2 gap-2" id="bg-pattern-selection-grid">
                          {[
                            { id: 'parchment', name: tr('کاغذ کاهی قدیمی', 'ورق بردي تراثي', 'Vintage Parchment'), desc: tr('بافت کهن و سنتی', 'نسيج قديم وتقليدي', 'Heritage texture') },
                            { id: 'eslimi', name: tr('نقوش اسلیمی', 'زخارف إسلامية (أسليمي)', 'Eslimi Arabesque'), desc: tr('طرح هنری ایرانی', 'زخرفة فنية تراثية', 'Artistic arabesque') },
                            { id: 'tile', name: tr('کاشی‌کاری سنتی', 'بلاط تقليدي مزخرف', 'Traditional Tilework'), desc: tr('الگوی هندسی', 'نمط هندسي', 'Geometric pattern') },
                            { id: 'khatai', name: tr('گل و بوته ختایی', 'زخارف نباتية (ختائي)', 'Khatai Floral'), desc: tr('طبیعی و اصیل', 'طبيعي وأصيل', 'Botanical motif') },
                            { id: 'grid', name: tr('شبکه شطرنجی', 'شبكة مربعات دقيقة', 'Precision Grid'), desc: tr('مدرن و دقیق', 'حديث ودقيق', 'Modern & crisp') },
                            { id: 'minimal', name: tr('بافت ساده و پاک', 'خلفية ناعمة بسيطة', 'Clean Minimal'), desc: tr('مینیمال', 'بسيط', 'Minimalist') },
                          ].map((pat) => (
                            <button
                              key={pat.id}
                              type="button"
                              onClick={() => onSelectBgPattern && onSelectBgPattern(pat.id as any)}
                              className={`p-2.5 rounded-xl border ${isRtl ? 'text-right' : 'text-left'} transition-all cursor-pointer flex flex-col justify-between ${
                                bgPattern === pat.id
                                  ? 'bg-primary/10 border-primary ring-2 ring-primary/20 shadow-xs font-bold'
                                  : 'bg-natural-footer/20 hover:bg-natural-footer/50 border-natural-border/60'
                              }`}
                            >
                              <span className="text-xs font-bold text-natural-dark">{pat.name}</span>
                              <span className="text-[10px] text-natural-sub mt-0.5">{pat.desc}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Accordion 2: Color Themes */}
                  <div className="border border-natural-border/70 rounded-2xl overflow-hidden bg-white shadow-2xs transition-all">
                    <button
                      type="button"
                      onClick={() => toggleSection('colorTheme')}
                      className="w-full p-2.5 bg-natural-footer/30 hover:bg-natural-footer/50 transition-colors flex items-center justify-between cursor-pointer select-none"
                      id="btn-accordion-color-theme"
                    >
                      <div className="flex items-center gap-1.5 font-black text-natural-dark text-xs">
                        <Palette className="w-4 h-4 text-primary" />
                        <span>{tr('تم رنگی کارت‌های اعضا', 'سمة ألوان بطاقات الأعضاء', 'Card Color Theme')}</span>
                      </div>
                      <div className="flex items-center gap-1 text-natural-sub">
                        {openSections['colorTheme'] ? (
                          <ChevronUp className="w-4 h-4 text-primary" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-natural-sub" />
                        )}
                      </div>
                    </button>

                    {openSections['colorTheme'] && (
                      <div className="p-3 border-t border-natural-border/40 space-y-2 bg-white animate-in fade-in duration-150">
                        <div className="grid grid-cols-2 gap-2">
                          {COLOR_THEMES.map((ct) => {
                            const themeLabel =
                              ct.id === 'olive' ? tr('زیتونی سنتی', 'زيتوني تراثي', 'Heritage Olive') :
                              ct.id === 'parchment' ? tr('نسخه خطی و کاغذ کهن', 'مخطوطة وورق قديم', 'Manuscript Parchment') :
                              ct.id === 'blue' ? tr('سرمه‌ای سلطنتی', 'كحلي ملكي', 'Royal Navy') :
                              ct.id === 'turquoise' ? tr('فیروزه‌ای نیشابور', 'فيروزي نيسابور', 'Nishapur Turquoise') :
                              ct.id === 'red' ? tr('سرخ اناری (یلدا)', 'أحمر رمّاني', 'Pomegranate Red') :
                              ct.id === 'brown' ? tr('قهوه‌ای بلوطی', 'بني بلوطي', 'Oak Brown') :
                              ct.id === 'green' ? tr('سبز سروناز', 'أخضر السرو', 'Cypress Green') :
                              ct.name;
                            return (
                              <button
                                key={ct.id}
                                type="button"
                                onClick={() => {
                                  setTheme(ct.id);
                                  localStorage.setItem('family-tree-theme-id', ct.id);
                                }}
                                className={`p-2 rounded-xl border ${isRtl ? 'text-right' : 'text-left'} transition-all cursor-pointer flex items-center justify-between ${
                                  theme === ct.id
                                    ? 'bg-primary/10 border-primary ring-2 ring-primary/20 shadow-xs font-bold'
                                    : 'bg-natural-footer/20 hover:bg-natural-footer/50 border-natural-border/60'
                                }`}
                              >
                                <span className="text-xs font-bold text-natural-dark">{themeLabel}</span>
                                <span
                                  className="w-4 h-4 rounded-full border border-white shadow-xs shrink-0"
                                  style={{ backgroundColor: ct.primary }}
                                />
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Accordion 3: Connector Lines and Grid */}
                  <div className="border border-natural-border/70 rounded-2xl overflow-hidden bg-white shadow-2xs transition-all">
                    <button
                      type="button"
                      onClick={() => toggleSection('connectorStyle')}
                      className="w-full p-2.5 bg-natural-footer/30 hover:bg-natural-footer/50 transition-colors flex items-center justify-between cursor-pointer select-none"
                      id="btn-accordion-connector-style"
                    >
                      <div className="flex items-center gap-1.5 font-black text-natural-dark text-xs">
                        <Network className="w-4 h-4 text-primary" />
                        <span>{tr('خطوط ارتباطی و شبکه', 'خطوط الربط والشبكة', 'Connectors & Grid')}</span>
                        <span className="text-[10px] bg-primary/10 text-primary border border-primary/30 px-2 py-0.5 rounded-full font-bold">
                          {connectorStyle === 'bezier'
                            ? tr('منحنی نرم', 'منحنية', 'Curved')
                            : connectorStyle === 'rounded'
                            ? tr('گوشه‌گرد', 'زوايا ناعمة', 'Rounded')
                            : tr('مستقیم', 'مستقيمة', 'Straight')}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 text-natural-sub">
                        {openSections['connectorStyle'] ? (
                          <ChevronUp className="w-4 h-4 text-primary" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-natural-sub" />
                        )}
                      </div>
                    </button>

                    {openSections['connectorStyle'] && (
                      <div className="p-3 border-t border-natural-border/40 space-y-3 bg-white animate-in fade-in duration-150">
                        <div className="space-y-1.5">
                          <label className="block text-xs font-bold text-natural-dark">
                            {tr('شکل خطوط ارتباطی (یکدست در کل درخت):', 'شكل خطوط الربط (موحد في كامل الشجرة):', 'Connector line style (uniform across tree):')}
                          </label>
                          <div className="grid grid-cols-3 gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setConnectorStyle('bezier');
                                localStorage.setItem('shajareh_connector', 'bezier');
                              }}
                              className={`p-2 rounded-xl border text-center transition-all cursor-pointer text-[11px] font-bold ${
                                connectorStyle === 'bezier'
                                  ? 'bg-primary text-white border-primary shadow-xs'
                                  : 'bg-natural-footer/20 text-natural-dark border-natural-border/60'
                              }`}
                            >
                              {tr('منحنی نرم', 'منحنية ناعمة', 'Curved')}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setConnectorStyle('rounded');
                                localStorage.setItem('shajareh_connector', 'rounded');
                              }}
                              className={`p-2 rounded-xl border text-center transition-all cursor-pointer text-[11px] font-bold ${
                                connectorStyle === 'rounded'
                                  ? 'bg-primary text-white border-primary shadow-xs'
                                  : 'bg-natural-footer/20 text-natural-dark border-natural-border/60'
                              }`}
                            >
                              {tr('گوشه‌گرد', 'زوايا ناعمة', 'Rounded')}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setConnectorStyle('straight');
                                localStorage.setItem('shajareh_connector', 'straight');
                              }}
                              className={`p-2 rounded-xl border text-center transition-all cursor-pointer text-[11px] font-bold ${
                                connectorStyle === 'straight'
                                  ? 'bg-primary text-white border-primary shadow-xs'
                                  : 'bg-natural-footer/20 text-natural-dark border-natural-border/60'
                              }`}
                            >
                              {tr('مستقیم', 'مستقيمة', 'Straight')}
                            </button>
                          </div>
                          <p className="text-[10px] text-natural-sub leading-relaxed">
                            {tr(
                              'حالت منحنی نرم برای فواصل طولانی خواناتر و پیوسته‌تر است.',
                              'المنحنيات الناعمة أوضح وأكثر انسيابية للمسافات الطويلة.',
                              'Smooth curves are cleaner across wide horizontal spans.'
                            )}
                          </p>
                        </div>

                        <div className="flex items-center justify-between pt-2 border-t border-natural-border/40">
                          <span className="text-xs font-bold text-natural-dark">
                            {tr('نمایش خطوط شبکه زمینه', 'إظهار شبكة الخلفية', 'Show Background Grid')}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const next = !showGrid;
                              setShowGrid(next);
                              localStorage.setItem('shajareh_show_grid', String(next));
                            }}
                            className={`w-11 h-6 flex items-center rounded-full p-1 cursor-pointer transition-colors ${
                              showGrid ? 'bg-primary justify-end' : 'bg-natural-border justify-start'
                            }`}
                          >
                            <span className="w-4 h-4 rounded-full bg-white shadow-md transform transition-transform" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Accordion 4: Layout & Orientation */}
                  <div className="border border-natural-border/70 rounded-2xl overflow-hidden bg-white shadow-2xs transition-all">
                    <button
                      type="button"
                      onClick={() => toggleSection('cardLayout')}
                      className="w-full p-2.5 bg-natural-footer/30 hover:bg-natural-footer/50 transition-colors flex items-center justify-between cursor-pointer select-none"
                      id="btn-accordion-card-layout"
                    >
                      <div className="flex items-center gap-1.5 font-black text-natural-dark text-xs">
                        <Layers className="w-4 h-4 text-primary" />
                        <span>{tr('اندازه کارت‌ها و جهت شجره‌نامه', 'حجم البطاقات واتجاه الشجرة', 'Card Scale & Orientation')}</span>
                        <span className="text-[10px] bg-primary/10 text-primary border border-primary/30 px-2 py-0.5 rounded-full font-bold">
                          {treeOrientation === 'vertical' ? tr('عمودی', 'عمودي', 'Vertical') : tr('افقی', 'أفقي', 'Horizontal')}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 text-natural-sub">
                        {openSections['cardLayout'] ? (
                          <ChevronUp className="w-4 h-4 text-primary" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-natural-sub" />
                        )}
                      </div>
                    </button>

                    {openSections['cardLayout'] && (
                      <div className="p-3 border-t border-natural-border/40 space-y-3 bg-white animate-in fade-in duration-150">
                        {/* Orientation Selector */}
                        <div className="space-y-1.5">
                          <label className="block text-xs font-bold text-natural-dark">
                            {tr('جهت ترسیم شجره‌نامه:', 'اتجاه رسم شجرة العائلة:', 'Tree Layout Direction:')}
                          </label>
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => setTreeOrientation('vertical')}
                              className={`p-2 rounded-xl border text-center transition-all cursor-pointer text-xs font-bold flex items-center justify-center gap-1.5 ${
                                treeOrientation === 'vertical'
                                  ? 'bg-primary text-white border-primary shadow-xs'
                                  : 'bg-natural-footer/20 text-natural-dark border-natural-border/60'
                              }`}
                            >
                              <MoveVertical className="w-3.5 h-3.5" />
                              <span>{tr('عمودی (بالا به پایین)', 'عمودي (من الأعلى للأسفل)', 'Vertical (Top-Down)')}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setTreeOrientation('horizontal')}
                              className={`p-2 rounded-xl border text-center transition-all cursor-pointer text-xs font-bold flex items-center justify-center gap-1.5 ${
                                treeOrientation === 'horizontal'
                                  ? 'bg-primary text-white border-primary shadow-xs'
                                  : 'bg-natural-footer/20 text-natural-dark border-natural-border/60'
                              }`}
                            >
                              <MoveHorizontal className="w-3.5 h-3.5" />
                              <span>{tr('افقی (راست به چپ)', 'أفقي (من اليمين لليسار)', 'Horizontal (Side-by-Side)')}</span>
                            </button>
                          </div>
                        </div>

                        {/* Card Scale Selector */}
                        <div className="space-y-1.5 pt-2 border-t border-natural-border/40">
                          <label className="block text-xs font-bold text-natural-dark">
                            {tr('مقیاس و اندازه کارت‌ها:', 'حجم البطاقات ومقياسها:', 'Card Scale Size:')}
                          </label>
                          <div className="grid grid-cols-3 gap-1">
                            {[
                              { id: 'compact', label: tr('فشرده', 'مضغوط', 'Compact') },
                              { id: 'standard', label: tr('استاندارد', 'قياسي', 'Standard') },
                              { id: 'spacious', label: tr('بزرگ', 'واسع', 'Spacious') },
                            ].map((sc) => (
                              <button
                                key={sc.id}
                                type="button"
                                onClick={() => setCardScale(sc.id as any)}
                                className={`py-1.5 px-1 rounded-xl border text-center text-xs font-bold transition-all cursor-pointer ${
                                  cardScale === sc.id
                                    ? 'bg-primary text-white border-primary shadow-xs'
                                    : 'bg-natural-footer/20 text-natural-dark border-natural-border/60'
                                }`}
                              >
                                {sc.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Gender borders toggle */}
                        <div className="flex items-center justify-between pt-2 border-t border-natural-border/40">
                          <span className="text-xs font-bold text-natural-dark">
                            {tr('حاشیه رنگی جنسیت (مرد/زن)', 'إطار ملون حسب الجنس (ذكر/أنثى)', 'Color-Coded Gender Borders')}
                          </span>
                          <button
                            type="button"
                            onClick={() => setGenderBorders(!genderBorders)}
                            className={`w-11 h-6 flex items-center rounded-full p-1 cursor-pointer transition-colors ${
                              genderBorders ? 'bg-primary justify-end' : 'bg-natural-border justify-start'
                            }`}
                          >
                            <span className="w-4 h-4 rounded-full bg-white shadow-md transform transition-transform" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Accordion: Node Horizontal & Vertical Spacing */}
                  <div className="border border-natural-border/70 rounded-2xl overflow-hidden bg-white shadow-2xs transition-all">
                    <button
                      type="button"
                      onClick={() => toggleSection('nodeSpacing')}
                      className="w-full p-2.5 bg-natural-footer/30 hover:bg-natural-footer/50 transition-colors flex items-center justify-between cursor-pointer select-none"
                      id="btn-accordion-node-spacing"
                    >
                      <div className="flex items-center gap-1.5 font-black text-natural-dark text-xs min-w-0">
                        <MoveHorizontal className="w-4 h-4 text-primary shrink-0" />
                        <span className="truncate">
                          {tr('فاصله افقی و عمودی گره‌ها', 'التباعد الأفقي والعمودي للعقد', 'Node Horizontal & Vertical Spacing')}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-natural-sub shrink-0">
                        <span className="text-[11px] font-mono font-bold text-primary tabular-nums" dir="ltr">
                          {fmtDigits(nodeHorizontalSpacing)}×{fmtDigits(genLevelHeight)}px
                        </span>
                        {openSections['nodeSpacing'] ? (
                          <ChevronUp className="w-4 h-4 text-primary" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-natural-sub" />
                        )}
                      </div>
                    </button>

                    {openSections['nodeSpacing'] && (
                      <div className="p-3 border-t border-natural-border/40 bg-white animate-in fade-in duration-150">
                        <NodeSpacingCustomizer
                          horizontalSpacing={nodeHorizontalSpacing}
                          verticalSpacing={genLevelHeight}
                          onChangeHorizontal={setNodeHorizontalSpacing}
                          onChangeVertical={setGenLevelHeight}
                          showReset={
                            nodeHorizontalSpacing !== defaultHorizontalSpacingProp ||
                            genLevelHeight !== defaultVerticalSpacingProp
                          }
                          onReset={resetNodeSpacingToDefault}
                          treeOrientation={treeOrientation}
                          connectorStyle={connectorStyle}
                          idPrefix="canvas-art-spacing"
                        />
                      </div>
                    )}
                  </div>

                  {/* Accordion: Card Font Size (اندازه و خوانایی قلم متون کارت‌ها) */}
                  <div className="border border-natural-border/70 rounded-2xl overflow-hidden bg-white shadow-2xs transition-all">
                    <button
                      type="button"
                      onClick={() => toggleSection('cardFontSize')}
                      className="w-full p-2.5 bg-natural-footer/30 hover:bg-natural-footer/50 transition-colors flex items-center justify-between cursor-pointer select-none"
                      id="btn-accordion-card-font-size"
                    >
                      <div className="flex items-center gap-1.5 font-black text-natural-dark text-xs">
                        <Type className="w-4 h-4 text-primary" />
                        <span>{tr('اندازه فونت و خوانایی متون کارت‌ها', 'حجم الخط ووضوح نصوص البطاقات', 'Card Font Size & Readability')}</span>
                        <span className="text-[10px] bg-primary/10 text-primary border border-primary/30 px-2 py-0.5 rounded-full font-bold">
                          {effectiveCardFontSize === 'small' ? tr('ریز', 'صغير', 'Small') :
                           effectiveCardFontSize === 'large' ? tr('درشت', 'كبير', 'Large') :
                           effectiveCardFontSize === 'extralarge' ? tr('خیلی درشت', 'كبير جدًا', 'Extra Large') : tr('استاندارد', 'قياسي', 'Standard')}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 text-natural-sub">
                        {openSections['cardFontSize'] ? (
                          <ChevronUp className="w-4 h-4 text-primary" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-natural-sub" />
                        )}
                      </div>
                    </button>

                    {openSections['cardFontSize'] && (
                      <div className="p-3 border-t border-natural-border/40 space-y-3 bg-white animate-in fade-in duration-150">
                        <div className="space-y-1.5">
                          <label className="block text-xs font-bold text-natural-dark">
                            {tr(
                              'انتخاب سایز قلم (نام، تاریخ‌ها، نشان‌ها و اطلاعات کارت):',
                              'اختر حجم الخط (الاسم، التواريخ، الشارات ومعلومات البطاقة):',
                              'Select font size (names, dates, badges & details):'
                            )}
                          </label>
                          <div className="grid grid-cols-4 gap-1.5" id="card-font-size-buttons">
                            {[
                              { id: 'small', label: tr('ریز', 'صغير', 'Small'), sub: tr('فشرده', 'مضغوط', 'Dense') },
                              { id: 'medium', label: tr('استاندارد', 'قياسي', 'Standard'), sub: tr('معمولی', 'عادي', 'Normal') },
                              { id: 'large', label: tr('درشت', 'كبير', 'Large'), sub: tr('خوانا', 'واضح', 'Clear') },
                              { id: 'extralarge', label: tr('خیلی‌درشت', 'كبير جدًا', 'X-Large'), sub: tr('سالمندان', 'كبار السن', 'Accessible') },
                            ].map((sz) => {
                              const isSelected = effectiveCardFontSize === sz.id;
                              return (
                                <button
                                  key={sz.id}
                                  type="button"
                                  onClick={() => handleSetCardFontSize(sz.id as any)}
                                  className={`py-2 px-1 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-0.5 ${
                                    isSelected
                                      ? 'bg-primary text-white border-primary shadow-xs font-black'
                                      : 'bg-natural-footer/20 hover:bg-natural-footer/50 text-natural-dark border-natural-border/60 font-bold'
                                  }`}
                                  id={`btn-font-size-${sz.id}`}
                                >
                                  <span className="text-xs">{sz.label}</span>
                                  <span className={`text-[9px] ${isSelected ? 'text-white/80' : 'text-natural-sub'}`}>
                                    {sz.sub}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Interactive Live Mini-Preview of Card */}
                        <div className="pt-2 border-t border-natural-border/40">
                          <span className="text-[10px] text-natural-sub font-bold block mb-1.5">
                            {tr('پیش‌نمایش زنده کارت با اندازه انتخابی:', 'معاينة حية للبطاقة بالحجم المختار:', 'Live Card Font Size Preview:')}
                          </span>
                          <div className="p-3 bg-amber-50/50 dark:bg-slate-900/40 rounded-xl border border-amber-200/80 flex flex-col items-center justify-center text-center shadow-2xs">
                            <h5 className={`font-black text-slate-950 dark:text-white leading-snug flex items-center justify-center gap-1 ${cardFontStyles.nameSizeClass}`}>
                              <span className={`bg-emerald-100 text-emerald-950 rounded-md font-black border border-emerald-400 ${cardFontStyles.clanBadgeClass}`}>
                                {tr('مشایخ', 'المشايخ', 'Mashayekh')}
                              </span>
                              <span>{tr('شیخ علی', 'الشيخ علي', 'Sheikh Ali')}</span>
                              <span className="text-amber-950 dark:text-amber-300 font-extrabold">
                                {tr('صدیقی', 'صديقي', 'Seddiqi')}
                              </span>
                            </h5>
                            <span className={`font-mono text-slate-700 dark:text-amber-200/90 font-bold mt-0.5 ${cardFontStyles.lifePeriodClass}`}>
                              {tr('۱۲۸۰ - ۱۳۶۵ (۸۵ سال)', '١٢٨٠ - ١٣٦٥ (٨٥ سنة)', '1901 - 1986 (85 yrs)')}
                            </span>
                            <span className={`text-emerald-800 dark:text-emerald-300 font-bold bg-emerald-500/10 px-1.5 py-0.5 rounded-md mt-1 ${cardFontStyles.occupationClass}`}>
                              {tr('معلم و کاتب', 'معلم وكاتب', 'Teacher & Scribe')}
                            </span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Accordion 5: Family Branch Colors (Paternal vs Maternal) */}
                  <div className="border border-natural-border/70 rounded-2xl overflow-hidden bg-white shadow-2xs transition-all">
                    <button
                      type="button"
                      onClick={() => toggleSection('branchColors')}
                      className="w-full p-2.5 bg-natural-footer/30 hover:bg-natural-footer/50 transition-colors flex items-center justify-between cursor-pointer select-none"
                      id="btn-accordion-branch-colors"
                    >
                      <div className="flex items-center gap-1.5 font-black text-natural-dark text-xs">
                        <Palette className="w-4 h-4 text-primary" />
                        <span>{tr('تفکیک رنگ شاخه پدری و مادری', 'تمييز لون الفرع الأبوي والأمومي', 'Paternal vs. Maternal Branch Colors')}</span>
                        <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold border ${
                          branchColorConfig.enabled ? 'bg-primary/15 text-primary border-primary/30' : 'bg-natural-footer text-natural-sub border-natural-border/50'
                        }`}>
                          {branchColorConfig.enabled ? tr('فعال', 'مفعّل', 'On') : tr('غیرفعال', 'معطّل', 'Off')}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 text-natural-sub">
                        {openSections['branchColors'] ? (
                          <ChevronUp className="w-4 h-4 text-primary" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-natural-sub" />
                        )}
                      </div>
                    </button>

                    {openSections['branchColors'] && (
                      <div className="p-3 border-t border-natural-border/40 space-y-3 bg-white animate-in fade-in duration-150">
                        {/* Toggle active */}
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-natural-dark">
                            {tr('فعال‌سازی تفکیک رنگ شاخه‌ها:', 'تفعيل تمييز ألوان الفروع:', 'Enable branch color coding:')}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateBranchColorConfig?.({ enabled: !branchColorConfig.enabled })}
                            className={`w-11 h-6 flex items-center rounded-full p-1 cursor-pointer transition-colors ${
                              branchColorConfig.enabled ? 'bg-primary justify-end' : 'bg-natural-border justify-start'
                            }`}
                            id="btn-toggle-branch-colors-canvas"
                          >
                            <span className="w-4 h-4 rounded-full bg-white shadow-md transform transition-transform" />
                          </button>
                        </div>

                        {branchColorConfig.enabled && (
                          <div className="space-y-3 pt-2 border-t border-natural-border/40">
                            <div className="grid grid-cols-2 gap-2">
                              {/* Paternal Picker */}
                              <div className={`p-2.5 rounded-xl border border-natural-border/70 bg-natural-footer/20 space-y-1.5 ${isRtl ? 'text-right' : 'text-left'}`}>
                                <label className="block text-[11px] font-black text-natural-dark">
                                  {tr('رنگ شاخه پدری:', 'لون الفرع الأبوي:', 'Paternal branch color:')}
                                </label>
                                <div className="flex items-center gap-2">
                                  <input
                                    type="color"
                                    value={branchColorConfig.paternalColor}
                                    onChange={(e) => onUpdateBranchColorConfig?.({ paternalColor: e.target.value })}
                                    className="w-8 h-8 rounded-lg cursor-pointer border border-natural-border/80 p-0.5 bg-white"
                                    id="color-picker-paternal-canvas"
                                  />
                                  <span className="text-[10px] font-mono font-bold text-natural-sub">
                                    {branchColorConfig.paternalColor}
                                  </span>
                                </div>
                              </div>

                              {/* Maternal Picker */}
                              <div className={`p-2.5 rounded-xl border border-natural-border/70 bg-natural-footer/20 space-y-1.5 ${isRtl ? 'text-right' : 'text-left'}`}>
                                <label className="block text-[11px] font-black text-natural-dark">
                                  {tr('رنگ شاخه مادری:', 'لون الفرع الأمومي:', 'Maternal branch color:')}
                                </label>
                                <div className="flex items-center gap-2">
                                  <input
                                    type="color"
                                    value={branchColorConfig.maternalColor}
                                    onChange={(e) => onUpdateBranchColorConfig?.({ maternalColor: e.target.value })}
                                    className="w-8 h-8 rounded-lg cursor-pointer border border-natural-border/80 p-0.5 bg-white"
                                    id="color-picker-maternal-canvas"
                                  />
                                  <span className="text-[10px] font-mono font-bold text-natural-sub">
                                    {branchColorConfig.maternalColor}
                                  </span>
                                </div>
                              </div>
                            </div>

                            {/* Presets */}
                            <div className="space-y-1">
                              <span className="text-[10px] text-natural-sub font-bold block">
                                {tr('پالت‌های پیشنهادی:', 'الألوان المقترحة:', 'Suggested palettes:')}
                              </span>
                              <div className="grid grid-cols-2 gap-1.5">
                                {BRANCH_COLOR_PRESETS.map((preset) => {
                                  const presetLabel =
                                    preset.id === 'navy-crimson' ? tr('سرمه‌ای سلطنتی و سرخ اناری', 'كحلي ملكي وأحمر رمّاني', 'Royal Navy & Crimson') :
                                    preset.id === 'blue-rose' ? tr('آبی لاجوردی و رز یاقوتی', 'أزرق لازوردي ووردي ياقوتي', 'Cobalt Blue & Ruby Rose') :
                                    preset.id === 'teal-amber' ? tr('فیروزه‌ای نیشابور و کهربایی', 'فيروزي نيسابور وكهرماني', 'Teal & Amber Gold') :
                                    preset.id === 'olive-plum' ? tr('زیتونی کهن و بنفش شاهانه', 'زيتوني عريق وبنفسجي ملكي', 'Heritage Olive & Plum') :
                                    preset.id === 'slate-coral' ? tr('نوک‌مدادی و مرجانی گرم', 'رمادي داكن ومرجاني دافئ', 'Slate & Warm Coral') :
                                    preset.id === 'emerald-burgundy' ? tr('سبز زمردی و زرشکی تیره', 'أخضر زمردي وعنابي داكن', 'Emerald & Burgundy') :
                                    preset.name;
                                  return (
                                    <button
                                      key={preset.id}
                                      type="button"
                                      onClick={() => onUpdateBranchColorConfig?.({
                                        paternalColor: preset.paternal,
                                        maternalColor: preset.maternal,
                                        enabled: true
                                      })}
                                      className="p-1.5 rounded-lg border border-natural-border/70 hover:border-primary text-[10px] font-bold flex items-center justify-between gap-1 transition-all cursor-pointer bg-white"
                                    >
                                      <span>{presetLabel}</span>
                                      <div className="flex items-center gap-1">
                                        <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: preset.paternal }} />
                                        <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: preset.maternal }} />
                                      </div>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            {featuresVisibility?.showThemeAndAccessibilityControls !== false && onOpenThemeSettings && (
                              <button
                                type="button"
                                onClick={onOpenThemeSettings}
                                className="w-full py-1.5 px-2 bg-primary/10 hover:bg-primary/20 text-primary rounded-xl text-xs font-bold transition-colors cursor-pointer text-center"
                              >
                                {tr('باز کردن تنظیمات کامل ظاهری و رنگ‌ها', 'فتح إعدادات المظهر والألوان الكاملة', 'Open Full Theme & Color Settings')}
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 3: TOOLS & PRINT & EXPORT */}
              {controlTab === 'tools' && (
                <div className="space-y-2.5 animate-in fade-in duration-200">
                  {/* Accordion 1: Print Pedigree & Tree Feature Box */}
                  <div className="border border-amber-300/80 rounded-2xl overflow-hidden bg-white shadow-2xs transition-all">
                    <button
                      type="button"
                      onClick={() => toggleSection('printPreview')}
                      className="w-full p-2.5 bg-amber-50/80 hover:bg-amber-100/60 transition-colors flex items-center justify-between cursor-pointer select-none"
                      id="btn-accordion-print-preview"
                    >
                      <div className="flex items-center gap-1.5 font-black text-amber-950 text-xs">
                        <Printer className="w-4 h-4 text-amber-700" />
                        <span>{tr('پیش‌نمایش، چاپ و خروجی تصویر', 'المعاينة والطباعة وتصدير الصورة', 'Print Preview & Image Export')}</span>
                      </div>
                      <div className="flex items-center gap-1 text-amber-800">
                        {openSections['printPreview'] ? (
                          <ChevronUp className="w-4 h-4 text-amber-700" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-amber-800" />
                        )}
                      </div>
                    </button>

                    {openSections['printPreview'] && (
                      <div className="p-3 border-t border-amber-200 space-y-2.5 bg-amber-50/40 animate-in fade-in duration-150">
                        <p className="text-[10.5px] text-amber-900/80 leading-relaxed">
                          {tr(
                            'بازبینی جهت کاغذ، چیدمان و جزئیات نمودار در حالت پیش‌نمایش قبل از صدور دستور چاپ نهایی.',
                            'مراجعة اتجاه الورق والتخطيط وتفاصيل المخطط في وضع المعاينة قبل إصدار أمر الطباعة النهائي.',
                            'Review paper orientation, layout and diagram details in preview mode before printing or exporting.'
                          )}
                        </p>
                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              setIsControlPanelOpen(false);
                              setShowPrintPreviewModal(true);
                            }}
                            className="py-2 px-2 bg-amber-700 hover:bg-amber-800 text-white rounded-xl text-xs font-black shadow-2xs flex items-center justify-center gap-1.5 cursor-pointer active:scale-98 transition-all"
                            id="btn-tools-open-print-preview"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>{tr('پیش‌نمایش', 'معاينة', 'Preview')}</span>
                          </button>

                          <button
                            type="button"
                            onClick={handlePrintTree}
                            className="py-2 px-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-black shadow-2xs flex items-center justify-center gap-1.5 cursor-pointer active:scale-98 transition-all"
                            id="btn-tools-print-tree"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>{tr('چاپ مستقیم', 'طباعة مباشرة', 'Direct Print')}</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Accordion 3: Horizontal & Vertical Spacing + Guide Lines */}
                  <div className="border border-natural-border/70 rounded-2xl overflow-hidden bg-white shadow-2xs transition-all">
                    <button
                      type="button"
                      onClick={() => toggleSection('genHeight')}
                      className="w-full p-2.5 bg-natural-footer/30 hover:bg-natural-footer/50 transition-colors flex items-center justify-between cursor-pointer select-none"
                      id="btn-accordion-gen-height"
                    >
                      <div className="flex items-center gap-1.5 font-black text-natural-dark text-xs min-w-0">
                        <MoveVertical className="w-4 h-4 text-primary shrink-0" />
                        <span className="truncate">
                          {tr('فاصله افقی/عمودی گره‌ها و خطوط راهنما', 'التباعد الأفقي والعمودي وخطوط الإرشاد', 'Node Spacing & Guide Lines')}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-natural-sub shrink-0">
                        <span className="text-[11px] font-mono font-bold text-primary tabular-nums" dir="ltr">
                          {fmtDigits(nodeHorizontalSpacing)}×{fmtDigits(genLevelHeight)}px
                        </span>
                        {openSections['genHeight'] ? (
                          <ChevronUp className="w-4 h-4 text-primary" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-natural-sub" />
                        )}
                      </div>
                    </button>

                    {openSections['genHeight'] && (
                      <div className="p-3 border-t border-natural-border/40 space-y-3 bg-white animate-in fade-in duration-150">
                        <NodeSpacingCustomizer
                          horizontalSpacing={nodeHorizontalSpacing}
                          verticalSpacing={genLevelHeight}
                          onChangeHorizontal={setNodeHorizontalSpacing}
                          onChangeVertical={setGenLevelHeight}
                          showReset={
                            nodeHorizontalSpacing !== defaultHorizontalSpacingProp ||
                            genLevelHeight !== defaultVerticalSpacingProp
                          }
                          onReset={resetNodeSpacingToDefault}
                          treeOrientation={treeOrientation}
                          connectorStyle={connectorStyle}
                          idPrefix="canvas-tools-spacing"
                        />

                        <div className="flex items-center justify-between pt-2 border-t border-natural-border/40">
                          <div className={`flex flex-col ${isRtl ? 'text-right' : 'text-left'}`}>
                            <span className="text-xs font-bold text-natural-dark">
                              {tr('نمایش خطوط راهنمای نسل‌ها', 'إظهار الخطوط الإرشادية للأجيال', 'Show Generation Guides')}
                            </span>
                            <span className="text-[10px] text-natural-sub">
                              {tr('خطوط چین تراز بصری هر نسل', 'خطوط متقطعة لمحاذاة كل جيل بصريًا', 'Dashed visual alignment lines per generation')}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setShowGenGuideLines(!showGenGuideLines)}
                            className={`w-11 h-6 flex items-center rounded-full p-1 cursor-pointer transition-colors ${
                              showGenGuideLines ? 'bg-primary justify-end' : 'bg-natural-border justify-start'
                            }`}
                          >
                            <span className="w-4 h-4 rounded-full bg-white shadow-md transform transition-transform" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

      {/* Main Draggable/Zoomable Area - ALWAYS dir="ltr" so pan/zoom & X/Y card coordinates stay strictly consistent */}
      <div
        ref={containerRef}
        dir="ltr"
        onMouseDown={handleMouseDown}
        style={{ touchAction: 'none', WebkitTouchCallout: 'none' }}
        className={`flex-1 w-full h-full relative outline-none touch-none select-none ${
          isDragging ? 'cursor-grabbing canvas-is-dragging' : 'cursor-grab'
        } ${isEffectiveLite ? 'lite-mode-active' : ''}`}
        id="zoomable-canvas-container"
      >
        {/* Skeleton UI Loading Layer while graph calculates layout & initial zoom */}
        {!isGraphReady && nodes.length === 0 && (
          <div
            className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-[#FDFBF7]/95 backdrop-blur-md transition-opacity duration-500 pointer-events-none select-none"
            id="canvas-skeleton-loading-overlay"
            dir={dir}
          >
            <div className="flex flex-col items-center gap-6 animate-pulse" id="skeleton-container">
              {/* Root Card Skeleton */}
              <div className="w-52 h-20 bg-white border-2 border-primary/20 rounded-2xl p-3 shadow-md flex items-center gap-3">
                <div className="w-12 h-12 rounded-full bg-primary/15 border border-primary/20 shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 bg-primary/25 rounded-full w-3/4" />
                  <div className="h-2.5 bg-natural-sub/20 rounded-full w-1/2" />
                </div>
              </div>

              {/* Connecting Line */}
              <div className="w-0.5 h-8 bg-primary/20" />

              {/* Children Cards Row Skeleton */}
              <div className="flex items-center gap-4">
                <div className="w-44 h-16 bg-white border border-natural-border/70 rounded-xl p-2.5 shadow-xs flex items-center gap-2">
                  <div className="w-9 h-9 rounded-full bg-natural-sub/15 shrink-0" />
                  <div className="flex-1 space-y-1.5">
                    <div className="h-3 bg-natural-dark/20 rounded-full w-2/3" />
                    <div className="h-2 bg-natural-sub/20 rounded-full w-1/2" />
                  </div>
                </div>
                <div className="w-44 h-16 bg-white border border-natural-border/70 rounded-xl p-2.5 shadow-xs flex items-center gap-2">
                  <div className="w-9 h-9 rounded-full bg-natural-sub/15 shrink-0" />
                  <div className="flex-1 space-y-1.5">
                    <div className="h-3 bg-natural-dark/20 rounded-full w-2/3" />
                    <div className="h-2 bg-natural-sub/20 rounded-full w-1/2" />
                  </div>
                </div>
              </div>

              {/* Status Badge */}
              <div className="flex items-center gap-2 mt-4 text-xs font-bold text-natural-dark bg-white border border-natural-border px-4 py-2 rounded-full shadow-sm">
                <div className="w-2.5 h-2.5 rounded-full bg-amber-500 animate-ping" />
                <span>{t('app.loadingTree')}</span>
              </div>
            </div>
          </div>
        )}
        {/* The Transformed Layer */}
        <div
          ref={transformedLayerRef}
          className="absolute top-0 left-0"
          style={{
            transform: `translate3d(${(isDraggingRef.current || inertiaAnimRef.current !== null || cameraAnimRef.current !== null) ? panRef.current.x : pan.x}px, ${(isDraggingRef.current || inertiaAnimRef.current !== null || cameraAnimRef.current !== null) ? panRef.current.y : pan.y}px, 0) scale(${(isDraggingRef.current || inertiaAnimRef.current !== null || cameraAnimRef.current !== null) ? zoomRef.current : zoom})`,
            transformOrigin: '0 0',
            willChange: 'transform',
          }}
          id="canvas-transformed-layer"
        >
          {/* Luxury Warm Ambient Glows (Disabled in Lite Mode for maximum performance) */}
          {!isEffectiveLite && (
            <>
              <div className="absolute pointer-events-none w-[2000px] h-[2000px] left-[200px] top-[0px] ambient-glow-sun rounded-full" />
              <div className="absolute pointer-events-none w-[2500px] h-[2500px] left-[-300px] top-[300px] ambient-glow-teal rounded-full" />
              <div className="absolute pointer-events-none w-[1800px] h-[1800px] left-[1200px] top-[600px] ambient-glow-sun rounded-full animate-pulse" style={{ animationDuration: '8s' }} />

              {/* Traditional Iranian Geometric Watermark Rosette */}
              <div className="absolute pointer-events-none select-none opacity-[0.06] left-[450px] top-[100px] w-[1000px] h-[1000px] flex items-center justify-center text-primary animate-spin-slow" style={{ transformOrigin: 'center', animationDuration: '180s' }}>
                <svg viewBox="0 0 100 100" className="w-full h-full fill-current">
                  <circle cx="50" cy="50" r="45" fill="none" stroke="currentColor" strokeWidth="0.5" />
                  <circle cx="50" cy="50" r="35" fill="none" stroke="currentColor" strokeWidth="0.3" strokeDasharray="1,1" />
                  <circle cx="50" cy="50" r="10" fill="none" stroke="currentColor" strokeWidth="0.5" />
                  <path d="M 50 5 L 50 95 M 5 50 L 95 50 M 18.18 18.18 L 81.82 81.82 M 18.18 81.82 L 81.82 18.18" stroke="currentColor" strokeWidth="0.2" />
                  <polygon points="50,5 62.7,21.5 81.8,18.2 73.5,37.3 95,50 73.5,62.7 81.8,81.8 62.7,78.5 50,95 37.3,78.5 18.2,81.8 26.5,62.7 5,50 26.5,37.3 18.2,18.2 37.3,21.5" fill="none" stroke="currentColor" strokeWidth="0.4" />
                  <polygon points="50,15 58.8,28.2 73.2,26.8 66.5,39.8 80,50 66.5,60.2 73.2,73.2 58.8,71.8 50,85 41.2,71.8 26.8,73.2 33.5,60.2 20,50 33.5,39.8 26.8,26.8 41.2,28.2" fill="none" stroke="currentColor" strokeWidth="0.3" />
                  <path d="M 50 10 C 45 25, 45 25, 50 40 C 55 25, 55 25, 50 10 Z" fill="none" stroke="currentColor" strokeWidth="0.4" />
                  <path d="M 50 90 C 45 75, 45 75, 50 60 C 55 75, 55 75, 50 90 Z" fill="none" stroke="currentColor" strokeWidth="0.4" />
                  <path d="M 10 50 C 25 45, 25 45, 40 50 C 25 55, 25 55, 10 50 Z" fill="none" stroke="currentColor" strokeWidth="0.4" />
                  <path d="M 90 50 C 75 45, 75 45, 60 50 C 75 55, 75 55, 90 50 Z" fill="none" stroke="currentColor" strokeWidth="0.4" />
                </svg>
              </div>
            </>
          )}

          {/* 2. SVG Connections Layer */}
          <svg
            className="absolute top-0 left-0 pointer-events-none overflow-visible"
            style={{ width: '1px', height: '1px' }}
            id="svg-lines-container"
          >
            {/* Generation Guide Lines (Adapts cleanly to both Vertical & Horizontal layouts) */}
            {showGenGuideLines && Array.from({ length: maxGeneration }).map((_, genIdx) => {
              if (treeOrientation === 'horizontal') {
                const levelW = Math.max(185, 175 + nodeHorizontalSpacing);
                const lineX = (Math.max(0, maxGeneration - 1 - genIdx)) * levelW + 50;
                const minY = bounds.minY - 400;
                const maxY = bounds.maxY + 400;
                return (
                  <g key={`gen_align_guide_${genIdx}`} className="pointer-events-none">
                    <line
                      x1={lineX}
                      y1={minY}
                      x2={lineX}
                      y2={maxY}
                      stroke="var(--color-primary, #7D8461)"
                      strokeWidth="1.5"
                      strokeDasharray="6 6"
                      opacity="0.35"
                    />
                    <rect
                      x={lineX - 54}
                      y={bounds.minY - 56}
                      width="108"
                      height="24"
                      rx="12"
                      fill="#FDFBF7"
                      stroke="var(--color-primary, #7D8461)"
                      strokeWidth="1.2"
                      className="shadow-2xs"
                    />
                    <text
                      x={lineX}
                      y={bounds.minY - 40}
                      textAnchor="middle"
                      fill="#1A2210"
                      fontSize="11"
                      fontWeight="800"
                      fontFamily="Vazirmatn, sans-serif"
                    >
                      {t('canvas.generationLabel', { n: formatLocalizedDigits(genIdx + 1, language) })}
                    </text>
                  </g>
                );
              }
              const lineY = genIdx * genLevelHeight + 70;
              const minX = bounds.minX - 800;
              const maxX = bounds.maxX + 800;
              return (
                <g key={`gen_align_guide_${genIdx}`} className="pointer-events-none">
                  <line
                    x1={minX}
                    y1={lineY}
                    x2={maxX}
                    y2={lineY}
                    stroke="var(--color-primary, #7D8461)"
                    strokeWidth="1.5"
                    strokeDasharray="6 6"
                    opacity="0.35"
                  />
                  <rect
                    x={bounds.minX - 160}
                    y={lineY - 13}
                    width="120"
                    height="26"
                    rx="13"
                    fill="#FDFBF7"
                    stroke="var(--color-primary, #7D8461)"
                    strokeWidth="1.2"
                    className="shadow-2xs"
                  />
                  <text
                    x={bounds.minX - 100}
                    y={lineY + 4}
                    textAnchor="middle"
                    fill="#1A2210"
                    fontSize="11"
                    fontWeight="800"
                    fontFamily="Vazirmatn, sans-serif"
                  >
                    {t('canvas.generationLabel', { n: formatLocalizedDigits(genIdx + 1, language) })}
                  </text>
                </g>
              );
            })}

            {/* 3. Dedicated Spouse Relations SVG Layer (<g id="spouse-relations-layer">) */}
            {(() => {
              const shouldCullSvg = (isMobile || isEffectiveLite) && nodesToRender.length > 25;
              const cMargin = isMobile ? 380 : 480;
              const cWidth = containerRef.current?.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 800);
              const cHeight = containerRef.current?.clientHeight || (typeof window !== 'undefined' ? window.innerHeight : 600);
              const cMinX = (-qPanX - cMargin) / zoom;
              const cMaxX = (-qPanX + cWidth + cMargin) / zoom;
              const cMinY = (-qPanY - cMargin) / zoom;
              const cMaxY = (-qPanY + cHeight + cMargin) / zoom;

              return (
                <>
                  <g id="spouse-relations-layer" className="spouse-relations-group">
                    {visibleMarriageLines.map((line, idx) => {
                      const midX = line.heartX ?? (line.x1 + line.x2) / 2;
                      const midY = line.heartY ?? (line.y1 + line.y2) / 2;
                      const m1Canonical = (line.m1Id ? visibleNodeById.get(line.m1Id)?.member?.id : undefined) || line.m1Id;
                      const m2Canonical = (line.m2Id ? visibleNodeById.get(line.m2Id)?.member?.id : undefined) || line.m2Id;
                      const isKinshipSpouseEdge =
                        isKinshipPathActive &&
                        Boolean(m1Canonical && m2Canonical && kinshipPathEdgePairs.has(`${m1Canonical}::${m2Canonical}`));

                      if (shouldCullSvg && !isKinshipSpouseEdge) {
                        const lMinX = Math.min(line.x1, line.x2);
                        const lMaxX = Math.max(line.x1, line.x2);
                        const lMinY = Math.min(line.y1, line.y2);
                        const lMaxY = Math.max(line.y1, line.y2);
                        if (lMaxX < cMinX || lMinX > cMaxX || lMaxY < cMinY || lMinY > cMaxY) {
                          return null;
                        }
                      }

                      const pathD = line.pathData;
                      const casingPathD = line.casingPathData || pathD;
                      const isLineDivorced = Boolean(
                        line.isDivorced ||
                        (m1Canonical && m2Canonical && (
                          members[m1Canonical]?.divorcedSpouseIds?.includes(m2Canonical) ||
                          members[m2Canonical]?.divorcedSpouseIds?.includes(m1Canonical)
                        ))
                      );
                      const strokeColor = isKinshipSpouseEdge ? '#D97706' : (isLineDivorced ? '#94A3B8' : '#9AA189');
                      const strokeWidth = isKinshipSpouseEdge ? 4.2 : 2;
                      const groupOpacity = isKinshipPathActive && !isKinshipSpouseEdge ? 0.16 : 1;

                      const shouldAnimateSpouseEdge = !isEffectiveLite && !isDragging && isBranchExpandAnimating;
                      const spouseTransition = (isEffectiveLite || isDragging)
                        ? 'none'
                        : 'd 460ms cubic-bezier(0.22, 1, 0.36, 1), opacity 300ms ease';

                      return (
                        <g
                          key={`spouse_group_${line.id}_${line.m1Id || ''}_${line.m2Id || ''}`}
                          id={`spouse-group-${line.id}`}
                          opacity={groupOpacity}
                          className={shouldAnimateSpouseEdge ? 'tree-edge-animate-enter' : ''}
                          style={shouldAnimateSpouseEdge ? { animationDelay: `${Math.min((idx % 5) * 24, 140)}ms` } : undefined}
                        >
                          {isKinshipSpouseEdge && (
                            pathD ? (
                              <path
                                d={pathD}
                                fill="none"
                                stroke="#FCD34D"
                                strokeWidth={9}
                                strokeLinecap="round"
                                opacity={0.78}
                              />
                            ) : (
                              <line
                                x1={line.x1}
                                y1={line.y1}
                                x2={line.x2}
                                y2={line.y2}
                                stroke="#FCD34D"
                                strokeWidth={9}
                                strokeLinecap="round"
                                opacity={0.78}
                              />
                            )
                          )}
                          {pathD ? (
                            <path
                              d={casingPathD}
                              fill="none"
                              stroke="white"
                              strokeWidth={5.5}
                              strokeLinecap="round"
                              opacity={0.9}
                              style={{ transition: spouseTransition }}
                            />
                          ) : (
                            <line
                              x1={line.x1}
                              y1={line.y1}
                              x2={line.x2}
                              y2={line.y2}
                              stroke="white"
                              strokeWidth={5}
                              strokeLinecap="round"
                              opacity={0.9}
                              style={{ transition: spouseTransition }}
                            />
                          )}
                          {pathD ? (
                            <path
                              d={pathD}
                              fill="none"
                              stroke={strokeColor}
                              strokeWidth={strokeWidth}
                              strokeLinecap="round"
                              style={{ transition: spouseTransition }}
                            />
                          ) : (
                            <line
                              x1={line.x1}
                              y1={line.y1}
                              x2={line.x2}
                              y2={line.y2}
                              stroke={strokeColor}
                              strokeWidth={strokeWidth}
                              strokeLinecap="round"
                              style={{ transition: spouseTransition }}
                            />
                          )}
                          <g
                            id={`marriage-node-${line.id}`}
                            style={{
                              transform: `translate(${midX}px, ${midY}px)`,
                              transition: (isEffectiveLite || isDragging) ? 'none' : 'transform 460ms cubic-bezier(0.22, 1, 0.36, 1)',
                            }}
                            className="cursor-pointer group"
                          >
                            {isLineDivorced ? (
                              <g>
                                <title>{t('canvas.divorced')}</title>
                                <rect
                                  x="-20"
                                  y="-8"
                                  width="40"
                                  height="16"
                                  rx="8"
                                  fill="#F8FAFC"
                                  stroke="#94A3B8"
                                  strokeWidth="1.5"
                                  className="shadow-xs"
                                />
                                <text
                                  x="0"
                                  y="3.5"
                                  textAnchor="middle"
                                  fill="#475569"
                                  fontSize="8.5"
                                  fontWeight="900"
                                  className="font-vazirmatn select-none pointer-events-none"
                                >
                                  {language === 'en' ? 'Divorced' : language === 'ar' ? 'انفصال' : 'متارکه'}
                                </text>
                              </g>
                            ) : (
                              <>
                                <circle
                                  r={isKinshipSpouseEdge ? 10 : 8}
                                  fill={isKinshipSpouseEdge ? '#FEF3C7' : '#FFFFFF'}
                                  stroke={isKinshipSpouseEdge ? '#D97706' : '#9AA189'}
                                  strokeWidth={isKinshipSpouseEdge ? 2.5 : 1.8}
                                  className="shadow-xs"
                                />
                                <circle
                                  r="4"
                                  fill={isKinshipSpouseEdge ? '#F59E0B' : '#FDFBF7'}
                                  stroke={isKinshipSpouseEdge ? '#B45309' : '#9AA189'}
                                  strokeWidth="1.2"
                                />
                                <circle r="1.8" fill={isKinshipSpouseEdge ? '#78350F' : '#9AA189'} />
                              </>
                            )}
                          </g>
                        </g>
                      );
                    })}
                  </g>

                  {/* 4. Dedicated Child & Descendant Connections SVG Layer (<g id="child-connections-layer">) */}
                  <g id="child-connections-layer" className="child-connections-group">
                    {nodesToRender.map((node, idx) => {
                      if (node.isSpouseNode) return null;
                      const start = parentCoords[node.id] || parentCoords[node.member.id];
                      if (!start) return null;
                      const isHorizontal = treeOrientation === 'horizontal';
                      const endX = isHorizontal ? node.x : node.x + node.width / 2;
                      const endY = isHorizontal ? node.y + node.height / 2 : node.y;

                      const isKinshipChildEdge =
                        isKinshipPathActive &&
                        kinshipPathMemberIdSet.has(node.member.id) &&
                        (
                          (Boolean(node.member.fatherId) && kinshipPathEdgePairs.has(`${node.member.id}::${node.member.fatherId}`)) ||
                          (Boolean(node.member.motherId) && kinshipPathEdgePairs.has(`${node.member.id}::${node.member.motherId}`))
                        );

                      if (!isKinshipChildEdge && shouldCullSvg) {
                        const lineMinX = Math.min(start.x, endX);
                        const lineMaxX = Math.max(start.x, endX);
                        const lineMinY = Math.min(start.y, endY);
                        const lineMaxY = Math.max(start.y, endY);
                        if (lineMaxX < cMinX || lineMinX > cMaxX || lineMaxY < cMinY || lineMinY > cMaxY) {
                          return null;
                        }
                      }

                const midY = (start.y + endY) / 2;
                const midX = (start.x + endX) / 2;

                const strokeColor = isKinshipChildEdge ? '#D97706' : 'var(--color-primary, #7D8461)';
                const strokeWidth = isKinshipChildEdge ? 4.2 : 2;
                const groupOpacity = isKinshipPathActive && !isKinshipChildEdge ? 0.16 : 1;

                let d = '';
                if (isHorizontal) {
                  const deltaY = endY - start.y;
                  const absDeltaY = Math.abs(deltaY);
                  const deltaX = Math.abs(endX - start.x);
                  const dirX = endX >= start.x ? 1 : -1;
                  const dirY = deltaY >= 0 ? 1 : -1;
                  if (absDeltaY <= 4) {
                    d = `M ${start.x} ${start.y} L ${endX} ${endY}`;
                  } else if (connectorStyle === 'bezier') {
                    const cpOffset = Math.max(24, deltaX * 0.58);
                    d = `M ${start.x} ${start.y} C ${start.x + dirX * cpOffset} ${start.y}, ${endX - dirX * cpOffset} ${endY}, ${endX} ${endY}`;
                  } else if (connectorStyle === 'rounded') {
                    const r = Math.min(20, Math.abs(midX - start.x) * 0.45, Math.abs(endX - midX) * 0.45, absDeltaY * 0.35);
                    d = `M ${start.x} ${start.y} L ${midX - dirX * r} ${start.y} Q ${midX} ${start.y}, ${midX} ${start.y + dirY * r} L ${midX} ${endY - dirY * r} Q ${midX} ${endY}, ${midX + dirX * r} ${endY} L ${endX} ${endY}`;
                  } else {
                    d = `M ${start.x} ${start.y} L ${midX} ${start.y} L ${midX} ${endY} L ${endX} ${endY}`;
                  }
                } else {
                  const deltaX = endX - start.x;
                  const absDeltaX = Math.abs(deltaX);
                  const deltaY = Math.abs(endY - start.y);
                  const dirX = deltaX >= 0 ? 1 : -1;
                  const dirY = endY >= start.y ? 1 : -1;
                  if (absDeltaX <= 4) {
                    d = `M ${start.x} ${start.y} L ${endX} ${endY}`;
                  } else if (connectorStyle === 'bezier') {
                    const cpOffset = Math.max(24, deltaY * 0.58);
                    d = `M ${start.x} ${start.y} C ${start.x} ${start.y + dirY * cpOffset}, ${endX} ${endY - dirY * cpOffset}, ${endX} ${endY}`;
                  } else if (connectorStyle === 'rounded') {
                    const r = Math.min(20, Math.abs(midY - start.y) * 0.45, Math.abs(endY - midY) * 0.45, absDeltaX * 0.35);
                    d = `M ${start.x} ${start.y} L ${start.x} ${midY - dirY * r} Q ${start.x} ${midY}, ${start.x + dirX * r} ${midY} L ${endX - dirX * r} ${midY} Q ${endX} ${midY}, ${endX} ${midY + dirY * r} L ${endX} ${endY}`;
                  } else {
                    d = `M ${start.x} ${start.y} L ${start.x} ${midY} L ${endX} ${midY} L ${endX} ${endY}`;
                  }
                }

                const edgeWaveOffset = Math.max(0, (node.depth || 0) - expandedWaveDepthRef.current);
                const edgeEnterDelay = Math.min(edgeWaveOffset * 65 + (idx % 6) * 24, 280);
                const shouldAnimateEdgeEnter = !isEffectiveLite && !isDragging && isBranchExpandAnimating;
                const edgeTransition = (isEffectiveLite || isDragging || lodTier === 'overview')
                  ? 'none'
                  : 'd 460ms cubic-bezier(0.22, 1, 0.36, 1), opacity 300ms ease';

                return (
                  <g
                    key={`connect_${node.id}`}
                    id={`child-connect-${node.id}`}
                    opacity={groupOpacity}
                    className={shouldAnimateEdgeEnter ? 'tree-edge-animate-enter' : ''}
                    style={shouldAnimateEdgeEnter ? { animationDelay: `${edgeEnterDelay}ms` } : undefined}
                  >
                    {/* Glowing amber halo behind kinship path edge */}
                    {isKinshipChildEdge && (
                      <path
                        d={d}
                        fill="none"
                        stroke="#FCD34D"
                        strokeWidth={lodTier === 'overview' ? 9.5 : 8.5}
                        strokeLinecap="round"
                        opacity={0.78}
                      />
                    )}
                    {/* Outer white casing path */}
                    {(lodTier !== 'overview' || isKinshipChildEdge) && (
                      <path
                        d={d}
                        fill="none"
                        stroke="white"
                        strokeWidth={isKinshipChildEdge ? 5.5 : 4.5}
                        strokeLinecap="round"
                        opacity={0.85}
                        style={{ transition: edgeTransition }}
                      />
                    )}
                    {/* Inner styled connection path */}
                    <path
                      d={d}
                      fill="none"
                      stroke={strokeColor}
                      strokeWidth={isKinshipChildEdge ? (lodTier === 'overview' ? 5 : 4.2) : (lodTier === 'overview' ? 3 : strokeWidth)}
                      strokeLinecap="round"
                      style={{ transition: edgeTransition }}
                      className={(animatedFlow && !isKinshipChildEdge && !isEffectiveLite && lodTier !== 'overview') ? 'animate-line-flow' : ''}
                    />
                  </g>
                );
              })}
                  </g>
                </>
              );
            })()}
          </svg>

          {/* 3. HTML Cards Layer */}
          <div className="absolute top-0 left-0 pointer-events-none" id="html-cards-container">
            {renderedNodes.map((node, idx) => {
              const { member } = node;
              const isSelected = selectedMemberId === member.id;
              const isHighlighted = searchQuery ? filteredNodeIdSet.has(node.id) : false;
              const isGenHighlighted = highlightedGenIndex !== null && (node.depth || 0) === highlightedGenIndex;
              const isInLineagePath = showLineagePanel && lineageMemberIds.has(node.id) && lineageChain.length > 0;
              const isOnKinshipPath = isKinshipPathActive && kinshipPathMemberIdSet.has(member.id);
              const isKinshipPersonA = isKinshipPathActive && highlightedKinshipPath?.personAId === member.id;
              const isKinshipPersonB = isKinshipPathActive && highlightedKinshipPath?.personBId === member.id;
              const isKinshipCommonAncestor = isKinshipPathActive && highlightedKinshipPath?.commonAncestorId === member.id;
              const kinshipStepNum = kinshipPathStepIndexMap.get(member.id);
              const isDimmed = isKinshipPathActive
                ? !isOnKinshipPath
                : (highlightedGenIndex !== null && !isGenHighlighted && !isSelected && !isHighlighted);
              const branchDescendantCount = descendantCountById.get(member.id) || 0;
              const nodeZoomDepth = semanticZoomEnabled ? getZoomDepthForNode(node) : (node.depth || 0);
              const zoomHiddenDescCount = zoomHiddenDescendantCountById.get(member.id) || 0;
              const isZoomFrontierNode = effectiveHiddenGenCount > 0 && (
                zoomHiddenDirectParentSet.has(member.id) ||
                (nodeZoomDepth === effectiveDepthCeiling && (zoomHiddenDescCount > 0 || branchDescendantCount > 0))
              );
              const zoomFrontierDisplayCount = zoomHiddenDescCount > 0 ? zoomHiddenDescCount : branchDescendantCount;
              const handleFrontierRevealClick = () => {
                if (sliderMaxVisibleDepth < zoomMaxVisibleDepth && depthLimitGen !== null) {
                  handleDepthSliderChange(depthLimitGen + 1);
                } else {
                  centerOnMember(member.id, 300);
                }
              };

              const isCardProtectedFemale = isMemberPrivacyMasked(member);
              const { initials, bgGradient } = getAvatarConfig(
                isCardProtectedFemale ? '' : member.firstName,
                isCardProtectedFemale ? '' : member.lastName,
                member.gender
              );

              // Father and Mother lookups for detailed hover tooltip
              const father = member.fatherId ? members[member.fatherId] : null;
              const fatherName = father ? getDisplayMemberName(father, members, isPrivacyUnlocked, language) : '';
              const mother = member.motherId ? members[member.motherId] : null;
              const motherName = mother ? getMaskedMotherName(mother, members, isPrivacyUnlocked, language) : '';
              void fatherName;
              void motherName;

              // Maternal lineage check (نسب از طریق مادر است نه پدر)
              const maternalInfo = checkMaternalLineage(member, members, isPrivacyUnlocked, language);

              const branchType = branchColorConfig?.enabled
                ? getMemberBranchType(member.id, members, selectedMemberId || focalMemberId)
                : 'neutral';
              const isBranchColorActive = branchColorConfig?.enabled && branchType !== 'neutral';
              const branchColor = branchType === 'paternal'
                ? branchColorConfig.paternalColor
                : branchColorConfig.maternalColor;

              const genderBorderClass = genderBorders
                ? member.gender === 'male'
                  ? 'border-sky-300 ring-2 ring-sky-100/60 shadow-sky-100/30'
                  : 'border-rose-300 ring-2 ring-rose-100/60 shadow-rose-100/30'
                : 'border-natural-card-border/80';

              const scaleClass = cardScale === 'compact'
                ? (isSelected ? 'scale-[0.93]' : 'scale-[0.88]')
                : cardScale === 'spacious'
                ? (isSelected ? 'scale-[1.12]' : 'scale-[1.08]')
                : (isSelected ? 'scale-[1.03]' : 'scale-100');

              const kinshipCardRingClass = isKinshipPersonA
                ? 'ring-4 ring-emerald-500 border-2 border-emerald-600 shadow-[0_0_24px_rgba(16,185,129,0.52)] z-35'
                : isKinshipPersonB
                ? 'ring-4 ring-sky-500 border-2 border-sky-600 shadow-[0_0_24px_rgba(14,165,233,0.52)] z-35'
                : isOnKinshipPath
                ? 'ring-4 ring-amber-400 border-2 border-amber-500 shadow-[0_0_24px_rgba(245,158,11,0.55)] z-35'
                : '';

              const cardBorderAndShadow = kinshipCardRingClass
                ? kinshipCardRingClass
                : isGenHighlighted
                ? 'border-2 z-30'
                : isSelected
                ? 'ring-4 ring-primary/30 border-primary shadow-primary/20 shadow-lg z-30'
                : isHighlighted
                ? 'ring-4 ring-[#D5B5A1]/40 border-[#D5B5A1] shadow-[#D5B5A1]/20 shadow-lg z-30'
                : isInLineagePath
                ? 'ring-2 ring-amber-400 border-amber-500 shadow-amber-300/40 shadow-md z-25 bg-amber-50/30'
                : isBranchColorActive
                ? 'border-2 hover:shadow-lg z-20'
                : `${genderBorderClass} hover:border-primary/50 hover:shadow-lg z-20`;

              const opacityClass = isDimmed ? 'opacity-30 hover:opacity-95' : 'opacity-100';

              const isMaternalOutsideMother = !isPrivacyUnlocked && isMotherWithOutsideSpouse(member, members);

              const isTrunkRoot = (node.depth === 0 && !node.isSpouseNode) || (!member.fatherId && !node.isSpouseNode && (node.depth || 0) <= 0);

              // Privacy-safe localized display name for LOD compact & overview tiers
              const lodDisplayName = getLocalizedMemberFullName(member, language, {
                isProtectedFemale: isCardProtectedFemale,
                isMaternalOutsideMother,
                stripClanWord: true,
              }) || (language === 'en' ? 'Member' : language === 'ar' ? 'عضو الشجرة' : 'عضو شجره');

              const kinshipRoleLabel = isKinshipPersonA
                ? t('kinpath.personABadge')
                : isKinshipPersonB
                ? t('kinpath.personBBadge')
                : isKinshipCommonAncestor
                ? t('kinpath.commonAncestorBadge')
                : kinshipStepNum
                ? t('kinpath.stepBadge', { n: formatLocalizedDigits(kinshipStepNum, language) })
                : '';

              const cardWaveOffset = Math.max(0, (node.depth || 0) - expandedWaveDepthRef.current);
              const cardEnterDelay = Math.min(cardWaveOffset * 65 + (idx % 6) * 24, 280);
              const shouldPlayCardEnter = !isEffectiveLite && !isDragging && isBranchExpandAnimating;
              const isJustExpandedParent = !isEffectiveLite && recentlyExpandedParentIds.has(member.id);
              const cardPosTransition = (isDragging || isEffectiveLite)
                ? 'none'
                : 'left 460ms cubic-bezier(0.22, 1, 0.36, 1), top 460ms cubic-bezier(0.22, 1, 0.36, 1), opacity 280ms ease';

              // LOD Tier 3: Macroscopic Overview Mode (zoom < 28%)
              if (lodTier === 'overview') {
                const overviewBgClass = isKinshipPersonA
                  ? 'bg-emerald-700 text-white border-2 border-emerald-200 ring-4 ring-emerald-400/70 z-35'
                  : isKinshipPersonB
                  ? 'bg-sky-700 text-white border-2 border-sky-200 ring-4 ring-sky-400/70 z-35'
                  : isOnKinshipPath
                  ? 'bg-amber-600 text-white border-2 border-amber-200 ring-4 ring-amber-400/70 z-35'
                  : isTrunkRoot
                  ? 'bg-amber-900 text-amber-50 border-2 border-amber-400'
                  : isSelected
                  ? 'bg-amber-600 text-white border-2 border-amber-200 ring-4 ring-amber-400/50 z-30'
                  : isHighlighted
                  ? 'bg-emerald-700 text-white border-2 border-emerald-200 ring-4 ring-emerald-400/40 z-30'
                  : member.gender === 'female'
                  ? 'bg-rose-100 text-rose-950 border-2 border-rose-500'
                  : 'bg-sky-100 text-sky-950 border-2 border-sky-500';

                return (
                  <div
                    key={`canvas_card_${node.id}`}
                    id={`member-card-${node.id}`}
                    data-member-id={member.id}
                    dir={dir}
                    style={{
                      position: 'absolute',
                      left: `${node.x}px`,
                      top: `${node.y}px`,
                      width: `${node.width}px`,
                      height: `${node.height}px`,
                      opacity: isDimmed ? 0.25 : 1,
                      transition: cardPosTransition,
                      ...(shouldPlayCardEnter ? { animationDelay: `${cardEnterDelay}ms` } : {}),
                    }}
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (Date.now() - lastTouchSelectTimeRef.current < 600) return;
                      dragDistanceRef.current = 0;
                      if (isCardProtectedFemale) {
                        setPendingGenderFilter('all');
                        setPrivacyPasscode('');
                        setPasscodeError('');
                        setIsPrivacyPasscodeModalOpen(true);
                        return;
                      }
                      onSelectMember(member.id);
                    }}
                    className={`traditional-card absolute pointer-events-auto rounded-xl px-2 flex flex-col items-center justify-center text-center cursor-pointer shadow-sm ${overviewBgClass} ${shouldPlayCardEnter ? 'tree-card-animate-enter' : ''} ${isJustExpandedParent ? 'tree-branch-just-expanded' : ''}`}
                  >
                    <span className="font-black text-[22px] leading-tight line-clamp-2 w-full px-1">
                      {lodDisplayName}
                    </span>
                    {isOnKinshipPath && kinshipRoleLabel && (
                      <span className="mt-1 px-2 py-0.5 rounded bg-black/25 text-white text-[13px] font-black">
                        {kinshipRoleLabel}
                      </span>
                    )}
                    {node.hasChildren && node.isCollapsed && branchDescendantCount > 0 ? (
                      <button
                        type="button"
                        onTouchStart={(e) => e.stopPropagation()}
                        onTouchEnd={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          skipNextAutoCenterRef.current = true;
                          toggleCollapse(member.id);
                        }}
                        title={tr('باز کردن این شاخه', 'فتح هذا الفرع', 'Expand this branch')}
                        className="mt-1 px-2.5 py-0.5 bg-amber-600 text-white rounded-md text-[15px] font-black shadow-xs cursor-pointer"
                        id={`btn-collapse-toggle-${member.id}`}
                      >
                        +{formatLocalizedDigits(branchDescendantCount, language)}
                      </button>
                    ) : (
                      isZoomFrontierNode &&
                      zoomFrontierDisplayCount > 0 && (
                        <button
                          type="button"
                          onTouchStart={(e) => e.stopPropagation()}
                          onTouchEnd={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleFrontierRevealClick();
                          }}
                          title={t('canvas.revealAllGens')}
                          className="mt-1 px-2.5 py-0.5 bg-sky-700 hover:bg-sky-800 text-white rounded-md text-[14px] font-black shadow-xs cursor-pointer"
                          id={`btn-zoom-reveal-${member.id}`}
                        >
                          +{formatLocalizedDigits(zoomFrontierDisplayCount, language)} ▾
                        </button>
                      )
                    )}
                  </div>
                );
              }

              // LOD Tier 2: Compact Summary Mode (28% <= zoom < 52%)
              if (lodTier === 'compact') {
                return (
                  <div
                    key={`canvas_card_${node.id}`}
                    id={`member-card-${node.id}`}
                    data-member-id={member.id}
                    dir={dir}
                    style={{
                      position: 'absolute',
                      left: `${node.x}px`,
                      top: `${node.y}px`,
                      width: `${node.width}px`,
                      height: `${node.height}px`,
                      opacity: isDimmed ? 0.28 : 1,
                      transition: cardPosTransition,
                      ...(shouldPlayCardEnter ? { animationDelay: `${cardEnterDelay}ms` } : {}),
                    }}
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (Date.now() - lastTouchSelectTimeRef.current < 600) return;
                      dragDistanceRef.current = 0;
                      if (isCardProtectedFemale) {
                        setPendingGenderFilter('all');
                        setPrivacyPasscode('');
                        setPasscodeError('');
                        setIsPrivacyPasscodeModalOpen(true);
                        return;
                      }
                      onSelectMember(member.id);
                    }}
                    className={`traditional-card absolute pointer-events-auto flex flex-col justify-center items-center text-center px-2.5 py-1.5 ${
                      isTrunkRoot
                        ? 'trunk-root-plaque rounded-xl text-amber-50'
                        : `branch-name-plaque ${member.isDeceased ? 'member-deceased' : ''} rounded-xl`
                    } cursor-pointer ${cardBorderAndShadow} ${opacityClass} ${shouldPlayCardEnter ? 'tree-card-animate-enter' : ''} ${isJustExpandedParent ? 'tree-branch-just-expanded' : ''}`}
                  >
                    {isOnKinshipPath && kinshipRoleLabel && (
                      <div
                        className={`absolute -top-3 ${isRtl ? 'right-2' : 'left-2'} px-2 py-0.5 rounded-full text-[9px] font-black shadow-md z-40 flex items-center gap-1 pointer-events-none ${
                          isKinshipPersonA
                            ? 'bg-emerald-700 text-white'
                            : isKinshipPersonB
                            ? 'bg-sky-700 text-white'
                            : isKinshipCommonAncestor
                            ? 'bg-amber-400 text-amber-950 border border-amber-500'
                            : 'bg-[#9A6B2F] text-white'
                        }`}
                      >
                        {isKinshipCommonAncestor && <Crown className="w-2.5 h-2.5 shrink-0" />}
                        <span>{kinshipRoleLabel}</span>
                      </div>
                    )}
                    <div
                      className={`absolute top-1.5 right-3 left-3 h-[2px] rounded-full ${
                        member.isDeceased
                          ? 'bg-stone-500/60'
                          : member.gender === 'male'
                          ? 'bg-[#1B4332]/70 dark:bg-emerald-400/70'
                          : member.gender === 'female'
                          ? 'bg-rose-500/70'
                          : 'bg-[#9A6B2F]/70'
                      }`}
                    />
                    <h4 className={`font-black text-[15px] leading-snug line-clamp-2 w-full ${isTrunkRoot ? 'text-[#FFFDE6]' : 'text-slate-950 dark:text-white'}`}>
                      {lodDisplayName}
                    </h4>
                    <div className={`mt-1 flex items-center justify-center gap-1.5 text-[10.5px] font-bold tabular-nums ${isTrunkRoot ? 'text-amber-300' : 'text-stone-600 dark:text-amber-200/80'}`}>
                      <span>{t('canvas.generationLabel', { n: formatLocalizedDigits(nodeZoomDepth + 1, language) })}</span>
                      {branchDescendantCount > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{t('canvas.descendantsCount', { n: formatLocalizedDigits(branchDescendantCount, language) })}</span>
                        </>
                      )}
                    </div>
                    {node.hasChildren ? (
                      node.isCollapsed ? (
                        <button
                          type="button"
                          onTouchStart={(e) => e.stopPropagation()}
                          onTouchEnd={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            skipNextAutoCenterRef.current = true;
                            toggleCollapse(member.id);
                          }}
                          className="absolute -bottom-3 left-1/2 -translate-x-1/2 h-6 px-2 rounded-full shadow-md flex items-center justify-center gap-0.5 transition-all z-40 active:scale-90 cursor-pointer pointer-events-auto text-[11px] font-black border bg-amber-600 text-white border-amber-700 hover:bg-amber-700"
                          id={`btn-collapse-toggle-${member.id}`}
                        >
                          <span>+{formatLocalizedDigits(Math.max(1, branchDescendantCount), language)}</span>
                        </button>
                      ) : isZoomFrontierNode && zoomFrontierDisplayCount > 0 ? (
                        <button
                          type="button"
                          onTouchStart={(e) => e.stopPropagation()}
                          onTouchEnd={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleFrontierRevealClick();
                          }}
                          className="absolute -bottom-3 left-1/2 -translate-x-1/2 h-6 px-2 rounded-full shadow-md flex items-center justify-center gap-0.5 transition-all z-40 active:scale-90 cursor-pointer pointer-events-auto text-[11px] font-black border bg-sky-700 text-white border-sky-800 hover:bg-sky-800"
                          id={`btn-zoom-reveal-${member.id}`}
                        >
                          <span>+{formatLocalizedDigits(zoomFrontierDisplayCount, language)} ▾</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onTouchStart={(e) => e.stopPropagation()}
                          onTouchEnd={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            skipNextAutoCenterRef.current = true;
                            toggleCollapse(member.id);
                          }}
                          className="absolute -bottom-3 left-1/2 -translate-x-1/2 h-6 px-2 rounded-full shadow-md flex items-center justify-center gap-0.5 transition-all z-40 active:scale-90 cursor-pointer pointer-events-auto text-[11px] font-black border bg-white text-natural-dark border-natural-border hover:border-primary"
                          id={`btn-collapse-toggle-${member.id}`}
                        >
                          <ChevronUp className="w-3.5 h-3.5" />
                        </button>
                      )
                    ) : (
                      isZoomFrontierNode &&
                      zoomFrontierDisplayCount > 0 && (
                        <button
                          type="button"
                          onTouchStart={(e) => e.stopPropagation()}
                          onTouchEnd={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleFrontierRevealClick();
                          }}
                          className="absolute -bottom-3 left-1/2 -translate-x-1/2 h-6 px-2 rounded-full shadow-md flex items-center justify-center gap-0.5 transition-all z-40 active:scale-90 cursor-pointer pointer-events-auto text-[11px] font-black border bg-sky-700 text-white border-sky-800 hover:bg-sky-800"
                          id={`btn-zoom-reveal-${member.id}`}
                        >
                          <span>+{formatLocalizedDigits(zoomFrontierDisplayCount, language)} ▾</span>
                        </button>
                      )
                    )}
                  </div>
                );
              }

              return (
                <div
                  key={`canvas_card_${node.id}`}
                  id={`member-card-${node.id}`}
                  data-member-id={member.id}
                  dir={dir}
                  style={{
                    position: 'absolute',
                    left: `${node.x}px`,
                    top: `${node.y}px`,
                    width: `${node.width}px`,
                    height: `${node.height}px`,
                    opacity: isDimmed ? 0.28 : 1,
                    textAlign: 'center',
                    transition: cardPosTransition,
                    ...(shouldPlayCardEnter ? { animationDelay: `${cardEnterDelay}ms` } : {}),
                    ...(isGenHighlighted && !isOnKinshipPath ? {
                      borderColor: highlightColor,
                      boxShadow: isEffectiveLite ? 'none' : `0 0 0 3.5px ${highlightColor}50, 0 12px 28px -4px ${highlightColor}45`,
                    } : isBranchColorActive && !isSelected && !isHighlighted && !isInLineagePath && !isOnKinshipPath ? {
                      borderColor: branchColor,
                      boxShadow: isEffectiveLite ? 'none' : `0 0 0 1.5px ${branchColor}40, 0 6px 16px -2px ${branchColor}25`,
                    } : {}),
                  }}
                  onMouseDown={(e) => {
                    // Prevent canvas background dragging from stealing card selection
                    e.stopPropagation();
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (Date.now() - lastTouchSelectTimeRef.current < 600) return;
                    dragDistanceRef.current = 0;
                    if (isCardProtectedFemale) {
                      setPendingGenderFilter('all');
                      setPrivacyPasscode('');
                      setPasscodeError('');
                      setIsPrivacyPasscodeModalOpen(true);
                      return;
                    }
                    onSelectMember(member.id);
                  }}
                  onMouseEnter={(e) => {
                    if (isCardProtectedFemale) return;
                    handleCardMouseEnter(e, member, nodeZoomDepth);
                  }}
                  onMouseLeave={handleCardMouseLeave}
                  className={`traditional-card absolute pointer-events-auto flex flex-col justify-center items-center text-center px-2.5 py-2 ${
                    isTrunkRoot
                      ? 'trunk-root-plaque rounded-xl text-amber-50'
                      : `branch-name-plaque ${member.isDeceased ? 'member-deceased' : ''} rounded-xl`
                  } cursor-pointer group ${isEffectiveLite ? '' : 'hover:shadow-lg'} ${scaleClass} ${cardBorderAndShadow} ${opacityClass} ${shouldPlayCardEnter ? 'tree-card-animate-enter' : ''} ${isJustExpandedParent ? 'tree-branch-just-expanded' : ''}`}
                >
                  {/* Kinship Path Highlight Badge (Person A / Person B / Common Ancestor / Step N) */}
                  {isOnKinshipPath && kinshipRoleLabel && (
                    <div
                      className={`absolute -top-3.5 ${isRtl ? 'right-2' : 'left-2'} px-2 py-0.5 rounded-md text-[9px] font-black shadow-md z-40 flex items-center gap-1 pointer-events-none ${
                        isKinshipPersonA
                          ? 'bg-[#1B4332] text-white'
                          : isKinshipPersonB
                          ? 'bg-sky-700 text-white'
                          : isKinshipCommonAncestor
                          ? 'bg-amber-400 text-amber-950 border border-amber-500'
                          : 'bg-[#9A6B2F] text-white'
                      }`}
                      id={`kinship-role-badge-${member.id}`}
                    >
                      {isKinshipCommonAncestor && <Crown className="w-2.5 h-2.5 shrink-0" />}
                      <span>{kinshipRoleLabel}</span>
                    </div>
                  )}

                  {/* Generation Highlight Badge */}
                  {isGenHighlighted && !isOnKinshipPath && (
                    <div
                      className="absolute -top-3.5 right-2 px-2 py-0.5 rounded-md text-[9px] font-black text-white shadow-md z-40 flex items-center gap-1 pointer-events-none"
                      style={{ backgroundColor: highlightColor }}
                    >
                      <Sparkles className="w-2.5 h-2.5 text-white" />
                      <span>{t('canvas.generationLabel', { n: formatLocalizedDigits((node.depth || 0) + 1, language) })}</span>
                    </div>
                  )}

                  {/* Branch Color Badge (Paternal vs Maternal) */}
                  {isBranchColorActive && !isGenHighlighted && !isInLineagePath && !isOnKinshipPath && (
                    <div
                      className="absolute -top-3 right-2 px-2 py-0.5 rounded-md text-[8.5px] font-black text-white shadow-sm z-35 pointer-events-none flex items-center gap-1 border border-white/40"
                      style={{ backgroundColor: branchColor }}
                    >
                      <span>{branchType === 'paternal' ? t('canvas.paternalBranch') : t('canvas.maternalBranch')}</span>
                    </div>
                  )}

                  {/* Root Ancestor Badge for Lineage */}
                  {isInLineagePath && lineageChain[0]?.id === member.id && !isGenHighlighted && (
                    <div className="absolute -top-3.5 right-2 px-2 py-0.5 rounded-md text-[9px] font-black text-amber-950 bg-amber-300 border border-amber-400 shadow-sm z-40 flex items-center gap-1 pointer-events-none">
                      <Award className="w-2.5 h-2.5 text-amber-900" />
                      <span>{tr('فرد اول (نیاکانی)', 'الشخص الأول (الجد الأعلى)', 'Root Ancestor')}</span>
                    </div>
                  )}

                  {/* Quick Hide Button (Top Left) */}
                  {mergedCardConfig.showHideMemberButton !== false && (
                    <button
                      type="button"
                      onTouchStart={(e) => e.stopPropagation()}
                      onTouchEnd={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        hideMember(member.id);
                      }}
                      title={tr('مخفی‌سازی این شخص', 'إخفاء هذا الشخص', 'Hide this member')}
                      className="absolute top-1.5 left-1.5 p-1 rounded-md bg-white/90 hover:bg-red-500 hover:text-white text-stone-500 border border-stone-200/80 opacity-0 group-hover:opacity-100 transition-opacity z-40 cursor-pointer shadow-xs"
                      id={`btn-hide-member-${member.id}`}
                    >
                      <EyeOff className="w-3 h-3" />
                    </button>
                  )}

                  {/* Subtle Archival Hairline Status Rule */}
                  {mergedCardConfig.showGenderStrip !== false && (
                    <div
                      className={`absolute top-1.5 right-3 left-3 rounded-full transition-all ${
                        isGenHighlighted || isBranchColorActive ? 'h-[2.5px]' : 'h-[2px]'
                      } ${
                        isGenHighlighted || isBranchColorActive
                          ? ''
                          : isTrunkRoot
                            ? 'bg-amber-400/80'
                            : member.isDeceased
                              ? 'bg-stone-500/65 dark:bg-stone-400/55'
                              : member.gender === 'male'
                                ? 'bg-[#1B4332]/75 dark:bg-emerald-400/75'
                                : member.gender === 'female'
                                  ? 'bg-rose-500/70 dark:bg-rose-400/75'
                                  : 'bg-[#9A6B2F]/75'
                      }`}
                      style={
                        isGenHighlighted
                          ? { backgroundColor: highlightColor }
                          : isBranchColorActive
                          ? { backgroundColor: branchColor }
                          : undefined
                      }
                    />
                  )}

                  <div className="flex flex-col items-center justify-center text-center w-full min-h-full relative py-0.5 overflow-visible" id={`card-inner-${member.id}`}>
                    <div className="min-w-0 text-center flex flex-col items-center justify-center gap-0.5 w-full overflow-visible" id={`info-wrapper-${member.id}`}>
                      {/* Avatar Thumbnail or Icon Circle */}
                      {mergedCardConfig.showAvatar && (
                        isSelected && member.avatar && !isCardProtectedFemale ? (
                          <button
                            type="button"
                            onTouchStart={(e) => e.stopPropagation()}
                            onTouchEnd={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation();
                              setLightboxMember(member);
                            }}
                            title={tr('کلیک برای بزرگ‌نمایی و شفاف‌سازی عکس', 'انقر لتكبير وتحسين الصورة', 'Click to enlarge & enhance portrait')}
                            className="group/avatar relative w-8 h-8 rounded-full overflow-hidden border-2 border-amber-400 shadow-sm shrink-0 flex items-center justify-center text-xs font-bold cursor-pointer hover:scale-110 transition-transform"
                            id={`btn-tree-card-zoom-portrait-${member.id}`}
                          >
                            <LazyAvatar
                              src={member.avatar}
                              alt={member.firstName || ''}
                              size={64}
                              className="w-full h-full object-cover"
                              fallbackIcon={renderNodeIcon(nodeIcon)}
                            />
                            <span className="print-hide absolute inset-0 bg-black/0 group-hover/avatar:bg-black/40 flex items-center justify-center opacity-0 group-hover/avatar:opacity-100 transition-opacity">
                              <ZoomIn className="w-3.5 h-3.5 text-white" />
                            </span>
                          </button>
                        ) : (
                          <div className="w-7 h-7 rounded-full overflow-hidden border border-[#9A6B2F]/40 shadow-2xs shrink-0 flex items-center justify-center text-xs font-bold"
                            style={{
                              background: (member.avatar && !isCardProtectedFemale)
                                ? 'none' 
                                : bgGradient,
                              color: (member.avatar && !isCardProtectedFemale) ? 'inherit' : '#334155',
                            }}
                          >
                            {(member.avatar && !isCardProtectedFemale) ? (
                              <LazyAvatar
                                src={member.avatar}
                                alt={member.firstName || ''}
                                size={56}
                                className="w-full h-full object-cover"
                                fallbackIcon={renderNodeIcon(nodeIcon)}
                              />
                            ) : (
                              renderNodeIcon(nodeIcon)
                            )}
                          </div>
                        )
                      )}

                      {/* Dignified Root Ancestor Archival Label */}
                      {isTrunkRoot && (
                        <div className="flex items-center gap-1 text-[9px] text-amber-300 font-black tracking-wide mb-0.5">
                          <Crown className="w-2.5 h-2.5 text-amber-300 shrink-0" />
                          <span>{t('canvas.mainTrunk')}</span>
                        </div>
                      )}

                      {/* Former / Divorced / Current Spouse Badge on Spouse Card */}
                      {node.isSpouseNode && node.partnerId && (() => {
                        const partner = members[node.partnerId];
                        const pSpouseIds = partner
                          ? (partner.spouseIds && partner.spouseIds.length > 0
                              ? partner.spouseIds
                              : (partner.spouseId ? [partner.spouseId] : []))
                          : [];
                        const pAllSpouses = pSpouseIds.map((id) => members[id]).filter(Boolean);
                        const spStatus = partner ? getSpouseRelationStatus(partner, member, pAllSpouses) : null;
                        if (spStatus?.isDivorced) {
                          return (
                            <div className="flex items-center gap-1 text-[9px] font-black px-1.5 py-0.2 rounded-full bg-amber-100 dark:bg-amber-950/80 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-700 shadow-2xs mb-0.5" title={t('canvas.divorced')}>
                              <span>{t('canvas.divorced')}</span>
                            </div>
                          );
                        }
                        if (spStatus?.isDeceasedFormer) {
                          return (
                            <div className="flex items-center gap-1 text-[9px] font-black px-1.5 py-0.2 rounded-full bg-stone-200/95 dark:bg-stone-800/90 text-stone-800 dark:text-stone-200 border border-stone-400/80 dark:border-stone-600 shadow-2xs mb-0.5" title={t('canvas.formerSpouseBadge')}>
                              <span>{t('canvas.formerSpouseBadge')}</span>
                            </div>
                          );
                        }
                        if (spStatus?.isCurrentExplicit && spStatus.hasFormerSpouse) {
                          return (
                            <div className="flex items-center gap-1 text-[9px] font-black px-1.5 py-0.2 rounded-full bg-emerald-100/95 dark:bg-emerald-950/80 text-emerald-900 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-700 shadow-2xs mb-0.5" title={t('canvas.currentSpouseBadge')}>
                              <span>{t('canvas.currentSpouseBadge')}</span>
                            </div>
                          );
                        }
                        return null;
                      })()}
                      {(() => {
                        const rawClan = (member.clan || '').trim();
                        const cleanClan = rawClan.replace(/خاندان\s*/g, '').trim();
                        const isMaternalOutsideMotherCard = !isPrivacyUnlocked && isMotherWithOutsideSpouse(member, members);
                        const isNodeNameMasked = isMemberPrivacyMasked(member);

                        const localizedParts = getLocalizedMemberFirstLast(member, language, {
                          isProtectedFemale: isNodeNameMasked,
                          isMaternalOutsideMother: isMaternalOutsideMotherCard,
                          stripClanWord: true,
                        });
                        const memberFirstName = localizedParts.firstName;
                        const memberLastName = localizedParts.lastName;

                        const displayClan = getLocalizedText(cleanClan, language);
                        const hasDistinctClan = Boolean(
                          mergedCardConfig.showClanBadge !== false &&
                          displayClan &&
                          displayClan.toLowerCase() !== memberLastName.toLowerCase()
                        );
                        const fallbackTitle = (!memberFirstName && !memberLastName)
                          ? (language === 'en' ? 'Member' : language === 'ar' ? 'عضو الشجرة' : 'عضو شجره')
                          : '';

                        return (
                          <h4 className={`${
                            mergedCardConfig.nameFontWeight === 'bold'
                              ? 'font-bold'
                              : mergedCardConfig.nameFontWeight === 'extrabold'
                              ? 'font-extrabold'
                              : 'font-black'
                          } ${
                            mergedCardConfig.nameFont === 'nastaliq'
                              ? 'font-nastaliq'
                              : mergedCardConfig.nameFont === 'sahel'
                              ? 'font-sahel'
                              : mergedCardConfig.nameFont === 'shabnam'
                              ? 'font-shabnam'
                              : mergedCardConfig.nameFont === 'samim'
                              ? 'font-samim'
                              : mergedCardConfig.nameFont === 'yekan'
                              ? 'font-yekan'
                              : 'font-vazirmatn'
                          } ${cardFontStyles.nameSizeClass} tracking-tight leading-snug flex items-center justify-center flex-wrap gap-1 text-center w-full px-1 my-0.5`}>
                            {hasDistinctClan && (
                              <span className={`${
                                isTrunkRoot
                                  ? 'text-amber-200 bg-amber-950/80 border-amber-400/60'
                                  : 'text-emerald-950 dark:text-emerald-200 bg-emerald-100/90 dark:bg-emerald-950/80 border-emerald-500/60 dark:border-emerald-600'
                              } ${cardFontStyles.clanBadgeClass} rounded-md border font-black shrink-0 leading-none shadow-2xs`}>
                                {displayClan}
                              </span>
                            )}

                            {memberFirstName && (
                              <span
                                className={`member-firstname ${
                                  isTrunkRoot
                                    ? 'text-[#FFFDE6]'
                                    : 'text-slate-950 dark:text-white'
                                } font-black`}
                                style={{
                                  color: isTrunkRoot ? '#FFFDE6' : (mergedCardConfig.firstNameColor || '#000000'),
                                }}
                              >
                                {memberFirstName}
                              </span>
                            )}

                            {memberLastName && (
                              <span
                                className={`member-lastname ${
                                  isTrunkRoot
                                    ? 'text-[#FBBF24]'
                                    : 'text-amber-950 dark:text-amber-300'
                                } font-extrabold`}
                                style={{
                                  color: isTrunkRoot ? '#FBBF24' : (mergedCardConfig.lastNameColor || '#5C240A'),
                                }}
                              >
                                {memberLastName}
                              </span>
                            )}

                            {member.officialName && !isCardProtectedFemale && (
                              <span
                                className="text-[8.5px] font-bold text-amber-900/90 dark:text-amber-200/90 bg-amber-400/20 border border-amber-500/35 rounded px-1 py-0.2 shrink-0 leading-none max-w-full truncate"
                                title={`${t('detail.officialId')} ${getLocalizedText(member.officialName, language)}`}
                              >
                                ({getLocalizedText(member.officialName, language)})
                              </span>
                            )}

                            {fallbackTitle && (
                              <span
                                className={`member-fallback ${
                                  isTrunkRoot
                                    ? 'text-[#FFFDE6]'
                                    : 'text-slate-950 dark:text-white'
                                } font-black`}
                                style={{
                                  color: isTrunkRoot ? '#FFFDE6' : '#000000',
                                }}
                              >
                                {fallbackTitle}
                              </span>
                            )}

                            {isNodeNameMasked && (
                              <button
                                type="button"
                                title={t('canvas.protected')}
                                onTouchStart={(e) => e.stopPropagation()}
                                onTouchEnd={(e) => e.stopPropagation()}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setPendingGenderFilter('all');
                                  setPrivacyPasscode('');
                                  setPasscodeError('');
                                  setIsPrivacyPasscodeModalOpen(true);
                                }}
                                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-amber-500/20 text-amber-800 dark:text-amber-300 rounded text-[9px] font-bold cursor-pointer hover:bg-amber-500/30 transition-colors"
                              >
                                <Lock className="w-2.5 h-2.5" />
                                <span>{t('canvas.protected')}</span>
                              </button>
                            )}
                          </h4>
                        );
                      })()}
                      
                      {/* Dignified Life Period / Deceased Indicator / Occupation */}
                      {!isCardProtectedFemale && ((member.birthDate || member.deathDate || member.isDeceased) && (mergedCardConfig.showLifespanYears || mergedCardConfig.showAge)) ? (
                        <div className={`mt-0.5 flex items-center justify-center gap-1.5 text-center w-full mx-auto ${isTrunkRoot ? 'text-amber-300' : 'text-stone-600 dark:text-amber-200/85'}`}>
                          {member.isDeceased && (
                            <span
                              className={`inline-block w-1.5 h-1.5 rounded-full shrink-0 ${isTrunkRoot ? 'bg-amber-300/80' : 'bg-[#7D6B58] dark:bg-amber-300/60'}`}
                              aria-hidden="true"
                            />
                          )}
                          <span className={`${cardFontStyles.lifePeriodClass} font-mono font-bold tracking-tight leading-none tabular-nums`}>
                            {getLifePeriodString(member, mergedCardConfig.showLifespanYears, mergedCardConfig.showAge, language)}
                          </span>
                        </div>
                      ) : (!isCardProtectedFemale && mergedCardConfig.showOccupation && member.occupation) ? (
                        <span className={`${cardFontStyles.occupationClass} mt-0.5 ${isTrunkRoot ? 'text-amber-200/90' : 'text-[#1B4332] dark:text-emerald-300'} font-bold truncate leading-none max-w-[92%] mx-auto text-center flex items-center justify-center`}>
                          {getLocalizedText(member.occupation, language)}
                        </span>
                      ) : (!isCardProtectedFemale && member.isDeceased) ? (
                        <span className={`mt-0.5 text-[9px] font-bold tracking-wide leading-none ${isTrunkRoot ? 'text-amber-200/80' : 'text-[#6B5A48] dark:text-stone-400'}`}>
                          {t('detail.deceased')}
                        </span>
                      ) : null}

                      {/* Subtitle for member married to relative or belonging to multi-spouse union */}
                      {!isCardProtectedFemale && mergedCardConfig.showSpouseSubtitle && (() => {
                        const sIds = (member.spouseIds && member.spouseIds.length > 0)
                          ? member.spouseIds
                          : (member.spouseId ? [member.spouseId] : []);

                        const allSpousesList = sIds.map((id) => members[id]).filter(Boolean);

                        if (node.isSpouseNode) {
                          // If this spouse card belongs to an external/multi-spouse person who ALSO has other spouses besides node.partnerId,
                          // display their other spouse(s) right on the card so cross-branch marriages remain unmistakable.
                          const otherSpouses = sIds
                            .filter((id) => id && id !== node.partnerId)
                            .map((id) => members[id])
                            .filter(Boolean);
                          if (otherSpouses.length === 0) return null;
                          return (
                            <div className="flex flex-col items-center gap-0.5 max-w-[95%] mt-1">
                              {otherSpouses.slice(0, 2).map((sp, spIdx) => {
                                const isSpOutsideMother = !isPrivacyUnlocked && isMotherWithOutsideSpouse(sp, members);
                                const isSpouseMasked = isMemberPrivacyMasked(sp);
                                const spDisplayName = getLocalizedMemberFullName(sp, language, {
                                  isProtectedFemale: isSpouseMasked,
                                  isMaternalOutsideMother: isSpOutsideMother,
                                });
                                const spStatus = getSpouseRelationStatus(member, sp, allSpousesList);
                                return (
                                  <span
                                    key={`other_sp_badge_${sp.id}_${spIdx}`}
                                    className={`${cardFontStyles.spouseSubtitleClass} ${
                                      spStatus.isDivorced
                                        ? 'text-amber-900 dark:text-amber-200 bg-amber-100/90 dark:bg-amber-950/80 border border-amber-300 dark:border-amber-700'
                                        : spStatus.isDeceasedFormer
                                        ? 'text-stone-700 dark:text-stone-200 bg-stone-200/90 dark:bg-stone-800/80 border border-stone-300 dark:border-stone-600'
                                        : 'text-[#8C5E3C] bg-[#8C5E3C]/10 border border-[#8C5E3C]/20'
                                    } px-1.5 py-0.5 rounded-md font-bold truncate max-w-full leading-none flex items-center gap-1`}
                                  >
                                    <span>
                                      {spStatus.isFormer
                                        ? t('canvas.formerSpouse')
                                        : spStatus.isCurrentExplicit
                                        ? t('canvas.currentSpouse')
                                        : t('canvas.otherSpouse')}{' '}
                                      {spDisplayName}
                                    </span>
                                    {isSpouseMasked && <Lock className="w-2.5 h-2.5 inline-block text-amber-700" />}
                                  </span>
                                );
                              })}
                            </div>
                          );
                        }

                        const relevantSpouses = allSpousesList.filter((sp) => {
                          const spStatus = getSpouseRelationStatus(member, sp, allSpousesList);
                          return Boolean(sp.fatherId || sp.motherId || allSpousesList.length > 1 || spStatus.isFormer);
                        });
                        if (relevantSpouses.length === 0) return null;
                        return (
                          <div className="flex flex-col items-center gap-0.5 max-w-[95%] mt-1">
                            {relevantSpouses.map((sp, spIdx) => {
                              const isSpOutsideMother = !isPrivacyUnlocked && isMotherWithOutsideSpouse(sp, members);
                              const isSpouseMasked = isMemberPrivacyMasked(sp);
                              const spDisplayName = getLocalizedMemberFullName(sp, language, {
                                isProtectedFemale: isSpouseMasked,
                                isMaternalOutsideMother: isSpOutsideMother,
                              });
                              const spStatus = getSpouseRelationStatus(member, sp, allSpousesList);
                              return (
                                <span
                                  key={`sp_badge_${sp.id}_${spIdx}`}
                                  className={`${cardFontStyles.spouseSubtitleClass} ${
                                    spStatus.isDivorced
                                      ? 'text-amber-900 dark:text-amber-200 bg-amber-100/90 dark:bg-amber-950/80 border border-amber-300 dark:border-amber-700'
                                      : spStatus.isDeceasedFormer
                                      ? 'text-stone-700 dark:text-stone-200 bg-stone-200/90 dark:bg-stone-800/80 border border-stone-300 dark:border-stone-600'
                                      : 'text-[#8C5E3C] bg-[#8C5E3C]/10 border border-[#8C5E3C]/20'
                                  } px-1.5 py-0.5 rounded-md font-bold truncate max-w-full leading-none flex items-center gap-1`}
                                >
                                  <span>
                                    {spStatus.isFormer
                                      ? t('canvas.formerSpouse')
                                      : spStatus.isCurrentExplicit
                                      ? t('canvas.currentSpouse')
                                      : t('canvas.spouseLabel')}{' '}
                                    {spDisplayName}
                                  </span>
                                  {isSpouseMasked && <Lock className="w-2.5 h-2.5 inline-block text-amber-700" />}
                                </span>
                              );
                            })}
                          </div>
                        );
                      })()}

                      {/* Maternal Lineage Distinction Badge */}
                      {mergedCardConfig.showMaternalBadge !== false && maternalInfo.isMaternal && (
                        <div 
                          className={`mt-1.5 max-w-[96%] px-2 py-0.5 rounded-md bg-purple-100/95 dark:bg-purple-950/85 border border-purple-400/80 dark:border-purple-600 text-purple-950 dark:text-purple-100 ${cardFontStyles.maternalBadgeClass} font-black flex items-center justify-center gap-1.5 shadow-xs cursor-help select-none transition-transform hover:scale-105`}
                          title={maternalInfo.description || t('canvas.maternalBadge')}
                          id={`maternal-badge-${member.id}`}
                        >
                          <span className="truncate font-bold">
                            {!isPrivacyUnlocked && isMotherWithOutsideSpouse(members[member.motherId || ''], members)
                              ? t('canvas.maternalBadgeProtected')
                              : t('canvas.maternalBadge')}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>



                  {/* Relationship Quick Add buttons on hovering selected member */}
                  {isSelected && mergedCardConfig.showQuickActionButtons && (
                    <div className="absolute -top-3 right-0 left-0 flex justify-center gap-1 pointer-events-auto" id={`relative-quick-add-${member.id}`}>
                      <button
                        type="button"
                        onTouchStart={(e) => e.stopPropagation()}
                        onTouchEnd={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          onAddRelative(member.id, 'child');
                        }}
                        title={tr('افزودن فرزند', 'إضافة ابن / ابنة', 'Add Child')}
                        className="p-1 bg-primary hover:bg-primary-hover text-white rounded-full shadow-md hover:scale-110 active:scale-95 transition-transform cursor-pointer"
                        id={`btn-add-child-${member.id}`}
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onTouchStart={(e) => e.stopPropagation()}
                        onTouchEnd={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          onAddRelative(member.id, 'spouse');
                        }}
                        title={tr('افزودن همسر', 'إضافة زوج / زوجة', 'Add Spouse')}
                        className="p-1 bg-[#D5B5A1] hover:bg-[#C3A18C] text-natural-dark rounded-full shadow-md hover:scale-110 active:scale-95 transition-transform cursor-pointer"
                        id={`btn-add-spouse-${member.id}`}
                      >
                        <Heart className="w-3 h-3 text-natural-dark fill-natural-dark/20" />
                      </button>
                      <button
                        type="button"
                        onTouchStart={(e) => e.stopPropagation()}
                        onTouchEnd={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          setFocusedBranchRootId((prev) => (prev === member.id ? null : member.id));
                        }}
                        title={
                          focusedBranchRootId === member.id
                            ? tr('بازگشت به کل شجره', 'العودة إلى الشجرة كاملة', 'Back to Full Tree')
                            : tr('تمرکز روی شاخه این شخص', 'التركيز على فرع هذا الشخص', 'Focus on This Branch')
                        }
                        className={`p-1 rounded-full shadow-md hover:scale-110 active:scale-95 transition-transform cursor-pointer ${
                          focusedBranchRootId === member.id
                            ? 'bg-amber-600 text-white'
                            : 'bg-white hover:bg-amber-50 text-amber-800 border border-amber-300'
                        }`}
                        id={`btn-focus-branch-${member.id}`}
                      >
                        <Crosshair className="w-3 h-3" />
                      </button>
                    </div>
                  )}

                  {/* Expand/Collapse children toggle button with progressive +N counter or depth frontier badge */}
                  {node.hasChildren ? (
                    <button
                      type="button"
                      onTouchStart={(e) => e.stopPropagation()}
                      onTouchEnd={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        skipNextAutoCenterRef.current = true;
                        toggleCollapse(member.id);
                      }}
                      title={node.isCollapsed ? `+${formatLocalizedDigits(Math.max(1, branchDescendantCount), language)}` : ''}
                      className={`absolute -bottom-2.5 left-1/2 -translate-x-1/2 h-5 ${
                        node.isCollapsed && branchDescendantCount > 0
                          ? 'px-2 bg-amber-600 hover:bg-amber-700 text-white border-amber-700 font-black text-[10px]'
                          : 'w-5 bg-white border-natural-border hover:border-primary hover:bg-natural-footer/50 text-natural-dark hover:text-primary'
                      } border rounded-full shadow-md flex items-center justify-center transition-all z-40 active:scale-90 cursor-pointer pointer-events-auto`}
                      id={`btn-collapse-toggle-${member.id}`}
                    >
                      {node.isCollapsed ? (
                        branchDescendantCount > 0 ? (
                          <span>+{formatLocalizedDigits(branchDescendantCount, language)}</span>
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )
                      ) : (
                        <ChevronUp className="w-3.5 h-3.5" />
                      )}
                    </button>
                  ) : (
                    isZoomFrontierNode &&
                    zoomFrontierDisplayCount > 0 && (
                      <button
                        type="button"
                        onTouchStart={(e) => e.stopPropagation()}
                        onTouchEnd={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleFrontierRevealClick();
                        }}
                        title={tr('نمایش نسل بعدی این شاخه', 'عرض الجيل التالي لهذا الفرع', 'Show next generation')}
                        className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 h-5 px-2 bg-sky-700 hover:bg-sky-800 text-white border border-sky-800 font-black text-[10px] rounded-full shadow-md flex items-center justify-center transition-all z-40 active:scale-90 cursor-pointer pointer-events-auto"
                        id={`btn-zoom-reveal-${member.id}`}
                      >
                        <span>+{formatLocalizedDigits(zoomFrontierDisplayCount, language)} ▾</span>
                      </button>
                    )
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Interactive Overview Minimap Overlay (Desktop & Mobile) */}
      {showMinimap && visibleNodes.length > 0 && (() => {
        const mmMinX = Math.min(...visibleNodes.map((n) => n.x)) - 120;
        const mmMaxX = Math.max(...visibleNodes.map((n) => n.x + n.width)) + 120;
        const mmMinY = Math.min(...visibleNodes.map((n) => n.y)) - 80;
        const mmMaxY = Math.max(...visibleNodes.map((n) => n.y + n.height)) + 80;
        const worldW = Math.max(1, mmMaxX - mmMinX);
        const worldH = Math.max(1, mmMaxY - mmMinY);

        const cWidth = containerRef.current?.clientWidth || (typeof window !== 'undefined' ? window.innerWidth : 800);
        const cHeight = containerRef.current?.clientHeight || (typeof window !== 'undefined' ? window.innerHeight : 600);
        const viewX = -pan.x / zoom;
        const viewY = -pan.y / zoom;
        const viewW = cWidth / zoom;
        const viewH = cHeight / zoom;

        const panToMinimapClientPos = (clientX: number, clientY: number, rect: DOMRect) => {
          const rx = Math.min(Math.max((clientX - rect.left) / Math.max(1, rect.width), 0), 1);
          const ry = Math.min(Math.max((clientY - rect.top) / Math.max(1, rect.height), 0), 1);
          const targetWorldX = mmMinX + rx * worldW;
          const targetWorldY = mmMinY + ry * worldH;
          const curZ = Number.isFinite(zoomRef.current) && zoomRef.current > 0 ? zoomRef.current : 1;
          const nextPanX = cWidth / 2 - targetWorldX * curZ;
          const nextPanY = cHeight / 2 - targetWorldY * curZ;
          if (Number.isFinite(nextPanX) && Number.isFinite(nextPanY)) {
            stopInertia();
            stopCameraAnimation();
            panRef.current = { x: nextPanX, y: nextPanY };
            updateTransformStyle(nextPanX, nextPanY, curZ);
            setPan({ x: nextPanX, y: nextPanY });
          }
        };

        return (
          <div
            id="canvas-minimap-panel"
            className="absolute bottom-16 right-3 sm:bottom-16 sm:left-4 sm:right-auto z-20 w-48 h-28 sm:w-64 sm:h-40 bg-white/68 dark:bg-slate-900/62 backdrop-blur-xl border border-white/80 dark:border-white/12 rounded-2xl shadow-[0_12px_36px_rgba(18,46,35,0.14)] p-1.5 flex flex-col gap-1 pointer-events-auto print-hide animate-in fade-in zoom-in-95 duration-200"
            dir={dir}
          >
            <div className="flex items-center justify-between px-1">
              <span className="text-[10px] font-black text-amber-950 flex items-center gap-1">
                <Compass className="w-3 h-3 text-emerald-700" />
                <span>
                  {tr(
                    `نقشه راهنما (${fmtDigits(visibleNodes.length)} کارت)`,
                    `الخريطة المصغرة (${fmtDigits(visibleNodes.length)} بطاقة)`,
                    `Minimap (${fmtDigits(visibleNodes.length)} cards)`
                  )}
                </span>
              </span>
              <button
                type="button"
                onClick={() => setShowMinimap(false)}
                className="p-0.5 text-natural-sub hover:text-natural-dark rounded cursor-pointer"
                title={tr('بستن نقشه', 'إغلاق الخريطة', 'Close minimap')}
                id="btn-close-minimap"
              >
                <X className="w-3 h-3" />
              </button>
            </div>

            <div
              className="relative flex-1 bg-amber-50/60 border border-amber-200/70 rounded-xl overflow-hidden cursor-crosshair touch-none"
              onTouchStart={(e) => {
                e.stopPropagation();
                if (e.touches.length === 1) {
                  panToMinimapClientPos(e.touches[0].clientX, e.touches[0].clientY, e.currentTarget.getBoundingClientRect());
                }
              }}
              onTouchMove={(e) => {
                e.stopPropagation();
                if (e.touches.length === 1) {
                  panToMinimapClientPos(e.touches[0].clientX, e.touches[0].clientY, e.currentTarget.getBoundingClientRect());
                }
              }}
              onPointerDown={(e) => {
                if (e.pointerType === 'touch') return;
                e.stopPropagation();
                try {
                  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                } catch {}
                panToMinimapClientPos(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect());
              }}
              onPointerMove={(e) => {
                if (e.pointerType === 'touch') return;
                if (e.buttons !== 1) return;
                e.stopPropagation();
                panToMinimapClientPos(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect());
              }}
              onPointerUp={(e) => {
                try {
                  if ((e.currentTarget as HTMLElement).hasPointerCapture(e.pointerId)) {
                    (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
                  }
                } catch {}
              }}
              onPointerCancel={(e) => {
                try {
                  if ((e.currentTarget as HTMLElement).hasPointerCapture(e.pointerId)) {
                    (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
                  }
                } catch {}
              }}
            >
              <svg
                className="w-full h-full pointer-events-none"
                viewBox={`${mmMinX} ${mmMinY} ${worldW} ${worldH}`}
                preserveAspectRatio="none"
              >
                {visibleNodes.map((n, mIdx) => {
                  const isSel = selectedMemberId === n.member.id || n.id === selectedMemberId;
                  const fill = isSel
                    ? '#D97706'
                    : n.member.gender === 'female'
                    ? '#E11D48'
                    : '#0369A1';
                  return (
                    <rect
                      key={`mm_${n.id}_${mIdx}`}
                      x={n.x}
                      y={n.y}
                      width={Math.max(n.width, worldW * 0.008)}
                      height={Math.max(n.height, worldH * 0.02)}
                      rx={18}
                      fill={fill}
                      opacity={isSel ? 1 : 0.72}
                    />
                  );
                })}
                <rect
                  x={viewX}
                  y={viewY}
                  width={Math.max(viewW, worldW * 0.02)}
                  height={Math.max(viewH, worldH * 0.04)}
                  fill="rgba(217, 119, 6, 0.14)"
                  stroke="#B45309"
                  strokeWidth={Math.max(worldW, worldH) * 0.004}
                />
              </svg>
            </div>
          </div>
        );
      })()}

      {/* Unified Branch Explorer, Progressive Expansion & Semantic Zoom Modal (Desktop & Mobile) */}
      {showBranchExplorerModal && (
        <div
          className="fixed inset-0 z-[9998] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/55 backdrop-blur-xs pointer-events-auto animate-in fade-in duration-200"
          onClick={() => setShowBranchExplorerModal(false)}
          id="branch-explorer-modal-overlay"
        >
          <div
            className={`bg-white border border-natural-border rounded-t-3xl sm:rounded-3xl p-4 sm:p-5 shadow-2xl w-full sm:max-w-xl max-h-[86vh] overflow-y-auto flex flex-col gap-4 ${isRtl ? 'text-right' : 'text-left'}`}
            dir={dir}
            role="dialog"
            aria-modal="true"
            aria-label={tr('مدیریت نمایش شجره بزرگ', 'إدارة عرض الشجرة الكبيرة', 'Large Tree Display Manager')}
            onClick={(e) => e.stopPropagation()}
            id="branch-explorer-modal"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-natural-border/60 pb-3">
              <div className="flex items-center gap-2">
                <GitBranch className="w-4 h-4 text-emerald-700 shrink-0" />
                <h3 className="font-black text-natural-dark text-sm">
                  {tr(
                    `مدیریت نمایش شجره بزرگ (${fmtDigits(Object.keys(members).length)} عضو)`,
                    `إدارة عرض الشجرة الكبيرة (${fmtDigits(Object.keys(members).length)} عضوًا)`,
                    `Large Tree Display Manager (${Object.keys(members).length} members)`
                  )}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowBranchExplorerModal(false)}
                className="p-2 text-natural-sub hover:text-natural-dark hover:bg-natural-footer/70 rounded-xl transition-colors cursor-pointer"
                id="btn-close-branch-explorer"
                title={tr('بستن', 'إغلاق', 'Close')}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Section 1: Semantic Zoom Levels */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs font-black text-natural-dark">
                  {tr('۱. زوم هوشمند چندسطحی', '١. التكبير الذكي متعدد المستويات', '1. Multi-Level Smart Semantic Zoom')}
                </span>
                <button
                  type="button"
                  onClick={() => setSemanticZoomEnabled((prev) => !prev)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                    semanticZoomEnabled
                      ? 'bg-emerald-700 text-white border-emerald-800'
                      : 'bg-white text-natural-sub border-natural-border'
                  }`}
                  id="btn-explorer-toggle-semantic-zoom"
                >
                  {semanticZoomEnabled
                    ? tr('تغییر خودکار جزئیات و نسل‌ها: فعال', 'التبديل التلقائي للتفاصيل والأجيال: مفعّل', 'Auto Detail & Generation Switching: On')
                    : tr('تغییر خودکار جزئیات و نسل‌ها: خاموش', 'التبديل التلقائي للتفاصيل والأجيال: متوقف', 'Auto Detail & Generation Switching: Off')}
                </button>
              </div>
              <p className="text-[11px] text-natural-sub leading-relaxed">
                {tr(
                  'در حالت فعال، با زوم به عقب نسل‌های آخر به‌صورت پلکانی مخفی می‌شوند تا شاخه‌های اصلی بهتر دیده شوند و با زوم به جلو دوباره نمایان می‌گردند.',
                  'عند التفعيل، يؤدي التصغير إلى إخفاء الأجيال الأخيرة تدريجياً لتوضيح الفروع الرئيسية، وعند التكبير تعود للظهور.',
                  'When enabled, zooming out progressively simplifies deep generations so major branches stay clear, revealing details again when zooming in.'
                )}
              </p>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => { setZoomPreset(0.18); setShowBranchExplorerModal(false); }}
                  className={`py-2.5 px-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                    lodTier === 'overview'
                      ? 'bg-amber-600 text-white border-amber-700 shadow-xs'
                      : 'bg-natural-footer/30 hover:bg-amber-50 text-natural-dark border-natural-border'
                  }`}
                  id="btn-explorer-zoom-overview"
                >
                  {tr('نمای کلی (۱۸٪)', 'عرض عام (١٨٪)', 'Overview (18%)')}
                </button>
                <button
                  type="button"
                  onClick={() => { setZoomPreset(0.38); setShowBranchExplorerModal(false); }}
                  className={`py-2.5 px-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                    lodTier === 'compact'
                      ? 'bg-emerald-700 text-white border-emerald-800 shadow-xs'
                      : 'bg-natural-footer/30 hover:bg-emerald-50 text-natural-dark border-natural-border'
                  }`}
                  id="btn-explorer-zoom-compact"
                >
                  {tr('نمای خلاصه (۳۸٪)', 'عرض موجز (٣٨٪)', 'Compact (38%)')}
                </button>
                <button
                  type="button"
                  onClick={() => { setZoomPreset(0.85); setShowBranchExplorerModal(false); }}
                  className={`py-2.5 px-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                    lodTier === 'detail'
                      ? 'bg-primary text-white border-primary shadow-xs'
                      : 'bg-natural-footer/30 hover:bg-natural-footer/60 text-natural-dark border-natural-border'
                  }`}
                  id="btn-explorer-zoom-detail"
                >
                  {tr('نمای کامل (۸۵٪)', 'عرض تفصيلي (٨٥٪)', 'Detailed (85%)')}
                </button>
              </div>
            </div>

            {/* Section 2: Lazy Branch Loading & Step-by-Step Expansion */}
            <div className="space-y-2 border-t border-natural-border/50 pt-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs font-black text-natural-dark">
                  {tr('۲. بارگذاری تدریجی شاخه‌ها (Lazy Loading)', '٢. التحميل التدريجي للفروع', '2. Progressive Branch Loading')}
                </span>
                <button
                  type="button"
                  onClick={toggleLazyBranchLoading}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                    lazyBranchLoadingEnabled
                      ? 'bg-emerald-700 text-white border-emerald-800'
                      : 'bg-white text-natural-sub border-natural-border'
                  }`}
                  id="btn-explorer-toggle-lazy-loading"
                >
                  {lazyBranchLoadingEnabled
                    ? tr('بارگذاری هوشمند هنگام شروع: فعال', 'التحميل الذكي عند البدء: مفعّل', 'Smart Initial Loading: On')
                    : tr('بارگذاری هوشمند هنگام شروع: خاموش', 'التحميل الذكي عند البدء: متوقف', 'Smart Initial Loading: Off')}
                </button>
              </div>
              <div className="flex items-center justify-between text-[11px] text-natural-sub">
                <span>
                  {tr(
                    `نمایش فعلی: ${fmtDigits(nodes.length)} از ${fmtDigits(Object.keys(effectiveMembers).length)} عضو`,
                    `المعروض حالياً: ${fmtDigits(nodes.length)} من ${fmtDigits(Object.keys(effectiveMembers).length)} عضوًا`,
                    `Currently showing: ${nodes.length} of ${Object.keys(effectiveMembers).length} members`
                  )}
                </span>
                <span>
                  {collapsedParentIds.size > 0
                    ? tr(
                        `${fmtDigits(collapsedParentIds.size)} شاخه در انتظار باز شدن`,
                        `${fmtDigits(collapsedParentIds.size)} فروع بانتظار التوسيع`,
                        `${collapsedParentIds.size} branches collapsed`
                      )
                    : tr('همه شاخه‌ها باز', 'جميع الفروع مفتوحة', 'All branches expanded')}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={collapseDeepBranches}
                  className="py-2 px-2.5 bg-natural-footer/40 hover:bg-natural-footer/80 border border-natural-border text-natural-dark rounded-xl text-[11px] font-bold transition-all cursor-pointer flex items-center justify-center gap-1"
                  id="btn-explorer-collapse-deep"
                >
                  <Minimize2 className="w-3.5 h-3.5 text-primary shrink-0" />
                  <span>{tr('نمای اولیه سبک', 'عرض أولي خفيف', 'Compact Initial View')}</span>
                </button>
                <button
                  type="button"
                  onClick={stepCollapseOneLevel}
                  className="py-2 px-2.5 bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-950 rounded-xl text-[11px] font-bold transition-all cursor-pointer flex items-center justify-center gap-1"
                  id="btn-explorer-step-collapse"
                >
                  <ChevronUp className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                  <span>{tr('بستن −۱ نسل', 'طي −١ جيل', 'Collapse −1 Gen')}</span>
                </button>
                <button
                  type="button"
                  onClick={stepExpandOneLevel}
                  disabled={collapsedParentIds.size === 0}
                  className="py-2 px-2.5 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-45 border border-emerald-300 text-emerald-950 rounded-xl text-[11px] font-bold transition-all cursor-pointer flex items-center justify-center gap-1"
                  id="btn-explorer-step-expand"
                >
                  <ChevronDown className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span>{tr('باز کردن +۱ نسل', 'فتح +١ جيل', 'Expand +1 Gen')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCollapsedParentIds(new Set())}
                  disabled={collapsedParentIds.size === 0}
                  className="py-2 px-2.5 bg-white hover:bg-natural-footer/50 disabled:opacity-45 border border-natural-border text-natural-dark rounded-xl text-[11px] font-bold transition-all cursor-pointer flex items-center justify-center gap-1"
                  id="btn-explorer-expand-all"
                >
                  <Maximize className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span>{tr('باز کردن همه', 'توسيع الكل', 'Expand All')}</span>
                </button>
              </div>
              <p className="text-[11px] text-natural-sub leading-relaxed">
                {tr(
                  'در بارگذاری تدریجی، ابتدا نسل‌های نزدیک ریشه و عضو انتخاب‌شده نمایش داده می‌شوند و با کلیک روی ',
                  'في التحميل التدريجي، تظهر أولاً الأجيال القريبة من الأصل والعضو المحدد، وبالنقر على ',
                  'With progressive loading, generations near the root and selected member render first. Click '
                )}
                <strong className="text-amber-800">{tr('+تعداد', '+العدد', '+N')}</strong>
                {tr(
                  ' زیر هر کارت، فرزندان همان شاخه مرحله‌به‌مرحله بارگذاری و نمایش داده می‌شوند.',
                  ' أسفل كل بطاقة يظهر أبناء ذلك الفرع تدريجياً.',
                  ' below any card to reveal that branch step by step.'
                )}
              </p>
            </div>

            {/* Section 3: Clan & Surname Quick Filter */}
            <div className="space-y-2 border-t border-natural-border/50 pt-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-natural-dark">
                  {tr('۳. فیلتر سریع نام خانوادگی / طایفه', '٣. التصفية السريعة حسب اللقب / العائلة', '3. Quick Surname & Clan Filter')}
                </span>
                {activeTribeFilter && (
                  <button
                    type="button"
                    onClick={() => setActiveTribeFilter(null)}
                    className="text-[11px] font-bold text-primary hover:underline cursor-pointer"
                    id="btn-explorer-clear-tribe"
                  >
                    {tr('نمایش همه خاندان‌ها', 'عرض جميع العائلات', 'Show All Clans')}
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTribeFilter(null);
                    setShowBranchExplorerModal(false);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                    !activeTribeFilter
                      ? 'bg-emerald-700 text-white border-emerald-800'
                      : 'bg-natural-footer/30 hover:bg-natural-footer/60 text-natural-dark border-natural-border'
                  }`}
                  id="btn-explorer-tribe-all"
                >
                  {tr(
                    `همه (${fmtDigits(Object.keys(members).length)})`,
                    `الكل (${fmtDigits(Object.keys(members).length)})`,
                    `All (${Object.keys(members).length})`
                  )}
                </button>
                {surnameAndClanOptions.map((opt) => {
                  const isActive = activeTribeFilter?.kind === opt.kind && activeTribeFilter?.value === opt.value;
                  return (
                    <button
                      key={`tribe_${opt.kind}_${opt.value}`}
                      type="button"
                      onClick={() => {
                        setFocusedBranchRootId(null);
                        setActiveTribeFilter(isActive ? null : { kind: opt.kind, value: opt.value });
                        setShowBranchExplorerModal(false);
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-emerald-700 text-white border-emerald-800 shadow-xs'
                          : 'bg-white hover:bg-emerald-50 text-natural-dark border-natural-border'
                      }`}
                    >
                      {getLocalizedText(opt.value, language)} · {fmtDigits(opt.count)}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Section 4: Major Lineage Branch Hubs */}
            <div className="space-y-2 border-t border-natural-border/50 pt-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black text-natural-dark">
                  {tr('۴. پرش سریع به شاخه‌های اصلی', '٤. الانتقال السريع إلى الفروع الرئيسية', '4. Quick Jump to Major Branches')}
                </span>
                {focusedBranchRootId && (
                  <button
                    type="button"
                    onClick={() => {
                      setFocusedBranchRootId(null);
                      setShowBranchExplorerModal(false);
                    }}
                    className="text-[11px] font-bold text-amber-800 hover:underline cursor-pointer"
                    id="btn-explorer-clear-focus"
                  >
                    {tr('خروج از تمرکز شاخه', 'إلغاء التركيز على الفرع', 'Exit Branch Focus')}
                  </button>
                )}
              </div>

              <input
                type="text"
                value={branchHubSearchQuery}
                onChange={(e) => setBranchHubSearchQuery(e.target.value)}
                dir={dir}
                placeholder={tr(
                  'جستجوی نام سرشاخه (مثلاً: محمد سعید، عبدالهادی، ...)',
                  'ابحث عن اسم رأس الفرع (مثال: محمد سعيد، عبدالهادي...)',
                  'Search branch head name (e.g. Mohammad Saeed, Abdolhadi...)'
                )}
                className="w-full px-3 py-2 text-xs bg-natural-footer/30 border border-natural-border rounded-xl focus:outline-none focus:border-primary"
                id="input-search-branch-hubs"
              />

              <div className="max-h-56 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5 pr-0.5">
                {(() => {
                  const filteredHubs = majorBranchHubs.filter((hub) => {
                    const q = branchHubSearchQuery.trim();
                    if (!q) return true;
                    return matchesMemberLocalizedQuery(hub.member, q, members);
                  });
                  if (filteredHubs.length === 0) {
                    return (
                      <div className="col-span-full py-4 text-center text-xs text-natural-sub bg-natural-footer/20 rounded-xl border border-dashed border-natural-border">
                        {tr('سرشاخه‌ای با این عبارت یافت نشد.', 'لم يتم العثور على فرع بهذه العبارة.', 'No matching branch heads found.')}
                      </div>
                    );
                  }
                  return filteredHubs.map(({ member: hubMem, directKids, descendants }) => {
                    const isHubFocused = focusedBranchRootId === hubMem.id;
                    const hubFather = hubMem.fatherId && members[hubMem.fatherId] ? members[hubMem.fatherId] : null;
                    const hubFatherName = hubFather ? getLocalizedMemberFirstLast(hubFather, language).firstName : '';
                    const hubDisplayName = getLocalizedMemberFullName(hubMem, language, {
                      isProtectedFemale: isMemberPrivacyMasked(hubMem),
                      isMaternalOutsideMother: !isPrivacyUnlocked && isMotherWithOutsideSpouse(hubMem, members),
                    });
                    return (
                      <button
                        key={`hub_${hubMem.id}`}
                        type="button"
                        onClick={() => {
                          setActiveTribeFilter(null);
                          setFocusedBranchRootId(isHubFocused ? null : hubMem.id);
                          setShowBranchExplorerModal(false);
                        }}
                        className={`p-2.5 min-h-[44px] rounded-xl border ${isRtl ? 'text-right' : 'text-left'} transition-all cursor-pointer flex items-center justify-between gap-2 ${
                          isHubFocused
                            ? 'bg-amber-600 text-white border-amber-700 shadow-xs'
                            : 'bg-white hover:bg-amber-50/70 border-natural-border text-natural-dark'
                        }`}
                        id={`btn-hub-${hubMem.id}`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-black truncate">
                            {hubDisplayName}
                          </div>
                          <div className={`text-[10.5px] truncate ${isHubFocused ? 'text-amber-100' : 'text-natural-sub'}`}>
                            {hubFatherName ? `${t('canvas.sonOf')} ${hubFatherName} · ` : ''}
                            {tr(
                              `${fmtDigits(directKids)} فرزند · ${fmtDigits(descendants)} نواده`,
                              `${fmtDigits(directKids)} أبناء · ${fmtDigits(descendants)} أحفاد`,
                              `${directKids} children · ${descendants} descendants`
                            )}
                          </div>
                        </div>
                        <Crosshair className={`w-3.5 h-3.5 shrink-0 ${isHubFocused ? 'text-white' : 'text-amber-700'}`} />
                      </button>
                    );
                  });
                })()}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Initial Search & Prompt Overlay (Advanced Search) */}
      {isMobile && !hasSearchedOrSelectedOnMobile && Object.keys(members).length > 0 && (
        <div
          className="absolute inset-0 flex items-center justify-center p-3.5 pt-[max(0.875rem,env(safe-area-inset-top))] pb-[max(0.875rem,env(safe-area-inset-bottom))] z-30 bg-black/25 backdrop-blur-xs pointer-events-auto"
          id="mobile-initial-search-modal"
          onClick={() => setHasSearchedOrSelectedOnMobile(true)}
        >
          <div
            dir={dir}
            className={`bg-white/95 backdrop-blur-md border border-natural-border p-4.5 sm:p-6 rounded-3xl shadow-2xl max-w-sm sm:max-w-md w-full ${isRtl ? 'text-right' : 'text-left'} space-y-3.5 animate-in fade-in zoom-in-95 duration-300 max-h-[85dvh] overflow-y-auto flex flex-col`}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-natural-border/60 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-700 shadow-xs shrink-0">
                  <Sliders className="w-5 h-5 text-amber-700" />
                </div>
                <div>
                  <h3 className="font-black text-natural-dark text-sm">
                    {tr('جستجوی پیشرفته اعضای خاندان', 'البحث المتقدم في أفراد العائلة', 'Advanced Family Search')}
                  </h3>
                  <p className="text-[10px] text-natural-sub">
                    {tr('جهت سهولت در یافتن شخص، کادرهای مربوطه را پر کنید:', 'لتسهيل العثور على الشخص، املأ الحقول المناسبة:', 'Fill any fields below to quickly find a family member:')}
                  </p>
                </div>
              </div>
              {(advFirstName || advFatherName || advGrandfatherName || advLastName || searchQuery) && (
                <button
                  type="button"
                  onClick={handleClearMobileAdvSearch}
                  className="text-[10px] font-bold text-amber-700 hover:text-amber-800 bg-amber-50 border border-amber-200 px-2 py-1 rounded-lg transition-all cursor-pointer"
                >
                  {tr('پاک کردن', 'مسح', 'Clear')}
                </button>
              )}
            </div>

            {/* Advanced Search Inputs Grid */}
            <div className={`grid grid-cols-2 gap-2 ${isRtl ? 'text-right' : 'text-left'}`}>
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-natural-sub block">{tr('نام:', 'الاسم الأول:', 'First Name:')}</label>
                <div className="relative">
                  <input
                    type="text"
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    enterKeyHint="search"
                    placeholder={tr('مثلاً: عبدالخالق', 'مثال: عبد الخالق', 'e.g. Abdalkhaleq')}
                    value={advFirstName}
                    onChange={(e) => setAdvFirstName(e.target.value)}
                    className={`w-full py-1.5 bg-natural-footer/30 border border-natural-border/80 rounded-xl text-xs text-natural-dark placeholder-natural-sub focus:outline-none focus:ring-2 focus:ring-amber-500 focus:bg-white transition-all font-medium ${isRtl ? 'pr-2.5 pl-8 text-right' : 'pl-2.5 pr-8 text-left'}`}
                  />
                  <div className={`absolute top-0.5 ${isRtl ? 'left-1' : 'right-1'}`}>
                    <VoiceSearchButton size="sm" onSearchResult={(text) => setAdvFirstName(text)} />
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-natural-sub block">{tr('نام پدر:', 'اسم الأب:', "Father's Name:")}</label>
                <div className="relative">
                  <input
                    type="text"
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    enterKeyHint="search"
                    placeholder={tr('مثلاً: عبدالله', 'مثال: عبد الله', 'e.g. Abdullah')}
                    value={advFatherName}
                    onChange={(e) => setAdvFatherName(e.target.value)}
                    className={`w-full py-1.5 bg-natural-footer/30 border border-natural-border/80 rounded-xl text-xs text-natural-dark placeholder-natural-sub focus:outline-none focus:ring-2 focus:ring-amber-500 focus:bg-white transition-all font-medium ${isRtl ? 'pr-2.5 pl-8 text-right' : 'pl-2.5 pr-8 text-left'}`}
                  />
                  <div className={`absolute top-0.5 ${isRtl ? 'left-1' : 'right-1'}`}>
                    <VoiceSearchButton size="sm" onSearchResult={(text) => setAdvFatherName(text)} />
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-natural-sub block">{tr('نام پدربزرگ:', 'اسم الجد:', "Grandfather's Name:")}</label>
                <div className="relative">
                  <input
                    type="text"
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    enterKeyHint="search"
                    placeholder={tr('مثلاً: عبدالله', 'مثال: عبد الله', 'e.g. Abdullah')}
                    value={advGrandfatherName}
                    onChange={(e) => setAdvGrandfatherName(e.target.value)}
                    className={`w-full py-1.5 bg-natural-footer/30 border border-natural-border/80 rounded-xl text-xs text-natural-dark placeholder-natural-sub focus:outline-none focus:ring-2 focus:ring-amber-500 focus:bg-white transition-all font-medium ${isRtl ? 'pr-2.5 pl-8 text-right' : 'pl-2.5 pr-8 text-left'}`}
                  />
                  <div className={`absolute top-0.5 ${isRtl ? 'left-1' : 'right-1'}`}>
                    <VoiceSearchButton size="sm" onSearchResult={(text) => setAdvGrandfatherName(text)} />
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-natural-sub block">{tr('نام خانوادگی:', 'اسم العائلة:', 'Last Name:')}</label>
                <div className="relative">
                  <input
                    type="text"
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    enterKeyHint="search"
                    placeholder={tr('مثلاً: صدیقی', 'مثال: الصديقي', 'e.g. Seddiqi')}
                    value={advLastName}
                    onChange={(e) => setAdvLastName(e.target.value)}
                    className={`w-full py-1.5 bg-natural-footer/30 border border-natural-border/80 rounded-xl text-xs text-natural-dark placeholder-natural-sub focus:outline-none focus:ring-2 focus:ring-amber-500 focus:bg-white transition-all font-medium ${isRtl ? 'pr-2.5 pl-8 text-right' : 'pl-2.5 pr-8 text-left'}`}
                  />
                  <div className={`absolute top-0.5 ${isRtl ? 'left-1' : 'right-1'}`}>
                    <VoiceSearchButton size="sm" onSearchResult={(text) => setAdvLastName(text)} />
                  </div>
                </div>
              </div>
            </div>

            {/* Results Header and List */}
            <div className={`flex-1 overflow-y-auto min-h-0 space-y-1.5 pt-1 pr-0.5 ${isRtl ? 'text-right' : 'text-left'} scrollbar-thin max-h-52`}>
              {(advFirstName || advFatherName || advGrandfatherName || advLastName || searchQuery) ? (
                mobileAdvFilteredNodes.length > 0 ? (
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-bold text-amber-800 bg-amber-50/80 px-2.5 py-1 rounded-lg border border-amber-200/60 flex items-center justify-between">
                      <span>{tr('نتایج یافت شده:', 'النتائج التي تم العثور عليها:', 'Results found:')}</span>
                      <span className="font-black font-mono">
                        {tr(
                          `${fmtDigits(mobileAdvFilteredNodes.length)} مورد`,
                          `${fmtDigits(mobileAdvFilteredNodes.length)} نتائج`,
                          `${mobileAdvFilteredNodes.length} matches`
                        )}
                      </span>
                    </div>
                    {mobileAdvFilteredNodes.map((n, idx) => {
                      const father = n.member.fatherId ? members[n.member.fatherId] : null;
                      const isInCollapsedBranch = !baseVisibleNodeByMemberId.has(n.member.id);
                      return (
                        <button
                          key={`mobile_adv_${n.id}_${idx}`}
                          onClick={() => {
                            handleSelectSearchResult(n);
                            handleClearMobileAdvSearch();
                          }}
                          className={`w-full ${isRtl ? 'text-right' : 'text-left'} p-2.5 bg-white border border-natural-border/80 hover:border-amber-400 hover:bg-amber-50/40 rounded-xl transition-all flex items-center justify-between cursor-pointer shadow-2xs group`}
                        >
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-full bg-amber-100 text-amber-800 font-bold text-xs flex items-center justify-center shrink-0 border border-amber-200">
                              <User className="w-4 h-4 text-amber-700" />
                            </div>
                            <div className={`flex flex-col ${isRtl ? 'text-right' : 'text-left'}`}>
                              <span className="font-bold text-xs text-natural-dark group-hover:text-amber-800 transition-colors">
                                {getLocalizedMemberFullName(n.member, language, {
                                  isProtectedFemale: isMemberPrivacyMasked(n.member),
                                  isMaternalOutsideMother: !isPrivacyUnlocked && isMotherWithOutsideSpouse(n.member, members),
                                })}
                              </span>
                              <span className="text-[10px] text-natural-sub mt-0.5">
                                {father && !isMemberPrivacyMasked(father) ? `${t('canvas.sonOf')} ${getLocalizedMemberFirstLast(father, language).firstName}` : ''}
                                {isInCollapsedBranch ? ` ${t('canvas.collapsedTag')}` : ''}
                              </span>
                            </div>
                          </div>
                          <span className="text-[10px] font-bold text-amber-700 bg-amber-100/60 px-2 py-0.5 rounded-md group-hover:bg-amber-600 group-hover:text-white transition-all shrink-0">
                            {isInCollapsedBranch ? tr('باز کردن', 'توسيع', 'Expand') : tr('انتخاب', 'اختيار', 'Select')}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="p-4 bg-natural-footer/20 border border-natural-border/60 rounded-xl text-center text-xs text-natural-sub space-y-1">
                    <p className="font-bold text-natural-dark">{tr('هیچ عضوی یافت نشد!', 'لم يتم العثور على أي عضو!', 'No members found!')}</p>
                    <p className="text-[10px]">{tr('لطفاً کادرها را بررسی یا ویرایش کنید.', 'يرجى التحقق من الحقول أو تعديلها.', 'Please review or adjust the search fields.')}</p>
                  </div>
                )
              ) : (
                <div className="p-3 bg-natural-footer/20 border border-natural-border/60 rounded-xl text-center text-xs text-natural-sub">
                  <p className="text-[11px] font-medium text-natural-sub">
                    {tr('جهت نمایش لیست نتایج، حداقل یکی از کادرهای بالا را پر کنید.', 'لعرض قائمة النتائج، يرجى ملء حقل واحد على الأقل أعلاه.', 'Fill at least one field above to view matching results.')}
                  </p>
                </div>
              )}
            </div>

            {/* Skip / View Full Tree Button */}
            <div className="pt-2 border-t border-natural-border/60 text-center">
              <button
                type="button"
                onClick={() => setHasSearchedOrSelectedOnMobile(true)}
                className="w-full py-2.5 px-3 bg-natural-footer/60 hover:bg-natural-footer border border-natural-border/80 text-natural-dark rounded-xl text-xs font-bold transition-all cursor-pointer shadow-2xs"
              >
                {tr('مشاهده کل شجره‌نامه بدون انتخاب', 'عرض شجرة العائلة بالكامل دون اختيار', 'View Full Family Tree Without Selecting')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Beautiful Empty State or Loading Overlay */}
      {Object.keys(members).length === 0 && (
        <div dir={dir} className="absolute inset-0 flex items-center justify-center bg-natural-bg/70 backdrop-blur-xs z-30 p-6" id="canvas-empty-state">
          {isLoading ? (
            <div className="bg-white/95 backdrop-blur-md border border-natural-border p-8 rounded-2xl shadow-xl max-w-sm w-full text-center space-y-4 animate-in fade-in duration-300">
              <div className="w-12 h-12 border-3 border-emerald-600/30 border-t-emerald-600 rounded-full animate-spin mx-auto mb-2" />
              <h3 className="text-sm font-black text-natural-dark text-center">
                {tr('شجره‌نامه خانوادگی صدیقی کاریان', 'شجرة نسب عائلة الصديقي في كاريان', 'Seddiqi Family Tree of Karian')}
              </h3>
              <p className="text-xs text-natural-sub text-center leading-relaxed">
                {tr('در حال فراخوانی و بارگذاری اطلاعات اعضا...', 'جارٍ تحميل بيانات أفراد العائلة...', 'Loading family tree records...')}
              </p>
            </div>
          ) : (
            <div className="bg-white/95 backdrop-blur-md border border-natural-border p-8 rounded-2xl shadow-xl max-w-md w-full text-center space-y-6 animate-in fade-in zoom-in-95 duration-300">
              <div className="w-16 h-16 bg-primary/10 text-primary rounded-2xl flex items-center justify-center mx-auto shadow-sm">
                <Network className="w-8 h-8" />
              </div>
              <div className={`space-y-2 ${isRtl ? 'text-right' : 'text-left'}`}>
                <h3 className="text-lg font-black text-natural-dark text-center">
                  {tr('شجره‌نامه خالی است', 'شجرة العائلة فارغة', 'The Family Tree is Empty')}
                </h3>
                <p className="text-xs text-natural-sub text-center leading-relaxed">
                  {tr(
                    'در حال حاضر هیچ عضوی در شجره‌نامه ثبت نشده است. برای شروع و ترسیم شجره‌نامه خانوادگی خود، اولین عضو (مثلاً خودتان یا بزرگ خاندان) را اضافه کنید.',
                    'لا يوجد حالياً أي أعضاء مسجلين في شجرة العائلة. للبدء برسم الشجرة، أضف العضو الأول (مثل نفسك أو الجد المؤسس).',
                    'No family members are currently recorded. Add the first member (such as yourself or the founding ancestor) to begin building the tree.'
                  )}
                </p>
              </div>
              {onAddFirstMember && (
                <button
                  onClick={onAddFirstMember}
                  className="w-full py-3 bg-primary hover:bg-primary-hover text-white rounded-xl text-sm font-bold shadow-md transition-all active:scale-95 cursor-pointer flex items-center justify-center gap-2"
                  id="btn-add-first-member"
                >
                  <Plus className="w-5 h-5" />
                  <span>{tr('افزودن اولین عضو خانواده', 'إضافة أول عضو في العائلة', 'Add First Family Member')}</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Floating Lineage Path Panel (نسب‌نامه تا فرد اول) */}
      {showLineagePanel && Object.keys(members).length > 0 && (
        <div
          dir={dir}
          className={`absolute bottom-[max(1rem,env(safe-area-inset-bottom))] left-4 right-4 md:right-auto md:left-4 md:max-w-2xl z-30 bg-white/95 backdrop-blur-md border border-natural-border/90 rounded-2xl shadow-2xl p-4 ${isRtl ? 'text-right' : 'text-left'} animate-in slide-in-from-bottom duration-300 pointer-events-auto print-hide space-y-3 max-h-[75dvh] overflow-y-auto`}
          id="lineage-path-panel"
        >
          {/* Panel Header */}
          <div className="flex items-center justify-between pb-2 border-b border-natural-border/60">
            <div className="flex items-center gap-2">
              <div className="p-1.5 bg-amber-100 text-amber-800 rounded-xl border border-amber-200 shrink-0">
                <Award className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs font-black text-natural-dark flex items-center gap-1.5">
                  <span>{tr('نسب‌نامه', 'سلسلة النسب', 'Lineage Path')}</span>
                  {lineageChain.slice(0, -1).some((m) => m.gender === 'female') && (
                    <span className="text-[9px] bg-rose-100 text-rose-900 border border-rose-300 px-1.5 py-0.2 rounded-full font-black">
                      {tr('از طرف مادر', 'من جهة الأم', 'Maternal Side')}
                    </span>
                  )}
                </h3>
                {selectedMemberId && members[selectedMemberId] && (() => {
                  const selM = members[selectedMemberId];
                  const selName = getLocalizedMemberFullName(selM, language, {
                    isProtectedFemale: isMemberPrivacyMasked(selM),
                    isMaternalOutsideMother: !isPrivacyUnlocked && isMotherWithOutsideSpouse(selM, members),
                  });
                  return (
                    <p className="text-[10px] text-natural-sub">
                      {tr('عضو انتخاب‌شده:', 'العضو المحدد:', 'Selected member:')} <span className="font-bold text-primary">{selName}</span>
                    </p>
                  );
                })()}
              </div>
            </div>

            <div className="flex items-center gap-1">
              {lineageChain.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setIsControlPanelOpen(false);
                      triggerScopedPrint(
                        'tree',
                        {
                          size: `${printPaperSize} ${printOrientation}`,
                          margin: getActivePrintMarginRule(printMargins),
                        },
                        160
                      );
                    }}
                    className="px-2.5 py-1 bg-amber-700 hover:bg-amber-800 text-white text-[11px] font-bold rounded-lg transition-colors flex items-center gap-1 cursor-pointer shadow-2xs"
                    title={tr('پرینت و چاپ این نسب‌نامه', 'طباعة سلسة النسب هذه', 'Print this lineage')}
                    id="btn-print-floating-lineage"
                  >
                    <Printer className="w-3.5 h-3.5 text-amber-200" />
                    <span>{tr('پرینت', 'طباعة', 'Print')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyLineage}
                    className="px-2.5 py-1 bg-natural-footer hover:bg-natural-border/60 text-natural-dark text-[11px] font-bold rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                    title={tr('کپی عبارت رسمی نسب‌نامه', 'نسخ نص النسب الرسمي', 'Copy formal lineage text')}
                    id="btn-copy-lineage-text"
                  >
                    {copiedLineageText ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span className="text-emerald-700">{tr('کپی شد', 'تم النسخ', 'Copied')}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-natural-sub" />
                        <span>{tr('کپی عبارت', 'نسخ النص', 'Copy Text')}</span>
                      </>
                    )}
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setShowLineagePanel(false)}
                className="p-1 text-natural-sub hover:text-natural-dark hover:bg-natural-footer rounded-lg transition-colors cursor-pointer"
                id="btn-close-lineage-panel"
                title={tr('بستن', 'إغلاق', 'Close')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Body Content */}
          {lineageChain.length > 0 ? (
            <div className="space-y-2.5">
              {/* Formal Pedigree Formula */}
              <div className="p-2.5 bg-amber-50/80 border border-amber-200/90 rounded-xl text-xs font-bold text-amber-950 flex items-center justify-between gap-2 shadow-inner">
                <span className="leading-relaxed font-sans">{lineageText}</span>
              </div>

              {/* Interactive Chain Breadcrumbs */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 pt-0.5 text-xs scrollbar-thin" id="lineage-steps-container">
                {lineageChain.map((ancestor, index) => {
                  const isRoot = index === 0;
                  const isTarget = index === lineageChain.length - 1;
                  const targetNode = visibleNodes.find((n) => n.id === ancestor.id);
                  const isAncProtected = isMemberPrivacyMasked(ancestor);
                  const isAncOutsideMother = !isPrivacyUnlocked && isMotherWithOutsideSpouse(ancestor, members);
                  const ancDisplayName = getLocalizedMemberFullName(ancestor, language, {
                    isProtectedFemale: isAncProtected,
                    isMaternalOutsideMother: isAncOutsideMother,
                  });
                  const ancInitial = ancDisplayName.trim().charAt(0) || '?';

                  return (
                    <React.Fragment key={`ancestor_${ancestor.id}_${index}`}>
                      <button
                        type="button"
                        onClick={() => {
                          if (targetNode) {
                            focusOnMember(targetNode);
                          } else {
                            onSelectMember(ancestor.id);
                          }
                        }}
                        className={`shrink-0 flex items-center gap-2 p-2 rounded-xl border ${isRtl ? 'text-right' : 'text-left'} transition-all cursor-pointer hover:scale-102 ${
                          isTarget
                            ? 'bg-primary text-white border-primary shadow-md font-bold ring-2 ring-primary/30'
                            : isRoot
                            ? 'bg-amber-100 text-amber-900 border-amber-300 font-bold hover:bg-amber-200/80'
                            : 'bg-white text-natural-dark border-natural-border hover:border-primary/50 hover:bg-natural-footer/30'
                        }`}
                        id={`lineage-step-${ancestor.id}`}
                        title={tr(`هدایت روی بوم: ${ancDisplayName}`, `التركيز على اللوحة: ${ancDisplayName}`, `Focus on canvas: ${ancDisplayName}`)}
                      >
                        <div className="w-7 h-7 rounded-lg overflow-hidden shrink-0 border border-white/60 bg-slate-200 flex items-center justify-center font-bold text-[10px] text-slate-700">
                          {ancestor.avatar && !isAncProtected ? (
                            <LazyAvatar
                              src={ancestor.avatar}
                              alt={ancDisplayName}
                              size={56}
                              className="w-full h-full object-cover"
                              fallbackIcon={<span>{ancInitial}</span>}
                            />
                          ) : (
                            <span>{ancInitial}</span>
                          )}
                        </div>
                        <div className={`flex flex-col ${isRtl ? 'text-right' : 'text-left'}`}>
                          <span className="text-[10px] opacity-80 leading-tight flex items-center gap-1">
                            <span>
                              {isRoot
                                ? tr('نیاکانی (فرد اول)', 'الجد الأعلى (الأول)', 'Root Ancestor')
                                : isTarget
                                ? tr('شخص انتخاب‌شده', 'الشخص المحدد', 'Selected Member')
                                : tr(`مرحله ${fmtDigits(index + 1)}`, `الخطوة ${fmtDigits(index + 1)}`, `Step ${fmtDigits(index + 1)}`)}
                            </span>
                            {!isTarget && ancestor.gender === 'female' && (
                              <span className="text-[8px] bg-rose-500/20 text-rose-800 px-1 rounded font-black">
                                {tr('از طرف مادر', 'من جهة الأم', 'Maternal')}
                              </span>
                            )}
                          </span>
                          <span className="text-xs font-bold truncate max-w-[120px]">
                            {isAncProtected ? '' : getClanPrefix(ancestor.clan, ancestor.lastName)}{ancDisplayName}
                          </span>
                        </div>
                      </button>

                      {!isTarget && (
                        <span className="text-amber-500 font-black text-sm shrink-0 select-none">
                          {isRtl ? '←' : '→'}
                        </span>
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="p-3 bg-natural-footer/40 border border-natural-border/60 rounded-xl text-center space-y-2">
              <p className="text-xs text-natural-sub font-medium">
                {tr(
                  'لطفاً یک شخص را از روی شجره‌نامه یا کادر زیر انتخاب کنید تا سلسله نسب او تا فرد اول محاسبه شود.',
                  'يرجى اختيار شخص من الشجرة أو من القائمة أدناه لحساب سلسلة نسبه حتى الجد الأول.',
                  'Select a member from the tree or below to calculate their ancestry back to the root.'
                )}
              </p>
              <div className="flex justify-center pt-1">
                <select
                  onChange={(e) => {
                    if (e.target.value) onSelectMember(e.target.value);
                  }}
                  value=""
                  className="px-3 py-1.5 bg-white border border-natural-border rounded-xl text-xs text-natural-dark font-bold focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer"
                  id="select-member-lineage"
                >
                  <option value="" disabled>{tr('انتخاب شخص برای مشاهده نسب‌نامه...', 'اختر شخصًا لعرض نسبه...', 'Select member to trace lineage...')}</option>
                  {Object.values(members).map((m) => (
                    <option key={m.id} value={m.id}>
                      {getClanPrefix(m.clan, m.lastName)}{formatMemberNameWithFather(m, members, {
                        fallbackIfNoFather: tr('(ریشه تبار)', '(أصل النسب)', '(Root Ancestor)'),
                        lang: language,
                        isProtectedFemale: isMemberPrivacyMasked(m),
                        isMaternalOutsideMother: !isPrivacyUnlocked && isMotherWithOutsideSpouse(m, members),
                      })}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Quick-Peek Floating Popover (Available across devices when toggled on) */}
      {quickPeekData && quickPeekEnabled && (
        <QuickPeekPopover
          member={quickPeekData.member}
          allMembers={members}
          generationLevel={quickPeekData.generationLevel}
          screenPos={quickPeekData.screenPos}
          onOpenDetail={(mId) => {
            setQuickPeekData(null);
            onSelectMember(mId);
          }}
          onOpenContribution={(mId) => {
            setQuickPeekData(null);
            if (onOpenContribution) onOpenContribution(mId);
          }}
          onOpenFacialResemblance={(mId) => {
            setQuickPeekData(null);
            if (onOpenFacialResemblance) onOpenFacialResemblance(mId);
          }}
          onMouseEnter={handlePopoverMouseEnter}
          onMouseLeave={handlePopoverMouseLeave}
        />
      )}

      {/* Print Preview Modal */}
      {showPrintPreviewModal && (
        <div
          className="fixed inset-0 bg-black/75 backdrop-blur-md z-[100] flex items-center justify-center p-3 sm:p-6 overflow-y-auto print-hide animate-in fade-in duration-200"
          id="print-preview-modal-backdrop"
          dir={dir}
        >
          <div
            className={`bg-white rounded-3xl border border-natural-border shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden ${isRtl ? 'text-right' : 'text-left'} my-auto`}
            id="print-preview-modal-card"
          >
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-natural-border/60 bg-natural-footer/30 flex justify-between items-center shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="p-2.5 bg-amber-600 text-white rounded-2xl shadow-sm">
                  <Award className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base sm:text-lg font-black text-natural-dark flex items-center gap-2">
                    <span>{tr('پیش‌نمایش و ذخیره نسب‌نامه', 'معاينة وحفظ شجرة النسب', 'Lineage Preview & Export')}</span>
                    <span className="text-[10px] bg-amber-100 text-amber-900 border border-amber-300 px-2 py-0.5 rounded-full font-bold">
                      {tr('خروجی تصویری', 'تصدير صورة', 'Image Export')}
                    </span>
                  </h2>
                  <p className="text-xs text-natural-sub mt-0.5">
                    {tr('بازبینی جهت کاغذ، چیدمان و دانلود تصویر باکیفیت نسب‌نامه', 'مراجعة اتجاه الورق والتخطيط وتنزيل صورة عالية الجودة للنسب', 'Review paper orientation, layout and download high-resolution lineage PNG')}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowPrintPreviewModal(false)}
                className="p-2 text-natural-sub hover:text-natural-dark rounded-xl hover:bg-natural-border/50 transition-colors cursor-pointer"
                title={tr('بستن', 'إغلاق', 'Close')}
                id="btn-close-print-preview-modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body with Toolbar & Paper Simulator */}
            <div className="p-4 sm:p-6 overflow-y-auto space-y-5 flex-1 bg-slate-50/50">
              {/* Print Configuration Controls */}
              <div className="p-3.5 bg-white border border-natural-border/70 rounded-2xl shadow-xs space-y-3.5">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {/* Page Orientation Selector */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-natural-dark block">
                      {tr('جهت برگه (Orientation):', 'اتجاه الورقة (Orientation):', 'Page Orientation:')}
                    </label>
                    <div className="grid grid-cols-2 gap-1 bg-natural-footer/40 p-1 rounded-xl border border-natural-border/50 text-xs">
                      <button
                        type="button"
                        onClick={() => setPrintOrientation('landscape')}
                        className={`py-1.5 px-2 rounded-lg font-bold transition-all cursor-pointer text-center ${
                          printOrientation === 'landscape'
                            ? 'bg-amber-600 text-white shadow-2xs'
                            : 'text-natural-sub hover:text-natural-dark'
                        }`}
                        id="btn-orientation-landscape"
                      >
                        <span>{tr('افقی (Landscape)', 'أفقي (Landscape)', 'Landscape')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPrintOrientation('portrait')}
                        className={`py-1.5 px-2 rounded-lg font-bold transition-all cursor-pointer text-center ${
                          printOrientation === 'portrait'
                            ? 'bg-amber-600 text-white shadow-2xs'
                            : 'text-natural-sub hover:text-natural-dark'
                        }`}
                        id="btn-orientation-portrait"
                      >
                        <span>{tr('عمودی (Portrait)', 'عمودي (Portrait)', 'Portrait')}</span>
                      </button>
                    </div>
                  </div>

                  {/* Paper Size Selector */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-natural-dark block">
                      {tr('اندازه کاغذ (A4 به پایین):', 'حجم الورق (A4 فأصغر):', 'Paper Size:')}
                    </label>
                    <div className="grid grid-cols-3 gap-1 bg-natural-footer/40 p-1 rounded-xl border border-natural-border/50 text-xs">
                      {(['A4', 'B5', 'A5'] as const).map((size) => (
                        <button
                          key={size}
                          type="button"
                          onClick={() => setPrintPaperSize(size)}
                          className={`py-1.5 px-1 rounded-lg font-bold transition-all cursor-pointer text-center ${
                            printPaperSize === size
                              ? 'bg-amber-600 text-white shadow-2xs'
                              : 'text-natural-sub hover:text-natural-dark'
                          }`}
                          id={`btn-paper-size-${size}`}
                        >
                          <span>{size}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Quick Actions */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-natural-dark block">
                      {tr('تطبیق نما:', 'ضبط العرض:', 'Fit View:')}
                    </label>
                    <button
                      type="button"
                      onClick={() => centerView()}
                      className="w-full py-1.5 px-3 bg-natural-footer/60 hover:bg-natural-footer text-natural-dark border border-natural-border rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs active:scale-95"
                      id="btn-preview-fit-screen"
                    >
                      <Maximize className="w-3.5 h-3.5 text-primary" />
                      <span>{tr('تطبیق خودکار شجره با کادر', 'ملاءمة الشجرة تلقائيًا للإطار', 'Auto-Fit Tree to Frame')}</span>
                    </button>
                  </div>
                </div>

                {/* Target Person Selector for Lineage Print (Searchable) */}
                <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl space-y-2 relative">
                  <label className="text-xs font-bold text-amber-950 flex items-center justify-between">
                    <span>{tr('انتخاب و جستجوی شخص برای پرینت درختی نسب‌نامه:', 'تحديد والبحث عن شخص لطباعة شجرة نسبه:', 'Select member for lineage tree print:')}</span>
                    <span className="text-[10px] text-amber-800 font-mono">
                      {tr(
                        `${fmtDigits(printTreeLayout.nodes.length)} عضو در این نسب‌نامه`,
                        `${fmtDigits(printTreeLayout.nodes.length)} عضوًا في هذا النسب`,
                        `${fmtDigits(printTreeLayout.nodes.length)} members in lineage`
                      )}
                    </span>
                  </label>

                  {/* Selected Person Badge */}
                  {effectivePrintTargetId && members[effectivePrintTargetId] && (() => {
                    const ptMem = members[effectivePrintTargetId];
                    const ptMasked = isMemberPrivacyMasked(ptMem);
                    const ptOutsideMother = !isPrivacyUnlocked && isMotherWithOutsideSpouse(ptMem, members);
                    const ptFullName = getLocalizedMemberFullName(ptMem, language, {
                      isProtectedFemale: ptMasked,
                      isMaternalOutsideMother: ptOutsideMother,
                    });
                    const ptFather = ptMem.fatherId ? members[ptMem.fatherId] : undefined;
                    return (
                      <div className="p-2.5 bg-white border border-amber-300 rounded-xl flex items-center justify-between shadow-2xs">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-full bg-amber-500 text-slate-950 font-black flex items-center justify-center text-xs">
                            {ptFullName.trim().charAt(0) || '?'}
                          </div>
                          <div>
                            <span className="text-xs font-black text-amber-950 block">
                              {ptMasked ? '' : getClanPrefix(ptMem.clan, ptMem.lastName)}{ptFullName}
                            </span>
                            <span className="text-[10px] text-amber-800 block">
                              {ptFather && !isMemberPrivacyMasked(ptFather)
                                ? `${t('canvas.sonOf')} ${getLocalizedMemberFirstLast(ptFather, language).firstName}`
                                : tr('ریشه تبار / نیای نخستین', 'أصل النسب / الجد الأول', 'Root Ancestor')}
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setIsPrintSearchOpen(true);
                            setPrintSearchQuery('');
                          }}
                          className="px-2.5 py-1 bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1"
                          id="btn-change-print-target"
                        >
                          <Search className="w-3.5 h-3.5" />
                          <span>{tr('تغییر / جستجو', 'تغيير / بحث', 'Change / Search')}</span>
                        </button>
                      </div>
                    );
                  })()}

                  {/* Search Input Field */}
                  {(isPrintSearchOpen || !effectivePrintTargetId) && (
                    <div className="relative mt-2">
                      <Search className={`w-4 h-4 text-amber-700 absolute top-2.5 ${isRtl ? 'right-3' : 'left-3'}`} />
                      <input
                        type="text"
                        value={printSearchQuery}
                        onChange={(e) => {
                          setPrintSearchQuery(e.target.value);
                          setIsPrintSearchOpen(true);
                        }}
                        onFocus={() => setIsPrintSearchOpen(true)}
                        placeholder={tr('نام، نام خانوادگی یا نام پدر شخص را جستجو کنید...', 'ابحث عن الاسم أو اللقب أو اسم الأب...', 'Search name, surname, or father name...')}
                        className={`w-full py-2 bg-white border border-amber-400 rounded-xl text-xs font-bold text-amber-950 placeholder-amber-700/60 focus:ring-2 focus:ring-amber-500 outline-none shadow-sm ${isRtl ? 'pr-9 pl-8' : 'pl-9 pr-8'}`}
                        id="input-search-print-target"
                      />
                      {printSearchQuery && (
                        <button
                          type="button"
                          onClick={() => setPrintSearchQuery('')}
                          className={`absolute top-2.5 text-amber-700 hover:text-amber-950 cursor-pointer ${isRtl ? 'left-2.5' : 'right-2.5'}`}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}

                      {/* Dropdown Results */}
                      {isPrintSearchOpen && (
                        <div className="absolute top-full right-0 left-0 mt-1 bg-white border border-amber-300 rounded-xl shadow-xl max-h-52 overflow-y-auto z-50 divide-y divide-amber-100 p-1">
                          {Object.values(members)
                            .filter((m) => {
                              if (!m) return false;
                              if (!printSearchQuery.trim()) return true;
                              const q = printSearchQuery.trim().toLowerCase();
                              const isProt = isMemberPrivacyMasked(m);
                              if (isProt) return false;
                              if (matchesMemberLocalizedQuery(m, q, members)) return true;
                              const fullName = `${m.firstName || ''} ${m.lastName || ''}`.trim().toLowerCase();
                              const fatherName = m.fatherId && members[m.fatherId] ? (members[m.fatherId].firstName || '').toLowerCase() : '';
                              return fullName.includes(q) || fatherName.includes(q);
                            })
                            .slice(0, 30)
                            .map((m, mIdx) => {
                              const isProt = isMemberPrivacyMasked(m);
                              const isOutMother = !isPrivacyUnlocked && isMotherWithOutsideSpouse(m, members);
                              const mDisplay = getLocalizedMemberFullName(m, language, {
                                isProtectedFemale: isProt,
                                isMaternalOutsideMother: isOutMother,
                              });
                              const fMem = m.fatherId ? members[m.fatherId] : undefined;
                              const isFatherMasked = isMemberPrivacyMasked(fMem);
                              const fFull = fMem && !isFatherMasked ? getLocalizedMemberFullName(fMem, language) : '';
                              const fFirst = fMem && !isFatherMasked ? getLocalizedMemberFirstLast(fMem, language).firstName : '';
                              return (
                                <button
                                  key={`print_search_${m.id}_${mIdx}`}
                                  type="button"
                                  onClick={() => {
                                    setSelectedPrintMemberId(m.id);
                                    setIsPrintSearchOpen(false);
                                    setPrintSearchQuery('');
                                  }}
                                  className={`w-full p-2 ${isRtl ? 'text-right' : 'text-left'} hover:bg-amber-50/80 rounded-lg flex items-center justify-between transition-colors cursor-pointer`}
                                >
                                  <div>
                                    <span className="text-xs font-bold text-natural-dark block">
                                      {mDisplay} {fFirst ? `(${t('canvas.sonOf')} ${fFirst})` : tr('(ریشه تبار)', '(أصل النسب)', '(Root)')}
                                    </span>
                                    <span className="text-[10px] text-natural-sub">
                                      {fFull
                                        ? `${t('canvas.sonOf')} ${fFull}`
                                        : tr('ریشه تبار / نیای نخستین', 'أصل النسب / الجد الأول', 'Root Ancestor')}
                                    </span>
                                  </div>
                                  {effectivePrintTargetId === m.id && (
                                    <span className="text-[10px] bg-amber-500 text-slate-950 px-2 py-0.5 rounded-md font-black">
                                      {tr('انتخاب‌شده', 'محدد', 'Selected')}
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Header Toggle */}
                <div className="flex items-center justify-between pt-2 border-t border-natural-border/40 text-xs">
                  <label className="flex items-center gap-2 cursor-pointer font-bold text-natural-dark">
                    <input
                      type="checkbox"
                      checked={includePrintHeader}
                      onChange={(e) => setIncludePrintHeader(e.target.checked)}
                      className="w-4 h-4 text-amber-600 rounded border-natural-border focus:ring-amber-500 cursor-pointer"
                      id="checkbox-print-header"
                    />
                    <span>{tr('نمایش سربرگ رسمی، تاریخ و مشخصات شجره‌نامه در برگه چاپ', 'إظهار الترويسة الرسمية والتاريخ ومعلومات الشجرة في الطباعة', 'Show official header, date & tree details on print')}</span>
                  </label>
                  <span className="text-[11px] text-natural-sub font-mono">
                    {tr(
                      `${fmtDigits(printTreeLayout.nodes.length)} عضو در نسب‌نامه`,
                      `${fmtDigits(printTreeLayout.nodes.length)} عضوًا في النسب`,
                      `${fmtDigits(printTreeLayout.nodes.length)} members`
                    )}
                  </span>
                </div>
              </div>

              {/* Paper Sheet Preview Simulator */}
              <div className="flex flex-col items-center justify-center">
                <div
                  className={`w-full bg-white border-2 border-amber-300/80 rounded-2xl p-4 sm:p-6 shadow-md transition-all relative overflow-hidden flex flex-col justify-between ${
                    printOrientation === 'landscape' ? 'aspect-[1.414/1] max-w-3xl' : 'aspect-[1/1.414] max-w-lg'
                  }`}
                  style={{
                    backgroundImage:
                      bgPattern === 'parchment'
                        ? 'radial-gradient(#d97706 0.5px, transparent 0.5px), radial-gradient(#d97706 0.5px, #fef3c7 0.5px)'
                        : undefined,
                    backgroundSize: '20px 20px',
                    backgroundColor: '#fafaf9'
                  }}
                  id="print-paper-sheet-preview"
                >
                  {/* Paper Header Banner */}
                  {includePrintHeader && (
                    <div className="border-b-2 border-amber-800/30 pb-3 mb-3 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg bg-amber-800 text-amber-100 flex items-center justify-center font-black text-xs">
                          {tr('ش', 'ش', 'F')}
                        </div>
                        <div>
                          <h3 className="text-xs sm:text-sm font-black text-amber-950">
                            {tr('شجره‌نامه و نسب‌نامه رسمی', 'شجرة العائلة وسلسلة النسب الرسمية', 'Official Family Tree & Pedigree')}
                          </h3>
                          {effectivePrintTargetId && members[effectivePrintTargetId] && (() => {
                            const ptMem = members[effectivePrintTargetId];
                            const ptName = getLocalizedMemberFullName(ptMem, language, {
                              isProtectedFemale: isMemberPrivacyMasked(ptMem),
                              isMaternalOutsideMother: !isPrivacyUnlocked && isMotherWithOutsideSpouse(ptMem, members),
                            });
                            return (
                              <p className="text-[10px] text-amber-800/90 font-bold">
                                {tr('نسب‌نامه درختی مربوط به:', 'شجرة النسب الخاصة بـ:', 'Pedigree chart for:')} {isMemberPrivacyMasked(ptMem) ? '' : getClanPrefix(ptMem.clan, ptMem.lastName)}{ptName}
                              </p>
                            );
                          })()}
                        </div>
                      </div>
                      <div className={`${isRtl ? 'text-left' : 'text-right'} text-[10px] text-amber-900/80 font-bold font-mono`}>
                        <div>
                          {tr('تاریخ چاپ:', 'تاريخ الطباعة:', 'Print Date:')}{' '}
                          {fmtDigits(new Date().toLocaleDateString(language === 'en' ? 'en-US' : language === 'ar' ? 'ar-SA' : 'fa-IR'))}
                        </div>
                        <div>
                          {tr(
                            `تعداد اعضا: ${fmtDigits(printTreeLayout.nodes.length)} نفر`,
                            `عدد الأعضاء: ${fmtDigits(printTreeLayout.nodes.length)} شخصًا`,
                            `Members: ${fmtDigits(printTreeLayout.nodes.length)}`
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Maternal Lineage Notice Banner */}
                  {isPrintLineageMaternal && (
                    <div className="p-2 mb-2 bg-rose-100/90 border-2 border-rose-300 rounded-xl text-[11px] font-black text-rose-950 text-center shadow-xs flex items-center justify-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-rose-600 animate-pulse" />
                      <span>{tr('نسب‌نامه از طرف مادر', 'سلسلة النسب من جهة الأم', 'Maternal Lineage Path')}</span>
                    </div>
                  )}

                  {/* Active Pedigree Banner if present */}
                  {printTargetLineageText && (
                    <div className="p-2 mb-2 bg-amber-100/80 border border-amber-300 rounded-xl text-[11px] font-bold text-amber-950 text-center shadow-xs">
                      {tr('سلسله نسب', 'سلسلة النسب', 'Lineage')}{' '}
                      {isPrintLineageMaternal ? tr('(از طرف مادر)', '(من جهة الأم)', '(Maternal Side)') : ''}: {printTargetLineageText}
                    </div>
                  )}

                  {/* Center Canvas Miniature Visualizer */}
                  <div className="flex-1 border border-dashed border-amber-300/70 rounded-xl bg-white/70 p-3 flex flex-col items-center justify-center text-center relative overflow-hidden min-h-[160px]">
                    {/* Background watermark icon */}
                    <Trees className="w-24 h-24 text-amber-200/30 absolute inset-0 m-auto pointer-events-none" />

                    <div className="relative z-10 space-y-2 w-full">
                      {/* Horizontal Step-by-Step Chain Preview */}
                      <div className="flex flex-wrap items-center justify-center gap-1.5 max-w-full pt-1" dir={dir}>
                        {lineageChainArray.map((m, idx) => {
                          const isTarget = m.id === effectivePrintTargetId;
                          const isFemale = m.gender === 'female';
                          const isLast = idx === lineageChainArray.length - 1;
                          const boxName = getLocalizedMemberFullName(m, language, {
                            isProtectedFemale: isMemberPrivacyMasked(m),
                            isMaternalOutsideMother: !isPrivacyUnlocked && isMotherWithOutsideSpouse(m, members),
                          });
                          return (
                            <React.Fragment key={`mini_${m.id}_${idx}`}>
                              <div
                                className={`px-2 py-1 border rounded-lg text-[10px] font-bold flex flex-col items-center gap-0.5 ${
                                  isTarget
                                    ? 'bg-amber-600 text-white border-amber-700 shadow-2xs font-black'
                                    : isFemale
                                    ? 'bg-rose-100/90 border-2 border-rose-400 text-rose-950 font-black shadow-2xs'
                                    : 'bg-white border-amber-300/80 text-amber-900'
                                }`}
                              >
                                <span>{isMemberPrivacyMasked(m) ? '' : getClanPrefix(m.clan, m.lastName)}{boxName}</span>
                                {isFemale && !isTarget && (
                                  <span className="text-[8px] px-1 py-0.2 rounded font-black bg-rose-200 text-rose-950">
                                    {tr('از طرف مادر', 'من جهة الأم', 'Maternal')}
                                  </span>
                                )}
                              </div>
                              {!isLast && (
                                <span className="text-[10px] text-amber-700 font-black">{isRtl ? '←' : '→'}</span>
                              )}
                            </React.Fragment>
                          );
                        })}
                      </div>

                      <p className="text-[10px] text-natural-sub pt-1 font-bold">
                        {isPrintLineageMaternal
                          ? tr('نسب‌نامه از طرف مادر به تصویر کشیده شده است.', 'تم رسم سلسلة النسب من جهة الأم.', 'Maternal lineage hierarchy is illustrated.')
                          : tr('خروجی پرینت شامل نمودار درختی نیاکان، شخص انتخاب‌شده و نوادگان او است.', 'يشمل مخرج الطباعة مخطط الأجداد والشخص المحدد وذريته.', 'Print output includes ancestors, selected member, and descendants.')}
                      </p>
                    </div>
                  </div>

                  {/* Paper Footer Banner */}
                  <div className="pt-3 mt-3 border-t border-amber-800/20 flex justify-between items-center text-[9px] text-amber-900/70 font-bold">
                    <span>{tr('خروجی اختصاصی پرینت نسب‌نامه درختی', 'مخرج طباعة شجرة النسب المخصص', 'Dedicated Lineage Tree Print Output')}</span>
                    <span>
                      {tr('تنظیمات کاغذ:', 'إعدادات الورق:', 'Paper:')} {printPaperSize} (
                      {printOrientation === 'landscape' ? tr('افقی', 'أفقي', 'Landscape') : tr('عمودی', 'عمودي', 'Portrait')})
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Actions Footer */}
            <div className="p-4 border-t border-natural-border/60 bg-natural-footer/30 flex flex-wrap justify-between items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setShowPrintPreviewModal(false)}
                className="px-4 py-2 bg-white hover:bg-natural-footer border border-natural-border text-natural-dark text-xs font-bold rounded-xl transition-all cursor-pointer"
                id="btn-cancel-print-preview"
              >
                {tr('انصراف', 'إلغاء', 'Cancel')}
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleTriggerPrint}
                  className="px-5 py-2.5 bg-primary hover:bg-primary-hover text-white text-xs font-black rounded-xl transition-all cursor-pointer flex items-center gap-1.5 shadow-md active:scale-95"
                  id="btn-print-direct-from-modal"
                >
                  <Printer className="w-4 h-4 text-white" />
                  <span>{tr('چاپ مستقیم (پرینت روی برگه)', 'طباعة مباشرة على الورق', 'Direct Print')}</span>
                </button>

                <button
                  type="button"
                  onClick={handleExportImage}
                  disabled={isExportingImage}
                  className="px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 disabled:bg-emerald-400 text-white text-xs font-black rounded-xl transition-all cursor-pointer flex items-center gap-1.5 shadow-md active:scale-95"
                  id="btn-export-image-from-modal"
                >
                  {isExportingImage ? (
                    <RefreshCw className="w-4 h-4 text-emerald-100 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4 text-emerald-200" />
                  )}
                  <span>
                    {isExportingImage
                      ? tr('در حال تولید تصویر...', 'جاري إنشاء الصورة...', 'Generating Image...')
                      : tr('ذخیره به عنوان تصویر (PNG)', 'حفظ كصورة (PNG)', 'Save as Image (PNG)')}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Print-Only Lineage Tree Container (Renders exclusively during browser print or PNG export) */}
      <div
        id="print-only-tree-view"
        dir={dir}
        className="hidden print:block w-full p-4 bg-white text-natural-dark font-vazirmatn"
      >
        {/* Header */}
        {includePrintHeader && (
          <div className="border-b-2 border-amber-900/30 pb-3 mb-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-800 text-amber-100 flex items-center justify-center font-black text-lg">
                {tr('ش', 'ش', 'F')}
              </div>
              <div>
                <h1 className="text-lg font-black text-amber-950">
                  {tr('شجره‌نامه و نسب‌نامه رسمی', 'شجرة العائلة وسلسلة النسب الرسمية', 'Official Family Tree & Pedigree')}
                </h1>
                {effectivePrintTargetId && members[effectivePrintTargetId] && (() => {
                  const ptMem = members[effectivePrintTargetId];
                  const ptName = getLocalizedMemberFullName(ptMem, language, {
                    isProtectedFemale: isMemberPrivacyMasked(ptMem),
                    isMaternalOutsideMother: !isPrivacyUnlocked && isMotherWithOutsideSpouse(ptMem, members),
                  });
                  return (
                    <p className="text-xs font-bold text-amber-800 mt-0.5">
                      {tr('نسب‌نامه درختی مربوط به:', 'شجرة النسب الخاصة بـ:', 'Pedigree chart for:')} {isMemberPrivacyMasked(ptMem) ? '' : getClanPrefix(ptMem.clan, ptMem.lastName)}{ptName}
                    </p>
                  );
                })()}
              </div>
            </div>
            <div className={`${isRtl ? 'text-left' : 'text-right'} text-xs text-amber-900 font-bold space-y-0.5`}>
              <div>
                {tr('تاریخ چاپ:', 'تاريخ الطباعة:', 'Print Date:')}{' '}
                {fmtDigits(new Date().toLocaleDateString(language === 'en' ? 'en-US' : language === 'ar' ? 'ar-SA' : 'fa-IR'))}
              </div>
              <div>
                {tr(
                  `تعداد اعضای نسب‌نامه: ${fmtDigits(printTreeLayout.nodes.length)} نفر`,
                  `عدد أعضاء النسب: ${fmtDigits(printTreeLayout.nodes.length)} شخصًا`,
                  `Pedigree Members: ${fmtDigits(printTreeLayout.nodes.length)}`
                )}
              </div>
            </div>
          </div>
        )}

        {/* Maternal Lineage Notice Banner for Print/Export */}
        {isPrintLineageMaternal && (
          <div className="p-2 mb-3 bg-rose-100/90 border-2 border-rose-400 rounded-xl text-xs font-black text-rose-950 text-center shadow-xs flex items-center justify-center gap-2 print-lineage-box">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-600 inline-block" />
            <span>{tr('نسب‌نامه از طرف مادر', 'سلسلة النسب من جهة الأم', 'Maternal Lineage')}</span>
          </div>
        )}

        {/* Lineage Banner */}
        {printTargetLineageText && (
          <div className="p-2.5 mb-3 bg-amber-50 border border-amber-300 rounded-xl text-xs font-bold text-amber-950 text-center shadow-2xs print-lineage-box">
            {tr('سلسله نسب رسمی', 'سلسلة النسب الرسمية', 'Official Lineage')}{' '}
            {isPrintLineageMaternal ? tr('(از طرف مادر)', '(من جهة الأم)', '(Maternal Side)') : ''}: {printTargetLineageText}
          </div>
        )}

        {/* Horizontal Lineage Boxes connected with lines */}
        {lineageChainArray.length > 0 && (() => {
          const printTargetMem = effectivePrintTargetId ? members[effectivePrintTargetId] : undefined;
          const printTargetFirst = printTargetMem
            ? getLocalizedMemberFullName(printTargetMem, language, {
                isProtectedFemale: isMemberPrivacyMasked(printTargetMem),
                isMaternalOutsideMother: !isPrivacyUnlocked && isMotherWithOutsideSpouse(printTargetMem, members),
              })
            : tr('فرد انتخاب‌شده', 'الشخص المحدد', 'Selected Member');
          return (
          <div className="mb-5 border-2 border-amber-900/40 rounded-2xl p-4 bg-amber-50/40 print-lineage-box">
            <div className="flex items-center justify-between gap-2 mb-3 border-b border-amber-900/20 pb-2">
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-full bg-amber-800 shrink-0" />
                <h3 className="text-xs sm:text-sm font-black text-amber-950">
                  {tr(
                    `سلسله نسب به صورت افقی (کادرهای متصل با خط برای ${printTargetFirst}):`,
                    `سلسلة النسب أفقيًا (لـ ${printTargetFirst}):`,
                    `Horizontal Lineage Chain (for ${printTargetFirst}):`
                  )}
                </h3>
              </div>
              {isPrintLineageMaternal && (
                <span className="text-[10px] bg-rose-200 text-rose-950 border border-rose-400 px-2 py-0.5 rounded-full font-black">
                  {tr('از طرف مادر', 'من جهة الأم', 'Maternal Side')}
                </span>
              )}
            </div>
            
            <div className="flex flex-row flex-wrap items-center gap-y-3.5 gap-x-1.5" dir={dir}>
              {lineageChainArray.map((m, idx) => {
                const isLast = idx === lineageChainArray.length - 1;
                const isTarget = m.id === effectivePrintTargetId;
                const boxName = getLocalizedMemberFullName(m, language, {
                  isProtectedFemale: isMemberPrivacyMasked(m),
                  isMaternalOutsideMother: !isPrivacyUnlocked && isMotherWithOutsideSpouse(m, members),
                });
                
                return (
                  <React.Fragment key={`lineage_box_${m.id}_${idx}`}>
                    {/* Horizontal Member Box */}
                    <div
                      className={`print-lineage-box px-3.5 py-2.5 rounded-xl border-2 text-center flex flex-col items-center justify-center min-w-[130px] shadow-2xs ${
                        isTarget
                          ? 'bg-amber-700 text-white border-amber-900 font-black shadow-md ring-2 ring-amber-500/40'
                          : m.gender === 'female'
                          ? 'bg-rose-100/90 text-rose-950 border-rose-400 font-black'
                          : 'bg-white text-amber-950 border-amber-800/70 font-bold'
                      }`}
                    >
                      <div className="text-xs font-black whitespace-nowrap">
                        {isMemberPrivacyMasked(m) ? '' : getClanPrefix(m.clan, m.lastName)}{boxName}
                      </div>
                      {m.gender === 'female' && !isTarget && (
                        <span className="text-[9px] px-1.5 py-0.5 mt-1 rounded font-black border bg-rose-200 text-rose-900 border-rose-300">
                          {tr('از طرف مادر', 'من جهة الأم', 'Maternal')}
                        </span>
                      )}
                    </div>

                    {/* Connecting Line between horizontal boxes */}
                    {!isLast && (
                      <div className="flex flex-col items-center justify-center px-1 shrink-0 text-amber-900 font-black">
                        {lineageChainArray[idx + 1]?.gender === 'female' ? (
                          <span className="text-[8px] text-rose-800 font-black mb-0.5">
                            {tr('از طرف مادر', 'من جهة الأم', 'Maternal')}
                          </span>
                        ) : null}
                        <svg className={`w-7 h-4 text-amber-800 ${isRtl ? 'rotate-180' : ''}`} viewBox="0 0 28 16" fill="none" stroke="currentColor" strokeWidth="2.5">
                          <line x1="0" y1="8" x2="22" y2="8" strokeLinecap="round" />
                          <path d="M 17,3 L 24,8 L 17,13" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                        </svg>
                      </div>
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          </div>
          );
        })()}

        {/* Tree Layout Viewport */}
        <div className="print-tree-diagram-wrapper relative my-auto py-2 w-full flex flex-col items-center justify-center overflow-visible" dir="ltr">
          <div
            className="print-tree-viewport relative overflow-visible mx-auto flex items-center justify-center"
            style={{
              width: `${Math.round(printWidth * printFitScale)}px`,
              height: `${Math.round(printHeight * printFitScale)}px`,
            }}
          >
            <div
              className="relative"
              style={{
                width: `${printWidth}px`,
                height: `${printHeight}px`,
                transform: `scale(${printFitScale})`,
                transformOrigin: 'top left',
              }}
            >
              {/* Connection Lines */}
              <svg
                width={printWidth}
                height={printHeight}
                viewBox={`0 0 ${printWidth} ${printHeight}`}
                className="absolute inset-0 pointer-events-none"
                style={{ width: `${printWidth}px`, height: `${printHeight}px`, overflow: 'visible' }}
              >
                {printTreeLayout.lines.filter((l) => l.type !== 'marriage' || Math.hypot(l.x2 - l.x1, l.y2 - l.y1) <= 1400).map((line, idx) => (
                  line.type === 'marriage' && line.pathData ? (
                    <g key={`print_line_${line.id || 'line'}_${idx}`} transform={`translate(${printOffsetX}, ${printOffsetY})`}>
                      <path
                        d={line.pathData}
                        fill="none"
                        stroke={line.isDivorced ? '#64748B' : '#78350f'}
                        strokeWidth="2.2"
                        strokeLinecap="round"
                      />
                    </g>
                  ) : (
                    <line
                      key={`print_line_${line.id || 'line'}_${idx}`}
                      x1={line.x1 + printOffsetX}
                      y1={line.y1 + printOffsetY}
                      x2={line.x2 + printOffsetX}
                      y2={line.y2 + printOffsetY}
                      stroke={line.isDivorced ? '#64748B' : '#78350f'}
                      strokeWidth="2.2"
                    />
                  )
                ))}
              </svg>

              {/* Member Cards */}
              {printTreeLayout.nodes.map((node, idx) => {
                const isTarget = node.id === effectivePrintTargetId;
                const m = node.member;
                const isMale = m.gender === 'male';
                const printCardName = getLocalizedMemberFullName(m, language, {
                  isProtectedFemale: isMemberPrivacyMasked(m),
                  isMaternalOutsideMother: !isPrivacyUnlocked && isMotherWithOutsideSpouse(m, members),
                });

                return (
                  <div
                    key={`print_card_${node.id}_${idx}`}
                    id={`print-member-card-${node.id}`}
                    dir={dir}
                    className={`absolute rounded-2xl p-2 text-center flex flex-col items-center justify-center border shadow-2xs ${
                      isTarget
                        ? 'bg-amber-100 border-2 border-amber-700 shadow-md ring-2 ring-amber-500/40'
                        : isMale
                        ? 'bg-white border-amber-800/40'
                        : 'bg-rose-50 border-rose-300'
                    }`}
                    style={{
                      left: `${node.x + printOffsetX}px`,
                      top: `${node.y + printOffsetY}px`,
                      width: `${node.width}px`,
                      height: `${node.height}px`,
                    }}
                  >
                    <div className="font-black text-[11px] leading-tight text-amber-950 break-words whitespace-normal max-w-full px-1">
                      {printCardName}
                    </div>
                    {isTarget && (
                      <div className="mt-1 px-2 py-0.5 bg-amber-700 text-white rounded-md text-[9px] font-black">
                        {tr('شخص انتخاب‌شده', 'الشخص المحدد', 'Selected')}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="pt-3 border-t border-amber-900/20 flex justify-between items-center text-[10px] text-amber-900/70 font-bold print-page-footer w-full">
          <span>{tr('سامانه ثبت و مدیریت انساب - خروجی چاپ نسب‌نامه درختی', 'نظام توثيق وإدارة الأنساب - مخرج طباعة شجرة النسب', 'Family Lineage System - Pedigree Tree Printout')}</span>
          <span>
            {tr('تنظیمات برگه:', 'إعدادات الورق:', 'Paper:')} {printPaperSize} (
            {printOrientation === 'landscape' ? tr('افقی', 'أفقي', 'Landscape') : tr('عمودی', 'عمودي', 'Portrait')}
            {tr(' - در وسط صفحه', ' - في وسط الصفحة', ' - centered')})
          </span>
        </div>
      </div>

      {/* Gender & Maternal Privacy Passcode Modal (ورود رمز عبور دسترسی) */}
      {isPrivacyPasscodeModalOpen && (
        <div
          className="fixed inset-0 z-[1000] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
          dir={dir}
        >
          <div className="bg-white dark:bg-stone-900 border border-amber-500/40 rounded-2xl shadow-2xl max-w-md w-full overflow-hidden p-6 relative">
            <button
              onClick={() => {
                setIsPrivacyPasscodeModalOpen(false);
                setPrivacyPasscode('');
                setPasscodeError('');
              }}
              className={`absolute top-4 ${isRtl ? 'left-4' : 'right-4'} p-1.5 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors cursor-pointer`}
              title={tr('بستن', 'إغلاق', 'Close')}
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex flex-col items-center text-center">
              <div className="w-14 h-14 rounded-2xl bg-amber-100 dark:bg-amber-950/70 border border-amber-400/50 flex items-center justify-center mb-4 text-amber-700 dark:text-amber-400 shadow-md">
                <Lock className="w-7 h-7" />
              </div>

              <h3 className="text-lg font-black text-stone-900 dark:text-stone-100 mb-1">
                {tr('ورود رمز عبور دسترسی', 'إدخال رمز مرور الوصول', 'Enter Access Passcode')}
              </h3>
              <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed mb-5 max-w-xs">
                {tr(
                  'جهت بازگشایی فهرست کامل اعضای خاندان و نمایش مشخصات بانوان، لطفاً رمز عبور را وارد فرمایید:',
                  'لفتح القائمة الكاملة لأفراد العائلة وإظهار بيانات السيدات، يرجى إدخال رمز المرور:',
                  'Please enter the family privacy passcode to reveal full female member details:'
                )}
              </p>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const ok = await verifyGenderPasscodeAsync(privacyPasscode);
                  if (ok) {
                    setGenderPrivacyUnlocked(true);
                    setCanvasGenderFilter(pendingGenderFilter || 'all');
                    setIsPrivacyPasscodeModalOpen(false);
                    setPrivacyPasscode('');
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
                <div className="relative">
                  <input
                    type="password"
                    maxLength={10}
                    autoFocus
                    placeholder="••••"
                    value={privacyPasscode}
                    onChange={(e) => {
                      setPrivacyPasscode(e.target.value);
                      if (passcodeError) setPasscodeError('');
                    }}
                    className={`w-full text-center tracking-[0.4em] text-2xl font-black py-2.5 px-4 bg-stone-50 dark:bg-stone-800 border rounded-xl focus:outline-none transition-all ${
                      passcodeError
                        ? 'border-rose-500 ring-2 ring-rose-300 dark:ring-rose-900'
                        : 'border-amber-400/60 focus:border-amber-600 focus:ring-2 focus:ring-amber-400/30'
                    }`}
                  />
                  {passcodeError && (
                    <p className="text-[11px] text-rose-600 font-bold mt-1.5 animate-in fade-in">
                      {passcodeError}
                    </p>
                  )}
                </div>

                <div className="flex gap-2 pt-2">
                  <button
                    type="submit"
                    className="flex-1 py-2.5 px-4 bg-gradient-to-r from-emerald-700 to-emerald-800 hover:from-emerald-600 hover:to-emerald-700 text-white font-bold rounded-xl shadow-md transition-all active:scale-95 cursor-pointer flex items-center justify-center gap-2"
                  >
                    <Check className="w-4 h-4" />
                    <span>{tr('تأیید و بازگشایی', 'تأكيد وفتح', 'Confirm & Unlock')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsPrivacyPasscodeModalOpen(false);
                      setPrivacyPasscode('');
                      setPasscodeError('');
                    }}
                    className="py-2.5 px-4 bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 font-bold rounded-xl transition-all active:scale-95 cursor-pointer"
                  >
                    <span>{tr('انصراف', 'إلغاء', 'Cancel')}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Columnar Generation Browser (Miller Columns) Modal */}
      {canShowMillerBrowser && (
        <MillerColumnsModal
          isOpen={showMillerModal}
          onClose={() => setShowMillerModal(false)}
          members={members}
          selectedMemberId={selectedMemberId}
          focalMemberId={focalMemberId}
          isPrivacyUnlocked={isPrivacyUnlocked}
          canvasGenderFilter={canvasGenderFilter}
          onSelectMember={(mId) => {
            onSelectMember(mId);
          }}
          onFocusOnCanvas={(mId) => {
            setActiveTribeFilter(null);
            setFocusedBranchRootId(null);
            setDepthLimitGen(null);
            revealMemberBranch(mId);
            pendingCenterMemberIdRef.current = mId;
            if (semanticZoomEnabled && zoom < 0.60) {
              const targetZ = Math.max(initialZoomLevel || 0.75, 0.65);
              zoomRef.current = targetZ;
              setZoom(targetZ);
            }
            const existing = nodesRef.current.find((n) => n.id === mId || n.member?.id === mId);
            if (existing) {
              centerOnMember(mId, 300);
            }
          }}
        />
      )}

      {lightboxMember?.avatar && !isFemaleMemberLocked(lightboxMember, members, isPrivacyUnlocked) && (
        <PortraitLightboxModal
          isOpen={Boolean(lightboxMember)}
          onClose={() => setLightboxMember(null)}
          src={lightboxMember.avatar}
          memberName={getLocalizedMemberFullName(lightboxMember, language)}
          subtitle={
            lightboxMember.fatherId && members[lightboxMember.fatherId] && !isFemaleMemberLocked(members[lightboxMember.fatherId], members, isPrivacyUnlocked)
              ? `${t('canvas.sonOf')} ${getLocalizedText(members[lightboxMember.fatherId].firstName, language)}`
              : undefined
          }
          isDeceased={lightboxMember.isDeceased}
        />
      )}
    </div>
  );
}
