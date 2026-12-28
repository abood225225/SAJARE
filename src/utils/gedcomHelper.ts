/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { FamilyMember, Gender, AppLanguage } from '../types';
import { normalizeFamilyMembers, isLikelyFemaleName } from './memberDataNormalizer';

interface GedcomLine {
  level: number;
  xref?: string;
  tag: string;
  value: string;
}

/**
 * Clean GEDCOM XREF ID (e.g. "@I123@" -> "I123")
 */
function cleanXref(xref: string): string {
  return xref.replace(/@/g, '').trim();
}

/**
 * Parse GEDCOM file text into a Record<string, FamilyMember>
 */
export function parseGEDCOM(gedcomText: string, lang: AppLanguage = 'fa'): Record<string, FamilyMember> | null {
  try {
    const rawLines = gedcomText.split(/\r?\n/);
    const parsedLines: GedcomLine[] = [];

    // Step 1: Tokenize lines & handle CONT / CONC
    for (let i = 0; i < rawLines.length; i++) {
      const lineStr = rawLines[i].trim();
      if (!lineStr) continue;

      // GEDCOM line format: level [@xref@] tag [value]
      // Regex matches: level, optional xref, tag, value
      const match = lineStr.match(/^(\d+)\s+(?:(@[^@]+@)\s+)?([A-Za-z0-9_]+)(?:\s+(.*))?$/);
      if (!match) continue;

      const level = parseInt(match[1], 10);
      const xref = match[2] ? cleanXref(match[2]) : undefined;
      const tag = match[3].toUpperCase();
      const value = match[4] ? match[4].trim() : '';

      // Handle CONT (continuation with new line) and CONC (concatenation)
      if (tag === 'CONT' || tag === 'CONC') {
        if (parsedLines.length > 0) {
          const prev = parsedLines[parsedLines.length - 1];
          if (tag === 'CONT') {
            prev.value += '\n' + value;
          } else {
            prev.value += value;
          }
        }
        continue;
      }

      parsedLines.push({ level, xref, tag, value });
    }

    if (parsedLines.length === 0) return null;

    // Step 2: Separate into level 0 records
    const indiRecords: { id: string; lines: GedcomLine[] }[] = [];
    const famRecords: { id: string; lines: GedcomLine[] }[] = [];

    let currentRecord: { id: string; type: 'INDI' | 'FAM' | 'OTHER'; lines: GedcomLine[] } | null = null;

    for (const line of parsedLines) {
      if (line.level === 0) {
        if (currentRecord) {
          if (currentRecord.type === 'INDI') indiRecords.push({ id: currentRecord.id, lines: currentRecord.lines });
          if (currentRecord.type === 'FAM') famRecords.push({ id: currentRecord.id, lines: currentRecord.lines });
        }

        const type = line.tag === 'INDI' ? 'INDI' : line.tag === 'FAM' ? 'FAM' : 'OTHER';
        const recordId = line.xref || `REC_${Math.random().toString(36).substr(2, 6)}`;
        currentRecord = { id: recordId, type, lines: [] };
      } else if (currentRecord) {
        currentRecord.lines.push(line);
      }
    }

    // Push the last record
    if (currentRecord) {
      if (currentRecord.type === 'INDI') indiRecords.push({ id: currentRecord.id, lines: currentRecord.lines });
      if (currentRecord.type === 'FAM') famRecords.push({ id: currentRecord.id, lines: currentRecord.lines });
    }

    if (indiRecords.length === 0) return null;

    const members: Record<string, FamilyMember> = {};

    // Step 3: Process INDI records
    for (const indi of indiRecords) {
      const memberId = indi.id;

      let firstName = '';
      let lastName = '';
      let gender: Gender = 'male';
      let sexTagFound = false;
      let birthDate: string | undefined = undefined;
      let deathDate: string | undefined = undefined;
      let isDeceased = false;
      let birthPlace: string | undefined = undefined;
      let deathPlace: string | undefined = undefined;
      let currentResidence: string | undefined = undefined;
      let occupation: string | undefined = undefined;
      let bio: string | undefined = undefined;
      let phone: string | undefined = undefined;
      let email: string | undefined = undefined;
      let clan: string | undefined = undefined;

      let currentEventTag = '';

      for (const line of indi.lines) {
        if (line.level === 1) {
          currentEventTag = line.tag;
        }

        // Parse NAME
        if (line.tag === 'NAME' && line.level === 1) {
          const rawName = line.value;
          if (rawName.includes('/')) {
            const parts = rawName.split('/');
            firstName = parts[0].trim();
            lastName = parts[1] ? parts[1].trim() : '';
          } else {
            firstName = rawName.trim();
          }
        }

        if (line.tag === 'GIVEN' && line.level === 2) {
          if (line.value) firstName = line.value.trim();
        }

        if (line.tag === 'SURN' && line.level === 2) {
          if (line.value) lastName = line.value.trim();
        }

        // Parse SEX
        if (line.tag === 'SEX' && line.level === 1) {
          sexTagFound = true;
          const s = line.value.toUpperCase().trim();
          if (s.startsWith('F') || s === '2' || s.includes('FEMALE') || s.includes('WOMAN') || s.includes('زن') || s.includes('خانم')) {
            gender = 'female';
          } else if (s.startsWith('M') || s === '1' || s.includes('MALE') || s.includes('MAN') || s.includes('مرد')) {
            gender = 'male';
          } else {
            gender = 'other';
          }
        }

        // Parse BIRT
        if (currentEventTag === 'BIRT') {
          if (line.tag === 'DATE') birthDate = line.value;
          if (line.tag === 'PLAC') birthPlace = line.value;
        }

        // Parse DEAT
        if (currentEventTag === 'DEAT') {
          isDeceased = true;
          if (line.tag === 'DATE') deathDate = line.value;
          if (line.tag === 'PLAC') deathPlace = line.value;
        }

        // Parse OCCU
        if (line.tag === 'OCCU') {
          occupation = line.value;
        }

        // Parse RESI / ADDR
        if (line.tag === 'RESI' || line.tag === 'ADDR') {
          currentResidence = line.value;
        }

        // Parse NOTE
        if (line.tag === 'NOTE') {
          bio = bio ? `${bio}\n${line.value}` : line.value;
        }

        // Parse PHON & EMAIL
        if (line.tag === 'PHON') phone = line.value;
        if (line.tag === 'EMAIL') email = line.value;

        // Parse Custom Clan / Lineage
        if (line.tag === '_CLAN' || line.tag === 'CLAN') clan = line.value;
      }

      // If SEX was not explicitly specified, inspect name against female dictionary
      if (!sexTagFound) {
        if (isLikelyFemaleName(firstName) || isLikelyFemaleName(lastName)) {
          gender = 'female';
        }
      }

      // Clean up fallback names if empty
      const unnamedFallback = lang === 'en' ? 'Unnamed Member' : lang === 'ar' ? 'عضو بدون اسم' : 'عضو بدون نام';
      const unknownFallback = lang === 'en' ? 'Unknown' : lang === 'ar' ? 'غير معروف' : 'نامشخص';
      if (!firstName && !lastName) {
        firstName = unnamedFallback;
      }

      members[memberId] = {
        id: memberId,
        firstName: firstName || unknownFallback,
        lastName: lastName || '',
        gender,
        birthDate,
        deathDate,
        isDeceased,
        birthPlace,
        deathPlace,
        currentResidence,
        occupation,
        bio,
        phone,
        email,
        clan,
      };
    }

    // Step 4: Process FAM records for Relationships
    for (const fam of famRecords) {
      let husbandId: string | undefined = undefined;
      let wifeId: string | undefined = undefined;
      const childrenIds: string[] = [];

      for (const line of fam.lines) {
        if (line.tag === 'HUSB') {
          const hId = cleanXref(line.value);
          if (members[hId]) husbandId = hId;
        } else if (line.tag === 'WIFE') {
          const wId = cleanXref(line.value);
          if (members[wId]) wifeId = wId;
        } else if (line.tag === 'CHIL') {
          const cId = cleanXref(line.value);
          if (members[cId]) childrenIds.push(cId);
        }
      }

      // Ensure Wife in FAM is marked as female and Husband is marked as male
      if (wifeId && members[wifeId]) {
        members[wifeId].gender = 'female';
      }
      if (husbandId && members[husbandId]) {
        members[husbandId].gender = 'male';
      }

      // Connect Husband & Wife with multi-wives array support
      if (husbandId && wifeId) {
        const husband = members[husbandId];
        const wife = members[wifeId];

        if (husband) {
          if (!husband.spouseIds) husband.spouseIds = [];
          if (!husband.spouseIds.includes(wifeId)) husband.spouseIds.push(wifeId);
          if (!husband.spouseId) husband.spouseId = wifeId;
        }

        if (wife) {
          if (!wife.spouseIds) wife.spouseIds = [];
          if (!wife.spouseIds.includes(husbandId)) wife.spouseIds.push(husbandId);
          if (!wife.spouseId) wife.spouseId = husbandId;
        }
      }

      // Connect Children to Father & Mother
      for (const childId of childrenIds) {
        if (members[childId]) {
          if (husbandId) members[childId].fatherId = husbandId;
          if (wifeId) members[childId].motherId = wifeId;
        }
      }
    }

    const normalized = normalizeFamilyMembers(members);
    return Object.keys(normalized).length > 0 ? normalized : null;
  } catch (err) {
    console.error('Error parsing GEDCOM:', err);
    return null;
  }
}

/**
 * Export members map to a standard GEDCOM 5.5.1 format string
 */
export function exportToGEDCOM(members: Record<string, FamilyMember>, lang: AppLanguage = 'fa'): string {
  const sourceTitle =
    lang === 'en'
      ? 'Seddiqi Family Tree of Karian'
      : lang === 'ar'
      ? 'شجرة نسب عائلة الصديقي في كاريان'
      : 'شجره‌نامه خانوادگی';
  const gedcomLines: string[] = [
    '0 HEAD',
    '1 GEDC',
    '2 VERS 5.5.1',
    '2 FORM LINEAGE-LINKED',
    '1 CHAR UTF-8',
    '1 SOUR ShajarehNameh_Seddiqi_Karian',
    `2 NAME ${sourceTitle}`,
  ];

  const memberList = Object.values(members);

  // 1. Individual Records (INDI)
  memberList.forEach((m) => {
    gedcomLines.push(`0 @${m.id}@ INDI`);

    const fn = m.firstName || '';
    const ln = m.lastName || '';
    gedcomLines.push(`1 NAME ${fn} /${ln}/`);
    if (fn) gedcomLines.push(`2 GIVEN ${fn}`);
    if (ln) gedcomLines.push(`2 SURN ${ln}`);

    const sexChar = m.gender === 'male' ? 'M' : m.gender === 'female' ? 'F' : 'U';
    gedcomLines.push(`1 SEX ${sexChar}`);

    if (m.birthDate || m.birthPlace) {
      gedcomLines.push('1 BIRT');
      if (m.birthDate) gedcomLines.push(`2 DATE ${m.birthDate}`);
      if (m.birthPlace) gedcomLines.push(`2 PLAC ${m.birthPlace}`);
    }

    if (m.isDeceased || m.deathDate || m.deathPlace) {
      gedcomLines.push('1 DEAT');
      if (m.deathDate) gedcomLines.push(`2 DATE ${m.deathDate}`);
      if (m.deathPlace) gedcomLines.push(`2 PLAC ${m.deathPlace}`);
    }

    if (m.occupation) gedcomLines.push(`1 OCCU ${m.occupation}`);
    if (m.currentResidence) gedcomLines.push(`1 RESI\n2 PLAC ${m.currentResidence}`);
    if (m.phone) gedcomLines.push(`1 PHON ${m.phone}`);
    if (m.email) gedcomLines.push(`1 EMAIL ${m.email}`);
    if (m.clan) gedcomLines.push(`1 _CLAN ${m.clan}`);
    if (m.bio) {
      const bioLines = m.bio.split('\n');
      gedcomLines.push(`1 NOTE ${bioLines[0]}`);
      for (let i = 1; i < bioLines.length; i++) {
        gedcomLines.push(`2 CONT ${bioLines[i]}`);
      }
    }
  });

  // 2. Family Records (FAM)
  // Find family units (grouped by father & mother pairs or spouse couples)
  const familyMap: Map<string, { husbandId?: string; wifeId?: string; childrenIds: string[] }> = new Map();

  // Helper to get family key
  const getFamKey = (hId?: string, wId?: string) => `${hId || 'NONE'}_${wId || 'NONE'}`;

  memberList.forEach((m) => {
    // Collect families from parent relationships
    if (m.fatherId || m.motherId) {
      const key = getFamKey(m.fatherId, m.motherId);
      if (!familyMap.has(key)) {
        familyMap.set(key, { husbandId: m.fatherId, wifeId: m.motherId, childrenIds: [] });
      }
      familyMap.get(key)!.childrenIds.push(m.id);
    }

    // Collect spouse marriages without children
    if (m.spouseId && members[m.spouseId]) {
      const hId = m.gender === 'female' ? m.spouseId : m.id;
      const wId = m.gender === 'female' ? m.id : m.spouseId;
      const key = getFamKey(hId, wId);
      if (!familyMap.has(key)) {
        familyMap.set(key, { husbandId: hId, wifeId: wId, childrenIds: [] });
      }
    }
  });

  let famIndex = 1;
  familyMap.forEach((fam) => {
    if (!fam.husbandId && !fam.wifeId) return;

    const famXref = `FAM_${famIndex++}`;
    gedcomLines.push(`0 @${famXref}@ FAM`);
    if (fam.husbandId) gedcomLines.push(`1 HUSB @${fam.husbandId}@`);
    if (fam.wifeId) gedcomLines.push(`1 WIFE @${fam.wifeId}@`);
    fam.childrenIds.forEach((childId) => {
      gedcomLines.push(`1 CHIL @${childId}@`);
    });
    gedcomLines.push('1 MARR');
  });

  gedcomLines.push('0 TRLR');

  return gedcomLines.join('\n');
}
