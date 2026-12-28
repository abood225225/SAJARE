/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { IdentityDocument } from '../types';

/**
 * Checks if an identity document or historical record is public.
 * Per privacy rules: Only handwritten notes (دست‌نوشته), endowment deeds/wills (وقف‌نامه),
 * and historical deeds (سند قدیمی) are visible to all visitors.
 * All other identity documents (birth/death certificates, ID cards, marriage contracts, etc.)
 * are restricted to authenticated admins.
 */
export function isPublicDocument(doc: IdentityDocument): boolean {
  if (!doc) return false;

  const title = (doc.title || '').trim().toLowerCase();
  const notes = (doc.notes || '').trim().toLowerCase();
  const combined = `${title} ${notes}`;

  // Explicit private keywords take precedence if document is a modern ID or certificate
  const isPrivateIdentity =
    combined.includes('شناسنامه') ||
    combined.includes('کارت ملی') ||
    combined.includes('پایان خدمت') ||
    combined.includes('گواهی ولادت') ||
    combined.includes('گواهی تولد') ||
    combined.includes('گواهی فوت') ||
    combined.includes('گواهی وفات') ||
    combined.includes('عقدنامه') ||
    combined.includes('سند ازدواج');

  // Check for allowed public categories:
  // 1. دست‌نوشته (handwritten papers / manuscripts)
  const isHandwritten =
    combined.includes('دست‌نوشته') ||
    combined.includes('دست نوشته') ||
    combined.includes('دستخط') ||
    combined.includes('دست خط') ||
    combined.includes('اسناد خانوادگی');

  // 2. وقف‌نامه و وصیت‌نامه تاریخی (endowment / Waqf / wills)
  const isWaqf =
    combined.includes('وقف‌نامه') ||
    combined.includes('وقف نامه') ||
    combined.includes('وقف') ||
    combined.includes('وصیت‌نامه') ||
    combined.includes('وصیت نامه') ||
    combined.includes('وصیت');

  // 3. سند قدیمی و قباله تاریخی (historical deeds / ancient property documents)
  const isOldDeed =
    combined.includes('سند قدیمی') ||
    combined.includes('قباله') ||
    combined.includes('بنچاق') ||
    combined.includes('سند کهن') ||
    combined.includes('سند کهنه') ||
    combined.includes('تاریخی') ||
    combined.includes('طومار');

  if (isHandwritten || isWaqf || isOldDeed) {
    // If it is genuinely a handwritten paper, waqf deed, or old deed, it is public
    return true;
  }

  // If it's private identity or anything else, it's not public
  if (isPrivateIdentity) {
    return false;
  }

  return false;
}
