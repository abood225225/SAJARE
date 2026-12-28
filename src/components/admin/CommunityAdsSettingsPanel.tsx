/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState, useEffect } from 'react';
import {
  Megaphone,
  Plus,
  Edit3,
  Trash2,
  Image as ImageIcon,
  Mic,
  Video,
  Globe,
  Eye,
  EyeOff,
  Star,
  CheckCircle2,
  Upload,
  Save,
  X,
  Phone,
  MessageCircle,
  ExternalLink,
  Search,
  Sparkles,
  Users,
  MapPin,
  Tag,
  Copy,
  Check,
  AlertCircle,
} from 'lucide-react';
import {
  CommunityAd,
  CommunityAdMediaType,
  CommunityAdOwnerType,
  CommunityAdStatus,
  CommunityAdsSettings,
  DEFAULT_COMMUNITY_ADS_SETTINGS,
  FamilyMember,
  FeaturesVisibilityConfig,
} from '../../types';
import {
  subscribeToCommunityAds,
  subscribeToCommunityAdsSettings,
  saveCommunityAdToFirestore,
  saveCommunityAdsSettingsToFirestore,
  deleteCommunityAdFromFirestore,
} from '../../firebase';
import { uploadVideoToHost } from '../../utils/videoMediaStorage';
import { useLanguage } from '../../utils/i18n';
import { formatLocalizedDigits, getLocalizedMemberFullName } from '../../utils/nameTransliteration';

interface CommunityAdsSettingsPanelProps {
  members: Record<string, FamilyMember>;
  featuresVisibility: FeaturesVisibilityConfig;
  onToggleShowCommunityAds: () => void;
  onOpenPublicAdsModal?: (adId?: string | null) => void;
}

const EMPTY_AD_DRAFT = (): CommunityAd => ({
  id: '',
  title: '',
  description: '',
  mediaType: 'image',
  mediaUrl: '',
  thumbnailUrl: '',
  ownerType: 'member',
  linkedMemberId: '',
  advertiserName: '',
  contactPhone: '',
  contactWhatsapp: '',
  websiteUrl: '',
  category: '',
  keywords: '',
  city: 'کاریان',
  status: 'active',
  isFeatured: false,
  sortOrder: 10,
  allowGoogleIndexing: true,
  startDate: '',
  endDate: '',
  createdAt: '',
});

const sanitizeExternalUrl = (raw?: string): string => {
  const val = String(raw || '').trim();
  if (!val) return '';
  if (/^https?:\/\//i.test(val)) return val;
  if (/^www\./i.test(val)) return `https://${val}`;
  return '';
};

const getFileExt = (fileName: string, fallback: string): string => {
  const parts = fileName.split('.');
  if (parts.length < 2) return fallback;
  return (parts.pop() || fallback).toLowerCase().replace(/[^a-z0-9]/g, '') || fallback;
};

async function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('خواندن فایل تصویر ناموفق بود.'));
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (!src) return reject(new Error('تصویر نامعتبر است.'));
      const img = new Image();
      img.onerror = () => reject(new Error('بارگذاری تصویر ناموفق بود.'));
      img.onload = () => {
        const MAX_DATA_URL_LEN = 280000;
        const attempts: Array<{ maxDim: number; quality: number }> = [
          { maxDim: 1280, quality: 0.82 },
          { maxDim: 1024, quality: 0.72 },
          { maxDim: 840, quality: 0.62 },
          { maxDim: 680, quality: 0.54 },
          { maxDim: 520, quality: 0.45 },
        ];
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(src);
        let best = '';
        for (const step of attempts) {
          let { width, height } = img;
          if (width > step.maxDim || height > step.maxDim) {
            const ratio = Math.min(step.maxDim / width, step.maxDim / height);
            width = Math.max(1, Math.round(width * ratio));
            height = Math.max(1, Math.round(height * ratio));
          }
          canvas.width = width;
          canvas.height = height;
          ctx.clearRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);
          try {
            const webp = canvas.toDataURL('image/webp', step.quality);
            best = webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', step.quality);
          } catch {
            best = canvas.toDataURL('image/jpeg', step.quality);
          }
          if (best.length <= MAX_DATA_URL_LEN) {
            return resolve(best);
          }
        }
        resolve(best || src);
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

export default function CommunityAdsSettingsPanel({
  members,
  featuresVisibility,
  onToggleShowCommunityAds,
  onOpenPublicAdsModal,
}: CommunityAdsSettingsPanelProps) {
  const { language, tr } = useLanguage();
  const toDigits = (val: number | string) => formatLocalizedDigits(val, language);

  const [settings, setSettings] = useState<CommunityAdsSettings>(DEFAULT_COMMUNITY_ADS_SETTINGS);
  const [ads, setAds] = useState<CommunityAd[]>([]);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsFeedback, setSettingsFeedback] = useState<string | null>(null);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [draft, setDraft] = useState<CommunityAd>(EMPTY_AD_DRAFT);
  const [savingAd, setSavingAd] = useState(false);
  const [adFeedback, setAdFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [memberSearch, setMemberSearch] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    const unsubSettings = subscribeToCommunityAdsSettings((next) => setSettings(next));
    const unsubAds = subscribeToCommunityAds((rows) => setAds(rows));
    return () => {
      unsubSettings();
      unsubAds();
    };
  }, []);

  const isModuleVisible = featuresVisibility.showCommunityAds !== false;

  const memberOptions = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return Object.values(members)
      .filter((m) => m && m.id)
      .map((m) => {
        const name = getLocalizedMemberFullName(m, language);
        const father = m.fatherId && members[m.fatherId] ? getLocalizedMemberFullName(members[m.fatherId], language) : '';
        return {
          id: m.id,
          name,
          father,
          label: father ? `${name} (${tr('فرزند', 'نجل', 'of')} ${father})` : name,
          phone: m.phone || '',
        };
      })
      .filter((item) => !q || item.label.toLowerCase().includes(q))
      .slice(0, 60);
  }, [members, memberSearch, language, tr]);

  const activeCount = useMemo(() => ads.filter((a) => a.status === 'active').length, [ads]);
  const indexedCount = useMemo(
    () => ads.filter((a) => a.status === 'active' && a.allowGoogleIndexing !== false).length,
    [ads]
  );

  const handleSaveSettings = async () => {
    setSavingSettings(true);
    setSettingsFeedback(null);
    const sanitized: CommunityAdsSettings = {
      ...settings,
      sectionTitle: settings.sectionTitle.trim() || 'تبلیغات شما',
      maxDisplayedAds: Math.max(1, Math.min(50, Math.floor(Number(settings.maxDisplayedAds) || 3))),
    };
    let serverErr = '';
    const ok = await saveCommunityAdsSettingsToFirestore(sanitized, (err) => {
      serverErr = err;
    });
    setSavingSettings(false);
    setSettingsFeedback(
      ok
        ? tr('همه تنظیمات «تبلیغات شما» با موفقیت ذخیره شد.', 'تم حفظ جميع إعدادات الإعلانات.', 'All ads settings saved successfully.')
        : serverErr
          ? tr(
              `ذخیره محلی انجام شد اما همگام‌سازی سرور با خطا مواجه شد: ${serverErr}`,
              `تم الحفظ محلياً فقط: ${serverErr}`,
              `Saved locally; cloud sync error: ${serverErr}`
            )
          : tr('ذخیره محلی انجام شد اما همگام‌سازی سرور با خطا مواجه شد.', 'تم الحفظ محلياً فقط.', 'Saved locally; cloud sync encountered an error.')
    );
    window.setTimeout(() => setSettingsFeedback(null), ok ? 4000 : 8000);
  };

  const openNewAdForm = () => {
    setDraft(EMPTY_AD_DRAFT());
    setMemberSearch('');
    setUploadError(null);
    setUploadProgress(null);
    setAdFeedback(null);
    setIsFormOpen(true);
  };

  const openEditAdForm = (ad: CommunityAd) => {
    setDraft({ ...EMPTY_AD_DRAFT(), ...ad });
    setMemberSearch('');
    setUploadError(null);
    setUploadProgress(null);
    setAdFeedback(null);
    setIsFormOpen(true);
  };

  const handleUploadMediaFile = async (file: File, target: 'media' | 'thumb') => {
    setUploadError(null);
    if (target === 'thumb' || (target === 'media' && draft.mediaType === 'image')) {
      if (!file.type.startsWith('image/')) {
        setUploadError(tr('لطفاً یک فایل تصویر معتبر انتخاب کنید.', 'يرجى اختيار صورة صالحة.', 'Please select a valid image file.'));
        return;
      }
      try {
        setUploadProgress(25);
        // Prefer host upload for larger images; compress client-side for speed & reliability
        if (file.size > 120 * 1024) {
          const ext = getFileExt(file.name, 'jpg');
          const res = await uploadVideoToHost(file, `ad_img_${Date.now().toString(36)}`, ext, file.type, (p) =>
            setUploadProgress(p)
          );
          if (res?.url) {
            setDraft((prev) => (target === 'thumb' ? { ...prev, thumbnailUrl: res.url } : { ...prev, mediaUrl: res.url }));
            setUploadProgress(null);
            return;
          }
        }
        const compressed = await compressImageFile(file);
        setDraft((prev) => (target === 'thumb' ? { ...prev, thumbnailUrl: compressed } : { ...prev, mediaUrl: compressed }));
        setUploadProgress(null);
      } catch (e: any) {
        try {
          const compressed = await compressImageFile(file);
          setDraft((prev) => (target === 'thumb' ? { ...prev, thumbnailUrl: compressed } : { ...prev, mediaUrl: compressed }));
          setUploadProgress(null);
        } catch {
          setUploadError(e?.message || tr('خطا در بارگذاری تصویر.', 'خطأ في رفع الصورة.', 'Image upload failed.'));
          setUploadProgress(null);
        }
      }
      return;
    }

    if (draft.mediaType === 'audio') {
      if (!file.type.startsWith('audio/')) {
        setUploadError(tr('لطفاً فایل صوتی معتبر (MP3, M4A, WAV, OGG) انتخاب کنید.', 'يرجى اختيار ملف صوتي صالح.', 'Please select a valid audio file.'));
        return;
      }
      if (file.size > 30 * 1024 * 1024) {
        setUploadError(tr('حداکثر حجم مجاز فایل صوتی ۳۰ مگابایت است.', 'الحد الأقصى ٣٠ ميجابايت.', 'Max audio file size is 30 MB.'));
        return;
      }
      try {
        setUploadProgress(5);
        const ext = getFileExt(file.name, 'mp3');
        const res = await uploadVideoToHost(file, `ad_aud_${Date.now().toString(36)}`, ext, file.type, (p) =>
          setUploadProgress(p)
        );
        setDraft((prev) => ({ ...prev, mediaUrl: res.url }));
        setUploadProgress(null);
      } catch (e: any) {
        setUploadError(e?.message || tr('آپلود صوت ناموفق بود. می‌توانید لینک مستقیم فایل صوتی را وارد کنید.', 'فشل رفع الصوت.', 'Audio upload failed. You can paste a direct URL.'));
        setUploadProgress(null);
      }
      return;
    }

    // Video upload
    if (!file.type.startsWith('video/')) {
      setUploadError(tr('لطفاً فایل ویدیویی معتبر (MP4, WebM, MOV) انتخاب کنید.', 'يرجى اختيار ملف فيديو صالح.', 'Please select a valid video file.'));
      return;
    }
    if (file.size > 60 * 1024 * 1024) {
      setUploadError(tr('حداکثر حجم مجاز ویدیو ۶۰ مگابایت است.', 'الحد الأقصى ٦٠ ميجابايت.', 'Max video size is 60 MB.'));
      return;
    }
    try {
      setUploadProgress(5);
      const ext = getFileExt(file.name, 'mp4');
      const res = await uploadVideoToHost(file, `ad_vid_${Date.now().toString(36)}`, ext, file.type, (p) =>
        setUploadProgress(p)
      );
      setDraft((prev) => ({ ...prev, mediaUrl: res.url }));
      setUploadProgress(null);
    } catch (e: any) {
      setUploadError(e?.message || tr('آپلود ویدیو ناموفق بود. می‌توانید لینک مستقیم یا آپارات/یوتیوب وارد کنید.', 'فشل رفع الفيديو.', 'Video upload failed. You can paste a direct URL.'));
      setUploadProgress(null);
    }
  };

  const handleSaveAd = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdFeedback(null);
    if (!draft.title.trim()) {
      setAdFeedback({ type: 'err', text: tr('عنوان تبلیغ الزامی است.', 'عنوان الإعلان مطلوب.', 'Ad title is required.') });
      return;
    }
    if (!draft.advertiserName.trim()) {
      setAdFeedback({
        type: 'err',
        text: tr('نام تبلیغ‌دهنده (عضو شجره یا فرد/مجموعه) الزامی است.', 'اسم المعلن مطلوب.', 'Advertiser name is required.'),
      });
      return;
    }
    if (!draft.mediaUrl.trim()) {
      setAdFeedback({
        type: 'err',
        text: tr('لطفاً فایل عکس، صوت یا فیلم را آپلود کنید یا لینک آن را وارد نمایید.', 'يرجى رفع ملف الوسائط أو إدخال الرابط.', 'Please upload media or enter a media URL.'),
      });
      return;
    }
    const cleanWebsite = draft.websiteUrl ? sanitizeExternalUrl(draft.websiteUrl) : '';
    if (draft.websiteUrl && !cleanWebsite) {
      setAdFeedback({
        type: 'err',
        text: tr('لینک وب‌سایت باید با http:// یا https:// شروع شود.', 'رابط الموقع يجب أن يبدأ بـ http:// أو https://.', 'Website URL must start with http:// or https://.'),
      });
      return;
    }

    setSavingAd(true);
    const nowIso = new Date().toISOString();
    const record: CommunityAd = {
      ...draft,
      id: draft.id || `ad_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      title: draft.title.trim(),
      description: draft.description.trim(),
      advertiserName: draft.advertiserName.trim(),
      mediaUrl: draft.mediaUrl.trim(),
      websiteUrl: cleanWebsite,
      linkedMemberId: draft.ownerType === 'member' ? draft.linkedMemberId || '' : '',
      sortOrder: Number.isFinite(Number(draft.sortOrder)) ? Math.max(0, Math.floor(Number(draft.sortOrder))) : 10,
      createdAt: draft.createdAt || nowIso,
      updatedAt: nowIso,
    };
    let serverErr = '';
    const ok = await saveCommunityAdToFirestore(record, (err) => {
      serverErr = err;
    });
    setSavingAd(false);
    if (ok) {
      setAdFeedback({ type: 'ok', text: tr('تبلیغ با موفقیت ذخیره و منتشر شد.', 'تم حفظ الإعلان بنجاح.', 'Ad saved successfully.') });
      window.setTimeout(() => {
        setIsFormOpen(false);
        setAdFeedback(null);
      }, 650);
    } else {
      setAdFeedback({
        type: 'err',
        text: serverErr
          ? tr(
              `در حافظه محلی ذخیره شد اما همگام‌سازی سرور با خطا مواجه شد: ${serverErr}`,
              `تم الحفظ محلياً فقط: ${serverErr}`,
              `Saved locally; server sync error: ${serverErr}`
            )
          : tr('در حافظه محلی ذخیره شد اما همگام‌سازی سرور با خطا مواجه شد.', 'تم الحفظ محلياً فقط.', 'Saved locally; server sync failed.'),
      });
    }
  };

  const handleQuickToggleStatus = async (ad: CommunityAd) => {
    const nextStatus: CommunityAdStatus = ad.status === 'active' ? 'draft' : 'active';
    await saveCommunityAdToFirestore({ ...ad, status: nextStatus });
  };

  const handleQuickToggleSeo = async (ad: CommunityAd) => {
    await saveCommunityAdToFirestore({ ...ad, allowGoogleIndexing: ad.allowGoogleIndexing === false });
  };

  const handleDeleteAd = async (adId: string) => {
    setDeletingId(adId);
    await deleteCommunityAdFromFirestore(adId);
    setDeletingId(null);
  };

  const handleCopyAdLink = (adId: string) => {
    const url = `${window.location.origin}/ads/${encodeURIComponent(adId)}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedId(adId);
    window.setTimeout(() => setCopiedId(null), 1800);
  };

  const mediaIcon = (type: CommunityAdMediaType) => {
    if (type === 'audio') return <Mic className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />;
    if (type === 'video') return <Video className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />;
    return <ImageIcon className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />;
  };

  const mediaLabel = (type: CommunityAdMediaType) =>
    type === 'audio'
      ? tr('صوتی', 'صوت', 'Audio')
      : type === 'video'
      ? tr('ویدیویی', 'فيديو', 'Video')
      : tr('تصویری', 'صورة', 'Image');

  const baseOrigin = typeof window !== 'undefined' ? window.location.origin : 'https://mashayekhkarian.ir';

  return (
    <div className="space-y-5" id="community-ads-settings-panel">
      {/* Header Summary Card (Glassmorphic) */}
      <div className="relative overflow-hidden bg-white/70 dark:bg-slate-900/65 backdrop-blur-xl border border-white/80 dark:border-amber-400/20 rounded-3xl p-5 shadow-sm">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-10 -right-10 w-36 h-36 rounded-full bg-amber-400/15 blur-2xl"
        />
        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-amber-500/15 border border-amber-500/25 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
              <Megaphone className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                {tr('مدیریت و تنظیمات کامل «تبلیغات شما»', 'إدارة وإعدادات «إعلاناتكم»', 'Manage & Configure "Your Ads"')}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                {tr(
                  'تنظیم تعداد نمایش (پیش‌فرض ۳ عدد)، انواع رسانه (عکس، صدا و فیلم)، نمایش در گوگل (SEO) و مدیریت آگهی‌های اعضای شجره یا افراد دیگر در یک بخش یکپارچه.',
                  'إعداد عدد الإعلانات الظاهرة، أنواع الوسائط، فهرسة جوجل، وإدارة جميع الإعلانات من مكان واحد.',
                  'Configure display limit (default 3), allowed media types, Google SEO indexing, and manage all member & external ads in one unified panel.'
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleShowCommunityAds}
              className={`min-h-[40px] px-3.5 py-2 rounded-2xl text-xs font-black flex items-center gap-1.5 cursor-pointer border transition-all ${
                isModuleVisible
                  ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-200 border-emerald-500/30'
                  : 'bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700'
              }`}
              id="btn-toggle-community-ads-visibility"
            >
              {isModuleVisible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
              <span>
                {isModuleVisible
                  ? tr('فعال در منوی امکانات', 'ظاهر في القائمة', 'Visible in Menu')
                  : tr('مخفی در منوی امکانات', 'مخفي من القائمة', 'Hidden from Menu')}
              </span>
            </button>

            {onOpenPublicAdsModal && (
              <button
                type="button"
                onClick={() => onOpenPublicAdsModal(null)}
                className="min-h-[40px] px-3.5 py-2 rounded-2xl bg-white/75 dark:bg-slate-800/75 hover:bg-white dark:hover:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                id="btn-preview-public-ads-modal"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>{tr('پیش‌نمایش بخش تبلیغات', 'معاينة القسم', 'Preview Public View')}</span>
              </button>
            )}
          </div>
        </div>

        <div className="relative grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-4 tabular-nums">
          <div className="rounded-2xl bg-white/60 dark:bg-slate-950/50 border border-white/70 dark:border-slate-800 p-3">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">{tr('کل تبلیغات ثبت‌شده', 'إجمالي الإعلانات', 'Total Ads')}</div>
            <div className="text-lg font-black text-slate-900 dark:text-white mt-0.5">{toDigits(ads.length)}</div>
          </div>
          <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/20 p-3">
            <div className="text-[11px] text-emerald-700 dark:text-emerald-300">{tr('تبلیغات فعال', 'الإعلانات النشطة', 'Active Ads')}</div>
            <div className="text-lg font-black text-emerald-800 dark:text-emerald-200 mt-0.5">{toDigits(activeCount)}</div>
          </div>
          <div className="rounded-2xl bg-amber-500/10 border border-amber-500/20 p-3">
            <div className="text-[11px] text-amber-800 dark:text-amber-300">{tr('سقف نمایش فعلی', 'حد العرض الحالي', 'Display Limit')}</div>
            <div className="text-lg font-black text-amber-900 dark:text-amber-200 mt-0.5">{toDigits(settings.maxDisplayedAds || 3)}</div>
          </div>
          <div className="rounded-2xl bg-sky-500/10 border border-sky-500/20 p-3">
            <div className="text-[11px] text-sky-700 dark:text-sky-300">{tr('آماده ایندکس گوگل', 'قابل للفهرسة في جوجل', 'Google Indexable')}</div>
            <div className="text-lg font-black text-sky-800 dark:text-sky-200 mt-0.5">
              {settings.enableGoogleSeo ? toDigits(indexedCount) : tr('خاموش', 'متوقف', 'Off')}
            </div>
          </div>
        </div>
      </div>

      {/* UNIFIED ALL-IN-ONE SETTINGS CARD */}
      <div className="bg-white/75 dark:bg-slate-900/70 backdrop-blur-xl border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 space-y-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
          <h4 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-600" />
            <span>{tr('تنظیمات عمومی، نمایش، رسانه‌ها و سئو (گوگل)', 'الإعدادات العامة والعرض والوسائط وSEO', 'Display, Media & Google SEO Settings')}</span>
          </h4>
          <button
            type="button"
            disabled={savingSettings}
            onClick={handleSaveSettings}
            className="min-h-[38px] px-4 py-1.5 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white rounded-2xl text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-xs"
            id="btn-save-community-ads-settings"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{savingSettings ? tr('در حال ذخیره...', 'جارٍ الحفظ...', 'Saving...') : tr('ذخیره همه تنظیمات', 'حفظ جميع الإعدادات', 'Save All Settings')}</span>
          </button>
        </div>

        {settingsFeedback && (
          <div className="flex items-center gap-2 text-xs font-bold px-3.5 py-2.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{settingsFeedback}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 text-xs">
          <label className="space-y-1">
            <span className="font-bold text-slate-700 dark:text-slate-300">{tr('عنوان بخش (در منو و صفحه)', 'عنوان القسم', 'Section Title')}</span>
            <input
              type="text"
              value={settings.sectionTitle}
              onChange={(e) => setSettings((p) => ({ ...p, sectionTitle: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              placeholder="تبلیغات شما"
              id="input-ads-section-title"
            />
          </label>

          <label className="space-y-1">
            <span className="font-bold text-slate-700 dark:text-slate-300">{tr('تعداد نمایش تبلیغات (پیش‌فرض ۳)', 'عدد الإعلانات المعروضة', 'Max Displayed Ads (default 3)')}</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSettings((p) => ({ ...p, maxDisplayedAds: Math.max(1, (p.maxDisplayedAds || 3) - 1) }))}
                className="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-black cursor-pointer"
              >
                -
              </button>
              <input
                type="number"
                min={1}
                max={50}
                value={settings.maxDisplayedAds}
                onChange={(e) =>
                  setSettings((p) => ({
                    ...p,
                    maxDisplayedAds: Math.max(1, Math.min(50, Math.floor(Number(e.target.value) || 1))),
                  }))
                }
                className="w-20 text-center px-2 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-black tabular-nums text-slate-900 dark:text-white"
                id="input-ads-max-display"
              />
              <button
                type="button"
                onClick={() => setSettings((p) => ({ ...p, maxDisplayedAds: Math.min(50, (p.maxDisplayedAds || 3) + 1) }))}
                className="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-black cursor-pointer"
              >
                +
              </button>
            </div>
          </label>

          <label className="space-y-1">
            <span className="font-bold text-slate-700 dark:text-slate-300">{tr('چیدمان نمایش کارت‌ها', 'تخطيط العرض', 'Card Layout Style')}</span>
            <select
              value={settings.layoutStyle}
              onChange={(e) => setSettings((p) => ({ ...p, layoutStyle: e.target.value === 'carousel' ? 'carousel' : 'grid' }))}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            >
              <option value="grid">{tr('شبکه‌ای (کارت‌های هم‌عرض)', 'شبكي', 'Grid')}</option>
              <option value="carousel">{tr('اسلایدی افقی (اسکرول لمسی)', 'شريط أفقي', 'Horizontal Carousel')}</option>
            </select>
          </label>

          <label className="space-y-1 md:col-span-2">
            <span className="font-bold text-slate-700 dark:text-slate-300">{tr('زیرعنوان و توضیح کوتاه بالای صفحه', 'الوصف المختصر', 'Section Subtitle')}</span>
            <input
              type="text"
              value={settings.sectionSubtitle}
              onChange={(e) => setSettings((p) => ({ ...p, sectionSubtitle: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            />
          </label>

          <label className="space-y-1">
            <span className="font-bold text-slate-700 dark:text-slate-300">{tr('متن دکمه پیش‌فرض تبلیغات', 'نص الزر الافتراضي', 'Default CTA Label')}</span>
            <input
              type="text"
              value={settings.defaultCtaLabel}
              onChange={(e) => setSettings((p) => ({ ...p, defaultCtaLabel: e.target.value }))}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            />
          </label>

          <label className="space-y-1 md:col-span-2">
            <span className="font-bold text-slate-700 dark:text-slate-300">{tr('اطلاعیه یا متن راهنمای رزرو تبلیغ (اختیاری)', 'إعلان أو ملاحظة حجز إعلان', 'Announcement / Ad Booking Note')}</span>
            <input
              type="text"
              value={settings.announcementText}
              onChange={(e) => setSettings((p) => ({ ...p, announcementText: e.target.value }))}
              placeholder={tr('مثال: برای ثبت تبلیغ خود با مدیر شجره‌نامه تماس بگیرید...', 'مثال: لحجز إعلان تواصل مع الإدارة...', 'e.g., Contact the admin to post your ad...')}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
            />
          </label>

          <label className="space-y-1">
            <span className="font-bold text-slate-700 dark:text-slate-300">{tr('شماره تماس مدیر برای پذیرش تبلیغ', 'رقم التواصل لحجز إعلان', 'Admin Ad Contact Phone')}</span>
            <input
              type="text"
              dir="ltr"
              value={settings.adminContactPhone}
              onChange={(e) => setSettings((p) => ({ ...p, adminContactPhone: e.target.value }))}
              placeholder="0917..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
            />
          </label>
        </div>

        {/* Media & Display Toggles */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-[11px] font-bold">
          {[
            { key: 'allowImageAds' as const, label: tr('تبلیغ تصویری', 'صور', 'Image Ads'), icon: ImageIcon },
            { key: 'allowAudioAds' as const, label: tr('تبلیغ صوتی', 'صوت', 'Audio Ads'), icon: Mic },
            { key: 'allowVideoAds' as const, label: tr('تبلیغ ویدیویی', 'فيديو', 'Video Ads'), icon: Video },
            { key: 'showAdvertiserContact' as const, label: tr('نمایش راه تماس', 'معلومات التواصل', 'Contact Info'), icon: Phone },
            { key: 'showCategoryFilter' as const, label: tr('فیلتر دسته‌بندی', 'تصفية الفئات', 'Category Filter'), icon: Tag },
            { key: 'showTreeMemberBadge' as const, label: tr('نشان عضو خاندان', 'شارة عضو العائلة', 'Member Badge'), icon: Users },
          ].map(({ key, label, icon: Icon }) => {
            const active = settings[key] !== false;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setSettings((p) => ({ ...p, [key]: !active }))}
                className={`p-2.5 rounded-2xl border flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                  active
                    ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-800 dark:text-emerald-200'
                    : 'bg-slate-100/80 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </div>

        {/* Google SEO Configuration Box */}
        <div className="rounded-2xl bg-sky-50/70 dark:bg-sky-950/25 border border-sky-200/80 dark:border-sky-800/60 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-black text-sky-900 dark:text-sky-200">
              <Globe className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              <span>{tr('تنظیمات نمایش در گوگل (SEO و داده‌های ساختاریافته Schema.org)', 'إعدادات الظهور في جوجل (SEO)', 'Google Search SEO & Schema.org Settings')}</span>
            </div>
            <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
              <input
                type="checkbox"
                checked={settings.enableGoogleSeo !== false}
                onChange={(e) => setSettings((p) => ({ ...p, enableGoogleSeo: e.target.checked }))}
                className="w-4 h-4 accent-sky-600"
                id="chk-ads-enable-seo"
              />
              <span className="text-sky-900 dark:text-sky-100">{tr('فعال‌سازی ایندکس گوگل', 'تفعيل الفهرسة', 'Enable Google Indexing')}</span>
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="font-bold text-slate-700 dark:text-slate-300">{tr('عنوان سئو (Title در گوگل)', 'عنوان الصفحة في جوجل', 'SEO Title')}</span>
              <input
                type="text"
                value={settings.seoTitle}
                onChange={(e) => setSettings((p) => ({ ...p, seoTitle: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-sky-200 dark:border-sky-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="font-bold text-slate-700 dark:text-slate-300">{tr('کلمات کلیدی (با ویرگول جدا کنید)', 'الكلمات المفتاحية', 'SEO Keywords (comma-separated)')}</span>
              <input
                type="text"
                value={settings.seoKeywords}
                onChange={(e) => setSettings((p) => ({ ...p, seoKeywords: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-sky-200 dark:border-sky-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </label>
            <label className="space-y-1 md:col-span-2">
              <span className="font-bold text-slate-700 dark:text-slate-300">{tr('توضیحات متا (Description در نتایج گوگل)', 'وصف ميتا في جوجل', 'Meta Description')}</span>
              <textarea
                rows={2}
                value={settings.seoDescription}
                onChange={(e) => setSettings((p) => ({ ...p, seoDescription: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-sky-200 dark:border-sky-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </label>
          </div>

          {/* Live Google Search Snippet Preview */}
          <div className="rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3 space-y-1 text-right">
            <div className="text-[10px] text-slate-500 flex items-center justify-between gap-2">
              <span>{tr('پیش‌نمایش نتیجه در گوگل:', 'معاينة النتيجة في جوجل:', 'Google Search Snippet Preview:')}</span>
              <a
                href="/sitemap.xml"
                target="_blank"
                rel="noopener noreferrer"
                className="text-sky-600 hover:underline font-mono"
                dir="ltr"
              >
                /sitemap.xml
              </a>
            </div>
            <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-mono truncate" dir="ltr">
              {baseOrigin}/ads
            </div>
            <div className="text-sm font-bold text-blue-700 dark:text-blue-400 truncate">
              {settings.seoTitle || settings.sectionTitle}
            </div>
            <div className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2">
              {settings.seoDescription || settings.sectionSubtitle}
            </div>
          </div>
        </div>
      </div>

      {/* ADS LIST & CRUD MANAGER */}
      <div className="bg-white/75 dark:bg-slate-900/70 backdrop-blur-xl border border-slate-200/80 dark:border-slate-800 rounded-3xl p-5 space-y-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-amber-600" />
              <span>{tr('فهرست تبلیغات ثبت‌شده', 'قائمة الإعلانات المسجلة', 'Published & Draft Ads')}</span>
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              {tr(
                `حداکثر ${toDigits(settings.maxDisplayedAds || 3)} تبلیغ فعال به‌ترتیب ویژه و اولویت در صفحه عمومی نمایش داده می‌شود.`,
                `سيتم عرض بحد أقصى ${toDigits(settings.maxDisplayedAds || 3)} إعلانات نشطة.`,
                `Up to ${toDigits(settings.maxDisplayedAds || 3)} active ads are displayed publicly by featured & sort order.`
              )}
            </p>
          </div>

          <button
            type="button"
            onClick={openNewAdForm}
            className="min-h-[40px] px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-2xl text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-xs"
            id="btn-add-new-community-ad"
          >
            <Plus className="w-4 h-4" />
            <span>{tr('افزودن تبلیغ جدید', 'إضافة إعلان جديد', 'Add New Ad')}</span>
          </button>
        </div>

        {ads.length === 0 ? (
          <div className="text-center py-8 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-xs text-slate-500 dark:text-slate-400 space-y-2">
            <Megaphone className="w-7 h-7 mx-auto opacity-40" />
            <p>{tr('هنوز هیچ تبلیغی ثبت نشده است. با دکمه «افزودن تبلیغ جدید» اولین تبلیغ عکس، صدا یا فیلم را اضافه کنید.', 'لا توجد إعلانات بعد.', 'No ads yet. Click "Add New Ad" to publish your first photo, audio, or video ad.')}</p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {ads.map((ad, idx) => {
              const isWithinPublicLimit = ad.status === 'active' && ads.slice(0, idx + 1).filter((x) => x.status === 'active').length <= (settings.maxDisplayedAds || 3);
              return (
                <div
                  key={ad.id}
                  className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-950/60 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-14 h-14 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 overflow-hidden flex items-center justify-center shrink-0">
                      {ad.mediaType === 'image' && ad.mediaUrl ? (
                        <img src={ad.mediaUrl} alt={ad.title} className="w-full h-full object-cover" />
                      ) : ad.thumbnailUrl ? (
                        <img src={ad.thumbnailUrl} alt={ad.title} className="w-full h-full object-cover" />
                      ) : (
                        mediaIcon(ad.mediaType)
                      )}
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-black text-slate-900 dark:text-white truncate max-w-[240px]">
                          {ad.title}
                        </span>
                        {ad.isFeatured && (
                          <span className="px-1.5 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[10px] font-bold flex items-center gap-0.5">
                            <Star className="w-2.5 h-2.5" />
                            {tr('ویژه', 'مميز', 'Featured')}
                          </span>
                        )}
                        <span className="px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[10px] font-bold flex items-center gap-1">
                          {mediaIcon(ad.mediaType)}
                          {mediaLabel(ad.mediaType)}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                            ad.status === 'active'
                              ? isWithinPublicLimit
                                ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                                : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                              : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {ad.status === 'active'
                            ? isWithinPublicLimit
                              ? tr('در حال نمایش عمومی', 'ظاهر الآن', 'Live')
                              : tr('خارج از سقف نمایش', 'خارج الحد', 'Over Limit')
                            : ad.status === 'expired'
                            ? tr('منقضی', 'منتهي', 'Expired')
                            : tr('پیش‌نویس', 'مسودة', 'Draft')}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="font-bold text-slate-700 dark:text-slate-300">{ad.advertiserName}</span>
                        <span>· {ad.ownerType === 'member' ? tr('عضو شجره', 'عضو العائلة', 'Tree Member') : tr('خارج از شجره', 'معلن خارجي', 'External')}</span>
                        {ad.city && (
                          <span className="flex items-center gap-0.5">
                            <MapPin className="w-3 h-3" />
                            {ad.city}
                          </span>
                        )}
                        <span className="tabular-nums">{tr('اولویت:', 'الترتيب:', 'Order:')} {toDigits(ad.sortOrder ?? 10)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleQuickToggleSeo(ad)}
                      title={tr('نمایش / عدم نمایش در گوگل', 'الفهرسة في جوجل', 'Toggle Google Indexing')}
                      className={`p-2 rounded-xl border text-[10px] font-bold flex items-center gap-1 cursor-pointer ${
                        ad.allowGoogleIndexing !== false
                          ? 'bg-sky-50 dark:bg-sky-950/50 border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300'
                          : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-400'
                      }`}
                    >
                      <Globe className="w-3.5 h-3.5" />
                      <span>SEO</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopyAdLink(ad.id)}
                      title={tr('کپی لینک مستقیم سئو شده', 'نسخ رابط الإعلان', 'Copy direct ad link')}
                      className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 cursor-pointer"
                    >
                      {copiedId === ad.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickToggleStatus(ad)}
                      title={ad.status === 'active' ? tr('مخفی کردن', 'إخفاء', 'Hide') : tr('انتشار', 'نشر', 'Publish')}
                      className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      {ad.status === 'active' ? <Eye className="w-3.5 h-3.5 text-emerald-600" /> : <EyeOff className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditAdForm(ad)}
                      className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-amber-700 dark:text-amber-300 cursor-pointer"
                      title={tr('ویرایش', 'تعديل', 'Edit')}
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={deletingId === ad.id}
                      onClick={() => handleDeleteAd(ad.id)}
                      className="p-2 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 cursor-pointer disabled:opacity-50"
                      title={tr('حذف', 'حذف', 'Delete')}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ADD / EDIT AD MODAL */}
      {isFormOpen && (
        <div
          className="fixed inset-0 z-[1200] bg-black/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
          onClick={() => setIsFormOpen(false)}
        >
          <form
            onSubmit={handleSaveAd}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[92vh] overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-3xl shadow-2xl p-5 space-y-4 text-xs"
            id="form-community-ad-editor"
          >
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                {draft.id ? tr('ویرایش تبلیغ', 'تعديل الإعلان', 'Edit Advertisement') : tr('ثبت تبلیغ جدید', 'إضافة إعلان جديد', 'Create New Advertisement')}
              </h3>
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {adFeedback && (
              <div
                className={`flex items-center gap-2 px-3 py-2 rounded-xl font-bold ${
                  adFeedback.type === 'ok'
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800'
                    : 'bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 border border-rose-200 dark:border-rose-800'
                }`}
              >
                {adFeedback.type === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
                <span>{adFeedback.text}</span>
              </div>
            )}

            {/* Owner Type */}
            <div className="space-y-2">
              <span className="font-bold text-slate-700 dark:text-slate-300 block">{tr('صاحب تبلیغ:', 'صاحب الإعلان:', 'Advertiser Type:')}</span>
              <div className="grid grid-cols-2 gap-2">
                {(['member', 'external'] as CommunityAdOwnerType[]).map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => setDraft((p) => ({ ...p, ownerType: kind }))}
                    className={`py-2 px-3 rounded-xl border font-black cursor-pointer ${
                      draft.ownerType === kind
                        ? 'bg-emerald-500/15 border-emerald-500 text-emerald-800 dark:text-emerald-200'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {kind === 'member'
                      ? tr('عضو شجره‌نامه', 'عضو من الشجرة', 'Family Tree Member')
                      : tr('فرد یا مجموعه دیگر', 'شخص / جهة أخرى', 'External Advertiser')}
                  </button>
                ))}
              </div>
            </div>

            {draft.ownerType === 'member' && (
              <div className="space-y-1.5 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-3">
                <div className="flex items-center gap-2">
                  <Search className="w-3.5 h-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={memberSearch}
                    onChange={(e) => setMemberSearch(e.target.value)}
                    placeholder={tr('جستجوی عضو شجره‌نامه...', 'ابحث عن عضو...', 'Search tree member...')}
                    className="flex-1 bg-transparent outline-none text-slate-900 dark:text-white"
                  />
                </div>
                <select
                  value={draft.linkedMemberId || ''}
                  onChange={(e) => {
                    const selected = memberOptions.find((m) => m.id === e.target.value);
                    setDraft((p) => ({
                      ...p,
                      linkedMemberId: e.target.value,
                      advertiserName: selected ? selected.name : p.advertiserName,
                      contactPhone: p.contactPhone || selected?.phone || '',
                    }));
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                >
                  <option value="">{tr('-- انتخاب عضو از شجره‌نامه (اختیاری) --', '-- اختر عضواً --', '-- Select Member (optional) --')}</option>
                  {memberOptions.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-bold text-slate-700 dark:text-slate-300">{tr('عنوان تبلیغ *', 'عنوان الإعلان *', 'Ad Title *')}</span>
                <input
                  type="text"
                  required
                  value={draft.title}
                  onChange={(e) => setDraft((p) => ({ ...p, title: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </label>

              <label className="space-y-1">
                <span className="font-bold text-slate-700 dark:text-slate-300">{tr('نام تبلیغ‌دهنده / فروشگاه *', 'اسم المعلن *', 'Advertiser Name *')}</span>
                <input
                  type="text"
                  required
                  value={draft.advertiserName}
                  onChange={(e) => setDraft((p) => ({ ...p, advertiserName: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </label>
            </div>

            <label className="space-y-1 block">
              <span className="font-bold text-slate-700 dark:text-slate-300">{tr('توضیحات تبلیغ (برای نمایش و سئو گوگل)', 'وصف الإعلان', 'Description (Display & Google SEO)')}</span>
              <textarea
                rows={3}
                value={draft.description}
                onChange={(e) => setDraft((p) => ({ ...p, description: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
              />
            </label>

            {/* Media Type Selector + Upload / URL */}
            <div className="space-y-2.5 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-3.5">
              <span className="font-bold text-slate-700 dark:text-slate-300 block">{tr('نوع رسانه تبلیغ (عکس / صدا / فیلم)', 'نوع الوسائط', 'Media Type (Image / Audio / Video)')}</span>
              <div className="grid grid-cols-3 gap-2">
                {(['image', 'audio', 'video'] as CommunityAdMediaType[]).map((mt) => (
                  <button
                    key={mt}
                    type="button"
                    onClick={() => setDraft((p) => ({ ...p, mediaType: mt, mediaUrl: mt === p.mediaType ? p.mediaUrl : '' }))}
                    className={`py-2 rounded-xl border font-black flex items-center justify-center gap-1.5 cursor-pointer ${
                      draft.mediaType === mt
                        ? 'bg-amber-500/15 border-amber-500 text-amber-800 dark:text-amber-200'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {mediaIcon(mt)}
                    <span>{mediaLabel(mt)}</span>
                  </button>
                ))}
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <label className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-black cursor-pointer">
                  <Upload className="w-4 h-4" />
                  <span>
                    {draft.mediaType === 'audio'
                      ? tr('آپلود فایل صوتی', 'رفع صوت', 'Upload Audio')
                      : draft.mediaType === 'video'
                      ? tr('آپلود ویدیو', 'رفع فيديو', 'Upload Video')
                      : tr('آپلود تصویر', 'رفع صورة', 'Upload Image')}
                  </span>
                  <input
                    type="file"
                    className="hidden"
                    accept={draft.mediaType === 'audio' ? 'audio/*' : draft.mediaType === 'video' ? 'video/*' : 'image/*'}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleUploadMediaFile(f, 'media');
                      e.target.value = '';
                    }}
                  />
                </label>

                <input
                  type="text"
                  dir="ltr"
                  value={draft.mediaUrl}
                  onChange={(e) => setDraft((p) => ({ ...p, mediaUrl: e.target.value }))}
                  placeholder={tr('یا لینک مستقیم رسانه (https://...)', 'أو رابط مباشر...', 'Or paste direct URL (https://...)')}
                  className="flex-[2] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-[11px] text-slate-900 dark:text-white"
                />
              </div>

              {draft.mediaType !== 'image' && (
                <div className="flex flex-col sm:flex-row items-center gap-2 pt-1">
                  <label className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-bold cursor-pointer">
                    <ImageIcon className="w-3.5 h-3.5 text-emerald-600" />
                    <span>{tr('آپلود کاور (اختیاری)', 'صورة غلاف (اختياري)', 'Cover Thumbnail (optional)')}</span>
                    <input
                      type="file"
                      className="hidden"
                      accept="image/*"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleUploadMediaFile(f, 'thumb');
                        e.target.value = '';
                      }}
                    />
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={draft.thumbnailUrl || ''}
                    onChange={(e) => setDraft((p) => ({ ...p, thumbnailUrl: e.target.value }))}
                    placeholder={tr('لینک تصویر کاور...', 'رابط الغلاف...', 'Thumbnail URL...')}
                    className="flex-1 w-full px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-[11px]"
                  />
                </div>
              )}

              {uploadProgress !== null && (
                <div className="space-y-1">
                  <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div className="h-full bg-emerald-600 transition-all" style={{ width: `${uploadProgress}%` }} />
                  </div>
                  <div className="text-[10px] text-slate-500 text-center tabular-nums">
                    {tr(`در حال بارگذاری... ${toDigits(uploadProgress)}%`, `${toDigits(uploadProgress)}%`, `Uploading... ${uploadProgress}%`)}
                  </div>
                </div>
              )}

              {uploadError && <div className="text-[11px] font-bold text-rose-600">{uploadError}</div>}

              {draft.mediaUrl && draft.mediaType === 'image' && (
                <img src={draft.mediaUrl} alt="preview" className="max-h-40 rounded-xl mx-auto object-contain border border-slate-200 dark:border-slate-700" />
              )}
              {draft.mediaUrl && draft.mediaType === 'audio' && (
                <audio controls src={draft.mediaUrl} className="w-full" />
              )}
              {draft.mediaUrl && draft.mediaType === 'video' && !/youtube|youtu\.be|aparat/i.test(draft.mediaUrl) && (
                <video controls src={draft.mediaUrl} className="max-h-44 w-full rounded-xl bg-black" />
              )}
            </div>

            {/* Contact & Categorization */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="space-y-1">
                <span className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                  <Phone className="w-3 h-3" /> {tr('تلفن تماس', 'الهاتف', 'Phone')}
                </span>
                <input
                  type="text"
                  dir="ltr"
                  value={draft.contactPhone || ''}
                  onChange={(e) => setDraft((p) => ({ ...p, contactPhone: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                />
              </label>

              <label className="space-y-1">
                <span className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                  <MessageCircle className="w-3 h-3" /> {tr('واتساپ', 'واتساب', 'WhatsApp')}
                </span>
                <input
                  type="text"
                  dir="ltr"
                  value={draft.contactWhatsapp || ''}
                  onChange={(e) => setDraft((p) => ({ ...p, contactWhatsapp: e.target.value }))}
                  placeholder="98917..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                />
              </label>

              <label className="space-y-1">
                <span className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                  <MapPin className="w-3 h-3" /> {tr('شهر / منطقه', 'المدينة', 'City')}
                </span>
                <input
                  type="text"
                  value={draft.city || ''}
                  onChange={(e) => setDraft((p) => ({ ...p, city: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-bold text-slate-700 dark:text-slate-300">{tr('دسته‌بندی (مثلاً: پزشکی، فروشگاهی، خدماتی)', 'التصنيف', 'Category')}</span>
                <input
                  type="text"
                  value={draft.category || ''}
                  onChange={(e) => setDraft((p) => ({ ...p, category: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </label>

              <label className="space-y-1">
                <span className="font-bold text-slate-700 dark:text-slate-300">{tr('وب‌سایت / اینستاگرام (اختیاری)', 'رابط الموقع', 'Website URL (optional)')}</span>
                <input
                  type="text"
                  dir="ltr"
                  value={draft.websiteUrl || ''}
                  onChange={(e) => setDraft((p) => ({ ...p, websiteUrl: e.target.value }))}
                  placeholder="https://..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                />
              </label>
            </div>

            <label className="space-y-1 block">
              <span className="font-bold text-slate-700 dark:text-slate-300">{tr('کلمات کلیدی سئو برای جستجوی گوگل', 'كلمات مفتاحية لجوجل', 'Google SEO Keywords')}</span>
              <input
                type="text"
                value={draft.keywords || ''}
                onChange={(e) => setDraft((p) => ({ ...p, keywords: e.target.value }))}
                placeholder={tr('مثال: دکتر کاریان، فروشگاه مواد غذایی صدیقی...', 'مثال: متجر، خدمات...', 'e.g., clinic, shop, Karian...')}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </label>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
              <label className="space-y-1">
                <span className="font-bold text-slate-700 dark:text-slate-300">{tr('وضعیت', 'الحالة', 'Status')}</span>
                <select
                  value={draft.status}
                  onChange={(e) => setDraft((p) => ({ ...p, status: e.target.value as CommunityAdStatus }))}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="active">{tr('فعال', 'نشط', 'Active')}</option>
                  <option value="draft">{tr('پیش‌نویس', 'مسودة', 'Draft')}</option>
                  <option value="expired">{tr('منقضی', 'منتهي', 'Expired')}</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-bold text-slate-700 dark:text-slate-300">{tr('ترتیب نمایش', 'الترتيب', 'Sort Order')}</span>
                <input
                  type="number"
                  min={0}
                  value={draft.sortOrder ?? 10}
                  onChange={(e) => setDraft((p) => ({ ...p, sortOrder: Math.max(0, Math.floor(Number(e.target.value) || 0)) }))}
                  className="w-full px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 tabular-nums"
                />
              </label>

              <label className="flex items-center gap-1.5 font-bold py-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(draft.isFeatured)}
                  onChange={(e) => setDraft((p) => ({ ...p, isFeatured: e.target.checked }))}
                  className="w-4 h-4 accent-amber-500"
                />
                <span>{tr('تبلیغ ویژه', 'إعلان مميز', 'Featured')}</span>
              </label>

              <label className="flex items-center gap-1.5 font-bold py-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.allowGoogleIndexing !== false}
                  onChange={(e) => setDraft((p) => ({ ...p, allowGoogleIndexing: e.target.checked }))}
                  className="w-4 h-4 accent-sky-600"
                />
                <span>{tr('ایندکس در گوگل', 'فهرسة جوجل', 'Google SEO')}</span>
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="px-4 py-2 rounded-2xl border border-slate-200 dark:border-slate-700 font-bold cursor-pointer"
              >
                {tr('انصراف', 'إلغاء', 'Cancel')}
              </button>
              <button
                type="submit"
                disabled={savingAd || uploadProgress !== null}
                className="px-5 py-2 rounded-2xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white font-black flex items-center gap-1.5 cursor-pointer shadow-xs"
                id="btn-submit-community-ad"
              >
                <Save className="w-4 h-4" />
                <span>{savingAd ? tr('در حال ذخیره...', 'جارٍ الحفظ...', 'Saving...') : tr('ذخیره و انتشار تبلیغ', 'حفظ الإعلان', 'Save Ad')}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
