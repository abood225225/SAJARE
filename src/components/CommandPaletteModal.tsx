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
  User,
  CornerDownLeft,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  X,
  RotateCcw,
  Film,
  Music,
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
      <mark className="bg-[#1B4332]/12 dark:bg-emerald-400/20 text-[#1B4332] dark:text-emerald-200 rounded-[3px] px-0.5 font-semibold">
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
        icon: <User className="w-[18px] h-[18px] text-[#1B4332] dark:text-emerald-400" />,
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
        orderedItems[activeIndex].onRun();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, orderedItems, activeIndex, onClose]);

  useEffect(() => {
    if (!keyboardNavRef.current) return;
    const el = listRef.current?.querySelector<HTMLElement>(`[data-cmd-idx="${activeIndex}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  if (!isOpen) return null;

  let runningIndex = 0;
  const DisclosureIcon = isRtl ? ChevronLeft : ChevronRight;
  const highlightTerm = deferredQuery.trim() || deferredLastName.trim() || deferredFatherName.trim();

  return (
    <div
      className="fixed inset-0 z-[10050] bg-slate-950/50 dark:bg-black/65 backdrop-blur-[6px] flex items-start justify-center pt-[4vh] sm:pt-[9vh] px-3 sm:px-6 animate-in fade-in duration-150"
      onClick={onClose}
      id="command-palette-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={tr('جستجو', 'البحث', 'Search')}
    >
      <div
        dir={dir}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-stone-200/90 dark:border-slate-800 overflow-hidden flex flex-col max-h-[88dvh] animate-in zoom-in-95 duration-150"
        id="command-palette-dialog"
      >
        {/* Clean Search Header */}
        <div className="shrink-0">
          <div className="flex items-center gap-2 px-3 sm:px-4 h-[60px]">
            <div className="w-9 h-9 rounded-xl bg-[#1B4332]/8 dark:bg-emerald-500/12 flex items-center justify-center shrink-0">
              <Search className="w-[18px] h-[18px] text-[#1B4332] dark:text-emerald-400" />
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
              placeholder={tr('جستجو...', 'ابحث...', 'Search...')}
              className="flex-1 bg-transparent text-[15px] sm:text-base text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none min-w-0 font-medium"
              id="command-palette-input"
            />

            <VoiceSearchButton size="sm" onSearchResult={(spokenText) => setQuery(spokenText)} />

            <button
              type="button"
              onClick={() => setShowFilters((prev) => !prev)}
              className={`min-w-[40px] min-h-[40px] px-2.5 rounded-xl flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B4332]/40 ${
                showFilters || activeFilterCount > 0
                  ? 'bg-[#1B4332]/10 dark:bg-emerald-500/15 text-[#1B4332] dark:text-emerald-300'
                  : 'text-slate-500 dark:text-slate-400 hover:bg-stone-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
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
                className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-stone-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B4332]/40"
                title={tr('پاک کردن', 'مسح', 'Clear')}
                aria-label={tr('پاک کردن', 'مسح', 'Clear')}
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-stone-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B4332]/40"
              aria-label={tr('بستن', 'إغلاق', 'Close')}
            >
              <X className="w-[18px] h-[18px]" />
            </button>
          </div>

          {/* Collapsible Advanced Filters (hidden by default for an uncluttered search bar) */}
          {showFilters && (
            <div className="px-4 py-3 border-t border-stone-100 dark:border-slate-800/80 bg-stone-50/70 dark:bg-slate-950/40">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <input
                  type="text"
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  placeholder={tr('نام خانوادگی', 'اسم العائلة', 'Last name')}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700/80 text-xs sm:text-[13px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1B4332]/30"
                  id="cmd-adv-lastname"
                />
                <input
                  type="text"
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                  value={fatherName}
                  onChange={(e) => setFatherName(e.target.value)}
                  placeholder={tr('نام پدر', 'اسم الأب', 'Father name')}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700/80 text-xs sm:text-[13px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1B4332]/30"
                  id="cmd-adv-father"
                />
                <input
                  type="text"
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                  value={grandfatherName}
                  onChange={(e) => setGrandfatherName(e.target.value)}
                  placeholder={tr('نام جد', 'اسم الجد', 'Grandfather')}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700/80 text-xs sm:text-[13px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1B4332]/30"
                  id="cmd-adv-grandfather"
                />
                <input
                  type="text"
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                  value={notesQuery}
                  onChange={(e) => setNotesQuery(e.target.value)}
                  placeholder={tr('متن / موضوع', 'نص / موضوع', 'Text / topic')}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700/80 text-xs sm:text-[13px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1B4332]/30"
                  id="cmd-adv-notes"
                />
              </div>
            </div>
          )}

          {/* Category filter segmented tabs (shown ONLY when search matches 2+ categories) */}
          {deferredSearchActive && nonEmptyGroups.length > 1 && (
            <div className="px-4 py-2 border-t border-stone-100 dark:border-slate-800/80 overflow-x-auto no-scrollbar">
              <div className="inline-flex items-center gap-1 p-1 bg-stone-100/90 dark:bg-slate-800/80 rounded-xl min-w-max">
                <button
                  type="button"
                  onClick={() => setSelectedGroup('all')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    selectedGroup === 'all'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {tr('همه', 'الكل', 'All')}{' '}
                  <span className="tabular-nums opacity-70">{fmtDigits(totalMatchesCount)}</span>
                </button>
                {nonEmptyGroups.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setSelectedGroup(g.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      selectedGroup === g.id
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {g.shortLabel}{' '}
                    <span className="tabular-nums opacity-70">
                      {fmtDigits(groupedResults[g.id].length)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Body: ultra-clean calm state when idle; results ONLY when searching */}
        {!deferredSearchActive ? (
          <div className="px-4 py-3 border-t border-stone-100 dark:border-slate-800/80 flex items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
            <span className="truncate">
              {tr(
                'نام، فامیلی، یادداشت یا عنوان هر بخش را تایپ کنید.',
                'اكتب الاسم أو الملاحظة أو عنوان أي قسم للبحث.',
                'Type a name, note, or any section title to search.'
              )}
            </span>
            <span className="hidden sm:inline shrink-0 text-[11px] text-slate-400 dark:text-slate-500">
              Ctrl+K
            </span>
          </div>
        ) : (
          <div
            ref={listRef}
            className="flex-1 min-h-0 overflow-y-auto border-t border-stone-100 dark:border-slate-800/80 py-2"
            id="command-palette-results"
          >
            {orderedItems.length === 0 ? (
              <div className="px-6 py-12 text-center space-y-3">
                <div className="w-11 h-11 mx-auto rounded-2xl bg-stone-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 dark:text-slate-500">
                  <Search className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {tr('نتیجه‌ای یافت نشد', 'لم يتم العثور على نتائج', 'No results found')}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                    {tr(
                      'عبارت دیگری امتحان کنید یا فیلترها را پاک کنید.',
                      'جرّب عبارة أخرى أو امسح عوامل التصفية.',
                      'Try another term or clear active filters.'
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-stone-100 dark:bg-slate-800 hover:bg-stone-200/80 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{tr('پاک کردن جستجو', 'مسح البحث', 'Clear search')}</span>
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {visibleGroups.map((group) => {
                  const items = groupedResults[group.id];
                  if (items.length === 0) return null;
                  return (
                    <section key={group.id} aria-label={group.label}>
                      <div className="px-4 py-1.5 flex items-center gap-2 text-[11.5px] font-semibold text-slate-500 dark:text-slate-400">
                        <span>{group.label}</span>
                        <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                          ·
                        </span>
                        <span className="tabular-nums">{fmtDigits(items.length)}</span>
                      </div>
                      <div className="divide-y divide-stone-100 dark:divide-slate-800/70">
                        {items.map((item) => {
                          const idx = runningIndex++;
                          const isActive = idx === activeIndex;
                          return (
                            <button
                              key={item.key}
                              type="button"
                              data-cmd-idx={idx}
                              onMouseEnter={() => setActiveIndex(idx)}
                              onClick={item.onRun}
                              className={`w-full min-h-[58px] flex items-center justify-between gap-3 px-4 py-2.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1B4332]/40 ${
                                isRtl ? 'text-right' : 'text-left'
                              } ${
                                isActive
                                  ? 'bg-[#1B4332]/[0.07] dark:bg-emerald-500/12 text-slate-900 dark:text-white'
                                  : 'hover:bg-stone-50 dark:hover:bg-slate-800/50 text-slate-800 dark:text-slate-100'
                              }`}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <span className="w-9 h-9 rounded-xl bg-stone-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                                  {item.icon}
                                </span>
                                <div className="min-w-0 space-y-0.5">
                                  <div className="text-[14px] font-semibold truncate">
                                    <HighlightedText text={item.title} query={highlightTerm} />
                                  </div>
                                  {item.subtitle && (
                                    <div className="text-[12px] text-slate-500 dark:text-slate-400 truncate">
                                      {item.subtitle}
                                    </div>
                                  )}
                                </div>
                              </div>
                              <span className="shrink-0 text-slate-400 dark:text-slate-500">
                                {isActive ? (
                                  <CornerDownLeft className="w-4 h-4 text-[#1B4332] dark:text-emerald-400" />
                                ) : (
                                  <DisclosureIcon className="w-4 h-4" />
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
          <div className="hidden sm:flex items-center justify-between px-4 py-2 border-t border-stone-100 dark:border-slate-800/80 text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
            <div className="flex items-center gap-2.5 tabular-nums">
              <span>{tr('تعداد نتایج:', 'النتائج:', 'Results:')} {fmtDigits(orderedItems.length)}</span>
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
