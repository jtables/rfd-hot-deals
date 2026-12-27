"use client";

import { useEffect, useRef, useState } from "react";
import { DealItem, DealPost } from "@/lib/rfd";
import { formatRelativeTime } from "@/lib/format";
import {
  fetchPostsCached,
  getCachedPosts,
  prefetchPosts,
} from "@/lib/clientCache";
import { PaginationBar } from "@/components/PaginationBar";
import { ImageLightbox } from "@/components/ImageLightbox";
import {
  ChevronLeft,
  ExternalLink,
  ShoppingBag,
  ThumbsUp,
  ThumbsDown,
  Loader2,
  MessageSquare,
  Bookmark,
  Share2,
  Check,
  History,
  X,
  ZoomIn,
  Search,
} from "lucide-react";

interface DealDetailViewProps {
  deal: DealItem;
  fontSize?: "sm" | "md" | "lg" | "xl";
  onCycleFontSize?: () => void;
  isSaved?: boolean;
  onToggleSave?: (deal: DealItem) => void;
  initialResumePage?: number | null;
  initialSearchQuery?: string;
  onPageVisited?: (dealId: number, page: number, totalReplies: number) => void;
  onClose: () => void;
}

export function DealDetailView({
  deal,
  fontSize = "md",
  onCycleFontSize,
  isSaved = false,
  onToggleSave,
  initialResumePage = null,
  initialSearchQuery = "",
  onPageVisited,
  onClose,
}: DealDetailViewProps) {
  const trimmedInitialQuery = initialSearchQuery.trim();
  const [activeDeal, setActiveDeal] = useState<DealItem>(deal);
  const [posts, setPosts] = useState<DealPost[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalMatches, setTotalMatches] = useState<number | null>(null);
  const [fallbackToAll, setFallbackToAll] = useState<boolean>(false);
  const [threadSearchOpen, setThreadSearchOpen] = useState<boolean>(
    trimmedInitialQuery.length > 0
  );
  const [threadSearchInput, setThreadSearchInput] = useState<string>(
    trimmedInitialQuery
  );
  const [activeFilterQuery, setActiveFilterQuery] = useState<string>(
    trimmedInitialQuery
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dragX, setDragX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);
  const [copiedToast, setCopiedToast] = useState(false);
  const [dismissedResume, setDismissedResume] = useState(false);

  const scrollRef = useRef<HTMLElement | null>(null);
  const threadSearchInputRef = useRef<HTMLInputElement | null>(null);
  const onPageVisitedRef = useRef(onPageVisited);
  onPageVisitedRef.current = onPageVisited;

  const touchRef = useRef<{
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

  useEffect(() => {
    setActiveDeal(deal);
    setPage(1);
    setDismissedResume(false);
    setThreadSearchOpen(trimmedInitialQuery.length > 0);
    setThreadSearchInput(trimmedInitialQuery);
    setActiveFilterQuery(trimmedInitialQuery);
    setTotalMatches(null);
    setFallbackToAll(false);
  }, [deal.id, trimmedInitialQuery]);

  // Debounce edits typed into the in-thread filter input
  useEffect(() => {
    const next = threadSearchInput.trim();
    if (next === activeFilterQuery) return;
    const timer = setTimeout(() => {
      setPage(1);
      setActiveFilterQuery(next);
    }, 350);
    return () => clearTimeout(timer);
  }, [threadSearchInput, activeFilterQuery]);

  useEffect(() => {
    let cancelled = false;
    setError(null);

    // Search results omit full offer metadata (dealUrl, price, votes, coverImage);
    // hydrate the topic alongside page 1 posts in a single parallel round-trip.
    const needsTopicHydration =
      page === 1 &&
      !deal.dealUrl &&
      !deal.price &&
      !deal.coverImage &&
      deal.votesUp === 0 &&
      deal.votesDown === 0;

    const cached = getCachedPosts(deal.id, page, activeFilterQuery);
    if (cached && (!needsTopicHydration || cached.topic !== undefined)) {
      setPosts(cached.posts);
      setTotalMatches(
        typeof cached.totalMatches === "number" ? cached.totalMatches : null
      );
      setFallbackToAll(Boolean(cached.fallbackToAll));
      if (cached.topic) {
        setActiveDeal((prev) => ({
          ...prev,
          ...cached.topic,
          dealer: cached.topic?.dealer || prev.dealer,
        }));
      }
      const nextTotal = Math.max(1, cached.totalPages);
      setTotalPages(nextTotal);
      setLoading(false);
      scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
      if (!activeFilterQuery) {
        onPageVisitedRef.current?.(deal.id, page, deal.totalReplies);
      }
      if (page < nextTotal) {
        prefetchPosts(deal.id, page + 1, activeFilterQuery);
      }
      return;
    }

    setLoading(true);
    fetchPostsCached(deal.id, page, {
      includeTopic: needsTopicHydration,
      query: activeFilterQuery,
    })
      .then((data) => {
        if (cancelled) return;
        setPosts(data.posts);
        setTotalMatches(
          typeof data.totalMatches === "number" ? data.totalMatches : null
        );
        setFallbackToAll(Boolean(data.fallbackToAll));
        if (data.topic) {
          setActiveDeal((prev) => ({
            ...prev,
            ...data.topic,
            dealer: data.topic?.dealer || prev.dealer,
          }));
        }
        const nextTotal = Math.max(1, data.totalPages);
        setTotalPages(nextTotal);
        scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
        if (!activeFilterQuery) {
          onPageVisitedRef.current?.(deal.id, page, deal.totalReplies);
        }
        if (page < nextTotal) {
          prefetchPosts(deal.id, page + 1, activeFilterQuery);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load thread");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    deal.id,
    deal.totalReplies,
    deal.dealUrl,
    deal.price,
    deal.coverImage,
    deal.votesUp,
    deal.votesDown,
    page,
    activeFilterQuery,
  ]);

  async function handleShare() {
    const shareData = {
      title: deal.title,
      url: deal.webUrl,
    };

    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share(shareData);
        return;
      }
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;
    }

    try {
      await navigator.clipboard.writeText(deal.webUrl);
      setCopiedToast(true);
      setTimeout(() => setCopiedToast(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  }

  function handlePostBodyClick(e: React.MouseEvent<HTMLDivElement>) {
    const target = e.target as HTMLElement | null;
    if (target && target.tagName === "IMG") {
      const img = target as HTMLImageElement;
      const imgSrc = img.currentSrc || img.src;
      if (
        img.classList.contains("emoji") ||
        img.classList.contains("smilies") ||
        imgSrc.includes("twemoji") ||
        imgSrc.includes("/smilies/")
      ) {
        return;
      }
      if (imgSrc) {
        e.preventDefault();
        e.stopPropagation();
        setLightboxSrc(imgSrc);
      }
    }
  }

  function startSwipe(clientX: number, clientY: number) {
    if (lightboxSrc) return;
    touchRef.current = {
      active: true,
      startX: clientX,
      startY: clientY,
      lastDx: 0,
      startTime: Date.now(),
      locked: "none",
    };
  }

  function moveSwipe(clientX: number, clientY: number) {
    const state = touchRef.current;
    if (!state.active) return;
    const dx = clientX - state.startX;
    const dy = clientY - state.startY;

    if (state.locked === "none") {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (dx > 0 && Math.abs(dx) > Math.abs(dy) * 1.1) {
        state.locked = "horizontal";
        setIsDragging(true);
      } else {
        state.locked = "vertical";
        return;
      }
    }

    if (state.locked === "horizontal") {
      const clamped = Math.max(0, dx);
      state.lastDx = clamped;
      setDragX(clamped);
    }
  }

  function endSwipe() {
    const state = touchRef.current;
    if (!state.active) return;
    const wasHorizontal = state.locked === "horizontal";
    const finalDx = state.lastDx;
    const elapsed = Math.max(1, Date.now() - state.startTime);
    const velocity = finalDx / elapsed; // px per ms

    state.active = false;
    state.locked = "none";
    state.lastDx = 0;
    setIsDragging(false);

    if (!wasHorizontal) return;

    if (finalDx > 65 || (velocity > 0.3 && finalDx > 25)) {
      setIsClosing(true);
      setDragX(window.innerWidth);
      setTimeout(() => {
        onClose();
      }, 180);
    } else {
      setDragX(0);
    }
  }

  function handleTouchStart(e: React.TouchEvent) {
    if (e.touches.length !== 1) return;
    startSwipe(e.touches[0].clientX, e.touches[0].clientY);
  }

  function handleTouchMove(e: React.TouchEvent) {
    if (e.touches.length !== 1) return;
    moveSwipe(e.touches[0].clientX, e.touches[0].clientY);
  }

  function handleMouseDown(e: React.MouseEvent) {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    // Allow normal mouse text selection inside post bodies and interactive controls
    if (target?.closest(".rfd-post-body, a, button, input, h1")) return;
    startSwipe(e.clientX, e.clientY);
  }

  function handleMouseMove(e: React.MouseEvent) {
    if (!touchRef.current.active) return;
    moveSwipe(e.clientX, e.clientY);
  }

  const scoreLabel = activeDeal.score > 0 ? `+${activeDeal.score}` : String(activeDeal.score);
  const scoreBadgeClass =
    activeDeal.score > 0
      ? "bg-emerald-500/20 text-emerald-100"
      : activeDeal.score < 0
      ? "bg-black/30 text-red-200"
      : "bg-white/20 text-white";

  const backdropOpacity = Math.max(0, 0.35 * (1 - dragX / 360));
  const showResumeBanner =
    !activeFilterQuery &&
    !dismissedResume &&
    page === 1 &&
    initialResumePage !== null &&
    initialResumePage > 1 &&
    totalPages > 1;

  return (
    <div className="fixed inset-0 z-50 overflow-hidden">
      {/* Subtle dimmed backdrop visible as you swipe right */}
      <div
        className="absolute inset-0 bg-black pointer-events-none transition-opacity"
        style={{ opacity: dragX > 0 ? backdropOpacity : 0 }}
      />

      <div
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={endSwipe}
        onTouchCancel={endSwipe}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={endSwipe}
        onMouseLeave={endSwipe}
        style={{
          transform: `translateX(${dragX}px)`,
          transition: isDragging
            ? "none"
            : isClosing
            ? "transform 180ms cubic-bezier(0.32, 0.72, 0, 1)"
            : "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)",
        }}
        className={`relative h-full w-full bg-zinc-100 dark:bg-[#141416] flex flex-col overflow-hidden shadow-2xl touch-pan-y ${
          isDragging ? "select-none" : ""
        }`}
      >
        {/* iOS-style sticky navigation bar */}
        <header className="safe-top safe-x bg-[#d32f2f] dark:bg-[#b71c1c] text-white shadow-sm shrink-0">
          <div className="h-12 px-2 flex items-center justify-between gap-1.5 max-w-2xl mx-auto">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-0.5 px-2 py-1.5 rounded-lg active:bg-white/15 font-medium text-sm shrink-0"
            >
              <ChevronLeft className="w-5 h-5 -ml-1" />
              Deals
            </button>

            <span
              className={`px-2 py-0.5 rounded-full text-xs font-bold shrink-0 ${scoreBadgeClass}`}
            >
              {scoreLabel}
            </span>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  if (threadSearchOpen && !threadSearchInput.trim()) {
                    setThreadSearchOpen(false);
                  } else {
                    setThreadSearchOpen(true);
                    setTimeout(() => threadSearchInputRef.current?.focus(), 40);
                  }
                }}
                className={`p-1.5 rounded-lg active:bg-white/25 transition-colors ${
                  activeFilterQuery
                    ? "bg-amber-300/30 text-amber-100"
                    : "bg-white/15 text-white"
                }`}
                aria-label="Filter posts in thread"
                title="Filter posts in thread"
              >
                <Search className="w-4 h-4" />
              </button>

              {onToggleSave && (
                <button
                  type="button"
                  onClick={() => onToggleSave(activeDeal)}
                  className={`p-1.5 rounded-lg active:bg-white/25 transition-colors ${
                    isSaved ? "bg-white/25 text-amber-200" : "bg-white/15 text-white"
                  }`}
                  aria-label={isSaved ? "Remove from Saved" : "Save deal"}
                  title={isSaved ? "Saved" : "Save deal"}
                >
                  <Bookmark
                    className={`w-4 h-4 ${isSaved ? "fill-current" : ""}`}
                  />
                </button>
              )}

              <button
                type="button"
                onClick={handleShare}
                className="p-1.5 rounded-lg bg-white/15 active:bg-white/25 text-white"
                aria-label="Share deal"
                title="Share deal"
              >
                {copiedToast ? (
                  <Check className="w-4 h-4 text-emerald-200" />
                ) : (
                  <Share2 className="w-4 h-4" />
                )}
              </button>

              {onCycleFontSize && (
                <button
                  type="button"
                  onClick={onCycleFontSize}
                  className="px-2 py-1.5 rounded-lg bg-white/15 active:bg-white/25 text-xs font-semibold"
                  aria-label="Change font size"
                  title={`Font size: ${fontSize.toUpperCase()}`}
                >
                  Aa
                </button>
              )}

              <a
                href={deal.webUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-white/15 active:bg-white/25 text-xs font-semibold"
              >
                RFD
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </header>

        {/* Sticky in-thread search/filter bar (shown automatically when opened from search) */}
        {threadSearchOpen && (
          <div className="safe-x shrink-0 bg-amber-50 dark:bg-[#231f14] border-b border-amber-200/90 dark:border-amber-800/60">
            <div className="max-w-2xl mx-auto px-3 py-2 flex items-center gap-2">
              <Search className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
              <input
                ref={threadSearchInputRef}
                type="search"
                value={threadSearchInput}
                onChange={(e) => setThreadSearchInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    setPage(1);
                    setActiveFilterQuery(threadSearchInput.trim());
                    threadSearchInputRef.current?.blur();
                  }
                }}
                placeholder="Filter posts in this thread..."
                className="flex-1 min-w-0 bg-transparent text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none"
              />
              {activeFilterQuery && !loading && totalMatches !== null && (
                <span className="text-[11px] font-semibold tabular-nums text-amber-800 dark:text-amber-300 shrink-0">
                  {fallbackToAll
                    ? "0 exact · all posts"
                    : `${totalMatches.toLocaleString()} ${
                        totalMatches === 1 ? "match" : "matches"
                      }`}
                </span>
              )}
              {activeFilterQuery ? (
                <button
                  type="button"
                  onClick={() => {
                    setThreadSearchInput("");
                    setActiveFilterQuery("");
                    setPage(1);
                  }}
                  className="px-2 py-1 rounded-md bg-white dark:bg-zinc-800 border border-amber-200 dark:border-amber-700/60 text-zinc-800 dark:text-zinc-100 text-[11px] font-semibold shrink-0 active:opacity-80"
                >
                  Show all
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setThreadSearchOpen(false)}
                  className="p-1 rounded-full text-zinc-500 hover:text-zinc-700 dark:text-zinc-400"
                  aria-label="Close thread filter"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Top pagination bar for jumping to any reply page */}
        {(!activeFilterQuery || totalPages > 1) && (
          <PaginationBar
            page={page}
            totalPages={totalPages}
            hasMore={page < totalPages}
            loading={loading}
            onPageChange={(nextPage) => setPage(nextPage)}
            position="top"
          />
        )}

        {/* Scrollable thread content */}
        <main ref={scrollRef} className="flex-1 overflow-y-auto safe-bottom">
          <div className="max-w-2xl mx-auto pb-4">
            {/* Deal header summary */}
            <div className="bg-white dark:bg-[#1a1a1d] p-4 border-b border-zinc-200 dark:border-zinc-800">
              <div className="flex flex-wrap items-center gap-1.5 mb-2">
                {activeDeal.dealer && (
                  <span className="px-2 py-0.5 rounded text-xs font-semibold bg-red-600/10 text-[#d32f2f] dark:bg-red-500/15 dark:text-red-400">
                    {activeDeal.dealer}
                  </span>
                )}
                {(activeDeal.price || activeDeal.saleInfo) && (
                  <span className="px-2 py-0.5 rounded text-xs font-bold bg-emerald-600/10 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400">
                    {activeDeal.price || activeDeal.saleInfo}
                  </span>
                )}
                <span className="text-xs text-zinc-500 dark:text-zinc-400 ml-auto">
                  {activeDeal.categoryName}
                </span>
              </div>

              <h1 className="text-lg font-bold leading-snug text-zinc-900 dark:text-zinc-50">
                {activeDeal.title}
              </h1>

              <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs text-zinc-500 dark:text-zinc-400">
                <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                  <ThumbsUp className="w-3.5 h-3.5" />
                  {activeDeal.votesUp}
                </span>
                <span className="inline-flex items-center gap-1 text-red-600 dark:text-red-400 font-medium">
                  <ThumbsDown className="w-3.5 h-3.5" />
                  {activeDeal.votesDown}
                </span>
                <span className="inline-flex items-center gap-1">
                  <MessageSquare className="w-3.5 h-3.5" />
                  {activeDeal.totalReplies.toLocaleString()} replies
                </span>
                <span>Posted {formatRelativeTime(activeDeal.postTime)} ago</span>
              </div>

              {activeDeal.dealUrl && (
                <a
                  href={activeDeal.dealUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3.5 w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#d32f2f] active:bg-[#b71c1c] text-white font-semibold text-sm shadow-sm"
                >
                  <ShoppingBag className="w-4 h-4" />
                  Go to Deal
                </a>
              )}
            </div>

            {/* Resume reading banner */}
            {showResumeBanner && (
              <div className="mx-3 mt-2.5 px-3 py-2 rounded-xl bg-[#26a69a]/12 dark:bg-[#26a69a]/15 border border-[#26a69a]/25 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0 text-xs text-zinc-800 dark:text-zinc-100">
                  <History className="w-4 h-4 text-[#00796b] dark:text-[#4db6ac] shrink-0" />
                  <span className="truncate">
                    Last read on <strong>p.{Math.min(initialResumePage, totalPages)}</strong>
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setDismissedResume(true);
                      setPage(Math.min(initialResumePage, totalPages));
                    }}
                    className="px-2.5 py-1 rounded-lg bg-[#26a69a] text-white text-xs font-semibold active:opacity-85"
                  >
                    Resume
                  </button>
                  {totalPages > initialResumePage && (
                    <button
                      type="button"
                      onClick={() => {
                        setDismissedResume(true);
                        setPage(totalPages);
                      }}
                      className="px-2 py-1 rounded-lg bg-white/80 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs font-semibold"
                    >
                      Latest (p.{totalPages})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setDismissedResume(true)}
                    className="p-1 rounded-full text-zinc-500 hover:text-zinc-700 dark:text-zinc-400"
                    aria-label="Dismiss resume banner"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* Posts list */}
            {loading ? (
              <div className="py-16 flex flex-col items-center gap-2 text-zinc-500">
                <Loader2 className="w-6 h-6 animate-spin text-[#d32f2f]" />
                <span className="text-sm">Loading page {page}...</span>
              </div>
            ) : error ? (
              <div className="p-6 text-center">
                <p className="text-sm text-red-600 dark:text-red-400 mb-3">
                  Could not load posts ({error}).
                </p>
                <a
                  href={deal.webUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-sm font-medium"
                >
                  Open on RedFlagDeals
                  <ExternalLink className="w-4 h-4" />
                </a>
              </div>
            ) : activeFilterQuery && posts.length === 0 ? (
              <div className="p-8 text-center">
                <p className="text-sm font-medium text-zinc-700 dark:text-zinc-200 mb-1">
                  No single post matched all terms of &ldquo;{activeFilterQuery}&rdquo;.
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-4">
                  The search terms may be split across the deal title and different replies.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setThreadSearchInput("");
                    setActiveFilterQuery("");
                    setPage(1);
                  }}
                  className="px-4 py-2 rounded-lg bg-[#d32f2f] text-white text-xs font-semibold active:opacity-85"
                >
                  Show all posts
                </button>
              </div>
            ) : (
              <div className="divide-y divide-zinc-200 dark:divide-zinc-800 mt-2">
                {posts.map((post, idx) => {
                  const hasVotes = post.votesUp > 0 || post.votesDown > 0;
                  const netVotes = post.votesUp - post.votesDown;

                  return (
                    <article
                      key={post.id}
                      className="bg-white dark:bg-[#1a1a1d] px-4 py-3.5"
                    >
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-xs font-bold text-zinc-800 dark:text-zinc-200 truncate">
                            {post.authorName}
                          </span>
                          {page === 1 && idx === 0 && post.number === 1 && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-red-600/10 text-[#d32f2f] dark:text-red-400">
                              OP
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 text-[11px] text-zinc-500 dark:text-zinc-400 shrink-0">
                          {hasVotes && (
                            <span
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold tabular-nums ${
                                netVotes > 0
                                  ? "bg-emerald-600/10 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400"
                                  : netVotes < 0
                                  ? "bg-red-600/10 text-red-700 dark:bg-red-500/15 dark:text-red-400"
                                  : "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400"
                              }`}
                            >
                              {post.votesUp > 0 && (
                                <span className="inline-flex items-center gap-0.5">
                                  <ThumbsUp className="w-2.5 h-2.5" />
                                  {post.votesUp}
                                </span>
                              )}
                              {post.votesDown > 0 && (
                                <span className="inline-flex items-center gap-0.5">
                                  <ThumbsDown className="w-2.5 h-2.5" />
                                  {post.votesDown}
                                </span>
                              )}
                            </span>
                          )}
                          {post.number > 0 ? (
                            <span>#{post.number}</span>
                          ) : post.postUrl ? (
                            <a
                              href={post.postUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[#d32f2f] dark:text-red-400 hover:underline font-medium"
                            >
                              Post ↗
                            </a>
                          ) : null}
                          <span>•</span>
                          <span>{formatRelativeTime(post.postTime)}</span>
                        </div>
                      </div>

                      {/* Cover image on OP */}
                      {(!activeFilterQuery || fallbackToAll) &&
                        page === 1 &&
                        idx === 0 &&
                        post.number === 1 &&
                        activeDeal.coverImage && (
                          <button
                            type="button"
                            onClick={() => setLightboxSrc(activeDeal.coverImage)}
                            className="relative group block w-full mb-3 text-left cursor-zoom-in rounded-lg overflow-hidden"
                            aria-label="Zoom deal image"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={activeDeal.coverImage}
                              alt=""
                              className="w-full max-h-72 object-contain rounded-lg bg-zinc-100 dark:bg-zinc-800"
                            />
                            <span className="pointer-events-none absolute bottom-2 right-2 inline-flex items-center gap-1 px-2 py-1 rounded-full bg-black/60 text-white text-[11px] font-medium backdrop-blur-sm">
                              <ZoomIn className="w-3 h-3" />
                              Zoom
                            </span>
                          </button>
                        )}

                      <div
                        onClick={handlePostBodyClick}
                        className="rfd-post-body text-sm leading-relaxed text-zinc-800 dark:text-zinc-200 break-words"
                        dangerouslySetInnerHTML={{ __html: post.bodyHtml }}
                      />

                      {post.attachments.length > 0 &&
                        !(page === 1 && idx === 0) && (
                          <div className="mt-2.5 flex flex-wrap gap-2">
                            {post.attachments.map((url, i) => (
                              <button
                                key={i}
                                type="button"
                                onClick={() => setLightboxSrc(url)}
                                className="relative group cursor-zoom-in rounded-lg overflow-hidden"
                                aria-label="Zoom attachment image"
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={url}
                                  alt=""
                                  loading="lazy"
                                  className="max-h-48 rounded-lg border border-zinc-200 dark:border-zinc-800"
                                />
                                <span className="pointer-events-none absolute bottom-1.5 right-1.5 p-1 rounded-full bg-black/60 text-white backdrop-blur-sm">
                                  <ZoomIn className="w-3 h-3" />
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </main>

        {/* Share copied toast */}
        {copiedToast && (
          <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[60] px-3.5 py-2 rounded-full bg-zinc-900/90 dark:bg-zinc-100/95 text-white dark:text-zinc-900 text-xs font-semibold shadow-lg pointer-events-none">
            Link copied to clipboard
          </div>
        )}
      </div>

      {/* Full-screen image lightbox */}
      <ImageLightbox src={lightboxSrc} onClose={() => setLightboxSrc(null)} />
    </div>
  );
}
