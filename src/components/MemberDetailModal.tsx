/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  FamilyMember,
  IdentityDocument,
  AudioMemory,
  VideoMemory,
  MemberDetailDisplayConfig,
  DEFAULT_MEMBER_DETAIL_DISPLAY_CONFIG,
  FeaturesVisibilityConfig,
  DEFAULT_FEATURES_VISIBILITY,
} from '../types';
import { getAvatarConfig, parseBirthDateToComparableValue } from '../utils/layout';
import { formatMultiCalendarDate, getCalendarFormattedDate, CalendarType, calculateAge } from '../utils/dateHelper';
import { X, Link2, Check, Play, User, Heart, Phone, Mail, MapPin, Briefcase, Calendar, FileText, Users, Eye, Download, Camera, Plus, ZoomIn, RotateCw, Mic, Music, Film, Video, Lock, KeyRound, ShieldCheck, QrCode, Globe, Moon, Sun, Layers, Edit3, Send, GitBranch, Wand2, Scale, Compass, Trees, Sparkles, MessageCircle } from 'lucide-react';
import DocumentCaptureModal from './DocumentCaptureModal';
import AudioRecorderModal from './AudioRecorderModal';
import AudioPlayerWidget from './AudioPlayerWidget';
import VideoCaptureModal from './VideoCaptureModal';
import VideoPlayerWidget from './VideoPlayerWidget';
import LazyAvatar from './LazyAvatar';
import PortraitLightboxModal from './PortraitLightboxModal';
import IslamicDeathIcon from './IslamicDeathIcon';
import { isPublicDocument } from '../utils/documentHelper';
import { checkMaternalLineage } from '../utils/relationship';
import { getSpouseRelationStatus } from '../utils/spouseStatus';
import {
  setGenderPrivacyUnlocked,
  verifyGenderPasscodeAsync,
  isMotherWithOutsideSpouse,
  getMaskedMotherName,
  useGenderPrivacyUnlocked,
  isFemaleMemberLocked,
  getMaskedRelativeLabel,
  getDisplayMemberName,
} from '../utils/genderPrivacy';
import { useLanguage } from '../utils/i18n';
import { buildMemberShareUrl } from '../utils/urlRouting';
import {
  getLocalizedMemberFullName,
  getLocalizedText,
  formatLocalizedDigits,
} from '../utils/nameTransliteration';

interface MemberDetailModalProps {
  member: FamilyMember;
  allMembers: Record<string, FamilyMember>;
  onClose: () => void;
  onEdit?: (member: FamilyMember) => void;
  onDelete?: (id: string) => void;
  onSelectMember: (id: string) => void;
  onAddRelative?: (memberId: string, type: 'father' | 'mother' | 'spouse' | 'child') => void;
  isAuthenticated?: boolean;
  onRequestAdminAuth?: () => void;
  onOpenContribution?: (memberId: string) => void;
  onOpenFacialResemblance?: (memberId: string) => void;
  onOpenKinship?: (memberId: string) => void;
  onOpenPhotoRestoration?: (memberId: string) => void;
  onOpenInheritanceCalculator?: (memberId: string) => void;
  onOpenCemeteryMap?: (memberId: string) => void;
  onOpenTraditionalLeafTree?: (memberId: string) => void;
  onOpenLineageStory?: (memberId: string) => void;
  onSaveVideo?: (memberId: string, video: VideoMemory) => void;
  onStartDirectChat?: (memberId: string) => void;
  hasRegisteredChat?: boolean;
  privacyShieldEnabled?: boolean;
  memberDetailDisplayConfig?: Partial<MemberDetailDisplayConfig>;
  featuresVisibility?: FeaturesVisibilityConfig;
}

function maskPhoneNumber(phone: string): string {
  const clean = phone.trim();
  if (clean.length <= 5) return '****';
  return clean.slice(0, 4) + '***' + clean.slice(-3);
}

function maskEmail(email: string): string {
  const parts = email.split('@');
  if (parts.length !== 2) return '***@***';
  return parts[0].slice(0, 2) + '***@' + parts[1];
}

export default function MemberDetailModal({
  member,
  allMembers,
  onClose,
  onEdit,
  onDelete,
  onSelectMember,
  onAddRelative,
  isAuthenticated = false,
  onRequestAdminAuth,
  onOpenContribution,
  onOpenFacialResemblance,
  onOpenKinship,
  onOpenPhotoRestoration,
  onOpenInheritanceCalculator,
  onOpenCemeteryMap,
  onOpenTraditionalLeafTree,
  onOpenLineageStory,
  onSaveVideo,
  onStartDirectChat,
  hasRegisteredChat = false,
  privacyShieldEnabled = true,
  memberDetailDisplayConfig = {},
  featuresVisibility = DEFAULT_FEATURES_VISIBILITY,
}: MemberDetailModalProps) {
  const { language, dir, isRtl, t, tr } = useLanguage();
  const fmtDigits = (v: string | number) => formatLocalizedDigits(v, language);
  const mergedConfig: MemberDetailDisplayConfig = {
    ...DEFAULT_MEMBER_DETAIL_DISPLAY_CONFIG,
    ...memberDetailDisplayConfig,
  };

  const [selectedDoc, setSelectedDoc] = useState<IdentityDocument | null>(null);
  const [isDocModalOpen, setIsDocModalOpen] = useState<boolean>(false);
  const [isAudioModalOpen, setIsAudioModalOpen] = useState<boolean>(false);
  const [isVideoModalOpen, setIsVideoModalOpen] = useState<boolean>(false);
  const [rotationDegree, setRotationDegree] = useState<number>(0);
  const [calendarPref, setCalendarPref] = useState<CalendarType>('shamsi');
  const [showAllCalendars, setShowAllCalendars] = useState<boolean>(false);
  const [confirmDelete, setConfirmDelete] = useState<boolean>(false);
  const [isPortraitLightboxOpen, setIsPortraitLightboxOpen] = useState<boolean>(false);
  const [isProfileLinkCopied, setIsProfileLinkCopied] = useState<boolean>(false);

  const handleCopyProfileLink = async () => {
    try {
      const shareUrl = buildMemberShareUrl(member, allMembers, {
        isLocked: (m) => isFemaleMemberLocked(m, allMembers, isGenderUnlocked),
      });
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      } else {
        const ta = document.createElement('textarea');
        ta.value = shareUrl;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setIsProfileLinkCopied(true);
      window.setTimeout(() => setIsProfileLinkCopied(false), 2200);
    } catch {}
  };

  // Gender Privacy Passcode Protection
  const isGenderUnlocked = useGenderPrivacyUnlocked();
  const [passcodeVal, setPasscodeVal] = useState<string>('');
  const [passcodeError, setPasscodeError] = useState<string>('');

  const isProtectedFemale = isFemaleMemberLocked(member, allMembers, isGenderUnlocked);

  const { initials, bgGradient } = getAvatarConfig(
    isProtectedFemale ? '' : member.firstName,
    isProtectedFemale ? '' : member.lastName,
    member.gender
  );

  // Mobile pull-down touch gesture to dismiss bottom sheet
  const touchStartY = React.useRef<number | null>(null);
  const sheetOpenedAtRef = React.useRef<number>(Date.now());
  React.useEffect(() => {
    sheetOpenedAtRef.current = Date.now();
    setIsPortraitLightboxOpen(false);
  }, [member.id]);

  const handleBannerTouchStart = (e: React.TouchEvent) => {
    touchStartY.current = e.touches[0].clientY;
  };

  const handleBannerTouchMove = (e: React.TouchEvent) => {
    if (touchStartY.current !== null) {
      const deltaY = e.touches[0].clientY - touchStartY.current;
      if (deltaY > 55) {
        touchStartY.current = null;
        onClose();
      }
    }
  };

  const handleBannerTouchEnd = () => {
    touchStartY.current = null;
  };

  // Direct Parents & Spouses
  const father = member.fatherId ? allMembers[member.fatherId] : null;
  const mother = member.motherId ? allMembers[member.motherId] : null;

  const spouseIdList = Array.from(new Set([
    ...(member.spouseIds || []),
    ...(member.spouseId ? [member.spouseId] : []),
  ])).filter((id) => id && id !== member.id);
  const spouses = spouseIdList.map((id) => allMembers[id]).filter(Boolean);
  const spouse = spouses[0] || null;

  // Grandparents (پدربزرگ‌ها و مادربزرگ‌ها)
  const paternalGrandfather = father?.fatherId ? allMembers[father.fatherId] : null;
  const paternalGrandmother = father?.motherId ? allMembers[father.motherId] : null;
  const maternalGrandfather = mother?.fatherId ? allMembers[mother.fatherId] : null;
  const maternalGrandmother = mother?.motherId ? allMembers[mother.motherId] : null;

  // Helper to sort family members by age (Oldest to youngest)
  const sortByAgeDesc = (list: FamilyMember[]): FamilyMember[] => {
    return [...list].sort((a, b) => {
      const valA = parseBirthDateToComparableValue(a);
      const valB = parseBirthDateToComparableValue(b);
      if (valA !== null && valB !== null) return valA - valB; // Smaller birth number = older
      if (valA !== null && valB === null) return -1;
      if (valA === null && valB !== null) return 1;
      return (a.firstName || '').localeCompare(b.firstName || '', 'fa');
    });
  };

  // Children sorted by age (بزرگتر به کوچکتر)
  const children = sortByAgeDesc(
    Object.values(allMembers).filter(
      (m) => m.fatherId === member.id || m.motherId === member.id
    )
  );

  // Siblings (members sharing at least one parent, excluding self) sorted by age
  const siblings = sortByAgeDesc(
    Object.values(allMembers).filter((m) => {
      if (m.id === member.id) return false;
      const shareFather = member.fatherId && m.fatherId === member.fatherId;
      const shareMother = member.motherId && m.motherId === member.motherId;
      return shareFather || shareMother;
    })
  );

  const hasAnyRelatives =
    paternalGrandfather ||
    paternalGrandmother ||
    maternalGrandfather ||
    maternalGrandmother ||
    father ||
    mother ||
    spouses.length > 0 ||
    children.length > 0 ||
    siblings.length > 0;

  const maternalInfo = checkMaternalLineage(member, allMembers, isGenderUnlocked, language);

  // Resolve Clan / Honorific Title (شیخ / شیخه / سید / سیده / ملا / خاندان)
  const clanTitleInfo = (() => {
    if (isProtectedFemale) return null;
    const rawClan = (member.clan || '').trim().replace(/خاندان\s*/g, '').trim();
    const firstTrim = (member.firstName || '').trim();
    let baseTitle = rawClan;
    if (!baseTitle && (member as any).isSayyid) {
      baseTitle = member.gender === 'female' ? 'سیده' : 'سید';
    }
    if (!baseTitle) {
      const prefixMatch = firstTrim.match(/^(شیخه|شیخ|سیده|سید|ملا)\s+/);
      if (prefixMatch) {
        baseTitle = prefixMatch[1];
      }
    }
    if (!baseTitle) return null;

    const localized = getLocalizedText(baseTitle, language).trim();
    if (!localized) return null;

    const isSayyidClan = /سیده|سید|sayyid|seyyed|السيد/i.test(baseTitle);
    const isSheikhClan = /شیخه|شیخ|sheikh|مشایخ|الشيخ/i.test(baseTitle);
    const headerBadgeClass = isSayyidClan
      ? 'bg-emerald-950/70 text-emerald-100 border-emerald-300/60'
      : isSheikhClan
      ? 'bg-amber-950/65 text-amber-100 border-amber-300/65'
      : 'bg-white/15 text-amber-50 border-white/35';
    const fieldBadgeClass = isSayyidClan
      ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 border-emerald-300/80 dark:border-emerald-700/70'
      : isSheikhClan
      ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-950 dark:text-amber-200 border-amber-300/80 dark:border-amber-700/70'
      : 'bg-primary/5 dark:bg-slate-800 text-natural-dark dark:text-slate-100 border-primary/15 dark:border-slate-700';

    return {
      raw: baseTitle,
      label: localized,
      isSayyidClan,
      isSheikhClan,
      headerBadgeClass,
      fieldBadgeClass,
    };
  })();

  if (isProtectedFemale) {
    return (
      <>
        {/* Mobile backdrop overlay */}
        <div 
          className="lg:hidden fixed inset-0 bg-black/45 backdrop-blur-xs z-30"
          onClick={onClose}
          id="member-detail-backdrop"
        />

        <div
          dir={dir}
          className={`fixed inset-x-0 bottom-0 top-auto z-40 lg:relative lg:top-auto lg:inset-x-auto lg:w-[400px] lg:h-full bg-[#FDFBF7]/95 dark:bg-slate-900/95 backdrop-blur-md border-t lg:border-t-0 ${isRtl ? 'lg:border-l text-right' : 'lg:border-r text-left'} border-stone-200 dark:border-slate-700 flex flex-col shadow-2xl shrink-0 overflow-hidden rounded-t-3xl lg:rounded-none max-h-[86dvh] sm:max-h-[88dvh] lg:max-h-full pb-[calc(env(safe-area-inset-bottom,0px)+6px)] animate-in slide-in-from-bottom duration-300`}
          id="member-detail-sidebar"
        >
          {/* Mobile Pull Handle Bar */}
          <div
            className="lg:hidden w-full flex items-center justify-center pt-1.5 pb-0.5 bg-gradient-to-l from-[#1B4332] via-[#214F3B] to-[#2F5A45] cursor-pointer"
            onClick={onClose}
            onTouchStart={handleBannerTouchStart}
            onTouchMove={handleBannerTouchMove}
            onTouchEnd={handleBannerTouchEnd}
            title={t('kinship.close')}
          >
            <div className="w-9 h-1 rounded-full bg-white/45" />
          </div>

          {/* Header Banner */}
          <div
            className="relative px-3.5 py-2.5 lg:px-4 lg:py-3 bg-gradient-to-l from-[#1B4332] via-[#214F3B] to-[#2F5A45] text-white flex items-center justify-between shrink-0 border-b border-[#9A6B2F]/35"
            id="detail-header-banner"
          >
            <button
              type="button"
              onClick={onClose}
              className={`absolute top-2 ${isRtl ? 'left-2' : 'right-2'} z-10 min-w-[36px] min-h-[36px] flex items-center justify-center text-white/80 hover:text-white hover:bg-white/10 rounded-lg transition-all cursor-pointer`}
              id="btn-close-detail"
              title={t('kinship.close')}
            >
              <X className="w-4.5 h-4.5" />
            </button>

            <div className={`flex items-center gap-2.5 min-w-0 flex-1 ${isRtl ? 'pl-11' : 'pr-11'}`}>
              <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-300/40 flex items-center justify-center text-amber-200 shadow-inner shrink-0">
                <Lock className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-[15px] font-black text-white truncate">
                  {getLocalizedMemberFullName(member, language, {
                    isProtectedFemale: true,
                    isMaternalOutsideMother: isMotherWithOutsideSpouse(member, allMembers),
                  })}
                </h2>
                <p className="text-[11px] text-amber-200/90 font-bold leading-tight truncate">
                  {t('detail.protectedSubtitle')}
                </p>
              </div>
            </div>
          </div>

          {/* Protected Content Body */}
          <div className="flex-1 overflow-y-auto p-6 flex flex-col items-center justify-center text-center space-y-4">
            <div className="w-16 h-16 rounded-3xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-700 shadow-inner">
              <Lock className="w-8 h-8" />
            </div>

            <div className="space-y-1.5 max-w-xs">
              <h3 className="text-sm font-black text-natural-dark">
                {t('detail.protectedTitle')}
              </h3>
              <p className="text-xs text-natural-sub leading-relaxed">
                {tr(
                  'مشخصات و اطلاعات هویتی بانوان محترم خاندان جهت حفظ حریم محفوظ می‌باشد. برای مشاهده مشخصات و بازگشایی کامل («همه اعضا»)، لطفاً رمز عبور را وارد نمایید:',
                  'يتم حفظ خصوصية البيانات والمعلومات التعريفية لسيدات العائلة الكرام. لعرض التفاصيل وفتح العرض الكامل («جميع الأعضاء»)، يرجى إدخال رمز المرور:',
                  'Identity and personal details of respected ladies of the family are privacy-protected. To view details and unlock all members, please enter the passcode:'
                )}
              </p>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const ok = await verifyGenderPasscodeAsync(passcodeVal);
                if (ok) {
                  setGenderPrivacyUnlocked(true);
                  setPasscodeVal('');
                  setPasscodeError('');
                } else {
                  setPasscodeError(tr('رمز عبور وارد شده نادرست است.', 'رمز المرور المدخل غير صحيح.', 'Incorrect passcode entered.'));
                }
              }}
              className="w-full max-w-xs space-y-3 pt-2"
            >
              <input
                type="password"
                maxLength={10}
                autoFocus
                placeholder="••••"
                value={passcodeVal}
                onChange={(e) => {
                  setPasscodeVal(e.target.value);
                  if (passcodeError) setPasscodeError('');
                }}
                className="w-full text-center tracking-[0.3em] text-xl font-black py-2.5 px-3 border border-amber-400 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500 bg-amber-50/40 text-natural-dark"
              />
              {passcodeError && (
                <p className="text-xs text-rose-600 font-bold">{passcodeError}</p>
              )}
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-primary hover:bg-primary-hover text-white font-bold rounded-xl shadow cursor-pointer text-xs flex items-center justify-center gap-1.5 transition-all"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>{tr('تأیید و بازگشایی مشخصات', 'تأكيد وفتح التفاصيل', 'Verify & Unlock Details')}</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="py-2.5 px-3 bg-natural-footer text-natural-dark font-bold rounded-xl cursor-pointer text-xs hover:bg-natural-border transition-colors"
                >
                  {tr('بستن', 'إغلاق', 'Close')}
                </button>
              </div>
            </form>

            {featuresVisibility.showKinshipCalculator !== false && mergedConfig.showKinshipCalculator !== false && onOpenKinship && (
              <div className="w-full max-w-xs pt-2 border-t border-amber-200/70">
                <button
                  type="button"
                  onClick={() => onOpenKinship(member.id)}
                  className="w-full py-2 px-3 bg-amber-50 hover:bg-amber-100 text-amber-950 border border-amber-300/80 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer"
                  id="btn-locked-member-calculate-kinship"
                >
                  <GitBranch className="w-3.5 h-3.5 text-[#9A6B2F] shrink-0" />
                  <span>{t('detail.kinshipBtn')}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      {/* Mobile backdrop overlay */}
      <div 
        className="lg:hidden fixed inset-0 bg-black/45 backdrop-blur-xs z-30"
        onClick={(e) => {
          e.stopPropagation();
          if (Date.now() - sheetOpenedAtRef.current < 400) return;
          onClose();
        }}
        id="member-detail-backdrop"
      />

      <div
        dir={dir}
        className={`fixed inset-x-0 bottom-0 top-auto z-40 lg:relative lg:top-auto lg:inset-x-auto lg:w-[400px] lg:h-full bg-[#FDFBF7]/95 dark:bg-slate-900/95 backdrop-blur-md border-t lg:border-t-0 ${isRtl ? 'lg:border-l text-right' : 'lg:border-r text-left'} border-stone-200 dark:border-slate-700 flex flex-col shadow-2xl shrink-0 overflow-hidden rounded-t-3xl lg:rounded-none max-h-[88dvh] sm:max-h-[90dvh] lg:max-h-full pb-[calc(env(safe-area-inset-bottom,0px)+6px)] animate-in slide-in-from-bottom duration-300`}
        id="member-detail-sidebar"
      >
        {/* Mobile Pull Handle Bar */}
        <div
          className="lg:hidden w-full flex items-center justify-center pt-1.5 pb-0.5 bg-gradient-to-l from-[#1B4332] via-[#214F3B] to-[#2F5A45] cursor-pointer"
          onClick={onClose}
          onTouchStart={handleBannerTouchStart}
          onTouchMove={handleBannerTouchMove}
          onTouchEnd={handleBannerTouchEnd}
          title={t('kinship.close')}
        >
          <div className="w-9 h-1 rounded-full bg-white/45" />
        </div>

        {/* Compact Header Banner */}
        <div
          className="relative px-3 py-2.5 lg:px-4 lg:py-3 bg-gradient-to-l from-[#1B4332] via-[#214F3B] to-[#2F5A45] text-white flex items-center justify-between shrink-0 border-b border-[#9A6B2F]/35"
          id="detail-header-banner"
          onTouchStart={handleBannerTouchStart}
          onTouchMove={handleBannerTouchMove}
          onTouchEnd={handleBannerTouchEnd}
        >
          <div className={`absolute top-2 ${isRtl ? 'left-2' : 'right-2'} z-10 flex items-center gap-0.5`}>
            {hasRegisteredChat && onStartDirectChat && !isProtectedFemale && featuresVisibility?.showFamilyChat !== false && (
              <button
                type="button"
                onClick={() => onStartDirectChat(member.id)}
                className="min-w-[34px] min-h-[34px] flex items-center justify-center text-amber-200 hover:text-amber-100 hover:bg-amber-400/20 rounded-lg transition-all cursor-pointer"
                id="btn-chat-with-member-profile"
                title={tr('چت مستقیم با این عضو', 'محادثة مباشرة مع هذا العضو', 'Direct chat with this member')}
                aria-label={tr('چت مستقیم با این عضو', 'محادثة مباشرة مع هذا العضو', 'Direct chat with this member')}
              >
                <MessageCircle className="w-4 h-4" />
              </button>
            )}
            {mergedConfig.showShareProfileButton !== false && (
              <button
                type="button"
                onClick={handleCopyProfileLink}
                className="min-w-[34px] min-h-[34px] flex items-center justify-center text-white/80 hover:text-white hover:bg-white/10 rounded-lg transition-all cursor-pointer"
                id="btn-share-member-profile"
                title={isProfileLinkCopied ? tr('لینک کپی شد', 'تم نسخ الرابط', 'Link copied') : tr('کپی لینک اشتراک‌گذاری پروفایل', 'نسخ رابط مشاركة الملف', 'Copy profile share link')}
                aria-label={tr('کپی لینک پروفایل', 'نسخ رابط الملف', 'Copy profile link')}
              >
                {isProfileLinkCopied ? <Check className="w-4 h-4 text-amber-300" /> : <Link2 className="w-4 h-4" />}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-w-[34px] min-h-[34px] flex items-center justify-center text-white/80 hover:text-white hover:bg-white/10 rounded-lg transition-all cursor-pointer"
              id="btn-close-detail"
              title={t('kinship.close')}
            >
              <X className="w-4.5 h-4.5" />
            </button>
          </div>

          <div
            className={`flex items-center gap-2.5 min-w-0 flex-1 ${
              hasRegisteredChat && onStartDirectChat && !isProtectedFemale && featuresVisibility?.showFamilyChat !== false
                ? isRtl ? 'pl-28' : 'pr-28'
                : isRtl ? 'pl-20' : 'pr-20'
            }`}
            id="detail-profile-badge"
          >
            {mergedConfig.showAvatar !== false && (
            <div className="shrink-0" id="detail-profile-avatar-wrapper">
              {member.avatar && !isProtectedFemale ? (
                <button
                  type="button"
                  onClick={() => setIsPortraitLightboxOpen(true)}
                  className={`group relative w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-gradient-to-tr ${bgGradient} border border-amber-200/80 ring-1 ring-amber-300/35 ring-offset-1 ring-offset-[#1B4332] overflow-hidden shadow-sm flex items-center justify-center font-bold text-base text-white cursor-pointer transition-transform hover:scale-[1.03] active:scale-95 focus:outline-none`}
                  id="detail-avatar"
                  title={tr('کلیک برای بزرگ‌نمایی و شفاف‌سازی عکس چهره', 'انقر لتكبير وتحسين وضوح الصورة', 'Click to enlarge & enhance portrait')}
                  aria-label={tr('بزرگ‌نمایی عکس چهره', 'تكبير الصورة الشخصية', 'Enlarge portrait')}
                >
                  <LazyAvatar
                    src={member.avatar}
                    alt={getLocalizedMemberFullName(member, language)}
                    size={128}
                    className="w-full h-full object-cover"
                    fallbackIcon={<User className="w-5 h-5 text-white" />}
                  />
                  <span className="print-hide absolute bottom-0.5 right-0.5 w-4.5 h-4.5 rounded-md bg-black/60 group-hover:bg-amber-500 text-white group-hover:text-stone-950 flex items-center justify-center backdrop-blur-xs shadow-sm transition-colors">
                    <ZoomIn className="w-2.5 h-2.5" />
                  </span>
                </button>
              ) : (
                <div className={`w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-gradient-to-tr ${bgGradient} border border-amber-200/75 ring-1 ring-amber-300/30 ring-offset-1 ring-offset-[#1B4332] overflow-hidden shadow-sm flex items-center justify-center font-bold text-base text-white`} id="detail-avatar">
                  <User className="w-5 h-5 text-white" />
                </div>
              )}
            </div>
            )}
            <div className="min-w-0 flex-1">
              <h2 className="text-[15px] sm:text-base font-black tracking-tight flex items-center gap-1.5 text-white flex-wrap leading-tight">
                {mergedConfig.showHeaderClanBadge !== false && clanTitleInfo && (
                  <span
                    className={`inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-black leading-none shrink-0 ${clanTitleInfo.headerBadgeClass}`}
                    id="detail-header-clan-badge"
                    title={tr('خاندان / عنوان', 'العائلة / اللقب', 'Clan / Title')}
                  >
                    {clanTitleInfo.label}
                  </span>
                )}
                <span className="truncate">{getLocalizedMemberFullName(member, language)}</span>
              </h2>
              {mergedConfig.showHeaderMetaRow !== false && (
                <div className="flex items-center gap-1 mt-0.5 text-[11px] text-amber-100/90 flex-wrap font-semibold leading-tight">
                  <span>
                    {father && father.firstName
                      ? `${t('canvas.sonOf')} ${getLocalizedText(father.firstName, language)}`
                      : t('detail.lineageRoot')}
                  </span>
                  <span aria-hidden="true" className="text-amber-300/60">·</span>
                  <span className={member.isDeceased ? 'text-stone-200' : 'text-emerald-200'}>
                    {member.isDeceased ? t('detail.deceased') : t('detail.living')}
                  </span>
                  {mergedConfig.showOfficialNameBadge !== false && member.officialName && (
                    <>
                      <span aria-hidden="true" className="text-amber-300/60">·</span>
                      <span className="text-amber-200 text-[10.5px]">
                        {t('detail.officialId')} {getLocalizedText(member.officialName, language)}
                      </span>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Ultra-Compact Inline Summary Metrics Bar */}
        {mergedConfig.showSummaryMetrics !== false && (
        <div
          className="grid grid-cols-3 divide-x divide-x-reverse divide-stone-200/80 dark:divide-slate-700/70 bg-white/85 dark:bg-slate-900/85 border-b border-stone-200/80 dark:border-slate-800 shrink-0 tabular-nums-all"
          id="member-detail-editorial-metrics"
        >
          <div className="py-1.5 px-1.5 flex items-center justify-center gap-1 whitespace-nowrap">
            <span className="text-xs font-extrabold text-[#1B4332] dark:text-amber-300 tabular-nums leading-none">
              {fmtDigits(children.length)}
            </span>
            <span className="text-[10.5px] font-medium text-natural-sub leading-none">
              {tr('فرزند', 'الأبناء', 'Children')}
            </span>
          </div>
          <div className="py-1.5 px-1.5 flex items-center justify-center gap-1 whitespace-nowrap">
            <span className="text-xs font-extrabold text-[#1B4332] dark:text-amber-300 tabular-nums leading-none">
              {fmtDigits(siblings.length)}
            </span>
            <span className="text-[10.5px] font-medium text-natural-sub leading-none">
              {tr('خواهر/برادر', 'الإخوة', 'Siblings')}
            </span>
          </div>
          <div className="py-1.5 px-1.5 flex items-center justify-center gap-1 whitespace-nowrap">
            <span className="text-xs font-extrabold text-[#1B4332] dark:text-amber-300 tabular-nums leading-none">
              {fmtDigits(
                (Array.isArray(member.documents) ? member.documents.length : 0) +
                  (Array.isArray(member.audioMemories) ? member.audioMemories.length : 0) +
                  (Array.isArray(member.videoMemories) ? member.videoMemories.length : 0)
              )}
            </span>
            <span className="text-[10.5px] font-medium text-natural-sub leading-none">
              {tr('سند/یادگار', 'الوثائق', 'Archives')}
            </span>
          </div>
        </div>
        )}

        {/* Compact Single-Row Scrollable Action Toolbar */}
        {mergedConfig.showActionToolbar !== false && (
        <div className="bg-stone-50/95 dark:bg-slate-900/95 px-3 py-1.5 border-b border-stone-200/90 dark:border-slate-800 flex items-center justify-between gap-1.5 shrink-0" id="member-detail-action-toolbar">
          <div className="flex items-center gap-1.5 overflow-x-auto flex-nowrap min-w-0 flex-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" id="member-detail-action-buttons">
            {mergedConfig.showEditButton !== false && (
              isAuthenticated ? (
                onEdit && (
                  <button
                    type="button"
                    onClick={() => onEdit(member)}
                    className="min-h-[30px] px-2.5 py-1 bg-[#1B4332] hover:bg-[#143326] text-white rounded-lg text-[11px] font-bold flex items-center gap-1 transition-all active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
                    id="btn-edit-member"
                  >
                    <Edit3 className="w-3 h-3 text-amber-200 shrink-0" />
                    <span>{t('detail.edit')}</span>
                  </button>
                )
              ) : (
                featuresVisibility.showGuestContribution !== false && (onOpenContribution || onEdit) && (
                  <button
                    type="button"
                    onClick={() => {
                      if (onOpenContribution) {
                        onOpenContribution(member.id);
                      } else if (onEdit) {
                        onEdit(member);
                      }
                    }}
                    className="min-h-[30px] px-2.5 py-1 bg-[#9A6B2F] hover:bg-[#7A521E] text-white rounded-lg text-[11px] font-bold flex items-center gap-1 transition-all active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
                    id="btn-guest-propose-edit"
                  >
                    <Send className="w-3 h-3 text-amber-100 shrink-0" />
                    <span>{t('detail.proposeEdit')}</span>
                  </button>
                )
              )
            )}

            {mergedConfig.showLineageStory !== false && onOpenLineageStory && (
              <button
                type="button"
                onClick={() => onOpenLineageStory(member.id)}
                className="min-h-[30px] px-2.5 py-1 bg-[#FAF4E8] hover:bg-[#F2E7D5] dark:bg-slate-800 dark:hover:bg-slate-700 text-[#7A521E] dark:text-amber-200 border border-[#9A6B2F]/35 dark:border-amber-700/60 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-all active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
                id="btn-member-lineage-story"
                title={tr('مشاهده داستان نسب به شکل اسلاید و استوری', 'عرض قصة النسب كشرائح', 'View interactive lineage story')}
              >
                <Play className="w-3 h-3 text-[#9A6B2F] dark:text-amber-300 shrink-0" />
                <span>{tr('داستان نسب', 'قصة النسب', 'Story')}</span>
              </button>
            )}

            {featuresVisibility.showFacialResemblance !== false && mergedConfig.showFacialResemblance !== false && onOpenFacialResemblance && member.avatar && (
              <button
                type="button"
                onClick={() => onOpenFacialResemblance(member.id)}
                className="min-h-[30px] px-2.5 py-1 bg-white hover:bg-stone-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-stone-800 dark:text-slate-200 border border-stone-200/90 dark:border-slate-700 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-all active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
                id="btn-member-facial-resemblance"
              >
                <Camera className="w-3 h-3 text-[#1B4332] dark:text-emerald-400 shrink-0" />
                <span>{t('feat.facial')}</span>
              </button>
            )}

            {featuresVisibility.showKinshipCalculator !== false && mergedConfig.showKinshipCalculator !== false && onOpenKinship && (
              <button
                type="button"
                onClick={() => onOpenKinship(member.id)}
                className="min-h-[30px] px-2.5 py-1 bg-white hover:bg-stone-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-stone-800 dark:text-slate-200 border border-stone-200/90 dark:border-slate-700 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-all active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
                id="btn-member-calculate-kinship"
              >
                <GitBranch className="w-3 h-3 text-[#9A6B2F] dark:text-amber-400 shrink-0" />
                <span>{t('detail.kinshipBtn')}</span>
              </button>
            )}

            {featuresVisibility.showPhotoRestoration !== false && mergedConfig.showPhotoRestoration !== false && onOpenPhotoRestoration && (
              <button
                type="button"
                onClick={() => onOpenPhotoRestoration(member.id)}
                className="min-h-[30px] px-2.5 py-1 bg-white hover:bg-stone-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-stone-800 dark:text-slate-200 border border-stone-200/90 dark:border-slate-700 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-all active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
                title={tr('احیا، حذف خط‌وخش و رنگی‌سازی چهره این عضو', 'ترميم وإزالة الخدوش وتلوين صورة هذا العضو', 'Restore, denoise & colorize member photo')}
                id="btn-member-photo-restoration"
              >
                <Wand2 className="w-3 h-3 text-[#9A6B2F] dark:text-amber-400 shrink-0" />
                <span>{tr('احیا عکس', 'ترميم الصورة', 'Restore')}</span>
              </button>
            )}

            {featuresVisibility.showShafiiInheritance !== false && mergedConfig.showInheritanceCalculator !== false && member.isDeceased && onOpenInheritanceCalculator && (
              <button
                type="button"
                onClick={() => onOpenInheritanceCalculator(member.id)}
                className="min-h-[30px] px-2.5 py-1 bg-white hover:bg-stone-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-stone-800 dark:text-slate-200 border border-stone-200/90 dark:border-slate-700 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-all active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
                title={tr('محاسبه احکام ارث و سهم قانونی وراث این مرحوم طبق فقه اهل سنت شافعی', 'حساب الميراث وحصص الورثة الشرعية وفق الفقه الشافعي', 'Calculate Islamic inheritance shares per Shafi’i jurisprudence')}
                id="btn-member-shafii-inheritance"
              >
                <Scale className="w-3 h-3 text-[#1B4332] dark:text-emerald-400 shrink-0" />
                <span>{tr('ارث شرعی', 'الميراث', 'Inheritance')}</span>
              </button>
            )}

            {featuresVisibility.showTraditionalLeafTree && mergedConfig.showTraditionalLeafTree !== false && onOpenTraditionalLeafTree && (
              <button
                type="button"
                onClick={() => onOpenTraditionalLeafTree(member.id)}
                className="min-h-[30px] px-2.5 py-1 bg-[#FAF4E8] hover:bg-[#F2E7D5] dark:bg-slate-800 text-[#7A521E] dark:text-amber-200 border border-[#9A6B2F]/35 dark:border-amber-700/60 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-all active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
                title={tr('مشاهده شجره‌نامه برگی سنتی و بوستان نیاکان برای این شخص', 'عرض الشجرة التراثية الورقية وبستان الأجداد لهذا الشخص', 'View traditional botanical leaf tree for this member')}
                id="btn-member-traditional-leaf-tree"
              >
                <Trees className="w-3 h-3 text-[#1B4332] dark:text-emerald-400 shrink-0" />
                <span>{tr('شجره سنتی', 'الشجرة التراثية', 'Leaf Tree')}</span>
              </button>
            )}

            {featuresVisibility.showKarianCemetery !== false && mergedConfig.showCemeteryMap !== false && member.isDeceased && onOpenCemeteryMap && (
              <button
                type="button"
                onClick={() => onOpenCemeteryMap(member.id)}
                className="min-h-[30px] px-2.5 py-1 bg-white hover:bg-stone-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-stone-800 dark:text-slate-200 border border-stone-200/90 dark:border-slate-700 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-all active:scale-95 cursor-pointer whitespace-nowrap shrink-0"
                title={tr('موقعیت مزار و سنگ‌نبشته در آرامستان تاریخی کاریان', 'موقع القبر وشاهد الضريح في مقبرة كاريان التاريخية', 'Grave location & epitaph in Karian historical cemetery')}
                id="btn-member-cemetery-map"
              >
                <Compass className="w-3 h-3 text-[#1B4332] dark:text-emerald-400 shrink-0" />
                <span>{tr('مزار کاریان', 'مقبرة كاريان', 'Cemetery')}</span>
              </button>
            )}
          </div>

          {mergedConfig.showDeleteButton !== false && onDelete && (
            confirmDelete ? (
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    onDelete(member.id);
                    onClose();
                  }}
                  className="min-h-[30px] px-2 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap"
                  id="btn-confirm-delete-member"
                >
                  {tr('تأیید', 'تأكيد', 'OK')}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="min-h-[30px] px-2 py-1 bg-stone-200 hover:bg-stone-300 text-stone-800 rounded-lg text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap"
                >
                  {tr('لغو', 'إلغاء', 'Cancel')}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="min-h-[30px] px-2 py-1 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/60 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-800 rounded-lg text-[11px] font-bold flex items-center gap-0.5 transition-all active:scale-95 cursor-pointer shrink-0 whitespace-nowrap"
                title={tr('حذف عضو', 'حذف العضو', 'Delete Member')}
                id="btn-delete-member"
              >
                <X className="w-3 h-3 text-rose-600 dark:text-rose-400 shrink-0" />
                <span>{tr('حذف', 'حذف', 'Del')}</span>
              </button>
            )
          )}
        </div>
        )}

        {/* Compact Quick Add Relatives Row */}
        {mergedConfig.showQuickAddRelativesRow && onAddRelative && (
          <div className="bg-amber-50/70 dark:bg-amber-950/30 px-3 py-1.5 border-b border-amber-200/60 dark:border-amber-800/40 flex items-center justify-between gap-1.5 text-[10.5px] font-bold text-amber-950 dark:text-amber-200 shrink-0 overflow-x-auto flex-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <span className="shrink-0 flex items-center gap-1 text-amber-900 dark:text-amber-300 font-bold whitespace-nowrap">
              <Plus className="w-3 h-3 text-amber-700 dark:text-amber-400" />
              <span>{t('detail.addRelatives')}</span>
            </span>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => onAddRelative(member.id, 'father')}
                className="px-2 py-0.5 bg-white dark:bg-slate-800 hover:bg-amber-100 text-amber-900 dark:text-amber-200 border border-amber-300/80 dark:border-amber-700/60 rounded-md transition-all cursor-pointer whitespace-nowrap"
              >
                {t('detail.addFather')}
              </button>
              <button
                type="button"
                onClick={() => onAddRelative(member.id, 'mother')}
                className="px-2 py-0.5 bg-white dark:bg-slate-800 hover:bg-amber-100 text-amber-900 dark:text-amber-200 border border-amber-300/80 dark:border-amber-700/60 rounded-md transition-all cursor-pointer whitespace-nowrap"
              >
                {t('detail.addMother')}
              </button>
              <button
                type="button"
                onClick={() => onAddRelative(member.id, 'spouse')}
                className="px-2 py-0.5 bg-white dark:bg-slate-800 hover:bg-amber-100 text-amber-900 dark:text-amber-200 border border-amber-300/80 dark:border-amber-700/60 rounded-md transition-all cursor-pointer whitespace-nowrap"
              >
                {t('detail.addSpouse')}
              </button>
              <button
                type="button"
                onClick={() => onAddRelative(member.id, 'child')}
                className="px-2 py-0.5 bg-white dark:bg-slate-800 hover:bg-amber-100 text-amber-900 dark:text-amber-200 border border-amber-300/80 dark:border-amber-700/60 rounded-md transition-all cursor-pointer whitespace-nowrap"
              >
                {t('detail.addChild')}
              </button>
            </div>
          </div>
        )}

        {/* Detail Fields & Biography */}
        <div className="flex-1 overflow-y-auto px-3.5 py-2.5 space-y-3.5 text-natural-text" id="detail-scrollable-body">

          {/* Maternal Lineage Notice Banner */}
          {mergedConfig.showMaternalLineageBanner && maternalInfo.isMaternal && (
            <div className={`px-3 py-2 bg-purple-50 dark:bg-purple-950/50 border border-purple-300/80 dark:border-purple-800 rounded-xl ${isRtl ? 'text-right' : 'text-left'} space-y-0.5`} id="maternal-lineage-alert">
              <div className="flex items-center justify-between gap-2 text-[11px] font-black text-purple-950 dark:text-purple-200">
                <span>{t('canvas.maternalBadge')}</span>
                <span className="text-[10px] font-semibold text-purple-800 dark:text-purple-300 truncate">
                  {maternalInfo.motherName || ''}
                  {maternalInfo.father ? ` · ${getDisplayMemberName(maternalInfo.father, allMembers, isGenderUnlocked, language)}` : ''}
                </span>
              </div>
              <p className="text-[10.5px] text-purple-900/90 dark:text-purple-300 leading-snug">
                {maternalInfo.description}
              </p>
            </div>
          )}

          {/* Compact 2-Column Identity Details Grid */}
          <div className="space-y-2" id="detail-profile-fields">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h3 className="text-[11px] font-bold text-natural-sub tracking-wide whitespace-nowrap">
                {t('detail.identitySection')}
              </h3>

              {mergedConfig.showCalendarSelector && (
                <div className="flex items-center gap-1 shrink-0">
                  <div className="flex items-center gap-0.5 bg-stone-100/90 dark:bg-slate-800 p-0.5 rounded-md border border-stone-200/80 dark:border-slate-700 text-[10px] font-medium">
                    <button
                      type="button"
                      onClick={() => setCalendarPref('shamsi')}
                      className={`px-1.5 py-0.5 rounded transition-all cursor-pointer leading-none ${
                        calendarPref === 'shamsi'
                          ? 'bg-amber-600 text-white font-bold'
                          : 'text-natural-sub dark:text-slate-400 hover:text-natural-dark'
                      }`}
                      title={tr('گاه‌شماری هجری شمسی (پیش‌فرض)', 'التقويم الهجري الشمسي (افتراضي)', 'Solar Hijri Calendar (Default)')}
                    >
                      {tr('شمسی', 'شمسي', 'Solar')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setCalendarPref('qamari')}
                      className={`px-1.5 py-0.5 rounded transition-all cursor-pointer leading-none ${
                        calendarPref === 'qamari'
                          ? 'bg-emerald-700 text-white font-bold'
                          : 'text-natural-sub dark:text-slate-400 hover:text-natural-dark'
                      }`}
                      title={tr('گاه‌شماری هجری قمری', 'التقويم الهجري القمري', 'Lunar Hijri Calendar')}
                    >
                      {tr('قمری', 'قمري', 'Hijri')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setCalendarPref('gregorian')}
                      className={`px-1.5 py-0.5 rounded transition-all cursor-pointer leading-none ${
                        calendarPref === 'gregorian'
                          ? 'bg-blue-600 text-white font-bold'
                          : 'text-natural-sub dark:text-slate-400 hover:text-natural-dark'
                      }`}
                      title={tr('گاه‌شماری میلادی بین‌المللی', 'التقويم الميلادي الدولي', 'Gregorian Calendar')}
                    >
                      {tr('میلادی', 'ميلادي', 'Greg')}
                    </button>
                  </div>
                  {mergedConfig.showComparativeCalendars !== false && (
                    <button
                      type="button"
                      onClick={() => setShowAllCalendars(!showAllCalendars)}
                      className={`text-[10px] px-1.5 py-0.5 rounded transition-all cursor-pointer border leading-none whitespace-nowrap ${
                        showAllCalendars
                          ? 'bg-amber-100 text-amber-950 border-amber-300 font-bold'
                          : 'bg-transparent text-amber-700 dark:text-amber-400 border-transparent hover:underline'
                      }`}
                      title={tr('تطبیق هم‌زمان هر ۳ گاه‌شماری', 'مقارنة التقاويم الثلاثة معاً', 'Compare all 3 calendars')}
                    >
                      {showAllCalendars ? tr('بستن', 'إغلاق', 'Hide') : tr('۳ تقویم', '٣ تقاويم', '3 Cal')}
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Compact Colloquial vs Official Name Strip */}
            {mergedConfig.showOfficialNameBadge !== false && member.officialName && (
              <div className={`bg-amber-500/10 border border-amber-300/60 dark:border-amber-700/60 rounded-lg px-2.5 py-1.5 grid grid-cols-2 gap-2 text-[11px] ${isRtl ? 'text-right' : 'text-left'}`}>
                <div className="min-w-0">
                  <span className="text-natural-sub block text-[9.5px] font-medium leading-tight">{tr('نام نمایشی / معروف به', 'الاسم الشائع', 'Known As')}</span>
                  <span className="font-bold text-natural-dark dark:text-slate-100 truncate block leading-snug">{getLocalizedMemberFullName(member, language)}</span>
                </div>
                <div className="min-w-0">
                  <span className="text-amber-800 dark:text-amber-400 block text-[9.5px] font-medium leading-tight">{tr('نام رسمی شناسنامه', 'الاسم الرسمي', 'Official Name')}</span>
                  <span className="font-bold text-amber-950 dark:text-amber-200 truncate block leading-snug">{getLocalizedText(member.officialName, language)} {getLocalizedText(member.lastName, language)}</span>
                </div>
              </div>
            )}

            {/* Dense 2-Column Editorial Key-Value Grid */}
            <div className="grid grid-cols-2 gap-x-3 gap-y-1.5" id="field-birth-death">
              {mergedConfig.showBirthDate !== false && (() => {
                const birthObj = getCalendarFormattedDate(
                  calendarPref,
                  member.birthDate,
                  member.birthDateShamsi,
                  member.birthDateQamari,
                  member.birthDateGregorian,
                  language
                );
                return (
                  <div className="pb-1.5 border-b border-stone-200/70 dark:border-slate-800 min-w-0">
                    <span className="block text-[10px] font-medium text-natural-sub leading-tight">{tr('تاریخ ولادت', 'تاريخ الميلاد', 'Birth Date')}</span>
                    <span className="text-xs font-bold text-natural-dark dark:text-slate-100 tabular-nums leading-snug flex items-center gap-1 flex-wrap mt-0.5">
                      {birthObj.formatted ? (
                        <>
                          <span>{birthObj.formatted}</span>
                          <span className="text-[10px] font-medium text-amber-700/90 dark:text-amber-300/90">{birthObj.suffix}</span>
                        </>
                      ) : (
                        tr('نامشخص', 'غير معروف', 'Unknown')
                      )}
                    </span>
                  </div>
                );
              })()}

              {mergedConfig.showDeathDate !== false && member.isDeceased && (
                (() => {
                  const deathObj = getCalendarFormattedDate(
                    calendarPref,
                    member.deathDate,
                    member.deathDateShamsi,
                    member.deathDateQamari,
                    member.deathDateGregorian,
                    language
                  );
                  return (
                    <div className="pb-1.5 border-b border-stone-200/70 dark:border-slate-800 min-w-0">
                      <span className="block text-[10px] font-medium text-natural-sub leading-tight">{tr('تاریخ وفات', 'تاريخ الوفاة', 'Death Date')}</span>
                      <span className="text-xs font-bold text-natural-dark dark:text-slate-100 tabular-nums leading-snug flex items-center gap-1 flex-wrap mt-0.5">
                        {deathObj.formatted ? (
                          <>
                            <span>{deathObj.formatted}</span>
                            <span className="text-[10px] font-medium text-stone-500 dark:text-stone-400">{deathObj.suffix}</span>
                          </>
                        ) : (
                          tr('نامشخص', 'غير معروف', 'Unknown')
                        )}
                      </span>
                    </div>
                  );
                })()
              )}

              {mergedConfig.showAge && (() => {
                const countParts = (v?: string) => (v ? v.trim().split(/[-/.\s]+/).filter(Boolean).length : 0);
                const resolvedBirthDate =
                  calendarPref === 'qamari' && member.birthDateQamari && (!member.birthDate || countParts(member.birthDateQamari) > countParts(member.birthDate))
                    ? member.birthDateQamari
                    : member.birthDate || member.birthDateShamsi || member.birthDateQamari || member.birthDateGregorian;
                const resolvedBirthCal: CalendarType =
                  resolvedBirthDate === member.birthDateQamari && (!member.birthDate || countParts(member.birthDateQamari) > countParts(member.birthDate))
                    ? 'qamari'
                    : member.birthDate
                    ? (member.birthCalendarType || 'shamsi')
                    : member.birthDateShamsi
                    ? 'shamsi'
                    : member.birthDateQamari
                    ? 'qamari'
                    : 'gregorian';

                const resolvedDeathDate =
                  calendarPref === 'qamari' && member.deathDateQamari && (!member.deathDate || countParts(member.deathDateQamari) > countParts(member.deathDate))
                    ? member.deathDateQamari
                    : member.deathDate || member.deathDateShamsi || member.deathDateQamari || member.deathDateGregorian;
                const resolvedDeathCal: CalendarType =
                  resolvedDeathDate === member.deathDateQamari && (!member.deathDate || countParts(member.deathDateQamari) > countParts(member.deathDate))
                    ? 'qamari'
                    : member.deathDate
                    ? (member.deathCalendarType || 'shamsi')
                    : member.deathDateShamsi
                    ? 'shamsi'
                    : member.deathDateQamari
                    ? 'qamari'
                    : 'gregorian';

                const ageObj = calculateAge(
                  resolvedBirthDate,
                  resolvedDeathDate,
                  member.isDeceased,
                  resolvedBirthCal,
                  resolvedDeathCal,
                  language,
                  calendarPref
                );
                if (!ageObj) return null;

                return (
                  <div className="pb-1.5 border-b border-stone-200/70 dark:border-slate-800 min-w-0">
                    <span className="block text-[10px] font-medium text-natural-sub leading-tight">
                      {ageObj.isDeceased ? tr('سن هنگام وفات', 'العمر عند الوفاة', 'Age at Death') : tr('سن فعلی', 'العمر الحالي', 'Current Age')}
                    </span>
                    <span className={`text-xs font-bold tabular-nums leading-snug block mt-0.5 ${calendarPref === 'qamari' ? 'text-emerald-800 dark:text-emerald-300' : 'text-amber-800 dark:text-amber-300'}`}>
                      {ageObj.formattedText}
                    </span>
                  </div>
                );
              })()}

              {/* Clan / Lineage / Honorific Title */}
              {clanTitleInfo && (
                <div className="pb-1.5 border-b border-stone-200/70 dark:border-slate-800 min-w-0" id="field-clan">
                  <span className="block text-[10px] font-medium text-natural-sub leading-tight">{tr('خاندان / عنوان', 'العائلة / اللقب', 'Clan / Title')}</span>
                  <span className="text-xs font-bold text-natural-dark dark:text-slate-100 leading-snug block truncate mt-0.5">
                    {clanTitleInfo.label}
                  </span>
                </div>
              )}

              {/* Place of Birth */}
              {mergedConfig.showBirthPlace && member.birthPlace && (
                <div className="pb-1.5 border-b border-stone-200/70 dark:border-slate-800 min-w-0" id="field-birthplace">
                  <span className="block text-[10px] font-medium text-natural-sub leading-tight">{tr('محل تولد', 'مكان الميلاد', 'Birth Place')}</span>
                  <span className="text-xs font-bold text-natural-dark dark:text-slate-100 leading-snug block truncate mt-0.5">{getLocalizedText(member.birthPlace, language)}</span>
                </div>
              )}

              {/* Place of Death */}
              {mergedConfig.showDeathPlace !== false && member.isDeceased && member.deathPlace && (
                <div className="pb-1.5 border-b border-stone-200/70 dark:border-slate-800 min-w-0" id="field-deathplace">
                  <span className="block text-[10px] font-medium text-natural-sub leading-tight">{tr('محل وفات', 'مكان الوفاة', 'Place of Death')}</span>
                  <span className="text-xs font-bold text-natural-dark dark:text-slate-100 leading-snug block truncate mt-0.5">{getLocalizedText(member.deathPlace, language)}</span>
                </div>
              )}

              {/* Current Residence */}
              {mergedConfig.showResidence && !member.isDeceased && member.currentResidence && (
                <div className="pb-1.5 border-b border-stone-200/70 dark:border-slate-800 min-w-0" id="field-residence">
                  <span className="block text-[10px] font-medium text-natural-sub leading-tight">{tr('محل سکونت', 'مكان الإقامة', 'Residence')}</span>
                  <span className="text-xs font-bold text-natural-dark dark:text-slate-100 leading-snug block truncate mt-0.5">{getLocalizedText(member.currentResidence, language)}</span>
                </div>
              )}

              {/* Occupation */}
              {mergedConfig.showOccupation && member.occupation && (
                <div className="pb-1.5 border-b border-stone-200/70 dark:border-slate-800 min-w-0" id="field-occupation">
                  <span className="block text-[10px] font-medium text-natural-sub leading-tight">{tr('شغل / حرفه', 'المهنة', 'Occupation')}</span>
                  <span className="text-xs font-bold text-natural-dark dark:text-slate-100 leading-snug block truncate mt-0.5">{getLocalizedText(member.occupation, language)}</span>
                </div>
              )}

              {/* Phone */}
              {mergedConfig.showContacts && !member.isDeceased && member.phone && (!privacyShieldEnabled || isAuthenticated) && (
                <div className="pb-1.5 border-b border-stone-200/70 dark:border-slate-800 min-w-0" id="field-phone">
                  <span className="block text-[10px] font-medium text-natural-sub leading-tight">{tr('تلفن تماس', 'الهاتف', 'Phone')}</span>
                  <a href={`tel:${member.phone}`} className="text-xs font-bold text-primary hover:underline font-mono tabular-nums block truncate mt-0.5">
                    {member.phone}
                  </a>
                </div>
              )}

              {/* Email */}
              {mergedConfig.showContacts && !member.isDeceased && member.email && (!privacyShieldEnabled || isAuthenticated) && (
                <div className="col-span-2 pb-1.5 border-b border-stone-200/70 dark:border-slate-800 min-w-0" id="field-email">
                  <span className="block text-[10px] font-medium text-natural-sub leading-tight">{tr('ایمیل', 'البريد الإلكتروني', 'Email')}</span>
                  <a href={`mailto:${member.email}`} className="text-xs font-medium text-primary hover:underline font-mono block truncate mt-0.5">
                    {member.email}
                  </a>
                </div>
              )}

              {/* Optional Comparative 3-Calendar Panel */}
              {showAllCalendars && (
                <div className="col-span-2 p-2 rounded-lg bg-amber-50/60 dark:bg-slate-900/60 border border-amber-200/70 dark:border-slate-800 grid grid-cols-3 gap-1.5 text-[10.5px]">
                  <div className="text-center">
                    <span className="block text-[9.5px] text-amber-700 dark:text-amber-400 font-bold">{tr('شمسی', 'شمسي', 'Solar')}</span>
                    <span className="font-bold text-natural-dark dark:text-white tabular-nums">
                      {fmtDigits(member.birthDateShamsi || member.birthDate || '—')}
                    </span>
                  </div>
                  <div className="text-center border-x border-amber-200/60 dark:border-slate-700/70 px-1">
                    <span className="block text-[9.5px] text-emerald-700 dark:text-emerald-400 font-bold">{tr('قمری', 'قمري', 'Lunar')}</span>
                    <span className="font-bold text-natural-dark dark:text-white tabular-nums">
                      {member.birthDateQamari ? `${fmtDigits(member.birthDateQamari)} ${tr('هـ.ق', 'هـ', 'AH')}` : '—'}
                    </span>
                  </div>
                  <div className="text-center">
                    <span className="block text-[9.5px] text-blue-700 dark:text-blue-400 font-bold">{tr('میلادی', 'ميلادي', 'Greg.')}</span>
                    <span className="font-bold text-natural-dark dark:text-white tabular-nums">
                      {member.birthDateGregorian ? `${fmtDigits(member.birthDateGregorian)} ${tr('م', 'م', 'AD')}` : '—'}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Biography */}
          {mergedConfig.showBiography && member.bio && (
            <div className="border-t border-natural-border/70 pt-2.5 space-y-1.5" id="detail-biography">
              <h3 className="text-[11px] font-bold text-natural-sub flex items-center gap-1">
                <FileText className="w-3 h-3 text-primary" />
                <span>{tr('شرح حال و زندگینامه', 'السيرة الذاتية', 'Biography')}</span>
              </h3>
              <p className="text-[12.5px] text-natural-text/90 leading-relaxed bg-white/55 dark:bg-slate-800/40 px-2.5 py-2 rounded-xl border border-natural-border/70 whitespace-pre-wrap">
                {member.bio}
              </p>
            </div>
          )}

          {/* Identity Documents, Historical Deeds, Waqf, Birth & Death Certificates Gallery */}
          {mergedConfig.showDocuments && (
            <div className="border-t border-natural-border/70 pt-2.5 space-y-2" id="detail-identity-documents">
              <div className="flex items-center justify-between flex-wrap gap-1.5">
                {mergedConfig.showMediaAddButtons !== false && onEdit && isAuthenticated && (
                  <button
                    type="button"
                    onClick={() => setIsDocModalOpen(true)}
                    className="px-2 py-0.5 bg-amber-700/10 hover:bg-amber-700/20 text-amber-900 dark:text-amber-300 border border-amber-600/30 rounded-lg text-[10.5px] font-bold flex items-center gap-1 transition-all cursor-pointer active:scale-95"
                    id="btn-detail-add-doc"
                  >
                    <Camera className="w-3 h-3" />
                    <span>{tr('افزودن سند', 'إضافة وثيقة', 'Add Doc')}</span>
                  </button>
                )}
                <h3 className="text-[11px] font-bold text-natural-sub flex items-center gap-1">
                  <FileText className="w-3 h-3 text-primary" />
                  <span>{tr('اسناد و مدارک', 'الوثائق والمستندات', 'Documents')} ({fmtDigits(isAuthenticated ? (member.documents?.length || 0) : ((member.documents || []).filter(isPublicDocument).length))})</span>
                </h3>
              </div>

              {(() => {
                const allDocs = member.documents || [];
                const visibleDocs = isAuthenticated ? allDocs : allDocs.filter(isPublicDocument);
                const hiddenPrivateCount = allDocs.length - visibleDocs.length;

                return (
                  <div className="space-y-1.5">
                    {hiddenPrivateCount > 0 && !isAuthenticated && (
                      <div className="px-2.5 py-1.5 bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/60 rounded-lg flex items-center justify-between gap-2 text-[10.5px]">
                        <span className="text-amber-900 dark:text-amber-200 font-medium flex items-center gap-1">
                          <Lock className="w-3 h-3 text-amber-700 shrink-0" />
                          <span>
                            {tr(
                              `${fmtDigits(hiddenPrivateCount)} مدرک محرمانه (مخصوص مدیر)`,
                              `${fmtDigits(hiddenPrivateCount)} وثيقة سرية (للمدير فقط)`,
                              `${fmtDigits(hiddenPrivateCount)} confidential doc(s) (admin only)`
                            )}
                          </span>
                        </span>
                        {onRequestAdminAuth && (
                          <button
                            type="button"
                            onClick={onRequestAdminAuth}
                            className="text-[10px] font-bold text-amber-900 bg-amber-200/70 hover:bg-amber-200 px-1.5 py-0.5 rounded transition-all shrink-0 cursor-pointer"
                          >
                            {tr('ورود مدیر', 'دخول المدير', 'Login')}
                          </button>
                        )}
                      </div>
                    )}

                    {visibleDocs.length > 0 ? (
                      <div className="grid grid-cols-2 gap-1.5">
                        {visibleDocs.map((doc, idx) => (
                          <div
                            key={doc.id || idx}
                            onClick={() => {
                              setRotationDegree(0);
                              setSelectedDoc(doc);
                            }}
                            className="group relative bg-white dark:bg-slate-800/60 border border-natural-border hover:border-primary rounded-lg p-1.5 transition-all cursor-pointer flex flex-col justify-between"
                          >
                            <div className="relative h-20 bg-slate-100 rounded-md overflow-hidden border border-natural-border/40 flex items-center justify-center">
                              <img
                                src={doc.url}
                                alt={doc.title}
                                loading="lazy"
                                className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                              />
                              <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                <Eye className="w-4 h-4 text-white drop-shadow" />
                              </div>
                            </div>
                            <div className="pt-1 flex items-center justify-between gap-1">
                              <span className="text-[10.5px] font-bold text-natural-dark dark:text-slate-100 truncate" title={doc.title}>
                                {doc.title}
                              </span>
                              {doc.uploadDate && (
                                <span className="text-[9px] text-natural-sub shrink-0 tabular-nums">{fmtDigits(doc.uploadDate)}</span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="px-2.5 py-1.5 bg-white/40 dark:bg-slate-800/30 border border-natural-border/60 rounded-lg text-center">
                        <p className="text-[11px] text-natural-sub">
                          {allDocs.length > 0
                            ? tr('سند عمومی ثبت نشده است.', 'لا توجد وثائق عامة.', 'No public documents.')
                            : tr('سند یا مدرکی ثبت نشده است.', 'لا توجد وثائق مسجلة.', 'No documents recorded.')}
                        </p>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          )}

          {/* Voice Memories & Audio Archive */}
          {mergedConfig.showAudioMemories && isAuthenticated && (
            <div className="border-t border-natural-border/70 pt-2.5 space-y-2" id="detail-audio-memories">
              <div className="flex items-center justify-between">
                {mergedConfig.showMediaAddButtons !== false && onEdit && (
                  <button
                    type="button"
                    onClick={() => setIsAudioModalOpen(true)}
                    className="px-2 py-0.5 bg-primary/10 hover:bg-primary/20 text-primary border border-primary/20 rounded-lg text-[10.5px] font-bold flex items-center gap-1 transition-all cursor-pointer"
                    id="btn-detail-add-audio"
                  >
                    <Mic className="w-3 h-3" />
                    <span>{tr('افزودن صوت', 'إضافة صوت', 'Add Audio')}</span>
                  </button>
                )}
                <h3 className="text-[11px] font-bold text-natural-sub flex items-center gap-1">
                  <Music className="w-3 h-3 text-primary" />
                  <span>{tr('فایل‌های صوتی', 'الملفات الصوتية', 'Voice Memories')} ({fmtDigits(member.audioMemories?.length || 0)})</span>
                </h3>
              </div>

              {member.audioMemories && member.audioMemories.length > 0 ? (
                <div className="space-y-2">
                  {member.audioMemories.map((aud, idx) => (
                    <AudioPlayerWidget
                      key={aud.id || idx}
                      audio={aud}
                      member={member}
                      variant="compact"
                    />
                  ))}
                </div>
              ) : (
                <div className="px-2.5 py-1.5 bg-white/40 dark:bg-slate-800/30 border border-natural-border/60 rounded-lg flex items-center justify-center gap-2 text-[11px] text-natural-sub">
                  <span>{tr('فایل صوتی ثبت نشده است.', 'لا توجد ملفات صوتية.', 'No audio files.')}</span>
                  {mergedConfig.showMediaAddButtons !== false && onEdit && (
                    <button
                      type="button"
                      onClick={() => setIsAudioModalOpen(true)}
                      className="text-primary font-bold hover:underline cursor-pointer inline-flex items-center gap-0.5"
                    >
                      <Mic className="w-3 h-3" />
                      <span>{tr('ضبط', 'تسجيل', 'Record')}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Video Memories & Multi-Format Video Player */}
          {mergedConfig.showVideoMemories !== false && (isAuthenticated || (member.videoMemories && member.videoMemories.length > 0)) && (
            <div className="border-t border-natural-border/70 pt-2.5 space-y-2" id="detail-video-memories">
              <div className="flex items-center justify-between flex-wrap gap-1.5">
                {mergedConfig.showMediaAddButtons !== false && (onSaveVideo || (onEdit && isAuthenticated)) && (
                  <button
                    type="button"
                    onClick={() => setIsVideoModalOpen(true)}
                    className="px-2 py-0.5 bg-primary/10 hover:bg-primary/20 text-primary border border-primary/20 rounded-lg text-[10.5px] font-bold flex items-center gap-1 transition-all cursor-pointer"
                    id="btn-detail-add-video"
                  >
                    <Video className="w-3 h-3" />
                    <span>{tr('افزودن ویدیو', 'إضافة فيديو', 'Add Video')}</span>
                  </button>
                )}
                <h3 className="text-[11px] font-bold text-natural-sub flex items-center gap-1">
                  <Film className="w-3 h-3 text-primary" />
                  <span>{tr('فایل‌های ویدیویی', 'مقاطع الفيديو', 'Video Memories')} ({fmtDigits(member.videoMemories?.length || 0)})</span>
                </h3>
              </div>

              {member.videoMemories && member.videoMemories.length > 0 ? (
                <div className="space-y-2">
                  {member.videoMemories.map((vid, idx) => (
                    <VideoPlayerWidget
                      key={vid.id || idx}
                      video={vid}
                      variant="compact"
                    />
                  ))}
                </div>
              ) : (
                <div className="px-2.5 py-1.5 bg-white/40 dark:bg-slate-800/30 border border-natural-border/60 rounded-lg flex items-center justify-center gap-2 text-[11px] text-natural-sub">
                  <span>{tr('ویدیویی ثبت نشده است.', 'لا توجد مقاطع فيديو.', 'No videos yet.')}</span>
                  {mergedConfig.showMediaAddButtons !== false && (onSaveVideo || onEdit) && (
                    <button
                      type="button"
                      onClick={() => setIsVideoModalOpen(true)}
                      className="text-primary font-bold hover:underline cursor-pointer inline-flex items-center gap-0.5"
                    >
                      <Video className="w-3 h-3" />
                      <span>{tr('افزودن', 'إضافة', 'Add')}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Compact Relationships Section */}
          {mergedConfig.showRelationships && (
            <div className="border-t border-natural-border/70 pt-2.5 space-y-2.5" id="detail-relationships">
            <h3 className="text-[11px] font-bold text-natural-sub">{tr('روابط فامیلی و خویشاوندی', 'الروابط العائلية', 'Family Relationships')}</h3>

            {/* Grandparents (2-column compact grid) */}
            {mergedConfig.showGrandparents !== false && (paternalGrandfather || paternalGrandmother || maternalGrandfather || maternalGrandmother) && (
              <div className="space-y-1" id="grandparents-group">
                <label className="text-[10px] font-semibold text-natural-sub block">{tr('پدربزرگ و مادربزرگ', 'الأجداد والجدات', 'Grandparents')}</label>
                <div className="grid grid-cols-2 gap-1.5">
                  {paternalGrandfather && (
                    <button
                      type="button"
                      onClick={() => onSelectMember(paternalGrandfather.id)}
                      className={`w-full ${isRtl ? 'text-right' : 'text-left'} px-2 py-1.5 bg-white/70 dark:bg-slate-800/50 hover:bg-natural-footer/50 border border-natural-border/80 rounded-lg text-[11px] font-bold text-natural-dark dark:text-slate-100 transition-all cursor-pointer min-w-0`}
                      id={`link-paternal-gf-${paternalGrandfather.id}`}
                    >
                      <span className="block text-[9px] text-primary font-medium leading-none">{tr('پدربزرگ پدری', 'الجد لأب', 'Paternal GF')}</span>
                      <span className="block truncate mt-0.5">{getLocalizedMemberFullName(paternalGrandfather, language)}</span>
                    </button>
                  )}
                  {paternalGrandmother && (() => {
                    const isPgMasked = isFemaleMemberLocked(paternalGrandmother, allMembers, isGenderUnlocked);
                    return (
                      <button
                        type="button"
                        onClick={() => onSelectMember(paternalGrandmother.id)}
                        className={`w-full ${isRtl ? 'text-right' : 'text-left'} px-2 py-1.5 bg-white/70 dark:bg-slate-800/50 hover:bg-natural-footer/50 border border-natural-border/80 rounded-lg text-[11px] font-bold text-natural-dark dark:text-slate-100 transition-all cursor-pointer min-w-0`}
                        id={`link-paternal-gm-${paternalGrandmother.id}`}
                      >
                        <span className="block text-[9px] text-primary font-medium leading-none">{tr('مادربزرگ پدری', 'الجدة لأب', 'Paternal GM')}</span>
                        <span className="flex items-center gap-1 mt-0.5 min-w-0">
                          <span className="truncate">{getDisplayMemberName(paternalGrandmother, allMembers, isGenderUnlocked, language, 'grandmother', true)}</span>
                          {isPgMasked && <Lock className="w-2.5 h-2.5 text-amber-700 shrink-0" />}
                        </span>
                      </button>
                    );
                  })()}
                  {maternalGrandfather && (
                    <button
                      type="button"
                      onClick={() => onSelectMember(maternalGrandfather.id)}
                      className={`w-full ${isRtl ? 'text-right' : 'text-left'} px-2 py-1.5 bg-white/70 dark:bg-slate-800/50 hover:bg-natural-footer/50 border border-natural-border/80 rounded-lg text-[11px] font-bold text-natural-dark dark:text-slate-100 transition-all cursor-pointer min-w-0`}
                      id={`link-maternal-gf-${maternalGrandfather.id}`}
                    >
                      <span className="block text-[9px] text-primary font-medium leading-none">{tr('پدربزرگ مادری', 'الجد لأم', 'Maternal GF')}</span>
                      <span className="block truncate mt-0.5">{getDisplayMemberName(maternalGrandfather, allMembers, isGenderUnlocked, language)}</span>
                    </button>
                  )}
                  {maternalGrandmother && (() => {
                    const isMgMasked = isFemaleMemberLocked(maternalGrandmother, allMembers, isGenderUnlocked);
                    return (
                      <button
                        type="button"
                        onClick={() => onSelectMember(maternalGrandmother.id)}
                        className={`w-full ${isRtl ? 'text-right' : 'text-left'} px-2 py-1.5 bg-white/70 dark:bg-slate-800/50 hover:bg-natural-footer/50 border border-natural-border/80 rounded-lg text-[11px] font-bold text-natural-dark dark:text-slate-100 transition-all cursor-pointer min-w-0`}
                        id={`link-maternal-gm-${maternalGrandmother.id}`}
                      >
                        <span className="block text-[9px] text-primary font-medium leading-none">{tr('مادربزرگ مادری', 'الجدة لأم', 'Maternal GM')}</span>
                        <span className="flex items-center gap-1 mt-0.5 min-w-0">
                          <span className="truncate">{getDisplayMemberName(maternalGrandmother, allMembers, isGenderUnlocked, language, 'grandmother', true)}</span>
                          {isMgMasked && <Lock className="w-2.5 h-2.5 text-amber-700 shrink-0" />}
                        </span>
                      </button>
                    );
                  })()}
                </div>
              </div>
            )}

            {/* Parents side-by-side */}
            {mergedConfig.showParents !== false && (father || mother) && (
              <div className={`grid gap-1.5 ${father && mother ? 'grid-cols-2' : 'grid-cols-1'}`}>
                {father && (
                  <div className="space-y-0.5 min-w-0" id="parent-father-group">
                    <div className="flex items-center justify-between gap-1">
                      <label className="text-[10px] font-semibold text-natural-sub block">{tr('پدر', 'الأب', 'Father')}</label>
                      {maternalInfo.isMaternal && (
                        <span className="text-[9px] text-slate-500 truncate">{tr('غیرپدری', 'غير أبوي', 'Non-paternal')}</span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onSelectMember(father.id)}
                      className={`w-full ${isRtl ? 'text-right' : 'text-left'} px-2 py-1.5 bg-white/70 dark:bg-slate-800/50 hover:bg-natural-footer/50 border border-natural-border/80 rounded-lg flex items-center justify-between gap-1 text-[11.5px] font-bold text-natural-dark dark:text-slate-100 transition-all cursor-pointer min-w-0`}
                      id={`link-father-${father.id}`}
                    >
                      <span className="truncate">{getDisplayMemberName(father, allMembers, isGenderUnlocked, language)}</span>
                      <Link2 className="w-3 h-3 text-natural-sub shrink-0" />
                    </button>
                  </div>
                )}

                {mother && (
                  <div className="space-y-0.5 min-w-0" id="parent-mother-group">
                    <div className="flex items-center justify-between gap-1">
                      <label className="text-[10px] font-semibold text-natural-sub block">{tr('مادر', 'الأم', 'Mother')}</label>
                      {maternalInfo.isMaternal && (
                        <span className="text-[9px] text-purple-800 dark:text-purple-300 font-bold truncate">
                          {t('canvas.maternalBadge')}
                        </span>
                      )}
                    </div>
                    {(() => {
                      const isMotherMasked = isFemaleMemberLocked(mother, allMembers, isGenderUnlocked);
                      const displayMotherName = getMaskedMotherName(mother, allMembers, isGenderUnlocked, language);
                      return (
                        <button
                          type="button"
                          onClick={() => onSelectMember(mother.id)}
                          className={`w-full ${isRtl ? 'text-right' : 'text-left'} px-2 py-1.5 ${maternalInfo.isMaternal ? 'bg-purple-50/70 dark:bg-purple-950/40 hover:bg-purple-100/60 border-purple-300/80 dark:border-purple-700' : 'bg-white/70 dark:bg-slate-800/50 hover:bg-natural-footer/50 border-natural-border/80'} border rounded-lg flex items-center justify-between gap-1 text-[11.5px] font-bold text-natural-dark dark:text-slate-100 transition-all cursor-pointer min-w-0`}
                          id={`link-mother-${mother.id}`}
                        >
                          <span className="flex items-center gap-1 min-w-0">
                            <span className="truncate">{displayMotherName}</span>
                            {isMotherMasked && <Lock className="w-2.5 h-2.5 text-amber-700 shrink-0" />}
                          </span>
                          <Link2 className="w-3 h-3 text-natural-sub shrink-0" />
                        </button>
                      );
                    })()}
                  </div>
                )}
              </div>
            )}

            {/* Spouses List */}
            {mergedConfig.showSpouses !== false && (spouses.length > 0 ? (
              <div className="space-y-1" id="spouse-group">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-semibold text-natural-sub block">
                    {t('canvas.spouseLabel')} ({fmtDigits(spouses.length)})
                  </label>
                  {isAuthenticated && onAddRelative && (
                    <button
                      type="button"
                      onClick={() => onAddRelative(member.id, 'spouse')}
                      className="text-[10px] font-bold text-rose-800 hover:text-rose-900 bg-rose-50 hover:bg-rose-100/80 px-1.5 py-0.5 rounded border border-rose-200 transition-colors cursor-pointer flex items-center gap-0.5"
                    >
                      <Plus className="w-2.5 h-2.5" />
                      <span>{t('detail.addSpouse')}</span>
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 gap-1" id="spouses-list">
                  {spouses.map((sp, sIdx) => {
                    const spStatus = getSpouseRelationStatus(member, sp, spouses);
                    const isDivorced = spStatus.isDivorced;
                    const isFormer = spStatus.isFormer;
                    const isDeceasedFormer = spStatus.isDeceasedFormer;
                    const isSpouseMasked = isFemaleMemberLocked(sp, allMembers, isGenderUnlocked);
                    const spouseDisplayName = getDisplayMemberName(sp, allMembers, isGenderUnlocked, language, 'wife', true);
                    return (
                      <button
                        key={`spouse_${sp.id}_${sIdx}`}
                        type="button"
                        onClick={() => onSelectMember(sp.id)}
                        className={`w-full ${isRtl ? 'text-right' : 'text-left'} px-2 py-1.5 rounded-lg flex items-center justify-between text-[11.5px] font-bold transition-all cursor-pointer border ${
                          isDivorced
                            ? 'bg-amber-50/70 hover:bg-amber-100/80 border-amber-300 text-amber-950'
                            : isDeceasedFormer
                            ? 'bg-stone-100/85 hover:bg-stone-200/75 border-stone-300 text-stone-800'
                            : 'bg-rose-50/50 dark:bg-rose-950/30 hover:bg-rose-100/60 border-rose-200/80 dark:border-rose-800/60 text-natural-dark dark:text-slate-100'
                        }`}
                        id={`link-spouse-${sp.id}`}
                      >
                        <span className="flex items-center gap-1.5 truncate">
                          {isDivorced || isDeceasedFormer ? (
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-600 shrink-0" />
                          ) : (
                            <Heart className="w-3 h-3 text-rose-600 fill-rose-100 shrink-0" />
                          )}
                          <span className="truncate">{spouseDisplayName}</span>
                          {isSpouseMasked && <Lock className="w-2.5 h-2.5 text-amber-700 shrink-0" />}
                          {isDivorced ? (
                            <span className="text-[9px] font-bold text-amber-800 shrink-0">· {t('canvas.divorced')}</span>
                          ) : isDeceasedFormer ? (
                            <span className="text-[9px] font-bold text-stone-600 shrink-0">· {t('canvas.formerSpouseBadge')}</span>
                          ) : spStatus.isCurrentExplicit ? (
                            <span className="text-[9px] font-bold text-rose-700 shrink-0">
                              · {spStatus.activeCount > 1
                                ? `${t('canvas.currentSpouseBadge')} (${fmtDigits(spStatus.activeIndex)})`
                                : t('canvas.currentSpouseBadge')}
                            </span>
                          ) : null}
                          {sp.isDeceased && !isSpouseMasked && (
                            <span className="text-[9px] text-stone-500 shrink-0">· {t('detail.deceased')}</span>
                          )}
                        </span>
                        <Link2 className={`w-3 h-3 shrink-0 ${isDivorced ? 'text-amber-600' : isFormer ? 'text-stone-500' : 'text-rose-500'}`} />
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : isAuthenticated && onAddRelative ? (
              <div className="space-y-1" id="spouse-empty-group">
                <label className="text-[10px] font-semibold text-natural-sub block">{t('canvas.spouseLabel')}</label>
                <button
                  type="button"
                  onClick={() => onAddRelative(member.id, 'spouse')}
                  className="w-full text-center px-2 py-1.5 bg-rose-50/30 hover:bg-rose-50/70 border border-dashed border-rose-300/80 rounded-lg text-[11px] font-bold text-rose-800 transition-all cursor-pointer flex items-center justify-center gap-1"
                  id="btn-add-spouse-from-detail"
                >
                  <Plus className="w-3 h-3" />
                  <span>{t('detail.addSpouse')}</span>
                </button>
              </div>
            ) : null)}

            {/* Children (2-column compact grid) */}
            {mergedConfig.showChildren !== false && children.length > 0 && (
              <div className="space-y-1" id="children-group">
                <label className="text-[10px] font-semibold text-natural-sub block">{tr('فرزندان', 'الأبناء والبنات', 'Children')} ({fmtDigits(children.length)})</label>
                <div className="grid grid-cols-2 gap-1.5" id="children-list">
                  {children.map((child, idx) => {
                    const otherParentId = member.gender === 'male' ? child.motherId : child.fatherId;
                    const otherParent = otherParentId ? allMembers[otherParentId] : null;
                    const otherParentStatus = otherParent
                      ? getSpouseRelationStatus(member, otherParent, spouses)
                      : null;
                    const isFromDivorcedSpouse = Boolean(otherParentStatus?.isDivorced);
                    const isFromFormerSpouse = Boolean(otherParentStatus?.isFormer);
                    const isChildMasked = isFemaleMemberLocked(child, allMembers, isGenderUnlocked);
                    const isOtherParentMasked = isFemaleMemberLocked(otherParent, allMembers, isGenderUnlocked);
                    const childDisplayName = getDisplayMemberName(child, allMembers, isGenderUnlocked, language, 'daughter', true);
                    const otherParentLabel = otherParent
                      ? (isOtherParentMasked
                          ? getMaskedRelativeLabel('mother', language, false)
                          : getLocalizedText(otherParent.firstName, language))
                      : '';
                    return (
                      <button
                        key={`child_${child.id}_${idx}`}
                        type="button"
                        onClick={() => onSelectMember(child.id)}
                        className={`w-full ${isRtl ? 'text-right' : 'text-left'} px-2 py-1.5 bg-white/70 dark:bg-slate-800/50 hover:bg-natural-footer/50 border border-natural-border/80 rounded-lg text-[11px] font-bold text-natural-dark dark:text-slate-100 transition-all cursor-pointer min-w-0`}
                        id={`link-child-${child.id}`}
                      >
                        <div className="flex items-center justify-between gap-1 min-w-0">
                          <span className="flex items-center gap-1 min-w-0">
                            <span className="truncate">{childDisplayName}</span>
                            {isChildMasked && <Lock className="w-2.5 h-2.5 text-amber-700 shrink-0" />}
                          </span>
                          <Link2 className="w-2.5 h-2.5 text-natural-sub shrink-0" />
                        </div>
                        {otherParent && (spouses.length > 1 || isFromFormerSpouse) && (
                          <span
                            className={`block text-[9px] truncate leading-tight mt-0.5 ${
                              isFromDivorcedSpouse
                                ? 'font-bold text-amber-800 dark:text-amber-300'
                                : isFromFormerSpouse
                                ? 'font-medium text-stone-500'
                                : 'font-medium text-emerald-700 dark:text-emerald-400'
                            }`}
                          >
                            {otherParentLabel}{' '}
                            {isFromDivorcedSpouse
                              ? `(${t('canvas.divorced')})`
                              : isFromFormerSpouse
                              ? `(${t('canvas.formerSpouseBadge')})`
                              : otherParentStatus?.isCurrentExplicit
                              ? `(${t('canvas.currentSpouseBadge')})`
                              : ''}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Siblings (2-column compact grid) */}
            {mergedConfig.showSiblings !== false && siblings.length > 0 && (
              <div className="space-y-1" id="siblings-group">
                <label className="text-[10px] font-semibold text-natural-sub block">{tr('خواهران و برادران', 'الإخوة والأخوات', 'Siblings')} ({fmtDigits(siblings.length)})</label>
                <div className="grid grid-cols-2 gap-1.5" id="siblings-list">
                  {siblings.map((sib, idx) => {
                    const isSibMasked = isFemaleMemberLocked(sib, allMembers, isGenderUnlocked);
                    return (
                      <button
                        key={`sib_${sib.id}_${idx}`}
                        type="button"
                        onClick={() => onSelectMember(sib.id)}
                        className={`w-full ${isRtl ? 'text-right' : 'text-left'} px-2 py-1.5 bg-white/70 dark:bg-slate-800/50 hover:bg-natural-footer/50 border border-natural-border/80 rounded-lg flex items-center justify-between gap-1 text-[11px] font-bold text-natural-dark dark:text-slate-100 transition-all cursor-pointer min-w-0`}
                        id={`link-sibling-${sib.id}`}
                      >
                        <span className="flex items-center gap-1 min-w-0">
                          <span className="truncate">{getDisplayMemberName(sib, allMembers, isGenderUnlocked, language, 'sister', true)}</span>
                          {isSibMasked && <Lock className="w-2.5 h-2.5 text-amber-700 shrink-0" />}
                        </span>
                        <Link2 className="w-2.5 h-2.5 text-natural-sub shrink-0" />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {!hasAnyRelatives && (
              <p className="text-[11px] text-natural-sub italic bg-natural-footer/30 px-2.5 py-2 rounded-lg border border-natural-border/50">
                {tr('هیچ رابطه خویشاوندی مستقیمی برای این فرد در شجره‌نامه ثبت نشده است.', 'لم تُسجّل أي روابط عائلية مباشرة لهذا الشخص في الشجرة.', 'No direct family relationships recorded for this person.')}
              </p>
            )}

          </div>
          )}
        </div>

      </div>

      {/* Lightbox Full Screen Document Viewer Modal */}
      {selectedDoc && (
        <div
          className="fixed inset-0 bg-black/85 backdrop-blur-md z-50 flex flex-col items-center justify-between p-4 animate-in fade-in duration-200"
          id="doc-lightbox-overlay"
        >
          {/* Lightbox Header */}
          <div className="w-full max-w-4xl flex items-center justify-between py-2 px-3 text-white">
            <button
              onClick={() => setSelectedDoc(null)}
              className="p-2 bg-white/10 hover:bg-white/20 text-white rounded-xl transition-colors cursor-pointer"
              title={tr('بستن', 'إغلاق', 'Close')}
            >
              <X className="w-6 h-6" />
            </button>
            <div className="text-center">
              <h3 className="text-sm font-black text-amber-200">{selectedDoc.title}</h3>
              <p className="text-[11px] text-slate-300">
                {tr('مدرک هویتی', 'وثيقة هوية', 'Identity Document')} {getLocalizedMemberFullName(member, language)}
                {selectedDoc.uploadDate ? ` • ${tr('تاریخ ثبت:', 'تاريخ التسجيل:', 'Date:')} ${fmtDigits(selectedDoc.uploadDate)}` : ''}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setRotationDegree((prev) => (prev + 90) % 360)}
                className="p-2 bg-white/10 hover:bg-white/20 text-white rounded-xl transition-colors cursor-pointer"
                title={tr('چرخش عکس', 'تدوير الصورة', 'Rotate Image')}
              >
                <RotateCw className="w-5 h-5" />
              </button>
              <a
                href={selectedDoc.url}
                download={`${member.firstName}_${member.lastName}_${selectedDoc.title}.jpg`}
                className="p-2 bg-amber-500 hover:bg-amber-600 text-white rounded-xl transition-colors cursor-pointer flex items-center gap-1 text-xs font-bold shadow-md"
                title={tr('دانلود تصویر با کیفیت اصلی', 'تنزيل الصورة بالجودة الأصلية', 'Download Original Quality')}
              >
                <Download className="w-5 h-5" />
                <span className="hidden sm:inline">{tr('دانلود', 'تنزيل', 'Download')}</span>
              </a>
            </div>
          </div>

          {/* Lightbox Image Container */}
          <div className="flex-1 w-full flex items-center justify-center overflow-hidden p-2">
            <img
              src={selectedDoc.url}
              alt={selectedDoc.title}
              style={{ transform: `rotate(${rotationDegree}deg)` }}
              className="max-h-[78vh] max-w-full object-contain rounded-xl shadow-2xl transition-transform duration-300"
            />
          </div>

          {/* Lightbox Footer Notes */}
          {selectedDoc.notes && (
            <div className="w-full max-w-xl bg-white/10 backdrop-blur-md p-3 rounded-2xl border border-white/10 text-white text-xs text-center">
              {selectedDoc.notes}
            </div>
          )}
        </div>
      )}

      {/* Document Capture Modal */}
      <DocumentCaptureModal
        isOpen={isDocModalOpen}
        onClose={() => setIsDocModalOpen(false)}
        onSaveDocument={(newDoc) => {
          const updatedDocs = [...(member.documents || []), newDoc];
          const updatedMember: FamilyMember = {
            ...member,
            documents: updatedDocs,
          };
          if (onEdit) {
            onEdit(updatedMember);
          }
        }}
        memberName={getLocalizedMemberFullName(member, language)}
      />

      {/* Audio Recorder & Upload Modal */}
      <AudioRecorderModal
        isOpen={isAudioModalOpen}
        onClose={() => setIsAudioModalOpen(false)}
        onSave={(newAudio) => {
          const updatedAudios = [...(member.audioMemories || []), newAudio];
          const updatedMember: FamilyMember = {
            ...member,
            audioMemories: updatedAudios,
          };
          if (onEdit) {
            onEdit(updatedMember);
          }
        }}
        memberName={getLocalizedMemberFullName(member, language)}
      />

      {/* Video Upload, URL & Capture Modal */}
      <VideoCaptureModal
        isOpen={isVideoModalOpen}
        onClose={() => setIsVideoModalOpen(false)}
        onSave={(newVideo) => {
          if (onSaveVideo) {
            onSaveVideo(member.id, newVideo);
            return;
          }
          const updatedVideos = [...(member.videoMemories || []), newVideo];
          const updatedMember: FamilyMember = {
            ...member,
            videoMemories: updatedVideos,
          };
          if (onEdit) {
            onEdit(updatedMember);
          }
        }}
        memberName={getLocalizedMemberFullName(member, language)}
      />

      {/* Full-Size Clarity-Enhanced Portrait Lightbox */}
      {!isProtectedFemale && member.avatar && (
        <PortraitLightboxModal
          isOpen={isPortraitLightboxOpen}
          onClose={() => setIsPortraitLightboxOpen(false)}
          src={member.avatar}
          memberName={getLocalizedMemberFullName(member, language)}
          subtitle={
            father && father.firstName
              ? `${t('canvas.sonOf')} ${getLocalizedText(father.firstName, language)}`
              : t('detail.lineageRoot')
          }
          isDeceased={member.isDeceased}
          onOpenPhotoRestoration={
            featuresVisibility.showPhotoRestoration !== false &&
            mergedConfig.showPhotoRestoration !== false &&
            onOpenPhotoRestoration
              ? () => onOpenPhotoRestoration(member.id)
              : undefined
          }
        />
      )}
    </>
  );
}
