/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  User,
  Users,
  Calendar,
  MapPin,
  Briefcase,
  Sparkles,
  ExternalLink,
  Camera,
  FileText,
  Mic,
  Send,
  ChevronLeft,
  ZoomIn
} from 'lucide-react';
import { FamilyMember } from '../types';
import PortraitLightboxModal from './PortraitLightboxModal';
import { calculateAge } from '../utils/dateHelper';
import {
  isFemaleMemberLocked,
  useGenderPrivacyUnlocked,
} from '../utils/genderPrivacy';
import { useLanguage } from '../utils/i18n';
import {
  getLocalizedMemberFullName,
  getLocalizedMemberFirstLast,
  getLocalizedText,
  formatLocalizedDigits
} from '../utils/nameTransliteration';

interface QuickPeekPopoverProps {
  member: FamilyMember;
  allMembers: Record<string, FamilyMember>;
  generationLevel?: number;
  screenPos: { x: number; y: number };
  onOpenDetail: (memberId: string) => void;
  onOpenContribution?: (memberId: string) => void;
  onOpenFacialResemblance?: (memberId: string) => void;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
}

export default function QuickPeekPopover({
  member,
  allMembers,
  generationLevel,
  screenPos,
  onOpenDetail,
  onOpenContribution: _onOpenContribution,
  onOpenFacialResemblance,
  onMouseEnter,
  onMouseLeave,
}: QuickPeekPopoverProps) {
  const { language, dir, isRtl, t, tr } = useLanguage();
  const [isPortraitOpen, setIsPortraitOpen] = useState(false);

  const isPrivacyUnlocked = useGenderPrivacyUnlocked();

  // If privacy is locked, do not display details of female members or protected mothers
  if (isFemaleMemberLocked(member, allMembers, isPrivacyUnlocked)) {
    return null;
  }

  // Compute children
  const children = Object.values(allMembers).filter(
    (m) => m.fatherId === member.id || m.motherId === member.id
  );
  const sons = children.filter((c) => c.gender === 'male');
  const daughters = children.filter((c) => c.gender === 'female');

  // Parents
  const father = member.fatherId ? allMembers[member.fatherId] : null;

  // Calculate age / lifespan localized
  const getAgeOrLifespan = () => {
    const ageObj = calculateAge(
      member.birthDate,
      member.deathDate,
      member.isDeceased,
      member.birthCalendarType || 'shamsi',
      member.deathCalendarType || 'shamsi'
    );

    if (!member.birthDate) {
      return member.isDeceased ? t('detail.deceased') : t('detail.living');
    }
    const birthYear = member.birthDate.split('/')[0];
    const birthYearStr = formatLocalizedDigits(birthYear, language);

    if (member.isDeceased) {
      if (member.deathDate) {
        const deathYearStr = formatLocalizedDigits(member.deathDate.split('/')[0], language);
        const agePart = ageObj
          ? language === 'en'
            ? ` (${ageObj.years} yrs)`
            : language === 'ar'
            ? ` (${formatLocalizedDigits(ageObj.years, 'ar')} سنة)`
            : ` (${ageObj.formattedText})`
          : '';
        return `${birthYearStr} - ${deathYearStr}${agePart}`;
      }
      return `${t('canvas.born')} ${birthYearStr} (${t('detail.deceased')})`;
    } else {
      if (ageObj) {
        return language === 'en'
          ? `${ageObj.years} yrs (${t('detail.living')})`
          : language === 'ar'
          ? `${formatLocalizedDigits(ageObj.years, 'ar')} سنة (${t('detail.living')})`
          : `${ageObj.formattedText} (${t('detail.living')})`;
      }
      return `${t('canvas.born')} ${birthYearStr} (${t('detail.living')})`;
    }
  };

  const isMale = member.gender === 'male';
  const POPOVER_WIDTH = 320;
  const POPOVER_HEIGHT = 280;

  const left = Math.max(16, Math.min(window.innerWidth - POPOVER_WIDTH - 16, screenPos.x - POPOVER_WIDTH / 2));
  const showAbove = screenPos.y > POPOVER_HEIGHT + 40;
  const top = showAbove ? screenPos.y - POPOVER_HEIGHT - 12 : screenPos.y + 24;

  const fullName = getLocalizedMemberFullName(member, language);
  const fatherFirst = father && !isFemaleMemberLocked(father, allMembers, isPrivacyUnlocked)
    ? getLocalizedMemberFirstLast(father, language).firstName
    : '';

  return (
    <div
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      style={{
        position: 'fixed',
        left: `${left}px`,
        top: `${top}px`,
        width: `${POPOVER_WIDTH}px`,
        zIndex: 9999,
      }}
      className={`bg-white/95 dark:bg-slate-900/95 backdrop-blur-md rounded-2xl shadow-2xl border-2 border-amber-500/40 dark:border-amber-500/30 p-3.5 space-y-2.5 animate-in fade-in zoom-in-95 duration-150 pointer-events-auto ${isRtl ? 'text-right' : 'text-left'}`}
      id={`quick-peek-popover-${member.id}`}
      dir={dir}
    >
      {/* Popover Header */}
      <div className="flex items-center gap-2.5 border-b border-natural-border/60 dark:border-slate-800 pb-2.5">
        <div className="relative shrink-0">
          {member.avatar ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIsPortraitOpen(true);
              }}
              className={`group relative w-14 h-14 rounded-xl overflow-hidden border-2 shadow-xs cursor-pointer transition-transform hover:scale-105 active:scale-95 ${
                isMale ? 'border-amber-500' : 'border-rose-400'
              }`}
              title={tr('کلیک برای بزرگ‌نمایی و شفاف‌سازی عکس', 'انقر لتكبير وتحسين الصورة', 'Click to enlarge & enhance photo')}
              id={`btn-peek-zoom-portrait-${member.id}`}
            >
              <img
                src={member.avatar}
                alt={fullName}
                className="w-full h-full object-cover"
              />
              <span className="absolute bottom-0.5 right-0.5 w-5 h-5 rounded-md bg-black/60 group-hover:bg-amber-500 text-white group-hover:text-stone-950 flex items-center justify-center transition-colors">
                <ZoomIn className="w-3 h-3" />
              </span>
            </button>
          ) : (
            <div
              className={`w-14 h-14 rounded-xl flex items-center justify-center font-black text-sm border-2 shadow-xs ${
                isMale
                  ? 'bg-amber-100 text-amber-800 border-amber-500'
                  : 'bg-rose-100 text-rose-800 border-rose-400'
              }`}
            >
              <User className="w-6 h-6" />
            </div>
          )}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-1">
            <h4 className="text-sm font-black text-natural-dark dark:text-white truncate">
              {fullName}
            </h4>
            {generationLevel && (
              <span className="text-[9.5px] font-black bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border border-amber-300/60 dark:border-amber-700/60 px-1.5 py-0.5 rounded-md shrink-0">
                {t('canvas.generationLabel', { n: formatLocalizedDigits(generationLevel, language) })}
              </span>
            )}
          </div>

          <div className="text-[11px] font-bold text-amber-800 dark:text-amber-300 truncate">
            {getAgeOrLifespan()}
          </div>

          {member.clan && (
            <div className="text-[9.5px] text-natural-sub dark:text-slate-400 truncate">
              {getLocalizedText(member.clan, language)}
            </div>
          )}
        </div>
      </div>

      {/* Key Quick Stats Grid */}
      <div className="grid grid-cols-2 gap-1.5 text-[11px]">
        <div className="bg-slate-50 dark:bg-slate-800/60 p-1.5 rounded-xl border border-natural-border/50 dark:border-slate-800 flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5 text-amber-600 shrink-0" />
          <div className="truncate">
            <span className="text-natural-sub text-[10px] block">{language === 'en' ? 'Birthplace' : language === 'ar' ? 'محل الميلاد' : 'زادگاه'}</span>
            <span className="font-bold text-natural-dark dark:text-slate-200 truncate">
              {getLocalizedText(member.birthPlace || 'کاریان', language)}
            </span>
          </div>
        </div>

        <div className="bg-slate-50 dark:bg-slate-800/60 p-1.5 rounded-xl border border-natural-border/50 dark:border-slate-800 flex items-center gap-1.5">
          <Briefcase className="w-3.5 h-3.5 text-amber-600 shrink-0" />
          <div className="truncate">
            <span className="text-natural-sub text-[10px] block">{language === 'en' ? 'Occupation' : language === 'ar' ? 'المهنة' : 'پیشه'}</span>
            <span className="font-bold text-natural-dark dark:text-slate-200 truncate">
              {member.occupation ? getLocalizedText(member.occupation, language) : '—'}
            </span>
          </div>
        </div>

        <div className="bg-slate-50 dark:bg-slate-800/60 p-1.5 rounded-xl border border-natural-border/50 dark:border-slate-800 flex items-center gap-1.5 min-w-0">
          <Users className="w-3.5 h-3.5 text-amber-600 shrink-0" />
          <div className="min-w-0">
            <span className="text-natural-sub text-[10px] block">{language === 'en' ? 'Children' : language === 'ar' ? 'الأبناء' : 'فرزندان'}</span>
            <span className="font-bold text-natural-dark dark:text-slate-200 text-[10.5px] leading-tight block">
              {children.length === 0
                ? formatLocalizedDigits(0, language)
                : language === 'en'
                ? `${formatLocalizedDigits(children.length, language)} (${formatLocalizedDigits(sons.length, language)} boys · ${formatLocalizedDigits(daughters.length, language)} girls)`
                : language === 'ar'
                ? `${formatLocalizedDigits(children.length, language)} (${formatLocalizedDigits(sons.length, language)} ابن · ${formatLocalizedDigits(daughters.length, language)} بنت)`
                : `${formatLocalizedDigits(children.length, language)} (${formatLocalizedDigits(sons.length, language)} پسر · ${formatLocalizedDigits(daughters.length, language)} دختر)`}
            </span>
          </div>
        </div>

        <div className="bg-slate-50 dark:bg-slate-800/60 p-1.5 rounded-xl border border-natural-border/50 dark:border-slate-800 flex items-center gap-1.5">
          <User className="w-3.5 h-3.5 text-amber-600 shrink-0" />
          <div className="truncate">
            <span className="text-natural-sub text-[10px] block">{language === 'en' ? 'Father' : language === 'ar' ? 'الأب' : 'پدر'}</span>
            <span className="font-bold text-natural-dark dark:text-slate-200 truncate">
              {fatherFirst || '—'}
            </span>
          </div>
        </div>
      </div>

      {/* Badges for Historical Assets (Photo, Docs, Audio) */}
      <div className="flex items-center gap-1.5 text-[10px] text-natural-sub">
        {member.avatar && (
          <span className="bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 px-1.5 py-0.5 rounded-md flex items-center gap-1">
            <Camera className="w-2.5 h-2.5" />
            <span>{language === 'en' ? 'Portrait' : language === 'ar' ? 'صورة' : 'پرتره'}</span>
          </span>
        )}
        {member.documents && member.documents.length > 0 && (
          <span className="bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 px-1.5 py-0.5 rounded-md flex items-center gap-1">
            <FileText className="w-2.5 h-2.5" />
            <span>{formatLocalizedDigits(member.documents.length, language)}</span>
          </span>
        )}
        {member.audioMemories && member.audioMemories.length > 0 && (
          <span className="bg-purple-50 dark:bg-purple-950/40 text-purple-800 dark:text-purple-300 border border-purple-200 dark:border-purple-800/60 px-1.5 py-0.5 rounded-md flex items-center gap-1">
            <Mic className="w-2.5 h-2.5" />
            <span>{language === 'en' ? 'Audio' : language === 'ar' ? 'صوتية' : 'صوتی'}</span>
          </span>
        )}
      </div>

      {/* Action Footer Buttons */}
      <div className="pt-1.5 flex items-center gap-1.5 border-t border-natural-border/50 dark:border-slate-800">
        <button
          type="button"
          onClick={() => onOpenDetail(member.id)}
          className="flex-1 py-1.5 px-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1 cursor-pointer shadow-xs active:scale-95"
          id={`btn-peek-full-detail-${member.id}`}
        >
          <span>{language === 'en' ? 'View Full Profile' : language === 'ar' ? 'عرض الملف الكامل' : 'مشاهده کامل'}</span>
          <ExternalLink className="w-3 h-3" />
        </button>

        {onOpenFacialResemblance && member.avatar && (
          <button
            type="button"
            onClick={() => onOpenFacialResemblance(member.id)}
            className="py-1.5 px-2 bg-slate-100 dark:bg-slate-800 hover:bg-amber-100 dark:hover:bg-slate-700 text-natural-dark dark:text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1 cursor-pointer border border-natural-border/70 dark:border-slate-700"
            id={`btn-peek-resemblance-${member.id}`}
          >
            <Camera className="w-3 h-3 text-sky-600" />
            <span>{language === 'en' ? 'Matrix' : language === 'ar' ? 'الملامح' : 'چهره‌شناسی'}</span>
          </button>
        )}
      </div>

      {member.avatar && (
        <PortraitLightboxModal
          isOpen={isPortraitOpen}
          onClose={() => setIsPortraitOpen(false)}
          src={member.avatar}
          memberName={fullName}
          subtitle={fatherFirst ? `${t('canvas.sonOf')} ${fatherFirst}` : undefined}
          isDeceased={member.isDeceased}
        />
      )}
    </div>
  );
}
