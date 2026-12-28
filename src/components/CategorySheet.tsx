"use client";

import { useState } from "react";
import { RFD_CATEGORIES, SortOption } from "@/lib/rfd";
import { Check, X, SlidersHorizontal, Plus, Sparkles } from "lucide-react";

const SORT_OPTIONS: Array<{ id: SortOption; label: string }> = [
  { id: "newest", label: "Newest" },
  { id: "hot", label: "Hot / Trending" },
  { id: "votes", label: "Most Votes" },
  { id: "replies", label: "Most Replies" },
];

const MIN_SCORE_OPTIONS: Array<{ value: number | null; label: string }> = [
  { value: null, label: "All" },
  { value: 0, label: "≥ 0" },
  { value: 10, label: "≥ +10" },
  { value: 25, label: "≥ +25" },
];

interface CategorySheetProps {
  open: boolean;
  sort: SortOption;
  selectedCategoryId: number;
  hideSticky: boolean;
  showThumbnails: boolean;
  minScore: number | null;
  watchKeywords: string[];
  isWatchlistMode?: boolean;
  onSelectSort: (sort: SortOption) => void;
  onSelectCategory: (id: number) => void;
  onToggleHideSticky: (val: boolean) => void;
  onToggleShowThumbnails: (val: boolean) => void;
  onSelectMinScore: (val: number | null) => void;
  onAddWatchKeyword: (kw: string) => void;
  onRemoveWatchKeyword: (kw: string) => void;
  onViewWatchlist?: () => void;
  onClose: () => void;
}

export function CategorySheet({
  open,
  sort,
  selectedCategoryId,
  hideSticky,
  showThumbnails,
  minScore,
  watchKeywords,
  isWatchlistMode = false,
  onSelectSort,
  onSelectCategory,
  onToggleHideSticky,
  onToggleShowThumbnails,
  onSelectMinScore,
  onAddWatchKeyword,
  onRemoveWatchKeyword,
  onViewWatchlist,
  onClose,
}: CategorySheetProps) {
  const [kwInput, setKwInput] = useState("");

  if (!open) return null;

  function handleAddKeyword(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = kwInput.trim();
    if (!trimmed) return;
    onAddWatchKeyword(trimmed);
    setKwInput("");
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-[1px]"
        onClick={onClose}
      />

      {/* Bottom Sheet */}
      <div className="relative w-full max-w-lg bg-white dark:bg-[#1c1c1f] rounded-t-2xl shadow-2xl max-h-[85vh] flex flex-col overflow-hidden safe-bottom">
        {/* Grab handle */}
        <div className="flex justify-center pt-2.5 pb-1">
          <div className="w-10 h-1 rounded-full bg-zinc-300 dark:bg-zinc-700" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-[#d32f2f]" />
            <h3 className="font-semibold text-base text-zinc-900 dark:text-zinc-100">
              Sort &amp; Filter
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300"
            aria-label="Close filters"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto">
          {/* Sort by section */}
          <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 mb-2">
              Sort By
            </p>
            <div className="grid grid-cols-2 gap-2">
              {SORT_OPTIONS.map((opt) => {
                const active = sort === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onSelectSort(opt.id)}
                    className={`px-3 py-2 rounded-lg text-xs font-semibold text-left transition-colors ${
                      active
                        ? "bg-[#d32f2f] text-white"
                        : "bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Minimum score filter */}
          <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 mb-2">
              Minimum Score
            </p>
            <div className="grid grid-cols-4 gap-1.5">
              {MIN_SCORE_OPTIONS.map((opt) => {
                const active = minScore === opt.value;
                return (
                  <button
                    key={String(opt.value)}
                    type="button"
                    onClick={() => onSelectMinScore(opt.value)}
                    className={`py-1.5 rounded-lg text-xs font-semibold tabular-nums transition-colors ${
                      active
                        ? "bg-[#d32f2f] text-white"
                        : "bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Keyword Watchlist */}
          <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800">
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                  Keyword Watchlist
                </p>
              </div>
              {onViewWatchlist &&
                !isWatchlistMode &&
                (watchKeywords.length > 0 || kwInput.trim().length > 0) && (
                  <button
                    type="button"
                    onClick={() => {
                      const trimmed = kwInput.trim();
                      if (trimmed) {
                        onAddWatchKeyword(trimmed);
                        setKwInput("");
                      }
                      onViewWatchlist();
                      onClose();
                    }}
                    className="text-xs font-semibold text-[#d32f2f] dark:text-red-400 active:opacity-75"
                  >
                    View Watchlist →
                  </button>
                )}
            </div>
            <form onSubmit={handleAddKeyword} className="flex gap-2">
              <input
                type="text"
                value={kwInput}
                onChange={(e) => setKwInput(e.target.value)}
                placeholder="e.g. Costco, OLED, Aeroplan..."
                className="flex-1 h-9 px-3 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-sm sm:text-xs focus:outline-none focus:ring-2 focus:ring-[#d32f2f]"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-3 h-9 rounded-lg bg-[#d32f2f] active:bg-[#b71c1c] text-white text-xs font-semibold shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
            </form>
            {watchKeywords.length > 0 && (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {watchKeywords.map((kw) => (
                  <button
                    key={kw}
                    type="button"
                    onClick={() => onRemoveWatchKeyword(kw)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium bg-amber-500/15 text-amber-700 dark:text-amber-300"
                    aria-label={`Remove keyword ${kw}`}
                  >
                    {kw}
                    <X className="w-3 h-3" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Sticky toggle */}
          <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                Hide Sticky &amp; Sponsored
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Show only community-posted deals
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={hideSticky}
              onClick={() => onToggleHideSticky(!hideSticky)}
              className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors ${
                hideSticky ? "bg-[#26a69a]" : "bg-zinc-300 dark:bg-zinc-700"
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                  hideSticky ? "translate-x-6" : "translate-x-1"
                }`}
              />
            </button>
          </div>

          {/* Thumbnails toggle */}
          <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                Show Thumbnails
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Preview item photos in the deals list
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={showThumbnails}
              onClick={() => onToggleShowThumbnails(!showThumbnails)}
              className={`relative inline-flex h-7 w-12 items-center rounded-full transition-colors ${
                showThumbnails ? "bg-[#26a69a]" : "bg-zinc-300 dark:bg-zinc-700"
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                  showThumbnails ? "translate-x-6" : "translate-x-1"
                }`}
              />
            </button>
          </div>

          {/* Categories section */}
          <div className="px-4 pt-3 pb-1">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
              Category
            </p>
          </div>
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
            {RFD_CATEGORIES.map((cat) => {
              const active = cat.id === selectedCategoryId;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    onSelectCategory(cat.id);
                    onClose();
                  }}
                  className={`w-full flex items-center justify-between px-4 py-3 text-left text-sm transition-colors ${
                    active
                      ? "bg-red-50 dark:bg-red-950/30 text-[#d32f2f] dark:text-red-400 font-semibold"
                      : "text-zinc-800 dark:text-zinc-200 active:bg-zinc-100 dark:active:bg-zinc-800"
                  }`}
                >
                  <span>{cat.name}</span>
                  {active && (
                    <Check className="w-4 h-4 text-[#d32f2f] shrink-0" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
