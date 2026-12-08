"use client";

import { useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  X,
} from "lucide-react";

interface PaginationBarProps {
  page: number;
  totalPages: number | null;
  hasMore: boolean;
  loading?: boolean;
  onPageChange: (page: number) => void;
  position?: "top" | "bottom";
  sticky?: boolean;
}

export function PaginationBar({
  page,
  totalPages,
  hasMore,
  loading = false,
  onPageChange,
  position = "top",
  sticky = false,
}: PaginationBarProps) {
  const [jumpOpen, setJumpOpen] = useState(false);
  const [jumpValue, setJumpValue] = useState("");

  const canPrev = page > 1 && !loading;
  const canNext =
    !loading && (totalPages !== null ? page < totalPages : hasMore);
  const canLast = totalPages !== null && page < totalPages && !loading;

  function openJump() {
    setJumpValue(String(page));
    setJumpOpen(true);
  }

  function submitJump(e: React.FormEvent) {
    e.preventDefault();
    const parsed = parseInt(jumpValue, 10);
    if (!Number.isFinite(parsed) || parsed < 1) return;
    const target =
      totalPages !== null ? Math.min(parsed, totalPages) : parsed;
    setJumpOpen(false);
    if (target !== page) {
      onPageChange(target);
    }
  }

  // Quick-jump page presets for the modal
  const quickPages: number[] = [];
  if (totalPages !== null && totalPages > 1) {
    const candidates = [
      1,
      Math.max(1, page - 1),
      page,
      Math.min(totalPages, page + 1),
      Math.ceil(totalPages / 2),
      totalPages,
    ];
    for (const c of candidates) {
      if (!quickPages.includes(c)) quickPages.push(c);
    }
    quickPages.sort((a, b) => a - b);
  } else {
    for (const c of [1, 2, 3, 5, 10]) {
      quickPages.push(c);
    }
  }

  return (
    <>
      <nav
        aria-label="Pagination"
        className={`${
          sticky ? (position === "top" ? "sticky top-0 z-20" : "sticky bottom-0 z-20") : ""
        } ${
          position === "bottom" ? "safe-bottom border-t" : "border-b"
        } bg-white dark:bg-[#1a1a1d] border-zinc-200 dark:border-zinc-800 shrink-0`}
      >
        <div className="max-w-2xl mx-auto h-11 px-2 flex items-center justify-between gap-1">
          {/* First + Prev */}
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              disabled={!canPrev}
              onClick={() => onPageChange(1)}
              className="p-2 rounded-lg text-zinc-700 dark:text-zinc-200 active:bg-zinc-200 dark:active:bg-zinc-800 disabled:opacity-30"
              aria-label="First page"
            >
              <ChevronsLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={!canPrev}
              onClick={() => onPageChange(page - 1)}
              className="inline-flex items-center gap-0.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-zinc-700 dark:text-zinc-200 active:bg-zinc-200 dark:active:bg-zinc-800 disabled:opacity-30"
              aria-label="Previous page"
            >
              <ChevronLeft className="w-4 h-4" />
              Prev
            </button>
          </div>

          {/* Center clickable page indicator -> Jump to Page */}
          <button
            type="button"
            disabled={loading}
            onClick={openJump}
            className="px-3 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 active:bg-zinc-200 dark:active:bg-zinc-700 text-xs font-semibold text-zinc-800 dark:text-zinc-100 tabular-nums"
          >
            {totalPages !== null ? `Page ${page} of ${totalPages}` : `Page ${page}`}
          </button>

          {/* Next + Last */}
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              disabled={!canNext}
              onClick={() => onPageChange(page + 1)}
              className="inline-flex items-center gap-0.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-zinc-700 dark:text-zinc-200 active:bg-zinc-200 dark:active:bg-zinc-800 disabled:opacity-30"
              aria-label="Next page"
            >
              Next
              <ChevronRight className="w-4 h-4" />
            </button>
            {totalPages !== null && (
              <button
                type="button"
                disabled={!canLast}
                onClick={() => onPageChange(totalPages)}
                className="p-2 rounded-lg text-zinc-700 dark:text-zinc-200 active:bg-zinc-200 dark:active:bg-zinc-800 disabled:opacity-30"
                aria-label="Last page"
              >
                <ChevronsRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </nav>

      {/* Jump to Page Modal */}
      {jumpOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setJumpOpen(false)}
          />
          <div className="relative w-full max-w-xs bg-white dark:bg-[#1e1e22] rounded-2xl shadow-2xl border border-zinc-200 dark:border-zinc-800 p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Jump to Page
              </h3>
              <button
                type="button"
                onClick={() => setJumpOpen(false)}
                className="p-1 rounded-full text-zinc-500 active:bg-zinc-100 dark:active:bg-zinc-800"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={submitJump} className="flex gap-2">
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={totalPages ?? undefined}
                value={jumpValue}
                onChange={(e) => setJumpValue(e.target.value)}
                autoFocus
                placeholder={
                  totalPages !== null ? `1 – ${totalPages}` : "Page #"
                }
                className="flex-1 h-10 px-3 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#d32f2f]"
              />
              <button
                type="submit"
                className="px-4 h-10 rounded-lg bg-[#d32f2f] active:bg-[#b71c1c] text-white text-sm font-semibold"
              >
                Go
              </button>
            </form>

            {/* Quick jump chips */}
            <div className="mt-3 flex flex-wrap gap-1.5">
              {quickPages.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    setJumpOpen(false);
                    if (p !== page) onPageChange(p);
                  }}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold tabular-nums ${
                    p === page
                      ? "bg-[#d32f2f] text-white"
                      : "bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300"
                  }`}
                >
                  {totalPages !== null && p === totalPages
                    ? `Last (${p})`
                    : `p.${p}`}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
