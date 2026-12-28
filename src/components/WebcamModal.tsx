/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from 'react';
import { Camera, X, Check, RefreshCw, Upload, AlertCircle, Trash2 } from 'lucide-react';
import { useLanguage } from '../utils/i18n';
import { formatLocalizedDigits } from '../utils/nameTransliteration';
import { optimizeUploadedPortrait, OptimizedPortraitResult } from '../utils/imageOptimizer';

interface WebcamModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCapture: (base64Image: string) => void;
  onRemovePhoto?: () => void;
  currentAvatar?: string;
  memberName?: string;
}

export default function WebcamModal({
  isOpen,
  onClose,
  onCapture,
  onRemovePhoto,
  currentAvatar,
  memberName,
}: WebcamModalProps) {
  const { language, dir, isRtl, tr } = useLanguage();
  const fmt = (val: string | number) => formatLocalizedDigits(val, language);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [stream, setStream] = useState<MediaStream | null>(null);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [optimizationStats, setOptimizationStats] = useState<OptimizedPortraitResult | null>(null);
  const [isOptimizing, setIsOptimizing] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isStartingCamera, setIsStartingCamera] = useState<boolean>(false);

  // Start video stream when modal opens
  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setCapturedImage(null);
      setOptimizationStats(null);
      setIsOptimizing(false);
      setCameraError(null);
      return;
    }

    startCamera();

    return () => {
      stopCamera();
    };
  }, [isOpen]);

  const startCamera = async () => {
    setIsStartingCamera(true);
    setCameraError(null);

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError(
          tr(
            'مرورگر شما از دسترسی به دوربین پشتیبانی نمی‌کند یا در این پنجره مجاز نیست.',
            'متصفحك لا يدعم الوصول إلى الكاميرا أو أنه غير مسموح في هذه النافذة.',
            'Your browser does not support camera access or it is restricted in this frame.'
          )
        );
        setIsStartingCamera(false);
        return;
      }

      // Check permission state proactively if Supported by browser
      if (typeof navigator.permissions !== 'undefined' && navigator.permissions.query) {
        try {
          const status = await navigator.permissions.query({ name: 'camera' as PermissionName });
          if (status.state === 'denied') {
            setCameraError(
              tr(
                'دسترسی به دوربین توسط مرورگر مسدود شده است. لطفاً اجازه دسترسی را در تنظیمات مرورگر فعال کرده یا تصویر را بارگذاری کنید.',
                'تم حظر الوصول إلى الكاميرا في المتصفح. يرجى السماح بالوصول أو رفع صورة من جهازك.',
                'Camera access is blocked. Please allow camera permission in your browser settings or upload an image file.'
              )
            );
            setIsStartingCamera(false);
            return;
          }
        } catch {
          // Permissions query for camera not supported in all browsers
        }
      }

      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 640 },
          facingMode: 'user',
        },
        audio: false,
      });

      setStream(mediaStream);
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
      }
    } catch (err: any) {
      console.warn('Camera access unavailable or declined:', err?.message || err);
      const isDenied =
        err?.name === 'NotAllowedError' ||
        err?.name === 'PermissionDeniedError' ||
        (typeof err?.message === 'string' &&
          (err.message.toLowerCase().includes('permission') ||
            err.message.toLowerCase().includes('denied')));

      if (isDenied) {
        setCameraError(
          tr(
            'دسترسی به دوربین توسط کاربر یا مرورگر مسدود شده است. لطفاً اجازه دسترسی را در نوار آدرس مرورگر صادر کرده یا تصویر را بارگذاری نمایید.',
            'تم رفض الوصول إلى الكاميرا من قبل المستخدم أو المتصفح. يمكنك السماح من شريط العنوان أو رفع صورة بدلاً من ذلك.',
            'Camera access was denied. Please grant permission in the browser address bar or upload an image file.'
          )
        );
      } else if (err?.name === 'NotFoundError' || err?.name === 'DevicesNotFoundError') {
        setCameraError(
          tr(
            'هیچ دوربینی روی دستگاه شما یافت نشد.',
            'لم يتم العثور على أي كاميرا على جهازك.',
            'No camera device was found on your system.'
          )
        );
      } else {
        setCameraError(
          tr(
            'امکان اتصال به دوربین فراهم نشد. می‌توانید عکس را به صورت فایل بارگذاری کنید.',
            'تعذر الاتصال بالكاميرا. يمكنك رفع صورة من جهازك.',
            'Could not connect to camera. You can upload a photo file instead.'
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

  const takeSnapshot = async () => {
    if (!videoRef.current || !canvasRef.current) return;

    const video = videoRef.current;
    const canvas = canvasRef.current;
    const context = canvas.getContext('2d');

    if (!context) return;

    const size = Math.min(video.videoWidth, video.videoHeight) || 640;
    const startX = (video.videoWidth - size) / 2;
    const startY = (video.videoHeight - size) / 2;
    const targetDim = Math.min(640, Math.max(360, size));

    canvas.width = targetDim;
    canvas.height = targetDim;

    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.translate(targetDim, 0);
    context.scale(-1, 1);

    context.drawImage(video, startX, startY, size, size, 0, 0, targetDim, targetDim);

    const rawDataUrl = canvas.toDataURL('image/png');
    stopCamera();
    setIsOptimizing(true);
    try {
      const optimized = await optimizeUploadedPortrait(rawDataUrl, {
        maxDimension: 640,
        maxSizeKB: 55,
      });
      setCapturedImage(optimized.dataUrl);
      setOptimizationStats(optimized);
    } finally {
      setIsOptimizing(false);
    }
  };

  const handleRetake = () => {
    setCapturedImage(null);
    setOptimizationStats(null);
    startCamera();
  };

  const handleConfirmPhoto = () => {
    if (capturedImage) {
      onCapture(capturedImage);
      onClose();
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setCameraError(
        tr(
          'لطفاً یک فایل تصویری معتبر انتخاب کنید.',
          'يرجى اختيار ملف صورة صالح.',
          'Please select a valid image file.'
        )
      );
      return;
    }

    setIsOptimizing(true);
    const reader = new FileReader();
    reader.onload = async (event) => {
      const result = event.target?.result as string;
      if (result) {
        try {
          const optimized = await optimizeUploadedPortrait(result, {
            maxDimension: 640,
            maxSizeKB: 55,
            cropSquare: true,
          });
          setCapturedImage(optimized.dataUrl);
          setOptimizationStats({
            ...optimized,
            originalBytes: file.size || optimized.originalBytes,
          });
          stopCamera();
        } finally {
          setIsOptimizing(false);
        }
      } else {
        setIsOptimizing(false);
      }
    };
    reader.onerror = () => setIsOptimizing(false);
    reader.readAsDataURL(file);
  };

  if (!isOpen) return null;

  return (
    <div
      dir={dir}
      className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4"
      id="webcam-modal-overlay"
    >
      <div
        className={`bg-white rounded-2xl w-full max-w-md overflow-hidden shadow-2xl border border-natural-border animate-in fade-in zoom-in-95 duration-200 ${
          isRtl ? 'text-right' : 'text-left'
        } flex flex-col`}
        id="webcam-modal-box"
      >
        {/* Header */}
        <div
          className="flex items-center justify-between px-5 py-4 border-b border-natural-border bg-natural-footer/30"
          id="webcam-modal-header"
        >
          <div className="flex items-center gap-2">
            <Camera className="w-5 h-5 text-primary" />
            <h3 className="text-sm font-bold text-natural-dark" id="webcam-modal-title">
              {memberName
                ? tr(
                    `عکاسی پروفایل برای ${memberName}`,
                    `التقاط صورة شخصية لـ ${memberName}`,
                    `Profile Photo for ${memberName}`
                  )
                : tr('ثبت تصویر پروفایل با وب‌کم', 'التقاط صورة عبر الكاميرا', 'Capture Profile Photo')}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-natural-sub hover:text-natural-dark hover:bg-white rounded-lg transition-colors cursor-pointer"
            id="btn-close-webcam-modal"
            title={tr('بستن', 'إغلاق', 'Close')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-5 flex flex-col items-center justify-center space-y-4" id="webcam-modal-body">
          {/* Offscreen Canvas */}
          <canvas ref={canvasRef} className="hidden" />
          <input ref={fileInputRef} type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />

          {/* Captured Preview State */}
          {capturedImage ? (
            <div className="flex flex-col items-center space-y-4 w-full" id="captured-preview-section">
              <div className="relative w-56 h-56 rounded-full overflow-hidden border-4 border-primary shadow-xl ring-4 ring-primary/20">
                <img
                  src={capturedImage}
                  alt={tr('پیش‌نمایش تصویر گرفته شده', 'معاينة الصورة الملتقطة', 'Captured photo preview')}
                  className="w-full h-full object-cover"
                />
              </div>
              <p className="text-xs text-natural-sub font-medium text-center">
                {tr(
                  'تصویر ثبت شد. آیا از این تصویر راضی هستید؟',
                  'تم التقاط الصورة. هل ترغب في حفظها؟',
                  'Photo captured. Would you like to keep this photo?'
                )}
              </p>
              {optimizationStats && optimizationStats.optimizedBytes > 0 && (
                <div className="px-3 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold flex items-center gap-1.5 tabular-nums">
                  <span>
                    {fmt(optimizationStats.width)}×{fmt(optimizationStats.height)} ·{' '}
                    {fmt(Math.max(1, Math.round(optimizationStats.optimizedBytes / 1024)))} KB
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{tr('بهینه‌سازی خودکار بدون افت کیفیت', 'ضغط تلقائي مع الحفاظ على الجودة', 'Auto-optimized lossless look')}</span>
                </div>
              )}

              <div className="flex gap-2 w-full pt-2">
                <button
                  type="button"
                  onClick={handleRetake}
                  className="flex-1 py-2.5 bg-natural-footer hover:bg-natural-border/60 text-natural-dark text-xs font-bold rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  id="btn-retake-photo"
                >
                  <RefreshCw className="w-4 h-4 text-natural-sub" />
                  <span>{tr('عکس مجدد', 'إعادة الالتقاط', 'Retake')}</span>
                </button>
                <button
                  type="button"
                  onClick={handleConfirmPhoto}
                  className="flex-1 py-2.5 bg-primary hover:bg-[#686E4E] text-white text-xs font-bold rounded-xl flex items-center justify-center gap-2 transition-all shadow-md active:scale-95 cursor-pointer"
                  id="btn-confirm-photo"
                >
                  <Check className="w-4 h-4" />
                  <span>{tr('تایید و ذخیره عکس', 'تأكيد وحفظ الصورة', 'Confirm & Save')}</span>
                </button>
              </div>
            </div>
          ) : (
            /* Active Camera Stream or Error State */
            <div className="flex flex-col items-center space-y-4 w-full" id="camera-stream-section">
              <div className="relative w-full h-64 bg-slate-900 rounded-2xl overflow-hidden flex items-center justify-center border border-natural-border shadow-inner">
                {cameraError ? (
                  <div className="p-4 text-center space-y-3">
                    <AlertCircle className="w-8 h-8 text-rose-400 mx-auto" />
                    <p className="text-xs text-white/90 leading-relaxed max-w-xs mx-auto">{cameraError}</p>
                    <div className="flex items-center justify-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="px-4 py-2 bg-primary hover:bg-[#686E4E] text-white rounded-xl text-xs font-bold transition-colors inline-flex items-center gap-1.5 cursor-pointer shadow-sm active:scale-95"
                        id="btn-upload-file-fallback"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>{tr('بارگذاری عکس از دستگاه', 'رفع صورة من الجهاز', 'Upload Photo')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={startCamera}
                        className="px-3 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-bold transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                        id="btn-retry-camera"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>{tr('تلاش مجدد', 'إعادة المحاولة', 'Retry')}</span>
                      </button>
                    </div>
                  </div>
                ) : isStartingCamera || isOptimizing ? (
                  <div className="text-center space-y-2 text-white/70">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto text-primary" />
                    <p className="text-xs">
                      {isOptimizing
                        ? tr('در حال بهینه‌سازی هوشمند کیفیت و حجم تصویر...', 'جارٍ تحسين الدقة وحجم الصورة تلقائياً...', 'Optimizing resolution & size...')
                        : tr('در حال فعال‌سازی دوربین...', 'جارٍ تشغيل الكاميرا...', 'Starting camera...')}
                    </p>
                  </div>
                ) : (
                  <>
                    <video
                      ref={videoRef}
                      autoPlay
                      playsInline
                      muted
                      className="w-full h-full object-cover transform -scale-x-100"
                    />
                    <div className="absolute inset-0 border-2 border-white/30 rounded-full m-6 pointer-events-none border-dashed animate-pulse" />
                  </>
                )}
              </div>

              {/* Camera Action Buttons */}
              {!cameraError && stream && (
                <div className="flex gap-2 w-full pt-1">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="py-2.5 px-3 bg-natural-footer hover:bg-natural-border/60 text-natural-dark text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    title={tr('انتخاب فایل تصویری از کامپیوتر یا گوشی', 'اختيار ملف صورة من الجهاز', 'Select image file')}
                    id="btn-upload-file-instead"
                  >
                    <Upload className="w-4 h-4 text-natural-sub" />
                    <span className="hidden sm:inline">{tr('فایل عکس', 'ملف صورة', 'Upload File')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={takeSnapshot}
                    className="flex-1 py-2.5 bg-primary hover:bg-[#686E4E] text-white text-xs font-bold rounded-xl flex items-center justify-center gap-2 transition-all shadow-md active:scale-95 cursor-pointer"
                    id="btn-take-snapshot"
                  >
                    <Camera className="w-4 h-4" />
                    <span>{tr('گرفتن عکس در لحظه', 'التقاط الصورة الآن', 'Take Snapshot')}</span>
                  </button>
                </div>
              )}

              {/* Remove Photo option if currentAvatar exists */}
              {currentAvatar && onRemovePhoto && (
                <button
                  type="button"
                  onClick={() => {
                    onRemovePhoto();
                    onClose();
                  }}
                  className="text-xs text-rose-600 hover:text-rose-800 font-bold flex items-center gap-1.5 pt-1 transition-colors cursor-pointer"
                  id="btn-remove-current-photo"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{tr('حذف عکس فعلی', 'حذف الصورة الحالية', 'Remove Current Photo')}</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
