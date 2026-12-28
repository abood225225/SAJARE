/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Lock, X, ShieldCheck, CheckCircle2, Loader2 } from 'lucide-react';
import { useLanguage } from '../utils/i18n';
import { verifySectionPasscode } from '../utils/sectionSecurity';

interface AdminAuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (role: 'super' | 'editor') => void;
  requiredRole?: 'editor' | 'super';
  title?: string;
  description?: string;
}

export default function AdminAuthModal({
  isOpen,
  onClose,
  onSuccess,
  requiredRole = 'editor',
  title,
  description,
}: AdminAuthModalProps) {
  const { dir, isRtl, tr } = useLanguage();
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);

  if (!isOpen) return null;

  const modalTitle = title || (
    requiredRole === 'super' 
      ? tr('ورود به بخش تنظیمات و مدیریت کلی', 'الدخول إلى الإعدادات والإدارة العامة', 'Super Admin Settings Access')
      : tr('ورود به بخش ویرایش و ثبت اطلاعات', 'الدخول إلى قسم التعديل وإدارة الأعضاء', 'Editor & Member Management Access')
  );

  const modalDescription = description || (
    requiredRole === 'super'
      ? tr(
          'جهت دسترسی به بخش تنظیمات کلی، همگام‌سازی ابری و مدیریت پایگاه داده، رمز عبور مربوطه را وارد نمایید.',
          'للوصول إلى الإعدادات العامة والمزامنة السحابية وإدارة قاعدة البيانات، يرجى إدخال كلمة المرور.',
          'Enter the administrator passcode to access global settings, cloud sync, and database management.'
        )
      : tr(
          'جهت ویرایش، افزودن عضو جدید، تغییرات نسبی و ثبت اطلاعات، رمز عبور مدیریت را وارد کنید.',
          'لتعديل الأعضاء أو إضافة أعضاء جدد وتحديث الروابط العائلية، يرجى إدخال رمز الإدارة.',
          'Enter the editor passcode to add members, edit profiles, and update lineage relationships.'
        )
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isVerifying) return;
    const trimmed = password.trim();
    setIsVerifying(true);
    try {
      const targetSection = requiredRole === 'super' ? 'super' : 'admin_login';
      const res = await verifySectionPasscode(targetSection, trimmed);
      if (res.valid && (res.role === 'super' || res.role === 'editor')) {
        if (requiredRole === 'super' && res.role !== 'super') {
          setError(
            tr(
              'رمز عبور وارد شده دسترسی به بخش تنظیمات کلی را ندارد.',
              'كلمة المرور المدخلة لا تملك صلاحية الإعدادات العامة.',
              'This passcode does not have Super Admin access.'
            )
          );
          return;
        }
        setError('');
        setPassword('');
        onSuccess(res.role);
      } else {
        setError(tr('رمز عبور وارد شده نادرست است.', 'كلمة المرور غير صحيحة.', 'Incorrect passcode.'));
      }
    } finally {
      setIsVerifying(false);
    }
  };

  return (
    <div dir={dir} className={`fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 ${isRtl ? 'text-right' : 'text-left'} animate-in fade-in duration-200`} id="admin-auth-modal-overlay">
      <div 
        className="bg-white border border-natural-border p-6 rounded-2xl shadow-2xl max-w-md w-full space-y-4 text-natural-dark animate-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
        id="admin-auth-modal-content"
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-natural-border/60 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 bg-primary/10 text-primary">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-sm text-natural-dark">{modalTitle}</h3>
              <p className="text-[10px] text-natural-sub">
                {tr('احراز هویت و ورود به بخش مدیریت', 'التحقق من الهوية والدخول للإدارة', 'Authentication & Access Guard')}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-natural-sub hover:text-natural-dark hover:bg-natural-footer/50 rounded-xl transition-all cursor-pointer"
            id="btn-close-admin-auth"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Info text */}
        <p className="text-xs text-natural-sub leading-relaxed font-medium">
          {modalDescription}
        </p>

        {/* Password Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className={`space-y-1.5 ${isRtl ? 'text-right' : 'text-left'}`}>
            <label className="text-xs font-bold text-natural-dark flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-primary" />
              <span>{tr('رمز عبور مدیریت:', 'كلمة مرور الإدارة:', 'Admin Passcode:')}</span>
            </label>
            <div className="relative">
              <input
                type="password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setError('');
                }}
                placeholder="••••••••"
                autoComplete="current-password"
                autoFocus
                className={`w-full px-4 py-2.5 border rounded-xl text-center font-mono tracking-widest text-sm bg-white focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary transition-all text-natural-dark ${
                  error ? 'border-rose-500 ring-2 ring-rose-200' : 'border-natural-border'
                }`}
              />
            </div>
            {error && (
              <p className="text-xs text-rose-600 font-bold mt-1 text-center animate-shake leading-normal">{error}</p>
            )}
          </div>

          <div className="flex items-center gap-2 pt-2">
            <button
              type="submit"
              disabled={isVerifying}
              className="flex-1 py-2.5 bg-primary hover:bg-primary-hover disabled:opacity-60 text-white rounded-xl text-xs font-bold shadow-md transition-all active:scale-95 cursor-pointer flex items-center justify-center gap-1.5"
            >
              {isVerifying ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              <span>{tr('ورود و تایید دسترسی', 'دخول وتأكيد الصلاحية', 'Sign In')}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 bg-natural-footer/50 hover:bg-natural-footer text-natural-dark rounded-xl text-xs font-bold transition-all cursor-pointer"
            >
              {tr('انصراف', 'إلغاء', 'Cancel')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
