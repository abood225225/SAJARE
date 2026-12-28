/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { FamilyMember, AppLanguage } from '../types';

export interface BranchColorConfig {
  enabled: boolean;
  paternalColor: string; // Hex color for paternal lineage / family
  maternalColor: string; // Hex color for maternal lineage / family
}

export const DEFAULT_BRANCH_CONFIG: BranchColorConfig = {
  enabled: false, // تفکیک پدری و مادری به طور پیش‌فرض غیرفعال است
  paternalColor: '#1E3E62', // سرمه‌ای سلطنتی (سنت کهن پدری)
  maternalColor: '#9B2226', // سرخ اناری (شاخه مادری)
};

export interface BranchColorPreset {
  id: string;
  name: string;
  paternal: string;
  maternal: string;
}

export const BRANCH_COLOR_PRESETS: BranchColorPreset[] = [
  { id: 'navy-crimson', name: 'سرمه‌ای سلطنتی و سرخ اناری', paternal: '#1E3E62', maternal: '#9B2226' },
  { id: 'blue-rose', name: 'آبی لاجوردی و رز یاقوتی', paternal: '#2563EB', maternal: '#E11D48' },
  { id: 'teal-amber', name: 'فیروزه‌ای نیشابور و کهربایی', paternal: '#0E7C7B', maternal: '#D97706' },
  { id: 'olive-plum', name: 'زیتونی کهن و بنفش شاهانه', paternal: '#4D7C0F', maternal: '#7E22CE' },
  { id: 'slate-coral', name: 'نوک‌مدادی و مرجانی گرم', paternal: '#334155', maternal: '#EA580C' },
  { id: 'emerald-burgundy', name: 'سبز زمردی و زرشکی تیره', paternal: '#047857', maternal: '#881337' },
];

/**
 * Determine whether a member belongs to the paternal branch or maternal branch.
 * If a focal or root member is active, relationships are traced relative to the focal person.
 * Otherwise, the branch is determined by lineage tree structure (father's ancestry vs mother's ancestry).
 */
export function getMemberBranchType(
  memberId: string,
  members: Record<string, FamilyMember>,
  focalMemberId?: string | null
): 'paternal' | 'maternal' | 'neutral' {
  const member = members[memberId];
  if (!member) return 'neutral';

  // 1. If a focal or selected member is specified, trace branches relative to them
  if (focalMemberId && members[focalMemberId]) {
    const focal = members[focalMemberId];

    // The focal member themselves
    if (focal.id === memberId) {
      return 'paternal';
    }

    // Trace paternal ancestors & their descendants
    if (focal.fatherId) {
      const paternalAncestors = new Set<string>();
      const queue = [focal.fatherId];
      while (queue.length > 0) {
        const currId = queue.shift()!;
        if (!paternalAncestors.has(currId)) {
          paternalAncestors.add(currId);
          const p = members[currId];
          if (p?.fatherId) queue.push(p.fatherId);
          if (p?.motherId) queue.push(p.motherId);
        }
      }

      // Check if target is an ancestor of father, or matches father
      if (paternalAncestors.has(memberId)) {
        return 'paternal';
      }

      // Check if target is a descendant of any paternal ancestor
      for (const ancId of paternalAncestors) {
        if (isDescendantOf(memberId, ancId, members, new Set())) {
          return 'paternal';
        }
      }
    }

    // Trace maternal ancestors & their descendants
    if (focal.motherId) {
      const maternalAncestors = new Set<string>();
      const queue = [focal.motherId];
      while (queue.length > 0) {
        const currId = queue.shift()!;
        if (!maternalAncestors.has(currId)) {
          maternalAncestors.add(currId);
          const m = members[currId];
          if (m?.fatherId) queue.push(m.fatherId);
          if (m?.motherId) queue.push(m.motherId);
        }
      }

      // Check if target is an ancestor of mother, or matches mother
      if (maternalAncestors.has(memberId)) {
        return 'maternal';
      }

      // Check if target is a descendant of any maternal ancestor
      for (const ancId of maternalAncestors) {
        if (isDescendantOf(memberId, ancId, members, new Set())) {
          return 'maternal';
        }
      }
    }
  }

  // 2. Global fallback determination based on parentage & marital role:
  // If member has a father in the tree, they descend via the paternal line
  if (member.fatherId && members[member.fatherId]) {
    return 'paternal';
  }

  // If member has a mother in the tree but no father, they are attached via maternal line
  if (member.motherId && members[member.motherId]) {
    return 'maternal';
  }

  // If member is a root spouse of a male root
  if (member.spouseId && members[member.spouseId]) {
    const spouse = members[member.spouseId];
    if (spouse.gender === 'male' && member.gender === 'female') {
      return 'maternal';
    }
    if (spouse.gender === 'female' && member.gender === 'male') {
      return 'paternal';
    }
  }

  // If root ancestor without parents
  if (member.gender === 'female') {
    return 'maternal';
  }

  return 'paternal';
}

/**
 * Check if childId is a descendant of ancestorId
 */
function isDescendantOf(
  childId: string,
  ancestorId: string,
  members: Record<string, FamilyMember>,
  visited: Set<string>
): boolean {
  if (visited.has(childId)) return false;
  visited.add(childId);

  const m = members[childId];
  if (!m) return false;

  if (m.fatherId === ancestorId || m.motherId === ancestorId) {
    return true;
  }

  let res = false;
  if (m.fatherId) {
    res = res || isDescendantOf(m.fatherId, ancestorId, members, visited);
  }
  if (!res && m.motherId) {
    res = res || isDescendantOf(m.motherId, ancestorId, members, visited);
  }
  return res;
}

/**
 * Extract a highlighted snippet from a text containing search query terms
 */
export function extractMatchingSnippet(
  text: string | undefined | null,
  query: string,
  maxLength: number = 80
): string | null {
  try {
    if (!text || !query) return null;
    const cleanText = String(text).replace(/\s+/g, ' ').trim();
    const q = String(query).trim().toLowerCase();
    if (!q) return null;

    const idx = cleanText.toLowerCase().indexOf(q);
    if (idx === -1) return null;

    const start = Math.max(0, idx - 25);
    const end = Math.min(cleanText.length, idx + q.length + 45);

    let snippet = cleanText.slice(start, end);
    if (start > 0) snippet = '...' + snippet;
    if (end < cleanText.length) snippet = snippet + '...';

    return snippet;
  } catch {
    return null;
  }
}

/**
 * Check if a member matches search query in bio, notes, documents or audio memories
 */
export function memberMatchesNotesOrBio(
  member: FamilyMember | null | undefined,
  query: string | null | undefined,
  lang: AppLanguage = 'fa'
): {
  matched: boolean;
  field: 'bio' | 'notes' | 'document' | 'audio' | null;
  snippet: string | null;
} {
  try {
    if (!member || typeof member !== 'object') {
      return { matched: false, field: null, snippet: null };
    }

    const q = String(query || '').trim().toLowerCase();
    if (!q) return { matched: false, field: null, snippet: null };

    const docPrefixLabel = lang === 'en' ? 'Document' : lang === 'ar' ? 'وثيقة' : 'سند';
    const historicalDocTag = lang === 'en' ? '[Historical Document]' : lang === 'ar' ? '[وثيقة تاريخية]' : '[سند تاریخی]';
    const audioPrefixLabel = lang === 'en' ? 'Audio Memory' : lang === 'ar' ? 'ذاكرة صوتية' : 'خاطره صوتی';
    const audioTag = lang === 'en' ? '[Audio Memory]' : lang === 'ar' ? '[ذاكرة صوتية]' : '[خاطره صوتی]';

    // 1. Check bio
    if (member.bio) {
      const bioStr = String(member.bio);
      if (bioStr.toLowerCase().includes(q)) {
        return {
          matched: true,
          field: 'bio',
          snippet: extractMatchingSnippet(bioStr, q),
        };
      }
    }

    // 2. Check notes
    if (member.notes) {
      const notesStr = String(member.notes);
      if (notesStr.toLowerCase().includes(q)) {
        return {
          matched: true,
          field: 'notes',
          snippet: extractMatchingSnippet(notesStr, q),
        };
      }
    }

    // 3. Check documents
    if (Array.isArray(member.documents) && member.documents.length > 0) {
      for (const doc of member.documents) {
        if (!doc) continue;
        if (doc.notes) {
          const docNotes = String(doc.notes);
          if (docNotes.toLowerCase().includes(q)) {
            return {
              matched: true,
              field: 'document',
              snippet: `[${docPrefixLabel}: ${doc.title || ''}] ${extractMatchingSnippet(docNotes, q)}`,
            };
          }
        }
        if (doc.title) {
          const docTitle = String(doc.title);
          if (docTitle.toLowerCase().includes(q)) {
            return {
              matched: true,
              field: 'document',
              snippet: `${historicalDocTag} ${docTitle}`,
            };
          }
        }
      }
    }

    // 4. Check audio memories
    if (Array.isArray(member.audioMemories) && member.audioMemories.length > 0) {
      for (const aud of member.audioMemories) {
        if (!aud) continue;
        if (aud.description) {
          const audDesc = String(aud.description);
          if (audDesc.toLowerCase().includes(q)) {
            return {
              matched: true,
              field: 'audio',
              snippet: `[${audioPrefixLabel}: ${aud.title || ''}] ${extractMatchingSnippet(audDesc, q)}`,
            };
          }
        }
        if (aud.title) {
          const audTitle = String(aud.title);
          if (audTitle.toLowerCase().includes(q)) {
            return {
              matched: true,
              field: 'audio',
              snippet: `${audioTag} ${audTitle}`,
            };
          }
        }
      }
    }

    return { matched: false, field: null, snippet: null };
  } catch {
    return { matched: false, field: null, snippet: null };
  }
}
