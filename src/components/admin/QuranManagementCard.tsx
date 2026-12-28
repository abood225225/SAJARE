/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  AlertCircle,
  Bell,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  MessageCircle,
  RotateCcw,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  FamilyMember,
  QuranGatheringSession,
  QuranHostVolunteer,
  QuranSessionReportRecord,
} from '../../types';
import { isDummyParticipant } from '../../firebase';
import {
  computeArchivePacePages,
  getCombinedKhatmProgress,
  getSurahByPage,
  isMeaningfulHostName,
} from '../../utils/quranHelper';
import { formatLocalizedDigits, getLocalizedText, matchesMemberLocalizedQuery } from '../../utils/nameTransliteration';
import { useLanguage } from '../../utils/i18n';
import { isFemaleMemberLocked, useGenderPrivacyUnlocked } from '../../utils/genderPrivacy';

interface QuranManagementCardProps {
  members: Record<string, FamilyMember>;
  membersList: FamilyMember[];
  isQuranVisible: boolean;
  onJumpToVisibility: () => void;
  adminQuranSession: QuranGatheringSession;
  setAdminQuranSession: React.Dispatch<React.SetStateAction<QuranGatheringSession>>;
  adminVolunteers: QuranHostVolunteer[];
  adminQuranReports: QuranSessionReportRecord[];
  quranSaveStatus: { type: 'success' | 'error'; text: string } | null;
  whatsappCopied: boolean;
  onCopyWhatsAppInvitation: () => void;
  onSaveQuranAdminConfig: (session?: QuranGatheringSession) => void;
  onAdvanceToNextSession: () => void;
  onApproveHost: () => void;
  onRejectHost: (reason?: string) => void;
  onResetHostToPending: () => void;
  onSelectHostFromTree: (m: FamilyMember) => void;
  onStartPageChange: (newPage: number) => void;
  onApproveAllAttendees: () => void;
  onRejectPendingAttendees: (reason?: string) => void;
  onApproveAttendee: (pId: string) => void;
  onRejectAttendee: (pId: string, reason?: string) => void;
  onResetAttendeeToPending: (pId: string) => void;
  onRemoveAttendee: (pId: string) => void;
  onAddManualAttendee: (payload: {
    name: string;
    father: string;
    guests: number;
    phone: string;
    targetWeek: string;
  }) => void;
  onApproveVolunteerAsHost: (v: QuranHostVolunteer) => void;
  onRejectVolunteerHost: (v: QuranHostVolunteer, reason?: string) => void;
  onDeleteVolunteerHost: (v: QuranHostVolunteer) => void;
  getQuranMemberHonorificLabel: (rawName?: string, memberId?: string) => string;
  getQuranMemberOptionWithHonorific: (m: FamilyMember) => string;
  onOpenQuranGathering?: () => void;
  onOpenWednesdayNoticePreview?: () => void;
}

type QuranAdminTab = 'host' | 'schedule' | 'attendees' | 'volunteers';

export default function QuranManagementCard({
  members,
  membersList,
  isQuranVisible,
  onJumpToVisibility,
  adminQuranSession,
  setAdminQuranSession,
  adminVolunteers,
  adminQuranReports,
  quranSaveStatus,
  whatsappCopied,
  onCopyWhatsAppInvitation,
  onSaveQuranAdminConfig,
  onAdvanceToNextSession,
  onApproveHost,
  onRejectHost,
  onResetHostToPending,
  onSelectHostFromTree,
  onStartPageChange,
  onApproveAllAttendees,
  onRejectPendingAttendees,
  onApproveAttendee,
  onRejectAttendee,
  onResetAttendeeToPending,
  onRemoveAttendee,
  onAddManualAttendee,
  onApproveVolunteerAsHost,
  onRejectVolunteerHost,
  onDeleteVolunteerHost,
  getQuranMemberHonorificLabel,
  getQuranMemberOptionWithHonorific,
  onOpenQuranGathering,
  onOpenWednesdayNoticePreview,
}: QuranManagementCardProps) {
  const { language, isRtl, tr } = useLanguage();
  const isPrivacyUnlocked = useGenderPrivacyUnlocked();
  const [activeTab, setActiveTab] = useState<QuranAdminTab>('host');
  const [isHostSelectDropdownOpen, setIsHostSelectDropdownOpen] = useState(false);
  const [hostSearchQuery, setHostSearchQuery] = useState('');
  const [hostRejectionModalOpen, setHostRejectionModalOpen] = useState(false);
  const [hostRejectionInput, setHostRejectionInput] = useState('');
  const [attendeeFilter, setAttendeeFilter] = useState<'all' | 'confirmed' | 'pending' | 'rejected'>('all');
  const [isAddingAttendee, setIsAddingAttendee] = useState(false);
  const [newAttendeeName, setNewAttendeeName] = useState('');
  const [newAttendeeFather, setNewAttendeeFather] = useState('');
  const [newAttendeeGuests, setNewAttendeeGuests] = useState(1);
  const [newAttendeePhone, setNewAttendeePhone] = useState('');
  const [newAttendeeTargetWeek, setNewAttendeeTargetWeek] = useState('current');
  const [rejectingAttendeeId, setRejectingAttendeeId] = useState<string | null>(null);
  const [attendeeRejectionInput, setAttendeeRejectionInput] = useState('');
  const [confirmDeleteAttendeeId, setConfirmDeleteAttendeeId] = useState<string | null>(null);
  const [rejectingVolunteerId, setRejectingVolunteerId] = useState<string | null>(null);
  const [volunteerRejectionInput, setVolunteerRejectionInput] = useState('');
  const [confirmDeleteVolunteerId, setConfirmDeleteVolunteerId] = useState<string | null>(null);
  const [confirmAdvanceQuranSession, setConfirmAdvanceQuranSession] = useState(false);

  const toLocalizedDigits = (val: string | number | undefined | null): string =>
    formatLocalizedDigits(val, language);

  const khatmProgress = getCombinedKhatmProgress(adminQuranSession, adminQuranReports);
  const participants = (adminQuranSession.participants || []).filter((p) => !isDummyParticipant(p));
  const confirmedAttendeesCount = participants.filter((p) => p.status === 'confirmed' || (p.isConfirmed && p.status !== 'rejected')).length;
  const pendingAttendeesCount = participants.filter((p) => !p.isConfirmed && (!p.status || p.status === 'pending')).length;
  const rejectedAttendeesCount = participants.filter((p) => p.status === 'rejected').length;

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAttendeeName.trim()) return;
    onAddManualAttendee({
      name: newAttendeeName,
      father: newAttendeeFather,
      guests: newAttendeeGuests,
      phone: newAttendeePhone,
      targetWeek: newAttendeeTargetWeek,
    });
    setNewAttendeeName('');
    setNewAttendeeFather('');
    setNewAttendeeGuests(1);
    setNewAttendeePhone('');
    setNewAttendeeTargetWeek('current');
    setIsAddingAttendee(false);
  };

  return (
    <div
      className="bg-white dark:bg-slate-900 border border-emerald-300/80 dark:border-emerald-800 rounded-2xl p-4 sm:p-5 space-y-4 shadow-sm"
      id="admin-quran-gathering-card"
    >
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-emerald-100 dark:border-emerald-900 pb-3.5">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm sm:text-base font-black text-emerald-950 dark:text-emerald-100">
                {tr('مدیریت جامع محفل هفتگی قرآن خاندان', 'الإدارة الشاملة لحلقة القرآن الأسبوعية', 'Weekly Family Quran Gathering Manager')}
              </h3>
              <span className="text-[11px] px-2 py-0.5 rounded-lg bg-teal-50 dark:bg-teal-950 text-teal-900 dark:text-teal-200 border border-teal-200 dark:border-teal-800 font-black tabular-nums">
                {tr('جلسه', 'الجلسة', 'Session')} #{toLocalizedDigits(adminQuranSession.sessionNumber)} • {toLocalizedDigits(khatmProgress.completedPages)}/{toLocalizedDigits(604)} ({toLocalizedDigits(khatmProgress.percent)}٪)
              </span>
              <button
                type="button"
                onClick={onJumpToVisibility}
                className={`text-[10.5px] px-2 py-0.5 rounded-lg font-bold border cursor-pointer flex items-center gap-1 ${
                  isQuranVisible
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-700'
                    : 'bg-rose-50 text-rose-800 border-rose-300 dark:bg-rose-950 dark:text-rose-300 dark:border-rose-700'
                }`}
                title={tr('تغییر وضعیت نمایش در بخش کنترل نمایش سایت', 'تعديل الظهور من مركز التحكم', 'Manage visibility in Control Center')}
              >
                <span>{isQuranVisible ? tr('نمایش عمومی: فعال', 'الظهور: مفعّل', 'Public: On') : tr('نمایش عمومی: مخفی', 'الظهور: مخفي', 'Public: Hidden')}</span>
                <ExternalLink className="w-2.5 h-2.5" />
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {isMeaningfulHostName(adminQuranSession.hostName)
                ? `${tr('میزبان:', 'المضيف:', 'Host:')} ${getQuranMemberHonorificLabel(adminQuranSession.hostName, adminQuranSession.hostMemberId)}`
                : tr('میزبان در انتظار تعیین داوطلب', 'بانتظار تحديد المضيف', 'Awaiting volunteer host')}{' '}
              • {tr('صفحه', 'صفحة', 'Pages')} {toLocalizedDigits(adminQuranSession.startPage)}–
              {toLocalizedDigits(
                adminQuranSession.endPage || Math.min(604, adminQuranSession.startPage + computeArchivePacePages(adminQuranReports) - 1)
              )}{' '}
              ({getLocalizedText(adminQuranSession.surahName || `سوره مبارکه ${getSurahByPage(adminQuranSession.startPage).name}`, language)})
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <button
            type="button"
            onClick={onCopyWhatsAppInvitation}
            className="min-h-[40px] px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-black cursor-pointer flex items-center gap-1.5"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>{whatsappCopied ? tr('کپی شد!', 'تم النسخ!', 'Copied!') : tr('کپی دعوتنامه واتساپ', 'نسخ دعوة واتساب', 'Copy WhatsApp Invite')}</span>
          </button>
          {onOpenQuranGathering && (
            <button
              type="button"
              onClick={onOpenQuranGathering}
              className="min-h-[40px] px-3 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-emerald-900 dark:text-emerald-200 border border-slate-300 dark:border-slate-700 rounded-xl text-xs font-bold cursor-pointer flex items-center gap-1.5"
            >
              <BookOpen className="w-3.5 h-3.5 text-emerald-600" />
              <span>{tr('پنجره محفل', 'نافذة الحلقة', 'Open Modal')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Sub-Tabs for Quran Gathering Management */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar p-1.5 bg-emerald-50/50 dark:bg-slate-800/70 rounded-2xl border border-emerald-200/70 dark:border-slate-700">
        {[
          { id: 'host' as QuranAdminTab, label: tr('میزبان و مکان', 'المضيف والمكان', 'Host & Venue'), icon: UserCheck },
          { id: 'schedule' as QuranAdminTab, label: tr('زمان و برنامه تلاوت', 'الموعد والتلاوة', 'Schedule & Recitation'), icon: Clock },
          {
            id: 'attendees' as QuranAdminTab,
            label: `${tr('حاضرین', 'الحضور', 'Attendees')} (${toLocalizedDigits(participants.length)})`,
            icon: Users,
          },
          {
            id: 'volunteers' as QuranAdminTab,
            label: `${tr('داوطلبان میزبانی', 'المتطوعون', 'Volunteers')} (${toLocalizedDigits(adminVolunteers.length)})`,
            icon: UserPlus,
          },
        ].map((tab) => {
          const IconComp = tab.icon;
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`shrink-0 min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap ${
                isSelected
                  ? 'bg-white dark:bg-slate-900 text-emerald-800 dark:text-emerald-300 shadow-xs border border-emerald-300 dark:border-emerald-700'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-800'
              }`}
            >
              <IconComp className="w-4 h-4 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab 1: Host & Venue */}
      {activeTab === 'host' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800 rounded-xl">
            <div className="text-xs font-black text-emerald-950 dark:text-emerald-200 flex items-center gap-2">
              {adminQuranSession.hostStatus === 'confirmed' || (adminQuranSession.isHostConfirmed && adminQuranSession.hostStatus !== 'rejected') ? (
                <span className="text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                  <CheckCircle2 className="w-4 h-4" />
                  {tr('وضعیت میزبان: تایید رسمی شده', 'حالة المضيف: مؤكد رسمياً', 'Host Status: Officially Confirmed')}
                </span>
              ) : adminQuranSession.hostStatus === 'rejected' ? (
                <span className="text-rose-700 dark:text-rose-300 flex items-center gap-1">
                  <XCircle className="w-4 h-4" />
                  {tr('وضعیت میزبان: رد شده', 'حالة المضيف: مرفوض', 'Host Status: Declined')}
                </span>
              ) : (
                <span className="text-amber-800 dark:text-amber-300 flex items-center gap-1">
                  <Clock className="w-4 h-4" />
                  {tr('وضعیت میزبان: در انتظار تایید', 'حالة المضيف: قيد الانتظار', 'Host Status: Pending Confirmation')}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={onApproveHost}
                className="min-h-[38px] px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black cursor-pointer flex items-center gap-1"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{tr('تایید میزبان', 'تأكيد المضيف', 'Confirm Host')}</span>
              </button>
              <button
                type="button"
                onClick={() => setHostRejectionModalOpen(!hostRejectionModalOpen)}
                className="min-h-[38px] px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-black cursor-pointer flex items-center gap-1"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>{tr('رد میزبان', 'رفض المضيف', 'Decline Host')}</span>
              </button>
              {(adminQuranSession.isHostConfirmed || adminQuranSession.hostStatus === 'rejected') && (
                <button
                  type="button"
                  onClick={onResetHostToPending}
                  className="min-h-[38px] px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold cursor-pointer flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>{tr('بازنشانی', 'إعادة ضبط', 'Reset')}</span>
                </button>
              )}
            </div>
          </div>

          {adminQuranSession.hostStatus === 'rejected' && (
            <div className="p-3 bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-800 rounded-xl text-xs text-rose-900 dark:text-rose-200 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>
                {adminQuranSession.hostRejectionReason
                  ? `${tr('علت:', 'السبب:', 'Reason:')} ${getLocalizedText(adminQuranSession.hostRejectionReason, language)}`
                  : tr('میزبان این جلسه رد شده است.', 'تم رفض مضيف هذه الجلسة.', 'Host declined for this session.')}
              </span>
            </div>
          )}

          {hostRejectionModalOpen && (
            <div className="p-3.5 bg-rose-50/90 dark:bg-rose-950/70 border border-rose-300 dark:border-rose-700 rounded-xl space-y-2.5 text-xs">
              <div className="flex flex-wrap gap-1.5">
                {[
                  tr('تداخل برنامه‌های شخص میزبان', 'تعارض مواعيد المضيف', 'Schedule conflict'),
                  tr('عذرخواهی شخص میزبان', 'اعتذار المضيف', 'Host withdrew'),
                  tr('عدم امکان برگزاری در نشانی', 'تعذر الاستضافة في الموقع', 'Venue unavailable'),
                ].map((quickR) => (
                  <button
                    key={quickR}
                    type="button"
                    onClick={() => setHostRejectionInput(quickR)}
                    className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200 font-bold cursor-pointer"
                  >
                    {quickR}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={hostRejectionInput}
                  onChange={(e) => setHostRejectionInput(e.target.value)}
                  placeholder={tr('علت رد میزبان را بنویسید...', 'اكتب سبب الرفض...', 'Enter reason...')}
                  className="flex-1 p-2 bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-700 rounded-lg font-bold"
                />
                <button
                  type="button"
                  onClick={() => {
                    onRejectHost(hostRejectionInput);
                    setHostRejectionModalOpen(false);
                    setHostRejectionInput('');
                  }}
                  className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-black cursor-pointer"
                >
                  {tr('ثبت رد', 'تسجيل الرفض', 'Submit')}
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 text-xs">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="font-black text-emerald-950 dark:text-emerald-200">{tr('نام میزبان:', 'اسم المضيف:', 'Host Name:')}</label>
                <button
                  type="button"
                  onClick={() => setIsHostSelectDropdownOpen(!isHostSelectDropdownOpen)}
                  className="text-[11px] font-black text-emerald-700 dark:text-emerald-400 underline cursor-pointer"
                >
                  {isHostSelectDropdownOpen ? tr('بستن جستجو', 'إغلاق', 'Close') : tr('انتخاب از شجره‌نامه', 'اختيار من الشجرة', 'Pick from Tree')}
                </button>
              </div>
              <input
                type="text"
                value={adminQuranSession.hostName}
                onChange={(e) => setAdminQuranSession({ ...adminQuranSession, hostName: e.target.value })}
                placeholder={tr('نام و شهرت میزبان...', 'اسم المضيف...', 'Host full name...')}
                className="w-full min-h-[44px] p-2.5 bg-slate-50 dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 rounded-xl font-bold text-slate-950 dark:text-white"
              />
              {isHostSelectDropdownOpen && (
                <div className="p-2.5 bg-emerald-50 dark:bg-slate-800 rounded-xl border border-emerald-300 dark:border-emerald-700 space-y-2 max-h-52 overflow-y-auto">
                  <input
                    type="text"
                    value={hostSearchQuery}
                    onChange={(e) => setHostSearchQuery(e.target.value)}
                    placeholder={tr('جستجوی نام یا پدر...', 'ابحث عن الاسم...', 'Search name...')}
                    className="w-full p-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg font-bold"
                  />
                  {membersList
                    .filter((m) => !hostSearchQuery.trim() || (!isFemaleMemberLocked(m, members, isPrivacyUnlocked) && matchesMemberLocalizedQuery(m, hostSearchQuery.trim(), members)))
                    .slice(0, 8)
                    .map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          onSelectHostFromTree(m);
                          setIsHostSelectDropdownOpen(false);
                        }}
                        className={`w-full ${isRtl ? 'text-right' : 'text-left'} p-2 hover:bg-emerald-100 dark:hover:bg-emerald-950 rounded-lg text-xs font-bold text-emerald-950 dark:text-emerald-200 cursor-pointer block truncate`}
                      >
                        {getQuranMemberOptionWithHonorific(m)}
                      </button>
                    ))}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="font-black text-emerald-950 dark:text-emerald-200 block">
                {tr('شماره تماس میزبان:', 'رقم هاتف المضيف:', 'Host Phone / WhatsApp:')}
              </label>
              <input
                type="text"
                dir="ltr"
                value={adminQuranSession.hostPhone || ''}
                onChange={(e) => setAdminQuranSession({ ...adminQuranSession, hostPhone: e.target.value })}
                placeholder="+989..."
                className="w-full min-h-[44px] p-2.5 bg-slate-50 dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 rounded-xl font-mono font-bold text-left text-slate-950 dark:text-white"
              />
            </div>

            <div className="space-y-1.5">
              <label className="font-black text-emerald-950 dark:text-emerald-200 block">
                {tr('مکان و نشانی محفل:', 'المكان وعنوان الجلسة:', 'Location & Address:')}
              </label>
              <input
                type="text"
                value={adminQuranSession.location}
                onChange={(e) => setAdminQuranSession({ ...adminQuranSession, location: e.target.value })}
                placeholder={tr('کاریان کهن، منزل...', 'كاريان العتيقة، منزل...', 'Karian, residence...')}
                className="w-full min-h-[44px] p-2.5 bg-slate-50 dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 rounded-xl font-bold text-slate-950 dark:text-white"
              />
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Schedule & Recitation */}
      {activeTab === 'schedule' && (
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            <div className="space-y-1.5">
              <label className="font-black text-emerald-950 dark:text-emerald-200 block">{tr('روز و تاریخ:', 'اليوم والتاريخ:', 'Day & Date:')}</label>
              <input
                type="text"
                value={adminQuranSession.dateStr}
                onChange={(e) => setAdminQuranSession({ ...adminQuranSession, dateStr: e.target.value })}
                placeholder={tr('پنجشنبه شب بعد از نماز عشاء', 'مساء الخميس بعد العشاء', 'Thursday night after Isha')}
                className="w-full min-h-[44px] p-2.5 bg-slate-50 dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 rounded-xl font-bold"
              />
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: tr('پنجشنبه', 'الخميس', 'Thursday'), full: tr('پنجشنبه این هفته - بعد از نماز عشاء', 'مساء الخميس - بعد صلاة العشاء', 'This Thursday - After Isha') },
                  { label: tr('جمعه شب', 'ليلة الجمعة', 'Friday Night'), full: tr('جمعه شب - بعد از نماز عشاء', 'ليلة الجمعة - بعد صلاة العشاء', 'Friday Night - After Isha') },
                ].map((q) => (
                  <button
                    key={q.label}
                    type="button"
                    onClick={() => setAdminQuranSession({ ...adminQuranSession, dateStr: q.full })}
                    className="text-[10.5px] px-2 py-1 rounded-lg bg-emerald-100 dark:bg-emerald-900/50 text-emerald-900 dark:text-emerald-200 font-bold cursor-pointer"
                  >
                    {q.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="font-black text-emerald-950 dark:text-emerald-200 block">{tr('ساعت برگزاری:', 'ساعة الانعقاد:', 'Time:')}</label>
              <input
                type="text"
                value={adminQuranSession.timeStr}
                onChange={(e) => setAdminQuranSession({ ...adminQuranSession, timeStr: e.target.value })}
                placeholder={tr('۲۰:۳۰ الی ۲۲:۰۰', '٢٠:٣٠ إلى ٢٢:٠٠', '20:30 to 22:00')}
                className="w-full min-h-[44px] p-2.5 bg-slate-50 dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 rounded-xl font-bold"
              />
            </div>

            <div className="space-y-1.5">
              <label className="font-black text-emerald-950 dark:text-emerald-200 block">{tr('شماره جلسه:', 'رقم الجلسة:', 'Session Number:')}</label>
              <input
                type="number"
                min={1}
                value={adminQuranSession.sessionNumber}
                onChange={(e) => setAdminQuranSession({ ...adminQuranSession, sessionNumber: parseInt(e.target.value, 10) || 1 })}
                className="w-full min-h-[44px] p-2.5 bg-slate-50 dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 rounded-xl font-mono font-black tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="font-black text-emerald-950 dark:text-emerald-200">{tr('صفحه شروع (عثمان طه):', 'صفحة البداية:', 'Start Page:')}</label>
                <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                  {tr('جزء', 'الجزء', 'Juz')} {toLocalizedDigits(adminQuranSession.currentJuz || 1)}
                </span>
              </div>
              <input
                type="number"
                min={1}
                max={604}
                value={adminQuranSession.startPage}
                onChange={(e) => onStartPageChange(parseInt(e.target.value, 10) || 1)}
                className="w-full min-h-[44px] p-2.5 bg-slate-50 dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 rounded-xl font-mono font-black tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <label className="font-black text-emerald-950 dark:text-emerald-200 block">{tr('صفحه پایان:', 'صفحة النهاية:', 'End Page:')}</label>
              <input
                type="number"
                min={1}
                max={604}
                value={adminQuranSession.endPage || adminQuranSession.startPage + 7}
                onChange={(e) =>
                  setAdminQuranSession({ ...adminQuranSession, endPage: parseInt(e.target.value, 10) || adminQuranSession.startPage + 7 })
                }
                className="w-full min-h-[44px] p-2.5 bg-slate-50 dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 rounded-xl font-mono font-black tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <label className="font-black text-emerald-950 dark:text-emerald-200 block">{tr('نام سوره:', 'اسم السورة:', 'Surah Name:')}</label>
              <input
                type="text"
                value={adminQuranSession.surahName || ''}
                onChange={(e) => setAdminQuranSession({ ...adminQuranSession, surahName: e.target.value })}
                className="w-full min-h-[44px] p-2.5 bg-slate-50 dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 rounded-xl font-bold"
              />
            </div>

            <div className="space-y-1.5">
              <label className="font-black text-emerald-950 dark:text-emerald-200 block">{tr('قاریان جلسه:', 'قراء الجلسة:', 'Reciters:')}</label>
              <input
                type="text"
                value={adminQuranSession.reciters || ''}
                onChange={(e) => setAdminQuranSession({ ...adminQuranSession, reciters: e.target.value })}
                className="w-full min-h-[44px] p-2.5 bg-slate-50 dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 rounded-xl font-bold"
              />
            </div>

            <div className="space-y-1.5 md:col-span-2">
              <label className="font-black text-emerald-950 dark:text-emerald-200 block">{tr('برنامه پذیرایی و توضیحات:', 'برنامج الضيافة:', 'Refreshments & Notes:')}</label>
              <input
                type="text"
                value={adminQuranSession.refreshmentsNote || ''}
                onChange={(e) => setAdminQuranSession({ ...adminQuranSession, refreshmentsNote: e.target.value })}
                className="w-full min-h-[44px] p-2.5 bg-slate-50 dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 rounded-xl font-bold"
              />
            </div>

            <div className="space-y-1.5 md:col-span-3">
              <div className="flex items-center justify-between">
                <label className="font-black text-emerald-950 dark:text-emerald-200">
                  {tr('گزارش و یادداشت پایان جلسه:', 'تقرير وملاحظات ختام الجلسة:', 'Closing Report & Prayer Notes:')}
                </label>
                {adminQuranSession.hostReportNotes && (
                  <button
                    type="button"
                    onClick={() => setAdminQuranSession({ ...adminQuranSession, hostReportNotes: '' })}
                    className="text-[11px] text-rose-600 font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{tr('پاک کردن', 'مسح', 'Clear')}</span>
                  </button>
                )}
              </div>
              <textarea
                rows={2}
                value={adminQuranSession.hostReportNotes || ''}
                onChange={(e) => setAdminQuranSession({ ...adminQuranSession, hostReportNotes: e.target.value })}
                className="w-full p-2.5 bg-slate-50 dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 rounded-xl font-bold"
              />
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Attendees Management */}
      {activeTab === 'attendees' && (
        <div className="space-y-3 text-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              {(
                [
                  { id: 'all', label: `${tr('همه', 'الكل', 'All')} (${toLocalizedDigits(participants.length)})` },
                  { id: 'confirmed', label: `${tr('تایید شده', 'مؤكد', 'Confirmed')} (${toLocalizedDigits(confirmedAttendeesCount)})` },
                  { id: 'pending', label: `${tr('در انتظار', 'منتظر', 'Pending')} (${toLocalizedDigits(pendingAttendeesCount)})` },
                  { id: 'rejected', label: `${tr('رد شده', 'مرفوض', 'Declined')} (${toLocalizedDigits(rejectedAttendeesCount)})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setAttendeeFilter(f.id)}
                  className={`min-h-[36px] px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                    attendeeFilter === f.id ? 'bg-emerald-600 text-white font-black' : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={onApproveAllAttendees}
                className="min-h-[38px] px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-black cursor-pointer"
              >
                {tr('تایید همه', 'تأكيد الكل', 'Approve All')}
              </button>
              <button
                type="button"
                onClick={() => onRejectPendingAttendees()}
                className="min-h-[38px] px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-black cursor-pointer"
              >
                {tr('رد در انتظارها', 'رفض المنتظرين', 'Decline Pending')}
              </button>
              <button
                type="button"
                onClick={() => setIsAddingAttendee(!isAddingAttendee)}
                className="min-h-[38px] px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-black cursor-pointer"
              >
                {isAddingAttendee ? tr('بستن فرم', 'إغلاق', 'Close Form') : tr('+ افزودن دستی', '+ إضافة يدوية', '+ Add Manually')}
              </button>
            </div>
          </div>

          {isAddingAttendee && (
            <form onSubmit={handleManualSubmit} className="p-3.5 bg-emerald-50 dark:bg-slate-800 rounded-xl border border-emerald-300 dark:border-emerald-700 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                <input
                  type="text"
                  value={newAttendeeName}
                  onChange={(e) => setNewAttendeeName(e.target.value)}
                  placeholder={tr('نام و نام خانوادگی...', 'الاسم واللقب...', 'Full Name...')}
                  required
                  className="min-h-[40px] p-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg font-bold"
                />
                <input
                  type="text"
                  value={newAttendeeFather}
                  onChange={(e) => setNewAttendeeFather(e.target.value)}
                  placeholder={tr('نام پدر (اختیاری)...', 'اسم الأب...', 'Father Name...')}
                  className="min-h-[40px] p-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg font-bold"
                />
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={newAttendeeGuests}
                  onChange={(e) => setNewAttendeeGuests(parseInt(e.target.value, 10) || 1)}
                  className="min-h-[40px] p-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg font-mono font-bold"
                />
                <input
                  type="text"
                  dir="ltr"
                  value={newAttendeePhone}
                  onChange={(e) => setNewAttendeePhone(e.target.value)}
                  placeholder={tr('تلفن (اختیاری)...', 'الهاتف...', 'Phone...')}
                  className="min-h-[40px] p-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg font-mono font-bold text-left"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1">
                  {[
                    { id: 'current', label: tr('همین هفته', 'هذا الأسبوع', 'This Week') },
                    { id: 'next_week', label: tr('هفته آینده', 'الأسبوع القادم', 'Next Week') },
                    { id: '2_weeks', label: tr('۲ هفته بعد', 'بعد أسبوعين', '2 Weeks') },
                  ].map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => setNewAttendeeTargetWeek(w.id)}
                      className={`px-2.5 py-1 rounded-lg font-bold border cursor-pointer ${
                        newAttendeeTargetWeek === w.id ? 'bg-emerald-700 text-white border-emerald-700' : 'bg-white dark:bg-slate-900 border-slate-300'
                      }`}
                    >
                      {w.label}
                    </button>
                  ))}
                </div>
                <button type="submit" className="min-h-[38px] px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-black cursor-pointer">
                  {tr('ثبت و تایید حضور', 'تسجيل وتأكيد', 'Add & Confirm')}
                </button>
              </div>
            </form>
          )}

          {participants.length === 0 ? (
            <div className="p-6 rounded-xl bg-slate-50 dark:bg-slate-800/50 text-center text-slate-500 font-bold border border-dashed border-slate-300 dark:border-slate-700">
              {tr('هنوز شخصی برای جلسه این هفته اعلام حضور نکرده است.', 'لم يسجل أحد حضوره لجلسة هذا الأسبوع بعد.', 'No attendees registered yet.')}
            </div>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {participants
                .filter((p) => {
                  const isConfirmed = p.status === 'confirmed' || (p.isConfirmed && p.status !== 'rejected');
                  const isRejected = p.status === 'rejected';
                  const isPending = !isConfirmed && !isRejected;
                  if (attendeeFilter === 'confirmed') return isConfirmed;
                  if (attendeeFilter === 'rejected') return isRejected;
                  if (attendeeFilter === 'pending') return isPending;
                  return true;
                })
                .map((p, idx) => {
                  const isConfirmed = p.status === 'confirmed' || (p.isConfirmed && p.status !== 'rejected');
                  const isRejected = p.status === 'rejected';
                  return (
                    <div
                      key={p.id || idx}
                      className={`p-3 rounded-xl border space-y-2 ${
                        isConfirmed
                          ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800'
                          : isRejected
                          ? 'bg-rose-50/40 dark:bg-rose-950/20 border-rose-200 dark:border-rose-800'
                          : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <div className="font-black text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
                            <span>{getQuranMemberHonorificLabel(p.name, p.memberId)}</span>
                            {p.guestCount > 1 && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-900 font-bold">
                                {toLocalizedDigits(p.guestCount)} {tr('نفر', 'أشخاص', 'guests')}
                              </span>
                            )}
                            <span className="text-[10.5px] font-bold text-slate-500">
                              <Calendar className="w-3 h-3 inline mx-0.5" />
                              {p.targetWeekLabel ? getLocalizedText(p.targetWeekLabel, language) : tr('همین هفته', 'هذا الأسبوع', 'This Week')}
                            </span>
                          </div>
                          {p.phone && <div className="font-mono text-[11px] text-slate-500 mt-0.5" dir="ltr">{p.phone}</div>}
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {!isConfirmed && (
                            <button
                              type="button"
                              onClick={() => onApproveAttendee(p.id)}
                              className="min-h-[34px] px-2.5 py-1 bg-emerald-600 text-white rounded-lg font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Check className="w-3 h-3" />
                              <span>{tr('تایید', 'تأكيد', 'Approve')}</span>
                            </button>
                          )}
                          {!isRejected && (
                            <button
                              type="button"
                              onClick={() => setRejectingAttendeeId(rejectingAttendeeId === p.id ? null : p.id)}
                              className="min-h-[34px] px-2.5 py-1 bg-rose-600 text-white rounded-lg font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                              <span>{tr('رد', 'رفض', 'Decline')}</span>
                            </button>
                          )}
                          {(isConfirmed || isRejected) && (
                            <button
                              type="button"
                              onClick={() => onResetAttendeeToPending(p.id)}
                              className="min-h-[34px] px-2 py-1 bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-lg font-bold cursor-pointer"
                            >
                              {tr('در انتظار', 'انتظار', 'Pending')}
                            </button>
                          )}
                          {confirmDeleteAttendeeId === p.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmDeleteAttendeeId(null);
                                  onRemoveAttendee(p.id);
                                }}
                                className="min-h-[34px] px-2 bg-rose-600 text-white rounded-lg font-black cursor-pointer"
                              >
                                {tr('حذف قطعی', 'حذف نهائي', 'Confirm')}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteAttendeeId(null)}
                                className="min-h-[34px] px-2 bg-white border border-slate-300 rounded-lg font-bold cursor-pointer"
                              >
                                {tr('لغو', 'إلغاء', 'Cancel')}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteAttendeeId(p.id)}
                              className="min-h-[34px] p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                      {rejectingAttendeeId === p.id && (
                        <div className="flex gap-1.5 pt-1">
                          <input
                            type="text"
                            value={attendeeRejectionInput}
                            onChange={(e) => setAttendeeRejectionInput(e.target.value)}
                            placeholder={tr('علت رد...', 'سبب الرفض...', 'Reason...')}
                            className="flex-1 p-1.5 bg-white dark:bg-slate-900 border border-rose-300 rounded-lg"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              onRejectAttendee(p.id, attendeeRejectionInput);
                              setRejectingAttendeeId(null);
                              setAttendeeRejectionInput('');
                            }}
                            className="px-3 py-1 bg-rose-600 text-white rounded-lg font-black cursor-pointer"
                          >
                            {tr('ثبت', 'تسجيل', 'Save')}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Volunteer Hosts */}
      {activeTab === 'volunteers' && (
        <div className="space-y-2.5 text-xs">
          {adminVolunteers.length === 0 ? (
            <div className="p-6 rounded-xl bg-slate-50 dark:bg-slate-800/50 text-center text-slate-500 font-bold border border-dashed border-slate-300 dark:border-slate-700">
              {tr('هنوز داوطلبی برای میزبانی ثبت‌نام نکرده است.', 'لم يسجل أي متطوع للاستضافة بعد.', 'No volunteer hosts signed up yet.')}
            </div>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {adminVolunteers.map((v) => (
                <div
                  key={v.id}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 space-y-2"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="font-black text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
                        <span>{getQuranMemberHonorificLabel(v.name, v.memberId)}</span>
                        <span className="text-[10.5px] font-normal text-slate-500">
                          {tr('تاریخ پیشنهادی:', 'التاريخ المقترح:', 'Suggested:')} {getLocalizedText(v.suggestedDate, language)}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-2 flex-wrap">
                        <span dir="ltr" className="font-mono">{v.phone}</span>
                        {v.location && <span>• {getLocalizedText(v.location, language)}</span>}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        onClick={() => onApproveVolunteerAsHost(v)}
                        className="min-h-[36px] px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-black cursor-pointer flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{tr('تایید و انتصاب میزبان', 'اعتماد كمضيف', 'Approve as Host')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setRejectingVolunteerId(rejectingVolunteerId === v.id ? null : v.id)}
                        className="min-h-[36px] px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold cursor-pointer"
                      >
                        {tr('رد', 'رفض', 'Decline')}
                      </button>
                      {confirmDeleteVolunteerId === v.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteVolunteerId(null);
                              onDeleteVolunteerHost(v);
                            }}
                            className="min-h-[34px] px-2 bg-rose-600 text-white rounded-lg font-black cursor-pointer"
                          >
                            {tr('حذف قطعی', 'حذف', 'Confirm')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteVolunteerId(null)}
                            className="min-h-[34px] px-2 bg-white border border-slate-300 rounded-lg font-bold cursor-pointer"
                          >
                            {tr('لغو', 'إلغاء', 'Cancel')}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteVolunteerId(v.id)}
                          className="min-h-[34px] p-1.5 text-slate-500 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {rejectingVolunteerId === v.id && (
                    <div className="flex gap-1.5 pt-1">
                      <input
                        type="text"
                        value={volunteerRejectionInput}
                        onChange={(e) => setVolunteerRejectionInput(e.target.value)}
                        placeholder={tr('علت رد درخواست...', 'سبب الرفض...', 'Enter reason...')}
                        className="flex-1 p-1.5 bg-white dark:bg-slate-900 border border-rose-300 rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          onRejectVolunteerHost(v, volunteerRejectionInput);
                          setRejectingVolunteerId(null);
                          setVolunteerRejectionInput('');
                        }}
                        className="px-3 py-1 bg-rose-600 text-white rounded-lg font-black cursor-pointer"
                      >
                        {tr('رد و حذف', 'رفض وحذف', 'Decline & Remove')}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {quranSaveStatus && (
        <div
          className={`p-3 rounded-xl text-xs font-black border ${
            quranSaveStatus.type === 'success'
              ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
              : 'bg-rose-100 text-rose-900 border-rose-300'
          }`}
        >
          {quranSaveStatus.text}
        </div>
      )}

      {/* Footer Save / Next Session Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-emerald-100 dark:border-emerald-900">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onSaveQuranAdminConfig()}
            className="min-h-[42px] px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black cursor-pointer flex items-center gap-1.5"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{tr('ذخیره تغییرات محفل قرآن', 'حفظ تعديلات حلقة القرآن', 'Save Quran Changes')}</span>
          </button>

          {confirmAdvanceQuranSession ? (
            <div className="flex items-center gap-2 bg-amber-50 border border-amber-300 rounded-xl px-2.5 py-1.5 text-xs">
              <span className="font-bold text-amber-950">{tr('انتقال به جلسه بعد (+۱)؟', 'الانتقال للجلسة التالية؟', 'Advance (+1)?')}</span>
              <button
                type="button"
                onClick={() => {
                  setConfirmAdvanceQuranSession(false);
                  onAdvanceToNextSession();
                }}
                className="px-2.5 py-1 bg-teal-700 text-white rounded-lg font-black cursor-pointer"
              >
                {tr('تایید', 'تأكيد', 'Confirm')}
              </button>
              <button
                type="button"
                onClick={() => setConfirmAdvanceQuranSession(false)}
                className="px-2.5 py-1 bg-white border border-slate-300 rounded-lg font-bold cursor-pointer"
              >
                {tr('انصراف', 'إلغاء', 'Cancel')}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmAdvanceQuranSession(true)}
              className="min-h-[42px] px-3 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-xl text-xs font-black cursor-pointer flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{tr('خاتمه جلسه و جلسه بعد (+۱)', 'إنهاء الجلسة والانتقال للتالية', 'Finish & Next Session (+1)')}</span>
            </button>
          )}
        </div>

        {onOpenWednesdayNoticePreview && (
          <button
            type="button"
            onClick={onOpenWednesdayNoticePreview}
            className="min-h-[42px] px-3 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 rounded-xl text-xs font-black cursor-pointer flex items-center gap-1.5"
          >
            <Bell className="w-3.5 h-3.5" />
            <span>{tr('پیش‌نمایش اعلان چهارشنبه', 'معاينة إشعار الأربعاء', 'Wednesday Notice')}</span>
          </button>
        )}
      </div>
    </div>
  );
}
