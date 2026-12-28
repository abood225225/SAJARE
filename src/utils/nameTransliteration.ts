/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AppLanguage, FamilyMember } from '../types';
import { toEnglishDigits, toPersianDigits } from './dateHelper';

const PERSIAN_TO_LATIN_WORDS: Record<string, string> = {
  // Family & Geographic Names
  'صدیقی': 'Seddiqi',
  'صدیق': 'Seddiq',
  'کاریان': 'Karian',
  'کاریانی': 'Kariani',
  'خلیفه': 'Khalifeh',
  'مشایخ': 'Mashayekh',
  'شیخ': 'Sheikh',
  'شیخه': 'Sheikheh',
  'لارستان': 'Larestan',
  'لار': 'Lar',
  'جویم': 'Juyom',
  'بنارویه': 'Banaruyeh',
  'احمدمحمودی': 'Ahmad Mahmoudi',
  'بلغان': 'Balaghan',
  'هرم': 'Harm',
  'اوز': 'Evaz',
  'گراش': 'Gerash',
  'خنج': 'Khonj',
  'بستک': 'Bastak',
  'شیراز': 'Shiraz',
  'تهران': 'Tehran',
  'دبی': 'Dubai',
  'ابوظبی': 'Abu Dhabi',
  'شارجه': 'Sharjah',
  'قطر': 'Qatar',
  'دوحه': 'Doha',
  'کویت': 'Kuwait',
  'بحرین': 'Bahrain',
  'عمان': 'Oman',
  'مسقط': 'Muscat',
  'ایران': 'Iran',
  'آلمان': 'Germany',
  'انگلیس': 'UK',
  'آمریکا': 'USA',
  'کانادا': 'Canada',
  'استرالیا': 'Australia',

  // Titles / Honorifics
  'حاج': 'Haj',
  'حاجی': 'Haji',
  'حاجیه': 'Hajieh',
  'سید': 'Seyyed',
  'سیده': 'Seyyedeh',
  'ملا': 'Molla',
  'کربلایی': 'Karbalaei',
  'مشهدی': 'Mashhadi',
  'استاد': 'Ostad',
  'دکتر': 'Dr.',
  'مهندس': 'Eng.',
  'بزرگ': 'Bozorg',
  'کوچک': 'Koochak',
  'ثانی': 'Sani',
  'اول': 'Avval',
  'دوم': 'Dovvom',

  // Male Given Names
  'راشد': 'Rashid',
  'ابراهیم': 'Ibrahim',
  'عبدالرحمن': 'Abdolrahman',
  'عبدالرحمان': 'Abdolrahman',
  'عبدالخالق': 'Abdalkhaleq',
  'عبدالله': 'Abdollah',
  'عبدالعزیز': 'Abdolaziz',
  'عبدالکریم': 'Abdolkarim',
  'عبدالرزاق': 'Abdolrazzaq',
  'عبدالحمید': 'Abdolhamid',
  'عبدالمجید': 'Abdolmajid',
  'عبدالواحد': 'Abdolvahed',
  'عبدالغفور': 'Abdolghafour',
  'عبداللطیف': 'Abdollatif',
  'عبدالصمد': 'Abdolsamad',
  'عبدالحسین': 'Abdolhossein',
  'عبدالرضا': 'Abdolreza',
  'محمد': 'Mohammad',
  'احمد': 'Ahmad',
  'محمود': 'Mahmoud',
  'مصطفی': 'Mostafa',
  'مرتضی': 'Morteza',
  'مجتبی': 'Mojtaba',
  'علی': 'Ali',
  'حسن': 'Hasan',
  'حسین': 'Hossein',
  'رضا': 'Reza',
  'مهدی': 'Mehdi',
  'محمدرضا': 'Mohammadreza',
  'محمدعلی': 'Mohammadali',
  'علیرضا': 'Alireza',
  'امیر': 'Amir',
  'امیرحسین': 'Amirhossein',
  'امیرعلی': 'Amirali',
  'یوسف': 'Yousef',
  'یعقوب': 'Yaqub',
  'اسماعیل': 'Esmaeil',
  'اسحاق': 'Eshaq',
  'سلیمان': 'Soleyman',
  'داوود': 'Davood',
  'داود': 'Davood',
  'موسی': 'Musa',
  'عیسی': 'Isa',
  'نوح': 'Nouh',
  'صالح': 'Saleh',
  'سعد': 'Saad',
  'نجم': 'Najm',
  'نجم‌الدین': 'Najmoddin',
  'شمس‌الدین': 'Shamsoddin',
  'بهاءالدین': 'Bahaoddin',
  'عمر': 'Omar',
  'عثمان': 'Othman',
  'ابوبکر': 'Abubakr',
  'خالد': 'Khaled',
  'ولید': 'Walid',
  'طارق': 'Tareq',
  'بلال': 'Belal',
  'سلمان': 'Salman',
  'حبیب': 'Habib',
  'منصور': 'Mansoor',
  'ناصر': 'Nasser',
  'کمال': 'Kamal',
  'جمال': 'Jamal',
  'جلال': 'Jalal',
  'مسعود': 'Masoud',
  'حمید': 'Hamid',
  'مجید': 'Majid',
  'سعید': 'Saeed',
  'وحید': 'Vahid',
  'فرهاد': 'Farhad',
  'فرید': 'Farid',
  'فریدون': 'Fereydoon',
  'امید': 'Omid',
  'پدرام': 'Pedram',
  'آرش': 'Arash',
  'داریوش': 'Dariush',
  'کیوان': 'Keyvan',
  'بهرام': 'Bahram',
  'شهرام': 'Shahram',
  'بهروز': 'Behrooz',
  'غلام': 'Gholam',
  'غلامرضا': 'Gholamreza',
  'شریف': 'Sharif',
  'لطیف': 'Latif',
  'طیب': 'Tayyeb',
  'انور': 'Anvar',
  'خلیل': 'Khalil',
  'مختار': 'Mokhtar',
  'اکبر': 'Akbar',
  'اصغر': 'Asghar',
  'باقر': 'Baqer',
  'صادق': 'Sadeq',
  'کاظم': 'Kazem',
  'جواد': 'Javad',
  'هادی': 'Hadi',
  'محسن': 'Mohsen',
  'قاسم': 'Qasem',
  'عباس': 'Abbas',
  'تقی': 'Taqi',
  'نقی': 'Naqi',
  'امین': 'Amin',
  'ایمان': 'Iman',
  'عرفان': 'Erfan',
  'احسان': 'Ehsan',
  'پویا': 'Pouya',
  'پارسا': 'Parsa',
  'کیان': 'Kian',
  'سینا': 'Sina',
  'سروش': 'Soroush',
  'سهیل': 'Soheil',
  'سهراب': 'Sohrab',
  'سجاد': 'Sajjad',
  'میثم': 'Meysam',
  'حامد': 'Hamed',
  'رامین': 'Ramin',
  'یونس': 'Younes',
  'ایوب': 'Ayoub',
  'الیاس': 'Elias',
  'ادریس': 'Edris',
  'لقمان': 'Loqman',
  'زکریا': 'Zakaria',
  'یحیی': 'Yahya',
  'جعفر': 'Jafar',
  'منوچهر': 'Manouchehr',
  'پرویز': 'Parviz',
  'نادر': 'Nader',
  'عادل': 'Adel',
  'فؤاد': 'Fouad',
  'فواد': 'Fouad',
  'سمیر': 'Samir',
  'فیصل': 'Faisal',
  'ماجد': 'Majed',
  'هاشم': 'Hashem',
  'عزیز': 'Aziz',
  'کریم': 'Karim',
  'رحیم': 'Rahim',
  'رشید': 'Rashid',
  'صبور': 'Sabour',
  'غفور': 'Ghafour',

  // Female Given Names
  'فاطمه': 'Fatemeh',
  'زهرا': 'Zahra',
  'عایشه': 'Aisha',
  'خدیجه': 'Khadijeh',
  'مریم': 'Maryam',
  'زینب': 'Zeynab',
  'امینه': 'Amineh',
  'آمنه': 'Ameneh',
  'سارا': 'Sara',
  'ساره': 'Sareh',
  'لیلا': 'Leila',
  'حلیمه': 'Halimeh',
  'رقیه': 'Roqayyeh',
  'معصومه': 'Masoumeh',
  'سمیه': 'Somayyeh',
  'طاهره': 'Tahereh',
  'سکینه': 'Sakineh',
  'صفیه': 'Safiyyeh',
  'کلثوم': 'Kolsoum',
  'حوا': 'Hava',
  'نرگس': 'Narges',
  'شیوا': 'Shiva',
  'نگین': 'Negin',
  'الهام': 'Elham',
  'مهناز': 'Mahnaz',
  'پریسا': 'Parisa',
  'نازنین': 'Nazanin',
  'یاسمین': 'Yasmin',
  'یاسمن': 'Yasaman',
  'گلناز': 'Golnaz',
  'سهیلا': 'Soheila',
  'شهلا': 'Shahla',
  'میترا': 'Mitra',
  'مهدیه': 'Mahdiyeh',
  'مرضیه': 'Marzieh',
  'راضیه': 'Razieh',
  'نجمه': 'Najmeh',
  'اکرم': 'Akram',
  'اعظم': 'Azam',
  'صدیقه': 'Seddiqeh',
  'انیسه': 'Aniseh',
  'جمیله': 'Jamileh',
  'لطیفه': 'Latifeh',
  'شریفه': 'Sharifeh',
  'حکیمه': 'Hakimeh',
  'عصمت': 'Esmat',
  'بتول': 'Batool',
  'رباب': 'Robab',
  'کبری': 'Kobra',
  'صغری': 'Soghra',
  'هاجر': 'Hajar',
  'آسیه': 'Asiyeh',
  'راحله': 'Raheleh',
  'مژگان': 'Mozhgan',
  'فرزانه': 'Farzaneh',
  'فرشته': 'Fereshteh',
  'سحر': 'Sahar',
  'بهار': 'Bahar',
  'نیلوفر': 'Niloofar',
  'آزاده': 'Azadeh',
  'سودابه': 'Soudabeh',
  'رویا': 'Roya',
  'پروانه': 'Parvaneh',
  'ناهید': 'Nahid',
  'مینا': 'Mina',
  'سیما': 'Sima',
  'شیرین': 'Shirin',
  'لیلی': 'Leili',
  'هانیه': 'Haniyeh',
  'حدیث': 'Hadis',
  'نفس': 'Nafas',
  'یسنا': 'Yasna',
  'الینا': 'Elina',
  'آوا': 'Ava',
  'باران': 'Baran',

  // Common occupations / descriptors
  'تاجر': 'Merchant',
  'بازرگان': 'Merchant',
  'معلم': 'Teacher',
  'فرهنگی': 'Educator',
  'استاد دانشگاه': 'Professor',
  'پزشک': 'Physician',
  'پرستار': 'Nurse',
  'کشاورز': 'Farmer',
  'روحانی': 'Cleric',
  'امام جمعه': 'Imam',
  'نویسنده': 'Author',
  'شاعر': 'Poet',
  'حسابدار': 'Accountant',
  'کارمند': 'Employee',
  'کارآفرین': 'Entrepreneur',
  'خیر': 'Philanthropist',
  'خانه‌دار': 'Homemaker',
  'دانشجو': 'University Student',
  'دانش‌آموز': 'Student',
  'بندرعباس': 'Bandar Abbas',
  'بندربندر': 'Bandar',
  'لارستان،': 'Larestan,',
  'کیش': 'Kish',
  'قشم': 'Qeshm',
  'بوشهر': 'Bushehr',
  'اصفهان': 'Isfahan',
  'مشهد': 'Mashhad',
  'جهرم': 'Jahrom',
  'فسا': 'Fasa',
  'سعودی': 'Saudi Arabia',
  'عربستان': 'Saudi Arabia',
  'امارات': 'UAE',
  'رأس‌الخیمه': 'Ras Al Khaimah',
  'عجمان': 'Ajman',
  'العین': 'Al Ain',
  'مدینه': 'Madinah',
  'مکه': 'Makkah',
  'سوئد': 'Sweden',
  'هلند': 'Netherlands',
  'فرانسه': 'France',
  'اتریش': 'Austria',
  'ترکیه': 'Turkey',
  'عراق': 'Iraq',
  'فروردین': 'Farvardin',
  'اردیبهشت': 'Ordibehesht',
  'خرداد': 'Khordad',
  'تیر': 'Tir',
  'مرداد': 'Mordad',
  'شهریور': 'Shahrivar',
  'مهر': 'Mehr',
  'آبان': 'Aban',
  'آذر': 'Azar',
  'دی': 'Dey',
  'بهمن': 'Bahman',
  'اسفند': 'Esfand',
  'محرم': 'Muharram',
  'صفر': 'Safar',
  'رمضان': 'Ramadan',
  'شوال': 'Shawwal',
};

const PERSIAN_CHAR_TO_LATIN: Record<string, string> = {
  'آ': 'a',
  'ا': 'a',
  'أ': 'a',
  'إ': 'e',
  'ب': 'b',
  'پ': 'p',
  'ت': 't',
  'ث': 's',
  'ج': 'j',
  'چ': 'ch',
  'ح': 'h',
  'خ': 'kh',
  'د': 'd',
  'ذ': 'z',
  'ر': 'r',
  'ز': 'z',
  'ژ': 'zh',
  'س': 's',
  'ش': 'sh',
  'ص': 's',
  'ض': 'z',
  'ط': 't',
  'ظ': 'z',
  'ع': 'a',
  'غ': 'gh',
  'ف': 'f',
  'ق': 'q',
  'ک': 'k',
  'ك': 'k',
  'گ': 'g',
  'ل': 'l',
  'م': 'm',
  'ن': 'n',
  'و': 'o',
  'ؤ': 'o',
  'ه': 'h',
  'ة': 'eh',
  'ی': 'i',
  'ي': 'i',
  'ئ': 'i',
  'ء': '',
  '‌': ' ',
};

const PERSIAN_TO_ARABIC_WORDS: Record<string, string> = {
  'صدیقی': 'الصديقي',
  'کاریان': 'كاريان',
  'کاریانی': 'الكارياني',
  'خلیفه': 'خليفة',
  'فاطمه': 'فاطمة',
  'خدیجه': 'خديجة',
  'عایشه': 'عائشة',
  'حلیمه': 'حليمة',
  'رقیه': 'رقية',
  'آمنه': 'آمنة',
  'امینه': 'أمينة',
  'طاهره': 'طاهرة',
  'سکینه': 'سكينة',
  'صفیه': 'صفية',
  'معصومه': 'معصومة',
  'سمیه': 'سمية',
  'صدیقه': 'صديقة',
  'راضیه': 'راضية',
  'مرضیه': 'مرضية',
  'مهدیه': 'مهدية',
  'نجمه': 'نجمة',
  'جمیله': 'جميلة',
  'لطیفه': 'لطيفة',
  'شریفه': 'شريفة',
  'حکیمه': 'حكيمة',
  'انیسه': 'أنيسة',
  'آسیه': 'آسية',
  'راحله': 'راحلة',
  'فرشته': 'فرشتة',
  'ساره': 'سارة',
  'هانیه': 'هانية',
  'تهران': 'طهران',
  'ایران': 'إيران',
  'تاجر': 'تاجر',
  'بازرگان': 'تاجر',
  'معلم': 'معلم',
  'فرهنگی': 'تربوي',
  'پزشک': 'طبيب',
  'مهندس': 'مهندس',
  'دکتر': 'دكتور',
  'پرستار': 'ممرض/ة',
  'کشاورز': 'مزارع',
  'کارمند': 'موظف',
  'خانه‌دار': 'ربة منزل',
  'دانشجو': 'طالب جامعي',
  'دانش‌آموز': 'طالب',
  'شیخ': 'الشيخ',
  'بزرگ': 'الكبير',
  'کوچک': 'الصغير',
  'امارات': 'الإمارات',
  'دبی': 'دبي',
  'ابوظبی': 'أبوظبي',
  'شارجه': 'الشارقة',
  'قطر': 'قطر',
  'دوحه': 'الدوحة',
  'کویت': 'الكويت',
  'بحرین': 'البحرين',
  'عمان': 'عُمان',
  'مسقط': 'مسقط',
  'عربستان': 'السعودية',
  'مکه': 'مكة',
  'مدینه': 'المدينة',
  'شیراز': 'شيراز',
  'لارستان': 'لارستان',
  'لار': 'لار',
  'بندرعباس': 'بندر عباس',
  'اصفهان': 'أصفهان',
  'مشهد': 'مشهد',
  'آلمان': 'ألمانيا',
  'انگلیس': 'بريطانيا',
  'آمریکا': 'أمريكا',
  'کانادا': 'كندا',
  'استرالیا': 'أستراليا',
  'سوئد': 'السويد',
  'هلند': 'هولندا',
  'فرانسه': 'فرنسا',
  'خیر': 'محسن / فاعل خير',
  'حاج': 'الحاج',
  'حاجی': 'الحاج',
  'سید': 'السيد',
  'سیده': 'السيدة',
  'شیخه': 'الشيخة',
  'ملا': 'الملا',
  'فرزند': 'نجل',
  'پسر': 'ابن',
  'دختر': 'بنت',
  'متولد': 'مواليد',
  'درگذشته': 'متوفى',
  'قبرستان': 'مقبرة',
  'آرامگاه': 'ضريح',
};

function normalizePersianToken(word: string): string {
  return word
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .trim();
}

function transliterateTokenToLatin(rawWord: string): string {
  const clean = normalizePersianToken(rawWord);
  if (!clean) return '';

  // Already ASCII?
  if (/^[a-zA-Z0-9.\-_()]+$/.test(clean)) {
    return clean;
  }

  // Exact match in dictionary
  if (PERSIAN_TO_LATIN_WORDS[clean]) {
    return PERSIAN_TO_LATIN_WORDS[clean];
  }

  // Check suffix like ها / ی / ان
  if (clean.endsWith('ی') && clean.length > 3) {
    const base = clean.slice(0, -1);
    if (PERSIAN_TO_LATIN_WORDS[base]) {
      return `${PERSIAN_TO_LATIN_WORDS[base]}i`;
    }
  }

  let out = '';
  const chars = Array.from(clean);
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const mapped = PERSIAN_CHAR_TO_LATIN[ch];
    if (mapped !== undefined) {
      // Handle leading 'و' as 'v' instead of 'o'
      if (ch === 'و' && i === 0) {
        out += 'v';
      } else if (ch === 'ی' && i === 0) {
        out += 'y';
      } else if (ch === 'ه' && i === chars.length - 1 && i > 1) {
        out += 'eh';
      } else if (ch === 'ع' && i > 0 && i < chars.length - 1) {
        out += 'a';
      } else {
        out += mapped;
      }
    } else if (/[0-9۰-۹٠-٩]/.test(ch)) {
      out += toEnglishDigits(ch);
    } else if (/[-/.,()]/.test(ch)) {
      out += ch;
    }
  }

  if (!out) return '';
  return out.charAt(0).toUpperCase() + out.slice(1);
}

/**
 * Transliterates Persian text (names, places, occupations) into readable Latin script.
 */
export function transliterateFaToEn(text: string | null | undefined): string {
  if (!text) return '';
  const trimmed = String(text).trim();
  if (!trimmed) return '';

  const normalized = normalizePersianToken(trimmed);
  if (PERSIAN_TO_LATIN_WORDS[normalized]) {
    return PERSIAN_TO_LATIN_WORDS[normalized];
  }

  // Replace ZWNJ with space for clean multi-part Latin rendering
  const tokens = normalized.replace(/\u200c/g, ' ').split(/\s+/).filter(Boolean);
  const converted = tokens.map(transliterateTokenToLatin).filter(Boolean);
  return converted.join(' ');
}

/**
 * Converts Persian orthography (ک، ی، گ، پ، چ، ژ) and common family names into standard Arabic script.
 */
export function toArabicScriptName(text: string | null | undefined): string {
  if (!text) return '';
  const trimmed = String(text).trim();
  if (!trimmed) return '';

  const normalized = normalizePersianToken(trimmed);
  if (PERSIAN_TO_ARABIC_WORDS[normalized]) {
    return PERSIAN_TO_ARABIC_WORDS[normalized];
  }

  const tokens = trimmed.split(/\s+/).filter(Boolean);
  const converted = tokens.map((tok) => {
    const normTok = normalizePersianToken(tok);
    if (PERSIAN_TO_ARABIC_WORDS[normTok]) {
      return PERSIAN_TO_ARABIC_WORDS[normTok];
    }
    return tok
      .replace(/ی/g, 'ي')
      .replace(/ک/g, 'ك')
      .replace(/پ/g, 'ب')
      .replace(/چ/g, 'ش')
      .replace(/ژ/g, 'ز')
      .replace(/گ/g, 'ك')
      .replace(/هٔ/g, 'ة');
  });

  return converted.join(' ');
}

export function formatLocalizedDigits(str: string | number | null | undefined, lang: AppLanguage): string {
  if (str === null || str === undefined) return '';
  const raw = String(str);
  if (lang === 'en') {
    return toEnglishDigits(raw);
  }
  if (lang === 'ar') {
    const eng = toEnglishDigits(raw);
    const arabicIndic = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
    return eng.replace(/[0-9]/g, (d) => arabicIndic[parseInt(d, 10)]);
  }
  return toPersianDigits(toEnglishDigits(raw));
}

export function getLocalizedText(text: string | null | undefined, lang: AppLanguage): string {
  if (!text) return '';
  if (lang === 'fa') return String(text);
  if (lang === 'ar') return formatLocalizedDigits(toArabicScriptName(text), 'ar');
  return formatLocalizedDigits(transliterateFaToEn(text), 'en');
}

export interface LocalizedMemberNameOptions {
  isProtectedFemale?: boolean;
  isMaternalOutsideMother?: boolean;
  stripClanWord?: boolean;
}

export function getLocalizedMemberFirstLast(
  member: FamilyMember | null | undefined,
  lang: AppLanguage,
  options?: LocalizedMemberNameOptions
): { firstName: string; lastName: string; isMasked: boolean } {
  if (!member) {
    return { firstName: '', lastName: '', isMasked: false };
  }

  if (options?.isProtectedFemale) {
    if (lang === 'en') {
      return {
        firstName: options.isMaternalOutsideMother ? 'Respected Mother' : 'Respected Lady',
        lastName: '(Protected)',
        isMasked: true,
      };
    }
    if (lang === 'ar') {
      return {
        firstName: options.isMaternalOutsideMother ? 'الوالدة المحترمة' : 'السيدة المحترمة',
        lastName: '(اسم محفوظ)',
        isMasked: true,
      };
    }
    return {
      firstName: options.isMaternalOutsideMother ? 'والده محترمه' : 'بانوی محترمه',
      lastName: '(نام محفوظ)',
      isMasked: true,
    };
  }

  let rawFirst = (member.firstName || (member as any).first_name || '').trim();
  let rawLast = (member.lastName || (member as any).family || (member as any).last_name || '').trim();

  if (options?.stripClanWord) {
    rawFirst = rawFirst.replace(/خاندان\s*/g, '').trim();
    rawLast = rawLast.replace(/خاندان\s*/g, '').trim();
  }

  if (lang === 'en') {
    const first = (member.firstNameEn || '').trim() || transliterateFaToEn(rawFirst);
    const last = (member.lastNameEn || '').trim() || transliterateFaToEn(rawLast);
    return { firstName: first, lastName: last, isMasked: false };
  }

  if (lang === 'ar') {
    const first = (member.firstNameAr || '').trim() || toArabicScriptName(rawFirst);
    const last = (member.lastNameAr || '').trim() || toArabicScriptName(rawLast);
    return { firstName: first, lastName: last, isMasked: false };
  }

  return { firstName: rawFirst, lastName: rawLast, isMasked: false };
}

export function getLocalizedMemberFullName(
  member: FamilyMember | null | undefined,
  lang: AppLanguage,
  options?: LocalizedMemberNameOptions
): string {
  const { firstName, lastName } = getLocalizedMemberFirstLast(member, lang, options);
  return `${firstName} ${lastName}`.trim();
}

const SEARCH_CONNECTOR_WORDS = new Set([
  'فرزند',
  'پسر',
  'دختر',
  'ابن',
  'ابنه',
  'ابنة',
  'بن',
  'بنت',
  'ولد',
  'نوه',
  'son',
  'daughter',
  'child',
  'of',
  'c',
  'o',
]);

export function normalizeSearchText(text: string | null | undefined): string {
  if (!text) return '';
  return toEnglishDigits(String(text))
    .replace(/ي|ى|ئ/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ؤ/g, 'و')
    .replace(/ة/g, 'ه')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[\u200c\u200d]/g, ' ')
    .replace(/[()\[\]«»،,:؛\-_/\\]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function isSessionGenderPrivacyUnlocked(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return sessionStorage.getItem('family_gender_privacy_unlocked') === 'true';
  } catch {
    return false;
  }
}

function getMemberSearchParts(
  member: FamilyMember,
  members?: Record<string, FamilyMember>,
  includeProtectedFemales = false
) {
  const privacyLocked = !includeProtectedFemales && !isSessionGenderPrivacyUnlocked();
  const isLockedFemaleSelf = privacyLocked && member.gender === 'female';

  const firstFaRaw = isLockedFemaleSelf ? '' : (member.firstName || '').trim();
  const lastFaRaw = isLockedFemaleSelf ? '' : (member.lastName || '').trim();
  const firstFa = normalizeSearchText(firstFaRaw);
  const lastFa = normalizeSearchText(lastFaRaw);
  const fullFa = normalizeSearchText(`${firstFaRaw} ${lastFaRaw}`);

  const firstEnRaw = isLockedFemaleSelf
    ? ''
    : (member.firstNameEn || transliterateFaToEn(member.firstName) || '').trim();
  const lastEnRaw = isLockedFemaleSelf
    ? ''
    : (member.lastNameEn || transliterateFaToEn(member.lastName) || '').trim();
  const firstEn = normalizeSearchText(firstEnRaw);
  const lastEn = normalizeSearchText(lastEnRaw);
  const fullEn = normalizeSearchText(`${firstEnRaw} ${lastEnRaw}`);

  const firstArRaw = isLockedFemaleSelf
    ? ''
    : (member.firstNameAr || toArabicScriptName(member.firstName) || '').trim();
  const lastArRaw = isLockedFemaleSelf
    ? ''
    : (member.lastNameAr || toArabicScriptName(member.lastName) || '').trim();
  const firstAr = normalizeSearchText(firstArRaw);
  const lastAr = normalizeSearchText(lastArRaw);
  const fullAr = normalizeSearchText(`${firstArRaw} ${lastArRaw}`);

  const cleanClan = isLockedFemaleSelf ? '' : (member.clan || '').replace(/خاندان\s*/g, '').trim();
  const clanHonorific = isLockedFemaleSelf
    ? ''
    : cleanClan || ((member as any).isSayyid ? (member.gender === 'female' ? 'سیده' : 'سید') : '');
  const clanFa = isLockedFemaleSelf ? '' : normalizeSearchText(member.clan);
  const clanEn = isLockedFemaleSelf ? '' : normalizeSearchText(transliterateFaToEn(member.clan));
  const prefixedFa = clanHonorific ? normalizeSearchText(`${clanHonorific} ${firstFaRaw} ${lastFaRaw}`) : '';
  const prefixedEn = clanHonorific
    ? normalizeSearchText(`${transliterateFaToEn(clanHonorific)} ${firstEnRaw} ${lastEnRaw}`)
    : '';
  const prefixedAr = clanHonorific
    ? normalizeSearchText(`${toArabicScriptName(clanHonorific)} ${firstArRaw} ${lastArRaw}`)
    : '';

  const official = isLockedFemaleSelf ? '' : normalizeSearchText(member.officialName);
  const officialEn = isLockedFemaleSelf ? '' : normalizeSearchText(transliterateFaToEn(member.officialName));
  const occupation = isLockedFemaleSelf ? '' : normalizeSearchText(member.occupation);
  const occupationEn = isLockedFemaleSelf ? '' : normalizeSearchText(transliterateFaToEn(member.occupation));
  const residence = isLockedFemaleSelf ? '' : normalizeSearchText(member.currentResidence || member.birthPlace);
  const birth = isLockedFemaleSelf ? '' : normalizeSearchText(member.birthDate);

  let fatherFullFa = '';
  let fatherFullEn = '';
  let fatherFullAr = '';
  let grandfatherFullFa = '';
  if (!isLockedFemaleSelf && member.fatherId && members?.[member.fatherId]) {
    const f = members[member.fatherId];
    if (!privacyLocked || f.gender !== 'female') {
      fatherFullFa = normalizeSearchText(`${f.firstName || ''} ${f.lastName || ''}`);
      fatherFullEn = normalizeSearchText(
        `${f.firstNameEn || transliterateFaToEn(f.firstName)} ${f.lastNameEn || transliterateFaToEn(f.lastName)}`
      );
      fatherFullAr = normalizeSearchText(
        `${f.firstNameAr || toArabicScriptName(f.firstName)} ${f.lastNameAr || toArabicScriptName(f.lastName)}`
      );
    }
    if (f.fatherId && members?.[f.fatherId]) {
      const gf = members[f.fatherId];
      if (!privacyLocked || gf.gender !== 'female') {
        grandfatherFullFa = normalizeSearchText(`${gf.firstName || ''} ${gf.lastName || ''}`);
      }
    }
  }

  let motherFullFa = '';
  if (!privacyLocked && member.motherId && members?.[member.motherId]) {
    const m = members[member.motherId];
    motherFullFa = normalizeSearchText(`${m.firstName || ''} ${m.lastName || ''}`);
  }

  const combined = [
    prefixedFa || fullFa,
    fullEn,
    prefixedEn,
    fullAr,
    prefixedAr,
    official,
    officialEn,
    clanFa,
    clanEn,
    occupation,
    occupationEn,
    residence,
    birth,
    fatherFullFa,
    fatherFullEn,
    fatherFullAr,
    grandfatherFullFa,
    motherFullFa,
  ]
    .filter(Boolean)
    .join(' ');

  return {
    firstFa,
    lastFa,
    fullFa,
    firstEn,
    fullEn,
    firstAr,
    fullAr,
    prefixedFa,
    prefixedEn,
    prefixedAr,
    official,
    officialEn,
    clanFa,
    clanEn,
    occupation,
    occupationEn,
    residence,
    birth,
    fatherFullFa,
    fatherFullEn,
    fatherFullAr,
    grandfatherFullFa,
    motherFullFa,
    combined,
    combinedCompact: combined.replace(/\s+/g, ''),
  };
}

function getQueryTokens(normQuery: string): string[] {
  const rawTokens = normQuery.split(' ').filter(Boolean);
  if (rawTokens.length <= 1) return rawTokens;
  const meaningful = rawTokens.filter((tok) => !SEARCH_CONNECTOR_WORDS.has(tok));
  return meaningful.length > 0 ? meaningful : rawTokens;
}

/**
 * Matches a search query across original Persian fields AND auto-transliterated English/Arabic names,
 * supporting Arabic/Persian character normalization, ZWNJ tolerance, and multi-word name + father queries.
 */
export function matchesMemberLocalizedQuery(
  member: FamilyMember | null | undefined,
  query: string,
  members?: Record<string, FamilyMember>,
  options?: { includeProtectedFemales?: boolean }
): boolean {
  if (!member || !query || !query.trim()) return false;
  if (!options?.includeProtectedFemales && !isSessionGenderPrivacyUnlocked() && member.gender === 'female') {
    return false;
  }
  const q = normalizeSearchText(query);
  if (!q) return false;

  const p = getMemberSearchParts(member, members, options?.includeProtectedFemales);
  const qCompact = q.replace(/\s+/g, '');

  if (
    p.fullFa.includes(q) ||
    p.fullEn.includes(q) ||
    p.fullAr.includes(q) ||
    (Boolean(p.prefixedFa) && p.prefixedFa.includes(q)) ||
    (Boolean(p.prefixedEn) && p.prefixedEn.includes(q)) ||
    (Boolean(p.prefixedAr) && p.prefixedAr.includes(q)) ||
    (Boolean(p.official) && (p.official.includes(q) || p.officialEn.includes(q))) ||
    (Boolean(p.clanFa) && (p.clanFa.includes(q) || p.clanEn.includes(q))) ||
    (Boolean(p.occupation) && (p.occupation.includes(q) || p.occupationEn.includes(q))) ||
    (Boolean(p.residence) && p.residence.includes(q)) ||
    (Boolean(p.birth) && p.birth.includes(q)) ||
    (Boolean(p.fatherFullFa) &&
      (p.fatherFullFa.includes(q) || p.fatherFullEn.includes(q) || p.fatherFullAr.includes(q))) ||
    (qCompact.length >= 2 && p.combinedCompact.includes(qCompact))
  ) {
    return true;
  }

  const tokens = getQueryTokens(q);
  if (tokens.length > 1) {
    return tokens.every(
      (tok) => p.combined.includes(tok) || (tok.length >= 2 && p.combinedCompact.includes(tok))
    );
  }

  return false;
}

/**
 * Computes a relevance score (higher is better) for sorting search results so exact & prefix matches appear first.
 */
export function scoreMemberSearchMatch(
  member: FamilyMember | null | undefined,
  query: string,
  members?: Record<string, FamilyMember>,
  options?: { includeProtectedFemales?: boolean }
): number {
  if (!member || !query || !query.trim()) return 0;
  if (!options?.includeProtectedFemales && !isSessionGenderPrivacyUnlocked() && member.gender === 'female') {
    return 0;
  }
  const q = normalizeSearchText(query);
  if (!q) return 0;

  const p = getMemberSearchParts(member, members, options?.includeProtectedFemales);
  const qCompact = q.replace(/\s+/g, '');
  const firstTokens = getQueryTokens(q);

  if (
    p.firstFa === q ||
    p.fullFa === q ||
    p.prefixedFa === q ||
    p.firstEn === q ||
    p.fullEn === q ||
    p.firstAr === q ||
    p.fullAr === q
  ) {
    return 120;
  }

  if (
    p.firstFa.startsWith(q) ||
    p.fullFa.startsWith(q) ||
    (p.prefixedFa && p.prefixedFa.startsWith(q)) ||
    p.firstEn.startsWith(q) ||
    p.fullEn.startsWith(q) ||
    p.firstAr.startsWith(q) ||
    p.fullAr.startsWith(q)
  ) {
    return 95;
  }

  if (
    firstTokens.length > 1 &&
    (p.firstFa.startsWith(firstTokens[0]) ||
      p.fullFa.startsWith(firstTokens[0]) ||
      (p.prefixedFa && p.prefixedFa.includes(firstTokens[0]))) &&
    p.fatherFullFa.includes(firstTokens[firstTokens.length - 1])
  ) {
    return 90;
  }

  if (
    p.fullFa.includes(q) ||
    (p.prefixedFa && p.prefixedFa.includes(q)) ||
    p.fullEn.includes(q) ||
    p.fullAr.includes(q) ||
    (qCompact.length >= 2 && p.fullFa.replace(/\s+/g, '').includes(qCompact))
  ) {
    return 75;
  }

  if (
    firstTokens.length > 1 &&
    firstTokens.every((tok) => p.combined.includes(tok) || p.combinedCompact.includes(tok))
  ) {
    return 60;
  }

  if (
    p.fatherFullFa.includes(q) ||
    p.fatherFullEn.includes(q) ||
    p.fatherFullAr.includes(q)
  ) {
    return 40;
  }

  return 20;
}

const KINSHIP_TITLE_MAP: Record<string, { ar: string; en: string }> = {
  'خود شخص': { ar: 'نفس الشخص', en: 'Self' },
  'شروع': { ar: 'البداية', en: 'Start' },
  'مبدأ': { ar: 'البداية', en: 'Start' },
  'جد مشترک': { ar: 'الجد المشترك', en: 'Common Ancestor' },
  'پدر': { ar: 'الأب', en: 'Father' },
  'مادر': { ar: 'الأم', en: 'Mother' },
  'پسر': { ar: 'الابن', en: 'Son' },
  'دختر': { ar: 'الابنة', en: 'Daughter' },
  'برادر': { ar: 'الأخ', en: 'Brother' },
  'خواهر': { ar: 'الأخت', en: 'Sister' },
  'برادر تنی': { ar: 'الأخ الشقيق', en: 'Full Brother' },
  'خواهر تنی': { ar: 'الأخت الشقيقة', en: 'Full Sister' },
  'برادر مادری': { ar: 'الأخ لأم', en: 'Maternal Brother' },
  'خواهر مادری': { ar: 'الأخت لأم', en: 'Maternal Sister' },
  'برادر تنی (پدری و مادری)': { ar: 'الأخ الشقيق (أبوي وأمومي)', en: 'Full Brother (Paternal & Maternal)' },
  'خواهر تنی (پدری و مادری)': { ar: 'الأخت الشقيقة (أبوي وأمومي)', en: 'Full Sister (Paternal & Maternal)' },
  'پدربزرگ': { ar: 'الجد', en: 'Grandfather' },
  'مادربزرگ': { ar: 'الجدة', en: 'Grandmother' },
  'پدرجد': { ar: 'أب الجد', en: 'Great-Grandfather' },
  'مادرجد': { ar: 'أم الجدة', en: 'Great-Grandmother' },
  'نوه (پسر)': { ar: 'الحفيد', en: 'Grandson' },
  'نوه (دختر)': { ar: 'الحفيدة', en: 'Granddaughter' },
  'نتیجه (پسر)': { ar: 'ابن الحفيد', en: 'Great-Grandson' },
  'نتیجه (دختر)': { ar: 'بنت الحفيد', en: 'Great-Granddaughter' },
  'نبیره (پسر)': { ar: 'حفيد الجيل الرابع (ذكر)', en: 'Great-Great-Grandson' },
  'نبیره (دختر)': { ar: 'حفيدة الجيل الرابع (أنثى)', en: 'Great-Great-Granddaughter' },
  'عمو': { ar: 'العم', en: 'Paternal Uncle' },
  'عمه': { ar: 'العمة', en: 'Paternal Aunt' },
  'دایی': { ar: 'الخال', en: 'Maternal Uncle' },
  'خاله': { ar: 'الخالة', en: 'Maternal Aunt' },
  'پسرعمو': { ar: 'ابن العم', en: 'Paternal Cousin (Male)' },
  'دخترعمو': { ar: 'بنت العم', en: 'Paternal Cousin (Female)' },
  'پسرعمه': { ar: 'ابن العمة', en: 'Paternal Aunt’s Son' },
  'دخترعمه': { ar: 'بنت العمة', en: 'Paternal Aunt’s Daughter' },
  'پسردایی': { ar: 'ابن الخال', en: 'Maternal Cousin (Male)' },
  'دختردایی': { ar: 'بنت الخال', en: 'Maternal Cousin (Female)' },
  'پسرخاله': { ar: 'ابن الخالة', en: 'Maternal Aunt’s Son' },
  'دخترخاله': { ar: 'بنت الخالة', en: 'Maternal Aunt’s Daughter' },
  'همسر': { ar: 'الزوج / الزوجة', en: 'Spouse' },
  'همسر قبلی': { ar: 'الزوج / الزوجة السابق', en: 'Previous Spouse' },
  'همسر فعلی': { ar: 'الزوج / الزوجة الحالي', en: 'Current Spouse' },
  'همسر سابق': { ar: 'الزوج / الزوجة السابق', en: 'Former Spouse' },
  'همسر (زن)': { ar: 'الزوجة', en: 'Wife' },
  'همسر (شوهر)': { ar: 'الزوج', en: 'Husband' },
  'همسر قبلی (متارکه / طلاق‌گرفته)': { ar: 'الزوجة السابقة (مطلقة)', en: 'Previous Wife (Divorced)' },
  'همسر قبلی (شوهر قبلی)': { ar: 'الزوج السابق', en: 'Previous Husband' },
  'همسر قبلی (مرحوم)': { ar: 'الزوج / الزوجة السابق (متوفى)', en: 'Previous Spouse (Deceased)' },
  'همسر سابق (متارکه / طلاق‌گرفته)': { ar: 'الزوجة السابقة', en: 'Former Wife' },
  'همسر سابق (شوهر سابق)': { ar: 'الزوج السابق', en: 'Former Husband' },
  'برادرزاده (پسر)': { ar: 'ابن الأخ', en: 'Nephew (Brother’s Son)' },
  'برادرزاده (دختر)': { ar: 'بنت الأخ', en: 'Niece (Brother’s Daughter)' },
  'خواهرزاده (پسر)': { ar: 'ابن الأخت', en: 'Nephew (Sister’s Son)' },
  'خواهرزاده (دختر)': { ar: 'بنت الأخت', en: 'Niece (Sister’s Daughter)' },
  'باجناق (همسر خواهر همسر)': { ar: 'العديل (زوج أخت الزوجة)', en: 'Co-Brother-in-Law' },
  'جاری (همسر برادر همسر)': { ar: 'السلفة (زوجة أخ الزوج)', en: 'Co-Sister-in-Law' },
  'نسبت مستقیم': { ar: 'قرابة مباشرة', en: 'Direct Lineage' },
  'خویشاوندی نزدیک': { ar: 'قرابة قريبة', en: 'Close Kinship' },
  'خویشاوندی دور': { ar: 'قرابة بعيدة', en: 'Extended Kinship' },
  'سببی (از ازدواج)': { ar: 'بالمصاهرة (عن طريق الزواج)', en: 'By Marriage (Affinal)' },
  'نامشخص': { ar: 'غير محدد', en: 'Unspecified' },
  'نسبت دور یا غریبه': { ar: 'قرابة بعيدة أو غير مسجلة', en: 'Distant or Unlinked' },
};

/**
 * Translates calculated Persian kinship titles & step labels cleanly for Arabic & English speakers.
 */
export function translateKinshipLabel(rawFa: string | null | undefined, lang: AppLanguage): string {
  if (!rawFa) return '';
  if (lang === 'fa') return rawFa;

  const trimmed = rawFa.trim();
  if (KINSHIP_TITLE_MAP[trimmed]) {
    return KINSHIP_TITLE_MAP[trimmed][lang];
  }

  // Handle compound titles joined by " • "
  if (trimmed.includes(' • ')) {
    return trimmed
      .split(' • ')
      .map((part) => translateKinshipLabel(part, lang))
      .join(' • ');
  }

  // Strip trailing " (پدری)" or " (مادری)" and translate suffix
  let suffix = '';
  let core = trimmed;
  if (core.endsWith('(پدری)')) {
    core = core.replace(/\s*\(پدری\)$/, '').trim();
    suffix = lang === 'ar' ? ' (أبوي)' : ' (Paternal)';
  } else if (core.endsWith('(مادری)')) {
    core = core.replace(/\s*\(مادری\)$/, '').trim();
    suffix = lang === 'ar' ? ' (أمومي)' : ' (Maternal)';
  }

  if (KINSHIP_TITLE_MAP[core]) {
    return `${KINSHIP_TITLE_MAP[core][lang]}${suffix}`;
  }

  // Handle patterns like "جد نسل ۵ام"
  const genAncestorMatch = core.match(/^جد نسل\s+([۰-۹0-9]+)ام$/);
  if (genAncestorMatch) {
    const genNum = formatLocalizedDigits(genAncestorMatch[1], lang);
    return lang === 'ar' ? `جد الجيل ${genNum}${suffix}` : `Generation ${genNum} Ancestor${suffix}`;
  }

  // Handle patterns like "خویشاوند هم‌تبار (آقا) از نسل X"
  if (core.startsWith('خویشاوند هم‌تبار')) {
    return lang === 'ar' ? `قريب من نفس النسب${suffix}` : `Shared-Lineage Relative${suffix}`;
  }

  // Handle chain phrases like "پسرِ برادرزاده" or affinal chain "همسرِ عمو"
  const compoundParts: Array<[RegExp, { ar: string; en: string }]> = [
    [/^پسرِ\s+/g, { ar: 'ابن ', en: 'Son of ' }],
    [/^دخترِ\s+/g, { ar: 'بنت ', en: 'Daughter of ' }],
    [/^همسرِ\s+/g, { ar: 'زوج/زوجة ', en: 'Spouse of ' }],
    [/^همسر قبلیِ\s+/g, { ar: 'زوج/زوجة سابق لـ ', en: 'Previous Spouse of ' }],
    [/^همسر سابقِ\s+/g, { ar: 'زوج/زوجة سابق لـ ', en: 'Former Spouse of ' }],
  ];
  for (const [rx, tr] of compoundParts) {
    if (rx.test(core)) {
      const rest = core.replace(rx, '').trim();
      const restTranslated = translateKinshipLabel(rest, lang);
      return `${tr[lang]}${restTranslated}${suffix}`;
    }
  }

  return lang === 'ar' ? `${toArabicScriptName(core)}${suffix}` : `${transliterateFaToEn(core)}${suffix}`;
}
