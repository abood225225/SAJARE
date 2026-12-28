/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import { ThemeMode, AutoThemeConfig, PersianFont, FONT_OPTIONS, AppLanguage } from '../types';
import { formatLocalizedDigits } from './nameTransliteration';

export const THEME_MODE_STORAGE_KEY = 'shajareh_theme_mode';
export const NIGHT_START_KEY = 'shajareh_night_start_hour';
export const NIGHT_END_KEY = 'shajareh_night_end_hour';
export const FONT_STORAGE_KEY = 'shajareh_font_family';

export const DEFAULT_NIGHT_START = 19; // 19:00 (7 PM)
export const DEFAULT_NIGHT_END = 6;    // 06:00 (6 AM)

/**
 * Check if the user's operating system prefers dark mode
 */
export function isSystemDark(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

/**
 * Check if current time falls into the night window
 */
export function isNightTime(startHour: number = DEFAULT_NIGHT_START, endHour: number = DEFAULT_NIGHT_END, date: Date = new Date()): boolean {
  const currentHour = date.getHours();
  const currentMinutes = date.getMinutes();
  const currentTime = currentHour + currentMinutes / 60;

  if (startHour > endHour) {
    // Over midnight, e.g. 19:00 to 06:00
    return currentTime >= startHour || currentTime < endHour;
  } else if (startHour < endHour) {
    // Normal window within same day, e.g. 01:00 to 07:00
    return currentTime >= startHour && currentTime < endHour;
  } else {
    // startHour === endHour
    return true;
  }
}

/**
 * Determine if dark mode should be enabled based on mode and schedule
 */
export function computeEffectiveDarkMode(
  mode: ThemeMode,
  startHour: number = DEFAULT_NIGHT_START,
  endHour: number = DEFAULT_NIGHT_END,
  date: Date = new Date()
): boolean {
  switch (mode) {
    case 'dark':
      return true;
    case 'light':
      return false;
    case 'auto-system':
      return isSystemDark();
    case 'auto-time':
      return isNightTime(startHour, endHour, date);
    default:
      return false;
  }
}

/**
 * Apply the theme class to HTML root element
 */
export function applyThemeModeToDom(isDark: boolean): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  if (isDark) {
    root.classList.add('dark');
    root.setAttribute('data-theme', 'dark');
  } else {
    root.classList.remove('dark');
    root.setAttribute('data-theme', 'light');
  }
}

/**
 * Apply the selected Persian font to the HTML root element and CSS custom variable
 */
export function applyFontToDom(font: PersianFont): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-font', font);
  const selected = FONT_OPTIONS.find((f) => f.id === font) || FONT_OPTIONS[0];
  root.style.setProperty('--app-font-family', selected.family);
}

/**
 * React Hook for complete auto-theme management
 */
export function useAutoTheme(lang?: AppLanguage) {
  const [currentFont, setCurrentFontState] = useState<PersianFont>(() => {
    try {
      const saved = localStorage.getItem(FONT_STORAGE_KEY) as PersianFont;
      if (saved && ['vazirmatn', 'yekan', 'shabnam', 'nastaliq'].includes(saved)) {
        return saved;
      }
      return 'vazirmatn';
    } catch {
      return 'vazirmatn';
    }
  });

  const setFont = useCallback((newFont: PersianFont) => {
    setCurrentFontState(newFont);
    try {
      localStorage.setItem(FONT_STORAGE_KEY, newFont);
    } catch {}
    applyFontToDom(newFont);
  }, []);

  useEffect(() => {
    applyFontToDom(currentFont);
  }, [currentFont]);

  const [themeMode, setThemeModeState] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem(THEME_MODE_STORAGE_KEY) as ThemeMode;
      if (saved && ['light', 'dark', 'auto-system', 'auto-time'].includes(saved)) {
        return saved;
      }
      return 'auto-time'; // Default to intelligent time-based auto mode
    } catch {
      return 'auto-time';
    }
  });

  const [nightStartHour, setNightStartHourState] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(NIGHT_START_KEY);
      if (saved !== null) {
        const val = parseInt(saved, 10);
        if (!isNaN(val) && val >= 0 && val <= 23) return val;
      }
      return DEFAULT_NIGHT_START;
    } catch {
      return DEFAULT_NIGHT_START;
    }
  });

  const [nightEndHour, setNightEndHourState] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(NIGHT_END_KEY);
      if (saved !== null) {
        const val = parseInt(saved, 10);
        if (!isNaN(val) && val >= 0 && val <= 23) return val;
      }
      return DEFAULT_NIGHT_END;
    } catch {
      return DEFAULT_NIGHT_END;
    }
  });

  // Current system / time tick state (updated every 30 seconds or on system change)
  const [tick, setTick] = useState<number>(0);

  const setThemeMode = useCallback((newMode: ThemeMode) => {
    setThemeModeState(newMode);
    try {
      localStorage.setItem(THEME_MODE_STORAGE_KEY, newMode);
    } catch {}
  }, []);

  const setNightStartHour = useCallback((hour: number) => {
    const validHour = Math.min(Math.max(Math.round(hour), 0), 23);
    setNightStartHourState(validHour);
    try {
      localStorage.setItem(NIGHT_START_KEY, String(validHour));
    } catch {}
  }, []);

  const setNightEndHour = useCallback((hour: number) => {
    const validHour = Math.min(Math.max(Math.round(hour), 0), 23);
    setNightEndHourState(validHour);
    try {
      localStorage.setItem(NIGHT_END_KEY, String(validHour));
    } catch {}
  }, []);

  // Listen to OS system color scheme changes
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = () => {
      setTick((t) => t + 1);
    };

    if (mediaQuery.addEventListener) {
      mediaQuery.addEventListener('change', handleChange);
    } else {
      mediaQuery.addListener(handleChange);
    }

    return () => {
      if (mediaQuery.removeEventListener) {
        mediaQuery.removeEventListener('change', handleChange);
      } else {
        mediaQuery.removeListener(handleChange);
      }
    };
  }, []);

  // Periodic clock check for time-based mode transition
  useEffect(() => {
    const interval = setInterval(() => {
      setTick((t) => t + 1);
    }, 30000); // Check every 30 seconds

    return () => clearInterval(interval);
  }, []);

  // Compute effective dark mode
  const isDarkMode = useMemo(() => {
    return computeEffectiveDarkMode(themeMode, nightStartHour, nightEndHour);
  }, [themeMode, nightStartHour, nightEndHour, tick]);

  // Synchronize with DOM
  useEffect(() => {
    applyThemeModeToDom(isDarkMode);
  }, [isDarkMode]);

  const activeLang: AppLanguage = useMemo(() => {
    if (lang) return lang;
    try {
      const saved = typeof localStorage !== 'undefined' ? localStorage.getItem('shajareh_app_lang') : null;
      if (saved === 'fa' || saved === 'ar' || saved === 'en') return saved;
      const docLang = typeof document !== 'undefined' ? document.documentElement.lang : null;
      if (docLang === 'fa' || docLang === 'ar' || docLang === 'en') return docLang;
    } catch {}
    return 'fa';
  }, [lang, tick]);

  const statusDescription = useMemo(() => {
    const now = new Date();
    const currentHourStr = String(now.getHours()).padStart(2, '0');
    const currentMinStr = String(now.getMinutes()).padStart(2, '0');
    const currentTimeStr = formatLocalizedDigits(`${currentHourStr}:${currentMinStr}`, activeLang);
    const startStr = formatLocalizedDigits(`${String(nightStartHour).padStart(2, '0')}:00`, activeLang);
    const endStr = formatLocalizedDigits(`${String(nightEndHour).padStart(2, '0')}:00`, activeLang);

    switch (themeMode) {
      case 'light':
        return activeLang === 'en'
          ? 'Manual Light Theme (Always Day)'
          : activeLang === 'ar'
          ? 'المظهر الفاتح اليدوي (نهار دائم)'
          : 'پوسته روشن دستی (همیشه روز)';
      case 'dark':
        return activeLang === 'en'
          ? 'Manual Dark Theme (Always Night)'
          : activeLang === 'ar'
          ? 'المظهر الداكن اليدوي (ليل دائم)'
          : 'پوسته تیره دستی (همیشه شب)';
      case 'auto-system':
        return activeLang === 'en'
          ? `Auto by System (${isDarkMode ? 'Dark Mode' : 'Light Mode'})`
          : activeLang === 'ar'
          ? `تلقائي حسب النظام (${isDarkMode ? 'داكن' : 'فاتح'})`
          : `خودکار بر اساس سیستم عامل (${isDarkMode ? 'تیره / Dark Mode' : 'روشن / Light Mode'})`;
      case 'auto-time': {
        const stateWord =
          activeLang === 'en'
            ? isDarkMode ? 'Night (Dark)' : 'Day (Light)'
            : activeLang === 'ar'
            ? isDarkMode ? 'ليل (داكن)' : 'نهار (فاتح)'
            : isDarkMode ? 'شب (تیره)' : 'روز (روشن)';
        return activeLang === 'en'
          ? `Auto by Schedule (${startStr}–${endStr}) | Now: ${currentTimeStr} - ${stateWord}`
          : activeLang === 'ar'
          ? `تلقائي حسب الوقت (${startStr} إلى ${endStr}) | الآن: ${currentTimeStr} - ${stateWord}`
          : `خودکار بر اساس ساعت (${startStr} تا ${endStr}) | اکنون: ${currentTimeStr} - ${stateWord}`;
      }
      default:
        return activeLang === 'en' ? 'Default Mode' : activeLang === 'ar' ? 'الوضع الافتراضي' : 'حالت پیش‌فرض';
    }
  }, [themeMode, nightStartHour, nightEndHour, isDarkMode, tick, activeLang]);

  // Quick cycle helper
  const cycleNextThemeMode = useCallback(() => {
    const modes: ThemeMode[] = ['auto-time', 'auto-system', 'light', 'dark'];
    const currentIndex = modes.indexOf(themeMode);
    const nextMode = modes[(currentIndex + 1) % modes.length];
    setThemeMode(nextMode);
    return nextMode;
  }, [themeMode, setThemeMode]);

  return {
    themeMode,
    setThemeMode,
    nightStartHour,
    setNightStartHour,
    nightEndHour,
    setNightEndHour,
    isDarkMode,
    statusDescription,
    cycleNextThemeMode,
    currentFont,
    setFont,
  };
}
