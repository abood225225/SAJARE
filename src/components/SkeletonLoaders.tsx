/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { useLanguage } from '../utils/i18n';

export function TreeWorkspaceSkeleton() {
  const { dir, t } = useLanguage();
  return (
    <div
      dir={dir}
      className="flex-1 h-full flex flex-col items-center justify-center p-6 sm:p-10 bg-natural-bg text-natural-text"
      id="tree-workspace-skeleton"
      aria-busy="true"
      aria-label={t('app.loading')}
    >
      <div className="w-full max-w-3xl flex flex-col items-center gap-7">
        {/* Root plaque skeleton */}
        <div className="w-52 h-16 rounded-2xl skeleton-shimmer border border-stone-200/60 dark:border-slate-700/60" />

        {/* Subtle vertical connector */}
        <div className="w-px h-6 bg-stone-300/70 dark:bg-slate-700/70" />

        {/* Second generation row */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 w-full max-w-xl">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-14 rounded-2xl skeleton-shimmer border border-stone-200/50 dark:border-slate-700/50"
            />
          ))}
        </div>

        {/* Third generation row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 w-full">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-12 rounded-xl skeleton-shimmer border border-stone-200/40 dark:border-slate-700/40"
            />
          ))}
        </div>

        <p className="text-xs font-medium text-natural-sub mt-2">{t('app.loading')}</p>
      </div>
    </div>
  );
}

export function ReportsWorkspaceSkeleton() {
  const { dir, tr } = useLanguage();
  return (
    <div
      dir={dir}
      className="flex-1 h-full p-5 sm:p-8 bg-natural-bg overflow-hidden"
      id="reports-workspace-skeleton"
      aria-busy="true"
      aria-label={tr('در حال آماده‌سازی گزارش‌ها...', 'جاري تجهيز التقارير...', 'Preparing reports...')}
    >
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="h-8 w-56 rounded-xl skeleton-shimmer" />
          <div className="flex gap-2">
            <div className="h-9 w-24 rounded-xl skeleton-shimmer" />
            <div className="h-9 w-24 rounded-xl skeleton-shimmer" />
            <div className="h-9 w-24 rounded-xl skeleton-shimmer" />
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-24 rounded-2xl skeleton-shimmer border border-stone-200/50 dark:border-slate-700/50"
            />
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 h-72 rounded-3xl skeleton-shimmer border border-stone-200/50 dark:border-slate-700/50" />
          <div className="h-72 rounded-3xl skeleton-shimmer border border-stone-200/50 dark:border-slate-700/50" />
        </div>
      </div>
    </div>
  );
}

export function ListWorkspaceSkeleton() {
  const { dir, tr } = useLanguage();
  return (
    <div
      dir={dir}
      className="flex-1 h-full p-5 sm:p-8 bg-natural-bg overflow-hidden"
      id="list-workspace-skeleton"
      aria-busy="true"
      aria-label={tr('در حال بارگذاری فهرست...', 'جاري تحميل القائمة...', 'Loading list...')}
    >
      <div className="max-w-6xl mx-auto space-y-4">
        <div className="h-11 w-full max-w-md rounded-2xl skeleton-shimmer" />
        <div className="rounded-3xl border border-stone-200/60 dark:border-slate-700/60 p-4 space-y-3 bg-white/50 dark:bg-slate-900/40">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="flex items-center gap-3 py-1.5">
              <div className="w-10 h-10 rounded-full skeleton-shimmer shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 w-40 rounded-lg skeleton-shimmer" />
                <div className="h-2.5 w-64 max-w-full rounded-lg skeleton-shimmer" />
              </div>
              <div className="h-8 w-20 rounded-xl skeleton-shimmer shrink-0 hidden sm:block" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function PanelContentSkeleton({ label }: { label?: string }) {
  const { dir } = useLanguage();
  return (
    <div
      dir={dir}
      className="flex-1 h-full flex flex-col p-6 sm:p-8 bg-natural-bg"
      aria-busy="true"
    >
      <div className="max-w-4xl w-full mx-auto space-y-5">
        <div className="h-7 w-48 rounded-xl skeleton-shimmer" />
        <div className="h-4 w-80 max-w-full rounded-lg skeleton-shimmer" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          <div className="h-36 rounded-2xl skeleton-shimmer" />
          <div className="h-36 rounded-2xl skeleton-shimmer" />
        </div>
        <div className="h-40 rounded-2xl skeleton-shimmer" />
        {label && <p className="text-xs text-natural-sub text-center pt-1">{label}</p>}
      </div>
    </div>
  );
}
