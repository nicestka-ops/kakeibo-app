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

const DUOLOG_CONFIG_KEY = 'kakeibo_duolog_config';
const DEFAULT_DUOLOG_URL = 'https://zbenuocsvylyuqrehlfg.supabase.co';
const DEFAULT_DUOLOG_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InpiZW51b2NzdnlseXVxcmVobGZnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU1MTQ0ODgsImV4cCI6MjExMTA5MDQ4OH0.kwl19SsYgOnj_CbmX7y53NOrGO6hdZv-6rqOKaz15uA';

export function getDuologConfig(): DuologConfig {
  const envUrl = (import.meta.env.VITE_DUOLOG_SUPABASE_URL as string | undefined)?.trim() || '';
  const envKey = (import.meta.env.VITE_DUOLOG_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';
  const envShare = (import.meta.env.VITE_DUOLOG_SHARE_KEY as string | undefined)?.trim() || 'dl_wrmbmw5ymxilyzny';
  try {
    const raw = localStorage.getItem(DUOLOG_CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DuologConfig>;
      return {
        supabaseUrl: parsed.supabaseUrl?.trim() || envUrl || DEFAULT_DUOLOG_URL,
        supabaseAnonKey: parsed.supabaseAnonKey?.trim() || envKey || DEFAULT_DUOLOG_ANON_KEY,
        shareKey: parsed.shareKey?.trim() || envShare,
      };
    }
  } catch {
    // ignore
  }
  return {
    supabaseUrl: envUrl || DEFAULT_DUOLOG_URL,
    supabaseAnonKey: envKey || DEFAULT_DUOLOG_ANON_KEY,
    shareKey: envShare,
  };
}

export function saveDuologConfig(cfg: Partial<DuologConfig>): DuologConfig {
  const current = getDuologConfig();
  const next: DuologConfig = {
    supabaseUrl: cfg.supabaseUrl?.trim() || current.supabaseUrl || DEFAULT_DUOLOG_URL,
    supabaseAnonKey: cfg.supabaseAnonKey?.trim() || current.supabaseAnonKey || DEFAULT_DUOLOG_ANON_KEY,
    shareKey: cfg.shareKey !== undefined ? cfg.shareKey.trim() : current.shareKey,
  };
  localStorage.setItem(DUOLOG_CONFIG_KEY, JSON.stringify(next));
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
  if (ev.type === 'us') return true;
  if (ev.location && ev.location.trim().length > 0) return true;
  return SPEND_KEYWORDS.some((kw) => ev.title.includes(kw));
}

export function eventSpansDay(ev: DuologEvent, dateStr: string): boolean {
  const start = (ev.start_time || '').slice(0, 10);
  const end = (ev.end_time || '').slice(0, 10) || start;
  return dateStr >= start && dateStr <= end;
}

export async function fetchDuologEvents(): Promise<DuologEvent[]> {
  const { supabaseUrl, supabaseAnonKey, shareKey } = getDuologConfig();
  if (!supabaseUrl || !supabaseAnonKey || !shareKey) return [];

  try {
    const client = createClient(supabaseUrl, supabaseAnonKey);
    const { data, error } = await client.rpc('get_shared_events_for_kakeibo', {
      p_share_key: shareKey,
    });
    if (error || !Array.isArray(data)) return [];
    return data as DuologEvent[];
  } catch {
    return [];
  }
}

const DUOLOG_FLAGGED_KEY = 'kakeibo_duolog_flagged_ids_v1';

export function getFlaggedDuologEventIds(): string[] {
  try {
    const raw = localStorage.getItem(DUOLOG_FLAGGED_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.map(String);
    }
  } catch {
    // ignore
  }
  return [];
}

export function toggleFlaggedDuologEvent(eventId: string): string[] {
  const current = getFlaggedDuologEventIds();
  const next = current.includes(eventId)
    ? current.filter((id) => id !== eventId)
    : [...current, eventId];
  localStorage.setItem(DUOLOG_FLAGGED_KEY, JSON.stringify(next));
  return next;
}
