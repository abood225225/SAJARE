/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useRef } from 'react';
import {
  X,
  Send,
  Upload,
  User,
  Users,
  Image as ImageIcon,
  CheckCircle2,
  Copy,
  Check,
  MessageCircle,
  AlertCircle,
  FileText,
  Sparkles,
  Link,
} from 'lucide-react';
import { FamilyMember } from '../types';
import { ChangeProposal, submitProposal, isProposalQueuedOffline } from '../firebase';
import { resolveBackendApiUrl } from '../utils/platformApi';
import { formatWhatsAppNumber, DEFAULT_ADMIN_WHATSAPP } from '../utils/whatsappHelper';
import { useLanguage } from '../utils/i18n';
import {
  formatLocalizedDigits,
  getLocalizedMemberFirstLast,
  getLocalizedMemberFullName,
  matchesMemberLocalizedQuery,
} from '../utils/nameTransliteration';
import { useGenderPrivacyUnlocked, isFemaleMemberLocked, getDisplayMemberName as getGenderSafeMemberName } from '../utils/genderPrivacy';
import { optimizeUploadedImageFile } from '../utils/imageOptimizer';

interface GuestContributionModalProps {
  isOpen: boolean;
  onClose: () => void;
  allMembers?: Record<string, FamilyMember>;
  members?: Record<string, FamilyMember>;
  initialMemberId?: string | null;
  adminWhatsApp?: string;
  onProposalSubmitted?: (proposalNoticeOrId?: any) => void;
}

type ContributionType = 'edit_info' | 'add_photo' | 'propose_new_member' | 'report_correction';

export default function GuestContributionModal({
  isOpen,
  onClose,
  allMembers: propAllMembers,
  members: propMembers,
  initialMemberId,
  adminWhatsApp,
  onProposalSubmitted,
}: GuestContributionModalProps) {
  const { language, dir, isRtl, tr } = useLanguage();
  const fmtDigits = (val: string | number) => formatLocalizedDigits(val, language);
  const textAlign = isRtl ? 'text-right' : 'text-left';
  const privacyUnlocked = useGenderPrivacyUnlocked();

  const allMembers = propAllMembers || propMembers || {};
  const [contributionType, setContributionType] = useState<ContributionType>('edit_info');

  const getMemberDisplayName = (m: FamilyMember) =>
    getGenderSafeMemberName(m, allMembers, privacyUnlocked, language);

  const getFatherFirstName = (m: FamilyMember) => {
    const father = m.fatherId && allMembers[m.fatherId] ? allMembers[m.fatherId] : null;
    if (!father || isFemaleMemberLocked(father, allMembers, privacyUnlocked)) return '';
    return getLocalizedMemberFirstLast(father, language).firstName;
  };

  // Contributor info (must be selected from existing family tree members)
  const [authorMemberId, setAuthorMemberId] = useState('');
  const [authorSearchQuery, setAuthorSearchQuery] = useState('');
  const [isAuthorDropdownOpen, setIsAuthorDropdownOpen] = useState(false);
  const [authorPhone, setAuthorPhone] = useState('');
  const [authorRelation, setAuthorRelation] = useState('');
  const authorPickerRef = useRef<HTMLDivElement>(null);

  const selectedAuthorMember = authorMemberId && allMembers[authorMemberId] ? allMembers[authorMemberId] : null;
  const authorDisplayLabel = useMemo(() => {
    if (!selectedAuthorMember) return '';
    const full = getMemberDisplayName(selectedAuthorMember);
    const fName = getFatherFirstName(selectedAuthorMember);
    return fName
      ? `${full} (${tr('فرزند:', 'ابن/ابنة:', 'Child of')} ${fName})`
      : full;
  }, [selectedAuthorMember, allMembers, privacyUnlocked, language]);

  // Target member selection
  const [selectedMemberId, setSelectedMemberId] = useState<string>(initialMemberId || '');
  const [memberSearchQuery, setMemberSearchQuery] = useState('');
  const [isMemberDropdownOpen, setIsMemberDropdownOpen] = useState(false);

  // New member or edit fields
  const [firstName, setFirstName] = useState('');
  const [officialName, setOfficialName] = useState('');
  const [lastName, setLastName] = useState('صدیقی');
  const [fatherId, setFatherId] = useState('');
  const [motherId, setMotherId] = useState('');
  const [gender, setGender] = useState<'male' | 'female'>('male');
  const [birthDate, setBirthDate] = useState('');
  const [deathDate, setDeathDate] = useState('');
  const [isDeceased, setIsDeceased] = useState(false);
  const [birthPlace, setBirthPlace] = useState('کاریان');
  const [deathPlace, setDeathPlace] = useState('');
  const [currentResidence, setCurrentResidence] = useState('');
  const [occupation, setOccupation] = useState('');
  const [notes, setNotes] = useState('');

  // Photo / Document upload
  const [uploadedPhotoUrl, setUploadedPhotoUrl] = useState<string | null>(null);
  const [photoCaption, setPhotoCaption] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Submission & validation state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submissionSuccess, setSubmissionSuccess] = useState(false);
  const [, setSubmittedProposalId] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Track modal open / initialMemberId transitions without wiping in-progress user typing when background sync updates allMembers
  const allMembersRef = useRef(allMembers);
  allMembersRef.current = allMembers;
  const lastInitializedKeyRef = useRef<string | null>(null);

  React.useEffect(() => {
    if (!isOpen) {
      lastInitializedKeyRef.current = null;
      return;
    }
    const initKey = `${initialMemberId || ''}::${privacyUnlocked ? 'u' : 'l'}`;
    if (lastInitializedKeyRef.current === initKey) return;
    lastInitializedKeyRef.current = initKey;

    setFormError(null);
    setSubmissionSuccess(false);
    setSubmittedProposalId(null);
    const currentMembers = allMembersRef.current;
    if (initialMemberId && currentMembers[initialMemberId]) {
      setSelectedMemberId(initialMemberId);
      const m = currentMembers[initialMemberId];
      const isMasked = isFemaleMemberLocked(m, currentMembers, privacyUnlocked);
      setFirstName(isMasked ? '' : m.firstName || '');
      setOfficialName(isMasked ? '' : m.officialName || '');
      setLastName(m.lastName || 'صدیقی');
      setFatherId(m.fatherId || '');
      setMotherId(m.motherId || '');
      setGender(m.gender === 'female' ? 'female' : 'male');
      setBirthDate(isMasked ? '' : m.birthDate || '');
      setDeathDate(isMasked ? '' : m.deathDate || '');
      setIsDeceased(!!m.isDeceased);
      setBirthPlace(isMasked ? '' : m.birthPlace || 'کاریان');
      setDeathPlace(isMasked ? '' : m.deathPlace || '');
      setCurrentResidence(isMasked ? '' : m.currentResidence || '');
      setOccupation(isMasked ? '' : m.occupation || '');
    } else if (!initialMemberId) {
      setSelectedMemberId('');
    }
  }, [initialMemberId, isOpen, privacyUnlocked]);

  // When user selects a different existing member
  const handleSelectExistingMember = (mId: string) => {
    setSelectedMemberId(mId);
    setIsMemberDropdownOpen(false);
    setFormError(null);
    const m = allMembers[mId];
    if (m) {
      const isMasked = isFemaleMemberLocked(m, allMembers, privacyUnlocked);
      setFirstName(isMasked ? '' : m.firstName || '');
      setOfficialName(isMasked ? '' : m.officialName || '');
      setLastName(m.lastName || 'صدیقی');
      setFatherId(m.fatherId || '');
      setMotherId(m.motherId || '');
      setGender(m.gender === 'female' ? 'female' : 'male');
      setBirthDate(isMasked ? '' : m.birthDate || '');
      setDeathDate(isMasked ? '' : m.deathDate || '');
      setIsDeceased(!!m.isDeceased);
      setBirthPlace(isMasked ? '' : m.birthPlace || 'کاریان');
      setDeathPlace(isMasked ? '' : m.deathPlace || '');
      setCurrentResidence(isMasked ? '' : m.currentResidence || '');
      setOccupation(isMasked ? '' : m.occupation || '');
    }
  };

  // Filtered members for target selection
  const filteredMembers = useMemo(() => {
    try {
      const list = Object.values(allMembers).filter(
        (m) => m && !isFemaleMemberLocked(m, allMembers, privacyUnlocked)
      );
      if (!memberSearchQuery.trim()) return list.slice(0, 25);
      return list
        .filter((m) => matchesMemberLocalizedQuery(m, memberSearchQuery, allMembers))
        .slice(0, 30);
    } catch {
      return [];
    }
  }, [allMembers, memberSearchQuery, privacyUnlocked]);

  // Filtered members for contributor (sender) selection — must be from the family tree
  const filteredAuthorMembers = useMemo(() => {
    try {
      const list = Object.values(allMembers).filter(
        (m) => m && !isFemaleMemberLocked(m, allMembers, privacyUnlocked)
      );
      if (!authorSearchQuery.trim()) return list.slice(0, 25);
      return list
        .filter((m) => matchesMemberLocalizedQuery(m, authorSearchQuery, allMembers))
        .slice(0, 30);
    } catch {
      return [];
    }
  }, [allMembers, authorSearchQuery, privacyUnlocked]);

  React.useEffect(() => {
    if (!isAuthorDropdownOpen) return;
    const handleOutside = (ev: MouseEvent) => {
      if (authorPickerRef.current && !authorPickerRef.current.contains(ev.target as Node)) {
        setIsAuthorDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isAuthorDropdownOpen]);

  // Handle Photo upload
  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError(null);

    if (file.size > 10 * 1024 * 1024) {
      setFormError(
        tr(
          'حجم تصویر بیش از ۱۰ مگابایت است. لطفاً تصویری با حجم کمتر انتخاب فرمایید.',
          'حجم الصورة يتجاوز ١٠ ميجابايت. يرجى اختيار صورة أصغر حجماً.',
          'Image exceeds 10 MB. Please choose a smaller photo.'
        )
      );
      return;
    }

    optimizeUploadedImageFile(file, { maxDimension: 640, maxSizeKB: 55 })
      .then((res) => {
        if (res?.dataUrl) {
          setUploadedPhotoUrl(res.dataUrl);
        }
      })
      .catch(() => {
        setFormError(
          tr(
            'خطا در پردازش تصویر انتخابی. لطفاً تصویر دیگری انتخاب کنید.',
            'حدث خطأ أثناء معالجة الصورة المختارة.',
            'Failed to process selected image.'
          )
        );
      });
  };

  // Submit contribution proposal
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!authorMemberId || !allMembers[authorMemberId]) {
      setFormError(
        tr(
          'لطفاً نام خود را حتماً از لیست اعضای شجره‌نامه جستجو و انتخاب فرمایید (امکان ثبت نام دلخواه خارج از شجره وجود ندارد).',
          'يرجى اختيار اسمك من قائمة أفراد الشجرة حصراً للتوثيق والمراجعة.',
          'Please select yourself from the existing family tree members list for verification.'
        )
      );
      return;
    }

    if (!authorRelation.trim()) {
      setFormError(
        tr(
          'لطفاً نسبت خود با این شخص یا شاخه را وارد فرمایید.',
          'يرجى إدخال صلة قرابتك بهذا الشخص أو الفرع.',
          'Please enter your relation to this member or branch.'
        )
      );
      return;
    }

    if (contributionType !== 'propose_new_member' && !selectedMemberId) {
      setFormError(
        tr(
          'لطفاً عضوی از شجره‌نامه که قصد تکمیل یا ارسال عکس برای او را دارید، انتخاب فرمایید.',
          'يرجى اختيار أحد أفراد العائلة من القائمة لإكمال بياناته أو إرسال صورته.',
          'Please select the family member whose details or photo you want to submit.'
        )
      );
      return;
    }

    if (contributionType === 'propose_new_member' && !firstName.trim()) {
      setFormError(
        tr(
          'لطفاً نام فرد جدید را وارد فرمایید.',
          'يرجى إدخال الاسم الأول للعضو الجديد.',
          'Please enter the first name of the new member.'
        )
      );
      return;
    }

    setIsSubmitting(true);

    try {
      const isNewMember = contributionType === 'propose_new_member';
      const targetMember = selectedMemberId ? allMembers[selectedMemberId] : null;
      const targetMemberName = targetMember
        ? getMemberDisplayName(targetMember)
        : `${firstName} ${lastName}`;

      let proposedData: any = {};

      if (isNewMember) {
        const tempId = `m_prop_${Date.now()}`;
        proposedData = {
          id: tempId,
          firstName: firstName.trim(),
          officialName: officialName.trim() || undefined,
          lastName: lastName.trim() || 'صدیقی',
          gender,
          fatherId: fatherId || undefined,
          motherId: motherId || undefined,
          birthDate: birthDate.trim() || undefined,
          deathDate: isDeceased ? deathDate.trim() || undefined : undefined,
          isDeceased,
          birthPlace: birthPlace.trim() || 'کاریان',
          deathPlace: isDeceased ? deathPlace.trim() || undefined : undefined,
          currentResidence: currentResidence.trim() || undefined,
          occupation: occupation.trim() || undefined,
          notes: notes.trim() || undefined,
          avatar: uploadedPhotoUrl || undefined,
        };
      } else if (targetMember) {
        proposedData = {
          ...targetMember,
          firstName: firstName.trim() || targetMember.firstName,
          officialName: officialName.trim() || targetMember.officialName || undefined,
          lastName: lastName.trim() || targetMember.lastName,
          gender: gender || targetMember.gender,
          fatherId: fatherId || targetMember.fatherId,
          motherId: motherId || targetMember.motherId,
          birthDate: birthDate.trim() || targetMember.birthDate,
          deathDate: isDeceased ? deathDate.trim() || targetMember.deathDate : undefined,
          isDeceased,
          birthPlace: birthPlace.trim() || targetMember.birthPlace,
          deathPlace: isDeceased ? (deathPlace.trim() || targetMember.deathPlace) : undefined,
          currentResidence: currentResidence.trim() || targetMember.currentResidence,
          occupation: occupation.trim() || targetMember.occupation,
          notes: notes.trim()
            ? `${targetMember.notes ? targetMember.notes + '\n\n' : ''}[یادداشت ارسالی]: ${notes.trim()}`
            : targetMember.notes,
        };

        const contributorMember = allMembers[authorMemberId];
        const resolvedAuthorName = contributorMember
          ? (() => {
              const full = getMemberDisplayName(contributorMember);
              const fName = getFatherFirstName(contributorMember);
              return fName ? `${full} (فرزند ${fName})` : full;
            })()
          : authorDisplayLabel;

        if (uploadedPhotoUrl) {
          if (contributionType === 'add_photo') {
            const newDoc = {
              id: `doc_${Date.now()}`,
              title: photoCaption.trim() || 'تصویر ارسالی توسط بستگان',
              url: uploadedPhotoUrl,
              fileType: 'image',
              uploadDate: new Date().toISOString(),
              notes: `ارسال‌شده توسط: ${resolvedAuthorName} (${authorRelation.trim() || 'از اقوام'})`,
            };
            proposedData.documents = [...(targetMember.documents || []), newDoc];
            if (!targetMember.avatar) {
              proposedData.avatar = uploadedPhotoUrl;
            }
          } else {
            proposedData.avatar = uploadedPhotoUrl;
          }
        }
      }

      const contributorMemberObj = allMembers[authorMemberId];
      const finalAuthorName = contributorMemberObj
        ? (() => {
            const full = getMemberDisplayName(contributorMemberObj);
            const fName = getFatherFirstName(contributorMemberObj);
            return fName ? `${full} (فرزند ${fName})` : full;
          })()
        : authorDisplayLabel;

      const clientNoteText = [
        `[نوع مشارکت]: ${
          contributionType === 'add_photo'
            ? 'ارسال تصویر پرتره / سند تاریخی'
            : contributionType === 'propose_new_member'
            ? 'پیشنهاد افزودن عضو جدید به شاخه'
            : contributionType === 'report_correction'
            ? 'گزارش اصلاحیه اطلاعات'
            : 'تکمیل مشخصات فردی و خانوادگی'
        }`,
        finalAuthorName ? `[نام فرستنده (عضو شجره)]: ${finalAuthorName}` : '',
        authorRelation ? `[نسبت فرستنده]: ${authorRelation}` : '',
        authorPhone ? `[تلفن فرستنده]: ${authorPhone}` : '',
        notes ? `[توضیحات فرستنده]: ${notes}` : '',
        photoCaption ? `[شرح تصویر]: ${photoCaption}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      const proposalToSubmit: Omit<ChangeProposal, 'id'> = {
        type: isNewMember ? 'add' : 'edit',
        memberId: isNewMember ? undefined : selectedMemberId,
        memberName: targetMemberName,
        previousData: targetMember || null,
        proposedData,
        authorName: finalAuthorName,
        authorMemberId,
        authorRelation: authorRelation.trim() || undefined,
        authorPhone: authorPhone.trim() || undefined,
        timestamp: new Date().toISOString(),
        status: 'pending',
        clientNote: clientNoteText,
        priority: 'urgent',
      };

      const propId = await submitProposal(proposalToSubmit);
      const queuedOffline = isProposalQueuedOffline(propId);
      setSubmittedProposalId(propId || `prop_${Date.now()}`);
      setSubmissionSuccess(true);

      if (!queuedOffline) {
        fetch(resolveBackendApiUrl('/api/notify-admin'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            type: isNewMember ? 'add' : 'edit',
            memberName: targetMemberName,
            message: clientNoteText,
            timestamp: new Date().toISOString(),
            authorName: finalAuthorName,
            authorMemberId,
            authorRelation: authorRelation.trim() || undefined,
            authorPhone: authorPhone.trim() || undefined,
          }),
        }).catch(() => {});
      }

      if (propId && onProposalSubmitted) {
        onProposalSubmitted({
          title: queuedOffline
            ? tr('ذخیره موقت در دستگاه شما (در انتظار اتصال)', 'تم الحفظ محلياً مؤقتاً (بانتظار الاتصال)', 'Saved Locally (Pending Connection)')
            : tr('پیشنهاد با موفقیت برای مدیر ارسال شد', 'تم إرسال الاقتراح إلى المدير بنجاح', 'Proposal Sent to Admin Successfully'),
          message: queuedOffline
            ? tr(
                'اتصال به سرور ابری موقتاً برقرار نشد؛ درخواست شما فعلاً در حافظه این مرورگر ذخیره شده و تا زمان برقراری اتصال و همگام‌سازی به پنل مدیر نمی‌رسد.',
                'تعذر الوصول إلى الخادم السحابي مؤقتاً؛ تم حفظ طلبك على هذا الجهاز وسيصل للمدير عند عودة الاتصال.',
                'Cloud server was temporarily unreachable; your proposal is saved locally in this browser until connectivity resumes.'
              )
            : tr(
                `پیشنهاد تغییرات مربوط به «${targetMemberName}» با موفقیت ثبت و جهت بازبینی به پنل مدیریت ارسال گردید.`,
                `تم تسجيل مقترح التعديل الخاص بـ «${targetMemberName}» وإرساله إلى لوحة الإدارة للمراجعة.`,
                `Your proposal for "${targetMemberName}" has been submitted to the admin panel for review.`
              ),
          type: queuedOffline ? 'warning' : 'success',
        });
      }
    } catch (err: any) {
      console.error('Error submitting guest contribution:', err);
      setFormError(
        `${tr('خطا در ارسال اطلاعات:', 'خطأ في إرسال البيانات:', 'Submission error:')} ${
          err?.message || tr('لطفاً دوباره تلاش فرمایید.', 'يرجى المحاولة مرة أخرى.', 'Please try again.')
        }`
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  // Copy shareable link
  const handleCopyShareLink = () => {
    const origin = window.location.origin;
    const pathname = window.location.pathname;
    const url = selectedMemberId
      ? `${origin}${pathname}?contribute=true&memberId=${selectedMemberId}`
      : `${origin}${pathname}?contribute=true`;

    if (navigator.clipboard) {
      navigator.clipboard.writeText(url).then(() => {
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 2500);
      });
    }
  };

  // Generate WhatsApp text for informing admin
  const whatsappAdminMessage = useMemo(() => {
    const targetName =
      selectedMemberId && allMembers[selectedMemberId]
        ? getMemberDisplayName(allMembers[selectedMemberId])
        : `${firstName} ${lastName}`.trim();
    const senderLabel = authorDisplayLabel || tr('عضو شجره‌نامه', 'عضو الشجرة', 'Tree Member');

    if (language === 'ar') {
      return encodeURIComponent(
        `السلام عليكم، أنا (${senderLabel} - ${authorRelation || 'من العائلة'})، قمت بتسجيل بيانات/صورة جديدة لـ «${targetName}» في شجرة العائلة. يرجى المراجعة والاعتماد في لوحة الإدارة.`
      );
    }
    if (language === 'en') {
      return encodeURIComponent(
        `Hello, I (${senderLabel} - ${authorRelation || 'Relative'}) submitted updated details/photo for "${targetName}" on the family tree portal. Please review and approve in the admin dashboard.`
      );
    }
    return encodeURIComponent(
      `سلام و درود، من (${senderLabel} - ${authorRelation || 'از اقوام'})، اطلاعات و عکس جدیدی برای «${targetName}» در سامانه شجره‌نامه ثبت کردم. لطفاً در بخش مدیریت شجره‌نامه بررسی و تأیید فرمایید.`
    );
  }, [authorDisplayLabel, authorRelation, selectedMemberId, allMembers, firstName, lastName, language]);

  if (!isOpen) return null;

  return (
    <div
      className={`fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-3 sm:p-5 overflow-y-auto animate-in fade-in duration-200 ${textAlign}`}
      id="modal-guest-contribution-overlay"
      dir={dir}
    >
      <div
        className="relative bg-white dark:bg-slate-900 border border-amber-200/80 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-2xl my-auto overflow-hidden flex flex-col max-h-[92vh] animate-in zoom-in-95 duration-200"
        id="guest-contribution-dialog"
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-amber-600 via-amber-700 to-amber-800 text-white p-4 sm:p-5 relative shrink-0">
          <button
            type="button"
            onClick={onClose}
            className={`absolute top-4 ${isRtl ? 'left-4' : 'right-4'} p-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white transition-colors cursor-pointer`}
            id="btn-close-guest-contribution"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-white/20 backdrop-blur-xs flex items-center justify-center border border-white/30 shrink-0">
              <Sparkles className="w-6 h-6 text-amber-200" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black text-white flex flex-wrap items-center gap-2">
                <span>
                  {tr(
                    'سامانه مشارکت و ارسال اطلاعات اقوام',
                    'منصة مشاركة الأقارب وتحديث البيانات',
                    'Family Contribution & Photo Submission'
                  )}
                </span>
                <span className="text-[10px] font-bold bg-white/25 px-2 py-0.5 rounded-full text-white">
                  {tr('بدون نیاز به رمز عبور', 'بدون كلمة مرور', 'No Password Required')}
                </span>
              </h2>
              <p className="text-xs text-amber-100/90 mt-0.5 font-medium">
                {tr(
                  'ارسال عکس، تکمیل اطلاعات تاریخی، و اصلاح شجره‌نامه جهت بررسی و تأیید مدیر',
                  'إرسال الصور واستكمال السجلات التاريخية واقتراح التصحيحات لمراجعة المدير',
                  'Submit photos, complete biographical details, and propose updates for admin review'
                )}
              </p>
            </div>
          </div>

          {/* Quick Share Link Banner */}
          <div className="mt-3.5 bg-black/20 backdrop-blur-xs rounded-xl p-2.5 flex items-center justify-between gap-2 text-xs">
            <span className="text-amber-100 text-[11px] truncate flex items-center gap-1.5">
              <Link className="w-3.5 h-3.5 shrink-0" />
              <span>
                {tr(
                  'لینک اختصاصی این فرم برای ارسال به اقوام در واتساپ و پیام‌رسان‌ها:',
                  'رابط مباشر لهذه الصفحة لمشاركته مع الأقارب عبر واتساب:',
                  'Direct shareable link to send to relatives on WhatsApp:'
                )}
              </span>
            </span>
            <button
              type="button"
              onClick={handleCopyShareLink}
              className="px-2.5 py-1 bg-white text-amber-900 hover:bg-amber-100 font-bold rounded-lg text-[11px] shrink-0 flex items-center gap-1 transition-all active:scale-95 cursor-pointer shadow-xs"
              id="btn-copy-contribution-link"
            >
              {copiedLink ? (
                <>
                  <Check className="w-3 h-3 text-emerald-600" />
                  <span>{tr('کپی شد!', 'تم النسخ!', 'Copied!')}</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  <span>{tr('کپی لینک', 'نسخ الرابط', 'Copy Link')}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-5">
          {submissionSuccess ? (
            /* Success State */
            <div className="py-6 text-center space-y-4 animate-in fade-in duration-300">
              <div className="w-16 h-16 rounded-3xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-800 flex items-center justify-center mx-auto shadow-sm">
                <CheckCircle2 className="w-9 h-9" />
              </div>

              <div className="space-y-1.5">
                <h3 className="text-lg font-black text-natural-dark dark:text-white">
                  {tr(
                    'اطلاعات شما با موفقیت ثبت گردید!',
                    'تم تسجيل مشاركتك بنجاح!',
                    'Your contribution has been submitted!'
                  )}
                </h3>
                <p className="text-xs text-natural-sub dark:text-slate-400 max-w-md mx-auto leading-relaxed">
                  {tr(
                    'با سپاس از همکاری و مشارکت شما در حفظ میراث خاندان صدیقی. این پیشنهاد در صف بررسی مدیر سامانه قرار گرفت و پس از بازبینی، بلافاصله در درختواره شجره‌نامه اعمال خواهد شد.',
                    'شكراً لمساهمتكم في حفظ تراث عائلة الصديقي. تم وضع اقتراحكم في قائمة مراجعة المدير وسيتم تطبيقه فور الاعتماد.',
                    'Thank you for helping preserve the Seddiqi family heritage. Your proposal is queued for admin review and will appear on the tree once approved.'
                  )}
                </p>
              </div>

              {/* Direct WhatsApp Alert Option */}
              <div
                className={`bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/80 rounded-2xl p-3.5 max-w-md mx-auto ${textAlign} space-y-2`}
              >
                <div className="text-xs font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                  <MessageCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    {tr(
                      'اطلاع‌رسانی فوری به مدیر در واتساپ (جهت تأیید سریع‌تر):',
                      'إبلاغ فوري للمدير عبر واتساب (لتسريع الاعتماد):',
                      'Notify Admin on WhatsApp (for faster approval):'
                    )}
                  </span>
                </div>
                <p className="text-[11px] text-emerald-700 dark:text-emerald-300 leading-normal">
                  {tr(
                    'می‌توانید با کلیک روی دکمه زیر، یک پیام آماده را مستقیماً به واتساپ مدیر شجره‌نامه بفرستید تا تغییرات شما را آنی تأیید کند.',
                    'يمكنك النقر أدناه لإرسال رسالة جاهزة مباشرة إلى واتساب مدير الشجرة للموافقة الفورية.',
                    'Click below to send a pre-filled WhatsApp message directly to the family tree administrator.'
                  )}
                </p>
                <a
                  href={`https://wa.me/${formatWhatsAppNumber(adminWhatsApp || DEFAULT_ADMIN_WHATSAPP)}?text=${whatsappAdminMessage}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2 px-3 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs rounded-xl shadow-xs transition-all active:scale-95 flex items-center justify-center gap-2 cursor-pointer"
                  id="btn-whatsapp-contribution-notify"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>
                    {tr(
                      'ارسال پیام تأیید به واتساپ مدیر شجره‌نامه',
                      'إرسال إشعار الموافقة إلى واتساب المدير',
                      'Send WhatsApp Notice to Admin'
                    )}
                  </span>
                </a>
              </div>

              <div className="pt-3 flex gap-2 justify-center">
                <button
                  type="button"
                  onClick={() => {
                    setSubmissionSuccess(false);
                    setUploadedPhotoUrl(null);
                    setNotes('');
                  }}
                  className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-natural-dark dark:text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
                >
                  {tr('ارسال اطلاعات دیگر', 'إرسال مشاركة أخرى', 'Submit Another Update')}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-6 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-black transition-colors cursor-pointer shadow-sm"
                >
                  {tr('بستن پنجره', 'إغلاق النافذة', 'Close')}
                </button>
              </div>
            </div>
          ) : (
            /* Contribution Form */
            <form onSubmit={handleSubmit} className="space-y-5" id="form-guest-contribution">
              {formError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>{formError}</span>
                  </div>
                  <button type="button" onClick={() => setFormError(null)} className="text-rose-500 hover:text-rose-800">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Type Selection Tabs */}
              <div className="space-y-2">
                <label className="text-xs font-black text-natural-dark dark:text-slate-200 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-amber-600" />
                  <span>{tr('قصد چه نوع مشارکتی دارید؟', 'ما نوع المشاركة التي ترغب بها؟', 'Contribution Type')}</span>
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <button
                    type="button"
                    onClick={() => setContributionType('edit_info')}
                    className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-1.5 ${
                      contributionType === 'edit_info'
                        ? 'bg-amber-500/10 border-amber-500 text-amber-900 dark:text-amber-300 font-black shadow-xs ring-1 ring-amber-500/30'
                        : 'bg-slate-50 dark:bg-slate-800/60 border-natural-border/70 dark:border-slate-700 text-natural-sub hover:bg-slate-100'
                    }`}
                  >
                    <User className="w-4 h-4 text-amber-600" />
                    <span className="text-xs font-bold">
                      {tr('تکمیل اطلاعات عضو', 'استكمال بيانات عضو', 'Update Member Info')}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setContributionType('add_photo')}
                    className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-1.5 ${
                      contributionType === 'add_photo'
                        ? 'bg-amber-500/10 border-amber-500 text-amber-900 dark:text-amber-300 font-black shadow-xs ring-1 ring-amber-500/30'
                        : 'bg-slate-50 dark:bg-slate-800/60 border-natural-border/70 dark:border-slate-700 text-natural-sub hover:bg-slate-100'
                    }`}
                  >
                    <ImageIcon className="w-4 h-4 text-amber-600" />
                    <span className="text-xs font-bold">
                      {tr('ارسال عکس یا سند', 'إرسال صورة أو وثيقة', 'Upload Photo / Deed')}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setContributionType('propose_new_member')}
                    className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-1.5 ${
                      contributionType === 'propose_new_member'
                        ? 'bg-amber-500/10 border-amber-500 text-amber-900 dark:text-amber-300 font-black shadow-xs ring-1 ring-amber-500/30'
                        : 'bg-slate-50 dark:bg-slate-800/60 border-natural-border/70 dark:border-slate-700 text-natural-sub hover:bg-slate-100'
                    }`}
                  >
                    <Users className="w-4 h-4 text-amber-600" />
                    <span className="text-xs font-bold">
                      {tr('پیشنهاد عضو جدید', 'اقتراح عضو جديد', 'Propose New Member')}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setContributionType('report_correction')}
                    className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center justify-center gap-1.5 ${
                      contributionType === 'report_correction'
                        ? 'bg-amber-500/10 border-amber-500 text-amber-900 dark:text-amber-300 font-black shadow-xs ring-1 ring-amber-500/30'
                        : 'bg-slate-50 dark:bg-slate-800/60 border-natural-border/70 dark:border-slate-700 text-natural-sub hover:bg-slate-100'
                    }`}
                  >
                    <AlertCircle className="w-4 h-4 text-amber-600" />
                    <span className="text-xs font-bold">
                      {tr('گزارش خطا / تصحیح', 'الإبلاغ عن خطأ / تصحيح', 'Report Correction')}
                    </span>
                  </button>
                </div>
              </div>

              {/* Target Member Selection (if not proposing new member) */}
              {contributionType !== 'propose_new_member' && (
                <div className="space-y-1.5 bg-amber-50/40 dark:bg-slate-800/40 border border-amber-200/60 dark:border-slate-700 rounded-2xl p-3.5">
                  <label className="text-xs font-black text-natural-dark dark:text-slate-200 flex items-center justify-between flex-wrap gap-1">
                    <span className="flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5 text-amber-600" />
                      <span>{tr('انتخاب فرد در شجره‌نامه:', 'اختيار الفرد من الشجرة:', 'Select Family Member:')}</span>
                    </span>
                    {selectedMemberId && allMembers[selectedMemberId] && (
                      <span className="text-[11px] font-bold text-amber-800 dark:text-amber-300">
                        {tr('عضو منتخب:', 'العضو المختار:', 'Selected:')}{' '}
                        {getMemberDisplayName(allMembers[selectedMemberId])}{' '}
                        {getFatherFirstName(allMembers[selectedMemberId])
                          ? `(${tr('فرزند:', 'ابن/ابنة:', 'Child of')} ${getFatherFirstName(allMembers[selectedMemberId])})`
                          : `(${tr('ریشه تبار', 'أصل النسب', 'Root Ancestor')})`}
                      </span>
                    )}
                  </label>

                  <div className="relative">
                    <input
                      type="text"
                      placeholder={tr(
                        'جستجوی نام فرد، پدر یا فامیل در شجره‌نامه...',
                        'ابحث عن اسم الفرد أو الأب أو العائلة...',
                        'Search member, father, or surname...'
                      )}
                      value={memberSearchQuery}
                      onChange={(e) => {
                        setMemberSearchQuery(e.target.value);
                        setIsMemberDropdownOpen(true);
                      }}
                      onFocus={() => setIsMemberDropdownOpen(true)}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-natural-border dark:border-slate-700 bg-white dark:bg-slate-900 text-natural-dark dark:text-white focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                      id="input-contribution-member-search"
                    />

                    {isMemberDropdownOpen && (
                      <div className="absolute top-full right-0 left-0 mt-1 max-h-48 overflow-y-auto bg-white dark:bg-slate-900 rounded-xl shadow-xl border border-natural-border dark:border-slate-800 p-1 z-30">
                        {filteredMembers.length === 0 ? (
                          <div className="p-3 text-center text-xs text-natural-sub">
                            {tr('فردی با این مشخصات یافت نشد', 'لم يتم العثور على فرد بهذه المواصفات', 'No matching member found')}
                          </div>
                        ) : (
                          filteredMembers.map((m) => {
                            const fName = getFatherFirstName(m);
                            return (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => handleSelectExistingMember(m.id)}
                                className={`w-full p-2 ${textAlign} rounded-lg text-xs flex items-center justify-between hover:bg-amber-50 dark:hover:bg-slate-800 transition-colors cursor-pointer ${
                                  selectedMemberId === m.id ? 'bg-amber-100/70 font-black text-amber-900' : ''
                                }`}
                              >
                                <span className="font-bold">
                                  {getMemberDisplayName(m)}{' '}
                                  {fName
                                    ? `(${tr('فرزند:', 'ابن/ابنة:', 'Child of')} ${fName})`
                                    : `(${tr('ریشه تبار', 'أصل النسب', 'Root Ancestor')})`}
                                </span>
                                {m.birthDate && (
                                  <span className="text-[10px] text-natural-sub">{fmtDigits(m.birthDate)}</span>
                                )}
                              </button>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Contributor's Own Information (MUST be selected from Family Tree) */}
              <div className="bg-emerald-50/45 dark:bg-slate-800/60 rounded-2xl p-3.5 border border-emerald-200/80 dark:border-slate-700 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-black text-natural-dark dark:text-white flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                    <span>{tr('اطلاعات شما (فرستنده اطلاعات)', 'بياناتك (مرسل المعلومة)', 'Your Info (Sender)')}</span>
                  </div>
                  <span className="text-[10.5px] font-bold text-emerald-800 dark:text-emerald-300 bg-emerald-100/80 dark:bg-emerald-950/60 border border-emerald-300/70 dark:border-emerald-800 px-2 py-0.5 rounded-lg">
                    {tr('انتخاب الزامی از اعضای شجره‌نامه', 'الاختيار إلزامي من أعضاء الشجرة', 'Must be a registered tree member')}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="sm:col-span-3 relative" ref={authorPickerRef}>
                    <label className="text-[11px] font-bold text-natural-sub mb-1 block">
                      {tr('انتخاب نام شما از شجره‌نامه', 'اختر اسمك من شجرة العائلة', 'Select Your Name from Tree')} <span className="text-red-500">*</span>
                    </label>

                    {selectedAuthorMember ? (
                      <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border-2 border-emerald-400/80 bg-white dark:bg-slate-900 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          <span className="font-black text-emerald-950 dark:text-emerald-200 truncate">
                            {authorDisplayLabel}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setAuthorMemberId('');
                            setAuthorSearchQuery('');
                            setIsAuthorDropdownOpen(true);
                          }}
                          className="text-[11px] font-bold text-amber-700 dark:text-amber-400 hover:underline shrink-0 cursor-pointer"
                          id="btn-change-contributor-member"
                        >
                          {tr('تغییر', 'تغيير', 'Change')}
                        </button>
                      </div>
                    ) : (
                      <>
                        <input
                          type="text"
                          autoComplete="off"
                          placeholder={tr(
                            'نام، نام پدر یا نام خانوادگی خود را در شجره جستجو و انتخاب کنید...',
                            'ابحث واختر اسمك أو اسم الأب أو العائلة من الشجرة...',
                            'Search & select your name, father, or surname from the tree...'
                          )}
                          value={authorSearchQuery}
                          onChange={(e) => {
                            setAuthorSearchQuery(e.target.value);
                            setIsAuthorDropdownOpen(true);
                            if (formError) setFormError(null);
                          }}
                          onFocus={() => setIsAuthorDropdownOpen(true)}
                          className="w-full px-3 py-2 text-xs rounded-xl border border-emerald-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-natural-dark dark:text-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
                          id="input-contributor-member-search"
                        />

                        {isAuthorDropdownOpen && (
                          <div className="absolute top-full right-0 left-0 mt-1 max-h-52 overflow-y-auto bg-white dark:bg-slate-900 rounded-xl shadow-xl border border-emerald-200 dark:border-slate-700 p-1 z-40">
                            {filteredAuthorMembers.length === 0 ? (
                              <div className="p-3 text-center text-xs text-natural-sub">
                                {tr(
                                  'عضوی با این نام در شجره‌نامه یافت نشد. فقط اعضای ثبت‌شده مجاز به ارسال هستند.',
                                  'لم يتم العثور على هذا الاسم في شجرة العائلة.',
                                  'No matching member found in the family tree.'
                                )}
                              </div>
                            ) : (
                              filteredAuthorMembers.map((m) => {
                                const fName = getFatherFirstName(m);
                                return (
                                  <button
                                    key={`author_${m.id}`}
                                    type="button"
                                    onClick={() => {
                                      setAuthorMemberId(m.id);
                                      setAuthorSearchQuery('');
                                      setIsAuthorDropdownOpen(false);
                                      setFormError(null);
                                    }}
                                    className={`w-full p-2 ${textAlign} rounded-lg text-xs flex items-center justify-between gap-2 hover:bg-emerald-50 dark:hover:bg-slate-800 transition-colors cursor-pointer`}
                                  >
                                    <span className="font-bold text-natural-dark dark:text-slate-100">
                                      {getMemberDisplayName(m)}{' '}
                                      {fName
                                        ? `(${tr('فرزند:', 'ابن/ابنة:', 'Child of')} ${fName})`
                                        : `(${tr('ریشه تبار', 'أصل النسب', 'Root Ancestor')})`}
                                    </span>
                                    {m.birthDate && (
                                      <span className="text-[10px] text-natural-sub shrink-0">{fmtDigits(m.birthDate)}</span>
                                    )}
                                  </button>
                                );
                              })
                            )}
                          </div>
                        )}
                      </>
                    )}
                  </div>

                  <div className="sm:col-span-2">
                    <label className="text-[11px] font-bold text-natural-sub mb-1 block">
                      {tr('نسبت شما با این شخص / شاخه', 'صلة قرابتك بهذا الشخص / الفرع', 'Relation to Member / Branch')} <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder={tr('مثال: نوه، برادرزاده، دخترعمو...', 'مثال: حفيد، ابن أخ، ابنة عم...', 'e.g. Grandson, Nephew, Cousin')}
                      value={authorRelation}
                      onChange={(e) => setAuthorRelation(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-natural-border dark:border-slate-700 bg-white dark:bg-slate-900 text-natural-dark dark:text-white focus:ring-2 focus:ring-amber-500"
                      id="input-contributor-relation"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-natural-sub mb-1 block">
                      {tr('شماره تماس یا واتساپ (اختیاری)', 'رقم الهاتف أو واتساب (اختياري)', 'Phone / WhatsApp (Optional)')}
                    </label>
                    <input
                      type="tel"
                      placeholder={tr('مثال: ۰۹۱۲...', 'مثال: 0097150...', 'e.g. +971 50 ...')}
                      value={authorPhone}
                      onChange={(e) => setAuthorPhone(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-natural-border dark:border-slate-700 bg-white dark:bg-slate-900 text-natural-dark dark:text-white focus:ring-2 focus:ring-amber-500"
                      id="input-contributor-phone"
                    />
                  </div>
                </div>
              </div>

              {/* Photo Upload Section */}
              <div className="space-y-2 bg-slate-50 dark:bg-slate-800/50 rounded-2xl p-3.5 border border-natural-border/60 dark:border-slate-700">
                <label className="text-xs font-black text-natural-dark dark:text-white flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 text-amber-600" />
                    <span>
                      {tr(
                        'تصویر پرتره یا سند تاریخی (اختیاری یا پیشنهادی)',
                        'صورة شخصية أو وثيقة تاريخية (اختياري)',
                        'Portrait Photo or Historical Deed (Optional)'
                      )}
                    </span>
                  </span>
                  {uploadedPhotoUrl && (
                    <button
                      type="button"
                      onClick={() => setUploadedPhotoUrl(null)}
                      className="text-[10px] text-red-600 font-bold hover:underline cursor-pointer"
                    >
                      {tr('حذف تصویر', 'حذف الصورة', 'Remove Photo')}
                    </button>
                  )}
                </label>

                {uploadedPhotoUrl ? (
                  <div className="flex items-center gap-3 p-2 bg-white dark:bg-slate-900 rounded-xl border border-natural-border/70 dark:border-slate-700">
                    <img
                      src={uploadedPhotoUrl}
                      alt={tr('پیش‌نمایش تصویر ارسالی', 'معاينة الصورة', 'Uploaded preview')}
                      className="w-16 h-16 rounded-xl object-cover border border-amber-300 shadow-xs shrink-0"
                    />
                    <div className="flex-1 min-w-0 space-y-1">
                      <input
                        type="text"
                        placeholder={tr(
                          'عنوان یا سال این عکس (مثلاً: دوران جوانی سال ۱۳۵۰)',
                          'عنوان أو سنة هذه الصورة (مثلاً: صورة قديمة ١٩٧٥)',
                          'Caption or year of photo (e.g. Studio portrait, 1975)'
                        )}
                        value={photoCaption}
                        onChange={(e) => setPhotoCaption(e.target.value)}
                        className="w-full px-2 py-1 text-xs rounded-lg border border-natural-border dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-natural-dark dark:text-white"
                      />
                      <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1">
                        <Check className="w-3 h-3" />
                        <span>{tr('تصویر با بهینه‌سازی خودکار بدون افت کیفیت آماده شد', 'تم تحسين وضغط الصورة تلقائياً بنجاح', 'Photo auto-optimized without quality loss')}</span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    className="border-2 border-dashed border-natural-border hover:border-amber-500 rounded-xl p-4 text-center cursor-pointer transition-colors bg-white dark:bg-slate-900 group"
                  >
                    <Upload className="w-6 h-6 text-natural-sub group-hover:text-amber-600 mx-auto mb-1 transition-colors" />
                    <div className="text-xs font-bold text-natural-dark dark:text-white">
                      {tr(
                        'برای انتخاب تصویر پرتره / سند کلیک فرمایید',
                        'اضغط لاختيار صورة شخصية أو وثيقة تاريخية',
                        'Click to select a portrait photo or historical document'
                      )}
                    </div>
                    <div className="text-[10px] text-natural-sub mt-0.5">
                      {tr(
                        'فشرده‌سازی و تنظیم خودکار رزولوشن (حداکثر ۱۰ مگابایت)',
                        'ضغط وتعديل الدقة تلقائياً (الحد الأقصى ١٠ ميجابايت)',
                        'Auto-compressed & resolution-optimized (up to 10 MB)'
                      )}
                    </div>
                  </div>
                )}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoUpload}
                  className="hidden"
                  id="input-file-upload-contribution"
                />
              </div>

              {/* Fields to Add or Update */}
              {(contributionType === 'edit_info' || contributionType === 'propose_new_member') && (
                <div className="space-y-3 bg-white dark:bg-slate-900 border border-natural-border/70 dark:border-slate-800 rounded-2xl p-3.5">
                  <div className="text-xs font-black text-natural-dark dark:text-white flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-amber-600" />
                    <span>{tr('مشخصات فردی و اطلاعات زندگی', 'البيانات الشخصية والسيرة', 'Personal & Biographical Details')}</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="text-[11px] font-bold text-natural-sub mb-1 block">
                        {tr('نام عامیانه / معروف به', 'الاسم الشائع / المعروف به', 'First / Common Name')}
                      </label>
                      <input
                        type="text"
                        placeholder={
                          gender === 'female'
                            ? tr('مثال: فاطمه (نامی که در شجره دیده می‌شود)', 'مثال: فاطمة (الاسم الظاهر في الشجرة)', 'e.g. Fatemeh')
                            : tr('مثال: عبدالخالق (نامی که در شجره دیده می‌شود)', 'مثال: عبد الخالق (الاسم الظاهر في الشجرة)', 'e.g. Abdalkhaleq')
                        }
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-natural-border dark:border-slate-700 bg-white dark:bg-slate-900 text-natural-dark dark:text-white focus:ring-2 focus:ring-amber-500"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-bold text-natural-sub mb-1 block">
                        {tr('نام شناسنامه‌ای / رسمی', 'الاسم الرسمي في الهوية', 'Official Registry Name')}{' '}
                        <span className="text-[10px] font-normal text-natural-muted">
                          {tr('(در صورت تفاوت)', '(إذا اختلف)', '(if different)')}
                        </span>
                      </label>
                      <input
                        type="text"
                        placeholder={
                          gender === 'female'
                            ? tr('مثال: فاطمه', 'مثال: فاطمة', 'e.g. Fatemeh')
                            : tr('مثال: عبدالله', 'مثال: عبد الله', 'e.g. Abdullah')
                        }
                        value={officialName}
                        onChange={(e) => setOfficialName(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-natural-border dark:border-slate-700 bg-white dark:bg-slate-900 text-natural-dark dark:text-white focus:ring-2 focus:ring-amber-500"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-bold text-natural-sub mb-1 block">
                        {tr('نام خانوادگی', 'اسم العائلة / اللقب', 'Last Name / Surname')}
                      </label>
                      <input
                        type="text"
                        placeholder={tr('صدیقی', 'الصديقي', 'Seddiqi')}
                        value={lastName}
                        onChange={(e) => setLastName(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-natural-border dark:border-slate-700 bg-white dark:bg-slate-900 text-natural-dark dark:text-white focus:ring-2 focus:ring-amber-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div>
                      <label className="text-[11px] font-bold text-natural-sub mb-1 block">
                        {tr('جنسیت', 'الجنس', 'Gender')}
                      </label>
                      <select
                        value={gender}
                        onChange={(e) => setGender(e.target.value as 'male' | 'female')}
                        className="w-full px-2 py-1.5 text-xs rounded-xl border border-natural-border dark:border-slate-700 bg-white dark:bg-slate-900 text-natural-dark dark:text-white"
                      >
                        <option value="male">{tr('مرد', 'ذكر', 'Male')}</option>
                        <option value="female">{tr('زن', 'أنثى', 'Female')}</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-[11px] font-bold text-natural-sub mb-1 block">
                        {tr('شغل / پیشه', 'المهنة / العمل', 'Occupation')}
                      </label>
                      <input
                        type="text"
                        placeholder={tr('مثال: معلم، کشاورز...', 'مثال: معلم، تاجر...', 'e.g. Teacher, Merchant')}
                        value={occupation}
                        onChange={(e) => setOccupation(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-natural-border dark:border-slate-700 bg-white dark:bg-slate-900 text-natural-dark dark:text-white"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-bold text-natural-sub mb-1 block">
                        {tr('تاریخ تولد (سال یا روز)', 'تاريخ الميلاد', 'Birth Date / Year')}
                      </label>
                      <input
                        type="text"
                        placeholder={tr('مثلاً: ۱۳۲۵ یا ۱۳۲۵/۰۴/۱۰', 'مثلاً: ١٩٤٦ أو ١٣٢٥', 'e.g. 1946 or 1325/04/10')}
                        value={birthDate}
                        onChange={(e) => setBirthDate(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-natural-border dark:border-slate-700 bg-white dark:bg-slate-900 text-natural-dark dark:text-white"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-bold text-natural-sub mb-1 block">
                        {tr('محل تولد', 'مكان الميلاد', 'Birth Place')}
                      </label>
                      <input
                        type="text"
                        placeholder={tr('کاریان', 'كاريان', 'Karyan')}
                        value={birthPlace}
                        onChange={(e) => setBirthPlace(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-natural-border dark:border-slate-700 bg-white dark:bg-slate-900 text-natural-dark dark:text-white"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-bold text-natural-sub mb-1 block">
                        {tr('محل سکونت فعلی', 'مكان الإقامة الحالي', 'Current Residence')}
                      </label>
                      <input
                        type="text"
                        placeholder={tr('مثال: کاریان', 'مثال: كاريان', 'e.g. Karyan')}
                        value={currentResidence}
                        onChange={(e) => setCurrentResidence(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-natural-border dark:border-slate-700 bg-white dark:bg-slate-900 text-natural-dark dark:text-white"
                      />
                    </div>

                    <div className="col-span-2 sm:col-span-1">
                      <label className="text-[11px] font-bold text-natural-sub mb-1 block">
                        {tr('وضعیت حیات', 'الحالة (حي / متوفى)', 'Status')}
                      </label>
                      <div className="flex items-center gap-3 pt-1">
                        <label className="flex items-center gap-1 text-xs cursor-pointer">
                          <input
                            type="radio"
                            name="isDeceased"
                            checked={!isDeceased}
                            onChange={() => setIsDeceased(false)}
                          />
                          <span>{tr('در قید حیات', 'على قيد الحياة', 'Living')}</span>
                        </label>
                        <label className="flex items-center gap-1 text-xs cursor-pointer">
                          <input
                            type="radio"
                            name="isDeceased"
                            checked={isDeceased}
                            onChange={() => setIsDeceased(true)}
                          />
                          <span>{tr('درگذشته', 'متوفى (رحمه الله)', 'Deceased')}</span>
                        </label>
                      </div>
                    </div>
                  </div>

                  {isDeceased && (
                    <div className="pt-1 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="text-[11px] font-bold text-natural-sub mb-1 block">
                          {tr('سال یا تاریخ وفات', 'سنة أو تاريخ الوفاة', 'Date / Year of Passing')}
                        </label>
                        <input
                          type="text"
                          placeholder={tr('مثلاً: ۱۳۸۰ یا ۱۳۸۰/۰۸/۱۵', 'مثلاً: ٢٠٠١ أو ١٣٨٠', 'e.g. 2001 or 1380/08/15')}
                          value={deathDate}
                          onChange={(e) => setDeathDate(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-natural-border dark:border-slate-700 bg-white dark:bg-slate-900 text-natural-dark dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-bold text-natural-sub mb-1 block">
                          {tr('محل وفات', 'مكان الوفاة', 'Place of Death')}
                        </label>
                        <input
                          type="text"
                          placeholder={tr('مثال: کاریان', 'مثال: كاريان', 'e.g. Karyan')}
                          value={deathPlace}
                          onChange={(e) => setDeathPlace(e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-natural-border dark:border-slate-700 bg-white dark:bg-slate-900 text-natural-dark dark:text-white"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Explanatory Notes / Source of Info */}
              <div className="space-y-1.5">
                <label className="text-xs font-black text-natural-dark dark:text-white flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-amber-600" />
                  <span>
                    {tr(
                      'توضیحات تکمیلی یا منبع اطلاعات برای مدیر شجره‌نامه:',
                      'ملاحظات إضافية أو مصدر المعلومات لمدير الشجرة:',
                      'Additional Notes or Source Details for Admin:'
                    )}
                  </span>
                </label>
                <textarea
                  rows={2}
                  placeholder={tr(
                    'هرگونه توضیح درباره این اطلاعات، اصلاحیه، فرزندان یا منبع تاریخی را در این بخش بنویسید...',
                    'اكتب أي توضيحات حول هذه البيانات أو الأبناء أو المصادر التاريخية هنا...',
                    'Provide any context, children names, corrections, or historical sources here...'
                  )}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-natural-border dark:border-slate-700 bg-white dark:bg-slate-900 text-natural-dark dark:text-white focus:ring-2 focus:ring-amber-500"
                  id="textarea-contribution-notes"
                />
              </div>

              {/* Action Buttons */}
              <div className="pt-2 flex items-center justify-between gap-3 border-t border-natural-border/70 dark:border-slate-800">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-bold text-natural-sub hover:text-natural-dark transition-colors cursor-pointer"
                >
                  {tr('انصراف', 'إلغاء', 'Cancel')}
                </button>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-6 py-2.5 bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-700 hover:to-amber-800 text-white text-xs font-black rounded-xl shadow-md transition-all active:scale-95 flex items-center gap-2 cursor-pointer disabled:opacity-50"
                  id="btn-submit-guest-contribution"
                >
                  {isSubmitting ? (
                    <span>{tr('در حال ارسال اطلاعات...', 'جاري الإرسال...', 'Submitting...')}</span>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      <span>{tr('ارسال پیشنهاد به شجره‌نامه', 'إرسال الاقتراح إلى الشجرة', 'Submit Proposal')}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

