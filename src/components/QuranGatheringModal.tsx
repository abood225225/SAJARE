/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  X,
  BookOpen,
  Calendar,
  Clock,
  MapPin,
  Users,
  CheckCircle2,
  Share2,
  Sparkles,
  Plus,
  Send,
  UserCheck,
  Phone,
  Bookmark,
  ChevronRight,
  ChevronLeft,
  Info,
  Check,
  RotateCcw,
  MessageCircle,
  FileText,
  Award,
  AlertCircle,
  Home,
  CheckCircle,
  Search,
  Archive,
  History,
  Edit3,
  Trash2,
  Copy,
  User,
  Sliders
} from 'lucide-react';
import {
  FamilyMember,
  QuranGatheringSession,
  QuranGatheringParticipant,
  QuranHostVolunteer,
  QuranSessionReportRecord,
  DEFAULT_QURAN_SESSION,
  DEFAULT_REGIONAL_BRANCHES,
  RegionalBranch,
} from '../types';
import { RegionalBranchBar } from './RegionalBranchBar';
import {
  deleteBranchDataItem,
  fetchBranchData,
  getActiveBranchId,
  getBranchesForModule,
  getBranchManagerToken,
  getLocalizedBranchTitle,
  saveBranchDataItem,
  setActiveBranchId,
  setBranchManagerToken,
  subscribeRegionalBranches,
  verifyBranchManagerPasscode,
} from '../utils/regionalBranches';
import {
  saveQuranSessionToFirestore,
  subscribeToQuranSession,
  saveQuranVolunteerHost,
  subscribeToQuranVolunteerHosts,
  saveQuranSessionReport,
  deleteQuranSessionReport,
  subscribeToQuranSessionReports,
  isDummyParticipant,
} from '../firebase';
import {
  getSurahByPage,
  getJuzByPage,
  isMeaningfulHostName,
  getLatestArchiveReport,
  computeArchivePacePages,
  reconcileQuranSessionWithArchive,
  computeTotalPagesRecited,
  getCombinedKhatmProgress,
  buildSyncedHostSessionPatch,
  applyHonorificPrefixToName,
} from '../utils/quranHelper';
import { gregorianToJalali, jalaliToGregorian } from '../utils/dateHelper';
import { useLanguage } from '../utils/i18n';
import {
  formatLocalizedDigits,
  getLocalizedMemberFirstLast,
  getLocalizedMemberFullName,
  getLocalizedText,
  matchesMemberLocalizedQuery,
} from '../utils/nameTransliteration';
import { useGenderPrivacyUnlocked, isFemaleMemberLocked, getDisplayMemberName } from '../utils/genderPrivacy';

interface QuranGatheringModalProps {
  isOpen: boolean;
  onClose: () => void;
  members: Record<string, FamilyMember>;
  initialTab?: 'session' | 'report' | 'volunteer' | 'progress';
  onTabChange?: (tab: 'session' | 'report' | 'volunteer' | 'progress') => void;
  isAdmin?: boolean;
  onOpenManagement?: () => void;
}

const PERSIAN_MONTHS_BY_LANG = {
  fa: ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'],
  ar: ['فروردين', 'أرديبهشت', 'خرداد', 'تير', 'مرداد', 'شهريور', 'مهر', 'آبان', 'آذر', 'دي', 'بهمن', 'إسفند'],
  en: ['Farvardin', 'Ordibehesht', 'Khordad', 'Tir', 'Mordad', 'Shahrivar', 'Mehr', 'Aban', 'Azar', 'Dey', 'Bahman', 'Esfand'],
};

const WEEK_DAYS_BY_LANG = {
  fa: ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه'],
  ar: ['السبت', 'الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'],
  en: ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
};

const POPULAR_TIMES_BY_LANG = {
  fa: [
    'بعد از نماز عشاء (ساعت ۲۰:۳۰)',
    'ساعت ۲۱:۰۰ شب',
    'ساعت ۲۰:۰۰ شب',
    'بعد از نماز مغرب (ساعت ۱۹:۱۵)',
    'بعد از نماز عصر (ساعت ۱۷:۰۰)',
    'صبح جمعه (ساعت ۰۹:۰۰)',
  ],
  ar: [
    'بعد صلاة العشاء (٢٠:٣٠)',
    'الساعة ٢١:٠٠ مساءً',
    'الساعة ٢٠:٠٠ مساءً',
    'بعد صلاة المغرب (١٩:١٥)',
    'بعد صلاة العصر (١٧:٠٠)',
    'صباح الجمعة (٠٩:٠٠)',
  ],
  en: [
    'After Isha Prayer (20:30)',
    '9:00 PM (21:00)',
    '8:00 PM (20:00)',
    'After Maghrib Prayer (19:15)',
    'After Asr Prayer (17:00)',
    'Friday Morning (09:00)',
  ],
};

interface QuranGatheringModalInnerProps extends QuranGatheringModalProps {
  branch: RegionalBranch;
  branches: RegionalBranch[];
  onSelectBranch: (branch: RegionalBranch) => void;
}

export default function QuranGatheringModal(props: QuranGatheringModalProps) {
  const [allBranches, setAllBranches] = useState<RegionalBranch[]>([DEFAULT_REGIONAL_BRANCHES.quran]);
  const [selectedId, setSelectedId] = useState<string>(() => getActiveBranchId('quran'));

  useEffect(() => {
    if (!props.isOpen) return;
    return subscribeRegionalBranches((list) => setAllBranches(list));
  }, [props.isOpen]);

  const moduleBranches = useMemo(() => getBranchesForModule(allBranches, 'quran'), [allBranches]);
  const activeBranch = useMemo(
    () => moduleBranches.find((b) => b.id === selectedId) || moduleBranches[0] || DEFAULT_REGIONAL_BRANCHES.quran,
    [moduleBranches, selectedId]
  );

  const handleSelectBranch = (next: RegionalBranch) => {
    setSelectedId(next.id);
    setActiveBranchId('quran', next.id);
  };

  if (!props.isOpen) return null;

  return (
    <QuranGatheringModalContent
      key={activeBranch.id}
      {...props}
      branch={activeBranch}
      branches={moduleBranches}
      onSelectBranch={handleSelectBranch}
    />
  );
}

function QuranGatheringModalContent({
  isOpen,
  onClose,
  members,
  initialTab = 'session',
  onTabChange,
  isAdmin = false,
  onOpenManagement,
  branch,
  branches,
  onSelectBranch,
}: QuranGatheringModalInnerProps) {
  const isCustomBranch = branch.id !== 'karian';
  const [branchMgrUnlocked, setBranchMgrUnlocked] = useState<boolean>(
    () => (isCustomBranch ? Boolean(getBranchManagerToken('quran', branch.id)) : false)
  );
  const [showBranchAuthForm, setShowBranchAuthForm] = useState(false);
  const [branchPassInput, setBranchPassInput] = useState('');
  const [branchAuthErr, setBranchAuthErr] = useState('');
  const [branchAuthBusy, setBranchAuthBusy] = useState(false);
  const effectiveIsAdmin = isCustomBranch ? (isAdmin || branchMgrUnlocked) : isAdmin;

  const { language, dir, isRtl, tr } = useLanguage();
  const fmt = (val: string | number) => formatLocalizedDigits(val, language);
  const privacyUnlocked = useGenderPrivacyUnlocked();
  const allMembersList = useMemo(() => Object.values(members || {}), [members]);

  // Navigation tabs: 'session' | 'report' | 'volunteer' | 'progress'
  const [activeTab, setActiveTab] = useState<'session' | 'report' | 'volunteer' | 'progress'>(initialTab);

  // Active session & archived reports synced with Firestore & LocalStorage
  const [rawSession, setRawSession] = useState<QuranGatheringSession>(DEFAULT_QURAN_SESSION);
  const [reportsArchive, setReportsArchive] = useState<QuranSessionReportRecord[]>([]);
  const [volunteers, setVolunteers] = useState<QuranHostVolunteer[]>([]);
  const lastReconciledSigRef = useRef<string>('');

  // Always expose archive-reconciled session as the single source of truth across all tabs
  const session = useMemo(
    () => reconcileQuranSessionWithArchive(rawSession, reportsArchive).session,
    [rawSession, reportsArchive]
  );
  const setSession = setRawSession;

  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);
  const [formErrorMsg, setFormErrorMsg] = useState<string | null>(null);
  const [confirmRemoveParticipantId, setConfirmRemoveParticipantId] = useState<string | null>(null);
  const [confirmAdvanceSession, setConfirmAdvanceSession] = useState(false);

  // Form states: Participant RSVP
  const [participantName, setParticipantName] = useState('');
  const [participantFatherName, setParticipantFatherName] = useState('');
  const [selectedMemberId, setSelectedMemberId] = useState<string>('');
  const [memberSearchQuery, setMemberSearchQuery] = useState('');
  const [guestCount, setGuestCount] = useState<number>(1);
  const [phone, setPhone] = useState('');
  const [participantNote, setParticipantNote] = useState('');
  const [participantTargetWeek, setParticipantTargetWeek] = useState<string>('current');
  const [participantTargetWeekCustom, setParticipantTargetWeekCustom] = useState<string>('');
  const [participantWeekFilter, setParticipantWeekFilter] = useState<'all' | 'current' | 'future'>('all');

  const popularTimes = POPULAR_TIMES_BY_LANG[language] || POPULAR_TIMES_BY_LANG.fa;
  const persianMonths = PERSIAN_MONTHS_BY_LANG[language] || PERSIAN_MONTHS_BY_LANG.fa;
  const weekDays = WEEK_DAYS_BY_LANG[language] || WEEK_DAYS_BY_LANG.fa;

  // Quick inline host assignment (Tab 1)
  const [showQuickHostAssign, setShowQuickHostAssign] = useState(false);
  const [quickHostSearch, setQuickHostSearch] = useState('');
  const [quickHostName, setQuickHostName] = useState('');
  const [quickHostMemberId, setQuickHostMemberId] = useState('');
  const [quickHostPhone, setQuickHostPhone] = useState('');
  const [quickHostLocation, setQuickHostLocation] = useState('');
  const [quickHostDate, setQuickHostDate] = useState('');
  const [quickHostTime, setQuickHostTime] = useState('');

  // Form states: Host Volunteer
  const [volunteerScope, setVolunteerScope] = useState<'current' | 'future'>('current');
  const [volunteerName, setVolunteerName] = useState('');
  const [volunteerMemberId, setVolunteerMemberId] = useState<string>('');
  const [volunteerSearchQuery, setVolunteerSearchQuery] = useState('');
  const [volunteerPhone, setVolunteerPhone] = useState('');
  const [volunteerDate, setVolunteerDate] = useState('');
  const [volunteerTime, setVolunteerTime] = useState(popularTimes[0]);
  const [volunteerLocation, setVolunteerLocation] = useState('');
  const [volunteerNote, setVolunteerNote] = useState('');

  // Dynamic 1-Month Solar Hijri (Shamsi) Calendar State for Volunteer Host
  const todayShamsi = useMemo(() => {
    const now = new Date();
    return gregorianToJalali(now.getFullYear(), now.getMonth() + 1, now.getDate());
  }, []);

  const [calendarYear, setCalendarYear] = useState<number>(() => {
    const now = new Date();
    return gregorianToJalali(now.getFullYear(), now.getMonth() + 1, now.getDate()).jy;
  });

  const [calendarMonth, setCalendarMonth] = useState<number>(() => {
    const now = new Date();
    return gregorianToJalali(now.getFullYear(), now.getMonth() + 1, now.getDate()).jm;
  });

  const [selectedCalendarDay, setSelectedCalendarDay] = useState<number | null>(null);

  const currentMonthName = persianMonths[calendarMonth - 1] || persianMonths[0];
  const currentYear = fmt(calendarYear);

  // Number of days in the current Shamsi month (1-6: 31 days, 7-11: 30 days, 12: 29 or 30 days)
  const daysInMonth = useMemo(() => {
    if (calendarMonth <= 6) return 31;
    if (calendarMonth <= 11) return 30;
    const isLeap = (((((calendarYear - ((calendarYear > 0) ? 474 : 473)) % 2820) + 474) + 38) * 682) % 2816 < 682;
    return isLeap ? 30 : 29;
  }, [calendarYear, calendarMonth]);

  // First weekday of current Shamsi month (Saturday=0, Sunday=1, ..., Friday=6)
  const firstDayWeekdayIndex = useMemo(() => {
    const g = jalaliToGregorian(calendarYear, calendarMonth, 1);
    const d = new Date(g.gy, g.gm - 1, g.gd);
    const jsDay = d.getDay(); // 0=Sunday, ..., 6=Saturday
    return (jsDay + 1) % 7;
  }, [calendarYear, calendarMonth]);

  const handlePrevMonth = () => {
    if (calendarMonth === 1) {
      setCalendarYear((y) => y - 1);
      setCalendarMonth(12);
    } else {
      setCalendarMonth((m) => m - 1);
    }
    setSelectedCalendarDay(null);
  };

  const handleNextMonth = () => {
    if (calendarMonth === 12) {
      setCalendarYear((y) => y + 1);
      setCalendarMonth(1);
    } else {
      setCalendarMonth((m) => m + 1);
    }
    setSelectedCalendarDay(null);
  };

  // Post-session reports archive & active report form state
  const [reportMode, setReportMode] = useState<'current' | 'historical'>('current');
  const [autoAdvanceAfterReport, setAutoAdvanceAfterReport] = useState<boolean>(true);
  const [editingReportId, setEditingReportId] = useState<string | null>(null);
  const [reportSessionNumber, setReportSessionNumber] = useState<string>(String(session.sessionNumber || ''));
  const [reportDateStr, setReportDateStr] = useState<string>(session.dateStr || '');
  const [reportHostName, setReportHostName] = useState<string>('');
  const [reportHostMemberId, setReportHostMemberId] = useState<string>('');
  const [reportLocation, setReportLocation] = useState<string>('');
  const [reportTotalAttended, setReportTotalAttended] = useState<number>(session.participants?.length || 20);
  const [reportOldestParticipant, setReportOldestParticipant] = useState<string>('');
  const [reportOldestMemberId, setReportOldestMemberId] = useState<string>('');
  const [reportYoungestParticipant, setReportYoungestParticipant] = useState<string>('');
  const [reportYoungestMemberId, setReportYoungestMemberId] = useState<string>('');
  const [reportStartPage, setReportStartPage] = useState<number>(session.startPage || 1);
  const [reportEndPage, setReportEndPage] = useState<number>(session.endPage || session.startPage + 11);
  const [reportNextStartPage, setReportNextStartPage] = useState<number>(
    session.nextWeekStartPage || (session.endPage ? session.endPage + 1 : session.startPage + 12)
  );
  const [reportNotes, setReportNotes] = useState<string>(session.hostReportNotes || '');
  const [activeReportPicker, setActiveReportPicker] = useState<'host' | 'oldest' | 'youngest' | null>(null);
  const [reportMemberSearchQuery, setReportMemberSearchQuery] = useState<string>('');
  const [archiveSearchQuery, setArchiveSearchQuery] = useState<string>('');
  const [confirmDeleteReportId, setConfirmDeleteReportId] = useState<string | null>(null);
  const [copiedReportId, setCopiedReportId] = useState<string | null>(null);

  const isMemberMasked = (m: FamilyMember): boolean =>
    isFemaleMemberLocked(m, members, privacyUnlocked);

  const getSafeMemberName = (m: FamilyMember): string => {
    if (isMemberMasked(m)) {
      return getDisplayMemberName(m, members, privacyUnlocked, language);
    }
    return applyHonorificPrefixToName(getLocalizedMemberFullName(m, language), m, language);
  };

  // Helper to format member with father's name
  const getMemberDisplayName = (m: FamilyMember): string => {
    const father = m.fatherId && members[m.fatherId] ? members[m.fatherId] : null;
    const baseName = getSafeMemberName(m);
    if (!father || isMemberMasked(father)) return baseName;
    const fatherFirst = getLocalizedMemberFirstLast(father, language).firstName || getLocalizedText(father.firstName, language);
    return tr(
      `${baseName} (فرزند ${fatherFirst})`,
      `${baseName} (ابن/ابنة ${fatherFirst})`,
      `${baseName} (c/o ${fatherFirst})`
    );
  };

  const getResolvedSessionHostName = (sess: QuranGatheringSession): string => {
    if (!isMeaningfulHostName(sess.hostName)) return '';
    const hostMember = sess.hostMemberId ? members[sess.hostMemberId] : null;
    if (hostMember && isMemberMasked(hostMember)) {
      return getSafeMemberName(hostMember);
    }
    const localized = getLocalizedText(sess.hostName, language);
    if (hostMember) {
      return applyHonorificPrefixToName(localized, hostMember, language);
    }
    return localized;
  };

  const getResolvedReportField = (rawName?: string, memberId?: string): string => {
    const member = memberId ? members[memberId] : null;
    if (member && isMemberMasked(member)) {
      return getSafeMemberName(member);
    }
    const localized = getLocalizedText(rawName || '', language);
    if (member) {
      if (localized) return applyHonorificPrefixToName(localized, member, language);
      return getMemberDisplayName(member);
    }
    return localized;
  };

  // Search filtered living members for RSVP (localized + privacy-aware)
  const filteredParticipants = useMemo(() => {
    const rawQuery = memberSearchQuery.trim().toLowerCase();
    const list = allMembersList.filter((m) => !m.isDeceased);
    const sortFn = (a: FamilyMember, b: FamilyMember) =>
      getSafeMemberName(a).localeCompare(getSafeMemberName(b));
    if (!rawQuery) {
      return list.filter((m) => !isMemberMasked(m)).sort(sortFn).slice(0, 40);
    }
    const cleanQuery = rawQuery.replace(/^(فرزند|ابن|ولد|son of|child of)\s+/i, '').trim();
    return list
      .filter((m) => {
        if (isMemberMasked(m)) return false;
        return (
          matchesMemberLocalizedQuery(m, rawQuery, members) ||
          (cleanQuery.length > 0 && matchesMemberLocalizedQuery(m, cleanQuery, members))
        );
      })
      .sort(sortFn);
  }, [members, allMembersList, memberSearchQuery, language, privacyUnlocked]);

  // Search filtered living members for Volunteer host
  const filteredVolunteers = useMemo(() => {
    const rawQuery = volunteerSearchQuery.trim().toLowerCase();
    const list = allMembersList.filter((m) => !m.isDeceased);
    const sortFn = (a: FamilyMember, b: FamilyMember) =>
      getSafeMemberName(a).localeCompare(getSafeMemberName(b));
    if (!rawQuery) {
      return list.filter((m) => !isMemberMasked(m)).sort(sortFn).slice(0, 40);
    }
    const cleanQuery = rawQuery.replace(/^(فرزند|ابن|ولد|son of|child of)\s+/i, '').trim();
    return list
      .filter((m) => {
        if (isMemberMasked(m)) return false;
        return (
          matchesMemberLocalizedQuery(m, rawQuery, members) ||
          (cleanQuery.length > 0 && matchesMemberLocalizedQuery(m, cleanQuery, members))
        );
      })
      .sort(sortFn);
  }, [members, allMembersList, volunteerSearchQuery, language, privacyUnlocked]);

  // Search filtered living members for Report pickers (Host, Oldest, Youngest)
  const filteredReportMembers = useMemo(() => {
    const rawQuery = reportMemberSearchQuery.trim().toLowerCase();
    const list = allMembersList.filter((m) => !isMemberMasked(m));
    const sortFn = (a: FamilyMember, b: FamilyMember) =>
      getSafeMemberName(a).localeCompare(getSafeMemberName(b));
    if (!rawQuery) {
      return list.filter((m) => !m.isDeceased).sort(sortFn).slice(0, 40);
    }
    const cleanQuery = rawQuery.replace(/^(فرزند|ابن|ولد|son of|child of)\s+/i, '').trim();
    return list
      .filter(
        (m) =>
          matchesMemberLocalizedQuery(m, rawQuery, members) ||
          (cleanQuery.length > 0 && matchesMemberLocalizedQuery(m, cleanQuery, members))
      )
      .sort(sortFn);
  }, [members, allMembersList, reportMemberSearchQuery, language, privacyUnlocked]);

  // Branch-aware persistence wrappers (Karian keeps original Firestore/MySQL paths)
  const saveQuranSessionBr = async (s: QuranGatheringSession) => {
    if (!isCustomBranch) return saveQuranSessionToFirestore(s);
    const r = await saveBranchDataItem('quran', branch.id, 'session', s as any);
    if (r.ok) setRawSession(s);
    return r.ok;
  };
  const saveQuranVolunteerBr = async (v: QuranHostVolunteer) => {
    if (!isCustomBranch) return saveQuranVolunteerHost(v);
    const r = await saveBranchDataItem('quran', branch.id, 'volunteer', v as any, v.id);
    if (r.ok) {
      setVolunteers((prev) => {
        const idx = prev.findIndex((i) => i.id === v.id);
        return idx >= 0 ? prev.map((i, k) => (k === idx ? v : i)) : [v, ...prev];
      });
    }
    return r.ok;
  };
  const saveQuranReportBr = async (rep: QuranSessionReportRecord) => {
    if (!isCustomBranch) return saveQuranSessionReport(rep);
    const r = await saveBranchDataItem('quran', branch.id, 'report', rep as any, rep.id);
    if (r.ok) {
      setReportsArchive((prev) => {
        const idx = prev.findIndex((i) => i.id === rep.id);
        return idx >= 0 ? prev.map((i, k) => (k === idx ? rep : i)) : [rep, ...prev];
      });
    }
    return r.ok;
  };
  const deleteQuranReportBr = async (repId: string) => {
    if (!isCustomBranch) return deleteQuranSessionReport(repId);
    const r = await deleteBranchDataItem('quran', branch.id, 'report', repId);
    if (r.ok) setReportsArchive((prev) => prev.filter((i) => i.id !== repId));
    return r.ok;
  };

  const handleBranchPassSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isCustomBranch || branchAuthBusy) return;
    setBranchAuthBusy(true);
    setBranchAuthErr('');
    const res = await verifyBranchManagerPasscode('quran', branch.id, branchPassInput.trim());
    setBranchAuthBusy(false);
    if (!res.ok) {
      setBranchAuthErr(res.error || tr('رمز عبور مدیر این شعبه نادرست است.', 'رمز المرور غير صحيح.', 'Incorrect passcode.'));
      return;
    }
    setBranchMgrUnlocked(true);
    setBranchPassInput('');
    setShowBranchAuthForm(false);
  };

  // Subscribe to real-time session, volunteers, and archived reports from Firestore (or poll branch API)
  useEffect(() => {
    if (!isOpen) return;

    if (isCustomBranch) {
      const loadBr = async () => {
        const res = await fetchBranchData<any>('quran', branch.id);
        if (res.ok && res.data) {
          if (res.data.session && typeof res.data.session === 'object') {
            setRawSession({ ...DEFAULT_QURAN_SESSION, ...res.data.session });
          } else {
            setRawSession({
              ...DEFAULT_QURAN_SESSION,
              title: branch.title,
              hostName: '',
              location: branch.cityName,
              hostReportNotes: '',
            });
          }
          if (Array.isArray(res.data.volunteers)) setVolunteers(res.data.volunteers);
          if (Array.isArray(res.data.reports)) setReportsArchive(res.data.reports);
          if (res.isManager) setBranchMgrUnlocked(true);
        }
      };
      void loadBr();
      const timer = setInterval(() => void loadBr(), 15000);
      return () => clearInterval(timer);
    }

    const unsubSession = subscribeToQuranSession((updatedSession) => {
      setRawSession(updatedSession);
    });

    const unsubVolunteers = subscribeToQuranVolunteerHosts((list) => {
      setVolunteers(list);
    });

    const unsubReports = subscribeToQuranSessionReports((list) => {
      setReportsArchive(list);
    });

    return () => {
      unsubSession();
      unsubVolunteers();
      unsubReports();
    };
  }, [isOpen, isCustomBranch, branch.id]);

  // Keep modal activeTab aligned when reopened on a specific initialTab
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

  // Reconcile stale local/archive state for display without triggering automatic writes per modal open
  useEffect(() => {
    if (!isOpen || reportsArchive.length === 0) return;
    const { session: reconciled, changed } = reconcileQuranSessionWithArchive(rawSession, reportsArchive);
    if (!changed) return;
    const sig = `${reconciled.sessionNumber}-${reconciled.startPage}-${Boolean(reconciled.isFinished)}`;
    if (lastReconciledSigRef.current === sig) return;
    lastReconciledSigRef.current = sig;
    setRawSession(reconciled);
  }, [isOpen, rawSession, reportsArchive]);

  // Total confirmed attendees
  const totalAttendingGuests = useMemo(() => {
    return (session.participants || [])
      .filter((p) => !isDummyParticipant(p) && p.status !== 'rejected')
      .reduce((sum, p) => sum + (p.guestCount || 1), 0);
  }, [session.participants]);

  // Sync current-week report form whenever reconciled session changes
  useEffect(() => {
    if (reportMode !== 'current' || editingReportId) return;
    const cleanHost = getResolvedSessionHostName(session);
    const pace = computeArchivePacePages(reportsArchive);
    const safeStart = Math.min(Math.max(Number(session.startPage) || 1, 1), 604);
    const safeEnd =
      session.endPage && session.endPage >= safeStart && session.endPage <= 604
        ? session.endPage
        : Math.min(604, safeStart + pace - 1);
    const safeNext =
      session.nextWeekStartPage && session.nextWeekStartPage > safeEnd
        ? Math.min(604, session.nextWeekStartPage)
        : safeEnd >= 604
        ? 1
        : safeEnd + 1;

    setReportSessionNumber(String(session.sessionNumber || ''));
    setReportDateStr(session.dateStr || '');
    setReportHostName(cleanHost);
    setReportHostMemberId(session.hostMemberId || '');
    setReportLocation(session.location || '');
    setReportStartPage(safeStart);
    setReportEndPage(safeEnd);
    setReportNextStartPage(safeNext);
    setReportTotalAttended(
      session.totalAttended ||
        totalAttendingGuests ||
        Math.round(
          reportsArchive.length > 0
            ? reportsArchive.reduce((s, r) => s + (r.totalAttended || 0), 0) / reportsArchive.length
            : 20
        ) ||
        20
    );
    setReportNotes(session.hostReportNotes || '');
  }, [session, reportsArchive, reportMode, editingReportId, totalAttendingGuests]);

  // Default volunteer scope: 'current' if current session lacks a confirmed host, otherwise 'future'
  useEffect(() => {
    const hasHost = isMeaningfulHostName(session.hostName) && session.hostStatus !== 'rejected';
    setVolunteerScope(hasHost ? 'future' : 'current');
  }, [session.hostName, session.hostStatus, session.sessionNumber]);

  // Combined Khatm progress (Archive completed + Current session start)
  const quranProgress = useMemo(() => {
    return getCombinedKhatmProgress(session, reportsArchive);
  }, [session, reportsArchive]);

  const getTargetWeekDisplay = (weekKey?: string, rawLabel?: string) => {
    switch (weekKey) {
      case 'current':
        return tr('جلسه همین هفته', 'جلسة هذا الأسبوع', "This Week's Session");
      case 'next_week':
        return tr('هفته آینده (جلسه بعدی)', 'الأسبوع القادم (الجلسة التالية)', 'Next Week');
      case '2_weeks':
        return tr('۲ هفته بعد', 'بعد أسبوعين', 'In 2 Weeks');
      case '3_weeks':
        return tr('۳ هفته بعد', 'بعد ٣ أسابيع', 'In 3 Weeks');
      case '4_weeks':
        return tr('۴ هفته بعد', 'بعد ٤ أسابيع', 'In 4 Weeks');
      default:
        return rawLabel ? getLocalizedText(rawLabel, language) : tr('هفته‌های بعد', 'الأسابيع القادمة', 'Upcoming Weeks');
    }
  };

  // Handle participant RSVP submit
  const handleRegisterParticipant = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErrorMsg(null);
    let finalName = participantName.trim();
    if (selectedMemberId && members[selectedMemberId]) {
      finalName = getMemberDisplayName(members[selectedMemberId]);
    } else if (participantFatherName.trim()) {
      finalName = tr(
        `${participantName.trim()} (فرزند ${participantFatherName.trim()})`,
        `${participantName.trim()} (ابن/ابنة ${participantFatherName.trim()})`,
        `${participantName.trim()} (c/o ${participantFatherName.trim()})`
      );
    } else if (!finalName && memberSearchQuery.trim()) {
      finalName = memberSearchQuery.trim();
    }

    if (!finalName) {
      setFormErrorMsg(tr(
        'لطفاً نام و نام خانوادگی خود را وارد کنید یا شخصی را از لیست اعضای خاندان انتخاب نمایید.',
        'يرجى إدخال الاسم الكامل أو اختيار شخص من قائمة العائلة.',
        'Please enter your full name or select a family member from the list.'
      ));
      return;
    }

    const targetWeekLabel = participantTargetWeek === 'custom'
      ? (participantTargetWeekCustom.trim() || tr('هفته‌های بعد', 'الأسابيع القادمة', 'Upcoming Weeks'))
      : getTargetWeekDisplay(participantTargetWeek);

    const newParticipant: QuranGatheringParticipant = {
      id: `p-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      name: finalName,
      memberId: selectedMemberId || '',
      guestCount: Math.max(1, Number(guestCount) || 1),
      phone: phone.trim() || '',
      note: participantNote.trim() || '',
      registeredAt: new Date().toISOString(),
      targetWeek: participantTargetWeek,
      targetWeekLabel: targetWeekLabel,
    };

    const currentList = Array.isArray(session.participants) ? session.participants.filter(p => !isDummyParticipant(p)) : [];
    // Filter out if duplicate ID exists, then prepend
    const updatedParticipants = [newParticipant, ...currentList.filter((p) => p.id !== newParticipant.id)];
    const updatedSession: QuranGatheringSession = {
      ...session,
      participants: updatedParticipants,
      totalAttended: Math.max(updatedParticipants.length, (session.totalAttended || 0) + newParticipant.guestCount),
      updatedAt: new Date().toISOString(),
    };

    setIsSaving(true);
    setSession(updatedSession);
    await saveQuranSessionBr(updatedSession);
    setIsSaving(false);
    setSaveSuccessMsg(tr(
      `اعلام آمادگی شما («${finalName}») برای ${targetWeekLabel} با موفقیت ثبت شد.`,
      `تم تسجيل حضورك («${finalName}») لجلسة ${targetWeekLabel} بنجاح.`,
      `Your RSVP ("${finalName}") for ${targetWeekLabel} has been saved.`
    ));
    setTimeout(() => setSaveSuccessMsg(null), 6000);

    // Reset inputs
    setParticipantName('');
    setParticipantFatherName('');
    setSelectedMemberId('');
    setMemberSearchQuery('');
    setPhone('');
    setParticipantNote('');
    setParticipantTargetWeek('current');
    setParticipantTargetWeekCustom('');
  };

  // Remove participant (uses inline confirmation state instead of window.confirm)
  const confirmAndRemoveParticipant = async (id: string) => {
    const updated = (session.participants || []).filter((p) => p.id !== id);
    const updatedSession: QuranGatheringSession = {
      ...session,
      participants: updated,
      updatedAt: new Date().toISOString(),
    };
    setConfirmRemoveParticipantId(null);
    setIsSaving(true);
    setSession(updatedSession);
    await saveQuranSessionBr(updatedSession);
    setIsSaving(false);
  };

  // Handle calendar day pick for volunteer hosting
  const handleCalendarDayClick = (dayNumber: number) => {
    setSelectedCalendarDay(dayNumber);
    const g = jalaliToGregorian(calendarYear, calendarMonth, dayNumber);
    const d = new Date(g.gy, g.gm - 1, g.gd);
    const jsDay = d.getDay();
    const dayOfWeekIndex = (jsDay + 1) % 7;
    const dayName = weekDays[dayOfWeekIndex];
    const formattedDate = `${dayName} ${fmt(dayNumber)} ${currentMonthName} ${fmt(calendarYear)}`;
    setVolunteerDate(formattedDate);
  };

  // Synchronized host assignment helper: updates Session #, Pages, Juz/Surah, Report form, Volunteer queue, and Khatm progress together
  const handleAssignHostToSession = async (
    hostData: {
      name: string;
      memberId?: string;
      phone?: string;
      location?: string;
      dateStr?: string;
      timeStr?: string;
    },
    volunteerToConfirm?: QuranHostVolunteer
  ) => {
    const trimmed = hostData.name.trim();
    if (!trimmed) return;
    const hostMember = hostData.memberId ? members[hostData.memberId] : null;
    const normalizedName =
      hostMember && !isMemberMasked(hostMember)
        ? applyHonorificPrefixToName(trimmed, hostMember, language)
        : trimmed;

    const syncedSession = buildSyncedHostSessionPatch(
      session,
      { ...hostData, name: normalizedName },
      reportsArchive
    );
    setIsSaving(true);
    setRawSession(syncedSession);
    await saveQuranSessionBr(syncedSession);

    if (volunteerToConfirm) {
      const updatedVol: QuranHostVolunteer = {
        ...volunteerToConfirm,
        status: 'confirmed',
        rejectionReason: '',
      };
      setVolunteers((prev) => prev.map((v) => (v.id === updatedVol.id ? updatedVol : v)));
      await saveQuranVolunteerBr(updatedVol);
    }

    setIsSaving(false);
    setShowQuickHostAssign(false);
    setQuickHostSearch('');
    setQuickHostName('');
    setQuickHostMemberId('');
    setQuickHostPhone('');
    setQuickHostLocation('');
    setQuickHostDate('');
    setQuickHostTime('');

    setSaveSuccessMsg(
      tr(
        `میزبان جلسه ${fmt(syncedSession.sessionNumber)} («${normalizedName}») با موفقیت ثبت و تایید شد.`,
        `تم تحديد وتأكيد مضيف الجلسة ${fmt(syncedSession.sessionNumber)} («${normalizedName}») بنجاح.`,
        `Host for Session #${fmt(syncedSession.sessionNumber)} ("${normalizedName}") confirmed.`
      )
    );
    setTimeout(() => setSaveSuccessMsg(null), 6500);
  };

  // Handle volunteer host submission
  const handleVolunteerHost = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErrorMsg(null);
    let finalName = volunteerName.trim();
    if (volunteerMemberId && members[volunteerMemberId]) {
      finalName = getMemberDisplayName(members[volunteerMemberId]);
    } else if (!finalName && volunteerSearchQuery.trim()) {
      finalName = volunteerSearchQuery.trim();
    }

    if (!finalName) {
      setFormErrorMsg(tr(
        'لطفاً نام داوطلب میزبانی را وارد نمایید یا از شجره‌نامه انتخاب فرمایید.',
        'يرجى إدخال اسم المتطوع للاستضافة أو اختياره من الشجرة.',
        'Please enter the volunteer host name or select one from the tree.'
      ));
      return;
    }

    const rawDate = volunteerDate.trim() || tr('پنجشنبه این هفته', 'الخميس هذا الأسبوع', 'This Thursday');
    const rawTime = volunteerTime.trim() || popularTimes[0];
    const fullDateTime = `${rawDate} - ${rawTime}`;
    const hasCurrentHost = isMeaningfulHostName(session.hostName) && session.hostStatus !== 'rejected';
    const assignToCurrentWeek = volunteerScope === 'current' && !hasCurrentHost;

    const newVolunteer: QuranHostVolunteer = {
      id: `vh-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      name: finalName,
      memberId: volunteerMemberId || '',
      phone: volunteerPhone.trim() || tr('ثبت نشده', 'غير مسجل', 'Not provided'),
      suggestedDate: fullDateTime,
      location: volunteerLocation.trim() || tr('کاریان کهن', 'كاريان القديمة', 'Old Karyan'),
      note: volunteerNote.trim() || '',
      status: assignToCurrentWeek ? 'confirmed' : 'pending',
      createdAt: new Date().toISOString(),
    };

    setIsSaving(true);
    setVolunteers((prev) => [newVolunteer, ...prev.filter((v) => v.id !== newVolunteer.id)]);
    await saveQuranVolunteerBr(newVolunteer);

    if (assignToCurrentWeek) {
      await handleAssignHostToSession(
        {
          name: finalName,
          memberId: volunteerMemberId || '',
          phone: volunteerPhone.trim(),
          location: volunteerLocation.trim() || tr('کاریان کهن', 'كاريان القديمة', 'Old Karyan'),
          dateStr: rawDate,
          timeStr: rawTime,
        },
        newVolunteer
      );
    } else {
      setIsSaving(false);
      setSaveSuccessMsg(tr(
        `داوطلبی میزبانی شما («${finalName}») با موفقیت ثبت شد و در صف میزبانی ذخیره گردید.`,
        `تم تسجيل تطوعك للاستضافة («${finalName}») وحفظه في قائمة الانتظار بنجاح.`,
        `Your hosting volunteer registration ("${finalName}") has been saved.`
      ));
      setTimeout(() => setSaveSuccessMsg(null), 6000);
    }

    // Reset volunteer inputs
    setVolunteerName('');
    setVolunteerMemberId('');
    setVolunteerSearchQuery('');
    setVolunteerPhone('');
    setVolunteerDate('');
    setSelectedCalendarDay(null);
    setVolunteerLocation('');
    setVolunteerNote('');
  };

  // Switch between recording current session report vs adding historical archived reports
  const switchReportMode = (mode: 'current' | 'historical') => {
    setFormErrorMsg(null);
    setEditingReportId(null);
    setActiveReportPicker(null);
    setReportMemberSearchQuery('');
    setReportMode(mode);

    if (mode === 'current') {
      const cleanHost = getResolvedSessionHostName(session);
      const confirmedGuestSum = (session.participants || [])
        .filter((p) => !isDummyParticipant(p) && p.status !== 'rejected')
        .reduce((sum, p) => sum + (p.guestCount || 1), 0);
      const pace = computeArchivePacePages(reportsArchive);
      const safeStart = Math.min(Math.max(Number(session.startPage) || 1, 1), 604);
      const safeEnd = session.endPage && session.endPage >= safeStart ? session.endPage : Math.min(604, safeStart + pace - 1);
      setReportSessionNumber(String(session.sessionNumber || ''));
      setReportDateStr(session.dateStr || '');
      setReportHostName(cleanHost);
      setReportHostMemberId(session.hostMemberId || '');
      setReportLocation(session.location || '');
      setReportStartPage(safeStart);
      setReportEndPage(safeEnd);
      setReportNextStartPage(
        session.nextWeekStartPage || (safeEnd >= 604 ? 1 : safeEnd + 1)
      );
      setReportTotalAttended(session.totalAttended || confirmedGuestSum || 20);
      setReportOldestParticipant('');
      setReportOldestMemberId('');
      setReportYoungestParticipant('');
      setReportYoungestMemberId('');
      setReportNotes(session.hostReportNotes || '');
    } else {
      const numericSessions = reportsArchive
        .map((r) => r.sessionNumber)
        .filter((n): n is number => typeof n === 'number' && !Number.isNaN(n) && n > 1);
      const lowestExisting = numericSessions.length > 0 ? Math.min(...numericSessions) : session.sessionNumber || 1;
      const suggestedHistoricalNum = Math.max(1, lowestExisting - 1);
      const latestArchive = getLatestArchiveReport(reportsArchive);
      const suggestedEnd = Math.max(1, ((latestArchive ? latestArchive.endPage + 1 : session.startPage) || 9) - 1);
      const suggestedStart = Math.max(1, suggestedEnd - 11);

      setReportSessionNumber(String(suggestedHistoricalNum));
      setReportDateStr('');
      setReportHostName('');
      setReportHostMemberId('');
      setReportLocation('');
      setReportStartPage(suggestedStart);
      setReportEndPage(suggestedEnd);
      setReportTotalAttended(15);
      setReportOldestParticipant('');
      setReportOldestMemberId('');
      setReportYoungestParticipant('');
      setReportYoungestMemberId('');
      setReportNotes('');
    }
  };

  // Start editing an existing archived report
  const handleStartEditReport = (rec: QuranSessionReportRecord) => {
    setFormErrorMsg(null);
    setActiveReportPicker(null);
    setReportMemberSearchQuery('');
    setEditingReportId(rec.id);
    setReportMode(rec.isHistoricalEntry ? 'historical' : 'current');
    setReportSessionNumber(rec.sessionNumber !== undefined ? String(rec.sessionNumber) : '');
    setReportDateStr(rec.dateStr || '');
    setReportHostName(getResolvedReportField(rec.hostName, rec.hostMemberId));
    setReportHostMemberId(rec.hostMemberId || '');
    setReportLocation(rec.location || '');
    setReportTotalAttended(rec.totalAttended || 1);
    setReportOldestParticipant(getResolvedReportField(rec.oldestParticipant, rec.oldestMemberId));
    setReportOldestMemberId(rec.oldestMemberId || '');
    setReportYoungestParticipant(getResolvedReportField(rec.youngestParticipant, rec.youngestMemberId));
    setReportYoungestMemberId(rec.youngestMemberId || '');
    setReportStartPage(rec.startPage || 1);
    setReportEndPage(rec.endPage || rec.startPage || 1);
    setReportNextStartPage(Math.min(604, (rec.endPage || rec.startPage || 1) + 1));
    setReportNotes(rec.summary || '');
  };

  // Mark any matching confirmed volunteer in queue as completed once session finishes
  const markMatchingVolunteersCompleted = async (hostName: string, hostMemberId?: string) => {
    const cleanTarget = hostName.trim();
    const matches = volunteers.filter((v) => {
      if (v.status !== 'confirmed') return false;
      if (hostMemberId && v.memberId && v.memberId === hostMemberId) return true;
      return Boolean(cleanTarget && v.name && (v.name.trim() === cleanTarget || cleanTarget.includes(v.name.trim()) || v.name.trim().includes(cleanTarget)));
    });
    for (const v of matches) {
      const doneVol: QuranHostVolunteer = { ...v, status: 'completed' };
      setVolunteers((prev) => prev.map((item) => (item.id === v.id ? doneVol : item)));
      await saveQuranVolunteerBr(doneVol);
    }
  };

  // Handle post-session report submission & archiving + full Khatm & Session sync
  const handleSaveReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErrorMsg(null);

    const trimmedHost = reportHostName.trim();
    if (!trimmedHost) {
      setFormErrorMsg(
        tr(
          'لطفاً نام میزبان جلسه را وارد کنید یا از شجره‌نامه انتخاب نمایید.',
          'يرجى إدخال اسم مضيف الجلسة أو اختياره من الشجرة.',
          'Please enter the session host name or select one from the tree.'
        )
      );
      return;
    }

    const safeStartPage = Math.min(Math.max(Number(reportStartPage) || 1, 1), 604);
    const safeEndPage = Math.min(Math.max(Number(reportEndPage) || safeStartPage, 1), 604);
    const isWrapAroundKhatm = safeStartPage >= 550 && safeEndPage <= 60;
    if (safeEndPage < safeStartPage && !isWrapAroundKhatm) {
      setFormErrorMsg(
        tr(
          'صفحه پایان نمی‌تواند از صفحه شروع کمتر باشد. لطفاً شماره صفحات را بررسی کنید.',
          'لا يمكن أن تكون صفحة النهاية أقل من صفحة البداية. يرجى التحقق من أرقام الصفحات.',
          'End page cannot be less than start page. Please verify the page numbers.'
        )
      );
      return;
    }
    const safeNextPage = safeEndPage >= 604 ? 1 : Math.min(Math.max(Number(reportNextStartPage) || safeEndPage + 1, 1), 604);
    const parsedSessionNum = parseInt(reportSessionNumber.trim(), 10);
    const safeSessionNum = !Number.isNaN(parsedSessionNum) && parsedSessionNum > 0 ? parsedSessionNum : undefined;
    const safeTotalAttended = Math.max(1, Number(reportTotalAttended) || 1);
    const isHistorical = reportMode === 'historical';

    const existingRecord = editingReportId
      ? reportsArchive.find((r) => r.id === editingReportId)
      : !isHistorical && safeSessionNum
      ? reportsArchive.find((r) => r.id === `session-${safeSessionNum}` || r.sessionNumber === safeSessionNum)
      : undefined;

    const recordId =
      editingReportId ||
      existingRecord?.id ||
      (!isHistorical && safeSessionNum
        ? `session-${safeSessionNum}`
        : `qr-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`);

    const reportRecord: QuranSessionReportRecord = {
      id: recordId,
      sessionNumber: safeSessionNum,
      dateStr: reportDateStr.trim() || (!isHistorical ? session.dateStr || '' : ''),
      hostName: trimmedHost,
      hostMemberId: reportHostMemberId || '',
      location: reportLocation.trim() || (!isHistorical ? session.location || '' : ''),
      totalAttended: safeTotalAttended,
      oldestParticipant: reportOldestParticipant.trim(),
      oldestMemberId: reportOldestMemberId || '',
      youngestParticipant: reportYoungestParticipant.trim(),
      youngestMemberId: reportYoungestMemberId || '',
      startPage: safeStartPage,
      endPage: safeEndPage,
      summary: reportNotes.trim(),
      isHistoricalEntry: editingReportId ? Boolean(existingRecord?.isHistoricalEntry) : isHistorical,
      createdAt: existingRecord?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const nextArchive = [reportRecord, ...reportsArchive.filter((r) => r.id !== reportRecord.id)];

    setIsSaving(true);
    await saveQuranReportBr(reportRecord);
    setReportsArchive(nextArchive);

    if (!isHistorical && !editingReportId) {
      await markMatchingVolunteersCompleted(trimmedHost, reportHostMemberId || session.hostMemberId);

      if (autoAdvanceAfterReport) {
        const completedNum = safeSessionNum || session.sessionNumber || 1;
        const nextNum = completedNum + 1;
        const pace = computeArchivePacePages(nextArchive);
        const nextEnd = Math.min(604, safeNextPage + pace - 1);
        const nextSurah = getSurahByPage(safeNextPage);
        const nextJuz = getJuzByPage(safeNextPage);

        const nextSession: QuranGatheringSession = {
          id: 'current-session',
          sessionNumber: nextNum,
          title: `محفل نورانی قرآن کریم خاندان - جلسه ${nextNum}`,
          hostName: '',
          hostMemberId: '',
          hostPhone: '',
          location: '',
          dateStr: '',
          timeStr: '',
          isHostConfirmed: false,
          hostStatus: 'pending',
          startPage: safeNextPage,
          endPage: nextEnd,
          nextWeekStartPage: nextEnd >= 604 ? 1 : nextEnd + 1,
          currentJuz: nextJuz,
          surahName: `سوره مبارکه ${nextSurah.name}`,
          totalAttended: 0,
          isFinished: false,
          hostReportNotes: '',
          participants: [],
          updatedAt: new Date().toISOString(),
        };
        await saveQuranSessionBr(nextSession);
        setRawSession(nextSession);
      } else {
        const updatedSession: QuranGatheringSession = {
          ...session,
          sessionNumber: safeSessionNum || session.sessionNumber,
          hostName: trimmedHost,
          hostMemberId: reportHostMemberId || session.hostMemberId || '',
          dateStr: reportDateStr.trim() || session.dateStr,
          location: reportLocation.trim() || session.location,
          startPage: safeStartPage,
          totalAttended: safeTotalAttended,
          endPage: safeEndPage,
          nextWeekStartPage: safeNextPage,
          currentJuz: getJuzByPage(safeStartPage),
          surahName: `سوره مبارکه ${getSurahByPage(safeStartPage).name}`,
          isFinished: true,
          hostReportNotes: reportNotes.trim() || undefined,
          updatedAt: new Date().toISOString(),
        };
        await saveQuranSessionBr(updatedSession);
        setRawSession(updatedSession);
      }
    } else {
      // Historical add or edit: keep active session & Khatm progress synced with the updated archive
      const { session: reconciled, changed } = reconcileQuranSessionWithArchive(session, nextArchive);
      if (changed) {
        await saveQuranSessionBr(reconciled);
        setRawSession(reconciled);
      }
    }

    setIsSaving(false);

    if (editingReportId) {
      setEditingReportId(null);
      setSaveSuccessMsg(
        tr(
          'گزارش جلسه در آرشیو با موفقیت ویرایش و ذخیره شد.',
          'تم تعديل وحفظ التقرير في الأرشيف بنجاح.',
          'Archived session report updated.'
        )
      );
      if (isHistorical) {
        switchReportMode('historical');
      }
    } else if (isHistorical) {
      setSaveSuccessMsg(
        tr(
          `گزارش جلسه${safeSessionNum ? ` شماره ${fmt(safeSessionNum)}` : ''} با موفقیت در آرشیو ثبت شد.`,
          `تمت إضافة تقرير الجلسة${safeSessionNum ? ` رقم ${fmt(safeSessionNum)}` : ''} إلى الأرشيف بنجاح.`,
          `Historical report${safeSessionNum ? ` #${fmt(safeSessionNum)}` : ''} saved to archive.`
        )
      );
      const nextHistNum = safeSessionNum && safeSessionNum > 1 ? safeSessionNum - 1 : undefined;
      setReportSessionNumber(nextHistNum ? String(nextHistNum) : '');
      setReportDateStr('');
      setReportHostName('');
      setReportHostMemberId('');
      setReportLocation('');
      setReportOldestParticipant('');
      setReportOldestMemberId('');
      setReportYoungestParticipant('');
      setReportYoungestMemberId('');
      setReportEndPage(Math.max(1, safeStartPage - 1));
      setReportStartPage(Math.max(1, safeStartPage - 12));
      setReportNotes('');
    } else {
      setSaveSuccessMsg(
        autoAdvanceAfterReport
          ? tr(
              `گزارش در آرشیو ثبت شد و جلسه بعدی (شماره ${fmt((safeSessionNum || session.sessionNumber) + 1)}) از صفحه ${fmt(safeNextPage)} آماده گردید.`,
              `تم حفظ التقرير في الأرشيف وتجهيز الجلسة التالية بدءاً من الصفحة ${fmt(safeNextPage)}.`,
              `Report archived and next session prepared starting at page ${fmt(safeNextPage)}.`
            )
          : tr(
              'گزارش جلسه ثبت و در آرشیو ذخیره شد و پیشرفت ختم به‌روزرسانی گردید.',
              'تم حفظ التقرير في الأرشيف وتحديث تقدم الختمة بنجاح.',
              'Session report archived and Khatm progress updated.'
            )
      );
    }
    setTimeout(() => setSaveSuccessMsg(null), 6000);
  };

  const handleDeleteArchivedReport = async (reportId: string) => {
    setConfirmDeleteReportId(null);
    setIsSaving(true);
    await deleteQuranReportBr(reportId);
    const remaining = reportsArchive.filter((r) => r.id !== reportId);
    setReportsArchive(remaining);
    if (remaining.length > 0) {
      const { session: reconciled, changed } = reconcileQuranSessionWithArchive(session, remaining);
      if (changed) {
        await saveQuranSessionBr(reconciled);
        setRawSession(reconciled);
      }
    }
    if (editingReportId === reportId) {
      setEditingReportId(null);
    }
    setIsSaving(false);
    setSaveSuccessMsg(
      tr('گزارش انتخاب‌شده با موفقیت از آرشیو حذف شد.', 'تم حذف التقرير المحدد من الأرشيف بنجاح.', 'Report removed from archive.')
    );
    setTimeout(() => setSaveSuccessMsg(null), 4000);
  };

  const handleCopyReportText = (rec: QuranSessionReportRecord) => {
    const startSurah = getLocalizedText(getSurahByPage(rec.startPage).name, language);
    const endSurah = getLocalizedText(getSurahByPage(rec.endPage).name, language);
    const hostDisplay = rec.hostMemberId && members[rec.hostMemberId]
      ? getMemberDisplayName(members[rec.hostMemberId])
      : getLocalizedText(rec.hostName, language);
    const oldestDisplay = rec.oldestMemberId && members[rec.oldestMemberId]
      ? getMemberDisplayName(members[rec.oldestMemberId])
      : getLocalizedText(rec.oldestParticipant, language);
    const youngestDisplay = rec.youngestMemberId && members[rec.youngestMemberId]
      ? getMemberDisplayName(members[rec.youngestMemberId])
      : getLocalizedText(rec.youngestParticipant, language);
    const text = language === 'en'
      ? `📖 *Quran Gathering Report${rec.sessionNumber ? ` (Session #${fmt(rec.sessionNumber)})` : ''}*\n` +
        (rec.dateStr ? `📅 Date: ${getLocalizedText(rec.dateStr, language)}\n` : '') +
        `🕌 Host: ${hostDisplay}\n` +
        `👥 Total Attendees: ${fmt(rec.totalAttended)}\n` +
        (oldestDisplay ? `🌿 Oldest Attendee: ${oldestDisplay}\n` : '') +
        (youngestDisplay ? `🌱 Youngest Attendee: ${youngestDisplay}\n` : '') +
        `📑 Pages: ${fmt(rec.startPage)} (${startSurah}) to ${fmt(rec.endPage)} (${endSurah})\n` +
        (rec.summary ? `📝 Summary: ${getLocalizedText(rec.summary, language)}` : '')
      : `📖 *گزارش محفل قرآن خاندان${rec.sessionNumber ? ` - جلسه ${fmt(rec.sessionNumber)}` : ''}*\n` +
        (rec.dateStr ? `📅 تاریخ: ${fmt(getLocalizedText(rec.dateStr, language))}\n` : '') +
        `🕌 میزبان جلسه: ${hostDisplay}\n` +
        `👥 تعداد کل شرکت‌کنندگان: ${fmt(rec.totalAttended)} نفر\n` +
        (oldestDisplay ? `🌿 بزرگترین شرکت‌کننده: ${oldestDisplay}\n` : '') +
        (youngestDisplay ? `🌱 کوچکترین شرکت‌کننده: ${youngestDisplay}\n` : '') +
        `📑 تلاوت: از صفحه ${fmt(rec.startPage)} (${startSurah}) تا صفحه ${fmt(rec.endPage)} (${endSurah})\n` +
        (rec.summary ? `📝 خلاصه جلسه: ${getLocalizedText(rec.summary, language)}` : '');

    navigator.clipboard?.writeText(text).then(() => {
      setCopiedReportId(rec.id);
      setTimeout(() => setCopiedReportId(null), 2500);
    }).catch(() => {});
  };

  // Advance to next week's session
  const confirmAndAdvanceToNextSession = async () => {
    const nextStart = session.nextWeekStartPage || (session.endPage ? Math.min(604, session.endPage + 1) : Math.min(604, session.startPage + 12));
    const pace = computeArchivePacePages(reportsArchive);
    const nextEnd = Math.min(604, nextStart + pace - 1);
    const nextSurah = getSurahByPage(nextStart);
    const nextJuz = getJuzByPage(nextStart);
    const nextNum = (session.sessionNumber || reportsArchive.length || 1) + 1;

    setConfirmAdvanceSession(false);
    setIsSaving(true);
    if (isMeaningfulHostName(session.hostName)) {
      await markMatchingVolunteersCompleted(session.hostName, session.hostMemberId);
    }

    const nextSession: QuranGatheringSession = {
      id: 'current-session',
      sessionNumber: nextNum,
      title: `محفل نورانی قرآن کریم خاندان - جلسه ${nextNum}`,
      hostName: '',
      hostMemberId: '',
      hostPhone: '',
      location: '',
      dateStr: '',
      timeStr: '',
      isHostConfirmed: false,
      hostStatus: 'pending',
      startPage: nextStart,
      endPage: nextEnd,
      nextWeekStartPage: nextEnd >= 604 ? 1 : nextEnd + 1,
      currentJuz: nextJuz,
      surahName: `سوره مبارکه ${nextSurah.name}`,
      totalAttended: 0,
      isFinished: false,
      participants: [],
      updatedAt: new Date().toISOString(),
    };

    await saveQuranSessionBr(nextSession);
    setRawSession(nextSession);
    setIsSaving(false);
    setSaveSuccessMsg(tr(
      `جلسه ${fmt(nextNum)} با شروع از صفحه ${fmt(nextStart)} با موفقیت ایجاد شد.`,
      `تم إنشاء الجلسة ${fmt(nextNum)} بدءاً من الصفحة ${fmt(nextStart)} بنجاح.`,
      `Session #${fmt(nextNum)} created starting at page ${fmt(nextStart)}.`
    ));
    setTimeout(() => setSaveSuccessMsg(null), 4000);
  };

  // Generate WhatsApp Share text for family groups
  const generateWhatsAppShareText = () => {
    const hasHost = isMeaningfulHostName(session.hostName);
    const hostText = hasHost ? getResolvedSessionHostName(session) : tr('در انتظار اعلام داوطلب میزبانی', 'بانتظار إعلان متطوع للاستضافة', 'Awaiting volunteer host');
    const locationText = session.location && session.location.trim()
      ? getLocalizedText(session.location, language)
      : tr('پس از تعیین میزبان اعلام خواهد شد', 'سيُعلن عنه بعد تحديد المضيف', 'To be announced once host confirms');
    const dateTimeText = (session.dateStr && session.dateStr.trim())
      ? `${getLocalizedText(session.dateStr, language)} ${session.timeStr ? `- ${getLocalizedText(session.timeStr, language)}` : ''}`
      : tr('پس از تعیین میزبان اعلام خواهد شد', 'سيُعلن عنه بعد تحديد المضيف', 'To be announced once host confirms');

    const surahDisplay = getLocalizedText(session.surahName || quranProgress.surah.name, language);
    const text = language === 'en'
      ? `🌸 *Weekly Quran Gathering - Seddiqi Family of Karyan* 🌸
📜 Session #${fmt(session.sessionNumber || 'Weekly')}
🕌 Host This Week: ${hostText}
📍 Location: ${locationText}
⏰ Time: ${dateTimeText}

📖 *Recitation Progress (${fmt(quranProgress.percent)}% Complete):*
• Starting Page: Page ${fmt(session.startPage)}${session.endPage ? ` to ${fmt(session.endPage)}` : ''} (Juz ${fmt(session.currentJuz || quranProgress.juz)} - ${surahDisplay})
• Confirmed Guests So Far: ${fmt(totalAttendingGuests)}

✨ Please RSVP or volunteer to host via the Family Tree portal:
${window.location.origin}`
      : language === 'ar'
      ? `🌸 *المحفل الأسبوعي لتلاوة القرآن الكريم - عائلة صديقي كاريان* 🌸
📜 الجلسة رقم: ${fmt(session.sessionNumber || 'الأسبوعية')}
🕌 مضيف هذا الأسبوع: ${hostText}
📍 المكان: ${locationText}
⏰ الموعد: ${dateTimeText}

📖 *حالة الختمة (${fmt(quranProgress.percent)}٪ مكتمل):*
• صفحة البداية: صفحة ${fmt(session.startPage)}${session.endPage ? ` إلى ${fmt(session.endPage)}` : ''} (الجزء ${fmt(session.currentJuz || quranProgress.juz)} - ${surahDisplay})
• عدد المؤكدين حتى الآن: ${fmt(totalAttendingGuests)} شخصاً

✨ يرجى تسجيل الحضور أو التطوع للاستضافة عبر بوابة شجرة العائلة:
${window.location.origin}`
      : `🌸 *محفل هفتگی تلاوت قرآن کریم خاندان صدیقی کاریان* 🌸
📜 جلسه شماره: ${fmt(session.sessionNumber || 'هفتگی')}
🕌 میزبان این هفته: ${hostText}
📍 مکان: ${locationText}
⏰ زمان: ${dateTimeText}

📖 *وضعیت تلاوت و پیشرفت ختم (${fmt(quranProgress.percent)}٪ تکمیل):*
• صفحه شروع: صفحه ${fmt(session.startPage)}${session.endPage ? ` تا ${fmt(session.endPage)}` : ''} (جزء ${fmt(session.currentJuz || quranProgress.juz)} - ${surahDisplay})
• تا کنون: ${fmt(totalAttendingGuests)} نفر اعلام حضور کرده‌اند.

✨ لطفا جهت اعلام حضور یا داوطلبی میزبانی به سامانه شجره‌نامه مراجعه فرمایید:
${window.location.origin}`;
    return encodeURIComponent(text);
  };

  if (!isOpen) return null;

  return (
    <div
      dir={dir}
      className={`fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/70 backdrop-blur-sm animate-fade-in ${isRtl ? 'text-right' : 'text-left'} font-vazirmatn`}
      id="quran-gathering-modal"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[92vh] h-[90vh] sm:h-auto flex flex-col bg-white dark:bg-slate-900 border border-emerald-600/30 dark:border-emerald-500/20 rounded-3xl shadow-2xl overflow-hidden animate-scale-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="relative px-3.5 py-3 sm:px-6 sm:py-4 bg-gradient-to-l from-emerald-800 via-teal-800 to-emerald-950 text-white flex items-center justify-between gap-2 shrink-0 shadow-md">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
            <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center text-amber-300 shadow-inner shrink-0">
              <BookOpen className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                <h2 className="text-sm sm:text-lg font-black tracking-tight text-white leading-snug">
                  {tr(
                    `محفل هفتگی قرآن‌خوانی ${branch.cityName}`,
                    `مجلس تلاوة القرآن الأسبوعي – ${branch.cityName}`,
                    `Weekly Quran Gathering – ${branch.cityName}`
                  )}
                </h2>
                <span className="text-[10px] bg-amber-400 text-emerald-950 px-2 py-0.5 rounded-full font-black shadow-xs shrink-0">
                  {tr(`جلسه ${fmt(session.sessionNumber || (reportsArchive.length + 1))}`, `الجلسة ${fmt(session.sessionNumber || (reportsArchive.length + 1))}`, `Session #${fmt(session.sessionNumber || (reportsArchive.length + 1))}`)}
                </span>
              </div>
              <p className="text-[11px] text-emerald-100/85 font-semibold mt-0.5 truncate">
                {isCustomBranch && branch.regionLabel
                  ? `${branch.regionLabel} • ${tr('تلاوت کلام‌الله و صله رحم', 'تلاوة كتاب الله وصلة الرحم', 'Reciting the Holy Quran')}`
                  : tr('تلاوت کلام‌الله و صله رحم', 'تلاوة كتاب الله وصلة الرحم', 'Reciting the Holy Quran & Strengthening Family Bonds')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {isCustomBranch && (
              <button
                type="button"
                onClick={() => {
                  if (branchMgrUnlocked) {
                    setBranchManagerToken('quran', branch.id, '');
                    setBranchMgrUnlocked(false);
                  } else {
                    setShowBranchAuthForm((v) => !v);
                    setBranchAuthErr('');
                  }
                }}
                className={`px-2 py-1.5 sm:px-2.5 sm:py-2 rounded-xl text-[10px] sm:text-[11px] font-bold border transition-all cursor-pointer whitespace-nowrap ${
                  branchMgrUnlocked
                    ? 'bg-amber-400 text-emerald-950 border-amber-300'
                    : 'bg-white/10 hover:bg-white/20 text-white border-white/20'
                }`}
              >
                {branchMgrUnlocked
                  ? tr('خروج مدیر', 'خروج المدير', 'Lock')
                  : tr('ورود مدیر', 'دخول المدير', 'Manager')}
              </button>
            )}
            <a
              href={`https://api.whatsapp.com/send?text=${generateWhatsAppShareText()}`}
              target="_blank"
              rel="noopener noreferrer"
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-emerald-100 hover:text-white transition-all text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              title={tr('اشتراک‌گذاری در واتساپ فامیل', 'مشاركة عبر واتساب العائلة', 'Share on Family WhatsApp')}
            >
              <Share2 className="w-4 h-4 text-emerald-200" />
              <span className="hidden sm:inline">{tr('ارسال در واتساپ', 'إرسال عبر واتساب', 'Share on WhatsApp')}</span>
            </a>
            <button
              onClick={onClose}
              className="p-1.5 sm:p-2 rounded-xl hover:bg-white/15 text-white/80 hover:text-white transition-colors cursor-pointer"
              aria-label={tr('بستن', 'إغلاق', 'Close')}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Multi-Branch / City Selector Bar */}
        <div className="bg-emerald-950 px-2.5 sm:px-5 py-2 border-b border-emerald-800/70 shrink-0 relative z-10 w-full space-y-2">
          <RegionalBranchBar
            module="quran"
            branches={branches}
            activeBranch={branch}
            onSelectBranch={onSelectBranch}
            language={language}
            accent="emerald"
            compact
          />
          {isCustomBranch && showBranchAuthForm && !branchMgrUnlocked && (
            <form onSubmit={handleBranchPassSubmit} className="flex flex-wrap items-center gap-2 bg-white/10 border border-white/20 rounded-xl px-3 py-2">
              <input
                type="password"
                value={branchPassInput}
                onChange={(e) => setBranchPassInput(e.target.value)}
                placeholder={tr('رمز مدیر این شعبه یا مدیر ارشد...', 'كلمة مرور مدير الفرع...', 'Branch or Super Admin passcode...')}
                className="flex-1 min-w-[160px] rounded-lg bg-white text-slate-900 px-3 py-1.5 text-xs outline-none"
              />
              <button
                type="submit"
                disabled={branchAuthBusy}
                className="px-3.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-emerald-950 text-xs font-extrabold cursor-pointer"
              >
                {branchAuthBusy ? '...' : tr('ورود', 'دخول', 'Unlock')}
              </button>
              {branchAuthErr && <span className="w-full text-[11px] text-amber-200 font-semibold">{branchAuthErr}</span>}
            </form>
          )}
        </div>

        {/* Success Alert Banner */}
        {saveSuccessMsg && (
          <div className="px-5 py-2.5 bg-emerald-50 dark:bg-emerald-950/60 border-b border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs font-bold flex items-center justify-between animate-fade-in">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{saveSuccessMsg}</span>
            </div>
            <button onClick={() => setSaveSuccessMsg(null)} className="text-emerald-600 hover:text-emerald-800 cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Inline Validation / Error Banner */}
        {formErrorMsg && (
          <div className="px-5 py-2.5 bg-rose-50 dark:bg-rose-950/60 border-b border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-bold flex items-center justify-between animate-fade-in">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{formErrorMsg}</span>
            </div>
            <button onClick={() => setFormErrorMsg(null)} className="text-rose-600 hover:text-rose-800 cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Tab Navigation */}
        <div className="flex items-center gap-1.5 px-4 pt-3 pb-2 bg-slate-50 dark:bg-slate-900/90 border-b border-slate-200 dark:border-slate-800 overflow-x-auto scrollbar-none text-xs font-bold shrink-0">
          <button
            onClick={() => setActiveTab('session')}
            className={`px-3.5 py-2 rounded-xl flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'session'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800'
            }`}
          >
            <Home className="w-3.5 h-3.5" />
            <span>{tr('جلسه جاری و اعلام حضور', 'الجلسة الحالية وتسجيل الحضور', 'Current Session & RSVP')}</span>
            <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-white/20 text-white font-black">
              {fmt(session.participants?.length || 0)}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('report')}
            className={`px-3.5 py-2 rounded-xl flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'report'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800'
            }`}
          >
            <Archive className="w-3.5 h-3.5" />
            <span>{tr('ثبت گزارش و آرشیو جلسات', 'التقارير وأرشيف الجلسات', 'Reports & Archive')}</span>
            {reportsArchive.length > 0 && (
              <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-black ${
                activeTab === 'report'
                  ? 'bg-white/20 text-white'
                  : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
              }`}>
                {fmt(reportsArchive.length)}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('volunteer')}
            className={`px-3.5 py-2 rounded-xl flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'volunteer'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>
              {volunteers.length > 0
                ? tr('ثبت داوطلبی برای هفته‌های بعد', 'التطوع للاستضافة في الأسابيع القادمة', 'Volunteer for Upcoming Weeks')
                : tr('ثبت داوطلبی برای جلسه قرآن‌خوانی', 'التطوع لاستضافة جلسة القرآن', 'Volunteer to Host')}
            </span>
            {volunteers.length > 0 && (
              <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-amber-400 text-slate-900 font-black">
                {fmt(volunteers.length)}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('progress')}
            className={`px-3.5 py-2 rounded-xl flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'progress'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800'
            }`}
          >
            <Award className="w-3.5 h-3.5" />
            <span>{tr(`پیشرفت ختم قرآن (${fmt(quranProgress.percent)}٪)`, `تقدم الختمة (${fmt(quranProgress.percent)}٪)`, `Khatm Progress (${fmt(quranProgress.percent)}%)`)}</span>
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-6 pb-28 touch-pan-y">
          {/* TAB 1: Active Session & RSVP */}
          {activeTab === 'session' && (
            <div className="space-y-6">
              {/* Host and Session Overview Card */}
              {(() => {
                const isHostAnnounced = Boolean(
                  isMeaningfulHostName(session.hostName) && session.hostStatus !== 'rejected'
                );
                const hasDate = Boolean(
                  session.dateStr &&
                  session.dateStr.trim() &&
                  session.dateStr.trim() !== 'پنجشنبه این هفته - بعد از نماز عشاء' &&
                  !session.dateStr.includes('هفته آینده')
                );
                const hasTime = Boolean(
                  session.timeStr &&
                  session.timeStr.trim() &&
                  session.timeStr.trim() !== 'ساعت ۲۰:۳۰ الی ۲۲:۰۰'
                );
                const hasLocation = Boolean(
                  session.location &&
                  session.location.trim() &&
                  !session.location.includes('عبدالحمید')
                );
                const displayHostName = isHostAnnounced ? getResolvedSessionHostName(session) : '';
                const displaySurah = getLocalizedText(session.surahName || quranProgress.surah.name, language);
                const plannedEndPage = Math.min(604, Math.max(session.startPage, session.endPage || session.startPage + 11));
                const quickHostFiltered = allMembersList
                  .filter((m) => !m.isDeceased && !isMemberMasked(m))
                  .filter((m) => !quickHostSearch.trim() || matchesMemberLocalizedQuery(m, quickHostSearch.trim(), members))
                  .slice(0, 10);

                return (
                  <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-50 via-teal-50/50 to-amber-50/40 dark:from-slate-800 dark:via-emerald-950/20 dark:to-slate-800 border border-emerald-200/80 dark:border-emerald-800/60 p-4 sm:p-6 shadow-sm space-y-4">
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-emerald-100 dark:border-emerald-900/60 pb-4">
                      <div className="flex items-center gap-3">
                        <div className={`w-12 h-12 rounded-2xl flex items-center justify-center font-black text-lg shadow-md shrink-0 ${
                          isHostAnnounced
                            ? 'bg-emerald-600 text-white'
                            : 'bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-300 dark:border-amber-700'
                        }`}>
                          {isHostAnnounced ? (
                            displayHostName.charAt(0) || tr('م', 'م', 'H')
                          ) : (
                            <Sparkles className="w-6 h-6 text-amber-600 dark:text-amber-400" />
                          )}
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[11px] font-extrabold text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                              <Award className="w-3.5 h-3.5" />
                              <span>{tr(`میزبان جلسه ${fmt(session.sessionNumber)}:`, `مضيف الجلسة ${fmt(session.sessionNumber)}:`, `Host (Session #${fmt(session.sessionNumber)}):`)}</span>
                            </span>
                            {isHostAnnounced && (
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700 font-black">
                                {tr('✓ تایید شده', '✓ مؤكد', '✓ Confirmed')}
                              </span>
                            )}
                          </div>
                          {isHostAnnounced ? (
                            <>
                              <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-slate-100 mt-0.5">
                                {displayHostName}
                              </h3>
                              {session.hostPhone &&
                                !(session.hostMemberId && members[session.hostMemberId] && isMemberMasked(members[session.hostMemberId])) && (
                                <div className="text-[11px] text-slate-600 dark:text-slate-400 flex items-center gap-1 mt-0.5">
                                  <Phone className="w-3 h-3 text-emerald-600" />
                                  <span>{tr('تماس:', 'للتواصل:', 'Contact:')} <span dir="ltr">{fmt(session.hostPhone)}</span></span>
                                </div>
                              )}
                            </>
                          ) : (
                            <div className="space-y-0.5">
                              <h3 className="text-sm sm:text-base font-black text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                                <span>{tr('در انتظار اعلام داوطلب میزبانی', 'بانتظار إعلان متطوع للاستضافة', 'Awaiting Volunteer Host')}</span>
                              </h3>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-bold">
                                {tr('به‌محض تعیین میزبان، زمان، مکان و برنامه جلسه ثبت و نمایش داده می‌شود', 'بمجرد تحديد المضيف، يتم عرض تفاصيل الجلسة والموعد والمكان', 'Session details, schedule, and location appear once a host is assigned')}
                              </p>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {isHostAnnounced && hasDate && (
                          <div className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800/80 text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 shadow-2xs">
                            <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                            <span>{fmt(getLocalizedText(session.dateStr, language))}</span>
                          </div>
                        )}
                        {isHostAnnounced && hasTime && (
                          <div className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800/80 text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 shadow-2xs">
                            <Clock className="w-3.5 h-3.5 text-emerald-600" />
                            <span>{fmt(getLocalizedText(session.timeStr, language))}</span>
                          </div>
                        )}
                        {(!isHostAnnounced || (!hasDate && !hasTime)) && (
                          <div className="px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/60 text-xs font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5 shadow-2xs">
                            <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                            <span>{tr('تاریخ و زمان: پس از اعلام میزبان مشخص خواهد شد', 'التاريخ والوقت: سيُحدد بعد إعلان المضيف', 'Date & Time: Announced once host confirms')}</span>
                          </div>
                        )}
                        {!isHostAnnounced && (
                          <button
                            type="button"
                            onClick={() => {
                              setVolunteerScope('current');
                              setActiveTab('volunteer');
                            }}
                            className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-sm flex items-center gap-1.5 cursor-pointer transition-all active:scale-95"
                          >
                            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                            <span>{tr('داوطلب میزبانی این جلسه شوید', 'تطوّع لاستضافة هذه الجلسة', 'Volunteer to Host This Session')}</span>
                          </button>
                        )}
                        {effectiveIsAdmin && (
                          <button
                            type="button"
                            onClick={() => {
                              setShowQuickHostAssign((prev) => !prev);
                              if (!quickHostName && isHostAnnounced) {
                                setQuickHostName(getResolvedSessionHostName(session) || session.hostName || '');
                                if (session.hostMemberId) setQuickHostMemberId(session.hostMemberId);
                                setQuickHostPhone(session.hostPhone || '');
                                setQuickHostLocation(session.location || '');
                                setQuickHostDate(session.dateStr || '');
                                setQuickHostTime(session.timeStr || popularTimes[0]);
                              }
                            }}
                            className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-emerald-100 dark:hover:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-700 text-xs font-black flex items-center gap-1.5 cursor-pointer transition-all"
                          >
                            <Sliders className="w-3.5 h-3.5 text-emerald-600" />
                            <span>
                              {isHostAnnounced
                                ? tr('تغییر میزبان', 'تغيير المضيف', 'Change Host')
                                : tr('تعیین مستقیم میزبان', 'تعيين المضيف مباشرة', 'Assign Host')}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Admin Inline Host Specification Panel */}
                    {effectiveIsAdmin && showQuickHostAssign && (
                      <div className="bg-white/95 dark:bg-slate-900/95 border-2 border-emerald-400 dark:border-emerald-700 rounded-2xl p-3.5 space-y-3 animate-fade-in">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-xs font-black text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                            <UserCheck className="w-4 h-4 text-emerald-600" />
                            <span>
                              {tr(
                                `تعیین میزبان جلسه ${fmt(session.sessionNumber)}:`,
                                `تعيين مضيف الجلسة ${fmt(session.sessionNumber)}:`,
                                `Assign Host for Session #${fmt(session.sessionNumber)}:`
                              )}
                            </span>
                          </span>
                          <div className="flex items-center gap-2">
                            {onOpenManagement && (
                              <button
                                type="button"
                                onClick={onOpenManagement}
                                className="text-[10.5px] font-bold text-emerald-700 dark:text-emerald-300 hover:underline cursor-pointer"
                              >
                                {tr('پنل مدیریت کامل', 'لوحة الإدارة', 'Full Admin Panel')}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setShowQuickHostAssign(false)}
                              className="p-1 text-slate-400 hover:text-rose-500 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                          <div className="space-y-1">
                            <input
                              type="text"
                              value={quickHostSearch}
                              onChange={(e) => setQuickHostSearch(e.target.value)}
                              placeholder={tr('جستجوی سریع عضو از شجره‌نامه...', 'بحث سريع في الشجرة...', 'Search member in tree...')}
                              className="w-full p-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl font-bold"
                            />
                            {quickHostSearch.trim() && (
                              <div className="max-h-28 overflow-y-auto bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-1 space-y-0.5">
                                {quickHostFiltered.map((m) => (
                                  <button
                                    key={m.id}
                                    type="button"
                                    onClick={() => {
                                      setQuickHostMemberId(m.id);
                                      setQuickHostName(getMemberDisplayName(m));
                                      if (m.phone) setQuickHostPhone(m.phone);
                                      if (!quickHostLocation && (m.currentResidence || m.birthPlace)) {
                                        setQuickHostLocation((m.currentResidence || m.birthPlace || '').trim());
                                      }
                                      setQuickHostSearch('');
                                    }}
                                    className={`w-full px-2 py-1.5 rounded-lg hover:bg-emerald-50 dark:hover:bg-emerald-950/50 ${isRtl ? 'text-right' : 'text-left'} text-xs font-bold cursor-pointer`}
                                  >
                                    {getMemberDisplayName(m)}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                          <input
                            type="text"
                            value={quickHostName}
                            onChange={(e) => {
                              setQuickHostName(e.target.value);
                              if (quickHostMemberId) setQuickHostMemberId('');
                            }}
                            placeholder={tr('نام کامل میزبان *', 'الاسم الكامل للمضيف *', 'Host Full Name *')}
                            className="w-full p-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl font-bold"
                          />
                          <input
                            type="text"
                            value={quickHostDate}
                            onChange={(e) => setQuickHostDate(e.target.value)}
                            placeholder={tr('روز و تاریخ (مثلاً پنجشنبه این هفته)', 'اليوم والتاريخ', 'Date (e.g. This Thursday)')}
                            className="w-full p-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl font-bold"
                          />
                          <input
                            type="text"
                            value={quickHostTime}
                            onChange={(e) => setQuickHostTime(e.target.value)}
                            placeholder={tr('ساعت (مثلاً ۲۰:۳۰ شب)', 'الوقت', 'Time (e.g. 20:30)')}
                            className="w-full p-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl font-bold"
                          />
                          <input
                            type="text"
                            value={quickHostLocation}
                            onChange={(e) => setQuickHostLocation(e.target.value)}
                            placeholder={tr('مکان / نشانی برگزاری', 'المكان / العنوان', 'Venue / Address')}
                            className="w-full p-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl font-bold"
                          />
                          <input
                            type="text"
                            dir="ltr"
                            value={quickHostPhone}
                            onChange={(e) => setQuickHostPhone(e.target.value)}
                            placeholder={tr('شماره تماس (اختیاری)', 'رقم الهاتف', 'Phone (optional)')}
                            className="w-full p-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl font-bold"
                          />
                        </div>

                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            disabled={isSaving || !quickHostName.trim()}
                            onClick={() =>
                              handleAssignHostToSession({
                                name: quickHostName,
                                memberId: quickHostMemberId,
                                phone: quickHostPhone,
                                location: quickHostLocation,
                                dateStr: quickHostDate,
                                timeStr: quickHostTime,
                              })
                            }
                            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-black shadow-sm cursor-pointer flex items-center gap-1.5"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            <span>{tr('ثبت و تایید میزبان', 'تثبيت وتأكيد المضيف', 'Confirm Host')}</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Location and Quran Pages Bar */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="flex items-start gap-2.5">
                        <MapPin className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <div>
                          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 block">
                            {tr('نشانی و مکان برگزاری:', 'العنوان ومكان الانعقاد:', 'Venue & Location:')}
                          </span>
                          <span className="text-xs font-extrabold text-slate-900 dark:text-slate-100">
                            {isHostAnnounced && hasLocation
                              ? getLocalizedText(session.location, language)
                              : tr('پس از اعلام داوطلب میزبانی تعیین خواهد شد', 'سيُحدد بعد إعلان المتطوع للاستضافة', 'To be set once volunteer host confirms')}
                          </span>
                        </div>
                      </div>

                      <div className="bg-white/90 dark:bg-slate-900/90 rounded-2xl p-3 border border-emerald-200 dark:border-emerald-800/60 space-y-2">
                        <div className="flex items-center justify-between text-xs font-extrabold text-emerald-950 dark:text-emerald-100 gap-2 flex-wrap">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <BookOpen className="w-4 h-4 text-emerald-600" />
                            <span>{tr(`تلاوت جلسه ${fmt(session.sessionNumber)}:`, `تلاوة الجلسة ${fmt(session.sessionNumber)}:`, `Session #${fmt(session.sessionNumber)}:`)}</span>
                            <span className="px-2 py-0.5 rounded-lg bg-emerald-600 text-white font-black text-xs">
                              {tr(`ص ${fmt(session.startPage)} تا ${fmt(plannedEndPage)}`, `ص ${fmt(session.startPage)} إلى ${fmt(plannedEndPage)}`, `p.${fmt(session.startPage)}–${fmt(plannedEndPage)}`)}
                            </span>
                          </div>
                          <span className="text-[11px] text-slate-600 dark:text-slate-400 font-bold">
                            {tr(`جزء ${fmt(session.currentJuz || quranProgress.juz)}`, `الجزء ${fmt(session.currentJuz || quranProgress.juz)}`, `Juz ${fmt(session.currentJuz || quranProgress.juz)}`)} • {displaySurah}
                          </span>
                        </div>

                        {/* Progress Bar of Quran (604 pages synced with Archive) */}
                        <div>
                          <div className="w-full bg-slate-200 dark:bg-slate-700 h-2 rounded-full overflow-hidden">
                            <div
                              className="bg-gradient-to-l from-emerald-500 to-teal-400 h-full rounded-full transition-all duration-500"
                              style={{ width: `${quranProgress.percent}%` }}
                            />
                          </div>
                          <div className="flex justify-between text-[10px] text-slate-600 dark:text-slate-400 mt-1 font-bold gap-2 flex-wrap">
                            <span>
                              {quranProgress.latestReport
                                ? tr(`آخرین آرشیو: جلسه ${fmt(quranProgress.latestReport.sessionNumber || quranProgress.sessionsCount)} (ص ${fmt(quranProgress.latestReport.endPage)})`, `آخر أرشيف: ص ${fmt(quranProgress.latestReport.endPage)}`, `Last archived: p.${fmt(quranProgress.latestReport.endPage)}`)
                                : tr('شروع ختم (صفحه ۱)', 'بداية الختمة (صفحة ١)', 'Start (Page 1)')}
                            </span>
                            <span>{tr(`${fmt(quranProgress.percent)}٪ تکمیل (${fmt(quranProgress.completedPages)} از ۶۰۴)`, `${fmt(quranProgress.percent)}٪ مكتمل (${fmt(quranProgress.completedPages)} من ٦٠٤)`, `${fmt(quranProgress.percent)}% (${fmt(quranProgress.completedPages)}/604)`)}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* RSVP Form with Search by Name & Father's Name */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-5 bg-slate-50 dark:bg-slate-800/60 p-4 sm:p-5 rounded-3xl border border-slate-200 dark:border-slate-700/60 space-y-4">
                  <div className="flex items-center gap-2 pb-2 border-b border-slate-200 dark:border-slate-700">
                    <div className="w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 flex items-center justify-center">
                      <UserCheck className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-sm font-black text-slate-900 dark:text-slate-100">
                        {tr('اعلام آمادگی و حضور در جلسه', 'تأكيد الحضور في الجلسة', 'Session Attendance RSVP')}
                      </h4>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {tr('جستجو با نام و نام پدر جهت سهولت انتخاب', 'البحث بالاسم واسم الأب لتسهيل الاختيار', "Search by name or father's name")}
                      </p>
                    </div>
                  </div>

                  <form onSubmit={handleRegisterParticipant} className="space-y-3.5">
                    {/* Live Member Search with Father's Name */}
                    <div className="space-y-2">
                      <label className="block text-xs font-black text-slate-800 dark:text-emerald-300">
                        {tr('جستجوی شخص یا نام پدر از شجره‌نامه:', 'ابحث عن الشخص أو اسم الأب من الشجرة:', 'Search Member or Father from Tree:')}
                      </label>

                      {selectedMemberId && members[selectedMemberId] ? (
                        <div className="p-3.5 rounded-2xl bg-gradient-to-r from-emerald-800 via-teal-800 to-emerald-900 border-2 border-emerald-400 text-white flex items-center justify-between text-xs shadow-md animate-in fade-in">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-10 h-10 rounded-xl bg-amber-400 text-emerald-950 font-black flex items-center justify-center text-sm shadow-sm shrink-0">
                              <CheckCircle2 className="w-5 h-5 text-emerald-950" />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-black text-white text-sm block truncate">
                                  {getSafeMemberName(members[selectedMemberId])}
                                </span>
                                <span className="text-[10px] bg-amber-400 text-slate-950 font-black px-2 py-0.5 rounded-full shadow-2xs">
                                  {tr('عضو انتخاب‌شده', 'العضو المختار', 'Selected Member')}
                                </span>
                              </div>
                              {members[selectedMemberId].fatherId && members[members[selectedMemberId].fatherId] ? (
                                <span className="text-xs text-amber-200 font-extrabold block mt-0.5">
                                  {tr('فرزند:', 'ابن/ابنة:', 'Child of:')} {getSafeMemberName(members[members[selectedMemberId].fatherId])}
                                </span>
                              ) : (
                                <span className="text-[11px] text-emerald-200 font-bold block mt-0.5">
                                  {tr('عضو ثبت‌شده در شجره‌نامه', 'عضو مسجل في الشجرة', 'Registered Tree Member')}
                                </span>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedMemberId('');
                              setParticipantName('');
                              setParticipantFatherName('');
                            }}
                            className="px-3 py-1.5 text-xs bg-amber-400 hover:bg-amber-300 text-emerald-950 rounded-xl font-black cursor-pointer transition-all shrink-0 shadow-sm"
                          >
                            {tr('تغییر انتخاب', 'تغيير الاختيار', 'Change')}
                          </button>
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          <div className="relative">
                            <input
                              type="text"
                              value={memberSearchQuery}
                              onChange={(e) => setMemberSearchQuery(e.target.value)}
                              placeholder={tr('نام یا نام پدر را تایپ کنید... (مثلاً: عبدالخالق)', 'اكتب الاسم أو اسم الأب... (مثال: عبد الخالق)', 'Type name or father’s name...')}
                              className={`w-full ${isRtl ? 'pl-8 pr-3' : 'pr-8 pl-3'} py-2 text-xs bg-white dark:bg-slate-800 border-2 border-slate-300 dark:border-slate-600 rounded-xl text-slate-900 dark:text-emerald-100 placeholder-slate-400 font-bold focus:border-emerald-500 focus:outline-none`}
                            />
                            <Search className={`w-3.5 h-3.5 text-slate-400 absolute ${isRtl ? 'left-2.5' : 'right-2.5'} top-2.5 pointer-events-none`} />
                          </div>

                          {/* Quick selection results cards */}
                          <div className="max-h-36 overflow-y-auto space-y-1 border border-slate-200 dark:border-slate-700 rounded-xl p-1 bg-white/80 dark:bg-slate-800/80">
                            {filteredParticipants.slice(0, 15).map((m) => {
                              const father = m.fatherId && members[m.fatherId] ? members[m.fatherId] : null;
                              const safeName = getSafeMemberName(m);
                              const fatherFirst = father ? (getLocalizedMemberFirstLast(father, language).firstName || getLocalizedText(father.firstName, language)) : '';
                              return (
                                <button
                                  key={m.id}
                                  type="button"
                                  onClick={() => {
                                    setSelectedMemberId(m.id);
                                    setParticipantName(safeName);
                                    if (fatherFirst) setParticipantFatherName(fatherFirst);
                                  }}
                                  className={`w-full p-2 ${isRtl ? 'text-right' : 'text-left'} rounded-lg hover:bg-emerald-50 dark:hover:bg-emerald-950/50 flex items-center justify-between text-xs transition-colors cursor-pointer group`}
                                >
                                  <span className="font-black text-slate-900 dark:text-slate-100 group-hover:text-emerald-700 dark:group-hover:text-emerald-300">
                                    {safeName}
                                  </span>
                                  {fatherFirst ? (
                                    <span className="text-[10px] text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60 px-1.5 py-0.5 rounded-md font-bold">
                                      {tr(`فرزند ${fatherFirst}`, `ابن/ابنة ${fatherFirst}`, `c/o ${fatherFirst}`)}
                                    </span>
                                  ) : (
                                    <span className="text-[10px] text-slate-400">{tr('عضو خاندان', 'عضو العائلة', 'Family Member')}</span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Manual Name & Father Name Inputs */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      <div>
                        <label className="block text-[11px] font-extrabold text-slate-700 dark:text-slate-300 mb-1">
                          {tr('نام و نام خانوادگی:', 'الاسم الكامل:', 'Full Name:')} <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          required={!selectedMemberId}
                          value={participantName}
                          onChange={(e) => setParticipantName(e.target.value)}
                          placeholder={tr('مثال: عبدالخالق صدیقی', 'مثال: عبد الخالق الصديقي', 'e.g., Abdalkhaleq Seddiqi')}
                          className="w-full p-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 font-bold focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-extrabold text-slate-700 dark:text-slate-300 mb-1">
                          {tr('نام پدر:', 'اسم الأب:', "Father's Name:")}
                        </label>
                        <input
                          type="text"
                          value={participantFatherName}
                          onChange={(e) => setParticipantFatherName(e.target.value)}
                          placeholder={tr('مثال: مرحوم عبدالله', 'مثال: المرحوم عبد الله', 'e.g., Late Abdullah')}
                          className="w-full p-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 font-bold focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-extrabold text-slate-700 dark:text-slate-300 mb-1">
                          {tr('تعداد حاضرین (نفرات):', 'عدد الحضور (الأشخاص):', 'Party Size (Guests):')}
                        </label>
                        <input
                          type="number"
                          min="1"
                          max="15"
                          value={guestCount}
                          onChange={(e) => setGuestCount(Math.max(1, parseInt(e.target.value) || 1))}
                          className="w-full p-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl text-slate-900 dark:text-slate-100 font-black text-center focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-extrabold text-slate-700 dark:text-slate-300 mb-1">
                          {tr('شماره تماس (اختیاری):', 'رقم الهاتف (اختياري):', 'Phone (Optional):')}
                        </label>
                        <input
                          type="tel"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder={tr('۰۹۱۷...', '٠٩١٧...', '+98 917...')}
                          dir="ltr"
                          className={`w-full p-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 font-bold ${isRtl ? 'text-right' : 'text-left'} focus:ring-2 focus:ring-emerald-500`}
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-extrabold text-slate-700 dark:text-slate-300 mb-1">
                        {tr('توضیحات یا پیام کوتاه:', 'ملاحظات أو رسالة قصيرة:', 'Note or Message:')}
                      </label>
                      <input
                        type="text"
                        value={participantNote}
                        onChange={(e) => setParticipantNote(e.target.value)}
                        placeholder={tr('مثال: به همراه فرزندان شرکت می‌کنیم', 'مثال: سنحضر برفقة الأبناء', 'e.g., Attending with children')}
                        className="w-full p-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>

                    {/* Target Week Selection */}
                    <div className="bg-emerald-50/80 dark:bg-emerald-950/40 p-3 rounded-2xl border border-emerald-300 dark:border-emerald-700 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-[11px] font-black text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                          <span>{tr('قید زمان حضور / ثبت داوطلبی برای هفته‌های آینده:', 'تحديد موعد الحضور / الأسابيع القادمة:', 'Attendance Week / Future Schedule:')}</span>
                        </label>
                        <span className={`text-[10px] px-2 py-0.5 rounded-full font-black shrink-0 ${
                          participantTargetWeek === 'current'
                            ? 'bg-emerald-600 text-white'
                            : 'bg-amber-500 text-slate-950'
                        }`}>
                          {participantTargetWeek === 'current'
                            ? tr('همین هفته', 'هذا الأسبوع', 'This Week')
                            : tr('قید: هفته‌های بعد', 'الأسابيع القادمة', 'Future Week')}
                        </span>
                      </div>
                      
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                        {[
                          { id: 'current', label: tr('جلسه همین هفته', 'جلسة هذا الأسبوع', 'This Week') },
                          { id: 'next_week', label: tr('هفته آینده (جلسه بعد)', 'الأسبوع القادم', 'Next Week') },
                          { id: '2_weeks', label: tr('۲ هفته بعد', 'بعد أسبوعين', '2 Weeks') },
                          { id: '3_weeks', label: tr('۳ هفته بعد', 'بعد ٣ أسابيع', '3 Weeks') },
                        ].map((w) => (
                          <button
                            key={w.id}
                            type="button"
                            onClick={() => setParticipantTargetWeek(w.id)}
                            className={`p-2 rounded-xl text-[11px] font-bold border transition-all cursor-pointer text-center ${
                              participantTargetWeek === w.id
                                ? 'bg-emerald-700 text-white border-emerald-600 shadow-xs ring-2 ring-emerald-400/40 font-black'
                                : 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-emerald-50'
                            }`}
                          >
                            {w.label}
                          </button>
                        ))}
                      </div>

                      {/* Custom week/date optional option */}
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setParticipantTargetWeek('custom')}
                          className={`px-2.5 py-1.5 rounded-xl text-[10.5px] font-bold border transition-all cursor-pointer shrink-0 ${
                            participantTargetWeek === 'custom'
                              ? 'bg-amber-600 text-white border-amber-500 font-black'
                              : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                          }`}
                        >
                          {tr('قید تاریخ/هفته خاص', 'تحديد تاريخ/أسبوع خاص', 'Custom Week/Date')}
                        </button>
                        {participantTargetWeek === 'custom' && (
                          <input
                            type="text"
                            value={participantTargetWeekCustom}
                            onChange={(e) => setParticipantTargetWeekCustom(e.target.value)}
                            placeholder={tr('مثال: ۴ هفته بعد یا پنجشنبه اول ماه آینده...', 'مثال: بعد ٤ أسابيع أو أول خميس بالشهر القادم...', 'e.g., 4 weeks from now or 1st Thursday...')}
                            className="flex-1 p-1.5 text-xs bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-700 rounded-xl text-slate-900 dark:text-slate-100 font-bold"
                          />
                        )}
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={isSaving}
                      className="w-full py-3 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-black text-xs rounded-xl shadow-md transition-all active:scale-95 flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                      <span>
                        {isSaving
                          ? tr('در حال ثبت...', 'جاري الحفظ...', 'Saving...')
                          : tr('ثبت قطعی اعلام آمادگی و حضور در محفل', 'تأكيد التسجيل والحضور في المحفل', 'Confirm Attendance RSVP')}
                      </span>
                    </button>
                  </form>
                </div>

                {/* List of Attending Members */}
                <div className="lg:col-span-7 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-700">
                    <div className="flex items-center gap-2">
                      <Users className="w-4 h-4 text-emerald-600" />
                      <h4 className="text-sm font-black text-slate-900 dark:text-slate-100">
                        {tr('اسامی اعلام‌آمادگی‌کنندگان محفل قرآن', 'قائمة المسجلين للحضور في المحفل', 'Confirmed Gathering Attendees')}
                      </h4>
                    </div>
                    <div className="text-xs font-black text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-1 rounded-lg border border-emerald-200 dark:border-emerald-800">
                      {tr(
                        `مجموع حاضرین: ${fmt(totalAttendingGuests)} نفر (${fmt((session.participants || []).filter(p => !isDummyParticipant(p)).length)} خانواده)`,
                        `إجمالي الحضور: ${fmt(totalAttendingGuests)} شخصاً (${fmt((session.participants || []).filter(p => !isDummyParticipant(p)).length)} عائلة)`,
                        `Total Attendees: ${fmt(totalAttendingGuests)} (${fmt((session.participants || []).filter(p => !isDummyParticipant(p)).length)} households)`
                      )}
                    </div>
                  </div>

                  {/* Filter tabs: All, This Week, Future Weeks */}
                  <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs font-bold overflow-x-auto">
                    <button
                      type="button"
                      onClick={() => setParticipantWeekFilter('all')}
                      className={`px-3 py-1 rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                        participantWeekFilter === 'all'
                          ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs font-black'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                      }`}
                    >
                      {tr('همه اعلام آمادگی‌ها', 'جميع التسجيلات', 'All RSVPs')} ({fmt((session.participants || []).filter(p => !isDummyParticipant(p)).length)})
                    </button>
                    <button
                      type="button"
                      onClick={() => setParticipantWeekFilter('current')}
                      className={`px-3 py-1 rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                        participantWeekFilter === 'current'
                          ? 'bg-emerald-600 text-white shadow-2xs font-black'
                          : 'text-slate-600 dark:text-slate-400 hover:text-emerald-700'
                      }`}
                    >
                      {tr('جلسه همین هفته', 'جلسة هذا الأسبوع', 'This Week')} ({fmt((session.participants || []).filter(p => !isDummyParticipant(p) && (!p.targetWeek || p.targetWeek === 'current')).length)})
                    </button>
                    <button
                      type="button"
                      onClick={() => setParticipantWeekFilter('future')}
                      className={`px-3 py-1 rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                        participantWeekFilter === 'future'
                          ? 'bg-amber-600 text-white shadow-2xs font-black'
                          : 'text-slate-600 dark:text-slate-400 hover:text-amber-700'
                      }`}
                    >
                      {tr('قید هفته‌های بعد', 'الأسابيع القادمة', 'Upcoming Weeks')} ({fmt((session.participants || []).filter(p => !isDummyParticipant(p) && p.targetWeek && p.targetWeek !== 'current').length)})
                    </button>
                  </div>

                  {(() => {
                    const cleanList = (session.participants || []).filter(p => !isDummyParticipant(p));
                    const filtered = cleanList.filter((p) => {
                      if (participantWeekFilter === 'current') return !p.targetWeek || p.targetWeek === 'current';
                      if (participantWeekFilter === 'future') return p.targetWeek && p.targetWeek !== 'current';
                      return true;
                    });

                    if (filtered.length === 0) {
                      return (
                        <div className="text-center py-10 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-6 space-y-2">
                          <BookOpen className="w-8 h-8 text-slate-400 mx-auto" />
                          <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                            {cleanList.length === 0 
                              ? tr('هنوز کسی اعلام حضور نکرده است. اولین نفری باشید که اعلام آمادگی می‌کند!', 'لم يسجل أحد الحضور بعد. كن أول من يبادر بالتسجيل!', 'No RSVPs yet. Be the first to register your attendance!')
                              : tr('موردی در این فیلتر یافت نشد.', 'لا توجد نتائج ضمن هذا الفلتر.', 'No entries match this filter.')}
                          </p>
                        </div>
                      );
                    }

                    return (
                      <div className={`grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[380px] overflow-y-auto ${isRtl ? 'pr-1' : 'pl-1'}`}>
                        {filtered.map((p, idx) => {
                          const isFuture = Boolean(p.targetWeek && p.targetWeek !== 'current');
                          const displayPName = p.memberId && members[p.memberId]
                            ? getMemberDisplayName(members[p.memberId])
                            : getLocalizedText(p.name, language);
                          const weekText = getTargetWeekDisplay(p.targetWeek, p.targetWeekLabel);
                          return (
                            <div
                              key={p.id || idx}
                              className={`p-3 rounded-2xl border flex items-start justify-between gap-2 shadow-2xs transition-all ${
                                isFuture
                                  ? 'bg-amber-50/50 dark:bg-amber-950/20 border-amber-300 dark:border-amber-800 hover:border-amber-500'
                                  : 'bg-white dark:bg-slate-800/90 border-slate-200/80 dark:border-slate-700/80 hover:border-emerald-400'
                              }`}
                            >
                              <div className="flex items-start gap-2.5 min-w-0">
                                <div className={`w-8 h-8 rounded-xl flex items-center justify-center font-black text-xs shrink-0 mt-0.5 ${
                                  isFuture 
                                    ? 'bg-amber-500 text-slate-950 font-black' 
                                    : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-200'
                                }`}>
                                  {displayPName.charAt(0)}
                                </div>
                                <div className="min-w-0">
                                  <div className="text-xs font-black text-slate-900 dark:text-slate-100 truncate flex items-center gap-1.5 flex-wrap">
                                    <span>{displayPName}</span>
                                    {p.status === 'confirmed' || (p.isConfirmed && p.status !== 'rejected') ? (
                                      <span className="text-[9px] px-1.5 py-0.5 rounded-md bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 font-bold border border-emerald-300">
                                        {tr('✓ تایید شده', '✓ مؤكد', '✓ Confirmed')}
                                      </span>
                                    ) : p.status === 'rejected' ? (
                                      <span className="text-[9px] px-1.5 py-0.5 rounded-md bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 font-bold border border-rose-300">
                                        {tr('✕ رد شده', '✕ مرفوض', '✕ Declined')}
                                      </span>
                                    ) : (
                                      <span className="text-[9px] px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 font-bold border border-amber-300">
                                        {tr('⏳ در انتظار', '⏳ قيد الانتظار', '⏳ Pending')}
                                      </span>
                                    )}
                                  </div>

                                  {/* Prominent Target Week Badge */}
                                  <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                                    <span className={`text-[10px] px-2 py-0.5 rounded-md font-black border flex items-center gap-1 ${
                                      isFuture
                                        ? 'bg-amber-100 text-amber-950 border-amber-400 dark:bg-amber-950/70 dark:text-amber-200 dark:border-amber-700 shadow-2xs'
                                        : 'bg-emerald-100/70 text-emerald-900 border-emerald-300 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
                                    }`}>
                                      <Calendar className="w-3 h-3 shrink-0" />
                                      <span>
                                        {isFuture
                                          ? `${tr('قید هفته‌های بعد:', 'موعد قادم:', 'Scheduled:')} ${weekText}`
                                          : `${tr('قید:', 'لـ:', 'For:')} ${weekText}`}
                                      </span>
                                    </span>
                                  </div>

                                  <div className="text-[10px] text-slate-500 dark:text-slate-400 flex items-center gap-2 mt-1 flex-wrap">
                                    <span className="font-bold text-emerald-700 dark:text-emerald-400">
                                      {p.guestCount > 1
                                        ? tr(`${fmt(p.guestCount)} نفر (با همراهان)`, `${fmt(p.guestCount)} أشخاص (مع المرافقين)`, `${fmt(p.guestCount)} guests`)
                                        : tr('۱ نفر', 'شخص واحد', '1 guest')}
                                    </span>
                                    {p.phone &&
                                      !(p.memberId && members[p.memberId] && isMemberMasked(members[p.memberId])) && (
                                      <span dir="ltr">• {fmt(p.phone)}</span>
                                    )}
                                  </div>
                                  {p.note && (
                                    <p className="text-[10px] text-slate-600 dark:text-slate-300 italic mt-0.5 line-clamp-1">
                                      «{getLocalizedText(p.note, language)}»
                                    </p>
                                  )}
                                </div>
                              </div>

                              {confirmRemoveParticipantId === p.id ? (
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => confirmAndRemoveParticipant(p.id)}
                                    className="px-2 py-0.5 bg-rose-600 hover:bg-rose-700 text-white text-[9.5px] font-black rounded-md cursor-pointer"
                                  >
                                    {tr('حذف', 'تأكيد', 'Remove')}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmRemoveParticipantId(null)}
                                    className="px-1.5 py-0.5 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[9.5px] font-bold rounded-md cursor-pointer"
                                  >
                                    {tr('لغو', 'إلغاء', 'Cancel')}
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmRemoveParticipantId(p.id)}
                                  className="text-slate-400 hover:text-rose-500 p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                                  title={tr('لغو حضور', 'إلغاء الحضور', 'Cancel RSVP')}
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: Post-Session Report Form (Current + Historical) & Archive */}
          {activeTab === 'report' && (
            <div className="space-y-6">
              {/* Top Info & Mode Switcher Bar */}
              <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <Archive className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div className="text-xs text-amber-950 dark:text-amber-200 leading-relaxed font-medium">
                    <span className="font-black block text-sm mb-0.5">
                      {tr('ثبت گزارش جلسات و آرشیو ماندگار محفل قرآن', 'تسجيل تقارير الجلسات والأرشيف الدائم', 'Session Report Registration & Archive')}
                    </span>
                    {tr(
                      'می‌توانید گزارش جلسه جاری را ثبت کنید یا جلسات قبلی و قدیمی‌تر را با تمام جزئیات (میزبان، تعداد، بزرگترین و کوچکترین فرد، صفحات قرائت‌شده و خلاصه) به آرشیو بیفزایید.',
                      'يمكنك تسجيل تقرير الجلسة الحالية أو إضافة الجلسات السابقة بكامل تفاصيلها إلى الأرشيف الدائم.',
                      'Record this week’s session report or add earlier historical gatherings directly into the permanent family archive.'
                    )}
                  </div>
                </div>

                {/* Mode Switch Buttons */}
                <div className="flex items-center gap-1.5 bg-white/90 dark:bg-slate-900 p-1 rounded-xl border border-amber-300/80 dark:border-amber-800 shrink-0 self-start sm:self-center">
                  <button
                    type="button"
                    onClick={() => switchReportMode('current')}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-black transition-all cursor-pointer flex items-center gap-1.5 ${
                      reportMode === 'current' && !editingReportId
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Bookmark className="w-3.5 h-3.5" />
                    <span>{tr('گزارش جلسه جاری', 'تقرير الجلسة الحالية', 'Current Session')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => switchReportMode('historical')}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-black transition-all cursor-pointer flex items-center gap-1.5 ${
                      reportMode === 'historical' && !editingReportId
                        ? 'bg-amber-600 text-white shadow-xs'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <History className="w-3.5 h-3.5" />
                    <span>{tr('افزودن جلسه قبلی به آرشیو', 'إضافة جلسة سابقة', 'Add Past Session')}</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* LEFT / FORM COLUMN: Record Current or Historical Session Report */}
                <form
                  onSubmit={handleSaveReport}
                  className="lg:col-span-5 bg-slate-50 dark:bg-slate-800/60 p-4 sm:p-5 rounded-3xl border border-slate-200 dark:border-slate-700/60 space-y-3.5"
                >
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-700">
                    <div className="flex items-center gap-2">
                      <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                        editingReportId
                          ? 'bg-sky-500/15 text-sky-700 dark:text-sky-400'
                          : reportMode === 'historical'
                          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
                          : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                      }`}>
                        {editingReportId ? <Edit3 className="w-4 h-4" /> : reportMode === 'historical' ? <History className="w-4 h-4" /> : <FileText className="w-4 h-4" />}
                      </div>
                      <div>
                        <h4 className="text-sm font-black text-slate-900 dark:text-slate-100">
                          {editingReportId
                            ? tr('ویرایش گزارش آرشیوشده', 'تعديل تقرير مؤرشف', 'Edit Archived Report')
                            : reportMode === 'historical'
                            ? tr('ثبت جلسه قبلی در آرشیو', 'إضافة جلسة سابقة للأرشيف', 'Log Past Session in Archive')
                            : tr(`گزارش جلسه ${fmt(session.sessionNumber || '')}`, `تقرير الجلسة ${fmt(session.sessionNumber || '')}`, `Session #${fmt(session.sessionNumber || '')} Report`)}
                        </h4>
                        <p className="text-[10.5px] text-slate-500 dark:text-slate-400 font-bold">
                          {reportMode === 'historical'
                            ? tr('ثبت سوابق جلسات گذشته بدون تغییر جلسه این هفته', 'توثيق الجلسات السابقة دون تعديل الجلسة الحالية', 'Adds to archive without changing current session')
                            : tr('ذخیره در آرشیو و بروزرسانی صفحه شروع هفته بعد', 'حفظ في الأرشيف وتحديث صفحة الأسبوع القادم', 'Saves to archive & updates next week page')}
                        </p>
                      </div>
                    </div>
                    {editingReportId && (
                      <button
                        type="button"
                        onClick={() => switchReportMode(reportMode)}
                        className="px-2.5 py-1 text-[11px] bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-lg font-bold cursor-pointer"
                      >
                        {tr('انصراف از ویرایش', 'إلغاء التعديل', 'Cancel Edit')}
                      </button>
                    )}
                  </div>

                  {/* Session Number & Date */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-extrabold text-slate-700 dark:text-slate-300 mb-1">
                        {tr('شماره جلسه:', 'رقم الجلسة:', 'Session #:')}
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="9999"
                        value={reportSessionNumber}
                        onChange={(e) => setReportSessionNumber(e.target.value)}
                        placeholder={tr('مثلاً ۵۱', 'مثال ٥١', 'e.g. 51')}
                        className="w-full p-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl text-slate-900 dark:text-slate-100 font-black text-center focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-extrabold text-slate-700 dark:text-slate-300 mb-1">
                        {tr('تاریخ برگزاری جلسه:', 'تاريخ الجلسة:', 'Session Date:')}
                      </label>
                      <input
                        type="text"
                        value={reportDateStr}
                        onChange={(e) => setReportDateStr(e.target.value)}
                        placeholder={tr('مثلاً: پنجشنبه ۸ آذر ۱۴۰۳', 'مثال: الخميس ٢٦ جمادى الأولى', 'e.g., Thursday, Nov 28')}
                        className="w-full p-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 font-bold focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                  </div>

                  {/* Host Field + Optional Family Tree Picker */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="block text-[11px] font-extrabold text-slate-700 dark:text-slate-300">
                        {tr('میزبان جلسه:', 'مضيف الجلسة:', 'Session Host:')} <span className="text-rose-500">*</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveReportPicker(activeReportPicker === 'host' ? null : 'host');
                          setReportMemberSearchQuery('');
                        }}
                        className="text-[10.5px] font-black text-emerald-700 dark:text-emerald-400 hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <Search className="w-3 h-3" />
                        <span>{activeReportPicker === 'host' ? tr('بستن لیست', 'إغلاق القائمة', 'Close List') : tr('انتخاب از شجره‌نامه', 'اختيار من الشجرة', 'Pick from Tree')}</span>
                      </button>
                    </div>
                    <input
                      type="text"
                      required
                      value={reportHostName}
                      onChange={(e) => {
                        setReportHostName(e.target.value);
                        if (reportHostMemberId) setReportHostMemberId('');
                      }}
                      placeholder={tr('نام میزبان جلسه (مثلاً: شیخ عبدالله صدیقی)', 'اسم مضيف الجلسة (مثلاً: الشيخ عبد الله الصديقي)...', 'Enter host name...')}
                      className="w-full p-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 font-bold focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  {/* Total Attendees */}
                  <div>
                    <label className="block text-[11px] font-extrabold text-slate-700 dark:text-slate-300 mb-1">
                      {tr('تعداد کل اعضای شرکت‌کننده در جلسه:', 'إجمالي عدد المشاركين في الجلسة:', 'Total Attending Participants:')} <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="500"
                      required
                      value={reportTotalAttended}
                      onChange={(e) => setReportTotalAttended(Math.max(1, parseInt(e.target.value) || 1))}
                      className="w-full p-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl text-slate-900 dark:text-slate-100 font-black text-center focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  {/* Oldest & Youngest Participants */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-1">
                        <label className="block text-[11px] font-extrabold text-slate-700 dark:text-slate-300">
                          {tr('بزرگترین فرد شرکت‌کننده:', 'أكبر المشاركين سناً:', 'Oldest Participant:')}
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveReportPicker(activeReportPicker === 'oldest' ? null : 'oldest');
                            setReportMemberSearchQuery('');
                          }}
                          className="text-[10px] font-black text-emerald-700 dark:text-emerald-400 hover:underline flex items-center gap-0.5 cursor-pointer"
                        >
                          <Search className="w-2.5 h-2.5" />
                          <span>{tr('انتخاب', 'اختيار', 'Pick')}</span>
                        </button>
                      </div>
                      <input
                        type="text"
                        value={reportOldestParticipant}
                        onChange={(e) => {
                          setReportOldestParticipant(e.target.value);
                          if (reportOldestMemberId) setReportOldestMemberId('');
                        }}
                        placeholder={tr('نام (و سن اختیاری)', 'الاسم (والعمر اختياري)', 'Name (optional age)')}
                        className="w-full p-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 font-bold focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-1">
                        <label className="block text-[11px] font-extrabold text-slate-700 dark:text-slate-300">
                          {tr('کوچکترین فرد شرکت‌کننده:', 'أصغر المشاركين سناً:', 'Youngest Participant:')}
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveReportPicker(activeReportPicker === 'youngest' ? null : 'youngest');
                            setReportMemberSearchQuery('');
                          }}
                          className="text-[10px] font-black text-emerald-700 dark:text-emerald-400 hover:underline flex items-center gap-0.5 cursor-pointer"
                        >
                          <Search className="w-2.5 h-2.5" />
                          <span>{tr('انتخاب', 'اختيار', 'Pick')}</span>
                        </button>
                      </div>
                      <input
                        type="text"
                        value={reportYoungestParticipant}
                        onChange={(e) => {
                          setReportYoungestParticipant(e.target.value);
                          if (reportYoungestMemberId) setReportYoungestMemberId('');
                        }}
                        placeholder={tr('نام (و سن اختیاری)', 'الاسم (والعمر اختياري)', 'Name (optional age)')}
                        className="w-full p-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 font-bold focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                  </div>

                  {/* Reusable Collapsible Member Picker Dropdown for Host / Oldest / Youngest */}
                  {activeReportPicker && (
                    <div className="p-2.5 rounded-2xl bg-emerald-50/90 dark:bg-slate-900 border-2 border-emerald-400/70 space-y-2 animate-fade-in">
                      <div className="flex items-center justify-between text-[11px] font-black text-emerald-900 dark:text-emerald-300">
                        <span>
                          {activeReportPicker === 'host'
                            ? tr('انتخاب میزبان از شجره‌نامه:', 'اختر المضيف من الشجرة:', 'Select Host from Tree:')
                            : activeReportPicker === 'oldest'
                            ? tr('انتخاب بزرگترین شرکت‌کننده از شجره‌نامه:', 'اختر أكبر مشارك من الشجرة:', 'Select Oldest Participant:')
                            : tr('انتخاب کوچکترین شرکت‌کننده از شجره‌نامه:', 'اختر أصغر مشارك من الشجرة:', 'Select Youngest Participant:')}
                        </span>
                        <button
                          type="button"
                          onClick={() => setActiveReportPicker(null)}
                          className="text-slate-500 hover:text-rose-500 p-0.5 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="relative">
                        <input
                          type="text"
                          value={reportMemberSearchQuery}
                          onChange={(e) => setReportMemberSearchQuery(e.target.value)}
                          placeholder={tr('جستجوی نام یا نام پدر...', 'ابحث بالاسم أو اسم الأب...', 'Search name or father...')}
                          className={`w-full ${isRtl ? 'pl-8 pr-2.5' : 'pr-8 pl-2.5'} py-1.5 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl font-bold`}
                        />
                        <Search className={`w-3.5 h-3.5 text-slate-400 absolute ${isRtl ? 'left-2.5' : 'right-2.5'} top-2 pointer-events-none`} />
                      </div>
                      <div className="max-h-32 overflow-y-auto space-y-1 bg-white/90 dark:bg-slate-800 rounded-xl p-1 border border-slate-200 dark:border-slate-700">
                        {filteredReportMembers.slice(0, 15).map((m) => {
                          const displayName = getMemberDisplayName(m);
                          const safeName = getSafeMemberName(m);
                          const father = m.fatherId && members[m.fatherId] ? members[m.fatherId] : null;
                          const fatherFirst = father ? (getLocalizedMemberFirstLast(father, language).firstName || getLocalizedText(father.firstName, language)) : '';
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => {
                                if (activeReportPicker === 'host') {
                                  setReportHostMemberId(m.id);
                                  setReportHostName(displayName);
                                } else if (activeReportPicker === 'oldest') {
                                  setReportOldestMemberId(m.id);
                                  setReportOldestParticipant(displayName);
                                } else {
                                  setReportYoungestMemberId(m.id);
                                  setReportYoungestParticipant(displayName);
                                }
                                setActiveReportPicker(null);
                                setReportMemberSearchQuery('');
                              }}
                              className={`w-full px-2 py-1.5 ${isRtl ? 'text-right' : 'text-left'} rounded-lg hover:bg-emerald-50 dark:hover:bg-emerald-950/50 flex items-center justify-between text-xs cursor-pointer`}
                            >
                              <span className="font-black text-slate-900 dark:text-slate-100">{safeName}</span>
                              {fatherFirst && (
                                <span className="text-[10px] text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60 px-1.5 py-0.5 rounded font-bold">
                                  {tr(`فرزند ${fatherFirst}`, `ابن/ابنة ${fatherFirst}`, `c/o ${fatherFirst}`)}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Start Page & End Page */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-extrabold text-slate-700 dark:text-slate-300 mb-1">
                        {tr('صفحه شروع جلسه:', 'صفحة بداية الجلسة:', 'Start Page:')} <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="604"
                        required
                        value={reportStartPage}
                        onChange={(e) => setReportStartPage(Math.min(Math.max(parseInt(e.target.value) || 1, 1), 604))}
                        className="w-full p-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl text-slate-900 dark:text-slate-100 font-black text-center focus:ring-2 focus:ring-emerald-500"
                      />
                      <span className="block text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 text-center font-bold">
                        {getLocalizedText(getSurahByPage(reportStartPage).name, language)} ({tr(`جزء ${fmt(getJuzByPage(reportStartPage))}`, `ج${fmt(getJuzByPage(reportStartPage))}`, `Juz ${fmt(getJuzByPage(reportStartPage))}`)})
                      </span>
                    </div>

                    <div>
                      <label className="block text-[11px] font-extrabold text-slate-700 dark:text-slate-300 mb-1">
                        {tr('صفحه اتمام جلسه:', 'صفحة انتهاء الجلسة:', 'End Page:')} <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="number"
                        min="1"
                        max="604"
                        required
                        value={reportEndPage}
                        onChange={(e) => {
                          const val = Math.min(Math.max(parseInt(e.target.value) || 1, 1), 604);
                          setReportEndPage(val);
                          if (reportMode === 'current' && !editingReportId) {
                            setReportNextStartPage(Math.min(604, val + 1));
                          }
                        }}
                        className="w-full p-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl text-slate-900 dark:text-slate-100 font-black text-center focus:ring-2 focus:ring-emerald-500"
                      />
                      <span className="block text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 text-center font-bold">
                        {getLocalizedText(getSurahByPage(reportEndPage).name, language)} ({tr(`جزء ${fmt(getJuzByPage(reportEndPage))}`, `ج${fmt(getJuzByPage(reportEndPage))}`, `Juz ${fmt(getJuzByPage(reportEndPage))}`)})
                      </span>
                    </div>
                  </div>

                  {/* Next Week Start Page (shown when reporting current week) */}
                  {reportMode === 'current' && !editingReportId && (
                    <div className="bg-gradient-to-r from-emerald-100/90 to-teal-100/90 dark:from-emerald-950/60 dark:to-teal-950/60 p-3 rounded-2xl border border-emerald-300 dark:border-emerald-700 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-black text-emerald-950 dark:text-emerald-100 flex items-center gap-1.5">
                          <Bookmark className="w-3.5 h-3.5 text-emerald-600" />
                          <span>{tr('صفحه شروع هفته بعد:', 'صفحة بداية الأسبوع القادم:', 'Next Week Start Page:')}</span>
                        </label>
                        <span className="text-[11px] font-black bg-emerald-600 text-white px-2.5 py-0.5 rounded-lg">
                          {tr(`صفحه ${fmt(reportNextStartPage)}`, `صفحة ${fmt(reportNextStartPage)}`, `Page ${fmt(reportNextStartPage)}`)}
                        </span>
                      </div>
                      <input
                        type="number"
                        min="1"
                        max="604"
                        required
                        value={reportNextStartPage}
                        onChange={(e) => setReportNextStartPage(Math.min(Math.max(parseInt(e.target.value) || 1, 1), 604))}
                        className="w-full p-2 text-xs bg-white dark:bg-slate-800 border border-emerald-300 dark:border-emerald-600 rounded-xl text-slate-900 dark:text-slate-100 font-black text-center"
                      />
                    </div>
                  )}

                  {/* Brief Summary of the Session */}
                  <div>
                    <label className="block text-[11px] font-extrabold text-slate-700 dark:text-slate-300 mb-1">
                      {tr('توضیح مختصر از جلسه:', 'نبذة مختصرة عن الجلسة:', 'Brief Session Summary:')}
                    </label>
                    <textarea
                      rows={3}
                      value={reportNotes}
                      onChange={(e) => setReportNotes(e.target.value)}
                      placeholder={tr('توضیح کوتاه از حال‌وهوای جلسه، قاریان، یادبود درگذشتگان یا پذیرایی...', 'نبذة مختصرة عن الجلسة والقراء والدعاء والضيافة...', 'Brief highlights, reciters, dedications, or hospitality notes...')}
                      className="w-full p-2.5 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  {reportMode === 'current' && !editingReportId && (
                    <label className="flex items-start gap-2 p-2.5 rounded-xl bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 text-[11px] font-bold text-emerald-950 dark:text-emerald-200 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={autoAdvanceAfterReport}
                        onChange={(e) => setAutoAdvanceAfterReport(e.target.checked)}
                        className="mt-0.5 rounded border-emerald-400 text-emerald-600 focus:ring-emerald-500"
                      />
                      <span>
                        {tr(
                          `پس از ثبت گزارش در آرشیو، جلسه جاری خودکار به جلسه ${fmt((parseInt(reportSessionNumber, 10) || session.sessionNumber) + 1)} (صفحه ${fmt(reportNextStartPage)}) منتقل شود.`,
                          `بعد حفظ التقرير في الأرشيف، انتقل تلقائياً للجلسة ${fmt((parseInt(reportSessionNumber, 10) || session.sessionNumber) + 1)} (صفحة ${fmt(reportNextStartPage)}).`,
                          `Auto-advance to Session #${fmt((parseInt(reportSessionNumber, 10) || session.sessionNumber) + 1)} (Page ${fmt(reportNextStartPage)}) after archiving.`
                        )}
                      </span>
                    </label>
                  )}

                  <div className="pt-1 flex flex-col gap-2">
                    <button
                      type="submit"
                      disabled={isSaving}
                      className={`w-full py-3 text-white font-black text-xs rounded-xl shadow-md transition-all active:scale-95 flex items-center justify-center gap-2 cursor-pointer ${
                        editingReportId
                          ? 'bg-sky-600 hover:bg-sky-700'
                          : reportMode === 'historical'
                          ? 'bg-amber-600 hover:bg-amber-700'
                          : 'bg-emerald-600 hover:bg-emerald-700'
                      }`}
                    >
                      <CheckCircle className="w-4 h-4" />
                      <span>
                        {isSaving
                          ? tr('در حال ذخیره...', 'جاري الحفظ...', 'Saving...')
                          : editingReportId
                          ? tr('ذخیره ویرایش گزارش', 'حفظ تعديلات التقرير', 'Save Report Changes')
                          : reportMode === 'historical'
                          ? tr('افزودن این جلسه به آرشیو', 'إضافة هذه الجلسة إلى الأرشيف', 'Add Session to Archive')
                          : autoAdvanceAfterReport
                          ? tr('ثبت گزارش در آرشیو و رفتن به جلسه بعد', 'حفظ التقرير والانتقال للجلسة التالية', 'Archive Report & Advance Session')
                          : tr('ثبت گزارش و ذخیره در آرشیو', 'حفظ التقرير في الأرشيف', 'Save & Archive Session Report')}
                      </span>
                    </button>

                    {reportMode === 'current' && !editingReportId && (
                      !confirmAdvanceSession ? (
                        <button
                          type="button"
                          onClick={() => setConfirmAdvanceSession(true)}
                          disabled={isSaving}
                          className="w-full py-2.5 px-4 bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-900 dark:text-slate-100 font-black text-xs rounded-xl transition-all flex items-center justify-center gap-2 cursor-pointer"
                          title={tr('شروع جلسه هفته بعد', 'بدء جلسة الأسبوع القادم', "Start next week's session")}
                        >
                          <RotateCcw className="w-4 h-4" />
                          <span>{tr('انتقال به هفته جدید و پاکسازی لیست حضور', 'الانتقال للأسبوع الجديد', 'Advance to Next Week')}</span>
                        </button>
                      ) : (
                        <div className="flex items-center justify-between gap-2 bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700 px-3 py-2 rounded-xl">
                          <span className="text-[11px] font-bold text-amber-900 dark:text-amber-200">
                            {tr('جلسه جدید ساخته و لیست حاضرین خالی شود؟', 'إنشاء جلسة جديدة وتصفير الحضور؟', 'Start new week & clear RSVP?')}
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={confirmAndAdvanceToNextSession}
                              disabled={isSaving}
                              className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black rounded-lg cursor-pointer"
                            >
                              {tr('تایید', 'نعم', 'Confirm')}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmAdvanceSession(false)}
                              className="px-2 py-1 bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 text-[11px] font-bold rounded-lg cursor-pointer"
                            >
                              {tr('لغو', 'إلغاء', 'Cancel')}
                            </button>
                          </div>
                        </div>
                      )
                    )}
                  </div>
                </form>

                {/* RIGHT / ARCHIVE TIMELINE COLUMN */}
                <div className="lg:col-span-7 space-y-3.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-700">
                    <div className="flex items-center gap-2">
                      <Archive className="w-4 h-4 text-emerald-600" />
                      <h4 className="text-sm font-black text-slate-900 dark:text-slate-100">
                        {tr('آرشیو گزارش‌های جلسات قرآن خاندان', 'أرشيف تقارير جلسات القرآن للعائلة', 'Archived Gathering Reports')}
                      </h4>
                    </div>
                    <span className="text-xs font-black text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-1 rounded-lg border border-emerald-200 dark:border-emerald-800 self-start sm:self-auto">
                      {tr(`${fmt(reportsArchive.length)} جلسه ثبت‌شده`, `${fmt(reportsArchive.length)} جلسة موثقة`, `${fmt(reportsArchive.length)} archived`)}
                    </span>
                  </div>

                  {/* Quick Archive Stats */}
                  {reportsArchive.length > 0 && (() => {
                    const totalPagesRead = computeTotalPagesRecited(reportsArchive);
                    const avgAttendance = Math.round(
                      reportsArchive.reduce((sum, r) => sum + (r.totalAttended || 0), 0) / reportsArchive.length
                    );
                    return (
                      <div className="grid grid-cols-3 gap-2">
                        <div className="bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 rounded-2xl p-2.5 text-center">
                          <span className="text-[10px] text-slate-500 dark:text-slate-400 font-bold block">
                            {tr('کل جلسات آرشیو', 'إجمالي الجلسات', 'Archived Sessions')}
                          </span>
                          <span className="text-sm font-black text-emerald-800 dark:text-emerald-300">
                            {fmt(reportsArchive.length)}
                          </span>
                        </div>
                        <div className="bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-2xl p-2.5 text-center">
                          <span className="text-[10px] text-slate-500 dark:text-slate-400 font-bold block">
                            {tr('مجموع صفحات', 'مجموع الصفحات', 'Pages Recited')}
                          </span>
                          <span className="text-sm font-black text-amber-800 dark:text-amber-300">
                            {fmt(totalPagesRead)}
                          </span>
                        </div>
                        <div className="bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800/60 rounded-2xl p-2.5 text-center">
                          <span className="text-[10px] text-slate-500 dark:text-slate-400 font-bold block">
                            {tr('میانگین حضور', 'متوسط الحضور', 'Avg. Attendance')}
                          </span>
                          <span className="text-sm font-black text-sky-800 dark:text-sky-300">
                            {fmt(avgAttendance)} {tr('نفر', 'شخص', '')}
                          </span>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Archive Search Input */}
                  {reportsArchive.length > 0 && (
                    <div className="relative">
                      <input
                        type="text"
                        value={archiveSearchQuery}
                        onChange={(e) => setArchiveSearchQuery(e.target.value)}
                        placeholder={tr('جستجو در آرشیو (شماره جلسه، نام میزبان، بزرگترین/کوچکترین فرد، تاریخ یا خلاصه)...', 'ابحث في الأرشيف (رقم الجلسة، المضيف، التاريخ، أو الملاحظات)...', 'Search archive by session #, host, attendee, date, or summary...')}
                        className={`w-full ${isRtl ? 'pl-8 pr-3' : 'pr-8 pl-3'} py-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 font-bold focus:border-emerald-500 focus:outline-none`}
                      />
                      <Search className={`w-3.5 h-3.5 text-slate-400 absolute ${isRtl ? 'left-2.5' : 'right-2.5'} top-2.5 pointer-events-none`} />
                    </div>
                  )}

                  {/* Archive Cards List */}
                  {(() => {
                    const q = archiveSearchQuery.trim().toLowerCase();
                    const filteredReports = reportsArchive.filter((r) => {
                      if (!q) return true;
                      const hostText = (r.hostMemberId && members[r.hostMemberId]
                        ? getMemberDisplayName(members[r.hostMemberId])
                        : r.hostName || ''
                      ).toLowerCase();
                      const oldestText = (r.oldestMemberId && members[r.oldestMemberId]
                        ? getMemberDisplayName(members[r.oldestMemberId])
                        : r.oldestParticipant || ''
                      ).toLowerCase();
                      const youngestText = (r.youngestMemberId && members[r.youngestMemberId]
                        ? getMemberDisplayName(members[r.youngestMemberId])
                        : r.youngestParticipant || ''
                      ).toLowerCase();
                      return (
                        hostText.includes(q) ||
                        oldestText.includes(q) ||
                        youngestText.includes(q) ||
                        (r.dateStr || '').toLowerCase().includes(q) ||
                        (r.summary || '').toLowerCase().includes(q) ||
                        String(r.sessionNumber || '').includes(q) ||
                        String(r.startPage).includes(q) ||
                        String(r.endPage).includes(q)
                      );
                    });

                    if (filteredReports.length === 0) {
                      return (
                        <div className="text-center py-12 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-6 space-y-2.5">
                          <Archive className="w-8 h-8 text-emerald-400 mx-auto" />
                          <p className="text-xs font-bold text-slate-600 dark:text-slate-400">
                            {reportsArchive.length === 0
                              ? tr(
                                  'هنوز گزارشی در آرشیو ثبت نشده است. اولین گزارش را از فرم کنار ثبت کنید یا جلسات قبلی را اضافه نمایید.',
                                  'لم يُسجل أي تقرير في الأرشيف بعد. سجّل أول تقرير أو أضف الجلسات السابقة من النموذج.',
                                  'No archived reports yet. Submit the current report or add past sessions using the form.'
                                )
                              : tr('هیچ گزارشی با عبارت جستجو شده یافت نشد.', 'لم يُعثر على تقارير مطابقة للبحث.', 'No archived reports match your search.')}
                          </p>
                          {reportsArchive.length === 0 && (
                            <button
                              type="button"
                              onClick={() => switchReportMode('historical')}
                              className="px-3 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 dark:bg-amber-950/60 dark:hover:bg-amber-900/60 text-amber-900 dark:text-amber-200 text-xs font-black cursor-pointer inline-flex items-center gap-1.5"
                            >
                              <History className="w-3.5 h-3.5" />
                              <span>{tr('افزودن جلسه قبلی به آرشیو', 'إضافة جلسة سابقة', 'Add Historical Session')}</span>
                            </button>
                          )}
                        </div>
                      );
                    }

                    return (
                      <div className={`space-y-3 max-h-[540px] overflow-y-auto ${isRtl ? 'pr-1' : 'pl-1'}`}>
                        {filteredReports.map((rec) => {
                          const displayHost = rec.hostMemberId && members[rec.hostMemberId]
                            ? getMemberDisplayName(members[rec.hostMemberId])
                            : getLocalizedText(rec.hostName, language);
                          const displayOldest = rec.oldestMemberId && members[rec.oldestMemberId]
                            ? getMemberDisplayName(members[rec.oldestMemberId])
                            : rec.oldestParticipant
                            ? getLocalizedText(rec.oldestParticipant, language)
                            : '';
                          const displayYoungest = rec.youngestMemberId && members[rec.youngestMemberId]
                            ? getMemberDisplayName(members[rec.youngestMemberId])
                            : rec.youngestParticipant
                            ? getLocalizedText(rec.youngestParticipant, language)
                            : '';
                          const pagesCount = Math.max(1, (rec.endPage || rec.startPage) - (rec.startPage || 1) + 1);
                          const startSurah = getLocalizedText(getSurahByPage(rec.startPage).name, language);
                          const endSurah = getLocalizedText(getSurahByPage(rec.endPage).name, language);
                          const isEditingThis = editingReportId === rec.id;

                          return (
                            <div
                              key={rec.id}
                              className={`bg-white dark:bg-slate-800/95 p-4 rounded-2xl border shadow-2xs space-y-3 transition-all ${
                                isEditingThis
                                  ? 'border-sky-500 ring-2 ring-sky-400/30'
                                  : 'border-slate-200 dark:border-slate-700/80 hover:border-emerald-400'
                              }`}
                            >
                              {/* Card Header */}
                              <div className="flex items-start justify-between gap-2 flex-wrap">
                                <div className="flex items-center gap-2.5 flex-wrap">
                                  <span className="px-2.5 py-1 rounded-xl bg-emerald-600 text-white font-black text-xs shadow-2xs">
                                    {rec.sessionNumber
                                      ? tr(`جلسه ${fmt(rec.sessionNumber)}`, `الجلسة ${fmt(rec.sessionNumber)}`, `Session #${fmt(rec.sessionNumber)}`)
                                      : tr('جلسه ثبت‌شده', 'جلسة مسجلة', 'Recorded Session')}
                                  </span>
                                  {rec.dateStr && (
                                    <span className="text-xs font-extrabold text-slate-700 dark:text-slate-200 flex items-center gap-1">
                                      <Calendar className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                      <span>{fmt(getLocalizedText(rec.dateStr, language))}</span>
                                    </span>
                                  )}
                                  {rec.isHistoricalEntry && (
                                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800 font-black">
                                      {tr('ثبت آرشیوی / قبلی', 'أرشيف سابق', 'Historical Archive')}
                                    </span>
                                  )}
                                </div>

                                {/* Action Buttons */}
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => handleCopyReportText(rec)}
                                    className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition-colors cursor-pointer"
                                    title={tr('کپی متن گزارش برای اشتراک‌گذاری', 'نسخ نص التقرير للمشاركة', 'Copy report text')}
                                  >
                                    {copiedReportId === rec.id ? (
                                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                                    ) : (
                                      <Copy className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleStartEditReport(rec)}
                                    className="p-1.5 rounded-lg text-slate-500 hover:text-sky-600 hover:bg-sky-50 dark:hover:bg-sky-950/50 transition-colors cursor-pointer"
                                    title={tr('ویرایش گزارش', 'تعديل التقرير', 'Edit report')}
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                  {confirmDeleteReportId === rec.id ? (
                                    <div className="flex items-center gap-1 bg-rose-50 dark:bg-rose-950/60 px-1.5 py-0.5 rounded-lg border border-rose-300 dark:border-rose-800">
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteArchivedReport(rec.id)}
                                        className="px-1.5 py-0.5 bg-rose-600 text-white text-[10px] font-black rounded cursor-pointer"
                                      >
                                        {tr('حذف', 'حذف', 'Delete')}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteReportId(null)}
                                        className="px-1.5 py-0.5 bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 text-[10px] font-bold rounded cursor-pointer"
                                      >
                                        {tr('لغو', 'إلغاء', 'No')}
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteReportId(rec.id)}
                                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors cursor-pointer"
                                      title={tr('حذف از آرشیو', 'حذف من الأرشيف', 'Delete from archive')}
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </div>

                              {/* Host + Total Attendees + Pages Row */}
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                                <div className="bg-slate-50 dark:bg-slate-900/60 p-2.5 rounded-xl border border-slate-200/70 dark:border-slate-700/60">
                                  <span className="text-[10px] text-slate-500 dark:text-slate-400 font-bold block">
                                    {tr('میزبان جلسه:', 'مضيف الجلسة:', 'Host:')}
                                  </span>
                                  <span className="font-black text-slate-900 dark:text-slate-100 flex items-center gap-1 mt-0.5">
                                    <Home className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                    <span className="truncate">{displayHost}</span>
                                  </span>
                                </div>

                                <div className="bg-slate-50 dark:bg-slate-900/60 p-2.5 rounded-xl border border-slate-200/70 dark:border-slate-700/60">
                                  <span className="text-[10px] text-slate-500 dark:text-slate-400 font-bold block">
                                    {tr('تعداد کل شرکت‌کنندگان:', 'إجمالي المشاركين:', 'Total Attendees:')}
                                  </span>
                                  <span className="font-black text-emerald-800 dark:text-emerald-300 flex items-center gap-1 mt-0.5">
                                    <Users className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                    <span>{tr(`${fmt(rec.totalAttended)} نفر`, `${fmt(rec.totalAttended)} شخصاً`, `${fmt(rec.totalAttended)} attendees`)}</span>
                                  </span>
                                </div>

                                <div className="bg-emerald-50/70 dark:bg-emerald-950/30 p-2.5 rounded-xl border border-emerald-200 dark:border-emerald-800/60">
                                  <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-bold block">
                                    {tr('صفحات تلاوت‌شده:', 'صفحات التلاوة:', 'Pages Recited:')} ({fmt(pagesCount)} {tr('ص', 'ص', 'pp')})
                                  </span>
                                  <span className="font-black text-emerald-950 dark:text-emerald-100 flex items-center gap-1 mt-0.5">
                                    <BookOpen className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                    <span>
                                      {tr(
                                        `ص ${fmt(rec.startPage)} تا ${fmt(rec.endPage)}`,
                                        `ص ${fmt(rec.startPage)} إلى ${fmt(rec.endPage)}`,
                                        `p.${fmt(rec.startPage)} – ${fmt(rec.endPage)}`
                                      )}
                                    </span>
                                  </span>
                                  <span className="text-[9.5px] text-slate-600 dark:text-slate-400 block mt-0.5 truncate">
                                    {startSurah === endSurah ? startSurah : `${startSurah} – ${endSurah}`}
                                  </span>
                                </div>
                              </div>

                              {/* Oldest & Youngest Participants Row */}
                              {(displayOldest || displayYoungest) && (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                                  {displayOldest && (
                                    <div className="flex items-center gap-2 bg-amber-50/60 dark:bg-amber-950/25 px-3 py-2 rounded-xl border border-amber-200/80 dark:border-amber-800/50">
                                      <Award className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                      <div className="min-w-0">
                                        <span className="text-[10px] text-amber-800 dark:text-amber-300 font-bold block">
                                          {tr('بزرگترین فرد شرکت‌کننده:', 'أكبر المشاركين سناً:', 'Oldest Attendee:')}
                                        </span>
                                        <span className="font-black text-slate-900 dark:text-slate-100 truncate block">
                                          {displayOldest}
                                        </span>
                                      </div>
                                    </div>
                                  )}
                                  {displayYoungest && (
                                    <div className="flex items-center gap-2 bg-teal-50/60 dark:bg-teal-950/25 px-3 py-2 rounded-xl border border-teal-200/80 dark:border-teal-800/50">
                                      <User className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                                      <div className="min-w-0">
                                        <span className="text-[10px] text-teal-800 dark:text-teal-300 font-bold block">
                                          {tr('کوچکترین فرد شرکت‌کننده:', 'أصغر المشاركين سناً:', 'Youngest Attendee:')}
                                        </span>
                                        <span className="font-black text-slate-900 dark:text-slate-100 truncate block">
                                          {displayYoungest}
                                        </span>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              )}

                              {/* Brief Session Summary */}
                              {rec.summary && (
                                <div className="bg-slate-50/90 dark:bg-slate-900/50 p-2.5 rounded-xl border border-slate-200/70 dark:border-slate-700/50 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                                  <span className="text-[10px] font-black text-slate-500 dark:text-slate-400 block mb-0.5">
                                    {tr('توضیح مختصر جلسه:', 'نبذة عن الجلسة:', 'Session Summary:')}
                                  </span>
                                  <p className="whitespace-pre-line font-medium">
                                    {getLocalizedText(rec.summary, language)}
                                  </p>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: Volunteer to Host with 1-Month Shamsi Calendar & Time Picker */}
          {activeTab === 'volunteer' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Volunteer Host Form */}
              <div className="lg:col-span-6 bg-slate-50 dark:bg-slate-800/60 p-5 rounded-3xl border border-slate-200 dark:border-slate-700/60 space-y-4">
                <div className="flex items-center gap-2 pb-2 border-b border-slate-200 dark:border-slate-700">
                  <div className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-400 flex items-center justify-center">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-sm font-black text-slate-900 dark:text-slate-100">
                      {!isMeaningfulHostName(session.hostName) || session.hostStatus === 'rejected'
                        ? tr(`ثبت میزبانی جلسه ${fmt(session.sessionNumber)} یا هفته‌های بعد`, `استضافة الجلسة ${fmt(session.sessionNumber)} أو الأسابيع القادمة`, `Host Session #${fmt(session.sessionNumber)} or Future Weeks`)
                        : tr('ثبت داوطلبی میزبانی برای هفته‌های بعد', 'التطوع للاستضافة في الأسابيع القادمة', 'Volunteer to Host Upcoming Sessions')}
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {tr('انتخاب روز از روی تقویم ماه و تعیین ساعت میزبانی', 'اختيار اليوم من التقويم الشهري وتحديد وقت الاستضافة', 'Pick a day on the calendar and set your hosting time')}
                    </p>
                  </div>
                </div>

                {/* Volunteer Scope Selector: This Week vs Upcoming Weeks */}
                {(!isMeaningfulHostName(session.hostName) || session.hostStatus === 'rejected') && (
                  <div className="grid grid-cols-2 gap-1.5 bg-white dark:bg-slate-900 p-1 rounded-2xl border border-amber-300 dark:border-amber-800/70">
                    <button
                      type="button"
                      onClick={() => setVolunteerScope('current')}
                      className={`py-2 px-2.5 rounded-xl text-[11px] font-black transition-all cursor-pointer ${
                        volunteerScope === 'current'
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {tr(`همین هفته (جلسه ${fmt(session.sessionNumber)})`, `هذا الأسبوع (جلسة ${fmt(session.sessionNumber)})`, `This Week (#${fmt(session.sessionNumber)})`)}
                    </button>
                    <button
                      type="button"
                      onClick={() => setVolunteerScope('future')}
                      className={`py-2 px-2.5 rounded-xl text-[11px] font-black transition-all cursor-pointer ${
                        volunteerScope === 'future'
                          ? 'bg-amber-500 text-slate-950 shadow-xs'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {tr('رزرو هفته‌های آینده', 'للأسابيع القادمة', 'Upcoming Weeks')}
                    </button>
                  </div>
                )}

                {volunteerScope === 'current' && (!isMeaningfulHostName(session.hostName) || session.hostStatus === 'rejected') && (
                  <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-800 text-[11px] font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>
                      {tr(
                        `با ثبت این فرم، شما به عنوان میزبان جلسه ${fmt(session.sessionNumber)} (صفحه ${fmt(session.startPage)}) ثبت می‌شوید.`,
                        `بتسجيل هذا النموذج سيتم اعتمادك مضيفاً للجلسة ${fmt(session.sessionNumber)}.`,
                        `Submitting assigns you as host for Session #${fmt(session.sessionNumber)}.`
                      )}
                    </span>
                  </div>
                )}

                <form onSubmit={handleVolunteerHost} className="space-y-4">
                  {/* Live Search Member for Host */}
                  <div className="space-y-2">
                    <label className="block text-xs font-black text-slate-800 dark:text-emerald-300">
                      {tr('جستجوی شخص یا نام پدر داوطلب از شجره‌نامه:', 'ابحث عن المتطوع أو اسم والده في الشجرة:', 'Search Volunteer or Father from Tree:')}
                    </label>

                    {volunteerMemberId && members[volunteerMemberId] ? (
                      <div className="p-3.5 rounded-2xl bg-gradient-to-r from-emerald-800 via-teal-800 to-emerald-900 border-2 border-emerald-400 text-white flex items-center justify-between text-xs shadow-md animate-in fade-in">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-xl bg-amber-400 text-emerald-950 font-black flex items-center justify-center text-sm shadow-sm shrink-0">
                            <Sparkles className="w-5 h-5 text-emerald-950" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-black text-white text-sm block truncate">
                                {getSafeMemberName(members[volunteerMemberId])}
                              </span>
                              <span className="text-[10px] bg-amber-400 text-slate-950 font-black px-2 py-0.5 rounded-full shadow-2xs">
                                {tr('داوطلب میزبانی', 'متطوع للاستضافة', 'Host Volunteer')}
                              </span>
                            </div>
                            {members[volunteerMemberId].fatherId && members[members[volunteerMemberId].fatherId] ? (
                              <span className="text-xs text-amber-200 font-extrabold block mt-0.5">
                                {tr('فرزند:', 'ابن/ابنة:', 'Child of:')} {getSafeMemberName(members[members[volunteerMemberId].fatherId])}
                              </span>
                            ) : (
                              <span className="text-[11px] text-emerald-200 font-bold block mt-0.5">
                                {tr('عضو ثبت‌شده در شجره‌نامه', 'عضو مسجل في الشجرة', 'Registered Tree Member')}
                              </span>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setVolunteerMemberId('');
                            setVolunteerName('');
                          }}
                          className="px-3 py-1.5 text-xs bg-amber-400 hover:bg-amber-300 text-emerald-950 rounded-xl font-black cursor-pointer transition-all shrink-0 shadow-sm"
                        >
                          {tr('تغییر انتخاب', 'تغيير الاختيار', 'Change')}
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        <div className="relative">
                          <input
                            type="text"
                            value={volunteerSearchQuery}
                            onChange={(e) => setVolunteerSearchQuery(e.target.value)}
                            placeholder={tr('نام داوطلب یا نام پدرش را جستجو کنید... (مثلاً: عبدالخالق)', 'ابحث عن اسم المتطوع أو اسم والده... (مثال: عبد الخالق)', "Search volunteer or father's name...")}
                            className={`w-full ${isRtl ? 'pl-8 pr-3' : 'pr-8 pl-3'} py-2 text-xs bg-white dark:bg-slate-800 border-2 border-slate-300 dark:border-slate-600 rounded-xl text-slate-900 dark:text-emerald-100 placeholder-slate-400 font-bold focus:border-emerald-500 focus:outline-none`}
                          />
                          <Search className={`w-3.5 h-3.5 text-slate-400 absolute ${isRtl ? 'left-2.5' : 'right-2.5'} top-2.5 pointer-events-none`} />
                        </div>

                        {/* Filtered volunteer quick cards */}
                        <div className="max-h-36 overflow-y-auto space-y-1 border border-slate-200 dark:border-slate-700 rounded-xl p-1 bg-white/80 dark:bg-slate-800/80">
                          {filteredVolunteers.slice(0, 15).map((m) => {
                            const father = m.fatherId && members[m.fatherId] ? members[m.fatherId] : null;
                            const safeName = getSafeMemberName(m);
                            const fatherFirst = father ? (getLocalizedMemberFirstLast(father, language).firstName || getLocalizedText(father.firstName, language)) : '';
                            return (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => {
                                  setVolunteerMemberId(m.id);
                                  setVolunteerName(getMemberDisplayName(m));
                                }}
                                className={`w-full p-2 ${isRtl ? 'text-right' : 'text-left'} rounded-lg hover:bg-emerald-50 dark:hover:bg-emerald-950/50 flex items-center justify-between text-xs transition-colors cursor-pointer group`}
                              >
                                <span className="font-black text-slate-900 dark:text-slate-100 group-hover:text-emerald-700 dark:group-hover:text-emerald-300">
                                  {safeName}
                                </span>
                                {fatherFirst ? (
                                  <span className="text-[10px] text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60 px-1.5 py-0.5 rounded-md font-bold">
                                    {tr(`فرزند ${fatherFirst}`, `ابن/ابنة ${fatherFirst}`, `c/o ${fatherFirst}`)}
                                  </span>
                                ) : (
                                  <span className="text-[10px] text-slate-400">{tr('عضو خاندان', 'عضو العائلة', 'Family Member')}</span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-[11px] font-extrabold text-slate-700 dark:text-slate-300 mb-1">
                      {tr('نام و نام خانوادگی داوطلب:', 'الاسم الكامل للمتطوع:', 'Volunteer Full Name:')} <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required={!volunteerMemberId}
                      value={volunteerName}
                      onChange={(e) => setVolunteerName(e.target.value)}
                      placeholder={tr('مثال: عبدالخالق صدیقی', 'مثال: عبد الخالق الصديقي', 'e.g., Abdalkhaleq Seddiqi')}
                      className="w-full p-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 font-bold focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-extrabold text-slate-700 dark:text-slate-300 mb-1">
                      {tr('شماره تماس جهت هماهنگی (اختیاری):', 'رقم الهاتف للتنسيق (اختياري):', 'Contact Phone (Optional):')}
                    </label>
                    <input
                      type="tel"
                      value={volunteerPhone}
                      onChange={(e) => setVolunteerPhone(e.target.value)}
                      placeholder={tr('۰۹۱۷...', '٠٩١٧...', '+98 917...')}
                      dir="ltr"
                      className={`w-full p-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 font-bold ${isRtl ? 'text-right' : 'text-left'} focus:ring-2 focus:ring-emerald-500`}
                    />
                  </div>

                  {/* 1-Month Interactive Solar Hijri (Shamsi) Calendar Picker */}
                  <div className="bg-white dark:bg-slate-900 p-3.5 rounded-2xl border-2 border-emerald-500/30 space-y-2.5 shadow-xs">
                    <div className="flex items-center justify-between pb-1.5 border-b border-slate-200 dark:border-slate-800 gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5">
                        <Calendar className="w-4 h-4 text-amber-600 shrink-0" />
                        <span className="text-xs font-black text-slate-900 dark:text-slate-100">
                          {tr('تقویم شمسی انتخاب روز میزبانی:', 'التقويم الشمسي لاختيار يوم الاستضافة:', 'Select Hosting Day (Solar Calendar):')}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={handlePrevMonth}
                          className="p-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                          title={tr('ماه قبل', 'الشهر السابق', 'Previous Month')}
                        >
                          {isRtl ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
                        </button>
                        <span className="text-xs font-black text-emerald-800 dark:text-emerald-300 px-2.5 py-1 bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-300 dark:border-emerald-800 rounded-xl">
                          {currentMonthName} {currentYear}
                        </span>
                        <button
                          type="button"
                          onClick={handleNextMonth}
                          className="p-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                          title={tr('ماه بعد', 'الشهر القادم', 'Next Month')}
                        >
                          {isRtl ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    {/* Weekday headers */}
                    <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-black text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800 pb-1">
                      {weekDays.map((wd) => (
                        <div key={wd}>{wd}</div>
                      ))}
                    </div>

                    {/* Accurate Month Grid with Day Offset Padding */}
                    <div className="grid grid-cols-7 gap-1 text-center">
                      {/* Empty padding slots for weekday alignment */}
                      {Array.from({ length: firstDayWeekdayIndex }).map((_, padIdx) => (
                        <div key={`pad-${padIdx}`} className="p-1.5 rounded-xl opacity-0 pointer-events-none" />
                      ))}

                      {/* Real days of this Shamsi month */}
                      {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => {
                        const dayCol = (firstDayWeekdayIndex + day - 1) % 7;
                        const isThursdayOrFriday = dayCol === 5 || dayCol === 6; // Thursday = 5, Friday = 6
                        const isSelected = selectedCalendarDay === day;
                        const isToday =
                          todayShamsi.jy === calendarYear &&
                          todayShamsi.jm === calendarMonth &&
                          todayShamsi.jd === day;

                        return (
                          <button
                            type="button"
                            key={day}
                            onClick={() => handleCalendarDayClick(day)}
                            className={`p-1.5 rounded-xl text-xs font-black transition-all cursor-pointer relative ${
                              isSelected
                                ? 'bg-amber-500 text-slate-950 ring-2 ring-amber-400 scale-105 shadow-md z-10'
                                : isToday
                                ? 'bg-emerald-600 text-white shadow-xs'
                                : isThursdayOrFriday
                                ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/60'
                                : 'bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                            }`}
                          >
                            <span>{fmt(day)}</span>
                            {isThursdayOrFriday && !isSelected && (
                              <span className="block text-[8px] font-bold text-emerald-600 dark:text-emerald-400 scale-90">
                                {tr('محفل', 'محفل', 'Meet')}
                              </span>
                            )}
                            {isToday && !isSelected && (
                              <span className="block text-[7.5px] font-black text-amber-300 scale-90">
                                {tr('امروز', 'اليوم', 'Today')}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    <div className="pt-1 flex items-center gap-2">
                      <span className="text-[11px] font-extrabold text-slate-700 dark:text-slate-300 shrink-0">
                        {tr('روز انتخابی:', 'اليوم المختار:', 'Selected Day:')}
                      </span>
                      <input
                        type="text"
                        value={volunteerDate}
                        onChange={(e) => setVolunteerDate(e.target.value)}
                        placeholder={tr('روز میزبانی را از تقویم بالا انتخاب کنید (یا پیش‌فرض پنجشنبه)', 'اختر يوم الاستضافة من التقويم أعلاه (أو الخميس افتراضياً)', 'Pick a day above (or Thursday by default)')}
                        className="flex-1 p-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-emerald-800 dark:text-emerald-300 font-black text-center"
                      />
                    </div>
                  </div>

                  {/* Hour / Time Selector */}
                  <div className="bg-white dark:bg-slate-900 p-3.5 rounded-2xl border-2 border-emerald-500/30 space-y-2.5 shadow-xs">
                    <div className="flex items-center justify-between pb-1 border-b border-slate-200 dark:border-slate-800 gap-2 flex-wrap">
                      <label className="text-xs font-black text-slate-900 dark:text-emerald-200 flex items-center gap-1.5">
                        <Clock className="w-4 h-4 text-emerald-500" />
                        <span>{tr('ساعت برگزاری جلسه:', 'وقت انعقاد الجلسة:', 'Session Time:')} <span className="text-rose-500">*</span></span>
                      </label>
                      <span className="text-[11px] font-black text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/80 px-2.5 py-1 rounded-xl border border-emerald-300 dark:border-emerald-700">
                        {volunteerTime ? fmt(getLocalizedText(volunteerTime, language)) : tr('ساعت انتخاب نشده', 'لم يتم اختيار الوقت', 'No time selected')}
                      </span>
                    </div>

                    {/* Popular preset buttons */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                      {popularTimes.map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setVolunteerTime(t)}
                          className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition-all cursor-pointer text-center ${
                            volunteerTime === t
                              ? 'bg-emerald-600 text-white border-emerald-500 shadow-xs ring-2 ring-emerald-400/40'
                              : 'bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {t}
                        </button>
                      ))}
                    </div>

                    {/* Custom hour input */}
                    <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800">
                      <label className="block text-[10.5px] font-extrabold text-slate-700 dark:text-slate-300 mb-1">
                        {tr('یا تایپ و اضافه کردن ساعت دلخواه:', 'أو اكتب وقتاً مخصصاً:', 'Or enter a custom time:')}
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={volunteerTime}
                          onChange={(e) => setVolunteerTime(e.target.value)}
                          placeholder={tr('مثال: ساعت ۲۰:۱۵ شب یا بعد از نماز مغرب...', 'مثال: الساعة ٢٠:١٥ مساءً أو بعد صلاة المغرب...', 'e.g., 8:15 PM or After Maghrib...')}
                          className="flex-1 p-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-emerald-100 font-bold focus:ring-2 focus:ring-emerald-500"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (!volunteerTime.trim()) {
                              setVolunteerTime(popularTimes[0]);
                            }
                          }}
                          className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black transition-all cursor-pointer shrink-0 shadow-xs"
                        >
                          {tr('تأیید ساعت', 'تأكيد الوقت', 'Set Time')}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-extrabold text-slate-700 dark:text-slate-300 mb-1">
                      {tr('مکان و نشانی منزل:', 'عنوان المنزل ومكان الاستضافة:', 'Home Address / Venue:')}
                    </label>
                    <input
                      type="text"
                      value={volunteerLocation}
                      onChange={(e) => setVolunteerLocation(e.target.value)}
                      placeholder={tr('کاریان کهن، محله...', 'كاريان القديمة، حي...', 'Old Karyan, neighborhood...')}
                      className="w-full p-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-extrabold text-slate-700 dark:text-slate-300 mb-1">
                      {tr('توضیحات یا یادداشت:', 'ملاحظات إضافية:', 'Additional Notes:')}
                    </label>
                    <textarea
                      rows={2}
                      value={volunteerNote}
                      onChange={(e) => setVolunteerNote(e.target.value)}
                      placeholder={tr('توضیحات پذیرایی، پارکینگ یا هماهنگی...', 'ملاحظات الضيافة أو التنسيق...', 'Hospitality, parking, or coordination notes...')}
                      className="w-full p-2 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isSaving}
                    className={`w-full py-3 font-black text-xs rounded-xl shadow-md transition-all active:scale-95 flex items-center justify-center gap-2 cursor-pointer ${
                      volunteerScope === 'current' && (!isMeaningfulHostName(session.hostName) || session.hostStatus === 'rejected')
                        ? 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white'
                        : 'bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-slate-950'
                    }`}
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>
                      {isSaving
                        ? tr('در حال ثبت...', 'جاري الحفظ...', 'Saving...')
                        : volunteerScope === 'current' && (!isMeaningfulHostName(session.hostName) || session.hostStatus === 'rejected')
                        ? tr(`ثبت قطعی میزبانی جلسه ${fmt(session.sessionNumber)}`, `اعتماد استضافة الجلسة ${fmt(session.sessionNumber)}`, `Confirm Host for Session #${fmt(session.sessionNumber)}`)
                        : volunteers.length > 0
                        ? tr('ثبت داوطلبی میزبانی برای هفته‌های بعد', 'تسجيل التطوع للأسابيع القادمة', 'Register Host Volunteer')
                        : tr('ثبت داوطلبی برای جلسه قرآن‌خوانی', 'تسجيل التطوع لجلسة القرآن', 'Volunteer to Host Session')}
                    </span>
                  </button>
                </form>
              </div>

              {/* List of Host Volunteers Queue */}
              <div className="lg:col-span-6 space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-700">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-amber-600" />
                    <h4 className="text-sm font-black text-slate-900 dark:text-slate-100">
                      {tr('صف داوطلبان و سوابق میزبانی', 'قائمة المتطوعين وسجل الاستضافة', 'Host Volunteers Queue')}
                    </h4>
                  </div>
                  <span className="text-xs font-bold text-slate-600 dark:text-slate-400">
                    {tr(`${fmt(volunteers.length)} داوطلب ثبت‌شده`, `${fmt(volunteers.length)} متطوعاً مسجلاً`, `${fmt(volunteers.length)} registered`)}
                  </span>
                </div>

                {volunteers.length === 0 ? (
                  <div className="text-center py-12 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-6 space-y-2">
                    <Sparkles className="w-8 h-8 text-amber-400 mx-auto" />
                    <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                      {tr(
                        'هنوز داوطلبی ثبت نشده است. با انتخاب روز از تقویم، اولین داوطلب جلسه قرآن‌خوانی شوید!',
                        'لم يسجل أي متطوع بعد. اختر يوماً من التقويم وكن أول مضيف متطوع!',
                        'No host volunteers yet. Pick a date from the calendar to be the first!'
                      )}
                    </p>
                  </div>
                ) : (
                  <div className={`space-y-3 max-h-[460px] overflow-y-auto ${isRtl ? 'pr-1' : 'pl-1'}`}>
                    {volunteers.map((v, i) => {
                      const vName = v.memberId && members[v.memberId]
                        ? getMemberDisplayName(members[v.memberId])
                        : getLocalizedText(v.name, language);
                      const isVCompleted = v.status === 'completed';
                      const isVCurrentHost =
                        isMeaningfulHostName(session.hostName) &&
                        ((v.memberId && session.hostMemberId && v.memberId === session.hostMemberId) ||
                          (session.hostName && v.name && (session.hostName.trim() === v.name.trim() || session.hostName.includes(v.name.trim()))));
                      const canAssignToCurrent =
                        !isVCompleted &&
                        !isVCurrentHost &&
                        (effectiveIsAdmin || !isMeaningfulHostName(session.hostName) || session.hostStatus === 'rejected');

                      return (
                        <div
                          key={v.id || i}
                          className={`bg-white dark:bg-slate-800 p-4 rounded-2xl border shadow-2xs space-y-2 transition-all ${
                            isVCurrentHost
                              ? 'border-emerald-500 ring-1 ring-emerald-400/50'
                              : isVCompleted
                              ? 'border-slate-200 dark:border-slate-700/60 opacity-75'
                              : 'border-slate-200 dark:border-slate-700/80 hover:border-amber-400'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div className="flex items-center gap-2 flex-wrap">
                              <div className={`w-8 h-8 rounded-xl flex items-center justify-center font-black text-xs ${
                                isVCurrentHost
                                  ? 'bg-emerald-600 text-white'
                                  : isVCompleted
                                  ? 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                                  : 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-200'
                              }`}>
                                {fmt(i + 1)}
                              </div>
                              <span className="text-sm font-black text-slate-900 dark:text-slate-100">
                                {vName}
                              </span>
                              {isVCurrentHost ? (
                                <span className="text-[10px] px-2 py-0.5 rounded-full font-black bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700">
                                  {tr(`✓ میزبان جلسه ${fmt(session.sessionNumber)}`, `✓ مضيف الجلسة ${fmt(session.sessionNumber)}`, `✓ Session #${fmt(session.sessionNumber)} Host`)}
                                </span>
                              ) : isVCompleted ? (
                                <span className="text-[10px] px-2 py-0.5 rounded-full font-black bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-300 dark:border-slate-700">
                                  {tr('✓ برگزار شده', '✓ منتهية', '✓ Completed')}
                                </span>
                              ) : v.status === 'confirmed' ? (
                                <span className="text-[10px] px-2 py-0.5 rounded-full font-black bg-teal-100 dark:bg-teal-950 text-teal-800 dark:text-teal-300 border border-teal-300 dark:border-teal-700">
                                  {tr('✓ تایید شده', '✓ مؤكد', '✓ Confirmed')}
                                </span>
                              ) : null}
                            </div>
                            <span className="text-[10px] px-2.5 py-0.5 rounded-full font-black bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
                              {fmt(getLocalizedText(v.suggestedDate, language))}
                            </span>
                          </div>

                          <div className="text-xs text-slate-700 dark:text-slate-300 space-y-1 pt-1 font-bold">
                            {v.location && (
                              <div className="flex items-center gap-1.5 text-[11px]">
                                <MapPin className="w-3 h-3 text-emerald-600 shrink-0" />
                                <span>{tr('مکان:', 'المكان:', 'Venue:')} {getLocalizedText(v.location, language)}</span>
                              </div>
                            )}
                            {v.phone &&
                              !(v.memberId && members[v.memberId] && isMemberMasked(members[v.memberId])) && (
                              <div className="flex items-center gap-1.5 text-[11px]">
                                <Phone className="w-3 h-3 text-emerald-600 shrink-0" />
                                <span>{tr('تلفن تماس:', 'رقم الاتصال:', 'Phone:')} <span dir="ltr">{fmt(getLocalizedText(v.phone, language))}</span></span>
                              </div>
                            )}
                            {v.note && (
                              <p className="text-[11px] text-slate-600 dark:text-slate-300 italic bg-slate-50 dark:bg-slate-900/50 p-2 rounded-xl mt-1">
                                «{getLocalizedText(v.note, language)}»
                              </p>
                            )}
                          </div>

                          {canAssignToCurrent && (
                            <div className="pt-2 border-t border-slate-100 dark:border-slate-700/70 flex justify-end">
                              <button
                                type="button"
                                disabled={isSaving}
                                onClick={() => {
                                  const parts = (v.suggestedDate || '').split('-');
                                  const dPart = parts[0] ? parts[0].trim() : '';
                                  const tPart = parts[1] ? parts[1].trim() : '';
                                  handleAssignHostToSession(
                                    {
                                      name: v.name,
                                      memberId: v.memberId || '',
                                      phone: v.phone && v.phone !== 'ثبت نشده' ? v.phone : '',
                                      location: v.location || '',
                                      dateStr: dPart,
                                      timeStr: tPart,
                                    },
                                    v
                                  );
                                }}
                                className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black shadow-2xs cursor-pointer flex items-center gap-1.5 transition-all active:scale-95"
                              >
                                <UserCheck className="w-3.5 h-3.5" />
                                <span>{tr(`انتصاب به عنوان میزبان جلسه ${fmt(session.sessionNumber)}`, `تعيين مضيفاً للجلسة ${fmt(session.sessionNumber)}`, `Assign to Session #${fmt(session.sessionNumber)}`)}</span>
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: Quran Khatm Progress */}
          {activeTab === 'progress' && (
            <div className="space-y-5 max-w-2xl mx-auto">
              <div className="bg-gradient-to-br from-emerald-800 via-teal-900 to-slate-900 text-white p-6 rounded-3xl shadow-lg space-y-4">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div>
                    <span className="text-xs text-emerald-200 font-bold block">
                      {tr('پیشرفت تلاوت دوره‌ای خاندان:', 'تقدم التلاوة الدورية للعائلة:', 'Family Recitation Progress:')}
                    </span>
                    <h3 className="text-xl font-black text-white mt-1">
                      {tr(
                        `${fmt(quranProgress.completedPages)} صفحه تکمیل شده از ۶۰۴ صفحه`,
                        `${fmt(quranProgress.completedPages)} صفحة مكتملة من ٦٠٤ صفحات`,
                        `${fmt(quranProgress.completedPages)} of 604 Pages Completed`
                      )}
                    </h3>
                    <span className="text-[11px] text-amber-200 font-bold block mt-1">
                      {tr(
                        `جلسه پیشِ‌رو: شماره ${fmt(session.sessionNumber)} • شروع از صفحه ${fmt(quranProgress.activeStartPage)}`,
                        `الجلسة القادمة: رقم ${fmt(session.sessionNumber)} • تبدأ من الصفحة ${fmt(quranProgress.activeStartPage)}`,
                        `Active Session #${fmt(session.sessionNumber)} • Starting Page ${fmt(quranProgress.activeStartPage)}`
                      )}
                    </span>
                  </div>
                  <div className={isRtl ? 'text-left' : 'text-right'}>
                    <span className="text-3xl font-black text-amber-300">{fmt(quranProgress.percent)}{language === 'en' ? '%' : '٪'}</span>
                    <span className="text-[10px] text-emerald-200 block font-bold">{tr('تکمیل شده', 'مكتمل', 'Completed')}</span>
                  </div>
                </div>

                <div className="w-full bg-white/20 h-3 rounded-full overflow-hidden p-0.5">
                  <div
                    className="bg-gradient-to-r from-amber-300 to-emerald-400 h-full rounded-full transition-all duration-700"
                    style={{ width: `${quranProgress.percent}%` }}
                  />
                </div>

                <div className="grid grid-cols-3 gap-2 text-center pt-2 border-t border-white/10 text-xs font-bold">
                  <div>
                    <span className="text-[10px] text-emerald-300 block">{tr('جزء فعلی', 'الجزء الحالي', 'Current Juz')}</span>
                    <span className="text-sm font-black text-white">{tr(`جزء ${fmt(quranProgress.juz)}`, `الجزء ${fmt(quranProgress.juz)}`, `Juz ${fmt(quranProgress.juz)}`)}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-emerald-300 block">{tr('سوره مبارکه', 'السورة المباركة', 'Surah')}</span>
                    <span className="text-sm font-black text-white">{getLocalizedText(quranProgress.surah.name, language)}</span>
                  </div>
                  <div>
                    <span className="text-[10px] text-emerald-300 block">{tr('صفحات باقیمانده', 'الصفحات المتبقية', 'Pages Remaining')}</span>
                    <span className="text-sm font-black text-white">{tr(`${fmt(quranProgress.pagesLeft)} صفحه`, `${fmt(quranProgress.pagesLeft)} صفحة`, `${fmt(quranProgress.pagesLeft)} pages`)}</span>
                  </div>
                </div>
              </div>

              {/* Archive & Current Session Breakdown */}
              <div className="bg-white dark:bg-slate-800/80 p-4 sm:p-5 rounded-3xl border border-slate-200 dark:border-slate-700 space-y-3 shadow-2xs text-xs">
                <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-700 pb-2">
                  <span className="font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Archive className="w-4 h-4 text-emerald-600" />
                    <span>{tr('خلاصه آرشیو و جلسه جاری:', 'ملخص الأرشيف والجلسة الحالية:', 'Archive & Current Session Summary:')}</span>
                  </span>
                  <span className="text-[11px] font-black px-2 py-0.5 rounded-lg bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300">
                    {tr(`${fmt(quranProgress.sessionsCount)} جلسه آرشیو`, `${fmt(quranProgress.sessionsCount)} جلسات مؤرشفة`, `${fmt(quranProgress.sessionsCount)} archived`)}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 space-y-1">
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 font-bold block">
                      {tr('آخرین جلسه ثبت‌شده در آرشیو:', 'آخر جلسة مسجلة في الأرشيف:', 'Latest Archived Session:')}
                    </span>
                    {quranProgress.latestReport ? (
                      <>
                        <div className="font-black text-slate-900 dark:text-slate-100">
                          {tr(
                            `جلسه ${fmt(quranProgress.latestReport.sessionNumber || quranProgress.sessionsCount)} • تا صفحه ${fmt(quranProgress.latestReport.endPage)}`,
                            `الجلسة ${fmt(quranProgress.latestReport.sessionNumber || quranProgress.sessionsCount)} • إلى ص ${fmt(quranProgress.latestReport.endPage)}`,
                            `Session #${fmt(quranProgress.latestReport.sessionNumber || quranProgress.sessionsCount)} • Ended p.${fmt(quranProgress.latestReport.endPage)}`
                          )}
                        </div>
                        <div className="text-[11px] text-slate-600 dark:text-slate-300 font-bold">
                          {tr('میزبان:', 'المضيف:', 'Host:')} {getResolvedReportField(quranProgress.latestReport.hostName, quranProgress.latestReport.hostMemberId)}
                        </div>
                      </>
                    ) : (
                      <div className="text-[11px] text-slate-500 font-bold">
                        {tr('هنوز گزارشی ثبت نشده است', 'لا توجد جلسات مؤرشفة بعد', 'No archived sessions yet')}
                      </div>
                    )}
                  </div>

                  <div className="p-3 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-1">
                    <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-bold block">
                      {tr('جلسه جاری / پیشِ‌رو:', 'الجلسة الحالية / القادمة:', 'Current / Upcoming Session:')}
                    </span>
                    <div className="font-black text-emerald-950 dark:text-emerald-100">
                      {tr(
                        `جلسه ${fmt(session.sessionNumber)} • از صفحه ${fmt(session.startPage)} تا ${fmt(Math.min(604, session.endPage || session.startPage + 11))}`,
                        `الجلسة ${fmt(session.sessionNumber)} • من ص ${fmt(session.startPage)}`,
                        `Session #${fmt(session.sessionNumber)} • From p.${fmt(session.startPage)}`
                      )}
                    </div>
                    <div className="text-[11px] text-emerald-800 dark:text-emerald-300 font-bold">
                      {tr('میزبان:', 'المضيف:', 'Host:')}{' '}
                      {isMeaningfulHostName(session.hostName) && session.hostStatus !== 'rejected'
                        ? getResolvedSessionHostName(session)
                        : tr('در انتظار تعیین میزبان', 'بانتظار تحديد المضيف', 'Awaiting host')}
                    </div>
                  </div>
                </div>

                {quranProgress.sessionsCount > 0 && (
                  <div className="grid grid-cols-3 gap-2 text-center pt-1">
                    <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-900/50">
                      <span className="text-[10px] text-slate-500 block">{tr('کل صفحات قرائت‌شده', 'إجمالي الصفحات', 'Total Recited')}</span>
                      <span className="font-black text-emerald-700 dark:text-emerald-300">{fmt(quranProgress.totalPagesRecited)}</span>
                    </div>
                    <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-900/50">
                      <span className="text-[10px] text-slate-500 block">{tr('میانگین حضور', 'متوسط الحضور', 'Avg. Attendance')}</span>
                      <span className="font-black text-sky-700 dark:text-sky-300">{fmt(quranProgress.avgAttendance)} {tr('نفر', 'شخص', '')}</span>
                    </div>
                    <div className="p-2 rounded-xl bg-slate-50 dark:bg-slate-900/50">
                      <span className="text-[10px] text-slate-500 block">{tr('میانگین صفحه/جلسه', 'متوسط الصفحات', 'Avg. Pages/Session')}</span>
                      <span className="font-black text-amber-700 dark:text-amber-300">{fmt(quranProgress.avgPagesPerSession)}</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Hadith & Spiritual Benefits Card */}
              <div className="bg-emerald-50 dark:bg-slate-800/60 p-5 rounded-3xl border border-emerald-200 dark:border-emerald-800/60 space-y-3 text-xs leading-relaxed text-slate-800 dark:text-slate-200">
                <div className="flex items-center gap-2 font-black text-emerald-800 dark:text-emerald-300 text-sm">
                  <BookOpen className="w-4 h-4" />
                  <span>{tr('فضیلت و برکات تلاوت قرآن و صله رحم:', 'فضل وبركات تلاوة القرآن وصلة الرحم:', 'Virtue of Quran Recitation & Kinship Bonds:')}</span>
                </div>
                <p>
                  {tr('رسول گرامی اسلام (صلی‌الله علیه و آله و سلم) فرمودند:', 'قال رسول الله ﷺ:', 'The Prophet Muhammad (peace be upon him) said:')}
                  <span dir="rtl" className="font-bold text-emerald-950 dark:text-emerald-100 block my-1 italic bg-white/80 dark:bg-slate-900/60 p-2.5 rounded-xl border border-emerald-200/60 dark:border-emerald-900 text-right">
                    «مَا اجْتَمَعَ قَوْمٌ فِي بَيْتٍ مِنْ بُيُوتِ اللَّهِ يَتْلُونَ كِتَابَ اللَّهِ وَيَتَدَارَسُونَهُ بَيْنَهُمْ إِلَّا نَزَلَتْ عَلَيْهِمُ السَّكِينَةُ، وَغَشِيَتْهُمُ الرَّحْمَةُ، وَحَفَّتْهُمُ الْمَلَائِكَةُ»
                  </span>
                  {tr(
                    'هیچ گروهی در خانه‌ای گرد هم نمی‌آیند که کتاب خدا را تلاوت کنند، مگر آنکه آرامش بر آنان فرود می‌آید، رحمت آنان را فرامی‌گیرد و فرشتگان گرد آنان حلقه می‌زنند.',
                    'ما اجتمع قوم يقرأون كتاب الله ويتدارسونه بينهم إلا نزلت عليهم السكينة، وغشيتهم الرحمة، وحفتهم الملائكة.',
                    'No people gather together in a house of God reciting the Book of God and studying it together except that tranquility descends upon them, mercy envelops them, and the angels surround them.'
                  )}
                </p>
                <div className="pt-2 text-[11px] text-slate-600 dark:text-slate-400 font-bold">
                  {tr(
                    'سنت حسنه محافل هفتگی قرآن در خاندان صدیقی، سبب تحکیم پیوند خویشاوندی و صله رحم میان نسل‌های کهن‌دیار کاریان می‌گردد.',
                    'إن السنة الحسنة لمحافل القرآن الأسبوعية في عائلة صديقي تعزز أواصر القربى وصلة الرحم بين أجيال كاريان العريقة.',
                    'The cherished tradition of weekly family Quran gatherings strengthens kinship and unity across generations of the Seddiqi family of Karyan.'
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-900/90 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0 text-xs font-bold">
          <div className="text-slate-600 dark:text-slate-400 flex items-center gap-1.5 font-bold">
            <Users className="w-4 h-4 text-emerald-600" />
            <span>{tr(`حاضرین ثبت‌شده: ${fmt(totalAttendingGuests)} نفر`, `المسجلون للحضور: ${fmt(totalAttendingGuests)} شخصاً`, `Registered Guests: ${fmt(totalAttendingGuests)}`)}</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 rounded-xl transition-all cursor-pointer font-bold"
            >
              {tr('بستن', 'إغلاق', 'Close')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
