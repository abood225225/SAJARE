/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Award,
  BadgeCheck,
  Banknote,
  Building2,
  Calculator,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  Eye,
  EyeOff,
  FileDown,
  FileSpreadsheet,
  FileText,
  HeartHandshake,
  KeyRound,
  Landmark,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  MapPin,
  Megaphone,
  MessageCircle,
  Monitor,
  Phone,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  Scale,
  Search,
  Send,
  Settings,
  Shield,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Target,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import {
  CharityCampaignItem,
  CharityFundBucket,
  CharityFundMember,
  CharityFundSettings,
  CharityFundTransaction,
  CharityLoanRecord,
  CharityLoanStatus,
  CharityLoanType,
  CharityMemberCredentialEntry,
  CharityMembershipPlan,
  CharityPublicReportVisibility,
  CharityTxType,
  DEFAULT_CHARITY_FUND_SETTINGS,
  DEFAULT_PASSCODE_LOCKS,
  DEFAULT_REGIONAL_BRANCHES,
  FamilyMember,
  PasscodeLocksMap,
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
  deleteCharityLoanFromFirestore,
  deleteCharityMemberFromFirestore,
  deleteCharityTransactionFromFirestore,
  fetchAuthorizedCharityRecords,
  fetchCloudSnapshotViaRelay,
  getCachedPasscodeLocks,
  saveCharityFundSettingsToFirestore,
  saveCharityLoanToFirestore,
  saveCharityMemberToFirestore,
  saveCharityTransactionToFirestore,
  subscribeToCharityFundSettings,
  subscribeToCharityLoans,
  subscribeToCharityMembers,
  subscribeToCharityTransactions,
  subscribeToPasscodeLocks,
  upsertLocalCharityMemberCache,
} from '../firebase';
import {
  getStoredAdminToken,
  getStoredCharityManagerToken,
  isSectionPasscodeRequired,
  sanitizeExternalPaymentUrl,
  setStoredCharityManagerToken,
  verifySectionPasscode,
} from '../utils/sectionSecurity';
import { fetchBackendWithPhpFallback } from '../utils/platformApi';
import { useLanguage } from '../utils/i18n';
import { formatLocalizedDigits, matchesMemberLocalizedQuery } from '../utils/nameTransliteration';
import {
  getDisplayMemberName,
  isFemaleMemberLocked,
  useGenderPrivacyUnlocked,
} from '../utils/genderPrivacy';
import { formatMemberNameWithFather } from '../utils/relationship';
import {
  CharityExportMode,
  exportCharityReportToExcel,
  exportCharityReportToPdf,
  exportLoanContractToPdf,
} from '../utils/charityExport';
import {
  buildAnonymousAidCategorySummary,
  buildInstallmentReminderMessage,
  buildJalaliAnnualStatement,
  buildPublicTxLabel,
  buildSmsReminderUrl,
  buildWhatsAppReminderUrl,
  collectOverdueAndDueLoans,
  computeLoanPriorityQueue,
  computeSegregatedBalances,
  generateLoanInstallmentSchedule,
  isCommitteeFullyApproved,
  isTxConfidential,
  JALALI_MONTH_NAMES,
  resolveTxFundBucket,
} from '../utils/charityFundAnalytics';
import CharityFinancialChart, { CharityChartItem } from './CharityFinancialChart';

interface CharityFundModalProps {
  isOpen: boolean;
  onClose: () => void;
  members: Record<string, FamilyMember>;
  initialTab?: 'overview' | 'member' | 'manager';
  onTabChange?: (tab: 'overview' | 'member' | 'manager') => void;
  isSuperAdmin?: boolean;
}

type MainTab = 'overview' | 'member' | 'manager';
type ManagerSubTab = 'receipts' | 'loans' | 'members' | 'credentials' | 'reports' | 'settings';

const MEMBER_SESSION_KEY = 'shajareh_charity_member_session_v1';

interface StoredMemberSession {
  memberId: string;
  token: string;
}

function getTodayPersianDisplay(): string {
  try {
    return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().split('T')[0];
  }
}

interface CharityFundModalInnerProps extends CharityFundModalProps {
  branch: RegionalBranch;
  branches: RegionalBranch[];
  onSelectBranch: (branch: RegionalBranch) => void;
}

export default function CharityFundModal(props: CharityFundModalProps) {
  const [allBranches, setAllBranches] = useState<RegionalBranch[]>([DEFAULT_REGIONAL_BRANCHES.charity]);
  const [selectedId, setSelectedId] = useState<string>(() => getActiveBranchId('charity'));

  useEffect(() => {
    if (!props.isOpen) return;
    return subscribeRegionalBranches((list) => setAllBranches(list));
  }, [props.isOpen]);

  const moduleBranches = useMemo(() => getBranchesForModule(allBranches, 'charity'), [allBranches]);
  const activeBranch = useMemo(
    () => moduleBranches.find((b) => b.id === selectedId) || moduleBranches[0] || DEFAULT_REGIONAL_BRANCHES.charity,
    [moduleBranches, selectedId]
  );

  const handleSelectBranch = (next: RegionalBranch) => {
    setSelectedId(next.id);
    setActiveBranchId('charity', next.id);
  };

  if (!props.isOpen) return null;

  return (
    <CharityFundModalContent
      key={activeBranch.id}
      {...props}
      branch={activeBranch}
      branches={moduleBranches}
      onSelectBranch={handleSelectBranch}
    />
  );
}

function CharityFundModalContent({
  isOpen,
  onClose,
  members,
  initialTab = 'overview',
  onTabChange,
  branch,
  branches,
  onSelectBranch,
}: CharityFundModalInnerProps) {
  const isCustomBranch = branch.id !== 'karian';
  const { language, dir, isRtl, tr } = useLanguage();
  const isPrivacyUnlocked = useGenderPrivacyUnlocked();
  const toDigits = (val: string | number | undefined | null) => formatLocalizedDigits(val, language);
  const formatAmount = (amount: number, unit?: string) => {
    const formatted = Math.max(0, Math.round(amount || 0)).toLocaleString(
      language === 'en' ? 'en-US' : 'fa-IR'
    );
    return unit ? `${formatted} ${unit}` : formatted;
  };

  const [activeTab, setActiveTab] = useState<MainTab>(initialTab);
  const [managerSubTab, setManagerSubTab] = useState<ManagerSubTab>('receipts');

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

  // Synchronized Cloud States (public baseline is sanitized; authorized records held strictly in React RAM)
  const [settings, setSettings] = useState<CharityFundSettings>(DEFAULT_CHARITY_FUND_SETTINGS);
  const [charityMembers, setCharityMembers] = useState<CharityFundMember[]>([]);
  const [publicTransactions, setPublicTransactions] = useState<CharityFundTransaction[]>([]);
  const [publicLoans, setPublicLoans] = useState<CharityLoanRecord[]>([]);
  const [authorizedTxOverride, setAuthorizedTxOverride] = useState<CharityFundTransaction[] | null>(null);
  const [authorizedLoansOverride, setAuthorizedLoansOverride] = useState<CharityLoanRecord[] | null>(null);
  const [charityMemberCredentials, setCharityMemberCredentials] = useState<CharityMemberCredentialEntry[]>([]);
  const [passcodeLocks, setPasscodeLocks] = useState<PasscodeLocksMap>(() => getCachedPasscodeLocks());

  const transactions = authorizedTxOverride ?? publicTransactions;
  const loans = authorizedLoansOverride ?? publicLoans;

  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth < 768;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(max-width: 767px)');
    const apply = () => setIsMobileViewport(mq.matches);
    apply();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', apply);
      return () => mq.removeEventListener('change', apply);
    }
    mq.addListener(apply);
    return () => mq.removeListener(apply);
  }, []);

  const reloadCustomBranchData = async (silent = false) => {
    if (!isCustomBranch) return;
    const res = await fetchBranchData<any>('charity', branch.id);
    if (res.ok && res.data) {
      const s = res.data.settings && typeof res.data.settings === 'object' ? res.data.settings : {};
      setSettings({
        ...DEFAULT_CHARITY_FUND_SETTINGS,
        ...s,
        fundName: s.fundName || branch.title,
        subtitle: s.subtitle ?? (branch.regionLabel ? `${branch.cityName} • ${branch.regionLabel}` : branch.cityName),
      });
      if (Array.isArray(res.data.members)) setCharityMembers(res.data.members);
      if (Array.isArray(res.data.transactions)) {
        if (res.isManager) setAuthorizedTxOverride(res.data.transactions);
        else setPublicTransactions(res.data.transactions);
      }
      if (Array.isArray(res.data.loans)) {
        if (res.isManager) setAuthorizedLoansOverride(res.data.loans);
        else setPublicLoans(res.data.loans);
      }
      if (!silent && res.isManager) {
        setIsManagerUnlocked(true);
      }
    }
  };

  // Branch-aware persistence wrappers (Karian uses original Firestore/MySQL paths untouched)
  const saveCharitySettingsBr = async (next: CharityFundSettings): Promise<boolean> => {
    if (!isCustomBranch) return saveCharityFundSettingsToFirestore(next);
    const r = await saveBranchDataItem('charity', branch.id, 'settings', next as any);
    if (r.ok) setSettings(next);
    return r.ok;
  };
  const saveCharityMemberBr = async (mem: CharityFundMember): Promise<boolean> => {
    if (!isCustomBranch) return saveCharityMemberToFirestore(mem);
    const r = await saveBranchDataItem('charity', branch.id, 'member', mem as any, mem.id);
    if (r.ok) {
      setCharityMembers((prev) => {
        const idx = prev.findIndex((m) => m.id === mem.id);
        return idx >= 0 ? prev.map((m, i) => (i === idx ? mem : m)) : [mem, ...prev];
      });
    }
    return r.ok;
  };
  const deleteCharityMemberBr = async (memId: string): Promise<boolean> => {
    if (!isCustomBranch) return deleteCharityMemberFromFirestore(memId);
    const r = await deleteBranchDataItem('charity', branch.id, 'member', memId);
    if (r.ok) setCharityMembers((prev) => prev.filter((m) => m.id !== memId));
    return r.ok;
  };
  const saveCharityTxBr = async (tx: CharityFundTransaction): Promise<boolean> => {
    if (!isCustomBranch) return saveCharityTransactionToFirestore(tx);
    const r = await saveBranchDataItem('charity', branch.id, 'transaction', tx as any, tx.id);
    if (r.ok) {
      const updater = (prev: CharityFundTransaction[]) => {
        const idx = prev.findIndex((t) => t.id === tx.id);
        return idx >= 0 ? prev.map((t, i) => (i === idx ? tx : t)) : [tx, ...prev];
      };
      setPublicTransactions(updater);
      setAuthorizedTxOverride((prev) => (prev ? updater(prev) : prev));
    }
    return r.ok;
  };
  const deleteCharityTxBr = async (txId: string): Promise<boolean> => {
    if (!isCustomBranch) return deleteCharityTransactionFromFirestore(txId);
    const r = await deleteBranchDataItem('charity', branch.id, 'transaction', txId);
    if (r.ok) {
      setPublicTransactions((prev) => prev.filter((t) => t.id !== txId));
      setAuthorizedTxOverride((prev) => (prev ? prev.filter((t) => t.id !== txId) : prev));
    }
    return r.ok;
  };
  const saveCharityLoanBr = async (loan: CharityLoanRecord): Promise<boolean> => {
    if (!isCustomBranch) return saveCharityLoanToFirestore(loan);
    const r = await saveBranchDataItem('charity', branch.id, 'loan', loan as any, loan.id);
    if (r.ok) {
      const updater = (prev: CharityLoanRecord[]) => {
        const idx = prev.findIndex((l) => l.id === loan.id);
        return idx >= 0 ? prev.map((l, i) => (i === idx ? loan : l)) : [loan, ...prev];
      };
      setPublicLoans(updater);
      setAuthorizedLoansOverride((prev) => (prev ? updater(prev) : prev));
    }
    return r.ok;
  };
  const deleteCharityLoanBr = async (loanId: string): Promise<boolean> => {
    if (!isCustomBranch) return deleteCharityLoanFromFirestore(loanId);
    const r = await deleteBranchDataItem('charity', branch.id, 'loan', loanId);
    if (r.ok) {
      setPublicLoans((prev) => prev.filter((l) => l.id !== loanId));
      setAuthorizedLoansOverride((prev) => (prev ? prev.filter((l) => l.id !== loanId) : prev));
    }
    return r.ok;
  };

  useEffect(() => {
    if (!isOpen) return;
    if (isCustomBranch) {
      setSettings({
        ...DEFAULT_CHARITY_FUND_SETTINGS,
        fundName: branch.title,
        subtitle: branch.regionLabel ? `${branch.cityName} • ${branch.regionLabel}` : branch.cityName,
        cardNumber: '',
        shabaNumber: '',
        bankPaymentUrl: '',
        secondaryPaymentUrl: '',
        accountHolderName: '',
      });
      setCharityMembers([]);
      setPublicTransactions([]);
      setPublicLoans([]);
      void reloadCustomBranchData(true);
      const timer = setInterval(() => {
        void reloadCustomBranchData(true);
      }, 15000);
      return () => clearInterval(timer);
    }
    const u1 = subscribeToCharityFundSettings((s) => {
      const cleanSub = (s.subtitle || '').trim();
      setSettings(
        cleanSub === 'تعاون، قرض‌الحسنه بدون بهره و امور خیریه خاندان' ||
          cleanSub === 'تعاون، قرض‌الحسنه بدون بهره و اکرام نیازمندان طایفه'
          ? { ...s, subtitle: '' }
          : s
      );
    });
    const u2 = subscribeToCharityMembers(setCharityMembers);
    const u3 = subscribeToCharityTransactions(setPublicTransactions);
    const u4 = subscribeToCharityLoans(setPublicLoans);
    const u5 = subscribeToPasscodeLocks((l) => setPasscodeLocks(l || DEFAULT_PASSCODE_LOCKS));
    // Always pull latest settings/data when modal opens so mobile never stays stuck on stale localStorage cache
    void fetchCloudSnapshotViaRelay({ force: true }).catch(() => {});
    return () => {
      u1();
      u2();
      u3();
      u4();
      u5();
    };
  }, [isOpen, isCustomBranch, branch.id]);

  // Copy feedback for bank card / shaba
  const [copiedField, setCopiedField] = useState<'card' | 'shaba' | null>(null);
  const handleCopyText = async (text: string, field: 'card' | 'shaba') => {
    if (!text.trim()) return;
    try {
      await navigator.clipboard.writeText(text.trim());
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 2200);
    } catch {}
  };

  // Sanitized external payment gateway URLs
  const safePrimaryGatewayUrl = useMemo(
    () => sanitizeExternalPaymentUrl(settings.bankPaymentUrl),
    [settings.bankPaymentUrl]
  );
  const safeSecondaryGatewayUrl = useMemo(
    () => sanitizeExternalPaymentUrl(settings.secondaryPaymentUrl),
    [settings.secondaryPaymentUrl]
  );

  // Aggregate Fund Accounting (always computed transparently from real approved ledger + loans)
  const summary = useMemo(() => {
    const approvedTx = transactions.filter((t) => t.status === 'approved');
    const pendingTxCount = transactions.filter((t) => t.status === 'pending').length;

    const totalMembershipInflow = approvedTx
      .filter((t) => t.type === 'membership_dues')
      .reduce((acc, t) => acc + (Number(t.amount) || 0), 0);
    const totalDonationsInflow = approvedTx
      .filter((t) => t.type === 'charity_donation')
      .reduce((acc, t) => acc + (Number(t.amount) || 0), 0);
    const totalTotalInflow = totalMembershipInflow + totalDonationsInflow;

    const totalRepaymentsInflow = approvedTx
      .filter((t) => t.type === 'loan_repayment')
      .reduce((acc, t) => acc + (Number(t.amount) || 0), 0);

    const totalCharityGrantsOutflow = approvedTx
      .filter((t) => t.type === 'charity_grant' || t.type === 'fund_expense')
      .reduce((acc, t) => acc + (Number(t.amount) || 0), 0);

    const issuedLoans = loans.filter((l) => l.type !== 'grant' && (l.status === 'active' || l.status === 'settled'));
    const activeLoans = loans.filter((l) => l.type !== 'grant' && l.status === 'active');
    const settledLoans = loans.filter((l) => l.type !== 'grant' && l.status === 'settled');
    const pendingLoanRequestsCount = loans.filter((l) => l.status === 'requested').length;

    const totalLoansPrincipal = issuedLoans.reduce((acc, l) => acc + (Number(l.principalAmount) || 0), 0);
    const totalLoansPaidFromRecords = issuedLoans.reduce((acc, l) => acc + (Number(l.paidAmount) || 0), 0);

    // Avoid double counting if repayments are reflected on loans AND transactions
    const totalDisbursedByTx = approvedTx
      .filter((t) => t.type === 'loan_disbursement')
      .reduce((acc, t) => acc + (Number(t.amount) || 0), 0);
    const effectiveLoanDisbursed = Math.max(totalLoansPrincipal, totalDisbursedByTx);
    const effectiveRepaid = Math.max(totalRepaymentsInflow, totalLoansPaidFromRecords);

    const outstandingReceivables = Math.max(0, totalLoansPrincipal - totalLoansPaidFromRecords);
    const availableCashBalance =
      totalTotalInflow + effectiveRepaid - effectiveLoanDisbursed - totalCharityGrantsOutflow;

    const segregated = computeSegregatedBalances(
      approvedTx,
      effectiveLoanDisbursed,
      effectiveRepaid,
      totalMembershipInflow,
      totalDonationsInflow
    );

    const activeMembers = charityMembers.filter((m) => m.status === 'active');
    const monthlyMembersCount = activeMembers.filter((m) => m.membershipPlan === 'monthly').length;
    const annualMembersCount = activeMembers.filter((m) => m.membershipPlan === 'annual').length;

    const normalizeMemberName = (name?: string) => (name || '').trim().replace(/\s+/g, ' ').toLowerCase();
    const approvedDuesTx = approvedTx.filter(
      (t) => t.type === 'membership_dues' && (Number(t.amount) || 0) > 0
    );
    const paidDuesByMemberId = new Map<string, number>();
    const paidDuesByNormName = new Map<string, number>();
    for (const t of approvedDuesTx) {
      const amt = Number(t.amount) || 0;
      if (t.memberId) {
        paidDuesByMemberId.set(t.memberId, (paidDuesByMemberId.get(t.memberId) || 0) + amt);
      } else if (t.memberName) {
        const key = normalizeMemberName(t.memberName);
        if (key) paidDuesByNormName.set(key, (paidDuesByNormName.get(key) || 0) + amt);
      }
    }
    const annualQuotaTarget =
      (settings.annualFeeAmount || 0) > 0
        ? Number(settings.annualFeeAmount)
        : Math.max(0, (settings.monthlyFeeAmount || 0) * 12);

    const paidMembershipMemberIds = new Set<string>();
    const partialMembershipMemberIds = new Set<string>();
    for (const m of activeMembers) {
      const totalPaid =
        (paidDuesByMemberId.get(m.id) || 0) +
        (m.fullName ? paidDuesByNormName.get(normalizeMemberName(m.fullName)) || 0 : 0);
      if (totalPaid > 0 && (annualQuotaTarget <= 0 || totalPaid >= annualQuotaTarget)) {
        paidMembershipMemberIds.add(m.id);
      } else if (totalPaid > 0) {
        partialMembershipMemberIds.add(m.id);
      }
    }
    const paidMembershipMembersCount = paidMembershipMemberIds.size;
    const unpaidMembershipMembersCount = Math.max(0, activeMembers.length - paidMembershipMembersCount);

    return {
      totalMembershipInflow,
      totalDonationsInflow,
      totalTotalInflow,
      effectiveLoanDisbursed,
      effectiveRepaid,
      outstandingReceivables,
      totalCharityGrantsOutflow,
      availableCashBalance,
      ...segregated,
      activeMembersCount: activeMembers.length,
      monthlyMembersCount,
      annualMembersCount,
      paidMembershipMemberIds,
      partialMembershipMemberIds,
      annualQuotaTarget,
      paidMembershipMembersCount,
      unpaidMembershipMembersCount,
      issuedLoansCount: issuedLoans.length,
      activeLoansCount: activeLoans.length,
      settledLoansCount: settledLoans.length,
      pendingTxCount,
      pendingLoanRequestsCount,
      approvedLedger: approvedTx,
    };
  }, [transactions, loans, charityMembers, settings.annualFeeAmount, settings.monthlyFeeAmount]);

  const loanPriorityQueue = useMemo(
    () =>
      computeLoanPriorityQueue(
        charityMembers,
        transactions,
        loans,
        settings.monthlyDueDay || 5
      ),
    [charityMembers, transactions, loans, settings.monthlyDueDay]
  );

  const loanQueueByMemberId = useMemo(() => {
    const map = new Map<string, (typeof loanPriorityQueue)[number]>();
    loanPriorityQueue.forEach((item) => map.set(item.member.id, item));
    return map;
  }, [loanPriorityQueue]);

  const overdueLoanAlerts = useMemo(
    () =>
      collectOverdueAndDueLoans(
        loans,
        charityMembers,
        settings.monthlyDueDay || 5,
        language
      ),
    [loans, charityMembers, settings.monthlyDueDay, language]
  );

  const [selectedReportYear, setSelectedReportYear] = useState<number | undefined>(undefined);
  const annualStatement = useMemo(
    () =>
      buildJalaliAnnualStatement(
        charityMembers,
        transactions,
        loans,
        settings,
        selectedReportYear
      ),
    [charityMembers, transactions, loans, settings, selectedReportYear]
  );

  const [expandedLoanScheduleId, setExpandedLoanScheduleId] = useState<string | null>(null);
  const [contractPdfBusyId, setContractPdfBusyId] = useState<string | null>(null);
  const [copiedReminderLoanId, setCopiedReminderLoanId] = useState<string | null>(null);
  const [showPriorityQueuePanel, setShowPriorityQueuePanel] = useState<boolean>(false);

  const handleExportLoanContract = async (loan: CharityLoanRecord) => {
    if (contractPdfBusyId) return;
    setContractPdfBusyId(loan.id);
    try {
      const sched = generateLoanInstallmentSchedule(loan, settings.monthlyDueDay || 5, language);
      const linkedMem = loan.borrowerMemberId
        ? charityMembers.find((m) => m.id === loan.borrowerMemberId)
        : charityMembers.find((m) => m.fullName.trim() === loan.borrowerName.trim());
      await exportLoanContractToPdf({
        loan,
        settings,
        member: linkedMem,
        schedule: sched.items,
        language,
      });
    } finally {
      setContractPdfBusyId(null);
    }
  };

  // =========================================================================
  // Member Portal Auth & Self-Service State
  // =========================================================================
  const [memberSession, setMemberSession] = useState<StoredMemberSession | null>(() => {
    try {
      const raw = sessionStorage.getItem(MEMBER_SESSION_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.memberId && parsed?.token) return parsed;
      }
    } catch {}
    return null;
  });

  const currentMember = useMemo(
    () => (memberSession?.memberId ? charityMembers.find((m) => m.id === memberSession.memberId) || null : null),
    [charityMembers, memberSession]
  );

  const persistMemberSession = (next: StoredMemberSession | null) => {
    setMemberSession(next);
    try {
      if (next) sessionStorage.setItem(MEMBER_SESSION_KEY, JSON.stringify(next));
      else sessionStorage.removeItem(MEMBER_SESSION_KEY);
    } catch {}
  };

  const [memberAuthMode, setMemberAuthMode] = useState<'register' | 'login'>('register');
  const [regFullName, setRegFullName] = useState('');
  const [regTreeMemberId, setRegTreeMemberId] = useState('');
  const [treeSearchQuery, setTreeSearchQuery] = useState('');
  const [isTreeDropdownOpen, setIsTreeDropdownOpen] = useState(false);
  const treePickerContainerRef = useRef<HTMLDivElement | null>(null);
  const [regUsername, setRegUsername] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regNotes, setRegNotes] = useState('');
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [memberAuthBusy, setMemberAuthBusy] = useState(false);
  const [memberAuthFeedback, setMemberAuthFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  // Member receipt submission
  const [payType, setPayType] = useState<'membership_dues' | 'charity_donation' | 'loan_repayment'>('membership_dues');
  const [payLoanId, setPayLoanId] = useState<string>('');
  const [payAmount, setPayAmount] = useState<string>('');
  const [payMethod, setPayMethod] = useState<'gateway' | 'card' | 'cash'>('gateway');
  const [payTrackingCode, setPayTrackingCode] = useState('');
  const [payDateStr, setPayDateStr] = useState<string>(() => getTodayPersianDisplay());
  const [payNotes, setPayNotes] = useState('');
  const [payBusy, setPayBusy] = useState(false);
  const [payNotice, setPayNotice] = useState<string | null>(null);

  // Member loan request
  const [reqLoanType, setReqLoanType] = useState<CharityLoanType>('qard_al_hasan');
  const [reqLoanAmount, setReqLoanAmount] = useState<string>('');
  const [reqLoanMonths, setReqLoanMonths] = useState<string>('12');
  const [reqLoanGuarantor, setReqLoanGuarantor] = useState('');
  const [reqLoanPurpose, setReqLoanPurpose] = useState('');
  const [reqLoanBusy, setReqLoanBusy] = useState(false);
  const [reqLoanNotice, setReqLoanNotice] = useState<string | null>(null);

  // Member self password update
  const [showSelfPasswordForm, setShowSelfPasswordForm] = useState(false);
  const [selfOldPass, setSelfOldPass] = useState('');
  const [selfNewPass, setSelfNewPass] = useState('');
  const [selfPassMsg, setSelfPassMsg] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  // Tree member options (privacy-aware, rich with father's name for disambiguation)
  const treeMemberOptions = useMemo(() => {
    return Object.values(members || {})
      .filter((m): m is FamilyMember => Boolean(m && m.id && (m.firstName || m.lastName)))
      .filter((m) => !isFemaleMemberLocked(m, members, isPrivacyUnlocked))
      .map((m) => ({
        id: m.id,
        member: m,
        label: getDisplayMemberName(m, members, isPrivacyUnlocked, language, 'lady', false),
        richLabel: formatMemberNameWithFather(m, members, {
          showClan: true,
          showBirthYear: true,
          lang: language,
          isProtectedFemale: false,
        }),
      }))
      .sort((a, b) => a.label.localeCompare(b.label, language === 'en' ? 'en' : 'fa'));
  }, [members, isPrivacyUnlocked, language]);

  const filteredTreeMemberOptions = useMemo(() => {
    const q = treeSearchQuery.trim();
    if (!q) return treeMemberOptions.slice(0, 60);
    return treeMemberOptions
      .filter((o) =>
        matchesMemberLocalizedQuery(o.member, q, members, {
          includeProtectedFemales: isPrivacyUnlocked,
        })
      )
      .slice(0, 80);
  }, [treeMemberOptions, treeSearchQuery, members, isPrivacyUnlocked]);

  const selectedTreeOption = useMemo(
    () => (regTreeMemberId ? treeMemberOptions.find((o) => o.id === regTreeMemberId) || null : null),
    [regTreeMemberId, treeMemberOptions]
  );

  useEffect(() => {
    if (!isTreeDropdownOpen) return;
    const handleOutside = (ev: MouseEvent) => {
      if (treePickerContainerRef.current && !treePickerContainerRef.current.contains(ev.target as Node)) {
        setIsTreeDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isTreeDropdownOpen]);

  // Pre-fill recommended fee amount when switching plan or logging in
  useEffect(() => {
    if (currentMember && !payAmount) {
      const rec =
        currentMember.membershipPlan === 'annual' ? settings.annualFeeAmount : settings.monthlyFeeAmount;
      if (rec > 0) setPayAmount(String(rec));
    }
  }, [currentMember, settings.monthlyFeeAmount, settings.annualFeeAmount]);

  const handleMemberRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (memberAuthBusy) return;
    setMemberAuthFeedback(null);
    setMemberAuthBusy(true);
    try {
      const annualTarget =
        (settings.annualFeeAmount || 0) > 0
          ? Number(settings.annualFeeAmount)
          : (settings.monthlyFeeAmount || 0) * 12;
      if (isCustomBranch) {
        setMemberAuthFeedback({
          type: 'err',
          msg: tr(
            'برای عضویت در این شعبه، لطفاً از طریق مدیر همین شعبه (تب مدیریت ← افزودن عضو) ثبت‌نام کنید تا اطلاعات شما مستقل از کاریان ذخیره شود.',
            'للانضمام إلى هذا الفرع يرجى التواصل مع مدير الفرع لإضافتك.',
            'Please ask this branch manager to add your membership in the Manager panel.'
          ),
        });
        return;
      }
      const res = await fetchBackendWithPhpFallback('/api/charity/auth/register', 'charity_register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: regFullName.trim(),
          username: regUsername.trim(),
          password: regPassword,
          phone: regPhone.trim(),
          linkedTreeMemberId: regTreeMemberId || undefined,
          membershipPlan: 'annual',
          commitmentAmount: annualTarget,
          notes: regNotes.trim(),
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok || !data?.member) {
        setMemberAuthFeedback({
          type: 'err',
          msg: data?.error || tr('ثبت‌نام انجام نشد. لطفاً ورودی‌ها را بررسی کنید.', 'تعذر التسجيل.', 'Registration failed.'),
        });
        return;
      }
      upsertLocalCharityMemberCache(data.member);
      persistMemberSession({ memberId: data.member.id, token: data.memberToken || '' });
      setRegPassword('');
      setMemberAuthFeedback({
        type: 'ok',
        msg: tr('عضویت شما با موفقیت ثبت شد و وارد پنل شدید.', 'تم تسجيل عضويتك بنجاح.', 'Registration successful!'),
      });
    } catch {
      setMemberAuthFeedback({
        type: 'err',
        msg: tr('عدم ارتباط با سرور. لطفاً دوباره تلاش کنید.', 'تعذر الاتصال بالخادم.', 'Network error.'),
      });
    } finally {
      setMemberAuthBusy(false);
    }
  };

  const handleMemberLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (memberAuthBusy) return;
    setMemberAuthFeedback(null);
    setMemberAuthBusy(true);
    try {
      const res = await fetchBackendWithPhpFallback('/api/charity/auth/login', 'charity_login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: loginUsername.trim(),
          password: loginPassword,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok || !data?.member) {
        setMemberAuthFeedback({
          type: 'err',
          msg: data?.error || tr('نام کاربری یا رمز عبور نادرست است.', 'بيانات الدخول غير صحيحة.', 'Invalid credentials.'),
        });
        return;
      }
      upsertLocalCharityMemberCache(data.member);
      persistMemberSession({ memberId: data.member.id, token: data.memberToken || '' });
      setLoginPassword('');
      setMemberAuthFeedback(null);
    } catch {
      setMemberAuthFeedback({
        type: 'err',
        msg: tr('عدم ارتباط با سرور. لطفاً دوباره تلاش کنید.', 'تعذر الاتصال بالخادم.', 'Network error.'),
      });
    } finally {
      setMemberAuthBusy(false);
    }
  };

  // Payment plan switching removed: membership is annual with optional installments (up to 12) and informational guide only.

  const handleMemberSubmitReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentMember || payBusy) return;
    const amt = Math.floor(Number(payAmount) || 0);
    if (amt <= 0) return;
    setPayBusy(true);
    const tx: CharityFundTransaction = {
      id: `ctx_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      memberId: currentMember.id,
      memberName: currentMember.fullName,
      type: payType,
      amount: amt,
      dateStr: payDateStr.trim() || getTodayPersianDisplay(),
      trackingCode: payTrackingCode.trim(),
      paymentMethod: payMethod,
      planAtPayment: currentMember.membershipPlan,
      ...(payType === 'loan_repayment' && payLoanId ? { loanId: payLoanId } : {}),
      status: 'pending',
      notes: payNotes.trim(),
      createdAt: new Date().toISOString(),
    };
    const ok = await saveCharityTxBr(tx);
    setPayBusy(false);
    if (ok) {
      setAuthorizedTxOverride((prev) => (prev ? [tx, ...prev.filter((t) => t.id !== tx.id)] : prev));
      setPayTrackingCode('');
      setPayNotes('');
      setPayNotice(
        tr(
          'فیش واریزی شما ثبت شد و پس از تایید مسئول صندوق در تراز کل لحاظ می‌شود.',
          'تم تسجيل إيصال الدفع بنجاح وسيدرج بعد اعتماد مدير الصندوق.',
          'Payment receipt submitted and awaiting manager approval.'
        )
      );
      setTimeout(() => setPayNotice(null), 5000);
    }
  };

  const handleMemberRequestLoan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentMember || reqLoanBusy) return;
    const principal = Math.floor(Number(reqLoanAmount) || 0);
    const isGrant = reqLoanType === 'grant';
    const count = isGrant ? 0 : Math.max(1, Math.min(120, Math.floor(Number(reqLoanMonths) || 12)));
    if (principal <= 0) return;
    setReqLoanBusy(true);
    const loan: CharityLoanRecord = {
      id: `cloan_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      borrowerMemberId: currentMember.id,
      borrowerName: currentMember.fullName,
      guarantorName: isGrant ? '' : reqLoanGuarantor.trim(),
      type: reqLoanType,
      principalAmount: principal,
      paidAmount: 0,
      installmentCount: count,
      monthlyInstallmentAmount: isGrant ? 0 : Math.ceil(principal / count),
      startDate: getTodayPersianDisplay(),
      status: 'requested',
      purpose: reqLoanPurpose.trim(),
      isConfidential: settings.publicReportSections?.maskLoanBorrowersInPublic !== false,
      createdAt: new Date().toISOString(),
    };
    const ok = await saveCharityLoanBr(loan);
    setReqLoanBusy(false);
    if (ok) {
      setAuthorizedLoansOverride((prev) => (prev ? [loan, ...prev.filter((l) => l.id !== loan.id)] : prev));
      setReqLoanAmount('');
      setReqLoanPurpose('');
      setReqLoanGuarantor('');
      setReqLoanNotice(
        isGrant
          ? tr(
              'درخواست کمک بلاعوض شما با موفقیت ثبت شد و برای بررسی و تایید مدیر صندوق ارسال گردید.',
              'تم إرسال طلب المنحة غير المستردة لمسؤول الصندوق بنجاح.',
              'Non-refundable grant request submitted for review.'
            )
          : tr(
              'درخواست تسهیلات شما با موفقیت ثبت شد و برای بررسی مسئول صندوق ارسال گردید.',
              'تم إرسال طلب القرض لمسؤول الصندوق بنجاح.',
              'Loan request submitted for Fund Manager review.'
            )
      );
      setTimeout(() => setReqLoanNotice(null), 5000);
    }
  };

  const handleSelfPasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentMember || !memberSession?.token) return;
    setSelfPassMsg(null);
    try {
      const res = await fetchBackendWithPhpFallback('/api/charity/auth/reset-password', 'charity_reset_password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${memberSession.token}`,
        },
        body: JSON.stringify({
          memberId: currentMember.id,
          oldPassword: selfOldPass,
          newPassword: selfNewPass,
        }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok) {
        setSelfOldPass('');
        setSelfNewPass('');
        setSelfPassMsg({ type: 'ok', msg: tr('رمز عبور با موفقیت تغییر یافت.', 'تم تغيير كلمة المرور.', 'Password updated.') });
      } else {
        setSelfPassMsg({ type: 'err', msg: data?.error || tr('خطا در تغییر رمز', 'تعذر التغيير', 'Failed') });
      }
    } catch {
      setSelfPassMsg({ type: 'err', msg: tr('عدم ارتباط با سرور', 'تعذر الاتصال', 'Network error') });
    }
  };

  // =========================================================================
  // Fund Manager Auth & Controls (Default Passcode 3030, customizable/removable)
  // =========================================================================
  const [isManagerUnlocked, setIsManagerUnlocked] = useState<boolean>(
    () => (isCustomBranch ? Boolean(getBranchManagerToken('charity', branch.id)) : passcodeLocks.charity === false)
  );
  const [managerPasscodeInput, setManagerPasscodeInput] = useState('');
  const [managerAuthError, setManagerAuthError] = useState('');
  const [managerAuthBusy, setManagerAuthBusy] = useState(false);

  const lockManagerPanel = (switchToOverview = false) => {
    setIsManagerUnlocked(false);
    setManagerPasscodeInput('');
    setManagerAuthError('');
    if (isCustomBranch) {
      setBranchManagerToken('charity', branch.id, '');
    } else {
      setStoredCharityManagerToken(null);
    }
    setAuthorizedTxOverride(null);
    setAuthorizedLoansOverride(null);
    setCharityMemberCredentials([]);
    if (switchToOverview) {
      setActiveTab('overview');
    }
  };

  useEffect(() => {
    if (isCustomBranch) return;
    if (passcodeLocks.charity === false || !isSectionPasscodeRequired('charity')) {
      setIsManagerUnlocked(true);
      if (!getStoredCharityManagerToken() && passcodeLocks.charity === false) {
        void verifySectionPasscode('charity', '');
      }
    }
  }, [passcodeLocks.charity, isCustomBranch]);

  useEffect(() => {
    if (isCustomBranch) return;
    if ((!isOpen || activeTab !== 'manager') && passcodeLocks.charity !== false && isManagerUnlocked) {
      lockManagerPanel(false);
    }
  }, [isOpen, activeTab, passcodeLocks.charity, isManagerUnlocked, isCustomBranch]);

  useEffect(() => {
    return () => {
      if (!isCustomBranch && getCachedPasscodeLocks().charity !== false) {
        setStoredCharityManagerToken(null);
      }
    };
  }, [isCustomBranch]);

  const handleTabSwitch = (nextTab: MainTab) => {
    if (activeTab === 'manager' && nextTab !== 'manager' && passcodeLocks.charity !== false) {
      lockManagerPanel(false);
    }
    setActiveTab(nextTab);
  };

  const handleCloseModal = () => {
    if (passcodeLocks.charity !== false) {
      lockManagerPanel(false);
    }
    onClose();
  };

  const refreshAuthorizedCharityRecords = async (explicitToken?: string) => {
    if (isCustomBranch) {
      await reloadCustomBranchData(true);
      return;
    }
    const token =
      explicitToken ||
      (isManagerUnlocked ? getStoredCharityManagerToken() || getStoredAdminToken() : '') ||
      memberSession?.token ||
      '';
    if (!token) {
      setAuthorizedTxOverride(null);
      setAuthorizedLoansOverride(null);
      setCharityMemberCredentials([]);
      return;
    }
    const res = await fetchAuthorizedCharityRecords(token);
    if (res?.ok) {
      setAuthorizedTxOverride(res.charityTransactions);
      setAuthorizedLoansOverride(res.charityLoans);
      if (Array.isArray(res.charityMemberCredentials)) {
        setCharityMemberCredentials(res.charityMemberCredentials);
      } else if (res.scope !== 'manager') {
        setCharityMemberCredentials([]);
      }
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    if (isCustomBranch) {
      if (isManagerUnlocked) void reloadCustomBranchData(true);
      return;
    }
    if (isManagerUnlocked || memberSession?.token) {
      void refreshAuthorizedCharityRecords();
    } else {
      setAuthorizedTxOverride(null);
      setAuthorizedLoansOverride(null);
      setCharityMemberCredentials([]);
    }
  }, [isOpen, isManagerUnlocked, memberSession?.token, isCustomBranch]);

  const handleManagerUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (managerAuthBusy) return;
    setManagerAuthBusy(true);
    setManagerAuthError('');
    try {
      if (isCustomBranch) {
        const res = await verifyBranchManagerPasscode('charity', branch.id, managerPasscodeInput.trim());
        if (res.ok) {
          setIsManagerUnlocked(true);
          setManagerPasscodeInput('');
          await reloadCustomBranchData(true);
        } else {
          setManagerAuthError(
            res.error || tr('رمز عبور مدیر این شعبه نادرست است.', 'رمز إدارة هذا الفرع غير صحيح.', 'Incorrect branch manager passcode.')
          );
        }
        return;
      }
      const res = await verifySectionPasscode('charity', managerPasscodeInput.trim());
      if (res.valid) {
        setIsManagerUnlocked(true);
        setManagerPasscodeInput('');
        void refreshAuthorizedCharityRecords(res.token || undefined);
      } else {
        setManagerAuthError(
          tr('رمز عبور مدیریت صندوق نادرست است.', 'رمز إدارة الصندوق غير صحيح.', 'Incorrect Fund Manager passcode.')
        );
      }
    } finally {
      setManagerAuthBusy(false);
    }
  };

  // Manager: Direct Transaction Entry (with Segregation, Confidentiality & 2-Person Committee)
  const [mgrTxMemberId, setMgrTxMemberId] = useState('');
  const [mgrTxManualName, setMgrTxManualName] = useState('');
  const [mgrTxType, setMgrTxType] = useState<CharityTxType>('membership_dues');
  const [mgrTxBucket, setMgrTxBucket] = useState<CharityFundBucket>('zakat');
  const [mgrTxAmount, setMgrTxAmount] = useState('');
  const [mgrTxMethod, setMgrTxMethod] = useState<'gateway' | 'card' | 'cash'>('card');
  const [mgrTxTracking, setMgrTxTracking] = useState('');
  const [mgrTxDate, setMgrTxDate] = useState(() => getTodayPersianDisplay());
  const [mgrTxNotes, setMgrTxNotes] = useState('');
  const [mgrTxConfidential, setMgrTxConfidential] = useState<boolean>(true);
  const [mgrTxOtherConfidential, setMgrTxOtherConfidential] = useState<boolean>(false);
  const [mgrTxPublicCategory, setMgrTxPublicCategory] = useState<string>('کمک معیشتی و اکرام');
  const [mgrTxCaseCode, setMgrTxCaseCode] = useState<string>(() =>
    String(Math.floor(100 + (Date.now() % 900)))
  );
  const [mgrComm1Name, setMgrComm1Name] = useState('');
  const [mgrComm1Approved, setMgrComm1Approved] = useState(false);
  const [mgrComm2Name, setMgrComm2Name] = useState('');
  const [mgrComm2Approved, setMgrComm2Approved] = useState(false);
  const [mgrTxBusy, setMgrTxBusy] = useState(false);
  const [confirmDeleteTxId, setConfirmDeleteTxId] = useState<string | null>(null);

  useEffect(() => {
    if (settings.committeeMember1Name && !mgrComm1Name) {
      setMgrComm1Name(settings.committeeMember1Name);
    }
    if (settings.committeeMember2Name && !mgrComm2Name) {
      setMgrComm2Name(settings.committeeMember2Name);
    }
  }, [settings.committeeMember1Name, settings.committeeMember2Name]);

  const handleManagerAddTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mgrTxBusy) return;
    const amt = Math.floor(Number(mgrTxAmount) || 0);
    if (amt <= 0) return;
    const selectedMem = charityMembers.find((m) => m.id === mgrTxMemberId);
    const displayName = selectedMem?.fullName || mgrTxManualName.trim() || tr('عضو / خیر گرامی', 'متبرع كريم', 'Contributor');

    const resolvedBucket: CharityFundBucket =
      mgrTxType === 'membership_dues' || mgrTxType === 'loan_disbursement' || mgrTxType === 'loan_repayment'
        ? 'qard'
        : mgrTxType === 'fund_expense'
        ? mgrTxBucket
        : 'zakat';

    const isGrant = mgrTxType === 'charity_grant';
    const isOtherConf = !isGrant && (mgrTxType === 'charity_donation' || mgrTxType === 'fund_expense') && mgrTxOtherConfidential;
    const comm1 = mgrComm1Name.trim() || settings.committeeMember1Name?.trim() || '';
    const comm2 = mgrComm2Name.trim() || settings.committeeMember2Name?.trim() || '';
    const bothCommitteeSigned = Boolean(
      isGrant && mgrComm1Approved && mgrComm2Approved && comm1 && comm2
    );
    const txStatus = isGrant && !bothCommitteeSigned ? 'pending' : 'approved';

    const newTx: CharityFundTransaction = {
      id: `ctx_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      ...(selectedMem ? { memberId: selectedMem.id } : {}),
      memberName: displayName,
      type: mgrTxType,
      fundBucket: resolvedBucket,
      amount: amt,
      dateStr: mgrTxDate.trim() || getTodayPersianDisplay(),
      trackingCode: mgrTxTracking.trim(),
      paymentMethod: mgrTxMethod,
      ...(selectedMem ? { planAtPayment: selectedMem.membershipPlan } : {}),
      status: txStatus,
      notes: mgrTxNotes.trim(),
      ...(isGrant
        ? {
            isConfidential: mgrTxConfidential,
            publicCategoryTitle: mgrTxPublicCategory.trim() || 'کمک مومنانه محرمانه',
            confidentialCaseCode: mgrTxCaseCode.trim() || String(Math.floor(100 + (Date.now() % 900))),
            investigationCommittee: {
              firstApprover: comm1,
              firstApproved: mgrComm1Approved,
              secondApprover: comm2,
              secondApproved: mgrComm2Approved,
              ...(bothCommitteeSigned ? { verifiedAt: new Date().toISOString() } : {}),
            },
          }
        : isOtherConf
        ? {
            isConfidential: true,
            publicCategoryTitle:
              mgrTxType === 'charity_donation' ? 'صدقه و نذر محرمانه خیر' : 'هزینه اجرایی محرمانه صندوق',
            confidentialCaseCode: String(Math.floor(100 + (Date.now() % 900))),
          }
        : {}),
      createdAt: new Date().toISOString(),
    };

    setMgrTxBusy(true);
    await saveCharityTxBr(newTx);
    setAuthorizedTxOverride((prev) => (prev ? [newTx, ...prev.filter((t) => t.id !== newTx.id)] : prev));
    setMgrTxBusy(false);
    setMgrTxAmount('');
    setMgrTxTracking('');
    setMgrTxNotes('');
    setMgrTxManualName('');
    setMgrTxOtherConfidential(false);
    setMgrComm1Approved(false);
    setMgrComm2Approved(false);
    setMgrTxCaseCode(String(Math.floor(100 + (Date.now() % 900))));
  };

  // Manager: Issue New Loan
  const [mgrLoanBorrowerId, setMgrLoanBorrowerId] = useState('');
  const [mgrLoanBorrowerManual, setMgrLoanBorrowerManual] = useState('');
  const [mgrLoanType, setMgrLoanType] = useState<CharityLoanType>('qard_al_hasan');
  const [mgrLoanPrincipal, setMgrLoanPrincipal] = useState('');
  const [mgrLoanInstallments, setMgrLoanInstallments] = useState('12');
  const [mgrLoanGuarantor, setMgrLoanGuarantor] = useState('');
  const [mgrLoanPurpose, setMgrLoanPurpose] = useState('');
  const [mgrLoanConfidential, setMgrLoanConfidential] = useState<boolean>(true);
  const [mgrLoanBusy, setMgrLoanBusy] = useState(false);
  const [confirmDeleteLoanId, setConfirmDeleteLoanId] = useState<string | null>(null);

  const handleManagerCreateLoan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mgrLoanBusy) return;
    const principal = Math.floor(Number(mgrLoanPrincipal) || 0);
    const isGrant = mgrLoanType === 'grant';
    const count = isGrant ? 0 : Math.max(1, Math.min(240, Math.floor(Number(mgrLoanInstallments) || 12)));
    if (principal <= 0) return;
    const borrowerMem = charityMembers.find((m) => m.id === mgrLoanBorrowerId);
    const borrowerName = borrowerMem?.fullName || mgrLoanBorrowerManual.trim();
    if (!borrowerName) return;

    setMgrLoanBusy(true);
    const loanId = `cloan_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const today = getTodayPersianDisplay();
    const caseCode = loanId.slice(-4).toUpperCase();
    const newLoan: CharityLoanRecord = {
      id: loanId,
      ...(borrowerMem ? { borrowerMemberId: borrowerMem.id } : {}),
      borrowerName,
      guarantorName: isGrant ? '' : mgrLoanGuarantor.trim(),
      type: mgrLoanType,
      principalAmount: principal,
      paidAmount: 0,
      installmentCount: count,
      monthlyInstallmentAmount: isGrant ? 0 : Math.ceil(principal / count),
      startDate: today,
      status: isGrant ? 'settled' : 'active',
      purpose: mgrLoanPurpose.trim(),
      isConfidential: mgrLoanConfidential,
      confidentialCaseCode: caseCode,
      createdAt: new Date().toISOString(),
    };
    const disburseTx: CharityFundTransaction = {
      id: `ctx_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      ...(borrowerMem ? { memberId: borrowerMem.id } : {}),
      memberName: borrowerName,
      type: isGrant ? 'charity_grant' : 'loan_disbursement',
      ...(isGrant ? { fundBucket: 'zakat' as const } : {}),
      amount: principal,
      dateStr: today,
      paymentMethod: 'card',
      status: 'approved',
      loanId,
      isConfidential: mgrLoanConfidential,
      confidentialCaseCode: caseCode,
      notes:
        mgrLoanPurpose.trim() ||
        (mgrLoanType === 'grant'
          ? 'پرداخت کمک بلاعوض'
          : mgrLoanType === 'qard_al_hasan'
          ? 'پرداخت قرض‌الحسنه'
          : 'پرداخت وام صندوق'),
      createdAt: new Date().toISOString(),
    };
    await saveCharityLoanBr(newLoan);
    await saveCharityTxBr(disburseTx);
    setAuthorizedLoansOverride((prev) => (prev ? [newLoan, ...prev.filter((l) => l.id !== newLoan.id)] : prev));
    setAuthorizedTxOverride((prev) => (prev ? [disburseTx, ...prev.filter((t) => t.id !== disburseTx.id)] : prev));
    setMgrLoanBusy(false);
    setMgrLoanPrincipal('');
    setMgrLoanBorrowerManual('');
    setMgrLoanGuarantor('');
    setMgrLoanPurpose('');
  };

  const handleApproveLoanRequest = async (loan: CharityLoanRecord) => {
    const today = getTodayPersianDisplay();
    const isGrant = loan.type === 'grant';
    const updatedLoan: CharityLoanRecord = {
      ...loan,
      status: isGrant ? 'settled' : 'active',
      startDate: today,
      updatedAt: new Date().toISOString(),
    };
    const disburseTx: CharityFundTransaction = {
      id: `ctx_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      ...(loan.borrowerMemberId ? { memberId: loan.borrowerMemberId } : {}),
      memberName: loan.borrowerName,
      type: isGrant ? 'charity_grant' : 'loan_disbursement',
      ...(isGrant ? { fundBucket: 'zakat' as const } : {}),
      amount: loan.principalAmount,
      dateStr: today,
      paymentMethod: 'card',
      status: 'approved',
      loanId: loan.id,
      ...(typeof loan.isConfidential === 'boolean' ? { isConfidential: loan.isConfidential } : {}),
      ...(loan.confidentialCaseCode ? { confidentialCaseCode: loan.confidentialCaseCode } : {}),
      notes:
        loan.purpose ||
        (isGrant
          ? tr('پرداخت کمک بلاعوض تاییدشده', 'صرف منحة غير مستردة معتمدة', 'Approved non-refundable grant')
          : tr('پرداخت تسهیلات تاییدشده', 'صرف القرض المعتمد', 'Approved loan disbursement')),
      createdAt: new Date().toISOString(),
    };
    await saveCharityLoanBr(updatedLoan);
    await saveCharityTxBr(disburseTx);
    setAuthorizedLoansOverride((prev) => (prev ? prev.map((l) => (l.id === loan.id ? updatedLoan : l)) : prev));
    setAuthorizedTxOverride((prev) => (prev ? [disburseTx, ...prev.filter((t) => t.id !== disburseTx.id)] : prev));
  };

  const [customInstallmentLoanId, setCustomInstallmentLoanId] = useState<string | null>(null);
  const [customInstallmentAmount, setCustomInstallmentAmount] = useState<string>('');

  const handleRecordLoanInstallment = async (loan: CharityLoanRecord, overrideAmount?: number) => {
    const remaining = Math.max(0, loan.principalAmount - loan.paidAmount);
    if (remaining <= 0) return;
    const requestedAmt =
      typeof overrideAmount === 'number' && overrideAmount > 0
        ? overrideAmount
        : Math.max(1, loan.monthlyInstallmentAmount || remaining);
    const payAmt = Math.min(remaining, Math.floor(requestedAmt));
    if (payAmt <= 0) return;
    const nextPaid = loan.paidAmount + payAmt;
    const nextStatus: CharityLoanStatus = nextPaid >= loan.principalAmount ? 'settled' : 'active';
    const today = getTodayPersianDisplay();

    const updatedLoan: CharityLoanRecord = {
      ...loan,
      paidAmount: nextPaid,
      status: nextStatus,
      updatedAt: new Date().toISOString(),
    };
    const repayTx: CharityFundTransaction = {
      id: `ctx_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      ...(loan.borrowerMemberId ? { memberId: loan.borrowerMemberId } : {}),
      memberName: loan.borrowerName,
      type: 'loan_repayment',
      amount: payAmt,
      dateStr: today,
      paymentMethod: 'card',
      status: 'approved',
      loanId: loan.id,
      ...(typeof loan.isConfidential === 'boolean' ? { isConfidential: loan.isConfidential } : {}),
      ...(loan.confidentialCaseCode ? { confidentialCaseCode: loan.confidentialCaseCode } : {}),
      notes: tr('وصول قسط تسهیلات', 'سداد قسط', 'Loan installment repayment'),
      createdAt: new Date().toISOString(),
    };
    await saveCharityLoanBr(updatedLoan);
    await saveCharityTxBr(repayTx);
    setAuthorizedLoansOverride((prev) => (prev ? prev.map((l) => (l.id === loan.id ? updatedLoan : l)) : prev));
    setAuthorizedTxOverride((prev) => (prev ? [repayTx, ...prev.filter((t) => t.id !== repayTx.id)] : prev));
    setCustomInstallmentLoanId(null);
    setCustomInstallmentAmount('');
  };

  const handleApprovePendingReceipt = async (tx: CharityFundTransaction) => {
    if (tx.type === 'charity_grant' && !isCommitteeFullyApproved(tx)) {
      return;
    }
    const updatedTx: CharityFundTransaction = {
      ...tx,
      status: 'approved',
      updatedAt: new Date().toISOString(),
    };
    await saveCharityTxBr(updatedTx);
    setAuthorizedTxOverride((prev) => (prev ? prev.map((t) => (t.id === tx.id ? updatedTx : t)) : prev));
    if (tx.type === 'loan_repayment' && tx.loanId) {
      const targetLoan = loans.find((l) => l.id === tx.loanId);
      if (targetLoan && targetLoan.status === 'active') {
        const nextPaid = Math.min(
          targetLoan.principalAmount,
          (Number(targetLoan.paidAmount) || 0) + Math.max(0, Number(tx.amount) || 0)
        );
        const nextStatus: CharityLoanStatus =
          nextPaid >= targetLoan.principalAmount ? 'settled' : 'active';
        const updatedLoan: CharityLoanRecord = {
          ...targetLoan,
          paidAmount: nextPaid,
          status: nextStatus,
          updatedAt: new Date().toISOString(),
        };
        await saveCharityLoanBr(updatedLoan);
        setAuthorizedLoansOverride((prev) =>
          prev ? prev.map((l) => (l.id === targetLoan.id ? updatedLoan : l)) : prev
        );
      }
    }
  };

  // Interactive Loan Calculator (Overview helper)
  const [calcLoanAmount, setCalcLoanAmount] = useState<string>('20000000');
  const [calcLoanMonths, setCalcLoanMonths] = useState<string>('12');

  // Manager: Members Search, Dues Filter & Reset Password + Credentials Vault
  const [memberSearchQuery, setMemberSearchQuery] = useState('');
  const [memberDuesFilter, setMemberDuesFilter] = useState<'all' | 'paid' | 'unpaid'>('all');
  const [confirmDeleteMemberId, setConfirmDeleteMemberId] = useState<string | null>(null);
  const [resetPassTargetId, setResetPassTargetId] = useState<string | null>(null);
  const [resetPassNewVal, setResetPassNewVal] = useState('');
  const [resetPassFeedback, setResetPassFeedback] = useState<string | null>(null);
  const [credSearchQuery, setCredSearchQuery] = useState('');
  const [revealedCredIds, setRevealedCredIds] = useState<Set<string>>(() => new Set());
  const [copiedCredKey, setCopiedCredKey] = useState<string | null>(null);
  const [credDraftPasswords, setCredDraftPasswords] = useState<Record<string, string>>({});
  const [credSavingId, setCredSavingId] = useState<string | null>(null);
  const [credFeedback, setCredFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);
  const [showAddCredMemberForm, setShowAddCredMemberForm] = useState(false);
  const [mgrNewName, setMgrNewName] = useState('');
  const [mgrNewUsername, setMgrNewUsername] = useState('');
  const [mgrNewPassword, setMgrNewPassword] = useState('');
  const [mgrNewPhone, setMgrNewPhone] = useState('');
  const [mgrNewBusy, setMgrNewBusy] = useState(false);
  const [loanMatrixOnlyBorrowers, setLoanMatrixOnlyBorrowers] = useState(true);
  const [donationMatrixOnlyDonors, setDonationMatrixOnlyDonors] = useState(true);

  const mergeLocalCredentialEntry = (mem: CharityFundMember, recoveredPassword: string) => {
    const nowIso = new Date().toISOString();
    setCharityMemberCredentials((prev) => {
      const nextEntry: CharityMemberCredentialEntry = {
        id: mem.id,
        fullName: mem.fullName,
        username: mem.username,
        phone: mem.phone,
        status: mem.status,
        membershipPlan: mem.membershipPlan,
        recoveredPassword,
        passwordUpdatedAt: nowIso,
        joinedAt: mem.joinedAt,
      };
      const exists = prev.some((c) => c.id === mem.id);
      return exists ? prev.map((c) => (c.id === mem.id ? nextEntry : c)) : [nextEntry, ...prev];
    });
  };

  const mergedCredentialEntries = useMemo<CharityMemberCredentialEntry[]>(() => {
    const byId = new Map<string, CharityMemberCredentialEntry>();
    for (const c of charityMemberCredentials) {
      byId.set(c.id, c);
    }
    return charityMembers.map((mem) => {
      const existing = byId.get(mem.id);
      return {
        id: mem.id,
        fullName: mem.fullName,
        username: mem.username,
        phone: mem.phone,
        status: mem.status,
        membershipPlan: mem.membershipPlan,
        recoveredPassword: existing?.recoveredPassword ?? null,
        passwordUpdatedAt: existing?.passwordUpdatedAt || mem.updatedAt || mem.joinedAt,
        joinedAt: existing?.joinedAt || mem.joinedAt,
      };
    });
  }, [charityMembers, charityMemberCredentials]);

  const filteredCredentialEntries = useMemo(() => {
    const q = credSearchQuery.trim().toLowerCase();
    if (!q) return mergedCredentialEntries;
    return mergedCredentialEntries.filter(
      (c) =>
        c.fullName.toLowerCase().includes(q) ||
        c.username.toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q)
    );
  }, [mergedCredentialEntries, credSearchQuery]);

  const generateEasyMemorablePassword = () => {
    const letters = 'abcdefghjkmnpqrstuvwxyz';
    const digits = '23456789';
    const pick = (pool: string) => pool[Math.floor(Math.random() * pool.length)];
    return `${pick(letters)}${pick(letters)}${pick(digits)}${pick(digits)}${pick(digits)}${pick(digits)}`;
  };

  const handleCopyCredentialField = async (text: string, copyKey: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCredKey(copyKey);
      setTimeout(() => setCopiedCredKey((curr) => (curr === copyKey ? null : curr)), 2200);
    } catch {}
  };

  // Per-member approved payment breakdown (used in Member Passport & Manager Members tab)
  const memberPaymentStatsMap = useMemo(() => {
    const map = new Map<string, { dues: number; donations: number; repayments: number; pendingCount: number }>();
    const norm = (v?: string) => (v || '').trim().replace(/\s+/g, ' ').toLowerCase();
    const idByNormName = new Map<string, string>();
    charityMembers.forEach((m) => {
      map.set(m.id, { dues: 0, donations: 0, repayments: 0, pendingCount: 0 });
      if (m.fullName) idByNormName.set(norm(m.fullName), m.id);
    });
    for (const tx of transactions) {
      const resolvedId = tx.memberId || (!tx.memberId && tx.memberName ? idByNormName.get(norm(tx.memberName)) : undefined);
      if (!resolvedId) continue;
      const entry = map.get(resolvedId);
      if (!entry) continue;
      if (tx.status === 'pending') {
        entry.pendingCount += 1;
      } else if (tx.status === 'approved') {
        const amt = Math.max(0, Number(tx.amount) || 0);
        if (tx.type === 'membership_dues') entry.dues += amt;
        else if (tx.type === 'charity_donation') entry.donations += amt;
        else if (tx.type === 'loan_repayment') entry.repayments += amt;
      }
    }
    return map;
  }, [charityMembers, transactions]);

  const filteredCharityMembers = useMemo(() => {
    const q = memberSearchQuery.trim().toLowerCase();
    return charityMembers.filter((m) => {
      if (memberDuesFilter === 'paid' && (m.status !== 'active' || !summary.paidMembershipMemberIds.has(m.id))) {
        return false;
      }
      if (memberDuesFilter === 'unpaid' && (m.status !== 'active' || summary.paidMembershipMemberIds.has(m.id))) {
        return false;
      }
      if (!q) return true;
      return (
        m.fullName.toLowerCase().includes(q) ||
        m.username.toLowerCase().includes(q) ||
        (m.phone || '').toLowerCase().includes(q)
      );
    });
  }, [charityMembers, memberSearchQuery, memberDuesFilter, summary.paidMembershipMemberIds]);

  // Manager: New Campaign Builder Draft
  const [newCampTitle, setNewCampTitle] = useState('');
  const [newCampTarget, setNewCampTarget] = useState('');
  const [newCampCollected, setNewCampCollected] = useState('0');
  const [newCampDeadline, setNewCampDeadline] = useState('');
  const [newCampDesc, setNewCampDesc] = useState('');

  // Manager: Transactions Ledger Filters & Manager-Only Excel/PDF Exports
  const [mgrLedgerSearch, setMgrLedgerSearch] = useState('');
  const [mgrLedgerStatusFilter, setMgrLedgerStatusFilter] = useState<'all' | 'approved' | 'pending' | 'rejected'>('all');
  const [mgrLedgerTypeFilter, setMgrLedgerTypeFilter] = useState<'all' | CharityTxType>('all');
  const [exportBusy, setExportBusy] = useState<'excel' | 'pdf' | 'public-excel' | 'public-pdf' | null>(null);
  const [exportNotice, setExportNotice] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  const filteredManagerTransactions = useMemo(() => {
    const q = mgrLedgerSearch.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (mgrLedgerStatusFilter !== 'all' && tx.status !== mgrLedgerStatusFilter) return false;
      if (mgrLedgerTypeFilter !== 'all' && tx.type !== mgrLedgerTypeFilter) return false;
      if (!q) return true;
      return (
        (tx.memberName || '').toLowerCase().includes(q) ||
        (tx.trackingCode || '').toLowerCase().includes(q) ||
        (tx.notes || '').toLowerCase().includes(q) ||
        (tx.dateStr || '').toLowerCase().includes(q)
      );
    });
  }, [transactions, mgrLedgerSearch, mgrLedgerStatusFilter, mgrLedgerTypeFilter]);

  const handleManagerExport = async (
    format: 'excel' | 'pdf',
    exportMode: CharityExportMode = 'manager_full'
  ) => {
    if (!isManagerUnlocked || exportBusy) return;
    setExportNotice(null);
    const busyKey = exportMode === 'anonymous_public' ? (`public-${format}` as const) : format;
    setExportBusy(busyKey);
    try {
      const filterParts: string[] = [];
      if (mgrLedgerStatusFilter !== 'all') {
        filterParts.push(
          `${tr('وضعیت:', 'الحالة:', 'Status:')} ${
            mgrLedgerStatusFilter === 'approved'
              ? tr('تاییدشده', 'معتمد', 'Approved')
              : mgrLedgerStatusFilter === 'pending'
              ? tr('در انتظار تایید', 'قيد الانتظار', 'Pending')
              : tr('رد شده', 'مرفوض', 'Rejected')
          }`
        );
      }
      if (mgrLedgerTypeFilter !== 'all') {
        filterParts.push(`${tr('نوع:', 'النوع:', 'Type:')} ${getTxTypeLabel(mgrLedgerTypeFilter)}`);
      }
      if (mgrLedgerSearch.trim() && exportMode !== 'anonymous_public') {
        filterParts.push(`${tr('جستجو:', 'بحث:', 'Query:')} "${mgrLedgerSearch.trim()}"`);
      }

      const payload = {
        settings,
        members: charityMembers,
        transactions: exportMode === 'anonymous_public' ? transactions.filter((t) => t.status === 'approved') : filteredManagerTransactions,
        allTransactions: transactions,
        loans,
        summary,
        language,
        mode: exportMode,
        filterSummaryText: filterParts.length > 0 ? filterParts.join(' • ') : undefined,
      };

      const saved =
        format === 'excel'
          ? await exportCharityReportToExcel(payload)
          : await exportCharityReportToPdf(payload);

      if (saved) {
        setExportNotice({
          type: 'ok',
          msg:
            exportMode === 'anonymous_public'
              ? tr(
                  `فایل ${format === 'excel' ? 'اکسل (.xlsx)' : 'PDF'} بی‌نام گزارش عمومی (با حفظ کامل آبروی گیرندگان) با موفقیت آماده و دانلود شد.`,
                  'تم إنشاء التقرير العام المجهول الهوية بنجاح.',
                  'Anonymous public dignity report exported successfully.'
                )
              : format === 'excel'
              ? tr(
                  'فایل اکسل (.xlsx) گزارش جامع صندوق و ریز تراکنش‌ها با موفقیت ایجاد و دانلود شد.',
                  'تم إنشاء وتنزيل ملف إكسل (.xlsx) لتقرير الصندوق بنجاح.',
                  'Excel (.xlsx) charity fund report exported successfully.'
                )
              : tr(
                  'فایل PDF گزارش جامع صندوق و ریز تراکنش‌ها با موفقیت ایجاد و دانلود شد.',
                  'تم إنشاء وتنزيل ملف PDF لتقرير الصندوق بنجاح.',
                  'PDF charity fund report exported successfully.'
                ),
        });
        setTimeout(() => setExportNotice(null), 5000);
      }
    } catch (err) {
      console.error('Charity export error:', err);
      setExportNotice({
        type: 'err',
        msg: tr(
          'خطا در تولید فایل خروجی گزارش. لطفاً دوباره تلاش کنید.',
          'تعذر إنشاء ملف التقرير. يرجى المحاولة مرة أخرى.',
          'Failed to generate export file.'
        ),
      });
    } finally {
      setExportBusy(null);
    }
  };

  const handleManagerResetMemberPassword = async (memberId: string, overridePassword?: string) => {
    const trimmed = (overridePassword ?? resetPassNewVal).trim();
    if (trimmed.length < 4) {
      const errMsg = tr('رمز جدید باید حداقل ۴ کاراکتر باشد.', 'يجب أن لا يقل الرمز عن ٤ أحرف.', 'Min 4 chars required.');
      setResetPassFeedback(errMsg);
      setCredFeedback({ type: 'err', msg: errMsg });
      return;
    }
    const token = getStoredCharityManagerToken() || getStoredAdminToken();
    setCredSavingId(memberId);
    setCredFeedback(null);
    try {
      const res = await fetchBackendWithPhpFallback('/api/charity/auth/reset-password', 'charity_reset_password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ memberId, newPassword: trimmed }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok) {
        const mem = charityMembers.find((m) => m.id === memberId);
        const recovered = String(data?.recoveredPassword || trimmed);
        if (mem) {
          mergeLocalCredentialEntry(mem, recovered);
        }
        setRevealedCredIds((prev) => {
          const next = new Set(prev);
          next.add(memberId);
          return next;
        });
        setCredDraftPasswords((prev) => {
          const next = { ...prev };
          delete next[memberId];
          return next;
        });
        setResetPassTargetId(null);
        setResetPassNewVal('');
        const okMsg = tr(
          `رمز عبور جدید برای ${mem?.fullName || 'عضو'} ذخیره و در دفتر رمز مدیر ثبت شد: ${recovered}`,
          `تم حفظ كلمة المرور الجديدة بنجاح: ${recovered}`,
          `Password saved and stored in manager vault: ${recovered}`
        );
        setResetPassFeedback(okMsg);
        setCredFeedback({ type: 'ok', msg: okMsg });
        setTimeout(() => {
          setResetPassFeedback(null);
          setCredFeedback(null);
        }, 6000);
      } else {
        const errMsg = data?.error || tr('امکان تغییر رمز نبود.', 'تعذر تغيير كلمة المرور.', 'Failed to reset password.');
        setResetPassFeedback(errMsg);
        setCredFeedback({ type: 'err', msg: errMsg });
      }
    } catch {
      const netErr = tr('خطا در ارتباط با سرور', 'خطأ في الاتصال', 'Server error');
      setResetPassFeedback(netErr);
      setCredFeedback({ type: 'err', msg: netErr });
    } finally {
      setCredSavingId(null);
    }
  };

  const handleManagerCreateMemberWithCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mgrNewBusy) return;
    setCredFeedback(null);
    const fullName = mgrNewName.trim();
    const username = mgrNewUsername.trim();
    const password = mgrNewPassword.trim() || generateEasyMemorablePassword();
    if (!fullName || !username || password.length < 4) {
      setCredFeedback({
        type: 'err',
        msg: tr('نام، نام کاربری (حداقل ۳ کاراکتر) و رمز (حداقل ۴ کاراکتر) را کامل وارد کنید.', 'يرجى إكمال البيانات.', 'Please fill required fields.'),
      });
      return;
    }
    setMgrNewBusy(true);
    try {
      const annualTarget =
        (settings.annualFeeAmount || 0) > 0
          ? Number(settings.annualFeeAmount)
          : (settings.monthlyFeeAmount || 0) * 12;
      if (isCustomBranch) {
        const newMem: CharityFundMember = {
          id: `cm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          fullName,
          username,
          phone: mgrNewPhone.trim(),
          membershipPlan: 'annual',
          commitmentAmount: annualTarget,
          status: 'active',
          joinedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        const ok = await saveCharityMemberBr(newMem);
        if (!ok) {
          setCredFeedback({
            type: 'err',
            msg: tr('خطا در ذخیره عضو جدید در این شعبه. مطمئن شوید وارد پنل مدیریت همین شعبه شده‌اید.', 'تعذر إضافة العضو.', 'Failed to add member to branch.'),
          });
          return;
        }
        setMgrNewName('');
        setMgrNewUsername('');
        setMgrNewPassword('');
        setMgrNewPhone('');
        setShowAddCredMemberForm(false);
        setCredFeedback({
          type: 'ok',
          msg: tr('عضو جدید با موفقیت در این شعبه ثبت شد.', 'تمت إضافة العضو الجديد بنجاح.', 'Member added to this branch.'),
        });
        return;
      }
      const res = await fetchBackendWithPhpFallback('/api/charity/auth/register', 'charity_register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName,
          username,
          password,
          phone: mgrNewPhone.trim(),
          membershipPlan: 'annual',
          commitmentAmount: annualTarget,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok || !data?.member) {
        setCredFeedback({
          type: 'err',
          msg: data?.error || tr('خطا در ثبت عضو جدید.', 'تعذر إضافة العضو.', 'Failed to add member.'),
        });
        return;
      }
      upsertLocalCharityMemberCache(data.member);
      mergeLocalCredentialEntry(data.member, password);
      setRevealedCredIds((prev) => {
        const next = new Set(prev);
        next.add(data.member.id);
        return next;
      });
      setMgrNewName('');
      setMgrNewUsername('');
      setMgrNewPassword('');
      setMgrNewPhone('');
      setShowAddCredMemberForm(false);
      setCredFeedback({
        type: 'ok',
        msg: tr(
          `عضو «${data.member.fullName}» با نام کاربری @${data.member.username} و رمز «${password}» ثبت شد.`,
          `تم تسجيل العضو ${data.member.fullName} بنجاح.`,
          `Member ${data.member.fullName} created.`
        ),
      });
    } catch {
      setCredFeedback({
        type: 'err',
        msg: tr('خطا در ارتباط با سرور.', 'خطأ في الاتصال.', 'Network error.'),
      });
    } finally {
      setMgrNewBusy(false);
    }
  };

  // Manager: Settings Draft
  const [draftSettings, setDraftSettings] = useState<CharityFundSettings>(settings);
  const [visEditTarget, setVisEditTarget] = useState<'desktop' | 'mobile'>('desktop');
  const [settingsSavedMsg, setSettingsSavedMsg] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);
  const [settingsBusy, setSettingsBusy] = useState(false);

  useEffect(() => {
    setDraftSettings(settings);
  }, [settings]);

  const draftDesktopVis: CharityPublicReportVisibility = {
    ...DEFAULT_CHARITY_FUND_SETTINGS.publicReportSections,
    ...(draftSettings.publicReportSections || {}),
  };
  const draftMobileVis: CharityPublicReportVisibility = {
    ...draftDesktopVis,
    ...(draftSettings.publicReportSectionsMobile || {}),
  };
  const activeDraftVis = visEditTarget === 'mobile' ? draftMobileVis : draftDesktopVis;
  const otherDraftVis = visEditTarget === 'mobile' ? draftDesktopVis : draftMobileVis;

  const updateActiveDraftVis = (patch: Partial<CharityPublicReportVisibility>) => {
    setDraftSettings((prev) => {
      const baseDesktop: CharityPublicReportVisibility = {
        ...DEFAULT_CHARITY_FUND_SETTINGS.publicReportSections,
        ...(prev.publicReportSections || {}),
      };
      const baseMobile: CharityPublicReportVisibility = {
        ...baseDesktop,
        ...(prev.publicReportSectionsMobile || {}),
      };
      if (visEditTarget === 'mobile') {
        return {
          ...prev,
          publicReportSections: baseDesktop,
          publicReportSectionsMobile: { ...baseMobile, ...patch },
        };
      }
      return {
        ...prev,
        publicReportSections: { ...baseDesktop, ...patch },
        publicReportSectionsMobile: baseMobile,
      };
    });
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (settingsBusy) return;
    setSettingsSavedMsg(null);
    const rawPrimary = (draftSettings.bankPaymentUrl || '').trim();
    const rawSecondary = (draftSettings.secondaryPaymentUrl || '').trim();
    if (rawPrimary && !sanitizeExternalPaymentUrl(rawPrimary)) {
      setSettingsSavedMsg({
        type: 'err',
        msg: tr(
          'لینک درگاه بانک اصلی باید با https:// یا http:// شروع شود.',
          'يجب أن يبدأ رابط بوابة الدفع بـ https:// أو http://.',
          'Primary gateway URL must start with https:// or http://'
        ),
      });
      return;
    }
    if (rawSecondary && !sanitizeExternalPaymentUrl(rawSecondary)) {
      setSettingsSavedMsg({
        type: 'err',
        msg: tr(
          'لینک پرداخت دوم باید با https:// یا http:// شروع شود.',
          'يجب أن يبدأ الرابط الثاني بـ https:// أو http://.',
          'Secondary payment URL must start with https:// or http://'
        ),
      });
      return;
    }

    setSettingsBusy(true);
    const ok = await saveCharitySettingsBr({
      ...draftSettings,
      bankPaymentUrl: rawPrimary ? sanitizeExternalPaymentUrl(rawPrimary) : '',
      secondaryPaymentUrl: rawSecondary ? sanitizeExternalPaymentUrl(rawSecondary) : '',
    });
    setSettingsBusy(false);
    if (ok) {
      setSettingsSavedMsg({
        type: 'ok',
        msg: tr(
          'تنظیمات صندوق، درگاه بانک و بخش‌های گزارش عمومی برای همه ذخیره و اعمال شد.',
          'تم حفظ إعدادات الصندوق وبوابة الدفع وإعدادات العرض العام للجميع.',
          'Fund settings, gateway URL, and public report controls saved globally.'
        ),
      });
      setTimeout(() => setSettingsSavedMsg(null), 4000);
    } else {
      setSettingsSavedMsg({
        type: 'err',
        msg: tr('خطا در ذخیره تنظیمات صندوق', 'تعذر حفظ الإعدادات', 'Failed to save settings'),
      });
    }
  };

  if (!isOpen) return null;

  const getTxTypeLabel = (type: CharityTxType) => {
    switch (type) {
      case 'membership_dues':
        return tr('حق عضویت', 'اشتراك عضو', 'Membership Dues');
      case 'charity_donation':
        return tr('زکات و خیرات', 'الزكاة والخيرات', 'Zakat & Charity');
      case 'loan_disbursement':
        return tr('اعطای وام / قرض‌الحسنه', 'صرف قرض حسن', 'Loan Disbursement');
      case 'loan_repayment':
        return tr('وصول قسط تسهیلات', 'سداد قسط قرض', 'Installment Repayment');
      case 'charity_grant':
        return tr('اکرام و کمک بلاعوض', 'منحة وإعانة خيرية', 'Charity Grant');
      case 'fund_expense':
        return tr('هزینه جاری امور خیر', 'مصروف خيري', 'Charity Expense');
    }
  };

  const getLoanTypeLabel = (type: CharityLoanType) => {
    switch (type) {
      case 'qard_al_hasan':
        return tr('قرض‌الحسنه', 'قرض حسن', 'Qard al-Hasan');
      case 'loan':
        return tr('وام', 'قرض', 'Loan');
      case 'grant':
        return tr('کمک بلاعوض', 'منحة غير مستردة', 'Non-Refundable Grant');
    }
  };

  const getTxStatusBadge = (status: CharityFundTransaction['status']) => {
    if (status === 'approved') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
          <Check className="w-3 h-3" />
          <span>{tr('تایید شده', 'معتمد', 'Approved')}</span>
        </span>
      );
    }
    if (status === 'rejected') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
          <X className="w-3 h-3" />
          <span>{tr('رد شده', 'مرفوض', 'Rejected')}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-black bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
        <Clock className="w-3 h-3" />
        <span>{tr('در انتظار تایید', 'بانتظار الاعتماد', 'Pending')}</span>
      </span>
    );
  };

  const currency = settings.currencyUnit || 'تومان';
  const desktopPubVis: CharityPublicReportVisibility = {
    ...DEFAULT_CHARITY_FUND_SETTINGS.publicReportSections,
    ...(settings.publicReportSections || {}),
  };
  const mobilePubVis: CharityPublicReportVisibility = {
    ...desktopPubVis,
    ...(settings.publicReportSectionsMobile || {}),
  };
  // Use separate visibility config for Mobile vs Desktop while keeping privacy/anonymization rules unified
  const pubVis: CharityPublicReportVisibility = {
    ...(isMobileViewport ? mobilePubVis : desktopPubVis),
    showAnonymousAidCategories: desktopPubVis.showAnonymousAidCategories,
    maskLoanBorrowersInPublic: desktopPubVis.maskLoanBorrowersInPublic,
    hideIndividualAidRowsInPublic: desktopPubVis.hideIndividualAidRowsInPublic,
  };

  const isSummaryStatsEnabled = pubVis.showSummaryStats !== false;
  const showTotalInflowCard = isSummaryStatsEnabled && pubVis.showTotalInflowStat !== false;
  const showLoansDisbursedCard = isSummaryStatsEnabled && pubVis.showLoansDisbursedStat !== false;
  const showRepaidAndReceivablesCard = isSummaryStatsEnabled && pubVis.showRepaidAndReceivablesStat !== false;
  const showCharityGrantsCard = isSummaryStatsEnabled && pubVis.showCharityGrantsStat !== false;
  const showAvailableBalanceCard = isSummaryStatsEnabled && pubVis.showAvailableBalanceStat !== false;

  const visibleAggregateCardsCount = [
    showTotalInflowCard,
    showLoansDisbursedCard,
    showRepaidAndReceivablesCard,
    showCharityGrantsCard,
    showAvailableBalanceCard,
  ].filter(Boolean).length;

  const aggregateGridColsClass =
    visibleAggregateCardsCount === 1
      ? 'grid-cols-1 max-w-md'
      : visibleAggregateCardsCount === 2
      ? 'grid-cols-1 sm:grid-cols-2'
      : visibleAggregateCardsCount === 3
      ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
      : visibleAggregateCardsCount === 4
      ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
      : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-5';

  return (
    <div
      dir={dir}
      className="fixed inset-0 z-[1000] bg-black/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
      onClick={handleCloseModal}
      id="charity-fund-modal-overlay"
    >
      <div
        className={`bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-6xl max-h-[94vh] flex flex-col overflow-hidden ${
          isRtl ? 'text-right' : 'text-left'
        }`}
        onClick={(e) => e.stopPropagation()}
        id="charity-fund-modal"
      >
        {/* Top Modal Header */}
        <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3.5 sm:px-6 py-3 sm:py-4 flex items-center justify-between gap-2 sm:gap-3 shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
            <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
              <HeartHandshake className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-lg font-black text-slate-900 dark:text-white leading-snug">
                {tr(
                  `صندوق خیریه و قرض‌الحسنه ${branch.cityName}`,
                  `صندوق الخيرية والقرض الحسن – ${branch.cityName}`,
                  `Charity & Loan Fund – ${branch.cityName}`
                )}
              </h2>
              {(isCustomBranch && branch.regionLabel) ||
              (settings.subtitle?.trim() &&
                settings.subtitle.trim() !== branch.cityName &&
                settings.subtitle.trim() !== `${branch.cityName} • ${branch.regionLabel || ''}`) ? (
                <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                  {isCustomBranch && branch.regionLabel
                    ? branch.regionLabel
                    : settings.subtitle?.trim()}
                </p>
              ) : null}
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {safePrimaryGatewayUrl && (
              <a
                href={safePrimaryGatewayUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[36px] sm:min-h-[40px] px-2.5 sm:px-3.5 py-1.5 sm:py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-[11px] sm:text-xs font-black flex items-center gap-1.5 shadow-xs transition-colors whitespace-nowrap"
                id="btn-header-bank-gateway"
              >
                <Landmark className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">{tr('پرداخت از درگاه بانک', 'الدفع عبر بوابة البنك', 'Bank Payment Gateway')}</span>
                <span className="sm:hidden">{tr('درگاه', 'بوابة', 'Pay')}</span>
              </a>
            )}
            <button
              type="button"
              onClick={handleCloseModal}
              className="p-1.5 sm:p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              title={tr('بستن', 'إغلاق', 'Close')}
              id="btn-close-charity-modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Multi-Branch / City Selector Bar */}
        <div className="bg-emerald-900 dark:bg-slate-900 px-2.5 sm:px-6 py-2 border-b border-emerald-800/60 dark:border-slate-800 shrink-0 relative z-10 w-full">
          <RegionalBranchBar
            module="charity"
            branches={branches}
            activeBranch={branch}
            onSelectBranch={onSelectBranch}
            language={language}
            accent="emerald"
            compact
          />
        </div>

        {/* Navigation Tabs */}
        <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 py-2 flex items-center gap-2 overflow-x-auto no-scrollbar shrink-0">
          <button
            type="button"
            onClick={() => handleTabSwitch('overview')}
            className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-black flex items-center gap-2 whitespace-nowrap cursor-pointer transition-all ${
              activeTab === 'overview'
                ? 'bg-emerald-700 text-white shadow-xs'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
            id="tab-charity-overview"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>{tr('گزارش و تراز کلی صندوق', 'التقرير والميزان العام للصندوق', 'Fund Overview & Ledger')}</span>
          </button>

          <button
            type="button"
            onClick={() => handleTabSwitch('member')}
            className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-black flex items-center gap-2 whitespace-nowrap cursor-pointer transition-all ${
              activeTab === 'member'
                ? 'bg-emerald-700 text-white shadow-xs'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
            id="tab-charity-member"
          >
            <UserPlus className="w-4 h-4" />
            <span>
              {currentMember
                ? tr(`پنل عضویت (${currentMember.fullName})`, `حساب العضو (${currentMember.fullName})`, `Member (${currentMember.fullName})`)
                : tr('اعلام حضور، عضویت و ورود اعضاء', 'تسجيل العضوية والدخول', 'Join & Member Portal')}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleTabSwitch('manager')}
            className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-black flex items-center gap-2 whitespace-nowrap cursor-pointer transition-all ${
              activeTab === 'manager'
                ? 'bg-slate-900 dark:bg-amber-600 text-white shadow-xs'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
            id="tab-charity-manager"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>{tr('پنل مدیریت صندوق', 'لوحة إدارة الصندوق', 'Fund Manager')}</span>
            {(summary.pendingTxCount + summary.pendingLoanRequestsCount) > 0 && (
              <span className="px-1.5 py-0.5 rounded-md bg-amber-500 text-white text-[10px] font-black tabular-nums">
                {toDigits(summary.pendingTxCount + summary.pendingLoanRequestsCount)}
              </span>
            )}
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* ============================================================== */}
          {/* TAB 1: PUBLIC OVERVIEW & AGGREGATE REPORT                       */}
          {/* ============================================================== */}
          {activeTab === 'overview' && (
            <div className="space-y-5">
              {/* Manager Announcement Banner (if set) */}
              {Boolean(settings.announcementText?.trim()) && (
                <div
                  className="bg-amber-50/90 dark:bg-amber-950/35 border border-amber-300/80 dark:border-amber-800 rounded-2xl px-4 py-3 flex items-start gap-3"
                  id="charity-overview-announcement"
                >
                  <div className="w-8 h-8 rounded-xl bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200 flex items-center justify-center shrink-0 mt-0.5">
                    <Megaphone className="w-4 h-4" />
                  </div>
                  <div className="space-y-0.5 min-w-0">
                    <div className="text-[11px] font-black text-amber-900 dark:text-amber-200">
                      {tr('اطلاعیه هیئت امنا و مدیریت صندوق', 'إعلان مجلس أمناء الصندوق', 'Fund Management Announcement')}
                    </div>
                    <p className="text-xs text-amber-950 dark:text-amber-100 leading-relaxed">
                      {settings.announcementText}
                    </p>
                  </div>
                </div>
              )}

              {/* Intro + Membership Rates Banner */}
              <div className="charity-fund-card relative overflow-hidden bg-white/60 dark:bg-slate-900/55 backdrop-blur-xl border border-white/80 dark:border-emerald-400/20 rounded-3xl p-5 sm:p-6 shadow-[0_8px_32px_rgba(16,185,129,0.10)] dark:shadow-[0_12px_40px_rgba(0,0,0,0.4)] ring-1 ring-emerald-500/10 dark:ring-emerald-400/10">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-12 -right-12 w-40 h-40 rounded-full bg-emerald-400/20 dark:bg-emerald-500/15 blur-2xl"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-14 -left-10 w-44 h-44 rounded-full bg-sky-300/20 dark:bg-teal-500/10 blur-2xl"
                />
                <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-2 max-w-2xl">
                    <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                      {settings.description}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 pt-1 text-xs font-black tabular-nums">
                      <span className="px-3 py-1 rounded-xl bg-sky-500/10 dark:bg-sky-400/15 backdrop-blur-md text-sky-800 dark:text-sky-200 border border-sky-400/25 dark:border-sky-400/25">
                        {tr('حق عضویت سالانه:', 'الاشتراك السنوي:', 'Annual Dues:')}{' '}
                        {formatAmount(summary.annualQuotaTarget, currency)}
                      </span>
                      <span className="px-3 py-1 rounded-xl bg-emerald-500/10 dark:bg-emerald-400/15 backdrop-blur-md text-emerald-800 dark:text-emerald-200 border border-emerald-400/25 dark:border-emerald-400/25">
                        {tr('قابل پرداخت یکجا یا در حداکثر ۱۲ قسط (ماهی', 'دفعة واحدة أو حتى ١٢ قسطاً (شهرياً:', 'Lump sum or up to 12 installments (~')}{' '}
                        {formatAmount(Math.ceil(summary.annualQuotaTarget / 12), currency)}
                        {tr(')', ')', ')')}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setMemberAuthMode('register');
                        setActiveTab('member');
                      }}
                      className="min-h-[42px] px-4 py-2 bg-emerald-700/90 hover:bg-emerald-700 backdrop-blur-md text-white rounded-2xl text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-sm border border-emerald-500/30 transition-all"
                      id="btn-overview-join-fund"
                    >
                      <UserPlus className="w-4 h-4" />
                      <span>{tr('اعلام حضور و عضویت در صندوق', 'التسجيل والانضمام للصندوق', 'Join Charity Fund')}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Aggregate Financial KPIs (each card individually controllable from Fund Manager panel) */}
              {visibleAggregateCardsCount > 0 && (
                <div className="space-y-2" id="charity-aggregate-stats-section">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                      <Wallet className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                      <span>
                        {tr(
                          'آمار تجمیعی دریافتی‌ها، پرداختی‌ها و تراز کل صندوق',
                          'الإحصاءات الإجمالية للمقبوضات والمدفوعات وميزان الصندوق',
                          'Aggregate Fund Inflows, Outflows & Net Balance'
                        )}
                      </span>
                    </h3>
                  </div>

                  <div className={`grid ${aggregateGridColsClass} gap-3 tabular-nums`}>
                    {showTotalInflowCard && (
                      <div
                        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1"
                        id="charity-kpi-total-inflow"
                      >
                        <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400">
                          <span>{tr('کل منابع و واریزی‌ها', 'إجمالي الموارد والاشتراكات', 'Total Inflows')}</span>
                          <ArrowDownLeft className="w-4 h-4 text-emerald-600" />
                        </div>
                        <div className="text-lg font-black text-emerald-700 dark:text-emerald-400">
                          {formatAmount(summary.totalTotalInflow, currency)}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {tr('حق عضویت + کمک‌های خیریه', 'الاشتراكات + التبرعات الخيرية', 'Dues + Donations')}
                        </div>
                      </div>
                    )}

                    {showLoansDisbursedCard && (
                      <div
                        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1"
                        id="charity-kpi-loans-disbursed"
                      >
                        <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400">
                          <span>{tr('تسهیلات و قرض‌الحسنه اعطایی', 'القروض الحسنة المصروفة', 'Loans Disbursed')}</span>
                          <Banknote className="w-4 h-4 text-sky-600" />
                        </div>
                        <div className="text-lg font-black text-sky-700 dark:text-sky-400">
                          {formatAmount(summary.effectiveLoanDisbursed, currency)}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {toDigits(summary.issuedLoansCount)} {tr('فقره تسهیلات ثبت‌شده', 'قروض مسجلة', 'loans issued')}
                        </div>
                      </div>
                    )}

                    {showRepaidAndReceivablesCard && (
                      <div
                        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1"
                        id="charity-kpi-repaid-receivables"
                      >
                        <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400">
                          <span>{tr('اقساط وصولی / مانده مطالبات', 'الأقساط المحصلة / المتبقية', 'Repaid / Outstanding')}</span>
                          <CheckCircle2 className="w-4 h-4 text-indigo-600" />
                        </div>
                        <div className="text-lg font-black text-indigo-700 dark:text-indigo-400">
                          {formatAmount(summary.effectiveRepaid, currency)}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {tr('مانده در جریان:', 'المتبقي:', 'Receivable:')}{' '}
                          {formatAmount(summary.outstandingReceivables, currency)}
                        </div>
                      </div>
                    )}

                    {showCharityGrantsCard && (
                      <div
                        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-1"
                        id="charity-kpi-charity-grants"
                      >
                        <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400">
                          <span>{tr('مصارف امور خیریه بلاعوض', 'المساعدات الخيرية المباشرة', 'Charity Grants')}</span>
                          <ArrowUpRight className="w-4 h-4 text-amber-600" />
                        </div>
                        <div className="text-lg font-black text-amber-700 dark:text-amber-400">
                          {formatAmount(summary.totalCharityGrantsOutflow, currency)}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {tr('اکرام و دستگیری نیازمندان', 'إكرام المحتاجين والمستحقين', 'Direct charitable aid')}
                        </div>
                      </div>
                    )}

                    {showAvailableBalanceCard && (
                      <div
                        className="bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-800 rounded-xl p-4 space-y-1"
                        id="charity-kpi-available-balance"
                      >
                        <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
                          <span>{tr('موجودی نقد قابل تخصیص', 'الرصيد النقدي المتاح', 'Available Fund Balance')}</span>
                          <Wallet className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                        </div>
                        <div className="text-lg font-black text-slate-900 dark:text-white">
                          {formatAmount(summary.availableCashBalance, currency)}
                        </div>
                        <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-bold">
                          {tr('تراز خالص لحظه‌ای صندوق', 'صافي الميزان الفوري', 'Live net liquidity')}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Segregated Dual-Account Balances (حساب قرض‌الحسنه vs حساب زکات و خیرات) */}
                  {showAvailableBalanceCard && pubVis.showSegregatedBalances !== false && (
                    <div
                      className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1 tabular-nums"
                      id="charity-segregated-balances"
                    >
                      <div className="bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/80 rounded-xl p-4 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs font-black text-emerald-900 dark:text-emerald-200">
                            <Scale className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                            <span>
                              {tr(
                                'موجودی مجزای حساب قرض‌الحسنه',
                                'رصيد حساب القرض الحسن المنفصل',
                                'Segregated Qard al-Hasan Balance'
                              )}
                            </span>
                          </div>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-white/80 dark:bg-slate-900/70 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                            {tr('حق عضویت + اقساط', 'الاشتراكات والأقساط', 'Dues & Repayments')}
                          </span>
                        </div>
                        <div className="text-lg font-black text-emerald-800 dark:text-emerald-300">
                          {formatAmount(summary.qardAvailableBalance, currency)}
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400 border-t border-emerald-200/70 dark:border-emerald-800/50 pt-1.5">
                          <span>
                            {tr('ورودی:', 'الوارد:', 'Inflow:')}{' '}
                            <strong className="text-emerald-700 dark:text-emerald-300">
                              {formatAmount(summary.qardInflow, currency)}
                            </strong>
                          </span>
                          <span>
                            {tr('خروجی وام و هزینه:', 'المصروف:', 'Outflow:')}{' '}
                            <strong className="text-slate-800 dark:text-slate-200">
                              {formatAmount(summary.qardOutflow, currency)}
                            </strong>
                          </span>
                        </div>
                      </div>

                      <div className="bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/80 rounded-xl p-4 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs font-black text-amber-900 dark:text-amber-200">
                            <HeartHandshake className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                            <span>
                              {tr(
                                'موجودی مجزای حساب زکات و خیرات',
                                'رصيد حساب الزكاة والخيرات المنفصل',
                                'Segregated Zakat & Charity Balance'
                              )}
                            </span>
                          </div>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-white/80 dark:bg-slate-900/70 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                            {tr('امور خیریه و اکرام', 'الزكاة والمساعدات', 'Charity Grants')}
                          </span>
                        </div>
                        <div className="text-lg font-black text-amber-800 dark:text-amber-300">
                          {formatAmount(summary.zakatAvailableBalance, currency)}
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400 border-t border-amber-200/70 dark:border-amber-800/50 pt-1.5">
                          <span>
                            {tr('ورودی زکات و خیرات:', 'الوارد:', 'Inflow:')}{' '}
                            <strong className="text-amber-700 dark:text-amber-300">
                              {formatAmount(summary.zakatInflow, currency)}
                            </strong>
                          </span>
                          <span>
                            {tr('مصارف خیریه:', 'المصروف:', 'Grants:')}{' '}
                            <strong className="text-slate-800 dark:text-slate-200">
                              {formatAmount(summary.zakatOutflow, currency)}
                            </strong>
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Conditional Detailed Breakdown Grid (controlled by Fund Manager) */}
              {(pubVis.showMembershipBreakdown || pubVis.showLoansOverview || pubVis.showCharityExpenses) && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 tabular-nums">
                  {pubVis.showMembershipBreakdown && (
                    <div
                      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3"
                      id="charity-active-members-status-card"
                    >
                      <div className="flex items-center gap-2 text-xs font-black text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-2">
                        <Users className="w-4 h-4 text-emerald-600" />
                        <span>{tr('وضعیت اعضای فعال صندوق', 'حالة الأعضاء النشطين بالصندوق', 'Active Fund Membership Status')}</span>
                      </div>
                      <div className="space-y-2 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-600 dark:text-slate-400">
                            {tr('تعداد کل اعضای فعال', 'إجمالي الأعضاء النشطين', 'Total Active Members')}
                          </span>
                          <span className="font-black text-slate-900 dark:text-white whitespace-nowrap">
                            {toDigits(summary.activeMembersCount)} {tr('نفر', 'عضو', 'members')}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-600 dark:text-slate-400">
                            {tr(
                              'اعضایی که حق عضویت پرداخت کرده‌اند',
                              'الأعضاء المسددون للاشتراك',
                              'Members with Paid Dues'
                            )}
                          </span>
                          <span className="font-bold text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                            {toDigits(summary.paidMembershipMembersCount)} {tr('نفر', 'عضو', 'members')}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-600 dark:text-slate-400">
                            {tr(
                              'اعضایی که حق عضویت پرداخت نکرده‌اند',
                              'الأعضاء غير المسددين للاشتراك',
                              'Members Pending Dues Payment'
                            )}
                          </span>
                          <span className="font-bold text-amber-700 dark:text-amber-300 whitespace-nowrap">
                            {toDigits(summary.unpaidMembershipMembersCount)} {tr('نفر', 'عضو', 'members')}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {pubVis.showLoansOverview && (
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
                      <div className="flex items-center gap-2 text-xs font-black text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-2">
                        <Banknote className="w-4 h-4 text-sky-600" />
                        <span>{tr('گزارش پرونده‌های قرض‌الحسنه و وام', 'ملخص ملفات القروض الحسنة', 'Qard al-Hasan Portfolio')}</span>
                      </div>
                      <div className="space-y-2 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="text-slate-600 dark:text-slate-400">{tr('پرونده‌های در حال بازپرداخت', 'قروض قيد السداد', 'Active Loans')}</span>
                          <span className="font-black text-sky-700 dark:text-sky-300">{toDigits(summary.activeLoansCount)} {tr('فقره', 'ملف', '')}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-600 dark:text-slate-400">{tr('پرونده‌های تسویه‌شده کامل', 'قروض مسددة بالكامل', 'Settled Loans')}</span>
                          <span className="font-bold text-emerald-700 dark:text-emerald-300">{toDigits(summary.settledLoansCount)} {tr('فقره', 'ملف', '')}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-600 dark:text-slate-400">{tr('مانده اقساط در جریان وصول', 'المتبقي للتحصيل', 'Remaining Balance')}</span>
                          <span className="font-black text-slate-900 dark:text-white">{formatAmount(summary.outstandingReceivables, currency)}</span>
                        </div>
                      </div>
                    </div>
                  )}

                  {pubVis.showCharityExpenses && (
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
                      <div className="flex items-center gap-2 text-xs font-black text-slate-900 dark:text-white border-b border-slate-100 dark:border-slate-800 pb-2">
                        <HeartHandshake className="w-4 h-4 text-amber-600" />
                        <span>{tr('کمک‌های مومنانه و مصارف خیریه', 'المساعدات الخيرية والتبرعات', 'Charitable Grants & Donations')}</span>
                      </div>
                      <div className="space-y-2 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="text-slate-600 dark:text-slate-400">{tr('زکات و خیرات دریافتی', 'الزكاة والخيرات المستلمة', 'Zakat & Charity Received')}</span>
                          <span className="font-bold text-emerald-700 dark:text-emerald-300">{formatAmount(summary.totalDonationsInflow, currency)}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-600 dark:text-slate-400">{tr('جمع کمک‌های بلاعوض پرداختی', 'إجمالي المنح الخيرية', 'Charity Grants Paid')}</span>
                          <span className="font-black text-amber-700 dark:text-amber-300">{formatAmount(summary.totalCharityGrantsOutflow, currency)}</span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Anonymous Categorical Aid Breakdown (Zero Personal Identifiers — Beneficiary Dignity Protection) */}
              {pubVis.showAnonymousAidCategories !== false && pubVis.showCharityExpenses !== false && (() => {
                const anonAidSummary = buildAnonymousAidCategorySummary(summary.approvedLedger, language, false);
                const anonCategories = anonAidSummary.categories;
                return (
                  <div
                    className="bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900/70 rounded-2xl p-4 sm:p-5 space-y-3 tabular-nums"
                    id="charity-anonymous-aid-categories-card"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2.5">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                          <Shield className="w-4 h-4" />
                        </div>
                        <div>
                          <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">
                            {tr(
                              'شفافیت مصارف خیریه به تفکیک سرفصل‌ها (گزارش بی‌نام)',
                              'شفافية المنح الخيرية حسب الفئة (تقرير بدون ذكر الأسماء)',
                              'Anonymous Categorical Aid Transparency'
                            )}
                          </h3>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {tr(
                              'آمار تجمیعی کمک‌های پرداختی بدون افشای نام یا مشخصات گیرندگان',
                              'إحصاءات مجمعة للمساعدات مع الحفاظ الكامل على سرية المستفيدين',
                              'Aggregate aid breakdown by category with zero personal identifiers'
                            )}
                          </p>
                        </div>
                      </div>
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-[11px] font-black text-emerald-800 dark:text-emerald-300 flex items-center gap-1">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>{tr('حفظ کامل آبروی خانواده‌ها', 'حفظ كرامة العائلات', 'Dignity Protected')}</span>
                      </span>
                    </div>

                    {anonCategories.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                        {tr(
                          'هنوز کمک خیریه تاییدشده‌ای در این بخش ثبت نشده است.',
                          'لم يتم تسجيل منح خيرية معتمدة بعد.',
                          'No approved charitable grants recorded yet.'
                        )}
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {anonCategories.map((cat) => (
                          <div
                            key={cat.categoryTitle}
                            className="p-3 rounded-xl bg-slate-50/80 dark:bg-slate-950/70 border border-slate-200/90 dark:border-slate-800 space-y-2"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="text-xs font-black text-slate-900 dark:text-white leading-snug">
                                {cat.categoryTitle}
                              </span>
                              <span className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-black text-slate-700 dark:text-slate-300 shrink-0">
                                {toDigits(cat.count)} {tr('پرونده', 'حالة', 'cases')}
                              </span>
                            </div>
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="text-sm font-black text-amber-700 dark:text-amber-300">
                                {formatAmount(cat.totalAmount, currency)}
                              </span>
                              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                                {toDigits(cat.sharePercent)}%
                              </span>
                            </div>
                            <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-amber-500 dark:bg-amber-400 transition-all"
                                style={{ width: `${Math.max(4, Math.min(100, cat.sharePercent))}%` }}
                              />
                            </div>
                            {cat.committeeVerifiedCount > 0 && (
                              <div className="flex items-center gap-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                                <BadgeCheck className="w-3.5 h-3.5 shrink-0" />
                                <span>
                                  {toDigits(cat.committeeVerifiedCount)}{' '}
                                  {tr('پرونده با تایید کمیته تحقیق ۲ نفره', 'بإقرار لجنة التحقيق الثنائية', 'verified by 2-member committee')}
                                </span>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Financial Cashflow Visualization (Controlled by showFinancialCharts & visible KPIs) */}
              {pubVis.showFinancialCharts !== false && visibleAggregateCardsCount > 0 && (() => {
                const chartItems: CharityChartItem[] = [];
                if (showTotalInflowCard) {
                  chartItems.push(
                    {
                      key: 'dues',
                      label: tr('حق عضویت', 'الاشتراكات', 'Dues'),
                      amount: summary.totalMembershipInflow,
                      color: '#047857',
                    },
                    {
                      key: 'donations',
                      label: tr('زکات و خیرات', 'الزكاة والخيرات', 'Zakat & Charity'),
                      amount: summary.totalDonationsInflow,
                      color: '#10b981',
                    }
                  );
                }
                if (showLoansDisbursedCard) {
                  chartItems.push({
                    key: 'loans',
                    label: tr('قرض‌الحسنه اعطایی', 'القروض', 'Loans'),
                    amount: summary.effectiveLoanDisbursed,
                    color: '#0284c7',
                  });
                }
                if (showRepaidAndReceivablesCard) {
                  chartItems.push({
                    key: 'repaid',
                    label: tr('اقساط وصولی', 'الأقساط', 'Repaid'),
                    amount: summary.effectiveRepaid,
                    color: '#4f46e5',
                  });
                }
                if (showCharityGrantsCard) {
                  chartItems.push({
                    key: 'grants',
                    label: tr('کمک بلاعوض', 'المساعدات', 'Grants'),
                    amount: summary.totalCharityGrantsOutflow,
                    color: '#d97706',
                  });
                }
                if (showAvailableBalanceCard) {
                  chartItems.push({
                    key: 'balance',
                    label: tr('موجودی نقد', 'الرصيد المتاح', 'Cash Balance'),
                    amount: Math.max(0, summary.availableCashBalance),
                    color: '#0f172a',
                  });
                }
                return <CharityFinancialChart items={chartItems} currency={currency} />;
              })()}

              {/* Active Charity Campaigns / Urgent Clan Causes */}
              {pubVis.showCampaigns !== false && (settings.campaigns?.length || 0) > 0 && (
                <div
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3.5"
                  id="charity-campaigns-section"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2.5">
                    <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                      <Target className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                      <span>
                        {tr(
                          'پویش‌ها و نیازهای فوری امور خیریه خاندان',
                          'المبادرات والحملات الخيرية العاجلة للعائلة',
                          'Active Clan Charity Campaigns & Urgent Causes'
                        )}
                      </span>
                    </h3>
                    <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                      {toDigits((settings.campaigns || []).filter((c) => c.status === 'active').length)}{' '}
                      {tr('پویش فعال', 'حملة نشطة', 'active')}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 tabular-nums">
                    {(settings.campaigns || []).map((camp) => {
                      const pct =
                        camp.targetAmount > 0
                          ? Math.min(100, Math.round((camp.collectedAmount / camp.targetAmount) * 100))
                          : 0;
                      const isDone = camp.status === 'completed' || pct >= 100;
                      return (
                        <div
                          key={camp.id}
                          className={`p-4 rounded-xl border space-y-2.5 ${
                            isDone
                              ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900'
                              : 'bg-slate-50/70 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="space-y-0.5 min-w-0">
                              <div className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">
                                {camp.title}
                              </div>
                              {camp.description && (
                                <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                                  {camp.description}
                                </p>
                              )}
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-black shrink-0 ${
                                isDone
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200'
                                  : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                              }`}
                            >
                              {isDone
                                ? tr('تکمیل‌شده', 'مكتملة', 'Completed')
                                : tr('در حال جمع‌آوری', 'جاري التجميع', 'Active')}
                            </span>
                          </div>

                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[11px] font-bold">
                              <span className="text-emerald-700 dark:text-emerald-400">
                                {tr('جمع‌آوری‌شده:', 'المُحصّل:', 'Raised:')}{' '}
                                {formatAmount(camp.collectedAmount, currency)}
                              </span>
                              <span className="text-slate-600 dark:text-slate-400">
                                {tr('هدف:', 'الهدف:', 'Goal:')} {formatAmount(camp.targetAmount, currency)} (
                                {toDigits(pct)}%)
                              </span>
                            </div>
                            <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all ${
                                  isDone ? 'bg-emerald-600' : 'bg-rose-500'
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-0.5">
                            <span className="text-[11px] text-slate-500 dark:text-slate-400">
                              {camp.deadline
                                ? `${tr('مهلت:', 'الموعد:', 'Deadline:')} ${toDigits(camp.deadline)}`
                                : tr('مشارکت با هر مبلغ دلخواه', 'المساهمة بأي مبلغ', 'Any amount welcomed')}
                            </span>
                            {!isDone && (
                              <button
                                type="button"
                                onClick={() => {
                                  setPayType('charity_donation');
                                  setPayNotes(`${tr('مشارکت در پویش:', 'مساهمة في حملة:', 'Campaign:')} ${camp.title}`);
                                  setActiveTab('member');
                                }}
                                className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-black flex items-center gap-1 cursor-pointer"
                              >
                                <Sparkles className="w-3 h-3" />
                                <span>{tr('مشارکت در این پویش', 'ساهم الآن', 'Contribute')}</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Fund Bylaws, Loan Ceiling & Live 0% Qard al-Hasan Installment Calculator */}
              {pubVis.showFundRules !== false && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {/* Bylaws & Loan Limits */}
                  <div
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3"
                    id="charity-fund-rules-card"
                  >
                    <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
                      <Scale className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                      <span>{tr('ضوابط، اساسنامه و سقف تسهیلات قرض‌الحسنه', 'الضوابط وسقف القروض الحسنة', 'Fund Bylaws & Qard al-Hasan Terms')}</span>
                    </h3>

                    <div className="grid grid-cols-2 gap-2.5 tabular-nums">
                      <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {tr('سقف هر فقره تسهیلات', 'الحد الأقصى للقرض', 'Max Loan Amount')}
                        </div>
                        <div className="text-xs sm:text-sm font-black text-slate-900 dark:text-white mt-0.5">
                          {(settings.maxLoanAmount || 0) > 0
                            ? formatAmount(settings.maxLoanAmount || 0, currency)
                            : tr('بر اساس مصوبه هیئت امنا', 'حسب قرار الإدارة', 'Board discretion')}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {tr('حداکثر مدت بازپرداخت', 'أقصى مدة للسداد', 'Max Repayment Term')}
                        </div>
                        <div className="text-xs sm:text-sm font-black text-emerald-700 dark:text-emerald-400 mt-0.5">
                          {toDigits(settings.maxLoanInstallments || 24)} {tr('ماه (کارمزد ۰٪)', 'شهر (٠٪ فائدة)', 'months (0% fee)')}
                        </div>
                      </div>
                    </div>

                    {settings.loanRulesSummary && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {settings.loanRulesSummary}
                      </p>
                    )}

                    {settings.managerSupportPhone && (
                      <div className="pt-1 flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300">
                        <Phone className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>{tr('پشتیبانی و پیگیری امین صندوق:', 'هاتف أمين الصندوق:', 'Fund Support:')}</span>
                        <span className="font-mono text-emerald-700 dark:text-emerald-300" dir="ltr">
                          {settings.managerSupportPhone}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Interactive 0% Installment Calculator */}
                  <div
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3 tabular-nums"
                    id="charity-installment-calculator"
                  >
                    <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
                      <Calculator className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                      <span>{tr('محاسبه‌گر اقساط قرض‌الحسنه (بدون بهره ۰٪)', 'حاسبة أقساط القرض الحسن (بدون فائدة)', '0% Qard al-Hasan Installment Estimator')}</span>
                    </h3>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                          {tr('مبلغ پیشنهادی وام', 'المبلغ المطلوب', 'Desired Loan')} ({currency})
                        </label>
                        <input
                          type="number"
                          dir="ltr"
                          min={0}
                          value={calcLoanAmount}
                          onChange={(e) => setCalcLoanAmount(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-white"
                          id="input-charity-calc-amount"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                          {tr('تعداد اقساط (ماه)', 'عدد الأقساط (شهور)', 'Months')}
                        </label>
                        <input
                          type="number"
                          dir="ltr"
                          min={1}
                          max={settings.maxLoanInstallments || 60}
                          value={calcLoanMonths}
                          onChange={(e) => setCalcLoanMonths(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-white"
                          id="input-charity-calc-months"
                        />
                      </div>
                    </div>

                    {(() => {
                      const amt = Math.max(0, Number(calcLoanAmount) || 0);
                      const months = Math.max(1, Math.min(120, Math.floor(Number(calcLoanMonths) || 12)));
                      const perMonth = amt > 0 ? Math.ceil(amt / months) : 0;
                      return (
                        <div className="p-3 rounded-xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div>
                            <div className="text-[11px] font-bold text-sky-900 dark:text-sky-200">
                              {tr('قسط ماهیانه تخمینی (بدون سود و کارمزد):', 'القسط الشهري التقديري:', 'Estimated Monthly Installment:')}
                            </div>
                            <div className="text-sm sm:text-base font-black text-sky-700 dark:text-sky-300 mt-0.5">
                              {formatAmount(perMonth, currency)}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setReqLoanAmount(String(amt || ''));
                              setReqLoanMonths(String(months));
                              setActiveTab('member');
                            }}
                            className="px-3 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-black cursor-pointer shrink-0"
                          >
                            {tr('ثبت درخواست با این شرایط', 'تقديم طلب بهذه الشروط', 'Apply with These Terms')}
                          </button>
                        </div>
                      );
                    })()}
                  </div>
                </div>
              )}

              {/* Payment Channels: Bank Gateway Links & Card / Shaba */}
              {pubVis.showPaymentChannels && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300 flex items-center justify-center shrink-0">
                        <Landmark className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">
                          {tr('درگاه پرداخت آنلاین بانکی و حساب رسمی صندوق', 'بوابة الدفع البنكي والحساب الرسمي للصندوق', 'Online Bank Payment Gateway & Account Details')}
                        </h3>
                        {settings.accountHolderName && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {tr('به‌نام:', 'باسم:', 'Account Holder:')} {settings.accountHolderName}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {safePrimaryGatewayUrl && (
                        <a
                          href={safePrimaryGatewayUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[40px] px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-black flex items-center gap-1.5 shadow-xs"
                          id="btn-overview-primary-gateway"
                        >
                          <CreditCard className="w-4 h-4" />
                          <span>{tr('ورود به درگاه پرداخت بانک', 'الدفع عبر بوابة البنك', 'Pay via Bank Gateway')}</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                      {safeSecondaryGatewayUrl && (
                        <a
                          href={safeSecondaryGatewayUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[40px] px-3.5 py-2 bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/60 dark:hover:bg-sky-900/60 text-sky-800 dark:text-sky-200 border border-sky-200 dark:border-sky-800 rounded-xl text-xs font-bold flex items-center gap-1.5"
                          id="btn-overview-secondary-gateway"
                        >
                          <span>{tr('لینک پرداخت جایگزین', 'رابط دفع بديل', 'Alternate Payment Link')}</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  </div>

                  {(settings.cardNumber || settings.shabaNumber) ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {settings.cardNumber && (
                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                          <div>
                            <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                              {tr('شماره کارت صندوق:', 'رقم البطاقة البنكية:', 'Card Number:')}
                            </div>
                            <div className="text-sm font-black font-mono text-slate-900 dark:text-white tracking-wider mt-0.5" dir="ltr">
                              {settings.cardNumber}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopyText(settings.cardNumber || '', 'card')}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer hover:bg-slate-100"
                          >
                            {copiedField === 'card' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                            <span>{copiedField === 'card' ? tr('کپی شد', 'تم النسخ', 'Copied') : tr('کپی', 'نسخ', 'Copy')}</span>
                          </button>
                        </div>
                      )}
                      {settings.shabaNumber && (
                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                              {tr('شماره شبا (IBAN):', 'رقم الآيبان (IBAN):', 'Shaba / IBAN:')}
                            </div>
                            <div className="text-xs sm:text-sm font-black font-mono text-slate-900 dark:text-white truncate mt-0.5" dir="ltr">
                              {settings.shabaNumber}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopyText(settings.shabaNumber || '', 'shaba')}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer hover:bg-slate-100 shrink-0"
                          >
                            {copiedField === 'shaba' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                            <span>{copiedField === 'shaba' ? tr('کپی شد', 'تم النسخ', 'Copied') : tr('کپی', 'نسخ', 'Copy')}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    !safePrimaryGatewayUrl && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {tr(
                          'لینک درگاه بانک یا شماره کارت/شبا هنوز توسط مسئول صندوق ثبت نشده است.',
                          'لم يتم إدراج رابط بوابة الدفع أو رقم الحساب بعد من قِبل مسؤول الصندوق.',
                          'Bank gateway URL and card/account numbers have not been configured yet by the Fund Manager.'
                        )}
                      </p>
                    )
                  )}
                </div>
              )}

              {/* Recent Approved Ledger (with Dignity/Confidentiality Masking for Charity Grants & Loans) */}
              {pubVis.showRecentLedger && (() => {
                const visibleOverviewLedger = summary.approvedLedger.filter(
                  (t) =>
                    !(
                      pubVis.hideIndividualAidRowsInPublic === true &&
                      t.type === 'charity_grant' &&
                      isTxConfidential(t, settings)
                    )
                );
                return (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                      <Receipt className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                      <span>{tr('دفتر کل آخرین تراکنش‌های تاییدشده صندوق', 'سجل أحدث المعاملات المعتمدة', 'Recent Approved Fund Ledger')}</span>
                    </h3>
                    <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                      <Shield className="w-3.5 h-3.5 text-emerald-600" />
                      <span>
                        {pubVis.hideIndividualAidRowsInPublic
                          ? tr(
                              'ردیف‌های فردی کمک‌های محرمانه مخفی و فقط در جمع سرفصل‌ها نمایش داده می‌شوند',
                              'يتم إخفاء السجلات الفردية للمساعدات السرية والاكتفاء بالإجمالي',
                              'Individual confidential aid rows hidden; summarized by category above'
                            )
                          : tr(
                              'حفظ محرمانگی و آبروی گیرندگان کمک‌ها و تسهیلات در گزارش عمومی',
                              'حفظ سرية وكرامة المستفيدين من المنح والقروض في التقرير العام',
                              'Beneficiary & borrower names masked on public ledger'
                            )}
                      </span>
                    </span>
                  </div>
                  {visibleOverviewLedger.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                      {tr('هنوز تراکنش تاییدشده‌ای برای نمایش عمومی ثبت نشده است.', 'لا توجد معاملات معتمدة للعرض العام حتى الآن.', 'No approved public transactions recorded yet.')}
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs border-collapse tabular-nums">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-black">
                            <th className="py-2 px-2 text-start">{tr('نوع عملیات', 'النوع', 'Type')}</th>
                            <th className="py-2 px-2 text-start">{tr('حساب', 'الحساب', 'Account')}</th>
                            <th className="py-2 px-2 text-start">{tr('مبلغ', 'المبلغ', 'Amount')}</th>
                            <th className="py-2 px-2 text-start">{tr('تاریخ', 'التاريخ', 'Date')}</th>
                            <th className="py-2 px-2 text-start">{tr('عنوان / شرح عمومی', 'البيان العام', 'Public Details')}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {visibleOverviewLedger.slice(0, 15).map((tx) => {
                            const isInflow =
                              tx.type === 'membership_dues' ||
                              tx.type === 'charity_donation' ||
                              tx.type === 'loan_repayment';
                            const bucket = resolveTxFundBucket(tx);
                            const confidential = isTxConfidential(tx, settings);
                            const pubInfo = buildPublicTxLabel(tx, language, settings);
                            return (
                              <tr key={tx.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                                <td className="py-2.5 px-2 font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                                  {getTxTypeLabel(tx.type)}
                                </td>
                                <td className="py-2.5 px-2 whitespace-nowrap">
                                  <span
                                    className={`px-2 py-0.5 rounded text-[10px] font-black ${
                                      bucket === 'qard'
                                        ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                        : 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                    }`}
                                  >
                                    {bucket === 'qard'
                                      ? tr('قرض‌الحسنه', 'قرض حسن', 'Qard')
                                      : tr('زکات و خیرات', 'الزكاة والخيرات', 'Zakat')}
                                  </span>
                                </td>
                                <td
                                  className={`py-2.5 px-2 font-black whitespace-nowrap ${
                                    isInflow ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'
                                  }`}
                                >
                                  {isInflow ? '+' : '-'} {formatAmount(tx.amount, currency)}
                                </td>
                                <td className="py-2.5 px-2 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                                  {toDigits(tx.dateStr)}
                                </td>
                                <td className="py-2.5 px-2 text-slate-600 dark:text-slate-300 max-w-sm">
                                  {confidential ? (
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-bold text-[11px]">
                                        <Shield className="w-3 h-3 text-emerald-600" />
                                        {pubInfo.title}
                                      </span>
                                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                        ({pubInfo.notes})
                                      </span>
                                    </div>
                                  ) : (
                                    <span className="truncate block max-w-xs">{tx.notes || '—'}</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
                );
              })()}

              {/* Public Annual & Monthly Breakdown Report */}
              {pubVis.showAnnualMonthlyReports !== false && (
                <div
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 tabular-nums"
                  id="charity-public-annual-monthly-report"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                      <span>
                        {tr(
                          'ترازنامه سالانه و تفکیک ماه‌به‌ماه عملکرد صندوق',
                          'الميزانية السنوية والتفصيل الشهري لأداء الصندوق',
                          'Jalali Annual Closing & Monthly Cashflow Statement'
                        )}
                      </span>
                    </h3>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                        {tr('سال مالی:', 'السنة:', 'Year:')}
                      </span>
                      <select
                        value={annualStatement.selectedYear}
                        onChange={(e) => setSelectedReportYear(Number(e.target.value))}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-black text-slate-900 dark:text-white"
                      >
                        {annualStatement.availableYears.map((yr) => (
                          <option key={yr} value={yr}>
                            {toDigits(yr)}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {tr('مانده انتقالی ابتدای سال', 'الرصيد الافتتاحي للعام', 'Opening Balance')}
                      </div>
                      <div className="text-sm font-black text-slate-900 dark:text-white mt-0.5">
                        {formatAmount(annualStatement.openingTotalBalance, currency)}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800">
                      <div className="text-[11px] text-emerald-800 dark:text-emerald-300">
                        {tr('جمع ورودی / خروجی سال', 'مجموع الوارد / المنصرف للعام', 'Year Inflow / Outflow')}
                      </div>
                      <div className="text-xs font-black text-emerald-800 dark:text-emerald-200 mt-0.5">
                        +{formatAmount(annualStatement.yearTotalInflow, currency)} / -
                        {formatAmount(annualStatement.yearTotalOutflow, currency)}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800">
                      <div className="text-[11px] text-sky-800 dark:text-sky-300">
                        {tr('تراز اختتامیه سال (بستن حساب)', 'الرصيد الختامي للعام', 'Year Closing Balance')}
                      </div>
                      <div className="text-sm font-black text-sky-900 dark:text-sky-200 mt-0.5">
                        {formatAmount(annualStatement.closingTotalBalance, currency)}
                      </div>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-black">
                          <th className="py-2 px-2 text-start">{tr('ماه', 'الشهر', 'Month')}</th>
                          <th className="py-2 px-2 text-start">{tr('حق عضویت', 'الاشتراكات', 'Dues')}</th>
                          <th className="py-2 px-2 text-start">{tr('زکات و خیرات', 'الزكاة', 'Zakat')}</th>
                          <th className="py-2 px-2 text-start">{tr('وصول اقساط', 'تحصيل الأقساط', 'Repayments')}</th>
                          <th className="py-2 px-2 text-start">{tr('وام و کمک‌ها', 'القروض والمنح', 'Loans & Grants')}</th>
                          <th className="py-2 px-2 text-start">{tr('خالص ماه', 'الصافي', 'Monthly Net')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {annualStatement.monthlyRows.map((mr) => {
                          const mName =
                            JALALI_MONTH_NAMES[language]?.[mr.monthIndex - 1] ||
                            JALALI_MONTH_NAMES.fa[mr.monthIndex - 1];
                          const outTotal = mr.loansOutflow + mr.grantsAndExpensesOutflow;
                          return (
                            <tr key={mr.monthIndex} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                              <td className="py-1.5 px-2 font-black text-slate-900 dark:text-white">{mName}</td>
                              <td className="py-1.5 px-2 text-emerald-700 dark:text-emerald-400">
                                {mr.duesInflow > 0 ? formatAmount(mr.duesInflow) : '—'}
                              </td>
                              <td className="py-1.5 px-2 text-amber-700 dark:text-amber-400">
                                {mr.zakatInflow > 0 ? formatAmount(mr.zakatInflow) : '—'}
                              </td>
                              <td className="py-1.5 px-2 text-indigo-700 dark:text-indigo-400">
                                {mr.repaymentsInflow > 0 ? formatAmount(mr.repaymentsInflow) : '—'}
                              </td>
                              <td className="py-1.5 px-2 text-rose-700 dark:text-rose-400">
                                {outTotal > 0 ? formatAmount(outTotal) : '—'}
                              </td>
                              <td
                                className={`py-1.5 px-2 font-black ${
                                  mr.netMonthlyDelta > 0
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : mr.netMonthlyDelta < 0
                                    ? 'text-rose-700 dark:text-rose-400'
                                    : 'text-slate-400'
                                }`}
                              >
                                {mr.netMonthlyDelta === 0
                                  ? '—'
                                  : `${mr.netMonthlyDelta > 0 ? '+' : '-'}${formatAmount(
                                      Math.abs(mr.netMonthlyDelta)
                                    )}`}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 2: MEMBER REGISTRATION (ACLAM HOZOOR) & SELF-SERVICE PORTAL */}
          {/* ============================================================== */}
          {activeTab === 'member' && (
            <div className="space-y-5">
              {!currentMember ? (
                <div className="max-w-2xl mx-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-5 shadow-sm">
                  {/* Switch Register / Login */}
                  <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                    <button
                      type="button"
                      onClick={() => {
                        setMemberAuthMode('register');
                        setMemberAuthFeedback(null);
                      }}
                      className={`min-h-[40px] rounded-lg text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                        memberAuthMode === 'register'
                          ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                      id="btn-switch-charity-register"
                    >
                      <UserPlus className="w-4 h-4" />
                      <span>{tr('اعلام حضور و عضویت جدید', 'تسجيل عضوية جديدة', 'New Member Registration')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMemberAuthMode('login');
                        setMemberAuthFeedback(null);
                      }}
                      className={`min-h-[40px] rounded-lg text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                        memberAuthMode === 'login'
                          ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                      id="btn-switch-charity-login"
                    >
                      <LogIn className="w-4 h-4" />
                      <span>{tr('ورود اعضای قبلی', 'دخول الأعضاء', 'Member Sign In')}</span>
                    </button>
                  </div>

                  {memberAuthFeedback && (
                    <div
                      className={`p-3 rounded-xl text-xs font-bold border ${
                        memberAuthFeedback.type === 'ok'
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                          : 'bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                      }`}
                    >
                      {memberAuthFeedback.msg}
                    </div>
                  )}

                  {memberAuthMode === 'register' ? (
                    <form onSubmit={handleMemberRegister} autoComplete="off" className="space-y-4">
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        {tr(
                          'برای عضویت در صندوق خیریه و قرض‌الحسنه خاندان، مشخصات، نام کاربری و رمز عبور دلخواه خود را وارد نمایید:',
                          'للانضمام إلى صندوق الخيرات، يرجى اختيار اسم مستخدم وكلمة مرور وتحديد الاشتراك الشهري أو السنوي:',
                          'Choose your personal username and passcode and select a monthly or annual membership plan:'
                        )}
                      </p>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className="text-[11px] font-black text-slate-700 dark:text-slate-300">
                            {tr('نام و نام خانوادگی *', 'الاسم الكامل *', 'Full Name *')}
                          </label>
                          <input
                            type="text"
                            required
                            value={regFullName}
                            onChange={(e) => setRegFullName(e.target.value)}
                            placeholder={tr('مثلاً: عبدالخالق صدیقی', 'مثال: عبد الخالق الصديقي', 'e.g. Abdalkhaleq Seddiqi')}
                            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                            id="input-charity-reg-fullname"
                          />
                        </div>

                        <div className="space-y-1 relative" ref={treePickerContainerRef}>
                          <label className="text-[11px] font-black text-slate-700 dark:text-slate-300">
                            {tr('اتصال به شجره‌نامه (اختیاری)', 'الربط بشجرة العائلة (اختياري)', 'Link to Tree Profile (Optional)')}
                          </label>

                          {selectedTreeOption ? (
                            <div className="w-full px-3 py-2 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50/60 dark:bg-emerald-950/30 flex items-center justify-between gap-2 text-xs">
                              <div className="min-w-0 flex-1">
                                <div className="font-black text-emerald-900 dark:text-emerald-200 truncate">
                                  {selectedTreeOption.richLabel || selectedTreeOption.label}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setRegTreeMemberId('');
                                  setTreeSearchQuery('');
                                }}
                                title={tr('لغو انتخاب', 'إلغاء الاختيار', 'Clear selection')}
                                className="p-1 rounded-lg text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 cursor-pointer shrink-0"
                                id="btn-clear-charity-tree-link"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div className="relative">
                              <Search
                                className={`w-3.5 h-3.5 text-slate-400 pointer-events-none absolute top-1/2 -translate-y-1/2 ${
                                  isRtl ? 'right-3' : 'left-3'
                                }`}
                              />
                              <input
                                type="text"
                                value={treeSearchQuery}
                                onFocus={() => setIsTreeDropdownOpen(true)}
                                onChange={(e) => {
                                  setTreeSearchQuery(e.target.value);
                                  if (!isTreeDropdownOpen) setIsTreeDropdownOpen(true);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Escape') setIsTreeDropdownOpen(false);
                                }}
                                placeholder={tr(
                                  'جستجوی نام، نام پدر یا تیره در شجره‌نامه...',
                                  'ابحث بالاسم أو اسم الأب في الشجرة...',
                                  'Search name or father in family tree...'
                                )}
                                className={`w-full py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40 ${
                                  isRtl ? 'pr-8 pl-8' : 'pl-8 pr-8'
                                }`}
                                id="input-charity-tree-search"
                              />
                              <button
                                type="button"
                                onClick={() => setIsTreeDropdownOpen((prev) => !prev)}
                                className={`p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 absolute top-1/2 -translate-y-1/2 cursor-pointer ${
                                  isRtl ? 'left-2' : 'right-2'
                                }`}
                                aria-label={tr('باز کردن فهرست شجره‌نامه', 'فتح قائمة الشجرة', 'Toggle tree list')}
                              >
                                <ChevronDown className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}

                          {isTreeDropdownOpen && !selectedTreeOption && (
                            <div
                              className="absolute z-30 left-0 right-0 mt-1 max-h-56 overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl divide-y divide-slate-100 dark:divide-slate-800"
                              id="dropdown-charity-tree-results"
                            >
                              {filteredTreeMemberOptions.length === 0 ? (
                                <div className="p-3 text-center text-[11px] text-slate-500 dark:text-slate-400">
                                  {tr('فردی با این مشخصات در شجره‌نامه یافت نشد.', 'لم يتم العثور على مطابق في الشجرة.', 'No matching tree member found.')}
                                </div>
                              ) : (
                                filteredTreeMemberOptions.map((o) => (
                                  <button
                                    key={o.id}
                                    type="button"
                                    onClick={() => {
                                      setRegTreeMemberId(o.id);
                                      if (!regFullName.trim()) {
                                        setRegFullName(o.label);
                                      }
                                      setTreeSearchQuery('');
                                      setIsTreeDropdownOpen(false);
                                    }}
                                    className={`w-full px-3 py-2 text-xs hover:bg-emerald-50 dark:hover:bg-emerald-950/50 text-slate-800 dark:text-slate-200 cursor-pointer flex items-center justify-between gap-2 ${
                                      isRtl ? 'text-right' : 'text-left'
                                    }`}
                                  >
                                    <span className="font-bold truncate">{o.richLabel || o.label}</span>
                                  </button>
                                ))
                              )}
                            </div>
                          )}
                        </div>

                        <div className="space-y-1">
                          <label className="text-[11px] font-black text-slate-700 dark:text-slate-300">
                            {tr('نام کاربری انتخابی (انگلیسی/عدد) *', 'اسم المستخدم (إنجليزي/أرقام) *', 'Chosen Username *')}
                          </label>
                          <input
                            type="text"
                            dir="ltr"
                            required
                            autoComplete="off"
                            data-lpignore="true"
                            data-1p-ignore="true"
                            data-form-type="other"
                            value={regUsername}
                            onChange={(e) => setRegUsername(e.target.value)}
                            placeholder="amin.seddiqi"
                            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-white"
                            id="input-charity-reg-username"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-[11px] font-black text-slate-700 dark:text-slate-300">
                            {tr('رمز عبور انتخابی (حداقل ۴ کاراکتر) *', 'كلمة المرور (٤+ أحرف) *', 'Chosen Password (4+ chars) *')}
                          </label>
                          <input
                            type="password"
                            dir="ltr"
                            required
                            minLength={4}
                            autoComplete="new-password"
                            data-lpignore="true"
                            data-1p-ignore="true"
                            data-form-type="other"
                            value={regPassword}
                            onChange={(e) => setRegPassword(e.target.value)}
                            placeholder="••••••"
                            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-white"
                            id="input-charity-reg-password"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-[11px] font-black text-slate-700 dark:text-slate-300">
                            {tr('شماره تماس (اختیاری)', 'رقم الهاتف (اختياري)', 'Phone Number (Optional)')}
                          </label>
                          <input
                            type="tel"
                            dir="ltr"
                            value={regPhone}
                            onChange={(e) => setRegPhone(e.target.value)}
                            placeholder="0917..."
                            className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-white"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-[11px] font-black text-slate-700 dark:text-slate-300">
                            {tr('نحوه پرداخت حق عضویت', 'آلية سداد الاشتراك', 'Membership Payment Guide')}
                          </label>
                          <div className="p-2.5 rounded-xl border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50/60 dark:bg-emerald-950/30 text-[11px] leading-relaxed text-emerald-950 dark:text-emerald-100 space-y-1 tabular-nums">
                            <div className="font-black">
                              {tr('حق عضویت سالانه:', 'الاشتراك السنوي:', 'Annual Dues:')}{' '}
                              {formatAmount(summary.annualQuotaTarget, currency)}
                            </div>
                            <p className="text-emerald-800 dark:text-emerald-200/90 font-medium">
                              {tr(
                                `این مبلغ را می‌توانید یکجا یا در حداکثر ۱۲ قسط (ماهی حدود ${formatAmount(Math.ceil(summary.annualQuotaTarget / 12), currency)}) بپردازید.`,
                                `يمكن سداد هذا المبلغ دفعة واحدة أو حتى ١٢ قسطاً.`,
                                `Payable in full or in up to 12 installments (~${formatAmount(Math.ceil(summary.annualQuotaTarget / 12), currency)} each).`
                              )}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-black text-slate-700 dark:text-slate-300">
                          {tr('یادداشت یا تعهد خیرخواهانه (اختیاری)', 'ملاحظات (اختياري)', 'Notes (Optional)')}
                        </label>
                        <input
                          type="text"
                          value={regNotes}
                          onChange={(e) => setRegNotes(e.target.value)}
                          placeholder={tr('مثلاً: اعلام آمادگی برای مشارکت ماهیانه', 'مثال: مشاركة شهرية منتظمة', 'Optional note')}
                          className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={memberAuthBusy}
                        className="w-full min-h-[44px] py-2.5 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white rounded-xl text-xs font-black flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                        id="btn-submit-charity-register"
                      >
                        {memberAuthBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserCheck className="w-4 h-4" />}
                        <span>{tr('ثبت اعلام حضور و عضویت در صندوق', 'تأكيد التسجيل والانضمام للصندوق', 'Register & Join Fund')}</span>
                      </button>
                    </form>
                  ) : (
                    <form onSubmit={handleMemberLogin} autoComplete="off" className="space-y-4">
                      <div className="space-y-1">
                        <label className="text-[11px] font-black text-slate-700 dark:text-slate-300">
                          {tr('نام کاربری', 'اسم المستخدم', 'Username')}
                        </label>
                        <input
                          type="text"
                          dir="ltr"
                          required
                          autoComplete="off"
                          data-lpignore="true"
                          data-1p-ignore="true"
                          data-form-type="other"
                          value={loginUsername}
                          onChange={(e) => setLoginUsername(e.target.value)}
                          className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-white"
                          id="input-charity-login-username"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-black text-slate-700 dark:text-slate-300">
                          {tr('رمز عبور', 'كلمة المرور', 'Password')}
                        </label>
                        <input
                          type="password"
                          dir="ltr"
                          required
                          autoComplete="new-password"
                          data-lpignore="true"
                          data-1p-ignore="true"
                          data-form-type="other"
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-white"
                          id="input-charity-login-password"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={memberAuthBusy}
                        className="w-full min-h-[44px] py-2.5 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white rounded-xl text-xs font-black flex items-center justify-center gap-2 cursor-pointer"
                        id="btn-submit-charity-login"
                      >
                        {memberAuthBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
                        <span>{tr('ورود به پنل عضو صندوق', 'دخول لحساب العضو', 'Sign In to Member Portal')}</span>
                      </button>
                    </form>
                  )}
                </div>
              ) : (
                /* Logged-in Member Portal */
                <div className="space-y-5">
                  {/* Member Top Bar */}
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 flex items-center justify-center">
                        <BadgeCheck className="w-6 h-6" />
                      </div>
                      <div>
                        <div className="text-sm font-black text-slate-900 dark:text-white">
                          {currentMember.fullName}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2 mt-0.5">
                          <span className="font-mono" dir="ltr">@{currentMember.username}</span>
                          <span>•</span>
                          <span className="font-bold text-emerald-700 dark:text-emerald-300">
                            {tr('حق عضویت سالانه (یکجا یا تا ۱۲ قسط)', 'اشتراك سنوي (دفعة واحدة أو حتى ١٢ قسطاً)', 'Annual Dues (up to 12 installments)')}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-3 py-2 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/40 text-[11px] font-bold text-emerald-900 dark:text-emerald-200 tabular-nums">
                        {tr('حق عضویت سالانه:', 'الاشتراك السنوي:', 'Annual Dues:')}{' '}
                        {formatAmount(summary.annualQuotaTarget, currency)}
                      </span>

                      {safePrimaryGatewayUrl && (
                        <a
                          href={safePrimaryGatewayUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-black flex items-center gap-1.5"
                        >
                          <Landmark className="w-4 h-4" />
                          <span>{tr('پرداخت در درگاه بانک', 'الدفع عبر البنك', 'Pay via Bank')}</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}

                      <button
                        type="button"
                        onClick={() => persistMemberSession(null)}
                        className="px-3 py-2 rounded-xl border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-1 cursor-pointer hover:bg-rose-50 dark:hover:bg-rose-950/40"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>{tr('خروج', 'خروج', 'Sign Out')}</span>
                      </button>
                    </div>
                  </div>

                  {/* Member Installment Overdue / Due-Soon Alert Banner */}
                  {(() => {
                    const myAlerts = overdueLoanAlerts.filter(
                      (a) =>
                        a.member?.id === currentMember.id ||
                        a.loan.borrowerMemberId === currentMember.id ||
                        a.loan.borrowerName.trim() === currentMember.fullName.trim()
                    );
                    if (myAlerts.length === 0) return null;
                    return (
                      <div
                        className="bg-rose-50/90 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 rounded-2xl p-4 space-y-2 tabular-nums"
                        id="charity-member-installment-alerts"
                      >
                        <div className="flex items-center gap-2 text-xs font-black text-rose-900 dark:text-rose-200">
                          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                          <span>
                            {tr(
                              'هشدار سررسید و اقساط معوق وام شما',
                              'تنبيه استحقاق الأقساط المتأخرة أو القريبة',
                              'Overdue / Upcoming Loan Installment Alerts'
                            )}
                          </span>
                        </div>
                        <div className="space-y-1.5">
                          {myAlerts.map((al) => (
                            <div
                              key={al.loan.id}
                              className="bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900 rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                            >
                              <div>
                                <span className="font-black text-slate-900 dark:text-white">
                                  {tr('قسط شماره', 'القسط رقم', 'Installment #')}{' '}
                                  {toDigits(al.focusInstallment.installmentNumber)}
                                </span>{' '}
                                <span className="text-slate-600 dark:text-slate-400">
                                  — {formatAmount(al.focusInstallment.remainingForInstallment, currency)} •{' '}
                                  {tr('سررسید:', 'الاستحقاق:', 'Due:')} {al.focusInstallment.dueDateStr}
                                </span>{' '}
                                <span
                                  className={`font-black ${
                                    al.isOverdue ? 'text-rose-700 dark:text-rose-400' : 'text-amber-700 dark:text-amber-400'
                                  }`}
                                >
                                  (
                                  {al.isOverdue
                                    ? `${toDigits(al.focusInstallment.daysOverdue)} ${tr('روز تاخیر', 'يوم تأخير', 'days overdue')}`
                                    : `${toDigits(al.focusInstallment.daysUntilDue)} ${tr('روز مانده تا سررسید', 'أيام متبقية', 'days left')}`}
                                  )
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setPayType('loan_repayment');
                                  setPayLoanId(al.loan.id);
                                  setPayAmount(String(al.focusInstallment.remainingForInstallment));
                                }}
                                className="px-3 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[11px] font-black cursor-pointer"
                              >
                                {tr('تکمیل فرم پرداخت قسط', 'تجهيز نموذج السداد', 'Pay This Installment')}
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })()}

                  {/* Member Financial Passport Summary */}
                  {(() => {
                    const myStats = memberPaymentStatsMap.get(currentMember.id) || {
                      dues: 0,
                      donations: 0,
                      repayments: 0,
                      pendingCount: 0,
                    };
                    const myActiveLoans = loans.filter(
                      (l) => l.borrowerMemberId === currentMember.id && l.type !== 'grant' && l.status === 'active'
                    );
                    const myLoanRemaining = myActiveLoans.reduce(
                      (acc, l) => acc + Math.max(0, (Number(l.principalAmount) || 0) - (Number(l.paidAmount) || 0)),
                      0
                    );
                    const myLoanPrincipal = myActiveLoans.reduce(
                      (acc, l) => acc + Math.max(0, Number(l.principalAmount) || 0),
                      0
                    );
                    const myLoanPaid = myActiveLoans.reduce(
                      (acc, l) => acc + Math.max(0, Number(l.paidAmount) || 0),
                      0
                    );
                    const myLoanPct =
                      myLoanPrincipal > 0 ? Math.min(100, Math.round((myLoanPaid / myLoanPrincipal) * 100)) : 0;
                    const myQueueInfo = loanQueueByMemberId.get(currentMember.id);

                    return (
                      <div className="space-y-3">
                        <div
                          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums"
                          id="charity-member-financial-passport"
                        >
                          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-1">
                            <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                              {tr('حق عضویت پرداخت‌شده من', 'اشتراكاتي المسددة', 'My Paid Dues')}
                            </div>
                            <div className="text-base font-black text-emerald-700 dark:text-emerald-400">
                              {formatAmount(myStats.dues, currency)}
                            </div>
                            <div className="text-[11px] font-bold">
                              {myStats.dues > 0 ? (
                                <span className="text-emerald-700 dark:text-emerald-300">
                                  {tr('عضویت دارای سابقه پرداخت', 'تم تسجيل سداد الاشتراك', 'Dues recorded')}
                                </span>
                              ) : (
                                <span className="text-amber-700 dark:text-amber-300">
                                  {tr('هنوز حق عضویتی ثبت نشده است', 'بانتظار أول سداد', 'No dues approved yet')}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-1">
                            <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                              {tr('زکات و خیرات من', 'زكاتي وخيراتي', 'My Zakat & Charity')}
                            </div>
                            <div className="text-base font-black text-amber-700 dark:text-amber-400">
                              {formatAmount(myStats.donations, currency)}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {tr('مجموع مشارکت‌های خیرخواهانه تاییدشده', 'إجمالي التبرعات المعتمدة', 'Approved charity gifts')}
                            </div>
                          </div>

                          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-1.5">
                            <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                              {tr('مانده اقساط وام من', 'المتبقي من قروضي', 'My Remaining Loan')}
                            </div>
                            <div className="text-base font-black text-sky-700 dark:text-sky-400">
                              {myActiveLoans.length > 0
                                ? formatAmount(myLoanRemaining, currency)
                                : tr('بدون بدهی جاری', 'لا توجد قروض نشطة', 'No active loan')}
                            </div>
                            {myActiveLoans.length > 0 && (
                              <div className="space-y-1">
                                <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                                  <div className="h-full bg-sky-600 rounded-full" style={{ width: `${myLoanPct}%` }} />
                                </div>
                                <div className="text-[10px] text-slate-500 dark:text-slate-400">
                                  {toDigits(myLoanPct)}% {tr('بازپرداخت شده', 'مسدد', 'repaid')}
                                </div>
                              </div>
                            )}
                          </div>

                          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-1">
                            <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                              {tr('فیش‌های در انتظار تایید', 'إيصالات قيد المراجعة', 'Pending Receipts')}
                            </div>
                            <div className="text-base font-black text-slate-900 dark:text-white">
                              {toDigits(myStats.pendingCount)} {tr('فقره', 'إيصال', 'items')}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {(settings.monthlyDueDay || 0) > 0
                                ? `${tr('موعد ماهانه: تا روز', 'الموعد الشهري: يوم', 'Due day:')} ${toDigits(settings.monthlyDueDay)}`
                                : tr('بررسی توسط امین صندوق', 'تُراجع من قِبل الإدارة', 'Reviewed by manager')}
                            </div>
                          </div>
                        </div>

                        {/* Credit Score & Automatic Loan Priority Queue Rank */}
                        {myQueueInfo && (
                          <div
                            className="bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs tabular-nums"
                            id="charity-member-credit-score-card"
                          >
                            <div className="flex items-center gap-2.5">
                              <div className="w-9 h-9 rounded-xl bg-indigo-100 dark:bg-indigo-900/70 text-indigo-700 dark:text-indigo-300 flex items-center justify-center shrink-0">
                                <Award className="w-5 h-5" />
                              </div>
                              <div>
                                <div className="font-black text-indigo-950 dark:text-indigo-200">
                                  {tr('امتیاز اعتباری و جایگاه نوبت قرض‌الحسنه شما', 'نقاط الأهلية والترتيب التلقائي للقرض', 'Your Credit Score & Auto Loan Queue Rank')}
                                </div>
                                <div className="text-[11px] text-indigo-800/80 dark:text-indigo-300/80">
                                  {tr('سابقه عضویت:', 'مدة العضوية:', 'Tenure:')} {toDigits(myQueueInfo.tenureMonths)} {tr('ماه', 'شهور', 'mo')} •{' '}
                                  {tr('نظم پرداخت حق عضویت:', 'انتظام السداد:', 'Regularity:')} {toDigits(myQueueInfo.regularityPct)}% •{' '}
                                  {tr('وام‌های تسویه‌شده:', 'قروض مسددة:', 'Settled:')} {toDigits(myQueueInfo.settledLoansCount)}
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-700 font-black text-indigo-800 dark:text-indigo-300">
                                {tr('امتیاز:', 'النقاط:', 'Score:')} {toDigits(myQueueInfo.score)} / {toDigits(100)}
                              </span>
                              <span className="px-3 py-1.5 rounded-xl bg-indigo-700 text-white font-black">
                                {tr('نوبت فعلی:', 'الترتيب:', 'Rank:')} #{toDigits(myQueueInfo.queueRank)}
                              </span>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* Two Forms: Submit Payment Receipt & Request Loan */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {/* Form 1: Submit Payment Receipt */}
                    <form
                      onSubmit={handleMemberSubmitReceipt}
                      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3.5"
                    >
                      <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-2.5">
                        <Receipt className="w-4 h-4 text-emerald-600" />
                        <span>{tr('ثبت واریزی حق عضویت، قسط وام یا کمک خیریه', 'تسجيل إيصال سداد الاشتراك أو القسط أو التبرع', 'Submit Payment Receipt')}</span>
                      </h3>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                            {tr('بابت', 'نوع السداد', 'Payment Type')}
                          </label>
                          <select
                            value={payType}
                            onChange={(e) => {
                              const nextT = e.target.value as 'membership_dues' | 'charity_donation' | 'loan_repayment';
                              setPayType(nextT);
                              if (nextT === 'loan_repayment') {
                                const firstActiveLoan = loans.find(
                                  (l) => l.borrowerMemberId === currentMember.id && l.type !== 'grant' && l.status === 'active'
                                );
                                if (firstActiveLoan) {
                                  setPayLoanId(firstActiveLoan.id);
                                  if (firstActiveLoan.monthlyInstallmentAmount > 0) {
                                    setPayAmount(String(firstActiveLoan.monthlyInstallmentAmount));
                                  }
                                }
                              }
                            }}
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                          >
                            <option value="membership_dues">{tr('حق عضویت', 'اشتراك عضو', 'Membership Dues')}</option>
                            <option value="charity_donation">{tr('زکات و خیرات', 'الزكاة والخيرات', 'Zakat & Charity')}</option>
                            <option value="loan_repayment">{tr('بازپرداخت قسط قرض‌الحسنه', 'سداد قسط قرض حسن', 'Loan Installment Repayment')}</option>
                          </select>
                        </div>

                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                            {tr('مبلغ', 'المبلغ', 'Amount')} ({currency}) *
                          </label>
                          <input
                            type="number"
                            dir="ltr"
                            required
                            min={1000}
                            value={payAmount}
                            onChange={(e) => setPayAmount(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-white"
                          />
                        </div>

                        {payType === 'loan_repayment' && (() => {
                          const myLoans = loans.filter(
                            (l) => l.borrowerMemberId === currentMember.id && l.type !== 'grant' && l.status === 'active'
                          );
                          return myLoans.length > 0 ? (
                            <div className="col-span-2 space-y-1">
                              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                                {tr('پرونده وام مرتبط', 'ملف القرض المرتبط', 'Linked Active Loan')}
                              </label>
                              <select
                                value={payLoanId}
                                onChange={(e) => {
                                  const selectedId = e.target.value;
                                  setPayLoanId(selectedId);
                                  const found = myLoans.find((l) => l.id === selectedId);
                                  if (found?.monthlyInstallmentAmount) {
                                    setPayAmount(String(found.monthlyInstallmentAmount));
                                  }
                                }}
                                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                              >
                                <option value="">{tr('— انتخاب پرونده وام —', '— اختر القرض —', '— Select Loan —')}</option>
                                {myLoans.map((l) => (
                                  <option key={l.id} value={l.id}>
                                    {formatAmount(l.principalAmount, currency)} — {tr('قسط:', 'القسط:', 'Inst:')}{' '}
                                    {formatAmount(l.monthlyInstallmentAmount, currency)}
                                  </option>
                                ))}
                              </select>
                            </div>
                          ) : null;
                        })()}

                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                            {tr('روش واریز', 'طريقة الدفع', 'Method')}
                          </label>
                          <select
                            value={payMethod}
                            onChange={(e) => setPayMethod(e.target.value as 'gateway' | 'card' | 'cash')}
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                          >
                            <option value="gateway">{tr('درگاه آنلاین بانکی', 'بوابة الدفع البنكي', 'Bank Gateway')}</option>
                            <option value="card">{tr('کارت به کارت / شبا', 'تحويل بطاقة/آيبان', 'Card / Shaba')}</option>
                            <option value="cash">{tr('نقدی به امین صندوق', 'نقداً', 'Cash')}</option>
                          </select>
                        </div>

                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                            {tr('کد پیگیری / شماره فیش', 'رقم المرجع', 'Tracking Code')}
                          </label>
                          <input
                            type="text"
                            dir="ltr"
                            value={payTrackingCode}
                            onChange={(e) => setPayTrackingCode(e.target.value)}
                            placeholder="123456"
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-white"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                            {tr('تاریخ پرداخت', 'تاريخ الدفع', 'Date')}
                          </label>
                          <input
                            type="text"
                            value={payDateStr}
                            onChange={(e) => setPayDateStr(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                            {tr('توضیحات', 'ملاحظات', 'Notes')}
                          </label>
                          <input
                            type="text"
                            value={payNotes}
                            onChange={(e) => setPayNotes(e.target.value)}
                            placeholder={tr('مثلاً: قسط ماه جاری یا پویش...', 'مثال: اشتراك الشهر', 'Optional note')}
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                          />
                        </div>
                      </div>

                      {payNotice && (
                        <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs font-bold">
                          {payNotice}
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={payBusy}
                        className="w-full min-h-[42px] py-2 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white rounded-xl text-xs font-black cursor-pointer"
                      >
                        {tr('ثبت و ارسال برای تایید صندوق', 'إرسال الإيصال للاعتماد', 'Submit Payment Receipt')}
                      </button>
                    </form>

                    {/* Form 2: Request Qard al-Hasan / Loan */}
                    <form
                      onSubmit={handleMemberRequestLoan}
                      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2.5">
                        <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                          <Banknote className="w-4 h-4 text-sky-600" />
                          <span>
                            {tr(
                              'درخواست وام، قرض‌الحسنه یا کمک بلاعوض',
                              'طلب قرض أو قرض حسن أو منحة غير مستردة',
                              'Request Loan, Qard al-Hasan, or Grant'
                            )}
                          </span>
                        </h3>
                        {reqLoanType !== 'grant' && (settings.maxLoanAmount || 0) > 0 && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-sky-50 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300 border border-sky-200 dark:border-sky-800 tabular-nums">
                            {tr('سقف مجاز:', 'الحد الأقصى:', 'Limit:')} {formatAmount(settings.maxLoanAmount || 0, currency)}
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                            {tr('نوع درخواست', 'نوع الطلب', 'Request Type')}
                          </label>
                          <select
                            value={reqLoanType}
                            onChange={(e) => setReqLoanType(e.target.value as CharityLoanType)}
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white font-bold"
                          >
                            <option value="qard_al_hasan">{tr('قرض‌الحسنه (بدون کارمزد)', 'قرض حسن بدون فائدة', 'Qard al-Hasan (0% Fee)')}</option>
                            <option value="loan">{tr('وام (تسهیلات بازپرداختی)', 'قرض / سلفة مستردة', 'Fund Loan')}</option>
                            <option value="grant">{tr('کمک بلاعوض (بدون بازپرداخت)', 'منحة غير مستردة (بلا عوض)', 'Non-Refundable Grant')}</option>
                          </select>
                        </div>

                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                            {tr('مبلغ درخواستی', 'المبلغ المطلوب', 'Amount')} ({currency}) *
                          </label>
                          <input
                            type="number"
                            dir="ltr"
                            required
                            min={10000}
                            value={reqLoanAmount}
                            onChange={(e) => setReqLoanAmount(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-white"
                          />
                        </div>

                        {reqLoanType !== 'grant' ? (
                          <>
                            <div className="space-y-1">
                              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                                {tr('تعداد اقساط ماهانه', 'عدد الأقساط الشهرية', 'Installments')}
                              </label>
                              <input
                                type="number"
                                dir="ltr"
                                min={1}
                                max={120}
                                value={reqLoanMonths}
                                onChange={(e) => setReqLoanMonths(e.target.value)}
                                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-white"
                              />
                            </div>

                            <div className="space-y-1">
                              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                                {tr('نام معرف / ضامن', 'اسم المعرّف / الضامن', 'Guarantor')}
                              </label>
                              <input
                                type="text"
                                value={reqLoanGuarantor}
                                onChange={(e) => setReqLoanGuarantor(e.target.value)}
                                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                              />
                            </div>
                          </>
                        ) : (
                          <div className="col-span-2 p-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-[11px] font-bold text-emerald-900 dark:text-emerald-200">
                            {tr(
                              'کمک بلاعوض نیازی به ضامن و بازپرداخت اقساط ندارد و پس از بررسی محرمانه در صورت تایید پرداخت می‌شود.',
                              'المنحة غير المستردة لا تتطلب ضامناً أو أقساط سداد، وتُصرف بعد المراجعة السرية والاعتماد.',
                              'Non-refundable grants do not require a guarantor or repayment installments.'
                            )}
                          </div>
                        )}
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                          {tr('موضوع / علت درخواست', 'سبب الطلب', 'Purpose')}
                        </label>
                        <input
                          type="text"
                          value={reqLoanPurpose}
                          onChange={(e) => setReqLoanPurpose(e.target.value)}
                          placeholder={tr('درمان، ازدواج، رهن مسکن یا امور ضروری...', 'علاج، زواج، أو احتياج ضروري...', 'Medical, wedding, housing...')}
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                        />
                      </div>

                      {reqLoanNotice && (
                        <div className="p-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 text-sky-800 dark:text-sky-200 text-xs font-bold">
                          {reqLoanNotice}
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={reqLoanBusy}
                        className={`w-full min-h-[42px] py-2 disabled:opacity-50 text-white rounded-xl text-xs font-black cursor-pointer ${
                          reqLoanType === 'grant'
                            ? 'bg-emerald-700 hover:bg-emerald-800'
                            : 'bg-sky-700 hover:bg-sky-800'
                        }`}
                      >
                        {reqLoanType === 'grant'
                          ? tr('ارسال درخواست کمک بلاعوض به مدیر صندوق', 'إرسال طلب المنحة لمسؤول الصندوق', 'Submit Grant Request')
                          : reqLoanType === 'loan'
                          ? tr('ارسال درخواست وام به مدیر صندوق', 'إرسال طلب القرض لمسؤول الصندوق', 'Submit Loan Request')
                          : tr('ارسال درخواست قرض‌الحسنه به مدیر صندوق', 'إرسال طلب القرض الحسن لمسؤول الصندوق', 'Submit Qard al-Hasan Request')}
                      </button>
                    </form>
                  </div>

                  {/* Personal Ledger & Password Update */}
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                    <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
                      <h4 className="text-xs font-black text-slate-900 dark:text-white">
                        {tr('سوابق پرداخت و درخواست‌های من', 'سجل معاملاتي وطلباتي', 'My Transactions & Loans')}
                      </h4>
                      <div className="space-y-2 tabular-nums">
                        {transactions
                          .filter((t) => t.memberId === currentMember.id)
                          .slice(0, 8)
                          .map((t) => (
                            <div
                              key={t.id}
                              className="p-2.5 rounded-xl border border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs"
                            >
                              <div>
                                <span className="font-bold text-slate-900 dark:text-white">{getTxTypeLabel(t.type)}</span>
                                <span className="text-[11px] text-slate-500 mx-2">{toDigits(t.dateStr)}</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="font-black text-slate-900 dark:text-white">{formatAmount(t.amount, currency)}</span>
                                {getTxStatusBadge(t.status)}
                              </div>
                            </div>
                          ))}
                        {loans
                          .filter((l) => l.borrowerMemberId === currentMember.id)
                          .map((l) => {
                            const sched = generateLoanInstallmentSchedule(
                              l,
                              settings.monthlyDueDay || 5,
                              language
                            );
                            const isExpanded = expandedLoanScheduleId === l.id;
                            return (
                              <div
                                key={l.id}
                                className="p-2.5 rounded-xl border border-sky-200 dark:border-sky-900/60 bg-sky-50/40 dark:bg-sky-950/20 space-y-2 text-xs"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div>
                                    <span className={`font-black ${l.type === 'grant' ? 'text-emerald-800 dark:text-emerald-300' : 'text-sky-800 dark:text-sky-300'}`}>
                                      {getLoanTypeLabel(l.type)}
                                    </span>
                                    <span className="text-[11px] text-slate-500 mx-2">
                                      {l.type === 'grant'
                                        ? `${tr('مبلغ:', 'المبلغ:', 'Amount:')} ${formatAmount(l.principalAmount, currency)}`
                                        : `${tr('بازپرداخت:', 'المسدد:', 'Paid:')} ${formatAmount(l.paidAmount)} / ${formatAmount(l.principalAmount, currency)}`}
                                    </span>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    {l.type !== 'grant' && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setExpandedLoanScheduleId(isExpanded ? null : l.id)
                                        }
                                        className="px-2 py-1 rounded-lg bg-white dark:bg-slate-800 border border-sky-200 dark:border-sky-700 text-[10px] font-black text-sky-800 dark:text-sky-300 cursor-pointer flex items-center gap-1"
                                      >
                                        <Calendar className="w-3 h-3" />
                                        <span>{tr('جدول اقساط', 'جدول الأقساط', 'Schedule')}</span>
                                      </button>
                                    )}
                                    {l.status !== 'rejected' && (
                                      <button
                                        type="button"
                                        disabled={contractPdfBusyId === l.id}
                                        onClick={() => void handleExportLoanContract(l)}
                                        className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-[10px] font-black cursor-pointer flex items-center gap-1"
                                      >
                                        {contractPdfBusyId === l.id ? (
                                          <Loader2 className="w-3 h-3 animate-spin" />
                                        ) : (
                                          <Printer className="w-3 h-3" />
                                        )}
                                        <span>{tr('قرارداد و رسید PDF', 'عقد PDF', 'Contract PDF')}</span>
                                      </button>
                                    )}
                                    <span className="px-2 py-0.5 rounded-md text-[10px] font-black bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                                      {l.status === 'requested'
                                        ? tr('در انتظار بررسی', 'قيد المراجعة', 'Requested')
                                        : l.status === 'active'
                                        ? tr('جاری', 'نشط', 'Active')
                                        : l.status === 'settled'
                                        ? tr('تسویه‌شده', 'مسدد', 'Settled')
                                        : tr('رد شده', 'مرفوض', 'Rejected')}
                                    </span>
                                  </div>
                                </div>

                                {isExpanded && (
                                  <div className="overflow-x-auto bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 p-2">
                                    <table className="w-full text-[11px] border-collapse">
                                      <thead>
                                        <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 font-bold">
                                          <th className="py-1 px-1.5 text-start">#</th>
                                          <th className="py-1 px-1.5 text-start">{tr('سررسید', 'الاستحقاق', 'Due Date')}</th>
                                          <th className="py-1 px-1.5 text-start">{tr('مبلغ قسط', 'المبلغ', 'Amount')}</th>
                                          <th className="py-1 px-1.5 text-start">{tr('پرداخت‌شده', 'المدفوع', 'Paid')}</th>
                                          <th className="py-1 px-1.5 text-start">{tr('وضعیت', 'الحالة', 'Status')}</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                        {sched.items.map((item) => (
                                          <tr key={item.installmentNumber}>
                                            <td className="py-1 px-1.5 font-bold">{toDigits(item.installmentNumber)}</td>
                                            <td className="py-1 px-1.5">{item.dueDateStr}</td>
                                            <td className="py-1 px-1.5 font-bold">{formatAmount(item.amountDue)}</td>
                                            <td className="py-1 px-1.5">{formatAmount(item.paidAllocated)}</td>
                                            <td className="py-1 px-1.5 font-black">
                                              <span
                                                className={
                                                  item.status === 'paid'
                                                    ? 'text-emerald-700 dark:text-emerald-400'
                                                    : item.status === 'overdue'
                                                    ? 'text-rose-700 dark:text-rose-400'
                                                    : item.status === 'due_soon'
                                                    ? 'text-amber-700 dark:text-amber-400'
                                                    : 'text-slate-500'
                                                }
                                              >
                                                {item.status === 'paid'
                                                  ? tr('پرداخت‌شده', 'مدفوع', 'Paid')
                                                  : item.status === 'overdue'
                                                  ? `${tr('معوق', 'متأخر', 'Overdue')} (${toDigits(item.daysOverdue)} ${tr('روز', 'يوم', 'd')})`
                                                  : item.status === 'due_soon'
                                                  ? tr('سررسید نزدیک', 'قريب الاستحقاق', 'Due Soon')
                                                  : tr('آتی', 'قادم', 'Upcoming')}
                                              </span>
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        {transactions.filter((t) => t.memberId === currentMember.id).length === 0 &&
                          loans.filter((l) => l.borrowerMemberId === currentMember.id).length === 0 && (
                            <p className="text-xs text-slate-500 py-3 text-center">
                              {tr('هنوز سابقه شخصی ثبت نشده است.', 'لا توجد سجلات شخصية بعد.', 'No personal records yet.')}
                            </p>
                          )}
                      </div>
                    </div>

                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
                      <button
                        type="button"
                        onClick={() => {
                          setShowSelfPasswordForm((v) => !v);
                          setSelfPassMsg(null);
                        }}
                        className="w-full flex items-center justify-between gap-2 text-xs font-black text-slate-900 dark:text-white cursor-pointer"
                        id="btn-toggle-charity-self-password"
                      >
                        <span className="flex items-center gap-1.5">
                          <KeyRound className="w-4 h-4 text-amber-600" />
                          <span>{tr('تغییر رمز ورود من', 'تغيير كلمة مروري', 'Change My Password')}</span>
                        </span>
                        <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                          {showSelfPasswordForm ? tr('بستن', 'إغلاق', 'Close') : tr('باز کردن', 'فتح', 'Open')}
                        </span>
                      </button>

                      {showSelfPasswordForm && (
                        <form
                          onSubmit={handleSelfPasswordChange}
                          autoComplete="off"
                          className="space-y-3 pt-1"
                        >
                          <input
                            type="password"
                            name="charity_member_current_secret"
                            dir="ltr"
                            required
                            autoComplete="new-password"
                            data-lpignore="true"
                            data-1p-ignore="true"
                            data-form-type="other"
                            value={selfOldPass}
                            onChange={(e) => setSelfOldPass(e.target.value)}
                            placeholder={tr('رمز فعلی', 'كلمة المرور الحالية', 'Current password')}
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
                          />
                          <input
                            type="password"
                            name="charity_member_new_secret"
                            dir="ltr"
                            required
                            minLength={4}
                            autoComplete="new-password"
                            data-lpignore="true"
                            data-1p-ignore="true"
                            data-form-type="other"
                            value={selfNewPass}
                            onChange={(e) => setSelfNewPass(e.target.value)}
                            placeholder={tr('رمز جدید (۴+ کاراکتر)', 'كلمة المرور الجديدة', 'New password')}
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
                          />
                          {selfPassMsg && (
                            <p className={`text-[11px] font-bold ${selfPassMsg.type === 'ok' ? 'text-emerald-700' : 'text-rose-600'}`}>
                              {selfPassMsg.msg}
                            </p>
                          )}
                          <button
                            type="submit"
                            className="w-full py-2 bg-slate-900 dark:bg-slate-700 text-white rounded-xl text-xs font-black cursor-pointer"
                          >
                            {tr('بروزرسانی رمز', 'تحديث كلمة المرور', 'Update Password')}
                          </button>
                        </form>
                      )}
                    </div>
                  </div>

                  {/* Member Personal 12-Month Dues Scorecard + Separate Loan & Zakat Ledgers */}
                  {(() => {
                    const myAnnualRow = annualStatement.memberRows.find(
                      (r) => r.member.id === currentMember.id
                    );
                    const myLoanRow = annualStatement.memberLoanRows.find(
                      (r) => r.member.id === currentMember.id
                    );
                    const myDonationRow = annualStatement.memberDonationRows.find(
                      (r) => r.member.id === currentMember.id
                    );
                    return (
                      <div className="space-y-4 tabular-nums">
                        {myAnnualRow && (
                          <div
                            className="bg-white dark:bg-slate-900 border border-emerald-200/80 dark:border-emerald-900/70 rounded-2xl p-4 space-y-3"
                            id="charity-member-monthly-scorecard"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <h4 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                                <Calendar className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                                <span>
                                  {tr('کارنامه ماه‌به‌ماه حق عضویت و مانده عضویت سال', 'سجل الاشتراكات الشهري لعام', 'My Monthly Membership Dues Ledger —')}{' '}
                                  {toDigits(annualStatement.selectedYear)}
                                </span>
                              </h4>
                              <div className="flex flex-wrap items-center gap-2">
                                <select
                                  value={annualStatement.selectedYear}
                                  onChange={(e) => setSelectedReportYear(Number(e.target.value))}
                                  className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-black"
                                >
                                  {annualStatement.availableYears.map((yr) => (
                                    <option key={yr} value={yr}>
                                      {toDigits(yr)}
                                    </option>
                                  ))}
                                </select>
                                <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 text-[11px] font-black">
                                  {tr('جمع پرداختی سال:', 'إجمالي المدفوع:', 'Year Paid:')}{' '}
                                  {formatAmount(myAnnualRow.totalDuesPaidInYear, currency)}
                                </span>
                                <span
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-black ${
                                    myAnnualRow.duesRemainingBalance > 0
                                      ? 'bg-rose-50 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                                      : 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200'
                                  }`}
                                >
                                  {myAnnualRow.hasReachedAnnualQuota || myAnnualRow.duesRemainingBalance <= 0
                                    ? tr('حق عضویت سال تسویه شده است', 'تم سداد اشتراك العام بالكامل', 'Annual Dues Settled')
                                    : `${tr('مانده حق عضویت سال:', 'متبقي اشتراك العام:', 'Remaining Annual Dues:')} ${formatAmount(myAnnualRow.duesRemainingBalance, currency)}`}
                                </span>
                              </div>
                            </div>

                            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-12 gap-1.5 text-[11px]">
                              {myAnnualRow.monthlyDuesPaid.map((amt, idx) => {
                                const mLabel =
                                  JALALI_MONTH_NAMES[language]?.[idx] || JALALI_MONTH_NAMES.fa[idx];
                                const exp = myAnnualRow.hasReachedAnnualQuota
                                  ? 0
                                  : myAnnualRow.monthlyDuesExpected[idx] || 0;
                                const paid = amt > 0;
                                const unpaidDue = !paid && exp > 0;
                                return (
                                  <div
                                    key={idx}
                                    className={`p-2 rounded-xl border text-center space-y-0.5 ${
                                      paid
                                        ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800'
                                        : unpaidDue
                                        ? 'bg-amber-50/60 dark:bg-amber-950/25 border-amber-200 dark:border-amber-900'
                                        : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800'
                                    }`}
                                  >
                                    <div className="font-bold text-slate-600 dark:text-slate-400 truncate">
                                      {mLabel}
                                    </div>
                                    <div
                                      className={`font-black ${
                                        paid
                                          ? 'text-emerald-700 dark:text-emerald-300'
                                          : unpaidDue
                                          ? 'text-amber-700 dark:text-amber-400'
                                          : 'text-slate-400'
                                      }`}
                                    >
                                      {paid ? formatAmount(amt) : unpaidDue ? tr('قسط باز', 'قسط مفتوح', 'Open') : '—'}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* Separate Member Monthly Loan Balance Scorecard */}
                        {myLoanRow && (
                          <div
                            className="bg-white dark:bg-slate-900 border border-sky-200/80 dark:border-sky-900/70 rounded-2xl p-4 space-y-3"
                            id="charity-member-loan-monthly-scorecard"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <h4 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                                <Banknote className="w-4 h-4 text-sky-700 dark:text-sky-400" />
                                <span>
                                  {tr('دفتر جداگانه مانده تسهیلات و اقساط ماه‌به‌ماه من — سال', 'سجل مانده القروض والأقساط الشهري لعام', 'My Monthly Loan & Facility Balance Ledger —')}{' '}
                                  {toDigits(annualStatement.selectedYear)}
                                </span>
                              </h4>
                              <span
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-black ${
                                  myLoanRow.currentTotalRemainingBalance > 0
                                    ? 'bg-sky-50 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300'
                                    : 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                }`}
                              >
                                {myLoanRow.currentTotalRemainingBalance > 0
                                  ? `${tr('مانده فعلی تسهیلات:', 'المتبقي من القروض:', 'Remaining Loan Balance:')} ${formatAmount(myLoanRow.currentTotalRemainingBalance, currency)}`
                                  : tr('بدون بدهی تسهیلات', 'لا توجد قروض متبقية', 'No Loan Balance')}
                              </span>
                            </div>

                            {!myLoanRow.hasAnyLoanHistory ? (
                              <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                                {tr(
                                  'پرونده تسهیلات قرض‌الحسنه‌ای برای شما در این سال ثبت نشده است.',
                                  'لا توجد ملفات قروض مسجلة لك في هذا العام.',
                                  'No Qard al-Hasan loans recorded for you in this year.'
                                )}
                              </p>
                            ) : (
                              <>
                                <div className="flex flex-wrap gap-2 text-[11px]">
                                  <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold">
                                    {tr('مانده انتقالی اول سال:', 'رصيد افتتاحي:', 'Opening:')} {formatAmount(myLoanRow.openingLoanBalance, currency)}
                                  </span>
                                  <span className="px-2.5 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-300 font-bold">
                                    {tr('تسهیلات دریافتی امسال:', 'القروض المستلمة:', 'Disbursed:')} {formatAmount(myLoanRow.yearDisbursedTotal, currency)}
                                  </span>
                                  <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 font-bold">
                                    {tr('اقساط بازپرداخت‌شده:', 'الأقساط المسددة:', 'Repaid:')} {formatAmount(myLoanRow.yearRepaidTotal, currency)}
                                  </span>
                                </div>

                                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-12 gap-1.5 text-[11px]">
                                  {myLoanRow.monthlyLoanCells.map((cell, idx) => {
                                    const mLabel =
                                      JALALI_MONTH_NAMES[language]?.[idx] || JALALI_MONTH_NAMES.fa[idx];
                                    const hasBal = cell.endOfMonthRemainingBalance > 0;
                                    const hasActivity = cell.disbursedInMonth > 0 || cell.repaidInMonth > 0;
                                    return (
                                      <div
                                        key={idx}
                                        className={`p-2 rounded-xl border text-center space-y-0.5 ${
                                          hasBal
                                            ? 'bg-sky-50/70 dark:bg-sky-950/30 border-sky-200 dark:border-sky-800'
                                            : hasActivity
                                            ? 'bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800'
                                            : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800'
                                        }`}
                                      >
                                        <div className="font-bold text-slate-600 dark:text-slate-400 truncate">
                                          {mLabel}
                                        </div>
                                        <div
                                          className={`font-black text-[10px] ${
                                            hasBal
                                              ? 'text-sky-800 dark:text-sky-300'
                                              : hasActivity
                                              ? 'text-emerald-700 dark:text-emerald-300'
                                              : 'text-slate-400'
                                          }`}
                                          title={
                                            hasActivity
                                              ? `${tr('اعطا:', 'صرف:', 'Disbursed:')} ${formatAmount(cell.disbursedInMonth)} | ${tr('بازپرداخت:', 'سداد:', 'Repaid:')} ${formatAmount(cell.repaidInMonth)}`
                                              : undefined
                                          }
                                        >
                                          {hasBal || hasActivity ? formatAmount(cell.endOfMonthRemainingBalance) : '—'}
                                        </div>
                                        {cell.repaidInMonth > 0 && (
                                          <div className="text-[9px] font-bold text-emerald-700 dark:text-emerald-400">
                                            -{formatAmount(cell.repaidInMonth)}
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              </>
                            )}
                          </div>
                        )}

                        {/* Separate Member Monthly Zakat, Sadaqah & Voluntary Charity Scorecard */}
                        {myDonationRow && (
                          <div
                            className="bg-white dark:bg-slate-900 border border-amber-200/80 dark:border-amber-900/70 rounded-2xl p-4 space-y-3"
                            id="charity-member-donations-monthly-scorecard"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <h4 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                                <HeartHandshake className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                                <span>
                                  {tr('دفتر جداگانه زکات، صدقات و امور خیریه من — سال', 'سجل الزكاة والصدقات والتبرعات الشهري لعام', 'My Monthly Zakat & Charitable Donations —')}{' '}
                                  {toDigits(annualStatement.selectedYear)}
                                </span>
                              </h4>
                              <span className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[11px] font-black">
                                {tr('جمع زکات و خیرات سال:', 'إجمالي التبرعات والزكاة:', 'Total Donated:')}{' '}
                                {formatAmount(myDonationRow.totalDonationsInYear, currency)}
                              </span>
                            </div>

                            {!myDonationRow.hasAnyDonationInYear ? (
                              <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                                {tr(
                                  'در این سال واریزی در سرفصل زکات، صدقات و امور خیریه برای شما ثبت نشده است.',
                                  'لا توجد تبرعات أو زكاة مسجلة لك في هذا العام.',
                                  'No Zakat or charitable donations recorded for you in this year.'
                                )}
                              </p>
                            ) : (
                              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-12 gap-1.5 text-[11px]">
                                {myDonationRow.monthlyDonationsPaid.map((amt, idx) => {
                                  const mLabel =
                                    JALALI_MONTH_NAMES[language]?.[idx] || JALALI_MONTH_NAMES.fa[idx];
                                  const hasAmt = amt > 0;
                                  return (
                                    <div
                                      key={idx}
                                      className={`p-2 rounded-xl border text-center space-y-0.5 ${
                                        hasAmt
                                          ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800'
                                          : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800'
                                      }`}
                                    >
                                      <div className="font-bold text-slate-600 dark:text-slate-400 truncate">
                                        {mLabel}
                                      </div>
                                      <div
                                        className={`font-black text-[10px] ${
                                          hasAmt ? 'text-amber-700 dark:text-amber-300' : 'text-slate-400'
                                        }`}
                                      >
                                        {hasAmt ? formatAmount(amt) : '—'}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 3: FUND MANAGER WORKSPACE (Passcode Protected - def 3030)   */}
          {/* ============================================================== */}
          {activeTab === 'manager' && (
            !isManagerUnlocked ? (
              <div className="max-w-md mx-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-center space-y-4 my-6">
                <div className="w-14 h-14 rounded-2xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 flex items-center justify-center mx-auto">
                  <Lock className="w-7 h-7" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">
                    {tr('ورود به پنل مدیریت صندوق خیریه', 'دخول لوحة إدارة صندوق الخيرات', 'Fund Manager Authentication')}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {tr(
                      'مسئول محترم صندوق برای ثبت دریافتی و پرداختی‌ها، مدیریت وام قرض‌الحسنه، کنترل نمایش گزارش‌ها و تنظیم درگاه بانک رمز مدیریت صندوق را وارد نمایید:',
                      'أدخل رمز مسؤول الصندوق لإدارة المقبوضات والمدفوعات والقروض وإعدادات التقارير:',
                      'Enter the Fund Manager passcode to manage receipts, loans, members, and public reports:'
                    )}
                  </p>
                </div>
                <form onSubmit={handleManagerUnlock} autoComplete="off" className="space-y-3">
                  <input
                    type="password"
                    name="charity_manager_passcode"
                    dir="ltr"
                    autoFocus
                    autoComplete="new-password"
                    data-lpignore="true"
                    data-1p-ignore="true"
                    data-form-type="other"
                    value={managerPasscodeInput}
                    onChange={(e) => {
                      setManagerPasscodeInput(e.target.value);
                      setManagerAuthError('');
                    }}
                    placeholder="••••"
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-center font-mono tracking-widest text-base text-slate-900 dark:text-white"
                    id="input-charity-manager-passcode"
                  />
                  {managerAuthError && (
                    <p className="text-xs text-rose-600 font-bold">{managerAuthError}</p>
                  )}
                  <button
                    type="submit"
                    disabled={managerAuthBusy}
                    className="w-full min-h-[44px] py-2.5 bg-slate-900 hover:bg-slate-800 dark:bg-amber-600 dark:hover:bg-amber-700 text-white rounded-xl text-xs font-black flex items-center justify-center gap-2 cursor-pointer"
                    id="btn-charity-manager-unlock"
                  >
                    {managerAuthBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                    <span>{tr('تایید رمز و ورود به مدیریت صندوق', 'تأكيد والدخول للإدارة', 'Unlock Fund Manager')}</span>
                  </button>
                </form>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Manager Sub-Tabs */}
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar p-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
                  {[
                    {
                      id: 'receipts' as ManagerSubTab,
                      label: tr('فیش‌ها و دریافتی/پرداختی', 'الإيصالات والمقبوضات', 'Receipts & Ledger'),
                      badge: summary.pendingTxCount,
                      icon: Receipt,
                    },
                    {
                      id: 'loans' as ManagerSubTab,
                      label: tr('مدیریت وام و قرض‌الحسنه', 'إدارة القروض الحسنة', 'Qard al-Hasan & Loans'),
                      badge: summary.pendingLoanRequestsCount,
                      icon: Banknote,
                    },
                    {
                      id: 'members' as ManagerSubTab,
                      label: tr('مدیریت اعضاء', 'إدارة الأعضاء', 'Members'),
                      badge: 0,
                      icon: Users,
                    },
                    {
                      id: 'credentials' as ManagerSubTab,
                      label: tr('یوزر و پسورد اعضا', 'بيانات دخول الأعضاء', 'Member Credentials'),
                      badge: 0,
                      icon: KeyRound,
                    },
                    {
                      id: 'reports' as ManagerSubTab,
                      label: tr('تراز سالانه و ماهانه', 'الميزانية والتقارير الشهرية', 'Annual & Monthly Reports'),
                      badge: 0,
                      icon: Calendar,
                    },
                    {
                      id: 'settings' as ManagerSubTab,
                      label: tr('درگاه بانک و نمایش گزارش', 'بوابة الدفع وإعدادات التقرير', 'Gateway & Public Reports'),
                      badge: 0,
                      icon: Settings,
                    },
                  ].map((st) => {
                    const StIcon = st.icon;
                    const active = managerSubTab === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setManagerSubTab(st.id)}
                        className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-black flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-all ${
                          active
                            ? 'bg-emerald-700 text-white shadow-2xs'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                        id={`btn-charity-mgr-tab-${st.id}`}
                      >
                        <StIcon className="w-4 h-4" />
                        <span>{st.label}</span>
                        {st.badge > 0 && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-500 text-white text-[10px] font-black tabular-nums">
                            {toDigits(st.badge)}
                          </span>
                        )}
                      </button>
                    );
                  })}
                  {passcodeLocks.charity !== false && (
                    <button
                      type="button"
                      onClick={() => lockManagerPanel(true)}
                      className="ms-auto shrink-0 w-10 h-10 rounded-lg flex items-center justify-center cursor-pointer transition-all border border-rose-200 dark:border-rose-800/80 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 dark:hover:bg-rose-950 text-rose-700 dark:text-rose-300"
                      id="btn-charity-manager-logout"
                      title={tr('خروج از پنل مدیریت و قفل مجدد با رمز', 'الخروج من الإدارة وقفل اللوحة', 'Sign out & lock manager panel')}
                      aria-label={tr('خروج از پنل مدیریت و قفل مجدد با رمز', 'الخروج من الإدارة وقفل اللوحة', 'Sign out & lock manager panel')}
                    >
                      <LogOut className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {/* Manager-Only Export Toolbar (Excel .xlsx & Multi-page RTL PDF) */}
                <div
                  className="bg-white dark:bg-slate-900 border border-emerald-200/80 dark:border-emerald-900/70 rounded-2xl p-3.5 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  id="charity-manager-export-toolbar"
                >
                  <div className="space-y-0.5">
                    <div className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                      <span>
                        {tr(
                          'گزارش‌گیری و خروجی اختصاصی مدیر صندوق',
                          'تصدير التقارير المالية (خاص بمدير الصندوق)',
                          'Manager-Only Financial Reports Export'
                        )}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {tr(
                        'شامل خلاصه تراز صندوق، ریز کامل تراکنش‌ها، پرداختی‌ها و کمک‌های هر عضو و فهرست تسهیلات قرض‌الحسنه',
                        'يتضمن ملخص الميزان وكشف المعاملات التفصيلي ومدفوعات وتبرعات كل عضو وسجل القروض الحسنة',
                        'Includes fund balance summary, detailed transactions, per-member contributions, and loan records'
                      )}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={Boolean(exportBusy)}
                      onClick={() => void handleManagerExport('excel', 'manager_full')}
                      className="min-h-[38px] px-3 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-2xs"
                      id="btn-charity-mgr-export-excel"
                    >
                      {exportBusy === 'excel' ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <FileSpreadsheet className="w-4 h-4" />
                      )}
                      <span>{tr('اکسل کامل هیئت امنا', 'إكسل كامل للأمناء', 'Trustee Excel (.xlsx)')}</span>
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(exportBusy)}
                      onClick={() => void handleManagerExport('pdf', 'manager_full')}
                      className="min-h-[38px] px-3 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-2xs"
                      id="btn-charity-mgr-export-pdf"
                    >
                      {exportBusy === 'pdf' ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <FileDown className="w-4 h-4" />
                      )}
                      <span>{tr('PDF کامل هیئت امنا', 'PDF كامل للأمناء', 'Trustee PDF')}</span>
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(exportBusy)}
                      onClick={() => void handleManagerExport('excel', 'anonymous_public')}
                      className="min-h-[38px] px-3 py-2 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-2xs"
                      id="btn-charity-mgr-export-public-excel"
                      title={tr(
                        'نسخه بی‌نام مناسب انتشار در گروه خانوادگی (بدون نام گیرندگان و وام‌گیرندگان)',
                        'نسخة بدون أسماء للنشر العام',
                        'Safe anonymous Excel for public sharing'
                      )}
                    >
                      {exportBusy === 'public-excel' ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Shield className="w-4 h-4" />
                      )}
                      <span>{tr('خروجی بی‌نام عمومی (اکسل)', 'إكسل عام بدون أسماء', 'Public Anon Excel')}</span>
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(exportBusy)}
                      onClick={() => void handleManagerExport('pdf', 'anonymous_public')}
                      className="min-h-[38px] px-3 py-2 bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-2xs"
                      id="btn-charity-mgr-export-public-pdf"
                      title={tr(
                        'PDF بی‌نام برای انتشار شفاف در بین اعضای طایفه با حفظ آبروی دریافت‌کنندگان',
                        'PDF عام بدون أسماء للحفاظ على الكرامة',
                        'Safe anonymous PDF for public sharing'
                      )}
                    >
                      {exportBusy === 'public-pdf' ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Shield className="w-4 h-4" />
                      )}
                      <span>{tr('خروجی بی‌نام عمومی (PDF)', 'PDF عام بدون أسماء', 'Public Anon PDF')}</span>
                    </button>
                  </div>
                </div>

                {exportNotice && (
                  <div
                    className={`p-2.5 rounded-xl text-xs font-bold border ${
                      exportNotice.type === 'ok'
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                        : 'bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                    }`}
                  >
                    {exportNotice.msg}
                  </div>
                )}

                {/* Manager SubTab 1: Receipts & Direct Ledger Entry */}
                {managerSubTab === 'receipts' && (
                  <div className="space-y-4">
                    {/* Pending Receipts Queue */}
                    {transactions.some((t) => t.status === 'pending') && (
                      <div className="bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 rounded-2xl p-4 space-y-2.5">
                        <h4 className="text-xs font-black text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                          <Clock className="w-4 h-4" />
                          <span>{tr('فیش‌های واریزی در انتظار تایید', 'إيصالات بانتظار الاعتماد', 'Pending Receipts Queue')}</span>
                        </h4>
                        <div className="space-y-2 tabular-nums">
                          {transactions
                            .filter((t) => t.status === 'pending')
                            .map((tx) => {
                              const isGrant = tx.type === 'charity_grant';
                              const comm = tx.investigationCommittee;
                              const c1Name =
                                comm?.firstApprover || settings.committeeMember1Name || tr('معتمد اول', 'العضو المعتمد الأول', 'Trustee 1');
                              const c2Name =
                                comm?.secondApprover || settings.committeeMember2Name || tr('معتمد دوم', 'العضو المعتمد الثاني', 'Trustee 2');
                              const commReady = !isGrant || isCommitteeFullyApproved(tx);
                              return (
                                <div
                                  key={tx.id}
                                  className="bg-white dark:bg-slate-900 border border-amber-200/80 dark:border-slate-700 rounded-xl p-3 space-y-2.5 text-xs"
                                >
                                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                    <div className="space-y-0.5">
                                      <div className="font-black text-slate-900 dark:text-white flex flex-wrap items-center gap-1.5">
                                        <span>{tx.memberName || '—'} — {formatAmount(tx.amount, currency)}</span>
                                        {isGrant && (
                                          <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-700 dark:text-slate-300">
                                            {tx.publicCategoryTitle || tr('کمک محرمانه', 'منحة سرية', 'Confidential Aid')}
                                            {tx.confidentialCaseCode ? ` (#${toDigits(tx.confidentialCaseCode)})` : ''}
                                          </span>
                                        )}
                                      </div>
                                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                        {getTxTypeLabel(tx.type)} • {toDigits(tx.dateStr)}
                                        {tx.trackingCode ? ` • ${tr('کد پیگیری:', 'مرجع:', 'Ref:')} ${tx.trackingCode}` : ''}
                                        {tx.notes ? ` • ${tx.notes}` : ''}
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                      <button
                                        type="button"
                                        disabled={!commReady}
                                        onClick={() => void handleApprovePendingReceipt(tx)}
                                        className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-45 disabled:cursor-not-allowed text-white rounded-lg text-[11px] font-black flex items-center gap-1 cursor-pointer"
                                        title={
                                          !commReady
                                            ? tr('ابتدا تایید هر دو عضو کمیته تحقیق را ثبت کنید', 'يلزم اعتماد عضوي لجنة التحقيق أولاً', 'Requires 2 committee approvals first')
                                            : undefined
                                        }
                                      >
                                        <Check className="w-3.5 h-3.5" />
                                        <span>
                                          {isGrant
                                            ? commReady
                                              ? tr('تایید نهایی کمیته و پرداخت', 'اعتماد اللجنة وصرف', 'Committee Approved: Pay')
                                              : tr('در انتظار امضای ۲ معتمد', 'بانتظار توقيع معتمدين', 'Needs 2 Trustees')
                                            : tr('تایید فیش', 'اعتماد', 'Approve')}
                                        </span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const rejectedTx: CharityFundTransaction = {
                                            ...tx,
                                            status: 'rejected',
                                            updatedAt: new Date().toISOString(),
                                          };
                                          void saveCharityTxBr(rejectedTx);
                                          setAuthorizedTxOverride((prev) =>
                                            prev ? prev.map((t) => (t.id === tx.id ? rejectedTx : t)) : prev
                                          );
                                        }}
                                        className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                                      >
                                        <X className="w-3.5 h-3.5" />
                                        <span>{tr('رد', 'رفض', 'Reject')}</span>
                                      </button>
                                    </div>
                                  </div>

                                  {isGrant && (
                                    <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-2.5 flex flex-wrap items-center justify-between gap-2">
                                      <div className="text-[11px] font-black text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                                        <ShieldCheck className="w-4 h-4 text-emerald-600" />
                                        <span>
                                          {tr(
                                            'کمیته تحقیق ۲ نفره (پیش‌نیاز پرداخت کمک بلاعوض):',
                                            'لجنة التحقيق الثنائية (شرط لصرف المنحة):',
                                            '2-Person Investigation Committee Verification:'
                                          )}
                                        </span>
                                      </div>
                                      <div className="flex flex-wrap items-center gap-3">
                                        <label className="inline-flex items-center gap-1.5 text-[11px] font-bold cursor-pointer">
                                          <input
                                            type="checkbox"
                                            checked={Boolean(comm?.firstApproved)}
                                            onChange={(e) => {
                                              const nextFirst = e.target.checked;
                                              const nextSecond = Boolean(comm?.secondApproved);
                                              const nextTx: CharityFundTransaction = {
                                                ...tx,
                                                investigationCommittee: {
                                                  firstApprover: c1Name,
                                                  firstApproved: nextFirst,
                                                  secondApprover: c2Name,
                                                  secondApproved: nextSecond,
                                                  ...(nextFirst && nextSecond ? { verifiedAt: new Date().toISOString() } : {}),
                                                },
                                                updatedAt: new Date().toISOString(),
                                              };
                                              void saveCharityTxBr(nextTx);
                                              setAuthorizedTxOverride((prev) =>
                                                prev ? prev.map((t) => (t.id === tx.id ? nextTx : t)) : prev
                                              );
                                            }}
                                            className="w-3.5 h-3.5 accent-emerald-700"
                                          />
                                          <span>{c1Name}</span>
                                        </label>
                                        <label className="inline-flex items-center gap-1.5 text-[11px] font-bold cursor-pointer">
                                          <input
                                            type="checkbox"
                                            checked={Boolean(comm?.secondApproved)}
                                            onChange={(e) => {
                                              const nextFirst = Boolean(comm?.firstApproved);
                                              const nextSecond = e.target.checked;
                                              const nextTx: CharityFundTransaction = {
                                                ...tx,
                                                investigationCommittee: {
                                                  firstApprover: c1Name,
                                                  firstApproved: nextFirst,
                                                  secondApprover: c2Name,
                                                  secondApproved: nextSecond,
                                                  ...(nextFirst && nextSecond ? { verifiedAt: new Date().toISOString() } : {}),
                                                },
                                                updatedAt: new Date().toISOString(),
                                              };
                                              void saveCharityTxBr(nextTx);
                                              setAuthorizedTxOverride((prev) =>
                                                prev ? prev.map((t) => (t.id === tx.id ? nextTx : t)) : prev
                                              );
                                            }}
                                            className="w-3.5 h-3.5 accent-emerald-700"
                                          />
                                          <span>{c2Name}</span>
                                        </label>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                        </div>
                      </div>
                    )}

                    {/* Direct Transaction Entry Form */}
                    <form
                      onSubmit={handleManagerAddTransaction}
                      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3"
                    >
                      <h4 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
                        <Plus className="w-4 h-4 text-emerald-700" />
                        <span>{tr('ثبت مستقیم دریافتی / پرداختی امور خیریه (تایید قطعی)', 'إدخال معاملة مباشرة (اعتماد فوري)', 'Record Direct Fund Transaction')}</span>
                      </h4>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                            {tr('عضو صندوق (اختیاری)', 'العضو (اختياري)', 'Member (Optional)')}
                          </label>
                          <select
                            value={mgrTxMemberId}
                            onChange={(e) => setMgrTxMemberId(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                          >
                            <option value="">{tr('— ثبت با نام دستی —', '— إدخال اسم يدوي —', '— Manual Contributor —')}</option>
                            {charityMembers.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.fullName} (@{m.username})
                              </option>
                            ))}
                          </select>
                        </div>

                        {!mgrTxMemberId && (
                          <div className="space-y-1">
                            <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                              {tr('نام شخص / خیر / گیرنده', 'الاسم / الجهة', 'Person / Beneficiary')}
                            </label>
                            <input
                              type="text"
                              value={mgrTxManualName}
                              onChange={(e) => setMgrTxManualName(e.target.value)}
                              placeholder={tr('مثلاً: کمک جهیزیه / خیر گرامی', 'اسم المتبرع أو المستفيد', 'Name')}
                              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                            />
                          </div>
                        )}

                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                            {tr('نوع تراکنش', 'نوع المعاملة', 'Transaction Type')}
                          </label>
                          <select
                            value={mgrTxType}
                            onChange={(e) => setMgrTxType(e.target.value as CharityTxType)}
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                          >
                            <option value="membership_dues">{tr('دریافت حق عضویت', 'تحصيل اشتراك عضو', 'Membership Dues')}</option>
                            <option value="charity_donation">{tr('دریافت زکات و خیرات', 'تحصيل الزكاة والخيرات', 'Zakat & Charity Received')}</option>
                            <option value="loan_repayment">{tr('وصول قسط قرض‌الحسنه', 'تحصيل قسط قرض', 'Loan Repayment')}</option>
                            <option value="charity_grant">{tr('پرداخت کمک خیریه و اکرام', 'صرف منحة خيرية بلاعوض', 'Charity Grant (Aid)')}</option>
                            <option value="fund_expense">{tr('پرداخت هزینه امور خیر', 'مصروف خيري', 'Charity Expense')}</option>
                          </select>
                        </div>

                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                            {tr('مبلغ', 'المبلغ', 'Amount')} ({currency}) *
                          </label>
                          <input
                            type="number"
                            dir="ltr"
                            required
                            min={1}
                            value={mgrTxAmount}
                            onChange={(e) => setMgrTxAmount(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-white"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                            {tr('تاریخ', 'التاريخ', 'Date')}
                          </label>
                          <input
                            type="text"
                            value={mgrTxDate}
                            onChange={(e) => setMgrTxDate(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                            {tr('کد پیگیری', 'المرجع', 'Tracking Code')}
                          </label>
                          <input
                            type="text"
                            dir="ltr"
                            value={mgrTxTracking}
                            onChange={(e) => setMgrTxTracking(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-white"
                          />
                        </div>

                        {mgrTxType === 'fund_expense' && (
                          <div className="space-y-1">
                            <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                              {tr('برداشت از کدام حساب؟', 'الصرف من أي حساب؟', 'Deduct From Account')}
                            </label>
                            <select
                              value={mgrTxBucket}
                              onChange={(e) => setMgrTxBucket(e.target.value as CharityFundBucket)}
                              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                            >
                              <option value="zakat">{tr('حساب زکات و خیرات', 'حساب الزكاة والخيرات', 'Zakat & Charity Account')}</option>
                              <option value="qard">{tr('حساب قرض‌الحسنه', 'حساب القرض الحسن', 'Qard al-Hasan Account')}</option>
                            </select>
                          </div>
                        )}

                        <div className="sm:col-span-2 space-y-1">
                          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                            {tr('شرح و بابت (محرمانه برای مدیر)', 'البيان والملاحظات', 'Description (Manager View)')}
                          </label>
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={mgrTxNotes}
                              onChange={(e) => setMgrTxNotes(e.target.value)}
                              className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                            />
                            <button
                              type="submit"
                              disabled={mgrTxBusy}
                              className="min-h-[38px] px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-black cursor-pointer shrink-0"
                            >
                              {mgrTxType === 'charity_grant' && !(mgrComm1Approved && mgrComm2Approved)
                                ? tr('ثبت در صف کمیته ۲ نفره', 'حفظ بانتظار اللجنة', 'Queue for Committee')
                                : tr('ثبت قطعی', 'حفظ واعتماد', 'Record')}
                            </button>
                          </div>
                        </div>
                      </div>

                      {(mgrTxType === 'charity_donation' || mgrTxType === 'fund_expense') && (
                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 px-3 py-2 flex items-center justify-between gap-2">
                          <label className="inline-flex items-center gap-2 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={mgrTxOtherConfidential}
                              onChange={(e) => setMgrTxOtherConfidential(e.target.checked)}
                              className="w-3.5 h-3.5 accent-emerald-700"
                            />
                            <span>
                              {mgrTxType === 'charity_donation'
                                ? tr(
                                    'حفظ محرمانگی خیر (نام اهداکننده در گزارش عمومی با عنوان «خیر ناشناس» نمایش یابد)',
                                    'حفظ سرية المتبرع (يعرض كمتبرع مجهول في التقرير العام)',
                                    'Keep donor anonymous in public ledger'
                                  )
                                : tr(
                                    'حفظ محرمانگی دریافت‌کننده هزینه (نام و جزئیات در گزارش عمومی مخفی بماند)',
                                    'حفظ سرية المصروف في التقرير العام',
                                    'Keep recipient/details confidential in public ledger'
                                  )}
                            </span>
                          </label>
                          <Shield className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        </div>
                      )}

                      {/* Privacy & 2-Person Investigation Committee Panel (Only for Charity Grants) */}
                      {mgrTxType === 'charity_grant' && (
                        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/40 dark:bg-emerald-950/20 p-3.5 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="text-xs font-black text-emerald-950 dark:text-emerald-200 flex items-center gap-1.5">
                              <Shield className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                              <span>
                                {tr(
                                  'حفظ آبرو و محرمانگی دریافت‌کننده کمک + تایید کمیته تحقیق ۲ نفره',
                                  'حفظ كرامة وسرية المستفيد + اعتماد لجنة التحقيق الثنائية',
                                  'Beneficiary Confidentiality & 2-Member Committee Verification'
                                )}
                              </span>
                            </div>
                            <label className="inline-flex items-center gap-1.5 text-[11px] font-black text-slate-800 dark:text-slate-200 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={mgrTxConfidential}
                                onChange={(e) => setMgrTxConfidential(e.target.checked)}
                                className="w-4 h-4 accent-emerald-700"
                              />
                              <span>
                                {tr(
                                  'مخفی‌سازی نام واقعی در گزارش‌های عمومی سایت',
                                  'إخفاء الاسم الحقيقي في التقارير العامة',
                                  'Mask real name on public reports'
                                )}
                              </span>
                            </label>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            <div className="sm:col-span-2 space-y-1">
                              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                                {tr('عنوان کلی نمایش در سایت عمومی (بجای نام شخص)', 'العنوان العام الظاهر للعامة', 'Public Category Label')}
                              </label>
                              <input
                                type="text"
                                value={mgrTxPublicCategory}
                                onChange={(e) => setMgrTxPublicCategory(e.target.value)}
                                placeholder={tr('مثلاً: کمک درمانی / کمک جهیزیه / کمک معیشتی', 'مثال: مساعدة علاجية / إعانة زواج', 'e.g. Medical Aid')}
                                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                              />
                              <div className="flex flex-wrap gap-1 pt-0.5">
                                {['کمک درمانی', 'کمک جهیزیه', 'کمک معیشتی و اکرام', 'کمک تحصیلی', 'ودیعه مسکن'].map(
                                  (preset) => (
                                    <button
                                      key={preset}
                                      type="button"
                                      onClick={() => setMgrTxPublicCategory(preset)}
                                      className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] font-bold hover:border-emerald-500 cursor-pointer"
                                    >
                                      {preset}
                                    </button>
                                  )
                                )}
                              </div>
                            </div>
                            <div className="space-y-1">
                              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                                {tr('کد محرمانه پرونده', 'رقم الملف السري', 'Confidential Case Code')}
                              </label>
                              <input
                                type="text"
                                dir="ltr"
                                value={mgrTxCaseCode}
                                onChange={(e) => setMgrTxCaseCode(e.target.value)}
                                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 border-t border-emerald-200/70 dark:border-emerald-800/50">
                            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 space-y-1.5">
                              <label className="flex items-center gap-1.5 text-[11px] font-black text-slate-800 dark:text-slate-200 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={mgrComm1Approved}
                                  onChange={(e) => setMgrComm1Approved(e.target.checked)}
                                  className="w-4 h-4 accent-emerald-700"
                                />
                                <span>{tr('تایید محرمانه معتمد اول کمیته تحقیق', 'موافقة المعتمد الأول', 'Trustee #1 Verification')}</span>
                              </label>
                              <input
                                type="text"
                                value={mgrComm1Name}
                                onChange={(e) => setMgrComm1Name(e.target.value)}
                                placeholder={tr('نام معتمد اول هیئت امنا...', 'اسم المعتمد الأول...', 'Trustee 1 name...')}
                                className="w-full px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                              />
                            </div>
                            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 space-y-1.5">
                              <label className="flex items-center gap-1.5 text-[11px] font-black text-slate-800 dark:text-slate-200 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={mgrComm2Approved}
                                  onChange={(e) => setMgrComm2Approved(e.target.checked)}
                                  className="w-4 h-4 accent-emerald-700"
                                />
                                <span>{tr('تایید محرمانه معتمد دوم کمیته تحقیق', 'موافقة المعتمد الثاني', 'Trustee #2 Verification')}</span>
                              </label>
                              <input
                                type="text"
                                value={mgrComm2Name}
                                onChange={(e) => setMgrComm2Name(e.target.value)}
                                placeholder={tr('نام معتمد دوم هیئت امنا...', 'اسم المعتمد الثاني...', 'Trustee 2 name...')}
                                className="w-full px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs"
                              />
                            </div>
                          </div>
                          {!(mgrComm1Approved && mgrComm2Approved && mgrComm1Name.trim() && mgrComm2Name.trim()) && (
                            <p className="text-[11px] font-bold text-amber-800 dark:text-amber-300">
                              {tr(
                                'نکته: تا زمانی که هر دو نفر کمیته تحقیق نام و تیک تایید را ثبت نکنند، کمک بلاعوض با وضعیت «در انتظار تایید کمیته» ذخیره می‌شود و پرداخت نهایی انجام نمی‌شود.',
                                'ملاحظة: ما لم يتم تأكيد موافقة عضوي لجنة التحقيق، ستُحفظ المنحة كطلب قيد الانتظار.',
                                'Note: Without 2 committee signatures, this grant queues as Pending Committee Review.'
                              )}
                            </p>
                          )}
                        </div>
                      )}
                    </form>

                    {/* Full Transactions Ledger Table */}
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                        <h4 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                          <Receipt className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                          <span>
                            {tr('دفتر کل تمام تراکنش‌های صندوق', 'كشف جميع المعاملات', 'All Fund Transactions')} (
                            {toDigits(filteredManagerTransactions.length)})
                          </span>
                        </h4>

                        <div className="flex flex-wrap items-center gap-2">
                          <div className="relative flex-1 sm:flex-initial">
                            <Search className="w-3.5 h-3.5 text-slate-400 absolute top-1/2 -translate-y-1/2 start-2.5 pointer-events-none" />
                            <input
                              type="text"
                              value={mgrLedgerSearch}
                              onChange={(e) => setMgrLedgerSearch(e.target.value)}
                              placeholder={tr('جستجوی نام، پیگیری یا شرح...', 'بحث بالاسم أو المرجع...', 'Search ledger...')}
                              className="w-full sm:w-48 ps-8 pe-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                              id="input-charity-mgr-ledger-search"
                            />
                          </div>
                          <select
                            value={mgrLedgerStatusFilter}
                            onChange={(e) => setMgrLedgerStatusFilter(e.target.value as any)}
                            className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-200"
                            id="select-charity-mgr-ledger-status"
                          >
                            <option value="all">{tr('همه وضعیت‌ها', 'كل الحالات', 'All Statuses')}</option>
                            <option value="approved">{tr('تاییدشده', 'معتمد', 'Approved')}</option>
                            <option value="pending">{tr('در انتظار تایید', 'قيد الانتظار', 'Pending')}</option>
                            <option value="rejected">{tr('رد شده', 'مرفوض', 'Rejected')}</option>
                          </select>
                          <select
                            value={mgrLedgerTypeFilter}
                            onChange={(e) => setMgrLedgerTypeFilter(e.target.value as any)}
                            className="px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-200"
                            id="select-charity-mgr-ledger-type"
                          >
                            <option value="all">{tr('همه انواع تراکنش', 'كل الأنواع', 'All Types')}</option>
                            <option value="membership_dues">{tr('حق عضویت', 'اشتراك عضو', 'Membership Dues')}</option>
                            <option value="charity_donation">{tr('زکات و خیرات', 'الزكاة والخيرات', 'Zakat & Charity')}</option>
                            <option value="loan_disbursement">{tr('اعطای وام / قرض‌الحسنه', 'صرف قرض', 'Loan Disbursement')}</option>
                            <option value="loan_repayment">{tr('وصول قسط تسهیلات', 'سداد قسط', 'Installment Repayment')}</option>
                            <option value="charity_grant">{tr('اکرام و کمک بلاعوض', 'منحة خيرية', 'Charity Grant')}</option>
                            <option value="fund_expense">{tr('هزینه امور خیر', 'مصروف خيري', 'Charity Expense')}</option>
                          </select>
                        </div>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-xs border-collapse tabular-nums">
                          <thead>
                            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 font-black">
                              <th className="py-2 px-2 text-start">{tr('نام', 'الاسم', 'Member/Name')}</th>
                              <th className="py-2 px-2 text-start">{tr('نوع', 'النوع', 'Type')}</th>
                              <th className="py-2 px-2 text-start">{tr('مبلغ', 'المبلغ', 'Amount')}</th>
                              <th className="py-2 px-2 text-start">{tr('وضعیت', 'الحالة', 'Status')}</th>
                              <th className="py-2 px-2 text-start">{tr('تاریخ', 'التاريخ', 'Date')}</th>
                              <th className="py-2 px-2 text-end">{tr('عملیات', 'إجراء', 'Actions')}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {filteredManagerTransactions.length === 0 ? (
                              <tr>
                                <td colSpan={6} className="py-6 text-center text-slate-500">
                                  {tr('تراکنشی با این مشخصات یافت نشد.', 'لا توجد معاملات مطابقة.', 'No matching transactions.')}
                                </td>
                              </tr>
                            ) : (
                              filteredManagerTransactions.slice(0, 100).map((tx) => {
                                const bucket = resolveTxFundBucket(tx);
                                const conf = isTxConfidential(tx);
                                const commVerified = isCommitteeFullyApproved(tx);
                                return (
                                  <tr key={tx.id}>
                                    <td className="py-2 px-2 font-bold text-slate-900 dark:text-white">
                                      <div className="flex flex-wrap items-center gap-1">
                                        <span>{tx.memberName || '—'}</span>
                                        {conf && (
                                          <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                                            {tr('محرمانه', 'سري', 'Conf.')}
                                            {tx.confidentialCaseCode ? ` #${toDigits(tx.confidentialCaseCode)}` : ''}
                                          </span>
                                        )}
                                      </div>
                                    </td>
                                    <td className="py-2 px-2 text-slate-700 dark:text-slate-300">
                                      <div className="flex flex-wrap items-center gap-1">
                                        <span>{getTxTypeLabel(tx.type)}</span>
                                        <span
                                          className={`px-1.5 py-0.5 rounded text-[9px] font-black ${
                                            bucket === 'qard'
                                              ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                              : 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                          }`}
                                        >
                                          {bucket === 'qard'
                                            ? tr('قرض‌الحسنه', 'قرض', 'Qard')
                                            : tr('زکات و خیرات', 'زكاة', 'Zakat')}
                                        </span>
                                      </div>
                                    </td>
                                    <td className="py-2 px-2 font-black text-slate-900 dark:text-white">{formatAmount(tx.amount, currency)}</td>
                                    <td className="py-2 px-2">
                                      <div className="flex flex-wrap items-center gap-1">
                                        {getTxStatusBadge(tx.status)}
                                        {tx.type === 'charity_grant' && commVerified && (
                                          <span className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-[9px] font-black">
                                            {tr('کمیته ۲ نفره ✓', 'لجنة ٢ ✓', '2-Comm ✓')}
                                          </span>
                                        )}
                                      </div>
                                    </td>
                                    <td className="py-2 px-2 text-slate-500">{toDigits(tx.dateStr)}</td>
                                    <td className="py-2 px-2 text-end">
                                    {confirmDeleteTxId === tx.id ? (
                                      <div className="inline-flex items-center gap-1">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            void deleteCharityTxBr(tx.id);
                                            setAuthorizedTxOverride((prev) =>
                                              prev ? prev.filter((t) => t.id !== tx.id) : prev
                                            );
                                            setConfirmDeleteTxId(null);
                                          }}
                                          className="px-2 py-1 bg-rose-600 text-white rounded text-[10px] font-black cursor-pointer"
                                        >
                                          {tr('حذف', 'حذف', 'Delete')}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setConfirmDeleteTxId(null)}
                                          className="px-2 py-1 bg-slate-200 dark:bg-slate-700 rounded text-[10px] cursor-pointer"
                                        >
                                          {tr('لغو', 'إلغاء', 'Cancel')}
                                        </button>
                                      </div>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteTxId(tx.id)}
                                        className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                                        title={tr('حذف تراکنش', 'حذف المعاملة', 'Delete')}
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </td>
                                </tr>
                                );
                              })
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}

                {/* Manager SubTab 2: Qard al-Hasan & Loans Management */}
                {managerSubTab === 'loans' && (
                  <div className="space-y-4">
                    {/* Overdue & Due-Soon Installments Alerts + Quick WhatsApp / SMS Reminders */}
                    {overdueLoanAlerts.length > 0 && (
                      <div
                        className="bg-rose-50/80 dark:bg-rose-950/25 border border-rose-200 dark:border-rose-800 rounded-2xl p-4 space-y-2.5 tabular-nums"
                        id="charity-manager-overdue-alerts"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h4 className="text-xs font-black text-rose-900 dark:text-rose-200 flex items-center gap-1.5">
                            <AlertTriangle className="w-4 h-4 text-rose-600" />
                            <span>
                              {tr(
                                'هشدار اقساط معوق و سررسید نزدیک + ارسال یادآوری سریع',
                                'تنبيهات الأقساط المتأخرة والقريبة + تذكير سريع',
                                'Overdue & Due-Soon Installments + Quick Reminders'
                              )}{' '}
                              ({toDigits(overdueLoanAlerts.length)})
                            </span>
                          </h4>
                        </div>
                        <div className="space-y-2">
                          {overdueLoanAlerts.map((al) => {
                            const msg = buildInstallmentReminderMessage({
                              fundName: settings.fundName,
                              borrowerName: al.loan.borrowerName,
                              installmentNumber: al.focusInstallment.installmentNumber,
                              dueDateStr: al.focusInstallment.dueDateStr,
                              amount: al.focusInstallment.remainingForInstallment,
                              currency,
                              isOverdue: al.isOverdue,
                              daysOverdue: al.focusInstallment.daysOverdue,
                              cardNumber: settings.cardNumber,
                              lang: language,
                            });
                            const waHref = buildWhatsAppReminderUrl(al.phone, msg);
                            const smsHref = buildSmsReminderUrl(al.phone, msg);
                            return (
                              <div
                                key={al.loan.id}
                                className="bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/70 rounded-xl p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 text-xs"
                              >
                                <div className="space-y-0.5">
                                  <div className="font-black text-slate-900 dark:text-white flex flex-wrap items-center gap-2">
                                    <span>{al.loan.borrowerName}</span>
                                    <span
                                      className={`px-2 py-0.5 rounded text-[10px] font-black ${
                                        al.isOverdue
                                          ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300'
                                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                                      }`}
                                    >
                                      {al.isOverdue
                                        ? `${toDigits(al.focusInstallment.daysOverdue)} ${tr('روز تاخیر', 'يوم تأخير', 'd overdue')}`
                                        : `${toDigits(al.focusInstallment.daysUntilDue)} ${tr('روز تا سررسید', 'أيام متبقية', 'd left')}`}
                                    </span>
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                    {tr('قسط شماره', 'القسط', 'Inst. #')} {toDigits(al.focusInstallment.installmentNumber)} •{' '}
                                    {formatAmount(al.focusInstallment.remainingForInstallment, currency)} •{' '}
                                    {tr('سررسید:', 'الاستحقاق:', 'Due:')} {al.focusInstallment.dueDateStr}
                                    {al.phone ? ` • ${toDigits(al.phone)}` : ''}
                                  </div>
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                  <a
                                    href={waHref}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black flex items-center gap-1"
                                  >
                                    <MessageCircle className="w-3.5 h-3.5" />
                                    <span>{tr('واتساپ', 'واتساب', 'WhatsApp')}</span>
                                  </a>
                                  <a
                                    href={smsHref}
                                    className="px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-black flex items-center gap-1"
                                  >
                                    <Send className="w-3.5 h-3.5" />
                                    <span>{tr('پیامک', 'رسالة نصية', 'SMS')}</span>
                                  </a>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      try {
                                        await navigator.clipboard.writeText(msg);
                                        setCopiedReminderLoanId(al.loan.id);
                                        setTimeout(() => setCopiedReminderLoanId(null), 2000);
                                      } catch {}
                                    }}
                                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                                  >
                                    <Copy className="w-3 h-3" />
                                    <span>
                                      {copiedReminderLoanId === al.loan.id
                                        ? tr('کپی شد', 'تم النسخ', 'Copied')
                                        : tr('کپی متن', 'نسخ النص', 'Copy')}
                                    </span>
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Auto Loan Priority & Credit Scoring Queue Panel */}
                    <div className="bg-white dark:bg-slate-900 border border-indigo-200/80 dark:border-indigo-900/70 rounded-2xl p-4 space-y-3 tabular-nums">
                      <button
                        type="button"
                        onClick={() => setShowPriorityQueuePanel((v) => !v)}
                        className="w-full flex items-center justify-between gap-2 text-xs font-black text-slate-900 dark:text-white cursor-pointer"
                        id="btn-toggle-charity-priority-queue"
                      >
                        <div className="flex items-center gap-2">
                          <Award className="w-4 h-4 text-indigo-600" />
                          <span>
                            {tr(
                              'صف نوبت‌دهی خودکار وام و رتبه‌بندی امتیاز خوش‌حسابی اعضا',
                              'نظام الأولوية التلقائي وتقييم الأهلية للأعضاء',
                              'Auto Loan Priority Queue & Member Credit Scores'
                            )}{' '}
                            ({toDigits(loanPriorityQueue.length)})
                          </span>
                        </div>
                        <ChevronDown
                          className={`w-4 h-4 text-slate-500 transition-transform ${
                            showPriorityQueuePanel ? 'rotate-180' : ''
                          }`}
                        />
                      </button>

                      {showPriorityQueuePanel && (
                        <div className="overflow-x-auto pt-1">
                          <table className="w-full text-xs border-collapse">
                            <thead>
                              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 font-black">
                                <th className="py-1.5 px-2 text-start">{tr('نوبت', 'الترتيب', 'Rank')}</th>
                                <th className="py-1.5 px-2 text-start">{tr('نام عضو', 'الاسم', 'Member')}</th>
                                <th className="py-1.5 px-2 text-start">{tr('امتیاز', 'النقاط', 'Score')}</th>
                                <th className="py-1.5 px-2 text-start">{tr('سابقه', 'المدة', 'Tenure')}</th>
                                <th className="py-1.5 px-2 text-start">{tr('نظم پرداخت', 'الانتظام', 'Regularity')}</th>
                                <th className="py-1.5 px-2 text-start">{tr('وضعیت وام', 'القروض', 'Loan Status')}</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                              {loanPriorityQueue.map((q) => (
                                <tr key={q.member.id}>
                                  <td className="py-1.5 px-2 font-black text-indigo-700 dark:text-indigo-400">
                                    #{toDigits(q.queueRank)}
                                  </td>
                                  <td className="py-1.5 px-2 font-bold text-slate-900 dark:text-white">
                                    {q.member.fullName}
                                  </td>
                                  <td className="py-1.5 px-2 font-black text-emerald-700 dark:text-emerald-400">
                                    {toDigits(q.score)} / {toDigits(100)}
                                  </td>
                                  <td className="py-1.5 px-2 text-slate-600 dark:text-slate-400">
                                    {toDigits(q.tenureMonths)} {tr('ماه', 'شهر', 'mo')}
                                  </td>
                                  <td className="py-1.5 px-2 text-slate-700 dark:text-slate-300">
                                    {toDigits(q.regularityPct)}% ({toDigits(q.duesPaymentsCount)}/{toDigits(q.expectedPeriods)})
                                  </td>
                                  <td className="py-1.5 px-2">
                                    {q.hasActiveLoan ? (
                                      <span className="px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[10px] font-bold">
                                        {tr('دارای وام جاری', 'لديه قرض نشط', 'Active Loan')}
                                      </span>
                                    ) : (
                                      <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-[10px] font-bold">
                                        {tr('مجاز به دریافت نوبت', 'مؤهل للاستلام', 'Eligible')}
                                      </span>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>

                    {/* Pending Loan Requests */}
                    {loans.some((l) => l.status === 'requested') && (
                      <div className="bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 rounded-2xl p-4 space-y-2.5">
                        <h4 className="text-xs font-black text-amber-900 dark:text-amber-200">
                          {tr('درخواست‌های جدید وام و قرض‌الحسنه', 'طلبات القروض الجديدة', 'Pending Loan Requests')}
                        </h4>
                        <div className="space-y-2 tabular-nums">
                          {loans
                            .filter((l) => l.status === 'requested')
                            .map((loan) => {
                              const applicantQueue = loan.borrowerMemberId
                                ? loanQueueByMemberId.get(loan.borrowerMemberId)
                                : undefined;
                              return (
                                <div
                                  key={loan.id}
                                  className="bg-white dark:bg-slate-900 border border-amber-200 dark:border-slate-700 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                                >
                                  <div className="space-y-0.5">
                                    <div className="font-black text-slate-900 dark:text-white flex flex-wrap items-center gap-2">
                                      <span>
                                        {loan.borrowerName} — {formatAmount(loan.principalAmount, currency)}
                                        {loan.type !== 'grant'
                                          ? ` (${toDigits(loan.installmentCount)} ${tr('قسط', 'قسطاً', 'inst.')})`
                                          : ''}
                                      </span>
                                      {applicantQueue && loan.type !== 'grant' && (
                                        <span className="px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-300 text-[10px] font-black">
                                          {tr('نوبت', 'الترتيب', 'Rank')} #{toDigits(applicantQueue.queueRank)} •{' '}
                                          {tr('امتیاز', 'النقاط', 'Score')} {toDigits(applicantQueue.score)}
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                      <span className={`font-black ${loan.type === 'grant' ? 'text-emerald-700 dark:text-emerald-300' : 'text-sky-700 dark:text-sky-300'}`}>
                                        {getLoanTypeLabel(loan.type)}
                                      </span>
                                      {loan.guarantorName && loan.type !== 'grant' ? ` • ${tr('ضامن:', 'الضامن:', 'Guarantor:')} ${loan.guarantorName}` : ''}
                                      {loan.purpose ? ` • ${loan.purpose}` : ''}
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => handleApproveLoanRequest(loan)}
                                      className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-[11px] font-black flex items-center gap-1 cursor-pointer"
                                    >
                                      <Check className="w-3.5 h-3.5" />
                                      <span>
                                        {loan.type === 'grant'
                                          ? tr('تایید و پرداخت کمک بلاعوض', 'اعتماد وصرف المنحة', 'Approve & Pay Grant')
                                          : tr('تایید و پرداخت تسهیلات', 'اعتماد وصرف', 'Approve & Disburse')}
                                      </span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const rejectedLoan: CharityLoanRecord = {
                                          ...loan,
                                          status: 'rejected',
                                          updatedAt: new Date().toISOString(),
                                        };
                                        void saveCharityLoanBr(rejectedLoan);
                                        setAuthorizedLoansOverride((prev) =>
                                          prev ? prev.map((l) => (l.id === loan.id ? rejectedLoan : l)) : prev
                                        );
                                      }}
                                      className="px-3 py-1.5 bg-rose-50 text-rose-700 border border-rose-200 rounded-lg text-[11px] font-bold cursor-pointer"
                                    >
                                      {tr('رد درخواست', 'رفض', 'Reject')}
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                        </div>
                      </div>
                    )}

                    {/* Issue New Loan Directly */}
                    <form
                      onSubmit={handleManagerCreateLoan}
                      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3"
                    >
                      <h4 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
                        <Plus className="w-4 h-4 text-sky-600" />
                        <span>{tr('ثبت و اعطای وام، قرض‌الحسنه یا کمک بلاعوض جدید', 'تسجيل وصرف قرض أو منحة جديدة', 'Issue New Loan, Qard al-Hasan, or Grant')}</span>
                      </h4>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                            {tr('وام‌گیرنده از اعضا', 'المستفيد من الأعضاء', 'Member Borrower')}
                          </label>
                          <select
                            value={mgrLoanBorrowerId}
                            onChange={(e) => setMgrLoanBorrowerId(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                          >
                            <option value="">{tr('— ورود نام دستی —', '— إدخال اسم يدوي —', '— Enter Name Manually —')}</option>
                            {charityMembers.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.fullName}
                              </option>
                            ))}
                          </select>
                        </div>

                        {!mgrLoanBorrowerId && (
                          <div className="space-y-1">
                            <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                              {tr('نام وام‌گیرنده *', 'اسم المقترض *', 'Borrower Name *')}
                            </label>
                            <input
                              type="text"
                              required
                              value={mgrLoanBorrowerManual}
                              onChange={(e) => setMgrLoanBorrowerManual(e.target.value)}
                              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                            />
                          </div>
                        )}

                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                            {tr('نوع درخواست / تسهیلات', 'النوع', 'Request Type')}
                          </label>
                          <select
                            value={mgrLoanType}
                            onChange={(e) => setMgrLoanType(e.target.value as CharityLoanType)}
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white font-bold"
                          >
                            <option value="qard_al_hasan">{tr('قرض‌الحسنه (بدون کارمزد)', 'قرض حسن بدون فائدة', 'Qard al-Hasan')}</option>
                            <option value="loan">{tr('وام (تسهیلات بازپرداختی)', 'قرض الصندوق', 'Fund Loan')}</option>
                            <option value="grant">{tr('کمک بلاعوض (بدون بازپرداخت)', 'منحة غير مستردة', 'Non-Refundable Grant')}</option>
                          </select>
                        </div>

                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                            {tr('اصل مبلغ', 'المبلغ', 'Principal')} ({currency}) *
                          </label>
                          <input
                            type="number"
                            dir="ltr"
                            required
                            min={10000}
                            value={mgrLoanPrincipal}
                            onChange={(e) => setMgrLoanPrincipal(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-white"
                          />
                        </div>

                        {mgrLoanType !== 'grant' ? (
                          <>
                            <div className="space-y-1">
                              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                                {tr('تعداد اقساط', 'عدد الأقساط', 'Installments')}
                              </label>
                              <input
                                type="number"
                                dir="ltr"
                                min={1}
                                max={240}
                                value={mgrLoanInstallments}
                                onChange={(e) => setMgrLoanInstallments(e.target.value)}
                                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-white"
                              />
                            </div>

                            <div className="space-y-1">
                              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                                {tr('ضامن / معرف', 'الضامن', 'Guarantor')}
                              </label>
                              <input
                                type="text"
                                value={mgrLoanGuarantor}
                                onChange={(e) => setMgrLoanGuarantor(e.target.value)}
                                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                              />
                            </div>
                          </>
                        ) : (
                          <div className="sm:col-span-2 flex items-center px-3 py-2 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-[11px] font-bold text-emerald-900 dark:text-emerald-200">
                            {tr(
                              'کمک بلاعوض بدون اقساط و ضامن ثبت شده و مستقیماً از حساب خیریه پرداخت می‌شود.',
                              'تُسجّل المنحة بدون أقساط أو ضامن وتُصرف مباشرة من حساب الخيرات.',
                              'Grants are logged without installments or guarantor and disbursed directly from charity funds.'
                            )}
                          </div>
                        )}

                        <div className="sm:col-span-2 space-y-1">
                          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                            {tr('بابت / توضیحات', 'البيان', 'Purpose')}
                          </label>
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={mgrLoanPurpose}
                              onChange={(e) => setMgrLoanPurpose(e.target.value)}
                              className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                            />
                            <button
                              type="submit"
                              disabled={mgrLoanBusy}
                              className={`min-h-[38px] px-4 py-2 text-white rounded-xl text-xs font-black cursor-pointer shrink-0 ${
                                mgrLoanType === 'grant'
                                  ? 'bg-emerald-700 hover:bg-emerald-800'
                                  : 'bg-sky-700 hover:bg-sky-800'
                              }`}
                            >
                              {mgrLoanType === 'grant'
                                ? tr('ثبت و پرداخت کمک بلاعوض', 'صرف منحة بلا عوض', 'Pay Grant')
                                : mgrLoanType === 'loan'
                                ? tr('ثبت و پرداخت وام', 'تسجيل وصرف قرض', 'Issue Loan')
                                : tr('ثبت و پرداخت قرض‌الحسنه', 'تسجيل وصرف قرض حسن', 'Issue Qard al-Hasan')}
                            </button>
                          </div>
                        </div>
                      </div>

                      <div className="rounded-xl border border-sky-200/80 dark:border-sky-900/70 bg-sky-50/50 dark:bg-sky-950/20 px-3 py-2 flex items-center justify-between gap-2">
                        <label className="inline-flex items-center gap-2 text-[11px] font-bold text-slate-800 dark:text-slate-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={mgrLoanConfidential}
                            onChange={(e) => setMgrLoanConfidential(e.target.checked)}
                            className="w-3.5 h-3.5 accent-sky-700"
                          />
                          <span>
                            {tr(
                              'حفظ محرمانگی نام وام‌گیرنده در گزارش عمومی (پیشنهادی برای حفظ آبروی اعضای دریافت‌کننده قرض‌الحسنه)',
                              'حفظ سرية اسم المقترض في التقرير العام (موصى به)',
                              'Mask borrower identity in public ledger & reports (Recommended)'
                            )}
                          </span>
                        </label>
                        <Shield className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400 shrink-0" />
                      </div>
                    </form>

                    {/* Active & Settled Loans Ledger */}
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3 tabular-nums">
                      <h4 className="text-xs font-black text-slate-900 dark:text-white">
                        {tr('فهرست پرونده‌های وام و ثبت وصول اقساط', 'سجل القروض وتحصيل الأقساط', 'Loans Ledger & Installment Collection')}
                      </h4>
                      {loans.length === 0 ? (
                        <p className="text-xs text-slate-500 text-center py-4">
                          {tr('هنوز پرونده تسهیلاتی ثبت نشده است.', 'لا توجد قروض مسجلة بعد.', 'No loans recorded yet.')}
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {loans.map((loan) => {
                            const pct =
                              loan.principalAmount > 0
                                ? Math.min(100, Math.round((loan.paidAmount / loan.principalAmount) * 100))
                                : 0;
                            const sched = generateLoanInstallmentSchedule(
                              loan,
                              settings.monthlyDueDay || 5,
                              language
                            );
                            const isExpanded = expandedLoanScheduleId === loan.id;
                            return (
                              <div
                                key={loan.id}
                                className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5 text-xs"
                              >
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                  <div className="space-y-1 min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="font-black text-slate-900 dark:text-white">{loan.borrowerName}</span>
                                      {loan.isConfidential !== false && (
                                        <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300 inline-flex items-center gap-1">
                                          <Shield className="w-3 h-3 text-emerald-600" />
                                          {tr('محرمانه در عمومی', 'سري بالعام', 'Masked Public')}
                                          {loan.confidentialCaseCode ? ` #${toDigits(loan.confidentialCaseCode)}` : ''}
                                        </span>
                                      )}
                                      <span className={`px-2 py-0.5 rounded text-[10px] font-black ${
                                        loan.type === 'grant'
                                          ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                                          : 'bg-sky-50 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300'
                                      }`}>
                                        {getLoanTypeLabel(loan.type)}
                                      </span>
                                      <span
                                        className={`px-2 py-0.5 rounded text-[10px] font-black ${
                                          loan.status === 'settled'
                                            ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                            : loan.status === 'active'
                                            ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                            : 'bg-slate-100 text-slate-700'
                                        }`}
                                      >
                                        {loan.status === 'settled'
                                          ? loan.type === 'grant'
                                            ? tr('پرداخت‌شده (بلاعوض)', 'تم الصرف (بلا عوض)', 'Paid (Grant)')
                                            : tr('تسویه کامل', 'مسدد بالكامل', 'Settled')
                                          : loan.status === 'active'
                                          ? tr('در حال بازپرداخت', 'جاري السداد', 'Active')
                                          : loan.status === 'requested'
                                          ? tr('در انتظار تایید', 'قيد الانتظار', 'Requested')
                                          : tr('رد شده', 'مرفوض', 'Rejected')}
                                      </span>
                                      {sched.overdueCount > 0 && loan.type !== 'grant' && loan.status === 'active' && (
                                        <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 text-[10px] font-black">
                                          {toDigits(sched.overdueCount)} {tr('قسط معوق', 'قسط متأخر', 'overdue')}
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[11px] text-slate-600 dark:text-slate-400">
                                      {loan.type === 'grant' ? (
                                        <>
                                          {tr('مبلغ کمک بلاعوض:', 'مبلغ المنحة:', 'Grant Amount:')} {formatAmount(loan.principalAmount, currency)}
                                          {loan.purpose ? ` • ${loan.purpose}` : ''}
                                        </>
                                      ) : (
                                        <>
                                          {tr('اصل:', 'الأصل:', 'Principal:')} {formatAmount(loan.principalAmount, currency)} •{' '}
                                          {tr('پرداخت‌شده:', 'المسدد:', 'Paid:')} {formatAmount(loan.paidAmount, currency)} ({toDigits(pct)}%) •{' '}
                                          {tr('مبلغ هر قسط:', 'القسط:', 'Installment:')} {formatAmount(loan.monthlyInstallmentAmount, currency)}
                                        </>
                                      )}
                                    </div>
                                  </div>

                                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                    {loan.type !== 'grant' && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setExpandedLoanScheduleId(isExpanded ? null : loan.id)
                                        }
                                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-bold cursor-pointer flex items-center gap-1"
                                      >
                                        <Calendar className="w-3.5 h-3.5" />
                                        <span>{tr('جدول اقساط', 'جدول الأقساط', 'Schedule')}</span>
                                      </button>
                                    )}
                                    {loan.status !== 'rejected' && loan.type !== 'grant' && (
                                      <button
                                        type="button"
                                        disabled={contractPdfBusyId === loan.id}
                                        onClick={() => void handleExportLoanContract(loan)}
                                        className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-700 text-white text-[11px] font-black cursor-pointer flex items-center gap-1"
                                      >
                                        {contractPdfBusyId === loan.id ? (
                                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                        ) : (
                                          <Printer className="w-3.5 h-3.5" />
                                        )}
                                        <span>{tr('چاپ قرارداد PDF', 'طباعة العقد PDF', 'Contract PDF')}</span>
                                      </button>
                                    )}
                                    {loan.type !== 'grant' && loan.status === 'active' && (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => void handleRecordLoanInstallment(loan)}
                                          className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-[11px] font-black cursor-pointer flex items-center gap-1"
                                        >
                                          <CheckCircle2 className="w-3.5 h-3.5" />
                                          <span>{tr('ثبت وصول ۱ قسط', 'تحصيل قسط', 'Collect 1 Installment')}</span>
                                        </button>
                                        {customInstallmentLoanId === loan.id ? (
                                          <div className="inline-flex items-center gap-1">
                                            <input
                                              type="number"
                                              dir="ltr"
                                              min={1}
                                              value={customInstallmentAmount}
                                              onChange={(e) => setCustomInstallmentAmount(e.target.value)}
                                              placeholder={String(loan.principalAmount - loan.paidAmount)}
                                              className="w-24 px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-[11px] font-mono"
                                            />
                                            <button
                                              type="button"
                                              onClick={() =>
                                                void handleRecordLoanInstallment(loan, Number(customInstallmentAmount) || 0)
                                              }
                                              className="px-2 py-1 bg-sky-700 text-white rounded text-[10px] font-black cursor-pointer"
                                            >
                                              {tr('ثبت', 'حفظ', 'Save')}
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => {
                                                setCustomInstallmentLoanId(null);
                                                setCustomInstallmentAmount('');
                                              }}
                                              className="px-2 py-1 bg-slate-200 dark:bg-slate-700 rounded text-[10px] cursor-pointer"
                                            >
                                              {tr('لغو', 'إلغاء', 'Cancel')}
                                            </button>
                                          </div>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setCustomInstallmentLoanId(loan.id);
                                              setCustomInstallmentAmount(
                                                String(Math.max(0, loan.principalAmount - loan.paidAmount))
                                              );
                                            }}
                                            className="px-2.5 py-1.5 rounded-lg border border-sky-200 dark:border-sky-800 text-sky-800 dark:text-sky-300 text-[11px] font-bold cursor-pointer hover:bg-sky-50 dark:hover:bg-sky-950/40"
                                          >
                                            {tr('مبلغ دلخواه / تسویه', 'مبلغ مخصص', 'Custom / Settle')}
                                          </button>
                                        )}
                                      </>
                                    )}
                                    {confirmDeleteLoanId === loan.id ? (
                                      <div className="inline-flex items-center gap-1">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            void deleteCharityLoanBr(loan.id);
                                            setAuthorizedLoansOverride((prev) =>
                                              prev ? prev.filter((l) => l.id !== loan.id) : prev
                                            );
                                            setConfirmDeleteLoanId(null);
                                          }}
                                          className="px-2 py-1 bg-rose-600 text-white rounded text-[10px] font-black cursor-pointer"
                                        >
                                          {tr('حذف', 'حذف', 'Delete')}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setConfirmDeleteLoanId(null)}
                                          className="px-2 py-1 bg-slate-200 dark:bg-slate-700 rounded text-[10px] cursor-pointer"
                                        >
                                          {tr('لغو', 'إلغاء', 'Cancel')}
                                        </button>
                                      </div>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteLoanId(loan.id)}
                                        className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </div>

                                {isExpanded && (
                                  <div className="overflow-x-auto bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 p-2.5">
                                    <table className="w-full text-[11px] border-collapse">
                                      <thead>
                                        <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 font-bold">
                                          <th className="py-1 px-1.5 text-start">#</th>
                                          <th className="py-1 px-1.5 text-start">{tr('تاریخ سررسید', 'الاستحقاق', 'Due Date')}</th>
                                          <th className="py-1 px-1.5 text-start">{tr('مبلغ قسط', 'المبلغ', 'Amount')}</th>
                                          <th className="py-1 px-1.5 text-start">{tr('وصول‌شده', 'المدفوع', 'Paid')}</th>
                                          <th className="py-1 px-1.5 text-start">{tr('وضعیت', 'الحالة', 'Status')}</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                                        {sched.items.map((item) => (
                                          <tr key={item.installmentNumber}>
                                            <td className="py-1 px-1.5 font-bold">{toDigits(item.installmentNumber)}</td>
                                            <td className="py-1 px-1.5">{item.dueDateStr}</td>
                                            <td className="py-1 px-1.5 font-bold">{formatAmount(item.amountDue)}</td>
                                            <td className="py-1 px-1.5">{formatAmount(item.paidAllocated)}</td>
                                            <td className="py-1 px-1.5 font-black">
                                              <span
                                                className={
                                                  item.status === 'paid'
                                                    ? 'text-emerald-700 dark:text-emerald-400'
                                                    : item.status === 'overdue'
                                                    ? 'text-rose-700 dark:text-rose-400'
                                                    : item.status === 'due_soon'
                                                    ? 'text-amber-700 dark:text-amber-400'
                                                    : 'text-slate-500'
                                                }
                                              >
                                                {item.status === 'paid'
                                                  ? tr('پرداخت‌شده', 'مدفوع', 'Paid')
                                                  : item.status === 'overdue'
                                                  ? `${tr('معوق', 'متأخر', 'Overdue')} (${toDigits(item.daysOverdue)} ${tr('روز', 'يوم', 'd')})`
                                                  : item.status === 'due_soon'
                                                  ? tr('سررسید نزدیک', 'قريب الاستحقاق', 'Due Soon')
                                                  : tr('آتی', 'قادم', 'Upcoming')}
                                              </span>
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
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

                {/* Manager SubTab 3: Charity Fund Members */}
                {managerSubTab === 'members' && (
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                      <h4 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">
                        {tr('فهرست اعضای صندوق', 'قائمة أعضاء الصندوق', 'Charity Fund Members')} ({toDigits(filteredCharityMembers.length)})
                      </h4>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setManagerSubTab('credentials')}
                          className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/60 dark:hover:bg-amber-950 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-[11px] font-black flex items-center gap-1.5 cursor-pointer"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          <span>{tr('دفترچه یوزر و پسورد اعضا', 'سجل أسماء المستخدمين وكلمات المرور', 'Member Credentials Vault')}</span>
                        </button>
                        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-[11px] font-bold">
                          {(
                            [
                              ['all', tr('همه', 'الكل', 'All')],
                              ['paid', tr('پرداخت‌کننده حق عضویت', 'مسددو الاشتراك', 'Dues Paid')],
                              ['unpaid', tr('در انتظار پرداخت', 'بانتظار السداد', 'Dues Pending')],
                            ] as const
                          ).map(([fKey, fLabel]) => (
                            <button
                              key={fKey}
                              type="button"
                              onClick={() => setMemberDuesFilter(fKey)}
                              className={`px-2.5 py-1 rounded-lg cursor-pointer transition-colors ${
                                memberDuesFilter === fKey
                                  ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 shadow-2xs font-black'
                                  : 'text-slate-600 dark:text-slate-400'
                              }`}
                            >
                              {fLabel}
                            </button>
                          ))}
                        </div>
                        <input
                          type="text"
                          value={memberSearchQuery}
                          onChange={(e) => setMemberSearchQuery(e.target.value)}
                          placeholder={tr('جستجوی نام یا نام کاربری...', 'بحث بالاسم أو اسم المستخدم...', 'Search members...')}
                          className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs w-full sm:w-56"
                        />
                      </div>
                    </div>

                    {resetPassFeedback && (
                      <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-emerald-800 dark:text-emerald-200">
                        {resetPassFeedback}
                      </div>
                    )}

                    {filteredCharityMembers.length === 0 ? (
                      <p className="text-xs text-slate-500 text-center py-6">
                        {tr('عضوی با این مشخصات یافت نشد.', 'لا يوجد أعضاء مطابقون.', 'No members found.')}
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {filteredCharityMembers.map((mem) => {
                          const memStats = memberPaymentStatsMap.get(mem.id);
                          return (
                          <div
                            key={mem.id}
                            className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col gap-2 text-xs"
                          >
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <div>
                                <div className="font-black text-slate-900 dark:text-white flex items-center gap-2">
                                  <span>{mem.fullName}</span>
                                  <span className="font-mono text-[11px] text-slate-500" dir="ltr">@{mem.username}</span>
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                                  {tr('حق عضویت سالانه (تا ۱۲ قسط)', 'اشتراك سنوي (حتى ١٢ قسطاً)', 'Annual Dues (up to 12 inst.)')}
                                  {mem.phone ? ` • ${mem.phone}` : ''}
                                  {' • '}
                                  <span className={mem.status === 'active' ? 'text-emerald-700 font-bold' : 'text-rose-600 font-bold'}>
                                    {mem.status === 'active' ? tr('فعال', 'نشط', 'Active') : tr('تعلیق', 'معلّق', 'Suspended')}
                                  </span>
                                  {mem.status === 'active' && (
                                    <>
                                      {' • '}
                                      <span
                                        className={
                                          summary.paidMembershipMemberIds.has(mem.id)
                                            ? 'text-emerald-700 dark:text-emerald-400 font-bold'
                                            : summary.partialMembershipMemberIds.has(mem.id)
                                            ? 'text-sky-700 dark:text-sky-400 font-bold'
                                            : 'text-amber-700 dark:text-amber-400 font-bold'
                                        }
                                      >
                                        {summary.paidMembershipMemberIds.has(mem.id)
                                          ? tr('تسویه‌شده (سالانه)', 'مسدد بالكامل (سنوي)', 'Annual Dues Settled')
                                          : summary.partialMembershipMemberIds.has(mem.id)
                                          ? tr('در حال پرداخت اقساطی', 'جاري السداد بالأقساط', 'Paying in Installments')
                                          : tr('در انتظار پرداخت حق عضویت', 'بانتظار سداد الاشتراك', 'Dues Pending')}
                                      </span>
                                    </>
                                  )}
                                  {memStats && (memStats.dues > 0 || memStats.donations > 0) && (
                                    <span className="text-slate-600 dark:text-slate-300">
                                      {' • '}
                                      {tr('حق عضویت:', 'الاشتراك:', 'Dues:')} {formatAmount(memStats.dues, currency)}
                                      {memStats.donations > 0
                                        ? ` • ${tr('کمک خیریه:', 'تبرع:', 'Donations:')} ${formatAmount(memStats.donations, currency)}`
                                        : ''}
                                    </span>
                                  )}
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    saveCharityMemberBr({
                                      ...mem,
                                      status: mem.status === 'active' ? 'suspended' : 'active',
                                      updatedAt: new Date().toISOString(),
                                    })
                                  }
                                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-bold cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800"
                                >
                                  {mem.status === 'active' ? tr('تعلیق', 'تعليق', 'Suspend') : tr('فعال‌سازی', 'تفعيل', 'Activate')}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setResetPassTargetId(resetPassTargetId === mem.id ? null : mem.id);
                                    setResetPassNewVal('');
                                  }}
                                  className="px-2.5 py-1.5 rounded-lg border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-[11px] font-bold cursor-pointer flex items-center gap-1"
                                >
                                  <KeyRound className="w-3 h-3" />
                                  <span>{tr('تغییر رمز', 'تعيين رمز', 'Reset Password')}</span>
                                </button>
                                {confirmDeleteMemberId === mem.id ? (
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        void deleteCharityMemberBr(mem.id);
                                        setConfirmDeleteMemberId(null);
                                      }}
                                      className="px-2 py-1 bg-rose-600 text-white rounded text-[10px] font-black cursor-pointer"
                                    >
                                      {tr('حذف قطعی', 'تأكيد الحذف', 'Confirm')}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteMemberId(null)}
                                      className="px-2 py-1 bg-slate-200 dark:bg-slate-700 rounded text-[10px] cursor-pointer"
                                    >
                                      {tr('لغو', 'إلغاء', 'Cancel')}
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteMemberId(mem.id)}
                                    className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>

                            {resetPassTargetId === mem.id && (
                              <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                                <input
                                  type="password"
                                  name="charity_member_reset_secret"
                                  dir="ltr"
                                  autoComplete="new-password"
                                  data-lpignore="true"
                                  data-1p-ignore="true"
                                  data-form-type="other"
                                  value={resetPassNewVal}
                                  onChange={(e) => setResetPassNewVal(e.target.value)}
                                  placeholder={tr('رمز عبور جدید عضو...', 'كلمة المرور الجديدة...', 'New password...')}
                                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleManagerResetMemberPassword(mem.id)}
                                  className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-[11px] font-black cursor-pointer"
                                >
                                  {tr('ذخیره رمز جدید', 'حفظ الرمز', 'Save Password')}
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

                {/* Manager SubTab 3.2: Member Login Credentials Recovery & Issuance Vault (Manager Only) */}
                {managerSubTab === 'credentials' && (
                  <div className="bg-white dark:bg-slate-900 border border-amber-200/80 dark:border-amber-900/70 rounded-2xl p-4 sm:p-5 space-y-4" id="charity-mgr-credentials-vault">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                      <div className="space-y-1">
                        <h4 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                          <KeyRound className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                          <span>
                            {tr(
                              'دفترچه محرمانه یوزر و پسورد اعضا (بازیابی فراموشی رمز)',
                              'سجل أسماء المستخدمين وكلمات المرور السري (لاستعادة الدخول)',
                              'Manager-Only Member Credentials Vault & Recovery'
                            )}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] font-black text-slate-700 dark:text-slate-300 tabular-nums">
                            {toDigits(filteredCredentialEntries.length)}
                          </span>
                        </h4>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                          {tr(
                            'رمز عبور اعضای صندوق به صورت رمزنگاری‌شده نگهداری می‌شود و فقط در پنل مدیر قابل مشاهده و کپی است تا در صورت فراموشی، مستقیماً به عضو تحویل شود.',
                            'يتم حفظ كلمات مرور الأعضاء بشكل مشفر ولا تظهر إلا لمدير الصندوق لتسليمها للعضو عند النسيان.',
                            'Member credentials are encrypted at rest and decrypted strictly for Fund Manager recovery.'
                          )}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={credSearchQuery}
                          onChange={(e) => setCredSearchQuery(e.target.value)}
                          placeholder={tr('جستجوی نام، نام کاربری یا موبایل...', 'بحث بالاسم أو المستخدم...', 'Search member...')}
                          className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs w-full sm:w-56"
                        />
                        <button
                          type="button"
                          onClick={() => setShowAddCredMemberForm((v) => !v)}
                          className="px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          <span>{tr('ایجاد عضو و صدور یوزر/پسورد', 'إضافة عضو جديد', 'Create Member & Password')}</span>
                        </button>
                      </div>
                    </div>

                    {credFeedback && (
                      <div
                        className={`p-3 rounded-xl border text-xs font-bold ${
                          credFeedback.type === 'ok'
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                            : 'bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                        }`}
                      >
                        {credFeedback.msg}
                      </div>
                    )}

                    {showAddCredMemberForm && (
                      <form
                        onSubmit={handleManagerCreateMemberWithCredentials}
                        className="p-3.5 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs"
                      >
                        <input
                          type="text"
                          required
                          value={mgrNewName}
                          onChange={(e) => setMgrNewName(e.target.value)}
                          placeholder={tr('نام و نام خانوادگی *', 'الاسم الكامل *', 'Full Name *')}
                          className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                        />
                        <input
                          type="text"
                          dir="ltr"
                          required
                          value={mgrNewUsername}
                          onChange={(e) => setMgrNewUsername(e.target.value)}
                          placeholder={tr('نام کاربری (انگلیسی) *', 'اسم المستخدم *', 'Username *')}
                          className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                        />
                        <div className="flex items-center gap-1">
                          <input
                            type="text"
                            dir="ltr"
                            value={mgrNewPassword}
                            onChange={(e) => setMgrNewPassword(e.target.value)}
                            placeholder={tr('رمز عبور (یا خودکار)', 'كلمة المرور', 'Password (or auto)')}
                            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono"
                          />
                          <button
                            type="button"
                            onClick={() => setMgrNewPassword(generateEasyMemorablePassword())}
                            title={tr('ساخت رمز خودکار', 'توليد رمز تلقائي', 'Generate password')}
                            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 cursor-pointer"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <input
                          type="tel"
                          dir="ltr"
                          value={mgrNewPhone}
                          onChange={(e) => setMgrNewPhone(e.target.value)}
                          placeholder={tr('شماره موبایل', 'رقم الهاتف', 'Phone')}
                          className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                        />
                        <div className="px-3 py-2 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-[11px] font-bold text-emerald-900 dark:text-emerald-200 flex items-center">
                          {tr('حق عضویت سالانه (یکجا یا تا ۱۲ قسط)', 'اشتراك سنوي (حتى ١٢ قسطاً)', 'Annual Dues (up to 12 inst.)')}
                        </div>
                        <button
                          type="submit"
                          disabled={mgrNewBusy}
                          className="px-3 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-black flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          {mgrNewBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserPlus className="w-3.5 h-3.5" />}
                          <span>{tr('ثبت و ذخیره رمز', 'حفظ العضو', 'Save Member')}</span>
                        </button>
                      </form>
                    )}

                    {filteredCredentialEntries.length === 0 ? (
                      <p className="text-xs text-slate-500 text-center py-6">
                        {tr('عضوی با این مشخصات یافت نشد.', 'لا يوجد أعضاء مطابقون.', 'No members found.')}
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {filteredCredentialEntries.map((entry) => {
                          const isRevealed = revealedCredIds.has(entry.id);
                          const hasPass = Boolean(entry.recoveredPassword);
                          const draftPass = credDraftPasswords[entry.id] ?? '';
                          const handoverText = hasPass
                            ? tr(
                                `سلام ${entry.fullName} عزیز\nاطلاعات ورود شما به پنل ${settings.fundName && settings.fundName !== 'صندوق خیریه و قرض‌الحسنه خاندان صدیقی کاریان' ? settings.fundName : 'صندوق خیریه و قرض‌الحسنه خاندان صدیقی'}:\nنام کاربری: ${entry.username}\nرمز عبور: ${entry.recoveredPassword}`,
                                `مرحباً ${entry.fullName}\nبيانات دخولك إلى ${settings.fundName || 'صندوق الخيرات والقرض الحسن'}:\nاسم المستخدم: ${entry.username}\nكلمة المرور: ${entry.recoveredPassword}`,
                                `Hello ${entry.fullName},\nYour credentials for ${settings.fundName || 'Charity Fund'}:\nUsername: ${entry.username}\nPassword: ${entry.recoveredPassword}`
                              )
                            : '';

                          return (
                            <div
                              key={entry.id}
                              className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 flex flex-col gap-3 text-xs"
                            >
                              <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
                                <div className="space-y-1">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-black text-slate-900 dark:text-white text-sm">
                                      {entry.fullName}
                                    </span>
                                    <span
                                      className={`px-2 py-0.5 rounded text-[10px] font-black ${
                                        entry.status === 'active'
                                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                          : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                                      }`}
                                    >
                                      {entry.status === 'active' ? tr('فعال', 'نشط', 'Active') : tr('تعلیق', 'معلّق', 'Suspended')}
                                    </span>
                                    {entry.phone && (
                                      <span className="text-[11px] text-slate-500 font-mono" dir="ltr">
                                        {entry.phone}
                                      </span>
                                    )}
                                  </div>

                                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                                    {/* Username Box */}
                                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                                      <span className="text-[10px] text-slate-500 font-bold">
                                        {tr('نام کاربری:', 'المستخدم:', 'User:')}
                                      </span>
                                      <span className="font-mono font-black text-slate-900 dark:text-white" dir="ltr">
                                        {entry.username}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => void handleCopyCredentialField(entry.username, `u_${entry.id}`)}
                                        className="text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-400 cursor-pointer"
                                        title={tr('کپی نام کاربری', 'نسخ اسم المستخدم', 'Copy username')}
                                      >
                                        {copiedCredKey === `u_${entry.id}` ? (
                                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                                        ) : (
                                          <Copy className="w-3.5 h-3.5" />
                                        )}
                                      </button>
                                    </div>

                                    {/* Stored Password Box */}
                                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800/70">
                                      <span className="text-[10px] text-slate-500 font-bold">
                                        {tr('رمز عبور:', 'كلمة المرور:', 'Pass:')}
                                      </span>
                                      {hasPass ? (
                                        <>
                                          <span
                                            className="font-mono font-black text-amber-800 dark:text-amber-300 tracking-wide"
                                            dir="ltr"
                                          >
                                            {isRevealed ? entry.recoveredPassword : '••••••••'}
                                          </span>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setRevealedCredIds((prev) => {
                                                const next = new Set(prev);
                                                if (next.has(entry.id)) next.delete(entry.id);
                                                else next.add(entry.id);
                                                return next;
                                              })
                                            }
                                            className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                                            title={isRevealed ? tr('مخفی کردن رمز', 'إخفاء', 'Hide') : tr('نمایش رمز', 'إظهار', 'Show')}
                                          >
                                            {isRevealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              void handleCopyCredentialField(
                                                entry.recoveredPassword || '',
                                                `p_${entry.id}`
                                              )
                                            }
                                            className="text-slate-400 hover:text-emerald-700 dark:hover:text-emerald-400 cursor-pointer"
                                            title={tr('کپی رمز عبور', 'نسخ كلمة المرور', 'Copy password')}
                                          >
                                            {copiedCredKey === `p_${entry.id}` ? (
                                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                                            ) : (
                                              <Copy className="w-3.5 h-3.5" />
                                            )}
                                          </button>
                                        </>
                                      ) : (
                                        <span className="text-[11px] font-bold text-slate-400">
                                          {tr(
                                            'ثبت‌شده قبل از این بروزرسانی (یک رمز جدید صادر کنید)',
                                            'عضو قديم (قم بإصدار رمز جديد)',
                                            'Legacy member (issue a new password)'
                                          )}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>

                                {/* Handover Actions */}
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {hasPass && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void handleCopyCredentialField(handoverText, `full_${entry.id}`)
                                        }
                                        className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600 text-white text-[11px] font-black flex items-center gap-1 cursor-pointer"
                                      >
                                        {copiedCredKey === `full_${entry.id}` ? (
                                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                                        ) : (
                                          <Copy className="w-3.5 h-3.5" />
                                        )}
                                        <span>
                                          {copiedCredKey === `full_${entry.id}`
                                            ? tr('کپی شد!', 'تم النسخ!', 'Copied!')
                                            : tr('کپی یوزر و پسورد برای عضو', 'نسخ بيانات الدخول', 'Copy Credentials')}
                                        </span>
                                      </button>
                                      {entry.phone && (
                                        <>
                                          <a
                                            href={buildWhatsAppReminderUrl(entry.phone, handoverText)}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black flex items-center gap-1"
                                          >
                                            <MessageCircle className="w-3.5 h-3.5" />
                                            <span>{tr('واتساپ', 'واتساب', 'WhatsApp')}</span>
                                          </a>
                                          <a
                                            href={buildSmsReminderUrl(entry.phone, handoverText)}
                                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-[11px] font-bold flex items-center gap-1"
                                          >
                                            <Send className="w-3.5 h-3.5" />
                                            <span>{tr('پیامک', 'رسالة', 'SMS')}</span>
                                          </a>
                                        </>
                                      )}
                                    </>
                                  )}
                                  <button
                                    type="button"
                                    disabled={credSavingId === entry.id}
                                    onClick={() =>
                                      void handleManagerResetMemberPassword(
                                        entry.id,
                                        generateEasyMemorablePassword()
                                      )
                                    }
                                    className="px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-[11px] font-black flex items-center gap-1 cursor-pointer"
                                  >
                                    {credSavingId === entry.id ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                      <RefreshCw className="w-3.5 h-3.5" />
                                    )}
                                    <span>{tr('صدور فوری رمز جدید', 'إصدار رمز تلقائي', 'Issue Instant Password')}</span>
                                  </button>
                                </div>
                              </div>

                              {/* Inline Custom Password Setter */}
                              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                                <span className="text-[11px] font-bold text-slate-500">
                                  {tr('یا تنظیم رمز دلخواه:', 'أو تعيين كلمة مرور مخصصة:', 'Or set custom password:')}
                                </span>
                                <input
                                  type="text"
                                  dir="ltr"
                                  value={draftPass}
                                  onChange={(e) =>
                                    setCredDraftPasswords((prev) => ({
                                      ...prev,
                                      [entry.id]: e.target.value,
                                    }))
                                  }
                                  placeholder={tr('رمز دلخواه (حداقل ۴ کاراکتر)...', 'كلمة مرور جديدة...', 'Custom password (min 4 chars)...')}
                                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono w-48"
                                />
                                <button
                                  type="button"
                                  disabled={credSavingId === entry.id || draftPass.trim().length < 4}
                                  onClick={() => void handleManagerResetMemberPassword(entry.id, draftPass)}
                                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 disabled:opacity-40 dark:bg-slate-700 text-white text-[11px] font-black cursor-pointer"
                                >
                                  {tr('ثبت و ذخیره در دفترچه', 'حفظ في السجل', 'Save Custom Password')}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* Manager SubTab 3.5: Jalali Annual Closing & Separated Monthly Dues vs Loan Ledgers */}
                {managerSubTab === 'reports' && (
                  <div className="space-y-4 tabular-nums">
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                        <h4 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                          <Calendar className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                          <span>
                            {tr(
                              'بستن حساب سال شمسی و ترازنامه ماه‌به‌ماه صندوق و اعضا',
                              'إغلاق السنة المالية والميزانية الشهرية للصندوق والأعضاء',
                              'Jalali Annual Closing & Monthly Member Ledgers'
                            )}
                          </span>
                        </h4>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-slate-500">
                            {tr('انتخاب سال مالی:', 'اختر السنة:', 'Jalali Year:')}
                          </span>
                          <select
                            value={annualStatement.selectedYear}
                            onChange={(e) => setSelectedReportYear(Number(e.target.value))}
                            className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-black text-slate-900 dark:text-white"
                            id="select-charity-mgr-report-year"
                          >
                            {annualStatement.availableYears.map((yr) => (
                              <option key={yr} value={yr}>
                                {toDigits(yr)}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {/* Opening & Closing Segregated Balances Cards */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
                          <div className="text-[11px] font-bold text-slate-500">
                            {tr('مانده انتقالی ابتدای سال', 'الرصيد الافتتاحي للعام', 'Opening Balance')}
                          </div>
                          <div className="text-base font-black text-slate-900 dark:text-white">
                            {formatAmount(annualStatement.openingTotalBalance, currency)}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {tr('قرض‌الحسنه:', 'قرض:', 'Qard:')} {formatAmount(annualStatement.openingQardBalance)} |{' '}
                            {tr('زکات:', 'زكاة:', 'Zakat:')} {formatAmount(annualStatement.openingZakatBalance)}
                          </div>
                        </div>

                        <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-1">
                          <div className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                            {tr('عملکرد سال (ورودی / خروجی)', 'حركة العام (الوارد / المنصرف)', 'Year Inflow / Outflow')}
                          </div>
                          <div className="text-sm font-black text-emerald-800 dark:text-emerald-200">
                            +{formatAmount(annualStatement.yearTotalInflow, currency)}
                          </div>
                          <div className="text-xs font-bold text-rose-700 dark:text-rose-400">
                            -{formatAmount(annualStatement.yearTotalOutflow, currency)}
                          </div>
                        </div>

                        <div className="p-3.5 rounded-xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 space-y-1">
                          <div className="text-[11px] font-bold text-sky-800 dark:text-sky-300">
                            {tr('مانده اختتامیه حساب قرض‌الحسنه', 'إغلاق حساب القرض الحسن', 'Closing Qard Balance')}
                          </div>
                          <div className="text-base font-black text-sky-900 dark:text-sky-200">
                            {formatAmount(annualStatement.closingQardBalance, currency)}
                          </div>
                        </div>

                        <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 space-y-1">
                          <div className="text-[11px] font-bold text-amber-800 dark:text-amber-300">
                            {tr('مانده اختتامیه حساب زکات و خیرات', 'إغلاق حساب الزكاة والخيرات', 'Closing Zakat Balance')}
                          </div>
                          <div className="text-base font-black text-amber-900 dark:text-amber-200">
                            {formatAmount(annualStatement.closingZakatBalance, currency)}
                          </div>
                        </div>
                      </div>

                      {/* 12-Month Breakdown */}
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs border-collapse">
                          <thead>
                            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 font-black">
                              <th className="py-2 px-2 text-start">{tr('ماه شمسی', 'الشهر', 'Month')}</th>
                              <th className="py-2 px-2 text-start">{tr('حق عضویت', 'الاشتراكات', 'Dues')}</th>
                              <th className="py-2 px-2 text-start">{tr('زکات و خیرات', 'الزكاة', 'Zakat')}</th>
                              <th className="py-2 px-2 text-start">{tr('وصول اقساط', 'تحصيل الأقساط', 'Repayments')}</th>
                              <th className="py-2 px-2 text-start">{tr('وام اعطایی', 'القروض', 'Loans Out')}</th>
                              <th className="py-2 px-2 text-start">{tr('اکرام و هزینه', 'المنح والمصاريف', 'Grants/Exp')}</th>
                              <th className="py-2 px-2 text-start">{tr('خالص ماه', 'الصافي', 'Net Delta')}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {annualStatement.monthlyRows.map((mr) => {
                              const mName =
                                JALALI_MONTH_NAMES[language]?.[mr.monthIndex - 1] ||
                                JALALI_MONTH_NAMES.fa[mr.monthIndex - 1];
                              return (
                                <tr key={mr.monthIndex} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                                  <td className="py-1.5 px-2 font-black text-slate-900 dark:text-white">{mName}</td>
                                  <td className="py-1.5 px-2 text-emerald-700 dark:text-emerald-400">
                                    {mr.duesInflow > 0 ? formatAmount(mr.duesInflow) : '—'}
                                  </td>
                                  <td className="py-1.5 px-2 text-amber-700 dark:text-amber-400">
                                    {mr.zakatInflow > 0 ? formatAmount(mr.zakatInflow) : '—'}
                                  </td>
                                  <td className="py-1.5 px-2 text-indigo-700 dark:text-indigo-400">
                                    {mr.repaymentsInflow > 0 ? formatAmount(mr.repaymentsInflow) : '—'}
                                  </td>
                                  <td className="py-1.5 px-2 text-sky-700 dark:text-sky-400">
                                    {mr.loansOutflow > 0 ? formatAmount(mr.loansOutflow) : '—'}
                                  </td>
                                  <td className="py-1.5 px-2 text-rose-700 dark:text-rose-400">
                                    {mr.grantsAndExpensesOutflow > 0 ? formatAmount(mr.grantsAndExpensesOutflow) : '—'}
                                  </td>
                                  <td
                                    className={`py-1.5 px-2 font-black ${
                                      mr.netMonthlyDelta > 0
                                        ? 'text-emerald-700 dark:text-emerald-400'
                                        : mr.netMonthlyDelta < 0
                                        ? 'text-rose-700 dark:text-rose-400'
                                        : 'text-slate-400'
                                    }`}
                                  >
                                    {mr.netMonthlyDelta === 0
                                      ? '—'
                                      : `${mr.netMonthlyDelta > 0 ? '+' : '-'}${formatAmount(
                                          Math.abs(mr.netMonthlyDelta)
                                        )}`}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* TABLE 1: Purely Membership Dues Debit / Credit Matrix (Month-by-Month) */}
                    <div
                      className="bg-white dark:bg-slate-900 border border-emerald-200/80 dark:border-emerald-900/70 rounded-2xl p-4 sm:p-5 space-y-3"
                      id="charity-mgr-dues-monthly-ledger"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h4 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                            <Wallet className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                            <span>
                              {tr(
                                '۱) وضعیت پرداختی و مانده حق عضویت هر عضو',
                                '١) جدول مدفوعات ومتبقي الاشتراكات للأعضاء',
                                '1) Membership Dues Payments & Remaining Balance Matrix'
                              )}
                            </span>
                          </h4>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {tr(
                              `حق عضویت سالانه هر عضو ${formatAmount(summary.annualQuotaTarget, currency)} است و می‌توان آن را یکجا یا در حداکثر ۱۲ قسط پرداخت کرد (کمک‌های خیر و زکات در بخش جداگانه ثبت می‌شوند).`,
                              `الاشتراك السنوي لكل عضو ${formatAmount(summary.annualQuotaTarget, currency)} ويمكن سداده دفعة واحدة أو حتى ١٢ قسطاً.`,
                              `Annual membership dues are ${formatAmount(summary.annualQuotaTarget, currency)}, payable in full or in up to 12 installments.`
                            )}
                          </p>
                        </div>
                        <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-[11px] font-black">
                          {tr('جمع حق عضویت سال:', 'إجمالي الاشتراكات:', 'Year Dues Paid:')}{' '}
                          {formatAmount(
                            annualStatement.memberRows.reduce((s, r) => s + r.totalDuesPaidInYear, 0),
                            currency
                          )}
                        </span>
                      </div>

                      {annualStatement.memberRows.length === 0 ? (
                        <p className="text-xs text-slate-500 py-4 text-center">
                          {tr('هنوز عضوی ثبت نشده است.', 'لا يوجد أعضاء بعد.', 'No members registered yet.')}
                        </p>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-[11px] border-collapse">
                            <thead>
                              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 font-black">
                                <th className="py-2 px-2 text-start whitespace-nowrap">{tr('نام عضو', 'الاسم', 'Member')}</th>
                                <th className="py-2 px-1.5 text-center whitespace-nowrap">{tr('وضعیت / اقساط', 'الحالة / الأقساط', 'Status / Inst.')}</th>
                                {JALALI_MONTH_NAMES[language].map((mName, idx) => (
                                  <th key={idx} className="py-2 px-1.5 text-center whitespace-nowrap">
                                    {mName}
                                  </th>
                                ))}
                                <th className="py-2 px-2 text-start whitespace-nowrap">{tr('جمع پرداختی سال', 'جمع المدفوع في العام', 'Total Paid (Year)')}</th>
                                <th className="py-2 px-2 text-start whitespace-nowrap">{tr('مانده حق عضویت', 'متبقي الاشتراك', 'Remaining Dues')}</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                              {annualStatement.memberRows.map((row) => (
                                <tr key={row.member.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                                  <td className="py-2 px-2 font-black text-slate-900 dark:text-white whitespace-nowrap">
                                    {row.member.fullName}
                                  </td>
                                  <td className="py-2 px-1.5 text-center text-[10px] whitespace-nowrap">
                                    {row.hasReachedAnnualQuota ? (
                                      <span className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-black">
                                        {tr('تسویه‌شده', 'مسدد', 'Settled')}
                                      </span>
                                    ) : row.installmentsPaidCount > 0 ? (
                                      <span className="text-sky-700 dark:text-sky-300 font-bold">
                                        {tr(`اقساطی (${toDigits(row.installmentsPaidCount)} از ۱۲)`, `أقساط (${toDigits(row.installmentsPaidCount)}/١٢)`, `${row.installmentsPaidCount}/12`)}
                                      </span>
                                    ) : (
                                      <span className="text-slate-500">
                                        {tr('سالانه', 'سنوي', 'Annual')}
                                      </span>
                                    )}
                                  </td>
                                  {row.monthlyDuesPaid.map((val, mIdx) => {
                                    const exp = row.hasReachedAnnualQuota ? 0 : row.monthlyDuesExpected[mIdx] || 0;
                                    const unpaidDue = val === 0 && exp > 0;
                                    return (
                                      <td key={mIdx} className="py-2 px-1.5 text-center whitespace-nowrap">
                                        {val > 0 ? (
                                          <span
                                            className="inline-block px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-bold text-[10px]"
                                            title={formatAmount(val, currency)}
                                          >
                                            {formatAmount(val)}
                                          </span>
                                        ) : unpaidDue ? (
                                          <span
                                            className="inline-block w-2 h-2 rounded-full bg-amber-400"
                                            title={`${tr('مبلغ پیشنهادی قسط ماهانه:', 'القسط الشهري المقترح:', 'Suggested monthly installment:')} ${formatAmount(exp, currency)}`}
                                          />
                                        ) : (
                                          <span className="text-slate-300 dark:text-slate-700">·</span>
                                        )}
                                      </td>
                                    );
                                  })}
                                  <td className="py-2 px-2 whitespace-nowrap font-bold text-slate-800 dark:text-slate-200">
                                    {formatAmount(row.totalDuesPaidInYear, currency)}
                                  </td>
                                  <td className="py-2 px-2 whitespace-nowrap">
                                    <span
                                      className={`px-2 py-0.5 rounded font-black text-[10px] ${
                                        !row.hasReachedAnnualQuota && row.duesRemainingBalance > 0
                                          ? 'bg-rose-50 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
                                          : 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                      }`}
                                    >
                                      {!row.hasReachedAnnualQuota && row.duesRemainingBalance > 0
                                        ? `${tr('مانده:', 'متبقي:', 'Due:')} ${formatAmount(row.duesRemainingBalance, currency)}`
                                        : tr('۰ (تسویه)', '٠ (مسدد)', '0 (Settled)')}
                                    </span>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>

                    {/* TABLE 2: Completely Separated Month-by-Month Loan & Facility Balance Ledger */}
                    {(() => {
                      const visibleLoanRows = loanMatrixOnlyBorrowers
                        ? annualStatement.memberLoanRows.filter((r) => r.hasAnyLoanHistory)
                        : annualStatement.memberLoanRows;
                      const totalClosingLoanRemaining = annualStatement.memberLoanRows.reduce(
                        (s, r) => s + r.currentTotalRemainingBalance,
                        0
                      );
                      return (
                        <div
                          className="bg-white dark:bg-slate-900 border border-sky-200/80 dark:border-sky-900/70 rounded-2xl p-4 sm:p-5 space-y-3"
                          id="charity-mgr-loans-monthly-ledger"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div>
                              <h4 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                                <Banknote className="w-4 h-4 text-sky-700 dark:text-sky-400" />
                                <span>
                                  {tr(
                                    '۲) مانده تسهیلات و اقساط هر عضو',
                                    '٢) سجل مانده القروض والأقساط للأعضاء',
                                    '2) Member Loan & Facility Balance Ledger'
                                  )}
                                </span>
                              </h4>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                {tr(
                                  'در هر ماه، مانده باقی‌مانده وام پس از دریافت یا بازپرداخت اقساط در همان ماه به‌صورت مجزا محاسبه شده است.',
                                  'يوضح المتبقي من القروض في نهاية كل شهر بشكل مستقل تماماً عن حساب الاشتراكات.',
                                  'Tracks end-of-month remaining loan balances, disbursements, and repayments independently of dues.'
                                )}
                              </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <span className="px-2.5 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300 text-[11px] font-black">
                                {tr('جمع کل مانده تسهیلات:', 'إجمالي المتبقي:', 'Total Loan Remaining:')}{' '}
                                {formatAmount(totalClosingLoanRemaining, currency)}
                              </span>
                              <button
                                type="button"
                                onClick={() => setLoanMatrixOnlyBorrowers((v) => !v)}
                                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-[11px] font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                              >
                                {loanMatrixOnlyBorrowers
                                  ? tr('نمایش همه اعضا', 'عرض جميع الأعضاء', 'Show All Members')
                                  : tr('فقط دارای وام', 'المقترضون فقط', 'Only Loan Holders')}
                              </button>
                            </div>
                          </div>

                          {visibleLoanRows.length === 0 ? (
                            <p className="text-xs text-slate-500 py-4 text-center">
                              {tr(
                                'در این سال تسهیلات قرض‌الحسنه‌ای برای اعضا ثبت نشده است.',
                                'لا توجد قروض مسجلة للأعضاء في هذا العام.',
                                'No member loan activity found for this year.'
                              )}
                            </p>
                          ) : (
                            <div className="overflow-x-auto">
                              <table className="w-full text-[11px] border-collapse">
                                <thead>
                                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 font-black">
                                    <th className="py-2 px-2 text-start whitespace-nowrap">{tr('نام عضو', 'الاسم', 'Member')}</th>
                                    <th className="py-2 px-2 text-start whitespace-nowrap">{tr('مانده از قبل', 'رصيد سابق', 'Opening')}</th>
                                    {JALALI_MONTH_NAMES[language].map((mName, idx) => (
                                      <th key={idx} className="py-2 px-1.5 text-center whitespace-nowrap">
                                        {mName}
                                      </th>
                                    ))}
                                    <th className="py-2 px-2 text-start whitespace-nowrap">{tr('وام امسال', 'قروض العام', 'Disbursed')}</th>
                                    <th className="py-2 px-2 text-start whitespace-nowrap">{tr('وصولی امسال', 'المسدد', 'Repaid')}</th>
                                    <th className="py-2 px-2 text-start whitespace-nowrap">{tr('مانده فعلی وام', 'المتبقي الحالي', 'Remaining Bal.')}</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                  {visibleLoanRows.map((lRow) => (
                                    <tr key={lRow.member.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                                      <td className="py-2 px-2 font-black text-slate-900 dark:text-white whitespace-nowrap">
                                        <div className="flex items-center gap-1.5">
                                          <span>{lRow.member.fullName}</span>
                                          {lRow.overdueInstallmentCount > 0 && (
                                            <span className="px-1.5 py-0.5 rounded bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-[9px] font-black">
                                              {toDigits(lRow.overdueInstallmentCount)} {tr('معوق', 'متأخر', 'overdue')}
                                            </span>
                                          )}
                                        </div>
                                      </td>
                                      <td className="py-2 px-2 whitespace-nowrap text-slate-600 dark:text-slate-300">
                                        {lRow.openingLoanBalance > 0 ? formatAmount(lRow.openingLoanBalance) : '—'}
                                      </td>
                                      {lRow.monthlyLoanCells.map((cell, mIdx) => {
                                        const hasActivity = cell.disbursedInMonth > 0 || cell.repaidInMonth > 0;
                                        const hasBal = cell.endOfMonthRemainingBalance > 0;
                                        return (
                                          <td key={mIdx} className="py-2 px-1.5 text-center whitespace-nowrap">
                                            {hasBal || hasActivity ? (
                                              <div
                                                className={`inline-flex flex-col items-center px-1.5 py-0.5 rounded ${
                                                  hasBal
                                                    ? 'bg-sky-50/80 dark:bg-sky-950/50 text-sky-800 dark:text-sky-300 font-bold'
                                                    : 'bg-emerald-50/80 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 font-bold'
                                                }`}
                                                title={`${tr('مانده پایان ماه:', 'المتبقي:', 'Month-end balance:')} ${formatAmount(cell.endOfMonthRemainingBalance, currency)}${
                                                  cell.disbursedInMonth > 0
                                                    ? ` | +${formatAmount(cell.disbursedInMonth)}`
                                                    : ''
                                                }${
                                                  cell.repaidInMonth > 0
                                                    ? ` | -${formatAmount(cell.repaidInMonth)}`
                                                    : ''
                                                }`}
                                              >
                                                <span className="text-[10px]">
                                                  {formatAmount(cell.endOfMonthRemainingBalance)}
                                                </span>
                                                {cell.repaidInMonth > 0 && (
                                                  <span className="text-[9px] text-emerald-700 dark:text-emerald-400">
                                                    -{formatAmount(cell.repaidInMonth)}
                                                  </span>
                                                )}
                                              </div>
                                            ) : (
                                              <span className="text-slate-300 dark:text-slate-700">·</span>
                                            )}
                                          </td>
                                        );
                                      })}
                                      <td className="py-2 px-2 whitespace-nowrap text-sky-700 dark:text-sky-400 font-bold">
                                        {lRow.yearDisbursedTotal > 0 ? formatAmount(lRow.yearDisbursedTotal) : '—'}
                                      </td>
                                      <td className="py-2 px-2 whitespace-nowrap text-emerald-700 dark:text-emerald-400 font-bold">
                                        {lRow.yearRepaidTotal > 0 ? formatAmount(lRow.yearRepaidTotal) : '—'}
                                      </td>
                                      <td className="py-2 px-2 whitespace-nowrap">
                                        <span
                                          className={`px-2 py-0.5 rounded font-black text-[10px] ${
                                            lRow.currentTotalRemainingBalance > 0
                                              ? 'bg-sky-50 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300'
                                              : 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                          }`}
                                        >
                                          {lRow.currentTotalRemainingBalance > 0
                                            ? formatAmount(lRow.currentTotalRemainingBalance, currency)
                                            : tr('تسویه', 'مسدد', 'Settled')}
                                        </span>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {/* TABLE 3: Completely Separated Section for Zakat, Sadaqah & Voluntary Charitable Donations */}
                    {(() => {
                      const visibleDonationRows = donationMatrixOnlyDonors
                        ? annualStatement.memberDonationRows.filter((r) => r.hasAnyDonationInYear)
                        : annualStatement.memberDonationRows;
                      const hasNonMemberDonations = annualStatement.nonMemberZakatInflowInYear > 0;
                      const hasAnyDonationDisplay = visibleDonationRows.length > 0 || hasNonMemberDonations;
                      return (
                        <div
                          className="bg-white dark:bg-slate-900 border border-amber-200/80 dark:border-amber-900/70 rounded-2xl p-4 sm:p-5 space-y-3"
                          id="charity-mgr-donations-monthly-ledger"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div>
                              <h4 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                                <HeartHandshake className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                                <span>
                                  {tr(
                                    '۳) بخش مجزای زکات، صدقات و امور خیریه (کمک‌های خیر)',
                                    '٣) القسم المنفصل للزكاة والصدقات وأعمال الخير',
                                    '3) Separate Zakat, Sadaqah & Charitable Donations Ledger'
                                  )}
                                </span>
                              </h4>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                {tr(
                                  'کلیه واریزی‌های زکات، صدقات و کمک‌های خیرخواهانه به‌صورت کاملاً جدا از حق عضویت در این بخش ثبت و نمایش داده می‌شود.',
                                  'يتم تسجيل جميع تبرعات الزكاة والصدقات وأعمال الخير هنا بشكل منفصل تماماً عن الاشتراكات.',
                                  'All Zakat, Sadaqah, and charitable contributions are tracked separately from membership dues.'
                                )}
                              </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <span className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[11px] font-black">
                                {tr('جمع زکات و خیرات سال:', 'إجمالي الزكاة والصدقات:', 'Year Donations:')}{' '}
                                {formatAmount(annualStatement.yearZakatInflow, currency)}
                              </span>
                              <span className="px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 text-[11px] font-black">
                                {tr('مصارف امور خیریه:', 'مصروفات الخير:', 'Aid Disbursed:')}{' '}
                                {formatAmount(annualStatement.yearGrantsOutflow, currency)}
                              </span>
                              <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-[11px] font-black">
                                {tr('مانده حساب زکات:', 'رصيد حساب الزكاة:', 'Zakat Balance:')}{' '}
                                {formatAmount(annualStatement.closingZakatBalance, currency)}
                              </span>
                              <button
                                type="button"
                                onClick={() => setDonationMatrixOnlyDonors((v) => !v)}
                                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-[11px] font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                              >
                                {donationMatrixOnlyDonors
                                  ? tr('نمایش همه اعضا', 'عرض جميع الأعضاء', 'Show All Members')
                                  : tr('فقط مشارکت‌کنندگان', 'المتبرعون فقط', 'Only Donors')}
                              </button>
                            </div>
                          </div>

                          {!hasAnyDonationDisplay ? (
                            <p className="text-xs text-slate-500 py-4 text-center">
                              {tr(
                                'در این سال واریزی در سرفصل زکات، صدقات و امور خیریه ثبت نشده است.',
                                'لا توجد مدفوعات زكاة أو صدقات مسجلة في هذا العام.',
                                'No Zakat or charitable donations recorded for this year.'
                              )}
                            </p>
                          ) : (
                            <div className="overflow-x-auto">
                              <table className="w-full text-[11px] border-collapse">
                                <thead>
                                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 font-black">
                                    <th className="py-2 px-2 text-start whitespace-nowrap">{tr('نام مشارکت‌کننده / خیر', 'الاسم / المتبرع', 'Member / Donor')}</th>
                                    {JALALI_MONTH_NAMES[language].map((mName, idx) => (
                                      <th key={idx} className="py-2 px-1.5 text-center whitespace-nowrap">
                                        {mName}
                                      </th>
                                    ))}
                                    <th className="py-2 px-2 text-center whitespace-nowrap">{tr('دفعات واریز', 'عدد المرات', 'Count')}</th>
                                    <th className="py-2 px-2 text-start whitespace-nowrap">{tr('جمع زکات و خیرات سال', 'إجمالي العام', 'Year Total')}</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                  {visibleDonationRows.map((dRow) => (
                                    <tr key={dRow.member.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                                      <td className="py-2 px-2 font-black text-slate-900 dark:text-white whitespace-nowrap">
                                        {dRow.member.fullName}
                                      </td>
                                      {dRow.monthlyDonationsPaid.map((val, mIdx) => (
                                        <td key={mIdx} className="py-2 px-1.5 text-center whitespace-nowrap">
                                          {val > 0 ? (
                                            <span
                                              className="inline-block px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-bold text-[10px]"
                                              title={formatAmount(val, currency)}
                                            >
                                              {formatAmount(val)}
                                            </span>
                                          ) : (
                                            <span className="text-slate-300 dark:text-slate-700">·</span>
                                          )}
                                        </td>
                                      ))}
                                      <td className="py-2 px-2 text-center whitespace-nowrap font-bold text-slate-600 dark:text-slate-300">
                                        {dRow.donationsCountInYear > 0 ? toDigits(dRow.donationsCountInYear) : '—'}
                                      </td>
                                      <td className="py-2 px-2 whitespace-nowrap font-black text-amber-700 dark:text-amber-300">
                                        {formatAmount(dRow.totalDonationsInYear, currency)}
                                      </td>
                                    </tr>
                                  ))}
                                  {hasNonMemberDonations && (
                                    <tr className="bg-amber-50/40 dark:bg-amber-950/20">
                                      <td className="py-2 px-2 font-black text-amber-900 dark:text-amber-200 whitespace-nowrap">
                                        {tr('سایر خیرین / واریزی‌های عمومی', 'متبرعون خارجيون / تبرعات عامة', 'Other / General Donors')}
                                      </td>
                                      {annualStatement.nonMemberMonthlyDonations.map((val, mIdx) => (
                                        <td key={mIdx} className="py-2 px-1.5 text-center whitespace-nowrap">
                                          {val > 0 ? (
                                            <span
                                              className="inline-block px-1.5 py-0.5 rounded bg-amber-100/80 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-bold text-[10px]"
                                              title={formatAmount(val, currency)}
                                            >
                                              {formatAmount(val)}
                                            </span>
                                          ) : (
                                            <span className="text-slate-300 dark:text-slate-700">·</span>
                                          )}
                                        </td>
                                      ))}
                                      <td className="py-2 px-2 text-center whitespace-nowrap font-bold text-slate-500">—</td>
                                      <td className="py-2 px-2 whitespace-nowrap font-black text-amber-700 dark:text-amber-300">
                                        {formatAmount(annualStatement.nonMemberZakatInflowInYear, currency)}
                                      </td>
                                    </tr>
                                  )}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                )}

                {/* Manager SubTab 4: Bank Payment Gateway URLs, Dues Rates & Public Report Visibility */}
                {managerSubTab === 'settings' && (
                  <form onSubmit={handleSaveSettings} className="space-y-4">
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
                      <h4 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
                        <Building2 className="w-4 h-4 text-emerald-700" />
                        <span>{tr('مشخصات صندوق، مبالغ حق عضویت و درگاه پرداخت بانکی', 'بيانات الصندوق والاشتراكات وبوابة الدفع البنكي', 'Fund Info, Contribution Rates & Bank Gateway')}</span>
                      </h4>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                            {tr('نام صندوق', 'اسم الصندوق', 'Fund Name')}
                          </label>
                          <input
                            type="text"
                            value={draftSettings.fundName}
                            onChange={(e) => setDraftSettings({ ...draftSettings, fundName: e.target.value })}
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                            {tr('زیرعنوان صندوق', 'العنوان الفرعي', 'Subtitle')}
                          </label>
                          <input
                            type="text"
                            value={draftSettings.subtitle}
                            onChange={(e) => setDraftSettings({ ...draftSettings, subtitle: e.target.value })}
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                          />
                        </div>

                        <div className="sm:col-span-2 space-y-1">
                          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                            {tr('توضیحات و اساسنامه کوتاه صندوق', 'وصف الصندوق وأهدافه', 'Fund Description')}
                          </label>
                          <textarea
                            rows={2}
                            value={draftSettings.description}
                            onChange={(e) => setDraftSettings({ ...draftSettings, description: e.target.value })}
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                            {tr('واحد پولی', 'العملة', 'Currency Unit')}
                          </label>
                          <select
                            value={draftSettings.currencyUnit}
                            onChange={(e) =>
                              setDraftSettings({ ...draftSettings, currencyUnit: e.target.value as 'تومان' | 'ریال' })
                            }
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                          >
                            <option value="تومان">تومان</option>
                            <option value="ریال">ریال</option>
                          </select>
                        </div>

                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                            {tr('نام صاحب حساب / هیئت امنا', 'صاحب الحساب / مجلس الأمناء', 'Account Holder')}
                          </label>
                          <input
                            type="text"
                            value={draftSettings.accountHolderName || ''}
                            onChange={(e) => setDraftSettings({ ...draftSettings, accountHolderName: e.target.value })}
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                            {tr('مبلغ هر قسط پیشنهادی (توضیحی — حداکثر ۱۲ قسط)', 'مبلغ القسط التوضيحي (حتى ١٢ قسطاً)', 'Suggested Monthly Installment (Info Only)')}
                          </label>
                          <input
                            type="number"
                            dir="ltr"
                            min={0}
                            value={draftSettings.monthlyFeeAmount}
                            onChange={(e) =>
                              setDraftSettings({ ...draftSettings, monthlyFeeAmount: Number(e.target.value) || 0 })
                            }
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-white"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                            {tr('مبلغ حق عضویت سالانه', 'مبلغ الاشتراك السنوي', 'Annual Fee Amount')}
                          </label>
                          <input
                            type="number"
                            dir="ltr"
                            min={0}
                            value={draftSettings.annualFeeAmount}
                            onChange={(e) =>
                              setDraftSettings({ ...draftSettings, annualFeeAmount: Number(e.target.value) || 0 })
                            }
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-white"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                            {tr('لینک درگاه پرداخت اینترنتی بانک (https://...)', 'رابط بوابة الدفع البنكي (https://...)', 'Bank Payment Gateway URL')}
                          </label>
                          <input
                            type="url"
                            dir="ltr"
                            value={draftSettings.bankPaymentUrl}
                            onChange={(e) => setDraftSettings({ ...draftSettings, bankPaymentUrl: e.target.value })}
                            placeholder="https://bank-gateway.example/pay/..."
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-white"
                            id="input-charity-bank-url"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                            {tr('لینک درگاه پرداخت دوم (اختیاری)', 'رابط الدفع الثانوي (اختياري)', 'Secondary Payment URL (Optional)')}
                          </label>
                          <input
                            type="url"
                            dir="ltr"
                            value={draftSettings.secondaryPaymentUrl || ''}
                            onChange={(e) => setDraftSettings({ ...draftSettings, secondaryPaymentUrl: e.target.value })}
                            placeholder="https://..."
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-white"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                            {tr('شماره کارت صندوق', 'رقم بطاقة الصندوق', 'Card Number')}
                          </label>
                          <input
                            type="text"
                            dir="ltr"
                            value={draftSettings.cardNumber || ''}
                            onChange={(e) => setDraftSettings({ ...draftSettings, cardNumber: e.target.value })}
                            placeholder="6037-...."
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-white"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                            {tr('شماره شبا (IBAN)', 'رقم الآيبان (IBAN)', 'Shaba / IBAN')}
                          </label>
                          <input
                            type="text"
                            dir="ltr"
                            value={draftSettings.shabaNumber || ''}
                            onChange={(e) => setDraftSettings({ ...draftSettings, shabaNumber: e.target.value })}
                            placeholder="IR..."
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-white"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                            {tr('سقف تسهیلات قرض‌الحسنه', 'الحد الأقصى للقرض الحسن', 'Max Qard al-Hasan Loan Amount')}
                          </label>
                          <input
                            type="number"
                            dir="ltr"
                            min={0}
                            value={draftSettings.maxLoanAmount ?? 50000000}
                            onChange={(e) =>
                              setDraftSettings({ ...draftSettings, maxLoanAmount: Number(e.target.value) || 0 })
                            }
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-white"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                            {tr('حداکثر تعداد اقساط (ماه)', 'أقصى عدد للأقساط (شهور)', 'Max Loan Installments (Months)')}
                          </label>
                          <input
                            type="number"
                            dir="ltr"
                            min={1}
                            max={240}
                            value={draftSettings.maxLoanInstallments ?? 24}
                            onChange={(e) =>
                              setDraftSettings({
                                ...draftSettings,
                                maxLoanInstallments: Math.max(1, Math.min(240, Number(e.target.value) || 24)),
                              })
                            }
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-white"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                            {tr('روز موعد یادآوری پرداخت ماهیانه (۱ تا ۳۱)', 'يوم استحقاق الاشتراك الشهري', 'Monthly Due Day (1–31)')}
                          </label>
                          <input
                            type="number"
                            dir="ltr"
                            min={1}
                            max={31}
                            value={draftSettings.monthlyDueDay ?? 5}
                            onChange={(e) =>
                              setDraftSettings({
                                ...draftSettings,
                                monthlyDueDay: Math.max(1, Math.min(31, Number(e.target.value) || 5)),
                              })
                            }
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-white"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                            {tr('شماره تماس / پیگیری امین صندوق', 'هاتف أمين الصندوق للمتابعة', 'Fund Manager Support Phone')}
                          </label>
                          <input
                            type="text"
                            dir="ltr"
                            value={draftSettings.managerSupportPhone || ''}
                            onChange={(e) =>
                              setDraftSettings({ ...draftSettings, managerSupportPhone: e.target.value })
                            }
                            placeholder="0917..."
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-white"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                            {tr('معتمد اول کمیته تحقیق ۲ نفره (تایید کمک بلاعوض)', 'العضو المعتمد الأول في لجنة التحقيق', 'Investigation Committee Trustee #1')}
                          </label>
                          <input
                            type="text"
                            value={draftSettings.committeeMember1Name || ''}
                            onChange={(e) =>
                              setDraftSettings({ ...draftSettings, committeeMember1Name: e.target.value })
                            }
                            placeholder={tr('نام معتمد اول هیئت امنا...', 'اسم المعتمد الأول...', 'Trustee 1 full name')}
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                            {tr('معتمد دوم کمیته تحقیق ۲ نفره (تایید کمک بلاعوض)', 'العضو المعتمد الثاني في لجنة التحقيق', 'Investigation Committee Trustee #2')}
                          </label>
                          <input
                            type="text"
                            value={draftSettings.committeeMember2Name || ''}
                            onChange={(e) =>
                              setDraftSettings({ ...draftSettings, committeeMember2Name: e.target.value })
                            }
                            placeholder={tr('نام معتمد دوم هیئت امنا...', 'اسم المعتمد الثاني...', 'Trustee 2 full name')}
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                          />
                        </div>

                        <div className="sm:col-span-2 space-y-1">
                          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                            {tr('اطلاعیه جاری هیئت امنا (نمایش در بالای صفحه اصلی صندوق)', 'إعلان مجلس الأمناء (يظهر أعلى الصفحة الرئيسية)', 'Announcement Banner (Optional)')}
                          </label>
                          <input
                            type="text"
                            value={draftSettings.announcementText || ''}
                            onChange={(e) =>
                              setDraftSettings({ ...draftSettings, announcementText: e.target.value })
                            }
                            placeholder={tr('مثلاً: مهلت ثبت‌نام نوبت جدید قرض‌الحسنه تا پایان ماه جاری است...', 'إعلان هام للأعضاء...', 'Optional announcement...')}
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                          />
                        </div>

                        <div className="sm:col-span-2 space-y-1">
                          <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                            {tr('ضوابط و شرایط اعطای قرض‌الحسنه و عضویت', 'شروط وضوابط القرض الحسن والعضوية', 'Loan & Membership Bylaws Summary')}
                          </label>
                          <textarea
                            rows={2}
                            value={draftSettings.loanRulesSummary || ''}
                            onChange={(e) =>
                              setDraftSettings({ ...draftSettings, loanRulesSummary: e.target.value })
                            }
                            className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Charity Campaigns / Urgent Causes Manager */}
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
                      <h4 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
                        <Target className="w-4 h-4 text-rose-600" />
                        <span>{tr('مدیریت پویش‌ها و نیازهای فوری خیریه', 'إدارة الحملات والمبادرات الخيرية', 'Charity Campaigns Manager')}</span>
                      </h4>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                        <input
                          type="text"
                          value={newCampTitle}
                          onChange={(e) => setNewCampTitle(e.target.value)}
                          placeholder={tr('عنوان پویش (مثلاً: کمک‌هزینه جهیزیه)...', 'عنوان الحملة...', 'Campaign title...')}
                          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                        />
                        <input
                          type="number"
                          dir="ltr"
                          min={0}
                          value={newCampTarget}
                          onChange={(e) => setNewCampTarget(e.target.value)}
                          placeholder={tr('مبلغ هدف', 'المبلغ المستهدف', 'Target amount')}
                          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-white"
                        />
                        <input
                          type="number"
                          dir="ltr"
                          min={0}
                          value={newCampCollected}
                          onChange={(e) => setNewCampCollected(e.target.value)}
                          placeholder={tr('جمع‌آوری‌شده تاکنون', 'المحصل حتى الآن', 'Collected so far')}
                          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-white"
                        />
                        <input
                          type="text"
                          value={newCampDeadline}
                          onChange={(e) => setNewCampDeadline(e.target.value)}
                          placeholder={tr('مهلت (اختیاری)', 'الموعد (اختياري)', 'Deadline (optional)')}
                          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                        />
                        <input
                          type="text"
                          value={newCampDesc}
                          onChange={(e) => setNewCampDesc(e.target.value)}
                          placeholder={tr('توضیح کوتاه نیاز خیریه...', 'وصف مختصر...', 'Short description...')}
                          className="sm:col-span-2 lg:col-span-3 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-white"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (!newCampTitle.trim()) return;
                            const nextCamp: CharityCampaignItem = {
                              id: `ccamp_${Date.now().toString(36)}`,
                              title: newCampTitle.trim(),
                              description: newCampDesc.trim(),
                              targetAmount: Math.max(0, Math.floor(Number(newCampTarget) || 0)),
                              collectedAmount: Math.max(0, Math.floor(Number(newCampCollected) || 0)),
                              deadline: newCampDeadline.trim(),
                              status: 'active',
                            };
                            setDraftSettings({
                              ...draftSettings,
                              campaigns: [...(draftSettings.campaigns || []), nextCamp],
                            });
                            setNewCampTitle('');
                            setNewCampTarget('');
                            setNewCampCollected('0');
                            setNewCampDeadline('');
                            setNewCampDesc('');
                          }}
                          className="px-3 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-black flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{tr('افزودن پویش', 'إضافة حملة', 'Add Campaign')}</span>
                        </button>
                      </div>

                      {(draftSettings.campaigns?.length || 0) > 0 && (
                        <div className="space-y-2 tabular-nums">
                          {(draftSettings.campaigns || []).map((camp, cIdx) => (
                            <div
                              key={camp.id}
                              className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                            >
                              <div className="min-w-0">
                                <div className="font-black text-slate-900 dark:text-white">{camp.title}</div>
                                <div className="text-[11px] text-slate-500">
                                  {tr('جمع‌آوری‌شده:', 'المحصل:', 'Raised:')} {formatAmount(camp.collectedAmount, currency)} /{' '}
                                  {formatAmount(camp.targetAmount, currency)}
                                </div>
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <input
                                  type="number"
                                  dir="ltr"
                                  min={0}
                                  value={camp.collectedAmount}
                                  onChange={(e) => {
                                    const next = [...(draftSettings.campaigns || [])];
                                    next[cIdx] = { ...camp, collectedAmount: Math.max(0, Number(e.target.value) || 0) };
                                    setDraftSettings({ ...draftSettings, campaigns: next });
                                  }}
                                  className="w-28 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-[11px] font-mono"
                                  title={tr('ویرایش مبلغ جمع‌آوری‌شده', 'تعديل المحصل', 'Update collected')}
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    const next = [...(draftSettings.campaigns || [])];
                                    next[cIdx] = {
                                      ...camp,
                                      status: camp.status === 'active' ? 'completed' : 'active',
                                    };
                                    setDraftSettings({ ...draftSettings, campaigns: next });
                                  }}
                                  className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-bold cursor-pointer"
                                >
                                  {camp.status === 'active' ? tr('تکمیل‌شد', 'إغلاق كمكتملة', 'Mark Done') : tr('فعال‌سازی', 'إعادة تفعيل', 'Reopen')}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDraftSettings({
                                      ...draftSettings,
                                      campaigns: (draftSettings.campaigns || []).filter((x) => x.id !== camp.id),
                                    })
                                  }
                                  className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {tr('پس از افزودن یا تغییر پویش‌ها، دکمه «ذخیره و اعمال تنظیمات صندوق» در پایین صفحه را بزنید.', 'اضغط على زر الحفظ أسفل الصفحة لتطبيق التعديلات.', 'Click Save Settings below to publish campaign changes.')}
                      </p>
                    </div>

                    {/* Granular Public Report Visibility Controls (Separate Desktop & Mobile) */}
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                        <h4 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                          <Eye className="w-4 h-4 text-indigo-600" />
                          <span>{tr('انتخاب بخش‌های قابل نمایش گزارش در سایت عمومی (مجزا برای کامپیوتر و موبایل)', 'تحديد أقسام التقرير الظاهرة (منفصل للحاسوب والجوال)', 'Public Report Visibility (Separate Desktop & Mobile)')}</span>
                        </h4>

                        <button
                          type="button"
                          onClick={() => {
                            setDraftSettings((prev) => {
                              const baseDesktop: CharityPublicReportVisibility = {
                                ...DEFAULT_CHARITY_FUND_SETTINGS.publicReportSections,
                                ...(prev.publicReportSections || {}),
                              };
                              const baseMobile: CharityPublicReportVisibility = {
                                ...baseDesktop,
                                ...(prev.publicReportSectionsMobile || {}),
                              };
                              if (visEditTarget === 'desktop') {
                                return {
                                  ...prev,
                                  publicReportSectionsMobile: { ...baseDesktop },
                                };
                              }
                              return {
                                ...prev,
                                publicReportSections: { ...baseMobile },
                              };
                            });
                          }}
                          className="px-2.5 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 text-[11px] font-bold text-indigo-800 dark:text-indigo-200 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 cursor-pointer flex items-center gap-1"
                          id="btn-charity-copy-vis-between-devices"
                        >
                          <Copy className="w-3 h-3" />
                          <span>
                            {visEditTarget === 'desktop'
                              ? tr('کپی همین تنظیمات روی موبایل', 'نسخ الإعدادات للجوال', 'Copy Desktop → Mobile')
                              : tr('کپی همین تنظیمات روی کامپیوتر', 'نسخ الإعدادات للحاسوب', 'Copy Mobile → Desktop')}
                          </span>
                        </button>
                      </div>

                      {/* Device Selector Tabs */}
                      <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                        <button
                          type="button"
                          onClick={() => setVisEditTarget('desktop')}
                          className={`min-h-[40px] px-3 py-2 rounded-lg text-xs font-black flex items-center justify-center gap-2 transition-all cursor-pointer ${
                            visEditTarget === 'desktop'
                              ? 'bg-white dark:bg-slate-800 text-emerald-800 dark:text-emerald-300 shadow-xs border border-emerald-300 dark:border-emerald-700'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                          id="tab-charity-vis-desktop"
                        >
                          <Monitor className="w-4 h-4 shrink-0" />
                          <span>{tr('تنظیمات نمایش در کامپیوتر (دسکتاپ)', 'إعدادات العرض في الحاسوب', 'Desktop Display')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setVisEditTarget('mobile')}
                          className={`min-h-[40px] px-3 py-2 rounded-lg text-xs font-black flex items-center justify-center gap-2 transition-all cursor-pointer ${
                            visEditTarget === 'mobile'
                              ? 'bg-white dark:bg-slate-800 text-indigo-800 dark:text-indigo-300 shadow-xs border border-indigo-300 dark:border-indigo-700'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                          }`}
                          id="tab-charity-vis-mobile"
                        >
                          <Smartphone className="w-4 h-4 shrink-0" />
                          <span>{tr('تنظیمات نمایش در موبایل', 'إعدادات العرض في الجوال', 'Mobile Display')}</span>
                        </button>
                      </div>

                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {visEditTarget === 'desktop'
                          ? tr(
                              'در حال ویرایش بخش‌های قابل نمایش در کامپیوتر (صفحات بزرگ‌تر از ۷۶۸ پیکسل) هستید. تغییرات این بخش روی موبایل اثر نمی‌گذارد مگر اینکه دکمه کپی را بزنید.',
                              'أنت تعدّل الآن الأقسام الظاهرة في الحاسوب فقط.',
                              'Editing sections visible on Desktop only (≥768px). Mobile settings are independent.'
                            )
                          : tr(
                              'در حال ویرایش بخش‌های قابل نمایش در موبایل (صفحات کوچک‌تر از ۷۶۸ پیکسل) هستید. تغییرات این بخش روی کامپیوتر اثر نمی‌گذارد.',
                              'أنت تعدّل الآن الأقسام الظاهرة في الجوال فقط.',
                              'Editing sections visible on Mobile only (<768px). Desktop settings are independent.'
                            )}
                      </p>

                      {/* Sub-panel: Individual Aggregate KPI Toggles */}
                      <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-900/70 bg-emerald-50/30 dark:bg-emerald-950/15 p-3.5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Wallet className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                            <span className="text-xs font-black text-slate-900 dark:text-white">
                              {tr(
                                'آمار تجمیعی دریافتی‌ها، پرداختی‌ها و تراز کل صندوق',
                                'إحصاءات المقبوضات والمدفوعات وميزان الصندوق',
                                'Aggregate Inflows, Outflows & Net Balance Cards'
                              )}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                updateActiveDraftVis({
                                  showSummaryStats: true,
                                  showTotalInflowStat: true,
                                  showLoansDisbursedStat: true,
                                  showRepaidAndReceivablesStat: true,
                                  showCharityGrantsStat: true,
                                  showAvailableBalanceStat: true,
                                })
                              }
                              className="px-2.5 py-1 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-slate-900 text-[11px] font-bold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 cursor-pointer flex items-center gap-1"
                              id="btn-charity-show-all-aggregate-stats"
                            >
                              <Eye className="w-3 h-3" />
                              <span>{tr('نمایش همه', 'إظهار الكل', 'Show All')}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateActiveDraftVis({
                                  showSummaryStats: false,
                                  showTotalInflowStat: false,
                                  showLoansDisbursedStat: false,
                                  showRepaidAndReceivablesStat: false,
                                  showCharityGrantsStat: false,
                                  showAvailableBalanceStat: false,
                                })
                              }
                              className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer flex items-center gap-1"
                              id="btn-charity-hide-all-aggregate-stats"
                            >
                              <EyeOff className="w-3 h-3" />
                              <span>{tr('مخفی کردن همه', 'إخفاء الكل', 'Hide All')}</span>
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                          {(
                            [
                              [
                                'showTotalInflowStat',
                                tr('کل منابع و واریزی‌ها (دریافتی‌ها)', 'إجمالي الموارد والاشتراكات', 'Total Inflows & Dues'),
                              ],
                              [
                                'showLoansDisbursedStat',
                                tr('تسهیلات و قرض‌الحسنه اعطایی', 'القروض الحسنة المصروفة', 'Loans Disbursed'),
                              ],
                              [
                                'showRepaidAndReceivablesStat',
                                tr('اقساط وصولی / مانده مطالبات', 'الأقساط المحصلة / المتبقية', 'Repaid / Receivables'),
                              ],
                              [
                                'showCharityGrantsStat',
                                tr('مصارف امور خیریه بلاعوض', 'المساعدات الخيرية المباشرة', 'Charity Grants'),
                              ],
                              [
                                'showAvailableBalanceStat',
                                tr('موجودی نقد قابل تخصیص (تراز کل صندوق)', 'الرصيد النقدي المتاح (ميزان الصندوق)', 'Available Fund Balance'),
                              ],
                            ] as const
                          ).map(([k, label]) => {
                            const sectionActive = activeDraftVis.showSummaryStats !== false;
                            const checked = sectionActive && activeDraftVis[k] !== false;
                            const otherChecked = otherDraftVis.showSummaryStats !== false && otherDraftVis[k] !== false;
                            const differs = otherChecked !== checked;
                            return (
                              <label
                                key={k}
                                className={`p-3 rounded-xl border flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                                  checked
                                    ? 'bg-white dark:bg-slate-900 border-emerald-400 dark:border-emerald-700 shadow-2xs'
                                    : 'bg-slate-50/90 dark:bg-slate-950 border-slate-200 dark:border-slate-800 opacity-85'
                                }`}
                                id={`toggle-charity-vis-${visEditTarget}-${k}`}
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  {checked ? (
                                    <Eye className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                  ) : (
                                    <EyeOff className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                  )}
                                  <div className="min-w-0">
                                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate block" title={label}>
                                      {label}
                                    </span>
                                    {differs && (
                                      <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 block">
                                        {visEditTarget === 'desktop'
                                          ? otherChecked
                                            ? tr('موبایل: نمایش', 'الجوال: ظاهر', 'Mobile: Visible')
                                            : tr('موبایل: مخفی', 'الجوال: مخفي', 'Mobile: Hidden')
                                          : otherChecked
                                          ? tr('کامپیوتر: نمایش', 'الحاسوب: ظاهر', 'Desktop: Visible')
                                          : tr('کامپیوتر: مخفی', 'الحاسوب: مخفي', 'Desktop: Hidden')}
                                      </span>
                                    )}
                                  </div>
                                </div>
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={(e) => {
                                    const nextChecked = e.target.checked;
                                    const resetOthers = activeDraftVis.showSummaryStats === false && nextChecked
                                      ? {
                                          showTotalInflowStat: false,
                                          showLoansDisbursedStat: false,
                                          showRepaidAndReceivablesStat: false,
                                          showCharityGrantsStat: false,
                                          showAvailableBalanceStat: false,
                                        }
                                      : {};
                                    const baseVis: CharityPublicReportVisibility = {
                                      ...activeDraftVis,
                                      ...resetOthers,
                                      [k]: nextChecked,
                                    };
                                    const anyIndividualVisible =
                                      baseVis.showTotalInflowStat !== false ||
                                      baseVis.showLoansDisbursedStat !== false ||
                                      baseVis.showRepaidAndReceivablesStat !== false ||
                                      baseVis.showCharityGrantsStat !== false ||
                                      baseVis.showAvailableBalanceStat !== false;
                                    updateActiveDraftVis({
                                      ...resetOthers,
                                      [k]: nextChecked,
                                      showSummaryStats: anyIndividualVisible,
                                    });
                                  }}
                                  className="w-4 h-4 accent-emerald-700 cursor-pointer shrink-0"
                                />
                              </label>
                            );
                          })}
                        </div>
                      </div>

                      {/* Other Detailed Public Sections */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                        {(
                          [
                            ['showMembershipBreakdown', tr('وضعیت اعضای فعال و پرداخت حق عضویت', 'حالة الأعضاء النشطين وسداد الاشتراك', 'Active Members & Dues Status')],
                            ['showLoansOverview', tr('گزارش وضعیت پرونده‌های وام', 'ملخص ملفات القروض الحسنة', 'Loans Portfolio Breakdown')],
                            ['showCharityExpenses', tr('گزارش کمک‌های بلاعوض و زکات و خیرات', 'تفصيل المنح والزكاة والخيرات', 'Charity Grants & Zakat')],
                            ['showFinancialCharts', tr('نمودار بصری منابع و مصارف صندوق', 'الرسم البياني لتدفقات الصندوق', 'Visual Cashflow Chart')],
                            ['showCampaigns', tr('پویش‌ها و نیازهای فوری خیریه', 'الحملات الخيرية العاجلة', 'Active Charity Campaigns')],
                            ['showFundRules', tr('ضوابط، سقف وام و محاسبه‌گر اقساط', 'الضوابط وحاسبة الأقساط', 'Bylaws & Installment Estimator')],
                            ['showRecentLedger', tr('جدول دفتر کل آخرین تراکنش‌ها', 'جدول أحدث المعاملات المعتمدة', 'Recent Approved Ledger Table')],
                            ['showPaymentChannels', tr('نمایش درگاه پرداخت و شماره حساب', 'إظهار بوابة الدفع ورقم الحساب', 'Bank Gateway & Account Info')],
                            ['showSegregatedBalances', tr('تفکیک موجودی حساب قرض‌الحسنه و زکات و خیرات', 'فصل أرصدة القرض الحسن والزكاة', 'Segregated Qard vs Zakat Balances')],
                            ['showAnnualMonthlyReports', tr('ترازنامه سالانه و گزارش ماه‌به‌ماه در صفحه عمومی', 'التقارير السنوية والشهرية العامة', 'Public Annual & Monthly Reports')],
                          ] as const
                        ).map(([k, label]) => {
                          const checked = activeDraftVis[k] !== false;
                          const otherChecked = otherDraftVis[k] !== false;
                          const differs = otherChecked !== checked;
                          return (
                            <label
                              key={k}
                              className={`p-3 rounded-xl border flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                                checked
                                  ? 'bg-emerald-50/60 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800'
                                  : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800'
                              }`}
                            >
                              <div className="min-w-0">
                                <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">{label}</span>
                                {differs && (
                                  <span className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 block mt-0.5">
                                    {visEditTarget === 'desktop'
                                      ? otherChecked
                                        ? tr('موبایل: نمایش', 'الجوال: ظاهر', 'Mobile: Visible')
                                        : tr('موبایل: مخفی', 'الجوال: مخفي', 'Mobile: Hidden')
                                      : otherChecked
                                      ? tr('کامپیوتر: نمایش', 'الحاسوب: ظاهر', 'Desktop: Visible')
                                      : tr('کامپیوتر: مخفی', 'الحاسوب: مخفي', 'Desktop: Hidden')}
                                  </span>
                                )}
                              </div>
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) => updateActiveDraftVis({ [k]: e.target.checked })}
                                className="w-4 h-4 accent-emerald-700 cursor-pointer shrink-0"
                              />
                            </label>
                          );
                        })}
                      </div>

                      {/* Beneficiary Dignity & Privacy Controls for Public Reports */}
                      <div
                        className="rounded-xl border border-indigo-200 dark:border-indigo-900/70 bg-indigo-50/50 dark:bg-indigo-950/20 p-3.5 space-y-2.5"
                        id="charity-dignity-privacy-controls"
                      >
                        <div className="flex items-center gap-2 text-xs font-black text-indigo-950 dark:text-indigo-200">
                          <Shield className="w-4 h-4 text-indigo-700 dark:text-indigo-400 shrink-0" />
                          <span>
                            {tr(
                              'کنترل‌های حفظ آبروی دریافت‌کنندگان کمک و وام در گزارش عمومی',
                              'ضوابط حماية كرامة وسرية المستفيدين في التقارير العامة',
                              'Beneficiary Dignity & Anonymization Controls (Public View)'
                            )}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <label className="p-2.5 rounded-xl border border-indigo-200/80 dark:border-indigo-800/70 bg-white dark:bg-slate-900 flex items-center justify-between gap-2 cursor-pointer">
                            <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                              {tr(
                                'نمایش تفکیک بی‌نام سرفصل‌های کمک (درمانی، جهیزیه، معیشتی)',
                                'عرض ملخص فئات المساعدات بدون أسماء',
                                'Anonymous Aid Category Breakdown'
                              )}
                            </span>
                            <input
                              type="checkbox"
                              checked={draftSettings.publicReportSections?.showAnonymousAidCategories !== false}
                              onChange={(e) =>
                                setDraftSettings({
                                  ...draftSettings,
                                  publicReportSections: {
                                    ...draftSettings.publicReportSections,
                                    showAnonymousAidCategories: e.target.checked,
                                  },
                                })
                              }
                              className="w-4 h-4 accent-indigo-700 cursor-pointer shrink-0"
                            />
                          </label>

                          <label className="p-2.5 rounded-xl border border-indigo-200/80 dark:border-indigo-800/70 bg-white dark:bg-slate-900 flex items-center justify-between gap-2 cursor-pointer">
                            <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                              {tr(
                                'مخفی‌سازی نام وام‌گیرندگان در دفتر کل عمومی (کد پرونده)',
                                'إخفاء أسماء المقترضين في السجل العام',
                                'Mask Loan Borrowers in Public'
                              )}
                            </span>
                            <input
                              type="checkbox"
                              checked={draftSettings.publicReportSections?.maskLoanBorrowersInPublic !== false}
                              onChange={(e) =>
                                setDraftSettings({
                                  ...draftSettings,
                                  publicReportSections: {
                                    ...draftSettings.publicReportSections,
                                    maskLoanBorrowersInPublic: e.target.checked,
                                  },
                                })
                              }
                              className="w-4 h-4 accent-indigo-700 cursor-pointer shrink-0"
                            />
                          </label>

                          <label className="p-2.5 rounded-xl border border-indigo-200/80 dark:border-indigo-800/70 bg-white dark:bg-slate-900 flex items-center justify-between gap-2 cursor-pointer">
                            <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                              {tr(
                                'حذف کامل ردیف‌های فردی کمک بلاعوض از جدول دفتر کل عمومی',
                                'إخفاء صفوف المساعدات الفردية من الجدول العام',
                                'Hide Individual Grant Rows in Public'
                              )}
                            </span>
                            <input
                              type="checkbox"
                              checked={draftSettings.publicReportSections?.hideIndividualAidRowsInPublic === true}
                              onChange={(e) =>
                                setDraftSettings({
                                  ...draftSettings,
                                  publicReportSections: {
                                    ...draftSettings.publicReportSections,
                                    hideIndividualAidRowsInPublic: e.target.checked,
                                  },
                                })
                              }
                              className="w-4 h-4 accent-indigo-700 cursor-pointer shrink-0"
                            />
                          </label>
                        </div>
                      </div>

                      {settingsSavedMsg && (
                        <div
                          className={`p-2.5 rounded-xl text-xs font-bold border ${
                            settingsSavedMsg.type === 'ok'
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                              : 'bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                          }`}
                        >
                          {settingsSavedMsg.msg}
                        </div>
                      )}

                      <div className="flex justify-end pt-1">
                        <button
                          type="submit"
                          disabled={settingsBusy}
                          className="min-h-[42px] px-5 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white rounded-xl text-xs font-black flex items-center gap-2 cursor-pointer shadow-sm"
                          id="btn-save-charity-settings"
                        >
                          {settingsBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                          <span>{tr('ذخیره و اعمال تنظیمات صندوق برای همه', 'حفظ وتطبيق إعدادات الصندوق للجميع', 'Save Settings Globally')}</span>
                        </button>
                      </div>
                    </div>
                  </form>
                )}
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
}
