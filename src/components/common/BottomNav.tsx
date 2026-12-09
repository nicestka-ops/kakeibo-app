import React from 'react';
import { NavLink } from 'react-router-dom';
import { Home, FileText, Plus, CalendarDays, BarChart2 } from 'lucide-react';

interface BottomNavProps {
  onOpenTransactionModal: () => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({ onOpenTransactionModal }) => {
  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/85 dark:bg-[#0F172A]/90 fintech-glass border-t border-slate-200/70 dark:border-slate-800/70 pb-safe safe-area-inset-bottom">
      <div className="grid grid-cols-5 h-16 max-w-2xl mx-auto items-center px-1">
        <NavLink
          to="/"
          end
          className={({ isActive }) =>
            `flex flex-col items-center justify-center gap-0.5 py-1 mx-1 rounded-2xl transition-all ${
              isActive
                ? 'text-primary-600 dark:text-primary-400 font-bold bg-primary-50/80 dark:bg-primary-950/40'
                : 'text-[#8490A3] dark:text-slate-500 hover:text-[#172033]'
            }`
          }
        >
          <Home className="w-5 h-5" />
          <span className="text-[10px]">ホーム</span>
        </NavLink>

        <NavLink
          to="/transactions"
          className={({ isActive }) =>
            `flex flex-col items-center justify-center gap-0.5 py-1 mx-1 rounded-2xl transition-all ${
              isActive
                ? 'text-primary-600 dark:text-primary-400 font-bold bg-primary-50/80 dark:bg-primary-950/40'
                : 'text-[#8490A3] dark:text-slate-500 hover:text-[#172033]'
            }`
          }
        >
          <FileText className="w-5 h-5" />
          <span className="text-[10px]">履歴</span>
        </NavLink>

        <div className="flex flex-col items-center justify-center -mt-5 z-10">
          <button
            type="button"
            onClick={onOpenTransactionModal}
            className="w-12 h-12 rounded-full bg-primary-600 hover:bg-primary-700 text-white flex items-center justify-center shadow-[0_8px_20px_-4px_rgba(37,99,235,0.45)] active:scale-95 transition-transform duration-150"
            aria-label="登録"
          >
            <Plus className="w-6 h-6 stroke-[2.5]" />
          </button>
          <span className="text-[10px] font-semibold text-[#8490A3] dark:text-slate-400 mt-0.5">
            登録
          </span>
        </div>

        <NavLink
          to="/calendar"
          className={({ isActive }) =>
            `flex flex-col items-center justify-center gap-0.5 py-1 mx-1 rounded-2xl transition-all ${
              isActive
                ? 'text-primary-600 dark:text-primary-400 font-bold bg-primary-50/80 dark:bg-primary-950/40'
                : 'text-[#8490A3] dark:text-slate-500 hover:text-[#172033]'
            }`
          }
        >
          <CalendarDays className="w-5 h-5" />
          <span className="text-[10px]">カレンダー</span>
        </NavLink>

        <NavLink
          to="/analytics"
          className={({ isActive }) =>
            `flex flex-col items-center justify-center gap-0.5 py-1 mx-1 rounded-2xl transition-all ${
              isActive
                ? 'text-primary-600 dark:text-primary-400 font-bold bg-primary-50/80 dark:bg-primary-950/40'
                : 'text-[#8490A3] dark:text-slate-500 hover:text-[#172033]'
            }`
          }
        >
          <BarChart2 className="w-5 h-5" />
          <span className="text-[10px]">分析</span>
        </NavLink>
      </div>
    </nav>
  );
};
