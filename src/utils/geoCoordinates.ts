/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface GeoLocationResult {
  lat: number;
  lng: number;
  province: string;
  country?: string;
  isInternational: boolean;
}

// Comprehensive registry of coordinates for Iranian, Persian Gulf, Regional & International Locations
export const WORLD_GEO_REGISTRY: Record<string, GeoLocationResult> = {
  // --- فارس و زادگاه اصلی خاندان و روستاهای همجوار ---
  'کاریان': { lat: 28.1497, lng: 53.5397, province: 'فارس (منشأ اصلی خاندان)', country: 'ایران', isInternational: false },
  'کاریان کهن': { lat: 28.1497, lng: 53.5397, province: 'فارس (منشأ اصلی خاندان)', country: 'ایران', isInternational: false },
  'هود': { lat: 27.9625, lng: 53.6678, province: 'فارس (اوز/بیدشهر)', country: 'ایران', isInternational: false },
  'هرم': { lat: 28.0200, lng: 53.6322, province: 'فارس (جویم/هرم)', country: 'ایران', isInternational: false },
  'بلغان': { lat: 28.1522, lng: 53.5981, province: 'فارس (جویم/هرم)', country: 'ایران', isInternational: false },
  'بیدشهر': { lat: 27.9817, lng: 53.7411, province: 'فارس (اوز/بیدشهر)', country: 'ایران', isInternational: false },
  'کهنه': { lat: 27.8500, lng: 54.0833, province: 'فارس (اوز)', country: 'ایران', isInternational: false },
  'کوره': { lat: 27.9469, lng: 53.6397, province: 'فارس (اوز)', country: 'ایران', isInternational: false },
  'گلار': { lat: 27.9333, lng: 53.6000, province: 'فارس (اوز)', country: 'ایران', isInternational: false },
  'فیشور': { lat: 27.8978, lng: 53.6844, province: 'فارس (اوز)', country: 'ایران', isInternational: false },
  'محلچه': { lat: 27.7889, lng: 53.6889, province: 'فارس (اوز)', country: 'ایران', isInternational: false },
  'بیغرد': { lat: 27.8667, lng: 53.4833, province: 'فارس (خنج)', country: 'ایران', isInternational: false },
  'سده': { lat: 27.9333, lng: 53.4000, province: 'فارس (خنج)', country: 'ایران', isInternational: false },
  'چاه‌طوس': { lat: 27.9000, lng: 53.3500, province: 'فارس (خنج)', country: 'ایران', isInternational: false },
  'چاه طوس': { lat: 27.9000, lng: 53.3500, province: 'فارس (خنج)', country: 'ایران', isInternational: false },
  'خنج': { lat: 27.8833, lng: 53.4333, province: 'فارس', country: 'ایران', isInternational: false },
  'اوز': { lat: 27.7608, lng: 54.0083, province: 'فارس', country: 'ایران', isInternational: false },
  'گراش': { lat: 27.6653, lng: 54.1372, province: 'فارس', country: 'ایران', isInternational: false },
  'لار': { lat: 27.6833, lng: 54.3167, province: 'فارس', country: 'ایران', isInternational: false },
  'لارستان': { lat: 27.6833, lng: 54.3167, province: 'فارس', country: 'ایران', isInternational: false },
  'خور': { lat: 27.6444, lng: 54.3417, province: 'فارس (لارستان)', country: 'ایران', isInternational: false },
  'لطیفی': { lat: 27.6778, lng: 54.3667, province: 'فارس (لارستان)', country: 'ایران', isInternational: false },
  'جویم': { lat: 28.0833, lng: 53.9833, province: 'فارس', country: 'ایران', isInternational: false },
  'بنارویه': { lat: 28.0167, lng: 54.3000, province: 'فارس (لارستان)', country: 'ایران', isInternational: false },
  'صحرای باغ': { lat: 27.4167, lng: 54.2500, province: 'فارس (لارستان)', country: 'ایران', isInternational: false },
  'عمادده': { lat: 27.4417, lng: 54.0833, province: 'فارس (لارستان)', country: 'ایران', isInternational: false },
  'بیرم': { lat: 27.4278, lng: 53.5139, province: 'فارس (لارستان)', country: 'ایران', isInternational: false },
  'چاه‌ورز': { lat: 27.4333, lng: 53.4333, province: 'فارس (لامرد)', country: 'ایران', isInternational: false },
  'چاه ورز': { lat: 27.4333, lng: 53.4333, province: 'فارس (لامرد)', country: 'ایران', isInternational: false },
  'اشکنان': { lat: 27.2417, lng: 53.6333, province: 'فارس (لامرد)', country: 'ایران', isInternational: false },
  'اهل': { lat: 27.2306, lng: 53.7111, province: 'فارس (لامرد)', country: 'ایران', isInternational: false },
  'کال': { lat: 27.2111, lng: 53.7667, province: 'فارس (لامرد)', country: 'ایران', isInternational: false },
  'علامرودشت': { lat: 27.6167, lng: 53.0333, province: 'فارس (لامرد)', country: 'ایران', isInternational: false },
  'لامرد': { lat: 27.3339, lng: 53.1789, province: 'فارس', country: 'ایران', isInternational: false },
  'مهر': { lat: 27.5544, lng: 52.8833, province: 'فارس', country: 'ایران', isInternational: false },
  'خوزی': { lat: 27.4500, lng: 52.9833, province: 'فارس (مهر)', country: 'ایران', isInternational: false },
  'وراوی': { lat: 27.5000, lng: 52.9667, province: 'فارس (مهر)', country: 'ایران', isInternational: false },
  'گله‌دار': { lat: 27.6833, lng: 52.6500, province: 'فارس (مهر)', country: 'ایران', isInternational: false },
  'گله دار': { lat: 27.6833, lng: 52.6500, province: 'فارس (مهر)', country: 'ایران', isInternational: false },
  'اسیر': { lat: 27.7167, lng: 52.6167, province: 'فارس (مهر)', country: 'ایران', isInternational: false },

  // --- سایر شهرهای استان فارس ---
  'شیراز': { lat: 29.5926, lng: 52.5836, province: 'فارس', country: 'ایران', isInternational: false },
  'جهرم': { lat: 28.5000, lng: 53.5600, province: 'فارس', country: 'ایران', isInternational: false },
  'فسا': { lat: 28.9383, lng: 53.6481, province: 'فارس', country: 'ایران', isInternational: false },
  'فیروزآباد': { lat: 28.8438, lng: 52.5707, province: 'فارس', country: 'ایران', isInternational: false },
  'داراب': { lat: 28.7519, lng: 54.5444, province: 'فارس', country: 'ایران', isInternational: false },
  'مرودشت': { lat: 29.8742, lng: 52.8025, province: 'فارس', country: 'ایران', isInternational: false },
  'کازرون': { lat: 29.6195, lng: 51.6541, province: 'فارس', country: 'ایران', isInternational: false },
  'زرین‌دشت': { lat: 28.3500, lng: 54.4167, province: 'فارس', country: 'ایران', isInternational: false },
  'حاجی‌آباد زرین‌دشت': { lat: 28.3500, lng: 54.4167, province: 'فارس', country: 'ایران', isInternational: false },
  'شهرپیر': { lat: 28.3833, lng: 54.4667, province: 'فارس (زرین‌دشت)', country: 'ایران', isInternational: false },
  'استهبان': { lat: 29.1264, lng: 54.0419, province: 'فارس', country: 'ایران', isInternational: false },
  'نی‌ریز': { lat: 29.1986, lng: 54.3278, province: 'فارس', country: 'ایران', isInternational: false },
  'نی ریز': { lat: 29.1986, lng: 54.3278, province: 'فارس', country: 'ایران', isInternational: false },
  'ارسنجان': { lat: 29.9142, lng: 53.3083, province: 'فارس', country: 'ایران', isInternational: false },
  'اقلید': { lat: 30.8983, lng: 52.6892, province: 'فارس', country: 'ایران', isInternational: false },
  'آباده': { lat: 31.1608, lng: 52.6506, province: 'فارس', country: 'ایران', isInternational: false },
  'سپیدان': { lat: 30.2608, lng: 51.9842, province: 'فارس', country: 'ایران', isInternational: false },
  'اردکان فارس': { lat: 30.2608, lng: 51.9842, province: 'فارس', country: 'ایران', isInternational: false },
  'سروستان': { lat: 29.2742, lng: 53.2208, province: 'فارس', country: 'ایران', isInternational: false },
  'کوار': { lat: 29.2047, lng: 52.6894, province: 'فارس', country: 'ایران', isInternational: false },
  'قیر و کارزین': { lat: 28.4833, lng: 53.0333, province: 'فارس', country: 'ایران', isInternational: false },
  'قیر': { lat: 28.4833, lng: 53.0333, province: 'فارس', country: 'ایران', isInternational: false },
  'کارزین': { lat: 28.4333, lng: 53.0667, province: 'فارس', country: 'ایران', isInternational: false },
  'فراشبند': { lat: 28.8714, lng: 52.0911, province: 'فارس', country: 'ایران', isInternational: false },
  'ممسنی': { lat: 30.1136, lng: 51.5217, province: 'فارس', country: 'ایران', isInternational: false },
  'نورآباد ممسنی': { lat: 30.1136, lng: 51.5217, province: 'فارس', country: 'ایران', isInternational: false },
  'قائمیه': { lat: 29.6833, lng: 51.6833, province: 'فارس (کوه‌چنار)', country: 'ایران', isInternational: false },
  'کوه‌چنار': { lat: 29.6833, lng: 51.6833, province: 'فارس', country: 'ایران', isInternational: false },
  'بیضا': { lat: 29.9833, lng: 52.4167, province: 'فارس', country: 'ایران', isInternational: false },
  'زرقان': { lat: 29.7719, lng: 52.7169, province: 'فارس', country: 'ایران', isInternational: false },
  'صفاشهر': { lat: 30.6139, lng: 53.1958, province: 'فارس (خرم‌بید)', country: 'ایران', isInternational: false },
  'خرم‌بید': { lat: 30.6139, lng: 53.1958, province: 'فارس', country: 'ایران', isInternational: false },
  'پاسارگاد': { lat: 30.1983, lng: 53.1764, province: 'فارس', country: 'ایران', isInternational: false },
  'خرامه': { lat: 29.5000, lng: 53.3167, province: 'فارس', country: 'ایران', isInternational: false },
  'خفر': { lat: 28.9833, lng: 53.2167, province: 'فارس', country: 'ایران', isInternational: false },
  'میمند': { lat: 28.8697, lng: 52.7558, province: 'فارس (فیروزآباد)', country: 'ایران', isInternational: false },
  'خشت': { lat: 29.5667, lng: 51.3500, province: 'فارس (کازرون)', country: 'ایران', isInternational: false },
  'کنارتخته': { lat: 29.5333, lng: 51.3833, province: 'فارس (کازرون)', country: 'ایران', isInternational: false },

  // --- هرمزگان و خلیج فارس ایران ---
  'بستک': { lat: 27.1989, lng: 54.3667, province: 'هرمزگان', country: 'ایران', isInternational: false },
  'جناح': { lat: 27.1167, lng: 54.2833, province: 'هرمزگان (بستک)', country: 'ایران', isInternational: false },
  'کوخرد': { lat: 27.0500, lng: 54.4833, province: 'هرمزگان (بستک)', country: 'ایران', isInternational: false },
  'هرنگ': { lat: 27.0833, lng: 54.5500, province: 'هرمزگان (بستک)', country: 'ایران', isInternational: false },
  'هنگویه': { lat: 27.1333, lng: 54.1167, province: 'هرمزگان (بستک)', country: 'ایران', isInternational: false },
  'کمشک': { lat: 27.1833, lng: 53.9500, province: 'هرمزگان (بستک)', country: 'ایران', isInternational: false },
  'گچویه': { lat: 27.1500, lng: 54.1833, province: 'هرمزگان (بستک)', country: 'ایران', isInternational: false },
  'مغدان': { lat: 27.1000, lng: 54.3000, province: 'هرمزگان (بستک)', country: 'ایران', isInternational: false },
  'بندر لنگه': { lat: 26.5578, lng: 54.8806, province: 'هرمزگان', country: 'ایران', isInternational: false },
  'بندرلنگه': { lat: 26.5578, lng: 54.8806, province: 'هرمزگان', country: 'ایران', isInternational: false },
  'بندر کنگ': { lat: 26.6000, lng: 54.9167, province: 'هرمزگان (بندر لنگه)', country: 'ایران', isInternational: false },
  'بندرکنگ': { lat: 26.6000, lng: 54.9167, province: 'هرمزگان (بندر لنگه)', country: 'ایران', isInternational: false },
  'بندر چارک': { lat: 26.7333, lng: 54.2667, province: 'هرمزگان (بندرلنگه)', country: 'ایران', isInternational: false },
  'چارک': { lat: 26.7333, lng: 54.2667, province: 'هرمزگان (بندرلنگه)', country: 'ایران', isInternational: false },
  'پارسیان': { lat: 27.2611, lng: 53.0489, province: 'هرمزگان', country: 'ایران', isInternational: false },
  'گاوبندی': { lat: 27.2611, lng: 53.0489, province: 'هرمزگان', country: 'ایران', isInternational: false },
  'کوشکنار': { lat: 27.2000, lng: 52.9333, province: 'هرمزگان (پارسیان)', country: 'ایران', isInternational: false },
  'بوچیر': { lat: 27.1333, lng: 53.3333, province: 'هرمزگان (پارسیان)', country: 'ایران', isInternational: false },
  'دشتی': { lat: 27.2500, lng: 53.0167, province: 'هرمزگان (پارسیان)', country: 'ایران', isInternational: false },
  'فومستان': { lat: 27.2667, lng: 53.0833, province: 'هرمزگان (پارسیان)', country: 'ایران', isInternational: false },
  'بهده': { lat: 27.2167, lng: 53.4167, province: 'هرمزگان (پارسیان)', country: 'ایران', isInternational: false },
  'بندر خمیر': { lat: 26.9508, lng: 55.5847, province: 'هرمزگان', country: 'ایران', isInternational: false },
  'بندرخمیر': { lat: 26.9508, lng: 55.5847, province: 'هرمزگان', country: 'ایران', isInternational: false },
  'رویدر': { lat: 27.2500, lng: 55.4167, province: 'هرمزگان (بندر خمیر)', country: 'ایران', isInternational: false },
  'بندرعباس': { lat: 27.1833, lng: 56.2667, province: 'هرمزگان', country: 'ایران', isInternational: false },
  'بندر عباس': { lat: 27.1833, lng: 56.2667, province: 'هرمزگان', country: 'ایران', isInternational: false },
  'قشم': { lat: 26.9581, lng: 56.2719, province: 'هرمزگان', country: 'ایران', isInternational: false },
  'لافت': { lat: 26.9000, lng: 55.7667, province: 'هرمزگان (قشم)', country: 'ایران', isInternational: false },
  'درگهان': { lat: 26.9333, lng: 56.0667, province: 'هرمزگان (قشم)', country: 'ایران', isInternational: false },
  'سوزا': { lat: 26.7833, lng: 56.0667, province: 'هرمزگان (قشم)', country: 'ایران', isInternational: false },
  'کیش': { lat: 26.5325, lng: 53.9789, province: 'هرمزگان', country: 'ایران', isInternational: false },
  'هرمز': { lat: 27.0583, lng: 56.4583, province: 'هرمزگان', country: 'ایران', isInternational: false },
  'میناب': { lat: 27.1467, lng: 57.0801, province: 'هرمزگان', country: 'ایران', isInternational: false },
  'رودان': { lat: 27.4417, lng: 57.1917, province: 'هرمزگان', country: 'ایران', isInternational: false },
  'جاسک': { lat: 25.6561, lng: 57.7744, province: 'هرمزگان', country: 'ایران', isInternational: false },
  'سیریک': { lat: 26.5167, lng: 57.1000, province: 'هرمزگان', country: 'ایران', isInternational: false },
  'فین': { lat: 27.6333, lng: 55.9000, province: 'هرمزگان', country: 'ایران', isInternational: false },
  'ابوموسی': { lat: 25.8750, lng: 55.0333, province: 'هرمزگان', country: 'ایران', isInternational: false },

  // --- بوشهر و کرانه خلیج فارس ---
  'بوشهر': { lat: 28.9234, lng: 50.8385, province: 'بوشهر', country: 'ایران', isInternational: false },
  'عسلویه': { lat: 27.4761, lng: 52.6078, province: 'بوشهر', country: 'ایران', isInternational: false },
  'نخل تقی': { lat: 27.5000, lng: 52.5833, province: 'بوشهر (عسلویه)', country: 'ایران', isInternational: false },
  'چاه‌مبارک': { lat: 27.4167, lng: 52.6833, province: 'بوشهر (عسلویه)', country: 'ایران', isInternational: false },
  'کنگان': { lat: 27.8339, lng: 52.0694, province: 'بوشهر', country: 'ایران', isInternational: false },
  'بنک': { lat: 27.8833, lng: 52.0000, province: 'بوشهر (کنگان)', country: 'ایران', isInternational: false },
  'دیر': { lat: 27.8500, lng: 51.9333, province: 'بوشهر', country: 'ایران', isInternational: false },
  'بردستان': { lat: 27.8667, lng: 51.9500, province: 'بوشهر (دیر)', country: 'ایران', isInternational: false },
  'آبدان': { lat: 28.0333, lng: 51.7833, province: 'بوشهر (دیر)', country: 'ایران', isInternational: false },
  'بردخون': { lat: 28.0667, lng: 51.4833, province: 'بوشهر (دیر)', country: 'ایران', isInternational: false },
  'جم': { lat: 27.8278, lng: 52.3278, province: 'بوشهر', country: 'ایران', isInternational: false },
  'ریز': { lat: 28.0000, lng: 52.1333, province: 'بوشهر (جم)', country: 'ایران', isInternational: false },
  'خورموج': { lat: 28.6542, lng: 51.3800, province: 'بوشهر (دشتی)', country: 'ایران', isInternational: false },
  'کاکی': { lat: 28.3333, lng: 51.5333, province: 'بوشهر (دشتی)', country: 'ایران', isInternational: false },
  'اهرم': { lat: 28.8833, lng: 51.2750, province: 'بوشهر (تنگستان)', country: 'ایران', isInternational: false },
  'دلوار': { lat: 28.7500, lng: 51.0667, province: 'بوشهر (تنگستان)', country: 'ایران', isInternational: false },
  'برازجان': { lat: 29.2667, lng: 51.2167, province: 'بوشهر', country: 'ایران', isInternational: false },
  'سعدآباد': { lat: 29.3833, lng: 51.1333, province: 'بوشهر (دشتستان)', country: 'ایران', isInternational: false },
  'آبپخش': { lat: 29.3500, lng: 51.0667, province: 'بوشهر (دشتستان)', country: 'ایران', isInternational: false },
  'وحدتیه': { lat: 29.5000, lng: 51.2333, province: 'بوشهر (دشتستان)', country: 'ایران', isInternational: false },
  'شبانکاره': { lat: 29.4667, lng: 50.9833, province: 'بوشهر (دشتستان)', country: 'ایران', isInternational: false },
  'دالکی': { lat: 29.4333, lng: 51.2833, province: 'بوشهر (دشتستان)', country: 'ایران', isInternational: false },
  'گناوه': { lat: 29.5792, lng: 50.5178, province: 'بوشهر', country: 'ایران', isInternational: false },
  'دیلم': { lat: 30.0542, lng: 50.1589, province: 'بوشهر', country: 'ایران', isInternational: false },
  'ریگ': { lat: 29.8500, lng: 50.4833, province: 'بوشهر', country: 'ایران', isInternational: false },
  'خارگ': { lat: 29.2583, lng: 50.3167, province: 'بوشهر', country: 'ایران', isInternational: false },
  'جزیره خارگ': { lat: 29.2583, lng: 50.3167, province: 'بوشهر', country: 'ایران', isInternational: false },

  // --- سایر کلانشهرهای ایران ---
  'تهران': { lat: 35.6892, lng: 51.3890, province: 'تهران', country: 'ایران', isInternational: false },
  'اصفهان': { lat: 32.6546, lng: 51.6680, province: 'اصفهان', country: 'ایران', isInternational: false },
  'مشهد': { lat: 36.2972, lng: 59.6064, province: 'خراسان رضوی', country: 'ایران', isInternational: false },
  'قم': { lat: 34.6401, lng: 50.8764, province: 'قم', country: 'ایران', isInternational: false },
  'تبریز': { lat: 38.0800, lng: 46.2919, province: 'آذربایجان شرقی', country: 'ایران', isInternational: false },
  'کرج': { lat: 35.8400, lng: 50.9391, province: 'البرز', country: 'ایران', isInternational: false },
  'اهواز': { lat: 31.3183, lng: 48.6706, province: 'خوزستان', country: 'ایران', isInternational: false },
  'آبادان': { lat: 30.3392, lng: 48.3043, province: 'خوزستان', country: 'ایران', isInternational: false },
  'کرمانشاه': { lat: 34.3142, lng: 47.0650, province: 'کرمانشاه', country: 'ایران', isInternational: false },
  'رشت': { lat: 37.2808, lng: 49.5832, province: 'گیلان', country: 'ایران', isInternational: false },
  'ارومیه': { lat: 37.5527, lng: 45.0761, province: 'آذربایجان غربی', country: 'ایران', isInternational: false },
  'زاهدان': { lat: 29.4963, lng: 60.8629, province: 'سیستان و بلوچستان', country: 'ایران', isInternational: false },
  'کرمان': { lat: 30.2839, lng: 57.0834, province: 'کرمان', country: 'ایران', isInternational: false },
  'اراک': { lat: 34.0954, lng: 49.7013, province: 'مرکزی', country: 'ایران', isInternational: false },
  'همدان': { lat: 34.7983, lng: 48.5148, province: 'همدان', country: 'ایران', isInternational: false },
  'یزد': { lat: 31.8974, lng: 54.3569, province: 'یزد', country: 'ایران', isInternational: false },
  'اردبیل': { lat: 38.2498, lng: 48.2933, province: 'اردبیل', country: 'ایران', isInternational: false },
  'گرگان': { lat: 36.8427, lng: 54.4439, province: 'گلستان', country: 'ایران', isInternational: false },
  'ساری': { lat: 36.5659, lng: 53.0586, province: 'مازندران', country: 'ایران', isInternational: false },
  'قزوین': { lat: 36.2688, lng: 50.0041, province: 'قزوین', country: 'ایران', isInternational: false },
  'زنجان': { lat: 36.6736, lng: 48.4787, province: 'زنجان', country: 'ایران', isInternational: false },
  'سنندج': { lat: 35.3219, lng: 46.9862, province: 'کردستان', country: 'ایران', isInternational: false },
  'خرم‌آباد': { lat: 33.4878, lng: 48.3558, province: 'لرستان', country: 'ایران', isInternational: false },
  'ایلام': { lat: 33.6374, lng: 46.4227, province: 'ایلام', country: 'ایران', isInternational: false },
  'یاسوج': { lat: 30.6684, lng: 51.5876, province: 'کهگیلویه و بویراحمد', country: 'ایران', isInternational: false },
  'شهرکرد': { lat: 32.3256, lng: 50.8644, province: 'چهارمحال و بختیاری', country: 'ایران', isInternational: false },
  'سمنان': { lat: 35.5729, lng: 53.3971, province: 'سمنان', country: 'ایران', isInternational: false },
  'بجنورد': { lat: 37.4747, lng: 57.3290, province: 'خراسان شمالی', country: 'ایران', isInternational: false },
  'بیرجند': { lat: 32.8663, lng: 59.2211, province: 'خراسان جنوبی', country: 'ایران', isInternational: false },

  // --- سایر شهرهای مهم و مراکز جمعیتی ایران ---
  'کاشان': { lat: 33.9850, lng: 51.4100, province: 'اصفهان', country: 'ایران', isInternational: false },
  'نجف‌آباد': { lat: 32.6342, lng: 51.3667, province: 'اصفهان', country: 'ایران', isInternational: false },
  'خمینی‌شهر': { lat: 32.7000, lng: 51.5211, province: 'اصفهان', country: 'ایران', isInternational: false },
  'شاهین‌شهر': { lat: 32.8639, lng: 51.5542, province: 'اصفهان', country: 'ایران', isInternational: false },
  'زرین‌شهر': { lat: 32.3900, lng: 51.3767, province: 'اصفهان', country: 'ایران', isInternational: false },
  'مبارکه': { lat: 32.3486, lng: 51.5042, province: 'اصفهان', country: 'ایران', isInternational: false },
  'شهرضا': { lat: 31.9956, lng: 51.8689, province: 'اصفهان', country: 'ایران', isInternational: false },
  'سمیرم': { lat: 31.4147, lng: 51.5694, province: 'اصفهان', country: 'ایران', isInternational: false },
  'نایین': { lat: 32.8600, lng: 53.0878, province: 'اصفهان', country: 'ایران', isInternational: false },
  'نطنز': { lat: 33.5133, lng: 51.9167, province: 'اصفهان', country: 'ایران', isInternational: false },
  'گلپایگان': { lat: 33.4536, lng: 50.2883, province: 'اصفهان', country: 'ایران', isInternational: false },
  'خوانسار': { lat: 33.2206, lng: 50.3150, province: 'اصفهان', country: 'ایران', isInternational: false },
  'نیشابور': { lat: 36.2133, lng: 58.7958, province: 'خراسان رضوی', country: 'ایران', isInternational: false },
  'سبزوار': { lat: 36.2125, lng: 57.6764, province: 'خراسان رضوی', country: 'ایران', isInternational: false },
  'تربت حیدریه': { lat: 35.2740, lng: 59.2195, province: 'خراسان رضوی', country: 'ایران', isInternational: false },
  'قوچان': { lat: 37.1060, lng: 58.5095, province: 'خراسان رضوی', country: 'ایران', isInternational: false },
  'بروجرد': { lat: 33.8972, lng: 48.7514, province: 'لرستان', country: 'ایران', isInternational: false },
  'الیگودرز': { lat: 33.4006, lng: 49.6950, province: 'لرستان', country: 'ایران', isInternational: false },
  'دورود': { lat: 33.4933, lng: 49.0750, province: 'لرستان', country: 'ایران', isInternational: false },
  'سیرجان': { lat: 29.4520, lng: 55.6814, province: 'کرمان', country: 'ایران', isInternational: false },
  'رفسنجان': { lat: 30.4067, lng: 55.9939, province: 'کرمان', country: 'ایران', isInternational: false },
  'جیرفت': { lat: 28.6781, lng: 57.7406, province: 'کرمان', country: 'ایران', isInternational: false },
  'بم': { lat: 29.1060, lng: 58.3570, province: 'کرمان', country: 'ایران', isInternational: false },
  'دزفول': { lat: 32.3811, lng: 48.4058, province: 'خوزستان', country: 'ایران', isInternational: false },
  'خرمشهر': { lat: 30.4397, lng: 48.1814, province: 'خوزستان', country: 'ایران', isInternational: false },
  'بهبهان': { lat: 30.5959, lng: 50.2417, province: 'خوزستان', country: 'ایران', isInternational: false },
  'ماهشهر': { lat: 30.5589, lng: 49.1981, province: 'خوزستان', country: 'ایران', isInternational: false },
  'شوش': { lat: 32.1942, lng: 48.2436, province: 'خوزستان', country: 'ایران', isInternational: false },
  'شوشتر': { lat: 32.0456, lng: 48.8567, province: 'خوزستان', country: 'ایران', isInternational: false },
  'ایذه': { lat: 31.8333, lng: 49.8667, province: 'خوزستان', country: 'ایران', isInternational: false },
  'مسجدسلیمان': { lat: 31.9364, lng: 49.3039, province: 'خوزستان', country: 'ایران', isInternational: false },
  'آمل': { lat: 36.4674, lng: 52.3507, province: 'مازندران', country: 'ایران', isInternational: false },
  'بابل': { lat: 36.5513, lng: 52.6789, province: 'مازندران', country: 'ایران', isInternational: false },
  'قائم‌شهر': { lat: 36.4633, lng: 52.8597, province: 'مازندران', country: 'ایران', isInternational: false },
  'قائم شهر': { lat: 36.4633, lng: 52.8597, province: 'مازندران', country: 'ایران', isInternational: false },
  'بهشهر': { lat: 36.6922, lng: 53.5519, province: 'مازندران', country: 'ایران', isInternational: false },
  'تنکابن': { lat: 36.8164, lng: 50.8738, province: 'مازندران', country: 'ایران', isInternational: false },
  'شهسوار': { lat: 36.8164, lng: 50.8738, province: 'مازندران', country: 'ایران', isInternational: false },
  'چالوس': { lat: 36.6550, lng: 51.4206, province: 'مازندران', country: 'ایران', isInternational: false },
  'نوشهر': { lat: 36.6492, lng: 51.4961, province: 'مازندران', country: 'ایران', isInternational: false },
  'رامسر': { lat: 36.9175, lng: 50.6694, province: 'مازندران', country: 'ایران', isInternational: false },
  'لاهیجان': { lat: 37.2072, lng: 50.0033, province: 'گیلان', country: 'ایران', isInternational: false },
  'انزلی': { lat: 37.4728, lng: 49.4622, province: 'گیلان', country: 'ایران', isInternational: false },
  'بندر انزلی': { lat: 37.4728, lng: 49.4622, province: 'گیلان', country: 'ایران', isInternational: false },
  'لنگرود': { lat: 37.1970, lng: 50.1536, province: 'گیلان', country: 'ایران', isInternational: false },
  'تالش': { lat: 37.7992, lng: 48.9056, province: 'گیلان', country: 'ایران', isInternational: false },
  'فومن': { lat: 37.2239, lng: 49.3122, province: 'گیلان', country: 'ایران', isInternational: false },
  'صومعه‌سرا': { lat: 37.3000, lng: 49.3167, province: 'گیلان', country: 'ایران', isInternational: false },
  'آستارا': { lat: 38.4292, lng: 48.8719, province: 'گیلان', country: 'ایران', isInternational: false },
  'چابهار': { lat: 25.2919, lng: 60.6430, province: 'سیستان و بلوچستان', country: 'ایران', isInternational: false },
  'زابل': { lat: 31.0317, lng: 61.4947, province: 'سیستان و بلوچستان', country: 'ایران', isInternational: false },
  'ایرانشهر': { lat: 27.2025, lng: 60.6847, province: 'سیستان و بلوچستان', country: 'ایران', isInternational: false },
  'سراوان': { lat: 27.3711, lng: 62.3342, province: 'سیستان و بلوچستان', country: 'ایران', isInternational: false },
  'شاهرود': { lat: 36.4181, lng: 54.9764, province: 'سمنان', country: 'ایران', isInternational: false },
  'دامغان': { lat: 36.1683, lng: 54.3486, province: 'سمنان', country: 'ایران', isInternational: false },
  'گرمسار': { lat: 35.2181, lng: 52.3408, province: 'سمنان', country: 'ایران', isInternational: false },
  'طبس': { lat: 33.5959, lng: 56.9244, province: 'خراسان جنوبی', country: 'ایران', isInternational: false },
  'قائن': { lat: 33.7267, lng: 59.1844, province: 'خراسان جنوبی', country: 'ایران', isInternational: false },
  'فردوس': { lat: 34.0186, lng: 58.1722, province: 'خراسان جنوبی', country: 'ایران', isInternational: false },
  'گنبد کاووس': { lat: 37.2500, lng: 55.1672, province: 'گلستان', country: 'ایران', isInternational: false },
  'گنبدکاووس': { lat: 37.2500, lng: 55.1672, province: 'گلستان', country: 'ایران', isInternational: false },
  'علی‌آباد کتول': { lat: 36.9083, lng: 54.8689, province: 'گلستان', country: 'ایران', isInternational: false },
  'بندر ترکمن': { lat: 36.9000, lng: 54.0667, province: 'گلستان', country: 'ایران', isInternational: false },
  'گچساران': { lat: 30.3586, lng: 50.7981, province: 'کهگیلویه و بویراحمد', country: 'ایران', isInternational: false },
  'دوگنبدان': { lat: 30.3586, lng: 50.7981, province: 'کهگیلویه و بویراحمد', country: 'ایران', isInternational: false },
  'دهدشت': { lat: 30.7939, lng: 50.5647, province: 'کهگیلویه و بویراحمد', country: 'ایران', isInternational: false },
  'بروجن': { lat: 31.9686, lng: 51.2889, province: 'چهارمحال و بختیاری', country: 'ایران', isInternational: false },
  'ساوه': { lat: 35.0211, lng: 50.3564, province: 'مرکزی', country: 'ایران', isInternational: false },
  'خمین': { lat: 33.6422, lng: 50.0789, province: 'مرکزی', country: 'ایران', isInternational: false },
  'محلات': { lat: 33.9114, lng: 50.4550, province: 'مرکزی', country: 'ایران', isInternational: false },
  'ملایر': { lat: 34.2969, lng: 48.8236, province: 'همدان', country: 'ایران', isInternational: false },
  'نهاوند': { lat: 34.1886, lng: 48.3769, province: 'همدان', country: 'ایران', isInternational: false },
  'تویسرکان': { lat: 34.5483, lng: 48.4467, province: 'همدان', country: 'ایران', isInternational: false },
  'ابهر': { lat: 36.1467, lng: 49.2181, province: 'زنجان', country: 'ایران', isInternational: false },
  'خرمدره': { lat: 36.2056, lng: 49.1889, province: 'زنجان', country: 'ایران', isInternational: false },
  'تاکستان': { lat: 36.0694, lng: 49.6958, province: 'قزوین', country: 'ایران', isInternational: false },
  'شهریار': { lat: 35.6597, lng: 51.0592, province: 'تهران', country: 'ایران', isInternational: false },
  'اسلامشهر': { lat: 35.5419, lng: 51.2300, province: 'تهران', country: 'ایران', isInternational: false },
  'قدس': { lat: 35.7214, lng: 51.1092, province: 'تهران', country: 'ایران', isInternational: false },
  'شهر قدس': { lat: 35.7214, lng: 51.1092, province: 'تهران', country: 'ایران', isInternational: false },
  'ملارد': { lat: 35.6664, lng: 50.9767, province: 'تهران', country: 'ایران', isInternational: false },
  'ورامین': { lat: 35.3242, lng: 51.6481, province: 'تهران', country: 'ایران', isInternational: false },
  'پاکدشت': { lat: 35.5306, lng: 51.6811, province: 'تهران', country: 'ایران', isInternational: false },
  'پردیس': { lat: 35.7369, lng: 51.8153, province: 'تهران', country: 'ایران', isInternational: false },
  'دماوند': { lat: 35.7183, lng: 52.0650, province: 'تهران', country: 'ایران', isInternational: false },
  'لواسان': { lat: 35.8194, lng: 51.6264, province: 'تهران', country: 'ایران', isInternational: false },
  'ری': { lat: 35.5900, lng: 51.4350, province: 'تهران', country: 'ایران', isInternational: false },
  'شهر ری': { lat: 35.5900, lng: 51.4350, province: 'تهران', country: 'ایران', isInternational: false },
  'مراغه': { lat: 37.3919, lng: 46.2392, province: 'آذربایجان شرقی', country: 'ایران', isInternational: false },
  'مرند': { lat: 38.4328, lng: 45.7747, province: 'آذربایجان شرقی', country: 'ایران', isInternational: false },
  'خوی': { lat: 38.5503, lng: 44.9525, province: 'آذربایجان غربی', country: 'ایران', isInternational: false },
  'مهاباد': { lat: 36.7631, lng: 45.7222, province: 'آذربایجان غربی', country: 'ایران', isInternational: false },
  'بوکان': { lat: 36.5208, lng: 46.2089, province: 'آذربایجان غربی', country: 'ایران', isInternational: false },
  'سقز': { lat: 36.2497, lng: 46.2733, province: 'کردستان', country: 'ایران', isInternational: false },
  'مریوان': { lat: 35.5269, lng: 46.1764, province: 'کردستان', country: 'ایران', isInternational: false },
  'بانه': { lat: 35.9975, lng: 45.8853, province: 'کردستان', country: 'ایران', isInternational: false },
  'اسلام‌آباد غرب': { lat: 34.1094, lng: 46.5275, province: 'کرمانشاه', country: 'ایران', isInternational: false },
  'دهلران': { lat: 32.6942, lng: 47.2678, province: 'ایلام', country: 'ایران', isInternational: false },
  'مهران': { lat: 33.1222, lng: 46.1647, province: 'ایلام', country: 'ایران', isInternational: false },
  'پارس‌آباد': { lat: 39.6486, lng: 47.9172, province: 'اردبیل', country: 'ایران', isInternational: false },
  'مشگین‌شهر': { lat: 38.3989, lng: 47.6822, province: 'اردبیل', country: 'ایران', isInternational: false },
  'سرعین': { lat: 38.1517, lng: 48.0708, province: 'اردبیل', country: 'ایران', isInternational: false },

  // --- کشورهای حوزه خلیج فارس (مهاجرت‌های اصلی و سنتی) ---
  'امارات': { lat: 25.2048, lng: 55.2708, province: 'امارات متحده عربی', country: 'امارات متحده عربی', isInternational: true },
  'امارات متحده عربی': { lat: 24.4539, lng: 54.3773, province: 'امارات متحده عربی', country: 'امارات متحده عربی', isInternational: true },
  'دبی': { lat: 25.2048, lng: 55.2708, province: 'دبی', country: 'امارات متحده عربی', isInternational: true },
  'دوبی': { lat: 25.2048, lng: 55.2708, province: 'دبی', country: 'امارات متحده عربی', isInternational: true },
  'dubai': { lat: 25.2048, lng: 55.2708, province: 'دبی', country: 'امارات متحده عربی', isInternational: true },
  'شارجه': { lat: 25.3463, lng: 55.4209, province: 'شارجه', country: 'امارات متحده عربی', isInternational: true },
  'الشارقة': { lat: 25.3463, lng: 55.4209, province: 'شارجه', country: 'امارات متحده عربی', isInternational: true },
  'sharjah': { lat: 25.3463, lng: 55.4209, province: 'شارجه', country: 'امارات متحده عربی', isInternational: true },
  'ابوظبی': { lat: 24.4539, lng: 54.3773, province: 'ابوظبی', country: 'امارات متحده عربی', isInternational: true },
  'أبوظبي': { lat: 24.4539, lng: 54.3773, province: 'ابوظبی', country: 'امارات متحده عربی', isInternational: true },
  'abu dhabi': { lat: 24.4539, lng: 54.3773, province: 'ابوظبی', country: 'امارات متحده عربی', isInternational: true },
  'عجمان': { lat: 25.4052, lng: 55.5136, province: 'عجمان', country: 'امارات متحده عربی', isInternational: true },
  'ajman': { lat: 25.4052, lng: 55.5136, province: 'عجمان', country: 'امارات متحده عربی', isInternational: true },
  'رأس الخیمه': { lat: 25.7895, lng: 55.9432, province: 'رأس الخیمه', country: 'امارات متحده عربی', isInternational: true },
  'راس الخیمه': { lat: 25.7895, lng: 55.9432, province: 'رأس الخیمه', country: 'امارات متحده عربی', isInternational: true },
  'فجیره': { lat: 25.1288, lng: 56.3265, province: 'فجیره', country: 'امارات متحده عربی', isInternational: true },
  'ام القیوین': { lat: 25.5647, lng: 55.5552, province: 'ام‌القیوین', country: 'امارات متحده عربی', isInternational: true },
  'العین': { lat: 24.2075, lng: 55.7447, province: 'ابوظبی', country: 'امارات متحده عربی', isInternational: true },
  
  'قطر': { lat: 25.2854, lng: 51.5310, province: 'قطر', country: 'قطر', isInternational: true },
  'qatar': { lat: 25.2854, lng: 51.5310, province: 'قطر', country: 'قطر', isInternational: true },
  'دوحه': { lat: 25.2854, lng: 51.5310, province: 'دوحه', country: 'قطر', isInternational: true },
  'doha': { lat: 25.2854, lng: 51.5310, province: 'دوحه', country: 'قطر', isInternational: true },
  'الریان': { lat: 25.2919, lng: 51.4244, province: 'الریان', country: 'قطر', isInternational: true },
  'الوکره': { lat: 25.1768, lng: 51.6048, province: 'الوکره', country: 'قطر', isInternational: true },

  'کویت': { lat: 29.3759, lng: 47.9774, province: 'کویت', country: 'کویت', isInternational: true },
  'kuwait': { lat: 29.3759, lng: 47.9774, province: 'کویت', country: 'کویت', isInternational: true },
  'السالمیه': { lat: 29.3344, lng: 48.0772, province: 'حولی', country: 'کویت', isInternational: true },
  'حولی': { lat: 29.3328, lng: 48.0289, province: 'حولی', country: 'کویت', isInternational: true },
  'الاحمدی': { lat: 29.0769, lng: 48.0839, province: 'الاحمدی', country: 'کویت', isInternational: true },

  'عمان': { lat: 23.5880, lng: 58.3829, province: 'عمان', country: 'عمان', isInternational: true },
  'oman': { lat: 23.5880, lng: 58.3829, province: 'عمان', country: 'عمان', isInternational: true },
  'مسقط': { lat: 23.5880, lng: 58.3829, province: 'مسقط', country: 'عمان', isInternational: true },
  'muscat': { lat: 23.5880, lng: 58.3829, province: 'مسقط', country: 'عمان', isInternational: true },
  'صلاله': { lat: 17.0151, lng: 54.0924, province: 'ظفار', country: 'عمان', isInternational: true },
  'صحار': { lat: 24.3461, lng: 56.7075, province: 'باطنه', country: 'عمان', isInternational: true },

  'بحرین': { lat: 26.2285, lng: 50.5860, province: 'بحرین', country: 'بحرین', isInternational: true },
  'bahrain': { lat: 26.2285, lng: 50.5860, province: 'بحرین', country: 'بحرین', isInternational: true },
  'منامه': { lat: 26.2285, lng: 50.5860, province: 'عاصمه', country: 'بحرین', isInternational: true },
  'manama': { lat: 26.2285, lng: 50.5860, province: 'عاصمه', country: 'بحرین', isInternational: true },
  'المحرق': { lat: 26.2572, lng: 50.6119, province: 'محرق', country: 'بحرین', isInternational: true },
  'الرفاع': { lat: 26.1300, lng: 50.5550, province: 'جنوبیه', country: 'بحرین', isInternational: true },

  'عربستان': { lat: 24.7136, lng: 46.6753, province: 'عربستان سعودی', country: 'عربستان سعودی', isInternational: true },
  'عربستان سعودی': { lat: 24.7136, lng: 46.6753, province: 'عربستان سعودی', country: 'عربستان سعودی', isInternational: true },
  'saudi arabia': { lat: 24.7136, lng: 46.6753, province: 'عربستان سعودی', country: 'عربستان سعودی', isInternational: true },
  'ریاض': { lat: 24.7136, lng: 46.6753, province: 'ریاض', country: 'عربستان سعودی', isInternational: true },
  'riyadh': { lat: 24.7136, lng: 46.6753, province: 'ریاض', country: 'عربستان سعودی', isInternational: true },
  'جده': { lat: 21.5433, lng: 39.1728, province: 'مکه', country: 'عربستان سعودی', isInternational: true },
  'jeddah': { lat: 21.5433, lng: 39.1728, province: 'مکه', country: 'عربستان سعودی', isInternational: true },
  'مکه': { lat: 21.3891, lng: 39.8579, province: 'مکه مکرمه', country: 'عربستان سعودی', isInternational: true },
  'مدینه': { lat: 24.5247, lng: 39.5692, province: 'مدینه منوره', country: 'عربستان سعودی', isInternational: true },
  'دمام': { lat: 26.4207, lng: 50.0888, province: 'منطقه شرقیه', country: 'عربستان سعودی', isInternational: true },
  'خبر': { lat: 26.2172, lng: 50.1971, province: 'منطقه شرقیه', country: 'عربستان سعودی', isInternational: true },
  'احساء': { lat: 25.3833, lng: 49.5833, province: 'منطقه شرقیه', country: 'عربستان سعودی', isInternational: true },

  // --- خاورمیانه و همسایگان ---
  'عراق': { lat: 33.3152, lng: 44.3661, province: 'عراق', country: 'عراق', isInternational: true },
  'iraq': { lat: 33.3152, lng: 44.3661, province: 'عراق', country: 'عراق', isInternational: true },
  'بغداد': { lat: 33.3152, lng: 44.3661, province: 'بغداد', country: 'عراق', isInternational: true },
  'نجف': { lat: 32.0000, lng: 44.3333, province: 'نجف', country: 'عراق', isInternational: true },
  'کربلا': { lat: 32.6160, lng: 44.0249, province: 'کربلا', country: 'عراق', isInternational: true },
  'بصره': { lat: 30.5085, lng: 47.7804, province: 'بصره', country: 'عراق', isInternational: true },
  'اربیل': { lat: 36.1911, lng: 44.0092, province: 'کردستان عراق', country: 'عراق', isInternational: true },
  'سلیمانیه': { lat: 35.5570, lng: 45.4360, province: 'کردستان عراق', country: 'عراق', isInternational: true },

  'ترکیه': { lat: 39.9334, lng: 32.8597, province: 'ترکیه', country: 'ترکیه', isInternational: true },
  'turkey': { lat: 39.9334, lng: 32.8597, province: 'ترکیه', country: 'ترکیه', isInternational: true },
  'türkiye': { lat: 39.9334, lng: 32.8597, province: 'ترکیه', country: 'ترکیه', isInternational: true },
  'استانبول': { lat: 41.0082, lng: 28.9784, province: 'مرمره', country: 'ترکیه', isInternational: true },
  'istanbul': { lat: 41.0082, lng: 28.9784, province: 'مرمره', country: 'ترکیه', isInternational: true },
  'آنکارا': { lat: 39.9334, lng: 32.8597, province: 'آنکارا', country: 'ترکیه', isInternational: true },
  'ازمیر': { lat: 38.4237, lng: 27.1428, province: 'ازمیر', country: 'ترکیه', isInternational: true },
  'آنتالیا': { lat: 36.8969, lng: 30.7133, province: 'آنتالیا', country: 'ترکیه', isInternational: true },
  'بورسا': { lat: 40.1885, lng: 29.0610, province: 'بورسا', country: 'ترکیه', isInternational: true },
  'وان': { lat: 38.4891, lng: 43.4089, province: 'وان', country: 'ترکیه', isInternational: true },

  'گرجستان': { lat: 41.7151, lng: 44.8271, province: 'گرجستان', country: 'گرجستان', isInternational: true },
  'تفلیس': { lat: 41.7151, lng: 44.8271, province: 'تفلیس', country: 'گرجستان', isInternational: true },
  'tbilisi': { lat: 41.7151, lng: 44.8271, province: 'تفلیس', country: 'گرجستان', isInternational: true },
  'باتومی': { lat: 41.6416, lng: 41.6359, province: 'آجارا', country: 'گرجستان', isInternational: true },
  'ارمنستان': { lat: 40.1872, lng: 44.5152, province: 'ارمنستان', country: 'ارمنستان', isInternational: true },
  'ایروان': { lat: 40.1872, lng: 44.5152, province: 'ایروان', country: 'ارمنستان', isInternational: true },
  'آذربایجان': { lat: 40.4093, lng: 49.8671, province: 'جمهوری آذربایجان', country: 'جمهوری آذربایجان', isInternational: true },
  'باکو': { lat: 40.4093, lng: 49.8671, province: 'آبشوران', country: 'جمهوری آذربایجان', isInternational: true },

  // --- اروپا ---
  'آلمان': { lat: 51.1657, lng: 10.4515, province: 'آلمان', country: 'آلمان', isInternational: true },
  'germany': { lat: 51.1657, lng: 10.4515, province: 'آلمان', country: 'آلمان', isInternational: true },
  'deutschland': { lat: 51.1657, lng: 10.4515, province: 'آلمان', country: 'آلمان', isInternational: true },
  'برلین': { lat: 52.5200, lng: 13.4050, province: 'برلین', country: 'آلمان', isInternational: true },
  'berlin': { lat: 52.5200, lng: 13.4050, province: 'برلین', country: 'آلمان', isInternational: true },
  'فرانکفورت': { lat: 50.1109, lng: 8.6821, province: 'هسن', country: 'آلمان', isInternational: true },
  'frankfurt': { lat: 50.1109, lng: 8.6821, province: 'هسن', country: 'آلمان', isInternational: true },
  'هامبورگ': { lat: 53.5511, lng: 9.9937, province: 'هامبورگ', country: 'آلمان', isInternational: true },
  'hamburg': { lat: 53.5511, lng: 9.9937, province: 'هامبورگ', country: 'آلمان', isInternational: true },
  'مونیخ': { lat: 48.1351, lng: 11.5820, province: 'بایرن', country: 'آلمان', isInternational: true },
  'munich': { lat: 48.1351, lng: 11.5820, province: 'بایرن', country: 'آلمان', isInternational: true },
  'münchen': { lat: 48.1351, lng: 11.5820, province: 'بایرن', country: 'آلمان', isInternational: true },
  'کلن': { lat: 50.9375, lng: 6.9603, province: 'نوردراین-وستفالن', country: 'آلمان', isInternational: true },
  'cologne': { lat: 50.9375, lng: 6.9603, province: 'نوردراین-وستفالن', country: 'آلمان', isInternational: true },
  'köln': { lat: 50.9375, lng: 6.9603, province: 'نوردراین-وستفالن', country: 'آلمان', isInternational: true },
  'دوسلدورف': { lat: 51.2277, lng: 6.7735, province: 'نوردراین-وستفالن', country: 'آلمان', isInternational: true },
  'اشتوتگارت': { lat: 48.7758, lng: 9.1829, province: 'بادن-وورتمبرگ', country: 'آلمان', isInternational: true },
  'هانوفر': { lat: 52.3759, lng: 9.7320, province: 'نیدرزاکسن', country: 'آلمان', isInternational: true },
  'لایپزیگ': { lat: 51.3397, lng: 12.3731, province: 'زاکسن', country: 'آلمان', isInternational: true },
  'نورنبرگ': { lat: 49.4521, lng: 11.0767, province: 'بایرن', country: 'آلمان', isInternational: true },

  'انگلستان': { lat: 51.5074, lng: -0.1278, province: 'بریتانیا', country: 'بریتانیا', isInternational: true },
  'انگلیس': { lat: 51.5074, lng: -0.1278, province: 'بریتانیا', country: 'بریتانیا', isInternational: true },
  'بریتانیا': { lat: 55.3781, lng: -3.4360, province: 'بریتانیا', country: 'بریتانیا', isInternational: true },
  'uk': { lat: 55.3781, lng: -3.4360, province: 'بریتانیا', country: 'بریتانیا', isInternational: true },
  'united kingdom': { lat: 55.3781, lng: -3.4360, province: 'بریتانیا', country: 'بریتانیا', isInternational: true },
  'لندن': { lat: 51.5074, lng: -0.1278, province: 'انگلستان', country: 'بریتانیا', isInternational: true },
  'london': { lat: 51.5074, lng: -0.1278, province: 'انگلستان', country: 'بریتانیا', isInternational: true },
  'منچستر': { lat: 53.4808, lng: -2.2426, province: 'انگلستان', country: 'بریتانیا', isInternational: true },
  'manchester': { lat: 53.4808, lng: -2.2426, province: 'انگلستان', country: 'بریتانیا', isInternational: true },
  'بیرمنگام': { lat: 52.4862, lng: -1.8904, province: 'انگلستان', country: 'بریتانیا', isInternational: true },
  'ادینبورگ': { lat: 55.9533, lng: -3.1883, province: 'اسکاتلند', country: 'بریتانیا', isInternational: true },
  'گلاسگو': { lat: 55.8642, lng: -4.2518, province: 'اسکاتلند', country: 'بریتانیا', isInternational: true },
  'لیورپول': { lat: 53.4084, lng: -2.9916, province: 'انگلستان', country: 'بریتانیا', isInternational: true },

  'سوئد': { lat: 59.3293, lng: 18.0686, province: 'سوئد', country: 'سوئد', isInternational: true },
  'sweden': { lat: 59.3293, lng: 18.0686, province: 'سوئد', country: 'سوئد', isInternational: true },
  'استکهلم': { lat: 59.3293, lng: 18.0686, province: 'استکهلم', country: 'سوئد', isInternational: true },
  'stockholm': { lat: 59.3293, lng: 18.0686, province: 'استکهلم', country: 'سوئد', isInternational: true },
  'گوتنبرگ': { lat: 57.7089, lng: 11.9746, province: 'واسترا گوتلاند', country: 'سوئد', isInternational: true },
  'مالمو': { lat: 55.6050, lng: 13.0038, province: 'اسکونه', country: 'سوئد', isInternational: true },
  'اوپسالا': { lat: 59.8586, lng: 17.6389, province: 'اوپسالا', country: 'سوئد', isInternational: true },

  'نروژ': { lat: 59.9139, lng: 10.7522, province: 'نروژ', country: 'نروژ', isInternational: true },
  'norway': { lat: 59.9139, lng: 10.7522, province: 'نروژ', country: 'نروژ', isInternational: true },
  'اسلو': { lat: 59.9139, lng: 10.7522, province: 'اسلو', country: 'نروژ', isInternational: true },
  'برگن': { lat: 60.3913, lng: 5.3221, province: 'وستلند', country: 'نروژ', isInternational: true },

  'دانمارک': { lat: 55.6761, lng: 12.5683, province: 'دانمارک', country: 'دانمارک', isInternational: true },
  'کپنهاگ': { lat: 55.6761, lng: 12.5683, province: 'هودستادن', country: 'دانمارک', isInternational: true },
  'copenhagen': { lat: 55.6761, lng: 12.5683, province: 'هودستادن', country: 'دانمارک', isInternational: true },

  'هلند': { lat: 52.3676, lng: 4.9041, province: 'هلند', country: 'هلند', isInternational: true },
  'netherlands': { lat: 52.3676, lng: 4.9041, province: 'هلند', country: 'هلند', isInternational: true },
  'آمستردام': { lat: 52.3676, lng: 4.9041, province: 'هلند شمالی', country: 'هلند', isInternational: true },
  'amsterdam': { lat: 52.3676, lng: 4.9041, province: 'هلند شمالی', country: 'هلند', isInternational: true },
  'روتردام': { lat: 51.9244, lng: 4.4777, province: 'هلند جنوبی', country: 'هلند', isInternational: true },
  'لاهه': { lat: 52.0705, lng: 4.3007, province: 'هلند جنوبی', country: 'هلند', isInternational: true },
  'اوترخت': { lat: 52.0907, lng: 5.1214, province: 'اوترخت', country: 'هلند', isInternational: true },

  'بلژیک': { lat: 50.8503, lng: 4.3517, province: 'بلژیک', country: 'بلژیک', isInternational: true },
  'بروکسل': { lat: 50.8503, lng: 4.3517, province: 'بروکسل', country: 'بلژیک', isInternational: true },
  'آنتورپ': { lat: 51.2194, lng: 4.4025, province: 'فلاندر', country: 'بلژیک', isInternational: true },

  'فرانسه': { lat: 48.8566, lng: 2.3522, province: 'فرانسه', country: 'فرانسه', isInternational: true },
  'france': { lat: 48.8566, lng: 2.3522, province: 'فرانسه', country: 'فرانسه', isInternational: true },
  'پاریس': { lat: 48.8566, lng: 2.3522, province: 'ایل-دو-فرانس', country: 'فرانسه', isInternational: true },
  'paris': { lat: 48.8566, lng: 2.3522, province: 'ایل-دو-فرانس', country: 'فرانسه', isInternational: true },
  'لیون': { lat: 45.7640, lng: 4.8357, province: 'اورن-رون-آلپ', country: 'فرانسه', isInternational: true },
  'مارسی': { lat: 43.2965, lng: 5.3698, province: 'پرووانس-آلپ', country: 'فرانسه', isInternational: true },
  'نیس': { lat: 43.7102, lng: 7.2620, province: 'کوت دازور', country: 'فرانسه', isInternational: true },

  'سوئیس': { lat: 46.8182, lng: 8.2275, province: 'سوئیس', country: 'سوئیس', isInternational: true },
  'switzerland': { lat: 46.8182, lng: 8.2275, province: 'سوئیس', country: 'سوئیس', isInternational: true },
  'زوریخ': { lat: 47.3769, lng: 8.5417, province: 'زوریخ', country: 'سوئیس', isInternational: true },
  'zurich': { lat: 47.3769, lng: 8.5417, province: 'زوریخ', country: 'سوئیس', isInternational: true },
  'ژنو': { lat: 46.2044, lng: 6.1432, province: 'ژنو', country: 'سوئیس', isInternational: true },
  'geneva': { lat: 46.2044, lng: 6.1432, province: 'ژنو', country: 'سوئیس', isInternational: true },
  'برن': { lat: 46.9480, lng: 7.4474, province: 'برن', country: 'سوئیس', isInternational: true },
  'بازل': { lat: 47.5596, lng: 7.5886, province: 'بازل', country: 'سوئیس', isInternational: true },

  'اتریش': { lat: 48.2082, lng: 16.3738, province: 'اتریش', country: 'اتریش', isInternational: true },
  'austria': { lat: 48.2082, lng: 16.3738, province: 'اتریش', country: 'اتریش', isInternational: true },
  'وین': { lat: 48.2082, lng: 16.3738, province: 'وین', country: 'اتریش', isInternational: true },
  'vienna': { lat: 48.2082, lng: 16.3738, province: 'وین', country: 'اتریش', isInternational: true },
  'سالزبورگ': { lat: 47.8095, lng: 13.0550, province: 'سالزبورگ', country: 'اتریش', isInternational: true },

  'ایتالیا': { lat: 41.8719, lng: 12.5674, province: 'ایتالیا', country: 'ایتالیا', isInternational: true },
  'italy': { lat: 41.8719, lng: 12.5674, province: 'ایتالیا', country: 'ایتالیا', isInternational: true },
  'رم': { lat: 41.9028, lng: 12.4964, province: 'لاتزیو', country: 'ایتالیا', isInternational: true },
  'rome': { lat: 41.9028, lng: 12.4964, province: 'لاتزیو', country: 'ایتالیا', isInternational: true },
  'میلان': { lat: 45.4642, lng: 9.1900, province: 'لومباردی', country: 'ایتالیا', isInternational: true },
  'milan': { lat: 45.4642, lng: 9.1900, province: 'لومباردی', country: 'ایتالیا', isInternational: true },

  'اسپانیا': { lat: 40.4168, lng: -3.7038, province: 'اسپانیا', country: 'اسپانیا', isInternational: true },
  'spain': { lat: 40.4168, lng: -3.7038, province: 'اسپانیا', country: 'اسپانیا', isInternational: true },
  'مادرید': { lat: 40.4168, lng: -3.7038, province: 'مادرید', country: 'اسپانیا', isInternational: true },
  'madrid': { lat: 40.4168, lng: -3.7038, province: 'مادرید', country: 'اسپانیا', isInternational: true },
  'بارسلونا': { lat: 41.3879, lng: 2.1699, province: 'کاتالونیا', country: 'اسپانیا', isInternational: true },
  'barcelona': { lat: 41.3879, lng: 2.1699, province: 'کاتالونیا', country: 'اسپانیا', isInternational: true },

  // --- آمریکای شمالی ---
  'کانادا': { lat: 56.1304, lng: -106.3468, province: 'کانادا', country: 'کانادا', isInternational: true },
  'canada': { lat: 56.1304, lng: -106.3468, province: 'کانادا', country: 'کانادا', isInternational: true },
  'تورنتو': { lat: 43.6532, lng: -79.3832, province: 'انتاریو', country: 'کانادا', isInternational: true },
  'toronto': { lat: 43.6532, lng: -79.3832, province: 'انتاریو', country: 'کانادا', isInternational: true },
  'ونکوور': { lat: 49.2827, lng: -123.1207, province: 'بریتیش کلمبیا', country: 'کانادا', isInternational: true },
  'vancouver': { lat: 49.2827, lng: -123.1207, province: 'بریتیش کلمبیا', country: 'کانادا', isInternational: true },
  'مونترال': { lat: 45.5017, lng: -73.5673, province: 'کبک', country: 'کانادا', isInternational: true },
  'montreal': { lat: 45.5017, lng: -73.5673, province: 'کبک', country: 'کانادا', isInternational: true },
  'اتاوا': { lat: 45.4215, lng: -75.6972, province: 'انتاریو', country: 'کانادا', isInternational: true },
  'ottawa': { lat: 45.4215, lng: -75.6972, province: 'انتاریو', country: 'کانادا', isInternational: true },
  'کلگری': { lat: 51.0447, lng: -114.0719, province: 'آلبرتا', country: 'کانادا', isInternational: true },
  'calgary': { lat: 51.0447, lng: -114.0719, province: 'آلبرتا', country: 'کانادا', isInternational: true },
  'ادمونتون': { lat: 53.5461, lng: -113.4938, province: 'آلبرتا', country: 'کانادا', isInternational: true },

  'آمریکا': { lat: 37.0902, lng: -95.7129, province: 'ایالات متحده آمریکا', country: 'ایالات متحده آمریکا', isInternational: true },
  'ایالات متحده': { lat: 37.0902, lng: -95.7129, province: 'ایالات متحده آمریکا', country: 'ایالات متحده آمریکا', isInternational: true },
  'ایالات متحده آمریکا': { lat: 37.0902, lng: -95.7129, province: 'ایالات متحده آمریکا', country: 'ایالات متحده آمریکا', isInternational: true },
  'usa': { lat: 37.0902, lng: -95.7129, province: 'ایالات متحده آمریکا', country: 'ایالات متحده آمریکا', isInternational: true },
  'united states': { lat: 37.0902, lng: -95.7129, province: 'ایالات متحده آمریکا', country: 'ایالات متحده آمریکا', isInternational: true },
  'نیویورک': { lat: 40.7128, lng: -74.0060, province: 'نیویورک', country: 'ایالات متحده آمریکا', isInternational: true },
  'new york': { lat: 40.7128, lng: -74.0060, province: 'نیویورک', country: 'ایالات متحده آمریکا', isInternational: true },
  'واشنگتن': { lat: 38.9072, lng: -77.0369, province: 'کلمبیا (دی‌سی)', country: 'ایالات متحده آمریکا', isInternational: true },
  'washington': { lat: 38.9072, lng: -77.0369, province: 'کلمبیا (دی‌سی)', country: 'ایالات متحده آمریکا', isInternational: true },
  'لس آنجلس': { lat: 34.0522, lng: -118.2437, province: 'کالیفرنیا', country: 'ایالات متحده آمریکا', isInternational: true },
  'لوس آنجلس': { lat: 34.0522, lng: -118.2437, province: 'کالیفرنیا', country: 'ایالات متحده آمریکا', isInternational: true },
  'los angeles': { lat: 34.0522, lng: -118.2437, province: 'کالیفرنیا', country: 'ایالات متحده آمریکا', isInternational: true },
  'کالیفرنیا': { lat: 36.7783, lng: -119.4179, province: 'کالیفرنیا', country: 'ایالات متحده آمریکا', isInternational: true },
  'california': { lat: 36.7783, lng: -119.4179, province: 'کالیفرنیا', country: 'ایالات متحده آمریکا', isInternational: true },
  'سانفرانسیسکو': { lat: 37.7749, lng: -122.4194, province: 'کالیفرنیا', country: 'ایالات متحده آمریکا', isInternational: true },
  'san francisco': { lat: 37.7749, lng: -122.4194, province: 'کالیفرنیا', country: 'ایالات متحده آمریکا', isInternational: true },
  'شیکاگو': { lat: 41.8781, lng: -87.6298, province: 'ایلینوی', country: 'ایالات متحده آمریکا', isInternational: true },
  'chicago': { lat: 41.8781, lng: -87.6298, province: 'ایلینوی', country: 'ایالات متحده آمریکا', isInternational: true },
  'هیوستون': { lat: 29.7604, lng: -95.3698, province: 'تگزاس', country: 'ایالات متحده آمریکا', isInternational: true },
  'houston': { lat: 29.7604, lng: -95.3698, province: 'تگزاس', country: 'ایالات متحده آمریکا', isInternational: true },
  'تگزاس': { lat: 31.9686, lng: -99.9018, province: 'تگزاس', country: 'ایالات متحده آمریکا', isInternational: true },
  'texas': { lat: 31.9686, lng: -99.9018, province: 'تگزاس', country: 'ایالات متحده آمریکا', isInternational: true },
  'دالاس': { lat: 32.7767, lng: -96.7970, province: 'تگزاس', country: 'ایالات متحده آمریکا', isInternational: true },
  'سیاتل': { lat: 47.6062, lng: -122.3321, province: 'واشنگتن', country: 'ایالات متحده آمریکا', isInternational: true },
  'بوستون': { lat: 42.3601, lng: -71.0589, province: 'ماساچوست', country: 'ایالات متحده آمریکا', isInternational: true },
  'میامی': { lat: 25.7617, lng: -80.1918, province: 'فلوریدا', country: 'ایالات متحده آمریکا', isInternational: true },
  'فلوریدا': { lat: 27.6648, lng: -81.5158, province: 'فلوریدا', country: 'ایالات متحده آمریکا', isInternational: true },
  'سن دیگو': { lat: 32.7157, lng: -117.1611, province: 'کالیفرنیا', country: 'ایالات متحده آمریکا', isInternational: true },

  // --- استرالیا و اقیانوسیه ---
  'استرالیا': { lat: -25.2744, lng: 133.7751, province: 'استرالیا', country: 'استرالیا', isInternational: true },
  'australia': { lat: -25.2744, lng: 133.7751, province: 'استرالیا', country: 'استرالیا', isInternational: true },
  'سیدنی': { lat: -33.8688, lng: 151.2093, province: 'نیو ساوت ولز', country: 'استرالیا', isInternational: true },
  'sydney': { lat: -33.8688, lng: 151.2093, province: 'نیو ساوت ولز', country: 'استرالیا', isInternational: true },
  'ملبورن': { lat: -37.8136, lng: 144.9631, province: 'ویکتوریا', country: 'استرالیا', isInternational: true },
  'melbourne': { lat: -37.8136, lng: 144.9631, province: 'ویکتوریا', country: 'استرالیا', isInternational: true },
  'بریزبن': { lat: -27.4698, lng: 153.0251, province: 'کوئینزلند', country: 'استرالیا', isInternational: true },
  'پرث': { lat: -31.9505, lng: 115.8605, province: 'استرالیای غربی', country: 'استرالیا', isInternational: true },
  'آدلاید': { lat: -34.9285, lng: 138.6007, province: 'استرالیای جنوبی', country: 'استرالیا', isInternational: true },
  'کانبرا': { lat: -35.2809, lng: 149.1300, province: 'منطقه پایتخت', country: 'استرالیا', isInternational: true },

  // --- آسیا ---
  'مالزی': { lat: 3.1390, lng: 101.6869, province: 'مالزی', country: 'مالزی', isInternational: true },
  'malaysia': { lat: 3.1390, lng: 101.6869, province: 'مالزی', country: 'مالزی', isInternational: true },
  'کوالالامپور': { lat: 3.1390, lng: 101.6869, province: 'سفارت/مرکز', country: 'مالزی', isInternational: true },
  'kuala lumpur': { lat: 3.1390, lng: 101.6869, province: 'سفارت/مرکز', country: 'مالزی', isInternational: true },
  'سنگاپور': { lat: 1.3521, lng: 103.8198, province: 'سنگاپور', country: 'سنگاپور', isInternational: true },
  'هند': { lat: 28.6139, lng: 77.2090, province: 'هندوستان', country: 'هند', isInternational: true },
  'india': { lat: 28.6139, lng: 77.2090, province: 'هندوستان', country: 'هند', isInternational: true },
  'دهلی': { lat: 28.6139, lng: 77.2090, province: 'دهلی', country: 'هند', isInternational: true },
  'بمبئی': { lat: 19.0760, lng: 72.8777, province: 'ماهاراشترا', country: 'هند', isInternational: true },
  'پاکستان': { lat: 30.3753, lng: 69.3451, province: 'پاکستان', country: 'پاکستان', isInternational: true },
  'کراچی': { lat: 24.8607, lng: 67.0011, province: 'سند', country: 'پاکستان', isInternational: true },
  'چین': { lat: 39.9042, lng: 116.4074, province: 'چین', country: 'چین', isInternational: true },
  'پکن': { lat: 39.9042, lng: 116.4074, province: 'پکن', country: 'چین', isInternational: true },
  'شانگهای': { lat: 31.2304, lng: 121.4737, province: 'شانگهای', country: 'چین', isInternational: true },
  'ژاپن': { lat: 35.6762, lng: 139.6503, province: 'ژاپن', country: 'ژاپن', isInternational: true },
  'توکیو': { lat: 35.6762, lng: 139.6503, province: 'کانتو', country: 'ژاپن', isInternational: true },
  'روسیه': { lat: 55.7558, lng: 37.6173, province: 'روسیه', country: 'روسیه', isInternational: true },
  'مسکو': { lat: 55.7558, lng: 37.6173, province: 'مسکو', country: 'روسیه', isInternational: true },
};

const GEO_CACHE_KEY = 'shajareh_geocache_v2';

function getLocalGeoCache(): Record<string, GeoLocationResult> {
  try {
    const raw = localStorage.getItem(GEO_CACHE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch (e) {
    return {};
  }
}

function saveLocalGeoCache(cache: Record<string, GeoLocationResult>) {
  try {
    localStorage.setItem(GEO_CACHE_KEY, JSON.stringify(cache));
  } catch (e) {}
}

/**
 * Normalizes location query by stripping prefixes, suffixes, and punctuation.
 * Handles Persian and Arabic character variants and zero-width non-joiners.
 */
export function normalizeLocationQuery(raw: string): string {
  if (!raw) return '';
  return raw
    .trim()
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/\u200c/g, ' ') // convert half-space to space for token matching
    .replace(/[\(\)\[\]،,_\-\.\/\\،؛:!؟]/g, ' ')
    .replace(/^(کشور|شهرستان|شهر|روستای|روستا|دهستان|بخش|استان|ایالت|ساکن|منطقه)\s+/gi, '')
    .replace(/\s+(ایران|امارات|آلمان|کانادا|آمریکا|ترکیه|سوئد|عمان|قطر|کویت)$/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/**
 * Synchronously attempts to find coordinates for a location.
 * Checks exact match, cache, tokens (city, country), and robust substring/word match.
 */
export function lookupCoordinatesSync(rawLocation: string): GeoLocationResult | null {
  if (!rawLocation) return null;
  const trimmed = rawLocation.trim();
  const lower = trimmed.toLowerCase();

  // 1. Direct registry lookup
  if (WORLD_GEO_REGISTRY[trimmed]) return WORLD_GEO_REGISTRY[trimmed];
  if (WORLD_GEO_REGISTRY[lower]) return WORLD_GEO_REGISTRY[lower];

  // 2. Normalized query lookup
  const normalized = normalizeLocationQuery(trimmed);
  if (normalized && WORLD_GEO_REGISTRY[normalized]) return WORLD_GEO_REGISTRY[normalized];

  // Also check without spaces (e.g. "بندرلنگه" vs "بندر لنگه", "چاه‌ورز" vs "چاه ورز")
  const compactNormalized = normalized.replace(/\s+/g, '');
  for (const [key, val] of Object.entries(WORLD_GEO_REGISTRY)) {
    const compactKey = key.replace(/[\s\u200c\-]/g, '').toLowerCase();
    if (compactKey === compactNormalized) {
      return val;
    }
  }

  // 3. LocalStorage Cache lookup
  const cache = getLocalGeoCache();
  if (cache[trimmed]) return cache[trimmed];
  if (cache[lower]) return cache[lower];
  if (normalized && cache[normalized]) return cache[normalized];

  // 4. Token-based split (e.g. "دبی، امارات" or "کاریان، فارس" or "Frankfurt, Germany")
  const rawParts = trimmed
    .split(/[,،\-\–\/\(\)]/)
    .map((p) => p.trim())
    .filter(Boolean);

  for (const part of rawParts) {
    if (WORLD_GEO_REGISTRY[part]) return WORLD_GEO_REGISTRY[part];
    const cleanPart = normalizeLocationQuery(part);
    if (cleanPart && WORLD_GEO_REGISTRY[cleanPart]) return WORLD_GEO_REGISTRY[cleanPart];
    if (cache[part]) return cache[part];
    if (cleanPart && cache[cleanPart]) return cache[cleanPart];
  }

  // 5. Smart token inclusion matching (sorted by key length descending to avoid false short matches)
  const sortedKeys = Object.keys(WORLD_GEO_REGISTRY).sort((a, b) => b.length - a.length);
  for (const k of sortedKeys) {
    if (k.length >= 3) {
      // Check if candidate key is a distinct word in the input or vice versa
      const kNorm = normalizeLocationQuery(k);
      if (kNorm && (normalized === kNorm || normalized.startsWith(kNorm + ' ') || normalized.endsWith(' ' + kNorm) || normalized.includes(' ' + kNorm + ' '))) {
        return WORLD_GEO_REGISTRY[k];
      }
    }
  }

  return null;
}

/**
 * Asynchronously resolves coordinates using OpenStreetMap Nominatim for any global location.
 * Persists results to localStorage cache so future lookups are instantaneous.
 */
export async function fetchLiveCoordinates(rawLocation: string): Promise<GeoLocationResult | null> {
  const syncRes = lookupCoordinatesSync(rawLocation);
  if (syncRes) return syncRes;

  const query = normalizeLocationQuery(rawLocation) || rawLocation.trim();
  if (!query || query.length < 2) return null;

  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`;
    const res = await fetch(url, {
      headers: {
        'Accept-Language': 'fa,en',
      },
    });

    if (!res.ok) return null;
    const data = await res.json();
    if (Array.isArray(data) && data.length > 0) {
      const item = data[0];
      const lat = parseFloat(item.lat);
      const lng = parseFloat(item.lon);
      const displayName = item.display_name || '';

      // Determine if outside Iran based on coordinates
      const isIranCoords = lat >= 25.0 && lat <= 40.0 && lng >= 44.0 && lng <= 64.0;
      const isInternational = !isIranCoords || !displayName.includes('ایران');

      const result: GeoLocationResult = {
        lat,
        lng,
        province: displayName.split(',')[0] || rawLocation,
        country: isInternational ? 'خارج از ایران (بین‌الملل)' : 'ایران',
        isInternational,
      };

      // Save to localStorage cache
      const cache = getLocalGeoCache();
      cache[rawLocation.trim()] = result;
      cache[query] = result;
      saveLocalGeoCache(cache);

      return result;
    }
  } catch (err) {
    console.warn(`Geocoding failed for "${rawLocation}":`, err);
  }

  return null;
}
