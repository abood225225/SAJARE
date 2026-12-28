/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import { triggerScopedPrint } from '../utils/printManager';
import {
  X,
  Calendar,
  MapPin,
  Users,
  Clock,
  Send,
  CheckCircle2,
  CheckCircle,
  XCircle,
  AlertCircle,
  Sparkles,
  Coffee,
  Camera,
  Award,
  Sliders,
  Check,
  Ban,
  Trash2,
  Plus,
  Search,
  Printer,
  RefreshCw,
  Phone,
  ShieldCheck,
  Info,
  CalendarDays,
  Building,
  UserCheck,
} from 'lucide-react';
import {
  FamilyMember,
  ReunionAttendee,
  ReunionSettings,
  AttendeeStatus,
  DEFAULT_REUNION_SETTINGS,
  DEFAULT_REUNION_ATTENDEES,
} from '../types';
import {
  subscribeToReunionSettings,
  subscribeToReunionAttendees,
  saveReunionSettingsToFirestore,
  saveReunionAttendeeToFirestore,
  approveAllPendingReunionAttendees,
  deleteReunionAttendeeFromFirestore,
} from '../firebase';
import { useLanguage } from '../utils/i18n';
import { formatLocalizedDigits, getLocalizedText } from '../utils/nameTransliteration';

interface FamilyReunionModalProps {
  isOpen: boolean;
  onClose: () => void;
  members: Record<string, FamilyMember>;
  initialTab?: 'hub' | 'settings';
  onTabChange?: (tab: 'hub' | 'settings') => void;
}

export default function FamilyReunionModal({
  isOpen,
  onClose,
  initialTab = 'hub',
  onTabChange,
}: FamilyReunionModalProps) {
  const { language, dir, isRtl, tr } = useLanguage();
  const fmtDigits = (val: string | number) => formatLocalizedDigits(val, language);
  const textAlign = isRtl ? 'text-right' : 'text-left';

  const formatCurrentDateForLocale = () => {
    const locale = language === 'ar' ? 'ar-SA-u-nu-arab' : language === 'en' ? 'en-US' : 'fa-IR';
    return new Intl.DateTimeFormat(locale, {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  };

  const localizeBranch = (branch: string) => {
    if (language === 'fa') return branch;
    const b = branch.trim();
    if (b === 'شاخه کاریان') return tr('شاخه کاریان', 'فرع كاريان', 'Karyan Branch');
    if (b === 'شاخه شیراز') return tr('شاخه شیراز', 'فرع شيراز', 'Shiraz Branch');
    if (b === 'شاخه لار و گراش') return tr('شاخه لار و گراش', 'فرع لار وكراش', 'Lar & Gerash Branch');
    if (b === 'شاخه بنادر و خلیج‌فارس') return tr('شاخه بنادر و خلیج‌فارس', 'فرع الموانئ والخليج العربي', 'Persian Gulf & Ports Branch');
    if (b === 'شاخه مشایخ و سایر') return tr('شاخه مشایخ و سایر', 'فرع المشايخ وفروع أخرى', 'Elders & Other Branches');
    return getLocalizedText(b, language);
  };

  const [activeTab, setActiveTab] = useState<'hub' | 'settings'>(initialTab);
  const [settingsSubTab, setSettingsSubTab] = useState<'schedule' | 'attendees'>('attendees');

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (isOpen) {
      onTabChange?.(activeTab);
    }
  }, [isOpen, activeTab, onTabChange]);

  // Shared Reunion Settings & Attendees synced via Firestore / Server Relay
  const [settings, setSettings] = useState<ReunionSettings>(DEFAULT_REUNION_SETTINGS);
  const [settingsDraft, setSettingsDraft] = useState<ReunionSettings>(DEFAULT_REUNION_SETTINGS);
  const [settingsSaveSuccess, setSettingsSaveSuccess] = useState(false);
  const [confirmResetSettings, setConfirmResetSettings] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [attendees, setAttendees] = useState<ReunionAttendee[]>(DEFAULT_REUNION_ATTENDEES);

  useEffect(() => {
    const unsubSettings = subscribeToReunionSettings((nextSettings) => {
      setSettings(nextSettings);
    });
    const unsubAttendees = subscribeToReunionAttendees((nextAttendees) => {
      setAttendees(nextAttendees);
    });
    return () => {
      unsubSettings();
      unsubAttendees();
    };
  }, []);

  // Localized display for default settings if unchanged from Persian defaults
  const displaySettings = useMemo(() => {
    const mapDefault = (val: string | undefined, defVal: string | undefined, arVal: string, enVal: string) => {
      if (!val) return '';
      if (language === 'fa') return val;
      if (defVal && val.trim() === defVal.trim()) {
        return language === 'ar' ? arVal : enVal;
      }
      return getLocalizedText(val, language);
    };
    return {
      title: mapDefault(
        settings.title,
        DEFAULT_REUNION_SETTINGS.title,
        'التجمع السنوي الكبير لعائلة الصديقي',
        'Annual Seddiqi Family Grand Reunion'
      ),
      subtitle: mapDefault(
        settings.subtitle,
        DEFAULT_REUNION_SETTINGS.subtitle,
        'اللقاء السنوي وصلة الرحم بين أبناء العمومة',
        'Annual Gathering of Kinship & Heritage'
      ),
      dateStr: mapDefault(
        settings.dateStr,
        DEFAULT_REUNION_SETTINGS.dateStr,
        '١٥ فروردين ١٤٠٥ - يوم كاريان التراثي',
        'April 4, 2026 • Karyan Heritage Day'
      ),
      timeStr: mapDefault(
        settings.timeStr,
        DEFAULT_REUNION_SETTINGS.timeStr,
        'من الساعة ٠٨:٣٠ صباحاً حتى ١٧:٠٠ مساءً',
        '08:30 AM – 05:00 PM'
      ),
      venueAddress: mapDefault(
        settings.venueAddress,
        DEFAULT_REUNION_SETTINGS.venueAddress,
        'المجمع الثقافي والتراثي بكاريان القديمة',
        'Karyan Cultural & Heritage Hall'
      ),
      registrationDeadline: mapDefault(
        settings.registrationDeadline,
        DEFAULT_REUNION_SETTINGS.registrationDeadline,
        '٢٥ اسفند ١٤٠٤',
        'March 16, 2026'
      ),
      announcementText: settings.announcementText
        ? mapDefault(
            settings.announcementText,
            DEFAULT_REUNION_SETTINGS.announcementText,
            'نرجو من جميع الأقارب الأعزاء تأكيد حضورهم وعدد المرافقين قبل انتهاء المهلة المحددة.',
            'Kindly confirm your attendance and guest count before the registration deadline.'
          )
        : '',
    };
  }, [settings, language]);

  // Countdown timer calculated dynamically from settings.targetIsoDate
  const [timeLeft, setTimeLeft] = useState(() => {
    const target = new Date(settings.targetIsoDate).getTime();
    const diff = target - Date.now();
    if (isNaN(diff) || diff <= 0) return { days: 0, hours: 0, minutes: 0, seconds: 0, isPassed: true };
    return {
      days: Math.floor(diff / (1000 * 60 * 60 * 24)),
      hours: Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60)),
      minutes: Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60)),
      seconds: Math.floor((diff % (1000 * 60)) / 1000),
      isPassed: false,
    };
  });

  useEffect(() => {
    const updateCountdown = () => {
      const target = new Date(settings.targetIsoDate).getTime();
      const diff = target - Date.now();
      if (isNaN(diff) || diff <= 0) {
        setTimeLeft({ days: 0, hours: 0, minutes: 0, seconds: 0, isPassed: true });
        return;
      }
      setTimeLeft({
        days: Math.floor(diff / (1000 * 60 * 60 * 24)),
        hours: Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60)),
        minutes: Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60)),
        seconds: Math.floor((diff % (1000 * 60)) / 1000),
        isPassed: false,
      });
    };

    updateCountdown();
    const timer = setInterval(updateCountdown, 1000);
    return () => clearInterval(timer);
  }, [settings.targetIsoDate]);

  useEffect(() => {
    setSettingsDraft(settings);
  }, [settings]);

  // Public RSVP Form State
  const [formData, setFormData] = useState({
    name: '',
    clanOrBranch: 'شاخه کاریان',
    guestCount: 2,
    contact: '',
    message: '',
  });
  const [isSubmitted, setIsSubmitted] = useState(false);

  // Attendees Search and Filter in Management Panel
  const [attendeeFilter, setAttendeeFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Rejection modal/reason state
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectionReasonInput, setRejectionReasonInput] = useState('');

  // Manual Attendee Add Form Toggle & State
  const [isAddingManual, setIsAddingManual] = useState(false);
  const [manualForm, setManualForm] = useState({
    name: '',
    clanOrBranch: 'شاخه کاریان',
    guestCount: 1,
    contact: '',
    message: '',
    status: 'approved' as AttendeeStatus,
  });

  // Save settings handler
  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    setSettings(settingsDraft);
    void saveReunionSettingsToFirestore(settingsDraft);
    setSettingsSaveSuccess(true);
    setTimeout(() => setSettingsSaveSuccess(false), 3000);
  };

  // Reset settings handler (two-step inline confirmation, no window.confirm)
  const handleResetSettings = () => {
    if (!confirmResetSettings) {
      setConfirmResetSettings(true);
      setTimeout(() => setConfirmResetSettings(false), 4000);
      return;
    }
    setConfirmResetSettings(false);
    setSettings(DEFAULT_REUNION_SETTINGS);
    setSettingsDraft(DEFAULT_REUNION_SETTINGS);
    void saveReunionSettingsToFirestore(DEFAULT_REUNION_SETTINGS);
  };

  // Public RSVP submission handler
  const handleRSVP = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) return;

    const newAttendee: ReunionAttendee = {
      id: `att_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      name: formData.name.trim(),
      clanOrBranch: formData.clanOrBranch,
      guestCount: Number(formData.guestCount) || 1,
      contact: formData.contact.trim(),
      message: formData.message.trim(),
      registeredAt: formatCurrentDateForLocale(),
      status: 'pending',
    };

    const updated = [newAttendee, ...attendees];
    setAttendees(updated);
    void saveReunionAttendeeToFirestore(newAttendee);

    setIsSubmitted(true);
    setFormData({
      name: '',
      clanOrBranch: 'شاخه کاریان',
      guestCount: 2,
      contact: '',
      message: '',
    });
  };

  // Attendee Status Actions
  const handleUpdateStatus = (id: string, newStatus: AttendeeStatus, reason?: string) => {
    let targetUpdated: ReunionAttendee | null = null;
    const updated = attendees.map((att) => {
      if (att.id === id) {
        targetUpdated = {
          ...att,
          status: newStatus,
          rejectionReason: newStatus === 'rejected' ? reason || att.rejectionReason : undefined,
        };
        return targetUpdated;
      }
      return att;
    });

    setAttendees(updated);
    if (targetUpdated) {
      void saveReunionAttendeeToFirestore(targetUpdated);
    }

    if (rejectingId === id) {
      setRejectingId(null);
      setRejectionReasonInput('');
    }
  };

  // Approve all pending attendees at once
  const handleApproveAllPending = () => {
    const updated = attendees.map((att) =>
      att.status === 'pending' ? { ...att, status: 'approved' as AttendeeStatus } : att
    );
    setAttendees(updated);
    void approveAllPendingReunionAttendees(attendees);
  };

  // Delete an attendee (inline two-click confirm)
  const handleDeleteAttendee = (id: string) => {
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id);
      setTimeout(() => setConfirmDeleteId((prev) => (prev === id ? null : prev)), 4000);
      return;
    }
    setConfirmDeleteId(null);
    const updated = attendees.filter((a) => a.id !== id);
    setAttendees(updated);
    void deleteReunionAttendeeFromFirestore(id);
  };

  // Add manual attendee by admin
  const handleAddManualAttendee = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualForm.name.trim()) return;

    const newAttendee: ReunionAttendee = {
      id: `att_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      name: manualForm.name.trim(),
      clanOrBranch: manualForm.clanOrBranch,
      guestCount: Number(manualForm.guestCount) || 1,
      contact: manualForm.contact.trim(),
      message: manualForm.message.trim(),
      registeredAt: formatCurrentDateForLocale(),
      status: manualForm.status,
    };

    const updated = [newAttendee, ...attendees];
    setAttendees(updated);
    void saveReunionAttendeeToFirestore(newAttendee);

    setIsAddingManual(false);
    setManualForm({
      name: '',
      clanOrBranch: 'شاخه کاریان',
      guestCount: 1,
      contact: '',
      message: '',
      status: 'approved',
    });
  };

  // Printing check-in roster
  const handlePrintRoster = () => {
    triggerScopedPrint('reunion-roster', { size: 'A4 portrait', margin: '10mm' }, 180);
  };

  // Stats Calculations
  const stats = useMemo(() => {
    const total = attendees.length;
    const pending = attendees.filter((a) => a.status === 'pending');
    const approved = attendees.filter((a) => a.status === 'approved');
    const rejected = attendees.filter((a) => a.status === 'rejected');

    const totalApprovedGuests = approved.reduce((sum, a) => sum + (Number(a.guestCount) || 1), 0);
    const totalRequestedGuests = attendees.reduce((sum, a) => sum + (Number(a.guestCount) || 1), 0);
    const capacity = settings.maxCapacity || 450;
    const remainingCapacity = Math.max(0, capacity - totalApprovedGuests);
    const fillPercentage = Math.min(100, Math.round((totalApprovedGuests / capacity) * 100));

    return {
      total,
      pendingCount: pending.length,
      approvedCount: approved.length,
      rejectedCount: rejected.length,
      totalApprovedGuests,
      totalRequestedGuests,
      remainingCapacity,
      fillPercentage,
      approvedList: approved,
    };
  }, [attendees, settings.maxCapacity]);

  // Filtered attendees for management view
  const filteredAttendees = useMemo(() => {
    return attendees.filter((att) => {
      if (attendeeFilter !== 'all' && att.status !== attendeeFilter) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchName =
          att.name.toLowerCase().includes(q) ||
          getLocalizedText(att.name, language).toLowerCase().includes(q);
        const matchBranch =
          att.clanOrBranch.toLowerCase().includes(q) ||
          localizeBranch(att.clanOrBranch).toLowerCase().includes(q);
        const matchContact = att.contact?.toLowerCase().includes(q);
        const matchMsg = att.message?.toLowerCase().includes(q);
        return matchName || matchBranch || matchContact || matchMsg;
      }
      return true;
    });
  }, [attendees, attendeeFilter, searchQuery, language]);

  if (!isOpen) return null;

  return (
    <div
      dir={dir}
      className={`fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-xs ${textAlign} animate-in fade-in duration-200`}
      id="modal-family-reunion"
      onClick={onClose}
    >
      {/* Main Modal Container */}
      <div
        id="reunion-modal-dialog"
        className="print-hide bg-white dark:bg-slate-900 rounded-3xl shadow-2xl max-w-4xl w-full border border-natural-border dark:border-slate-800 flex flex-col overflow-hidden max-h-[94vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="p-4 sm:p-5 border-b border-natural-border/70 dark:border-slate-800 flex items-center justify-between shrink-0 bg-natural-footer/40 dark:bg-slate-800/40">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 flex items-center justify-center font-black shadow-xs">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-black text-natural-dark dark:text-white flex flex-wrap items-center gap-2">
                <span>
                  {tr(
                    'سامانه گردهمایی سالانه و همایش فامیل',
                    'منصة التجمع السنوي ومؤتمر العائلة',
                    'Annual Family Reunion & RSVP Portal'
                  )}
                </span>
                <span className="text-[10px] bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold px-2.5 py-0.5 rounded-full border border-emerald-300/60 dark:border-emerald-700">
                  {tr('کاریان کهن', 'كاريان التراثية', 'Historic Karyan')}
                </span>
                {stats.pendingCount > 0 && (
                  <span className="text-[10px] bg-amber-500 text-white font-black px-2 py-0.5 rounded-full animate-pulse shadow-xs">
                    {fmtDigits(stats.pendingCount)}{' '}
                    {tr('در انتظار تأیید', 'بانتظار الاعتماد', 'pending review')}
                  </span>
                )}
              </h3>
              <p className="text-[11px] text-natural-sub dark:text-slate-400 mt-0.5">
                {tr(
                  'مدیریت تاریخ و زمان‌بندی همایش، ثبت‌نام اعضا، و تأیید یا رد متقاضیان حضور',
                  'إدارة مواعيد اللقاء، تسجيل أفراد العائلة، واعتماد طلبات الحضور',
                  'Manage event schedule, family registrations, and attendance approvals'
                )}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 text-natural-sub hover:text-natural-dark dark:hover:text-white hover:bg-natural-footer/80 dark:hover:bg-slate-800 rounded-xl transition-all cursor-pointer"
            id="btn-close-reunion-modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Primary Tabs Navigation (Hub vs Settings/Management) */}
        <div className="px-4 py-2.5 border-b border-natural-border/60 dark:border-slate-800 flex items-center justify-between gap-3 bg-white dark:bg-slate-900 shrink-0">
          <div className="flex items-center p-1 bg-natural-footer/70 dark:bg-slate-800 rounded-xl border border-natural-border/60 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setActiveTab('hub')}
              className={`px-4 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer flex items-center gap-2 ${
                activeTab === 'hub'
                  ? 'bg-white dark:bg-slate-700 text-emerald-800 dark:text-emerald-300 shadow-xs'
                  : 'text-natural-sub dark:text-slate-400 hover:text-natural-dark'
              }`}
              id="btn-tab-reunion-hub"
            >
              <Users className="w-3.5 h-3.5 text-emerald-600" />
              <span>{tr('صفحه اصلی و ثبت‌نام همایش', 'الرئيسية والتسجيل', 'Event Hub & RSVP')}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className={`px-4 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer flex items-center gap-2 relative ${
                activeTab === 'settings'
                  ? 'bg-white dark:bg-slate-700 text-primary shadow-xs'
                  : 'text-natural-sub dark:text-slate-400 hover:text-natural-dark'
              }`}
              id="btn-tab-reunion-settings"
            >
              <Sliders className="w-3.5 h-3.5 text-primary" />
              <span>{tr('تنظیمات و مدیریت همایش', 'إعدادات وإدارة الملتقى', 'Settings & Roster Management')}</span>
              {stats.pendingCount > 0 && (
                <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping absolute -top-0.5 -right-0.5" />
              )}
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="hidden sm:flex items-center gap-1 text-[11px] text-natural-sub dark:text-slate-400">
              <CalendarDays className="w-3.5 h-3.5 text-amber-600" />
              <span>{tr('تاریخ همایش:', 'تاريخ اللقاء:', 'Event Date:')}</span>
              <strong className="text-natural-dark dark:text-white font-bold">{displaySettings.dateStr}</strong>
            </span>
          </div>
        </div>

        {/* Tab Content Area */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-6 bg-natural-footer/20 dark:bg-slate-950">
          {/* TAB 1: PUBLIC HUB & RSVP VIEW */}
          {activeTab === 'hub' && (
            <div className="space-y-6">
              {/* Hero Banner & Live Countdown */}
              <div className="relative rounded-3xl p-5 sm:p-7 bg-gradient-to-br from-primary via-emerald-800 to-emerald-950 text-white shadow-xl overflow-hidden">
                <div className="relative z-10 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-amber-300 flex items-center gap-1.5 bg-black/25 px-3 py-1 rounded-full border border-amber-300/30">
                      <Sparkles className="w-4 h-4" />
                      <span>
                        {displaySettings.subtitle ||
                          tr('همایش سالیانه دیدار خویشاوندان', 'الملتقى السنوي للأقارب', 'Annual Family Gathering')}
                      </span>
                    </span>

                    <span
                      className={`text-[10px] font-black px-2.5 py-1 rounded-full border ${
                        settings.isRegistrationOpen
                          ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40'
                          : 'bg-rose-500/20 text-rose-200 border-rose-400/40'
                      }`}
                    >
                      {settings.isRegistrationOpen
                        ? tr('✓ پذیرش ثبت‌نام فعال است', '✓ التسجيل متاح حالياً', '✓ Registration Open')
                        : tr('✕ مهلت ثبت‌نام خاتمه یافته', '✕ انتهت فترة التسجيل', '✕ Registration Closed')}
                    </span>
                  </div>

                  <h2 className="text-lg sm:text-2xl font-black font-display leading-tight">
                    {displaySettings.title}
                  </h2>

                  {/* Location & Time Specs */}
                  <div className="flex flex-wrap items-center gap-4 text-xs text-emerald-100 font-bold pt-1">
                    <span className="flex items-center gap-1.5 bg-black/20 px-2.5 py-1 rounded-xl">
                      <Calendar className="w-4 h-4 text-amber-300 shrink-0" />
                      <span>{displaySettings.dateStr}</span>
                    </span>
                    <span className="flex items-center gap-1.5 bg-black/20 px-2.5 py-1 rounded-xl">
                      <Clock className="w-4 h-4 text-amber-300 shrink-0" />
                      <span>{displaySettings.timeStr}</span>
                    </span>
                    <span className="flex items-center gap-1.5 bg-black/20 px-2.5 py-1 rounded-xl">
                      <MapPin className="w-4 h-4 text-amber-300 shrink-0" />
                      <span>{displaySettings.venueAddress}</span>
                    </span>
                  </div>

                  {/* Countdown Numbers */}
                  <div className="pt-3.5 border-t border-emerald-700/60">
                    <div className="flex items-center justify-between text-[11px] text-emerald-200 mb-2 font-bold">
                      <span className="flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-amber-300" />
                        <span>
                          {tr(
                            'زمان باقیمانده تا موعد همایش بزرگ:',
                            'الوقت المتبقي على موعد التجمع:',
                            'Countdown to the Reunion:'
                          )}
                        </span>
                      </span>
                      {displaySettings.registrationDeadline && (
                        <span className="text-amber-200 text-[10px]">
                          {tr('آخرین مهلت ثبت‌نام:', 'آخر موعد للتسجيل:', 'Deadline:')}{' '}
                          {displaySettings.registrationDeadline}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-4 gap-2 max-w-sm text-center">
                      <div className="bg-black/35 backdrop-blur-xs p-2 sm:p-2.5 rounded-2xl border border-white/10">
                        <span className="text-xl sm:text-2xl font-black block font-mono">
                          {fmtDigits(timeLeft.days)}
                        </span>
                        <span className="text-[9.5px] text-emerald-200 font-bold">{tr('روز', 'يوم', 'Days')}</span>
                      </div>
                      <div className="bg-black/35 backdrop-blur-xs p-2 sm:p-2.5 rounded-2xl border border-white/10">
                        <span className="text-xl sm:text-2xl font-black block font-mono">
                          {fmtDigits(timeLeft.hours)}
                        </span>
                        <span className="text-[9.5px] text-emerald-200 font-bold">{tr('ساعت', 'ساعة', 'Hours')}</span>
                      </div>
                      <div className="bg-black/35 backdrop-blur-xs p-2 sm:p-2.5 rounded-2xl border border-white/10">
                        <span className="text-xl sm:text-2xl font-black block font-mono">
                          {fmtDigits(timeLeft.minutes)}
                        </span>
                        <span className="text-[9.5px] text-emerald-200 font-bold">{tr('دقیقه', 'دقيقة', 'Min')}</span>
                      </div>
                      <div className="bg-black/35 backdrop-blur-xs p-2 sm:p-2.5 rounded-2xl border border-white/10">
                        <span className="text-xl sm:text-2xl font-black block font-mono text-amber-300">
                          {fmtDigits(timeLeft.seconds)}
                        </span>
                        <span className="text-[9.5px] text-emerald-200 font-bold">{tr('ثانیه', 'ثانية', 'Sec')}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Announcement Bar if set */}
              {displaySettings.announcementText && (
                <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300/80 dark:border-amber-800 text-xs flex items-start gap-2.5 text-amber-900 dark:text-amber-200">
                  <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <div className="leading-relaxed">
                    <strong className="font-bold block mb-0.5">
                      {tr('پیام ستاد برگزاری همایش:', 'رسالة اللجنة المنظمة:', 'Organizing Committee Notice:')}
                    </strong>
                    <span>{displaySettings.announcementText}</span>
                  </div>
                </div>
              )}

              {/* Capacity Progress Bar */}
              <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-natural-border dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold flex-wrap gap-1">
                  <span className="text-natural-dark dark:text-white flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-primary" />
                    <span>
                      {tr(
                        'ظرفیت پذیرش همایش و وضعیت صندلی‌ها',
                        'سعة القاعة وحالة المقاعد',
                        'Venue Capacity & Seat Availability'
                      )}
                    </span>
                  </span>
                  <span className="text-natural-sub dark:text-slate-400">
                    <strong className="text-primary font-black">
                      {fmtDigits(stats.totalApprovedGuests)} {tr('نفر تأیید شده', 'مؤكد الحضور', 'confirmed')}
                    </strong>{' '}
                    {tr('از', 'من', 'of')} {fmtDigits(settings.maxCapacity)}{' '}
                    {tr('ظرفیت مجتمع', 'مقعد', 'seats')} ({fmtDigits(stats.fillPercentage)}
                    {language === 'en' ? '% full' : '٪ تکمیل'})
                  </span>
                </div>
                <div className="w-full h-2.5 bg-natural-footer dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-emerald-500 to-primary rounded-full transition-all duration-500"
                    style={{ width: `${stats.fillPercentage}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[10px] text-natural-sub dark:text-slate-400">
                  <span>
                    {tr('صندلی‌های باقیمانده برای پذیرش:', 'المقاعد المتبقية:', 'Remaining seats:')}{' '}
                    {fmtDigits(stats.remainingCapacity)}
                  </span>
                  <span>
                    {tr('تعداد کل درخواست‌ها (شامل در انتظار):', 'إجمالي الطلبات (شاملاً قيد المراجعة):', 'Total requested (incl. pending):')}{' '}
                    {fmtDigits(stats.totalRequestedGuests)} {tr('نفر', 'شخص', 'guests')}
                  </span>
                </div>
              </div>

              {/* Program Schedule & Agenda */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-natural-border/70 dark:border-slate-800 space-y-1">
                  <span className="text-[10px] text-primary font-bold">
                    {tr('بخش اول • صبحگاه', 'الفترة الأولى • الصباح', 'Part 1 • Morning')}
                  </span>
                  <h4 className="text-xs font-black text-natural-dark dark:text-white flex items-center gap-1.5">
                    <Coffee className="w-3.5 h-3.5 text-amber-600" />
                    {tr('استقبال و پذیرایی سنتی', 'الاستقبال والضيافة التقليدية', 'Welcome & Traditional Refreshments')}
                  </h4>
                  <p className="text-[10.5px] text-natural-sub dark:text-slate-400 leading-relaxed">
                    {tr(
                      'ورود خویشاوندان از سراسر کشور، پذیرایی با چای و شیرینی سنتی لارستان و گپ‌وگفت خودمانی.',
                      'استقبال الأقارب من مختلف المناطق، وتقديم الشاي والضيافة الشعبية في أجواء ودية.',
                      'Greeting relatives arriving from across regions with traditional tea, local sweets, and warm conversation.'
                    )}
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-natural-border/70 dark:border-slate-800 space-y-1">
                  <span className="text-[10px] text-primary font-bold">
                    {tr('بخش دوم • نیمروز', 'الفترة الثانية • الظهيرة', 'Part 2 • Midday')}
                  </span>
                  <h4 className="text-xs font-black text-natural-dark dark:text-white flex items-center gap-1.5">
                    <Award className="w-3.5 h-3.5 text-primary" />
                    {tr('مرور شجره‌نامه و تجلیل', 'استعراض الشجرة والتكريم', 'Tree Unveiling & Honors')}
                  </h4>
                  <p className="text-[10.5px] text-natural-sub dark:text-slate-400 leading-relaxed">
                    {tr(
                      'رونمایی از نسخه جدید شجره‌نامه، خاطره‌گویی ریش‌سفیدان کاریان و تقدیر از افتخارآفرینان جوان خاندان.',
                      'عرض الإصدار المحدّث لشجرة العائلة، وذكريات كبار السن في كاريان وتكريم المبدعين الشباب.',
                      'Presenting updated lineage records, elder storytelling from Karyan, and honoring young achievers.'
                    )}
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-natural-border/70 dark:border-slate-800 space-y-1">
                  <span className="text-[10px] text-primary font-bold">
                    {tr('بخش سوم • عصرگاه', 'الفترة الثالثة • العصر', 'Part 3 • Afternoon')}
                  </span>
                  <h4 className="text-xs font-black text-natural-dark dark:text-white flex items-center gap-1.5">
                    <Camera className="w-3.5 h-3.5 text-emerald-600" />
                    {tr('عکس یادگاری جمعی', 'الصورة التذكارية الجماعية', 'Group Memorial Photo')}
                  </h4>
                  <p className="text-[10.5px] text-natural-sub dark:text-slate-400 leading-relaxed">
                    {tr(
                      'ثبت عکس باشکوه خانوادگی، اهدای یادبود خاندان و اقامه نماز جماعت در مسجد کهن کاریان.',
                      'التقاط الصورة الجماعية العائلية وتوزيع التذكارات وأداء الصلاة جماعة في المسجد العتيق.',
                      'Grand family group portrait, heritage keepsake distribution, and congregational prayer in Historic Karyan Mosque.'
                    )}
                  </p>
                </div>
              </div>

              {/* Public RSVP Form or Closed Notice */}
              <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-natural-border/80 dark:border-slate-800 shadow-xs">
                <h4 className="text-xs sm:text-sm font-black text-natural-dark dark:text-white mb-1 flex items-center gap-2">
                  <Users className="w-4 h-4 text-primary" />
                  <span>
                    {tr(
                      'اعلام آمادگی و ثبت‌نام جهت حضور در گردهمایی',
                      'تأكيد الحضور والتسجيل في التجمع',
                      'RSVP & Attendance Registration'
                    )}
                  </span>
                </h4>
                <p className="text-[11px] text-natural-sub dark:text-slate-400 mb-4">
                  {tr(
                    'لطفاً جهت هماهنگی پذیرایی و صدور کارت ورود، مشخصات خود و همراهان را وارد نمایید.',
                    'يرجى إدخال بياناتك وعدد المرافقين لتنسيق الضيافة وإصدار بطاقة الدخول.',
                    'Please enter your details and guest count for hospitality coordination and entry passes.'
                  )}
                </p>

                {!settings.isRegistrationOpen ? (
                  <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 text-center space-y-2">
                    <AlertCircle className="w-8 h-8 text-amber-600 mx-auto" />
                    <h5 className="text-xs font-black text-amber-900 dark:text-amber-200">
                      {tr(
                        'مهلت ثبت‌نام برای این دوره تکمیل گردیده است',
                        'اكتمل العدد وأُغلق التسجيل لهذه الدورة',
                        'Registration for this reunion is now closed'
                      )}
                    </h5>
                    <p className="text-[11px] text-amber-800 dark:text-amber-300">
                      {tr(
                        'جهت هماهنگی‌های ضروری یا دریافت کارت ورود ویژه، با ستاد برگزاری در تماس باشید.',
                        'للتنسيق الضروري أو بطاقات الدخول الخاصة، يرجى التواصل مع اللجنة المنظمة.',
                        'For special arrangements, please contact the organizing committee.'
                      )}
                    </p>
                  </div>
                ) : isSubmitted ? (
                  <div className="p-5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 text-center space-y-2.5">
                    <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
                    <h5 className="text-sm font-black text-emerald-900 dark:text-emerald-200">
                      {tr(
                        'درخواست حضور شما با موفقیت دریافت گردید!',
                        'تم استلام طلب حضورك بنجاح!',
                        'Your RSVP request has been received!'
                      )}
                    </h5>
                    <p className="text-xs text-emerald-800 dark:text-emerald-300 max-w-md mx-auto leading-relaxed">
                      {tr(
                        'مشخصات شما در فهرست بررسی ستاد ثبت شد. پس از تأیید نهایی، نام شما در فهرست حاضرین قطعی قرار خواهد گرفت.',
                        'تم تسجيل بياناتك للمراجعة. بعد الاعتماد النهائي سيظهر اسمك ضمن قائمة الحضور المؤكد.',
                        'Your registration is queued for committee confirmation. Once approved, your name will appear on the confirmed roster.'
                      )}
                    </p>
                    <button
                      type="button"
                      onClick={() => setIsSubmitted(false)}
                      className="text-xs font-bold text-emerald-800 dark:text-emerald-300 underline mt-2 cursor-pointer"
                    >
                      {tr('ثبت‌نام شخص یا خانواده دیگر', 'تسجيل شخص أو عائلة أخرى', 'Register Another Person or Family')}
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleRSVP} className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="block text-[11px] font-bold text-natural-sub dark:text-slate-400 mb-1">
                        {tr('نام و نام خانوادگی سرپرست:', 'الاسم الكامل للمسجل:', 'Primary Guest Full Name:')}
                      </label>
                      <input
                        type="text"
                        required
                        value={formData.name}
                        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                        placeholder={tr('مثلاً: عبدالخالق صدیقی', 'مثلاً: عبد الخالق الصديقي', 'e.g. Abdalkhaleq Seddiqi')}
                        className="w-full p-2.5 rounded-xl bg-natural-footer/30 dark:bg-slate-800 border border-natural-border dark:border-slate-700 text-natural-dark dark:text-white font-bold outline-none focus:ring-2 focus:ring-primary/20"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-natural-sub dark:text-slate-400 mb-1">
                        {tr('شاخه یا دیار محل سکونت:', 'الفرع أو منطقة الإقامة:', 'Branch / Region:')}
                      </label>
                      <select
                        value={formData.clanOrBranch}
                        onChange={(e) => setFormData({ ...formData, clanOrBranch: e.target.value })}
                        className="w-full p-2.5 rounded-xl bg-natural-footer/30 dark:bg-slate-800 border border-natural-border dark:border-slate-700 text-natural-dark dark:text-white font-bold outline-none cursor-pointer"
                      >
                        <option value="شاخه کاریان">{tr('ساکن کاریان کهن', 'مقيم في كاريان', 'Karyan Resident')}</option>
                        <option value="شاخه شیراز">{tr('شاخه ساکن شیراز', 'فرع شيراز', 'Shiraz Branch')}</option>
                        <option value="شاخه لار و گراش">{tr('شاخه لارستان، گراش و اوز', 'فرع لارستان وكراش وأوز', 'Larestan, Gerash & Evaz Branch')}</option>
                        <option value="شاخه بنادر و خلیج‌فارس">{tr('شاخه بنادر و کشورهای خلیج‌فارس', 'فرع الموانئ والخليج', 'Gulf & Coastal Branch')}</option>
                        <option value="شاخه مشایخ و سایر">{tr('سایر شاخه‌های فامیل', 'فروع العائلة الأخرى', 'Other Family Branches')}</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-natural-sub dark:text-slate-400 mb-1">
                        {tr('تعداد کل افراد همراه:', 'إجمالي عدد الأفراد:', 'Total Guests (including you):')}
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="15"
                        value={formData.guestCount}
                        onChange={(e) => setFormData({ ...formData, guestCount: Number(e.target.value) })}
                        className="w-full p-2.5 rounded-xl bg-natural-footer/30 dark:bg-slate-800 border border-natural-border dark:border-slate-700 text-natural-dark dark:text-white font-bold outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-natural-sub dark:text-slate-400 mb-1">
                        {tr('شماره همراه / واتساپ:', 'رقم الجوال / واتساب:', 'Mobile / WhatsApp:')}
                      </label>
                      <input
                        type="text"
                        value={formData.contact}
                        onChange={(e) => setFormData({ ...formData, contact: e.target.value })}
                        placeholder={tr('۰۹۱۲۰۰۰۰۰۰۰', '0097150000000', '+971 50 000 0000')}
                        className="w-full p-2.5 rounded-xl bg-natural-footer/30 dark:bg-slate-800 border border-natural-border dark:border-slate-700 text-natural-dark dark:text-white font-bold outline-none"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-bold text-natural-sub dark:text-slate-400 mb-1">
                        {tr(
                          'پیام، نکته یا پیشنهاد برای همایش (اختیاری):',
                          'رسالة أو ملاحظة أو اقتراح للملتقى (اختياري):',
                          'Note or Suggestion for the Reunion (Optional):'
                        )}
                      </label>
                      <input
                        type="text"
                        value={formData.message}
                        onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                        placeholder={tr(
                          'خاطره، پیشنهاد یا درخواستی اگر دارید مرقوم فرمایید...',
                          'شاركنا أي مقترح أو تهنئة أو ملاحظة...',
                          'Any special requests, memories, or suggestions...'
                        )}
                        className="w-full p-2.5 rounded-xl bg-natural-footer/30 dark:bg-slate-800 border border-natural-border dark:border-slate-700 text-natural-dark dark:text-white font-bold outline-none"
                      />
                    </div>

                    <div className="sm:col-span-2 flex items-center justify-between pt-2 flex-wrap gap-2">
                      <span className="text-[10px] text-natural-sub dark:text-slate-400">
                        {tr(
                          '* اطلاعات شما پس از ارسال توسط ستاد همایش بررسی و تأیید می‌گردد.',
                          '* ستتم مراجعة واعتماد بياناتك من قبل اللجنة المنظمة.',
                          '* Your registration will be reviewed and confirmed by the committee.'
                        )}
                      </span>
                      <button
                        type="submit"
                        className="px-5 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-2 shadow-sm"
                      >
                        <Send className="w-4 h-4" />
                        <span>{tr('ارسال و ثبت درخواست حضور', 'إرسال وتأكيد الحضور', 'Submit RSVP')}</span>
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {/* Public Approved Attendees List */}
              <div className="space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <h4 className="text-xs font-black text-natural-dark dark:text-white flex items-center gap-1.5">
                    <CheckCircle className="w-4 h-4 text-emerald-600" />
                    <span>
                      {tr('خانواده‌های تایید شده برای حضور', 'العائلات المؤكد حضورها', 'Confirmed Families')} (
                      {fmtDigits(stats.approvedCount)} {tr('خانواده', 'عائلة', 'families')},{' '}
                      {tr('مجموعاً', 'إجمالي', 'total')} {fmtDigits(stats.totalApprovedGuests)}{' '}
                      {tr('نفر', 'شخص', 'guests')})
                    </span>
                  </h4>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('settings');
                      setSettingsSubTab('attendees');
                    }}
                    className="text-[11px] text-primary hover:underline font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Sliders className="w-3.5 h-3.5" />
                    <span>{tr('ورود به پنل مدیریت و تایید/رد', 'دخول لوحة الإدارة والاعتماد', 'Manage & Approve Roster')}</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
                  {stats.approvedList.map((a) => (
                    <div
                      key={a.id}
                      className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-natural-border/70 dark:border-slate-800 text-xs flex items-center justify-between shadow-2xs"
                    >
                      <div className="space-y-0.5 min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="font-black text-natural-dark dark:text-white truncate">
                            {getLocalizedText(a.name, language)}
                          </span>
                          <span className="text-[9px] bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 px-1.5 py-0.2 rounded-full font-bold">
                            {tr('تأیید شد', 'مؤكد', 'Confirmed')}
                          </span>
                        </div>
                        <span className="text-[10px] text-natural-sub dark:text-slate-400 block">
                          {localizeBranch(a.clanOrBranch)} • {tr('همراهان:', 'المرافقون:', 'Guests:')}{' '}
                          {fmtDigits(a.guestCount)} {tr('نفر', 'أفراد', 'people')}
                        </span>
                      </div>
                      {a.message && (
                        <span
                          className="text-[9.5px] text-emerald-700 dark:text-emerald-400 italic max-w-[130px] truncate shrink-0"
                          title={getLocalizedText(a.message, language)}
                        >
                          «{getLocalizedText(a.message, language)}»
                        </span>
                      )}
                    </div>
                  ))}
                  {stats.approvedList.length === 0 && (
                    <div className="col-span-2 text-center py-6 text-xs text-natural-sub">
                      {tr(
                        'هنوز شخصی در وضعیت تایید نهایی قرار نگرفته است.',
                        'لا يوجد حضور معتمد نهائياً حتى الآن.',
                        'No confirmed attendees yet.'
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: SETTINGS & MANAGEMENT PANEL */}
          {activeTab === 'settings' && (
            <div className="space-y-6">
              {/* Settings Sub-Tab Navigation */}
              <div className="flex items-center justify-between border-b border-natural-border/60 dark:border-slate-800 pb-3 flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSettingsSubTab('attendees')}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 ${
                      settingsSubTab === 'attendees'
                        ? 'bg-primary text-white shadow-xs'
                        : 'bg-white dark:bg-slate-800 text-natural-sub hover:text-natural-dark border border-natural-border dark:border-slate-700'
                    }`}
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>{tr('مدیریت افراد حاضر و تایید یا رد', 'إدارة الحضور والاعتماد', 'Attendee Approvals')}</span>
                    <span className="bg-white/20 text-white px-1.5 py-0.2 rounded-full text-[10px]">
                      {fmtDigits(attendees.length)}
                    </span>
                    {stats.pendingCount > 0 && (
                      <span className="bg-amber-400 text-amber-950 px-1.5 py-0.2 rounded-full text-[10px] font-black">
                        {fmtDigits(stats.pendingCount)} {tr('در انتظار', 'قيد الانتظار', 'pending')}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setSettingsSubTab('schedule')}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 ${
                      settingsSubTab === 'schedule'
                        ? 'bg-primary text-white shadow-xs'
                        : 'bg-white dark:bg-slate-800 text-natural-sub hover:text-natural-dark border border-natural-border dark:border-slate-700'
                    }`}
                  >
                    <Calendar className="w-3.5 h-3.5" />
                    <span>{tr('تنظیمات تاریخ، مکان و ظرفیت همایش', 'إعدادات التاريخ والمكان والسعة', 'Date, Venue & Capacity')}</span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handlePrintRoster}
                    className="px-3 py-1.5 bg-white dark:bg-slate-800 text-natural-dark dark:text-white border border-natural-border dark:border-slate-700 rounded-xl text-xs font-bold hover:bg-natural-footer/80 cursor-pointer flex items-center gap-1.5 shadow-2xs"
                    title={tr(
                      'چاپ لیست رسمی افراد جهت پذیرش در روز همایش',
                      'طباعة القائمة الرسمية لاستقبال الضيوف يوم الملتقى',
                      'Print official check-in roster for the event day'
                    )}
                  >
                    <Printer className="w-3.5 h-3.5 text-primary" />
                    <span>{tr('چاپ برگه پذیرش روز همایش', 'طباعة قائمة الاستقبال', 'Print Check-in Roster')}</span>
                  </button>
                </div>
              </div>

              {/* SUB-TAB: ATTENDEES MANAGEMENT */}
              {settingsSubTab === 'attendees' && (
                <div className="space-y-4">
                  {/* Summary Metric Badges */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
                    <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-natural-border dark:border-slate-800">
                      <span className="text-xl font-black text-natural-dark dark:text-white block">
                        {fmtDigits(stats.total)}
                      </span>
                      <span className="text-[10px] text-natural-sub font-bold">
                        {tr('کل ثبت‌نام‌ها', 'إجمالي المسجلين', 'Total Registrations')}
                      </span>
                    </div>

                    <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800">
                      <span className="text-xl font-black text-amber-700 dark:text-amber-400 block">
                        {fmtDigits(stats.pendingCount)}
                      </span>
                      <span className="text-[10px] text-amber-800 dark:text-amber-300 font-bold">
                        {tr('در انتظار تأیید مدیر', 'بانتظار موافقة المدير', 'Pending Approval')}
                      </span>
                    </div>

                    <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800">
                      <span className="text-xl font-black text-emerald-700 dark:text-emerald-400 block">
                        {fmtDigits(stats.approvedCount)}
                      </span>
                      <span className="text-[10px] text-emerald-800 dark:text-emerald-300 font-bold">
                        {tr('تأیید شده', 'مؤكد', 'Approved')} ({fmtDigits(stats.totalApprovedGuests)}{' '}
                        {tr('نفر', 'شخص', 'guests')})
                      </span>
                    </div>

                    <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800">
                      <span className="text-xl font-black text-rose-700 dark:text-rose-400 block">
                        {fmtDigits(stats.rejectedCount)}
                      </span>
                      <span className="text-[10px] text-rose-800 dark:text-rose-300 font-bold">
                        {tr('عدم تأیید / رد شده', 'مرفوض / ملغى', 'Declined / Rejected')}
                      </span>
                    </div>
                  </div>

                  {/* Filter & Action Toolbar */}
                  <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-natural-border dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setAttendeeFilter('all')}
                        className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                          attendeeFilter === 'all'
                            ? 'bg-natural-dark text-white'
                            : 'bg-natural-footer dark:bg-slate-800 text-natural-sub hover:text-natural-dark'
                        }`}
                      >
                        {tr('همه', 'الكل', 'All')} ({fmtDigits(stats.total)})
                      </button>

                      <button
                        type="button"
                        onClick={() => setAttendeeFilter('pending')}
                        className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1 ${
                          attendeeFilter === 'pending'
                            ? 'bg-amber-600 text-white'
                            : 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 hover:bg-amber-100'
                        }`}
                      >
                        <Clock className="w-3 h-3" />
                        <span>
                          {tr('در انتظار بررسی', 'قيد المراجعة', 'Pending')} ({fmtDigits(stats.pendingCount)})
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setAttendeeFilter('approved')}
                        className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1 ${
                          attendeeFilter === 'approved'
                            ? 'bg-emerald-700 text-white'
                            : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100'
                        }`}
                      >
                        <CheckCircle className="w-3 h-3" />
                        <span>
                          {tr('تأیید شده', 'مؤكد', 'Approved')} ({fmtDigits(stats.approvedCount)})
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setAttendeeFilter('rejected')}
                        className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1 ${
                          attendeeFilter === 'rejected'
                            ? 'bg-rose-700 text-white'
                            : 'bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-300 hover:bg-rose-100'
                        }`}
                      >
                        <XCircle className="w-3 h-3" />
                        <span>
                          {tr('رد شده', 'مرفوض', 'Rejected')} ({fmtDigits(stats.rejectedCount)})
                        </span>
                      </button>
                    </div>

                    <div className="flex items-center gap-2 flex-1 sm:flex-initial justify-end flex-wrap">
                      <div className="relative min-w-[160px]">
                        <Search
                          className={`w-3.5 h-3.5 text-natural-sub absolute ${isRtl ? 'right-2.5' : 'left-2.5'} top-1/2 -translate-y-1/2`}
                        />
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder={tr('جستجوی نام یا تلفن...', 'ابحث بالاسم أو الهاتف...', 'Search name or phone...')}
                          className={`w-full ${isRtl ? 'pl-2 pr-8' : 'pr-2 pl-8'} py-1 rounded-xl bg-natural-footer/50 dark:bg-slate-800 text-xs border border-natural-border dark:border-slate-700 text-natural-dark dark:text-white outline-none`}
                        />
                      </div>

                      {stats.pendingCount > 0 && (
                        <button
                          type="button"
                          onClick={handleApproveAllPending}
                          className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center gap-1 shadow-2xs whitespace-nowrap"
                          title={tr('تأیید یکجای تمامی موارد در انتظار', 'الموافقة على جميع الطلبات المعلقة', 'Approve all pending requests')}
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>{tr('تأیید همه در انتظار', 'اعتماد الكل', 'Approve All Pending')}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setIsAddingManual(!isAddingManual)}
                        className="px-3 py-1 bg-primary hover:bg-primary-hover text-white text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center gap-1 shadow-2xs whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{tr('افزودن دستی حاضرین', 'إضافة حضور يدوياً', 'Add Guest Manually')}</span>
                      </button>
                    </div>
                  </div>

                  {/* Manual Attendee Registration Form by Admin */}
                  {isAddingManual && (
                    <form
                      onSubmit={handleAddManualAttendee}
                      className="p-4 rounded-2xl bg-amber-50/50 dark:bg-slate-900 border border-amber-300/80 dark:border-slate-700 space-y-3 animate-in fade-in text-xs"
                    >
                      <div className="flex items-center justify-between border-b border-amber-200 dark:border-slate-700 pb-2">
                        <span className="font-black text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                          <Plus className="w-4 h-4" />
                          <span>
                            {tr(
                              'افزودن مستقیم شخص حاضر یا مهمان ویژه توسط مدیر',
                              'إضافة ضيف أو مشارك مباشرة بواسطة المدير',
                              'Direct Guest Registration by Admin'
                            )}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setIsAddingManual(false)}
                          className="text-natural-sub hover:text-natural-dark"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div>
                          <label className="block text-[10.5px] font-bold text-natural-sub mb-1">
                            {tr('نام و نام خانوادگی:', 'الاسم الكامل:', 'Full Name:')}
                          </label>
                          <input
                            type="text"
                            required
                            value={manualForm.name}
                            onChange={(e) => setManualForm({ ...manualForm, name: e.target.value })}
                            placeholder={tr('نام کامل', 'الاسم الكامل', 'Full name')}
                            className="w-full p-2 rounded-lg bg-white dark:bg-slate-800 border border-natural-border dark:border-slate-700 outline-none font-bold"
                          />
                        </div>

                        <div>
                          <label className="block text-[10.5px] font-bold text-natural-sub mb-1">
                            {tr('شاخه یا شهر:', 'الفرع أو المدينة:', 'Branch or City:')}
                          </label>
                          <input
                            type="text"
                            value={manualForm.clanOrBranch}
                            onChange={(e) => setManualForm({ ...manualForm, clanOrBranch: e.target.value })}
                            placeholder={tr('مثلاً: شاخه کاریان', 'مثلاً: فرع كاريان', 'e.g. Karyan Branch')}
                            className="w-full p-2 rounded-lg bg-white dark:bg-slate-800 border border-natural-border dark:border-slate-700 outline-none font-bold"
                          />
                        </div>

                        <div>
                          <label className="block text-[10.5px] font-bold text-natural-sub mb-1">
                            {tr('تعداد همراهان:', 'عدد المرافقين:', 'Guest Count:')}
                          </label>
                          <input
                            type="number"
                            min="1"
                            max="20"
                            value={manualForm.guestCount}
                            onChange={(e) => setManualForm({ ...manualForm, guestCount: Number(e.target.value) })}
                            className="w-full p-2 rounded-lg bg-white dark:bg-slate-800 border border-natural-border dark:border-slate-700 outline-none font-bold"
                          />
                        </div>

                        <div>
                          <label className="block text-[10.5px] font-bold text-natural-sub mb-1">
                            {tr('شماره تماس:', 'رقم الهاتف:', 'Contact Number:')}
                          </label>
                          <input
                            type="text"
                            value={manualForm.contact}
                            onChange={(e) => setManualForm({ ...manualForm, contact: e.target.value })}
                            placeholder={tr('۰۹۱۲۰۰۰۰۰۰۰', '0097150...', '+971 50 ...')}
                            className="w-full p-2 rounded-lg bg-white dark:bg-slate-800 border border-natural-border dark:border-slate-700 outline-none"
                          />
                        </div>

                        <div>
                          <label className="block text-[10.5px] font-bold text-natural-sub mb-1">
                            {tr('وضعیت اولیه:', 'الحالة الأولية:', 'Initial Status:')}
                          </label>
                          <select
                            value={manualForm.status}
                            onChange={(e) => setManualForm({ ...manualForm, status: e.target.value as AttendeeStatus })}
                            className="w-full p-2 rounded-lg bg-white dark:bg-slate-800 border border-natural-border dark:border-slate-700 outline-none font-bold cursor-pointer"
                          >
                            <option value="approved">{tr('تأیید شده مستقیم', 'مؤكد مباشرة', 'Directly Approved')}</option>
                            <option value="pending">{tr('در انتظار بررسی', 'قيد المراجعة', 'Pending')}</option>
                            <option value="rejected">{tr('رد شده', 'مرفوض', 'Rejected')}</option>
                          </select>
                        </div>

                        <div className="sm:col-span-3">
                          <label className="block text-[10.5px] font-bold text-natural-sub mb-1">
                            {tr('یادداشت / پیام:', 'ملاحظة / رسالة:', 'Notes:')}
                          </label>
                          <input
                            type="text"
                            value={manualForm.message}
                            onChange={(e) => setManualForm({ ...manualForm, message: e.target.value })}
                            placeholder={tr('توضیح یا یادداشت ستاد', 'ملاحظات اللجنة', 'Organizing committee note')}
                            className="w-full p-2 rounded-lg bg-white dark:bg-slate-800 border border-natural-border dark:border-slate-700 outline-none"
                          />
                        </div>
                      </div>

                      <div className="flex justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setIsAddingManual(false)}
                          className="px-3 py-1.5 rounded-lg bg-natural-footer text-natural-dark text-xs"
                        >
                          {tr('انصراف', 'إلغاء', 'Cancel')}
                        </button>
                        <button
                          type="submit"
                          className="px-4 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold flex items-center gap-1.5"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>{tr('ثبت فرد حاضر', 'حفظ المشارك', 'Save Attendee')}</span>
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Attendees List Cards */}
                  <div className="space-y-2.5">
                    {filteredAttendees.map((att) => (
                      <div
                        key={att.id}
                        className={`p-3.5 rounded-2xl border transition-all text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                          att.status === 'approved'
                            ? 'bg-white dark:bg-slate-900 border-emerald-300/80 dark:border-emerald-800'
                            : att.status === 'rejected'
                            ? 'bg-rose-50/40 dark:bg-rose-950/20 border-rose-300 dark:border-rose-900'
                            : 'bg-amber-50/60 dark:bg-amber-950/25 border-amber-300 dark:border-amber-800'
                        }`}
                      >
                        {/* Attendee Details */}
                        <div className="space-y-1 flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-black text-natural-dark dark:text-white text-sm">
                              {getLocalizedText(att.name, language)}
                            </span>

                            {att.status === 'approved' && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-300 flex items-center gap-1">
                                <CheckCircle className="w-3 h-3" />
                                <span>{tr('تأیید شده برای حضور', 'حضور معتمد', 'Confirmed')}</span>
                              </span>
                            )}
                            {att.status === 'pending' && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-300 flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                <span>{tr('در انتظار تصمیم مدیر', 'بانتظار القرار', 'Pending Decision')}</span>
                              </span>
                            )}
                            {att.status === 'rejected' && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-300 border border-rose-300 flex items-center gap-1">
                                <XCircle className="w-3 h-3" />
                                <span>{tr('عدم تأیید حضور', 'مرفوض', 'Declined')}</span>
                              </span>
                            )}

                            <span className="text-[10px] text-natural-sub dark:text-slate-400">
                              {tr('تاریخ ثبت:', 'تاريخ التسجيل:', 'Registered:')} {fmtDigits(att.registeredAt)}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-3 text-[11px] text-natural-sub dark:text-slate-400 font-bold">
                            <span>
                              {tr('شاخه/دیار:', 'الفرع/المدينة:', 'Branch:')}{' '}
                              <strong className="text-natural-dark dark:text-white">
                                {localizeBranch(att.clanOrBranch)}
                              </strong>
                            </span>
                            <span>•</span>
                            <span>
                              {tr('تعداد کل نفرات:', 'إجمالي الأفراد:', 'Party Size:')}{' '}
                              <strong className="text-primary">
                                {fmtDigits(att.guestCount)} {tr('نفر', 'أفراد', 'guests')}
                              </strong>
                            </span>
                            {att.contact && (
                              <>
                                <span>•</span>
                                <span className="flex items-center gap-1">
                                  <Phone className="w-3 h-3 text-emerald-600" />
                                  <span className="font-mono text-natural-dark dark:text-white" dir="ltr">
                                    {att.contact}
                                  </span>
                                </span>
                              </>
                            )}
                          </div>

                          {att.message && (
                            <div className="text-[10.5px] text-natural-sub dark:text-slate-300 italic pt-0.5">
                              «{getLocalizedText(att.message, language)}»
                            </div>
                          )}

                          {att.rejectionReason && (
                            <div className="text-[10.5px] text-rose-700 dark:text-rose-400 bg-rose-100/70 dark:bg-rose-950/60 p-1.5 rounded-lg border border-rose-200 inline-block">
                              <strong>{tr('دلیل عدم تأیید:', 'سبب الرفض:', 'Reason:')}</strong>{' '}
                              {getLocalizedText(att.rejectionReason, language)}
                            </div>
                          )}

                          {rejectingId === att.id && (
                            <div className="p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-rose-300 space-y-2 mt-2">
                              <span className="text-[11px] font-bold text-rose-700 block">
                                {tr(
                                  'لطفاً دلیل رد یا عدم تأیید را مشخص فرمایید:',
                                  'يرجى تحديد سبب الرفض:',
                                  'Please enter a reason for declining:'
                                )}
                              </span>
                              <div className="flex items-center gap-2">
                                <input
                                  type="text"
                                  value={rejectionReasonInput}
                                  onChange={(e) => setRejectionReasonInput(e.target.value)}
                                  placeholder={tr(
                                    'مثلاً: تکمیل سقف پذیرش سالن، نیاز به هماهنگی بیشتر...',
                                    'مثلاً: اكتمال السعة أو الحاجة لتنسيق إضافي...',
                                    'e.g. Capacity reached, follow-up required...'
                                  )}
                                  className="flex-1 p-1.5 rounded-lg border text-xs outline-none bg-natural-footer/40 dark:bg-slate-900"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleUpdateStatus(att.id, 'rejected', rejectionReasonInput)}
                                  className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold cursor-pointer"
                                >
                                  {tr('ثبت رد قطعی', 'تأكيد الرفض', 'Confirm Decline')}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setRejectingId(null)}
                                  className="px-2 py-1.5 rounded-lg text-natural-sub hover:text-natural-dark text-xs"
                                >
                                  {tr('انصراف', 'إلغاء', 'Cancel')}
                                </button>
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Action Buttons */}
                        <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                          {att.status !== 'approved' && (
                            <button
                              type="button"
                              onClick={() => handleUpdateStatus(att.id, 'approved')}
                              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-all cursor-pointer flex items-center gap-1 shadow-2xs"
                              title={tr('تأیید حضور در همایش', 'اعتماد الحضور', 'Approve Attendance')}
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>{tr('تأیید حضور', 'اعتماد', 'Approve')}</span>
                            </button>
                          )}

                          {att.status !== 'rejected' && (
                            <button
                              type="button"
                              onClick={() => {
                                setRejectingId(att.id);
                                setRejectionReasonInput('');
                              }}
                              className="px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 text-rose-700 dark:text-rose-300 border border-rose-300 text-xs font-bold transition-all cursor-pointer flex items-center gap-1"
                              title={tr('عدم تأیید یا رد درخواست', 'رفض الطلب', 'Decline Request')}
                            >
                              <Ban className="w-3.5 h-3.5" />
                              <span>{tr('رد درخواست', 'رفض', 'Decline')}</span>
                            </button>
                          )}

                          {att.status !== 'pending' && (
                            <button
                              type="button"
                              onClick={() => handleUpdateStatus(att.id, 'pending')}
                              className="p-1.5 rounded-xl text-natural-sub hover:text-amber-700 hover:bg-amber-50 transition-all cursor-pointer"
                              title={tr('بازگرداندن به حالت در انتظار بررسی', 'إرجاع لقيد المراجعة', 'Move back to pending')}
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => handleDeleteAttendee(att.id)}
                            className={`px-2 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1 text-[11px] font-bold ${
                              confirmDeleteId === att.id
                                ? 'bg-rose-600 text-white'
                                : 'text-natural-sub hover:text-rose-600 hover:bg-rose-50'
                            }`}
                            title={tr('حذف کامل از فهرست', 'حذف نهائي من القائمة', 'Remove from roster')}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            {confirmDeleteId === att.id && (
                              <span>{tr('تأیید حذف؟', 'تأكيد الحذف؟', 'Delete?')}</span>
                            )}
                          </button>
                        </div>
                      </div>
                    ))}

                    {filteredAttendees.length === 0 && (
                      <div className="p-8 text-center bg-white dark:bg-slate-900 rounded-2xl border text-xs text-natural-sub">
                        {tr(
                          'هیچ موردی مطابق فیلتر یا جستجوی انتخابی یافت نشد.',
                          'لا توجد نتائج مطابقة للبحث أو الفلتر المحدد.',
                          'No matching attendees found.'
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* SUB-TAB: DATE, SCHEDULE, VENUE & CAPACITY SETTINGS */}
              {settingsSubTab === 'schedule' && (
                <form onSubmit={handleSaveSettings} className="space-y-4">
                  <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-natural-border dark:border-slate-800 space-y-4">
                    <div className="border-b border-natural-border/70 dark:border-slate-800 pb-2.5 flex items-center justify-between flex-wrap gap-2">
                      <span className="text-xs font-black text-natural-dark dark:text-white flex items-center gap-1.5">
                        <Calendar className="w-4 h-4 text-primary" />
                        <span>
                          {tr(
                            'تنظیمات تاریخ، زمان‌بندی و هویت گردهمایی',
                            'إعدادات التاريخ والتوقيت وهوية الملتقى',
                            'Schedule, Venue & Event Configuration'
                          )}
                        </span>
                      </span>
                      <span className="text-[10px] text-natural-sub font-bold">
                        {tr(
                          'تغییرات مستقیماً در صفحه اصلی و تایمر معکوس اعمال می‌شوند',
                          'تُطبَّق التغييرات مباشرةً على الصفحة الرئيسية والعداد التنازلي',
                          'Changes apply immediately to the hub and countdown'
                        )}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-bold text-natural-sub dark:text-slate-400 mb-1">
                          {tr('عنوان اصلی همایش:', 'العنوان الرئيسي للملتقى:', 'Main Event Title:')}
                        </label>
                        <input
                          type="text"
                          required
                          value={settingsDraft.title}
                          onChange={(e) => setSettingsDraft({ ...settingsDraft, title: e.target.value })}
                          className="w-full p-2.5 rounded-xl bg-natural-footer/30 dark:bg-slate-800 border border-natural-border dark:border-slate-700 text-natural-dark dark:text-white font-black outline-none"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-bold text-natural-sub dark:text-slate-400 mb-1">
                          {tr('شعار یا زیرعنوان همایش:', 'الشعار أو العنوان الفرعي:', 'Subtitle / Slogan:')}
                        </label>
                        <input
                          type="text"
                          value={settingsDraft.subtitle}
                          onChange={(e) => setSettingsDraft({ ...settingsDraft, subtitle: e.target.value })}
                          className="w-full p-2.5 rounded-xl bg-natural-footer/30 dark:bg-slate-800 border border-natural-border dark:border-slate-700 text-natural-dark dark:text-white font-bold outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-natural-sub dark:text-slate-400 mb-1 flex items-center gap-1">
                          <CalendarDays className="w-3.5 h-3.5 text-amber-600" />
                          <span>{tr('تاریخ برگزاری همایش:', 'تاريخ انعقاد الملتقى:', 'Event Display Date:')}</span>
                        </label>
                        <input
                          type="text"
                          required
                          value={settingsDraft.dateStr}
                          onChange={(e) => setSettingsDraft({ ...settingsDraft, dateStr: e.target.value })}
                          placeholder={tr('مثلاً: ۱۵ فروردین ۱۴۰۵', 'مثلاً: ١٥ فروردين ١٤٠٥', 'e.g. April 4, 2026')}
                          className="w-full p-2.5 rounded-xl bg-natural-footer/30 dark:bg-slate-800 border border-natural-border dark:border-slate-700 text-natural-dark dark:text-white font-bold outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-natural-sub dark:text-slate-400 mb-1 flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-amber-600" />
                          <span>{tr('ساعت و بازه زمانی مراسم:', 'ساعات البرنامج:', 'Event Hours:')}</span>
                        </label>
                        <input
                          type="text"
                          value={settingsDraft.timeStr}
                          onChange={(e) => setSettingsDraft({ ...settingsDraft, timeStr: e.target.value })}
                          placeholder={tr('مثلاً: ساعت ۰۸:۳۰ صبح الی ۱۷:۰۰ عصر', 'مثلاً: ٠٨:٣٠ ص إلى ١٧:٠٠ م', 'e.g. 08:30 AM – 05:00 PM')}
                          className="w-full p-2.5 rounded-xl bg-natural-footer/30 dark:bg-slate-800 border border-natural-border dark:border-slate-700 text-natural-dark dark:text-white font-bold outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-natural-sub dark:text-slate-400 mb-1">
                          {tr(
                            'تاریخ دقیق مبنای شمارش معکوس (ISO یا تاریخ میلادی):',
                            'تاريخ العد التنازلي الدقيق (صيغة ISO):',
                            'Countdown Target Datetime (ISO format):'
                          )}
                        </label>
                        <input
                          type="text"
                          value={settingsDraft.targetIsoDate}
                          onChange={(e) => setSettingsDraft({ ...settingsDraft, targetIsoDate: e.target.value })}
                          placeholder="2026-04-04T08:30:00"
                          dir="ltr"
                          className="w-full p-2.5 rounded-xl bg-natural-footer/30 dark:bg-slate-800 border border-natural-border dark:border-slate-700 text-natural-dark dark:text-white font-mono text-left font-bold outline-none"
                        />
                        <span className="text-[10px] text-natural-sub mt-0.5 block">
                          {tr(
                            'تایمر معکوس بر حسب ثانیه مستقیماً با این تاریخ هماهنگ می‌شود.',
                            'يتزامن العداد التنازلي بالثواني مباشرةً مع هذا التاريخ.',
                            'Live countdown syncs directly to this timestamp.'
                          )}
                        </span>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-natural-sub dark:text-slate-400 mb-1">
                          {tr('مهلت پایانی ثبت‌نام اعضا:', 'الموعد النهائي للتسجيل:', 'Registration Deadline:')}
                        </label>
                        <input
                          type="text"
                          value={settingsDraft.registrationDeadline}
                          onChange={(e) => setSettingsDraft({ ...settingsDraft, registrationDeadline: e.target.value })}
                          placeholder={tr('مثلاً: ۲۵ اسفند ۱۴۰۴', 'مثلاً: ٢٥ اسفند ١٤٠٤', 'e.g. March 16, 2026')}
                          className="w-full p-2.5 rounded-xl bg-natural-footer/30 dark:bg-slate-800 border border-natural-border dark:border-slate-700 text-natural-dark dark:text-white font-bold outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-natural-sub dark:text-slate-400 mb-1 flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-primary" />
                          <span>{tr('شهر و دیار برگزاری:', 'المدينة / المنطقة:', 'Host City / Town:')}</span>
                        </label>
                        <input
                          type="text"
                          value={settingsDraft.location}
                          onChange={(e) => setSettingsDraft({ ...settingsDraft, location: e.target.value })}
                          placeholder={tr('کاریان کهن، لارستان، فارس', 'كاريان، لارستان، فارس', 'Karyan, Larestan, Fars')}
                          className="w-full p-2.5 rounded-xl bg-natural-footer/30 dark:bg-slate-800 border border-natural-border dark:border-slate-700 text-natural-dark dark:text-white font-bold outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-natural-sub dark:text-slate-400 mb-1 flex items-center gap-1">
                          <Building className="w-3.5 h-3.5 text-primary" />
                          <span>{tr('مکان و آدرس دقیق مجتمع/سالن:', 'عنوان القاعة / المجمع:', 'Venue Name & Address:')}</span>
                        </label>
                        <input
                          type="text"
                          value={settingsDraft.venueAddress}
                          onChange={(e) => setSettingsDraft({ ...settingsDraft, venueAddress: e.target.value })}
                          placeholder={tr('مجتمع فرهنگی و تاریخی کاریان', 'المجمع الثقافي بكاريان', 'Karyan Cultural Center')}
                          className="w-full p-2.5 rounded-xl bg-natural-footer/30 dark:bg-slate-800 border border-natural-border dark:border-slate-700 text-natural-dark dark:text-white font-bold outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-natural-sub dark:text-slate-400 mb-1 flex items-center gap-1">
                          <Users className="w-3.5 h-3.5 text-primary" />
                          <span>{tr('سقف ظرفیت سالن (نفر):', 'السعة القصوى للقاعة (أفراد):', 'Max Venue Capacity (Guests):')}</span>
                        </label>
                        <input
                          type="number"
                          min="50"
                          max="3000"
                          value={settingsDraft.maxCapacity}
                          onChange={(e) => setSettingsDraft({ ...settingsDraft, maxCapacity: Number(e.target.value) })}
                          className="w-full p-2.5 rounded-xl bg-natural-footer/30 dark:bg-slate-800 border border-natural-border dark:border-slate-700 text-natural-dark dark:text-white font-bold outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-natural-sub dark:text-slate-400 mb-1">
                          {tr('وضعیت پذیرش ثبت‌نام عمومی:', 'حالة استقبال التسجيل العام:', 'Public Registration Status:')}
                        </label>
                        <div className="flex items-center gap-3 p-2 bg-natural-footer/40 dark:bg-slate-800 rounded-xl border border-natural-border/70 dark:border-slate-700">
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="radio"
                              name="isRegistrationOpen"
                              checked={settingsDraft.isRegistrationOpen === true}
                              onChange={() => setSettingsDraft({ ...settingsDraft, isRegistrationOpen: true })}
                              className="accent-primary"
                            />
                            <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                              {tr('ثبت‌نام فعال و باز است', 'التسجيل مفتوح', 'Open')}
                            </span>
                          </label>

                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="radio"
                              name="isRegistrationOpen"
                              checked={settingsDraft.isRegistrationOpen === false}
                              onChange={() => setSettingsDraft({ ...settingsDraft, isRegistrationOpen: false })}
                              className="accent-rose-600"
                            />
                            <span className="text-xs font-bold text-rose-800 dark:text-rose-300">
                              {tr('ثبت‌نام موقتاً بسته شد', 'التسجيل مغلق مؤقتاً', 'Closed')}
                            </span>
                          </label>
                        </div>
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-bold text-natural-sub dark:text-slate-400 mb-1">
                          {tr('متن پیام و اطلاعیه ستاد در بالای صفحه:', 'نص إعلان اللجنة في أعلى الصفحة:', 'Committee Announcement Banner Text:')}
                        </label>
                        <textarea
                          rows={2}
                          value={settingsDraft.announcementText || ''}
                          onChange={(e) => setSettingsDraft({ ...settingsDraft, announcementText: e.target.value })}
                          placeholder={tr(
                            'اطلاعیه ویژه، نحوه اسکان یا تذکرات...',
                            'تنويه خاص حول الاستقبال أو السكن...',
                            'Special instructions, accommodation info, or reminders...'
                          )}
                          className="w-full p-2.5 rounded-xl bg-natural-footer/30 dark:bg-slate-800 border border-natural-border dark:border-slate-700 text-natural-dark dark:text-white font-bold outline-none"
                        />
                      </div>
                    </div>

                    {/* Actions bar */}
                    <div className="flex items-center justify-between pt-3 border-t border-natural-border/70 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={handleResetSettings}
                        className={`px-3 py-2 rounded-xl text-xs font-bold cursor-pointer transition-all ${
                          confirmResetSettings
                            ? 'bg-rose-600 text-white'
                            : 'text-natural-sub hover:text-rose-600 hover:bg-rose-50'
                        }`}
                      >
                        {confirmResetSettings
                          ? tr('تأیید بازنشانی تنظیمات؟', 'تأكيد إعادة التعيين؟', 'Confirm Reset to Default?')
                          : tr('بازنشانی به پیش‌فرض', 'إعادة التعيين للافتراضي', 'Reset to Default')}
                      </button>

                      <div className="flex items-center gap-2">
                        {settingsSaveSuccess && (
                          <span className="text-xs font-bold text-emerald-600 flex items-center gap-1 animate-in fade-in">
                            <Check className="w-3.5 h-3.5" />
                            <span>{tr('تنظیمات با موفقیت ذخیره شد!', 'تم حفظ الإعدادات بنجاح!', 'Settings saved!')}</span>
                          </span>
                        )}

                        <button
                          type="submit"
                          className="px-5 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 shadow-sm"
                        >
                          <Check className="w-4 h-4" />
                          <span>{tr('ذخیره نهایی تنظیمات همایش', 'حفظ إعدادات الملتقى', 'Save Event Settings')}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-natural-border/70 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs text-natural-sub dark:text-slate-400 font-bold">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>
              {tr(
                'ستاد برگزاری همایش سالیانه خاندان صدیقی • کاریان کهن',
                'اللجنة المنظمة للملتقى السنوي لعائلة الصديقي • كاريان',
                'Seddiqi Family Reunion Organizing Committee • Historic Karyan'
              )}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-black bg-natural-footer dark:bg-slate-800 text-natural-dark dark:text-white cursor-pointer hover:bg-natural-footer/80"
            >
              {tr('بستن پنجره', 'إغلاق', 'Close')}
            </button>
          </div>
        </div>
      </div>

      {/* PRINTABLE CHECK-IN ROSTER */}
      <div id="reunion-print-roster" dir={dir} className={`hidden p-6 ${textAlign} font-vazirmatn text-black`}>
        <div className="border-b-2 border-[#1E3A2F] pb-3 mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-xl font-black text-[#1E3A2F]">{displaySettings.title}</h2>
            <p className="text-xs font-bold text-[#8A5D22]">
              {tr(
                'فهرست رسمی افراد حاضر و کارت ورود به همایش',
                'القائمة الرسمية للحضور وبطاقات الدخول للملتقى',
                'Official Attendee Check-in Roster'
              )}{' '}
              • {displaySettings.dateStr}
            </p>
          </div>
          <div className={`${isRtl ? 'text-left' : 'text-right'} text-xs font-mono`}>
            <div>
              {tr('تاریخ چاپ:', 'تاريخ الطباعة:', 'Print Date:')} {formatCurrentDateForLocale()}
            </div>
            <div>
              {tr('مجموع نفرات حاضر:', 'إجمالي الحضور:', 'Total Guests:')}{' '}
              {fmtDigits(stats.totalApprovedGuests)} {tr('نفر', 'شخص', 'guests')}
            </div>
          </div>
        </div>

        <table className="w-full text-xs border-collapse border border-gray-400">
          <thead>
            <tr className="bg-gray-100 text-gray-800">
              <th className="border border-gray-400 p-1.5 text-center w-10">{tr('ردیف', 'م', '#')}</th>
              <th className={`border border-gray-400 p-1.5 ${textAlign}`}>
                {tr('نام و نام خانوادگی', 'الاسم الكامل', 'Full Name')}
              </th>
              <th className="border border-gray-400 p-1.5 text-center">
                {tr('شاخه / شهر', 'الفرع / المدينة', 'Branch / City')}
              </th>
              <th className="border border-gray-400 p-1.5 text-center w-20">
                {tr('تعداد همراه', 'المرافقون', 'Guests')}
              </th>
              <th className="border border-gray-400 p-1.5 text-center">
                {tr('شماره تماس', 'رقم الهاتف', 'Contact')}
              </th>
              <th className="border border-gray-400 p-1.5 text-center w-24">
                {tr('وضعیت پذیرش', 'الحالة', 'Status')}
              </th>
              <th className="border border-gray-400 p-1.5 text-center w-24">
                {tr('امضا و تحویل', 'التوقيع', 'Signature')}
              </th>
            </tr>
          </thead>
          <tbody>
            {stats.approvedList.length === 0 ? (
              <tr>
                <td colSpan={7} className="border border-gray-400 p-6 text-center text-gray-500 font-bold">
                  {tr(
                    'هنوز مهمان تأییدشده‌ای برای چاپ در فهرست پذیرش ثبت نشده است.',
                    'لا يوجد ضيوف مؤكدون مسجلون في قائمة الحضور للطباعة حالياً.',
                    'No confirmed guests are currently registered in the check-in roster.'
                  )}
                </td>
              </tr>
            ) : (
              stats.approvedList.map((att, idx) => (
                <tr key={att.id} className="hover:bg-gray-50">
                  <td className="border border-gray-400 p-1.5 text-center">{fmtDigits(idx + 1)}</td>
                  <td className="border border-gray-400 p-1.5 font-bold">
                    {getLocalizedText(att.name, language)}
                  </td>
                  <td className="border border-gray-400 p-1.5 text-center">
                    {localizeBranch(att.clanOrBranch)}
                  </td>
                  <td className="border border-gray-400 p-1.5 text-center font-bold">
                    {fmtDigits(att.guestCount)} {tr('نفر', 'شخص', 'guests')}
                  </td>
                  <td className="border border-gray-400 p-1.5 text-center font-mono" dir="ltr">
                    {att.contact || '-'}
                  </td>
                  <td className="border border-gray-400 p-1.5 text-center text-emerald-800 font-bold">
                    {tr('تأیید شده', 'مؤكد', 'Confirmed')}
                  </td>
                  <td className="border border-gray-400 p-1.5 text-center"></td>
                </tr>
              ))
            )}
          </tbody>
        </table>

        <div className="mt-6 pt-3 border-t border-gray-300 flex justify-between text-xs text-gray-600">
          <span>
            {tr(
              'مسئول پذیرش و حراست همایش کاریان: ........................',
              'مسؤول الاستقبال في ملتقى كاريان: ........................',
              'Reception Coordinator: ........................'
            )}
          </span>
          <span>
            {tr(
              'مهر و امضای ستاد برگزاری همایش خاندان صدیقی',
              'ختم وتوقيع اللجنة المنظمة لملتقى عائلة الصديقي',
              'Seddiqi Family Reunion Organizing Committee'
            )}
          </span>
        </div>
      </div>
    </div>
  );
}

