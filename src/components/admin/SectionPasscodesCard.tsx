/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  HeartHandshake,
  KeyRound,
  Lock,
  LockOpen,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Unlock,
  UserCog,
} from 'lucide-react';
import { PasscodeLocksMap, PasscodeSectionKey, DEFAULT_PASSCODE_LOCKS } from '../../types';
import { subscribeToPasscodeLocks, getCachedPasscodeLocks } from '../../firebase';
import { updateSectionPasscode } from '../../utils/sectionSecurity';
import { useLanguage } from '../../utils/i18n';

interface SectionMeta {
  key: PasscodeSectionKey;
  title: string;
  desc: string;
  defaultHint: string;
  canRemove: boolean;
  icon: React.ComponentType<{ className?: string }>;
  accentClass: string;
}

export default function SectionPasscodesCard() {
  const { tr } = useLanguage();
  const [locks, setLocks] = useState<PasscodeLocksMap>(() => getCachedPasscodeLocks());
  const [draftPasscodes, setDraftPasscodes] = useState<Record<PasscodeSectionKey, string>>({
    super: '',
    editor: '',
    privacy: '',
    charity: '',
  });
  const [showPlain, setShowPlain] = useState<Record<PasscodeSectionKey, boolean>>({
    super: false,
    editor: false,
    privacy: false,
    charity: false,
  });
  const [busySection, setBusySection] = useState<PasscodeSectionKey | null>(null);
  const [confirmRemoveSection, setConfirmRemoveSection] = useState<PasscodeSectionKey | null>(null);
  const [pendingAuthAction, setPendingAuthAction] = useState<{
    section: PasscodeSectionKey;
    mode: 'set' | 'remove' | 'reset_default';
    newPasscode?: string;
  } | null>(null);
  const [currentSuperPasscodeDraft, setCurrentSuperPasscodeDraft] = useState('');
  const [feedback, setFeedback] = useState<{
    section: PasscodeSectionKey;
    type: 'ok' | 'err';
    msg: string;
  } | null>(null);

  useEffect(() => {
    const unsub = subscribeToPasscodeLocks((next) => {
      setLocks(next || DEFAULT_PASSCODE_LOCKS);
    });
    return () => unsub();
  }, []);

  const sections: SectionMeta[] = [
    {
      key: 'super',
      title: tr('رمز مدیر ارشد و تنظیمات کلی', 'كلمة مرور المدير الأعلى والإعدادات', 'Super Admin & System Settings'),
      desc: tr(
        'دسترسی کامل به کل پنل مدیریت، همگام‌سازی ابری، تغییر رمز بخش‌ها، پشتیبان‌گیری و مدیریت صندوق.',
        'وصول كامل للوحة الإدارة والمزامنة السحابية وإدارة كلمات المرور والنسخ الاحتياطي.',
        'Full access to global settings, cloud sync, passcode controls, and backups.'
      ),
      defaultHint: '225225',
      canRemove: false,
      icon: ShieldCheck,
      accentClass: 'bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300',
    },
    {
      key: 'editor',
      title: tr('رمز بخش ثبت و ویرایش اطلاعات', 'كلمة مرور قسم التعديل وإضافة الأعضاء', 'Editor & Member Registration'),
      desc: tr(
        'ورود به پنل مدیریت با سطح ویرایشگر (افزودن عضو، تایید پیشنهادها، ثبت رویدادها). قابل حذف برای دسترسی آزاد.',
        'الدخول إلى الإدارة بصلاحية محرر (إضافة أعضاء، مراجعة المقترحات). قابل للإزالة.',
        'Access to editor actions (members, proposals). Can be removed for open access.'
      ),
      defaultHint: '5869',
      canRemove: true,
      icon: UserCog,
      accentClass: 'bg-sky-50 dark:bg-sky-950/50 border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300',
    },
    {
      key: 'privacy',
      title: tr('رمز نمایش مشخصات بانوان و حریم خصوصی', 'رمز خصوصية السيدات وعرض الجميع', 'Female Member Privacy Unlock'),
      desc: tr(
        'باز کردن قفل اسامی و اطلاعات بانوان روی درخت، لیست اعضا و شناسنامه. با برداشتن رمز، نام‌ها برای همه باز می‌شود.',
        'فتح قفل أسماء وبيانات السيدات في الشجرة والقائمة. عند إزالة الرمز تصبح مكشوفة للجميع.',
        'Unlocks protected female member names & details. Removing opens visibility for everyone.'
      ),
      defaultHint: '9095',
      canRemove: true,
      icon: Lock,
      accentClass: 'bg-purple-50 dark:bg-purple-950/50 border-purple-200 dark:border-purple-800 text-purple-700 dark:text-purple-300',
    },
    {
      key: 'charity',
      title: tr('رمز مدیریت صندوق خیریه و قرض‌الحسنه', 'رمز إدارة صندوق الخيرات والقرض الحسن', 'Charity & Qard al-Hasan Fund Manager'),
      desc: tr(
        'ورود مسئول صندوق به بخش تایید فیش‌ها، ثبت وام و اقساط، مدیریت اعضا و تنظیم نمایش گزارش‌ها.',
        'دخول مسؤول الصندوق لاعتماد الإيصالات وتسجيل القروض والأقساط وإعداد التقارير.',
        'Access for Fund Manager to verify payments, issue loans, and control public reports.'
      ),
      defaultHint: '3030',
      canRemove: true,
      icon: HeartHandshake,
      accentClass: 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300',
    },
  ];

  const showSectionFeedback = (section: PasscodeSectionKey, type: 'ok' | 'err', msg: string) => {
    setFeedback({ section, type, msg });
    setTimeout(() => {
      setFeedback((prev) => (prev?.section === section ? null : prev));
    }, 4500);
  };

  const executePasscodeAction = async (
    section: PasscodeSectionKey,
    mode: 'set' | 'remove' | 'reset_default',
    newPasscode?: string,
    currentSuperPasscode?: string
  ) => {
    setBusySection(section);
    const res = await updateSectionPasscode({
      section,
      mode,
      newPasscode,
      currentSuperPasscode,
    });
    setBusySection(null);

    if (res.ok) {
      setDraftPasscodes((prev) => ({ ...prev, [section]: '' }));
      setConfirmRemoveSection(null);
      setPendingAuthAction(null);
      setCurrentSuperPasscodeDraft('');
      showSectionFeedback(
        section,
        'ok',
        mode === 'remove'
          ? tr(
              'قفل رمز این بخش برداشته شد و دسترسی بدون رمز باز است.',
              'تمت إزالة كلمة المرور لهذا القسم وأصبح متاحاً بدون رمز.',
              'Passcode lock removed; section is now accessible without a code.'
            )
          : mode === 'reset_default'
          ? tr(
              'رمز بخش به مقدار پیش‌فرض اولیه بازگردانی شد.',
              'تمت استعادة الرمز الافتراضي لهذا القسم.',
              'Passcode restored to default.'
            )
          : tr(
              'رمز جدید با رمزنگاری امن ذخیره و برای همه کاربران اعمال شد.',
              'تم حفظ كلمة المرور الجديدة وتطبيقها للجميع بنجاح.',
              'New passcode saved securely and applied globally.'
            )
      );
      return;
    }

    if (res.requiresSuperAuth) {
      setConfirmRemoveSection(null);
      setPendingAuthAction({ section, mode, newPasscode });
      showSectionFeedback(
        section,
        'err',
        currentSuperPasscode
          ? tr('رمز فعلی مدیر ارشد نادرست است.', 'كلمة مرور المدير الأعلى الحالية غير صحيحة.', 'Incorrect current Super Admin passcode.')
          : tr(
              'برای تایید تغییر در هاست، رمز فعلی مدیر ارشد را وارد کنید.',
              'لتأكيد التغيير، أدخل كلمة مرور المدير الأعلى الحالية.',
              'Enter the current Super Admin passcode to confirm this change.'
            )
      );
      return;
    }

    setConfirmRemoveSection(null);
    showSectionFeedback(
      section,
      'err',
      res.error || tr('خطا در ذخیره رمز جدید', 'تعذر حفظ كلمة المرور', 'Failed to update passcode')
    );
  };

  const handleSaveNewPasscode = async (section: PasscodeSectionKey) => {
    const val = (draftPasscodes[section] || '').trim();
    if (val.length < 4) {
      showSectionFeedback(
        section,
        'err',
        tr(
          'رمز عبور جدید باید حداقل ۴ کاراکتر باشد.',
          'يجب أن تتكون كلمة المرور من ٤ أحرف أو أرقام على الأقل.',
          'Passcode must be at least 4 characters.'
        )
      );
      return;
    }
    await executePasscodeAction(section, 'set', val);
  };

  const handleRemovePasscode = async (section: PasscodeSectionKey) => {
    await executePasscodeAction(section, 'remove');
  };

  const handleResetDefault = async (section: PasscodeSectionKey) => {
    await executePasscodeAction(section, 'reset_default');
  };

  return (
    <section
      id="card-section-passcodes-manager"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 shadow-sm"
    >
      {/* Card Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3.5">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
            <KeyRound className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">
              {tr(
                'مدیریت رمز عبور بخش‌های سایت (تغییر یا حذف رمز)',
                'إدارة كلمات مرور أقسام المنصة (تغيير أو إزالة الرمز)',
                'Section Passcodes Management (Change or Remove Locks)'
              )}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
              {tr(
                'مدیر ارشد می‌تواند رمز هر بخش را تغییر دهد، به پیش‌فرض برگرداند یا قفل رمز را کاملاً بردارد. تمامی رمزها به صورت هش‌شده ذخیره و هم‌زمان برای همه دستگاه‌ها همگام می‌شوند.',
                'يمكن للمدير الأعلى تغيير كلمة مرور أي قسم أو استعادتها أو إزالة القفل بالكامل، مع حفظها مشفرة ومزامنتها فورياً لجميع الأجهزة.',
                'Super Admin can change, reset, or remove section locks. All codes are hashed securely and synced across all devices.'
              )}
            </p>
          </div>
        </div>
      </div>

      {/* Section Rows Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        {sections.map((sec) => {
          const IconComp = sec.icon;
          const isLocked = sec.key === 'super' ? true : locks[sec.key] !== false;
          const isBusy = busySection === sec.key;
          const isPlainVisible = showPlain[sec.key];
          const secFeedback = feedback?.section === sec.key ? feedback : null;
          const isConfirmingRemove = confirmRemoveSection === sec.key;

          return (
            <div
              key={sec.key}
              id={`passcode-row-${sec.key}`}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3.5 flex flex-col justify-between gap-3"
            >
              {/* Top Info & Lock Status */}
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${sec.accentClass}`}
                  >
                    <IconComp className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-black text-slate-900 dark:text-slate-100 leading-snug">
                      {sec.title}
                    </div>
                    <p className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                      {sec.desc}
                    </p>
                  </div>
                </div>

                <span
                  className={`shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-black whitespace-nowrap ${
                    isLocked
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                      : 'bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300'
                  }`}
                >
                  {isLocked ? <Lock className="w-3 h-3" /> : <LockOpen className="w-3 h-3" />}
                  <span>
                    {isLocked
                      ? tr('قفل با رمز فعال', 'محمي برمز', 'Passcode Locked')
                      : tr('باز (بدون رمز)', 'مفتوح بدون رمز', 'Unlocked (No Passcode)')}
                  </span>
                </span>
              </div>

              {/* Controls: New Passcode Input + Save */}
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <input
                      type={isPlainVisible ? 'text' : 'password'}
                      dir="ltr"
                      value={draftPasscodes[sec.key]}
                      onChange={(e) =>
                        setDraftPasscodes((prev) => ({ ...prev, [sec.key]: e.target.value }))
                      }
                      placeholder={tr('رمز جدید (حداقل ۴ کاراکتر)...', 'رمز جديد (٤+ أحرف)...', 'New passcode (4+ chars)...')}
                      autoComplete="new-password"
                      className="w-full min-h-[40px] px-3 py-1.5 pr-9 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-primary/50"
                      id={`input-new-passcode-${sec.key}`}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setShowPlain((prev) => ({ ...prev, [sec.key]: !prev[sec.key] }))
                      }
                      title={isPlainVisible ? tr('مخفی کردن', 'إخفاء', 'Hide') : tr('نمایش', 'إظهار', 'Show')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    >
                      {isPlainVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleSaveNewPasscode(sec.key)}
                    className="min-h-[40px] px-3.5 py-1.5 bg-primary hover:bg-primary-hover disabled:opacity-50 text-white rounded-xl text-xs font-black transition-all cursor-pointer shrink-0 flex items-center gap-1.5"
                    id={`btn-save-passcode-${sec.key}`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{tr('ثبت رمز جدید', 'حفظ الرمز', 'Save Passcode')}</span>
                  </button>
                </div>

                {/* Action Row: Remove Passcode or Reset Default */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  {sec.canRemove ? (
                    isConfirmingRemove ? (
                      <div className="flex flex-wrap items-center gap-1.5 w-full p-2 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800">
                        <span className="text-[10.5px] font-bold text-rose-800 dark:text-rose-200 flex-1">
                          {tr(
                            'قفل رمز این بخش برای همه کاربران برداشته شود؟',
                            'هل تريد إزالة قفل الرمز عن هذا القسم للجميع؟',
                            'Remove passcode lock for everyone?'
                          )}
                        </span>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleRemovePasscode(sec.key)}
                          className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[10.5px] font-black cursor-pointer"
                          id={`btn-confirm-remove-passcode-${sec.key}`}
                        >
                          {tr('بله، بردار', 'نعم، أزل القفل', 'Confirm Remove')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmRemoveSection(null)}
                          className="px-2.5 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-[10.5px] font-bold cursor-pointer"
                        >
                          {tr('انصراف', 'إلغاء', 'Cancel')}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy || !isLocked}
                        onClick={() => setConfirmRemoveSection(sec.key)}
                        className="px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800/80 bg-white dark:bg-slate-900 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-700 dark:text-rose-300 disabled:opacity-45 disabled:cursor-not-allowed text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                        id={`btn-remove-passcode-${sec.key}`}
                      >
                        <Unlock className="w-3.5 h-3.5" />
                        <span>
                          {isLocked
                            ? tr('برداشتن رمز (دسترسی آزاد)', 'إزالة الرمز (دخول مفتوح)', 'Remove Lock')
                            : tr('بدون رمز فعال است', 'مفتوح حالياً', 'Already Unlocked')}
                        </span>
                      </button>
                    )
                  ) : (
                    <span className="text-[10px] text-amber-800 dark:text-amber-300 font-bold flex items-center gap-1">
                      <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {tr(
                          'برای حفاظت پایگاه داده، رمز مدیر ارشد قابل حذف کامل نیست.',
                          'لحماية قاعدة البيانات لا يمكن إزالة رمز المدير الأعلى بالكامل.',
                          'Protected: Super Admin lock cannot be removed.'
                        )}
                      </span>
                    </span>
                  )}

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleResetDefault(sec.key)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                    id={`btn-reset-passcode-${sec.key}`}
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>
                      {tr('بازگشت به پیش‌فرض', 'استعادة الافتراضي', 'Default')} ({sec.defaultHint})
                    </span>
                  </button>
                </div>

                {pendingAuthAction?.section === sec.key && (
                  <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 space-y-2">
                    <div className="text-[10.5px] font-bold text-amber-900 dark:text-amber-200">
                      {tr(
                        'تایید هویت مدیر ارشد: رمز فعلی مدیر ارشد را وارد کنید',
                        'تأكيد المدير الأعلى: أدخل كلمة المرور الحالية',
                        'Confirm Super Admin: enter current passcode'
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="password"
                        dir="ltr"
                        value={currentSuperPasscodeDraft}
                        onChange={(e) => setCurrentSuperPasscodeDraft(e.target.value)}
                        placeholder={tr('رمز فعلی مدیر ارشد...', 'كلمة مرور المدير الحالية...', 'Current Super Admin passcode...')}
                        autoComplete="current-password"
                        className="flex-1 min-h-[36px] px-2.5 py-1 bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 rounded-lg text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-400"
                      />
                      <button
                        type="button"
                        disabled={isBusy || !currentSuperPasscodeDraft.trim()}
                        onClick={() =>
                          executePasscodeAction(
                            pendingAuthAction.section,
                            pendingAuthAction.mode,
                            pendingAuthAction.newPasscode,
                            currentSuperPasscodeDraft.trim()
                          )
                        }
                        className="min-h-[36px] px-3 py-1 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white rounded-lg text-[11px] font-black cursor-pointer shrink-0"
                      >
                        {tr('تایید و ذخیره', 'تأكيد وحفظ', 'Confirm')}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPendingAuthAction(null);
                          setCurrentSuperPasscodeDraft('');
                        }}
                        className="min-h-[36px] px-2.5 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-[11px] font-bold cursor-pointer shrink-0"
                      >
                        {tr('انصراف', 'إلغاء', 'Cancel')}
                      </button>
                    </div>
                  </div>
                )}

                {secFeedback && (
                  <div
                    className={`p-2 rounded-lg text-[11px] font-bold border ${
                      secFeedback.type === 'ok'
                        ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                        : 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                    }`}
                  >
                    {secFeedback.msg}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
