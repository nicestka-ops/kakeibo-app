import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Box,
  TrendingDown,
  Trophy,
  Target,
  PieChart,
} from 'lucide-react';

export type CubeFaceId =
  | 'assets'
  | 'budget'
  | 'categories'
  | 'forecast'
  | 'battle'
  | 'ranking';

export interface CubeFaceMeta {
  id: CubeFaceId;
  label: string;
  shortLabel: string;
}

export const CUBE_FACES: CubeFaceMeta[] = [
  { id: 'assets', label: '総資産・今月の収支', shortLabel: '総資産' },
  { id: 'budget', label: '今月の予算・達成率', shortLabel: '予算' },
  { id: 'categories', label: 'カテゴリー別支出 TOP3', shortLabel: 'カテゴリ' },
  { id: 'forecast', label: '今月の支出予想', shortLabel: '支出予想' },
  { id: 'battle', label: '先月対決', shortLabel: '先月対決' },
  { id: 'ranking', label: '歴代支出ランキング TOP5', shortLabel: '歴代TOP5' },
];

export interface CubeCategoryItem {
  id: string;
  name: string;
  color: string;
  amount: number;
  pct: number;
}

export interface CubeRankingItem {
  id: string;
  title: string;
  categoryName: string;
  dateLabel: string;
  amount: number;
}

interface CubeDashboardCardProps {
  assetsFaceNode: React.ReactNode;
  battleFaceNode: React.ReactNode;
  hideAmounts: boolean;
  // 面2: 予算
  budgetTotal: number;
  monthlyExpense: number;
  remainingDaysInMonth: number;
  // 面3: カテゴリTOP3
  topCategories: CubeCategoryItem[];
  // 面4: 今月の支出予想
  forecastEstimatedExpense: number;
  forecastDailyAvg: number;
  forecastElapsedDays: number;
  forecastDaysInMonth: number;
  forecastIsFinalized: boolean;
  prevMonthExpense: number;
  cardConfirmedTotal: number;
  // 面6: 歴代支出ランキングTOP5
  expenseRanking: CubeRankingItem[];
}

// 3x3 integer rotation matrices (row-major) for exact 90-degree 3D rotations
type Mat3 = readonly [
  number, number, number,
  number, number, number,
  number, number, number
];

const MAT_I: Mat3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const MAT_RX_POS90: Mat3 = [1, 0, 0, 0, 0, -1, 0, 1, 0];
const MAT_RX_NEG90: Mat3 = [1, 0, 0, 0, 0, 1, 0, -1, 0];
const MAT_RY_POS90: Mat3 = [0, 0, 1, 0, 1, 0, -1, 0, 0];
const MAT_RY_NEG90: Mat3 = [0, 0, -1, 0, 1, 0, 1, 0, 0];
const MAT_RY_180: Mat3 = [-1, 0, 0, 0, 1, 0, 0, 0, -1];

const RZ_CANDIDATES: ReadonlyArray<{ deg: number; mat: Mat3 }> = [
  { deg: 0, mat: [1, 0, 0, 0, 1, 0, 0, 0, 1] },
  { deg: 90, mat: [0, -1, 0, 1, 0, 0, 0, 0, 1] },
  { deg: 180, mat: [-1, 0, 0, 0, -1, 0, 0, 0, 1] },
  { deg: -90, mat: [0, 1, 0, -1, 0, 0, 0, 0, 1] },
];

const FACE_BASE_MAT: Record<CubeFaceId, Mat3> = {
  assets: MAT_I,
  budget: MAT_RY_POS90,
  categories: MAT_RY_180,
  forecast: MAT_RY_NEG90,
  battle: MAT_RX_POS90,
  ranking: MAT_RX_NEG90,
};

const FACE_BASE_TRANSFORM: Record<CubeFaceId, string> = {
  assets: 'rotateY(0deg)',
  budget: 'rotateY(90deg)',
  categories: 'rotateY(180deg)',
  forecast: 'rotateY(-90deg)',
  battle: 'rotateX(90deg)',
  ranking: 'rotateX(-90deg)',
};

function mulMat3(a: Mat3, b: Mat3): Mat3 {
  return [
    a[0] * b[0] + a[1] * b[3] + a[2] * b[6],
    a[0] * b[1] + a[1] * b[4] + a[2] * b[7],
    a[0] * b[2] + a[1] * b[5] + a[2] * b[8],
    a[3] * b[0] + a[4] * b[3] + a[5] * b[6],
    a[3] * b[1] + a[4] * b[4] + a[5] * b[7],
    a[3] * b[2] + a[4] * b[5] + a[5] * b[8],
    a[6] * b[0] + a[7] * b[3] + a[8] * b[6],
    a[6] * b[1] + a[7] * b[4] + a[8] * b[7],
    a[6] * b[2] + a[7] * b[5] + a[8] * b[8],
  ];
}

function isIdentity(m: Mat3): boolean {
  return (
    m[0] === 1 && m[1] === 0 && m[2] === 0 &&
    m[3] === 0 && m[4] === 1 && m[5] === 0 &&
    m[6] === 0 && m[7] === 0 && m[8] === 1
  );
}

function getFrontFace(cubeMat: Mat3): CubeFaceId {
  for (const face of CUBE_FACES) {
    const m = mulMat3(cubeMat, FACE_BASE_MAT[face.id]);
    if (m[2] === 0 && m[5] === 0 && m[8] === 1) {
      return face.id;
    }
  }
  return 'assets';
}

function getUprightZAngle(cubeMat: Mat3, faceId: CubeFaceId): number {
  const m = mulMat3(cubeMat, FACE_BASE_MAT[faceId]);
  for (const cand of RZ_CANDIDATES) {
    if (isIdentity(mulMat3(m, cand.mat))) {
      return cand.deg;
    }
  }
  return 0;
}

function matToCssMatrix3d(m: Mat3, tz: number): string {
  // Column-major 4x4: translateZ(-tz) * m
  return `matrix3d(${m[0]},${m[3]},${m[6]},0,${m[1]},${m[4]},${m[7]},0,${m[2]},${m[5]},${m[8]},0,0,0,${-tz},1)`;
}

const CUBE_HALF_DEPTH = 134;

export const CubeDashboardCard: React.FC<CubeDashboardCardProps> = ({
  assetsFaceNode,
  battleFaceNode,
  hideAmounts,
  budgetTotal,
  monthlyExpense,
  remainingDaysInMonth,
  topCategories,
  forecastEstimatedExpense,
  forecastDailyAvg,
  forecastElapsedDays,
  forecastDaysInMonth,
  forecastIsFinalized,
  prevMonthExpense,
  cardConfirmedTotal,
  expenseRanking,
}) => {
  const [cubeMat, setCubeMat] = useState<Mat3>(MAT_I);
  const [zAngles, setZAngles] = useState<Record<CubeFaceId, number>>({
    assets: 0,
    budget: 0,
    categories: 0,
    forecast: 0,
    battle: 0,
    ranking: 0,
  });

  const pointerStartRef = useRef<{ x: number; y: number } | null>(null);
  const swipedRef = useRef(false);

  const activeFace = getFrontFace(cubeMat);
  const activeIndex = Math.max(
    0,
    CUBE_FACES.findIndex((f) => f.id === activeFace)
  );
  const activeMeta = CUBE_FACES[activeIndex] || CUBE_FACES[0];

  const applyRotation = (nextMat: Mat3) => {
    const nextFace = getFrontFace(nextMat);
    const nextZ = getUprightZAngle(nextMat, nextFace);
    setZAngles((prev) => (prev[nextFace] === nextZ ? prev : { ...prev, [nextFace]: nextZ }));
    setCubeMat(nextMat);
  };

  const rotateDirection = (dir: 'left' | 'right' | 'up' | 'down') => {
    // View-space 90-degree rotation so every swipe/edge-tap matches screen direction
    const delta =
      dir === 'left'
        ? MAT_RY_POS90
        : dir === 'right'
        ? MAT_RY_NEG90
        : dir === 'down'
        ? MAT_RX_NEG90
        : MAT_RX_POS90;
    applyRotation(mulMat3(delta, cubeMat));
  };

  const jumpToFace = (targetFace: CubeFaceId) => {
    if (targetFace === activeFace) return;

    // Try a single 90-degree rotation first for natural animation
    const singleSteps: Mat3[] = [MAT_RY_NEG90, MAT_RY_POS90, MAT_RX_NEG90, MAT_RX_POS90];
    for (const step of singleSteps) {
      const candidate = mulMat3(step, cubeMat);
      if (getFrontFace(candidate) === targetFace) {
        applyRotation(candidate);
        return;
      }
    }

    // Opposite face (180 degrees): spin horizontally around screen Y
    applyRotation(mulMat3(MAT_RY_180, cubeMat));
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    pointerStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
    };
    swipedRef.current = false;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!pointerStartRef.current) return;
    const dx = e.changedTouches[0].clientX - pointerStartRef.current.x;
    const dy = e.changedTouches[0].clientY - pointerStartRef.current.y;
    pointerStartRef.current = null;

    if (Math.max(Math.abs(dx), Math.abs(dy)) < 28) return;
    swipedRef.current = true;

    if (Math.abs(dx) > Math.abs(dy)) {
      rotateDirection(dx < 0 ? 'right' : 'left');
    } else {
      rotateDirection(dy < 0 ? 'up' : 'down');
    }
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    pointerStartRef.current = { x: e.clientX, y: e.clientY };
    swipedRef.current = false;
  };

  const handleMouseUp = (e: React.MouseEvent) => {
    if (!pointerStartRef.current) return;
    const dx = e.clientX - pointerStartRef.current.x;
    const dy = e.clientY - pointerStartRef.current.y;
    pointerStartRef.current = null;

    if (Math.max(Math.abs(dx), Math.abs(dy)) < 28) return;
    swipedRef.current = true;

    if (Math.abs(dx) > Math.abs(dy)) {
      rotateDirection(dx < 0 ? 'right' : 'left');
    } else {
      rotateDirection(dy < 0 ? 'up' : 'down');
    }
  };

  const handleContainerClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (swipedRef.current) {
      swipedRef.current = false;
      return;
    }

    // Direct tap on card edges (left/right/top/bottom) rotates toward that side
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;
    const relY = (e.clientY - rect.top) / rect.height;

    const distTop = relY;
    const distBottom = 1 - relY;
    const distLeft = relX;
    const distRight = 1 - relX;
    const minDist = Math.min(distTop, distBottom, distLeft, distRight);

    if (minDist > 0.24) return;

    if (minDist === distRight) {
      rotateDirection('right');
    } else if (minDist === distLeft) {
      rotateDirection('left');
    } else if (minDist === distTop) {
      rotateDirection('down');
    } else {
      rotateDirection('up');
    }
  };

  const mask = (text: string) => (hideAmounts ? '••••' : text);

  // 面2: 予算計算
  const budgetRemaining = budgetTotal - monthlyExpense;
  const budgetPct =
    budgetTotal > 0 ? Math.min(120, Math.round((monthlyExpense / budgetTotal) * 100)) : 0;
  const dailyAllowance =
    budgetRemaining > 0 && remainingDaysInMonth > 0
      ? Math.floor(budgetRemaining / remainingDaysInMonth)
      : 0;

  // 面4: 今月の支出予想計算（通常支出ペース ＋ カード支払い予定額）
  const totalLandingForecast = forecastEstimatedExpense + cardConfirmedTotal;
  const forecastBaseTarget = budgetTotal > 0 ? budgetTotal : prevMonthExpense;
  const forecastBaseLabel = budgetTotal > 0 ? '予算' : '前月実績';
  const forecastDiff =
    forecastBaseTarget > 0 ? forecastBaseTarget - totalLandingForecast : null;
  const regularSharePct =
    totalLandingForecast > 0
      ? Math.round((forecastEstimatedExpense / totalLandingForecast) * 100)
      : 100;
  const cardSharePct = totalLandingForecast > 0 ? 100 - regularSharePct : 0;

  return (
    <div className="space-y-2.5">
      {/* 上部インジケーター（ミニキューブアイコン＋現在面タイトル＋6面番号） */}
      <div className="flex items-center justify-between px-1">
        <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#172033] dark:text-slate-100">
          <Box className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
          <span>{activeMeta.label}</span>
        </div>
        <span className="text-[11px] font-bold text-[#8490A3] dark:text-slate-400 tabular-nums">
          {activeIndex + 1} / {CUBE_FACES.length} 面 ・ スワイプ/端タップ
        </span>
      </div>

      {/* 6面 3D キューブ本体（矢印ボタンなし） */}
      <div
        className="relative w-full h-[268px] sm:h-[280px] select-none cursor-grab active:cursor-grabbing"
        style={{ perspective: '1300px' }}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        onMouseDown={handleMouseDown}
        onMouseUp={handleMouseUp}
        onClick={handleContainerClick}
      >
        <div
          className="relative w-full h-full"
          style={{
            transformStyle: 'preserve-3d',
            transition: 'transform 560ms cubic-bezier(0.22, 1, 0.36, 1)',
            transform: matToCssMatrix3d(cubeMat, CUBE_HALF_DEPTH),
          }}
        >
          {/* 面1: 前面（総資産・今月の収支） */}
          <div
            className="absolute inset-0"
            style={{
              transform: `${FACE_BASE_TRANSFORM.assets} rotateZ(${zAngles.assets}deg) translateZ(${CUBE_HALF_DEPTH}px)`,
              backfaceVisibility: 'hidden',
            }}
          >
            {assetsFaceNode}
          </div>

          {/* 面2: 右側面（今月の予算残高・達成率） */}
          <div
            className="absolute inset-0 rounded-3xl p-5 sm:p-6 bg-[#F8FAFC] dark:bg-[#151E2F] border border-slate-200/80 dark:border-slate-700/60 shadow-[0_18px_38px_-14px_rgba(23,32,51,0.16)] flex flex-col justify-between"
            style={{
              transform: `${FACE_BASE_TRANSFORM.budget} rotateZ(${zAngles.budget}deg) translateZ(${CUBE_HALF_DEPTH}px)`,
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
              transform: `${FACE_BASE_TRANSFORM.categories} rotateZ(${zAngles.categories}deg) translateZ(${CUBE_HALF_DEPTH}px)`,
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

          {/* 面4: 左側面（今月の支出予想：通常ペース＋カード支払い予定） */}
          <div
            className="absolute inset-0 rounded-3xl p-5 sm:p-6 bg-[#F8FAFC] dark:bg-[#151E2F] border border-slate-200/80 dark:border-slate-700/60 shadow-[0_18px_38px_-14px_rgba(23,32,51,0.16)] flex flex-col justify-between"
            style={{
              transform: `${FACE_BASE_TRANSFORM.forecast} rotateZ(${zAngles.forecast}deg) translateZ(${CUBE_HALF_DEPTH}px)`,
              backfaceVisibility: 'hidden',
            }}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                  <TrendingDown className="w-4 h-4" />
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-extrabold text-[#172033] dark:text-slate-100">
                    今月の支出予想
                  </span>
                  <span className="px-1.5 py-0.5 rounded-full bg-slate-200/70 dark:bg-slate-800 text-[10px] font-bold text-[#8490A3]">
                    {forecastIsFinalized ? '確定' : 'ペース推定'}
                  </span>
                </div>
              </div>
              <Link
                to="/forecast"
                onClick={(e) => e.stopPropagation()}
                className="text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline"
              >
                詳細
              </Link>
            </div>

            <div>
              <p className="text-[11px] text-[#8490A3]">
                月末着地予想総額（通常ペース＋カード引落）
              </p>
              <div className="flex items-baseline justify-between gap-2 mt-0.5 flex-wrap">
                <p className="text-3xl font-extrabold text-[#172033] dark:text-slate-50 tabular-nums leading-none">
                  {mask(`${totalLandingForecast.toLocaleString()} 円`)}
                </p>
                {forecastDiff !== null && (
                  <span
                    className={`text-[11px] font-extrabold tabular-nums ${
                      forecastDiff >= 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-rose-600'
                    }`}
                  >
                    {forecastBaseLabel}比{' '}
                    {forecastDiff >= 0
                      ? `${mask(`¥${forecastDiff.toLocaleString()}`)} 余裕`
                      : `${mask(`¥${Math.abs(forecastDiff).toLocaleString()}`)} 超過`}
                  </span>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <div className="h-2.5 rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden flex">
                <div
                  className="h-full bg-indigo-600 transition-all duration-500"
                  style={{ width: `${regularSharePct}%` }}
                />
                {cardSharePct > 0 && (
                  <div
                    className="h-full bg-amber-500 transition-all duration-500"
                    style={{ width: `${cardSharePct}%` }}
                  />
                )}
              </div>
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div className="flex items-center justify-between gap-1 bg-white/80 dark:bg-slate-800/70 rounded-xl px-2.5 py-1.5 border border-slate-200/60 dark:border-slate-700/50">
                  <span className="inline-flex items-center gap-1 text-[#8490A3] truncate">
                    <span className="w-2 h-2 rounded-full bg-indigo-600 shrink-0" />
                    <span className="truncate">通常ペース</span>
                  </span>
                  <span className="font-extrabold text-[#172033] dark:text-slate-100 tabular-nums shrink-0">
                    {mask(`¥${forecastEstimatedExpense.toLocaleString()}`)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-1 bg-white/80 dark:bg-slate-800/70 rounded-xl px-2.5 py-1.5 border border-slate-200/60 dark:border-slate-700/50">
                  <span className="inline-flex items-center gap-1 text-[#8490A3] truncate">
                    <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                    <span className="truncate">カード支払</span>
                  </span>
                  <span className="font-extrabold text-amber-600 dark:text-amber-400 tabular-nums shrink-0">
                    {mask(`¥${cardConfirmedTotal.toLocaleString()}`)}
                  </span>
                </div>
              </div>
            </div>

            <p className="text-[10px] text-[#8490A3] text-center tabular-nums">
              {forecastElapsedDays}/{forecastDaysInMonth}日経過 ・ 1日平均{' '}
              {mask(`¥${forecastDailyAvg.toLocaleString()}`)}
            </p>
          </div>

          {/* 面5: 上面（先月対決） */}
          <div
            className="absolute inset-0"
            style={{
              transform: `${FACE_BASE_TRANSFORM.battle} rotateZ(${zAngles.battle}deg) translateZ(${CUBE_HALF_DEPTH}px)`,
              backfaceVisibility: 'hidden',
            }}
          >
            {battleFaceNode}
          </div>

          {/* 面6: 下面（歴代の支出ランキング TOP5：単発の支出履歴ベース） */}
          <div
            className="absolute inset-0 rounded-3xl p-4 sm:p-5 bg-[#F8FAFC] dark:bg-[#151E2F] border border-slate-200/80 dark:border-slate-700/60 shadow-[0_18px_38px_-14px_rgba(23,32,51,0.16)] flex flex-col justify-between"
            style={{
              transform: `${FACE_BASE_TRANSFORM.ranking} rotateZ(${zAngles.ranking}deg) translateZ(${CUBE_HALF_DEPTH}px)`,
              backfaceVisibility: 'hidden',
            }}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-500 flex items-center justify-center">
                  <Trophy className="w-4 h-4" />
                </div>
                <span className="text-xs font-extrabold text-[#172033] dark:text-slate-100">
                  歴代支出ランキング TOP5
                </span>
              </div>
              <Link
                to="/transactions"
                onClick={(e) => e.stopPropagation()}
                className="text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline"
              >
                履歴へ
              </Link>
            </div>

            {expenseRanking.length === 0 ? (
              <p className="my-auto text-center text-xs text-[#8490A3]">
                支出記録がまだありません
              </p>
            ) : (
              <div className="space-y-1.5 my-auto">
                {expenseRanking.slice(0, 5).map((item, idx) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 py-0.5"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-4 h-4 rounded-full text-[10px] font-extrabold flex items-center justify-center shrink-0 ${
                          idx === 0
                            ? 'bg-amber-400 text-slate-950'
                            : idx === 1
                            ? 'bg-slate-300 text-slate-900'
                            : idx === 2
                            ? 'bg-amber-700/80 text-white'
                            : 'bg-slate-200 dark:bg-slate-800 text-[#8490A3]'
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold text-[#172033] dark:text-slate-100 truncate leading-tight">
                          {item.title}
                        </p>
                        <p className="text-[9.5px] text-[#8490A3] truncate leading-tight">
                          {item.dateLabel} ・ {item.categoryName}
                        </p>
                      </div>
                    </div>
                    <span className="text-[11px] font-extrabold tabular-nums text-[#172033] dark:text-slate-100 shrink-0">
                      {mask(`¥${item.amount.toLocaleString()}`)}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <p className="text-[10px] text-[#8490A3] text-center">
              全期間の単発支出から高額トップ5を自動抽出
            </p>
          </div>
        </div>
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
