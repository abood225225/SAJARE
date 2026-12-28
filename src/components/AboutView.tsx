/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import {
  Award,
  BookOpen,
  Building2,
  Code,
  Globe,
  HeartHandshake,
  History,
  Landmark,
  MapPin,
  MessageCircle,
  Scroll,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { useLanguage } from '../utils/i18n';
import { APP_VERSION } from '../version';

export default function AboutView() {
  const { dir, isRtl, language, tr } = useLanguage();

  const ecosystemModules = [
    {
      icon: Users,
      tone: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
      title: tr('درختواره و طومار تبار', 'الشجرة والمخطوطة النسبية', 'Interactive Tree & Lineage Scroll'),
      desc: tr(
        'نمایش پویا و نسل‌به‌نسل شجره‌نامه، جستجوی پیشرفته، مرتب‌سازی بر اساس ریشه تبار، آمار جمعیتی و ثبت وقایع خانوادگی.',
        'عرض تفاعلي للأجيال مع بحث متقدم وترتيب حسب الجذور وإحصاءات العائلة.',
        'Interactive generational tree, smart search, lineage-root sorting, family stats, and milestone records.'
      ),
    },
    {
      icon: MessageCircle,
      tone: 'bg-sky-50 text-sky-700 border-sky-200/80',
      title: tr('گفتگوی خانوادگی (چت امن)', 'المحادثة العائلية الآمنة', 'Family Chat & Media Archive'),
      desc: tr(
        'اتاق‌های گفتگوی عمومی، گروهی و خصوصی با مدیریت هوشمند دانلود خودکار یا دستی فایل‌ها، تصاویر و پیام‌های صوتی.',
        'غرف محادثة عائلية آمنة مع تحكم مرن في تنزيل الملفات والوسائط.',
        'Public, group, and direct family rooms with configurable auto-download vs on-demand media loading.'
      ),
    },
    {
      icon: HeartHandshake,
      tone: 'bg-amber-50 text-amber-800 border-amber-200/80',
      title: tr('صندوق خیریه و قرض‌الحسنه چندشعبه‌ای', 'صناديق الخيرية والقرض الحسن', 'Multi-Branch Charity Funds'),
      desc: tr(
        'از صندوق خیریه و قرض‌الحسنه کاریان تا ساخت نسخه مستقل برای سایر شهرها و روستاها با رمز مدیر جداگانه، اعضا و درگاه پرداخت آنلاین اختصاصی.',
        'إمكانية إنشاء نسخ مستقلة لصندوق الخيرية لمدن وقرى أخرى مع مدير وبوابة دفع مستقلة.',
        'Karian Charity & Loan Fund plus instant cloning for other towns with isolated members, online payment links, and separate passcodes.'
      ),
    },
    {
      icon: BookOpen,
      tone: 'bg-teal-50 text-teal-800 border-teal-200/80',
      title: tr('محفل هفتگی قرآن‌خوانی چندشعبه‌ای', 'مجالس تلاوة القرآن الأسبوعية', 'Multi-Branch Quran Gatherings'),
      desc: tr(
        'برنامه‌ریزی میزبانان، اعلام آمادگی، ثبت گزارش جلسات و آرشیو تلاوت قرآن با قابلیت راه‌اندازی شعبه مستقل برای هر شهر و روستا.',
        'تنسيق الاستضافة وأرشفة تقارير التلاوة مع إمكانية إنشاء فروع للمدن الأخرى.',
        'Weekly host scheduling, attendance, session archives, and independent city/village Quran gathering branches.'
      ),
    },
    {
      icon: MapPin,
      tone: 'bg-rose-50 text-rose-700 border-rose-200/80',
      title: tr('آرامستان و مزار درگذشتگان چندشعبه‌ای', 'خرائط المقابر وأضرحة المتوفين', 'Multi-Branch Cemetery Maps'),
      desc: tr(
        'نقشه ماهواره‌ای و PDF آرامستان کاریان همراه با امکان تعریف آرامستان مستقل، آپلود نقشه و ثبت مشخصات مزار برای سایر شهرها.',
        'خريطة مقبرة كاريان مع إمكانية إضافة مقابر مستقلة للمدن والقرى الأخرى.',
        'Satellite & PDF cemetery maps for Karian and cloneable cemetery directories with custom GPS and grave records for other towns.'
      ),
    },
    {
      icon: ShieldCheck,
      tone: 'bg-stone-100 text-stone-700 border-stone-200',
      title: tr('حریم خصوصی، سه‌زبانه و نصب آفلاین', 'الخصوصية وتعدد اللغات', 'Privacy, Multilingual & PWA'),
      desc: tr(
        'پشتیبانی کامل از زبان‌های فارسی، عربی و انگلیسی، قفل امنیتی بخش‌ها، حفظ حریم خصوصی بانوان و قابلیت نصب روی موبایل.',
        'دعم اللغات الثلاث مع حماية الخصوصية وإمكانية التثبيت كتطبيق على الهاتف.',
        'Full Persian, Arabic & English support, section passcodes, privacy controls, and installable mobile PWA experience.'
      ),
    },
  ];

  const versionLabel = language === 'en' ? `v${APP_VERSION}` : `نسخه ${APP_VERSION}`;

  return (
    <div
      dir={dir}
      className="w-full h-full overflow-y-auto bg-gradient-to-b from-[#FAF7F2] via-[#F6F2EA] to-[#EFEAE0] p-4 sm:p-6 md:p-8"
      id="about-view-root"
    >
      <div
        className={`max-w-5xl mx-auto space-y-6 pb-8 animate-in fade-in slide-in-from-bottom-4 duration-500 ${
          isRtl ? 'text-right' : 'text-left'
        }`}
      >
        {/* Heritage Hero Banner */}
        <div
          className="relative overflow-hidden rounded-[2rem] bg-gradient-to-bl from-[#1E3A2F] via-[#2C4E3E] to-[#566246] p-6 sm:p-9 text-white shadow-xl border border-emerald-900/20"
          id="about-hero"
        >
          <div className="absolute -top-16 -left-16 w-64 h-64 rounded-full bg-amber-300/10 blur-3xl pointer-events-none" />
          <div className="absolute -bottom-20 -right-12 w-72 h-72 rounded-full bg-emerald-300/10 blur-3xl pointer-events-none" />

          <div className="relative flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="space-y-3.5 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 bg-white/15 backdrop-blur-xs border border-white/20 px-3 py-1 rounded-full text-[11px] font-bold tracking-wide">
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  {tr('پورتال جامع میراث و همکاری خاندان', 'المنظومة الرقمية الشاملة للعائلة', 'Unified Digital Heritage & Community Portal')}
                </span>
                <span className="inline-flex items-center gap-1 bg-amber-400/20 border border-amber-300/35 text-amber-200 px-2.5 py-1 rounded-full text-[10px] font-extrabold">
                  <Globe className="w-3 h-3" />
                  {versionLabel}
                </span>
              </div>

              <h2 className="text-2xl sm:text-3xl md:text-4xl font-black tracking-tight leading-tight">
                {tr('شجره‌نامه خانوادگی صدیقی کاریان', 'شجرة عائلة الصديقي في كاريان', 'Seddiqi Family Tree of Karian')}
              </h2>

              <p className="text-emerald-50/90 text-xs sm:text-sm leading-relaxed max-w-2xl">
                {tr(
                  'بستری ماندگار و مدرن برای حفظ اصالت، پیوندهای خانوادگی، مستندات تاریخی و مدیریت یکپارچه خدمات اجتماعی خاندان صدیقی در کاریان کهن و سایر شهرها و روستاهای هم‌پیمان.',
                  'منصة حديثة وخالدة لحفظ الأصالة وصلات الرحم والوثائق التاريخية وإدارة الخدمات الاجتماعية لعائلة الصديقي في كاريان وسائر المدن والقرى.',
                  'A modern enduring archive preserving the heritage, lineage, historical manuscripts, and multi-city community initiatives of the Seddiqi family from historic Karian.'
                )}
              </p>
            </div>

            <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-3xl bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center shadow-inner shrink-0">
              <Landmark className="w-10 h-10 sm:w-12 sm:h-12 text-amber-300" />
            </div>
          </div>

          {/* Highlight Strip */}
          <div className="relative mt-6 pt-5 border-t border-white/15 grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
            <div className="rounded-2xl bg-white/10 border border-white/10 px-3 py-2.5">
              <div className="text-sm sm:text-base font-black text-amber-300">
                {tr('۶ سامانه', '٦ أنظمة', '6 Modules')}
              </div>
              <div className="text-[10px] text-emerald-50/80 font-medium mt-0.5">
                {tr('در یک پلتفرم یکپارچه', 'في منصة واحدة', 'One Unified Portal')}
              </div>
            </div>
            <div className="rounded-2xl bg-white/10 border border-white/10 px-3 py-2.5">
              <div className="text-sm sm:text-base font-black text-amber-300">
                {tr('چندشعبه‌ای', 'متعدد الفروع', 'Multi-City')}
              </div>
              <div className="text-[10px] text-emerald-50/80 font-medium mt-0.5">
                {tr('صندوق، قرآن و آرامستان', 'خيرية وقرآن ومقابر', 'Charity, Quran & Cemetery')}
              </div>
            </div>
            <div className="rounded-2xl bg-white/10 border border-white/10 px-3 py-2.5">
              <div className="text-sm sm:text-base font-black text-amber-300">
                {tr('۳ زبانه', '٣ لغات', '3 Languages')}
              </div>
              <div className="text-[10px] text-emerald-50/80 font-medium mt-0.5">
                {tr('فارسی • عربی • انگلیسی', 'فارسي • عربي • إنجليزي', 'FA • AR • EN')}
              </div>
            </div>
            <div className="rounded-2xl bg-white/10 border border-white/10 px-3 py-2.5">
              <div className="text-sm sm:text-base font-black text-amber-300">
                {tr('همیشه‌همراه', 'متاح دائماً', 'Always Synced')}
              </div>
              <div className="text-[10px] text-emerald-50/80 font-medium mt-0.5">
                {tr('موبایل، دسکتاپ و PWA', 'هاتف وحاسوب', 'Web & Mobile PWA')}
              </div>
            </div>
          </div>
        </div>

        {/* Modern Ecosystem Showcase */}
        <section className="space-y-3.5" id="about-ecosystem">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-2">
              <Building2 className="w-5 h-5 text-emerald-800" />
              <h3 className="text-base sm:text-lg font-black text-stone-900">
                {tr('امکانات و بخش‌های به‌روز سامانه', 'أبرز أقسام ومزايا المنظومة', 'Updated Platform Ecosystem')}
              </h3>
            </div>
            <span className="text-[11px] font-bold text-stone-500">
              {tr('قابل گسترش برای شهرها و روستاهای دیگر بدون برنامه‌نویسی', 'قابل للتوسع لمدن وقرى أخرى بدون برمجة', 'Expandable to other cities & villages without coding')}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {ecosystemModules.map((mod, idx) => {
              const Icon = mod.icon;
              return (
                <div
                  key={idx}
                  className="bg-white/95 border border-stone-200/80 rounded-2xl p-5 shadow-xs hover:shadow-md hover:border-emerald-300/70 transition-all flex flex-col gap-3"
                >
                  <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${mod.tone}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="space-y-1.5">
                    <h4 className="text-sm font-extrabold text-stone-900">{mod.title}</h4>
                    <p className="text-xs text-stone-600 leading-relaxed">{mod.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Attribution & Tribute Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5" id="about-grid">
          {/* Developer Card */}
          <div
            className="bg-white border border-stone-200/90 rounded-2xl p-6 shadow-xs flex flex-col gap-4 hover:shadow-md transition-shadow"
            id="about-card-dev"
          >
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-emerald-50 border border-emerald-200/70 rounded-xl text-emerald-800">
                <Code className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-extrabold text-stone-900 text-sm">
                  {tr('تهیه، معماری و توسعه سامانه', 'تصميم وتطوير المنظومة', 'Design & Engineering')}
                </h3>
                <p className="text-[11px] text-stone-500 mt-0.5">
                  {tr('مدیریت فنی و مهندسی نرم‌افزار', 'إدارة وتطوير البرمجيات', 'Software Architecture & Curation')}
                </p>
              </div>
            </div>
            <div className="border-t border-stone-100" />
            <p className="text-xs sm:text-[13px] text-stone-700 leading-relaxed">
              {tr(
                'این سامانه هوشمند و تعاملی توسط ',
                'تم تصميم وتطوير هذه المنظومة التفاعلية الذكية بواسطة ',
                'This interactive family heritage platform was engineered by '
              )}
              <strong className="text-emerald-800 font-black">
                {tr('عبدالله عبدالخالق صدیقی', 'عبد الله عبد الخالق الصديقي', 'Abdollah Abdalkhaleq Seddiqi')}
              </strong>
              {tr(
                ' با هدف دیجیتالی‌سازی، مصورسازی پویا، حفظ حریم خصوصی و فراهم‌آوردن بستر یکپارچه برای خدمات جمعی خاندان صدیقی و روستاهای هم‌پیمان طراحی و به‌صورت مستمر به‌روزرسانی می‌شود.',
                ' بهدف رقمنة شجرة عائلة الصديقي وعرضها بصورة تفاعلية حديثة، وتيسير الوصول إلى بيانات الأنساب والخدمات الاجتماعية للأجيال الحالية والمغتربين.',
                ' to digitize and interactively visualize the Seddiqi family genealogy while powering community services across Karian and partner towns worldwide.'
              )}
            </p>
          </div>

          {/* Acknowledgement Card */}
          <div
            className="bg-white border border-amber-200/80 rounded-2xl p-6 shadow-xs flex flex-col gap-4 hover:shadow-md transition-shadow"
            id="about-card-acknowledgement"
          >
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-amber-50 border border-amber-200/80 rounded-xl text-amber-800">
                <Award className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-extrabold text-stone-900 text-sm">
                  {tr('بزرگداشت و سپاس ویژه', 'تقدير وامتنان خاص', 'Special Tribute & Gratitude')}
                </h3>
                <p className="text-[11px] text-stone-500 mt-0.5">
                  {tr('پژوهش، شجره‌نویسی و گردآوری تاریخی', 'البحث والتوثيق التاريخي', 'Historical Research & Compilation')}
                </p>
              </div>
            </div>
            <div className="border-t border-amber-100" />
            <p className="text-xs sm:text-[13px] text-stone-700 leading-relaxed">
              {tr(
                'با ادای احترام، مراتب سپاس بی‌پایان خود را تقدیم می‌داریم به روح بلندمرتبه و گران‌قدر ',
                'نتقدم بخالص التقدير والوفاء لروح المغفور له بإذن الله ',
                'With deepest respect and gratitude, we honor the blessed memory of '
              )}
              <strong className="text-stone-900 font-black">
                {tr(
                  'مرحوم شیخ محمد سعید بن شیخ عبدالغنی صدیقی',
                  'المرحوم الشيخ محمد سعيد بن الشيخ عبد الغني الصديقي',
                  'the late Sheikh Mohammad Saeed ibn Sheikh Abdolghani Seddiqi'
                )}
              </strong>
              {tr(
                ' که در سالیان گذشته با همتی ستودنی و تلاشی خستگی‌ناپذیر، کار پژوهش مکتوب، شجره‌نویسی سنتی و گردآوری ارزشمند اطلاعات اولیه این شجره را به انجام رساندند. بی‌تردید، میراث باارزش ایشان زیربنای اصلی خلق این سامانه بوده است. روحشان شاد و قرین رحمت الهی باد.',
                ' الذي بذل جهوداً مباركة ومخلصة في البحث الميداني وتدوين المشجرات الورقية القديمة وحفظ معلومات النسب التأسيسية لهذه الشجرة الكريمة. رحمه الله وأسكنه فسيح جناته.',
                ', whose tireless historical research and handwritten genealogical manuscripts laid the essential foundation for this entire digital family tree. May his soul rest in eternal peace.'
              )}
            </p>
          </div>
        </div>

        {/* Seddiqi Family & Karyan Historical Dossier */}
        <div
          className="bg-white border border-stone-200/90 rounded-3xl p-6 sm:p-7 shadow-xs space-y-5"
          id="about-card-family"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-emerald-50 border border-emerald-200/70 rounded-xl text-emerald-800">
                <Landmark className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-black text-stone-900 text-base sm:text-lg">
                  {tr(
                    'درباره خاندان شریف صدیقی و روستای تاریخی کاریان',
                    'عن عائلة الصديقي الكريمة وبلدة كاريان التاريخية',
                    'About the Seddiqi Family & Historic Karian'
                  )}
                </h3>
                <p className="text-xs text-stone-500 mt-0.5">
                  {tr(
                    'شناسنامه تاریخی، اصالت فرهنگی، جغرافیا و جایگاه اجتماعی',
                    'الهوية التاريخية والأصالة الثقافية والجغرافيا والمكانة الاجتماعية',
                    'Historical identity, cultural heritage, geography & social standing'
                  )}
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 bg-amber-50 border border-amber-200 text-amber-800 text-[11px] px-3 py-1 rounded-full font-bold">
              <Sparkles className="w-3.5 h-3.5 text-amber-600" />
              {tr('قدمت و اصالت چندصدساله', 'أصالة وتاريخ يمتد لقرون', 'Centuries of Heritage')}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs sm:text-[13px] text-stone-700 leading-relaxed">
            {/* Section 1: History of Karyan */}
            <div className="space-y-3 bg-[#FBF9F5] p-5 rounded-2xl border border-stone-200/70">
              <div className="flex items-center gap-2 text-emerald-800 font-extrabold text-sm">
                <History className="w-4 h-4 shrink-0" />
                <h4>
                  {tr(
                    '۱. پیشینه تاریخی و عظمت دیار کهن کاریان',
                    '١. الجذور التاريخية ومكانة كاريان العريقة',
                    '1. Historical Legacy of Ancient Karian'
                  )}
                </h4>
              </div>
              <p>
                {tr(
                  'روستای تاریخی کاریان (واقع در دشت بزرگ کاریان، از توابع بخش جویم شهرستان لارستان در جنوب استان فارس)، یکی از پرافتخارترین و قدیمی‌ترین کانون‌های حضارتی و مذهبی فلات ایران محسوب می‌شود.',
                  'تُعد بلدة كاريان التاريخية (الواقعة في سهل كاريان الكبير، التابعة لقضاء جويم في محافظة لارستان جنوب إيران) من أعرق المراكز الحضارية والعلمية القديمة.',
                  'The historic village of Karian (located in the great plain of Karian, Juyom district, Larestan county in southern Fars province, Iran) is one of the oldest and most storied cultural and spiritual centers of the region.'
                )}
              </p>
              <p>
                {tr(
                  'شهرت کاریان در تاریخ باستان گره خورده است با آتشکده آذر فرنبغ (کاریان)؛ این آتشکده عظیم، یکی از ۳ آتشکده اعظم و مقدس دوران ساسانیان و مخصوص طبقه موبدان، دانشمندان و روحانیون ایران‌زمین بوده است.',
                  'يرتبط اسم كاريان في التاريخ القديم بمعبد آذر فرنبغ الشهير، إضافة إلى مكانتها العلمية والاجتماعية البارزة في جنوب فارس عبر القرون.',
                  'In antiquity, Karian was renowned as the site of the grand Adur Farnbag sanctuary, as well as the historic Shah-Neshin fortress, caravanserais, qanat water networks, and historic reservoirs.'
                )}
              </p>
              <p>
                {tr(
                  'آثار باستانی باشکوهی همچون قلعه شاه‌نشین کاریان، کاروانسراهای کهن، شبکه قنات‌های تاریخی و برکه‌ها گواهی بر مهندسی پیشرفته و رونق تجاری این دیار است.',
                  'وتشهد المعالم التاريخية مثل قلعة شاه نشين والقنوات المائية والآبار التراثية على الازدهار التجاري والعمراني العريق للبلدة.',
                  'Its ancient architectural monuments stand as enduring testimony to centuries of engineering, scholarship, and thriving regional commerce.'
                )}
              </p>
            </div>

            {/* Section 2: Seddiqi Family Lineage */}
            <div className="space-y-3 bg-[#FBF9F5] p-5 rounded-2xl border border-stone-200/70">
              <div className="flex items-center gap-2 text-emerald-800 font-extrabold text-sm">
                <Scroll className="w-4 h-4 shrink-0" />
                <h4>
                  {tr(
                    '۲. جایگاه دینی، علمی و اجتماعی خاندان صدیقی',
                    '٢. المكانة الدينية والعلمية والاجتماعية لعائلة الصديقي',
                    '2. Religious, Scholarly & Social Heritage'
                  )}
                </h4>
              </div>
              <p>
                {tr(
                  'خاندان بزرگ صدیقی یکی از اصیل‌ترین و برجسته‌ترین طوایف منطقه لارستان و جویم به شمار می‌آید. بزرگان و نیاکان این خاندان از دیرباز به عنوان مشایخ، علما، قضاة و مراجع دینی و اخلاقی در جنوب فارس و بنادر سواحل خلیج فارس مرجع و پناهگاه مردم بوده‌اند.',
                  'تُعد عائلة الصديقي من أعرق العائلات العلمية في منطقتي لارستان وجويم، وقد عُرف أجدادها عبر الأجيال بالعلم والفضل والقضاء وإصلاح ذات البين في جنوب فارس وسواحل الخليج.',
                  'The Seddiqi family is among the most respected scholarly lineages of Larestan and Juyom, long revered across southern Iran and the Persian Gulf coast for religious scholarship, mediation, and community leadership.'
                )}
              </p>
              <p>
                {tr(
                  'بر اساس مستندات و روایات تاریخی، نیاکان و اجداد شیوخ کاریان در سیر مهاجرت‌های تاریخی خود از سرزمین حجاز به ایران آمده و ابتدا در شهر خفر متمکن گردیدند؛ منطقه‌ای که حضرت شیخ علی خلیفه در سده‌های هفتم تا هشتم هجری قمری در آنجا زیسته و سپس نوادگان ایشان به کاریان آمدند.',
                  'وبحسب الوثائق والروايات التاريخية، هاجر الأجداد الأوائل لشيوخ كاريان من الحجاز واستقروا أولاً في خفر حيث عاش الشيخ علي خليفة في القرنين السابع والثامن الهجريين، ثم انتقل أحفاده إلى كاريان لنشر العلم والهداية.',
                  'According to historical chronicles, the ancestors of the Sheikhs of Karian migrated from the Hijaz first to Khafr—where Sheikh Ali Khalifeh taught during the 7th–8th centuries AH—before his descendants settled in Karian.'
                )}
              </p>
              <p>
                {tr(
                  'مردمان خاندان صدیقی به تدیّن، دانش‌پژوهی، صلح‌جویی و بخشندگی اشتهار داشته و در تأسیس مساجد، مدارس دینی و نگهداری نسخ خطی نفیس نقش بسزایی داشته‌اند.',
                  'واشتهرت الأسرة بالتدين والعلم والكرم وتأسيس المساجد والمدارس الدينية وحفظ المخطوطات التراثية وخدمة المجتمع.',
                  'Throughout generations, the family has been known for piety, hospitality, establishing mosques and schools, and preserving priceless historical manuscripts.'
                )}
              </p>
            </div>
          </div>

          {/* Section 3: Modern Diaspora & Continuity */}
          <div className="bg-emerald-50/70 border border-emerald-200/70 rounded-2xl p-5 text-xs sm:text-[13px] text-stone-700 leading-relaxed space-y-2">
            <div className="flex items-center gap-2 text-emerald-900 font-extrabold text-sm">
              <MapPin className="w-4 h-4 shrink-0" />
              <h4>
                {tr(
                  '۳. گستره جغرافیایی، انسجام خانوادگی و نگاه به آینده',
                  '٣. الانتشار الجغرافي والترابط العائلي للمغتربين',
                  '3. Global Diaspora & Future Unity'
                )}
              </h4>
            </div>
            <p>
              {tr(
                'امروزه با وجود گذر زمان و مهاجرت برخی از اعضای خاندان به شهرهای مختلف ایران و کشورهای حاشیه خلیج فارس و جهان، پیوند عاطفی و هویت کاریانی این فامیل همچنان استوار مانده است.',
                'واليوم، رغم انتشار أفراد العائلة في مختلف المدن الإيرانية ودول الخليج والعالم، لا تزال الروابط العائلية والهوية الكاريانية راسخة ومتينة.',
                'Today, as members of the family live across Iran, the Persian Gulf states, Europe, and North America, this digital platform keeps kinship bonds strong across borders and generations.'
              )}
            </p>
            <p>
              {tr(
                'سامانه شجره‌نامه دیجیتال صدیقی گامی در جهت تحکیم صله رحم، انتقال تاریخچه نیاکان به نسل جوان و ایجاد بستری مشترک و قابل تکثیر برای همکاری‌های اجتماعی تمامی شاخه‌ها و روستاهای منطقه است.',
                'تُعد شجرة الصديقي الرقمية خطوة حديثة لتعزيز صلة الرحم ونقل تاريخ الأجداد للأبناء وتوحيد فروع العائلة والبلدات الشقيقة.',
                'The Seddiqi Digital Family Tree bridges distance and language so every relative—and partner village—can preserve roots and collaborate together.'
              )}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
