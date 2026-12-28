/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Download,
  Sparkles,
  Eye,
  Wand2,
  Loader2,
} from 'lucide-react';
import { useLanguage } from '../utils/i18n';
import { formatLocalizedDigits } from '../utils/nameTransliteration';
import {
  enhancePortraitForViewing,
  EnhancedPortraitResult,
  PortraitEnhancePreset,
} from '../utils/portraitEnhancer';

export interface PortraitLightboxModalProps {
  isOpen: boolean;
  onClose: () => void;
  src?: string;
  memberName: string;
  subtitle?: string;
  isDeceased?: boolean;
  onOpenPhotoRestoration?: () => void;
}

type ViewQualityMode = 'original' | PortraitEnhancePreset;

export default function PortraitLightboxModal({
  isOpen,
  onClose,
  src,
  memberName,
  subtitle,
  isDeceased = false,
  onOpenPhotoRestoration,
}: PortraitLightboxModalProps) {
  const { language, dir, tr } = useLanguage();
  const fmt = (val: string | number) => formatLocalizedDigits(val, language);

  const [qualityMode, setQualityMode] = useState<ViewQualityMode>('natural');
  const [resultsByPreset, setResultsByPreset] = useState<Partial<Record<PortraitEnhancePreset, EnhancedPortraitResult>>>({});
  const [isEnhancing, setIsEnhancing] = useState<boolean>(false);
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const dragStartRef = useRef<{ pointerX: number; pointerY: number; startPanX: number; startPanY: number } | null>(null);
  const lastTapRef = useRef<number>(0);

  // Reset state cleanly when portrait opens or source changes
  useEffect(() => {
    if (!isOpen || !src) return;
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setQualityMode('natural');
    setResultsByPreset({});
  }, [isOpen, src]);

  // Run super-resolution enhancement for the active preset (and warm cache cleanly)
  useEffect(() => {
    if (!isOpen || !src || qualityMode === 'original') return;
    if (resultsByPreset[qualityMode]) {
      setIsEnhancing(false);
      return;
    }

    let cancelled = false;
    setIsEnhancing(true);

    enhancePortraitForViewing(src, qualityMode)
      .then((res) => {
        if (!cancelled) {
          setResultsByPreset((prev) => ({ ...prev, [qualityMode]: res }));
          setIsEnhancing(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setIsEnhancing(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, src, qualityMode, resultsByPreset]);

  // Close cleanly with Escape key & lock background page scrolling
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      } else if (e.key === '+' || e.key === '=') {
        setZoom((z) => Math.min(3, +(z + 0.35).toFixed(2)));
      } else if (e.key === '-') {
        setZoom((z) => {
          const next = Math.max(1, +(z - 0.35).toFixed(2));
          if (next === 1) setPan({ x: 0, y: 0 });
          return next;
        });
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen || !src || typeof document === 'undefined') return null;

  const currentPresetResult = resultsByPreset.natural;

  const activeSrc =
    qualityMode !== 'original' && currentPresetResult?.enhancedUrl
      ? currentPresetResult.enhancedUrl
      : src;

  const applyFallbackFilter =
    qualityMode !== 'original' && currentPresetResult && !currentPresetResult.usedPixelEnhancement;

  const handleZoomStep = (delta: number) => {
    setZoom((prev) => {
      const next = Math.max(1, Math.min(3, +(prev + delta).toFixed(2)));
      if (next <= 1.01) {
        setPan({ x: 0, y: 0 });
        return 1;
      }
      return next;
    });
  };

  const handleResetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const handleImageDoubleClick = () => {
    if (zoom > 1.05) {
      handleResetView();
    } else {
      setZoom(2);
      setPan({ x: 0, y: 0 });
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const now = Date.now();
    if (e.pointerType === 'touch' && now - lastTapRef.current < 280) {
      handleImageDoubleClick();
      lastTapRef.current = 0;
      return;
    }
    lastTapRef.current = now;

    if (zoom <= 1.01) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragStartRef.current = {
      pointerX: e.clientX,
      pointerY: e.clientY,
      startPanX: pan.x,
      startPanY: pan.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.pointerX;
    const dy = e.clientY - dragStartRef.current.pointerY;
    setPan({
      x: dragStartRef.current.startPanX + dx,
      y: dragStartRef.current.startPanY + dy,
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isDragging) {
      setIsDragging(false);
      dragStartRef.current = null;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
  };

  const safeDownloadName = `${(memberName || 'portrait').replace(/[^\p{L}\p{N}_-]+/gu, '_')}${
    qualityMode === 'original' ? '' : `_${qualityMode}_HD`
  }.jpg`;

  const origDimLabel =
    currentPresetResult && currentPresetResult.originalWidth > 0
      ? `${fmt(currentPresetResult.originalWidth)}×${fmt(currentPresetResult.originalHeight)}`
      : '';

  const showEnhancedMeta = qualityMode !== 'original';

  return createPortal(
    <div
      className="print-hide fixed inset-0 z-[2200] bg-stone-950/92 backdrop-blur-md flex flex-col justify-between select-none animate-in fade-in duration-150"
      dir={dir}
      role="dialog"
      aria-modal="true"
      aria-label={memberName}
      id="portrait-lightbox-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      {/* Top Archival Bar — Unboxed Metadata + High-Contrast Close */}
      <div
        className="w-full px-4 sm:px-6 pt-3 pb-2.5 flex items-center justify-between gap-3 border-b border-white/10 bg-gradient-to-b from-black/55 to-transparent shrink-0"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="min-w-0 flex-1">
          <h3 className="text-base sm:text-lg font-black text-white tracking-tight truncate">
            {memberName}
          </h3>
          <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 text-[11px] sm:text-xs font-medium text-stone-300 mt-0.5">
            {subtitle && (
              <>
                <span className="truncate max-w-[45vw] sm:max-w-xs">{subtitle}</span>
                <span aria-hidden="true" className="text-amber-400/70">·</span>
              </>
            )}
            <span className={isDeceased ? 'text-stone-300' : 'text-emerald-300'}>
              {isDeceased
                ? tr('درگذشته', 'متوفى', 'Deceased')
                : tr('در قید حیات', 'على قيد الحياة', 'Living')}
            </span>
            {origDimLabel && (
              <>
                <span aria-hidden="true" className="text-amber-400/70">·</span>
                <span className="text-amber-200/90 tabular-nums" dir="ltr">
                  {currentPresetResult &&
                  currentPresetResult.enhancedWidth > currentPresetResult.originalWidth &&
                  showEnhancedMeta
                    ? `${fmt(currentPresetResult.originalWidth)}×${fmt(currentPresetResult.originalHeight)} → ${fmt(currentPresetResult.enhancedWidth)}×${fmt(currentPresetResult.enhancedHeight)}`
                    : origDimLabel}
                </span>
              </>
            )}
            {showEnhancedMeta && (currentPresetResult?.usedPixelEnhancement || applyFallbackFilter) && (
              <>
                <span aria-hidden="true" className="text-amber-400/70">·</span>
                <span className="text-amber-300 font-bold">
                  {tr('ارتقای وضوح و جزئیات طبیعی', 'تحسين الوضوح الطبيعي', 'Natural Clarity Upscale')}
                </span>
              </>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/15 transition-colors cursor-pointer shrink-0"
          title={tr('بستن تصویر (Esc)', 'إغلاق الصورة (Esc)', 'Close portrait (Esc)')}
          id="btn-close-portrait-lightbox"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Main Unobstructed Portrait Canvas */}
      <div
        className="flex-1 w-full min-h-0 flex items-center justify-center p-3 sm:p-6 overflow-hidden relative"
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            onClose();
          }
        }}
      >
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onDoubleClick={handleImageDoubleClick}
          className={`relative flex items-center justify-center rounded-2xl overflow-hidden shadow-[0_24px_70px_rgba(0,0,0,0.75)] ring-1 ring-amber-300/25 bg-stone-900/70 touch-none ${
            zoom > 1.01 ? (isDragging ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-zoom-in'
          }`}
          style={{
            minWidth: 'min(82vw, 360px)',
            minHeight: 'min(48vh, 360px)',
            maxWidth: '92vw',
            maxHeight: '72vh',
          }}
        >
          <img
            src={activeSrc}
            alt={memberName}
            referrerPolicy="no-referrer"
            draggable={false}
            className="w-auto h-auto max-w-[92vw] max-h-[72vh] object-contain transition-transform duration-200 ease-out"
            style={{
              minWidth: 'min(76vw, 360px)',
              minHeight: 'min(46vh, 360px)',
              transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
              filter: applyFallbackFilter
                ? 'contrast(1.08) saturate(1.03) brightness(1.02)'
                : undefined,
              imageRendering: 'auto',
            }}
          />

          {isEnhancing && (
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-xl bg-black/80 border border-amber-400/35 text-amber-200 text-[11px] font-bold flex items-center gap-1.5 backdrop-blur-sm pointer-events-none whitespace-nowrap">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-300" />
              <span>{tr('در حال شفاف‌سازی چهره و بازسازی جزئیات طبیعی...', 'جاري تحسين ملامح الصورة بشكل طبيعي...', 'Restoring crisp natural detail...')}</span>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Action Bar — Quality Modes + Zoom + Restore + Download */}
      <div
        className="w-full px-3 sm:px-6 pb-4 pt-2.5 flex items-center justify-center border-t border-white/10 bg-gradient-to-t from-black/70 to-transparent shrink-0"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-center flex-wrap gap-2">
          {/* 2-Step Natural Clarity Mode Selector */}
          <div
            className="flex items-center bg-white/10 border border-white/15 rounded-xl p-0.5"
            role="group"
            aria-label={tr('حالت کیفیت تصویر', 'وضع جودة الصورة', 'Portrait Quality Mode')}
          >
            <button
              type="button"
              onClick={() => setQualityMode('original')}
              className={`min-h-[38px] px-3 sm:px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                qualityMode === 'original'
                  ? 'bg-white text-stone-950 shadow-sm'
                  : 'text-stone-200 hover:bg-white/10'
              }`}
              id="btn-portrait-mode-original"
            >
              <Eye className="w-3.5 h-3.5 shrink-0" />
              <span>{tr('خام اصلی', 'الأصلية', 'Original')}</span>
            </button>

            <button
              type="button"
              onClick={() => setQualityMode('natural')}
              className={`min-h-[38px] px-3 sm:px-3.5 py-1.5 rounded-lg text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                qualityMode === 'natural'
                  ? 'bg-amber-500 text-stone-950 shadow-sm'
                  : 'text-stone-200 hover:bg-white/10'
              }`}
              id="btn-portrait-mode-natural"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>{tr('وضوح طبیعی', 'وضوح طبيعي', 'Natural HD')}</span>
            </button>
          </div>

          {/* Zoom Controls */}
          <div className="flex items-center bg-white/10 border border-white/15 rounded-xl overflow-hidden">
            <button
              type="button"
              onClick={() => handleZoomStep(-0.35)}
              disabled={zoom <= 1.01}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center text-white hover:bg-white/15 disabled:opacity-40 transition-colors cursor-pointer"
              title={tr('کوچک‌نمایی', 'تصغير', 'Zoom Out')}
              id="btn-portrait-zoom-out"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleResetView}
              className="min-h-[40px] px-2.5 text-xs font-black text-amber-200 hover:bg-white/10 transition-colors cursor-pointer tabular-nums whitespace-nowrap"
              title={tr('بازگشت به اندازه استاندارد', 'إعادة ضبط التكبير', 'Reset Zoom')}
              id="btn-portrait-zoom-reset"
            >
              {zoom > 1.01 ? (
                <span>{fmt(Math.round(zoom * 100))}%</span>
              ) : (
                <span className="inline-flex items-center gap-1">
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{fmt(100)}%</span>
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => handleZoomStep(0.35)}
              disabled={zoom >= 3}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center text-white hover:bg-white/15 disabled:opacity-40 transition-colors cursor-pointer"
              title={tr('بزرگ‌نمایی چهره', 'تكبير الوجه', 'Zoom In')}
              id="btn-portrait-zoom-in"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
          </div>

          {/* Optional Photo Restoration Studio Shortcut */}
          {onOpenPhotoRestoration && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenPhotoRestoration();
              }}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-amber-200 border border-amber-400/35 text-xs font-black flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              id="btn-portrait-open-restoration"
            >
              <Wand2 className="w-4 h-4 shrink-0" />
              <span>{tr('ترمیم و رنگی‌سازی', 'الترميم والتلوين', 'Restore & Colorize')}</span>
            </button>
          )}

          {/* Download Upscaled/Clear Photo */}
          <a
            href={activeSrc}
            download={safeDownloadName}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#1B4332] hover:bg-[#235741] text-white border border-emerald-400/40 text-xs font-black flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shadow-md"
            title={tr('ذخیره عکس با کیفیت شفاف', 'حفظ الصورة المحسنة', 'Download clear portrait')}
            id="btn-portrait-download"
          >
            <Download className="w-4 h-4 text-amber-300 shrink-0" />
            <span>{tr('دانلود عکس', 'تنزيل الصورة', 'Download')}</span>
          </a>
        </div>
      </div>
    </div>,
    document.body
  );
}
