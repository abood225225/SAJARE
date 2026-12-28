/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Calendar,
  Camera,
  Check,
  Columns3,
  Download,
  ExternalLink,
  Eye,
  FileText,
  GitBranch,
  GitFork,
  Globe,
  HeartHandshake,
  HelpCircle,
  LayoutGrid,
  Lock,
  MapPin,
  Megaphone,
  MessageCircle,
  Palette,
  RefreshCw,
  RotateCcw,
  Scale,
  Scroll,
  Search,
  ShieldCheck,
  Sliders,
  Sparkles,
  Trees,
  User,
  UserCheck,
  UserPlus2,
  Users,
  Wand2,
} from 'lucide-react';
import {
  DEFAULT_FEATURES_VISIBILITY,
  DEFAULT_MEMBER_DETAIL_DISPLAY_CONFIG,
  DEFAULT_TREE_CARD_DISPLAY_CONFIG,
  FeaturesVisibilityConfig,
  MemberDetailDisplayConfig,
  TreeCardDisplayConfig,
} from '../../types';
import { formatLocalizedDigits } from '../../utils/nameTransliteration';
import { useLanguage } from '../../utils/i18n';

interface SiteVisibilityControlCenterProps {
  featuresVisibility: FeaturesVisibilityConfig;
  onToggleFeature: (key: keyof FeaturesVisibilityConfig) => void;
  onBatchUpdateFeaturesVisibility: (next: FeaturesVisibilityConfig) => void;
  cardDisplayConfig: Partial<TreeCardDisplayConfig>;
  onUpdateCardDisplayConfig?: (config: Partial<TreeCardDisplayConfig>) => void;
  memberDetailDisplayConfig: Partial<MemberDetailDisplayConfig>;
  onUpdateMemberDetailDisplayConfig?: (config: Partial<MemberDetailDisplayConfig>) => void;
  privacyShieldEnabled: boolean;
  onJumpToCemeteryMapTab: () => void;
  onJumpToQuranSection: () => void;
  onJumpToPrivacySection: () => void;
  onJumpToCharitySection?: () => void;
  onJumpToAdsSection?: () => void;
}

type VisibilitySubTab = 'pages' | 'modules' | 'cards' | 'profile';

const FEATURE_BOOLEAN_KEYS: (keyof FeaturesVisibilityConfig)[] = [
  'showFamilyTree',
  'showReportsTab',
  'showStatsSubTab',
  'showDocumentsTab',
  'showGeoMapSubTab',
  'showTimelineSubTab',
  'showAboutTab',
  'showLanguageSwitcher',
  'showThemeAndAccessibilityControls',
  'showPwaInstallButton',
  'showClientRefreshButton',
  'showWhatsappAdminContact',
  'showAdvancedSearch',
  'showTraditionalLeafTree',
  'showQuranGathering',
  'showKarianCemetery',
  'showCharityFund',
  'showCommunityAds',
  'showShafiiInheritance',
  'showPhotoRestoration',
  'showReunionHub',
  'showFacialResemblance',
  'showLineageScroll',
  'showGuestContribution',
  'showKinshipCalculator',
  'showDigitalHeritageCard',
  'showDepthAndAccordionControls',
  'showBranchQuickTabs',
  'showMillerColumnBrowser',
];

export default function SiteVisibilityControlCenter({
  featuresVisibility,
  onToggleFeature,
  onBatchUpdateFeaturesVisibility,
  cardDisplayConfig,
  onUpdateCardDisplayConfig,
  memberDetailDisplayConfig,
  onUpdateMemberDetailDisplayConfig,
  privacyShieldEnabled,
  onJumpToCemeteryMapTab,
  onJumpToQuranSection,
  onJumpToPrivacySection,
  onJumpToCharitySection,
  onJumpToAdsSection,
}: SiteVisibilityControlCenterProps) {
  const { language, isRtl, tr } = useLanguage();
  const [activeSubTab, setActiveSubTab] = useState<VisibilitySubTab>('pages');
  const [presetFeedback, setPresetFeedback] = useState<string | null>(null);

  const toLocalizedDigits = (val: string | number | undefined | null): string =>
    formatLocalizedDigits(val, language);

  const isFeatureOn = (key: keyof FeaturesVisibilityConfig): boolean => {
    const val = featuresVisibility[key];
    if (val === undefined) return Boolean(DEFAULT_FEATURES_VISIBILITY[key]);
    return Boolean(val);
  };

  const isCardOptOn = (key: keyof TreeCardDisplayConfig): boolean => {
    const val = cardDisplayConfig[key];
    if (val === undefined) return Boolean(DEFAULT_TREE_CARD_DISPLAY_CONFIG[key]);
    return Boolean(val);
  };

  const isProfileOptOn = (key: keyof MemberDetailDisplayConfig): boolean => {
    const val = memberDetailDisplayConfig[key];
    if (val === undefined) return Boolean(DEFAULT_MEMBER_DETAIL_DISPLAY_CONFIG[key]);
    return Boolean(val);
  };

  const visibilityCounts = useMemo(() => {
    const featuresOn = FEATURE_BOOLEAN_KEYS.filter((k) => isFeatureOn(k)).length;
    const cardKeys = (Object.keys(DEFAULT_TREE_CARD_DISPLAY_CONFIG) as (keyof TreeCardDisplayConfig)[]).filter(
      (k) => typeof DEFAULT_TREE_CARD_DISPLAY_CONFIG[k] === 'boolean'
    );
    const cardsOn = cardKeys.filter((k) => isCardOptOn(k)).length;
    const profileKeys = Object.keys(DEFAULT_MEMBER_DETAIL_DISPLAY_CONFIG) as (keyof MemberDetailDisplayConfig)[];
    const profileOn = profileKeys.filter((k) => isProfileOptOn(k)).length;
    const total = FEATURE_BOOLEAN_KEYS.length + cardKeys.length + profileKeys.length;
    const active = featuresOn + cardsOn + profileOn;
    return {
      active,
      total,
      pagesActive: FEATURE_BOOLEAN_KEYS.slice(0, 13).filter((k) => isFeatureOn(k)).length,
      modulesActive: FEATURE_BOOLEAN_KEYS.slice(13).filter((k) => isFeatureOn(k)).length,
      cardsActive: cardsOn,
      cardsTotal: cardKeys.length,
      profileActive: profileOn,
      profileTotal: profileKeys.length,
    };
  }, [featuresVisibility, cardDisplayConfig, memberDetailDisplayConfig]);

  const showPresetMessage = (msg: string) => {
    setPresetFeedback(msg);
    setTimeout(() => setPresetFeedback(null), 3200);
  };

  const applyShowAllPreset = () => {
    const nextFeatures: FeaturesVisibilityConfig = { ...featuresVisibility };
    FEATURE_BOOLEAN_KEYS.forEach((k) => {
      (nextFeatures as unknown as Record<string, unknown>)[k] = true;
    });
    onBatchUpdateFeaturesVisibility(nextFeatures);

    if (onUpdateCardDisplayConfig) {
      onUpdateCardDisplayConfig({ ...DEFAULT_TREE_CARD_DISPLAY_CONFIG });
    }
    if (onUpdateMemberDetailDisplayConfig) {
      onUpdateMemberDetailDisplayConfig({ ...DEFAULT_MEMBER_DETAIL_DISPLAY_CONFIG });
    }
    showPresetMessage(tr('همه بخش‌های عمومی سایت و شناسنامه فعال شدند.', 'تم تفعيل جميع أقسام الموقع والملف الشخصي للعامة.', 'All public sections & profile items enabled.'));
  };

  const applyMinimalPreset = () => {
    const nextFeatures: FeaturesVisibilityConfig = {
      ...featuresVisibility,
      showFamilyTree: true,
      showReportsTab: true,
      showStatsSubTab: true,
      showDocumentsTab: false,
      showGeoMapSubTab: false,
      showTimelineSubTab: true,
      showAboutTab: true,
      showLanguageSwitcher: true,
      showThemeAndAccessibilityControls: true,
      showPwaInstallButton: false,
      showClientRefreshButton: true,
      showWhatsappAdminContact: false,
      showAdvancedSearch: true,
      showTraditionalLeafTree: false,
      showQuranGathering: false,
      showKarianCemetery: false,
      showCharityFund: false,
      showCommunityAds: false,
      showShafiiInheritance: false,
      showPhotoRestoration: false,
      showReunionHub: false,
      showFacialResemblance: false,
      showLineageScroll: false,
      showGuestContribution: false,
      showKinshipCalculator: true,
      showDigitalHeritageCard: false,
      showDepthAndAccordionControls: true,
      showBranchQuickTabs: true,
      showMillerColumnBrowser: true,
    };
    onBatchUpdateFeaturesVisibility(nextFeatures);

    if (onUpdateCardDisplayConfig) {
      onUpdateCardDisplayConfig({
        ...cardDisplayConfig,
        showAvatar: true,
        showClanBadge: true,
        showLifespanYears: true,
        showAge: false,
        showOccupation: false,
        showSpouseSubtitle: true,
        showQuickActionButtons: false,
        showHideMemberButton: false,
        showMaternalBadge: true,
        showGenderStrip: true,
      });
    }

    if (onUpdateMemberDetailDisplayConfig) {
      onUpdateMemberDetailDisplayConfig({
        ...DEFAULT_MEMBER_DETAIL_DISPLAY_CONFIG,
        showFacialResemblance: false,
        showPhotoRestoration: false,
        showInheritanceCalculator: false,
        showTraditionalLeafTree: false,
        showCemeteryMap: false,
        showDeleteButton: false,
        showQuickAddRelativesRow: false,
        showContacts: false,
        showDocuments: false,
        showAudioMemories: false,
        showVideoMemories: false,
      });
    }

    showPresetMessage(tr('حالت ضروری و خلوت برای نمایش عمومی اعمال شد.', 'تم تطبيق الوضع الأساسي المبسط للزوار.', 'Minimal public display preset applied.'));
  };

  const applyDefaultReset = () => {
    const nextFeatures: FeaturesVisibilityConfig = {
      ...DEFAULT_FEATURES_VISIBILITY,
      customCemeteryMapUrl: featuresVisibility.customCemeteryMapUrl || '',
      cemeteryMinGeneration: featuresVisibility.cemeteryMinGeneration ?? DEFAULT_FEATURES_VISIBILITY.cemeteryMinGeneration,
    };
    onBatchUpdateFeaturesVisibility(nextFeatures);
    if (onUpdateCardDisplayConfig) {
      onUpdateCardDisplayConfig({ ...DEFAULT_TREE_CARD_DISPLAY_CONFIG });
    }
    if (onUpdateMemberDetailDisplayConfig) {
      onUpdateMemberDetailDisplayConfig({ ...DEFAULT_MEMBER_DETAIL_DISPLAY_CONFIG });
    }
    showPresetMessage(tr('تمام تنظیمات نمایش به حالت استاندارد پیش‌فرض بازگشت.', 'تمت استعادة جميع إعدادات العرض إلى الوضع الافتراضي.', 'All display visibility reset to defaults.'));
  };

  const renderToggleSwitch = (isOn: boolean) => (
    <div className="flex flex-col items-center gap-1 shrink-0">
      <div
        className={`w-10 h-5.5 flex items-center rounded-full p-0.5 transition-colors duration-200 ${
          isOn ? 'bg-emerald-600 justify-end' : 'bg-slate-300 dark:bg-slate-700 justify-start'
        }`}
      >
        <div className="w-4.5 h-4.5 rounded-full bg-white shadow-xs" />
      </div>
      <span
        className={`text-[10px] font-black leading-none ${
          isOn ? 'text-emerald-700 dark:text-emerald-300' : 'text-slate-500 dark:text-slate-400'
        }`}
      >
        {isOn ? tr('نمایش', 'ظاهر', 'Public') : tr('مخفی', 'مخفي', 'Hidden')}
      </span>
    </div>
  );

  const pageAndHeaderItems: {
    group: 'pages' | 'header';
    key: keyof FeaturesVisibilityConfig;
    title: string;
    desc: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    {
      group: 'pages',
      key: 'showFamilyTree',
      title: tr('صفحه اصلی شجره‌نامه تعاملی', 'صفحة شجرة العائلة التفاعلية', 'Main Interactive Family Tree'),
      desc: tr('بوم گرافیکی درخت خاندان، جستجو روی درخت و نمایش نسل‌ها', 'لوحة الشجرة التفاعلية وعرض الأجيال والروابط', 'Primary family tree canvas, lineage links, and ancestor search'),
      icon: Trees,
    },
    {
      group: 'pages',
      key: 'showReportsTab',
      title: tr('صفحه گزارش‌ها، آمار و آرشیو', 'صفحة التقارير والإحصاءات والأرشيف', 'Reports, Statistics & Archive Tab'),
      desc: tr('دسترسی به تب گزارش‌ها و تمامی زیرصفحات تحلیلی آن برای عموم', 'تبويب التقارير وكافة الأقسام التحليلية للزوار', 'Top navigation Reports tab containing analytics & archives'),
      icon: LayoutGrid,
    },
    {
      group: 'pages',
      key: 'showStatsSubTab',
      title: tr('زیربخش نمودارها و آمار جمعیتی', 'قسم الإحصاءات والرسوم البيانية', 'Demographic Statistics Sub-Tab'),
      desc: tr('نمایش نمودار نسل‌ها، جنسیت، شغل و پراکندگی سنی در گزارش‌ها', 'عرض مخططات الأجيال والأعمار والمهن داخل التقارير', 'Generation, gender, and occupation charts inside Reports'),
      icon: Sliders,
    },
    {
      group: 'pages',
      key: 'showDocumentsTab',
      title: tr('آرشیو اسناد و مدارک تاریخی', 'أرشيف الوثائق والمستندات التاريخية', 'Historical Documents Archive Tab'),
      desc: tr('تب اسناد خانوادگی، وقف‌نامه‌ها و تصاویر اسناد قدیمی در منو و گزارش‌ها', 'قسم الوثائق والمستندات في القائمة والتقارير', 'Public access to family deeds, certificates, and document archive'),
      icon: FileText,
    },
    {
      group: 'pages',
      key: 'showGeoMapSubTab',
      title: tr('زیربخش نقشه جغرافیایی و پراکندگی', 'قسم الخريطة الجغرافية والانتشار', 'Geographic Distribution Map Sub-Tab'),
      desc: tr('پراکندگی شهرها و محل تولد/اقامت اعضای خاندان در گزارش‌ها', 'خريطة توزيع المدن ومناطق إقامة العائلة', 'Cities and migration map tab inside Reports'),
      icon: MapPin,
    },
    {
      group: 'pages',
      key: 'showTimelineSubTab',
      title: tr('زیربخش خط زمانی وقایع خاندان', 'قسم الخط الزمني لأحداث العائلة', 'Family Timeline Sub-Tab'),
      desc: tr('نمایش سیر تاریخی ولادت‌ها و رویدادها به ترتیب سال در گزارش‌ها', 'الخط الزمني للأحداث والمواليد مرتباً بالسنوات', 'Chronological timeline view inside Reports'),
      icon: Calendar,
    },
    {
      group: 'pages',
      key: 'showAboutTab',
      title: tr('صفحه درباره خاندان و راهنما', 'صفحة عن العائلة والدليل', 'About Lineage & Guide Page'),
      desc: tr('تب معرفی ریشه‌ها، خاندان صدیقی کاریان و راهنمای استفاده', 'صفحة التعريف بأصل العائلة ودليل استخدام المنصة', 'Top navigation About tab with lineage story and usage guide'),
      icon: HelpCircle,
    },
    {
      group: 'header',
      key: 'showAdvancedSearch',
      title: tr('جستجوی پیشرفته و جستجوی صوتی', 'البحث المتقدم والبحث الصوتي', 'Advanced & Voice Member Search'),
      desc: tr('دکمه جستجو در هدر، جستجوی صوتی موبایل و کلید میانبر /', 'زر البحث في الشريط العلوي والبحث الصوتي للجوال', 'Header search button, mobile voice search, and "/" shortcut'),
      icon: Search,
    },
    {
      group: 'header',
      key: 'showLanguageSwitcher',
      title: tr('تغییر زبان (فارسی / عربی / انگلیسی)', 'مبدّل اللغة (فارسي / عربي / إنجليزي)', 'Language Switcher (FA / AR / EN)'),
      desc: tr('نمایش انتخابگر ۳ زبانه در هدر دسکتاپ و کشوی موبایل', 'عرض أداة اختيار اللغة في الشريط العلوي وقائمة الجوال', 'Three-language switcher in desktop header and mobile drawer'),
      icon: Globe,
    },
    {
      group: 'header',
      key: 'showThemeAndAccessibilityControls',
      title: tr('ابزار تم روز/شب، دسترس‌پذیری و میانبرها', 'أدوات المظهر وإمكانية الوصول والاختصارات', 'Theme, Accessibility & Shortcuts Controls'),
      desc: tr('دکمه‌های تنظیم پوسته، بزرگ‌نمایی دسترس‌پذیری و راهنمای کلیدها', 'أزرار المظهر الليلي/النهاري وإمكانية الوصول ودليل الاختصارات', 'Theme toggle, accessibility modal, and keyboard shortcuts guide'),
      icon: Palette,
    },
    {
      group: 'header',
      key: 'showPwaInstallButton',
      title: tr('دکمه نصب اپلیکیشن (PWA)', 'زر تثبيت التطبيق (PWA)', 'Install App (PWA) Button'),
      desc: tr('دکمه نصب روی گوشی و دسکتاپ در نوار بالا و منوی موبایل', 'زر تثبيت التطبيق على الهاتف والحاسوب في الشريط العلوي', 'Add-to-Home-Screen install button in top bar and drawer'),
      icon: Download,
    },
    {
      group: 'header',
      key: 'showClientRefreshButton',
      title: tr('دکمه همگام‌سازی و دریافت آخرین نسخه', 'زر التحديث والمزامنة اليدوية للزوار', 'Visitor Cloud Refresh Button'),
      desc: tr('دکمه بروزرسانی سریع اطلاعات برای کاربران در نوار بالا', 'زر التحديث السريع للبيانات في الشريط العلوي', 'Manual refresh button for visitors in header and drawer'),
      icon: RefreshCw,
    },
    {
      group: 'header',
      key: 'showWhatsappAdminContact',
      title: tr('دکمه‌های ارتباط واتساپ با مدیر', 'أزرار التواصل المباشر عبر واتساب مع المدير', 'Admin WhatsApp Contact Buttons'),
      desc: tr('دکمه شناور روی درخت و دکمه ارتباط مستقیم در منوی موبایل', 'زر واتساب العائم على الشجرة وفي قائمة الجوال', 'Quick WhatsApp button on tree canvas and inside mobile menu'),
      icon: MessageCircle,
    },
  ];

  const moduleItems: {
    group: 'modules' | 'canvas';
    key: keyof FeaturesVisibilityConfig;
    title: string;
    desc: string;
    icon: React.ComponentType<{ className?: string }>;
    action?: { label: string; onClick: () => void };
  }[] = [
    {
      group: 'modules',
      key: 'showTraditionalLeafTree',
      title: tr('شجره‌نامه برگی سنتی (درخت کهن)', 'شجرة الأوراق التراثية (الشجرة العتيقة)', 'Traditional Leaf Botanical Tree'),
      desc: tr('نمای هنری درخت با برگ‌ها، کتیبه تنه و مرور شاخه‌ها', 'العرض الفني للشجرة التراثية بالأوراق ونقش الجذع', 'Botanical heritage oak view with leaf nodes and branch plaque'),
      icon: Trees,
    },
    {
      group: 'modules',
      key: 'showKinshipCalculator',
      title: tr('محاسبه‌گر نسبت‌های خویشاوندی', 'حاسبة صلات القرابة', 'Kinship Relationship Calculator'),
      desc: tr('تشخیص و نام‌گذاری دقیق نسبت فامیلی بین هر دو عضو', 'تحديد وتسمية صلة القرابة بدقة بين أي عضوين', 'Calculate exact relationship and degree between two members'),
      icon: GitFork,
    },
    {
      group: 'modules',
      key: 'showQuranGathering',
      title: tr('محفل هفتگی قرآن‌خوانی خاندان', 'حلقة تلاوة القرآن الأسبوعية للعائلة', 'Weekly Family Quran Gathering'),
      desc: tr('میزبانی، اعلام حضور، پیگیری ختم قرآن و اعلان چهارشنبه', 'الاستضافة، الحضور، متابعة الختمة وإشعار الأربعاء', 'Hosting, attendance RSVP, Khatm progress, and Wednesday notice'),
      icon: BookOpen,
      action: {
        label: tr('مدیریت جلسه محفل قرآن', 'إدارة جلسة القرآن', 'Manage Session'),
        onClick: onJumpToQuranSection,
      },
    },
    {
      group: 'modules',
      key: 'showKarianCemetery',
      title: tr('نقشه مزار درگذشتگان خاندان', 'خريطة مقابر متوفي العائلة', 'Family Cemetery & Graves Map'),
      desc: tr('مکان‌یابی قطعات، مزار نیاکان و نمایش فایل PDF یا تصویر نقشه', 'مواقع القبور وأضرحة الأجداد وعرض ملف PDF أو الصورة', 'Plot locations, ancestor graves, and cemetery map viewer'),
      icon: MapPin,
      action: {
        label: tr('آپلود و تنظیمات نقشه', 'رفع وإعدادات الخريطة', 'Map Files & Gen'),
        onClick: onJumpToCemeteryMapTab,
      },
    },
    {
      group: 'modules',
      key: 'showCharityFund',
      title: tr('صندوق خیریه و قرض‌الحسنه خاندان', 'صندوق الخيرات والقرض الحسن للعائلة', 'Family Charity & Qard al-Hasan Fund'),
      desc: tr('حق عضویت ماهیانه/سالیانه، درگاه پرداخت بانکی، اعطای وام قرض‌الحسنه و آمار تجمیعی', 'الاشتراك الشهري والسنوي، بوابة الدفع البنكي، القرض الحسن والإحصاءات', 'Monthly/annual membership dues, bank payment gateway, Qard al-Hasan loans & stats'),
      icon: HeartHandshake,
      ...(onJumpToCharitySection
        ? {
            action: {
              label: tr('مدیریت صندوق خیریه', 'إدارة صندوق الخيرات', 'Manage Fund'),
              onClick: onJumpToCharitySection,
            },
          }
        : {}),
    },
    {
      group: 'modules',
      key: 'showCommunityAds',
      title: tr('تبلیغات شما', 'إعلاناتكم', 'Your Ads'),
      desc: tr('تبلیغات تصویری، صوتی و ویدیویی اعضای شجره یا دیگران با پشتیبانی سئو گوگل', 'إعلانات الصور والصوت والفيديو مع دعم جوجل', 'Photo, audio & video ads for members and community with Google SEO'),
      icon: Megaphone,
      ...(onJumpToAdsSection
        ? {
            action: {
              label: tr('مدیریت تبلیغات', 'إدارة الإعلانات', 'Manage Ads'),
              onClick: onJumpToAdsSection,
            },
          }
        : {}),
    },
    {
      group: 'modules',
      key: 'showShafiiInheritance',
      title: tr('ماشین‌حساب ارث فقه شافعی', 'حاسبة المواريث وفق الفقه الشافعي', 'Shafi’i Inheritance Calculator'),
      desc: tr('محاسبه دقیق سهام وراث طبق فقه شافعی', 'حساب الأنصبة الشرعية للورثة بدقة', 'Detailed heir share calculation based on Shafi’i jurisprudence'),
      icon: Scale,
    },
    {
      group: 'modules',
      key: 'showPhotoRestoration',
      title: tr('احیاگر و رنگی‌ساز عکس کهن', 'مرمم ومُلوّن الصور القديمة', 'Vintage Photo Restoration'),
      desc: tr('بهبود شفافیت، خش‌گیری و رنگی‌سازی تصاویر قدیمی', 'إزالة الخدوش وتلوين الصور العائلية القديمة', 'Scratch removal, clarity enhancement, and photo colorization'),
      icon: Wand2,
    },
    {
      group: 'modules',
      key: 'showReunionHub',
      title: tr('گردهمایی بزرگ سالیانه خاندان', 'الملتقى السنوي الكبير للعائلة', 'Annual Grand Family Reunion'),
      desc: tr('صفحه ثبت‌نام، اعلام حضور و ظرفیت همایش سالانه', 'التسجيل وتأكيد الحضور وسعة القاعة', 'Event registration, attendance RSVP, and capacity tracker'),
      icon: Users,
    },
    {
      group: 'modules',
      key: 'showFacialResemblance',
      title: tr('آلبوم چهره‌شناسی و شباهت نسل‌ها', 'ألبوم تشابه الملامح عبر الأجيال', 'Facial Resemblance Matrix'),
      desc: tr('مقایسه چهره نوادگان با نیاکان در نسل‌های مختلف', 'مقارنة ملامح الأحفاد والأجداد عبر الأجيال', 'Compare portraits across ancestor and descendant lines'),
      icon: Camera,
    },
    {
      group: 'modules',
      key: 'showLineageScroll',
      title: tr('طومار کهن سلسله‌نسب', 'لفافة النسب العتيقة', 'Ancient Lineage Scroll'),
      desc: tr('طومار سنتی و خطی سلسله‌نسب برای مشاهده و چاپ', 'اللفافة التراثية لسلسلة النسب والطباعة', 'Classic vertical lineage parchment scroll'),
      icon: Scroll,
    },
    {
      group: 'modules',
      key: 'showGuestContribution',
      title: tr('فرم ارسال اطلاعات و عکس (مهمان)', 'نموذج إرسال بيانات وصور الأقارب (الضيوف)', 'Guest Photo & Info Submission'),
      desc: tr('امکان ارسال پیشنهاد اصلاح یا افزودن خویشاوندان توسط بازدیدکنندگان', 'السماح للزوار باقتراح تعديلات أو إضافة أقارب جدد', 'Allow visitors to submit member additions or updates for approval'),
      icon: UserPlus2,
    },
    {
      group: 'modules',
      key: 'showDigitalHeritageCard',
      title: tr('شناسنامه دیجیتال میراث و QR کد', 'بطاقة الهوية التراثية الرقمية وQR', 'Digital Heritage ID Card'),
      desc: tr('کارت هویتی قابل اشتراک‌گذاری با کد QR اختصاصی', 'بطاقة هوية رقمية قابلة للمشاركة برمز QR', 'Shareable lineage identity card with QR code'),
      icon: ShieldCheck,
    },
    {
      group: 'canvas',
      key: 'showDepthAndAccordionControls',
      title: tr('اسلایدر عمق نسل و حالت آکاردئونی', 'شريط عمق الأجيال والوضع الأكورديوني', 'Generation Depth & Accordion Mode'),
      desc: tr('محدودکردن نمایش تا نسل دلخواه و جمع‌کردن شاخه‌های هم‌تراز', 'تحديد عمق الأجيال وطيّ الفروع تلقائياً', 'Limit visible depth and auto-collapse sibling branches'),
      icon: Sliders,
    },
    {
      group: 'canvas',
      key: 'showBranchQuickTabs',
      title: tr('تب‌های انتخاب سریع تیره و شاخه', 'تبويبات اختيار العشيرة السريعة', 'Quick Clan & Branch Filter Strip'),
      desc: tr('نوار انتخاب سریع تیره‌ها در بالای بوم برای خلوت‌سازی درخت', 'شريط الفروع الرئيسي أعلى اللوحة لعرض فروع محددة', 'Top branch filter pills on tree canvas for instant focus'),
      icon: GitBranch,
    },
    {
      group: 'canvas',
      key: 'showMillerColumnBrowser',
      title: tr('مرورگر ستونی نسل‌ها (مناسب موبایل)', 'متصفح الأجيال العمودي (مناسب للجوال)', 'Columnar Lineage Browser'),
      desc: tr('مرور ستون‌به‌ستون نسل‌ها بدون نیاز به زوم و کشیدن صفحه', 'استعراض الأجيال في أعمدة متجاورة بدون تكبير أو تمرير عريض', 'Browse generations step-by-step in mobile-friendly columns'),
      icon: Columns3,
    },
  ];

  const cardOptions: { key: keyof TreeCardDisplayConfig; title: string; desc: string }[] = [
    {
      key: 'showAvatar',
      title: tr('عکس پرتره / نماد گره', 'الصورة الشخصية / الرمز الدائري', 'Portrait Avatar / Node Icon'),
      desc: tr('نمایش تصویر یا نماد انتخابی در بالای کارت', 'عرض الصورة الشخصية أو الرمز أعلى البطاقة', 'Show photo or node icon above card name'),
    },
    {
      key: 'showClanBadge',
      title: tr('نشان طایفه و خاندان', 'شارة العشيرة والعائلة', 'Clan & Family Badge'),
      desc: tr('برچسب کوچک خاندان در کنار نام روی کارت', 'وسم العائلة أو الفرع بجانب الاسم', 'Family branch label beside member name'),
    },
    {
      key: 'showLifespanYears',
      title: tr('سال‌های تولد و درگذشت', 'سنوات الميلاد والوفاة', 'Birth & Passing Years'),
      desc: tr('نمایش بازه سال زندگی (مثلاً ۱۳۴۰ - ۱۴۰۲)', 'عرض سنوات الحياة أسفل الاسم', 'Display birth/death lifespan span'),
    },
    {
      key: 'showAge',
      title: tr('نمایش سن فرد روی کارت', 'إظهار العمر على البطاقة', 'Display Calculated Age'),
      desc: tr('نمایش سن محاسبه‌شده در کنار سال تولد', 'عرض العمر المحسوب بجانب سنة الميلاد', 'Show calculated age alongside lifespan'),
    },
    {
      key: 'showOccupation',
      title: tr('عنوان شغلی / پیشه', 'المهنة / الوظيفة', 'Occupation / Profession'),
      desc: tr('نمایش پیشه فرد روی کارت (در صورت درج)', 'عرض المهنة على البطاقة عند توفرها', 'Show occupation subtitle when available'),
    },
    {
      key: 'showSpouseSubtitle',
      title: tr('برچسب همسران نسبی زیر کارت', 'شارة الأزواج من الأقارب', 'Related Spouse Subtitle'),
      desc: tr('نمایش نام همسران خویشاوند در زیر کارت', 'عرض أسماء الأزواج المرتبطين بنسب', 'Display blood-relative spouse caption under card'),
    },
    {
      key: 'showQuickActionButtons',
      title: tr('دکمه‌های اقدام سریع (+ فرزند / همسر)', 'أزرار الإضافة السريعة (+ ابن / زوج)', 'Quick Add Buttons (+ Child / Spouse)'),
      desc: tr('دکمه‌های افزودن سریع هنگام انتخاب کارت', 'أزرار الإضافة السريعة عند تحديد البطاقة', 'Floating add buttons shown when card is active'),
    },
    {
      group: undefined,
      key: 'showHideMemberButton',
      title: tr('دکمه چشم (مخفی‌سازی سریع فرد)', 'زر العين (الإخفاء السريع)', 'Quick Hide Eye Button'),
      desc: tr('دکمه گوشه کارت برای پنهان‌سازی سریع از بوم', 'زر الزاوية لإخفاء البطاقة مؤقتاً', 'Corner toggle to quickly hide a card from canvas'),
    } as { key: keyof TreeCardDisplayConfig; title: string; desc: string },
    {
      key: 'showMaternalBadge',
      title: tr('نشان نسب از طریق مادر', 'شارة النسب من جهة الأم', 'Maternal Lineage Badge'),
      desc: tr('برچسب ارغوانی برای اتصال از شاخه مادری', 'وسم خاص للارتباط من جهة الأم', 'Purple badge for maternal-branch relatives'),
    },
    {
      key: 'showGenderStrip',
      title: tr('نوار رنگی جنسیت بالای کارت', 'الشريط اللوني للجنس أعلى البطاقة', 'Top Gender & Status Color Strip'),
      desc: tr('خط رنگی ظریف تفکیک جنسیت و حیات بالای کارت', 'شريط رفيع يميز الجنس وحالة الحياة أعلى البطاقة', 'Thin top indicator strip for gender and status'),
    },
  ];

  const profileSections: {
    id: string;
    title: string;
    icon: React.ComponentType<{ className?: string }>;
    items: { key: keyof MemberDetailDisplayConfig; title: string; desc: string }[];
  }[] = [
    {
      id: 'toolbar',
      title: tr('۱. نوار ابزارها و دکمه‌های بالای شناسنامه', '١. شريط الأدوات والأزرار أعلى الهوية', '1. Profile Header Action Toolbar'),
      icon: Sliders,
      items: [
        {
          key: 'showActionToolbar',
          title: tr('کل نوار ابزار اقدامات بالای شناسنامه', 'شريط الإجراءات العلوي بالكامل', 'Entire Header Action Toolbar'),
          desc: tr('نمایش یا پنهان‌سازی یکجای نوار ابزار بالای پنجره شناسنامه', 'إظهار أو إخفاء شريط الأدوات العلوي بالكامل', 'Show or hide the entire top toolbar inside profile modal'),
        },
        {
          key: 'showShareProfileButton',
          title: tr('دکمه کپی لینک اشتراک‌گذاری پروفایل', 'زر نسخ رابط مشاركة الملف', 'Profile Share Link Button'),
          desc: tr('نمایش دکمه کپی لینک مستقیم این شخص در گوشه بالای شناسنامه', 'إظهار زر نسخ رابط العضو في أعلى البطاقة', 'Show the copy-link button in the profile header'),
        },
        {
          key: 'showSummaryMetrics',
          title: tr('نوار خلاصه آماری (فرزند، خواهر/برادر، سند)', 'شريط الملخص الإحصائي', 'Summary Metrics Strip'),
          desc: tr('نمایش نوار سه‌گانه تعداد فرزندان، خواهر و برادرها و اسناد در بالای شناسنامه', 'عرض عداد الأبناء والإخوة والوثائق أعلى الملف', 'Show the 3-column count strip below the profile header'),
        },
        {
          key: 'showLineageStory',
          title: tr('دکمه داستان نسب (استوری / اسلاید)', 'زر قصة النسب (شرائح)', 'Lineage Story Button'),
          desc: tr('نمایش دکمه اجرای داستان تصویری نسب عضو در نوار ابزار شناسنامه', 'إظهار زر عرض قصة نسب العضو كشرائح', 'Show the interactive lineage story button in the action toolbar'),
        },
        {
          key: 'showEditButton',
          title: tr('دکمه ویرایش / پیشنهاد تغییر', 'زر التعديل / اقتراح التعديل', 'Edit / Suggest Update Button'),
          desc: tr('ویرایش برای مدیر و ارسال پیشنهاد ویرایش برای عموم', 'زر التعديل للمدير أو اقتراح التعديل للزوار', 'Direct edit for admins or suggestion button for visitors'),
        },
        {
          key: 'showFacialResemblance',
          title: tr('دکمه چهره‌شناسی نسلی', 'زر التشابه الجيني بالرأس', 'Facial Resemblance Button'),
          desc: tr('باز کردن مقایسه چهره برای همین فرد', 'فتح مقارنة الملامح لهذا العضو', 'Open facial resemblance comparison for this member'),
        },
        {
          key: 'showKinshipCalculator',
          title: tr('دکمه محاسبه نسبت فامیلی', 'زر حساب القرابة بالرأس', 'Kinship Calculator Button'),
          desc: tr('یافتن نسبت این فرد با سایر اعضای خاندان', 'معرفة صلة القرابة مع باقي أفراد العائلة', 'Calculate kinship relationship starting from this member'),
        },
        {
          key: 'showPhotoRestoration',
          title: tr('دکمه احیا و رنگی‌ساز عکس', 'زر ترميم وتلوين الصور بالرأس', 'Photo Restoration Button'),
          desc: tr('باز کردن ابزار بازسازی عکس پرتره فرد', 'فتح أداة ترميم صورة العضو', 'Open photo restoration tool for this portrait'),
        },
        {
          key: 'showInheritanceCalculator',
          title: tr('دکمه محاسبه ارث شرعی شافعی', 'زر حاسبة المواريث الشافعية بالرأس', 'Shafi’i Inheritance Button'),
          desc: tr('محاسبه سهم‌الارث در صورت متوفی بودن عضو', 'حساب الميراث في حال وفاة العضو', 'Compute Shafi’i inheritance shares for deceased member'),
        },
        {
          key: 'showTraditionalLeafTree',
          title: tr('دکمه شجره برگی سنتی (بوستان)', 'زر الشجرة التراثية بالأوراق', 'Traditional Leaf Tree Button'),
          desc: tr('نمایش بوستان درختی با محوریت این فرد', 'عرض الشجرة التراثية متمركزة على هذا الفرد', 'Open illustrated leaf lineage focused on this person'),
        },
        {
          key: 'showCemeteryMap',
          title: tr('دکمه موقعیت مزار در آرامستان کاریان', 'زر موقع القبر في مقبرة كاريان', 'Karyan Cemetery Locator Button'),
          desc: tr('نمایش جایگاه آرامگاه برای درگذشتگان', 'تحديد موقع القبر للمتوفين', 'Locate grave site in Karian Cemetery for deceased members'),
        },
        {
          key: 'showDeleteButton',
          title: tr('دکمه حذف عضو (مخصوص مدیر)', 'زر حذف العضو (للمدير)', 'Delete Member Button (Admin)'),
          desc: tr('نمایش دکمه حذف عضو در نوار ابزار هنگام ورود مدیر', 'إظهار زر الحذف عند تسجيل دخول المدير', 'Show delete action in toolbar when signed in as admin'),
        },
      ],
    },
    {
      id: 'calendar',
      title: tr('۲. نوار تقویم و دکمه‌های سریع بستگان', '٢. شريط التقاويم وأزرار الأقارب السريعة', '2. Calendar & Quick Relative Row'),
      icon: Calendar,
      items: [
        {
          key: 'showCalendarSelector',
          title: tr('انتخابگر گاه‌شماری (شمسی / قمری / میلادی)', 'محدد التقاويم (شمسي / هجري / ميلادي)', 'Calendar System Selector'),
          desc: tr('تغییر تقویم نمایش تاریخ‌های تولد و درگذشت', 'تبديل نظام التاريخ المعروض', 'Switch displayed calendar system for dates'),
        },
        {
          key: 'showComparativeCalendars',
          title: tr('تطبیق هم‌زمان ۳ گاه‌شماری', 'المقارنة المتزامنة للتقاويم الثلاثة', '3-Calendar Comparison View'),
          desc: tr('کلید نمایش هم‌زمان تاریخ در سه تقویم کنار هم', 'عرض التاريخ بالتقاويم الثلاثة معاً', 'Toggle side-by-side Solar, Hijri, and Gregorian dates'),
        },
        {
          key: 'showQuickAddRelativesRow',
          title: tr('دکمه‌های سریع افزودن بستگان (+ پدر/مادر/همسر/فرزند)', 'أزرار الإضافة السريعة للأقارب', 'Quick Add Relatives Row'),
          desc: tr('نوار دکمه‌های سریع اتصال خویشاوندان جدید در بالای شناسنامه', 'شريط سريع لإضافة الأب أو الأم أو الزوج أو الأبناء', 'Quick pills to attach new parents, spouses, or children'),
        },
      ],
    },
    {
      id: 'identity',
      title: tr('۳. مشخصات هویتی، تاریخ‌ها، زندگینامه و مدارک', '٣. البيانات الشخصية والتواريخ والسيرة والوثائق', '3. Identity, Dates, Bio & Media'),
      icon: User,
      items: [
        {
          key: 'showAvatar',
          title: tr('تصویر پرتره / آواتار در هدر شناسنامه', 'صورة العضو في رأس الملف', 'Header Portrait Avatar'),
          desc: tr('نمایش یا مخفی‌سازی قاب عکس یا آیکون پرتره فرد در بالای شناسنامه', 'إظهار أو إخفاء إطار الصورة الشخصية أعلى الهوية', 'Show or hide the member portrait frame in the profile header'),
        },
        {
          key: 'showHeaderClanBadge',
          title: tr('برچسب عنوان خاندان در هدر (شیخ / شیخه / سید / سیده)', 'وسم اللقب العائلي في الرأس (شيخ/شيخة/سيد/سيدة)', 'Header Clan Title Badge'),
          desc: tr('نمایش یا مخفی‌سازی برچسب عنوان خاندان کنار نام در بالای شناسنامه', 'إظهار أو إخفاء وسم العائلة بجانب الاسم في الرأس', 'Show or hide the clan honorific badge beside the name'),
        },
        {
          key: 'showHeaderMetaRow',
          title: tr('زیرعنوان نسب و وضعیت حیات در هدر', 'سطر النسب والحالة في الرأس', 'Header Lineage & Status Line'),
          desc: tr('نمایش سطر «فرزند ... · در قید حیات / درگذشته» در زیر نام فرد', 'إظهار سطر «ابن/ابنة ... · حي/متوفى» أسفل الاسم', 'Show the child-of and living/deceased line under the header name'),
        },
        {
          key: 'showOfficialNameBadge',
          title: tr('نام شناسنامه‌ای و عنوان متداول/محلی', 'الاسم الرسمي في الهوية واللقب المتداول', 'Official Registry Name & Colloquial Badge'),
          desc: tr('نمایش برچسب نام رسمی و کارت مقایسه نام متداول با نام سجلی', 'عرض وسم الاسم الرسمي وبطاقة الاسم المتداول', 'Official document name pill and local-vs-official card'),
        },
        {
          key: 'showBirthDate',
          title: tr('تاریخ تولد و زادروز', 'تاريخ الميلاد', 'Birth Date Field'),
          desc: tr('نمایش تاریخ ولادت در کارت مشخصات هویتی', 'عرض تاريخ الميلاد في بطاقة البيانات', 'Display birth date inside profile identity grid'),
        },
        {
          key: 'showDeathDate',
          title: tr('تاریخ درگذشت', 'تاريخ الوفاة', 'Passing Date Field'),
          desc: tr('نمایش تاریخ وفات برای درگذشتگان', 'عرض تاريخ الوفاة للمتوفين', 'Display passing date for deceased members'),
        },
        {
          key: 'showDeathPlace',
          title: tr('مکان آرامگاه / محل درگذشت', 'مكان الوفاة / المثوى', 'Passing Location / Burial Place'),
          desc: tr('نمایش شهر یا آرامستان محل دفن/درگذشت', 'عرض مدينة أو مقبرة الوفاة', 'Display city or resting place for deceased members'),
        },
        {
          key: 'showAge',
          title: tr('سن دقیق محاسبه‌شده (سال، ماه و روز)', 'العمر المحسوب بدقة (سنة، شهر، يوم)', 'Calculated Age Breakdown'),
          desc: tr('نمایش سن کنونی یا سن هنگام درگذشت', 'عرض العمر الحالي أو العمر عند الوفاة', 'Exact calculated age or lifespan breakdown'),
        },
        {
          key: 'showClanBadge',
          title: tr('ردیف طایفه، تیره و شاخه خاندان', 'صف العشيرة والفرع العائلي', 'Clan & Family Lineage Row'),
          desc: tr('نمایش نام طایفه و خاندان در مشخصات سجلی', 'عرض اسم العشيرة والفرع في التفاصيل', 'Clan / family branch field in details grid'),
        },
        {
          key: 'showBirthPlace',
          title: tr('زادگاه و محل تولد', 'مكان الميلاد ومسقط الرأس', 'Birthplace Field'),
          desc: tr('نمایش شهر یا روستای محل ولادت', 'عرض مدينة أو قرية الميلاد', 'Show birthplace city or village'),
        },
        {
          key: 'showResidence',
          title: tr('محل سکونت فعلی', 'محل الإقامة الحالي', 'Current Residence Field'),
          desc: tr('نمایش محل اقامت فعلی برای افراد در قید حیات', 'عرض مكان الإقامة الحالي للأحياء', 'Show current residence for living members'),
        },
        {
          key: 'showOccupation',
          title: tr('شغل، پیشه و تخصص', 'المهنة والعمل والتخصص', 'Occupation Field'),
          desc: tr('نمایش پیشه و فعالیت شغلی در پروفایل', 'عرض المهنة والمسمى الوظيفي', 'Show career and profession field'),
        },
        {
          key: 'showContacts',
          title: tr('اطلاعات تماس (تلفن و ایمیل)', 'بيانات التواصل (الهاتف والبريد)', 'Contact Information (Phone & Email)'),
          desc: tr('نمایش تلفن و ایمیل (در صورت خاموش بودن سپر حریم خصوصی)', 'عرض الهاتف والبريد (وفق حالة درع الخصوصية)', 'Phone & email visibility when Privacy Shield is off'),
        },
        {
          key: 'showBiography',
          title: tr('بخش شرح حال و زندگینامه', 'قسم السيرة الذاتية ونبذة عن الحياة', 'Biography & Life Story Section'),
          desc: tr('کادر شرح حال، سرگذشت و خاطرات مکتوب', 'صندوق السيرة الذاتية والمذكرات المكتوبة', 'Written biography and life story block'),
        },
        {
          key: 'showDocuments',
          title: tr('گالری اسناد و عکس‌های تاریخی', 'معرض الوثائق والصور التاريخية', 'Historical Documents & Photo Gallery'),
          desc: tr('بخش نمایش و آپلود تصاویر اسناد هویتی و مدارک', 'قسم عرض ورفع الوثائق والشهادات القديمة', 'Documents, certificates, and archival scans gallery'),
        },
        {
          key: 'showAudioMemories',
          title: tr('خاطرات و پیام‌های صوتی', 'الذكريات والرسائل الصوتية', 'Recorded Audio Memories'),
          desc: tr('بخش پخش‌کننده و ضبط خاطرات صوتی', 'قسم تشغيل وتسجيل الذكريات الصوتية', 'Voice memories player and recording controls'),
        },
        {
          key: 'showVideoMemories',
          title: tr('خاطرات و فایل‌های ویدیویی', 'الذكريات ومقاطع الفيديو', 'Video Memories & Player'),
          desc: tr('بخش پخش‌کننده چندفرمته و آپلود/ضبط ویدیو (MP4، WebM، MOV، آپارات، یوتیوب)', 'قسم مشغل الفيديو متعدد الصيغ ورفع/تسجيل الفيديو', 'Multi-format video player and video upload/capture controls'),
        },
        {
          key: 'showMediaAddButtons',
          title: tr('دکمه‌های افزودن سند، صوت و ویدیو در شناسنامه', 'أزرار إضافة الوثائق والصوت والفيديو', 'Add Document, Audio & Video Buttons'),
          desc: tr('نمایش یا مخفی‌سازی دکمه‌های ثبت سند، ضبط صوت و افزودن ویدیو داخل پنجره مشخصات', 'إظهار أو إخفاء أزرار الإضافة داخل نافذة التفاصيل', 'Show or hide the add/record buttons inside documents, audio, and video sections'),
        },
      ],
    },
    {
      id: 'relations',
      title: tr('۴. بخش روابط خویشاوندی در شناسنامه', '٤. قسم العلاقات الأسرية وشجرة القرابة', '4. Family Relationships Rows'),
      icon: GitBranch,
      items: [
        {
          key: 'showRelationships',
          title: tr('نمایش کل بخش پیوندهای خویشاوندی', 'عرض قسم الروابط الأسرية بالكامل', 'Entire Relationships Section'),
          desc: tr('کنترل نمایش کلی ردیف‌های والدین، همسران، فرزندان و خواهر/برادرها', 'التحكم بعرض كتلة الروابط العائلية بالكامل', 'Master toggle for all relationship groups in profile modal'),
        },
        {
          key: 'showGrandparents',
          title: tr('ردیف پدربزرگ و مادربزرگ', 'صف الأجداد والجدات', 'Grandparents Row'),
          desc: tr('نمایش کارت‌های اجداد پدری و مادری', 'عرض بطاقات الأجداد من الجهتين', 'Paternal & maternal grandparents links'),
        },
        {
          key: 'showParents',
          title: tr('ردیف والدین (پدر و مادر)', 'صف الوالدين (الأب والأم)', 'Parents Row (Father & Mother)'),
          desc: tr('نمایش کارت‌های پدر و مادر در بخش پیوندها', 'عرض بطاقات الأب والأم', 'Direct parents links'),
        },
        {
          key: 'showSpouses',
          title: tr('ردیف همسران', 'صف الأزواج والزوجات', 'Spouses Row'),
          desc: tr('نمایش همسر یا همسران ثبت‌شده فرد', 'عرض الزوج أو الزوجات المسجلين', 'Recorded spouse links'),
        },
        {
          key: 'showChildren',
          title: tr('ردیف فرزندان', 'صف الأبناء والبنات', 'Children Row'),
          desc: tr('نمایش کارت‌های فرزندان مستقیم عضو', 'عرض بطاقات الأبناء المباشرين', 'Direct children links'),
        },
        {
          key: 'showSiblings',
          title: tr('ردیف برادران و خواهران', 'صف الإخوة والأخوات', 'Siblings Row'),
          desc: tr('نمایش خواهران و برادران تنی و ناتنی', 'عرض الإخوة والأخوات الأشقاء وغير الأشقاء', 'Full & half siblings links'),
        },
        {
          key: 'showMaternalLineageBanner',
          title: tr('بنر اطلاع‌رسانی نسبت مادری', 'لافتة توضيح النسب من جهة الأم', 'Maternal Lineage Info Banner'),
          desc: tr('کادر توضیح اتصال عضو از شاخه مادر محترم', 'صندوق توضيح انتماء العضو عبر جهة الأم', 'Informational notice for maternal branch relatives'),
        },
      ],
    },
  ];

  const renderPageHeaderGroup = (group: 'pages' | 'header') =>
    pageAndHeaderItems
      .filter((item) => item.group === group)
      .map((item) => {
        const isOn = isFeatureOn(item.key);
        const IconComp = item.icon;
        return (
          <button
            key={item.key}
            type="button"
            onClick={() => onToggleFeature(item.key)}
            id={`toggle-visibility-${String(item.key)}`}
            className={`w-full min-h-[56px] p-3 rounded-xl border ${isRtl ? 'text-right' : 'text-left'} flex items-center justify-between gap-3 transition-all cursor-pointer select-none ${
              isOn
                ? 'bg-white dark:bg-slate-900 border-emerald-400/70 dark:border-emerald-700 shadow-2xs'
                : 'bg-slate-50/80 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800 opacity-70 hover:opacity-95'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div
                className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border ${
                  isOn
                    ? 'bg-emerald-50 dark:bg-emerald-950/70 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                    : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-400'
                }`}
              >
                <IconComp className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-black text-slate-900 dark:text-slate-100 truncate">{item.title}</div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">{item.desc}</p>
              </div>
            </div>
            {renderToggleSwitch(isOn)}
          </button>
        );
      });

  return (
    <div className="bg-white dark:bg-slate-900 border border-natural-border/80 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 shadow-sm" id="site-visibility-control-center">
      {/* Header & Quick Presets */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-natural-border/60 dark:border-slate-800 pb-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 flex items-center justify-center shrink-0">
            <Eye className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm sm:text-base font-black text-natural-dark dark:text-white">
                {tr('مرکز مدیریت نمایش بخش‌های سایت برای عموم', 'مركز التحكم في ظهور أقسام الموقع للعامة', 'Public Site & Profile Visibility Control Center')}
              </h3>
              <span className="text-[11px] font-black px-2 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 tabular-nums">
                {toLocalizedDigits(visibilityCounts.active)} / {toLocalizedDigits(visibilityCounts.total)}{' '}
                {tr('بخش فعال', 'مفعّل', 'Active')}
              </span>
            </div>
            <p className="text-xs text-natural-sub dark:text-slate-400 mt-1">
              {tr(
                'تمامی صفحات، ابزارهای نوار بالا، امکانات درخت، فیلدهای کارت شجره‌نامه و اجزای پروفایل فرد را یکجا برای عموم فعال یا مخفی کنید.',
                'تحكم في ظهور أو إخفاء جميع الصفحات وأدوات الرأس والوحدات وبطاقات الشجرة وتفاصيل الملف الشخصي للزوار.',
                'Toggle every public page, header utility, tree module, mini-card field, and personal profile section in one place.'
              )}
            </p>
          </div>
        </div>

        {/* Presets */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={applyShowAllPreset}
            className="min-h-[40px] px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 shadow-2xs active:scale-95"
            id="btn-preset-show-all"
          >
            <Check className="w-3.5 h-3.5" />
            <span>{tr('نمایش همه', 'إظهار الكل', 'Show All')}</span>
          </button>
          <button
            type="button"
            onClick={applyMinimalPreset}
            className="min-h-[40px] px-3 py-1.5 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 dark:hover:bg-amber-950/70 text-amber-950 dark:text-amber-200 border border-amber-300 dark:border-amber-800 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 active:scale-95"
            id="btn-preset-minimal"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-600" />
            <span>{tr('حالت ضروری و خلوت', 'الوضع المبسط', 'Minimal Mode')}</span>
          </button>
          <button
            type="button"
            onClick={applyDefaultReset}
            className="min-h-[40px] px-3 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 active:scale-95"
            id="btn-preset-reset-defaults"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{tr('پیش‌فرض', 'الافتراضي', 'Default')}</span>
          </button>
        </div>
      </div>

      {presetFeedback && (
        <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200 text-xs font-black flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{presetFeedback}</span>
        </div>
      )}

      {/* Sub-tabs Bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar p-1.5 bg-natural-footer/40 dark:bg-slate-800/70 rounded-2xl border border-natural-border/70 dark:border-slate-700">
        {[
          {
            id: 'pages' as VisibilitySubTab,
            label: tr('صفحات و ابزارهای سایت', 'صفحات وأدوات الموقع', 'Site Pages & Header'),
            count: `${toLocalizedDigits(visibilityCounts.pagesActive)}/${toLocalizedDigits(13)}`,
          },
          {
            id: 'modules' as VisibilitySubTab,
            label: tr('ماژول‌ها و ابزارهای درخت', 'الوحدات وأدوات الشجرة', 'Modules & Tree Tools'),
            count: `${toLocalizedDigits(visibilityCounts.modulesActive)}/${toLocalizedDigits(15)}`,
          },
          {
            id: 'cards' as VisibilitySubTab,
            label: tr('کارت‌های کوچک شجره‌نامه', 'البطاقات الصغيرة على الشجرة', 'Tree Mini-Cards'),
            count: `${toLocalizedDigits(visibilityCounts.cardsActive)}/${toLocalizedDigits(visibilityCounts.cardsTotal)}`,
          },
          {
            id: 'profile' as VisibilitySubTab,
            label: tr('پروفایل و شناسنامه فرد', 'الملف الشخصي والهوية', 'Member Profile Sheet'),
            count: `${toLocalizedDigits(visibilityCounts.profileActive)}/${toLocalizedDigits(visibilityCounts.profileTotal)}`,
          },
        ].map((tab) => {
          const isSelected = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSubTab(tab.id)}
              id={`visibility-subtab-${tab.id}`}
              className={`shrink-0 min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
                isSelected
                  ? 'bg-white dark:bg-slate-900 text-emerald-800 dark:text-emerald-300 shadow-xs border border-emerald-300/70 dark:border-emerald-700'
                  : 'text-natural-sub dark:text-slate-300 hover:text-natural-dark hover:bg-white/60 dark:hover:bg-slate-800'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`text-[10px] px-1.5 py-0.5 rounded-md tabular-nums ${
                  isSelected
                    ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-900 dark:text-emerald-200'
                    : 'bg-slate-200/70 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Panel 1: Site Pages & Header Controls */}
      {activeSubTab === 'pages' && (
        <div className="space-y-5">
          <div className="space-y-2.5">
            <h4 className="text-xs font-black text-slate-800 dark:text-slate-200 flex items-center gap-2">
              <LayoutGrid className="w-4 h-4 text-emerald-600" />
              <span>{tr('صفحات اصلی و تب‌های ناوبری سایت', 'الصفحات الرئيسية وتبويبات التنقل', 'Main Navigation Pages & Report Views')}</span>
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {renderPageHeaderGroup('pages')}
            </div>
          </div>

          <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <h4 className="text-xs font-black text-slate-800 dark:text-slate-200 flex items-center gap-2">
              <Globe className="w-4 h-4 text-sky-600" />
              <span>{tr('دکمه‌ها و ابزارهای نوار بالا و منوی موبایل', 'أزرار وأدوات الشريط العلوي وقائمة الجوال', 'Top Header & Mobile Drawer Utilities')}</span>
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {renderPageHeaderGroup('header')}
            </div>
          </div>
        </div>
      )}

      {/* Panel 2: Specialized Modules & Large Tree Tools */}
      {activeSubTab === 'modules' && (
        <div className="space-y-5">
          <div className="space-y-2.5">
            <h4 className="text-xs font-black text-slate-800 dark:text-slate-200 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-600" />
              <span>{tr('ماژول‌ها و امکانات ویژه خاندان', 'الوحدات والميزات الخاصة للعائلة', 'Specialized Family Features & Modules')}</span>
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {moduleItems
                .filter((item) => item.group === 'modules')
                .map((item) => {
                  const isOn = isFeatureOn(item.key);
                  const IconComp = item.icon;
                  return (
                    <div
                      key={item.key}
                      className={`p-3 rounded-xl border transition-all flex flex-col justify-between gap-2 ${
                        isOn
                          ? 'bg-white dark:bg-slate-900 border-emerald-400/70 dark:border-emerald-700 shadow-2xs'
                          : 'bg-slate-50/80 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800 opacity-75'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onToggleFeature(item.key)}
                        id={`toggle-module-${String(item.key)}`}
                        className={`w-full min-h-[44px] ${isRtl ? 'text-right' : 'text-left'} flex items-center justify-between gap-3 cursor-pointer select-none`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <div
                            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border ${
                              isOn
                                ? 'bg-emerald-50 dark:bg-emerald-950/70 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                                : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-400'
                            }`}
                          >
                            <IconComp className="w-4 h-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-black text-slate-900 dark:text-slate-100 truncate">{item.title}</div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1 mt-0.5">{item.desc}</p>
                          </div>
                        </div>
                        {renderToggleSwitch(isOn)}
                      </button>

                      {item.action && (
                        <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800 flex justify-end">
                          <button
                            type="button"
                            onClick={item.action.onClick}
                            className="text-[11px] font-black text-amber-800 dark:text-amber-300 hover:underline flex items-center gap-1 cursor-pointer"
                          >
                            <span>{item.action.label}</span>
                            <ExternalLink className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>
          </div>

          <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800" id="management-large-tree-tools-section">
            <h4 className="text-xs font-black text-slate-800 dark:text-slate-200 flex items-center gap-2">
              <GitBranch className="w-4 h-4 text-emerald-600" />
              <span>{tr('ابزارهای پیمایش و فیلتر روی بوم شجره‌نامه', 'أدوات التصفح والتصفية على لوحة الشجرة', 'Tree Canvas Navigation & Filtering Tools')}</span>
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              {moduleItems
                .filter((item) => item.group === 'canvas')
                .map((item) => {
                  const isOn = isFeatureOn(item.key);
                  const IconComp = item.icon;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => onToggleFeature(item.key)}
                      id={`toggle-feature-${String(item.key)}`}
                      className={`w-full min-h-[60px] p-3 rounded-xl border ${isRtl ? 'text-right' : 'text-left'} flex items-center justify-between gap-2.5 transition-all cursor-pointer select-none ${
                        isOn
                          ? 'bg-white dark:bg-slate-900 border-emerald-400/70 dark:border-emerald-700 shadow-2xs'
                          : 'bg-slate-50/80 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800 opacity-70'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                          <IconComp className="w-4 h-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-black text-slate-900 dark:text-slate-100 leading-snug">{item.title}</div>
                          <p className="text-[10.5px] text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5">{item.desc}</p>
                        </div>
                      </div>
                      {renderToggleSwitch(isOn)}
                    </button>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {/* Panel 3: Tree Mini-Cards Customization */}
      {activeSubTab === 'cards' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/60 rounded-xl">
            <p className="text-xs text-emerald-950 dark:text-emerald-200 font-medium leading-relaxed">
              {tr(
                'تعیین کنید چه اجزا و دکمه‌هایی روی کارت‌های کوچک اعضا در بوم شجره‌نامه نمایش داده شود.',
                'حدّد العناصر والأزرار التي تظهر على البطاقات الصغيرة للأعضاء في شجرة العائلة.',
                'Choose which details and buttons render on member mini-cards across the family tree canvas.'
              )}
            </p>
            <button
              type="button"
              onClick={() => onUpdateCardDisplayConfig && onUpdateCardDisplayConfig(DEFAULT_TREE_CARD_DISPLAY_CONFIG)}
              className="min-h-[38px] px-3 py-1.5 bg-white dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0 hover:bg-emerald-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{tr('بازنشانی کارت‌ها', 'إعادة ضبط البطاقات', 'Reset Cards')}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {cardOptions.map((item) => {
              const isChecked = isCardOptOn(item.key);
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => onUpdateCardDisplayConfig && onUpdateCardDisplayConfig({ [item.key]: !isChecked })}
                  className={`w-full min-h-[54px] p-3 rounded-xl border ${isRtl ? 'text-right' : 'text-left'} flex items-center justify-between gap-3 cursor-pointer transition-all select-none ${
                    isChecked
                      ? 'bg-white dark:bg-slate-900 border-emerald-400/70 dark:border-emerald-700 shadow-2xs'
                      : 'bg-slate-50/80 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800 opacity-70'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-black text-slate-900 dark:text-slate-100">{item.title}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{item.desc}</div>
                  </div>
                  {renderToggleSwitch(isChecked)}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Panel 4: Personal Profile / Member Detail Modal Customization */}
      {activeSubTab === 'profile' && (
        <div className="space-y-4">
          {/* Privacy Shield Status Alert */}
          <div className="p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-start gap-2.5 text-xs">
              <Lock className={`w-4 h-4 mt-0.5 shrink-0 ${privacyShieldEnabled ? 'text-emerald-600' : 'text-amber-600'}`} />
              <div>
                <span className="font-black text-slate-900 dark:text-slate-100">
                  {privacyShieldEnabled
                    ? tr('سپر حریم خصوصی فعال است:', 'درع الخصوصية مفعّل:', 'Privacy Shield Active:')
                    : tr('سپر حریم خصوصی خاموش است:', 'درع الخصوصية متوقف:', 'Privacy Shield Off:')}
                </span>{' '}
                <span className="text-slate-600 dark:text-slate-400">
                  {privacyShieldEnabled
                    ? tr(
                        'شماره تماس و مدارک هویتی برای عموم مخفی است (حتی اگر تیک آن پایین روشن باشد).',
                        'أرقام الهواتف والوثائق مخفية عن العامة حالياً.',
                        'Contacts and documents remain hidden from visitors regardless of field toggles.'
                      )
                    : tr(
                        'فیلدهای تماس و مدارک بر اساس تنظیمات زیر برای عموم نمایش داده می‌شوند.',
                        'تُعرض بيانات التواصل والوثائق للعامة حسب الخيارات أدناه.',
                        'Contacts and documents follow the visibility toggles below.'
                      )}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onJumpToPrivacySection}
                className="min-h-[36px] px-2.5 py-1 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 rounded-lg text-[11px] font-bold cursor-pointer hover:bg-slate-100"
              >
                {tr('تنظیم سپر حریم خصوصی', 'ضبط درع الخصوصية', 'Privacy Shield')}
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateMemberDetailDisplayConfig &&
                  onUpdateMemberDetailDisplayConfig(DEFAULT_MEMBER_DETAIL_DISPLAY_CONFIG)
                }
                className="min-h-[36px] px-2.5 py-1 bg-white dark:bg-slate-900 border border-purple-300 dark:border-purple-700 text-purple-900 dark:text-purple-200 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer hover:bg-purple-50"
              >
                <RotateCcw className="w-3 h-3" />
                <span>{tr('بازنشانی شناسنامه', 'إعادة ضبط الملف', 'Reset Profile')}</span>
              </button>
            </div>
          </div>

          {profileSections.map((sec) => {
            const SecIcon = sec.icon;
            return (
              <div key={sec.id} className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 first:border-t-0 first:pt-0">
                <h4 className="text-xs font-black text-slate-800 dark:text-slate-200 flex items-center gap-2">
                  <SecIcon className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                  <span>{sec.title}</span>
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {sec.items.map((item) => {
                    const isChecked = isProfileOptOn(item.key);
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() =>
                          onUpdateMemberDetailDisplayConfig &&
                          onUpdateMemberDetailDisplayConfig({ [item.key]: !isChecked })
                        }
                        className={`w-full min-h-[54px] p-3 rounded-xl border ${isRtl ? 'text-right' : 'text-left'} flex items-center justify-between gap-3 cursor-pointer transition-all select-none ${
                          isChecked
                            ? 'bg-white dark:bg-slate-900 border-purple-300/80 dark:border-purple-700 shadow-2xs'
                            : 'bg-slate-50/80 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800 opacity-70'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-black text-slate-900 dark:text-slate-100 flex items-center gap-1.5 flex-wrap">
                            <span>{item.title}</span>
                            {item.key === 'showQuickAddRelativesRow' && <UserCheck className="w-3 h-3 text-amber-600 shrink-0" />}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{item.desc}</div>
                        </div>
                        {renderToggleSwitch(isChecked)}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
