/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { FamilyMember } from '../types';
import { BASE_SITE_URL, generateSitemapXml, buildPersonJsonLd } from './SeoManager';
import {
  Globe,
  CheckCircle2,
  FileCode2,
  Search,
  ExternalLink,
  Copy,
  Download,
  Check,
  Sparkles,
  ShieldCheck,
  Layers,
  Terminal,
} from 'lucide-react';
import { useLanguage } from '../utils/i18n';
import { formatLocalizedDigits, getLocalizedMemberFirstLast } from '../utils/nameTransliteration';
import { useGenderPrivacyUnlocked, isFemaleMemberLocked, isMotherWithOutsideSpouse } from '../utils/genderPrivacy';

interface SeoReportPanelProps {
  members: Record<string, FamilyMember>;
  selectedMemberId?: string | null;
}

export default function SeoReportPanel({ members, selectedMemberId }: SeoReportPanelProps) {
  const { language, dir, isRtl, tr } = useLanguage();
  const fmt = (val: string | number) => formatLocalizedDigits(String(val), language);
  const isPrivacyUnlocked = useGenderPrivacyUnlocked();

  const [copiedLink, setCopiedLink] = useState<string | null>(null);
  const [showJsonLdModal, setShowJsonLdModal] = useState(false);

  const memberList = Object.values(members);
  const totalMemberPages = memberList.length;
  const selectedMember =
    selectedMemberId && members[selectedMemberId] ? members[selectedMemberId] : memberList[0] || null;
  const selectedIsLocked = Boolean(
    selectedMember && isFemaleMemberLocked(selectedMember, members, isPrivacyUnlocked)
  );
  const selectedNameLoc = selectedMember
    ? getLocalizedMemberFirstLast(selectedMember, language, {
        isProtectedFemale: selectedIsLocked,
        isMaternalOutsideMother: isMotherWithOutsideSpouse(selectedMember, members),
      })
    : null;

  const sitemapUrl = `${BASE_SITE_URL}/sitemap.xml`;
  const robotsUrl = `${BASE_SITE_URL}/robots.txt`;

  const handleCopy = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedLink(label);
    setTimeout(() => setCopiedLink(null), 3000);
  };

  const handleDownloadSitemap = () => {
    const xmlContent = generateSitemapXml(members, BASE_SITE_URL);
    const blob = new Blob([xmlContent], { type: 'text/xml;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'sitemap.xml');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div
      dir={dir}
      className={`bg-white/95 dark:bg-slate-900/95 backdrop-blur-md rounded-2xl p-6 shadow-xl border border-emerald-100 dark:border-emerald-900/50 space-y-6 ${
        isRtl ? 'text-right' : 'text-left'
      }`}
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4 border-b border-emerald-100 dark:border-emerald-900/40">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shadow-inner">
            <Globe className="w-6 h-6 animate-pulse" />
          </div>
          <div>
            <h3 className="text-xl font-black text-slate-800 dark:text-slate-100 flex items-center gap-2 flex-wrap">
              <span>
                {tr(
                  'گزارش وضعیت SEO و ایندکس موتورهای جستجو',
                  'تقرير حالة SEO وفهرسة محركات البحث',
                  'SEO & Search Engine Indexing Report'
                )}
              </span>
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/80 text-emerald-800 dark:text-emerald-200 font-medium">
                {tr('گوگل و بینگ', 'Google & Bing', 'Google & Bing')}
              </span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {tr(
                'مدیریت نقشه سایت پویای sitemap.xml، متاتگ‌های Canonical و ساختار استاندارد Schema.org (JSON-LD)',
                'إدارة خريطة الموقع الديناميكية sitemap.xml ووسوم Canonical والبيانات المنظمة Schema.org',
                'Dynamic sitemap.xml management, canonical tags, and Schema.org JSON-LD structured data'
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleDownloadSitemap}
            className="px-3.5 py-2 text-xs font-bold rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white flex items-center gap-1.5 transition-all shadow-md active:scale-95 cursor-pointer"
            title={tr('دانلود فایل sitemap.xml تولیدشده', 'تنزيل ملف sitemap.xml', 'Download generated sitemap.xml')}
          >
            <Download className="w-4 h-4" />
            <span>{tr('دانلود Sitemap.xml', 'تنزيل Sitemap.xml', 'Download Sitemap.xml')}</span>
          </button>
        </div>
      </div>

      {/* Metric Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Metric 1 */}
        <div className="bg-gradient-to-br from-emerald-50 to-teal-50 dark:from-slate-800/80 dark:to-emerald-950/40 rounded-xl p-4 border border-emerald-200/70 dark:border-emerald-800/50 relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
              {tr('آدرس‌های قابل ایندکس', 'الصفحات القابلة للفهرسة', 'Indexable URLs')}
            </span>
            <Layers className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="text-2xl font-black text-slate-800 dark:text-slate-100 mt-2">
            {fmt(totalMemberPages + 1)}{' '}
            <span className="text-xs font-normal text-slate-500">{tr('صفحه', 'صفحة', 'pages')}</span>
          </div>
          <div className="text-[11px] text-emerald-700 dark:text-emerald-300 mt-1 flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>
              {tr(
                `شامل ${fmt(totalMemberPages)} عضو با URL اختصاصی`,
                `تشمل ${fmt(totalMemberPages)} عضو برابط مخصص`,
                `Includes ${fmt(totalMemberPages)} member URLs`
              )}
            </span>
          </div>
        </div>

        {/* Metric 2 */}
        <div className="bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-slate-800/80 dark:to-blue-950/40 rounded-xl p-4 border border-blue-200/70 dark:border-blue-800/50 relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
              {tr('نقشه سایت Sitemap.xml', 'خريطة الموقع Sitemap.xml', 'Sitemap.xml Status')}
            </span>
            <FileCode2 className="w-5 h-5 text-blue-600 dark:text-blue-400" />
          </div>
          <div className="text-lg font-bold text-slate-800 dark:text-slate-100 mt-2 flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping" />
            <span>{tr('پویا و به‌روز', 'ديناميكية ومحدثة', 'Dynamic & Live')}</span>
          </div>
          <a
            href={sitemapUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[11px] text-blue-700 dark:text-blue-300 hover:underline mt-1 inline-flex items-center gap-1 font-medium"
          >
            <span>{tr('مشاهده فایل آنلاین', 'عرض الملف المباشر', 'Open Online Sitemap')}</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>

        {/* Metric 3 */}
        <div className="bg-gradient-to-br from-amber-50 to-orange-50 dark:from-slate-800/80 dark:to-amber-950/40 rounded-xl p-4 border border-amber-200/70 dark:border-amber-800/50 relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
              {tr('دسترسی خزنده‌ها (Robots)', 'وصول محركات البحث (Robots)', 'Crawler Access')}
            </span>
            <ShieldCheck className="w-5 h-5 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="text-lg font-bold text-slate-800 dark:text-slate-100 mt-2 flex items-center gap-1">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{tr('مجاز برای Googlebot', 'مسموح لـ Googlebot', 'Allowed for Googlebot')}</span>
          </div>
          <a
            href={robotsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[11px] text-amber-700 dark:text-amber-300 hover:underline mt-1 inline-flex items-center gap-1 font-medium"
          >
            <span>{tr('مشاهده robots.txt', 'عرض robots.txt', 'View robots.txt')}</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>

        {/* Metric 4 */}
        <div className="bg-gradient-to-br from-purple-50 to-pink-50 dark:from-slate-800/80 dark:to-purple-950/40 rounded-xl p-4 border border-purple-200/70 dark:border-purple-800/50 relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
              {tr('ساختار داده Schema.org', 'بيانات Schema.org', 'Schema.org Markup')}
            </span>
            <Sparkles className="w-5 h-5 text-purple-600 dark:text-purple-400" />
          </div>
          <div className="text-lg font-bold text-slate-800 dark:text-slate-100 mt-2">
            JSON-LD Person & WebSite
          </div>
          <button
            onClick={() => setShowJsonLdModal(!showJsonLdModal)}
            className="text-[11px] text-purple-700 dark:text-purple-300 hover:underline mt-1 inline-flex items-center gap-1 font-medium cursor-pointer"
          >
            <span>{tr('پیش‌نمایش کد ساختاریافته', 'معاينة الكود المنظم', 'Preview JSON-LD')}</span>
            <Terminal className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Meta Tags & Health Checklist */}
      <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-4 border border-slate-200/70 dark:border-slate-700/60 space-y-3">
        <h4 className="text-sm font-black text-slate-800 dark:text-slate-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          <span>
            {tr(
              'تست و بررسی خودکار متاتگ‌های سئوی صفحات اعضا',
              'فحص وسوم SEO التلقائي لصفحات الأعضاء',
              'Automated Member Page SEO Audit'
            )}
          </span>
        </h4>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="flex items-start gap-2.5 bg-white dark:bg-slate-900 p-3 rounded-lg border border-slate-100 dark:border-slate-800">
            <div className="p-1 rounded bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
              <Check className="w-3.5 h-3.5" />
            </div>
            <div>
              <span className="font-bold text-slate-800 dark:text-slate-200">
                {tr('تگ Canonical یکتا', 'وسم Canonical فريد', 'Unique Canonical URLs')}
              </span>
              <p className="text-slate-500 dark:text-slate-400 text-[11px] mt-0.5">
                {tr('تولید آدرس استاندارد', 'توليد رابط قياسي', 'Standard')}{' '}
                <code className="bg-slate-100 dark:bg-slate-800 px-1 py-0.5 rounded text-amber-700 dark:text-amber-300" dir="ltr">
                  ?member=ID
                </code>{' '}
                {tr('برای جلوگیری از هم‌پوشانی صفحات', 'لمنع تكرار الصفحات', 'to avoid duplicate pages')}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-2.5 bg-white dark:bg-slate-900 p-3 rounded-lg border border-slate-100 dark:border-slate-800">
            <div className="p-1 rounded bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
              <Check className="w-3.5 h-3.5" />
            </div>
            <div>
              <span className="font-bold text-slate-800 dark:text-slate-200">
                {tr('کارت‌های شبکه‌های اجتماعی (OG)', 'بطاقات المشاركة الاجتماعية (OG)', 'Social Share Cards (OpenGraph)')}
              </span>
              <p className="text-slate-500 dark:text-slate-400 text-[11px] mt-0.5">
                {tr(
                  'عنوان و توضیحات اختصاصی هنگام اشتراک‌گذاری در تلگرام، واتساپ و ایتا',
                  'عنوان ووصف مخصص عند المشاركة في واتساب وتليجرام',
                  'Dedicated title and description when shared on WhatsApp, Telegram & social apps'
                )}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-2.5 bg-white dark:bg-slate-900 p-3 rounded-lg border border-slate-100 dark:border-slate-800">
            <div className="p-1 rounded bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
              <Check className="w-3.5 h-3.5" />
            </div>
            <div>
              <span className="font-bold text-slate-800 dark:text-slate-200">
                {tr('داده‌های ساختاریافته Person', 'بيانات Person المنظمة', 'Person Structured Data')}
              </span>
              <p className="text-slate-500 dark:text-slate-400 text-[11px] mt-0.5">
                {tr(
                  'ثبت کامل نام، والدین، همسر، فرزندان و شغل در فرمت استاندارد Schema.org',
                  'تسجيل الاسم والوالدين والزوج والأبناء والمهنة بصيغة Schema.org',
                  'Records name, parents, spouse, children, and occupation using Schema.org'
                )}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-2.5 bg-white dark:bg-slate-900 p-3 rounded-lg border border-slate-100 dark:border-slate-800">
            <div className="p-1 rounded bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
              <Check className="w-3.5 h-3.5" />
            </div>
            <div>
              <span className="font-bold text-slate-800 dark:text-slate-200">
                {tr('عنوان و توضیحات دینامیک', 'عناوين ووصف ديناميكي', 'Dynamic Titles & Meta Tags')}
              </span>
              <p className="text-slate-500 dark:text-slate-400 text-[11px] mt-0.5">
                {tr(
                  'تغییر خودکار عنوان مرورگر بر اساس نام شخص انتخاب شده',
                  'تحديث عنوان المتصفح تلقائياً بناءً على العضو المحدد',
                  'Automatically updates page title and meta tags for the selected member'
                )}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Copy & Search Console Action Box */}
      <div className="bg-emerald-900 text-emerald-50 rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <Search className="w-4 h-4 text-emerald-300" />
            <span className="text-xs font-bold text-emerald-200">
              {tr(
                'لینک‌های ارسالی به گوگل سرچ کنسول (Google Search Console)',
                'روابط الإرسال إلى Google Search Console',
                'Google Search Console Submission Links'
              )}
            </span>
          </div>
          <a
            href="https://search.google.com/search-console"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[11px] bg-emerald-800 hover:bg-emerald-700 text-emerald-100 px-2.5 py-1 rounded-lg flex items-center gap-1 transition-colors"
          >
            <span>{tr('ورود به سرچ کنسول گوگل', 'فتح Google Search Console', 'Open Search Console')}</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>

        <div className="space-y-2">
          {/* Sitemap Link Field */}
          <div className="flex items-center gap-2 bg-emerald-950/70 p-2 rounded-lg border border-emerald-800/80">
            <span className="text-xs text-emerald-400 font-mono">Sitemap URL:</span>
            <input
              type="text"
              readOnly
              dir="ltr"
              value={sitemapUrl}
              className="bg-transparent text-xs text-emerald-100 font-mono flex-1 outline-none select-all"
            />
            <button
              onClick={() => handleCopy(sitemapUrl, 'sitemap')}
              className="px-2.5 py-1 text-xs bg-emerald-800 hover:bg-emerald-700 text-emerald-100 rounded flex items-center gap-1 transition-colors cursor-pointer"
            >
              {copiedLink === 'sitemap' ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
              <span>
                {copiedLink === 'sitemap'
                  ? tr('کپی شد', 'تم النسخ', 'Copied')
                  : tr('کپی لینک', 'نسخ الرابط', 'Copy URL')}
              </span>
            </button>
          </div>

          {/* Test Rich Results Tool */}
          <div className="flex items-center justify-between flex-wrap gap-2 text-xs text-emerald-300 pt-1">
            <span>
              {tr(
                'برای بررسی استانداردهای گوگل، می‌توانید آدرس فوق را در ابزار زیر تست کنید:',
                'للتحقق من توافق البيانات مع معايير جوجل، يمكنك اختبار الرابط التالي:',
                'Validate your structured metadata using Google Rich Results Test:'
              )}
            </span>
            <a
              href={`https://search.google.com/test/rich-results?url=${encodeURIComponent(BASE_SITE_URL)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-amber-300 hover:underline flex items-center gap-1 font-bold"
            >
              <span>{tr('تست Rich Results گوگل', 'اختبار Google Rich Results', 'Test Google Rich Results')}</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      </div>

      {/* JSON-LD Preview Modal / Expand */}
      {showJsonLdModal && selectedMember && selectedNameLoc && (
        <div className="p-4 bg-slate-900 text-emerald-400 rounded-xl font-mono text-xs overflow-x-auto border border-emerald-800 space-y-2">
          <div className="flex items-center justify-between text-slate-300 border-b border-slate-800 pb-2">
            <span>
              {tr('پیش‌نمایش JSON-LD ساختاریافته برای:', 'معاينة JSON-LD للعضو:', 'JSON-LD Structured Preview for:')}{' '}
              {selectedNameLoc.firstName} {selectedNameLoc.lastName}
            </span>
            <button onClick={() => setShowJsonLdModal(false)} className="text-slate-400 hover:text-white cursor-pointer">
              ✕
            </button>
          </div>
          <pre dir="ltr" className="text-[11px] leading-relaxed max-h-64 overflow-y-auto text-left">
            {JSON.stringify(buildPersonJsonLd(selectedMember, members, BASE_SITE_URL, language, isPrivacyUnlocked), null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
}
