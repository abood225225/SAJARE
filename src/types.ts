/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type Gender = 'male' | 'female' | 'other';
export type AppLanguage = 'fa' | 'ar' | 'en';

export interface HighlightedKinshipPath {
  personAId: string;
  personBId: string;
  commonAncestorId?: string | null;
  orderedMemberIds: string[];
  relationshipTitle: string;
  branchType: 'paternal' | 'maternal' | 'general';
}

export interface IdentityDocument {
  id: string;
  title: string; // e.g. "صفحه اول شناسنامه", "کارت ملی", "سند قدیمی"
  url: string; // Base64 or image data URL
  fileType?: 'image' | 'pdf' | string;
  uploadDate?: string;
  notes?: string;
}

export interface AudioMemory {
  id: string;
  title: string; // e.g. "خاطره صوتی", "صدای پدربزرگ", "مصاحبه خانوادگی", "پیام صوتی"
  url: string; // Base64 audio data URL or audio URL
  duration?: number; // duration in seconds
  recordedDate?: string; // e.g. "1385/04/10" or "سال ۱۳۷۰"
  description?: string;
  fileSize?: string;
}

export interface VideoMemory {
  id: string;
  title: string; // عنوان ویدیو
  url: string; // لینک مستقیم ویدیو، لینک آپارات/یوتیوب/درایو، Base64 کوتاه یا شناسه حافظه محلی (local-video://)
  mimeType?: string; // مثلا video/mp4, video/webm, video/quicktime, video/x-matroska
  format?: string; // MP4, WEBM, MOV, MKV, AVI, OGV, M4V, 3GP, HLS, APARAT, YOUTUBE, GDRIVE, VIMEO, URL
  sourceType?: 'upload' | 'url' | 'embed' | 'record';
  duration?: number; // مدت زمان به ثانیه
  recordedDate?: string;
  description?: string;
  fileSize?: string;
  posterUrl?: string; // تصویر پیش‌نمایش / کاور کم‌حجم
}

export interface FamilyMember {
  id: string;
  firstName: string; // نام عامیانه / معروف به (نام اصلی و نمایشی در شجره‌نامه)
  lastName: string;
  firstNameEn?: string; // نام به انگلیسی (اختیاری - برای اقوام مقیم خارج)
  lastNameEn?: string; // نام خانوادگی به انگلیسی (اختیاری)
  firstNameAr?: string; // الاسم بالعربية (اختياري)
  lastNameAr?: string; // اسم العائلة بالعربية (اختياري)
  officialName?: string; // نام شناسنامه‌ای / رسمی (سجلی) در صورت تفاوت با نام عامیانه
  nickname?: string; // لقب / شهرت یا نام مستعار
  gender: Gender;
  birthDate?: string; // Standard format or free text (e.g. "1350" or "1350/04/12")
  deathDate?: string;
  // Multi-calendar date support (شمسی، هجری قمری و میلادی)
  birthCalendarType?: 'shamsi' | 'qamari' | 'gregorian';
  birthDateShamsi?: string;
  birthDateQamari?: string;
  birthDateGregorian?: string;
  deathCalendarType?: 'shamsi' | 'qamari' | 'gregorian';
  deathDateShamsi?: string;
  deathDateQamari?: string;
  deathDateGregorian?: string;
  isDeceased: boolean;
  birthPlace?: string;
  deathPlace?: string;
  currentResidence?: string;
  occupation?: string;
  bio?: string;
  notes?: string; // یادداشت‌ها و وقایع تاریخی اختصاصی
  avatar?: string; // Custom URL or emoji/icon placeholder
  phone?: string;
  email?: string;
  clan?: string; // خاندان (Clan / Lineage / House)
  isRoot?: boolean; // آیا نقطه تمرکز/جد اصلی شجره‌نامه است؟
  isFocalRoot?: boolean; // مشخصه یونیک نقطه تمرکز اولیه‌
  documents?: IdentityDocument[]; // Identity documents & historical papers
  audioMemories?: AudioMemory[]; // Voice recordings & historical audio memories
  videoMemories?: VideoMemory[]; // Video clips, links & visual memories in multiple formats
  
  // Burial & Cemetery details (آرامستان و مزار)
  burialPlace?: string; // e.g. "آرامستان کهن کاریان"
  cemeteryPlot?: string; // شماره قطعه، ردیف یا نام بخش مزار
  gravePhoto?: string; // عکس سنگ مزار
  graveInscription?: string; // متن کتیبه و سنگ‌نبشته
  burialCoords?: { lat: number; lng: number }; // مختصات جغرافیایی آرامگاه

  // Relationships
  fatherId?: string;
  motherId?: string;
  spouseId?: string; // Main spouse (or current partner)
  spouseIds?: string[]; // Multiple spouses support (چند همسری: فهرستی از تمام همسران)
  divorcedSpouseIds?: string[]; // همسران سابق که طلاق گرفته یا متارکه کرده‌اند (برای فردی که چند بار ازدواج کرده و طلاق گرفته است)
  isNotFromSpouse?: boolean; // If true, child is not from the parent's spouse (single parent or from another marriage)
}

export interface FamilyTreeData {
  members: Record<string, FamilyMember>;
}

export type ThemeMode = 'light' | 'dark' | 'auto-system' | 'auto-time';

export interface AutoThemeConfig {
  mode: ThemeMode;
  nightStartHour: number; // e.g. 19 (7 PM)
  nightEndHour: number;   // e.g. 6 (6 AM)
}

export interface ColorTheme {
  id: string;
  name: string;
  primary: string;
  hover: string;
}

export const COLOR_THEMES: ColorTheme[] = [
  { id: 'olive', name: 'زیتونی سنتی', primary: '#7D8461', hover: '#6B7152' },
  { id: 'parchment', name: 'نسخه خطی و کاغذ کهن (تذهیب)', primary: '#96602A', hover: '#7A4D1F' },
  { id: 'blue', name: 'سرمه‌ای سلطنتی', primary: '#1E3E62', hover: '#152C46' },
  { id: 'turquoise', name: 'فیروزه‌ای نیشابور', primary: '#0E7C7B', hover: '#0B6160' },
  { id: 'red', name: 'سرخ اناری (یلدا)', primary: '#9B2226', hover: '#7F1A1D' },
  { id: 'brown', name: 'قهوه‌ای بلوطی', primary: '#8C5E3C', hover: '#70492E' },
  { id: 'green', name: 'سبز سروناز', primary: '#1B4D3E', hover: '#13382D' },
];

export type PersianFont = 'vazirmatn' | 'yekan' | 'shabnam' | 'nastaliq';

export interface FontOption {
  id: PersianFont;
  name: string;
  family: string;
  cssClass: string;
  badge: string;
  description: string;
  sampleText: string;
}

export const FONT_OPTIONS: FontOption[] = [
  {
    id: 'vazirmatn',
    name: 'وزیرمتن (Vazirmatn)',
    family: '"Vazirmatn", ui-sans-serif, system-ui, sans-serif',
    cssClass: 'font-vazirmatn',
    badge: 'پیش‌فرض و استاندارد',
    description: 'قلم مدرن، هندسی و بسیار خوانا و روان برای تمامی دستگاه‌ها',
    sampleText: 'شجره‌نامه خاندان بزرگ صدیقی کاریان و مشایخ',
  },
  {
    id: 'yekan',
    name: 'یکان (Yekan)',
    family: '"Yekan", "BYekan", "yekan", "Vazirmatn", sans-serif',
    cssClass: 'font-yekan',
    badge: 'هندسی و نام‌آشنا',
    description: 'قلم نام‌آشنا و محبوب وب فارسی با لبه‌های ملایم و تناسبات دلنشین',
    sampleText: 'تبارنامه و پیوند خانوادگی نسل‌های کهن',
  },
  {
    id: 'shabnam',
    name: 'شبنم (Shabnam)',
    family: '"Shabnam", "Vazirmatn", sans-serif',
    cssClass: 'font-shabnam',
    badge: 'نرم و صمیمی',
    description: 'قلمی زیبا با حس صمیمی و خوانایی عالی برگرفته از خانواده یکان',
    sampleText: 'ثبت و ماندگاری یاد و نام نیاکان و بزرگان',
  },
  {
    id: 'nastaliq',
    name: 'نستعلیق کهن (IranNastaliq)',
    family: '"IranNastaliq", "Noto Nastaliq Urdu", "Amiri", serif',
    cssClass: 'font-nastaliq',
    badge: 'خط سنتی و کهن',
    description: 'عروس خطوط اسلامی-ایرانی؛ بسیار فاخر و باوقار برای تبارنامه‌های اصیل',
    sampleText: 'بسم‌الله‌الرحمن‌الرحیم • شجره‌نامه مبارک خاندان صدیقی',
  },
];

export interface TreeCardDisplayConfig {
  showAvatar: boolean;          // نمایش تصویر چهره یا آیکون
  showClanBadge: boolean;       // نمایش نام خاندان و طایفه
  showLifespanYears: boolean;   // نمایش سال‌های تولد و وفات
  showAge: boolean;             // نمایش سن (سال)
  showOccupation: boolean;      // نمایش شغل
  showSpouseSubtitle: boolean;  // نمایش نام همسران نسبی زیر کارت
  showQuickActionButtons: boolean; // نمایش دکمه‌های سریع (افزودن عضو، جزییات)
  showHideMemberButton?: boolean;  // دکمه مخفی‌سازی سریع فرد
  showMaternalBadge?: boolean;     // نشان اختصاصی نسب از طریق مادر
  showGenderStrip?: boolean;       // نوار رنگی جنسیت و وضعیت بالای کارت

  // تنظیمات اختصاصی قلم (فونت) و پالت رنگ تیره نام و نام خانوادگی
  nameFont?: string;            // قلم انتخابی نام‌ها ('vazirmatn' | 'nastaliq' | 'sahel' | 'shabnam' | 'samim' | 'yekan')
  firstNameColor?: string;      // رنگ تیره و مشخص نام کوچک در روز (پیش‌فرض مشکی خالص #000000)
  lastNameColor?: string;       // رنگ متمایز و هماهنگ نام خانوادگی/خاندان در روز (پیش‌فرض قهوه‌ای سوخته #5C240A)
  firstNameDarkColor?: string;  // رنگ نام در حالت شب (پیش‌فرض سفید خالص #FFFFFF)
  lastNameDarkColor?: string;   // رنگ نام خانوادگی در حالت شب (پیش‌فرض طلایی روشن #FCD34D)
  nameFontSize?: string;        // اندازه قلم: 'small' | 'medium' | 'large' | 'extralarge'
  nameFontWeight?: string;      // ضخامت قلم: 'bold' | 'extrabold' | 'black'
  cardFontSize?: 'small' | 'medium' | 'large' | 'extralarge'; // اندازه کلی فونت متون کارت شجره‌نامه (ریز، استاندارد، درشت، خیلی درشت)
}

export const DEFAULT_TREE_CARD_DISPLAY_CONFIG: TreeCardDisplayConfig = {
  showAvatar: true,
  showClanBadge: true,
  showLifespanYears: true,
  showAge: true,
  showOccupation: true,
  showSpouseSubtitle: true,
  showQuickActionButtons: true,
  showHideMemberButton: true,
  showMaternalBadge: true,
  showGenderStrip: true,
  nameFont: 'vazirmatn',
  firstNameColor: '#000000',
  lastNameColor: '#5C240A',
  firstNameDarkColor: '#FFFFFF',
  lastNameDarkColor: '#FCD34D',
  nameFontSize: 'medium',
  nameFontWeight: 'black',
  cardFontSize: 'medium',
};

export interface MemberDetailDisplayConfig {
  showAge: boolean;               // نمایش سن دقیق (روز، ماه و سال)
  showCalendarSelector: boolean;  // انتخابگر و تطبیق گاه‌شماری‌ها (شمسی، قمری، میلادی)
  showClanBadge: boolean;         // خاندان و طایفه
  showBirthPlace: boolean;        // محل تولد
  showResidence: boolean;         // محل سکونت
  showOccupation: boolean;        // شغل و پیشه
  showContacts: boolean;          // اطلاعات تماس (تلفن و ایمیل)
  showBiography: boolean;         // شرح حال و زندگینامه
  showDocuments: boolean;         // اسناد، مدارک، وقف‌نامه‌ها و عکس‌های تاریخی
  showAudioMemories: boolean;     // خاطرات و پیام‌های صوتی
  showVideoMemories?: boolean;    // خاطرات و فیلم‌های ویدیویی
  showRelationships: boolean;     // بخش روابط فامیلی و خویشاوندی
  showMaternalLineageBanner: boolean; // بنر راهنمای پیوند از طریق مادر
  showQuickAddRelativesRow: boolean;  // نوار اقدام سریع افزودن بستگان (+ پدر، مادر، همسر، فرزند)
  showActionToolbar?: boolean;    // نوار ابزارهای هدر شناسنامه (چهره‌شناسی، ارث، مزار، احیا)
  showEditButton?: boolean;       // دکمه ثبت و ویرایش اطلاعات / پیشنهاد ویرایش
  showFacialResemblance?: boolean; // دکمه چهره‌شناسی نسلی در هدر شناسنامه
  showKinshipCalculator?: boolean; // دکمه محاسبه نسبت فامیلی در هدر شناسنامه
  showPhotoRestoration?: boolean; // دکمه احیا و رنگی‌ساز عکس در هدر شناسنامه
  showInheritanceCalculator?: boolean; // دکمه محاسبه ارث شرعی شافعی در هدر شناسنامه
  showTraditionalLeafTree?: boolean; // دکمه شجره درختی سنتی و برگ‌ها در هدر شناسنامه
  showCemeteryMap?: boolean;      // دکمه مزار کاریان در هدر شناسنامه
  showDeleteButton?: boolean;     // دکمه حذف عضو
  showComparativeCalendars?: boolean; // دکمه تطبیق هم‌زمان ۳ تقویم
  showOfficialNameBadge?: boolean; // نمایش نام رسمی شناسنامه‌ای و تطبیق نام عامیانه
  showBirthDate?: boolean;        // نمایش تاریخ ولادت
  showDeathDate?: boolean;        // نمایش تاریخ وفات
  showDeathPlace?: boolean;       // نمایش محل وفات
  showGrandparents?: boolean;     // ردیف پدربزرگ و مادربزرگ در بخش روابط
  showParents?: boolean;          // ردیف والدین (پدر و مادر) در بخش روابط
  showSpouses?: boolean;          // ردیف همسران در بخش روابط
  showChildren?: boolean;         // ردیف فرزندان در بخش روابط
  showSiblings?: boolean;         // ردیف برادران و خواهران در بخش روابط
  showShareProfileButton?: boolean; // دکمه کپی لینک اشتراک‌گذاری پروفایل در هدر
  showAvatar?: boolean;           // نمایش تصویر پرتره / آواتار در هدر شناسنامه
  showHeaderClanBadge?: boolean;  // برچسب خاندان / عنوان در هدر (شیخ، شیخه، سید، سیده)
  showHeaderMetaRow?: boolean;    // زیرعنوان نسب و وضعیت حیات در هدر شناسنامه
  showSummaryMetrics?: boolean;   // نوار خلاصه آماری (فرزند، خواهر و برادر، سند و یادگار)
  showLineageStory?: boolean;     // دکمه داستان نسب (اسلاید و استوری)
  showMediaAddButtons?: boolean;  // دکمه‌های ثبت سند، صوت و ویدیو در شناسنامه
}

export const DEFAULT_MEMBER_DETAIL_DISPLAY_CONFIG: MemberDetailDisplayConfig = {
  showAge: true,
  showCalendarSelector: true,
  showClanBadge: true,
  showBirthPlace: true,
  showResidence: true,
  showOccupation: true,
  showContacts: true,
  showBiography: true,
  showDocuments: true,
  showAudioMemories: true,
  showVideoMemories: true,
  showRelationships: true,
  showMaternalLineageBanner: true,
  showQuickAddRelativesRow: true,
  showActionToolbar: true,
  showEditButton: true,
  showFacialResemblance: true,
  showKinshipCalculator: true,
  showPhotoRestoration: true,
  showInheritanceCalculator: true,
  showTraditionalLeafTree: true,
  showCemeteryMap: true,
  showDeleteButton: true,
  showComparativeCalendars: true,
  showOfficialNameBadge: true,
  showBirthDate: true,
  showDeathDate: true,
  showDeathPlace: true,
  showGrandparents: true,
  showParents: true,
  showSpouses: true,
  showChildren: true,
  showSiblings: true,
  showShareProfileButton: true,
  showAvatar: true,
  showHeaderClanBadge: true,
  showHeaderMetaRow: true,
  showSummaryMetrics: true,
  showLineageStory: true,
  showMediaAddButtons: true,
};

export type AttendeeStatus = 'approved' | 'pending' | 'rejected';

export interface ReunionAttendee {
  id: string;
  name: string;
  clanOrBranch: string;
  guestCount: number;
  contact: string;
  message?: string;
  registeredAt: string;
  status: AttendeeStatus;
  rejectionReason?: string;
  notes?: string;
}

export interface ReunionSettings {
  title: string;
  subtitle: string;
  dateStr: string;
  timeStr: string;
  targetIsoDate: string;
  location: string;
  venueAddress: string;
  maxCapacity: number;
  isRegistrationOpen: boolean;
  registrationDeadline: string;
  announcementText?: string;
}

export const DEFAULT_REUNION_SETTINGS: ReunionSettings = {
  title: 'گردهمایی بزرگ و سالیانه خاندان صدیقی کاریان',
  subtitle: 'همایش همبستگی، پاسداشت نیاکان و صله رحم در کهن‌دیار کاریان',
  dateStr: '۱۵ فروردین ۱۴۰۵ - روز کاریان کهن',
  timeStr: 'ساعت ۰۸:۳۰ صبح الی ۱۷:۰۰ عصر',
  targetIsoDate: '2026-04-04T08:30:00',
  location: 'کاریان کهن، خطه تاریخی لارستان، استان فارس',
  venueAddress: 'مجتمع فرهنگی، مذهبی',
  maxCapacity: 450,
  isRegistrationOpen: true,
  registrationDeadline: '۲۵ اسفند ۱۴۰۴',
  announcementText: 'از عموم خویشاوندان، بزرگان، جوانان و خانواده‌های گرامی خاندان صدیقی دعوت به عمل می‌آید در این گردهمایی باشکوه حضور به هم رسانند.',
};

export const DEFAULT_REUNION_ATTENDEES: ReunionAttendee[] = [];

// ==========================================
// Features Visibility Configuration (تنظیمات نمایش و عدم نمایش امکانات در پنل مدیریت)
// ==========================================

export interface FeaturesVisibilityConfig {
  // Core Navigation Pages & Report Sub-views
  showFamilyTree: boolean; // نمایش درختواره و شجره‌نامه تعاملی
  showReportsTab?: boolean; // تب گزارش‌ها و آمار در منوی اصلی
  showStatsSubTab?: boolean; // بخش خلاصه و تحلیل در گزارش‌ها
  showDocumentsTab?: boolean; // بخش اسناد و مدارک کهن
  showGeoMapSubTab?: boolean; // نقشه جغرافیایی خاندان
  showTimelineSubTab?: boolean; // گاه‌شمار وقایع تاریخی
  showAboutTab?: boolean; // تب درباره و راهنمای سامانه

  // Global Header & Quick Utility Controls
  showLanguageSwitcher?: boolean; // انتخابگر زبان (فارسی / عربی / انگلیسی)
  showThemeAndAccessibilityControls?: boolean; // دکمه‌های دسترسی‌پذیری، پوسته و میانبرها
  showPwaInstallButton?: boolean; // دکمه نصب اپلیکیشن (PWA)
  showClientRefreshButton?: boolean; // دکمه بروزرسانی اطلاعات برای عموم
  showWhatsappAdminContact?: boolean; // دکمه ارتباط مستقیم واتساپ با مدیر

  // Specialized Modules & Features
  showTraditionalLeafTree?: boolean; // نمایش شجره برگی سنتی (بوستان نیاکان)
  showQuranGathering: boolean; // محفل هفتگی قرآن‌خوانی
  showCharityFund?: boolean; // صندوق خیریه و قرض‌الحسنه طایفه
  showCommunityAds?: boolean; // تبلیغات شما (معرفی کسب‌وکارها و تبلیغات اعضا و دیگران)
  showFamilyChat?: boolean; // گفتگوی خانوادگی و گروه‌های چت اعضای خاندان
  showReunionHub: boolean; // گردهمایی بزرگ خاندان
  showFacialResemblance: boolean; // آلبوم چهره‌شناسی خانوادگی (شباهت نسل‌ها)
  showPhotoRestoration: boolean; // احیاگر و رنگی‌ساز عکس‌های قدیمی
  showShafiiInheritance: boolean; // ماشین‌حساب احکام ارث فقه شافعی
  showKarianCemetery: boolean; // نقشه مزار درگذشتگان کاریان کهن
  showLineageScroll: boolean; // طومار کهن سلسله‌نسب
  showGuestContribution: boolean; // فرم ارسال اطلاعات و عکس اقوام (فرم مهمان)
  showDigitalHeritageCard: boolean; // کارت دیجیتال میراث
  showKinshipCalculator: boolean; // محاسبه‌گر نسبت‌های فامیلی
  showAdvancedSearch: boolean; // جستجوی پیشرفته اعضا

  // Large-Tree Navigation & Layout Tools
  showDepthAndAccordionControls?: boolean; // اسلایدر کنترل عمق نسل و حالت آکاردئونی باز شدن شاخه‌ها
  showBranchQuickTabs?: boolean; // تب‌های انتخاب سریع تیره و شاخه اصلی در بالای صفحه
  showMillerColumnBrowser?: boolean; // مرورگر ستونی نسل‌ها (مناسب موبایل و دسکتاپ)

  // Cemetery custom map settings
  customCemeteryMapUrl?: string; // تصویر اختصاصی نقشه یا طرح آرامستان کاریان
  cemeteryMinGeneration?: number; // حداقل نسل پیش‌فرض نمایش درگذشتگان در نقشه مزار (پیش‌فرض: ۵۰)
}

export const DEFAULT_FEATURES_VISIBILITY: FeaturesVisibilityConfig = {
  showFamilyTree: true,
  showReportsTab: true,
  showStatsSubTab: true,
  showDocumentsTab: true,
  showGeoMapSubTab: true,
  showTimelineSubTab: true,
  showAboutTab: true,
  showLanguageSwitcher: true,
  showThemeAndAccessibilityControls: true,
  showPwaInstallButton: true,
  showClientRefreshButton: true,
  showWhatsappAdminContact: true,
  showTraditionalLeafTree: false,
  showQuranGathering: true,
  showCharityFund: true,
  showCommunityAds: true,
  showFamilyChat: true,
  showReunionHub: true,
  showFacialResemblance: true,
  showPhotoRestoration: true,
  showShafiiInheritance: true,
  showKarianCemetery: true,
  showLineageScroll: true,
  showGuestContribution: true,
  showDigitalHeritageCard: true,
  showKinshipCalculator: true,
  showAdvancedSearch: true,
  showDepthAndAccordionControls: true,
  showBranchQuickTabs: true,
  showMillerColumnBrowser: true,
  customCemeteryMapUrl: '',
  cemeteryMinGeneration: 50,
};

// ==========================================
// Weekly Family Quran Gathering Types (محفل هفتگی قرآن‌خوانی خاندان)
// ==========================================

export type QuranApprovalStatus = 'pending' | 'confirmed' | 'rejected';

export interface QuranGatheringParticipant {
  id: string;
  name: string;
  memberId?: string;
  guestCount: number;
  phone?: string;
  note?: string;
  registeredAt: string;
  isConfirmed?: boolean; // تایید حضور توسط مدیریت (سازگار با نسخه قبل)
  confirmedAt?: string;
  status?: QuranApprovalStatus; // وضعیت تایید: در انتظار / تایید شده / رد شده
  rejectionReason?: string; // دلیل رد در صورت رد شدن
  targetWeek?: string; // قید هفته: 'current' | 'next_week' | '2_weeks' | '3_weeks' | '4_weeks' | 'custom'
  targetWeekLabel?: string; // برچسب نمایشی قید هفته (مثلاً: 'جلسه همین هفته'، 'هفته آینده'، '۲ هفته بعد' و...)
}

export interface QuranHostVolunteer {
  id: string;
  name: string;
  memberId?: string;
  phone: string;
  suggestedDate: string;
  location?: string;
  note?: string;
  status: 'pending' | 'confirmed' | 'rejected' | 'completed';
  rejectionReason?: string;
  createdAt: string;
}

export interface QuranGatheringSession {
  id: string;
  sessionNumber: number;
  title: string;
  hostName: string;
  hostMemberId?: string;
  hostPhone?: string;
  location: string;
  dateStr: string;
  timeStr: string;
  
  // Quran Pages Tracker (صفحات قرآن عثمان طه ۱ الی ۶۰۴)
  startPage: number;
  endPage?: number;
  nextWeekStartPage?: number;
  currentJuz?: number;
  surahName?: string;
  
  // Post-session results & Admin management
  totalAttended?: number;
  isFinished?: boolean;
  dedicatedToDeceased?: string[];
  hostReportNotes?: string;
  
  // Host Confirmation & Program Extras
  isHostConfirmed?: boolean; // وضعیت تایید قطعی میزبان توسط مدیریت
  hostConfirmedAt?: string;
  hostStatus?: QuranApprovalStatus; // وضعیت تایید یا رد میزبان: 'pending' | 'confirmed' | 'rejected'
  hostRejectionReason?: string; // دلیل رد میزبان
  reciters?: string; // قاریان جلسه
  refreshmentsNote?: string; // پذیرایی و برنامه بعد از تلاوت
  
  participants: QuranGatheringParticipant[];
  updatedAt: string;
}

export interface QuranSessionReportRecord {
  id: string;
  sessionNumber?: number;
  dateStr: string;
  hostName: string;
  hostMemberId?: string;
  location?: string;
  totalAttended: number;
  oldestParticipant: string;
  oldestMemberId?: string;
  youngestParticipant: string;
  youngestMemberId?: string;
  startPage: number;
  endPage: number;
  summary: string;
  isHistoricalEntry?: boolean;
  createdAt: string;
  updatedAt?: string;
}

export const DEFAULT_QURAN_SESSION: QuranGatheringSession = {
  id: 'current-session',
  sessionNumber: 52,
  title: 'محفل نورانی و هفتگی تلاوت قرآن کریم خاندان صدیقی کاریان',
  hostName: '',
  hostPhone: '',
  location: '',
  dateStr: '',
  timeStr: '',
  startPage: 128,
  endPage: 135,
  nextWeekStartPage: 136,
  currentJuz: 7,
  surahName: 'سوره مبارکه الأنعام',
  totalAttended: 0,
  isFinished: false,
  hostReportNotes: '',
  participants: [],
  updatedAt: new Date().toISOString(),
};

// ==========================================
// Section Passcode & Security Locks
// ==========================================

export type PasscodeSectionKey = 'super' | 'editor' | 'privacy' | 'charity';

export type PasscodeLocksMap = Record<PasscodeSectionKey, boolean>;

export const DEFAULT_PASSCODE_LOCKS: PasscodeLocksMap = {
  super: true,
  editor: true,
  privacy: true,
  charity: true,
};

// ==========================================
// Clan Charity & Qard al-Hasan Fund (صندوق خیریه و قرض‌الحسنه طایفه)
// ==========================================

export type CharityMembershipPlan = 'monthly' | 'annual';
export type CharityMemberStatus = 'active' | 'pending' | 'suspended';
export type CharityTxType =
  | 'membership_dues'
  | 'charity_donation'
  | 'loan_disbursement'
  | 'loan_repayment'
  | 'charity_grant'
  | 'fund_expense';
export type CharityTxStatus = 'pending' | 'approved' | 'rejected';
export type CharityLoanType = 'qard_al_hasan' | 'loan' | 'grant';
export type CharityLoanStatus = 'requested' | 'active' | 'settled' | 'rejected';
export type CharityFundBucket = 'qard' | 'zakat';

export interface CharityInvestigationCommittee {
  firstApprover?: string;
  firstApproved?: boolean;
  secondApprover?: string;
  secondApproved?: boolean;
  verifiedAt?: string;
  notes?: string;
}

export interface CharityPublicReportVisibility {
  showSummaryStats: boolean; // نمایش کلی بخش آمار تجمیعی دریافتی، پرداختی و تراز کل
  showTotalInflowStat: boolean; // کل منابع و واریزی‌ها
  showLoansDisbursedStat: boolean; // تسهیلات و قرض‌الحسنه اعطایی
  showRepaidAndReceivablesStat: boolean; // اقساط وصولی / مانده مطالبات
  showCharityGrantsStat: boolean; // مصارف امور خیریه بلاعوض
  showAvailableBalanceStat: boolean; // موجودی نقد قابل تخصیص (تراز کل صندوق)
  showSegregatedBalances: boolean; // نمایش تفکیک موجودی حساب قرض‌الحسنه و حساب زکات و خیرات
  showAnnualMonthlyReports: boolean; // نمایش گزارش تجمیعی سالانه و ماهانه صندوق
  showFinancialCharts: boolean; // نمودار بصری جریان مالی صندوق
  showCampaigns: boolean; // پویش‌ها و نیازهای فوری خیریه
  showFundRules: boolean; // اساسنامه و شرایط اعطای قرض‌الحسنه
  showMembershipBreakdown: boolean; // آمار اعضای فعال و پرداخت حق عضویت
  showLoansOverview: boolean; // گزارش اجمالی تسهیلات قرض‌الحسنه و وام‌ها
  showCharityExpenses: boolean; // گزارش مصارف و کمک‌های خیریه بلاعوض
  showRecentLedger: boolean; // دفتر کل آخرین تراکنش‌های تاییدشده
  showPaymentChannels: boolean; // لینک درگاه پرداخت بانک و اطلاعات حساب
  showAnonymousAidCategories?: boolean; // نمایش گزارش تجمیعی و بی‌نام کمک‌های مومنانه بر اساس دسته‌بندی
  maskLoanBorrowersInPublic?: boolean; // مخفی‌سازی نام گیرندگان تسهیلات و اقساط وام در گزارش عمومی
  hideIndividualAidRowsInPublic?: boolean; // حذف کامل ردیف‌های کمک بلاعوض فردی از فهرست تراکنش‌های عمومی (فقط آمار تجمیعی)
}

export interface CharityCampaignItem {
  id: string;
  title: string;
  description?: string;
  targetAmount: number;
  collectedAmount: number;
  deadline?: string;
  status: 'active' | 'completed';
}

export interface CharityFundSettings {
  fundName: string;
  subtitle: string;
  description: string;
  currencyUnit: 'تومان' | 'ریال';
  monthlyFeeAmount: number;
  annualFeeAmount: number;
  maxLoanAmount?: number;
  maxLoanInstallments?: number;
  monthlyDueDay?: number;
  loanRulesSummary?: string;
  managerSupportPhone?: string;
  committeeMember1Name?: string;
  committeeMember2Name?: string;
  announcementText?: string;
  campaigns?: CharityCampaignItem[];
  bankPaymentUrl: string;
  secondaryPaymentUrl?: string;
  cardNumber?: string;
  shabaNumber?: string;
  accountHolderName?: string;
  publicReportSections: CharityPublicReportVisibility;
  publicReportSectionsMobile?: CharityPublicReportVisibility;
  updatedAt?: string;
}

export const DEFAULT_CHARITY_FUND_SETTINGS: CharityFundSettings = {
  fundName: 'صندوق خیریه و قرض‌الحسنه خاندان صدیقی',
  subtitle: '',
  description:
    'اعضای محترم خاندان می‌توانند با نام کاربری و رمز عبور اختصاصی در صندوق عضو شوند. حق عضویت به‌صورت سالانه است و امکان پرداخت یکجا یا در حداکثر ۱۲ قسط فراهم است.',
  currencyUnit: 'تومان',
  monthlyFeeAmount: 200000,
  annualFeeAmount: 2400000,
  maxLoanAmount: 50000000,
  maxLoanInstallments: 24,
  monthlyDueDay: 5,
  loanRulesSummary:
    'ثبت درخواست در صندوق در سه قالب «وام»، «قرض‌الحسنه» (بدون سود و کارمزد) و «کمک بلاعوض» امکان‌پذیر است. تسهیلات وام و قرض‌الحسنه با معرفی یک نفر ضامن از اعضای خاندان و بازپرداخت اقساط مساوی ماهانه اعطا می‌شود و کمک بلاعوض پس از بررسی و تایید، بدون نیاز به بازپرداخت پرداخت می‌گردد.',
  managerSupportPhone: '',
  committeeMember1Name: '',
  committeeMember2Name: '',
  announcementText: '',
  campaigns: [],
  bankPaymentUrl: '',
  secondaryPaymentUrl: '',
  cardNumber: '',
  shabaNumber: '',
  accountHolderName: 'هیئت امنای صندوق خیریه خاندان صدیقی کاریان',
  publicReportSections: {
    showSummaryStats: true,
    showTotalInflowStat: true,
    showLoansDisbursedStat: true,
    showRepaidAndReceivablesStat: true,
    showCharityGrantsStat: true,
    showAvailableBalanceStat: true,
    showSegregatedBalances: true,
    showAnnualMonthlyReports: true,
    showFinancialCharts: true,
    showCampaigns: true,
    showFundRules: true,
    showMembershipBreakdown: true,
    showLoansOverview: true,
    showCharityExpenses: true,
    showRecentLedger: true,
    showPaymentChannels: true,
    showAnonymousAidCategories: true,
    maskLoanBorrowersInPublic: true,
    hideIndividualAidRowsInPublic: false,
  },
};

export interface CharityFundMember {
  id: string;
  fullName: string;
  username: string;
  linkedTreeMemberId?: string;
  phone?: string;
  membershipPlan: CharityMembershipPlan;
  commitmentAmount?: number;
  status: CharityMemberStatus;
  notes?: string;
  joinedAt: string;
  updatedAt?: string;
}

export interface CharityMemberCredentialEntry {
  id: string;
  fullName: string;
  username: string;
  phone?: string;
  membershipPlan: CharityMembershipPlan;
  status: CharityMemberStatus;
  recoveredPassword: string | null;
  passwordUpdatedAt?: string;
  joinedAt: string;
}

export interface CharityFundTransaction {
  id: string;
  memberId?: string;
  memberName?: string;
  type: CharityTxType;
  fundBucket?: CharityFundBucket;
  amount: number;
  dateStr: string;
  trackingCode?: string;
  paymentMethod?: 'gateway' | 'card' | 'cash';
  planAtPayment?: CharityMembershipPlan;
  status: CharityTxStatus;
  notes?: string;
  loanId?: string;
  isConfidential?: boolean;
  publicCategoryTitle?: string;
  confidentialCaseCode?: string;
  investigationCommittee?: CharityInvestigationCommittee;
  createdAt: string;
  updatedAt?: string;
}

export interface CharityLoanRecord {
  id: string;
  borrowerMemberId?: string;
  borrowerName: string;
  guarantorName?: string;
  type: CharityLoanType;
  principalAmount: number;
  paidAmount: number;
  installmentCount: number;
  monthlyInstallmentAmount: number;
  startDate: string;
  status: CharityLoanStatus;
  purpose?: string;
  notes?: string;
  isConfidential?: boolean;
  confidentialCaseCode?: string;
  createdAt: string;
  updatedAt?: string;
}

// ==========================================
// Community Ads ("تبلیغات شما") Configuration & Records
// ==========================================

export type CommunityAdMediaType = 'image' | 'audio' | 'video';
export type CommunityAdStatus = 'active' | 'draft' | 'expired';
export type CommunityAdOwnerType = 'member' | 'external';
export type CommunityAdsLayoutStyle = 'grid' | 'carousel';

export interface CommunityAd {
  id: string;
  title: string;
  description: string;
  mediaType: CommunityAdMediaType;
  mediaUrl: string;
  thumbnailUrl?: string;
  ownerType: CommunityAdOwnerType;
  linkedMemberId?: string;
  advertiserName: string;
  contactPhone?: string;
  contactWhatsapp?: string;
  websiteUrl?: string;
  category?: string;
  keywords?: string;
  city?: string;
  status: CommunityAdStatus;
  isFeatured?: boolean;
  sortOrder?: number;
  allowGoogleIndexing: boolean;
  startDate?: string;
  endDate?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface CommunityAdsSettings {
  sectionTitle: string;
  sectionSubtitle: string;
  maxDisplayedAds: number;
  enableGoogleSeo: boolean;
  seoTitle: string;
  seoDescription: string;
  seoKeywords: string;
  allowImageAds: boolean;
  allowAudioAds: boolean;
  allowVideoAds: boolean;
  showAdvertiserContact: boolean;
  showCategoryFilter: boolean;
  showTreeMemberBadge: boolean;
  defaultCtaLabel: string;
  announcementText: string;
  adminContactPhone: string;
  layoutStyle: CommunityAdsLayoutStyle;
  updatedAt?: string;
}

export const DEFAULT_COMMUNITY_ADS_SETTINGS: CommunityAdsSettings = {
  sectionTitle: 'تبلیغات شما',
  sectionSubtitle: 'معرفی کسب‌وکارها، خدمات و آگهی‌های اعضای خاندان و همراهان',
  maxDisplayedAds: 3,
  enableGoogleSeo: true,
  seoTitle: 'تبلیغات شما | معرفی کسب‌وکارها و آگهی‌های خاندان صدیقی کاریان',
  seoDescription: 'مشاهده آگهی‌ها، تصاویر، صوت و ویدیوهای معرفی کسب‌وکار و خدمات اعضای شجره‌نامه صدیقی کاریان و همراهان.',
  seoKeywords: 'تبلیغات, آگهی, کسب و کار, کاریان, صدیقی کاریان, شجره‌نامه صدیقی, مشایخ کاریان',
  allowImageAds: true,
  allowAudioAds: true,
  allowVideoAds: true,
  showAdvertiserContact: true,
  showCategoryFilter: true,
  showTreeMemberBadge: true,
  defaultCtaLabel: 'مشاهده و تماس',
  announcementText: '',
  adminContactPhone: '',
  layoutStyle: 'grid',
};

// ==========================================
// Family Chat & Group Messaging Types (چت خانوادگی و گروه‌ها)
// ==========================================

export type ChatRoomType = 'direct' | 'group';
export type ChatMemberRole = 'member' | 'admin';
export type ChatMemberStatus = 'active' | 'muted' | 'suspended';
export type ChatMessageType =
  | 'text'
  | 'system'
  | 'image'
  | 'video'
  | 'audio'
  | 'file'
  | 'location'
  | 'contact';

export interface ChatMessageAttachment {
  url?: string;
  mimeType?: string;
  fileName?: string;
  fileSize?: number;
  durationSec?: number;
  width?: number;
  height?: number;
  latitude?: number;
  longitude?: number;
  locationLabel?: string;
  contactName?: string;
  contactPhone?: string;
  contactNote?: string;
}

export type ChatCallRelayMode = 'auto' | 'domestic_host' | 'webrtc';

export interface FamilyChatSettings {
  enabled: boolean;
  allowDirectChats: boolean;
  allowGroupCreation: boolean;
  allowReplies: boolean;
  allowMessageDeletion: boolean;
  allowCalls?: boolean;
  callRelayMode?: ChatCallRelayMode;
  customTurnUrl?: string;
  customTurnUsername?: string;
  customTurnCredential?: string;
  readOnlyMode: boolean;
  requireTreeMemberLink: boolean;
  hideProtectedFemalesWhenLocked: boolean;
  maxGroupMembers: number;
  maxMessageLength: number;
  welcomeNotice: string;
  pinnedAnnouncement: string;
  updatedAt?: string;
}

export type ChatCallKind = 'audio' | 'video';
export type ChatCallStatus = 'ringing' | 'active' | 'rejected' | 'ended' | 'missed' | 'busy';

export interface ChatCallSession {
  id: string;
  roomId: string;
  kind: ChatCallKind;
  status: ChatCallStatus;
  callerId: string;
  callerName: string;
  calleeId: string;
  calleeName: string;
  offerSdp?: string;
  answerSdp?: string;
  callerCandidates?: string[];
  calleeCandidates?: string[];
  relayMode?: 'webrtc' | 'php-https';
  callerE2eePub?: string;
  calleeE2eePub?: string;
  createdAt: string;
  updatedAt: string;
  answeredAt?: string;
  endedAt?: string;
  endedBy?: string;
  endReason?: string;
}

export interface ChatGroupCallParticipant {
  profileId: string;
  displayName: string;
  avatarColor?: ChatAvatarColor;
  muted?: boolean;
  cameraOff?: boolean;
  speaking?: boolean;
  joinedAt: string;
  lastHeartbeatAt: string;
}

export interface ChatGroupCallSignal {
  id: string;
  fromId: string;
  toId: string;
  type: 'offer' | 'answer' | 'candidate';
  payload: string;
  ts: number;
}

export interface ChatGroupCallSession {
  id: string;
  roomId: string;
  roomTitle: string;
  kind: ChatCallKind;
  status: 'active' | 'ended';
  hostId: string;
  hostName: string;
  participants: Record<string, ChatGroupCallParticipant>;
  relayMode?: 'webrtc' | 'php-https';
  mediaKey?: string;
  signals?: ChatGroupCallSignal[];
  createdAt: string;
  updatedAt: string;
  endedAt?: string;
}

export interface ChatMemberCredentialEntry {
  id: string;
  username: string;
  displayName: string;
  recoveredPassword: string | null;
  passwordUpdatedAt?: string;
}

export const DEFAULT_FAMILY_CHAT_SETTINGS: FamilyChatSettings = {
  enabled: true,
  allowDirectChats: true,
  allowGroupCreation: true,
  allowReplies: true,
  allowMessageDeletion: true,
  allowCalls: true,
  callRelayMode: 'auto',
  readOnlyMode: false,
  requireTreeMemberLink: false,
  hideProtectedFemalesWhenLocked: true,
  maxGroupMembers: 30,
  maxMessageLength: 1000,
  welcomeNotice: 'به تالار گفتگوی خانوادگی صدیقی کاریان خوش آمدید. لطفاً با احترام و ادب گفتگو کنید.',
  pinnedAnnouncement: '',
};

export type ChatAvatarColor = 'emerald' | 'amber' | 'teal' | 'indigo' | 'rose' | 'slate';

export interface ChatProfile {
  id: string;
  username: string;
  displayName: string;
  linkedMemberId?: string;
  isProtectedFemale?: boolean;
  bio?: string;
  statusNote?: string;
  avatarColor?: ChatAvatarColor;
  role: ChatMemberRole;
  status: ChatMemberStatus;
  e2eePublicKey?: string;
  e2eeFingerprint?: string;
  e2eeUpdatedAt?: string;
  lastSeenAt: string;
  createdAt: string;
  updatedAt?: string;
}

export interface ChatRoom {
  id: string;
  type: ChatRoomType;
  title: string;
  description?: string;
  creatorId: string;
  participantIds: string[];
  participantNames?: Record<string, string>;
  adminIds: string[];
  directKey?: string;
  lastMessageText?: string;
  lastMessageSenderName?: string;
  lastMessageSenderId?: string;
  lastMessageAt?: string;
  pinnedMessageId?: string;
  pinnedMessageText?: string;
  pinnedMessageSenderName?: string;
  e2eeEnvelopes?: Record<string, { senderId: string; senderPubKey: string; iv: string; ct: string }>;
  memberCount: number;
  isArchived?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  senderMemberId?: string;
  text: string;
  type: ChatMessageType;
  attachment?: ChatMessageAttachment;
  replyToId?: string;
  replyToText?: string;
  replyToSenderName?: string;
  reactions?: Record<string, string[]>;
  isEdited?: boolean;
  isPinned?: boolean;
  isDeleted?: boolean;
  isEncrypted?: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface ChatReadState {
  profileId: string;
  roomId: string;
  lastReadAt: string;
}

export interface ChatSession {
  profile: ChatProfile;
  token: string;
}

// =========================================================================
// Multi-Branch / Multi-City Cloning System (Charity, Quran, Cemetery)
// =========================================================================

export type RegionalBranchModule = 'charity' | 'quran' | 'cemetery';

export interface RegionalBranch {
  id: string;
  module: RegionalBranchModule;
  cityName: string;
  /** Full clear display title, e.g. «صندوق خیریه و قرض‌الحسنه کاریان» (never bare city name) */
  title: string;
  titleAr?: string;
  titleEn?: string;
  regionLabel?: string;
  isDefault?: boolean;
  hasPasscode?: boolean;
  clonedFromId?: string;
  /** Optional cemetery map coordinates for non-Karian branches */
  coords?: { lat: number; lng: number };
  createdAt?: string;
  updatedAt?: string;
}

export interface RegionalBranchCemeteryPin {
  id: string;
  fullName: string;
  fatherName?: string;
  deathYear?: string;
  section?: string;
  row?: string;
  plotNumber?: string;
  note?: string;
  updatedAt?: string;
}

export interface RegionalBranchCemeteryMeta {
  fileName: string;
  fileType: string;
  totalSize: number;
  totalChunks: number;
  coords?: { lat: number; lng: number };
  updatedAt?: string;
}

export const DEFAULT_REGIONAL_BRANCHES: Record<RegionalBranchModule, RegionalBranch> = {
  charity: {
    id: 'karian',
    module: 'charity',
    cityName: 'کاریان',
    title: 'صندوق خیریه و قرض‌الحسنه خاندان صدیقی',
    titleAr: 'صندوق الخيرية والقرض الحسن لعائلة الصديقي',
    titleEn: 'Seddiqi Family Charity & Loan Fund',
    regionLabel: 'بخش مرکزی',
    isDefault: true,
    hasPasscode: true,
  },
  quran: {
    id: 'karian',
    module: 'quran',
    cityName: 'کاریان',
    title: 'محفل هفتگی قرآن‌خوانی خاندان',
    titleAr: 'مجلس تلاوة القرآن الأسبوعي للعائلة',
    titleEn: 'Weekly Family Quran Gathering',
    regionLabel: 'بخش مرکزی',
    isDefault: true,
    hasPasscode: false,
  },
  cemetery: {
    id: 'karian',
    module: 'cemetery',
    cityName: 'کاریان',
    title: 'آرامستان و مزار درگذشتگان کاریان',
    titleAr: 'مقبرة وأضرحة المتوفين – كاريان',
    titleEn: 'Karian Cemetery & Graves Map',
    regionLabel: 'بخش مرکزی',
    isDefault: true,
    hasPasscode: false,
    coords: { lat: 28.055825, lng: 53.702447 },
  },
};
