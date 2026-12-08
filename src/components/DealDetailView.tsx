"use client";

import { useEffect, useState } from "react";
import { DealDetailResponse, DealItem, DealPost } from "@/lib/rfd";
import { formatRelativeTime } from "@/lib/format";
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
  onClose: () => void;
}

export function DealDetailView({ deal, onClose }: DealDetailViewProps) {
  const [posts, setPosts] = useState<DealPost[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setPosts([]);
    setPage(1);

    fetch(`/api/deals/${deal.id}?page=1`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<DealDetailResponse>;
      })
      .then((data) => {
        if (cancelled) return;
        setPosts(data.posts);
        setPage(data.page);
        setTotalPages(data.totalPages);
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
  }, [deal.id]);

  async function loadNextPage() {
    if (loadingMore || page >= totalPages) return;
    setLoadingMore(true);
    try {
      const next = page + 1;
      const res = await fetch(`/api/deals/${deal.id}?page=${next}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as DealDetailResponse;
      setPosts((prev) => [...prev, ...data.posts]);
      setPage(data.page);
      setTotalPages(data.totalPages);
    } catch {
      // Keep already-loaded posts visible
    } finally {
      setLoadingMore(false);
    }
  }

  const scoreLabel = deal.score > 0 ? `+${deal.score}` : String(deal.score);
  const scoreBadgeClass =
    deal.score > 0
      ? "bg-emerald-500/20 text-emerald-100"
      : deal.score < 0
      ? "bg-black/30 text-red-200"
      : "bg-white/20 text-white";

  return (
    <div className="fixed inset-0 z-50 bg-zinc-100 dark:bg-zinc-950 flex flex-col overflow-hidden">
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

          <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${scoreBadgeClass}`}>
            {scoreLabel}
          </span>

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
      </header>

      {/* Scrollable thread content */}
      <main className="flex-1 overflow-y-auto safe-bottom">
        <div className="max-w-2xl mx-auto pb-10">
          {/* Deal header summary */}
          <div className="bg-white dark:bg-zinc-900 p-4 border-b border-zinc-200 dark:border-zinc-800">
            <div className="flex flex-wrap items-center gap-1.5 mb-2">
              {deal.dealer && (
                <span className="px-2 py-0.5 rounded text-xs font-semibold bg-red-600/10 text-red-700 dark:bg-red-500/15 dark:text-red-400">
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
                {deal.totalReplies} replies
              </span>
              <span>Posted {formatRelativeTime(deal.postTime)} ago</span>
            </div>

            {deal.dealUrl && (
              <a
                href={deal.dealUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3.5 w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#d9232e] active:bg-[#b71c25] text-white font-semibold text-sm shadow-sm"
              >
                <ShoppingBag className="w-4 h-4" />
                Go to Deal
              </a>
            )}
          </div>

          {/* Posts list */}
          {loading ? (
            <div className="py-16 flex flex-col items-center gap-2 text-zinc-500">
              <Loader2 className="w-6 h-6 animate-spin text-red-600" />
              <span className="text-sm">Loading thread...</span>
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
                  className="bg-white dark:bg-zinc-900 px-4 py-3.5"
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xs font-bold text-zinc-800 dark:text-zinc-200 truncate">
                        {post.authorName}
                      </span>
                      {idx === 0 && post.number === 1 && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-red-600/10 text-red-600 dark:text-red-400">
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

                  {/* Cover image on OP if no inline image */}
                  {idx === 0 && post.number === 1 && deal.coverImage && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={deal.coverImage}
                      alt=""
                      className="w-full max-h-72 object-contain rounded-lg bg-zinc-100 dark:bg-zinc-800 mb-3"
                    />
                  )}

                  <div
                    className="rfd-post-body text-[14px] leading-relaxed text-zinc-800 dark:text-zinc-200 break-words"
                    dangerouslySetInnerHTML={{ __html: post.bodyHtml }}
                  />

                  {post.attachments.length > 0 && idx > 0 && (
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

          {/* Load more replies */}
          {!loading && page < totalPages && (
            <div className="p-4 flex justify-center">
              <button
                type="button"
                onClick={loadNextPage}
                disabled={loadingMore}
                className="px-5 py-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm font-semibold text-zinc-800 dark:text-zinc-200 active:bg-zinc-100 dark:active:bg-zinc-800 inline-flex items-center gap-2"
              >
                {loadingMore && <Loader2 className="w-4 h-4 animate-spin" />}
                Load More Replies (Page {page + 1} of {totalPages})
              </button>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
