/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { AppLanguage, FamilyMember, QuranGatheringSession, QuranSessionReportRecord } from '../types';
import { getLocalizedText } from './nameTransliteration';

export interface SurahMeta {
  number: number;
  name: string;
  startPage: number;
  juz: number;
}

// Complete 114 Surahs mapping to starting page in standard Uthman Taha (Medina Mushaf - 604 pages)
export const SURAHS_LIST: SurahMeta[] = [
  { number: 1, name: 'الفاتحة', startPage: 1, juz: 1 },
  { number: 2, name: 'البقرة', startPage: 2, juz: 1 },
  { number: 3, name: 'آل عمران', startPage: 50, juz: 3 },
  { number: 4, name: 'النساء', startPage: 77, juz: 4 },
  { number: 5, name: 'المائدة', startPage: 106, juz: 6 },
  { number: 6, name: 'الأنعام', startPage: 128, juz: 7 },
  { number: 7, name: 'الأعراف', startPage: 151, juz: 8 },
  { number: 8, name: 'الأنفال', startPage: 177, juz: 9 },
  { number: 9, name: 'التوبة', startPage: 187, juz: 10 },
  { number: 10, name: 'يونس', startPage: 208, juz: 11 },
  { number: 11, name: 'هود', startPage: 221, juz: 11 },
  { number: 12, name: 'يوسف', startPage: 235, juz: 12 },
  { number: 13, name: 'الرعد', startPage: 249, juz: 13 },
  { number: 14, name: 'إبراهيم', startPage: 255, juz: 13 },
  { number: 15, name: 'الحجر', startPage: 262, juz: 14 },
  { number: 16, name: 'النحل', startPage: 267, juz: 14 },
  { number: 17, name: 'الإسراء', startPage: 282, juz: 15 },
  { number: 18, name: 'الكهف', startPage: 293, juz: 15 },
  { number: 19, name: 'مريم', startPage: 305, juz: 16 },
  { number: 20, name: 'طه', startPage: 312, juz: 16 },
  { number: 21, name: 'الأنبياء', startPage: 322, juz: 17 },
  { number: 22, name: 'الحج', startPage: 332, juz: 17 },
  { number: 23, name: 'المؤمنون', startPage: 342, juz: 18 },
  { number: 24, name: 'النور', startPage: 350, juz: 18 },
  { number: 25, name: 'الفرقان', startPage: 359, juz: 18 },
  { number: 26, name: 'الشعراء', startPage: 367, juz: 19 },
  { number: 27, name: 'النمل', startPage: 377, juz: 19 },
  { number: 28, name: 'القصص', startPage: 385, juz: 20 },
  { number: 29, name: 'العنكبوت', startPage: 396, juz: 20 },
  { number: 30, name: 'الروم', startPage: 404, juz: 21 },
  { number: 31, name: 'لقمان', startPage: 411, juz: 21 },
  { number: 32, name: 'السجدة', startPage: 415, juz: 21 },
  { number: 33, name: 'الأحزاب', startPage: 418, juz: 21 },
  { number: 34, name: 'سبأ', startPage: 428, juz: 22 },
  { number: 35, name: 'فاطر', startPage: 434, juz: 22 },
  { number: 36, name: 'يس', startPage: 440, juz: 22 },
  { number: 37, name: 'الصافات', startPage: 446, juz: 23 },
  { number: 38, name: 'ص', startPage: 453, juz: 23 },
  { number: 39, name: 'الزمر', startPage: 458, juz: 23 },
  { number: 40, name: 'غافر', startPage: 467, juz: 24 },
  { number: 41, name: 'فصلت', startPage: 477, juz: 24 },
  { number: 42, name: 'الشورى', startPage: 483, juz: 25 },
  { number: 43, name: 'الزخرف', startPage: 489, juz: 25 },
  { number: 44, name: 'الدخان', startPage: 496, juz: 25 },
  { number: 45, name: 'الجاثية', startPage: 499, juz: 25 },
  { number: 46, name: 'الأحقاف', startPage: 502, juz: 26 },
  { number: 47, name: 'محمد', startPage: 507, juz: 26 },
  { number: 48, name: 'الفتح', startPage: 511, juz: 26 },
  { number: 49, name: 'الحجرات', startPage: 515, juz: 26 },
  { number: 50, name: 'ق', startPage: 518, juz: 26 },
  { number: 51, name: 'الذاريات', startPage: 520, juz: 26 },
  { number: 52, name: 'الطور', startPage: 523, juz: 27 },
  { number: 53, name: 'النجم', startPage: 526, juz: 27 },
  { number: 54, name: 'القمر', startPage: 528, juz: 27 },
  { number: 55, name: 'الرحمن', startPage: 531, juz: 27 },
  { number: 56, name: 'الواقعة', startPage: 534, juz: 27 },
  { number: 57, name: 'الحديد', startPage: 537, juz: 27 },
  { number: 58, name: 'المجادلة', startPage: 542, juz: 28 },
  { number: 59, name: 'الحشر', startPage: 545, juz: 28 },
  { number: 60, name: 'الممتحنة', startPage: 549, juz: 28 },
  { number: 61, name: 'الصف', startPage: 551, juz: 28 },
  { number: 62, name: 'الجمعة', startPage: 553, juz: 28 },
  { number: 63, name: 'المنافقون', startPage: 554, juz: 28 },
  { number: 64, name: 'التغابن', startPage: 556, juz: 28 },
  { number: 65, name: 'الطلاق', startPage: 558, juz: 28 },
  { number: 66, name: 'التحريم', startPage: 560, juz: 28 },
  { number: 67, name: 'الملك', startPage: 562, juz: 29 },
  { number: 68, name: 'القلم', startPage: 564, juz: 29 },
  { number: 69, name: 'الحاقة', startPage: 566, juz: 29 },
  { number: 70, name: 'المعارج', startPage: 568, juz: 29 },
  { number: 71, name: 'نوح', startPage: 570, juz: 29 },
  { number: 72, name: 'الجن', startPage: 572, juz: 29 },
  { number: 73, name: 'المزمل', startPage: 574, juz: 29 },
  { number: 74, name: 'المدثر', startPage: 575, juz: 29 },
  { number: 75, name: 'القيامة', startPage: 577, juz: 29 },
  { number: 76, name: 'الإنسان', startPage: 578, juz: 29 },
  { number: 77, name: 'المرسلات', startPage: 580, juz: 29 },
  { number: 78, name: 'النبأ', startPage: 582, juz: 30 },
  { number: 79, name: 'النازعات', startPage: 583, juz: 30 },
  { number: 80, name: 'عبس', startPage: 585, juz: 30 },
  { number: 81, name: 'التكوير', startPage: 586, juz: 30 },
  { number: 82, name: 'الانفطار', startPage: 587, juz: 30 },
  { number: 83, name: 'المطففين', startPage: 587, juz: 30 },
  { number: 84, name: 'الانشقاق', startPage: 589, juz: 30 },
  { number: 85, name: 'البروج', startPage: 590, juz: 30 },
  { number: 86, name: 'الطارق', startPage: 591, juz: 30 },
  { number: 87, name: 'الأعلى', startPage: 591, juz: 30 },
  { number: 88, name: 'الغاشية', startPage: 592, juz: 30 },
  { number: 89, name: 'الفجر', startPage: 593, juz: 30 },
  { number: 90, name: 'البلد', startPage: 594, juz: 30 },
  { number: 91, name: 'الشمس', startPage: 595, juz: 30 },
  { number: 92, name: 'الليل', startPage: 595, juz: 30 },
  { number: 93, name: 'الضحى', startPage: 596, juz: 30 },
  { number: 94, name: 'الشرح', startPage: 596, juz: 30 },
  { number: 95, name: 'التين', startPage: 597, juz: 30 },
  { number: 96, name: 'العلق', startPage: 597, juz: 30 },
  { number: 97, name: 'القدر', startPage: 598, juz: 30 },
  { number: 98, name: 'البينة', startPage: 598, juz: 30 },
  { number: 99, name: 'الزلزلة', startPage: 599, juz: 30 },
  { number: 100, name: 'العاديات', startPage: 599, juz: 30 },
  { number: 101, name: 'القارعة', startPage: 600, juz: 30 },
  { number: 102, name: 'التكاثر', startPage: 600, juz: 30 },
  { number: 103, name: 'العصر', startPage: 601, juz: 30 },
  { number: 104, name: 'الهمزة', startPage: 601, juz: 30 },
  { number: 105, name: 'الفيل', startPage: 601, juz: 30 },
  { number: 106, name: 'قريش', startPage: 602, juz: 30 },
  { number: 107, name: 'الماعون', startPage: 602, juz: 30 },
  { number: 108, name: 'الكوثر', startPage: 602, juz: 30 },
  { number: 109, name: 'الكافرون', startPage: 603, juz: 30 },
  { number: 110, name: 'النصر', startPage: 603, juz: 30 },
  { number: 111, name: 'المسد', startPage: 603, juz: 30 },
  { number: 112, name: 'الإخلاص', startPage: 604, juz: 30 },
  { number: 113, name: 'الفلق', startPage: 604, juz: 30 },
  { number: 114, name: 'الناس', startPage: 604, juz: 30 },
];

export const JUZ_START_PAGES = [
  1, 22, 42, 62, 82, 102, 122, 142, 162, 182,
  202, 222, 242, 262, 282, 302, 322, 342, 362, 382,
  402, 422, 442, 462, 482, 502, 522, 542, 562, 582,
];

export function getJuzByPage(pageNumber: number): number {
  const safePage = Math.min(Math.max(Number(pageNumber) || 1, 1), 604);
  for (let i = JUZ_START_PAGES.length - 1; i >= 0; i--) {
    if (safePage >= JUZ_START_PAGES[i]) {
      return i + 1;
    }
  }
  return 1;
}

export function getSurahByPage(pageNumber: number): SurahMeta {
  const safePage = Math.min(Math.max(Number(pageNumber) || 1, 1), 604);
  for (let i = SURAHS_LIST.length - 1; i >= 0; i--) {
    if (safePage >= SURAHS_LIST[i].startPage) {
      return SURAHS_LIST[i];
    }
  }
  return SURAHS_LIST[0];
}

export function getQuranProgress(pageNumber: number) {
  const safePage = Math.min(Math.max(Number(pageNumber) || 1, 1), 604);
  const totalPages = 604;
  const percent = Number(((safePage / totalPages) * 100).toFixed(1));
  const pagesLeft = Math.max(0, totalPages - safePage);
  return {
    currentPage: safePage,
    totalPages,
    percent,
    pagesLeft,
    juz: getJuzByPage(safePage),
    surah: getSurahByPage(safePage),
  };
}

export function getMemberHonorificTitle(
  member?: FamilyMember | null,
  language: AppLanguage = 'fa'
): string {
  if (!member) return '';
  const cleanClan = (member.clan || '').trim().replace(/خاندان\s*/g, '').trim();
  const lastName = (member.lastName || '').trim();
  let rawTitle = '';
  if (cleanClan && cleanClan.toLowerCase() !== lastName.toLowerCase()) {
    rawTitle = cleanClan;
  } else if ((member as any).isSayyid) {
    rawTitle = member.gender === 'female' ? 'سیده' : 'سید';
  }
  if (!rawTitle) return '';
  return getLocalizedText(rawTitle, language).trim();
}

export function applyHonorificPrefixToName(
  rawName: string,
  member?: FamilyMember | null,
  language: AppLanguage = 'fa'
): string {
  const trimmed = (rawName || '').trim();
  if (!trimmed) return '';
  const title = getMemberHonorificTitle(member, language);
  if (!title) return trimmed;
  const normalizedLower = trimmed.toLowerCase();
  const titleLower = title.toLowerCase();
  if (normalizedLower === titleLower || normalizedLower.startsWith(`${titleLower} `)) {
    return trimmed;
  }
  if (
    /^(شیخ|شیخه|سید|سیده|ملا|sheikh|sheikheh|seyyed|seyyedeh|sayyid|molla|الشيخ|الشيخة|السيد|السيدة|الملا)\s+/i.test(
      trimmed
    )
  ) {
    return trimmed;
  }
  return `${title} ${trimmed}`;
}

export function isMeaningfulHostName(name?: string | null): boolean {
  if (!name) return false;
  const trimmed = name.trim();
  if (!trimmed) return false;
  if (trimmed === 'حاج عبدالحمید صدیقی') return false;
  if (trimmed.includes('اعلام به زودی')) return false;
  return true;
}

export function getLatestArchiveReport(
  reports: QuranSessionReportRecord[]
): QuranSessionReportRecord | null {
  if (!Array.isArray(reports) || reports.length === 0) return null;
  let best: QuranSessionReportRecord | null = null;
  for (const r of reports) {
    if (!r || typeof r !== 'object') continue;
    if (!best) {
      best = r;
      continue;
    }
    const numR = typeof r.sessionNumber === 'number' && !Number.isNaN(r.sessionNumber) ? r.sessionNumber : -1;
    const numB = typeof best.sessionNumber === 'number' && !Number.isNaN(best.sessionNumber) ? best.sessionNumber : -1;
    if (numR !== numB) {
      if (numR > numB) best = r;
      continue;
    }
    const endR = Number(r.endPage) || 0;
    const endB = Number(best.endPage) || 0;
    if (endR !== endB) {
      if (endR > endB) best = r;
      continue;
    }
    const timeR = new Date(r.updatedAt || r.createdAt || 0).getTime();
    const timeB = new Date(best.updatedAt || best.createdAt || 0).getTime();
    if (timeR > timeB) {
      best = r;
    }
  }
  return best;
}

export function computeArchivePacePages(reports: QuranSessionReportRecord[]): number {
  if (!Array.isArray(reports) || reports.length === 0) return 12;
  let total = 0;
  let count = 0;
  for (const r of reports) {
    const start = Number(r?.startPage) || 0;
    const end = Number(r?.endPage) || 0;
    if (start >= 1 && end >= start) {
      total += end - start + 1;
      count += 1;
    }
  }
  if (count === 0) return 12;
  const avg = Math.round(total / count);
  return Math.min(15, Math.max(7, avg));
}

export function reconcileQuranSessionWithArchive(
  session: QuranGatheringSession,
  reports: QuranSessionReportRecord[]
): { session: QuranGatheringSession; changed: boolean } {
  if (!Array.isArray(reports) || reports.length === 0) {
    const safeStart = Math.min(Math.max(Number(session.startPage) || 1, 1), 604);
    const expectedJuz = getJuzByPage(safeStart);
    const expectedSurah = `سوره مبارکه ${getSurahByPage(safeStart).name}`;
    if (session.currentJuz !== expectedJuz || !session.surahName) {
      return {
        session: {
          ...session,
          currentJuz: expectedJuz,
          surahName: expectedSurah,
        },
        changed: true,
      };
    }
    return { session, changed: false };
  }

  const latest = getLatestArchiveReport(reports);
  if (!latest) return { session, changed: false };

  const latestSessionNum =
    typeof latest.sessionNumber === 'number' && latest.sessionNumber > 0
      ? latest.sessionNumber
      : reports.length;
  const targetSessionNumber = latestSessionNum + 1;
  const latestEnd = Math.min(Math.max(Number(latest.endPage) || Number(latest.startPage) || 1, 1), 604);
  const targetStartPage = latestEnd >= 604 ? 1 : latestEnd + 1;
  const pace = computeArchivePacePages(reports);
  const targetEndPage = Math.min(604, targetStartPage + pace - 1);
  const targetNextStartPage = targetEndPage >= 604 ? 1 : targetEndPage + 1;
  const targetJuz = getJuzByPage(targetStartPage);
  const targetSurahName = `سوره مبارکه ${getSurahByPage(targetStartPage).name}`;

  const currentNum = Number(session.sessionNumber) || 0;
  const isStalePlaceholder =
    currentNum === 52 && session.startPage === 128 && !session.isFinished && latestSessionNum < 51;
  const isBehindArchive = !session.isFinished && currentNum < targetSessionNumber;
  const isStuckOldFinished = Boolean(session.isFinished) && currentNum < latestSessionNum;
  const isCurrentNumberPageMismatch =
    !session.isFinished && currentNum === targetSessionNumber && session.startPage !== targetStartPage;

  if (!isStalePlaceholder && !isBehindArchive && !isStuckOldFinished && !isCurrentNumberPageMismatch) {
    // Keep startPage/juz/surah consistent even when session is already aligned
    const curStart = Math.min(Math.max(Number(session.startPage) || targetStartPage, 1), 604);
    const curJuz = getJuzByPage(curStart);
    const curSurah = `سوره مبارکه ${getSurahByPage(curStart).name}`;
    if (session.currentJuz !== curJuz || !session.surahName) {
      return {
        session: {
          ...session,
          currentJuz: curJuz,
          surahName: curSurah,
        },
        changed: true,
      };
    }
    return { session, changed: false };
  }

  const isAdvancingPastCompleted = (currentNum > 0 && currentNum < targetSessionNumber && !isStalePlaceholder) || isStuckOldFinished;
  const preserveHostAndSchedule = !isAdvancingPastCompleted;
  const hasRealParticipants = Array.isArray(session.participants) && session.participants.length > 0;
  const cleanHost = preserveHostAndSchedule && isMeaningfulHostName(session.hostName) ? session.hostName : '';

  const reconciled: QuranGatheringSession = {
    ...session,
    id: 'current-session',
    sessionNumber: targetSessionNumber,
    title: `محفل نورانی قرآن کریم خاندان - جلسه ${targetSessionNumber}`,
    hostName: cleanHost,
    hostMemberId: cleanHost ? session.hostMemberId || '' : '',
    hostPhone: cleanHost ? session.hostPhone || '' : '',
    location: cleanHost ? session.location || '' : '',
    dateStr: cleanHost ? session.dateStr || '' : '',
    timeStr: cleanHost ? session.timeStr || '' : '',
    isHostConfirmed: cleanHost ? Boolean(session.isHostConfirmed) : false,
    hostStatus: cleanHost ? session.hostStatus || (session.isHostConfirmed ? 'confirmed' : 'pending') : 'pending',
    startPage: targetStartPage,
    endPage:
      currentNum === targetSessionNumber &&
      session.endPage &&
      session.endPage >= targetStartPage &&
      session.endPage <= 604
        ? session.endPage
        : targetEndPage,
    nextWeekStartPage:
      currentNum === targetSessionNumber &&
      session.endPage &&
      session.endPage >= targetStartPage &&
      session.endPage <= 604
        ? session.endPage >= 604
          ? 1
          : session.endPage + 1
        : targetNextStartPage,
    currentJuz: targetJuz,
    surahName: targetSurahName,
    isFinished: false,
    totalAttended: isAdvancingPastCompleted ? 0 : isStalePlaceholder && !hasRealParticipants ? 0 : session.totalAttended || 0,
    participants: isAdvancingPastCompleted ? [] : session.participants || [],
    updatedAt: new Date().toISOString(),
  };

  return { session: reconciled, changed: true };
}

export function computeTotalPagesRecited(
  reports: QuranSessionReportRecord[]
): number {
  if (!Array.isArray(reports) || reports.length === 0) return 0;

  const sorted = [...reports]
    .filter((r) => r && typeof r === 'object')
    .sort((a, b) => {
      const numA = typeof a.sessionNumber === 'number' && !Number.isNaN(a.sessionNumber) ? a.sessionNumber : Number.MAX_SAFE_INTEGER;
      const numB = typeof b.sessionNumber === 'number' && !Number.isNaN(b.sessionNumber) ? b.sessionNumber : Number.MAX_SAFE_INTEGER;
      if (numA !== numB) return numA - numB;
      const timeA = new Date(a.createdAt || a.updatedAt || 0).getTime();
      const timeB = new Date(b.createdAt || b.updatedAt || 0).getTime();
      return timeA - timeB;
    });

  const cycles: Array<{ maxEnd: number; intervals: Array<[number, number]> }> = [];

  for (const r of sorted) {
    const rawStart = Math.min(604, Math.max(1, Number(r.startPage) || 1));
    const rawEnd = Math.min(604, Math.max(1, Number(r.endPage) || rawStart));

    // Handle wrap-around at the end of Quran (e.g. 595 -> 5 in one session)
    const segments: Array<[number, number]> =
      rawEnd < rawStart && rawStart >= 550 && rawEnd <= 60
        ? [
            [rawStart, 604],
            [1, rawEnd],
          ]
        : [[rawStart, Math.max(rawStart, rawEnd)]];

    for (const [segStart, segEnd] of segments) {
      let currentCycle = cycles[cycles.length - 1];
      if (!currentCycle || (currentCycle.maxEnd >= 550 && segStart <= 50)) {
        currentCycle = { maxEnd: segEnd, intervals: [[segStart, segEnd]] };
        cycles.push(currentCycle);
      } else {
        currentCycle.intervals.push([segStart, segEnd]);
        if (segEnd > currentCycle.maxEnd) {
          currentCycle.maxEnd = segEnd;
        }
      }
    }
  }

  let total = 0;
  for (const cycle of cycles) {
    const intervals = [...cycle.intervals].sort((a, b) => (a[0] !== b[0] ? a[0] - b[0] : a[1] - b[1]));
    let curStart = -1;
    let curEnd = -1;
    for (const [s, e] of intervals) {
      if (curStart === -1) {
        curStart = s;
        curEnd = e;
      } else if (s <= curEnd + 1) {
        curEnd = Math.max(curEnd, e);
      } else {
        total += curEnd - curStart + 1;
        curStart = s;
        curEnd = e;
      }
    }
    if (curStart !== -1) {
      total += curEnd - curStart + 1;
    }
  }

  return total;
}

export function getCombinedKhatmProgress(
  session: QuranGatheringSession,
  reports: QuranSessionReportRecord[]
) {
  const totalPages = 604;
  const latestReport = getLatestArchiveReport(reports);
  const lastCompletedPage = latestReport
    ? Math.min(totalPages, Math.max(1, Number(latestReport.endPage) || Number(latestReport.startPage) || 1))
    : 0;

  const activeStartPage = Math.min(
    totalPages,
    Math.max(1, Number(session.startPage) || (lastCompletedPage > 0 && lastCompletedPage < totalPages ? lastCompletedPage + 1 : 1))
  );

  const completedPages = session.isFinished
    ? Math.min(totalPages, Math.max(lastCompletedPage, Number(session.endPage) || activeStartPage))
    : Math.min(totalPages, Math.max(lastCompletedPage, activeStartPage > 1 ? activeStartPage - 1 : 0));

  const percent = Number(((completedPages / totalPages) * 100).toFixed(1));
  const pagesLeft = Math.max(0, totalPages - completedPages);

  const totalPagesRecited = computeTotalPagesRecited(reports);
  const sessionsCount = Array.isArray(reports) ? reports.length : 0;
  const avgAttendance =
    sessionsCount > 0
      ? Math.round(reports.reduce((sum, r) => sum + (Number(r.totalAttended) || 0), 0) / sessionsCount)
      : 0;
  const avgPagesPerSession = sessionsCount > 0 ? Math.round(totalPagesRecited / sessionsCount) : 0;

  return {
    completedPages,
    activeStartPage,
    currentPage: activeStartPage,
    lastCompletedPage,
    totalPages,
    percent,
    pagesLeft,
    juz: getJuzByPage(activeStartPage),
    surah: getSurahByPage(activeStartPage),
    latestReport,
    sessionsCount,
    totalPagesRecited,
    avgAttendance,
    avgPagesPerSession,
  };
}

export function buildSyncedHostSessionPatch(
  baseSession: QuranGatheringSession,
  host: {
    name: string;
    memberId?: string;
    phone?: string;
    location?: string;
    dateStr?: string;
    timeStr?: string;
  },
  reports: QuranSessionReportRecord[] = []
): QuranGatheringSession {
  const { session: aligned } = reconcileQuranSessionWithArchive(baseSession, reports);
  const safeStart = Math.min(Math.max(Number(aligned.startPage) || 1, 1), 604);
  const pace = computeArchivePacePages(reports);
  const safeEnd =
    aligned.endPage && aligned.endPage >= safeStart && aligned.endPage <= 604
      ? aligned.endPage
      : Math.min(604, safeStart + pace - 1);
  const safeNext = safeEnd >= 604 ? 1 : safeEnd + 1;
  const nowIso = new Date().toISOString();

  return {
    ...aligned,
    id: 'current-session',
    hostName: host.name.trim(),
    hostMemberId: host.memberId !== undefined ? host.memberId : aligned.hostMemberId || '',
    hostPhone: host.phone !== undefined && host.phone.trim() ? host.phone.trim() : aligned.hostPhone || '',
    location: host.location !== undefined && host.location.trim() ? host.location.trim() : aligned.location || '',
    dateStr: host.dateStr !== undefined && host.dateStr.trim() ? host.dateStr.trim() : aligned.dateStr || '',
    timeStr: host.timeStr !== undefined && host.timeStr.trim() ? host.timeStr.trim() : aligned.timeStr || '',
    isHostConfirmed: true,
    hostStatus: 'confirmed',
    hostConfirmedAt: nowIso,
    hostRejectionReason: '',
    startPage: safeStart,
    endPage: safeEnd,
    nextWeekStartPage: safeNext,
    currentJuz: getJuzByPage(safeStart),
    surahName: `سوره مبارکه ${getSurahByPage(safeStart).name}`,
    updatedAt: nowIso,
  };
}

