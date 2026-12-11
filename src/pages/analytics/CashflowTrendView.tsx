import React, { useMemo } from 'react';
import { useApp } from '@/contexts/AppContext';
import { useTheme } from '@/contexts/ThemeContext';
import { SubPageHeader } from '@/components/common/SubPageHeader';
import {
  generateMonthlyExpenseBreakdownTrend,
  generateMonthlyTrend,
  isExcludedFromCashFlow,
  isExchangeCategory,
} from '@/services/calculation/balanceEngine';
import {
  ExpenseBreakdownTooltip,
  ExpenseStackedLegend,
  REGULAR_EXPENSE_COLOR,
  SPECIAL_EXPENSE_COLOR,
  StackedTopRoundedBarShape,
} from '@/components/charts/StackedExpenseBar';
import { getDaysInYearMonth, getNextYearMonth, getPreviousYearMonth } from '@/services/calculation/forecast';
import {
  BarChart,
  Bar,
  Cell,
  ComposedChart,
  LineChart,
  Line,
  Legend,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export const CashflowTrendView: React.FC = () => {
  const { transactions, plannedExpenses, categories, selectedYearMonth, setSelectedYearMonth } = useApp();
  const { customColors } = useTheme();

  const categoryNameMap = useMemo(() => new Map(categories.map((c) => [c.id, c.name])), [categories]);
  const [yearStr, monthStr] = selectedYearMonth.split('-');
  const year = parseInt(yearStr, 10);
  const month = parseInt(monthStr, 10);

  const trend12 = useMemo(
    () =>
      generateMonthlyTrend(transactions, 12, categoryNameMap).map((d) => ({
        ...d,
        label: `${parseInt(d.month.slice(5), 10)}月`,
      })),
    [transactions, categoryNameMap]
  );

  const trend12Breakdown = useMemo(
    () =>
      generateMonthlyExpenseBreakdownTrend(transactions, 12, categoryNameMap).map((d) => ({
        ...d,
        label: `${parseInt(d.month.slice(5), 10)}月`,
      })),
    [transactions, categoryNameMap]
  );

  // 選択月の日別支出・累積・収支
  const dailyTrendData = useMemo(() => {
    const days = getDaysInYearMonth(selectedYearMonth);
    const rows = Array.from({ length: days }, (_, i) => ({
      day: i + 1,
      expense: 0,
      income: 0,
      cumulativeExpense: 0,
      cumulativeNet: 0,
    }));

    for (const tx of transactions) {
      if (!tx.date.startsWith(selectedYearMonth)) continue;
      if (isExcludedFromCashFlow(tx, categoryNameMap)) continue;
      const dIdx = parseInt(tx.date.slice(8, 10), 10) - 1;
      if (!rows[dIdx]) continue;
      const amt = Math.round(Math.abs(tx.amount));
      const isExchange = isExchangeCategory(tx, categoryNameMap);

      if (tx.type === 'expense') {
        rows[dIdx].expense += amt;
      } else if (tx.type === 'income') {
        if (isExchange) rows[dIdx].expense -= amt;
        else rows[dIdx].income += amt;
      }
    }

    let cumExp = 0;
    let cumNet = 0;
    return rows.map((r) => {
      cumExp += r.expense;
      cumNet += r.income - r.expense;
      return {
        ...r,
        cumulativeExpense: cumExp,
        cumulativeNet: cumNet,
      };
    });
  }, [transactions, selectedYearMonth, categoryNameMap]);

  // 累積支出の比較（1日〜31日: 今月 vs 前月 vs 過去最多支出月）
  const cumulativeComparison = useMemo(() => {
    const prevYm = getPreviousYearMonth(selectedYearMonth);

    // 過去月の支出合計を算出して「最多支出月」を特定（選択月以外）
    const monthTotals = new Map<string, number>();
    for (const tx of transactions) {
      if (isExcludedFromCashFlow(tx, categoryNameMap)) continue;
      const ym = tx.date.slice(0, 7);
      if (!ym || ym === selectedYearMonth) continue;
      const amt = Math.round(Math.abs(tx.amount));
      const isExchange = isExchangeCategory(tx, categoryNameMap);
      if (tx.type === 'expense') {
        monthTotals.set(ym, (monthTotals.get(ym) || 0) + amt);
      } else if (tx.type === 'income' && isExchange) {
        monthTotals.set(ym, (monthTotals.get(ym) || 0) - amt);
      }
    }

    let peakYm = '';
    let peakSum = -1;
    for (const [ym, sum] of monthTotals.entries()) {
      if (sum > peakSum) {
        peakSum = sum;
        peakYm = ym;
      }
    }

    const buildCumulativeArray = (ym: string) => {
      const daysInTarget = getDaysInYearMonth(ym);
      const daily = new Array(31).fill(0);
      if (!ym) return daily;

      for (const tx of transactions) {
        if (!tx.date.startsWith(ym)) continue;
        if (isExcludedFromCashFlow(tx, categoryNameMap)) continue;
        const dIdx = parseInt(tx.date.slice(8, 10), 10) - 1;
        if (dIdx < 0 || dIdx >= 31) continue;
        const amt = Math.round(Math.abs(tx.amount));
        const isExchange = isExchangeCategory(tx, categoryNameMap);
        if (tx.type === 'expense') daily[dIdx] += amt;
        else if (tx.type === 'income' && isExchange) daily[dIdx] -= amt;
      }

      const cum = new Array(31).fill(0);
      let running = 0;
      for (let i = 0; i < 31; i++) {
        if (i < daysInTarget) running += daily[i];
        cum[i] = running;
      }
      return cum;
    };

    const curCum = buildCumulativeArray(selectedYearMonth);
    const prevCum = buildCumulativeArray(prevYm);
    const peakCum = buildCumulativeArray(peakYm);

    const today = new Date();
    const currentYmNow = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
    const isCurrentMonth = selectedYearMonth === currentYmNow;
    const todayDay = today.getDate();
    const daysInCurrent = getDaysInYearMonth(selectedYearMonth);

    // Build projected cumulative array from today onward (daily pace + scheduled planned expenses)
    const projCum = new Array(31).fill(null) as Array<number | null>;
    if (isCurrentMonth && todayDay >= 1 && todayDay <= 31) {
      const todayActual = curCum[todayDay - 1] ?? 0;
      const dailyPace = Math.floor(todayActual / Math.max(1, todayDay));
      const plannedDaily = new Array(31).fill(0);
      for (const p of plannedExpenses) {
        if (p.isCompleted || p.kind === 'income') continue;
        if (!p.dueDate || !p.dueDate.startsWith(selectedYearMonth)) continue;
        const dIdx = parseInt(p.dueDate.slice(8, 10), 10) - 1;
        if (dIdx >= todayDay && dIdx < 31) {
          plannedDaily[dIdx] += Math.round(Math.abs(p.amount));
        }
      }
      let runningProj = todayActual;
      projCum[todayDay - 1] = todayActual;
      for (let i = todayDay; i < 31; i++) {
        if (i < daysInCurrent) {
          runningProj += dailyPace + plannedDaily[i];
        }
        projCum[i] = runningProj;
      }
    }

    const rows = Array.from({ length: 31 }, (_, i) => {
      const day = i + 1;
      const showCurrent = !isCurrentMonth || day <= todayDay;
      return {
        day,
        current: showCurrent ? curCum[i] : null,
        currentProjected: isCurrentMonth ? projCum[i] : null,
        prev: prevCum[i],
        peak: peakYm ? peakCum[i] : null,
      };
    });

    return {
      rows,
      isCurrentMonth,
      prevLabel: `${parseInt(prevYm.slice(5), 10)}月`,
      peakLabel: peakYm ? `${peakYm.replace('-', '年')}月（最多）` : '過去最多月なし',
    };
  }, [transactions, plannedExpenses, selectedYearMonth, categoryNameMap]);

  return (
    <div className="space-y-4 animate-fadeIn">
      <SubPageHeader
        title="収支推移"
        subtitle="月別・日別の収入と支出の流れ"
        backTo="/analytics"
      />

      <div className="flex items-center justify-between px-4 py-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 shadow-sm">
        <button
          type="button"
          onClick={() => setSelectedYearMonth(getPreviousYearMonth(selectedYearMonth))}
          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <span className="text-sm font-extrabold text-slate-900 dark:text-slate-50">
          {year}年{month}月
        </span>
        <button
          type="button"
          onClick={() => setSelectedYearMonth(getNextYearMonth(selectedYearMonth))}
          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      {/* 12ヶ月 収入・支出 */}
      <div className="rounded-3xl p-5 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 shadow-sm space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h2 className="text-sm font-extrabold text-slate-900 dark:text-slate-50">
            月別の収入・支出（12ヶ月）
          </h2>
          <ExpenseStackedLegend showIncome incomeColor={customColors.income} />
        </div>
        <div className="h-52">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={trend12Breakdown} margin={{ top: 5, right: 5, left: -18, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
              <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
              <Tooltip content={<ExpenseBreakdownTooltip showIncome />} />
              <Bar dataKey="income" name="収入" fill={customColors.income} radius={[3, 3, 0, 0]} />
              <Bar
                dataKey="regularExpense"
                name="通常費"
                stackId="expense"
                fill={REGULAR_EXPENSE_COLOR}
                shape={(props: unknown) => (
                  <StackedTopRoundedBarShape
                    {...(props as Record<string, unknown>)}
                    isTopSegment={false}
                  />
                )}
              />
              <Bar
                dataKey="specialExpense"
                name="特別費"
                stackId="expense"
                fill={SPECIAL_EXPENSE_COLOR}
                shape={(props: unknown) => (
                  <StackedTopRoundedBarShape
                    {...(props as Record<string, unknown>)}
                    isTopSegment={true}
                  />
                )}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 月別収支 */}
      <div className="rounded-3xl p-5 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 shadow-sm space-y-3">
        <h2 className="text-sm font-extrabold text-slate-900 dark:text-slate-50">月別収支</h2>
        <div className="h-44">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={trend12} margin={{ top: 5, right: 5, left: -18, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
              <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
              <Tooltip formatter={(v: number) => `${v.toLocaleString()} 円`} />
              <Bar dataKey="balance" name="収支" radius={[3, 3, 0, 0]}>
                {trend12.map((entry, idx) => (
                  <Cell
                    key={`cell-${idx}`}
                    fill={entry.balance >= 0 ? customColors.income : customColors.expense}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 累積支出の比較（今月 vs 前月 vs 過去最多支出月） */}
      <div className="rounded-3xl p-5 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 shadow-sm space-y-3">
        <div>
          <h2 className="text-sm font-extrabold text-slate-900 dark:text-slate-50">
            累積支出ペースの比較
          </h2>
          <p className="text-[11px] text-slate-400 mt-0.5">
            今月・前月・過去最多支出月（{cumulativeComparison.peakLabel}）の1日〜31日推移
          </p>
        </div>
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={cumulativeComparison.rows}
              margin={{ top: 5, right: 8, left: -16, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
              <XAxis
                dataKey="day"
                tick={{ fontSize: 10, fill: '#94a3b8' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 10, fill: '#94a3b8' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                content={({ active, payload, label }) => {
                  if (!active || !payload || payload.length === 0) return null;
                  const row = payload[0]?.payload as {
                    current: number | null;
                    currentProjected: number | null;
                    prev: number;
                    peak: number | null;
                  };
                  const curVal = row.current ?? row.currentProjected;
                  const diffPrev =
                    curVal !== null ? curVal - row.prev : null;
                  const diffPeak =
                    curVal !== null && row.peak !== null
                      ? curVal - row.peak
                      : null;
                  return (
                    <div className="rounded-2xl bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-700 p-3 shadow-lg text-xs space-y-1">
                      <p className="font-extrabold text-slate-800 dark:text-slate-100">
                        {label}日時点の累積支出
                      </p>
                      {row.current !== null ? (
                        <p className="font-bold text-pink-600 tabular-nums">
                          今月（実績）: ¥{row.current.toLocaleString()}
                        </p>
                      ) : row.currentProjected !== null ? (
                        <p className="font-bold text-pink-500 tabular-nums">
                          今月（予想・予定込）: ¥{row.currentProjected.toLocaleString()}
                        </p>
                      ) : null}
                      <p className="text-slate-500 tabular-nums">
                        前月 ({cumulativeComparison.prevLabel}): ¥{row.prev.toLocaleString()}
                        {diffPrev !== null && (
                          <span
                            className={`ml-1.5 font-bold ${
                              diffPrev > 0 ? 'text-rose-500' : 'text-emerald-600'
                            }`}
                          >
                            ({diffPrev >= 0 ? '+' : ''}
                            {diffPrev.toLocaleString()})
                          </span>
                        )}
                      </p>
                      {row.peak !== null && (
                        <p className="text-amber-600 tabular-nums">
                          {cumulativeComparison.peakLabel}: ¥{row.peak.toLocaleString()}
                          {diffPeak !== null && (
                            <span className="ml-1.5 font-bold">
                              ({diffPeak >= 0 ? '+' : ''}
                              {diffPeak.toLocaleString()})
                            </span>
                          )}
                        </p>
                      )}
                    </div>
                  );
                }}
              />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
              <Line
                type="monotone"
                dataKey="current"
                name={`${month}月（実績）`}
                stroke={customColors.expense}
                strokeWidth={3}
                dot={false}
                connectNulls={false}
              />
              {cumulativeComparison.isCurrentMonth && (
                <Line
                  type="monotone"
                  dataKey="currentProjected"
                  name={`${month}月（予想・予定込）`}
                  stroke={customColors.expense}
                  strokeWidth={2.5}
                  strokeDasharray="5 4"
                  dot={false}
                  connectNulls={false}
                />
              )}
              <Line
                type="monotone"
                dataKey="prev"
                name={`前月（${cumulativeComparison.prevLabel}）`}
                stroke="#94a3b8"
                strokeWidth={2}
                strokeDasharray="4 4"
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="peak"
                name={cumulativeComparison.peakLabel}
                stroke="#f59e0b"
                strokeWidth={2}
                strokeDasharray="2 3"
                dot={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 日別支出と累積 */}
      <div className="rounded-3xl p-5 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 shadow-sm space-y-3">
        <h2 className="text-sm font-extrabold text-slate-900 dark:text-slate-50">
          {year}年{month}月の日別支出と累積
        </h2>
        <div className="h-52">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={dailyTrendData} margin={{ top: 5, right: 5, left: -18, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
              <XAxis dataKey="day" tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
              <Tooltip formatter={(v: number) => `${v.toLocaleString()} 円`} />
              <Line
                type="monotone"
                dataKey="expense"
                name="日別支出"
                stroke={customColors.expense}
                strokeWidth={2}
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="cumulativeExpense"
                name="利用累積"
                stroke={customColors.assets}
                strokeWidth={2}
                dot={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 日別の収支（プラス/マイナス） */}
      <div className="rounded-3xl p-5 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 shadow-sm space-y-3">
        <h2 className="text-sm font-extrabold text-slate-900 dark:text-slate-50">
          日別の収支（プラス/マイナス）
        </h2>
        <div className="h-44">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={dailyTrendData} margin={{ top: 5, right: 5, left: -18, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
              <XAxis dataKey="day" tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} axisLine={false} tickLine={false} />
              <Tooltip formatter={(v: number) => `${v.toLocaleString()} 円`} />
              <Area
                type="monotone"
                dataKey="cumulativeNet"
                name="累計収支"
                stroke={customColors.summary}
                fill={`${customColors.summary}25`}
                strokeWidth={2}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
