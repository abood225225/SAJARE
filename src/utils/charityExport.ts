/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Manager-only Excel (.xlsx) and multi-page RTL PDF export utilities
 * for the Clan Charity & Qard al-Hasan Fund.
 */

import {
  CharityFundMember,
  CharityFundSettings,
  CharityFundTransaction,
  CharityLoanRecord,
  CharityTxStatus,
  CharityTxType,
} from '../types';
import {
  buildAnonymousAidCategorySummary,
  buildJalaliAnnualStatement,
  buildPublicTxLabel,
  isCommitteeFullyApproved,
  isTxConfidential,
  JALALI_MONTH_NAMES,
  LoanInstallmentRow,
  resolveTxFundBucket,
  sanitizeCharityTransactionPublic,
} from './charityFundAnalytics';

export type CharityExportMode = 'manager_full' | 'anonymous_public';

export interface CharityExportSummary {
  totalMembershipInflow: number;
  totalDonationsInflow: number;
  totalTotalInflow: number;
  effectiveLoanDisbursed: number;
  effectiveRepaid: number;
  outstandingReceivables: number;
  totalCharityGrantsOutflow: number;
  availableCashBalance: number;
  qardAvailableBalance?: number;
  zakatAvailableBalance?: number;
  activeMembersCount: number;
  paidMembershipMembersCount: number;
  unpaidMembershipMembersCount: number;
  issuedLoansCount: number;
  activeLoansCount: number;
  settledLoansCount: number;
}

export interface CharityExportPayload {
  settings: CharityFundSettings;
  members: CharityFundMember[];
  transactions: CharityFundTransaction[];
  allTransactions: CharityFundTransaction[];
  loans: CharityLoanRecord[];
  summary: CharityExportSummary;
  language: 'fa' | 'ar' | 'en';
  filterSummaryText?: string;
  mode?: CharityExportMode;
}

function trLang(lang: 'fa' | 'ar' | 'en', fa: string, ar: string, en: string): string {
  if (lang === 'ar') return ar;
  if (lang === 'en') return en;
  return fa;
}

function getExportTimestampDisplay(lang: 'fa' | 'ar' | 'en'): string {
  try {
    if (lang === 'en') {
      return new Intl.DateTimeFormat('en-US', {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date());
    }
    return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA' : 'fa-IR-u-ca-persian', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 16).replace('T', ' ');
  }
}

function getSafeFileStamp(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d}_${hh}-${mm}`;
}

function formatNum(val: number, lang: 'fa' | 'ar' | 'en'): string {
  return Math.round(Number(val) || 0).toLocaleString(lang === 'en' ? 'en-US' : 'fa-IR');
}

function localizeDigits(val: string | number | undefined | null, lang: 'fa' | 'ar' | 'en'): string {
  const str = String(val ?? '');
  if (lang === 'en') return str;
  const digits = lang === 'ar' ? '٠١٢٣٤٥٦٧٨٩' : '۰۱۲۳۴۵۶۷۸۹';
  return str.replace(/\d/g, (d) => digits[Number(d)] || d);
}

function getTxTypeText(type: CharityTxType, lang: 'fa' | 'ar' | 'en'): string {
  switch (type) {
    case 'membership_dues':
      return trLang(lang, 'حق عضویت', 'اشتراك عضو', 'Membership Dues');
    case 'charity_donation':
      return trLang(lang, 'زکات و خیرات', 'الزكاة والخيرات', 'Zakat & Charity');
    case 'loan_disbursement':
      return trLang(lang, 'اعطای وام / قرض‌الحسنه', 'صرف قرض حسن', 'Loan Disbursement');
    case 'loan_repayment':
      return trLang(lang, 'وصول قسط تسهیلات', 'سداد قسط قرض', 'Installment Repayment');
    case 'charity_grant':
      return trLang(lang, 'کمک خیریه و اکرام', 'منحة ومساعدة خيرية', 'Charity Grant (Aid)');
    case 'fund_expense':
      return trLang(lang, 'هزینه امور خیر', 'مصروف خيري', 'Charity Expense');
  }
}

function isTxInflow(type: CharityTxType): boolean {
  return type === 'membership_dues' || type === 'charity_donation' || type === 'loan_repayment';
}

function getTxDirectionText(type: CharityTxType, lang: 'fa' | 'ar' | 'en'): string {
  return isTxInflow(type)
    ? trLang(lang, 'دریافتی (واریز)', 'مقبوضات (إيداع)', 'Inflow')
    : trLang(lang, 'پرداختی (خروج)', 'مدفوعات (صرف)', 'Outflow');
}

function getTxStatusText(status: CharityTxStatus, lang: 'fa' | 'ar' | 'en'): string {
  if (status === 'approved') return trLang(lang, 'تاییدشده', 'معتمد', 'Approved');
  if (status === 'rejected') return trLang(lang, 'رد شده', 'مرفوض', 'Rejected');
  return trLang(lang, 'در انتظار تایید', 'بانتظار الاعتماد', 'Pending');
}

function getPaymentMethodText(method: CharityFundTransaction['paymentMethod'], lang: 'fa' | 'ar' | 'en'): string {
  if (method === 'gateway') return trLang(lang, 'درگاه بانکی', 'بوابة بنكية', 'Bank Gateway');
  if (method === 'card') return trLang(lang, 'کارت به کارت', 'تحويل بطاقة', 'Card Transfer');
  if (method === 'cash') return trLang(lang, 'نقدی / دستی', 'نقدي', 'Cash');
  return '—';
}

function getLoanStatusText(status: CharityLoanRecord['status'], lang: 'fa' | 'ar' | 'en'): string {
  if (status === 'settled') return trLang(lang, 'تسویه کامل', 'مسدد بالكامل', 'Settled');
  if (status === 'active') return trLang(lang, 'در حال بازپرداخت', 'جاري السداد', 'Active');
  if (status === 'requested') return trLang(lang, 'در انتظار بررسی', 'قيد الانتظار', 'Requested');
  return trLang(lang, 'رد شده', 'مرفوض', 'Rejected');
}

interface MemberContributionRow {
  member: CharityFundMember;
  duesPaid: number;
  donationsPaid: number;
  repaymentsPaid: number;
  totalContributed: number;
  approvedCount: number;
  hasPaidDues: boolean;
}

function buildMemberContributionRows(
  members: CharityFundMember[],
  allTransactions: CharityFundTransaction[]
): MemberContributionRow[] {
  const approvedTx = allTransactions.filter((t) => t.status === 'approved');
  const normName = (v?: string) => (v || '').trim().replace(/\s+/g, ' ').toLowerCase();

  return members.map((member) => {
    const memberNorm = normName(member.fullName);
    const matched = approvedTx.filter(
      (t) =>
        t.memberId === member.id ||
        (!t.memberId && memberNorm && normName(t.memberName) === memberNorm)
    );
    let duesPaid = 0;
    let donationsPaid = 0;
    let repaymentsPaid = 0;
    for (const tx of matched) {
      const amt = Math.max(0, Number(tx.amount) || 0);
      if (tx.type === 'membership_dues') duesPaid += amt;
      else if (tx.type === 'charity_donation') donationsPaid += amt;
      else if (tx.type === 'loan_repayment') repaymentsPaid += amt;
    }
    return {
      member,
      duesPaid,
      donationsPaid,
      repaymentsPaid,
      totalContributed: duesPaid + donationsPaid + repaymentsPaid,
      approvedCount: matched.length,
      hasPaidDues: duesPaid > 0,
    };
  });
}

// ============================================================================
// Pure-TypeScript Store-mode ZIP + OOXML (.xlsx) Builder (Zero dependencies)
// ============================================================================

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildZipArchive(entries: Array<{ name: string; data: Uint8Array }>): Uint8Array {
  const encoder = new TextEncoder();
  const now = new Date();
  const dosTime =
    ((now.getHours() & 0x1f) << 11) |
    ((now.getMinutes() & 0x3f) << 5) |
    ((now.getSeconds() >> 1) & 0x1f);
  const dosDate =
    (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) |
    (((now.getMonth() + 1) & 0x0f) << 5) |
    (now.getDate() & 0x1f);

  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const data = entry.data;
    const crc = crc32(data);

    // Local File Header (30 + filename)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // Store (uncompressed)
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, data);

    // Central Directory Header (46 + filename)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + data.length;
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalSize = offset + centralSize + eocd.length;
  const output = new Uint8Array(totalSize);
  let cursor = 0;
  for (const part of localParts) {
    output.set(part, cursor);
    cursor += part.length;
  }
  for (const part of centralParts) {
    output.set(part, cursor);
    cursor += part.length;
  }
  output.set(eocd, cursor);
  return output;
}

function escapeXml(value: unknown): string {
  return String(value ?? '')
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function excelColName(colIndexZeroBased: number): string {
  let n = colIndexZeroBased + 1;
  let name = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    name = String.fromCharCode(65 + rem) + name;
    n = Math.floor((n - 1) / 26);
  }
  return name;
}

type XlsxCellValue = string | number | boolean | null | undefined;
interface XlsxStyledCell {
  v: XlsxCellValue;
  s?: number; // 0=normal, 1=header, 2=number, 3=title, 4=total-number, 5=total-label
}
type XlsxRowInput = Array<XlsxCellValue | XlsxStyledCell>;

interface XlsxSheetSpec {
  name: string;
  rows: XlsxRowInput[];
  rtl: boolean;
}

function sanitizeSheetName(raw: string): string {
  const cleaned = raw.replace(/[\[\]:*?/\\]/g, ' ').trim();
  return (cleaned || 'Sheet').slice(0, 31);
}

function buildWorksheetXml(sheet: XlsxSheetSpec): string {
  const maxCols = sheet.rows.reduce((m, r) => Math.max(m, r.length), 1);
  const colWidths = new Array<number>(maxCols).fill(12);

  for (const row of sheet.rows) {
    row.forEach((cell, idx) => {
      const raw = cell && typeof cell === 'object' && 'v' in cell ? cell.v : cell;
      const len = String(raw ?? '').length;
      colWidths[idx] = Math.min(48, Math.max(colWidths[idx], len + 5));
    });
  }

  const colsXml = colWidths
    .map((w, idx) => `<col min="${idx + 1}" max="${idx + 1}" width="${w}" customWidth="1"/>`)
    .join('');

  const rowsXml = sheet.rows
    .map((row, rIdx) => {
      const rNum = rIdx + 1;
      const cellsXml = row
        .map((cell, cIdx) => {
          const isObj = cell !== null && typeof cell === 'object' && 'v' in cell;
          const val = isObj ? (cell as XlsxStyledCell).v : cell;
          const explicitStyle = isObj ? (cell as XlsxStyledCell).s : undefined;
          const ref = `${excelColName(cIdx)}${rNum}`;

          if (typeof val === 'number' && Number.isFinite(val)) {
            const styleId = explicitStyle ?? 2;
            return `<c r="${ref}" s="${styleId}" t="n"><v>${val}</v></c>`;
          }
          const styleId = explicitStyle ?? 0;
          const text = escapeXml(val ?? '');
          return `<c r="${ref}" s="${styleId}" t="inlineStr"><is><t xml:space="preserve">${text}</t></is></c>`;
        })
        .join('');
      return `<row r="${rNum}">${cellsXml}</row>`;
    })
    .join('');

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetViews>
    <sheetView rightToLeft="${sheet.rtl ? '1' : '0'}" workbookViewId="0"/>
  </sheetViews>
  <sheetFormatPr defaultRowHeight="20"/>
  <cols>${colsXml}</cols>
  <sheetData>${rowsXml}</sheetData>
</worksheet>`;
}

function buildXlsxBlob(sheets: XlsxSheetSpec[]): Blob {
  const encoder = new TextEncoder();

  const contentTypesOverrides = sheets
    .map(
      (_, i) =>
        `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
    )
    .join('');

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${contentTypesOverrides}
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookSheetsXml = sheets
    .map(
      (s, i) =>
        `<sheet name="${escapeXml(sanitizeSheetName(s.name))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`
    )
    .join('');

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>${workbookSheetsXml}</sheets>
</workbook>`;

  const workbookRelsEntries = [
    ...sheets.map(
      (_, i) =>
        `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
    ),
    `<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`,
  ].join('');

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${workbookRelsEntries}
</Relationships>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="3">
    <font><sz val="11"/><name val="Tahoma"/></font>
    <font><b/><sz val="11"/><color rgb="FF064E3B"/><name val="Tahoma"/></font>
    <font><b/><sz val="13"/><color rgb="FF065F46"/><name val="Tahoma"/></font>
  </fonts>
  <fills count="4">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFECFDF5"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF1F5F9"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFCBD5E1"/></left>
      <right style="thin"><color rgb="FFCBD5E1"/></right>
      <top style="thin"><color rgb="FFCBD5E1"/></top>
      <bottom style="thin"><color rgb="FFCBD5E1"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="6">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="3" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="center"/></xf>
    <xf numFmtId="3" fontId="1" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
    <xf numFmtId="0" fontId="1" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
  </cellXfs>
</styleSheet>`;

  const zipFiles: Array<{ name: string; data: Uint8Array }> = [
    { name: '[Content_Types].xml', data: encoder.encode(contentTypesXml) },
    { name: '_rels/.rels', data: encoder.encode(rootRelsXml) },
    { name: 'xl/workbook.xml', data: encoder.encode(workbookXml) },
    { name: 'xl/_rels/workbook.xml.rels', data: encoder.encode(workbookRelsXml) },
    { name: 'xl/styles.xml', data: encoder.encode(stylesXml) },
    ...sheets.map((s, i) => ({
      name: `xl/worksheets/sheet${i + 1}.xml`,
      data: encoder.encode(buildWorksheetXml(s)),
    })),
  ];

  const bytes = buildZipArchive(zipFiles);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy.buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

async function saveBlobWithPickerOrDownload(
  blob: Blob,
  fileName: string,
  pickerDescription: string,
  mimeType: string,
  extension: string
): Promise<boolean> {
  if ('showSaveFilePicker' in window && typeof (window as any).showSaveFilePicker === 'function') {
    try {
      const handle = await (window as any).showSaveFilePicker({
        suggestedName: fileName,
        types: [
          {
            description: pickerDescription,
            accept: { [mimeType]: [extension] },
          },
        ],
      });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return true;
    } catch (err: any) {
      if (err?.name === 'AbortError') return false;
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return true;
}

// ============================================================================
// 1) EXPORT TO EXCEL (.xlsx) - Manager Only
// ============================================================================

export async function exportCharityReportToExcel(payload: CharityExportPayload): Promise<boolean> {
  const { settings, members, transactions, allTransactions, loans, summary, language, filterSummaryText } = payload;
  const isAnonymousPublic = payload.mode === 'anonymous_public';
  const isRtl = language !== 'en';
  const currency = settings.currencyUnit || 'تومان';
  const fundTitle = settings.fundName || trLang(language, 'صندوق خیریه و قرض‌الحسنه', 'صندوق الخيرات والقرض الحسن', 'Charity Fund');
  const exportTime = getExportTimestampDisplay(language);
  const memberById = new Map<string, CharityFundMember>();
  members.forEach((m) => memberById.set(m.id, m));
  const anonAidSummary = buildAnonymousAidCategorySummary(allTransactions, language, false);

  // Sheet 1: Fund Overview & Totals
  const summaryRows: XlsxRowInput[] = [
    [
      {
        v: `${fundTitle} — ${
          isAnonymousPublic
            ? trLang(
                language,
                'گزارش شفافیت مالی عمومی (نسخه بی‌نام با حفظ آبروی دریافت‌کنندگان)',
                'تقرير الشفافية المالية العام (نسخة بدون أسماء لحفظ الكرامة)',
                'Public Financial Transparency Report (Anonymous & Dignity Protected)'
              )
            : trLang(language, 'گزارش مدیریتی جامع صندوق', 'التقرير الإداري الشامل للصندوق', 'Manager Comprehensive Report')
        }`,
        s: 3,
      },
    ],
    [trLang(language, 'تاریخ تهیه گزارش', 'تاريخ التقرير', 'Generated At'), exportTime],
    [trLang(language, 'واحد پولی', 'العملة', 'Currency Unit'), currency],
  ];
  if (isAnonymousPublic) {
    summaryRows.push([
      trLang(language, 'سطح محرمانگی گزارش', 'مستوى السرية', 'Privacy Guarantee'),
      trLang(
        language,
        'کلیه نام‌های گیرندگان کمک، وام‌گیرندگان، اعضا و کدهای پیگیری بانکی جهت حفظ آبرو حذف و پنهان شده‌اند.',
        'تم إخفاء جميع أسماء المستفيدين والمقترضين والأعضاء وأرقام المراجع حفظاً للكرامة.',
        'All beneficiary, borrower, member names and tracking codes are stripped.'
      ),
    ]);
  }
  if (filterSummaryText) {
    summaryRows.push([trLang(language, 'فیلتر فعال روی ریز تراکنش‌ها', 'الفلتر النشط', 'Active Filter'), filterSummaryText]);
  }
  summaryRows.push(
    [],
    [
      { v: trLang(language, 'شاخص مالی و عضویت', 'المؤشر المالي والعضوية', 'Metric'), s: 1 },
      { v: trLang(language, 'مقدار / مبلغ', 'القيمة / المبلغ', 'Value / Amount'), s: 1 },
      { v: trLang(language, 'واحد', 'الوحدة', 'Unit'), s: 1 },
    ],
    [trLang(language, 'کل منابع و واریزی‌ها', 'إجمالي الموارد والاشتراكات', 'Total Inflows'), summary.totalTotalInflow, currency],
    [trLang(language, 'جمع حق عضویت‌های وصولی', 'مجموع الاشتراكات المحصلة', 'Membership Dues Collected'), summary.totalMembershipInflow, currency],
    [trLang(language, 'جمع زکات و خیرات', 'مجموع الزكاة والخيرات', 'Zakat & Charity'), summary.totalDonationsInflow, currency],
    [trLang(language, 'تسهیلات و قرض‌الحسنه اعطایی', 'القروض الحسنة المصروفة', 'Loans Disbursed'), summary.effectiveLoanDisbursed, currency],
    [trLang(language, 'اقساط وصولی', 'الأقساط المحصلة', 'Repayments Collected'), summary.effectiveRepaid, currency],
    [trLang(language, 'مانده مطالبات جاری', 'المتبقي قيد السداد', 'Outstanding Receivables'), summary.outstandingReceivables, currency],
    [trLang(language, 'مصارف امور خیریه بلاعوض', 'المساعدات الخيرية المباشرة', 'Charity Grants & Expenses'), summary.totalCharityGrantsOutflow, currency],
    [trLang(language, 'موجودی نقد قابل تخصیص (تراز کل)', 'الرصيد النقدي المتاح', 'Available Fund Balance'), summary.availableCashBalance, currency],
    [trLang(language, 'موجودی حساب قرض‌الحسنه', 'رصيد حساب القرض الحسن', 'Qard al-Hasan Balance'), summary.qardAvailableBalance ?? 0, currency],
    [trLang(language, 'موجودی حساب زکات و خیرات', 'رصيد حساب الزكاة والخيرات', 'Zakat & Charity Balance'), summary.zakatAvailableBalance ?? 0, currency],
    [trLang(language, 'تعداد کل اعضای فعال', 'إجمالي الأعضاء النشطين', 'Total Active Members'), summary.activeMembersCount, trLang(language, 'نفر', 'عضو', 'members')],
    [trLang(language, 'اعضای پرداخت‌کننده حق عضویت', 'الأعضاء المسددون للاشتراك', 'Members with Paid Dues'), summary.paidMembershipMembersCount, trLang(language, 'نفر', 'عضو', 'members')],
    [trLang(language, 'اعضای در انتظار پرداخت حق عضویت', 'الأعضاء غير المسددين للاشتراك', 'Members Pending Dues'), summary.unpaidMembershipMembersCount, trLang(language, 'نفر', 'عضو', 'members')],
    [trLang(language, 'تعداد کل پرونده‌های تسهیلات', 'عدد ملفات القروض', 'Issued Loans Count'), summary.issuedLoansCount, trLang(language, 'فقره', 'قرض', 'loans')]
  );

  // Sheet 2: Detailed Transactions Ledger
  const txHeader: XlsxRowInput = [
    { v: trLang(language, 'ردیف', '#', 'No.'), s: 1 },
    { v: trLang(language, 'نام عضو / ذی‌نفع', 'الاسم / المستفيد', 'Member / Beneficiary'), s: 1 },
    { v: trLang(language, 'نام کاربری', 'اسم المستخدم', 'Username'), s: 1 },
    { v: trLang(language, 'نوع تراکنش', 'نوع المعاملة', 'Transaction Type'), s: 1 },
    { v: trLang(language, 'حساب تفکیکی', 'الحساب', 'Account'), s: 1 },
    { v: trLang(language, 'ماهیت', 'الطبيعة', 'Direction'), s: 1 },
    { v: trLang(language, 'مبلغ', 'المبلغ', 'Amount'), s: 1 },
    { v: trLang(language, 'واحد', 'العملة', 'Currency'), s: 1 },
    { v: trLang(language, 'وضعیت', 'الحالة', 'Status'), s: 1 },
    { v: trLang(language, 'روش پرداخت', 'طريقة الدفع', 'Method'), s: 1 },
    { v: trLang(language, 'کد پیگیری', 'رقم المرجع', 'Tracking Code'), s: 1 },
    { v: trLang(language, 'تاریخ', 'التاريخ', 'Date'), s: 1 },
    { v: trLang(language, 'محرمانگی / کمیته تحقیق', 'السرية / اللجنة', 'Privacy / Committee'), s: 1 },
    { v: trLang(language, 'شرح و بابت', 'البيان والملاحظات', 'Notes'), s: 1 },
  ];

  let approvedInflowSum = 0;
  let approvedOutflowSum = 0;
  const txRows: XlsxRowInput[] = [
    [{ v: `${trLang(language, 'ریز تراکنش‌ها، دریافتی‌ها و پرداختی‌ها', 'كشف تفصيلي للمعاملات والمقبوضات والمدفوعات', 'Detailed Transactions Ledger')} (${transactions.length})`, s: 3 }],
    filterSummaryText ? [trLang(language, 'فیلتر', 'الفلتر', 'Filter'), filterSummaryText] : [trLang(language, 'تاریخ تهیه', 'التاريخ', 'Generated'), exportTime],
    [],
    txHeader,
    ...transactions.map((tx, idx) => {
      const linkedMem = tx.memberId ? memberById.get(tx.memberId) : undefined;
      const amt = Math.max(0, Number(tx.amount) || 0);
      if (tx.status === 'approved') {
        if (isTxInflow(tx.type)) approvedInflowSum += amt;
        else approvedOutflowSum += amt;
      }
      const bucketLabel =
        resolveTxFundBucket(tx) === 'qard'
          ? trLang(language, 'قرض‌الحسنه', 'القرض الحسن', 'Qard')
          : trLang(language, 'زکات و خیرات', 'الزكاة والخيرات', 'Zakat & Charity');
      const committeeParts: string[] = [];
      if (isTxConfidential(tx)) {
        committeeParts.push(
          `${tx.publicCategoryTitle || trLang(language, 'کمک محرمانه', 'مساعدة سرية', 'Confidential')}${
            tx.confidentialCaseCode ? ` #${tx.confidentialCaseCode}` : ''
          }`
        );
      }
      if (tx.investigationCommittee?.firstApprover || tx.investigationCommittee?.secondApprover) {
        const approvers = [
          tx.investigationCommittee.firstApproved ? tx.investigationCommittee.firstApprover : '',
          tx.investigationCommittee.secondApproved ? tx.investigationCommittee.secondApprover : '',
        ].filter(Boolean);
        committeeParts.push(
          isCommitteeFullyApproved(tx)
            ? `${trLang(language, 'کمیته ۲ نفره:', 'اللجنة:', 'Committee:')} ${approvers.join(' + ')}`
            : trLang(language, 'در انتظار تکمیل تایید کمیته', 'بانتظار اعتماد اللجنة', 'Pending committee sign-off')
        );
      }
      return [
        idx + 1,
        tx.memberName || linkedMem?.fullName || '—',
        linkedMem?.username ? `@${linkedMem.username}` : '—',
        getTxTypeText(tx.type, language),
        bucketLabel,
        getTxDirectionText(tx.type, language),
        amt,
        currency,
        getTxStatusText(tx.status, language),
        getPaymentMethodText(tx.paymentMethod, language),
        tx.trackingCode || '—',
        localizeDigits(tx.dateStr, language),
        committeeParts.join(' | ') || '—',
        tx.notes || '—',
      ];
    }),
    [],
    [
      { v: '', s: 5 },
      { v: trLang(language, 'جمع دریافتی‌های تاییدشده در این فهرست', 'إجمالي المقبوضات المعتمدة', 'Approved Inflows Total'), s: 5 },
      { v: '', s: 5 },
      { v: '', s: 5 },
      { v: '', s: 5 },
      { v: approvedInflowSum, s: 4 },
      { v: currency, s: 5 },
    ],
    [
      { v: '', s: 5 },
      { v: trLang(language, 'جمع پرداختی‌های تاییدشده در این فهرست', 'إجمالي المدفوعات المعتمدة', 'Approved Outflows Total'), s: 5 },
      { v: '', s: 5 },
      { v: '', s: 5 },
      { v: '', s: 5 },
      { v: approvedOutflowSum, s: 4 },
      { v: currency, s: 5 },
    ],
  ];

  // Sheet 3: Member-by-Member Payments & Contributions
  const contribRows = buildMemberContributionRows(members, allTransactions);
  const memberHeader: XlsxRowInput = [
    { v: trLang(language, 'ردیف', '#', 'No.'), s: 1 },
    { v: trLang(language, 'نام و نام خانوادگی', 'الاسم الكامل', 'Full Name'), s: 1 },
    { v: trLang(language, 'نام کاربری', 'اسم المستخدم', 'Username'), s: 1 },
    { v: trLang(language, 'طرح عضویت', 'خطة الاشتراك', 'Plan'), s: 1 },
    { v: trLang(language, 'وضعیت عضو', 'حالة العضو', 'Member Status'), s: 1 },
    { v: trLang(language, 'وضعیت حق عضویت', 'حالة الاشتراك', 'Dues Status'), s: 1 },
    { v: trLang(language, 'جمع حق عضویت', 'مجموع الاشتراكات', 'Dues Paid'), s: 1 },
    { v: trLang(language, 'جمع زکات و خیرات', 'مجموع الزكاة والخيرات', 'Zakat & Charity'), s: 1 },
    { v: trLang(language, 'جمع اقساط بازپرداختی', 'مجموع الأقساط', 'Repayments'), s: 1 },
    { v: trLang(language, 'جمع کل واریزی عضو', 'إجمالي مدفوعات العضو', 'Total Paid'), s: 1 },
    { v: trLang(language, 'تعداد فیش تاییدشده', 'عدد الإيصالات', 'Approved Tx Count'), s: 1 },
  ];

  const totalMemDues = contribRows.reduce((s, r) => s + r.duesPaid, 0);
  const totalMemDonations = contribRows.reduce((s, r) => s + r.donationsPaid, 0);
  const totalMemRepay = contribRows.reduce((s, r) => s + r.repaymentsPaid, 0);
  const totalMemAll = contribRows.reduce((s, r) => s + r.totalContributed, 0);

  const memberSheetRows: XlsxRowInput[] = [
    [{ v: `${trLang(language, 'گزارش پرداختی‌ها و کمک‌های اعضا', 'تقرير مدفوعات وتبرعات الأعضاء', 'Member Payments & Donations Breakdown')} (${contribRows.length})`, s: 3 }],
    [trLang(language, 'تاریخ تهیه گزارش', 'تاريخ التقرير', 'Generated At'), exportTime],
    [],
    memberHeader,
    ...contribRows.map((row, idx) => [
      idx + 1,
      row.member.fullName,
      `@${row.member.username}`,
      row.member.membershipPlan === 'annual'
        ? trLang(language, 'سالیانه', 'سنوي', 'Annual')
        : trLang(language, 'ماهیانه', 'شهري', 'Monthly'),
      row.member.status === 'active'
        ? trLang(language, 'فعال', 'نشط', 'Active')
        : trLang(language, 'تعلیق', 'معلّق', 'Suspended'),
      row.hasPaidDues
        ? trLang(language, 'پرداخت‌شده', 'مسدد', 'Paid')
        : trLang(language, 'در انتظار پرداخت', 'غير مسدد', 'Pending'),
      row.duesPaid,
      row.donationsPaid,
      row.repaymentsPaid,
      row.totalContributed,
      row.approvedCount,
    ]),
    [],
    [
      { v: '', s: 5 },
      { v: trLang(language, 'جمع کل واریزی اعضا', 'المجموع الكلي', 'Grand Total'), s: 5 },
      { v: '', s: 5 },
      { v: '', s: 5 },
      { v: '', s: 5 },
      { v: '', s: 5 },
      { v: totalMemDues, s: 4 },
      { v: totalMemDonations, s: 4 },
      { v: totalMemRepay, s: 4 },
      { v: totalMemAll, s: 4 },
      { v: '', s: 5 },
    ],
  ];

  // Sheet 4: Loans Portfolio
  const loanHeader: XlsxRowInput = [
    { v: trLang(language, 'ردیف', '#', 'No.'), s: 1 },
    { v: trLang(language, 'نام وام‌گیرنده', 'اسم المقترض', 'Borrower'), s: 1 },
    { v: trLang(language, 'نوع تسهیلات', 'النوع', 'Loan Type'), s: 1 },
    { v: trLang(language, 'مبلغ اصل', 'الأصل', 'Principal'), s: 1 },
    { v: trLang(language, 'پرداخت‌شده', 'المسدد', 'Paid'), s: 1 },
    { v: trLang(language, 'مانده بدهی', 'المتبقي', 'Remaining'), s: 1 },
    { v: trLang(language, 'تعداد اقساط', 'عدد الأقساط', 'Installments'), s: 1 },
    { v: trLang(language, 'مبلغ هر قسط', 'قيمة القسط', 'Monthly Installment'), s: 1 },
    { v: trLang(language, 'وضعیت', 'الحالة', 'Status'), s: 1 },
    { v: trLang(language, 'ضامن / معرف', 'الضامن', 'Guarantor'), s: 1 },
    { v: trLang(language, 'تاریخ شروع', 'تاريخ البدء', 'Start Date'), s: 1 },
    { v: trLang(language, 'بابت / توضیحات', 'البيان', 'Purpose'), s: 1 },
  ];

  const loanRows: XlsxRowInput[] = [
    [{ v: `${trLang(language, 'پرونده‌های وام و قرض‌الحسنه', 'ملفات القروض الحسنة', 'Loans & Qard al-Hasan Portfolio')} (${loans.length})`, s: 3 }],
    [trLang(language, 'تاریخ تهیه گزارش', 'تاريخ التقرير', 'Generated At'), exportTime],
    [],
    loanHeader,
    ...loans.map((l, idx) => {
      const rem = l.type === 'grant' ? 0 : Math.max(0, (Number(l.principalAmount) || 0) - (Number(l.paidAmount) || 0));
      return [
        idx + 1,
        l.borrowerName,
        l.type === 'grant'
          ? trLang(language, 'کمک بلاعوض', 'منحة غير مستردة', 'Non-Refundable Grant')
          : l.type === 'qard_al_hasan'
          ? trLang(language, 'قرض‌الحسنه', 'قرض حسن', 'Qard al-Hasan')
          : trLang(language, 'وام', 'قرض', 'Loan'),
        Number(l.principalAmount) || 0,
        l.type === 'grant' ? 0 : Number(l.paidAmount) || 0,
        rem,
        l.type === 'grant' ? 0 : Number(l.installmentCount) || 0,
        l.type === 'grant' ? 0 : Number(l.monthlyInstallmentAmount) || 0,
        getLoanStatusText(l.status, language),
        l.guarantorName || '—',
        localizeDigits(l.startDate, language),
        l.purpose || '—',
      ];
    }),
  ];

  const hideIndividualAidRows = Boolean(settings.publicReportSections?.hideIndividualAidRowsInPublic);
  const publicLedgerSource = isAnonymousPublic
    ? transactions
        .filter(
          (t) =>
            t.status === 'approved' &&
            !(hideIndividualAidRows && t.type === 'charity_grant' && isTxConfidential(t, settings))
        )
        .map((t) => sanitizeCharityTransactionPublic(t, settings))
    : transactions;

  const anonCategoriesRows: XlsxRowInput[] = [
    [
      {
        v: trLang(
          language,
          'شفافیت مصارف خیریه به تفکیک سرفصل‌ها (گزارش بی‌نام)',
          'شفافية المنح الخيرية حسب الفئة (تقرير بدون ذكر الأسماء)',
          'Anonymous Categorical Charitable Aid Breakdown'
        ),
        s: 3,
      },
    ],
    [trLang(language, 'تاریخ تهیه گزارش', 'تاريخ التقرير', 'Generated At'), exportTime],
    [],
    [
      { v: trLang(language, 'ردیف', '#', 'No.'), s: 1 },
      { v: trLang(language, 'سرفصل / نوع کمک', 'الفئة / نوع المساعدة', 'Aid Category'), s: 1 },
      { v: trLang(language, 'تعداد پرونده', 'عدد الحالات', 'Cases Count'), s: 1 },
      { v: trLang(language, 'تایید کمیته تحقیق ۲ نفره', 'اعتماد لجنة التحقيق', '2-Member Verified'), s: 1 },
      { v: trLang(language, 'جمع مبلغ پرداختی', 'إجمالي المبلغ', 'Total Amount'), s: 1 },
      { v: trLang(language, 'واحد', 'العملة', 'Currency'), s: 1 },
      { v: trLang(language, 'سهم از کل کمک‌ها (%)', 'النسبة (%)', 'Share %'), s: 1 },
    ],
    ...anonAidSummary.categories.map((cat, idx) => [
      idx + 1,
      cat.categoryTitle,
      cat.count,
      cat.committeeVerifiedCount,
      cat.totalAmount,
      currency,
      cat.sharePercent,
    ]),
    [],
    [
      { v: '', s: 5 },
      { v: trLang(language, 'جمع کل کمک‌های خیریه بلاعوض', 'إجمالي المنح الخيرية', 'Grand Total Charity Aid'), s: 5 },
      { v: anonAidSummary.totalCaseCount, s: 4 },
      { v: '', s: 5 },
      { v: anonAidSummary.totalAidAmount, s: 4 },
      { v: currency, s: 5 },
      { v: 100, s: 4 },
    ],
  ];

  // Sheet: Public Anonymized Transactions Ledger (used only in anonymous_public mode)
  let publicApprovedIn = 0;
  let publicApprovedOut = 0;
  const publicTxRows: XlsxRowInput[] = [
    [
      {
        v: `${trLang(language, 'دفتر کل عمومی صندوق (نسخه بی‌نام)', 'السجل العام للصندوق (بدون أسماء)', 'Public Anonymized Fund Ledger')} (${publicLedgerSource.length})`,
        s: 3,
      },
    ],
    [
      trLang(language, 'توضیح محرمانگی', 'ملاحظة الخصوصية', 'Privacy Note'),
      hideIndividualAidRows
        ? trLang(
            language,
            'ردیف‌های فردی کمک‌های بلاعوض مخفی و فقط در جدول تجمیعی سرفصل‌ها درج شده‌اند.',
            'تم إخفاء السجلات الفردية للمنح والاكتفاء بجدول الفئات.',
            'Individual confidential aid rows omitted; summarized in Anonymous Aid Categories sheet.'
          )
        : trLang(
            language,
            'اسامی گیرندگان کمک و وام‌گیرندگان جهت حفظ آبرو به صورت کد پرونده و سرفصل عمومی درج شده‌اند.',
            'تم استبدال الأسماء برموز ملفات حفظاً للكرامة.',
            'Names masked as confidential case codes.'
          ),
    ],
    [],
    [
      { v: trLang(language, 'ردیف', '#', 'No.'), s: 1 },
      { v: trLang(language, 'نوع تراکنش', 'نوع المعاملة', 'Transaction Type'), s: 1 },
      { v: trLang(language, 'حساب تفکیکی', 'الحساب', 'Account'), s: 1 },
      { v: trLang(language, 'ماهیت', 'الطبيعة', 'Direction'), s: 1 },
      { v: trLang(language, 'مبلغ', 'المبلغ', 'Amount'), s: 1 },
      { v: trLang(language, 'واحد', 'العملة', 'Currency'), s: 1 },
      { v: trLang(language, 'تاریخ', 'التاريخ', 'Date'), s: 1 },
      { v: trLang(language, 'عنوان عمومی / سرفصل (بی‌نام)', 'العنوان العام', 'Public Category / Label'), s: 1 },
      { v: trLang(language, 'شرح شفافیت عمومی', 'البيان العام', 'Public Dignity Note'), s: 1 },
    ],
    ...publicLedgerSource.map((tx, idx) => {
      const amt = Math.max(0, Number(tx.amount) || 0);
      if (isTxInflow(tx.type)) publicApprovedIn += amt;
      else publicApprovedOut += amt;
      const bucketLabel =
        resolveTxFundBucket(tx) === 'qard'
          ? trLang(language, 'قرض‌الحسنه', 'القرض الحسن', 'Qard')
          : trLang(language, 'زکات و خیرات', 'الزكاة والخيرات', 'Zakat & Charity');
      const conf = isTxConfidential(tx, settings);
      const pubInfo = buildPublicTxLabel(tx, language, settings);
      const genericTitle = conf
        ? pubInfo.title
        : tx.type === 'charity_donation'
        ? trLang(language, 'مشارکت خیرین در زکات و خیرات', 'مساهمة خيرية عامة', 'Anonymous Charity Donation')
        : tx.type === 'membership_dues'
        ? trLang(language, 'واریز حق عضویت عضو صندوق', 'سداد اشتراك عضو', 'Member Dues Contribution')
        : tx.publicCategoryTitle || getTxTypeText(tx.type, language);
      const genericNote = conf
        ? pubInfo.notes
        : trLang(language, 'تاییدشده در دفتر عمومی صندوق', 'معتمد في السجل العام', 'Approved public entry');
      return [
        idx + 1,
        getTxTypeText(tx.type, language),
        bucketLabel,
        getTxDirectionText(tx.type, language),
        amt,
        currency,
        localizeDigits(tx.dateStr, language),
        genericTitle,
        genericNote,
      ];
    }),
    [],
    [
      { v: '', s: 5 },
      { v: trLang(language, 'جمع دریافتی‌های تاییدشده', 'إجمالي المقبوضات', 'Approved Inflows'), s: 5 },
      { v: '', s: 5 },
      { v: '', s: 5 },
      { v: publicApprovedIn, s: 4 },
      { v: currency, s: 5 },
    ],
    [
      { v: '', s: 5 },
      { v: trLang(language, 'جمع پرداختی‌های تاییدشده', 'إجمالي المدفوعات', 'Approved Outflows'), s: 5 },
      { v: '', s: 5 },
      { v: '', s: 5 },
      { v: publicApprovedOut, s: 4 },
      { v: currency, s: 5 },
    ],
  ];

  // Sheet 5: Jalali Annual Closing & 12-Month Breakdown (purely aggregate, safe for both modes)
  const annualStmt = buildJalaliAnnualStatement(members, allTransactions, loans, settings);
  const monthNames = JALALI_MONTH_NAMES[language];
  const annualSheetRows: XlsxRowInput[] = [
    [
      {
        v: `${trLang(language, 'ترازنامه سالانه و تفکیک ماه‌به‌ماه سال', 'الميزان السنوي والشهري لعام', 'Annual & Monthly Statement')} ${localizeDigits(
          annualStmt.selectedYear,
          language
        )}`,
        s: 3,
      },
    ],
    [trLang(language, 'مانده اول دوره (انتقالی از سال قبل)', 'الرصيد الافتتاحي', 'Opening Balance'), annualStmt.openingTotalBalance, currency],
    [trLang(language, 'مانده پایان دوره کل صندوق', 'الرصيد الختامي', 'Closing Balance'), annualStmt.closingTotalBalance, currency],
    [trLang(language, 'مانده پایان دوره حساب قرض‌الحسنه', 'رصيد القرض الحسن الختامي', 'Closing Qard Balance'), annualStmt.closingQardBalance, currency],
    [trLang(language, 'مانده پایان دوره حساب زکات و خیرات', 'رصيد الزكاة الختامي', 'Closing Zakat Balance'), annualStmt.closingZakatBalance, currency],
    [],
    [
      { v: trLang(language, 'ماه', 'الشهر', 'Month'), s: 1 },
      { v: trLang(language, 'حق عضویت', 'الاشتراكات', 'Dues'), s: 1 },
      { v: trLang(language, 'زکات و خیرات', 'الزكاة والخيرات', 'Zakat & Charity'), s: 1 },
      { v: trLang(language, 'اقساط وصولی', 'الأقساط', 'Repayments'), s: 1 },
      { v: trLang(language, 'وام پرداختی', 'القروض', 'Loans Out'), s: 1 },
      { v: trLang(language, 'کمک بلاعوض و هزینه', 'المنح والمصاريف', 'Grants/Exp'), s: 1 },
      { v: trLang(language, 'خالص تغییر ماه', 'صافي التغير', 'Net Delta'), s: 1 },
    ],
    ...annualStmt.monthlyRows.map((mr) => [
      monthNames[mr.monthIndex - 1],
      mr.duesInflow,
      mr.zakatInflow,
      mr.repaymentsInflow,
      mr.loansOutflow,
      mr.grantsAndExpensesOutflow,
      mr.netMonthlyDelta,
    ]),
  ];

  // Sheet 6: Member-by-Member Month-by-Month Membership Dues & Remaining Balance (Strictly Dues Only)
  const duesMonthlyHeader: XlsxRowInput = [
    { v: trLang(language, 'ردیف', '#', 'No.'), s: 1 },
    { v: trLang(language, 'نام و نام خانوادگی', 'الاسم', 'Member'), s: 1 },
    { v: trLang(language, 'طرح', 'الخطة', 'Plan'), s: 1 },
    ...monthNames.map((mName) => ({ v: mName, s: 1 })),
    { v: trLang(language, 'جمع پرداختی سال', 'جمع المدفوع في العام', 'Total Paid (Year)'), s: 1 },
    { v: trLang(language, 'مانده حق عضویت', 'متبقي الاشتراك', 'Remaining Dues'), s: 1 },
  ];

  const memberDuesMonthlySheetRows: XlsxRowInput[] = [
    [
      {
        v: `${trLang(
          language,
          'وضعیت پرداختی و مانده حق عضویت اعضا',
          'جدول مدفوعات ومتبقي الاشتراكات للأعضاء',
          'Member Membership Dues Payments & Remaining Balance Matrix'
        )} — ${localizeDigits(annualStmt.selectedYear, language)}`,
        s: 3,
      },
    ],
    [trLang(language, 'تاریخ تهیه گزارش', 'تاريخ التقرير', 'Generated At'), exportTime],
    [],
    duesMonthlyHeader,
    ...annualStmt.memberRows.map((row, idx) => [
      idx + 1,
      row.member.fullName,
      row.member.membershipPlan === 'annual'
        ? trLang(language, 'سالیانه', 'سنوي', 'Annual')
        : trLang(language, 'ماهیانه', 'شهري', 'Monthly'),
      ...row.monthlyDuesPaid,
      row.totalDuesPaidInYear,
      row.duesRemainingBalance,
    ]),
  ];

  // Sheet 7: Member-by-Member Month-by-Month Loan Remaining Balances (Strictly Loans Only)
  const loanMonthlyHeader: XlsxRowInput = [
    { v: trLang(language, 'ردیف', '#', 'No.'), s: 1 },
    { v: trLang(language, 'نام عضو', 'الاسم', 'Member'), s: 1 },
    { v: trLang(language, 'مانده انتقالی اول سال', 'رصيد افتتاحي', 'Opening'), s: 1 },
    ...monthNames.map((mName) => ({ v: `${mName} (${trLang(language, 'مانده', 'المتبقي', 'Bal')})`, s: 1 })),
    { v: trLang(language, 'تسهیلات اعطایی سال', 'قروض العام', 'Disbursed'), s: 1 },
    { v: trLang(language, 'اقساط بازپرداختی سال', 'المسدد', 'Repaid'), s: 1 },
    { v: trLang(language, 'مانده فعلی تسهیلات', 'المتبقي الحالي', 'Closing Loan Bal'), s: 1 },
  ];

  const loanHoldersMonthly = annualStmt.memberLoanRows.filter((r) => r.hasAnyLoanHistory);
  const memberLoansMonthlySheetRows: XlsxRowInput[] = [
    [
      {
        v: `${trLang(
          language,
          'مانده تسهیلات و اقساط اعضا',
          'سجل مانده القروض للأعضاء',
          'Member Loan Remaining Balances Ledger'
        )} — ${localizeDigits(annualStmt.selectedYear, language)}`,
        s: 3,
      },
    ],
    [trLang(language, 'تاریخ تهیه گزارش', 'تاريخ التقرير', 'Generated At'), exportTime],
    [],
    loanMonthlyHeader,
    ...loanHoldersMonthly.map((row, idx) => [
      idx + 1,
      row.member.fullName,
      row.openingLoanBalance,
      ...row.monthlyLoanCells.map((c) => c.endOfMonthRemainingBalance),
      row.yearDisbursedTotal,
      row.yearRepaidTotal,
      row.currentTotalRemainingBalance,
    ]),
  ];

  // Sheet 8: Completely Separate Zakat, Sadaqah & Charitable Donations Matrix
  const donationMonthlyHeader: XlsxRowInput = [
    { v: trLang(language, 'ردیف', '#', 'No.'), s: 1 },
    { v: trLang(language, 'نام مشارکت‌کننده / خیر', 'الاسم / المتبرع', 'Member / Donor'), s: 1 },
    ...monthNames.map((mName) => ({ v: mName, s: 1 })),
    { v: trLang(language, 'دفعات واریز', 'عدد المرات', 'Count'), s: 1 },
    { v: trLang(language, 'جمع زکات و خیرات سال', 'إجمالي العام', 'Year Donations Total'), s: 1 },
  ];

  const activeDonationRows = annualStmt.memberDonationRows.filter((r) => r.hasAnyDonationInYear);
  const donationRowsForSheet =
    activeDonationRows.length > 0 ? activeDonationRows : annualStmt.memberDonationRows;
  const memberDonationsMonthlySheetRows: XlsxRowInput[] = [
    [
      {
        v: `${trLang(
          language,
          'بخش مجزای زکات، صدقات و امور خیریه',
          'القسم المنفصل للزكاة والصدقات وأعمال الخير',
          'Separate Zakat, Sadaqah & Charitable Donations Ledger'
        )} — ${localizeDigits(annualStmt.selectedYear, language)}`,
        s: 3,
      },
    ],
    [trLang(language, 'تاریخ تهیه گزارش', 'تاريخ التقرير', 'Generated At'), exportTime],
    [],
    donationMonthlyHeader,
    ...donationRowsForSheet.map((row, idx) => [
      idx + 1,
      row.member.fullName,
      ...row.monthlyDonationsPaid,
      row.donationsCountInYear,
      row.totalDonationsInYear,
    ]),
    ...(annualStmt.nonMemberZakatInflowInYear > 0
      ? [
          [
            '—',
            trLang(language, 'سایر خیرین / واریزی‌های عمومی', 'متبرعون خارجيون / تبرعات عامة', 'Other / General Donors'),
            ...annualStmt.nonMemberMonthlyDonations,
            '—',
            annualStmt.nonMemberZakatInflowInYear,
          ],
        ]
      : []),
  ];

  const sheets: XlsxSheetSpec[] = isAnonymousPublic
    ? [
        { name: trLang(language, 'خلاصه تراز عمومی', 'ملخص عام', 'Public Summary'), rows: summaryRows, rtl: isRtl },
        { name: trLang(language, 'سرفصل‌های کمک بی‌نام', 'فئات المساعدات', 'Aid Categories'), rows: anonCategoriesRows, rtl: isRtl },
        { name: trLang(language, 'دفتر کل بی‌نام', 'السجل العام', 'Anon Ledger'), rows: publicTxRows, rtl: isRtl },
        { name: trLang(language, 'تراز سالانه و ماهانه', 'السنوي والشهري', 'Annual & Monthly'), rows: annualSheetRows, rtl: isRtl },
      ]
    : [
        { name: trLang(language, 'خلاصه صندوق', 'ملخص الصندوق', 'Fund Summary'), rows: summaryRows, rtl: isRtl },
        { name: trLang(language, 'سرفصل‌های کمک بی‌نام', 'فئات المساعدات', 'Aid Categories'), rows: anonCategoriesRows, rtl: isRtl },
        { name: trLang(language, 'ریز تراکنش‌ها', 'تفاصيل المعاملات', 'Transactions'), rows: txRows, rtl: isRtl },
        { name: trLang(language, 'پرداختی اعضا', 'مدفوعات الأعضاء', 'Members'), rows: memberSheetRows, rtl: isRtl },
        { name: trLang(language, 'تسهیلات قرض‌الحسنه', 'القروض الحسنة', 'Loans'), rows: loanRows, rtl: isRtl },
        { name: trLang(language, 'تراز سالانه و ماهانه', 'السنوي والشهري', 'Annual & Monthly'), rows: annualSheetRows, rtl: isRtl },
        { name: trLang(language, 'وضعیت حق عضویت ماه‌به‌ماه', 'الاشتراكات الشهري', 'Monthly Dues Matrix'), rows: memberDuesMonthlySheetRows, rtl: isRtl },
        { name: trLang(language, 'مانده تسهیلات ماه‌به‌ماه', 'مانده القروض الشهري', 'Monthly Loan Balances'), rows: memberLoansMonthlySheetRows, rtl: isRtl },
        { name: trLang(language, 'زکات و خیرات ماهانه', 'الزكاة والتبرعات الشهرية', 'Monthly Zakat & Charity'), rows: memberDonationsMonthlySheetRows, rtl: isRtl },
      ];

  const blob = buildXlsxBlob(sheets);
  const fileName = isAnonymousPublic
    ? `charity-public-anonymous-report-${getSafeFileStamp()}.xlsx`
    : `charity-fund-report-${getSafeFileStamp()}.xlsx`;
  return saveBlobWithPickerOrDownload(
    blob,
    fileName,
    trLang(language, 'فایل اکسل گزارش صندوق خیریه (.xlsx)', 'ملف إكسل تقرير الصندوق (.xlsx)', 'Charity Fund Excel Report (.xlsx)'),
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    '.xlsx'
  );
}

// ============================================================================
// 2) EXPORT TO MULTI-PAGE RTL PDF - Manager Only
// ============================================================================

const PDF_PAGE_W = 1040;
const PDF_PAGE_H = 1471; // Exact A4 ratio (297 / 210)
const FONT_STACK = '"Vazirmatn", "Noto Sans Arabic", Tahoma, Arial, sans-serif';

function escHtml(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function chunkArray<T>(arr: T[], size: number): T[][] {
  if (arr.length === 0) return [];
  const res: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    res.push(arr.slice(i, i + size));
  }
  return res;
}

function renderPdfPageShell(params: {
  fundTitle: string;
  sectionTitle: string;
  subtitle?: string;
  exportTime: string;
  pageNumber: number;
  totalPages: number;
  isRtl: boolean;
  language: 'fa' | 'ar' | 'en';
  bodyHtml: string;
  isAnonymousPublic?: boolean;
}): HTMLDivElement {
  const { fundTitle, sectionTitle, subtitle, exportTime, pageNumber, totalPages, isRtl, language, bodyHtml, isAnonymousPublic } = params;
  const dir = isRtl ? 'rtl' : 'ltr';
  const alignStart = isRtl ? 'right' : 'left';
  const alignEnd = isRtl ? 'left' : 'right';

  const el = document.createElement('div');
  el.setAttribute('dir', dir);
  el.style.cssText = [
    `width:${PDF_PAGE_W}px`,
    `height:${PDF_PAGE_H}px`,
    'box-sizing:border-box',
    'background-color:#ffffff',
    'color:#0f172a',
    `font-family:${FONT_STACK}`,
    `direction:${dir}`,
    `text-align:${alignStart}`,
    'padding:34px 36px 28px 36px',
    'display:flex',
    'flex-direction:column',
    'justify-content:space-between',
    'overflow:hidden',
  ].join(';');

  const managerBadge = isAnonymousPublic
    ? trLang(language, 'نسخه بی‌نام عمومی • حفظ کامل آبرو', 'نسخة عامة بدون أسماء • حفظ الكرامة', 'Public Anonymous Report • Dignity Protected')
    : trLang(language, 'گزارش اختصاصی مدیر صندوق', 'تقرير خاص بمدير الصندوق', 'Fund Manager Confidential Report');
  const badgeStyle = isAnonymousPublic
    ? 'background-color:#fffbeb;border:1px solid #fde68a;color:#92400e;'
    : 'background-color:#ecfdf5;border:1px solid #a7f3d0;color:#065f46;';
  const pageLabel = `${trLang(language, 'صفحه', 'صفحة', 'Page')} ${localizeDigits(pageNumber, language)} ${trLang(language, 'از', 'من', 'of')} ${localizeDigits(totalPages, language)}`;

  el.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:14px;flex:1;min-height:0;">
      <div style="border-bottom:2px solid #047857;padding-bottom:12px;display:flex;align-items:flex-start;justify-content:space-between;gap:16px;">
        <div style="min-width:0;flex:1;">
          <div style="font-size:19px;font-weight:900;color:#064e3b;line-height:1.35;">${escHtml(fundTitle)}</div>
          <div style="font-size:13px;font-weight:700;color:#334155;margin-top:3px;">${escHtml(sectionTitle)}</div>
          ${subtitle ? `<div style="font-size:11px;color:#475569;margin-top:3px;">${escHtml(subtitle)}</div>` : ''}
        </div>
        <div style="text-align:${alignEnd};flex-shrink:0;">
          <div style="display:inline-block;padding:4px 10px;border-radius:8px;${badgeStyle}font-size:11px;font-weight:800;">
            ${escHtml(managerBadge)}
          </div>
          <div style="font-size:11px;color:#64748b;margin-top:5px;">
            ${escHtml(trLang(language, 'تاریخ تهیه:', 'تاريخ الإعداد:', 'Generated:'))} ${escHtml(exportTime)}
          </div>
        </div>
      </div>
      <div style="flex:1;min-height:0;display:flex;flex-direction:column;gap:12px;">
        ${bodyHtml}
      </div>
    </div>
    <div style="border-top:1px solid #cbd5e1;padding-top:10px;margin-top:10px;display:flex;align-items:center;justify-content:space-between;font-size:11px;color:#64748b;">
      <span>${escHtml(fundTitle)}</span>
      <span style="font-weight:700;color:#334155;">${escHtml(pageLabel)}</span>
    </div>
  `;
  return el;
}

async function capturePageToPngDataUrl(pageEl: HTMLDivElement): Promise<string> {
  // Primary renderer: dom-to-image (native browser SVG foreignObject -> preserves RTL, ligatures & Vazirmatn)
  try {
    const domtoimageModule: any = await import('dom-to-image');
    const domtoimage: any = domtoimageModule.default || domtoimageModule;
    const dataUrl = await domtoimage.toPng(pageEl, {
      bgcolor: '#ffffff',
      width: PDF_PAGE_W,
      height: PDF_PAGE_H,
      style: {
        opacity: '1',
        visibility: 'visible',
        position: 'static',
      },
    });
    if (typeof dataUrl === 'string' && dataUrl.startsWith('data:image/')) {
      return dataUrl;
    }
  } catch (domErr) {
    console.warn('dom-to-image PDF page capture failed, falling back to html2canvas:', domErr);
  }

  // Fallback renderer: html2canvas with Tailwind oklch stylesheets stripped in clone
  const html2canvasModule: any = await import('html2canvas');
  const html2canvas: any = html2canvasModule.default || html2canvasModule;
  const canvas = await html2canvas(pageEl, {
    scale: 1.5,
    useCORS: true,
    backgroundColor: '#ffffff',
    logging: false,
    width: PDF_PAGE_W,
    height: PDF_PAGE_H,
    onclone: (clonedDoc: Document) => {
      clonedDoc.querySelectorAll('style, link[rel="stylesheet"]').forEach((node) => {
        node.remove();
      });
    },
  });
  return canvas.toDataURL('image/png', 0.95);
}

export async function exportCharityReportToPdf(payload: CharityExportPayload): Promise<boolean> {
  const { settings, members, transactions, allTransactions, loans, summary, language, filterSummaryText } = payload;
  const isAnonymousPublic = payload.mode === 'anonymous_public';
  const isRtl = language !== 'en';
  const alignStart = isRtl ? 'right' : 'left';
  const currency = settings.currencyUnit || 'تومان';
  const fundTitle = settings.fundName || trLang(language, 'صندوق خیریه و قرض‌الحسنه', 'صندوق الخيرات والقرض الحسن', 'Charity Fund');
  const exportTime = getExportTimestampDisplay(language);
  const memberById = new Map<string, CharityFundMember>();
  members.forEach((m) => memberById.set(m.id, m));

  const contribRows = isAnonymousPublic ? [] : buildMemberContributionRows(members, allTransactions);
  const anonAidSummary = buildAnonymousAidCategorySummary(allTransactions, language, false);

  // Build Summary HTML block for Page 1
  const kpiCard = (label: string, val: string, accent: string) => `
    <div style="border:1px solid #cbd5e1;border-radius:10px;padding:10px 12px;background-color:#f8fafc;">
      <div style="font-size:11px;font-weight:700;color:#475569;">${escHtml(label)}</div>
      <div style="font-size:14px;font-weight:900;color:${accent};margin-top:4px;">${escHtml(val)}</div>
    </div>
  `;

  const dignityNoticeHtml = isAnonymousPublic
    ? `<div style="border:1px solid #a7f3d0;border-radius:10px;padding:9px 12px;background-color:#ecfdf5;color:#065f46;font-size:11px;font-weight:700;">
        ${escHtml(
          trLang(
            language,
            'بیانیه حفظ آبرو: این نسخه مخصوص انتشار عمومی در جمع خاندان تهیه شده و کلیه اسامی دریافت‌کنندگان کمک، وام‌گیرندگان، اعضا و کدهای رهگیری برای حفظ کرامت انسانی پنهان شده‌اند.',
            'بيان حفظ الكرامة: هذه النسخة مخصصة للنشر العام وتم إخفاء جميع أسماء المستفيدين والمقترضين والأعضاء وأرقام المراجع.',
            'Dignity Safeguard: All recipient, borrower, member names and tracking codes are masked for safe public sharing.'
          )
        )}
      </div>`
    : '';

  const summaryHtml = `
    ${dignityNoticeHtml}
    <div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;">
      ${kpiCard(trLang(language, 'کل منابع و واریزی‌ها', 'إجمالي الموارد', 'Total Inflows'), `${formatNum(summary.totalTotalInflow, language)} ${currency}`, '#047857')}
      ${kpiCard(trLang(language, 'تسهیلات اعطایی', 'القروض المصروفة', 'Loans Disbursed'), `${formatNum(summary.effectiveLoanDisbursed, language)} ${currency}`, '#0369a1')}
      ${kpiCard(trLang(language, 'اقساط وصولی', 'الأقساط المحصلة', 'Repaid'), `${formatNum(summary.effectiveRepaid, language)} ${currency}`, '#4338ca')}
      ${kpiCard(trLang(language, 'موجودی نقد کل صندوق', 'إجمالي الرصيد المتاح', 'Total Available Balance'), `${formatNum(summary.availableCashBalance, language)} ${currency}`, '#0f172a')}
    </div>
    <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;">
      ${kpiCard(trLang(language, 'موجودی حساب قرض‌الحسنه', 'رصيد القرض الحسن', 'Qard al-Hasan Balance'), `${formatNum(summary.qardAvailableBalance ?? 0, language)} ${currency}`, '#0369a1')}
      ${kpiCard(trLang(language, 'موجودی حساب زکات و خیرات', 'رصيد الزكاة والخيرات', 'Zakat & Charity Balance'), `${formatNum(summary.zakatAvailableBalance ?? 0, language)} ${currency}`, '#b45309')}
      ${kpiCard(trLang(language, 'مصارف امور خیریه بلاعوض', 'المساعدات الخيرية', 'Charity Grants'), `${formatNum(summary.totalCharityGrantsOutflow, language)} ${currency}`, '#b45309')}
    </div>
    <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;">
      ${kpiCard(trLang(language, 'تعداد کل اعضای فعال', 'الأعضاء النشطون', 'Active Members'), `${localizeDigits(summary.activeMembersCount, language)} ${trLang(language, 'نفر', 'عضو', '')}`, '#0f172a')}
      ${kpiCard(trLang(language, 'پرداخت‌کنندگان حق عضویت', 'المسددون للاشتراك', 'Paid Dues Members'), `${localizeDigits(summary.paidMembershipMembersCount, language)} ${trLang(language, 'نفر', 'عضو', '')}`, '#047857')}
      ${kpiCard(trLang(language, 'پرونده‌های وام فعال / تسویه', 'ملفات القروض', 'Active / Settled Loans'), `${localizeDigits(summary.activeLoansCount, language)} / ${localizeDigits(summary.settledLoansCount, language)} ${trLang(language, 'فقره', 'قرض', '')}`, '#0369a1')}
    </div>
  `;

  const buildAnonAidCategoriesTableHtml = () => {
    const thStyle = `padding:7px 8px;background-color:#fffbeb;color:#92400e;border:1px solid #fde68a;font-size:11px;font-weight:800;text-align:${alignStart};white-space:nowrap;`;
    const tdStyle = `padding:6px 8px;border:1px solid #e2e8f0;font-size:11px;color:#0f172a;text-align:${alignStart};vertical-align:middle;`;
    const rowsHtml =
      anonAidSummary.categories.length === 0
        ? `<tr><td colspan="5" style="${tdStyle};text-align:center;color:#64748b;padding:12px;">${escHtml(
            trLang(language, 'هنوز کمک خیریه‌ای در این بخش ثبت نشده است.', 'لا توجد منح مسجلة بعد.', 'No grants recorded yet.')
          )}</td></tr>`
        : anonAidSummary.categories
            .map(
              (c, idx) => `
              <tr style="background-color:${idx % 2 === 1 ? '#f8fafc' : '#ffffff'};">
                <td style="${tdStyle};font-weight:800;">${escHtml(c.categoryTitle)}</td>
                <td style="${tdStyle};text-align:center;font-weight:700;">${escHtml(localizeDigits(c.count, language))} ${escHtml(trLang(language, 'پرونده', 'حالة', ''))}</td>
                <td style="${tdStyle};text-align:center;color:#047857;font-weight:700;">${escHtml(localizeDigits(c.committeeVerifiedCount, language))}</td>
                <td style="${tdStyle};font-weight:800;color:#b45309;white-space:nowrap;">${escHtml(formatNum(c.totalAmount, language))} ${escHtml(currency)}</td>
                <td style="${tdStyle};text-align:center;font-weight:700;">${escHtml(localizeDigits(c.sharePercent, language))}%</td>
              </tr>
            `
            )
            .join('');
    return `
      <div style="font-size:13px;font-weight:900;color:#0f172a;margin-top:2px;">
        ${escHtml(
          trLang(
            language,
            'شفافیت مصارف خیریه به تفکیک سرفصل‌ها (گزارش بی‌نام)',
            'شفافية المنح الخيرية حسب الفئة (بدون أسماء)',
            'Anonymous Categorical Aid Summary'
          )
        )}
      </div>
      <table style="width:100%;border-collapse:collapse;">
        <thead>
          <tr>
            <th style="${thStyle}">${escHtml(trLang(language, 'سرفصل کمک', 'الفئة', 'Category'))}</th>
            <th style="${thStyle};text-align:center;">${escHtml(trLang(language, 'تعداد پرونده', 'الحالات', 'Cases'))}</th>
            <th style="${thStyle};text-align:center;">${escHtml(trLang(language, 'تایید کمیته ۲ نفره', 'اعتماد اللجنة', '2-Comm Verified'))}</th>
            <th style="${thStyle}">${escHtml(trLang(language, 'جمع مبلغ', 'المبلغ', 'Amount'))}</th>
            <th style="${thStyle};text-align:center;">${escHtml(trLang(language, 'سهم (%)', 'النسبة', 'Share'))}</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    `;
  };

  const hideIndividualAidRows = Boolean(settings.publicReportSections?.hideIndividualAidRowsInPublic);
  const publicTransactionsList = isAnonymousPublic
    ? transactions
        .filter(
          (t) =>
            t.status === 'approved' &&
            !(hideIndividualAidRows && t.type === 'charity_grant' && isTxConfidential(t, settings))
        )
        .map((t) => sanitizeCharityTransactionPublic(t, settings))
    : transactions;

  const buildTxTableHtml = (rows: CharityFundTransaction[], startIndex: number, includeTotals: boolean) => {
    const thStyle = `padding:7px 8px;background-color:#ecfdf5;color:#064e3b;border:1px solid #cbd5e1;font-size:11px;font-weight:800;text-align:${alignStart};white-space:nowrap;`;
    const tdStyle = `padding:6px 8px;border:1px solid #e2e8f0;font-size:11px;color:#0f172a;text-align:${alignStart};vertical-align:middle;`;

    let totalApprovedIn = 0;
    let totalApprovedOut = 0;
    if (includeTotals) {
      for (const t of publicTransactionsList) {
        if (t.status !== 'approved') continue;
        const amt = Math.max(0, Number(t.amount) || 0);
        if (isTxInflow(t.type)) totalApprovedIn += amt;
        else totalApprovedOut += amt;
      }
    }

    const bodyRows =
      rows.length === 0
        ? `<tr><td colspan="${isAnonymousPublic ? 6 : 7}" style="${tdStyle};text-align:center;color:#64748b;padding:18px;">${escHtml(
            trLang(language, 'تراکنشی یافت نشد.', 'لا توجد معاملات.', 'No transactions found.')
          )}</td></tr>`
        : rows
            .map((tx, idx) => {
              const linkedMem = tx.memberId ? memberById.get(tx.memberId) : undefined;
              const conf = isTxConfidential(tx, settings);
              const pubInfo = buildPublicTxLabel(tx, language, settings);
              const name = isAnonymousPublic
                ? conf
                  ? pubInfo.title
                  : tx.type === 'charity_donation'
                  ? trLang(language, 'خیر نیکوکار (مشارکت عمومی)', 'متبرع كريم', 'Public Donor')
                  : tx.type === 'membership_dues'
                  ? trLang(language, 'عضو مشارکت‌کننده صندوق', 'عضو مساهم', 'Participating Member')
                  : tx.publicCategoryTitle || getTxTypeText(tx.type, language)
                : tx.memberName || linkedMem?.fullName || '—';
              const statusBg =
                tx.status === 'approved' ? '#ecfdf5' : tx.status === 'rejected' ? '#fff1f2' : '#fffbeb';
              const statusColor =
                tx.status === 'approved' ? '#065f46' : tx.status === 'rejected' ? '#9f1239' : '#92400e';
              const amountColor = isTxInflow(tx.type) ? '#047857' : '#b45309';
              const detailsCell = isAnonymousPublic
                ? conf
                  ? pubInfo.notes
                  : trLang(language, 'تاییدشده در دفتر عمومی', 'معتمد في السجل العام', 'Verified public ledger')
                : [tx.trackingCode ? `#${tx.trackingCode}` : '', tx.notes || ''].filter(Boolean).join(' • ') || '—';

              return `
                <tr style="background-color:${idx % 2 === 1 ? '#f8fafc' : '#ffffff'};">
                  <td style="${tdStyle};width:34px;text-align:center;color:#64748b;">${escHtml(localizeDigits(startIndex + idx + 1, language))}</td>
                  <td style="${tdStyle};font-weight:700;">${escHtml(name)}</td>
                  <td style="${tdStyle}">${escHtml(getTxTypeText(tx.type, language))}</td>
                  <td style="${tdStyle};font-weight:800;color:${amountColor};white-space:nowrap;">${escHtml(formatNum(tx.amount, language))} ${escHtml(currency)}</td>
                  ${
                    isAnonymousPublic
                      ? ''
                      : `<td style="${tdStyle};white-space:nowrap;">
                          <span style="display:inline-block;padding:2px 6px;border-radius:6px;background-color:${statusBg};color:${statusColor};font-size:10px;font-weight:800;">
                            ${escHtml(getTxStatusText(tx.status, language))}
                          </span>
                        </td>`
                  }
                  <td style="${tdStyle};white-space:nowrap;color:#475569;">${escHtml(localizeDigits(tx.dateStr, language))}</td>
                  <td style="${tdStyle};color:#475569;max-width:210px;word-break:break-word;">${escHtml(detailsCell)}</td>
                </tr>
              `;
            })
            .join('');

    const footerRow = includeTotals
      ? `
        <tr style="background-color:#f1f5f9;font-weight:900;">
          <td colspan="3" style="${tdStyle};font-weight:900;">${escHtml(
            trLang(language, 'جمع مبالغ تاییدشده در این گزارش', 'مجموع المبالغ المعتمدة', 'Approved Totals')
          )}</td>
          <td colspan="${isAnonymousPublic ? 3 : 4}" style="${tdStyle};font-weight:800;">
            <span style="color:#047857;">${escHtml(trLang(language, 'دریافتی:', 'المقبوضات:', 'Inflows:'))} ${escHtml(formatNum(totalApprovedIn, language))} ${escHtml(currency)}</span>
            &nbsp;&nbsp;|&nbsp;&nbsp;
            <span style="color:#b45309;">${escHtml(trLang(language, 'پرداختی:', 'المدفوعات:', 'Outflows:'))} ${escHtml(formatNum(totalApprovedOut, language))} ${escHtml(currency)}</span>
          </td>
        </tr>
      `
      : '';

    return `
      <div style="font-size:13px;font-weight:900;color:#0f172a;margin-top:2px;">
        ${escHtml(
          isAnonymousPublic
            ? trLang(language, 'دفتر کل عمومی تراکنش‌ها (نسخه بی‌نام)', 'السجل العام للمعاملات (بدون أسماء)', 'Public Anonymized Transactions Ledger')
            : trLang(language, 'ریز تراکنش‌ها، دریافتی‌ها و پرداختی‌های صندوق', 'سجل المعاملات والمقبوضات والمدفوعات', 'Transactions, Receipts & Payments Ledger')
        )}
        (${escHtml(localizeDigits(publicTransactionsList.length, language))})
      </div>
      <table style="width:100%;border-collapse:collapse;table-layout:auto;">
        <thead>
          <tr>
            <th style="${thStyle};text-align:center;">#</th>
            <th style="${thStyle}">${escHtml(
              isAnonymousPublic
                ? trLang(language, 'عنوان عمومی / سرفصل (بی‌نام)', 'العنوان العام', 'Public Label')
                : trLang(language, 'نام عضو / ذی‌نفع', 'الاسم', 'Member / Beneficiary')
            )}</th>
            <th style="${thStyle}">${escHtml(trLang(language, 'نوع تراکنش', 'النوع', 'Type'))}</th>
            <th style="${thStyle}">${escHtml(trLang(language, 'مبلغ', 'المبلغ', 'Amount'))}</th>
            ${isAnonymousPublic ? '' : `<th style="${thStyle}">${escHtml(trLang(language, 'وضعیت', 'الحالة', 'Status'))}</th>`}
            <th style="${thStyle}">${escHtml(trLang(language, 'تاریخ', 'التاريخ', 'Date'))}</th>
            <th style="${thStyle}">${escHtml(
              isAnonymousPublic
                ? trLang(language, 'توضیح عمومی', 'البيان العام', 'Public Note')
                : trLang(language, 'پیگیری / شرح', 'المرجع / البيان', 'Ref / Notes')
            )}</th>
          </tr>
        </thead>
        <tbody>${bodyRows}${footerRow}</tbody>
      </table>
    `;
  };

  const buildMembersTableHtml = (rows: MemberContributionRow[], startIndex: number, includeTotals: boolean) => {
    const thStyle = `padding:7px 8px;background-color:#ecfdf5;color:#064e3b;border:1px solid #cbd5e1;font-size:11px;font-weight:800;text-align:${alignStart};white-space:nowrap;`;
    const tdStyle = `padding:6px 8px;border:1px solid #e2e8f0;font-size:11px;color:#0f172a;text-align:${alignStart};vertical-align:middle;`;

    const bodyRows =
      rows.length === 0
        ? `<tr><td colspan="7" style="${tdStyle};text-align:center;color:#64748b;padding:18px;">${escHtml(
            trLang(language, 'عضوی ثبت نشده است.', 'لا يوجد أعضاء.', 'No members found.')
          )}</td></tr>`
        : rows
            .map((r, idx) => {
              const planLabel =
                r.member.membershipPlan === 'annual'
                  ? trLang(language, 'سالیانه', 'سنوي', 'Annual')
                  : trLang(language, 'ماهیانه', 'شهري', 'Monthly');
              const duesBadge = r.hasPaidDues
                ? `<span style="color:#065f46;font-weight:800;">${escHtml(trLang(language, 'پرداخت‌شده', 'مسدد', 'Paid'))}</span>`
                : `<span style="color:#b45309;font-weight:800;">${escHtml(trLang(language, 'پرداخت‌نشده', 'غير مسدد', 'Pending'))}</span>`;
              return `
                <tr style="background-color:${idx % 2 === 1 ? '#f8fafc' : '#ffffff'};">
                  <td style="${tdStyle};width:34px;text-align:center;color:#64748b;">${escHtml(localizeDigits(startIndex + idx + 1, language))}</td>
                  <td style="${tdStyle};font-weight:700;">${escHtml(r.member.fullName)}</td>
                  <td style="${tdStyle}">${escHtml(planLabel)}</td>
                  <td style="${tdStyle}">${duesBadge}</td>
                  <td style="${tdStyle};white-space:nowrap;">${escHtml(formatNum(r.duesPaid, language))} ${escHtml(currency)}</td>
                  <td style="${tdStyle};white-space:nowrap;">${escHtml(formatNum(r.donationsPaid, language))} ${escHtml(currency)}</td>
                  <td style="${tdStyle};font-weight:800;color:#047857;white-space:nowrap;">${escHtml(formatNum(r.totalContributed, language))} ${escHtml(currency)}</td>
                </tr>
              `;
            })
            .join('');

    const totalDues = contribRows.reduce((s, r) => s + r.duesPaid, 0);
    const totalDon = contribRows.reduce((s, r) => s + r.donationsPaid, 0);
    const totalAll = contribRows.reduce((s, r) => s + r.totalContributed, 0);

    const footerRow = includeTotals
      ? `
        <tr style="background-color:#f1f5f9;font-weight:900;">
          <td colspan="4" style="${tdStyle};font-weight:900;">${escHtml(
            trLang(language, 'جمع کل مشارکت اعضا', 'مجموع مساهمات الأعضاء', 'Total Member Contributions')
          )}</td>
          <td style="${tdStyle};font-weight:800;">${escHtml(formatNum(totalDues, language))} ${escHtml(currency)}</td>
          <td style="${tdStyle};font-weight:800;">${escHtml(formatNum(totalDon, language))} ${escHtml(currency)}</td>
          <td style="${tdStyle};font-weight:900;color:#047857;">${escHtml(formatNum(totalAll, language))} ${escHtml(currency)}</td>
        </tr>
      `
      : '';

    return `
      <div style="font-size:13px;font-weight:900;color:#0f172a;">
        ${escHtml(trLang(language, 'خلاصه پرداختی‌ها و کمک‌های خیریه به تفکیک اعضا', 'ملخص مدفوعات وتبرعات الأعضاء', 'Member Payments & Charity Contributions Summary'))}
        (${escHtml(localizeDigits(contribRows.length, language))})
      </div>
      <table style="width:100%;border-collapse:collapse;">
        <thead>
          <tr>
            <th style="${thStyle};text-align:center;">#</th>
            <th style="${thStyle}">${escHtml(trLang(language, 'نام و نام خانوادگی', 'الاسم', 'Member'))}</th>
            <th style="${thStyle}">${escHtml(trLang(language, 'طرح', 'الخطة', 'Plan'))}</th>
            <th style="${thStyle}">${escHtml(trLang(language, 'حق عضویت', 'حالة الاشتراك', 'Dues Status'))}</th>
            <th style="${thStyle}">${escHtml(trLang(language, 'جمع حق عضویت', 'الاشتراكات', 'Dues Paid'))}</th>
            <th style="${thStyle}">${escHtml(trLang(language, 'زکات و خیرات', 'الزكاة والخيرات', 'Zakat & Charity'))}</th>
            <th style="${thStyle}">${escHtml(trLang(language, 'جمع کل واریزی', 'الإجمالي', 'Total Paid'))}</th>
          </tr>
        </thead>
        <tbody>${bodyRows}${footerRow}</tbody>
      </table>
    `;
  };

  const buildLoansTableHtml = (rows: CharityLoanRecord[], startIndex: number) => {
    const thStyle = `padding:7px 8px;background-color:#eff6ff;color:#1e3a8a;border:1px solid #cbd5e1;font-size:11px;font-weight:800;text-align:${alignStart};white-space:nowrap;`;
    const tdStyle = `padding:6px 8px;border:1px solid #e2e8f0;font-size:11px;color:#0f172a;text-align:${alignStart};vertical-align:middle;`;

    const bodyRows = rows
      .map((l, idx) => {
        const rem = l.type === 'grant' ? 0 : Math.max(0, (Number(l.principalAmount) || 0) - (Number(l.paidAmount) || 0));
        return `
          <tr style="background-color:${idx % 2 === 1 ? '#f8fafc' : '#ffffff'};">
            <td style="${tdStyle};width:34px;text-align:center;color:#64748b;">${escHtml(localizeDigits(startIndex + idx + 1, language))}</td>
            <td style="${tdStyle};font-weight:700;">${escHtml(l.borrowerName)}</td>
            <td style="${tdStyle}">${escHtml(
              l.type === 'grant'
                ? trLang(language, 'کمک بلاعوض', 'منحة غير مستردة', 'Non-Refundable Grant')
                : l.type === 'qard_al_hasan'
                ? trLang(language, 'قرض‌الحسنه', 'قرض حسن', 'Qard al-Hasan')
                : trLang(language, 'وام', 'قرض', 'Loan')
            )}</td>
            <td style="${tdStyle};white-space:nowrap;">${escHtml(formatNum(l.principalAmount, language))} ${escHtml(currency)}</td>
            <td style="${tdStyle};white-space:nowrap;color:#047857;">${escHtml(formatNum(l.paidAmount, language))} ${escHtml(currency)}</td>
            <td style="${tdStyle};white-space:nowrap;color:#b45309;">${escHtml(formatNum(rem, language))} ${escHtml(currency)}</td>
            <td style="${tdStyle}">${escHtml(getLoanStatusText(l.status, language))}</td>
            <td style="${tdStyle};color:#475569;">${escHtml(localizeDigits(l.startDate, language))}</td>
          </tr>
        `;
      })
      .join('');

    return `
      <div style="font-size:13px;font-weight:900;color:#0f172a;">
        ${escHtml(trLang(language, 'فهرست پرونده‌های وام و قرض‌الحسنه صندوق', 'سجل القروض الحسنة', 'Qard al-Hasan & Loans Portfolio'))}
        (${escHtml(localizeDigits(loans.length, language))})
      </div>
      <table style="width:100%;border-collapse:collapse;">
        <thead>
          <tr>
            <th style="${thStyle};text-align:center;">#</th>
            <th style="${thStyle}">${escHtml(trLang(language, 'وام‌گیرنده', 'المقترض', 'Borrower'))}</th>
            <th style="${thStyle}">${escHtml(trLang(language, 'نوع', 'النوع', 'Type'))}</th>
            <th style="${thStyle}">${escHtml(trLang(language, 'مبلغ اصل', 'الأصل', 'Principal'))}</th>
            <th style="${thStyle}">${escHtml(trLang(language, 'بازپرداخت‌شده', 'المسدد', 'Paid'))}</th>
            <th style="${thStyle}">${escHtml(trLang(language, 'مانده', 'المتبقي', 'Remaining'))}</th>
            <th style="${thStyle}">${escHtml(trLang(language, 'وضعیت', 'الحالة', 'Status'))}</th>
            <th style="${thStyle}">${escHtml(trLang(language, 'تاریخ', 'التاريخ', 'Date'))}</th>
          </tr>
        </thead>
        <tbody>${bodyRows}</tbody>
      </table>
    `;
  };

  // Plan clean pages without splitting any row across pages
  interface PagePlan {
    sectionTitle: string;
    subtitle?: string;
    bodyHtml: string;
  }
  const pagePlans: PagePlan[] = [];

  if (isAnonymousPublic) {
    pagePlans.push({
      sectionTitle: trLang(
        language,
        'گزارش شفافیت مالی عمومی و تفکیک بی‌نام سرفصل‌های کمک',
        'تقرير الشفافية المالية العام وتفصيل فئات المساعدات',
        'Public Transparency Overview & Anonymous Aid Categories'
      ),
      subtitle: filterSummaryText,
      bodyHtml: summaryHtml + buildAnonAidCategoriesTableHtml(),
    });

    const pubTxChunks = chunkArray(publicTransactionsList, 20);
    if (pubTxChunks.length === 0) {
      pagePlans.push({
        sectionTitle: trLang(language, 'دفتر کل عمومی تراکنش‌ها (بی‌نام)', 'السجل العام للمعاملات', 'Public Anonymized Ledger'),
        subtitle: filterSummaryText,
        bodyHtml: buildTxTableHtml([], 0, true),
      });
    } else {
      pubTxChunks.forEach((chunk, idx) => {
        pagePlans.push({
          sectionTitle:
            idx === 0
              ? trLang(language, 'دفتر کل عمومی تراکنش‌ها (نسخه بی‌نام)', 'السجل العام للمعاملات (بدون أسماء)', 'Public Anonymized Ledger')
              : trLang(language, 'ادامه دفتر کل عمومی (نسخه بی‌نام)', 'تتمة السجل العام (بدون أسماء)', 'Public Anonymized Ledger (Cont.)'),
          subtitle: filterSummaryText,
          bodyHtml: buildTxTableHtml(chunk, idx * 20, idx === pubTxChunks.length - 1),
        });
      });
    }
  } else {
    const firstPageTxLimit = 12;
    const nextPageTxLimit = 22;
    const firstTxSlice = publicTransactionsList.slice(0, firstPageTxLimit);
    const remainingTx = publicTransactionsList.slice(firstPageTxLimit);
    const remainingTxChunks = chunkArray(remainingTx, nextPageTxLimit);

    pagePlans.push({
      sectionTitle: trLang(language, 'خلاصه وضعیت مالی و ریز تراکنش‌ها', 'ملخص الوضع المالي وسجل المعاملات', 'Financial Summary & Transactions'),
      subtitle: filterSummaryText,
      bodyHtml: summaryHtml + buildTxTableHtml(firstTxSlice, 0, remainingTxChunks.length === 0),
    });

    remainingTxChunks.forEach((chunk, idx) => {
      const startIdx = firstPageTxLimit + idx * nextPageTxLimit;
      const isLastTxChunk = idx === remainingTxChunks.length - 1;
      pagePlans.push({
        sectionTitle: trLang(language, 'ادامه ریز تراکنش‌ها، دریافتی‌ها و پرداختی‌ها', 'تتمة سجل المعاملات والمقبوضات والمدفوعات', 'Transactions Ledger (Continued)'),
        subtitle: filterSummaryText,
        bodyHtml: buildTxTableHtml(chunk, startIdx, isLastTxChunk),
      });
    });

    // Member contributions pages
    const memberChunks = chunkArray(contribRows, 22);
    if (memberChunks.length === 0) {
      pagePlans.push({
        sectionTitle: trLang(language, 'پرداختی‌ها و کمک‌های اعضا', 'مدفوعات وتبرعات الأعضاء', 'Member Payments & Contributions'),
        bodyHtml: buildMembersTableHtml([], 0, true),
      });
    } else {
      memberChunks.forEach((chunk, idx) => {
        pagePlans.push({
          sectionTitle: trLang(language, 'گزارش پرداختی‌ها و کمک‌های اعضا', 'تقرير مدفوعات وتبرعات الأعضاء', 'Member Payments & Contributions'),
          bodyHtml: buildMembersTableHtml(chunk, idx * 22, idx === memberChunks.length - 1),
        });
      });
    }

    // Loans pages (if any loans exist)
    if (loans.length > 0) {
      const loanChunks = chunkArray(loans, 20);
      loanChunks.forEach((chunk, idx) => {
        pagePlans.push({
          sectionTitle: trLang(language, 'پرونده‌های وام و قرض‌الحسنه', 'ملفات القروض الحسنة', 'Loans & Qard al-Hasan Portfolio'),
          bodyHtml: buildLoansTableHtml(chunk, idx * 20),
        });
      });
    }

    // Separate Monthly Dues Matrix, Monthly Loan Balances & Separate Zakat/Charitable Donations Pages
    const annualStmtPdf = buildJalaliAnnualStatement(members, allTransactions, loans, settings);
    const pdfMonthNames = JALALI_MONTH_NAMES[language];
    const compactTh = `padding:4px 2.5px;background-color:#ecfdf5;color:#064e3b;border:1px solid #cbd5e1;font-size:8px;font-weight:800;text-align:center;white-space:nowrap;`;
    const compactTd = `padding:3.5px 2.5px;border:1px solid #e2e8f0;font-size:8px;color:#0f172a;text-align:center;vertical-align:middle;white-space:nowrap;`;

    const buildMonthlyDuesMatrixHtml = (rows: typeof annualStmtPdf.memberRows) => {
      const rHtml = rows
        .map(
          (r, idx) => `
          <tr style="background-color:${idx % 2 === 1 ? '#f8fafc' : '#ffffff'};">
            <td style="${compactTd};text-align:${alignStart};font-weight:700;">${escHtml(r.member.fullName)}</td>
            ${r.monthlyDuesPaid
              .map(
                (v) =>
                  `<td style="${compactTd};color:${v > 0 ? '#047857' : '#94a3b8'};font-weight:${v > 0 ? '800' : '400'};">${
                    v > 0 ? escHtml(formatNum(v, language)) : '·'
                  }</td>`
              )
              .join('')}
            <td style="${compactTd};font-weight:700;">${escHtml(formatNum(r.totalDuesPaidInYear, language))}</td>
            <td style="${compactTd};font-weight:800;color:${
            r.duesRemainingBalance > 0 ? '#be123c' : '#334155'
          };">${
            r.duesRemainingBalance > 0
              ? `${escHtml(trLang(language, 'بدهی:', 'مستحق:', 'Due:'))} ${escHtml(formatNum(r.duesRemainingBalance, language))}`
              : escHtml(trLang(language, '۰ (تسویه)', '٠ (مسدد)', '0 (Settled)'))
          }</td>
          </tr>
        `
        )
        .join('');
      return `
        <table style="width:100%;border-collapse:collapse;">
          <thead>
            <tr>
              <th style="${compactTh};text-align:${alignStart};">${escHtml(trLang(language, 'نام عضو', 'العضو', 'Member'))}</th>
              ${pdfMonthNames.map((m) => `<th style="${compactTh}">${escHtml(m)}</th>`).join('')}
              <th style="${compactTh}">${escHtml(trLang(language, 'جمع پرداختی سال', 'جمع المدفوع', 'Total Paid'))}</th>
              <th style="${compactTh}">${escHtml(trLang(language, 'مانده حق عضویت', 'متبقي الاشتراك', 'Remaining Dues'))}</th>
            </tr>
          </thead>
          <tbody>${rHtml}</tbody>
        </table>
      `;
    };

    if (annualStmtPdf.memberRows.length > 0) {
      chunkArray(annualStmtPdf.memberRows, 24).forEach((chunk) => {
        pagePlans.push({
          sectionTitle: trLang(
            language,
            `۱) وضعیت پرداختی و مانده حق عضویت اعضا — سال ${localizeDigits(annualStmtPdf.selectedYear, language)}`,
            '١) جدول مدفوعات ومتبقي الاشتراكات',
            `1) Membership Dues & Remaining Balance — ${annualStmtPdf.selectedYear}`
          ),
          bodyHtml: buildMonthlyDuesMatrixHtml(chunk),
        });
      });
    }

    const loanRowsForPdf = annualStmtPdf.memberLoanRows.filter((r) => r.hasAnyLoanHistory);
    if (loanRowsForPdf.length > 0) {
      const loanTh = `padding:4px 2.5px;background-color:#eff6ff;color:#1e3a8a;border:1px solid #cbd5e1;font-size:8px;font-weight:800;text-align:center;white-space:nowrap;`;
      const buildMonthlyLoanMatrixHtml = (rows: typeof loanRowsForPdf) => {
        const rHtml = rows
          .map(
            (r, idx) => `
            <tr style="background-color:${idx % 2 === 1 ? '#f8fafc' : '#ffffff'};">
              <td style="${compactTd};text-align:${alignStart};font-weight:700;">${escHtml(r.member.fullName)}</td>
              <td style="${compactTd}">${r.openingLoanBalance > 0 ? escHtml(formatNum(r.openingLoanBalance, language)) : '—'}</td>
              ${r.monthlyLoanCells
                .map(
                  (c) =>
                    `<td style="${compactTd};color:${c.endOfMonthRemainingBalance > 0 ? '#0369a1' : '#94a3b8'};font-weight:${
                      c.endOfMonthRemainingBalance > 0 ? '800' : '400'
                    };">${
                      c.endOfMonthRemainingBalance > 0 || c.disbursedInMonth > 0 || c.repaidInMonth > 0
                        ? escHtml(formatNum(c.endOfMonthRemainingBalance, language))
                        : '·'
                    }</td>`
                )
                .join('')}
              <td style="${compactTd};font-weight:800;color:#0369a1;">${escHtml(
              formatNum(r.currentTotalRemainingBalance, language)
            )}</td>
            </tr>
          `
          )
          .join('');
        return `
          <table style="width:100%;border-collapse:collapse;">
            <thead>
              <tr>
                <th style="${loanTh};text-align:${alignStart};">${escHtml(trLang(language, 'نام عضو', 'العضو', 'Member'))}</th>
                <th style="${loanTh}">${escHtml(trLang(language, 'ابتدا', 'افتتاحي', 'Open'))}</th>
                ${pdfMonthNames.map((m) => `<th style="${loanTh}">${escHtml(m)}</th>`).join('')}
                <th style="${loanTh}">${escHtml(trLang(language, 'مانده فعلی', 'المتبقي', 'Remaining'))}</th>
              </tr>
            </thead>
            <tbody>${rHtml}</tbody>
          </table>
        `;
      };

      chunkArray(loanRowsForPdf, 24).forEach((chunk) => {
        pagePlans.push({
          sectionTitle: trLang(
            language,
            `۲) مانده تسهیلات و اقساط اعضا — سال ${localizeDigits(annualStmtPdf.selectedYear, language)}`,
            '٢) جدول مانده القروض للأعضاء',
            `2) Loan Remaining Balances — ${annualStmtPdf.selectedYear}`
          ),
          bodyHtml: buildMonthlyLoanMatrixHtml(chunk),
        });
      });
    }

    const donationRowsForPdf = annualStmtPdf.memberDonationRows.filter((r) => r.hasAnyDonationInYear);
    if (donationRowsForPdf.length > 0 || annualStmtPdf.nonMemberZakatInflowInYear > 0) {
      const zakatTh = `padding:4px 2.5px;background-color:#fffbeb;color:#78350f;border:1px solid #cbd5e1;font-size:8px;font-weight:800;text-align:center;white-space:nowrap;`;
      const buildMonthlyDonationsMatrixHtml = (
        rows: typeof donationRowsForPdf,
        includeNonMemberRow: boolean
      ) => {
        const rHtml = rows
          .map(
            (r, idx) => `
            <tr style="background-color:${idx % 2 === 1 ? '#f8fafc' : '#ffffff'};">
              <td style="${compactTd};text-align:${alignStart};font-weight:700;">${escHtml(r.member.fullName)}</td>
              ${r.monthlyDonationsPaid
                .map(
                  (v) =>
                    `<td style="${compactTd};color:${v > 0 ? '#b45309' : '#94a3b8'};font-weight:${v > 0 ? '800' : '400'};">${
                      v > 0 ? escHtml(formatNum(v, language)) : '·'
                    }</td>`
                )
                .join('')}
              <td style="${compactTd};font-weight:800;color:#b45309;">${escHtml(
                formatNum(r.totalDonationsInYear, language)
              )}</td>
            </tr>
          `
          )
          .join('');
        const nonMemberHtml =
          includeNonMemberRow && annualStmtPdf.nonMemberZakatInflowInYear > 0
            ? `<tr style="background-color:#fffbeb;">
                <td style="${compactTd};text-align:${alignStart};font-weight:800;color:#78350f;">${escHtml(
                trLang(language, 'سایر خیرین / واریزی‌های عمومی', 'متبرعون خارجيون', 'Other Donors')
              )}</td>
                ${annualStmtPdf.nonMemberMonthlyDonations
                  .map(
                    (v) =>
                      `<td style="${compactTd};color:${v > 0 ? '#b45309' : '#94a3b8'};font-weight:${v > 0 ? '800' : '400'};">${
                        v > 0 ? escHtml(formatNum(v, language)) : '·'
                      }</td>`
                  )
                  .join('')}
                <td style="${compactTd};font-weight:800;color:#b45309;">${escHtml(
                formatNum(annualStmtPdf.nonMemberZakatInflowInYear, language)
              )}</td>
              </tr>`
            : '';
        return `
          <table style="width:100%;border-collapse:collapse;">
            <thead>
              <tr>
                <th style="${zakatTh};text-align:${alignStart};">${escHtml(trLang(language, 'نام مشارکت‌کننده / خیر', 'الاسم / المتبرع', 'Member / Donor'))}</th>
                ${pdfMonthNames.map((m) => `<th style="${zakatTh}">${escHtml(m)}</th>`).join('')}
                <th style="${zakatTh}">${escHtml(trLang(language, 'جمع سال', 'إجمالي العام', 'Year Total'))}</th>
              </tr>
            </thead>
            <tbody>${rHtml}${nonMemberHtml}</tbody>
          </table>
        `;
      };

      const donationChunks =
        donationRowsForPdf.length > 0 ? chunkArray(donationRowsForPdf, 24) : [[]];
      donationChunks.forEach((chunk, idx) => {
        pagePlans.push({
          sectionTitle: trLang(
            language,
            `۳) بخش مجزای زکات، صدقات و امور خیریه — سال ${localizeDigits(annualStmtPdf.selectedYear, language)}`,
            '٣) القسم المنفصل للزكاة والصدقات وأعمال الخير',
            `3) Zakat, Sadaqah & Charitable Donations — ${annualStmtPdf.selectedYear}`
          ),
          bodyHtml: buildMonthlyDonationsMatrixHtml(chunk, idx === donationChunks.length - 1),
        });
      });
    }
  }

  // Mount offscreen container & render pages one by one
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;top:0;left:-10000px;opacity:1;pointer-events:none;z-index:-9999;background:#ffffff;';
  document.body.appendChild(host);

  try {
    const { jsPDF } = await import('jspdf');
    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    const totalPages = pagePlans.length;
    for (let i = 0; i < totalPages; i++) {
      const plan = pagePlans[i];
      const pageEl = renderPdfPageShell({
        fundTitle,
        sectionTitle: plan.sectionTitle,
        subtitle: plan.subtitle,
        exportTime,
        pageNumber: i + 1,
        totalPages,
        isRtl,
        language,
        bodyHtml: plan.bodyHtml,
        isAnonymousPublic,
      });
      host.innerHTML = '';
      host.appendChild(pageEl);
      // Let layout & fonts settle
      await new Promise((r) => setTimeout(r, 60));

      const pngDataUrl = await capturePageToPngDataUrl(pageEl);
      if (i > 0) pdf.addPage();
      pdf.addImage(pngDataUrl, 'PNG', 0, 0, 210, 297, undefined, 'FAST');
    }

    const pdfBlob = pdf.output('blob');
    const fileName = isAnonymousPublic
      ? `charity-public-anonymous-report-${getSafeFileStamp()}.pdf`
      : `charity-fund-report-${getSafeFileStamp()}.pdf`;
    return await saveBlobWithPickerOrDownload(
      pdfBlob,
      fileName,
      trLang(language, 'فایل PDF گزارش صندوق خیریه (.pdf)', 'ملف PDF تقرير الصندوق (.pdf)', 'Charity Fund PDF Report (.pdf)'),
      'application/pdf',
      '.pdf'
    );
  } finally {
    if (host.parentNode) {
      host.parentNode.removeChild(host);
    }
  }
}

// ============================================================================
// 3) EXPORT OFFICIAL LOAN CONTRACT & INSTALLMENT RECEIPT TO PDF
// ============================================================================

export async function exportLoanContractToPdf(params: {
  loan: CharityLoanRecord;
  settings: CharityFundSettings;
  member?: CharityFundMember;
  schedule: LoanInstallmentRow[];
  language: 'fa' | 'ar' | 'en';
}): Promise<boolean> {
  const { loan, settings, member, schedule, language } = params;
  const isRtl = language !== 'en';
  const alignStart = isRtl ? 'right' : 'left';
  const currency = settings.currencyUnit || 'تومان';
  const fundTitle = settings.fundName || trLang(language, 'صندوق خیریه و قرض‌الحسنه', 'صندوق الخيرات والقرض الحسن', 'Charity Fund');
  const exportTime = getExportTimestampDisplay(language);
  const remaining = Math.max(0, (Number(loan.principalAmount) || 0) - (Number(loan.paidAmount) || 0));

  const thStyle = `padding:6px 8px;background-color:#eff6ff;color:#1e3a8a;border:1px solid #cbd5e1;font-size:11px;font-weight:800;text-align:${alignStart};white-space:nowrap;`;
  const tdStyle = `padding:5px 8px;border:1px solid #e2e8f0;font-size:11px;color:#0f172a;text-align:${alignStart};vertical-align:middle;`;

  const contractHeaderHtml = `
    <div style="border:1.5px solid #047857;border-radius:12px;padding:12px 14px;background-color:#f8fafc;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;font-size:11.5px;">
      <div><strong>${escHtml(trLang(language, 'شماره قرارداد:', 'رقم العقد:', 'Contract ID:'))}</strong> <span style="font-family:monospace;">${escHtml(loan.id.toUpperCase())}</span></div>
      <div><strong>${escHtml(trLang(language, 'نوع درخواست / تسهیلات:', 'نوع الطلب:', 'Request Type:'))}</strong> ${escHtml(
        loan.type === 'grant'
          ? trLang(language, 'کمک بلاعوض (بدون بازپرداخت)', 'منحة غير مستردة (بلا عوض)', 'Non-Refundable Grant')
          : loan.type === 'qard_al_hasan'
          ? trLang(language, 'قرض‌الحسنه (بدون سود و کارمزد)', 'قرض حسن بدون فائدة (٠٪)', '0% Qard al-Hasan')
          : trLang(language, 'وام صندوق', 'قرض الصندوق', 'Fund Loan')
      )}</div>
      <div><strong>${escHtml(trLang(language, 'نام وام‌گیرنده:', 'اسم المقترض:', 'Borrower:'))}</strong> ${escHtml(loan.borrowerName)}</div>
      <div><strong>${escHtml(trLang(language, 'نام کاربری / تماس:', 'اسم المستخدم / الهاتف:', 'Username / Phone:'))}</strong> ${escHtml(
        [member?.username ? `@${member.username}` : '', member?.phone || ''].filter(Boolean).join(' • ') || '—'
      )}</div>
      <div><strong>${escHtml(trLang(language, 'نام معرف / ضامن معتبر:', 'اسم الضامن:', 'Guarantor:'))}</strong> ${escHtml(loan.guarantorName || '—')}</div>
      <div><strong>${escHtml(trLang(language, 'تاریخ شروع قرارداد:', 'تاريخ البدء:', 'Start Date:'))}</strong> ${escHtml(localizeDigits(loan.startDate, language))}</div>
      <div><strong>${escHtml(trLang(language, 'اصل مبلغ وام:', 'أصل المبلغ:', 'Principal Amount:'))}</strong> <span style="font-weight:900;color:#0369a1;">${escHtml(
        formatNum(loan.principalAmount, language)
      )} ${escHtml(currency)}</span></div>
      <div><strong>${escHtml(trLang(language, 'تعداد اقساط / قسط ماهانه:', 'عدد الأقساط / القسط:', 'Installments / Monthly:'))}</strong> ${escHtml(
        localizeDigits(loan.installmentCount, language)
      )} × ${escHtml(formatNum(loan.monthlyInstallmentAmount, language))} ${escHtml(currency)}</div>
      <div><strong>${escHtml(trLang(language, 'بازپرداخت‌شده تاکنون:', 'المسدد حتى الآن:', 'Paid So Far:'))}</strong> ${escHtml(
        formatNum(loan.paidAmount, language)
      )} ${escHtml(currency)}</div>
      <div><strong>${escHtml(trLang(language, 'مانده بدهی فعلی:', 'المتبقي:', 'Remaining Balance:'))}</strong> <span style="font-weight:900;color:#b45309;">${escHtml(
        formatNum(remaining, language)
      )} ${escHtml(currency)}</span></div>
      ${loan.purpose ? `<div style="grid-column:span 2;"><strong>${escHtml(trLang(language, 'بابت / موضوع تسهیلات:', 'الغرض:', 'Purpose:'))}</strong> ${escHtml(loan.purpose)}</div>` : ''}
    </div>
    <div style="border:1px solid #cbd5e1;border-radius:10px;padding:10px 12px;background-color:#fffbeb;font-size:11px;color:#78350f;line-height:1.7;">
      <strong>${escHtml(trLang(language, 'متعهدنامه و شروط شرعی بازپرداخت:', 'التعهد والضوابط الشرعية:', 'Contract Undertaking & Terms:'))}</strong><br/>
      ${escHtml(
        settings.loanRulesSummary ||
          trLang(
            language,
            'وام‌گیرنده متعهد می‌شود مبلغ اصل قرض‌الحسنه فوق را بدون هیچ‌گونه سود و بهره، مطابق جدول زمان‌بندی اقساط زیر در موعد مقرر به حساب رسمی صندوق واریز نماید. ضامن محترم نیز متضامناً حسن انجام تعهدات بازپرداخت را تایید و ضمانت می‌نماید.',
            'يتعهد المقترض بسداد أصل مبلغ القرض الحسن المذكور بدون أي فائدة وفق جدول الأقساط أدناه، كما يضمن الضامن التزام السداد في المواعيد المحددة.',
            'The borrower undertakes to repay the interest-free principal in accordance with the installment schedule below, co-signed by the clan guarantor.'
          )
      )}
    </div>
  `;

  const buildScheduleHtml = (rows: LoanInstallmentRow[]) => `
    <div style="font-size:12.5px;font-weight:900;color:#0f172a;">
      ${escHtml(trLang(language, 'جدول زمان‌بندی اقساط قرارداد', 'جدول استحقاق الأقساط', 'Installment Repayment Schedule'))}
    </div>
    <table style="width:100%;border-collapse:collapse;">
      <thead>
        <tr>
          <th style="${thStyle};text-align:center;">${escHtml(trLang(language, 'شماره قسط', 'رقم القسط', '#'))}</th>
          <th style="${thStyle}">${escHtml(trLang(language, 'تاریخ سررسید', 'تاريخ الاستحقاق', 'Due Date'))}</th>
          <th style="${thStyle}">${escHtml(trLang(language, 'مبلغ قسط', 'المبلغ', 'Installment Amount'))}</th>
          <th style="${thStyle}">${escHtml(trLang(language, 'مبلغ وصول‌شده', 'المسدد', 'Paid'))}</th>
          <th style="${thStyle}">${escHtml(trLang(language, 'وضعیت', 'الحالة', 'Status'))}</th>
          <th style="${thStyle}">${escHtml(trLang(language, 'شماره پیگیری / رسید', 'المرجع', 'Receipt Ref'))}</th>
        </tr>
      </thead>
      <tbody>
        ${rows
          .map((row, idx) => {
            const stText =
              row.status === 'paid'
                ? trLang(language, 'وصول‌شده', 'مسدد', 'Paid')
                : row.status === 'overdue'
                ? trLang(language, 'معوق / سررسید گذشته', 'متأخر', 'Overdue')
                : row.status === 'due_soon'
                ? trLang(language, 'سررسید نزدیک', 'قريب الاستحقاق', 'Due Soon')
                : trLang(language, 'آتی', 'قادم', 'Upcoming');
            return `
              <tr style="background-color:${idx % 2 === 1 ? '#f8fafc' : '#ffffff'};">
                <td style="${tdStyle};text-align:center;font-weight:800;">${escHtml(localizeDigits(row.installmentNumber, language))}</td>
                <td style="${tdStyle};font-weight:700;">${escHtml(row.dueDateStr)}</td>
                <td style="${tdStyle};font-weight:800;">${escHtml(formatNum(row.amountDue, language))} ${escHtml(currency)}</td>
                <td style="${tdStyle};color:#047857;">${escHtml(formatNum(row.paidAllocated, language))} ${escHtml(currency)}</td>
                <td style="${tdStyle}">${escHtml(stText)}</td>
                <td style="${tdStyle};color:#94a3b8;">......................</td>
              </tr>
            `;
          })
          .join('')}
      </tbody>
    </table>
  `;

  const signaturesHtml = `
    <div style="margin-top:auto;padding-top:14px;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;">
      ${[
        trLang(language, 'امضاء و اثر انگشت وام‌گیرنده', 'توقيع المقترض', 'Borrower Signature'),
        trLang(language, 'امضاء و تایید ضامن معتبر', 'توقيع الضامن', 'Guarantor Signature'),
        trLang(language, 'مهر و امضای امین / مدیر صندوق', 'توقيع أمين الصندوق', 'Fund Manager Signature'),
        trLang(language, 'تایید و امضای بازرس صندوق', 'توقيع المراقب / المفتش', 'Auditor Signature'),
      ]
        .map(
          (title) => `
          <div style="border:1px dashed #94a3b8;border-radius:10px;padding:10px 8px 34px 8px;text-align:center;font-size:10.5px;font-weight:800;color:#334155;background-color:#f8fafc;">
            ${escHtml(title)}
          </div>
        `
        )
        .join('')}
    </div>
  `;

  const firstPageLimit = 14;
  const pagePlans: Array<{ sectionTitle: string; bodyHtml: string }> = [];
  if (schedule.length <= firstPageLimit) {
    pagePlans.push({
      sectionTitle: trLang(language, 'قرارداد و رسید رسمی تسهیلات قرض‌الحسنه', 'عقد وإيصال القرض الحسن الرسمي', 'Official Qard al-Hasan Loan Contract & Receipt'),
      bodyHtml: `${contractHeaderHtml}${buildScheduleHtml(schedule)}${signaturesHtml}`,
    });
  } else {
    pagePlans.push({
      sectionTitle: trLang(language, 'قرارداد و رسید رسمی تسهیلات قرض‌الحسنه', 'عقد وإيصال القرض الحسن الرسمي', 'Official Qard al-Hasan Loan Contract & Receipt'),
      bodyHtml: `${contractHeaderHtml}${buildScheduleHtml(schedule.slice(0, firstPageLimit))}`,
    });
    const restChunks = chunkArray(schedule.slice(firstPageLimit), 22);
    restChunks.forEach((chunk, idx) => {
      const isLast = idx === restChunks.length - 1;
      pagePlans.push({
        sectionTitle: trLang(language, 'ادامه جدول اقساط قرارداد قرض‌الحسنه', 'تتمة جدول أقساط العقد', 'Loan Installment Schedule (Cont.)'),
        bodyHtml: `${buildScheduleHtml(chunk)}${isLast ? signaturesHtml : ''}`,
      });
    });
  }

  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;top:0;left:-10000px;opacity:1;pointer-events:none;z-index:-9999;background:#ffffff;';
  document.body.appendChild(host);

  try {
    const { jsPDF } = await import('jspdf');
    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });
    const totalPages = pagePlans.length;
    for (let i = 0; i < totalPages; i++) {
      const plan = pagePlans[i];
      const pageEl = renderPdfPageShell({
        fundTitle,
        sectionTitle: plan.sectionTitle,
        subtitle: `${loan.borrowerName} • ${localizeDigits(loan.startDate, language)}`,
        exportTime,
        pageNumber: i + 1,
        totalPages,
        isRtl,
        language,
        bodyHtml: plan.bodyHtml,
      });
      host.innerHTML = '';
      host.appendChild(pageEl);
      await new Promise((r) => setTimeout(r, 60));
      const pngDataUrl = await capturePageToPngDataUrl(pageEl);
      if (i > 0) pdf.addPage();
      pdf.addImage(pngDataUrl, 'PNG', 0, 0, 210, 297, undefined, 'FAST');
    }
    const pdfBlob = pdf.output('blob');
    const fileName = `loan-contract-${loan.id.slice(-8)}-${getSafeFileStamp()}.pdf`;
    return await saveBlobWithPickerOrDownload(
      pdfBlob,
      fileName,
      trLang(language, 'قرارداد رسمی وام قرض‌الحسنه (.pdf)', 'عقد القرض الحسن (.pdf)', 'Loan Contract (.pdf)'),
      'application/pdf',
      '.pdf'
    );
  } finally {
    if (host.parentNode) {
      host.parentNode.removeChild(host);
    }
  }
}
