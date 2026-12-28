/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  X,
  Eye,
  Type,
  Sparkles,
  Check,
  Sun,
  Moon,
  Laptop,
  Clock,
  Palette,
  Sliders
} from 'lucide-react';
import { ThemeMode } from '../types';
import { useAutoTheme } from '../utils/themeEngine';
import { useLanguage } from '../utils/i18n';
import { formatLocalizedDigits } from '../utils/nameTransliteration';

interface AccessibilityModalProps {
  isOpen: boolean;
  onClose: () => void;
  // Optional external theme props if passed, otherwise hook will manage
  themeMode?: ThemeMode;
  onSelectThemeMode?: (mode: ThemeMode) => void;
  nightStartHour?: number;
  onSetNightStartHour?: (h: number) => void;
  nightEndHour?: number;
  onSetNightEndHour?: (h: number) => void;
  isDarkMode?: boolean;
  statusDescription?: string;
}

export default function AccessibilityModal({
  isOpen,
  onClose,
  themeMode: propThemeMode,
  onSelectThemeMode: propSelectThemeMode,
  nightStartHour: propNightStartHour,
  onSetNightStartHour: propSetNightStartHour,
  nightEndHour: propNightEndHour,
  onSetNightEndHour: propSetNightEndHour,
  isDarkMode: propIsDarkMode,
  statusDescription: propStatusDescription,
}: AccessibilityModalProps) {
  const { language, dir, isRtl, tr } = useLanguage();
  const autoTheme = useAutoTheme(language);
  const fmt = (val: string | number) => formatLocalizedDigits(val, language);

  const themeMode = propThemeMode ?? autoTheme.themeMode;
  const onSelectThemeMode = propSelectThemeMode ?? autoTheme.setThemeMode;
  const nightStartHour = propNightStartHour ?? autoTheme.nightStartHour;
  const onSetNightStartHour = propSetNightStartHour ?? autoTheme.setNightStartHour;
  const nightEndHour = propNightEndHour ?? autoTheme.nightEndHour;
  const onSetNightEndHour = propSetNightEndHour ?? autoTheme.setNightEndHour;
  const isDarkMode = propIsDarkMode ?? autoTheme.isDarkMode;
  const statusDescription = propStatusDescription ?? autoTheme.statusDescription;

  const localizedStatus = (() => {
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
          `خودکار بر اساس ساعت (${startStr} تا ${endStr}) | وضعیت فعلی: ${stateWord}`,
          `تلقائي حسب الوقت (${startStr} إلى ${endStr}) | الحالة: ${stateWord}`,
          `Auto by Schedule (${startStr}–${endStr}) | Active: ${stateWord}`
        );
      default:
        return statusDescription || tr('حالت پیش‌فرض', 'الوضع الافتراضي', 'Default Mode');
    }
  })();

  const [highContrast, setHighContrast] = useState<boolean>(() => {
    return localStorage.getItem('accessibility_high_contrast') === 'true';
  });

  const [fontSize, setFontSize] = useState<'normal' | 'large' | 'xlarge'>(() => {
    return (localStorage.getItem('accessibility_font_size') as any) || 'normal';
  });

  const [reduceMotion, setReduceMotion] = useState<boolean>(() => {
    return localStorage.getItem('accessibility_reduce_motion') === 'true';
  });

  useEffect(() => {
    const root = document.documentElement;
    if (highContrast) {
      root.classList.add('accessibility-high-contrast');
    } else {
      root.classList.remove('accessibility-high-contrast');
    }
    localStorage.setItem('accessibility_high_contrast', String(highContrast));
  }, [highContrast]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('font-size-large', 'font-size-xlarge');
    if (fontSize === 'large') root.classList.add('font-size-large');
    if (fontSize === 'xlarge') root.classList.add('font-size-xlarge');
    localStorage.setItem('accessibility_font_size', fontSize);
  }, [fontSize]);

  useEffect(() => {
    const root = document.documentElement;
    if (reduceMotion) {
      root.classList.add('accessibility-reduce-motion');
    } else {
      root.classList.remove('accessibility-reduce-motion');
    }
    localStorage.setItem('accessibility_reduce_motion', String(reduceMotion));
  }, [reduceMotion]);

  if (!isOpen) return null;

  return (
    <div
      dir={dir}
      className={`fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs ${isRtl ? 'text-right' : 'text-left'} animate-in fade-in duration-200`}
      id="modal-accessibility-overlay"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl max-w-lg w-full border border-natural-border dark:border-slate-800 p-5 sm:p-6 space-y-5 overflow-hidden max-h-[92vh] flex flex-col"
        id="modal-accessibility"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-natural-border dark:border-slate-800 pb-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 rounded-2xl">
              <Eye className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-black text-natural-dark dark:text-white">
                {tr('تنظیمات دسترس‌پذیری، پوسته و خوانایی', 'إعدادات سهولة الوصول والمظهر والقراءة', 'Accessibility, Theme & Readability')}
              </h3>
              <p className="text-[10px] text-natural-sub dark:text-slate-400">
                {tr('سفارشی‌سازی پوسته خودکار روز/شب و خوانایی متون', 'تخصيص المظهر التلقائي ليلاً ونهاراً ووضوح النصوص', 'Customize day/night theme and text legibility')}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-natural-sub hover:text-natural-dark dark:text-slate-400 dark:hover:text-white hover:bg-natural-footer/60 dark:hover:bg-slate-800 rounded-xl cursor-pointer transition-all"
            id="btn-close-accessibility-modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className={`space-y-4 text-xs font-bold text-natural-dark dark:text-slate-200 overflow-y-auto ${isRtl ? 'pr-1' : 'pl-1'} flex-1`}>
          {/* Theme Mode Selector Section */}
          <div className="p-3.5 bg-natural-footer/50 dark:bg-slate-800/80 rounded-2xl border border-natural-border/70 dark:border-slate-700/80 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Palette className="w-4 h-4 text-primary" />
                <span className="font-extrabold text-natural-dark dark:text-white">
                  {tr('حالت پوسته (روز / شب و خودکار)', 'وضع المظهر (نهار / ليل وتلقائي)', 'Theme Mode (Day / Night / Auto)')}
                </span>
              </div>
              <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold border ${
                isDarkMode 
                  ? 'bg-indigo-950 text-indigo-300 border-indigo-700'
                  : 'bg-amber-100 text-amber-900 border-amber-300'
              }`}>
                {isDarkMode ? tr('🌙 تیره', '🌙 داكن', '🌙 Dark') : tr('☀️ روشن', '☀️ فاتح', '☀️ Light')}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {[
                { id: 'auto-time' as ThemeMode, label: tr('ساعت روز (خودکار)', 'حسب الساعة (تلقائي)', 'Scheduled (Auto)'), icon: Clock },
                { id: 'auto-system' as ThemeMode, label: tr('تنظیمات سیستم', 'إعدادات النظام', 'System Default'), icon: Laptop },
                { id: 'light' as ThemeMode, label: tr('همیشه روشن', 'فاتح دائماً', 'Always Light'), icon: Sun },
                { id: 'dark' as ThemeMode, label: tr('همیشه تیره', 'داكن دائماً', 'Always Dark'), icon: Moon },
              ].map((opt) => {
                const IconComp = opt.icon;
                const isSelected = themeMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onSelectThemeMode(opt.id)}
                    className={`p-2.5 rounded-xl border ${isRtl ? 'text-right' : 'text-left'} transition-all cursor-pointer flex items-center justify-between gap-1.5 ${
                      isSelected
                        ? 'bg-primary text-white border-primary shadow-xs font-black'
                        : 'bg-white dark:bg-slate-900 text-natural-dark dark:text-slate-200 border-natural-border dark:border-slate-700 hover:bg-natural-footer dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <IconComp className="w-3.5 h-3.5 shrink-0" />
                      <span className="text-[11px]">{opt.label}</span>
                    </div>
                    {isSelected && <Check className="w-3 h-3 shrink-0" />}
                  </button>
                );
              })}
            </div>

            {themeMode === 'auto-time' && (
              <div className="pt-2 border-t border-natural-border/50 dark:border-slate-700 space-y-2">
                <div className="flex items-center justify-between text-[10px] text-natural-sub dark:text-slate-400">
                  <span className="flex items-center gap-1">
                    <Sliders className="w-3 h-3 text-primary" />
                    <span>
                      {tr(
                        `بازه حالت شب: ${fmt(nightStartHour)}:۰۰ تا ${fmt(nightEndHour)}:۰۰`,
                        `فترة الوضع الليلي: ${fmt(nightStartHour)}:٠٠ إلى ${fmt(nightEndHour)}:٠٠`,
                        `Night Schedule: ${fmt(nightStartHour)}:00 to ${fmt(nightEndHour)}:00`
                      )}
                    </span>
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="bg-white dark:bg-slate-900 p-2 rounded-xl border border-natural-border/60 dark:border-slate-700">
                    <label className="text-[9px] text-natural-sub dark:text-slate-400 block mb-1">
                      {tr('شروع شب:', 'بداية الليل:', 'Night Start:')}
                    </label>
                    <input
                      type="range"
                      min={15}
                      max={23}
                      value={nightStartHour}
                      onChange={(e) => onSetNightStartHour(Number(e.target.value))}
                      className="w-full accent-primary h-1 bg-gray-200 dark:bg-slate-700 rounded-lg cursor-pointer"
                    />
                    <div className={`${isRtl ? 'text-left' : 'text-right'} text-[9px] font-mono text-primary font-bold mt-0.5`}>
                      {fmt(nightStartHour)}:{fmt('00')}
                    </div>
                  </div>
                  <div className="bg-white dark:bg-slate-900 p-2 rounded-xl border border-natural-border/60 dark:border-slate-700">
                    <label className="text-[9px] text-natural-sub dark:text-slate-400 block mb-1">
                      {tr('پایان شب:', 'نهاية الليل:', 'Night End:')}
                    </label>
                    <input
                      type="range"
                      min={4}
                      max={10}
                      value={nightEndHour}
                      onChange={(e) => onSetNightEndHour(Number(e.target.value))}
                      className="w-full accent-primary h-1 bg-gray-200 dark:bg-slate-700 rounded-lg cursor-pointer"
                    />
                    <div className={`${isRtl ? 'text-left' : 'text-right'} text-[9px] font-mono text-primary font-bold mt-0.5`}>
                      {fmt(nightEndHour)}:{fmt('00')}
                    </div>
                  </div>
                </div>
              </div>
            )}

            <p className="text-[10px] text-natural-sub dark:text-slate-400 font-normal">
              {localizedStatus}
            </p>
          </div>

          {/* High Contrast */}
          <div className="p-3.5 bg-natural-footer/40 dark:bg-slate-800/60 rounded-2xl border border-natural-border/60 dark:border-slate-700 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Sun className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <div>
                <p className="font-extrabold text-natural-dark dark:text-white">
                  {tr('حالت کنتراست بالا (کاهش خستگی چشم)', 'وضع التباين العالي (مريح للعين)', 'High Contrast Mode')}
                </p>
                <p className="text-[10px] text-natural-sub dark:text-slate-400 font-normal mt-0.5">
                  {tr('افزایش وضوح خطوط و مرزبندی متون', 'زيادة وضوح الخطوط وحدود النصوص', 'Increase line sharpness & text boundaries')}
                </p>
              </div>
            </div>
            <button
              onClick={() => setHighContrast(!highContrast)}
              className={`w-12 h-6 flex items-center rounded-full p-1 cursor-pointer transition-all shrink-0 ${
                highContrast ? 'bg-primary justify-end' : 'bg-gray-300 dark:bg-slate-700 justify-start'
              }`}
              id="toggle-high-contrast"
            >
              <div className="w-4 h-4 rounded-full bg-white shadow-md" />
            </button>
          </div>

          {/* Font Size Selector */}
          <div className="p-3.5 bg-natural-footer/40 dark:bg-slate-800/60 rounded-2xl border border-natural-border/60 dark:border-slate-700 space-y-2">
            <div className="flex items-center gap-2">
              <Type className="w-4 h-4 text-primary" />
              <p className="font-extrabold text-natural-dark dark:text-white">
                {tr('اندازه فونت نوشته‌ها', 'حجم الخط للنصوص', 'Interface Text Size')}
              </p>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-1">
              {[
                { id: 'normal', label: tr('عادی (۱۰۰٪)', 'عادي (١٠٠٪)', 'Normal (100%)') },
                { id: 'large', label: tr('بزرگ (۱۱۵٪)', 'كبير (١١٥٪)', 'Large (115%)') },
                { id: 'xlarge', label: tr('خیلی بزرگ (۱۲۵٪)', 'كبير جداً (١٢٥٪)', 'X-Large (125%)') },
              ].map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => setFontSize(opt.id as any)}
                  className={`py-2 px-2 rounded-xl text-[11px] font-bold border transition-all cursor-pointer flex items-center justify-center gap-1 ${
                    fontSize === opt.id
                      ? 'bg-primary text-white border-primary shadow-xs font-black'
                      : 'bg-white dark:bg-slate-900 text-natural-dark dark:text-slate-200 border-natural-border dark:border-slate-700 hover:bg-natural-footer dark:hover:bg-slate-800'
                  }`}
                >
                  {fontSize === opt.id && <Check className="w-3 h-3 shrink-0" />}
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Reduce Motion */}
          <div className="p-3.5 bg-natural-footer/40 dark:bg-slate-800/60 rounded-2xl border border-natural-border/60 dark:border-slate-700 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Sparkles className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
              <div>
                <p className="font-extrabold text-natural-dark dark:text-white">
                  {tr('کاهش انیمیشن‌ها و حرکت‌ها', 'تقليل الرسوميات والحركة', 'Reduce Motion & Animations')}
                </p>
                <p className="text-[10px] text-natural-sub dark:text-slate-400 font-normal mt-0.5">
                  {tr('افزایش سرعت جابه‌جایی و روان شدن برنامه', 'تسريع التنقل وجعل التطبيق أكثر سلاسة', 'Speed up navigation and minimize transitions')}
                </p>
              </div>
            </div>
            <button
              onClick={() => setReduceMotion(!reduceMotion)}
              className={`w-12 h-6 flex items-center rounded-full p-1 cursor-pointer transition-all shrink-0 ${
                reduceMotion ? 'bg-primary justify-end' : 'bg-gray-300 dark:bg-slate-700 justify-start'
              }`}
              id="toggle-reduce-motion"
            >
              <div className="w-4 h-4 rounded-full bg-white shadow-md" />
            </button>
          </div>
        </div>

        {/* Done */}
        <div className="pt-2 border-t border-natural-border dark:border-slate-800 shrink-0">
          <button
            onClick={onClose}
            className="w-full py-2.5 bg-primary text-white hover:bg-primary-hover rounded-xl text-xs font-black transition-all cursor-pointer shadow-xs"
            id="btn-accessibility-done"
          >
            {tr('ذخیره و اعمال تنظیمات', 'حفظ وتطبيق الإعدادات', 'Save & Apply Settings')}
          </button>
        </div>
      </div>
    </div>
  );
}
