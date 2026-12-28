/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AppLanguage, FamilyMember } from '../types';
import { normalizeFamilyMembers } from './memberDataNormalizer';

// Helper to escape CSV values
function escapeCSV(val: any): string {
  if (val === undefined || val === null) return '';
  const str = String(val);
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

// Export members to Excel-compatible CSV string
export function exportToCSV(members: Record<string, FamilyMember>, lang: AppLanguage = 'fa'): string {
  const headers =
    lang === 'en'
      ? [
          'ID',
          'First Name',
          'Last Name',
          'Gender (male/female)',
          'Father ID',
          'Mother ID',
          'Spouse ID',
          'Birth Date',
          'Death Date',
          'Is Deceased (yes/no)',
          'Birth Place',
          'Occupation',
          'Bio',
          'Phone',
          'Clan',
        ]
      : lang === 'ar'
      ? [
          'المعرف (ID)',
          'الاسم الأول (First Name)',
          'اسم العائلة (Last Name)',
          'الجنس (Gender - male/female)',
          'معرف الأب (Father ID)',
          'معرف الأم (Mother ID)',
          'معرف الزوج (Spouse ID)',
          'تاريخ الميلاد (Birth Date)',
          'تاريخ الوفاة (Death Date)',
          'هل متوفى؟ (Is Deceased - yes/no)',
          'مكان الميلاد (Birth Place)',
          'المهنة (Occupation)',
          'السيرة الذاتية (Bio)',
          'الهاتف (Phone)',
          'العشيرة (Clan)',
        ]
      : [
          'شناسه (ID)',
          'نام (First Name)',
          'نام خانوادگی (Last Name)',
          'جنسیت (Gender - male/female)',
          'شناسه پدر (Father ID)',
          'شناسه مادر (Mother ID)',
          'شناسه همسر (Spouse ID)',
          'تاریخ تولد (Birth Date)',
          'تاریخ وفات (Death Date)',
          'آیا فوت شده است؟ (Is Deceased - yes/no)',
          'محل تولد (Birth Place)',
          'شغل (Occupation)',
          'بیوگرافی (Bio)',
          'تلفن (Phone)',
          'خاندان (Clan)',
        ];

  const yesLabel = lang === 'en' ? 'Yes' : lang === 'ar' ? 'نعم' : 'بله';
  const noLabel = lang === 'en' ? 'No' : lang === 'ar' ? 'لا' : 'خیر';

  const rows = [headers.join(',')];

  Object.values(members).forEach((m) => {
    const row = [
      escapeCSV(m.id),
      escapeCSV(m.firstName),
      escapeCSV(m.lastName),
      escapeCSV(m.gender),
      escapeCSV(m.fatherId || ''),
      escapeCSV(m.motherId || ''),
      escapeCSV(m.spouseId || ''),
      escapeCSV(m.birthDate || ''),
      escapeCSV(m.deathDate || ''),
      escapeCSV(m.isDeceased ? yesLabel : noLabel),
      escapeCSV(m.birthPlace || ''),
      escapeCSV(m.occupation || ''),
      escapeCSV(m.bio || ''),
      escapeCSV(m.phone || ''),
      escapeCSV(m.clan || ''),
    ];
    rows.push(row.join(','));
  });

  return rows.join('\r\n');
}

// Convert CSV content back to Record<string, FamilyMember>
export function parseCSV(csvText: string): Record<string, FamilyMember> | null {
  try {
    const lines: string[] = [];
    let currentLine = '';
    let inQuotes = false;

    // Correctly split lines taking quotes into account
    for (let i = 0; i < csvText.length; i++) {
      const char = csvText[i];
      if (char === '"') {
        inQuotes = !inQuotes;
      }
      if ((char === '\n' || char === '\r') && !inQuotes) {
        if (currentLine.trim()) {
          lines.push(currentLine);
        }
        currentLine = '';
        if (char === '\r' && csvText[i + 1] === '\n') {
          i++; // skip \n of \r\n
        }
      } else {
        currentLine += char;
      }
    }
    if (currentLine.trim()) {
      lines.push(currentLine);
    }

    if (lines.length < 2) return null;

    // Helper to split line by comma, taking quoted values into account
    const parseCSVLine = (line: string): string[] => {
      const result: string[] = [];
      let cell = '';
      let inside = false;
      for (let i = 0; i < line.length; i++) {
        const char = line[i];
        if (char === '"') {
          if (inside && line[i + 1] === '"') {
            cell += '"';
            i++;
          } else {
            inside = !inside;
          }
        } else if (char === ',' && !inside) {
          result.push(cell.trim());
          cell = '';
        } else {
          cell += char;
        }
      }
      result.push(cell.trim());
      return result;
    };

    const headerRow = parseCSVLine(lines[0]);
    
    // Dynamic column index resolution based on header keywords
    const colMap: Record<string, number> = {};
    headerRow.forEach((h, idx) => {
      const cleanH = h.toLowerCase().replace(/[\s_\-()（）]+/g, '');
      if (cleanH.includes('شناسه') || cleanH.includes('id') || cleanH.includes('کد') || cleanH.includes('ردیف')) {
        if (cleanH.includes('پدر') || cleanH.includes('father')) colMap.fatherId = idx;
        else if (cleanH.includes('مادر') || cleanH.includes('mother')) colMap.motherId = idx;
        else if (cleanH.includes('همسر') || cleanH.includes('spouse') || cleanH.includes('زوج')) colMap.spouseId = idx;
        else if (colMap.id === undefined) colMap.id = idx;
      } else if (cleanH.includes('خانوادگی') || cleanH.includes('lastname') || cleanH.includes('surname') || cleanH.includes('فامیل')) {
        colMap.lastName = idx;
      } else if (cleanH.includes('نام') || cleanH.includes('firstname') || cleanH.includes('name') || cleanH.includes('اسم')) {
        if (colMap.firstName === undefined) colMap.firstName = idx;
      } else if (cleanH.includes('جنسیت') || cleanH.includes('gender') || cleanH.includes('sex')) {
        colMap.gender = idx;
      } else if (cleanH.includes('پدر') || cleanH.includes('father')) {
        colMap.fatherId = idx;
      } else if (cleanH.includes('مادر') || cleanH.includes('mother')) {
        colMap.motherId = idx;
      } else if (cleanH.includes('همسر') || cleanH.includes('spouse') || cleanH.includes('wife') || cleanH.includes('husband')) {
        colMap.spouseId = idx;
      } else if (cleanH.includes('تولد') || cleanH.includes('birth')) {
        if (cleanH.includes('محل') || cleanH.includes('place')) colMap.birthPlace = idx;
        else colMap.birthDate = idx;
      } else if (cleanH.includes('وفات') || cleanH.includes('فوت') || cleanH.includes('death')) {
        if (cleanH.includes('آیا') || cleanH.includes('isdeceased')) colMap.isDeceased = idx;
        else colMap.deathDate = idx;
      } else if (cleanH.includes('شغل') || cleanH.includes('occup') || cleanH.includes('job')) {
        colMap.occupation = idx;
      } else if (cleanH.includes('بیو') || cleanH.includes('bio') || cleanH.includes('توضیح') || cleanH.includes('note')) {
        colMap.bio = idx;
      } else if (cleanH.includes('تلفن') || cleanH.includes('phone')) {
        colMap.phone = idx;
      } else if (cleanH.includes('خاندان') || cleanH.includes('clan') || cleanH.includes('طایفه')) {
        colMap.clan = idx;
      }
    });

    // Fallbacks if header mapping didn't identify standard columns
    if (colMap.id === undefined) colMap.id = 0;
    if (colMap.firstName === undefined) colMap.firstName = 1;
    if (colMap.lastName === undefined) colMap.lastName = 2;
    if (colMap.gender === undefined) colMap.gender = 3;
    if (colMap.fatherId === undefined) colMap.fatherId = 4;
    if (colMap.motherId === undefined) colMap.motherId = 5;
    if (colMap.spouseId === undefined) colMap.spouseId = 6;
    if (colMap.birthDate === undefined) colMap.birthDate = 7;
    if (colMap.deathDate === undefined) colMap.deathDate = 8;
    if (colMap.isDeceased === undefined) colMap.isDeceased = 9;
    if (colMap.birthPlace === undefined) colMap.birthPlace = 10;
    if (colMap.occupation === undefined) colMap.occupation = 11;
    if (colMap.bio === undefined) colMap.bio = 12;
    if (colMap.phone === undefined) colMap.phone = 13;
    if (colMap.clan === undefined) colMap.clan = 14;

    const rawMembers: any[] = [];

    for (let i = 1; i < lines.length; i++) {
      const values = parseCSVLine(lines[i]);
      if (values.length < 2) continue; // Skip empty rows

      const rawItem: any = {
        id: values[colMap.id] || `m_csv_${i}`,
        firstName: values[colMap.firstName] || '',
        lastName: values[colMap.lastName] || '',
        gender: values[colMap.gender] || '',
        fatherId: values[colMap.fatherId] || undefined,
        motherId: values[colMap.motherId] || undefined,
        spouseId: values[colMap.spouseId] || undefined,
        birthDate: values[colMap.birthDate] || undefined,
        deathDate: values[colMap.deathDate] || undefined,
        isDeceased: values[colMap.isDeceased] || undefined,
        birthPlace: values[colMap.birthPlace] || undefined,
        occupation: values[colMap.occupation] || undefined,
        bio: values[colMap.bio] || undefined,
        phone: values[colMap.phone] || undefined,
        clan: values[colMap.clan] || undefined,
      };

      rawMembers.push(rawItem);
    }

    const normalized = normalizeFamilyMembers(rawMembers);
    return Object.keys(normalized).length > 0 ? normalized : null;
  } catch (err) {
    console.error('Error parsing CSV', err);
    return null;
  }
}
