/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import { getStoredAdminToken } from '../../utils/sectionSecurity';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Globe,
  KeyRound,
  Loader2,
  RefreshCw,
  Save,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { useLanguage } from '../../utils/i18n';
import { formatLocalizedDigits } from '../../utils/nameTransliteration';
import { resolveBackendApiUrl } from '../../utils/platformApi';
import { APP_VERSION } from '../../version';

const DEFAULT_CANONICAL_URL = 'https://mashayekhkarian.ir';
const DEFAULT_SUGGESTED_PACKAGE = 'app.sediqi.familytree';
const DEFAULT_SIGNED_SHA256 = '0B:2B:95:05:3A:56:D3:2E:D7:61:FE:67:1B:37:15:7D:40:98:25:26:71:C2:91:21:D3:EA:BC:37:C3:EA:EA:5F';

interface AndroidTwaCardProps {
  twaPackageName?: string;
  twaSha256Fingerprints?: string;
  onSaveTwaConfig?: (packageName: string, sha256Fingerprints: string) => Promise<void> | void;
}

function normalizeSha256List(raw: string): string[] {
  const tokens = raw
    .split(/[\s,;]+/)
    .map((t) => t.trim())
    .filter(Boolean);
  const out: string[] = [];
  for (const token of tokens) {
    const cleanHex = token.replace(/[^a-fA-F0-9]/g, '').toUpperCase();
    if (cleanHex.length === 64) {
      const colonHex = cleanHex.match(/.{2}/g)?.join(':') || '';
      if (colonHex && !out.includes(colonHex)) {
        out.push(colonHex);
      }
    }
  }
  return out;
}

function tryExtractFromAssetLinksJson(raw: string): { packageName?: string; fingerprints?: string[] } | null {
  const trimmed = raw.trim();
  if (!trimmed.startsWith('[') && !trimmed.startsWith('{')) return null;
  try {
    const parsed = JSON.parse(trimmed);
    const items = Array.isArray(parsed) ? parsed : [parsed];
    for (const item of items) {
      const target = item?.target;
      if (target && typeof target === 'object') {
        const pkg = typeof target.package_name === 'string' ? target.package_name.trim() : undefined;
        const fps = Array.isArray(target.sha256_cert_fingerprints)
          ? normalizeSha256List(target.sha256_cert_fingerprints.join('\n'))
          : undefined;
        if (pkg || (fps && fps.length > 0)) {
          return { packageName: pkg, fingerprints: fps };
        }
      }
    }
  } catch {
    return null;
  }
  return null;
}

export default function AndroidTwaCard({
  twaPackageName = '',
  twaSha256Fingerprints = '',
  onSaveTwaConfig,
}: AndroidTwaCardProps) {
  const { language, tr } = useLanguage();
  const toLocalizedDigits = (val: string | number | undefined | null): string =>
    formatLocalizedDigits(val, language);

  const [activePackagingMode, setActivePackagingMode] = useState<'capacitor' | 'twa'>('capacitor');
  const [packageInput, setPackageInput] = useState<string>(twaPackageName || DEFAULT_SUGGESTED_PACKAGE);
  const [fingerprintsInput, setFingerprintsInput] = useState<string>(twaSha256Fingerprints || DEFAULT_SIGNED_SHA256);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [saveMessage, setSaveMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [copiedUrl, setCopiedUrl] = useState<boolean>(false);
  const [copiedJson, setCopiedJson] = useState<boolean>(false);
  const [serverVerifiedFingerprintsCount, setServerVerifiedFingerprintsCount] = useState<number>(0);
  const [isRebuildingApk, setIsRebuildingApk] = useState<boolean>(false);
  const versionedApkFilename = useMemo(() => `shajareh-sediqi-signed-${APP_VERSION}.apk`, []);
  const versionedApkDownloadName = useMemo(() => `شجره‌نامه صدیقی ${APP_VERSION}.apk`, []);
  const [apkDownloadVersionUrl, setApkDownloadVersionUrl] = useState<string>('/downloads/shajareh-sediqi-signed.apk');
  const [rebuildApkStatus, setRebuildApkStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (twaPackageName) {
      setPackageInput(twaPackageName);
    }
  }, [twaPackageName]);

  useEffect(() => {
    if (twaSha256Fingerprints !== undefined) {
      setFingerprintsInput(twaSha256Fingerprints);
    }
  }, [twaSha256Fingerprints]);

  // Editable public HTTPS origin to pass to PWABuilder (persisted locally)
  const [publicSiteUrl, setPublicSiteUrl] = useState<string>(() => {
    try {
      const saved = typeof window !== 'undefined' ? window.localStorage.getItem('shajareh_pwabuilder_site_url') : '';
      if (saved && /^https:\/\//i.test(saved)) return saved;
    } catch {}
    if (typeof window === 'undefined') return DEFAULT_CANONICAL_URL;
    const origin = window.location.origin;
    if (/localhost|127\.0\.0\.1|0\.0\.0\.0/.test(origin)) {
      return DEFAULT_CANONICAL_URL;
    }
    return origin.replace(/ais-dev-/, 'ais-pre-');
  });
  const [urlCheckState, setUrlCheckState] = useState<{
    checking: boolean;
    ok?: boolean;
    reason?: string;
    status?: number;
  }>({ checking: false });

  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && /^https:\/\//i.test(publicSiteUrl.trim())) {
        window.localStorage.setItem('shajareh_pwabuilder_site_url', publicSiteUrl.trim().replace(/\/+$/, ''));
      }
    } catch {}
  }, [publicSiteUrl]);

  const normalizedSiteUrl = useMemo(
    () => (publicSiteUrl.trim() || DEFAULT_CANONICAL_URL).replace(/\/+$/, ''),
    [publicSiteUrl]
  );

  const pwabuilderUrl = useMemo(
    () => `https://www.pwabuilder.com/reportcard?site=${encodeURIComponent(normalizedSiteUrl)}`,
    [normalizedSiteUrl]
  );

  const handleCheckPublicUrl = async (targetUrl?: string) => {
    const urlToTest = (targetUrl || normalizedSiteUrl).trim();
    setUrlCheckState({ checking: true });
    try {
      const resp = await fetch(resolveBackendApiUrl('/api/check-pwa-url'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: urlToTest }),
      });
      const json = await resp.json().catch(() => null);
      if (json && typeof json.ok === 'boolean') {
        setUrlCheckState({
          checking: false,
          ok: json.ok,
          reason: json.reason,
          status: json.status,
        });
      } else {
        setUrlCheckState({ checking: false, ok: false, reason: 'check_failed' });
      }
    } catch {
      setUrlCheckState({ checking: false, ok: false, reason: 'check_failed' });
    }
  };

  useEffect(() => {
    if (activePackagingMode === 'twa') {
      handleCheckPublicUrl(normalizedSiteUrl);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePackagingMode]);

  // Sync live server config on mount
  useEffect(() => {
    let active = true;
    fetch(resolveBackendApiUrl('/api/twa-config'), { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data || !data.ok) return;
        if (data.packageName && !twaPackageName) {
          setPackageInput(data.packageName);
        }
        if (data.sha256Fingerprints && !twaSha256Fingerprints) {
          setFingerprintsInput(data.sha256Fingerprints);
        }
        if (Array.isArray(data.parsedFingerprints)) {
          setServerVerifiedFingerprintsCount(data.parsedFingerprints.length);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [twaPackageName, twaSha256Fingerprints]);

  const parsedFingerprints = useMemo(() => normalizeSha256List(fingerprintsInput), [fingerprintsInput]);

  const previewAssetLinks = useMemo(() => {
    const pkg = packageInput.trim();
    if (!pkg || parsedFingerprints.length === 0) return [];
    return [
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: pkg,
          sha256_cert_fingerprints: parsedFingerprints,
        },
      },
    ];
  }, [packageInput, parsedFingerprints]);

  const previewJsonText = useMemo(() => JSON.stringify(previewAssetLinks, null, 2), [previewAssetLinks]);

  const isAssetLinksReady =
    Boolean(packageInput.trim()) && (parsedFingerprints.length > 0 || serverVerifiedFingerprintsCount > 0);

  const handleFingerprintsChange = (val: string) => {
    const extracted = tryExtractFromAssetLinksJson(val);
    if (extracted) {
      if (extracted.packageName) setPackageInput(extracted.packageName);
      if (extracted.fingerprints && extracted.fingerprints.length > 0) {
        setFingerprintsInput(extracted.fingerprints.join('\n'));
        setSaveMessage({
          type: 'success',
          text: tr(
            'فایل assetlinks.json به‌صورت خودکار خوانده و شناسه بسته و کلید SHA-256 استخراج شد. اکنون دکمه ذخیره را بزنید.',
            'تم استخراج اسم الحزمة وبصمة SHA-256 تلقائياً من assetlinks.json. اضغط حفظ الآن.',
            'Extracted package name and SHA-256 fingerprint from assetlinks.json automatically. Click Save.'
          ),
        });
        return;
      }
    }
    setFingerprintsInput(val);
    setSaveMessage(null);
  };

  const handleSave = async () => {
    const pkg = packageInput.trim();
    if (!/^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z0-9_]+)+$/.test(pkg)) {
      setSaveMessage({
        type: 'error',
        text: tr(
          'فرمت شناسه بسته اندروید نامعتبر است (مثال صحیح: app.sediqi.familytree).',
          'صيغة معرف الحزمة غير صالحة (مثال: app.sediqi.familytree).',
          'Invalid Android package name format (example: app.sediqi.familytree).'
        ),
      });
      return;
    }

    if (fingerprintsInput.trim() && parsedFingerprints.length === 0) {
      setSaveMessage({
        type: 'error',
        text: tr(
          'اثر انگشت SHA-256 معتبر نیست. باید ۶۴ کاراکتر هگز یا فرمت AA:BB:... از PWABuilder باشد.',
          'بصمة SHA-256 غير صالحة. يجب أن تتكون من 64 حرفاً سداسي عشري.',
          'Invalid SHA-256 fingerprint. Must be 64 hex chars or colon-separated pairs from PWABuilder.'
        ),
      });
      return;
    }

    const formattedFingerprints = parsedFingerprints.join('\n');
    setIsSaving(true);
    setSaveMessage(null);

    try {
      const adminToken = getStoredAdminToken();
      const resp = await fetch(resolveBackendApiUrl('/api/twa-config'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(adminToken ? { Authorization: `Bearer ${adminToken}` } : {}),
        },
        body: JSON.stringify({
          packageName: pkg,
          sha256Fingerprints: formattedFingerprints,
        }),
      });
      const json = await resp.json().catch(() => null);
      if (!resp.ok || (json && !json.ok)) {
        throw new Error(json?.error || 'Server error');
      }

      if (onSaveTwaConfig) {
        await onSaveTwaConfig(pkg, formattedFingerprints);
      }

      setServerVerifiedFingerprintsCount(parsedFingerprints.length);
      setSaveMessage({
        type: 'success',
        text:
          parsedFingerprints.length > 0
            ? tr(
                'گواهی TWA با موفقیت ذخیره شد و مسیر /.well-known/assetlinks.json فعال گردید.',
                'تم حفظ شهادة TWA وتفعيل المسار /.well-known/assetlinks.json بنجاح.',
                'TWA configuration saved and /.well-known/assetlinks.json is now live.'
              )
            : tr(
                'شناسه بسته ذخیره شد. پس از دریافت اثر انگشت SHA-256 از PWABuilder آن را در کادر پایین وارد کنید.',
                'تم حفظ اسم الحزمة. أدخل بصمة SHA-256 عند استخراج الحزمة من PWABuilder.',
                'Package name saved. Paste the SHA-256 fingerprint from PWABuilder to complete verification.'
              ),
      });
    } catch (err: any) {
      setSaveMessage({
        type: 'error',
        text: err?.message || tr('خطا در ذخیره تنظیمات اندروید', 'خطأ في حفظ إعدادات أندرويد', 'Failed to save TWA settings'),
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(normalizedSiteUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2200);
    } catch {}
  };

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(previewJsonText);
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 2200);
    } catch {}
  };

  const handleDownloadAssetLinks = () => {
    const blob = new Blob([previewJsonText], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'assetlinks.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleRebuildSignedApk = async () => {
    if (isRebuildingApk) return;
    setIsRebuildingApk(true);
    setRebuildApkStatus(null);
    try {
      const resp = await fetch(resolveBackendApiUrl('/api/build-signed-apk'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          siteUrl: normalizedSiteUrl,
          packageName: packageInput.trim() || DEFAULT_SUGGESTED_PACKAGE,
        }),
      });
      const json = await resp.json().catch(() => null);
      if (!resp.ok || !json?.ok) {
        throw new Error(json?.error || tr('ساخت فایل APK جدید ناموفق بود.', 'فشل بناء ملف APK جديد.', 'Failed to build signed APK.'));
      }
      if (json.downloadUrl) {
        setApkDownloadVersionUrl(json.downloadUrl);
      }
      if (json.sha256) {
        setFingerprintsInput(json.sha256);
        setServerVerifiedFingerprintsCount(1);
      }
      const sizeMb = json.sizeBytes ? (json.sizeBytes / (1024 * 1024)).toFixed(2) : '1.2';
      const builtFileLabel = json.filename || versionedApkFilename;
      setRebuildApkStatus({
        type: 'success',
        text: tr(
          `فایل نصبی جدید (${builtFileLabel}) با آخرین تغییرات سایت ساخته و امضا شد (${toLocalizedDigits(sizeMb)} مگابایت). اکنون دکمه دانلود زردرنگ را بزنید.`,
          `تم بناء وتوقيع ملف APK جديد (${builtFileLabel}) بأحدث تغييرات الموقع (${toLocalizedDigits(sizeMb)} MB). اضغط زر التنزيل الآن.`,
          `New signed APK (${builtFileLabel}) built from live site (${sizeMb} MB). Click Download Signed APK now.`
        ),
      });
    } catch (err: any) {
      setRebuildApkStatus({
        type: 'error',
        text: err?.message || tr('خطا در ساخت مجدد فایل APK', 'خطأ في إعادة بناء APK', 'Error rebuilding APK'),
      });
    } finally {
      setIsRebuildingApk(false);
    }
  };

  return (
    <div
      id="android-twa-apk-panel"
      className="bg-white dark:bg-slate-900 border border-emerald-200/90 dark:border-emerald-800/70 rounded-2xl p-4 sm:p-5 space-y-4 shadow-sm"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-natural-border/80 dark:border-slate-800 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center shrink-0">
            <Smartphone className="w-4 h-4 text-emerald-700 dark:text-emerald-300" />
          </div>
          <div>
            <h3 className="text-xs sm:text-sm font-black text-natural-dark dark:text-white">
              {tr(
                'اپلیکیشن اندروید (.apk) — نسخه آفلاین Capacitor و روش TWA',
                'تطبيق أندرويد (.apk) — نسخة Capacitor أوفلاين و TWA',
                'Android APK Builder — Capacitor Offline (API 36) & TWA'
              )}
            </h3>
            <p className="text-[10.5px] text-natural-sub dark:text-slate-400">
              {tr(
                'ساخت فایل نصبی آماده ارسال در واتساپ و تلگرام با پشتیبانی کامل از اندروید ۷ تا ۱۶',
                'إنشاء ملف APK جاهز للمشاركة عبر واتساب وتيليجرام متوافق مع أندرويد 7 إلى 16',
                'Build a shareable signed APK supporting Android 7 through Android 16 (targetSdk 36)'
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 bg-natural-footer/40 dark:bg-slate-800 p-1 rounded-xl border border-natural-border/60 dark:border-slate-700">
          <button
            type="button"
            onClick={() => setActivePackagingMode('capacitor')}
            className={`px-2.5 py-1 rounded-lg text-[10.5px] font-black transition-all cursor-pointer ${
              activePackagingMode === 'capacitor'
                ? 'bg-emerald-700 text-white shadow-2xs'
                : 'text-natural-sub dark:text-slate-300 hover:text-natural-dark dark:hover:text-white'
            }`}
          >
            {tr('Capacitor (آفلاین + اندروید ۱۶)', 'Capacitor (أوفلاين + أندرويد 16)', 'Capacitor (API 36 Offline)')}
          </button>
          <button
            type="button"
            onClick={() => setActivePackagingMode('twa')}
            className={`px-2.5 py-1 rounded-lg text-[10.5px] font-black transition-all cursor-pointer ${
              activePackagingMode === 'twa'
                ? 'bg-emerald-700 text-white shadow-2xs'
                : 'text-natural-sub dark:text-slate-300 hover:text-natural-dark dark:hover:text-white'
            }`}
          >
            {tr('PWABuilder / TWA', 'PWABuilder / TWA', 'PWABuilder / TWA')}
          </button>
        </div>
      </div>

      {/* Ready-to-install Signed APK Download Card */}
      <div className="p-3.5 rounded-2xl bg-gradient-to-l from-emerald-800 via-emerald-900 to-[#122e23] text-white border border-emerald-600/60 shadow-sm space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="text-xs sm:text-sm font-black text-amber-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
              <span>
                {tr(
                  'فایل نصبی آماده و امضاشده اندروید (.apk) — نسخه وب/TWA',
                  'ملف تثبيت أندرويد جاهز وموقّع (.apk) — نسخة ويب/TWA',
                  'Ready-to-Install Signed Android APK (Web / TWA)'
                )}
              </span>
            </div>
            <p className="text-[11px] text-emerald-100/90 leading-relaxed">
              {tr(
                'این فایل آماده نسخه سبک وب (TWA) است و هر تغییر سایت را خودکار دریافت می‌کند؛ اما تماس تمام‌صفحه هنگام بسته بودن برنامه فقط در نسخه کامل Capacitor (ساخته‌شده با GitHub Actions یا Android Studio با نام shajareh-sediqi-offline) فعال است.',
                'هذا الملف هو نسخة ويب (TWA)؛ أما شاشة الاتصال الكاملة أثناء إغلاق التطبيق فهي متوفرة فقط في نسخة Capacitor المبنية عبر GitHub Actions أو Android Studio.',
                'This pre-built file is a lightweight TWA wrapper; native lock-screen full-screen incoming calls only exist in the Capacitor APK built from android/ via GitHub Actions or Android Studio.'
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleRebuildSignedApk}
              disabled={isRebuildingApk}
              className="min-h-[42px] px-3.5 py-2 bg-white/15 hover:bg-white/25 disabled:opacity-60 text-white rounded-xl text-xs font-black flex items-center justify-center gap-2 border border-white/25 transition-all cursor-pointer active:scale-95"
              id="btn-rebuild-signed-apk"
            >
              {isRebuildingApk ? <Loader2 className="w-4 h-4 animate-spin shrink-0" /> : <RefreshCw className="w-4 h-4 shrink-0" />}
              <span>
                {isRebuildingApk
                  ? tr('در حال ساخت APK جدید...', 'جاري بناء APK...', 'Building APK...')
                  : tr('ساخت مجدد APK جدید', 'إعادة بناء APK جديد', 'Rebuild New APK')}
              </span>
            </button>
            <a
              href={apkDownloadVersionUrl}
              download={versionedApkDownloadName}
              className="min-h-[42px] px-4 py-2.5 bg-amber-400 hover:bg-amber-300 text-emerald-950 rounded-xl text-xs font-black flex items-center justify-center gap-2 shadow-sm transition-all active:scale-95"
              id="btn-download-ready-signed-apk"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span>
                {tr(
                  `دانلود مستقیم APK امضاشده (${toLocalizedDigits(APP_VERSION)})`,
                  `تنزيل APK الموقّع مباشرة (${toLocalizedDigits(APP_VERSION)})`,
                  `Download Signed APK (${APP_VERSION})`
                )}
              </span>
            </a>
          </div>
        </div>
        {rebuildApkStatus && (
          <div
            className={`px-3 py-2 rounded-xl text-[11px] font-bold flex items-center gap-2 border ${
              rebuildApkStatus.type === 'success'
                ? 'bg-emerald-950/60 border-emerald-400/50 text-emerald-100'
                : 'bg-rose-950/70 border-rose-400/50 text-rose-100'
            }`}
          >
            {rebuildApkStatus.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-300 shrink-0" />
            )}
            <span>{rebuildApkStatus.text}</span>
          </div>
        )}
      </div>

      {activePackagingMode === 'capacitor' ? (
        <div className="space-y-4">
          {/* Capacitor Readiness Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px]">
            <div className="p-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200/80 dark:border-emerald-800/60 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <div>
                <div className="font-black text-emerald-950 dark:text-emerald-200">
                  {tr('سازگاری اندروید ۷ تا ۱۶', 'متوافق مع أندرويد 7 إلى 16', 'Android 7 – 16 Ready')}
                </div>
                <div className="text-[10px] text-emerald-800/85 dark:text-emerald-300/85 font-mono" dir="ltr">
                  minSdk 24 / targetSdk 36
                </div>
              </div>
            </div>

            <div className="p-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200/80 dark:border-emerald-800/60 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <div>
                <div className="font-black text-emerald-950 dark:text-emerald-200">
                  {tr('آفلاین از لحظه نصب', 'أوفلاين من لحظة التثبيت', '100% Offline From Install')}
                </div>
                <div className="text-[10px] text-emerald-800/85 dark:text-emerald-300/85">
                  {tr('بسته‌بندی کامل داده‌ها + آپدیت ابری', 'تضمين البيانات + تحديث سحابي', 'Bundled assets + Cloud Updater')}
                </div>
              </div>
            </div>

            <div className="p-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200/80 dark:border-emerald-800/60 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <div>
                <div className="font-black text-emerald-950 dark:text-emerald-200">
                  {tr('بیلد خودکار GitHub Actions', 'بناء تلقائي عبر GitHub Actions', 'Automated GitHub CI Build')}
                </div>
                <div className="text-[10px] text-emerald-800/85 dark:text-emerald-300/85 font-mono" dir="ltr">
                  app.sediqi.familytree
                </div>
              </div>
            </div>
          </div>

          <div className="p-3.5 bg-natural-footer/30 dark:bg-slate-800/50 border border-natural-border/70 dark:border-slate-700 rounded-xl space-y-2.5 text-[11px] leading-relaxed text-natural-sub dark:text-slate-300">
            <div className="font-black text-natural-dark dark:text-white">
              {tr(
                'مراحل دریافت فایل نهایی .apk امضاشده (بدون نیاز به نصب Android Studio):',
                'خطوات الحصول على ملف .apk النهائي الموقّع (دون الحاجة لتثبيت Android Studio):',
                'Steps to generate your signed APK automatically on GitHub (no Android Studio needed):'
              )}
            </div>
            <ol className="space-y-1.5">
              <li>
                <span className="font-black text-natural-dark dark:text-white">{toLocalizedDigits('1.')} </span>
                {tr(
                  'در صورت تغییر زیاد اعضا، ابتدا از کارت «تثبیت اطلاعات روی هاست» فایل initial_data.json را دانلود و جایگزین فایل موجود در پروژه کنید تا آخرین داده‌ها درون خود APK هم قرار بگیرند.',
                  'عند تحديث الأعضاء، نزّل ملف initial_data.json وضعه في المشروع لتُضمّن أحدث البيانات داخل ملف APK مباشرة.',
                  'Before packaging, replace initial_data.json with your latest snapshot if you want newest members baked into first install.'
                )}
              </li>
              <li>
                <span className="font-black text-natural-dark dark:text-white">{toLocalizedDigits('2.')} </span>
                {tr(
                  'کد پروژه را در مخزن GitHub قرار دهید و از تب Actions در گیت‌هاب، گزینه «Build Offline Android APK» را اجرا کنید (یا با هر Push به main خودکار اجرا می‌شود).',
                  'ارفع المشروع إلى مستودع GitHub وشغّل مسار «Build Offline Android APK» من تبويب Actions.',
                  'Push to GitHub and run "Build Offline Android APK" from the repository Actions tab.'
                )}
              </li>
              <li>
                <span className="font-black text-natural-dark dark:text-white">{toLocalizedDigits('3.')} </span>
                {tr(
                  `در پایان اجرا (حدود ۳ دقیقه)، فایل آماده «shajareh-sediqi-offline-${APP_VERSION}.apk» را دانلود کرده و در واتساپ یا تلگرام برای خانواده بفرستید.`,
                  `بعد انتهاء البناء (حوالي 3 دقائق)، نزّل ملف APK الجاهز (shajareh-sediqi-offline-${APP_VERSION}.apk) وشاركه عبر واتساب وتيليجرام.`,
                  `Download the signed APK artifact (shajareh-sediqi-offline-${APP_VERSION}.apk) once complete (~3 min) and share it over WhatsApp or Telegram.`
                )}
              </li>
            </ol>
            <div className="pt-2 border-t border-natural-border/60 dark:border-slate-700/70 flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
              <span className="text-natural-sub dark:text-slate-400">
                {tr('دستور ساخت محلی روی کامپیوتر شخصی:', 'أمر التجهيز المحلي على الحاسوب:', 'Local Android Studio sync command:')}
              </span>
              <code dir="ltr" className="px-2 py-1 rounded-lg bg-slate-900 text-emerald-300 font-mono text-[10px]">
                npm run cap:sync &amp;&amp; npx cap open android
              </code>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-natural-sub dark:text-slate-300">
              {tr('وضعیت اتصال دامنه به اپلیکیشن TWA:', 'حالة ربط النطاق بتطبيق TWA:', 'Domain Digital Asset Links Status:')}
            </span>
            <span
              className={`text-[10.5px] font-bold px-2.5 py-1 rounded-lg border flex items-center gap-1.5 ${
                isAssetLinksReady
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                  : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800'
              }`}
            >
              {isAssetLinksReady ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertCircle className="w-3.5 h-3.5" />}
              <span>
                {isAssetLinksReady
                  ? tr('گواهی TWA فعال', 'شهادة TWA نشطة', 'TWA Verified')
                  : tr('آماده بسته‌بندی (در انتظار SHA-256)', 'جاهز للتغليف (بانتظار SHA-256)', 'Ready for PWABuilder')}
              </span>
            </span>
          </div>

      {/* Readiness Checklist */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px]">
        <div className="p-2.5 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200/70 dark:border-emerald-800/50 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <div>
            <div className="font-black text-emerald-950 dark:text-emerald-200">
              {tr('مانیفست و اسکرین‌شات‌ها', 'ملف Manifest والصور', 'Manifest & Screenshots')}
            </div>
            <div className="text-[10px] text-emerald-800/80 dark:text-emerald-300/80 font-mono" dir="ltr">
              /manifest.webmanifest
            </div>
          </div>
        </div>

        <div className="p-2.5 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200/70 dark:border-emerald-800/50 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <div>
            <div className="font-black text-emerald-950 dark:text-emerald-200">
              {tr('موتور آفلاین و مخزن داده', 'المحرك الأوفلاين والخزينة', 'Offline Engine + Vault')}
            </div>
            <div className="text-[10px] text-emerald-800/80 dark:text-emerald-300/80">
              {tr('سرویس‌ورکر + IndexedDB', 'Service Worker + IndexedDB', 'Workbox SW + IndexedDB')}
            </div>
          </div>
        </div>

        <a
          href="/.well-known/assetlinks.json"
          target="_blank"
          rel="noopener noreferrer"
          className="p-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/70 dark:hover:bg-slate-800 border border-natural-border/80 dark:border-slate-700 flex items-center justify-between gap-2 transition-colors"
        >
          <div className="flex items-center gap-2 min-w-0">
            <ShieldCheck
              className={`w-4 h-4 shrink-0 ${
                isAssetLinksReady ? 'text-emerald-600' : 'text-amber-600'
              }`}
            />
            <div className="min-w-0">
              <div className="font-black text-natural-dark dark:text-white truncate">
                {tr('گواهی Digital Asset Links', 'التحقق الرقمي للتطبيق', 'Digital Asset Links')}
              </div>
              <div className="text-[10px] text-natural-sub dark:text-slate-400 font-mono truncate" dir="ltr">
                /.well-known/assetlinks.json
              </div>
            </div>
          </div>
          <ExternalLink className="w-3.5 h-3.5 text-natural-sub shrink-0" />
        </a>
      </div>

      {/* Site URL & Launch in PWABuilder */}
      <div className="p-3.5 bg-natural-footer/30 dark:bg-slate-800/50 border border-natural-border/70 dark:border-slate-700 rounded-xl space-y-3">
        <div className="space-y-2">
          <div className="text-[11px] font-black text-natural-dark dark:text-slate-200 flex items-center gap-1.5">
            <Globe className="w-3.5 h-3.5 text-primary" />
            <span>{tr('نشانی عمومی وب‌سایت (HTTPS بدون نیاز به ورود گوگل) برای PWABuilder:', 'رابط الموقع العام (HTTPS) لاستخدامه في PWABuilder:', 'Public HTTPS Site URL for PWABuilder:')}</span>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <input
              type="url"
              dir="ltr"
              value={publicSiteUrl}
              onChange={(e) => {
                setPublicSiteUrl(e.target.value);
                setUrlCheckState({ checking: false });
              }}
              placeholder="https://your-public-domain.com"
              className="flex-1 min-h-[40px] px-3 py-1.5 text-[11px] font-mono bg-white dark:bg-slate-900 border border-natural-border dark:border-slate-700 rounded-xl text-natural-dark dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleCheckPublicUrl()}
                disabled={urlCheckState.checking}
                className="min-h-[40px] px-3 py-1.5 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-natural-border dark:border-slate-700 rounded-xl text-[11px] font-bold text-natural-dark dark:text-slate-200 flex items-center gap-1.5 cursor-pointer transition-all"
              >
                {urlCheckState.checking ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5 text-primary" />}
                <span>{tr('تست دسترسی', 'فحص الرابط', 'Test URL')}</span>
              </button>

              <button
                type="button"
                onClick={handleCopyUrl}
                className="min-h-[40px] px-3 py-1.5 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-natural-border dark:border-slate-700 rounded-xl text-[11px] font-bold text-natural-dark dark:text-slate-200 flex items-center gap-1.5 cursor-pointer transition-all"
              >
                {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedUrl ? tr('کپی شد', 'تم النسخ', 'Copied') : tr('کپی آدرس', 'نسخ الرابط', 'Copy URL')}</span>
              </button>

              <a
                href={pwabuilderUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[40px] px-3.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-[11px] font-black flex items-center gap-1.5 shadow-2xs transition-all"
              >
                <ExternalLink className="w-3.5 h-3.5 text-amber-300" />
                <span>{tr('ساخت APK در PWABuilder', 'إنشاء APK في PWABuilder', 'Open in PWABuilder')}</span>
              </a>
            </div>
          </div>

          {urlCheckState.ok === false && (
            <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-[11px] text-amber-950 dark:text-amber-200 leading-relaxed space-y-1">
              <div className="font-black flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 text-amber-700 dark:text-amber-300 shrink-0" />
                <span>
                  {urlCheckState.reason === 'not_published_404'
                    ? tr(
                        'این نشانی هنوز به‌صورت عمومی منتشر نشده است (خطای 404)؛ به همین دلیل دکمه Package for Stores در PWABuilder غیرفعال می‌شود.',
                        'هذا الرابط غير منشور للعامة بعد (خطأ 404)، ولهذا يظهر زر Package for Stores معطلاً في PWABuilder.',
                        'This URL returns 404 (not publicly published yet), which causes PWABuilder to disable "Package for Stores".'
                      )
                    : urlCheckState.reason === 'auth_redirect'
                    ? tr(
                        'این نشانی پشت صفحه ورود گوگل قرار دارد و ربات PWABuilder به آن دسترسی ندارد (دکمه Package for Stores غیرفعال می‌شود).',
                        'هذا الرابط محمي بصفحة تسجيل الدخول ولا يمكن لـ PWABuilder فحصه.',
                        'This URL is gated behind login (302/401/403), so PWABuilder cannot crawl its manifest.'
                      )
                    : tr(
                        'فایل manifest.webmanifest در این نشانی از بیرون قابل دریافت نبود.',
                        'تعذر الوصول إلى ملف manifest.webmanifest عبر هذا الرابط.',
                        'Could not verify a public manifest.webmanifest at this URL.'
                      )}
                </span>
              </div>
              <p className="text-[10.5px] opacity-90">
                {tr(
                  'راه‌حل: یا پروژه را روی هاست/دامنه عمومی خودتان منتشر کرده و آدرس آن را در کادر بالا بگذارید، یا از تب اول «Capacitor (آفلاین + اندروید ۱۶)» استفاده کنید که اصلاً به PWABuilder نیازی ندارد.',
                  'الحل: انشر الموقع على نطاق عام وأدخل رابطه أعلاه، أو استخدم تبويب Capacitor الأول الذي يعمل بدون PWABuilder.',
                  'Fix: publish to a public domain/host and enter its URL above, or use the Capacitor tab which needs no PWABuilder.'
                )}
              </p>
            </div>
          )}

          {urlCheckState.ok === true && (
            <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-[11px] font-bold text-emerald-800 dark:text-emerald-200 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>
                {tr(
                  'نشانی عمومی و فایل manifest.webmanifest از بیرون کاملاً قابل دسترس است و در PWABuilder فعال می‌شود.',
                  'الرابط العام وملف manifest.webmanifest متاحان للفحص في PWABuilder.',
                  'Public HTTPS URL and manifest.webmanifest are reachable for PWABuilder.'
                )}
              </span>
            </div>
          )}
        </div>

        {/* 3 concise steps */}
        <ol className="text-[11px] text-natural-sub dark:text-slate-300 space-y-1.5 pt-2 border-t border-natural-border/60 dark:border-slate-700/70 leading-relaxed">
          <li>
            <span className="font-black text-natural-dark dark:text-white">{toLocalizedDigits('1.')} </span>
            {tr(
              'روی دکمه سبز «ساخت APK در PWABuilder» کلیک کنید، گزینه Package for Stores و بعد Android را بزنید، در بخش Signing key حتماً گزینه New (نه None) را انتخاب کرده و فایل ZIP را دانلود کنید.',
              'اضغط على زر إنشاء APK في PWABuilder، ثم اختر Package for Stores ثم Android، وتأكد في قسم Signing key من اختيار New (وليس None) ثم نزّل ملف ZIP.',
              'Click "Open in PWABuilder", choose Package for Stores -> Android, set Signing key to "New" (never "None"), then download the ZIP archive.'
            )}
          </li>
          <li>
            <span className="font-black text-natural-dark dark:text-white">{toLocalizedDigits('2.')} </span>
            {tr(
              'درون فایل ZIP، فقط فایل «signed.apk» را برای نصب و ارسال در واتساپ/تلگرام استفاده کنید (فایل unsigned.apk امضا نشده است و روی گوشی خطای invalid package می‌دهد).',
              'داخل ملف ZIP، استخدم فقط ملف «signed.apk» للتثبيت والمشاركة (ملف unsigned.apk غير موقّع وسيظهر خطأ invalid package على الهاتف).',
              'Inside the ZIP, install and share only the "signed.apk" file (the "unsigned.apk" lacks a signature and triggers "package appears to be invalid" on Android).'
            )}
          </li>
          <li>
            <span className="font-black text-natural-dark dark:text-white">{toLocalizedDigits('3.')} </span>
            {tr(
              'برای حذف کامل نوار آدرس مرورگر در اپلیکیشن اندروید، متن فایل assetlinks.json (یا کد SHA-256 موجود در signing-key-info.txt) را در کادر زیر وارد و ذخیره کنید.',
              'لإخفاء شريط المتصفح بالكامل داخل التطبيق، الصق محتوى assetlinks.json أو بصمة SHA-256 أدناه واضغط حفظ.',
              'To remove the browser URL bar in the Android app, paste your assetlinks.json or SHA-256 fingerprint below and save.'
            )}
          </li>
        </ol>
      </div>

      {/* TWA Certificate Form */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="space-y-3">
          <div>
            <label className="block text-[11px] font-black text-natural-dark dark:text-slate-200 mb-1">
              {tr('شناسه بسته اندروید (Package ID)', 'معرف حزمة أندرويد (Package ID)', 'Android Package ID')}
            </label>
            <input
              type="text"
              dir="ltr"
              value={packageInput}
              onChange={(e) => {
                setPackageInput(e.target.value);
                setSaveMessage(null);
              }}
              placeholder={DEFAULT_SUGGESTED_PACKAGE}
              className="w-full px-3 py-2 text-xs font-mono bg-white dark:bg-slate-950 border border-natural-border dark:border-slate-700 rounded-xl text-natural-dark dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div>
            <label className="block text-[11px] font-black text-natural-dark dark:text-slate-200 mb-1 flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-amber-600" />
              <span>
                {tr(
                  'اثر انگشت SHA-256 گواهی امضا (یا کل متن assetlinks.json)',
                  'بصمة SHA-256 للتوقيع (أو نص assetlinks.json كاملاً)',
                  'Signing Key SHA-256 Fingerprint (or paste assetlinks.json)'
                )}
              </span>
            </label>
            <textarea
              dir="ltr"
              rows={3}
              value={fingerprintsInput}
              onChange={(e) => handleFingerprintsChange(e.target.value)}
              placeholder="AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:..."
              className="w-full px-3 py-2 text-[11px] font-mono bg-white dark:bg-slate-950 border border-natural-border dark:border-slate-700 rounded-xl text-natural-dark dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-600 resize-y"
            />
            <p className="text-[10px] text-natural-sub dark:text-slate-400 mt-1">
              {parsedFingerprints.length > 0
                ? tr(
                    `${toLocalizedDigits(parsedFingerprints.length)} اثر انگشت معتبر شناسایی شد.`,
                    `تم التعرف على ${toLocalizedDigits(parsedFingerprints.length)} بصمة صالحة.`,
                    `Detected ${parsedFingerprints.length} valid SHA-256 fingerprint(s).`
                  )
                : tr(
                    'می‌توانید یک یا چند کلید SHA-256 یا مستقیماً محتوای JSON فایل assetlinks.json را اینجا جای‌گذاری کنید.',
                    'يمكنك لصق بصمة SHA-256 واحدة أو أكثر، أو لصق محتوى ملف assetlinks.json مباشرة هنا.',
                    'Paste one or more SHA-256 fingerprints, or paste the entire assetlinks.json contents here.'
                  )}
            </p>
          </div>

          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="w-full min-h-[42px] py-2 px-4 bg-primary hover:bg-primary-hover disabled:opacity-60 text-white rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-2xs"
          >
            {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>
              {tr(
                'ذخیره و انتشار در /.well-known/assetlinks.json',
                'حفظ ونشر في /.well-known/assetlinks.json',
                'Save & Publish to /.well-known/assetlinks.json'
              )}
            </span>
          </button>

          {saveMessage && (
            <div
              className={`p-2.5 rounded-xl text-[11px] font-bold border ${
                saveMessage.type === 'success'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800'
                  : 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-800'
              }`}
            >
              {saveMessage.text}
            </div>
          )}
        </div>

        {/* Live AssetLinks JSON Preview */}
        <div className="flex flex-col justify-between p-3 bg-slate-950 text-emerald-100 rounded-xl border border-slate-800 space-y-2">
          <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2">
            <span className="text-[10.5px] font-mono text-emerald-300" dir="ltr">
              GET /.well-known/assetlinks.json
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleCopyJson}
                className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10px] font-bold text-slate-200 flex items-center gap-1 cursor-pointer"
              >
                {copiedJson ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                <span>{copiedJson ? tr('کپی شد', 'تم', 'Copied') : tr('کپی JSON', 'نسخ', 'Copy')}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadAssetLinks}
                className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10px] font-bold text-slate-200 flex items-center gap-1 cursor-pointer"
              >
                <Download className="w-3 h-3 text-amber-300" />
                <span>{tr('دانلود', 'تنزيل', 'Download')}</span>
              </button>
            </div>
          </div>

          <pre
            dir="ltr"
            className="text-[10.5px] leading-relaxed font-mono overflow-x-auto max-h-48 text-emerald-100/90 whitespace-pre"
          >
            {previewJsonText}
          </pre>
        </div>
      </div>
        </>
      )}
    </div>
  );
}
