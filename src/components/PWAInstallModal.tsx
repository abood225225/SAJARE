/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { 
  X, 
  Smartphone, 
  Monitor, 
  Download, 
  CheckCircle2, 
  Share, 
  PlusSquare, 
  MoreVertical, 
  Sparkles,
  ExternalLink,
  Laptop
} from 'lucide-react';
import {
  subscribeInstallPrompt,
  promptPWAInstall,
  isInstallPromptReady,
  waitForInstallPrompt,
  getPWADiagnostics,
  bypassRestrictionsAndTriggerInstall,
  isRunningInIframe,
  BeforeInstallPromptEvent,
} from '../sw-register';
import { useLanguage } from '../utils/i18n';
import { formatLocalizedDigits } from '../utils/nameTransliteration';

interface PWAInstallModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function PWAInstallModal({ isOpen, onClose }: PWAInstallModalProps) {
  const { language, dir, isRtl, tr } = useLanguage();
  const fmt = (val: string | number) => formatLocalizedDigits(String(val), language);

  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [activeDeviceTab, setActiveDeviceTab] = useState<'android' | 'ios' | 'desktop'>('android');
  const [installSuccess, setInstallSuccess] = useState(false);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = subscribeInstallPrompt((prompt) => {
      setInstallPrompt(prompt);
    });

    // Check if running as standalone PWA
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as any).standalone === true;
    if (isStandalone) {
      setIsInstalled(true);
    }

    return () => unsubscribe();
  }, []);

  if (!isOpen) return null;

  const handleInstallClick = async () => {
    setInfoMessage(null);
    console.log('[PWA Modal] Install button clicked inside modal.');

    let ready = isInstallPromptReady();
    if (!ready) {
      setInfoMessage(
        tr(
          'در حال بررسی وضعیت مرورگر و سرویس ورکر...',
          'جارٍ التحقق من حالة المتصفح ومشغل التطبيق...',
          'Checking browser status and Service Worker...'
        )
      );
      ready = await waitForInstallPrompt(1000);
    }

    const diag = getPWADiagnostics(language);
    console.log('[PWA Modal Diagnostics]', diag);

    if (ready) {
      const accepted = await promptPWAInstall();
      if (accepted) {
        setInstallSuccess(true);
        setInfoMessage(null);
      } else {
        setInfoMessage(
          tr(
            'فرآیند نصب توسط کاربر لغو شد یا مرورگر اجازه نداد.',
            'تم إلغاء عملية التثبيت أو لم يسمح المتصفح بذلك.',
            'Installation was cancelled or blocked by the browser.'
          )
        );
      }
    } else {
      if (diag.isIOS) {
        setActiveDeviceTab('ios');
        setInfoMessage(diag.technicalReason);
      } else if (diag.isInIframe) {
        setInfoMessage(
          tr(
            'برنامه در محیط پیش‌نمایش است. می‌توانید طبق راهنمای تصویری زیر برنامه را مستقیم نصب کنید.',
            'التطبيق يعمل في وضع المعاينة. يمكنك اتباع الدليل أدناه لتثبيته مباشرة.',
            'The app is running inside a preview frame. Please follow the step-by-step instructions below to install.'
          )
        );
      } else {
        setInfoMessage(
          tr(
            'در صورت عدم نمایش، از راهنمای زیر استفاده کنید.',
            'إذا لم يظهر الإشعار، يُرجى اتباع الدليل أدناه.',
            'If the prompt does not appear automatically, please follow the guide below.'
          )
        );
      }
    }
  };

  return (
    <div
      dir={dir}
      className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200"
      id="pwa-install-modal-overlay"
    >
      <div
        className={`bg-white border border-natural-border rounded-3xl shadow-2xl max-w-lg w-full flex flex-col overflow-hidden animate-in zoom-in-95 duration-200 ${
          isRtl ? 'text-right' : 'text-left'
        } max-h-[90vh]`}
        id="pwa-install-modal"
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-emerald-800 via-teal-800 to-emerald-950 p-5 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-white/10 backdrop-blur-md flex items-center justify-center border border-white/20 shadow-inner">
              <Download className="w-5 h-5 text-emerald-300" />
            </div>
            <div>
              <h3 className="text-base font-black text-amber-200">
                {tr('نصب اپلیکیشن شجره‌نامه', 'تثبيت تطبيق شجرة العائلة', 'Install Family Tree App')}
              </h3>
              <p className="text-[11px] text-emerald-100/90 font-bold">
                {tr(
                  'نسخه موبایل (اندروید/آیفون) و کامپیوتر (ویندوز/مک)',
                  'نسخة الهاتف (أندرويد/آيفون) والحاسوب (ويندوز/ماك)',
                  'Mobile (Android / iOS) & Desktop (Windows / macOS)'
                )}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-white/10 rounded-xl transition-colors cursor-pointer text-white/80 hover:text-white"
            title={tr('بستن', 'إغلاق', 'Close')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {/* Always Visible Direct Install Card */}
          {!isInstalled && !installSuccess && (
            <div className="bg-gradient-to-br from-emerald-50 via-teal-50/60 to-emerald-100/50 border-2 border-emerald-500/80 p-4 rounded-2xl space-y-3 text-center shadow-xs">
              <div className="flex items-center justify-center gap-2 text-emerald-950 font-black text-xs sm:text-sm">
                <Sparkles className="w-4.5 h-4.5 text-emerald-600 animate-pulse shrink-0" />
                <span>
                  {tr(
                    'دکمه نصب خودکار اپلیکیشن (موبایل و کامپیوتر)',
                    'زر التثبيت التلقائي للتطبيق (الهاتف والحاسوب)',
                    'One-Tap App Installation (Mobile & Desktop)'
                  )}
                </span>
              </div>
              <p className="text-[11px] text-emerald-900/90 font-bold leading-relaxed max-w-sm mx-auto">
                {tr(
                  'با کلیک روی دکمه زیر، برنامه به صورت مستقیم و خودکار روی صفحه اصلی گوشی (اندروید/آیفون) یا دسکتاپ کامپیوتر شما قرار می‌گیرد.',
                  'انقر على الزر أدناه لتثبيت التطبيق مباشرة على الشاشة الرئيسية لهاتفك أو سطح مكتب الحاسوب.',
                  'Click the button below to add this app directly to your phone home screen or desktop.'
                )}
              </p>

              <button
                type="button"
                onClick={handleInstallClick}
                className="w-full py-3.5 px-4 bg-gradient-to-r from-emerald-700 via-teal-700 to-emerald-800 hover:from-emerald-800 hover:to-teal-800 text-amber-200 hover:text-white font-black text-xs sm:text-sm rounded-xl shadow-md active:scale-98 transition-all flex items-center justify-center gap-2.5 cursor-pointer border border-emerald-600/60"
                id="btn-pwa-modal-auto-install"
              >
                <Download className="w-4 h-4 text-amber-300 shrink-0 animate-bounce" />
                <span>
                  {tr(
                    'نصب خودکار برنامه روی دستگاه',
                    'تثبيت التطبيق تلقائياً على الجهاز',
                    'Install App on This Device'
                  )}
                </span>
              </button>

              {isRunningInIframe() && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => bypassRestrictionsAndTriggerInstall()}
                    className="inline-flex items-center gap-1.5 text-[11px] font-black text-emerald-800 hover:text-emerald-950 underline underline-offset-4 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>
                      {tr(
                        'رفع محدودیت پیش‌نمایش و اجرای مستقیم نصب مرورگر',
                        'تجاوز قيود المعاينة وتفعيل التثبيت المباشر من المتصفح',
                        'Bypass preview frame restriction & trigger browser install'
                      )}
                    </span>
                  </button>
                </div>
              )}
            </div>
          )}

          {infoMessage && (
            <div className="bg-amber-50 border border-amber-300 p-3 rounded-2xl text-center text-xs font-bold text-amber-950 animate-in fade-in">
              {infoMessage}
            </div>
          )}

          {installSuccess && (
            <div className="bg-emerald-100 border border-emerald-400 p-4 rounded-2xl text-center space-y-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-700 mx-auto" />
              <p className="text-xs font-black text-emerald-950">
                {tr(
                  'برنامه با موفقیت نصب شد! می‌توانید آیکون آن را در صفحه اصلی گوشی یا دسکتاپ مشاهده کنید.',
                  'تم تثبيت التطبيق بنجاح! يمكنك الآن العثور على أيقونته في الشاشة الرئيسية أو سطح المكتب.',
                  'App installed successfully! You can now open it from your home screen or desktop.'
                )}
              </p>
            </div>
          )}

          {isInstalled && (
            <div className="bg-blue-50 border border-blue-200 p-4 rounded-2xl text-center space-y-1">
              <CheckCircle2 className="w-6 h-6 text-blue-600 mx-auto" />
              <p className="text-xs font-black text-blue-900">
                {tr(
                  'شما هم‌اکنون در حال استفاده از نسخه نصب‌شده (PWA) اپلیکیشن شجره‌نامه هستید.',
                  'أنت تستخدم الآن النسخة المثبتة (PWA) من تطبيق شجرة العائلة.',
                  'You are already running the installed (PWA) version of the Family Tree app.'
                )}
              </p>
            </div>
          )}

          {/* Device Tabs Selector */}
          <div className="space-y-3">
            <h4 className="text-xs font-black text-natural-dark border-b border-natural-border pb-2 flex items-center gap-1.5">
              <span>
                {tr(
                  'راهنمای افزودن آیکون به صفحه اصلی (تمام دستگاه‌ها):',
                  'دليل إضافة الأيقونة إلى الشاشة الرئيسية (لجميع الأجهزة):',
                  'Manual Installation Guide (All Devices):'
                )}
              </span>
            </h4>

            <div className="grid grid-cols-3 gap-1.5 bg-natural-footer/50 p-1.5 rounded-2xl border border-natural-border">
              <button
                type="button"
                onClick={() => setActiveDeviceTab('android')}
                className={`py-2 px-3 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  activeDeviceTab === 'android'
                    ? 'bg-primary text-white shadow-xs'
                    : 'text-natural-sub hover:text-natural-dark'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>{tr('اندروید', 'أندرويد', 'Android')}</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveDeviceTab('ios')}
                className={`py-2 px-3 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  activeDeviceTab === 'ios'
                    ? 'bg-primary text-white shadow-xs'
                    : 'text-natural-sub hover:text-natural-dark'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5 text-amber-300" />
                <span>{tr('آیفون (iOS)', 'آيفون (iOS)', 'iPhone (iOS)')}</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveDeviceTab('desktop')}
                className={`py-2 px-3 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  activeDeviceTab === 'desktop'
                    ? 'bg-primary text-white shadow-xs'
                    : 'text-natural-sub hover:text-natural-dark'
                }`}
              >
                <Laptop className="w-3.5 h-3.5" />
                <span>{tr('کامپیوتر', 'الحاسوب', 'Desktop')}</span>
              </button>
            </div>

            {/* Android Guide */}
            {activeDeviceTab === 'android' && (
              <div className="bg-white border border-natural-border rounded-2xl p-4 space-y-3 text-xs text-natural-dark">
                <div className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 font-black text-[11px] flex items-center justify-center shrink-0">
                    {fmt(1)}
                  </span>
                  <p className="pt-0.5">
                    {tr(
                      'در مرورگر Chrome یا سامسونگ، روی دکمه منوی سه نقطه (⋮) در بالا یا پایین کلیک کنید.',
                      'في متصفح Chrome أو Samsung Internet، اضغط على قائمة النقاط الثلاث (⋮) في الأعلى أو الأسفل.',
                      'In Chrome or Samsung Internet, tap the three-dot menu (⋮) in the top or bottom bar.'
                    )}
                  </p>
                </div>
                <div className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 font-black text-[11px] flex items-center justify-center shrink-0">
                    {fmt(2)}
                  </span>
                  <p className="pt-0.5">
                    {tr(
                      'گزینه «افزودن به صفحه اصلی» (Add to Home screen) یا «نصب برنامه» (Install app) را انتخاب کنید.',
                      'اختر "الإضافة إلى الشاشة الرئيسية" (Add to Home screen) أو "تثبيت التطبيق" (Install app).',
                      'Tap "Add to Home screen" or "Install app".'
                    )}
                  </p>
                </div>
                <div className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 font-black text-[11px] flex items-center justify-center shrink-0">
                    {fmt(3)}
                  </span>
                  <p className="pt-0.5">
                    {tr(
                      'تأیید را بزنید. آیکون برنامه در کنار سایر برنامه‌های گوشی شما قرار خواهد گرفت.',
                      'اضغط على تأكيد/تثبيت لتظهر أيقونة التطبيق على شاشة هاتفك.',
                      'Confirm the prompt to add the app icon to your home screen.'
                    )}
                  </p>
                </div>
              </div>
            )}

            {/* iOS Guide */}
            {activeDeviceTab === 'ios' && (
              <div className="bg-white border border-natural-border rounded-2xl p-4 space-y-3 text-xs text-natural-dark">
                <div className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-amber-100 text-amber-900 font-black text-[11px] flex items-center justify-center shrink-0">
                    {fmt(1)}
                  </span>
                  <p className="pt-0.5">
                    {tr(
                      'این صفحه را حتماً در مرورگر اصلی آیفون Safari (سافاری) باز کنید.',
                      'تأكد من فتح هذه الصفحة في متصفح Safari الرئيسي على آيفون.',
                      'Open this page in Safari on your iPhone or iPad.'
                    )}
                  </p>
                </div>
                <div className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-amber-100 text-amber-900 font-black text-[11px] flex items-center justify-center shrink-0">
                    {fmt(2)}
                  </span>
                  <p className="pt-0.5 flex items-center flex-wrap gap-1">
                    <span>
                      {tr(
                        'روی دکمه اشتراک‌گذاری (Share)',
                        'اضغط على زر المشاركة (Share)',
                        'Tap the Share icon'
                      )}
                    </span>
                    <Share className="w-3.5 h-3.5 inline text-blue-600 mx-0.5" />
                    <span>{tr('در پایین صفحه بزنید.', 'في أسفل الشاشة.', 'at the bottom of Safari.')}</span>
                  </p>
                </div>
                <div className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-amber-100 text-amber-900 font-black text-[11px] flex items-center justify-center shrink-0">
                    {fmt(3)}
                  </span>
                  <p className="pt-0.5 flex items-center flex-wrap gap-1">
                    <span>
                      {tr(
                        'منو را به پایین بکشید و گزینه «Add to Home Screen»',
                        'مرر للأسفل واختر "Add to Home Screen"',
                        'Scroll down and tap "Add to Home Screen"'
                      )}
                    </span>
                    <PlusSquare className="w-3.5 h-3.5 inline text-slate-700 mx-0.5" />
                    <span>{tr('را لمس کنید.', '(إضافة إلى الشاشة الرئيسية).', 'then tap Add.')}</span>
                  </p>
                </div>
              </div>
            )}

            {/* Desktop Guide */}
            {activeDeviceTab === 'desktop' && (
              <div className="bg-white border border-natural-border rounded-2xl p-4 space-y-3 text-xs text-natural-dark">
                <div className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-blue-100 text-blue-900 font-black text-[11px] flex items-center justify-center shrink-0">
                    {fmt(1)}
                  </span>
                  <p className="pt-0.5">
                    {tr(
                      'در مرورگر کروم (Chrome) یا اج (Edge)، به نوار آدرس بالایی مرورگر دقت کنید.',
                      'في متصفح Chrome أو Edge، انظر إلى شريط العنوان العلوي للمتصفح.',
                      'In Chrome or Microsoft Edge, check the top address bar.'
                    )}
                  </p>
                </div>
                <div className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-blue-100 text-blue-900 font-black text-[11px] flex items-center justify-center shrink-0">
                    {fmt(2)}
                  </span>
                  <p className="pt-0.5">
                    {tr(
                      'روی آیکون کوچک نصب برنامه (⊕) در سمت راست نوار آدرس کلیک کنید.',
                      'انقر على أيقونة التثبيت (⊕) في نهاية شريط العنوان.',
                      'Click the small Install app (⊕) icon inside the address bar.'
                    )}
                  </p>
                </div>
                <div className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-blue-100 text-blue-900 font-black text-[11px] flex items-center justify-center shrink-0">
                    {fmt(3)}
                  </span>
                  <p className="pt-0.5">
                    {tr(
                      'روی Install کلیک کنید تا برنامه به صورت نرم‌افزار مستقل ویندوز/مک اجرا گردد.',
                      'اضغط على Install لتشغيل الشجرة كتطبيق مستقل على حاسوبك.',
                      'Click Install to launch the family tree as a standalone desktop app.'
                    )}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-natural-border bg-natural-footer/40 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 bg-primary hover:bg-primary-hover text-white text-xs font-black rounded-xl shadow-xs transition-all cursor-pointer"
          >
            {tr('متوجه شدم / بستن', 'فهمت / إغلاق', 'Got It / Close')}
          </button>
        </div>
      </div>
    </div>
  );
}
