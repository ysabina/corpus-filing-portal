"use client";

import { useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import { canPoint, findRefs, insertRef, refText, type Pt, type Span } from "@/lib/pointref";
import { colLetter, toTSV, type GridCell, type Sheet } from "@/lib/sheets";
import { fillSeries, parseTSV, shiftFormula, stats, toggleAbs } from "@/lib/sheetops";

export type Edit = { r: number; c: number; text: string };
type Clip = { r1: number; c1: number; r2: number; c2: number; raw: string[][]; tsv: string; cut: boolean };
type Menu = { x: number; y: number } | null;

export type Selection = { r: number; c: number; r2: number; c2: number };

const ROW_H = 24;
const ROWNUM_W = 44;
const EXTRA_ROWS = 12;
const EXTRA_COLS = 3;

// negatives print in the terminal red, like a P&L; inputs keep their cyan whatever the sign
const neg = (cell: GridCell) => /^\s*(-|\(|−)/.test(cell.display ?? "");

function cellClass(cell: GridCell | undefined): string {
  if (!cell) return "";
  switch (cell.kind) {
    case "header": return "font-semibold text-right bg-[var(--term-amber-soft)] text-[var(--term-amber)]";
    case "subheader": return "text-right text-[var(--muted)] text-[12px]";
    case "label": return "text-left";
    case "target": return "text-right num cell-target text-[var(--ink)] font-medium";
    case "target-ok": return "text-right num bg-[var(--good-soft)] text-[var(--good)] font-semibold";
    case "target-bad": return "text-right num bg-[var(--bad-soft)] text-[var(--bad)] font-medium";
    case "user": return `text-right num ${neg(cell) ? "text-[var(--neg)]" : "text-[var(--ink)]"}`;
    case "user-text": return "text-left text-[var(--ink)]";
    case "error": return "text-right text-[var(--bad)] font-mono text-[12px]";
    case "given": return "text-right num text-[var(--input-blue)]";
    case "input": return "text-right num text-[var(--input-blue)] bg-[var(--watch-soft)] font-medium";
    case "note": return "text-left text-[var(--muted)] text-[12px] !overflow-visible z-[5]";
    case "section": return "text-left font-semibold text-[var(--term-amber)] bg-[var(--surface-2)]";
    case "reported": return "text-right num text-[var(--input-blue)]";
    case "derived": return `text-right num ${neg(cell) ? "text-[var(--neg)]" : "text-[var(--ink)]"}`;
    case "ratio": return `text-right num ${neg(cell) ? "text-[var(--neg)]" : "text-[var(--ink)]"}`;
    case "missing": return "text-center text-[var(--muted)] cell-missing";
    case "withheld": return "text-center text-[var(--bad)] italic-none bg-[var(--bad-soft)] text-[12px]";
    case "pass": return "text-center font-medium text-[var(--good)] bg-[var(--good-soft)]";
    case "fail": return "text-center font-semibold text-[var(--bad)] bg-[var(--bad-soft)]";
    case "skip": return "text-center text-[var(--muted)]";
    default: return "";
  }
}

export type GridCtl = { begin: () => boolean; setText: (t: string) => void; commit: (move: boolean) => void; cancel: () => void;
  editing: () => boolean; owns: (el: Element | null) => boolean };

export default function Grid({ sheet, sel, onSelect, onCopy, onEdit, editable, rawOf, onEditAt, onEditMany, highlights, onDraft, status = true, ctl }: {
  onEditMany?: (edits: Edit[]) => void; status?: boolean; ctl?: React.RefObject<GridCtl | null>;
  sheet: Sheet; sel: Selection; onSelect: (s: Selection) => void; onCopy: (msg: string) => void;
  onEdit?: (cell: GridCell, text: string) => void;
  editable?: (r: number, c: number) => boolean; rawOf?: (r: number, c: number) => string | undefined;
  onEditAt?: (r: number, c: number, text: string) => void; highlights?: Set<string>;
  onDraft?: (text: string | null) => void;
}) {
  const [editing, setEditing] = useState<{ r: number; c: number; text: string; bar?: boolean } | null>(null);
  // sheet-only zoom: pinch, Ctrl/Cmd + scroll, or Ctrl/Cmd + plus, minus, 0. The page around it stays put.
  const [zoom, setZoomState] = useState(1);
  const zoomRef = useRef(1);
  zoomRef.current = zoom;
  useEffect(() => { const z = Number(localStorage.getItem("corpus.sheet.zoom")); if (z >= 0.5 && z <= 2) setZoomState(z); }, []);
  const setZoom = useCallback((f: (z: number) => number) => setZoomState((z) => {
    const n = Math.round(Math.min(2, Math.max(0.5, f(z))) * 100) / 100;
    try { localStorage.setItem("corpus.sheet.zoom", String(n)); } catch { /* ignore */ }
    return n;
  }), []);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();  // stop the browser zooming the whole page
      setZoom((z) => z * Math.exp(-e.deltaY * 0.01));
    };
    const key = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const t = e.target as HTMLElement | null;
      const inOther = t && t !== document.body && !el.contains(t) && (t.tagName === "TEXTAREA" || (t.tagName === "INPUT" && !t.closest("[data-sheet-bar]")));
      if (inOther) return;
      if (e.key === "=" || e.key === "+") { e.preventDefault(); setZoom((z) => z + 0.1); }
      else if (e.key === "-" || e.key === "_") { e.preventDefault(); setZoom((z) => z - 0.1); }
      else if (e.key === "0") { e.preventDefault(); setZoom(() => 1); }
    };
    el.addEventListener("wheel", wheel, { passive: false });
    window.addEventListener("keydown", key);
    return () => { el.removeEventListener("wheel", wheel); window.removeEventListener("keydown", key); };
  }, [setZoom]);
  // point mode: the reference inserted last, and the cells it spans
  const point = useRef<{ span: Span; anchor: Pt; head: Pt } | null>(null);
  const pointDrag = useRef(false);
  const input = useRef<HTMLInputElement | null>(null);
  const caret = () => input.current?.selectionStart ?? editing?.text.length ?? 0;
  const placeRef = (anchor: Pt, head: Pt) => {
    if (!editing) return;
    const { text, span } = insertRef(editing.text, caret(), refText(anchor, head), point.current?.span ?? null);
    point.current = { span, anchor, head };
    setEditing({ ...editing, text });
    requestAnimationFrame(() => { input.current?.focus(); input.current?.setSelectionRange(span.end, span.end); });
  };
  const pointable = () => !!editing && canPoint(editing.text, caret(), point.current?.span ?? null);
  const refs = editing ? findRefs(editing.text) : [];
  useEffect(() => { onDraft?.(editing ? editing.text : null); }, [editing, onDraft]);
  const refColor = (r: number, c: number) => refs.find((x) => r >= x.r1 && r <= x.r2 && c >= x.c1 && c <= x.c2);
  const startEdit = (r: number, c: number, initial?: string, bar = false) => {
    const cell = sheet.rows[r]?.[c];
    if (editable && onEditAt) {
      if (!editable(r, c)) return false;
      point.current = null;
      setEditing({ r, c, text: initial ?? rawOf?.(r, c) ?? "", bar });
      return true;
    }
    if (!cell?.edit || !onEdit) return false;
    setEditing({ r, c, bar, text: initial ?? (cell.value !== undefined ? (cell.value * 100).toFixed(2) : "") });
    return true;
  };
  const commit = (move: boolean) => {
    if (!editing) return;
    const cell = sheet.rows[editing.r]?.[editing.c];
    if (editable && onEditAt) onEditAt(editing.r, editing.c, editing.text);
    else if (cell && onEdit) onEdit(cell, editing.text);
    setEditing(null);
    point.current = null;
    root.current?.focus();
    if (move) onSelect({ r: Math.min(editing.r + 1, nRows - 1), c: editing.c, r2: Math.min(editing.r + 1, nRows - 1), c2: editing.c });
  };
  const commitRef = useRef(commit);
  commitRef.current = commit;
  const clearRef = useRef<() => void>(() => {});
  const nRows = sheet.rows.length + EXTRA_ROWS;
  const nCols = sheet.colWidths.length + EXTRA_COLS;
  const [widths, setWidths] = useState<number[]>(sheet.colWidths);
  const dragging = useRef(false);
  const fillEnd = useRef<((f: { r2: number; c2: number }) => void) | null>(null);
  const resize = useRef<{ col: number; x: number; w: number } | null>(null);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => setWidths(sheet.colWidths), [sheet.id, sheet.colWidths]);
  useEffect(() => { root.current?.focus(); }, [sheet.id]);

  // Formula bar control: the bar edits the selected cell through these.
  const live = useRef({ editing, sel });
  live.current = { editing, sel };
  useImperativeHandle(ctl, () => ({
    begin: () => live.current.editing ? true : startEdit(live.current.sel.r, live.current.sel.c, undefined, true),
    setText: (t: string) => setEditing((e) => e ? { ...e, text: t } : e),
    commit: (move: boolean) => { commitRef.current(move); live.current.editing = null; },
    cancel: () => { live.current.editing = null; setEditing(null); point.current = null; },
    editing: () => !!live.current.editing,
    owns: (el: Element | null) => !!el && !!root.current?.contains(el),
  }));

  // Type anywhere: if nothing else has focus (or focus sits on a plain button or panel), keys go to the grid,
  // so typing with a cell selected edits that cell, as in Excel.
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || live.current.editing) return;
      const t = e.target instanceof Element ? e.target : document.body;
      if (root.current?.contains(t)) return;
      if (t.closest("input, textarea, select, [contenteditable=true], [role=dialog], [role=menu]")) return;
      const printable = e.key.length === 1 && e.key !== " ";
      const del = e.key === "Delete" || e.key === "Backspace";
      if (!printable && !del && e.key !== "F2") return;
      if (t.tagName === "BUTTON" && e.key === "Enter") return;
      const { r, c } = live.current.sel;
      if (del) { if (editable && onEditAt) { e.preventDefault(); root.current?.focus(); clearRef.current(); } return; }
      if (startEdit(r, c, e.key === "F2" ? undefined : e.key)) e.preventDefault();
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  });

  const width = (c: number) => widths[c] ?? 96;
  const r1 = Math.min(sel.r, sel.r2), r2 = Math.max(sel.r, sel.r2);
  const c1 = Math.min(sel.c, sel.c2), c2 = Math.max(sel.c, sel.c2);
  const inSel = (r: number, c: number) => r >= r1 && r <= r2 && c >= c1 && c <= c2;
  const clamp = (v: number, max: number) => Math.max(0, Math.min(max - 1, v));

  // ---- spreadsheet mechanics: batch edits, clipboard, fill, data-edge jumps ----
  const [clip, setClip] = useState<Clip | null>(null);
  const [menu, setMenu] = useState<Menu>(null);
  const [fill, setFill] = useState<{ r2: number; c2: number } | null>(null);
  const fillDrag = useRef(false);
  const fillRef = useRef<{ r2: number; c2: number } | null>(null);
  useEffect(() => { fillRef.current = fill; }, [fill]);
  const canEdit = (r: number, c: number) => !!(editable && onEditAt && editable(r, c));
  const apply = (edits: Edit[]) => {
    const ok = edits.filter((e) => canEdit(e.r, e.c));
    if (!ok.length) { if (edits.length) onCopy("Those cells are locked"); return 0; }
    if (onEditMany) onEditMany(ok); else ok.forEach((e) => onEditAt!(e.r, e.c, e.text));
    return ok.length;
  };
  const rawAt = (r: number, c: number) => {
    const raw = rawOf?.(r, c);
    if (raw !== undefined && raw !== "") return raw;
    const cell = sheet.rows[r]?.[c];
    if (!cell) return "";
    if (canEdit(r, c) && cell.formula?.startsWith("=")) return cell.formula;
    return cell.unitValue !== undefined ? String(cell.unitValue) : cell.display ?? "";
  };
  const hasData = (r: number, c: number) => rawAt(r, c) !== "";
  const block = (a: number, b: number, x: number, y: number) => Array.from({ length: b - a + 1 }, (_, i) => Array.from({ length: y - x + 1 }, (_, j) => rawAt(a + i, x + j)));
  const doCopy = (cut: boolean) => {
    const raw = block(r1, r2, c1, c2);
    const tsv = toTSV(sheet, r1, c1, r2, c2);
    setClip({ r1, c1, r2, c2, raw, tsv, cut });
    void navigator.clipboard?.writeText(tsv).catch(() => undefined);
    onCopy(`${cut ? "Cut" : "Copied"} ${(r2 - r1 + 1) * (c2 - c1 + 1)} cells. Paste with Cmd or Ctrl+V`);
    return tsv;
  };
  // Paste a block at the selection; formulas from inside the sheet move with the paste. A one-cell
  // block pasted onto a bigger selection fills it, like Excel.
  const pasteBlock = (rows: string[][], from: { r: number; c: number } | null, valuesOnly = false) => {
    const h = rows.length, w = Math.max(...rows.map((x) => x.length));
    const tileR = h === 1 && w === 1 ? r2 - r1 + 1 : h, tileC = h === 1 && w === 1 ? c2 - c1 + 1 : w;
    const edits: Edit[] = [];
    for (let i = 0; i < tileR; i++) for (let j = 0; j < tileC; j++) {
      const r = r1 + i, c = c1 + j;
      let v = rows[i % h]?.[j % w] ?? "";
      if (valuesOnly && v.startsWith("=")) v = sheet.rows[(from?.r ?? 0) + (i % h)]?.[(from?.c ?? 0) + (j % w)]?.unitValue?.toString() ?? "";
      else if (from) v = shiftFormula(v, r - (from.r + (i % h)), c - (from.c + (j % w)));
      edits.push({ r, c, text: v });
    }
    if (clip?.cut && from) for (let r = clip.r1; r <= clip.r2; r++) for (let c = clip.c1; c <= clip.c2; c++) if (!(r >= r1 && r < r1 + tileR && c >= c1 && c < c1 + tileC)) edits.push({ r, c, text: "" });
    const n = apply(edits);
    if (n) { onSelect({ r: r1, c: c1, r2: r1 + tileR - 1, c2: c1 + tileC - 1 }); onCopy(`Pasted ${n} cells`); }
    if (clip?.cut) setClip(null);
  };
  const pasteText = (text: string, valuesOnly = false) => {
    if (clip && text.replace(/\r/g, "") === clip.tsv.replace(/\r/g, "")) pasteBlock(clip.raw, { r: clip.r1, c: clip.c1 }, valuesOnly);
    else pasteBlock(parseTSV(text), null);
  };
  const pasteFromClipboard = async (valuesOnly = false) => {
    try { const t = await navigator.clipboard.readText(); if (t) { pasteText(t, valuesOnly); return; } } catch { /* fall back to the in-app copy */ }
    if (clip) pasteBlock(clip.raw, { r: clip.r1, c: clip.c1 }, valuesOnly);
  };
  const clearSel = () => { const e: Edit[] = []; for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) e.push({ r, c, text: "" }); apply(e); };
  clearRef.current = clearSel;
  // Fill a target block from a source block in one direction (Ctrl+D, Ctrl+R, the fill handle).
  const fillTo = (src: { r1: number; c1: number; r2: number; c2: number }, dst: { r2: number; c2: number }) => {
    const edits: Edit[] = [];
    if (dst.r2 > src.r2) for (let c = src.c1; c <= src.c2; c++) {
      const col = Array.from({ length: src.r2 - src.r1 + 1 }, (_, i) => rawAt(src.r1 + i, c));
      fillSeries(col, dst.r2 - src.r2, [1, 0]).forEach((t, i) => edits.push({ r: src.r2 + 1 + i, c, text: t }));
    } else if (dst.c2 > src.c2) for (let r = src.r1; r <= src.r2; r++) {
      const row = Array.from({ length: src.c2 - src.c1 + 1 }, (_, j) => rawAt(r, src.c1 + j));
      fillSeries(row, dst.c2 - src.c2, [0, 1]).forEach((t, j) => edits.push({ r, c: src.c2 + 1 + j, text: t }));
    }
    const n = apply(edits);
    if (n) { onSelect({ r: src.r1, c: src.c1, r2: Math.max(src.r2, dst.r2), c2: Math.max(src.c2, dst.c2) }); onCopy(`Filled ${n} cells`); }
  };
  const fillDown = () => { if (r2 > r1) fillTo({ r1, c1, r2: r1, c2 }, { r2, c2 }); else if (r1 > 0) fillTo({ r1: r1 - 1, c1, r2: r1 - 1, c2 }, { r2, c2 }); };
  const fillRight = () => { if (c2 > c1) fillTo({ r1, c1, r2, c2: c1 }, { r2, c2 }); else if (c1 > 0) fillTo({ r1, c1: c1 - 1, r2, c2: c1 - 1 }, { r2, c2 }); };
  // double-clicking the fill handle fills down as far as the column to the left has data
  const fillDouble = () => {
    const look = c1 > 0 ? c1 - 1 : c2 + 1;
    let end = r2; while (end + 1 < nRows && hasData(end + 1, look)) end++;
    if (end > r2) fillTo({ r1, c1, r2, c2 }, { r2: end, c2 });
  };
  // Ctrl+arrow: to the edge of the current block of data, or to the next filled cell
  const edge = (r: number, c: number, dr: number, dc: number) => {
    const inside = (a: number, b: number) => a >= 0 && b >= 0 && a < nRows && b < nCols;
    let nr = r + dr, nc = c + dc;
    if (!inside(nr, nc)) return [r, c];
    if (hasData(r, c) && hasData(nr, nc)) { while (inside(nr + dr, nc + dc) && hasData(nr + dr, nc + dc)) { nr += dr; nc += dc; } return [nr, nc]; }
    while (inside(nr, nc) && !hasData(nr, nc)) { nr += dr; nc += dc; }
    return inside(nr, nc) ? [nr, nc] : [clamp(nr - dr, nRows), clamp(nc - dc, nCols)];
  };
  const sums = status ? stats(Array.from({ length: (r2 - r1 + 1) * (c2 - c1 + 1) }, (_, k) => {
    const cell = sheet.rows[r1 + Math.floor(k / (c2 - c1 + 1))]?.[c1 + (k % (c2 - c1 + 1))];
    return cell?.unitValue ?? cell?.value ?? null;
  })) : null;
  const filledCount = status ? Array.from({ length: (r2 - r1 + 1) * (c2 - c1 + 1) }, (_, k) => sheet.rows[r1 + Math.floor(k / (c2 - c1 + 1))]?.[c1 + (k % (c2 - c1 + 1))]?.display).filter(Boolean).length : 0;

  const onKey = useCallback((e: React.KeyboardEvent) => {
    if (editing) return;
    const mod = e.metaKey || e.ctrlKey;
    if (e.key === "F2" && startEdit(sel.r, sel.c)) { e.preventDefault(); return; }
    if (!mod && e.key.length === 1 && (editable ? /[^\s]/ : /[0-9.\-]/).test(e.key) && startEdit(sel.r, sel.c, e.key)) { e.preventDefault(); return; }
    if ((e.key === "Delete" || e.key === "Backspace") && editable && onEditAt) { clearSel(); e.preventDefault(); return; }
    const k = e.key.toLowerCase();
    if (e.key === "Escape") { setClip(null); setMenu(null); return; }
    if (mod && k === "c") { doCopy(false); e.preventDefault(); return; }
    if (mod && k === "x") { doCopy(true); e.preventDefault(); return; }
    if (mod && k === "v") { void pasteFromClipboard(e.shiftKey); e.preventDefault(); return; }
    if (mod && k === "d") { fillDown(); e.preventDefault(); return; }
    if (mod && k === "r") { fillRight(); e.preventDefault(); return; }
    if (mod && e.key === "Home") { onSelect({ r: 0, c: 0, r2: 0, c2: 0 }); e.preventDefault(); return; }
    if (e.key === " " && e.shiftKey && !mod) { onSelect({ r: sel.r, c: 0, r2: sel.r2, c2: nCols - 1 }); e.preventDefault(); return; }
    if (e.key === " " && e.ctrlKey) { onSelect({ r: 0, c: sel.c, r2: nRows - 1, c2: sel.c2 }); e.preventDefault(); return; }
    if (e.key === "PageDown" || e.key === "PageUp") { const d = e.key === "PageDown" ? 20 : -20; const nr = clamp(sel.r2 + d, nRows); onSelect(e.shiftKey ? { ...sel, r2: nr } : { r: nr, c: sel.c, r2: nr, c2: sel.c }); e.preventDefault(); return; }
    if (mod && e.key.toLowerCase() === "a") {
      onSelect({ r: 0, c: 0, r2: sheet.rows.length - 1, c2: sheet.colWidths.length - 1 });
      e.preventDefault();
      return;
    }
    const moves: Record<string, [number, number]> = {
      ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1],
      Enter: [e.shiftKey ? -1 : 1, 0], Tab: [0, e.shiftKey ? -1 : 1],
    };
    let mv = moves[e.key];
    if (e.key === "Home") mv = [0, -sel.c2];
    if (e.key === "End") mv = [0, sheet.colWidths.length - 1 - sel.c2];
    if (!mv) return;
    e.preventDefault();
    const extend = e.shiftKey && e.key.startsWith("Arrow");
    const base = extend ? { r: sel.r2, c: sel.c2 } : { r: sel.r, c: sel.c };
    const [nr, nc] = mod && e.key.startsWith("Arrow") ? edge(base.r, base.c, mv[0], mv[1]) : [clamp(base.r + mv[0], nRows), clamp(base.c + mv[1], nCols)];
    if (extend) onSelect({ ...sel, r2: nr, c2: nc });
    else onSelect({ r: nr, c: nc, r2: nr, c2: nc });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel, sheet, r1, r2, c1, c2, nRows, nCols, onSelect, onCopy, editing, clip, rawOf]);

  useEffect(() => {
    const el = root.current?.querySelector(`[data-cell="${sel.r2}-${sel.c2}"]`);
    el?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [sel.r2, sel.c2]);

  useEffect(() => {
    const move = (e: MouseEvent) => {
      if (!resize.current) return;
      const { col, x, w } = resize.current;
      setWidths((ws) => { const n = [...ws]; while (n.length <= col) n.push(96); n[col] = Math.max(40, w + (e.clientX - x) / zoomRef.current); return n; });
    };
    const up = () => { resize.current = null; dragging.current = false; pointDrag.current = false; if (fillDrag.current) { fillDrag.current = false; const f = fillRef.current; fillRef.current = null; setFill(null); if (f) fillEnd.current?.(f); } };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
    return () => { window.removeEventListener("mousemove", move); window.removeEventListener("mouseup", up); };
  }, []);

  fillEnd.current = (f) => fillTo({ r1, c1, r2, c2 }, f);
  const inFill = (r: number, c: number) => !!fill && ((fill.r2 > r2 && r > r2 && r <= fill.r2 && c >= c1 && c <= c2) || (fill.c2 > c2 && c > c2 && c <= fill.c2 && r >= r1 && r <= r2));
  const inClip = (r: number, c: number) => clip && r >= clip.r1 && r <= clip.r2 && c >= clip.c1 && c <= clip.c2
    ? { t: r === clip.r1, b: r === clip.r2, l: c === clip.c1, rr: c === clip.c2 } : null;
  const cols = Array.from({ length: nCols }, (_, i) => i);
  const template = `${ROWNUM_W}px ${cols.map((c) => `${width(c)}px`).join(" ")}`;

  return (
    <div className="flex h-full min-h-0 flex-col">
    <div ref={root} tabIndex={0} onKeyDown={onKey} role="grid" aria-label={sheet.name}
      onPaste={(e) => { if (editing) return; e.preventDefault(); pasteText(e.clipboardData.getData("text/plain")); }}
      onContextMenu={(e) => { e.preventDefault(); const b = root.current!.getBoundingClientRect(); setMenu({ x: e.clientX - b.left + root.current!.scrollLeft, y: e.clientY - b.top + root.current!.scrollTop }); }}
      onMouseDown={() => setMenu(null)}
      className="relative min-h-0 flex-1 overflow-auto outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--accent)] select-none bg-[var(--surface)]">
      <div style={{ display: "grid", gridTemplateColumns: template, width: "max-content", zoom }}>
        {/* corner + column headers */}
        <div className="sticky top-0 left-0 z-30 border-r border-b border-[var(--line-strong)] bg-[var(--header-bg)]"
          style={{ height: ROW_H }}
          onMouseDown={() => onSelect({ r: 0, c: 0, r2: sheet.rows.length - 1, c2: sheet.colWidths.length - 1 })}>
          <div className="absolute right-0.5 bottom-0.5 w-0 h-0 border-l-[8px] border-l-transparent border-b-[8px] border-b-[var(--line-strong)]" />
        </div>
        {cols.map((c) => (
          <div key={`h${c}`} role="columnheader"
            className={`sticky top-0 z-20 relative flex items-center justify-center border-r border-b border-[var(--line-strong)] text-[12px] ${
              c >= c1 && c <= c2 ? "bg-[var(--header-active)] text-[var(--accent-ink)] font-semibold border-b-2 border-b-[var(--accent)]" : "bg-[var(--header-bg)] text-[var(--muted)]"}`}
            style={{ height: ROW_H }}
            onMouseDown={(e) => { if (!(e.target as HTMLElement).dataset.resize) onSelect({ r: 0, c, r2: nRows - 1, c2: c }); }}>
            {colLetter(c)}
            <span data-resize="1" className="absolute right-0 top-0 h-full w-1.5 cursor-col-resize hover:bg-[var(--accent)]/40"
              onMouseDown={(e) => { e.stopPropagation(); resize.current = { col: c, x: e.clientX, w: width(c) }; }} />
          </div>
        ))}
        {Array.from({ length: nRows }, (_, r) => (
          <Row key={r} r={r} sheet={sheet} cols={cols} active={r >= r1 && r <= r2}
            inSel={inSel} sel={sel} editing={editing?.r === r ? editing : null} highlights={highlights}
            setEditText={(t) => { point.current = null; setEditing((e) => (e ? { ...e, text: t } : e)); }} commit={commit}
            inputRef={input} refColor={refColor}
            onPointKey={(e) => {
              const mv: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
              if (!mv[e.key] || !pointable() || !editing) return false;
              e.preventDefault();
              const from = point.current?.head ?? { r: editing.r, c: editing.c };
              const head = { r: clamp(from.r + mv[e.key][0], nRows), c: clamp(from.c + mv[e.key][1], nCols) };
              placeRef(e.shiftKey && point.current ? point.current.anchor : head, head);
              return true;
            }}
            cancel={() => { setEditing(null); root.current?.focus(); }}
            onDouble={(c) => startEdit(r, c)}
            onDown={(c, e) => {
              // typing a formula: the click becomes a reference instead of leaving the cell
              if (editing && !(editing.r === r && editing.c === c) && pointable()) {
                e.preventDefault();
                pointDrag.current = true;
                const here = { r, c };
                placeRef(e.shiftKey && point.current ? point.current.anchor : here, here);
                return;
              }
              dragging.current = true; onSelect(e.shiftKey ? { ...sel, r2: r, c2: c } : { r, c, r2: r, c2: c });
            }}
            onEnter={(c) => {
              if (pointDrag.current && point.current) { placeRef(point.current.anchor, { r, c }); return; }
              if (dragging.current) onSelect({ ...sel, r2: r, c2: c });
            }}
            onRowHeader={() => onSelect({ r, c: 0, r2: r, c2: nCols - 1 })}
            inFill={inFill} inClip={inClip} handleAt={!editing && r === r2 ? c2 : -1}
            onHandleDown={(e) => { e.stopPropagation(); e.preventDefault(); fillDrag.current = true; setFill({ r2, c2 }); }}
            onHandleDouble={fillDouble}
            onFillEnter={(c) => { if (!fillDrag.current) return false;
              // extend in the direction the pointer moved furthest, like Excel
              const dr = r - r2, dc = c - c2;
              setFill(dr >= dc && dr > 0 ? { r2: r, c2 } : dc > 0 ? { r2, c2: c } : { r2, c2 }); return true; }} />
        ))}
      </div>
      {menu && (
        <div role="menu" aria-label="Cell menu" className="pop-in absolute z-50 w-52 rounded-md border border-[var(--line-strong)] bg-[var(--surface)] py-1 text-[13px] shadow-[0_8px_24px_var(--shadow)]"
          style={{ left: menu.x, top: menu.y }} onMouseDown={(e) => e.stopPropagation()}>
          {([
            ["Cut", "⌘X", () => doCopy(true), !!editable],
            ["Copy", "⌘C", () => doCopy(false), true],
            ["Paste", "⌘V", () => void pasteFromClipboard(), !!editable],
            ["Paste values only", "⇧⌘V", () => void pasteFromClipboard(true), !!editable],
            ["Fill down", "⌘D", fillDown, !!editable],
            ["Fill right", "⌘R", fillRight, !!editable],
            ["Clear", "Del", clearSel, !!editable],
          ] as [string, string, () => void, boolean][]).map(([label, key, fn, on]) => (
            <button key={label} role="menuitem" disabled={!on} onClick={() => { fn(); setMenu(null); root.current?.focus(); }}
              className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-[var(--hover)] disabled:opacity-40">
              <span>{label}</span><span className="num text-[11.5px] text-[var(--muted)]">{key}</span>
            </button>
          ))}
        </div>
      )}
    </div>
    {status && (
      <div className="flex h-7 shrink-0 items-center gap-4 border-t border-[var(--line)] bg-[var(--bg)] px-3 text-[12px] text-[var(--muted)]" aria-live="polite">
        <span className="num">{colLetter(c1)}{r1 + 1}{(r2 > r1 || c2 > c1) && `:${colLetter(c2)}${r2 + 1}`}</span>
        {clip && <span className="text-[var(--accent-ink)]">{clip.cut ? "Cut" : "Copied"}: select a cell and paste, Esc to cancel</span>}
        <span className="ml-auto flex items-center gap-4">
          {sums && sums.count > 1 && <><span>Sum <b className="num text-[var(--ink)]">{fmtStat(sums.sum)}</b></span><span>Average <b className="num text-[var(--ink)]">{fmtStat(sums.avg)}</b></span><span>Min <b className="num text-[var(--ink)]">{fmtStat(sums.min)}</b></span><span>Max <b className="num text-[var(--ink)]">{fmtStat(sums.max)}</b></span></>}
          {filledCount > 1 && <span>Count <b className="num text-[var(--ink)]">{filledCount}</b></span>}
          <span className="flex items-center gap-1" title="Zoom the sheet: pinch, Ctrl or Cmd + scroll, Ctrl or Cmd + plus or minus, 0 to reset">
            <button onClick={() => setZoom((z) => z - 0.1)} aria-label="Zoom out the sheet" className="h-5 w-5 rounded hover:bg-[var(--hover)] hover:text-[var(--ink)]">−</button>
            <button onClick={() => setZoom(() => 1)} aria-label="Reset sheet zoom" className="num w-11 rounded text-center hover:bg-[var(--hover)] hover:text-[var(--ink)]">{Math.round(zoom * 100)}%</button>
            <button onClick={() => setZoom((z) => z + 0.1)} aria-label="Zoom in the sheet" className="h-5 w-5 rounded hover:bg-[var(--hover)] hover:text-[var(--ink)]">+</button>
          </span>
        </span>
      </div>
    )}
    </div>
  );
}

const fmtStat = (v: number) => (Math.abs(v) >= 1000 ? v.toLocaleString("en-US", { maximumFractionDigits: 1 }) : v.toLocaleString("en-US", { maximumFractionDigits: 4 }));

export const REF_COLORS = ["var(--ref-0)", "var(--ref-1)", "var(--ref-2)", "var(--ref-3)", "var(--ref-4)", "var(--ref-5)"];

function Row({ r, sheet, cols, active, inSel, sel, editing, highlights, setEditText, commit, cancel, onDouble, onDown, onEnter, onRowHeader, inputRef, refColor, onPointKey, inFill, inClip, handleAt, onHandleDown, onHandleDouble, onFillEnter }: {
  inFill: (r: number, c: number) => boolean; inClip: (r: number, c: number) => { t: boolean; b: boolean; l: boolean; rr: boolean } | null;
  handleAt: number; onHandleDown: (e: React.MouseEvent) => void; onHandleDouble: () => void; onFillEnter: (c: number) => boolean;
  highlights?: Set<string>; inputRef: React.RefObject<HTMLInputElement | null>;
  refColor: (r: number, c: number) => { r1: number; c1: number; r2: number; c2: number; color: number } | undefined;
  onPointKey: (e: React.KeyboardEvent<HTMLInputElement>) => boolean;
  r: number; sheet: Sheet; cols: number[]; active: boolean; inSel: (r: number, c: number) => boolean;
  sel: Selection; editing: { r: number; c: number; text: string; bar?: boolean } | null; setEditText: (t: string) => void;
  commit: (move: boolean) => void; cancel: () => void; onDouble: (c: number) => void; onDown: (c: number, e: React.MouseEvent) => void; onEnter: (c: number) => void; onRowHeader: () => void;
}) {
  const frozenTop = r < 2; // header rows freeze under the column letters
  return (
    <>
      <div role="rowheader" onMouseDown={onRowHeader}
        className={`sticky left-0 z-20 flex items-center justify-center border-r border-b border-[var(--line-strong)] text-[12px] ${
          active ? "bg-[var(--header-active)] text-[var(--accent-ink)] font-semibold border-r-2 border-r-[var(--accent)]" : "bg-[var(--header-bg)] text-[var(--muted)]"} ${frozenTop ? "z-25" : ""}`}
        style={{ height: ROW_H, ...(frozenTop ? { position: "sticky", top: ROW_H * (r + 1) } : {}) }}>
        {r + 1}
      </div>
      {cols.map((c) => {
        const cell = sheet.rows[r]?.[c];
        const isActive = sel.r === r && sel.c === c;
        const selected = inSel(r, c);
        const sticky: React.CSSProperties = {};
        let z = "";
        if (c === 0) { sticky.position = "sticky"; sticky.left = ROWNUM_W; z = "z-10"; }
        if (frozenTop) { sticky.position = "sticky"; sticky.top = ROW_H * (r + 1); z = c === 0 ? "z-20" : "z-[15]"; }
        return (
          <div key={c} data-cell={`${r}-${c}`} role="gridcell" aria-selected={selected}
            onMouseDown={(e) => { if (e.button === 2 && inSel(r, c)) return; onDown(c, e); }} onMouseEnter={() => { if (!onFillEnter(c)) onEnter(c); }} onDoubleClick={() => onDouble(c)}
            title={cell?.display && cell.display.length > 40 ? cell.display : undefined}
            className={`relative ${handleAt === c ? "!overflow-visible z-[12]" : ""} ${cell?.kind === "note" ? "" : "overflow-hidden text-ellipsis"} whitespace-nowrap px-1.5 border-r border-b border-[var(--grid-line)] leading-[23px] ${z} ${
              cell?.bold ? "font-semibold" : ""} ${cellClass(cell)} ${cell?.restated ? "cell-restated" : ""} ${highlights?.has(`${r}-${c}`) ? "cell-pulse" : ""} ${
              !cell || !["header", "section", "withheld", "pass", "fail", "input", "note", "target", "target-ok", "target-bad"].includes(cell.kind) ? "bg-[var(--surface)]" : ""} ${
              c === 0 && r === 1 ? "" : ""} ${frozenTop && r === 1 ? "border-b-[var(--line-strong)]" : ""} ${c === 0 ? "border-r-[var(--line-strong)]" : ""}`}
            style={{ height: ROW_H, ...sticky }}>
            {cell?.kind === "header" && c === 0 ? <span className="text-left block text-[var(--muted)] font-normal">{cell.display}</span> : cell?.display}
            {selected && !isActive && <div className="pointer-events-none absolute inset-0 bg-[var(--accent)]/12" />}
            {isActive && <div className="pointer-events-none absolute inset-0 border-2 border-[var(--accent)]" />}
            {inFill(r, c) && <div className="pointer-events-none absolute inset-0 z-[7] border border-dashed border-[var(--accent)] bg-[var(--accent)]/8" />}
            {(() => { const m = inClip(r, c); if (!m) return null; return <div className="ants pointer-events-none absolute inset-0 z-[8]" data-t={m.t || undefined} data-b={m.b || undefined} data-l={m.l || undefined} data-r={m.rr || undefined} />; })()}
            {handleAt === c && (
              <span role="button" aria-label="Fill handle: drag to fill, double-click to fill down" title="Drag to fill. Double-click to fill down."
                onMouseDown={onHandleDown} onDoubleClick={(e) => { e.stopPropagation(); onHandleDouble(); }}
                className="fill-handle absolute -bottom-[4px] -right-[4px] z-[9] h-[8px] w-[8px] cursor-crosshair border border-[var(--surface)] bg-[var(--accent)]" />
            )}
            {(() => {
              // Excel-style coloured outline around each cell or range the formula refers to
              const f = refColor(r, c);
              if (!f) return null;
              const col = REF_COLORS[f.color];
              return <div className="ref-mark pointer-events-none absolute inset-0 z-[6]" style={{
                background: `color-mix(in srgb, ${col} 14%, transparent)`,
                borderTop: r === f.r1 ? `2px solid ${col}` : undefined, borderBottom: r === f.r2 ? `2px solid ${col}` : undefined,
                borderLeft: c === f.c1 ? `2px solid ${col}` : undefined, borderRight: c === f.c2 ? `2px solid ${col}` : undefined }} />;
            })()}
            {editing && editing.c === c && (
              <input ref={inputRef} autoFocus={!editing.bar} value={editing.text} onChange={(e) => setEditText(e.target.value)} aria-label="Edit cell"
                spellCheck={false} autoComplete="off"
                onKeyDown={(e) => { e.stopPropagation(); if (onPointKey(e)) return;
                  if (e.key === "F4") { e.preventDefault(); const el = e.currentTarget; const t = toggleAbs(el.value, el.selectionStart ?? el.value.length); setEditText(t.text); requestAnimationFrame(() => el.setSelectionRange(t.caret, t.caret)); return; } if (e.key === "Enter") commit(true); if (e.key === "Escape") cancel(); if (e.key === "Tab") { e.preventDefault(); commit(false); } }}
                onBlur={() => commit(false)} onMouseDown={(e) => e.stopPropagation()}
                className="absolute inset-0 z-30 border border-[var(--accent)] bg-[var(--surface)] px-1.5 text-left font-mono text-[12px] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--accent)]" />
            )}
          </div>
        );
      })}
    </>
  );
}
