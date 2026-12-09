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
import { calculateSpecialExpenseTotals } from '@/services/calculation/balanceEngine';
import { getTodayDateString } from '@/services/calculation/cardBilling';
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
    if (isSwappingHero) return; // 連続タップによる表示崩れを防止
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

  // 先月対決の数値（実績 / 予測 切替対応）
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

  return (
    <div className="space-y-5">
      {/* 最重要：2枚スタックカード（「今月の収支」＆「先月対決」重なり・待機浮遊・タップ前後入れ替え） */}
      <div className="pt-12 grid grid-cols-1 items-start relative">
        {/* カード1: 今月の収支（青色グラデーション） */}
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
          className={`min-h-[252px] sm:min-h-[272px] flex flex-col justify-between rounded-3xl p-5 sm:p-6 text-white cursor-pointer select-none relative overflow-hidden border border-white/20 ${
            isSummaryFront
              ? `z-20 shadow-[0_22px_44px_-14px_rgba(37,99,235,0.45)] ${
                  isSwappingHero ? 'animate-cardBringFront' : 'animate-floatFront'
                }`
              : `z-10 shadow-lg opacity-95 ${
                  isSwappingHero ? 'animate-cardSendBack' : 'animate-floatBack'
                }`
          }`}
        >
          {/* 繊細なガラス光沢ハイライト */}
          <div className="pointer-events-none absolute -top-20 -right-20 w-56 h-56 rounded-full bg-white/15 blur-2xl" />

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
              className="inline-flex p-0.5 rounded-full bg-white/20 fintech-glass border border-white/15"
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
            <AnimatedNumber
              value={summaryDisplayNet}
              prefix="¥"
              className="text-4xl sm:text-[42px] font-extrabold tracking-tight leading-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3 relative z-10">
            <div className="rounded-2xl bg-white/15 fintech-glass border border-white/15 px-3.5 py-2.5">
              <div className="flex items-center gap-1 text-[11px] font-semibold text-white/85">
                <TrendingUp className="w-3.5 h-3.5 text-emerald-300" />
                <span>収入</span>
              </div>
              <p className="text-base sm:text-lg font-extrabold mt-0.5">
                <AnimatedNumber value={monthlyCashFlow.income} prefix="¥" />
              </p>
            </div>
            <div className="rounded-2xl bg-white/15 fintech-glass border border-white/15 px-3.5 py-2.5">
              <div className="flex items-center gap-1 text-[11px] font-semibold text-white/85">
                <TrendingDown className="w-3.5 h-3.5 text-pink-300" />
                <span>{summaryTab === 'actual' ? '支出' : '支出 (予測)'}</span>
              </div>
              <p className="text-base sm:text-lg font-extrabold mt-0.5">
                <AnimatedNumber value={summaryDisplayExpense} prefix="¥" />
              </p>
            </div>
          </div>

          <div className="relative z-10 mt-2.5">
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

        {/* カード2: 先月対決（白色プレミアムカード） */}
        <div
          onClick={handleSwapHeroCards}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') handleSwapHeroCards();
          }}
          style={{ gridArea: '1 / 1' }}
          className={`min-h-[252px] sm:min-h-[272px] flex flex-col justify-between rounded-3xl p-5 sm:p-6 bg-white dark:bg-[#151E2F] border border-slate-200/80 dark:border-slate-700/60 cursor-pointer select-none space-y-3 ${
            !isSummaryFront
              ? `z-20 shadow-[0_22px_44px_-14px_rgba(23,32,51,0.18)] dark:shadow-[0_22px_44px_-14px_rgba(0,0,0,0.55)] ${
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
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold text-[#8490A3] dark:text-slate-400">
                <ArrowUpDown className="w-2.5 h-2.5" />
                <span>入替</span>
              </span>
            </div>

            <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
              <div className="inline-flex p-0.5 rounded-full bg-slate-100 dark:bg-slate-800">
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
              <div className="inline-flex p-0.5 rounded-full bg-slate-100 dark:bg-slate-800">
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
                ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800/40'
                : 'bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 border border-rose-200/60 dark:border-rose-800/40'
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
                  {battleCurrentVal.toLocaleString()} 円
                </span>
              </div>
              <div className="h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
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
                  {battlePrevVal.toLocaleString()} 円
                </span>
              </div>
              <div className="h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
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

      {/* 予測＆カード支払い予定（iPad/PCでは2カラム表示） */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 animate-stagger-1">
        {/* 月末支出予測 */}
        <div className="fintech-card rounded-3xl border overflow-hidden">
          <button
            type="button"
            onClick={() => setIsForecastExpanded((prev) => !prev)}
            className="w-full p-4 flex items-center justify-between gap-2 text-left hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div
                className="w-9 h-9 rounded-2xl flex items-center justify-center text-white shrink-0 shadow-sm"
                style={{ backgroundColor: customColors.expense }}
              >
                <TrendingDown className="w-4 h-4 stroke-[2.2]" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-[#8490A3] dark:text-slate-400">
                  月末支出予測
                </p>
                <div className="flex items-center gap-2 mt-0.5">
                  <AnimatedNumber
                    value={forecast.estimatedExpense}
                    prefix="¥"
                    className="text-lg font-extrabold text-[#172033] dark:text-slate-50"
                  />
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-pink-50 dark:bg-pink-950/50 text-pink-600 dark:text-pink-400">
                    {forecast.isFinalized ? '確定' : '推定'}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {budgetDiff !== null && (
                <span
                  className={`text-xs font-extrabold tabular-nums ${
                    budgetDiff < 0 ? 'text-rose-500' : 'text-emerald-600'
                  }`}
                >
                  {budgetDiff < 0
                    ? `超過 ${Math.abs(budgetDiff).toLocaleString()}円`
                    : `残 ${budgetDiff.toLocaleString()}円`}
                </span>
              )}
              <ChevronDown
                className={`w-4 h-4 text-[#8490A3] transition-transform duration-300 ${
                  isForecastExpanded ? 'rotate-180 text-primary-600' : ''
                }`}
              />
            </div>
          </button>

          <div className="accordion-grid" data-open={isForecastExpanded}>
            <div className="accordion-inner">
              <div className="px-4 pb-4 pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                <p className="text-[11px] text-[#8490A3]">
                  実績 ¥{forecast.actualExpense.toLocaleString()} ÷ {forecast.elapsedDays}日 ×{' '}
                  {forecast.daysInMonth}日（1日平均 ¥{forecast.dailyAvg.toLocaleString()}）
                </p>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#8490A3]">予定込み支出（実績＋未完了予定）</span>
                  <span className="font-extrabold text-amber-600 tabular-nums">
                    ¥{forecastExpenseWithPlanned.toLocaleString()}
                  </span>
                </div>
                {specialTotals.monthlySpecialExpense > 0 && (
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-purple-600 dark:text-purple-400 font-bold">
                      特別費（月予算外・別枠）
                    </span>
                    <span className="font-extrabold text-purple-600 dark:text-purple-400 tabular-nums">
                      ¥{specialTotals.monthlySpecialExpense.toLocaleString()}
                    </span>
                  </div>
                )}
                <Link
                  to="/forecast"
                  className="inline-flex items-center gap-1 text-xs font-bold text-pink-500 hover:text-pink-600"
                >
                  <span>詳しい支出予測を見る</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>

        {/* 今月支払い予定額（カード） */}
        {primaryCardBankInfo && (
          <div className="fintech-card rounded-3xl border overflow-hidden">
            <div className="p-4 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setIsCardPaymentExpanded((prev) => !prev)}
                className="flex-1 flex items-center justify-between gap-2 text-left min-w-0"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-9 h-9 rounded-2xl flex items-center justify-center text-white shrink-0 shadow-sm"
                    style={{ backgroundColor: customColors.planned }}
                  >
                    <CreditCard className="w-4 h-4 stroke-[2.2]" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-[#8490A3] dark:text-slate-400 truncate">
                      今月支払い予定（カード）
                    </p>
                    <div className="flex items-center gap-2.5 mt-0.5 text-xs tabular-nums flex-wrap">
                      <span className="font-extrabold text-amber-600 dark:text-amber-400">
                        確定 ¥{primaryCardBankInfo.confirmed.toLocaleString()}
                      </span>
                      <span className="font-bold text-amber-500/85">
                        速報 ¥{primaryCardBankInfo.preliminary.toLocaleString()}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="text-right">
                    <p className="text-[10px] text-[#8490A3]">支払後</p>
                    <AnimatedNumber
                      value={primaryCardBankInfo.afterConfirmed}
                      prefix="¥"
                      className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400"
                    />
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-[#8490A3] transition-transform duration-300 ${
                      isCardPaymentExpanded ? 'rotate-180 text-primary-600' : ''
                    }`}
                  />
                </div>
              </button>

              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent('kakeibo:open-planned-modal'))}
                className="w-8 h-8 rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-600 flex items-center justify-center shrink-0 hover:bg-amber-100 active:scale-95 transition"
                aria-label="支出予定を追加"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <div className="accordion-grid" data-open={isCardPaymentExpanded}>
              <div className="accordion-inner">
                <div className="px-4 pb-4 pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs">
                  <div className="flex justify-between text-[#8490A3]">
                    <span>引落スケジュール</span>
                    <span className="font-semibold text-[#172033] dark:text-slate-200">
                      {primaryCardBankInfo.scheduleLabel}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#8490A3]">
                    <span>{primaryCardBankInfo.bankAcc.name} 現在残高</span>
                    <span className="font-bold text-[#172033] dark:text-slate-100 tabular-nums">
                      ¥{primaryCardBankInfo.bankBal.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#8490A3]">
                    <span>来月支払い後見込み（確定＋速報控除）</span>
                    <span className="font-bold text-[#172033] dark:text-slate-100 tabular-nums">
                      ¥{primaryCardBankInfo.afterNextMonth.toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 口座残高 */}
      <div className="space-y-3 animate-stagger-2">
        <div className="flex items-end justify-between px-0.5">
          <h2 className="text-sm font-extrabold text-[#172033] dark:text-slate-50 tracking-tight">
            口座残高
          </h2>
          <div className="text-right">
            <p className="text-[10px] text-[#8490A3] tabular-nums">
              総資産 ¥{totalAssets.toLocaleString()}
            </p>
            <p
              className="text-lg font-extrabold leading-tight"
              style={{ color: customColors.assets }}
            >
              利用可能 <AnimatedNumber value={totalAvailable} prefix="¥" />
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5">
          {assetAccounts.map((acc) => {
            const Icon = getAccountIcon(acc.type, acc.name);
            const currentBal = accountBalances[acc.id] ?? 0;
            const detail = accountDeductionMap.get(acc.id);
            const isExpanded = expandedAccountId === acc.id;
            const deduction = detail?.totalDeduction ?? 0;
            const available = detail?.availableBalance ?? currentBal;

            return (
              <button
                key={acc.id}
                type="button"
                onClick={() => setExpandedAccountId(isExpanded ? null : acc.id)}
                className={`fintech-card rounded-2xl p-3.5 border text-left transition-all active:scale-[0.98] ${
                  isExpanded
                    ? 'border-primary-500 ring-2 ring-primary-500/20'
                    : 'hover:border-slate-300 dark:hover:border-slate-600'
                }`}
              >
                <div className="flex items-center justify-between gap-1 mb-1.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Icon className="w-3.5 h-3.5 text-[#8490A3] shrink-0" />
                    <span className="text-xs font-bold text-[#172033] dark:text-slate-200 truncate">
                      {acc.name}
                    </span>
                  </div>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-[#8490A3] transition-transform duration-300 shrink-0 ${
                      isExpanded ? 'rotate-180 text-primary-600' : ''
                    }`}
                  />
                </div>
                <p
                  className="text-base font-extrabold tabular-nums"
                  style={{ color: customColors.assets }}
                >
                  ¥{available.toLocaleString()}
                </p>
                <p className="text-[10px] text-[#8490A3] tabular-nums mt-0.5 truncate">
                  現在 ¥{currentBal.toLocaleString()}
                  {deduction > 0 ? ` / 控除 -${deduction.toLocaleString()}` : ''}
                </p>
              </button>
            );
          })}
        </div>

        <div className="accordion-grid" data-open={Boolean(expandedAccountId)}>
          <div className="accordion-inner">
            {expandedAccountId && accountMap.get(expandedAccountId) && (() => {
              const acc = accountMap.get(expandedAccountId)!;
              const detail = accountDeductionMap.get(expandedAccountId);
              const currentBal = accountBalances[expandedAccountId] ?? 0;
              if (!detail) return null;

              return (
                <div className="fintech-card rounded-3xl p-4 border border-primary-200 dark:border-primary-800/60 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-extrabold text-[#172033] dark:text-slate-50">
                      {acc.name} の詳細
                    </h3>
                    <button
                      type="button"
                      onClick={() => setExpandedAccountId(null)}
                      className="p-1 text-[#8490A3] hover:text-[#172033]"
                    >
                      <ChevronDown className="w-4 h-4 rotate-180" />
                    </button>
                  </div>
                  <div className="space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span className="text-[#8490A3]">現在残高</span>
                      <span className="font-bold tabular-nums">
                        ¥{currentBal.toLocaleString()}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#8490A3]">支払い予定控除</span>
                      <span className="font-bold text-amber-600 tabular-nums">
                        -¥{detail.totalDeduction.toLocaleString()}
                      </span>
                    </div>
                    <div className="flex justify-between pt-1.5 border-t border-slate-100 dark:border-slate-800">
                      <span className="font-bold">利用可能残高</span>
                      <span
                        className="font-extrabold tabular-nums"
                        style={{ color: customColors.assets }}
                      >
                        ¥{detail.availableBalance.toLocaleString()}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      </div>

      {/* イベント貯金＆最近の取引（PCでは2カラムで整理） */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 animate-stagger-3">
        {enrichedSavingsGoals.length > 0 && (
          <div className="lg:col-span-5 space-y-2.5">
            <div className="flex items-center justify-between px-0.5">
              <h2 className="text-sm font-extrabold text-[#172033] dark:text-slate-50">
                イベント貯金
              </h2>
              <Link
                to="/goals"
                className="inline-flex items-center gap-0.5 text-xs font-bold text-primary-600"
              >
                <span>すべて見る</span>
                <ChevronRight className="w-4 h-4" />
              </Link>
            </div>
            {enrichedSavingsGoals.slice(0, 2).map((goal) => {
              const radius = 16;
              const circumference = 2 * Math.PI * radius;
              const dashOffset = circumference - (goal.pct / 100) * circumference;

              return (
                <Link
                  key={goal.id}
                  to="/goals"
                  className="fintech-card block rounded-3xl p-4 border space-y-2.5 hover:border-slate-300 dark:hover:border-slate-600 transition"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-2xl bg-pink-50 dark:bg-pink-950/50 text-pink-500 flex items-center justify-center shrink-0">
                        <PiggyBank className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#172033] dark:text-slate-100 truncate">
                          {goal.title}
                        </p>
                        <p className="text-[10px] text-[#8490A3] tabular-nums">
                          積立 ¥{goal.currentAmount.toLocaleString()} / 目標 ¥
                          {goal.targetAmount.toLocaleString()}
                        </p>
                      </div>
                    </div>

                    {/* 円形達成率ゲージ */}
                    <div className="relative w-10 h-10 flex items-center justify-center shrink-0">
                      <svg className="w-10 h-10 -rotate-90" viewBox="0 0 40 40">
                        <circle
                          cx="20"
                          cy="20"
                          r={radius}
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="3.5"
                          className="text-slate-100 dark:text-slate-800"
                        />
                        <circle
                          cx="20"
                          cy="20"
                          r={radius}
                          fill="none"
                          stroke="#ec4899"
                          strokeWidth="3.5"
                          strokeLinecap="round"
                          strokeDasharray={circumference}
                          strokeDashoffset={dashOffset}
                          className="transition-all duration-500"
                        />
                      </svg>
                      <span className="absolute text-[9px] font-extrabold text-[#172033] dark:text-slate-100 tabular-nums">
                        {goal.pct}%
                      </span>
                    </div>
                  </div>

                  <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-purple-500 to-pink-500 transition-all duration-500"
                      style={{ width: `${goal.pct}%` }}
                    />
                  </div>
                </Link>
              );
            })}
          </div>
        )}

        {/* 最近の取引 */}
        <div
          className={`${
            enrichedSavingsGoals.length > 0 ? 'lg:col-span-7' : 'lg:col-span-12'
          } space-y-2.5`}
        >
          <div className="flex items-center justify-between px-0.5">
            <h2 className="text-sm font-extrabold text-[#172033] dark:text-slate-50">
              最近の取引
            </h2>
            <Link to="/transactions" className="text-xs font-bold text-primary-600">
              すべて見る
            </Link>
          </div>

          <div className="fintech-card rounded-3xl border divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
            {recentTransactions.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#8490A3]">まだ取引がありません</p>
            ) : (
              recentTransactions.map((tx) => {
                const cat = tx.categoryId ? categoryMap.get(tx.categoryId) : undefined;
                const acc = accountMap.get(tx.accountId);
                const isPositive = tx.type === 'income' || tx.type === 'transfer_in';
                return (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-8 h-8 rounded-full flex items-center justify-center shrink-0"
                        style={{ backgroundColor: `${cat?.color || '#94a3b8'}22` }}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: cat?.color || '#94a3b8' }}
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#172033] dark:text-slate-100 truncate">
                          {tx.description}
                        </p>
                        <p className="text-[11px] text-[#8490A3] truncate">
                          {tx.date.slice(5).replace('-', '/')} ・{' '}
                          {cat?.name || (tx.type === 'adjustment' ? '調整' : '未分類')}・
                          {acc?.name || '不明'}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`text-sm font-extrabold tabular-nums shrink-0 ${
                        isPositive
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-[#172033] dark:text-slate-100'
                      }`}
                    >
                      {isPositive ? '+' : '-'}
                      {Math.round(Math.abs(tx.amount)).toLocaleString()} 円
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
