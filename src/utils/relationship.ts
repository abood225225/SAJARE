/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AppLanguage, FamilyMember, Gender } from '../types';
import { toPersianDigits } from './dateHelper';
import {
  getMaskedRelativeLabel,
  isFemaleMemberLocked,
  isGenderPrivacyUnlocked,
  MaskedRelativeRole,
} from './genderPrivacy';
import {
  formatLocalizedDigits,
  getLocalizedMemberFirstLast,
  getLocalizedMemberFullName,
  getLocalizedText,
} from './nameTransliteration';
import { getSpouseRelationStatus } from './spouseStatus';

function getKinshipMemberDisplayName(
  m: FamilyMember | null | undefined,
  members: Record<string, FamilyMember>,
  isUnlocked: boolean,
  role: MaskedRelativeRole = 'lady'
): string {
  if (!m) return 'نامشخص';
  if (isFemaleMemberLocked(m, members, isUnlocked)) {
    return getMaskedRelativeLabel(role, 'fa', true);
  }
  return `${m.firstName} ${m.lastName}`.trim();
}

function getKinshipMemberFirstName(
  m: FamilyMember | null | undefined,
  members: Record<string, FamilyMember>,
  isUnlocked: boolean,
  role: MaskedRelativeRole = 'lady'
): string {
  if (!m) return '';
  if (isFemaleMemberLocked(m, members, isUnlocked)) {
    return getMaskedRelativeLabel(role, 'fa', false);
  }
  return (m.firstName || '').trim();
}

export interface KinshipPathStep {
  memberId: string;
  memberName: string;
  gender: Gender;
  stepLabel: string;
  isCommonAncestor?: boolean;
  isMaternalStep?: boolean;
}

export interface CommonAncestorDetail {
  member: FamilyMember;
  depthFromA: number; // e.g. 1 = پدر/مادر، 2 = پدربزرگ/مادربزرگ
  depthFromB: number;
  labelForA: string; // e.g. "پدربزرگ احمد"
  labelForB: string; // e.g. "پدر سارا"
}

export interface MaternalLineageInfo {
  isMaternal: boolean;
  mother?: FamilyMember;
  motherName?: string;
  father?: FamilyMember;
  fatherName?: string;
  badgeText: string;
  description: string;
}

export function getMemberMaternalLineageInfo(
  memberId: string,
  members: Record<string, FamilyMember>,
  isUnlocked: boolean = isGenderPrivacyUnlocked(),
  lang: AppLanguage = 'fa'
): MaternalLineageInfo {
  const member = members[memberId];
  if (!member) {
    return { isMaternal: false, badgeText: '', description: '' };
  }

  // If member has no mother in tree, cannot be maternal lineage
  if (!member.motherId || !members[member.motherId]) {
    return { isMaternal: false, badgeText: '', description: '' };
  }

  const mother = members[member.motherId];
  const father = member.fatherId ? members[member.fatherId] : undefined;
  const isMotherLocked = isFemaleMemberLocked(mother, members, isUnlocked);
  const resolvedMotherName = isMotherLocked
    ? getMaskedRelativeLabel('mother', lang, true)
    : getLocalizedMemberFullName(mother, lang) || `${mother.firstName} ${mother.lastName}`.trim();

  // Case 1: No father recorded in tree
  if (!father || !father.id) {
    return {
      isMaternal: true,
      mother,
      motherName: resolvedMotherName,
      badgeText: lang === 'en' ? 'Maternal Lineage' : lang === 'ar' ? 'النسب الأمومي' : 'نسب مادری',
      description:
        lang === 'en'
          ? `This member connects to the family tree through their respected mother (${resolvedMotherName}).`
          : lang === 'ar'
          ? `يرتبط هذا العضو بشجرة العائلة عن طريق والدته الكريمة (${resolvedMotherName}).`
          : `پیوند این عضو به شجره‌نامه از جانب مادر گرامی (${resolvedMotherName}) است.`,
    };
  }

  // Check if father is an original member of the family clan (e.g. surname Siddiqi, recorded parents, or root)
  const fatherLastName = String(father.lastName || '').trim();
  const fatherClan = String(father.clan || '').trim();
  const isFatherClanMember = Boolean(
    fatherLastName.includes('صدیقی') ||
    fatherClan.includes('صدیقی') ||
    (father.fatherId && members[father.fatherId]) ||
    (father.motherId && members[father.motherId]) ||
    father.isRoot ||
    father.isFocalRoot
  );

  // If father belongs to the family clan, this is a standard direct/paternal lineage in the tree
  if (isFatherClanMember) {
    return { isMaternal: false, badgeText: '', description: '' };
  }

  // Case 2: Father is from an outside family / in-law without lineage in this clan
  return {
    isMaternal: true,
    mother,
    motherName: resolvedMotherName,
    father,
    fatherName: getKinshipMemberDisplayName(father, members, isUnlocked),
    badgeText: lang === 'en' ? 'Maternal Lineage' : lang === 'ar' ? 'النسب الأمومي' : 'نسب مادری',
    description:
      lang === 'en'
        ? `This member connects to the Siddiqi family tree through their respected mother (${resolvedMotherName}).`
        : lang === 'ar'
        ? `يرتبط هذا العضو بشجرة عائلة الصديقي عن طريق والدته الكريمة (${resolvedMotherName}).`
        : `پیوند این عضو به شجره‌نامه خاندان صدیقی از جانب مادر گرامی (${resolvedMotherName}) است.`,
  };
}

export function checkMaternalLineage(
  member: FamilyMember | null | undefined,
  members: Record<string, FamilyMember>,
  isUnlocked: boolean = isGenderPrivacyUnlocked(),
  lang: AppLanguage = 'fa'
): MaternalLineageInfo {
  if (!member) return { isMaternal: false, badgeText: '', description: '' };
  return getMemberMaternalLineageInfo(member.id, members, isUnlocked, lang);
}

/**
 * Computes each member's generation depth (0-based) strictly along the main ancestral lineage (نسب شیوخ):
 * - Traces from the primary trunk root (0 = عدنان / root ancestor).
 * - Prioritizes paternal lineage when father connects to the Sheikh trunk.
 * - Automatically traces through maternal lineage (نسب مادری) whenever father is outside the tree or unconnected to the Sheikh trunk.
 * - Aligns external in-law spouses (and any relatives linked only through them) to their Sheikh-lineage partner's generation
 *   so step-by-step semantic zoom hides/reveals complete generations without stranding external spouses as orphans.
 */
export function computeSheikhLineageDepthMap(
  members: Record<string, FamilyMember>
): Map<string, number> {
  const depthMap = new Map<string, number>();
  const allMembers = Object.values(members || {});
  if (allMembers.length === 0) return depthMap;

  const childrenMap = new Map<string, string[]>();
  allMembers.forEach((m) => {
    if (!m || !m.id) return;
    if (m.fatherId && members[m.fatherId]) {
      if (!childrenMap.has(m.fatherId)) childrenMap.set(m.fatherId, []);
      childrenMap.get(m.fatherId)!.push(m.id);
    }
    if (m.motherId && members[m.motherId] && m.motherId !== m.fatherId) {
      if (!childrenMap.has(m.motherId)) childrenMap.set(m.motherId, []);
      childrenMap.get(m.motherId)!.push(m.id);
    }
  });

  const roots = allMembers.filter(
    (m) => m && m.id && (!m.fatherId || !members[m.fatherId]) && (!m.motherId || !members[m.motherId])
  );

  const getRootStats = (rootId: string): { maxH: number; size: number } => {
    const dist = new Map<string, number>([[rootId, 0]]);
    const queue: string[] = [rootId];
    let maxH = 0;
    let idx = 0;
    while (idx < queue.length) {
      const curId = queue[idx++];
      const curD = dist.get(curId) ?? 0;
      if (curD > maxH) maxH = curD;
      const kids = childrenMap.get(curId) || [];
      for (let i = 0; i < kids.length; i++) {
        const kId = kids[i];
        if (!dist.has(kId)) {
          dist.set(kId, curD + 1);
          queue.push(kId);
        }
      }
    }
    return { maxH, size: dist.size };
  };

  let trunkRoot: FamilyMember | undefined;
  if (roots.length > 0) {
    const ranked = roots
      .map((r) => ({ root: r, stat: getRootStats(r.id) }))
      .sort((a, b) => {
        if (b.stat.maxH !== a.stat.maxH) return b.stat.maxH - a.stat.maxH;
        return b.stat.size - a.stat.size;
      });
    const explicitRoot = ranked.find((item) => item.root.isRoot && item.stat.maxH > 0);
    trunkRoot = explicitRoot ? explicitRoot.root : ranked[0].root;
  } else {
    trunkRoot = allMembers[0];
  }

  if (!trunkRoot) return depthMap;

  const sheikhMemo = new Map<string, number | null>();
  const computeDepth = (id: string, stack = new Set<string>()): number | null => {
    if (sheikhMemo.has(id)) return sheikhMemo.get(id)!;
    if (!id || !members[id]) return null;
    if (id === trunkRoot!.id) {
      sheikhMemo.set(id, 0);
      return 0;
    }
    if (stack.has(id)) return null;

    const m = members[id];
    stack.add(id);

    let resolved: number | null = null;
    // 1. Paternal Sheikh lineage (when father traces back to the Sheikh trunk)
    if (m.fatherId && members[m.fatherId]) {
      const fatherD = computeDepth(m.fatherId, stack);
      if (fatherD !== null) {
        resolved = fatherD + 1;
      }
    }
    // 2. Maternal Sheikh lineage fallback (when father is outside the tree / not in Sheikh lineage)
    if (resolved === null && m.motherId && members[m.motherId]) {
      const motherD = computeDepth(m.motherId, stack);
      if (motherD !== null) {
        resolved = motherD + 1;
      }
    }

    stack.delete(id);
    sheikhMemo.set(id, resolved);
    return resolved;
  };

  allMembers.forEach((m) => {
    if (!m || !m.id) return;
    const d = computeDepth(m.id);
    if (d !== null) {
      depthMap.set(m.id, d);
    }
  });

  // 3. Propagate generation depth to external in-law spouses (and any relatives linked solely through them)
  let changed = true;
  let guard = 0;
  while (changed && guard < 20) {
    changed = false;
    guard++;
    allMembers.forEach((m) => {
      if (!m || !m.id || depthMap.has(m.id)) return;

      const sIds = (m.spouseIds && m.spouseIds.length > 0)
        ? m.spouseIds
        : (m.spouseId ? [m.spouseId] : []);
      const partnerDepths = sIds
        .map((sid) => depthMap.get(sid))
        .filter((d): d is number => d !== undefined);
      if (partnerDepths.length > 0) {
        depthMap.set(m.id, Math.min(...partnerDepths));
        changed = true;
        return;
      }

      const kids = childrenMap.get(m.id) || [];
      const childDepths = kids
        .map((cid) => depthMap.get(cid))
        .filter((d): d is number => d !== undefined);
      if (childDepths.length > 0) {
        depthMap.set(m.id, Math.max(0, Math.min(...childDepths) - 1));
        changed = true;
        return;
      }

      const pDepths: number[] = [];
      if (m.fatherId && depthMap.has(m.fatherId)) pDepths.push(depthMap.get(m.fatherId)!);
      if (m.motherId && depthMap.has(m.motherId)) pDepths.push(depthMap.get(m.motherId)!);
      if (pDepths.length > 0) {
        depthMap.set(m.id, Math.min(...pDepths) + 1);
        changed = true;
      }
    });
  }

  return depthMap;
}

export interface KinshipBranchPath {
  lineageType: 'paternal' | 'maternal' | 'common';
  lineageLabel: string;
  relationshipTitle: string;
  commonAncestor: FamilyMember;
  pathToAncestorA: KinshipPathStep[];
  pathToAncestorB: KinshipPathStep[];
  depthFromA: number;
  depthFromB: number;
  isPurePatrilineal?: boolean;
}

export interface KinshipAnalysisResult {
  relationshipTitle: string;
  degree: number;
  path: KinshipPathStep[];
  pathToAncestorA?: KinshipPathStep[];
  pathToAncestorB?: KinshipPathStep[];
  commonAncestor: FamilyMember | null;
  commonAncestors: CommonAncestorDetail[];
  category: 'خود شخص' | 'نسبت مستقیم' | 'سببی (از ازدواج)' | 'خویشاوندی نزدیک' | 'خویشاوندی دور' | 'نامشخص';
  explanation: string;
  isMaternalLineage?: boolean;
  maternalPersonName?: string;
  maternalMotherName?: string;
  maternalLineageNote?: string;
  // Support for both maternal and paternal lineage paths
  branches?: KinshipBranchPath[];
  paternalBranch?: KinshipBranchPath;
  maternalBranch?: KinshipBranchPath;
  hasBothLineages?: boolean;
  primaryLineageType?: 'paternal' | 'maternal' | 'both' | 'direct' | 'none';
}

/**
 * Traverses upwards through ancestral generations.
 * startingParent:
 *  - 'father': The very first step MUST be father (paternal lineage).
 *  - 'mother': The very first step MUST be mother (maternal lineage).
 *  - 'any': Either father or mother can be the starting parent.
 * strictFathersOnly:
 *  - If true, EVERY subsequent step after the first must also strictly follow fathers only (عصبات پدری).
 */
export function findLineagePath(
  startId: string,
  ancestorId: string,
  members: Record<string, FamilyMember>,
  startingParent: 'father' | 'mother' | 'any' = 'any',
  strictFathersOnly = false,
  isUnlocked: boolean = isGenderPrivacyUnlocked()
): KinshipPathStep[] | null {
  if (!members[startId] || !members[ancestorId]) return null;

  if (startId === ancestorId) {
    const m = members[startId];
    return [
      {
        memberId: startId,
        memberName: getKinshipMemberDisplayName(m, members, isUnlocked),
        gender: m.gender,
        stepLabel: 'خود شخص',
        isCommonAncestor: true,
      },
    ];
  }

  const startMember = members[startId];
  if (!startMember) return null;

  // When tracing paternal lineage, always prefer pure agnatic fathers-only lineage if one exists
  if (startingParent === 'father' && !strictFathersOnly) {
    const purePaternal = findLineagePath(startId, ancestorId, members, 'father', true, isUnlocked);
    if (purePaternal) return purePaternal;
  }

  type QueueItem = {
    id: string;
    chain: { id: string; relationToPrev: string; isPaternal: boolean }[];
  };

  const queue: QueueItem[] = [];
  const visited = new Set<string>([startId]);

  if (startingParent === 'father') {
    if (!startMember.fatherId || !members[startMember.fatherId]) return null;
    visited.add(startMember.fatherId);
    queue.push({
      id: startMember.fatherId,
      chain: [
        { id: startId, relationToPrev: 'شروع', isPaternal: true },
        { id: startMember.fatherId, relationToPrev: 'پدر', isPaternal: true },
      ],
    });
  } else if (startingParent === 'mother') {
    if (!startMember.motherId || !members[startMember.motherId]) return null;
    visited.add(startMember.motherId);
    queue.push({
      id: startMember.motherId,
      chain: [
        { id: startId, relationToPrev: 'شروع', isPaternal: false },
        { id: startMember.motherId, relationToPrev: 'مادر', isPaternal: false },
      ],
    });
  } else {
    // any: prioritize father first
    if (startMember.fatherId && members[startMember.fatherId]) {
      visited.add(startMember.fatherId);
      queue.push({
        id: startMember.fatherId,
        chain: [
          { id: startId, relationToPrev: 'شروع', isPaternal: true },
          { id: startMember.fatherId, relationToPrev: 'پدر', isPaternal: true },
        ],
      });
    }
    if (startMember.motherId && members[startMember.motherId]) {
      visited.add(startMember.motherId);
      queue.push({
        id: startMember.motherId,
        chain: [
          { id: startId, relationToPrev: 'شروع', isPaternal: false },
          { id: startMember.motherId, relationToPrev: 'مادر', isPaternal: false },
        ],
      });
    }
  }

  let foundChain: { id: string; relationToPrev: string; isPaternal: boolean }[] | null = null;

  while (queue.length > 0) {
    const { id: currId, chain } = queue.shift()!;
    if (currId === ancestorId) {
      foundChain = chain;
      break;
    }

    const curr = members[currId];
    if (!curr) continue;

    if (strictFathersOnly) {
      if (curr.fatherId && members[curr.fatherId] && !visited.has(curr.fatherId)) {
        visited.add(curr.fatherId);
        queue.push({
          id: curr.fatherId,
          chain: [...chain, { id: curr.fatherId, relationToPrev: 'پدر', isPaternal: true }],
        });
      }
    } else {
      // Prioritize father in queue over mother for paternal preference
      if (curr.fatherId && members[curr.fatherId] && !visited.has(curr.fatherId)) {
        visited.add(curr.fatherId);
        queue.push({
          id: curr.fatherId,
          chain: [...chain, { id: curr.fatherId, relationToPrev: 'پدر', isPaternal: true }],
        });
      }
      if (curr.motherId && members[curr.motherId] && !visited.has(curr.motherId)) {
        visited.add(curr.motherId);
        queue.push({
          id: curr.motherId,
          chain: [...chain, { id: curr.motherId, relationToPrev: 'مادر', isPaternal: false }],
        });
      }
    }
  }

  if (!foundChain) return null;

  return foundChain.map((step, idx) => {
    const m = members[step.id];
    const isTarget = step.id === ancestorId;
    let label = step.relationToPrev;

    if (idx === 0) {
      label = 'شروع';
    } else if (isTarget) {
      label = 'جد مشترک';
    } else {
      if (idx === 1) {
        label = step.relationToPrev;
      } else if (idx === 2) {
        label = step.relationToPrev === 'مادر' ? 'مادربزرگ' : 'پدربزرگ';
      } else if (idx === 3) {
        label = step.relationToPrev === 'مادر' ? 'مادرجد' : 'پدرجد';
      } else {
        label = `جد نسل ${idx}ام`;
      }
    }

    return {
      memberId: step.id,
      memberName: m
        ? getKinshipMemberDisplayName(
            m,
            members,
            isUnlocked,
            idx === 1 && step.relationToPrev === 'مادر'
              ? 'mother'
              : idx === 2 && step.relationToPrev === 'مادر'
              ? 'grandmother'
              : 'lady'
          )
        : 'نامشخص',
      gender: m ? m.gender : 'male',
      stepLabel: label,
      isCommonAncestor: isTarget,
      isMaternalStep: !step.isPaternal,
    };
  });
}

export function findAncestorChain(
  startId: string,
  ancestorId: string,
  members: Record<string, FamilyMember>,
  preferLineage?: 'paternal' | 'maternal',
  isUnlocked: boolean = isGenderPrivacyUnlocked()
): KinshipPathStep[] {
  const startingParent = preferLineage === 'paternal' ? 'father' : preferLineage === 'maternal' ? 'mother' : 'any';
  const path = findLineagePath(startId, ancestorId, members, startingParent, false, isUnlocked);
  if (path) return path;
  return findLineagePath(startId, ancestorId, members, 'any', false, isUnlocked) || [];
}

export function getAncestorRelationLabel(depth: number, gender: Gender): string {
  if (depth === 0) return 'خود شخص';
  if (depth === 1) return gender === 'female' ? 'مادر' : 'پدر';
  if (depth === 2) return gender === 'female' ? 'مادربزرگ' : 'پدربزرگ';
  if (depth === 3) return gender === 'female' ? 'مادرجد (مادربزرگِ والدین)' : 'پدرجد (پدربزرگِ والدین)';
  if (depth === 4) return gender === 'female' ? 'جد بزرگ مادری (نسل ۴)' : 'جد بزرگ پدری (نسل ۴)';
  return `جد نسل ${depth}ام`;
}

/**
 * Calculates Persian relationship title for member B relative to member A along a specific ancestor branch.
 */
export function describeBranchRelationshipTitle(
  fromMember: FamilyMember,
  toMember: FamilyMember,
  pathA: KinshipPathStep[],
  pathB: KinshipPathStep[],
  lineageType: 'paternal' | 'maternal' | 'common'
): string {
  const depthA = pathA.length - 1;
  const depthB = pathB.length - 1;
  const genderB = toMember.gender;
  const commonAncestor = pathA[pathA.length - 1];

  if (depthA === 0 && depthB === 0) return 'خود شخص';

  // 1. toMember is direct descendant of fromMember (depthA === 0)
  if (depthA === 0) {
    const side = lineageType === 'paternal' ? ' (پدری)' : lineageType === 'maternal' ? ' (مادری)' : '';
    if (depthB === 1) return (genderB === 'female' ? 'دختر' : 'پسر') + side;
    if (depthB === 2) return (genderB === 'female' ? 'نوه (دختر)' : 'نوه (پسر)') + side;
    if (depthB === 3) return (genderB === 'female' ? 'نتیجه (دختر)' : 'نتیجه (پسر)') + side;
    if (depthB === 4) return (genderB === 'female' ? 'نبیره (دختر)' : 'نبیره (پسر)') + side;
    if (depthB === 5) return (genderB === 'female' ? 'ندیده (دختر)' : 'ندیده (پسر)') + side;
    return `نواده نسلی (${genderB === 'female' ? 'دختر' : 'پسر'}) (نسل ${toPersianDigits(String(depthB))}ام)${side}`;
  }

  // 2. toMember is direct ancestor of fromMember (depthB === 0)
  if (depthB === 0) {
    const side = lineageType === 'paternal' ? ' (پدری)' : ' (مادری)';
    if (depthA === 1) return (genderB === 'female' ? 'مادر' : 'پدر') + side;
    if (depthA === 2) return (genderB === 'female' ? 'مادربزرگ' : 'پدربزرگ') + side;
    if (depthA === 3) return (genderB === 'female' ? 'مادرجد' : 'پدرجد') + side;
    if (depthA === 4) return (genderB === 'female' ? 'جد بزرگ (مادری)' : 'جد بزرگ (پدری)');
    return `جد نسل ${toPersianDigits(String(depthA))}ام${side}`;
  }

  // 3. depthA === 1: CA is parent of fromMember (A). toMember (B) is sibling or descendant of sibling
  if (depthA === 1) {
    const siblingOfA = pathB[depthB - 1]; // child of CA
    const isSister = siblingOfA?.gender === 'female';
    const side = lineageType === 'paternal' ? ' (پدری)' : ' (مادری)';

    if (depthB === 1) {
      return (isSister ? 'خواهر' : 'برادر') + side;
    }
    if (depthB === 2) {
      // Child of sibling (برادرزاده / خواهرزاده)
      const base = isSister ? 'خواهرزاده' : 'برادرزاده';
      return `${base} (${genderB === 'female' ? 'دختر' : 'پسر'})${side}`;
    }
    if (depthB === 3) {
      // Grandchild of sibling (نوه برادر / نوه خواهر)
      const childPrefix = genderB === 'female' ? 'دخترِ ' : 'پسرِ ';
      const parentTitle = isSister ? 'خواهرزاده' : 'برادرزاده';
      return `${childPrefix}${parentTitle} (نوه ${isSister ? 'خواهر' : 'برادر'})${side}`;
    }
    if (depthB === 4) {
      return `نتیجه ${isSister ? 'خواهر' : 'برادر'} (${genderB === 'female' ? 'دختر' : 'پسر'})${side}`;
    }
    return `نواده ${isSister ? 'خواهر' : 'برادر'} (نسل ${toPersianDigits(String(depthB - 1))}ام)${side}`;
  }

  // 4. depthA === 2: CA is grandparent of fromMember (A). Sibling of A's parent is uncle/aunt
  if (depthA === 2) {
    const parentOfA = pathA[1];
    const isParentFather = parentOfA?.gender === 'male';
    const uncleAuntStep = pathB[depthB - 1]; // sibling of parentOfA
    const isUncleMale = uncleAuntStep?.gender === 'male';

    // Base uncle/aunt term:
    // If parent is father: brother is عمو, sister is عمه
    // If parent is mother: brother is دایی, sister is خاله
    const uncleAuntName = isParentFather
      ? (isUncleMale ? 'عمو' : 'عمه')
      : (isUncleMale ? 'دایی' : 'خاله');
    const side = isParentFather ? ' (پدری)' : ' (مادری)';

    if (depthB === 1) {
      return uncleAuntName + side;
    }

    if (depthB === 2) {
      // First cousins: پسرعمو، دخترعمو، پسردایی، دختردایی، پسرخاله، دخترخاله، پسرعمه، دخترعمه
      const cousinName = (genderB === 'female' ? `دختر${uncleAuntName}` : `پسر${uncleAuntName}`);
      return cousinName + side;
    }

    if (depthB === 3) {
      // Grandchild of uncle/aunt -> Child of first cousin!
      // This is "پسر پسر دایی" / "پسر پسردایی" / "دختر پسردایی" / "پسر پسرعمو"
      const cousinStep = pathB[1];
      const isCousinFemale = cousinStep?.gender === 'female';
      const cousinBase = isCousinFemale ? `دختر${uncleAuntName}` : `پسر${uncleAuntName}`;
      const childPrefix = genderB === 'female' ? 'دخترِ ' : 'پسرِ ';
      return `${childPrefix}${cousinBase} (نوه ${uncleAuntName})${side}`;
    }

    if (depthB === 4) {
      // Great-grandchild of uncle/aunt (e.g. پسرِ پسرِ پسردایی)
      const cousinStep = pathB[2];
      const cousinChildStep = pathB[1];
      const isCousinFemale = cousinStep?.gender === 'female';
      const cousinBase = isCousinFemale ? `دختر${uncleAuntName}` : `پسر${uncleAuntName}`;
      const gen2Prefix = cousinChildStep?.gender === 'female' ? 'دخترِ ' : 'پسرِ ';
      const childPrefix = genderB === 'female' ? 'دخترِ ' : 'پسرِ ';
      return `${childPrefix}${gen2Prefix}${cousinBase} (نتیجه ${uncleAuntName})${side}`;
    }

    return `نواده ${uncleAuntName} (نسل ${toPersianDigits(String(depthB - 1))}ام)${side}`;
  }

  // 5. depthA === 3: CA is great-grandparent of fromMember (A)
  if (depthA === 3) {
    const parentOfA = pathA[1];
    const grandparentOfA = pathA[2];
    const isParentFather = parentOfA?.gender === 'male';
    const isGrandparentMale = grandparentOfA?.gender === 'male';
    const greatUncleStep = pathB[depthB - 1];
    const isGreatUncleMale = greatUncleStep?.gender === 'male';

    let greatUncleName = '';
    if (isParentFather) {
      if (isGrandparentMale) {
        greatUncleName = isGreatUncleMale ? 'عموی پدر' : 'عمهٔ پدر';
      } else {
        greatUncleName = isGreatUncleMale ? 'داییِ پدر' : 'خالهٔ پدر';
      }
    } else {
      if (isGrandparentMale) {
        greatUncleName = isGreatUncleMale ? 'عموی مادر' : 'عمهٔ مادر';
      } else {
        greatUncleName = isGreatUncleMale ? 'داییِ مادر' : 'خالهٔ مادر';
      }
    }
    const side = isParentFather ? ' (پدری)' : ' (مادری)';

    if (depthB === 1) {
      return greatUncleName + side;
    }

    if (depthB === 2) {
      // Child of great-uncle/aunt
      const prefix = genderB === 'female' ? 'دخترِ ' : 'پسرِ ';
      return `${prefix}${greatUncleName}${side}`;
    }

    if (depthB === 3) {
      // Second cousins
      const cousinStep = pathB[1];
      const cousinPrefix = cousinStep?.gender === 'female' ? 'دخترِ ' : 'پسرِ ';
      const childPrefix = genderB === 'female' ? 'دخترِ ' : 'پسرِ ';
      return `${childPrefix}${cousinPrefix}${greatUncleName}${side}`;
    }

    if (depthB === 4) {
      return `نوهٔ ${greatUncleName} (${genderB === 'female' ? 'دختر' : 'پسر'})${side}`;
    }

    return `نوادهٔ ${greatUncleName}${side}`;
  }

  // 6. depthA >= 4: Higher generation ancestors
  const ancestorLevel = depthA - 1;
  const ancestorGenText = getAncestorRelationLabel(ancestorLevel, pathA[ancestorLevel - 1]?.gender || 'male');
  const greatUncleStep = pathB[depthB - 1];
  const isUncleMale = greatUncleStep?.gender === 'male';
  const uncleWord = isUncleMale ? 'عمو/داییِ' : 'عمه/خالهٔ';
  const side = lineageType === 'paternal' ? ' (پدری)' : ' (مادری)';

  if (depthB === 1) {
    return `${uncleWord} ${ancestorGenText}${side}`;
  }
  if (depthB === 2) {
    return `${genderB === 'female' ? 'دخترِ' : 'پسرِ'} ${uncleWord} ${ancestorGenText}${side}`;
  }

  const caName = commonAncestor?.memberName ? commonAncestor.memberName.replace('جد مشترک', '').trim() : '';
  return `خویشاوند هم‌تبار (${genderB === 'female' ? 'بانو' : 'آقا'})${caName ? ` از نسل ${caName}` : ''}${side}`;
}

export function calculateKinship(
  fromId: string,
  toId: string,
  members: Record<string, FamilyMember>,
  skipAffinal = false,
  isUnlocked: boolean = isGenderPrivacyUnlocked()
): KinshipAnalysisResult {
  const memberA = members[fromId];
  const memberB = members[toId];
  const nameOf = (m: FamilyMember, role: MaskedRelativeRole = 'lady') =>
    getKinshipMemberDisplayName(m, members, isUnlocked, role);

  if (!memberA || !memberB) {
    return {
      relationshipTitle: 'عضو یافت نشد',
      degree: 0,
      path: [],
      commonAncestor: null,
      commonAncestors: [],
      category: 'نامشخص',
      explanation: 'اطلاعات حداقل یکی از دو عضو در سامانه یافت نشد.',
    };
  }

  if (fromId === toId) {
    return {
      relationshipTitle: 'خود شخص',
      degree: 0,
      path: [{ memberId: fromId, memberName: nameOf(memberA), gender: memberA.gender, stepLabel: 'مبدأ', isCommonAncestor: true }],
      commonAncestor: memberA,
      commonAncestors: [{
        member: memberA,
        depthFromA: 0,
        depthFromB: 0,
        labelForA: 'خود شخص',
        labelForB: 'خود شخص',
      }],
      category: 'خود شخص',
      explanation: 'دو عضو انتخاب‌شده یکسان هستند.',
    };
  }

  // 1. Check direct relationships: Spouses, Direct Parents/Children, Siblings
  const aSpouseIds = [
    ...(memberA.spouseIds || []),
    ...(memberA.spouseId ? [memberA.spouseId] : []),
  ];
  const bSpouseIds = [
    ...(memberB.spouseIds || []),
    ...(memberB.spouseId ? [memberB.spouseId] : []),
  ];
  const isSpouse = aSpouseIds.includes(toId) || bSpouseIds.includes(fromId);

  // Siblings
  const shareFather = Boolean(memberA.fatherId && memberA.fatherId === memberB.fatherId);
  const shareMother = Boolean(memberA.motherId && memberA.motherId === memberB.motherId);

  interface AncestorRoute {
    depth: number;
    isPurePatrilineal: boolean;
    path: KinshipPathStep[];
  }

  // Collect all ancestors reachable via father
  const getPaternalAncestors = (id: string): Map<string, AncestorRoute> => {
    const map = new Map<string, AncestorRoute>();
    const startM = members[id];
    if (!startM || !startM.fatherId || !members[startM.fatherId]) return map;

    // First: Pure agnatic father-only line (عصبات پدری)
    let currId: string | undefined = startM.fatherId;
    let depth = 1;
    const pureVisited = new Set<string>([id]);
    while (currId && members[currId] && !pureVisited.has(currId)) {
      pureVisited.add(currId);
      const path = findLineagePath(id, currId, members, 'father', true, isUnlocked);
      if (path) {
        map.set(currId, { depth, isPurePatrilineal: true, path });
      }
      currId = members[currId]?.fatherId;
      depth++;
    }

    // Second: General BFS starting strictly from fatherId
    type QItem = { id: string; depth: number };
    const queue: QItem[] = [{ id: startM.fatherId, depth: 1 }];
    const visited = new Set<string>([id, startM.fatherId]);

    while (queue.length > 0) {
      const { id: curr, depth: d } = queue.shift()!;
      if (!map.has(curr)) {
        const path = findLineagePath(id, curr, members, 'father', false, isUnlocked);
        if (path) {
          map.set(curr, { depth: d, isPurePatrilineal: false, path });
        }
      }
      const m = members[curr];
      if (m) {
        if (m.fatherId && members[m.fatherId] && !visited.has(m.fatherId)) {
          visited.add(m.fatherId);
          queue.push({ id: m.fatherId, depth: d + 1 });
        }
        if (m.motherId && members[m.motherId] && !visited.has(m.motherId)) {
          visited.add(m.motherId);
          queue.push({ id: m.motherId, depth: d + 1 });
        }
      }
    }
    return map;
  };

  // Collect all ancestors reachable via mother
  const getMaternalAncestors = (id: string): Map<string, AncestorRoute> => {
    const map = new Map<string, AncestorRoute>();
    const startM = members[id];
    if (!startM || !startM.motherId || !members[startM.motherId]) return map;

    type QItem = { id: string; depth: number };
    const queue: QItem[] = [{ id: startM.motherId, depth: 1 }];
    const visited = new Set<string>([id, startM.motherId]);

    while (queue.length > 0) {
      const { id: curr, depth: d } = queue.shift()!;
      if (!map.has(curr)) {
        const path = findLineagePath(id, curr, members, 'mother', false, isUnlocked);
        if (path) {
          map.set(curr, { depth: d, isPurePatrilineal: false, path });
        }
      }
      const m = members[curr];
      if (m) {
        if (m.fatherId && members[m.fatherId] && !visited.has(m.fatherId)) {
          visited.add(m.fatherId);
          queue.push({ id: m.fatherId, depth: d + 1 });
        }
        if (m.motherId && members[m.motherId] && !visited.has(m.motherId)) {
          visited.add(m.motherId);
          queue.push({ id: m.motherId, depth: d + 1 });
        }
      }
    }
    return map;
  };

  const pAncestorsA = getPaternalAncestors(fromId);
  const pAncestorsB = getPaternalAncestors(toId);
  const mAncestorsA = getMaternalAncestors(fromId);
  const mAncestorsB = getMaternalAncestors(toId);

  // 2. Discover Paternal Lineage (نسب پدری - اصل بر این است هر چند که دور باشد)
  type CandidateBranch = {
    tier: number; // 1: Pure Patrilineal, 2: Mutual Father, 3: A-Father / B-Mother, 4: Direct
    commonAncestor: FamilyMember;
    depthA: number;
    depthB: number;
    pathA: KinshipPathStep[];
    pathB: KinshipPathStep[];
    isPurePatrilineal: boolean;
    lineageLabel: string;
    relationshipTitle: string;
  };

  const paternalCandidates: CandidateBranch[] = [];
  const maternalCandidates: CandidateBranch[] = [];

  // A. Direct: A is father of B or B is father of A
  if (memberB.fatherId === fromId) {
    const pathB = findLineagePath(toId, fromId, members, 'father', true, isUnlocked) || [
      { memberId: toId, memberName: nameOf(memberB), gender: memberB.gender, stepLabel: 'شروع' },
      { memberId: fromId, memberName: nameOf(memberA), gender: memberA.gender, stepLabel: 'پدر', isCommonAncestor: true },
    ];
    paternalCandidates.push({
      tier: 1,
      commonAncestor: memberA,
      depthA: 0,
      depthB: 1,
      pathA: [{ memberId: fromId, memberName: nameOf(memberA), gender: memberA.gender, stepLabel: 'خود شخص', isCommonAncestor: true }],
      pathB,
      isPurePatrilineal: true,
      lineageLabel: `پدر و ${memberB.gender === 'female' ? 'دختر' : 'پسر'} (نسب مستقیم پدری)`,
      relationshipTitle: memberB.gender === 'female' ? 'دختر' : 'پسر',
    });
  }

  if (memberA.fatherId === toId) {
    const pathA = findLineagePath(fromId, toId, members, 'father', true, isUnlocked) || [
      { memberId: fromId, memberName: nameOf(memberA), gender: memberA.gender, stepLabel: 'شروع' },
      { memberId: toId, memberName: nameOf(memberB), gender: memberB.gender, stepLabel: 'پدر', isCommonAncestor: true },
    ];
    paternalCandidates.push({
      tier: 1,
      commonAncestor: memberB,
      depthA: 1,
      depthB: 0,
      pathA,
      pathB: [{ memberId: toId, memberName: nameOf(memberB), gender: memberB.gender, stepLabel: 'خود شخص', isCommonAncestor: true }],
      isPurePatrilineal: true,
      lineageLabel: `پدر (نسب مستقیم پدری)`,
      relationshipTitle: 'پدر',
    });
  }

  // B. Direct paternal ancestors/descendants further up
  if (pAncestorsA.has(toId)) {
    const rA = pAncestorsA.get(toId)!;
    paternalCandidates.push({
      tier: rA.isPurePatrilineal ? 1 : 2,
      commonAncestor: memberB,
      depthA: rA.depth,
      depthB: 0,
      pathA: rA.path,
      pathB: [{ memberId: toId, memberName: nameOf(memberB), gender: memberB.gender, stepLabel: 'خود شخص', isCommonAncestor: true }],
      isPurePatrilineal: rA.isPurePatrilineal,
      lineageLabel: `جد پدری (${getAncestorRelationLabel(rA.depth, memberB.gender)})`,
      relationshipTitle: getAncestorRelationLabel(rA.depth, memberB.gender),
    });
  }

  if (pAncestorsB.has(fromId)) {
    const rB = pAncestorsB.get(fromId)!;
    const descTitle = describeBranchRelationshipTitle(
      memberA,
      memberB,
      [{ memberId: fromId, memberName: nameOf(memberA), gender: memberA.gender, stepLabel: 'خود شخص', isCommonAncestor: true }],
      rB.path,
      'paternal'
    );
    paternalCandidates.push({
      tier: rB.isPurePatrilineal ? 1 : 2,
      commonAncestor: memberA,
      depthA: 0,
      depthB: rB.depth,
      pathA: [{ memberId: fromId, memberName: nameOf(memberA), gender: memberA.gender, stepLabel: 'خود شخص', isCommonAncestor: true }],
      pathB: rB.path,
      isPurePatrilineal: rB.isPurePatrilineal,
      lineageLabel: `نواده پدری (${descTitle})`,
      relationshipTitle: descTitle,
    });
  }

  // C. Shared father (siblings)
  if (shareFather && memberA.fatherId && members[memberA.fatherId]) {
    const fMember = members[memberA.fatherId];
    const pathA = findLineagePath(fromId, fMember.id, members, 'father', true, isUnlocked) || [];
    const pathB = findLineagePath(toId, fMember.id, members, 'father', true, isUnlocked) || [];
    paternalCandidates.push({
      tier: 1,
      commonAncestor: fMember,
      depthA: 1,
      depthB: 1,
      pathA,
      pathB,
      isPurePatrilineal: true,
      lineageLabel: `نسب پدری (پدر مشترک: ${nameOf(fMember)})`,
      relationshipTitle: memberB.gender === 'female' ? 'خواهر' : 'برادر',
    });
  }

  // D. Common Ancestor: A(father) & B(father)
  pAncestorsA.forEach((rA, ancId) => {
    if (pAncestorsB.has(ancId)) {
      const rB = pAncestorsB.get(ancId)!;
      const ancMember = members[ancId];
      if (!ancMember) return;
      const isPure = rA.isPurePatrilineal && rB.isPurePatrilineal && ancMember.gender === 'male';
      if (isPure) {
        const titleP = describeBranchRelationshipTitle(memberA, memberB, rA.path, rB.path, 'paternal');
        paternalCandidates.push({
          tier: 1,
          commonAncestor: ancMember,
          depthA: rA.depth,
          depthB: rB.depth,
          pathA: rA.path,
          pathB: rB.path,
          isPurePatrilineal: true,
          lineageLabel: `نسب پدری (جد مشترک: ${nameOf(ancMember)})`,
          relationshipTitle: titleP,
        });
      } else {
        // A woman was in the ancestry -> Classified as maternal
        const titleM = describeBranchRelationshipTitle(memberA, memberB, rA.path, rB.path, 'maternal');
        maternalCandidates.push({
          tier: 1,
          commonAncestor: ancMember,
          depthA: rA.depth,
          depthB: rB.depth,
          pathA: rA.path,
          pathB: rB.path,
          isPurePatrilineal: false,
          lineageLabel: `نسب مادری (جد مشترک: ${nameOf(ancMember)})`,
          relationshipTitle: titleM,
        });
      }
    }
  });

  // E. Common Ancestor: A(father) & B(mother) -> Woman in B's ancestry -> Maternal
  pAncestorsA.forEach((rA, ancId) => {
    if (mAncestorsB.has(ancId)) {
      const rB = mAncestorsB.get(ancId)!;
      const ancMember = members[ancId];
      if (!ancMember) return;
      const titleM = describeBranchRelationshipTitle(memberA, memberB, rA.path, rB.path, 'maternal');
      maternalCandidates.push({
        tier: 2,
        commonAncestor: ancMember,
        depthA: rA.depth,
        depthB: rB.depth,
        pathA: rA.path,
        pathB: rB.path,
        isPurePatrilineal: false,
        lineageLabel: `نسب مادری (جد مشترک: ${nameOf(ancMember)})`,
        relationshipTitle: titleM,
      });
    }
  });

  // Sort paternal candidates: shortest distance of person to common ancestor first (نه مجموع دو طرف)
  paternalCandidates.sort((x, y) => {
    if (x.tier !== y.tier) return x.tier - y.tier;
    if (x.depthA !== y.depthA) return x.depthA - y.depthA;
    return x.depthB - y.depthB;
  });

  let paternalBranch: KinshipBranchPath | undefined = undefined;
  if (paternalCandidates.length > 0) {
    const bestP = paternalCandidates[0];
    paternalBranch = {
      lineageType: 'paternal',
      lineageLabel: bestP.lineageLabel,
      relationshipTitle: bestP.relationshipTitle,
      commonAncestor: bestP.commonAncestor,
      pathToAncestorA: bestP.pathA,
      pathToAncestorB: bestP.pathB,
      depthFromA: bestP.depthA,
      depthFromB: bestP.depthB,
      isPurePatrilineal: true,
    };
  }

  // 3. Discover Maternal Lineage (نسب مادری - گزینه بعدی در صورت نبود پیوند پدری یا پیوند دوگانه)
  // (maternalCandidates is declared above and already populated with any maternal links from step 2)

  // A. Direct: A is mother of B or B is mother of A
  if (memberB.motherId === fromId) {
    const pathB = findLineagePath(toId, fromId, members, 'mother', false, isUnlocked) || [
      { memberId: toId, memberName: nameOf(memberB), gender: memberB.gender, stepLabel: 'شروع' },
      { memberId: fromId, memberName: nameOf(memberA, 'mother'), gender: memberA.gender, stepLabel: 'مادر', isCommonAncestor: true },
    ];
    maternalCandidates.push({
      tier: 1,
      commonAncestor: memberA,
      depthA: 0,
      depthB: 1,
      pathA: [{ memberId: fromId, memberName: nameOf(memberA, 'mother'), gender: memberA.gender, stepLabel: 'خود شخص', isCommonAncestor: true }],
      pathB,
      isPurePatrilineal: false,
      lineageLabel: `مادر و ${memberB.gender === 'female' ? 'دختر' : 'پسر'} (نسب مستقیم مادری)`,
      relationshipTitle: memberB.gender === 'female' ? 'دختر' : 'پسر',
    });
  }

  if (memberA.motherId === toId) {
    const pathA = findLineagePath(fromId, toId, members, 'mother', false, isUnlocked) || [
      { memberId: fromId, memberName: nameOf(memberA), gender: memberA.gender, stepLabel: 'شروع' },
      { memberId: toId, memberName: nameOf(memberB, 'mother'), gender: memberB.gender, stepLabel: 'مادر', isCommonAncestor: true },
    ];
    maternalCandidates.push({
      tier: 1,
      commonAncestor: memberB,
      depthA: 1,
      depthB: 0,
      pathA,
      pathB: [{ memberId: toId, memberName: nameOf(memberB, 'mother'), gender: memberB.gender, stepLabel: 'خود شخص', isCommonAncestor: true }],
      isPurePatrilineal: false,
      lineageLabel: `مادر (نسب مستقیم مادری)`,
      relationshipTitle: 'مادر',
    });
  }

  // B. Direct maternal ancestors/descendants further up
  if (mAncestorsA.has(toId)) {
    const rA = mAncestorsA.get(toId)!;
    maternalCandidates.push({
      tier: 1,
      commonAncestor: memberB,
      depthA: rA.depth,
      depthB: 0,
      pathA: rA.path,
      pathB: [{ memberId: toId, memberName: nameOf(memberB), gender: memberB.gender, stepLabel: 'خود شخص', isCommonAncestor: true }],
      isPurePatrilineal: false,
      lineageLabel: `جد مادری (${getAncestorRelationLabel(rA.depth, memberB.gender)})`,
      relationshipTitle: getAncestorRelationLabel(rA.depth, memberB.gender),
    });
  }

  if (mAncestorsB.has(fromId)) {
    const rB = mAncestorsB.get(fromId)!;
    const descTitle = describeBranchRelationshipTitle(
      memberA,
      memberB,
      [{ memberId: fromId, memberName: nameOf(memberA), gender: memberA.gender, stepLabel: 'خود شخص', isCommonAncestor: true }],
      rB.path,
      'maternal'
    );
    maternalCandidates.push({
      tier: 1,
      commonAncestor: memberA,
      depthA: 0,
      depthB: rB.depth,
      pathA: [{ memberId: fromId, memberName: nameOf(memberA), gender: memberA.gender, stepLabel: 'خود شخص', isCommonAncestor: true }],
      pathB: rB.path,
      isPurePatrilineal: false,
      lineageLabel: `نواده مادری (${descTitle})`,
      relationshipTitle: descTitle,
    });
  }

  // C. Shared mother
  if (shareMother && memberA.motherId && members[memberA.motherId]) {
    const mMember = members[memberA.motherId];
    const pathA = findLineagePath(fromId, mMember.id, members, 'mother', false, isUnlocked) || [];
    const pathB = findLineagePath(toId, mMember.id, members, 'mother', false, isUnlocked) || [];
    maternalCandidates.push({
      tier: 1,
      commonAncestor: mMember,
      depthA: 1,
      depthB: 1,
      pathA,
      pathB,
      isPurePatrilineal: false,
      lineageLabel: `از طرف مادر (مادر مشترک: ${nameOf(mMember, 'mother')})`,
      relationshipTitle: memberB.gender === 'female' ? 'خواهر مادری' : 'برادر مادری',
    });
  }

  // D. Common Ancestor: A(mother) & B(mother) -> Mutual Maternal (خاله‌زادگان و خویشاوندان مادری)
  mAncestorsA.forEach((rA, ancId) => {
    if (mAncestorsB.has(ancId)) {
      const rB = mAncestorsB.get(ancId)!;
      const ancMember = members[ancId];
      if (!ancMember) return;
      const titleM = describeBranchRelationshipTitle(memberA, memberB, rA.path, rB.path, 'maternal');
      maternalCandidates.push({
        tier: 1,
        commonAncestor: ancMember,
        depthA: rA.depth,
        depthB: rB.depth,
        pathA: rA.path,
        pathB: rB.path,
        isPurePatrilineal: false,
        lineageLabel: `از طرف مادر (جد مشترک: ${nameOf(ancMember)})`,
        relationshipTitle: titleM,
      });
    }
  });

  // E. Common Ancestor: A(mother) & B(father) -> Maternal for A (دایی‌زادگان و...)
  mAncestorsA.forEach((rA, ancId) => {
    if (pAncestorsB.has(ancId)) {
      const rB = pAncestorsB.get(ancId)!;
      const ancMember = members[ancId];
      if (!ancMember) return;
      const titleM = describeBranchRelationshipTitle(memberA, memberB, rA.path, rB.path, 'maternal');
      maternalCandidates.push({
        tier: 2,
        commonAncestor: ancMember,
        depthA: rA.depth,
        depthB: rB.depth,
        pathA: rA.path,
        pathB: rB.path,
        isPurePatrilineal: false,
        lineageLabel: `از طرف مادر (جد مشترک: ${nameOf(ancMember)})`,
        relationshipTitle: titleM,
      });
    }
  });

  // Filter maternal candidates that are exact duplicates of paternalBranch (same ancestor AND same starting parents)
  const filteredMaternal = maternalCandidates.filter((cand) => {
    if (!paternalBranch) return true;
    const sameAncestor = cand.commonAncestor.id === paternalBranch.commonAncestor.id;
    const sameFirstA = cand.pathA[1]?.memberId === paternalBranch.pathToAncestorA[1]?.memberId;
    const sameFirstB = cand.pathB[1]?.memberId === paternalBranch.pathToAncestorB[1]?.memberId;
    if (sameAncestor && sameFirstA && sameFirstB) return false;
    return true;
  });

  filteredMaternal.sort((x, y) => {
    if (x.tier !== y.tier) return x.tier - y.tier;
    // Step distance is based solely on person distance to common ancestor (depthA):
    if (x.depthA !== y.depthA) return x.depthA - y.depthA;
    return x.depthB - y.depthB;
  });

  let maternalBranch: KinshipBranchPath | undefined = undefined;
  if (filteredMaternal.length > 0) {
    const bestM = filteredMaternal[0];
    maternalBranch = {
      lineageType: 'maternal',
      lineageLabel: bestM.lineageLabel,
      relationshipTitle: bestM.relationshipTitle,
      commonAncestor: bestM.commonAncestor,
      pathToAncestorA: bestM.pathA,
      pathToAncestorB: bestM.pathB,
      depthFromA: bestM.depthA,
      depthFromB: bestM.depthB,
      isPurePatrilineal: false,
    };
  }

  // Handle siblings: if both father and mother are shared, combine as "برادر تنی / خواهر تنی"
  if (shareFather && shareMother && paternalBranch && maternalBranch) {
    paternalBranch.relationshipTitle = memberB.gender === 'female' ? 'خواهر تنی' : 'برادر تنی';
    maternalBranch.relationshipTitle = memberB.gender === 'female' ? 'خواهر تنی' : 'برادر تنی';
  }

  // 4. Construct All Common Ancestors details list for reference
  const allAncestorsA = new Map<string, number>();
  pAncestorsA.forEach((r, id) => allAncestorsA.set(id, r.depth));
  mAncestorsA.forEach((r, id) => {
    if (!allAncestorsA.has(id) || r.depth < allAncestorsA.get(id)!) allAncestorsA.set(id, r.depth);
  });

  const allAncestorsB = new Map<string, number>();
  pAncestorsB.forEach((r, id) => allAncestorsB.set(id, r.depth));
  mAncestorsB.forEach((r, id) => {
    if (!allAncestorsB.has(id) || r.depth < allAncestorsB.get(id)!) allAncestorsB.set(id, r.depth);
  });

  const commonAncestors: CommonAncestorDetail[] = [];
  allAncestorsA.forEach((depthA, ancId) => {
    if (allAncestorsB.has(ancId)) {
      const depthB = allAncestorsB.get(ancId)!;
      const m = members[ancId];
      if (m) {
        commonAncestors.push({
          member: m,
          depthFromA: depthA,
          depthFromB: depthB,
          labelForA: getAncestorRelationLabel(depthA, m.gender),
          labelForB: getAncestorRelationLabel(depthB, m.gender),
        });
      }
    }
  });

  // Sort common ancestors by distance from person A (shortest distance first)
  commonAncestors.sort((a, b) => a.depthFromA - b.depthFromA || a.depthFromB - b.depthFromB);

  const branches: KinshipBranchPath[] = [];
  if (paternalBranch) branches.push(paternalBranch);
  if (maternalBranch) branches.push(maternalBranch);

  const hasBothLineages = Boolean(paternalBranch && maternalBranch);

  // Helper to connect pathToAncestorA and reversed pathToAncestorB
  const buildFullBranchPath = (b: KinshipBranchPath): KinshipPathStep[] => {
    const pA = b.pathToAncestorA || [];
    const pB = b.pathToAncestorB || [];
    if (pA.length === 0) return pB;
    if (pB.length === 0) return pA;
    const reversedB = [...pB].reverse();
    return [...pA, ...reversedB.slice(1)];
  };

  // Determine Primary Title, Path, Degree, Category, and Explanation
  // Rule:
  // "ابتدا تبار پدری و سپس در صورت نبود، تبار مادری لحاظ شود. اگر شخص از هر دو طرف نسب دارد، هر دو تبار با تفکیک (پدری و مادری) نمایش داده شود و محاسبه گام‌ها صرفاً بر اساس فاصله شخص تا جد مشترک انجام شود، نه مجموع گام‌های دو طرف."
  let finalTitle = '';
  let finalPath: KinshipPathStep[] = [];
  let finalCommonAncestor: FamilyMember | null = null;
  let finalDegree = 0;
  let finalCategory: KinshipAnalysisResult['category'] = 'خویشاوندی نزدیک';
  let finalExplanation = '';
  let primaryLineageType: KinshipAnalysisResult['primaryLineageType'] = 'none';

  if (hasBothLineages && paternalBranch && maternalBranch) {
    primaryLineageType = 'both';
    if (shareFather && shareMother) {
      finalTitle = memberB.gender === 'female' ? 'خواهر تنی (پدری و مادری)' : 'برادر تنی (پدری و مادری)';
    } else {
      finalTitle = `${paternalBranch.relationshipTitle} • ${maternalBranch.relationshipTitle}`;
    }
    finalPath = buildFullBranchPath(paternalBranch);
    finalCommonAncestor = paternalBranch.commonAncestor;
    // Step distance based solely on distance from person A to common ancestor
    finalDegree = paternalBranch.depthFromA;
    finalCategory = finalDegree <= 2 ? 'خویشاوندی نزدیک' : 'خویشاوندی دور';
    finalExplanation = `این دو عضو دارای هر دو پیوند پدری و مادری در شجره‌نامه هستند (ابتدا تبار پدری و سپس تبار مادری با تفکیک کامل):\n• تبار پدری: ${paternalBranch.relationshipTitle} با جد مشترک «${nameOf(paternalBranch.commonAncestor)}» (${toPersianDigits(String(paternalBranch.depthFromA))} نسل فاصله شخص تا جد مشترک)\n• تبار مادری: ${maternalBranch.relationshipTitle} با جد مشترک «${nameOf(maternalBranch.commonAncestor)}» (${toPersianDigits(String(maternalBranch.depthFromA))} نسل فاصله شخص تا جد مشترک)`;
  } else if (paternalBranch) {
    primaryLineageType = 'paternal';
    finalTitle = paternalBranch.relationshipTitle;
    finalPath = buildFullBranchPath(paternalBranch);
    finalCommonAncestor = paternalBranch.commonAncestor;
    // Step distance based solely on distance from person A to common ancestor
    finalDegree = paternalBranch.depthFromA;
    finalCategory = finalDegree <= 1 ? 'نسبت مستقیم' : finalDegree <= 2 ? 'خویشاوندی نزدیک' : 'خویشاوندی دور';
    finalExplanation = `پیوند نسبی این دو عضو پدری است و کلیه نیاکان واسطه تا جد مشترک «${nameOf(paternalBranch.commonAncestor)}» (${paternalBranch.relationshipTitle}) همگی مرد می‌باشند (${toPersianDigits(String(finalDegree))} نسل فاصله شخص تا جد مشترک).`;
  } else if (maternalBranch) {
    primaryLineageType = 'maternal';
    finalTitle = maternalBranch.relationshipTitle;
    finalPath = buildFullBranchPath(maternalBranch);
    finalCommonAncestor = maternalBranch.commonAncestor;
    // Step distance based solely on distance from person A to common ancestor
    finalDegree = maternalBranch.depthFromA;
    finalCategory = finalDegree <= 1 ? 'نسبت مستقیم' : finalDegree <= 2 ? 'خویشاوندی نزدیک' : 'خویشاوندی دور';
    finalExplanation = `پیوند نسبی این دو عضو مادری است و به دلیل حضور نیاکان زن در شجره‌نامه، از طریق جد مشترک «${nameOf(maternalBranch.commonAncestor)}» (${maternalBranch.relationshipTitle}) محاسبه گردیده است (${toPersianDigits(String(finalDegree))} نسل فاصله شخص تا جد مشترک).`;
  } else if (isSpouse) {
    primaryLineageType = 'direct';
    finalTitle = memberB.gender === 'female' ? 'همسر (زن)' : 'همسر (شوهر)';
    finalCategory = 'سببی (از ازدواج)';
    finalDegree = 1;
    finalPath = [
      { memberId: fromId, memberName: nameOf(memberA), gender: memberA.gender, stepLabel: 'مبدأ' },
      { memberId: toId, memberName: nameOf(memberB, 'wife'), gender: memberB.gender, stepLabel: finalTitle },
    ];
    finalExplanation = `این دو عضو از طریق پیوند زناشویی (سببی) با یکدیگر خویشاوند هستند.`;
  } else if (!skipAffinal) {
    primaryLineageType = 'none';
    const affinal = findAffinalRelationship(fromId, toId, members, isUnlocked);
    if (affinal) {
      finalTitle = affinal.relationshipTitle;
      finalPath = affinal.path;
      finalDegree = affinal.degree;
      finalCategory = 'سببی (از ازدواج)';
      finalExplanation = affinal.explanation;
    } else {
      const fallbackTitle = detectRelationshipFallback(fromId, toId, members);
      finalTitle = fallbackTitle;
      finalCategory = fallbackTitle.includes('همسر') ? 'سببی (از ازدواج)' : 'خویشاوندی دور';
      finalExplanation = `این دو عضو پیوند خونی مستقیمی ندارند و ارتباط آنان به صورت واسطه‌ای در شجره‌نامه شناسایی نشد.`;
    }
  } else {
    primaryLineageType = 'none';
    finalTitle = 'نامشخص';
    finalCategory = 'نامشخص';
    finalExplanation = 'پیوند خونی مستقیمی بین این دو عضو یافت نشد.';
  }

  // If spouses are also related by blood, enrich title
  if (isSpouse && (paternalBranch || maternalBranch)) {
    const bloodSide = hasBothLineages
      ? `(همسر و خویشاوند دوگانه پدری و مادری: ${paternalBranch?.relationshipTitle})`
      : paternalBranch
      ? `(همسر و ${paternalBranch.relationshipTitle})`
      : `(همسر و ${maternalBranch?.relationshipTitle})`;
    finalTitle = `${memberB.gender === 'female' ? 'همسر (زن)' : 'همسر (شوهر)'} ${bloodSide}`;
    finalCategory = 'سببی (از ازدواج)';
  }

  return {
    relationshipTitle: finalTitle,
    degree: finalDegree,
    path: finalPath,
    pathToAncestorA: paternalBranch?.pathToAncestorA || maternalBranch?.pathToAncestorA,
    pathToAncestorB: paternalBranch?.pathToAncestorB || maternalBranch?.pathToAncestorB,
    commonAncestor: finalCommonAncestor,
    commonAncestors,
    category: finalCategory,
    explanation: finalExplanation,
    branches: branches.length > 0 ? branches : undefined,
    paternalBranch,
    maternalBranch,
    hasBothLineages,
    primaryLineageType,
  };
}

/**
 * Retrieves all spouses associated with a family member (bidirectional)
 */
export function getAllSpousesOfMember(
  member: FamilyMember,
  members: Record<string, FamilyMember>
): FamilyMember[] {
  const result: FamilyMember[] = [];
  const seen = new Set<string>();
  const add = (id?: string) => {
    if (id && members[id] && !seen.has(id) && id !== member.id) {
      seen.add(id);
      result.push(members[id]);
    }
  };
  add(member.spouseId);
  (member.spouseIds || []).forEach(add);
  Object.values(members).forEach((other) => {
    if (other.spouseId === member.id || (other.spouseIds && other.spouseIds.includes(member.id))) {
      add(other.id);
    }
  });
  return result;
}

/**
 * Checks if a marriage between two members is recorded as divorced / separated
 */
export function checkIsDivorced(m1: FamilyMember, m2: FamilyMember): boolean {
  return Boolean(
    m1.divorcedSpouseIds?.includes(m2.id) ||
    m2.divorcedSpouseIds?.includes(m1.id)
  );
}

/**
 * Computes affinal (marriage-based / سببی) relationships between two members
 * when no consanguineous (blood / نسبی) connection exists, including step-by-step path and explanation.
 */
export function findAffinalRelationship(
  fromId: string,
  toId: string,
  members: Record<string, FamilyMember>,
  isUnlocked: boolean = isGenderPrivacyUnlocked()
): {
  relationshipTitle: string;
  path: KinshipPathStep[];
  degree: number;
  explanation: string;
} | null {
  const memberA = members[fromId];
  const memberB = members[toId];
  if (!memberA || !memberB || fromId === toId) return null;

  const nameOf = (m: FamilyMember, role: MaskedRelativeRole = 'lady') =>
    getKinshipMemberDisplayName(m, members, isUnlocked, role);
  const firstOf = (m: FamilyMember, role: MaskedRelativeRole = 'lady') =>
    getKinshipMemberFirstName(m, members, isUnlocked, role);

  const aSpouses = getAllSpousesOfMember(memberA, members);
  const bSpouses = getAllSpousesOfMember(memberB, members);

  // 1. Direct Spouses
  const directSpouse = aSpouses.find((s) => s.id === toId);
  if (directSpouse) {
    const spStatus = getSpouseRelationStatus(memberA, directSpouse, aSpouses);
    const title = spStatus.isDivorced
      ? (memberB.gender === 'female' ? 'همسر قبلی (متارکه / طلاق‌گرفته)' : 'همسر قبلی (شوهر قبلی)')
      : spStatus.isDeceasedFormer
      ? 'همسر قبلی (مرحوم)'
      : spStatus.isCurrentExplicit
      ? (memberB.gender === 'female' ? 'همسر فعلی (زن)' : 'همسر فعلی (شوهر)')
      : (memberB.gender === 'female' ? 'همسر (زن)' : 'همسر (شوهر)');

    return {
      relationshipTitle: title,
      degree: 1,
      path: [
        { memberId: fromId, memberName: nameOf(memberA), gender: memberA.gender, stepLabel: 'مبدأ' },
        { memberId: toId, memberName: nameOf(memberB, 'wife'), gender: memberB.gender, stepLabel: title },
      ],
      explanation: spStatus.isDivorced
        ? `این دو عضو پیش‌تر با یکدیگر پیوند زناشویی داشته‌اند و وضعیت متارکه / طلاق در سامانه ثبت گردیده است.`
        : spStatus.isDeceasedFormer
        ? `این دو عضو پیوند زناشویی داشته‌اند و به‌دلیل درگذشت همسر، به‌عنوان «همسر قبلی» ثبت شده است.`
        : `این دو عضو دارای پیوند زناشویی مستقیم می‌باشند.`,
    };
  }

  // 2. Pattern 1: B has a blood kinship with one of A's spouses (خانواده و فامیل همسر)
  for (const spouse of aSpouses) {
    const spStatus = getSpouseRelationStatus(memberA, spouse, aSpouses);
    const isSpouseFormer = spStatus.isFormer;
    const spouseLabel = isSpouseFormer ? 'همسر قبلی' : spStatus.isCurrentExplicit ? 'همسر فعلی' : 'همسر';
    const kinshipSpToB = calculateKinship(spouse.id, toId, members, true, isUnlocked);

    if (
      kinshipSpToB &&
      (kinshipSpToB.paternalBranch || kinshipSpToB.maternalBranch || kinshipSpToB.degree > 0)
    ) {
      const rawRel = kinshipSpToB.relationshipTitle.replace(/\s*\(پدری\)|\s*\(مادری\)/g, '').trim();
      let affinalTitle = '';

      if (rawRel === 'پدر') {
        affinalTitle = memberA.gender === 'female'
          ? (isSpouseFormer ? 'پدرشوهر قبلی' : 'پدرشوهر (پدر همسر)')
          : (isSpouseFormer ? 'پدرزن قبلی' : 'پدرزن (پدر همسر)');
      } else if (rawRel === 'مادر') {
        affinalTitle = memberA.gender === 'female'
          ? (isSpouseFormer ? 'مادرشوهر قبلی' : 'مادرشوهر (مادر همسر)')
          : (isSpouseFormer ? 'مادرزن قبلی' : 'مادرزن (مادر همسر)');
      } else if (rawRel === 'برادر') {
        affinalTitle = memberA.gender === 'female'
          ? (isSpouseFormer ? 'برادرشوهر قبلی' : 'برادرشوهر (برادر همسر)')
          : (isSpouseFormer ? 'برادرزن قبلی' : 'برادرزن (برادر همسر)');
      } else if (rawRel === 'خواهر') {
        affinalTitle = memberA.gender === 'female'
          ? (isSpouseFormer ? 'خواهرشوهر قبلی' : 'خواهرشوهر (خواهر همسر)')
          : (isSpouseFormer ? 'خواهرزن قبلی' : 'خواهرزن (خواهر همسر)');
      } else if (rawRel === 'پدربزرگ') {
        affinalTitle = `پدربزرگِ ${spouseLabel}`;
      } else if (rawRel === 'مادربزرگ') {
        affinalTitle = `مادربزرگِ ${spouseLabel}`;
      } else if (rawRel === 'عمو') {
        affinalTitle = `عموی ${spouseLabel}`;
      } else if (rawRel === 'عمه') {
        affinalTitle = `عمهٔ ${spouseLabel}`;
      } else if (rawRel === 'دایی') {
        affinalTitle = `داییِ ${spouseLabel}`;
      } else if (rawRel === 'خاله') {
        affinalTitle = `خالهٔ ${spouseLabel}`;
      } else if (rawRel === 'پسردایی') {
        affinalTitle = `پسر داییِ ${spouseLabel}`;
      } else if (rawRel === 'دختردایی') {
        affinalTitle = `دختر داییِ ${spouseLabel}`;
      } else if (rawRel === 'پسرعمو') {
        affinalTitle = `پسر عموی ${spouseLabel}`;
      } else if (rawRel === 'دخترعمو') {
        affinalTitle = `دختر عموی ${spouseLabel}`;
      } else if (rawRel === 'پسرخاله') {
        affinalTitle = `پسر خالهٔ ${spouseLabel}`;
      } else if (rawRel === 'دخترخاله') {
        affinalTitle = `دختر خالهٔ ${spouseLabel}`;
      } else if (rawRel === 'پسرعمه') {
        affinalTitle = `پسر عمهٔ ${spouseLabel}`;
      } else if (rawRel === 'دخترعمه') {
        affinalTitle = `دختر عمهٔ ${spouseLabel}`;
      } else if (rawRel.startsWith('پسرِ') || rawRel.startsWith('دخترِ')) {
        affinalTitle = `${rawRel}ِ ${spouseLabel}`;
      } else {
        affinalTitle = `${rawRel}ِ ${spouseLabel}`;
      }

      const spPath = kinshipSpToB.path || [];
      const chain: KinshipPathStep[] = [
        {
          memberId: fromId,
          memberName: nameOf(memberA),
          gender: memberA.gender,
          stepLabel: 'مبدأ',
        },
        {
          memberId: spouse.id,
          memberName: nameOf(spouse, 'wife'),
          gender: spouse.gender,
          stepLabel: spouseLabel,
        },
      ];

      if (spPath.length > 2) {
        for (let i = 1; i < spPath.length - 1; i++) {
          const spStep = spPath[i];
          chain.push({
            memberId: spStep.memberId,
            memberName: spStep.memberName,
            gender: spStep.gender,
            stepLabel: `${spStep.stepLabel}ِ ${spouseLabel}`,
          });
        }
      }

      chain.push({
        memberId: toId,
        memberName: nameOf(memberB),
        gender: memberB.gender,
        stepLabel: affinalTitle,
      });

      const explanation = `این دو عضو پیوند سببی (از طریق ازدواج) دارند:\n• «${nameOf(memberA)}» ${isSpouseFormer ? 'پیش‌تر با' : 'با'} «${nameOf(spouse, 'wife')}» (${spouseLabel}) ازدواج نموده است.\n• «${nameOf(spouse, 'wife')}» با «${nameOf(memberB)}» دارای نسبت خونی (${rawRel}) است.\n• بنابراین نسبت ${firstOf(memberB)} با شخص مبدأ: «${affinalTitle}» است.`;

      return {
        relationshipTitle: affinalTitle,
        degree: chain.length - 1,
        path: chain,
        explanation,
      };
    }
  }

  // 3. Pattern 2: B is spouse of one of A's blood relatives (همسر بستگان خونی شخص مبدأ)
  for (const bSpouse of bSpouses) {
    const kinshipA_to_Spouse = calculateKinship(fromId, bSpouse.id, members, true, isUnlocked);
    if (
      kinshipA_to_Spouse &&
      (kinshipA_to_Spouse.paternalBranch || kinshipA_to_Spouse.maternalBranch || kinshipA_to_Spouse.degree > 0)
    ) {
      const bSpousePartners = getAllSpousesOfMember(bSpouse, members);
      const isFormer = getSpouseRelationStatus(bSpouse, memberB, bSpousePartners).isFormer;
      const spousePrefix = isFormer ? 'همسر قبلیِ ' : 'همسرِ ';
      const rawRel = kinshipA_to_Spouse.relationshipTitle.replace(/\s*\(پدری\)|\s*\(مادری\)/g, '').trim();
      let affinalTitle = '';

      if (rawRel === 'پسر') {
        affinalTitle = memberB.gender === 'female'
          ? (isFormer ? 'عروس قبلی (همسر قبلی پسر)' : 'عروس (همسر پسر)')
          : (isFormer ? 'داماد قبلی' : 'داماد (همسر پسر)');
      } else if (rawRel === 'دختر') {
        affinalTitle = memberB.gender === 'male'
          ? (isFormer ? 'داماد قبلی (همسر قبلی دختر)' : 'داماد (همسر دختر)')
          : (isFormer ? 'عروس قبلی' : 'عروس (همسر دختر)');
      } else if (rawRel === 'برادر') {
        affinalTitle = isFormer ? 'زن‌برادر قبلی (همسر قبلی برادر)' : 'زن‌برادر (همسر برادر)';
      } else if (rawRel === 'خواهر') {
        affinalTitle = isFormer ? 'شوهرخواهر قبلی (همسر قبلی خواهر)' : 'شوهرخواهر (همسر خواهر)';
      } else if (rawRel === 'عمو') {
        affinalTitle = isFormer ? 'زن‌عموی قبلی' : 'زن‌عمو (همسر عمو)';
      } else if (rawRel === 'عمه') {
        affinalTitle = isFormer ? 'شوهرعمهٔ قبلی' : 'شوهرعمه (همسر عمه)';
      } else if (rawRel === 'دایی') {
        affinalTitle = isFormer ? 'زن‌داییِ قبلی' : 'زن‌دایی (همسر دایی)';
      } else if (rawRel === 'خاله') {
        affinalTitle = isFormer ? 'شوهرخالهٔ قبلی' : 'شوهرخاله (همسر خاله)';
      } else if (rawRel === 'پسردایی') {
        affinalTitle = `${spousePrefix}پسردایی (همسر پسر دایی)`;
      } else if (rawRel === 'دختردایی') {
        affinalTitle = `${spousePrefix}دختردایی`;
      } else if (rawRel === 'پسرعمو') {
        affinalTitle = `${spousePrefix}پسرعمو (همسر پسر عمو)`;
      } else if (rawRel === 'دخترعمو') {
        affinalTitle = `${spousePrefix}دخترعمو`;
      } else if (rawRel === 'پسرخاله') {
        affinalTitle = `${spousePrefix}پسرخاله`;
      } else if (rawRel === 'دخترخاله') {
        affinalTitle = `${spousePrefix}دخترخاله`;
      } else if (rawRel === 'پسرعمه') {
        affinalTitle = `${spousePrefix}پسرعمه`;
      } else if (rawRel === 'دخترعمه') {
        affinalTitle = `${spousePrefix}دخترعمه`;
      } else if (rawRel === 'پدر') {
        affinalTitle = isFormer ? 'نامادری قبلی' : 'نامادری (همسر پدر)';
      } else if (rawRel === 'مادر') {
        affinalTitle = isFormer ? 'ناپدری قبلی' : 'ناپدری (شوهر مادر)';
      } else {
        affinalTitle = `${spousePrefix}${rawRel}`;
      }

      const basePath = kinshipA_to_Spouse.path || [];
      const chain: KinshipPathStep[] = basePath.map((s, idx) => {
        if (idx === 0) return { ...s, stepLabel: 'مبدأ' };
        if (idx === basePath.length - 1) return { ...s, stepLabel: rawRel };
        return s;
      });
      chain.push({
        memberId: toId,
        memberName: nameOf(memberB),
        gender: memberB.gender,
        stepLabel: affinalTitle,
      });

      const explanation = `این دو عضو پیوند سببی (از طریق ازدواج) دارند:\n• «${nameOf(memberA)}» با «${nameOf(bSpouse)}» نسبت خونی (${rawRel}) دارد.\n• «${nameOf(bSpouse)}» ${isFormer ? 'پیش‌تر با' : 'با'} «${nameOf(memberB)}» ازدواج کرده است.\n• بنابراین نسبت ${firstOf(memberB)} با شخص مبدأ: «${affinalTitle}» است.`;

      return {
        relationshipTitle: affinalTitle,
        degree: chain.length - 1,
        path: chain,
        explanation,
      };
    }
  }

  // 4. Pattern 3: Bajenagh (باجناق) or Jari (جاری)
  for (const sA of aSpouses) {
    for (const sB of bSpouses) {
      if (sA.id === sB.id) continue;
      const kinshipSpouses = calculateKinship(sA.id, sB.id, members, true, isUnlocked);
      if (
        kinshipSpouses &&
        (kinshipSpouses.paternalBranch || kinshipSpouses.maternalBranch || kinshipSpouses.degree === 1)
      ) {
        const rawSpouseRel = kinshipSpouses.relationshipTitle.replace(/\s*\(پدری\)|\s*\(مادری\)/g, '').trim();
        const areSisters = sA.gender === 'female' && sB.gender === 'female' && rawSpouseRel.includes('خواهر');
        const areBrothers = sA.gender === 'male' && sB.gender === 'male' && rawSpouseRel.includes('برادر');

        let title = '';
        if (areSisters && memberA.gender === 'male' && memberB.gender === 'male') {
          title = 'باجناق (همسر خواهر همسر)';
        } else if (areBrothers && memberA.gender === 'female' && memberB.gender === 'female') {
          title = 'جاری (همسر برادر همسر)';
        } else {
          title = `همسرِ ${rawSpouseRel}ِ همسر`;
        }

        const chain: KinshipPathStep[] = [
          { memberId: fromId, memberName: nameOf(memberA), gender: memberA.gender, stepLabel: 'مبدأ' },
          { memberId: sA.id, memberName: nameOf(sA, 'wife'), gender: sA.gender, stepLabel: 'همسر' },
          { memberId: sB.id, memberName: nameOf(sB, 'wife'), gender: sB.gender, stepLabel: rawSpouseRel },
          { memberId: toId, memberName: nameOf(memberB), gender: memberB.gender, stepLabel: title },
        ];

        const explanation = `این دو عضو پیوند سببی دارند:\n• «${nameOf(memberA)}» همسر «${nameOf(sA, 'wife')}» است.\n• «${nameOf(memberB)}» همسر «${nameOf(sB, 'wife')}» است.\n• «${firstOf(sA, 'wife')}» و «${firstOf(sB, 'wife')}» با یکدیگر ${rawSpouseRel} هستند.\n• بنابراین نسبت ${firstOf(memberB)} با ${firstOf(memberA)}: «${title}» می‌باشد.`;

        return {
          relationshipTitle: title,
          degree: 3,
          path: chain,
          explanation,
        };
      }
    }
  }

  // 5. Pattern 4: General Multi-Hop BFS in Family Graph
  type Edge = { to: string; label: string };
  const adj = new Map<string, Edge[]>();
  Object.values(members).forEach((m) => {
    const list: Edge[] = [];
    if (m.fatherId && members[m.fatherId]) {
      list.push({ to: m.fatherId, label: 'پدر' });
    }
    if (m.motherId && members[m.motherId]) {
      list.push({ to: m.motherId, label: 'مادر' });
    }
    const children = Object.values(members).filter((c) => c.fatherId === m.id || c.motherId === m.id);
    children.forEach((c) => {
      list.push({ to: c.id, label: c.gender === 'female' ? 'دختر' : 'پسر' });
    });
    const sps = getAllSpousesOfMember(m, members);
    sps.forEach((sp) => {
      const spStatus = getSpouseRelationStatus(m, sp, sps);
      list.push({
        to: sp.id,
        label: spStatus.isFormer ? 'همسر قبلی' : spStatus.isCurrentExplicit ? 'همسر فعلی' : 'همسر',
      });
    });
    adj.set(m.id, list);
  });

  type BFSNode = { id: string; chain: { id: string; label: string }[] };
  const queue: BFSNode[] = [{ id: fromId, chain: [{ id: fromId, label: 'مبدأ' }] }];
  const visited = new Set<string>([fromId]);

  while (queue.length > 0) {
    const curr = queue.shift()!;
    if (curr.id === toId) {
      const steps = curr.chain;
      const pathSteps: KinshipPathStep[] = steps.map((s, idx) => {
        const m = members[s.id];
        return {
          memberId: s.id,
          memberName: m ? nameOf(m) : 'عضو',
          gender: m ? m.gender : 'male',
          stepLabel: idx === 0 ? 'مبدأ' : s.label,
        };
      });

      const labels = steps.slice(1).map((s) => s.label);
      const title = labels.join('ِ ');

      const narrativeSteps = steps.slice(1).map((s, idx) => {
        const prevM = members[steps[idx].id];
        const thisM = members[s.id];
        return `${idx + 1}. «${thisM ? nameOf(thisM) : 'عضو'}» (${s.label}ِ «${prevM ? firstOf(prevM) : ''}»)`;
      }).join('\n');

      const explanation = `پیوند سببی و واسطه‌ای بین این دو عضو در شجره‌نامه به شرح زیر است:\n${narrativeSteps}\nبنابراین نسبت حاصل: «${title}» می‌باشد.`;

      return {
        relationshipTitle: title,
        degree: steps.length - 1,
        path: pathSteps,
        explanation,
      };
    }

    const neighbors = adj.get(curr.id) || [];
    for (const edge of neighbors) {
      if (!visited.has(edge.to)) {
        visited.add(edge.to);
        queue.push({
          id: edge.to,
          chain: [...curr.chain, { id: edge.to, label: edge.label }],
        });
      }
    }
  }

  return null;
}

function detectRelationshipFallback(
  fromId: string,
  toId: string,
  members: Record<string, FamilyMember>
): string {
  if (fromId === toId) {
    return 'خود شخص';
  }

  const memberA = members[fromId];
  const memberB = members[toId];
  if (!memberA || !memberB) return 'نامشخص';

  // 1. Spouses
  const aSpouseIds = [
    ...(memberA.spouseIds || []),
    ...(memberA.spouseId ? [memberA.spouseId] : []),
  ];
  const bSpouseIds = [
    ...(memberB.spouseIds || []),
    ...(memberB.spouseId ? [memberB.spouseId] : []),
  ];
  if (aSpouseIds.includes(toId) || bSpouseIds.includes(fromId)) {
    return memberB.gender === 'female' ? 'همسر (زن)' : 'همسر (شوهر)';
  }

  // 2. Parents
  if (memberA.fatherId === toId) {
    return 'پدر';
  }
  if (memberA.motherId === toId) {
    return 'مادر';
  }

  // 3. Children
  if (memberB.fatherId === fromId || memberB.motherId === fromId) {
    return memberB.gender === 'female' ? 'دختر' : 'پسر';
  }

  // 4. Siblings
  const shareFather = memberA.fatherId && memberA.fatherId === memberB.fatherId;
  const shareMother = memberA.motherId && memberA.motherId === memberB.motherId;
  if (shareFather || shareMother) {
    return memberB.gender === 'female' ? 'خواهر' : 'برادر';
  }

  // 5. Grandparents
  const fatherOfA = memberA.fatherId ? members[memberA.fatherId] : null;
  const motherOfA = memberA.motherId ? members[memberA.motherId] : null;

  if (fatherOfA?.fatherId === toId || motherOfA?.fatherId === toId) {
    return 'پدربزرگ';
  }
  if (fatherOfA?.motherId === toId || motherOfA?.motherId === toId) {
    return 'مادربزرگ';
  }

  // 6. Grandchildren
  if (memberB.fatherId && (members[memberB.fatherId]?.fatherId === fromId || members[memberB.fatherId]?.motherId === fromId)) {
    return memberB.gender === 'female' ? 'نوه (دختر)' : 'نوه (پسر)';
  }
  if (memberB.motherId && (members[memberB.motherId]?.fatherId === fromId || members[memberB.motherId]?.motherId === fromId)) {
    return memberB.gender === 'female' ? 'نوه (دختر)' : 'نوه (پسر)';
  }

  // 7. Uncles & Aunts (Siblings of father or mother)
  if (fatherOfA) {
    const fatherSiblings = Object.values(members).filter(m => 
      m.id !== fatherOfA.id && 
      ((m.fatherId && m.fatherId === fatherOfA.fatherId) || (m.motherId && m.motherId === fatherOfA.motherId))
    );
    if (fatherSiblings.some(s => s.id === toId)) {
      return memberB.gender === 'female' ? 'عمه' : 'عمو';
    }
  }
  if (motherOfA) {
    const motherSiblings = Object.values(members).filter(m => 
      m.id !== motherOfA.id && 
      ((m.fatherId && m.fatherId === motherOfA.fatherId) || (m.motherId && m.motherId === motherOfA.motherId))
    );
    if (motherSiblings.some(s => s.id === toId)) {
      return memberB.gender === 'female' ? 'خاله' : 'دایی';
    }
  }

  // 8. Nephews & Nieces (Children of siblings)
  const siblingsOfA = Object.values(members).filter(m => 
    m.id !== fromId && 
    ((m.fatherId && m.fatherId === memberA.fatherId) || (m.motherId && m.motherId === memberA.motherId))
  );
  const siblingIds = siblingsOfA.map(s => s.id);
  if (memberB.fatherId && siblingIds.includes(memberB.fatherId)) {
    const parentSibling = members[memberB.fatherId];
    if (parentSibling) {
      const parentRel = parentSibling.gender === 'female' ? 'خواهرزاده' : 'برادرزاده';
      return memberB.gender === 'female' ? `${parentRel} (دختر)` : `${parentRel} (پسر)`;
    }
  }
  if (memberB.motherId && siblingIds.includes(memberB.motherId)) {
    const parentSibling = members[memberB.motherId];
    if (parentSibling) {
      const parentRel = parentSibling.gender === 'female' ? 'خواهرزاده' : 'برادرزاده';
      return memberB.gender === 'female' ? `${parentRel} (دختر)` : `${parentRel} (پسر)`;
    }
  }

  // 9. Cousins (Children of uncles/aunts)
  const parentBId = memberB.fatherId || memberB.motherId;
  if (parentBId && (fatherOfA || motherOfA)) {
    const parentB = members[parentBId];
    if (parentB && fatherOfA && parentB.id !== fatherOfA.id) {
      const isFatherSibling = (parentB.fatherId && fatherOfA.fatherId && parentB.fatherId === fatherOfA.fatherId) || 
                              (parentB.motherId && fatherOfA.motherId && parentB.motherId === fatherOfA.motherId);
      if (isFatherSibling) {
        const type = parentB.gender === 'female' ? 'عمه' : 'عمو';
        return memberB.gender === 'female' ? `دختر${type}` : `پسر${type}`;
      }
    }
    if (parentB && motherOfA && parentB.id !== motherOfA.id) {
      const isMotherSibling = (parentB.fatherId && motherOfA.fatherId && parentB.fatherId === motherOfA.fatherId) || 
                              (parentB.motherId && motherOfA.motherId && parentB.motherId === motherOfA.motherId);
      if (isMotherSibling) {
        const type = parentB.gender === 'female' ? 'خاله' : 'دایی';
        return memberB.gender === 'female' ? `دختر${type}` : `پسر${type}`;
      }
    }
  }

  // 10. General BFS for more complex/distant relationships
  const queue: { id: string; path: string[] }[] = [{ id: fromId, path: [] }];
  const visited = new Set<string>([fromId]);

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (current.id === toId) {
      if (current.path.length > 0) {
        return current.path.join('ِ ');
      }
      return 'نسبت دور';
    }

    const currMember = members[current.id];
    if (!currMember) continue;

    // Neighbors and their relation tags from current to neighbor
    const neighbors: { id: string; rel: string }[] = [];

    // Spouse
    if (currMember.spouseId && members[currMember.spouseId]) {
      const sp = members[currMember.spouseId];
      neighbors.push({ id: currMember.spouseId, rel: sp.gender === 'female' ? 'همسر' : 'همسر' });
    }
    // Father
    if (currMember.fatherId && members[currMember.fatherId]) {
      neighbors.push({ id: currMember.fatherId, rel: 'پدر' });
    }
    // Mother
    if (currMember.motherId && members[currMember.motherId]) {
      neighbors.push({ id: currMember.motherId, rel: 'مادر' });
    }
    // Children
    const children = Object.values(members).filter(m => m.fatherId === current.id || m.motherId === current.id);
    for (const ch of children) {
      neighbors.push({ id: ch.id, rel: ch.gender === 'female' ? 'دختر' : 'پسر' });
    }
    // Siblings
    const siblings = Object.values(members).filter(m => 
      m.id !== current.id && 
      ((m.fatherId && m.fatherId === currMember.fatherId) || (m.motherId && m.motherId === currMember.motherId))
    );
    for (const sib of siblings) {
      neighbors.push({ id: sib.id, rel: sib.gender === 'female' ? 'خواهر' : 'برادر' });
    }

    for (const n of neighbors) {
      if (!visited.has(n.id)) {
        visited.add(n.id);
        queue.push({
          id: n.id,
          path: [...current.path, n.rel]
        });
      }
    }
  }

  return 'نسبت دور یا غریبه';
}

export function detectRelationship(
  fromId: string,
  toId: string,
  members: Record<string, FamilyMember>
): string {
  if (fromId === toId) return 'خود شخص';
  const memberA = members[fromId];
  const memberB = members[toId];
  if (!memberA || !memberB) return 'نامشخص';

  const kinship = calculateKinship(fromId, toId, members);
  if (kinship && kinship.relationshipTitle && kinship.relationshipTitle !== 'نامشخص' && kinship.relationshipTitle !== 'عضو یافت نشد') {
    return kinship.relationshipTitle;
  }
  return detectRelationshipFallback(fromId, toId, members);
}

/**
 * Returns the father's first name (or display name) for a family member
 */
export function getMemberFatherName(
  member: FamilyMember | null | undefined,
  members: Record<string, FamilyMember>,
  isUnlocked: boolean = isGenderPrivacyUnlocked()
): string | null {
  if (!member || !member.fatherId || !members) return null;
  const father = members[member.fatherId];
  if (!father || !father.firstName || isFemaleMemberLocked(father, members, isUnlocked)) return null;
  return father.firstName.trim();
}

/**
 * Returns formatted member name with father's name: e.g. "علی صدیقی (فرزند محمد)"
 */
export function formatMemberNameWithFather(
  member: FamilyMember | null | undefined,
  members: Record<string, FamilyMember>,
  options?: {
    showClan?: boolean;
    showBirthYear?: boolean;
    fallbackIfNoFather?: boolean | string;
    fatherPrefix?: string;
    customSuffix?: string;
    lang?: AppLanguage;
    isProtectedFemale?: boolean;
    isMaternalOutsideMother?: boolean;
  }
): string {
  if (!member) return '';
  const lang: AppLanguage = options?.lang || 'fa';
  const effectiveProtected =
    options?.isProtectedFemale !== undefined
      ? options.isProtectedFemale
      : isFemaleMemberLocked(member, members, isGenderPrivacyUnlocked());
  const fullName =
    getLocalizedMemberFullName(member, lang, {
      isProtectedFemale: effectiveProtected,
      isMaternalOutsideMother: options?.isMaternalOutsideMother,
    }) || (lang === 'en' ? 'Unnamed Member' : lang === 'ar' ? 'عضو بدون اسم' : 'عضو بدون نام');

  const father = member.fatherId && members ? members[member.fatherId] : undefined;
  const fatherName =
    father && !effectiveProtected && !isFemaleMemberLocked(father, members, isGenderPrivacyUnlocked())
      ? getLocalizedMemberFirstLast(father, lang).firstName.trim()
      : null;

  const defaultPrefix =
    lang === 'en' ? 'Child of ' : lang === 'ar' ? 'ابن/ابنة ' : 'فرزند ';
  const prefix = options?.fatherPrefix !== undefined ? options.fatherPrefix : defaultPrefix;
  let fatherPart = fatherName ? `(${prefix}${fatherName})` : '';
  if (!fatherPart && options?.fallbackIfNoFather) {
    if (typeof options.fallbackIfNoFather === 'string' && lang === 'fa') {
      fatherPart = options.fallbackIfNoFather;
    } else {
      fatherPart = lang === 'en' ? '(Root Ancestor)' : lang === 'ar' ? '(أصل الشجرة)' : '(ریشه تبار)';
    }
  }
  const clanPart =
    options?.showClan && member.clan && !effectiveProtected
      ? `[${getLocalizedText(member.clan, lang)}]`
      : '';
  const bornWord = lang === 'en' ? 'b.' : lang === 'ar' ? 'مواليد' : 'متولد';
  const birthYear = member.birthDate ? String(member.birthDate).split(/[-/.\s]+/)[0] : '';
  const birthPart =
    options?.showBirthYear && birthYear && !effectiveProtected
      ? `- ${bornWord} ${formatLocalizedDigits(birthYear, lang)}`
      : '';
  const customSuffix = options?.customSuffix ? options.customSuffix : '';

  return [fullName, fatherPart, clanPart, birthPart, customSuffix].filter(Boolean).join(' ');
}

/**
 * Searches and matches a member against a query string considering their name,
 * father's name, 'فرزند فلانی', clan, etc.
 */
export function matchMemberSearchWithFather(
  member: FamilyMember | null | undefined,
  query: string,
  members: Record<string, FamilyMember>,
  includeProtectedFemales = false
): boolean {
  if (!member || !query || !query.trim()) return false;
  if (!includeProtectedFemales && !isGenderPrivacyUnlocked() && isFemaleMemberLocked(member, members, false)) {
    return false;
  }
  const q = query.trim().toLowerCase();
  const firstName = (member.firstName || '').toLowerCase();
  const lastName = (member.lastName || '').toLowerCase();
  const fullName = `${firstName} ${lastName}`.trim().toLowerCase();
  const father = member.fatherId && members ? members[member.fatherId] : null;
  const fatherFirst = (father?.firstName || '').toLowerCase();
  const fatherFull = father ? `${father.firstName || ''} ${father.lastName || ''}`.trim().toLowerCase() : '';
  const fatherSonText = fatherFirst ? `فرزند ${fatherFirst}` : '';
  const clan = (member.clan || '').toLowerCase();
  const occupation = (member.occupation || '').toLowerCase();

  return (
    firstName.includes(q) ||
    lastName.includes(q) ||
    fullName.includes(q) ||
    (Boolean(fatherFirst) && fatherFirst.includes(q)) ||
    (Boolean(fatherFull) && fatherFull.includes(q)) ||
    (Boolean(fatherSonText) && fatherSonText.includes(q)) ||
    (Boolean(clan) && clan.includes(q)) ||
    (Boolean(occupation) && occupation.includes(q))
  );
}

function normalizeKinshipNameToken(str?: string | null): string {
  if (!str) return '';
  return str
    .replace(/[\u064B-\u065F\u0670\u200C\u200F\s\-_.]/g, '')
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[آأإ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .toLowerCase();
}

/**
 * Finds the member matching:
 * عبدالخالق صدیقی فرزند عبدالرحمن صدیقی فرزند یوسف
 */
export function findAbdalkhaleqSediqiId(
  members: Record<string, FamilyMember> | undefined
): string | null {
  if (!members || typeof members !== 'object') return null;
  const list = Object.values(members);
  if (list.length === 0) return null;

  const isKhaliq = (m?: FamilyMember | null): boolean => {
    if (!m || m.gender === 'female') return false;
    const fn = normalizeKinshipNameToken(m.firstName);
    return m.id === 'm_abdalkhaleq' || fn.includes('عبدالخالق') || fn.includes('عبدخالق');
  };

  const isRahman = (m?: FamilyMember | null): boolean => {
    if (!m) return false;
    const fn = normalizeKinshipNameToken(m.firstName);
    return (
      m.id === 'm_abdalrahman' ||
      fn.includes('عبدالرحمن') ||
      fn.includes('عبدالرحمان') ||
      fn.includes('عبدرحمان')
    );
  };

  const isYusuf = (m?: FamilyMember | null): boolean => {
    if (!m) return false;
    const fn = normalizeKinshipNameToken(m.firstName);
    return fn.includes('یوسف');
  };

  const hasSediqiSurname = (m?: FamilyMember | null): boolean => {
    if (!m) return false;
    const ln = normalizeKinshipNameToken(m.lastName);
    const full = normalizeKinshipNameToken(`${m.firstName || ''} ${m.lastName || ''}`);
    return ln.includes('صدیقی') || full.includes('صدیقی');
  };

  let bestId: string | null = null;
  let bestScore = -1;

  for (const m of list) {
    if (!isKhaliq(m)) continue;

    let score = 100;
    if (m.id === 'm_abdalkhaleq') score += 30;
    if (hasSediqiSurname(m)) score += 180;

    const father = m.fatherId ? members[m.fatherId] : null;
    if (father && isRahman(father)) {
      score += 400;
      if (hasSediqiSurname(father)) score += 120;

      const grandfather = father.fatherId ? members[father.fatherId] : null;
      if (grandfather && isYusuf(grandfather)) {
        score += 550;
        const greatGrandfather = grandfather.fatherId ? members[grandfather.fatherId] : null;
        if (greatGrandfather && isRahman(greatGrandfather)) {
          score += 150;
        }
      }
    } else {
      // Fallback: inspect upward paternal chain & biography
      let cursor = m.fatherId ? members[m.fatherId] : null;
      let steps = 0;
      const seen = new Set<string>([m.id]);
      while (cursor && !seen.has(cursor.id) && steps < 5) {
        seen.add(cursor.id);
        if (isRahman(cursor)) score += 150;
        if (isYusuf(cursor)) score += 220;
        cursor = cursor.fatherId ? members[cursor.fatherId] : null;
        steps++;
      }
      const bioNorm = normalizeKinshipNameToken(m.bio);
      if (bioNorm.includes('عبدالرحمن') || bioNorm.includes('عبدالرحمان')) score += 60;
      if (bioNorm.includes('یوسف')) score += 80;
    }

    // Prefer branch with recorded children on tie
    const childrenCount = list.filter((c) => c.fatherId === m.id).length;
    score += Math.min(40, childrenCount * 4);

    if (score > bestScore) {
      bestScore = score;
      bestId = m.id;
    }
  }

  return bestId;
}

/**
 * Selects a default male second person for direct Kinship Calculator entry.
 * Strictly picks male members (`gender === 'male'`) excluding `excludeId`.
 */
export function findDefaultMaleSecondPersonId(
  members: Record<string, FamilyMember> | undefined,
  excludeId?: string | null,
  isUnlocked: boolean = isGenderPrivacyUnlocked()
): string {
  if (!members || typeof members !== 'object') return '';
  const malePool = Object.values(members).filter(
    (m) =>
      Boolean(m) &&
      m.id !== excludeId &&
      m.gender === 'male' &&
      !isFemaleMemberLocked(m, members, isUnlocked)
  );
  if (malePool.length === 0) return '';

  // 1. Prefer a direct son of the focal member (gives immediate connected path)
  if (excludeId) {
    const directSons = malePool.filter((m) => m.fatherId === excludeId);
    if (directSons.length > 0) {
      const ebrahim = directSons.find(
        (m) =>
          m.id === 'm_ebrahim' ||
          normalizeKinshipNameToken(m.firstName).includes('ابراهیم')
      );
      return ebrahim?.id || directSons[0].id;
    }
  }

  // 2. Otherwise prefer a connected male member (having fatherId/motherId)
  const connectedMale = malePool.find((m) => Boolean(m.fatherId && members[m.fatherId]));
  if (connectedMale) return connectedMale.id;

  return malePool[0].id;
}
