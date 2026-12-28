/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import QRCode from 'qrcode';
import {
  X,
  Printer,
  QrCode,
  Sparkles,
  Shield,
  MapPin,
  Calendar,
  User,
  Check,
  Award,
  Copy,
  ZoomIn
} from 'lucide-react';
import { FamilyMember } from '../types';
import PortraitLightboxModal from './PortraitLightboxModal';
import { useLanguage } from '../utils/i18n';
import {
  formatLocalizedDigits,
  getLocalizedMemberFirstLast,
  getLocalizedMemberFullName,
  getLocalizedText,
} from '../utils/nameTransliteration';
import { useGenderPrivacyUnlocked, isFemaleMemberLocked, getDisplayMemberName, getMaskedRelativeLabel, isMotherWithOutsideSpouse } from '../utils/genderPrivacy';
import { triggerScopedPrint } from '../utils/printManager';
import { buildMemberShareUrl } from '../utils/urlRouting';

interface DigitalHeritageCardModalProps {
  isOpen: boolean;
  onClose: () => void;
  members: Record<string, FamilyMember>;
  initialMemberId?: string | null;
  onSelectMember?: (id: string) => void;
}

export default function DigitalHeritageCardModal({
  isOpen,
  onClose,
  members,
  initialMemberId,
  onSelectMember,
}: DigitalHeritageCardModalProps) {
  const { language, dir, isRtl, tr } = useLanguage();
  const fmt = (val: string | number) => formatLocalizedDigits(val, language);
  const privacyUnlocked = useGenderPrivacyUnlocked();

  const isProtectedFemale = (m?: FamilyMember | null): boolean =>
    Boolean(m && isFemaleMemberLocked(m, members, privacyUnlocked));

  const getMemberName = (m: FamilyMember): string =>
    getDisplayMemberName(m, members, privacyUnlocked, language);

  const getMemberFirst = (m: FamilyMember): string => {
    if (isProtectedFemale(m)) {
      return getMaskedRelativeLabel(isMotherWithOutsideSpouse(m, members) ? 'mother' : 'lady', language, false);
    }
    return getLocalizedMemberFirstLast(m, language).firstName;
  };

  const getMemberLast = (m: FamilyMember): string => {
    if (isProtectedFemale(m)) return '';
    return getLocalizedMemberFirstLast(m, language).lastName;
  };

  const [selectedId, setSelectedId] = useState<string>(() => {
    if (initialMemberId && members[initialMemberId]) return initialMemberId;
    const firstUnlocked = Object.values(members).find((m) => !isFemaleMemberLocked(m, members, privacyUnlocked));
    return firstUnlocked?.id || Object.keys(members)[0] || '';
  });

  const [cardStyle, setCardStyle] = useState<'gold_parchment' | 'royal_emerald'>('gold_parchment');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [isCopied, setIsCopied] = useState(false);
  const [isPortraitOpen, setIsPortraitOpen] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (initialMemberId && members[initialMemberId]) {
      setSelectedId(initialMemberId);
    }
  }, [initialMemberId, members]);

  const member = members[selectedId] || Object.values(members)[0];

  // Construct patronymic chain (سلسله نسب پدری)
  const getLineageChain = (m: FamilyMember): string => {
    const names: string[] = [getMemberFirst(m)];
    let curr = m;
    let depth = 0;
    while (curr.fatherId && members[curr.fatherId] && depth < 6) {
      curr = members[curr.fatherId];
      names.push(getMemberFirst(curr));
      depth++;
    }
    const connector = language === 'en' ? ' ibn ' : ' بن ';
    const last = isProtectedFemale(m) ? '' : getMemberLast(m);
    return names.join(connector) + (last ? ` ${last}` : '');
  };

  const lineageString = member ? getLineageChain(member) : '';
  const memberProtected = isProtectedFemale(member);

  // Generate QR Code URL pointing to member in tree
  useEffect(() => {
    if (!member) return;
    const currentUrl = typeof window !== 'undefined' ? window.location.origin : '';
    const targetUrl = buildMemberShareUrl(member, members, {
      origin: currentUrl || undefined,
      extraParams: { view: 'profile' },
      isLocked: (m) => isProtectedFemale(m),
    });
    QRCode.toDataURL(targetUrl, {
      width: 256,
      margin: 1,
      color: {
        dark: cardStyle === 'royal_emerald' ? '#0F3E30' : '#8A5D22',
        light: '#FFFFFF',
      },
    })
      .then((url) => setQrDataUrl(url))
      .catch((err) => console.error('Error generating QR:', err));
  }, [member, cardStyle]);

  if (!isOpen || !member) return null;

  const handlePrint = () => {
    triggerScopedPrint('heritage-card', { size: 'A5 portrait', margin: '8mm' }, 180);
  };

  const handleCopyLink = () => {
    const currentUrl = typeof window !== 'undefined' ? window.location.origin : '';
    const link = buildMemberShareUrl(member, members, {
      origin: currentUrl || undefined,
      isLocked: (m) => isProtectedFemale(m),
    });
    navigator.clipboard.writeText(link).then(() => {
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    });
  };

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/75 backdrop-blur-xs animate-in fade-in duration-200 ${isRtl ? 'text-right' : 'text-left'}`}
      dir={dir}
      id="modal-digital-heritage-card"
      onClick={onClose}
    >
      <div
        id="digital-heritage-card-dialog"
        className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl max-w-2xl w-full border border-natural-border dark:border-slate-800 flex flex-col overflow-hidden max-h-[94vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="print-hide p-4 sm:p-5 border-b border-natural-border/70 dark:border-slate-800 flex items-center justify-between shrink-0 bg-natural-footer/40 dark:bg-slate-800/40">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/15 text-amber-700 dark:text-amber-300 flex items-center justify-center font-black">
              <QrCode className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-black text-natural-dark dark:text-white flex items-center gap-2 flex-wrap">
                <span>{tr('شناسنامه دیجیتال، نشان تبار و کد QR', 'بطاقة النسب الرقمية ورمز الاستجابة السريعة', 'Digital Heritage ID & QR Card')}</span>
                <span className="text-[10px] bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold px-2 py-0.5 rounded-full border border-emerald-300/60 dark:border-emerald-700">
                  {tr('خاندان صدیقی کاریان', 'عائلة الصديقي كاريان', 'Seddiqi Family of Karian')}
                </span>
              </h3>
              <p className="text-[11px] text-natural-sub dark:text-slate-400 mt-0.5">
                {tr(
                  'کارت رسمی شناسنامه تبارشناسی و پیوند هوشمند با شجره‌نامه جهت اسکن تلفن همراه',
                  'بطاقة رسمية للتعريف بالنسب والربط الذكي بشجرة العائلة عبر الهاتف',
                  'Official genealogical identity card with smart QR link to the family tree'
                )}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 text-natural-sub hover:text-natural-dark dark:hover:text-white hover:bg-natural-footer/80 dark:hover:bg-slate-800 rounded-xl transition-all cursor-pointer"
            id="btn-close-heritage-modal"
            aria-label={tr('بستن', 'إغلاق', 'Close')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Member Selector & Style Toggle */}
        <div className="print-hide p-4 border-b border-natural-border/60 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 shrink-0">
          {/* Member Selector */}
          <div className="flex items-center gap-2 flex-1 min-w-[240px]">
            <label className="text-xs font-bold text-natural-sub dark:text-slate-400 whitespace-nowrap">
              {tr('انتخاب شخص:', 'اختر الفرد:', 'Select Member:')}
            </label>
            <select
              value={selectedId}
              onChange={(e) => {
                setSelectedId(e.target.value);
                if (onSelectMember) onSelectMember(e.target.value);
              }}
              className="w-full text-xs font-black bg-natural-footer/50 dark:bg-slate-800 border border-natural-border/80 dark:border-slate-700 rounded-xl p-2 text-natural-dark dark:text-slate-100 cursor-pointer focus:ring-2 focus:ring-primary/20 outline-none"
              id="select-heritage-member"
            >
              {Object.values(members)
                .filter((m) => !isProtectedFemale(m) || m.id === selectedId)
                .map((m) => {
                const father = m.fatherId && members ? members[m.fatherId] : null;
                const fatherName = father ? getMemberFirst(father) : '';
                const clanText = m.clan && !isProtectedFemale(m) ? getLocalizedText(m.clan, language) : tr('تبارنامه صدیقی کاریان', 'نسب الصديقي كاريان', 'Seddiqi Karian Lineage');
                return (
                  <option key={m.id} value={m.id}>
                    {getMemberName(m)} {fatherName ? `(${tr('فرزند:', 'ابن/بنت:', 'Child of:')} ${fatherName})` : `(${tr('ریشه تبار', 'أصل النسب', 'Root Ancestor')})`} — {clanText}
                  </option>
                );
              })}
            </select>
          </div>

          {/* Style Toggle */}
          <div className="flex items-center p-1 bg-natural-footer/70 dark:bg-slate-800 rounded-xl border border-natural-border/60 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setCardStyle('gold_parchment')}
              className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 ${
                cardStyle === 'gold_parchment'
                  ? 'bg-white dark:bg-slate-700 text-amber-800 dark:text-amber-300 shadow-xs'
                  : 'text-natural-sub dark:text-slate-400 hover:text-natural-dark'
              }`}
              id="btn-tab-gold-style"
            >
              <Shield className="w-3.5 h-3.5 text-amber-600" />
              <span>{tr('طرح کهن و زرین', 'طراز ذهبي تراثي', 'Golden Parchment')}</span>
            </button>
            <button
              type="button"
              onClick={() => setCardStyle('royal_emerald')}
              className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 ${
                cardStyle === 'royal_emerald'
                  ? 'bg-white dark:bg-slate-700 text-emerald-800 dark:text-emerald-300 shadow-xs'
                  : 'text-natural-sub dark:text-slate-400 hover:text-natural-dark'
              }`}
              id="btn-tab-emerald-style"
            >
              <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
              <span>{tr('طرح لاجوردی و زمرد', 'طراز زمردي ملكي', 'Royal Emerald')}</span>
            </button>
          </div>
        </div>

        {/* Card Body Display */}
        <div id="digital-heritage-card-body" className="p-4 sm:p-6 overflow-y-auto flex-1 flex flex-col items-center justify-center bg-natural-footer/25 dark:bg-slate-950/40">
          <div ref={cardRef} id="digital-heritage-card-printable" className="w-full max-w-md">
            {/* Classical Family Heritage Card */}
            <div
              className={`relative rounded-3xl p-5 sm:p-6 overflow-hidden border-2 shadow-xl transition-all ${isRtl ? 'text-right' : 'text-left'} ${
                cardStyle === 'gold_parchment'
                  ? 'bg-gradient-to-br from-[#FAF6EE] via-[#FDFBF7] to-[#F3ECE0] text-[#342416] border-[#C8B28B]'
                  : 'bg-gradient-to-br from-[#F2F8F5] via-[#FCFDFD] to-[#E5F2EC] text-[#13382D] border-[#81B29A]'
              }`}
              id="digital-heritage-id-card"
              style={{
                boxShadow:
                  cardStyle === 'gold_parchment'
                    ? '0 12px 36px -8px rgba(125, 132, 97, 0.25), 0 0 0 1px #C8B28B inset'
                    : '0 12px 36px -8px rgba(27, 77, 62, 0.22), 0 0 0 1px #81B29A inset',
              }}
            >
              {/* Ornamental Top Header */}
              <div
                className={`flex items-center justify-between border-b pb-3 mb-3.5 gap-2 ${
                  cardStyle === 'gold_parchment' ? 'border-[#D8C7A8]' : 'border-[#A3C8B7]'
                }`}
              >
                <div className="flex items-center gap-2">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center font-black shadow-xs shrink-0 ${
                      cardStyle === 'gold_parchment'
                        ? 'bg-[#8A5D22] text-amber-200'
                        : 'bg-[#1B4D3E] text-emerald-200'
                    }`}
                  >
                    <Shield className="w-5 h-5" />
                  </div>
                  <div>
                    <span
                      className={`text-[12px] font-black block leading-tight ${
                        cardStyle === 'gold_parchment' ? 'text-[#8A5D22]' : 'text-[#1B4D3E]'
                      }`}
                    >
                      {tr('شجره‌نامه مبارک خاندان صدیقی', 'شجرة عائلة الصديقي المباركة', 'Seddiqi Family Genealogy')}
                    </span>
                    <span
                      className={`text-[9px] font-bold ${
                        cardStyle === 'gold_parchment' ? 'text-[#866D4B]' : 'text-[#2D6A53]'
                      }`}
                    >
                      {tr('شناسنامه رسمی اصالت و تبارنامه کاریان کهن', 'البطاقة الرسمية للأصالة والنسب - كاريان العريقة', 'Official Karian Heritage & Lineage Card')}
                    </span>
                  </div>
                </div>

                <div className={isRtl ? 'text-left' : 'text-right'}>
                  <span
                    className={`text-[9px] px-2 py-0.5 rounded-full font-black border whitespace-nowrap ${
                      cardStyle === 'gold_parchment'
                        ? 'bg-[#8A5D22]/10 text-[#8A5D22] border-[#8A5D22]/20'
                        : 'bg-[#1B4D3E]/10 text-[#1B4D3E] border-[#1B4D3E]/20'
                    }`}
                  >
                    {tr('کد تبار:', 'رمز النسب:', 'ID:')} SID-{member.id.slice(0, 8).toUpperCase()}
                  </span>
                </div>
              </div>

              {/* Card Main Info */}
              <div className="flex items-start gap-3.5 sm:gap-4 mb-4">
                {/* Avatar or Traditional Frame */}
                <div className="relative shrink-0">
                  {member.avatar && !memberProtected ? (
                    <button
                      type="button"
                      onClick={() => setIsPortraitOpen(true)}
                      className={`group relative w-18 h-22 sm:w-20 sm:h-24 rounded-2xl overflow-hidden border-2 shadow-sm bg-white flex items-center justify-center cursor-pointer transition-transform hover:scale-[1.03] ${
                        cardStyle === 'gold_parchment' ? 'border-[#8A5D22]' : 'border-[#1B4D3E]'
                      }`}
                      title={tr('کلیک برای بزرگ‌نمایی و شفاف‌سازی تصویر', 'انقر لتكبير وتحسين الصورة', 'Click to enlarge & enhance portrait')}
                      id="btn-heritage-card-zoom-portrait"
                    >
                      <img
                        src={member.avatar}
                        alt={getMemberName(member)}
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                      <span className="print-hide absolute top-1 left-1 w-5 h-5 rounded-md bg-black/55 group-hover:bg-amber-500 text-white group-hover:text-stone-950 flex items-center justify-center transition-colors">
                        <ZoomIn className="w-3 h-3" />
                      </span>
                    </button>
                  ) : (
                    <div
                      className={`w-18 h-22 sm:w-20 sm:h-24 rounded-2xl overflow-hidden border-2 shadow-sm bg-white flex items-center justify-center ${
                        cardStyle === 'gold_parchment' ? 'border-[#8A5D22]' : 'border-[#1B4D3E]'
                      }`}
                    >
                      <div
                        className={`w-full h-full flex flex-col items-center justify-center ${
                          cardStyle === 'gold_parchment'
                            ? 'bg-[#8A5D22]/10 text-[#8A5D22]'
                            : 'bg-[#1B4D3E]/10 text-[#1B4D3E]'
                        }`}
                      >
                        <User className="w-8 h-8 stroke-[1.5]" />
                        <span className="text-[9px] font-black mt-1">
                          {member.gender === 'female' ? tr('بانو', 'السيدة', 'Lady') : tr('صدیقی', 'الصديقي', 'Seddiqi')}
                        </span>
                      </div>
                    </div>
                  )}
                  <span
                    className={`absolute -bottom-1.5 ${isRtl ? '-right-1.5' : '-left-1.5'} text-[8px] px-1.5 py-0.5 rounded-md font-bold shadow-2xs ${
                      cardStyle === 'gold_parchment'
                        ? 'bg-[#8A5D22] text-amber-200'
                        : 'bg-[#1B4D3E] text-emerald-200'
                    }`}
                  >
                    {tr('نشان اصالت', 'وسام الأصالة', 'Heritage Seal')}
                  </span>
                </div>

                {/* Name & Lineage */}
                <div className="flex-1 min-w-0 space-y-1.5">
                  <div>
                    <h4
                      className={`text-base sm:text-lg font-black leading-tight font-display ${
                        cardStyle === 'gold_parchment' ? 'text-[#8A5D22]' : 'text-[#1B4D3E]'
                      }`}
                    >
                      {getMemberName(member)}
                    </h4>
                    <p
                      className={`text-[10.5px] font-bold leading-relaxed mt-0.5 ${
                        cardStyle === 'gold_parchment' ? 'text-[#7D5A2E]' : 'text-[#2D6A53]'
                      }`}
                    >
                      <span className="text-[9px] opacity-80">{tr('سلسله نسب:', 'سلسلة النسب:', 'Lineage:')} </span>
                      {lineageString}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 pt-1 text-[9.5px]">
                    <div
                      className={`flex items-center gap-1 ${
                        cardStyle === 'gold_parchment' ? 'text-[#5E4C38]' : 'text-[#244F3F]'
                      }`}
                    >
                      <Calendar className="w-3 h-3 shrink-0 opacity-80" />
                      <span>
                        {tr('ولادت:', 'الميلاد:', 'Birth:')}{' '}
                        {!memberProtected && member.birthDate ? fmt(member.birthDate) : tr('کاریان', 'كاريان', 'Karian')}
                      </span>
                    </div>
                    <div
                      className={`flex items-center gap-1 ${
                        cardStyle === 'gold_parchment' ? 'text-[#5E4C38]' : 'text-[#244F3F]'
                      }`}
                    >
                      <MapPin className="w-3 h-3 shrink-0 opacity-80" />
                      <span className="truncate">
                        {tr('زادگاه:', 'مسقط الرأس:', 'Birthplace:')}{' '}
                        {!memberProtected && member.birthPlace ? getLocalizedText(member.birthPlace, language) : tr('کاریان کهن', 'كاريان العريقة', 'Old Karian')}
                      </span>
                    </div>
                    {!memberProtected && member.clan && (
                      <div
                        className={`col-span-2 flex items-center gap-1 ${
                          cardStyle === 'gold_parchment' ? 'text-[#5E4C38]' : 'text-[#244F3F]'
                        }`}
                      >
                        <Shield className="w-3 h-3 shrink-0 opacity-80" />
                        <span className="truncate">
                          {tr('طایفه و شاخه:', 'الفرع والقبيلة:', 'Clan / Branch:')} {getLocalizedText(member.clan, language)}
                        </span>
                      </div>
                    )}
                    {member.occupation && !memberProtected && (
                      <div
                        className={`col-span-2 flex items-center gap-1 ${
                          cardStyle === 'gold_parchment' ? 'text-[#5E4C38]' : 'text-[#244F3F]'
                        }`}
                      >
                        <Award className="w-3 h-3 shrink-0 opacity-80" />
                        <span className="truncate">
                          {tr('پیشه / خدمت:', 'المهنة / الدور:', 'Occupation:')} {getLocalizedText(member.occupation, language)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* QR Code & Heritage Seal Footer */}
              <div
                className={`rounded-2xl p-3 border flex items-center justify-between gap-3 ${
                  cardStyle === 'gold_parchment'
                    ? 'bg-white/85 border-[#E2D4BF]'
                    : 'bg-white/90 border-[#B7D8C9]'
                }`}
              >
                <div className="space-y-1">
                  <span
                    className={`text-[10px] font-black block ${
                      cardStyle === 'gold_parchment' ? 'text-[#8A5D22]' : 'text-[#1B4D3E]'
                    }`}
                  >
                    {tr('اسکن بارکد هوشمند تبار:', 'امسح رمز الاستجابة الذكي:', 'Scan Smart Lineage QR:')}
                  </span>
                  <p
                    className={`text-[8.5px] leading-relaxed max-w-[210px] ${
                      cardStyle === 'gold_parchment' ? 'text-[#7A644D]' : 'text-[#2D6A53]'
                    }`}
                  >
                    {tr(
                      'جهت مشاهده جایگاه فرد در شجره‌نامه، نیاکان کهن، نوادگان و مدارک تبارشناسی با موبایل اسکن کنید.',
                      'امسح الرمز بهاتفك لعرض موضع الفرد في الشجرة والأجداد والأحفاد والوثائق التاريخية.',
                      'Scan on mobile to inspect ancestors, descendants, and verified archival records.'
                    )}
                  </p>
                </div>

                {qrDataUrl && (
                  <div
                    className={`p-1.5 bg-white rounded-xl border shadow-xs shrink-0 ${
                      cardStyle === 'gold_parchment' ? 'border-[#D5C2A4]' : 'border-[#9EC6B2]'
                    }`}
                  >
                    <img src={qrDataUrl} alt="QR Code" className="w-16 h-16 sm:w-18 sm:h-18" />
                  </div>
                )}
              </div>

              {/* Watermark Seal */}
              <div
                className={`mt-2.5 pt-2 border-t flex items-center justify-between text-[8px] font-bold ${
                  cardStyle === 'gold_parchment'
                    ? 'border-[#E8DEC9] text-[#9E876A]'
                    : 'border-[#C8E2D5] text-[#3E7D63]'
                }`}
              >
                <span>{tr('خاندان صدیقی کاریان و مشایخ', 'عائلة الصديقي كاريان والمشايخ', 'Seddiqi Family of Karian & Mashayekh')}</span>
                <span>{tr('سند رسمی شناسنامه هویت دیجیتال', 'وثيقة الهوية النسبية الرقمية الرسمية', 'Official Digital Lineage Certificate')}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="print-hide p-4 border-t border-natural-border/70 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0 flex flex-wrap items-center justify-between gap-2.5">
          <button
            onClick={handleCopyLink}
            className="px-3.5 py-2 rounded-xl text-xs font-bold border border-natural-border dark:border-slate-700 hover:bg-natural-footer dark:hover:bg-slate-800 text-natural-dark dark:text-slate-200 transition-all cursor-pointer flex items-center gap-1.5"
            id="btn-copy-card-link"
          >
            {isCopied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
            <span>
              {isCopied
                ? tr('لینک مستقیم پروفایل کپی شد', 'تم نسخ الرابط المباشر للملف', 'Direct Profile Link Copied')
                : tr('کپی لینک مستقیم پروفایل', 'نسخ الرابط المباشر للملف', 'Copy Direct Profile Link')}
            </span>
          </button>

          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="px-4 py-2 bg-primary hover:bg-primary-hover text-white rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 shadow-xs"
              id="btn-print-heritage-card"
            >
              <Printer className="w-4 h-4" />
              <span>{tr('چاپ شناسنامه دیجیتال تبار', 'طباعة بطاقة النسب الرقمية', 'Print Digital Heritage Card')}</span>
            </button>
          </div>
        </div>
      </div>

      {member.avatar && !memberProtected && (
        <PortraitLightboxModal
          isOpen={isPortraitOpen}
          onClose={() => setIsPortraitOpen(false)}
          src={member.avatar}
          memberName={getMemberName(member)}
          subtitle={lineageString}
          isDeceased={member.isDeceased}
        />
      )}
    </div>
  );
}
