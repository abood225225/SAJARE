/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export const DEFAULT_ADMIN_WHATSAPP = '989177144910';

export const formatWhatsAppNumber = (rawNumber?: string): string => {
  if (!rawNumber || !rawNumber.trim()) return DEFAULT_ADMIN_WHATSAPP;
  let digits = rawNumber.replace(/[^0-9]/g, '');
  if (digits.startsWith('00')) {
    digits = digits.substring(2);
  } else if (digits.startsWith('0')) {
    digits = '98' + digits.substring(1);
  }
  if (!digits || digits.length < 8) return DEFAULT_ADMIN_WHATSAPP;
  return digits;
};

export const createDirectWhatsAppUrl = (message: string, customPhone?: string): string => {
  const phone = formatWhatsAppNumber(customPhone || DEFAULT_ADMIN_WHATSAPP);
  const encodedText = encodeURIComponent(message);
  return `https://api.whatsapp.com/send?phone=${phone}&text=${encodedText}`;
};
