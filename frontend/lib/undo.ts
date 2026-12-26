// Undo history for a sheet's edited cells. Every set() records the previous value; undo and redo
// walk that stack. reset() replaces the value (for example on load) and clears the history.
import { useCallback, useEffect, useRef, useState } from "react";

const LIMIT = 200;

export function useHistory<T>(initial: T) {
  const [value, setValue] = useState<T>(initial);
  const past = useRef<T[]>([]), future = useRef<T[]>([]);
  const [, bump] = useState(0);
  const set = useCallback((u: T | ((v: T) => T)) => {
    setValue((v) => {
      const n = typeof u === "function" ? (u as (v: T) => T)(v) : u;
      if (n === v || JSON.stringify(n) === JSON.stringify(v)) return v; // no-op edits leave no step
      past.current = [...past.current.slice(-(LIMIT - 1)), v]; future.current = [];
      return n;
    });
    bump((x) => x + 1);
  }, []);
  const undo = useCallback(() => {
    setValue((v) => { const p = past.current.pop(); if (p === undefined) return v; future.current.push(v); return p; });
    bump((x) => x + 1);
  }, []);
  const redo = useCallback(() => {
    setValue((v) => { const n = future.current.pop(); if (n === undefined) return v; past.current.push(v); return n; });
    bump((x) => x + 1);
  }, []);
  const reset = useCallback((v: T) => { past.current = []; future.current = []; setValue(v); bump((x) => x + 1); }, []);
  return { value, set, undo, redo, reset, canUndo: past.current.length > 0, canRedo: future.current.length > 0 };
}

// Cmd/Ctrl+Z undoes and Shift+Cmd/Ctrl+Z or Ctrl+Y redoes, unless the user is typing in a field.
export function useUndoKeys(undo: () => void, redo: () => void) {
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t?.closest?.("input, textarea, select, [contenteditable=true]")) return;
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      const k = e.key.toLowerCase();
      if (k === "z" && !e.shiftKey) { e.preventDefault(); undo(); }
      else if ((k === "z" && e.shiftKey) || k === "y") { e.preventDefault(); redo(); }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [undo, redo]);
}
