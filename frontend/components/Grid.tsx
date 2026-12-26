"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { colLetter, toTSV, type GridCell, type Sheet } from "@/lib/sheets";

export type Selection = { r: number; c: number; r2: number; c2: number };

const ROW_H = 24;
const ROWNUM_W = 44;
const EXTRA_ROWS = 12;
const EXTRA_COLS = 3;

function cellClass(cell: GridCell | undefined): string {
  if (!cell) return "";
  switch (cell.kind) {
    case "header": return "font-semibold text-right bg-[var(--accent-soft)] text-[var(--accent-ink)]";
    case "subheader": return "text-right text-[var(--muted)] text-[12px]";
    case "label": return "text-left";
    case "target": return "text-right num cell-target text-[var(--ink)] font-medium";
    case "target-ok": return "text-right num bg-[var(--good-soft)] text-[var(--good)] font-semibold";
    case "target-bad": return "text-right num bg-[var(--bad-soft)] text-[var(--bad)] font-medium";
    case "user": return "text-right num text-[var(--ink)]";
    case "user-text": return "text-left text-[var(--ink)]";
    case "error": return "text-right text-[var(--bad)] font-mono text-[12px]";
    case "given": return "text-right num text-[var(--input-blue)]";
    case "input": return "text-right num text-[var(--input-blue)] bg-[var(--watch-soft)] font-medium";
    case "note": return "text-left text-[var(--muted)] text-[12px] !overflow-visible z-[5]";
    case "section": return "text-left text-[var(--accent-ink)] bg-[var(--accent-soft)]";
    case "reported": return "text-right num text-[var(--input-blue)]";
    case "derived": return "text-right num text-[var(--ink)]";
    case "ratio": return "text-right num text-[var(--ink)]";
    case "missing": return "text-center text-[var(--muted)] cell-missing";
    case "withheld": return "text-center text-[var(--bad)] italic-none bg-[var(--bad-soft)] text-[12px]";
    case "pass": return "text-center font-medium text-[var(--good)] bg-[var(--good-soft)]";
    case "fail": return "text-center font-semibold text-[var(--bad)] bg-[var(--bad-soft)]";
    case "skip": return "text-center text-[var(--muted)]";
    default: return "";
  }
}

export default function Grid({ sheet, sel, onSelect, onCopy, onEdit, editable, rawOf, onEditAt, highlights }: {
  sheet: Sheet; sel: Selection; onSelect: (s: Selection) => void; onCopy: (msg: string) => void;
  onEdit?: (cell: GridCell, text: string) => void;
  editable?: (r: number, c: number) => boolean; rawOf?: (r: number, c: number) => string | undefined;
  onEditAt?: (r: number, c: number, text: string) => void; highlights?: Set<string>;
}) {
  const [editing, setEditing] = useState<{ r: number; c: number; text: string } | null>(null);
  const startEdit = (r: number, c: number, initial?: string) => {
    const cell = sheet.rows[r]?.[c];
    if (editable && onEditAt) {
      if (!editable(r, c)) return false;
      setEditing({ r, c, text: initial ?? rawOf?.(r, c) ?? "" });
      return true;
    }
    if (!cell?.edit || !onEdit) return false;
    setEditing({ r, c, text: initial ?? (cell.value !== undefined ? (cell.value * 100).toFixed(2) : "") });
    return true;
  };
  const commit = (move: boolean) => {
    if (!editing) return;
    const cell = sheet.rows[editing.r]?.[editing.c];
    if (editable && onEditAt) onEditAt(editing.r, editing.c, editing.text);
    else if (cell && onEdit) onEdit(cell, editing.text);
    setEditing(null);
    root.current?.focus();
    if (move) onSelect({ r: Math.min(editing.r + 1, nRows - 1), c: editing.c, r2: Math.min(editing.r + 1, nRows - 1), c2: editing.c });
  };
  const nRows = sheet.rows.length + EXTRA_ROWS;
  const nCols = sheet.colWidths.length + EXTRA_COLS;
  const [widths, setWidths] = useState<number[]>(sheet.colWidths);
  const dragging = useRef(false);
  const resize = useRef<{ col: number; x: number; w: number } | null>(null);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => setWidths(sheet.colWidths), [sheet.id, sheet.colWidths]);
  useEffect(() => { root.current?.focus(); }, [sheet.id]);

  const width = (c: number) => widths[c] ?? 96;
  const r1 = Math.min(sel.r, sel.r2), r2 = Math.max(sel.r, sel.r2);
  const c1 = Math.min(sel.c, sel.c2), c2 = Math.max(sel.c, sel.c2);
  const inSel = (r: number, c: number) => r >= r1 && r <= r2 && c >= c1 && c <= c2;
  const clamp = (v: number, max: number) => Math.max(0, Math.min(max - 1, v));

  const onKey = useCallback((e: React.KeyboardEvent) => {
    if (editing) return;
    const mod = e.metaKey || e.ctrlKey;
    if (e.key === "F2" && startEdit(sel.r, sel.c)) { e.preventDefault(); return; }
    if (!mod && e.key.length === 1 && (editable ? /[^\s]/ : /[0-9.\-]/).test(e.key) && startEdit(sel.r, sel.c, e.key)) { e.preventDefault(); return; }
    if ((e.key === "Delete" || e.key === "Backspace") && editable && onEditAt) {
      for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) if (editable(r, c)) onEditAt(r, c, "");
      e.preventDefault();
      return;
    }
    if (mod && e.key.toLowerCase() === "c") {
      void navigator.clipboard?.writeText(toTSV(sheet, r1, c1, r2, c2));
      onCopy(`Copied ${(r2 - r1 + 1) * (c2 - c1 + 1)} cells`);
      e.preventDefault();
      return;
    }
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
    const step = mod && e.key.startsWith("Arrow") ? 1000 : 1;
    const nr = clamp(base.r + mv[0] * step, nRows), nc = clamp(base.c + mv[1] * step, nCols);
    if (extend) onSelect({ ...sel, r2: nr, c2: nc });
    else onSelect({ r: nr, c: nc, r2: nr, c2: nc });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel, sheet, r1, r2, c1, c2, nRows, nCols, onSelect, onCopy, editing]);

  useEffect(() => {
    const el = root.current?.querySelector(`[data-cell="${sel.r2}-${sel.c2}"]`);
    el?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [sel.r2, sel.c2]);

  useEffect(() => {
    const move = (e: MouseEvent) => {
      if (!resize.current) return;
      const { col, x, w } = resize.current;
      setWidths((ws) => { const n = [...ws]; while (n.length <= col) n.push(96); n[col] = Math.max(40, w + e.clientX - x); return n; });
    };
    const up = () => { resize.current = null; dragging.current = false; };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
    return () => { window.removeEventListener("mousemove", move); window.removeEventListener("mouseup", up); };
  }, []);

  const cols = Array.from({ length: nCols }, (_, i) => i);
  const template = `${ROWNUM_W}px ${cols.map((c) => `${width(c)}px`).join(" ")}`;

  return (
    <div ref={root} tabIndex={0} onKeyDown={onKey} role="grid" aria-label={sheet.name}
      className="relative h-full overflow-auto outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--accent)] select-none bg-[var(--surface)]">
      <div style={{ display: "grid", gridTemplateColumns: template, width: "max-content" }}>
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
            setEditText={(t) => setEditing((e) => (e ? { ...e, text: t } : e))} commit={commit}
            cancel={() => { setEditing(null); root.current?.focus(); }}
            onDouble={(c) => startEdit(r, c)}
            onDown={(c, shift) => { dragging.current = true; onSelect(shift ? { ...sel, r2: r, c2: c } : { r, c, r2: r, c2: c }); }}
            onEnter={(c) => { if (dragging.current) onSelect({ ...sel, r2: r, c2: c }); }}
            onRowHeader={() => onSelect({ r, c: 0, r2: r, c2: nCols - 1 })} />
        ))}
      </div>
    </div>
  );
}

function Row({ r, sheet, cols, active, inSel, sel, editing, highlights, setEditText, commit, cancel, onDouble, onDown, onEnter, onRowHeader }: {
  highlights?: Set<string>;
  r: number; sheet: Sheet; cols: number[]; active: boolean; inSel: (r: number, c: number) => boolean;
  sel: Selection; editing: { r: number; c: number; text: string } | null; setEditText: (t: string) => void;
  commit: (move: boolean) => void; cancel: () => void; onDouble: (c: number) => void; onDown: (c: number, shift: boolean) => void; onEnter: (c: number) => void; onRowHeader: () => void;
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
            onMouseDown={(e) => onDown(c, e.shiftKey)} onMouseEnter={() => onEnter(c)} onDoubleClick={() => onDouble(c)}
            title={cell?.display && cell.display.length > 40 ? cell.display : undefined}
            className={`relative ${cell?.kind === "note" ? "" : "overflow-hidden text-ellipsis"} whitespace-nowrap px-1.5 border-r border-b border-[var(--grid-line)] leading-[23px] ${z} ${
              cell?.bold ? "font-semibold" : ""} ${cellClass(cell)} ${cell?.restated ? "cell-restated" : ""} ${highlights?.has(`${r}-${c}`) ? "cell-pulse" : ""} ${
              !cell || !["header", "section", "withheld", "pass", "fail", "input", "note", "target", "target-ok", "target-bad"].includes(cell.kind) ? "bg-[var(--surface)]" : ""} ${
              c === 0 && r === 1 ? "" : ""} ${frozenTop && r === 1 ? "border-b-[var(--line-strong)]" : ""} ${c === 0 ? "border-r-[var(--line-strong)]" : ""}`}
            style={{ height: ROW_H, ...sticky }}>
            {cell?.kind === "header" && c === 0 ? <span className="text-left block text-[var(--muted)] font-normal">{cell.display}</span> : cell?.display}
            {selected && !isActive && <div className="pointer-events-none absolute inset-0 bg-[var(--accent)]/12" />}
            {isActive && <div className="pointer-events-none absolute inset-0 border-2 border-[var(--accent)]" />}
            {editing && editing.c === c && (
              <input autoFocus value={editing.text} onChange={(e) => setEditText(e.target.value)} aria-label="Edit cell"
                onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") commit(true); if (e.key === "Escape") cancel(); if (e.key === "Tab") { e.preventDefault(); commit(false); } }}
                onBlur={() => commit(false)} onMouseDown={(e) => e.stopPropagation()}
                className="absolute inset-0 z-30 border-2 border-[var(--accent)] bg-[var(--surface)] px-1.5 text-left font-mono text-[12px] outline-none" />
            )}
          </div>
        );
      })}
    </>
  );
}
