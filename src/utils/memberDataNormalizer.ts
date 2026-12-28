/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { FamilyMember } from '../types';

/**
 * Common Persian & Arabic female names to automatically infer female gender
 * if an imported record has blank, missing, or unspecified gender.
 */
const COMMON_FEMALE_NAMES = new Set([
  'فاطمه', 'زهرا', 'مریم', 'خدیجه', 'عایشه', 'زینب', 'سکینه', 'کلثوم', 'سلیمه', 'حبیبه',
  'طاهره', 'صدیقه', 'آمنه', 'معصومه', 'رباب', 'رقیه', 'صفیه', 'حلیمه', 'صالحه', 'مرضیه',
  'راضیه', 'طیبه', 'عاطفه', 'هاجر', 'حوا', 'آسیه', 'سوسن', 'نسیم', 'مژگان', 'مژده',
  'گیتی', 'نگار', 'نگین', 'شقایق', 'یاسمن', 'فاطیما', 'ملیکا', 'مهدیه', 'انسیه', 'فضه',
  'عصمت', 'عفت', 'اشرف', 'اکرم', 'اعظم', 'کبری', 'صغری', 'بتول', 'عطیه', 'وجیهه',
  'فهیمه', 'حمیده', 'منیره', 'ملیحه', 'فرح', 'فرحناز', 'شکوه', 'کوکب', 'شوکت', 'طلعت',
  'عزت', 'عشرت', 'حشمت', 'زبیده', 'ام‌کلثوم', 'نجمه', 'نیره', 'نوریه', 'قدسیه', 'نرجس',
  'حکیمه', 'محبوبه', 'منصوره', 'نصیبه', 'فرخنده', 'گوهر', 'خورشید', 'پری', 'شیرین', 'لیلی',
  'خاتون', 'بی‌بی', 'سعاد', 'شهربانو', 'ماه‌بانو', 'جهان‌بانو', 'گل‌بانو', 'پروین', 'نسرین',
  'رویا', 'سارا', 'لیلا', 'مینا', 'مهسا', 'مهین', 'ثریا', 'پروانه', 'فریبا', 'شیوا', 'شیدا',
  'پریسا', 'الهام', 'ندا', 'نوشین', 'آتنا', 'حدیث', 'بهار', 'حوریه', 'طلیعه', 'صباح',
  'تاج‌ماه', 'ماه‌پری', 'شمس‌الضحی', 'بلقیس', 'گل‌خاتون', 'بی‌بی‌گل', 'بی‌بی‌جان', 'نازنین',
  'مهناز', 'شهناز', 'فرشته', 'سمیرا', 'سمیه', 'سحر', 'سیده', 'سیده‌زهرا', 'سیده‌فاطمه', 'سیده‌مریم',
  'طوبی', 'جمیله', 'عمرانه', 'افتخار', 'فخرالزمان', 'ام‌سلمه', 'ام‌البنین', 'عمه', 'خاله'
]);

/**
 * Checks whether a given first name or full name is typically female.
 */
export function isLikelyFemaleName(name?: string | null): boolean {
  if (!name || typeof name !== 'string') return false;
  const clean = name.trim().toLowerCase();
  if (!clean) return false;

  // Direct set lookup
  if (COMMON_FEMALE_NAMES.has(clean)) return true;

  // Split tokens (handles "فاطمه سلطان", "بی‌بی مریم", "زهرا خانم")
  const tokens = clean.split(/[\s_\-]+/);
  for (const token of tokens) {
    if (COMMON_FEMALE_NAMES.has(token)) return true;
  }

  // Common female honorific prefixes or suffixes
  if (
    clean.includes('خانم') ||
    clean.includes('بانو') ||
    clean.includes('بی‌بی') ||
    clean.includes('خاتون') ||
    clean.includes('دوشیزه') ||
    clean.includes('زوجه')
  ) {
    return true;
  }

  return false;
}

/**
 * Robust normalizer for family member data from any source (initial_data.json, backups, exports, GEDCOM JSON, CSV JSON).
 * Handles:
 * 1. Array format: FamilyMember[]
 * 2. Dictionary format: Record<string, FamilyMember>
 * 3. Wrapped backup format: { timestamp: ..., members: ... } or { data: ... } or { family: ... } or { tree: ... }
 * 4. Persian and English property keys (نام، نام خانوادگی، جنسیت، شناسه پدر، شناسه مادر، شناسه همسر، etc.)
 * 5. Full detection of women and female gender from:
 *    - Explicit gender: 'female', 'f', 'زن', 'خانم', 'بانو', 'دختر', 'مؤنث', 'مونث', 'مادر', 'همسر', 'زوجه'
 *    - Property aliases: sex, jensiat, جنسیت, genderCode (2 = female), isFemale: true
 *    - Female names dictionary (فاطمه, زهرا, خدیجه, عایشه, سعاد, etc.)
 *    - Child references (any member referenced as motherId is guaranteed female)
 * 6. Nested hierarchical spouses, wives, and children:
 *    - raw.wives, raw.spouses, raw.همسران (arrays)
 *    - raw.wife, raw.spouse, raw.همسر (single object or string)
 * 7. Complete bidirectional spouse linkages for multi-wives and single couples.
 */
export function normalizeFamilyMembers(
  rawData: any,
  options: { synthesizeMissingRelatives?: boolean } = {}
): Record<string, FamilyMember> {
  const { synthesizeMissingRelatives = true } = options;
  if (!rawData) return {};

  let data = rawData;

  // 1. Handle JSON string input
  if (typeof data === 'string') {
    try {
      data = JSON.parse(data);
    } catch (e) {
      console.warn('[normalizeFamilyMembers] Failed to parse JSON string:', e);
      return {};
    }
  }

  if (!data || typeof data !== 'object') return {};

  // 2. Unwrap common wrapper objects
  if (data.members && (typeof data.members === 'object' || Array.isArray(data.members))) {
    data = data.members;
  } else if (data.data && (typeof data.data === 'object' || Array.isArray(data.data))) {
    data = data.data;
  } else if (data.family && (typeof data.family === 'object' || Array.isArray(data.family))) {
    data = data.family;
  } else if (data.tree && (typeof data.tree === 'object' || Array.isArray(data.tree))) {
    data = data.tree;
  } else if (data.persons && (typeof data.persons === 'object' || Array.isArray(data.persons))) {
    data = data.persons;
  }

  const result: Record<string, FamilyMember> = {};

  const sanitizeString = (val: any): string | undefined => {
    if (val === undefined || val === null) return undefined;
    const str = String(val).trim();
    return str.length > 0 ? str : undefined;
  };

  /**
   * Comprehensive gender sanitizer:
   * Inspects all possible gender fields (gender, sex, jensiat, جنسیت, type, role, isFemale)
   * and falls back to female name inference before defaulting to male.
   * Also tracks whether gender was explicitly/recognizably provided vs silently defaulted.
   */
  const resolveGender = (
    rawMember: any,
    firstName?: string,
    lastName?: string
  ): { gender: 'male' | 'female'; isImplicitDefault: boolean } => {
    // 1. Direct booleans
    if (rawMember.isFemale === true || rawMember.female === true || rawMember.isWoman === true) {
      return { gender: 'female', isImplicitDefault: false };
    }
    if (rawMember.isMale === true || rawMember.male === true) {
      return { gender: 'male', isImplicitDefault: false };
    }

    // 1.5. Detect female ID prefixes/markers (e.g. f_abdalrahman_sp, f_rashed_sp, _wife, _sp)
    const rawId = String(rawMember.id || rawMember._id || rawMember.key || '').toLowerCase();
    if (rawId.startsWith('f_') || rawId.includes('_wife') || rawId.includes('female')) {
      return { gender: 'female', isImplicitDefault: false };
    }

    // 2. Collect any raw value from all possible property keys
    const rawVal =
      rawMember.gender ??
      rawMember.sex ??
      rawMember.jensiat ??
      rawMember['جنسیت'] ??
      rawMember.genderCode ??
      rawMember.sexCode ??
      rawMember.type ??
      rawMember.role ??
      rawMember['نوع'];

    if (rawVal !== undefined && rawVal !== null) {
      // Handle numeric GEDCOM codes: 1 = male, 2 = female
      if (rawVal === 2 || rawVal === '2') {
        return { gender: 'female', isImplicitDefault: false };
      }
      if (rawVal === 1 || rawVal === '1') {
        return { gender: 'male', isImplicitDefault: false };
      }

      const str = String(rawVal).toLowerCase().trim();
      if (
        str === 'female' ||
        str === 'f' ||
        str === 'woman' ||
        str === 'w' ||
        str === 'girl' ||
        str === 'زن' ||
        str === 'خانم' ||
        str === 'بانو' ||
        str === 'دختر' ||
        str === 'مؤنث' ||
        str === 'مونث' ||
        str === 'مادر' ||
        str === 'همسر' ||
        str === 'زوجه' ||
        str === 'زنانه' ||
        str === 'کدبانو' ||
        str === 'wife' ||
        str === 'mother'
      ) {
        return { gender: 'female', isImplicitDefault: false };
      }

      if (
        str === 'male' ||
        str === 'm' ||
        str === 'man' ||
        str === 'boy' ||
        str === 'مرد' ||
        str === 'آقا' ||
        str === 'پسر' ||
        str === 'مذکر' ||
        str === 'پدر' ||
        str === 'شوهر' ||
        str === 'husband' ||
        str === 'father'
      ) {
        return { gender: 'male', isImplicitDefault: false };
      }
    }

    // 3. If gender not explicitly specified, check name against female names dictionary
    if (
      isLikelyFemaleName(firstName) ||
      isLikelyFemaleName(lastName) ||
      isLikelyFemaleName(rawMember.name) ||
      isLikelyFemaleName(rawMember.fullName)
    ) {
      return { gender: 'female', isImplicitDefault: false };
    }

    return { gender: 'male', isImplicitDefault: true };
  };

  const implicitDefaultGenderIds = new Set<string>();
  let syntheticIdCounter = 1;

  const processMember = (rawMember: any, fallbackId?: string) => {
    if (!rawMember || typeof rawMember !== 'object') return;

    // Resolve member ID across English & Persian keys
    const memberId =
      sanitizeString(rawMember.id) ||
      sanitizeString(rawMember._id) ||
      sanitizeString(rawMember.key) ||
      sanitizeString(rawMember.memberId) ||
      sanitizeString(rawMember['شناسه']) ||
      sanitizeString(rawMember['کد']) ||
      sanitizeString(rawMember['ردیف']) ||
      sanitizeString(rawMember['شماره']) ||
      fallbackId;

    if (!memberId) return;

    // Extract first and last name with wide compatibility (English & Persian)
    let firstName =
      sanitizeString(rawMember.firstName) ||
      sanitizeString(rawMember.name) ||
      sanitizeString(rawMember.first_name) ||
      sanitizeString(rawMember.givenName) ||
      sanitizeString(rawMember['نام']) ||
      sanitizeString(rawMember['اسم']) ||
      sanitizeString(rawMember['نام کوچک']) ||
      sanitizeString(rawMember['نام_کوچک']) ||
      '';

    let lastName =
      sanitizeString(rawMember.lastName) ||
      sanitizeString(rawMember.family) ||
      sanitizeString(rawMember.last_name) ||
      sanitizeString(rawMember.surname) ||
      sanitizeString(rawMember['نام خانوادگی']) ||
      sanitizeString(rawMember['نام_خانوادگی']) ||
      sanitizeString(rawMember['فامیل']) ||
      sanitizeString(rawMember['فامیلی']) ||
      sanitizeString(rawMember['شهرت']) ||
      '';

    // Full name splitting if separate firstName and lastName are missing
    const fullName =
      sanitizeString(rawMember.fullName) ||
      sanitizeString(rawMember.full_name) ||
      sanitizeString(rawMember['نام کامل']) ||
      sanitizeString(rawMember['نام_کامل']) ||
      sanitizeString(rawMember['نام و نام خانوادگی']) ||
      sanitizeString(rawMember['نام_و_نام_خانوادگی']);

    if ((!firstName || firstName === lastName) && fullName) {
      const parts = fullName.split(/\s+/);
      if (parts.length > 1) {
        firstName = parts[0];
        lastName = parts.slice(1).join(' ');
      } else {
        firstName = fullName;
      }
    }

    // Skip non-member metadata records that accidentally appear in JSON
    const rawGenderIndicator = rawMember.gender || rawMember.sex || rawMember['جنسیت'] || rawMember.jensiat;
    const rawParentIndicator = rawMember.fatherId || rawMember.motherId || rawMember['پدر'] || rawMember['مادر'] || rawMember.spouseId || rawMember['همسر'];
    if (!firstName && !lastName && !rawGenderIndicator && !rawParentIndicator && !rawMember.bio) {
      return;
    }

    const fatherId =
      sanitizeString(rawMember.fatherId) ||
      sanitizeString(rawMember.father_id) ||
      sanitizeString(rawMember.father) ||
      sanitizeString(rawMember.parentId) ||
      sanitizeString(rawMember['شناسه پدر']) ||
      sanitizeString(rawMember['شناسه_پدر']) ||
      sanitizeString(rawMember['کد پدر']) ||
      sanitizeString(rawMember['پدر']);

    const motherId =
      sanitizeString(rawMember.motherId) ||
      sanitizeString(rawMember.mother_id) ||
      sanitizeString(rawMember.mother) ||
      sanitizeString(rawMember['شناسه مادر']) ||
      sanitizeString(rawMember['شناسه_مادر']) ||
      sanitizeString(rawMember['کد مادر']) ||
      sanitizeString(rawMember['مادر']);

    const spouseId =
      sanitizeString(rawMember.spouseId) ||
      sanitizeString(rawMember.spouse_id) ||
      sanitizeString(rawMember.husbandId) ||
      sanitizeString(rawMember.wifeId) ||
      sanitizeString(rawMember['شناسه همسر']) ||
      sanitizeString(rawMember['شناسه_همسر']) ||
      sanitizeString(rawMember['کد همسر']) ||
      sanitizeString(rawMember['همسر']) ||
      sanitizeString(rawMember['شوهر']) ||
      sanitizeString(rawMember['زوج']) ||
      sanitizeString(rawMember['زوجه']);

    // Collect spouse IDs
    const rawSpouseIds: string[] = [];
    const collectSpouse = (sVal: any) => {
      const sStr = sanitizeString(sVal);
      if (sStr && sStr !== memberId && !rawSpouseIds.includes(sStr)) {
        rawSpouseIds.push(sStr);
      }
    };

    if (Array.isArray(rawMember.spouseIds)) {
      rawMember.spouseIds.forEach(collectSpouse);
    } else if (typeof rawMember.spouseIds === 'string') {
      rawMember.spouseIds.split(/[,;\s]+/).forEach(collectSpouse);
    }

    if (Array.isArray(rawMember['همسران'])) {
      rawMember['همسران'].forEach(collectSpouse);
    }

    if (spouseId) {
      collectSpouse(spouseId);
    }

    const sanitizeBoolean = (val: any): boolean => {
      if (val === true || val === 1 || val === '1') return true;
      if (typeof val === 'string') {
        const lower = val.toLowerCase().trim();
        return ['true', 'yes', 'بله', 'مرحوم', 'وفات', 'فوت شده', 'شهید'].includes(lower);
      }
      return false;
    };

    const isDeceased = sanitizeBoolean(rawMember.isDeceased ?? rawMember['فوت شده'] ?? rawMember['مرحوم']);
    const isRoot = sanitizeBoolean(rawMember.isRoot);
    const isSayyid = sanitizeBoolean(rawMember.isSayyid) || (firstName ? firstName.startsWith('سید') : false);

    const { gender, isImplicitDefault } = resolveGender(rawMember, firstName, lastName);
    if (isImplicitDefault) {
      implicitDefaultGenderIds.add(memberId);
    } else {
      implicitDefaultGenderIds.delete(memberId);
    }

    const member: FamilyMember = {
      ...rawMember,
      id: memberId,
      firstName: firstName || 'نامشخص',
      lastName: lastName,
      gender,
      isDeceased,
      birthDate: sanitizeString(rawMember.birthDate ?? rawMember['تاریخ تولد'] ?? rawMember['تولد']),
      deathDate: sanitizeString(rawMember.deathDate ?? rawMember['تاریخ وفات'] ?? rawMember['وفات']),
      birthPlace: sanitizeString(rawMember.birthPlace ?? rawMember['محل تولد']),
      deathPlace: sanitizeString(rawMember.deathPlace ?? rawMember['محل وفات'] ?? rawMember['محل فوت']),
      currentResidence: sanitizeString(rawMember.currentResidence ?? rawMember['محل سکونت']),
      occupation: sanitizeString(rawMember.occupation ?? rawMember['شغل']),
      bio: sanitizeString(rawMember.bio ?? rawMember.notes ?? rawMember['بیوگرافی'] ?? rawMember['توضیحات']),
      notes: sanitizeString(rawMember.notes ?? rawMember['یادداشت']),
      clan: sanitizeString(rawMember.clan ?? rawMember['خاندان']),
      fatherId: fatherId && fatherId !== memberId ? fatherId : undefined,
      motherId: motherId && motherId !== memberId ? motherId : undefined,
      spouseId: rawSpouseIds[0] || undefined,
      spouseIds: rawSpouseIds.length > 0 ? rawSpouseIds : undefined,
      divorcedSpouseIds: Array.isArray(rawMember.divorcedSpouseIds) ? rawMember.divorcedSpouseIds.filter(Boolean) : undefined,
      isRoot,
      isSayyid,
      photoUrl: sanitizeString(rawMember.photoUrl ?? rawMember['عکس']),
    };

    result[memberId] = member;

    // ------------------------------------------------------------------------
    // Nested Extraction 1: Hierarchical spouses / wives arrays
    // Supports: rawMember.spouses, rawMember.wives, rawMember['همسران']
    // ------------------------------------------------------------------------
    const nestedSpouseArray = rawMember.spouses || rawMember.wives || rawMember['همسران'];
    if (Array.isArray(nestedSpouseArray)) {
      nestedSpouseArray.forEach((spItem: any, idx: number) => {
        if (spItem && typeof spItem === 'object') {
          const spFallbackId = sanitizeString(spItem.id) || `${memberId}_sp${idx + 1}`;
          const spWithPartner = { ...spItem };
          if (!spWithPartner.spouseId && !spWithPartner.spouseIds) {
            spWithPartner.spouseId = memberId;
          }
          // If the parent is male, the spouse is explicitly female
          if (!spWithPartner.gender && !spWithPartner.sex && member.gender === 'male') {
            spWithPartner.gender = 'female';
          }
          processMember(spWithPartner, spFallbackId);
          const resolvedSpId = sanitizeString(spItem.id) || spFallbackId;
          if (resolvedSpId && !rawSpouseIds.includes(resolvedSpId)) {
            rawSpouseIds.push(resolvedSpId);
            member.spouseIds = rawSpouseIds;
            member.spouseId = rawSpouseIds[0];
          }
        } else if (typeof spItem === 'string' && spItem.trim()) {
          // Spouse listed as simple string name (e.g. wives: ["خدیجه صدیقی"])
          const wifeName = spItem.trim();
          const wifeId = `${memberId}_wife_${idx + 1}`;
          const wifeMember: FamilyMember = {
            id: wifeId,
            firstName: wifeName,
            lastName: member.lastName || '',
            gender: 'female',
            spouseId: memberId,
            spouseIds: [memberId],
            isDeceased: false,
            bio: `همسر ${member.firstName} ${member.lastName}`.trim(),
          };
          result[wifeId] = wifeMember;
          if (!rawSpouseIds.includes(wifeId)) {
            rawSpouseIds.push(wifeId);
            member.spouseIds = rawSpouseIds;
            member.spouseId = rawSpouseIds[0];
          }
        }
      });
    }

    // ------------------------------------------------------------------------
    // Nested Extraction 2: Single wife or spouse object or string
    // Supports: rawMember.wife, rawMember.spouse, rawMember['همسر'], rawMember['زوجه']
    // ------------------------------------------------------------------------
    const singleSpouse = rawMember.wife || rawMember.spouse || rawMember['همسر'] || rawMember['زوجه'];
    if (singleSpouse) {
      if (typeof singleSpouse === 'object') {
        const spFallbackId = sanitizeString(singleSpouse.id) || `${memberId}_wife`;
        const spWithPartner = { ...singleSpouse };
        if (!spWithPartner.spouseId) spWithPartner.spouseId = memberId;
        if (!spWithPartner.gender && !spWithPartner.sex && member.gender === 'male') {
          spWithPartner.gender = 'female';
        }
        processMember(spWithPartner, spFallbackId);
        const resolvedSpId = sanitizeString(singleSpouse.id) || spFallbackId;
        if (resolvedSpId && !rawSpouseIds.includes(resolvedSpId)) {
          rawSpouseIds.push(resolvedSpId);
          member.spouseIds = rawSpouseIds;
          member.spouseId = rawSpouseIds[0];
        }
      } else if (typeof singleSpouse === 'string' && singleSpouse.trim()) {
        const spName = singleSpouse.trim();
        // Check if spName is already an ID of an existing member
        if (!result[spName]) {
          const wifeId = `${memberId}_wife`;
          const wifeMember: FamilyMember = {
            id: wifeId,
            firstName: spName,
            lastName: member.lastName || '',
            gender: 'female',
            spouseId: memberId,
            spouseIds: [memberId],
            isDeceased: false,
            bio: `همسر ${member.firstName} ${member.lastName}`.trim(),
          };
          result[wifeId] = wifeMember;
          if (!rawSpouseIds.includes(wifeId)) {
            rawSpouseIds.push(wifeId);
            member.spouseIds = rawSpouseIds;
            member.spouseId = rawSpouseIds[0];
          }
        }
      }
    }

    // ------------------------------------------------------------------------
    // Nested Extraction 3: Hierarchical children array
    // Supports: rawMember.children, rawMember['فرزندان']
    // ------------------------------------------------------------------------
    const nestedChildren = rawMember.children || rawMember['فرزندان'];
    if (Array.isArray(nestedChildren)) {
      nestedChildren.forEach((childItem: any, idx: number) => {
        if (childItem && typeof childItem === 'object') {
          const childFallbackId = sanitizeString(childItem.id) || `${memberId}_c${idx + 1}`;
          const childWithParent = { ...childItem };
          if (member.gender === 'female') {
            if (!childWithParent.motherId && !childWithParent['مادر']) childWithParent.motherId = memberId;
          } else {
            if (!childWithParent.fatherId && !childWithParent['پدر']) childWithParent.fatherId = memberId;
            // If father has a single spouse, automatically link as mother
            if (rawSpouseIds.length === 1 && !childWithParent.motherId) {
              childWithParent.motherId = rawSpouseIds[0];
            }
          }
          processMember(childWithParent, childFallbackId);
        }
      });
    }
  };

  // 3. Process either Array or Dictionary
  if (Array.isArray(data)) {
    data.forEach((item, index) => {
      processMember(item, `m_${index + 1}`);
    });
  } else {
    Object.entries(data).forEach(([key, val]) => {
      // Skip known top-level metadata keys
      const lowerKey = key.toLowerCase();
      if (
        ['timestamp', 'version', 'exportdate', 'author', 'description', 'count', 'checksum'].includes(lowerKey) &&
        (typeof val === 'number' || typeof val === 'string')
      ) {
        return;
      }
      processMember(val, key);
    });
  }

  // --------------------------------------------------------------------------
  // Post-Processing Pass 1: Pre-clean duplicate/self parents, then deduce parent gender
  // --------------------------------------------------------------------------
  Object.values(result).forEach((m) => {
    if (m.fatherId === m.id) m.fatherId = undefined;
    if (m.motherId === m.id) m.motherId = undefined;
    if (m.fatherId && m.motherId && m.fatherId === m.motherId) {
      const parent = result[m.fatherId];
      if (parent && parent.gender === 'female' && !implicitDefaultGenderIds.has(parent.id)) {
        m.fatherId = undefined;
      } else {
        m.motherId = undefined;
      }
    }
  });

  const knownMotherIds = new Set<string>();
  const knownFatherIds = new Set<string>();
  Object.values(result).forEach((m) => {
    if (m.motherId && result[m.motherId]) {
      knownMotherIds.add(m.motherId);
    }
    if (m.fatherId && result[m.fatherId]) {
      knownFatherIds.add(m.fatherId);
    }
  });

  knownMotherIds.forEach((mId) => {
    if (result[mId]) {
      result[mId].gender = 'female';
      implicitDefaultGenderIds.delete(mId);
    }
  });

  knownFatherIds.forEach((fId) => {
    if (result[fId] && !knownMotherIds.has(fId)) {
      if (implicitDefaultGenderIds.has(fId)) {
        result[fId].gender = 'male';
      }
      implicitDefaultGenderIds.delete(fId);
    }
  });

  // --------------------------------------------------------------------------
  // Post-Processing Pass 1.5: Synthesize missing mother nodes from children (only for external backups/imports)
  // --------------------------------------------------------------------------
  if (synthesizeMissingRelatives) {
    Object.values(result).forEach((child) => {
      if (child.motherId && !result[child.motherId]) {
        const mId = child.motherId;
        const father = child.fatherId && result[child.fatherId] ? result[child.fatherId] : null;
        let motherFirstName = mId;
        if (mId.startsWith('f_') || mId.startsWith('m_')) {
          motherFirstName = father ? `همسر ${father.firstName}` : 'بانو';
        }
        result[mId] = {
          id: mId,
          firstName: motherFirstName,
          lastName: child.lastName || (father ? father.lastName : '') || '',
          gender: 'female',
          isDeceased: false,
          spouseId: child.fatherId || undefined,
          spouseIds: child.fatherId ? [child.fatherId] : undefined,
          bio: `مادر ${child.firstName} ${child.lastName || ''}`.trim(),
        };
        knownMotherIds.add(mId);
      }
    });
  }

  // --------------------------------------------------------------------------
  // Post-Processing Pass 2: Synthesize missing spouses (when requested) &
  // infer omitted spouse gender before structural validation.
  // --------------------------------------------------------------------------
  Object.values(result).forEach((m) => {
    const allSpouseIds = new Set<string>();
    if (Array.isArray(m.spouseIds)) {
      m.spouseIds.forEach((s) => s && s !== m.id && allSpouseIds.add(s));
    }
    if (m.spouseId && m.spouseId !== m.id) {
      allSpouseIds.add(m.spouseId);
    }

    allSpouseIds.forEach((sId) => {
      if (!result[sId]) {
        if (!synthesizeMissingRelatives) {
          return;
        }
        const isSpouseFemale = m.gender === 'male';
        let spouseFirstName = sId;
        if (sId.startsWith('f_') || sId.startsWith('m_')) {
          spouseFirstName = isSpouseFemale ? `همسر ${m.firstName}` : 'همسر';
        }
        result[sId] = {
          id: sId,
          firstName: spouseFirstName,
          lastName: m.lastName || '',
          gender: isSpouseFemale ? 'female' : (isLikelyFemaleName(sId) ? 'female' : 'male'),
          spouseId: m.id,
          spouseIds: [m.id],
          isDeceased: false,
          bio: `همسر ${m.firstName} ${m.lastName || ''}`.trim(),
        };
      }

      const sp = result[sId];
      if (sp) {
        if (
          m.gender === 'male' &&
          !implicitDefaultGenderIds.has(m.id) &&
          (sp.gender !== 'male' || (implicitDefaultGenderIds.has(sp.id) && !knownFatherIds.has(sp.id)))
        ) {
          sp.gender = 'female';
          implicitDefaultGenderIds.delete(sp.id);
        } else if (
          m.gender === 'female' &&
          !implicitDefaultGenderIds.has(m.id) &&
          implicitDefaultGenderIds.has(sp.id) &&
          !knownMotherIds.has(sp.id)
        ) {
          sp.gender = 'male';
          implicitDefaultGenderIds.delete(sp.id);
        } else if (isLikelyFemaleName(sp.firstName) || isLikelyFemaleName(sp.lastName)) {
          sp.gender = 'female';
          implicitDefaultGenderIds.delete(sp.id);
        }
      }
    });
  });

  // --------------------------------------------------------------------------
  // Post-Processing Pass 3: Validation & Repair Layer
  // Detects and repairs circular parent-child dependencies and inconsistent marriage links.
  // --------------------------------------------------------------------------
  validateAndRepairFamilyTree(result, {
    removeDanglingSpouses: !synthesizeMissingRelatives,
    implicitDefaultGenderIds,
    knownFatherIds,
    knownMotherIds,
  });

  return result;
}

export type ValidationIssueType =
  | 'self_parent'
  | 'circular_lineage'
  | 'self_marriage'
  | 'dangling_spouse'
  | 'parent_child_marriage_conflict'
  | 'same_gender_marriage'
  | 'one_way_marriage'
  | 'orphan_divorce'
  | 'one_way_divorce'
  | 'primary_spouse_mismatch'
  | 'detached_child_conflict';

export interface ValidationIssue {
  type: ValidationIssueType;
  memberId: string;
  relatedId?: string;
  repaired: boolean;
  detail: string;
}

export interface ValidationReport {
  issues: ValidationIssue[];
  repairedCount: number;
  circularLinksBroken: number;
  marriageLinksRepaired: number;
}

function extractComparableBirthYear(member?: FamilyMember | null): number | null {
  if (!member) return null;
  const raw =
    member.birthDate ||
    member.birthDateShamsi ||
    member.birthDateGregorian ||
    member.birthDateQamari;
  if (!raw) return null;
  const normalized = String(raw)
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  const m = normalized.match(/(\d{4})/);
  return m ? parseInt(m[1], 10) : null;
}

/**
 * Validation and self-healing layer for family tree records.
 * Mutates `members` in place to detect and repair:
 *  1. Self-parenting & identical fatherId/motherId
 *  2. Circular dependencies in fatherId / motherId ancestor chains (breaks chronologic/root-violating or back edges)
 *  3. Inconsistent marriage links (self-marriage, dangling spouses, parent-child marriage conflict,
 *     same-gender marriage conflicts, one-way marriage links, orphan/asymmetric divorcedSpouseIds,
 *     primary spouseId sync, and conflicting isNotFromSpouse flags).
 */
export function validateAndRepairFamilyTree(
  members: Record<string, FamilyMember>,
  options: {
    removeDanglingSpouses?: boolean;
    implicitDefaultGenderIds?: Set<string>;
    knownFatherIds?: Set<string>;
    knownMotherIds?: Set<string>;
    reportLog?: boolean;
  } = {}
): ValidationReport {
  const issues: ValidationIssue[] = [];
  if (!members || typeof members !== 'object') {
    return { issues, repairedCount: 0, circularLinksBroken: 0, marriageLinksRepaired: 0 };
  }

  const {
    removeDanglingSpouses = true,
    implicitDefaultGenderIds,
    knownFatherIds,
    knownMotherIds,
    reportLog = true,
  } = options;

  let circularLinksBroken = 0;
  let marriageLinksRepaired = 0;

  // --------------------------------------------------------------------------
  // Step 1: Repair self-parenting & duplicate fatherId === motherId
  // --------------------------------------------------------------------------
  Object.values(members).forEach((m) => {
    if (!m || !m.id) return;
    if (m.fatherId === m.id) {
      m.fatherId = undefined;
      circularLinksBroken++;
      issues.push({
        type: 'self_parent',
        memberId: m.id,
        relatedId: m.id,
        repaired: true,
        detail: `Removed self-referential fatherId on ${m.id}`,
      });
    }
    if (m.motherId === m.id) {
      m.motherId = undefined;
      circularLinksBroken++;
      issues.push({
        type: 'self_parent',
        memberId: m.id,
        relatedId: m.id,
        repaired: true,
        detail: `Removed self-referential motherId on ${m.id}`,
      });
    }
    if (m.fatherId && m.motherId && m.fatherId === m.motherId) {
      const parent = members[m.fatherId];
      if (parent?.gender === 'female') {
        m.fatherId = undefined;
      } else {
        m.motherId = undefined;
      }
      circularLinksBroken++;
      issues.push({
        type: 'self_parent',
        memberId: m.id,
        relatedId: parent?.id,
        repaired: true,
        detail: `Cleared duplicate fatherId === motherId (${parent?.id}) on ${m.id}`,
      });
    }
  });

  // --------------------------------------------------------------------------
  // Step 2: Detect & break ALL circular parent-child dependencies (iterative 3-color DFS)
  // Edges point child -> parent (fatherId, motherId). Repeats until graph is 100% DAG.
  // --------------------------------------------------------------------------
  interface ParentEdge {
    childId: string;
    field: 'fatherId' | 'motherId';
    parentId: string;
  }

  const allMemberIds = Object.keys(members);
  const maxPasses = Math.max(allMemberIds.length * 2 + 5, 10);

  for (let pass = 0; pass < maxPasses; pass++) {
    const color = new Map<string, 0 | 1 | 2>();
    let cycleEdgeToBreak: ParentEdge | null = null;

    for (const startId of allMemberIds) {
      if ((color.get(startId) ?? 0) !== 0) continue;

      const stack: Array<{ id: string; nextEdgeIdx: number; edges: ParentEdge[] }> = [];
      const activeEdgeStack: ParentEdge[] = [];

      const makeEdges = (nodeId: string): ParentEdge[] => {
        const node = members[nodeId];
        if (!node) return [];
        const list: ParentEdge[] = [];
        if (node.fatherId && members[node.fatherId]) {
          list.push({ childId: nodeId, field: 'fatherId', parentId: node.fatherId });
        }
        if (node.motherId && members[node.motherId]) {
          list.push({ childId: nodeId, field: 'motherId', parentId: node.motherId });
        }
        return list;
      };

      color.set(startId, 1);
      stack.push({ id: startId, nextEdgeIdx: 0, edges: makeEdges(startId) });

      while (stack.length > 0) {
        const top = stack[stack.length - 1];
        if (top.nextEdgeIdx >= top.edges.length) {
          color.set(top.id, 2);
          stack.pop();
          if (activeEdgeStack.length > 0) {
            activeEdgeStack.pop();
          }
          continue;
        }

        const edge = top.edges[top.nextEdgeIdx];
        top.nextEdgeIdx++;
        const nextState = color.get(edge.parentId) ?? 0;

        if (nextState === 1) {
          // Cycle detected! Collect edges forming the cycle from edge.parentId -> ... -> edge.childId -> edge.parentId
          const cycleStartIdx = stack.findIndex((frame) => frame.id === edge.parentId);
          const cycleEdges: ParentEdge[] = [];
          if (cycleStartIdx >= 0) {
            for (let k = cycleStartIdx; k < activeEdgeStack.length; k++) {
              cycleEdges.push(activeEdgeStack[k]);
            }
          }
          cycleEdges.push(edge);

          // Heuristic to select the most likely corrupted edge to sever:
          // 1) An edge originating from a focal/root ancestor (`isRoot` or `isFocalRoot`)
          // 2) A chronologically impossible edge (child born BEFORE parent)
          // 3) Fallback: the back-edge itself
          let chosen: ParentEdge = edge;
          const rootOutEdge = cycleEdges.find((e) => {
            const ch = members[e.childId];
            return Boolean(ch && (ch.isRoot || ch.isFocalRoot));
          });
          if (rootOutEdge) {
            chosen = rootOutEdge;
          } else {
            const chronoInvalidEdge = cycleEdges.find((e) => {
              const chY = extractComparableBirthYear(members[e.childId]);
              const paY = extractComparableBirthYear(members[e.parentId]);
              return chY !== null && paY !== null && chY <= paY;
            });
            if (chronoInvalidEdge) {
              chosen = chronoInvalidEdge;
            }
          }

          cycleEdgeToBreak = chosen;
          break;
        } else if (nextState === 0) {
          color.set(edge.parentId, 1);
          activeEdgeStack.push(edge);
          stack.push({ id: edge.parentId, nextEdgeIdx: 0, edges: makeEdges(edge.parentId) });
        }
      }

      if (cycleEdgeToBreak) break;
    }

    if (!cycleEdgeToBreak) {
      break; // No cycles remain — guaranteed DAG
    }

    const brokenMember = members[cycleEdgeToBreak.childId];
    if (brokenMember) {
      brokenMember[cycleEdgeToBreak.field] = undefined;
      circularLinksBroken++;
      issues.push({
        type: 'circular_lineage',
        memberId: cycleEdgeToBreak.childId,
        relatedId: cycleEdgeToBreak.parentId,
        repaired: true,
        detail: `Broken circular lineage edge ${cycleEdgeToBreak.childId}.${cycleEdgeToBreak.field} -> ${cycleEdgeToBreak.parentId}`,
      });
    } else {
      break;
    }
  }

  // --------------------------------------------------------------------------
  // Step 3: Repair marriage links (self-marriage, dangling, parent-child conflict,
  // bidirectional sync, same-gender conflict, divorcedSpouseIds, primary spouseId)
  // --------------------------------------------------------------------------
  const removeSpouseFromMember = (target: FamilyMember, removeId: string) => {
    if (Array.isArray(target.spouseIds)) {
      target.spouseIds = target.spouseIds.filter((sid) => sid && sid !== removeId);
    }
    if (target.spouseId === removeId) {
      target.spouseId = undefined;
    }
    if (Array.isArray(target.divorcedSpouseIds)) {
      const nextDiv = target.divorcedSpouseIds.filter((sid) => sid && sid !== removeId);
      target.divorcedSpouseIds = nextDiv.length > 0 ? nextDiv : undefined;
    }
  };

  // 3a. Initial cleanup on each member: self-marriage, dangling spouses, parent-child marriage conflict
  Object.values(members).forEach((m) => {
    if (!m || !m.id) return;
    const rawSet = new Set<string>();
    let hadSelfMarriage = false;
    const danglingIds: string[] = [];

    const checkAndAdd = (sid?: string) => {
      if (!sid) return;
      if (sid === m.id) {
        hadSelfMarriage = true;
        return;
      }
      if (removeDanglingSpouses && !members[sid]) {
        if (!danglingIds.includes(sid)) danglingIds.push(sid);
        return;
      }
      rawSet.add(sid);
    };

    if (Array.isArray(m.spouseIds)) {
      m.spouseIds.forEach(checkAndAdd);
    }
    checkAndAdd(m.spouseId);

    if (hadSelfMarriage) {
      marriageLinksRepaired++;
      issues.push({
        type: 'self_marriage',
        memberId: m.id,
        relatedId: m.id,
        repaired: true,
        detail: `Removed self-marriage reference on ${m.id}`,
      });
    }

    danglingIds.forEach((dId) => {
      marriageLinksRepaired++;
      issues.push({
        type: 'dangling_spouse',
        memberId: m.id,
        relatedId: dId,
        repaired: true,
        detail: `Removed missing spouse reference ${dId} from ${m.id}`,
      });
    });

    // Check parent-child marriage conflict
    Array.from(rawSet).forEach((sId) => {
      const sp = members[sId];
      const isParentOrChild =
        m.fatherId === sId ||
        m.motherId === sId ||
        (sp && (sp.fatherId === m.id || sp.motherId === m.id));
      if (isParentOrChild) {
        rawSet.delete(sId);
        if (sp) removeSpouseFromMember(sp, m.id);
        if (Array.isArray(m.divorcedSpouseIds)) {
          m.divorcedSpouseIds = m.divorcedSpouseIds.filter((d) => d !== sId);
        }
        marriageLinksRepaired++;
        issues.push({
          type: 'parent_child_marriage_conflict',
          memberId: m.id,
          relatedId: sId,
          repaired: true,
          detail: `Unlinked conflicting parent/child marriage between ${m.id} and ${sId}`,
        });
      }
    });

    m.spouseIds = rawSet.size > 0 ? Array.from(rawSet) : undefined;
    if (m.spouseId && !rawSet.has(m.spouseId)) {
      m.spouseId = m.spouseIds?.[0];
    }
  });

  // 3b. Bidirectional spouse synchronization + same-gender guard + divorce sync
  const checkedPairs = new Set<string>();
  Object.values(members).forEach((m) => {
    if (!m || !m.id || !Array.isArray(m.spouseIds)) return;

    [...m.spouseIds].forEach((sId) => {
      const sp = members[sId];
      if (!sp) return;

      const pairKey = m.id < sp.id ? `${m.id}::${sp.id}` : `${sp.id}::${m.id}`;
      if (checkedPairs.has(pairKey)) return;
      checkedPairs.add(pairKey);

      const mListsSp = Boolean(m.spouseIds?.includes(sp.id) || m.spouseId === sp.id);
      const spListsM = Boolean(sp.spouseIds?.includes(m.id) || sp.spouseId === m.id);

      // Same-gender conflict detection & resolution
      if ((m.gender === 'male' || m.gender === 'female') && m.gender === sp.gender) {
        let resolvedGender = false;
        const mImplicit = Boolean(implicitDefaultGenderIds?.has(m.id));
        const spImplicit = Boolean(implicitDefaultGenderIds?.has(sp.id));

        if (m.gender === 'male') {
          if (spImplicit && !knownFatherIds?.has(sp.id)) {
            sp.gender = 'female';
            implicitDefaultGenderIds?.delete(sp.id);
            resolvedGender = true;
          } else if (mImplicit && !knownFatherIds?.has(m.id)) {
            m.gender = 'female';
            implicitDefaultGenderIds?.delete(m.id);
            resolvedGender = true;
          }
        } else if (m.gender === 'female') {
          if (spImplicit && !knownMotherIds?.has(sp.id)) {
            sp.gender = 'male';
            implicitDefaultGenderIds?.delete(sp.id);
            resolvedGender = true;
          } else if (mImplicit && !knownMotherIds?.has(m.id)) {
            m.gender = 'male';
            implicitDefaultGenderIds?.delete(m.id);
            resolvedGender = true;
          }
        }

        if (resolvedGender) {
          marriageLinksRepaired++;
          issues.push({
            type: 'same_gender_marriage',
            memberId: m.id,
            relatedId: sp.id,
            repaired: true,
            detail: `Resolved same-gender conflict between ${m.id} and ${sp.id} by correcting omitted default gender`,
          });
        } else {
          // Check if they don't even have a shared child validating them; unlink explicit same-gender conflict
          const shareChild = Object.values(members).some(
            (c) =>
              (c.fatherId === m.id && c.motherId === sp.id) ||
              (c.fatherId === sp.id && c.motherId === m.id)
          );
          if (!shareChild) {
            removeSpouseFromMember(m, sp.id);
            removeSpouseFromMember(sp, m.id);
            marriageLinksRepaired++;
            issues.push({
              type: 'same_gender_marriage',
              memberId: m.id,
              relatedId: sp.id,
              repaired: true,
              detail: `Unlinked invalid same-gender (${m.gender}) marriage between ${m.id} and ${sp.id}`,
            });
            return;
          }
        }
      }

      // Bidirectional marriage link completion
      if (mListsSp && !spListsM) {
        if (!sp.spouseIds) sp.spouseIds = [];
        if (!sp.spouseIds.includes(m.id)) sp.spouseIds.push(m.id);
        if (!sp.spouseId) sp.spouseId = m.id;
        marriageLinksRepaired++;
        issues.push({
          type: 'one_way_marriage',
          memberId: sp.id,
          relatedId: m.id,
          repaired: true,
          detail: `Completed missing reverse spouse link ${sp.id} -> ${m.id}`,
        });
      } else if (!mListsSp && spListsM) {
        if (!m.spouseIds) m.spouseIds = [];
        if (!m.spouseIds.includes(sp.id)) m.spouseIds.push(sp.id);
        if (!m.spouseId) m.spouseId = sp.id;
        marriageLinksRepaired++;
        issues.push({
          type: 'one_way_marriage',
          memberId: m.id,
          relatedId: sp.id,
          repaired: true,
          detail: `Completed missing reverse spouse link ${m.id} -> ${sp.id}`,
        });
      }

      // Bidirectional divorce sync
      const mDivorced = Boolean(m.divorcedSpouseIds?.includes(sp.id));
      const spDivorced = Boolean(sp.divorcedSpouseIds?.includes(m.id));
      if (mDivorced && !spDivorced) {
        if (!sp.divorcedSpouseIds) sp.divorcedSpouseIds = [];
        if (!sp.divorcedSpouseIds.includes(m.id)) sp.divorcedSpouseIds.push(m.id);
        marriageLinksRepaired++;
        issues.push({
          type: 'one_way_divorce',
          memberId: sp.id,
          relatedId: m.id,
          repaired: true,
          detail: `Synchronized divorcedSpouseIds on ${sp.id} for ${m.id}`,
        });
      } else if (spDivorced && !mDivorced) {
        if (!m.divorcedSpouseIds) m.divorcedSpouseIds = [];
        if (!m.divorcedSpouseIds.includes(sp.id)) m.divorcedSpouseIds.push(sp.id);
        marriageLinksRepaired++;
        issues.push({
          type: 'one_way_divorce',
          memberId: m.id,
          relatedId: sp.id,
          repaired: true,
          detail: `Synchronized divorcedSpouseIds on ${m.id} for ${sp.id}`,
        });
      }
    });
  });

  // 3c. Finalize spouseId, spouseIds, divorcedSpouseIds, and detached child conflicts
  Object.values(members).forEach((m) => {
    if (!m || !m.id) return;

    const cleanSpouseIds = Array.isArray(m.spouseIds)
      ? Array.from(new Set(m.spouseIds.filter((sid) => sid && sid !== m.id && (!removeDanglingSpouses || Boolean(members[sid])))))
      : [];

    if (cleanSpouseIds.length > 0) {
      m.spouseIds = cleanSpouseIds;

      // Clean orphan divorced IDs
      if (Array.isArray(m.divorcedSpouseIds)) {
        const cleanDiv = Array.from(new Set(m.divorcedSpouseIds.filter((sid) => sid && cleanSpouseIds.includes(sid))));
        if (cleanDiv.length !== m.divorcedSpouseIds.length) {
          marriageLinksRepaired++;
          issues.push({
            type: 'orphan_divorce',
            memberId: m.id,
            repaired: true,
            detail: `Removed non-spouse IDs from divorcedSpouseIds on ${m.id}`,
          });
        }
        m.divorcedSpouseIds = cleanDiv.length > 0 ? cleanDiv : undefined;
      }

      // Ensure primary spouseId points to a valid (preferably active/non-divorced) spouse
      const activeSpouse = cleanSpouseIds.find((sid) => !m.divorcedSpouseIds?.includes(sid));
      const desiredPrimary =
        m.spouseId && cleanSpouseIds.includes(m.spouseId) && !m.divorcedSpouseIds?.includes(m.spouseId)
          ? m.spouseId
          : activeSpouse || cleanSpouseIds[0];

      if (m.spouseId !== desiredPrimary) {
        m.spouseId = desiredPrimary;
        marriageLinksRepaired++;
        issues.push({
          type: 'primary_spouse_mismatch',
          memberId: m.id,
          relatedId: desiredPrimary,
          repaired: true,
          detail: `Aligned primary spouseId on ${m.id} to ${desiredPrimary}`,
        });
      }
    } else {
      if (m.spouseId !== undefined || (m.divorcedSpouseIds && m.divorcedSpouseIds.length > 0)) {
        if (m.divorcedSpouseIds && m.divorcedSpouseIds.length > 0) {
          issues.push({
            type: 'orphan_divorce',
            memberId: m.id,
            repaired: true,
            detail: `Cleared orphan divorcedSpouseIds on unmarried member ${m.id}`,
          });
        }
        m.spouseId = undefined;
        m.divorcedSpouseIds = undefined;
        marriageLinksRepaired++;
      }
      m.spouseIds = undefined;
    }

    // Resolve conflicting isNotFromSpouse: true when both married parents are explicitly linked
    if (m.isNotFromSpouse === true && m.fatherId && m.motherId) {
      const father = members[m.fatherId];
      const mother = members[m.motherId];
      const parentsMarried = Boolean(
        father &&
        mother &&
        ((father.spouseIds && father.spouseIds.includes(mother.id)) || father.spouseId === mother.id)
      );
      if (parentsMarried) {
        m.isNotFromSpouse = false;
        marriageLinksRepaired++;
        issues.push({
          type: 'detached_child_conflict',
          memberId: m.id,
          repaired: true,
          detail: `Cleared conflicting isNotFromSpouse flag on ${m.id} because parents ${father.id} and ${mother.id} are married`,
        });
      }
    }
  });

  if (reportLog && issues.length > 0 && typeof console !== 'undefined') {
    console.info(
      `[validateAndRepairFamilyTree] Detected and repaired ${issues.length} issue(s) (cycles broken: ${circularLinksBroken}, marriage links repaired: ${marriageLinksRepaired})`
    );
  }

  return {
    issues,
    repairedCount: issues.filter((i) => i.repaired).length,
    circularLinksBroken,
    marriageLinksRepaired,
  };
}

/**
 * Fetch and safely normalize initial_data.json from server with cache-busting
 */
export async function fetchNormalizedInitialData(): Promise<Record<string, FamilyMember> | null> {
  const timestamp = Date.now();
  const base = (typeof import.meta !== 'undefined' && (import.meta as any).env && (import.meta as any).env.BASE_URL) || '/';
  const cleanBase = base.endsWith('/') ? base : `${base}/`;

  const urls = [
    `${cleanBase}initial_data.json?t=${timestamp}`,
    `/initial_data.json?t=${timestamp}`,
    `./initial_data.json?t=${timestamp}`,
    `initial_data.json?t=${timestamp}`,
    `${cleanBase}latest_backup.json?t=${timestamp}`,
    `/latest_backup.json?t=${timestamp}`,
  ];

  for (const url of urls) {
    try {
      const response = await fetch(url, {
        cache: 'no-store',
        headers: {
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          Pragma: 'no-cache',
        },
      });

      if (response.ok) {
        const rawJson = await response.json();
        const normalized = normalizeFamilyMembers(rawJson);
        const count = Object.keys(normalized).length;
        if (count > 0) {
          console.info(`[fetchNormalizedInitialData] Successfully read and normalized ${count} members from ${url}`);
          return normalized;
        }
      }
    } catch (err) {
      console.warn(`[fetchNormalizedInitialData] Failed fetching from ${url}:`, err);
    }
  }

  return null;
}
