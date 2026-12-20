import { createClient } from '@supabase/supabase-js';

export interface DuologEvent {
  id: string;
  title: string;
  start_time: string;
  end_time?: string | null;
  is_all_day: boolean;
  location?: string | null;
  type: 'me' | 'partner' | 'us';
  no_expense?: boolean;
}

export interface DuologConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
  shareKey: string;
}

const DUOLOG_CONFIG_KEY = 'kakeibo_duolog_config_v1';
const FLAGGED_IDS_KEY = 'kakeibo_duolog_flagged_ids_v1';

export function getDuologConfig(): DuologConfig {
  try {
    const raw = localStorage.getItem(DUOLOG_CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DuologConfig>;
      return {
        supabaseUrl: parsed.supabaseUrl || (import.meta.env.VITE_DUOLOG_SUPABASE_URL as string) || '',
        supabaseAnonKey: parsed.supabaseAnonKey || (import.meta.env.VITE_DUOLOG_SUPABASE_ANON_KEY as string) || '',
        shareKey: parsed.shareKey || (import.meta.env.VITE_DUOLOG_SHARE_KEY as string) || '',
      };
    }
  } catch {
    // ignore
  }
  return {
    supabaseUrl: (import.meta.env.VITE_DUOLOG_SUPABASE_URL as string) || '',
    supabaseAnonKey: (import.meta.env.VITE_DUOLOG_SUPABASE_ANON_KEY as string) || '',
    shareKey: (import.meta.env.VITE_DUOLOG_SHARE_KEY as string) || '',
  };
}

export function saveDuologConfig(cfg: Partial<DuologConfig>) {
  const current = getDuologConfig();
  localStorage.setItem(DUOLOG_CONFIG_KEY, JSON.stringify({ ...current, ...cfg }));
}

export function getFlaggedDuologEventIds(): string[] {
  try {
    const raw = localStorage.getItem(FLAGGED_IDS_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

export function toggleFlaggedDuologEvent(id: string): string[] {
  const current = getFlaggedDuologEventIds();
  const next = current.includes(id) ? current.filter((x) => x !== id) : [...current, id];
  localStorage.setItem(FLAGGED_IDS_KEY, JSON.stringify(next));
  return next;
}

const SPEND_KEYWORDS = [
  'デート',
  '旅行',
  'グランピング',
  'コテージ',
  '映画',
  'カフェ',
  '食事',
  'ランチ',
  'ディナー',
  '飲み',
  '買い物',
  'ショッピング',
  '温泉',
  '誕生日',
  '記念日',
  'プレゼント',
  '試合',
  'ライブ',
];

export function isLikelySpendingEvent(ev: DuologEvent): boolean {
  if (ev.no_expense) return false;
  if (ev.type === 'us') return true;
  if (ev.location && ev.location.trim().length > 0) return true;
  return SPEND_KEYWORDS.some((kw) => ev.title.includes(kw));
}

export function eventSpansDay(ev: DuologEvent, dateStr: string): boolean {
  const start = (ev.start_time || '').slice(0, 10);
  const end = (ev.end_time || '').slice(0, 10) || start;
  return dateStr >= start && dateStr <= end;
}

export interface DuologFetchResult {
  events: DuologEvent[];
  configured: boolean;
  error?: string;
}

export async function fetchDuologEventsWithStatus(): Promise<DuologFetchResult> {
  const cfg = getDuologConfig();
  if (!cfg.supabaseUrl || !cfg.supabaseAnonKey || !cfg.shareKey) {
    return { events: [], configured: false };
  }

  try {
    const client = createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
    const { data, error } = await client.rpc('get_shared_events_for_kakeibo', {
      p_share_key: cfg.shareKey,
    });
    if (error) {
      return { events: [], configured: true, error: error.message };
    }
    return { events: Array.isArray(data) ? (data as DuologEvent[]) : [], configured: true };
  } catch (e) {
    return {
      events: [],
      configured: true,
      error: e instanceof Error ? e.message : '取得エラー',
    };
  }
}

export async function fetchDuologEvents(): Promise<DuologEvent[]> {
  const res = await fetchDuologEventsWithStatus();
  return res.events;
}
