import React, { useState, useMemo } from 'react';
import {
  Printer,
  X,
  Maximize,
  Search,
  FileText,
  Sliders,
  Check,
  Award,
  Trees,
  User,
  Sparkles,
} from 'lucide-react';
import { FamilyMember } from '../types';
import { useLanguage } from '../utils/i18n';
import {
  formatLocalizedDigits,
  getLocalizedMemberFirstLast,
  matchesMemberLocalizedQuery,
} from '../utils/nameTransliteration';
import { useGenderPrivacyUnlocked, isFemaleMemberLocked, getDisplayMemberName, getMaskedRelativeLabel, isMotherWithOutsideSpouse } from '../utils/genderPrivacy';

export interface PrintSettings {
  orientation: 'landscape' | 'portrait';
  paperSize: 'A4' | 'A5' | 'B5';
  margins: 'standard' | 'narrow' | 'none';
  scale: number; // e.g. 0.5 to 1.2
  includeHeader: boolean;
  targetMemberId?: string;
}

interface PrintSetupModalProps {
  isOpen: boolean;
  onClose: () => void;
  members: Record<string, FamilyMember>;
  selectedMemberId: string | null;
  onConfirmPrint: (settings: PrintSettings) => void;
}

export const PrintSetupModal: React.FC<PrintSetupModalProps> = ({
  isOpen,
  onClose,
  members,
  selectedMemberId,
  onConfirmPrint,
}) => {
  const { language, dir, isRtl, tr } = useLanguage();
  const fmt = (val: string | number) => formatLocalizedDigits(String(val), language);
  const isPrivacyUnlocked = useGenderPrivacyUnlocked();

  // Config state
  const [orientation, setOrientation] = useState<'landscape' | 'portrait'>('landscape');
  const [paperSize, setPaperSize] = useState<'A4' | 'A5' | 'B5'>('A4');
  const [margins, setMargins] = useState<'standard' | 'narrow' | 'none'>('narrow');
  const [scale, setScale] = useState<number>(0.85); // 85% is optimal default for A4
  const [includeHeader, setIncludeHeader] = useState<boolean>(true);

  // Target member state for lineage printing
  const [targetMemberId, setTargetMemberId] = useState<string | null>(() => {
    if (selectedMemberId && members[selectedMemberId]) return selectedMemberId;
    const all = Object.values(members) as FamilyMember[];
    const root = all.find((m) => !m.fatherId && !m.motherId) || all[0];
    return root ? root.id : null;
  });

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isSearchOpen, setIsSearchOpen] = useState<boolean>(false);

  const activeTargetMember = targetMemberId ? members[targetMemberId] : null;
  const activeTargetIsProtected = Boolean(
    activeTargetMember && isFemaleMemberLocked(activeTargetMember, members, isPrivacyUnlocked)
  );
  const activeTargetName = activeTargetMember
    ? activeTargetIsProtected
      ? {
          firstName: getDisplayMemberName(activeTargetMember, members, isPrivacyUnlocked, language),
          lastName: '',
        }
      : getLocalizedMemberFirstLast(activeTargetMember, language)
    : null;

  // Filtered members for target selection
  const searchResults = useMemo(() => {
    try {
      const all = (Object.values(members) as FamilyMember[]).filter(
        (m) => Boolean(m) && !isFemaleMemberLocked(m, members, isPrivacyUnlocked)
      );
      if (!searchQuery.trim()) {
        return all.slice(0, 20);
      }
      return all
        .filter((m) => matchesMemberLocalizedQuery(m, searchQuery, members))
        .slice(0, 30);
    } catch (err) {
      console.error('PrintSetupModal search error:', err);
      return [];
    }
  }, [members, searchQuery, isPrivacyUnlocked]);

  // Margin preview mapping in mm
  const marginLabel = useMemo(() => {
    switch (margins) {
      case 'none':
        return tr('۰ میلی‌متر (تمام صفحه)', '٠ ملم (ملء الصفحة)', '0 mm (Full Bleed)');
      case 'narrow':
        return tr('۵ میلی‌متر (حداقلی/فشرده)', '٥ ملم (هامش ضيق)', '5 mm (Narrow)');
      case 'standard':
      default:
        return tr('۱۰ میلی‌متر (استاندارد)', '١٠ ملم (قياسي)', '10 mm (Standard)');
    }
  }, [margins, tr]);

  if (!isOpen) return null;

  const handlePrintSubmit = () => {
    onConfirmPrint({
      orientation,
      paperSize,
      margins,
      scale,
      includeHeader,
      targetMemberId: targetMemberId || undefined,
    });
  };

  const formattedTodayDate = formatLocalizedDigits(
    new Date().toLocaleDateString(language === 'ar' ? 'ar-SA' : language === 'en' ? 'en-US' : 'fa-IR'),
    language
  );

  return (
    <div
      dir={dir}
      className="fixed inset-0 bg-black/75 backdrop-blur-md z-[120] flex items-center justify-center p-2.5 sm:p-5 overflow-y-auto print:hidden animate-in fade-in duration-200"
      id="print-setup-modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`bg-white rounded-3xl border border-natural-border shadow-2xl w-full max-w-4xl max-h-[94vh] flex flex-col overflow-hidden ${
          isRtl ? 'text-right' : 'text-left'
        } my-auto`}
        id="print-setup-modal-card"
      >
        {/* Modal Header */}
        <div className="p-4 sm:p-5 border-b border-natural-border/60 bg-natural-footer/30 flex justify-between items-center shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 bg-primary text-white rounded-2xl shadow-sm">
              <Printer className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black text-natural-dark flex items-center gap-2">
                <span>{tr('تنظیمات چاپ و خروجی PDF', 'إعدادات الطباعة وتصدير PDF', 'Print & PDF Export Settings')}</span>
                <span className="text-[10px] bg-primary/10 text-primary border border-primary/20 px-2 py-0.5 rounded-full font-bold">
                  {tr('نسخه چاپی A4', 'طباعة احترافية A4', 'Print-Friendly A4')}
                </span>
              </h2>
              <p className="text-xs text-natural-sub mt-0.5">
                {tr(
                  'جهت کاغذ، حاشیه‌ها و مقیاس محتوا را پیش از چاپ بر روی برگه تنظیم نمایید',
                  'قم بضبط اتجاه الورق والهوامش ومقياس المحتوى قبل الطباعة أو الحفظ كملف PDF',
                  'Configure page orientation, margins, and content scale before printing or saving as PDF'
                )}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-natural-sub hover:text-natural-dark rounded-xl hover:bg-natural-border/50 transition-colors cursor-pointer"
            title={tr('بستن', 'إغلاق', 'Close')}
            id="btn-close-print-setup-modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-5 flex-1 bg-slate-50/50">
          {/* Controls Section */}
          <div className="p-4 bg-white border border-natural-border/70 rounded-2xl shadow-xs space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              {/* 1. Page Orientation */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-natural-dark block">
                  {tr('جهت برگه (Orientation):', 'اتجاه الورقة:', 'Page Orientation:')}
                </label>
                <div className="grid grid-cols-2 gap-1.5 bg-natural-footer/50 p-1 rounded-xl border border-natural-border/60 text-xs">
                  <button
                    type="button"
                    onClick={() => setOrientation('landscape')}
                    className={`py-2 px-2.5 rounded-lg font-bold transition-all cursor-pointer text-center flex items-center justify-center gap-1.5 ${
                      orientation === 'landscape'
                        ? 'bg-primary text-white shadow-2xs'
                        : 'text-natural-sub hover:text-natural-dark'
                    }`}
                    id="btn-print-orientation-landscape"
                  >
                    <span>{tr('افقی (Landscape)', 'أفقي (عرضي)', 'Landscape')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setOrientation('portrait')}
                    className={`py-2 px-2.5 rounded-lg font-bold transition-all cursor-pointer text-center flex items-center justify-center gap-1.5 ${
                      orientation === 'portrait'
                        ? 'bg-primary text-white shadow-2xs'
                        : 'text-natural-sub hover:text-natural-dark'
                    }`}
                    id="btn-print-orientation-portrait"
                  >
                    <span>{tr('عمودی (Portrait)', 'عمودي (طولي)', 'Portrait')}</span>
                  </button>
                </div>
              </div>

              {/* 2. Paper Size */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-natural-dark block">
                  {tr('اندازه برگه چاپ (A4 به پایین):', 'حجم الورق:', 'Paper Size:')}
                </label>
                <div className="grid grid-cols-3 gap-1 bg-natural-footer/50 p-1 rounded-xl border border-natural-border/60 text-xs">
                  <button
                    type="button"
                    onClick={() => setPaperSize('A4')}
                    className={`py-2 px-1 rounded-lg font-bold transition-all cursor-pointer text-center ${
                      paperSize === 'A4'
                        ? 'bg-primary text-white shadow-2xs'
                        : 'text-natural-sub hover:text-natural-dark'
                    }`}
                    id="btn-print-size-a4"
                  >
                    <span>{tr('A4 (استاندارد)', 'A4 (قياسي)', 'A4 (Standard)')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaperSize('B5')}
                    className={`py-2 px-1 rounded-lg font-bold transition-all cursor-pointer text-center ${
                      paperSize === 'B5'
                        ? 'bg-primary text-white shadow-2xs'
                        : 'text-natural-sub hover:text-natural-dark'
                    }`}
                    id="btn-print-size-b5"
                  >
                    <span>{tr('B5 (متوسط)', 'B5 (متوسط)', 'B5 (Medium)')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaperSize('A5')}
                    className={`py-2 px-1 rounded-lg font-bold transition-all cursor-pointer text-center ${
                      paperSize === 'A5'
                        ? 'bg-primary text-white shadow-2xs'
                        : 'text-natural-sub hover:text-natural-dark'
                    }`}
                    id="btn-print-size-a5"
                  >
                    <span>{tr('A5 (نیم‌برگ)', 'A5 (نصف صفحة)', 'A5 (Compact)')}</span>
                  </button>
                </div>
              </div>

              {/* 3. Page Margins */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-natural-dark block">
                  {tr('حاشیه‌های چاپ (Margins):', 'هوامش الطباعة:', 'Page Margins:')}
                </label>
                <div className="grid grid-cols-3 gap-1 bg-natural-footer/50 p-1 rounded-xl border border-natural-border/60 text-xs">
                  <button
                    type="button"
                    onClick={() => setMargins('narrow')}
                    className={`py-2 px-1 rounded-lg font-bold transition-all cursor-pointer text-center ${
                      margins === 'narrow'
                        ? 'bg-primary text-white shadow-2xs'
                        : 'text-natural-sub hover:text-natural-dark'
                    }`}
                    id="btn-print-margins-narrow"
                  >
                    <span>{tr('کم (۵mm)', 'ضيق (٥mm)', 'Narrow (5mm)')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMargins('standard')}
                    className={`py-2 px-1 rounded-lg font-bold transition-all cursor-pointer text-center ${
                      margins === 'standard'
                        ? 'bg-primary text-white shadow-2xs'
                        : 'text-natural-sub hover:text-natural-dark'
                    }`}
                    id="btn-print-margins-standard"
                  >
                    <span>{tr('عادی (۱۰mm)', 'عادي (١٠mm)', 'Normal (10mm)')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMargins('none')}
                    className={`py-2 px-1 rounded-lg font-bold transition-all cursor-pointer text-center ${
                      margins === 'none'
                        ? 'bg-primary text-white shadow-2xs'
                        : 'text-natural-sub hover:text-natural-dark'
                    }`}
                    id="btn-print-margins-none"
                  >
                    <span>{tr('صفر (۰mm)', 'صفر (٠mm)', 'None (0mm)')}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Scale Slider and Presets */}
            <div className="p-3.5 bg-natural-footer/30 border border-natural-border/60 rounded-xl space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Sliders className="w-4 h-4 text-primary" />
                  <span className="text-xs font-bold text-natural-dark">
                    {tr('مقیاس محتوا (Content Scale):', 'مقياس المحتوى:', 'Content Scale:')}
                  </span>
                </div>
                <span className="text-xs font-mono font-black text-primary bg-primary/10 px-2.5 py-0.5 rounded-lg">
                  {fmt(Math.round(scale * 100))}%
                </span>
              </div>

              {/* Slider Input */}
              <div className="flex items-center gap-3">
                <span className="text-[10px] text-natural-sub font-mono">{fmt(50)}%</span>
                <input
                  type="range"
                  min="0.5"
                  max="1.2"
                  step="0.05"
                  value={scale}
                  onChange={(e) => setScale(parseFloat(e.target.value))}
                  className="flex-1 accent-amber-600 h-2 bg-natural-border rounded-lg cursor-pointer"
                  id="slider-print-scale"
                />
                <span className="text-[10px] text-natural-sub font-mono">{fmt(120)}%</span>
              </div>

              {/* Quick Scale Presets */}
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-[10px] text-natural-sub font-bold">
                  {tr('پیش‌تنظیم‌ها:', 'قوالب سريعة:', 'Presets:')}
                </span>
                {[
                  { label: tr('۶۰٪ (بسیار فشرده)', '٦٠٪ (مضغوط جداً)', '60% (Compact)'), value: 0.6 },
                  { label: tr('۷۵٪ (فشرده)', '٧٥٪ (مضغوط)', '75% (Tight)'), value: 0.75 },
                  { label: tr('۸۵٪ (بهینه A4)', '٨٥٪ (مثالي A4)', '85% (Optimal A4)'), value: 0.85 },
                  { label: tr('۱۰۰٪ (عادی)', '١٠٠٪ (عادي)', '100% (Normal)'), value: 1.0 },
                ].map((p) => (
                  <button
                    key={p.value}
                    type="button"
                    onClick={() => setScale(p.value)}
                    className={`px-2.5 py-1 text-[11px] rounded-lg border font-bold transition-all cursor-pointer ${
                      Math.abs(scale - p.value) < 0.01
                        ? 'bg-amber-600 text-white border-amber-700 shadow-2xs'
                        : 'bg-white text-natural-dark border-natural-border hover:bg-natural-footer'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Target Member Lineage Picker */}
            <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-xl space-y-2 relative">
              <label className="text-xs font-bold text-amber-950 flex items-center justify-between">
                <span>
                  {tr(
                    'تمرکز نسب‌نامه و شجره چاپی روی عضو:',
                    'تركيز شجرة الطباعة على العضو:',
                    'Focus Printable Tree on Member:'
                  )}
                </span>
                <span className="text-[10px] text-amber-800 font-mono">
                  {tr(
                    `${fmt(Object.keys(members).length)} عضو ثبت‌شده`,
                    `${fmt(Object.keys(members).length)} عضو مسجل`,
                    `${fmt(Object.keys(members).length)} members`
                  )}
                </span>
              </label>

              {activeTargetMember && activeTargetName ? (
                <div className="p-2.5 bg-white border border-amber-300 rounded-xl flex items-center justify-between shadow-2xs">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-full bg-amber-500 text-slate-950 font-black flex items-center justify-center text-xs">
                      {(activeTargetName.firstName || '?').charAt(0)}
                    </div>
                    <div>
                      <span className="text-xs font-black text-amber-950 block">
                        {activeTargetName.firstName} {activeTargetName.lastName}
                      </span>
                      <span className="text-[10px] text-amber-800 block">
                        {activeTargetMember.fatherId && members[activeTargetMember.fatherId]
                          ? (() => {
                              const f = members[activeTargetMember.fatherId];
                              const fName = isFemaleMemberLocked(f, members, isPrivacyUnlocked)
                                ? getMaskedRelativeLabel(isMotherWithOutsideSpouse(f, members) ? 'mother' : 'lady', language, false)
                                : getLocalizedMemberFirstLast(f, language).firstName;
                              return tr(`فرزند ${fName}`, `نجل ${fName}`, `Child of ${fName}`);
                            })()
                          : tr('ریشه تبار / نیای نخستین', 'جذر النسب / الجد الأكبر', 'Lineage Root / Forefather')}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setIsSearchOpen(true);
                      setSearchQuery('');
                    }}
                    className="px-2.5 py-1 bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1"
                    id="btn-change-print-target-member"
                  >
                    <Search className="w-3.5 h-3.5" />
                    <span>{tr('تغییر شخص', 'تغيير الشخص', 'Change Member')}</span>
                  </button>
                </div>
              ) : null}

              {/* Search Field when open */}
              {isSearchOpen && (
                <div className="relative mt-2">
                  <Search className={`w-4 h-4 text-amber-700 absolute top-2.5 ${isRtl ? 'right-3' : 'left-3'}`} />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={tr('جستجوی نام یا نام خانوادگی...', 'ابحث بالاسم أو اسم العائلة...', 'Search by name or surname...')}
                    className={`w-full ${isRtl ? 'pr-9 pl-8 text-right' : 'pl-9 pr-8 text-left'} py-2 bg-white border border-amber-400 rounded-xl text-xs font-bold text-amber-950 placeholder-amber-700/60 focus:ring-2 focus:ring-amber-500 outline-none shadow-sm`}
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => setIsSearchOpen(false)}
                    className={`absolute top-2.5 text-amber-700 hover:text-amber-950 cursor-pointer ${isRtl ? 'left-2.5' : 'right-2.5'}`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>

                  <div className="absolute top-full right-0 left-0 mt-1 bg-white border border-amber-300 rounded-xl shadow-xl max-h-48 overflow-y-auto z-50 divide-y divide-amber-100 p-1">
                    {searchResults.map((m) => {
                      const isProtected = isFemaleMemberLocked(m, members, isPrivacyUnlocked);
                      const locName = isProtected
                        ? { firstName: getDisplayMemberName(m, members, isPrivacyUnlocked, language), lastName: '' }
                        : getLocalizedMemberFirstLast(m, language);
                      const f = m.fatherId && members[m.fatherId] ? members[m.fatherId] : null;
                      const fLoc = f && !isFemaleMemberLocked(f, members, isPrivacyUnlocked)
                        ? getLocalizedMemberFirstLast(f, language)
                        : null;

                      return (
                        <button
                          key={`search_print_member_${m.id}`}
                          type="button"
                          onClick={() => {
                            setTargetMemberId(m.id);
                            setIsSearchOpen(false);
                            setSearchQuery('');
                          }}
                          className={`w-full p-2 ${isRtl ? 'text-right' : 'text-left'} hover:bg-amber-50 rounded-lg flex items-center justify-between transition-colors cursor-pointer`}
                        >
                          <div>
                            <span className="text-xs font-bold text-natural-dark block">
                              {locName.firstName} {locName.lastName}{' '}
                              {fLoc
                                ? tr(`(فرزند: ${fLoc.firstName})`, `(نجل: ${fLoc.firstName})`, `(Child of: ${fLoc.firstName})`)
                                : tr('(ریشه تبار)', '(جذر النسب)', '(Root)')}
                            </span>
                            <span className="text-[10px] text-natural-sub">
                              {fLoc
                                ? tr(
                                    `فرزند ${fLoc.firstName} ${fLoc.lastName}`,
                                    `نجل ${fLoc.firstName} ${fLoc.lastName}`,
                                    `Child of ${fLoc.firstName} ${fLoc.lastName}`
                                  )
                                : tr('ریشه تبار', 'جذر النسب', 'Lineage Root')}
                            </span>
                          </div>
                          {targetMemberId === m.id && <Check className="w-3.5 h-3.5 text-amber-600" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Include Header Toggle */}
              <div className="flex items-center justify-between pt-2 border-t border-amber-500/20 text-xs">
                <label className="flex items-center gap-2 cursor-pointer font-bold text-amber-950">
                  <input
                    type="checkbox"
                    checked={includeHeader}
                    onChange={(e) => setIncludeHeader(e.target.checked)}
                    className="w-4 h-4 text-amber-600 rounded border-amber-300 focus:ring-amber-500 cursor-pointer"
                    id="checkbox-include-header-in-print"
                  />
                  <span>
                    {tr(
                      'نمایش سربرگ رسمی، نشان خاندان و تاریخ چاپ در بالای برگه',
                      'إظهار الترويسة الرسمية وشعار العائلة وتاريخ الطباعة أعلى الورقة',
                      'Show official family crest header and print date on page'
                    )}
                  </span>
                </label>
              </div>
            </div>
          </div>

          {/* Paper Sheet Simulator Preview */}
          <div className="flex flex-col items-center justify-center">
            <div className="text-xs font-bold text-natural-sub mb-2 flex items-center gap-1.5 flex-wrap justify-center">
              <span>{tr('پیش‌نمایش شبیه‌ساز ابعاد برگه A4:', 'معاينة أبعاد ورقة A4:', 'A4 Sheet Layout Preview:')}</span>
              <span className="font-mono text-primary font-black">
                {orientation === 'landscape'
                  ? tr('افقی (Landscape)', 'أفقي', 'Landscape')
                  : tr('عمودی (Portrait)', 'عمودي', 'Portrait')}{' '}
                | {tr('حاشیه', 'الهامش', 'Margin')} {marginLabel}
              </span>
            </div>

            <div
              className={`w-full bg-white border-2 border-amber-300/80 rounded-2xl shadow-md transition-all relative overflow-hidden flex flex-col justify-between ${
                orientation === 'landscape' ? 'aspect-[1.414/1] max-w-2xl' : 'aspect-[1/1.414] max-w-sm'
              }`}
              style={{
                padding: margins === 'none' ? '6px' : margins === 'narrow' ? '14px' : '22px',
                backgroundColor: '#fafaf9',
              }}
              id="print-sheet-preview-frame"
            >
              {/* Sheet Header */}
              {includeHeader && (
                <div className="border-b-2 border-amber-800/30 pb-2 mb-2 flex items-center justify-between shrink-0">
                  <div className="flex items-center gap-2">
                    <div className="w-6 h-6 rounded-lg bg-amber-800 text-amber-100 flex items-center justify-center font-black text-xs">
                      {language === 'en' ? 'S' : 'ش'}
                    </div>
                    <div>
                      <h3 className="text-[11px] font-black text-amber-950 leading-none">
                        {tr(
                          'شجره‌نامه و نسب‌نامه رسمی خاندان',
                          'شجرة النسب الرسمية لعائلة الصديقي',
                          'Official Seddiqi Family Lineage Chart'
                        )}
                      </h3>
                      {activeTargetName && (
                        <p className="text-[9px] text-amber-800 font-bold mt-0.5">
                          {tr('نسب‌نامه مربوط به:', 'نسب:', 'Focused Lineage:')}{' '}
                          {activeTargetName.firstName} {activeTargetName.lastName}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className={`${isRtl ? 'text-left' : 'text-right'} text-[9px] text-amber-900/80 font-bold font-mono`}>
                    <div>
                      {tr('تاریخ:', 'التاريخ:', 'Date:')} {formattedTodayDate}
                    </div>
                    <div>
                      {tr('اعضا:', 'الأعضاء:', 'Members:')} {fmt(Object.keys(members).length)}
                    </div>
                  </div>
                </div>
              )}

              {/* Sheet Content Body with Scale Applied */}
              <div
                className="flex-1 border border-dashed border-amber-300/70 rounded-xl bg-white/80 p-3 flex flex-col items-center justify-center text-center relative overflow-hidden transition-all"
                style={{
                  transform: `scale(${scale})`,
                  transformOrigin: 'center center',
                }}
              >
                <Trees className="w-16 h-16 text-amber-200/30 absolute inset-0 m-auto pointer-events-none" />
                <div className="relative z-10 space-y-1.5">
                  <div className="inline-block px-3 py-1 bg-amber-600 text-white rounded-lg text-[10px] font-black shadow-xs">
                    {activeTargetName
                      ? `${activeTargetName.firstName} ${activeTargetName.lastName}`
                      : tr('شجره‌نامه کل خاندان', 'شجرة العائلة الكاملة', 'Full Family Tree')}
                  </div>
                  <p className="text-[10px] text-natural-sub font-bold">
                    {tr(
                      `محتوای شجره با مقیاس ${fmt(Math.round(scale * 100))}٪ درون برگه ${paperSize} جای‌گذاری می‌شود.`,
                      `سيتم ضبط محتوى الشجرة بمقياس ${fmt(Math.round(scale * 100))}٪ داخل ورقة ${paperSize}.`,
                      `Tree content will fit onto ${paperSize} paper at ${fmt(Math.round(scale * 100))}% scale.`
                    )}
                  </p>
                </div>
              </div>

              {/* Sheet Footer */}
              <div className="pt-2 mt-2 border-t border-amber-800/20 flex justify-between items-center text-[8px] text-amber-900/70 font-bold shrink-0">
                <span>
                  {tr('سامانه شجره‌نامه الکترونیک', 'بوابة شجرة العائلة الرقمية', 'Digital Family Lineage System')}
                </span>
                <span>
                  {tr('اندازه:', 'الحجم:', 'Size:')} {paperSize} | {tr('جهت:', 'الاتجاه:', 'Orient:')}{' '}
                  {orientation === 'landscape'
                    ? tr('افقی', 'أفقي', 'Landscape')
                    : tr('عمودی', 'عمودي', 'Portrait')}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer Actions */}
        <div className="p-4 border-t border-natural-border/60 bg-natural-footer/30 flex flex-wrap justify-between items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-white hover:bg-natural-footer border border-natural-border text-natural-dark text-xs font-bold rounded-xl transition-all cursor-pointer"
            id="btn-cancel-print-setup"
          >
            {tr('انصراف', 'إلغاء', 'Cancel')}
          </button>

          <button
            type="button"
            onClick={handlePrintSubmit}
            className="px-6 py-2.5 bg-primary hover:bg-primary-hover text-white text-xs font-black rounded-xl transition-all cursor-pointer flex items-center gap-2 shadow-md active:scale-95"
            id="btn-execute-print-with-config"
          >
            <Printer className="w-4 h-4 text-white" />
            <span>{tr('چاپ و ذخیره PDF', 'طباعة وحفظ كملف PDF', 'Print & Save as PDF')}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
