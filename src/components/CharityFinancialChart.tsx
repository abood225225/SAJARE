/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3 } from 'lucide-react';
import { useLanguage } from '../utils/i18n';

export interface CharityChartItem {
  key: string;
  label: string;
  amount: number;
  color: string;
}

interface CharityFinancialChartProps {
  items: CharityChartItem[];
  currency: string;
}

export default function CharityFinancialChart({ items, currency }: CharityFinancialChartProps) {
  const { language, tr } = useLanguage();
  const hasAnyValue = items.some((it) => it.amount > 0);
  if (!hasAnyValue || items.length === 0) return null;

  const formatCompactTick = (val: number) => {
    const locale = language === 'en' ? 'en-US' : 'fa-IR';
    if (val >= 1_000_000_000) {
      return `${(val / 1_000_000_000).toLocaleString(locale, { maximumFractionDigits: 1 })}B`;
    }
    if (val >= 1_000_000) {
      return `${(val / 1_000_000).toLocaleString(locale, { maximumFractionDigits: 1 })}${tr('م', 'م', 'M')}`;
    }
    if (val >= 1_000) {
      return `${Math.round(val / 1_000).toLocaleString(locale)}${tr('هـ', 'ألف', 'K')}`;
    }
    return val.toLocaleString(locale);
  };

  const formatMoney = (val: number) =>
    `${Math.max(0, Math.round(val)).toLocaleString(language === 'en' ? 'en-US' : 'fa-IR')} ${currency}`;

  return (
    <div
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3"
      id="charity-financial-chart-card"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2.5">
        <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
          <span>
            {tr(
              'نمودار تراز منابع، تسهیلات و مصارف صندوق',
              'الرسم البياني لتدفقات وميزان الصندوق',
              'Fund Cashflow & Allocation Chart'
            )}
          </span>
        </h3>
        <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
          {tr('واحد مبالغ:', 'العملة:', 'Unit:')} {currency}
        </span>
      </div>

      <div className="w-full h-56 sm:h-64" dir="ltr">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={items} margin={{ top: 10, right: 12, left: 4, bottom: 8 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.25)" vertical={false} />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 11, fill: '#64748b', fontWeight: 700 }}
              axisLine={false}
              tickLine={false}
              interval={0}
            />
            <YAxis
              tickFormatter={formatCompactTick}
              tick={{ fontSize: 10, fill: '#64748b', fontWeight: 700 }}
              axisLine={false}
              tickLine={false}
              width={52}
            />
            <Tooltip
              cursor={{ fill: 'rgba(16, 185, 129, 0.08)' }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const row = payload[0].payload as CharityChartItem;
                return (
                  <div
                    dir={language === 'en' ? 'ltr' : 'rtl'}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 shadow-lg text-xs tabular-nums"
                  >
                    <div className="font-bold text-slate-600 dark:text-slate-300">{row.label}</div>
                    <div className="font-black text-slate-900 dark:text-white mt-0.5">{formatMoney(row.amount)}</div>
                  </div>
                );
              }}
            />
            <Bar dataKey="amount" radius={[8, 8, 0, 0]} maxBarSize={48}>
              {items.map((entry) => (
                <Cell key={entry.key} fill={entry.color} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
