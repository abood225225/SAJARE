/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  Download,
  Calendar,
  Film,
  ExternalLink,
  AlertTriangle,
  PictureInPicture2,
  X,
  Gauge,
} from 'lucide-react';
import { VideoMemory } from '../types';
import { useLanguage } from '../utils/i18n';
import { formatLocalizedDigits } from '../utils/nameTransliteration';
import { getLocalVideoObjectUrl, parseVideoSource } from '../utils/videoMediaStorage';

interface VideoPlayerWidgetProps {
  key?: React.Key;
  video: VideoMemory;
  variant?: 'compact' | 'card';
  onDelete?: (videoId: string) => void;
}

function formatDuration(sec?: number): string {
  if (!sec || !Number.isFinite(sec) || sec <= 0) return '00:00';
  const total = Math.floor(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export default function VideoPlayerWidget({
  video,
  variant = 'card',
}: VideoPlayerWidgetProps) {
  const { language, dir, isRtl, tr } = useLanguage();
  const fmt = (v: string | number) => formatLocalizedDigits(String(v), language);

  const parsed = useMemo(
    () => parseVideoSource(video.url, video.mimeType),
    [video.url, video.mimeType]
  );

  const [resolvedUrl, setResolvedUrl] = useState<string>(() =>
    parsed.kind === 'local' ? '' : parsed.playUrl
  );
  const [isLoadingLocal, setIsLoadingLocal] = useState<boolean>(parsed.kind === 'local');
  const [localMissing, setLocalMissing] = useState<boolean>(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const modalVideoRef = useRef<HTMLVideoElement | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(video.duration || 0);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [playbackError, setPlaybackError] = useState(false);
  const [isTheaterOpen, setIsTheaterOpen] = useState(false);

  useEffect(() => {
    let active = true;
    setPlaybackError(false);
    setLocalMissing(false);

    if (parsed.kind === 'local') {
      setIsLoadingLocal(true);
      getLocalVideoObjectUrl(parsed.playUrl)
        .then((objUrl) => {
          if (!active) return;
          if (objUrl) {
            setResolvedUrl(objUrl);
          } else {
            setLocalMissing(true);
          }
        })
        .catch(() => {
          if (active) setLocalMissing(true);
        })
        .finally(() => {
          if (active) setIsLoadingLocal(false);
        });
    } else {
      setResolvedUrl(parsed.playUrl);
      setIsLoadingLocal(false);
    }

    return () => {
      active = false;
    };
  }, [parsed.kind, parsed.playUrl]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    const onTime = () => setCurrentTime(el.currentTime || 0);
    const onMeta = () => {
      if (Number.isFinite(el.duration) && el.duration > 0) {
        setDuration(el.duration);
      }
      setPlaybackError(false);
    };
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    const onEnded = () => {
      setIsPlaying(false);
      setCurrentTime(0);
    };
    const onErr = () => setPlaybackError(true);

    el.addEventListener('timeupdate', onTime);
    el.addEventListener('loadedmetadata', onMeta);
    el.addEventListener('play', onPlay);
    el.addEventListener('pause', onPause);
    el.addEventListener('ended', onEnded);
    el.addEventListener('error', onErr);

    return () => {
      el.removeEventListener('timeupdate', onTime);
      el.removeEventListener('loadedmetadata', onMeta);
      el.removeEventListener('play', onPlay);
      el.removeEventListener('pause', onPause);
      el.removeEventListener('ended', onEnded);
      el.removeEventListener('error', onErr);
    };
  }, [resolvedUrl, parsed.kind]);

  const togglePlay = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      el.play().catch(() => setPlaybackError(true));
    } else {
      el.pause();
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextTime = parseFloat(e.target.value);
    setCurrentTime(nextTime);
    if (videoRef.current) {
      videoRef.current.currentTime = nextTime;
    }
  };

  const toggleMute = () => {
    const el = videoRef.current;
    if (!el) return;
    el.muted = !el.muted;
    setIsMuted(el.muted);
  };

  const cycleRate = () => {
    const rates = [0.75, 1, 1.25, 1.5, 2];
    const next = rates[(rates.indexOf(playbackRate) + 1) % rates.length];
    setPlaybackRate(next);
    if (videoRef.current) {
      videoRef.current.playbackRate = next;
    }
  };

  const handlePiP = async () => {
    const el = videoRef.current as any;
    if (!el || typeof el.requestPictureInPicture !== 'function') return;
    try {
      await el.requestPictureInPicture();
    } catch {}
  };

  const handleFullscreen = () => {
    const el = videoRef.current as any;
    if (!el) {
      setIsTheaterOpen(true);
      return;
    }
    if (el.requestFullscreen) {
      el.requestFullscreen().catch(() => setIsTheaterOpen(true));
    } else if (el.webkitEnterFullscreen) {
      el.webkitEnterFullscreen();
    } else {
      setIsTheaterOpen(true);
    }
  };

  const formatBadge = (video.format || parsed.formatLabel || 'VIDEO').toUpperCase();
  const safeDownloadHref =
    parsed.kind === 'local'
      ? resolvedUrl
      : parsed.downloadUrl || resolvedUrl;

  const renderDirectVideoTag = (
    refObj: React.RefObject<HTMLVideoElement | null>,
    className: string,
    useNativeControls: boolean
  ) => (
    <video
      ref={refObj}
      key={`${video.id}-${resolvedUrl}`}
      poster={video.posterUrl}
      controls={useNativeControls}
      playsInline
      preload="metadata"
      onClick={!useNativeControls ? togglePlay : undefined}
      onError={() => setPlaybackError(true)}
      className={className}
    >
      {parsed.mimeCandidates.map((mime) => (
        <source key={mime} src={resolvedUrl} type={mime} />
      ))}
      <source src={resolvedUrl} />
    </video>
  );

  return (
    <>
      <div
        dir={dir}
        className={`bg-white border border-natural-border rounded-2xl overflow-hidden shadow-2xs transition-all ${
          variant === 'compact' ? 'p-2.5 space-y-2' : 'p-3.5 space-y-2.5'
        }`}
      >
        {/* Header Row */}
        <div className="flex items-start justify-between gap-2">
          <div className={`flex items-center gap-2 min-w-0 ${isRtl ? 'text-right' : 'text-left'}`}>
            <div className="w-8 h-8 rounded-xl bg-primary/10 text-primary border border-primary/20 flex items-center justify-center shrink-0">
              <Film className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h4 className="text-xs font-extrabold text-natural-dark truncate" title={video.title}>
                {video.title}
              </h4>
              <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[10px] text-natural-sub">
                <span className="px-1.5 py-0.5 rounded bg-primary/10 text-primary font-black tracking-wide">
                  {formatBadge}
                </span>
                {video.recordedDate && (
                  <span className="inline-flex items-center gap-0.5">
                    <Calendar className="w-2.5 h-2.5" />
                    {fmt(video.recordedDate)}
                  </span>
                )}
                {video.fileSize && <span>• {fmt(video.fileSize)}</span>}
                {duration > 0 && <span>• {fmt(formatDuration(duration))}</span>}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (videoRef.current && !videoRef.current.paused) {
                  videoRef.current.pause();
                }
                setIsTheaterOpen(true);
              }}
              className="p-1.5 rounded-lg text-natural-sub hover:text-primary hover:bg-primary/10 transition-colors cursor-pointer"
              title={tr('نمایش در پنجره بزرگ', 'عرض بحجم كبير', 'Cinema Theater View')}
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
            {safeDownloadHref && parsed.kind !== 'iframe' && (
              <a
                href={safeDownloadHref}
                download={`${video.title || 'video'}.${parsed.ext || 'mp4'}`}
                className="p-1.5 rounded-lg text-natural-sub hover:text-primary hover:bg-primary/10 transition-colors"
                title={tr('دانلود فایل ویدیو', 'تنزيل الفيديو', 'Download Video')}
              >
                <Download className="w-3.5 h-3.5" />
              </a>
            )}
            {parsed.kind === 'iframe' && parsed.downloadUrl && (
              <a
                href={parsed.downloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="p-1.5 rounded-lg text-natural-sub hover:text-primary hover:bg-primary/10 transition-colors"
                title={tr('باز کردن لینک اصلی', 'فتح الرابط الأصلي', 'Open Original Link')}
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        </div>

        {/* Media Viewport */}
        {parsed.kind === 'iframe' ? (
          <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-slate-950 border border-natural-border/60">
            <iframe
              src={resolvedUrl}
              title={video.title}
              className="w-full h-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
              allowFullScreen
            />
          </div>
        ) : isLoadingLocal ? (
          <div className="w-full aspect-video rounded-xl bg-slate-900/90 text-white/80 flex items-center justify-center text-xs font-bold">
            {tr('در حال بارگذاری ویدیو...', 'جاري تحميل الفيديو...', 'Loading video...')}
          </div>
        ) : localMissing ? (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-1 text-center">
            <AlertTriangle className="w-4 h-4 mx-auto text-amber-700" />
            <p className="font-bold">
              {tr(
                'این ویدیو به‌صورت فایل حجیم فقط در حافظه دستگاه ثبت‌کننده ذخیره شده است و در این مرورگر موجود نیست.',
                'تم حفظ هذا الفيديو كملف كبير على جهاز المرسل فقط ولا يتوفر في هذا المتصفح.',
                'This large local video is stored on the original contributor device only.'
              )}
            </p>
          </div>
        ) : playbackError ? (
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-xs space-y-2 text-center">
            <AlertTriangle className="w-5 h-5 mx-auto text-amber-700" />
            <p className="font-bold leading-relaxed">
              {tr(
                `مرورگر فعلی از کدک داخلی این فایل (${formatBadge}) پشتیبانی مستقیم ندارد. می‌توانید فایل را دانلود و با پخش‌کننده گوشی/رایانه اجرا کنید یا از فرمت MP4/WebM استفاده نمایید.`,
                `المتصفح الحالي لا يدعم ترميز هذا الملف (${formatBadge}) مباشرة. يمكنك تنزيله وتشغيله بمشغل الجهاز.`,
                `This browser cannot natively decode the ${formatBadge} container/codec. Download it to play locally or convert to MP4/WebM.`
              )}
            </p>
            {safeDownloadHref && (
              <a
                href={safeDownloadHref}
                download={`${video.title || 'video'}.${parsed.ext || 'mp4'}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-700 hover:bg-amber-800 text-white rounded-xl font-bold text-[11px] transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{tr('دانلود / باز کردن فایل ویدیو', 'تنزيل / فتح الفيديو', 'Download / Open Video')}</span>
              </a>
            )}
          </div>
        ) : (
          <div className="space-y-1.5">
            <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-slate-950 border border-natural-border/60 group">
              {renderDirectVideoTag(videoRef, 'w-full h-full object-contain cursor-pointer', false)}
              {!isPlaying && (
                <button
                  type="button"
                  onClick={togglePlay}
                  className="absolute inset-0 flex items-center justify-center bg-black/25 hover:bg-black/35 transition-colors cursor-pointer"
                  aria-label={tr('پخش ویدیو', 'تشغيل الفيديو', 'Play Video')}
                >
                  <span className="w-12 h-12 rounded-full bg-primary/95 text-white shadow-xl flex items-center justify-center transition-transform group-hover:scale-105">
                    <Play className="w-5 h-5 fill-current ms-0.5" />
                  </span>
                </button>
              )}
            </div>

            {/* Compact Multi-Control Bar */}
            <div className="flex items-center gap-2 bg-natural-bg/70 border border-natural-border/60 rounded-xl px-2.5 py-1.5">
              <button
                type="button"
                onClick={togglePlay}
                className="w-7 h-7 rounded-lg bg-primary text-white hover:bg-primary-hover flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                title={isPlaying ? tr('توقف', 'إيقاف مؤقت', 'Pause') : tr('پخش', 'تشغيل', 'Play')}
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-current" />}
              </button>

              <span className="text-[10px] font-mono text-natural-sub shrink-0 min-w-[34px] text-center">
                {fmt(formatDuration(currentTime))}
              </span>

              <input
                type="range"
                min={0}
                max={duration || 100}
                step={0.1}
                value={Math.min(currentTime, duration || 100)}
                onChange={handleSeek}
                className="flex-1 h-1.5 accent-primary cursor-pointer"
              />

              <span className="text-[10px] font-mono text-natural-sub shrink-0 min-w-[34px] text-center">
                {fmt(formatDuration(duration))}
              </span>

              <button
                type="button"
                onClick={cycleRate}
                className="px-1.5 py-0.5 rounded-md bg-white border border-natural-border text-[10px] font-bold text-natural-dark hover:border-primary cursor-pointer shrink-0 inline-flex items-center gap-0.5"
                title={tr('سرعت پخش', 'سرعة التشغيل', 'Playback Speed')}
              >
                <Gauge className="w-2.5 h-2.5 text-primary" />
                <span>{fmt(playbackRate)}x</span>
              </button>

              <button
                type="button"
                onClick={toggleMute}
                className="p-1 rounded-lg text-natural-sub hover:text-natural-dark cursor-pointer shrink-0"
                title={isMuted ? tr('وصل صدا', 'تشغيل الصوت', 'Unmute') : tr('بی‌صدا', 'كتم الصوت', 'Mute')}
              >
                {isMuted ? <VolumeX className="w-3.5 h-3.5 text-rose-600" /> : <Volume2 className="w-3.5 h-3.5" />}
              </button>

              <button
                type="button"
                onClick={handlePiP}
                className="hidden sm:inline-flex p-1 rounded-lg text-natural-sub hover:text-primary cursor-pointer shrink-0"
                title={tr('پخش تصویر در تصویر', 'صورة داخل صورة', 'Picture-in-Picture')}
              >
                <PictureInPicture2 className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={handleFullscreen}
                className="p-1 rounded-lg text-natural-sub hover:text-primary cursor-pointer shrink-0"
                title={tr('تمام‌صفحه', 'ملء الشاشة', 'Fullscreen')}
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {video.description && (
          <p className={`text-[11px] text-natural-sub leading-relaxed ${isRtl ? 'text-right' : 'text-left'}`}>
            {video.description}
          </p>
        )}
      </div>

      {/* Cinema Theater Lightbox Modal */}
      {isTheaterOpen && (
        <div
          dir={dir}
          onClick={() => setIsTheaterOpen(false)}
          className="fixed inset-0 z-[120] bg-black/90 backdrop-blur-md flex flex-col items-center justify-center p-4 space-y-3"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl flex items-center justify-between text-white"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Film className="w-5 h-5 text-primary shrink-0" />
              <h3 className="text-sm sm:text-base font-black truncate">{video.title}</h3>
              <span className="px-2 py-0.5 rounded-full bg-white/15 text-[10px] font-bold">
                {formatBadge}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setIsTheaterOpen(false)}
              className="p-2 rounded-xl bg-white/10 hover:bg-rose-600/80 text-white transition-colors cursor-pointer"
              title={tr('بستن', 'إغلاق', 'Close')}
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl aspect-video bg-black rounded-2xl overflow-hidden border border-white/15 shadow-2xl"
          >
            {parsed.kind === 'iframe' ? (
              <iframe
                src={resolvedUrl}
                title={video.title}
                className="w-full h-full border-0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                allowFullScreen
              />
            ) : (
              renderDirectVideoTag(modalVideoRef, 'w-full h-full object-contain', true)
            )}
          </div>

          {video.description && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl bg-white/10 border border-white/15 rounded-2xl px-4 py-2.5 text-white/90 text-xs text-center"
            >
              {video.description}
            </div>
          )}
        </div>
      )}
    </>
  );
}
