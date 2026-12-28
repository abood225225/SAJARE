/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { FamilyMember } from '../types';

export interface BookChapter {
  page: number;
  title: string;
  subtitle: string;
  type:
    | 'cover'
    | 'colophon'
    | 'covenant'
    | 'preface'
    | 'toc'
    | 'ancient_lineage'
    | 'root_tree'
    | 'branch_tree'
    | 'parallel_roots'
    | 'master_tree'
    | 'stats'
    | 'index'
    | 'signatures'
    | 'memorial'
    | 'back_cover';
  branchMember?: FamilyMember;
  branchDescendants?: FamilyMember[];
  branchPart?: { current: number; total: number };
}

/**
 * Traverses and collects all descendants of a given member ID
 */
export function getAllDescendants(rootId: string, memberList: FamilyMember[]): FamilyMember[] {
  const result: FamilyMember[] = [];
  const queue = [rootId];
  const visited = new Set<string>();
  visited.add(rootId);

  while (queue.length > 0) {
    const currentId = queue.shift()!;
    const children = memberList.filter(
      (m) => m.fatherId === currentId || m.motherId === currentId
    );
    for (const child of children) {
      if (!visited.has(child.id)) {
        visited.add(child.id);
        result.push(child);
        queue.push(child.id);
      }
    }
  }
  return result;
}

/**
 * Computes dynamic book chapters ensuring EVERY member is connected
 * like a physical manuscript family tree book without page limit.
 */
export function buildDynamicBookChapters(
  members: Record<string, FamilyMember>,
  memberList: FamilyMember[],
  primaryRoot: FamilyMember | null,
  majorBranches: FamilyMember[],
  generations: Record<number, FamilyMember[]>
): BookChapter[] {
  const chapters: BookChapter[] = [];
  let pageCounter = 1;

  // 1. Cover
  chapters.push({
    page: pageCounter++,
    title: 'روی جلد نفیس',
    subtitle: 'طرح جلد رسمی و تذهیب زرکوب خاندان صدیقی',
    type: 'cover',
  });

  // 2. CIP Colophon
  chapters.push({
    page: pageCounter++,
    title: 'ترقیمه و شناسنامه فیپا',
    subtitle: 'مشخصات کتاب‌شناختی، حقوق اثر و مأخذ اسناد',
    type: 'colophon',
  });

  // 3. Covenant & Dedication
  chapters.push({
    page: pageCounter++,
    title: 'تقدیم‌نامه و سوگند نیاکان',
    subtitle: 'عهدنامه صیانت از پیوند خونی و تبار کهن',
    type: 'covenant',
  });

  // 4. Historical Preface of Kariyan
  chapters.push({
    page: pageCounter++,
    title: 'دیباچه و کهن‌دیار کاریان',
    subtitle: 'پیشینه تاریخی مشایخ و جغرافیای مهاجرت‌ها',
    type: 'preface',
  });

  // 5. Table of Contents
  chapters.push({
    page: pageCounter++,
    title: 'فهرست ابواب و فصول',
    subtitle: 'راهنمای نمادها، بطون و فصول کتاب',
    type: 'toc',
  });

  // 6. Ancient Sacred Lineage (سلسله‌النسب کهن از حضرت آدم تا ابوبکر صدیق و مشایخ کاریان)
  // Recreates Pages 2, 3 & 4 of authentic Karyan manuscript with interconnected circles!
  chapters.push({
    page: pageCounter++,
    title: 'فصل ۱: سلسله‌النسب کهن و شجره مشجر از آدم (ع) تا مشایخ کاریان',
    subtitle: 'شجره‌نامه مشجر، دوائر نسب و پیوند قریش تا ابوبکر صدیق (رض)',
    type: 'ancient_lineage',
  });

  // 7. Root Ancestors Tree (سرسلسله و نیاکان آغازین)
  chapters.push({
    page: pageCounter++,
    title: 'فصل ۲: نیاکان سرسلسله و ریشه‌های کهن',
    subtitle: 'شجره‌نامه مشجر نیای بزرگ و بطن اول خاندان',
    type: 'root_tree',
  });

  // 8. Dynamic Branch Chapters: One or two pages per major branch
  // Ensures all descendants are fully represented in connected tree diagrams
  if (majorBranches && majorBranches.length > 0) {
    majorBranches.forEach((branch) => {
      const descendants = getAllDescendants(branch.id, memberList);

      if (descendants.length <= 6) {
        // Small branch fits comfortably on a single connected tree page
        chapters.push({
          page: pageCounter++,
          title: `فصل ۳: شاخه مشجر ${branch.firstName} ${branch.lastName}`,
          subtitle: `تبارنامه متصل نیای شاخه و کلیه فرزندان و نوادگان`,
          type: 'branch_tree',
          branchMember: branch,
          branchDescendants: descendants,
        });
      } else {
        // Larger branch splits into two connected pages:
        // Part 1: Branch head & senior generations
        chapters.push({
          page: pageCounter++,
          title: `فصل ۳: شاخه مشجر ${branch.firstName} ${branch.lastName} (بخش ۱)`,
          subtitle: `تبارنامه متصل نیای شاخه و فرزندان ارشد`,
          type: 'branch_tree',
          branchMember: branch,
          branchDescendants: descendants,
          branchPart: { current: 1, total: 2 },
        });

        // Part 2: Contemporary descendants & new generations
        chapters.push({
          page: pageCounter++,
          title: `فصل ۳: شاخه مشجر ${branch.firstName} ${branch.lastName} (بخش ۲)`,
          subtitle: `تبارنامه متصل نوادگان معاصر و امتداد تبار امروز`,
          type: 'branch_tree',
          branchMember: branch,
          branchDescendants: descendants,
          branchPart: { current: 2, total: 2 },
        });
      }
    });
  }

  // 9. Other root ancestors or parallel lines (if any exist outside primaryRoot lineage)
  const otherRoots = memberList.filter(
    (m) => (!m.fatherId || !members[m.fatherId]) && primaryRoot && m.id !== primaryRoot.id
  );
  if (otherRoots.length > 0) {
    chapters.push({
      page: pageCounter++,
      title: 'فصل ۴: شاخه‌های هم‌پیمان و سایر نیاکان',
      subtitle: 'تبارنامه مشجر پیوندهای سببی و شاخه‌های هم‌راستا',
      type: 'parallel_roots',
    });
  }

  // 10. Master Interconnected Panoramic Tree (نمای مشجر سراسری متصل)
  chapters.push({
    page: pageCounter++,
    title: 'فصل ۵: شجره‌نامه مشجر سراسری خاندان',
    subtitle: 'نمودار مشجر پیوسته و شبکه جامع اتصال نسل‌ها',
    type: 'master_tree',
  });

  // 11. Demographics & Geographic Atlas
  chapters.push({
    page: pageCounter++,
    title: 'فصل ۶: شناسنامه آماری و وقایع',
    subtitle: 'هرم نسلی، تحلیل جمعیتی و اطلس زیستگاه کاریان',
    type: 'stats',
  });

  // 12. Complete Alphabetical Index of All Members
  chapters.push({
    page: pageCounter++,
    title: 'فصل ۷: نمایه جامع الفبایی اعلام و اشخاص',
    subtitle: 'فهرست الفبایی با ارجاع دقیق به صفحات کتاب',
    type: 'index',
  });

  // 13. Authenticity Covenant & Elders' Signatures
  chapters.push({
    page: pageCounter++,
    title: 'فصل ۸: عهدنامه صله‌رحم و گواهی اصالت',
    subtitle: 'مهر معتمدین کاریان، هیئت تدوین و بارکد استعلام',
    type: 'signatures',
  });

  // 13. Symmetrical Spread Adjustment:
  // If the total number of pages is currently odd, add a traditional illuminated memorial page
  // so that the total page count is always an EVEN number for two-page book spreads!
  if (pageCounter % 2 === 1) {
    chapters.push({
      page: pageCounter++,
      title: 'یادبود جاودان و دعای خیر نیاکان',
      subtitle: 'درود بر روان پاک درگذشتگان و بزرگان شریف خاندان',
      type: 'memorial',
    });
  }

  // 14. Back Cover (پشت جلد پایانی)
  chapters.push({
    page: pageCounter++,
    title: 'پشت جلد پایانی',
    subtitle: 'خاتمه، سخن پایانی و شناسنامه نشر کتاب',
    type: 'back_cover',
  });

  return chapters;
}
