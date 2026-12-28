"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DealItem, RFD_CATEGORIES, SortOption } from "@/lib/rfd";
import {
  FONT_SIZE_STORAGE_KEY,
  THEME_STORAGE_KEY,
  ThreadProgressMap,
  loadMinScore,
  loadReadIds,
  loadSavedDeals,
  loadShowThumbnails,
  loadThreadProgress,
  loadWatchKeywords,
  matchWatchKeyword,
  parseWatchKeywordInput,
  saveMinScore,
  saveReadIds,
  saveSavedDeals,
  saveShowThumbnails,
  saveThreadProgress,
  saveWatchKeywords,
} from "@/lib/storage";
import {
  DealsQueryParams,
  fetchDealsCached,
  getCachedDeals,
  invalidateDealsCache,
  prefetchDeals,
} from "@/lib/clientCache";
import { DealCard } from "@/components/DealCard";
import { DealDetailView } from "@/components/DealDetailView";
import { CategorySheet } from "@/components/CategorySheet";
import {
  Menu,
  Search,
  SlidersHorizontal,
  MoreVertical,
  ArrowLeft,
  X,
  RefreshCw,
  Moon,
  Sun,
  Check,
  Flame,
  Bookmark,
  Sparkles,
  Loader2,
  Plus,
} from "lucide-react";

const SORT_LABELS: Record<SortOption, string> = {
  newest: "Newest",
  hot: "Hot",
  votes: "Most Votes",
  replies: "Most Replies",
};

type FontSizeOption = "sm" | "md" | "lg" | "xl";
type FeedMode = "all" | "saved" | "watchlist";

const FONT_SIZE_PX: Record<FontSizeOption, number> = {
  sm: 14,
  md: 16,
  lg: 18,
  xl: 20,
};

const FONT_SIZE_LABELS: Array<{ id: FontSizeOption; label: string }> = [
  { id: "sm", label: "S" },
  { id: "md", label: "M" },
  { id: "lg", label: "L" },
  { id: "xl", label: "XL" },
];

const PULL_THRESHOLD_PX = 56;
const EMPTY_KEYWORDS: string[] = [];

export default function HotDealsPage() {
  const [deals, setDeals] = useState<DealItem[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [totalResults, setTotalResults] = useState<number | null>(null);
  const [sort, setSort] = useState<SortOption>("newest");
  const [categoryId, setCategoryId] = useState<number>(0);
  const [hideSticky, setHideSticky] = useState<boolean>(true);
  const [showThumbnails, setShowThumbnails] = useState<boolean>(false);
  const [minScore, setMinScore] = useState<number | null>(null);
  const [feedMode, setFeedMode] = useState<FeedMode>("all");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedDeal, setSelectedDeal] = useState<DealItem | null>(null);
  const [resumePageOnOpen, setResumePageOnOpen] = useState<number | null>(null);
  const [lastViewedDeal, setLastViewedDeal] = useState<DealItem | null>(null);
  const [forwardDrag, setForwardDrag] = useState(0);
  const [pullDistance, setPullDistance] = useState(0);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [readIds, setReadIds] = useState<Set<number>>(new Set());
  const [savedDeals, setSavedDeals] = useState<DealItem[]>([]);
  const [watchKeywords, setWatchKeywords] = useState<string[]>([]);
  const [threadProgress, setThreadProgress] = useState<ThreadProgressMap>({});
  const [darkMode, setDarkMode] = useState<boolean>(false);
  const [fontSize, setFontSize] = useState<FontSizeOption>("md");

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  const fetchRequestIdRef = useRef(0);
  const selectedDealRef = useRef<DealItem | null>(null);
  selectedDealRef.current = selectedDeal;
  const lastViewedDealRef = useRef<DealItem | null>(null);
  lastViewedDealRef.current = lastViewedDeal;

  const feedTouchRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    lastDx: number;
    lastPull: number;
    startTime: number;
    locked: "none" | "horizontal" | "vertical" | "pull";
  }>({
    active: false,
    startX: 0,
    startY: 0,
    lastDx: 0,
    lastPull: 0,
    startTime: 0,
    locked: "none",
  });

  // Initialize persisted preferences and user state from localStorage
  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
      const prefersDark =
        savedTheme === "dark" ||
        (!savedTheme &&
          window.matchMedia("(prefers-color-scheme: dark)").matches);
      setDarkMode(prefersDark);
      document.documentElement.classList.toggle("dark", prefersDark);

      setReadIds(loadReadIds());
      setSavedDeals(loadSavedDeals());
      setWatchKeywords(loadWatchKeywords());
      setThreadProgress(loadThreadProgress());
      setMinScore(loadMinScore());
      setShowThumbnails(loadShowThumbnails());

      const savedFont = localStorage.getItem(
        FONT_SIZE_STORAGE_KEY
      ) as FontSizeOption | null;
      if (savedFont && savedFont in FONT_SIZE_PX) {
        setFontSize(savedFont);
        document.documentElement.style.fontSize = `${FONT_SIZE_PX[savedFont]}px`;
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  // Prevent native viewport rubber-banding while pulling to refresh at scrollY === 0
  useEffect(() => {
    const el = mainRef.current;
    if (!el) return;

    function handleNativeTouchMove(e: TouchEvent) {
      const state = feedTouchRef.current;
      if (!state.active || e.touches.length !== 1) return;
      if (selectedDealRef.current) return;

      const dx = e.touches[0].clientX - state.startX;
      const dy = e.touches[0].clientY - state.startY;

      const isPullingDown =
        state.locked === "pull" ||
        (state.locked === "none" &&
          window.scrollY <= 0 &&
          dy > 4 &&
          Math.abs(dy) >= Math.abs(dx) &&
          feedMode !== "saved" &&
          !refreshing);

      if (isPullingDown && e.cancelable) {
        e.preventDefault();
      }
    }

    el.addEventListener("touchmove", handleNativeTouchMove, { passive: false });
    return () => el.removeEventListener("touchmove", handleNativeTouchMove);
  }, [feedMode, refreshing]);

  // Sync browser/iOS back navigation with open thread modal
  useEffect(() => {
    function handlePopState(e: PopStateEvent) {
      const stateDealId = (e.state as { dealId?: number } | null)?.dealId;
      if (!stateDealId && selectedDealRef.current) {
        setSelectedDeal(null);
      } else if (
        stateDealId &&
        !selectedDealRef.current &&
        lastViewedDealRef.current?.id === stateDealId
      ) {
        setSelectedDeal(lastViewedDealRef.current);
      }
    }

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  function changeFontSize(next: FontSizeOption) {
    setFontSize(next);
    document.documentElement.style.fontSize = `${FONT_SIZE_PX[next]}px`;
    try {
      localStorage.setItem(FONT_SIZE_STORAGE_KEY, next);
    } catch {
      // Ignore
    }
  }

  function toggleTheme() {
    setDarkMode((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle("dark", next);
      try {
        localStorage.setItem(THEME_STORAGE_KEY, next ? "dark" : "light");
      } catch {
        // Ignore
      }
      return next;
    });
  }

  function handleSelectMinScore(next: number | null) {
    setMinScore(next);
    saveMinScore(next);
  }

  function handleToggleShowThumbnails(next: boolean) {
    setShowThumbnails(next);
    saveShowThumbnails(next);
  }

  function handleToggleSaveDeal(deal: DealItem) {
    setSavedDeals((prev) => {
      const exists = prev.some((d) => d.id === deal.id);
      const next = exists
        ? prev.filter((d) => d.id !== deal.id)
        : [deal, ...prev];
      saveSavedDeals(next);
      return next;
    });
  }

  function handleAddWatchKeyword(raw: string) {
    const parsed = parseWatchKeywordInput(raw);
    if (parsed.length === 0) return;
    setWatchKeywords((prev) => {
      const existing = new Set(prev.map((k) => k.toLowerCase()));
      const additions: string[] = [];
      for (const kw of parsed) {
        const lower = kw.toLowerCase();
        if (!existing.has(lower)) {
          existing.add(lower);
          additions.push(kw);
        }
      }
      if (additions.length === 0) return prev;
      const next = [...prev, ...additions];
      saveWatchKeywords(next);
      return next;
    });
  }

  function handleRemoveWatchKeyword(kw: string) {
    setWatchKeywords((prev) => {
      const next = prev.filter((k) => k !== kw);
      saveWatchKeywords(next);
      return next;
    });
  }

  const handlePageVisited = useCallback(
    (dealId: number, visitedPage: number, totalReplies: number) => {
      setThreadProgress((prev) => {
        const existing = prev[dealId];
        if (
          existing &&
          existing.lastPage === visitedPage &&
          existing.lastReplies === totalReplies
        ) {
          return prev;
        }
        const next: ThreadProgressMap = {
          ...prev,
          [dealId]: {
            lastPage: visitedPage,
            lastReplies: totalReplies,
            visitedAt: Date.now(),
          },
        };
        saveThreadProgress(next);
        return next;
      });
    },
    []
  );

  // Focus search input when opened
  useEffect(() => {
    if (searchOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 50);
    }
  }, [searchOpen]);

  // Debounce search input (Enter still submits immediately)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 600);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const isWatchlistFeed = feedMode === "watchlist";
  const activeWatchKeywords = useMemo(
    () => (isWatchlistFeed ? watchKeywords : EMPTY_KEYWORDS),
    [isWatchlistFeed, watchKeywords]
  );

  const fetchDeals = useCallback(
    async (
      targetPage: number,
      mode: "initial" | "refresh" | "more",
      bypassCache = false
    ) => {
      if (isWatchlistFeed && activeWatchKeywords.length === 0) {
        fetchRequestIdRef.current++;
        setDeals([]);
        setPage(1);
        setHasMore(false);
        setTotalResults(0);
        setError(null);
        setLoading(false);
        setLoadingMore(false);
        setRefreshing(false);
        return;
      }

      const reqId =
        mode === "more"
          ? fetchRequestIdRef.current
          : ++fetchRequestIdRef.current;

      const queryParams: DealsQueryParams = {
        page: targetPage,
        sort,
        categoryId: isWatchlistFeed ? 0 : categoryId,
        hideSticky,
        query: debouncedQuery,
        keywords: isWatchlistFeed ? activeWatchKeywords : undefined,
      };

      const applyDeals = (
        incoming: DealItem[],
        nextPage: number,
        nextHasMore: boolean,
        nextTotalResults?: number | null
      ) => {
        if (mode === "more") {
          setDeals((prev) => {
            const seen = new Set(prev.map((d) => d.id));
            const unique = incoming.filter((d) => !seen.has(d.id));
            return [...prev, ...unique];
          });
        } else {
          setDeals(incoming);
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
        setPage(nextPage);
        setHasMore(nextHasMore);
        setTotalResults(
          typeof nextTotalResults === "number" ? nextTotalResults : null
        );
        if (
          nextHasMore &&
          !queryParams.query &&
          !queryParams.keywords?.length
        ) {
          prefetchDeals({ ...queryParams, page: nextPage + 1 });
        }
      };

      if (bypassCache) {
        invalidateDealsCache();
      } else {
        const cached = getCachedDeals(queryParams);
        if (cached) {
          applyDeals(
            cached.deals,
            cached.page,
            cached.hasMore,
            cached.totalResults
          );
          setError(null);
          setLoading(false);
          setLoadingMore(false);
          setRefreshing(false);
          return;
        }
      }

      if (mode === "initial") setLoading(true);
      if (mode === "refresh") setRefreshing(true);
      if (mode === "more") setLoadingMore(true);
      if (mode !== "more") setError(null);

      try {
        const data = await fetchDealsCached(queryParams, { bypassCache });
        if (reqId !== fetchRequestIdRef.current) return;
        applyDeals(data.deals, data.page, data.hasMore, data.totalResults);
      } catch (err) {
        if (reqId !== fetchRequestIdRef.current) return;
        if (mode !== "more") {
          setError(err instanceof Error ? err.message : "Failed to load deals");
        }
      } finally {
        if (reqId === fetchRequestIdRef.current) {
          setLoading(false);
          setLoadingMore(false);
          setRefreshing(false);
        }
      }
    },
    [
      sort,
      categoryId,
      hideSticky,
      debouncedQuery,
      isWatchlistFeed,
      activeWatchKeywords,
    ]
  );

  useEffect(() => {
    if (feedMode === "saved") return;
    fetchDeals(1, "initial");
  }, [fetchDeals, feedMode]);

  // Continuous infinite scroll for the main feed (threads remain paged)
  useEffect(() => {
    const sentinel = loadMoreRef.current;
    if (
      !sentinel ||
      feedMode === "saved" ||
      !hasMore ||
      loading ||
      loadingMore ||
      error
    ) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          fetchDeals(page + 1, "more");
        }
      },
      { rootMargin: "400px" }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [feedMode, hasMore, loading, loadingMore, error, page, fetchDeals]);

  function handleSelectDeal(deal: DealItem) {
    const prevProgress = threadProgress[deal.id];
    setResumePageOnOpen(prevProgress?.lastPage ?? null);
    setSelectedDeal(deal);
    setLastViewedDeal(deal);

    try {
      const currentState = window.history.state as { dealId?: number } | null;
      if (currentState?.dealId !== deal.id) {
        const url = new URL(window.location.href);
        url.searchParams.set("deal", String(deal.id));
        window.history.pushState({ dealId: deal.id }, "", url.toString());
      }
    } catch {
      // Ignore history API errors
    }

    setReadIds((prev) => {
      const next = new Set(prev);
      next.add(deal.id);
      saveReadIds(next);
      return next;
    });
  }

  function handleCloseDeal() {
    try {
      const currentState = window.history.state as { dealId?: number } | null;
      if (currentState?.dealId) {
        window.history.back();
        return;
      }
    } catch {
      // Fallback to direct close
    }
    setSelectedDeal(null);
  }

  // Swipe left on feed to reopen last thread, or pull down at top to refresh
  function startFeedSwipe(clientX: number, clientY: number) {
    if (selectedDeal || drawerOpen || filterSheetOpen) return;
    feedTouchRef.current = {
      active: true,
      startX: clientX,
      startY: clientY,
      lastDx: 0,
      lastPull: 0,
      startTime: Date.now(),
      locked: "none",
    };
  }

  function moveFeedSwipe(clientX: number, clientY: number) {
    const state = feedTouchRef.current;
    if (!state.active || selectedDeal) return;
    const dx = clientX - state.startX;
    const dy = clientY - state.startY;

    if (state.locked === "none") {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (lastViewedDeal && dx < 0 && Math.abs(dx) > Math.abs(dy) * 1.15) {
        state.locked = "horizontal";
      } else if (
        dy > 0 &&
        Math.abs(dy) > Math.abs(dx) * 1.15 &&
        window.scrollY <= 0 &&
        feedMode !== "saved" &&
        !refreshing
      ) {
        state.locked = "pull";
      } else {
        state.locked = "vertical";
        return;
      }
    }

    if (state.locked === "horizontal") {
      const clamped = Math.min(120, Math.max(0, -dx));
      state.lastDx = clamped;
      setForwardDrag(clamped);
    } else if (state.locked === "pull") {
      if (window.scrollY > 0) {
        state.locked = "vertical";
        state.lastPull = 0;
        setPullDistance(0);
        return;
      }
      const clamped = Math.min(88, Math.max(0, dy * 0.52));
      state.lastPull = clamped;
      setPullDistance(clamped);
    }
  }

  function endFeedSwipe() {
    const state = feedTouchRef.current;
    if (!state.active) return;
    const wasHorizontal = state.locked === "horizontal";
    const wasPull = state.locked === "pull";
    const finalDx = state.lastDx;
    const finalPull = state.lastPull;
    const elapsed = Math.max(1, Date.now() - state.startTime);
    const velocity = finalDx / elapsed;

    state.active = false;
    state.locked = "none";
    state.lastDx = 0;
    state.lastPull = 0;
    setForwardDrag(0);
    setPullDistance(0);

    if (
      wasHorizontal &&
      lastViewedDeal &&
      (finalDx > 60 || (velocity > 0.3 && finalDx > 25))
    ) {
      handleSelectDeal(lastViewedDeal);
    } else if (wasPull && finalPull >= PULL_THRESHOLD_PX) {
      fetchDeals(1, "refresh", true);
    }
  }

  function handleFeedTouchStart(e: React.TouchEvent) {
    if (e.touches.length !== 1) return;
    startFeedSwipe(e.touches[0].clientX, e.touches[0].clientY);
  }

  function handleFeedTouchMove(e: React.TouchEvent) {
    if (e.touches.length !== 1) return;
    moveFeedSwipe(e.touches[0].clientX, e.touches[0].clientY);
  }

  function handleFeedMouseDown(e: React.MouseEvent) {
    if (e.button !== 0) return;
    startFeedSwipe(e.clientX, e.clientY);
  }

  function handleFeedMouseMove(e: React.MouseEvent) {
    if (!feedTouchRef.current.active) return;
    moveFeedSwipe(e.clientX, e.clientY);
  }

  function closeSearch() {
    setSearchOpen(false);
    setSearchInput("");
  }

  const savedIds = useMemo(
    () => new Set(savedDeals.map((d) => d.id)),
    [savedDeals]
  );

  const watchlistMatchCount = useMemo(() => {
    if (watchKeywords.length === 0) return 0;
    return deals.filter((d) => matchWatchKeyword(d, watchKeywords) !== null)
      .length;
  }, [deals, watchKeywords]);

  const displayedDeals = useMemo(() => {
    let list = feedMode === "saved" ? savedDeals : deals;

    if (feedMode === "saved" && debouncedQuery) {
      const terms = debouncedQuery.toLowerCase().split(/\s+/).filter(Boolean);
      list = list.filter((d) => {
        const haystack = `${d.title} ${d.dealer} ${d.categoryName} ${d.saleInfo} ${d.price}`.toLowerCase();
        return terms.every((t) => haystack.includes(t));
      });
    }

    if (feedMode === "watchlist") {
      list = list.filter((d) => matchWatchKeyword(d, watchKeywords) !== null);
    }

    if (minScore !== null) {
      list = list.filter((d) => d.score >= minScore);
    }

    return list;
  }, [feedMode, savedDeals, deals, debouncedQuery, watchKeywords, minScore]);

  const activeCategoryName =
    RFD_CATEGORIES.find((c) => c.id === categoryId)?.name || "All Categories";
  const hasActiveFilter =
    categoryId !== 0 ||
    sort !== "newest" ||
    minScore !== null ||
    watchKeywords.length > 0;

  const headerTitle =
    feedMode === "saved"
      ? "Saved Deals"
      : feedMode === "watchlist"
      ? "Watchlist"
      : "Hot Deals";

  const showActiveFilterBar =
    feedMode !== "all" ||
    debouncedQuery.length > 0 ||
    categoryId !== 0 ||
    sort !== "newest" ||
    minScore !== null;

  return (
    <div className="min-h-screen flex flex-col bg-white dark:bg-[#141416]">
      {/* Classic single-row Red App Bar */}
      <header className="sticky top-0 z-30 safe-top safe-x bg-[#d32f2f] dark:bg-[#b71c1c] text-white shadow-md">
        <div className="max-w-2xl mx-auto h-14 px-2 flex items-center justify-between gap-1">
          {searchOpen ? (
            /* Expandable inline search mode */
            <div className="flex-1 flex items-center gap-1">
              <button
                type="button"
                onClick={closeSearch}
                className="p-2.5 rounded-full active:bg-white/15"
                aria-label="Close search"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <input
                ref={searchInputRef}
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    setDebouncedQuery(searchInput.trim());
                    searchInputRef.current?.blur();
                  }
                }}
                placeholder="Search all Hot Deals..."
                className="flex-1 bg-transparent text-white placeholder:text-white/70 text-base focus:outline-none"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => setSearchInput("")}
                  className="p-2.5 rounded-full active:bg-white/15"
                  aria-label="Clear search"
                >
                  <X className="w-5 h-5" />
                </button>
              )}
            </div>
          ) : (
            /* Standard classic header: Menu + Title on left, Refresh + Search + Filter + Overflow on right */
            <>
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => setDrawerOpen(true)}
                  className="p-2.5 rounded-full active:bg-white/15"
                  aria-label="Open menu"
                >
                  <Menu className="w-5 h-5" />
                </button>
                <div className="min-w-0">
                  <h1 className="text-[19px] font-medium tracking-tight leading-tight truncate">
                    {headerTitle}
                  </h1>
                  {((categoryId !== 0 &&
                    feedMode === "all" &&
                    !debouncedQuery) ||
                    sort !== "newest") &&
                    feedMode !== "saved" && (
                      <p className="text-[11px] text-white/80 leading-tight truncate">
                        {sort !== "newest" ? SORT_LABELS[sort] : ""}
                        {sort !== "newest" &&
                        categoryId !== 0 &&
                        feedMode === "all" &&
                        !debouncedQuery
                          ? " · "
                          : ""}
                        {categoryId !== 0 &&
                        feedMode === "all" &&
                        !debouncedQuery
                          ? activeCategoryName
                          : ""}
                      </p>
                    )}
                </div>
              </div>

              <div className="flex items-center relative">
                {feedMode !== "saved" && (
                  <button
                    type="button"
                    onClick={() => fetchDeals(1, "refresh", true)}
                    className="p-2.5 rounded-full active:bg-white/15"
                    aria-label="Refresh deals"
                  >
                    <RefreshCw
                      className={`w-5 h-5 ${refreshing ? "animate-spin" : ""}`}
                    />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setSearchOpen(true)}
                  className="p-2.5 rounded-full active:bg-white/15"
                  aria-label="Search deals"
                >
                  <Search className="w-5 h-5" />
                </button>

                <button
                  type="button"
                  onClick={() => setFilterSheetOpen(true)}
                  className="relative p-2.5 rounded-full active:bg-white/15"
                  aria-label="Sort and filter"
                >
                  <SlidersHorizontal className="w-5 h-5" />
                  {hasActiveFilter && (
                    <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-[#4db6ac]" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setMenuOpen((v) => !v)}
                  className="p-2.5 rounded-full active:bg-white/15"
                  aria-label="More options"
                >
                  <MoreVertical className="w-5 h-5" />
                </button>

                {/* Overflow dropdown menu */}
                {menuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setMenuOpen(false)}
                    />
                    <div className="absolute right-1 top-12 z-50 w-52 rounded-lg bg-white dark:bg-[#222226] text-zinc-800 dark:text-zinc-100 shadow-xl border border-zinc-200/80 dark:border-zinc-700/80 py-1 overflow-hidden">
                      <button
                        type="button"
                        onClick={() => {
                          toggleTheme();
                          setMenuOpen(false);
                        }}
                        className="w-full px-4 py-2.5 text-left text-sm flex items-center gap-3 active:bg-zinc-100 dark:active:bg-zinc-800"
                      >
                        {darkMode ? (
                          <Sun className="w-4 h-4 text-amber-400" />
                        ) : (
                          <Moon className="w-4 h-4 text-zinc-500" />
                        )}
                        {darkMode ? "Light Mode" : "Dark Mode"}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setHideSticky((v) => !v);
                          setMenuOpen(false);
                        }}
                        className="w-full px-4 py-2.5 text-left text-sm flex items-center justify-between active:bg-zinc-100 dark:active:bg-zinc-800"
                      >
                        <span>Hide Sticky</span>
                        {hideSticky && (
                          <Check className="w-4 h-4 text-[#26a69a]" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          handleToggleShowThumbnails(!showThumbnails);
                          setMenuOpen(false);
                        }}
                        className="w-full px-4 py-2.5 text-left text-sm flex items-center justify-between active:bg-zinc-100 dark:active:bg-zinc-800"
                      >
                        <span>Show Thumbnails</span>
                        {showThumbnails && (
                          <Check className="w-4 h-4 text-[#26a69a]" />
                        )}
                      </button>

                      <div className="border-t border-zinc-200/80 dark:border-zinc-700/80 px-4 py-2.5">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 mb-2">
                          Font Size
                        </p>
                        <div className="grid grid-cols-4 gap-1">
                          {FONT_SIZE_LABELS.map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => changeFontSize(opt.id)}
                              className={`py-1.5 rounded text-xs font-semibold transition-colors ${
                                fontSize === opt.id
                                  ? "bg-[#d32f2f] text-white"
                                  : "bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300"
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </>
          )}
        </div>

        {/* Thin loading bar when refreshing */}
        {refreshing && (
          <div className="h-0.5 w-full bg-white/25 overflow-hidden">
            <div className="h-full w-1/3 bg-white animate-pulse" />
          </div>
        )}
      </header>

      {/* Active search/filter indicator bar (only shown when filtered) */}
      {showActiveFilterBar && (
        <div className="bg-zinc-50 dark:bg-[#1a1a1d] border-b border-zinc-200 dark:border-zinc-800">
          <div className="max-w-2xl mx-auto px-3 py-1.5 flex flex-wrap items-center gap-1.5">
            {feedMode !== "all" && (
              <button
                type="button"
                onClick={() => setFeedMode("all")}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-amber-500/15 text-amber-700 dark:text-amber-300"
              >
                {feedMode === "saved" ? "Saved Deals" : "Watchlist"}
                {feedMode === "watchlist" &&
                  watchKeywords.length > 0 &&
                  totalResults !== null &&
                  !loading && (
                    <span className="opacity-75 tabular-nums">
                      · {totalResults.toLocaleString()}{" "}
                      {totalResults === 1 ? "match" : "matches"}
                    </span>
                  )}
                <X className="w-3 h-3" />
              </button>
            )}
            {feedMode === "watchlist" &&
              watchKeywords.map((kw) => (
                <button
                  key={kw}
                  type="button"
                  onClick={() => handleRemoveWatchKeyword(kw)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20"
                  aria-label={`Remove keyword ${kw}`}
                >
                  <Sparkles className="w-2.5 h-2.5" />
                  {kw}
                  <X className="w-3 h-3" />
                </button>
              ))}
            {feedMode === "watchlist" && (
              <button
                type="button"
                onClick={() => setFilterSheetOpen(true)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-zinc-200/80 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300"
              >
                <Plus className="w-3 h-3" />
                Keywords
              </button>
            )}
            {minScore !== null && (
              <button
                type="button"
                onClick={() => handleSelectMinScore(null)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-emerald-600/15 text-emerald-700 dark:text-emerald-400"
              >
                Score ≥ {minScore > 0 ? `+${minScore}` : minScore}
                <X className="w-3 h-3" />
              </button>
            )}
            {sort !== "newest" && feedMode !== "saved" && (
              <button
                type="button"
                onClick={() => setSort("newest")}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-zinc-200/80 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300"
              >
                Sort: {SORT_LABELS[sort]}
                <X className="w-3 h-3" />
              </button>
            )}
            {categoryId !== 0 && feedMode === "all" && !debouncedQuery && (
              <button
                type="button"
                onClick={() => setCategoryId(0)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-red-600/10 text-[#d32f2f] dark:text-red-400"
              >
                {activeCategoryName}
                <X className="w-3 h-3" />
              </button>
            )}
            {debouncedQuery && (
              <button
                type="button"
                onClick={() => setSearchInput("")}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-[#26a69a]/15 text-[#00796b] dark:text-[#4db6ac]"
              >
                &ldquo;{debouncedQuery}&rdquo;
                {feedMode !== "saved" && totalResults !== null && !loading && (
                  <span className="opacity-75 tabular-nums">
                    · {totalResults.toLocaleString()}{" "}
                    {totalResults === 1 ? "result" : "results"}
                  </span>
                )}
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Deals List */}
      <main
        ref={mainRef}
        onTouchStart={handleFeedTouchStart}
        onTouchMove={handleFeedTouchMove}
        onTouchEnd={endFeedSwipe}
        onTouchCancel={endFeedSwipe}
        onMouseDown={handleFeedMouseDown}
        onMouseMove={handleFeedMouseMove}
        onMouseUp={endFeedSwipe}
        onMouseLeave={endFeedSwipe}
        className="flex-1 max-w-2xl w-full mx-auto safe-bottom relative touch-pan-y select-none"
      >
        {/* Floating Android-style circular pull-to-refresh spinner */}
        {pullDistance > 6 && (
          <div
            className="fixed left-1/2 -translate-x-1/2 z-20 pointer-events-none"
            style={{
              top: "calc(env(safe-area-inset-top, 0px) + 56px)",
              transform: `translate(-50%, ${Math.min(64, pullDistance) - 12}px)`,
              opacity: Math.min(1, pullDistance / 36),
            }}
          >
            <div className="w-9 h-9 rounded-full bg-white dark:bg-[#242429] shadow-lg border border-zinc-200/80 dark:border-zinc-700/80 flex items-center justify-center">
              <RefreshCw
                className={`w-4 h-4 transition-colors ${
                  pullDistance >= PULL_THRESHOLD_PX
                    ? "text-[#d32f2f]"
                    : "text-zinc-500 dark:text-zinc-400"
                }`}
                style={{
                  transform: `rotate(${Math.round((pullDistance / PULL_THRESHOLD_PX) * 240)}deg)`,
                }}
              />
            </div>
          </div>
        )}

        {/* Subtle right-edge pill while swiping left to reopen last thread */}
        {forwardDrag > 16 && lastViewedDeal && (
          <div
            className="fixed right-3 top-1/2 -translate-y-1/2 z-40 pointer-events-none px-3 py-2 rounded-full bg-[#d32f2f] text-white text-xs font-semibold shadow-lg transition-opacity"
            style={{ opacity: Math.min(1, forwardDrag / 70) }}
          >
            Reopen thread →
          </div>
        )}

        {loading && feedMode !== "saved" ? (
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {Array.from({ length: 10 }).map((_, i) => (
              <div key={i} className="pl-7 pr-4 py-3 animate-pulse space-y-2">
                <div className="flex justify-between">
                  <div className="h-3.5 w-28 bg-zinc-200 dark:bg-zinc-800 rounded" />
                  <div className="h-3 w-8 bg-zinc-200 dark:bg-zinc-800 rounded" />
                </div>
                <div className="h-4 w-full bg-zinc-200 dark:bg-zinc-800 rounded" />
                <div className="h-4 w-3/4 bg-zinc-200 dark:bg-zinc-800 rounded" />
                <div className="flex gap-2 pt-0.5">
                  <div className="h-4 w-10 bg-zinc-200 dark:bg-zinc-800 rounded" />
                  <div className="h-4 w-20 bg-zinc-200 dark:bg-zinc-800 rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : error && feedMode !== "saved" ? (
          <div className="p-8 text-center">
            <p className="text-sm text-red-600 dark:text-red-400 mb-3">
              {error}
            </p>
            <button
              type="button"
              onClick={() => fetchDeals(1, "initial", true)}
              className="px-4 py-2 rounded-lg bg-[#d32f2f] text-white text-sm font-semibold"
            >
              Try Again
            </button>
          </div>
        ) : displayedDeals.length === 0 ? (
          <div className="p-10 text-center text-zinc-500 dark:text-zinc-400">
            {feedMode === "saved" ? (
              <>
                <p className="text-sm font-medium mb-1">No saved deals yet.</p>
                <p className="text-xs mb-4">
                  Tap the bookmark icon on any deal to save it for later.
                </p>
                <button
                  type="button"
                  onClick={() => setFeedMode("all")}
                  className="px-4 py-2 rounded-lg bg-[#d32f2f] text-white text-xs font-semibold"
                >
                  Browse Hot Deals
                </button>
              </>
            ) : feedMode === "watchlist" && watchKeywords.length === 0 ? (
              <>
                <p className="text-sm font-medium mb-1">
                  Your watchlist is empty.
                </p>
                <p className="text-xs mb-4">
                  Add keywords like Costco, OLED, or Aeroplan to highlight
                  matching deals automatically.
                </p>
                <button
                  type="button"
                  onClick={() => setFilterSheetOpen(true)}
                  className="px-4 py-2 rounded-lg bg-[#d32f2f] text-white text-xs font-semibold"
                >
                  Add Watch Keywords
                </button>
              </>
            ) : feedMode === "watchlist" ? (
              <>
                <p className="text-sm font-medium mb-1">
                  No deals matched your watchlist keywords.
                </p>
                <p className="text-xs mb-4">
                  Try broader keywords, lowering the minimum score, or checking
                  back as new deals are posted.
                </p>
                <div className="flex items-center justify-center gap-2">
                  {hasMore && (
                    <button
                      type="button"
                      onClick={() => fetchDeals(page + 1, "more")}
                      disabled={loadingMore}
                      className="px-4 py-2 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs font-semibold"
                    >
                      {loadingMore ? "Loading..." : "Load more deals"}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setFilterSheetOpen(true)}
                    className="px-4 py-2 rounded-lg bg-[#d32f2f] text-white text-xs font-semibold"
                  >
                    Edit Keywords
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="text-sm font-medium mb-1">
                  No matching deals found.
                </p>
                <p className="text-xs mb-4">
                  Try clearing your search, lowering the minimum score, or
                  switching back to All Categories.
                </p>
                {hasMore && (
                  <button
                    type="button"
                    onClick={() => fetchDeals(page + 1, "more")}
                    disabled={loadingMore}
                    className="px-4 py-2 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs font-semibold"
                  >
                    {loadingMore ? "Loading..." : "Load more deals"}
                  </button>
                )}
              </>
            )}
          </div>
        ) : (
          <div>
            {displayedDeals.map((deal) => {
              const progress = threadProgress[deal.id];
              const isRead = readIds.has(deal.id);
              const newRepliesCount =
                isRead && progress && deal.totalReplies > progress.lastReplies
                  ? deal.totalReplies - progress.lastReplies
                  : 0;
              const matchedKw = matchWatchKeyword(deal, watchKeywords);

              return (
                <DealCard
                  key={deal.id}
                  deal={deal}
                  isRead={isRead}
                  isSaved={savedIds.has(deal.id)}
                  showThumbnails={showThumbnails}
                  newRepliesCount={newRepliesCount}
                  matchedKeyword={matchedKw}
                  onSelect={handleSelectDeal}
                  onToggleSave={handleToggleSaveDeal}
                />
              );
            })}

            {/* Infinite scroll sentinel & status footer */}
            {feedMode !== "saved" && (
              <div
                ref={loadMoreRef}
                className="py-5 flex items-center justify-center text-xs text-zinc-400 dark:text-zinc-500"
              >
                {loadingMore ? (
                  <span className="inline-flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-[#d32f2f]" />
                    Loading more deals...
                  </span>
                ) : hasMore ? (
                  <button
                    type="button"
                    onClick={() => fetchDeals(page + 1, "more")}
                    className="px-4 py-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 font-medium active:opacity-80"
                  >
                    Load more deals
                  </button>
                ) : (
                  <span>You&apos;ve reached the end</span>
                )}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Left Slide-Out Navigation Drawer (classic hamburger menu) */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[82vw] bg-white dark:bg-[#1a1a1d] h-full shadow-2xl flex flex-col overflow-hidden">
            {/* Drawer Header */}
            <div className="safe-top bg-[#d32f2f] dark:bg-[#b71c1c] text-white px-4 pt-5 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-white/15 flex items-center justify-center">
                  <Flame className="w-5 h-5 text-white" />
                </div>
                <div>
                  <p className="font-semibold text-base leading-tight">
                    RFD Hot Deals
                  </p>
                  <p className="text-xs text-white/80">Forums Reader</p>
                </div>
              </div>
            </div>

            {/* Drawer Body */}
            <div className="flex-1 overflow-y-auto py-2">
              <div className="px-4 py-2 border-b border-zinc-200 dark:border-zinc-800 mb-1">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 mb-2">
                  Font Size
                </p>
                <div className="grid grid-cols-4 gap-1.5">
                  {FONT_SIZE_LABELS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => changeFontSize(opt.id)}
                      className={`py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                        fontSize === opt.id
                          ? "bg-[#d32f2f] text-white"
                          : "bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Feed Views: All / Saved / Watchlist */}
              <div className="px-4 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                Views
              </div>
              <button
                type="button"
                onClick={() => {
                  setFeedMode("all");
                  setDrawerOpen(false);
                }}
                className={`w-full px-4 py-2.5 text-left text-sm flex items-center justify-between ${
                  feedMode === "all"
                    ? "bg-red-50 dark:bg-red-950/30 text-[#d32f2f] dark:text-red-400 font-semibold"
                    : "text-zinc-800 dark:text-zinc-200 active:bg-zinc-100 dark:active:bg-zinc-800"
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <Flame className="w-4 h-4" />
                  All Hot Deals
                </span>
                {feedMode === "all" && (
                  <Check className="w-4 h-4 text-[#d32f2f]" />
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setFeedMode("saved");
                  setDrawerOpen(false);
                }}
                className={`w-full px-4 py-2.5 text-left text-sm flex items-center justify-between ${
                  feedMode === "saved"
                    ? "bg-red-50 dark:bg-red-950/30 text-[#d32f2f] dark:text-red-400 font-semibold"
                    : "text-zinc-800 dark:text-zinc-200 active:bg-zinc-100 dark:active:bg-zinc-800"
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <Bookmark className="w-4 h-4" />
                  Saved Deals
                </span>
                {savedDeals.length > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-xs font-semibold tabular-nums bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                    {savedDeals.length}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setFeedMode("watchlist");
                  setDrawerOpen(false);
                }}
                className={`w-full px-4 py-2.5 text-left text-sm flex items-center justify-between ${
                  feedMode === "watchlist"
                    ? "bg-red-50 dark:bg-red-950/30 text-[#d32f2f] dark:text-red-400 font-semibold"
                    : "text-zinc-800 dark:text-zinc-200 active:bg-zinc-100 dark:active:bg-zinc-800"
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <Sparkles className="w-4 h-4 text-amber-500" />
                  Watchlist
                </span>
                {watchKeywords.length > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-xs font-semibold tabular-nums bg-amber-500/15 text-amber-700 dark:text-amber-300">
                    {feedMode === "watchlist" && totalResults !== null
                      ? totalResults
                      : watchlistMatchCount > 0
                      ? watchlistMatchCount
                      : `${watchKeywords.length} kw`}
                  </span>
                )}
              </button>

              <div className="my-2 border-t border-zinc-200 dark:border-zinc-800" />

              <div className="px-4 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                Sort Order
              </div>
              {(["newest", "hot", "votes", "replies"] as SortOption[]).map(
                (opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => {
                      if (feedMode === "saved") setFeedMode("all");
                      setSort(opt);
                      setDrawerOpen(false);
                    }}
                    className={`w-full px-4 py-2.5 text-left text-sm flex items-center justify-between ${
                      sort === opt && feedMode !== "saved"
                        ? "bg-red-50 dark:bg-red-950/30 text-[#d32f2f] dark:text-red-400 font-semibold"
                        : "text-zinc-800 dark:text-zinc-200 active:bg-zinc-100 dark:active:bg-zinc-800"
                    }`}
                  >
                    <span>{SORT_LABELS[opt]}</span>
                    {sort === opt && feedMode !== "saved" && (
                      <Check className="w-4 h-4 text-[#d32f2f]" />
                    )}
                  </button>
                )
              )}

              <div className="my-2 border-t border-zinc-200 dark:border-zinc-800" />

              <div className="px-4 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                Categories
              </div>
              {RFD_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setFeedMode("all");
                    setCategoryId(cat.id);
                    setDrawerOpen(false);
                  }}
                  className={`w-full px-4 py-2.5 text-left text-sm flex items-center justify-between ${
                    categoryId === cat.id && feedMode !== "saved"
                      ? "bg-red-50 dark:bg-red-950/30 text-[#d32f2f] dark:text-red-400 font-semibold"
                      : "text-zinc-800 dark:text-zinc-200 active:bg-zinc-100 dark:active:bg-zinc-800"
                  }`}
                >
                  <span className="truncate">{cat.name}</span>
                  {categoryId === cat.id && feedMode !== "saved" && (
                    <Check className="w-4 h-4 text-[#d32f2f] shrink-0" />
                  )}
                </button>
              ))}
            </div>

            {/* Drawer Footer: Theme Toggle */}
            <div className="safe-bottom border-t border-zinc-200 dark:border-zinc-800 p-3">
              <button
                type="button"
                onClick={toggleTheme}
                className="w-full px-3 py-2.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-sm font-medium text-zinc-800 dark:text-zinc-200 flex items-center justify-between"
              >
                <span className="flex items-center gap-2.5">
                  {darkMode ? (
                    <Sun className="w-4 h-4 text-amber-400" />
                  ) : (
                    <Moon className="w-4 h-4 text-zinc-600" />
                  )}
                  {darkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
                </span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Sort & Category Filter Bottom Sheet */}
      <CategorySheet
        open={filterSheetOpen}
        sort={sort}
        selectedCategoryId={categoryId}
        hideSticky={hideSticky}
        showThumbnails={showThumbnails}
        minScore={minScore}
        watchKeywords={watchKeywords}
        isWatchlistMode={feedMode === "watchlist"}
        onSelectSort={setSort}
        onSelectCategory={(id) => {
          setFeedMode("all");
          setCategoryId(id);
        }}
        onToggleHideSticky={setHideSticky}
        onToggleShowThumbnails={handleToggleShowThumbnails}
        onSelectMinScore={handleSelectMinScore}
        onAddWatchKeyword={handleAddWatchKeyword}
        onRemoveWatchKeyword={handleRemoveWatchKeyword}
        onViewWatchlist={() => setFeedMode("watchlist")}
        onClose={() => setFilterSheetOpen(false)}
      />

      {/* Deal Detail Slide-Over */}
      {selectedDeal && (
        <DealDetailView
          deal={selectedDeal}
          fontSize={fontSize}
          isSaved={savedIds.has(selectedDeal.id)}
          onToggleSave={handleToggleSaveDeal}
          initialResumePage={resumePageOnOpen}
          initialSearchQuery={searchInput.trim() || debouncedQuery}
          onPageVisited={handlePageVisited}
          onCycleFontSize={() => {
            const order: FontSizeOption[] = ["sm", "md", "lg", "xl"];
            const next = order[(order.indexOf(fontSize) + 1) % order.length];
            changeFontSize(next);
          }}
          onClose={handleCloseDeal}
        />
      )}
    </div>
  );
}
