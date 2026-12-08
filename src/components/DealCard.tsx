"use client";

import { DealItem } from "@/lib/rfd";
import { formatRelativeTime } from "@/lib/format";

interface DealCardProps {
  deal: DealItem;
  isRead: boolean;
  onSelect: (deal: DealItem) => void;
}

export function DealCard({ deal, isRead, onSelect }: DealCardProps) {
  const scoreLabel = deal.score > 0 ? `+${deal.score}` : String(deal.score);
  const scoreClass =
    deal.score < 0
      ? "bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-400"
      : "bg-zinc-200/80 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300";

  const dealerLabel = deal.dealer || deal.categoryName || "Hot Deal";
  const replyText =
    deal.totalReplies === 1
      ? "1 reply"
      : `${deal.totalReplies.toLocaleString()} replies`;

  return (
    <button
      type="button"
      onClick={() => onSelect(deal)}
      className="w-full text-left relative pl-7 pr-4 py-3 bg-white dark:bg-[#141416] active:bg-zinc-100 dark:active:bg-zinc-800/70 border-b border-zinc-200/90 dark:border-zinc-800/80 transition-colors"
    >
      {/* Classic teal unread indicator dot */}
      {!isRead && (
        <span
          aria-hidden="true"
          className="absolute left-2.5 top-[18px] w-2 h-2 rounded-full bg-[#26a69a] dark:bg-[#4db6ac]"
        />
      )}

      {/* Row 1: Bold retailer name + right-aligned relative time */}
      <div className="flex items-baseline justify-between gap-2">
        <span
          className={`text-[14px] font-semibold truncate ${
            isRead
              ? "text-zinc-500 dark:text-zinc-400"
              : "text-zinc-900 dark:text-zinc-100"
          }`}
        >
          {dealerLabel}
          {deal.isSticky && (
            <span className="ml-1.5 text-[10px] font-semibold uppercase tracking-wide text-amber-600 dark:text-amber-400">
              Sticky
            </span>
          )}
        </span>
        <span className="text-[12px] text-zinc-400 dark:text-zinc-500 shrink-0 tabular-nums">
          {formatRelativeTime(deal.postTime)}
        </span>
      </div>

      {/* Row 2: Deal title */}
      <h2
        className={`mt-0.5 text-[14.5px] leading-[1.35] font-normal line-clamp-3 ${
          isRead
            ? "text-zinc-500 dark:text-zinc-400"
            : "text-zinc-800 dark:text-zinc-200"
        }`}
      >
        {deal.title}
      </h2>

      {/* Row 3: Compact score pill + replies count */}
      <div className="mt-2 flex items-center gap-2.5 text-[12px]">
        <span
          className={`inline-flex items-center justify-center min-w-[34px] px-1.5 py-[1px] rounded-[3px] text-[11px] font-semibold tabular-nums ${scoreClass}`}
        >
          {scoreLabel}
        </span>
        <span className="text-zinc-400 dark:text-zinc-500 tabular-nums">
          {replyText}
        </span>
      </div>
    </button>
  );
}
