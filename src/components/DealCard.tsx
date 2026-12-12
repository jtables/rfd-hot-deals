"use client";

import { useState } from "react";
import { DealItem } from "@/lib/rfd";
import { formatRelativeTime } from "@/lib/format";
import { Bookmark, Sparkles } from "lucide-react";

interface DealCardProps {
  deal: DealItem;
  isRead: boolean;
  isSaved?: boolean;
  showThumbnails?: boolean;
  newRepliesCount?: number;
  matchedKeyword?: string | null;
  onSelect: (deal: DealItem) => void;
  onToggleSave?: (deal: DealItem) => void;
}

export function DealCard({
  deal,
  isRead,
  isSaved = false,
  showThumbnails = false,
  newRepliesCount = 0,
  matchedKeyword = null,
  onSelect,
  onToggleSave,
}: DealCardProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const scoreLabel = deal.score > 0 ? `+${deal.score}` : String(deal.score);
  const scoreClass =
    deal.score < 0
      ? "bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-400"
      : deal.score >= 25
      ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400"
      : "bg-zinc-200/80 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300";

  const dealerLabel = deal.dealer || deal.categoryName || "Hot Deal";
  const replyText =
    deal.totalReplies === 1
      ? "1 reply"
      : `${deal.totalReplies.toLocaleString()} replies`;

  const thumbUrl = deal.image || deal.coverImage;
  const shouldShowThumb = showThumbnails && Boolean(thumbUrl) && !imgFailed;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onSelect(deal)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect(deal);
        }
      }}
      className="w-full text-left relative pl-7 pr-4 py-3 bg-white dark:bg-[#141416] active:bg-zinc-100 dark:active:bg-zinc-800/70 border-b border-zinc-200/90 dark:border-zinc-800/80 transition-colors cursor-pointer"
    >
      {/* Classic teal unread indicator dot */}
      {!isRead && (
        <span
          aria-hidden="true"
          className="absolute left-2.5 top-[18px] w-2 h-2 rounded-full bg-[#26a69a] dark:bg-[#4db6ac]"
        />
      )}

      <div className="flex items-start gap-3">
        <div className="flex-1 min-w-0">
          {/* Row 1: Bold retailer name + right-aligned relative time + bookmark */}
          <div className="flex items-center justify-between gap-2">
            <span
              className={`text-sm font-semibold truncate ${
                isRead
                  ? "text-zinc-500 dark:text-zinc-400"
                  : "text-zinc-900 dark:text-zinc-100"
              }`}
            >
              {dealerLabel}
              {deal.isSticky && (
                <span className="ml-1.5 text-[0.65rem] font-semibold uppercase tracking-wide text-amber-600 dark:text-amber-400">
                  Sticky
                </span>
              )}
            </span>

            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-xs text-zinc-400 dark:text-zinc-500 tabular-nums">
                {formatRelativeTime(deal.postTime)}
              </span>
              {onToggleSave && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleSave(deal);
                  }}
                  aria-label={isSaved ? "Remove bookmark" : "Bookmark deal"}
                  className={`-mr-1 p-1 rounded-md transition-colors ${
                    isSaved
                      ? "text-[#d32f2f] dark:text-red-400"
                      : "text-zinc-300 dark:text-zinc-700 hover:text-zinc-500 dark:hover:text-zinc-400"
                  }`}
                >
                  <Bookmark
                    className={`w-3.5 h-3.5 ${isSaved ? "fill-current" : ""}`}
                  />
                </button>
              )}
            </div>
          </div>

          {/* Row 2: Deal title */}
          <h2
            className={`mt-0.5 text-[0.91rem] leading-[1.35] font-normal line-clamp-3 ${
              isRead
                ? "text-zinc-500 dark:text-zinc-400"
                : "text-zinc-800 dark:text-zinc-200"
            }`}
          >
            {deal.title}
          </h2>

          {/* Row 3: Compact score pill + replies count + new replies + watchlist match */}
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
            <span
              className={`inline-flex items-center justify-center min-w-[34px] px-1.5 py-[1px] rounded-[3px] text-[0.7rem] font-semibold tabular-nums ${scoreClass}`}
            >
              {scoreLabel}
            </span>
            <span className="text-zinc-400 dark:text-zinc-500 tabular-nums">
              {replyText}
            </span>
            {newRepliesCount > 0 && (
              <span className="inline-flex items-center px-1.5 py-[1px] rounded-[3px] text-[0.68rem] font-semibold tabular-nums bg-[#26a69a]/15 text-[#00796b] dark:text-[#4db6ac]">
                +{newRepliesCount} new
              </span>
            )}
            {matchedKeyword && (
              <span className="inline-flex items-center gap-1 px-1.5 py-[1px] rounded-[3px] text-[0.68rem] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300">
                <Sparkles className="w-2.5 h-2.5" />
                {matchedKeyword}
              </span>
            )}
          </div>
        </div>

        {/* Optional item thumbnail preview */}
        {shouldShowThumb && thumbUrl && (
          <div className="w-[68px] h-[68px] shrink-0 self-center rounded-lg overflow-hidden bg-zinc-100 dark:bg-zinc-800/90 border border-zinc-200/70 dark:border-zinc-700/60">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={thumbUrl}
              alt=""
              loading="lazy"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          </div>
        )}
      </div>
    </div>
  );
}
