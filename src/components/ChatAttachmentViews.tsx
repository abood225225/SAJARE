/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import {
  Camera,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Film,
  Image as ImageIcon,
  Loader2,
  Lock,
  MapPin,
  Mic,
  Phone,
  Send,
  UserPlus,
  X,
} from 'lucide-react';
import type { ChatMessage, ChatMessageAttachment, ChatMessageType, FamilyMember } from '../types';
import { useLanguage } from '../utils/i18n';
import { decryptChatAttachmentToBlobUrl, type E2eeEncryptedFileMeta } from '../utils/chatE2ee';

export function formatChatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatAudioDuration(sec?: number): string {
  if (!sec || !Number.isFinite(sec) || sec <= 0) return '0:00';
  const total = Math.max(0, Math.round(sec));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function isSafeMediaHref(url?: string): boolean {
  if (!url) return false;
  return /^(https?:\/\/|blob:|\/uploads\/chat\/|\/api\/chat\/media\/|data:(image\/(jpeg|png|webp|gif)|audio\/|video\/(mp4|webm|quicktime)))/i.test(
    url.trim()
  );
}

interface ChatAttachmentBubbleProps {
  message: ChatMessage;
  isMine: boolean;
  onOpenImageLightbox: (url: string, fileName?: string) => void;
  autoDownloadImages?: boolean;
  autoDownloadAudio?: boolean;
  autoDownloadVideo?: boolean;
  e2eeFileMeta?: E2eeEncryptedFileMeta;
}

export function ChatAttachmentBubble({
  message,
  isMine,
  onOpenImageLightbox,
  autoDownloadImages = true,
  autoDownloadAudio = true,
  autoDownloadVideo = true,
  e2eeFileMeta,
}: ChatAttachmentBubbleProps) {
  const { tr } = useLanguage();
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [isManuallyLoaded, setIsManuallyLoaded] = useState(false);
  const [decryptedUrl, setDecryptedUrl] = useState<string | null>(null);
  const [decrypting, setDecrypting] = useState(false);
  const [decryptError, setDecryptError] = useState(false);

  const att = message.attachment;
  const shouldAutoDecrypt = Boolean(
    e2eeFileMeta &&
      att?.url &&
      (isManuallyLoaded ||
        (message.type === 'image' && (isMine || autoDownloadImages)) ||
        (message.type === 'audio' && (isMine || autoDownloadAudio)) ||
        (message.type === 'video' && (isMine || autoDownloadVideo)))
  );

  useEffect(() => {
    if (!shouldAutoDecrypt || !e2eeFileMeta || !att?.url || decryptedUrl || decryptError) return;
    let cancelled = false;
    setDecrypting(true);
    decryptChatAttachmentToBlobUrl(att.url, e2eeFileMeta)
      .then((blobUrl) => {
        if (!cancelled) setDecryptedUrl(blobUrl);
      })
      .catch(() => {
        if (!cancelled) setDecryptError(true);
      })
      .finally(() => {
        if (!cancelled) setDecrypting(false);
      });
    return () => {
      cancelled = true;
    };
  }, [shouldAutoDecrypt, e2eeFileMeta, att?.url, decryptedUrl, decryptError]);

  if (!att || message.isDeleted || message.type === 'text' || message.type === 'system') {
    return null;
  }

  const displayFileName = e2eeFileMeta?.n || att.fileName;
  const effectiveUrl = e2eeFileMeta ? decryptedUrl || '' : att.url || '';
  const hasSafeEncryptedSrc = Boolean(e2eeFileMeta && isSafeMediaHref(att.url));

  const copyText = (key: string, val: string) => {
    try {
      navigator.clipboard?.writeText(val);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1800);
    } catch {
      // ignore
    }
  };

  if (message.type === 'image' && isSafeMediaHref(att.url)) {
    const shouldRenderImage = isMine || autoDownloadImages || isManuallyLoaded;
    if (!shouldRenderImage || (hasSafeEncryptedSrc && !decryptedUrl)) {
      return (
        <div
          className={`flex items-center gap-2.5 rounded-xl p-2.5 min-w-[220px] max-w-[290px] border ${
            isMine
              ? 'bg-white/10 border-white/15 text-white'
              : 'bg-stone-100 dark:bg-slate-800 border-stone-200 dark:border-slate-700 text-stone-900 dark:text-white'
          }`}
        >
          <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
            {decrypting ? <Loader2 className="w-5 h-5 animate-spin" /> : <ImageIcon className="w-5 h-5" />}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-black truncate flex items-center gap-1">
              {e2eeFileMeta && <Lock className="w-3 h-3 shrink-0 opacity-80" />}
              <span className="truncate">{displayFileName || tr('تصویر دریافتی', 'صورة مستلمة', 'Received image')}</span>
            </div>
            <div className="text-[10px] opacity-75">
              {decryptError
                ? tr('خطا در رمزگشایی تصویر', 'تعذر فك تشفير الصورة', 'Failed to decrypt image')
                : decrypting
                  ? tr('در حال رمزگشایی...', 'جارٍ فك التشفير...', 'Decrypting...')
                  : att.fileSize
                    ? `${tr('تصویر', 'صورة', 'Image')} • ${formatChatFileSize(att.fileSize)}`
                    : tr('برای مشاهده لمس کنید', 'اضغط للعرض', 'Tap to load')}
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {!decrypting && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setDecryptError(false);
                  setIsManuallyLoaded(true);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-[#1B4332] hover:bg-[#143527] text-white text-[10px] font-black cursor-pointer"
              >
                {tr('مشاهده', 'عرض', 'Load')}
              </button>
            )}
            {!e2eeFileMeta && (
              <a
                href={att.url}
                download={displayFileName || true}
                onClick={(e) => e.stopPropagation()}
                title={tr('ذخیره در دستگاه', 'حفظ على الجهاز', 'Save to device')}
                className="p-1.5 rounded-lg border border-stone-300 dark:border-slate-600 hover:bg-stone-200 dark:hover:bg-slate-700 text-stone-700 dark:text-slate-200"
              >
                <Download className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        </div>
      );
    }
    return (
      <div className="relative group max-w-[260px] sm:max-w-[300px]">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (effectiveUrl) onOpenImageLightbox(effectiveUrl, displayFileName);
          }}
          className="block rounded-xl overflow-hidden w-full border border-black/10 dark:border-white/10 cursor-zoom-in bg-black/5"
        >
          <img
            src={effectiveUrl}
            alt={displayFileName || tr('تصویر', 'صورة', 'Image')}
            loading="lazy"
            className="w-full max-h-[280px] object-cover block"
          />
        </button>
        {effectiveUrl && (
          <a
            href={effectiveUrl}
            download={displayFileName || true}
            onClick={(e) => e.stopPropagation()}
            title={tr('دانلود تصویر در دستگاه', 'تنزيل الصورة', 'Download image')}
            className="absolute bottom-2 end-2 p-1.5 rounded-lg bg-black/55 hover:bg-black/75 text-white opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
          >
            <Download className="w-3.5 h-3.5" />
          </a>
        )}
      </div>
    );
  }

  if (message.type === 'video' && isSafeMediaHref(att.url)) {
    const shouldRenderVideo = isMine || autoDownloadVideo || isManuallyLoaded;
    if (!shouldRenderVideo || (hasSafeEncryptedSrc && !decryptedUrl)) {
      return (
        <div
          className={`flex items-center gap-2.5 rounded-xl p-2.5 min-w-[220px] max-w-[300px] border ${
            isMine
              ? 'bg-white/10 border-white/15 text-white'
              : 'bg-stone-100 dark:bg-slate-800 border-stone-200 dark:border-slate-700 text-stone-900 dark:text-white'
          }`}
        >
          <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
            {decrypting ? <Loader2 className="w-5 h-5 animate-spin" /> : <Film className="w-5 h-5" />}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-black truncate flex items-center gap-1">
              {e2eeFileMeta && <Lock className="w-3 h-3 shrink-0 opacity-80" />}
              <span className="truncate">{displayFileName || tr('ویدیو دریافتی', 'فيديو مستلم', 'Received video')}</span>
            </div>
            <div className="text-[10px] opacity-75">
              {decryptError
                ? tr('خطا در رمزگشایی ویدیو', 'تعذر فك تشفير الفيديو', 'Failed to decrypt video')
                : decrypting
                  ? tr('در حال رمزگشایی...', 'جارٍ فك التشفير...', 'Decrypting...')
                  : att.fileSize
                    ? `${tr('ویدیو', 'فيديو', 'Video')} • ${formatChatFileSize(att.fileSize)}`
                    : tr('برای بارگذاری لمس کنید', 'اضغط للتحميل', 'Tap to load')}
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {!decrypting && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setDecryptError(false);
                  setIsManuallyLoaded(true);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-[#1B4332] hover:bg-[#143527] text-white text-[10px] font-black cursor-pointer"
              >
                {tr('پخش', 'تشغيل', 'Play')}
              </button>
            )}
            {!e2eeFileMeta && (
              <a
                href={att.url}
                download={displayFileName || true}
                onClick={(e) => e.stopPropagation()}
                title={tr('ذخیره در دستگاه', 'حفظ على الجهاز', 'Save to device')}
                className="p-1.5 rounded-lg border border-stone-300 dark:border-slate-600 hover:bg-stone-200 dark:hover:bg-slate-700 text-stone-700 dark:text-slate-200"
              >
                <Download className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        </div>
      );
    }
    return (
      <div className="rounded-xl overflow-hidden max-w-[270px] sm:max-w-[320px] bg-black border border-black/10 dark:border-white/10">
        <video
          src={effectiveUrl}
          controls
          playsInline
          preload="metadata"
          className="w-full max-h-[280px] block"
        />
        <div className="px-2.5 py-1 text-[10px] text-white/80 flex items-center justify-between gap-2">
          <span className="truncate flex items-center gap-1">
            {e2eeFileMeta && <Lock className="w-2.5 h-2.5 shrink-0" />}
            <span className="truncate">{displayFileName || tr('ویدیو', 'فيديو', 'Video')}</span>
          </span>
          <div className="flex items-center gap-2 shrink-0">
            {att.fileSize ? <span>{formatChatFileSize(att.fileSize)}</span> : null}
            <a
              href={effectiveUrl}
              download={displayFileName || true}
              onClick={(e) => e.stopPropagation()}
              title={tr('ذخیره در دستگاه', 'حفظ على الجهاز', 'Save to device')}
              className="p-0.5 rounded hover:bg-white/15 text-white"
            >
              <Download className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </div>
    );
  }

  if (message.type === 'audio' && isSafeMediaHref(att.url)) {
    const shouldRenderAudio = isMine || autoDownloadAudio || isManuallyLoaded;
    if (!shouldRenderAudio || (hasSafeEncryptedSrc && !decryptedUrl)) {
      return (
        <div
          className={`flex items-center gap-2.5 rounded-xl p-2.5 min-w-[220px] max-w-[290px] border ${
            isMine
              ? 'bg-white/10 border-white/15 text-white'
              : 'bg-stone-100 dark:bg-slate-800 border-stone-200 dark:border-slate-700 text-stone-900 dark:text-white'
          }`}
        >
          <div className="w-9 h-9 rounded-xl bg-teal-100 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
            {decrypting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mic className="w-4 h-4" />}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-black truncate flex items-center gap-1">
              {e2eeFileMeta && <Lock className="w-3 h-3 shrink-0 opacity-80" />}
              <span>{tr('پیام صوتی', 'رسالة صوتية', 'Voice message')}</span>
            </div>
            <div className="text-[10px] opacity-75">
              {decryptError
                ? tr('خطا در رمزگشایی صدا', 'تعذر فك تشفير الصوت', 'Failed to decrypt audio')
                : decrypting
                  ? tr('در حال رمزگشایی...', 'جارٍ فك التشفير...', 'Decrypting...')
                  : [
                      att.durationSec ? formatAudioDuration(att.durationSec) : '',
                      att.fileSize ? formatChatFileSize(att.fileSize) : '',
                    ]
                      .filter(Boolean)
                      .join(' • ') || tr('برای پخش لمس کنید', 'اضغط للتشغيل', 'Tap to load')}
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {!decrypting && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setDecryptError(false);
                  setIsManuallyLoaded(true);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-[#1B4332] hover:bg-[#143527] text-white text-[10px] font-black cursor-pointer"
              >
                {tr('پخش', 'تشغيل', 'Play')}
              </button>
            )}
            {!e2eeFileMeta && (
              <a
                href={att.url}
                download={displayFileName || true}
                onClick={(e) => e.stopPropagation()}
                title={tr('ذخیره در دستگاه', 'حفظ على الجهاز', 'Save to device')}
                className="p-1.5 rounded-lg border border-stone-300 dark:border-slate-600 hover:bg-stone-200 dark:hover:bg-slate-700 text-stone-700 dark:text-slate-200"
              >
                <Download className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        </div>
      );
    }
    return (
      <div
        className={`rounded-xl p-2 min-w-[220px] max-w-[290px] space-y-1 ${
          isMine ? 'bg-white/10' : 'bg-stone-100 dark:bg-slate-800'
        }`}
      >
        <div className="flex items-center justify-between gap-2 text-[10px] font-bold opacity-85">
          <span className="inline-flex items-center gap-1">
            {e2eeFileMeta ? <Lock className="w-3 h-3" /> : <Mic className="w-3 h-3" />}
            <span>{tr('پیام صوتی', 'رسالة صوتية', 'Voice message')}</span>
          </span>
          <div className="flex items-center gap-1.5">
            {att.durationSec ? <span>{formatAudioDuration(att.durationSec)}</span> : null}
            <a
              href={effectiveUrl}
              download={displayFileName || true}
              onClick={(e) => e.stopPropagation()}
              title={tr('ذخیره در دستگاه', 'حفظ على الجهاز', 'Save to device')}
              className="p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10"
            >
              <Download className="w-3 h-3" />
            </a>
          </div>
        </div>
        <audio src={effectiveUrl} controls preload="metadata" className="w-full h-9 block" />
      </div>
    );
  }

  if (message.type === 'file' && isSafeMediaHref(att.url)) {
    if (e2eeFileMeta && !decryptedUrl) {
      return (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (decrypting) return;
            setDecrypting(true);
            setDecryptError(false);
            void decryptChatAttachmentToBlobUrl(att.url!, e2eeFileMeta)
              .then((blobUrl) => {
                setDecryptedUrl(blobUrl);
                const a = document.createElement('a');
                a.href = blobUrl;
                a.download = displayFileName || 'file';
                document.body.appendChild(a);
                a.click();
                a.remove();
              })
              .catch(() => setDecryptError(true))
              .finally(() => setDecrypting(false));
          }}
          className={`flex items-center gap-2.5 rounded-xl p-2.5 min-w-[210px] max-w-[290px] border transition-colors text-start cursor-pointer ${
            isMine
              ? 'bg-white/10 border-white/15 hover:bg-white/20 text-white'
              : 'bg-stone-100 dark:bg-slate-800 border-stone-200 dark:border-slate-700 hover:bg-stone-200/70 dark:hover:bg-slate-700 text-stone-900 dark:text-white'
          }`}
        >
          <div
            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
              isMine ? 'bg-white/15' : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
            }`}
          >
            {decrypting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-black truncate">{displayFileName || tr('فایل رمزگذاری‌شده', 'ملف مشفر', 'Encrypted file')}</div>
            <div className="text-[10px] opacity-75">
              {decryptError
                ? tr('خطا در رمزگشایی فایل', 'تعذر فك التشفير', 'Decrypt failed')
                : decrypting
                  ? tr('در حال رمزگشایی...', 'جارٍ فك التشفير...', 'Decrypting...')
                  : att.fileSize
                    ? `${formatChatFileSize(att.fileSize)} • ${tr('دانلود امن', 'تنزيل آمن', 'Secure download')}`
                    : tr('برای رمزگشایی و دانلود لمس کنید', 'اضغط للتنزيل الآمن', 'Tap to decrypt')}
            </div>
          </div>
          <Download className="w-4 h-4 shrink-0 opacity-80" />
        </button>
      );
    }
    return (
      <a
        href={effectiveUrl}
        download={displayFileName || true}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => e.stopPropagation()}
        className={`flex items-center gap-2.5 rounded-xl p-2.5 min-w-[210px] max-w-[290px] border transition-colors ${
          isMine
            ? 'bg-white/10 border-white/15 hover:bg-white/20 text-white'
            : 'bg-stone-100 dark:bg-slate-800 border-stone-200 dark:border-slate-700 hover:bg-stone-200/70 dark:hover:bg-slate-700 text-stone-900 dark:text-white'
        }`}
      >
        <div
          className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
            isMine ? 'bg-white/15' : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
          }`}
        >
          <FileText className="w-4 h-4" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-black truncate">{displayFileName || tr('فایل پیوست', 'ملف مرفق', 'Attachment')}</div>
          {att.fileSize ? <div className="text-[10px] opacity-75">{formatChatFileSize(att.fileSize)}</div> : null}
        </div>
        <Download className="w-4 h-4 shrink-0 opacity-80" />
      </a>
    );
  }

  if (message.type === 'location' && typeof att.latitude === 'number' && typeof att.longitude === 'number') {
    const lat = att.latitude.toFixed(6);
    const lng = att.longitude.toFixed(6);
    const mapsUrl = `https://www.google.com/maps?q=${encodeURIComponent(`${lat},${lng}`)}`;
    const osmUrl = `https://www.openstreetmap.org/?mlat=${encodeURIComponent(lat)}&mlon=${encodeURIComponent(lng)}#map=16/${encodeURIComponent(lat)}/${encodeURIComponent(lng)}`;
    return (
      <div
        className={`rounded-xl p-2.5 min-w-[220px] max-w-[290px] border space-y-2 ${
          isMine
            ? 'bg-white/10 border-white/15 text-white'
            : 'bg-stone-100 dark:bg-slate-800 border-stone-200 dark:border-slate-700 text-stone-900 dark:text-white'
        }`}
      >
        <div className="flex items-start gap-2">
          <div
            className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
              isMine ? 'bg-rose-500/30 text-rose-100' : 'bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-300'
            }`}
          >
            <MapPin className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-black truncate">
              {att.locationLabel || tr('موقعیت جغرافیایی اشتراک‌گذاشته‌شده', 'موقع جغرافي', 'Shared Location')}
            </div>
            <div className="text-[10px] font-mono opacity-80" dir="ltr">
              {lat}, {lng}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          <a
            href={mapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-black ${
              isMine ? 'bg-white text-[#1B4332]' : 'bg-[#1B4332] text-white'
            }`}
          >
            <ExternalLink className="w-3 h-3" />
            <span>{tr('گوگل مپ', 'خرائط جوجل', 'Google Maps')}</span>
          </a>
          <a
            href={osmUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold border ${
              isMine ? 'border-white/25 hover:bg-white/10' : 'border-stone-300 dark:border-slate-600 hover:bg-stone-200 dark:hover:bg-slate-700'
            }`}
          >
            <span>{tr('نقشه باز', 'خريطة OSM', 'OSM')}</span>
          </a>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              copyText('loc', `${lat}, ${lng}`);
            }}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
              isMine ? 'bg-white/10 hover:bg-white/20' : 'bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700'
            }`}
          >
            {copiedKey === 'loc' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
            <span>{tr('کپی', 'نسخ', 'Copy')}</span>
          </button>
        </div>
      </div>
    );
  }

  if (message.type === 'contact' && (att.contactPhone || att.contactName)) {
    const cleanTel = String(att.contactPhone || '').replace(/[^\d+]/g, '');
    return (
      <div
        className={`rounded-xl p-2.5 min-w-[220px] max-w-[290px] border space-y-2 ${
          isMine
            ? 'bg-white/10 border-white/15 text-white'
            : 'bg-stone-100 dark:bg-slate-800 border-stone-200 dark:border-slate-700 text-stone-900 dark:text-white'
        }`}
      >
        <div className="flex items-center gap-2.5">
          <div
            className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
              isMine ? 'bg-sky-400/25 text-sky-100' : 'bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300'
            }`}
          >
            <Phone className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-black truncate">{att.contactName || tr('مخاطب', 'جهة اتصال', 'Contact')}</div>
            {att.contactPhone && (
              <div className="text-[11px] font-mono font-bold opacity-90" dir="ltr">
                {att.contactPhone}
              </div>
            )}
            {att.contactNote && <div className="text-[10px] opacity-75 truncate">{att.contactNote}</div>}
          </div>
        </div>
        {att.contactPhone && (
          <div className="flex items-center gap-1.5">
            {cleanTel && (
              <a
                href={`tel:${cleanTel}`}
                onClick={(e) => e.stopPropagation()}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-black ${
                  isMine ? 'bg-white text-[#1B4332]' : 'bg-[#1B4332] text-white'
                }`}
              >
                <Phone className="w-3 h-3" />
                <span>{tr('تماس', 'اتصال', 'Call')}</span>
              </a>
            )}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                copyText('phone', att.contactPhone || '');
              }}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                isMine ? 'bg-white/10 hover:bg-white/20' : 'bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700'
              }`}
            >
              {copiedKey === 'phone' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              <span>{tr('کپی شماره', 'نسخ الرقم', 'Copy number')}</span>
            </button>
          </div>
        )}
      </div>
    );
  }

  return null;
}

interface ChatMediaLightboxProps {
  url: string;
  fileName?: string;
  onClose: () => void;
}

export function ChatMediaLightbox({ url, fileName, onClose }: ChatMediaLightboxProps) {
  const { tr } = useLanguage();
  return (
    <div
      className="fixed inset-0 z-[120] bg-black/90 backdrop-blur-sm flex flex-col items-center justify-center p-4"
      onClick={onClose}
    >
      <div className="w-full max-w-4xl flex items-center justify-between gap-3 mb-3 text-white" onClick={(e) => e.stopPropagation()}>
        <span className="text-xs font-bold truncate">{fileName || tr('پیش‌نمایش تصویر', 'معاينة الصورة', 'Image preview')}</span>
        <div className="flex items-center gap-2 shrink-0">
          <a
            href={url}
            download={fileName || true}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{tr('دانلود', 'تنزيل', 'Download')}</span>
          </a>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/15 hover:bg-white/25 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
      <img
        src={url}
        alt={fileName || 'image'}
        onClick={(e) => e.stopPropagation()}
        className="max-w-full max-h-[82vh] rounded-2xl object-contain shadow-2xl"
      />
    </div>
  );
}

interface ChatAttachmentMenuProps {
  onClose: () => void;
  onPickFile: (kind: 'image' | 'camera' | 'video' | 'audio' | 'file') => void;
  onSendAttachment: (type: ChatMessageType, attachment: ChatMessageAttachment, caption?: string) => Promise<void>;
  members: Record<string, FamilyMember>;
  hideFemalesLocked: boolean;
  isMemberLocked: (m: FamilyMember) => boolean;
}

export function ChatAttachmentMenu({
  onClose,
  onPickFile,
  onSendAttachment,
  members,
  isMemberLocked,
}: ChatAttachmentMenuProps) {
  const { tr } = useLanguage();
  const [mode, setMode] = useState<'menu' | 'location' | 'contact'>('menu');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  // Location fields
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [locLabel, setLocLabel] = useState('');
  const [locating, setLocating] = useState(false);

  // Contact fields
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactNote, setContactNote] = useState('');
  const [memberSearch, setMemberSearch] = useState('');

  const detectLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setErr(tr('مرورگر شما از موقعیت‌یاب پشتیبانی نمی‌کند.', 'متصفحك لا يدعم تحديد الموقع.', 'Geolocation is not supported.'));
      return;
    }
    setLocating(true);
    setErr('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(6));
        setLng(pos.coords.longitude.toFixed(6));
        setLocating(false);
      },
      () => {
        setLocating(false);
        setErr(tr('دسترسی به موقعیت مکانی رد شد یا ناموفق بود. می‌توانید مختصات را دستی وارد کنید.', 'تعذر الحصول على الموقع.', 'Could not detect location.'));
      },
      { enableHighAccuracy: true, timeout: 12000 }
    );
  };

  const submitLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    const nLat = parseFloat(lat);
    const nLng = parseFloat(lng);
    if (!Number.isFinite(nLat) || !Number.isFinite(nLng) || nLat < -90 || nLat > 90 || nLng < -180 || nLng > 180) {
      setErr(tr('مختصات عرض و طول جغرافیایی معتبر نیست.', 'الإحداثيات غير صالحة.', 'Invalid coordinates.'));
      return;
    }
    setBusy(true);
    setErr('');
    try {
      await onSendAttachment('location', {
        latitude: nLat,
        longitude: nLng,
        ...(locLabel.trim() ? { locationLabel: locLabel.trim() } : {}),
      });
      onClose();
    } catch (error: any) {
      setErr(error?.message || tr('ارسال موقعیت ناموفق بود.', 'تعذر الإرسال.', 'Failed to send location.'));
    } finally {
      setBusy(false);
    }
  };

  const submitContact = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = contactName.trim();
    const phone = contactPhone.trim();
    if (!name || !phone) {
      setErr(tr('نام و شماره تلفن الزامی است.', 'الاسم ورقم الهاتف مطلوبان.', 'Name and phone are required.'));
      return;
    }
    setBusy(true);
    setErr('');
    try {
      await onSendAttachment('contact', {
        contactName: name,
        contactPhone: phone,
        ...(contactNote.trim() ? { contactNote: contactNote.trim() } : {}),
      });
      onClose();
    } catch (error: any) {
      setErr(error?.message || tr('ارسال مخاطب ناموفق بود.', 'تعذر الإرسال.', 'Failed to send contact.'));
    } finally {
      setBusy(false);
    }
  };

  const contactCandidates = React.useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return Object.values(members || {})
      .filter((m) => m && !isMemberLocked(m) && (m.phone || '').trim().length > 0)
      .filter((m) => {
        if (!q) return true;
        return `${m.firstName || ''} ${m.lastName || ''} ${m.phone || ''}`.toLowerCase().includes(q);
      })
      .slice(0, 6);
  }, [members, memberSearch, isMemberLocked]);

  if (mode === 'location') {
    return (
      <form
        onSubmit={submitLocation}
        className="mb-2 p-3 rounded-2xl bg-stone-50 dark:bg-slate-800 border border-stone-200 dark:border-slate-700 space-y-2.5"
      >
        <div className="flex items-center justify-between">
          <div className="text-xs font-black text-stone-900 dark:text-white flex items-center gap-1.5">
            <MapPin className="w-4 h-4 text-rose-500" />
            <span>{tr('ارسال موقعیت جغرافیایی', 'إرسال موقع جغرافي', 'Share Location')}</span>
          </div>
          <button type="button" onClick={() => setMode('menu')} className="text-xs text-stone-500 hover:text-stone-900 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        <button
          type="button"
          onClick={detectLocation}
          disabled={locating}
          className="w-full py-2 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-700 dark:text-rose-200 border border-rose-200 dark:border-rose-800 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
        >
          {locating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <MapPin className="w-3.5 h-3.5" />}
          <span>{tr('دریافت خودکار موقعیت فعلی من (GPS)', 'تحديد موقعي الحالي تلقائياً', 'Use my current GPS location')}</span>
        </button>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="text"
            dir="ltr"
            value={lat}
            onChange={(e) => setLat(e.target.value)}
            placeholder="Latitude (e.g. 27.648)"
            className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 text-xs font-mono"
          />
          <input
            type="text"
            dir="ltr"
            value={lng}
            onChange={(e) => setLng(e.target.value)}
            placeholder="Longitude (e.g. 53.541)"
            className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 text-xs font-mono"
          />
        </div>
        <input
          type="text"
          value={locLabel}
          onChange={(e) => setLocLabel(e.target.value)}
          placeholder={tr('عنوان مکان (اختیاری، مثلاً: منزل پدری)', 'اسم المكان (اختياري)', 'Place label (optional)')}
          className="w-full px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 text-xs"
        />
        {err && <div className="text-[11px] font-bold text-rose-600 dark:text-rose-300">{err}</div>}
        <div className="flex items-center justify-end gap-2">
          <button type="button" onClick={onClose} className="px-3 py-1.5 rounded-xl text-xs font-bold bg-stone-200 dark:bg-slate-700 cursor-pointer">
            {tr('انصراف', 'إلغاء', 'Cancel')}
          </button>
          <button
            type="submit"
            disabled={busy}
            className="px-3.5 py-1.5 rounded-xl text-xs font-black bg-[#1B4332] text-white flex items-center gap-1 cursor-pointer disabled:opacity-60"
          >
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            <span>{tr('ارسال موقعیت', 'إرسال الموقع', 'Send')}</span>
          </button>
        </div>
      </form>
    );
  }

  if (mode === 'contact') {
    return (
      <form
        onSubmit={submitContact}
        className="mb-2 p-3 rounded-2xl bg-stone-50 dark:bg-slate-800 border border-stone-200 dark:border-slate-700 space-y-2.5"
      >
        <div className="flex items-center justify-between">
          <div className="text-xs font-black text-stone-900 dark:text-white flex items-center gap-1.5">
            <UserPlus className="w-4 h-4 text-sky-600" />
            <span>{tr('ارسال شماره تلفن / مخاطب', 'إرسال رقم هاتف / جهة اتصال', 'Share Contact')}</span>
          </div>
          <button type="button" onClick={() => setMode('menu')} className="text-xs text-stone-500 hover:text-stone-900 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        {Object.values(members || {}).some((m) => m && !isMemberLocked(m) && (m.phone || '').trim()) && (
          <div className="space-y-1.5">
            <input
              type="text"
              value={memberSearch}
              onChange={(e) => setMemberSearch(e.target.value)}
              placeholder={tr('جستجو از اعضای دارای شماره در شجره‌نامه...', 'بحث بين الأعضاء...', 'Search tree members with phone...')}
              className="w-full px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 text-xs"
            />
            {contactCandidates.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {contactCandidates.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setContactName(`${m.firstName || ''} ${m.lastName || ''}`.trim());
                      setContactPhone(String(m.phone || '').trim());
                    }}
                    className="px-2 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/50 text-sky-800 dark:text-sky-200 text-[10px] font-bold cursor-pointer"
                  >
                    {m.firstName} {m.lastName}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <input
            type="text"
            value={contactName}
            onChange={(e) => setContactName(e.target.value)}
            placeholder={tr('نام مخاطب', 'اسم جهة الاتصال', 'Contact name')}
            className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 text-xs"
          />
          <input
            type="tel"
            dir="ltr"
            value={contactPhone}
            onChange={(e) => setContactPhone(e.target.value)}
            placeholder={tr('شماره تلفن (مثلاً 0917...)', 'رقم الهاتف', 'Phone number')}
            className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 text-xs font-mono"
          />
        </div>
        <input
          type="text"
          value={contactNote}
          onChange={(e) => setContactNote(e.target.value)}
          placeholder={tr('توضیح کوتاه (اختیاری)', 'ملاحظة (اختياري)', 'Note (optional)')}
          className="w-full px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-700 text-xs"
        />
        {err && <div className="text-[11px] font-bold text-rose-600 dark:text-rose-300">{err}</div>}
        <div className="flex items-center justify-end gap-2">
          <button type="button" onClick={onClose} className="px-3 py-1.5 rounded-xl text-xs font-bold bg-stone-200 dark:bg-slate-700 cursor-pointer">
            {tr('انصراف', 'إلغاء', 'Cancel')}
          </button>
          <button
            type="submit"
            disabled={busy}
            className="px-3.5 py-1.5 rounded-xl text-xs font-black bg-[#1B4332] text-white flex items-center gap-1 cursor-pointer disabled:opacity-60"
          >
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            <span>{tr('ارسال شماره', 'إرسال الرقم', 'Send')}</span>
          </button>
        </div>
      </form>
    );
  }

  const items = [
    { id: 'image', label: tr('عکس / گالری', 'صورة', 'Photo'), icon: ImageIcon, color: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300', onClick: () => onPickFile('image') },
    { id: 'camera', label: tr('دوربین', 'كاميرا', 'Camera'), icon: Camera, color: 'bg-teal-100 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300', onClick: () => onPickFile('camera') },
    { id: 'video', label: tr('فیلم / ویدیو', 'فيديو', 'Video'), icon: Film, color: 'bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300', onClick: () => onPickFile('video') },
    { id: 'audio', label: tr('فایل صوتی', 'صوت', 'Audio'), icon: Mic, color: 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300', onClick: () => onPickFile('audio') },
    { id: 'file', label: tr('فایل / سند', 'ملف', 'Document'), icon: FileText, color: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300', onClick: () => onPickFile('file') },
    { id: 'location', label: tr('موقعیت مکانی', 'الموقع', 'Location'), icon: MapPin, color: 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300', onClick: () => setMode('location') },
    { id: 'contact', label: tr('شماره / مخاطب', 'رقم هاتف', 'Contact'), icon: Phone, color: 'bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300', onClick: () => setMode('contact') },
  ];

  return (
    <div className="mb-2 p-2.5 rounded-2xl bg-stone-50 dark:bg-slate-800 border border-stone-200 dark:border-slate-700">
      <div className="flex items-center justify-between mb-2 px-1">
        <span className="text-[11px] font-black text-stone-700 dark:text-slate-200">
          {tr('ارسال پیوست', 'إرسال مرفق', 'Send attachment')}
        </span>
        <button type="button" onClick={onClose} className="text-stone-400 hover:text-stone-700 cursor-pointer">
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
      <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              className="flex flex-col items-center gap-1 p-2 rounded-xl hover:bg-white dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              <span className={`w-10 h-10 rounded-2xl flex items-center justify-center ${item.color}`}>
                <Icon className="w-4 h-4" />
              </span>
              <span className="text-[10px] font-bold text-stone-700 dark:text-slate-200 whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
