/**
 * Compression utilities for Family Tree data
 * Provides fast LZ-based string compression & decompression using LZString,
 * as well as helper functions for compressed LocalStorage persistence and payload optimizations.
 */

import LZString from 'lz-string';

export interface CompressionStats {
  originalSizeBytes: number;
  compressedSizeBytes: number;
  savingsPercentage: number;
}

/**
 * Compresses any JavaScript object or data structure into a compact UTF-16 / Base64 string.
 * @param data Object or data structure to compress
 * @param format 'utf16' for LocalStorage or 'base64' for network payload / Firestore sync
 */
export function compressData(data: unknown, format: 'utf16' | 'base64' = 'utf16'): string {
  try {
    const jsonString = typeof data === 'string' ? data : JSON.stringify(data);
    if (format === 'base64') {
      return LZString.compressToBase64(jsonString);
    }
    return LZString.compressToUTF16(jsonString);
  } catch (error) {
    console.error('Error compressing data:', error);
    return typeof data === 'string' ? data : JSON.stringify(data);
  }
}

/**
 * Decompresses a compressed string back into its original parsed object or structure.
 * Handles backward compatibility seamlessly if string is uncompressed JSON.
 */
export function decompressData<T = unknown>(compressedStr: string, format: 'utf16' | 'base64' = 'utf16'): T | null {
  if (!compressedStr) return null;

  // 1. Check if string is already uncompressed JSON (starts with '{' or '[')
  const trimmed = compressedStr.trim();
  if ((trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
    try {
      return JSON.parse(trimmed) as T;
    } catch {
      // Continue to decompression if JSON parse fails
    }
  }

  // 2. Try decompression based on format
  try {
    let decompressed: string | null = null;
    if (format === 'base64') {
      decompressed = LZString.decompressFromBase64(compressedStr);
    } else {
      decompressed = LZString.decompressFromUTF16(compressedStr);
    }

    // Fallback attempt: if UTF-16 failed, try base64 or raw LZ decompression
    if (!decompressed) {
      decompressed = LZString.decompressFromUTF16(compressedStr) ||
                     LZString.decompressFromBase64(compressedStr) ||
                     LZString.decompress(compressedStr);
    }

    if (decompressed) {
      return JSON.parse(decompressed) as T;
    }
  } catch (error) {
    console.error('Error decompressing data:', error);
  }

  // Final fallback attempt: direct JSON parse
  try {
    return JSON.parse(compressedStr) as T;
  } catch {
    return null;
  }
}

/**
 * Calculates compression stats (size reduction percentage) for monitoring and reports.
 */
export function getCompressionStats(originalData: unknown, compressedStr: string): CompressionStats {
  const originalJson = typeof originalData === 'string' ? originalData : JSON.stringify(originalData);
  const originalSizeBytes = new Blob([originalJson]).size;
  const compressedSizeBytes = new Blob([compressedStr]).size;

  const savingsPercentage = originalSizeBytes > 0
    ? Math.max(0, Math.round(((originalSizeBytes - compressedSizeBytes) / originalSizeBytes) * 100))
    : 0;

  return {
    originalSizeBytes,
    compressedSizeBytes,
    savingsPercentage
  };
}

/**
 * Saves tree data to LocalStorage with automatic LZ-UTF16 compression.
 */
export function saveCompressedToLocalStorage(key: string, data: unknown): boolean {
  try {
    const compressed = compressData(data, 'utf16');
    localStorage.setItem(key, compressed);
    return true;
  } catch (error) {
    console.warn('Compressed LocalStorage save failed, falling back to raw save:', error);
    try {
      localStorage.setItem(key, JSON.stringify(data));
      return true;
    } catch (fallbackErr) {
      console.error('LocalStorage save error:', fallbackErr);
      return false;
    }
  }
}

/**
 * Loads and decompresses tree data from LocalStorage with auto-fallback for uncompressed data.
 */
export function loadCompressedFromLocalStorage<T = unknown>(key: string, fallback: T): T {
  try {
    const stored = localStorage.getItem(key);
    if (stored === null) return fallback;

    const decompressed = decompressData<T>(stored, 'utf16');
    if (decompressed !== null && typeof decompressed === 'object') {
      return decompressed;
    }
  } catch (error) {
    console.error(`Error loading compressed data for key "${key}":`, error);
  }
  return fallback;
}
