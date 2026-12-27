export type SortOption = "newest" | "hot" | "votes" | "replies";

export interface RfdCategory {
  id: number;
  name: string;
}

/**
 * Common RedFlagDeals Hot Deals categories (forum_id = 9).
 * Matches RFD's offer.category_id values.
 */
export const RFD_CATEGORIES: RfdCategory[] = [
  { id: 0, name: "All Categories" },
  { id: 5122, name: "Computers & Electronics" },
  { id: 5139, name: "Home & Garden" },
  { id: 53, name: "Groceries & Household" },
  { id: 194, name: "Apparel & Accessories" },
  { id: 5144, name: "Kids, Toys & Babies" },
  { id: 5131, name: "Financial & Credit Cards" },
  { id: 5132, name: "Banking & Investing" },
  { id: 5123, name: "Cameras & Photography" },
  { id: 5112, name: "Automotive" },
  { id: 5129, name: "Entertainment & Dining" },
  { id: 5130, name: "Rewards & Gift Cards" },
  { id: 5114, name: "Services & Insurance" },
  { id: 5124, name: "Cell Phones & Plans" },
  { id: 5128, name: "Video Games" },
  { id: 5126, name: "Health & Beauty" },
  { id: 5142, name: "Sports & Fitness" },
  { id: 5143, name: "Travel" },
];

export const CATEGORY_MAP = new Map<number, string>(
  RFD_CATEGORIES.filter((c) => c.id !== 0).map((c) => [c.id, c.name])
);

export interface DealItem {
  id: number;
  title: string;
  dealer: string;
  price: string;
  originalPrice: string;
  saleInfo: string;
  savings: string;
  categoryId: number | null;
  categoryName: string;
  score: number;
  votesUp: number;
  votesDown: number;
  totalReplies: number;
  totalViews: number;
  postTime: string;
  lastPostTime: string;
  image: string | null;
  coverImage: string | null;
  webUrl: string;
  dealUrl: string | null;
  isSticky: boolean;
  expiresAt: string | null;
}

export interface DealPost {
  id: number;
  number: number;
  authorId: number;
  authorName: string;
  postTime: string;
  bodyHtml: string;
  votesUp: number;
  votesDown: number;
  attachments: string[];
}

export interface DealsResponse {
  deals: DealItem[];
  page: number;
  totalPages: number | null;
  totalResults?: number | null;
  hasMore: boolean;
  sort: SortOption;
  categoryId: number;
  forumId?: number;
  query: string;
  fetchedAt: string;
}

export interface DealDetailResponse {
  topicId: number;
  page: number;
  totalPages: number;
  posts: DealPost[];
  topic?: DealItem | null;
}

const RFD_API_BASE = "https://forums.redflagdeals.com/api";
const RFD_WEB_BASE = "https://forums.redflagdeals.com";

const REQUEST_HEADERS: HeadersInit = {
  Accept: "application/json",
  "User-Agent":
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
};

interface RawRfdTopic {
  topic_id: number;
  forum_id?: number;
  title?: string;
  slug?: string;
  type?: number;
  post_time?: string;
  last_post_time?: string;
  total_replies?: number;
  total_views?: number;
  image?: string | null;
  score?: number;
  cover_image?: { image_url?: string } | null;
  votes?: { total_up?: number; total_down?: number } | null;
  web_path?: string;
  offer?: {
    category_id?: number;
    dealer_name?: string | null;
    url?: string | null;
    price?: string | null;
    original_price?: string | null;
    sale_info?: string | null;
    savings?: string | null;
    expires_at?: string | null;
  } | null;
}

interface RawRfdTopicsResponse {
  pager?: {
    total?: number;
    page?: number;
    per_page?: number;
    total_on_page?: number;
    total_pages?: number;
  };
  topics?: RawRfdTopic[];
}

interface RawRfdSingleTopicResponse {
  topic?: RawRfdTopic;
}

interface RawRfdPost {
  post_id: number;
  number?: number;
  author_id?: number;
  post_time?: string;
  body?: string;
  votes?: { total_up?: number; total_down?: number } | null;
  attachments?: Array<{
    dam_image_id?: number | string;
    file_name?: string;
  }>;
}

interface RawRfdUser {
  user_id?: number;
  username?: string;
  name?: string;
}

interface RawRfdPostsResponse {
  pager?: {
    page?: number;
    total_pages?: number;
  };
  posts?: RawRfdPost[];
  users?: Record<string, RawRfdUser> | RawRfdUser[];
}

const SLUG_STOP_WORDS = new Set([
  "the", "a", "an", "for", "of", "in", "on", "to", "at", "with", "and", "or",
  "is", "are", "was", "by", "from", "off", "up", "as", "be", "it", "this", "that", "your",
]);

const DEALER_ACRONYMS = new Set([
  "ikea", "pc", "hp", "lg", "td", "rbc", "bmo", "cibc", "amex", "eb", "bb",
  "hd", "cc", "me", "sdm", "kfc", "ups", "usps", "ymca", "svp", "msi", "amd",
  "ymmv", "gta", "bc", "ab", "qc", "nb", "ns", "nl", "sk", "mb", "lcbo", "saq",
]);

/**
 * RFD's `/api/search/topics` returns null `offer.dealer_name`, but embeds the
 * retailer prefix at the start of `slug` (e.g. `costco-cat-unisex-beanie`).
 * Align title tokens against `slug` to recover a clean dealer label with zero extra requests.
 */
function inferDealerFromSlug(title: string, slug?: string): string {
  if (!slug) return "";
  const titleWords = title
    .toLowerCase()
    .replace(/['’]/g, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  const significantTitle = titleWords.filter((w) => !SLUG_STOP_WORDS.has(w));
  const target = significantTitle.length > 0 ? significantTitle : titleWords;
  const slugParts = slug.toLowerCase().split("-").filter(Boolean);
  if (slugParts.length === 0 || target.length === 0) return "";

  const maxPrefix = Math.min(slugParts.length, 8);
  let bestIdx = -1;
  let bestScore = -1;

  for (let i = 0; i < maxPrefix; i++) {
    if (slugParts[i] !== target[0] && slugParts[i] !== titleWords[0]) continue;
    let score = 1;
    let si = i + 1;
    for (let ti = 1; ti < Math.min(target.length, 6) && si < slugParts.length; ti++) {
      let found = -1;
      for (let look = si; look < Math.min(si + 3, slugParts.length); look++) {
        if (slugParts[look] === target[ti]) {
          found = look;
          break;
        }
      }
      if (found !== -1) {
        score += 2;
        si = found + 1;
      }
    }
    if (score > bestScore || (score === bestScore && i > bestIdx)) {
      bestScore = score;
      bestIdx = i;
    }
  }

  if (bestIdx <= 0) return "";
  const dealerTokens = slugParts.slice(0, bestIdx);
  const formatted: string[] = [];
  for (const t of dealerTokens) {
    if (
      (t === "ca" || t === "com" || t === "org" || t === "net") &&
      formatted.length > 0
    ) {
      formatted[formatted.length - 1] += `.${t}`;
    } else if (DEALER_ACRONYMS.has(t)) {
      formatted.push(t.toUpperCase());
    } else {
      formatted.push(t.charAt(0).toUpperCase() + t.slice(1));
    }
  }
  return formatted.join(" ");
}

function normalizeTopic(raw: RawRfdTopic): DealItem {
  const rawCategoryId = raw.offer?.category_id ?? null;
  const categoryId = rawCategoryId && rawCategoryId > 0 ? rawCategoryId : null;
  const webPath = raw.web_path || `/topics/${raw.topic_id}/`;
  const title = decodeHtmlEntities(raw.title || "Untitled Deal");
  const rawDealer = decodeHtmlEntities(raw.offer?.dealer_name || "");
  const dealer = rawDealer || inferDealerFromSlug(title, raw.slug);

  return {
    id: raw.topic_id,
    title,
    dealer,
    price: raw.offer?.price || "",
    originalPrice: raw.offer?.original_price || "",
    saleInfo: raw.offer?.sale_info || "",
    savings: raw.offer?.savings || "",
    categoryId,
    categoryName: categoryId ? CATEGORY_MAP.get(categoryId) || "Other" : "Hot Deal",
    score: typeof raw.score === "number" ? raw.score : 0,
    votesUp: raw.votes?.total_up ?? 0,
    votesDown: raw.votes?.total_down ?? 0,
    totalReplies: raw.total_replies ?? 0,
    totalViews: raw.total_views ?? 0,
    postTime: raw.post_time || new Date().toISOString(),
    lastPostTime: raw.last_post_time || raw.post_time || new Date().toISOString(),
    image: raw.image || null,
    coverImage: raw.cover_image?.image_url || raw.image || null,
    webUrl: webPath.startsWith("http") ? webPath : `${RFD_WEB_BASE}${webPath}`,
    dealUrl: raw.offer?.url || null,
    isSticky: raw.type === 1,
    expiresAt: raw.offer?.expires_at || null,
  };
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&#39;/g, "'");
}

/**
 * Computes a "Hot / Trending" score similar to classic RFD Hot Deals ranking:
 * rewards high vote score & replies while decaying gently with age.
 */
function hotScore(deal: DealItem): number {
  const ageHours = Math.max(
    1,
    (Date.now() - new Date(deal.postTime).getTime()) / (1000 * 60 * 60)
  );
  const engagement = deal.score * 3 + deal.totalReplies * 0.6;
  return engagement / Math.pow(ageHours + 2, 1.15);
}

async function fetchRfdPage(
  page: number,
  perPage: number,
  categoryId?: number,
  forumId = 9
): Promise<RawRfdTopicsResponse> {
  const params = new URLSearchParams({
    forum_id: String(forumId),
    per_page: String(perPage),
    page: String(page),
  });
  if (categoryId && categoryId > 0) {
    params.set("category_id", String(categoryId));
  }

  const res = await fetch(`${RFD_API_BASE}/topics?${params.toString()}`, {
    headers: REQUEST_HEADERS,
    next: { revalidate: 30 },
  });

  if (!res.ok) {
    throw new Error(`RFD API returned ${res.status}`);
  }

  return (await res.json()) as RawRfdTopicsResponse;
}

/**
 * Native RFD full-text topic search scoped to the active forum (Hot Deals = 9 by default).
 * RFD requires `per_page` to be strictly between 6 and 39, and `forum_id[]` as an array param.
 */
async function fetchRfdSearchPage(
  query: string,
  page: number,
  perPage: number,
  forumId = 9
): Promise<RawRfdTopicsResponse> {
  const clampedPerPage = Math.min(39, Math.max(6, perPage));
  const params = new URLSearchParams({
    text: query,
    per_page: String(clampedPerPage),
    page: String(page),
  });
  if (forumId > 0) {
    params.append("forum_id[]", String(forumId));
  }

  const res = await fetch(
    `${RFD_API_BASE}/search/topics?${params.toString()}`,
    {
      headers: REQUEST_HEADERS,
      next: { revalidate: 30 },
    }
  );

  if (!res.ok) {
    throw new Error(`RFD Search API returned ${res.status}`);
  }

  return (await res.json()) as RawRfdTopicsResponse;
}

export async function fetchTopicDetail(topicId: number): Promise<DealItem | null> {
  try {
    const res = await fetch(`${RFD_API_BASE}/topics/${topicId}`, {
      headers: REQUEST_HEADERS,
      next: { revalidate: 60 },
    });
    if (!res.ok) return null;
    const raw = (await res.json()) as RawRfdSingleTopicResponse;
    if (!raw.topic) return null;
    return normalizeTopic(raw.topic);
  } catch {
    return null;
  }
}

function sortDeals(deals: DealItem[], sort: SortOption): void {
  if (sort === "hot") {
    deals.sort((a, b) => hotScore(b) - hotScore(a));
  } else if (sort === "votes") {
    deals.sort((a, b) => b.score - a.score || b.totalReplies - a.totalReplies);
  } else if (sort === "replies") {
    deals.sort((a, b) => b.totalReplies - a.totalReplies || b.score - a.score);
  } else {
    deals.sort(
      (a, b) => new Date(b.postTime).getTime() - new Date(a.postTime).getTime()
    );
  }
}

export async function getHotDeals(options: {
  page?: number;
  sort?: SortOption;
  categoryId?: number;
  forumId?: number;
  query?: string;
  hideSticky?: boolean;
}): Promise<DealsResponse> {
  const page = Math.max(1, options.page || 1);
  const sort: SortOption = options.sort || "newest";
  const categoryId = options.categoryId || 0;
  const forumId = options.forumId && options.forumId > 0 ? options.forumId : 9;
  const query = (options.query || "").trim();
  const hideSticky = options.hideSticky ?? true;

  let deals: DealItem[] = [];
  let hasMore = true;
  let totalPages: number | null = null;
  let totalResults: number | null = null;

  if (query.length > 0) {
    // RFD's full-text search ignores queries whose words are all < 3 chars (e.g. "TV", "LG").
    // Fall back to filtering recent pages only when no token has >= 3 characters.
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    const canUseServerSearch = terms.some((t) => t.length >= 3);

    if (canUseServerSearch) {
      if (sort === "newest") {
        const perPage = 25;
        const raw = await fetchRfdSearchPage(query, page, perPage, forumId);
        deals = (raw.topics || []).map(normalizeTopic);
        if (hideSticky) {
          deals = deals.filter((d) => !d.isSticky);
        }
        totalResults =
          typeof raw.pager?.total === "number" && raw.pager.total >= 0
            ? raw.pager.total
            : deals.length;
        totalPages =
          typeof raw.pager?.total_pages === "number" && raw.pager.total_pages >= 0
            ? raw.pager.total_pages
            : deals.length > 0
            ? page
            : 0;
        hasMore = totalPages > 0 ? page < totalPages : false;
      } else {
        // RFD's search API always orders by recency; fetch up to 3 deep search pages
        // (up to 117 matching threads across the forum archive) in parallel to rank cleanly.
        const results = await Promise.allSettled(
          [1, 2, 3].map((p) => fetchRfdSearchPage(query, p, 39, forumId))
        );

        const seen = new Set<number>();
        for (const r of results) {
          if (r.status === "fulfilled") {
            if (
              totalResults === null &&
              typeof r.value.pager?.total === "number" &&
              r.value.pager.total >= 0
            ) {
              totalResults = r.value.pager.total;
            }
            for (const rawTopic of r.value.topics || []) {
              if (!seen.has(rawTopic.topic_id)) {
                seen.add(rawTopic.topic_id);
                deals.push(normalizeTopic(rawTopic));
              }
            }
          }
        }

        if (hideSticky) {
          deals = deals.filter((d) => !d.isSticky);
        }

        sortDeals(deals, sort);

        const pageSize = 25;
        totalPages = Math.max(1, Math.ceil(deals.length / pageSize));
        const start = (page - 1) * pageSize;
        hasMore = start + pageSize < deals.length;
        deals = deals.slice(start, start + pageSize);
      }
    } else {
      // Fallback for 1–2 char searches (e.g. "TV", "LG", "HP")
      const results = await Promise.allSettled(
        [1, 2, 3, 4].map((p) => fetchRfdPage(p, 30, categoryId, forumId))
      );
      const seen = new Set<number>();
      for (const r of results) {
        if (r.status === "fulfilled" && r.value.topics) {
          for (const rawTopic of r.value.topics) {
            if (!seen.has(rawTopic.topic_id)) {
              seen.add(rawTopic.topic_id);
              deals.push(normalizeTopic(rawTopic));
            }
          }
        }
      }
      if (hideSticky) {
        deals = deals.filter((d) => !d.isSticky);
      }
      deals = deals.filter((d) => {
        const haystack = `${d.title} ${d.dealer} ${d.categoryName} ${d.saleInfo} ${d.price}`.toLowerCase();
        return terms.every((t) => haystack.includes(t));
      });
      sortDeals(deals, sort);
      totalResults = deals.length;
      const pageSize = 25;
      totalPages = Math.max(1, Math.ceil(deals.length / pageSize));
      const start = (page - 1) * pageSize;
      hasMore = start + pageSize < deals.length;
      deals = deals.slice(start, start + pageSize);
    }
  } else if (sort === "newest") {
    const raw = await fetchRfdPage(page, 20, categoryId, forumId);
    deals = (raw.topics || []).map(normalizeTopic);
    if (hideSticky) {
      deals = deals.filter((d) => !d.isSticky);
    }
    hasMore = (raw.topics?.length || 0) >= 20;
    totalPages = null;
  } else {
    // Fetch multiple recent pages in parallel so Hot / Most Votes / Most Replies
    // have a rich pool of up to 90 recent deals to rank cleanly.
    const results = await Promise.allSettled(
      [1, 2, 3].map((p) => fetchRfdPage(p, 30, categoryId, forumId))
    );

    const seen = new Set<number>();
    for (const r of results) {
      if (r.status === "fulfilled" && r.value.topics) {
        for (const rawTopic of r.value.topics) {
          if (!seen.has(rawTopic.topic_id)) {
            seen.add(rawTopic.topic_id);
            deals.push(normalizeTopic(rawTopic));
          }
        }
      }
    }

    if (hideSticky) {
      deals = deals.filter((d) => !d.isSticky);
    }

    sortDeals(deals, sort);

    const pageSize = 25;
    totalPages = Math.max(1, Math.ceil(deals.length / pageSize));
    const start = (page - 1) * pageSize;
    hasMore = start + pageSize < deals.length;
    deals = deals.slice(start, start + pageSize);
  }

  return {
    deals,
    page,
    totalPages,
    totalResults,
    hasMore,
    sort,
    categoryId,
    forumId,
    query,
    fetchedAt: new Date().toISOString(),
  };
}

/**
 * Strips script/style/iframe/event handlers from RFD post HTML so it renders safely.
 */
function sanitizePostHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, "")
    .replace(/\son\w+="[^"]*"/gi, "")
    .replace(/\son\w+='[^']*'/gi, "")
    .replace(/javascript:/gi, "")
    .replace(/(src=["'])\/\/([^"']+["'])/gi, "$1https://$2")
    .replace(/(src=["'])\/([^/"'][^"']*["'])/gi, `$1${RFD_WEB_BASE}/$2`);
}

export async function getDealPosts(
  topicId: number,
  page = 1,
  options?: { includeTopic?: boolean }
): Promise<DealDetailResponse> {
  const safePage = Math.max(1, page);
  const [res, topic] = await Promise.all([
    fetch(`${RFD_API_BASE}/topics/${topicId}/posts?per_page=15&page=${safePage}`, {
      headers: REQUEST_HEADERS,
      next: { revalidate: 30 },
    }),
    options?.includeTopic ? fetchTopicDetail(topicId) : Promise.resolve(undefined),
  ]);

  if (!res.ok) {
    throw new Error(`RFD Posts API returned ${res.status}`);
  }

  const raw = (await res.json()) as RawRfdPostsResponse;

  // Build userId -> username lookup
  const userMap = new Map<number, string>();
  if (Array.isArray(raw.users)) {
    for (const u of raw.users) {
      if (u.user_id) {
        userMap.set(u.user_id, u.username || u.name || `User #${u.user_id}`);
      }
    }
  } else if (raw.users && typeof raw.users === "object") {
    for (const [key, u] of Object.entries(raw.users)) {
      const id = u.user_id || Number(key);
      if (id) {
        userMap.set(id, u.username || u.name || `User #${id}`);
      }
    }
  }

  const posts: DealPost[] = (raw.posts || []).map((p) => {
    const authorId = p.author_id || 0;
    const attachments: string[] = [];
    if (Array.isArray(p.attachments)) {
      for (const att of p.attachments) {
        if (att.dam_image_id) {
          const idStr = String(att.dam_image_id).padStart(9, "0");
          const p1 = idStr.slice(0, 3);
          const p2 = idStr.slice(3, 6);
          const p3 = idStr.slice(6, 9);
          attachments.push(
            `https://b.dam-img.rfdcontent.com/cms/${p1}/${p2}/${p3}/600x600_smart_fit.jpg`
          );
        }
      }
    }

    return {
      id: p.post_id,
      number: p.number ?? 1,
      authorId,
      authorName: userMap.get(authorId) || (authorId ? `User #${authorId}` : "RFD Member"),
      postTime: p.post_time || new Date().toISOString(),
      bodyHtml: sanitizePostHtml(p.body || ""),
      votesUp: p.votes?.total_up ?? 0,
      votesDown: p.votes?.total_down ?? 0,
      attachments,
    };
  });

  return {
    topicId,
    page: raw.pager?.page || safePage,
    totalPages: raw.pager?.total_pages || 1,
    posts,
    ...(topic !== undefined ? { topic } : {}),
  };
}
