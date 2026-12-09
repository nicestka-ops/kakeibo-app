import React from 'react';

interface CardProps {
  children: React.ReactNode;
  className?: string;
  title?: string;
  action?: React.ReactNode;
}

export const Card: React.FC<CardProps> = ({ children, className = '', title, action }) => {
  return (
    <div
      className={`bg-white dark:bg-[#151E2F] rounded-3xl border border-slate-200/70 dark:border-slate-700/50 shadow-[0_2px_12px_-4px_rgba(23,32,51,0.06)] dark:shadow-[0_4px_18px_-4px_rgba(0,0,0,0.35)] transition-all p-5 ${className}`}
    >
      {(title || action) && (
        <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-100 dark:border-slate-800/80">
          {title && (
            <h3 className="font-extrabold text-[#172033] dark:text-slate-100 text-base tracking-tight">
              {title}
            </h3>
          )}
          {action && <div>{action}</div>}
        </div>
      )}
      {children}
    </div>
  );
};
