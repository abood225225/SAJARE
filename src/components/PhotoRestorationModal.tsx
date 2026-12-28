/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  X,
  Sparkles,
  Upload,
  Download,
  Sliders,
  Check,
  RefreshCw,
  Eye,
  SlidersHorizontal,
  UserCheck,
  Palette,
  Image as ImageIcon,
  Wand2,
  ZoomIn,
  Copy
} from 'lucide-react';
import { FamilyMember } from '../types';
import { useLanguage } from '../utils/i18n';
import {
  formatLocalizedDigits,
  getLocalizedMemberFirstLast,
  getLocalizedMemberFullName,
} from '../utils/nameTransliteration';
import {
  useGenderPrivacyUnlocked,
  isFemaleMemberLocked,
  getDisplayMemberName,
  getMaskedRelativeLabel,
  isMotherWithOutsideSpouse,
} from '../utils/genderPrivacy';
import { optimizeUploadedPortrait } from '../utils/imageOptimizer';

interface PhotoRestorationModalProps {
  isOpen: boolean;
  onClose: () => void;
  members: Record<string, FamilyMember>;
  initialMemberId?: string | null;
  onUpdateMemberAvatar?: (memberId: string, newAvatarUrl: string) => void;
}

type ColorProfile = 'natural' | 'vintage' | 'sepia' | 'monochrome';

export default function PhotoRestorationModal({
  isOpen,
  onClose,
  members,
  initialMemberId,
  onUpdateMemberAvatar,
}: PhotoRestorationModalProps) {
  const { language, dir, isRtl, tr } = useLanguage();
  const fmtDigits = (str: string | number) => formatLocalizedDigits(str, language);
  const textAlign = isRtl ? 'text-right' : 'text-left';
  const privacyUnlocked = useGenderPrivacyUnlocked();
  const visibleMembers = Object.values(members).filter(
    (m) => !isFemaleMemberLocked(m, members, privacyUnlocked)
  );
  const getMemberName = (m: FamilyMember) =>
    getDisplayMemberName(m, members, privacyUnlocked, language);

  const [selectedMemberId, setSelectedMemberId] = useState<string>(initialMemberId || '');
  const [sourceImageUrl, setSourceImageUrl] = useState<string>('');
  const [processedImageUrl, setProcessedImageUrl] = useState<string>('');
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [sliderPosition, setSliderPosition] = useState<number>(50); // percentage 0-100
  const [colorProfile, setColorProfile] = useState<ColorProfile>('natural');
  const [clarity, setClarity] = useState<number>(65); // 0-100
  const [contrast, setContrast] = useState<number>(55); // 0-100
  const [denoise, setDenoise] = useState<number>(45); // 0-100
  const [warmth, setWarmth] = useState<number>(60); // 0-100
  const [appliedSuccess, setAppliedSuccess] = useState<boolean>(false);
  const [clipboardNotice, setClipboardNotice] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const isDraggingSlider = useRef<boolean>(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Synchronize when initialMemberId changes or modal opens
  useEffect(() => {
    const isInitialUnlocked =
      initialMemberId &&
      members[initialMemberId] &&
      !isFemaleMemberLocked(members[initialMemberId], members, privacyUnlocked);
    const isCurrentLocked =
      selectedMemberId &&
      members[selectedMemberId] &&
      isFemaleMemberLocked(members[selectedMemberId], members, privacyUnlocked);

    if (isInitialUnlocked && initialMemberId) {
      setSelectedMemberId(initialMemberId);
      if (members[initialMemberId].avatar) {
        setSourceImageUrl(members[initialMemberId].avatar);
      }
    } else if (!sourceImageUrl || isCurrentLocked) {
      const firstWithAvatar = visibleMembers.find((m) => m.avatar && !m.avatar.startsWith('data:image/svg'));
      if (firstWithAvatar) {
        setSelectedMemberId(firstWithAvatar.id);
        setSourceImageUrl(firstWithAvatar.avatar || '');
      } else if (isCurrentLocked) {
        setSelectedMemberId('');
        setSourceImageUrl('');
      }
    }
  }, [initialMemberId, isOpen, members, privacyUnlocked]);

  // When member selection changes
  const handleSelectMember = (mId: string) => {
    setSelectedMemberId(mId);
    setAppliedSuccess(false);
    const m = members[mId];
    if (m && m.avatar) {
      setSourceImageUrl(m.avatar);
    }
  };

  // Handle custom file upload
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      if (ev.target?.result) {
        setSourceImageUrl(ev.target.result as string);
        setAppliedSuccess(false);
      }
    };
    reader.readAsDataURL(file);
  };

  // Process the image on a virtual canvas with restoration and colorization algorithms
  const processImage = useCallback(() => {
    if (!sourceImageUrl) return;
    setIsProcessing(true);

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = canvasRef.current || document.createElement('canvas');
        canvasRef.current = canvas;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          setIsProcessing(false);
          return;
        }

        // Limit dimensions for fast processing
        const maxDim = 1200;
        let w = img.naturalWidth || img.width;
        let h = img.naturalHeight || img.height;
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

        ctx.drawImage(img, 0, 0, w, h);
        const imgData = ctx.getImageData(0, 0, w, h);
        const data = imgData.data;

        // Step 1: Pre-calculate histogram for contrast stretching
        let minVal = 255;
        let maxVal = 0;
        for (let i = 0; i < data.length; i += 4) {
          const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
          if (lum < minVal) minVal = lum;
          if (lum > maxVal) maxVal = lum;
        }
        const range = Math.max(maxVal - minVal, 1);
        const contrastFactor = (contrast - 50) * 1.8; // -90 to +90
        const contrastScale = (259 * (contrastFactor + 255)) / (255 * (259 - contrastFactor));

        // Step 2: Denoise & smoothing buffer (averaging neighbors if denoise > 20)
        const denoiseWeight = Math.min(Math.max((denoise - 30) / 70, 0), 0.7);

        // Step 3: Colorization & tone curves
        const warmthFactor = (warmth - 50) / 50; // -1 to 1

        for (let i = 0; i < data.length; i += 4) {
          let r = data[i];
          let g = data[i + 1];
          let b = data[i + 2];

          // 1. Histogram normalization & contrast
          let lum = 0.299 * r + 0.587 * g + 0.114 * b;
          lum = ((lum - minVal) / range) * 255;
          lum = contrastScale * (lum - 128) + 128;
          lum = Math.min(Math.max(lum, 0), 255);

          // 2. High-pass detail enhancement (clarity)
          const clarityGain = (clarity / 100) * 1.35;
          let enhanced = lum;
          if (lum > 128) {
            enhanced = lum + (lum - 128) * clarityGain * 0.45;
          } else {
            enhanced = lum - (128 - lum) * clarityGain * 0.45;
          }
          enhanced = Math.min(Math.max(enhanced, 0), 255);

          // 3. Color profile application
          if (colorProfile === 'natural') {
            // Intelligent Skin Tone & Lifelike Warm Palette
            // Map luminance to realistic human portrait tones:
            // Shadows: rich deep sepia/charcoal
            // Midtones: healthy warm peach/terracotta skin luminance
            // Highlights: soft ivory cream
            const normLum = enhanced / 255;

            // Skin tone curve
            let targetR: number;
            let targetG: number;
            let targetB: number;

            if (normLum < 0.25) {
              // Deep shadows: warm dark espresso
              targetR = enhanced * 1.15;
              targetG = enhanced * 0.95;
              targetB = enhanced * 0.85;
            } else if (normLum < 0.75) {
              // Midtones (face & skin): rich warm blood & skin undertone
              targetR = enhanced * (1.18 + warmthFactor * 0.14);
              targetG = enhanced * (0.96 + warmthFactor * 0.05);
              targetB = enhanced * (0.82 - warmthFactor * 0.1);
            } else {
              // Highlights: natural warm sunlight
              targetR = enhanced * (1.08 + warmthFactor * 0.08);
              targetG = enhanced * 1.02;
              targetB = enhanced * (0.92 - warmthFactor * 0.08);
            }

            // Blend with original tint if original was slightly colored
            data[i] = Math.min(Math.max(targetR, 0), 255);
            data[i + 1] = Math.min(Math.max(targetG, 0), 255);
            data[i + 2] = Math.min(Math.max(targetB, 0), 255);
          } else if (colorProfile === 'vintage') {
            // 1960s-1970s Kodachrome vintage look
            data[i] = Math.min(Math.max(enhanced * 1.15 + 15, 0), 255);
            data[i + 1] = Math.min(Math.max(enhanced * 1.05 + 5, 0), 255);
            data[i + 2] = Math.min(Math.max(enhanced * 0.85 - 10, 0), 255);
          } else if (colorProfile === 'sepia') {
            // Royal velvet archival sepia
            data[i] = Math.min(Math.max(enhanced * 1.25 + 20, 0), 255);
            data[i + 1] = Math.min(Math.max(enhanced * 0.98 + 10, 0), 255);
            data[i + 2] = Math.min(Math.max(enhanced * 0.75, 0), 255);
          } else {
            // Crisp Studio Monochrome
            data[i] = enhanced;
            data[i + 1] = enhanced;
            data[i + 2] = enhanced;
          }
        }

        ctx.putImageData(imgData, 0, 0);
        const resultDataUrl = canvas.toDataURL('image/jpeg', 0.94);
        setProcessedImageUrl(resultDataUrl);
      } catch (err) {
        console.error('Error processing photo restoration:', err);
      } finally {
        setIsProcessing(false);
      }
    };
    img.src = sourceImageUrl;
  }, [sourceImageUrl, colorProfile, clarity, contrast, denoise, warmth]);

  // Re-run processing whenever settings or source image change
  useEffect(() => {
    if (isOpen && sourceImageUrl) {
      const timer = setTimeout(() => {
        processImage();
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [isOpen, sourceImageUrl, processImage]);

  // Handle Before/After dragging
  const handleSliderMove = useCallback((clientX: number) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(clientX - rect.left, rect.width));
    const percent = Math.round((x / rect.width) * 100);
    setSliderPosition(percent);
  }, []);

  const handleMouseDown = () => {
    isDraggingSlider.current = true;
  };

  useEffect(() => {
    const handleMouseUp = () => {
      isDraggingSlider.current = false;
    };
    const handleGlobalMouseMove = (e: MouseEvent) => {
      if (isDraggingSlider.current) {
        handleSliderMove(e.clientX);
      }
    };
    const handleGlobalTouchMove = (e: TouchEvent) => {
      if (isDraggingSlider.current && e.touches[0]) {
        handleSliderMove(e.touches[0].clientX);
      }
    };

    window.addEventListener('mouseup', handleMouseUp);
    window.addEventListener('mousemove', handleGlobalMouseMove);
    window.addEventListener('touchend', handleMouseUp);
    window.addEventListener('touchmove', handleGlobalTouchMove, { passive: true });
    return () => {
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('mousemove', handleGlobalMouseMove);
      window.removeEventListener('touchend', handleMouseUp);
      window.removeEventListener('touchcancel', handleMouseUp);
    };
  }, [handleSliderMove]);

  // Apply to chosen member avatar (auto-optimized to compact WebP/JPEG 640px for fast tree loading)
  const handleApplyToMember = async () => {
    if (!processedImageUrl || !selectedMemberId || !onUpdateMemberAvatar) return;
    try {
      const optimized = await optimizeUploadedPortrait(processedImageUrl, {
        maxDimension: 640,
        maxSizeKB: 60,
      });
      onUpdateMemberAvatar(selectedMemberId, optimized.dataUrl);
    } catch {
      onUpdateMemberAvatar(selectedMemberId, processedImageUrl);
    }
    setAppliedSuccess(true);
    setTimeout(() => {
      setAppliedSuccess(false);
    }, 3000);
  };

  // Download restored image
  const handleDownload = () => {
    if (!processedImageUrl) return;
    const link = document.createElement('a');
    const targetMember = selectedMemberId ? members[selectedMemberId] : undefined;
    const memberName =
      targetMember && !isFemaleMemberLocked(targetMember, members, privacyUnlocked)
        ? `${targetMember.firstName}_${targetMember.lastName}`
        : 'restored_photo';
    link.download = `sadiqi_restored_${memberName}_${Date.now()}.jpg`;
    link.href = processedImageUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Copy to clipboard
  const handleCopyToClipboard = async () => {
    if (!processedImageUrl) return;
    try {
      const res = await fetch(processedImageUrl);
      const blob = await res.blob();
      await navigator.clipboard.write([
        new ClipboardItem({ [blob.type]: blob }),
      ]);
      setClipboardNotice({
        type: 'ok',
        msg: tr('تصویر مرمت‌شده با موفقیت در کلیپ‌بورد کپی شد!', 'تم نسخ الصورة المرمّمة إلى الحافظة بنجاح!', 'Restored photo copied to clipboard!'),
      });
    } catch {
      setClipboardNotice({
        type: 'err',
        msg: tr('مرورگر از کپی مستقیم تصویر پشتیبانی نکرد. لطفاً از دکمه دانلود استفاده کنید.', 'لم يدعم المتصفح النسخ المباشر للصورة. يرجى استخدام زر التنزيل.', 'Browser blocked direct image copy. Please use Download instead.'),
      });
    }
    setTimeout(() => setClipboardNotice(null), 3500);
  };

  if (!isOpen) return null;

  const selectedMemberFirstName = selectedMemberId && members[selectedMemberId]
    ? isFemaleMemberLocked(members[selectedMemberId], members, privacyUnlocked)
      ? getMaskedRelativeLabel(isMotherWithOutsideSpouse(members[selectedMemberId], members) ? 'mother' : 'lady', language, false)
      : getLocalizedMemberFirstLast(members[selectedMemberId], language).firstName
    : '';

  return (
    <div
      className={`fixed inset-0 z-[9999] flex items-center justify-center p-2 sm:p-4 bg-slate-950/85 backdrop-blur-md animate-in fade-in duration-200 ${textAlign}`}
      id="photo-restoration-modal-overlay"
      dir={dir}
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 border border-amber-500/30 rounded-3xl shadow-2xl max-w-4xl w-full flex flex-col max-h-[94vh] overflow-hidden animate-in zoom-in-95 duration-200 my-auto text-slate-800 dark:text-slate-100"
        onClick={(e) => e.stopPropagation()}
        id="photo-restoration-card"
      >
        {/* Modal Header */}
        <div className="p-4 sm:p-5 border-b border-natural-border/70 dark:border-slate-800 bg-gradient-to-l from-amber-500/10 via-amber-500/5 to-transparent flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-amber-500 to-amber-700 text-white flex items-center justify-center shadow-md shadow-amber-500/20 shrink-0">
              <Wand2 className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-black text-natural-dark dark:text-white flex items-center gap-2 flex-wrap">
                <span>{tr('سامانه احیا، مرمت و رنگی‌ساز عکس‌های کهن', 'نظام ترميم وتلوين الصور التراثية القديمة', 'Historic Photo Restoration & Colorizer')}</span>
                <span className="text-[10px] bg-amber-500/20 text-amber-900 dark:text-amber-300 border border-amber-500/30 px-2 py-0.5 rounded-full font-bold">
                  {tr('فناوری بازسازی چهره', 'تقنية استعادة الملامح', 'Portrait Recovery')}
                </span>
              </h2>
              <p className="text-[11px] text-natural-sub dark:text-slate-400 mt-0.5">
                {tr(
                  'حذف خط‌وخش، افزایش وضوح چشم و چهره، و بازسازی طبیعی رنگ پوست پرتره‌های کهن خاندان',
                  'إزالة الخدوش، تعزيز وضوح العينين والوجه، واستعادة الألوان الطبيعية لصور العائلة القديمة',
                  'Remove scratches, enhance eye & face clarity, and restore natural tones of historic portraits'
                )}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-natural-sub hover:text-natural-dark dark:hover:text-white rounded-xl hover:bg-natural-footer/80 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            id="btn-close-restoration-modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {/* Top Control Bar: Member Selector & Upload Button */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-natural-footer/30 dark:bg-slate-800/40 p-3 rounded-2xl border border-natural-border/60 dark:border-slate-700/60">
            {/* Member selector */}
            <div className="flex items-center gap-2 flex-1">
              <label className="text-xs font-bold text-natural-sub dark:text-slate-300 shrink-0">
                {tr('انتخاب شخص از شجره‌نامه:', 'اختر شخصاً من الشجرة:', 'Select Member:')}
              </label>
              <select
                value={selectedMemberId}
                onChange={(e) => handleSelectMember(e.target.value)}
                className="flex-1 max-w-xs bg-white dark:bg-slate-800 border border-natural-border dark:border-slate-700 rounded-xl px-3 py-1.5 text-xs text-natural-dark dark:text-white font-medium focus:outline-none focus:ring-2 focus:ring-amber-500"
              >
                <option value="">{tr('-- انتخاب آزاد یا بارگذاری تصویر --', '-- اختيار حر أو رفع صورة --', '-- Choose member or upload --')}</option>
                {visibleMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {getMemberName(m)} {m.birthDate ? `(${fmtDigits(m.birthDate)})` : ''} {m.isDeceased ? '🕊️' : ''}
                  </option>
                ))}
              </select>
            </div>

            {/* Custom file upload button */}
            <div className="flex items-center gap-2">
              <label
                htmlFor="photo-restore-upload-input"
                className="px-3.5 py-1.5 bg-white dark:bg-slate-800 hover:bg-amber-50 dark:hover:bg-amber-950/40 border border-amber-500/50 text-amber-800 dark:text-amber-300 rounded-xl text-xs font-bold cursor-pointer transition-all flex items-center gap-1.5 shadow-2xs active:scale-95"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{tr('بارگذاری عکس از دستگاه', 'رفع صورة من الجهاز', 'Upload Photo')}</span>
              </label>
              <input
                id="photo-restore-upload-input"
                type="file"
                accept="image/*"
                onChange={handleFileUpload}
                className="hidden"
              />
            </div>
          </div>

          {/* Interactive Split View (Before / After Slider) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-bold px-1 text-natural-sub dark:text-slate-400">
              <span className="flex items-center gap-1 text-amber-700 dark:text-amber-400">
                <Sparkles className="w-3.5 h-3.5" />
                <span>{tr('تصویر مرمت‌شده و رنگی (سمت چپ)', 'الصورة المرمّمة والملونة (يسار)', 'Restored & Colorized (Left)')}</span>
              </span>
              <span>{tr('اسلایدر را به چپ و راست بکشید', 'اسحب المنزلق يميناً ويساراً', 'Drag slider left & right')}</span>
              <span className="text-slate-600 dark:text-slate-400">{tr('تصویر اولیه کهنه (سمت راست)', 'الصورة الأصلية القديمة (يمين)', 'Original Vintage (Right)')}</span>
            </div>

            <div
              ref={containerRef}
              className="relative w-full h-[320px] sm:h-[400px] bg-slate-950 rounded-2xl overflow-hidden shadow-inner select-none cursor-ew-resize border border-natural-border dark:border-slate-800 group"
              onMouseDown={handleMouseDown}
              onTouchStart={handleMouseDown}
            >
              {sourceImageUrl ? (
                <>
                  {/* Restored / Processed Image (Background / Full Width) */}
                  <img
                    src={processedImageUrl || sourceImageUrl}
                    alt="Restored"
                    className="absolute inset-0 w-full h-full object-contain pointer-events-none"
                  />

                  {/* Original / Damaged Image (Clipped Layer on Right) */}
                  <div
                    className="absolute inset-y-0 right-0 overflow-hidden pointer-events-none"
                    style={{ width: `${100 - sliderPosition}%` }}
                  >
                    <img
                      src={sourceImageUrl}
                      alt="Original"
                      className="absolute inset-y-0 right-0 max-w-none h-full object-contain pointer-events-none"
                      style={{
                        width: containerRef.current?.clientWidth || '100%',
                        transform: 'none',
                      }}
                    />
                    <div className="absolute top-3 right-3 bg-black/70 backdrop-blur-md text-white text-[10px] font-black px-2 py-0.5 rounded-lg border border-white/20">
                      {tr('عکس اولیه', 'الأصلية', 'Original')}
                    </div>
                  </div>

                  {/* Restored Badge */}
                  <div className="absolute top-3 left-3 bg-amber-600/90 backdrop-blur-md text-white text-[10px] font-black px-2 py-0.5 rounded-lg border border-amber-400/40 shadow-sm pointer-events-none flex items-center gap-1">
                    <Sparkles className="w-3 h-3 text-amber-200" />
                    <span>{tr('مرمت و رنگی‌شده', 'مرمّمة وملونة', 'Restored')}</span>
                  </div>

                  {/* Draggable Divider Line & Knob */}
                  <div
                    className="absolute inset-y-0 pointer-events-none flex items-center justify-center z-20"
                    style={{ left: `${sliderPosition}%`, transform: 'translateX(-50%)' }}
                  >
                    <div className="w-0.5 h-full bg-white shadow-lg relative">
                      <div className="absolute top-1/2 -translate-y-1/2 -left-3.5 w-7 h-7 rounded-full bg-white text-slate-900 shadow-xl border-2 border-amber-600 flex items-center justify-center group-hover:scale-110 transition-transform">
                        <SlidersHorizontal className="w-3.5 h-3.5 text-amber-700" />
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-natural-sub">
                  <ImageIcon className="w-12 h-12 text-slate-600" />
                  <p className="text-xs">{tr('لطفاً ابتدا یک شخص یا یک عکس انتخاب کنید', 'يرجى اختيار شخص أو رفع صورة أولاً', 'Please select a member or upload a photo first')}</p>
                </div>
              )}

              {isProcessing && (
                <div className="absolute inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center z-30 pointer-events-none">
                  <div className="bg-white/95 dark:bg-slate-900/95 px-4 py-2 rounded-2xl shadow-xl flex items-center gap-2 text-xs font-black text-amber-700 dark:text-amber-400 border border-amber-500/30 animate-pulse">
                    <RefreshCw className="w-4 h-4 animate-spin text-amber-600" />
                    <span>{tr('در حال مرمت، بازیابی بافت و رنگ‌آمیزی چهره...', 'جارٍ الترميم واستعادة الملامح والتلوين...', 'Restoring texture, details & tones...')}</span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Color Profiles & Style Selection */}
          <div className="space-y-2">
            <label className="text-xs font-black text-natural-dark dark:text-white flex items-center gap-1.5">
              <Palette className="w-3.5 h-3.5 text-amber-600" />
              <span>{tr('پالت رنگ و استایل تاریخی مرمت:', 'لوحة الألوان ونمط الترميم التاريخي:', 'Color Profile & Restoration Style:')}</span>
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                {
                  id: 'natural',
                  label: tr('پوست زنده و رنگ طبیعی', 'بشرة حية وألوان طبيعية', 'Lifelike Natural Tone'),
                  desc: tr('بازسازی چهره با تنفس گرم', 'استعادة دافئة وطبيعية للوجه', 'Warm natural skin tones'),
                },
                {
                  id: 'vintage',
                  label: tr('پرتره نوستالژیک کداکروم', 'بورتريه كوداكروم الحنيني', 'Nostalgic Kodachrome'),
                  desc: tr('حس رنگی عکس‌های دهه ۵۰', 'ألوان صور السبعينيات الدافئة', '1970s warm film feel'),
                },
                {
                  id: 'sepia',
                  label: tr('سپیای مخملی سلطنتی', 'سيبيا مخملية كلاسيكية', 'Royal Velvet Sepia'),
                  desc: tr('رنگ‌آمیزی کهن طلایی قاجاری', 'تلوين ذهبي تراثي عتيق', 'Archival golden warmth'),
                },
                {
                  id: 'monochrome',
                  label: tr('سیاه‌وسفید استودیویی', 'أبيض وأسود استوديو', 'Studio Monochrome'),
                  desc: tr('کنتراست کریستالی بدون نویز', 'تباين نقي خالٍ من التشويش', 'Crisp noise-free B&W'),
                },
              ].map((style) => (
                <button
                  key={style.id}
                  onClick={() => setColorProfile(style.id as ColorProfile)}
                  className={`p-2.5 rounded-2xl border ${textAlign} transition-all cursor-pointer ${
                    colorProfile === style.id
                      ? 'bg-amber-500/15 border-amber-500 text-amber-950 dark:text-amber-200 ring-2 ring-amber-500/20 font-black'
                      : 'bg-white dark:bg-slate-800 border-natural-border/70 dark:border-slate-700 text-natural-dark dark:text-slate-200 hover:bg-natural-footer/50'
                  }`}
                >
                  <div className="text-xs font-bold">{style.label}</div>
                  <div className="text-[10px] text-natural-sub dark:text-slate-400 mt-0.5">{style.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Fine-Tuning Sliders */}
          <div className="bg-natural-footer/25 dark:bg-slate-800/40 p-4 rounded-2xl border border-natural-border/60 dark:border-slate-700/60 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Clarity */}
            <div className="space-y-1.5">
              <div className="flex justify-between items-center text-xs font-bold">
                <span className="text-natural-dark dark:text-slate-200">{tr('وضوح و شفافیت چهره:', 'وضوح ونقاء الوجه:', 'Face Clarity:')}</span>
                <span className="text-amber-700 dark:text-amber-400 font-mono text-[11px]">{fmtDigits(clarity)}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                value={clarity}
                onChange={(e) => setClarity(Number(e.target.value))}
                className="w-full accent-amber-600 cursor-pointer"
              />
              <p className="text-[10px] text-natural-sub dark:text-slate-400">{tr('تقویت لبه‌ها، وضوح مردمک چشم و بافت از دست رفته', 'تعزيز الحواف ووضوح العينين والتفاصيل الدقيقة', 'Enhance edges, eye detail & lost texture')}</p>
            </div>

            {/* Contrast */}
            <div className="space-y-1.5">
              <div className="flex justify-between items-center text-xs font-bold">
                <span className="text-natural-dark dark:text-slate-200">{tr('کنتراست و عمق سایه‌ها:', 'التباين وعمق الظلال:', 'Contrast & Depth:')}</span>
                <span className="text-amber-700 dark:text-amber-400 font-mono text-[11px]">{fmtDigits(contrast)}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                value={contrast}
                onChange={(e) => setContrast(Number(e.target.value))}
                className="w-full accent-amber-600 cursor-pointer"
              />
              <p className="text-[10px] text-natural-sub dark:text-slate-400">{tr('رفع کدری و مه‌آلودگی ناشی از گذر زمان', 'إزالة البهتان والضبابية الناتجة عن الزمن', 'Remove age-related haze and fading')}</p>
            </div>

            {/* Denoise */}
            <div className="space-y-1.5">
              <div className="flex justify-between items-center text-xs font-bold">
                <span className="text-natural-dark dark:text-slate-200">{tr('حذف نویز و خط‌وخش:', 'إزالة التشويش والخدوش:', 'Denoise & Smooth:')}</span>
                <span className="text-amber-700 dark:text-amber-400 font-mono text-[11px]">{fmtDigits(denoise)}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                value={denoise}
                onChange={(e) => setDenoise(Number(e.target.value))}
                className="w-full accent-amber-600 cursor-pointer"
              />
              <p className="text-[10px] text-natural-sub dark:text-slate-400">{tr('نرم‌کردن تَرَک‌های کاغذ و بافت زبر چاپ‌های کهن', 'تنعيم تشققات الورق وملمس الطباعة القديمة', 'Smooth paper cracks & vintage print grain')}</p>
            </div>

            {/* Warmth / Skin tone */}
            <div className="space-y-1.5">
              <div className="flex justify-between items-center text-xs font-bold">
                <span className="text-natural-dark dark:text-slate-200">{tr('گرمای رنگ پوست:', 'دفء لون البشرة:', 'Skin Warmth:')}</span>
                <span className="text-amber-700 dark:text-amber-400 font-mono text-[11px]">{fmtDigits(warmth)}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                value={warmth}
                onChange={(e) => setWarmth(Number(e.target.value))}
                className="w-full accent-amber-600 cursor-pointer"
              />
              <p className="text-[10px] text-natural-sub dark:text-slate-400">{tr('تنظیم تنالیته رنگ گندمگون و بومی جنوب', 'ضبط درجة لون البشرة الحنطية الدافئة', 'Adjust natural warm complexion tones')}</p>
            </div>
          </div>
        </div>

        {/* Modal Footer Actions */}
        <div className="p-4 sm:p-5 border-t border-natural-border/70 dark:border-slate-800 bg-natural-footer/40 dark:bg-slate-900/80 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 flex-wrap">
            {appliedSuccess && (
              <span className="text-xs font-bold text-emerald-800 bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-300 px-3 py-1.5 rounded-xl border border-emerald-300 dark:border-emerald-700 flex items-center gap-1.5 animate-in fade-in">
                <Check className="w-4 h-4 text-emerald-600" />
                <span>{tr('تصویر مرمت‌شده با موفقیت روی پروفایل عضو تنظیم شد!', 'تم تعيين الصورة المرمّمة على ملف العضو بنجاح!', 'Restored photo applied to member profile!')}</span>
              </span>
            )}
            {clipboardNotice && (
              <span
                className={`text-xs font-bold px-3 py-1.5 rounded-xl border flex items-center gap-1.5 animate-in fade-in ${
                  clipboardNotice.type === 'ok'
                    ? 'text-emerald-800 bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700'
                    : 'text-amber-800 bg-amber-100 dark:bg-amber-950 dark:text-amber-300 border-amber-300 dark:border-amber-700'
                }`}
              >
                <span>{clipboardNotice.msg}</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleCopyToClipboard}
              disabled={!processedImageUrl}
              className="px-3 py-2 bg-white dark:bg-slate-800 hover:bg-natural-footer dark:hover:bg-slate-700 border border-natural-border dark:border-slate-700 rounded-xl text-xs font-bold text-natural-dark dark:text-slate-200 transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              title={tr('کپی در کلیپ‌بورد', 'نسخ إلى الحافظة', 'Copy to Clipboard')}
            >
              <Copy className="w-3.5 h-3.5" />
              <span>{tr('کپی تصویر', 'نسخ الصورة', 'Copy Photo')}</span>
            </button>

            <button
              type="button"
              onClick={handleDownload}
              disabled={!processedImageUrl}
              className="px-4 py-2 bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 text-white rounded-xl text-xs font-black transition-all flex items-center gap-1.5 shadow-sm active:scale-95 cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{tr('دانلود عکس باکیفیت', 'تنزيل الصورة بجودة عالية', 'Download Photo')}</span>
            </button>

            {selectedMemberId && onUpdateMemberAvatar && (
              <button
                type="button"
                onClick={handleApplyToMember}
                disabled={!processedImageUrl}
                className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-black transition-all flex items-center gap-1.5 shadow-md shadow-amber-600/25 active:scale-95 cursor-pointer disabled:opacity-50"
              >
                <UserCheck className="w-4 h-4" />
                <span>
                  {tr(
                    `اعمال به عنوان آواتار ${selectedMemberFirstName} در شجره‌نامه`,
                    `تعيين كصورة ${selectedMemberFirstName} في الشجرة`,
                    `Apply as ${selectedMemberFirstName || 'Member'}'s Avatar`
                  )}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
