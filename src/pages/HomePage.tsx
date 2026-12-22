import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { useApp } from '@/contexts/AppContext';
import { useTheme } from '@/contexts/ThemeContext';
import { AnimatedNumber } from '@/components/common/AnimatedNumber';
import { CubeCategoryItem, CubeDashboardCard, CubeRankingItem } from '@/components/home/CubeDashboardCard';
import {
  calculateEndOfMonthForecast,
  calculateLastMonthComparison,
  calculateLinkedCardBillingForBank,
  getMonthlyPlannedExpenses,
} from '@/services/calculation/forecast';
import {
  calculateSpecialExpenseTotals,
  generateAssetTrend,
  generateMonthlyExpenseBreakdownTrend,
} from '@/services/calculation/balanceEngine';
import {
  ExpenseBreakdownTooltip,
  ExpenseStackedLegend,
  REGULAR_EXPENSE_COLOR,
  SPECIAL_EXPENSE_COLOR,
  StackedTopRoundedBarShape,
} from '@/components/charts/StackedExpenseBar';
import { calculateCardBillingSummary, getTodayDateString } from '@/services/calculation/cardBilling';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  LabelList,
} from 'recharts';
import {
  TrendingUp,
  TrendingDown,
  ChevronRight,
  ChevronDown,
  Plus,
  Landmark,
  Banknote,
  Smartphone,
  Ticket,
  ShoppingBag,
  Wallet,
  PiggyBank,
  AlertTriangle,
  Sparkles,
  CreditCard,
  Eye,
  EyeOff,
  Bell,
  RotateCw,
  X,
} from 'lucide-react';

function getAccountIcon(type: string, name: string) {
  const lower = name.toLowerCase();
  if (lower.includes('amazon')) return ShoppingBag;
  if (lower.includes('商品券') || type === 'gift_card') return Ticket;
  if (lower.includes('アプリ') || type === 'wallet') return Smartphone;
  if (type === 'cash' || name.includes('現金')) return Banknote;
  if (type === 'bank' || name.includes('銀行')) return Landmark;
  return Wallet;
}

const MONTH_NAMES_EN = [
  'JANUARY',
  'FEBRUARY',
  'MARCH',
  'APRIL',
  'MAY',
  'JUNE',
  'JULY',
  'AUGUST',
  'SEPTEMBER',
  'OCTOBER',
  'NOVEMBER',
  'DECEMBER',
];

export const HomePage: React.FC = () => {
  const {
    monthlyCashFlow,
    budget,
    transactions,
    plannedExpenses,
    savingsGoals,
    categories,
    accounts,
    accountBalances,
    categoryBreakdown,
    selectedYearMonth,
  } = useApp();
  const { customColors } = useTheme();

  // 金額表示／非表示トグル
  const [hideAmounts, setHideAmounts] = useState(false);

  const [battleMetric, setBattleMetric] = useState<'expense' | 'net'>('expense');
  const [battleMode, setBattleMode] = useState<'actual' | 'forecast'>('actual');
  const [expandedAccountId, setExpandedAccountId] = useState<string | null>(null);
  const [deductionModalAccId, setDeductionModalAccId] = useState<string | null>(null);

  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const categoryNameMap = useMemo(() => new Map(categories.map((c) => [c.id, c.name])), [categories]);
  const accountMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);

  const todayStr = getTodayDateString();
  const [yearStr, monthStr] = selectedYearMonth.split('-');
  const displayYear = parseInt(yearStr, 10);
  const displayMonth = parseInt(monthStr, 10);
  const monthEn = MONTH_NAMES_EN[(displayMonth - 1 + 12) % 12] || '';

  const plannedSummary = useMemo(
    () => getMonthlyPlannedExpenses(plannedExpenses, selectedYearMonth),
    [plannedExpenses, selectedYearMonth]
  );

  const forecast = useMemo(
    () => calculateEndOfMonthForecast(transactions, selectedYearMonth, categoryNameMap),
    [transactions, selectedYearMonth, categoryNameMap]
  );

  const comparison = useMemo(
    () => calculateLastMonthComparison(transactions, selectedYearMonth, categoryNameMap),
    [transactions, selectedYearMonth, categoryNameMap]
  );

  const specialTotals = useMemo(
    () => calculateSpecialExpenseTotals(transactions, selectedYearMonth),
    [transactions, selectedYearMonth]
  );

  const monthlyExpenseTrend = useMemo(
    () =>
      generateMonthlyExpenseBreakdownTrend(transactions, 6, categoryNameMap).map((d) => ({
        ...d,
        label: `${parseInt(d.month.slice(5), 10)}月`,
        shortLabel:
          d.totalExpense >= 10000
            ? `${(d.totalExpense / 10000).toFixed(1)}万円`
            : d.totalExpense > 0
            ? `${Math.round(d.totalExpense / 1000)}千円`
            : '0',
      })),
    [transactions, categoryNameMap]
  );

  const assetDeltaFromPrevMonth = useMemo(() => {
    const pts = generateAssetTrend(accounts, transactions, 2, categoryNameMap);
    if (pts.length < 2) return 0;
    return pts[1].totalAssets - pts[0].totalAssets;
  }, [accounts, transactions, categoryNameMap]);

  const forecastExpenseWithPlanned = monthlyCashFlow.expense + plannedSummary.total;

  // 実際の収支 = 通常収支 - 特別費
  const actualNetWithSpecial =
    monthlyCashFlow.netSavings - specialTotals.monthlySpecialExpense;
  const actualSavingsRate =
    monthlyCashFlow.income > 0
      ? Math.round((actualNetWithSpecial / monthlyCashFlow.income) * 100)
      : 0;

  const assetAccounts = useMemo(
    () =>
      accounts
        .filter((a) => a.isActive && a.type !== 'credit_card' && a.includeInAssets !== false)
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
    [accounts]
  );

  const accountDeductionMap = useMemo(() => {
    const map = new Map<
      string,
      {
        plannedTotal: number;
        cardConfirmed: number;
        cardPreliminary: number;
        totalDeduction: number;
        availableBalance: number;
        plannedItems: typeof plannedSummary.items;
        linkedCardItems: Array<{
          cardId: string;
          cardName: string;
          debitDate: string;
          amount: number;
          status: 'confirmed' | 'preliminary';
        }>;
      }
    >();

    const currentYm = todayStr.slice(0, 7);
    for (const acc of assetAccounts) {
      const currentBal = accountBalances[acc.id] ?? 0;
      const cardBilling = calculateLinkedCardBillingForBank(
        acc.id,
        accounts,
        transactions,
        categoryNameMap,
        todayStr
      );
      const linkedCardIds = new Set(cardBilling.linkedCards.map((c) => c.id));
      const accPlanned = plannedExpenses.filter(
        (p) =>
          !p.isCompleted &&
          p.kind !== 'income' &&
          (p.accountId === acc.id || (p.accountId ? linkedCardIds.has(p.accountId) : false))
      );
      const plannedTotal = accPlanned.reduce((s, p) => s + Math.round(Math.abs(p.amount)), 0);
      const linkedCardItems: Array<{
        cardId: string;
        cardName: string;
        debitDate: string;
        amount: number;
        status: 'confirmed' | 'preliminary';
      }> = [];
      for (const card of cardBilling.linkedCards) {
        const summary = calculateCardBillingSummary(card, transactions, todayStr, categoryNameMap);
        for (const cycle of summary.unpaidCycles) {
          if (cycle.amount <= 0) continue;
          const debitYm = cycle.debitDate.slice(0, 7);
          linkedCardItems.push({
            cardId: card.id,
            cardName: card.name,
            debitDate: cycle.debitDate,
            amount: cycle.amount,
            status: debitYm <= currentYm ? 'confirmed' : 'preliminary',
          });
        }
      }
      const totalDeduction =
        plannedTotal + cardBilling.confirmedAmount + cardBilling.preliminaryAmount;
      map.set(acc.id, {
        plannedTotal,
        cardConfirmed: cardBilling.confirmedAmount,
        cardPreliminary: cardBilling.preliminaryAmount,
        totalDeduction,
        availableBalance: currentBal - totalDeduction,
        plannedItems: accPlanned,
        linkedCardItems,
      });
    }
    return map;
  }, [assetAccounts, accountBalances, plannedExpenses, accounts, transactions, categoryNameMap, todayStr]);

  const totalAssets = useMemo(
    () => assetAccounts.reduce((sum, acc) => sum + (accountBalances[acc.id] ?? 0), 0),
    [assetAccounts, accountBalances]
  );

  const totalPlannedDeduction = useMemo(
    () =>
      assetAccounts.reduce(
        (sum, acc) => sum + (accountDeductionMap.get(acc.id)?.totalDeduction ?? 0),
        0
      ),
    [assetAccounts, accountDeductionMap]
  );

  const totalAvailable = totalAssets - totalPlannedDeduction;

  const primaryCardBankInfo = useMemo(() => {
    const activeCards = accounts.filter((a) => a.isActive && a.type === 'credit_card');
    const primaryBankId =
      activeCards.find((c) => c.paymentAccountId)?.paymentAccountId ||
      assetAccounts.find((a) => a.type === 'bank')?.id;
    if (!primaryBankId) return null;
    const bankAcc = accountMap.get(primaryBankId);
    if (!bankAcc) return null;
    const detail = accountDeductionMap.get(primaryBankId);
    if (!detail) return null;
    const bankBal = accountBalances[primaryBankId] ?? 0;
    const afterConfirmed = bankBal - detail.cardConfirmed;
    const afterNextMonth = afterConfirmed - detail.cardPreliminary;
    const linkedCard = activeCards.find((c) => c.paymentAccountId === primaryBankId);
    const closingLabel =
      (linkedCard?.closingDay ?? 31) >= 29 ? '月末締め' : `${linkedCard?.closingDay}日締め`;
    const paymentDayLabel = `翌月${linkedCard?.paymentDay ?? 26}日引き落とし`;

    return {
      bankAcc,
      bankBal,
      confirmed: detail.cardConfirmed,
      preliminary: detail.cardPreliminary,
      afterConfirmed,
      afterNextMonth,
      scheduleLabel: `${closingLabel} / ${paymentDayLabel}`,
    };
  }, [accounts, assetAccounts, accountMap, accountDeductionMap, accountBalances]);

  const recentTransactions = useMemo(
    () =>
      [...transactions]
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
        .slice(0, 6),
    [transactions]
  );

  const enrichedSavingsGoals = useMemo(() => {
    return savingsGoals.map((goal) => {
      const pct =
        goal.targetAmount > 0
          ? Math.min(100, Math.round((goal.currentAmount / goal.targetAmount) * 100))
          : 0;
      const remaining = Math.max(0, goal.targetAmount - goal.currentAmount);
      return { ...goal, pct, remaining };
    });
  }, [savingsGoals]);

  const budgetTarget = budget.totalAmount || 0;
  const budgetDiff = budgetTarget > 0 ? budgetTarget - forecast.estimatedExpense : null;
  const remainingDaysInMonth = Math.max(1, forecast.daysInMonth - forecast.elapsedDays);

  const topCategories: CubeCategoryItem[] = useMemo(() => {
    const entries = Object.entries(categoryBreakdown).filter(([, amt]) => amt > 0);
    const total = entries.reduce((sum, [, amt]) => sum + amt, 0) || 1;
    return entries
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([catId, amount]) => {
        const cat = categoryMap.get(catId);
        return {
          id: catId,
          name: cat?.name || '未分類',
          color: cat?.color || '#3B82F6',
          amount,
          pct: Math.round((amount / total) * 100),
        };
      });
  }, [categoryBreakdown, categoryMap]);

  const expenseRanking: CubeRankingItem[] = useMemo(() => {
    return transactions
      .filter((tx) => {
        if (tx.type !== 'expense' || tx.transferGroupId) return false;
        const catName = (tx.categoryId && categoryNameMap.get(tx.categoryId)) || '';
        const desc = tx.description || '';
        if (
          catName.includes('両替') ||
          catName.includes('調整') ||
          desc.includes('両替') ||
          desc.includes('調整')
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount))
      .slice(0, 5)
      .map((tx) => {
        const parts = tx.date.split('-');
        const dateLabel =
          parts.length === 3
            ? `${parts[0]}/${parseInt(parts[1], 10)}/${parseInt(parts[2], 10)}`
            : tx.date;
        return {
          id: tx.id,
          title: tx.description || '無題の支出',
          categoryName: (tx.categoryId && categoryNameMap.get(tx.categoryId)) || '未分類',
          dateLabel,
          amount: Math.round(Math.abs(tx.amount)),
        };
      });
  }, [transactions, categoryNameMap]);

  const battleCurrentVal =
    battleMetric === 'expense'
      ? battleMode === 'forecast'
        ? comparison.currentExpense + plannedSummary.total
        : comparison.currentExpense
      : battleMode === 'forecast'
      ? comparison.currentNet - plannedSummary.total
      : comparison.currentNet;
  const battlePrevVal =
    battleMetric === 'expense' ? comparison.prevExpense : comparison.prevNet;
  const battleMax = Math.max(Math.abs(battleCurrentVal), Math.abs(battlePrevVal), 1);
  const battleDiff = battleCurrentVal - battlePrevVal;
  const battleIsWinning = battleMetric === 'expense' ? battleDiff <= 0 : battleDiff >= 0;

  const maskText = (formatted: string) => (hideAmounts ? '••••' : formatted);

  return (
    <div className="-mx-4 sm:-mx-6 lg:-mx-8 -mt-3 md:-mt-5 px-4 sm:px-6 lg:px-8 pt-4 md:pt-6 pb-6 bg-white dark:bg-[#0B1120] min-h-full space-y-7">
      {/* ① ヘッダー・挨拶 */}
      <div className="flex items-start justify-between gap-3 animate-fadeIn">
        <div>
          <p className="text-[11px] font-bold tracking-wider uppercase text-[#8490A3] dark:text-slate-400">
            {monthEn} {displayYear} ・ {displayYear}年{displayMonth}月
          </p>
          <h1 className="text-2xl font-extrabold text-[#172033] dark:text-slate-50 tracking-tight mt-0.5">
            おかえりなさい。
          </h1>
          <p className="text-xs text-[#8490A3] dark:text-slate-400 mt-0.5">
            今月の家計状況を確認しましょう。
          </p>
        </div>

        <Link
          to="/forecast"
          className="w-10 h-10 rounded-full bg-slate-100/90 dark:bg-slate-800 flex items-center justify-center text-[#172033] dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-slate-700 active:scale-95 transition shrink-0 relative"
          aria-label="予定・予測通知"
          title="支出予測・予定を見る"
        >
          <Bell className="w-4 h-4" />
          {plannedSummary.items.length > 0 && (
            <span className="absolute top-2 right-2.5 w-2 h-2 rounded-full bg-blue-500 ring-2 ring-white dark:ring-slate-800" />
          )}
        </Link>
      </div>

      {/* ② 6面 3Dキューブ統合ダッシュボードカード */}
      <div className="animate-stagger-1">
        <CubeDashboardCard
          hideAmounts={hideAmounts}
          budgetTotal={budgetTarget}
          monthlyExpense={monthlyCashFlow.expense}
          remainingDaysInMonth={remainingDaysInMonth}
          topCategories={topCategories}
          expenseRanking={expenseRanking}
          forecastFaceNode={
            <div className="w-full h-full rounded-3xl p-4 sm:p-5 bg-[#F8FAFC] dark:bg-[#151E2F] border border-slate-200/80 dark:border-slate-700/60 shadow-[0_18px_38px_-14px_rgba(23,32,51,0.16)] flex flex-col justify-between">
              {/* 上段: 月末支出予想 */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-7 h-7 rounded-xl bg-slate-100 dark:bg-slate-800 text-[#172033] dark:text-slate-200 flex items-center justify-center shrink-0">
                      <TrendingDown className="w-3.5 h-3.5" />
                    </div>
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-xs font-extrabold text-[#172033] dark:text-slate-100 truncate">
                        月末支出予想
                      </span>
                      <span className="px-1.5 py-0.5 rounded-full bg-slate-200/70 dark:bg-slate-800 text-[9.5px] font-bold text-[#8490A3] shrink-0">
                        {forecast.isFinalized ? '確定' : '推定'}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-base font-extrabold text-[#172033] dark:text-slate-50 tabular-nums">
                      {hideAmounts ? '••••' : `¥${forecast.estimatedExpense.toLocaleString()}`}
                    </span>
                    <Link
                      to="/forecast"
                      onClick={(e) => e.stopPropagation()}
                      className="text-[10.5px] font-bold text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      詳細
                    </Link>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 text-[10.5px] text-[#8490A3] tabular-nums">
                  <span className="truncate">
                    1日平均 {maskText(`¥${forecast.dailyAvg.toLocaleString()}`)} ・ 予定込{' '}
                    {maskText(`¥${forecastExpenseWithPlanned.toLocaleString()}`)}
                  </span>
                  {budgetDiff !== null && (
                    <span
                      className={`font-bold shrink-0 ${
                        budgetDiff < 0
                          ? 'text-rose-600'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {budgetDiff < 0
                        ? `予算超過 ${maskText(`${Math.abs(budgetDiff).toLocaleString()}円`)}`
                        : `予算残 ${maskText(`${budgetDiff.toLocaleString()}円`)}`}
                    </span>
                  )}
                </div>
              </div>

              <div className="border-t border-slate-200/80 dark:border-slate-700/60 my-1.5" />

              {/* 下段: 今月支払い予定（カード） */}
              {primaryCardBankInfo ? (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-7 h-7 rounded-xl bg-slate-100 dark:bg-slate-800 text-[#172033] dark:text-slate-200 flex items-center justify-center shrink-0">
                        <CreditCard className="w-3.5 h-3.5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-[#172033] dark:text-slate-100 truncate">
                          今月支払い予定（カード）
                        </p>
                        <p className="text-[9.5px] text-[#8490A3] truncate">
                          {primaryCardBankInfo.scheduleLabel}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        window.dispatchEvent(new CustomEvent('kakeibo:open-planned-modal'));
                      }}
                      className="w-7 h-7 rounded-full bg-slate-200/70 dark:bg-slate-800 text-[#172033] dark:text-slate-200 flex items-center justify-center shrink-0 hover:bg-slate-300/70 active:scale-95 transition"
                      aria-label="支出予定を追加"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 text-center">
                    <div className="rounded-xl bg-white/80 dark:bg-slate-800/70 px-1.5 py-1.5 border border-slate-200/60 dark:border-slate-700/50">
                      <p className="text-[9.5px] text-[#8490A3]">確定</p>
                      <p className="text-[11px] font-extrabold text-[#172033] dark:text-slate-100 tabular-nums truncate">
                        {hideAmounts ? '••••' : `¥${primaryCardBankInfo.confirmed.toLocaleString()}`}
                      </p>
                    </div>
                    <div className="rounded-xl bg-white/80 dark:bg-slate-800/70 px-1.5 py-1.5 border border-slate-200/60 dark:border-slate-700/50">
                      <p className="text-[9.5px] text-[#8490A3]">速報</p>
                      <p className="text-[11px] font-extrabold text-[#172033] dark:text-slate-100 tabular-nums truncate">
                        {hideAmounts
                          ? '••••'
                          : `¥${primaryCardBankInfo.preliminary.toLocaleString()}`}
                      </p>
                    </div>
                    <div className="rounded-xl bg-white/80 dark:bg-slate-800/70 px-1.5 py-1.5 border border-slate-200/60 dark:border-slate-700/50">
                      <p className="text-[9.5px] text-[#8490A3]">支払後</p>
                      <p
                        className={`text-[11px] font-extrabold tabular-nums truncate ${
                          primaryCardBankInfo.afterConfirmed >= 0
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-rose-600'
                        }`}
                      >
                        {hideAmounts
                          ? '••••'
                          : `¥${primaryCardBankInfo.afterConfirmed.toLocaleString()}`}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[10px] text-[#8490A3] tabular-nums">
                    <span className="truncate">
                      {primaryCardBankInfo.bankAcc.name}{' '}
                      {hideAmounts ? '••••' : `¥${primaryCardBankInfo.bankBal.toLocaleString()}`}
                    </span>
                    <span className="shrink-0">
                      来月支払後{' '}
                      {hideAmounts
                        ? '••••'
                        : `¥${primaryCardBankInfo.afterNextMonth.toLocaleString()}`}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between py-2">
                  <span className="text-xs text-[#8490A3]">カード支払い連携口座なし</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      window.dispatchEvent(new CustomEvent('kakeibo:open-planned-modal'));
                    }}
                    className="px-3 py-1 rounded-full bg-slate-200/70 dark:bg-slate-800 text-[11px] font-bold text-[#172033] dark:text-slate-200"
                  >
                    + 予定追加
                  </button>
                </div>
              )}
            </div>
          }
          assetsFaceNode={
            <div
              className="w-full h-full rounded-3xl p-5 sm:p-6 text-white overflow-hidden shadow-[0_18px_38px_-14px_rgba(15,23,42,0.52)] flex flex-col justify-between"
              style={{
                background: 'linear-gradient(145deg, #16284C 0%, #0F1C36 55%, #091326 100%)',
              }}
            >
              <div className="pointer-events-none absolute -top-24 -right-20 w-64 h-64 rounded-full bg-blue-400/10 blur-3xl" />

              <div className="relative z-10 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold tracking-wider text-slate-300">
                    TOTAL ASSETS / 総資産
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/10 text-[10px] font-semibold text-slate-300">
                    <RotateCw className="w-2.5 h-2.5" />
                    <span>6面スワイプ</span>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setHideAmounts((prev) => !prev);
                  }}
                  className="p-1.5 -mr-1.5 rounded-full text-slate-300 hover:text-white hover:bg-white/10 transition"
                  aria-label={hideAmounts ? '金額を表示' : '金額を非表示'}
                >
                  {hideAmounts ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              <div className="relative z-10 my-1">
                {hideAmounts ? (
                  <span className="text-4xl font-extrabold tracking-tight tabular-nums">
                    •••••• 円
                  </span>
                ) : (
                  <AnimatedNumber
                    value={totalAssets}
                    suffix=" 円"
                    className="text-4xl font-extrabold tracking-tight leading-none"
                  />
                )}
              </div>

              <div className="relative z-10 flex items-center justify-between gap-2 pb-3 border-b border-white/10 text-xs">
                <span
                  className={`inline-flex items-center gap-1 font-bold tabular-nums ${
                    assetDeltaFromPrevMonth >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  <TrendingUp className="w-3.5 h-3.5" />
                  <span>
                    前月比{' '}
                    {hideAmounts
                      ? '••••'
                      : `${assetDeltaFromPrevMonth >= 0 ? '+' : '-'}${Math.abs(
                          assetDeltaFromPrevMonth
                        ).toLocaleString()}円`}
                  </span>
                </span>
                <span className="text-[11px] text-slate-300 tabular-nums">
                  利用可能 {hideAmounts ? '••••' : `${totalAvailable.toLocaleString()}円`}
                </span>
              </div>

              <div className="relative z-10 grid grid-cols-2 gap-4 pt-3">
                <div>
                  <p className="text-[11px] text-slate-300 font-medium">今月の収入</p>
                  <p className="text-lg sm:text-xl font-extrabold text-white tabular-nums mt-0.5">
                    {hideAmounts ? (
                      '•••• 円'
                    ) : (
                      <AnimatedNumber value={monthlyCashFlow.income} suffix="円" />
                    )}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-300 font-medium">今月の支出</p>
                  <p className="text-lg sm:text-xl font-extrabold text-white tabular-nums mt-0.5">
                    {hideAmounts ? (
                      '•••• 円'
                    ) : (
                      <AnimatedNumber value={monthlyCashFlow.expense} suffix="円" />
                    )}
                  </p>
                </div>
              </div>
            </div>
          }
          battleFaceNode={
            <div className="w-full h-full rounded-3xl p-5 sm:p-6 bg-[#F8FAFC] dark:bg-[#151E2F] border border-slate-200/80 dark:border-slate-700/60 shadow-[0_18px_38px_-14px_rgba(23,32,51,0.16)] flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-extrabold text-[#172033] dark:text-slate-100">
                    先月対決 🥊
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 text-[10px] font-semibold text-[#8490A3] dark:text-slate-400 border border-slate-200/70 dark:border-slate-700">
                    <RotateCw className="w-2.5 h-2.5" />
                    <span>キューブ</span>
                  </span>
                </div>

                <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                  <div className="inline-flex p-0.5 rounded-full bg-slate-200/70 dark:bg-slate-800">
                    <button
                      type="button"
                      onClick={() => setBattleMode('actual')}
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold transition ${
                        battleMode === 'actual'
                          ? 'bg-white dark:bg-slate-900 text-[#172033] dark:text-white shadow-sm'
                          : 'text-[#8490A3]'
                      }`}
                    >
                      実績
                    </button>
                    <button
                      type="button"
                      onClick={() => setBattleMode('forecast')}
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold transition ${
                        battleMode === 'forecast'
                          ? 'bg-white dark:bg-slate-900 text-[#172033] dark:text-white shadow-sm'
                          : 'text-[#8490A3]'
                      }`}
                    >
                      予測
                    </button>
                  </div>
                  <div className="inline-flex p-0.5 rounded-full bg-slate-200/70 dark:bg-slate-800">
                    <button
                      type="button"
                      onClick={() => setBattleMetric('expense')}
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold transition ${
                        battleMetric === 'expense'
                          ? 'bg-white dark:bg-slate-900 text-[#172033] dark:text-white shadow-sm'
                          : 'text-[#8490A3]'
                      }`}
                    >
                      支出
                    </button>
                    <button
                      type="button"
                      onClick={() => setBattleMetric('net')}
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold transition ${
                        battleMetric === 'net'
                          ? 'bg-white dark:bg-slate-900 text-[#172033] dark:text-white shadow-sm'
                          : 'text-[#8490A3]'
                      }`}
                    >
                      収支
                    </button>
                  </div>
                </div>
              </div>

              <div
                className={`px-3.5 py-2 rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 ${
                  battleIsWinning
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                    : 'bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400'
                }`}
              >
                {battleIsWinning ? (
                  <Sparkles className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                )}
                <span>
                  {battleMetric === 'expense'
                    ? battleDiff > 0
                      ? `先月より ${Math.abs(battleDiff).toLocaleString()} 円ペース早め`
                      : `先月より ${Math.abs(battleDiff).toLocaleString()} 円ペース抑えめ`
                    : battleDiff < 0
                    ? `先月より ${Math.abs(battleDiff).toLocaleString()} 円黒字が減少`
                    : `先月より ${Math.abs(battleDiff).toLocaleString()} 円黒字が増加`}
                </span>
              </div>

              <div className="space-y-2.5">
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-bold text-[#172033] dark:text-slate-200">
                      今月（1日〜{comparison.cutoffDay}日
                      {battleMode === 'forecast' ? '・予定込' : ''}）
                    </span>
                    <span className="font-extrabold text-[#172033] dark:text-slate-100 tabular-nums">
                      {maskText(`${battleCurrentVal.toLocaleString()} 円`)}
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-200/70 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500 ease-out"
                      style={{
                        width: `${Math.min(100, Math.round((Math.abs(battleCurrentVal) / battleMax) * 100))}%`,
                        backgroundColor:
                          battleMetric === 'expense' ? customColors.expense : customColors.summary,
                      }}
                    />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-bold text-[#8490A3] dark:text-slate-400">
                      先月（同日まで）
                    </span>
                    <span className="font-bold text-[#8490A3] dark:text-slate-400 tabular-nums">
                      {maskText(`${battlePrevVal.toLocaleString()} 円`)}
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-200/70 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-slate-300 dark:bg-slate-600 transition-all duration-500 ease-out"
                      style={{
                        width: `${Math.min(100, Math.round((Math.abs(battlePrevVal) / battleMax) * 100))}%`,
                      }}
                    />
                  </div>
                </div>
              </div>
            </div>
          }
        />
      </div>

      {/* ③ 収支サマリー（通常収支＋特別費を合算した「実際の収支」） */}
      <div className="space-y-4 animate-stagger-2">
        <div className="grid grid-cols-2 gap-4 px-1">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-[#8490A3] dark:text-slate-400">通常収支</p>
            <p
              className={`text-2xl font-extrabold tabular-nums ${
                monthlyCashFlow.netSavings >= 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {hideAmounts
                ? '••••'
                : `${monthlyCashFlow.netSavings >= 0 ? '+' : '-'}${Math.abs(
                    monthlyCashFlow.netSavings
                  ).toLocaleString()}円`}
            </p>
          </div>

          <div className="space-y-1">
            <p className="text-xs font-semibold text-[#8490A3] dark:text-slate-400">特別費</p>
            <p className="text-2xl font-extrabold text-[#172033] dark:text-slate-100 tabular-nums">
              {hideAmounts ? '••••' : `${specialTotals.monthlySpecialExpense.toLocaleString()}円`}
            </p>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 px-1">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xs font-semibold text-[#8490A3] dark:text-slate-400">
              実際の収支（貯蓄率 {monthlyCashFlow.income > 0 ? `${actualSavingsRate}%` : '—'}）
            </span>
            <span
              className={`text-xl font-extrabold tabular-nums ${
                actualNetWithSpecial >= 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {hideAmounts
                ? '••••'
                : `${actualNetWithSpecial >= 0 ? '+' : '-'}${Math.abs(
                    actualNetWithSpecial
                  ).toLocaleString()}円`}
            </span>
          </div>
          <p className="text-[11px] text-[#8490A3] dark:text-slate-400 mt-1">
            {actualNetWithSpecial >= 0
              ? `今月は特別費を含めて ${actualNetWithSpecial.toLocaleString()}円 資産が増える計算です。`
              : specialTotals.monthlySpecialExpense > 0
              ? `今月は特別費を含め支出が収入を ${Math.abs(
                  actualNetWithSpecial
                ).toLocaleString()}円 上回っています。`
              : `今月は支出が収入を ${Math.abs(
                  actualNetWithSpecial
                ).toLocaleString()}円 上回っています。`}
          </p>
        </div>
      </div>

      {/* ④ 支出推移グラフ（通常費＋特別費のスタック棒グラフ） */}
      <div className="pt-2 space-y-2.5 animate-stagger-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-base font-extrabold text-[#172033] dark:text-slate-50">
            今月の支出推移
          </h2>
          <Link
            to="/analytics/trend"
            className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-0.5"
          >
            <span>詳細</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="px-1">
          <ExpenseStackedLegend />
        </div>

        <div className="h-44">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={monthlyExpenseTrend}
              margin={{ top: 22, right: 6, left: 6, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: '#8490A3', fontWeight: 600 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis hide />
              <Tooltip content={<ExpenseBreakdownTooltip />} />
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
              >
                <LabelList
                  dataKey="shortLabel"
                  position="top"
                  style={{ fontSize: 10, fontWeight: 700, fill: '#172033' }}
                />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* ⑥ 口座残高・利用可能残高 */}
      <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 space-y-3 animate-stagger-5">
        <div className="flex items-baseline justify-between px-1">
          <h2 className="text-base font-extrabold text-[#172033] dark:text-slate-50">口座残高</h2>
          <p className="text-xs font-bold text-[#8490A3] tabular-nums">
            利用可能{' '}
            <span className="text-sm font-extrabold text-[#172033] dark:text-slate-100">
              {hideAmounts ? '••••' : `¥${totalAvailable.toLocaleString()}`}
            </span>
          </p>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {assetAccounts.map((acc) => {
            const Icon = getAccountIcon(acc.type, acc.name);
            const currentBal = accountBalances[acc.id] ?? 0;
            const detail = accountDeductionMap.get(acc.id);
            const isExpanded = expandedAccountId === acc.id;
            const deduction = detail?.totalDeduction ?? 0;
            const available = detail?.availableBalance ?? currentBal;

            return (
              <div key={acc.id} className="py-2.5">
                <button
                  type="button"
                  onClick={() => setExpandedAccountId(isExpanded ? null : acc.id)}
                  className="w-full flex items-center justify-between gap-3 py-1 text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-[#172033] dark:text-slate-200 flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#172033] dark:text-slate-100 truncate">
                        {acc.name}
                      </p>
                      <p className="text-[11px] text-[#8490A3] tabular-nums">
                        現在 {hideAmounts ? '••••' : `¥${currentBal.toLocaleString()}`}
                        {deduction > 0 ? ` / 予定控除 -${deduction.toLocaleString()}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-sm font-extrabold text-[#172033] dark:text-slate-100 tabular-nums">
                      {hideAmounts ? '••••' : `¥${available.toLocaleString()}`}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#8490A3] transition-transform duration-300 ${
                        isExpanded ? 'rotate-180 text-blue-600' : ''
                      }`}
                    />
                  </div>
                </button>

                <div className="accordion-grid" data-open={isExpanded}>
                  <div className="accordion-inner">
                    {detail && (
                      <div className="pt-2 pl-12 pb-1 space-y-1 text-xs text-[#8490A3]">
                        <div className="flex justify-between">
                          <span>現在残高</span>
                          <span className="font-bold text-[#172033] dark:text-slate-200 tabular-nums">
                            {hideAmounts ? '••••' : `¥${currentBal.toLocaleString()}`}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span>支払い予定控除</span>
                          <button
                            type="button"
                            onClick={() => setDeductionModalAccId(acc.id)}
                            className="font-bold text-amber-600 dark:text-amber-400 tabular-nums underline decoration-amber-500/50 underline-offset-2 hover:text-amber-700 inline-flex items-center gap-0.5"
                          >
                            <span>-¥{detail.totalDeduction.toLocaleString()}</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="flex justify-between font-bold text-[#172033] dark:text-slate-100">
                          <span>利用可能残高</span>
                          <span className="tabular-nums">
                            {hideAmounts ? '••••' : `¥${detail.availableBalance.toLocaleString()}`}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ⑦ イベント貯金 */}
      {enrichedSavingsGoals.length > 0 && (
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-base font-extrabold text-[#172033] dark:text-slate-50">
              イベント貯金
            </h2>
            <Link
              to="/goals"
              className="inline-flex items-center gap-0.5 text-xs font-bold text-blue-600 dark:text-blue-400"
            >
              <span>すべて見る</span>
              <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {enrichedSavingsGoals.slice(0, 2).map((goal) => (
              <Link
                key={goal.id}
                to="/goals"
                className="block py-3 space-y-2 hover:opacity-85 transition"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-[#172033] dark:text-slate-200 flex items-center justify-center shrink-0">
                      <PiggyBank className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#172033] dark:text-slate-100 truncate">
                        {goal.title}
                      </p>
                      <p className="text-[11px] text-[#8490A3] tabular-nums">
                        積立 ¥{goal.currentAmount.toLocaleString()} / 目標 ¥
                        {goal.targetAmount.toLocaleString()}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-extrabold text-[#172033] dark:text-slate-200 tabular-nums shrink-0">
                    {goal.pct}%
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden ml-12">
                  <div
                    className="h-full rounded-full bg-blue-500 transition-all duration-500"
                    style={{ width: `${goal.pct}%` }}
                  />
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* ⑧ 最近の取引 */}
      <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-base font-extrabold text-[#172033] dark:text-slate-50">
            最近の取引
          </h2>
          <Link
            to="/transactions"
            className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline"
          >
            すべて見る
          </Link>
        </div>

        <div className="divide-y divide-slate-100/80 dark:divide-slate-800/70">
          {recentTransactions.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#8490A3]">まだ取引がありません</p>
          ) : (
            recentTransactions.map((tx) => {
              const cat = tx.categoryId ? categoryMap.get(tx.categoryId) : undefined;
              const acc = accountMap.get(tx.accountId);
              const isPositive = tx.type === 'income' || tx.type === 'transfer_in';
              const dateParts = tx.date.split('-');
              const dateLabel =
                dateParts.length === 3
                  ? `${parseInt(dateParts[1], 10)}月${parseInt(dateParts[2], 10)}日`
                  : tx.date;

              return (
                <div key={tx.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: cat?.color || '#64748b' }}
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#172033] dark:text-slate-100 truncate">
                        {tx.description}
                      </p>
                      <p className="text-[11px] text-[#8490A3] truncate">
                        {dateLabel} ・ {cat?.name || (tx.type === 'adjustment' ? '調整' : '未分類')} ・{' '}
                        {acc?.name || '不明'}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`text-sm font-extrabold tabular-nums shrink-0 ${
                      isPositive
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-[#172033] dark:text-slate-100'
                    }`}
                  >
                    {isPositive ? '+' : '−'}
                    {hideAmounts
                      ? '••••'
                      : `${Math.round(Math.abs(tx.amount)).toLocaleString()}円`}
                  </span>
                </div>
              );
            })
          )}
        </div>
      </div>

      {deductionModalAccId && (() => {
        const modalAcc = assetAccounts.find((a) => a.id === deductionModalAccId);
        const modalDetail = accountDeductionMap.get(deductionModalAccId);
        if (!modalAcc || !modalDetail) return null;
        return createPortal(
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-sm p-0 sm:p-4"
            onClick={() => setDeductionModalAccId(null)}
          >
            <div
              className="w-full sm:max-w-md bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl border border-slate-100 dark:border-slate-800 space-y-4 max-h-[85dvh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-bold text-amber-600 dark:text-amber-400">支払い予定控除の内訳</p>
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-50">
                    {modalAcc.name}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setDeductionModalAccId(null)}
                  className="p-1.5 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                  aria-label="閉じる"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-2 rounded-2xl bg-slate-50 dark:bg-slate-800/70 p-3.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">カード引き落とし（確定分）</span>
                  <span className="font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                    -¥{modalDetail.cardConfirmed.toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">カード引き落とし（速報分）</span>
                  <span className="font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                    -¥{modalDetail.cardPreliminary.toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">
                    支出予定（未完了 {modalDetail.plannedItems.length}件）
                  </span>
                  <span className="font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                    -¥{modalDetail.plannedTotal.toLocaleString()}
                  </span>
                </div>
                <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex justify-between font-extrabold text-sm">
                  <span className="text-slate-900 dark:text-slate-100">控除合計</span>
                  <span className="text-amber-600 dark:text-amber-400 tabular-nums">
                    -¥{modalDetail.totalDeduction.toLocaleString()}
                  </span>
                </div>
              </div>

              {modalDetail.linkedCardItems.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                    紐付けカードの引き落とし予定（支出予定）
                  </p>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-2xl border border-slate-100 dark:border-slate-800 px-3">
                    {modalDetail.linkedCardItems.map((c, idx) => (
                      <div key={`${c.cardId}-${c.debitDate}-${idx}`} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="font-bold text-slate-800 dark:text-slate-100 truncate">
                              {c.cardName}
                            </p>
                            <span
                              className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full shrink-0 ${
                                c.status === 'confirmed'
                                  ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                                  : 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                              }`}
                            >
                              {c.status === 'confirmed' ? '確定' : '速報'}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400 tabular-nums">
                            引落予定日: {c.debitDate}
                          </p>
                        </div>
                        <span className="font-bold text-amber-600 dark:text-amber-400 tabular-nums shrink-0">
                          -¥{Math.round(Math.abs(c.amount)).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {modalDetail.plannedItems.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
                    この口座の支出予定明細
                  </p>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-2xl border border-slate-100 dark:border-slate-800 px-3">
                    {modalDetail.plannedItems.map((item) => (
                      <div key={item.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <p className="font-bold text-slate-800 dark:text-slate-100 truncate">
                            {item.description}
                          </p>
                          <p className="text-[11px] text-slate-400 tabular-nums">{item.dueDate}</p>
                        </div>
                        <span className="font-bold text-amber-600 dark:text-amber-400 tabular-nums shrink-0">
                          -¥{Math.round(Math.abs(item.amount)).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex gap-2">
                <Link
                  to="/forecast"
                  onClick={() => setDeductionModalAccId(null)}
                  className="flex-1 py-2.5 rounded-2xl bg-primary-600 text-white text-xs font-bold text-center hover:bg-primary-700 transition"
                >
                  収支予測で詳しく見る
                </Link>
                <button
                  type="button"
                  onClick={() => setDeductionModalAccId(null)}
                  className="px-4 py-2.5 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold"
                >
                  閉じる
                </button>
              </div>
            </div>
          </div>,
          document.body
        );
      })()}
    </div>
  );
};