import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BellRing, Calendar, CheckCircle2, ExternalLink, X } from 'lucide-react';
import {
  fetchDuologEventsWithStatus,
  isLikelySpendingEvent,
  type DuologEvent,
} from '@/services/duologClient';

function addDays(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00`);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export const SpendingAnnouncement: React.FC = () => {
  const [events, setEvents] = useState<DuologEvent[]>([]);
  const [configured, setConfigured] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | undefined>();
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    fetchDuologEventsWithStatus().then((res) => {
      setEvents(res.events);
      setConfigured(res.configured);
      setError(res.error);
      setLoading(false);
    });
  }, []);

  if (dismissed) return null;

  const today = new Date().toISOString().slice(0, 10);
  const limit = addDays(today, 7);

  const upcomingSpendEvents = events.filter((ev) => {
    const start = (ev.start_time || '').slice(0, 10);
    const end = (ev.end_time || '').slice(0, 10) || start;
    return end >= today && start <= limit && isLikelySpendingEvent(ev);
  });

  const hasAlerts = upcomingSpendEvents.length > 0;

  return (
    <div
      className={`rounded-2xl p-3.5 flex items-start gap-3 shadow-sm border ${
        hasAlerts
          ? 'bg-amber-50/90 dark:bg-amber-950/30 border-amber-200/80 dark:border-amber-800/50'
          : 'bg-indigo-50/70 dark:bg-indigo-950/30 border-indigo-200/70 dark:border-indigo-800/40'
      }`}
    >
      <div
        className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
          hasAlerts
            ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
            : 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
        }`}
      >
        {hasAlerts ? <BellRing className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
      </div>

      <div className="flex-1 min-w-0">
        <p className="text-xs font-extrabold text-slate-900 dark:text-slate-100">
          {loading
            ? 'DuoLog 連携確認中...'
            : !configured
              ? 'DuoLog 連携（未設定）'
              : hasAlerts
                ? `支出予定のアナウンス（DuoLog・直近7日間 ${upcomingSpendEvents.length}件）`
                : 'DuoLog 連携中（直近7日間の支出予定はありません）'}
        </p>

        {error && (
          <p className="text-[11px] text-rose-600 dark:text-rose-400 mt-0.5">{error}</p>
        )}

        {!loading && configured && hasAlerts && (
          <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
            「{upcomingSpendEvents.slice(0, 2).map((e) => e.title).join('」「')}」
            {upcomingSpendEvents.length > 2 ? ` ほか${upcomingSpendEvents.length - 2}件` : ''}
            など、出費が伴いそうな予定があります。
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3 mt-1.5">
          <Link
            to="/calendar"
            className={`inline-flex items-center gap-1 text-[11px] font-bold hover:underline ${
              hasAlerts
                ? 'text-amber-700 dark:text-amber-400'
                : 'text-indigo-700 dark:text-indigo-400'
            }`}
          >
            <Calendar className="w-3 h-3" />
            カレンダーで確認する
          </Link>
          <a
            href="https://duolog-two.vercel.app"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:underline"
          >
            DuoLog を開く
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>

      {hasAlerts && (
        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 shrink-0"
          aria-label="通知を閉じる"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
};
