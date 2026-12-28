/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw, Home, Copy, Check } from 'lucide-react';
import { AppLanguage } from '../types';

interface Props {
  children: ReactNode;
  fallbackTitle?: string;
  onReset?: () => void;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
  copied: boolean;
}

function getActiveLanguage(): AppLanguage {
  try {
    const saved = typeof localStorage !== 'undefined' ? localStorage.getItem('shajareh_app_lang') : null;
    if (saved === 'fa' || saved === 'ar' || saved === 'en') return saved;
    const docLang = typeof document !== 'undefined' ? document.documentElement.lang : null;
    if (docLang === 'fa' || docLang === 'ar' || docLang === 'en') return docLang;
  } catch {}
  return 'fa';
}

export default class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
      copied: false,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('ErrorBoundary caught an unhandled error:', error, errorInfo);
    this.setState({ errorInfo });
  }

  handleReload = () => {
    window.location.reload();
  };

  handleReset = () => {
    const errorMsg = String(this.state.error?.message || '');
    const isChunkOrHookMismatch =
      errorMsg.includes('Failed to fetch dynamically imported module') ||
      errorMsg.includes('dynamically imported module') ||
      errorMsg.includes('Importing a module script failed') ||
      errorMsg.includes('error loading dynamically imported module') ||
      errorMsg.includes('Loading chunk') ||
      errorMsg.includes('Invalid hook call') ||
      errorMsg.includes('Cannot read properties of null');

    // If dynamic chunk loading or version mismatch occurred, reload page to get clean fresh modules
    if (isChunkOrHookMismatch) {
      window.location.reload();
      return;
    }

    this.setState({ hasError: false, error: null, errorInfo: null });
    if (this.props.onReset) {
      this.props.onReset();
    }
  };

  handleCopyError = () => {
    const lang = getActiveLanguage();
    const unknownLabel = lang === 'en' ? 'Unknown' : lang === 'ar' ? 'غير معروف' : 'نامشخص';
    const text =
      lang === 'en'
        ? `Family Tree System Error:\nMessage: ${this.state.error?.message || unknownLabel}\nStack: ${
            this.state.error?.stack || ''
          }\nComponent: ${this.state.errorInfo?.componentStack || ''}`
        : lang === 'ar'
        ? `خطأ في نظام شجرة العائلة:\nالرسالة: ${this.state.error?.message || unknownLabel}\nالتتبع: ${
            this.state.error?.stack || ''
          }\nالمكوّن: ${this.state.errorInfo?.componentStack || ''}`
        : `خطای سامانه شجره‌نامه:\nپیام: ${this.state.error?.message || unknownLabel}\nاستک: ${
            this.state.error?.stack || ''
          }\nاطلاعات کامپوننت: ${this.state.errorInfo?.componentStack || ''}`;

    navigator.clipboard
      .writeText(text)
      .then(() => {
        this.setState({ copied: true });
        setTimeout(() => this.setState({ copied: false }), 2500);
      })
      .catch(() => {});
  };

  render() {
    if (this.state.hasError) {
      const lang = getActiveLanguage();
      const dir = lang === 'en' ? 'ltr' : 'rtl';
      const isRtl = dir === 'rtl';
      const tr = (fa: string, ar: string, en: string) => (lang === 'ar' ? ar : lang === 'en' ? en : fa);

      const errorMsg = String(this.state.error?.message || '');
      const isDynamicImportError =
        errorMsg.includes('Failed to fetch dynamically imported module') ||
        errorMsg.includes('dynamically imported module') ||
        errorMsg.includes('Importing a module script failed') ||
        errorMsg.includes('error loading dynamically imported module') ||
        errorMsg.includes('Loading chunk');

      return (
        <div
          dir={dir}
          className={`min-h-[300px] w-full flex items-center justify-center p-6 bg-amber-50/40 ${
            isRtl ? 'text-right' : 'text-left'
          }`}
          id="error-boundary-container"
        >
          <div className="max-w-lg w-full bg-white rounded-2xl border-2 border-rose-200 shadow-xl p-6 text-natural-dark space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-rose-100 border border-rose-300 text-rose-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-black text-rose-950">
                  {isDynamicImportError
                    ? tr(
                        'به‌روزرسانی برنامه یا قطعی لحظه‌ای ارتباط',
                        'تحديث التطبيق أو انقطاع مؤقت في الاتصال',
                        'App Update or Temporary Connection Loss'
                      )
                    : this.props.fallbackTitle ||
                      tr(
                        'بروز خطای موقت در نمایش',
                        'حدث خطأ مؤقت في العرض',
                        'Temporary Display Error'
                      )}
                </h3>
                <p className="text-xs text-natural-sub mt-0.5">
                  {isDynamicImportError
                    ? tr(
                        'فایل جدیدی از سامانه در سرور قرار گرفته یا ارتباط اینترنت لحظه‌ای قطع شده بود.',
                        'تم نشر تحديث جديد للتطبيق أو انقطع الاتصال بالإنترنت مؤقتاً.',
                        'A new version of the app was deployed or your connection dropped briefly.'
                      )
                    : tr(
                        'سامانه از سفید شدن صفحه جلوگیری کرد و داده‌های شما محفوظ هستند.',
                        'منع النظام توقف الصفحة وبياناتك محفوظة بأمان.',
                        'The app prevented a blank screen and your data remains safely preserved.'
                      )}
                </p>
              </div>
            </div>

            <div className="p-3 bg-natural-footer/50 border border-natural-border rounded-xl text-xs text-stone-700 font-mono overflow-x-auto max-h-28 scrollbar-thin">
              {isDynamicImportError
                ? tr(
                    'نیاز به بارگذاری مجدد فایل‌های به‌روز شده نرم‌افزار وجود دارد.',
                    'يرجى إعادة تحميل الصفحة لجلب أحدث ملفات التطبيق.',
                    'Please reload the page to load the updated application bundles.'
                  )
                : this.state.error?.message ||
                  tr(
                    'خطای غیرمنتظره در پردازش اطلاعات رخ داده است.',
                    'حدث خطأ غير متوقع أثناء معالجة البيانات.',
                    'An unexpected error occurred while rendering.'
                  )}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-natural-border/60">
              <button
                type="button"
                onClick={this.handleReload}
                className="px-4 py-2 bg-primary hover:bg-primary-hover text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>
                  {tr(
                    'بارگذاری مجدد و دریافت آخرین نسخه',
                    'إعادة التحميل وجلب أحدث نسخة',
                    'Reload & Get Latest Version'
                  )}
                </span>
              </button>

              {!isDynamicImportError && (
                <button
                  type="button"
                  onClick={this.handleReset}
                  className="px-3.5 py-2 bg-white hover:bg-natural-footer border border-natural-border rounded-xl text-xs font-bold text-natural-dark transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <Home className="w-3.5 h-3.5 text-natural-sub" />
                  <span>{tr('تلاش مجدد و بازگشت', 'المحاولة مجدداً والعودة', 'Try Again & Return')}</span>
                </button>
              )}

              <button
                type="button"
                onClick={this.handleCopyError}
                className={`px-3 py-2 bg-white hover:bg-natural-footer border border-natural-border rounded-xl text-xs text-natural-sub hover:text-natural-dark transition-all flex items-center gap-1 cursor-pointer ${
                  isRtl ? 'mr-auto' : 'ml-auto'
                }`}
                title={tr('کپی متن خطا برای بررسی فنی', 'نسخ تفاصيل الخطأ للدعم الفني', 'Copy error details')}
              >
                {this.state.copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="text-emerald-700 font-bold">
                      {tr('کپی شد', 'تم النسخ', 'Copied')}
                    </span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>{tr('کپی خطا', 'نسخ الخطأ', 'Copy Error')}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
