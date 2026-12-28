/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import {
  History,
  Search,
  CheckCircle2,
  Clock,
  UserPlus,
  Edit3,
  Trash2,
  Download,
  ShieldCheck,
  Eye,
  FileSpreadsheet,
} from 'lucide-react';
import { ChangeProposal } from '../firebase';
import { FamilyMember } from '../types';
import { useLanguage } from '../utils/i18n';
import {
  formatLocalizedDigits,
  getLocalizedMemberFullName,
  getLocalizedText,
} from '../utils/nameTransliteration';
import {
  useGenderPrivacyUnlocked,
  isFemaleMemberLocked,
  getDisplayMemberName,
  getMaskedRelativeLabel,
  isMotherWithOutsideSpouse,
} from '../utils/genderPrivacy';

interface AuditLogViewProps {
  history: ChangeProposal[];
  members: Record<string, FamilyMember>;
  onSelectMember?: (id: string) => void;
}

export const AuditLogView: React.FC<AuditLogViewProps> = ({
  history,
  members,
  onSelectMember,
}) => {
  const { language, dir, isRtl, tr } = useLanguage();
  const fmt = (val: string | number | undefined | null) => formatLocalizedDigits(val, language);
  const privacyUnlocked = useGenderPrivacyUnlocked();
  const isItemFemaleLocked = (item: ChangeProposal, memberObj?: FamilyMember): boolean => {
    if (privacyUnlocked) return false;
    if (memberObj && isFemaleMemberLocked(memberObj, members, privacyUnlocked)) return true;
    const pGender = (item.proposedData as any)?.gender;
    const prevGender = (item.previousData as any)?.gender;
    return pGender === 'female' || prevGender === 'female';
  };

  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'add' | 'edit' | 'delete'>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const formatDate = (isoString?: string): string => {
    if (!isoString) return tr('نامشخص', 'غير محدد', 'Unknown');
    try {
      const d = new Date(isoString);
      if (isNaN(d.getTime())) return fmt(isoString);
      const locale = language === 'en' ? 'en-US' : language === 'ar' ? 'ar-SA' : 'fa-IR';
      return new Intl.DateTimeFormat(locale, {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(d);
    } catch {
      return fmt(isoString);
    }
  };

  // Approved logs only
  const approvedHistory = useMemo(() => {
    return (Array.isArray(history) ? history : []).filter((h) => h && h.status === 'approved');
  }, [history]);

  const filteredHistory = useMemo(() => {
    return approvedHistory.filter((item) => {
      if (typeFilter !== 'all' && item.type !== typeFilter) {
        return false;
      }
      if (!searchQuery.trim()) return true;
      const q = searchQuery.trim().toLowerCase();
      const targetId = item.memberId || (item.proposedData as any)?.id;
      const memberObj = targetId ? members[targetId] : undefined;
      const isProtected = isItemFemaleLocked(item, memberObj);
      const maskedLabel = memberObj
        ? getDisplayMemberName(
            memberObj,
            members,
            privacyUnlocked,
            language,
            isMotherWithOutsideSpouse(memberObj, members) ? 'mother' : 'lady',
            true
          )
        : getMaskedRelativeLabel('lady', language, true);
      const name = isProtected ? '' : (item.memberName || '').toLowerCase();
      const locName = isProtected
        ? maskedLabel.toLowerCase()
        : getLocalizedText(item.memberName || '', language).toLowerCase();
      const author = (item.authorName || '').toLowerCase();
      const locAuthor = getLocalizedText(item.authorName || '', language).toLowerCase();
      const note = (item.clientNote || '').toLowerCase();
      return (
        name.includes(q) ||
        locName.includes(q) ||
        author.includes(q) ||
        locAuthor.includes(q) ||
        note.includes(q)
      );
    });
  }, [approvedHistory, typeFilter, searchQuery, members, privacyUnlocked, language]);

  const handleExportJson = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(approvedHistory, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `shajareh_audit_log_${new Date().toISOString().slice(0, 10)}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  };

  const getFieldDiffs = (prev?: any, proposed?: any) => {
    if (!proposed) return [];
    if (!prev) {
      return Object.entries(proposed)
        .filter(([key, val]) => val !== undefined && val !== '' && !['id', 'documents', 'audioMemories', 'videoMemories'].includes(key))
        .map(([key, val]) => ({ field: key, prev: '—', next: String(val) }));
    }

    const diffs: { field: string; prev: string; next: string }[] = [];
    const allKeys = new Set([...Object.keys(prev), ...Object.keys(proposed)]);

    allKeys.forEach((key) => {
      if (['id', 'documents', 'audioMemories', 'videoMemories'].includes(key)) return;
      const val1 = prev[key];
      const val2 = proposed[key];
      if (JSON.stringify(val1) !== JSON.stringify(val2)) {
        diffs.push({
          field: key,
          prev: val1 !== undefined && val1 !== null && val1 !== '' ? String(val1) : tr('خالی', 'فارغ', 'Empty'),
          next: val2 !== undefined && val2 !== null && val2 !== '' ? String(val2) : tr('حذف شده', 'محذوف', 'Cleared'),
        });
      }
    });

    return diffs;
  };

  const getFieldLabel = (field: string): string => {
    const map: Record<string, { fa: string; ar: string; en: string }> = {
      firstName: { fa: 'نام', ar: 'الاسم الأول', en: 'First Name' },
      lastName: { fa: 'نام خانوادگی', ar: 'اسم العائلة', en: 'Last Name' },
      firstNameEn: { fa: 'نام (انگلیسی)', ar: 'الاسم (بالإنجليزية)', en: 'First Name (EN)' },
      lastNameEn: { fa: 'نام خانوادگی (انگلیسی)', ar: 'اسم العائلة (بالإنجليزية)', en: 'Last Name (EN)' },
      firstNameAr: { fa: 'نام (عربی)', ar: 'الاسم (بالعربية)', en: 'First Name (AR)' },
      lastNameAr: { fa: 'نام خانوادگی (عربی)', ar: 'اسم العائلة (بالعربية)', en: 'Last Name (AR)' },
      gender: { fa: 'جنسیت', ar: 'الجنس', en: 'Gender' },
      birthDate: { fa: 'تاریخ تولد', ar: 'تاريخ الميلاد', en: 'Birth Date' },
      deathDate: { fa: 'تاریخ وفات', ar: 'تاريخ الوفاة', en: 'Death Date' },
      isDeceased: { fa: 'وضعیت حیات', ar: 'حالة الحياة', en: 'Living Status' },
      birthPlace: { fa: 'محل تولد', ar: 'مكان الميلاد', en: 'Birth Place' },
      deathPlace: { fa: 'محل وفات', ar: 'مكان الوفاة', en: 'Place of Death' },
      burialPlace: { fa: 'محل دفن / آرامگاه', ar: 'مكان الدفن', en: 'Burial Place' },
      currentResidence: { fa: 'محل سکونت فعلی', ar: 'مكان الإقامة', en: 'Current Residence' },
      occupation: { fa: 'شغل / پیشه', ar: 'المهنة', en: 'Occupation' },
      bio: { fa: 'زندگینامه و بیوگرافی', ar: 'السيرة الذاتية', en: 'Biography' },
      notes: { fa: 'وقایع تاریخی و یادداشت‌ها', ar: 'الأحداث التاريخية والملاحظات', en: 'Historical Notes' },
      clan: { fa: 'خاندان و طایفه', ar: 'القبيلة / الفرع', en: 'Clan / Branch' },
      phone: { fa: 'شماره تماس', ar: 'رقم الهاتف', en: 'Phone' },
      fatherId: { fa: 'پدر', ar: 'الأب', en: 'Father' },
      motherId: { fa: 'مادر', ar: 'الأم', en: 'Mother' },
      spouseId: { fa: 'همسر', ar: 'الزوج / الزوجة', en: 'Spouse' },
      videoMemories: { fa: 'خاطرات ویدیویی', ar: 'الذكريات المرئية', en: 'Video Memories' },
    };
    const entry = map[field];
    return entry ? tr(entry.fa, entry.ar, entry.en) : field;
  };

  return (
    <div className={`space-y-4 ${isRtl ? 'text-right' : 'text-left'}`} dir={dir} id="audit-log-container">
      {/* Top Banner & Summary Cards */}
      <div className="bg-gradient-to-l from-indigo-900 via-slate-900 to-indigo-950 text-white p-5 rounded-2xl border border-indigo-700/50 shadow-md">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-indigo-600/30 border border-indigo-400/40 rounded-xl text-indigo-300">
              <ShieldCheck className="w-7 h-7" />
            </div>
            <div>
              <h3 className="text-base font-black flex items-center gap-2 flex-wrap">
                <span>{tr('تاریخچه تغییرات تأیید شده (Audit Log)', 'سجل التعديلات المعتمدة (Audit Log)', 'Approved Change History (Audit Log)')}</span>
                <span className="px-2.5 py-0.5 bg-indigo-500/30 text-indigo-200 border border-indigo-400/30 text-xs font-mono rounded-full font-bold">
                  {fmt(approvedHistory.length)} {tr('ردیف', 'سجل', 'entries')}
                </span>
              </h3>
              <p className="text-xs text-indigo-200/90 mt-1 leading-relaxed">
                {tr(
                  'گزارش رسمی و شفاف از اینکه چه کسی، چه مشخصاتی را و در چه تاریخی ثبت و توسط مدیر تأیید نموده است.',
                  'تقرير رسمي وشفاف يوضح من أضاف أو عدّل كل سجل وتاريخ اعتماده من قبل المشرف.',
                  'Official audit trail showing who proposed each change, what was modified, and when an administrator approved it.'
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportJson}
              disabled={approvedHistory.length === 0}
              className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-xl text-xs font-black flex items-center gap-1.5 transition-all shadow-xs cursor-pointer active:scale-95"
            >
              <Download className="w-4 h-4" />
              <span>{tr('خروجی لاگ (JSON)', 'تصدير السجل (JSON)', 'Export Log (JSON)')}</span>
            </button>
          </div>
        </div>

        {/* Quick Stats Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-4 pt-4 border-t border-indigo-700/40 text-xs">
          <div className="bg-white/5 rounded-xl p-2.5 border border-white/10">
            <span className="text-[11px] text-indigo-300 block">
              {tr('کل تغییرات اعمال شده', 'إجمالي التعديلات المطبقة', 'Total Applied Changes')}
            </span>
            <span className="text-base font-black font-mono mt-0.5 block">
              {fmt(approvedHistory.length)}
            </span>
          </div>

          <div className="bg-white/5 rounded-xl p-2.5 border border-white/10">
            <span className="text-[11px] text-emerald-300 block">
              {tr('افزودن عضو جدید', 'إضافة عضو جديد', 'New Members Added')}
            </span>
            <span className="text-base font-black font-mono mt-0.5 block text-emerald-300">
              {fmt(approvedHistory.filter((h) => h.type === 'add').length)}
            </span>
          </div>

          <div className="bg-white/5 rounded-xl p-2.5 border border-white/10">
            <span className="text-[11px] text-amber-300 block">
              {tr('ویرایش مشخصات', 'تعديل البيانات', 'Profile Edits')}
            </span>
            <span className="text-base font-black font-mono mt-0.5 block text-amber-300">
              {fmt(approvedHistory.filter((h) => h.type === 'edit').length)}
            </span>
          </div>

          <div className="bg-white/5 rounded-xl p-2.5 border border-white/10">
            <span className="text-[11px] text-indigo-300 block">
              {tr('آخرین زمان تأیید', 'آخر وقت اعتماد', 'Last Approval Time')}
            </span>
            <span className="text-[11px] font-bold mt-1 block truncate">
              {approvedHistory[0]?.approvedAt
                ? formatDate(approvedHistory[0].approvedAt)
                : tr('هنوز ثبتی وجود ندارد', 'لا توجد سجلات بعد', 'No approvals yet')}
            </span>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-3 rounded-2xl border border-natural-border shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-72">
          <Search className={`w-4 h-4 text-natural-sub absolute ${isRtl ? 'right-3' : 'left-3'} top-2.5`} />
          <input
            type="text"
            placeholder={tr('جستجو در نام عضو، نویسنده یا یادداشت...', 'بحث باسم العضو أو الكاتب أو الملاحظة...', 'Search member, author, or note...')}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className={`w-full ${isRtl ? 'pr-9 pl-3' : 'pl-9 pr-3'} py-2 bg-natural-footer/40 rounded-xl text-xs border border-natural-border focus:bg-white focus:outline-hidden focus:ring-1 focus:ring-primary`}
          />
        </div>

        <div className="flex items-center gap-1.5 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
          <button
            type="button"
            onClick={() => setTypeFilter('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 ${
              typeFilter === 'all'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'bg-natural-footer/60 text-natural-sub hover:bg-natural-footer'
            }`}
          >
            {tr('همه', 'الكل', 'All')} ({fmt(approvedHistory.length)})
          </button>
          <button
            type="button"
            onClick={() => setTypeFilter('add')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 ${
              typeFilter === 'add'
                ? 'bg-emerald-700 text-white shadow-xs'
                : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
            }`}
          >
            {tr('عضو جدید', 'عضو جديد', 'Added')} ({fmt(approvedHistory.filter((h) => h.type === 'add').length)})
          </button>
          <button
            type="button"
            onClick={() => setTypeFilter('edit')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 ${
              typeFilter === 'edit'
                ? 'bg-amber-700 text-white shadow-xs'
                : 'bg-amber-50 text-amber-800 hover:bg-amber-100'
            }`}
          >
            {tr('ویرایش', 'تعديل', 'Edited')} ({fmt(approvedHistory.filter((h) => h.type === 'edit').length)})
          </button>
          <button
            type="button"
            onClick={() => setTypeFilter('delete')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 ${
              typeFilter === 'delete'
                ? 'bg-rose-700 text-white shadow-xs'
                : 'bg-rose-50 text-rose-800 hover:bg-rose-100'
            }`}
          >
            {tr('حذف', 'حذف', 'Deleted')} ({fmt(approvedHistory.filter((h) => h.type === 'delete').length)})
          </button>
        </div>
      </div>

      {/* Audit Log Entries List */}
      {filteredHistory.length === 0 ? (
        <div className="text-center py-16 bg-natural-footer/30 border border-dashed border-natural-border rounded-2xl space-y-3">
          <History className="w-12 h-12 text-natural-sub/50 mx-auto" />
          <h4 className="text-xs font-black text-natural-dark">
            {tr('هیچ سابقه تأیید شده‌ای با این فیلتر یافت نشد', 'لم يتم العثور على أي سجل معتمد بهذا الفلتر', 'No approved records match this filter')}
          </h4>
          <p className="text-[11px] text-natural-sub max-w-sm mx-auto">
            {tr(
              'با تأیید درخواست‌های ویرایش یا انجام تغییرات جدید در شجره‌نامه، سوابق کامل تغییرات در این بخش ثبت و بایگانی می‌گردد.',
              'عند اعتماد طلبات التعديل أو إجراء تغييرات جديدة في الشجرة، تُحفظ هنا السجلات الكاملة للتدقيق.',
              'Whenever edit requests are approved or changes are applied to the tree, a full record is archived here.'
            )}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredHistory.map((item) => {
            const isExpanded = expandedId === item.id;
            const targetMemberId = item.memberId || (item.proposedData as any)?.id;
            const memberObj = targetMemberId ? members[targetMemberId] : undefined;
            const memberExists = Boolean(targetMemberId && memberObj);
            const isProtected = isItemFemaleLocked(item, memberObj);
            const diffs = isProtected ? [] : getFieldDiffs(item.previousData, item.proposedData);

            const displayMemberName = isProtected
              ? memberObj
                ? getDisplayMemberName(
                    memberObj,
                    members,
                    privacyUnlocked,
                    language,
                    isMotherWithOutsideSpouse(memberObj, members) ? 'mother' : 'lady',
                    true
                  )
                : getMaskedRelativeLabel('lady', language, true)
              : memberObj
              ? getLocalizedMemberFullName(memberObj, language)
              : item.memberName
              ? getLocalizedText(item.memberName, language)
              : tr('عضو خانواده', 'فرد من العائلة', 'Family Member');

            return (
              <div
                key={item.id}
                className="bg-white border border-natural-border/80 hover:border-indigo-300 rounded-2xl p-4 shadow-xs transition-all space-y-3"
              >
                {/* Header Row */}
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 pb-2.5 border-b border-natural-border/50">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`p-2 rounded-xl text-white shrink-0 ${
                        item.type === 'add'
                          ? 'bg-emerald-600'
                          : item.type === 'edit'
                          ? 'bg-amber-600'
                          : item.type === 'delete'
                          ? 'bg-rose-600'
                          : 'bg-indigo-600'
                      }`}
                    >
                      {item.type === 'add' ? (
                        <UserPlus className="w-4 h-4" />
                      ) : item.type === 'edit' ? (
                        <Edit3 className="w-4 h-4" />
                      ) : item.type === 'delete' ? (
                        <Trash2 className="w-4 h-4" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4" />
                      )}
                    </span>

                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="text-xs font-black text-natural-dark">{displayMemberName}</h4>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            item.type === 'add'
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                              : item.type === 'edit'
                              ? 'bg-amber-100 text-amber-800 border border-amber-200'
                              : item.type === 'delete'
                              ? 'bg-rose-100 text-rose-800 border border-rose-200'
                              : 'bg-indigo-100 text-indigo-800 border border-indigo-200'
                          }`}
                        >
                          {item.type === 'add'
                            ? tr('افزودن عضو جدید', 'إضافة عضو جديد', 'New Member Added')
                            : item.type === 'edit'
                            ? tr('ویرایش مشخصات فردی', 'تعديل البيانات الشخصية', 'Profile Edited')
                            : item.type === 'delete'
                            ? tr('حذف عضو', 'حذف عضو', 'Member Removed')
                            : tr('تغییرات', 'تعديلات', 'Update')}
                        </span>
                        <span className="text-[10px] bg-emerald-50 text-emerald-800 border border-emerald-300 font-bold px-2 py-0.5 rounded-full flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          <span>{tr('تأیید و اعمال شده', 'معتمد ومطبق', 'Approved & Applied')}</span>
                        </span>
                      </div>
                      <p className="text-[11px] text-natural-sub mt-0.5 flex items-center gap-2 flex-wrap">
                        {(() => {
                          const linkedAuthor =
                            item.authorMemberId && members[item.authorMemberId]
                              ? members[item.authorMemberId]
                              : null;
                          const noteText = item.clientNote || '';
                          const noteAuthorMatch = noteText.match(/\[(?:نام فرستنده[^\]]*|فرستنده|ارسال‌کننده)\]:\s*([^\n]+)/);
                          const noteRelMatch = noteText.match(/\[نسبت فرستنده\]:\s*([^\n]+)/);
                          const notePhoneMatch = noteText.match(/\[تلفن فرستنده\]:\s*([^\n]+)/);
                          const resolvedRelation = (item.authorRelation || noteRelMatch?.[1] || '').trim();
                          const resolvedPhone = (item.authorPhone || notePhoneMatch?.[1] || '').trim();
                          const rawAuthor = (item.authorName || (item as any).submittedBy || noteAuthorMatch?.[1] || '').trim();

                          let displaySenderName = '';
                          let isUnknownSender = false;
                          if (linkedAuthor) {
                            const full = getDisplayMemberName(linkedAuthor, members, privacyUnlocked, language);
                            const f = linkedAuthor.fatherId ? members[linkedAuthor.fatherId] : null;
                            const fPart =
                              f && !isFemaleMemberLocked(f, members, privacyUnlocked)
                                ? ` (${tr('فرزند', 'ابن/ابنة', 'Child of')} ${getLocalizedText(f.firstName || '', language)})`
                                : '';
                            displaySenderName = `${full}${fPart}`;
                          } else if (rawAuthor) {
                            displaySenderName = getLocalizedText(rawAuthor, language);
                          } else {
                            displaySenderName = tr('نامشخص (ثبت‌نشده)', 'غير محدد', 'Unknown (Not Recorded)');
                            isUnknownSender = true;
                          }

                          return (
                            <>
                              <span className="inline-flex items-center gap-1.5 flex-wrap">
                                <span>{tr('ارسال‌کننده:', 'المُرسِل:', 'Submitted by:')}</span>
                                <strong className={isUnknownSender ? 'text-rose-700' : 'text-natural-dark'}>
                                  {displaySenderName}
                                </strong>
                                {linkedAuthor && (
                                  <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-300 text-[9.5px] font-black">
                                    {tr('عضو شجره', 'عضو الشجرة', 'Tree Member')}
                                  </span>
                                )}
                                {resolvedRelation && (
                                  <span className="px-1.5 py-0.5 rounded bg-sky-50 text-sky-800 border border-sky-200 text-[9.5px] font-bold">
                                    {tr('نسبت:', 'صلة القرابة:', 'Relation:')} {resolvedRelation}
                                  </span>
                                )}
                                {resolvedPhone && (
                                  <span className="font-mono text-[10px] text-natural-dark">
                                    {fmt(resolvedPhone)}
                                  </span>
                                )}
                              </span>
                              <span>•</span>
                            </>
                          );
                        })()}
                        <span>
                          {tr('تأییدکننده:', 'المُعتَمِد:', 'Approved by:')}{' '}
                          <strong>
                            {item.approvedBy
                              ? getLocalizedText(item.approvedBy, language)
                              : tr('مدیر سامانه', 'مشرف النظام', 'System Admin')}
                          </strong>
                        </span>
                      </p>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-2 self-end sm:self-center shrink-0 flex-wrap">
                    {item.authorMemberId && members[item.authorMemberId] && onSelectMember && (
                      <button
                        type="button"
                        onClick={() => onSelectMember(item.authorMemberId!)}
                        className="px-2.5 py-1.5 bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-200 rounded-lg text-xs font-bold flex items-center gap-1 transition-all cursor-pointer"
                        title={tr('مشاهده فرستنده در شجره‌نامه', 'عرض المرسل في الشجرة', 'View sender in tree')}
                      >
                        <Eye className="w-3.5 h-3.5 text-sky-700" />
                        <span>{tr('مشاهده فرستنده', 'عرض المرسل', 'View Sender')}</span>
                      </button>
                    )}
                    {memberExists && onSelectMember && (
                      <button
                        type="button"
                        onClick={() => onSelectMember(targetMemberId)}
                        className="px-2.5 py-1.5 bg-natural-footer hover:bg-natural-border text-natural-dark rounded-lg text-xs font-bold flex items-center gap-1 transition-all cursor-pointer"
                        title={tr('مشاهده این شخص در شجره‌نامه', 'عرض هذا الشخص في الشجرة', 'View in tree')}
                      >
                        <Eye className="w-3.5 h-3.5 text-primary" />
                        <span>{tr('مشاهده در درخت', 'عرض في الشجرة', 'View on Tree')}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : item.id)}
                      className="px-2.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-900 border border-indigo-200 rounded-lg text-xs font-bold transition-all cursor-pointer"
                    >
                      {isExpanded
                        ? tr('بستن جزئیات', 'إغلاق التفاصيل', 'Hide Diff')
                        : tr('مشاهده تفاوت‌ها (Diff)', 'عرض الفروقات (Diff)', 'View Diff')}
                    </button>
                  </div>
                </div>

                {/* Metadata Timestamps */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] bg-natural-footer/30 p-2.5 rounded-xl border border-natural-border/50">
                  <div className="flex items-center gap-1.5 text-natural-sub">
                    <Clock className="w-3.5 h-3.5 text-natural-sub shrink-0" />
                    <span>{tr('زمان ارسال درخواست:', 'وقت الإرسال:', 'Submitted:')}</span>
                    <span className="font-mono font-bold text-natural-dark">{formatDate(item.timestamp)}</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-natural-sub">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>{tr('زمان دقیق تأیید مدیر:', 'وقت الاعتماد:', 'Approved:')}</span>
                    <span className="font-mono font-bold text-emerald-700">{formatDate(item.approvedAt || item.timestamp)}</span>
                  </div>
                </div>

                {/* Client Note if provided */}
                {item.clientNote && (
                  <div className="text-[11px] bg-amber-50/60 border border-amber-200/80 rounded-xl p-2.5 text-amber-900">
                    <span className="font-bold">{tr('یادداشت ارسالی: ', 'ملاحظة المُرسِل: ', 'Note: ')}</span>
                    <span>{getLocalizedText(item.clientNote, language)}</span>
                  </div>
                )}

                {/* Expanded Diff Section */}
                {isExpanded && (
                  <div className="pt-2 border-t border-natural-border/70 space-y-2 animate-in fade-in duration-150">
                    <h5 className="text-xs font-bold text-natural-dark flex items-center gap-1.5">
                      <FileSpreadsheet className="w-3.5 h-3.5 text-indigo-600" />
                      <span>{tr('مقایسه فیلدهای تغییر یافته:', 'مقارنة الحقول المعدّلة:', 'Changed Fields Comparison:')}</span>
                    </h5>

                    {isProtected ? (
                      <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-2.5">
                        {tr(
                          'برای حفظ حریم خصوصی بانوان، جزئیات فیلدها تا زمان وارد کردن رمز و باز کردن قفل حریم خصوصی مخفی است.',
                          'حفاظاً على خصوصية النساء، تظل تفاصيل الحقول مخفية حتى يتم إدخال الرمز وفك القفل.',
                          'Field details remain hidden while gender privacy protection is locked.'
                        )}
                      </p>
                    ) : diffs.length === 0 ? (
                      <p className="text-[11px] text-natural-sub italic">
                        {tr('تغییری در فیلدهای متنی گزارش نشده است.', 'لم يتم تسجيل تغييرات في الحقول النصية.', 'No text field changes recorded.')}
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className={`w-full ${isRtl ? 'text-right' : 'text-left'} text-xs border border-natural-border rounded-xl overflow-hidden`}>
                          <thead className="bg-natural-footer text-natural-sub font-black">
                            <tr>
                              <th className="p-2 border-b border-natural-border">{tr('مشخصه (فیلد)', 'الحقل', 'Field')}</th>
                              <th className="p-2 border-b border-natural-border">{tr('مقدار قبلی', 'القيمة السابقة', 'Previous')}</th>
                              <th className="p-2 border-b border-natural-border">{tr('مقدار جدید تأیید شده', 'القيمة المعتمدة الجديدة', 'Approved Value')}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-natural-border/50">
                            {diffs.map((d, idx) => (
                              <tr key={idx} className="hover:bg-natural-footer/30">
                                <td className="p-2 font-bold text-natural-dark">{getFieldLabel(d.field)}</td>
                                <td className="p-2 text-rose-700 bg-rose-50/40 font-mono text-[11px] line-through">{d.prev}</td>
                                <td className="p-2 text-emerald-800 bg-emerald-50/50 font-bold font-mono text-[11px]">{d.next}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
export default AuditLogView;
