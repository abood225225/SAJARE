/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  Check,
  Clock,
  Crown,
  Flower2,
  Laptop,
  Leaf,
  Moon,
  Palette,
  RotateCcw,
  Sliders,
  Sparkles,
  Star,
  Sun,
  Trees,
  User,
  Zap,
} from 'lucide-react';
import {
  COLOR_THEMES,
  DEFAULT_TREE_CARD_DISPLAY_CONFIG,
  FONT_OPTIONS,
  FamilyMember,
  PersianFont,
  ThemeMode,
  TreeCardDisplayConfig,
} from '../../types';
import { useLanguage } from '../../utils/i18n';
import {
  DEFAULT_HORIZONTAL_NODE_SPACING,
  DEFAULT_VERTICAL_NODE_SPACING,
  findRashidSeddiqiFocalMember,
} from '../../utils/layout';
import { formatLocalizedDigits, getLocalizedText } from '../../utils/nameTransliteration';
import NodeSpacingCustomizer from '../NodeSpacingCustomizer';

interface VisualAndTypographySettingsProps {
  currentFont: PersianFont;
  onSelectFont: (fontId: PersianFont) => void;
  themeMode?: ThemeMode;
  onSelectThemeMode?: (mode: ThemeMode) => void;
  nightStartHour?: number;
  onSetNightStartHour?: (hour: number) => void;
  nightEndHour?: number;
  onSetNightEndHour?: (hour: number) => void;
  cardDisplayConfig: Partial<TreeCardDisplayConfig>;
  onUpdateCardDisplayConfig?: (config: Partial<TreeCardDisplayConfig>) => void;
  theme: string;
  onSelectTheme?: (theme: string) => void;
  bgPattern: string;
  onSelectBgPattern?: (pattern: string) => void;
  connectorStyle: 'straight' | 'bezier' | 'rounded';
  onSelectConnectorStyle?: (style: 'straight' | 'bezier' | 'rounded') => void;
  cardScale: 'compact' | 'standard' | 'spacious';
  onSelectCardScale?: (scale: 'compact' | 'standard' | 'spacious') => void;
  treeOrientation?: 'vertical' | 'horizontal';
  onSelectTreeOrientation?: (orientation: 'vertical' | 'horizontal') => void;
  nodeHorizontalSpacing?: number;
  onSelectNodeHorizontalSpacing?: (val: number) => void;
  nodeVerticalSpacing?: number;
  onSelectNodeVerticalSpacing?: (val: number) => void;
  showGrid: boolean;
  onToggleShowGrid?: (show: boolean) => void;
  genderBorders: boolean;
  onToggleGenderBorders?: (borders: boolean) => void;
  animatedFlow: boolean;
  onToggleAnimatedFlow?: (animated: boolean) => void;
  isLiteMode: boolean;
  onToggleLiteMode?: () => void;
  nodeIcon: string;
  onSelectNodeIcon?: (icon: string) => void;
  focalMemberId?: string;
  onSelectFocalMemberId?: (id: string) => void;
  initialZoomLevel: number;
  onSelectInitialZoomLevel?: (zoom: number) => void;
  members: Record<string, FamilyMember>;
  membersList: FamilyMember[];
  getSafeMemberOptionLabel: (m: FamilyMember) => string;
}

type AppearanceSubTab = 'typography' | 'theme' | 'canvas';

export default function VisualAndTypographySettings({
  currentFont,
  onSelectFont,
  themeMode = 'auto-time',
  onSelectThemeMode,
  nightStartHour = 19,
  onSetNightStartHour,
  nightEndHour = 6,
  onSetNightEndHour,
  cardDisplayConfig,
  onUpdateCardDisplayConfig,
  theme,
  onSelectTheme,
  bgPattern,
  onSelectBgPattern,
  connectorStyle,
  onSelectConnectorStyle,
  cardScale,
  onSelectCardScale,
  treeOrientation = 'vertical',
  onSelectTreeOrientation,
  nodeHorizontalSpacing = DEFAULT_HORIZONTAL_NODE_SPACING,
  onSelectNodeHorizontalSpacing,
  nodeVerticalSpacing = DEFAULT_VERTICAL_NODE_SPACING,
  onSelectNodeVerticalSpacing,
  showGrid,
  onToggleShowGrid,
  genderBorders,
  onToggleGenderBorders,
  animatedFlow,
  onToggleAnimatedFlow,
  isLiteMode,
  onToggleLiteMode,
  nodeIcon,
  onSelectNodeIcon,
  focalMemberId,
  onSelectFocalMemberId,
  initialZoomLevel,
  onSelectInitialZoomLevel,
  members,
  membersList,
  getSafeMemberOptionLabel,
}: VisualAndTypographySettingsProps) {
  const { language, isRtl, tr } = useLanguage();
  const [activeTab, setActiveTab] = useState<AppearanceSubTab>('typography');
  const [draftHSpacing, setDraftHSpacing] = useState<number>(nodeHorizontalSpacing);
  const [draftVSpacing, setDraftVSpacing] = useState<number>(nodeVerticalSpacing);
  const [draftNightStart, setDraftNightStart] = useState<number>(nightStartHour);
  const [draftNightEnd, setDraftNightEnd] = useState<number>(nightEndHour);
  const nightStartTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const nightEndTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    setDraftHSpacing(nodeHorizontalSpacing);
  }, [nodeHorizontalSpacing]);

  React.useEffect(() => {
    setDraftVSpacing(nodeVerticalSpacing);
  }, [nodeVerticalSpacing]);

  React.useEffect(() => {
    setDraftNightStart(nightStartHour);
  }, [nightStartHour]);

  React.useEffect(() => {
    setDraftNightEnd(nightEndHour);
  }, [nightEndHour]);

  React.useEffect(() => {
    return () => {
      if (nightStartTimerRef.current) clearTimeout(nightStartTimerRef.current);
      if (nightEndTimerRef.current) clearTimeout(nightEndTimerRef.current);
    };
  }, []);

  const localeCode = language === 'en' ? 'en-US' : language === 'ar' ? 'ar-SA' : 'fa-IR';
  const toLocalizedDigits = (val: string | number | undefined | null): string =>
    formatLocalizedDigits(val, language);

  const getFontOptionLabel = (fontId: string, fallbackName?: string): string => {
    switch (fontId) {
      case 'vazirmatn':
        return tr('وزیرمتن', 'وزير متن', 'Vazirmatn');
      case 'yekan':
        return tr('یکان', 'يكان', 'Yekan');
      case 'shabnam':
        return tr('شبنم', 'شبنم', 'Shabnam');
      case 'nastaliq':
        return tr('نستعلیق', 'نستعليق', 'Nastaliq');
      default:
        return fallbackName ? getLocalizedText(fallbackName, language) : fontId;
    }
  };

  const getThemeLabel = (themeId: string, fallbackName?: string): string => {
    switch (themeId) {
      case 'olive':
        return tr('زیتونی سنتی', 'زيتوني تراثي', 'Traditional Olive');
      case 'parchment':
        return tr('نسخه خطی و کاغذ کهن', 'مخطوطة ورق قديم', 'Parchment & Illumination');
      case 'blue':
        return tr('سرمه‌ای سلطنتی', 'أزرق ملكي', 'Royal Navy');
      case 'turquoise':
        return tr('فیروزه‌ای نیشابور', 'فيروزي نيسابور', 'Nishapur Turquoise');
      case 'red':
        return tr('سرخ اناری', 'أحمر رماني', 'Pomegranate Crimson');
      case 'brown':
        return tr('قهوه‌ای بلوطی', 'بني بلوطي', 'Chestnut Brown');
      case 'green':
        return tr('سبز سروناز', 'أخضر سروي', 'Cypress Green');
      default:
        return fallbackName ? getLocalizedText(fallbackName, language) : tr('پیش‌فرض', 'افتراضي', 'Default');
    }
  };

  const activeFont = cardDisplayConfig.nameFont || DEFAULT_TREE_CARD_DISPLAY_CONFIG.nameFont || 'vazirmatn';
  const activeFontSize =
    cardDisplayConfig.cardFontSize || cardDisplayConfig.nameFontSize || DEFAULT_TREE_CARD_DISPLAY_CONFIG.nameFontSize || 'medium';
  const activeFontWeight = cardDisplayConfig.nameFontWeight || DEFAULT_TREE_CARD_DISPLAY_CONFIG.nameFontWeight || 'black';
  const activeFirstNameColor =
    cardDisplayConfig.firstNameColor || DEFAULT_TREE_CARD_DISPLAY_CONFIG.firstNameColor || '#000000';
  const activeLastNameColor =
    cardDisplayConfig.lastNameColor || DEFAULT_TREE_CARD_DISPLAY_CONFIG.lastNameColor || '#5C240A';

  const updateCardConfig = (patch: Partial<TreeCardDisplayConfig>) => {
    if (onUpdateCardDisplayConfig) onUpdateCardDisplayConfig(patch);
  };

  const fontFamilies = [
    { id: 'vazirmatn', label: tr('وزیرمتن', 'وزير متن', 'Vazirmatn'), desc: tr('مدرن و خوانا', 'حديث وواضح', 'Modern & crisp'), fontClass: 'font-vazirmatn' },
    { id: 'nastaliq', label: tr('نستعلیق', 'نستعليق', 'Nastaliq'), desc: tr('خوشنویسی اصیل', 'خط نستعليق', 'Calligraphy'), fontClass: 'font-nastaliq' },
    { id: 'sahel', label: tr('ساحل', 'ساحل', 'Sahel'), desc: tr('هندسی و شفاف', 'هندسي واضح', 'Geometric'), fontClass: 'font-sahel' },
    { id: 'shabnam', label: tr('شبنم', 'شبنم', 'Shabnam'), desc: tr('نرم و متوازن', 'ناعم ومتوازن', 'Balanced'), fontClass: 'font-shabnam' },
    { id: 'samim', label: tr('صمیم', 'صميم', 'Samim'), desc: tr('رسمی و استوار', 'رسمي ورزين', 'Formal'), fontClass: 'font-samim' },
    { id: 'yekan', label: tr('یکان', 'يكان', 'Yekan'), desc: tr('یکدست', 'متجانس', 'Minimalist'), fontClass: 'font-yekan' },
  ];

  const firstNameColorPresets = [
    { hex: '#000000', label: tr('مشکی خالص', 'أسود نقي', 'Pure Black') },
    { hex: '#0B132B', label: tr('سرمه‌ای شب', 'كحلي ليلي', 'Midnight Navy') },
    { hex: '#0F172A', label: tr('ذغالی تیره', 'فحمي داكن', 'Dark Charcoal') },
    { hex: '#1E293B', label: tr('دودی سربی', 'رمادي رصاصي', 'Slate Lead') },
    { hex: '#064E3B', label: tr('یشمی تیره', 'زمردي داكن', 'Deep Jade') },
    { hex: '#271306', label: tr('آبنوسی تیره', 'أبنوسي داكن', 'Dark Ebony') },
  ];

  const lastNameColorPresets = [
    { hex: '#5C240A', label: tr('قهوه‌ای سوخته', 'بني محروق', 'Burnt Sienna') },
    { hex: '#7C2D12', label: tr('بلوطی کهن', 'كستنائي عتيق', 'Aged Chestnut') },
    { hex: '#881337', label: tr('زرشکی تاریخی', 'عنابي تراثي', 'Heritage Crimson') },
    { hex: '#78350F', label: tr('کهربایی تیره', 'كهرماني داكن', 'Dark Amber') },
    { hex: '#365314', label: tr('زیتونی تیره', 'زيتوني داكن', 'Deep Olive') },
    { hex: '#4A044E', label: tr('ارغوانی تیره', 'أرجواني داكن', 'Deep Plum') },
  ];

  return (
    <div className="bg-white dark:bg-slate-900 border border-natural-border/80 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 shadow-sm" id="visual-and-typography-settings">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-natural-border/60 dark:border-slate-800 pb-3.5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-400/30 flex items-center justify-center shrink-0">
            <Palette className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-black text-natural-dark dark:text-white">
              {tr('تنظیمات ظاهر، فونت و چیدمان شجره‌نامه', 'إعدادات المظهر والخطوط وتخطيط الشجرة', 'Appearance, Typography & Tree Layout')}
            </h3>
            <p className="text-xs text-natural-sub dark:text-slate-400 mt-0.5">
              {tr(
                'یکپارچه‌سازی قلم سامانه و کارت‌ها، تم روز/شب، رنگ‌بندی، خطوط اتصال و عملکرد موبایل',
                'تخصيص خط المنصة والبطاقات، الوضع النهاري/الليلي، الألوان، الخطوط، والأداء على الجوال',
                'System & card fonts, light/dark schedule, color palettes, connectors, and mobile performance'
              )}
            </p>
          </div>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar p-1.5 bg-natural-footer/40 dark:bg-slate-800/70 rounded-2xl border border-natural-border/70 dark:border-slate-700">
        {[
          { id: 'typography' as AppearanceSubTab, label: tr('قلم و رنگ نام‌ها', 'الخطوط وألوان الأسماء', 'Fonts & Name Colors'), icon: Sparkles },
          { id: 'theme' as AppearanceSubTab, label: tr('پوسته، تم رنگی و بافت', 'المظهر والسمة والخلفية', 'Theme & Canvas Pattern'), icon: Palette },
          { id: 'canvas' as AppearanceSubTab, label: tr('چیدمان، گره‌ها و سرعت موبایل', 'التخطيط والرموز وسرعة الجوال', 'Layout, Icons & Mobile Speed'), icon: Sliders },
        ].map((tab) => {
          const IconComp = tab.icon;
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`shrink-0 min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
                isSelected
                  ? 'bg-white dark:bg-slate-900 text-amber-800 dark:text-amber-300 shadow-xs border border-amber-300/70 dark:border-amber-700'
                  : 'text-natural-sub dark:text-slate-300 hover:text-natural-dark hover:bg-white/60 dark:hover:bg-slate-800'
              }`}
            >
              <IconComp className="w-4 h-4 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Section 1: Fonts & Card Name Colors */}
      {activeTab === 'typography' && (
        <div className="space-y-5">
          {/* System UI Font */}
          <div className="p-3.5 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div>
              <div className="text-xs font-black text-slate-900 dark:text-slate-100">
                {tr('قلم اصلی رابط کاربری سایت:', 'الخط الرئيسي لواجهة المنصة:', 'Global Site UI Font:')}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {tr('برای تیترها، منوها و پنجره‌های سامانه اعمال می‌شود.', 'يُطبق على العناوين والقوائم والنوافذ.', 'Applied across menus, headers, and modals.')}
              </p>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              {FONT_OPTIONS.map((f) => {
                const isSelected = currentFont === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => onSelectFont(f.id)}
                    className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                      isSelected
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs font-black'
                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {getFontOptionLabel(f.id, f.name)}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Single Unified Tree Card Name Font & Color Studio */}
          <div className="space-y-4 pt-1 border-t border-slate-100 dark:border-slate-800" id="admin-tree-name-font-color-card">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h4 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">
                  {tr('قلم، اندازه، ضخامت و رنگ نام‌ها در کارت‌های شجره‌نامه', 'خط وحجم وسماكة وألوان الأسماء في بطاقات الشجرة', 'Tree Card Name Typography & Ink Colors')}
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {tr('پیش‌نمایش زنده ظاهر نام کوچک و نام خانوادگی روی کارت اعضا', 'معاينة حية لمظهر الاسم الأول واللقب على بطاقة العضو', 'Live preview of given name and family surname inside tree cards')}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  updateCardConfig({
                    nameFont: 'vazirmatn',
                    nameFontWeight: 'black',
                    nameFontSize: 'medium',
                    cardFontSize: 'medium',
                    firstNameColor: '#000000',
                    lastNameColor: '#5C240A',
                    firstNameDarkColor: '#FFFFFF',
                    lastNameDarkColor: '#FCD34D',
                  })
                }
                className="min-h-[38px] px-3 py-1.5 bg-amber-50 hover:bg-amber-100 dark:bg-slate-800 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-300 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{tr('پیش‌فرض خوانایی تیره', 'الافتراضي الواضح', 'High-Contrast Default')}</span>
              </button>
            </div>

            {/* Live Card Preview */}
            <div className="p-3.5 bg-amber-50/60 dark:bg-slate-800/80 rounded-xl border border-amber-200 dark:border-slate-700 flex flex-col sm:flex-row items-center justify-between gap-3">
              <span className="text-xs font-black text-slate-800 dark:text-slate-200">
                {tr('پیش‌نمایش زنده روی کارت:', 'معاينة حية للبطاقة:', 'Live Card Preview:')}
              </span>
              <div className="bg-white dark:bg-slate-900 px-4 py-2.5 rounded-xl border-2 border-slate-300 dark:border-slate-700 shadow-xs flex items-center gap-2">
                <span className="text-[10px] px-1.5 py-0.5 rounded-md border font-extrabold text-emerald-950 dark:text-emerald-300 border-emerald-400 bg-emerald-100/60">
                  {tr('کاریان', 'كاريان', 'Karian')}
                </span>
                <div
                  className={`${
                    activeFont === 'nastaliq'
                      ? 'font-nastaliq'
                      : activeFont === 'sahel'
                      ? 'font-sahel'
                      : activeFont === 'shabnam'
                      ? 'font-shabnam'
                      : activeFont === 'samim'
                      ? 'font-samim'
                      : activeFont === 'yekan'
                      ? 'font-yekan'
                      : 'font-vazirmatn'
                  } ${
                    activeFontSize === 'extralarge'
                      ? 'text-[17.5px]'
                      : activeFontSize === 'large'
                      ? 'text-[15.5px]'
                      : activeFontSize === 'small'
                      ? 'text-[12px]'
                      : 'text-[13.5px]'
                  } ${
                    activeFontWeight === 'bold'
                      ? 'font-bold'
                      : activeFontWeight === 'extrabold'
                      ? 'font-extrabold'
                      : 'font-black'
                  } flex items-center gap-1.5`}
                >
                  <span style={{ color: activeFirstNameColor }}>{tr('شیخ عبدالله', 'الشيخ عبد الله', 'Sheikh Abdullah')}</span>
                  <span style={{ color: activeLastNameColor }}>{tr('صدیقی', 'الصديقي', 'Seddiqi')}</span>
                </div>
              </div>
            </div>

            {/* Font Family Selection */}
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
              {fontFamilies.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => updateCardConfig({ nameFont: f.id as TreeCardDisplayConfig['nameFont'] })}
                  className={`min-h-[52px] p-2 rounded-xl border text-center transition-all cursor-pointer ${
                    activeFont === f.id
                      ? 'bg-amber-500 text-slate-950 border-amber-600 font-black shadow-xs'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-amber-50/50'
                  }`}
                >
                  <div className={`text-sm ${f.fontClass} font-black`}>{f.label}</div>
                  <div className="text-[10px] opacity-75 truncate">{f.desc}</div>
                </button>
              ))}
            </div>

            {/* Font Size & Weight */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-black text-slate-900 dark:text-white block">
                  {tr('اندازه متون کارت:', 'حجم خط البطاقات:', 'Card Font Size:')}
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {[
                    { id: 'small', label: tr('ریز', 'صغير', 'Small'), sub: `${toLocalizedDigits(12)}px` },
                    { id: 'medium', label: tr('استاندارد', 'قياسي', 'Medium'), sub: `${toLocalizedDigits('13.5')}px` },
                    { id: 'large', label: tr('درشت', 'كبير', 'Large'), sub: `${toLocalizedDigits('15.5')}px` },
                    { id: 'extralarge', label: tr('خیلی‌درشت', 'كبير جداً', 'X-Large'), sub: `${toLocalizedDigits('17.5')}px` },
                  ].map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() =>
                        updateCardConfig({
                          nameFontSize: s.id as TreeCardDisplayConfig['nameFontSize'],
                          cardFontSize: s.id as TreeCardDisplayConfig['cardFontSize'],
                        })
                      }
                      className={`min-h-[44px] py-1.5 px-1 rounded-xl text-center border transition-all cursor-pointer flex flex-col items-center justify-center ${
                        activeFontSize === s.id
                          ? 'bg-amber-600 text-white border-amber-700 font-black'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      <span className="text-[11px] font-bold">{s.label}</span>
                      <span className="text-[9.5px] opacity-80 tabular-nums">{s.sub}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-black text-slate-900 dark:text-white block">
                  {tr('ضخامت قلم نام‌ها:', 'سماكة الخط:', 'Name Font Weight:')}
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'bold', label: tr('پررنگ (Bold)', 'عريض (Bold)', 'Bold') },
                    { id: 'extrabold', label: tr('خیلی پررنگ', 'عريض جداً', 'Extra Bold') },
                    { id: 'black', label: tr('تیره عمیق (Black)', 'داكن ثقيل', 'Black') },
                  ].map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => updateCardConfig({ nameFontWeight: w.id as TreeCardDisplayConfig['nameFontWeight'] })}
                      className={`min-h-[44px] py-1.5 px-2 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                        activeFontWeight === w.id
                          ? 'bg-amber-600 text-white border-amber-700 font-black'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      {w.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* First & Last Name Colors */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-black text-slate-900 dark:text-white">{tr('رنگ نام کوچک:', 'لون الاسم الأول:', 'First Name Color:')}</span>
                  <span className="font-mono text-[11px] text-slate-500 tabular-nums">{activeFirstNameColor}</span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {firstNameColorPresets.map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      onClick={() => updateCardConfig({ firstNameColor: c.hex })}
                      className={`min-h-[38px] p-1.5 rounded-lg border text-[10.5px] font-bold flex items-center justify-center gap-1 cursor-pointer ${
                        activeFirstNameColor.toLowerCase() === c.hex.toLowerCase()
                          ? 'bg-white dark:bg-slate-900 border-slate-900 dark:border-white ring-2 ring-slate-400 font-black'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: c.hex }} />
                      <span className="truncate">{c.label}</span>
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="color"
                    value={activeFirstNameColor}
                    onChange={(e) => updateCardConfig({ firstNameColor: e.target.value })}
                    className="w-9 h-8 rounded border border-slate-300 cursor-pointer p-0.5"
                  />
                  <input
                    type="text"
                    dir="ltr"
                    value={activeFirstNameColor}
                    onChange={(e) => updateCardConfig({ firstNameColor: e.target.value })}
                    className="flex-1 p-1.5 text-xs font-mono font-bold bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-left"
                    placeholder="#000000"
                  />
                </div>
              </div>

              <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-black text-slate-900 dark:text-white">{tr('رنگ نام خانوادگی:', 'لون اللقب:', 'Surname Color:')}</span>
                  <span className="font-mono text-[11px] text-slate-500 tabular-nums">{activeLastNameColor}</span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {lastNameColorPresets.map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      onClick={() => updateCardConfig({ lastNameColor: c.hex })}
                      className={`min-h-[38px] p-1.5 rounded-lg border text-[10.5px] font-bold flex items-center justify-center gap-1 cursor-pointer ${
                        activeLastNameColor.toLowerCase() === c.hex.toLowerCase()
                          ? 'bg-white dark:bg-slate-900 border-amber-900 dark:border-amber-400 ring-2 ring-amber-400 font-black'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: c.hex }} />
                      <span className="truncate">{c.label}</span>
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="color"
                    value={activeLastNameColor}
                    onChange={(e) => updateCardConfig({ lastNameColor: e.target.value })}
                    className="w-9 h-8 rounded border border-slate-300 cursor-pointer p-0.5"
                  />
                  <input
                    type="text"
                    dir="ltr"
                    value={activeLastNameColor}
                    onChange={(e) => updateCardConfig({ lastNameColor: e.target.value })}
                    className="flex-1 p-1.5 text-xs font-mono font-bold bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-left"
                    placeholder="#5C240A"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Section 2: Theme Mode, Color Palette & Background Pattern */}
      {activeTab === 'theme' && (
        <div className="space-y-5">
          {/* Theme Mode */}
          <div className="space-y-2.5">
            <h4 className="text-xs font-black text-slate-800 dark:text-slate-200 flex items-center gap-2">
              <Sun className="w-4 h-4 text-amber-500" />
              <span>{tr('حالت پوسته (روز / شب / خودکار)', 'وضع المظهر (نهاري / ليلي / تلقائي)', 'Theme Mode (Day / Night / Auto)')}</span>
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {[
                {
                  id: 'auto-time' as ThemeMode,
                  title: tr('خودکار بر اساس ساعت روز', 'تلقائي حسب ساعات اليوم', 'Auto by Time of Day'),
                  desc: tr(
                    `شب از ${toLocalizedDigits(draftNightStart)}:۰۰ تا ${toLocalizedDigits(draftNightEnd)}:۰۰`,
                    `الليل من ${toLocalizedDigits(draftNightStart)}:٠٠ حتى ${toLocalizedDigits(draftNightEnd)}:٠٠`,
                    `Night from ${draftNightStart}:00 to ${draftNightEnd}:00`
                  ),
                  icon: Clock,
                },
                {
                  id: 'auto-system' as ThemeMode,
                  title: tr('هماهنگ با سیستم عامل', 'متزامن مع نظام التشغيل', 'Sync with Device Theme'),
                  desc: tr('تبعیت خودکار از تنظیمات گوشی یا کامپیوتر', 'اتباع الوضع الداكن/الفاتح للجهاز', 'Follow OS dark or light mode preference'),
                  icon: Laptop,
                },
                {
                  id: 'light' as ThemeMode,
                  title: tr('همیشه روشن (روز)', 'دائماً فاتح', 'Always Light (Day)'),
                  desc: tr('پوسته سنتی و روشن با خوانایی بالا', 'مظهر فاتح تقليدي بوضوح عالٍ', 'Crisp light theme'),
                  icon: Sun,
                },
                {
                  id: 'dark' as ThemeMode,
                  title: tr('همیشه تیره (شب)', 'دائماً داكن', 'Always Dark (Night)'),
                  desc: tr('مناسب برای محیط‌های کم‌نور و مطالعه شبانه', 'مناسب للإضاءة المنخفضة', 'Comfortable dark theme for night viewing'),
                  icon: Moon,
                },
              ].map((opt) => {
                const IconComp = opt.icon;
                const isSelected = themeMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onSelectThemeMode && onSelectThemeMode(opt.id)}
                    className={`min-h-[56px] p-3 rounded-xl border ${isRtl ? 'text-right' : 'text-left'} transition-all cursor-pointer flex items-center justify-between gap-2 ${
                      isSelected
                        ? 'ring-2 ring-primary border-primary bg-primary/10 font-black'
                        : 'border-natural-border/70 dark:border-slate-700 bg-natural-footer/20 dark:bg-slate-800 hover:bg-natural-footer/40'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <IconComp className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                      <div>
                        <span className="text-xs font-bold text-natural-dark dark:text-slate-100 block">{opt.title}</span>
                        <span className="text-[11px] text-natural-sub dark:text-slate-400">{opt.desc}</span>
                      </div>
                    </div>
                    {isSelected && <Check className="w-4 h-4 text-primary shrink-0" />}
                  </button>
                );
              })}
            </div>

            {themeMode === 'auto-time' && (
              <div className="p-3 bg-amber-50/60 dark:bg-slate-800 rounded-xl border border-amber-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between text-xs font-bold mb-1">
                    <span>{tr('شروع حالت شب:', 'بداية الوضع الليلي:', 'Night start:')}</span>
                    <span className="font-mono text-primary tabular-nums">{toLocalizedDigits(draftNightStart)}:۰۰</span>
                  </div>
                  <input
                    type="range"
                    min={15}
                    max={23}
                    value={draftNightStart}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setDraftNightStart(val);
                      if (nightStartTimerRef.current) clearTimeout(nightStartTimerRef.current);
                      nightStartTimerRef.current = setTimeout(() => {
                        onSetNightStartHour && onSetNightStartHour(val);
                      }, 350);
                    }}
                    className="w-full accent-primary cursor-pointer"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between text-xs font-bold mb-1">
                    <span>{tr('پایان حالت شب:', 'نهاية الوضع الليلي:', 'Night end:')}</span>
                    <span className="font-mono text-primary tabular-nums">{toLocalizedDigits(draftNightEnd)}:۰۰</span>
                  </div>
                  <input
                    type="range"
                    min={4}
                    max={10}
                    value={draftNightEnd}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setDraftNightEnd(val);
                      if (nightEndTimerRef.current) clearTimeout(nightEndTimerRef.current);
                      nightEndTimerRef.current = setTimeout(() => {
                        onSetNightEndHour && onSetNightEndHour(val);
                      }, 350);
                    }}
                    className="w-full accent-primary cursor-pointer"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Primary Color Theme */}
          <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <h4 className="text-xs font-black text-slate-800 dark:text-slate-200">
              {tr('تم رنگی اصلی سامانه', 'السمة اللونية الرئيسية للتطبيق', 'Primary Color Palette')}
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
              {COLOR_THEMES.map((item) => {
                const isSelected = theme === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectTheme && onSelectTheme(item.id)}
                    className={`min-h-[44px] p-2.5 rounded-xl border ${isRtl ? 'text-right' : 'text-left'} transition-all cursor-pointer flex items-center justify-between gap-2 ${
                      isSelected
                        ? 'ring-2 ring-primary border-primary shadow-xs bg-primary/5'
                        : 'border-natural-border/70 dark:border-slate-700 bg-natural-footer/20 dark:bg-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-4 h-4 rounded-full shrink-0 border border-white shadow-2xs" style={{ backgroundColor: item.primary }} />
                      <span className="text-xs font-bold text-natural-dark dark:text-slate-100 truncate">
                        {getThemeLabel(item.id, item.name)}
                      </span>
                    </div>
                    {isSelected && <Check className="w-3.5 h-3.5 text-primary shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Background Pattern */}
          <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <h4 className="text-xs font-black text-slate-800 dark:text-slate-200">
              {tr('الگو و بافت پس‌زمینه بوم شجره‌نامه', 'نمط وخامة خلفية لوحة الشجرة', 'Tree Canvas Background Pattern')}
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {[
                { id: 'parchment', name: tr('کاغذ کاهی قدیمی', 'ورق قديم تراثي', 'Aged Parchment'), desc: 'Parchment', css: 'bg-pattern-parchment' },
                { id: 'eslimi', name: tr('اسلیمی زرین', 'زخرفة ذهبية', 'Golden Arabesque'), desc: 'Arabesque', css: 'bg-pattern-eslimi' },
                { id: 'tile', name: tr('کاشی‌کاری فیروزه‌ای', 'فسيفساء فيروزية', 'Turquoise Tile'), desc: 'Persian Tile', css: 'bg-pattern-tile' },
                { id: 'khatai', name: tr('گل و بوته ختایی', 'زخرفة نباتية', 'Floral Khatai'), desc: 'Floral Khatai', css: 'bg-pattern-khatai' },
                { id: 'grid', name: tr('شبکه هندسی', 'شبكة هندسية', 'Geometric Grid'), desc: 'Grid', css: 'bg-pattern-grid' },
                { id: 'minimal', name: tr('ساده و گرم', 'بسيط ودافئ', 'Minimal Cream'), desc: 'Minimal', css: 'bg-pattern-minimal' },
              ].map((item) => {
                const isSelected = bgPattern === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectBgPattern && onSelectBgPattern(item.id)}
                    className={`p-3 rounded-xl border ${isRtl ? 'text-right' : 'text-left'} transition-all cursor-pointer flex flex-col justify-between h-20 ${item.css} ${
                      isSelected ? 'ring-2 ring-primary border-primary shadow-sm' : 'border-natural-border/80 hover:border-primary/50'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className="text-xs font-black text-natural-dark">{item.name}</span>
                      {isSelected && (
                        <span className="w-4 h-4 bg-primary text-white rounded-full flex items-center justify-center shrink-0">
                          <Check className="w-3 h-3" />
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] text-natural-sub font-medium opacity-80">{item.desc}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Section 3: Layout, Node Icons, Performance & Focal Zoom */}
      {activeTab === 'canvas' && (
        <div className="space-y-5">
          {/* Connectors, Card Scale & Orientation */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-black text-natural-dark dark:text-slate-100 block">
                {tr('نوع خطوط اتصال:', 'نوع خطوط الربط:', 'Connector Style:')}
              </label>
              <div className="flex rounded-xl border border-natural-border dark:border-slate-700 p-1 bg-natural-footer/30 dark:bg-slate-800 gap-1">
                {[
                  { id: 'bezier' as const, label: tr('منحنی', 'منحنية', 'Curved') },
                  { id: 'rounded' as const, label: tr('گوشه‌گرد', 'زوايا ناعمة', 'Rounded') },
                  { id: 'straight' as const, label: tr('مستقیم', 'مستقيمة', 'Straight') },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onSelectConnectorStyle && onSelectConnectorStyle(opt.id)}
                    className={`flex-1 min-h-[38px] text-[11px] font-bold rounded-lg transition-all cursor-pointer ${
                      connectorStyle === opt.id ? 'bg-primary text-white shadow-2xs' : 'text-natural-sub dark:text-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-black text-natural-dark dark:text-slate-100 block">
                {tr('اندازه کارت اعضا:', 'حجم بطاقات الأعضاء:', 'Card Scale:')}
              </label>
              <div className="flex rounded-xl border border-natural-border dark:border-slate-700 p-1 bg-natural-footer/30 dark:bg-slate-800 gap-1">
                {[
                  { id: 'compact' as const, label: tr('فشرده', 'مضغوط', 'Compact') },
                  { id: 'standard' as const, label: tr('استاندارد', 'قياسي', 'Standard') },
                  { id: 'spacious' as const, label: tr('بزرگ', 'كبير', 'Spacious') },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onSelectCardScale && onSelectCardScale(opt.id)}
                    className={`flex-1 min-h-[38px] text-[11px] font-bold rounded-lg transition-all cursor-pointer ${
                      cardScale === opt.id ? 'bg-primary text-white shadow-2xs' : 'text-natural-sub dark:text-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-black text-natural-dark dark:text-slate-100 block">
                {tr('جهت چیدمان درخت:', 'اتجاه تخطيط الشجرة:', 'Tree Orientation:')}
              </label>
              <div className="flex rounded-xl border border-natural-border dark:border-slate-700 p-1 bg-natural-footer/30 dark:bg-slate-800 gap-1">
                {[
                  { id: 'vertical' as const, label: tr('عمودی (سنتی)', 'عمودي', 'Vertical') },
                  { id: 'horizontal' as const, label: tr('افقی (گسترده)', 'أفقي', 'Horizontal') },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onSelectTreeOrientation && onSelectTreeOrientation(opt.id)}
                    className={`flex-1 min-h-[38px] text-[11px] font-bold rounded-lg transition-all cursor-pointer ${
                      treeOrientation === opt.id ? 'bg-primary text-white shadow-2xs' : 'text-natural-sub dark:text-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Default Horizontal & Vertical Node Spacing with Live Preview */}
          <div className="p-3.5 rounded-xl border border-natural-border/80 dark:border-slate-700 bg-natural-footer/15 dark:bg-slate-800/50 space-y-3">
            <div>
              <h4 className="text-xs font-black text-natural-dark dark:text-slate-100">
                {tr('فاصله پیش‌فرض افقی و عمودی گره‌ها و نمایش زنده', 'التباعد الافتراضي للعقد مع المعاينة الحية', 'Default Node Spacing & Live Preview')}
              </h4>
              <p className="text-[11px] text-natural-sub dark:text-slate-400">
                {tr(
                  'تنظیم دقیق فاصله بین شاخه‌ها و نسل‌ها همراه با پیش‌نمایش آنی ساختار',
                  'ضبط دقيق للمسافة بين الفروع والأجيال مع معاينة فورية للتخطيط',
                  'Fine-tune default branch and generation spacing with an instant structural preview'
                )}
              </p>
            </div>

            <NodeSpacingCustomizer
              horizontalSpacing={draftHSpacing}
              verticalSpacing={draftVSpacing}
              onChangeHorizontal={(val) => setDraftHSpacing(val)}
              onChangeVertical={(val) => setDraftVSpacing(val)}
              onCommitHorizontal={(val) => onSelectNodeHorizontalSpacing?.(val)}
              onCommitVertical={(val) => onSelectNodeVerticalSpacing?.(val)}
              showReset={
                draftHSpacing !== DEFAULT_HORIZONTAL_NODE_SPACING ||
                draftVSpacing !== DEFAULT_VERTICAL_NODE_SPACING
              }
              onReset={() => {
                setDraftHSpacing(DEFAULT_HORIZONTAL_NODE_SPACING);
                setDraftVSpacing(DEFAULT_VERTICAL_NODE_SPACING);
                onSelectNodeHorizontalSpacing?.(DEFAULT_HORIZONTAL_NODE_SPACING);
                onSelectNodeVerticalSpacing?.(DEFAULT_VERTICAL_NODE_SPACING);
              }}
              treeOrientation={treeOrientation}
              connectorStyle={connectorStyle}
              idPrefix="admin-node-spacing"
            />
          </div>

          {/* Visual Effects & Lite Mode */}
          <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <h4 className="text-xs font-black text-slate-800 dark:text-slate-200">
              {tr('جلوه‌های بصری و بهینه‌سازی موبایل', 'التأثيرات البصرية وتحسين أداء الجوال', 'Visual Effects & Mobile Performance')}
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => onToggleShowGrid && onToggleShowGrid(!showGrid)}
                className={`min-h-[44px] p-3 rounded-xl border ${isRtl ? 'text-right' : 'text-left'} transition-all cursor-pointer flex items-center justify-between ${
                  showGrid ? 'bg-primary/10 border-primary text-primary font-black' : 'bg-natural-footer/20 border-natural-border text-natural-sub'
                }`}
              >
                <span className="text-xs">{tr('خطوط شبکه زمینه', 'خطوط شبكة الخلفية', 'Background Grid')}</span>
                <span className={`w-4 h-4 rounded-full border ${showGrid ? 'bg-primary border-primary' : 'bg-white border-natural-sub'}`} />
              </button>

              <button
                type="button"
                onClick={() => onToggleGenderBorders && onToggleGenderBorders(!genderBorders)}
                className={`min-h-[44px] p-3 rounded-xl border ${isRtl ? 'text-right' : 'text-left'} transition-all cursor-pointer flex items-center justify-between ${
                  genderBorders ? 'bg-primary/10 border-primary text-primary font-black' : 'bg-natural-footer/20 border-natural-border text-natural-sub'
                }`}
              >
                <span className="text-xs">{tr('حاشیه تفکیک جنسیت', 'إطار تمييز الجنس', 'Gender Borders')}</span>
                <span className={`w-4 h-4 rounded-full border ${genderBorders ? 'bg-primary border-primary' : 'bg-white border-natural-sub'}`} />
              </button>

              <button
                type="button"
                onClick={() => onToggleAnimatedFlow && onToggleAnimatedFlow(!animatedFlow)}
                className={`min-h-[44px] p-3 rounded-xl border ${isRtl ? 'text-right' : 'text-left'} transition-all cursor-pointer flex items-center justify-between ${
                  animatedFlow ? 'bg-primary/10 border-primary text-primary font-black' : 'bg-natural-footer/20 border-natural-border text-natural-sub'
                }`}
              >
                <span className="text-xs">{tr('جریان پویانمای خطوط', 'حركة الخطوط التفاعلية', 'Animated Lines')}</span>
                <span className={`w-4 h-4 rounded-full border ${animatedFlow ? 'bg-primary border-primary' : 'bg-white border-natural-sub'}`} />
              </button>
            </div>

            {/* Lite Mode */}
            <div className="p-3.5 bg-amber-50/70 dark:bg-amber-950/20 border border-amber-300/80 dark:border-amber-800 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${isLiteMode ? 'bg-amber-500 text-white' : 'bg-amber-100 text-amber-800'}`}>
                  <Zap className="w-4 h-4 fill-current" />
                </div>
                <div>
                  <div className="text-xs font-black text-natural-dark dark:text-slate-100">
                    {tr('حالت فوق‌سریع موبایل (کاهش انیمیشن و پیش‌بارگذاری سنگین)', 'الوضع السريع للجوال (تقليل الحركات الثقيلة)', 'Ultra-Fast Mobile Lite Mode')}
                  </div>
                  <p className="text-[11px] text-natural-sub dark:text-slate-400 mt-0.5">
                    {tr('روان‌سازی اسکرول و جابجایی روی موبایل با توقف گرادینت‌های چندلایه سنگین', 'سلاسة كاملة للتمرير على الهاتف وتخفيف استهلاك الذاكرة', 'Smoother mobile panning and reduced background asset preloading')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onToggleLiteMode && onToggleLiteMode()}
                id="btn-toggle-lite-mode-management"
                className={`w-12 h-6.5 flex items-center rounded-full p-1 cursor-pointer transition-colors shrink-0 self-end sm:self-auto ${
                  isLiteMode ? 'bg-amber-500 justify-end' : 'bg-slate-300 dark:bg-slate-700 justify-start'
                }`}
              >
                <span className="w-4.5 h-4.5 rounded-full bg-white shadow-xs" />
              </button>
            </div>
          </div>

          {/* Node Icons */}
          <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <h4 className="text-xs font-black text-slate-800 dark:text-slate-200">
              {tr('نماد گره‌های درخت (وقتی عکس موجود نباشد)', 'رموز عقد الشجرة (عند عدم وجود صورة)', 'Fallback Node Icons')}
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2">
              {[
                { id: 'tree', name: tr('درخت', 'شجرة', 'Tree'), icon: Trees },
                { id: 'flower', name: tr('گل', 'زهرة', 'Flower'), icon: Flower2 },
                { id: 'arabesque', name: tr('اسلیمی', 'زخرفة', 'Arabesque'), icon: Sparkles },
                { id: 'leaf', name: tr('برگ', 'ورقة', 'Leaf'), icon: Leaf },
                { id: 'star', name: tr('ستاره', 'نجمة', 'Star'), icon: Star },
                { id: 'crown', name: tr('تاج', 'تاج', 'Crown'), icon: Crown },
                { id: 'user', name: tr('پرتره', 'صورة', 'Portrait'), icon: User },
              ].map((item) => {
                const IconComp = item.icon;
                const isSelected = (nodeIcon || 'tree') === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectNodeIcon && onSelectNodeIcon(item.id)}
                    className={`min-h-[42px] p-2 rounded-xl border transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                      isSelected ? 'bg-primary/10 border-primary text-primary font-black' : 'bg-natural-footer/20 dark:bg-slate-800 border-natural-border dark:border-slate-700 text-natural-sub'
                    }`}
                  >
                    <IconComp className="w-3.5 h-3.5 shrink-0 text-primary" />
                    <span className="text-xs font-bold">{item.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Focal Member & Initial Zoom */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="space-y-1.5">
              <label className="text-xs font-black text-natural-dark dark:text-slate-100 block">
                {tr('نقطه تمرکز و زوم اولیه هنگام باز شدن سایت:', 'نقطة التركيز الأولية عند فتح الموقع:', 'Initial Focal Member on Load:')}
              </label>
              <select
                value={focalMemberId || findRashidSeddiqiFocalMember(members) || Object.values(members).find((m) => m.isRoot)?.id || ''}
                onChange={(e) => onSelectFocalMemberId && onSelectFocalMemberId(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 border border-natural-border dark:border-slate-700 rounded-xl text-xs bg-white dark:bg-slate-900 text-natural-dark dark:text-slate-100 focus:ring-2 focus:ring-primary focus:outline-none"
              >
                <option value="">{tr('-- انتخاب فرد (یا پیش‌فرض اولین ریشه) --', '-- اختر فرداً (أو الأصل الأول) --', '-- Select Member (or First Root) --')}</option>
                {membersList
                  .slice()
                  .sort((a, b) => getSafeMemberOptionLabel(a).localeCompare(getSafeMemberOptionLabel(b), localeCode))
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {getSafeMemberOptionLabel(m)} {m.isRoot ? tr('⭐ (ریشه فعلی)', '⭐ (الأصل الحالي)', '⭐ (Root)') : ''}
                    </option>
                  ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-black text-natural-dark dark:text-slate-100 block">
                {tr('درصد زوم اولیه دوربین:', 'نسبة التكبير الأولية للوحة:', 'Initial Camera Zoom Level:')}
              </label>
              <div className="grid grid-cols-5 gap-1.5 bg-natural-footer/30 dark:bg-slate-800 p-1 rounded-xl border border-natural-border dark:border-slate-700">
                {[
                  { zoom: 0.6, label: `${toLocalizedDigits(60)}٪` },
                  { zoom: 0.7, label: `${toLocalizedDigits(70)}٪` },
                  { zoom: 0.8, label: `${toLocalizedDigits(80)}٪` },
                  { zoom: 0.9, label: `${toLocalizedDigits(90)}٪` },
                  { zoom: 1.0, label: `${toLocalizedDigits(100)}٪` },
                ].map((z) => {
                  const isSelected = Math.abs((initialZoomLevel || 0.7) - z.zoom) < 0.05;
                  return (
                    <button
                      key={z.zoom}
                      type="button"
                      onClick={() => onSelectInitialZoomLevel && onSelectInitialZoomLevel(z.zoom)}
                      className={`min-h-[38px] text-xs font-bold rounded-lg transition-all cursor-pointer tabular-nums ${
                        isSelected ? 'bg-primary text-white shadow-2xs' : 'text-natural-dark dark:text-slate-200 bg-white dark:bg-slate-900'
                      }`}
                    >
                      {z.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
