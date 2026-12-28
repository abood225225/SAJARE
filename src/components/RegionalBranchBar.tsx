import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Check,
  Edit3,
  KeyRound,
  Lock,
  MapPin,
  Plus,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { RegionalBranch, RegionalBranchModule } from '../types';
import {
  buildDefaultBranchTitle,
  deleteRegionalBranch,
  getLocalizedBranchTitle,
  saveRegionalBranch,
} from '../utils/regionalBranches';

interface RegionalBranchBarProps {
  module: RegionalBranchModule;
  branches: RegionalBranch[];
  activeBranch: RegionalBranch;
  onSelectBranch: (branch: RegionalBranch) => void;
  language: 'fa' | 'ar' | 'en';
  accent?: 'emerald' | 'amber' | 'slate';
  compact?: boolean;
}

export const RegionalBranchBar: React.FC<RegionalBranchBarProps> = ({
  module,
  branches,
  activeBranch,
  onSelectBranch,
  language,
  accent = 'emerald',
  compact = false,
}) => {
  const isRtl = language !== 'en';
  const tr = (fa: string, ar: string, en: string) =>
    language === 'ar' ? ar : language === 'en' ? en : fa;

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState<RegionalBranch | null>(null);
  const [cityName, setCityName] = useState('');
  const [customTitle, setCustomTitle] = useState('');
  const [titleTouched, setTitleTouched] = useState(false);
  const [regionLabel, setRegionLabel] = useState('');
  const [managerPasscode, setManagerPasscode] = useState('');
  const [cloneTemplate, setCloneTemplate] = useState(true);
  const [latInput, setLatInput] = useState('');
  const [lngInput, setLngInput] = useState('');
  const [superPassInput, setSuperPassInput] = useState('');
  const [needsSuperPass, setNeedsSuperPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const palette = useMemo(() => {
    if (accent === 'amber') {
      return {
        barBg: 'bg-amber-950/35 border-amber-500/25',
        activeChip: 'bg-amber-500 text-stone-950 border-amber-400 shadow-sm',
        idleChip: 'bg-white/10 hover:bg-white/20 text-amber-50 border-white/15',
        addBtn: 'bg-amber-400/20 hover:bg-amber-400/30 text-amber-100 border-amber-300/35',
        badge: 'bg-amber-500/15 text-amber-200 border-amber-400/30',
      };
    }
    if (accent === 'slate') {
      return {
        barBg: 'bg-stone-900/75 border-stone-700/80',
        activeChip: 'bg-teal-600 text-white border-teal-400 shadow-sm',
        idleChip: 'bg-stone-800/80 hover:bg-stone-700 text-stone-200 border-stone-700',
        addBtn: 'bg-teal-500/20 hover:bg-teal-500/30 text-teal-100 border-teal-400/40',
        badge: 'bg-teal-500/15 text-teal-200 border-teal-400/30',
      };
    }
    return {
      barBg: 'bg-emerald-950/40 border-emerald-300/25',
      activeChip: 'bg-white text-emerald-900 border-white shadow-sm',
      idleChip: 'bg-white/10 hover:bg-white/20 text-emerald-50 border-white/20',
      addBtn: 'bg-amber-400 hover:bg-amber-300 text-emerald-950 border-amber-300 shadow-sm',
      badge: 'bg-emerald-500/20 text-emerald-100 border-emerald-300/30',
    };
  }, [accent]);

  const moduleLabel = useMemo(() => {
    if (module === 'charity') return tr('شعب صندوق خیریه', 'فروع صندوق الخيرية', 'Charity Fund Branches');
    if (module === 'quran') return tr('شعب محفل قرآن', 'فروع مجلس القرآن', 'Quran Gathering Branches');
    return tr('شعب آرامستان‌ها', 'فروع المقابر', 'Cemetery Branches');
  }, [module, language]);

  const openCreateModal = () => {
    setEditingBranch(null);
    setCityName('');
    setCustomTitle('');
    setTitleTouched(false);
    setRegionLabel('');
    setManagerPasscode('');
    setCloneTemplate(true);
    setLatInput('');
    setLngInput('');
    setSuperPassInput('');
    setNeedsSuperPass(false);
    setErrorMsg('');
    setSuccessMsg('');
    setConfirmDeleteId(null);
    setIsModalOpen(true);
  };

  const openEditModal = (branch: RegionalBranch) => {
    setEditingBranch(branch);
    setCityName(branch.cityName);
    setCustomTitle(branch.title);
    setTitleTouched(true);
    setRegionLabel(branch.regionLabel || '');
    setManagerPasscode('');
    setCloneTemplate(false);
    setLatInput(branch.coords ? String(branch.coords.lat) : '');
    setLngInput(branch.coords ? String(branch.coords.lng) : '');
    setSuperPassInput('');
    setNeedsSuperPass(false);
    setErrorMsg('');
    setSuccessMsg('');
    setConfirmDeleteId(null);
    setIsModalOpen(true);
  };

  useEffect(() => {
    if (!titleTouched && !editingBranch) {
      setCustomTitle(cityName.trim() ? buildDefaultBranchTitle(module, cityName) : '');
    }
  }, [cityName, module, titleTouched, editingBranch]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    const cleanCity = cityName.trim();
    if (cleanCity.length < 2) {
      setErrorMsg(tr('لطفاً نام شهر یا روستا را وارد کنید.', 'يرجى إدخال اسم المدينة أو القرية.', 'Please enter the city or village name.'));
      return;
    }
    if (managerPasscode.trim() && managerPasscode.trim().length < 4) {
      setErrorMsg(tr('رمز مدیر شعبه باید حداقل ۴ کاراکتر باشد.', 'يجب أن تكون كلمة مرور الفرع 4 أحرف على الأقل.', 'Branch passcode must be at least 4 characters.'));
      return;
    }
    const latNum = latInput.trim() ? Number(latInput.trim()) : NaN;
    const lngNum = lngInput.trim() ? Number(lngInput.trim()) : NaN;
    const coords =
      Number.isFinite(latNum) && Number.isFinite(lngNum)
        ? { lat: latNum, lng: lngNum }
        : undefined;

    setSubmitting(true);
    const res = await saveRegionalBranch({
      id: editingBranch?.id,
      module,
      cityName: cleanCity,
      title: customTitle.trim() || buildDefaultBranchTitle(module, cleanCity),
      regionLabel: regionLabel.trim() || undefined,
      managerPasscode: managerPasscode.trim() || undefined,
      cloneTemplate: editingBranch ? false : cloneTemplate,
      coords,
      currentSuperPasscode: superPassInput.trim() || undefined,
    });
    setSubmitting(false);

    if (!res.ok) {
      if (res.requiresSuperAuth) setNeedsSuperPass(true);
      setErrorMsg(res.error || tr('ذخیره شعبه ناموفق بود.', 'فشل حفظ الفرع.', 'Failed to save branch.'));
      return;
    }

    setSuccessMsg(
      editingBranch
        ? tr('مشخصات شعبه با موفقیت به‌روزرسانی شد.', 'تم تحديث بيانات الفرع بنجاح.', 'Branch updated successfully.')
        : tr('نسخه جدید با تمام امکانات برای این شهر ساخته شد.', 'تم إنشاء نسخة جديدة لهذه المدينة بنجاح.', 'New branch created successfully.')
    );
    if (res.branch) {
      onSelectBranch(res.branch);
    }
    setTimeout(() => {
      setIsModalOpen(false);
    }, 650);
  };

  const handleDelete = async (branch: RegionalBranch) => {
    setErrorMsg('');
    setSubmitting(true);
    const res = await deleteRegionalBranch(module, branch.id, superPassInput.trim() || undefined);
    setSubmitting(false);
    if (!res.ok) {
      if (res.requiresSuperAuth) setNeedsSuperPass(true);
      setErrorMsg(res.error || tr('حذف شعبه ناموفق بود.', 'فشل حذف الفرع.', 'Failed to delete branch.'));
      return;
    }
    const fallback = branches.find((b) => b.id === 'karian') || branches[0];
    if (fallback && activeBranch.id === branch.id) {
      onSelectBranch(fallback);
    }
    setConfirmDeleteId(null);
    setIsModalOpen(false);
  };

  return (
    <>
      <div
        dir={isRtl ? 'rtl' : 'ltr'}
        className={`w-full rounded-xl border backdrop-blur-md ${palette.barBg} px-2 py-1.5`}
      >
        <div className="flex items-center gap-2 flex-nowrap w-full min-w-0">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 flex-1 min-w-0">
            {branches.map((branch) => {
              const isSelected = branch.id === activeBranch.id;
              const fullTitle = getLocalizedBranchTitle(branch, language);
              return (
                <div key={branch.id} className="inline-flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onSelectBranch(branch)}
                    title={branch.regionLabel ? `${fullTitle} • ${branch.regionLabel}` : fullTitle}
                    className={`inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1 rounded-lg text-xs font-extrabold border transition-all whitespace-nowrap cursor-pointer ${
                      isSelected ? palette.activeChip : palette.idleChip
                    }`}
                  >
                    {branch.isDefault ? (
                      <MapPin className="w-3.5 h-3.5 shrink-0 opacity-85" />
                    ) : (
                      <Building2 className="w-3.5 h-3.5 shrink-0 opacity-85" />
                    )}
                    <span>{branch.cityName}</span>
                    {!branch.isDefault && branch.hasPasscode && (
                      <Lock className="w-3 h-3 shrink-0 opacity-75" />
                    )}
                  </button>
                  {isSelected && !branch.isDefault && (
                    <button
                      type="button"
                      onClick={() => openEditModal(branch)}
                      title={tr('ویرایش نام یا رمز مدیر این شعبه', 'تعديل اسم أو كلمة مرور الفرع', 'Edit branch or passcode')}
                      className={`inline-flex items-center justify-center min-h-[34px] min-w-[34px] p-1.5 rounded-lg border transition-all cursor-pointer shrink-0 ${palette.idleChip}`}
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={openCreateModal}
            className={`inline-flex items-center gap-1 min-h-[34px] px-2.5 sm:px-3 py-1 rounded-lg text-xs font-extrabold border transition-all shrink-0 whitespace-nowrap cursor-pointer ${palette.addBtn}`}
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span>{tr('شعبه جدید', 'فرع جديد', 'New Branch')}</span>
          </button>
        </div>
      </div>

      {isModalOpen && (
        <div
          dir={isRtl ? 'rtl' : 'ltr'}
          className="fixed inset-0 z-[1200] flex items-center justify-center bg-black/65 backdrop-blur-sm p-3 sm:p-4"
          onClick={() => !submitting && setIsModalOpen(false)}
        >
          <div
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl bg-white text-stone-900 shadow-2xl border border-stone-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-stone-100 bg-gradient-to-l from-stone-50 to-amber-50/50 rounded-t-3xl">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-sm">
                  {editingBranch ? <Edit3 className="w-4 h-4" /> : <Plus className="w-5 h-5" />}
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-extrabold text-stone-900">
                    {editingBranch
                      ? tr('ویرایش شعبه و رمز مدیریت', 'تعديل الفرع وكلمة المرور', 'Edit Branch & Passcode')
                      : tr('ساخت نسخه جدید برای شهر / روستای دیگر', 'إنشاء نسخة جديدة لمدينة أو قرية أخرى', 'Clone Module for Another City / Village')}
                  </h3>
                  <p className="text-[11px] text-stone-500 font-medium mt-0.5">{moduleLabel}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !submitting && setIsModalOpen(false)}
                className="p-2 rounded-xl text-stone-400 hover:text-stone-700 hover:bg-stone-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-5 space-y-4">
              {!editingBranch && (
                <div className="rounded-2xl bg-emerald-50 border border-emerald-200/70 p-3 text-xs text-emerald-900 leading-relaxed">
                  {tr(
                    'با ایجاد شعبه جدید، یک نسخه مستقل با تمام امکانات همین بخش (اعضا، گزارش‌ها، درگاه پرداخت آنلاین بانکی یا نقشه اختصاصی) برای شهر انتخاب‌شده ساخته می‌شود و می‌توانید رمز مدیریت جداگانه برای مسئول همان شهر تعیین کنید.',
                    'عند إنشاء فرع جديد، يتم إنشاء نسخة مستقلة بجميع المزايا لهذه المدينة مع إمكانية تعيين كلمة مرور خاصة لمديرها.',
                    'Creating a new branch spins up an independent copy with all features of this module and its own separate manager passcode.'
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1.5">
                  {tr('نام شهر یا روستا *', 'اسم المدينة أو القرية *', 'City or Village Name *')}
                </label>
                <input
                  type="text"
                  required
                  value={cityName}
                  onChange={(e) => setCityName(e.target.value)}
                  placeholder={tr('مثلاً: هرم، بلغان، اوز، لار، جویم...', 'مثال: هرم، بلغان، أوز، لار...', 'e.g. Horm, Bolghan, Evaz, Lar...')}
                  className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1.5">
                  {tr('عنوان کامل نمایشی (به‌صورت خودکار کامل می‌شود)', 'العنوان الكامل المعروض', 'Full Display Title')}
                </label>
                <input
                  type="text"
                  value={customTitle}
                  onChange={(e) => {
                    setTitleTouched(true);
                    setCustomTitle(e.target.value);
                  }}
                  placeholder={buildDefaultBranchTitle(module, cityName || tr('شهر جدید', 'المدينة الجديدة', 'New City'))}
                  className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm font-semibold focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-stone-700 mb-1.5">
                  {tr('نام بخش / استان (اختیاری)', 'اسم المنطقة / المحافظة (اختياري)', 'Region / Province (optional)')}
                </label>
                <input
                  type="text"
                  value={regionLabel}
                  onChange={(e) => setRegionLabel(e.target.value)}
                  placeholder={tr('مثلاً: شهرستان جویم، فارس', 'مثال: محافظة فارس', 'e.g. Fars Province')}
                  className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 outline-none"
                />
              </div>

              <div>
                <label className="flex items-center gap-1.5 text-xs font-bold text-stone-700 mb-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-amber-600" />
                  <span>
                    {editingBranch
                      ? tr('رمز عبور جدید مدیر این شعبه (اگر نمی‌خواهید عوض شود خالی بگذارید)', 'كلمة مرور جديدة لمدير الفرع (اختياري)', 'New Manager Passcode (leave blank to keep)')
                      : tr('رمز عبور اختصاصی مدیر این شعبه', 'كلمة مرور خاصة لمدير هذا الفرع', 'Dedicated Manager Passcode')}
                  </span>
                </label>
                <input
                  type="password"
                  autoComplete="new-password"
                  value={managerPasscode}
                  onChange={(e) => setManagerPasscode(e.target.value)}
                  placeholder={tr('حداقل ۴ کاراکتر (به مدیر همین شهر تحویل داده می‌شود)', '4 أحرف على الأقل', 'At least 4 characters')}
                  className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-amber-500 focus:ring-2 focus:ring-amber-200 outline-none"
                />
                <p className="text-[11px] text-stone-500 mt-1">
                  {tr(
                    'مدیر ارشد سایت همیشه با رمز مدیریت اصلی خود نیز به همه شعب دسترسی دارد.',
                    'يمكن لمدير الموقع الرئيسي الدخول إلى جميع الفروع أيضاً.',
                    'The site Super Admin can always access every branch using the main passcode.'
                  )}
                </p>
              </div>

              {module === 'cemetery' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      {tr('عرض جغرافیایی (اختیاری)', 'خط العرض (اختياري)', 'Latitude (optional)')}
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={latInput}
                      onChange={(e) => setLatInput(e.target.value)}
                      placeholder="28.055825"
                      className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs font-mono focus:border-teal-500 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1">
                      {tr('طول جغرافیایی (اختیاری)', 'خط الطول (اختياري)', 'Longitude (optional)')}
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={lngInput}
                      onChange={(e) => setLngInput(e.target.value)}
                      placeholder="53.702447"
                      className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs font-mono focus:border-teal-500 outline-none"
                    />
                  </div>
                </div>
              )}

              {!editingBranch && (
                <label className="flex items-start gap-2.5 rounded-xl bg-stone-50 border border-stone-200 p-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cloneTemplate}
                    onChange={(e) => setCloneTemplate(e.target.checked)}
                    className="mt-0.5 rounded text-emerald-600 focus:ring-emerald-500"
                  />
                  <span className="text-xs text-stone-700 leading-relaxed">
                    {tr(
                      'کپی ساختار و تنظیمات عمومی از نسخه کاریان (بدون کپی شماره کارت، درگاه بانکی یا اطلاعات شخصی اعضا)',
                      'نسخ القالب والإعدادات العامة من نسخة كاريان (بدون بيانات مالية أو شخصية)',
                      'Copy general layout & rules from Karian (never copies bank info or private member records)'
                    )}
                  </span>
                </label>
              )}

              {needsSuperPass && (
                <div className="rounded-2xl bg-amber-50 border border-amber-300 p-3.5 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                    <ShieldCheck className="w-4 h-4 text-amber-700" />
                    <span>
                      {tr(
                        'برای تأیید نهایی، رمز عبور مدیر ارشد سایت را وارد کنید:',
                        'أدخل كلمة مرور المدير الرئيسي للتأكيد:',
                        'Enter the Super Admin passcode to confirm:'
                      )}
                    </span>
                  </div>
                  <input
                    type="password"
                    value={superPassInput}
                    onChange={(e) => setSuperPassInput(e.target.value)}
                    placeholder={tr('رمز مدیر ارشد سایت', 'كلمة مرور المدير الرئيسي', 'Super Admin passcode')}
                    className="w-full rounded-xl border border-amber-300 bg-white px-3.5 py-2 text-sm focus:border-amber-600 outline-none"
                  />
                </div>
              )}

              {errorMsg && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                  {errorMsg}
                </div>
              )}
              {successMsg && (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-semibold text-emerald-700 flex items-center gap-1.5">
                  <Check className="w-4 h-4" />
                  {successMsg}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-100">
                {editingBranch ? (
                  confirmDeleteId === editingBranch.id ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleDelete(editingBranch)}
                        className="px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                      >
                        {tr('تأیید حذف شعبه', 'تأكيد الحذف', 'Confirm Delete')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2.5 py-2 rounded-xl bg-stone-100 text-stone-700 text-xs font-bold cursor-pointer"
                      >
                        {tr('انصراف', 'إلغاء', 'Cancel')}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(editingBranch.id)}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      {tr('حذف این شعبه', 'حذف الفرع', 'Delete Branch')}
                    </button>
                  )
                ) : (
                  <span />
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-bold cursor-pointer"
                  >
                    {tr('بستن', 'إغلاق', 'Close')}
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-extrabold shadow-sm cursor-pointer"
                  >
                    {submitting
                      ? tr('در حال ذخیره...', 'جارٍ الحفظ...', 'Saving...')
                      : editingBranch
                      ? tr('ذخیره تغییرات', 'حفظ التغييرات', 'Save Changes')
                      : tr('ایجاد شعبه جدید', 'إنشاء الفرع', 'Create Branch')}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
