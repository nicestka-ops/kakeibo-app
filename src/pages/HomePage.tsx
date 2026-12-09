import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '@/contexts/AppContext';
import { useTheme } from '@/contexts/ThemeContext';
import { AnimatedNumber } from '@/components/common/AnimatedNumber';
import {
  calculateEndOfMonthForecast,
  calculateLastMonthComparison,
  calculateLinkedCardBillingForBank,
  getMonthlyPlannedExpenses,
} from '@/services/calculation/forecast';
import {
  calculateSpecialExpenseTotals,
  generateAssetTrend,
  generateMonthlyTrend,
} from '@/services/calculation/balanceEngine';
import { getTodayDateString } from '@/services/calculation/cardBilling';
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
  ArrowUpDown,
  CreditCard,
  Eye,
  EyeOff,
  Bell,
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

type HeroCardId = 'summary' | 'battle';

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
    selectedYearMonth,
  } = useApp();
  const { customColors } = useTheme();

  // 金額表示／非表示トグル
  const [hideAmounts, setHideAmounts] = useState(false);

  // 2枚スタックカード（「今月の収支」「先月対決」）の状態管理
  const [activeHero, setActiveHero] = useState<HeroCardId>('summary');
  const [isSwappingHero, setIsSwappingHero] = useState(false);
  const swapTimerRef = useRef<number | null>(null);

  const [summaryTab, setSummaryTab] = useState<'actual' | 'forecast'>('actual');
  const [battleMetric, setBattleMetric] = useState<'expense' | 'net'>('expense');
  const [battleMode, setBattleMode] = useState<'actual' | 'forecast'>('actual');
  const [expandedAccountId, setExpandedAccountId] = useState<string | null>(null);
  const [isForecastExpanded, setIsForecastExpanded] = useState(false);
  const [isCardPaymentExpanded, setIsCardPaymentExpanded] = useState(false);

  useEffect(() => {
    return () => {
      if (swapTimerRef.current) {
        window.clearTimeout(swapTimerRef.current);
      }
    };
  }, []);

  const handleSwapHeroCards = () => {
    if (isSwappingHero) return;
    setIsSwappingHero(true);
    setActiveHero((prev) => (prev === 'summary' ? 'battle' : 'summary'));
    swapTimerRef.current = window.setTimeout(() => {
      setIsSwappingHero(false);
    }, 460);
  };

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

  // 既存の計算関数をそのまま利用した支出推移＆総資産前月比
  const monthlyExpenseTrend = useMemo(
    () =>
      generateMonthlyTrend(transactions, 6, categoryNameMap).map((d) => ({
        ...d,
        label: `${parseInt(d.month.slice(5), 10)}月`,
        shortLabel:
          d.expense >= 10000
            ? `${(d.expense / 10000).toFixed(1)}万円`
            : d.expense > 0
            ? `${Math.round(d.expense / 1000)}千円`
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
  const forecastNetWithPlanned = monthlyCashFlow.income - forecastExpenseWithPlanned;

  const assetAccounts = useMemo(
    () =>
      accounts
        .filter((a) => a.isActive && a.type !== 'credit_card')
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
      }
    >();

    for (const acc of assetAccounts) {
      const currentBal = accountBalances[acc.id] ?? 0;
      const accPlanned = plannedExpenses.filter(
        (p) => !p.isCompleted && p.kind !== 'income' && p.accountId === acc.id
      );
      const plannedTotal = accPlanned.reduce((s, p) => s + Math.round(Math.abs(p.amount)), 0);
      const cardBilling = calculateLinkedCardBillingForBank(
        acc.id,
        accounts,
        transactions,
        categoryNameMap,
        todayStr
      );
      const totalDeduction =
        plannedTotal + cardBilling.confirmedAmount + cardBilling.preliminaryAmount;
      map.set(acc.id, {
        plannedTotal,
        cardConfirmed: cardBilling.confirmedAmount,
        cardPreliminary: cardBilling.preliminaryAmount,
        totalDeduction,
        availableBalance: currentBal - totalDeduction,
        plannedItems: accPlanned,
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
  const savingsRate =
    monthlyCashFlow.income > 0
      ? Math.round((monthlyCashFlow.netSavings / monthlyCashFlow.income) * 100)
      : 0;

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

  const isSummaryFront = activeHero === 'summary';
  const summaryDisplayNet =
    summaryTab === 'actual' ? monthlyCashFlow.netSavings : forecastNetWithPlanned;
  const summaryDisplayExpense =
    summaryTab === 'actual' ? monthlyCashFlow.expense : forecastExpenseWithPlanned;

  const maskText = (formatted: string) => (hideAmounts ? '••••' : formatted);

  return (
    <div className="bg-white dark:bg-[#0F172A] rounded-3xl px-4 sm:px-6 py-5 sm:py-6 space-y-7 shadow-[0_1px_12px_rgba(15,23,42,0.03)]">
      {/* ① ヘッダー・挨拶（シームレス空間） */}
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

      {/* ② 濃紺の総資産メインカード */}
      <div
        className="rounded-3xl p-5 sm:p-6 text-white relative overflow-hidden shadow-[0_18px_38px_-14px_rgba(15,23,42,0.52)] animate-stagger-1"
        style={{
          background: 'linear-gradient(145deg, #16284C 0%, #0F1C36 55%, #091326 100%)',
        }}
      >
        <div className="pointer-events-none absolute -top-24 -right-20 w-64 h-64 rounded-full bg-blue-400/10 blur-3xl" />

        <div className="relative z-10 flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold tracking-wider text-slate-300">
            TOTAL ASSETS / 総資産
          </span>
          <button
            type="button"
            onClick={() => setHideAmounts((prev) => !prev)}
            className="p-1.5 -mr-1.5 rounded-full text-slate-300 hover:text-white hover:bg-white/10 transition"
            aria-label={hideAmounts ? '金額を表示' : '金額を非表示'}
          >
            {hideAmounts ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>

        <div className="relative z-10 mt-1.5 mb-3">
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

        <div className="relative z-10 flex items-center justify-between gap-2 pb-4 border-b border-white/10 text-xs">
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

        <div className="relative z-10 grid grid-cols-2 gap-4 pt-4">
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

      {/* ③ 収支サマリー（四角い枠に閉じ込めず、同じ空間で整然と整理） */}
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
            <p className="text-xs font-semibold text-[#8490A3] dark:text-slate-400">
              {specialTotals.monthlySpecialExpense > 0 ? '特別費' : '予定込み収支'}
            </p>
            <p className="text-2xl font-extrabold text-[#172033] dark:text-slate-100 tabular-nums">
              {hideAmounts
                ? '••••'
                : specialTotals.monthlySpecialExpense > 0
                ? `${specialTotals.monthlySpecialExpense.toLocaleString()}円`
                : `${forecastNetWithPlanned >= 0 ? '+' : '-'}${Math.abs(
                    forecastNetWithPlanned
                  ).toLocaleString()}円`}
            </p>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 px-1">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xs font-semibold text-[#8490A3] dark:text-slate-400">
              実際の収支（貯蓄率 {monthlyCashFlow.income > 0 ? `${savingsRate}%` : '—'}）
            </span>
            <span
              className={`text-xl font-extrabold tabular-nums ${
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
            </span>
          </div>
          <p className="text-[11px] text-[#8490A3] dark:text-slate-400 mt-1">
            {monthlyCashFlow.netSavings >= 0
              ? `今月は ${monthlyCashFlow.netSavings.toLocaleString()}円 資産が増えるペースです。`
              : `今月は支出が収入を ${Math.abs(
                  monthlyCashFlow.netSavings
                ).toLocaleString()}円 上回っています。`}
          </p>
        </div>
      </div>

      {/* ④ 2枚のスタックカード（「今月の収支」＆「先月対決」※重なり・上下浮遊・タップ入替を完全維持） */}
      <div className="pt-12 grid grid-cols-1 items-start relative animate-stagger-3">
        {/* カード1: 今月の収支（青色カード） */}
        <div
          onClick={handleSwapHeroCards}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') handleSwapHeroCards();
          }}
          style={{
            gridArea: '1 / 1',
            background: `linear-gradient(135deg, ${customColors.summary} 0%, #1D4ED8 100%)`,
          }}
          className={`min-h-[240px] sm:min-h-[256px] flex flex-col justify-between rounded-3xl p-5 sm:p-6 text-white cursor-pointer select-none relative overflow-hidden ${
            isSummaryFront
              ? `z-20 shadow-[0_20px_40px_-14px_rgba(37,99,235,0.4)] ${
                  isSwappingHero ? 'animate-cardBringFront' : 'animate-floatFront'
                }`
              : `z-10 shadow-lg opacity-95 ${
                  isSwappingHero ? 'animate-cardSendBack' : 'animate-floatBack'
                }`
          }`}
        >
          <div className="pointer-events-none absolute -top-20 -right-20 w-52 h-52 rounded-full bg-white/15 blur-2xl" />

          <div className="flex items-center justify-between gap-2 relative z-10">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-bold tracking-wide text-white/90">
                {summaryTab === 'actual' ? '今月の収支' : '今月の予測収支'}
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/15 text-[10px] font-semibold text-white/85">
                <ArrowUpDown className="w-2.5 h-2.5" />
                <span>入替</span>
              </span>
            </div>

            <div
              className="inline-flex p-0.5 rounded-full bg-white/20 fintech-glass"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setSummaryTab('actual')}
                className={`px-3 py-1 rounded-full text-[11px] font-bold transition ${
                  summaryTab === 'actual'
                    ? 'bg-white text-primary-700 shadow-sm'
                    : 'text-white/85 hover:text-white'
                }`}
              >
                実績
              </button>
              <button
                type="button"
                onClick={() => setSummaryTab('forecast')}
                className={`px-3 py-1 rounded-full text-[11px] font-bold transition ${
                  summaryTab === 'forecast'
                    ? 'bg-white text-primary-700 shadow-sm'
                    : 'text-white/85 hover:text-white'
                }`}
              >
                予測
              </button>
            </div>
          </div>

          <div className="relative z-10 my-2">
            {hideAmounts ? (
              <span className="text-3xl sm:text-4xl font-extrabold tabular-nums">•••• 円</span>
            ) : (
              <AnimatedNumber
                value={summaryDisplayNet}
                prefix="¥"
                showSign
                className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-none"
              />
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 relative z-10">
            <div className="rounded-2xl bg-white/15 fintech-glass px-3.5 py-2.5">
              <div className="flex items-center gap-1 text-[11px] font-semibold text-white/85">
                <TrendingUp className="w-3.5 h-3.5 text-emerald-300" />
                <span>収入</span>
              </div>
              <p className="text-base font-extrabold mt-0.5 tabular-nums">
                {hideAmounts ? '••••' : `¥${monthlyCashFlow.income.toLocaleString()}`}
              </p>
            </div>
            <div className="rounded-2xl bg-white/15 fintech-glass px-3.5 py-2.5">
              <div className="flex items-center gap-1 text-[11px] font-semibold text-white/85">
                <TrendingDown className="w-3.5 h-3.5 text-pink-300" />
                <span>{summaryTab === 'actual' ? '支出' : '支出 (予測)'}</span>
              </div>
              <p className="text-base font-extrabold mt-0.5 tabular-nums">
                {hideAmounts ? '••••' : `¥${summaryDisplayExpense.toLocaleString()}`}
              </p>
            </div>
          </div>

          <div className="relative z-10 mt-2">
            {summaryTab === 'forecast' ? (
              <div className="pt-2 border-t border-white/15 text-[11px] text-white/90 space-y-0.5">
                <p className="font-semibold">
                  実績支出 ¥{monthlyCashFlow.expense.toLocaleString()} ＋ 未完了の予定{' '}
                  {plannedSummary.items.length}件 ¥{plannedSummary.total.toLocaleString()}
                </p>
                {plannedSummary.items.slice(0, 2).map((item) => (
                  <p key={item.id} className="text-white/80 truncate">
                    ・{item.dueDate.slice(5).replace('-', '/')} {item.description} ¥
                    {item.amount.toLocaleString()}
                  </p>
                ))}
              </div>
            ) : (
              <p className="text-[10px] text-white/75 text-center">
                確定した取引のみで集計（調整・両替・経費・貯金は除外）
              </p>
            )}
          </div>
        </div>

        {/* カード2: 先月対決（薄いグレー〜白のカード） */}
        <div
          onClick={handleSwapHeroCards}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') handleSwapHeroCards();
          }}
          style={{ gridArea: '1 / 1' }}
          className={`min-h-[240px] sm:min-h-[256px] flex flex-col justify-between rounded-3xl p-5 sm:p-6 bg-[#F8FAFC] dark:bg-[#151E2F] border border-slate-200/70 dark:border-slate-700/60 cursor-pointer select-none space-y-3 ${
            !isSummaryFront
              ? `z-20 shadow-[0_20px_40px_-14px_rgba(23,32,51,0.16)] dark:shadow-[0_20px_40px_-14px_rgba(0,0,0,0.55)] ${
                  isSwappingHero ? 'animate-cardBringFront' : 'animate-floatFront'
                }`
              : `z-10 shadow-md opacity-95 ${
                  isSwappingHero ? 'animate-cardSendBack' : 'animate-floatBack'
                }`
          }`}
        >
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-extrabold text-[#172033] dark:text-slate-100">
                先月対決 🥊
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white dark:bg-slate-800 text-[10px] font-semibold text-[#8490A3] dark:text-slate-400">
                <ArrowUpDown className="w-2.5 h-2.5" />
                <span>入替</span>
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

          <p className="text-[10px] text-[#8490A3] text-center">
            支出は「少ないほど勝ち」、収支は「多いほど勝ち」・カードタップで切替
          </p>
        </div>
      </div>

      {/* ⑤ 支出推移グラフ（カード枠なしで背景に自然に溶け込むレイアウト） */}
      <div className="pt-2 space-y-3 animate-stagger-4">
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
              <Tooltip
                formatter={(v: number) => [`¥${v.toLocaleString()}`, '支出']}
                contentStyle={{
                  borderRadius: 12,
                  border: 'none',
                  boxShadow: '0 4px 14px rgba(15,23,42,0.12)',
                  fontSize: '12px',
                }}
              />
              <Bar dataKey="expense" name="支出" fill="#77B3FF" radius={[10, 10, 0, 0]}>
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

      {/* ⑥ 月末支出予測・クレジットカード支払い予定（枠なし・細い区切り線で整理） */}
      <div className="border-t border-slate-100 dark:border-slate-800/80 divide-y divide-slate-100 dark:divide-slate-800/80 animate-stagger-5">
        {/* 月末支出予測 */}
        <div className="py-3.5">
          <button
            type="button"
            onClick={() => setIsForecastExpanded((prev) => !prev)}
            className="w-full flex items-center justify-between gap-2 text-left py-1"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-[#172033] dark:text-slate-200 flex items-center justify-center shrink-0">
                <TrendingDown className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="text-xs font-bold text-[#172033] dark:text-slate-100">
                    月末支出予測
                  </p>
                  <span className="text-[10px] font-bold text-[#8490A3]">
                    {forecast.isFinalized ? '確定' : '推定'}
                  </span>
                </div>
                <p className="text-[11px] text-[#8490A3] mt-0.5 tabular-nums">
                  {budgetDiff !== null
                    ? budgetDiff < 0
                      ? `予算超過 ${Math.abs(budgetDiff).toLocaleString()}円`
                      : `予算残 ${budgetDiff.toLocaleString()}円`
                    : `1日平均 ¥${forecast.dailyAvg.toLocaleString()}`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="text-base font-extrabold text-[#172033] dark:text-slate-50 tabular-nums">
                {hideAmounts ? '••••' : `¥${forecast.estimatedExpense.toLocaleString()}`}
              </span>
              <ChevronDown
                className={`w-4 h-4 text-[#8490A3] transition-transform duration-300 ${
                  isForecastExpanded ? 'rotate-180 text-blue-600' : ''
                }`}
              />
            </div>
          </button>

          <div className="accordion-grid" data-open={isForecastExpanded}>
            <div className="accordion-inner">
              <div className="pt-3 pl-12 space-y-2 text-xs">
                <p className="text-[11px] text-[#8490A3]">
                  実績 ¥{forecast.actualExpense.toLocaleString()} ÷ {forecast.elapsedDays}日 ×{' '}
                  {forecast.daysInMonth}日（1日平均 ¥{forecast.dailyAvg.toLocaleString()}）
                </p>
                <div className="flex items-center justify-between">
                  <span className="text-[#8490A3]">予定込み支出（実績＋未完了予定）</span>
                  <span className="font-extrabold text-amber-600 tabular-nums">
                    ¥{forecastExpenseWithPlanned.toLocaleString()}
                  </span>
                </div>
                <Link
                  to="/forecast"
                  className="inline-flex items-center gap-1 font-bold text-blue-600 dark:text-blue-400"
                >
                  <span>詳しい支出予測を見る</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>

        {/* クレジットカード支払い予定 */}
        {primaryCardBankInfo && (
          <div className="py-3.5">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setIsCardPaymentExpanded((prev) => !prev)}
                className="flex-1 flex items-center justify-between gap-2 text-left py-1 min-w-0"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 text-[#172033] dark:text-slate-200 flex items-center justify-center shrink-0">
                    <CreditCard className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#172033] dark:text-slate-100 truncate">
                      今月支払い予定（カード）
                    </p>
                    <p className="text-[11px] text-[#8490A3] mt-0.5 tabular-nums truncate">
                      確定 {hideAmounts ? '••••' : `¥${primaryCardBankInfo.confirmed.toLocaleString()}`}{' '}
                      ・ 速報 {hideAmounts ? '••••' : `¥${primaryCardBankInfo.preliminary.toLocaleString()}`}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="text-right">
                    <p className="text-[10px] text-[#8490A3]">支払後</p>
                    <span className="text-sm font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                      {hideAmounts
                        ? '••••'
                        : `¥${primaryCardBankInfo.afterConfirmed.toLocaleString()}`}
                    </span>
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-[#8490A3] transition-transform duration-300 ${
                      isCardPaymentExpanded ? 'rotate-180 text-blue-600' : ''
                    }`}
                  />
                </div>
              </button>

              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent('kakeibo:open-planned-modal'))}
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-[#172033] dark:text-slate-200 flex items-center justify-center shrink-0 hover:bg-slate-200 active:scale-95 transition"
                aria-label="支出予定を追加"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <div className="accordion-grid" data-open={isCardPaymentExpanded}>
              <div className="accordion-inner">
                <div className="pt-3 pl-12 space-y-1.5 text-xs">
                  <div className="flex justify-between text-[#8490A3]">
                    <span>引落スケジュール</span>
                    <span className="font-semibold text-[#172033] dark:text-slate-200">
                      {primaryCardBankInfo.scheduleLabel}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#8490A3]">
                    <span>{primaryCardBankInfo.bankAcc.name} 現在残高</span>
                    <span className="font-bold text-[#172033] dark:text-slate-100 tabular-nums">
                      {hideAmounts ? '••••' : `¥${primaryCardBankInfo.bankBal.toLocaleString()}`}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#8490A3]">
                    <span>来月支払い後見込み</span>
                    <span className="font-bold text-[#172033] dark:text-slate-100 tabular-nums">
                      {hideAmounts
                        ? '••••'
                        : `¥${primaryCardBankInfo.afterNextMonth.toLocaleString()}`}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ⑦ 口座残高・利用可能残高（枠なし、フラットな行・グリッド配置） */}
      <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 space-y-3">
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
                          <span className="font-bold text-amber-600 tabular-nums">
                            -¥{detail.totalDeduction.toLocaleString()}
                          </span>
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

      {/* ⑧ イベント貯金（シームレス配置） */}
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

      {/* ⑨ 最近の取引（参考画像2枚目と同一構成：枠なしクリーンリスト） */}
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
                <div
                  key={tx.id}
                  className="flex items-center justify-between gap-3 py-3"
                >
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
    </div>
  );
};
