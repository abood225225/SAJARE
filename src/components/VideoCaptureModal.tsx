/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Film,
  Link2,
  Upload,
  Video,
  Square,
  Check,
  Calendar,
  FileText,
  AlertCircle,
  Info,
  RotateCcw,
} from 'lucide-react';
import { VideoMemory } from '../types';
import { useLanguage } from '../utils/i18n';
import { formatLocalizedDigits, getLocalizedText } from '../utils/nameTransliteration';
import { convertDateToAllCalendars, getCalendarFormattedDate } from '../utils/dateHelper';
import {
  extractVideoMetadataAndPoster,
  inferVideoExtensionAndMime,
  parseVideoSource,
  uploadVideoToHost,
} from '../utils/videoMediaStorage';

interface VideoCaptureModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (video: VideoMemory) => void;
  memberName?: string;
}

const OFFLINE_INLINE_FALLBACK_LIMIT_BYTES = 380 * 1024;
const MAX_HOST_VIDEO_BYTES = 130 * 1024 * 1024; // 130 MB host storage limit per video

function formatBytesReadable(bytes: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function VideoCaptureModal({
  isOpen,
  onClose,
  onSave,
  memberName,
}: VideoCaptureModalProps) {
  const { language, dir, isRtl, tr } = useLanguage();
  const fmt = (v: string | number) => formatLocalizedDigits(String(v), language);
  const localizedMemberName = memberName ? getLocalizedText(memberName, language) : '';

  const [activeTab, setActiveTab] = useState<'url' | 'upload' | 'record'>('url');
  const [title, setTitle] = useState('');
  const [recordedDate, setRecordedDate] = useState('');
  const [description, setDescription] = useState('');
  const [externalUrl, setExternalUrl] = useState('');

  const [videoUrl, setVideoUrl] = useState('');
  const [mimeType, setMimeType] = useState('');
  const [formatLabel, setFormatLabel] = useState('');
  const [duration, setDuration] = useState(0);
  const [fileSize, setFileSize] = useState('');
  const [posterUrl, setPosterUrl] = useState<string | undefined>(undefined);
  const [pendingBlob, setPendingBlob] = useState<Blob | null>(null);
  const [pendingExt, setPendingExt] = useState<string>('mp4');
  const [uploadProgress, setUploadProgress] = useState<number>(0);

  const [errorMsg, setErrorMsg] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);

  // Camera recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const liveVideoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<any>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopCameraCleanup = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {}
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {}
      });
      streamRef.current = null;
    }
    if (liveVideoRef.current) {
      liveVideoRef.current.srcObject = null;
    }
    setIsRecording(false);
  };

  useEffect(() => {
    if (isOpen) {
      setTitle(
        localizedMemberName
          ? tr(`ویدیوی خاطره ${localizedMemberName}`, `فيديو ${localizedMemberName}`, `Video of ${localizedMemberName}`)
          : tr('ویدیوی خاطره خانوادگی', 'فيديو عائلي', 'Family Video Memory')
      );
      const nowIso = new Date().toISOString().split('T')[0];
      const targetCal = language === 'fa' ? 'shamsi' : language === 'ar' ? 'qamari' : 'gregorian';
      const conv = convertDateToAllCalendars('gregorian', nowIso);
      const formattedNow =
        getCalendarFormattedDate(
          targetCal,
          conv[targetCal],
          conv.shamsi,
          conv.qamari,
          conv.gregorian,
          language
        ).formatted ||
        new Date().toLocaleDateString(language === 'en' ? 'en-US' : language === 'ar' ? 'ar-SA' : 'fa-IR');
      setRecordedDate(formattedNow);
      setErrorMsg('');
    } else {
      stopCameraCleanup();
      if (videoUrl && videoUrl.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(videoUrl);
        } catch {}
      }
      setVideoUrl('');
      setExternalUrl('');
      setMimeType('');
      setFormatLabel('');
      setDuration(0);
      setFileSize('');
      setPosterUrl(undefined);
      setPendingBlob(null);
      setUploadProgress(0);
      setDescription('');
      setRecordingSeconds(0);
    }
  }, [isOpen, localizedMemberName, language]);

  const handleExternalUrlChange = (val: string) => {
    setExternalUrl(val);
    setPendingBlob(null);
    setUploadProgress(0);
    setErrorMsg('');
    const trimmed = val.trim();
    if (!trimmed) {
      setVideoUrl('');
      setFormatLabel('');
      setMimeType('');
      return;
    }
    const parsed = parseVideoSource(trimmed);
    setVideoUrl(trimmed);
    setFormatLabel(parsed.formatLabel);
    setMimeType(parsed.mimeCandidates[0] || '');
  };

  const handleSelectVideoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_HOST_VIDEO_BYTES) {
      setErrorMsg(
        tr(
          'حجم فایل ویدیو نباید بیشتر از ۱۳۰ مگابایت باشد.',
          'يجب ألا يتجاوز حجم ملف الفيديو ١٣٠ ميجابايت.',
          'Video file size must not exceed 130 MB.'
        )
      );
      return;
    }
    setErrorMsg('');
    setUploadProgress(0);
    setIsProcessing(true);

    try {
      const { ext, formatLabel: detectedFmt, mimeCandidates } = inferVideoExtensionAndMime(file.name, file.type);
      const chosenMime = file.type || mimeCandidates[0] || 'video/mp4';
      const meta = await extractVideoMetadataAndPoster(file);

      setDuration(meta.duration || 0);
      setPosterUrl(meta.posterUrl);
      setFileSize(formatBytesReadable(file.size));
      setFormatLabel(detectedFmt);
      setMimeType(chosenMime);
      setPendingExt(ext || 'mp4');

      if (videoUrl.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(videoUrl);
        } catch {}
      }
      const previewBlobUrl = URL.createObjectURL(file);
      setVideoUrl(previewBlobUrl);
      setPendingBlob(file);
    } catch {
      setErrorMsg(
        tr(
          'خطا در خواندن فایل ویدیو. لطفاً فایل دیگری امتحان کنید.',
          'خطأ في قراءة ملف الفيديو. يرجى تجربة ملف آخر.',
          'Failed to read video file. Please try another file.'
        )
      );
    } finally {
      e.target.value = '';
      setIsProcessing(false);
    }
  };

  const startCameraRecording = async () => {
    setErrorMsg('');
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error(
          tr(
            'مرورگر شما از ضبط ویدیو پشتیبانی نمی‌کند یا دسترسی دوربین مسدود است.',
            'متصفحك لا يدعم تسجيل الفيديو أو تم حظر الكاميرا.',
            'Camera video recording is unsupported or blocked.'
          )
        );
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 360 } },
        audio: true,
      });
      streamRef.current = stream;
      if (liveVideoRef.current) {
        liveVideoRef.current.srcObject = stream;
        liveVideoRef.current.play().catch(() => {});
      }

      const preferredTypes = [
        'video/mp4;codecs=avc1,mp4a.40.2',
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm',
        'video/mp4',
      ];
      const chosenType = preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) || '';
      const recorder = chosenType ? new MediaRecorder(stream, { mimeType: chosenType, videoBitsPerSecond: 380000 }) : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      chunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        const finalMime = recorder.mimeType || chosenType || 'video/webm';
        const blob = new Blob(chunksRef.current, { type: finalMime });
        const { ext, formatLabel: detectedFmt } = inferVideoExtensionAndMime('', finalMime);
        setIsProcessing(true);
        try {
          const meta = await extractVideoMetadataAndPoster(blob);
          setDuration(meta.duration || recordingSeconds);
          setPosterUrl(meta.posterUrl);
          setFileSize(formatBytesReadable(blob.size));
          setFormatLabel(detectedFmt === 'VIDEO' ? 'WEBM' : detectedFmt);
          setMimeType(finalMime);
          setPendingExt(ext || 'webm');
          setUploadProgress(0);

          if (videoUrl.startsWith('blob:')) {
            try {
              URL.revokeObjectURL(videoUrl);
            } catch {}
          }
          const objUrl = URL.createObjectURL(blob);
          setVideoUrl(objUrl);
          setPendingBlob(blob);
        } finally {
          setIsProcessing(false);
          if (streamRef.current) {
            streamRef.current.getTracks().forEach((t) => t.stop());
            streamRef.current = null;
          }
        }
      };

      recorder.start(300);
      setIsRecording(true);
      setRecordingSeconds(0);
      timerRef.current = setInterval(() => {
        setRecordingSeconds((s) => s + 1);
      }, 1000);
    } catch (err: any) {
      setErrorMsg(err?.message || tr('خطا در دسترسی به دوربین', 'تعذر الوصول إلى الكاميرا', 'Camera access error'));
    }
  };

  const stopCameraRecording = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  };

  const handleSave = async () => {
    setErrorMsg('');
    const finalTitle = title.trim() || tr('ویدیوی خاطره', 'فيديو', 'Video Memory');
    const sourceToCheck = activeTab === 'url' ? externalUrl.trim() : videoUrl.trim();
    if (!sourceToCheck) {
      setErrorMsg(
        tr(
          'لطفاً ابتدا لینک ویدیو را وارد کنید یا یک فایل ویدیویی انتخاب / ضبط نمایید.',
          'يرجى إدخال رابط الفيديو أو رفع/تسجيل مقطع فيديو أولاً.',
          'Please enter a video URL or select/record a video first.'
        )
      );
      return;
    }

    setIsProcessing(true);
    setUploadProgress(pendingBlob ? 1 : 0);
    try {
      const videoId = `vid_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      let finalStoredUrl = sourceToCheck;
      let resolvedMime = mimeType;
      let parsed = parseVideoSource(sourceToCheck, mimeType);

      if (pendingBlob) {
        try {
          const uploaded = await uploadVideoToHost(
            pendingBlob,
            videoId,
            pendingExt,
            mimeType,
            (pct) => setUploadProgress(pct)
          );
          finalStoredUrl = uploaded.url;
          resolvedMime = uploaded.mimeType || mimeType;
          parsed = parseVideoSource(finalStoredUrl, resolvedMime);
        } catch (uploadErr) {
          if (pendingBlob.size <= OFFLINE_INLINE_FALLBACK_LIMIT_BYTES) {
            finalStoredUrl = await new Promise<string>((resolve, reject) => {
              const r = new FileReader();
              r.onload = () => resolve(String(r.result || ''));
              r.onerror = () => reject(uploadErr);
              r.readAsDataURL(pendingBlob);
            });
            parsed = parseVideoSource(finalStoredUrl, mimeType);
          } else {
            throw uploadErr;
          }
        }
      }

      const newVideo: VideoMemory = {
        id: videoId,
        title: finalTitle,
        url: finalStoredUrl,
        mimeType: resolvedMime || parsed.mimeCandidates[0] || undefined,
        format: formatLabel || parsed.formatLabel,
        sourceType:
          activeTab === 'url'
            ? parsed.kind === 'iframe'
              ? 'embed'
              : 'url'
            : activeTab === 'record'
            ? 'record'
            : 'upload',
        duration: duration > 0 ? duration : undefined,
        recordedDate: recordedDate.trim() || undefined,
        description: description.trim() || undefined,
        fileSize: fileSize || undefined,
        posterUrl,
      };

      onSave(newVideo);
      onClose();
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          tr(
            'خطا در بارگذاری ویدیو روی هاست سرور. لطفاً اتصال اینترنت را بررسی کرده و مجدداً تلاش کنید.',
            'خطأ في رفع الفيديو إلى الخادم. يرجى التحقق من الإنترنت والمحاولة مجدداً.',
            'Failed to upload video to host server. Please check your connection and try again.'
          )
      );
    } finally {
      setIsProcessing(false);
    }
  };

  if (!isOpen) return null;

  const previewParsed = videoUrl ? parseVideoSource(videoUrl, mimeType) : null;

  return (
    <div
      dir={dir}
      className="fixed inset-0 z-[110] bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white border border-natural-border rounded-3xl shadow-2xl w-full max-w-xl max-h-[92vh] overflow-y-auto flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-natural-border bg-natural-bg/60 sticky top-0 z-10 backdrop-blur-md">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-primary/10 text-primary border border-primary/20 flex items-center justify-center">
              <Film className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-black text-natural-dark">
                {tr('افزودن ویدیو و فیلم خاطره', 'إضافة فيديو وذكرى مرئية', 'Add Video Memory')}
              </h3>
              <p className="text-[11px] text-natural-sub">
                {tr(
                  'پشتیبانی از MP4، WebM، MOV، MKV، OGV، 3GP و لینک آپارات / یوتیوب / گوگل‌درایو',
                  'يدعم MP4 وWebM وMOV وMKV وروابط يوتيوب وأبارات وجوجل درايف',
                  'Supports MP4, WebM, MOV, MKV, OGV, 3GP & Aparat / YouTube / Google Drive links'
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-natural-footer text-natural-sub hover:text-natural-dark transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {/* Source Mode Tabs */}
          <div className="grid grid-cols-3 gap-1.5 bg-natural-bg p-1 rounded-2xl border border-natural-border/70">
            <button
              type="button"
              onClick={() => {
                stopCameraCleanup();
                setActiveTab('url');
                setErrorMsg('');
              }}
              className={`py-2 px-2 rounded-xl text-[11px] font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'url'
                  ? 'bg-primary text-white shadow-sm'
                  : 'text-natural-sub hover:text-natural-dark'
              }`}
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>{tr('لینک ویدیو / آپارات', 'رابط فيديو', 'Video URL / Embed')}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                stopCameraCleanup();
                setActiveTab('upload');
                setErrorMsg('');
              }}
              className={`py-2 px-2 rounded-xl text-[11px] font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'upload'
                  ? 'bg-primary text-white shadow-sm'
                  : 'text-natural-sub hover:text-natural-dark'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{tr('انتخاب فایل ویدیو', 'رفع ملف فيديو', 'Upload File')}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('record');
                setErrorMsg('');
              }}
              className={`py-2 px-2 rounded-xl text-[11px] font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'record'
                  ? 'bg-primary text-white shadow-sm'
                  : 'text-natural-sub hover:text-natural-dark'
              }`}
            >
              <Video className="w-3.5 h-3.5" />
              <span>{tr('ضبط با دوربین', 'تسجيل بالكاميرا', 'Record Video')}</span>
            </button>
          </div>

          {/* Tab 1: URL / Embed */}
          {activeTab === 'url' && (
            <div className="space-y-2.5">
              <label className="block text-xs font-bold text-natural-dark">
                {tr(
                  'لینک مستقیم فایل ویدیو یا لینک آپارات / یوتیوب / گوگل‌درایو:',
                  'رابط ملف الفيديو المباشر أو رابط يوتيوب / أبارات / جوجل درايف:',
                  'Direct Video URL or Aparat / YouTube / Google Drive Link:'
                )}
              </label>
              <input
                type="url"
                dir="ltr"
                value={externalUrl}
                onChange={(e) => handleExternalUrlChange(e.target.value)}
                placeholder="https://example.com/memory.mp4  |  https://www.aparat.com/v/..."
                className="w-full px-3.5 py-2.5 border border-natural-border rounded-xl text-xs bg-white focus:outline-none focus:ring-2 focus:ring-primary text-left"
              />
              <div className="p-2.5 bg-sky-50 border border-sky-200 rounded-xl text-[11px] text-sky-900 flex items-start gap-2">
                <Info className="w-4 h-4 text-sky-700 shrink-0 mt-0.5" />
                <span>
                  {tr(
                    'استفاده از لینک مستقیم (MP4/WebM/MOV/MKV/M3U8) یا لینک آپارات و گوگل‌درایو، هیچ حجمی از دیتابیس ابری اشغال نمی‌کند و برای همه اقوام با بالاترین کیفیت قابل پخش است.',
                    'استخدام الروابط المباشرة أو يوتيوب/أبارات/جوجل درايف لا يستهلك مساحة قاعدة البيانات ويعمل للجميع بأعلى جودة.',
                    'Direct URLs or Aparat/YouTube/Drive links consume zero cloud database quota and stream smoothly for all relatives.'
                  )}
                </span>
              </div>
            </div>
          )}

          {/* Tab 2: Upload File */}
          {activeTab === 'upload' && (
            <div className="space-y-2.5">
              <input
                ref={fileInputRef}
                type="file"
                accept="video/*,.mp4,.webm,.mov,.mkv,.avi,.ogv,.ogg,.m4v,.3gp,.flv,.wmv,.ts"
                onChange={handleSelectVideoFile}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full py-6 px-4 border-2 border-dashed border-primary/40 hover:border-primary bg-primary/5 hover:bg-primary/10 rounded-2xl flex flex-col items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <Upload className="w-7 h-7 text-primary" />
                <span className="text-xs font-extrabold text-natural-dark">
                  {tr('برای انتخاب فایل ویدیو کلیک کنید', 'اضغط لاختيار ملف فيديو', 'Click to Select Video File')}
                </span>
                <span className="text-[10px] text-natural-sub">
                  MP4, WebM, MOV, MKV, OGV, M4V, 3GP, AVI
                </span>
              </button>

              {pendingBlob && (
                <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-[11px] text-emerald-900 flex items-start gap-2">
                  <Info className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                  <span>
                    {tr(
                      `فایل ویدیو (${fmt(fileSize)}) آماده ذخیره مستقیم روی هاست سرور است تا تمام اعضای خانواده در همه دستگاه‌ها بتوانند آن را مشاهده و پخش کنند.`,
                      `ملف الفيديو (${fmt(fileSize)}) جاهز للحفظ مباشرة على الخادم ليتمكن جميع أفراد العائلة من مشاهدته على كافة الأجهزة.`,
                      `Video file (${fmt(fileSize)}) will be uploaded directly to the host server so all relatives can stream it on any device.`
                    )}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Tab 3: Record Camera */}
          {activeTab === 'record' && (
            <div className="space-y-2.5">
              <div className="relative w-full aspect-video bg-slate-950 rounded-2xl overflow-hidden border border-natural-border">
                <video
                  ref={liveVideoRef}
                  muted
                  playsInline
                  className="w-full h-full object-cover"
                />
                {isRecording && (
                  <div className="absolute top-3 right-3 px-2.5 py-1 bg-rose-600 text-white rounded-full text-[11px] font-black flex items-center gap-1.5 shadow-md animate-pulse">
                    <span className="w-2 h-2 rounded-full bg-white" />
                    <span>{fmt(`${Math.floor(recordingSeconds / 60)}:${String(recordingSeconds % 60).padStart(2, '0')}`)}</span>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-center gap-2">
                {!isRecording ? (
                  <button
                    type="button"
                    onClick={startCameraRecording}
                    className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-sm"
                  >
                    <Video className="w-4 h-4" />
                    <span>{tr('شروع ضبط ویدیو', 'بدء تسجيل الفيديو', 'Start Recording')}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopCameraRecording}
                    className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shadow-sm"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    <span>{tr('توقف و پیش‌نمایش', 'إيقاف ومعاينة', 'Stop & Preview')}</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Live Video Preview */}
          {videoUrl && previewParsed && !isRecording && (
            <div className="space-y-1.5 bg-natural-bg/60 border border-natural-border rounded-2xl p-2.5">
              <div className="flex items-center justify-between text-[11px] font-bold text-natural-sub">
                <span>
                  {tr('پیش‌نمایش ویدیو', 'معاينة الفيديو', 'Video Preview')} •{' '}
                  <span className="text-primary font-black">{formatLabel || previewParsed.formatLabel}</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setVideoUrl('');
                    setExternalUrl('');
                    setPendingBlob(null);
                    setUploadProgress(0);
                  }}
                  className="text-rose-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>{tr('پاک کردن', 'مسح', 'Clear')}</span>
                </button>
              </div>
              <div className="w-full aspect-video rounded-xl overflow-hidden bg-black">
                {previewParsed.kind === 'iframe' ? (
                  <iframe
                    src={previewParsed.playUrl}
                    title="video-preview"
                    className="w-full h-full border-0"
                    allowFullScreen
                  />
                ) : (
                  <video controls playsInline className="w-full h-full object-contain">
                    {previewParsed.mimeCandidates.map((m) => (
                      <source key={m} src={videoUrl} type={m} />
                    ))}
                    <source src={videoUrl} />
                  </video>
                )}
              </div>
            </div>
          )}

          {/* Metadata Form */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-natural-dark flex items-center gap-1">
                <Film className="w-3.5 h-3.5 text-primary" />
                <span>{tr('عنوان ویدیو', 'عنوان الفيديو', 'Video Title')}</span>
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className={`w-full px-3 py-2 border border-natural-border rounded-xl text-xs bg-white focus:outline-none focus:ring-2 focus:ring-primary ${
                  isRtl ? 'text-right' : 'text-left'
                }`}
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-natural-dark flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-primary" />
                <span>{tr('تاریخ ضبط / رویداد', 'تاريخ التسجيل / الحدث', 'Recorded Date')}</span>
              </label>
              <input
                type="text"
                value={recordedDate}
                onChange={(e) => setRecordedDate(e.target.value)}
                className={`w-full px-3 py-2 border border-natural-border rounded-xl text-xs bg-white focus:outline-none focus:ring-2 focus:ring-primary ${
                  isRtl ? 'text-right' : 'text-left'
                }`}
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-bold text-natural-dark flex items-center gap-1">
              <FileText className="w-3.5 h-3.5 text-primary" />
              <span>{tr('توضیحات (اختیاری)', 'وصف مختصر (اختياري)', 'Description (Optional)')}</span>
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={tr('مثلاً: سخنرانی در گردهمایی خانوادگی کاریان...', 'مثال: كلمة في الاجتماع العائلي...', 'e.g., Family gathering speech...')}
              className={`w-full px-3 py-2 border border-natural-border rounded-xl text-xs bg-white focus:outline-none focus:ring-2 focus:ring-primary ${
                isRtl ? 'text-right' : 'text-left'
              }`}
            />
          </div>

          {isProcessing && uploadProgress > 0 && (
            <div className="p-3 bg-primary/5 border border-primary/25 rounded-2xl space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-black text-primary">
                <span>{tr('در حال بارگذاری ویدیو روی هاست سرور...', 'جاري رفع الفيديو إلى الخادم...', 'Uploading video to host server...')}</span>
                <span>{fmt(uploadProgress)}%</span>
              </div>
              <div className="w-full h-2 bg-primary/15 rounded-full overflow-hidden">
                <div
                  className="h-full bg-primary transition-all duration-200 rounded-full"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl text-xs font-bold text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-natural-border bg-natural-bg/40 flex items-center justify-end gap-2 sticky bottom-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-natural-border text-xs font-bold text-natural-sub hover:bg-natural-footer cursor-pointer"
          >
            {tr('انصراف', 'إلغاء', 'Cancel')}
          </button>
          <button
            type="button"
            disabled={isProcessing || isRecording}
            onClick={handleSave}
            className="px-5 py-2 rounded-xl bg-primary hover:bg-primary-hover disabled:opacity-50 text-white text-xs font-black flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>
              {isProcessing
                ? uploadProgress > 0
                  ? tr(`در حال آپلود (${fmt(uploadProgress)}٪)...`, `جاري الرفع (${fmt(uploadProgress)}٪)...`, `Uploading (${uploadProgress}%)...`)
                  : tr('در حال آماده‌سازی...', 'جاري التحضير...', 'Processing...')
                : tr('ذخیره و انتشار روی هاست', 'حفظ ونشر على الخادم', 'Save & Publish Video')}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
