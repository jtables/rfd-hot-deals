"use client";

import { useEffect, useRef, useState } from "react";
import { DealDetailResponse, DealItem, DealPost } from "@/lib/rfd";
import { formatRelativeTime } from "@/lib/format";
import { PaginationBar } from "@/components/PaginationBar";
import {
  ChevronLeft,
  ExternalLink,
  ShoppingBag,
  ThumbsUp,
  ThumbsDown,
  Loader2,
  MessageSquare,
} from "lucide-react";

interface DealDetailViewProps {
  deal: DealItem;
  fontSize?: "sm" | "md" | "lg" | "xl";
  onCycleFontSize?: () => void;
  onClose: () => void;
}

export function DealDetailView({
  deal,
  fontSize = "md",
  onCycleFontSize,
  onClose,
}: DealDetailViewProps) {
  const [posts, setPosts] = useState<DealPost[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dragX, setDragX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isClosing, setIsClosing] = useState(false);

  const scrollRef = useRef<HTMLElement | null>(null);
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
    setPage(1);
  }, [deal.id]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    fetch(`/api/deals/${deal.id}?page=${page}`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<DealDetailResponse>;
      })
      .then((data) => {
        if (cancelled) return;
        setPosts(data.posts);
        setTotalPages(Math.max(1, data.totalPages));
        scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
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
  }, [deal.id, page]);

  function startSwipe(clientX: number, clientY: number) {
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
    startSwipe(e.clientX, e.clientY);
  }

  function handleMouseMove(e: React.MouseEvent) {
    if (!touchRef.current.active) return;
    moveSwipe(e.clientX, e.clientY);
  }

  const scoreLabel = deal.score > 0 ? `+${deal.score}` : String(deal.score);
  const scoreBadgeClass =
    deal.score > 0
      ? "bg-emerald-500/20 text-emerald-100"
      : deal.score < 0
      ? "bg-black/30 text-red-200"
      : "bg-white/20 text-white";

  const backdropOpacity = Math.max(0, 0.35 * (1 - dragX / 360));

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
        className="relative h-full w-full bg-zinc-100 dark:bg-[#141416] flex flex-col overflow-hidden shadow-2xl touch-pan-y select-none"
      >
        {/* iOS-style sticky navigation bar */}
        <header className="safe-top bg-[#d32f2f] dark:bg-[#b71c1c] text-white shadow-sm shrink-0">
          <div className="h-12 px-2 flex items-center justify-between gap-2 max-w-2xl mx-auto">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-0.5 px-2 py-1.5 rounded-lg active:bg-white/15 font-medium text-sm"
            >
              <ChevronLeft className="w-5 h-5 -ml-1" />
              Deals
            </button>

            <span
              className={`px-2 py-0.5 rounded-full text-xs font-bold ${scoreBadgeClass}`}
            >
              {scoreLabel}
            </span>

            <div className="flex items-center gap-1.5">
              {onCycleFontSize && (
                <button
                  type="button"
                  onClick={onCycleFontSize}
                  className="px-2 py-1.5 rounded-lg bg-white/15 active:bg-white/25 text-xs font-semibold"
                  aria-label="Change font size"
                  title={`Font size: ${fontSize.toUpperCase()}`}
                >
                  Aa · {fontSize.toUpperCase()}
                </button>
              )}

              <a
                href={deal.webUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/15 active:bg-white/25 text-xs font-semibold"
              >
                RFD
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </header>

        {/* Top pagination bar for jumping to any reply page */}
        <PaginationBar
          page={page}
          totalPages={totalPages}
          hasMore={page < totalPages}
          loading={loading}
          onPageChange={(nextPage) => setPage(nextPage)}
          position="top"
        />

        {/* Scrollable thread content */}
        <main ref={scrollRef} className="flex-1 overflow-y-auto safe-bottom">
          <div className="max-w-2xl mx-auto pb-4">
            {/* Deal header summary */}
            <div className="bg-white dark:bg-[#1a1a1d] p-4 border-b border-zinc-200 dark:border-zinc-800">
              <div className="flex flex-wrap items-center gap-1.5 mb-2">
                {deal.dealer && (
                  <span className="px-2 py-0.5 rounded text-xs font-semibold bg-red-600/10 text-[#d32f2f] dark:bg-red-500/15 dark:text-red-400">
                    {deal.dealer}
                  </span>
                )}
                {(deal.price || deal.saleInfo) && (
                  <span className="px-2 py-0.5 rounded text-xs font-bold bg-emerald-600/10 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400">
                    {deal.price || deal.saleInfo}
                  </span>
                )}
                <span className="text-xs text-zinc-500 dark:text-zinc-400 ml-auto">
                  {deal.categoryName}
                </span>
              </div>

              <h1 className="text-lg font-bold leading-snug text-zinc-900 dark:text-zinc-50">
                {deal.title}
              </h1>

              <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs text-zinc-500 dark:text-zinc-400">
                <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                  <ThumbsUp className="w-3.5 h-3.5" />
                  {deal.votesUp}
                </span>
                <span className="inline-flex items-center gap-1 text-red-600 dark:text-red-400 font-medium">
                  <ThumbsDown className="w-3.5 h-3.5" />
                  {deal.votesDown}
                </span>
                <span className="inline-flex items-center gap-1">
                  <MessageSquare className="w-3.5 h-3.5" />
                  {deal.totalReplies.toLocaleString()} replies
                </span>
                <span>Posted {formatRelativeTime(deal.postTime)} ago</span>
              </div>

              {deal.dealUrl && (
                <a
                  href={deal.dealUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3.5 w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#d32f2f] active:bg-[#b71c1c] text-white font-semibold text-sm shadow-sm"
                >
                  <ShoppingBag className="w-4 h-4" />
                  Go to Deal
                </a>
              )}
            </div>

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
            ) : (
              <div className="divide-y divide-zinc-200 dark:divide-zinc-800 mt-2">
                {posts.map((post, idx) => (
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
                        <span>#{post.number}</span>
                        <span>•</span>
                        <span>{formatRelativeTime(post.postTime)}</span>
                      </div>
                    </div>

                    {/* Cover image on OP */}
                    {page === 1 &&
                      idx === 0 &&
                      post.number === 1 &&
                      deal.coverImage && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={deal.coverImage}
                          alt=""
                          className="w-full max-h-72 object-contain rounded-lg bg-zinc-100 dark:bg-zinc-800 mb-3"
                        />
                      )}

                    <div
                      className="rfd-post-body text-sm leading-relaxed text-zinc-800 dark:text-zinc-200 break-words"
                      dangerouslySetInnerHTML={{ __html: post.bodyHtml }}
                    />

                    {post.attachments.length > 0 && !(page === 1 && idx === 0) && (
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        {post.attachments.map((url, i) => (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            key={i}
                            src={url}
                            alt=""
                            loading="lazy"
                            className="max-h-48 rounded-lg border border-zinc-200 dark:border-zinc-800"
                          />
                        ))}
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
