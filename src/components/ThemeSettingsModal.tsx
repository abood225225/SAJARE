/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  X,
  Sun,
  Moon,
  Laptop,
  Clock,
  Palette,
  Check,
  Sparkles,
  Info,
  Sliders,
  ChevronRight,
  RotateCcw,
  Type,
  Zap
} from 'lucide-react';
import { ThemeMode, COLOR_THEMES, ColorTheme, PersianFont, FONT_OPTIONS, TreeCardDisplayConfig } from '../types';
import { BranchColorConfig, BRANCH_COLOR_PRESETS, DEFAULT_BRANCH_CONFIG } from '../utils/branchHelper';
import { useLanguage } from '../utils/i18n';
import { formatLocalizedDigits } from '../utils/nameTransliteration';

interface ThemeSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  themeMode: ThemeMode;
  onSelectThemeMode: (mode: ThemeMode) => void;
  nightStartHour: number;
  onSetNightStartHour: (hour: number) => void;
  nightEndHour: number;
  onSetNightEndHour: (hour: number) => void;
  currentColorTheme?: string;
  onSelectColorTheme?: (themeId: string) => void;
  isDarkMode: boolean;
  statusDescription: string;
  branchColorConfig?: BranchColorConfig;
  onUpdateBranchColorConfig?: (config: Partial<BranchColorConfig>) => void;
  currentFont?: PersianFont;
  onSelectFont?: (font: PersianFont) => void;
  isLiteMode?: boolean;
  onToggleLiteMode?: () => void;
  cardDisplayConfig?: Partial<TreeCardDisplayConfig>;
  onUpdateCardDisplayConfig?: (config: Partial<TreeCardDisplayConfig>) => void;
  connectorStyle?: 'straight' | 'bezier' | 'rounded';
  onSelectConnectorStyle?: (style: 'straight' | 'bezier' | 'rounded') => void;
}

export default function ThemeSettingsModal({
  isOpen,
  onClose,
  themeMode,
  onSelectThemeMode,
  nightStartHour,
  onSetNightStartHour,
  nightEndHour,
  onSetNightEndHour,
  currentColorTheme = 'olive',
  onSelectColorTheme,
  isDarkMode,
  statusDescription,
  branchColorConfig = DEFAULT_BRANCH_CONFIG,
  onUpdateBranchColorConfig,
  currentFont = 'vazirmatn',
  onSelectFont,
  isLiteMode: propLiteMode,
  onToggleLiteMode,
  cardDisplayConfig = {},
  onUpdateCardDisplayConfig,
  connectorStyle = 'bezier',
  onSelectConnectorStyle,
}: ThemeSettingsModalProps) {
  const { language, dir, isRtl, tr } = useLanguage();
  const fmt = (val: string | number) => formatLocalizedDigits(val, language);
  const currentCardFontSize = cardDisplayConfig?.cardFontSize || cardDisplayConfig?.nameFontSize || 'medium';
  const [currentTime, setCurrentTime] = useState<string>('');
  const [liteMode, setLiteMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const saved = localStorage.getItem('family-tree-lite-mode');
    if (saved !== null) return saved === 'true';
    return window.innerWidth < 768;
  });

  const activeLite = propLiteMode !== undefined ? propLiteMode : liteMode;

  const toggleLite = () => {
    if (onToggleLiteMode) {
      onToggleLiteMode();
      return;
    }
    const next = !liteMode;
    setLiteMode(next);
    try {
      localStorage.setItem('family-tree-lite-mode', String(next));
    } catch {}
  };

  useEffect(() => {
    const updateTime = () => {
      const d = new Date();
      setCurrentTime(
        `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
      );
    };
    updateTime();
    const interval = setInterval(updateTime, 10000);
    return () => clearInterval(interval);
  }, []);

  if (!isOpen) return null;

  const fontLabels: Record<string, { name: string; short: string; badge: string; sample: string }> = {
    vazirmatn: {
      name: tr('وزیرمتن (Vazirmatn)', 'وزيرمتن (Vazirmatn)', 'Vazirmatn'),
      short: tr('وزیرمتن', 'وزيرمتن', 'Vazirmatn'),
      badge: tr('پیش‌فرض و استاندارد', 'الافتراضي والقياسي', 'Default & Standard'),
      sample: tr('شجره‌نامه خاندان بزرگ صدیقی کاریان و مشایخ', 'شجرة نسب عائلة صديقي كاريان والمشايخ', 'Seddiqi Family of Karyan & Mashayekh Tree'),
    },
    yekan: {
      name: tr('یکان (Yekan)', 'يكان (Yekan)', 'Yekan'),
      short: tr('یکان', 'يكان', 'Yekan'),
      badge: tr('هندسی و نام‌آشنا', 'هندسي ومألوف', 'Geometric & Classic'),
      sample: tr('تبارنامه و پیوند خانوادگی نسل‌های کهن', 'سجل الأنساب وصلة الأجيال العريقة', 'Ancestry & kinship across ancient generations'),
    },
    shabnam: {
      name: tr('شبنم (Shabnam)', 'شبنم (Shabnam)', 'Shabnam'),
      short: tr('شبنم', 'شبنم', 'Shabnam'),
      badge: tr('نرم و صمیمی', 'ناعم وودود', 'Soft & Warm'),
      sample: tr('ثبت و ماندگاری یاد و نام نیاکان و بزرگان', 'تخليد ذكر وأسماء الأجداد والكبار', 'Preserving the memory of ancestors & elders'),
    },
    nastaliq: {
      name: tr('نستعلیق کهن (IranNastaliq)', 'النستعليق التراثي (IranNastaliq)', 'IranNastaliq (Calligraphic)'),
      short: tr('نستعلیق', 'النستعليق', 'Nastaliq'),
      badge: tr('خط سنتی و کهن', 'خط تراثي أصيل', 'Classical Calligraphy'),
      sample: tr('بسم‌الله‌الرحمن‌الرحیم • شجره‌نامه مبارک خاندان صدیقی', 'بسم الله الرحمن الرحيم • شجرة عائلة صديقي المباركة', 'In the Name of God • Blessed Seddiqi Lineage'),
    },
  };

  const colorThemeLabels: Record<string, string> = {
    olive: tr('زیتونی سنتی', 'زيتوني تراثي', 'Traditional Olive'),
    parchment: tr('نسخه خطی و کاغذ کهن (تذهیب)', 'مخطوطة ورقية عتيقة', 'Illuminated Parchment'),
    blue: tr('سرمه‌ای سلطنتی', 'أزرق ملكي', 'Royal Navy'),
    turquoise: tr('فیروزه‌ای نیشابور', 'فيروزي نيسابور', 'Nishapur Turquoise'),
    red: tr('سرخ اناری (یلدا)', 'أحمر رماني', 'Pomegranate Crimson'),
    brown: tr('قهوه‌ای بلوطی', 'بني بلوطي', 'Oak Brown'),
    green: tr('سبز سروناز', 'أخضر سرو', 'Cypress Green'),
  };

  const branchPresetLabels: Record<string, string> = {
    'navy-crimson': tr('سرمه‌ای سلطنتی و سرخ اناری', 'أزرق ملكي وأحمر رماني', 'Royal Navy & Crimson'),
    'blue-rose': tr('آبی لاجوردی و رز یاقوتی', 'أزرق لازوردي ووردي ياقوتي', 'Lapis Blue & Ruby Rose'),
    'teal-amber': tr('فیروزه‌ای نیشابور و کهربایی', 'فيروزي نيسابوري وكهرماني', 'Turquoise & Amber'),
    'olive-plum': tr('زیتونی کهن و بنفش شاهانه', 'زيتوني عتيق وأرجواني ملكي', 'Heritage Olive & Royal Plum'),
    'slate-coral': tr('نوک‌مدادی و مرجانی گرم', 'رمادي داكن ومرجاني دافئ', 'Slate & Warm Coral'),
    'emerald-burgundy': tr('سبز زمردی و زرشکی تیره', 'أخضر زمردي وعنابي داكن', 'Emerald & Deep Burgundy'),
  };

  const localizedStatusDescription = (() => {
    const startStr = `${fmt(String(nightStartHour).padStart(2, '0'))}:${fmt('00')}`;
    const endStr = `${fmt(String(nightEndHour).padStart(2, '0'))}:${fmt('00')}`;
    const stateWord = isDarkMode ? tr('شب (تیره)', 'ليل (داكن)', 'Night (Dark)') : tr('روز (روشن)', 'نهار (فاتح)', 'Day (Light)');
    switch (themeMode) {
      case 'light':
        return tr('پوسته روشن دستی (همیشه روز)', 'المظهر الفاتح اليدوي (نهار دائم)', 'Manual Light Mode (Always Day)');
      case 'dark':
        return tr('پوسته تیره دستی (همیشه شب)', 'المظهر الداكن اليدوي (ليل دائم)', 'Manual Dark Mode (Always Night)');
      case 'auto-system':
        return tr(
          `خودکار بر اساس سیستم عامل (${isDarkMode ? 'تیره' : 'روشن'})`,
          `تلقائي حسب النظام (${isDarkMode ? 'داكن' : 'فاتح'})`,
          `Auto by System (${isDarkMode ? 'Dark Mode' : 'Light Mode'})`
        );
      case 'auto-time':
        return tr(
          `خودکار بر اساس ساعت (${startStr} تا ${endStr}) | اکنون: ${fmt(currentTime)} - ${stateWord}`,
          `تلقائي حسب الوقت (${startStr} إلى ${endStr}) | الآن: ${fmt(currentTime)} - ${stateWord}`,
          `Auto by Schedule (${startStr}–${endStr}) | Now: ${fmt(currentTime)} - ${stateWord}`
        );
      default:
        return statusDescription || tr('حالت پیش‌فرض', 'الوضع الافتراضي', 'Default Mode');
    }
  })();

  const modeOptions: {
    id: ThemeMode;
    title: string;
    description: string;
    icon: React.ComponentType<{ className?: string }>;
    colorClass: string;
  }[] = [
    {
      id: 'auto-time',
      title: tr('خودکار بر اساس ساعت روز (توصیه‌شده)', 'تلقائي حسب ساعة اليوم (مُوصى به)', 'Auto by Time of Day (Recommended)'),
      description: tr(
        `تغییر خودکار به تم تیره در ساعات شب (${fmt(nightStartHour)}:۰۰ الی ${fmt(nightEndHour)}:۰۰) و تم روشن در طول روز`,
        `التحول تلقائياً إلى الوضع الداكن ليلاً (${fmt(nightStartHour)}:٠٠ إلى ${fmt(nightEndHour)}:٠٠) والفاتح نهاراً`,
        `Automatically switch to dark mode at night (${fmt(nightStartHour)}:00 to ${fmt(nightEndHour)}:00) and light mode during the day`
      ),
      icon: Clock,
      colorClass: 'text-amber-600 bg-amber-100 dark:bg-amber-950/60 dark:text-amber-400',
    },
    {
      id: 'auto-system',
      title: tr('خودکار بر اساس تنظیمات سیستم کاربر', 'تلقائي حسب إعدادات نظام الجهاز', 'Auto by System Preference'),
      description: tr(
        'هماهنگی بلادرنگ با حالت روز/شب ویندوز، مک‌او‌اس، اندروید یا iOS',
        'مزامنة فورية مع الوضع الفاتح/الداكن في ويندوز وماك وأندرويد وiOS',
        'Real-time sync with Windows, macOS, Android, or iOS appearance settings'
      ),
      icon: Laptop,
      colorClass: 'text-sky-600 bg-sky-100 dark:bg-sky-950/60 dark:text-sky-400',
    },
    {
      id: 'light',
      title: tr('همیشه روشن (حالت روز)', 'فاتح دائماً (الوضع النهاري)', 'Always Light (Day Mode)'),
      description: tr(
        'پوسته سنتی و روشن با وضوح بالا برای محیط‌های پرنور',
        'مظهر تقليدي فاتح بوضوح عالٍ للبيئات المضاءة',
        'Classic high-clarity light theme ideal for bright environments'
      ),
      icon: Sun,
      colorClass: 'text-amber-500 bg-amber-50 dark:bg-amber-900/40 dark:text-amber-300',
    },
    {
      id: 'dark',
      title: tr('همیشه تیره (حالت شب)', 'داكن دائماً (الوضع الليلي)', 'Always Dark (Night Mode)'),
      description: tr(
        'پوسته تیره چشم‌نواز با کنتراست ملایم جهت جلوگیری از خستگی چشم در شب',
        'مظهر داكن مريح للعين بتباين لطيف لتجنب إجهاد العين ليلاً',
        'Comfortable low-glare dark theme to prevent eye strain at night'
      ),
      icon: Moon,
      colorClass: 'text-indigo-600 bg-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-400',
    },
  ];

  return (
    <div
      dir={dir}
      className={`fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs ${isRtl ? 'text-right' : 'text-left'} animate-in fade-in duration-200`}
      id="modal-theme-settings-overlay"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl max-w-lg w-full border border-natural-border dark:border-slate-800 p-5 sm:p-6 space-y-5 overflow-hidden max-h-[92vh] flex flex-col"
        id="modal-theme-settings"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-natural-border dark:border-slate-800 pb-3.5 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-primary/10 text-primary dark:bg-primary/20 rounded-2xl">
              <Palette className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-black text-natural-dark dark:text-white flex items-center gap-2 flex-wrap">
                <span>{tr('تنظیمات هوشمند پوسته (تم)', 'إعدادات المظهر الذكية', 'Smart Theme Settings')}</span>
                <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold border ${
                  isDarkMode 
                    ? 'bg-indigo-950 text-indigo-300 border-indigo-700'
                    : 'bg-amber-100 text-amber-900 border-amber-300'
                }`}>
                  {isDarkMode
                    ? tr('🌙 اکنون در حالت تیره', '🌙 الوضع الداكن حالياً', '🌙 Dark Mode Active')
                    : tr('☀️ اکنون در حالت روشن', '☀️ الوضع الفاتح حالياً', '☀️ Light Mode Active')}
                </span>
              </h3>
              <p className="text-[11px] text-natural-sub dark:text-slate-400 mt-0.5">
                {tr('تغییر خودکار میان حالت روز و شب بر اساس زمان یا سیستم کاربر', 'تبديل تلقائي بين النهار والليل حسب الوقت أو إعدادات النظام', 'Automatic day/night switching by schedule or system preference')}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-natural-sub hover:text-natural-dark dark:text-slate-400 dark:hover:text-white hover:bg-natural-footer/60 dark:hover:bg-slate-800 rounded-xl cursor-pointer transition-all"
            id="btn-close-theme-modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className={`space-y-4 text-xs font-bold text-natural-dark dark:text-slate-200 overflow-y-auto ${isRtl ? 'pr-1' : 'pl-1'} flex-1`}>
          {/* Active Status Banner */}
          <div className="p-3 bg-natural-footer/60 dark:bg-slate-800/80 rounded-2xl border border-natural-border/80 dark:border-slate-700/80 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-natural-dark dark:text-slate-100">
              <Info className="w-4 h-4 text-primary shrink-0" />
              <div>
                <span className="font-extrabold text-[11px] block text-natural-dark dark:text-slate-100">
                  {tr('وضعیت فعلی:', 'الحالة الحالية:', 'Current Status:')} {localizedStatusDescription}
                </span>
                <span className="text-[10px] text-natural-sub dark:text-slate-400 font-normal">
                  {tr('ساعت سیستم:', 'توقيت النظام:', 'System Time:')} {fmt(currentTime)}
                </span>
              </div>
            </div>
            <div className="shrink-0 flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white dark:bg-slate-900 border border-natural-border/70 dark:border-slate-700 shadow-2xs">
              {isDarkMode ? (
                <Moon className="w-4 h-4 text-indigo-400 animate-pulse" />
              ) : (
                <Sun className="w-4 h-4 text-amber-500 animate-pulse" />
              )}
              <span className="text-[10px] font-black text-natural-dark dark:text-slate-200">
                {isDarkMode ? tr('شب', 'ليل', 'Night') : tr('روز', 'نهار', 'Day')}
              </span>
            </div>
          </div>

          {/* Mode Selection Cards */}
          <div className="space-y-2">
            <label className="text-[11px] font-black text-natural-sub dark:text-slate-400 block mb-1">
              {tr('انتخاب شیوه تغییر حالت پوسته:', 'اختر طريقة تبديل المظهر:', 'Select Theme Switching Mode:')}
            </label>
            <div className="grid grid-cols-1 gap-2">
              {modeOptions.map((opt) => {
                const IconComponent = opt.icon;
                const isSelected = themeMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onSelectThemeMode(opt.id)}
                    className={`p-3 rounded-2xl border ${isRtl ? 'text-right' : 'text-left'} transition-all cursor-pointer flex items-start justify-between gap-3 ${
                      isSelected
                        ? 'bg-primary/10 border-primary ring-2 ring-primary/20 shadow-xs dark:bg-primary/20 dark:border-primary font-black'
                        : 'bg-white dark:bg-slate-800/60 hover:bg-natural-footer/30 dark:hover:bg-slate-800 border-natural-border/70 dark:border-slate-700/80'
                    }`}
                    id={`btn-theme-mode-${opt.id}`}
                  >
                    <div className="flex items-start gap-2.5">
                      <div className={`p-2 rounded-xl shrink-0 ${opt.colorClass}`}>
                        <IconComponent className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-natural-dark dark:text-slate-100">
                            {opt.title}
                          </span>
                          {opt.id === 'auto-time' && (
                            <span className="text-[9px] bg-amber-500/15 text-amber-700 dark:text-amber-300 px-1.5 py-0.5 rounded-md font-bold">
                              {tr('هوشمند', 'ذكي', 'Smart')}
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] text-natural-sub dark:text-slate-400 font-normal mt-0.5 leading-relaxed">
                          {opt.description}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 pt-1">
                      <div
                        className={`w-5 h-5 rounded-full flex items-center justify-center border transition-all ${
                          isSelected
                            ? 'bg-primary text-white border-primary'
                            : 'border-natural-border dark:border-slate-600 bg-white dark:bg-slate-700'
                        }`}
                      >
                        {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Time Configuration Section (Only visible when auto-time is selected) */}
          {themeMode === 'auto-time' && (
            <div className="p-4 bg-amber-50/50 dark:bg-slate-800/90 rounded-2xl border border-amber-200/70 dark:border-slate-700 space-y-3.5 animate-in fade-in slide-in-from-top-2 duration-200">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                  <span className="text-xs font-black text-amber-950 dark:text-amber-200">
                    {tr('تنظیم ساعات بازه شب و تاریکی', 'ضبط ساعات الفترة الليلية', 'Configure Night Hours')}
                  </span>
                </div>
                <span className="text-[10px] text-amber-800 dark:text-amber-300 font-bold bg-amber-100 dark:bg-amber-950 px-2 py-0.5 rounded-full border border-amber-300/60 dark:border-amber-800">
                  {fmt(nightStartHour)}:{fmt('00')} {tr('تا', 'إلى', 'to')} {fmt(nightEndHour)}:{fmt('00')}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Night Start Hour */}
                <div className="space-y-1.5 bg-white dark:bg-slate-900/90 p-2.5 rounded-xl border border-amber-200/50 dark:border-slate-700">
                  <label className="text-[10px] font-bold text-natural-dark dark:text-slate-300 flex items-center justify-between">
                    <span className="flex items-center gap-1">
                      <Moon className="w-3.5 h-3.5 text-indigo-500" />
                      <span>{tr('شروع حالت شب:', 'بداية الوضع الليلي:', 'Night Start:')}</span>
                    </span>
                    <span className="font-mono font-black text-xs text-primary">
                      {fmt(String(nightStartHour).padStart(2, '0'))}:{fmt('00')}
                    </span>
                  </label>
                  <input
                    type="range"
                    min={15}
                    max={23}
                    step={1}
                    value={nightStartHour}
                    onChange={(e) => onSetNightStartHour(Number(e.target.value))}
                    className="w-full accent-primary h-1.5 bg-gray-200 dark:bg-slate-700 rounded-lg cursor-pointer"
                    id="slider-night-start"
                  />
                  <div className="flex justify-between text-[9px] text-natural-sub dark:text-slate-500 font-mono">
                    <span>{fmt('15:00')}</span>
                    <span>{fmt('19:00')}</span>
                    <span>{fmt('23:00')}</span>
                  </div>
                </div>

                {/* Night End Hour */}
                <div className="space-y-1.5 bg-white dark:bg-slate-900/90 p-2.5 rounded-xl border border-amber-200/50 dark:border-slate-700">
                  <label className="text-[10px] font-bold text-natural-dark dark:text-slate-300 flex items-center justify-between">
                    <span className="flex items-center gap-1">
                      <Sun className="w-3.5 h-3.5 text-amber-500" />
                      <span>{tr('پایان حالت شب (طلوع):', 'نهاية الوضع الليلي (الشروق):', 'Night End (Dawn):')}</span>
                    </span>
                    <span className="font-mono font-black text-xs text-primary">
                      {fmt(String(nightEndHour).padStart(2, '0'))}:{fmt('00')}
                    </span>
                  </label>
                  <input
                    type="range"
                    min={4}
                    max={10}
                    step={1}
                    value={nightEndHour}
                    onChange={(e) => onSetNightEndHour(Number(e.target.value))}
                    className="w-full accent-primary h-1.5 bg-gray-200 dark:bg-slate-700 rounded-lg cursor-pointer"
                    id="slider-night-end"
                  />
                  <div className="flex justify-between text-[9px] text-natural-sub dark:text-slate-500 font-mono">
                    <span>{fmt('04:00')}</span>
                    <span>{fmt('06:00')}</span>
                    <span>{fmt('10:00')}</span>
                  </div>
                </div>
              </div>

              {/* Quick Presets */}
              <div className="flex items-center gap-1.5 pt-1 overflow-x-auto">
                <span className="text-[10px] text-natural-sub dark:text-slate-400 shrink-0 font-normal">
                  {tr('پیش‌تنظیم‌ها:', 'الإعدادات المسبقة:', 'Presets:')}
                </span>
                {[
                  { label: tr('استاندارد (۱۹ الی ۶)', 'قياسي (١٩ إلى ٦)', 'Standard (19–6)'), start: 19, end: 6 },
                  { label: tr('زمستانه (۱۷ الی ۷)', 'شتوي (١٧ إلى ٧)', 'Winter (17–7)'), start: 17, end: 7 },
                  { label: tr('تابستانه (۲۰ الی ۵)', 'صيفي (٢٠ إلى ٥)', 'Summer (20–5)'), start: 20, end: 5 },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      onSetNightStartHour(preset.start);
                      onSetNightEndHour(preset.end);
                    }}
                    className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition-all cursor-pointer shrink-0 ${
                      nightStartHour === preset.start && nightEndHour === preset.end
                        ? 'bg-primary text-white border-primary'
                        : 'bg-white dark:bg-slate-900 text-natural-dark dark:text-slate-300 border-natural-border dark:border-slate-700 hover:bg-natural-footer'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Typography / Font Selection Section */}
          {onSelectFont && (
            <div className="pt-2 border-t border-natural-border/70 dark:border-slate-800 space-y-2.5" id="font-family-selector-section">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-black text-natural-dark dark:text-slate-200 flex items-center gap-1.5">
                  <Type className="w-4 h-4 text-primary" />
                  <span>{tr('قلم و خط نوشتاری شجره‌نامه:', 'الخط وأسلوب الكتابة للشجرة:', 'Family Tree Typography & Font:')}</span>
                </label>
                <span className="text-[10px] font-bold text-primary dark:text-primary/90 bg-primary/10 dark:bg-primary/20 px-2 py-0.5 rounded-full">
                  {fontLabels[currentFont]?.short || fontLabels.vazirmatn.short}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {FONT_OPTIONS.map((font) => {
                  const isSelected = currentFont === font.id;
                  const meta = fontLabels[font.id];
                  return (
                    <button
                      key={font.id}
                      type="button"
                      onClick={() => onSelectFont(font.id)}
                      className={`p-2.5 rounded-2xl border ${isRtl ? 'text-right' : 'text-left'} transition-all cursor-pointer flex flex-col justify-between gap-2 text-natural-dark dark:text-slate-100 ${
                        isSelected
                          ? 'ring-2 ring-primary border-primary bg-primary/10 dark:bg-primary/20 shadow-xs font-black'
                          : 'bg-white dark:bg-slate-800 border-natural-border/70 dark:border-slate-700 hover:bg-natural-footer/30'
                      }`}
                      id={`btn-font-${font.id}`}
                    >
                      <div className="flex items-center justify-between w-full">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold">{meta?.name || font.name}</span>
                          <span className="text-[9px] px-1.5 py-0.2 rounded-md bg-natural-footer dark:bg-slate-700 text-natural-sub dark:text-slate-300">
                            {meta?.badge || font.badge}
                          </span>
                        </div>
                        <div
                          className={`w-4 h-4 rounded-full flex items-center justify-center border transition-all shrink-0 ${
                            isSelected
                              ? 'bg-primary text-white border-primary'
                              : 'border-natural-border dark:border-slate-600'
                          }`}
                        >
                          {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                        </div>
                      </div>

                      <p
                        className={`text-[11px] p-2 rounded-xl bg-natural-footer/40 dark:bg-slate-900/60 border border-natural-border/50 dark:border-slate-700/60 text-natural-dark dark:text-slate-200 line-clamp-1 ${font.cssClass}`}
                      >
                        {meta?.sample || font.sampleText}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Card Font Size Selector */}
          <div className="pt-2.5 border-t border-natural-border/70 dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-black text-natural-dark dark:text-slate-200 flex items-center gap-1.5">
                <Type className="w-3.5 h-3.5 text-primary" />
                <span>{tr('اندازه فونت و متون کارت‌های شجره‌نامه:', 'حجم خط ونصوص بطاقات الشجرة:', 'Tree Card Font Size:')}</span>
              </label>
              <span className="text-[10px] text-primary font-bold">
                {currentCardFontSize === 'small' ? tr('ریز (فشرده)', 'صغير (مضغوط)', 'Small (Compact)') :
                 currentCardFontSize === 'large' ? tr('درشت (خوانا)', 'كبير (واضح)', 'Large (Readable)') :
                 currentCardFontSize === 'extralarge' ? tr('خیلی درشت (سالمندان)', 'كبير جداً (لكبار السن)', 'Extra Large (Seniors)') : tr('استاندارد', 'قياسي', 'Standard')}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1.5" id="theme-modal-card-font-size">
              {[
                { id: 'small', label: tr('ریز', 'صغير', 'Small'), sub: tr('فشرده', 'مضغوط', 'Compact') },
                { id: 'medium', label: tr('استاندارد', 'قياسي', 'Standard'), sub: tr('معمولی', 'عادي', 'Normal') },
                { id: 'large', label: tr('درشت', 'كبير', 'Large'), sub: tr('خوانا', 'واضح', 'Clear') },
                { id: 'extralarge', label: tr('خیلی‌درشت', 'كبير جداً', 'X-Large'), sub: tr('سالمندان', 'كبار السن', 'Senior') },
              ].map((sz) => {
                const isSelected = currentCardFontSize === sz.id;
                return (
                  <button
                    key={sz.id}
                    type="button"
                    onClick={() => {
                      if (onUpdateCardDisplayConfig) {
                        onUpdateCardDisplayConfig({
                          cardFontSize: sz.id as any,
                          nameFontSize: sz.id as any,
                        });
                      }
                    }}
                    className={`p-2 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-0.5 ${
                      isSelected
                        ? 'bg-primary text-white border-primary shadow-xs font-black'
                        : 'bg-white dark:bg-slate-800 border-natural-border/70 dark:border-slate-700 hover:bg-natural-footer/40 text-natural-dark dark:text-slate-200 font-bold'
                    }`}
                  >
                    <span className="text-xs">{sz.label}</span>
                    <span className={`text-[9px] ${isSelected ? 'text-white/80' : 'text-natural-sub dark:text-slate-400'}`}>
                      {sz.sub}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Color Palette Selector */}
          {onSelectColorTheme && (
            <div className="pt-2 border-t border-natural-border/70 dark:border-slate-800 space-y-2">
              <label className="text-[11px] font-black text-natural-dark dark:text-slate-200 flex items-center justify-between">
                <span>{tr('رنگ قالب و شاخص‌های شجره‌نامه:', 'لون القالب ومؤشرات الشجرة:', 'Theme Color & Accent Palette:')}</span>
                <span className="text-[10px] text-natural-sub dark:text-slate-400 font-normal">
                  {colorThemeLabels[currentColorTheme] || COLOR_THEMES.find((t) => t.id === currentColorTheme)?.name || tr('پیش‌فرض', 'افتراضي', 'Default')}
                </span>
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {COLOR_THEMES.map((themeItem) => {
                  const isSelected = currentColorTheme === themeItem.id;
                  return (
                    <button
                      key={themeItem.id}
                      type="button"
                      onClick={() => onSelectColorTheme(themeItem.id)}
                      className={`p-2 rounded-xl border ${isRtl ? 'text-right' : 'text-left'} transition-all cursor-pointer flex items-center justify-between gap-1.5 ${
                        isSelected
                          ? 'ring-2 ring-primary border-primary bg-primary/10 dark:bg-primary/20 font-black'
                          : 'bg-white dark:bg-slate-800 border-natural-border/70 dark:border-slate-700 hover:bg-natural-footer/30'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 overflow-hidden">
                        <span
                          className="w-3.5 h-3.5 rounded-full shrink-0 border border-white/60 shadow-2xs"
                          style={{ backgroundColor: themeItem.primary }}
                        />
                        <span className="text-[10px] font-bold text-natural-dark dark:text-slate-200 truncate">
                          {colorThemeLabels[themeItem.id] || themeItem.name}
                        </span>
                      </div>
                      {isSelected && <Check className="w-3 h-3 text-primary shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Tree Connector Line Style Selector */}
          {onSelectConnectorStyle && (
            <div className="pt-2.5 border-t border-natural-border/70 dark:border-slate-800 space-y-2.5" id="connector-style-selector-section">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[11px] font-black text-natural-dark dark:text-slate-200 flex items-center gap-1.5">
                  <Sliders className="w-3.5 h-3.5 text-primary" />
                  <span>{tr('نوع و شکل خطوط اتصال شجره‌نامه:', 'نمط وشكل خطوط ربط الشجرة:', 'Tree Connector Line Style:')}</span>
                </label>
                <span className="text-[10px] font-bold text-primary bg-primary/10 dark:bg-primary/20 px-2 py-0.5 rounded-full shrink-0">
                  {connectorStyle === 'bezier'
                    ? tr('منحنی نرم', 'منحنية ناعمة', 'Smooth Curved')
                    : connectorStyle === 'rounded'
                    ? tr('پله‌ای گوشه‌گرد', 'متدرج بزوايا دائرية', 'Rounded Stepped')
                    : tr('خطوط مستقیم', 'خطوط مستقيمة', 'Straight Lines')}
                </span>
              </div>
              <p className="text-[10px] text-natural-sub dark:text-slate-400 font-normal leading-relaxed">
                {tr(
                  'حالت «منحنی نرم» برای شاخه‌های با فاصله زیاد بهترین خوانایی و پیوستگی را دارد و همه خطوط را به‌صورت یکدست رسم می‌کند.',
                  'يوفر وضع «المنحنيات الناعمة» أفضل وضوح واتساق للفروع المتباعدة ويرسم جميع الخطوط بشكل موحد.',
                  'Smooth Curved offers the cleanest visual flow across wide branches and renders every line uniformly.'
                )}
              </p>
              <div className="grid grid-cols-3 gap-2" id="theme-modal-connector-style">
                {[
                  {
                    id: 'bezier' as const,
                    title: tr('منحنی نرم', 'منحنية ناعمة', 'Smooth Curved'),
                    sub: tr('پیشنهادی • یکدست', 'مُوصى به • موحد', 'Recommended'),
                    previewPath: 'M 24 4 C 24 19, 6 15, 6 30 M 24 4 C 24 19, 42 15, 42 30',
                  },
                  {
                    id: 'rounded' as const,
                    title: tr('پله‌ای گوشه‌گرد', 'زوايا ناعمة', 'Rounded Step'),
                    sub: tr('خمیدگی ملایم', 'انحناء لطيف', 'Soft Corners'),
                    previewPath: 'M 24 4 L 24 12 Q 24 16, 20 16 L 10 16 Q 6 16, 6 20 L 6 30 M 24 4 L 24 12 Q 24 16, 28 16 L 38 16 Q 42 16, 42 20 L 42 30',
                  },
                  {
                    id: 'straight' as const,
                    title: tr('خطوط مستقیم', 'خطوط مستقيمة', 'Straight'),
                    sub: tr('هندسی ۹۰ درجه', 'هندسي ٩٠ درجة', 'Orthogonal'),
                    previewPath: 'M 24 4 L 24 16 L 6 16 L 6 30 M 24 4 L 24 16 L 42 16 L 42 30',
                  },
                ].map((opt) => {
                  const isSelected = connectorStyle === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSelectConnectorStyle(opt.id)}
                      id={`btn-theme-connector-${opt.id}`}
                      className={`p-2.5 rounded-2xl border text-center transition-all cursor-pointer flex flex-col items-center gap-1.5 ${
                        isSelected
                          ? 'ring-2 ring-primary border-primary bg-primary/10 dark:bg-primary/20 text-natural-dark dark:text-white shadow-xs font-black'
                          : 'bg-white dark:bg-slate-800 border-natural-border/70 dark:border-slate-700 hover:bg-natural-footer/30 text-natural-dark dark:text-slate-200 font-bold'
                      }`}
                    >
                      <svg width="48" height="34" viewBox="0 0 48 34" className="shrink-0" aria-hidden="true">
                        <rect x="19" y="1" width="10" height="4" rx="1.5" className="fill-primary/25 stroke-primary" strokeWidth="1" />
                        <path
                          d={opt.previewPath}
                          fill="none"
                          className={isSelected ? 'stroke-primary' : 'stroke-natural-sub dark:stroke-slate-400'}
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                        <rect x="2" y="29" width="8" height="4" rx="1.5" className="fill-primary/25 stroke-primary" strokeWidth="1" />
                        <rect x="38" y="29" width="8" height="4" rx="1.5" className="fill-primary/25 stroke-primary" strokeWidth="1" />
                      </svg>
                      <span className="text-[11px] leading-tight">{opt.title}</span>
                      <span className={`text-[9px] leading-tight ${isSelected ? 'text-primary font-extrabold' : 'text-natural-sub dark:text-slate-400 font-normal'}`}>
                        {opt.sub}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Distinct Branch Color Settings (Paternal vs Maternal Family) */}
          <div className="pt-3 border-t border-natural-border/70 dark:border-slate-800 space-y-3" id="branch-color-picker-section">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-0.5">
                <label className="text-[12px] font-black text-natural-dark dark:text-slate-100 flex items-center gap-1.5">
                  <Palette className="w-4 h-4 text-primary" />
                  <span>{tr('رنگ‌های متمایز «خانواده پدری» و «خانواده مادری» در نمودار درختی:', 'ألوان مميزة لـ «الفرع الأبوي» و«الفرع الأمومي» في الشجرة:', 'Distinct Colors for Paternal & Maternal Branches:')}</span>
                </label>
                <p className="text-[10px] text-natural-sub dark:text-slate-400 leading-relaxed">
                  {tr('امکان تفکیک بصری و رنگ‌آمیزی اختصاصی کارت‌ها و گره‌های شجره‌نامه بر اساس انتساب به خاندان پدری یا مادری', 'إمكانية التمييز البصري وتلوين البطاقات وعقد الشجرة حسب الانتساب للفرع الأبوي أو الأمومي', 'Visually distinguish family tree cards and nodes by paternal or maternal lineage')}
                </p>
              </div>

              {/* Enable/Disable Toggle */}
              {onUpdateBranchColorConfig && (
                <button
                  type="button"
                  onClick={() => onUpdateBranchColorConfig({ enabled: !branchColorConfig.enabled })}
                  className={`px-3 py-1.5 rounded-xl text-[10px] font-black border transition-all cursor-pointer flex items-center gap-1.5 shrink-0 select-none shadow-2xs ${
                    branchColorConfig.enabled
                      ? 'bg-emerald-600 text-white border-emerald-700 hover:bg-emerald-700'
                      : 'bg-natural-footer text-natural-sub border-natural-border/80 dark:bg-slate-800 dark:border-slate-700 hover:text-natural-dark'
                  }`}
                  id="btn-toggle-branch-color"
                >
                  <span className={`w-2 h-2 rounded-full ${branchColorConfig.enabled ? 'bg-white animate-pulse' : 'bg-slate-400'}`} />
                  <span>{branchColorConfig.enabled ? tr('فعال در نمودار', 'مفعل في المخطط', 'Active on Tree') : tr('غیرفعال', 'معطل', 'Disabled')}</span>
                </button>
              )}
            </div>

            {branchColorConfig.enabled && onUpdateBranchColorConfig && (
              <div className="space-y-3.5 bg-natural-footer/35 dark:bg-slate-800/40 p-3.5 rounded-2xl border border-natural-border/70 dark:border-slate-700 animate-in fade-in slide-in-from-top-2 duration-200">
                {/* 2 Pickers Side-by-Side */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Paternal Branch Color */}
                  <div className="bg-white dark:bg-slate-800 p-3 rounded-xl border border-natural-border/80 dark:border-slate-700 space-y-2.5 shadow-2xs">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-black text-natural-dark dark:text-slate-100 flex items-center gap-1.5">
                        <span className="w-3 h-3 rounded-full border border-white dark:border-slate-700 shadow-xs" style={{ backgroundColor: branchColorConfig.paternalColor }} />
                        <span>{tr('رنگ خاندان پدری', 'لون الفرع الأبوي', 'Paternal Branch Color')}</span>
                      </span>
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-bold border border-blue-200 dark:border-blue-900">
                        {tr('اجداد پدری', 'أجداد الأب', 'Paternal Line')}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <label className="relative cursor-pointer shrink-0">
                        <input
                          type="color"
                          value={branchColorConfig.paternalColor}
                          onChange={(e) => onUpdateBranchColorConfig({ paternalColor: e.target.value })}
                          className="sr-only"
                          id="color-picker-paternal"
                        />
                        <span
                          className="w-9 h-9 rounded-xl block border-2 border-white dark:border-slate-700 shadow-sm transition-transform hover:scale-105 active:scale-95 cursor-pointer ring-1 ring-black/10"
                          style={{ backgroundColor: branchColorConfig.paternalColor }}
                          title={tr('کلیک برای انتخاب رنگ از پالت کامل', 'انقر لاختيار لون من اللوحة الكاملة', 'Click to pick a custom color')}
                        />
                      </label>

                      {/* Hex input */}
                      <input
                        type="text"
                        value={branchColorConfig.paternalColor}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val.startsWith('#') || val.length <= 7) {
                            onUpdateBranchColorConfig({ paternalColor: val });
                          }
                        }}
                        dir="ltr"
                        className="w-20 px-2 py-1.5 text-[11px] font-mono font-bold uppercase rounded-lg border border-natural-border dark:border-slate-600 bg-natural-footer/40 dark:bg-slate-900 text-center text-natural-dark dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-primary"
                        placeholder="#1E3E62"
                        title={tr('کد هگزادسیمال رنگ خانواده پدری', 'الرمز السداسي عشري للون الفرع الأبوي', 'Paternal branch hex color')}
                      />

                      {/* Quick Swatches for Paternal */}
                      <div className={`flex items-center gap-1.5 flex-wrap ${isRtl ? 'mr-auto' : 'ml-auto'}`}>
                        {['#1E3E62', '#2563EB', '#0E7C7B', '#4D7C0F', '#334155', '#1B4D3E'].map((c) => (
                          <button
                            key={`pat_${c}`}
                            type="button"
                            onClick={() => onUpdateBranchColorConfig({ paternalColor: c })}
                            className={`w-5 h-5 rounded-full border transition-all cursor-pointer ${
                              branchColorConfig.paternalColor.toLowerCase() === c.toLowerCase()
                                ? 'ring-2 ring-offset-1 ring-primary scale-110'
                                : 'border-white/80 opacity-80 hover:opacity-100 hover:scale-105'
                            }`}
                            style={{ backgroundColor: c }}
                            title={tr(`انتخاب رنگ ${c}`, `اختيار اللون ${c}`, `Select ${c}`)}
                          />
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Maternal Branch Color */}
                  <div className="bg-white dark:bg-slate-800 p-3 rounded-xl border border-natural-border/80 dark:border-slate-700 space-y-2.5 shadow-2xs">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-black text-natural-dark dark:text-slate-100 flex items-center gap-1.5">
                        <span className="w-3 h-3 rounded-full border border-white dark:border-slate-700 shadow-xs" style={{ backgroundColor: branchColorConfig.maternalColor }} />
                        <span>{tr('رنگ خاندان مادری', 'لون الفرع الأمومي', 'Maternal Branch Color')}</span>
                      </span>
                      <span className="text-[9px] px-1.5 py-0.5 rounded bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 font-bold border border-rose-200 dark:border-rose-900">
                        {tr('اجداد مادری', 'أجداد الأم', 'Maternal Line')}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <label className="relative cursor-pointer shrink-0">
                        <input
                          type="color"
                          value={branchColorConfig.maternalColor}
                          onChange={(e) => onUpdateBranchColorConfig({ maternalColor: e.target.value })}
                          className="sr-only"
                          id="color-picker-maternal"
                        />
                        <span
                          className="w-9 h-9 rounded-xl block border-2 border-white dark:border-slate-700 shadow-sm transition-transform hover:scale-105 active:scale-95 cursor-pointer ring-1 ring-black/10"
                          style={{ backgroundColor: branchColorConfig.maternalColor }}
                          title={tr('کلیک برای انتخاب رنگ از پالت کامل', 'انقر لاختيار لون من اللوحة الكاملة', 'Click to pick a custom color')}
                        />
                      </label>

                      {/* Hex input */}
                      <input
                        type="text"
                        value={branchColorConfig.maternalColor}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val.startsWith('#') || val.length <= 7) {
                            onUpdateBranchColorConfig({ maternalColor: val });
                          }
                        }}
                        dir="ltr"
                        className="w-20 px-2 py-1.5 text-[11px] font-mono font-bold uppercase rounded-lg border border-natural-border dark:border-slate-600 bg-natural-footer/40 dark:bg-slate-900 text-center text-natural-dark dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-rose-500"
                        placeholder="#9B2226"
                        title={tr('کد هگزادسیمال رنگ خانواده مادری', 'الرمز السداسي عشري للون الفرع الأمومي', 'Maternal branch hex color')}
                      />

                      {/* Quick Swatches for Maternal */}
                      <div className={`flex items-center gap-1.5 flex-wrap ${isRtl ? 'mr-auto' : 'ml-auto'}`}>
                        {['#9B2226', '#E11D48', '#D97706', '#7E22CE', '#EA580C', '#881337'].map((c) => (
                          <button
                            key={`mat_${c}`}
                            type="button"
                            onClick={() => onUpdateBranchColorConfig({ maternalColor: c })}
                            className={`w-5 h-5 rounded-full border transition-all cursor-pointer ${
                              branchColorConfig.maternalColor.toLowerCase() === c.toLowerCase()
                                ? 'ring-2 ring-offset-1 ring-rose-500 scale-110'
                                : 'border-white/80 opacity-80 hover:opacity-100 hover:scale-105'
                            }`}
                            style={{ backgroundColor: c }}
                            title={tr(`انتخاب رنگ ${c}`, `اختيار اللون ${c}`, `Select ${c}`)}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Preset Combinations */}
                <div className="space-y-1.5 pt-1">
                  <span className="text-[10px] font-bold text-natural-sub dark:text-slate-400 block">
                    {tr('پالت‌های جفت‌رنگ هماهنگ و پیشنهادی:', 'لوحات الألوان المتناسقة المقترحة:', 'Recommended Paired Color Presets:')}
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {BRANCH_COLOR_PRESETS.map((preset) => {
                      const isMatch =
                        branchColorConfig.paternalColor.toLowerCase() === preset.paternal.toLowerCase() &&
                        branchColorConfig.maternalColor.toLowerCase() === preset.maternal.toLowerCase();
                      const presetTitle = branchPresetLabels[preset.id] || preset.name.split(' (')[0];
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() =>
                            onUpdateBranchColorConfig({
                              paternalColor: preset.paternal,
                              maternalColor: preset.maternal,
                            })
                          }
                          className={`p-2 rounded-xl border ${isRtl ? 'text-right' : 'text-left'} transition-all cursor-pointer flex items-center justify-between text-[10px] ${
                            isMatch
                              ? 'bg-white dark:bg-slate-900 border-primary ring-2 ring-primary/40 font-black text-natural-dark dark:text-slate-100 shadow-2xs'
                              : 'bg-white/80 dark:bg-slate-800/80 border-natural-border/70 dark:border-slate-700 text-natural-dark dark:text-slate-300 hover:bg-white'
                          }`}
                        >
                          <span className="truncate">{presetTitle}</span>
                          <div className="flex items-center -space-x-1.5 shrink-0 ml-1">
                            <span
                              className="w-3.5 h-3.5 rounded-full border border-white dark:border-slate-800 shadow-2xs z-10"
                              style={{ backgroundColor: preset.paternal }}
                              title={tr('پدری', 'أبوي', 'Paternal')}
                            />
                            <span
                              className="w-3.5 h-3.5 rounded-full border border-white dark:border-slate-800 shadow-2xs"
                              style={{ backgroundColor: preset.maternal }}
                              title={tr('مادری', 'أمومي', 'Maternal')}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Live Preview Mini Cards & Reset */}
                <div className="pt-2 border-t border-natural-border/50 dark:border-slate-700/60 flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold text-natural-sub dark:text-slate-400">
                      {tr('نمونه پیش‌نمایش در بوم شجره‌نامه:', 'معاينة مباشرة في مخطط الشجرة:', 'Live Tree Canvas Preview:')}
                    </span>
                    <button
                      type="button"
                      onClick={() => onUpdateBranchColorConfig(DEFAULT_BRANCH_CONFIG)}
                      className="text-[10px] font-bold text-natural-sub hover:text-primary transition-colors flex items-center gap-1 cursor-pointer"
                      title={tr('بازگشت به رنگ‌های پیش‌فرض', 'العودة إلى الألوان الافتراضية', 'Reset to default colors')}
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>{tr('بازنشانی پیش‌فرض', 'إعادة الضبط للافتراضي', 'Reset Defaults')}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    {/* Mock Paternal Node */}
                    <div
                      className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border-2 shadow-xs text-center relative overflow-hidden transition-all"
                      style={{
                        borderColor: branchColorConfig.paternalColor,
                        boxShadow: `0 0 0 1.5px ${branchColorConfig.paternalColor}30, 0 4px 12px -2px ${branchColorConfig.paternalColor}20`
                      }}
                    >
                      <div
                        className="absolute top-0 right-0 left-0 h-1.5"
                        style={{ backgroundColor: branchColorConfig.paternalColor }}
                      />
                      <span
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[8.5px] font-black text-white mb-1 shadow-2xs"
                        style={{ backgroundColor: branchColorConfig.paternalColor }}
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                        <span>{tr('شاخه پدری', 'الفرع الأبوي', 'Paternal Branch')}</span>
                      </span>
                      <p className="text-[11px] font-black text-natural-dark dark:text-slate-100">{tr('عبدالرحمن صدیقی', 'عبد الرحمن صديقي', 'Abdulrahman Seddiqi')}</p>
                      <span className="text-[9px] text-natural-sub dark:text-slate-400">{tr('نسب پدری', 'النسب الأبوي', 'Paternal Lineage')}</span>
                    </div>

                    {/* Mock Maternal Node */}
                    <div
                      className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border-2 shadow-xs text-center relative overflow-hidden transition-all"
                      style={{
                        borderColor: branchColorConfig.maternalColor,
                        boxShadow: `0 0 0 1.5px ${branchColorConfig.maternalColor}30, 0 4px 12px -2px ${branchColorConfig.maternalColor}20`
                      }}
                    >
                      <div
                        className="absolute top-0 right-0 left-0 h-1.5"
                        style={{ backgroundColor: branchColorConfig.maternalColor }}
                      />
                      <span
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[8.5px] font-black text-white mb-1 shadow-2xs"
                        style={{ backgroundColor: branchColorConfig.maternalColor }}
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                        <span>{tr('شاخه مادری', 'الفرع الأمومي', 'Maternal Branch')}</span>
                      </span>
                      <p className="text-[11px] font-black text-natural-dark dark:text-slate-100">{tr('فاطمه حسینی', 'فاطمة حسيني', 'Fatemeh Hosseini')}</p>
                      <span className="text-[9px] text-natural-sub dark:text-slate-400">{tr('نسب مادری', 'النسب الأمومي', 'Maternal Lineage')}</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Performance / Lite Mode Settings Card */}
            <div className="bg-natural-footer/40 dark:bg-slate-800/80 p-4 rounded-2xl border-2 border-amber-500/30 dark:border-amber-500/20 space-y-3 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all shrink-0 ${
                    activeLite
                      ? 'bg-amber-500 text-white shadow-md shadow-amber-500/30 ring-2 ring-amber-300 dark:ring-amber-600'
                      : 'bg-amber-500/15 border border-amber-500/30 text-amber-600 dark:text-amber-400'
                  }`}>
                    <Zap className="w-5 h-5 fill-current" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="text-xs sm:text-sm font-black text-natural-dark dark:text-slate-100">
                        {tr('حالت سبک و بهینه‌سازی عملکرد', 'الوضع الخفيف وتحسين الأداء', 'Lite Performance Mode')}
                      </h4>
                      <span className={`text-[9px] px-2 py-0.5 rounded-full font-black border transition-all ${
                        activeLite
                          ? 'bg-amber-100 text-amber-950 border-amber-400 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-600'
                          : 'bg-slate-150 text-slate-600 border-slate-300 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'
                      }`}>
                        {activeLite ? tr('⚡ فعال (حالت فوق‌سریع)', '⚡ مفعّل (فائق السرعة)', '⚡ Active (Ultra-Fast)') : tr('خاموش (گرافیک کامل)', 'متوقف (رسومات كاملة)', 'Off (Full Graphics)')}
                      </span>
                    </div>
                    <p className="text-[10.5px] text-natural-sub dark:text-slate-400 font-medium mt-0.5">
                      {tr('روان‌سازی کامل حرکات، رفع هرگونه لگ در موبایل، کاهش چشمگیر مصرف باتری و اینترنت', 'سلاسة تامة في الحركة وإزالة التقطيع على الجوال وتقليل استهلاك البطارية والإنترنت', 'Smooth motion, zero mobile lag, and lower battery & data usage')}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={toggleLite}
                  className={`w-13 h-7 flex items-center rounded-full p-1 cursor-pointer transition-colors duration-200 shrink-0 ${
                    activeLite ? 'bg-amber-500 justify-end shadow-inner' : 'bg-gray-300 dark:bg-slate-700 justify-start'
                  }`}
                  id="btn-toggle-lite-mode-modal"
                  title={activeLite
                    ? tr('خاموش کردن حالت سبک (بازگشت به افکت‌های گرافیکی)', 'إيقاف الوضع الخفيف (العودة للمؤثرات البصرية)', 'Disable Lite Mode (restore visual effects)')
                    : tr('فعال‌سازی حالت فوق‌سریع و سبک', 'تفعيل الوضع الخفيف فائق السرعة', 'Enable Ultra-Fast Lite Mode')}
                >
                  <span className="w-5 h-5 rounded-full bg-white shadow-md transform transition-transform" />
                </button>
              </div>

              {/* Detailed Breakdown of what this option disables */}
              <div className={`grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 ${isRtl ? 'text-right' : 'text-left'}`}>
                <div className={`p-2.5 rounded-xl border transition-all ${
                  activeLite 
                    ? 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/60 text-amber-950 dark:text-amber-200' 
                    : 'bg-white/60 dark:bg-slate-900/50 border-natural-border/60 dark:border-slate-800 text-natural-sub dark:text-slate-400'
                }`}>
                  <div className="flex items-center gap-1.5 font-bold text-[11px] mb-1">
                    <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                    <span>{tr('توقف انیمیشن‌های سنگین', 'إيقاف الرسوميات الثقيلة', 'Pause Heavy Animations')}</span>
                  </div>
                  <p className="text-[10px] leading-relaxed opacity-90">
                    {tr('قطع پالس‌ها، خطوط متحرک، جهش‌ها و ترنزیشن‌های مداوم برای صفر شدن لکنت در اسکرول', 'إيقاف النبضات والخطوط المتحركة والانتقالات المستمرة لتمرير سلس تماماً', 'Disables continuous pulses, animated lines, and transitions for silky scrolling')}
                  </p>
                </div>

                <div className={`p-2.5 rounded-xl border transition-all ${
                  activeLite 
                    ? 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/60 text-amber-950 dark:text-amber-200' 
                    : 'bg-white/60 dark:bg-slate-900/50 border-natural-border/60 dark:border-slate-800 text-natural-sub dark:text-slate-400'
                }`}>
                  <div className="flex items-center gap-1.5 font-bold text-[11px] mb-1">
                    <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                    <span>{tr('حذف گرادینت‌های پیچیده', 'إزالة التدرجات المعقدة', 'Simplify Gradients')}</span>
                  </div>
                  <p className="text-[10px] leading-relaxed opacity-90">
                    {tr('جایگزینی پس‌زمینه‌های چندلایه سنگین و کارت‌ها با رنگ‌های سبک، یکدست و سریع', 'استبدال الخلفيات متعددة الطبقات بألوان خفيفة وموحدة وسريعة العرض', 'Replaces multi-layer backdrops with clean, fast-rendering solid surfaces')}
                  </p>
                </div>

                <div className={`p-2.5 rounded-xl border transition-all ${
                  activeLite 
                    ? 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/60 text-amber-950 dark:text-amber-200' 
                    : 'bg-white/60 dark:bg-slate-900/50 border-natural-border/60 dark:border-slate-800 text-natural-sub dark:text-slate-400'
                }`}>
                  <div className="flex items-center gap-1.5 font-bold text-[11px] mb-1">
                    <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                    <span>{tr('توقف پیش‌بارگذاری‌های حجیم', 'إيقاف التحميل المسبق الكثيف', 'Defer Heavy Preloading')}</span>
                  </div>
                  <p className="text-[10px] leading-relaxed opacity-90">
                    {tr('جلوگیری از پردازش همزمان صدها آواتار و فایل در پس‌زمینه موبایل تا زمان مشاهده واقعی', 'منع معالجة مئات الصور والملفات في الخلفية حتى وقت عرضها الفعلي', 'Avoids decoding hundreds of avatars and assets in the background until viewed')}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Done Button */}
        <div className="pt-2 border-t border-natural-border dark:border-slate-800 shrink-0">
          <button
            onClick={onClose}
            className="w-full py-2.5 bg-primary hover:bg-primary-hover text-white rounded-xl text-xs font-black transition-all cursor-pointer shadow-xs active:scale-[0.99] flex items-center justify-center gap-1.5"
            id="btn-theme-settings-save"
          >
            <Check className="w-4 h-4" />
            <span>{tr('تایید و ذخیره تنظیمات پوسته', 'تأكيد وحفظ إعدادات المظهر', 'Confirm & Save Theme Settings')}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
