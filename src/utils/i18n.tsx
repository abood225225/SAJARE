/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { AppLanguage } from '../types';

const LANG_STORAGE_KEY = 'shajareh_app_lang';

type TranslationDict = Record<string, string>;

const TRANSLATIONS: Record<AppLanguage, TranslationDict> = {
  fa: {
    'app.title': 'شجره‌نامه خانوادگی صدیقی',
    'app.subtitle': 'خاندان صدیقی ساکن کاریان',
    'app.loading': 'در حال بارگذاری سریع درختواره...',
    'app.loadingTree': 'در حال ترسیم و چیدمان شجره‌نامه...',
    'lang.label': 'زبان',
    'lang.fa': 'فارسی',
    'lang.ar': 'العربية',
    'lang.en': 'English',

    // Header & Navigation
    'nav.tree': 'نمای شجره‌نامه',
    'nav.reports': 'آمار و وقایع',
    'nav.features': 'امکانات',
    'nav.featuresTitle': 'امکانات و سامانه‌های اختصاصی خاندان',
    'nav.management': 'بخش مدیریت',
    'nav.managementFull': 'بخش مدیریت اعضا',
    'nav.documentsFull': 'اسناد و مدارک کهن (وقف‌نامه و گواهی‌ها)',
    'nav.about': 'درباره ما',
    'nav.searchBtn': 'جستجوی اعضا (/)',
    'nav.searchAdvanced': 'جستجوی پیشرفته اعضای خاندان (کلید /)',
    'nav.install': 'نصب',
    'nav.installTitle': 'نصب خودکار برنامه روی موبایل و دسکتاپ',
    'nav.refresh': 'به‌روزرسانی',
    'nav.refreshing': 'در حال تازه‌سازی...',
    'nav.menuTitle': 'منوی اصلی برنامه',
    'nav.sections': 'بخش‌ها و نمایه‌ها',
    'nav.themeSettings': 'تنظیمات هوشمند پوسته (تم)',
    'nav.accessibility': 'تنظیمات دسترس‌پذیری',
    'nav.shortcuts': 'راهنمای کلیدها و دسترسی سریع',
    'nav.whatsappAdmin': 'ارسال پیام به مدیر (واتساپ)',

    // Features Menu Items
    'feat.leafTree': 'شجره‌نامه برگی سنتی (بوستان نیاکان)',
    'feat.leafTreeDesc': 'طرح اصیل درخت طبیعی با برگ‌ها، شاخه‌ها و کتیبه نیاکان',
    'feat.kinship': 'محاسبه‌گر نسبت‌های فامیلی',
    'feat.kinshipDesc': 'محاسبه دقیق پیوند نسبی و جد مشترک بین دو عضو',
    'feat.reunion': 'گردهمایی سالانه کاریان',
    'feat.reunionDesc': 'ثبت‌نام، سین‌برنامه و همایش فامیلی',
    'feat.scroll': 'طومار کهن سلسله‌نسب',
    'feat.scrollDesc': 'روایت خطی زنجیره نیاکان تا امروز',
    'feat.guestContrib': 'ارسال اطلاعات و عکس اقوام',
    'feat.guestContribDesc': 'لینک اختصاصی اقوام جهت ارسال عکس و پیشنهاد تغییرات',
    'feat.facial': 'آلبوم چهره‌شناسی خانوادگی',
    'feat.facialDesc': 'مقایسه پرتره جوانی نیاکان با نوادگان و ماتریس چهره',
    'feat.photoRestore': 'احیاگر و رنگی‌ساز عکس کهن',
    'feat.photoRestoreDesc': 'خش‌گیری، شفاف‌سازی و رنگی‌سازی پرتره‌های تاریخی کاریان',
    'feat.inheritance': 'محاسبه‌گر ارث فقه شافعی',
    'feat.inheritanceDesc': 'محاسبه دقیق فروض مقدره، عصبات و سهم‌الارث متوفی',
    'feat.cemetery': 'نقشه مزار درگذشتگان خاندان',
    'feat.cemeteryDesc': 'موقعیت قطعه آرامگاه‌ها، کتیبه و قرائت فاتحه',
    'feat.quran': 'محفل هفتگی قرآن‌خوانی خاندان',
    'feat.quranDesc': 'میزبانی جلسات، اعلام حضور و صفحه هفته بعد',
    'feat.charityFund': 'صندوق خیریه و قرض‌الحسنه خاندان',
    'feat.charityFundDesc': 'عضویت ماهیانه/سالیانه، پرداخت بانکی، وام قرض‌الحسنه و آمار صندوق',
    'feat.communityAds': 'تبلیغات شما',
    'feat.communityAdsDesc': 'معرفی کسب‌وکارها و آگهی‌های تصویری، صوتی و ویدیویی اعضا و دیگران',

    // Canvas Search, Dock & Banners
    'canvas.searchPlaceholder': 'جستجوی نام، وقایع تاریخی، یادداشت‌ها...',
    'canvas.searchEmpty': 'عضوی با این مشخصات یا در وقایع تاریخی یافت نشد',
    'canvas.collapsedTag': '· در شاخه بسته',
    'canvas.sonOf': 'فرزند',
    'canvas.branchLabel': 'شاخه',
    'canvas.fullTreeBtn': 'کل شجره',
    'canvas.clearFilter': 'حذف فیلتر',
    'canvas.lazyStatus': 'بارگذاری مرحله‌ای: {visible} از {total} · {collapsed} شاخه بسته',
    'canvas.stepExpand': '+۱ نسل',
    'canvas.expandAll': 'باز کردن همه',
    'canvas.zoomHiddenGens': 'تا نسل {limit} ({hidden} نسل آخر مخفی)',
    'canvas.revealAllGens': 'نمایش همه نسل‌ها',
    'canvas.generationLabel': 'نسل {n}',
    'canvas.descendantsCount': '{n} نواده',
    'canvas.mainTrunk': 'تنه اصلی',
    'canvas.born': 'متولد',
    'canvas.deceased': 'درگذشته',
    'canvas.maternalBadge': 'نسب از طریق مادر',
    'canvas.maternalBadgeProtected': 'نسب از مادر (نام محفوظ)',
    'canvas.divorced': 'متارکه (همسر قبلی)',
    'canvas.formerSpouse': 'همسر قبلی:',
    'canvas.formerSpouseBadge': 'همسر قبلی',
    'canvas.otherSpouse': 'همسر دیگر:',
    'canvas.currentSpouse': 'همسر فعلی:',
    'canvas.currentSpouseBadge': 'همسر فعلی',
    'canvas.spouseLabel': 'همسر:',
    'canvas.protected': 'محفوظ',
    'canvas.paternalBranch': 'شاخه پدری',
    'canvas.maternalBranch': 'شاخه مادری',
    'canvas.fitScreen': 'نمای کامل',
    'canvas.zoomIn': 'بزرگ‌نمایی',
    'canvas.zoomOut': 'کوچک‌نمایی',
    'canvas.resetZoom': 'نمای استاندارد',
    'canvas.settings': 'تنظیمات و نمایش',
    'canvas.change': 'تغییر',

    // Visual Kinship Path Highlighting
    'kinpath.bannerPrefix': 'مسیر پیوند:',
    'kinpath.commonAncestor': 'جد مشترک',
    'kinpath.exitBtn': 'خروج از نمایش مسیر',
    'kinpath.changeBtn': 'تغییر اعضا',
    'kinpath.personABadge': 'شخص اول',
    'kinpath.personBBadge': 'شخص دوم',
    'kinpath.commonAncestorBadge': 'جد مشترک',
    'kinpath.stepBadge': 'گام {n}',
    'kinpath.showOnTreeBtn': 'نمایش مسیر پیوند روی درختواره',
    'kinpath.showPaternalOnTreeBtn': 'نمایش مسیر پدری روی درخت',
    'kinpath.showMaternalOnTreeBtn': 'نمایش مسیر مادری روی درخت',

    // Kinship Calculator Modal
    'kinship.title': 'محاسبه‌گر هوشمند نسبت‌های فامیلی',
    'kinship.badge': 'سلسله‌نسب و قرابت',
    'kinship.subtitle': 'بررسی نسبت خونی، طبقه قرابت و زنجیره اتصال دو عضو خاندان',
    'kinship.personA': 'شخص مبدأ (اول):',
    'kinship.personB': 'شخص مقصد (دوم):',
    'kinship.male': 'آقا',
    'kinship.female': 'خانم',
    'kinship.searchInput': 'جستجو با نام، نام پدر یا سن...',
    'kinship.swapTitle': 'جابجایی مبدأ و مقصد',
    'kinship.samePerson': 'شخص مبدأ و مقصد یکسان انتخاب شده است. لطفاً دو شخص متفاوت انتخاب کنید.',
    'kinship.relationOfWith': 'نسبت {b} با {a}:',
    'kinship.dualBlood': 'پیوند نسبی دوگانه (پدری و مادری)',
    'kinship.paternalBlood': 'پیوند نسبی (پدری)',
    'kinship.maternalBlood': 'پیوند نسبی (مادری)',
    'kinship.affinalMarriage': 'پیوند خویشاوندی سببی (از طریق ازدواج)',
    'kinship.paternalBranch': 'تبار پدری',
    'kinship.maternalBranch': 'تبار مادری',
    'kinship.active': 'فعال',
    'kinship.stepsToCA': '{n} نسل (گام) تا جد مشترک',
    'kinship.distanceSummary': 'فاصله شخص تا جد مشترک: {n} نسل (گام)',
    'kinship.chainLength': 'طول زنجیره سببی: {n} گام واسطه',
    'kinship.degreeLabel': 'درجه قرابت (گام تا جد): {n}',
    'kinship.showBoth': 'نمایش هر دو تبار (پدری و مادری)',
    'kinship.onlyPaternal': 'فقط تبار پدری',
    'kinship.onlyMaternal': 'فقط تبار مادری',
    'kinship.membersCount': '{n} عضو',
    'kinship.noPath': 'هیچ پیوند نسبی یا سببی در شاخه‌های ثبت‌شده شجره‌نامه بین این دو عضو یافت نشد.',
    'kinship.explanationHeader': 'توضیحات و مبنای محاسبه نسب:',
    'kinship.close': 'بستن',
    'kinship.focusPersonA': 'هدایت روی درخت',

    // Member Detail & Add/Edit
    'detail.living': 'در قید حیات',
    'detail.deceased': 'درگذشته',
    'detail.lineageRoot': 'ریشه تبار',
    'detail.officialId': 'شناسنامه:',
    'detail.edit': 'ثبت و ویرایش اطلاعات',
    'detail.proposeEdit': 'ارسال پیشنهاد ویرایش',
    'detail.delete': 'حذف',
    'detail.addRelatives': 'افزودن بستگان:',
    'detail.addFather': '+ پدر',
    'detail.addMother': '+ مادر',
    'detail.addSpouse': '+ همسر',
    'detail.addChild': '+ فرزند',
    'detail.identitySection': 'اطلاعات شناسنامه‌ای',
    'detail.calendarLabel': 'گاه‌شماری:',
    'detail.protectedTitle': 'مشخصات این عضو محفوظ است',
    'detail.protectedSubtitle': 'اطلاعات و مشخصات محفوظ',
    'detail.kinshipBtn': 'محاسبه نسبت فامیلی',
    'form.multilingualSection': 'نام چندزبانه برای اقوام مقیم خارج (اختیاری)',
    'form.firstNameEn': 'نام به انگلیسی (English First Name)',
    'form.lastNameEn': 'نام خانوادگی به انگلیسی (English Last Name)',
    'form.firstNameAr': 'نام به عربی (الاسم بالعربية)',
    'form.lastNameAr': 'نام خانوادگی به عربی (اسم العائلة)',
    'form.multilingualHint': 'در صورت خالی ماندن، سامانه نام عضو را به‌صورت خودکار برای اقوام مقیم خارج نویسه‌گردانی می‌کند.',
  },

  ar: {
    'app.title': 'شجرة عائلة الصديقي',
    'app.subtitle': 'آل الصديقي في كاريان',
    'app.loading': 'جارٍ تحميل شجرة العائلة بسرعة...',
    'app.loadingTree': 'جارٍ رسم وتنسيق شجرة العائلة...',
    'lang.label': 'اللغة',
    'lang.fa': 'فارسی',
    'lang.ar': 'العربية',
    'lang.en': 'English',

    // Header & Navigation
    'nav.tree': 'شجرة العائلة',
    'nav.reports': 'الإحصاءات والأحداث',
    'nav.features': 'الأدوات والمزايا',
    'nav.featuresTitle': 'الخدمات والأدوات الخاصة بالعائلة',
    'nav.management': 'إدارة الأعضاء',
    'nav.managementFull': 'قسم إدارة الأعضاء',
    'nav.documentsFull': 'الوثائق والمخطوطات التاريخية',
    'nav.about': 'حول الشجرة',
    'nav.searchBtn': 'بحث الأعضاء (/)',
    'nav.searchAdvanced': 'البحث المتقدم في شجرة العائلة (/)',
    'nav.install': 'تثبيت',
    'nav.installTitle': 'تثبيت التطبيق على الهاتف والحاسوب',
    'nav.refresh': 'تحديث',
    'nav.refreshing': 'جارٍ التحديث...',
    'nav.menuTitle': 'القائمة الرئيسية',
    'nav.sections': 'الأقسام وطرق العرض',
    'nav.themeSettings': 'إعدادات المظهر الذكية',
    'nav.accessibility': 'إعدادات سهولة الوصول',
    'nav.shortcuts': 'اختصارات لوحة المفاتيح',
    'nav.whatsappAdmin': 'مراسلة المشرف (واتساب)',

    // Features Menu Items
    'feat.leafTree': 'الشجرة التراثية المورقة (بستان الأجداد)',
    'feat.leafTreeDesc': 'تصميم شجرة طبيعية أصيلة بالأوراق والفروع وسجل الأجداد',
    'feat.kinship': 'حاسبة صلة القرابة',
    'feat.kinshipDesc': 'حساب دقيق لدرجة القرابة والجد المشترك بين عضوين',
    'feat.reunion': 'ملتقى عائلة كاريان السنوي',
    'feat.reunionDesc': 'التسجيل والبرنامج والتواصل العائلي',
    'feat.scroll': 'سجل النسب التاريخي',
    'feat.scrollDesc': 'السرد الخطي لسلسلة الأجداد حتى اليوم',
    'feat.guestContrib': 'إرسال بيانات وصور الأقارب',
    'feat.guestContribDesc': 'نموذج الأقارب لاقتراح تعديلات وإضافة صور',
    'feat.facial': 'ألبوم تشابه الملامح عبر الأجيال',
    'feat.facialDesc': 'مقارنة صور شباب الأجداد مع الأحفاد',
    'feat.photoRestore': 'مرمم ومُلون الصور التراثية',
    'feat.photoRestoreDesc': 'إزالة الخدوش وتوضيح وتلوين الصور التاريخية',
    'feat.inheritance': 'حاسبة المواريث (الفقه الشافعي)',
    'feat.inheritanceDesc': 'حساب الفروض والعصبات والأنصبة الشرعية بدقة',
    'feat.cemetery': 'خريطة مقابر متوفي العائلة',
    'feat.cemeteryDesc': 'مواقع القبور والنقوش وقراءة الفاتحة',
    'feat.quran': 'حلقة تلاوة القرآن الأسبوعية',
    'feat.quranDesc': 'استضافة الجلسات وتسجيل الحضور',
    'feat.charityFund': 'صندوق الخيرية والقرض الحسن للعائلة',
    'feat.charityFundDesc': 'الاشتراك الشهري/السنوي، الدفع البنكي، القرض الحسن والإحصاءات',
    'feat.communityAds': 'إعلاناتكم',
    'feat.communityAdsDesc': 'عرض إعلانات الصور والصوت والفيديو لأفراد العائلة والآخرين',

    // Canvas Search, Dock & Banners
    'canvas.searchPlaceholder': 'ابحث بالاسم، السيرة، أو الأحداث التاريخية...',
    'canvas.searchEmpty': 'لم يتم العثور على عضو مطابق لبحثك',
    'canvas.collapsedTag': '· فرع مطوي',
    'canvas.sonOf': 'نجل/بنت',
    'canvas.branchLabel': 'الفرع',
    'canvas.fullTreeBtn': 'الشجرة كاملة',
    'canvas.clearFilter': 'إزالة الفلتر',
    'canvas.lazyStatus': 'تحميل تدريجي: {visible} من {total} · {collapsed} فرع مطوي',
    'canvas.stepExpand': '+١ جيل',
    'canvas.expandAll': 'فتح الكل',
    'canvas.zoomHiddenGens': 'حتى الجيل {limit} ({hidden} أجيال مخفية)',
    'canvas.revealAllGens': 'إظهار جميع الأجيال',
    'canvas.generationLabel': 'الجيل {n}',
    'canvas.descendantsCount': '{n} ذرية',
    'canvas.mainTrunk': 'الأصل الرئيسي',
    'canvas.born': 'مواليد',
    'canvas.deceased': 'متوفى',
    'canvas.maternalBadge': 'نسب من جهة الأم',
    'canvas.maternalBadgeProtected': 'نسب من الأم (اسم محفوظ)',
    'canvas.divorced': 'انفصال (زوج سابق)',
    'canvas.formerSpouse': 'الزوج السابق:',
    'canvas.formerSpouseBadge': 'الزوج السابق',
    'canvas.otherSpouse': 'زوج آخر:',
    'canvas.currentSpouse': 'الزوج الحالي:',
    'canvas.currentSpouseBadge': 'الزوج الحالي',
    'canvas.spouseLabel': 'الزوج/ة:',
    'canvas.protected': 'محفوظ',
    'canvas.paternalBranch': 'الفرع الأبوي',
    'canvas.maternalBranch': 'الفرع الأمومي',
    'canvas.fitScreen': 'ملاءمة الشاشة',
    'canvas.zoomIn': 'تكبير',
    'canvas.zoomOut': 'تصغير',
    'canvas.resetZoom': 'حجم قياسي',
    'canvas.settings': 'الإعدادات والعرض',
    'canvas.change': 'تغيير',

    // Visual Kinship Path Highlighting
    'kinpath.bannerPrefix': 'مسار الصلة:',
    'kinpath.commonAncestor': 'الجد المشترك',
    'kinpath.exitBtn': 'إنهاء عرض المسار',
    'kinpath.changeBtn': 'تغيير العضوين',
    'kinpath.personABadge': 'الشخص الأول',
    'kinpath.personBBadge': 'الشخص الثاني',
    'kinpath.commonAncestorBadge': 'الجد المشترك',
    'kinpath.stepBadge': 'خطوة {n}',
    'kinpath.showOnTreeBtn': 'عرض مسار القرابة بصرياً على الشجرة',
    'kinpath.showPaternalOnTreeBtn': 'عرض المسار الأبوي على الشجرة',
    'kinpath.showMaternalOnTreeBtn': 'عرض المسار الأمومي على الشجرة',

    // Kinship Calculator Modal
    'kinship.title': 'حاسبة صلة القرابة الذكية',
    'kinship.badge': 'النسب والقرابة',
    'kinship.subtitle': 'تحليل صلة الدم ودرجة القرابة وسلسلة الاتصال بين عضوين',
    'kinship.personA': 'الشخص الأول (البداية):',
    'kinship.personB': 'الشخص الثاني (الهدف):',
    'kinship.male': 'ذكر',
    'kinship.female': 'أنثى',
    'kinship.searchInput': 'بحث بالاسم أو اسم الأب أو العمر...',
    'kinship.swapTitle': 'تبديل الشخصين',
    'kinship.samePerson': 'تم اختيار نفس الشخص مرتين. يرجى اختيار شخصين مختلفين.',
    'kinship.relationOfWith': 'صلة {b} بـ {a}:',
    'kinship.dualBlood': 'قرابة نسب مزدوجة (أبوية وأمومية)',
    'kinship.paternalBlood': 'قرابة نسب (أبوية)',
    'kinship.maternalBlood': 'قرابة نسب (أمومية)',
    'kinship.affinalMarriage': 'قرابة مصاهرة (عن طريق الزواج)',
    'kinship.paternalBranch': 'النسب الأبوي',
    'kinship.maternalBranch': 'النسب الأمومي',
    'kinship.active': 'نشط',
    'kinship.stepsToCA': '{n} أجيال (خطوات) للجد المشترك',
    'kinship.distanceSummary': 'المسافة للجد المشترك: {n} جيل/خطوة',
    'kinship.chainLength': 'طول سلسلة المصاهرة: {n} خطوات',
    'kinship.degreeLabel': 'درجة القرابة: {n}',
    'kinship.showBoth': 'عرض النسبين (الأبوي والأمومي)',
    'kinship.onlyPaternal': 'النسب الأبوي فقط',
    'kinship.onlyMaternal': 'النسب الأمومي فقط',
    'kinship.membersCount': '{n} أعضاء',
    'kinship.noPath': 'لم يتم العثور على رابط نسبي أو مصاهرة مسجل بين هذين العضوين.',
    'kinship.explanationHeader': 'تفاصيل وأساس حساب القرابة:',
    'kinship.close': 'إغلاق',
    'kinship.focusPersonA': 'الانتقال في الشجرة',

    // Member Detail & Add/Edit
    'detail.living': 'على قيد الحياة',
    'detail.deceased': 'متوفى / رحمه الله',
    'detail.lineageRoot': 'جذر النسب',
    'detail.officialId': 'الاسم الرسمي:',
    'detail.edit': 'تعديل البيانات',
    'detail.proposeEdit': 'إرسال مقترح تعديل',
    'detail.delete': 'حذف',
    'detail.addRelatives': 'إضافة أقارب:',
    'detail.addFather': '+ الأب',
    'detail.addMother': '+ الأم',
    'detail.addSpouse': '+ الزوج/ة',
    'detail.addChild': '+ ابن/بنت',
    'detail.identitySection': 'البيانات الشخصية والتعريفية',
    'detail.calendarLabel': 'التقويم:',
    'detail.protectedTitle': 'بيانات هذا العضو محمية',
    'detail.protectedSubtitle': 'الاسم والبيانات محفوظة للخصوصية',
    'detail.kinshipBtn': 'حساب صلة القرابة',
    'form.multilingualSection': 'الاسم بالإنجليزية والعربية للمغتربين (اختياري)',
    'form.firstNameEn': 'الاسم بالإنجليزية (English First Name)',
    'form.lastNameEn': 'اسم العائلة بالإنجليزية (English Last Name)',
    'form.firstNameAr': 'الاسم بالعربية',
    'form.lastNameAr': 'اسم العائلة بالعربية',
    'form.multilingualHint': 'في حال تركه فارغاً، يقوم النظام بكتابة الاسم تلقائياً للأقارب المقيمين بالخارج.',
  },

  en: {
    'app.title': 'Seddiqi Family Tree',
    'app.subtitle': 'Seddiqi Clan of Karian',
    'app.loading': 'Loading family tree...',
    'app.loadingTree': 'Rendering & arranging family tree...',
    'lang.label': 'Language',
    'lang.fa': 'فارسی',
    'lang.ar': 'العربية',
    'lang.en': 'English',

    // Header & Navigation
    'nav.tree': 'Family Tree',
    'nav.reports': 'Stats & Events',
    'nav.features': 'Features',
    'nav.featuresTitle': 'Family Heritage Tools & Features',
    'nav.management': 'Manage',
    'nav.managementFull': 'Member Management',
    'nav.documentsFull': 'Historical Documents & Deeds',
    'nav.about': 'About Us',
    'nav.searchBtn': 'Search Members (/)',
    'nav.searchAdvanced': 'Advanced Family Member Search (Press /)',
    'nav.install': 'Install',
    'nav.installTitle': 'Install App on Mobile & Desktop',
    'nav.refresh': 'Refresh',
    'nav.refreshing': 'Refreshing...',
    'nav.menuTitle': 'Main Menu',
    'nav.sections': 'Sections & Views',
    'nav.themeSettings': 'Smart Theme Settings',
    'nav.accessibility': 'Accessibility & Contrast',
    'nav.shortcuts': 'Keyboard Shortcuts Guide',
    'nav.whatsappAdmin': 'Message Admin (WhatsApp)',

    // Features Menu Items
    'feat.leafTree': 'Traditional Botanical Tree',
    'feat.leafTreeDesc': 'Classic illustrated heritage tree with leaves & ancestor plaque',
    'feat.kinship': 'Kinship Relationship Finder',
    'feat.kinshipDesc': 'Calculate exact blood/marital bond & common ancestor',
    'feat.reunion': 'Annual Karian Reunion Hub',
    'feat.reunionDesc': 'RSVP, schedule & family gathering updates',
    'feat.scroll': 'Ancient Lineage Scroll',
    'feat.scrollDesc': 'Linear chronological chronicle of ancestors to present',
    'feat.guestContrib': 'Submit Family Info & Photos',
    'feat.guestContribDesc': 'Diaspora & family guest form to propose updates or photos',
    'feat.facial': 'Generational Facial Matrix',
    'feat.facialDesc': 'Compare ancestor portraits across generations',
    'feat.photoRestore': 'Heritage Photo Restorer',
    'feat.photoRestoreDesc': 'Restore, sharpen & colorize historic family portraits',
    'feat.inheritance': 'Shafii Inheritance Calculator',
    'feat.inheritanceDesc': 'Accurate Islamic estate shares calculator',
    'feat.cemetery': 'Family Cemetery & Graves Map',
    'feat.cemeteryDesc': 'Grave plot locations, inscriptions & memorial prayers',
    'feat.quran': 'Weekly Family Quran Gathering',
    'feat.quranDesc': 'Session hosting, RSVP & weekly attendance',
    'feat.charityFund': 'Family Charity & Qard al-Hasan Fund',
    'feat.charityFundDesc': 'Monthly/annual membership, bank gateway, interest-free loans & ledger',
    'feat.communityAds': 'Your Ads',
    'feat.communityAdsDesc': 'Photo, audio & video ads for family members and community',

    // Canvas Search, Dock & Banners
    'canvas.searchPlaceholder': 'Search name, notes, historical events...',
    'canvas.searchEmpty': 'No matching member found in tree or notes',
    'canvas.collapsedTag': '· Collapsed Branch',
    'canvas.sonOf': 'Child of',
    'canvas.branchLabel': 'Branch',
    'canvas.fullTreeBtn': 'Full Tree',
    'canvas.clearFilter': 'Clear Filter',
    'canvas.lazyStatus': 'Lazy Loading: {visible} of {total} · {collapsed} collapsed branches',
    'canvas.stepExpand': '+1 Gen',
    'canvas.expandAll': 'Expand All',
    'canvas.zoomHiddenGens': 'Up to Gen {limit} ({hidden} lower gens hidden)',
    'canvas.revealAllGens': 'Show All Gens',
    'canvas.generationLabel': 'Gen {n}',
    'canvas.descendantsCount': '{n} desc.',
    'canvas.mainTrunk': 'Main Trunk',
    'canvas.born': 'b.',
    'canvas.deceased': 'Deceased',
    'canvas.maternalBadge': 'Maternal Lineage',
    'canvas.maternalBadgeProtected': 'Maternal (Protected)',
    'canvas.divorced': 'Separated (Previous Spouse)',
    'canvas.formerSpouse': 'Previous Spouse:',
    'canvas.formerSpouseBadge': 'Previous Spouse',
    'canvas.otherSpouse': 'Other Spouse:',
    'canvas.currentSpouse': 'Current Spouse:',
    'canvas.currentSpouseBadge': 'Current Spouse',
    'canvas.spouseLabel': 'Spouse:',
    'canvas.protected': 'Protected',
    'canvas.paternalBranch': 'Paternal',
    'canvas.maternalBranch': 'Maternal',
    'canvas.fitScreen': 'Fit Screen',
    'canvas.zoomIn': 'Zoom In',
    'canvas.zoomOut': 'Zoom Out',
    'canvas.resetZoom': 'Reset Zoom',
    'canvas.settings': 'Display Settings',
    'canvas.change': 'Reset',

    // Visual Kinship Path Highlighting
    'kinpath.bannerPrefix': 'Connection Path:',
    'kinpath.commonAncestor': 'Common Ancestor',
    'kinpath.exitBtn': 'Exit Path View',
    'kinpath.changeBtn': 'Change Members',
    'kinpath.personABadge': 'Person A',
    'kinpath.personBBadge': 'Person B',
    'kinpath.commonAncestorBadge': 'Common Ancestor',
    'kinpath.stepBadge': 'Step {n}',
    'kinpath.showOnTreeBtn': 'Show Connection Path on Tree',
    'kinpath.showPaternalOnTreeBtn': 'Show Paternal Path on Tree',
    'kinpath.showMaternalOnTreeBtn': 'Show Maternal Path on Tree',

    // Kinship Calculator Modal
    'kinship.title': 'Smart Family Kinship Calculator',
    'kinship.badge': 'Lineage & Affinity',
    'kinship.subtitle': 'Analyze blood kinship, common ancestor, and step-by-step connection',
    'kinship.personA': 'First Person (Source):',
    'kinship.personB': 'Second Person (Target):',
    'kinship.male': 'Male',
    'kinship.female': 'Female',
    'kinship.searchInput': 'Search by name, father or birth year...',
    'kinship.swapTitle': 'Swap Source & Target',
    'kinship.samePerson': 'The same person is selected twice. Please choose two different members.',
    'kinship.relationOfWith': 'Relationship of {b} to {a}:',
    'kinship.dualBlood': 'Dual Blood Kinship (Paternal & Maternal)',
    'kinship.paternalBlood': 'Blood Kinship (Paternal)',
    'kinship.maternalBlood': 'Blood Kinship (Maternal)',
    'kinship.affinalMarriage': 'Affinal Kinship (By Marriage)',
    'kinship.paternalBranch': 'Paternal Lineage',
    'kinship.maternalBranch': 'Maternal Lineage',
    'kinship.active': 'Active',
    'kinship.stepsToCA': '{n} gen(s) to common ancestor',
    'kinship.distanceSummary': 'Distance to common ancestor: {n} generation(s)',
    'kinship.chainLength': 'Marriage chain length: {n} step(s)',
    'kinship.degreeLabel': 'Kinship Degree: {n}',
    'kinship.showBoth': 'Show Both Lineages (Paternal & Maternal)',
    'kinship.onlyPaternal': 'Paternal Only',
    'kinship.onlyMaternal': 'Maternal Only',
    'kinship.membersCount': '{n} members',
    'kinship.noPath': 'No recorded blood or marital path was found between these two members.',
    'kinship.explanationHeader': 'Calculation Basis & Lineage Details:',
    'kinship.close': 'Close',
    'kinship.focusPersonA': 'Locate on Tree',

    // Member Detail & Add/Edit
    'detail.living': 'Living',
    'detail.deceased': 'Deceased',
    'detail.lineageRoot': 'Lineage Root',
    'detail.officialId': 'Official Name:',
    'detail.edit': 'Edit Profile',
    'detail.proposeEdit': 'Propose Edit',
    'detail.delete': 'Delete',
    'detail.addRelatives': 'Add Relative:',
    'detail.addFather': '+ Father',
    'detail.addMother': '+ Mother',
    'detail.addSpouse': '+ Spouse',
    'detail.addChild': '+ Child',
    'detail.identitySection': 'Biographical Details',
    'detail.calendarLabel': 'Calendar:',
    'detail.protectedTitle': 'Profile Details Protected',
    'detail.protectedSubtitle': 'Protected for privacy',
    'detail.kinshipBtn': 'Check Kinship',
    'form.multilingualSection': 'Multilingual Names for Diaspora Relatives (Optional)',
    'form.firstNameEn': 'English First Name',
    'form.lastNameEn': 'English Last Name',
    'form.firstNameAr': 'Arabic First Name (الاسم بالعربية)',
    'form.lastNameAr': 'Arabic Last Name (اسم العائلة)',
    'form.multilingualHint': 'If left blank, names are automatically transliterated for diaspora relatives.',
  },
};

interface LanguageContextValue {
  language: AppLanguage;
  setLanguage: (lang: AppLanguage) => void;
  dir: 'rtl' | 'ltr';
  isRtl: boolean;
  t: (key: string, vars?: Record<string, string | number>) => string;
  tr: (fa: string, ar: string, en: string) => string;
}

const LanguageContext = createContext<LanguageContextValue>({
  language: 'fa',
  setLanguage: () => {},
  dir: 'rtl',
  isRtl: true,
  t: (key) => TRANSLATIONS.fa[key] || key,
  tr: (fa) => fa,
});

function getInitialLanguage(): AppLanguage {
  if (typeof window === 'undefined') return 'fa';
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'fa' || saved === 'ar' || saved === 'en') {
      return saved;
    }
    const params = new URLSearchParams(window.location.search);
    const qLang = params.get('lang');
    if (qLang === 'fa' || qLang === 'ar' || qLang === 'en') {
      return qLang;
    }
  } catch {}
  return 'fa';
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<AppLanguage>(getInitialLanguage);

  const setLanguage = useCallback((lang: AppLanguage) => {
    setLanguageState(lang);
    try {
      localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {}
  }, []);

  useEffect(() => {
    const dir = language === 'en' ? 'ltr' : 'rtl';
    if (typeof document !== 'undefined') {
      document.documentElement.lang = language;
      document.documentElement.dir = dir;
    }
  }, [language]);

  const t = useCallback(
    (key: string, vars?: Record<string, string | number>) => {
      let text = TRANSLATIONS[language]?.[key] || TRANSLATIONS.fa[key] || key;
      if (vars) {
        Object.entries(vars).forEach(([k, v]) => {
          text = text.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
        });
      }
      return text;
    },
    [language]
  );

  const tr = useCallback(
    (fa: string, ar: string, en: string) => {
      if (language === 'ar') return ar;
      if (language === 'en') return en;
      return fa;
    },
    [language]
  );

  const dir: 'rtl' | 'ltr' = language === 'en' ? 'ltr' : 'rtl';
  const isRtl = dir === 'rtl';

  return (
    <LanguageContext.Provider value={{ language, setLanguage, dir, isRtl, t, tr }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}
