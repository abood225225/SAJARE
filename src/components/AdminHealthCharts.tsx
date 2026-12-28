/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo } from 'react';
import { FamilyMember } from '../types';
import { ChangeProposal } from '../firebase';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  AreaChart,
  Area,
  CartesianGrid,
} from 'recharts';
import {
  Clock,
  AlertCircle,
  UserCheck,
  TrendingUp,
  BarChart3,
  ShieldCheck,
  FileCheck,
  User,
} from 'lucide-react';
import { useLanguage } from '../utils/i18n';
import {
  formatLocalizedDigits,
  getLocalizedMemberFirstLast,
  getLocalizedText,
} from '../utils/nameTransliteration';
import { useGenderPrivacyUnlocked, isFemaleMemberLocked, isMotherWithOutsideSpouse } from '../utils/genderPrivacy';

interface AdminHealthChartsProps {
  members: Record<string, FamilyMember>;
  pendingProposals: ChangeProposal[];
  allProposals?: ChangeProposal[];
  onSelectMember?: (id: string) => void;
  onPrintPDF?: () => void;
}

export default function AdminHealthCharts({
  members,
  pendingProposals = [],
  allProposals = [],
  onSelectMember,
}: AdminHealthChartsProps) {
  const { language, dir, isRtl, tr } = useLanguage();
  const fmt = (val: string | number | undefined | null) => formatLocalizedDigits(val, language);
  const privacyUnlocked = useGenderPrivacyUnlocked();

  const membersList = useMemo(() => {
    if (!members || typeof members !== 'object') return [];
    return Object.values(members).filter((m): m is FamilyMember => Boolean(m && typeof m === 'object' && m.id));
  }, [members]);

  const safeProposals = useMemo(() => {
    return Array.isArray(pendingProposals) ? pendingProposals.filter(Boolean) : [];
  }, [pendingProposals]);

  // 1. Calculate profile completion for each member
  const completionData = useMemo(() => {
    let highCount = 0; // 80 - 100%
    let mediumCount = 0; // 50 - 79%
    let lowCount = 0; // < 50%

    let totalScore = 0;

    const memberCompletionList = membersList.map((m) => {
      let score = 20; // First/Last name base
      if (m.birthDate || m.birthDateShamsi) score += 15;
      if (m.birthPlace) score += 15;
      if (m.occupation || m.bio) score += 15;
      if (m.phone || m.email) score += 15;
      if (Array.isArray(m.documents) && m.documents.length > 0) score += 10;
      if (m.fatherId || m.motherId || m.spouseId) score += 10;

      score = Math.min(100, score);
      totalScore += score;

      if (score >= 80) highCount++;
      else if (score >= 50) mediumCount++;
      else lowCount++;

      return {
        member: m,
        score,
      };
    });

    const averageCompletion = membersList.length > 0 ? Math.round(totalScore / membersList.length) : 0;

    const chartBuckets = [
      {
        name: tr(
          `تکمیل عالی (${fmt('80')}-${fmt('100')}٪)`,
          `اكتمال ممتاز (${fmt('80')}-${fmt('100')}٪)`,
          'High (80–100%)'
        ),
        count: highCount,
        color: '#10b981',
      },
      {
        name: tr(
          `تکمیل متوسط (${fmt('50')}-${fmt('79')}٪)`,
          `اكتمال متوسط (${fmt('50')}-${fmt('79')}٪)`,
          'Medium (50–79%)'
        ),
        count: mediumCount,
        color: '#f59e0b',
      },
      {
        name: tr(
          `نیازمند تکمیل (<${fmt('50')}٪)`,
          `يحتاج استكمال (<${fmt('50')}٪)`,
          'Needs Info (<50%)'
        ),
        count: lowCount,
        color: '#ef4444',
      },
    ];

    // Find 5 members with lowest completion scores
    const lowestMembers = [...memberCompletionList].sort((a, b) => a.score - b.score).slice(0, 5);

    return {
      averageCompletion,
      chartBuckets,
      lowestMembers,
    };
  }, [membersList, language]);

  // 2. Real Proposals Status Data (from actual change_proposals records — zero estimates)
  const proposalStatusData = useMemo(() => {
    const safeHistory = Array.isArray(allProposals) ? allProposals.filter(Boolean) : [];
    const pendingCount = safeProposals.length;
    const approvedCount = safeHistory.filter((p) => p.status === 'approved').length;
    const rejectedCount = safeHistory.filter((p) => p.status === 'rejected').length;

    const bars = [
      { name: tr('درخواست‌های معلق', 'الطلبات المعلقة', 'Pending'), count: pendingCount, color: '#f59e0b' },
      { name: tr('تأیید شده واقعی', 'المعتمدة فعلياً', 'Approved'), count: approvedCount, color: '#10b981' },
    ];
    if (rejectedCount > 0) {
      bars.push({ name: tr('رد شده', 'المرفوضة', 'Rejected'), count: rejectedCount, color: '#ef4444' });
    }
    return bars;
  }, [safeProposals, allProposals, language]);

  // 3. Activity Timeline Chart (grouped by real recorded birth decade only)
  const activityTimelineData = useMemo(() => {
    const periodMap: Record<string, number> = {};

    membersList.forEach((m) => {
      let year: number | null = null;
      const bDate = m.birthDateShamsi || m.birthDate;
      if (bDate) {
        const normalized = String(bDate)
          .replace(/[۰-۹]/g, (w) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(w)))
          .replace(/[٠-٩]/g, (w) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(w)));
        const match = normalized.match(/\b(\d{4})\b/);
        if (match) {
          const parsedYear = parseInt(match[1], 10);
          if (parsedYear >= 1750 && parsedYear <= 2100) {
            year = parsedYear - 621;
          } else if (parsedYear >= 1100 && parsedYear <= 1500) {
            year = parsedYear;
          }
        }
      }
      if (!year || isNaN(year)) return;

      const decade = Math.floor(year / 10) * 10;
      const key = String(decade);
      periodMap[key] = (periodMap[key] || 0) + 1;
    });

    const sortedPeriods = Object.keys(periodMap).sort();
    return sortedPeriods.map((decade) => ({
      period: tr(`دهه ${fmt(decade)}`, `عقد ${fmt(decade)}`, `${decade}s`),
      count: periodMap[decade],
    }));
  }, [membersList, language]);

  const totalDocsCount = useMemo(
    () => membersList.reduce((acc, m) => acc + (Array.isArray(m?.documents) ? m.documents.length : 0), 0),
    [membersList]
  );

  return (
    <div className={`space-y-6 ${isRtl ? 'text-right' : 'text-left'}`} dir={dir} id="admin-health-charts-container">
      {/* Overview Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" id="stat-cards-grid">
        {/* Card 1: Pending Proposals */}
        <div className="bg-white p-4 rounded-2xl border border-natural-border shadow-2xs flex items-center gap-3">
          <div className="p-3 bg-amber-100 text-amber-800 rounded-xl shrink-0">
            <Clock className="w-6 h-6" />
          </div>
          <div>
            <span className="text-[11px] font-bold text-natural-sub block">
              {tr('درخواست‌های معلق', 'الطلبات المعلقة', 'Pending Requests')}
            </span>
            <div className="text-xl font-black text-amber-900 mt-0.5 flex items-center gap-2">
              <span>
                {fmt(safeProposals.length)} {tr('مورد', 'طلب', 'items')}
              </span>
              {safeProposals.length > 0 && (
                <span className="text-[10px] bg-rose-500 text-white px-2 py-0.5 rounded-full font-mono font-bold animate-pulse">
                  {tr('نیازمند اقدام', 'يتطلب إجراء', 'Action Needed')}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Card 2: Profile Completion Average */}
        <div className="bg-white p-4 rounded-2xl border border-natural-border shadow-2xs flex items-center gap-3">
          <div className="p-3 bg-emerald-100 text-emerald-800 rounded-xl shrink-0">
            <UserCheck className="w-6 h-6" />
          </div>
          <div>
            <span className="text-[11px] font-bold text-natural-sub block">
              {tr('درصد تکمیل پروفایل اعضا', 'نسبة اكتمال الملفات', 'Avg. Profile Completion')}
            </span>
            <div className="text-xl font-black text-emerald-900 mt-0.5">
              <span>{language === 'en' ? `${completionData.averageCompletion}%` : `٪${fmt(completionData.averageCompletion)}`}</span>
            </div>
          </div>
        </div>

        {/* Card 3: Total Members */}
        <div className="bg-white p-4 rounded-2xl border border-natural-border shadow-2xs flex items-center gap-3">
          <div className="p-3 bg-blue-100 text-blue-800 rounded-xl shrink-0">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <span className="text-[11px] font-bold text-natural-sub block">
              {tr('تعداد اعضای فعال', 'عدد الأعضاء النشطين', 'Active Members')}
            </span>
            <div className="text-xl font-black text-blue-900 mt-0.5">
              <span>
                {fmt(membersList.length)} {tr('نفر', 'عضو', 'members')}
              </span>
            </div>
          </div>
        </div>

        {/* Card 4: Document Ratio */}
        <div className="bg-white p-4 rounded-2xl border border-natural-border shadow-2xs flex items-center gap-3">
          <div className="p-3 bg-purple-100 text-purple-800 rounded-xl shrink-0">
            <FileCheck className="w-6 h-6" />
          </div>
          <div>
            <span className="text-[11px] font-bold text-natural-sub block">
              {tr('کل اسناد هویت ثبت‌شده', 'إجمالي الوثائق المسجلة', 'Recorded Documents')}
            </span>
            <div className="text-xl font-black text-purple-900 mt-0.5">
              <span>
                {fmt(totalDocsCount)} {tr('سند', 'وثيقة', 'docs')}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6" id="charts-main-row">
        {/* Chart 1: Profile Completion Distribution */}
        <div className="bg-white p-5 rounded-2xl border border-natural-border shadow-2xs space-y-4">
          <div className="flex items-center justify-between border-b border-natural-border pb-3">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-emerald-600" />
              <h3 className="text-sm font-black text-natural-dark">
                {tr('وضعیت تکمیل پرونده اعضای خاندان', 'حالة اكتمال ملفات العائلة', 'Member Profile Completeness')}
              </h3>
            </div>
            <span className="text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
              {tr(
                `میانگین ٪${fmt(completionData.averageCompletion)}`,
                `المتوسط ${fmt(completionData.averageCompletion)}٪`,
                `Avg ${completionData.averageCompletion}%`
              )}
            </span>
          </div>

          <div className="h-56 w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={completionData.chartBuckets}
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={80}
                  paddingAngle={5}
                  dataKey="count"
                >
                  {completionData.chartBuckets.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value: number) => [
                    `${fmt(value)} ${tr('عضو', 'عضو', 'members')}`,
                    tr('تعداد', 'العدد', 'Count'),
                  ]}
                  contentStyle={{ backgroundColor: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', fontSize: '12px' }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>

          {/* Legend Badges */}
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2 text-xs font-bold">
            {completionData.chartBuckets.map((b) => (
              <div key={b.name} className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: b.color }} />
                <span className="text-natural-dark">{b.name}:</span>
                <span className="font-mono text-natural-sub">{fmt(b.count)}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Chart 2: Pending vs Processed Change Proposals */}
        <div className="bg-white p-5 rounded-2xl border border-natural-border shadow-2xs space-y-4">
          <div className="flex items-center justify-between border-b border-natural-border pb-3">
            <div className="flex items-center gap-2">
              <Clock className="w-5 h-5 text-amber-600" />
              <h3 className="text-sm font-black text-natural-dark">
                {tr('تعداد و وضعیت درخواست‌های تغییر کاربران', 'عدد وحالة طلبات التعديل', 'Change Proposals Status')}
              </h3>
            </div>
            <span className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg">
              {fmt(safeProposals.length)} {tr('معلق', 'معلق', 'pending')}
            </span>
          </div>

          <div className="h-56 w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={proposalStatusData} margin={{ top: 20, right: 20, left: 20, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip
                  formatter={(val: number) => [
                    `${fmt(val)} ${tr('درخواست', 'طلب', 'requests')}`,
                    tr('تعداد', 'العدد', 'Count'),
                  ]}
                  contentStyle={{ backgroundColor: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', fontSize: '12px' }}
                />
                <Bar dataKey="count" radius={[8, 8, 0, 0]}>
                  {proposalStatusData.map((entry, index) => (
                    <Cell key={`bar-cell-${index}`} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <p className="text-[11px] text-natural-sub text-center leading-relaxed">
            {tr(
              'تغییرات پیشنهادی کاربران بلافاصله در کادر معلق قرار گرفته و پس از تأیید مدیر به صورت خودکار به پایش داده متصل می‌گردند.',
              'توضع مقترحات التعديل فوراً في قائمة الانتظار وتُدمج تلقائياً في قاعدة البيانات بعد موافقة المشرف.',
              'Submitted suggestions are queued for review and automatically synchronized into the live tree once approved by an admin.'
            )}
          </p>
        </div>
      </div>

      {/* Chart 3: Recent Activity Timeline */}
      <div className="bg-white p-5 rounded-2xl border border-natural-border shadow-2xs space-y-4" id="activity-timeline-chart-section">
        <div className="flex items-center justify-between border-b border-natural-border pb-3">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-blue-600" />
            <h3 className="text-sm font-black text-natural-dark">
              {tr('نمودار زمانی فعالیت‌ها و گسترش شجره‌نامه به تفکیک دهه‌ها', 'المخطط الزمني لنمو شجرة العائلة حسب العقود', 'Generational Growth by Decade')}
            </h3>
          </div>
          <span className="text-xs font-bold text-blue-800 bg-blue-50 border border-blue-200 px-2.5 py-1 rounded-lg">
            {tr('روند رشد تاریخچه', 'مسار النمو التاريخي', 'Historical Trend')}
          </span>
        </div>

        <div className="h-64 w-full" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={activityTimelineData} margin={{ top: 10, right: 30, left: 10, bottom: 0 }}>
              <defs>
                <linearGradient id="colorCount" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.4} />
                  <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
              <XAxis dataKey="period" tick={{ fontSize: 11, fill: '#475569' }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
              <Tooltip
                formatter={(val: number) => [
                  `${fmt(val)} ${tr('عضو/رویداد', 'عضو/حدث', 'members')}`,
                  tr('تعداد ثبت شده', 'المسجل', 'Recorded'),
                ]}
                contentStyle={{ backgroundColor: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', fontSize: '12px' }}
              />
              <Area type="monotone" dataKey="count" stroke="#2563eb" strokeWidth={3} fillOpacity={1} fill="url(#colorCount)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Actionable List: Profiles Needing Attention */}
      <div className="bg-white p-5 rounded-2xl border border-natural-border shadow-2xs space-y-3">
        <div className="flex items-center gap-2 border-b border-natural-border pb-3">
          <AlertCircle className="w-5 h-5 text-amber-500" />
          <h3 className="text-sm font-black text-natural-dark">
            {tr('اعضایی که بیشترین نیاز به تکمیل اطلاعات دارند', 'الأعضاء الأكثر حاجة لاستكمال البيانات', 'Profiles Needing Most Information')}
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-1">
          {completionData.lowestMembers.map(({ member, score }) => {
            const isProtected = isFemaleMemberLocked(member, members, privacyUnlocked);
            const locName = getLocalizedMemberFirstLast(member, language, {
              isProtectedFemale: isProtected,
              isMaternalOutsideMother: isMotherWithOutsideSpouse(member, members),
            });
            const occText = isProtected
              ? tr('مشخصات محفوظ', 'بيانات محمية', 'Protected')
              : member.occupation
              ? getLocalizedText(member.occupation, language)
              : tr('بدون شغل ثبت‌شده', 'لا توجد مهنة مسجلة', 'No occupation listed');

            return (
              <div
                key={member.id}
                onClick={() => onSelectMember?.(member.id)}
                className="p-3 bg-natural-footer/40 hover:bg-natural-footer border border-natural-border rounded-xl transition-all cursor-pointer flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center font-bold text-xs shrink-0">
                    <User className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-xs font-bold text-natural-dark truncate">
                      {locName.firstName} {locName.lastName}
                    </h4>
                    <span className="text-[10px] text-natural-sub truncate block">{occText}</span>
                  </div>
                </div>

                <span
                  className={`text-[11px] font-black px-2 py-0.5 rounded-md shrink-0 ${
                    score < 50 ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {language === 'en'
                    ? `${score}% done`
                    : tr(`٪${fmt(score)} تکمیل`, `${fmt(score)}٪ مكتمل`, `${score}% done`)}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
