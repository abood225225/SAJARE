/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type CalendarType = 'shamsi' | 'qamari' | 'gregorian';

export interface MultiDateValues {
  shamsi: string;
  qamari: string;
  gregorian: string;
}

// Convert Persian/Arabic digits to English digits
export function toEnglishDigits(str: string | number | null | undefined): string {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632));
}

// Convert English digits to Persian digits
export function toPersianDigits(str: string | number | null | undefined): string {
  if (str === null || str === undefined) return '';
  return String(str).replace(/[0-9]/g, (d) => String.fromCharCode(d.charCodeAt(0) + 1728));
}

// Parse string into year, month, day
export function parseDateComponents(dateStr: string | null | undefined): {
  year: number;
  month: number;
  day: number;
  isYearOnly: boolean;
  hasMonth: boolean;
  hasDay: boolean;
} | null {
  try {
    if (!dateStr) return null;
    const clean = toEnglishDigits(dateStr).trim();
    if (!clean) return null;
    const rawParts = clean.split(/[-/.\s]+/).filter(Boolean);
    const parts = rawParts.map(p => parseInt(p, 10));

    // If only one part (e.g. year: 1350)
    if (parts.length === 1 && !isNaN(parts[0]) && parts[0] >= 100 && parts[0] <= 3000) {
      return { year: parts[0], month: 1, day: 1, isYearOnly: true, hasMonth: false, hasDay: false };
    }
    // Full date (year, month, day)
    if (parts.length >= 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) {
      const y = parts[0];
      const m = Math.max(1, Math.min(12, parts[1]));
      const d = Math.max(1, Math.min(31, parts[2]));
      if (y >= 100 && y <= 3000) {
        return { year: y, month: m, day: d, isYearOnly: false, hasMonth: true, hasDay: true };
      }
    }
    // Year + Month
    if (parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
      const y = parts[0];
      const m = Math.max(1, Math.min(12, parts[1]));
      if (y >= 100 && y <= 3000) {
        return { year: y, month: m, day: 1, isYearOnly: false, hasMonth: true, hasDay: false };
      }
    }
    return null;
  } catch {
    return null;
  }
}

// Gregorian to Jalali (Solar Hijri)
export function gregorianToJalali(gy: number, gm: number, gd: number): { jy: number; jm: number; jd: number } {
  const g_d_m = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  let gy2 = gm > 2 ? gy + 1 : gy;
  let days = 355666 + 365 * gy + Math.floor((gy2 + 3) / 4) - Math.floor((gy2 + 99) / 100) + Math.floor((gy2 + 399) / 400) + gd + g_d_m[gm - 1];
  let jy = -1595 + 33 * Math.floor(days / 12053);
  days %= 12053;
  jy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) {
    jy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }
  let jm: number;
  let jd: number;
  if (days < 186) {
    jm = 1 + Math.floor(days / 31);
    jd = 1 + (days % 31);
  } else {
    jm = 7 + Math.floor((days - 186) / 30);
    jd = 1 + ((days - 186) % 30);
  }
  return { jy, jm, jd };
}

// Jalali (Solar Hijri) to Gregorian
export function jalaliToGregorian(jy: number, jm: number, jd: number): { gy: number; gm: number; gd: number } {
  const jy2 = jy - 979;
  const jm2 = jm - 1;
  const jd2 = jd - 1;

  let j_day_no = 365 * jy2 + Math.floor(jy2 / 33) * 8 + Math.floor(((jy2 % 33) + 3) / 4);
  for (let i = 0; i < jm2; ++i) {
    j_day_no += i < 6 ? 31 : 30;
  }
  j_day_no += jd2;

  let g_day_no = j_day_no + 79;
  let gy = 1600 + 400 * Math.floor(g_day_no / 146097);
  g_day_no %= 146097;

  let leap = true;
  if (g_day_no >= 36525) {
    g_day_no--;
    gy += 100 * Math.floor(g_day_no / 36524);
    g_day_no %= 36524;
    if (g_day_no >= 365) {
      g_day_no++;
    } else {
      leap = false;
    }
  }

  gy += 4 * Math.floor(g_day_no / 1461);
  g_day_no %= 1461;

  if (g_day_no >= 366) {
    leap = false;
    g_day_no--;
    gy += Math.floor(g_day_no / 365);
    g_day_no %= 365;
  }

  const g_d_m = [0, 31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let gm = 0;
  while (gm < 12 && g_day_no >= g_d_m[gm + 1]) {
    g_day_no -= g_d_m[gm + 1];
    gm++;
  }
  gm++;
  const gd = g_day_no + 1;

  return { gy, gm, gd };
}

// Gregorian to Julian Day Number (JD)
function gregorianToJD(year: number, month: number, day: number): number {
  let y = year;
  let m = month;
  if (m < 3) {
    y -= 1;
    m += 12;
  }
  const a = Math.floor(y / 100);
  const b = 2 - a + Math.floor(a / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + b - 1524.5;
}

// Julian Day Number to Gregorian
function jdToGregorian(jd: number): { gy: number; gm: number; gd: number } {
  const z = Math.floor(jd + 0.5);
  const f = jd + 0.5 - z;
  let a = z;
  if (z >= 2299161) {
    const alpha = Math.floor((z - 1867216.25) / 36524.25);
    a = z + 1 + alpha - Math.floor(alpha / 4);
  }
  const b = a + 1524;
  const c = Math.floor((b - 122.1) / 365.25);
  const d = Math.floor(365.25 * c);
  const e = Math.floor((b - d) / 30.6001);
  const gd = Math.floor(b - d - Math.floor(30.6001 * e) + f);
  const gm = e < 14 ? e - 1 : e - 13;
  const gy = gm > 2 ? c - 4716 : c - 4715;
  return { gy, gm, gd };
}

// Julian Day to Hijri (Qamari)
function jdToHijri(jd: number): { hy: number; hm: number; hd: number } {
  const l = Math.floor(jd - 1948440 + 10632);
  const n = Math.floor((l - 1) / 10631);
  const l2 = l - 10631 * n + 354;
  const j = Math.floor((10985 - l2) / 5316) * Math.floor((50 * l2) / 17719) + Math.floor(l2 / 5670) * Math.floor((43 * l2) / 15238);
  const l3 = l2 - Math.floor((30 - j) / 15) * Math.floor((17719 * j) / 50) - Math.floor(j / 16) * Math.floor((15238 * j) / 43) + 29;
  const hm = Math.floor((24 * l3) / 709);
  const hd = l3 - Math.floor((709 * hm) / 24);
  const hy = 30 * n + j - 30;
  return { hy, hm, hd };
}

// Hijri (Qamari) to Julian Day
function hijriToJD(year: number, month: number, day: number): number {
  return Math.floor((11 * year + 3) / 30) + 354 * year + 30 * month - Math.floor((month - 1) / 2) + day + 1948440 - 385;
}

// Gregorian to Hijri Qamari
export function gregorianToHijri(gy: number, gm: number, gd: number): { hy: number; hm: number; hd: number } {
  const jd = gregorianToJD(gy, gm, gd);
  return jdToHijri(jd);
}

// Hijri Qamari to Gregorian
export function hijriToGregorian(hy: number, hm: number, hd: number): { gy: number; gm: number; gd: number } {
  const jd = hijriToJD(hy, hm, hd);
  return jdToGregorian(jd);
}

// Format double digits
const pad2 = (n: number) => String(n).padStart(2, '0');

// Calculate corresponding dates in all three calendars from a source calendar and input string
export function convertDateToAllCalendars(sourceType: CalendarType, dateStr: string): MultiDateValues {
  try {
    const parsed = parseDateComponents(dateStr);
    if (!parsed) {
      return { shamsi: '', qamari: '', gregorian: '' };
    }

    const { year, month, day, isYearOnly } = parsed;

    if (isYearOnly) {
      // Year-only conversions
      if (sourceType === 'shamsi') {
        const gYear = year + 621;
        const qYear = Math.round((year + 621 - 622) * (365.2422 / 354.367));
        return {
          shamsi: `${year}`,
          qamari: `${qYear}`,
          gregorian: `${gYear}`,
        };
      } else if (sourceType === 'qamari') {
        const gYear = Math.round(year * (354.367 / 365.2422) + 622);
        const sYear = gYear - 621;
        return {
          shamsi: `${sYear}`,
          qamari: `${year}`,
          gregorian: `${gYear}`,
        };
      } else {
        // gregorian
        const sYear = year - 621;
        const qYear = Math.round((year - 622) * (365.2422 / 354.367));
        return {
          shamsi: `${sYear}`,
          qamari: `${qYear}`,
          gregorian: `${year}`,
        };
      }
    }

    // Full Y/M/D conversion
    let gy: number, gm: number, gd: number;

    if (sourceType === 'shamsi') {
      const g = jalaliToGregorian(year, month, day);
      gy = g.gy; gm = g.gm; gd = g.gd;
    } else if (sourceType === 'qamari') {
      const g = hijriToGregorian(year, month, day);
      gy = g.gy; gm = g.gm; gd = g.gd;
    } else {
      gy = year; gm = month; gd = day;
    }

    if (isNaN(gy) || isNaN(gm) || isNaN(gd)) {
      return { shamsi: '', qamari: '', gregorian: '' };
    }

    const j = gregorianToJalali(gy, gm, gd);
    const h = gregorianToHijri(gy, gm, gd);

    return {
      shamsi: `${j.jy}/${pad2(j.jm)}/${pad2(j.jd)}`,
      qamari: `${h.hy}/${pad2(h.hm)}/${pad2(h.hd)}`,
      gregorian: `${gy}/${pad2(gm)}/${pad2(gd)}`,
    };
  } catch (err) {
    console.warn('convertDateToAllCalendars failed safely:', err);
    return { shamsi: '', qamari: '', gregorian: '' };
  }
}

function toArabicDigits(str: string | number | null | undefined): string {
  if (str === null || str === undefined) return '';
  const eng = toEnglishDigits(str);
  const arabicIndic = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  return eng.replace(/[0-9]/g, (d) => arabicIndic[parseInt(d, 10)]);
}

function fmtDigitsByLang(str: string | number | null | undefined, lang: 'fa' | 'ar' | 'en' = 'fa'): string {
  if (str === null || str === undefined) return '';
  if (lang === 'en') return toEnglishDigits(str);
  if (lang === 'ar') return toArabicDigits(str);
  return toPersianDigits(toEnglishDigits(str));
}

// Formatter to display date across the app with calendar badges
export function formatMultiCalendarDate(
  mainDate?: string,
  shamsi?: string,
  qamari?: string,
  gregorian?: string,
  lang: 'fa' | 'ar' | 'en' = 'fa'
): { mainText: string; badges: Array<{ label: string; text: string; code: 'sh' | 'q' | 'm' }> } {
  const list: Array<{ label: string; text: string; code: 'sh' | 'q' | 'm' }> = [];

  const shLabel = lang === 'en' ? 'Solar Hijri' : lang === 'ar' ? 'هجري شمسي' : 'هجری شمسی';
  const qLabel = lang === 'en' ? 'Hijri Qamari' : lang === 'ar' ? 'هجري قمري' : 'هجری قمری';
  const mLabel = lang === 'en' ? 'Gregorian' : lang === 'ar' ? 'ميلادي' : 'میلادی';
  const dateLabel = lang === 'en' ? 'Date' : lang === 'ar' ? 'التاريخ' : 'تاریخ';
  const qSuffix = lang === 'en' ? 'AH' : 'هـ.ق';
  const mSuffix = lang === 'en' ? 'AD' : 'م';

  const sh = shamsi || (mainDate && !qamari && !gregorian ? mainDate : '');
  if (sh) {
    list.push({ label: shLabel, text: fmtDigitsByLang(sh, lang), code: 'sh' });
  }
  if (qamari) {
    list.push({ label: qLabel, text: `${fmtDigitsByLang(qamari, lang)} ${qSuffix}`, code: 'q' });
  }
  if (gregorian) {
    list.push({ label: mLabel, text: `${fmtDigitsByLang(gregorian, lang)} ${mSuffix}`, code: 'm' });
  }

  if (list.length === 0 && mainDate) {
    list.push({ label: dateLabel, text: fmtDigitsByLang(mainDate, lang), code: 'sh' });
  }

  const mainText = list.length > 0 ? list[0].text : (mainDate ? fmtDigitsByLang(mainDate, lang) : '');

  return { mainText, badges: list };
}

// Helper to get formatted date string for a specific calendar preference (default: shamsi)
export function getCalendarFormattedDate(
  calendarType: CalendarType = 'shamsi',
  mainDate?: string,
  shamsi?: string,
  qamari?: string,
  gregorian?: string,
  lang: 'fa' | 'ar' | 'en' = 'fa'
): { formatted: string; label: string; suffix: string } {
  const shLabel = lang === 'en' ? 'Solar Hijri' : lang === 'ar' ? 'هجري شمسي' : 'هجری شمسی';
  const qLabel = lang === 'en' ? 'Hijri Qamari' : lang === 'ar' ? 'هجري قمري' : 'هجری قمری';
  const mLabel = lang === 'en' ? 'Gregorian' : lang === 'ar' ? 'ميلادي' : 'میلادی';
  const shSuffix = lang === 'en' ? 'SH' : 'هـ.ش';
  const qSuffix = lang === 'en' ? 'AH' : 'هـ.ق';
  const mSuffix = lang === 'en' ? 'AD' : 'م';

  try {
    if (calendarType === 'shamsi') {
      const val = shamsi || mainDate || '';
      return {
        formatted: val ? fmtDigitsByLang(val, lang) : '',
        label: shLabel,
        suffix: shSuffix,
      };
    }
    if (calendarType === 'qamari') {
      if (qamari) {
        return {
          formatted: fmtDigitsByLang(qamari, lang),
          label: qLabel,
          suffix: qSuffix,
        };
      }
      if (mainDate || shamsi) {
        const converted = convertDateToAllCalendars('shamsi', (shamsi || mainDate)!);
        if (converted.qamari) {
          return {
            formatted: fmtDigitsByLang(converted.qamari, lang),
            label: qLabel,
            suffix: qSuffix,
          };
        }
      }
      return { formatted: '', label: qLabel, suffix: qSuffix };
    }
    if (calendarType === 'gregorian') {
      if (gregorian) {
        return {
          formatted: fmtDigitsByLang(String(gregorian), lang),
          label: mLabel,
          suffix: mSuffix,
        };
      }
      if (mainDate || shamsi) {
        const converted = convertDateToAllCalendars('shamsi', (shamsi || mainDate)!);
        if (converted.gregorian) {
          return {
            formatted: fmtDigitsByLang(converted.gregorian, lang),
            label: mLabel,
            suffix: mSuffix,
          };
        }
      }
      return { formatted: '', label: mLabel, suffix: mSuffix };
    }
    return {
      formatted: mainDate ? fmtDigitsByLang(mainDate, lang) : '',
      label: shLabel,
      suffix: shSuffix,
    };
  } catch (err) {
    console.warn('getCalendarFormattedDate error handled safely:', err);
    return {
      formatted: mainDate ? fmtDigitsByLang(mainDate, lang) : '',
      label: lang === 'en' ? 'Date' : lang === 'ar' ? 'التاريخ' : 'تاریخ',
      suffix: '',
    };
  }
}

export function calculateAge(
  birthDate?: string | null,
  deathDate?: string | null,
  isDeceased?: boolean,
  birthCalendarType: CalendarType = 'shamsi',
  deathCalendarType: CalendarType = 'shamsi',
  lang: 'fa' | 'ar' | 'en' = 'fa',
  displayCalendarType: CalendarType = 'shamsi'
): {
  age: number;
  years: number;
  months: number;
  days: number;
  formattedText: string;
  shortText: string;
  isDeceased: boolean;
  hasExactBreakdown: boolean;
} | null {
  if (!birthDate) return null;

  // Deceased person without deathDate: do not calculate/display age
  if (isDeceased && !deathDate) {
    return null;
  }

  const birthParsed = parseDateComponents(birthDate);
  if (!birthParsed) return null;

  // Convert birth date to Gregorian for exact anchor calculation
  let birthG: { gy: number; gm: number; gd: number };
  if (birthCalendarType === 'shamsi') {
    birthG = jalaliToGregorian(birthParsed.year, birthParsed.month, birthParsed.day);
  } else if (birthCalendarType === 'qamari') {
    birthG = hijriToGregorian(birthParsed.year, birthParsed.month, birthParsed.day);
  } else {
    birthG = { gy: birthParsed.year, gm: birthParsed.month, gd: birthParsed.day };
  }

  // Determine end date: either death date or today
  let endG: { gy: number; gm: number; gd: number };
  let deathParsed: ReturnType<typeof parseDateComponents> = null;
  const hasDeath = Boolean(deathDate && deathDate.trim());

  if (hasDeath) {
    deathParsed = parseDateComponents(deathDate!);
    if (!deathParsed) return null;

    if (deathCalendarType === 'shamsi') {
      endG = jalaliToGregorian(deathParsed.year, deathParsed.month, deathParsed.day);
    } else if (deathCalendarType === 'qamari') {
      endG = hijriToGregorian(deathParsed.year, deathParsed.month, deathParsed.day);
    } else {
      endG = { gy: deathParsed.year, gm: deathParsed.month, gd: deathParsed.day };
    }
  } else {
    // Current date
    const now = new Date();
    endG = {
      gy: now.getFullYear(),
      gm: now.getMonth() + 1,
      gd: now.getDate(),
    };
  }

  let years = 0;
  let months = 0;
  let days = 0;

  if (displayCalendarType === 'qamari') {
    // Calculate exact lunar Hijri (Qamari) age (~354.37 days/year)
    const birthH = gregorianToHijri(birthG.gy, birthG.gm, birthG.gd);
    const endH = gregorianToHijri(endG.gy, endG.gm, endG.gd);

    if (
      endH.hy < birthH.hy ||
      (endH.hy === birthH.hy && endH.hm < birthH.hm) ||
      (endH.hy === birthH.hy && endH.hm === birthH.hm && endH.hd < birthH.hd)
    ) {
      return null;
    }

    years = endH.hy - birthH.hy;
    months = endH.hm - birthH.hm;
    days = endH.hd - birthH.hd;

    if (days < 0) {
      months--;
      const prevMonth = endH.hm === 1 ? 12 : endH.hm - 1;
      const daysInPrevMonth = prevMonth % 2 === 1 ? 30 : 29;
      days += daysInPrevMonth;
    }

    if (months < 0) {
      years--;
      months += 12;
    }
  } else if (displayCalendarType === 'gregorian') {
    if (
      endG.gy < birthG.gy ||
      (endG.gy === birthG.gy && endG.gm < birthG.gm) ||
      (endG.gy === birthG.gy && endG.gm === birthG.gm && endG.gd < birthG.gd)
    ) {
      return null;
    }

    years = endG.gy - birthG.gy;
    months = endG.gm - birthG.gm;
    days = endG.gd - birthG.gd;

    if (days < 0) {
      months--;
      const prevMonth = endG.gm === 1 ? 12 : endG.gm - 1;
      const prevYear = endG.gm === 1 ? endG.gy - 1 : endG.gy;
      const isLeapG = (prevYear % 4 === 0 && prevYear % 100 !== 0) || prevYear % 400 === 0;
      const gMonthDays = [0, 31, isLeapG ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
      days += gMonthDays[prevMonth];
    }

    if (months < 0) {
      years--;
      months += 12;
    }
  } else {
    // Convert Gregorian end date to Jalali (Solar Hijri) to work in the user's natural Iranian calendar coordinates
    const birthJ = gregorianToJalali(birthG.gy, birthG.gm, birthG.gd);
    const endJ = gregorianToJalali(endG.gy, endG.gm, endG.gd);

    // If birth is after end date, invalid
    if (
      endJ.jy < birthJ.jy ||
      (endJ.jy === birthJ.jy && endJ.jm < birthJ.jm) ||
      (endJ.jy === birthJ.jy && endJ.jm === birthJ.jm && endJ.jd < birthJ.jd)
    ) {
      return null;
    }

    years = endJ.jy - birthJ.jy;
    months = endJ.jm - birthJ.jm;
    days = endJ.jd - birthJ.jd;

    if (days < 0) {
      months--;
      const prevMonth = endJ.jm === 1 ? 12 : endJ.jm - 1;
      let daysInPrevMonth = 30;
      if (prevMonth <= 6) {
        daysInPrevMonth = 31;
      } else if (prevMonth === 12) {
        daysInPrevMonth = 29;
      }
      days += daysInPrevMonth;
    }

    if (months < 0) {
      years--;
      months += 12;
    }
  }

  years = Math.max(0, years);
  months = Math.max(0, months);
  days = Math.max(0, days);

  // Check if we have exact day, month, and year
  const isBirthExact = birthParsed.hasDay && birthParsed.hasMonth;
  const isEndExact = hasDeath ? (deathParsed?.hasDay && deathParsed?.hasMonth) : true;
  const hasExactBreakdown = Boolean(isBirthExact && isEndExact);

  const yNum = fmtDigitsByLang(String(years), lang);
  const mNum = fmtDigitsByLang(String(months), lang);
  const dNum = fmtDigitsByLang(String(days), lang);

  const isQamari = displayCalendarType === 'qamari';
  const prefix = lang === 'en' ? 'Age: ' : lang === 'ar' ? 'العمر: ' : 'سن: ';
  const yUnit = isQamari
    ? (lang === 'en' ? ' lunar yrs' : lang === 'ar' ? ' سنة قمرية' : ' سال قمری')
    : (lang === 'en' ? ' yrs' : lang === 'ar' ? ' سنة' : ' سال');
  const mUnit = lang === 'en' ? ' mos' : lang === 'ar' ? ' شهر' : ' ماه';
  const dUnit = lang === 'en' ? ' days' : lang === 'ar' ? ' يوم' : ' روز';
  const qamariUnderOneYearSuffix =
    isQamari && years === 0
      ? (lang === 'en' ? ' (lunar)' : lang === 'ar' ? ' (قمري)' : ' (قمری)')
      : '';
  const sep = lang === 'en' ? ', ' : ' و ';

  let formattedText = '';
  const shortText = `${prefix}${yNum}${yUnit}`;

  if (hasExactBreakdown) {
    const parts: string[] = [];
    if (years > 0) parts.push(`${yNum}${yUnit}`);
    if (months > 0) parts.push(`${mNum}${mUnit}`);
    if (days > 0 || parts.length === 0) parts.push(`${dNum}${dUnit}`);
    formattedText = `${prefix}${parts.join(sep)}${qamariUnderOneYearSuffix}`;
  } else if (birthParsed.hasMonth && (!hasDeath || deathParsed?.hasMonth)) {
    const parts: string[] = [];
    if (years > 0) parts.push(`${yNum}${yUnit}`);
    if (months > 0) parts.push(`${mNum}${mUnit}`);
    formattedText = parts.length > 0 ? `${prefix}${parts.join(sep)}${qamariUnderOneYearSuffix}` : shortText;
  } else {
    formattedText = shortText;
  }

  return {
    age: years,
    years,
    months,
    days,
    formattedText,
    shortText,
    isDeceased: Boolean(hasDeath || isDeceased),
    hasExactBreakdown,
  };
}
