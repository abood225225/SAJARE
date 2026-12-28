/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from 'react';
import { IdentityDocument } from '../types';
import { Camera, Upload, X, Check, RefreshCw, FileText, AlertCircle } from 'lucide-react';
import { useLanguage } from '../utils/i18n';
import { getLocalizedText } from '../utils/nameTransliteration';
import { convertDateToAllCalendars, getCalendarFormattedDate } from '../utils/dateHelper';

interface DocumentCaptureModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaveDocument: (doc: IdentityDocument) => void;
  memberName?: string;
}

const PRESET_TITLES_BY_LANG = {
  fa: [
    'سند قدیمی و قباله تاریخی',
    'وقف‌نامه و وصیت‌نامه',
    'گواهی فوت / وفات',
    'گواهی تولد / ولادت',
    'صفحه اول شناسنامه',
    'صفحه دوم و توضیحات شناسنامه',
    'کارت ملی (روی کارت)',
    'سند ازدواج / عقدنامه',
    'دست‌نوشته و اسناد خانوادگی',
    'کارت پایان خدمت',
  ],
  ar: [
    'وثيقة قديمة وصك تاريخي',
    'وقفية ووصية',
    'شهادة وفاة',
    'شهادة ميلاد',
    'الصفحة الأولى من الهوية',
    'ملحق وملاحظات الهوية',
    'بطاقة الهوية الوطنية',
    'عقد زواج',
    'مخطوطات ووثائق عائلية',
    'شهادة إنهاء الخدمة',
  ],
  en: [
    'Historic Deed & Contract',
    'Endowment (Waqf) & Will',
    'Death Certificate',
    'Birth Certificate',
    'ID Booklet (Page 1)',
    'ID Booklet (Annotations)',
    'National ID Card',
    'Marriage Certificate',
    'Family Manuscripts & Records',
    'Military Service Card',
  ],
};

export default function DocumentCaptureModal({
  isOpen,
  onClose,
  onSaveDocument,
  memberName,
}: DocumentCaptureModalProps) {
  const { language, dir, isRtl, tr } = useLanguage();
  const presetTitles = PRESET_TITLES_BY_LANG[language] || PRESET_TITLES_BY_LANG.fa;
  const localizedMemberName = memberName ? getLocalizedText(memberName, language) : '';

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [stream, setStream] = useState<MediaStream | null>(null);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [docTitle, setDocTitle] = useState<string>(presetTitles[4]);
  const [docNotes, setDocNotes] = useState<string>('');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [, setIsStartingCamera] = useState<boolean>(false);
  const [cameraFacing, setCameraFacing] = useState<'environment' | 'user'>('environment');

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setCapturedImage(null);
      setCameraError(null);
      setFormError(null);
      setDocNotes('');
      return;
    } else {
      setDocTitle(presetTitles[4]);
      setFormError(null);
    }
  }, [isOpen, language]);

  const startCamera = async (facing: 'environment' | 'user' = cameraFacing) => {
    setIsStartingCamera(true);
    setCameraError(null);
    setFormError(null);
    stopCamera();

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError(
          tr(
            'مرورگر شما از دسترسی به دوربین پشتیبانی نمی‌کند یا در این پنجره مجاز نیست.',
            'متصفحك لا يدعم الوصول إلى الكاميرا أو غير مسموح به في هذه النافذة.',
            'Your browser does not support camera access or it is restricted in this frame.'
          )
        );
        setIsStartingCamera(false);
        return;
      }

      if (typeof navigator.permissions !== 'undefined' && navigator.permissions.query) {
        try {
          const status = await navigator.permissions.query({ name: 'camera' as PermissionName });
          if (status.state === 'denied') {
            setCameraError(
              tr(
                'دسترسی به دوربین توسط مرورگر مسدود شده است. لطفاً اجازه دسترسی را در تنظیمات مرورگر فعال کرده یا سند را بارگذاری کنید.',
                'تم حظر الوصول إلى الكاميرا من قبل المتصفح. يرجى تمكين الإذن في إعدادات المتصفح أو رفع ملف الوثيقة.',
                'Camera access is blocked by your browser. Please allow access in browser settings or upload a file.'
              )
            );
            setIsStartingCamera(false);
            return;
          }
        } catch {
          // Ignore permissions query errors on unsupported browsers
        }
      }

      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280 },
          height: { ideal: 960 },
          facingMode: facing,
        },
        audio: false,
      });

      setStream(mediaStream);
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
      }
    } catch (err: any) {
      console.warn('Camera access unavailable or declined:', err?.message || err);
      const isPermissionDenied =
        err?.name === 'NotAllowedError' ||
        err?.name === 'PermissionDeniedError' ||
        (typeof err?.message === 'string' &&
          (err.message.toLowerCase().includes('permission') ||
            err.message.toLowerCase().includes('denied')));

      if (!isPermissionDenied && facing === 'environment') {
        try {
          const fallbackStream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
          setStream(fallbackStream);
          if (videoRef.current) {
            videoRef.current.srcObject = fallbackStream;
          }
          return;
        } catch {
          // Fallback failed
        }
      }

      if (isPermissionDenied) {
        setCameraError(
          tr(
            'دسترسی به دوربین توسط کاربر یا مرورگر مسدود شده است. لطفاً اجازه دسترسی را در نوار آدرس مرورگر فعال کرده یا فایل سند را بارگذاری کنید.',
            'تم رفض أو حظر الوصول إلى الكاميرا. يرجى تفعيل الإذن من شريط العنوان أو رفع ملف الوثيقة.',
            'Camera permission was denied. Please enable it in your browser address bar or upload an image file.'
          )
        );
      } else if (err?.name === 'NotFoundError' || err?.name === 'DevicesNotFoundError') {
        setCameraError(
          tr(
            'هیچ دوربینی روی دستگاه شما یافت نشد.',
            'لم يتم العثور على كاميرا في جهازك.',
            'No camera was detected on your device.'
          )
        );
      } else {
        setCameraError(
          tr(
            'امکان فعال‌سازی مستقیم دوربین وجود ندارد. می‌توانید عکس سند را به‌صورت فایل بارگذاری کنید.',
            'يتعذر تشغيل الكاميرا مباشرة. يمكنك رفع صورة الوثيقة كملف.',
            'Unable to start the camera directly. You can upload the document image from your device.'
          )
        );
      }
    } finally {
      setIsStartingCamera(false);
    }
  };

  const stopCamera = () => {
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      setStream(null);
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  const toggleCameraFacing = () => {
    const nextFacing = cameraFacing === 'environment' ? 'user' : 'environment';
    setCameraFacing(nextFacing);
    startCamera(nextFacing);
  };

  const takeSnapshot = () => {
    if (!videoRef.current || !canvasRef.current) return;

    const video = videoRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = video.videoWidth || 1280;
    const height = video.videoHeight || 960;

    const maxDim = 1200;
    let targetW = width;
    let targetH = height;

    if (width > maxDim || height > maxDim) {
      if (width > height) {
        targetW = maxDim;
        targetH = Math.round((height * maxDim) / width);
      } else {
        targetH = maxDim;
        targetW = Math.round((width * maxDim) / height);
      }
    }

    canvas.width = targetW;
    canvas.height = targetH;

    if (cameraFacing === 'user') {
      ctx.translate(targetW, 0);
      ctx.scale(-1, 1);
    }

    ctx.drawImage(video, 0, 0, width, height, 0, 0, targetW, targetH);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    setCapturedImage(dataUrl);
    setFormError(null);
    stopCamera();
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const result = event.target?.result as string;
      if (!result) return;

      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxDim = 1200;
        let w = img.width;
        let h = img.height;

        if (w > maxDim || h > maxDim) {
          if (w > h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }

        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, w, h);
          const compressed = canvas.toDataURL('image/jpeg', 0.82);
          setCapturedImage(compressed);
          setFormError(null);
          stopCamera();
        }
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  };

  const handleSave = () => {
    if (!capturedImage) {
      setFormError(
        tr(
          'لطفاً ابتدا تصویری از سند هویتی ثبت یا بارگذاری کنید.',
          'يرجى التقاط صورة للوثيقة أو رفعها أولاً.',
          'Please capture or upload a document image first.'
        )
      );
      return;
    }
    if (!docTitle.trim()) {
      setFormError(
        tr(
          'لطفاً عنوانی برای سند وارد کنید.',
          'يرجى إدخال عنوان للوثيقة.',
          'Please enter a title for the document.'
        )
      );
      return;
    }

    const nowIso = new Date().toISOString().split('T')[0];
    const targetCal = language === 'fa' ? 'shamsi' : language === 'ar' ? 'qamari' : 'gregorian';
    const conv = convertDateToAllCalendars('gregorian', nowIso);
    const formattedUploadDate =
      getCalendarFormattedDate(targetCal, conv[targetCal], conv.shamsi, conv.qamari, conv.gregorian, language).formatted ||
      new Date().toLocaleDateString(language === 'en' ? 'en-US' : language === 'ar' ? 'ar-SA' : 'fa-IR');

    const newDoc: IdentityDocument = {
      id: `doc_${Date.now()}`,
      title: docTitle.trim(),
      url: capturedImage,
      fileType: 'image',
      uploadDate: formattedUploadDate,
      notes: docNotes.trim() || undefined,
    };

    onSaveDocument(newDoc);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4"
      id="document-capture-modal-overlay"
      dir={dir}
    >
      <div
        className={`bg-[#FDFBF7] rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl border border-natural-border animate-in fade-in zoom-in-95 duration-200 ${isRtl ? 'text-right' : 'text-left'} flex flex-col max-h-[90vh]`}
        id="document-capture-modal-box"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-natural-border bg-white/60" id="doc-modal-header">
          <div className="flex items-center gap-2">
            <div className="p-1.5 bg-primary/10 text-primary rounded-xl">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-black text-natural-dark" id="doc-modal-title">
                {tr('ثبت اسناد هویتی و مدارک تاریخی', 'تسجيل الوثائق والمستندات التاريخية', 'Capture Identity & Historic Documents')}
              </h3>
              {localizedMemberName && (
                <p className="text-[11px] text-natural-sub">
                  {tr(`برای ${localizedMemberName}`, `لـ ${localizedMemberName}`, `For ${localizedMemberName}`)}
                </p>
              )}
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-natural-sub hover:text-natural-dark hover:bg-natural-footer/60 rounded-lg transition-colors cursor-pointer"
            id="btn-close-doc-modal"
            aria-label={tr('بستن', 'إغلاق', 'Close')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Hidden File Input & Canvas */}
        <canvas ref={canvasRef} className="hidden" />
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileUpload}
          className="hidden"
        />

        {/* Body Form */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1 text-natural-text" id="doc-modal-body">
          {formError && (
            <div className="p-2.5 bg-rose-50 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
              <span>{formError}</span>
            </div>
          )}

          {/* Document Title Input & Preset Pills */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-natural-dark block">
              {tr('نوع / عنوان سند هویتی', 'نوع / عنوان الوثيقة', 'Document Type / Title')} <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              value={docTitle}
              onChange={(e) => {
                setDocTitle(e.target.value);
                if (formError) setFormError(null);
              }}
              placeholder={tr('مثال: صفحه اول شناسنامه، کارت ملی، سند ازدواج...', 'مثال: شهادة ميلاد، هوية وطنية، عقد زواج...', 'e.g., Birth Certificate, National ID, Marriage Deed...')}
              className={`w-full px-3.5 py-2 border border-natural-border rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary ${isRtl ? 'text-right' : 'text-left'} font-medium text-natural-dark`}
            />

            {/* Quick Suggestion Pills */}
            <div className="flex flex-wrap gap-1.5 pt-1">
              {presetTitles.map((title) => (
                <button
                  key={title}
                  type="button"
                  onClick={() => {
                    setDocTitle(title);
                    if (formError) setFormError(null);
                  }}
                  className={`px-2.5 py-1 text-[11px] font-bold rounded-lg border transition-all cursor-pointer ${
                    docTitle === title
                      ? 'bg-primary text-white border-primary shadow-xs'
                      : 'bg-white border-natural-border/80 text-natural-sub hover:text-natural-dark hover:bg-natural-footer/50'
                  }`}
                >
                  {title}
                </button>
              ))}
            </div>
          </div>

          {/* Camera Stream / Captured Photo Display */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-natural-dark block">
              {tr('عکس مدرک / سند', 'صورة الوثيقة / المستند', 'Document Photo / Scan')}
            </label>

            {capturedImage ? (
              <div className="space-y-3 bg-white p-3 border border-natural-border rounded-2xl shadow-xs">
                <div className="relative max-h-64 rounded-xl overflow-hidden bg-slate-900 border border-natural-border flex items-center justify-center">
                  <img
                    src={capturedImage}
                    alt={tr('پیش‌نمایش سند', 'معاينة الوثيقة', 'Document preview')}
                    className="max-h-64 w-auto object-contain mx-auto"
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setCapturedImage(null);
                      startCamera();
                    }}
                    className="flex-1 py-2 bg-natural-footer hover:bg-natural-border/60 text-natural-dark text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-natural-sub" />
                    <span>{tr('عکاسی مجدد', 'إعادة التصوير', 'Retake Photo')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex-1 py-2 bg-natural-footer hover:bg-natural-border/60 text-natural-dark text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-natural-sub" />
                    <span>{tr('تغییر فایل', 'تغيير الملف', 'Change File')}</span>
                  </button>
                </div>
              </div>
            ) : stream ? (
              <div className="space-y-3 bg-slate-900 p-2 rounded-2xl border border-natural-border">
                <div className="relative max-h-64 rounded-xl overflow-hidden bg-black flex items-center justify-center">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className={`max-h-64 w-full object-cover ${cameraFacing === 'user' ? '-scale-x-100' : ''}`}
                  />
                  <div className="absolute inset-4 border-2 border-amber-400/60 border-dashed rounded-lg pointer-events-none flex items-center justify-center">
                    <span className="text-[10px] text-amber-200 bg-black/50 px-2.5 py-1 rounded-full font-bold">
                      {tr('سند را داخل کادر قرار دهید', 'ضع الوثيقة داخل الإطار', 'Align document inside frame')}
                    </span>
                  </div>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={toggleCameraFacing}
                    className="py-2 px-3 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center gap-1"
                    title={tr('تغییر دوربین جلو / پشت', 'تبديل الكاميرا الأمامية / الخلفية', 'Switch Front / Back Camera')}
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>{tr('چرخش دوربین', 'قلب الكاميرا', 'Flip Camera')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={takeSnapshot}
                    className="flex-1 py-2 bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 transition-all shadow-md cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    <span>{tr('ثبت عکس سند', 'التقاط الصورة', 'Capture Photo')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={stopCamera}
                    className="py-2 px-3 bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                  >
                    {tr('بستن', 'إغلاق', 'Close')}
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-5 border-2 border-dashed border-natural-border rounded-2xl bg-white/60 space-y-3 text-center">
                {cameraError && (
                  <div className={`p-2.5 bg-rose-50 text-rose-700 border border-rose-200 rounded-xl text-xs font-medium flex items-center gap-2 ${isRtl ? 'text-right' : 'text-left'}`}>
                    <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
                    <span>{cameraError}</span>
                  </div>
                )}

                <p className="text-xs text-natural-sub font-medium">
                  {tr('تصویر مدرک هویتی را بگیرید یا از گالری گوشی انتخاب کنید:', 'التقط صورة للوثيقة أو اختر ملفاً من جهازك:', 'Take a photo of the document or choose an image from your device:')}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => startCamera('environment')}
                    className="py-3 px-4 bg-primary hover:bg-primary-hover text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all shadow-xs cursor-pointer active:scale-95"
                  >
                    <Camera className="w-4 h-4" />
                    <span>{tr('گرفتن عکس با دوربین گوشی', 'التقاط صورة بالكاميرا', 'Take Photo with Camera')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="py-3 px-4 bg-white hover:bg-natural-footer text-natural-dark border border-natural-border rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all shadow-2xs cursor-pointer active:scale-95"
                  >
                    <Upload className="w-4 h-4 text-primary" />
                    <span>{tr('بارگذاری عکس از سیستم', 'رفع صورة من الجهاز', 'Upload Image File')}</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Description / Notes */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-natural-sub block">
              {tr('توضیحات و یادداشت تکمیلی (اختیاری)', 'ملاحظات وتفاصيل إضافية (اختياري)', 'Additional Notes (Optional)')}
            </label>
            <textarea
              rows={2}
              value={docNotes}
              onChange={(e) => setDocNotes(e.target.value)}
              placeholder={tr('مثال: صادر شده از ثبت احوال کاریان، شماره ثبت...', 'مثال: صادر من السجل المدني في كاريان، رقم القيد...', 'e.g., Issued in Karian Civil Registry, record number...')}
              className={`w-full px-3.5 py-2 border border-natural-border rounded-xl text-xs bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary ${isRtl ? 'text-right' : 'text-left'} font-medium text-natural-dark placeholder-natural-sub/60`}
            />
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3 border-t border-natural-border bg-natural-footer/40 flex items-center justify-end gap-2" id="doc-modal-footer">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-natural-text hover:bg-natural-footer/60 text-xs font-bold rounded-xl transition-colors cursor-pointer"
          >
            {tr('انصراف', 'إلغاء', 'Cancel')}
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={!capturedImage || !docTitle.trim()}
            className={`px-5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all shadow-xs ${
              capturedImage && docTitle.trim()
                ? 'bg-primary hover:bg-primary-hover text-white cursor-pointer active:scale-95'
                : 'bg-natural-border text-natural-sub cursor-not-allowed'
            }`}
          >
            <Check className="w-4 h-4" />
            <span>{tr('ذخیره مدرک هویتی', 'حفظ الوثيقة', 'Save Document')}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
