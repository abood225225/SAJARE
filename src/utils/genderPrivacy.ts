/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { AppLanguage, FamilyMember } from '../types';
import { getLocalizedMemberFirstLast, getLocalizedMemberFullName } from './nameTransliteration';
import { isSectionPasscodeRequired, verifySectionPasscode } from './sectionSecurity';

export const GENDER_PRIVACY_STORAGE_KEY = 'family_gender_privacy_unlocked';
export const GENDER_PRIVACY_EVENT = 'shajareh:gender-privacy-changed';
const FALLBACK_PASSCODE = '9095';

export type MaskedRelativeRole = 'mother' | 'grandmother' | 'wife' | 'daughter' | 'sister' | 'lady';

/**
 * Check if the user has already unlocked gender privacy in this session (or if Admin disabled the privacy passcode)
 */
export function isGenderPrivacyUnlocked(): boolean {
  if (typeof window === 'undefined') return false;
  if (!isSectionPasscodeRequired('privacy')) return true;
  try {
    return sessionStorage.getItem(GENDER_PRIVACY_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

/**
 * Set the unlock status in the current session and notify all mounted listeners
 */
export function setGenderPrivacyUnlocked(unlocked: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (unlocked) {
      sessionStorage.setItem(GENDER_PRIVACY_STORAGE_KEY, 'true');
    } else {
      sessionStorage.removeItem(GENDER_PRIVACY_STORAGE_KEY);
    }
    window.dispatchEvent(new CustomEvent(GENDER_PRIVACY_EVENT, { detail: { unlocked } }));
  } catch (err) {
    console.warn('Failed to update privacy storage:', err);
  }
}

/**
 * Reactive React hook that tracks whether gender privacy is currently unlocked
 */
export function useGenderPrivacyUnlocked(): boolean {
  const [unlocked, setUnlocked] = useState<boolean>(() => isGenderPrivacyUnlocked());

  useEffect(() => {
    const sync = () => {
      setUnlocked(isGenderPrivacyUnlocked());
    };
    const handleCustom = (ev: Event) => {
      const detail = (ev as CustomEvent<{ unlocked?: boolean }>)?.detail;
      if (!isSectionPasscodeRequired('privacy')) {
        setUnlocked(true);
        return;
      }
      if (typeof detail?.unlocked === 'boolean') {
        setUnlocked(detail.unlocked);
      } else {
        sync();
      }
    };
    window.addEventListener(GENDER_PRIVACY_EVENT, handleCustom as EventListener);
    window.addEventListener('shajareh-passcode-locks-updated', sync);
    window.addEventListener('storage', sync);
    sync();
    return () => {
      window.removeEventListener(GENDER_PRIVACY_EVENT, handleCustom as EventListener);
      window.removeEventListener('shajareh-passcode-locks-updated', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  return unlocked;
}

/**
 * Verifies entered passcode asynchronously against live server/admin configuration
 */
export async function verifyGenderPasscodeAsync(inputCode: string): Promise<boolean> {
  if (!isSectionPasscodeRequired('privacy')) return true;
  const res = await verifySectionPasscode('privacy', inputCode);
  return Boolean(res.valid);
}

/**
 * Legacy synchronous fallback helper (checks unlock bypass when password removed)
 */
export function verifyGenderPasscode(inputCode: string): boolean {
  if (!isSectionPasscodeRequired('privacy')) return true;
  if (!inputCode) return false;
  return inputCode.trim() === FALLBACK_PASSCODE;
}

/**
 * Detects if a member connects through a mother whose husband/spouse is from outside the family clan/members
 * "کسانی که از طریق مادر وصل میشوند که شوهر بغیر از داخل اعضا دارند"
 */
export function isMotherWithOutsideSpouse(
  mother: FamilyMember | null | undefined,
  allMembers: Record<string, FamilyMember>
): boolean {
  if (!mother || mother.gender !== 'female') return false;

  // Does this mother have children in the tree?
  const children = Object.values(allMembers).filter((c) => c.motherId === mother.id);
  if (children.length === 0) return false;

  const isExternalFather = (father: FamilyMember | null | undefined): boolean => {
    if (!father) return true;
    // External spouse ID pattern (e.g. m_sp_...) without parents in the tree
    if (father.id.startsWith('m_sp_') && !father.fatherId && !father.motherId) {
      return true;
    }
    // Father has no parents in the tree, and differs from mother's clan/surname
    if (!father.fatherId && !father.motherId) {
      const fClan = (father.clan || '').trim();
      const mClan = (mother.clan || '').trim();
      if (fClan && mClan && fClan !== mClan) return true;

      const fLast = (father.lastName || '').trim();
      const mLast = (mother.lastName || '').trim();
      if (fLast && mLast && fLast !== mLast) return true;
    }
    return false;
  };

  // If any child has no recorded father in tree, this child connects solely via the mother
  if (children.some((c) => !c.fatherId || !allMembers[c.fatherId])) {
    // Check if mother has a single inside-tree spouse that wasn't linked to the child yet
    const sIds = mother.spouseIds && mother.spouseIds.length > 0 ? mother.spouseIds : (mother.spouseId ? [mother.spouseId] : []);
    const validSpouses = sIds.map((id) => allMembers[id]).filter(Boolean);
    if (validSpouses.length === 0) return true;
    if (validSpouses.some((sp) => isExternalFather(sp))) return true;
  }

  // Check all children's recorded fathers
  for (const child of children) {
    if (child.fatherId && allMembers[child.fatherId]) {
      if (isExternalFather(allMembers[child.fatherId])) return true;
    }
  }

  // Check all of the mother's recorded spouses
  const allSpouseIds = new Set<string>(mother.spouseIds || []);
  if (mother.spouseId) allSpouseIds.add(mother.spouseId);
  for (const spId of allSpouseIds) {
    const sp = allMembers[spId];
    if (sp && isExternalFather(sp)) return true;
  }

  return false;
}

/**
 * Checks if a child member connects to the tree primarily via their mother whose husband is outside
 */
export function isChildOfMaternalOutsideLink(
  child: FamilyMember | null | undefined,
  allMembers: Record<string, FamilyMember>
): boolean {
  if (!child || !child.motherId) return false;
  const mother = allMembers[child.motherId];
  return isMotherWithOutsideSpouse(mother, allMembers);
}

/**
 * Single source of truth: returns true when gender privacy is locked AND the member is female
 * (or a mother with outside spouse), so her name and sensitive identity details must be hidden.
 */
export function isFemaleMemberLocked(
  member: FamilyMember | null | undefined,
  allMembers: Record<string, FamilyMember> | undefined,
  isUnlocked: boolean
): boolean {
  if (!member || isUnlocked) return false;
  if (member.gender === 'female') return true;
  return allMembers ? isMotherWithOutsideSpouse(member, allMembers) : false;
}

/**
 * Returns a localized, respectful masked label for a protected female relative
 */
export function getMaskedRelativeLabel(
  role: MaskedRelativeRole = 'lady',
  lang: AppLanguage = 'fa',
  withProtectedTag = true
): string {
  const tag =
    lang === 'en' ? ' (Protected)' : lang === 'ar' ? ' (اسم محفوظ)' : ' (نام محفوظ)';
  const suffix = withProtectedTag ? tag : '';

  const labels: Record<MaskedRelativeRole, { fa: string; ar: string; en: string }> = {
    mother: {
      fa: 'والده محترمه',
      ar: 'الوالدة المحترمة',
      en: 'Respected Mother',
    },
    grandmother: {
      fa: 'جده محترمه',
      ar: 'الجدة المحترمة',
      en: 'Respected Grandmother',
    },
    wife: {
      fa: 'همسر محترمه',
      ar: 'الزوجة المحترمة',
      en: 'Respected Spouse',
    },
    daughter: {
      fa: 'دختر گرامی',
      ar: 'الابنة الكريمة',
      en: 'Daughter',
    },
    sister: {
      fa: 'خواهر محترمه',
      ar: 'الأخت المحترمة',
      en: 'Sister',
    },
    lady: {
      fa: 'بانوی محترمه',
      ar: 'السيدة المحترمة',
      en: 'Respected Lady',
    },
  };

  return `${labels[role][lang]}${suffix}`;
}

/**
 * Formats a member's full display name respecting female privacy masking when locked
 */
export function getDisplayMemberName(
  member: FamilyMember | null | undefined,
  allMembers: Record<string, FamilyMember> | undefined,
  isUnlocked: boolean,
  lang: AppLanguage = 'fa',
  role: MaskedRelativeRole = 'lady',
  withProtectedTag = true
): string {
  if (!member) {
    return lang === 'en' ? 'Unknown' : lang === 'ar' ? 'غير معروف' : 'نامشخص';
  }
  if (isFemaleMemberLocked(member, allMembers, isUnlocked)) {
    return getMaskedRelativeLabel(role, lang, withProtectedTag);
  }
  return getLocalizedMemberFullName(member, lang) || getMaskedRelativeLabel(role, lang, false);
}

/**
 * Formats a mother's display name respecting privacy masking when locked
 */
export function getMaskedMotherName(
  mother: FamilyMember | null | undefined,
  allMembers: Record<string, FamilyMember>,
  isUnlocked: boolean,
  lang: AppLanguage = 'fa'
): string {
  const unregistered = lang === 'en' ? 'Not recorded' : lang === 'ar' ? 'غير مسجل' : 'ثبت‌نشده';
  const fallbackMother = getMaskedRelativeLabel('mother', lang, false);

  if (!mother) return unregistered;
  if (isFemaleMemberLocked(mother, allMembers, isUnlocked)) {
    return getMaskedRelativeLabel('mother', lang, true);
  }

  const { firstName, lastName } = getLocalizedMemberFirstLast(mother, lang);
  return `${firstName} ${lastName}`.trim() || fallbackMother;
}
