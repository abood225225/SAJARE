/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Megaphone,
  Image as ImageIcon,
  Mic,
  Video,
  Phone,
  MessageCircle,
  ExternalLink,
  MapPin,
  Users,
  Share2,
  Check,
  Settings,
  Star,
  Globe,
  Maximize2,
} from 'lucide-react';
import {
  CommunityAd,
  CommunityAdsSettings,
  DEFAULT_COMMUNITY_ADS_SETTINGS,
  FamilyMember,
} from '../types';
import {
  subscribeToCommunityAds,
  subscribeToCommunityAdsSettings,
} from '../firebase';
import { isFemaleMemberLocked, useGenderPrivacyUnlocked } from '../utils/genderPrivacy';
import { useLanguage } from '../utils/i18n';
import { formatLocalizedDigits, getLocalizedMemberFullName } from '../utils/nameTransliteration';

interface CommunityAdsModalProps {
  isOpen: boolean;
  onClose: () => void;
  members: Record<string, FamilyMember>;
  initialAdId?: string | null;
  onOpenAdminAdsSettings?: () => void;
}

const sanitizeExternalUrl = (raw?: string): string => {
  const val = String(raw || '').trim();
  if (!val) return '';
  if (/^https?:\/\//i.test(val)) return val;
  if (/^www\./i.test(val)) return `https://${val}`;
  return '';
};

const getVideoEmbedUrl = (url: string): string | null => {
  const val = url.trim();
  const ytMatch = val.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{6,15})/i);
  if (ytMatch) return `https://www.youtube.com/embed/${ytMatch[1]}`;
  const aparatMatch = val.match(/aparat\.com\/v\/([a-zA-Z0-9]+)/i);
  if (aparatMatch) return `https://www.aparat.com/video/video/embed/videohash/${aparatMatch[1]}/vt/frame`;
  return null;
};

const buildWhatsAppHref = (raw?: string, adTitle?: string): string => {
  const digits = String(raw || '').replace(/[^\d]/g, '');
  if (digits.length < 8) return '';
  const normalized = digits.startsWith('09') ? `98${digits.slice(1)}` : digits;
  const text = encodeURIComponent(`سلام، درباره تبلیغ «${adTitle || ''}» در شجره‌نامه صدیقی کاریان پیام می‌دهم.`);
  return `https://wa.me/${normalized}?text=${text}`;
};

export default function CommunityAdsModal({
  isOpen,
  onClose,
  members,
  initialAdId,
  onOpenAdminAdsSettings,
}: CommunityAdsModalProps) {
  const { language, dir, isRtl, tr } = useLanguage();
  const toDigits = (val: number | string) => formatLocalizedDigits(val, language);
  const isPrivacyUnlocked = useGenderPrivacyUnlocked();

  const [settings, setSettings] = useState<CommunityAdsSettings>(DEFAULT_COMMUNITY_ADS_SETTINGS);
  const [allAds, setAllAds] = useState<CommunityAd[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [lightboxImage, setLightboxImage] = useState<{ src: string; title: string } | null>(null);

  useEffect(() => {
    const unsubSettings = subscribeToCommunityAdsSettings((next) => setSettings(next));
    const unsubAds = subscribeToCommunityAds((rows) => setAllAds(rows));
    return () => {
      unsubSettings();
      unsubAds();
    };
  }, []);

  const maxDisplay = Math.max(1, Math.min(50, Number(settings.maxDisplayedAds) || 3));

  const allowedActiveAds = useMemo(() => {
    return allAds.filter((ad) => {
      if (!ad || ad.status !== 'active') return false;
      if (ad.mediaType === 'image' && settings.allowImageAds === false) return false;
      if (ad.mediaType === 'audio' && settings.allowAudioAds === false) return false;
      if (ad.mediaType === 'video' && settings.allowVideoAds === false) return false;
      return true;
    });
  }, [allAds, settings.allowImageAds, settings.allowAudioAds, settings.allowVideoAds]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    allowedActiveAds.forEach((a) => {
      if (a.category?.trim()) set.add(a.category.trim());
    });
    return Array.from(set);
  }, [allowedActiveAds]);

  const visibleAds = useMemo(() => {
    let filtered =
      selectedCategory === 'all'
        ? allowedActiveAds
        : allowedActiveAds.filter((a) => (a.category || '').trim() === selectedCategory);
    if (initialAdId) {
      const target = allowedActiveAds.find((a) => a.id === initialAdId);
      if (target) {
        filtered = [target, ...filtered.filter((a) => a.id !== target.id)];
      }
    }
    return filtered.slice(0, maxDisplay);
  }, [allowedActiveAds, selectedCategory, maxDisplay, initialAdId]);

  // Dynamic client-side SEO title, meta description & Schema.org JSON-LD for Google crawlers
  useEffect(() => {
    if (!isOpen || settings.enableGoogleSeo === false) return;
    const prevTitle = document.title;
    const descEl = document.querySelector('meta[name="description"]');
    const prevDesc = descEl?.getAttribute('content') || '';

    const seoTitle = settings.seoTitle || `${settings.sectionTitle || 'تبلیغات شما'} | شجره‌نامه صدیقی کاریان`;
    const seoDesc = settings.seoDescription || settings.sectionSubtitle || '';
    document.title = seoTitle;
    if (descEl && seoDesc) descEl.setAttribute('content', seoDesc.slice(0, 160));

    const indexable = visibleAds.filter((a) => a.allowGoogleIndexing !== false);
    const jsonLd = {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: settings.sectionTitle || 'تبلیغات شما',
      description: seoDesc,
      url: `${window.location.origin}/ads`,
      numberOfItems: indexable.length,
      itemListElement: indexable.map((ad, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        url: `${window.location.origin}/ads/${encodeURIComponent(ad.id)}`,
        name: ad.title,
        item: {
          '@type':
            ad.mediaType === 'video'
              ? 'VideoObject'
              : ad.mediaType === 'audio'
              ? 'AudioObject'
              : 'ImageObject',
          name: ad.title,
          description: ad.description,
          keywords: ad.keywords || settings.seoKeywords || '',
          uploadDate: ad.createdAt,
          author: { '@type': 'Organization', name: ad.advertiserName },
        },
      })),
    };

    const existing = document.getElementById('client-ads-jsonld');
    if (existing) existing.remove();
    const script = document.createElement('script');
    script.id = 'client-ads-jsonld';
    script.type = 'application/ld+json';
    script.textContent = JSON.stringify(jsonLd);
    document.head.appendChild(script);

    return () => {
      document.title = prevTitle;
      if (descEl && prevDesc) descEl.setAttribute('content', prevDesc);
      document.getElementById('client-ads-jsonld')?.remove();
    };
  }, [isOpen, settings, visibleAds]);

  if (!isOpen) return null;

  const handleShareAd = (ad: CommunityAd) => {
    const shareUrl = `${window.location.origin}/ads/${encodeURIComponent(ad.id)}`;
    if (navigator.share) {
      navigator.share({ title: ad.title, text: ad.description, url: shareUrl }).catch(() => {
        navigator.clipboard?.writeText(shareUrl).catch(() => {});
      });
    } else {
      navigator.clipboard?.writeText(shareUrl).catch(() => {});
    }
    setCopiedId(ad.id);
    window.setTimeout(() => setCopiedId(null), 1800);
  };

  const getLinkedMemberDisplay = (ad: CommunityAd): string => {
    if (ad.ownerType !== 'member' || !ad.linkedMemberId) return '';
    const m = members[ad.linkedMemberId];
    if (!m) return '';
    if (isFemaleMemberLocked(m, members, isPrivacyUnlocked)) return '';
    return getLocalizedMemberFullName(m, language);
  };

  return (
    <div
      dir={dir}
      className="fixed inset-0 z-[1050] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
      onClick={onClose}
      id="community-ads-modal-overlay"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`relative overflow-hidden w-full max-w-5xl max-h-[92vh] flex flex-col rounded-3xl bg-white/85 dark:bg-slate-900/85 backdrop-blur-2xl border border-white/80 dark:border-white/15 shadow-[0_24px_80px_rgba(15,23,42,0.28)] ${
          isRtl ? 'text-right' : 'text-left'
        }`}
        id="community-ads-modal"
      >
        {/* Ambient Decorative Glows */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-24 w-64 h-64 rounded-full bg-amber-400/20 dark:bg-amber-500/12 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-24 w-64 h-64 rounded-full bg-emerald-400/20 dark:bg-emerald-500/12 blur-3xl"
        />

        {/* Header */}
        <header className="relative px-4 sm:px-6 py-4 border-b border-slate-200/70 dark:border-white/10 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
              <Megaphone className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white truncate">
                  {settings.sectionTitle || tr('تبلیغات شما', 'إعلاناتكم', 'Your Ads')}
                </h2>
                {settings.enableGoogleSeo && (
                  <span
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-sky-500/12 border border-sky-500/25 text-sky-700 dark:text-sky-300 text-[10px] font-bold"
                    title={tr('قابل نمایش در نتایج جستجوی گوگل', 'قابل للظهور في جوجل', 'Indexable by Google')}
                  >
                    <Globe className="w-3 h-3" />
                    <span>{tr('قابل جستجو در گوگل', 'مفهرس في جوجل', 'Google Ready')}</span>
                  </span>
                )}
              </div>
              {settings.sectionSubtitle && (
                <p className="text-xs text-slate-600 dark:text-slate-300 truncate mt-0.5">
                  {settings.sectionSubtitle}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onOpenAdminAdsSettings && (
              <button
                type="button"
                onClick={onOpenAdminAdsSettings}
                className="min-h-[38px] px-3 py-1.5 rounded-2xl bg-white/75 dark:bg-slate-800/75 hover:bg-white dark:hover:bg-slate-800 border border-slate-200/80 dark:border-white/15 text-slate-800 dark:text-slate-100 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                id="btn-ads-open-admin-settings"
              >
                <Settings className="w-3.5 h-3.5 text-amber-600" />
                <span>{tr('مدیریت و تنظیمات', 'الإدارة والإعدادات', 'Manage & Settings')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-2xl bg-white/70 dark:bg-slate-800/70 border border-slate-200/70 dark:border-white/15 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              title={tr('بستن', 'إغلاق', 'Close')}
              id="btn-close-community-ads-modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Scrollable Content */}
        <div className="relative flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {settings.announcementText?.trim() && (
            <div className="rounded-2xl bg-amber-500/12 border border-amber-500/25 px-4 py-2.5 text-xs font-bold text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
              <span>{settings.announcementText.trim()}</span>
              {settings.adminContactPhone && (
                <a
                  href={`tel:${settings.adminContactPhone}`}
                  dir="ltr"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white/75 dark:bg-slate-900/70 text-emerald-700 dark:text-emerald-300 font-mono"
                >
                  <Phone className="w-3 h-3" />
                  {settings.adminContactPhone}
                </a>
              )}
            </div>
          )}

          {/* Category Filter Pills */}
          {settings.showCategoryFilter !== false && categories.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
              <button
                type="button"
                onClick={() => setSelectedCategory('all')}
                className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-black cursor-pointer border transition-all ${
                  selectedCategory === 'all'
                    ? 'bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 border-transparent'
                    : 'bg-white/60 dark:bg-slate-800/60 border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-300'
                }`}
              >
                {tr('همه', 'الكل', 'All')}
              </button>
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer border transition-all ${
                    selectedCategory === cat
                      ? 'bg-amber-600 text-white border-transparent'
                      : 'bg-white/60 dark:bg-slate-800/60 border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}

          {/* Empty State */}
          {visibleAds.length === 0 ? (
            <div className="py-16 text-center space-y-3 rounded-3xl border border-dashed border-slate-300/80 dark:border-slate-700 bg-white/40 dark:bg-slate-900/40">
              <Megaphone className="w-10 h-10 mx-auto text-amber-500/60" />
              <h3 className="text-sm font-black text-slate-800 dark:text-white">
                {tr('هنوز تبلیغ فعالی برای نمایش ثبت نشده است', 'لا توجد إعلانات نشطة حالياً', 'No active ads yet')}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                {tr(
                  'مدیر سامانه می‌تواند از طریق بخش تنظیمات، تبلیغات تصویری، صوتی و ویدیویی اعضای شجره یا سایر افراد را اینجا قرار دهد.',
                  'يمكن للإدارة إضافة إعلانات الصور والصوت والفيديو من لوحة الإعدادات.',
                  'The admin can publish photo, audio, and video ads from the unified Ads settings tab.'
                )}
              </p>
              {settings.adminContactPhone && (
                <a
                  href={`tel:${settings.adminContactPhone}`}
                  dir="ltr"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl bg-emerald-700 text-white text-xs font-black"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>{settings.adminContactPhone}</span>
                </a>
              )}
            </div>
          ) : (
            <div
              className={
                settings.layoutStyle === 'carousel'
                  ? 'flex gap-4 overflow-x-auto pb-2 snap-x snap-mandatory'
                  : 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4'
              }
            >
              {visibleAds.map((ad) => {
                const embedUrl = ad.mediaType === 'video' ? getVideoEmbedUrl(ad.mediaUrl) : null;
                const webUrl = sanitizeExternalUrl(ad.websiteUrl);
                const waUrl = buildWhatsAppHref(ad.contactWhatsapp, ad.title);
                const memberName = getLinkedMemberDisplay(ad);
                return (
                  <article
                    key={ad.id}
                    itemScope
                    itemType={
                      ad.mediaType === 'video'
                        ? 'https://schema.org/VideoObject'
                        : ad.mediaType === 'audio'
                        ? 'https://schema.org/AudioObject'
                        : 'https://schema.org/CreativeWork'
                    }
                    className={`flex flex-col rounded-3xl overflow-hidden bg-white/75 dark:bg-slate-900/70 backdrop-blur-xl border border-white/80 dark:border-white/12 shadow-[0_8px_28px_rgba(15,23,42,0.08)] transition-transform hover:-translate-y-0.5 ${
                      settings.layoutStyle === 'carousel' ? 'w-[85vw] sm:w-[320px] shrink-0 snap-start' : ''
                    } ${initialAdId === ad.id ? 'ring-2 ring-amber-500' : ''}`}
                    id={`community-ad-card-${ad.id}`}
                  >
                    {/* Media Area */}
                    <div className="relative bg-slate-100/90 dark:bg-slate-950/70">
                      {ad.mediaType === 'image' && (
                        <button
                          type="button"
                          onClick={() => setLightboxImage({ src: ad.mediaUrl, title: ad.title })}
                          className="group relative block w-full h-48 overflow-hidden cursor-pointer"
                        >
                          <img
                            src={ad.mediaUrl}
                            alt={`${ad.title} - ${ad.advertiserName}`}
                            itemProp="image"
                            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                          <span className="absolute bottom-2 left-2 p-1.5 rounded-xl bg-black/55 text-white opacity-0 group-hover:opacity-100 transition-opacity">
                            <Maximize2 className="w-3.5 h-3.5" />
                          </span>
                        </button>
                      )}

                      {ad.mediaType === 'audio' && (
                        <div className="p-4 space-y-3 bg-gradient-to-br from-purple-500/12 via-white/40 to-amber-500/10 dark:from-purple-950/50 dark:to-slate-950">
                          {ad.thumbnailUrl ? (
                            <img
                              src={ad.thumbnailUrl}
                              alt={ad.title}
                              className="w-full h-32 object-cover rounded-2xl border border-white/60 dark:border-white/10"
                            />
                          ) : (
                            <div className="h-24 rounded-2xl bg-purple-500/15 border border-purple-500/20 flex items-center justify-center text-purple-700 dark:text-purple-300">
                              <Mic className="w-8 h-8" />
                            </div>
                          )}
                          <audio controls preload="metadata" src={ad.mediaUrl} className="w-full h-10" />
                        </div>
                      )}

                      {ad.mediaType === 'video' && (
                        <div className="w-full h-48 bg-black">
                          {embedUrl ? (
                            <iframe
                              src={embedUrl}
                              title={ad.title}
                              className="w-full h-full border-0"
                              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                              allowFullScreen
                            />
                          ) : (
                            <video
                              controls
                              preload="metadata"
                              poster={ad.thumbnailUrl || undefined}
                              src={ad.mediaUrl}
                              className="w-full h-full object-contain bg-black"
                            />
                          )}
                        </div>
                      )}

                      {/* Top Badges */}
                      <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5 pointer-events-none">
                        {ad.isFeatured && (
                          <span className="px-2 py-0.5 rounded-lg bg-amber-500 text-white text-[10px] font-black shadow-xs flex items-center gap-0.5">
                            <Star className="w-2.5 h-2.5" />
                            {tr('ویژه', 'مميز', 'Featured')}
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded-lg bg-black/55 backdrop-blur-md text-white text-[10px] font-bold flex items-center gap-1">
                          {ad.mediaType === 'audio' ? (
                            <Mic className="w-2.5 h-2.5" />
                          ) : ad.mediaType === 'video' ? (
                            <Video className="w-2.5 h-2.5" />
                          ) : (
                            <ImageIcon className="w-2.5 h-2.5" />
                          )}
                          {ad.mediaType === 'audio'
                            ? tr('صوت', 'صوت', 'Audio')
                            : ad.mediaType === 'video'
                            ? tr('فیلم', 'فيديو', 'Video')
                            : tr('عکس', 'صورة', 'Photo')}
                        </span>
                      </div>
                    </div>

                    {/* Details */}
                    <div className="p-4 flex-1 flex flex-col gap-2">
                      <div className="space-y-1">
                        <h3 itemProp="name" className="text-sm font-black text-slate-900 dark:text-white leading-snug">
                          {ad.title}
                        </h3>
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                          <span className="font-bold">{ad.advertiserName}</span>
                          {settings.showTreeMemberBadge !== false && ad.ownerType === 'member' && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-emerald-500/12 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold">
                              <Users className="w-2.5 h-2.5" />
                              {memberName ? `${tr('عضو خاندان', 'عضو', 'Member')}` : tr('عضو خاندان', 'عضو', 'Member')}
                            </span>
                          )}
                          {ad.city && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] text-slate-500">
                              <MapPin className="w-2.5 h-2.5" />
                              {ad.city}
                            </span>
                          )}
                        </div>
                      </div>

                      {ad.description && (
                        <p itemProp="description" className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3">
                          {ad.description}
                        </p>
                      )}

                      {/* Actions Footer */}
                      <div className="mt-auto pt-2.5 border-t border-slate-200/70 dark:border-white/10 flex flex-wrap items-center gap-1.5">
                        {settings.showAdvertiserContact !== false && ad.contactPhone && (
                          <a
                            href={`tel:${ad.contactPhone}`}
                            className="flex-1 min-w-[96px] py-2 px-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-black flex items-center justify-center gap-1"
                          >
                            <Phone className="w-3.5 h-3.5" />
                            <span>{tr('تماس', 'اتصال', 'Call')}</span>
                          </a>
                        )}
                        {settings.showAdvertiserContact !== false && waUrl && (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex-1 min-w-[96px] py-2 px-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-800 dark:text-emerald-200 border border-emerald-500/25 text-[11px] font-black flex items-center justify-center gap-1"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>{tr('واتساپ', 'واتساب', 'WhatsApp')}</span>
                          </a>
                        )}
                        {webUrl && (
                          <a
                            href={webUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="py-2 px-2.5 rounded-xl bg-white/75 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-[11px] font-bold flex items-center gap-1"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>{settings.defaultCtaLabel || tr('مشاهده', 'عرض', 'Open')}</span>
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => handleShareAd(ad)}
                          title={tr('اشتراک‌گذاری لینک مستقیم', 'مشاركة الرابط', 'Share direct link')}
                          className="p-2 rounded-xl bg-white/75 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                        >
                          {copiedId === ad.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Share2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {allowedActiveAds.length > maxDisplay && (
            <div className="text-center text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {tr(
                `نمایش ${toDigits(visibleAds.length)} تبلیغ برگزیده از ${toDigits(allowedActiveAds.length)} تبلیغ فعال (قابل تنظیم در پنل مدیریت)`,
                `عرض ${toDigits(visibleAds.length)} من ${toDigits(allowedActiveAds.length)} إعلان`,
                `Showing ${visibleAds.length} of ${allowedActiveAds.length} active ads (configurable in Settings)`
              )}
            </div>
          )}
        </div>
      </div>

      {/* Image Lightbox */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-[1200] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxImage(null)}
        >
          <div className="relative max-w-4xl w-full flex flex-col items-center gap-3" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setLightboxImage(null)}
              className="self-end p-2 rounded-full bg-white/15 hover:bg-white/25 text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <img src={lightboxImage.src} alt={lightboxImage.title} className="max-h-[80vh] rounded-2xl object-contain" />
            <div className="text-sm font-bold text-white">{lightboxImage.title}</div>
          </div>
        </div>
      )}
    </div>
  );
}
