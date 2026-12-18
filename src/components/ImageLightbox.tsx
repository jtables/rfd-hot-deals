"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { X, ZoomIn, ZoomOut, ExternalLink, RotateCcw } from "lucide-react";

interface ImageLightboxProps {
  src: string | null;
  onClose: () => void;
}

interface SafariGestureEvent extends UIEvent {
  scale: number;
  rotation: number;
  clientX: number;
  clientY: number;
}

const MIN_SCALE = 1;
const MAX_SCALE = 5;
const DOUBLE_TAP_SCALE = 2.5;
const ZOOM_STEPS = [1, 1.75, 2.5, 3.5, 5];

function clamp(val: number, min: number, max: number) {
  return Math.min(max, Math.max(min, val));
}

function getTouchDistance(t1: Touch, t2: Touch) {
  return Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
}

function getTouchMidpoint(t1: Touch, t2: Touch) {
  return {
    x: (t1.clientX + t2.clientX) / 2,
    y: (t1.clientY + t2.clientY) / 2,
  };
}

export function ImageLightbox({ src, onClose }: ImageLightboxProps) {
  const [scale, setScale] = useState(1);
  const [tx, setTx] = useState(0);
  const [ty, setTy] = useState(0);
  const [dismissY, setDismissY] = useState(0);
  const [isInteracting, setIsInteracting] = useState(false);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Keep latest transform values in a ref synchronously for 60/120Hz gesture handlers
  const transformRef = useRef({ scale: 1, tx: 0, ty: 0 });

  const applyTransform = useCallback(
    (nextScale: number, nextTx: number, nextTy: number) => {
      transformRef.current = { scale: nextScale, tx: nextTx, ty: nextTy };
      setScale(nextScale);
      setTx(nextTx);
      setTy(nextTy);
    },
    []
  );

  const gestureRef = useRef<{
    mode: "none" | "pan" | "pinch" | "dismiss";
    startX: number;
    startY: number;
    startTx: number;
    startTy: number;
    startScale: number;
    startDist: number;
    startMidX: number;
    startMidY: number;
    moved: boolean;
    startTime: number;
    lastDismissY: number;
  }>({
    mode: "none",
    startX: 0,
    startY: 0,
    startTx: 0,
    startTy: 0,
    startScale: 1,
    startDist: 0,
    startMidX: 0,
    startMidY: 0,
    moved: false,
    startTime: 0,
    lastDismissY: 0,
  });

  const safariGestureRef = useRef<{ active: boolean; startScale: number }>({
    active: false,
    startScale: 1,
  });

  const lastTapRef = useRef<{ time: number; x: number; y: number } | null>(null);
  const lastTouchTimeRef = useRef(0);
  const mouseDragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    startTx: number;
    startTy: number;
    moved: boolean;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    startTx: 0,
    startTy: 0,
    moved: false,
  });

  const clampTranslation = useCallback(
    (nextTx: number, nextTy: number, nextScale: number) => {
      if (nextScale <= MIN_SCALE + 0.01) {
        return { tx: 0, ty: 0 };
      }
      const viewport = viewportRef.current;
      const img = imgRef.current;
      if (!viewport || !img) {
        return { tx: nextTx, ty: nextTy };
      }

      const scaledWidth = img.offsetWidth * nextScale;
      const scaledHeight = img.offsetHeight * nextScale;
      const maxTx = Math.max(0, (scaledWidth - viewport.clientWidth) / 2);
      const maxTy = Math.max(0, (scaledHeight - viewport.clientHeight) / 2);

      return {
        tx: clamp(nextTx, -maxTx, maxTx),
        ty: clamp(nextTy, -maxTy, maxTy),
      };
    },
    []
  );

  const zoomToPoint = useCallback(
    (
      nextScaleRaw: number,
      focalClientX?: number,
      focalClientY?: number,
      animate = true
    ) => {
      const nextScale = clamp(nextScaleRaw, MIN_SCALE, MAX_SCALE);
      const { scale: curScale, tx: curTx, ty: curTy } = transformRef.current;

      setIsInteracting(!animate);

      if (nextScale <= MIN_SCALE + 0.01) {
        applyTransform(MIN_SCALE, 0, 0);
        return;
      }

      const viewport = viewportRef.current;
      let nextTx = curTx;
      let nextTy = curTy;

      if (
        viewport &&
        typeof focalClientX === "number" &&
        typeof focalClientY === "number"
      ) {
        const rect = viewport.getBoundingClientRect();
        const dx = focalClientX - (rect.left + rect.width / 2);
        const dy = focalClientY - (rect.top + rect.height / 2);
        const ratio = nextScale / curScale;
        nextTx = dx - (dx - curTx) * ratio;
        nextTy = dy - (dy - curTy) * ratio;
      } else {
        const ratio = nextScale / curScale;
        nextTx = curTx * ratio;
        nextTy = curTy * ratio;
      }

      const clamped = clampTranslation(nextTx, nextTy, nextScale);
      applyTransform(nextScale, clamped.tx, clamped.ty);
    },
    [applyTransform, clampTranslation]
  );

  const handleZoomIn = useCallback(() => {
    const cur = transformRef.current.scale;
    const next = ZOOM_STEPS.find((s) => s > cur + 0.1) ?? MAX_SCALE;
    zoomToPoint(next, undefined, undefined, true);
  }, [zoomToPoint]);

  const handleZoomOut = useCallback(() => {
    const cur = transformRef.current.scale;
    const prev =
      [...ZOOM_STEPS].reverse().find((s) => s < cur - 0.1) ?? MIN_SCALE;
    zoomToPoint(prev, undefined, undefined, true);
  }, [zoomToPoint]);

  const handleReset = useCallback(() => {
    zoomToPoint(MIN_SCALE, undefined, undefined, true);
  }, [zoomToPoint]);

  // Reset state whenever image source changes
  useEffect(() => {
    applyTransform(1, 0, 0);
    setDismissY(0);
    setIsInteracting(false);
    lastTapRef.current = null;
    gestureRef.current.mode = "none";
    safariGestureRef.current.active = false;
  }, [src, applyTransform]);

  // Keyboard shortcuts
  useEffect(() => {
    if (!src) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onCloseRef.current();
      } else if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        handleZoomIn();
      } else if (e.key === "-" || e.key === "_") {
        e.preventDefault();
        handleZoomOut();
      } else if (e.key === "0") {
        e.preventDefault();
        handleReset();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [src, handleZoomIn, handleZoomOut, handleReset]);

  // Native non-passive touch, Safari gesture, and wheel listeners for reliable pinch-to-zoom on iOS/Android/macOS
  useEffect(() => {
    if (!src) return;
    const viewport = viewportRef.current;
    if (!viewport) return;

    function handleTouchStart(e: TouchEvent) {
      if (e.touches.length >= 2) {
        // Prevent iOS Safari from hijacking the 2-finger pinch gesture
        e.preventDefault();
        const dist = getTouchDistance(e.touches[0], e.touches[1]);
        const mid = getTouchMidpoint(e.touches[0], e.touches[1]);
        const { scale: curScale, tx: curTx, ty: curTy } = transformRef.current;
        gestureRef.current = {
          mode: "pinch",
          startX: mid.x,
          startY: mid.y,
          startTx: curTx,
          startTy: curTy,
          startScale: curScale,
          startDist: Math.max(1, dist),
          startMidX: mid.x,
          startMidY: mid.y,
          moved: true,
          startTime: Date.now(),
          lastDismissY: 0,
        };
        setIsInteracting(true);
        setDismissY(0);
      } else if (e.touches.length === 1) {
        const touch = e.touches[0];
        const { scale: curScale, tx: curTx, ty: curTy } = transformRef.current;
        gestureRef.current = {
          mode: curScale > MIN_SCALE + 0.01 ? "pan" : "dismiss",
          startX: touch.clientX,
          startY: touch.clientY,
          startTx: curTx,
          startTy: curTy,
          startScale: curScale,
          startDist: 0,
          startMidX: 0,
          startMidY: 0,
          moved: false,
          startTime: Date.now(),
          lastDismissY: 0,
        };
        setIsInteracting(true);
      }
    }

    function handleTouchMove(e: TouchEvent) {
      // Always prevent default scrolling / native zoom inside the lightbox viewport
      e.preventDefault();
      const g = gestureRef.current;

      if (e.touches.length >= 2) {
        const dist = getTouchDistance(e.touches[0], e.touches[1]);
        const mid = getTouchMidpoint(e.touches[0], e.touches[1]);

        if (g.mode !== "pinch") {
          const { scale: curScale, tx: curTx, ty: curTy } = transformRef.current;
          g.mode = "pinch";
          g.startTx = curTx;
          g.startTy = curTy;
          g.startScale = curScale;
          g.startDist = Math.max(1, dist);
          g.startMidX = mid.x;
          g.startMidY = mid.y;
          g.moved = true;
          setDismissY(0);
          return;
        }

        const nextScale = clamp(
          g.startScale * (dist / g.startDist),
          MIN_SCALE,
          MAX_SCALE
        );

        let nextTx = g.startTx;
        let nextTy = g.startTy;

        if (viewport) {
          const rect = viewport.getBoundingClientRect();
          const cx = rect.left + rect.width / 2;
          const cy = rect.top + rect.height / 2;
          const startDx = g.startMidX - cx;
          const startDy = g.startMidY - cy;
          const curDx = mid.x - cx;
          const curDy = mid.y - cy;
          const ratio = nextScale / g.startScale;

          // Keep the initial pinch focal point tracking the current pinch midpoint
          nextTx = curDx - (startDx - g.startTx) * ratio;
          nextTy = curDy - (startDy - g.startTy) * ratio;
        }

        const clamped = clampTranslation(nextTx, nextTy, nextScale);
        applyTransform(nextScale, clamped.tx, clamped.ty);
        return;
      }

      if (e.touches.length === 1) {
        const touch = e.touches[0];
        const dx = touch.clientX - g.startX;
        const dy = touch.clientY - g.startY;
        if (Math.hypot(dx, dy) > 6) {
          g.moved = true;
        }

        if (g.mode === "pan") {
          const curScale = transformRef.current.scale;
          const clamped = clampTranslation(
            g.startTx + dx,
            g.startTy + dy,
            curScale
          );
          applyTransform(curScale, clamped.tx, clamped.ty);
        } else if (g.mode === "dismiss") {
          if (dy > 0 && Math.abs(dy) > Math.abs(dx) * 0.8) {
            g.lastDismissY = dy;
            setDismissY(dy);
          }
        }
      }
    }

    function handleTouchEnd(e: TouchEvent) {
      lastTouchTimeRef.current = Date.now();
      const g = gestureRef.current;

      // Transition smoothly from 2-finger pinch to 1-finger pan if one finger remains
      if (e.touches.length === 1 && g.mode === "pinch") {
        const touch = e.touches[0];
        const { scale: curScale, tx: curTx, ty: curTy } = transformRef.current;
        g.mode = curScale > MIN_SCALE + 0.01 ? "pan" : "none";
        g.startX = touch.clientX;
        g.startY = touch.clientY;
        g.startTx = curTx;
        g.startTy = curTy;
        g.moved = true;
        return;
      }

      if (e.touches.length > 0) return;

      setIsInteracting(false);

      // Handle swipe-down to close at 1x
      if (g.mode === "dismiss" && g.lastDismissY > 0) {
        const elapsed = Math.max(1, Date.now() - g.startTime);
        const velocity = g.lastDismissY / elapsed;
        if (g.lastDismissY > 110 || (velocity > 0.45 && g.lastDismissY > 45)) {
          g.mode = "none";
          g.lastDismissY = 0;
          setDismissY(0);
          onCloseRef.current();
          return;
        }
        setDismissY(0);
      }

      // Snap back cleanly if barely zoomed
      if (transformRef.current.scale < 1.05) {
        applyTransform(MIN_SCALE, 0, 0);
      }

      // Detect double-tap to zoom in/out on the tapped spot
      if (!g.moved && e.changedTouches.length === 1) {
        const touch = e.changedTouches[0];
        const now = Date.now();
        const prev = lastTapRef.current;
        if (
          prev &&
          now - prev.time < 300 &&
          Math.hypot(touch.clientX - prev.x, touch.clientY - prev.y) < 40
        ) {
          e.preventDefault();
          lastTapRef.current = null;
          if (transformRef.current.scale > MIN_SCALE + 0.1) {
            zoomToPoint(MIN_SCALE, undefined, undefined, true);
          } else {
            zoomToPoint(DOUBLE_TAP_SCALE, touch.clientX, touch.clientY, true);
          }
        } else {
          lastTapRef.current = {
            time: now,
            x: touch.clientX,
            y: touch.clientY,
          };
        }
      }

      g.mode = "none";
      g.lastDismissY = 0;
    }

    function handleWheel(e: WheelEvent) {
      e.preventDefault();
      const { scale: curScale } = transformRef.current;
      const intensity = e.ctrlKey ? 0.012 : 0.0025;
      const factor = Math.exp(-e.deltaY * intensity);
      const nextScale = clamp(curScale * factor, MIN_SCALE, MAX_SCALE);
      zoomToPoint(nextScale, e.clientX, e.clientY, false);
    }

    // Prevent Safari's native page pinch gesture (iOS & macOS Safari)
    // and support macOS Safari trackpad pinch via gesturechange.scale
    function handleGestureStart(e: Event) {
      e.preventDefault();
      if (gestureRef.current.mode === "none") {
        safariGestureRef.current = {
          active: true,
          startScale: transformRef.current.scale,
        };
      }
    }

    function handleGestureChange(e: Event) {
      e.preventDefault();
      if (safariGestureRef.current.active && gestureRef.current.mode === "none") {
        const ge = e as SafariGestureEvent;
        if (typeof ge.scale === "number") {
          const nextScale = clamp(
            safariGestureRef.current.startScale * ge.scale,
            MIN_SCALE,
            MAX_SCALE
          );
          zoomToPoint(nextScale, ge.clientX, ge.clientY, false);
        }
      }
    }

    function handleGestureEnd(e: Event) {
      e.preventDefault();
      if (safariGestureRef.current.active) {
        safariGestureRef.current.active = false;
        setIsInteracting(false);
        if (transformRef.current.scale < 1.05) {
          applyTransform(MIN_SCALE, 0, 0);
        }
      }
    }

    viewport.addEventListener("touchstart", handleTouchStart, { passive: false });
    viewport.addEventListener("touchmove", handleTouchMove, { passive: false });
    viewport.addEventListener("touchend", handleTouchEnd, { passive: false });
    viewport.addEventListener("touchcancel", handleTouchEnd, { passive: false });
    viewport.addEventListener("wheel", handleWheel, { passive: false });
    document.addEventListener("gesturestart", handleGestureStart, { passive: false });
    document.addEventListener("gesturechange", handleGestureChange, { passive: false });
    document.addEventListener("gestureend", handleGestureEnd, { passive: false });

    return () => {
      viewport.removeEventListener("touchstart", handleTouchStart);
      viewport.removeEventListener("touchmove", handleTouchMove);
      viewport.removeEventListener("touchend", handleTouchEnd);
      viewport.removeEventListener("touchcancel", handleTouchEnd);
      viewport.removeEventListener("wheel", handleWheel);
      document.removeEventListener("gesturestart", handleGestureStart);
      document.removeEventListener("gesturechange", handleGestureChange);
      document.removeEventListener("gestureend", handleGestureEnd);
    };
  }, [src, applyTransform, clampTranslation, zoomToPoint]);

  // Re-clamp pan if window resizes while zoomed
  useEffect(() => {
    if (!src) return;
    function handleResize() {
      const { scale: curScale, tx: curTx, ty: curTy } = transformRef.current;
      const clamped = clampTranslation(curTx, curTy, curScale);
      applyTransform(curScale, clamped.tx, clamped.ty);
    }
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [src, applyTransform, clampTranslation]);

  if (!src) return null;

  function handleMouseDown(e: React.MouseEvent<HTMLDivElement>) {
    if (Date.now() - lastTouchTimeRef.current < 500) return;
    if (e.button !== 0) return;
    if (transformRef.current.scale <= MIN_SCALE + 0.01) return;
    e.preventDefault();
    mouseDragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      startTx: transformRef.current.tx,
      startTy: transformRef.current.ty,
      moved: false,
    };
    setIsInteracting(true);
  }

  function handleMouseMove(e: React.MouseEvent<HTMLDivElement>) {
    const drag = mouseDragRef.current;
    if (!drag.active) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (Math.hypot(dx, dy) > 4) {
      drag.moved = true;
    }
    const curScale = transformRef.current.scale;
    const clamped = clampTranslation(
      drag.startTx + dx,
      drag.startTy + dy,
      curScale
    );
    applyTransform(curScale, clamped.tx, clamped.ty);
  }

  function handleMouseUp() {
    if (!mouseDragRef.current.active) return;
    mouseDragRef.current.active = false;
    setIsInteracting(false);
  }

  function handleDoubleClick(e: React.MouseEvent<HTMLDivElement>) {
    // Ignore synthetic double-click fired by mobile browsers right after a touch double-tap
    if (Date.now() - lastTouchTimeRef.current < 500) return;
    if (transformRef.current.scale > MIN_SCALE + 0.1) {
      zoomToPoint(MIN_SCALE, undefined, undefined, true);
    } else {
      zoomToPoint(DOUBLE_TAP_SCALE, e.clientX, e.clientY, true);
    }
  }

  const isZoomed = scale > MIN_SCALE + 0.05;
  const zoomPercent = Math.round(scale * 100);
  const backdropOpacity = Math.max(0.25, 0.95 * (1 - dismissY / 380));

  return (
    <div
      className="fixed inset-0 z-[70] flex flex-col select-none"
      style={{ backgroundColor: `rgba(0, 0, 0, ${backdropOpacity})` }}
      role="dialog"
      aria-modal="true"
      aria-label="Image viewer"
    >
      {/* Top controls */}
      <div className="safe-top flex items-center justify-between px-3 py-2.5 text-white shrink-0 z-10">
        <div className="flex items-center gap-1.5">
          <div className="inline-flex items-center rounded-full bg-white/15 p-0.5">
            <button
              type="button"
              onClick={handleZoomOut}
              disabled={!isZoomed}
              className="p-1.5 rounded-full active:bg-white/20 disabled:opacity-35 transition-opacity"
              aria-label="Zoom out"
              title="Zoom out (-)"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() =>
                isZoomed
                  ? handleReset()
                  : zoomToPoint(DOUBLE_TAP_SCALE, undefined, undefined, true)
              }
              className="px-2 py-1 text-xs font-semibold tabular-nums min-w-[3.2rem] text-center"
              aria-label={isZoomed ? "Reset zoom to 100%" : "Zoom to 250%"}
              title={isZoomed ? "Reset zoom (0)" : "Zoom in"}
            >
              {zoomPercent}%
            </button>
            <button
              type="button"
              onClick={handleZoomIn}
              disabled={scale >= MAX_SCALE - 0.05}
              className="p-1.5 rounded-full active:bg-white/20 disabled:opacity-35 transition-opacity"
              aria-label="Zoom in"
              title="Zoom in (+)"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
          </div>

          {isZoomed && (
            <button
              type="button"
              onClick={handleReset}
              className="p-2 rounded-full bg-white/15 active:bg-white/25"
              aria-label="Reset zoom"
              title="Reset zoom (0)"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}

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

      {/* Interactive zoom & pan viewport */}
      <div
        ref={viewportRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onDoubleClick={handleDoubleClick}
        onClick={(e) => {
          if (
            e.target === e.currentTarget &&
            !isZoomed &&
            !mouseDragRef.current.moved
          ) {
            onClose();
          }
          mouseDragRef.current.moved = false;
        }}
        className={`flex-1 safe-bottom relative overflow-hidden flex items-center justify-center p-3 touch-none ${
          isZoomed
            ? isInteracting
              ? "cursor-grabbing"
              : "cursor-grab"
            : "cursor-zoom-in"
        }`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          ref={imgRef}
          src={src}
          alt=""
          draggable={false}
          style={{
            transform: `translate3d(${tx}px, ${ty + dismissY}px, 0) scale(${scale})`,
            transformOrigin: "center center",
            transition: isInteracting
              ? "none"
              : "transform 200ms cubic-bezier(0.22, 1, 0.36, 1)",
          }}
          className="max-h-full max-w-full object-contain rounded-lg will-change-transform"
        />

        {/* Subtle zoom hint when at 1x */}
        {!isZoomed && dismissY === 0 && (
          <div className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-black/55 text-white/75 text-[11px] font-medium whitespace-nowrap backdrop-blur-sm">
            Pinch, scroll, or double-tap to zoom
          </div>
        )}
      </div>
    </div>
  );
}
