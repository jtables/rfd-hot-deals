"use client";

import { useEffect, useState } from "react";
import { X, ZoomIn, ZoomOut, ExternalLink } from "lucide-react";

interface ImageLightboxProps {
  src: string | null;
  onClose: () => void;
}

export function ImageLightbox({ src, onClose }: ImageLightboxProps) {
  const [zoomed, setZoomed] = useState(false);

  useEffect(() => {
    setZoomed(false);
  }, [src]);

  useEffect(() => {
    if (!src) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [src, onClose]);

  if (!src) return null;

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/95 flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label="Image viewer"
    >
      {/* Top controls */}
      <div className="safe-top flex items-center justify-between px-3 py-2.5 text-white shrink-0">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoomed((z) => !z)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/15 active:bg-white/25 text-xs font-medium"
            aria-label={zoomed ? "Zoom out" : "Zoom in"}
          >
            {zoomed ? (
              <>
                <ZoomOut className="w-4 h-4" />
                1x
              </>
            ) : (
              <>
                <ZoomIn className="w-4 h-4" />
                2x
              </>
            )}
          </button>
          <a
            href={src}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/15 active:bg-white/25 text-xs font-medium"
          >
            Original
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="p-2 rounded-full bg-white/15 active:bg-white/25"
          aria-label="Close image"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Image viewport */}
      <div
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
        className={`flex-1 safe-bottom flex p-4 ${
          zoomed
            ? "overflow-auto items-start justify-start"
            : "overflow-hidden items-center justify-center"
        }`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt=""
          onClick={() => setZoomed((z) => !z)}
          className={`rounded-lg transition-transform duration-200 cursor-zoom-in ${
            zoomed
              ? "max-w-none w-[180vw] sm:w-[140vw] cursor-zoom-out"
              : "max-h-full max-w-full object-contain"
          }`}
        />
      </div>
    </div>
  );
}
