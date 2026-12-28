/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf';
import pdfWorkerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.js?url';
import {
  ZoomIn,
  ZoomOut,
  RotateCcw,
  ChevronUp,
  ChevronDown,
  FileText,
  ExternalLink,
  Download,
  Loader2,
} from 'lucide-react';
import { useLanguage } from '../utils/i18n';
import { formatLocalizedDigits } from '../utils/nameTransliteration';
import { dataUrlToBytes, normalizeExternalPdfEmbedUrl } from '../utils/cemeteryMapStorage';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfCanvasViewerProps {
  url: string;
  fileName?: string;
  onOpenNewTab?: () => void;
  onDownload?: () => void;
  minHeightClassName?: string;
}

export default function PdfCanvasViewer({
  url,
  fileName,
  onOpenNewTab,
  onDownload,
  minHeightClassName = 'min-h-[360px]',
}: PdfCanvasViewerProps) {
  const { language, tr } = useLanguage();
  const fmtDigits = (v: string | number) => formatLocalizedDigits(v, language);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const canvasRefs = useRef<(HTMLCanvasElement | null)[]>([]);
  const pdfDocRef = useRef<any>(null);

  const [numPages, setNumPages] = useState<number>(0);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [zoom, setZoom] = useState<number>(1);
  const [containerWidth, setContainerWidth] = useState<number>(680);
  const [loading, setLoading] = useState<boolean>(true);
  const [rendering, setRendering] = useState<boolean>(false);
  const [renderMode, setRenderMode] = useState<'canvas' | 'iframe_fallback' | 'error'>('canvas');
  const [errorDetail, setErrorDetail] = useState<string>('');

  // Observe container width so 100% zoom always fits crisp inside modal on mobile & desktop
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const updateWidth = () => {
      const w = Math.max(260, el.clientWidth - 24);
      setContainerWidth((prev) => (Math.abs(prev - w) > 8 ? w : prev));
    };
    updateWidth();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateWidth);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, []);

  // Load PDF document from data URL, blob URL, or web URL
  useEffect(() => {
    let cancelled = false;
    let loadingTask: any = null;

    const loadDoc = async () => {
      setLoading(true);
      setErrorDetail('');
      setRenderMode('canvas');
      setNumPages(0);
      setCurrentPage(1);

      if (pdfDocRef.current) {
        try {
          await pdfDocRef.current.destroy();
        } catch {}
        pdfDocRef.current = null;
      }

      if (!url) {
        setLoading(false);
        setRenderMode('error');
        return;
      }

      try {
        let docSource: any = null;

        if (url.startsWith('data:')) {
          const decoded = dataUrlToBytes(url);
          if (!decoded || decoded.bytes.byteLength === 0) {
            throw new Error('Invalid base64 PDF payload');
          }
          docSource = { data: decoded.bytes };
        } else if (url.startsWith('blob:')) {
          const resp = await fetch(url);
          const buf = await resp.arrayBuffer();
          docSource = { data: new Uint8Array(buf) };
        } else {
          // External HTTP(S) URL: try fetching bytes first; if blocked by CORS, switch smoothly to iframe fallback
          try {
            const resp = await fetch(url, { mode: 'cors' });
            if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
            const buf = await resp.arrayBuffer();
            docSource = { data: new Uint8Array(buf) };
          } catch {
            // Try direct PDF.js URL loader in case range requests work, otherwise catch drops into iframe fallback
            docSource = { url };
          }
        }

        loadingTask = pdfjsLib.getDocument(docSource);
        const doc = await loadingTask.promise;

        if (cancelled) {
          try {
            await doc.destroy();
          } catch {}
          return;
        }

        pdfDocRef.current = doc;
        canvasRefs.current = new Array(doc.numPages).fill(null);
        setNumPages(doc.numPages);
        setLoading(false);
      } catch (err: any) {
        if (cancelled) return;
        console.warn('[PdfCanvasViewer] PDF.js load notice:', err);
        // For external http(s) URLs blocked by CORS, render iframe fallback cleanly
        if (url.startsWith('http://') || url.startsWith('https://')) {
          setRenderMode('iframe_fallback');
        } else {
          setRenderMode('error');
          setErrorDetail(err?.message || 'PDF load error');
        }
        setLoading(false);
      }
    };

    loadDoc();

    return () => {
      cancelled = true;
      if (loadingTask) {
        try {
          loadingTask.destroy();
        } catch {}
      }
      if (pdfDocRef.current) {
        try {
          pdfDocRef.current.destroy();
        } catch {}
        pdfDocRef.current = null;
      }
    };
  }, [url]);

  // Render pages sequentially onto canvases whenever doc, numPages, zoom, or containerWidth changes
  useEffect(() => {
    const doc = pdfDocRef.current;
    if (!doc || numPages <= 0 || renderMode !== 'canvas') return;

    let cancelled = false;
    const renderTasks: any[] = [];

    const renderAllPages = async () => {
      setRendering(true);
      try {
        const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
        for (let pageNo = 1; pageNo <= numPages; pageNo++) {
          if (cancelled) break;
          const canvas = canvasRefs.current[pageNo - 1];
          if (!canvas) continue;

          const page = await doc.getPage(pageNo);
          if (cancelled) break;

          const unscaledViewport = page.getViewport({ scale: 1 });
          const fitScale = Math.max(0.35, Math.min(3.5, (containerWidth / unscaledViewport.width) * zoom));
          const viewport = page.getViewport({ scale: fitScale });

          canvas.width = Math.max(1, Math.floor(viewport.width * dpr));
          canvas.height = Math.max(1, Math.floor(viewport.height * dpr));
          canvas.style.width = `${Math.floor(viewport.width)}px`;
          canvas.style.height = `${Math.floor(viewport.height)}px`;

          const ctx = canvas.getContext('2d');
          if (!ctx) continue;

          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, viewport.width, viewport.height);

          const task = page.render({
            canvasContext: ctx,
            viewport,
          });
          renderTasks.push(task);
          await task.promise;
        }
      } catch (err: any) {
        if (!cancelled && err?.name !== 'RenderingCancelledException') {
          console.warn('[PdfCanvasViewer] Page render notice:', err);
        }
      } finally {
        if (!cancelled) setRendering(false);
      }
    };

    renderAllPages();

    return () => {
      cancelled = true;
      renderTasks.forEach((t) => {
        try {
          t.cancel();
        } catch {}
      });
    };
  }, [numPages, zoom, containerWidth, renderMode]);

  const scrollToPage = (pageNum: number) => {
    const clamped = Math.max(1, Math.min(numPages, pageNum));
    setCurrentPage(clamped);
    const canvas = canvasRefs.current[clamped - 1];
    if (canvas) {
      canvas.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  if (renderMode === 'iframe_fallback') {
    const embedSrc = normalizeExternalPdfEmbedUrl(url);
    return (
      <div className={`w-full h-full flex flex-col bg-slate-900 rounded-b-2xl overflow-hidden ${minHeightClassName}`}>
        <div className="px-3 py-1.5 bg-amber-950/70 border-b border-amber-500/30 text-[11px] text-amber-200 flex items-center justify-between gap-2 flex-wrap shrink-0">
          <span>
            {tr(
              'در صورت مسدود بودن نمایش داخلی توسط سایت میزبان، از دکمه «مشاهده در تب جدید» یا «دانلود» استفاده کنید.',
              'إذا حظر المضيف العرض المضمّن، استخدم زر الفتح في تبويب جديد أو التنزيل.',
              'If the remote host blocks embedding, use Open Full View or Download.'
            )}
          </span>
          {onOpenNewTab && (
            <button
              type="button"
              onClick={onOpenNewTab}
              className="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-lg text-[10px] inline-flex items-center gap-1 cursor-pointer shrink-0"
            >
              <ExternalLink className="w-3 h-3" />
              <span>{tr('باز کردن در تب جدید', 'فتح في تبويب جديد', 'Open in New Tab')}</span>
            </button>
          )}
        </div>
        <iframe
          src={embedSrc}
          title={fileName || tr('نقشه رسمی آرامستان کاریان (PDF)', 'خريطة مقبرة كاريان الرسمية (PDF)', 'Karyan Cemetery Map (PDF)')}
          className="w-full flex-1 min-h-[360px] border-0 bg-white"
        />
      </div>
    );
  }

  if (renderMode === 'error') {
    return (
      <div className={`w-full h-full flex flex-col items-center justify-center p-6 text-center bg-slate-900 text-slate-200 space-y-3 ${minHeightClassName}`}>
        <FileText className="w-12 h-12 text-rose-400 mx-auto" />
        <h5 className="text-sm font-black text-white">
          {tr('امکان نمایش پیش‌نمایش داخلی این فایل PDF وجود ندارد', 'تعذّر عرض معاينة PDF المضمنة لهذا الملف', 'Unable to preview this PDF inline')}
        </h5>
        <p className="text-xs text-slate-400 max-w-sm leading-relaxed">
          {tr(
            'می‌توانید سند نقشه آرامستان را با یکی از دکمه‌های زیر در تب جدید باز کرده یا دانلود نمایید.',
            'يمكنك فتح مستند الخريطة في علامة تبويب جديدة أو تنزيله عبر الأزرار أدناه.',
            'You can open this PDF in a new browser tab or download it directly.'
          )}
        </p>
        {errorDetail && (
          <div className="text-[10px] text-slate-500 font-mono" dir="ltr">
            {errorDetail}
          </div>
        )}
        <div className="flex items-center justify-center gap-2 flex-wrap pt-1">
          {onOpenNewTab && (
            <button
              type="button"
              onClick={onOpenNewTab}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black rounded-xl inline-flex items-center gap-1.5 shadow-md cursor-pointer"
            >
              <ExternalLink className="w-4 h-4" />
              <span>{tr('مشاهده بزرگ در تب جدید', 'فتح في تبويب جديد', 'Open in New Tab')}</span>
            </button>
          )}
          {onDownload && (
            <button
              type="button"
              onClick={onDownload}
              className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-black rounded-xl inline-flex items-center gap-1.5 shadow-md cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>{tr('دانلود PDF', 'تنزيل PDF', 'Download PDF')}</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={`w-full h-full flex flex-col bg-slate-900 overflow-hidden relative ${minHeightClassName}`}>
      {/* Zoom & Page Control Bar */}
      <div className="px-2.5 py-1.5 bg-slate-950/90 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0 flex-wrap text-xs">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.2).toFixed(2)))}
            title={tr('کوچک‌نمایی', 'تصغير', 'Zoom Out')}
            className="p-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded-lg cursor-pointer transition-colors"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="px-2 py-0.5 bg-slate-800/80 text-amber-300 rounded-lg text-[11px] font-black min-w-[46px] text-center">
            {fmtDigits(Math.round(zoom * 100))}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(3.2, +(z + 0.25).toFixed(2)))}
            title={tr('بزرگ‌نمایی', 'تكبير', 'Zoom In')}
            className="p-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded-lg cursor-pointer transition-colors"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          {zoom !== 1 && (
            <button
              type="button"
              onClick={() => setZoom(1)}
              title={tr('تناسب با عرض صفحه', 'ملاءمة عرض الصفحة', 'Fit Width')}
              className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {rendering && (
            <span className="text-[10px] text-emerald-300 flex items-center gap-1 font-bold">
              <Loader2 className="w-3 h-3 animate-spin" />
              <span>{tr('در حال رسم...', 'جارٍ الرسم...', 'Rendering...')}</span>
            </span>
          )}
          {numPages > 0 && (
            <div className="flex items-center gap-1 bg-slate-800 px-2 py-1 rounded-lg text-[11px] text-slate-200 font-bold">
              {numPages > 1 && (
                <button
                  type="button"
                  onClick={() => scrollToPage(currentPage - 1)}
                  disabled={currentPage <= 1}
                  className="p-0.5 hover:text-amber-300 disabled:opacity-35 cursor-pointer"
                  title={tr('صفحه قبل', 'الصفحة السابقة', 'Previous Page')}
                >
                  <ChevronUp className="w-3.5 h-3.5" />
                </button>
              )}
              <span>
                {numPages > 1
                  ? tr(`صفحه ${fmtDigits(currentPage)} از ${fmtDigits(numPages)}`, `صفحة ${fmtDigits(currentPage)} من ${fmtDigits(numPages)}`, `Page ${currentPage} / ${numPages}`)
                  : tr('۱ صفحه', 'صفحة ١', '1 Page')}
              </span>
              {numPages > 1 && (
                <button
                  type="button"
                  onClick={() => scrollToPage(currentPage + 1)}
                  disabled={currentPage >= numPages}
                  className="p-0.5 hover:text-amber-300 disabled:opacity-35 cursor-pointer"
                  title={tr('صفحه بعد', 'الصفحة التالية', 'Next Page')}
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Scrollable High-DPI PDF Pages Container */}
      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-auto overscroll-contain p-3 bg-slate-900 flex flex-col items-center gap-3 touch-pan-x touch-pan-y"
        onScroll={() => {
          const el = scrollContainerRef.current;
          if (!el || numPages <= 1) return;
          const scrollMid = el.scrollTop + el.clientHeight * 0.35;
          for (let i = 0; i < numPages; i++) {
            const c = canvasRefs.current[i];
            if (!c) continue;
            const top = c.offsetTop;
            const bottom = top + c.offsetHeight;
            if (scrollMid >= top && scrollMid <= bottom) {
              if (currentPage !== i + 1) setCurrentPage(i + 1);
              break;
            }
          }
        }}
      >
        {loading ? (
          <div className="my-auto flex flex-col items-center justify-center gap-2.5 text-slate-300 py-10">
            <Loader2 className="w-8 h-8 animate-spin text-amber-400" />
            <span className="text-xs font-bold">
              {tr('در حال آماده‌سازی و نمایش سند PDF...', 'جارٍ تجهيز وعرض مستند PDF...', 'Loading & rendering PDF map...')}
            </span>
          </div>
        ) : (
          Array.from({ length: numPages }, (_, idx) => (
            <div key={`pdf_page_${idx + 1}`} className="flex flex-col items-center gap-1 shrink-0">
              {numPages > 1 && (
                <span className="text-[10px] font-bold text-slate-400">
                  {tr(`صفحه ${fmtDigits(idx + 1)}`, `صفحة ${fmtDigits(idx + 1)}`, `Page ${idx + 1}`)}
                </span>
              )}
              <canvas
                ref={(el) => {
                  canvasRefs.current[idx] = el;
                }}
                className="rounded-lg shadow-2xl border border-slate-700/80 bg-white block"
              />
            </div>
          ))
        )}
      </div>
    </div>
  );
}
