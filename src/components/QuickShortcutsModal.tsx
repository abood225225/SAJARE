/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { X, Keyboard, Search, Users, Compass, ZoomIn, Sliders, Trees, List, GitBranch } from 'lucide-react';
import { useLanguage } from '../utils/i18n';
import { formatLocalizedDigits } from '../utils/nameTransliteration';

interface QuickShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenSearch?: () => void;
  onOpenTheme?: () => void;
  onOpenAccessibility?: () => void;
  onOpenKinship?: () => void;
}

export default function QuickShortcutsModal({ 
  isOpen, 
  onClose,
  onOpenSearch,
  onOpenTheme,
  onOpenAccessibility,
  onOpenKinship,
}: QuickShortcutsModalProps) {
  const { language, dir, isRtl, tr } = useLanguage();
  const fmt = (val: string | number) => formatLocalizedDigits(val, language);
  if (!isOpen) return null;

  const shortcuts = [
    { 
      key: '/', 
      desc: tr('جستجوی سریع در اعضای خانواده و رویدادها', 'بحث سريع في أفراد العائلة والأحداث', 'Quick search across family members & events'), 
      icon: <Search className="w-4 h-4 text-primary" />,
      action: onOpenSearch ? () => { onClose(); onOpenSearch(); } : undefined 
    },
    { 
      key: 'K', 
      desc: tr('محاسبه‌گر هوشمند نسبت‌های فامیلی و قرابت نسبی', 'حاسبة صلة القرابة والنسب الذكية', 'Smart kinship & family relationship calculator'), 
      icon: <GitBranch className="w-4 h-4 text-amber-600" />,
      action: onOpenKinship ? () => { onClose(); onOpenKinship(); } : undefined 
    },
    { key: 'T', desc: tr('انتقال به نمای شجره‌نامه درختی', 'الانتقال إلى عرض الشجرة التفاعلية', 'Switch to Family Tree canvas view'), icon: <Trees className="w-4 h-4 text-emerald-600" /> },
    { key: 'L', desc: tr('انتقال به نمای فهرست مشخصات اعضا', 'الانتقال إلى قائمة بيانات الأعضاء', 'Switch to Members List view'), icon: <List className="w-4 h-4 text-indigo-600" /> },
    { key: 'M', desc: tr('ورود به پنل مدیریت و تنظیمات', 'الدخول إلى لوحة الإدارة والإعدادات', 'Open Management & Settings panel'), icon: <Sliders className="w-4 h-4 text-slate-700" /> },
    { key: '+ / -', desc: tr('بزرگنمایی و کوچکنمایی بوم شجره‌نامه', 'تكبير وتصغير لوحة شجرة العائلة', 'Zoom in and out on the tree canvas'), icon: <ZoomIn className="w-4 h-4 text-primary" /> },
    { key: '0', desc: tr('تنظیم زوم روی مقیاس استاندارد ۱۰۰٪', 'إعادة ضبط التكبير إلى ١٠٠٪', `Reset zoom to standard ${fmt('100%')}`), icon: <Compass className="w-4 h-4 text-amber-600" /> },
    { key: 'Esc', desc: tr('بستن تمامی پنجره‌ها و کشوها', 'إغلاق جميع النوافذ والقوائم', 'Close all open modals and drawers'), icon: <X className="w-4 h-4 text-rose-600" /> },
  ];

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-200"
      id="shortcuts-modal-overlay"
      dir={dir}
      onClick={onClose}
    >
      <div 
        className={`bg-white dark:bg-slate-900 border border-natural-border dark:border-slate-800 rounded-3xl w-full max-w-lg p-5 sm:p-6 shadow-2xl space-y-4 animate-in zoom-in-95 duration-150 ${isRtl ? 'text-right' : 'text-left'}`}
        id="shortcuts-modal-card"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-natural-border/70 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-primary/10 text-primary rounded-xl">
              <Keyboard className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-black text-natural-dark dark:text-slate-100">
                {tr('کلیدهای میانبر و دسترسی سریع', 'اختصارات لوحة المفاتيح والوصول السريع', 'Keyboard Shortcuts & Quick Access')}
              </h3>
              <p className="text-xs text-natural-sub dark:text-slate-400">
                {tr('مرور سریع بخش‌های مختلف سایت بدون نیاز به استفاده از ماوس', 'تصفح أقسام الموقع بسرعة دون الحاجة للماوس', 'Navigate sections quickly without using the mouse')}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 hover:bg-natural-footer dark:hover:bg-slate-800 rounded-xl text-natural-sub cursor-pointer transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className={`space-y-2 max-h-[65vh] overflow-y-auto ${isRtl ? 'pr-1' : 'pl-1'}`}>
          {shortcuts.map((sc, idx) => (
            <div
              key={`sc_${idx}`}
              onClick={() => sc.action && sc.action()}
              className={`flex items-center justify-between p-2.5 bg-natural-footer/30 dark:bg-slate-800/50 rounded-xl border border-natural-border/50 dark:border-slate-700/50 hover:bg-natural-footer/60 transition-colors ${
                sc.action ? 'cursor-pointer hover:border-primary/40 active:scale-[0.99]' : ''
              }`}
            >
              <div className="flex items-center gap-2.5 text-xs font-bold text-natural-dark dark:text-slate-200">
                {sc.icon}
                <span>{sc.desc}</span>
              </div>

              <kbd dir="ltr" className="px-2.5 py-1 bg-white dark:bg-slate-700 border border-natural-border/80 dark:border-slate-600 rounded-lg text-xs font-mono font-black text-natural-dark dark:text-slate-100 shadow-2xs">
                {sc.key}
              </kbd>
            </div>
          ))}
        </div>

        <div className="pt-2 border-t border-natural-border/70 dark:border-slate-800 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 bg-primary text-white rounded-xl text-xs font-black hover:bg-primary-hover transition-colors cursor-pointer shadow-xs"
          >
            {tr('متوجه شدم', 'حسناً', 'Got it')}
          </button>
        </div>
      </div>
    </div>
  );
}
