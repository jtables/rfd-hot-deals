"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { DealItem, DealsResponse, RFD_CATEGORIES, SortOption } from "@/lib/rfd";
import { DealCard } from "@/components/DealCard";
import { DealDetailView } from "@/components/DealDetailView";
import { CategorySheet } from "@/components/CategorySheet";
import { PaginationBar } from "@/components/PaginationBar";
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
} from "lucide-react";

const SORT_LABELS: Record<SortOption, string> = {
  newest: "Newest",
  hot: "Hot",
  votes: "Most Votes",
  replies: "Most Replies",
};

const READ_STORAGE_KEY = "rfd_read_deal_ids";
const THEME_STORAGE_KEY = "rfd_theme";
const FONT_SIZE_STORAGE_KEY = "rfd_font_size";

type FontSizeOption = "sm" | "md" | "lg" | "xl";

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

export default function HotDealsPage() {
  const [deals, setDeals] = useState<DealItem[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState<number | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const [sort, setSort] = useState<SortOption>("newest");
  const [categoryId, setCategoryId] = useState<number>(0);
  const [hideSticky, setHideSticky] = useState<boolean>(true);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedDeal, setSelectedDeal] = useState<DealItem | null>(null);
  const [lastViewedDeal, setLastViewedDeal] = useState<DealItem | null>(null);
  const [forwardDrag, setForwardDrag] = useState(0);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [readIds, setReadIds] = useState<Set<number>>(new Set());
  const [darkMode, setDarkMode] = useState<boolean>(false);
  const [fontSize, setFontSize] = useState<FontSizeOption>("md");

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const feedTouchRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    lastDx: number;
    startTime: number;
    locked: "none" | "horizontal" | "vertical";
  }>({
    active: false,
    startX: 0,
    startY: 0,
    lastDx: 0,
    startTime: 0,
    locked: "none",
  });

  // Initialize theme and read history from localStorage
  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
      const prefersDark =
        savedTheme === "dark" ||
        (!savedTheme &&
          window.matchMedia("(prefers-color-scheme: dark)").matches);
      setDarkMode(prefersDark);
      document.documentElement.classList.toggle("dark", prefersDark);

      const savedRead = localStorage.getItem(READ_STORAGE_KEY);
      if (savedRead) {
        const parsed = JSON.parse(savedRead) as number[];
        setReadIds(new Set(parsed));
      }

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

  // Focus search input when opened
  useEffect(() => {
    if (searchOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 50);
    }
  }, [searchOpen]);

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const fetchDeals = useCallback(
    async (targetPage: number, mode: "initial" | "refresh") => {
      if (mode === "initial") setLoading(true);
      if (mode === "refresh") setRefreshing(true);
      setError(null);

      try {
        const params = new URLSearchParams({
          page: String(targetPage),
          sort,
          category: String(categoryId),
          hideSticky: String(hideSticky),
        });
        if (debouncedQuery) {
          params.set("q", debouncedQuery);
        }

        const res = await fetch(`/api/deals?${params.toString()}`);
        if (!res.ok) {
          throw new Error(`Server returned ${res.status}`);
        }
        const data = (await res.json()) as DealsResponse;

        setDeals(data.deals);
        setPage(data.page);
        setTotalPages(data.totalPages);
        setHasMore(data.hasMore);
        window.scrollTo({ top: 0, behavior: "smooth" });
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load deals");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [sort, categoryId, hideSticky, debouncedQuery]
  );

  useEffect(() => {
    fetchDeals(1, "initial");
  }, [fetchDeals]);

  function handlePageChange(nextPage: number) {
    fetchDeals(nextPage, "initial");
  }

  function handleSelectDeal(deal: DealItem) {
    setSelectedDeal(deal);
    setLastViewedDeal(deal);
    setReadIds((prev) => {
      const next = new Set(prev);
      next.add(deal.id);
      try {
        const arr = Array.from(next).slice(-300);
        localStorage.setItem(READ_STORAGE_KEY, JSON.stringify(arr));
      } catch {
        // Ignore
      }
      return next;
    });
  }

  // Swipe left on the main feed to jump back forward into the last viewed thread
  function startFeedSwipe(clientX: number, clientY: number) {
    if (!lastViewedDeal || selectedDeal || drawerOpen || filterSheetOpen) return;
    feedTouchRef.current = {
      active: true,
      startX: clientX,
      startY: clientY,
      lastDx: 0,
      startTime: Date.now(),
      locked: "none",
    };
  }

  function moveFeedSwipe(clientX: number, clientY: number) {
    const state = feedTouchRef.current;
    if (!state.active || !lastViewedDeal || selectedDeal) return;
    const dx = clientX - state.startX;
    const dy = clientY - state.startY;

    if (state.locked === "none") {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (dx < 0 && Math.abs(dx) > Math.abs(dy) * 1.15) {
        state.locked = "horizontal";
      } else {
        state.locked = "vertical";
        return;
      }
    }

    if (state.locked === "horizontal") {
      const clamped = Math.min(120, Math.max(0, -dx));
      state.lastDx = clamped;
      setForwardDrag(clamped);
    }
  }

  function endFeedSwipe() {
    const state = feedTouchRef.current;
    if (!state.active) return;
    const wasHorizontal = state.locked === "horizontal";
    const finalDx = state.lastDx;
    const elapsed = Math.max(1, Date.now() - state.startTime);
    const velocity = finalDx / elapsed;

    state.active = false;
    state.locked = "none";
    state.lastDx = 0;
    setForwardDrag(0);

    if (
      wasHorizontal &&
      lastViewedDeal &&
      (finalDx > 60 || (velocity > 0.3 && finalDx > 25))
    ) {
      setSelectedDeal(lastViewedDeal);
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

  const activeCategoryName =
    RFD_CATEGORIES.find((c) => c.id === categoryId)?.name || "All Categories";
  const hasActiveFilter = categoryId !== 0 || sort !== "newest";

  return (
    <div className="min-h-screen flex flex-col bg-white dark:bg-[#141416]">
      {/* Classic single-row Red App Bar */}
      <header className="sticky top-0 z-30 safe-top bg-[#d32f2f] dark:bg-[#b71c1c] text-white shadow-md">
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
                placeholder="Search Hot Deals..."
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
            /* Standard classic header: Menu + Title on left, Search + Filter + Overflow on right */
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
                    Hot Deals
                  </h1>
                  {(categoryId !== 0 || sort !== "newest") && (
                    <p className="text-[11px] text-white/80 leading-tight truncate">
                      {sort !== "newest" ? SORT_LABELS[sort] : ""}
                      {sort !== "newest" && categoryId !== 0 ? " · " : ""}
                      {categoryId !== 0 ? activeCategoryName : ""}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center relative">
                <button
                  type="button"
                  onClick={() => fetchDeals(page, "refresh")}
                  className="p-2.5 rounded-full active:bg-white/15"
                  aria-label="Refresh deals"
                >
                  <RefreshCw
                    className={`w-5 h-5 ${refreshing ? "animate-spin" : ""}`}
                  />
                </button>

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

        {/* Top pagination bar right under the red header */}
        {!error && (
          <PaginationBar
            page={page}
            totalPages={totalPages}
            hasMore={hasMore}
            loading={loading}
            onPageChange={handlePageChange}
            position="top"
          />
        )}
      </header>

      {/* Active search/filter indicator bar (only shown when filtered) */}
      {(debouncedQuery || categoryId !== 0 || sort !== "newest") && (
        <div className="bg-zinc-50 dark:bg-[#1a1a1d] border-b border-zinc-200 dark:border-zinc-800">
          <div className="max-w-2xl mx-auto px-3 py-1.5 flex flex-wrap items-center gap-1.5">
            {sort !== "newest" && (
              <button
                type="button"
                onClick={() => setSort("newest")}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-zinc-200/80 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300"
              >
                Sort: {SORT_LABELS[sort]}
                <X className="w-3 h-3" />
              </button>
            )}
            {categoryId !== 0 && (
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
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Deals List */}
      <main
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
        {/* Subtle right-edge pill while swiping left to reopen last thread */}
        {forwardDrag > 16 && lastViewedDeal && (
          <div
            className="fixed right-3 top-1/2 -translate-y-1/2 z-40 pointer-events-none px-3 py-2 rounded-full bg-[#d32f2f] text-white text-xs font-semibold shadow-lg transition-opacity"
            style={{ opacity: Math.min(1, forwardDrag / 70) }}
          >
            Reopen thread →
          </div>
        )}
        {loading ? (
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
        ) : error ? (
          <div className="p-8 text-center">
            <p className="text-sm text-red-600 dark:text-red-400 mb-3">
              {error}
            </p>
            <button
              type="button"
              onClick={() => fetchDeals(1, "initial")}
              className="px-4 py-2 rounded-lg bg-[#d32f2f] text-white text-sm font-semibold"
            >
              Try Again
            </button>
          </div>
        ) : deals.length === 0 ? (
          <div className="p-10 text-center text-zinc-500 dark:text-zinc-400">
            <p className="text-sm font-medium mb-1">No matching deals found.</p>
            <p className="text-xs">
              Try clearing your search or switching back to All Categories.
            </p>
          </div>
        ) : (
          <div>
            {deals.map((deal) => (
              <DealCard
                key={deal.id}
                deal={deal}
                isRead={readIds.has(deal.id)}
                onSelect={handleSelectDeal}
              />
            ))}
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

              <div className="px-4 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                Sort Order
              </div>
              {(["newest", "hot", "votes", "replies"] as SortOption[]).map(
                (opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => {
                      setSort(opt);
                      setDrawerOpen(false);
                    }}
                    className={`w-full px-4 py-2.5 text-left text-sm flex items-center justify-between ${
                      sort === opt
                        ? "bg-red-50 dark:bg-red-950/30 text-[#d32f2f] dark:text-red-400 font-semibold"
                        : "text-zinc-800 dark:text-zinc-200 active:bg-zinc-100 dark:active:bg-zinc-800"
                    }`}
                  >
                    <span>{SORT_LABELS[opt]}</span>
                    {sort === opt && (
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
                    setCategoryId(cat.id);
                    setDrawerOpen(false);
                  }}
                  className={`w-full px-4 py-2.5 text-left text-sm flex items-center justify-between ${
                    categoryId === cat.id
                      ? "bg-red-50 dark:bg-red-950/30 text-[#d32f2f] dark:text-red-400 font-semibold"
                      : "text-zinc-800 dark:text-zinc-200 active:bg-zinc-100 dark:active:bg-zinc-800"
                  }`}
                >
                  <span className="truncate">{cat.name}</span>
                  {categoryId === cat.id && (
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
        onSelectSort={setSort}
        onSelectCategory={setCategoryId}
        onToggleHideSticky={setHideSticky}
        onClose={() => setFilterSheetOpen(false)}
      />

      {/* Deal Detail Slide-Over */}
      {selectedDeal && (
        <DealDetailView
          deal={selectedDeal}
          fontSize={fontSize}
          onCycleFontSize={() => {
            const order: FontSizeOption[] = ["sm", "md", "lg", "xl"];
            const next = order[(order.indexOf(fontSize) + 1) % order.length];
            changeFontSize(next);
          }}
          onClose={() => setSelectedDeal(null)}
        />
      )}
    </div>
  );
}
