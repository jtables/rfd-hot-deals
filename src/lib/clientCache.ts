import { DealDetailResponse, DealsResponse, SortOption } from "@/lib/rfd";

const CACHE_TTL_MS = 90_000;

interface CacheEntry<T> {
  data: T;
  timestamp: number;
}

const dealsCache = new Map<string, CacheEntry<DealsResponse>>();
const dealsInFlight = new Map<string, Promise<DealsResponse>>();

const postsCache = new Map<string, CacheEntry<DealDetailResponse>>();
const postsInFlight = new Map<string, Promise<DealDetailResponse>>();

export interface DealsQueryParams {
  page: number;
  sort: SortOption;
  categoryId: number;
  forumId?: number;
  hideSticky: boolean;
  query: string;
  keywords?: string[];
}

export function buildDealsCacheKey(p: DealsQueryParams): string {
  const kwKey =
    p.keywords && p.keywords.length > 0
      ? p.keywords
          .map((k) => k.trim().toLowerCase())
          .filter(Boolean)
          .sort()
          .join("\u0000")
      : "";
  return `${p.forumId ?? 9}|${p.page}|${p.sort}|${p.categoryId}|${p.hideSticky}|${p.query}|${kwKey}`;
}

export function getCachedDeals(p: DealsQueryParams): DealsResponse | null {
  const entry = dealsCache.get(buildDealsCacheKey(p));
  if (!entry) return null;
  if (Date.now() - entry.timestamp > CACHE_TTL_MS) {
    dealsCache.delete(buildDealsCacheKey(p));
    return null;
  }
  return entry.data;
}

export function invalidateDealsCache(): void {
  dealsCache.clear();
}

export async function fetchDealsCached(
  p: DealsQueryParams,
  options?: { bypassCache?: boolean }
): Promise<DealsResponse> {
  const key = buildDealsCacheKey(p);
  if (!options?.bypassCache) {
    const cached = getCachedDeals(p);
    if (cached) return cached;
    const inflight = dealsInFlight.get(key);
    if (inflight) return inflight;
  }

  const params = new URLSearchParams({
    page: String(p.page),
    sort: p.sort,
    category: String(p.categoryId),
    hideSticky: String(p.hideSticky),
  });
  if (p.forumId && p.forumId !== 9) {
    params.set("forumId", String(p.forumId));
  }
  if (p.query) {
    params.set("q", p.query);
  }
  if (p.keywords && p.keywords.length > 0) {
    for (const kw of p.keywords) {
      const trimmed = kw.trim();
      if (trimmed) {
        params.append("kw", trimmed);
      }
    }
  }

  const promise = fetch(`/api/deals?${params.toString()}`)
    .then(async (res) => {
      if (!res.ok) {
        throw new Error(`Server returned ${res.status}`);
      }
      const data = (await res.json()) as DealsResponse;
      dealsCache.set(key, { data, timestamp: Date.now() });
      return data;
    })
    .finally(() => {
      dealsInFlight.delete(key);
    });

  dealsInFlight.set(key, promise);
  return promise;
}

export function prefetchDeals(p: DealsQueryParams): void {
  if (getCachedDeals(p)) return;
  const key = buildDealsCacheKey(p);
  if (dealsInFlight.has(key)) return;
  fetchDealsCached(p).catch(() => {
    // Ignore background prefetch errors
  });
}

function buildPostsKey(topicId: number, page: number, query = ""): string {
  return `${topicId}|${page}|${query.trim().toLowerCase()}`;
}

export function getCachedPosts(
  topicId: number,
  page: number,
  query = ""
): DealDetailResponse | null {
  const key = buildPostsKey(topicId, page, query);
  const entry = postsCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.timestamp > CACHE_TTL_MS) {
    postsCache.delete(key);
    return null;
  }
  return entry.data;
}

export async function fetchPostsCached(
  topicId: number,
  page: number,
  options?: { bypassCache?: boolean; includeTopic?: boolean; query?: string }
): Promise<DealDetailResponse> {
  const q = (options?.query || "").trim();
  const key = buildPostsKey(topicId, page, q);
  if (!options?.bypassCache) {
    const cached = getCachedPosts(topicId, page, q);
    if (cached && (!options?.includeTopic || cached.topic !== undefined)) {
      return cached;
    }
    const inflight = postsInFlight.get(key);
    if (inflight && !options?.includeTopic) return inflight;
  }

  const params = new URLSearchParams({ page: String(page) });
  if (options?.includeTopic) {
    params.set("includeTopic", "1");
  }
  if (q) {
    params.set("q", q);
  }
  const promise = fetch(`/api/deals/${topicId}?${params.toString()}`)
    .then(async (res) => {
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as DealDetailResponse;
      postsCache.set(key, { data, timestamp: Date.now() });
      return data;
    })
    .finally(() => {
      postsInFlight.delete(key);
    });

  postsInFlight.set(key, promise);
  return promise;
}

export function prefetchPosts(
  topicId: number,
  page: number,
  query = ""
): void {
  if (getCachedPosts(topicId, page, query)) return;
  const key = buildPostsKey(topicId, page, query);
  if (postsInFlight.has(key)) return;
  fetchPostsCached(topicId, page, { query }).catch(() => {
    // Ignore background prefetch errors
  });
}
