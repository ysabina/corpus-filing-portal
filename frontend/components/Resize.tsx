"use client";

// Resizable panels. Drag the edge, use arrow keys on it, or double-click it to reset.
// Sizes are remembered in this browser per panel.
import { useCallback, useEffect, useRef, useState } from "react";

const KEY = (id: string) => `corpus.panel.${id}`;

export function usePanelSize(id: string, def: number, min: number, max: number) {
  const [size, setSize] = useState(def);
  useEffect(() => {
    const v = Number(localStorage.getItem(KEY(id)));
    if (v) setSize(Math.min(max, Math.max(min, v)));
  }, [id, min, max]);
  const set = useCallback((v: number) => {
    const n = Math.round(Math.min(max, Math.max(min, v)));
    setSize(n);
    localStorage.setItem(KEY(id), String(n));
  }, [min, max, id]);
  return { size, set, reset: () => { localStorage.removeItem(KEY(id)); setSize(def); }, min, max };
}

/** A vertical drag bar. side="left" means the panel is to the left of the bar (dragging right grows it). */
export function ResizeBar({ panel, side, label, axis = "x" }: {
  panel: ReturnType<typeof usePanelSize>; side: "left" | "right" | "top" | "bottom"; label: string; axis?: "x" | "y";
}) {
  const start = useRef<{ p: number; s: number } | null>(null);
  const [drag, setDrag] = useState(false);
  const sign = side === "left" || side === "top" ? 1 : -1;
  const pos = (e: React.PointerEvent) => (axis === "x" ? e.clientX : e.clientY);
  return (
    <div role="separator" aria-orientation={axis === "x" ? "vertical" : "horizontal"} aria-label={label} tabIndex={0}
      aria-valuenow={panel.size} aria-valuemin={panel.min} aria-valuemax={panel.max} title="Drag to resize. Double-click to reset."
      onPointerDown={(e) => { e.preventDefault(); (e.target as HTMLElement).setPointerCapture(e.pointerId); start.current = { p: pos(e), s: panel.size }; setDrag(true); }}
      onPointerMove={(e) => { if (start.current) panel.set(start.current.s + sign * (pos(e) - start.current.p)); }}
      onPointerUp={() => { start.current = null; setDrag(false); }}
      onPointerCancel={() => { start.current = null; setDrag(false); }}
      onDoubleClick={panel.reset}
      onKeyDown={(e) => {
        const grow: Record<string, number> = axis === "x" ? { ArrowRight: sign, ArrowLeft: -sign } : { ArrowDown: sign, ArrowUp: -sign };
        const d = grow[e.key];
        if (d) { e.preventDefault(); panel.set(panel.size + d * (e.shiftKey ? 64 : 16)); }
        if (e.key === "Home") { e.preventDefault(); panel.reset(); }
      }}
      className={`resize-bar ${axis === "x" ? "is-x" : "is-y"} ${drag ? "is-drag" : ""}`} />
  );
}
