/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Trees,
  BarChart2,
  FileText,
  Megaphone,
  HandCoins,
  Compass,
  Scale,
  Camera,
  Wand2,
  CalendarHeart,
  BookOpen,
  CornerDownLeft,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  X,
  RotateCcw,
  Film,
  Music,
  Clock,
  Globe,
  Mic,
} from 'lucide-react';
import {
  CharityFundMember,
  CharityFundSettings,
  CommunityAd,
  FamilyMember,
  FeaturesVisibilityConfig,
  QuranGatheringSession,
  QuranSessionReportRecord,
  ReunionAttendee,
  ReunionSettings,
} from '../types';
import {
  subscribeToCharityFundSettings,
  subscribeToCharityMembers,
  subscribeToCommunityAds,
  subscribeToReunionAttendees,
  subscribeToReunionSettings,
} from '../firebase';
import { useLanguage } from '../utils/i18n';
import {
  formatLocalizedDigits,
  getLocalizedMemberFullName,
  getLocalizedText,
  toArabicScriptName,
  transliterateFaToEn,
} from '../utils/nameTransliteration';
import { isFemaleMemberLocked, useGenderPrivacyUnlocked } from '../utils/genderPrivacy';
import { memberMatchesNotesOrBio } from '../utils/branchHelper';
import { isPublicDocument } from '../utils/documentHelper';
import VoiceSearchButton from './VoiceSearchButton';

export type CommandActionId =
  | 'overview'
  | 'tree'
  | 'reports'
  | 'documents'
  | 'management'
  | 'about'
  | 'ads'
  | 'charity'
  | 'cemetery'
  | 'kinship'
  | 'inheritance'
  | 'facial'
  | 'photoRestore'
  | 'reunion'
  | 'quran'
  | 'wednesday'
  | 'leafTree'
  | 'accessibility'
  | 'pwaInstall';

interface CommandPaletteModalProps {
  isOpen: boolean;
  onClose: () => void;
  members: Record<string, FamilyMember>;
  featuresVisibility: FeaturesVisibilityConfig;
  isAuthenticated?: boolean;
  quranSession?: QuranGatheringSession | null;
  quranReportsArchive?: QuranSessionReportRecord[];
  onSelectMember: (memberId: string) => void;
  onOpenAd?: (adId: string) => void;
  onOpenCemeteryMember?: (memberId: string) => void;
  onExecuteAction: (action: CommandActionId) => void;
  onOpenAdvancedSearch?: () => void;
}

type CommandGroup =
  | 'members'
  | 'ads'
  | 'documents'
  | 'cemetery'
  | 'memories'
  | 'charity'
  | 'reunion'
  | 'quran'
  | 'actions';

interface CommandItem {
  key: string;
  group: CommandGroup;
  title: string;
  subtitle: string;
  keywords: string;
  icon: React.ReactNode;
  onRun: () => void;
}

function normalizeSearchText(value?: string | null): string {
  if (!value) return '';
  try {
    return String(value)
      .toLowerCase()
      .replace(/[\u200c\u200d\u200e\u200f]/g, ' ')
      .replace(/[يى]/g, 'ی')
      .replace(/ك/g, 'ک')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
      .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
      .replace(/\s+/g, ' ')
      .trim();
  } catch {
    return '';
  }
}

function safeTranslitEn(value?: string | null): string {
  if (!value) return '';
  try {
    return transliterateFaToEn(String(value));
  } catch {
    return '';
  }
}

function safeToArabic(value?: string | null): string {
  if (!value) return '';
  try {
    return toArabicScriptName(String(value));
  } catch {
    return '';
  }
}

function truncateText(value: string, maxLen = 88): string {
  const clean = value.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen).trim()}…`;
}

const RECENT_SEARCHES_KEY = 'sediqi_recent_searches_v1';
const MAX_RECENT_SEARCHES = 5;

function loadRecentSearches(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENT_SEARCHES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((x): x is string => typeof x === 'string' && x.trim().length >= 2)
      .slice(0, MAX_RECENT_SEARCHES);
  } catch {
    return [];
  }
}

function saveRecentSearches(items: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(items.slice(0, MAX_RECENT_SEARCHES)));
  } catch {
    // Ignore storage quota or private mode failures
  }
}

function isImageAvatarUrl(value?: string | null): boolean {
  if (!value || typeof value !== 'string') return false;
  const trimmed = value.trim();
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('/')
  );
}

const AVATAR_GRADIENTS = [
  'from-[#1B4332] to-[#2D6A4F]',
  'from-[#7F5539] to-[#9A6B2F]',
  'from-[#1F5652] to-[#2E7C74]',
  'from-[#4A5D3F] to-[#6B7E58]',
  'from-[#5C3D2E] to-[#8C5E3C]',
  'from-[#264653] to-[#2A6F72]',
];

function getInitialChar(name: string): string {
  const clean = name.trim();
  if (!clean) return '؟';
  const cp = clean.codePointAt(0);
  return cp ? String.fromCodePoint(cp) : clean.charAt(0);
}

function getAvatarGradient(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return AVATAR_GRADIENTS[Math.abs(hash) % AVATAR_GRADIENTS.length];
}

function MemberAvatarMedallion({
  member,
  displayName,
}: {
  member: FamilyMember;
  displayName: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const avatarSrc = !imgFailed && isImageAvatarUrl(member.avatar) ? member.avatar!.trim() : '';
  const initialSource = member.firstName || displayName;
  const gradient = getAvatarGradient(member.id || displayName);
  const ringClass = member.isDeceased
    ? 'ring-[#9A6B2F]/35 dark:ring-amber-500/35'
    : 'ring-[#1B4332]/25 dark:ring-emerald-400/30';

  if (avatarSrc) {
    return (
      <span
        className={`relative w-10 h-10 rounded-xl overflow-hidden shrink-0 ring-1 ${ringClass} bg-stone-100 dark:bg-slate-800 shadow-xs`}
      >
        <img
          src={avatarSrc}
          alt={displayName}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setImgFailed(true)}
          className={`w-full h-full object-cover ${member.isDeceased ? 'grayscale-[25%]' : ''}`}
        />
      </span>
    );
  }

  return (
    <span
      className={`w-10 h-10 rounded-xl bg-gradient-to-br ${gradient} text-[#FDFBF7] flex items-center justify-center shrink-0 ring-1 ${ringClass} shadow-xs text-[15px] font-bold select-none`}
      aria-hidden="true"
    >
      {getInitialChar(initialSource)}
    </span>
  );
}

const GROUP_TONES: Record<
  CommandGroup,
  { badgeBg: string; headerText: string }
> = {
  members: {
    badgeBg: 'bg-[#1B4332]/10 dark:bg-emerald-500/15 text-[#1B4332] dark:text-emerald-300',
    headerText: 'text-[#1B4332] dark:text-emerald-300',
  },
  ads: {
    badgeBg: 'bg-[#B6874C]/15 dark:bg-amber-500/15 text-[#8A5A1E] dark:text-amber-300',
    headerText: 'text-[#8A5A1E] dark:text-amber-300',
  },
  documents: {
    badgeBg: 'bg-[#264653]/12 dark:bg-cyan-500/15 text-[#264653] dark:text-cyan-300',
    headerText: 'text-[#264653] dark:text-cyan-300',
  },
  cemetery: {
    badgeBg: 'bg-[#5F5649]/14 dark:bg-stone-500/20 text-[#4F473C] dark:text-stone-300',
    headerText: 'text-[#5C5142] dark:text-stone-300',
  },
  memories: {
    badgeBg: 'bg-[#9A5B32]/14 dark:bg-orange-500/15 text-[#8C4D26] dark:text-orange-300',
    headerText: 'text-[#8C4D26] dark:text-orange-300',
  },
  charity: {
    badgeBg: 'bg-emerald-700/12 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300',
    headerText: 'text-emerald-800 dark:text-emerald-300',
  },
  reunion: {
    badgeBg: 'bg-[#8F4A4A]/12 dark:bg-rose-500/15 text-[#7F3D3D] dark:text-rose-300',
    headerText: 'text-[#7F3D3D] dark:text-rose-300',
  },
  quran: {
    badgeBg: 'bg-[#0E6B6A]/12 dark:bg-teal-500/15 text-[#0E5E5D] dark:text-teal-300',
    headerText: 'text-[#0E5E5D] dark:text-teal-300',
  },
  actions: {
    badgeBg: 'bg-[#9A6B2F]/14 dark:bg-amber-500/15 text-[#7D541F] dark:text-amber-300',
    headerText: 'text-[#7D541F] dark:text-amber-300',
  },
};

/** Subtle inline Persian geometric motif for the search header backdrop. */
const HEADER_PATTERN_STYLE: React.CSSProperties = {
  backgroundImage: `url("data:image/svg+xml,%3Csvg width='56' height='56' viewBox='0 0 56 56' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' stroke='%239A6B2F' stroke-width='0.65' stroke-opacity='0.22'%3E%3Cpolygon points='28,4 52,28 28,52 4,28'/%3E%3Crect x='14' y='14' width='28' height='28' transform='rotate(45 28 28)'/%3E%3Ccircle cx='28' cy='28' r='8'/%3E%3C/g%3E%3C/svg%3E")`,
  backgroundSize: '56px 56px',
};

/** Highlights the first matching phrase in plain text without breaking RTL shaping. */
function HighlightedText({ text, query }: { text: string; query: string }) {
  const trimmed = query.trim();
  if (!trimmed || trimmed.length < 2) {
    return <>{text}</>;
  }
  const lowerText = text.toLowerCase();
  const lowerQuery = trimmed.toLowerCase();
  const idx = lowerText.indexOf(lowerQuery);
  if (idx < 0) {
    return <>{text}</>;
  }
  const before = text.slice(0, idx);
  const match = text.slice(idx, idx + trimmed.length);
  const after = text.slice(idx + trimmed.length);
  return (
    <>
      {before}
      <mark className="bg-[#B6874C]/25 dark:bg-amber-400/25 text-[#1B4332] dark:text-amber-100 rounded-[4px] px-0.5 font-semibold">
        {match}
      </mark>
      {after}
    </>
  );
}

export default function CommandPaletteModal({
  isOpen,
  onClose,
  members,
  featuresVisibility,
  isAuthenticated = false,
  quranSession,
  quranReportsArchive = [],
  onSelectMember,
  onOpenAd,
  onOpenCemeteryMember,
  onExecuteAction,
}: CommandPaletteModalProps) {
  const { language, dir, isRtl, tr } = useLanguage();
  const isGenderUnlocked = useGenderPrivacyUnlocked();
  const fmtDigits = useCallback(
    (v: string | number) => formatLocalizedDigits(v, language),
    [language]
  );

  const [query, setQuery] = useState('');
  const [lastName, setLastName] = useState('');
  const [fatherName, setFatherName] = useState('');
  const [grandfatherName, setGrandfatherName] = useState('');
  const [notesQuery, setNotesQuery] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [selectedGroup, setSelectedGroup] = useState<CommandGroup | 'all'>('all');
  const [activeIndex, setActiveIndex] = useState(0);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => loadRecentSearches());

  const deferredQuery = useDeferredValue(query);
  const deferredLastName = useDeferredValue(lastName);
  const deferredFatherName = useDeferredValue(fatherName);
  const deferredGrandfatherName = useDeferredValue(grandfatherName);
  const deferredNotesQuery = useDeferredValue(notesQuery);

  // Live cross-section data (kept ready in background while modal is open)
  const [communityAds, setCommunityAds] = useState<CommunityAd[]>([]);
  const [charitySettings, setCharitySettings] = useState<CharityFundSettings | null>(null);
  const [charityMembers, setCharityMembers] = useState<CharityFundMember[]>([]);
  const [reunionSettings, setReunionSettings] = useState<ReunionSettings | null>(null);
  const [reunionAttendees, setReunionAttendees] = useState<ReunionAttendee[]>([]);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const keyboardNavRef = useRef(false);

  const recordRecentSearch = useCallback((rawTerm: string) => {
    const clean = rawTerm.trim();
    if (clean.length < 2) return;
    setRecentSearches((prev) => {
      const next = [clean, ...prev.filter((item) => item !== clean)].slice(0, MAX_RECENT_SEARCHES);
      saveRecentSearches(next);
      return next;
    });
  }, []);

  const removeRecentSearch = useCallback((term: string) => {
    setRecentSearches((prev) => {
      const next = prev.filter((item) => item !== term);
      saveRecentSearches(next);
      return next;
    });
  }, []);

  const clearRecentSearches = useCallback(() => {
    setRecentSearches([]);
    saveRecentSearches([]);
  }, []);

  const visibleMemberCount = useMemo(() => {
    let count = 0;
    for (const m of Object.values(members)) {
      if (m && m.id && !isFemaleMemberLocked(m, members, isGenderUnlocked)) {
        count++;
      }
    }
    return count;
  }, [members, isGenderUnlocked]);

  // Reset cleanly on each open; skip autofocus on touch devices to avoid IME jump
  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    setLastName('');
    setFatherName('');
    setGrandfatherName('');
    setNotesQuery('');
    setShowFilters(false);
    setSelectedGroup('all');
    setActiveIndex(0);
    setRecentSearches(loadRecentSearches());

    const isTouch =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(pointer: coarse)').matches ||
        /Android|iPhone|iPad/i.test(navigator.userAgent || ''));
    if (!isTouch) {
      const timer = window.setTimeout(() => inputRef.current?.focus(), 60);
      return () => window.clearTimeout(timer);
    }
  }, [isOpen]);

  // Background subscriptions so every section stays searchable while modal is open
  useEffect(() => {
    if (!isOpen) return;
    const unsubs: Array<() => void> = [];

    if (featuresVisibility.showCommunityAds !== false) {
      unsubs.push(
        subscribeToCommunityAds((ads) => {
          setCommunityAds(Array.isArray(ads) ? ads : []);
        })
      );
    } else {
      setCommunityAds([]);
    }

    if (featuresVisibility.showCharityFund !== false) {
      unsubs.push(
        subscribeToCharityFundSettings((settings) => {
          setCharitySettings(settings || null);
        })
      );
      if (isAuthenticated) {
        unsubs.push(
          subscribeToCharityMembers((list) => {
            setCharityMembers(Array.isArray(list) ? list : []);
          })
        );
      } else {
        setCharityMembers([]);
      }
    } else {
      setCharitySettings(null);
      setCharityMembers([]);
    }

    if (featuresVisibility.showReunionHub !== false) {
      unsubs.push(
        subscribeToReunionSettings((settings) => {
          setReunionSettings(settings || null);
        })
      );
      unsubs.push(
        subscribeToReunionAttendees((list) => {
          setReunionAttendees(Array.isArray(list) ? list : []);
        })
      );
    } else {
      setReunionSettings(null);
      setReunionAttendees([]);
    }

    return () => {
      for (const unsub of unsubs) {
        try {
          unsub();
        } catch {
          // Ignore unsubscribe failure
        }
      }
    };
  }, [
    isOpen,
    isAuthenticated,
    featuresVisibility.showCommunityAds,
    featuresVisibility.showCharityFund,
    featuresVisibility.showReunionHub,
  ]);

  const activeFilterCount =
    (lastName.trim() ? 1 : 0) +
    (fatherName.trim() ? 1 : 0) +
    (grandfatherName.trim() ? 1 : 0) +
    (notesQuery.trim() ? 1 : 0);

  const hasAnySearchText = Boolean(query.trim() || activeFilterCount > 0);
  const deferredSearchActive = Boolean(
    deferredQuery.trim() ||
      deferredLastName.trim() ||
      deferredFatherName.trim() ||
      deferredGrandfatherName.trim() ||
      deferredNotesQuery.trim()
  );

  const handleClearAll = () => {
    setQuery('');
    setLastName('');
    setFatherName('');
    setGrandfatherName('');
    setNotesQuery('');
    setSelectedGroup('all');
    setActiveIndex(0);
    inputRef.current?.focus();
  };

  const matchesMemberField = (
    m: FamilyMember | null | undefined,
    rawQ: string,
    field: 'first' | 'last'
  ): boolean => {
    const nq = normalizeSearchText(rawQ);
    if (!m || !nq) return false;
    const candidates =
      field === 'first'
        ? [
            m.firstName,
            m.firstNameEn,
            m.firstNameAr,
            safeTranslitEn(m.firstName),
            safeToArabic(m.firstName),
            m.officialName,
            safeTranslitEn(m.officialName),
            safeToArabic(m.officialName),
            m.nickname,
            safeTranslitEn(m.nickname),
            safeToArabic(m.nickname),
          ]
        : [
            m.lastName,
            m.lastNameEn,
            m.lastNameAr,
            safeTranslitEn(m.lastName),
            safeToArabic(m.lastName),
          ];
    return candidates.some((c) => Boolean(c && normalizeSearchText(c).includes(nq)));
  };

  // All sections/tools stay indexed in the background and appear ONLY when matched by a search
  const backgroundActions = useMemo<CommandItem[]>(() => {
    const items: CommandItem[] = [];
    const push = (
      visible: boolean,
      id: CommandActionId,
      title: string,
      subtitle: string,
      keywords: string,
      icon: React.ReactNode
    ) => {
      if (!visible) return;
      items.push({
        key: `act_${id}`,
        group: 'actions',
        title,
        subtitle,
        keywords,
        icon,
        onRun: () => {
          onExecuteAction(id);
          onClose();
        },
      });
    };

    push(
      featuresVisibility.showFamilyTree !== false,
      'tree',
      tr('درختواره شجره‌نامه', 'شجرة العائلة', 'Family Tree'),
      tr('نمای تعاملی نسل‌ها و شاخه‌ها', 'عرض تفاعلي للأجيال والفروع', 'Interactive tree canvas'),
      'tree lineage شجره درختواره نسب نسل',
      <Trees className="w-[18px] h-[18px] text-[#1B4332] dark:text-emerald-400" />
    );
    push(
      featuresVisibility.showCommunityAds !== false,
      'ads',
      tr('تبلیغات شما', 'إعلاناتكم', 'Your Ads'),
      tr('آگهی‌های تصویری، صوتی و ویدیویی اعضا', 'إعلانات الأعضاء والمجتمع', 'Member photo, audio & video ads'),
      'ads تبلیغات آگهی کسب و کار مغازه فروشگاه تبلیغ',
      <Megaphone className="w-[18px] h-[18px] text-[#9A6B2F] dark:text-amber-400" />
    );
    push(
      featuresVisibility.showCharityFund !== false,
      'charity',
      tr('صندوق خیریه و قرض‌الحسنه', 'صندوق الخيرية والقرض الحسن', 'Charity Fund'),
      tr('واریزی‌ها، تسهیلات و گزارش‌های مالی صندوق', 'المساهمات والقروض والتقارير المالية', 'Donations, loans & financial reports'),
      'charity fund خیریه قرض الحسنه صندوق کمک وام پویش',
      <HandCoins className="w-[18px] h-[18px] text-[#1B4332] dark:text-emerald-400" />
    );
    push(
      featuresVisibility.showReportsTab !== false,
      'reports',
      tr('گزارش‌ها، آمار و گاه‌شمار', 'التقارير والإحصاءات', 'Reports & Statistics'),
      tr('نمودارهای جمعیت، طومار کهن و خط زمانی', 'الرسوم البيانية والطومار والخط الزمني', 'Charts, lineage scroll & timeline'),
      'reports stats timeline گزارش آمار گاه شمار نمودار طومار',
      <BarChart2 className="w-[18px] h-[18px] text-stone-600 dark:text-slate-300" />
    );
    push(
      featuresVisibility.showReportsTab !== false && featuresVisibility.showDocumentsTab !== false,
      'documents',
      tr('آرشیو اسناد و مدارک', 'أرشيف الوثائق', 'Documents Archive'),
      tr('اسناد تاریخی، شناسنامه‌ها و تصاویر آرشیوی', 'الوثائق التاريخية والصور', 'Historical documents & certificates'),
      'documents archive اسناد مدارک آرشیو شناسنامه وقف نامه',
      <FileText className="w-[18px] h-[18px] text-[#1B4332] dark:text-emerald-400" />
    );
    push(
      featuresVisibility.showKarianCemetery !== false,
      'cemetery',
      tr('آرامستان تاریخی کاریان', 'مقبرة كاريان التاريخية', 'Karian Cemetery'),
      tr('نقشه مزار بزرگان و موقعیت قبور', 'خريطة القبور ومواقعها', 'Historical grave map & epitaphs'),
      'cemetery grave آرامستان مزار قبر کاریان سنگ نبشته',
      <Compass className="w-[18px] h-[18px] text-[#1B4332] dark:text-emerald-400" />
    );
    push(
      featuresVisibility.showShafiiInheritance !== false,
      'inheritance',
      tr('محاسبه ارث شرعی (شافعی)', 'الميراث الشرعي (شافعي)', 'Inheritance Calculator (Shafi’i)'),
      tr('تقسیم سهم‌الارث وراث طبق فقه شافعی', 'حساب حصص الورثة وفق الفقه الشافعي', 'Islamic inheritance shares'),
      'inheritance ارث شافعی میراث سهم وراث',
      <Scale className="w-[18px] h-[18px] text-[#1B4332] dark:text-emerald-400" />
    );
    push(
      featuresVisibility.showReunionHub !== false,
      'reunion',
      tr('همایش و گردهمایی خاندان', 'الملتقى العائلي', 'Family Reunion'),
      tr('ثبت‌نام و برنامه‌ریزی دیدارهای خانوادگی', 'التسجيل وبرنامج الملتقى', 'Event registration & roster'),
      'reunion event همایش گردهمایی ثبت نام دورهمی',
      <CalendarHeart className="w-[18px] h-[18px] text-[#9A6B2F] dark:text-amber-400" />
    );
    push(
      featuresVisibility.showQuranGathering !== false,
      'quran',
      tr('محفل انس با قرآن', 'محفل القرآن', 'Quran Gathering'),
      tr('برنامه ختم قرآن و تقسیم جزء‌ها', 'ختم القرآن وتوزيع الأجزاء', 'Quran reading circles & volunteers'),
      'quran قرآن ختم جزء محفل تلاوت',
      <BookOpen className="w-[18px] h-[18px] text-[#1B4332] dark:text-emerald-400" />
    );
    push(
      featuresVisibility.showFacialResemblance !== false,
      'facial',
      tr('سنجش شباهت چهره', 'قياس تشابه الوجوه', 'Facial Resemblance'),
      tr('مقایسه تصاویر چهره میان نسل‌ها', 'مقارنة صور الأعضاء', 'Compare portraits across generations'),
      'face resemblance شباهت چهره عکس',
      <Camera className="w-[18px] h-[18px] text-stone-600 dark:text-slate-300" />
    );
    push(
      featuresVisibility.showPhotoRestoration !== false,
      'photoRestore',
      tr('احیا و رنگی‌سازی عکس قدیمی', 'ترميم وتلوين الصور', 'Photo Restoration'),
      tr('بهبود کیفیت و وضوح عکس‌های تاریخی', 'تحسين جودة الصور القديمة', 'Enhance & colorize vintage portraits'),
      'restore photo احیا رنگی سازی عکس قدیمی',
      <Wand2 className="w-[18px] h-[18px] text-[#9A6B2F] dark:text-amber-400" />
    );
    return items;
  }, [featuresVisibility, onExecuteAction, onClose, tr]);

  const groupedResults = useMemo<Record<CommandGroup, CommandItem[]>>(() => {
    const empty: Record<CommandGroup, CommandItem[]> = {
      members: [],
      ads: [],
      documents: [],
      cemetery: [],
      memories: [],
      charity: [],
      reunion: [],
      quran: [],
      actions: [],
    };

    const q = normalizeSearchText(deferredQuery);
    const qLastName = normalizeSearchText(deferredLastName);
    const qFather = normalizeSearchText(deferredFatherName);
    const qGrandfather = normalizeSearchText(deferredGrandfatherName);
    const qNotes = normalizeSearchText(deferredNotesQuery);
    const advActive = Boolean(qLastName || qFather || qGrandfather || qNotes);
    const searchActive = Boolean(q || advActive);

    // Crucial: keep background sections/tools hidden until a search is actually performed
    if (!searchActive) {
      return empty;
    }

    const sectionTerms = [q, qLastName, qFather, qNotes].filter(Boolean);
    const matchesSection = (...fields: Array<string | undefined | null>): boolean => {
      if (sectionTerms.length === 0) return false;
      const hay = normalizeSearchText(fields.filter(Boolean).join(' '));
      return sectionTerms.every((term) => hay.includes(term));
    };

    const result: Record<CommandGroup, CommandItem[]> = { ...empty };
    const allMembers = Object.values(members);

    // 1. Family Tree Members
    for (const m of allMembers) {
      if (!m || !m.id) continue;
      if (isFemaleMemberLocked(m, members, isGenderUnlocked)) continue;

      const fullName = getLocalizedMemberFullName(m, language);
      const father = m.fatherId ? members[m.fatherId] : null;
      const grandfather = father && father.fatherId ? members[father.fatherId] : null;
      const isFatherLocked = Boolean(father && isFemaleMemberLocked(father, members, isGenderUnlocked));
      const isGrandfatherLocked = Boolean(
        grandfather && isFemaleMemberLocked(grandfather, members, isGenderUnlocked)
      );
      const fatherFirst = father && !isFatherLocked ? getLocalizedText(father.firstName, language) : '';

      if (q) {
        if (advActive) {
          if (!matchesMemberField(m, q, 'first')) continue;
        } else {
          const haystack = normalizeSearchText(
            [
              m.firstName,
              m.firstNameEn,
              m.firstNameAr,
              m.lastName,
              m.lastNameEn,
              m.lastNameAr,
              m.officialName,
              m.nickname,
              m.clan,
              m.birthPlace,
              m.deathPlace,
              m.currentResidence,
              m.occupation,
              m.notes,
              m.bio,
              fullName,
              fatherFirst,
              safeTranslitEn(m.firstName),
              safeToArabic(m.firstName),
            ]
              .filter(Boolean)
              .join(' ')
          );
          if (!haystack.includes(q)) continue;
        }
      }

      if (qLastName && !matchesMemberField(m, qLastName, 'last')) continue;
      if (qFather && (isFatherLocked || !matchesMemberField(father, qFather, 'first'))) continue;
      if (qGrandfather && (isGrandfatherLocked || !matchesMemberField(grandfather, qGrandfather, 'first'))) {
        continue;
      }

      let noteSnippet = '';
      if (qNotes) {
        try {
          const noteMatch = memberMatchesNotesOrBio(m, deferredNotesQuery.trim().toLowerCase(), language);
          if (!noteMatch || !noteMatch.matched) continue;
          noteSnippet = noteMatch.snippet || '';
        } catch {
          continue;
        }
      }

      const statusText = m.isDeceased
        ? tr('درگذشته', 'متوفى', 'Deceased')
        : tr('در قید حیات', 'على قيد الحياة', 'Living');
      const placeText = m.currentResidence || m.birthPlace || '';
      const subParts = [
        fatherFirst ? `${tr('فرزند', 'نجل', 'of')} ${fatherFirst}` : '',
        statusText,
        placeText ? getLocalizedText(placeText, language) : '',
        noteSnippet,
      ].filter(Boolean);

      result.members.push({
        key: `mem_${m.id}`,
        group: 'members',
        title: fullName,
        subtitle: subParts.join(' · '),
        keywords: fullName,
        icon: <MemberAvatarMedallion member={m} displayName={fullName} />,
        onRun: () => {
          onSelectMember(m.id);
          onClose();
        },
      });
      if (result.members.length >= (advActive ? 25 : 15)) break;
    }

    // 2. Community Ads
    if (featuresVisibility.showCommunityAds !== false && communityAds.length > 0) {
      for (const ad of communityAds) {
        if (!ad || !ad.id) continue;
        if (!isAuthenticated && ad.status !== 'active') continue;
        const linkedMember = ad.linkedMemberId ? members[ad.linkedMemberId] : null;
        const linkedMemberName =
          linkedMember && !isFemaleMemberLocked(linkedMember, members, isGenderUnlocked)
            ? getLocalizedMemberFullName(linkedMember, language)
            : '';

        if (
          matchesSection(
            ad.title,
            ad.description,
            ad.advertiserName,
            ad.category,
            ad.keywords,
            ad.city,
            ad.contactPhone,
            linkedMemberName,
            'تبلیغات آگهی'
          )
        ) {
          const mediaLabel =
            ad.mediaType === 'video'
              ? tr('ویدیویی', 'فيديو', 'Video')
              : ad.mediaType === 'audio'
                ? tr('صوتی', 'صوتي', 'Audio')
                : tr('تصویری', 'صورة', 'Image');
          const subParts = [
            ad.advertiserName,
            ad.category,
            ad.city,
            mediaLabel,
            ad.status !== 'active' ? tr('غیرفعال/پیش‌نویس', 'مسودة', ad.status) : '',
            ad.description ? truncateText(ad.description, 52) : '',
          ].filter(Boolean);

          result.ads.push({
            key: `ad_${ad.id}`,
            group: 'ads',
            title: ad.title || ad.advertiserName || tr('آگهی', 'إعلان', 'Ad'),
            subtitle: subParts.join(' · '),
            keywords: ad.title,
            icon: <Megaphone className="w-[18px] h-[18px] text-[#9A6B2F] dark:text-amber-400" />,
            onRun: () => {
              if (onOpenAd) {
                onOpenAd(ad.id);
              } else {
                onExecuteAction('ads');
              }
              onClose();
            },
          });
          if (result.ads.length >= 10) break;
        }
      }
    }

    // 3. Documents Archive
    if (featuresVisibility.showReportsTab !== false && featuresVisibility.showDocumentsTab !== false) {
      for (const m of allMembers) {
        if (!m || !m.id || !Array.isArray(m.documents) || m.documents.length === 0) continue;
        if (isFemaleMemberLocked(m, members, isGenderUnlocked)) continue;
        const ownerName = getLocalizedMemberFullName(m, language);

        for (const doc of m.documents) {
          if (!doc) continue;
          if (!isAuthenticated && !isPublicDocument(doc)) continue;
          if (matchesSection(doc.title, doc.notes, doc.uploadDate, ownerName, 'سند مدرک')) {
            result.documents.push({
              key: `doc_${m.id}_${doc.id || doc.title}`,
              group: 'documents',
              title: doc.title || tr('سند', 'وثيقة', 'Document'),
              subtitle: [
                ownerName,
                doc.uploadDate ? fmtDigits(doc.uploadDate) : '',
                doc.notes ? truncateText(doc.notes, 45) : '',
              ]
                .filter(Boolean)
                .join(' · '),
              keywords: doc.title,
              icon: <FileText className="w-[18px] h-[18px] text-[#1B4332] dark:text-emerald-400" />,
              onRun: () => {
                onSelectMember(m.id);
                onClose();
              },
            });
            if (result.documents.length >= 10) break;
          }
        }
        if (result.documents.length >= 10) break;
      }
    }

    // 4. Karian Cemetery Graves
    if (featuresVisibility.showKarianCemetery !== false) {
      for (const m of allMembers) {
        if (!m || !m.id || !m.isDeceased) continue;
        if (isFemaleMemberLocked(m, members, isGenderUnlocked)) continue;
        const hasGraveMeta = Boolean(m.burialPlace || m.cemeteryPlot || m.graveInscription || m.burialCoords);
        if (!hasGraveMeta) continue;
        const ownerName = getLocalizedMemberFullName(m, language);

        if (
          matchesSection(
            ownerName,
            m.burialPlace,
            m.cemeteryPlot,
            m.graveInscription,
            m.deathPlace,
            'مزار آرامستان قبر کاریان'
          )
        ) {
          result.cemetery.push({
            key: `cem_${m.id}`,
            group: 'cemetery',
            title: ownerName,
            subtitle: [
              m.burialPlace || tr('آرامستان تاریخی کاریان', 'مقبرة كاريان', 'Karian Cemetery'),
              m.cemeteryPlot ? `${tr('قطعه', 'قسم', 'Plot')} ${fmtDigits(m.cemeteryPlot)}` : '',
              m.graveInscription ? truncateText(m.graveInscription, 45) : '',
            ]
              .filter(Boolean)
              .join(' · '),
            keywords: ownerName,
            icon: <Compass className="w-[18px] h-[18px] text-[#1B4332] dark:text-emerald-400" />,
            onRun: () => {
              if (onOpenCemeteryMember) {
                onOpenCemeteryMember(m.id);
              } else {
                onExecuteAction('cemetery');
              }
              onClose();
            },
          });
          if (result.cemetery.length >= 8) break;
        }
      }
    }

    // 5. Voice & Video Memories
    for (const m of allMembers) {
      if (!m || !m.id) continue;
      if (isFemaleMemberLocked(m, members, isGenderUnlocked)) continue;
      const ownerName = getLocalizedMemberFullName(m, language);

      if (Array.isArray(m.videoMemories)) {
        for (const vid of m.videoMemories) {
          if (!vid) continue;
          if (matchesSection(vid.title, vid.description, vid.recordedDate, ownerName, 'ویدیو فیلم')) {
            result.memories.push({
              key: `vid_${m.id}_${vid.id || vid.title}`,
              group: 'memories',
              title: vid.title || tr('ویدیو', 'فيديو', 'Video'),
              subtitle: [
                tr('ویدیو', 'فيديو', 'Video'),
                ownerName,
                vid.recordedDate ? fmtDigits(vid.recordedDate) : '',
                vid.description ? truncateText(vid.description, 45) : '',
              ]
                .filter(Boolean)
                .join(' · '),
              keywords: vid.title,
              icon: <Film className="w-[18px] h-[18px] text-[#9A6B2F] dark:text-amber-400" />,
              onRun: () => {
                onSelectMember(m.id);
                onClose();
              },
            });
            if (result.memories.length >= 8) break;
          }
        }
      }

      if (isAuthenticated && Array.isArray(m.audioMemories) && result.memories.length < 8) {
        for (const aud of m.audioMemories) {
          if (!aud) continue;
          if (matchesSection(aud.title, aud.description, aud.recordedDate, ownerName, 'صوت صدا خاطره')) {
            result.memories.push({
              key: `aud_${m.id}_${aud.id || aud.title}`,
              group: 'memories',
              title: aud.title || tr('فایل صوتی', 'ملف صوتي', 'Audio'),
              subtitle: [
                tr('صوتی', 'صوتي', 'Audio'),
                ownerName,
                aud.recordedDate ? fmtDigits(aud.recordedDate) : '',
                aud.description ? truncateText(aud.description, 45) : '',
              ]
                .filter(Boolean)
                .join(' · '),
              keywords: aud.title,
              icon: <Music className="w-[18px] h-[18px] text-[#1B4332] dark:text-emerald-400" />,
              onRun: () => {
                onSelectMember(m.id);
                onClose();
              },
            });
            if (result.memories.length >= 8) break;
          }
        }
      }
      if (result.memories.length >= 8) break;
    }

    // 6. Charity Fund
    if (featuresVisibility.showCharityFund !== false && charitySettings) {
      const campaigns = Array.isArray(charitySettings.campaigns) ? charitySettings.campaigns : [];
      for (const camp of campaigns) {
        if (!camp || !camp.title) continue;
        if (matchesSection(camp.title, camp.description, camp.deadline, 'خیریه پویش صندوق')) {
          result.charity.push({
            key: `charity_camp_${camp.id}`,
            group: 'charity',
            title: camp.title,
            subtitle: [
              tr('پویش خیریه', 'حملة خيرية', 'Charity Campaign'),
              camp.status === 'completed'
                ? tr('تکمیل‌شده', 'مكتملة', 'Completed')
                : tr('فعال', 'نشطة', 'Active'),
              camp.description ? truncateText(camp.description, 50) : '',
            ]
              .filter(Boolean)
              .join(' · '),
            keywords: camp.title,
            icon: <HandCoins className="w-[18px] h-[18px] text-[#1B4332] dark:text-emerald-400" />,
            onRun: () => {
              onExecuteAction('charity');
              onClose();
            },
          });
        }
      }

      if (
        result.charity.length === 0 &&
        matchesSection(
          charitySettings.fundName,
          charitySettings.subtitle,
          charitySettings.description,
          charitySettings.announcementText,
          charitySettings.loanRulesSummary,
          'خیریه صندوق قرض الحسنه وام'
        )
      ) {
        result.charity.push({
          key: 'charity_overview',
          group: 'charity',
          title: charitySettings.fundName || tr('صندوق خیریه و قرض‌الحسنه', 'صندوق الخيرية', 'Charity Fund'),
          subtitle: truncateText(charitySettings.announcementText || charitySettings.description || '', 72),
          keywords: charitySettings.fundName,
          icon: <HandCoins className="w-[18px] h-[18px] text-[#1B4332] dark:text-emerald-400" />,
          onRun: () => {
            onExecuteAction('charity');
            onClose();
          },
        });
      }

      if (isAuthenticated && charityMembers.length > 0) {
        for (const cm of charityMembers) {
          if (!cm || !cm.fullName) continue;
          if (matchesSection(cm.fullName, cm.notes, 'عضو صندوق خیریه')) {
            result.charity.push({
              key: `charity_mem_${cm.id}`,
              group: 'charity',
              title: cm.fullName,
              subtitle: [
                tr('عضو صندوق خیریه', 'عضو الصندوق', 'Charity Member'),
                cm.notes ? truncateText(cm.notes, 45) : '',
              ]
                .filter(Boolean)
                .join(' · '),
              keywords: cm.fullName,
              icon: <HandCoins className="w-[18px] h-[18px] text-[#1B4332] dark:text-emerald-400" />,
              onRun: () => {
                onExecuteAction('charity');
                onClose();
              },
            });
            if (result.charity.length >= 8) break;
          }
        }
      }
    }

    // 7. Family Reunion
    if (featuresVisibility.showReunionHub !== false) {
      if (
        reunionSettings &&
        matchesSection(
          reunionSettings.title,
          reunionSettings.subtitle,
          reunionSettings.dateStr,
          reunionSettings.location,
          reunionSettings.venueAddress,
          reunionSettings.announcementText,
          'همایش گردهمایی'
        )
      ) {
        result.reunion.push({
          key: 'reunion_event',
          group: 'reunion',
          title: reunionSettings.title || tr('گردهمایی خاندان', 'الملتقى العائلي', 'Family Reunion'),
          subtitle: [reunionSettings.dateStr, reunionSettings.location].filter(Boolean).join(' · '),
          keywords: reunionSettings.title,
          icon: <CalendarHeart className="w-[18px] h-[18px] text-[#9A6B2F] dark:text-amber-400" />,
          onRun: () => {
            onExecuteAction('reunion');
            onClose();
          },
        });
      }

      for (const att of reunionAttendees) {
        if (!att || !att.name) continue;
        if (!isAuthenticated && att.status !== 'approved') continue;
        if (matchesSection(att.name, att.clanOrBranch, att.message, 'همایش گردهمایی')) {
          result.reunion.push({
            key: `reunion_att_${att.id}`,
            group: 'reunion',
            title: att.name,
            subtitle: [
              tr('شرکت‌کننده گردهمایی', 'مشارك في الملتقى', 'Reunion Attendee'),
              att.clanOrBranch,
              att.message ? truncateText(att.message, 40) : '',
            ]
              .filter(Boolean)
              .join(' · '),
            keywords: att.name,
            icon: <CalendarHeart className="w-[18px] h-[18px] text-[#9A6B2F] dark:text-amber-400" />,
            onRun: () => {
              onExecuteAction('reunion');
              onClose();
            },
          });
          if (result.reunion.length >= 6) break;
        }
      }
    }

    // 8. Quran Gathering
    if (featuresVisibility.showQuranGathering !== false) {
      if (
        quranSession &&
        matchesSection(
          quranSession.title,
          quranSession.hostName,
          quranSession.location,
          quranSession.dateStr,
          quranSession.surahName,
          quranSession.reciters,
          quranSession.hostReportNotes,
          quranSession.refreshmentsNote,
          'قرآن محفل تلاوت ختم'
        )
      ) {
        result.quran.push({
          key: `quran_active_${quranSession.id}`,
          group: 'quran',
          title: quranSession.title || tr('محفل انس با قرآن', 'محفل القرآن', 'Quran Gathering'),
          subtitle: [
            quranSession.hostName ? `${tr('میزبان:', 'المضيف:', 'Host:')} ${quranSession.hostName}` : '',
            quranSession.location,
            quranSession.dateStr,
          ]
            .filter(Boolean)
            .join(' · '),
          keywords: quranSession.title,
          icon: <BookOpen className="w-[18px] h-[18px] text-[#1B4332] dark:text-emerald-400" />,
          onRun: () => {
            onExecuteAction('quran');
            onClose();
          },
        });
      }

      for (const rep of quranReportsArchive) {
        if (!rep) continue;
        if (
          matchesSection(
            rep.hostName,
            rep.location,
            rep.dateStr,
            rep.oldestParticipant,
            rep.youngestParticipant,
            rep.summary,
            rep.sessionNumber ? `جلسه ${rep.sessionNumber}` : '',
            'قرآن محفل گزارش'
          )
        ) {
          result.quran.push({
            key: `quran_rep_${rep.id}`,
            group: 'quran',
            title: rep.sessionNumber
              ? `${tr('گزارش جلسه', 'تقرير الجلسة', 'Session Report')} ${fmtDigits(rep.sessionNumber)}`
              : tr('گزارش محفل قرآن', 'تقرير محفل القرآن', 'Quran Session Report'),
            subtitle: [
              rep.dateStr,
              rep.hostName ? `${tr('میزبان:', 'المضيف:', 'Host:')} ${rep.hostName}` : '',
              rep.summary ? truncateText(rep.summary, 45) : '',
            ]
              .filter(Boolean)
              .join(' · '),
            keywords: rep.hostName,
            icon: <BookOpen className="w-[18px] h-[18px] text-[#1B4332] dark:text-emerald-400" />,
            onRun: () => {
              onExecuteAction('quran');
              onClose();
            },
          });
          if (result.quran.length >= 6) break;
        }
      }
    }

    // 9. Background Sections & Tools (matched ONLY when user searches)
    result.actions = backgroundActions.filter((item) =>
      matchesSection(item.title, item.subtitle, item.keywords)
    );

    return result;
  }, [
    deferredQuery,
    deferredLastName,
    deferredFatherName,
    deferredGrandfatherName,
    deferredNotesQuery,
    backgroundActions,
    members,
    communityAds,
    charitySettings,
    charityMembers,
    reunionSettings,
    reunionAttendees,
    quranSession,
    quranReportsArchive,
    featuresVisibility,
    isAuthenticated,
    isGenderUnlocked,
    language,
    fmtDigits,
    tr,
    onSelectMember,
    onOpenAd,
    onOpenCemeteryMember,
    onExecuteAction,
    onClose,
  ]);

  const groupOrder = useMemo<Array<{ id: CommandGroup; label: string; shortLabel: string }>>(
    () => [
      {
        id: 'members',
        label: tr('اعضای شجره‌نامه', 'أعضاء شجرة العائلة', 'Family Members'),
        shortLabel: tr('اعضا', 'الأعضاء', 'Members'),
      },
      {
        id: 'ads',
        label: tr('تبلیغات شما', 'إعلاناتكم', 'Community Ads'),
        shortLabel: tr('تبلیغات', 'الإعلانات', 'Ads'),
      },
      {
        id: 'documents',
        label: tr('آرشیو اسناد و مدارک', 'أرشيف الوثائق', 'Documents Archive'),
        shortLabel: tr('اسناد', 'الوثائق', 'Docs'),
      },
      {
        id: 'cemetery',
        label: tr('آرامستان تاریخی کاریان', 'مقبرة كاريان', 'Karian Cemetery'),
        shortLabel: tr('آرامستان', 'المقبرة', 'Cemetery'),
      },
      {
        id: 'memories',
        label: tr('خاطرات صوتی و ویدیویی', 'الذكريات الصوتية والمرئية', 'Voice & Video Memories'),
        shortLabel: tr('خاطرات', 'الذكريات', 'Memories'),
      },
      {
        id: 'charity',
        label: tr('صندوق خیریه و قرض‌الحسنه', 'صندوق الخيرية', 'Charity Fund'),
        shortLabel: tr('خیریه', 'الخيرية', 'Charity'),
      },
      {
        id: 'reunion',
        label: tr('همایش و گردهمایی', 'الملتقى العائلي', 'Family Reunion'),
        shortLabel: tr('همایش', 'الملتقى', 'Reunion'),
      },
      {
        id: 'quran',
        label: tr('محفل انس با قرآن', 'محفل القرآن', 'Quran Gathering'),
        shortLabel: tr('قرآن', 'القرآن', 'Quran'),
      },
      {
        id: 'actions',
        label: tr('بخش‌ها و ابزارها', 'الأقسام والأدوات', 'Sections & Tools'),
        shortLabel: tr('بخش‌ها', 'الأقسام', 'Sections'),
      },
    ],
    [tr]
  );

  const nonEmptyGroups = useMemo(
    () => groupOrder.filter((g) => groupedResults[g.id].length > 0),
    [groupOrder, groupedResults]
  );

  // Reset active category filter if it becomes empty for the current query
  useEffect(() => {
    if (selectedGroup !== 'all' && groupedResults[selectedGroup].length === 0) {
      setSelectedGroup('all');
    }
  }, [selectedGroup, groupedResults]);

  const visibleGroups = useMemo(
    () =>
      selectedGroup === 'all'
        ? nonEmptyGroups
        : nonEmptyGroups.filter((g) => g.id === selectedGroup),
    [nonEmptyGroups, selectedGroup]
  );

  const orderedItems = useMemo<CommandItem[]>(() => {
    return visibleGroups.flatMap((g) => groupedResults[g.id]);
  }, [visibleGroups, groupedResults]);

  const totalMatchesCount = useMemo(
    () => nonEmptyGroups.reduce((sum, g) => sum + groupedResults[g.id].length, 0),
    [nonEmptyGroups, groupedResults]
  );

  useEffect(() => {
    keyboardNavRef.current = false;
    setActiveIndex(0);
  }, [deferredQuery, deferredLastName, deferredFatherName, deferredGrandfatherName, deferredNotesQuery, selectedGroup]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown' && orderedItems.length > 0) {
        e.preventDefault();
        keyboardNavRef.current = true;
        setActiveIndex((prev) => (prev + 1) % orderedItems.length);
      } else if (e.key === 'ArrowUp' && orderedItems.length > 0) {
        e.preventDefault();
        keyboardNavRef.current = true;
        setActiveIndex((prev) => (prev - 1 + orderedItems.length) % orderedItems.length);
      } else if (e.key === 'Enter' && orderedItems[activeIndex]) {
        e.preventDefault();
        if (query.trim()) recordRecentSearch(query);
        orderedItems[activeIndex].onRun();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, orderedItems, activeIndex, onClose, query, recordRecentSearch]);

  useEffect(() => {
    if (!keyboardNavRef.current) return;
    const el = listRef.current?.querySelector<HTMLElement>(`[data-cmd-idx="${activeIndex}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  if (!isOpen) return null;

  let runningIndex = 0;
  const DisclosureIcon = isRtl ? ChevronLeft : ChevronRight;
  const highlightTerm = deferredQuery.trim() || deferredLastName.trim() || deferredFatherName.trim();

  const handleRunItem = (item: CommandItem) => {
    if (query.trim()) recordRecentSearch(query);
    item.onRun();
  };

  const triggerVoiceFromTip = () => {
    const micBtn = document.getElementById('voice-search-mic-btn');
    if (micBtn) {
      micBtn.click();
    } else {
      inputRef.current?.focus();
    }
  };

  return (
    <div
      className="fixed inset-0 z-[10050] bg-[#171412]/55 dark:bg-black/70 backdrop-blur-[8px] flex items-start justify-center pt-[4vh] sm:pt-[8vh] px-3 sm:px-6 animate-in fade-in duration-150"
      onClick={onClose}
      id="command-palette-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={tr('جستجو', 'البحث', 'Search')}
    >
      <div
        dir={dir}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-[#FDFBF7] dark:bg-[#141923] rounded-3xl shadow-[0_24px_70px_-15px_rgba(27,67,50,0.28)] dark:shadow-[0_28px_80px_-15px_rgba(0,0,0,0.75)] border border-[#DED4C8]/90 dark:border-slate-700/70 overflow-hidden flex flex-col max-h-[88dvh] animate-in zoom-in-95 duration-200"
        id="command-palette-dialog"
      >
        {/* Top illuminated heritage accent bar */}
        <div
          className="h-[3px] w-full shrink-0 bg-gradient-to-l from-[#1B4332] via-[#C4964E] to-[#1B4332]"
          aria-hidden="true"
        />

        {/* Warm Heritage Search Header */}
        <div className="relative shrink-0 bg-gradient-to-b from-[#F8F3E8] via-[#FCF9F3] to-[#FDFBF7] dark:from-[#1A242D] dark:via-[#161D27] dark:to-[#141923]">
          <div
            className="pointer-events-none absolute inset-0 opacity-45 dark:opacity-20 [mask-image:linear-gradient(to_bottom,black_20%,transparent_100%)]"
            style={HEADER_PATTERN_STYLE}
            aria-hidden="true"
          />

          <div className="relative px-4 sm:px-5 pt-4 pb-3.5 space-y-3">
            {/* Editorial Header Line */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="text-[15px] sm:text-base font-extrabold text-[#1B4332] dark:text-[#F5EFE4] tracking-tight truncate">
                  {tr('جستجوی هوشمند خاندان', 'البحث الذكي في العائلة', 'Family Search')}
                </h2>
                {visibleMemberCount > 0 && (
                  <>
                    <span aria-hidden="true" className="text-[#C4B7A6] dark:text-slate-600 text-xs">
                      ·
                    </span>
                    <span className="text-[12px] font-medium text-[#7A6B57] dark:text-slate-400 tabular-nums whitespace-nowrap shrink-0">
                      {fmtDigits(visibleMemberCount)} {tr('عضو', 'عضو', 'members')}
                    </span>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={onClose}
                className="min-w-[38px] min-h-[38px] rounded-xl flex items-center justify-center text-[#7A6B57] dark:text-slate-400 hover:text-[#1B4332] dark:hover:text-white hover:bg-[#1B4332]/8 dark:hover:bg-slate-800/80 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B4332]/40"
                aria-label={tr('بستن', 'إغلاق', 'Close')}
              >
                <X className="w-[18px] h-[18px]" />
              </button>
            </div>

            {/* Tactile Framed Search Input Well */}
            <div
              className={`flex items-center gap-2 p-1.5 rounded-2xl bg-white dark:bg-[#0F141C] border transition-all duration-150 shadow-[0_4px_18px_-6px_rgba(74,55,40,0.12)] dark:shadow-[0_4px_18px_-6px_rgba(0,0,0,0.5)] ${
                hasAnySearchText
                  ? 'border-[#1B4332]/45 dark:border-emerald-500/45 ring-2 ring-[#1B4332]/10 dark:ring-emerald-500/15'
                  : 'border-[#DED4C8] dark:border-slate-700/80 focus-within:border-[#1B4332]/55 dark:focus-within:border-amber-400/50 focus-within:ring-2 focus-within:ring-[#1B4332]/12 dark:focus-within:ring-amber-400/15'
              }`}
            >
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#1B4332] to-[#2B6249] text-amber-100 flex items-center justify-center shrink-0 shadow-xs">
                <Search className="w-[18px] h-[18px]" />
              </div>

              <input
                ref={inputRef}
                type="text"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                enterKeyHint="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={tr(
                  'نام، فامیلی، یادداشت یا عنوان بخش...',
                  'الاسم أو العائلة أو الملاحظة أو القسم...',
                  'Name, surname, note, or section...'
                )}
                className="flex-1 bg-transparent text-[15px] sm:text-base text-[#241E19] dark:text-slate-100 placeholder:text-[#9C8E7E] dark:placeholder:text-slate-500 focus:outline-none min-w-0 font-medium px-1"
                id="command-palette-input"
              />

              <VoiceSearchButton
                size="sm"
                onSearchResult={(spokenText) => setQuery(spokenText)}
                className="min-w-[40px] min-h-[40px] rounded-xl text-[#1B4332] dark:text-emerald-300 hover:bg-[#1B4332]/10 dark:hover:bg-emerald-500/15"
              />

              <button
                type="button"
                onClick={() => setShowFilters((prev) => !prev)}
                className={`min-w-[40px] min-h-[40px] px-2.5 rounded-xl flex items-center justify-center gap-1.5 text-xs font-bold transition-all cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B4332]/40 ${
                  showFilters || activeFilterCount > 0
                    ? 'bg-[#1B4332] text-white shadow-xs'
                    : 'text-[#6B5D4D] dark:text-slate-400 hover:bg-[#F3ECE0] dark:hover:bg-slate-800 hover:text-[#1B4332] dark:hover:text-slate-100'
                }`}
                title={tr('فیلترهای پیشرفته', 'عوامل التصفية', 'Filters')}
                aria-label={tr('فیلترهای پیشرفته', 'عوامل التصفية', 'Filters')}
                aria-expanded={showFilters}
              >
                <SlidersHorizontal className="w-4 h-4 shrink-0" />
                {activeFilterCount > 0 && (
                  <span className="tabular-nums text-[11px]">{fmtDigits(activeFilterCount)}</span>
                )}
              </button>

              {hasAnySearchText && (
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[#7A6B57] dark:text-slate-400 hover:text-[#8F2D2D] dark:hover:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-500/15 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B4332]/40"
                  title={tr('پاک کردن', 'مسح', 'Clear')}
                  aria-label={tr('پاک کردن', 'مسح', 'Clear')}
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Collapsible Advanced Filters with clear labels */}
          {showFilters && (
            <div className="relative px-4 sm:px-5 py-3.5 border-t border-[#E8E0D4] dark:border-slate-800/80 bg-[#F5EFE4]/70 dark:bg-[#0F141C]/60 animate-in fade-in slide-in-from-top-1 duration-150">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <label className="space-y-1 min-w-0">
                  <span className="block text-[11px] font-semibold text-[#6B5D4D] dark:text-slate-400">
                    {tr('نام خانوادگی', 'اسم العائلة', 'Last name')}
                  </span>
                  <input
                    type="text"
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck={false}
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder={tr('مثلاً صدیقی', 'مثال...', 'e.g. Sediqi')}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-white dark:bg-[#141A24] border border-[#DDD2C4] dark:border-slate-700/80 text-xs sm:text-[13px] text-[#241E19] dark:text-slate-100 placeholder:text-[#A99B8A] focus:outline-none focus:border-[#1B4332] dark:focus:border-amber-400 focus:ring-2 focus:ring-[#1B4332]/15"
                    id="cmd-adv-lastname"
                  />
                </label>
                <label className="space-y-1 min-w-0">
                  <span className="block text-[11px] font-semibold text-[#6B5D4D] dark:text-slate-400">
                    {tr('نام پدر', 'اسم الأب', 'Father name')}
                  </span>
                  <input
                    type="text"
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck={false}
                    value={fatherName}
                    onChange={(e) => setFatherName(e.target.value)}
                    placeholder={tr('نام پدر', 'اسم الأب', 'Father')}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-white dark:bg-[#141A24] border border-[#DDD2C4] dark:border-slate-700/80 text-xs sm:text-[13px] text-[#241E19] dark:text-slate-100 placeholder:text-[#A99B8A] focus:outline-none focus:border-[#1B4332] dark:focus:border-amber-400 focus:ring-2 focus:ring-[#1B4332]/15"
                    id="cmd-adv-father"
                  />
                </label>
                <label className="space-y-1 min-w-0">
                  <span className="block text-[11px] font-semibold text-[#6B5D4D] dark:text-slate-400">
                    {tr('نام جد', 'اسم الجد', 'Grandfather')}
                  </span>
                  <input
                    type="text"
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck={false}
                    value={grandfatherName}
                    onChange={(e) => setGrandfatherName(e.target.value)}
                    placeholder={tr('نام جد', 'اسم الجد', 'Grandfather')}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-white dark:bg-[#141A24] border border-[#DDD2C4] dark:border-slate-700/80 text-xs sm:text-[13px] text-[#241E19] dark:text-slate-100 placeholder:text-[#A99B8A] focus:outline-none focus:border-[#1B4332] dark:focus:border-amber-400 focus:ring-2 focus:ring-[#1B4332]/15"
                    id="cmd-adv-grandfather"
                  />
                </label>
                <label className="space-y-1 min-w-0">
                  <span className="block text-[11px] font-semibold text-[#6B5D4D] dark:text-slate-400">
                    {tr('متن / موضوع', 'نص / موضوع', 'Text / topic')}
                  </span>
                  <input
                    type="text"
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck={false}
                    value={notesQuery}
                    onChange={(e) => setNotesQuery(e.target.value)}
                    placeholder={tr('یادداشت یا شغل', 'ملاحظة أو مهنة', 'Note or role')}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-white dark:bg-[#141A24] border border-[#DDD2C4] dark:border-slate-700/80 text-xs sm:text-[13px] text-[#241E19] dark:text-slate-100 placeholder:text-[#A99B8A] focus:outline-none focus:border-[#1B4332] dark:focus:border-amber-400 focus:ring-2 focus:ring-[#1B4332]/15"
                    id="cmd-adv-notes"
                  />
                </label>
              </div>
              {activeFilterCount > 0 && (
                <div className="mt-2.5 flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setLastName('');
                      setFatherName('');
                      setGrandfatherName('');
                      setNotesQuery('');
                    }}
                    className="text-[11.5px] font-semibold text-[#9A6B2F] dark:text-amber-300 hover:underline cursor-pointer"
                  >
                    {tr('پاک کردن فیلترها', 'مسح عوامل التصفية', 'Reset filters')}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Category filter segmented tabs (shown ONLY when search matches 2+ categories) */}
          {deferredSearchActive && nonEmptyGroups.length > 1 && (
            <div className="relative px-4 sm:px-5 py-2.5 border-t border-[#E8E0D4]/90 dark:border-slate-800/80 overflow-x-auto no-scrollbar">
              <div className="inline-flex items-center gap-1 p-1 bg-[#F1EADE] dark:bg-slate-800/80 rounded-xl min-w-max">
                <button
                  type="button"
                  onClick={() => setSelectedGroup('all')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                    selectedGroup === 'all'
                      ? 'bg-[#1B4332] text-white shadow-xs'
                      : 'text-[#5C5042] dark:text-slate-300 hover:text-[#1B4332] dark:hover:text-white'
                  }`}
                >
                  {tr('همه', 'الكل', 'All')}{' '}
                  <span className="tabular-nums opacity-80">{fmtDigits(totalMatchesCount)}</span>
                </button>
                {nonEmptyGroups.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setSelectedGroup(g.id)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                      selectedGroup === g.id
                        ? 'bg-[#1B4332] text-white shadow-xs'
                        : 'text-[#5C5042] dark:text-slate-300 hover:text-[#1B4332] dark:hover:text-white'
                    }`}
                  >
                    {g.shortLabel}{' '}
                    <span className="tabular-nums opacity-80">
                      {fmtDigits(groupedResults[g.id].length)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Body: warm welcoming idle view (keeps background sections hidden until search!) */}
        {!deferredSearchActive ? (
          <div className="px-4 sm:px-5 pb-5 pt-2 space-y-4 overflow-y-auto">
            {recentSearches.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-[#ECE4D8] dark:border-slate-800/80">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11.5px] font-bold text-[#7A6B57] dark:text-slate-400">
                    {tr('جستجوهای اخیر', 'عمليات البحث الأخيرة', 'Recent searches')}
                  </span>
                  <button
                    type="button"
                    onClick={clearRecentSearches}
                    className="text-[11px] font-semibold text-[#9A6B2F] dark:text-amber-300/90 hover:underline cursor-pointer"
                  >
                    {tr('پاک کردن تاریخچه', 'مسح السجل', 'Clear')}
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {recentSearches.map((term) => (
                    <div
                      key={term}
                      className="inline-flex items-center rounded-xl bg-[#F4EDE1] dark:bg-slate-800/75 hover:bg-[#ECE1CE] dark:hover:bg-slate-700/80 transition-colors overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setQuery(term);
                          inputRef.current?.focus();
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#2E251E] dark:text-slate-200 cursor-pointer"
                      >
                        <Clock className="w-3.5 h-3.5 text-[#9A6B2F] dark:text-amber-400 shrink-0" />
                        <span className="max-w-[160px] truncate">{term}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => removeRecentSearch(term)}
                        className="px-2 py-2 text-[#8C7D6B] hover:text-[#8F2D2D] dark:hover:text-rose-300 transition-colors cursor-pointer"
                        aria-label={tr('حذف', 'حذف', 'Remove')}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Interactive search capability cards — welcoming & warm without leaking hidden sections */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-[#ECE4D8] dark:border-slate-800/80">
              <button
                type="button"
                onClick={() => inputRef.current?.focus()}
                className={`group flex items-start gap-3 p-3.5 rounded-2xl bg-[#F4EFE6]/85 dark:bg-slate-800/50 hover:bg-[#EDE5D7] dark:hover:bg-slate-800 transition-colors cursor-pointer ${
                  isRtl ? 'text-right' : 'text-left'
                }`}
              >
                <span className="w-9 h-9 rounded-xl bg-[#1B4332]/12 dark:bg-emerald-500/15 text-[#1B4332] dark:text-emerald-300 flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105">
                  <Globe className="w-[18px] h-[18px]" />
                </span>
                <div className="min-w-0 space-y-0.5">
                  <div className="text-[13px] font-bold text-[#241E19] dark:text-slate-100">
                    {tr('جستجوی چندزبانه', 'بحث متعدد اللغات', 'Multilingual')}
                  </div>
                  <div className="text-[11.5px] leading-relaxed text-[#7A6B57] dark:text-slate-400">
                    {tr('فارسی، انگلیسی یا عربی', 'الفارسية أو الإنجليزية أو العربية', 'Persian, Arabic, or English')}
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={triggerVoiceFromTip}
                className={`group flex items-start gap-3 p-3.5 rounded-2xl bg-[#F4EFE6]/85 dark:bg-slate-800/50 hover:bg-[#EDE5D7] dark:hover:bg-slate-800 transition-colors cursor-pointer ${
                  isRtl ? 'text-right' : 'text-left'
                }`}
              >
                <span className="w-9 h-9 rounded-xl bg-[#B6874C]/18 dark:bg-amber-500/15 text-[#8A5A1E] dark:text-amber-300 flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105">
                  <Mic className="w-[18px] h-[18px]" />
                </span>
                <div className="min-w-0 space-y-0.5">
                  <div className="text-[13px] font-bold text-[#241E19] dark:text-slate-100">
                    {tr('جستجوی صوتی', 'البحث الصوتي', 'Voice search')}
                  </div>
                  <div className="text-[11.5px] leading-relaxed text-[#7A6B57] dark:text-slate-400">
                    {tr('نام موردنظر را با صدا بگویید', 'انطق الاسم للبحث فوراً', 'Speak a name to search')}
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setShowFilters(true)}
                className={`group flex items-start gap-3 p-3.5 rounded-2xl bg-[#F4EFE6]/85 dark:bg-slate-800/50 hover:bg-[#EDE5D7] dark:hover:bg-slate-800 transition-colors cursor-pointer ${
                  isRtl ? 'text-right' : 'text-left'
                }`}
              >
                <span className="w-9 h-9 rounded-xl bg-[#264653]/12 dark:bg-teal-500/15 text-[#264653] dark:text-teal-300 flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105">
                  <SlidersHorizontal className="w-[18px] h-[18px]" />
                </span>
                <div className="min-w-0 space-y-0.5">
                  <div className="text-[13px] font-bold text-[#241E19] dark:text-slate-100">
                    {tr('نسب و یادداشت', 'النسب والملاحظات', 'Lineage & notes')}
                  </div>
                  <div className="text-[11.5px] leading-relaxed text-[#7A6B57] dark:text-slate-400">
                    {tr('فیلتر پدر، جد و موضوعات', 'تصفية الأب والجد والموضوع', 'Filter father, notes & more')}
                  </div>
                </div>
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 pt-1 text-[11.5px] text-[#8C7D6B] dark:text-slate-400">
              <span>
                {tr(
                  'همه بخش‌ها، اسناد و اعضا در پس‌زمینه آماده جستجو هستند.',
                  'جميع الأقسام والوثائق والأعضاء جاهزون للبحث في الخلفية.',
                  'All sections, documents, and members are indexed in the background.'
                )}
              </span>
              <span className="hidden sm:inline shrink-0 font-mono text-[11px] px-2 py-0.5 rounded-md bg-[#EFE7D9] dark:bg-slate-800 text-[#6B5D4D] dark:text-slate-300">
                Ctrl+K
              </span>
            </div>
          </div>
        ) : (
          <div
            ref={listRef}
            className="flex-1 min-h-0 overflow-y-auto border-t border-[#E8E0D4] dark:border-slate-800/80 py-2.5 bg-white/60 dark:bg-transparent"
            id="command-palette-results"
          >
            {orderedItems.length === 0 ? (
              <div className="px-6 py-12 text-center space-y-4">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-[#F4ECE0] to-[#E9DEC9] dark:from-slate-800 dark:to-slate-700 flex items-center justify-center text-[#9A6B2F] dark:text-amber-300 shadow-xs">
                  <Search className="w-6 h-6" />
                </div>
                <div className="space-y-1.5">
                  <p className="text-[15px] font-bold text-[#241E19] dark:text-slate-100">
                    {tr('نتیجه‌ای یافت نشد', 'لم يتم العثور على نتائج', 'No results found')}
                  </p>
                  <p className="text-xs text-[#7A6B57] dark:text-slate-400 max-w-sm mx-auto leading-relaxed">
                    {tr(
                      'عبارت دیگری امتحان کنید یا جستجوی دقیق‌تر را با فیلترهای پدر و نام خانوادگی انجام دهید.',
                      'جرّب عبارة أخرى أو استخدم عوامل التصفية لتضييق البحث.',
                      'Try a different phrase or narrow down using advanced filters.'
                    )}
                  </p>
                </div>
                <div className="flex items-center justify-center gap-2.5 flex-wrap">
                  <button
                    type="button"
                    onClick={handleClearAll}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#1B4332] hover:bg-[#143326] text-xs font-bold text-white transition-colors cursor-pointer shadow-xs"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{tr('پاک کردن جستجو', 'مسح البحث', 'Clear search')}</span>
                  </button>
                  {!showFilters && (
                    <button
                      type="button"
                      onClick={() => setShowFilters(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#F1EADE] dark:bg-slate-800 hover:bg-[#E7DCCB] dark:hover:bg-slate-700 text-xs font-bold text-[#3C2F23] dark:text-slate-200 transition-colors cursor-pointer"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      <span>{tr('فیلترهای پیشرفته', 'عوامل التصفية', 'Open filters')}</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {visibleGroups.map((group) => {
                  const items = groupedResults[group.id];
                  if (items.length === 0) return null;
                  const tone = GROUP_TONES[group.id];
                  return (
                    <section key={group.id} aria-label={group.label}>
                      <div className="px-4 sm:px-5 py-1.5 flex items-center gap-2 text-[12px] font-bold">
                        <span className={tone.headerText}>{group.label}</span>
                        <span aria-hidden="true" className="text-[#CFC3B2] dark:text-slate-700">
                          ·
                        </span>
                        <span className="tabular-nums text-[#8C7D6B] dark:text-slate-400 font-semibold">
                          {fmtDigits(items.length)}
                        </span>
                      </div>
                      <div className="px-2 sm:px-3 space-y-1">
                        {items.map((item) => {
                          const idx = runningIndex++;
                          const isActive = idx === activeIndex;
                          const isMember = item.group === 'members';
                          return (
                            <button
                              key={item.key}
                              type="button"
                              data-cmd-idx={idx}
                              onMouseEnter={() => setActiveIndex(idx)}
                              onClick={() => handleRunItem(item)}
                              className={`w-full min-h-[62px] flex items-center justify-between gap-3 px-3 py-2.5 rounded-2xl transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B4332]/40 ${
                                isRtl ? 'text-right' : 'text-left'
                              } ${
                                isActive
                                  ? 'bg-gradient-to-l from-[#1B4332]/[0.10] via-[#F5EFE3] to-[#FDFBF7] dark:from-emerald-500/18 dark:via-slate-800/80 dark:to-slate-800/40 ring-1 ring-[#1B4332]/18 dark:ring-emerald-400/25 shadow-xs text-[#171412] dark:text-white'
                                  : 'hover:bg-[#F5EFE4]/75 dark:hover:bg-slate-800/50 text-[#2C2621] dark:text-slate-100'
                              }`}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                {isMember ? (
                                  item.icon
                                ) : (
                                  <span
                                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${tone.badgeBg}`}
                                  >
                                    {item.icon}
                                  </span>
                                )}
                                <div className="min-w-0 space-y-0.5">
                                  <div className="text-[14.5px] font-bold truncate">
                                    <HighlightedText text={item.title} query={highlightTerm} />
                                  </div>
                                  {item.subtitle && (
                                    <div className="text-[12px] text-[#7A6B57] dark:text-slate-400 truncate">
                                      {item.subtitle}
                                    </div>
                                  )}
                                </div>
                              </div>
                              <span className="shrink-0 flex items-center">
                                {isActive ? (
                                  <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#1B4332] text-white shadow-xs">
                                    <CornerDownLeft className="w-4 h-4" />
                                  </span>
                                ) : (
                                  <DisclosureIcon className="w-4 h-4 text-[#A99B8A] dark:text-slate-500" />
                                )}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </section>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Quiet desktop keyboard hints when results are visible */}
        {deferredSearchActive && orderedItems.length > 0 && (
          <div className="hidden sm:flex items-center justify-between px-5 py-2.5 border-t border-[#E8E0D4] dark:border-slate-800/80 bg-[#F7F1E7]/70 dark:bg-[#0F141C]/50 text-[11.5px] text-[#7A6B57] dark:text-slate-400 shrink-0">
            <div className="flex items-center gap-2.5 tabular-nums">
              <span className="font-semibold text-[#1B4332] dark:text-emerald-300">
                {fmtDigits(orderedItems.length)} {tr('نتیجه', 'نتيجة', 'results')}
              </span>
              <span aria-hidden="true">·</span>
              <span>{tr('انتخاب: Enter', 'اختيار: Enter', 'Enter to open')}</span>
              <span aria-hidden="true">·</span>
              <span>{tr('بستن: Esc', 'إغلاق: Esc', 'Esc to close')}</span>
            </div>
            <span>{tr('جابجایی با ↑ ↓', 'تنقل ↑ ↓', '↑ ↓ to navigate')}</span>
          </div>
        )}
      </div>
    </div>
  );
}
