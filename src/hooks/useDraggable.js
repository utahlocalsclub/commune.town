import { useState, useRef, useEffect, useCallback } from "react";

/**
 * Makes a fixed-position element draggable by pointer (mouse or touch).
 * Position persists to localStorage under `storageKey` as { x, y } (left/top px),
 * clamped to the viewport so it can never get stuck off-screen.
 *
 * opts:
 *   axis      — "both" (default), "x", or "y". Restricts movement to one axis.
 *   threshold — px the pointer must travel before the gesture counts as a drag
 *               (movedRef). Until then the element does NOT move, so a slightly
 *               jittery click never nudges it or gets misread as a drag.
 *
 * Returns:
 *   pos           — { x, y } current position (left/top px)
 *   onPointerDown — attach to the element's onPointerDown (the drag handle)
 *   isDragging    — true while actively being dragged
 *   movedRef      — ref that's `true` if the last gesture moved beyond the
 *                   threshold; check it in onClick to suppress a click that
 *                   was really a drag.
 */
export function useDraggable(storageKey, defaultPos, opts = {}) {
  const { axis = "both", threshold = 6 } = opts;
  const [pos, setPos] = useState(() => {
    try {
      const s = localStorage.getItem(storageKey);
      if (s) {
        const p = JSON.parse(s);
        if (typeof p?.x === "number" && typeof p?.y === "number") return p;
      }
    } catch {}
    return defaultPos;
  });
  const posRef = useRef(pos);
  posRef.current = pos;
  const movedRef = useRef(false);
  const [isDragging, setIsDragging] = useState(false);
  const start = useRef(null);

  const clamp = useCallback((p) => {
    const w = window.innerWidth || 1200;
    const h = window.innerHeight || 800;
    return {
      x: Math.max(0, Math.min(w - 56, p.x)),
      y: Math.max(0, Math.min(h - 56, p.y)),
    };
  }, []);

  const onPointerDown = useCallback((e) => {
    if (e.button != null && e.button !== 0) return;
    start.current = { x: e.clientX, y: e.clientY, posX: posRef.current.x, posY: posRef.current.y };
    movedRef.current = false;
    setIsDragging(true);
    // NOTE: no preventDefault here — canceling pointerdown suppresses the
    // click event on some browsers (iOS), which made taps stop opening the hub.
  }, []);

  useEffect(() => {
    if (!isDragging) return;
    const onMove = (e) => {
      const s = start.current;
      if (!s) return;
      const dx = e.clientX - s.x;
      const dy = e.clientY - s.y;
      if (Math.abs(dx) > threshold || Math.abs(dy) > threshold) movedRef.current = true;
      // Don't move until the gesture is definitely a drag — clicks stay put.
      if (!movedRef.current) return;
      setPos(clamp({
        x: s.posX + (axis === "y" ? 0 : dx),
        y: s.posY + (axis === "x" ? 0 : dy),
      }));
    };
    const onUp = () => {
      start.current = null;
      setIsDragging(false);
      try { localStorage.setItem(storageKey, JSON.stringify(posRef.current)); } catch {}
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [isDragging, storageKey, axis, threshold, clamp]);

  // Keep the element on-screen when the window shrinks
  useEffect(() => {
    const onResize = () => setPos(p => clamp(p));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [clamp]);

  return { pos, onPointerDown, isDragging, movedRef };
}