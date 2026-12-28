/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Trees,
  Megaphone,
  HandCoins,
  Compass,
  GitBranch,
  FileText,
  CalendarHeart,
  BarChart2,
  ArrowUpLeft,
  ArrowUpRight,
  Search,
  User,
  Scale,
} from 'lucide-react';
import { CommunityAd, CommunityAdsSettings, DEFAULT_COMMUNITY_ADS_SETTINGS, FamilyMember, FeaturesVisibilityConfig } from '../types';
import { subscribeToCommunityAds, subscribeToCommunityAdsSettings } from '../firebase';
import { useLanguage } from '../utils/i18n';
import { formatLocalizedDigits, getLocalizedMemberFullName, getLocalizedText } from '../utils/nameTransliteration';
import { isFemaleMemberLocked, useGenderPrivacyUnlocked } from '../utils/genderPrivacy';
import OnThisDayWidget from './OnThisDayWidget';
import type { CommandActionId } from './CommandPaletteModal';

interface HeritageOverviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  members: Record<string, FamilyMember>;
  featuresVisibility: FeaturesVisibilityConfig;
  onSelectMember: (memberId: string) => void;
  onExecuteAction: (action: CommandActionId) => void;
  onOpenAd: (adId: string | null) => void;
  onOpenQuickSearch: () => void;
}

export default function HeritageOverviewModal({
  isOpen,
  onClose,
  members,
  featuresVisibility,
  onSelectMember,
  onExecuteAction,
  onOpenAd,
  onOpenQuickSearch,
}: HeritageOverviewModalProps) {
  const { language, dir, isRtl, tr } = useLanguage();
  const isGenderUnlocked = useGenderPrivacyUnlocked();
  const toDigits = (val: number | string) => formatLocalizedDigits(val, language);
  const ArrowIcon = isRtl ? ArrowUpLeft : ArrowUpRight;

  const [ads, setAds] = useState<CommunityAd[]>([]);
  const [adsSettings, setAdsSettings] = useState<CommunityAdsSettings>(DEFAULT_COMMUNITY_ADS_SETTINGS);

  useEffect(() => {
    if (!isOpen) return;
    const unsubAds = subscribeToCommunityAds((rows) => setAds(rows));
    const unsubSettings = subscribeToCommunityAdsSettings((s) => setAdsSettings(s));
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      unsubAds();
      unsubSettings();
      window.removeEventListener('keydown', onKey);
    };
  }, [isOpen, onClose]);

  const stats = useMemo(() => {
    const list = Object.values(members).filter((m) => m && m.id);
    const total = list.length;
    const living = list.filter((m) => !m.isDeceased).length;
    let docsCount = 0;
    let mediaCount = 0;
    for (const m of list) {
      if (Array.isArray(m.documents)) docsCount += m.documents.length;
      if (Array.isArray(m.audioMemories)) mediaCount += m.audioMemories.length;
      if (Array.isArray(m.videoMemories)) mediaCount += m.videoMemories.length;
      if (m.avatar) mediaCount += 1;
    }

    // Approximate generation depth from roots
    const depthCache = new Map<string, number>();
    const getDepth = (id: string, stack = new Set<string>()): number => {
      if (depthCache.has(id)) return depthCache.get(id)!;
      if (stack.has(id)) return 1;
      const node = members[id];
      if (!node || !node.fatherId || !members[node.fatherId]) {
        depthCache.set(id, 1);
        return 1;
      }
      stack.add(id);
      const d = 1 + getDepth(node.fatherId, stack);
      stack.delete(id);
      depthCache.set(id, d);
      return d;
    };
    let maxGen = 0;
    for (const m of list) {
      const d = getDepth(m.id);
      if (d > maxGen) maxGen = d;
    }

    return { total, living, maxGen, archiveCount: docsCount + mediaCount };
  }, [members]);

  const featuredProfiles = useMemo(() => {
    const score = (m: FamilyMember) =>
      (m.avatar ? 3 : 0) +
      (m.bio ? 2 : 0) +
      (Array.isArray(m.documents) ? m.documents.length * 2 : 0) +
      (Array.isArray(m.audioMemories) ? m.audioMemories.length * 2 : 0) +
      (Array.isArray(m.videoMemories) ? m.videoMemories.length * 2 : 0);
    return Object.values(members)
      .filter((m) => m && m.id && !isFemaleMemberLocked(m, members, isGenderUnlocked))
      .sort((a, b) => score(b) - score(a))
      .slice(0, 6);
  }, [members, isGenderUnlocked]);

  const featuredAds = useMemo(() => {
    const limit = Math.max(1, Math.min(3, adsSettings.maxDisplayedAds || 3));
    return ads.filter((a) => a.status === 'active').slice(0, limit);
  }, [ads, adsSettings.maxDisplayedAds]);

  const quickTools = useMemo(() => {
    const items: Array<{ id: CommandActionId; label: string; desc: string; icon: React.ReactNode; show: boolean }> = [
      {
        id: 'charity',
        label: tr('صندوق خیریه', 'صندوق الخيرية', 'Charity Fund'),
        desc: tr('واریز، قرض‌الحسنه و گزارش‌ها', 'المساهمات والقروض', 'Contributions & loans'),
        icon: <HandCoins className="w-5 h-5 text-[#1B4332] dark:text-emerald-400" />,
        show: featuresVisibility.showCharityFund !== false,
      },
      {
        id: 'ads',
        label: adsSettings.sectionTitle || tr('تبلیغات شما', 'إعلاناتكم', 'Your Ads'),
        desc: tr('معرفی کسب‌وکار اعضا و دیگران', 'إعلانات المجتمع', 'Community showcase'),
        icon: <Megaphone className="w-5 h-5 text-[#9A6B2F] dark:text-amber-400" />,
        show: featuresVisibility.showCommunityAds !== false,
      },
      {
        id: 'cemetery',
        label: tr('آرامستان کاریان', 'مقبرة كاريان', 'Karian Cemetery'),
        desc: tr('نقشه و موقعیت مزار بزرگان', 'خريطة القبور', 'Historical grave map'),
        icon: <Compass className="w-5 h-5 text-[#1B4332] dark:text-emerald-400" />,
        show: featuresVisibility.showKarianCemetery !== false,
      },
      {
        id: 'kinship',
        label: tr('نسبت فامیلی', 'صلة القرابة', 'Kinship'),
        desc: tr('محاسبه نسبت میان دو عضو', 'حساب القرابة', 'Relationship finder'),
        icon: <GitBranch className="w-5 h-5 text-[#9A6B2F] dark:text-amber-400" />,
        show: featuresVisibility.showKinshipCalculator !== false,
      },
      {
        id: 'documents',
        label: tr('آرشیو اسناد', 'أرشيف الوثائق', 'Documents'),
        desc: tr('مدارک و دست‌خط‌های تاریخی', 'الوثائق التاريخية', 'Historical archives'),
        icon: <FileText className="w-5 h-5 text-[#1B4332] dark:text-emerald-400" />,
        show: featuresVisibility.showReportsTab !== false && featuresVisibility.showDocumentsTab !== false,
      },
      {
        id: 'inheritance',
        label: tr('ارث شرعی (شافعی)', 'الميراث (شافعي)', 'Inheritance'),
        desc: tr('محاسبه سهم‌الارث وراث', 'تقسيم الميراث', 'Shafi’i share calculator'),
        icon: <Scale className="w-5 h-5 text-[#9A6B2F] dark:text-amber-400" />,
        show: featuresVisibility.showShafiiInheritance !== false,
      },
      {
        id: 'reunion',
        label: tr('همایش خاندان', 'الملتقى العائلي', 'Reunion'),
        desc: tr('اطلاعات و ثبت‌نام دیدار', 'تسجيل الملتقى', 'Family event hub'),
        icon: <CalendarHeart className="w-5 h-5 text-[#1B4332] dark:text-emerald-400" />,
        show: featuresVisibility.showReunionHub !== false,
      },
      {
        id: 'reports',
        label: tr('گزارش و آمار', 'التقارير', 'Reports'),
        desc: tr('طومار نسب و نمودارهای خاندان', 'الرسوم والطومار', 'Stats & lineage scroll'),
        icon: <BarChart2 className="w-5 h-5 text-[#9A6B2F] dark:text-amber-400" />,
        show: featuresVisibility.showReportsTab !== false,
      },
    ];
    return items.filter((i) => i.show).slice(0, 6);
  }, [featuresVisibility, adsSettings.sectionTitle, tr]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[9990] bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4 animate-in fade-in duration-150"
      onClick={onClose}
      id="heritage-overview-overlay"
      role="dialog"
      aria-modal="true"
    >
      <div
        dir={dir}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl max-h-[92dvh] sm:max-h-[88vh] glass-surface rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-bottom sm:zoom-in-95 duration-200"
        id="heritage-overview-modal"
      >
        {/* Mobile grab bar */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-1">
          <div className="w-10 h-1 rounded-full bg-stone-400/50 dark:bg-slate-600" />
        </div>

        {/* Clean Editorial Header */}
        <div className="flex items-center justify-between gap-4 px-5 sm:px-7 py-4 border-b border-stone-200/80 dark:border-slate-700/70 shrink-0">
          <div className="min-w-0">
            <h2 className="text-lg sm:text-xl font-extrabold text-natural-dark dark:text-white tracking-tight truncate">
              {tr('پیشخوان خاندان صدیقی', 'لوحة عائلة الصديقي', 'Seddiqi Heritage Hub')}
            </h2>
            <p className="text-xs text-natural-sub mt-0.5 truncate">
              {tr('خلاصه آمار، دسترسی سریع به امکانات و تازه‌ترین مطالب', 'ملخص الإحصاءات والوصول السريع', 'Snapshot metrics, quick tools and recent updates')}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenQuickSearch();
              }}
              className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 py-2 rounded-xl bg-[#1B4332] hover:bg-[#143326] text-white text-xs font-bold transition-colors cursor-pointer shrink-0 whitespace-nowrap"
            >
              <Search className="w-3.5 h-3.5 text-amber-200 shrink-0" />
              <span>{tr('جستجوی سریع', 'بحث سريع', 'Quick Search')}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-natural-sub hover:text-natural-dark hover:bg-stone-200/60 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label={tr('بستن', 'إغلاق', 'Close')}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-7 space-y-8">
          {/* 4-Column Tabular KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4 tabular-nums-all">
            {[
              { label: tr('اعضای ثبت‌شده', 'الأعضاء المسجلون', 'Total Members'), value: toDigits(stats.total) },
              { label: tr('در قید حیات', 'على قيد الحياة', 'Living Members'), value: toDigits(stats.living) },
              { label: tr('عمق نسل‌ها', 'عدد الأجيال', 'Generations'), value: toDigits(stats.maxGen) },
              { label: tr('عکس، صدا و سند', 'الوثائق والوسائط', 'Media & Archives'), value: toDigits(stats.archiveCount) },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-2xl bg-white/75 dark:bg-slate-900/60 border border-stone-200/80 dark:border-slate-700/60 px-4 py-4"
              >
                <div className="text-2xl sm:text-3xl font-extrabold text-[#1B4332] dark:text-amber-300 tabular-nums leading-none">
                  {kpi.value}
                </div>
                <div className="text-xs font-medium text-natural-sub mt-2">{kpi.label}</div>
              </div>
            ))}
          </div>

          {/* On This Day Solar & Lunar Calendar / Memorials */}
          <OnThisDayWidget
            members={members}
            onSelectMember={(memberId) => {
              onSelectMember(memberId);
              onClose();
            }}
          />

          {/* Quick Tools Grid */}
          <section className="space-y-3.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-natural-dark dark:text-slate-100">
                {tr('دسترسی سریع به بخش‌ها', 'وصول سريع للأقسام', 'Quick Access')}
              </h3>
              <button
                type="button"
                onClick={() => {
                  onExecuteAction('tree');
                  onClose();
                }}
                className="text-xs font-semibold text-[#1B4332] dark:text-emerald-400 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <Trees className="w-3.5 h-3.5" />
                <span>{tr('بازگشت به درختواره', 'العودة للشجرة', 'Open Tree')}</span>
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {quickTools.map((tool) => (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => {
                    onExecuteAction(tool.id);
                    onClose();
                  }}
                  className={`group flex items-center justify-between gap-3 p-4 rounded-2xl bg-white/80 dark:bg-slate-900/55 border border-stone-200/80 dark:border-slate-700/60 hover:border-[#1B4332]/40 dark:hover:border-amber-400/40 transition-colors cursor-pointer ${isRtl ? 'text-right' : 'text-left'}`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-10 h-10 rounded-xl bg-stone-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                      {tool.icon}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-natural-dark dark:text-slate-100 truncate">
                        {tool.label}
                      </div>
                      <div className="text-xs text-natural-sub truncate mt-0.5">{tool.desc}</div>
                    </div>
                  </div>
                  <ArrowIcon className="w-4 h-4 text-natural-sub group-hover:text-[#1B4332] dark:group-hover:text-amber-300 shrink-0 transition-colors" />
                </button>
              ))}
            </div>
          </section>

          {/* Featured Community Ads (up to 3) */}
          {featuresVisibility.showCommunityAds !== false && featuredAds.length > 0 && (
            <section className="space-y-3.5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-natural-dark dark:text-slate-100">
                  {adsSettings.sectionTitle || tr('تبلیغات شما', 'إعلاناتكم', 'Your Ads')}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    onOpenAd(null);
                    onClose();
                  }}
                  className="text-xs font-semibold text-[#9A6B2F] dark:text-amber-400 hover:underline cursor-pointer"
                >
                  {tr('مشاهده همه', 'عرض الكل', 'View all')}
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                {featuredAds.map((ad) => (
                  <button
                    key={ad.id}
                    type="button"
                    onClick={() => {
                      onOpenAd(ad.id);
                      onClose();
                    }}
                    className={`rounded-2xl bg-white/80 dark:bg-slate-900/55 border border-stone-200/80 dark:border-slate-700/60 overflow-hidden hover:border-[#9A6B2F]/50 transition-colors cursor-pointer ${isRtl ? 'text-right' : 'text-left'}`}
                  >
                    {ad.mediaType === 'image' && ad.mediaUrl ? (
                      <div className="h-28 w-full bg-stone-100 dark:bg-slate-800 overflow-hidden">
                        <img
                          src={ad.mediaUrl}
                          alt={ad.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                    ) : ad.thumbnailUrl ? (
                      <div className="h-28 w-full bg-stone-100 dark:bg-slate-800 overflow-hidden">
                        <img
                          src={ad.thumbnailUrl}
                          alt={ad.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                    ) : (
                      <div className="h-28 w-full bg-gradient-to-br from-[#1B4332]/10 to-[#9A6B2F]/15 flex items-center justify-center">
                        <Megaphone className="w-7 h-7 text-[#9A6B2F]" />
                      </div>
                    )}
                    <div className="p-3.5 space-y-1">
                      <div className="text-sm font-bold text-natural-dark dark:text-slate-100 truncate">
                        {ad.title}
                      </div>
                      <div className="text-xs text-natural-sub truncate">
                        {ad.advertiserName}
                        {ad.city ? ` · ${ad.city}` : ''}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Featured Documented Profiles */}
          {featuredProfiles.length > 0 && (
            <section className="space-y-3.5">
              <h3 className="text-sm font-extrabold text-natural-dark dark:text-slate-100">
                {tr('پروفایل‌های برگزیده و دارای یادگار', 'ملفات بارزة وغنية بالوثائق', 'Featured Documented Profiles')}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {featuredProfiles.map((m) => {
                  const father = m.fatherId ? members[m.fatherId] : null;
                  const fatherFirst =
                    father && !isFemaleMemberLocked(father, members, isGenderUnlocked)
                      ? getLocalizedText(father.firstName, language)
                      : '';
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        onSelectMember(m.id);
                        onClose();
                      }}
                      className={`flex items-center gap-3 p-3 rounded-2xl bg-white/70 dark:bg-slate-900/45 border border-stone-200/70 dark:border-slate-700/50 hover:border-[#1B4332]/35 transition-colors cursor-pointer ${isRtl ? 'text-right' : 'text-left'}`}
                    >
                      <span className="w-9 h-9 rounded-xl bg-stone-100 dark:bg-slate-800 flex items-center justify-center shrink-0 overflow-hidden">
                        {m.avatar ? (
                          <img src={m.avatar} alt={getLocalizedMemberFullName(m, language)} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                        ) : (
                          <User className="w-4 h-4 text-[#1B4332] dark:text-emerald-400" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-natural-dark dark:text-slate-100 truncate">
                          {getLocalizedMemberFullName(m, language)}
                        </div>
                        <div className="text-[11px] text-natural-sub truncate mt-0.5">
                          {fatherFirst ? `${tr('فرزند', 'نجل', 'of')} ${fatherFirst}` : tr('سرشاخه', 'جذر العائلة', 'Root')}
                          {' · '}
                          {m.isDeceased ? tr('درگذشته', 'متوفى', 'Deceased') : tr('در قید حیات', 'حي', 'Living')}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
