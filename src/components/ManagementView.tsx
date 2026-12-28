/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  FamilyMember,
  IdentityDocument,
  VideoMemory,
  TreeCardDisplayConfig,
  MemberDetailDisplayConfig,
  FeaturesVisibilityConfig,
  DEFAULT_FEATURES_VISIBILITY,
  QuranGatheringSession,
  QuranGatheringParticipant,
  QuranHostVolunteer,
  QuranSessionReportRecord,
  DEFAULT_QURAN_SESSION,
  ReunionSettings,
  ReunionAttendee,
  DEFAULT_REUNION_SETTINGS,
  PersianFont,
  ThemeMode,
} from '../types';
import {
  getSurahByPage,
  getJuzByPage,
  reconcileQuranSessionWithArchive,
  getCombinedKhatmProgress,
  buildSyncedHostSessionPatch,
  isMeaningfulHostName,
  computeArchivePacePages,
  applyHonorificPrefixToName,
} from '../utils/quranHelper';
import { applyFontToDom } from '../utils/themeEngine';
import { findRashidSeddiqiFocalMember } from '../utils/layout';
import {
  ChangeProposal,
  saveQuranSessionToFirestore,
  subscribeToQuranSession,
  saveQuranVolunteerHost,
  deleteQuranVolunteerHost,
  subscribeToQuranVolunteerHosts,
  saveQuranSessionReport,
  subscribeToQuranSessionReports,
  saveFeaturesVisibilityToFirestore,
  isDummyParticipant,
  saveCemeteryMapToCloud,
  loadCemeteryMapFromCloud,
  deleteCemeteryMapFromCloud,
  subscribeToReunionSettings,
  subscribeToReunionAttendees,
} from '../firebase';
import ListView from './ListView';
import DocumentCaptureModal from './DocumentCaptureModal';
import VisitStatsView from './VisitStatsView';
import AdminHealthCharts from './AdminHealthCharts';
import SeoReportPanel from './SeoReportPanel';
import ErrorBoundary from './ErrorBoundary';
import SiteVisibilityControlCenter from './admin/SiteVisibilityControlCenter';
import VisualAndTypographySettings from './admin/VisualAndTypographySettings';
import SyncNotificationsPrivacyBackupPanel from './admin/SyncNotificationsPrivacyBackupPanel';
import CloudSyncDiagnosticsPanel from './admin/CloudSyncDiagnosticsPanel';
import AndroidTwaCard from './admin/AndroidTwaCard';
import QuranManagementCard from './admin/QuranManagementCard';
import SectionPasscodesCard from './admin/SectionPasscodesCard';
import CommunityAdsSettingsPanel from './admin/CommunityAdsSettingsPanel';
import ChatSettingsPanel from './admin/ChatSettingsPanel';
import {
  Lock,
  Plus,
  Trash2,
  Edit,
  Search,
  RotateCcw,
  Trash,
  Download,
  Upload,
  ShieldCheck,
  UserPlus,
  Eye,
  EyeOff,
  Palette,
  Image as ImageIcon,
  Check,
  Sparkles,
  Users,
  Settings,
  List,
  BarChart3,
  Bell,
  Clock,
  AlertCircle,
  X,
  Activity,
  Globe,
  ChevronDown,
  History,
  Calendar,
  GitFork,
  GitBranch,
  MapPin,
  Smartphone,
  CheckCircle2,
  ExternalLink,
  FileText,
  Camera,
  User,
  Sliders,
  BookOpen,
  ArrowLeft,
  ArrowRight,
  Phone,
  MessageSquare,
  KeyRound,
  Film,
  RefreshCw,
  HeartHandshake,
  Megaphone,
  MessageCircle,
} from 'lucide-react';
import AuditLogView from './AuditLogView';
import VideoPlayerWidget from './VideoPlayerWidget';
import LiveTreeSchematicPreview from './LiveTreeSchematicPreview';
import PdfCanvasViewer from './PdfCanvasViewer';
import { formatMemberNameWithFather } from '../utils/relationship';
import {
  saveCemeteryMapToStorage,
  loadCemeteryMapFromStorage,
  clearCemeteryMapFromStorage,
  isPdf,
  isSentinelMapRef,
  openPdfInNewTab,
  downloadCemeteryFile,
  formatBytesToPersian,
  CemeteryMapRecord
} from '../utils/cemeteryMapStorage';
import { useLanguage } from '../utils/i18n';
import {
  formatLocalizedDigits,
  getLocalizedMemberFullName,
  getLocalizedText,
  matchesMemberLocalizedQuery
} from '../utils/nameTransliteration';
import {
  useGenderPrivacyUnlocked,
  isFemaleMemberLocked,
  getDisplayMemberName,
  isMotherWithOutsideSpouse,
  setGenderPrivacyUnlocked,
  verifyGenderPasscodeAsync,
} from '../utils/genderPrivacy';
import { verifySectionPasscode } from '../utils/sectionSecurity';

interface ManagementViewProps {
  members: Record<string, FamilyMember>;
  onAddMember: () => void;
  onEditMember: (member: FamilyMember) => void;
  onSaveMemberDirect?: (member: FamilyMember) => Promise<void> | void;
  onDeleteMember: (id: string) => void;
  onClearAll: () => void;
  onReset: () => void;
  onDeleteDemoMembers?: () => void;
  onImport: (event: React.ChangeEvent<HTMLInputElement>) => void;
  onImportMembers?: (newMembers: Record<string, FamilyMember>) => void;
  onExport: () => void;
  isAuthenticated: boolean;
  adminRole?: 'super' | 'editor' | null;
  isSuperAdmin?: boolean;
  onAuthenticate: (authenticated: boolean, role?: 'super' | 'editor') => void;
  onPrintPDF?: () => void;
  hiddenMemberIds?: Set<string>;
  onToggleHideMember?: (id: string) => void;
  onUnhideAllMembers?: () => void;
  isCloudSynced?: boolean;
  isQuotaExceeded?: boolean;
  onForceCloudSync?: () => void;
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
  treeOrientation?: 'vertical' | 'horizontal';
  onSelectTreeOrientation?: (orientation: 'vertical' | 'horizontal') => void;
  nodeHorizontalSpacing?: number;
  onSelectNodeHorizontalSpacing?: (val: number) => void;
  nodeVerticalSpacing?: number;
  onSelectNodeVerticalSpacing?: (val: number) => void;
  animatedFlow?: boolean;
  onToggleAnimatedFlow?: (animated: boolean) => void;
  nodeIcon?: string;
  onSelectNodeIcon?: (icon: string) => void;
  focalMemberId?: string;
  onSelectFocalMemberId?: (id: string) => void;
  initialZoomLevel?: number;
  onSelectInitialZoomLevel?: (zoom: number) => void;
  onSelectMember?: (id: string) => void;
  selectedMemberId?: string | null;
  pendingProposals?: ChangeProposal[];
  proposalsHistory?: ChangeProposal[];
  onApproveProposal?: (proposal: ChangeProposal) => void;
  onRejectProposal?: (id: string) => void;
  onOneClickPublish?: () => void;
  onApproveAllProposals?: () => void;
  onRefreshProposals?: () => Promise<void> | void;
  instantSyncMode?: boolean;
  onToggleInstantSyncMode?: (enabled: boolean) => void;
  adminWhatsApp?: string;
  onSetAdminWhatsApp?: (phone: string) => void;
  webhookNotificationUrl?: string;
  onSetWebhookNotificationUrl?: (url: string) => void;
  telegramBotToken?: string;
  onSetTelegramBotToken?: (token: string) => void;
  telegramChatId?: string;
  onSetTelegramChatId?: (chatId: string) => void;
  privacyShieldEnabled?: boolean;
  onTogglePrivacyShield?: (enabled: boolean) => void;
  twaPackageName?: string;
  twaSha256Fingerprints?: string;
  onSaveTwaConfig?: (packageName: string, sha256Fingerprints: string) => Promise<void> | void;
  onOpenReunionHub?: (initialTab?: 'hub' | 'settings') => void;
  cardDisplayConfig?: Partial<TreeCardDisplayConfig>;
  onUpdateCardDisplayConfig?: (config: Partial<TreeCardDisplayConfig>) => void;
  memberDetailDisplayConfig?: Partial<MemberDetailDisplayConfig>;
  onUpdateMemberDetailDisplayConfig?: (config: Partial<MemberDetailDisplayConfig>) => void;
  isLiteMode?: boolean;
  onToggleLiteMode?: () => void;
  currentFont?: PersianFont;
  onSelectFont?: (font: PersianFont) => void;
  themeMode?: ThemeMode;
  onSelectThemeMode?: (mode: ThemeMode) => void;
  nightStartHour?: number;
  onSetNightStartHour?: (hour: number) => void;
  nightEndHour?: number;
  onSetNightEndHour?: (hour: number) => void;
  featuresVisibility?: FeaturesVisibilityConfig;
  onUpdateFeaturesVisibility?: (config: Partial<FeaturesVisibilityConfig>) => void;
  onOpenQuranGathering?: () => void;
  onOpenWednesdayNoticePreview?: () => void;
  onOpenCemeteryMap?: () => void;
  onOpenCharityFund?: (initialTab?: 'overview' | 'member' | 'manager') => void;
  onOpenCommunityAds?: (adId?: string | null) => void;
  onOpenFamilyChat?: () => void;
  initialSettingsSectionTab?: 'visibility' | 'appearance' | 'community' | 'ads' | 'chat' | 'system';
  onBatchOptimizeMembers?: (updatedMembers: FamilyMember[]) => Promise<boolean>;
  initialSubTab?: 'health' | 'proposals' | 'audit' | 'live_tree' | 'members' | 'documents' | 'cemetery_map' | 'hidden' | 'visits' | 'seo' | 'settings';
  onSubTabChange?: (tab: 'health' | 'proposals' | 'audit' | 'live_tree' | 'members' | 'documents' | 'cemetery_map' | 'hidden' | 'visits' | 'seo' | 'settings') => void;
}

export default function ManagementView({
  members,
  onAddMember,
  onEditMember,
  onSaveMemberDirect,
  onDeleteMember,
  onClearAll,
  onReset,
  onDeleteDemoMembers,
  onImport,
  onImportMembers,
  onExport,
  isAuthenticated,
  adminRole,
  isSuperAdmin: propIsSuperAdmin,
  onAuthenticate,
  onPrintPDF,
  hiddenMemberIds,
  onToggleHideMember,
  onUnhideAllMembers,
  isCloudSynced,
  isQuotaExceeded = false,
  onForceCloudSync,
  bgPattern = 'parchment',
  onSelectBgPattern,
  theme = 'olive',
  onSelectTheme,
  connectorStyle = 'bezier',
  onSelectConnectorStyle,
  showGrid = true,
  onToggleShowGrid,
  genderBorders = false,
  onToggleGenderBorders,
  cardScale = 'standard',
  onSelectCardScale,
  treeOrientation = 'vertical',
  onSelectTreeOrientation,
  nodeHorizontalSpacing = 55,
  onSelectNodeHorizontalSpacing,
  nodeVerticalSpacing = 175,
  onSelectNodeVerticalSpacing,
  animatedFlow = false,
  onToggleAnimatedFlow,
  nodeIcon = 'tree',
  onSelectNodeIcon,
  focalMemberId,
  onSelectFocalMemberId,
  initialZoomLevel = 0.7,
  onSelectInitialZoomLevel,
  onSelectMember,
  selectedMemberId,
  pendingProposals = [],
  onApproveProposal,
  onRejectProposal,
  onOneClickPublish,
  onApproveAllProposals,
  onRefreshProposals,
  instantSyncMode = false,
  onToggleInstantSyncMode,
  adminWhatsApp = '',
  onSetAdminWhatsApp,
  proposalsHistory = [],
  webhookNotificationUrl = '',
  onSetWebhookNotificationUrl,
  telegramBotToken = '',
  onSetTelegramBotToken,
  telegramChatId = '',
  onSetTelegramChatId,
  privacyShieldEnabled = true,
  onTogglePrivacyShield,
  twaPackageName = '',
  twaSha256Fingerprints = '',
  onSaveTwaConfig,
  onOpenReunionHub,
  cardDisplayConfig = {},
  onUpdateCardDisplayConfig,
  memberDetailDisplayConfig = {},
  onUpdateMemberDetailDisplayConfig,
  isLiteMode = false,
  onToggleLiteMode,
  currentFont: propCurrentFont,
  onSelectFont: propOnSelectFont,
  themeMode = 'auto-time',
  onSelectThemeMode,
  nightStartHour = 19,
  onSetNightStartHour,
  nightEndHour = 6,
  onSetNightEndHour,
  featuresVisibility: propFeaturesVisibility,
  onUpdateFeaturesVisibility,
  onOpenQuranGathering,
  onOpenWednesdayNoticePreview,
  onOpenCemeteryMap,
  onOpenCharityFund,
  onOpenCommunityAds,
  onOpenFamilyChat,
  initialSettingsSectionTab,
  onBatchOptimizeMembers,
  initialSubTab,
  onSubTabChange,
}: ManagementViewProps) {
  const { language, dir, isRtl, tr } = useLanguage();
  const toLocalizedDigits = (str: string | number | undefined | null): string =>
    formatLocalizedDigits(str, language);
  const localeCode = language === 'en' ? 'en-US' : language === 'ar' ? 'ar-SA' : 'fa-IR';
  const safeMembers: Record<string, FamilyMember> = members && typeof members === 'object' ? members : {};
  const isPrivacyUnlocked = useGenderPrivacyUnlocked();

  const isMemberProtectedFemale = (m: FamilyMember | null | undefined): boolean =>
    Boolean(m && isFemaleMemberLocked(m, safeMembers, isPrivacyUnlocked));

  const getSafeMemberName = (m: FamilyMember | null | undefined): string => {
    if (!m) return tr('نامشخص', 'غير معروف', 'Unknown');
    if (isMemberProtectedFemale(m)) {
      return getDisplayMemberName(
        m,
        safeMembers,
        isPrivacyUnlocked,
        language,
        isMotherWithOutsideSpouse(m, safeMembers) ? 'mother' : 'lady',
        true
      );
    }
    return (
      getLocalizedMemberFullName(m, language, {
        isProtectedFemale: false,
        isMaternalOutsideMother: false,
      }) || tr('عضو بدون نام', 'عضو بدون اسم', 'Unnamed Member')
    );
  };

  const getSafeMemberOptionLabel = (
    m: FamilyMember,
    opts?: { showClan?: boolean; showBirthYear?: boolean }
  ): string => {
    const isProtected = isMemberProtectedFemale(m);
    return formatMemberNameWithFather(m, safeMembers, {
      showClan: isProtected ? false : opts?.showClan,
      showBirthYear: isProtected ? false : opts?.showBirthYear,
      fallbackIfNoFather: tr('(ریشه تبار)', '(أصل الشجرة)', '(Root Ancestor)'),
      lang: language,
      isProtectedFemale: isProtected,
      isMaternalOutsideMother: isMotherWithOutsideSpouse(m, safeMembers),
    });
  };

  const getQuranMemberHonorificLabel = (rawName?: string, memberId?: string): string => {
    const localized = getLocalizedText(rawName || '', language);
    const m = memberId ? safeMembers[memberId] : undefined;
    if (m) {
      if (isMemberProtectedFemale(m)) {
        return getSafeMemberName(m);
      }
      return applyHonorificPrefixToName(localized, m, language);
    }
    return localized;
  };

  const getQuranMemberOptionWithHonorific = (m: FamilyMember): string => {
    const base = getSafeMemberOptionLabel(m);
    if (isMemberProtectedFemale(m)) return base;
    return applyHonorificPrefixToName(base, m, language);
  };

  const formatLocalizedBytes = (bytes?: number, fallbackStr?: string): string => {
    if (typeof bytes === 'number' && bytes >= 0) {
      if (bytes === 0) return tr('۰ بایت', '٠ بايت', '0 B');
      const k = 1024;
      const sizes =
        language === 'en'
          ? ['B', 'KB', 'MB', 'GB']
          : language === 'ar'
          ? ['بايت', 'كيلوبايت', 'ميغابايت', 'غيغابايت']
          : ['بایت', 'کیلوبایت', 'مگابایت', 'گیگابایت'];
      const i = Math.min(sizes.length - 1, Math.floor(Math.log(bytes) / Math.log(k)));
      const val = parseFloat((bytes / Math.pow(k, i)).toFixed(1));
      return `${toLocalizedDigits(val)} ${sizes[i]}`;
    }
    return fallbackStr ? getLocalizedText(fallbackStr, language) : '';
  };

  const getThemeLabel = (themeId: string, fallbackName?: string): string => {
    switch (themeId) {
      case 'olive':
        return tr('زیتونی سنتی', 'زيتوني تراثي', 'Traditional Olive');
      case 'parchment':
        return tr('نسخه خطی و کاغذ کهن (تذهیب)', 'مخطوطة ورق قديم', 'Parchment & Illumination');
      case 'blue':
        return tr('سرمه‌ای سلطنتی', 'أزرق ملكي', 'Royal Navy');
      case 'turquoise':
        return tr('فیروزه‌ای نیشابور', 'فيروزي نيسابور', 'Nishapur Turquoise');
      case 'red':
        return tr('سرخ اناری (یلدا)', 'أحمر رماني', 'Pomegranate Crimson');
      case 'brown':
        return tr('قهوه‌ای بلوطی', 'بني بلوطي', 'Chestnut Brown');
      case 'green':
        return tr('سبز سروناز', 'أخضر سروي', 'Cypress Green');
      default:
        return fallbackName ? getLocalizedText(fallbackName, language) : tr('پیش‌فرض', 'افتراضي', 'Default');
    }
  };

  const isSuperAdmin = propIsSuperAdmin ?? (adminRole === 'super');
  const [adminSubTab, setAdminSubTab] = useState<'health' | 'proposals' | 'audit' | 'live_tree' | 'members' | 'documents' | 'cemetery_map' | 'hidden' | 'visits' | 'seo' | 'settings'>(
    initialSubTab || (pendingProposals.length > 0 ? 'proposals' : 'health')
  );
  const prevInitialSubTabRef = useRef(initialSubTab);

  useEffect(() => {
    if (initialSubTab && prevInitialSubTabRef.current !== initialSubTab) {
      prevInitialSubTabRef.current = initialSubTab;
      setAdminSubTab(initialSubTab);
    }
  }, [initialSubTab]);

  useEffect(() => {
    onSubTabChange?.(adminSubTab);
  }, [adminSubTab, onSubTabChange]);

  const [isRefreshingProposals, setIsRefreshingProposals] = useState(false);
  const [showProposalsDiagnostics, setShowProposalsDiagnostics] = useState(false);

  const handleManualRefreshProposals = async () => {
    if (!onRefreshProposals || isRefreshingProposals) return;
    setIsRefreshingProposals(true);
    try {
      await onRefreshProposals();
    } finally {
      setTimeout(() => setIsRefreshingProposals(false), 350);
    }
  };

  useEffect(() => {
    if (isAuthenticated && (adminSubTab === 'proposals' || adminSubTab === 'audit')) {
      void onRefreshProposals?.();
    }
  }, [isAuthenticated, adminSubTab]);
  const [settingsSectionTab, setSettingsSectionTab] = useState<'visibility' | 'appearance' | 'community' | 'ads' | 'chat' | 'system'>(
    initialSettingsSectionTab || 'visibility'
  );
  useEffect(() => {
    if (initialSettingsSectionTab) {
      setSettingsSectionTab(initialSettingsSectionTab);
    }
  }, [initialSettingsSectionTab]);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  // Upgrade state for Editor to Super Admin
  const [isUpgradeModalOpen, setIsUpgradeModalOpen] = useState(false);
  const [upgradePassword, setUpgradePassword] = useState('');
  const [upgradeError, setUpgradeError] = useState('');

  const handleUpgradeToSuper = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = upgradePassword.trim();
    const res = await verifySectionPasscode('super', trimmed);
    if (res.valid && res.role === 'super') {
      onAuthenticate(true, 'super');
      setIsUpgradeModalOpen(false);
      setUpgradePassword('');
      setUpgradeError('');
    } else {
      setUpgradeError(
        tr(
          'رمز عبور مدیر ارشد نادرست است. لطفاً مجدداً بررسی فرمایید.',
          'كلمة مرور المدير الأعلى غير صحيحة. يرجى المحاولة مرة أخرى.',
          'Incorrect Super Admin password. Please check and try again.'
        )
      );
    }
  };

  // Live Tree Preview Interactive States
  const [livePreviewMemberId, setLivePreviewMemberId] = useState<string>('');
  const [liveDraftMember, setLiveDraftMember] = useState<FamilyMember | null>(null);
  const [liveSearchQuery, setLiveSearchQuery] = useState('');
  const [liveSavedSuccess, setLiveSavedSuccess] = useState(false);
  const [liveSpouseError, setLiveSpouseError] = useState('');

  // Inline Confirmation States (no window.confirm / window.alert)
  const [confirmDeleteCemeteryMap, setConfirmDeleteCemeteryMap] = useState(false);
  const [confirmDeleteDocIndex, setConfirmDeleteDocIndex] = useState<number | null>(null);

  // Inline Privacy Unlock State inside Pending Proposals tab
  const [showProposalPrivacyInput, setShowProposalPrivacyInput] = useState(false);
  const [proposalPrivacyPasscode, setProposalPrivacyPasscode] = useState('');
  const [proposalPrivacyError, setProposalPrivacyError] = useState('');

  const getProposalFieldLabel = (field: string): string => {
    const map: Record<string, { fa: string; ar: string; en: string }> = {
      firstName: { fa: 'نام', ar: 'الاسم الأول', en: 'First Name' },
      lastName: { fa: 'نام خانوادگی', ar: 'اسم العائلة', en: 'Last Name' },
      officialName: { fa: 'نام رسمی / شناسنامه‌ای', ar: 'الاسم الرسمي في السجلات', en: 'Official Registered Name' },
      firstNameEn: { fa: 'نام (انگلیسی)', ar: 'الاسم (بالإنجليزية)', en: 'First Name (EN)' },
      lastNameEn: { fa: 'نام خانوادگی (انگلیسی)', ar: 'اسم العائلة (بالإنجليزية)', en: 'Last Name (EN)' },
      firstNameAr: { fa: 'نام (عربی)', ar: 'الاسم (بالعربية)', en: 'First Name (AR)' },
      lastNameAr: { fa: 'نام خانوادگی (عربی)', ar: 'اسم العائلة (بالعربية)', en: 'Last Name (AR)' },
      titlePrefix: { fa: 'لقب / عنوان احترامی', ar: 'اللقب الشرفي', en: 'Honorific Title' },
      honorific: { fa: 'لقب / عنوان', ar: 'اللقب', en: 'Honorific' },
      gender: { fa: 'جنسیت', ar: 'الجنس', en: 'Gender' },
      birthDate: { fa: 'تاریخ تولد', ar: 'تاريخ الميلاد', en: 'Birth Date' },
      birthCalendarType: { fa: 'نوع تقویم تولد', ar: 'تقويم الميلاد', en: 'Birth Calendar' },
      birthDateShamsi: { fa: 'تاریخ تولد (شمسی)', ar: 'تاريخ الميلاد (شمسي)', en: 'Birth Date (Solar)' },
      birthDateQamari: { fa: 'تاریخ تولد (قمری)', ar: 'تاريخ الميلاد (قمري)', en: 'Birth Date (Hijri)' },
      birthDateGregorian: { fa: 'تاریخ تولد (میلادی)', ar: 'تاريخ الميلاد (ميلادي)', en: 'Birth Date (Gregorian)' },
      isDeceased: { fa: 'وضعیت حیات', ar: 'حالة الحياة', en: 'Vital Status' },
      deathDate: { fa: 'تاریخ وفات', ar: 'تاريخ الوفاة', en: 'Death Date' },
      deathCalendarType: { fa: 'نوع تقویم وفات', ar: 'تقويم الوفاة', en: 'Death Calendar' },
      deathDateShamsi: { fa: 'تاریخ وفات (شمسی)', ar: 'تاريخ الوفاة (شمسي)', en: 'Death Date (Solar)' },
      deathDateQamari: { fa: 'تاریخ وفات (قمری)', ar: 'تاريخ الوفاة (قمري)', en: 'Death Date (Hijri)' },
      deathDateGregorian: { fa: 'تاریخ وفات (میلادی)', ar: 'تاريخ الوفاة (ميلادي)', en: 'Death Date (Gregorian)' },
      birthPlace: { fa: 'محل تولد', ar: 'مكان الميلاد', en: 'Birth Place' },
      deathPlace: { fa: 'محل وفات', ar: 'مكان الوفاة', en: 'Place of Death' },
      burialPlace: { fa: 'محل دفن / آرامستان', ar: 'مكان الدفن / المقبرة', en: 'Burial Place' },
      graveLocation: { fa: 'موقعیت مزار / قطعه', ar: 'موقع القبر', en: 'Grave Location' },
      graveSection: { fa: 'قطعه مزار', ar: 'قسم القبر', en: 'Grave Section' },
      graveRow: { fa: 'ردیف مزار', ar: 'صف القبر', en: 'Grave Row' },
      graveNumber: { fa: 'شماره مزار', ar: 'رقم القبر', en: 'Grave Number' },
      cemeteryPlot: { fa: 'قطعه آرامستان', ar: 'رقم القطعة بالمقبرة', en: 'Cemetery Plot' },
      currentResidence: { fa: 'محل سکونت فعلی', ar: 'مكان الإقامة الحالي', en: 'Current Residence' },
      occupation: { fa: 'شغل / پیشه', ar: 'المهنة', en: 'Occupation' },
      education: { fa: 'تحصیلات', ar: 'المؤهل العلمي', en: 'Education' },
      clan: { fa: 'خاندان / طایفه', ar: 'القبيلة / الفرع', en: 'Clan / Branch' },
      phone: { fa: 'شماره تماس', ar: 'رقم الهاتف', en: 'Phone' },
      email: { fa: 'ایمیل', ar: 'البريد الإلكتروني', en: 'Email' },
      bio: { fa: 'زندگینامه / بیوگرافی', ar: 'السيرة الذاتية', en: 'Biography' },
      notes: { fa: 'وقایع و یادداشت‌ها', ar: 'الملاحظات والأحداث', en: 'Notes' },
      fatherId: { fa: 'پدر', ar: 'الأب', en: 'Father' },
      motherId: { fa: 'مادر', ar: 'الأم', en: 'Mother' },
      spouseId: { fa: 'همسر اصلی', ar: 'الزوج / الزوجة', en: 'Primary Spouse' },
      spouseIds: { fa: 'همسر(ان)', ar: 'الأزواج / الزوجات', en: 'Spouse(s)' },
      divorcedSpouseIds: { fa: 'همسر(ان) جداشده', ar: 'المطلقون / المطلقات', en: 'Former Spouse(s)' },
      isNotFromSpouse: { fa: 'نسبت فرزند با همسر ثبت‌شده', ar: 'صلة الابن بالزوج المسجل', en: 'Child Outside Recorded Spouse' },
      avatar: { fa: 'تصویر پرتره', ar: 'الصورة الشخصية', en: 'Profile Photo' },
      documents: { fa: 'اسناد و تصاویر هویتی', ar: 'الوثائق والمستندات', en: 'Documents & Images' },
      audioMemories: { fa: 'خاطرات صوتی', ar: 'الذكريات الصوتية', en: 'Audio Memories' },
      videoMemories: { fa: 'خاطرات و فایل‌های ویدیویی', ar: 'الذكريات ومقاطع الفيديو', en: 'Video Memories' },
      isRoot: { fa: 'ریشه شجره', ar: 'أصل الشجرة', en: 'Tree Root' },
      isFocalRoot: { fa: 'کانون اصلی درخت', ar: 'المحور الرئيسي', en: 'Focal Root' },
    };
    const entry = map[field];
    return entry ? tr(entry.fa, entry.ar, entry.en) : field;
  };

  const getProposalSettingLabel = (key: string): string => {
    const map: Record<string, { fa: string; ar: string; en: string }> = {
      theme: { fa: 'تم رنگی شجره‌نامه', ar: 'السمة اللونية', en: 'Color Theme' },
      bgPattern: { fa: 'بافت پس‌زمینه', ar: 'نمط الخلفية', en: 'Background Pattern' },
      connectorStyle: { fa: 'نوع خطوط ارتباطی', ar: 'نمط الخطوط', en: 'Connector Style' },
      showGrid: { fa: 'نمایش شبکه پس‌زمینه', ar: 'إظهار الشبكة', en: 'Show Grid' },
      genderBorders: { fa: 'حاشیه جنسیت کارت‌ها', ar: 'حدود الجنس', en: 'Gender Borders' },
      cardScale: { fa: 'اندازه کارت‌ها', ar: 'حجم البطاقات', en: 'Card Scale' },
      treeOrientation: { fa: 'جهت نمایش درختواره', ar: 'اتجاه الشجرة', en: 'Tree Orientation' },
      animatedFlow: { fa: 'انیمیشن خطوط شجره', ar: 'حركة الخطوط', en: 'Animated Flow' },
      nodeIcon: { fa: 'نماد گره‌های شجره', ar: 'أيقونة العقد', en: 'Node Icon' },
      defaultRootMemberId: { fa: 'عضو کانونی پیش‌فرض', ar: 'العضو المحوري الافتراضي', en: 'Default Focal Member' },
      defaultInitialZoom: { fa: 'بزرگ‌نمایی اولیه', ar: 'التكبير الافتراضي', en: 'Default Initial Zoom' },
      cardDisplayConfig: { fa: 'تنظیمات نمایش کارت عضو', ar: 'إعدادات عرض البطاقة', en: 'Card Display Config' },
      memberDetailDisplayConfig: { fa: 'تنظیمات پنجره شناسنامه عضو', ar: 'إعدادات نافذة تفاصيل العضو', en: 'Member Detail Display Config' },
      branchColorConfig: { fa: 'رنگ‌بندی شاخه‌های خاندان', ar: 'ألوان فروع العائلة', en: 'Branch Color Config' },
      featuresVisibility: { fa: 'مدیریت نمایش امکانات سایت', ar: 'إظهار ميزات الموقع', en: 'Features Visibility' },
      fontFamily: { fa: 'فونت سامانه', ar: 'خط النظام', en: 'Font Family' },
      isLiteMode: { fa: 'حالت سبک و سریع', ar: 'الوضع الخفيف', en: 'Lite Mode' },
    };
    const entry = map[key];
    return entry ? tr(entry.fa, entry.ar, entry.en) : key;
  };

  const resolveProposalMemberRefName = (
    id: string | undefined | null,
    extraBatch?: Record<string, FamilyMember>
  ): string => {
    if (!id) return tr('ثبت‌نشده', 'غير مسجل', 'Not set');
    const found = safeMembers[id] || extraBatch?.[id];
    if (found) return getSafeMemberName(found);
    return id;
  };

  const normalizeComparableVal = (field: string, val: any): any => {
    if (val === undefined || val === null || val === '') return '';
    if (field === 'spouseIds' || field === 'divorcedSpouseIds') {
      if (!Array.isArray(val)) return [];
      return Array.from(new Set(val.filter(Boolean))).sort();
    }
    if (typeof val === 'string') return val.trim();
    return val;
  };

  const formatProposalFieldValue = (
    field: string,
    val: any,
    maskProtected: boolean,
    extraBatch?: Record<string, FamilyMember>
  ): string => {
    const emptyText = tr('خالی / ثبت‌نشده', 'فارغ / غير مسجل', 'Empty / Not set');
    if (val === undefined || val === null || val === '') return emptyText;

    if (field === 'gender') {
      return val === 'female' ? tr('زن', 'أنثى', 'Female') : tr('مرد', 'ذكر', 'Male');
    }
    if (field === 'isDeceased') {
      return val ? tr('درگذشته', 'متوفى', 'Deceased') : tr('در قید حیات', 'على قيد الحياة', 'Living');
    }
    if (field === 'isNotFromSpouse') {
      return val
        ? tr('بله (خارج از همسر فعلی)', 'نعم (خارج الزوج الحالي)', 'Yes (Outside current spouse)')
        : tr('خیر (فرزند مشترک با همسر)', 'لا (مشترك مع الزوج)', 'No (Common spouse)');
    }
    if (field === 'isRoot' || field === 'isFocalRoot' || typeof val === 'boolean') {
      return val ? tr('بله', 'نعم', 'Yes') : tr('خیر', 'لا', 'No');
    }
    if (field === 'birthCalendarType' || field === 'deathCalendarType') {
      if (val === 'qamari') return tr('قمری', 'قمري', 'Lunar Hijri');
      if (val === 'gregorian') return tr('میلادی', 'ميلادي', 'Gregorian');
      return tr('شمسی', 'شمسي', 'Solar Hijri');
    }
    if (field === 'fatherId' || field === 'motherId' || field === 'spouseId') {
      return resolveProposalMemberRefName(String(val), extraBatch);
    }
    if (field === 'spouseIds' || field === 'divorcedSpouseIds') {
      const arr = Array.isArray(val) ? val.filter(Boolean) : [];
      if (arr.length === 0) return emptyText;
      return arr.map((id: string) => resolveProposalMemberRefName(id, extraBatch)).join('، ');
    }
    if (field === 'avatar') {
      return val ? tr('دارای تصویر پروفایل', 'يحتوي على صورة شخصية', 'Has profile photo') : tr('بدون تصویر', 'بدون صورة', 'No photo');
    }
    if (field === 'documents') {
      const docs = Array.isArray(val) ? val : [];
      if (docs.length === 0) return tr('بدون سند', 'لا توجد وثائق', 'No documents');
      const titles = docs
        .slice(0, 3)
        .map((d: any) => (maskProtected ? tr('سند محفوظ', 'وثيقة محمية', 'Protected Doc') : d?.title || tr('سند', 'وثيقة', 'Document')))
        .join('، ');
      return `${toLocalizedDigits(docs.length)} ${tr('سند', 'وثائق', 'doc(s)')}${titles ? ` (${titles})` : ''}`;
    }
    if (field === 'audioMemories') {
      const audios = Array.isArray(val) ? val : [];
      return audios.length === 0
        ? tr('بدون خاطره صوتی', 'لا توجد ذكريات صوتية', 'No audio memories')
        : `${toLocalizedDigits(audios.length)} ${tr('فایل صوتی', 'ملفات صوتية', 'audio file(s)')}`;
    }
    if (field === 'videoMemories') {
      const videos = Array.isArray(val) ? val : [];
      if (videos.length === 0) return tr('بدون ویدیو', 'لا توجد مقاطع فيديو', 'No video memories');
      const titles = videos
        .slice(0, 3)
        .map((v: any) => (maskProtected ? tr('ویدیوی محفوظ', 'فيديو محمي', 'Protected Video') : v?.title || tr('ویدیو', 'فيديو', 'Video')))
        .join('، ');
      return `${toLocalizedDigits(videos.length)} ${tr('ویدیو', 'فيديو', 'video(s)')}${titles ? ` (${titles})` : ''}`;
    }

    if (maskProtected) {
      return tr('🔒 محفوظ (برای مشاهده رمز بانوان را وارد کنید)', '🔒 محمي (أدخل رمز السيدات للعرض)', '🔒 Protected (unlock female privacy to view)');
    }

    if (typeof val === 'object') {
      try {
        if (field === 'graveLocation') {
          const parts = [
            val.section ? `${tr('قطعه', 'قسم', 'Sec')}: ${val.section}` : '',
            val.row ? `${tr('ردیف', 'صف', 'Row')}: ${val.row}` : '',
            val.number ? `${tr('شماره', 'رقم', 'No')}: ${val.number}` : '',
            val.note || '',
          ].filter(Boolean);
          if (parts.length > 0) return parts.join(' • ');
        }
        return JSON.stringify(val);
      } catch {
        return String(val);
      }
    }

    return toLocalizedDigits(String(val));
  };

  const computeMemberDiffList = (
    prevObj: Record<string, any> | null | undefined,
    nextObj: Record<string, any> | null | undefined,
    maskProtected: boolean,
    extraBatch?: Record<string, FamilyMember>
  ) => {
    if (!nextObj || typeof nextObj !== 'object') return [];
    const base = prevObj && typeof prevObj === 'object' ? prevObj : {};
    const orderedPriorityKeys = [
      'firstName',
      'lastName',
      'officialName',
      'firstNameEn',
      'lastNameEn',
      'firstNameAr',
      'lastNameAr',
      'titlePrefix',
      'honorific',
      'gender',
      'fatherId',
      'motherId',
      'spouseIds',
      'spouseId',
      'divorcedSpouseIds',
      'isNotFromSpouse',
      'birthDate',
      'birthCalendarType',
      'birthPlace',
      'isDeceased',
      'deathDate',
      'deathCalendarType',
      'deathPlace',
      'burialPlace',
      'graveLocation',
      'graveSection',
      'graveRow',
      'graveNumber',
      'cemeteryPlot',
      'currentResidence',
      'occupation',
      'education',
      'clan',
      'phone',
      'email',
      'bio',
      'notes',
      'avatar',
      'documents',
      'audioMemories',
      'videoMemories',
    ];
    const omittedSet = new Set<string>(
      Array.isArray(nextObj._omittedMediaFields) ? nextObj._omittedMediaFields.map(String) : []
    );
    const ignoredKeys = new Set(['id', 'updatedAt', 'createdAt', '_omittedMediaFields']);
    const allKeys = Array.from(
      new Set([
        ...orderedPriorityKeys,
        ...Object.keys(base),
        ...Object.keys(nextObj),
      ])
    ).filter((k) => !ignoredKeys.has(k) && !omittedSet.has(k));

    // Skip redundant spouseId diff if spouseIds already captures the change unless spouseId itself specifically changed primary
    const spouseIdsPrevNorm = JSON.stringify(normalizeComparableVal('spouseIds', base.spouseIds ?? (base.spouseId ? [base.spouseId] : [])));
    const spouseIdsNextNorm = JSON.stringify(normalizeComparableVal('spouseIds', nextObj.spouseIds ?? (nextObj.spouseId ? [nextObj.spouseId] : [])));
    const spouseIdsChanged = spouseIdsPrevNorm !== spouseIdsNextNorm;

    const diffs: Array<{
      field: string;
      label: string;
      prevText: string;
      nextText: string;
      prevRaw: any;
      nextRaw: any;
      isAvatar: boolean;
    }> = [];

    for (const key of allKeys) {
      if (key === 'spouseId' && spouseIdsChanged) continue;
      const v1 = normalizeComparableVal(key, base[key]);
      const v2 = normalizeComparableVal(key, nextObj[key]);
      if (JSON.stringify(v1) === JSON.stringify(v2)) continue;

      diffs.push({
        field: key,
        label: getProposalFieldLabel(key),
        prevText: formatProposalFieldValue(key, base[key], maskProtected, extraBatch),
        nextText: formatProposalFieldValue(key, nextObj[key], maskProtected, extraBatch),
        prevRaw: base[key],
        nextRaw: nextObj[key],
        isAvatar: key === 'avatar',
      });
    }

    return diffs;
  };

  const resolveProposalAuthorInfo = (proposal: ChangeProposal) => {
    const noteText = proposal.clientNote || '';
    const noteRelMatch = noteText.match(/\[نسبت فرستنده\]:\s*([^\n]+)/);
    const notePhoneMatch = noteText.match(/\[تلفن فرستنده\]:\s*([^\n]+)/);
    const relation = (proposal.authorRelation || noteRelMatch?.[1] || '').trim();
    const phone = (proposal.authorPhone || notePhoneMatch?.[1] || '').trim();

    const linkedMember =
      proposal.authorMemberId && safeMembers[proposal.authorMemberId]
        ? safeMembers[proposal.authorMemberId]
        : null;
    if (linkedMember) {
      const mName = getSafeMemberName(linkedMember);
      const father = linkedMember.fatherId ? safeMembers[linkedMember.fatherId] : null;
      const fatherPart =
        father && !isMemberProtectedFemale(father)
          ? ` (${tr('فرزند', 'ابن/ابنة', 'Child of')} ${getLocalizedText(father.firstName || '', language)})`
          : '';
      return {
        name: `${mName}${fatherPart}`,
        memberId: linkedMember.id,
        relation,
        phone,
        isFromTree: true,
        isUnknown: false,
      };
    }
    const rawAuthor = (proposal.authorName || (proposal as any).submittedBy || '').trim();
    if (rawAuthor) {
      return { name: rawAuthor, memberId: null as string | null, relation, phone, isFromTree: false, isUnknown: false };
    }
    const noteMatch = noteText.match(/\[(?:نام فرستنده[^\]]*|فرستنده|ارسال‌کننده)\]:\s*([^\n]+)/);
    if (noteMatch && noteMatch[1].trim()) {
      return { name: noteMatch[1].trim(), memberId: null as string | null, relation, phone, isFromTree: false, isUnknown: false };
    }
    return {
      name: tr('نامشخص (ثبت‌نشده)', 'غير محدد', 'Unknown (Not Recorded)'),
      memberId: null as string | null,
      relation,
      phone,
      isFromTree: false,
      isUnknown: true,
    };
  };

  const analyzeProposalDetails = (proposal: ChangeProposal) => {
    const pData = proposal.proposedData as Record<string, any> | undefined;
    const prevData = proposal.previousData as Record<string, any> | undefined;
    const existingMember = proposal.memberId ? safeMembers[proposal.memberId] : undefined;
    const batch = proposal.batchUpdates && typeof proposal.batchUpdates === 'object' ? proposal.batchUpdates : undefined;

    const isProtectedTarget = Boolean(
      (pData && proposal.type !== 'settings' && proposal.type !== 'bulk' && isMemberProtectedFemale(pData as FamilyMember)) ||
      (prevData && proposal.type !== 'settings' && proposal.type !== 'bulk' && isMemberProtectedFemale(prevData as FamilyMember)) ||
      (existingMember && isMemberProtectedFemale(existingMember))
    );

    const maskValues = isProtectedTarget && !isPrivacyUnlocked;

    const displayName = isProtectedTarget
      ? getSafeMemberName((existingMember || pData || prevData) as FamilyMember)
      : proposal.memberName
      ? getLocalizedText(proposal.memberName, language)
      : pData && (pData as FamilyMember).firstName
      ? getSafeMemberName(pData as FamilyMember)
      : prevData && (prevData as FamilyMember).firstName
      ? getSafeMemberName(prevData as FamilyMember)
      : tr('نامشخص', 'غير معروف', 'Unknown');

    const baselinePrev = prevData || existingMember || null;

    const primaryDiffs =
      proposal.type === 'edit' && pData
        ? computeMemberDiffList(baselinePrev, pData, maskValues, batch)
        : [];

    const prevDocs: IdentityDocument[] = Array.isArray(baselinePrev?.documents) ? baselinePrev.documents : [];
    const nextDocs: IdentityDocument[] = Array.isArray(pData?.documents) ? pData.documents : [];
    const prevDocKeys = new Set(prevDocs.map((d) => d.id || `${d.title}::${d.url}`));
    const nextDocKeys = new Set(nextDocs.map((d) => d.id || `${d.title}::${d.url}`));
    const addedDocs = nextDocs.filter((d) => !prevDocKeys.has(d.id || `${d.title}::${d.url}`));
    const removedDocs = prevDocs.filter((d) => !nextDocKeys.has(d.id || `${d.title}::${d.url}`));

    const prevVideos: VideoMemory[] = Array.isArray(baselinePrev?.videoMemories) ? baselinePrev.videoMemories : [];
    const nextVideos: VideoMemory[] = Array.isArray(pData?.videoMemories) ? pData.videoMemories : [];
    const prevVideoKeys = new Set(prevVideos.map((v) => v.id || `${v.title}::${v.url}`));
    const nextVideoKeys = new Set(nextVideos.map((v) => v.id || `${v.title}::${v.url}`));
    const addedVideos = nextVideos.filter((v) => !prevVideoKeys.has(v.id || `${v.title}::${v.url}`));
    const removedVideos = prevVideos.filter((v) => !nextVideoKeys.has(v.id || `${v.title}::${v.url}`));

    const batchAffected: Array<{
      id: string;
      name: string;
      action: 'add' | 'edit';
      changedLabels: string[];
      diffs: ReturnType<typeof computeMemberDiffList>;
    }> = [];

    if (batch) {
      Object.entries(batch).forEach(([bId, bMember]) => {
        if (!bMember || typeof bMember !== 'object') return;
        const resolvedId = bMember.id || bId;
        // Skip primary member if it's already covered in edit/add primary card
        if (resolvedId === proposal.memberId && (proposal.type === 'edit' || proposal.type === 'add')) {
          return;
        }
        const existingRel = safeMembers[resolvedId];
        const bProtected = isMemberProtectedFemale(bMember) || (existingRel && isMemberProtectedFemale(existingRel));
        const bName = bProtected
          ? getSafeMemberName(existingRel || bMember)
          : getSafeMemberName(bMember);
        if (!existingRel) {
          batchAffected.push({
            id: resolvedId,
            name: bName,
            action: 'add',
            changedLabels: [tr('عضو جدید مرتبط', 'عضو جديد مرتبط', 'New linked member')],
            diffs: [],
          });
        } else {
          const relDiffs = computeMemberDiffList(existingRel, bMember, Boolean(bProtected && !isPrivacyUnlocked), batch);
          if (relDiffs.length > 0) {
            batchAffected.push({
              id: resolvedId,
              name: bName,
              action: 'edit',
              changedLabels: relDiffs.map((d) => d.label),
              diffs: relDiffs,
            });
          }
        }
      });
    }

    // For 'add', build non-empty summary fields
    const addFields: Array<{ field: string; label: string; valueText: string; isAvatar?: boolean; rawValue?: any }> = [];
    if (proposal.type === 'add' && pData) {
      const addOrder = [
        'firstName',
        'lastName',
        'officialName',
        'gender',
        'fatherId',
        'motherId',
        'spouseIds',
        'birthDate',
        'birthPlace',
        'isDeceased',
        'deathDate',
        'deathPlace',
        'burialPlace',
        'currentResidence',
        'occupation',
        'clan',
        'phone',
        'bio',
        'notes',
        'avatar',
        'documents',
        'videoMemories',
      ];
      for (const field of addOrder) {
        const val = pData[field];
        const empty =
          val === undefined ||
          val === null ||
          val === '' ||
          (Array.isArray(val) && val.length === 0);
        if (empty && field !== 'isDeceased') continue;
        addFields.push({
          field,
          label: getProposalFieldLabel(field),
          valueText: formatProposalFieldValue(field, val, maskValues, batch),
          isAvatar: field === 'avatar',
          rawValue: val,
        });
      }
    }

    // For 'bulk', analyze diff vs current safeMembers
    let bulkSummary: {
      added: FamilyMember[];
      edited: Array<{ member: FamilyMember; changedLabels: string[] }>;
      deleted: FamilyMember[];
    } | null = null;
    if (proposal.type === 'bulk' && pData && typeof pData === 'object') {
      const proposedMap = pData as Record<string, FamilyMember>;
      const added: FamilyMember[] = [];
      const edited: Array<{ member: FamilyMember; changedLabels: string[] }> = [];
      const deleted: FamilyMember[] = [];
      Object.entries(proposedMap).forEach(([id, mem]) => {
        if (!mem || typeof mem !== 'object') return;
        const cur = safeMembers[id];
        if (!cur) {
          added.push(mem);
        } else {
          const mDiffs = computeMemberDiffList(cur, mem, isMemberProtectedFemale(mem) && !isPrivacyUnlocked, proposedMap);
          if (mDiffs.length > 0) {
            edited.push({ member: mem, changedLabels: mDiffs.map((d) => d.label) });
          }
        }
      });
      Object.entries(safeMembers).forEach(([id, cur]) => {
        if (!proposedMap[id]) deleted.push(cur);
      });
      bulkSummary = { added, edited, deleted };
    }

    // For 'settings', compare keys cleanly
    const settingsDiffs: Array<{ key: string; label: string; prevText: string; nextText: string }> = [];
    if (proposal.type === 'settings' && pData && typeof pData === 'object') {
      Object.entries(pData).forEach(([key, val]) => {
        const prevVal = prevData?.[key];
        const formatSettingVal = (v: any): string => {
          if (v === undefined || v === null || v === '') return tr('نامشخص', 'غير محدد', 'Not specified');
          if (typeof v === 'boolean') return v ? tr('فعال', 'مفعّل', 'Enabled') : tr('غیرفعال', 'معطّل', 'Disabled');
          if (key === 'theme') return getThemeLabel(String(v), String(v));
          if (key === 'connectorStyle') {
            return v === 'bezier'
              ? tr('منحنی نرم', 'منحنية ناعمة', 'Curved')
              : v === 'rounded'
              ? tr('پله‌ای گوشه‌گرد', 'زوايا ناعمة', 'Rounded')
              : tr('مستقیم', 'مستقيمة', 'Straight');
          }
          if (key === 'treeOrientation') {
            return v === 'horizontal' ? tr('افقی', 'أفقي', 'Horizontal') : tr('عمودی', 'عمودي', 'Vertical');
          }
          if (key === 'cardScale') {
            return v === 'compact' ? tr('فشرده', 'مضغوط', 'Compact') : v === 'spacious' ? tr('بزرگ', 'كبير', 'Spacious') : tr('استاندارد', 'قياسي', 'Standard');
          }
          if (typeof v === 'object') {
            const entries = Object.entries(v).filter(([, sub]) => sub !== undefined);
            return entries.map(([sk, sv]) => `${sk}: ${String(sv)}`).join('، ') || JSON.stringify(v);
          }
          return toLocalizedDigits(String(v));
        };
        settingsDiffs.push({
          key,
          label: getProposalSettingLabel(key),
          prevText: prevVal !== undefined ? formatSettingVal(prevVal) : tr('تنظیم قبلی', 'الإعداد السابق', 'Previous'),
          nextText: formatSettingVal(val),
        });
      });
    }

    // Summary tags for compact Banner & Card header
    const summaryTags: string[] = [];
    if (proposal.type === 'edit') {
      primaryDiffs.forEach((d) => summaryTags.push(d.label));
      batchAffected.forEach((b) => summaryTags.push(`${b.name} (${b.changedLabels.join('، ')})`));
    } else if (proposal.type === 'add') {
      summaryTags.push(tr('افزودن عضو جدید', 'إضافة عضو جديد', 'New member'));
      if (batchAffected.length > 0) {
        summaryTags.push(`+${toLocalizedDigits(batchAffected.length)} ${tr('ارتباط فامیلی', 'روابط عائلية', 'linked relative(s)')}`);
      }
    } else if (proposal.type === 'delete') {
      summaryTags.push(tr('حذف عضو از شجره', 'حذف عضو من الشجرة', 'Delete member'));
    } else if (proposal.type === 'bulk' && bulkSummary) {
      if (bulkSummary.added.length) summaryTags.push(`+${toLocalizedDigits(bulkSummary.added.length)} ${tr('عضو جدید', 'جديد', 'added')}`);
      if (bulkSummary.edited.length) summaryTags.push(`${toLocalizedDigits(bulkSummary.edited.length)} ${tr('ویرایش', 'تعديل', 'edited')}`);
      if (bulkSummary.deleted.length) summaryTags.push(`-${toLocalizedDigits(bulkSummary.deleted.length)} ${tr('حذف', 'حذف', 'deleted')}`);
    } else if (proposal.type === 'settings') {
      settingsDiffs.forEach((s) => summaryTags.push(s.label));
    }

    return {
      isProtectedTarget,
      maskValues,
      displayName,
      existingMember,
      baselinePrev,
      pData,
      primaryDiffs,
      addedDocs,
      removedDocs,
      addedVideos,
      removedVideos,
      batchAffected,
      addFields,
      bulkSummary,
      settingsDiffs,
      summaryTags,
    };
  };

  // Shared Reunion settings & real attendee stats synced via Firestore / Server Relay
  const [reunionSettings, setReunionSettings] = useState<ReunionSettings>(DEFAULT_REUNION_SETTINGS);
  const [reunionAttendeesList, setReunionAttendeesList] = useState<ReunionAttendee[]>([]);

  useEffect(() => {
    const unsubSettings = subscribeToReunionSettings((nextSettings) => {
      setReunionSettings(nextSettings);
    });
    const unsubAttendees = subscribeToReunionAttendees((nextAttendees) => {
      setReunionAttendeesList(nextAttendees);
    });
    return () => {
      unsubSettings();
      unsubAttendees();
    };
  }, []);

  const reunionStats = useMemo(() => {
    const pending = reunionAttendeesList.filter((a) => a.status === 'pending').length;
    const approved = reunionAttendeesList.filter((a) => a.status === 'approved').length;
    return { total: reunionAttendeesList.length, pending, approved };
  }, [reunionAttendeesList]);

  // Documents management states
  const [selectedDocMemberId, setSelectedDocMemberId] = useState<string>('');
  const [isDocCaptureOpen, setIsDocCaptureOpen] = useState(false);

  // Hidden members management filters
  const [hiddenFilter, setHiddenFilter] = useState<'all' | 'hidden' | 'visible'>('hidden');
  const [hiddenSearchQuery, setHiddenSearchQuery] = useState('');

  // Cemetery manual map & PDF states & handlers
  const cemeteryMapFileInputRef = useRef<HTMLInputElement>(null);
  const [cemeteryUploadStatus, setCemeteryUploadStatus] = useState<{ type: 'info' | 'error' | 'success'; text: string } | null>(null);
  const [cemeteryMapRecord, setCemeteryMapRecord] = useState<CemeteryMapRecord | null>(null);
  const [cemeteryDirectUrlInput, setCemeteryDirectUrlInput] = useState<string>('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [localRec, cloudRec] = await Promise.all([
        loadCemeteryMapFromStorage().catch(() => null),
        loadCemeteryMapFromCloud().catch(() => null),
      ]);
      if (cancelled) return;

      if (cloudRec && cloudRec.url) {
        const localTime = localRec?.updatedAt ? new Date(localRec.updatedAt).getTime() : 0;
        const cloudTime = cloudRec.updatedAt ? new Date(cloudRec.updatedAt).getTime() : 0;
        if (!localRec || cloudTime >= localTime) {
          setCemeteryMapRecord(cloudRec);
          if (!cloudRec.url.startsWith('data:')) {
            setCemeteryDirectUrlInput(cloudRec.url);
          }
          await saveCemeteryMapToStorage(cloudRec, language).catch(() => {});
          return;
        }
      }

      if (localRec && localRec.url) {
        setCemeteryMapRecord(localRec);
        if (!localRec.url.startsWith('data:')) {
          setCemeteryDirectUrlInput(localRec.url);
        }
        // Auto-migrate existing local IndexedDB map/PDF to cloud so all users & devices receive it
        if (!cloudRec) {
          saveCemeteryMapToCloud(localRec).catch(() => {});
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleCemeteryMapFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const isPdfFile = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    setCemeteryUploadStatus({
      type: 'info',
      text: isPdfFile
        ? tr('در حال بارگذاری و همگام‌سازی ابری فایل PDF...', 'جارٍ رفع ومزامنة ملف PDF سحابياً...', 'Uploading and syncing PDF map to cloud...')
        : tr('در حال بهینه‌سازی و ذخیره تصویر نقشه...', 'جارٍ تحسين وحفظ صورة الخريطة...', 'Optimizing and saving map image...'),
    });

    const reader = new FileReader();

    if (isPdfFile) {
      reader.onload = async (uploadEvent) => {
        const dataUrl = uploadEvent.target?.result as string;
        if (dataUrl) {
          const updatedAt = new Date().toISOString();
          const fullRec: CemeteryMapRecord = {
            url: dataUrl,
            fileType: 'pdf',
            fileName: file.name,
            fileSizeBytes: file.size,
            fileSize: formatBytesToPersian(file.size, language),
            updatedAt,
          };
          await saveCemeteryMapToStorage(fullRec, language);
          setCemeteryMapRecord(fullRec);
          setCemeteryDirectUrlInput('');

          const cloudSynced = await saveCemeteryMapToCloud(fullRec);
          const markerUrl = dataUrl.length < 350000 ? dataUrl : '__CLOUD_CHUNKED_PDF__';
          const updated = { ...featuresVisibility, customCemeteryMapUrl: markerUrl };
          setFeaturesVisibility(updated);
          try {
            await saveFeaturesVisibilityToFirestore(updated);
          } catch {}

          setCemeteryUploadStatus({
            type: 'success',
            text: cloudSynced
              ? tr(
                  'فایل PDF نقشه آرامستان با موفقیت ذخیره و در فضای ابری برای همه دستگاه‌ها منتشر شد.',
                  'تم حفظ ملف PDF لخريطة المقبرة ومزامنته سحابياً لجميع الأجهزة بنجاح.',
                  'Cemetery map PDF saved and synced to cloud for all devices.'
                )
              : tr(
                  'فایل PDF در حافظه محلی مرورگر ذخیره شد (همگام‌سازی ابری با خطا مواجه شد).',
                  'تم حفظ ملف PDF محلياً في المتصفح (تعذرت المزامنة السحابية).',
                  'PDF saved locally (cloud sync warning).'
                ),
          });
          setTimeout(() => setCemeteryUploadStatus(null), 4000);
        }
      };
      reader.readAsDataURL(file);
      e.target.value = '';
      return;
    }

    reader.onload = (uploadEvent) => {
      const dataUrl = uploadEvent.target?.result as string;
      if (dataUrl) {
        const img = new Image();
        img.onload = async () => {
          let targetWidth = img.width;
          let targetHeight = img.height;
          const maxDim = 2400;
          if (targetWidth > maxDim || targetHeight > maxDim) {
            if (targetWidth > targetHeight) {
              targetHeight = Math.round((targetHeight * maxDim) / targetWidth);
              targetWidth = maxDim;
            } else {
              targetWidth = Math.round((targetWidth * maxDim) / targetHeight);
              targetHeight = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = targetWidth;
          canvas.height = targetHeight;
          const ctx = canvas.getContext('2d');
          let finalUrl = dataUrl;
          if (ctx) {
            ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
            finalUrl = canvas.toDataURL('image/jpeg', 0.86);
          }
          const updatedAt = new Date().toISOString();
          const fullRec: CemeteryMapRecord = {
            url: finalUrl,
            fileType: 'image',
            fileName: file.name,
            fileSizeBytes: file.size,
            fileSize: formatBytesToPersian(file.size, language),
            updatedAt,
          };
          await saveCemeteryMapToStorage(fullRec, language);
          setCemeteryMapRecord(fullRec);
          setCemeteryDirectUrlInput('');
          await saveCemeteryMapToCloud(fullRec).catch(() => false);

          const updated = {
            ...featuresVisibility,
            customCemeteryMapUrl: finalUrl.length < 350000 ? finalUrl : '__CLOUD_CHUNKED_IMG__',
          };
          setFeaturesVisibility(updated);
          try {
            await saveFeaturesVisibilityToFirestore(updated);
          } catch {}
          setCemeteryUploadStatus({
            type: 'success',
            text: tr('تصویر نقشه با موفقیت بارگذاری و همگام‌سازی گردید.', 'تم رفع ومزامنة صورة الخريطة بنجاح.', 'Map image uploaded and synced successfully.'),
          });
          setTimeout(() => setCemeteryUploadStatus(null), 3500);
        };
        img.onerror = async () => {
          const fullRec: CemeteryMapRecord = {
            url: dataUrl,
            fileType: 'image',
            fileName: file.name,
            fileSizeBytes: file.size,
            fileSize: formatBytesToPersian(file.size, language),
            updatedAt: new Date().toISOString(),
          };
          await saveCemeteryMapToStorage(fullRec, language);
          setCemeteryMapRecord(fullRec);
          await saveCemeteryMapToCloud(fullRec).catch(() => false);
          const updated = {
            ...featuresVisibility,
            customCemeteryMapUrl: dataUrl.length < 350000 ? dataUrl : '__CLOUD_CHUNKED_IMG__',
          };
          await handleBatchUpdateFeaturesVisibility(updated);
          setCemeteryUploadStatus({
            type: 'success',
            text: tr('فایل ذخیره شد.', 'تم حفظ الملف.', 'File saved.'),
          });
          setTimeout(() => setCemeteryUploadStatus(null), 3500);
        };
        img.src = dataUrl;
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSaveCemeteryDirectUrl = async () => {
    if (!cemeteryDirectUrlInput.trim()) {
      setCemeteryUploadStatus({
        type: 'error',
        text: tr('لطفاً نشانی معتبر اینترنتی فایل نقشه را وارد کنید.', 'يرجى إدخال رابط إنترنت صالح لملف الخريطة.', 'Please enter a valid URL for the map file.'),
      });
      setTimeout(() => setCemeteryUploadStatus(null), 3500);
      return;
    }
    const trimmed = cemeteryDirectUrlInput.trim();
    const isPdfType = isPdf(trimmed);
    const rec: CemeteryMapRecord = {
      url: trimmed,
      fileType: isPdfType ? 'pdf' : 'image',
      fileName: isPdfType ? 'cemetery-map.pdf' : 'cemetery-map.jpg',
      updatedAt: new Date().toISOString(),
    };
    await saveCemeteryMapToStorage(rec, language);
    setCemeteryMapRecord(rec);
    await saveCemeteryMapToCloud(rec).catch(() => false);
    const updated = { ...featuresVisibility, customCemeteryMapUrl: trimmed };
    try {
      localStorage.setItem('shajareh_custom_cemetery_map_url', trimmed);
    } catch {}
    await handleBatchUpdateFeaturesVisibility(updated);
    setCemeteryUploadStatus({
      type: 'success',
      text: tr('نشانی اینترنتی نقشه با موفقیت ذخیره شد.', 'تم حفظ رابط الخريطة بنجاح.', 'Map URL saved successfully.'),
    });
    setTimeout(() => setCemeteryUploadStatus(null), 3500);
  };

  const executeDeleteCemeteryMap = async () => {
    setConfirmDeleteCemeteryMap(false);
    setCemeteryMapRecord(null);
    setCemeteryDirectUrlInput('');
    await clearCemeteryMapFromStorage();
    await deleteCemeteryMapFromCloud().catch(() => false);
    const updated = { ...featuresVisibility, customCemeteryMapUrl: '' };
    try {
      localStorage.removeItem('shajareh_custom_cemetery_map_url');
    } catch {}
    await handleBatchUpdateFeaturesVisibility(updated);
    setCemeteryUploadStatus({
      type: 'success',
      text: tr('نقشه آرامستان حذف شد.', 'تم حذف خريطة المقبرة.', 'Cemetery map deleted.'),
    });
    setTimeout(() => setCemeteryUploadStatus(null), 3500);
  };

  // Master Features Visibility State (always kept synchronized with App.tsx / Cloud Firestore)
  const [featuresVisibility, setFeaturesVisibility] = useState<FeaturesVisibilityConfig>(() => {
    if (propFeaturesVisibility) return { ...DEFAULT_FEATURES_VISIBILITY, ...propFeaturesVisibility };
    try {
      const stored = localStorage.getItem('shajareh_features_visibility_v1');
      if (stored) return { ...DEFAULT_FEATURES_VISIBILITY, ...JSON.parse(stored) };
    } catch {}
    return DEFAULT_FEATURES_VISIBILITY;
  });

  useEffect(() => {
    if (propFeaturesVisibility) {
      setFeaturesVisibility({ ...DEFAULT_FEATURES_VISIBILITY, ...propFeaturesVisibility });
    }
  }, [propFeaturesVisibility]);

  const handleBatchUpdateFeaturesVisibility = async (next: FeaturesVisibilityConfig) => {
    setFeaturesVisibility(next);
    try {
      localStorage.setItem('shajareh_features_visibility_v1', JSON.stringify(next));
    } catch {}
    if (onUpdateFeaturesVisibility) onUpdateFeaturesVisibility(next);
    await saveFeaturesVisibilityToFirestore(next).catch(() => false);
  };

  const handleToggleFeature = (key: keyof FeaturesVisibilityConfig) => {
    const defaultVal = DEFAULT_FEATURES_VISIBILITY[key];
    const currentVal = featuresVisibility[key] !== undefined ? Boolean(featuresVisibility[key]) : Boolean(defaultVal);
    void handleBatchUpdateFeaturesVisibility({
      ...featuresVisibility,
      [key]: !currentVal,
    });
  };

  // Font Selection State (prefer prop-synced global state from App.tsx)
  const [localFont, setLocalFont] = useState<PersianFont>(() => {
    try {
      const saved = localStorage.getItem('shajareh_font_family') as PersianFont;
      if (saved && ['vazirmatn', 'yekan', 'shabnam', 'nastaliq'].includes(saved)) {
        return saved;
      }
    } catch {}
    return 'vazirmatn';
  });
  const currentFont = propCurrentFont ?? localFont;

  const handleSelectFont = (fontId: PersianFont) => {
    setLocalFont(fontId);
    if (propOnSelectFont) {
      propOnSelectFont(fontId);
      return;
    }
    applyFontToDom(fontId);
    try {
      localStorage.setItem('shajareh_font_family', fontId);
    } catch {}
  };

  // Quran Session Management in Admin Settings
  const [adminQuranSession, setAdminQuranSession] = useState<QuranGatheringSession>(DEFAULT_QURAN_SESSION);
  const [adminVolunteers, setAdminVolunteers] = useState<QuranHostVolunteer[]>([]);
  const [adminQuranReports, setAdminQuranReports] = useState<QuranSessionReportRecord[]>([]);
  const lastAdminReconciledSigRef = useRef<string>('');
  const [quranSaveStatus, setQuranSaveStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [whatsappCopied, setWhatsappCopied] = useState(false);

  useEffect(() => {
    const unsubSession = subscribeToQuranSession((sess) => {
      if (sess) setAdminQuranSession(sess);
    });
    const unsubVolunteers = subscribeToQuranVolunteerHosts((volunteers) => {
      if (Array.isArray(volunteers)) setAdminVolunteers(volunteers);
    });
    const unsubReports = subscribeToQuranSessionReports((reports) => {
      if (Array.isArray(reports)) setAdminQuranReports(reports);
    });
    return () => {
      unsubSession();
      unsubVolunteers();
      unsubReports();
    };
  }, []);

  useEffect(() => {
    if (adminQuranReports.length === 0) return;
    const { session: reconciled, changed } = reconcileQuranSessionWithArchive(adminQuranSession, adminQuranReports);
    if (!changed) return;
    const sig = `${reconciled.sessionNumber}-${reconciled.startPage}-${reconciled.endPage}-${reconciled.hostName}`;
    setAdminQuranSession(reconciled);
    if (lastAdminReconciledSigRef.current !== sig) {
      lastAdminReconciledSigRef.current = sig;
      saveQuranSessionToFirestore(reconciled).catch(() => {});
    }
  }, [adminQuranSession, adminQuranReports]);

  const adminKhatmProgress = useMemo(
    () => getCombinedKhatmProgress(adminQuranSession, adminQuranReports),
    [adminQuranSession, adminQuranReports]
  );

  const handleSaveQuranAdminConfig = async (sessionToSave?: QuranGatheringSession) => {
    const target = sessionToSave || adminQuranSession;
    try {
      const safeStart = Math.min(Math.max(Number(target.startPage) || 1, 1), 604);
      const pace = computeArchivePacePages(adminQuranReports);
      const safeEnd =
        target.endPage && target.endPage >= safeStart && target.endPage <= 604
          ? target.endPage
          : Math.min(604, safeStart + pace - 1);
      const safeNext = safeEnd >= 604 ? 1 : safeEnd + 1;
      const shouldConfirmHost = isMeaningfulHostName(target.hostName) && target.hostStatus !== 'rejected';
      const nowIso = new Date().toISOString();

      const updated: QuranGatheringSession = {
        ...target,
        startPage: safeStart,
        endPage: safeEnd,
        nextWeekStartPage: safeNext,
        currentJuz: getJuzByPage(safeStart),
        surahName: target.surahName?.trim() || `سوره مبارکه ${getSurahByPage(safeStart).name}`,
        isHostConfirmed: shouldConfirmHost ? true : Boolean(target.isHostConfirmed),
        hostStatus: shouldConfirmHost ? 'confirmed' : target.hostStatus || 'pending',
        hostConfirmedAt: shouldConfirmHost ? target.hostConfirmedAt || nowIso : target.hostConfirmedAt || '',
        hostRejectionReason: shouldConfirmHost ? '' : target.hostRejectionReason || '',
        updatedAt: nowIso,
      };
      setAdminQuranSession(updated);
      await saveQuranSessionToFirestore(updated);
      setQuranSaveStatus({
        type: 'success',
        text: tr(
          'تنظیمات محفل قرآن با موفقیت ذخیره و در سراسر سامانه اعمال گردید.',
          'تم حفظ إعدادات حلقة القرآن وتطبيقها في جميع أنحاء المنصة بنجاح.',
          'Quran gathering settings saved and applied across the platform.'
        ),
      });
      setTimeout(() => setQuranSaveStatus(null), 4000);
    } catch (err: any) {
      setQuranSaveStatus({
        type: 'error',
        text: `${tr('خطا در ذخیره:', 'خطأ في الحفظ:', 'Save error:')} ${err?.message || tr('مشکل اتصال', 'مشكلة في الاتصال', 'Connection error')}`,
      });
    }
  };

  // Host Approval / Rejection Handlers
  const handleApproveHost = () => {
    const updated: QuranGatheringSession = {
      ...adminQuranSession,
      isHostConfirmed: true,
      hostStatus: 'confirmed',
      hostConfirmedAt: new Date().toISOString(),
      hostRejectionReason: '',
    };
    handleSaveQuranAdminConfig(updated);
  };

  const handleRejectHost = async (reason?: string) => {
    const finalReason =
      (reason || '').trim() ||
      tr('رد شده توسط مدیریت / عدم امکان برگزاری', 'مرفوض من الإدارة / تعذر الاستضافة', 'Declined by administration / unavailable');
    const updated: QuranGatheringSession = {
      ...adminQuranSession,
      isHostConfirmed: false,
      hostStatus: 'rejected',
      hostConfirmedAt: '',
      hostRejectionReason: finalReason,
    };
    handleSaveQuranAdminConfig(updated);

    const hostMemberId = (adminQuranSession.hostMemberId || '').trim();
    const hostName = (adminQuranSession.hostName || '').trim();
    const hostPhone = (adminQuranSession.hostPhone || '').trim();

    const matchingVolunteers = adminVolunteers.filter((v) => {
      const matchId = Boolean(hostMemberId && v.memberId && v.memberId === hostMemberId);
      const matchPhone = Boolean(hostPhone && v.phone && v.phone.replace(/\D/g, '') === hostPhone.replace(/\D/g, ''));
      const matchName = Boolean(
        hostName &&
        v.name &&
        (hostName.includes(v.name.trim()) || v.name.trim().includes(hostName) || hostName === v.name)
      );
      return matchId || matchPhone || matchName;
    });

    for (const mv of matchingVolunteers) {
      await deleteQuranVolunteerHost(mv.id);
    }
    if (matchingVolunteers.length > 0) {
      const removedIds = new Set(matchingVolunteers.map((m) => m.id));
      setAdminVolunteers((prev) => prev.filter((v) => !removedIds.has(v.id)));
      setQuranSaveStatus({
        type: 'error',
        text: tr(
          'میزبان رد شد و درخواست وی از صف داوطلبان میزبانی نیز حذف گردید.',
          'تم رفض المضيف وحذف طلبه من قائمة المتطوعين للاستضافة.',
          'Host declined and removed from the volunteer host queue.'
        ),
      });
    } else {
      setQuranSaveStatus({
        type: 'error',
        text: tr('میزبان جلسه رد شد.', 'تم رفض مضيف الجلسة.', 'Session host declined.'),
      });
    }
    setTimeout(() => setQuranSaveStatus(null), 4500);
  };

  const handleResetHostToPending = () => {
    const updated: QuranGatheringSession = {
      ...adminQuranSession,
      isHostConfirmed: false,
      hostStatus: 'pending',
      hostConfirmedAt: '',
      hostRejectionReason: '',
    };
    handleSaveQuranAdminConfig(updated);
  };

  const handleSelectHostFromTree = (m: FamilyMember) => {
    const fullName = getQuranMemberOptionWithHonorific(m);
    const updated = buildSyncedHostSessionPatch(
      adminQuranSession,
      {
        name: fullName,
        memberId: m.id,
        phone: m.phone || adminQuranSession.hostPhone || '',
        location: m.currentResidence || m.birthPlace ? (m.currentResidence || m.birthPlace || '').trim() : adminQuranSession.location,
      },
      adminQuranReports
    );
    setAdminQuranSession(updated);
    handleSaveQuranAdminConfig(updated);
  };

  // Volunteer Host Approval / Rejection Handlers
  const handleApproveVolunteerAsHost = async (v: QuranHostVolunteer) => {
    const suggestedParts = v.suggestedDate ? v.suggestedDate.split('-') : [];
    const normalizedVolunteerName = getQuranMemberHonorificLabel(v.name, v.memberId) || v.name;
    const updated = buildSyncedHostSessionPatch(
      adminQuranSession,
      {
        name: normalizedVolunteerName,
        memberId: v.memberId || '',
        phone: v.phone || '',
        location: v.location || adminQuranSession.location,
        dateStr: suggestedParts[0]?.trim() || adminQuranSession.dateStr,
        timeStr: suggestedParts.length > 1 ? suggestedParts.slice(1).join('-').trim() : adminQuranSession.timeStr,
      },
      adminQuranReports
    );
    const updatedVolunteer: QuranHostVolunteer = {
      ...v,
      status: 'confirmed',
      rejectionReason: '',
    };
    await saveQuranVolunteerHost(updatedVolunteer);
    setAdminQuranSession(updated);
    handleSaveQuranAdminConfig(updated);
  };

  const handleRejectVolunteerHost = async (v: QuranHostVolunteer, reason?: string) => {
    const finalReason =
      (reason || '').trim() ||
      tr('رد شده توسط مدیریت و حذف از صف', 'مرفوض من الإدارة ومحذوف من القائمة', 'Declined by admin and removed from queue');
    void finalReason;
    await deleteQuranVolunteerHost(v.id);
    setAdminVolunteers((prev) => prev.filter((item) => item.id !== v.id));
    setQuranSaveStatus({
      type: 'error',
      text: tr(
        `درخواست میزبانی «${getQuranMemberHonorificLabel(v.name, v.memberId)}» رد شد و با موفقیت از صف داوطلبان میزبانی حذف گردید.`,
        `تم رفض طلب الاستضافة من «${getQuranMemberHonorificLabel(v.name, v.memberId)}» وحذفه من قائمة المتطوعين.`,
        `Hosting request from "${getQuranMemberHonorificLabel(v.name, v.memberId)}" declined and removed from the queue.`
      ),
    });
    setTimeout(() => setQuranSaveStatus(null), 4500);
  };

  const executeDeleteVolunteerHost = async (v: QuranHostVolunteer) => {
    await deleteQuranVolunteerHost(v.id);
    setAdminVolunteers((prev) => prev.filter((item) => item.id !== v.id));
    setQuranSaveStatus({
      type: 'error',
      text: tr(
        `داوطلب «${getQuranMemberHonorificLabel(v.name, v.memberId)}» از صف داوطلبان حذف شد.`,
        `تم حذف المتطوع «${getQuranMemberHonorificLabel(v.name, v.memberId)}» من القائمة.`,
        `Volunteer "${getQuranMemberHonorificLabel(v.name, v.memberId)}" removed from queue.`
      ),
    });
    setTimeout(() => setQuranSaveStatus(null), 4000);
  };

  const handleResetVolunteerHost = async (v: QuranHostVolunteer) => {
    const updatedVolunteer: QuranHostVolunteer = {
      ...v,
      status: 'pending',
      rejectionReason: '',
    };
    await saveQuranVolunteerHost(updatedVolunteer);
  };

  // Attendees Approval / Rejection Handlers
  const handleApproveAttendee = (pId: string) => {
    const updatedParticipants = (adminQuranSession.participants || []).map((p) => {
      if (p.id === pId) {
        return {
          ...p,
          isConfirmed: true,
          status: 'confirmed' as const,
          confirmedAt: new Date().toISOString(),
          rejectionReason: '',
        };
      }
      return p;
    });
    const updated: QuranGatheringSession = {
      ...adminQuranSession,
      participants: updatedParticipants,
    };
    handleSaveQuranAdminConfig(updated);
  };

  const handleRejectAttendee = (pId: string, reason?: string) => {
    const finalReason =
      (reason || '').trim() ||
      tr('رد شده توسط مدیریت', 'مرفوض من الإدارة', 'Declined by administration');
    const updatedParticipants = (adminQuranSession.participants || []).map((p) => {
      if (p.id === pId) {
        return {
          ...p,
          isConfirmed: false,
          status: 'rejected' as const,
          confirmedAt: '',
          rejectionReason: finalReason,
        };
      }
      return p;
    });
    const updated: QuranGatheringSession = {
      ...adminQuranSession,
      participants: updatedParticipants,
    };
    handleSaveQuranAdminConfig(updated);
  };

  const handleResetAttendeeToPending = (pId: string) => {
    const updatedParticipants = (adminQuranSession.participants || []).map((p) => {
      if (p.id === pId) {
        return {
          ...p,
          isConfirmed: false,
          status: 'pending' as const,
          confirmedAt: '',
          rejectionReason: '',
        };
      }
      return p;
    });
    const updated: QuranGatheringSession = {
      ...adminQuranSession,
      participants: updatedParticipants,
    };
    handleSaveQuranAdminConfig(updated);
  };

  const handleApproveAllAttendees = () => {
    const updatedParticipants = (adminQuranSession.participants || []).map((p) => ({
      ...p,
      isConfirmed: true,
      status: 'confirmed' as const,
      confirmedAt: p.confirmedAt || new Date().toISOString(),
      rejectionReason: '',
    }));
    const updated: QuranGatheringSession = {
      ...adminQuranSession,
      participants: updatedParticipants,
    };
    handleSaveQuranAdminConfig(updated);
  };

  const handleRejectPendingAttendees = (reason?: string) => {
    const finalReason =
      reason ||
      tr('تکمیل ظرفیت جلسه / عدم تایید مدیریت', 'اكتمال سعة الجلسة / لم تتم الموافقة', 'Session full / not confirmed');
    const updatedParticipants = (adminQuranSession.participants || []).map((p) => {
      const isPending = !p.isConfirmed && (!p.status || p.status === 'pending');
      if (isPending) {
        return {
          ...p,
          isConfirmed: false,
          status: 'rejected' as const,
          confirmedAt: '',
          rejectionReason: finalReason,
        };
      }
      return p;
    });
    const updated: QuranGatheringSession = {
      ...adminQuranSession,
      participants: updatedParticipants,
    };
    handleSaveQuranAdminConfig(updated);
  };

  const executeRemoveAttendee = (pId: string) => {
    const updatedParticipants = (adminQuranSession.participants || []).filter((p) => p.id !== pId);
    const updated: QuranGatheringSession = {
      ...adminQuranSession,
      participants: updatedParticipants,
    };
    handleSaveQuranAdminConfig(updated);
  };

  const handleAddManualAttendee = (payload: {
    name: string;
    father: string;
    guests: number;
    phone: string;
    targetWeek: string;
  }) => {
    if (!payload.name.trim()) return;
    const finalName = payload.father.trim()
      ? `${payload.name.trim()} (${tr('فرزند', 'ابن/ابنة', 'Child of')} ${payload.father.trim()})`
      : payload.name.trim();

    const targetWeekLabel =
      payload.targetWeek === 'current'
        ? tr('جلسه همین هفته', 'جلسة هذا الأسبوع', 'This Week’s Session')
        : payload.targetWeek === 'next_week'
        ? tr('هفته آینده (جلسه بعدی)', 'الأسبوع القادم (الجلسة التالية)', 'Next Week')
        : payload.targetWeek === '2_weeks'
        ? tr('۲ هفته بعد', 'بعد أسبوعين', 'In 2 Weeks')
        : payload.targetWeek === '3_weeks'
        ? tr('۳ هفته بعد', 'بعد ٣ أسابيع', 'In 3 Weeks')
        : tr('۴ هفته بعد', 'بعد ٤ أسابيع', 'In 4 Weeks');

    const newP: QuranGatheringParticipant = {
      id: `p-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      name: finalName,
      guestCount: Math.max(1, Number(payload.guests) || 1),
      phone: payload.phone.trim() || '',
      note: '',
      registeredAt: new Date().toISOString(),
      isConfirmed: true,
      status: 'confirmed',
      confirmedAt: new Date().toISOString(),
      rejectionReason: '',
      targetWeek: payload.targetWeek,
      targetWeekLabel: targetWeekLabel,
    };

    const currentList = Array.isArray(adminQuranSession.participants)
      ? adminQuranSession.participants.filter((p) => !isDummyParticipant(p))
      : [];
    const updatedParticipants = [newP, ...currentList];
    const updated: QuranGatheringSession = {
      ...adminQuranSession,
      participants: updatedParticipants,
      totalAttended: Math.max(updatedParticipants.length, (adminQuranSession.totalAttended || 0) + newP.guestCount),
    };
    handleSaveQuranAdminConfig(updated);
  };

  const handleStartPageChange = (newPage: number) => {
    const safePage = Math.min(Math.max(Number(newPage) || 1, 1), 604);
    const pace = computeArchivePacePages(adminQuranReports);
    const nextEnd = Math.min(safePage + pace - 1, 604);
    const surah = getSurahByPage(safePage);
    const juz = getJuzByPage(safePage);
    const updated: QuranGatheringSession = {
      ...adminQuranSession,
      startPage: safePage,
      endPage: nextEnd,
      nextWeekStartPage: nextEnd >= 604 ? 1 : nextEnd + 1,
      surahName: `سوره مبارکه ${surah.name}`,
      currentJuz: juz,
    };
    setAdminQuranSession(updated);
  };

  const handleCopyWhatsAppInvitation = () => {
    const hostLabel = getQuranMemberHonorificLabel(adminQuranSession.hostName, adminQuranSession.hostMemberId);
    const locationLabel = getLocalizedText(adminQuranSession.location, language);
    const dateLabel = getLocalizedText(adminQuranSession.dateStr, language);
    const timeLabel = getLocalizedText(adminQuranSession.timeStr, language);
    const surahRaw =
      adminQuranSession.surahName ||
      (adminQuranSession.startPage ? `سوره مبارکه ${getSurahByPage(adminQuranSession.startPage).name}` : '');
    const surahLabel = getLocalizedText(surahRaw, language);
    const endPg = adminQuranSession.endPage || Math.min(604, adminQuranSession.startPage + computeArchivePacePages(adminQuranReports) - 1);
    const confirmedLine = adminQuranSession.isHostConfirmed
      ? ` ✅ (${tr('تایید شده', 'مؤكد', 'Confirmed')})`
      : '';
    const recitersLabel = adminQuranSession.reciters ? getLocalizedText(adminQuranSession.reciters, language) : '';
    const refreshmentsLabel = adminQuranSession.refreshmentsNote
      ? getLocalizedText(adminQuranSession.refreshmentsNote, language)
      : '';

    const text =
      language === 'en'
        ? `📖 *Seddiqi Karian Family Weekly Quran Gathering Invitation*\n\n🔹 *Session:* #${toLocalizedDigits(adminQuranSession.sessionNumber)}\n👤 *Host:* ${hostLabel}${confirmedLine}\n📍 *Location:* ${locationLabel}\n📅 *Date:* ${dateLabel}\n⏰ *Time:* ${timeLabel}\n\n📖 *Recitation Schedule:*\n• Juz: ${toLocalizedDigits(adminQuranSession.currentJuz || 1)}\n• Surah: ${surahLabel}\n• Pages: ${toLocalizedDigits(adminQuranSession.startPage)} to ${toLocalizedDigits(endPg)} (Uthman Taha)\n• Khatm Progress: ${toLocalizedDigits(adminKhatmProgress.completedPages)}/604 (${toLocalizedDigits(adminKhatmProgress.percent)}%)\n${recitersLabel ? `🎙 *Reciters:* ${recitersLabel}\n` : ''}${refreshmentsLabel ? `☕ *Refreshments & Program:* ${refreshmentsLabel}\n` : ''}👥 *Confirmed Attendees:* ${toLocalizedDigits((adminQuranSession.participants || []).length)}\n\nAll relatives, Sadaat, and elders of Karian are warmly invited to join this blessed gathering.\n✨ *Seddiqi Family Tree Platform*`
        : language === 'ar'
        ? `📖 *دعوة حلقة التلاوة الأسبوعية للقرآن الكريم لعائلة الصديقي في كاريان*\n\n🔹 *الجلسة رقم:* ${toLocalizedDigits(adminQuranSession.sessionNumber)}\n👤 *المضيف:* ${hostLabel}${confirmedLine}\n📍 *المكان:* ${locationLabel}\n📅 *التاريخ:* ${dateLabel}\n⏰ *الوقت:* ${timeLabel}\n\n📖 *برنامج التلاوة:*\n• الجزء المبارك: ${toLocalizedDigits(adminQuranSession.currentJuz || 1)}\n• السورة: ${surahLabel}\n• الصفحات: من ${toLocalizedDigits(adminQuranSession.startPage)} إلى ${toLocalizedDigits(endPg)} (عثمان طه)\n• تقدم الختمة: ${toLocalizedDigits(adminKhatmProgress.completedPages)} من ٦٠٤ (${toLocalizedDigits(adminKhatmProgress.percent)}٪)\n${recitersLabel ? `🎙 *القراء الكرام:* ${recitersLabel}\n` : ''}${refreshmentsLabel ? `☕ *الضيافة والبرنامج:* ${refreshmentsLabel}\n` : ''}👥 *عدد الحاضرين المسجلين:* ${toLocalizedDigits((adminQuranSession.participants || []).length)} شخصاً\n\nندعو جميع الأقارب والسادة والمشايخ الكرام لحضور هذا المجلس المبارك وصلة الرحم.\n✨ *منصة شجرة عائلة الصديقي في كاريان*`
        : `📖 *دعوتنامه محفل نورانی و هفتگی قرآن‌کریم خاندان بزرگ صدیقی کاریان*\n\n🔹 *جلسه شماره:* ${toLocalizedDigits(adminQuranSession.sessionNumber)}\n👤 *میزبان جلسه:* ${hostLabel}${confirmedLine}\n📍 *مکان برگزاری:* ${locationLabel}\n📅 *زمان:* ${dateLabel}\n⏰ *ساعت:* ${timeLabel}\n\n📖 *برنامه تلاوت کلام‌الله مجید:*\n• جزء مبارک: ${toLocalizedDigits(adminQuranSession.currentJuz || 1)}\n• سوره: ${surahLabel}\n• صفحه شروع: صفحه ${toLocalizedDigits(adminQuranSession.startPage)} الی ${toLocalizedDigits(endPg)} (عثمان طه)\n• پیشرفت ختم قرآن: ${toLocalizedDigits(adminKhatmProgress.completedPages)} از ۶۰۴ صفحه (${toLocalizedDigits(adminKhatmProgress.percent)}٪)\n${recitersLabel ? `🎙 *قاریان محترم:* ${recitersLabel}\n` : ''}${refreshmentsLabel ? `☕ *پذیرایی و برنامه:* ${refreshmentsLabel}\n` : ''}👥 *تعداد برادران اعلام حضور کرده:* ${toLocalizedDigits((adminQuranSession.participants || []).length)} نفر\n\nاز تمامی خویشاوندان، سادات و مشایخ محترم کاریان جهت حضور در این مجلس نورانی و تجدید صله رحم دعوت به‌عمل می‌آید.\n✨ *شجره‌نامه و سامانه خاندان صدیقی کاریان*`;

    navigator.clipboard.writeText(text);
    setWhatsappCopied(true);
    setTimeout(() => setWhatsappCopied(false), 3000);
  };

  const executeAdvanceToNextSession = async () => {
    const { session: base } = reconcileQuranSessionWithArchive(adminQuranSession, adminQuranReports);
    const pace = computeArchivePacePages(adminQuranReports);
    const currentStart = Math.min(Math.max(Number(base.startPage) || 1, 1), 604);
    const currentEnd = Math.min(604, Math.max(currentStart, Number(base.endPage) || currentStart + pace - 1));
    const nextStart = currentEnd >= 604 ? 1 : currentEnd + 1;
    const nextEnd = Math.min(604, nextStart + pace - 1);
    const surah = getSurahByPage(nextStart);
    const juz = getJuzByPage(nextStart);

    if (isMeaningfulHostName(base.hostName)) {
      const confirmedVolunteers = adminVolunteers.filter((v) => {
        if (v.status !== 'confirmed') return false;
        const matchId = Boolean(base.hostMemberId && v.memberId && v.memberId === base.hostMemberId);
        const matchName = Boolean(
          v.name &&
          base.hostName &&
          (base.hostName.includes(v.name.trim()) || v.name.trim().includes(base.hostName))
        );
        return matchId || matchName;
      });
      for (const mv of confirmedVolunteers) {
        await saveQuranVolunteerHost({ ...mv, status: 'completed' }).catch(() => {});
      }

      const alreadyArchived = adminQuranReports.some((r) => r.sessionNumber === base.sessionNumber);
      if (!alreadyArchived) {
        const confirmedSum = (base.participants || [])
          .filter((p) => p.status === 'confirmed' || (p.isConfirmed && p.status !== 'rejected'))
          .reduce((sum, p) => sum + Math.max(1, Number(p.guestCount) || 1), 0);
        const nowIso = new Date().toISOString();
        const autoReport: QuranSessionReportRecord = {
          id: `qr-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          sessionNumber: base.sessionNumber,
          dateStr: base.dateStr || '',
          hostName: getQuranMemberHonorificLabel(base.hostName, base.hostMemberId) || base.hostName,
          hostMemberId: base.hostMemberId || '',
          location: base.location || '',
          totalAttended: Math.max(1, confirmedSum || base.totalAttended || 1),
          oldestParticipant: '',
          oldestMemberId: '',
          youngestParticipant: '',
          youngestMemberId: '',
          startPage: currentStart,
          endPage: currentEnd,
          summary: (base.hostReportNotes || '').trim(),
          isHistoricalEntry: false,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        await saveQuranSessionReport(autoReport).catch(() => {});
      }
    }

    const updated: QuranGatheringSession = {
      ...base,
      sessionNumber: (base.sessionNumber || 1) + 1,
      title: `محفل نورانی قرآن کریم خاندان - جلسه ${(base.sessionNumber || 1) + 1}`,
      hostName: '',
      hostMemberId: '',
      hostPhone: '',
      location: '',
      dateStr: '',
      timeStr: '',
      startPage: nextStart,
      endPage: nextEnd,
      nextWeekStartPage: nextEnd >= 604 ? 1 : nextEnd + 1,
      surahName: `سوره مبارکه ${surah.name}`,
      currentJuz: juz,
      isHostConfirmed: false,
      hostStatus: 'pending',
      hostConfirmedAt: '',
      hostRejectionReason: '',
      participants: [],
      isFinished: false,
      totalAttended: 0,
      hostReportNotes: '',
      updatedAt: new Date().toISOString(),
    };
    setAdminQuranSession(updated);
    handleSaveQuranAdminConfig(updated);
  };

  const safePendingProposals = Array.isArray(pendingProposals)
    ? pendingProposals.filter((p): p is ChangeProposal => Boolean(p && typeof p === 'object'))
    : [];
  const safeProposalsHistory = Array.isArray(proposalsHistory)
    ? proposalsHistory.filter((p): p is ChangeProposal => Boolean(p && typeof p === 'object'))
    : [];
  const hiddenSet = hiddenMemberIds instanceof Set ? hiddenMemberIds : new Set<string>();
  const hiddenCount = hiddenSet.size;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = password.trim();
    const res = await verifySectionPasscode('admin_login', trimmed);
    if (res.valid && (res.role === 'super' || res.role === 'editor')) {
      onAuthenticate(true, res.role);
      setError('');
    } else {
      setError(
        tr(
          'رمز عبور وارد شده نادرست است. لطفاً مجدداً تلاش کنید.',
          'كلمة المرور غير صحيحة. يرجى المحاولة مرة أخرى.',
          'Incorrect password. Please try again.'
        )
      );
    }
  };

  const membersList = Object.values(safeMembers).filter((m): m is FamilyMember => Boolean(m && typeof m === 'object' && m.id));
  const totalDocsCount = membersList.reduce((acc, m) => acc + (Array.isArray(m?.documents) ? m.documents.length : 0), 0);

  const hiddenMembersFiltered = useMemo(() => {
    try {
      const query = (hiddenSearchQuery || '').trim();
      return membersList.filter((m) => {
        if (!m) return false;
        const isHidden = hiddenSet.has(m.id);
        if (hiddenFilter === 'hidden' && !isHidden) return false;
        if (hiddenFilter === 'visible' && isHidden) return false;

        if (query) {
          if (isMemberProtectedFemale(m)) return false;
          return matchesMemberLocalizedQuery(m, query, safeMembers);
        }
        return true;
      });
    } catch {
      return [];
    }
  }, [membersList, hiddenSet, hiddenFilter, hiddenSearchQuery, safeMembers, isPrivacyUnlocked]);

  if (!isAuthenticated) {
    return (
      <div dir={dir} className="flex-1 bg-natural-bg flex items-center justify-center p-4" id="admin-login-container">
        <div className="bg-white border border-natural-border p-8 rounded-2xl shadow-xl max-w-md w-full text-center space-y-6 animate-in fade-in zoom-in-95 duration-300">
          <div className="w-16 h-16 bg-primary/10 text-primary rounded-2xl flex items-center justify-center mx-auto shadow-sm">
            <Lock className="w-8 h-8" />
          </div>
          <div className="space-y-2">
            <h3 className="text-lg font-black text-natural-dark">
              {tr('ورود به بخش مدیریت', 'الدخول إلى لوحة الإدارة', 'Sign In to Admin Panel')}
            </h3>
            <p className="text-xs text-natural-sub">
              {tr(
                'جهت اضافه کردن اعضا و دسترسی به تنظیمات مدیریتی، رمز عبور را وارد کنید.',
                'أدخل كلمة المرور لإضافة الأعضاء والوصول إلى إعدادات الإدارة.',
                'Enter the admin password to add members and access management settings.'
              )}
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div className={`space-y-1.5 ${isRtl ? 'text-right' : 'text-left'}`}>
              <label className="text-xs font-bold text-natural-sub block">
                {tr('رمز عبور مدیریت', 'كلمة مرور الإدارة', 'Admin Password')}
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setError('');
                }}
                placeholder="••••"
                autoComplete="current-password"
                className={`w-full px-4 py-2.5 border rounded-xl text-center font-mono tracking-widest text-sm bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-all text-natural-dark ${error ? 'border-rose-500' : 'border-natural-border'}`}
              />
              {error && (
                <p className="text-xs text-rose-500 font-bold mt-1.5 text-center">{error}</p>
              )}
            </div>

            <button
              type="submit"
              className="w-full py-2.5 bg-primary hover:bg-primary-hover text-white rounded-xl text-sm font-bold shadow-md transition-all active:scale-95 cursor-pointer"
            >
              {tr('تایید و ورود', 'تأكيد ودخول', 'Verify & Sign In')}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div
      dir={dir}
      className={`flex-1 bg-natural-bg overflow-y-auto min-h-0 flex flex-col h-full ${isRtl ? 'text-right' : 'text-left'} p-3 sm:p-6 overscroll-y-contain touch-pan-y`}
      style={{ WebkitOverflowScrolling: 'touch' }}
      id="admin-dashboard"
    >
      <div className="max-w-5xl mx-auto w-full flex flex-col space-y-4 sm:space-y-6 pb-28 sm:pb-12">

        {/* Dashboard Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-4 sm:p-5 rounded-2xl border border-natural-border/80 shadow-sm shrink-0">
          <div>
            <div className="flex items-center gap-2 mb-1 justify-start">
              <ShieldCheck className="w-5 h-5 text-primary" />
              <h2 className="text-base sm:text-lg font-black text-natural-dark">
                {tr('پنل مدیریت اعضا (ثبت، ویرایش و پشتیبان‌گیری)', 'لوحة إدارة الأعضاء (التسجيل والتعديل والنسخ الاحتياطي)', 'Member Management Panel (Records, Edits & Backups)')}
              </h2>
            </div>
            <p className="text-xs text-natural-sub">
              {tr('مدیریت، ثبت اعضای جدید، مرکز پشتیبان‌گیری و پیکربندی شجره‌نامه', 'إدارة وتسجيل الأعضاء الجدد ومركز النسخ الاحتياطي وإعدادات الشجرة', 'Manage records, add new members, configure settings, and export backups')}
            </p>

            {/* Active Role Indicator */}
            <div className="flex items-center gap-2 mt-2 flex-wrap">
              {isSuperAdmin ? (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-500/10 text-amber-900 border border-amber-300 rounded-xl text-xs font-black">
                  <ShieldCheck className="w-4 h-4 text-amber-600" />
                  <span>{tr('سطح دسترسی: مدیر ارشد (ثبت، ویرایش و کلیه تنظیمات)', 'مستوى الصلاحية: مدير أعلى (التسجيل والتعديل وكافة الإعدادات)', 'Access Level: Super Admin (Full Records & Settings)')}</span>
                </div>
              ) : (
                <div className="inline-flex items-center gap-2 flex-wrap">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-sky-50 text-sky-900 border border-sky-200 rounded-xl text-xs font-black">
                    <Edit className="w-3.5 h-3.5 text-sky-600" />
                    <span>{tr('سطح دسترسی: ثبت و ویرایش اطلاعات', 'مستوى الصلاحية: تسجيل وتعديل البيانات', 'Access Level: Data Editor')}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsUpgradeModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-xl text-xs font-extrabold cursor-pointer transition-all active:scale-95 shadow-2xs"
                    title={tr('ارتقا به دسترسی کامل تنظیمات با رمز مدیر ارشد', 'الترقية إلى صلاحية الإعدادات الكاملة بكلمة مرور المدير الأعلى', 'Upgrade to full settings with Super Admin password')}
                  >
                    <Lock className="w-3.5 h-3.5 text-amber-700" />
                    <span>{tr('ارتقا به تنظیمات کلی', 'الترقية إلى الإعدادات العامة', 'Upgrade to Full Settings')}</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 self-stretch sm:self-auto justify-end flex-wrap">
            {onOneClickPublish && (
              <button
                type="button"
                onClick={onOneClickPublish}
                className="min-h-[44px] px-4 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-700 hover:to-teal-800 text-white rounded-xl text-xs font-black flex items-center gap-2 shadow-md active:scale-95 transition-all justify-center cursor-pointer border border-emerald-500/30 flex-1 sm:flex-none"
                title={tr('انتشار و همگام‌سازی مستقیم کلیه اعضا و تغییرات در سرور ابری تنها با یک کلیک', 'نشر ومزامنة جميع الأعضاء والتغييرات مباشرة في السحابة بنقرة واحدة', 'Publish and sync all members and changes to cloud with one click')}
                id="btn-one-click-publish-header"
              >
                <Sparkles className="w-4 h-4 text-emerald-200" />
                <span>{tr('انتشار با یک کلیک', 'نشر بنقرة واحدة', 'One-Click Publish')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onAuthenticate(false)}
              className="min-h-[44px] px-3.5 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-2xs active:scale-95 flex-1 sm:flex-none"
              title={tr('خروج از بخش مدیریت و قفل مجدد', 'تسجيل الخروج من الإدارة وإعادة القفل', 'Sign out and lock Admin panel')}
            >
              <Lock className="w-4 h-4 text-rose-600" />
              <span>{tr('خروج / قفل مدیریت', 'خروج / قفل الإدارة', 'Sign Out / Lock')}</span>
            </button>

            <button
              type="button"
              onClick={onAddMember}
              className="min-h-[44px] px-4 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-xl text-xs font-black flex items-center gap-2 shadow-md active:scale-95 transition-all justify-center cursor-pointer w-full sm:w-auto"
            >
              <UserPlus className="w-4 h-4" />
              <span>{tr('افزودن عضو جدید', 'إضافة عضو جديد', 'Add New Member')}</span>
            </button>
          </div>
        </div>

        {/* Pending Proposals Alert Banner for Admin */}
        {pendingProposals.length > 0 && (
          <div className="bg-gradient-to-r from-amber-500 via-amber-600 to-amber-700 text-white p-4 rounded-2xl shadow-md space-y-3 shrink-0">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-white/20 rounded-xl text-white shrink-0">
                  <Bell className="w-6 h-6" />
                </div>
                <div className={isRtl ? 'text-right' : 'text-left'}>
                  <h4 className="text-sm font-black flex items-center gap-2 flex-wrap">
                    <span>{tr('تغییرات جدید پیشنهادی کاربران در انتظار تأیید شماست', 'تغييرات جديدة مقترحة من المستخدمين بانتظار موافقتك', 'Pending User Edit Proposals Awaiting Review')}</span>
                    <span className="px-2 py-0.5 bg-white text-amber-900 rounded-full text-xs font-mono font-black tabular-nums">
                      {toLocalizedDigits(String(pendingProposals.length))} {tr('درخواست', 'طلب', 'requests')}
                    </span>
                  </h4>
                  <p className="text-xs text-amber-100 mt-0.5 leading-relaxed">
                    {tr(
                      'کاربران تغییراتی انجام داده‌اند که فعلاً فقط روی صفحه خودشان نمایش داده می‌شود. آیا این تغییرات در شجره‌نامه اصلی سراسری اعمال شود یا نه؟',
                      'أجرى المستخدمون تعديلات تظهر حالياً في شاشتهم فقط. هل تريد اعتماد هذه التعديلات في الشجرة الرئيسية العامة؟',
                      'Users submitted changes currently visible only on their device. Approve to publish them to the shared family tree.'
                    )}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 flex-wrap w-full sm:w-auto justify-end">
                {onApproveAllProposals && (
                  <button
                    type="button"
                    onClick={onApproveAllProposals}
                    className="min-h-[44px] px-4 py-2.5 bg-emerald-900 hover:bg-emerald-950 text-white font-black rounded-xl text-xs transition-all cursor-pointer shadow-md active:scale-95 flex items-center justify-center gap-1.5 border border-emerald-400/30 flex-1 sm:flex-none"
                    id="btn-approve-all-banner"
                  >
                    <Check className="w-4 h-4 text-emerald-300" />
                    <span>
                      {tr(
                        `تأیید و انتشار یک‌کلیکی تمامی (${toLocalizedDigits(String(pendingProposals.length))}) درخواست`,
                        `اعتماد ونشر جميع (${toLocalizedDigits(String(pendingProposals.length))}) الطلبات بنقرة واحدة`,
                        `Approve & Publish All (${toLocalizedDigits(String(pendingProposals.length))})`
                      )}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setAdminSubTab('proposals')}
                  className="min-h-[44px] px-3.5 py-2.5 bg-white hover:bg-amber-50 text-amber-950 font-black rounded-xl text-xs transition-all cursor-pointer shadow-sm active:scale-95"
                >
                  {tr('بررسی تک‌تک', 'مراجعة فردية', 'Review Individually')}
                </button>
              </div>
            </div>

            {/* Compact Summary Preview of What Changed inside Each Pending Proposal */}
            <div className="bg-amber-950/25 border border-white/20 rounded-xl p-2.5 space-y-1.5">
              {pendingProposals.slice(0, 4).map((prop) => {
                const info = analyzeProposalDetails(prop);
                const typeBadgeText =
                  prop.type === 'add'
                    ? tr('افزودن', 'إضافة', 'Add')
                    : prop.type === 'edit'
                    ? tr('ویرایش', 'تعديل', 'Edit')
                    : prop.type === 'delete'
                    ? tr('حذف', 'حذف', 'Delete')
                    : prop.type === 'bulk'
                    ? tr('دسته‌جمعی', 'جماعي', 'Bulk')
                    : tr('تنظیمات', 'إعدادات', 'Settings');
                const changeSnippet =
                  info.summaryTags.length > 0
                    ? info.summaryTags.slice(0, 5).join('، ') + (info.summaryTags.length > 5 ? '…' : '')
                    : prop.clientNote
                    ? prop.clientNote.split('\n')[0]
                    : tr('بررسی جزئیات تغییر', 'مراجعة تفاصيل التعديل', 'Review change details');
                return (
                  <button
                    key={`banner_prop_${prop.id}`}
                    type="button"
                    onClick={() => setAdminSubTab('proposals')}
                    className={`w-full flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 transition-colors text-[11px] cursor-pointer ${isRtl ? 'text-right' : 'text-left'}`}
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-wrap">
                      <span className="px-1.5 py-0.5 rounded bg-white text-amber-950 font-black text-[10px] shrink-0">
                        {typeBadgeText}
                      </span>
                      <span className="font-black text-white truncate">{info.displayName}</span>
                      <span className="text-amber-100/90 font-bold truncate">
                        — {tr('مورد تغییر:', 'التغيير:', 'Changed:')} {changeSnippet}
                      </span>
                    </div>
                    {(() => {
                      const sender = resolveProposalAuthorInfo(prop);
                      return (
                        <span className="text-[10px] text-amber-100 font-bold shrink-0 bg-white/10 px-2 py-0.5 rounded-md">
                          {tr('درخواست‌دهنده:', 'مقدم الطلب:', 'By:')} {sender.name}
                        </span>
                      );
                    })()}
                  </button>
                );
              })}
              {pendingProposals.length > 4 && (
                <div className="text-[10.5px] text-amber-100 font-bold px-2">
                  {tr(
                    `و ${toLocalizedDigits(String(pendingProposals.length - 4))} مورد دیگر (برای مشاهده کامل روی «بررسی تک‌تک» بزنید)`,
                    `و ${toLocalizedDigits(String(pendingProposals.length - 4))} طلبات أخرى`,
                    `and ${toLocalizedDigits(String(pendingProposals.length - 4))} more (click "Review Individually")`
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Mobile Quick Section Switcher (< lg screens) */}
        <div className="lg:hidden sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md p-3 rounded-2xl border border-natural-border dark:border-slate-800 shadow-md shrink-0 space-y-1.5" id="mobile-admin-section-picker">
          <div className="flex items-center justify-between text-[11px] font-bold text-natural-sub dark:text-slate-400">
            <span>{tr('بخش فعال پنل مدیریت:', 'القسم النشط في لوحة الإدارة:', 'Active Admin Section:')}</span>
            <span className="text-primary font-black tabular-nums">
              {adminSubTab === 'health' && tr('آمار و سلامت داده‌ها', 'الإحصاءات وسلامة البيانات', 'Stats & Data Health')}
              {adminSubTab === 'proposals' && `${tr('پیشنهادات', 'المقترحات', 'Proposals')} (${toLocalizedDigits(String(pendingProposals.length))})`}
              {adminSubTab === 'audit' && tr('تاریخچه تغییرات', 'سجل التغييرات', 'Audit Log')}
              {adminSubTab === 'live_tree' && tr('پیش‌نمایش زنده', 'المعاينة الحية', 'Live Tree Preview')}
              {adminSubTab === 'members' && `${tr('اعضا', 'الأعضاء', 'Members')} (${toLocalizedDigits(String(membersList.length))})`}
              {adminSubTab === 'documents' && tr('اسناد و مدارک', 'الوثائق والمستندات', 'Documents Archive')}
              {adminSubTab === 'cemetery_map' && tr('نقشه و فایل آرامستان (عکس / PDF)', 'خريطة وملف المقبرة (صورة / PDF)', 'Cemetery Map & PDF')}
              {adminSubTab === 'hidden' && tr('اعضای مخفی', 'الأعضاء المخفيون', 'Hidden Members')}
              {adminSubTab === 'visits' && tr('آمار بازدید', 'إحصاءات الزيارات', 'Visit Analytics')}
              {adminSubTab === 'seo' && tr('گزارش SEO', 'تقرير تحسين محركات البحث', 'SEO Report')}
              {adminSubTab === 'settings' && tr('پشتیبان‌گیری، امکانات و تنظیمات', 'النسخ الاحتياطي والميزات والإعدادات', 'Backups, Features & Settings')}
            </span>
          </div>
          <div className="relative">
            <select
              value={adminSubTab}
              onChange={(e) => {
                const val = e.target.value as any;
                setAdminSubTab(val);
                if (val === 'live_tree' && !livePreviewMemberId && membersList.length > 0) {
                  const focalId = findRashidSeddiqiFocalMember(members);
                  const focal = (focalId && members[focalId]) || membersList[0];
                  if (focal) {
                    setLivePreviewMemberId(focal.id);
                    setLiveDraftMember({ ...focal });
                    setLiveSpouseError('');
                  }
                }
              }}
              className={`w-full min-h-[44px] appearance-none bg-natural-footer/50 dark:bg-slate-800 border border-natural-border dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-xs font-black text-natural-dark dark:text-white focus:outline-none focus:ring-2 focus:ring-primary ${isRtl ? 'pl-9' : 'pr-9'} cursor-pointer`}
              id="select-mobile-admin-subtab"
            >
              <option value="health">📊 {tr('آمار وقایع، روابط و سلامت داده‌ها', 'إحصاءات الأحداث والروابط وسلامة البيانات', 'Events, Links & Data Health')}</option>
              <option value="proposals">🔔 {tr('درخواست‌های تغییر و ویرایش‌های کاربران', 'طلبات التعديل المقترحة من المستخدمين', 'User Edit Proposals')} ({toLocalizedDigits(String(pendingProposals.length))})</option>
              <option value="audit">📜 {tr('تاریخچه تغییرات تأیید شده (Audit Log)', 'سجل التغييرات المعتمدة (Audit Log)', 'Approved Changes Audit Log')} ({toLocalizedDigits(String(proposalsHistory.length))})</option>
              <option value="live_tree">🌿 {tr('پیش‌نمایش زنده درختواره (Live Preview)', 'المعاينة الحية للشجرة (Live Preview)', 'Live Tree Schematic Preview')}</option>
              <option value="members">👥 {tr('لیست اعضای فامیل', 'قائمة أفراد العائلة', 'Family Members List')} ({toLocalizedDigits(String(membersList.length))})</option>
              <option value="documents">📁 {tr('اسناد هویتی، سندهای قدیمی، وقف‌نامه و گواهی‌ها', 'وثائق الهوية والمستندات القديمة والأوقاف والشهادات', 'Identity Documents, Deeds & Certificates')}</option>
              <option value="cemetery_map">🗺️ {tr('نقشه و فایل آرامستان (عکس / PDF)', 'خريطة وملف المقبرة (صورة / PDF)', 'Cemetery Map & PDF File')}</option>
              <option value="hidden">👁️ {tr('اعضای مخفی شجره‌نامه', 'الأعضاء المخفيون في الشجرة', 'Hidden Tree Members')} ({toLocalizedDigits(String(hiddenCount))})</option>
              <option value="visits">📈 {tr('آمار بازدیدها (روزانه، ماهانه و سالیانه)', 'إحصاءات الزيارات (يومية وشهرية وسنوية)', 'Visit Analytics (Daily, Monthly, Yearly)')}</option>
              <option value="seo">🌐 {tr('گزارش SEO و سئوی گوگل', 'تقرير تحسين محركات البحث (SEO)', 'SEO & Search Indexing Report')}</option>
              <option value="settings">⚙️ {tr('پشتیبان‌گیری، امکانات و تنظیمات سامانه', 'النسخ الاحتياطي والميزات وإعدادات المنصة', 'Backups, Features & Platform Settings')} {!isSuperAdmin ? tr('(🔒 مختص مدیر ارشد)', '(🔒 للمدير الأعلى فقط)', '(🔒 Super Admin Only)') : ''}</option>
            </select>
            <ChevronDown className={`w-4 h-4 text-natural-sub ${isRtl ? 'left-3' : 'right-3'} absolute top-1/2 -translate-y-1/2 pointer-events-none`} />
          </div>
        </div>

        {/* Desktop Sub-Tabs Navigation (Hidden on mobile where sticky selector handles navigation cleanly) */}
        <div className="hidden lg:flex lg:flex-wrap items-center gap-1.5 py-2 px-2 bg-white/95 dark:bg-slate-900/95 rounded-2xl border border-natural-border dark:border-slate-800 shadow-2xs shrink-0">
          <button
            type="button"
            onClick={() => setAdminSubTab('health')}
            className={`shrink-0 flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
              adminSubTab === 'health'
                ? 'bg-emerald-700 text-white shadow-xs'
                : 'text-natural-sub dark:text-slate-300 hover:text-natural-dark dark:hover:text-white hover:bg-natural-footer/50 dark:hover:bg-slate-800'
            }`}
          >
            <Activity className="w-4 h-4" />
            <span>{tr('آمار وقایع، روابط و سلامت داده‌ها', 'إحصاءات الأحداث والروابط وسلامة البيانات', 'Stats & Data Health')}</span>
          </button>

          <button
            type="button"
            onClick={() => setAdminSubTab('proposals')}
            className={`shrink-0 flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer tabular-nums ${
              adminSubTab === 'proposals'
                ? 'bg-amber-600 text-white shadow-xs'
                : 'text-natural-sub dark:text-slate-300 hover:text-natural-dark dark:hover:text-white hover:bg-natural-footer/50 dark:hover:bg-slate-800'
            }`}
          >
            <Bell className="w-4 h-4" />
            <span>{tr('درخواست‌های تغییر کاربران', 'طلبات تعديل المستخدمين', 'User Proposals')}</span>
            <span
              className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono font-black ${
                pendingProposals.length > 0
                  ? adminSubTab === 'proposals'
                    ? 'bg-white/25 text-white'
                    : 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-200'
                  : 'bg-black/5 dark:bg-white/10'
              }`}
            >
              {toLocalizedDigits(String(pendingProposals.length))}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setAdminSubTab('audit')}
            className={`shrink-0 flex items-center justify-center gap-2 px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
              adminSubTab === 'audit'
                ? 'bg-indigo-800 text-white shadow-xs'
                : 'text-natural-sub hover:text-natural-dark hover:bg-natural-footer/50'
            }`}
            id="tab-btn-audit-log"
          >
            <History className="w-4 h-4 text-indigo-400" />
            <span>{tr('تاریخچه تغییرات تأیید شده (Audit Log)', 'سجل التغييرات المعتمدة (Audit Log)', 'Audit Log')} ({toLocalizedDigits(String(proposalsHistory.length))})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setAdminSubTab('live_tree');
              if (!livePreviewMemberId && membersList.length > 0) {
                const focalId = findRashidSeddiqiFocalMember(members);
                const focal = (focalId && members[focalId]) || membersList[0];
                if (focal) {
                  setLivePreviewMemberId(focal.id);
                  setLiveDraftMember({ ...focal });
                  setLiveSpouseError('');
                }
              }
            }}
            className={`shrink-0 flex items-center justify-center gap-2 px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
              adminSubTab === 'live_tree'
                ? 'bg-amber-600 text-white shadow-xs'
                : 'text-natural-sub hover:text-natural-dark hover:bg-natural-footer/50'
            }`}
            id="tab-btn-live-tree"
          >
            <GitBranch className="w-4 h-4 text-amber-200" />
            <span>{tr('پیش‌نمایش زنده درختواره (Live Preview)', 'المعاينة الحية للشجرة (Live Preview)', 'Live Tree Preview')}</span>
          </button>

          <button
            type="button"
            onClick={() => setAdminSubTab('members')}
            className={`shrink-0 flex items-center justify-center gap-2 px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
              adminSubTab === 'members'
                ? 'bg-primary text-white shadow-xs'
                : 'text-natural-sub hover:text-natural-dark hover:bg-natural-footer/50'
            }`}
          >
            <List className="w-4 h-4" />
            <span>{tr('لیست اعضای فامیل', 'قائمة أفراد العائلة', 'Members List')} ({toLocalizedDigits(String(membersList.length))})</span>
          </button>

          <button
            type="button"
            onClick={() => setAdminSubTab('documents')}
            className={`shrink-0 flex items-center justify-center gap-2 px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
              adminSubTab === 'documents'
                ? 'bg-primary text-white shadow-xs'
                : 'text-natural-sub hover:text-natural-dark hover:bg-natural-footer/50'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>{tr('ثبت اسناد و مدارک هویتی', 'توثيق المستندات والهويات', 'Identity Documents')} ({toLocalizedDigits(String(totalDocsCount))})</span>
          </button>

          <button
            type="button"
            onClick={() => setAdminSubTab('cemetery_map')}
            className={`shrink-0 flex items-center justify-center gap-2 px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
              adminSubTab === 'cemetery_map'
                ? 'bg-amber-600 text-white shadow-xs'
                : 'text-natural-sub hover:text-natural-dark hover:bg-natural-footer/50'
            }`}
            id="tab-btn-cemetery-map"
          >
            <MapPin className="w-4 h-4 text-amber-300" />
            <span>{tr('نقشه و فایل آرامستان (عکس / PDF)', 'خريطة وملف المقبرة (صورة / PDF)', 'Cemetery Map (Image / PDF)')}</span>
          </button>

          <button
            type="button"
            onClick={() => setAdminSubTab('hidden')}
            className={`shrink-0 flex items-center justify-center gap-2 px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
              adminSubTab === 'hidden'
                ? 'bg-primary text-white shadow-xs'
                : 'text-natural-sub hover:text-natural-dark hover:bg-natural-footer/50'
            }`}
          >
            <EyeOff className="w-4 h-4" />
            <span>{tr('اعضای مخفی شجره‌نامه', 'الأعضاء المخفيون في الشجرة', 'Hidden Members')} ({toLocalizedDigits(String(hiddenCount))})</span>
          </button>

          <button
            type="button"
            onClick={() => setAdminSubTab('visits')}
            className={`shrink-0 flex items-center justify-center gap-2 px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
              adminSubTab === 'visits'
                ? 'bg-primary text-white shadow-xs'
                : 'text-natural-sub hover:text-natural-dark hover:bg-natural-footer/50'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            <span>{tr('آمار بازدیدها (روزانه، ماهانه و سالیانه)', 'إحصاءات الزيارات (يومية وشهرية وسنوية)', 'Visit Analytics')}</span>
          </button>

          <button
            type="button"
            onClick={() => setAdminSubTab('seo')}
            className={`shrink-0 flex items-center justify-center gap-2 px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
              adminSubTab === 'seo'
                ? 'bg-emerald-800 text-white shadow-xs'
                : 'text-natural-sub hover:text-natural-dark hover:bg-natural-footer/50'
            }`}
          >
            <Globe className="w-4 h-4" />
            <span>{tr('گزارش SEO و سئوی گوگل', 'تقرير تحسين محركات البحث (SEO)', 'SEO Report')}</span>
          </button>

          <button
            type="button"
            onClick={() => setAdminSubTab('settings')}
            className={`shrink-0 flex items-center justify-center gap-2 px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
              adminSubTab === 'settings'
                ? 'bg-primary text-white shadow-xs'
                : 'text-natural-sub hover:text-natural-dark hover:bg-natural-footer/50'
            }`}
          >
            <Settings className="w-4 h-4" />
            <span>{tr('پشتیبان‌گیری، امکانات و تنظیمات', 'النسخ الاحتياطي والميزات والإعدادات', 'Backups, Features & Settings')}</span>
            {!isSuperAdmin && (
              <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-900 border border-amber-300 font-extrabold flex items-center gap-1">
                <Lock className="w-3 h-3 text-amber-700" />
                <span>{tr('مختص مدیر ارشد', 'للمدير الأعلى فقط', 'Super Admin')}</span>
              </span>
            )}
          </button>
        </div>

        {/* Tab Content: Data Health Charts & Real-time Stats */}
        {adminSubTab === 'health' && (
          <div className="flex-1 min-h-0 bg-natural-footer/10 border border-natural-border/80 rounded-2xl p-3 sm:p-5 shadow-xs overflow-visible lg:overflow-y-auto space-y-4">
            <ErrorBoundary fallbackTitle={tr('خطا در بارگذاری نمودارهای سلامت داده‌ها', 'خطأ في تحميل مخططات سلامة البيانات', 'Error loading data health charts')}>
              <AdminHealthCharts
                members={safeMembers}
                pendingProposals={safePendingProposals}
                allProposals={safeProposalsHistory}
                onSelectMember={onSelectMember}
                onPrintPDF={onPrintPDF}
              />
            </ErrorBoundary>
          </div>
        )}

        {/* Tab Content: Proposals List */}
        {adminSubTab === 'proposals' && (
          <div className="flex-1 min-h-0 bg-white border border-natural-border/80 rounded-2xl p-3 sm:p-5 shadow-sm space-y-4 overflow-visible lg:overflow-y-auto">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-natural-border pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-amber-100 text-amber-900 rounded-xl">
                  <Bell className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-natural-dark">
                    {tr('مدیریت درخواست‌های تغییر و ویرایش‌های کاربران', 'إدارة طلبات التعديل المقترحة من المستخدمين', 'Manage User Edit Proposals')}
                  </h3>
                  <p className="text-xs text-natural-sub">
                    {tr(
                      'تغییرات توسط کاربران ثبت شده و پس از تأیید شما در شجره‌نامه اصلی قرار می‌گیرد.',
                      'تم إرسال هذه التغييرات من قبل المستخدمين وستُدرج في الشجرة الرئيسية بعد موافقتك.',
                      'Changes submitted by visitors are held here until approved for the main family tree.'
                    )}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {onRefreshProposals && (
                  <button
                    type="button"
                    onClick={handleManualRefreshProposals}
                    disabled={isRefreshingProposals}
                    className="px-3 py-2 bg-amber-50 hover:bg-amber-100 text-amber-950 border border-amber-300 font-black rounded-xl text-xs transition-all cursor-pointer shadow-2xs active:scale-95 flex items-center gap-1.5 disabled:opacity-60"
                    id="btn-refresh-proposals-tab"
                    title={tr('بررسی درخواست‌های جدید از سرور ابری', 'فحص الطلبات الجديدة من السحابة', 'Check server for new user proposals')}
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingProposals ? 'animate-spin' : ''}`} />
                    <span>{tr('بروزرسانی درخواست‌ها', 'تحديث الطلبات', 'Refresh Requests')}</span>
                  </button>
                )}

                {onApproveAllProposals && pendingProposals.length > 0 && (
                  <button
                    type="button"
                    onClick={onApproveAllProposals}
                    className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-black rounded-xl text-xs transition-all cursor-pointer shadow-sm active:scale-95 flex items-center gap-1.5"
                    id="btn-approve-all-tab"
                  >
                    <Check className="w-4 h-4 text-emerald-200" />
                    <span>{tr('تأیید و انتشار یک‌کلیکی همه درخواست‌ها', 'اعتماد ونشر جميع الطلبات بنقرة واحدة', 'Approve & Publish All Proposals')}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setShowProposalsDiagnostics((prev) => !prev)}
                  className={`px-3 py-2 border rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 ${
                    showProposalsDiagnostics
                      ? 'bg-sky-700 text-white border-sky-700 shadow-2xs'
                      : 'bg-sky-50 hover:bg-sky-100 text-sky-900 border-sky-200 dark:bg-sky-950/40 dark:text-sky-200 dark:border-sky-800'
                  }`}
                  id="btn-toggle-proposals-diagnostics"
                >
                  <Activity className="w-3.5 h-3.5" />
                  <span>{tr('عیب‌یابی و وضعیت صف', 'تشخيص المزامنة والصف', 'Sync & Queue Diagnostics')}</span>
                </button>

                <span className="text-xs font-black px-3 py-1 bg-amber-50 text-amber-900 border border-amber-200 rounded-lg tabular-nums">
                  {toLocalizedDigits(String(pendingProposals.length))} {tr('درخواست در انتظار', 'طلب قيد الانتظار', 'pending requests')}
                </span>
              </div>
            </div>

            {showProposalsDiagnostics && (
              <ErrorBoundary fallbackTitle={tr('خطا در بارگذاری عیب‌یابی صف', 'خطأ في تحميل وحدة التشخيص', 'Error loading queue diagnostics')}>
                <CloudSyncDiagnosticsPanel
                  compactHeader
                  livePendingProposalsCount={safePendingProposals.length}
                  liveHistoryProposalsCount={safeProposalsHistory.length}
                  isCloudSynced={isCloudSynced}
                  isQuotaExceeded={isQuotaExceeded}
                  onRefreshProposals={onRefreshProposals}
                  onForceCloudSync={onForceCloudSync}
                />
              </ErrorBoundary>
            )}

            {pendingProposals.length === 0 ? (
              <div className="text-center py-12 bg-natural-footer/20 border border-dashed border-natural-border rounded-2xl space-y-3">
                <Check className="w-12 h-12 text-emerald-600 mx-auto opacity-80" />
                <h4 className="text-xs font-black text-natural-dark">
                  {tr('هیچ درخواست ویرایشی در انتظار تأیید نیست', 'لا توجد طلبات تعديل بانتظار المراجعة', 'No Edit Proposals Pending Review')}
                </h4>
                <p className="text-[11px] text-natural-sub max-w-md mx-auto">
                  {tr(
                    'تمامی تغییرات کاربران بررسی و تعیین تکلیف شده‌اند. هرگاه کاربری عضوی اضافه، ویرایش یا حذف کند، پیام آن در این بخش ظاهر خواهد شد.',
                    'تمت مراجعة جميع مقترحات المستخدمين. عند قيام أي مستخدم بإضافة أو تعديل أو حذف عضو، سيظهر الطلب هنا.',
                    'All user submissions have been reviewed. New member additions, edits, or deletion requests will appear here.'
                  )}
                </p>
                {onRefreshProposals && (
                  <button
                    type="button"
                    onClick={handleManualRefreshProposals}
                    disabled={isRefreshingProposals}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-amber-300 text-amber-900 hover:bg-amber-50 text-xs font-black transition-all cursor-pointer shadow-2xs disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingProposals ? 'animate-spin' : ''}`} />
                    <span>{tr('بررسی مجدد از سرور', 'إعادة الفحص من الخادم', 'Check Server Again')}</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {pendingProposals.map((proposal) => {
                  const info = analyzeProposalDetails(proposal);
                  const {
                    isProtectedTarget,
                    maskValues,
                    displayName,
                    existingMember,
                    baselinePrev,
                    pData,
                    primaryDiffs,
                    addedDocs,
                    removedDocs,
                    addedVideos,
                    removedVideos,
                    batchAffected,
                    addFields,
                    bulkSummary,
                    settingsDiffs,
                    summaryTags,
                  } = info;
                  const DirectionArrow = isRtl ? ArrowLeft : ArrowRight;

                  return (
                    <div
                      key={proposal.id}
                      className="bg-white border-2 border-amber-200 hover:border-amber-400 rounded-2xl p-4 shadow-xs transition-all space-y-3"
                    >
                      {/* Header of Proposal Card */}
                      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-b border-natural-border/60 pb-2.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`px-2.5 py-1 rounded-lg text-xs font-black flex items-center gap-1.5 ${
                            proposal.type === 'add'
                              ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                              : proposal.type === 'edit'
                              ? 'bg-amber-100 text-amber-900 border border-amber-300'
                              : proposal.type === 'delete'
                              ? 'bg-rose-100 text-rose-900 border border-rose-300'
                              : 'bg-sky-100 text-sky-900 border border-sky-300'
                          }`}>
                            {proposal.type === 'add' && <Plus className="w-3.5 h-3.5 text-emerald-700" />}
                            {proposal.type === 'edit' && <Edit className="w-3.5 h-3.5 text-amber-700" />}
                            {proposal.type === 'delete' && <Trash2 className="w-3.5 h-3.5 text-rose-700" />}
                            {proposal.type === 'settings' && <Palette className="w-3.5 h-3.5 text-sky-700" />}
                            {proposal.type === 'bulk' && <Users className="w-3.5 h-3.5 text-sky-700" />}
                            <span>
                              {proposal.type === 'add' && tr('درخواست افزودن عضو جدید', 'طلب إضافة عضو جديد', 'New Member Request')}
                              {proposal.type === 'edit' && tr('درخواست ویرایش اطلاعات عضو', 'طلب تعديل بيانات عضو', 'Member Edit Request')}
                              {proposal.type === 'delete' && tr('درخواست حذف عضو', 'طلب حذف عضو', 'Member Deletion Request')}
                              {proposal.type === 'bulk' && tr('درخواست تغییرات دسته‌جمعی', 'طلب تعديلات جماعية', 'Bulk Change Request')}
                              {proposal.type === 'settings' && tr('درخواست تغییر تنظیمات', 'طلب تغيير الإعدادات', 'Settings Change Request')}
                            </span>
                          </span>

                          <h4 className="text-xs font-black text-natural-dark">
                            {displayName}
                          </h4>

                          {existingMember && onSelectMember && (
                            <button
                              type="button"
                              onClick={() => onSelectMember(existingMember.id)}
                              className="px-2 py-0.5 rounded-md bg-stone-100 hover:bg-stone-200 text-stone-700 text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              <Eye className="w-3 h-3" />
                              <span>{tr('مشاهده در شجره', 'عرض في الشجرة', 'View in Tree')}</span>
                            </button>
                          )}

                          {proposal.priority === 'urgent' && (
                            <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-black">
                              {tr('فوری', 'عاجل', 'Urgent')}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2 text-[11px] text-natural-sub">
                          <Clock className="w-3.5 h-3.5" />
                          <span>
                            {tr('ثبت‌شده در:', 'تاريخ الإرسال:', 'Submitted:')}{' '}
                            {proposal.timestamp
                              ? toLocalizedDigits(new Date(proposal.timestamp).toLocaleString(localeCode))
                              : tr('چند لحظه پیش', 'منذ لحظات', 'Just now')}
                          </span>
                        </div>
                      </div>

                      {/* Sender Info & User Note Banner (Always shown so admin knows who requested the change) */}
                      {(() => {
                        const sender = resolveProposalAuthorInfo(proposal);
                        return (
                          <div className="bg-sky-50/80 border border-sky-200/90 rounded-xl p-2.5 text-[11px] space-y-1.5">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-sky-950 font-bold">
                              <div className="flex flex-wrap items-center gap-2.5">
                                <span className="flex items-center gap-1.5">
                                  <User className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                                  <span>{tr('درخواست‌دهنده / فرستنده:', 'مقدم الطلب / المرسل:', 'Requested by:')}</span>
                                  <span className={`font-black ${sender.isUnknown ? 'text-rose-700' : 'text-sky-950'}`}>
                                    {sender.name}
                                  </span>
                                  {sender.isFromTree && (
                                    <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-300 text-[9.5px] font-black">
                                      {tr('عضو شجره', 'عضو الشجرة', 'Tree Member')}
                                    </span>
                                  )}
                                  {!sender.isFromTree && !sender.isUnknown && (
                                    <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 text-[9.5px] font-bold">
                                      {tr('ثبت قدیمی', 'سجل قديم', 'Legacy Entry')}
                                    </span>
                                  )}
                                </span>
                                {sender.relation && (
                                  <span className="px-1.5 py-0.5 rounded bg-white text-sky-800 border border-sky-200 text-[10px] font-bold">
                                    {tr('نسبت:', 'صلة القرابة:', 'Relation:')} {sender.relation}
                                  </span>
                                )}
                                {sender.phone && (
                                  <span className="flex items-center gap-1 font-mono text-[10.5px]">
                                    <Phone className="w-3 h-3 text-sky-700 shrink-0" />
                                    <span>{toLocalizedDigits(sender.phone)}</span>
                                  </span>
                                )}
                              </div>
                              {sender.memberId && onSelectMember && (
                                <button
                                  type="button"
                                  onClick={() => onSelectMember(sender.memberId!)}
                                  className="px-2 py-0.5 rounded-md bg-white hover:bg-sky-100 text-sky-800 border border-sky-300 text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                                >
                                  <Eye className="w-3 h-3" />
                                  <span>{tr('مشاهده فرستنده در شجره', 'عرض المرسل في الشجرة', 'View Sender')}</span>
                                </button>
                              )}
                            </div>
                            {proposal.clientNote && (
                              <div className="flex items-start gap-1.5 text-sky-900 whitespace-pre-line leading-relaxed pt-1 border-t border-sky-200/60">
                                <MessageSquare className="w-3.5 h-3.5 text-sky-700 shrink-0 mt-0.5" />
                                <span>{proposal.clientNote}</span>
                              </div>
                            )}
                          </div>
                        );
                      })()}

                      {/* Summary Chips of Changed Fields */}
                      {summaryTags.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
                          <span className="font-black text-amber-900">
                            {tr('موارد تغییر:', 'حقول التغيير:', 'Changed items:')}
                          </span>
                          {summaryTags.map((tag, idx) => (
                            <span
                              key={`tag_${proposal.id}_${idx}`}
                              className="px-2 py-0.5 rounded-md bg-amber-100/90 text-amber-950 border border-amber-300/70 font-bold"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}

                      {/* Inline Female Privacy Unlock Helper if target is locked female */}
                      {maskValues && (
                        <div className="bg-amber-50 border border-amber-300 rounded-xl p-3 text-[11px] space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 font-bold text-amber-950">
                              <Lock className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                              <span>
                                {tr(
                                  'مشخصات بانوان برای حفظ حریم مخفی است. عناوین تغییرات نمایش داده شده و با ورود رمز حریم بانوان می‌توانید مقادیر دقیق قبل و بعد را نیز ببینید:',
                                  'بيانات السيدات محمية للخصوصية. يمكنك إدخال رمز السيدات لعرض القيم الدقيقة قبل التعديل وبعده:',
                                  'Female member values are privacy-masked. Changed field names are shown; unlock female privacy passcode to view exact values:'
                                )}
                              </span>
                            </div>
                            {!showProposalPrivacyInput && (
                              <button
                                type="button"
                                onClick={() => {
                                  setShowProposalPrivacyInput(true);
                                  setProposalPrivacyPasscode('');
                                  setProposalPrivacyError('');
                                }}
                                className="px-2.5 py-1 bg-amber-700 hover:bg-amber-800 text-white rounded-lg font-black text-[10.5px] flex items-center gap-1 cursor-pointer shrink-0"
                              >
                                <KeyRound className="w-3 h-3" />
                                <span>{tr('بازگشایی نمایش مقادیر با رمز', 'فتح القيم بالرمز', 'Unlock Values')}</span>
                              </button>
                            )}
                          </div>
                          {showProposalPrivacyInput && (
                            <form
                              onSubmit={async (e) => {
                                e.preventDefault();
                                const ok = await verifyGenderPasscodeAsync(proposalPrivacyPasscode);
                                if (ok) {
                                  setGenderPrivacyUnlocked(true);
                                  setShowProposalPrivacyInput(false);
                                  setProposalPrivacyPasscode('');
                                  setProposalPrivacyError('');
                                } else {
                                  setProposalPrivacyError(
                                    tr('رمز وارد شده نادرست است.', 'رمز المرور غير صحيح.', 'Incorrect passcode.')
                                  );
                                }
                              }}
                              className="flex flex-wrap items-center gap-2 pt-1"
                            >
                              <input
                                type="password"
                                maxLength={10}
                                autoFocus
                                placeholder="••••"
                                value={proposalPrivacyPasscode}
                                onChange={(e) => {
                                  setProposalPrivacyPasscode(e.target.value);
                                  if (proposalPrivacyError) setProposalPrivacyError('');
                                }}
                                className="w-28 text-center tracking-[0.3em] font-black py-1 px-2 border border-amber-400 rounded-lg bg-white text-natural-dark text-xs focus:outline-none focus:ring-2 focus:ring-amber-500"
                              />
                              <button
                                type="submit"
                                className="px-3 py-1 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-lg text-[11px] cursor-pointer"
                              >
                                {tr('تأیید', 'تأكيد', 'Unlock')}
                              </button>
                              <button
                                type="button"
                                onClick={() => setShowProposalPrivacyInput(false)}
                                className="px-2.5 py-1 bg-white border border-stone-300 text-stone-700 font-bold rounded-lg text-[11px] cursor-pointer"
                              >
                                {tr('انصراف', 'إلغاء', 'Cancel')}
                              </button>
                              {proposalPrivacyError && (
                                <span className="text-rose-600 font-bold text-[10.5px]">{proposalPrivacyError}</span>
                              )}
                            </form>
                          )}
                        </div>
                      )}

                      {/* Proposal Body Details: Full Diff / Snapshot by Proposal Type */}
                      <div className="bg-natural-footer/20 p-3 rounded-xl border border-natural-border/50 text-xs space-y-3">
                        {/* 1. EDIT PROPOSAL: Full Field-by-Field Before -> After Diff */}
                        {proposal.type === 'edit' && (
                          <div className="space-y-3">
                            {primaryDiffs.length > 0 ? (
                              <div className="space-y-2">
                                <div className="text-[11px] font-black text-amber-950 flex items-center gap-1.5">
                                  <Edit className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                                  <span>
                                    {tr(
                                      `مقایسه دقیق موارد تغییریافته (${toLocalizedDigits(primaryDiffs.length)} مورد):`,
                                      `مقارنة دقيقة للتغييرات (${toLocalizedDigits(primaryDiffs.length)} حقل):`,
                                      `Exact Field Changes (${toLocalizedDigits(primaryDiffs.length)} field(s)):`
                                    )}
                                  </span>
                                </div>

                                <div className="divide-y divide-stone-200/80 border border-stone-200 rounded-xl bg-white overflow-hidden">
                                  {primaryDiffs.map((diff) => (
                                    <div
                                      key={`diff_${proposal.id}_${diff.field}`}
                                      className="p-2.5 grid grid-cols-1 md:grid-cols-[160px_1fr] gap-2 items-center text-[11px]"
                                    >
                                      <div className="font-black text-stone-800 bg-stone-100/80 px-2.5 py-1 rounded-lg border border-stone-200/70 self-start md:self-center">
                                        {diff.label}
                                      </div>

                                      {diff.isAvatar && !maskValues ? (
                                        <div className="flex flex-wrap items-center gap-3">
                                          <div className="flex items-center gap-2 bg-rose-50/70 border border-rose-200 px-2.5 py-1.5 rounded-lg">
                                            <span className="text-[10px] font-bold text-rose-700">{tr('قبلی:', 'السابق:', 'Before:')}</span>
                                            {diff.prevRaw ? (
                                              <img
                                                src={String(diff.prevRaw)}
                                                alt="Previous avatar"
                                                className="w-10 h-10 rounded-lg object-cover border border-rose-300"
                                              />
                                            ) : (
                                              <span className="text-[10.5px] text-rose-800">{tr('بدون تصویر', 'بدون صورة', 'No photo')}</span>
                                            )}
                                          </div>
                                          <DirectionArrow className="w-4 h-4 text-amber-700 shrink-0" />
                                          <div className="flex items-center gap-2 bg-emerald-50/80 border border-emerald-300 px-2.5 py-1.5 rounded-lg">
                                            <span className="text-[10px] font-bold text-emerald-700">{tr('جدید:', 'الجديد:', 'Proposed:')}</span>
                                            {diff.nextRaw ? (
                                              <img
                                                src={String(diff.nextRaw)}
                                                alt="Proposed avatar"
                                                className="w-10 h-10 rounded-lg object-cover border border-emerald-400"
                                              />
                                            ) : (
                                              <span className="text-[10.5px] text-emerald-900">{tr('حذف تصویر', 'حذف الصورة', 'Photo removed')}</span>
                                            )}
                                          </div>
                                        </div>
                                      ) : (
                                        <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 min-w-0">
                                          <div className="flex-1 px-2.5 py-1.5 rounded-lg bg-rose-50/70 border border-rose-200/80 text-rose-900 break-words">
                                            <span className="text-[9.5px] font-bold text-rose-600 block mb-0.5">
                                              {tr('مقدار قبلی:', 'القيمة السابقة:', 'Previous:')}
                                            </span>
                                            <span className="font-medium whitespace-pre-line">{diff.prevText}</span>
                                          </div>
                                          <DirectionArrow className="w-4 h-4 text-amber-700 shrink-0 hidden sm:block" />
                                          <div className="flex-1 px-2.5 py-1.5 rounded-lg bg-emerald-50/85 border border-emerald-300/90 text-emerald-950 break-words">
                                            <span className="text-[9.5px] font-bold text-emerald-700 block mb-0.5">
                                              {tr('مقدار جدید / پیشنهادی:', 'القيمة الجديدة:', 'Proposed:')}
                                            </span>
                                            <span className="font-black whitespace-pre-line">{diff.nextText}</span>
                                          </div>
                                        </div>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              </div>
                            ) : (
                              batchAffected.length === 0 && (
                                <div className="p-2.5 bg-white border border-stone-200 rounded-xl text-[11px] text-stone-700">
                                  {tr(
                                    'در این درخواست تغییری در فیلدهای متنی رکورد اصلی نسبت به نسخه فعلی شجره‌نامه یافت نشد (احتمالاً قبلاً اعمال شده یا فقط شامل یادداشت/توضیح کاربر است).',
                                    'لم يتم رصد اختلاف في الحقول النصية للعضو الأساسي عن النسخة الحالية.',
                                    'No field differences detected against the current member record (it may already match or only contain a visitor note).'
                                  )}
                                </div>
                              )
                            )}

                            {/* Newly Added Documents Detail Preview */}
                            {(addedDocs.length > 0 || removedDocs.length > 0) && (
                              <div className="p-2.5 bg-white border border-emerald-200 rounded-xl space-y-2">
                                <div className="text-[11px] font-black text-emerald-900 flex items-center gap-1.5">
                                  <FileText className="w-3.5 h-3.5 text-emerald-700" />
                                  <span>{tr('تغییرات اسناد و تصاویر ارسالی:', 'التغييرات في الوثائق والصور:', 'Document & Photo Attachment Changes:')}</span>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  {addedDocs.map((docItem, dIdx) => (
                                    <div
                                      key={`added_doc_${proposal.id}_${dIdx}`}
                                      className="p-2 bg-emerald-50/70 border border-emerald-200 rounded-lg flex items-center gap-2.5"
                                    >
                                      {!maskValues && docItem.url && docItem.fileType !== 'pdf' ? (
                                        <img
                                          src={docItem.url}
                                          alt={docItem.title}
                                          className="w-11 h-11 rounded-md object-cover border border-emerald-300 shrink-0"
                                        />
                                      ) : (
                                        <div className="w-11 h-11 rounded-md bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
                                          <FileText className="w-5 h-5" />
                                        </div>
                                      )}
                                      <div className="min-w-0 flex-1 text-[11px]">
                                        <div className="font-black text-emerald-950 truncate">
                                          + {maskValues ? tr('سند محفوظ', 'وثيقة محمية', 'Protected Document') : docItem.title}
                                        </div>
                                        {!maskValues && docItem.notes && (
                                          <div className="text-[10px] text-emerald-800 truncate">{docItem.notes}</div>
                                        )}
                                      </div>
                                    </div>
                                  ))}
                                  {removedDocs.map((docItem, dIdx) => (
                                    <div
                                      key={`rem_doc_${proposal.id}_${dIdx}`}
                                      className="p-2 bg-rose-50/70 border border-rose-200 rounded-lg flex items-center gap-2 text-[11px] text-rose-900 font-bold"
                                    >
                                      <span>- {tr('حذف سند:', 'حذف وثيقة:', 'Removed:')}</span>
                                      <span className="truncate">{maskValues ? tr('سند محفوظ', 'وثيقة محمية', 'Protected Document') : docItem.title}</span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                            {/* Newly Added Videos Detail Preview */}
                            {(addedVideos.length > 0 || removedVideos.length > 0) && (
                              <div className="p-2.5 bg-white border border-indigo-200 rounded-xl space-y-2">
                                <div className="text-[11px] font-black text-indigo-900 flex items-center gap-1.5">
                                  <Film className="w-3.5 h-3.5 text-indigo-700" />
                                  <span>{tr('تغییرات ویدیوهای ارسالی:', 'التغييرات في مقاطع الفيديو:', 'Video Attachment Changes:')}</span>
                                </div>
                                <div className="space-y-2">
                                  {addedVideos.map((vidItem, vIdx) => (
                                    <div
                                      key={`added_vid_${proposal.id}_${vIdx}`}
                                      className="p-2 bg-indigo-50/60 border border-indigo-200 rounded-xl space-y-2"
                                    >
                                      <div className="text-[11px] font-black text-indigo-950 flex items-center gap-1.5">
                                        <span>+ {maskValues ? tr('ویدیوی محفوظ', 'فيديو محمي', 'Protected Video') : vidItem.title}</span>
                                        {vidItem.format && (
                                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800">{vidItem.format}</span>
                                        )}
                                      </div>
                                      {!maskValues && (
                                        <VideoPlayerWidget video={vidItem} variant="compact" />
                                      )}
                                    </div>
                                  ))}
                                  {removedVideos.map((vidItem, vIdx) => (
                                    <div
                                      key={`rem_vid_${proposal.id}_${vIdx}`}
                                      className="p-2 bg-rose-50/70 border border-rose-200 rounded-lg flex items-center gap-2 text-[11px] text-rose-900 font-bold"
                                    >
                                      <span>- {tr('حذف ویدیو:', 'حذف فيديو:', 'Removed:')}</span>
                                      <span className="truncate">{maskValues ? tr('ویدیوی محفوظ', 'فيديو محمي', 'Protected Video') : vidItem.title}</span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        )}

                        {/* 2. ADD PROPOSAL: Full Structured Details of the Proposed New Member */}
                        {proposal.type === 'add' && pData && (
                          <div className="space-y-2">
                            <div className="text-[11px] font-black text-emerald-900 flex items-center gap-1.5">
                              <UserPlus className="w-3.5 h-3.5 text-emerald-700" />
                              <span>{tr('مشخصات کامل عضو جدید پیشنهادی:', 'البيانات الكاملة للعضو الجديد المقترح:', 'Full Details of Proposed New Member:')}</span>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 text-[11px]">
                              {addFields.map((item) => (
                                <div
                                  key={`add_f_${proposal.id}_${item.field}`}
                                  className={`p-2 bg-white border border-emerald-200/70 rounded-lg ${item.field === 'bio' || item.field === 'notes' ? 'sm:col-span-2 md:col-span-3' : ''}`}
                                >
                                  <span className="font-bold text-stone-500 block text-[10px]">{item.label}:</span>
                                  {item.isAvatar && !maskValues && item.rawValue ? (
                                    <img
                                      src={String(item.rawValue)}
                                      alt={displayName}
                                      className="w-12 h-12 rounded-lg object-cover border border-emerald-300 mt-1"
                                    />
                                  ) : (
                                    <span className="font-black text-stone-900 whitespace-pre-line">{item.valueText}</span>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* 3. BULK PROPOSAL */}
                        {proposal.type === 'bulk' && bulkSummary && (
                          <div className="space-y-2 text-[11px]">
                            <div className="flex flex-wrap gap-2 font-black">
                              <span className="px-2.5 py-1 bg-emerald-100 text-emerald-900 rounded-lg">
                                + {toLocalizedDigits(bulkSummary.added.length)} {tr('عضو جدید', 'أعضاء جدد', 'Added')}
                              </span>
                              <span className="px-2.5 py-1 bg-amber-100 text-amber-900 rounded-lg">
                                ✎ {toLocalizedDigits(bulkSummary.edited.length)} {tr('عضو ویرایش‌شده', 'أعضاء معدّلين', 'Edited')}
                              </span>
                              <span className="px-2.5 py-1 bg-rose-100 text-rose-900 rounded-lg">
                                - {toLocalizedDigits(bulkSummary.deleted.length)} {tr('عضو حذف‌شده', 'أعضاء محذوفين', 'Deleted')}
                              </span>
                            </div>
                            <div className="bg-white border border-stone-200 rounded-xl p-2.5 space-y-1 max-h-44 overflow-y-auto">
                              {bulkSummary.added.slice(0, 10).map((m) => (
                                <div key={`ba_${m.id}`} className="text-emerald-900 font-bold">
                                  + {getSafeMemberName(m)} ({tr('افزودن', 'إضافة', 'Added')})
                                </div>
                              ))}
                              {bulkSummary.edited.slice(0, 12).map((eItem) => (
                                <div key={`be_${eItem.member.id}`} className="text-amber-950">
                                  <span className="font-bold">✎ {getSafeMemberName(eItem.member)}:</span>{' '}
                                  <span className="text-stone-600">{eItem.changedLabels.join('، ')}</span>
                                </div>
                              ))}
                              {bulkSummary.deleted.slice(0, 10).map((m) => (
                                <div key={`bd_${m.id}`} className="text-rose-800 font-bold">
                                  - {getSafeMemberName(m)} ({tr('حذف', 'حذف', 'Deleted')})
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* 4. SETTINGS PROPOSAL */}
                        {proposal.type === 'settings' && (
                          <div className="text-amber-950 text-[11px] space-y-2">
                            <div className="flex items-center gap-1.5 text-primary font-black">
                              <Palette className="w-4 h-4" />
                              <span>{tr('تغییرات پیشنهادی تنظیمات سامانه:', 'التغييرات المقترحة في الإعدادات:', 'Proposed Settings Changes:')}</span>
                            </div>
                            <div className="divide-y divide-amber-200/70 bg-white border border-amber-200 rounded-xl overflow-hidden">
                              {settingsDiffs.map((sd) => (
                                <div key={`sd_${proposal.id}_${sd.key}`} className="p-2 grid grid-cols-1 sm:grid-cols-[170px_1fr] gap-2 items-center">
                                  <span className="font-black text-amber-950">{sd.label}</span>
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="px-2 py-0.5 rounded bg-stone-100 text-stone-700">{sd.prevText}</span>
                                    <DirectionArrow className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                                    <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-950 font-black">{sd.nextText}</span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* 5. DELETE PROPOSAL */}
                        {proposal.type === 'delete' && (
                          <div className="space-y-2">
                            <div className="text-rose-700 font-bold text-[11px] flex items-center gap-1.5">
                              <AlertCircle className="w-4 h-4 shrink-0" />
                              <span>{tr('کاربر درخواست حذف کامل این عضو را از شجره‌نامه ارسال کرده است.', 'أرسل المستخدم طلباً لحذف هذا العضو بالكامل من الشجرة.', 'User requested permanent deletion of this member from the family tree.')}</span>
                            </div>
                            {baselinePrev && (
                              <div className="p-2.5 bg-white border border-rose-200 rounded-xl grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                                <div>
                                  <span className="font-bold text-stone-500">{tr('نام عضو:', 'اسم العضو:', 'Member:')}</span>{' '}
                                  <span className="font-black text-rose-950">{displayName}</span>
                                </div>
                                {baselinePrev.fatherId && (
                                  <div>
                                    <span className="font-bold text-stone-500">{tr('پدر:', 'الأب:', 'Father:')}</span>{' '}
                                    <span className="font-bold text-stone-800">{resolveProposalMemberRefName(baselinePrev.fatherId)}</span>
                                  </div>
                                )}
                                {!maskValues && baselinePrev.birthDate && (
                                  <div>
                                    <span className="font-bold text-stone-500">{tr('تولد:', 'الميلاد:', 'Birth:')}</span>{' '}
                                    <span className="font-bold text-stone-800">{toLocalizedDigits(baselinePrev.birthDate)}</span>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        )}

                        {/* 6. RELATED / BATCH MEMBERS ALSO MODIFIED */}
                        {batchAffected.length > 0 && (
                          <div className="pt-2 border-t border-stone-200/80 space-y-2">
                            <div className="text-[11px] font-black text-indigo-950 flex items-center gap-1.5">
                              <Users className="w-3.5 h-3.5 text-indigo-700" />
                              <span>
                                {tr(
                                  `سایر اعضای مرتبط که هم‌زمان تغییر می‌کنند (${toLocalizedDigits(batchAffected.length)} نفر):`,
                                  `أعضاء مرتبطون آخرون سيتأثرون بالتعديل (${toLocalizedDigits(batchAffected.length)}):`,
                                  `Additional Linked Members Updated (${toLocalizedDigits(batchAffected.length)}):`
                                )}
                              </span>
                            </div>
                            <div className="space-y-1.5">
                              {batchAffected.map((rel) => (
                                <div
                                  key={`batch_rel_${proposal.id}_${rel.id}`}
                                  className="p-2 bg-indigo-50/60 border border-indigo-200/80 rounded-xl text-[11px] space-y-1"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="font-black text-indigo-950">
                                      {rel.action === 'add' ? '+ ' : '✎ '}
                                      {rel.name}
                                    </span>
                                    <span className="text-[10px] font-bold text-indigo-800 bg-white px-2 py-0.5 rounded-md border border-indigo-200">
                                      {rel.changedLabels.join('، ')}
                                    </span>
                                  </div>
                                  {rel.diffs.length > 0 && (
                                    <div className="space-y-1 pt-1">
                                      {rel.diffs.map((rd) => (
                                        <div key={`rd_${rel.id}_${rd.field}`} className="flex flex-wrap items-center gap-1.5 text-[10.5px] text-stone-700">
                                          <span className="font-bold text-indigo-900">{rd.label}:</span>
                                          <span className="text-rose-700 line-through">{rd.prevText}</span>
                                          <DirectionArrow className="w-3 h-3 text-indigo-600 shrink-0" />
                                          <span className="font-black text-emerald-800">{rd.nextText}</span>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Action Buttons: Approve / Reject */}
                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={async () => {
                            if (onRejectProposal) {
                              onRejectProposal(proposal.id);
                            }
                          }}
                          className="px-4 py-2 bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200/80 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 active:scale-95"
                        >
                          <X className="w-4 h-4 text-rose-600" />
                          <span>{tr('رد درخواست', 'رفض الطلب', 'Reject')}</span>
                        </button>

                        <button
                          type="button"
                          onClick={async () => {
                            if (onApproveProposal) {
                              onApproveProposal(proposal);
                            }
                          }}
                          className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black shadow-md transition-all cursor-pointer flex items-center gap-1.5 active:scale-95"
                        >
                          <Check className="w-4 h-4" />
                          <span>{tr('تأیید و اعمال در شجره‌نامه اصلی', 'اعتماد وتطبيق في الشجرة الرئيسية', 'Approve & Apply')}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Tab Content: Approved Changes Audit Log */}
        {adminSubTab === 'audit' && (
          <div className="flex-1 min-h-0 bg-white/95 rounded-2xl border border-natural-border/80 shadow-sm p-3 sm:p-5 overflow-visible lg:overflow-y-auto">
            <ErrorBoundary fallbackTitle={tr('خطا در نمایش تاریخچه تغییرات', 'خطأ في عرض سجل التغييرات', 'Error displaying audit log')}>
              <AuditLogView
                history={safeProposalsHistory}
                members={safeMembers}
                onSelectMember={onSelectMember}
              />
            </ErrorBoundary>
          </div>
        )}

        {/* Tab Content: Live Tree Schematic Preview */}
        {adminSubTab === 'live_tree' && (
          <div className="flex-1 min-h-0 bg-white/95 rounded-2xl border border-natural-border/80 shadow-sm p-3 sm:p-6 overflow-visible lg:overflow-y-auto flex flex-col space-y-5" id="admin-live-tree-tab">
            {/* Header info banner */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 bg-gradient-to-r from-amber-500/10 via-amber-600/5 to-transparent border border-amber-300/60 rounded-2xl">
              <div>
                <h3 className="text-sm sm:text-base font-black text-natural-dark flex items-center gap-2">
                  <GitBranch className="w-5 h-5 text-amber-700" />
                  <span>{tr('ابزار پیش‌نمایش زنده درختواره (Live Tree Preview)', 'أداة المعاينة الحية للشجرة (Live Tree Preview)', 'Live Tree Schematic Preview')}</span>
                </h3>
                <p className="text-xs text-natural-sub mt-0.5 leading-relaxed">
                  {tr(
                    'تغییرات در مشخصات، والدین یا همسر را به صورت برخط و شماتیک آزمایش کنید و قبل از ذخیره نهایی، صحت ارتباطات درختی را بسنجید.',
                    'اختبر التغييرات في البيانات أو الوالدين أو الزوج تخطيطياً بشكل فوري وتحقق من صحة الروابط قبل الحفظ النهائي.',
                    'Simulate updates to member details, parents, or spouse in real time and verify tree connections before saving.'
                  )}
                </p>
              </div>

              {liveSavedSuccess && (
                <div className="px-3 py-1.5 bg-emerald-100 text-emerald-800 text-xs font-black rounded-xl border border-emerald-300 flex items-center gap-1.5 animate-in fade-in">
                  <Check className="w-4 h-4 text-emerald-600" />
                  <span>{tr('تغییرات با موفقیت در شجره‌نامه اعمال شد', 'تم تطبيق التغييرات في الشجرة بنجاح', 'Changes applied to family tree successfully')}</span>
                </div>
              )}
            </div>

            {/* Main Split Layout: Editor Form & Live Schematic Tree */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 flex-1 min-h-0">

              {/* Member Selection & Quick Simulation Inputs (5 cols) */}
              <div className="lg:col-span-5 bg-[#FDFBF7] p-4 sm:p-5 rounded-2xl border border-natural-border flex flex-col space-y-4">
                <h4 className="text-xs font-black text-natural-dark border-b border-natural-border/80 pb-2">
                  {tr('۱. انتخاب عضو و تغییرات آزمایشی', '١. اختيار العضو والتغييرات التجريبية', '1. Select Member & Test Changes')}
                </h4>

                {/* Member Search / Selector */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-natural-sub block">
                    {tr('جستجو و انتخاب عضو:', 'البحث واختيار العضو:', 'Search & Select Member:')}
                  </label>
                  <input
                    type="text"
                    value={liveSearchQuery}
                    onChange={(e) => setLiveSearchQuery(e.target.value)}
                    placeholder={tr('جستجوی نام، نام‌خانوادگی یا نام پدر...', 'البحث بالاسم أو اللقب أو اسم الأب...', 'Search by name, surname, or father...')}
                    className="w-full text-xs p-2 bg-white rounded-xl border border-natural-border focus:border-amber-500 focus:outline-hidden"
                  />

                  <select
                    value={livePreviewMemberId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setLivePreviewMemberId(id);
                      setLiveSpouseError('');
                      if (members[id]) {
                        setLiveDraftMember({ ...members[id] });
                        setLiveSavedSuccess(false);
                      }
                    }}
                    className="w-full text-xs p-2 bg-white rounded-xl border border-natural-border focus:border-amber-500 focus:outline-hidden mt-1 cursor-pointer font-bold"
                  >
                    {membersList
                      .filter((m) => {
                        if (!m) return false;
                        if (!liveSearchQuery.trim()) return true;
                        if (isMemberProtectedFemale(m)) return false;
                        return matchesMemberLocalizedQuery(m, liveSearchQuery, safeMembers);
                      })
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {getSafeMemberOptionLabel(m, { showClan: true })} {m.isDeceased ? `• ${tr('متوفی', 'متوفى', 'Deceased')}` : ''}
                        </option>
                      ))}
                  </select>
                </div>

                {liveDraftMember && (() => {
                  const isLiveDraftLocked = isMemberProtectedFemale(liveDraftMember);
                  return (
                  <div className="space-y-3 pt-2 border-t border-natural-border/60">
                    {isLiveDraftLocked && (
                      <div className="p-2.5 bg-amber-50 border border-amber-300 rounded-xl text-[11px] font-bold text-amber-900 flex items-center gap-2">
                        <Lock className="w-3.5 h-3.5 shrink-0 text-amber-700" />
                        <span>
                          {tr(
                            'حریم خصوصی بانوان فعال است؛ برای مشاهده یا ویرایش نام بانوان، ابتدا نمایش اسامی بانوان را در هدر باز کنید.',
                            'خصوصية السيدات مفعّلة؛ لعرض أو تعديل أسماء السيدات، يرجى فتح رمز الخصوصية من الأعلى أولاً.',
                            'Female privacy lock is active; unlock female names from the header to view or edit female details.'
                          )}
                        </span>
                      </div>
                    )}
                    {/* First & Last Name */}
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[11px] font-bold text-natural-sub block">
                          {tr('نام:', 'الاسم:', 'First Name:')}
                        </label>
                        <input
                          type="text"
                          value={isLiveDraftLocked ? getSafeMemberName(liveDraftMember) : (liveDraftMember.firstName || '')}
                          disabled={isLiveDraftLocked}
                          onChange={(e) => {
                            if (isLiveDraftLocked) return;
                            setLiveDraftMember((prev) => prev ? { ...prev, firstName: e.target.value } : null);
                            setLiveSavedSuccess(false);
                          }}
                          className="w-full text-xs p-2 bg-white rounded-xl border border-natural-border disabled:bg-stone-100 disabled:text-stone-500"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-bold text-natural-sub block">
                          {tr('نام خانوادگی:', 'اسم العائلة:', 'Last Name:')}
                        </label>
                        <input
                          type="text"
                          value={isLiveDraftLocked ? '••••' : (liveDraftMember.lastName || '')}
                          disabled={isLiveDraftLocked}
                          onChange={(e) => {
                            if (isLiveDraftLocked) return;
                            setLiveDraftMember((prev) => prev ? { ...prev, lastName: e.target.value } : null);
                            setLiveSavedSuccess(false);
                          }}
                          className="w-full text-xs p-2 bg-white rounded-xl border border-natural-border disabled:bg-stone-100 disabled:text-stone-500"
                        />
                      </div>
                    </div>

                    {/* Gender & Life Status */}
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <label className="text-[11px] font-bold text-natural-sub block">
                          {tr('جنسیت:', 'الجنس:', 'Gender:')}
                        </label>
                        <div className="flex items-center gap-2 mt-1">
                          <label className="flex items-center gap-1 cursor-pointer">
                            <input
                              type="radio"
                              name="live-gender"
                              checked={liveDraftMember.gender === 'male'}
                              onChange={() => {
                                setLiveSpouseError('');
                                setLiveDraftMember((prev) => prev ? { ...prev, gender: 'male' } : null);
                              }}
                            />
                            <span>{tr('مرد', 'ذكر', 'Male')}</span>
                          </label>
                          <label className="flex items-center gap-1 cursor-pointer">
                            <input
                              type="radio"
                              name="live-gender"
                              checked={liveDraftMember.gender === 'female'}
                              onChange={() => {
                                setLiveSpouseError('');
                                setLiveDraftMember((prev) => prev ? { ...prev, gender: 'female' } : null);
                              }}
                            />
                            <span>{tr('زن', 'أنثى', 'Female')}</span>
                          </label>
                        </div>
                      </div>

                      <div>
                        <label className="text-[11px] font-bold text-natural-sub block">
                          {tr('وضعیت حیات:', 'الحالة:', 'Life Status:')}
                        </label>
                        <label className="flex items-center gap-1.5 mt-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={!!liveDraftMember.isDeceased}
                            onChange={(e) => setLiveDraftMember((prev) => prev ? { ...prev, isDeceased: e.target.checked } : null)}
                            className="rounded text-amber-600"
                          />
                          <span className={liveDraftMember.isDeceased ? 'text-amber-800 font-bold' : 'text-emerald-700 font-bold'}>
                            {liveDraftMember.isDeceased ? tr('درگذشته (مرحوم)', 'متوفى (رحمه الله)', 'Deceased') : tr('در قید حیات', 'على قيد الحياة', 'Living')}
                          </span>
                        </label>
                      </div>
                    </div>

                    {/* Father Selector */}
                    <div>
                      <label className="text-[11px] font-bold text-natural-sub block">
                        {tr('انتخاب پدر (اتصال ریشه نسبی):', 'اختيار الأب (ربط خط النسب):', 'Father (Patrilineal Link):')}
                      </label>
                      <select
                        value={liveDraftMember.fatherId || ''}
                        onChange={(e) => {
                          const val = e.target.value || undefined;
                          setLiveDraftMember((prev) => prev ? { ...prev, fatherId: val } : null);
                          setLiveSavedSuccess(false);
                        }}
                        className="w-full text-xs p-2 bg-white rounded-xl border border-natural-border mt-1 cursor-pointer"
                      >
                        <option value="">{tr('-- بدون پدر (سرسلسله / ریشه نخستین) --', '-- بدون أب (أصل السلالة) --', '-- No Father (Root Ancestor) --')}</option>
                        {membersList
                          .filter((m) => m.id !== liveDraftMember.id && m.gender === 'male')
                          .map((m) => (
                            <option key={m.id} value={m.id}>
                              {getSafeMemberOptionLabel(m, { showBirthYear: true })}
                            </option>
                          ))}
                      </select>
                    </div>

                    {/* Mother Selector */}
                    <div>
                      <label className="text-[11px] font-bold text-natural-sub block">
                        {tr('انتخاب مادر:', 'اختيار الأم:', 'Mother:')}
                      </label>
                      <select
                        value={liveDraftMember.motherId || ''}
                        onChange={(e) => {
                          const val = e.target.value || undefined;
                          setLiveDraftMember((prev) => prev ? { ...prev, motherId: val } : null);
                          setLiveSavedSuccess(false);
                        }}
                        className="w-full text-xs p-2 bg-white rounded-xl border border-natural-border mt-1 cursor-pointer"
                      >
                        <option value="">{tr('-- بدون مادر ثبتی --', '-- بدون أم مسجلة --', '-- No Recorded Mother --')}</option>
                        {membersList
                          .filter((m) => m.id !== liveDraftMember.id && m.gender === 'female')
                          .map((m) => (
                            <option key={m.id} value={m.id}>
                              {getSafeMemberOptionLabel(m, { showBirthYear: true })}
                            </option>
                          ))}
                      </select>
                    </div>

                    {/* Spouse Selector */}
                    <div>
                      <label className="text-[11px] font-bold text-natural-sub block">
                        {tr('انتخاب همسر (پیوند سببی):', 'اختيار الزوج/الزوجة (ربط المصاهرة):', 'Spouse (Marital Link):')}
                      </label>
                      <select
                        value={liveDraftMember.spouseId || ''}
                        onChange={(e) => {
                          const val = e.target.value || undefined;
                          if (val) {
                            const candidate = membersList.find((m) => m.id === val);
                            if (candidate && candidate.gender === liveDraftMember.gender) {
                              const candName = getSafeMemberName(candidate);
                              setLiveSpouseError(
                                tr(
                                  `خطا در انتخاب همسر: پیوند همسری فقط میان زن و مرد امکان‌پذیر است. «${candName}» هم‌جنس عضو فعلی است.`,
                                  `خطأ في اختيار الزوج: الارتباط الزوجي متاح فقط بين الرجل والمرأة. «${candName}» من نفس جنس العضو الحالي.`,
                                  `Invalid spouse selection: marital link requires opposite genders. "${candName}" has the same gender as the current member.`
                                )
                              );
                              return;
                            }
                          }
                          setLiveSpouseError('');
                          setLiveDraftMember((prev) => prev ? { ...prev, spouseId: val } : null);
                          setLiveSavedSuccess(false);
                        }}
                        className="w-full text-xs p-2 bg-white rounded-xl border border-natural-border mt-1 cursor-pointer"
                      >
                        <option value="">{tr('-- بدون همسر ثبتی --', '-- بدون زوج مسجل --', '-- No Recorded Spouse --')}</option>
                        {membersList
                          .filter((m) => m.id !== liveDraftMember.id && m.gender !== liveDraftMember.gender)
                          .map((m) => (
                            <option key={m.id} value={m.id}>
                              {getSafeMemberOptionLabel(m)} ({m.gender === 'female' ? tr('زن', 'أنثى', 'Female') : tr('مرد', 'ذكر', 'Male')})
                            </option>
                          ))}
                      </select>
                      {liveSpouseError && (
                        <div className="mt-1.5 p-2 bg-rose-50 border border-rose-300 text-rose-800 rounded-lg text-[11px] font-bold flex items-start gap-1.5">
                          <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
                          <span>{liveSpouseError}</span>
                        </div>
                      )}
                    </div>

                    {/* Action Buttons */}
                    <div className="pt-3 border-t border-natural-border flex flex-col gap-2">
                      <button
                        type="button"
                        disabled={isLiveDraftLocked}
                        onClick={async () => {
                          if (isLiveDraftLocked) return;
                          if (liveDraftMember && liveDraftMember.id) {
                            setLiveSpouseError('');
                            if (onSaveMemberDirect) {
                              await onSaveMemberDirect(liveDraftMember);
                            } else {
                              onEditMember(liveDraftMember);
                            }
                            setLiveSavedSuccess(true);
                            setTimeout(() => setLiveSavedSuccess(false), 3500);
                          }
                        }}
                        className="w-full py-2.5 bg-emerald-700 hover:bg-emerald-800 disabled:bg-stone-300 disabled:text-stone-500 disabled:cursor-not-allowed text-white rounded-xl text-xs font-black flex items-center justify-center gap-2 shadow-xs transition-all active:scale-95 cursor-pointer"
                        id="btn-save-live-preview"
                      >
                        <Check className="w-4 h-4 text-emerald-200" />
                        <span>{tr('ذخیره و اعمال نهایی در شجره‌نامه', 'حفظ وتطبيق نهائي في الشجرة', 'Save & Apply to Family Tree')}</span>
                      </button>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setLiveSpouseError('');
                            if (livePreviewMemberId && members[livePreviewMemberId]) {
                              setLiveDraftMember({ ...members[livePreviewMemberId] });
                              setLiveSavedSuccess(false);
                            }
                          }}
                          className="flex-1 py-2 bg-stone-100 hover:bg-stone-200 text-stone-800 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1"
                        >
                          <RotateCcw className="w-3.5 h-3.5 text-stone-500" />
                          <span>{tr('بازنشانی تغییرات', 'إعادة تعيين التغييرات', 'Reset Changes')}</span>
                        </button>

                        <button
                          type="button"
                          disabled={isLiveDraftLocked}
                          onClick={() => {
                            if (isLiveDraftLocked) return;
                            if (livePreviewMemberId && members[livePreviewMemberId]) {
                              onEditMember(members[livePreviewMemberId]);
                            }
                          }}
                          className="flex-1 py-2 bg-primary/10 hover:bg-primary/20 disabled:opacity-40 disabled:cursor-not-allowed text-primary rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1"
                        >
                          <Edit className="w-3.5 h-3.5" />
                          <span>{tr('ویرایش کامل', 'تعديل كامل', 'Full Edit')}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                  );
                })()}
              </div>

              {/* Live Schematic Preview Component (7 cols on desktop, responsive stacked on mobile) */}
              <div className="flex col-span-1 lg:col-span-7 bg-[#FAF7F0] p-4 sm:p-5 rounded-2xl border border-natural-border flex-col overflow-y-auto min-h-[350px]">
                <div className="flex items-center justify-between border-b border-natural-border/80 pb-2 mb-3">
                  <h4 className="text-xs font-black text-natural-dark flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    <span>{tr('۲. درختواره شماتیک زنده (Real-time Tree Diagram)', '٢. المخطط التوضيحي الحي للشجرة (Real-time Tree Diagram)', '2. Real-time Schematic Tree Diagram')}</span>
                  </h4>
                  <span className="text-[10px] text-natural-sub font-bold">
                    {tr('همگام‌سازی لحظه‌ای با تغییرات فرم', 'مزامنة فورية مع تعديلات النموذج', 'Instant sync with form inputs')}
                  </span>
                </div>

                <div className="flex-1 flex flex-col justify-start">
                  {liveDraftMember ? (
                    <LiveTreeSchematicPreview
                      currentMember={liveDraftMember}
                      fatherId={liveDraftMember.fatherId}
                      motherId={liveDraftMember.motherId}
                      spouseId={liveDraftMember.spouseId}
                      allMembers={members}
                      calendarType={language === 'en' ? 'gregorian' : language === 'ar' ? 'qamari' : 'shamsi'}
                    />
                  ) : (
                    <div className="p-8 text-center text-xs text-natural-sub">
                      {tr('لطفاً عضوی را جهت پیش‌نمایش درختی انتخاب فرمایید.', 'يرجى اختيار عضو لمعاينة مخططه في الشجرة.', 'Please select a member to preview their schematic tree.')}
                    </div>
                  )}
                </div>
              </div>

              {/* Mobile Notice: Live Preview note on mobile screens */}
              <div className="lg:hidden p-3.5 bg-amber-50/80 border border-amber-200/80 rounded-2xl text-xs text-amber-950 space-y-1">
                <div className="font-bold flex items-center gap-1.5 text-amber-900">
                  <Smartphone className="w-4 h-4 text-amber-700 shrink-0" />
                  <span>{tr('راهنمای پیش‌نمایش لحظه‌ای در نسخه موبایل', 'تنبيه المعاينة الحية على الهاتف', 'Mobile Live Preview Note')}</span>
                </div>
                <p className="text-[11px] text-amber-900/80 leading-relaxed font-normal">
                  {tr(
                    'در نمایشگرهای کوچک، پیش‌نمایش شماتیک زنده در پایین فرم نمایش داده می‌شود. با دکمه «ذخیره و اعمال نهایی»، تغییرات ثبت و در شجره‌نامه اعمال می‌گردند.',
                    'على الشاشات الصغيرة، تظهر المعاينة الحية أسفل النموذج. اضغط على «حفظ وتطبيق نهائي» لاعتماد التغييرات في الشجرة.',
                    'On smaller screens, the schematic preview appears below the form. Click "Save & Apply" to commit changes to the family tree.'
                  )}
                </p>
              </div>

            </div>
          </div>
        )}

        {/* Tab Content: Members List */}
        {adminSubTab === 'members' && (
          <div className="flex-1 min-h-[500px] lg:min-h-0 bg-white/80 rounded-2xl border border-natural-border/80 shadow-sm overflow-visible lg:overflow-hidden flex flex-col">
            <ListView
              members={members}
              onSelectMember={onSelectMember || (() => {})}
              onEditMember={onEditMember}
              onDeleteMember={onDeleteMember}
              onAddMember={onAddMember}
              isAdmin={true}
            />
          </div>
        )}

        {/* Tab Content: Identity Documents Management (Admin Only) */}
        {adminSubTab === 'documents' && (
          <div className="flex-1 min-h-0 bg-white border border-natural-border/80 rounded-2xl p-3 sm:p-5 shadow-sm space-y-5 overflow-visible lg:overflow-y-auto">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-natural-border pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-primary/10 text-primary rounded-xl">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-natural-dark">
                    {tr(
                      'مرکز ثبت اسناد هویتی، سندهای قدیمی، وقف‌نامه و گواهی‌های فوت و تولد اعضا (ویژه مدیریت)',
                      'مركز توثيق المستندات الشخصية والوثائق القديمة والأوقاف وشهادات الميلاد والوفاة (للإدارة)',
                      'Identity Documents, Vintage Deeds & Certificates Center (Admin)'
                    )}
                  </h3>
                  <p className="text-xs text-natural-sub">
                    {tr(
                      'ثبت، عکاسی و آپلود تصویر شناسنامه، کارت ملی، عقدنامه، وقف‌نامه و اسناد تاریخی خاندان',
                      'توثيق وتصوير ورفع صور بطاقات الهوية وعقود الزواج ووثائق الوقف والمخطوطات التاريخية للعائلة',
                      'Record, scan, and upload IDs, marriage deeds, endowments, and historical family records'
                    )}
                  </p>
                </div>
              </div>
            </div>

            {/* Select Member to Manage Documents */}
            <div className="bg-natural-footer/30 border border-natural-border p-4 rounded-2xl space-y-3">
              <label className="text-xs font-black text-natural-dark flex items-center gap-1.5">
                <User className="w-4 h-4 text-primary" />
                <span>{tr('انتخاب فرد جهت مشاهده یا ثبت مدرک هویتی جدید:', 'اختيار الفرد لعرض أو تسجيل مستند جديد:', 'Select a Member to View or Upload a Document:')}</span>
              </label>

              <div className="flex flex-col sm:flex-row items-center gap-3">
                <select
                  value={selectedDocMemberId}
                  onChange={(e) => {
                    setSelectedDocMemberId(e.target.value);
                    setConfirmDeleteDocIndex(null);
                  }}
                  className="w-full sm:flex-1 px-3.5 py-2.5 border border-natural-border rounded-xl text-xs bg-white text-natural-dark font-bold focus:outline-none focus:ring-2 focus:ring-primary"
                >
                  <option value="">{tr('-- فرد مورد نظر را از لیست اعضا انتخاب کنید --', '-- اختر الشخص المطلوب من قائمة الأعضاء --', '-- Select a Member from the List --')}</option>
                  {membersList.map((m) => (
                    <option key={m.id} value={m.id}>
                      {getSafeMemberOptionLabel(m)} ({toLocalizedDigits(m.documents?.length || 0)} {tr('مدرک ثبت‌شده', 'مستند مسجل', 'recorded docs')})
                    </option>
                  ))}
                </select>

                {selectedDocMemberId && (
                  <button
                    type="button"
                    onClick={() => setIsDocCaptureOpen(true)}
                    className="w-full sm:w-auto px-4 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-xl text-xs font-black flex items-center justify-center gap-2 shadow-md cursor-pointer active:scale-95 transition-all"
                  >
                    <Camera className="w-4 h-4" />
                    <span>{tr('عکاسی / آپلود مدرک جدید', 'تصوير / رفع مستند جديد', 'Capture / Upload Document')}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Active Selected Member Documents Gallery */}
            {selectedDocMemberId && members[selectedDocMemberId] ? (
              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between border-b border-natural-border/60 pb-2">
                  <h4 className="text-xs font-black text-natural-dark flex items-center gap-1.5 flex-wrap">
                    <span>
                      {tr('اسناد هویتی ثبت‌شده برای', 'المستندات المسجلة لـ', 'Recorded Documents for')}{' '}
                      {getSafeMemberName(members[selectedDocMemberId])}:
                    </span>
                    <span className="px-2 py-0.5 bg-primary/10 text-primary rounded-md font-mono text-[11px]">
                      {toLocalizedDigits(String(members[selectedDocMemberId].documents?.length || 0))} {tr('مدرک', 'مستند', 'docs')}
                    </span>
                  </h4>
                </div>

                {(!members[selectedDocMemberId].documents || members[selectedDocMemberId].documents!.length === 0) ? (
                  <div className="text-center py-8 bg-white/60 border border-dashed border-natural-border rounded-2xl space-y-3">
                    <FileText className="w-10 h-10 text-natural-sub mx-auto opacity-50" />
                    <p className="text-xs text-natural-sub font-bold">
                      {tr('هنوز هیچ عکس شناسنامه یا مدرک تاریخی برای این شخص ثبت نشده است.', 'لم يتم تسجيل أي صور أو وثائق تاريخية لهذا العضو بعد.', 'No identity or historical documents recorded for this member yet.')}
                    </p>
                    <button
                      type="button"
                      onClick={() => setIsDocCaptureOpen(true)}
                      className="px-4 py-2 bg-primary/10 text-primary border border-primary/20 rounded-xl text-xs font-bold hover:bg-primary/20 transition-all cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <Plus className="w-4 h-4" />
                      <span>{tr('ثبت اولین مدرک هویتی', 'تسجيل أول وثيقة هوية', 'Add First Document')}</span>
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                    {members[selectedDocMemberId].documents!.map((doc, idx) => (
                      <div
                        key={doc.id || idx}
                        className="bg-white border border-natural-border rounded-2xl p-3 shadow-2xs space-y-2 flex flex-col justify-between"
                      >
                        <div className="relative h-36 bg-slate-100 rounded-xl overflow-hidden border border-natural-border/50 flex items-center justify-center">
                          <img
                            src={doc.url}
                            alt={getLocalizedText(doc.title, language)}
                            className="h-full w-full object-cover"
                          />
                          {confirmDeleteDocIndex === idx ? (
                            <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-2xs flex flex-col items-center justify-center p-3 gap-2 text-center">
                              <span className="text-[11px] font-black text-white">
                                {tr('آیا از حذف این مدرک اطمینان دارید؟', 'هل أنت متأكد من حذف هذا المستند؟', 'Delete this document?')}
                              </span>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const targetMember = members[selectedDocMemberId];
                                    const updatedDocs = (targetMember.documents || []).filter((_, i) => i !== idx);
                                    const updatedTarget = {
                                      ...targetMember,
                                      documents: updatedDocs,
                                    };
                                    if (onSaveMemberDirect) {
                                      onSaveMemberDirect(updatedTarget);
                                    } else {
                                      onEditMember(updatedTarget);
                                    }
                                    setConfirmDeleteDocIndex(null);
                                  }}
                                  className="px-3 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[11px] font-black cursor-pointer"
                                >
                                  {tr('حذف شود', 'حذف', 'Delete')}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteDocIndex(null)}
                                  className="px-3 py-1 bg-white text-slate-800 rounded-lg text-[11px] font-bold cursor-pointer"
                                >
                                  {tr('انصراف', 'إلغاء', 'Cancel')}
                                </button>
                              </div>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteDocIndex(idx)}
                              className={`absolute top-2 ${isRtl ? 'left-2' : 'right-2'} p-1.5 bg-rose-600/90 text-white rounded-lg opacity-90 hover:opacity-100 transition-opacity cursor-pointer shadow-md`}
                              title={tr('حذف مدرک', 'حذف المستند', 'Delete Document')}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        <div>
                          <span className="text-xs font-black text-natural-dark block truncate" title={getLocalizedText(doc.title, language)}>
                            {getLocalizedText(doc.title, language)}
                          </span>
                          {doc.uploadDate && (
                            <span className="text-[10px] text-natural-sub block mt-0.5">
                              {tr('تاریخ ثبت:', 'تاريخ التسجيل:', 'Uploaded:')} {toLocalizedDigits(doc.uploadDate)}
                            </span>
                          )}
                          {doc.notes && (
                            <p className="text-[10px] text-natural-sub/90 mt-1 line-clamp-2">{getLocalizedText(doc.notes, language)}</p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              /* Global Overview of All Registered Documents across the Tree */
              <div className="space-y-4 pt-2">
                <h4 className="text-xs font-black text-natural-dark border-b border-natural-border/60 pb-2">
                  {tr('نمای کلی مدارک و اسناد هویتی تمام اعضای خاندان:', 'نظرة عامة على الوثائق والمستندات المسجلة لجميع أعضاء العائلة:', 'Overview of All Recorded Family Documents:')}
                </h4>

                {totalDocsCount === 0 ? (
                  <div className="text-center py-10 bg-white/60 border border-dashed border-natural-border rounded-2xl space-y-2">
                    <FileText className="w-12 h-12 text-natural-sub mx-auto opacity-40" />
                    <p className="text-xs font-bold text-natural-sub">
                      {tr('هیچ مدرک هویتی یا سند تاریخی در کل شجره‌نامه ثبت نشده است.', 'لا توجد مستندات شخصية أو وثائق تاريخية مسجلة في الشجرة بعد.', 'No identity documents or historical records have been added yet.')}
                    </p>
                    <p className="text-[11px] text-natural-sub/80">
                      {tr('از منوی بالا، یک عضو را انتخاب کرده و مدرک جدید ثبت نمایید.', 'اختر عضواً من القائمة أعلاه لإضافة مستند جديد.', 'Select a member from the dropdown above to upload a document.')}
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                    {membersList.filter(m => Array.isArray(m?.documents) && m.documents.length > 0).map((m) => {
                      const safeDisplayName = getSafeMemberName(m);
                      return (
                        <div
                          key={m.id}
                          onClick={() => setSelectedDocMemberId(m.id)}
                          className="bg-white border border-natural-border hover:border-primary rounded-2xl p-3.5 shadow-2xs hover:shadow-md transition-all cursor-pointer flex items-center justify-between"
                        >
                          <div className="flex items-center gap-2.5">
                            <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary font-black flex items-center justify-center text-xs">
                              {isMemberProtectedFemale(m) ? <Lock className="w-4 h-4" /> : (safeDisplayName.charAt(0) || '👤')}
                            </div>
                            <div>
                              <span className="text-xs font-black text-natural-dark block">
                                {safeDisplayName}
                              </span>
                              <span className="text-[10px] text-natural-sub font-bold block mt-0.5">
                                {toLocalizedDigits(m.documents?.length || 0)} {tr('مدرک هویتی', 'وثيقة هوية', 'identity documents')}
                              </span>
                            </div>
                          </div>
                          <Eye className="w-4 h-4 text-primary" />
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Document Capture Modal inside Management View */}
            {selectedDocMemberId && members[selectedDocMemberId] && (
              <DocumentCaptureModal
                isOpen={isDocCaptureOpen}
                onClose={() => setIsDocCaptureOpen(false)}
                onSaveDocument={(newDoc) => {
                  const targetMember = members[selectedDocMemberId];
                  const updatedDocs = [...(targetMember.documents || []), newDoc];
                  const updatedTarget = {
                    ...targetMember,
                    documents: updatedDocs,
                  };
                  if (onSaveMemberDirect) {
                    onSaveMemberDirect(updatedTarget);
                  } else {
                    onEditMember(updatedTarget);
                  }
                  setIsDocCaptureOpen(false);
                }}
                memberName={getSafeMemberName(members[selectedDocMemberId])}
              />
            )}
          </div>
        )}

        {/* Tab Content: Dedicated Cemetery Map & PDF Document Management */}
        {adminSubTab === 'cemetery_map' && (
          <div className="flex-1 min-h-0 bg-white border border-natural-border/80 rounded-2xl p-3 sm:p-5 shadow-sm space-y-5 overflow-visible lg:overflow-y-auto">
            {/* Header */}
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-natural-border pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-amber-500 to-amber-700 text-slate-950 flex items-center justify-center shadow-md shadow-amber-500/20 shrink-0">
                  <MapPin className="w-5 h-5 text-white" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm sm:text-base font-black text-natural-dark">
                      {tr('مدیریت و بارگذاری نقشه رسمی آرامستان کاریان کهن', 'إدارة ورفع الخريطة الرسمية لمقبرة كاريان العتيقة', 'Ancient Karian Cemetery Map & PDF Manager')}
                    </h3>
                    <span className="text-[10px] bg-amber-100 text-amber-900 border border-amber-300 px-2.5 py-0.5 rounded-full font-black flex items-center gap-1">
                      <FileText className="w-3 h-3 text-rose-600" />
                      {tr('پشتیبانی از فایل PDF و تصاویر', 'يدعم ملفات PDF والصور', 'Supports PDF & Images')}
                    </span>
                  </div>
                  <p className="text-xs text-natural-sub mt-0.5 font-bold">
                    {tr(
                      'بارگذاری نقشه تفکیک قطعات، کروکی دستی و فایل‌های پی‌دی‌اف آرامستان با ذخیره‌سازی پرسرعت و پایدار',
                      'رفع خريطة توزيع القطاعات والكروكي اليدوي وملفات PDF للمقبرة بتخزين سريع ومستقر',
                      'Upload plot layouts, hand sketches, and PDF maps with fast persistent storage'
                    )}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 self-stretch sm:self-auto justify-end flex-wrap">
                {onOpenCemeteryMap && (
                  <button
                    type="button"
                    onClick={onOpenCemeteryMap}
                    className="px-3.5 py-2 bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-700 hover:to-teal-800 text-white rounded-xl text-xs font-black flex items-center gap-1.5 shadow-sm transition-all cursor-pointer active:scale-95"
                    title={tr('مشاهده مستقیم خروجی نقشه در پنجره آرامستان', 'معاينة الخريطة مباشرة في نافذة المقبرة', 'View map directly in the Cemetery Modal')}
                    id="btn-open-cemetery-from-admin"
                  >
                    <Eye className="w-4 h-4 text-emerald-200" />
                    <span>{tr('مشاهده در پنجره آرامستان', 'عرض في نافذة المقبرة', 'View in Cemetery Modal')}</span>
                  </button>
                )}

                {cemeteryMapRecord?.url && (
                  confirmDeleteCemeteryMap ? (
                    <div className="flex items-center gap-1.5 px-2.5 py-1.5 bg-rose-100 border border-rose-300 rounded-xl text-xs">
                      <span className="font-black text-rose-900">{tr('حذف نقشه؟', 'حذف الخريطة؟', 'Delete map?')}</span>
                      <button
                        type="button"
                        onClick={executeDeleteCemeteryMap}
                        className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-black cursor-pointer"
                      >
                        {tr('حذف شود', 'نعم، احذف', 'Delete')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteCemeteryMap(false)}
                        className="px-2.5 py-1 bg-white text-slate-700 border border-slate-300 rounded-lg font-bold cursor-pointer"
                      >
                        {tr('انصراف', 'إلغاء', 'Cancel')}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteCemeteryMap(true)}
                      className="px-3 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5"
                      title={tr('حذف نقشه بارگذاری‌شده', 'حذف الخريطة المرفوعة', 'Delete uploaded map')}
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>{tr('حذف نقشه', 'حذف الخريطة', 'Delete Map')}</span>
                    </button>
                  )
                )}
              </div>
            </div>

            {/* Active Status Banner */}
            <div className={`p-3.5 rounded-2xl border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs ${
              cemeteryMapRecord?.url
                ? 'bg-emerald-50/70 border-emerald-300 text-emerald-950'
                : 'bg-amber-50/70 border-amber-300 text-amber-950'
            }`}>
              <div className="flex items-center gap-2.5">
                <div className={`p-2 rounded-xl text-white shrink-0 ${
                  cemeteryMapRecord?.url ? 'bg-emerald-600' : 'bg-amber-500'
                }`}>
                  {cemeteryMapRecord?.url ? (
                    cemeteryMapRecord.fileType === 'pdf' ? <FileText className="w-4 h-4" /> : <ImageIcon className="w-4 h-4" />
                  ) : (
                    <AlertCircle className="w-4 h-4" />
                  )}
                </div>
                <div>
                  <div className="font-black flex items-center gap-2 flex-wrap">
                    <span>{tr('وضعیت نقشه در سامانه:', 'حالة الخريطة في المنصة:', 'Map Status:')}</span>
                    {cemeteryMapRecord?.url ? (
                      <span className="px-2.5 py-0.5 bg-emerald-600 text-white rounded-full text-[11px] font-black">
                        {cemeteryMapRecord.fileType === 'pdf'
                          ? tr('فایل سند PDF فعال است', 'ملف مستند PDF مفعّل', 'PDF Document Active')
                          : tr('تصویر نقشه آرامستان فعال است', 'صورة خريطة المقبرة مفعّلة', 'Cemetery Map Image Active')}
                      </span>
                    ) : (
                      <span className="px-2.5 py-0.5 bg-amber-600 text-white rounded-full text-[11px] font-black">
                        {tr('هنوز نقشه‌ای ثبت نشده است', 'لم تُسجّل خريطة بعد', 'No Map Uploaded Yet')}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-natural-sub mt-0.5 font-bold">
                    {cemeteryMapRecord?.url ? (
                      <span>
                        {tr('نام فایل:', 'اسم الملف:', 'Filename:')} <strong className="font-mono" dir="ltr">{cemeteryMapRecord.fileName}</strong>
                        {(cemeteryMapRecord.fileSizeBytes || cemeteryMapRecord.fileSize) && (
                          <span> ({formatLocalizedBytes(cemeteryMapRecord.fileSizeBytes, cemeteryMapRecord.fileSize)})</span>
                        )}
                        {' — '}{tr('ذخیره‌شده بدون محدودیت حجم با موتور پایگاه داده پرسرعت مرورگر (IndexedDB)', 'محفوظة بلا حدود للحجم عبر قاعدة بيانات المتصفح السريعة (IndexedDB)', 'Stored without size limits in browser IndexedDB')}
                      </span>
                    ) : (
                      <span>{tr('می‌توانید با استفاده از فرم زیر، فایل پی‌دی‌اف یا عکس نقشه را بارگذاری کنید.', 'يمكنك رفع ملف PDF أو صورة الخريطة باستخدام النموذج أدناه.', 'Use the options below to upload a PDF file or map image.')}</span>
                    )}
                  </div>
                </div>
              </div>

              {cemeteryMapRecord?.url && (
                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  <button
                    type="button"
                    onClick={() => downloadCemeteryFile(cemeteryMapRecord.url, cemeteryMapRecord.fileName || 'cemetery-map', language)}
                    className="px-3 py-1.5 bg-white text-emerald-800 border border-emerald-300 rounded-xl font-black text-xs hover:bg-emerald-100/50 transition-all cursor-pointer flex items-center gap-1 shadow-2xs"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{tr('دانلود فایل', 'تحميل الملف', 'Download')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openPdfInNewTab(cemeteryMapRecord.url, cemeteryMapRecord.fileName || tr('نقشه آرامستان کاریان کهن', 'خريطة مقبرة كاريان العتيقة', 'Ancient Karian Cemetery Map'), language)}
                    className="px-3 py-1.5 bg-emerald-700 text-white rounded-xl font-black text-xs hover:bg-emerald-800 transition-all cursor-pointer flex items-center gap-1 shadow-2xs"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>{tr('باز کردن در تب جدید (بزرگ و کامل)', 'فتح في تبويب جديد (بحجم كامل)', 'Open in New Tab')}</span>
                  </button>
                </div>
              )}
            </div>

            {/* Configurable Default Starting Generation for Deceased Graves Search */}
            <div className="p-3.5 rounded-2xl border border-indigo-200 bg-indigo-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div>
                <div className="font-black text-indigo-950">
                  {tr('نسل شروع پیش‌فرض در جستجوی مزارات درگذشتگان:', 'جيل البداية الافتراضي في البحث عن قبور المتوفين:', 'Default Starting Generation for Deceased Grave Search:')}
                </div>
                <div className="text-[11px] text-slate-600 mt-0.5">
                  {tr(
                    'تعیین کنید فهرست درگذشتگان در پنجره نقشه مزار به طور پیش‌فرض از چه نسلی به بعد نمایش داده شود (در خود پنجره هم قابل تغییر آنی است).',
                    'حدّد الجيل الافتراضي لبداية عرض قائمة المتوفين في نافذة خريطة المقبرة (مع إمكانية تغييره مباشرة داخل النافذة).',
                    'Choose the default starting generation shown in the Cemetery Map grave directory (can also be adjusted live inside the modal).'
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    void handleBatchUpdateFeaturesVisibility({ ...featuresVisibility, cemeteryMinGeneration: 1 });
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black border cursor-pointer transition-colors ${
                    (featuresVisibility.cemeteryMinGeneration ?? 50) <= 1
                      ? 'bg-emerald-600 text-white border-emerald-700'
                      : 'bg-white text-slate-700 border-indigo-300 hover:bg-indigo-100/60'
                  }`}
                >
                  {tr('همه نسل‌ها (۱ به بعد)', 'كل الأجيال (١+)', 'All Generations (1+)')}
                </button>
                <div className="flex items-center gap-1 bg-white border border-indigo-300 rounded-xl px-2 py-1">
                  <button
                    type="button"
                    onClick={() => {
                      const next = Math.max(1, (featuresVisibility.cemeteryMinGeneration ?? 50) - 1);
                      void handleBatchUpdateFeaturesVisibility({ ...featuresVisibility, cemeteryMinGeneration: next });
                    }}
                    className="w-6 h-6 rounded-lg bg-indigo-50 text-indigo-900 font-black flex items-center justify-center cursor-pointer hover:bg-indigo-100"
                  >
                    −
                  </button>
                  <span className="text-[11px] font-bold text-slate-500 px-0.5">
                    {tr('از نسل', 'من جيل', 'Gen')}
                  </span>
                  <input
                    type="number"
                    min={1}
                    max={200}
                    dir="ltr"
                    value={featuresVisibility.cemeteryMinGeneration ?? 50}
                    onChange={(e) => {
                      const val = Math.max(1, Math.min(200, parseInt(e.target.value, 10) || 1));
                      void handleBatchUpdateFeaturesVisibility({ ...featuresVisibility, cemeteryMinGeneration: val });
                    }}
                    className="w-12 text-center text-xs font-black bg-indigo-50/70 border border-indigo-200 rounded-lg py-0.5 text-indigo-950 focus:outline-none"
                  />
                  <span className="text-[11px] font-bold text-slate-500 px-0.5">
                    {tr('به بعد', 'فصاعداً', '+')}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const next = Math.min(200, (featuresVisibility.cemeteryMinGeneration ?? 50) + 1);
                      void handleBatchUpdateFeaturesVisibility({ ...featuresVisibility, cemeteryMinGeneration: next });
                    }}
                    className="w-6 h-6 rounded-lg bg-indigo-50 text-indigo-900 font-black flex items-center justify-center cursor-pointer hover:bg-indigo-100"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>

            {/* Upload Status Alert (if active) */}
            {cemeteryUploadStatus && (
              <div
                className={`p-3 rounded-xl text-xs font-black flex items-center justify-center gap-2 border ${
                  cemeteryUploadStatus.type === 'error'
                    ? 'bg-rose-100 border-rose-300 text-rose-950'
                    : cemeteryUploadStatus.type === 'success'
                    ? 'bg-emerald-100 border-emerald-300 text-emerald-950'
                    : 'bg-amber-100 border-amber-300 text-amber-950 animate-pulse'
                }`}
              >
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>{cemeteryUploadStatus.text}</span>
              </div>
            )}

            {/* Hidden File Input for uploading */}
            <input
              type="file"
              ref={cemeteryMapFileInputRef}
              onChange={handleCemeteryMapFileUpload}
              accept=".pdf,application/pdf,image/*"
              className="hidden"
            />

            {/* Upload Methods Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Method 1: Direct File Upload */}
              <div className="bg-amber-50/40 border-2 border-dashed border-amber-300 rounded-2xl p-4 sm:p-5 flex flex-col justify-between space-y-4 shadow-2xs">
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-amber-900">
                    <div className="p-2 bg-amber-500 text-white rounded-xl shrink-0">
                      <Upload className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-xs sm:text-sm font-black">
                        {tr('روش اول: آپلود مستقیم فایل از دستگاه (پیشنهادی)', 'الطريقة الأولى: رفع الملف مباشرة من الجهاز (موصى به)', 'Method 1: Direct Device Upload (Recommended)')}
                      </h4>
                      <p className="text-[11px] text-amber-950/80 font-bold">
                        {tr('پشتیبانی کامل از فایل‌های PDF، JPG، PNG، WebP، SVG', 'دعم كامل لملفات PDF وJPG وPNG وWebP وSVG', 'Full support for PDF, JPG, PNG, WebP, SVG')}
                      </p>
                    </div>
                  </div>

                  <p className="text-xs text-natural-sub leading-relaxed">
                    {tr(
                      'فایل نقشه یا کروکی را از رایانه یا تلفن همراه خود انتخاب کنید. سیستم به‌طور هوشمند فایل‌های PDF یا عکس‌های باکیفیت را در حافظه پرسرعت IndexedDB ذخیره می‌کند تا بدون محدودیت سهمیه ۱ مگابایتی سرور و بدون کاهش کیفیت در دسترس کاربران قرار گیرد.',
                      'اختر ملف الخريطة أو الكروكي من حاسوبك أو هاتفك. يحفظ النظام ملفات PDF والصور عالية الدقة في ذاكرة IndexedDB السريعة دون قيود الحجم أو فقدان الجودة.',
                      'Select a map image or PDF plan from your device. Large files are stored natively in IndexedDB at full quality without cloud size limits.'
                    )}
                  </p>
                </div>

                <div className="space-y-2 pt-2">
                  <button
                    type="button"
                    onClick={() => cemeteryMapFileInputRef.current?.click()}
                    className="w-full py-3 px-4 bg-gradient-to-r from-amber-500 via-amber-600 to-amber-700 hover:from-amber-600 hover:to-amber-800 text-white font-black text-xs sm:text-sm rounded-xl shadow-md hover:shadow-lg transition-all cursor-pointer flex items-center justify-center gap-2 active:scale-98"
                    id="btn-upload-cemetery-file"
                  >
                    <Upload className="w-4 h-4" />
                    <span>{tr('انتخاب و آپلود فایل نقشه (PDF یا عکس)', 'اختيار ورفع ملف الخريطة (PDF أو صورة)', 'Choose & Upload Map File (PDF or Image)')}</span>
                  </button>

                  <div className="flex items-center justify-center gap-3 text-[11px] text-natural-sub font-bold flex-wrap">
                    <span className="flex items-center gap-1">
                      <FileText className="w-3.5 h-3.5 text-rose-500" />
                      {tr('فایل سند PDF', 'ملف مستند PDF', 'PDF Document')}
                    </span>
                    <span>•</span>
                    <span className="flex items-center gap-1">
                      <ImageIcon className="w-3.5 h-3.5 text-emerald-600" />
                      {tr('تصاویر JPG / PNG / WEBP', 'صور JPG / PNG / WEBP', 'JPG / PNG / WEBP')}
                    </span>
                    <span>•</span>
                    <span>{tr('بدون محدودیت حجم', 'بلا حدود للحجم', 'Unlimited Size')}</span>
                  </div>
                </div>
              </div>

              {/* Method 2: Direct Internet URL */}
              <div className="bg-white border border-natural-border rounded-2xl p-4 sm:p-5 flex flex-col justify-between space-y-4 shadow-2xs">
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-natural-dark">
                    <div className="p-2 bg-indigo-600 text-white rounded-xl shrink-0">
                      <Globe className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-xs sm:text-sm font-black">
                        {tr('روش دوم: ثبت پیوند اینترنتی مستقیم (Direct URL)', 'الطريقة الثانية: إدخال رابط الإنترنت المباشر (Direct URL)', 'Method 2: Direct Internet URL')}
                      </h4>
                      <p className="text-[11px] text-natural-sub font-bold">
                        {tr('پیوند مستقیم فایل میزبانی‌شده در سرور، گوگل درایو یا هاست', 'رابط مباشر للملف المستضاف على خادم أو Google Drive', 'Direct link to a file hosted on a server or cloud drive')}
                      </p>
                    </div>
                  </div>

                  <p className="text-xs text-natural-sub leading-relaxed">
                    {tr(
                      'اگر فایل PDF یا تصویر نقشه آرامستان را در هاست شخصی، فضای ابری یا سرور دیگری آپلود کرده‌اید، می‌توانید نشانی اینترنتی مستقیم آن را در کادر زیر وارد و ذخیره فرمایید.',
                      'إذا قمت برفع ملف PDF أو صورة الخريطة على استضافة خاصة أو سحابية، أدخل الرابط المباشر أدناه واحفظه.',
                      'If you already host the cemetery PDF or map image online, paste its direct URL below and save.'
                    )}
                  </p>
                </div>

                <div className="space-y-2 pt-2">
                  <div className="relative">
                    <input
                      type="text"
                      dir="ltr"
                      placeholder="https://example.com/cemetery-map.pdf"
                      value={cemeteryDirectUrlInput}
                      onChange={(e) => setCemeteryDirectUrlInput(e.target.value)}
                      className="w-full px-3 py-2.5 bg-natural-footer/40 border border-natural-border rounded-xl text-xs font-mono text-natural-dark focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={handleSaveCemeteryDirectUrl}
                    className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-amber-300 font-black text-xs rounded-xl shadow-xs transition-all cursor-pointer flex items-center justify-center gap-1.5 active:scale-98"
                  >
                    <Check className="w-4 h-4 text-emerald-400" />
                    <span>{tr('ثبت و ذخیره نشانی اینترنتی نقشه', 'تسجيل وحفظ رابط الخريطة', 'Save Map URL')}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Live Preview Section */}
            <div className="border border-natural-border rounded-2xl p-4 sm:p-5 bg-natural-footer/20 space-y-3">
              <div className="flex items-center justify-between border-b border-natural-border/60 pb-3 flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <Eye className="w-4 h-4 text-amber-600" />
                  <h4 className="text-xs sm:text-sm font-black text-natural-dark">
                    {tr('پیش‌نمایش زنده نقشه و فایل آرامستان در همین صفحه', 'معاينة حية لخريطة وملف المقبرة في هذه الصفحة', 'Live Cemetery Map & File Preview')}
                  </h4>
                </div>
                {cemeteryMapRecord?.url && (
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-bold text-natural-sub">{tr('نوع محتوا:', 'نوع المحتوى:', 'Format:')}</span>
                    <span className="px-2.5 py-0.5 rounded-full font-black bg-amber-100 text-amber-900 border border-amber-300">
                      {cemeteryMapRecord.fileType === 'pdf'
                        ? tr('سند PDF', 'مستند PDF', 'PDF Document')
                        : tr('تصویر گرافیکی', 'صورة رسومية', 'Image')}
                    </span>
                  </div>
                )}
              </div>

              {cemeteryMapRecord?.url ? (
                cemeteryMapRecord.fileType === 'pdf' ? (
                  /* Embedded PDF Preview Frame */
                  <div className="space-y-2">
                    <div className="flex items-center justify-between px-3 py-2 bg-slate-900 text-white rounded-t-xl text-xs flex-wrap gap-2">
                      <div className="flex items-center gap-2">
                        <FileText className="w-4 h-4 text-rose-400" />
                        <span className="font-black">{tr('پیش‌نمایش سند PDF نقشه آرامستان', 'معاينة مستند PDF لخريطة المقبرة', 'Cemetery Map PDF Preview')}</span>
                        <span className="text-[11px] text-slate-400 font-mono" dir="ltr">({cemeteryMapRecord.fileName})</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openPdfInNewTab(cemeteryMapRecord.url, cemeteryMapRecord.fileName || tr('نقشه آرامستان کاریان کهن', 'خريطة مقبرة كاريان العتيقة', 'Ancient Karian Cemetery Map'), language)}
                          className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-amber-300 rounded-lg text-xs font-black flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>{tr('باز کردن در تب جدید (کامل و بزرگ)', 'فتح في تبويب جديد (بحجم كامل)', 'Open in New Tab')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadCemeteryFile(cemeteryMapRecord.url, cemeteryMapRecord.fileName || 'cemetery-map.pdf', language)}
                          className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-black flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>{tr('دانلود PDF', 'تحميل PDF', 'Download PDF')}</span>
                        </button>
                      </div>
                    </div>
                    <div className="w-full h-[550px] bg-slate-950 rounded-b-xl overflow-hidden border border-slate-800 shadow-inner">
                      <PdfCanvasViewer
                        url={cemeteryMapRecord.url}
                        fileName={cemeteryMapRecord.fileName}
                        onOpenNewTab={() =>
                          openPdfInNewTab(
                            cemeteryMapRecord.url,
                            cemeteryMapRecord.fileName || tr('نقشه آرامستان کاریان کهن', 'خريطة مقبرة كاريان العتيقة', 'Ancient Karian Cemetery Map'),
                            language
                          )
                        }
                        onDownload={() =>
                          downloadCemeteryFile(
                            cemeteryMapRecord.url,
                            cemeteryMapRecord.fileName || 'cemetery-map.pdf',
                            language
                          )
                        }
                        minHeightClassName="h-full"
                      />
                    </div>
                  </div>
                ) : (
                  /* Image Preview */
                  <div className="space-y-2">
                    <div className="relative bg-slate-950 rounded-2xl overflow-hidden border border-slate-800 p-2 flex items-center justify-center min-h-[350px] max-h-[600px]">
                      <img
                        src={cemeteryMapRecord.url}
                        alt={tr('پیش‌نمایش نقشه آرامستان', 'معاينة خريطة المقبرة', 'Cemetery Map Preview')}
                        className="max-h-[550px] max-w-full object-contain rounded-xl shadow-xl"
                      />
                    </div>
                    <div className="flex items-center justify-between text-xs text-natural-sub px-1">
                      <span>{tr('نام فایل:', 'اسم الملف:', 'Filename:')} <strong className="font-mono text-natural-dark" dir="ltr">{cemeteryMapRecord.fileName}</strong></span>
                      {(cemeteryMapRecord.fileSizeBytes || cemeteryMapRecord.fileSize) && (
                        <span>{tr('حجم فایل:', 'حجم الملف:', 'File Size:')} {formatLocalizedBytes(cemeteryMapRecord.fileSizeBytes, cemeteryMapRecord.fileSize)}</span>
                      )}
                    </div>
                  </div>
                )
              ) : (
                <div className="text-center py-12 bg-white/70 border border-dashed border-natural-border rounded-xl space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
                    <MapPin className="w-6 h-6" />
                  </div>
                  <div>
                    <h5 className="text-xs sm:text-sm font-black text-natural-dark">
                      {tr('هنوز هیچ نقشه یا فایل PDF آپلود نشده است', 'لم يتم رفع أي خريطة أو ملف PDF بعد', 'No Map or PDF Uploaded Yet')}
                    </h5>
                    <p className="text-[11px] text-natural-sub mt-1 max-w-md mx-auto">
                      {tr('برای بارگذاری نقشه رسمی آرامستان کاریان کهن، از دکمه «انتخاب و آپلود فایل» در بالا استفاده کنید.', 'لرفع الخريطة الرسمية لمقبرة كاريان العتيقة، استخدم زر «اختيار ورفع الملف» أعلاه.', 'Use the "Choose & Upload Map File" button above to upload the official Karian cemetery plan.')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => cemeteryMapFileInputRef.current?.click()}
                    className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs rounded-xl shadow-xs inline-flex items-center gap-1.5 cursor-pointer active:scale-95"
                  >
                    <Upload className="w-4 h-4" />
                    <span>{tr('آپلود اولین نقشه آرامستان', 'رفع أول خريطة للمقبرة', 'Upload First Cemetery Map')}</span>
                  </button>
                </div>
              )}
            </div>

            {/* Technical Information & Guidelines */}
            <div className="p-4 bg-slate-50 dark:bg-slate-900/40 rounded-2xl border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 space-y-2">
              <h5 className="font-black flex items-center gap-2 text-slate-900 dark:text-white">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                {tr('راهنمای فنی مدیر سامانه:', 'الدليل الفني لمدير المنصة:', 'Technical Notes for Admins:')}
              </h5>
              <ul className="list-disc list-inside space-y-1.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                <li>
                  <strong>{tr('چرا فایل PDF اضافه شد؟', 'لماذا تم دعم ملفات PDF؟', 'Why PDF support?')}</strong>{' '}
                  {tr(
                    'نقشه‌های کاداستر، مهندسی و کروکی‌های رسمی مزارها معمولاً به صورت اسناد PDF در اختیار متولیان است. با قابلیت جدید، نیازی به تبدیل فایل به عکس نیست و سند مستقیماً بارگذاری و لود می‌شود.',
                    'تتوفر الخرائط الهندسية والخطط الرسمية للمقابر غالباً بصيغة PDF، وبفضل هذا الدعم يمكن رفعها وعرضها مباشرة دون تحويلها إلى صور.',
                    'Cadastral and architectural cemetery plans are commonly distributed as PDFs and can now be uploaded and viewed directly without conversion.'
                  )}
                </li>
                <li>
                  <strong>{tr('حل مشکل محدودیت حجم:', 'تجاوز قيود الحجم:', 'No Storage Limits:')}</strong>{' '}
                  {tr(
                    'فایل‌ها در پایگاه داده مستقل مرورگر (IndexedDB) ثبت می‌شوند که محدودیت حجم ۱ مگابایت فایربیس و خطای QuotaExceeded در localStorage روی آن اعمال نمی‌شود.',
                    'تُحفظ الملفات في قاعدة بيانات المتصفح المستقلة (IndexedDB) لتجاوز قيود الحجم في السحابة والتخزين المحلي.',
                    'Files are persisted inside IndexedDB so large high-resolution maps bypass 1 MB cloud and localStorage quota caps.'
                  )}
                </li>
                <li>
                  <strong>{tr('قابلیت‌های کاربران:', 'مزايا الزوار:', 'Visitor Capabilities:')}</strong>{' '}
                  {tr(
                    'کاربران در پنجره آرامستان می‌توانند فایل را مشاهده، زوم، دانلود یا در صفحه اختصاصی چاپ نمایند.',
                    'يمكن للمستخدمين في نافذة المقبرة عرض الخريطة وتكبيرها وتحميلها أو طباعتها.',
                    'Visitors in the Cemetery Modal can view, zoom, download, or print the uploaded plan.'
                  )}
                </li>
              </ul>
            </div>
          </div>
        )}

        {/* Tab Content: Hidden Members */}
        {adminSubTab === 'hidden' && (
          <div className="flex-1 min-h-0 bg-white border border-natural-border/80 rounded-2xl p-3 sm:p-5 shadow-sm space-y-4 overflow-visible lg:overflow-y-auto">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-natural-border pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-amber-100 text-amber-900 rounded-xl">
                  <EyeOff className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs font-black text-natural-dark">
                    {tr('مدیریت اعضای مخفی‌شده در شجره‌نامه', 'إدارة الأعضاء المخفيين في الشجرة', 'Manage Hidden Tree Members')}
                  </h3>
                  <p className="text-[10px] text-natural-sub">
                    {tr('مدیریت وضعیت نمایش افراد و بازگرداندن اعضای مخفی به نمای درختی', 'إدارة حالة ظهور الأفراد وإعادة إظهار المخفيين في عرض الشجرة', 'Manage member visibility and restore hidden members to the tree canvas')}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 self-stretch sm:self-auto justify-between">
                <span className="text-[11px] font-bold px-2.5 py-1 bg-amber-50 text-amber-900 border border-amber-200 rounded-lg">
                  {toLocalizedDigits(String(hiddenCount))} {tr('عضو مخفی', 'عضو مخفي', 'hidden members')}
                </span>
                {hiddenCount > 0 && onUnhideAllMembers && (
                  <button
                    type="button"
                    onClick={onUnhideAllMembers}
                    className="px-3 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer active:scale-95"
                    title={tr('آشکارسازی و نمایش مجدد تمام اعضای مخفی‌شده', 'إعادة إظهار جميع الأعضاء المخفيين', 'Unhide all hidden members')}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>{tr('آشکارسازی همه', 'إظهار الجميع', 'Unhide All')}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Filter Tabs & Search inside Hidden Manager */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
              {/* Filter Buttons */}
              <div className="flex items-center gap-1 bg-natural-footer/40 p-1 rounded-xl border border-natural-border/50 text-xs w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => setHiddenFilter('hidden')}
                  className={`px-3 py-1 rounded-lg font-bold transition-all text-xs cursor-pointer flex-1 sm:flex-none ${
                    hiddenFilter === 'hidden'
                      ? 'bg-amber-500 text-white shadow-xs'
                      : 'text-natural-sub hover:text-natural-dark'
                  }`}
                >
                  {tr('مخفی‌شده‌ها', 'المخفيون', 'Hidden')} ({toLocalizedDigits(String(hiddenCount))})
                </button>
                <button
                  type="button"
                  onClick={() => setHiddenFilter('visible')}
                  className={`px-3 py-1 rounded-lg font-bold transition-all text-xs cursor-pointer flex-1 sm:flex-none ${
                    hiddenFilter === 'visible'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-natural-sub hover:text-natural-dark'
                  }`}
                >
                  {tr('نمایان‌ها', 'الظاهرون', 'Visible')} ({toLocalizedDigits(String(membersList.length - hiddenCount))})
                </button>
                <button
                  type="button"
                  onClick={() => setHiddenFilter('all')}
                  className={`px-3 py-1 rounded-lg font-bold transition-all text-xs cursor-pointer flex-1 sm:flex-none ${
                    hiddenFilter === 'all'
                      ? 'bg-primary text-white shadow-xs'
                      : 'text-natural-sub hover:text-natural-dark'
                  }`}
                >
                  {tr('همه اعضا', 'جميع الأعضاء', 'All')} ({toLocalizedDigits(String(membersList.length))})
                </button>
              </div>

              {/* Search input */}
              <div className="relative w-full sm:w-56">
                <input
                  type="text"
                  placeholder={tr('جستجو در لیست...', 'البحث في القائمة...', 'Search list...')}
                  value={hiddenSearchQuery}
                  onChange={(e) => setHiddenSearchQuery(e.target.value)}
                  className={`w-full ${isRtl ? 'pl-8 pr-3 text-right' : 'pr-8 pl-3 text-left'} py-1.5 border border-natural-border/80 rounded-xl text-xs text-natural-dark placeholder-natural-sub bg-natural-bg/30 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary`}
                />
                <Search className={`absolute ${isRtl ? 'left-2.5' : 'right-2.5'} top-2 w-3.5 h-3.5 text-natural-sub`} />
              </div>
            </div>

            {/* Members List with Hide/Unhide Toggle */}
            <div className="max-h-96 overflow-y-auto divide-y divide-natural-border/50 border border-natural-border/60 rounded-xl bg-natural-bg/10 px-2">
              {hiddenMembersFiltered.length === 0 ? (
                <div className="p-6 text-center text-xs text-natural-sub font-medium">
                  {hiddenFilter === 'hidden' && hiddenCount === 0
                    ? tr('در حال حاضر هیچ عضوی در شجره‌نامه مخفی نشده است.', 'لا يوجد أي عضو مخفي في الشجرة حالياً.', 'No members are currently hidden in the tree.')
                    : tr('هیچ عضوی با این مشخصات یافت نشد.', 'لم يتم العثور على أي عضو بهذه البيانات.', 'No matching members found.')}
                </div>
              ) : (
                hiddenMembersFiltered.map((m) => {
                  const isHidden = hiddenSet.has(m.id);
                  return (
                    <div
                      key={`hidden_mgr_${m.id}`}
                      className="py-2.5 px-1 flex items-center justify-between hover:bg-natural-footer/20 transition-colors"
                    >
                      {/* Status & Toggle Action */}
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border flex items-center gap-1 ${
                            isHidden
                              ? 'bg-amber-100 text-amber-900 border-amber-300'
                              : 'bg-emerald-100 text-emerald-900 border-emerald-300'
                          }`}
                        >
                          {isHidden ? (
                            <>
                              <EyeOff className="w-3 h-3 text-amber-700" />
                              <span>{tr('مخفی در درختی', 'مخفي في الشجرة', 'Hidden in Tree')}</span>
                            </>
                          ) : (
                            <>
                              <Eye className="w-3 h-3 text-emerald-700" />
                              <span>{tr('نمایان در درختی', 'ظاهر في الشجرة', 'Visible in Tree')}</span>
                            </>
                          )}
                        </span>

                        {onToggleHideMember && (
                          <button
                            type="button"
                            onClick={() => onToggleHideMember(m.id)}
                            className={`px-2.5 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1 border shadow-2xs active:scale-95 ${
                              isHidden
                                ? 'bg-amber-600 hover:bg-amber-700 text-white border-amber-600'
                                : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
                            }`}
                            title={isHidden ? tr('بازگرداندن و نمایش مجدد در شجره‌نامه', 'إعادة الإظهار في الشجرة', 'Restore to family tree') : tr('مخفی‌سازی در شجره‌نامه', 'إخفاء في الشجرة', 'Hide in family tree')}
                          >
                            {isHidden ? (
                              <>
                                <Eye className="w-3.5 h-3.5" />
                                <span>{tr('آشکارسازی', 'إظهار', 'Unhide')}</span>
                              </>
                            ) : (
                              <>
                                <EyeOff className="w-3.5 h-3.5" />
                                <span>{tr('مخفی‌سازی', 'إخفاء', 'Hide')}</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>

                      {/* Member Details */}
                      <div className={isRtl ? 'text-right' : 'text-left'}>
                        <span className="font-bold text-xs text-natural-dark block">
                          {getSafeMemberName(m)}
                        </span>
                        <span className="text-[10px] text-natural-sub">
                          {m.gender === 'male' ? tr('مرد', 'ذكر', 'Male') : tr('زن', 'أنثى', 'Female')}
                          {m.birthDate && !isMemberProtectedFemale(m) ? ` • ${tr('متولد', 'مواليد', 'b.')} ${toLocalizedDigits(m.birthDate)}` : ''}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* Tab Content: Visit Statistics */}
        {adminSubTab === 'visits' && (
          <div className="flex-1 min-h-0 overflow-visible lg:overflow-y-auto">
            <ErrorBoundary fallbackTitle={tr('خطا در بارگذاری آمار بازدید', 'خطأ في تحميل إحصاءات الزيارات', 'Error loading visit analytics')}>
              <VisitStatsView />
            </ErrorBoundary>
          </div>
        )}

        {/* Tab Content: SEO & Search Indexing Report */}
        {adminSubTab === 'seo' && (
          <div className="flex-1 min-h-0 overflow-visible lg:overflow-y-auto">
            <ErrorBoundary fallbackTitle={tr('خطا در بارگذاری گزارش سئو', 'خطأ في تحميل تقرير SEO', 'Error loading SEO report')}>
              <SeoReportPanel members={safeMembers} selectedMemberId={selectedMemberId} />
            </ErrorBoundary>
          </div>
        )}


        {/* Tab Content: Settings & Backup */}
        {adminSubTab === 'settings' && (
          !isSuperAdmin ? (
            <div className="flex-1 min-h-0 bg-white border-2 border-dashed border-amber-300 rounded-3xl p-6 sm:p-10 text-center space-y-5 max-w-xl mx-auto shadow-sm my-4 animate-in fade-in zoom-in-95 duration-200">
              <div className="w-16 h-16 bg-gradient-to-tr from-amber-500/20 to-amber-600/30 text-amber-700 rounded-2xl flex items-center justify-center mx-auto shadow-sm">
                <Lock className="w-8 h-8" />
              </div>
              <div className="space-y-2">
                <span className="inline-block px-3 py-1 bg-amber-100 text-amber-900 rounded-full text-xs font-black">
                  {tr('دسترسی محدود • نیاز به رمز مدیر ارشد', 'صلاحية محدودة • يتطلب كلمة مرور المدير الأعلى', 'Restricted Access • Super Admin Password Required')}
                </span>
                <h3 className="text-base sm:text-lg font-black text-natural-dark">
                  {tr('تنظیمات کلی، پشتیبان‌گیری و پایگاه داده', 'الإعدادات العامة والنسخ الاحتياطي وقاعدة البيانات', 'General Settings, Backup & Database')}
                </h3>
                <p className="text-xs text-natural-sub leading-relaxed max-w-md mx-auto">
                  {tr(
                    'شما در حال حاضر با سطح دسترسی «ثبت و ویرایش اطلاعات» وارد شده‌اید.',
                    'أنت مسجل حالياً بصلاحية «تسجيل وتعديل البيانات».',
                    'You are currently signed in with Editor access.'
                  )}
                  <br />
                  {tr(
                    'بخش‌های ثبت اعضا، ویرایش مشخصات، تأیید درخواست‌ها و مدیریت اسناد برای شما فعال هستند.',
                    'أقسام إضافة الأعضاء وتعديل البيانات ومراجعة الطلبات وإدارة الوثائق متاحة لك.',
                    'Adding members, editing profiles, reviewing proposals, and managing documents are enabled.'
                  )}
                  <br />
                  {tr(
                    'بخش پشتیبان‌گیری، همگام‌سازی ابری، تنظیمات قالب و پیکربندی سیستم نیازمند ورود رمز مدیر ارشد است.',
                    'أقسام النسخ الاحتياطي والمزامنة السحابية وإعدادات المظهر وتكوين النظام تتطلب كلمة مرور المدير الأعلى.',
                    'Backups, cloud sync, visual themes, and system configuration require the Super Admin password.'
                  )}
                </p>
              </div>

              {/* In-place quick unlock form */}
              <form onSubmit={handleUpgradeToSuper} className="max-w-xs mx-auto space-y-3 pt-2">
                <div className="relative">
                  <input
                    type="password"
                    value={upgradePassword}
                    onChange={(e) => {
                      setUpgradePassword(e.target.value);
                      setUpgradeError('');
                    }}
                    placeholder={tr('رمز عبور مدیر ارشد', 'كلمة مرور المدير الأعلى', 'Super Admin Password')}
                    autoComplete="current-password"
                    className="w-full px-4 py-2.5 border border-natural-border rounded-xl text-center font-mono tracking-widest text-sm bg-natural-footer/30 focus:outline-none focus:ring-2 focus:ring-amber-500 text-natural-dark"
                  />
                </div>
                {upgradeError && (
                  <p className="text-xs text-rose-600 font-bold">{upgradeError}</p>
                )}
                <button
                  type="submit"
                  className="w-full py-2.5 bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-700 hover:to-amber-800 text-white rounded-xl text-xs font-black shadow-md transition-all active:scale-95 cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>{tr('تأیید رمز و بازگشایی کلیه تنظیمات', 'تأكيد كلمة المرور وفتح جميع الإعدادات', 'Verify Password & Unlock All Settings')}</span>
                </button>
              </form>
            </div>
          ) : (
            <div className="flex-1 min-h-0 flex flex-col space-y-4 overflow-visible lg:overflow-y-auto" id="admin-settings-workspace">
              {/* Clean 4-Section Settings Navigation (1-level horizontal bar, scrollable on mobile) */}
              <div
                className="flex items-center gap-1.5 overflow-x-auto no-scrollbar p-1.5 bg-white dark:bg-slate-900 rounded-2xl border border-natural-border dark:border-slate-800 shadow-xs shrink-0"
                id="admin-settings-section-tabs"
              >
                <button
                  type="button"
                  onClick={() => setSettingsSectionTab('visibility')}
                  className={`shrink-0 min-h-[44px] px-3.5 sm:px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
                    settingsSectionTab === 'visibility'
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-natural-sub dark:text-slate-300 hover:bg-natural-footer/60 dark:hover:bg-slate-800 hover:text-natural-dark dark:hover:text-white'
                  }`}
                  id="settings-tab-visibility"
                >
                  <Eye className="w-4 h-4" />
                  <span>{tr('کنترل نمایش برای عموم', 'التحكم بالظهور للعامة', 'Public Visibility')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSettingsSectionTab('appearance')}
                  className={`shrink-0 min-h-[44px] px-3.5 sm:px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
                    settingsSectionTab === 'appearance'
                      ? 'bg-primary text-white shadow-sm'
                      : 'text-natural-sub dark:text-slate-300 hover:bg-natural-footer/60 dark:hover:bg-slate-800 hover:text-natural-dark dark:hover:text-white'
                  }`}
                  id="settings-tab-appearance"
                >
                  <Palette className="w-4 h-4" />
                  <span>{tr('ظاهر، فونت و چیدمان', 'المظهر والخطوط والتخطيط', 'Appearance & Layout')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSettingsSectionTab('community')}
                  className={`shrink-0 min-h-[44px] px-3.5 sm:px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
                    settingsSectionTab === 'community'
                      ? 'bg-emerald-700 text-white shadow-sm'
                      : 'text-natural-sub dark:text-slate-300 hover:bg-natural-footer/60 dark:hover:bg-slate-800 hover:text-natural-dark dark:hover:text-white'
                  }`}
                  id="settings-tab-community"
                >
                  <BookOpen className="w-4 h-4" />
                  <span>{tr('محفل قرآن، گردهمایی و صندوق خیریه', 'القرآن واللقاء وصندوق الخيرات', 'Quran, Reunion & Charity')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSettingsSectionTab('ads')}
                  className={`shrink-0 min-h-[44px] px-3.5 sm:px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
                    settingsSectionTab === 'ads'
                      ? 'bg-amber-600 text-white shadow-sm'
                      : 'text-natural-sub dark:text-slate-300 hover:bg-natural-footer/60 dark:hover:bg-slate-800 hover:text-natural-dark dark:hover:text-white'
                  }`}
                  id="settings-tab-community-ads"
                >
                  <Megaphone className="w-4 h-4" />
                  <span>{tr('تبلیغات شما', 'إعلاناتكم', 'Your Ads')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSettingsSectionTab('chat')}
                  className={`shrink-0 min-h-[44px] px-3.5 sm:px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
                    settingsSectionTab === 'chat'
                      ? 'bg-[#1B4332] text-white shadow-sm'
                      : 'text-natural-sub dark:text-slate-300 hover:bg-natural-footer/60 dark:hover:bg-slate-800 hover:text-natural-dark dark:hover:text-white'
                  }`}
                  id="settings-tab-family-chat"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>{tr('چت خانوادگی', 'الدردشة العائلية', 'Family Chat')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSettingsSectionTab('system')}
                  className={`shrink-0 min-h-[44px] px-3.5 sm:px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
                    settingsSectionTab === 'system'
                      ? 'bg-slate-900 dark:bg-amber-600 text-white shadow-sm'
                      : 'text-natural-sub dark:text-slate-300 hover:bg-natural-footer/60 dark:hover:bg-slate-800 hover:text-natural-dark dark:hover:text-white'
                  }`}
                  id="settings-tab-system"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>{tr('همگام‌سازی، اعلان‌ها، امنیت و پشتیبان', 'المزامنة والتنبيهات والأمان والنسخ', 'Sync, Alerts, Privacy & Backup')}</span>
                </button>
              </div>

              {/* Section 1: Public Site & Profile Visibility Control Center */}
              {settingsSectionTab === 'visibility' && (
                <SiteVisibilityControlCenter
                  featuresVisibility={featuresVisibility}
                  onToggleFeature={handleToggleFeature}
                  onBatchUpdateFeaturesVisibility={handleBatchUpdateFeaturesVisibility}
                  cardDisplayConfig={cardDisplayConfig}
                  onUpdateCardDisplayConfig={onUpdateCardDisplayConfig}
                  memberDetailDisplayConfig={memberDetailDisplayConfig}
                  onUpdateMemberDetailDisplayConfig={onUpdateMemberDetailDisplayConfig}
                  privacyShieldEnabled={privacyShieldEnabled}
                  onJumpToCemeteryMapTab={() => setAdminSubTab('cemetery_map')}
                  onJumpToQuranSection={() => setSettingsSectionTab('community')}
                  onJumpToPrivacySection={() => setSettingsSectionTab('system')}
                  onJumpToCharitySection={() => setSettingsSectionTab('community')}
                  onJumpToAdsSection={() => setSettingsSectionTab('ads')}
                />
              )}

              {/* Section 2: Appearance, Fonts, Theme & Tree Canvas Layout */}
              {settingsSectionTab === 'appearance' && (
                <VisualAndTypographySettings
                  currentFont={currentFont}
                  onSelectFont={handleSelectFont}
                  themeMode={themeMode}
                  onSelectThemeMode={onSelectThemeMode}
                  nightStartHour={nightStartHour}
                  onSetNightStartHour={onSetNightStartHour}
                  nightEndHour={nightEndHour}
                  onSetNightEndHour={onSetNightEndHour}
                  cardDisplayConfig={cardDisplayConfig}
                  onUpdateCardDisplayConfig={onUpdateCardDisplayConfig}
                  theme={theme}
                  onSelectTheme={onSelectTheme}
                  bgPattern={bgPattern}
                  onSelectBgPattern={onSelectBgPattern}
                  connectorStyle={connectorStyle}
                  onSelectConnectorStyle={onSelectConnectorStyle}
                  cardScale={cardScale}
                  onSelectCardScale={onSelectCardScale}
                  treeOrientation={treeOrientation}
                  onSelectTreeOrientation={onSelectTreeOrientation}
                  nodeHorizontalSpacing={nodeHorizontalSpacing}
                  onSelectNodeHorizontalSpacing={onSelectNodeHorizontalSpacing}
                  nodeVerticalSpacing={nodeVerticalSpacing}
                  onSelectNodeVerticalSpacing={onSelectNodeVerticalSpacing}
                  showGrid={showGrid}
                  onToggleShowGrid={onToggleShowGrid}
                  genderBorders={genderBorders}
                  onToggleGenderBorders={onToggleGenderBorders}
                  animatedFlow={animatedFlow}
                  onToggleAnimatedFlow={onToggleAnimatedFlow}
                  isLiteMode={isLiteMode}
                  onToggleLiteMode={onToggleLiteMode}
                  nodeIcon={nodeIcon}
                  onSelectNodeIcon={onSelectNodeIcon}
                  focalMemberId={focalMemberId}
                  onSelectFocalMemberId={onSelectFocalMemberId}
                  initialZoomLevel={initialZoomLevel}
                  onSelectInitialZoomLevel={onSelectInitialZoomLevel}
                  members={members}
                  membersList={membersList}
                  getSafeMemberOptionLabel={(m) => getSafeMemberOptionLabel(m)}
                />
              )}

              {/* Section 3: Community Programs (Annual Family Reunion + Weekly Quran Gathering) */}
              {settingsSectionTab === 'community' && (
                <div className="space-y-4">
                  {/* Family Reunion & Gathering Summary Card */}
                  <div
                    className="bg-white dark:bg-slate-900 border border-purple-200/80 dark:border-purple-900/60 rounded-2xl p-4 sm:p-5 space-y-4 shadow-sm"
                    id="card-reunion-settings"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-purple-100 dark:border-slate-800 pb-2.5">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-xl bg-purple-500/15 text-purple-700 dark:text-purple-300 flex items-center justify-center font-black shrink-0">
                          <Users className="w-4 h-4" />
                        </div>
                        <div>
                          <h3 className="text-xs sm:text-sm font-black text-natural-dark dark:text-white flex flex-wrap items-center gap-2">
                            <span>{tr('سامانه گردهمایی سالانه و همایش فامیل', 'نظام اللقاء السنوي واجتماع العائلة', 'Annual Family Reunion & Gathering')}</span>
                            <span className="text-[10px] bg-purple-100 dark:bg-purple-950/70 text-purple-800 dark:text-purple-200 font-bold px-2 py-0.5 rounded-full">
                              {tr('کاریان کهن', 'كاريان العتيقة', 'Ancient Karian')}
                            </span>
                          </h3>
                          <p className="text-[10.5px] text-natural-sub dark:text-slate-400 mt-0.5">
                            {tr('تنظیم تاریخ، زمان‌بندی، محل برگزاری، ظرفیت پذیرش و تأیید یا رد شرکت‌کنندگان', 'تحديد التاريخ والجدول والموقع والسعة والموافقة على المشاركين أو رفضهم', 'Configure schedule, venue, capacity, and approve or decline attendees')}
                          </p>
                        </div>
                      </div>

                      {reunionStats.pending > 0 ? (
                        <span className="text-[10.5px] font-bold px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-800 flex items-center gap-1.5 tabular-nums">
                          <Clock className="w-3.5 h-3.5 text-amber-600" />
                          <span>{toLocalizedDigits(reunionStats.pending)} {tr('نفر در انتظار تأیید یا رد', 'بانتظار التأكيد أو الرفض', 'pending review')}</span>
                        </span>
                      ) : (
                        <span className="text-[10.5px] font-bold px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800">
                          {tr('وضعیت پذیرش فعال است', 'التسجيل مفتوح ونشط', 'Registration Active')}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 tabular-nums">
                      <div className="p-3 bg-natural-footer/20 dark:bg-slate-800/60 rounded-xl border border-natural-border/60 dark:border-slate-700 text-xs space-y-1">
                        <span className="text-natural-sub dark:text-slate-400 font-bold text-[10.5px] flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5 text-amber-600" />
                          <span>{tr('تاریخ برگزاری همایش:', 'تاريخ انعقاد اللقاء:', 'Reunion Date:')}</span>
                        </span>
                        <div className="font-bold text-natural-dark dark:text-white text-xs">
                          {reunionSettings?.dateStr
                            ? getLocalizedText(reunionSettings.dateStr, language)
                            : tr('۱۵ فروردین ۱۴۰۵ - کاریان کهن', '١٥ فروردين ١٤٠٥ - كاريان العتيقة', 'Farvardin 15, 1405 - Ancient Karian')}
                        </div>
                      </div>

                      <div className="p-3 bg-natural-footer/20 dark:bg-slate-800/60 rounded-xl border border-natural-border/60 dark:border-slate-700 text-xs space-y-1">
                        <span className="text-natural-sub dark:text-slate-400 font-bold text-[10.5px] flex items-center gap-1">
                          <Users className="w-3.5 h-3.5 text-primary" />
                          <span>{tr('آمار ثبت‌نام و تأییدها:', 'إحصاءات التسجيل والتأكيدات:', 'Registration Stats:')}</span>
                        </span>
                        <div className="font-bold text-natural-dark dark:text-white text-xs flex flex-wrap items-center gap-1.5">
                          <span>{toLocalizedDigits(reunionStats.total)} {tr('متقاضی', 'متقدم', 'applicants')}</span>
                          <span>•</span>
                          <span className="text-emerald-700 dark:text-emerald-300 font-black">{toLocalizedDigits(reunionStats.approved)} {tr('تأیید شده', 'مؤكد', 'approved')}</span>
                          <span>•</span>
                          <span className="text-amber-700 dark:text-amber-300 font-black">{toLocalizedDigits(reunionStats.pending)} {tr('در انتظار', 'قيد الانتظار', 'pending')}</span>
                        </div>
                      </div>

                      <div className="p-3 bg-natural-footer/20 dark:bg-slate-800/60 rounded-xl border border-natural-border/60 dark:border-slate-700 text-xs space-y-1">
                        <span className="text-natural-sub dark:text-slate-400 font-bold text-[10.5px] flex items-center gap-1">
                          <Sliders className="w-3.5 h-3.5 text-purple-600" />
                          <span>{tr('محل و ظرفیت سالن:', 'الموقع وسعة القاعة:', 'Venue & Capacity:')}</span>
                        </span>
                        <div
                          className="font-bold text-natural-dark dark:text-white text-xs truncate"
                          title={reunionSettings?.venueAddress
                            ? getLocalizedText(reunionSettings.venueAddress, language)
                            : tr('مجتمع فرهنگی و حسینیه اعظم مشایخ', 'المجمع الثقافي للمشايخ', 'Mashayekh Cultural Hall')}
                        >
                          {reunionSettings?.location
                            ? getLocalizedText(reunionSettings.location, language)
                            : tr('کاریان کهن', 'كاريان العتيقة', 'Ancient Karian')}{' '}
                          ({toLocalizedDigits(reunionSettings?.maxCapacity || 450)} {tr('نفر', 'شخص', 'guests')})
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setSettingsSectionTab('visibility')}
                        className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300 hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>{tr('مدیریت نمایش عمومی در تب کنترل نمایش', 'إدارة الظهور للعامة في تبويب التحكم', 'Manage public visibility in Visibility tab')}</span>
                      </button>

                      {onOpenReunionHub && (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onOpenReunionHub('settings')}
                            className="min-h-[44px] py-2 px-3.5 bg-primary hover:bg-primary-hover text-white rounded-xl text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer shadow-2xs"
                            id="btn-open-reunion-admin-settings"
                          >
                            <Sliders className="w-3.5 h-3.5" />
                            <span>{tr('تنظیمات و تایید/رد افراد', 'الإعدادات والموافقة/الرفض', 'Settings & Attendee Review')}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onOpenReunionHub('hub')}
                            className="min-h-[44px] py-2 px-3 bg-purple-50 hover:bg-purple-100 dark:bg-purple-950/60 dark:hover:bg-purple-900/60 text-purple-900 dark:text-purple-200 border border-purple-200 dark:border-purple-800 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
                            id="btn-open-reunion-public-hub"
                          >
                            <Users className="w-3.5 h-3.5 text-purple-700 dark:text-purple-300" />
                            <span>{tr('مشاهده صفحه گردهمایی', 'عرض صفحة اللقاء', 'View Reunion Hub')}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Weekly Quran Gathering Card */}
                  <QuranManagementCard
                    members={safeMembers}
                    membersList={membersList}
                    isQuranVisible={featuresVisibility.showQuranGathering !== false}
                    onJumpToVisibility={() => setSettingsSectionTab('visibility')}
                    adminQuranSession={adminQuranSession}
                    setAdminQuranSession={setAdminQuranSession}
                    adminVolunteers={adminVolunteers}
                    adminQuranReports={adminQuranReports}
                    quranSaveStatus={quranSaveStatus}
                    whatsappCopied={whatsappCopied}
                    onCopyWhatsAppInvitation={handleCopyWhatsAppInvitation}
                    onSaveQuranAdminConfig={handleSaveQuranAdminConfig}
                    onAdvanceToNextSession={executeAdvanceToNextSession}
                    onApproveHost={handleApproveHost}
                    onRejectHost={handleRejectHost}
                    onResetHostToPending={handleResetHostToPending}
                    onSelectHostFromTree={handleSelectHostFromTree}
                    onStartPageChange={handleStartPageChange}
                    onApproveAllAttendees={handleApproveAllAttendees}
                    onRejectPendingAttendees={handleRejectPendingAttendees}
                    onApproveAttendee={handleApproveAttendee}
                    onRejectAttendee={handleRejectAttendee}
                    onResetAttendeeToPending={handleResetAttendeeToPending}
                    onRemoveAttendee={executeRemoveAttendee}
                    onAddManualAttendee={handleAddManualAttendee}
                    onApproveVolunteerAsHost={handleApproveVolunteerAsHost}
                    onRejectVolunteerHost={handleRejectVolunteerHost}
                    onDeleteVolunteerHost={executeDeleteVolunteerHost}
                    getQuranMemberHonorificLabel={getQuranMemberHonorificLabel}
                    getQuranMemberOptionWithHonorific={getQuranMemberOptionWithHonorific}
                    onOpenQuranGathering={onOpenQuranGathering}
                    onOpenWednesdayNoticePreview={onOpenWednesdayNoticePreview}
                  />
                  {/* Charity & Qard al-Hasan Fund Launch Card */}
                  <div
                    className="charity-fund-card relative overflow-hidden bg-white/60 dark:bg-slate-900/55 backdrop-blur-xl border border-white/80 dark:border-emerald-400/20 rounded-3xl p-5 sm:p-6 space-y-3 shadow-[0_8px_32px_rgba(16,185,129,0.12)] dark:shadow-[0_12px_40px_rgba(0,0,0,0.42)] ring-1 ring-emerald-500/10 dark:ring-emerald-400/10"
                    id="card-charity-fund-admin-launch"
                  >
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -top-12 -right-12 w-40 h-40 rounded-full bg-emerald-400/20 dark:bg-emerald-500/15 blur-2xl"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -bottom-14 -left-10 w-44 h-44 rounded-full bg-amber-300/20 dark:bg-teal-500/10 blur-2xl"
                    />
                    <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="flex items-start gap-3.5">
                        <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 dark:bg-emerald-400/15 backdrop-blur-md border border-emerald-500/25 dark:border-emerald-300/25 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0 shadow-xs">
                          <HeartHandshake className="w-6 h-6" />
                        </div>
                        <div>
                          <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                            {tr('صندوق خیریه و قرض‌الحسنه خاندان', 'صندوق الخيرات والقرض الحسن للعائلة', 'Family Charity & Qard al-Hasan Fund')}
                          </h3>
                          <p className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-300/90 mt-1 leading-relaxed">
                            {tr(
                              'ثبت حق عضویت ماهیانه/سالیانه، مدیریت وام و قرض‌الحسنه، تایید فیش‌ها، تنظیم لینک درگاه بانک و انتخاب بخش‌های عمومی گزارش.',
                              'إدارة اشتراكات الأعضاء، القرض الحسن، اعتماد الإيصالات، رابط بوابة الدفع البنكي والتحكم بالتقارير العامة.',
                              'Manage monthly/annual dues, Qard al-Hasan loans, receipts, bank payment gateway URL, and public report sections.'
                            )}
                          </p>
                        </div>
                      </div>

                      {onOpenCharityFund && (
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => onOpenCharityFund('manager')}
                            className="min-h-[42px] px-4 py-2 bg-emerald-700/90 hover:bg-emerald-700 backdrop-blur-md text-white rounded-2xl text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-sm border border-emerald-500/30 transition-all"
                            id="btn-admin-open-charity-manager"
                          >
                            <Sliders className="w-3.5 h-3.5" />
                            <span>{tr('ورود به پنل مدیریت صندوق', 'فتح لوحة إدارة الصندوق', 'Open Fund Manager')}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenCharityFund('overview')}
                            className="min-h-[42px] px-3.5 py-2 bg-white/65 hover:bg-white/90 dark:bg-slate-800/60 dark:hover:bg-slate-800/90 backdrop-blur-md text-slate-800 dark:text-slate-100 border border-white/80 dark:border-white/15 rounded-2xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-2xs transition-all"
                            id="btn-admin-open-charity-overview"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>{tr('مشاهده تراز و گزارش عمومی', 'عرض التقرير العام', 'View Public Overview')}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Section 4: Unified Community Ads ("تبلیغات شما") Settings & Manager */}
              {settingsSectionTab === 'ads' && (
                <CommunityAdsSettingsPanel
                  members={members}
                  featuresVisibility={featuresVisibility}
                  onToggleShowCommunityAds={() => handleToggleFeature('showCommunityAds')}
                  onOpenPublicAdsModal={onOpenCommunityAds}
                />
              )}

              {/* Section 4b: Super-Admin-Only Family Chat & Group Settings */}
              {settingsSectionTab === 'chat' && (
                <ChatSettingsPanel
                  featuresVisibility={featuresVisibility}
                  onToggleShowFamilyChat={() => handleToggleFeature('showFamilyChat')}
                  onOpenChatModal={onOpenFamilyChat}
                />
              )}

              {/* Section 5: Cloud Sync, Admin Alerts, Privacy Shield, Section Passcodes, Backups & System */}
              {settingsSectionTab === 'system' && (
                <div className="space-y-4 sm:space-y-5">
                  <SectionPasscodesCard />
                  <SyncNotificationsPrivacyBackupPanel
                    members={members}
                    isCloudSynced={isCloudSynced}
                    isQuotaExceeded={isQuotaExceeded}
                    onForceCloudSync={onForceCloudSync}
                    instantSyncMode={instantSyncMode}
                    onToggleInstantSyncMode={onToggleInstantSyncMode}
                    adminWhatsApp={adminWhatsApp}
                    onSetAdminWhatsApp={onSetAdminWhatsApp}
                    webhookNotificationUrl={webhookNotificationUrl}
                    onSetWebhookNotificationUrl={onSetWebhookNotificationUrl}
                    telegramBotToken={telegramBotToken}
                    onSetTelegramBotToken={onSetTelegramBotToken}
                    telegramChatId={telegramChatId}
                    onSetTelegramChatId={onSetTelegramChatId}
                    privacyShieldEnabled={privacyShieldEnabled}
                    onTogglePrivacyShield={onTogglePrivacyShield}
                    onImportMembers={onImportMembers}
                    onReset={onReset}
                    onClearAll={onClearAll}
                    onDeleteDemoMembers={onDeleteDemoMembers}
                    pendingProposalsCount={safePendingProposals.length}
                    proposalsHistoryCount={safeProposalsHistory.length}
                    onRefreshProposals={onRefreshProposals}
                    onOpenProposalsTab={() => setAdminSubTab('proposals')}
                    onBatchOptimizeMembers={onBatchOptimizeMembers}
                  />
                  <AndroidTwaCard
                    twaPackageName={twaPackageName}
                    twaSha256Fingerprints={twaSha256Fingerprints}
                    onSaveTwaConfig={onSaveTwaConfig}
                  />
                </div>
              )}
            </div>
          )
        )}

      </div>

      {/* Quick Upgrade Modal for Editor */}
      {isUpgradeModalOpen && (
        <div className={`fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 ${isRtl ? 'text-right' : 'text-left'} animate-in fade-in duration-200`}>
          <div 
            dir={dir}
            className="bg-white border border-natural-border p-6 rounded-2xl shadow-2xl max-w-md w-full space-y-4 text-natural-dark animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between border-b border-natural-border/60 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-700 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm text-natural-dark">
                    {tr('ارتقا به دسترسی مدیر ارشد', 'الترقية إلى صلاحية المدير الأعلى', 'Upgrade to Super Admin Access')}
                  </h3>
                  <p className="text-[10px] text-natural-sub">
                    {tr('بازگشایی تمامی تنظیمات، پشتیبان‌گیری و پایگاه داده', 'فتح جميع الإعدادات والنسخ الاحتياطي وقاعدة البيانات', 'Unlock all settings, backups, and database tools')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsUpgradeModalOpen(false);
                  setUpgradeError('');
                  setUpgradePassword('');
                }}
                className="p-1.5 text-natural-sub hover:text-natural-dark hover:bg-natural-footer/50 rounded-xl transition-all cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-natural-sub leading-relaxed">
              {tr(
                'جهت فعال‌سازی دسترسی کامل به تمامی تنظیمات، همگام‌سازی ابری و پشتیبان‌گیری، رمز عبور مدیر ارشد را وارد فرمایید:',
                'لتفعيل الوصول الكامل إلى جميع الإعدادات والمزامنة السحابية والنسخ الاحتياطي، يرجى إدخال كلمة مرور المدير الأعلى:',
                'Enter the Super Admin password to unlock all settings, cloud sync, and backup controls:'
              )}
            </p>

            <form onSubmit={handleUpgradeToSuper} className="space-y-4">
              <div>
                <input
                  type="password"
                  dir="ltr"
                  value={upgradePassword}
                  onChange={(e) => {
                    setUpgradePassword(e.target.value);
                    setUpgradeError('');
                  }}
                  placeholder={tr('رمز عبور مدیر ارشد', 'كلمة مرور المدير الأعلى', 'Super Admin Password')}
                  autoFocus
                  className="w-full px-4 py-2.5 border border-natural-border rounded-xl text-center font-mono tracking-widest text-sm bg-white focus:outline-none focus:ring-2 focus:ring-amber-500 text-natural-dark"
                />
                {upgradeError && (
                  <p className="text-xs text-rose-600 font-bold mt-1.5 text-center animate-shake">{upgradeError}</p>
                )}
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-700 hover:to-amber-800 text-white rounded-xl text-xs font-bold shadow-md transition-all active:scale-95 cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>{tr('تأیید و ارتقا به مدیر ارشد', 'تأكيد والترقية إلى المدير الأعلى', 'Verify & Upgrade to Super Admin')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsUpgradeModalOpen(false);
                    setUpgradeError('');
                    setUpgradePassword('');
                  }}
                  className="px-4 py-2.5 bg-natural-footer/50 hover:bg-natural-footer text-natural-dark rounded-xl text-xs font-bold transition-all cursor-pointer"
                >
                  {tr('انصراف', 'إلغاء', 'Cancel')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
