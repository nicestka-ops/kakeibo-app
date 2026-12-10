import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Box,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  PiggyBank,
  Target,
  CalendarClock,
  PieChart,
} from 'lucide-react';

export type CubeFaceId = 'assets' | 'battle' | 'budget' | 'categories' | 'fixed' | 'goals';

export interface CubeFaceMeta {
  id: CubeFaceId;
  label: string;
  shortLabel: string;
}

export const CUBE_FACES: CubeFaceMeta[] = [
  { id: 'assets', label: '総資産・今月の収支', shortLabel: '総資産' },
  { id: 'budget', label: '今月の予算・達成率', shortLabel: '予算' },
  { id: 'categories', label: 'カテゴリー別支出 TOP3', shortLabel: 'カテゴリ' },
  { id: 'fixed', label: '固定費・支払い予定', shortLabel: '予定' },
  { id: 'battle', label: '先月対決', shortLabel: '先月対決' },
  { id: 'goals', label: '貯蓄目標の進捗', shortLabel: '貯蓄' },
];

export interface CubeCategoryItem {
  id: string;
  name: string;
  color: string;
  amount: number;
  pct: number;
}

export interface CubePlannedItem {
  id: string;
  dueDate: string;
  description: string;
  amount: number;
}

export interface CubeGoalItem {
  id: string;
  title: string;
  currentAmount: number;
  targetAmount: number;
  pct: number;
}

interface CubeDashboardCardProps {
  assetsFaceNode: React.ReactNode;
  battleFaceNode: React.ReactNode;
  hideAmounts: boolean;
  // 面3: 予算
  budgetTotal: number;
  monthlyExpense: number;
  remainingDaysInMonth: number;
  // 面4: カテゴリTOP3
  topCategories: CubeCategoryItem[];
  // 面5: 固定費・予定
  plannedItems: CubePlannedItem[];
  plannedTotal: number;
  cardConfirmedTotal: number;
  // 面6: 貯蓄目標
  savingsGoals: CubeGoalItem[];
}

function normalizeDeg(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

function getActiveFaceFromAngles(rotX: number, rotY: number): CubeFaceId {
  const nx = normalizeDeg(rotX);
  const ny = normalizeDeg(rotY);

  if (nx === 270) return 'battle'; // rotateX(-90) => 上面
  if (nx === 90) return 'goals';   // rotateX(+90) => 下面
  if (nx === 180) return 'categories';

  if (ny === 0) return 'assets';
  if (ny === 270) return 'budget';
  if (ny === 180) return 'categories';
  if (ny === 90) return 'fixed';
  return 'assets';
}

export const CubeDashboardCard: React.FC<CubeDashboardCardProps> = ({
  assetsFaceNode,
  battleFaceNode,
  hideAmounts,
  budgetTotal,
  monthlyExpense,
  remainingDaysInMonth,
  topCategories,
  plannedItems,
  plannedTotal,
  cardConfirmedTotal,
  savingsGoals,
}) => {
  const [rotX, setRotX] = useState(0);
  const [rotY, setRotY] = useState(0);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const swipedRef = useRef(false);

  const activeFace = getActiveFaceFromAngles(rotX, rotY);
  const activeIndex = Math.max(
    0,
    CUBE_FACES.findIndex((f) => f.id === activeFace)
  );
  const activeMeta = CUBE_FACES[activeIndex] || CUBE_FACES[0];

  const rotateDirection = (dir: 'left' | 'right' | 'up' | 'down') => {
    const nx = normalizeDeg(rotX);
    if (dir === 'left' || dir === 'right') {
      const deltaY = dir === 'right' ? -90 : 90;
      if (nx === 90 || nx === 270) {
        // 上面/下面にいるときは水平面に戻しつつ左右へ回転
        setRotX((prev) => prev - (nx === 90 ? 90 : -90));
      }
      setRotY((prev) => prev + deltaY);
      return;
    }

    if (dir === 'up') {
      // 上側の面を見に行く / 上方向へ回転
      if (nx === 90) {
        setRotX((prev) => prev - 90);
      } else if (nx === 0) {
        setRotX((prev) => prev - 90);
      } else if (nx === 270) {
        setRotX((prev) => prev - 90); // 背面へ連続回転
      } else {
        setRotX((prev) => prev - 90);
      }
      return;
    }

    if (dir === 'down') {
      setRotX((prev) => prev + 90);
    }
  };

  const jumpToFace = (faceId: CubeFaceId) => {
    if (faceId === 'assets') {
      setRotX(0);
      setRotY(0);
    } else if (faceId === 'budget') {
      setRotX(0);
      setRotY(-90);
    } else if (faceId === 'categories') {
      setRotX(0);
      setRotY(-180);
    } else if (faceId === 'fixed') {
      setRotX(0);
      setRotY(-270);
    } else if (faceId === 'battle') {
      setRotX(-90);
      setRotY(0);
    } else if (faceId === 'goals') {
      setRotX(90);
      setRotY(0);
    }
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
    };
    swipedRef.current = false;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!touchStartRef.current) return;
    const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
    const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
    touchStartRef.current = null;

    if (Math.max(Math.abs(dx), Math.abs(dy)) < 28) return;
    swipedRef.current = true;

    if (Math.abs(dx) > Math.abs(dy)) {
      // 左スワイプ(dx < 0)で右側面を見る
      rotateDirection(dx < 0 ? 'right' : 'left');
    } else {
      // 下スワイプ(dy > 0)で上面を見る、上スワイプ(dy < 0)で下面を見る
      rotateDirection(dy > 0 ? 'up' : 'down');
    }
  };

  const mask = (text: string) => (hideAmounts ? '••••' : text);

  // 予算面の計算
  const budgetRemaining = budgetTotal - monthlyExpense;
  const budgetPct = budgetTotal > 0 ? Math.round((monthlyExpense / budgetTotal) * 100) : 0;
  const dailyAllowance =
    budgetRemaining > 0 && remainingDaysInMonth > 0
      ? Math.floor(budgetRemaining / remainingDaysInMonth)
      : 0;

  return (
    <div className="space-y-2.5">
      {/* 上部インジケーター */}
      <div className="flex items-center justify-between px-1">
        <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#172033] dark:text-slate-100">
          <Box className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
          <span>
            {activeIndex + 1}/6 {activeMeta.label}
          </span>
        </div>
        <span className="text-[10px] font-medium text-[#8490A3]">
          スワイプ・端タップで6面回転
        </span>
      </div>

      {/* 6面 3D キューブ本体 */}
      <div
        className="relative w-full h-[268px] sm:h-[280px] select-none"
        style={{ perspective: '1300px' }}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <div
          className="relative w-full h-full"
          style={{
            transformStyle: 'preserve-3d',
            transition: 'transform 560ms cubic-bezier(0.22, 1, 0.36, 1)',
            transform: `translateZ(-134px) rotateX(${rotX}deg) rotateY(${rotY}deg)`,
          }}
        >
          {/* 面1: 前面（総資産・今月の収支） */}
          <div
            className="absolute inset-0"
            style={{
              transform: 'rotateY(0deg) translateZ(134px)',
              backfaceVisibility: 'hidden',
            }}
          >
            {assetsFaceNode}
          </div>

          {/* 面2: 右側面（今月の予算残高・達成率） */}
          <div
            className="absolute inset-0 rounded-3xl p-5 sm:p-6 bg-[#F8FAFC] dark:bg-[#151E2F] border border-slate-200/80 dark:border-slate-700/60 shadow-[0_18px_38px_-14px_rgba(23,32,51,0.16)] flex flex-col justify-between"
            style={{
              transform: 'rotateY(90deg) translateZ(134px)',
              backfaceVisibility: 'hidden',
            }}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 flex items-center justify-center">
                  <Target className="w-4 h-4" />
                </div>
                <span className="text-xs font-extrabold text-[#172033] dark:text-slate-100">
                  今月の予算残高
                </span>
              </div>
              <Link
                to="/settings/budget"
                onClick={(e) => e.stopPropagation()}
                className="text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline"
              >
                設定
              </Link>
            </div>

            {budgetTotal <= 0 ? (
              <div className="my-auto text-center space-y-2">
                <p className="text-xs text-[#8490A3]">月間予算が未設定です</p>
                <Link
                  to="/settings/budget"
                  onClick={(e) => e.stopPropagation()}
                  className="inline-block px-4 py-1.5 rounded-full bg-blue-600 text-white text-xs font-bold"
                >
                  予算を設定する
                </Link>
              </div>
            ) : (
              <>
                <div>
                  <p className="text-[11px] text-[#8490A3]">
                    {budgetRemaining >= 0 ? '今月あと使える金額' : '予算超過額'}
                  </p>
                  <p
                    className={`text-3xl font-extrabold tabular-nums mt-0.5 ${
                      budgetRemaining >= 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-rose-600'
                    }`}
                  >
                    {mask(`${Math.abs(budgetRemaining).toLocaleString()} 円`)}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-[#8490A3]">消化率</span>
                    <span className="font-extrabold text-[#172033] dark:text-slate-100 tabular-nums">
                      {budgetPct}%（{mask(`¥${monthlyExpense.toLocaleString()}`)} /{' '}
                      {mask(`¥${budgetTotal.toLocaleString()}`)}）
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        budgetPct > 100 ? 'bg-rose-500' : 'bg-emerald-500'
                      }`}
                      style={{ width: `${Math.min(100, budgetPct)}%` }}
                    />
                  </div>
                </div>

                <p className="text-[11px] text-[#8490A3] tabular-nums">
                  残り{remainingDaysInMonth}日 ・ 1日あたり目安{' '}
                  <span className="font-bold text-[#172033] dark:text-slate-200">
                    {mask(`¥${dailyAllowance.toLocaleString()}/日`)}
                  </span>
                </p>
              </>
            )}
          </div>

          {/* 面3: 背面（カテゴリー別支出 TOP3） */}
          <div
            className="absolute inset-0 rounded-3xl p-5 sm:p-6 bg-[#F8FAFC] dark:bg-[#151E2F] border border-slate-200/80 dark:border-slate-700/60 shadow-[0_18px_38px_-14px_rgba(23,32,51,0.16)] flex flex-col justify-between"
            style={{
              transform: 'rotateY(180deg) translateZ(134px)',
              backfaceVisibility: 'hidden',
            }}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 flex items-center justify-center">
                  <PieChart className="w-4 h-4" />
                </div>
                <span className="text-xs font-extrabold text-[#172033] dark:text-slate-100">
                  カテゴリー別支出 TOP3
                </span>
              </div>
              <Link
                to="/analytics/categories"
                onClick={(e) => e.stopPropagation()}
                className="text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline"
              >
                分析へ
              </Link>
            </div>

            {topCategories.length === 0 ? (
              <p className="my-auto text-center text-xs text-[#8490A3]">
                今月の支出データがまだありません
              </p>
            ) : (
              <div className="space-y-3 my-auto">
                {topCategories.slice(0, 3).map((cat, idx) => (
                  <div key={cat.id} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-1.5 font-bold text-[#172033] dark:text-slate-100 truncate">
                        <span className="text-[10px] text-[#8490A3]">{idx + 1}.</span>
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: cat.color }}
                        />
                        <span className="truncate">{cat.name}</span>
                      </span>
                      <span className="font-extrabold tabular-nums text-[#172033] dark:text-slate-100 shrink-0">
                        {mask(`¥${cat.amount.toLocaleString()}`)}{' '}
                        <span className="text-[10px] text-[#8490A3] font-semibold">
                          ({cat.pct}%)
                        </span>
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-200/70 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{ width: `${cat.pct}%`, backgroundColor: cat.color }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            <p className="text-[10px] text-[#8490A3] text-center">
              通常支出の上位3カテゴリーを表示しています
            </p>
          </div>

          {/* 面4: 左側面（固定費・支払い予定一覧） */}
          <div
            className="absolute inset-0 rounded-3xl p-5 sm:p-6 bg-[#F8FAFC] dark:bg-[#151E2F] border border-slate-200/80 dark:border-slate-700/60 shadow-[0_18px_38px_-14px_rgba(23,32,51,0.16)] flex flex-col justify-between"
            style={{
              transform: 'rotateY(-90deg) translateZ(134px)',
              backfaceVisibility: 'hidden',
            }}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 flex items-center justify-center">
                  <CalendarClock className="w-4 h-4" />
                </div>
                <span className="text-xs font-extrabold text-[#172033] dark:text-slate-100">
                  今月の支払い・固定費予定
                </span>
              </div>
              <Link
                to="/calendar"
                onClick={(e) => e.stopPropagation()}
                className="text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline"
              >
                カレンダー
              </Link>
            </div>

            <div className="space-y-2 my-auto">
              <div className="flex items-center justify-between text-xs pb-2 border-b border-slate-200/70 dark:border-slate-800">
                <span className="text-[#8490A3]">カード引き落とし（確定）</span>
                <span className="font-extrabold text-amber-600 tabular-nums">
                  {mask(`¥${cardConfirmedTotal.toLocaleString()}`)}
                </span>
              </div>

              {plannedItems.length === 0 ? (
                <p className="text-xs text-[#8490A3] py-3 text-center">
                  未完了の支出予定はありません
                </p>
              ) : (
                <div className="space-y-1.5">
                  {plannedItems.slice(0, 3).map((item) => (
                    <div key={item.id} className="flex items-center justify-between text-xs">
                      <span className="text-[#172033] dark:text-slate-200 truncate">
                        {item.dueDate.slice(5).replace('-', '/')} {item.description}
                      </span>
                      <span className="font-bold text-[#172033] dark:text-slate-100 tabular-nums shrink-0">
                        {mask(`¥${item.amount.toLocaleString()}`)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between text-[11px] pt-1 border-t border-slate-200/70 dark:border-slate-800">
              <span className="text-[#8490A3]">予定合計（{plannedItems.length}件）</span>
              <span className="font-extrabold text-[#172033] dark:text-slate-100 tabular-nums">
                {mask(`¥${(plannedTotal + cardConfirmedTotal).toLocaleString()}`)}
              </span>
            </div>
          </div>

          {/* 面5: 上面（先月対決） */}
          <div
            className="absolute inset-0"
            style={{
              transform: 'rotateX(90deg) translateZ(134px)',
              backfaceVisibility: 'hidden',
            }}
          >
            {battleFaceNode}
          </div>

          {/* 面6: 下面（貯蓄目標の進捗） */}
          <div
            className="absolute inset-0 rounded-3xl p-5 sm:p-6 bg-[#F8FAFC] dark:bg-[#151E2F] border border-slate-200/80 dark:border-slate-700/60 shadow-[0_18px_38px_-14px_rgba(23,32,51,0.16)] flex flex-col justify-between"
            style={{
              transform: 'rotateX(-90deg) translateZ(134px)',
              backfaceVisibility: 'hidden',
            }}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-pink-50 dark:bg-pink-950/50 text-pink-500 flex items-center justify-center">
                  <PiggyBank className="w-4 h-4" />
                </div>
                <span className="text-xs font-extrabold text-[#172033] dark:text-slate-100">
                  貯蓄目標の進捗
                </span>
              </div>
              <Link
                to="/goals"
                onClick={(e) => e.stopPropagation()}
                className="text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline"
              >
                目標管理
              </Link>
            </div>

            {savingsGoals.length === 0 ? (
              <div className="my-auto text-center space-y-2">
                <p className="text-xs text-[#8490A3]">イベント貯金が未登録です</p>
                <Link
                  to="/goals"
                  onClick={(e) => e.stopPropagation()}
                  className="inline-block px-4 py-1.5 rounded-full bg-pink-500 text-white text-xs font-bold"
                >
                  目標を作成する
                </Link>
              </div>
            ) : (
              <div className="space-y-3 my-auto">
                {savingsGoals.slice(0, 2).map((goal) => (
                  <div key={goal.id} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-[#172033] dark:text-slate-100 truncate">
                        {goal.title}
                      </span>
                      <span className="font-extrabold text-pink-600 tabular-nums shrink-0">
                        {goal.pct}%
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-200/70 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-purple-500 to-pink-500 transition-all duration-500"
                        style={{ width: `${goal.pct}%` }}
                      />
                    </div>
                    <p className="text-[10px] text-[#8490A3] tabular-nums">
                      {mask(`¥${goal.currentAmount.toLocaleString()}`)} /{' '}
                      {mask(`¥${goal.targetAmount.toLocaleString()}`)}
                    </p>
                  </div>
                ))}
              </div>
            )}

            <p className="text-[10px] text-[#8490A3] text-center">
              上下スワイプまたは矢印タップで他の面へ回転
            </p>
          </div>
        </div>

        {/* 端タップ用4方向ナビゲーションボタン */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            rotateDirection('up');
          }}
          className="absolute top-1.5 left-1/2 -translate-x-1/2 z-30 w-8 h-5 rounded-full bg-black/15 dark:bg-white/15 backdrop-blur-sm text-white flex items-center justify-center hover:bg-black/30 active:scale-95 transition"
          aria-label="上の面へ回転"
        >
          <ChevronUp className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            rotateDirection('down');
          }}
          className="absolute bottom-1.5 left-1/2 -translate-x-1/2 z-30 w-8 h-5 rounded-full bg-black/15 dark:bg-white/15 backdrop-blur-sm text-white flex items-center justify-center hover:bg-black/30 active:scale-95 transition"
          aria-label="下の面へ回転"
        >
          <ChevronDown className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            rotateDirection('left');
          }}
          className="absolute left-1.5 top-1/2 -translate-y-1/2 z-30 w-5 h-8 rounded-full bg-black/15 dark:bg-white/15 backdrop-blur-sm text-white flex items-center justify-center hover:bg-black/30 active:scale-95 transition"
          aria-label="左の面へ回転"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            rotateDirection('right');
          }}
          className="absolute right-1.5 top-1/2 -translate-y-1/2 z-30 w-5 h-8 rounded-full bg-black/15 dark:bg-white/15 backdrop-blur-sm text-white flex items-center justify-center hover:bg-black/30 active:scale-95 transition"
          aria-label="右の面へ回転"
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* 6面ドット＆ラベルインジケーター */}
      <div className="flex items-center justify-center gap-1.5 pt-1 flex-wrap">
        {CUBE_FACES.map((face) => {
          const isCurrent = activeFace === face.id;
          return (
            <button
              key={face.id}
              type="button"
              onClick={() => jumpToFace(face.id)}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold transition-all ${
                isCurrent
                  ? 'bg-[#0F1C36] dark:bg-blue-500 text-white shadow-sm'
                  : 'bg-slate-100 dark:bg-slate-800 text-[#8490A3] hover:text-[#172033]'
              }`}
            >
              <span>{face.shortLabel}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
