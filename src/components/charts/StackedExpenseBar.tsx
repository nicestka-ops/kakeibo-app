import React from 'react';

export const REGULAR_EXPENSE_COLOR = '#2563EB';
export const SPECIAL_EXPENSE_COLOR = '#93C5FD';

interface BarShapeProps {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  fill?: string;
  payload?: {
    specialExpense?: number;
    regularExpense?: number;
  };
  isTopSegment?: boolean;
}

/**
 * 上端のみを角丸にし、通常費＋特別費の2セグメントが1本の棒として繋がるように描画するカスタムシェイプ
 */
export const StackedTopRoundedBarShape: React.FC<BarShapeProps> = ({
  x = 0,
  y = 0,
  width = 0,
  height = 0,
  fill = REGULAR_EXPENSE_COLOR,
  payload,
  isTopSegment = false,
}) => {
  if (height <= 0 || width <= 0) return null;

  const hasSpecial = (payload?.specialExpense ?? 0) > 0;
  // 特別費がある場合の通常費（下段）は角丸なし、それ以外（最上段）は上端角丸
  const shouldRoundTop = isTopSegment || !hasSpecial;

  if (!shouldRoundTop) {
    return <rect x={x} y={y} width={width} height={height} fill={fill} />;
  }

  const r = Math.min(8, width / 2, height);
  const d = [
    `M ${x},${y + height}`,
    `L ${x},${y + r}`,
    `Q ${x},${y} ${x + r},${y}`,
    `L ${x + width - r},${y}`,
    `Q ${x + width},${y} ${x + width},${y + r}`,
    `L ${x + width},${y + height}`,
    'Z',
  ].join(' ');

  return <path d={d} fill={fill} />;
};

export const ExpenseStackedLegend: React.FC<{ showIncome?: boolean; incomeColor?: string }> = ({
  showIncome = false,
  incomeColor = '#10B981',
}) => {
  return (
    <div className="flex items-center gap-3 text-[11px] font-semibold text-[#8490A3] dark:text-slate-400">
      {showIncome && (
        <span className="inline-flex items-center gap-1.5">
          <span
            className="w-2.5 h-2.5 rounded-sm shrink-0"
            style={{ backgroundColor: incomeColor }}
          />
          <span>収入</span>
        </span>
      )}
      <span className="inline-flex items-center gap-1.5">
        <span
          className="w-2.5 h-2.5 rounded-sm shrink-0"
          style={{ backgroundColor: REGULAR_EXPENSE_COLOR }}
        />
        <span>通常費</span>
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span
          className="w-2.5 h-2.5 rounded-sm shrink-0"
          style={{ backgroundColor: SPECIAL_EXPENSE_COLOR }}
        />
        <span>特別費</span>
      </span>
    </div>
  );
};

interface TooltipPayloadItem {
  payload?: {
    label?: string;
    income?: number;
    regularExpense?: number;
    specialExpense?: number;
    totalExpense?: number;
  };
}

export const ExpenseBreakdownTooltip: React.FC<{
  active?: boolean;
  payload?: TooltipPayloadItem[];
  showIncome?: boolean;
}> = ({ active, payload, showIncome = false }) => {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  const regular = row.regularExpense ?? 0;
  const special = row.specialExpense ?? 0;
  const total = row.totalExpense ?? regular + special;

  return (
    <div className="rounded-2xl bg-white/95 dark:bg-slate-900/95 border border-slate-200/80 dark:border-slate-700 p-3 shadow-lg text-xs space-y-1 min-w-[155px]">
      {row.label && (
        <p className="font-extrabold text-[#172033] dark:text-slate-100 pb-0.5 border-b border-slate-100 dark:border-slate-800">
          {row.label}
        </p>
      )}
      {showIncome && typeof row.income === 'number' && (
        <div className="flex items-center justify-between gap-3">
          <span className="text-emerald-600 dark:text-emerald-400 font-semibold">収入</span>
          <span className="font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
            ¥{row.income.toLocaleString()}
          </span>
        </div>
      )}
      <div className="flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
          <span
            className="w-2 h-2 rounded-full"
            style={{ backgroundColor: REGULAR_EXPENSE_COLOR }}
          />
          通常費
        </span>
        <span className="font-bold text-[#172033] dark:text-slate-100 tabular-nums">
          ¥{regular.toLocaleString()}
        </span>
      </div>
      <div className="flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
          <span
            className="w-2 h-2 rounded-full"
            style={{ backgroundColor: SPECIAL_EXPENSE_COLOR }}
          />
          特別費
        </span>
        <span className="font-bold text-[#172033] dark:text-slate-100 tabular-nums">
          ¥{special.toLocaleString()}
        </span>
      </div>
      <div className="flex items-center justify-between gap-3 pt-1 border-t border-slate-100 dark:border-slate-800">
        <span className="font-extrabold text-[#172033] dark:text-slate-100">合計</span>
        <span className="font-extrabold text-blue-600 dark:text-blue-400 tabular-nums">
          ¥{total.toLocaleString()}
        </span>
      </div>
    </div>
  );
};
