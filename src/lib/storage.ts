import { DealItem, textMatchesAllTerms } from "@/lib/rfd";

export const READ_STORAGE_KEY = "rfd_read_deal_ids";
export const THEME_STORAGE_KEY = "rfd_theme";
export const FONT_SIZE_STORAGE_KEY = "rfd_font_size";
export const SAVED_DEALS_KEY = "rfd_saved_deals";
export const WATCH_KEYWORDS_KEY = "rfd_watch_keywords";
export const THREAD_PROGRESS_KEY = "rfd_thread_progress";
export const MIN_SCORE_KEY = "rfd_min_score";
export const SHOW_THUMBNAILS_KEY = "rfd_show_thumbnails";

export interface ThreadProgress {
  lastPage: number;
  lastReplies: number;
  visitedAt: number;
}

export type ThreadProgressMap = Record<number, ThreadProgress>;

const MAX_READ_IDS = 300;
const MAX_PROGRESS_ENTRIES = 300;
const MAX_SAVED_DEALS = 200;

function safeParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function loadReadIds(): Set<number> {
  try {
    const arr = safeParse<number[]>(localStorage.getItem(READ_STORAGE_KEY), []);
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

export function saveReadIds(ids: Set<number>): void {
  try {
    const arr = Array.from(ids).slice(-MAX_READ_IDS);
    localStorage.setItem(READ_STORAGE_KEY, JSON.stringify(arr));
  } catch {
    // Ignore storage errors
  }
}

export function loadSavedDeals(): DealItem[] {
  try {
    const list = safeParse<DealItem[]>(localStorage.getItem(SAVED_DEALS_KEY), []);
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function saveSavedDeals(deals: DealItem[]): void {
  try {
    localStorage.setItem(
      SAVED_DEALS_KEY,
      JSON.stringify(deals.slice(0, MAX_SAVED_DEALS))
    );
  } catch {
    // Ignore storage errors
  }
}

export function parseWatchKeywordInput(raw: string): string[] {
  return raw
    .split(/,(?!\d)/)
    .map((k) => k.trim())
    .filter((k) => k.length > 0);
}

export function loadWatchKeywords(): string[] {
  try {
    const list = safeParse<string[]>(
      localStorage.getItem(WATCH_KEYWORDS_KEY),
      []
    );
    if (!Array.isArray(list)) return [];
    const seen = new Set<string>();
    const normalized: string[] = [];
    for (const item of list) {
      if (typeof item !== "string") continue;
      for (const kw of parseWatchKeywordInput(item)) {
        const lower = kw.toLowerCase();
        if (!seen.has(lower)) {
          seen.add(lower);
          normalized.push(kw);
        }
      }
    }
    return normalized;
  } catch {
    return [];
  }
}

export function saveWatchKeywords(keywords: string[]): void {
  try {
    localStorage.setItem(WATCH_KEYWORDS_KEY, JSON.stringify(keywords));
  } catch {
    // Ignore storage errors
  }
}

export function loadThreadProgress(): ThreadProgressMap {
  try {
    const parsed = safeParse<ThreadProgressMap>(
      localStorage.getItem(THREAD_PROGRESS_KEY),
      {}
    );
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function saveThreadProgress(map: ThreadProgressMap): void {
  try {
    const entries = Object.entries(map);
    if (entries.length > MAX_PROGRESS_ENTRIES) {
      entries.sort((a, b) => (b[1]?.visitedAt ?? 0) - (a[1]?.visitedAt ?? 0));
      const trimmed: ThreadProgressMap = {};
      for (const [k, v] of entries.slice(0, MAX_PROGRESS_ENTRIES)) {
        trimmed[Number(k)] = v;
      }
      localStorage.setItem(THREAD_PROGRESS_KEY, JSON.stringify(trimmed));
      return;
    }
    localStorage.setItem(THREAD_PROGRESS_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage errors
  }
}

export function loadMinScore(): number | null {
  try {
    const raw = localStorage.getItem(MIN_SCORE_KEY);
    if (raw === null || raw === "") return null;
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

export function saveMinScore(minScore: number | null): void {
  try {
    if (minScore === null) {
      localStorage.removeItem(MIN_SCORE_KEY);
    } else {
      localStorage.setItem(MIN_SCORE_KEY, String(minScore));
    }
  } catch {
    // Ignore storage errors
  }
}

export function loadShowThumbnails(): boolean {
  try {
    return localStorage.getItem(SHOW_THUMBNAILS_KEY) === "true";
  } catch {
    return false;
  }
}

export function saveShowThumbnails(val: boolean): void {
  try {
    localStorage.setItem(SHOW_THUMBNAILS_KEY, String(val));
  } catch {
    // Ignore storage errors
  }
}

export function matchWatchKeyword(
  deal: DealItem,
  keywords: string[]
): string | null {
  if (keywords.length === 0) return null;
  const haystack = `${deal.dealer} ${deal.title} ${deal.categoryName} ${deal.saleInfo} ${deal.price}`;
  for (const kw of keywords) {
    const trimmed = kw.trim();
    if (!trimmed) continue;
    if (textMatchesAllTerms(haystack, trimmed)) {
      return kw;
    }
  }
  return null;
}
