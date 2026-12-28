/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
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
}

function truncateText(value: string, maxLen = 90): string {
  const clean = value.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen).trim()}…`;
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
  const fmtDigits = (v: string | number) => formatLocalizedDigits(v, language);

  const [query, setQuery] = useState('');
  const [lastName, setLastName] = useState('');
  const [fatherName, setFatherName] = useState('');
  const [grandfatherName, setGrandfatherName] = useState('');
  const [notesQuery, setNotesQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  // Live cross-section data (subscribed only while modal is open)
  const [communityAds, setCommunityAds] = useState<CommunityAd[]>([]);
  const [charitySettings, setCharitySettings] = useState<CharityFundSettings | null>(null);
  const [charityMembers, setCharityMembers] = useState<CharityFundMember[]>([]);
  const [reunionSettings, setReunionSettings] = useState<ReunionSettings | null>(null);
  const [reunionAttendees, setReunionAttendees] = useState<ReunionAttendee[]>([]);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setLastName('');
      setFatherName('');
      setGrandfatherName('');
      setNotesQuery('');
      setActiveIndex(0);
      const timer = window.setTimeout(() => inputRef.current?.focus(), 40);
      return () => window.clearTimeout(timer);
    }
  }, [isOpen]);

  // Subscribe to other sections' data while the search palette is open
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
        } catch {}
      }
    };
  }, [
    isOpen,
    isAuthenticated,
    featuresVisibility.showCommunityAds,
    featuresVisibility.showCharityFund,
    featuresVisibility.showReunionHub,
  ]);

  const hasAdvancedFilter = Boolean(
    lastName.trim() || fatherName.trim() || grandfatherName.trim() || notesQuery.trim()
  );
  const hasAnySearchText = Boolean(query.trim() || hasAdvancedFilter);

  const handleClearAll = () => {
    setQuery('');
    setLastName('');
    setFatherName('');
    setGrandfatherName('');
    setNotesQuery('');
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
            transliterateFaToEn(m.firstName),
            toArabicScriptName(m.firstName),
            m.officialName,
            transliterateFaToEn(m.officialName),
            toArabicScriptName(m.officialName),
            m.nickname,
            transliterateFaToEn(m.nickname),
            toArabicScriptName(m.nickname),
          ]
        : [
            m.lastName,
            m.lastNameEn,
            m.lastNameAr,
            transliterateFaToEn(m.lastName),
            toArabicScriptName(m.lastName),
          ];
    return candidates.some((c) => Boolean(c && normalizeSearchText(c).includes(nq)));
  };

  const actions = useMemo<CommandItem[]>(() => {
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
      'tree lineage شجره درختواره نسب',
      <Trees className="w-4 h-4 text-[#1B4332] dark:text-emerald-400" />
    );
    push(
      featuresVisibility.showCommunityAds !== false,
      'ads',
      tr('تبلیغات شما', 'إعلاناتكم', 'Your Ads'),
      tr('آگهی‌های تصویری، صوتی و ویدیویی اعضا و دیگران', 'إعلانات الأعضاء والمجتمع', 'Member & community photo, audio and video ads'),
      'ads تبلیغات آگهی کسب و کار مغازه فروشگاه تبلیغ',
      <Megaphone className="w-4 h-4 text-[#9A6B2F] dark:text-amber-400" />
    );
    push(
      featuresVisibility.showCharityFund !== false,
      'charity',
      tr('صندوق خیریه و قرض‌الحسنه', 'صندوق الخيرية والقرض الحسن', 'Charity Fund'),
      tr('واریزی‌ها، تسهیلات و گزارش‌های مالی صندوق', 'المساهمات والقروض والتقارير المالية', 'Donations, loans & financial reports'),
      'charity fund خیریه قرض الحسنه صندوق کمک وام پویش',
      <HandCoins className="w-4 h-4 text-[#1B4332] dark:text-emerald-400" />
    );
    push(
      featuresVisibility.showReportsTab !== false,
      'reports',
      tr('گزارش‌ها، آمار و گاه‌شمار', 'التقارير والإحصاءات', 'Reports & Statistics'),
      tr('نمودارهای جمعیت، طومار کهن و خط زمانی', 'الرسوم البيانية والطومار والخط الزمني', 'Charts, lineage scroll & timeline'),
      'reports stats timeline گزارش آمار گاه شمار نمودار طومار',
      <BarChart2 className="w-4 h-4 text-stone-600 dark:text-slate-300" />
    );
    push(
      featuresVisibility.showReportsTab !== false && featuresVisibility.showDocumentsTab !== false,
      'documents',
      tr('آرشیو اسناد و مدارک', 'أرشيف الوثائق', 'Documents Archive'),
      tr('اسناد تاریخی، شناسنامه‌ها و تصاویر آرشیوی', 'الوثائق التاريخية والصور', 'Historical documents & certificates'),
      'documents archive اسناد مدارک آرشیو شناسنامه وقف نامه',
      <FileText className="w-4 h-4 text-[#1B4332] dark:text-emerald-400" />
    );
    push(
      featuresVisibility.showKarianCemetery !== false,
      'cemetery',
      tr('آرامستان تاریخی کاریان', 'مقبرة كاريان التاريخية', 'Karian Cemetery'),
      tr('نقشه مزار بزرگان و موقعیت قبور', 'خريطة القبور ومواقعها', 'Historical grave map & epitaphs'),
      'cemetery grave آرامستان مزار قبر کاریان سنگ نبشته',
      <Compass className="w-4 h-4 text-[#1B4332] dark:text-emerald-400" />
    );
    push(
      featuresVisibility.showShafiiInheritance !== false,
      'inheritance',
      tr('محاسبه ارث شرعی (شافعی)', 'الميراث الشرعي (شافعي)', 'Inheritance Calculator (Shafi’i)'),
      tr('تقسیم سهم‌الارث وراث طبق فقه شافعی', 'حساب حصص الورثة وفق الفقه الشافعي', 'Islamic inheritance shares'),
      'inheritance ارث شافعی میراث سهم وراث',
      <Scale className="w-4 h-4 text-[#1B4332] dark:text-emerald-400" />
    );
    push(
      featuresVisibility.showReunionHub !== false,
      'reunion',
      tr('همایش و گردهمایی خاندان', 'الملتقى العائلي', 'Family Reunion'),
      tr('ثبت‌نام و برنامه‌ریزی دیدارهای خانوادگی', 'التسجيل وبرنامج الملتقى', 'Event registration & roster'),
      'reunion event همایش گردهمایی ثبت نام دورهمی',
      <CalendarHeart className="w-4 h-4 text-[#9A6B2F] dark:text-amber-400" />
    );
    push(
      featuresVisibility.showQuranGathering !== false,
      'quran',
      tr('محفل انس با قرآن', 'محفل القرآن', 'Quran Gathering'),
      tr('برنامه ختم قرآن و تقسیم جزء‌ها', 'ختم القرآن وتوزيع الأجزاء', 'Quran reading circles & volunteers'),
      'quran قرآن ختم جزء محفل تلاوت',
      <BookOpen className="w-4 h-4 text-[#1B4332] dark:text-emerald-400" />
    );
    push(
      featuresVisibility.showFacialResemblance !== false,
      'facial',
      tr('سنجش شباهت چهره', 'قياس تشابه الوجوه', 'Facial Resemblance'),
      tr('مقایسه تصاویر چهره میان نسل‌ها', 'مقارنة صور الأعضاء', 'Compare portraits across generations'),
      'face resemblance شباهت چهره عکس',
      <Camera className="w-4 h-4 text-stone-600 dark:text-slate-300" />
    );
    push(
      featuresVisibility.showPhotoRestoration !== false,
      'photoRestore',
      tr('احیا و رنگی‌سازی عکس قدیمی', 'ترميم وتلوين الصور', 'Photo Restoration'),
      tr('بهبود کیفیت و وضوح عکس‌های تاریخی', 'تحسين جودة الصور القديمة', 'Enhance & colorize vintage portraits'),
      'restore photo احیا رنگی سازی عکس قدیمی',
      <Wand2 className="w-4 h-4 text-[#9A6B2F] dark:text-amber-400" />
    );
    return items;
  }, [featuresVisibility, onExecuteAction, onClose, tr]);

  const groupedResults = useMemo<Record<CommandGroup, CommandItem[]>>(() => {
    const q = normalizeSearchText(query);
    const qLastName = normalizeSearchText(lastName);
    const qFather = normalizeSearchText(fatherName);
    const qGrandfather = normalizeSearchText(grandfatherName);
    const qNotes = normalizeSearchText(notesQuery);
    const advActive = Boolean(qLastName || qFather || qGrandfather || qNotes);
    const searchActive = Boolean(q || advActive);

    // Terms used for cross-section matching (all non-empty terms must appear)
    const sectionTerms = [q, qLastName, qFather, qNotes].filter(Boolean);
    const matchesSection = (...fields: Array<string | undefined | null>): boolean => {
      if (sectionTerms.length === 0) return false;
      const hay = normalizeSearchText(fields.filter(Boolean).join(' '));
      return sectionTerms.every((term) => hay.includes(term));
    };

    const result: Record<CommandGroup, CommandItem[]> = {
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

    // 1. Static Sections & Tools
    result.actions = actions.filter((item) => {
      if (!searchActive) return true;
      return matchesSection(item.title, item.subtitle, item.keywords);
    });

    if (!searchActive) {
      return result;
    }

    const allMembers = Object.values(members);

    // 2. Family Tree Members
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
              transliterateFaToEn(m.firstName),
              toArabicScriptName(m.firstName),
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
          const noteMatch = memberMatchesNotesOrBio(m, notesQuery.trim().toLowerCase(), language);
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
        icon: <User className="w-4 h-4 text-[#1B4332] dark:text-emerald-400" />,
        onRun: () => {
          onSelectMember(m.id);
          onClose();
        },
      });
      if (result.members.length >= (advActive ? 25 : 12)) break;
    }

    // 3. Community Ads ("تبلیغات شما")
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
            ad.description ? truncateText(ad.description, 55) : '',
          ].filter(Boolean);

          result.ads.push({
            key: `ad_${ad.id}`,
            group: 'ads',
            title: ad.title || ad.advertiserName || tr('آگهی', 'إعلان', 'Ad'),
            subtitle: subParts.join(' · '),
            keywords: ad.title,
            icon: <Megaphone className="w-4 h-4 text-[#9A6B2F] dark:text-amber-400" />,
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

    // 4. Documents Archive (search inside member documents)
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
              subtitle: [ownerName, doc.uploadDate ? fmtDigits(doc.uploadDate) : '', doc.notes ? truncateText(doc.notes, 45) : '']
                .filter(Boolean)
                .join(' · '),
              keywords: doc.title,
              icon: <FileText className="w-4 h-4 text-[#1B4332] dark:text-emerald-400" />,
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

    // 5. Karian Cemetery Graves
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
            title: `${ownerName}`,
            subtitle: [
              m.burialPlace || tr('آرامستان تاریخی کاریان', 'مقبرة كاريان', 'Karian Cemetery'),
              m.cemeteryPlot ? `${tr('قطعه', 'قسم', 'Plot')} ${fmtDigits(m.cemeteryPlot)}` : '',
              m.graveInscription ? truncateText(m.graveInscription, 45) : '',
            ]
              .filter(Boolean)
              .join(' · '),
            keywords: ownerName,
            icon: <Compass className="w-4 h-4 text-[#1B4332] dark:text-emerald-400" />,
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

    // 6. Voice & Video Memories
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
              subtitle: [tr('ویدیو', 'فيديو', 'Video'), ownerName, vid.recordedDate ? fmtDigits(vid.recordedDate) : '', vid.description ? truncateText(vid.description, 45) : '']
                .filter(Boolean)
                .join(' · '),
              keywords: vid.title,
              icon: <Film className="w-4 h-4 text-[#9A6B2F] dark:text-amber-400" />,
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
              subtitle: [tr('صوتی', 'صوتي', 'Audio'), ownerName, aud.recordedDate ? fmtDigits(aud.recordedDate) : '', aud.description ? truncateText(aud.description, 45) : '']
                .filter(Boolean)
                .join(' · '),
              keywords: aud.title,
              icon: <Music className="w-4 h-4 text-[#1B4332] dark:text-emerald-400" />,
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

    // 7. Charity Fund (public settings/campaigns + admin-only charity members)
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
              camp.status === 'completed' ? tr('تکمیل‌شده', 'مكتملة', 'Completed') : tr('فعال', 'نشطة', 'Active'),
              camp.description ? truncateText(camp.description, 50) : '',
            ]
              .filter(Boolean)
              .join(' · '),
            keywords: camp.title,
            icon: <HandCoins className="w-4 h-4 text-[#1B4332] dark:text-emerald-400" />,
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
          subtitle: truncateText(charitySettings.announcementText || charitySettings.description || '', 75),
          keywords: charitySettings.fundName,
          icon: <HandCoins className="w-4 h-4 text-[#1B4332] dark:text-emerald-400" />,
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
              subtitle: [tr('عضو صندوق خیریه', 'عضو الصندوق', 'Charity Member'), cm.notes ? truncateText(cm.notes, 45) : '']
                .filter(Boolean)
                .join(' · '),
              keywords: cm.fullName,
              icon: <HandCoins className="w-4 h-4 text-[#1B4332] dark:text-emerald-400" />,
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

    // 8. Family Reunion (public event info + approved attendees; no phone leaked)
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
          icon: <CalendarHeart className="w-4 h-4 text-[#9A6B2F] dark:text-amber-400" />,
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
            icon: <CalendarHeart className="w-4 h-4 text-[#9A6B2F] dark:text-amber-400" />,
            onRun: () => {
              onExecuteAction('reunion');
              onClose();
            },
          });
          if (result.reunion.length >= 6) break;
        }
      }
    }

    // 9. Quran Gathering (active session + archived reports)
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
          icon: <BookOpen className="w-4 h-4 text-[#1B4332] dark:text-emerald-400" />,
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
            icon: <BookOpen className="w-4 h-4 text-[#1B4332] dark:text-emerald-400" />,
            onRun: () => {
              onExecuteAction('quran');
              onClose();
            },
          });
          if (result.quran.length >= 6) break;
        }
      }
    }

    return result;
  }, [
    query,
    lastName,
    fatherName,
    grandfatherName,
    notesQuery,
    actions,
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
    tr,
    onSelectMember,
    onOpenAd,
    onOpenCemeteryMember,
    onExecuteAction,
    onClose,
  ]);

  const groupOrder: Array<{ id: CommandGroup; label: string }> = [
    { id: 'members', label: tr('اعضای شجره‌نامه', 'أعضاء شجرة العائلة', 'Family Members') },
    { id: 'ads', label: tr('تبلیغات شما', 'إعلاناتكم', 'Community Ads') },
    { id: 'documents', label: tr('آرشیو اسناد و مدارک', 'أرشيف الوثائق', 'Documents Archive') },
    { id: 'cemetery', label: tr('آرامستان تاریخی کاریان', 'مقبرة كاريان', 'Karian Cemetery') },
    { id: 'memories', label: tr('خاطرات صوتی و ویدیویی', 'الذكريات الصوتية والمرئية', 'Voice & Video Memories') },
    { id: 'charity', label: tr('صندوق خیریه و قرض‌الحسنه', 'صندوق الخيرية', 'Charity Fund') },
    { id: 'reunion', label: tr('همایش و گردهمایی', 'الملتقى العائلي', 'Family Reunion') },
    { id: 'quran', label: tr('محفل انس با قرآن', 'محفل القرآن', 'Quran Gathering') },
    { id: 'actions', label: tr('بخش‌ها و امکانات سریع', 'الأقسام والأدوات السريعة', 'Sections & Tools') },
  ];

  const orderedItems = useMemo<CommandItem[]>(() => {
    return groupOrder.flatMap((g) => groupedResults[g.id]);
  }, [groupedResults]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, lastName, fatherName, grandfatherName, notesQuery]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (orderedItems.length ? (prev + 1) % orderedItems.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) => (orderedItems.length ? (prev - 1 + orderedItems.length) % orderedItems.length : 0));
      } else if (e.key === 'Enter' && orderedItems[activeIndex]) {
        e.preventDefault();
        orderedItems[activeIndex].onRun();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, orderedItems, activeIndex, onClose]);

  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(`[data-cmd-idx="${activeIndex}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  if (!isOpen) return null;

  let runningIndex = 0;

  return (
    <div
      className="fixed inset-0 z-[10050] bg-black/45 backdrop-blur-sm flex items-start justify-center pt-[2vh] sm:pt-[5vh] px-2.5 sm:px-4 animate-in fade-in duration-150"
      onClick={onClose}
      id="command-palette-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={tr('جستجوی جامع و پیشرفته', 'البحث الشامل والمتقدم', 'Global & advanced search')}
    >
      <div
        dir={dir}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl glass-surface rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92dvh] animate-in zoom-in-95 duration-150"
        id="command-palette-dialog"
      >
        {/* Top Unified Global + Advanced Search Header */}
        <div className="shrink-0 bg-stone-50/75 dark:bg-slate-900/75 border-b border-stone-200/80 dark:border-slate-700/70">
          <div className="flex items-center gap-2.5 px-3.5 sm:px-5 pt-3 pb-2.5">
            <Search className="w-5 h-5 text-[#1B4332] dark:text-emerald-400 shrink-0" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={tr(
                'جستجو در همه بخش‌ها (شجره، تبلیغات، اسناد، مزار، خیریه، قرآن...)',
                'البحث في جميع الأقسام (الشجرة، الإعلانات، الوثائق، الخيرية...)',
                'Search everywhere (tree, ads, docs, cemetery, charity, Quran...)'
              )}
              className="flex-1 bg-transparent text-sm sm:text-[15px] text-natural-dark dark:text-slate-100 placeholder:text-natural-sub focus:outline-none min-w-0 font-medium"
              id="command-palette-input"
            />
            <VoiceSearchButton size="sm" onSearchResult={(spokenText) => setQuery(spokenText)} />
            {hasAnySearchText && (
              <button
                type="button"
                onClick={handleClearAll}
                className="p-1.5 rounded-lg text-natural-sub hover:text-natural-dark hover:bg-stone-200/60 dark:hover:bg-slate-700/60 cursor-pointer shrink-0"
                title={tr('پاک کردن همه فیلترها', 'مسح الكل', 'Clear all')}
                aria-label={tr('پاک کردن همه فیلترها', 'مسح الكل', 'Clear all')}
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-natural-sub hover:text-natural-dark hover:bg-stone-200/60 dark:hover:bg-slate-700/60 cursor-pointer shrink-0"
              aria-label={tr('بستن', 'إغلاق', 'Close')}
            >
              <X className="w-4.5 h-4.5" />
            </button>
          </div>

          {/* Advanced Search Fields Panel */}
          <div className="px-3.5 sm:px-5 pb-3 pt-1.5 grid grid-cols-2 sm:grid-cols-4 gap-2">
            <input
              type="text"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              placeholder={tr('نام خانوادگی', 'اسم العائلة', 'Last name')}
              className="w-full px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-stone-200/90 dark:border-slate-700 text-xs text-natural-dark dark:text-slate-100 placeholder:text-natural-sub focus:outline-none focus:ring-2 focus:ring-[#1B4332]/30"
              id="cmd-adv-lastname"
            />
            <input
              type="text"
              value={fatherName}
              onChange={(e) => setFatherName(e.target.value)}
              placeholder={tr('نام پدر', 'اسم الأب', 'Father name')}
              className="w-full px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-stone-200/90 dark:border-slate-700 text-xs text-natural-dark dark:text-slate-100 placeholder:text-natural-sub focus:outline-none focus:ring-2 focus:ring-[#1B4332]/30"
              id="cmd-adv-father"
            />
            <input
              type="text"
              value={grandfatherName}
              onChange={(e) => setGrandfatherName(e.target.value)}
              placeholder={tr('نام جد', 'اسم الجد', 'Grandfather')}
              className="w-full px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-stone-200/90 dark:border-slate-700 text-xs text-natural-dark dark:text-slate-100 placeholder:text-natural-sub focus:outline-none focus:ring-2 focus:ring-[#1B4332]/30"
              id="cmd-adv-grandfather"
            />
            <div className="relative">
              <input
                type="text"
                value={notesQuery}
                onChange={(e) => setNotesQuery(e.target.value)}
                placeholder={tr('متن / یادداشت / موضوع', 'نص / ملاحظات / موضوع', 'Text / notes / topic')}
                className="w-full px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-stone-200/90 dark:border-slate-700 text-xs text-natural-dark dark:text-slate-100 placeholder:text-natural-sub focus:outline-none focus:ring-2 focus:ring-[#1B4332]/30"
                id="cmd-adv-notes"
              />
            </div>
          </div>
        </div>

        {/* Scrollable Categorized Global Results */}
        <div
          ref={listRef}
          className="flex-1 min-h-0 overflow-y-auto p-2 sm:p-2.5 space-y-3"
          id="command-palette-results"
        >
          {orderedItems.length === 0 ? (
            <div className="py-10 text-center space-y-1.5">
              <p className="text-sm font-semibold text-natural-dark dark:text-slate-200">
                {tr('نتیجه‌ای پیدا نشد', 'لم يتم العثور على نتائج', 'No matching results')}
              </p>
              <p className="text-xs text-natural-sub">
                {tr(
                  'عبارت دیگری از شجره‌نامه، تبلیغات، اسناد، آرامستان، خیریه، همایش یا محفل قرآن جستجو کنید.',
                  'جرب البحث بعبارة أخرى في الشجرة أو الإعلانات أو الوثائق أو الأقسام الأخرى.',
                  'Try another term across members, ads, documents, cemetery, charity, reunion, or Quran sessions.'
                )}
              </p>
            </div>
          ) : (
            groupOrder.map((group) => {
              const items = groupedResults[group.id];
              if (items.length === 0) return null;
              return (
                <div key={group.id}>
                  <div className="px-3 py-1 flex items-center justify-between text-[11px] font-semibold text-natural-sub">
                    <span>{group.label}</span>
                    <span className="tabular-nums">{fmtDigits(items.length)}</span>
                  </div>
                  <div className="space-y-0.5">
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
                          className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-2xl transition-colors cursor-pointer ${isRtl ? 'text-right' : 'text-left'} ${
                            isActive
                              ? 'bg-[#1B4332]/10 dark:bg-emerald-500/15 text-natural-dark dark:text-white'
                              : 'hover:bg-stone-100/80 dark:hover:bg-slate-800/70 text-natural-text dark:text-slate-200'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="w-8 h-8 rounded-xl bg-stone-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                              {item.icon}
                            </span>
                            <div className="min-w-0">
                              <div className="text-[13.5px] font-bold truncate">{item.title}</div>
                              {item.subtitle && (
                                <div className="text-[11.5px] text-natural-sub truncate">{item.subtitle}</div>
                              )}
                            </div>
                          </div>
                          {isActive && <CornerDownLeft className="w-4 h-4 text-[#1B4332] dark:text-emerald-400 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Clean footer hint */}
        <div className="hidden xl:flex items-center justify-between px-5 py-2.5 border-t border-stone-200/70 dark:border-slate-700/60 text-[11px] text-natural-sub shrink-0">
          <div className="flex items-center gap-3">
            <span>{tr('انتخاب: Enter', 'اختيار: Enter', 'Select: Enter')}</span>
            <span aria-hidden="true">·</span>
            <span>{tr('جابجایی: فلش بالا/پایین', 'تنقل: الأسهم', 'Navigate: ↑↓')}</span>
          </div>
          <span>{tr('میانبر بازکردن: Ctrl+K', 'الاختصار: Ctrl+K', 'Shortcut: Ctrl+K')}</span>
        </div>
      </div>
    </div>
  );
}
