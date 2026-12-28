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
  postUrl?: string;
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
  totalMatches?: number | null;
  fallbackToAll?: boolean;
  query?: string;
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

const WEB_SEARCH_HEADERS: HeadersInit = {
  Accept: "text/html,application/xhtml+xml",
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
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
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&middot;/g, "·")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const cp = parseInt(hex, 16);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : _;
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const cp = parseInt(dec, 10);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : _;
    });
}

const MONTH_INDEX: Record<string, number> = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
};

/**
 * Parses RFD web timestamps like "Dec 26th, 2026 6:13 pm" (Eastern Time) into ISO strings.
 */
function parseRfdWebDate(raw: string | undefined): string {
  if (!raw) return new Date().toISOString();
  const cleaned = raw.trim().replace(/\s+/g, " ");
  const m = cleaned.match(
    /^([A-Za-z]{3})\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\s+(\d{1,2}):(\d{2})\s*(am|pm)$/i
  );
  if (!m) {
    const parsed = Date.parse(cleaned.replace(/(\d+)(?:st|nd|rd|th)/i, "$1"));
    return Number.isFinite(parsed)
      ? new Date(parsed).toISOString()
      : new Date().toISOString();
  }

  const month = MONTH_INDEX[m[1].toLowerCase()];
  const day = Number(m[2]);
  const year = Number(m[3]);
  let hour = Number(m[4]);
  const minute = Number(m[5]);
  const ampm = m[6].toLowerCase();
  if (month === undefined) return new Date().toISOString();

  if (ampm === "pm" && hour < 12) hour += 12;
  if (ampm === "am" && hour === 12) hour = 0;

  // Approximate UTC then adjust using America/Toronto offset (GMT-5 / GMT-4)
  const approxUtc = new Date(Date.UTC(year, month, day, hour + 5, minute));
  let offsetHours = -5;
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Toronto",
      timeZoneName: "shortOffset",
    }).formatToParts(approxUtc);
    const tzName = parts.find((p) => p.type === "timeZoneName")?.value || "";
    const tzMatch = tzName.match(/GMT([+-]\d+)/i);
    if (tzMatch) {
      offsetHours = Number(tzMatch[1]);
    }
  } catch {
    // Fallback to EST (-5)
  }

  const utcMs = Date.UTC(year, month, day, hour - offsetHours, minute);
  return new Date(utcMs).toISOString();
}

function stripTags(html: string): string {
  return decodeHtmlEntities(
    html.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, "")
  )
    .replace(/\s+/g, " ")
    .trim();
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Strips straight/curly quotes and splits a user search query into clean matching tokens.
 */
function sanitizeSearchQuery(query: string): string {
  return query.replace(/[“”„‟"‘’']/g, " ").replace(/\s+/g, " ").trim();
}

interface QueryToken {
  clean: string;
  hadDollar: boolean;
}

function extractQueryTokenObjects(query: string): QueryToken[] {
  return sanitizeSearchQuery(query)
    .toLowerCase()
    .split(/\s+/)
    .map((raw) => {
      const hadDollar = raw.startsWith("$");
      const clean = raw.replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, "");
      return { clean, hadDollar };
    })
    .filter((t) => t.clean.length > 0);
}

function extractQueryTerms(query: string): string[] {
  return extractQueryTokenObjects(query).map((t) => t.clean);
}

function isShortOrNumericToken(token: string): boolean {
  return token.length <= 2 || /^\d+$/.test(token);
}

/**
 * Checks whether `plainText` contains every whitespace-separated term in `query`.
 * Uses alphanumeric boundary matching for short (<=2 char) or purely numeric tokens
 * (e.g. "17", "lg", "tv") and avoids matching prices like "$17" unless the user typed "$17".
 */
export function textMatchesAllTerms(plainText: string, query: string): boolean {
  const lower = plainText.toLowerCase();
  const tokens = extractQueryTokenObjects(query);
  if (tokens.length === 0) {
    const trimmed = query.trim().toLowerCase();
    return trimmed.length === 0 ? true : lower.includes(trimmed);
  }
  return tokens.every(({ clean, hadDollar }) => {
    if (/^\d+$/.test(clean)) {
      const prefix = hadDollar ? "(?:^|[^a-z0-9])" : "(?:^|[^a-z0-9$])";
      return new RegExp(`${prefix}${escapeRegExp(clean)}(?=$|[^a-z0-9])`, "i").test(lower);
    }
    if (clean.length <= 2) {
      return new RegExp(`(?:^|[^a-z0-9])${escapeRegExp(clean)}(?=$|[^a-z0-9])`, "i").test(lower);
    }
    return lower.includes(clean);
  });
}

function textMatchesPhrase(plainText: string, query: string): boolean {
  const normText = plainText.toLowerCase().replace(/\s+/g, " ");
  const normQuery = sanitizeSearchQuery(query).toLowerCase();
  if (!normQuery.includes(" ")) return false;
  return normText.includes(normQuery);
}

/**
 * Highlights query terms (especially <=2 char tokens like "17", "tv", "lg" that
 * RFD's search.php ignores) inside text segments of already-formatted HTML,
 * without touching HTML tags, anchor hrefs, or already-highlighted spans.
 */
function highlightQueryTermsInHtml(html: string, query: string): string {
  const terms = Array.from(new Set(extractQueryTerms(query))).sort(
    (a, b) => b.length - a.length
  );
  if (terms.length === 0) return html;

  // Split HTML into tags vs text; skip inside <a>...</a> and <span class="posthilit">...</span>
  const tokens = html.split(/(<[^>]+>)/g);
  let insideAnchor = 0;
  let insideHilit = 0;

  return tokens
    .map((part) => {
      if (part.startsWith("<")) {
        if (/^<a[\s>]/i.test(part)) insideAnchor++;
        else if (/^<\/a>/i.test(part)) insideAnchor = Math.max(0, insideAnchor - 1);
        else if (/^<span[^>]*posthilit/i.test(part)) insideHilit++;
        else if (/^<\/span>/i.test(part) && insideHilit > 0) insideHilit--;
        return part;
      }
      if (insideAnchor > 0 || insideHilit > 0 || !part) return part;

      let out = part;
      for (const term of terms) {
        if (!isShortOrNumericToken(term)) continue;
        const rx = new RegExp(
          `(?<![a-z0-9])(${escapeRegExp(term)})(?![a-z0-9])`,
          "gi"
        );
        out = out.replace(rx, '<span class="posthilit">$1</span>');
      }
      return out;
    })
    .join("");
}

function splitDealerPrefix(fullTitle: string): { dealer: string; title: string } {
  const m = fullTitle.match(/^\[([^\]]{1,50})\]\s+(.+)$/);
  if (m) {
    return { dealer: m[1].trim(), title: m[2].trim() };
  }
  return { dealer: "", title: fullTitle };
}

interface WebSearchTopicsResult {
  deals: DealItem[];
  totalResults: number;
  totalPages: number;
  perPage: number;
}

const WEB_TOPICS_PER_PAGE = 44;

/**
 * Queries RFD's native `search.php` with `terms=all` (true AND across all words,
 * including 2-character tokens like "17" in "iPhone 17 pro").
 * Unlike `/api/search/topics` (which always ORs words), this returns exact matches.
 */
async function fetchRfdWebSearchTopics(
  query: string,
  page: number,
  forumId = 9,
  searchField: "all" | "titleonly" = "all"
): Promise<WebSearchTopicsResult> {
  const safePage = Math.max(1, page);
  const start = (safePage - 1) * WEB_TOPICS_PER_PAGE;
  const cleanKeywords = sanitizeSearchQuery(query) || query.trim();
  const params = new URLSearchParams({
    keywords: cleanKeywords,
    terms: "all",
    sc: "0",
    sf: searchField,
    sr: "topics",
    sk: "t",
    sd: "d",
    start: String(start),
  });
  if (forumId > 0) {
    params.append("fid[]", String(forumId));
  }

  const res = await fetch(`${RFD_WEB_BASE}/search.php?${params.toString()}`, {
    headers: WEB_SEARCH_HEADERS,
    next: { revalidate: 180 },
  });

  if (!res.ok) {
    throw new Error(`RFD Search returned ${res.status}`);
  }

  const html = await res.text();
  const totalMatch = html.match(/Search found\s+([\d,]+)\s+match/i);
  const totalResults = totalMatch
    ? Number(totalMatch[1].replace(/,/g, "")) || 0
    : 0;

  const perPageMatch = html.match(/data-per-page=(\d+)/i);
  const perPage = perPageMatch
    ? Number(perPageMatch[1]) || WEB_TOPICS_PER_PAGE
    : WEB_TOPICS_PER_PAGE;

  const pageOfMatch = html.match(
    /Page\s*(?:<strong>)?(\d+)(?:<\/strong>)?\s*of\s*(?:<strong>)?(\d+)(?:<\/strong>)?/i
  );
  const totalPages = pageOfMatch
    ? Number(pageOfMatch[2]) || 1
    : totalResults > 0
    ? Math.ceil(totalResults / perPage)
    : 0;

  // Split by `<li class="row thread_item"` to parse each result card cleanly
  const chunks = html.split(/<li class="row thread_item"/i).slice(1);
  const deals: DealItem[] = [];
  const seen = new Set<number>();

  for (const chunk of chunks) {
    const idMatch = chunk.match(/data-thread-id=["']?(\d+)/i);
    if (!idMatch) continue;
    const id = Number(idMatch[1]);
    if (!id || seen.has(id)) continue;
    seen.add(id);

    const linkMatch = chunk.match(
      /<a\s+href=["']?([^"'\s>]+)["']?\s+class=["']?topic_title_link["']?[^>]*>([\s\S]*?)<\/a>/i
    );
    if (!linkMatch) continue;

    const rawHref = decodeHtmlEntities(linkMatch[1]);
    const fullTitle = stripTags(linkMatch[2]);
    if (!fullTitle) continue;

    const { dealer: prefixDealer, title } = splitDealerPrefix(fullTitle);
    const slugMatch = rawHref.match(/^\/?([^/?#]+)-\d+\/?$/);
    const dealer = prefixDealer || inferDealerFromSlug(title, slugMatch?.[1]);

    const scoreRaw = chunk
      .match(/<div class=["']?thread_score["']?[^>]*>([^<]*)<\/div>/i)?.[1]
      ?.trim();
    const score = scoreRaw ? Number(scoreRaw.replace(/\+/g, "")) || 0 : 0;

    const repliesRaw = chunk
      .match(/<li class=["']?replies["']?[^>]*>([\d,]+)<\/li>/i)?.[1]
      ?.replace(/,/g, "");
    const totalReplies = repliesRaw ? Number(repliesRaw) || 0 : 0;

    const viewsRaw = chunk
      .match(/<li class=["']?views["']?[^>]*>([\d,]+)<\/li>/i)?.[1]
      ?.replace(/,/g, "");
    const totalViews = viewsRaw ? Number(viewsRaw) || 0 : 0;

    const firstPostRaw = chunk.match(
      /<span class=["']?first_post_time["']?[^>]*>([^<]+)<\/span>/i
    )?.[1];
    const lastPostRaw = chunk.match(
      /<p class=["']?last_post_time["']?[^>]*>\s*([^<]+)/i
    )?.[1];

    const postTime = parseRfdWebDate(firstPostRaw);
    const lastPostTime = lastPostRaw ? parseRfdWebDate(lastPostRaw) : postTime;

    const normalizedPath = rawHref.startsWith("http")
      ? rawHref
      : `${RFD_WEB_BASE}/${rawHref.replace(/^\/+/, "")}`;

    deals.push({
      id,
      title,
      dealer,
      price: "",
      originalPrice: "",
      saleInfo: "",
      savings: "",
      categoryId: null,
      categoryName: "Hot Deal",
      score,
      votesUp: 0,
      votesDown: 0,
      totalReplies,
      totalViews,
      postTime,
      lastPostTime,
      image: null,
      coverImage: null,
      webUrl: normalizedPath,
      dealUrl: null,
      isSticky: false,
      expiresAt: null,
    });
  }

  return { deals, totalResults, totalPages, perPage };
}

const WEB_POSTS_PER_PAGE = 20;

/**
 * Linkifies plain-text URLs inside RFD `search.php` post summaries while preserving
 * `<span class="posthilit">...</span>` highlight tags.
 */
function formatSearchPostSummary(summaryHtml: string): string {
  // Keep only <span class=posthilit>...</span> tags and text
  const cleaned = summaryHtml
    .replace(/<span\s+class=["']?posthilit["']?[^>]*>/gi, "[[H_START]]")
    .replace(/<\/span>/gi, "[[H_END]]")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "");

  const escaped = decodeHtmlEntities(cleaned)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\n+/g, "<br />");

  // Linkify http(s) URLs that aren't broken by highlight markers
  const withLinks = escaped.replace(
    /(https?:\/\/[^\s<]+)/gi,
    (match) => {
      const cleanHref = match
        .replace(/\[\[H_START\]\]|\[\[H_END\]\]/g, "")
        .replace(/[.,;:!?)]+$/, "");
      const trailing = match.slice(
        match.length - (match.replace(/\[\[H_START\]\]|\[\[H_END\]\]/g, "").length - cleanHref.length)
      );
      const display = match.slice(0, match.length - trailing.length);
      return `<a href="${cleanHref}" target="_blank" rel="noopener noreferrer">${display}</a>${trailing}`;
    }
  );

  return withLinks
    .replace(/\[\[H_START\]\]/g, '<span class="posthilit">')
    .replace(/\[\[H_END\]\]/g, "</span>");
}

interface ForumPostSearchHit {
  topicId: number;
  dealer: string;
  title: string;
  webUrl: string;
  postTime: string;
  haystack: string;
}

/**
 * Fetches one page of forum-wide matching posts from RFD `search.php?sr=posts&ch=0`
 * so multi-word queries can be strictly verified against the actual post text
 * (eliminating false positives from RFD dropping <=2 char words like "17", "lg", "tv"
 * or matching words scattered across unrelated replies).
 */
async function fetchRfdWebSearchForumPosts(
  query: string,
  page: number,
  forumId = 9
): Promise<ForumPostSearchHit[]> {
  const safePage = Math.max(1, page);
  const start = (safePage - 1) * WEB_POSTS_PER_PAGE;
  const cleanKeywords = sanitizeSearchQuery(query) || query.trim();
  const params = new URLSearchParams({
    keywords: cleanKeywords,
    terms: "all",
    sc: "0",
    sf: "all",
    sr: "posts",
    ch: "0",
    sk: "t",
    sd: "d",
    start: String(start),
  });
  if (forumId > 0) {
    params.append("fid[]", String(forumId));
  }

  const res = await fetch(`${RFD_WEB_BASE}/search.php?${params.toString()}`, {
    headers: WEB_SEARCH_HEADERS,
    next: { revalidate: 180 },
  });
  if (!res.ok) return [];

  const html = await res.text();
  const chunks = html.split(/<li class="row post_item">/i).slice(1);
  const hits: ForumPostSearchHit[] = [];

  for (const rawChunk of chunks) {
    const endIdx = rawChunk.search(
      /<div class=pagination>|<div id=header_billboard_bottom>/i
    );
    const chunk = endIdx !== -1 ? rawChunk.slice(0, endIdx) : rawChunk;

    const subjectMatch = chunk.match(
      /<a\s+href=["']?([^"'\s>]+-(\d+)\/?#p(\d+))["']?\s+class=["']?post_subject_link["']?[^>]*>([\s\S]*?)<\/a>/i
    );
    if (!subjectMatch) continue;
    const topicId = Number(subjectMatch[2]) || 0;
    if (!topicId) continue;

    const rawHref = decodeHtmlEntities(subjectMatch[1]).replace(/#p\d+$/, "");
    const subjectText = stripTags(subjectMatch[4]);
    const isOpSubject = !/^(\[[^\]]{1,50}\]\s+)?re:\s*/i.test(subjectText);
    const cleanFullTitle = subjectText.replace(
      /^(\[[^\]]{1,50}\]\s+)?re:\s*/i,
      "$1"
    );
    const { dealer: prefixDealer, title } = splitDealerPrefix(cleanFullTitle);
    const slugMatch = rawHref.match(/^\/?([^/?#]+)-\d+\/?$/);
    const dealer = prefixDealer || inferDealerFromSlug(title, slugMatch?.[1]);

    const summaryMatch = chunk.match(
      /<p class=["']?post_summary["']?[^>]*>([\s\S]*?)<\/p>/i
    );
    const bodyText = summaryMatch ? stripTags(summaryMatch[1]) : "";
    const haystack = isOpSubject ? `${cleanFullTitle} ${bodyText}` : bodyText;

    const dateMatch = chunk.match(
      /<li class=["']?post_meta_small_post_date["']?[^>]*>([^<]+)<\/li>/i
    );
    const postTime = parseRfdWebDate(dateMatch?.[1]);

    const webUrl = rawHref.startsWith("http")
      ? rawHref
      : `${RFD_WEB_BASE}/${rawHref.replace(/^\/+/, "")}`;

    hits.push({
      topicId,
      dealer,
      title,
      webUrl,
      postTime,
      haystack,
    });
  }

  return hits;
}

/**
 * Verified deep search for multi-word queries (e.g. "iPhone 17", "iPhone 17 pro", "LG OLED",
 * "AirPods Pro"). Combines `sf=titleonly` topic results + `sr=posts` full-body results in
 * parallel and strictly verifies EVERY returned deal actually contains all query terms
 * (including <=2 char tokens like "17", "lg", "tv" that RFD's search index silently drops).
 */
async function searchVerifiedMultiWordDeals(
  query: string,
  forumId: number,
  hideSticky: boolean,
  sort: SortOption
): Promise<DealItem[]> {
  const [
    titleP1,
    titleP2,
    allTopicsP1,
    postsP1,
    postsP2,
    postsP3,
    postsP4,
  ] = await Promise.allSettled([
    fetchRfdWebSearchTopics(query, 1, forumId, "titleonly"),
    fetchRfdWebSearchTopics(query, 2, forumId, "titleonly"),
    fetchRfdWebSearchTopics(query, 1, forumId, "all"),
    fetchRfdWebSearchForumPosts(query, 1, forumId),
    fetchRfdWebSearchForumPosts(query, 2, forumId),
    fetchRfdWebSearchForumPosts(query, 3, forumId),
    fetchRfdWebSearchForumPosts(query, 4, forumId),
  ]);

  // Lookup table of full topic metadata (score, replies, views, postTime) from sr=topics
  const topicMetaMap = new Map<number, DealItem>();
  for (const r of [titleP1, titleP2, allTopicsP1]) {
    if (r.status === "fulfilled") {
      for (const d of r.value.deals) {
        if (!topicMetaMap.has(d.id)) {
          topicMetaMap.set(d.id, d);
        }
      }
    }
  }

  interface RankedDeal {
    deal: DealItem;
    tier: number; // 3 = exact phrase in title, 2 = all terms in title, 1 = exact phrase in post, 0 = all terms in post
    needsHydration: boolean;
  }

  const verified = new Map<number, RankedDeal>();

  // 1. Verified title matches (from sf=titleonly pages 1–2)
  for (const r of [titleP1, titleP2]) {
    if (r.status !== "fulfilled") continue;
    for (const d of r.value.deals) {
      if (hideSticky && d.isSticky) continue;
      const header = `${d.dealer} ${d.title}`;
      if (!textMatchesAllTerms(header, query)) continue;
      const tier = textMatchesPhrase(header, query) ? 3 : 2;
      const existing = verified.get(d.id);
      if (!existing || tier > existing.tier) {
        verified.set(d.id, { deal: d, tier, needsHydration: false });
      }
    }
  }

  // 2. Verified post matches (from sr=posts pages 1–4)
  for (const r of [postsP1, postsP2, postsP3, postsP4]) {
    if (r.status !== "fulfilled") continue;
    for (const hit of r.value) {
      if (!textMatchesAllTerms(hit.haystack, query)) continue;
      const tier = textMatchesPhrase(hit.haystack, query) ? 1 : 0;
      const existing = verified.get(hit.topicId);
      if (existing) {
        if (tier > existing.tier) existing.tier = tier;
        continue;
      }

      const meta = topicMetaMap.get(hit.topicId);
      if (meta) {
        if (hideSticky && meta.isSticky) continue;
        verified.set(hit.topicId, { deal: meta, tier, needsHydration: false });
      } else {
        verified.set(hit.topicId, {
          tier,
          needsHydration: true,
          deal: {
            id: hit.topicId,
            title: hit.title,
            dealer: hit.dealer,
            price: "",
            originalPrice: "",
            saleInfo: "",
            savings: "",
            categoryId: null,
            categoryName: "Hot Deal",
            score: 0,
            votesUp: 0,
            votesDown: 0,
            totalReplies: 0,
            totalViews: 0,
            postTime: hit.postTime,
            lastPostTime: hit.postTime,
            image: null,
            coverImage: null,
            webUrl: hit.webUrl,
            dealUrl: null,
            isSticky: false,
            expiresAt: null,
          },
        });
      }
    }
  }

  // Hydrate missing score/replies for the small handful of post-only topics not in page 1 meta
  const toHydrate = [...verified.values()]
    .filter((v) => v.needsHydration)
    .slice(0, 8);
  if (toHydrate.length > 0) {
    const hydrated = await Promise.allSettled(
      toHydrate.map((v) => fetchTopicDetail(v.deal.id))
    );
    hydrated.forEach((res, idx) => {
      if (res.status === "fulfilled" && res.value) {
        const entry = toHydrate[idx];
        entry.deal = {
          ...res.value,
          dealer: res.value.dealer || entry.deal.dealer,
        };
      }
    });
  }

  let list = [...verified.values()];
  if (hideSticky) {
    list = list.filter((v) => !v.deal.isSticky);
  }

  if (sort === "newest") {
    // Keep exact-phrase title matches first, then all-terms title matches,
    // then verified reply matches — newest first within each tier.
    list.sort((a, b) => {
      if (b.tier !== a.tier) return b.tier - a.tier;
      return (
        new Date(b.deal.postTime).getTime() - new Date(a.deal.postTime).getTime()
      );
    });
    return list.map((v) => v.deal);
  }

  const deals = list.map((v) => v.deal);
  sortDeals(deals, sort);
  return deals;
}

interface SearchPostCandidate {
  post: DealPost;
  subjectText: string;
  isOpSubject: boolean;
}

/**
 * Fetches one raw page of posts matching `query` inside `topicId` from RFD's `search.php`.
 */
async function fetchRfdThreadSearchPageRaw(
  topicId: number,
  query: string,
  page: number
): Promise<{
  candidates: SearchPostCandidate[];
  page: number;
  totalPages: number;
  totalMatches: number;
}> {
  const safePage = Math.max(1, page);
  const start = (safePage - 1) * WEB_POSTS_PER_PAGE;
  const cleanKeywords = sanitizeSearchQuery(query) || query.trim();
  const params = new URLSearchParams({
    keywords: cleanKeywords,
    terms: "all",
    t: String(topicId),
    sf: "all",
    sr: "posts",
    ch: "0",
    sk: "t",
    sd: "d",
    start: String(start),
  });

  const res = await fetch(`${RFD_WEB_BASE}/search.php?${params.toString()}`, {
    headers: WEB_SEARCH_HEADERS,
    next: { revalidate: 180 },
  });

  if (!res.ok) {
    throw new Error(`RFD Thread Search returned ${res.status}`);
  }

  const html = await res.text();
  const totalMatch = html.match(/Search found\s+([\d,]+)\s+match/i);
  const totalMatches = totalMatch
    ? Number(totalMatch[1].replace(/,/g, "")) || 0
    : 0;

  const pageOfMatch = html.match(
    /Page\s*(?:<strong>)?(\d+)(?:<\/strong>)?\s*of\s*(?:<strong>)?(\d+)(?:<\/strong>)?/i
  );
  const totalPages = pageOfMatch
    ? Math.max(1, Number(pageOfMatch[2]) || 1)
    : Math.max(1, Math.ceil(totalMatches / WEB_POSTS_PER_PAGE));

  const chunks = html.split(/<li class="row post_item">/i).slice(1);
  const candidates: SearchPostCandidate[] = [];
  const seen = new Set<number>();

  for (const rawChunk of chunks) {
    // Trim chunk at end of post item (before pagination or sidebar)
    const endIdx = rawChunk.search(/<div class=pagination>|<div id=header_billboard_bottom>/i);
    const chunk = endIdx !== -1 ? rawChunk.slice(0, endIdx) : rawChunk;

    const subjectMatch = chunk.match(
      /<a\s+href=["']?([^"'\s>]+#p(\d+))["']?\s+class=["']?post_subject_link["']?[^>]*>([\s\S]*?)<\/a>/i
    );
    const postId = subjectMatch ? Number(subjectMatch[2]) : 0;
    if (!postId || seen.has(postId)) continue;
    seen.add(postId);

    const rawHref = subjectMatch ? decodeHtmlEntities(subjectMatch[1]) : "";
    const subjectText = subjectMatch ? stripTags(subjectMatch[3]) : "";
    const subjectWithoutDealer = subjectText.replace(/^\[[^\]]{1,50}\]\s+/, "");
    const isOpSubject =
      subjectWithoutDealer.length > 0 && !/^re:\s*/i.test(subjectWithoutDealer);

    const postUrl = rawHref.startsWith("http")
      ? rawHref
      : rawHref
      ? `${RFD_WEB_BASE}/${rawHref.replace(/^\/+/, "")}`
      : undefined;

    const authorMatch = chunk.match(
      /class=["']?(?:username|username-coloured)["']?[^>]*>([^<]+)</i
    );
    const authorName = authorMatch
      ? decodeHtmlEntities(authorMatch[1].trim())
      : "RFD Member";

    const authorIdMatch = chunk.match(/mode=viewprofile(?:&amp;|&)u=(\d+)/i);
    const authorId = authorIdMatch ? Number(authorIdMatch[1]) || 0 : 0;

    const dateMatch = chunk.match(
      /<li class=["']?post_meta_small_post_date["']?[^>]*>([^<]+)<\/li>/i
    );
    const postTime = parseRfdWebDate(dateMatch?.[1]);

    const summaryMatch = chunk.match(
      /<p class=["']?post_summary["']?[^>]*>([\s\S]*?)<\/p>/i
    );
    const rawBodyHtml = summaryMatch
      ? formatSearchPostSummary(summaryMatch[1])
      : "";
    const bodyHtml = highlightQueryTermsInHtml(rawBodyHtml, query);

    candidates.push({
      subjectText,
      isOpSubject,
      post: {
        id: postId,
        number: isOpSubject ? 1 : 0,
        authorId,
        authorName,
        postTime,
        bodyHtml,
        votesUp: 0,
        votesDown: 0,
        attachments: [],
        postUrl,
      },
    });
  }

  return {
    candidates,
    page: safePage,
    totalPages,
    totalMatches,
  };
}

/**
 * Searches posts inside a specific thread via RFD's `search.php?t=<topicId>&sr=posts&terms=all&ch=0`.
 * Because RFD's search index silently drops <=2 char tokens (like "17", "lg", "tv"),
 * when a query includes any short/numeric token we fetch up to 3 candidate pages and
 * strictly filter so every returned post genuinely matches all terms, with exact-phrase matches first.
 */
async function fetchRfdThreadSearchPosts(
  topicId: number,
  query: string,
  page: number
): Promise<{
  posts: DealPost[];
  page: number;
  totalPages: number;
  totalMatches: number;
}> {
  const safePage = Math.max(1, page);
  const terms = extractQueryTerms(query);
  const needsStrictPostFilter = terms.some(isShortOrNumericToken);

  if (!needsStrictPostFilter) {
    const raw = await fetchRfdThreadSearchPageRaw(topicId, query, safePage);
    const posts = raw.candidates.map((c) => c.post);
    if (terms.length > 1 && posts.length > 1) {
      posts.sort((a, b) => {
        const aExact = textMatchesPhrase(stripTags(a.bodyHtml), query) ? 1 : 0;
        const bExact = textMatchesPhrase(stripTags(b.bodyHtml), query) ? 1 : 0;
        return bExact - aExact;
      });
    }
    return {
      posts,
      page: raw.page,
      totalPages: raw.totalPages,
      totalMatches: raw.totalMatches,
    };
  }

  // Fetch page 1 first; if there are more candidate pages, fetch pages 2–3 in parallel
  const first = await fetchRfdThreadSearchPageRaw(topicId, query, 1);
  const allCandidates: SearchPostCandidate[] = [...first.candidates];
  if (first.totalPages > 1) {
    const extraPages = first.totalPages >= 3 ? [2, 3] : [2];
    const extras = await Promise.allSettled(
      extraPages.map((p) => fetchRfdThreadSearchPageRaw(topicId, query, p))
    );
    const seen = new Set(allCandidates.map((c) => c.post.id));
    for (const r of extras) {
      if (r.status === "fulfilled") {
        for (const c of r.value.candidates) {
          if (!seen.has(c.post.id)) {
            seen.add(c.post.id);
            allCandidates.push(c);
          }
        }
      }
    }
  }

  const matched = allCandidates.filter((c) => {
    const bodyText = stripTags(c.post.bodyHtml);
    if (textMatchesAllTerms(bodyText, query)) return true;
    // For the Original Post (non-Re: subject), RFD authors often put the product name
    // only in the deal title and write "Great deal, link above" in the body.
    if (c.isOpSubject && textMatchesAllTerms(`${c.subjectText} ${bodyText}`, query)) {
      return true;
    }
    return false;
  });

  // Rank exact-phrase matches first, preserving newest-first order within each tier
  if (terms.length > 1 && matched.length > 1) {
    matched.sort((a, b) => {
      const aHaystack = a.isOpSubject
        ? `${a.subjectText} ${stripTags(a.post.bodyHtml)}`
        : stripTags(a.post.bodyHtml);
      const bHaystack = b.isOpSubject
        ? `${b.subjectText} ${stripTags(b.post.bodyHtml)}`
        : stripTags(b.post.bodyHtml);
      const aExact = textMatchesPhrase(aHaystack, query) ? 1 : 0;
      const bExact = textMatchesPhrase(bHaystack, query) ? 1 : 0;
      if (bExact !== aExact) return bExact - aExact;
      return (
        new Date(b.post.postTime).getTime() - new Date(a.post.postTime).getTime()
      );
    });
  }

  const pageSize = WEB_POSTS_PER_PAGE;
  const totalMatches = matched.length;
  const totalPages = Math.max(1, Math.ceil(totalMatches / pageSize));
  const start = (safePage - 1) * pageSize;

  return {
    posts: matched.slice(start, start + pageSize).map((c) => c.post),
    page: Math.min(safePage, totalPages),
    totalPages,
    totalMatches,
  };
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
    next: { revalidate: 60 },
  });

  if (!res.ok) {
    throw new Error(`RFD API returned ${res.status}`);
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

const MAX_WATCHLIST_KEYWORDS = 10;

async function getWatchlistDeals(options: {
  keywords: string[];
  page: number;
  sort: SortOption;
  forumId: number;
  hideSticky: boolean;
  query: string;
}): Promise<{
  deals: DealItem[];
  totalPages: number;
  totalResults: number;
  hasMore: boolean;
}> {
  const seenKw = new Set<string>();
  const keywords: string[] = [];
  for (const raw of options.keywords) {
    const trimmed = raw.trim();
    const norm = trimmed.toLowerCase();
    if (!trimmed || seenKw.has(norm)) continue;
    seenKw.add(norm);
    keywords.push(trimmed);
    if (keywords.length >= MAX_WATCHLIST_KEYWORDS) break;
  }

  if (keywords.length === 0) {
    return { deals: [], totalPages: 1, totalResults: 0, hasMore: false };
  }

  const searchableKeywords: string[] = [];
  let hasShortOnly = false;
  for (const kw of keywords) {
    const terms = extractQueryTerms(kw);
    if (terms.some((t) => t.length >= 3)) {
      searchableKeywords.push(kw);
    } else {
      hasShortOnly = true;
    }
  }

  const recentPages = hasShortOnly ? [1, 2, 3, 4] : [1, 2];

  const [recentResults, searchResults] = await Promise.all([
    Promise.allSettled(
      recentPages.map((p) => fetchRfdPage(p, 30, 0, options.forumId))
    ),
    Promise.allSettled(
      searchableKeywords.map((kw) =>
        fetchRfdWebSearchTopics(kw, 1, options.forumId, "titleonly")
      )
    ),
  ]);

  // Build map of recent API deals (richer metadata + catches brand-new posts before search index updates)
  const recentMetaMap = new Map<number, DealItem>();
  for (const r of recentResults) {
    if (r.status === "fulfilled" && r.value.topics) {
      for (const rawTopic of r.value.topics) {
        if (!recentMetaMap.has(rawTopic.topic_id)) {
          recentMetaMap.set(rawTopic.topic_id, normalizeTopic(rawTopic));
        }
      }
    }
  }

  const matchedMap = new Map<number, DealItem>();

  // 1. Check recent API deals against all keywords (handles short-only keywords and brand-new deals)
  for (const deal of recentMetaMap.values()) {
    if (options.hideSticky && deal.isSticky) continue;
    const haystack = `${deal.dealer} ${deal.title} ${deal.categoryName} ${deal.saleInfo} ${deal.price}`;
    if (keywords.some((kw) => textMatchesAllTerms(haystack, kw))) {
      matchedMap.set(deal.id, deal);
    }
  }

  // 2. Merge strictly verified title-search results for each searchable keyword
  const deepRetryKeywords: string[] = [];
  searchResults.forEach((res, idx) => {
    if (res.status !== "fulfilled") return;
    const kw = searchableKeywords[idx];
    let verifiedCount = 0;

    for (const d of res.value.deals) {
      if (options.hideSticky && d.isSticky) continue;
      const header = `${d.dealer} ${d.title}`;
      if (!textMatchesAllTerms(header, kw)) continue;
      verifiedCount++;

      const rich = recentMetaMap.get(d.id);
      if (rich) {
        if (!(options.hideSticky && rich.isSticky)) {
          matchedMap.set(rich.id, rich);
        }
      } else if (!matchedMap.has(d.id)) {
        matchedMap.set(d.id, d);
      }
    }

    // If a keyword contains a short/numeric token (e.g. "LG OLED", "iPhone 17") and page 1
    // yielded few verified matches despite more pages existing, check page 2 as well.
    if (
      verifiedCount < 5 &&
      res.value.totalPages > 1 &&
      extractQueryTerms(kw).some(isShortOrNumericToken) &&
      deepRetryKeywords.length < 3
    ) {
      deepRetryKeywords.push(kw);
    }
  });

  if (deepRetryKeywords.length > 0) {
    const page2Results = await Promise.allSettled(
      deepRetryKeywords.map((kw) =>
        fetchRfdWebSearchTopics(kw, 2, options.forumId, "titleonly")
      )
    );
    page2Results.forEach((res, idx) => {
      if (res.status !== "fulfilled") return;
      const kw = deepRetryKeywords[idx];
      for (const d of res.value.deals) {
        if (options.hideSticky && d.isSticky) continue;
        const header = `${d.dealer} ${d.title}`;
        if (!textMatchesAllTerms(header, kw)) continue;
        const rich = recentMetaMap.get(d.id);
        if (rich) {
          if (!(options.hideSticky && rich.isSticky)) {
            matchedMap.set(rich.id, rich);
          }
        } else if (!matchedMap.has(d.id)) {
          matchedMap.set(d.id, d);
        }
      }
    });
  }

  let allDeals = [...matchedMap.values()];

  if (options.query) {
    allDeals = allDeals.filter((d) =>
      textMatchesAllTerms(
        `${d.dealer} ${d.title} ${d.categoryName} ${d.saleInfo} ${d.price}`,
        options.query
      )
    );
  }

  sortDeals(allDeals, options.sort);

  const totalResults = allDeals.length;
  const pageSize = 25;
  const totalPages = Math.max(1, Math.ceil(totalResults / pageSize));
  const start = (options.page - 1) * pageSize;
  const hasMore = start + pageSize < totalResults;

  return {
    deals: allDeals.slice(start, start + pageSize),
    totalPages,
    totalResults,
    hasMore,
  };
}

export async function getHotDeals(options: {
  page?: number;
  sort?: SortOption;
  categoryId?: number;
  forumId?: number;
  query?: string;
  keywords?: string[];
  hideSticky?: boolean;
}): Promise<DealsResponse> {
  const page = Math.max(1, options.page || 1);
  const sort: SortOption = options.sort || "newest";
  const categoryId = options.categoryId || 0;
  const forumId = options.forumId && options.forumId > 0 ? options.forumId : 9;
  const query = (options.query || "").trim();
  const keywords = (options.keywords || []).map((k) => k.trim()).filter(Boolean);
  const hideSticky = options.hideSticky ?? true;

  let deals: DealItem[] = [];
  let hasMore = true;
  let totalPages: number | null = null;
  let totalResults: number | null = null;

  if (keywords.length > 0) {
    const watchlistRes = await getWatchlistDeals({
      keywords,
      page,
      sort,
      forumId,
      hideSticky,
      query,
    });
    deals = watchlistRes.deals;
    totalPages = watchlistRes.totalPages;
    totalResults = watchlistRes.totalResults;
    hasMore = watchlistRes.hasMore;
  } else if (query.length > 0) {
    // RFD's search engine ignores queries whose words are all < 3 chars (e.g. "TV", "LG").
    // Fall back to filtering recent pages only when no token has >= 3 characters.
    const terms = extractQueryTerms(query);
    const canUseServerSearch = terms.some((t) => t.length >= 3);

    if (canUseServerSearch) {
      if (terms.length >= 2) {
        // Multi-word queries (e.g. "iPhone 17", "iPhone 17 pro", "LG OLED", "AirPods Pro"):
        // RFD's sr=topics silently drops <=2 char words and matches words scattered across
        // different replies. Use verified title + post search so every returned deal is real.
        const verifiedDeals = await searchVerifiedMultiWordDeals(
          query,
          forumId,
          hideSticky,
          sort
        );
        totalResults = verifiedDeals.length;
        const pageSize = 25;
        totalPages = Math.max(1, Math.ceil(verifiedDeals.length / pageSize));
        const start = (page - 1) * pageSize;
        hasMore = start + pageSize < verifiedDeals.length;
        deals = verifiedDeals.slice(start, start + pageSize);
      } else if (sort === "newest") {
        const res = await fetchRfdWebSearchTopics(query, page, forumId, "all");
        deals = res.deals;
        if (hideSticky) {
          deals = deals.filter((d) => !d.isSticky);
        }
        totalResults = res.totalResults;
        totalPages = res.totalPages;
        hasMore = totalPages > 0 ? page < totalPages : false;
      } else {
        // RFD's search.php orders by latest activity; fetch up to 3 pages
        // (up to 132 matching threads) in parallel to rank by Hot / Votes / Replies.
        const results = await Promise.allSettled(
          [1, 2, 3].map((p) => fetchRfdWebSearchTopics(query, p, forumId, "all"))
        );

        const seen = new Set<number>();
        for (const r of results) {
          if (r.status === "fulfilled") {
            if (totalResults === null) {
              totalResults = r.value.totalResults;
            }
            for (const deal of r.value.deals) {
              if (!seen.has(deal.id)) {
                seen.add(deal.id);
                deals.push(deal);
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
  options?: { includeTopic?: boolean; query?: string }
): Promise<DealDetailResponse> {
  const safePage = Math.max(1, page);
  const cleanQuery = (options?.query || "").trim();

  if (cleanQuery.length > 0) {
    const terms = extractQueryTerms(cleanQuery);
    const canUseServerSearch = terms.some((t) => t.length >= 3);

    if (canUseServerSearch) {
      const [searchRes, topic] = await Promise.all([
        fetchRfdThreadSearchPosts(topicId, cleanQuery, safePage),
        options?.includeTopic ? fetchTopicDetail(topicId) : Promise.resolve(undefined),
      ]);

      // If no single post matched all terms (e.g. RFD dropped a short token like "17"
      // or terms were split across separate replies), fall back to showing the full
      // thread posts instead of a dead-end empty screen, flagged with `fallbackToAll`.
      if (searchRes.posts.length === 0) {
        const full = await getDealPosts(topicId, safePage, { includeTopic: false });
        return {
          ...full,
          totalMatches: 0,
          fallbackToAll: true,
          query: cleanQuery,
          ...(topic !== undefined ? { topic } : {}),
        };
      }

      return {
        topicId,
        page: searchRes.page,
        totalPages: searchRes.totalPages,
        totalMatches: searchRes.totalMatches,
        fallbackToAll: false,
        query: cleanQuery,
        posts: searchRes.posts,
        ...(topic !== undefined ? { topic } : {}),
      };
    }

    // For 1–2 char queries (e.g. "TV", "LG"), fetch page 1 posts and filter locally
    const base = await getDealPosts(topicId, safePage, {
      includeTopic: options?.includeTopic,
    });
    const filtered = base.posts.filter((p) =>
      textMatchesAllTerms(stripTags(p.bodyHtml), cleanQuery)
    );
    if (filtered.length === 0 && safePage === 1) {
      return {
        ...base,
        totalMatches: 0,
        fallbackToAll: true,
        query: cleanQuery,
      };
    }
    return {
      ...base,
      posts: filtered,
      totalMatches: filtered.length,
      fallbackToAll: false,
      query: cleanQuery,
    };
  }

  const [res, topic] = await Promise.all([
    fetch(`${RFD_API_BASE}/topics/${topicId}/posts?per_page=15&page=${safePage}`, {
      headers: REQUEST_HEADERS,
      next: { revalidate: 60 },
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
