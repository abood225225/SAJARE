import {
  CharityFundBucket,
  CharityFundMember,
  CharityFundSettings,
  CharityFundTransaction,
  CharityLoanRecord,
} from '../types';

// ============================================================================
// 1. Jalali (Persian Solar Hijri) Calendar Engine - Pure Deterministic Math
// ============================================================================

export const JALALI_MONTH_NAMES: Record<'fa' | 'ar' | 'en', string[]> = {
  fa: [
    'فروردین',
    'اردیبهشت',
    'خرداد',
    'تیر',
    'مرداد',
    'شهریور',
    'مهر',
    'آبان',
    'آذر',
    'دی',
    'بهمن',
    'اسفند',
  ],
  ar: [
    'فروردين',
    'أرديبهشت',
    'خرداد',
    'تير',
    'مرداد',
    'شهريور',
    'مهر',
    'آبان',
    'آذر',
    'دي',
    'بهمن',
    'إسفند',
  ],
  en: [
    'Farvardin',
    'Ordibehesht',
    'Khordad',
    'Tir',
    'Mordad',
    'Shahrivar',
    'Mehr',
    'Aban',
    'Azar',
    'Dey',
    'Bahman',
    'Esfand',
  ],
};

export interface JalaliDateParts {
  jy: number;
  jm: number; // 1..12
  jd: number; // 1..31
  epochMs: number;
}

export function normalizeDigitsToAscii(input: unknown): string {
  const s = String(input ?? '');
  return s
    .replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 1632));
}

export function localizeNum(val: string | number, lang: 'fa' | 'ar' | 'en'): string {
  const s = String(val ?? '');
  if (lang === 'en') return s;
  const digits = lang === 'ar' ? '٠١٢٣٤٥٦٧٨٩' : '۰۱۲۳۴۵۶۷۸۹';
  return s.replace(/\d/g, (d) => digits[Number(d)] || d);
}

export function gregorianToJalali(gy: number, gm: number, gd: number): [number, number, number] {
  const gdm = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  const gy2 = gm > 2 ? gy + 1 : gy;
  let days =
    355666 +
    365 * gy +
    Math.floor((gy2 + 3) / 4) -
    Math.floor((gy2 + 99) / 100) +
    Math.floor((gy2 + 399) / 400) +
    gd +
    gdm[gm - 1];
  let jy = -1595 + 33 * Math.floor(days / 12053);
  days %= 12053;
  jy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) {
    jy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }
  const jm = days < 186 ? 1 + Math.floor(days / 31) : 7 + Math.floor((days - 186) / 30);
  const jd = 1 + (days < 186 ? days % 31 : (days - 186) % 30);
  return [jy, jm, jd];
}

export function jalaliToGregorian(jy: number, jm: number, jd: number): [number, number, number] {
  const jyBase = jy + 1595;
  let days =
    -355668 +
    365 * jyBase +
    Math.floor(jyBase / 33) * 8 +
    Math.floor(((jyBase % 33) + 3) / 4) +
    jd +
    (jm < 7 ? (jm - 1) * 31 : (jm - 7) * 30 + 186);
  let gy = 400 * Math.floor(days / 146097);
  days %= 146097;
  if (days > 36524) {
    days -= 1;
    gy += 100 * Math.floor(days / 36524);
    days %= 36524;
    if (days >= 365) days += 1;
  }
  gy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) {
    gy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }
  let gd = days + 1;
  const salA = [
    0,
    31,
    (gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0 ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ];
  let gm = 0;
  for (gm = 1; gm <= 12; gm++) {
    const v = salA[gm];
    if (gd <= v) break;
    gd -= v;
  }
  return [gy, gm, gd];
}

export function isJalaliLeapYear(jy: number): boolean {
  const mod = (((jy - 474) % 2820) + 2820) % 2820;
  const r = (((mod + 474) * 682) % 2816);
  return r < 682;
}

export function daysInJalaliMonth(jy: number, jm: number): number {
  if (jm <= 6) return 31;
  if (jm <= 11) return 30;
  return isJalaliLeapYear(jy) ? 30 : 29;
}

export function jalaliPartsToEpochMs(jy: number, jm: number, jd: number): number {
  const [gy, gm, gd] = jalaliToGregorian(jy, jm, jd);
  return new Date(gy, gm - 1, gd, 12, 0, 0, 0).getTime();
}

export function getCurrentJalaliParts(): JalaliDateParts {
  const now = new Date();
  const [jy, jm, jd] = gregorianToJalali(now.getFullYear(), now.getMonth() + 1, now.getDate());
  return {
    jy,
    jm,
    jd,
    epochMs: new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0, 0).getTime(),
  };
}

export function parseAnyDateToJalali(dateStr?: string, fallbackIso?: string): JalaliDateParts {
  const ascii = normalizeDigitsToAscii(dateStr || '').trim();
  const match = ascii.match(/(\d{3,4})[\/\-.\s](\d{1,2})[\/\-.\s](\d{1,2})/);
  if (match) {
    const y = Number(match[1]);
    const m = Math.max(1, Math.min(12, Number(match[2])));
    const d = Math.max(1, Math.min(31, Number(match[3])));
    if (y >= 1200 && y <= 1650) {
      const clampedD = Math.min(d, daysInJalaliMonth(y, m));
      return {
        jy: y,
        jm: m,
        jd: clampedD,
        epochMs: jalaliPartsToEpochMs(y, m, clampedD),
      };
    }
    if (y >= 1700 && y <= 2300) {
      const [jy, jm, jd] = gregorianToJalali(y, m, d);
      return {
        jy,
        jm,
        jd,
        epochMs: new Date(y, m - 1, d, 12, 0, 0, 0).getTime(),
      };
    }
  }

  const fbDate = fallbackIso ? new Date(fallbackIso) : new Date();
  if (!Number.isNaN(fbDate.getTime())) {
    const [jy, jm, jd] = gregorianToJalali(fbDate.getFullYear(), fbDate.getMonth() + 1, fbDate.getDate());
    return {
      jy,
      jm,
      jd,
      epochMs: new Date(fbDate.getFullYear(), fbDate.getMonth(), fbDate.getDate(), 12, 0, 0, 0).getTime(),
    };
  }
  return getCurrentJalaliParts();
}

export function addJalaliMonths(jy: number, jm: number, jd: number, monthsToAdd: number): JalaliDateParts {
  const totalMonths = jy * 12 + (jm - 1) + monthsToAdd;
  const nextJy = Math.floor(totalMonths / 12);
  const nextJm = (totalMonths % 12) + 1;
  const nextJd = Math.max(1, Math.min(jd, daysInJalaliMonth(nextJy, nextJm)));
  return {
    jy: nextJy,
    jm: nextJm,
    jd: nextJd,
    epochMs: jalaliPartsToEpochMs(nextJy, nextJm, nextJd),
  };
}

export function formatJalaliYmd(jy: number, jm: number, jd: number, lang: 'fa' | 'ar' | 'en'): string {
  const mm = String(jm).padStart(2, '0');
  const dd = String(jd).padStart(2, '0');
  return localizeNum(`${jy}/${mm}/${dd}`, lang);
}

// ============================================================================
// 2. Segregated Fund Accounting (حساب قرض‌الحسنه vs حساب زکات و خیرات)
// ============================================================================

export function resolveTxFundBucket(tx: Pick<CharityFundTransaction, 'type' | 'fundBucket'>): CharityFundBucket {
  if (tx.fundBucket === 'qard' || tx.fundBucket === 'zakat') return tx.fundBucket;
  if (tx.type === 'membership_dues' || tx.type === 'loan_disbursement' || tx.type === 'loan_repayment') {
    return 'qard';
  }
  return 'zakat';
}

export interface SegregatedBalanceSummary {
  qardInflow: number;
  qardOutflow: number;
  qardAvailableBalance: number;
  zakatInflow: number;
  zakatOutflow: number;
  zakatAvailableBalance: number;
  qardExpensesOutflow: number;
  zakatExpensesOutflow: number;
}

export function computeSegregatedBalances(
  approvedTx: CharityFundTransaction[],
  effectiveLoanDisbursed: number,
  effectiveRepaid: number,
  totalMembershipInflow: number,
  totalDonationsInflow: number
): SegregatedBalanceSummary {
  const qardOtherExpenses = approvedTx
    .filter((t) => t.type === 'fund_expense' && resolveTxFundBucket(t) === 'qard')
    .reduce((acc, t) => acc + (Number(t.amount) || 0), 0);

  const zakatGrantsAndExpenses = approvedTx
    .filter(
      (t) =>
        t.type === 'charity_grant' ||
        (t.type === 'fund_expense' && resolveTxFundBucket(t) !== 'qard')
    )
    .reduce((acc, t) => acc + (Number(t.amount) || 0), 0);

  const qardInflow = totalMembershipInflow + effectiveRepaid;
  const qardOutflow = effectiveLoanDisbursed + qardOtherExpenses;
  const qardAvailableBalance = qardInflow - qardOutflow;

  const zakatInflow = totalDonationsInflow;
  const zakatOutflow = zakatGrantsAndExpenses;
  const zakatAvailableBalance = zakatInflow - zakatOutflow;

  return {
    qardInflow,
    qardOutflow,
    qardAvailableBalance,
    zakatInflow,
    zakatOutflow,
    zakatAvailableBalance,
    qardExpensesOutflow: qardOtherExpenses,
    zakatExpensesOutflow: zakatGrantsAndExpenses,
  };
}

// ============================================================================
// 3. Confidentiality, Public Dignity Sanitization & Committee Helpers
// ============================================================================

export function isTxConfidential(
  tx: Pick<CharityFundTransaction, 'type' | 'isConfidential'>,
  charitySettings?: Partial<CharityFundSettings> | null
): boolean {
  if (typeof tx.isConfidential === 'boolean') return tx.isConfidential;
  if (tx.type === 'charity_grant') return true;
  const maskLoans = charitySettings?.publicReportSections?.maskLoanBorrowersInPublic !== false;
  if (maskLoans && (tx.type === 'loan_disbursement' || tx.type === 'loan_repayment')) {
    return true;
  }
  return false;
}

export function isCommitteeFullyApproved(tx: CharityFundTransaction): boolean {
  const c = tx.investigationCommittee;
  if (!c) return false;
  return Boolean(
    c.firstApproved &&
      c.secondApproved &&
      c.firstApprover &&
      c.firstApprover.trim() &&
      c.secondApprover &&
      c.secondApprover.trim()
  );
}

export function sanitizeCharityTransactionPublic(
  tx: CharityFundTransaction,
  charitySettings?: Partial<CharityFundSettings> | null
): CharityFundTransaction {
  const maskedCommittee = tx.investigationCommittee
    ? {
        firstApproved: Boolean(tx.investigationCommittee.firstApproved),
        secondApproved: Boolean(tx.investigationCommittee.secondApproved),
        ...(tx.investigationCommittee.verifiedAt ? { verifiedAt: tx.investigationCommittee.verifiedAt } : {}),
        ...(tx.investigationCommittee.firstApprover ? { firstApprover: tx.investigationCommittee.firstApprover } : {}),
        ...(tx.investigationCommittee.secondApprover ? { secondApprover: tx.investigationCommittee.secondApprover } : {}),
      }
    : undefined;

  if (!isTxConfidential(tx, charitySettings)) {
    return maskedCommittee ? { ...tx, investigationCommittee: maskedCommittee } : { ...tx };
  }

  const fallbackCode = String(tx.confidentialCaseCode || tx.id || '0000').slice(-4).toUpperCase();
  const isLoan = tx.type === 'loan_disbursement' || tx.type === 'loan_repayment';
  const defaultTitle = isLoan
    ? tx.type === 'loan_disbursement'
      ? 'اعطای قرض‌الحسنه به عضو (محفوظ)'
      : 'بازپرداخت قسط قرض‌الحسنه (محفوظ)'
    : 'کمک مومنانه و اکرام محرمانه';

  return {
    id: tx.id,
    type: tx.type,
    fundBucket: resolveTxFundBucket(tx),
    amount: Math.max(0, Math.floor(Number(tx.amount) || 0)),
    dateStr: tx.dateStr,
    paymentMethod: tx.paymentMethod,
    planAtPayment: tx.planAtPayment,
    status: tx.status,
    loanId: tx.loanId,
    isConfidential: true,
    publicCategoryTitle: tx.publicCategoryTitle?.trim() || defaultTitle,
    confidentialCaseCode: fallbackCode,
    ...(maskedCommittee ? { investigationCommittee: maskedCommittee } : {}),
    createdAt: tx.createdAt,
    ...(tx.updatedAt ? { updatedAt: tx.updatedAt } : {}),
  };
}

export function sanitizeCharityLoanPublic(
  loan: CharityLoanRecord,
  charitySettings?: Partial<CharityFundSettings> | null
): CharityLoanRecord {
  const maskLoans = charitySettings?.publicReportSections?.maskLoanBorrowersInPublic !== false;
  const shouldMask = loan.isConfidential !== false && (maskLoans || loan.isConfidential === true);
  if (!shouldMask) {
    return { ...loan };
  }
  const code = String(loan.confidentialCaseCode || loan.id || '0000').slice(-4).toUpperCase();
  const maskedTitle =
    loan.type === 'grant'
      ? `پرونده کمک بلاعوض #${code}`
      : loan.type === 'loan'
      ? `پرونده وام #${code}`
      : `پرونده قرض‌الحسنه #${code}`;
  return {
    id: loan.id,
    borrowerName: maskedTitle,
    type: loan.type,
    principalAmount: Math.max(0, Math.floor(Number(loan.principalAmount) || 0)),
    paidAmount: Math.max(0, Math.floor(Number(loan.paidAmount) || 0)),
    installmentCount: loan.type === 'grant' ? 0 : Math.max(1, Math.floor(Number(loan.installmentCount) || 12)),
    monthlyInstallmentAmount: loan.type === 'grant' ? 0 : Math.max(0, Math.floor(Number(loan.monthlyInstallmentAmount) || 0)),
    startDate: loan.startDate,
    status: loan.status,
    isConfidential: true,
    confidentialCaseCode: code,
    createdAt: loan.createdAt,
    ...(loan.updatedAt ? { updatedAt: loan.updatedAt } : {}),
  };
}

export interface AnonymousAidCategorySummary {
  categoryTitle: string;
  count: number;
  totalAmount: number;
  sharePercent: number;
  committeeVerifiedCount: number;
}

export function buildAnonymousAidCategorySummary(
  transactions: CharityFundTransaction[],
  lang: 'fa' | 'ar' | 'en' = 'fa',
  includeFundExpenses = false
): { totalAidAmount: number; totalCaseCount: number; categories: AnonymousAidCategorySummary[] } {
  const approvedGrants = transactions.filter(
    (t) =>
      t.status === 'approved' &&
      (t.type === 'charity_grant' || (includeFundExpenses && t.type === 'fund_expense'))
  );

  const defaultCat =
    lang === 'en'
      ? 'Confidential Charitable Aid'
      : lang === 'ar'
      ? 'مساعدة خيرية سرية'
      : 'سایر اکرام و کمک‌های مومنانه';

  const byCat = new Map<string, { count: number; totalAmount: number; committeeVerifiedCount: number }>();
  let totalAidAmount = 0;

  for (const tx of approvedGrants) {
    const amt = Math.max(0, Math.floor(Number(tx.amount) || 0));
    totalAidAmount += amt;
    const rawCat = tx.publicCategoryTitle?.trim();
    const catTitle =
      rawCat ||
      (tx.type === 'fund_expense'
        ? lang === 'en'
          ? 'Fund Operational Expenses'
          : lang === 'ar'
          ? 'نفقات تشغيلية للصندوق'
          : 'هزینه‌های اجرایی و خیریه عمومی'
        : defaultCat);

    const prev = byCat.get(catTitle) || { count: 0, totalAmount: 0, committeeVerifiedCount: 0 };
    prev.count += 1;
    prev.totalAmount += amt;
    if (isCommitteeFullyApproved(tx)) prev.committeeVerifiedCount += 1;
    byCat.set(catTitle, prev);
  }

  const categories: AnonymousAidCategorySummary[] = Array.from(byCat.entries())
    .map(([categoryTitle, st]) => ({
      categoryTitle,
      count: st.count,
      totalAmount: st.totalAmount,
      sharePercent: totalAidAmount > 0 ? Math.round((st.totalAmount / totalAidAmount) * 1000) / 10 : 0,
      committeeVerifiedCount: st.committeeVerifiedCount,
    }))
    .sort((a, b) => b.totalAmount - a.totalAmount);

  return {
    totalAidAmount,
    totalCaseCount: approvedGrants.length,
    categories,
  };
}

export function buildPublicTxLabel(
  tx: CharityFundTransaction,
  lang: 'fa' | 'ar' | 'en',
  charitySettings?: Partial<CharityFundSettings> | null
): { title: string; notes: string } {
  if (!isTxConfidential(tx, charitySettings)) {
    return {
      title: tx.memberName || '—',
      notes: tx.notes || '—',
    };
  }
  const code = tx.confidentialCaseCode?.trim() || tx.id.slice(-4).toUpperCase();
  const casePrefix = lang === 'en' ? 'Case #' : lang === 'ar' ? 'ملف #' : 'پرونده کد ';

  if (tx.type === 'loan_disbursement' || tx.type === 'loan_repayment') {
    const loanTitle =
      tx.publicCategoryTitle?.trim() ||
      (tx.type === 'loan_disbursement'
        ? lang === 'en'
          ? 'Qard al-Hasan Loan Disbursement'
          : lang === 'ar'
          ? 'صرف قرض حسن'
          : 'اعطای تسهیلات قرض‌الحسنه'
        : lang === 'en'
        ? 'Qard al-Hasan Installment Repayment'
        : lang === 'ar'
        ? 'سداد قسط قرض حسن'
        : 'بازپرداخت قسط قرض‌الحسنه');
    const loanNote =
      lang === 'en'
        ? 'Borrower identity protected for dignity'
        : lang === 'ar'
        ? 'هوية المقترض محمية حفظاً للكرامة'
        : 'هویت وام‌گیرنده جهت حفظ آبرو محفوظ است';
    return {
      title: `${loanTitle} (${casePrefix}${localizeNum(code, lang)})`,
      notes: loanNote,
    };
  }

  const cat =
    tx.publicCategoryTitle?.trim() ||
    (lang === 'en'
      ? 'Confidential Charitable Aid'
      : lang === 'ar'
      ? 'مساعدة خيرية سرية'
      : 'اکرام و کمک مومنانه محرمانه');
  const committeeNote = isCommitteeFullyApproved(tx)
    ? lang === 'en'
      ? 'Verified by 2-member investigation committee'
      : lang === 'ar'
      ? 'معتمدة من لجنة التحقيق الثنائية'
      : 'تاییدشده توسط کمیته تحقیق ۲ نفره'
    : lang === 'en'
    ? 'Confidential clan grant'
    : lang === 'ar'
    ? 'منحة عائلية سرية'
    : 'پرداخت محرمانه با حفظ کرامت';
  return {
    title: `${cat} (${casePrefix}${localizeNum(code, lang)})`,
    notes: committeeNote,
  };
}


// ============================================================================
// 4. Loan Installment Schedule & Overdue Alert Engine + WhatsApp/SMS
// ============================================================================

export type InstallmentRowStatus = 'paid' | 'overdue' | 'due_soon' | 'upcoming';

export interface LoanInstallmentRow {
  installmentNumber: number;
  jy: number;
  jm: number;
  jd: number;
  dueDateStr: string;
  dueEpochMs: number;
  amountDue: number;
  paidAllocated: number;
  remainingForInstallment: number;
  status: InstallmentRowStatus;
  daysOverdue: number;
  daysUntilDue: number;
}

export interface LoanScheduleSummary {
  items: LoanInstallmentRow[];
  nextUnpaidInstallment: LoanInstallmentRow | null;
  overdueCount: number;
  overdueAmount: number;
  dueSoonCount: number;
  maxDaysOverdue: number;
}

export function generateLoanInstallmentSchedule(
  loan: CharityLoanRecord,
  preferredDueDay: number = 5,
  lang: 'fa' | 'ar' | 'en' = 'fa'
): LoanScheduleSummary {
  const startParts = parseAnyDateToJalali(loan.startDate, loan.createdAt);
  const dueDayPref = preferredDueDay >= 1 && preferredDueDay <= 31 ? preferredDueDay : startParts.jd;
  const count = Math.max(1, Math.min(240, Math.floor(Number(loan.installmentCount) || 12)));
  const principal = Math.max(0, Math.floor(Number(loan.principalAmount) || 0));
  const stdMonthly =
    Number(loan.monthlyInstallmentAmount) > 0
      ? Math.floor(Number(loan.monthlyInstallmentAmount))
      : Math.ceil(principal / count);

  const today = getCurrentJalaliParts();
  const msPerDay = 86_400_000;

  let remainingPaidPool = Math.max(0, Math.floor(Number(loan.paidAmount) || 0));
  let allocatedCumulative = 0;

  const items: LoanInstallmentRow[] = [];
  let overdueCount = 0;
  let overdueAmount = 0;
  let dueSoonCount = 0;
  let maxDaysOverdue = 0;
  let nextUnpaidInstallment: LoanInstallmentRow | null = null;

  for (let i = 1; i <= count; i++) {
    const dueParts = addJalaliMonths(startParts.jy, startParts.jm, dueDayPref, i);
    const remainingPrincipalToDistribute = Math.max(0, principal - allocatedCumulative);
    const amountDue =
      i === count ? remainingPrincipalToDistribute : Math.min(stdMonthly, remainingPrincipalToDistribute);
    allocatedCumulative += amountDue;

    const paidForThis = Math.min(amountDue, remainingPaidPool);
    remainingPaidPool = Math.max(0, remainingPaidPool - paidForThis);
    const rem = Math.max(0, amountDue - paidForThis);

    const diffDays = Math.round((today.epochMs - dueParts.epochMs) / msPerDay);
    const daysOverdue = rem > 0 && diffDays > 0 ? diffDays : 0;
    const daysUntilDue = rem > 0 && diffDays <= 0 ? Math.abs(diffDays) : 0;

    let status: InstallmentRowStatus = 'upcoming';
    if (rem <= 0 || loan.status === 'settled') {
      status = 'paid';
    } else if (diffDays > 0) {
      status = 'overdue';
      overdueCount += 1;
      overdueAmount += rem;
      if (diffDays > maxDaysOverdue) maxDaysOverdue = diffDays;
    } else if (daysUntilDue <= 7) {
      status = 'due_soon';
      dueSoonCount += 1;
    }

    const row: LoanInstallmentRow = {
      installmentNumber: i,
      jy: dueParts.jy,
      jm: dueParts.jm,
      jd: dueParts.jd,
      dueDateStr: formatJalaliYmd(dueParts.jy, dueParts.jm, dueParts.jd, lang),
      dueEpochMs: dueParts.epochMs,
      amountDue,
      paidAllocated: paidForThis,
      remainingForInstallment: rem,
      status,
      daysOverdue,
      daysUntilDue,
    };

    if (!nextUnpaidInstallment && rem > 0) {
      nextUnpaidInstallment = row;
    }
    items.push(row);
  }

  return {
    items,
    nextUnpaidInstallment,
    overdueCount,
    overdueAmount,
    dueSoonCount,
    maxDaysOverdue,
  };
}

export interface OverdueOrDueLoanAlert {
  loan: CharityLoanRecord;
  member?: CharityFundMember;
  phone: string;
  schedule: LoanScheduleSummary;
  focusInstallment: LoanInstallmentRow;
  isOverdue: boolean;
}

export function collectOverdueAndDueLoans(
  loans: CharityLoanRecord[],
  charityMembers: CharityFundMember[],
  preferredDueDay: number = 5,
  lang: 'fa' | 'ar' | 'en' = 'fa'
): OverdueOrDueLoanAlert[] {
  const memberById = new Map<string, CharityFundMember>();
  const memberByName = new Map<string, CharityFundMember>();
  charityMembers.forEach((m) => {
    memberById.set(m.id, m);
    if (m.fullName) memberByName.set(m.fullName.trim().toLowerCase(), m);
  });

  const alerts: OverdueOrDueLoanAlert[] = [];
  for (const loan of loans) {
    if (loan.status !== 'active' || loan.type === 'grant') continue;
    const sched = generateLoanInstallmentSchedule(loan, preferredDueDay, lang);
    if (sched.overdueCount === 0 && sched.dueSoonCount === 0) continue;
    const focus = sched.nextUnpaidInstallment;
    if (!focus) continue;

    const linkedMem =
      (loan.borrowerMemberId ? memberById.get(loan.borrowerMemberId) : undefined) ||
      memberByName.get((loan.borrowerName || '').trim().toLowerCase());
    alerts.push({
      loan,
      member: linkedMem,
      phone: linkedMem?.phone || '',
      schedule: sched,
      focusInstallment: focus,
      isOverdue: sched.overdueCount > 0,
    });
  }

  return alerts.sort((a, b) => {
    if (a.isOverdue !== b.isOverdue) return a.isOverdue ? -1 : 1;
    return b.schedule.maxDaysOverdue - a.schedule.maxDaysOverdue;
  });
}

export function normalizePhoneForWhatsApp(rawPhone?: string): string {
  const digits = normalizeDigitsToAscii(rawPhone || '').replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) return digits.slice(2);
  if (digits.startsWith('09') && digits.length === 11) return `98${digits.slice(1)}`;
  if (digits.startsWith('9') && digits.length === 10) return `98${digits}`;
  return digits;
}

export function buildInstallmentReminderMessage(params: {
  fundName: string;
  borrowerName: string;
  installmentNumber: number;
  dueDateStr: string;
  amount: number;
  currency: string;
  isOverdue: boolean;
  daysOverdue: number;
  cardNumber?: string;
  lang: 'fa' | 'ar' | 'en';
}): string {
  const { fundName, borrowerName, installmentNumber, dueDateStr, amount, currency, isOverdue, daysOverdue, cardNumber, lang } =
    params;
  const amtFmt = `${Math.max(0, Math.round(amount)).toLocaleString(lang === 'en' ? 'en-US' : 'fa-IR')} ${currency}`;
  if (lang === 'en') {
    return `Salam ${borrowerName},\nFriendly reminder from ${fundName}: Installment #${installmentNumber} (${amtFmt}) ${
      isOverdue ? `was due on ${dueDateStr} (${daysOverdue} days overdue)` : `is due on ${dueDateStr}`
    }.${cardNumber ? `\nCard: ${cardNumber}` : ''}\nJazakAllahu Khayran.`;
  }
  const statusPhrase = isOverdue
    ? `به سررسید ${dueDateStr} (${localizeNum(daysOverdue, lang)} روز تاخیر)`
    : `به سررسید ${dueDateStr}`;
  return `سلام و احترام جناب ${borrowerName} گرامی؛\nیادآوری محترمانه از طرف ${fundName}:\nقسط شماره ${localizeNum(
    installmentNumber,
    lang
  )} تسهیلات قرض‌الحسنه به مبلغ ${amtFmt} ${statusPhrase} جهت واریز اعلام می‌گردد.${
    cardNumber ? `\nشماره کارت صندوق: ${cardNumber}` : ''
  }\nپس از واریز، لطفاً شماره پیگیری را در سامانه ثبت بفرمایید. با تشکر`;
}

export function buildWhatsAppReminderUrl(phone: string | undefined, message: string): string {
  const waPhone = normalizePhoneForWhatsApp(phone);
  const encoded = encodeURIComponent(message);
  return waPhone ? `https://wa.me/${waPhone}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export function buildSmsReminderUrl(phone: string | undefined, message: string): string {
  const cleanPhone = normalizeDigitsToAscii(phone || '').replace(/[^\d+]/g, '');
  const encoded = encodeURIComponent(message);
  return cleanPhone ? `sms:${cleanPhone}?body=${encoded}` : `sms:?body=${encoded}`;
}

// ============================================================================
// 5. Member Credit Scoring & Auto Loan Queue Engine
// ============================================================================

export interface MemberLoanPriorityInfo {
  member: CharityFundMember;
  queueRank: number;
  score: number;
  tenureMonths: number;
  duesPaymentsCount: number;
  expectedPeriods: number;
  regularityPct: number;
  totalDuesPaid: number;
  settledLoansCount: number;
  overdueInstallmentsCount: number;
  hasActiveLoan: boolean;
  hasPendingRequest: boolean;
}

export function computeLoanPriorityQueue(
  charityMembers: CharityFundMember[],
  transactions: CharityFundTransaction[],
  loans: CharityLoanRecord[],
  preferredDueDay: number = 5
): MemberLoanPriorityInfo[] {
  const today = getCurrentJalaliParts();
  const norm = (v?: string) => (v || '').trim().replace(/\s+/g, ' ').toLowerCase();
  const idByName = new Map<string, string>();
  charityMembers.forEach((m) => {
    if (m.fullName) idByName.set(norm(m.fullName), m.id);
  });

  const duesTxByMem = new Map<string, CharityFundTransaction[]>();
  for (const tx of transactions) {
    if (tx.status !== 'approved' || tx.type !== 'membership_dues') continue;
    const mId = tx.memberId || (tx.memberName ? idByName.get(norm(tx.memberName)) : undefined);
    if (!mId) continue;
    const arr = duesTxByMem.get(mId) || [];
    arr.push(tx);
    duesTxByMem.set(mId, arr);
  }

  const activeMembers = charityMembers.filter((m) => m.status === 'active');
  const rawList: Omit<MemberLoanPriorityInfo, 'queueRank'>[] = activeMembers.map((m) => {
    const joinParts = parseAnyDateToJalali(m.joinedAt, m.joinedAt);
    const tenureMonths = Math.max(
      1,
      (today.jy - joinParts.jy) * 12 + (today.jm - joinParts.jm) + 1
    );

    const memDues = duesTxByMem.get(m.id) || [];
    const duesPaymentsCount = memDues.length;
    const totalDuesPaid = memDues.reduce((s, t) => s + (Number(t.amount) || 0), 0);

    const expectedPeriods =
      m.membershipPlan === 'annual' ? Math.max(1, Math.ceil(tenureMonths / 12)) : tenureMonths;
    const regularityPct = Math.min(100, Math.round((duesPaymentsCount / expectedPeriods) * 100));

    const memLoans = loans.filter(
      (l) =>
        l.type !== 'grant' &&
        (l.borrowerMemberId === m.id ||
          (!l.borrowerMemberId && norm(l.borrowerName) === norm(m.fullName)))
    );
    const hasActiveLoan = memLoans.some((l) => l.status === 'active');
    const hasPendingRequest = memLoans.some((l) => l.status === 'requested');
    const settledLoansCount = memLoans.filter((l) => l.status === 'settled').length;

    let overdueInstallmentsCount = 0;
    for (const l of memLoans) {
      if (l.status !== 'active') continue;
      const sched = generateLoanInstallmentSchedule(l, preferredDueDay);
      overdueInstallmentsCount += sched.overdueCount;
    }

    const tenurePts = Math.min(30, tenureMonths * 2);
    const regularityPts = Math.round(regularityPct * 0.4) + Math.min(15, duesPaymentsCount * 2);
    const settledBonus = Math.min(15, settledLoansCount * 8);
    const overduePenalty = overdueInstallmentsCount * 20;
    const score = Math.max(0, Math.min(100, tenurePts + regularityPts + settledBonus - overduePenalty));

    return {
      member: m,
      score,
      tenureMonths,
      duesPaymentsCount,
      expectedPeriods,
      regularityPct,
      totalDuesPaid,
      settledLoansCount,
      overdueInstallmentsCount,
      hasActiveLoan,
      hasPendingRequest,
    };
  });

  rawList.sort((a, b) => {
    // Members without active loan rank ahead of those already holding an active loan
    if (a.hasActiveLoan !== b.hasActiveLoan) return a.hasActiveLoan ? 1 : -1;
    // Higher credit score ranks higher
    if (b.score !== a.score) return b.score - a.score;
    // Earlier join date breaks ties
    return String(a.member.joinedAt).localeCompare(String(b.member.joinedAt));
  });

  return rawList.map((item, idx) => ({
    ...item,
    queueRank: idx + 1,
  }));
}

// ============================================================================
// 6. Jalali Annual Closing & Month-by-Month Statement (بستن سال + تراز اعضا)
// ============================================================================

export interface JalaliMonthlyLedgerRow {
  monthIndex: number; // 1..12
  duesInflow: number;
  zakatInflow: number;
  repaymentsInflow: number;
  loansOutflow: number;
  grantsAndExpensesOutflow: number;
  netMonthlyDelta: number;
}

export interface MemberMonthlyDebitCreditRow {
  member: CharityFundMember;
  monthlyDuesPaid: number[]; // length 12 (indices 0..11 for Farvardin..Esfand)
  monthlyDuesExpected: number[]; // length 12 (indices 0..11 expected commitment in each month)
  totalDuesPaidInYear: number;
  expectedDuesInYear: number;
  /** Annual membership quorum target for this member in the selected year */
  annualQuota: number;
  /** True when totalDuesPaidInYear >= annualQuota (no further debt in that year) */
  hasReachedAnnualQuota: boolean;
  /** Number of months in the year with recorded dues payments (max 12 installment view) */
  installmentsPaidCount: number;
  /** Positive remaining dues owed to reach annual quorum (0 once reached) */
  duesRemainingBalance: number;
  /** <= 0 (0 = settled, negative = overdue dues; extra payments never generate credit) */
  duesBalanceDelta: number;
  donationsInYear: number;
  repaymentsInYear: number;
  activeLoanRemainingBalance: number;
}

export interface MemberMonthlyDonationRow {
  member: CharityFundMember;
  monthlyDonationsPaid: number[]; // length 12 (Farvardin..Esfand)
  totalDonationsInYear: number;
  donationsCountInYear: number;
  hasAnyDonationInYear: boolean;
}

export interface MemberMonthlyLoanCell {
  monthIndex: number; // 1..12
  disbursedInMonth: number;
  repaidInMonth: number;
  scheduledDueInMonth: number;
  endOfMonthRemainingBalance: number;
}

export interface MemberMonthlyLoanLedgerRow {
  member: CharityFundMember;
  hasAnyLoanHistory: boolean;
  activeLoanCount: number;
  settledLoanCount: number;
  openingLoanBalance: number;
  yearDisbursedTotal: number;
  yearRepaidTotal: number;
  currentTotalRemainingBalance: number;
  overdueInstallmentCount: number;
  monthlyLoanCells: MemberMonthlyLoanCell[]; // length 12 (Farvardin..Esfand)
}

export interface JalaliAnnualStatement {
  selectedYear: number;
  availableYears: number[];
  openingQardBalance: number;
  openingZakatBalance: number;
  openingTotalBalance: number;
  yearDuesInflow: number;
  yearZakatInflow: number;
  yearRepaymentsInflow: number;
  yearLoansDisbursed: number;
  yearGrantsOutflow: number;
  yearExpensesOutflow: number;
  yearTotalInflow: number;
  yearTotalOutflow: number;
  closingQardBalance: number;
  closingZakatBalance: number;
  closingTotalBalance: number;
  monthlyRows: JalaliMonthlyLedgerRow[];
  /** Purely Membership Dues Debit/Remaining (month-by-month) */
  memberRows: MemberMonthlyDebitCreditRow[];
  /** Completely Separated Loans & Installments Ledger (month-by-month) */
  memberLoanRows: MemberMonthlyLoanLedgerRow[];
  /** Completely Separated Zakat, Sadaqah & Voluntary Charity Ledger (month-by-month) */
  memberDonationRows: MemberMonthlyDonationRow[];
  nonMemberMonthlyDonations: number[]; // length 12
  nonMemberZakatInflowInYear: number;
}

export function buildJalaliAnnualStatement(
  charityMembers: CharityFundMember[],
  transactions: CharityFundTransaction[],
  loans: CharityLoanRecord[],
  settings: CharityFundSettings,
  requestedYear?: number
): JalaliAnnualStatement {
  const currentJalali = getCurrentJalaliParts();
  const approvedTx = transactions.filter((t) => t.status === 'approved');
  const issuedLoans = loans.filter((l) => l.type !== 'grant' && (l.status === 'active' || l.status === 'settled'));

  const yearsSet = new Set<number>([currentJalali.jy]);
  for (const tx of approvedTx) {
    const parts = parseAnyDateToJalali(tx.dateStr, tx.createdAt);
    yearsSet.add(parts.jy);
  }
  for (const l of issuedLoans) {
    const parts = parseAnyDateToJalali(l.startDate, l.createdAt);
    yearsSet.add(parts.jy);
  }
  const availableYears = Array.from(yearsSet).sort((a, b) => b - a);
  const selectedYear =
    requestedYear && yearsSet.has(requestedYear) ? requestedYear : currentJalali.jy;

  let openingQard = 0;
  let openingZakat = 0;

  let yearDuesInflow = 0;
  let yearZakatInflow = 0;
  let yearRepaymentsInflow = 0;
  let yearLoansDisbursed = 0;
  let yearGrantsOutflow = 0;
  let yearExpensesOutflow = 0;

  const monthlyRows: JalaliMonthlyLedgerRow[] = Array.from({ length: 12 }, (_, idx) => ({
    monthIndex: idx + 1,
    duesInflow: 0,
    zakatInflow: 0,
    repaymentsInflow: 0,
    loansOutflow: 0,
    grantsAndExpensesOutflow: 0,
    netMonthlyDelta: 0,
  }));

  const norm = (v?: string) => (v || '').trim().replace(/\s+/g, ' ').toLowerCase();
  const memberById = new Map<string, CharityFundMember>();
  const idByName = new Map<string, string>();
  charityMembers.forEach((m) => {
    memberById.set(m.id, m);
    if (m.fullName) idByName.set(norm(m.fullName), m.id);
  });

  const loanById = new Map<string, CharityLoanRecord>();
  loans.forEach((l) => loanById.set(l.id, l));

  const resolveMemberIdForLoan = (l: CharityLoanRecord): string | undefined => {
    if (l.borrowerMemberId && memberById.has(l.borrowerMemberId)) return l.borrowerMemberId;
    if (l.borrowerName) return idByName.get(norm(l.borrowerName));
    return undefined;
  };

  const resolveMemberIdForTx = (tx: CharityFundTransaction): string | undefined => {
    if (tx.memberId && memberById.has(tx.memberId)) return tx.memberId;
    if (tx.memberName) {
      const byN = idByName.get(norm(tx.memberName));
      if (byN) return byN;
    }
    if (tx.loanId && loanById.has(tx.loanId)) {
      return resolveMemberIdForLoan(loanById.get(tx.loanId)!);
    }
    return undefined;
  };

  const memberYearStats = new Map<
    string,
    {
      monthlyDuesPaid: number[];
      monthlyDonationsPaid: number[];
      donationsInYear: number;
      donationsCountInYear: number;
      repaymentsInYear: number;
    }
  >();
  const nonMemberMonthlyDonations = Array(12).fill(0);
  let nonMemberZakatInflowInYear = 0;

  const memberLoanStats = new Map<
    string,
    {
      disbursedBeforeYear: number;
      repaidBeforeYear: number;
      disbursedInMonth: number[];
      repaidInMonth: number[];
      scheduledDueInMonth: number[];
      totalDisbursedTxAllYears: number;
      totalRepaidTxAllYears: number;
      loanIdsWithDisbursementTx: Set<string>;
      repaidByLoanIdTx: Map<string, number>;
    }
  >();

  charityMembers.forEach((m) => {
    memberYearStats.set(m.id, {
      monthlyDuesPaid: Array(12).fill(0),
      monthlyDonationsPaid: Array(12).fill(0),
      donationsInYear: 0,
      donationsCountInYear: 0,
      repaymentsInYear: 0,
    });
    memberLoanStats.set(m.id, {
      disbursedBeforeYear: 0,
      repaidBeforeYear: 0,
      disbursedInMonth: Array(12).fill(0),
      repaidInMonth: Array(12).fill(0),
      scheduledDueInMonth: Array(12).fill(0),
      totalDisbursedTxAllYears: 0,
      totalRepaidTxAllYears: 0,
      loanIdsWithDisbursementTx: new Set<string>(),
      repaidByLoanIdTx: new Map<string, number>(),
    });
  });

  for (const tx of approvedTx) {
    const parts = parseAnyDateToJalali(tx.dateStr, tx.createdAt);
    const amt = Math.max(0, Number(tx.amount) || 0);
    const bucket = resolveTxFundBucket(tx);
    const isInflow =
      tx.type === 'membership_dues' ||
      tx.type === 'charity_donation' ||
      tx.type === 'loan_repayment';

    const resolvedMemId = resolveMemberIdForTx(tx);
    if (resolvedMemId && memberLoanStats.has(resolvedMemId)) {
      const lst = memberLoanStats.get(resolvedMemId)!;
      if (tx.type === 'loan_disbursement') {
        lst.totalDisbursedTxAllYears += amt;
        if (tx.loanId) lst.loanIdsWithDisbursementTx.add(tx.loanId);
        if (parts.jy < selectedYear) lst.disbursedBeforeYear += amt;
        else if (parts.jy === selectedYear) lst.disbursedInMonth[parts.jm - 1] += amt;
      } else if (tx.type === 'loan_repayment') {
        lst.totalRepaidTxAllYears += amt;
        if (tx.loanId) {
          lst.repaidByLoanIdTx.set(tx.loanId, (lst.repaidByLoanIdTx.get(tx.loanId) || 0) + amt);
        }
        if (parts.jy < selectedYear) lst.repaidBeforeYear += amt;
        else if (parts.jy === selectedYear) lst.repaidInMonth[parts.jm - 1] += amt;
      }
    }

    if (parts.jy < selectedYear) {
      const signed = isInflow ? amt : -amt;
      if (bucket === 'qard') openingQard += signed;
      else openingZakat += signed;
      continue;
    }

    if (parts.jy !== selectedYear) continue;

    const mRow = monthlyRows[parts.jm - 1];
    if (tx.type === 'membership_dues') {
      yearDuesInflow += amt;
      mRow.duesInflow += amt;
      mRow.netMonthlyDelta += amt;
    } else if (tx.type === 'charity_donation') {
      yearZakatInflow += amt;
      mRow.zakatInflow += amt;
      mRow.netMonthlyDelta += amt;
    } else if (tx.type === 'loan_repayment') {
      yearRepaymentsInflow += amt;
      mRow.repaymentsInflow += amt;
      mRow.netMonthlyDelta += amt;
    } else if (tx.type === 'loan_disbursement') {
      yearLoansDisbursed += amt;
      mRow.loansOutflow += amt;
      mRow.netMonthlyDelta -= amt;
    } else if (tx.type === 'charity_grant') {
      yearGrantsOutflow += amt;
      mRow.grantsAndExpensesOutflow += amt;
      mRow.netMonthlyDelta -= amt;
    } else if (tx.type === 'fund_expense') {
      yearExpensesOutflow += amt;
      mRow.grantsAndExpensesOutflow += amt;
      mRow.netMonthlyDelta -= amt;
    }

    if (resolvedMemId && memberYearStats.has(resolvedMemId)) {
      const st = memberYearStats.get(resolvedMemId)!;
      if (tx.type === 'membership_dues') {
        st.monthlyDuesPaid[parts.jm - 1] += amt;
      } else if (tx.type === 'charity_donation') {
        st.monthlyDonationsPaid[parts.jm - 1] += amt;
        st.donationsInYear += amt;
        st.donationsCountInYear += 1;
      } else if (tx.type === 'loan_repayment') {
        st.repaymentsInYear += amt;
      }
    } else if (tx.type === 'charity_donation') {
      nonMemberMonthlyDonations[parts.jm - 1] += amt;
      nonMemberZakatInflowInYear += amt;
    }
  }

  // Reconcile loans created/paid directly via loan records (e.g. without explicit tx rows)
  const loansByMemberId = new Map<string, CharityLoanRecord[]>();
  charityMembers.forEach((m) => loansByMemberId.set(m.id, []));
  for (const l of loans) {
    const mId = resolveMemberIdForLoan(l);
    if (mId && loansByMemberId.has(mId)) {
      loansByMemberId.get(mId)!.push(l);
    }
  }

  for (const m of charityMembers) {
    const lst = memberLoanStats.get(m.id)!;
    const mLoans = (loansByMemberId.get(m.id) || []).filter(
      (l) => l.type !== 'grant' && (l.status === 'active' || l.status === 'settled')
    );
    const totalPrincipalForMember = mLoans.reduce((s, l) => s + Math.max(0, Number(l.principalAmount) || 0), 0);
    const totalPaidForMember = mLoans.reduce((s, l) => s + Math.max(0, Number(l.paidAmount) || 0), 0);

    // If a loan lacks a matching loan_disbursement tx and total tx disbursements are short of total principals, add fallback at loan.startDate
    let remainingPrincipalGap = Math.max(0, totalPrincipalForMember - lst.totalDisbursedTxAllYears);
    if (remainingPrincipalGap > 0) {
      for (const l of mLoans) {
        if (lst.loanIdsWithDisbursementTx.has(l.id)) continue;
        const p = Math.min(remainingPrincipalGap, Math.max(0, Number(l.principalAmount) || 0));
        if (p <= 0) continue;
        const lStart = parseAnyDateToJalali(l.startDate, l.createdAt);
        if (lStart.jy < selectedYear) lst.disbursedBeforeYear += p;
        else if (lStart.jy === selectedYear) lst.disbursedInMonth[lStart.jm - 1] += p;
        remainingPrincipalGap -= p;
        if (remainingPrincipalGap <= 0) break;
      }
    }

    // If loan.paidAmount exceeds recorded loan_repayment tx, attribute delta to loan.updatedAt || loan.startDate
    let remainingPaidGap = Math.max(0, totalPaidForMember - lst.totalRepaidTxAllYears);
    if (remainingPaidGap > 0) {
      for (const l of mLoans) {
        const recPaid = Math.max(0, Number(l.paidAmount) || 0);
        const txPaid = lst.repaidByLoanIdTx.get(l.id) || 0;
        const unlogged = Math.min(remainingPaidGap, Math.max(0, recPaid - txPaid));
        if (unlogged <= 0) continue;
        const lPayParts = parseAnyDateToJalali(undefined, l.updatedAt || l.createdAt || undefined);
        const effectiveParts = l.updatedAt ? lPayParts : parseAnyDateToJalali(l.startDate, l.createdAt);
        if (effectiveParts.jy < selectedYear) lst.repaidBeforeYear += unlogged;
        else if (effectiveParts.jy === selectedYear) lst.repaidInMonth[effectiveParts.jm - 1] += unlogged;
        remainingPaidGap -= unlogged;
        if (remainingPaidGap <= 0) break;
      }
    }

    // Scheduled installment amounts falling due in each month of selectedYear
    for (const l of mLoans) {
      const sched = generateLoanInstallmentSchedule(l, settings.monthlyDueDay || 5, 'fa');
      for (const item of sched.items) {
        if (item.jy === selectedYear) {
          lst.scheduledDueInMonth[item.jm - 1] += item.amountDue;
        }
      }
    }
  }

  // Compute Qard vs Zakat deltas during selectedYear
  const yearQardExpenses = approvedTx
    .filter((t) => {
      const parts = parseAnyDateToJalali(t.dateStr, t.createdAt);
      return parts.jy === selectedYear && t.type === 'fund_expense' && resolveTxFundBucket(t) === 'qard';
    })
    .reduce((s, t) => s + (Number(t.amount) || 0), 0);

  const yearZakatExpenses = yearExpensesOutflow - yearQardExpenses;

  const closingQardBalance =
    openingQard + yearDuesInflow + yearRepaymentsInflow - yearLoansDisbursed - yearQardExpenses;
  const closingZakatBalance =
    openingZakat + yearZakatInflow - yearGrantsOutflow - yearZakatExpenses;

  const yearTotalInflow = yearDuesInflow + yearZakatInflow + yearRepaymentsInflow;
  const yearTotalOutflow = yearLoansDisbursed + yearGrantsOutflow + yearExpensesOutflow;

  // Annual quorum rule: membership fee is annual, payable in full or up to 12 installments.
  // Once a member reaches the annual quorum (totalDuesPaidInYear >= annualQuota), they are settled with zero debt.
  const annualQuota =
    (settings.annualFeeAmount || 0) > 0
      ? Number(settings.annualFeeAmount)
      : Math.max(0, (settings.monthlyFeeAmount || 0) * 12);
  const suggestedMonthlyInstallment =
    annualQuota > 0 ? Math.ceil(annualQuota / 12) : Math.max(0, settings.monthlyFeeAmount || 0);

  const memberRows: MemberMonthlyDebitCreditRow[] = charityMembers.map((m) => {
    const st = memberYearStats.get(m.id)!;
    const totalDuesPaidInYear = st.monthlyDuesPaid.reduce((a, b) => a + b, 0);
    const installmentsPaidCount = st.monthlyDuesPaid.filter((v) => v > 0).length;

    const joinParts = parseAnyDateToJalali(m.joinedAt, m.joinedAt);
    const isEligibleForYear = m.status === 'active' && joinParts.jy <= selectedYear && selectedYear <= currentJalali.jy;
    const hasReachedAnnualQuota = annualQuota > 0 && totalDuesPaidInYear >= annualQuota;
    const monthlyDuesExpected = Array(12).fill(0);

    if (isEligibleForYear && !hasReachedAnnualQuota && suggestedMonthlyInstallment > 0) {
      const startMonth = joinParts.jy === selectedYear ? joinParts.jm : 1;
      const endMonth = selectedYear < currentJalali.jy ? 12 : currentJalali.jm;
      for (let monthNum = startMonth; monthNum <= endMonth; monthNum++) {
        monthlyDuesExpected[monthNum - 1] = suggestedMonthlyInstallment;
      }
    }

    const expectedDuesInYear = isEligibleForYear ? annualQuota : 0;

    const activeLoanRemainingBalance = (loansByMemberId.get(m.id) || [])
      .filter((l) => l.type !== 'grant' && l.status === 'active')
      .reduce((s, l) => s + Math.max(0, (Number(l.principalAmount) || 0) - (Number(l.paidAmount) || 0)), 0);

    const duesRemainingBalance = hasReachedAnnualQuota
      ? 0
      : Math.max(0, expectedDuesInYear - totalDuesPaidInYear);

    return {
      member: m,
      monthlyDuesPaid: st.monthlyDuesPaid,
      monthlyDuesExpected,
      totalDuesPaidInYear,
      expectedDuesInYear,
      annualQuota,
      hasReachedAnnualQuota,
      installmentsPaidCount,
      duesRemainingBalance,
      duesBalanceDelta: -duesRemainingBalance,
      donationsInYear: st.donationsInYear,
      repaymentsInYear: st.repaymentsInYear,
      activeLoanRemainingBalance,
    };
  });

  // Completely separated Per-Member Month-by-Month Zakat & Charity Ledger
  const memberDonationRows: MemberMonthlyDonationRow[] = charityMembers.map((m) => {
    const st = memberYearStats.get(m.id)!;
    return {
      member: m,
      monthlyDonationsPaid: st.monthlyDonationsPaid,
      totalDonationsInYear: st.donationsInYear,
      donationsCountInYear: st.donationsCountInYear,
      hasAnyDonationInYear: st.donationsInYear > 0 || st.donationsCountInYear > 0,
    };
  });

  // Completely separated Per-Member Month-by-Month Loan & Facility Balance Ledger
  const memberLoanRows: MemberMonthlyLoanLedgerRow[] = charityMembers.map((m) => {
    const lst = memberLoanStats.get(m.id)!;
    const allMemLoans = (loansByMemberId.get(m.id) || []).filter((l) => l.type !== 'grant');
    const activeLoans = allMemLoans.filter((l) => l.status === 'active');
    const settledLoans = allMemLoans.filter((l) => l.status === 'settled');

    let overdueInstallmentCount = 0;
    for (const l of activeLoans) {
      const sched = generateLoanInstallmentSchedule(l, settings.monthlyDueDay || 5, 'fa');
      overdueInstallmentCount += sched.overdueCount;
    }

    const openingLoanBalance = Math.max(0, lst.disbursedBeforeYear - lst.repaidBeforeYear);
    let runningBalance = openingLoanBalance;
    const monthlyLoanCells: MemberMonthlyLoanCell[] = Array.from({ length: 12 }, (_, idx) => {
      const disbursedInMonth = lst.disbursedInMonth[idx];
      const repaidInMonth = lst.repaidInMonth[idx];
      const scheduledDueInMonth = lst.scheduledDueInMonth[idx];
      runningBalance = Math.max(0, runningBalance + disbursedInMonth - repaidInMonth);
      return {
        monthIndex: idx + 1,
        disbursedInMonth,
        repaidInMonth,
        scheduledDueInMonth,
        endOfMonthRemainingBalance: runningBalance,
      };
    });

    const yearDisbursedTotal = lst.disbursedInMonth.reduce((a, b) => a + b, 0);
    const yearRepaidTotal = lst.repaidInMonth.reduce((a, b) => a + b, 0);
    const exactRecordRemaining = activeLoans.reduce(
      (s, l) => s + Math.max(0, (Number(l.principalAmount) || 0) - (Number(l.paidAmount) || 0)),
      0
    );
    const currentTotalRemainingBalance =
      selectedYear === currentJalali.jy ? exactRecordRemaining : runningBalance;

    const hasAnyLoanHistory =
      allMemLoans.some((l) => l.status === 'active' || l.status === 'settled') ||
      openingLoanBalance > 0 ||
      yearDisbursedTotal > 0 ||
      yearRepaidTotal > 0 ||
      currentTotalRemainingBalance > 0;

    return {
      member: m,
      hasAnyLoanHistory,
      activeLoanCount: activeLoans.length,
      settledLoanCount: settledLoans.length,
      openingLoanBalance,
      yearDisbursedTotal,
      yearRepaidTotal,
      currentTotalRemainingBalance,
      overdueInstallmentCount,
      monthlyLoanCells,
    };
  });

  return {
    selectedYear,
    availableYears,
    openingQardBalance: openingQard,
    openingZakatBalance: openingZakat,
    openingTotalBalance: openingQard + openingZakat,
    yearDuesInflow,
    yearZakatInflow,
    yearRepaymentsInflow,
    yearLoansDisbursed,
    yearGrantsOutflow,
    yearExpensesOutflow,
    yearTotalInflow,
    yearTotalOutflow,
    closingQardBalance,
    closingZakatBalance,
    closingTotalBalance: closingQardBalance + closingZakatBalance,
    monthlyRows,
    memberRows,
    memberLoanRows,
    memberDonationRows,
    nonMemberMonthlyDonations,
    nonMemberZakatInflowInYear,
  };
}
