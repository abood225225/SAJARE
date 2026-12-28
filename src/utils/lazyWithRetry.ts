/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { ComponentType, LazyExoticComponent } from 'react';

/**
 * Resilient React.lazy wrapper for mobile networks & post-deploy chunk updates.
 * Retries transient fetch errors (e.g. cellular drop) before falling back gracefully.
 */
export function lazyWithRetry<T extends ComponentType<any>>(
  factory: () => Promise<{ default: T }>,
  retries = 2,
  delayMs = 400
): LazyExoticComponent<T> {
  return React.lazy(async () => {
    let lastError: unknown;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        return await factory();
      } catch (err) {
        lastError = err;
        if (attempt < retries) {
          await new Promise((resolve) => setTimeout(resolve, delayMs * (attempt + 1)));
        }
      }
    }

    // If a new deployment invalidated old hashed chunks, perform at most one clean reload
    if (typeof window !== 'undefined' && typeof sessionStorage !== 'undefined') {
      try {
        const reloadKey = 'shajareh_chunk_reload_at';
        const lastReload = Number(sessionStorage.getItem(reloadKey) || '0');
        const now = Date.now();
        if (!lastReload || now - lastReload > 15000) {
          sessionStorage.setItem(reloadKey, String(now));
          window.location.reload();
          return new Promise<{ default: T }>(() => {});
        }
      } catch {
        // Ignore storage errors
      }
    }

    throw lastError;
  });
}
