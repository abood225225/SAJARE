/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import { X, ChevronLeft, ChevronRight, Play, Pause, User, Share2, Check, MapPin, Briefcase, Calendar, ExternalLink } from 'lucide-react';
import { FamilyMember } from '../types';
import { useLanguage } from '../utils/i18n';
import { formatLocalizedDigits, getLocalizedMemberFullName, getLocalizedText } from '../utils/nameTransliteration';
import { isFemaleMemberLocked, useGenderPrivacyUnlocked } from '../utils/genderPrivacy';
import { buildMemberShareUrl } from '../utils/urlRouting';

interface LineageStoryModalProps {
  isOpen: boolean;
  memberId: string | null;
  members: Record<string, FamilyMember>;
  onClose: () => void;
  onSelectMember: (memberId: string) => void;
}

const SLIDE_DURATION_MS = 5200;

export default function LineageStoryModal({
  isOpen,
  memberId,
  members,
  onClose,
  onSelectMember,
}: LineageStoryModalProps) {
  const { language, dir, isRtl, tr } = useLanguage();
  const isGenderUnlocked = useGenderPrivacyUnlocked();
  const toDigits = (val: number | string) => formatLocalizedDigits(val, language);

  const [step, setStep] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [copied, setCopied] = useState(false);

  // Build ordered lineage chain from root ancestor down to target member
  const lineageChain = useMemo<FamilyMember[]>(() => {
    if (!memberId || !members[memberId]) return [];
    const chain: FamilyMember[] = [];
    const visited = new Set<string>();
    let cur: FamilyMember | undefined = members[memberId];
    while (cur && !visited.has(cur.id) && chain.length < 30) {
      visited.add(cur.id);
      chain.push(cur);
      if (cur.fatherId && members[cur.fatherId]) {
        cur = members[cur.fatherId];
      } else if (cur.motherId && members[cur.motherId]) {
        cur = members[cur.motherId];
      } else {
        break;
      }
    }
    return chain.reverse();
  }, [memberId, members]);

  useEffect(() => {
    if (isOpen) {
      setStep(0);
      setIsPlaying(true);
      setCopied(false);
    }
  }, [isOpen, memberId]);

  useEffect(() => {
    if (!isOpen || !isPlaying || lineageChain.length <= 1) return;
    const timer = window.setInterval(() => {
      setStep((prev) => {
        if (prev >= lineageChain.length - 1) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, SLIDE_DURATION_MS);
    return () => window.clearInterval(timer);
  }, [isOpen, isPlaying, lineageChain.length]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === ' ') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (e.key === 'ArrowLeft') {
        if (isRtl) setStep((s) => Math.min(lineageChain.length - 1, s + 1));
        else setStep((s) => Math.max(0, s - 1));
      } else if (e.key === 'ArrowRight') {
        if (isRtl) setStep((s) => Math.max(0, s - 1));
        else setStep((s) => Math.min(lineageChain.length - 1, s + 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, isRtl, lineageChain.length, onClose]);

  if (!isOpen || lineageChain.length === 0) return null;

  const current = lineageChain[Math.min(step, lineageChain.length - 1)];
  const isLocked = isFemaleMemberLocked(current, members, isGenderUnlocked);
  const fullName = isLocked
    ? tr('والده محترمه (نام محفوظ)', 'والدة كريمة (الاسم محفوظ)', 'Protected Member')
    : getLocalizedMemberFullName(current, language);
  const prevMember = step > 0 ? lineageChain[step - 1] : null;
  const prevName =
    prevMember && !isFemaleMemberLocked(prevMember, members, isGenderUnlocked)
      ? getLocalizedText(prevMember.firstName, language)
      : '';

  const birthText = !isLocked ? (current.birthDateShamsi || current.birthDate || '') : '';
  const deathText = !isLocked && current.isDeceased ? (current.deathDateShamsi || current.deathDate || '') : '';
  const lifeSpan = [birthText, current.isDeceased ? deathText || tr('درگذشته', 'متوفى', 'Deceased') : tr('در قید حیات', 'على قيد الحياة', 'Living')]
    .filter(Boolean)
    .join(' — ');

  const handleCopyFullLineage = async () => {
    const names = lineageChain.map((m) =>
      isFemaleMemberLocked(m, members, isGenderUnlocked)
        ? tr('والده محترمه', 'والدة كريمة', 'Protected')
        : getLocalizedMemberFullName(m, language)
    );
    const targetUrl = buildMemberShareUrl(lineageChain[lineageChain.length - 1], members, {
      isLocked: (m) => isFemaleMemberLocked(m, members, isGenderUnlocked),
    });
    const text = `سلسله‌نسب ${names[names.length - 1]}:\n${names.join(' ← ')}\n\n${targetUrl}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: `داستان نسب ${names[names.length - 1]}`, text, url: targetUrl });
        return;
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {}
  };

  return (
    <div
      dir={dir}
      className="fixed inset-0 z-[10100] bg-gradient-to-br from-[#0A1E16] via-[#133326] to-[#0D221A] text-white flex flex-col justify-between p-4 sm:p-8 select-none animate-in fade-in duration-200"
      id="lineage-story-modal"
      role="dialog"
      aria-modal="true"
    >
      {/* Top Progress Bars & Controls */}
      <div className="max-w-2xl w-full mx-auto space-y-4">
        <div className="flex items-center gap-1.5">
          {lineageChain.map((m, idx) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setStep(idx)}
              className="flex-1 h-1 rounded-full bg-white/20 overflow-hidden cursor-pointer"
              aria-label={`Generation ${idx + 1}`}
            >
              <span
                className={`block h-full rounded-full transition-all duration-300 ${
                  idx < step ? 'w-full bg-amber-300' : idx === step ? 'w-full bg-white' : 'w-0'
                }`}
              />
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between gap-3">
          <div className="text-xs font-medium text-amber-200/90 tabular-nums">
            {tr(
              `داستان نسب · نسل ${toDigits(step + 1)} از ${toDigits(lineageChain.length)}`,
              `قصة النسب · الجيل ${toDigits(step + 1)} من ${toDigits(lineageChain.length)}`,
              `Lineage Story · Generation ${step + 1} of ${lineageChain.length}`
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors cursor-pointer"
              title={isPlaying ? tr('توقف', 'إيقاف', 'Pause') : tr('پخش خودکار', 'تشغيل', 'Play')}
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={handleCopyFullLineage}
              className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors cursor-pointer"
              title={copied ? tr('کپی شد', 'تم النسخ', 'Copied') : tr('اشتراک‌گذاری سلسله‌نسب', 'مشاركة النسب', 'Share lineage')}
            >
              {copied ? <Check className="w-4 h-4 text-amber-300" /> : <Share2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors cursor-pointer"
              title={tr('بستن', 'إغلاق', 'Close')}
            >
              <X className="w-4.5 h-4.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Center Editorial Slide */}
      <div className="max-w-2xl w-full mx-auto flex-1 flex flex-col items-center justify-center text-center py-8 px-2">
        <div
          key={current.id}
          className="w-full flex flex-col items-center gap-5 animate-in fade-in zoom-in-95 duration-300"
        >
          {/* Portrait Frame */}
          <div className="w-28 h-28 sm:w-36 sm:h-36 rounded-3xl bg-white/10 border border-amber-300/50 shadow-2xl overflow-hidden flex items-center justify-center">
            {current.avatar && !isLocked ? (
              <img
                src={current.avatar}
                alt={fullName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <User className="w-12 h-12 sm:w-14 sm:h-14 text-amber-200/80" />
            )}
          </div>

          <div className="space-y-2 max-w-xl">
            <div className="text-xs sm:text-sm font-medium text-amber-200/85">
              {prevMember
                ? `${tr('فرزند', 'نجل', 'Child of')} ${prevName || '—'}`
                : tr('سرشاخه و جد اصلی در این مسیر', 'الجد الأعلى في هذا المسار', 'Root Ancestor in Path')}
            </div>
            <h2 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight leading-snug heading-balance">
              {fullName}
            </h2>
            {lifeSpan && (
              <div className="inline-flex items-center gap-2 text-xs sm:text-sm text-emerald-100/85 tabular-nums mt-1">
                <Calendar className="w-3.5 h-3.5 text-amber-300/85" />
                <span>{lifeSpan}</span>
              </div>
            )}
          </div>

          {!isLocked && (current.currentResidence || current.birthPlace || current.occupation) && (
            <div className="flex flex-wrap items-center justify-center gap-4 text-xs sm:text-sm text-emerald-100/80">
              {(current.currentResidence || current.birthPlace) && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-amber-300" />
                  <span>{getLocalizedText(current.currentResidence || current.birthPlace || '', language)}</span>
                </span>
              )}
              {current.occupation && (
                <span className="inline-flex items-center gap-1.5">
                  <Briefcase className="w-3.5 h-3.5 text-amber-300" />
                  <span>{getLocalizedText(current.occupation, language)}</span>
                </span>
              )}
            </div>
          )}

          {!isLocked && current.bio && (
            <p className="text-sm sm:text-[15px] text-emerald-50/80 leading-relaxed max-w-lg line-clamp-4">
              {current.bio}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => {
                onSelectMember(current.id);
                onClose();
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-300/95 hover:bg-amber-200 text-[#122e23] text-xs font-extrabold transition-colors cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>{tr('مشاهده پروفایل', 'عرض الملف', 'View Profile')}</span>
            </button>
            {step === lineageChain.length - 1 && (
              <button
                type="button"
                onClick={handleCopyFullLineage}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold border border-white/20 transition-colors cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-amber-300" /> : <Share2 className="w-3.5 h-3.5" />}
                <span>{copied ? tr('متن نسب کپی شد', 'تم النسخ', 'Lineage copied') : tr('ارسال سلسله‌نسب', 'مشاركة النسب', 'Share Lineage')}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Navigation Bar */}
      <div className="max-w-2xl w-full mx-auto flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => setStep((s) => Math.max(0, s - 1))}
          disabled={step === 0}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-35 text-xs font-bold transition-colors cursor-pointer"
        >
          {isRtl ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          <span>{tr('نسل قبل', 'الجيل السابق', 'Previous')}</span>
        </button>

        <span className="text-xs text-emerald-100/65 hidden sm:inline truncate max-w-[260px]">
          {lineageChain.length > 1
            ? tr('برای حرکت از دکمه‌ها یا کلیدهای جهت‌نما استفاده کنید', 'استخدم الأزرار أو الأسهم للتنقل', 'Use buttons or arrow keys to step through')
            : ''}
        </span>

        <button
          type="button"
          onClick={() => {
            if (step < lineageChain.length - 1) setStep((s) => s + 1);
            else onClose();
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold transition-colors cursor-pointer"
        >
          <span>{step < lineageChain.length - 1 ? tr('نسل بعد', 'الجيل التالي', 'Next') : tr('پایان', 'إنهاء', 'Done')}</span>
          {isRtl ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );
}
