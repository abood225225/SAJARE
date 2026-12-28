/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Minus, MoveHorizontal, MoveVertical, Plus, RotateCcw } from 'lucide-react';
import { useLanguage } from '../utils/i18n';
import { formatLocalizedDigits } from '../utils/nameTransliteration';
import {
  DEFAULT_HORIZONTAL_NODE_SPACING,
  DEFAULT_VERTICAL_NODE_SPACING,
  MAX_HORIZONTAL_NODE_SPACING,
  MAX_VERTICAL_NODE_SPACING,
  MIN_HORIZONTAL_NODE_SPACING,
  MIN_VERTICAL_NODE_SPACING,
} from '../utils/layout';

interface NodeSpacingCustomizerProps {
  horizontalSpacing: number;
  verticalSpacing: number;
  onChangeHorizontal: (val: number) => void;
  onChangeVertical: (val: number) => void;
  onCommitHorizontal?: (val: number) => void;
  onCommitVertical?: (val: number) => void;
  onReset?: () => void;
  showReset?: boolean;
  treeOrientation?: 'vertical' | 'horizontal';
  connectorStyle?: 'straight' | 'bezier' | 'rounded';
  idPrefix?: string;
}

const clampH = (v: number) =>
  Math.max(MIN_HORIZONTAL_NODE_SPACING, Math.min(MAX_HORIZONTAL_NODE_SPACING, Math.round(v)));

const clampV = (v: number) =>
  Math.max(MIN_VERTICAL_NODE_SPACING, Math.min(MAX_VERTICAL_NODE_SPACING, Math.round(v)));

export default function NodeSpacingCustomizer({
  horizontalSpacing,
  verticalSpacing,
  onChangeHorizontal,
  onChangeVertical,
  onCommitHorizontal,
  onCommitVertical,
  onReset,
  showReset = false,
  treeOrientation = 'vertical',
  connectorStyle = 'bezier',
  idPrefix = 'node-spacing',
}: NodeSpacingCustomizerProps) {
  const { language, tr } = useLanguage();
  const fmtDigits = (v: string | number) => formatLocalizedDigits(v, language);

  const presets = [
    { id: 'tight', h: 24, v: 125, label: tr('خیلی فشرده', 'مضغوط جداً', 'Tight') },
    { id: 'compact', h: 36, v: 145, label: tr('فشرده', 'مضغوط', 'Compact') },
    {
      id: 'standard',
      h: DEFAULT_HORIZONTAL_NODE_SPACING,
      v: DEFAULT_VERTICAL_NODE_SPACING,
      label: tr('استاندارد', 'قياسي', 'Standard'),
    },
    { id: 'wide', h: 95, v: 225, label: tr('باز', 'واسع', 'Wide') },
  ];

  // Live miniature SVG geometry (320 x 168 logical px, always dir="ltr")
  const preview = React.useMemo(() => {
    const hNorm =
      (horizontalSpacing - MIN_HORIZONTAL_NODE_SPACING) /
      (MAX_HORIZONTAL_NODE_SPACING - MIN_HORIZONTAL_NODE_SPACING);
    const vNorm =
      (verticalSpacing - MIN_VERTICAL_NODE_SPACING) /
      (MAX_VERTICAL_NODE_SPACING - MIN_VERTICAL_NODE_SPACING);

    if (treeOrientation === 'horizontal') {
      // RTL horizontal: Root couple on right, children branching left
      const cardW = 58;
      const cardH = 30;
      const colGap = 32 + hNorm * 92; // 32..124px inside 320w box
      const rowGap = 10 + vNorm * 56; // 10..66px inside 168h box

      const totalWidth = cardW * 2 + colGap;
      const startX = (320 - totalWidth) / 2;
      const parentX = startX + colGap + cardW;
      const childX = startX;

      const pairSpan = cardH * 2 + 10;
      const parentTopY = (168 - pairSpan) / 2;
      const fatherY = parentTopY;
      const motherY = parentTopY + cardH + 10;
      const coupleMidY = parentTopY + cardH + 5;

      const childrenSpan = cardH * 2 + rowGap;
      const child1Y = (168 - childrenSpan) / 2;
      const child2Y = child1Y + cardH + rowGap;

      const c1MidY = child1Y + cardH / 2;
      const c2MidY = child2Y + cardH / 2;
      const exitX = parentX;
      const midX = childX + cardW + colGap / 2;
      const entryX = childX + cardW;

      const buildBranchPath = (targetY: number) => {
        if (connectorStyle === 'straight') {
          return `M ${exitX} ${coupleMidY} L ${midX} ${coupleMidY} L ${midX} ${targetY} L ${entryX} ${targetY}`;
        }
        if (connectorStyle === 'rounded') {
          const r = Math.min(8, Math.abs(targetY - coupleMidY) / 2, colGap / 4);
          const dirY = targetY >= coupleMidY ? 1 : -1;
          if (Math.abs(targetY - coupleMidY) < 2) {
            return `M ${exitX} ${coupleMidY} L ${entryX} ${targetY}`;
          }
          return `M ${exitX} ${coupleMidY} L ${midX + r} ${coupleMidY} Q ${midX} ${coupleMidY} ${midX} ${coupleMidY + dirY * r} L ${midX} ${targetY - dirY * r} Q ${midX} ${targetY} ${midX - r} ${targetY} L ${entryX} ${targetY}`;
        }
        return `M ${exitX} ${coupleMidY} C ${midX} ${coupleMidY}, ${midX} ${targetY}, ${entryX} ${targetY}`;
      };

      return {
        mode: 'horizontal' as const,
        cardW,
        cardH,
        parentX,
        fatherY,
        motherY,
        coupleMidY,
        childX,
        child1Y,
        child2Y,
        c1MidY,
        c2MidY,
        midX,
        path1: buildBranchPath(c1MidY),
        path2: buildBranchPath(c2MidY),
      };
    }

    // Vertical orientation: Root couple on top, children below
    const cardW = 62;
    const cardH = 30;
    const siblingGap = 12 + hNorm * 116; // 12..128px
    const levelGap = 24 + vNorm * 62; // 24..86px

    const coupleGap = 12;
    const coupleWidth = cardW * 2 + coupleGap;
    const parentStartX = (320 - coupleWidth) / 2;
    const fatherX = parentStartX;
    const motherX = parentStartX + cardW + coupleGap;
    const coupleMidX = 160;

    const totalHeight = cardH * 2 + levelGap;
    const parentY = Math.max(10, (168 - totalHeight) / 2);
    const childY = parentY + cardH + levelGap;

    const childrenTotalW = cardW * 2 + siblingGap;
    const child1X = (320 - childrenTotalW) / 2;
    const child2X = child1X + cardW + siblingGap;
    const c1MidX = child1X + cardW / 2;
    const c2MidX = child2X + cardW / 2;

    const exitY = parentY + cardH;
    const midY = exitY + levelGap / 2;

    const buildBranchPath = (targetX: number) => {
      if (connectorStyle === 'straight') {
        return `M ${coupleMidX} ${exitY} L ${coupleMidX} ${midY} L ${targetX} ${midY} L ${targetX} ${childY}`;
      }
      if (connectorStyle === 'rounded') {
        const r = Math.min(8, Math.abs(targetX - coupleMidX) / 2, levelGap / 4);
        const dirX = targetX >= coupleMidX ? 1 : -1;
        if (Math.abs(targetX - coupleMidX) < 2) {
          return `M ${coupleMidX} ${exitY} L ${targetX} ${childY}`;
        }
        return `M ${coupleMidX} ${exitY} L ${coupleMidX} ${midY - r} Q ${coupleMidX} ${midY} ${coupleMidX + dirX * r} ${midY} L ${targetX - dirX * r} ${midY} Q ${targetX} ${midY} ${targetX} ${midY + r} L ${targetX} ${childY}`;
      }
      return `M ${coupleMidX} ${exitY} C ${coupleMidX} ${midY}, ${targetX} ${midY}, ${targetX} ${childY}`;
    };

    return {
      mode: 'vertical' as const,
      cardW,
      cardH,
      fatherX,
      motherX,
      parentY,
      coupleMidX,
      childY,
      child1X,
      child2X,
      c1MidX,
      c2MidX,
      exitY,
      midY,
      path1: buildBranchPath(c1MidX),
      path2: buildBranchPath(c2MidX),
    };
  }, [horizontalSpacing, verticalSpacing, treeOrientation, connectorStyle]);

  const [draftXText, setDraftXText] = React.useState(String(horizontalSpacing));
  const [draftYText, setDraftYText] = React.useState(String(verticalSpacing));
  const [editingX, setEditingX] = React.useState(false);
  const [editingY, setEditingY] = React.useState(false);

  React.useEffect(() => {
    if (!editingX) setDraftXText(String(horizontalSpacing));
  }, [horizontalSpacing, editingX]);

  React.useEffect(() => {
    if (!editingY) setDraftYText(String(verticalSpacing));
  }, [verticalSpacing, editingY]);

  const applyHorizontal = (raw: number, commit = false) => {
    const next = clampH(raw);
    onChangeHorizontal(next);
    if (commit) onCommitHorizontal?.(next);
  };

  const applyVertical = (raw: number, commit = false) => {
    const next = clampV(raw);
    onChangeVertical(next);
    if (commit) onCommitVertical?.(next);
  };

  const commitDraftX = () => {
    setEditingX(false);
    const parsed = parseInt(draftXText, 10);
    const next = Number.isFinite(parsed) ? clampH(parsed) : horizontalSpacing;
    setDraftXText(String(next));
    onChangeHorizontal(next);
    onCommitHorizontal?.(next);
  };

  const commitDraftY = () => {
    setEditingY(false);
    const parsed = parseInt(draftYText, 10);
    const next = Number.isFinite(parsed) ? clampV(parsed) : verticalSpacing;
    setDraftYText(String(next));
    onChangeVertical(next);
    onCommitVertical?.(next);
  };

  return (
    <div className="space-y-3">
      {/* Live Visual Preview */}
      <div
        className="rounded-xl border border-natural-border/70 dark:border-slate-700 bg-[#FDFBF7] dark:bg-slate-950/70 overflow-hidden"
        id={`${idPrefix}-live-preview`}
      >
        <div className="px-2.5 py-1.5 border-b border-natural-border/50 dark:border-slate-800 flex items-center justify-between text-[11px] bg-natural-footer/25 dark:bg-slate-900/60">
          <span className="font-bold text-natural-dark dark:text-slate-200">
            {tr('نمایش زنده فاصله گره‌ها', 'معاينة حية لتباعد العقد', 'Live Node Spacing Preview')}
          </span>
          <span className="font-mono font-bold text-primary tabular-nums" dir="ltr">
            {fmtDigits(horizontalSpacing)} × {fmtDigits(verticalSpacing)} px
          </span>
        </div>

        <div className="p-2 flex items-center justify-center" dir="ltr">
          <svg
            viewBox="0 0 320 168"
            className="w-full h-[142px] sm:h-[152px] select-none overflow-visible"
            aria-label={tr('پیش‌نمایش زنده فاصله افقی و عمودی گره‌های درختواره', 'معاينة التباعد', 'Node spacing live preview')}
          >
            <defs>
              <pattern
                id={`${idPrefix}-grid`}
                width="16"
                height="16"
                patternUnits="userSpaceOnUse"
              >
                <path
                  d="M 16 0 L 0 0 0 16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="0.6"
                  className="text-stone-300/60 dark:text-slate-800"
                />
              </pattern>
            </defs>

            <rect x="0" y="0" width="320" height="168" rx="8" fill={`url(#${idPrefix}-grid)`} />

            {preview.mode === 'vertical' ? (
              <>
                {/* Couple Bridge */}
                <path
                  d={`M ${preview.fatherX + preview.cardW} ${preview.parentY + preview.cardH / 2} L ${preview.motherX} ${preview.parentY + preview.cardH / 2}`}
                  stroke="#B45309"
                  strokeWidth="1.6"
                  strokeDasharray="3 2"
                  fill="none"
                />
                <circle
                  cx={preview.coupleMidX}
                  cy={preview.parentY + preview.cardH / 2}
                  r="3"
                  fill="#B45309"
                />

                {/* Branch Connectors */}
                <path
                  d={preview.path1}
                  fill="none"
                  stroke="var(--color-primary, #1B4332)"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
                <path
                  d={preview.path2}
                  fill="none"
                  stroke="var(--color-primary, #1B4332)"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />

                {/* Dimension Guide: Vertical spacing */}
                <g className="text-amber-700 dark:text-amber-400">
                  <line
                    x1={292}
                    y1={preview.parentY + preview.cardH / 2}
                    x2={292}
                    y2={preview.childY + preview.cardH / 2}
                    stroke="currentColor"
                    strokeWidth="1.2"
                    strokeDasharray="3 2"
                  />
                  <line x1={288} y1={preview.parentY + preview.cardH / 2} x2={296} y2={preview.parentY + preview.cardH / 2} stroke="currentColor" strokeWidth="1.2" />
                  <line x1={288} y1={preview.childY + preview.cardH / 2} x2={296} y2={preview.childY + preview.cardH / 2} stroke="currentColor" strokeWidth="1.2" />
                  <rect x="266" y={(preview.parentY + preview.childY + preview.cardH) / 2 - 9} width="48" height="16" rx="4" fill="currentColor" opacity="0.14" />
                  <text
                    x="290"
                    y={(preview.parentY + preview.childY + preview.cardH) / 2 + 2}
                    textAnchor="middle"
                    fontSize="9"
                    fontWeight="700"
                    fill="currentColor"
                  >
                    {fmtDigits(verticalSpacing)}px
                  </text>
                </g>

                {/* Dimension Guide: Horizontal spacing between sibling nodes */}
                <g className="text-emerald-800 dark:text-emerald-400">
                  <line
                    x1={preview.child1X + preview.cardW}
                    y1={preview.childY + preview.cardH + 10}
                    x2={preview.child2X}
                    y2={preview.childY + preview.cardH + 10}
                    stroke="currentColor"
                    strokeWidth="1.3"
                  />
                  <line x1={preview.child1X + preview.cardW} y1={preview.childY + preview.cardH + 6} x2={preview.child1X + preview.cardW} y2={preview.childY + preview.cardH + 14} stroke="currentColor" strokeWidth="1.2" />
                  <line x1={preview.child2X} y1={preview.childY + preview.cardH + 6} x2={preview.child2X} y2={preview.childY + preview.cardH + 14} stroke="currentColor" strokeWidth="1.2" />
                  <text
                    x={(preview.child1X + preview.cardW + preview.child2X) / 2}
                    y={preview.childY + preview.cardH + 22}
                    textAnchor="middle"
                    fontSize="9"
                    fontWeight="700"
                    fill="currentColor"
                  >
                    ↔ {fmtDigits(horizontalSpacing)}px
                  </text>
                </g>

                {/* Parent Cards */}
                <g>
                  <rect
                    x={preview.fatherX}
                    y={preview.parentY}
                    width={preview.cardW}
                    height={preview.cardH}
                    rx="7"
                    className="fill-white dark:fill-slate-800 stroke-sky-600/70 dark:stroke-sky-400/70"
                    strokeWidth="1.4"
                  />
                  <text
                    x={preview.fatherX + preview.cardW / 2}
                    y={preview.parentY + 18}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="700"
                    className="fill-stone-800 dark:fill-slate-100"
                  >
                    {tr('پدر', 'الأب', 'Father')}
                  </text>

                  <rect
                    x={preview.motherX}
                    y={preview.parentY}
                    width={preview.cardW}
                    height={preview.cardH}
                    rx="7"
                    className="fill-white dark:fill-slate-800 stroke-rose-500/70 dark:stroke-rose-400/70"
                    strokeWidth="1.4"
                  />
                  <text
                    x={preview.motherX + preview.cardW / 2}
                    y={preview.parentY + 18}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="700"
                    className="fill-stone-800 dark:fill-slate-100"
                  >
                    {tr('مادر', 'الأم', 'Mother')}
                  </text>
                </g>

                {/* Child Cards */}
                <g>
                  <rect
                    x={preview.child1X}
                    y={preview.childY}
                    width={preview.cardW}
                    height={preview.cardH}
                    rx="7"
                    className="fill-white dark:fill-slate-800 stroke-primary/80"
                    strokeWidth="1.5"
                  />
                  <text
                    x={preview.c1MidX}
                    y={preview.childY + 18}
                    textAnchor="middle"
                    fontSize="9.5"
                    fontWeight="700"
                    className="fill-stone-800 dark:fill-slate-100"
                  >
                    {tr('فرزند ۱', 'الابن ١', 'Child 1')}
                  </text>

                  <rect
                    x={preview.child2X}
                    y={preview.childY}
                    width={preview.cardW}
                    height={preview.cardH}
                    rx="7"
                    className="fill-white dark:fill-slate-800 stroke-primary/80"
                    strokeWidth="1.5"
                  />
                  <text
                    x={preview.c2MidX}
                    y={preview.childY + 18}
                    textAnchor="middle"
                    fontSize="9.5"
                    fontWeight="700"
                    className="fill-stone-800 dark:fill-slate-100"
                  >
                    {tr('فرزند ۲', 'الابن ٢', 'Child 2')}
                  </text>
                </g>
              </>
            ) : (
              <>
                {/* Horizontal RTL: Parent Couple on right, children stacked on left */}
                <path
                  d={`M ${preview.parentX + preview.cardW / 2} ${preview.fatherY + preview.cardH} L ${preview.parentX + preview.cardW / 2} ${preview.motherY}`}
                  stroke="#B45309"
                  strokeWidth="1.6"
                  strokeDasharray="3 2"
                  fill="none"
                />
                <circle
                  cx={preview.parentX + preview.cardW / 2}
                  cy={preview.coupleMidY}
                  r="3"
                  fill="#B45309"
                />

                <path
                  d={preview.path1}
                  fill="none"
                  stroke="var(--color-primary, #1B4332)"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
                <path
                  d={preview.path2}
                  fill="none"
                  stroke="var(--color-primary, #1B4332)"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />

                {/* Dimension Guide: Horizontal gap between generations */}
                <g className="text-emerald-800 dark:text-emerald-400">
                  <line
                    x1={preview.childX + preview.cardW}
                    y1={148}
                    x2={preview.parentX}
                    y2={148}
                    stroke="currentColor"
                    strokeWidth="1.3"
                  />
                  <line x1={preview.childX + preview.cardW} y1={144} x2={preview.childX + preview.cardW} y2={152} stroke="currentColor" strokeWidth="1.2" />
                  <line x1={preview.parentX} y1={144} x2={preview.parentX} y2={152} stroke="currentColor" strokeWidth="1.2" />
                  <text
                    x={(preview.childX + preview.cardW + preview.parentX) / 2}
                    y={161}
                    textAnchor="middle"
                    fontSize="9"
                    fontWeight="700"
                    fill="currentColor"
                  >
                    ↔ {fmtDigits(horizontalSpacing)}px
                  </text>
                </g>

                {/* Dimension Guide: Vertical branch spacing */}
                <g className="text-amber-700 dark:text-amber-400">
                  <line
                    x1={Math.max(10, preview.childX - 14)}
                    y1={preview.child1Y + preview.cardH}
                    x2={Math.max(10, preview.childX - 14)}
                    y2={preview.child2Y}
                    stroke="currentColor"
                    strokeWidth="1.2"
                    strokeDasharray="3 2"
                  />
                  <text
                    x={Math.max(24, preview.childX - 24)}
                    y={(preview.child1Y + preview.cardH + preview.child2Y) / 2 + 3}
                    textAnchor="middle"
                    fontSize="8.5"
                    fontWeight="700"
                    fill="currentColor"
                  >
                    {fmtDigits(verticalSpacing)}px
                  </text>
                </g>

                {/* Parent Cards (Right side) */}
                <rect
                  x={preview.parentX}
                  y={preview.fatherY}
                  width={preview.cardW}
                  height={preview.cardH}
                  rx="7"
                  className="fill-white dark:fill-slate-800 stroke-sky-600/70 dark:stroke-sky-400/70"
                  strokeWidth="1.4"
                />
                <text
                  x={preview.parentX + preview.cardW / 2}
                  y={preview.fatherY + 18}
                  textAnchor="middle"
                  fontSize="9.5"
                  fontWeight="700"
                  className="fill-stone-800 dark:fill-slate-100"
                >
                  {tr('پدر', 'الأب', 'Father')}
                </text>

                <rect
                  x={preview.parentX}
                  y={preview.motherY}
                  width={preview.cardW}
                  height={preview.cardH}
                  rx="7"
                  className="fill-white dark:fill-slate-800 stroke-rose-500/70 dark:stroke-rose-400/70"
                  strokeWidth="1.4"
                />
                <text
                  x={preview.parentX + preview.cardW / 2}
                  y={preview.motherY + 18}
                  textAnchor="middle"
                  fontSize="9.5"
                  fontWeight="700"
                  className="fill-stone-800 dark:fill-slate-100"
                >
                  {tr('مادر', 'الأم', 'Mother')}
                </text>

                {/* Child Cards (Left side) */}
                <rect
                  x={preview.childX}
                  y={preview.child1Y}
                  width={preview.cardW}
                  height={preview.cardH}
                  rx="7"
                  className="fill-white dark:fill-slate-800 stroke-primary/80"
                  strokeWidth="1.5"
                />
                <text
                  x={preview.childX + preview.cardW / 2}
                  y={preview.child1Y + 18}
                  textAnchor="middle"
                  fontSize="9"
                  fontWeight="700"
                  className="fill-stone-800 dark:fill-slate-100"
                >
                  {tr('فرزند ۱', 'الابن ١', 'Child 1')}
                </text>

                <rect
                  x={preview.childX}
                  y={preview.child2Y}
                  width={preview.cardW}
                  height={preview.cardH}
                  rx="7"
                  className="fill-white dark:fill-slate-800 stroke-primary/80"
                  strokeWidth="1.5"
                />
                <text
                  x={preview.childX + preview.cardW / 2}
                  y={preview.child2Y + 18}
                  textAnchor="middle"
                  fontSize="9"
                  fontWeight="700"
                  className="fill-stone-800 dark:fill-slate-100"
                >
                  {tr('فرزند ۲', 'الابن ٢', 'Child 2')}
                </text>
              </>
            )}
          </svg>
        </div>
      </div>

      {/* Presets + Reset */}
      <div className="flex items-center justify-between gap-2">
        <div className="grid grid-cols-4 gap-1.5 flex-1">
          {presets.map((preset) => {
            const isActive =
              Math.abs(horizontalSpacing - preset.h) <= 2 &&
              Math.abs(verticalSpacing - preset.v) <= 3;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  applyHorizontal(preset.h, true);
                  applyVertical(preset.v, true);
                }}
                className={`py-1.5 px-1.5 rounded-xl border text-center text-[11px] font-bold whitespace-nowrap transition-all cursor-pointer ${
                  isActive
                    ? 'bg-primary text-white border-primary shadow-2xs'
                    : 'bg-natural-footer/20 dark:bg-slate-900 hover:bg-natural-footer/50 text-natural-dark dark:text-slate-200 border-natural-border/60 dark:border-slate-700'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
        {showReset && onReset && (
          <button
            type="button"
            onClick={onReset}
            title={tr('بازگشت به پیش‌فرض', 'العودة إلى الافتراضي', 'Reset to default')}
            className="p-2 rounded-xl border border-natural-border/70 dark:border-slate-700 bg-natural-footer/30 dark:bg-slate-800 hover:bg-natural-footer text-natural-dark dark:text-slate-200 cursor-pointer transition-colors shrink-0"
            id={`${idPrefix}-btn-reset`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Horizontal Fine Control */}
      <div className="p-2.5 rounded-xl bg-natural-footer/20 dark:bg-slate-900/70 border border-natural-border/50 dark:border-slate-700 space-y-2">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-bold text-natural-dark dark:text-slate-100 flex items-center gap-1.5">
            <MoveHorizontal className="w-3.5 h-3.5 text-primary shrink-0" />
            <span>{tr('فاصله افقی گره‌ها', 'التباعد الأفقي للعقد', 'Horizontal Spacing')}</span>
          </span>
          <div className="flex items-center gap-1" dir="ltr">
            <input
              type="number"
              min={MIN_HORIZONTAL_NODE_SPACING}
              max={MAX_HORIZONTAL_NODE_SPACING}
              step={1}
              value={editingX ? draftXText : String(horizontalSpacing)}
              onFocus={() => {
                setEditingX(true);
                setDraftXText(String(horizontalSpacing));
              }}
              onChange={(e) => {
                const rawText = e.target.value;
                setDraftXText(rawText);
                const parsed = parseInt(rawText, 10);
                if (
                  Number.isFinite(parsed) &&
                  parsed >= MIN_HORIZONTAL_NODE_SPACING &&
                  parsed <= MAX_HORIZONTAL_NODE_SPACING
                ) {
                  onChangeHorizontal(parsed);
                }
              }}
              onBlur={commitDraftX}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  commitDraftX();
                  (e.currentTarget as HTMLInputElement).blur();
                }
              }}
              className="w-14 px-1.5 py-0.5 text-center text-xs font-mono font-black text-primary bg-white dark:bg-slate-800 border border-natural-border/70 dark:border-slate-700 rounded-lg tabular-nums focus:outline-none focus:ring-1 focus:ring-primary"
              id={`${idPrefix}-input-x`}
            />
            <span className="text-[11px] font-mono text-natural-sub dark:text-slate-400">px</span>
          </div>
        </div>

        <div className="flex items-center gap-2" dir="ltr">
          <button
            type="button"
            onClick={() => applyHorizontal(horizontalSpacing - 1, true)}
            disabled={horizontalSpacing <= MIN_HORIZONTAL_NODE_SPACING}
            className="w-7 h-7 flex items-center justify-center rounded-lg border border-natural-border/70 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-natural-footer/50 disabled:opacity-40 text-natural-dark dark:text-slate-200 cursor-pointer shrink-0 transition-colors"
            title={tr('کاهش ۱ پیکسلی', 'إنقاص ١ بكسل', 'Decrease 1px')}
            id={`${idPrefix}-dec-x`}
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <input
            type="range"
            dir="ltr"
            min={MIN_HORIZONTAL_NODE_SPACING}
            max={MAX_HORIZONTAL_NODE_SPACING}
            step={1}
            value={horizontalSpacing}
            onChange={(e) => applyHorizontal(parseInt(e.target.value, 10), false)}
            onPointerUp={() => onCommitHorizontal?.(horizontalSpacing)}
            onKeyUp={() => onCommitHorizontal?.(horizontalSpacing)}
            onBlur={() => onCommitHorizontal?.(horizontalSpacing)}
            className="flex-1 h-1.5 bg-natural-border dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-primary"
            id={`${idPrefix}-slider-x`}
          />
          <button
            type="button"
            onClick={() => applyHorizontal(horizontalSpacing + 1, true)}
            disabled={horizontalSpacing >= MAX_HORIZONTAL_NODE_SPACING}
            className="w-7 h-7 flex items-center justify-center rounded-lg border border-natural-border/70 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-natural-footer/50 disabled:opacity-40 text-natural-dark dark:text-slate-200 cursor-pointer shrink-0 transition-colors"
            title={tr('افزایش ۱ پیکسلی', 'زيادة ١ بكسل', 'Increase 1px')}
            id={`${idPrefix}-inc-x`}
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex justify-between text-[10px] text-natural-sub dark:text-slate-400 tabular-nums" dir="ltr">
          <span>{fmtDigits(MIN_HORIZONTAL_NODE_SPACING)}px</span>
          <span>
            {treeOrientation === 'vertical'
              ? tr('فاصله بین خواهر/برادرها و شاخه‌ها', 'المسافة بين الإخوة والفروع', 'Sibling & branch gap')
              : tr('عرض ستون بین نسل‌ها', 'عرض الأعمدة بين الأجيال', 'Generation column width')}
          </span>
          <span>{fmtDigits(MAX_HORIZONTAL_NODE_SPACING)}px</span>
        </div>
      </div>

      {/* Vertical Fine Control */}
      <div className="p-2.5 rounded-xl bg-natural-footer/20 dark:bg-slate-900/70 border border-natural-border/50 dark:border-slate-700 space-y-2">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-bold text-natural-dark dark:text-slate-100 flex items-center gap-1.5">
            <MoveVertical className="w-3.5 h-3.5 text-primary shrink-0" />
            <span>{tr('فاصله عمودی گره‌ها', 'التباعد العمودي للعقد', 'Vertical Spacing')}</span>
          </span>
          <div className="flex items-center gap-1" dir="ltr">
            <input
              type="number"
              min={MIN_VERTICAL_NODE_SPACING}
              max={MAX_VERTICAL_NODE_SPACING}
              step={1}
              value={editingY ? draftYText : String(verticalSpacing)}
              onFocus={() => {
                setEditingY(true);
                setDraftYText(String(verticalSpacing));
              }}
              onChange={(e) => {
                const rawText = e.target.value;
                setDraftYText(rawText);
                const parsed = parseInt(rawText, 10);
                if (
                  Number.isFinite(parsed) &&
                  parsed >= MIN_VERTICAL_NODE_SPACING &&
                  parsed <= MAX_VERTICAL_NODE_SPACING
                ) {
                  onChangeVertical(parsed);
                }
              }}
              onBlur={commitDraftY}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  commitDraftY();
                  (e.currentTarget as HTMLInputElement).blur();
                }
              }}
              className="w-14 px-1.5 py-0.5 text-center text-xs font-mono font-black text-primary bg-white dark:bg-slate-800 border border-natural-border/70 dark:border-slate-700 rounded-lg tabular-nums focus:outline-none focus:ring-1 focus:ring-primary"
              id={`${idPrefix}-input-y`}
            />
            <span className="text-[11px] font-mono text-natural-sub dark:text-slate-400">px</span>
          </div>
        </div>

        <div className="flex items-center gap-2" dir="ltr">
          <button
            type="button"
            onClick={() => applyVertical(verticalSpacing - 1, true)}
            disabled={verticalSpacing <= MIN_VERTICAL_NODE_SPACING}
            className="w-7 h-7 flex items-center justify-center rounded-lg border border-natural-border/70 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-natural-footer/50 disabled:opacity-40 text-natural-dark dark:text-slate-200 cursor-pointer shrink-0 transition-colors"
            title={tr('کاهش ۱ پیکسلی', 'إنقاص ١ بكسل', 'Decrease 1px')}
            id={`${idPrefix}-dec-y`}
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <input
            type="range"
            dir="ltr"
            min={MIN_VERTICAL_NODE_SPACING}
            max={MAX_VERTICAL_NODE_SPACING}
            step={1}
            value={verticalSpacing}
            onChange={(e) => applyVertical(parseInt(e.target.value, 10), false)}
            onPointerUp={() => onCommitVertical?.(verticalSpacing)}
            onKeyUp={() => onCommitVertical?.(verticalSpacing)}
            onBlur={() => onCommitVertical?.(verticalSpacing)}
            className="flex-1 h-1.5 bg-natural-border dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-primary"
            id={`${idPrefix}-slider-y`}
          />
          <button
            type="button"
            onClick={() => applyVertical(verticalSpacing + 1, true)}
            disabled={verticalSpacing >= MAX_VERTICAL_NODE_SPACING}
            className="w-7 h-7 flex items-center justify-center rounded-lg border border-natural-border/70 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-natural-footer/50 disabled:opacity-40 text-natural-dark dark:text-slate-200 cursor-pointer shrink-0 transition-colors"
            title={tr('افزایش ۱ پیکسلی', 'زيادة ١ بكسل', 'Increase 1px')}
            id={`${idPrefix}-inc-y`}
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex justify-between text-[10px] text-natural-sub dark:text-slate-400 tabular-nums" dir="ltr">
          <span>{fmtDigits(MIN_VERTICAL_NODE_SPACING)}px</span>
          <span>
            {treeOrientation === 'vertical'
              ? tr('ارتفاع فاصله بین نسل‌ها', 'المسافة العمودية بين الأجيال', 'Generation tier height')
              : tr('فاصله عمودی بین شاخه‌ها', 'التباعد العمودي بين الفروع', 'Vertical branch gap')}
          </span>
          <span>{fmtDigits(MAX_VERTICAL_NODE_SPACING)}px</span>
        </div>
      </div>
    </div>
  );
}
