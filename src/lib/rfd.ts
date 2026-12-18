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
  hasMore: boolean;
  sort: SortOption;
  categoryId: number;
  query: string;
  fetchedAt: string;
}

export interface DealDetailResponse {
  topicId: number;
  page: number;
  totalPages: number;
  posts: DealPost[];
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
  title?: string;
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
    dealer_name?: string;
    url?: string;
    price?: string;
    original_price?: string;
    sale_info?: string;
    savings?: string;
    expires_at?: string | null;
  } | null;
}

interface RawRfdTopicsResponse {
  pager?: {
    page?: number;
    per_page?: number;
    total_on_page?: number;
  };
  topics?: RawRfdTopic[];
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

function normalizeTopic(raw: RawRfdTopic): DealItem {
  const categoryId = raw.offer?.category_id ?? null;
  const webPath = raw.web_path || `/topics/${raw.topic_id}/`;

  return {
    id: raw.topic_id,
    title: decodeHtmlEntities(raw.title || "Untitled Deal"),
    dealer: decodeHtmlEntities(raw.offer?.dealer_name || ""),
    price: raw.offer?.price || "",
    originalPrice: raw.offer?.original_price || "",
    saleInfo: raw.offer?.sale_info || "",
    savings: raw.offer?.savings || "",
    categoryId,
    categoryName: categoryId ? CATEGORY_MAP.get(categoryId) || "Other" : "General",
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
  categoryId?: number
): Promise<RawRfdTopicsResponse> {
  const params = new URLSearchParams({
    forum_id: "9",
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

export async function getHotDeals(options: {
  page?: number;
  sort?: SortOption;
  categoryId?: number;
  query?: string;
  hideSticky?: boolean;
}): Promise<DealsResponse> {
  const page = Math.max(1, options.page || 1);
  const sort: SortOption = options.sort || "newest";
  const categoryId = options.categoryId || 0;
  const query = (options.query || "").trim();
  const hideSticky = options.hideSticky ?? true;

  const needsAggregation = sort !== "newest" || query.length > 0;
  let deals: DealItem[] = [];
  let hasMore = true;
  let totalPages: number | null = null;

  if (!needsAggregation) {
    const raw = await fetchRfdPage(page, 20, categoryId);
    deals = (raw.topics || []).map(normalizeTopic);
    if (hideSticky) {
      deals = deals.filter((d) => !d.isSticky);
    }
    hasMore = (raw.topics?.length || 0) >= 20;
    totalPages = null;
  } else {
    // Fetch multiple recent pages in parallel so Hot / Most Votes / Search
    // have a rich pool of up to 120 recent deals to rank or filter cleanly.
    const pagesToFetch = query.length > 0 ? [1, 2, 3, 4] : [1, 2, 3];
    const results = await Promise.allSettled(
      pagesToFetch.map((p) => fetchRfdPage(p, 30, categoryId))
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

    if (query.length > 0) {
      const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
      deals = deals.filter((d) => {
        const haystack = `${d.title} ${d.dealer} ${d.categoryName} ${d.saleInfo} ${d.price}`.toLowerCase();
        return terms.every((t) => haystack.includes(t));
      });
    }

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

    const pageSize = 25;
    totalPages = Math.max(1, Math.ceil(deals.length / pageSize));
    const start = (page - 1) * pageSize;
    const sliced = deals.slice(start, start + pageSize);
    hasMore = start + pageSize < deals.length;
    deals = sliced;
  }

  return {
    deals,
    page,
    totalPages,
    hasMore,
    sort,
    categoryId,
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
  page = 1
): Promise<DealDetailResponse> {
  const safePage = Math.max(1, page);
  const res = await fetch(
    `${RFD_API_BASE}/topics/${topicId}/posts?per_page=15&page=${safePage}`,
    {
      headers: REQUEST_HEADERS,
      next: { revalidate: 30 },
    }
  );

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
  };
}
