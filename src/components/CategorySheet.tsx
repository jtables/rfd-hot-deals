"use client";

import { RFD_CATEGORIES, SortOption } from "@/lib/rfd";
import { Check, X, SlidersHorizontal } from "lucide-react";

const SORT_OPTIONS: Array<{ id: SortOption; label: string }> = [
  { id: "newest", label: "Newest" },
  { id: "hot", label: "Hot / Trending" },
  { id: "votes", label: "Most Votes" },
  { id: "replies", label: "Most Replies" },
];

interface CategorySheetProps {
  open: boolean;
  sort: SortOption;
  selectedCategoryId: number;
  hideSticky: boolean;
  onSelectSort: (sort: SortOption) => void;
  onSelectCategory: (id: number) => void;
  onToggleHideSticky: (val: boolean) => void;
  onClose: () => void;
}

export function CategorySheet({
  open,
  sort,
  selectedCategoryId,
  hideSticky,
  onSelectSort,
  onSelectCategory,
  onToggleHideSticky,
  onClose,
}: CategorySheetProps) {
  if (!open) return null;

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
