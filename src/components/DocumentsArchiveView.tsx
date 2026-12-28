/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import { FamilyMember, IdentityDocument } from '../types';
import {
  FileText,
  Search,
  Eye,
  Plus,
  User,
  ZoomIn,
  X,
  Download,
  ShieldCheck,
  Scroll,
  Lock,
} from 'lucide-react';
import DocumentCaptureModal from './DocumentCaptureModal';
import { isPublicDocument } from '../utils/documentHelper';
import { useLanguage } from '../utils/i18n';
import {
  formatLocalizedDigits,
  getLocalizedMemberFirstLast,
  getLocalizedMemberFullName,
  getLocalizedText,
  matchesMemberLocalizedQuery,
} from '../utils/nameTransliteration';
import { useGenderPrivacyUnlocked, isFemaleMemberLocked, getDisplayMemberName, getMaskedRelativeLabel, isMotherWithOutsideSpouse } from '../utils/genderPrivacy';

interface DocumentsArchiveViewProps {
  members: Record<string, FamilyMember>;
  onSelectMember?: (id: string) => void;
  onSaveMemberDocument?: (memberId: string, doc: IdentityDocument) => void;
  isAuthenticated?: boolean;
  onRequestAdminAuth?: () => void;
}

export type DocumentCategory = 'all' | 'deed' | 'waqf' | 'birth' | 'death' | 'identity' | 'marriage' | 'other';

interface AggregatedDocument {
  doc: IdentityDocument;
  member: FamilyMember;
  category: DocumentCategory;
}

function categorizeDoc(title: string, notes?: string): DocumentCategory {
  const t = `${title} ${notes || ''}`.toLowerCase();
  if (t.includes('وقف') || t.includes('وصیت') || t.includes('وصية') || t.includes('waqf') || t.includes('will')) return 'waqf';
  if (t.includes('فوت') || t.includes('وفات') || t.includes('درگذشت') || t.includes('مزار') || t.includes('وفاة') || t.includes('death')) return 'death';
  if (t.includes('تولد') || t.includes('ولادت') || t.includes('ميلاد') || t.includes('ولادة') || t.includes('birth')) return 'birth';
  if (t.includes('سند') || t.includes('قباله') || t.includes('ملک') || t.includes('زمین') || t.includes('بنچاق') || t.includes('عقد بيع') || t.includes('صك') || t.includes('deed')) return 'deed';
  if (t.includes('شناسنامه') || t.includes('کارت ملی') || t.includes('هویت') || t.includes('هوية') || t.includes('بطاقة') || t.includes('identity') || t.includes('id card')) return 'identity';
  if (t.includes('عقد') || t.includes('ازدواج') || t.includes('نکاح') || t.includes('زواج') || t.includes('marriage')) return 'marriage';
  return 'other';
}

export default function DocumentsArchiveView({
  members,
  onSelectMember,
  onSaveMemberDocument,
  isAuthenticated = false,
  onRequestAdminAuth,
}: DocumentsArchiveViewProps) {
  const { language, dir, isRtl, tr } = useLanguage();
  const fmtDigits = (val: string | number) => formatLocalizedDigits(val, language);
  const privacyUnlocked = useGenderPrivacyUnlocked();

  const isMemberMasked = (m?: FamilyMember | null) =>
    Boolean(m && isFemaleMemberLocked(m, members, privacyUnlocked));

  const getMemberDisplayName = (m: FamilyMember) =>
    getDisplayMemberName(m, members, privacyUnlocked, language);

  const getFatherFirstName = (m: FamilyMember) => {
    const father = m.fatherId && members ? members[m.fatherId] : null;
    if (!father) return '';
    if (isMemberMasked(father)) {
      return getMaskedRelativeLabel(isMotherWithOutsideSpouse(father, members) ? 'mother' : 'lady', language, false);
    }
    return getLocalizedMemberFirstLast(father, language).firstName;
  };

  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<DocumentCategory>('all');
  const [selectedMemberFilter, setSelectedMemberFilter] = useState<string>('all');
  const [previewDoc, setPreviewDoc] = useState<AggregatedDocument | null>(null);

  // For submitting a new document
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [isCaptureOpen, setIsCaptureOpen] = useState(false);
  const [targetMemberForUpload, setTargetMemberForUpload] = useState<string>('');

  const membersList = useMemo(() => {
    const collatorLocale = language === 'ar' ? 'ar' : language === 'en' ? 'en' : 'fa';
    return Object.values(members)
      .filter((m) => !isMemberMasked(m))
      .sort((a, b) =>
        getMemberDisplayName(a).localeCompare(getMemberDisplayName(b), collatorLocale)
      );
  }, [members, language, privacyUnlocked]);

  // Flatten all documents across all family members
  const allDocuments: AggregatedDocument[] = useMemo(() => {
    const list: AggregatedDocument[] = [];
    Object.values(members).forEach((m) => {
      if (m.documents && Array.isArray(m.documents)) {
        m.documents.forEach((d) => {
          list.push({
            doc: d,
            member: m,
            category: categorizeDoc(d.title, d.notes),
          });
        });
      }
    });
    return list;
  }, [members]);

  // Privacy Rule: Only handwritten notes, endowment deeds (Waqf), and old deeds are public for everyone.
  // All other identity documents (birth/death certificates, national IDs, marriage certs) are restricted to authenticated admin.
  const effectiveDocuments = useMemo(() => {
    if (isAuthenticated) return allDocuments;
    return allDocuments.filter((item) => isPublicDocument(item.doc));
  }, [allDocuments, isAuthenticated]);

  // Filtered documents
  const filteredDocuments = useMemo(() => {
    return effectiveDocuments.filter((item) => {
      if (activeCategory !== 'all' && item.category !== activeCategory) {
        return false;
      }
      if (selectedMemberFilter !== 'all' && item.member.id !== selectedMemberFilter) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const isMasked = isMemberMasked(item.member);
        const docTitle = (item.doc.title || '').toLowerCase();
        const docTitleLoc = getLocalizedText(item.doc.title, language).toLowerCase();
        const docNotes = (item.doc.notes || '').toLowerCase();
        const docNotesLoc = getLocalizedText(item.doc.notes, language).toLowerCase();
        const memberMatch = !isMasked && matchesMemberLocalizedQuery(item.member, searchQuery, members);
        return (
          memberMatch ||
          docTitle.includes(q) ||
          docTitleLoc.includes(q) ||
          docNotes.includes(q) ||
          docNotesLoc.includes(q)
        );
      }
      return true;
    });
  }, [effectiveDocuments, activeCategory, selectedMemberFilter, searchQuery, language, members, privacyUnlocked]);

  // Counts by category
  const categoryCounts = useMemo(() => {
    const counts: Record<DocumentCategory, number> = {
      all: effectiveDocuments.length,
      deed: 0,
      waqf: 0,
      identity: 0,
      birth: 0,
      death: 0,
      marriage: 0,
      other: 0,
    };
    effectiveDocuments.forEach((item) => {
      counts[item.category] = (counts[item.category] || 0) + 1;
    });
    return counts;
  }, [effectiveDocuments]);

  const textAlign = isRtl ? 'text-right' : 'text-left';

  return (
    <div
      dir={dir}
      className={`flex-1 flex flex-col h-full bg-natural-footer/20 overflow-hidden ${textAlign}`}
      id="documents-archive-container"
    >
      {/* Header Bar */}
      <div className="bg-white border-b border-natural-border px-4 py-3.5 shrink-0 shadow-2xs">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-amber-100/90 text-amber-900 rounded-xl flex items-center justify-center shrink-0 shadow-2xs border border-amber-200">
              <Scroll className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-black text-natural-dark flex flex-wrap items-center gap-2">
                <span>
                  {tr(
                    'اسناد کهن و مدارک تاریخی خاندان',
                    'الوثائق القديمة والسجلات التاريخية للعائلة',
                    'Historical Deeds & Family Archives'
                  )}
                </span>
                <span className="px-2 py-0.5 bg-amber-100 text-amber-900 rounded-full text-xs font-mono font-bold">
                  {fmtDigits(effectiveDocuments.length)}{' '}
                  {isAuthenticated
                    ? tr('سند', 'وثيقة', 'documents')
                    : tr('سند عمومی', 'وثيقة عامة', 'public docs')}
                </span>
                {isAuthenticated && (
                  <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded-full text-[11px] font-bold">
                    {tr(
                      'حالت مدیریت (مشاهده کلیه مدارک)',
                      'وضع الإدارة (عرض جميع الوثائق)',
                      'Admin Mode (All Documents Visible)'
                    )}
                  </span>
                )}
              </h2>
              <p className="text-[11px] text-natural-sub">
                {isAuthenticated
                  ? tr(
                      'نمایش تمامی اسناد تاریخی، وقف‌نامه‌ها و مدارک هویتی محرمانه خاندان',
                      'عرض جميع الوثائق التاريخية والأوقاف وبطاقات الهوية السرية للعائلة',
                      'Displaying all historical records, endowment deeds, and private identity documents'
                    )
                  : tr(
                      'آرشیو اسناد تاریخی، دست‌نوشته‌ها و وقف‌نامه‌ها (مدارک هویتی محرمانه صرفاً برای مدیر در دسترس است)',
                      'أرشيف الوثائق التاريخية والمخطوطات والأوقاف (وثائق الهوية السرية متاحة للمدير فقط)',
                      'Archive of historical deeds, manuscripts & endowments (private IDs are restricted to admin)'
                    )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            {!isAuthenticated && onRequestAdminAuth && (
              <button
                type="button"
                onClick={onRequestAdminAuth}
                className="px-3 py-2 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-2xs"
                id="btn-admin-auth-doc-archive"
              >
                <Lock className="w-3.5 h-3.5 text-amber-700" />
                <span>{tr('ورود مدیر (اسناد محرمانه)', 'دخول المدير (الوثائق السرية)', 'Admin Login (Private Docs)')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (membersList.length > 0) {
                  setTargetMemberForUpload(membersList[0].id);
                }
                setIsUploadModalOpen(true);
              }}
              className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-black flex items-center gap-1.5 shadow-sm transition-all cursor-pointer active:scale-95"
              id="btn-upload-new-document-public"
            >
              <Plus className="w-4 h-4" />
              <span>{tr('ثبت یا پیشنهاد سند جدید', 'تسجيل أو اقتراح وثيقة جديدة', 'Submit Historical Document')}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 max-w-6xl mx-auto w-full">
        {/* Privacy Notice Banner for Guests */}
        {!isAuthenticated && (
          <div className="bg-amber-50/90 border border-amber-200/90 rounded-2xl p-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0 border border-amber-200">
                <ShieldCheck className="w-4 h-4 text-amber-700" />
              </div>
              <div className={textAlign}>
                <div className="text-xs font-black text-amber-950">
                  {tr('سیاست حفظ حریم خصوصی اسناد هویتی', 'سياسة حماية خصوصية وثائق الهوية', 'Identity Document Privacy Policy')}
                </div>
                <p className="text-[11px] text-amber-900 leading-relaxed mt-0.5">
                  {tr(
                    'برای عموم کاربران صرفاً «دست‌نوشته‌ها»، «وقف‌نامه‌ها» و «اسناد قدیمی» قابل مشاهده است. سایر مدارک هویتی (شناسنامه، کارت ملی، گواهی‌ها) جهت حفظ حریم خصوصی تنها پس از احراز هویت مدیر نمایش داده می‌شوند.',
                    'لعموم الزوار تُعرض المخطوطات والأوقاف والوثائق التاريخية القديمة فقط. أما وثائق الهوية الشخصية فتُعرض للمدير فقط بعد التحقق حفاظاً على الخصوصية.',
                    'Public visitors can view historical deeds, manuscripts, and Waqf endowments only. Personal identity documents require administrator authentication to protect family privacy.'
                  )}
                </p>
              </div>
            </div>
            {onRequestAdminAuth && (
              <button
                type="button"
                onClick={onRequestAdminAuth}
                className="px-3 py-1.5 bg-white hover:bg-amber-100/80 text-amber-900 border border-amber-300 rounded-xl text-xs font-bold shrink-0 transition-all cursor-pointer shadow-2xs"
              >
                {tr('ورود مدیر', 'دخول المدير', 'Admin Login')}
              </button>
            )}
          </div>
        )}

        {/* Search and Filters Strip */}
        <div className="bg-white p-3.5 rounded-2xl border border-natural-border shadow-xs space-y-3">
          <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between">
            {/* Search Input */}
            <div className="relative flex-1">
              <Search
                className={`w-4 h-4 text-natural-sub absolute ${isRtl ? 'right-3' : 'left-3'} top-1/2 -translate-y-1/2 pointer-events-none`}
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={tr(
                  'جستجو در عنوان سند، توضیحات یا نام عضو...',
                  'ابحث في عنوان الوثيقة أو الملاحظات أو اسم العضو...',
                  'Search document title, notes, or member name...'
                )}
                className={`w-full bg-natural-footer/40 border border-natural-border/70 rounded-xl ${
                  isRtl ? 'pr-9 pl-8' : 'pl-9 pr-8'
                } py-2 text-xs font-bold text-natural-dark placeholder:text-natural-sub focus:outline-none focus:ring-2 focus:ring-primary focus:bg-white transition-all`}
                id="input-search-documents"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className={`absolute ${isRtl ? 'left-2.5' : 'right-2.5'} top-1/2 -translate-y-1/2 text-natural-sub hover:text-natural-dark p-1`}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Member Dropdown Filter */}
            <div className="flex items-center gap-1.5 sm:w-64 shrink-0">
              <span className="text-[11px] font-bold text-natural-sub shrink-0">
                {tr('شخص:', 'الشخص:', 'Person:')}
              </span>
              <select
                value={selectedMemberFilter}
                onChange={(e) => setSelectedMemberFilter(e.target.value)}
                className={`w-full bg-natural-footer/40 border border-natural-border/70 rounded-xl px-2.5 py-2 text-xs font-bold text-natural-dark focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer ${textAlign}`}
                id="select-member-doc-filter"
              >
                <option value="all">{tr('همه اعضای خاندان', 'جميع أفراد العائلة', 'All Family Members')}</option>
                {membersList.map((m) => {
                  const fatherName = getFatherFirstName(m);
                  const lineageTag = fatherName
                    ? `(${tr('فرزند:', 'ابن/ابنة:', 'Child of')} ${fatherName})`
                    : `(${tr('ریشه تبار', 'أصل النسب', 'Root Ancestor')})`;
                  const docCountTag = m.documents
                    ? ` (${fmtDigits(m.documents.length)} ${tr('مدرک', 'وثيقة', 'docs')})`
                    : '';
                  return (
                    <option key={m.id} value={m.id}>
                      {getMemberDisplayName(m)} {lineageTag}
                      {docCountTag}
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          {/* Category Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-1 whitespace-nowrap">
            {[
              {
                id: 'all',
                label: isAuthenticated
                  ? tr('همه اسناد', 'جميع الوثائق', 'All Documents')
                  : tr('همه اسناد عمومی', 'جميع الوثائق العامة', 'All Public Documents'),
                count: categoryCounts.all,
              },
              {
                id: 'deed',
                label: tr('سندهای قدیمی و قباله‌ها', 'الصكوك والعقود القديمة', 'Old Deeds & Property Contracts'),
                count: categoryCounts.deed,
              },
              {
                id: 'waqf',
                label: tr('وقف‌نامه و وصیت', 'الوقفيات والوصايا', 'Waqf & Wills'),
                count: categoryCounts.waqf,
              },
              ...(isAuthenticated
                ? [
                    {
                      id: 'identity',
                      label: tr('شناسنامه و کارت ملی', 'البطاقة الشخصية والأحوال', 'National ID & Civil Registry'),
                      count: categoryCounts.identity,
                    },
                    {
                      id: 'birth',
                      label: tr('گواهی تولد و ولادت', 'شهادة الميلاد', 'Birth Certificates'),
                      count: categoryCounts.birth,
                    },
                    {
                      id: 'death',
                      label: tr('گواهی فوت و وفات', 'شهادة الوفاة', 'Death Certificates'),
                      count: categoryCounts.death,
                    },
                    {
                      id: 'marriage',
                      label: tr('عقدنامه و ازدواج', 'عقد الزواج', 'Marriage Certificates'),
                      count: categoryCounts.marriage,
                    },
                  ]
                : []),
              {
                id: 'other',
                label: tr('دست‌نوشته و سایر مدارک کهن', 'مخطوطات ووثائق أخرى', 'Manuscripts & Other Records'),
                count: categoryCounts.other,
              },
            ].map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.id as DocumentCategory)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 shrink-0 ${
                  activeCategory === cat.id
                    ? 'bg-primary text-white shadow-2xs font-black'
                    : 'bg-natural-footer/50 text-natural-sub hover:text-natural-dark hover:bg-natural-footer'
                }`}
              >
                <span>{cat.label}</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                    activeCategory === cat.id ? 'bg-white/20 text-white' : 'bg-white text-natural-dark'
                  }`}
                >
                  {fmtDigits(cat.count)}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Documents Grid */}
        {filteredDocuments.length === 0 ? (
          <div className="text-center py-16 bg-white/70 border border-dashed border-natural-border rounded-2xl space-y-3">
            <FileText className="w-14 h-14 text-natural-sub mx-auto opacity-35" />
            <h4 className="text-sm font-bold text-natural-dark">
              {tr('هیچ سندی با این مشخصات یافت نشد', 'لم يتم العثور على وثائق مطابقة', 'No matching documents found')}
            </h4>
            <p className="text-xs text-natural-sub max-w-sm mx-auto">
              {tr(
                'شما می‌توانید با کلیک بر روی دکمه «ثبت یا پیشنهاد سند جدید»، اولین سند قدیمی، وقف‌نامه یا مدرک را برای اعضای خانواده بارگذاری فرمایید.',
                'يمكنك النقر على زر «تسجيل أو اقتراح وثيقة جديدة» لرفع أول وثيقة قديمة أو وقفية لأفراد العائلة.',
                'Click "Submit Historical Document" above to upload an old deed, endowment record, or historical manuscript.'
              )}
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setActiveCategory('all');
                setSelectedMemberFilter('all');
              }}
              className="px-4 py-2 bg-primary/10 text-primary border border-primary/20 rounded-xl text-xs font-bold hover:bg-primary/20 transition-all cursor-pointer"
            >
              {tr('پاک کردن فیلترها', 'مسح الفلاتر', 'Clear Filters')}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4" id="documents-grid-list">
            {filteredDocuments.map((item, idx) => {
              const displayTitle = getLocalizedText(item.doc.title, language);
              const displayNotes = item.doc.notes ? getLocalizedText(item.doc.notes, language) : '';
              const memberName = getMemberDisplayName(item.member);
              const fatherName = getFatherFirstName(item.member);
              return (
                <div
                  key={item.doc.id || `${item.member.id}_doc_${idx}`}
                  className={`bg-white border border-natural-border hover:border-primary/60 rounded-2xl p-3.5 shadow-2xs hover:shadow-md transition-all flex flex-col justify-between group ${textAlign}`}
                >
                  {/* Image Box */}
                  <div
                    className="relative h-44 bg-slate-100 rounded-xl overflow-hidden border border-natural-border/50 cursor-pointer flex items-center justify-center group-hover:opacity-95 transition-opacity"
                    onClick={() => setPreviewDoc(item)}
                  >
                    <img
                      src={item.doc.url}
                      alt={displayTitle}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                      <span className="p-2 bg-white/90 text-slate-900 rounded-xl shadow-md flex items-center gap-1.5 text-xs font-bold">
                        <ZoomIn className="w-4 h-4 text-primary" />
                        <span>{tr('مشاهده سند با کیفیت بالا', 'عرض الوثيقة بدقة عالية', 'View High Resolution')}</span>
                      </span>
                    </div>

                    {/* Category Badge */}
                    <span
                      className={`absolute top-2.5 ${isRtl ? 'right-2.5' : 'left-2.5'} px-2 py-0.5 bg-slate-900/75 backdrop-blur-xs text-white rounded-lg text-[10px] font-bold`}
                    >
                      {item.category === 'waqf' && tr('📜 وقف‌نامه', '📜 وقفية / وصية', '📜 Waqf / Endowment')}
                      {item.category === 'deed' && tr('🏛️ قباله و سند ملکی', '🏛️ صك وعقد ملكية', '🏛️ Old Deed')}
                      {item.category === 'death' && tr('🕊️ گواهی فوت', '🕊️ شهادة وفاة', '🕊️ Death Record')}
                      {item.category === 'birth' && tr('👶 گواهی ولادت', '👶 شهادة ميلاد', '👶 Birth Record')}
                      {item.category === 'identity' && tr('🆔 شناسنامه و کارت ملی', '🆔 وثيقة هوية', '🆔 Identity Card')}
                      {item.category === 'marriage' && tr('💍 سند ازدواج', '💍 عقد زواج', '💍 Marriage Record')}
                      {item.category === 'other' && tr('📄 مدرک کهن', '📄 وثيقة قديمة', '📄 Historical Record')}
                    </span>

                    {/* Public vs Admin Badge */}
                    {isAuthenticated && (
                      <span
                        className={`absolute top-2.5 ${isRtl ? 'left-2.5' : 'right-2.5'} px-2 py-0.5 rounded-lg text-[9px] font-bold backdrop-blur-xs ${
                          isPublicDocument(item.doc) ? 'bg-emerald-800/80 text-white' : 'bg-rose-800/80 text-white'
                        }`}
                      >
                        {isPublicDocument(item.doc)
                          ? tr('عمومی', 'عام', 'Public')
                          : tr('🔒 محرمانه (فقط مدیر)', '🔒 سري (للمدير فقط)', '🔒 Private (Admin Only)')}
                      </span>
                    )}
                  </div>

                  {/* Info */}
                  <div className="pt-3 space-y-1.5 flex-1 flex flex-col justify-between">
                    <div>
                      <h4 className="text-xs font-black text-natural-dark line-clamp-1" title={displayTitle}>
                        {displayTitle}
                      </h4>

                      {/* Member Attribution */}
                      <button
                        type="button"
                        onClick={() => onSelectMember && onSelectMember(item.member.id)}
                        className={`text-[11px] text-primary font-bold hover:underline inline-flex items-center gap-1 mt-1 ${textAlign}`}
                      >
                        <User className="w-3 h-3 text-primary/70 shrink-0" />
                        <span>
                          {tr('متعلق به:', 'يعود إلى:', 'Belongs to:')} {memberName}{' '}
                          {fatherName
                            ? `(${tr('فرزند:', 'ابن/ابنة:', 'Child of')} ${fatherName})`
                            : `(${tr('ریشه تبار', 'أصل النسب', 'Root Ancestor')})`}
                        </span>
                      </button>

                      {displayNotes && (
                        <p className="text-[11px] text-natural-sub/90 mt-1 line-clamp-2 leading-relaxed">
                          {displayNotes}
                        </p>
                      )}
                    </div>

                    <div className="pt-2 border-t border-natural-border/60 flex items-center justify-between text-[10px] text-natural-sub">
                      <span>
                        {tr('ثبت:', 'تاريخ التسجيل:', 'Recorded:')}{' '}
                        {item.doc.uploadDate ? fmtDigits(item.doc.uploadDate) : tr('ثبت در سامانه', 'مسجل في النظام', 'On File')}
                      </span>
                      <button
                        type="button"
                        onClick={() => setPreviewDoc(item)}
                        className="text-primary font-bold hover:underline flex items-center gap-1"
                      >
                        <Eye className="w-3 h-3" />
                        <span>{tr('مشاهده کامل', 'عرض كامل', 'Full View')}</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Lightbox / Zoom Modal */}
      {previewDoc && (
        <div
          dir={dir}
          className="fixed inset-0 bg-black/85 backdrop-blur-md z-[99999] flex flex-col p-4 animate-in fade-in duration-200"
          onClick={() => setPreviewDoc(null)}
        >
          {/* Modal Header */}
          <div
            className="flex items-center justify-between text-white pb-3 max-w-4xl mx-auto w-full shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            <div className={textAlign}>
              <h3 className="text-sm sm:text-base font-black flex flex-wrap items-center gap-2">
                <span>{getLocalizedText(previewDoc.doc.title, language)}</span>
                <span className="text-xs px-2 py-0.5 bg-white/20 text-white rounded-full">
                  {getMemberDisplayName(previewDoc.member)}
                </span>
              </h3>
              {previewDoc.doc.notes && (
                <p className="text-xs text-white/80 mt-0.5">{getLocalizedText(previewDoc.doc.notes, language)}</p>
              )}
            </div>

            <div className="flex items-center gap-2">
              <a
                href={previewDoc.doc.url}
                download={`${getMemberDisplayName(previewDoc.member)}_${previewDoc.doc.title}.jpg`}
                target="_blank"
                rel="noopener noreferrer"
                className="p-2 bg-white/15 hover:bg-white/25 rounded-xl text-white transition-all cursor-pointer"
                title={tr('دانلود سند', 'تنزيل الوثيقة', 'Download Document')}
              >
                <Download className="w-4 h-4" />
              </a>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="p-2 bg-white/15 hover:bg-rose-600 rounded-xl text-white transition-all cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Large Image View */}
          <div
            className="flex-1 flex items-center justify-center p-2 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={previewDoc.doc.url}
              alt={getLocalizedText(previewDoc.doc.title, language)}
              className="max-h-[82vh] max-w-[92vw] object-contain rounded-xl shadow-2xl border border-white/20"
            />
          </div>
        </div>
      )}

      {/* Upload/Propose Document Modal */}
      {isUploadModalOpen && (
        <div dir={dir} className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div
            className={`bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl border border-natural-border ${textAlign} space-y-4 animate-in fade-in zoom-in-95 duration-200`}
          >
            <div className="flex items-center justify-between border-b border-natural-border/70 pb-3">
              <h3 className="text-sm font-black text-natural-dark">
                {tr(
                  'ثبت و انتساب مدرک هویتی یا تاریخی',
                  'تسجيل وإرفاق وثيقة تاريخية أو هوية',
                  'Register & Attach Historical Document'
                )}
              </h3>
              <button
                type="button"
                onClick={() => setIsUploadModalOpen(false)}
                className="p-1.5 text-natural-sub hover:text-natural-dark hover:bg-natural-footer rounded-lg transition-all"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className={`space-y-3 ${textAlign}`}>
              <div>
                <label className="text-xs font-bold text-natural-sub block mb-1">
                  {tr(
                    'سند متعلق به کدام عضو خاندان است؟',
                    'لأي فرد من العائلة تعود هذه الوثيقة؟',
                    'Which family member does this document belong to?'
                  )}
                </label>
                <select
                  value={targetMemberForUpload}
                  onChange={(e) => setTargetMemberForUpload(e.target.value)}
                  className={`w-full bg-natural-footer/50 border border-natural-border rounded-xl px-3 py-2 text-xs font-bold text-natural-dark focus:outline-none focus:ring-2 focus:ring-primary cursor-pointer ${textAlign}`}
                >
                  {membersList.map((m) => {
                    const fatherName = getFatherFirstName(m);
                    return (
                      <option key={m.id} value={m.id}>
                        {getMemberDisplayName(m)}{' '}
                        {fatherName
                          ? `(${tr('فرزند:', 'ابن/ابنة:', 'Child of')} ${fatherName})`
                          : `(${tr('ریشه تبار', 'أصل النسب', 'Root Ancestor')})`}{' '}
                        {m.clan ? `(${getLocalizedText(m.clan, language)})` : ''}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div className="p-3 bg-amber-50/80 border border-amber-200/80 rounded-xl text-xs text-amber-900 leading-relaxed">
                {tr(
                  'می‌توانید عکس سند قدیمی، قباله، وقف‌نامه، شناسنامه، گواهی ولادت یا فوت را از طریق دوربین موبایل یا بارگذاری عکس ثبت فرمایید.',
                  'يمكنك تسجيل صورة الوثيقة القديمة أو الوقفية أو شهادة الميلاد أو الوفاة عبر كاميرا الهاتف أو رفع الصورة.',
                  'You can capture or upload photos of old property deeds, Waqf endowments, manuscripts, or vital certificates.'
                )}
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsUploadModalOpen(false);
                    setIsCaptureOpen(true);
                  }}
                  className="flex-1 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white font-black text-xs rounded-xl shadow-sm transition-all cursor-pointer"
                >
                  {tr('شروع عکاسی / بارگذاری تصویر سند', 'بدء التصوير / رفع صورة الوثيقة', 'Capture / Upload Document Image')}
                </button>
                <button
                  type="button"
                  onClick={() => setIsUploadModalOpen(false)}
                  className="px-4 py-2.5 bg-natural-footer hover:bg-natural-border/50 text-natural-dark font-bold text-xs rounded-xl transition-all cursor-pointer"
                >
                  {tr('انصراف', 'إلغاء', 'Cancel')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Actual Capture Modal */}
      {isCaptureOpen && (
        <DocumentCaptureModal
          isOpen={isCaptureOpen}
          onClose={() => setIsCaptureOpen(false)}
          onSaveDocument={(newDoc) => {
            if (targetMemberForUpload && onSaveMemberDocument) {
              onSaveMemberDocument(targetMemberForUpload, newDoc);
            }
            setIsCaptureOpen(false);
          }}
          memberName={
            members[targetMemberForUpload] ? getMemberDisplayName(members[targetMemberForUpload]) : undefined
          }
        />
      )}
    </div>
  );
}

