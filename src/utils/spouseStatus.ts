/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { FamilyMember } from '../types';

export type SpouseLike = Pick<FamilyMember, 'isDeceased' | 'divorcedSpouseIds'> & {
  id?: string;
};

export interface SpouseRelationStatus {
  /** True when the spouse link is a previous/former marriage (divorced OR deceased while person is alive or has another living spouse). */
  isFormer: boolean;
  /** True strictly when recorded as divorced/separated in divorcedSpouseIds. */
  isDivorced: boolean;
  /** True when classified as former because the spouse passed away (not divorced). */
  isDeceasedFormer: boolean;
  /** True when the spouse is an active/current marriage AND should be explicitly labeled "فعلی" (current). */
  isCurrentExplicit: boolean;
  /** High-level status classification. */
  kind: 'divorced' | 'deceased_former' | 'current' | 'spouse';
  /** Number of active (non-former) spouses in the provided list. */
  activeCount: number;
  /** 1-based index among active spouses (0 if former). */
  activeIndex: number;
  /** Whether the person has at least one former spouse (divorced or deceased-former). */
  hasFormerSpouse: boolean;
}

/**
 * Checks whether a marriage between two members is recorded as divorced/separated.
 */
export function isMarriageDivorced(
  person: SpouseLike | null | undefined,
  spouse: SpouseLike | null | undefined
): boolean {
  if (!person || !spouse) return false;
  const pId = person.id;
  const sId = spouse.id;
  return Boolean(
    (sId && person.divorcedSpouseIds?.includes(sId)) ||
      (pId && spouse.divorcedSpouseIds?.includes(pId))
  );
}

/**
 * Determines whether `spouse` is a former ("قبلی") or current ("فعلی") spouse of `person`.
 * - Divorced spouses are always former ("قبلی").
 * - Deceased spouses are former ("قبلی") when `person` is alive (whether remarried or not),
 *   or when `person` is deceased but has another living active spouse.
 * - Non-former spouses become explicitly "current" ("فعلی") when there is at least one former
 *   spouse or multiple active spouses.
 */
export function getSpouseRelationStatus(
  person: SpouseLike | null | undefined,
  spouse: SpouseLike | null | undefined,
  allSpouses: Array<SpouseLike | null | undefined> = []
): SpouseRelationStatus {
  const validSpouses = allSpouses.filter((s): s is SpouseLike => Boolean(s));
  const listToInspect = validSpouses.length > 0 ? validSpouses : spouse ? [spouse] : [];

  const isDiv = isMarriageDivorced(person, spouse);
  const personDeceased = Boolean(person?.isDeceased);

  const hasLivingActiveSpouse = listToInspect.some(
    (s) => !isMarriageDivorced(person, s) && !s.isDeceased
  );

  const checkFormer = (s: SpouseLike): { divorced: boolean; deceasedFormer: boolean } => {
    const div = isMarriageDivorced(person, s);
    if (div) return { divorced: true, deceasedFormer: false };
    const sDec = Boolean(s.isDeceased);
    if (sDec && (!personDeceased || hasLivingActiveSpouse)) {
      return { divorced: false, deceasedFormer: true };
    }
    return { divorced: false, deceasedFormer: false };
  };

  const thisStatus = spouse ? checkFormer(spouse) : { divorced: false, deceasedFormer: false };

  let hasFormerSpouse = false;
  const activeSpouses: SpouseLike[] = [];
  for (const s of listToInspect) {
    const st = checkFormer(s);
    if (st.divorced || st.deceasedFormer) {
      hasFormerSpouse = true;
    } else {
      activeSpouses.push(s);
    }
  }

  const activeCount = activeSpouses.length;
  const activeIdx0 = spouse
    ? activeSpouses.findIndex((s) => (spouse.id && s.id ? s.id === spouse.id : s === spouse))
    : -1;
  const activeIndex = activeIdx0 >= 0 ? activeIdx0 + 1 : 0;

  if (thisStatus.divorced) {
    return {
      isFormer: true,
      isDivorced: true,
      isDeceasedFormer: false,
      isCurrentExplicit: false,
      kind: 'divorced',
      activeCount,
      activeIndex: 0,
      hasFormerSpouse: true,
    };
  }
  if (thisStatus.deceasedFormer) {
    return {
      isFormer: true,
      isDivorced: false,
      isDeceasedFormer: true,
      isCurrentExplicit: false,
      kind: 'deceased_former',
      activeCount,
      activeIndex: 0,
      hasFormerSpouse: true,
    };
  }

  const isCurrentExplicit = hasFormerSpouse || activeCount > 1;
  return {
    isFormer: false,
    isDivorced: isDiv,
    isDeceasedFormer: false,
    isCurrentExplicit,
    kind: isCurrentExplicit ? 'current' : 'spouse',
    activeCount,
    activeIndex,
    hasFormerSpouse,
  };
}
